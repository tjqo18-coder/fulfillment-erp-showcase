import React, { useState, useEffect, useMemo, Component, Suspense, lazy } from 'react';
import { onAuthStateChanged, signInAnonymously, signInWithCustomToken, signInWithEmailAndPassword, signOut, sendEmailVerification } from 'firebase/auth';
import { collection, doc, addDoc, updateDoc, deleteDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { Calendar, AlertTriangle, Megaphone, X, Search, Sparkles } from 'lucide-react';
import { APP_VERSION, compareVersions } from './version';

import Joyride from 'react-joyride';
import { joyrideSteps } from './joyrideConfig';

// 1. Firebase & Zustand Local-First Store
import { auth, db, appId, isFirebaseConfigured } from './firebase';
import { useErpStore } from './hooks/useErpStore';

// 2. Domain Calculators & Utilities
import {
  calculateFifo,
  processOrders,
  calculateHierarchicalInventory,
  getDashboardStats
} from './utils/calculator';
import { initDaily4AMSyncScheduler, stopDaily4AMSyncScheduler } from './utils/autoSyncScheduler';
import { logAudit } from './utils/auditLogger';

// 3. Shared UI Components
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import GlobalModal from './components/GlobalModal';
import EmailMigrationModal from './components/EmailMigrationModal';
import VersionGateModal from './components/VersionGateModal';

// 4. Lazy-Loaded Feature Pages
import Dashboard from './pages/Dashboard';
const MonthlyReport = lazy(() => import('./pages/MonthlyReport'));
const MonthlyPlatformReport = lazy(() => import('./pages/MonthlyPlatformReport'));
const MarketReport = lazy(() => import('./pages/MarketReport'));
const Coupang2pReport = lazy(() => import('./pages/Coupang2pReport'));
const Naver2pReport = lazy(() => import('./pages/Naver2pReport'));
const OpenMarketCategoryManagement = lazy(() => import('./pages/OpenMarketCategoryManagement'));
const OpenMarketRawDataVault = lazy(() => import('./pages/OpenMarketRawDataVault'));
const Fulfillment = lazy(() => import('./pages/Fulfillment'));
const Products = lazy(() => import('./pages/Products'));
const Promotions = lazy(() => import('./pages/Promotions'));
const Orders = lazy(() => import('./pages/Orders'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const History = lazy(() => import('./pages/History'));
const Admin = lazy(() => import('./pages/Admin'));
const PriceCalculator = lazy(() => import('./pages/PriceCalculator'));

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, errorInfo) { console.error('Critical Render Error:', error, errorInfo); }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-red-50 flex items-center justify-center p-6 text-center">
          <div className="bg-white p-10 rounded-[2.5rem] shadow-2xl border-2 border-red-200 max-w-xl">
            <AlertTriangle size={64} className="text-red-500 mx-auto mb-6" />
            <h2 className="text-2xl font-black text-gray-800 mb-4">시스템 오류가 발생했습니다.</h2>
            <p className="text-sm text-gray-500 font-bold mb-6">아래 에러 내용을 확인해 주세요.</p>
            <div className="bg-red-50 p-4 rounded-2xl text-left font-mono text-xs text-red-600 overflow-auto max-h-40 mb-6">
              {this.state.error?.toString()}
            </div>
            <button onClick={() => window.location.reload()} className="bg-red-500 text-white px-8 py-4 rounded-2xl font-black hover:bg-red-600 transition-all">
              시스템 재시작
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUserData, setCurrentUserData] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [loginInput, setLoginInput] = useState({ userId: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [pendingMigrationUser, setPendingMigrationUser] = useState(null);
  const [isBannerVisible, setIsBannerVisible] = useState(true);
  const [serverVersionConfig, setServerVersionConfig] = useState(null);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    try {
      const versionDocRef = doc(db, 'systemConfig', 'version');
      const unsubVersion = onSnapshot(versionDocRef, (snap) => {
        if (snap.exists()) {
          setServerVersionConfig(snap.data());
        } else {
          const defaultConfig = {
            minRequiredVersion: '1.4.0',
            latestVersion: '1.4.0',
            updateNotice: '안정적인 서비스 이용을 위해 v1.4.0 이상 버전을 권장합니다.',
            downloadUrl: 'https://demo.fulfillflow.example.com',
            updatedAt: new Date().toISOString()
          };
          setDoc(versionDocRef, defaultConfig).catch(() => {});
          setServerVersionConfig(defaultConfig);
        }
      }, (err) => {
        console.warn('Version check listener error:', err);
      });
      return () => unsubVersion();
    } catch (e) {
      console.error('Failed to init version listener:', e);
    }
  }, []);

  const isOutdatedVersion = useMemo(() => {
    if (!serverVersionConfig?.minRequiredVersion) return false;
    return compareVersions(APP_VERSION, serverVersionConfig.minRequiredVersion) < 0;
  }, [serverVersionConfig]);

  const [hasNewUpdate, setHasNewUpdate] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__pwaInstallPrompt = e;
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    const handleUpdateAvailable = () => setHasNewUpdate(true);
    window.addEventListener('pwa_update_available', handleUpdateAvailable);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('pwa_update_available', handleUpdateAvailable);
    };
  }, []);

  const dateRange = useErpStore(state => state.dateRange);
  const setDateRange = useErpStore(state => state.setDateRange);
  const activeTab = useErpStore(state => state.activeTab);
  const setActiveTab = useErpStore(state => state.setActiveTab);
  const subscribeCore = useErpStore(state => state.subscribeCore);
  const subscribeLazy = useErpStore(state => state.subscribeLazy);
  const unsubscribeAllLazy = useErpStore(state => state.unsubscribeAllLazy);

  useEffect(() => {
    if (user && isFirebaseConfigured) {
      const unsub = subscribeCore(user);
      return () => {
        if (unsub) unsub();
      };
    }
  }, [user, subscribeCore]);

  useEffect(() => {
    if (isLoggedIn) {
      initDaily4AMSyncScheduler();
      return () => stopDaily4AMSyncScheduler();
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (isLoggedIn && user && activeTab && isFirebaseConfigured) {
      subscribeLazy(user, activeTab);
    }
  }, [isLoggedIn, user, activeTab, subscribeLazy]);

  const {
    isDbLoading, connectionError, users, vendors, categories,
    costMaster, products, promotions, inbounds, orders, orderCosts, requests, notices, cjSettings, githubSettings, youtubeSettings
  } = useErpStore();

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('erp_theme', 'light');
  }, []);

  const DATE_FILTER_TABS = [
    'dashboard', 'orders', 'vendor_sales', 'portfolio', 'history',
    'coupang_2p', 'coupang_2p_detail', 'coupang_2p_upload', 'coupang_2p_category',
    'naver_2p', 'naver_2p_detail'
  ];
  const showDateFilter = DATE_FILTER_TABS.includes(activeTab);

  const [tempDateRange, setTempDateRange] = useState({ from: dateRange.from, to: dateRange.to });

  useEffect(() => {
    setTempDateRange({ from: dateRange.from, to: dateRange.to });
  }, [dateRange]);

  const handleCustomDateSearch = () => setDateRange(tempDateRange);

  const applyPreset = (preset) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) => d.toISOString().split('T')[0];
    let nextRange = { from: '', to: '' };
    if (preset === 'this_month') {
      nextRange = { from: `${y}-${pad(m + 1)}-01`, to: fmt(now) };
    } else if (preset === 'last_month') {
      const first = new Date(y, m - 1, 1);
      const last = new Date(y, m, 0);
      nextRange = { from: fmt(first), to: fmt(last) };
    } else if (preset === '3months') {
      const from = new Date(y, m - 2, 1);
      nextRange = { from: fmt(from), to: fmt(now) };
    } else if (preset === 'this_year') {
      nextRange = { from: `${y}-01-01`, to: fmt(now) };
    }
    setTempDateRange(nextRange);
    setDateRange(nextRange);
  };

  const pendingRequestsCount = useMemo(
    () => (requests || []).filter(r => r.status === 'pending').length,
    [requests]
  );

  const bannerNotices = useMemo(() => {
    const now = new Date();
    return (notices || []).filter(n => {
      if (!n.showInBanner) return false;
      if (n.bannerStartDate && now < new Date(n.bannerStartDate)) return false;
      if (n.bannerEndDate && now > new Date(n.bannerEndDate)) return false;
      return true;
    });
  }, [notices]);

  const fifoEngine = useMemo(() => calculateFifo(inbounds, orders, vendors), [inbounds, orders, vendors]);

  const processedOrdersData = useMemo(
    () => processOrders(orders, orderCosts, costMaster, products, fifoEngine, promotions, vendors),
    [orders, orderCosts, costMaster, products, fifoEngine, promotions, vendors]
  );

  const hierarchicalInventoryData = useMemo(
    () => calculateHierarchicalInventory(fifoEngine, products, vendors, costMaster),
    [fifoEngine, products, vendors, costMaster]
  );

  const dashboardStats = useMemo(
    () => getDashboardStats(processedOrdersData, hierarchicalInventoryData, products, vendors, promotions, dateRange),
    [processedOrdersData, hierarchicalInventoryData, products, vendors, promotions, dateRange]
  );

  const getCollectionRef = (name) => collection(db, 'artifacts', appId, 'public', 'data', name);

  const saveEditedData = async () => {
    if (!editingItem?.data) return;
    const { type, data } = editingItem;
    const refMap = {
      category: 'categories', cost: 'costMaster', user: 'users', product: 'products',
      order: 'orders', inbound: 'inbounds', promo: 'promotions', vendor: 'vendors',
      request: 'erpRequests', notice: 'erpNotices', settings: 'cjSettings',
      githubSettings: 'githubSettings', youtubeSettings: 'youtubeSettings'
    };
    const colName = refMap[type] || type + 's';

    try {
      const sanitizedData = { ...data };

      if (type === 'order' && sanitizedData.type === '반출') {
        sanitizedData.salePrice = 0;
        sanitizedData.snapshotVendorPrice = 0;
        sanitizedData.snapshotSettlementPrice = 0;
      }

      if (type === 'product') {
        sanitizedData.costPrice = Number(String(sanitizedData.costPrice || 0).replace(/,/g, '')) || 0;
        ['vendorPrices', 'vendorSettlementPrices', 'vendorShippingCosts'].forEach(field => {
          if (sanitizedData[field] && typeof sanitizedData[field] === 'object') {
            Object.keys(sanitizedData[field]).forEach(k => {
              sanitizedData[field][k] = Number(String(sanitizedData[field][k] || 0).replace(/,/g, '')) || 0;
            });
          }
        });
      }

      if (type === 'youtubeSettings' && sanitizedData.apiKey) sanitizedData.apiKey = sanitizedData.apiKey.trim();
      if (type === 'githubSettings' && sanitizedData.pat) sanitizedData.pat = sanitizedData.pat.trim();
      if (type === 'settings' && sanitizedData.apiId) sanitizedData.apiId = sanitizedData.apiId.trim();

      if (type === 'user' && sanitizedData.password) {
        const passwordRegex = /^(?=.*[A-Z])(?=.*[!@#$%^&*(),.?":{}|<>]).{9,}$/;
        if (!passwordRegex.test(sanitizedData.password)) {
          alert('비밀번호 보안 정책 위반:\n- 9자 이상\n- 대문자 1개 이상 포함\n- 특수문자 1개 이상 포함\n위 조건을 충족해야 저장할 수 있습니다.');
          return;
        }
      }

      const settingTypes = ['settings', 'githubSettings', 'youtubeSettings'];
      if (settingTypes.includes(type)) {
        const { firestoreId: _removedId, ...dataToSave } = sanitizedData;
        const docRef = doc(getCollectionRef(colName), 'default');
        await setDoc(docRef, dataToSave);
        alert('설정 정보가 데이터베이스에 성공적으로 반영되었습니다.');
      } else if (sanitizedData.firestoreId) {
        const { firestoreId, ...updateData } = sanitizedData;
        if (type === 'user') updateData.updatedAt = serverTimestamp();
        await updateDoc(doc(getCollectionRef(colName), firestoreId), updateData);
      } else {
        await addDoc(getCollectionRef(colName), sanitizedData);
      }

      closeModal();
    } catch (err) {
      console.error('Save Error:', err);
      alert(`데이터 저장 중 오류가 발생했습니다.\n상세내용: ${err.message || err.toString()}`);
    }
  };

  const deleteItem = async (type, firestoreId) => {
    const refMap = {
      category: 'categories', cost: 'costMaster', promo: 'promotions', user: 'users',
      product: 'products', vendor: 'vendors', order: 'orders', inbound: 'inbounds',
      request: 'erpRequests', notice: 'erpNotices'
    };
    try {
      await deleteDoc(doc(getCollectionRef(refMap[type] || type + 's'), firestoreId));
      logAudit({
        action: 'DELETE',
        menu: `${type} 데이터`,
        details: `${refMap[type] || type} 데이터 삭제 (문서 ID: ${firestoreId})`,
        targetId: firestoreId,
        user: currentUserData
      });
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    if (isFirebaseConfigured) {
      const initAuth = async () => {
        try {
          if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(auth, __initial_auth_token);
          } else {
            await signInAnonymously(auth);
          }
        } catch (e) { console.error(e); }
      };
      initAuth();
      onAuthStateChanged(auth, setUser);
    }

    const savedSession = localStorage.getItem('erp_session');
    if (savedSession) {
      try {
        const { userData, timestamp } = JSON.parse(savedSession);
        if (Date.now() - timestamp < 60 * 60 * 1000) {
          delete userData.password;
          setIsLoggedIn(true);
          setCurrentUserData(userData);
          localStorage.setItem('erp_session', JSON.stringify({ userData, timestamp: Date.now() }));

          const urlParams = new URLSearchParams(window.location.search);
          const savedTab = urlParams.get('tab') || localStorage.getItem('erp_active_tab');
          const isSuperAdmin = userData.role === 'admin' || userData.permissions?.includes('all');
          if (savedTab && (userData.permissions?.includes(savedTab) || isSuperAdmin)) {
            setActiveTab(savedTab);
          } else if (userData.permissions?.length > 0) {
            setActiveTab(userData.permissions[0]);
          }
        } else {
          localStorage.removeItem('erp_session');
        }
      } catch (e) { localStorage.removeItem('erp_session'); }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('erp_active_tab', activeTab);
  }, [activeTab]);

  const handleLogin = (e) => {
    e.preventDefault();
    setLoginError('');
    const uId = (loginInput.userId || '').trim();
    const uPw = (loginInput.password || '').trim();
    const foundUserById = users.find(u => (u.id || '').toLowerCase() === uId.toLowerCase());
    if (foundUserById && foundUserById.password === uPw) {
      if (!foundUserById.firebaseUid || !foundUserById.email) {
        setPendingMigrationUser(foundUserById);
        return;
      }
      const sessionUser = { ...foundUserById };
      delete sessionUser.password;
      setIsLoggedIn(true);
      setCurrentUserData(sessionUser);
      localStorage.setItem('erp_session', JSON.stringify({ userData: sessionUser, timestamp: Date.now() }));
      if (foundUserById.permissions?.length > 0) setActiveTab(foundUserById.permissions[0]);
      return;
    }
    setLoginError('아이디 또는 비밀번호가 일치하지 않습니다.');
  };

  const handleEmailLogin = async (email, password) => {
    setLoginError('');
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPw = (password || '').trim();
    if (!cleanEmail || !cleanPw) {
      setLoginError('이메일과 비밀번호를 모두 입력해 주세요.');
      return;
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, cleanPw);
      const authUser = userCredential.user;
      if (!authUser.emailVerified) {
        try { await sendEmailVerification(authUser); } catch (e) {}
        setLoginError('이메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 확인해 주세요.');
        await signOut(auth);
        await signInAnonymously(auth);
        return;
      }
      const matchedUser = users.find(u =>
        u.firebaseUid === authUser.uid || (u.email && u.email.toLowerCase() === cleanEmail)
      );
      if (matchedUser) {
        const sessionUser = { ...matchedUser };
        delete sessionUser.password;
        setIsLoggedIn(true);
        setCurrentUserData(sessionUser);
        localStorage.setItem('erp_session', JSON.stringify({ userData: sessionUser, timestamp: Date.now() }));
        logAudit({
          action: 'LOGIN',
          menu: '보안 인증',
          details: `이메일 로그인 성공 (${sessionUser.name} / ${cleanEmail})`,
          targetId: cleanEmail,
          user: sessionUser
        });
        setActiveTab(matchedUser.permissions?.[0] || 'dashboard');
      } else {
        setLoginError('등록된 승인 사용자 정보가 없습니다.');
      }
    } catch (err) {
      setLoginError(err.message || '로그인 중 오류가 발생했습니다.');
    }
  };

  const handleMigrationSuccess = (migratedUser) => {
    const sessionUser = { ...migratedUser };
    delete sessionUser.password;
    setIsLoggedIn(true);
    setCurrentUserData(sessionUser);
    localStorage.setItem('erp_session', JSON.stringify({ userData: sessionUser, timestamp: Date.now() }));
    if (sessionUser.permissions?.length > 0) setActiveTab(sessionUser.permissions[0]);
    setPendingMigrationUser(null);
  };

  const handleCancelMigration = () => {
    setPendingMigrationUser(null);
    setIsLoggedIn(false);
    setCurrentUserData(null);
  };

  const handleLogout = async () => {
    setIsLoggedIn(false);
    setCurrentUserData(null);
    setIsBannerVisible(true);
    localStorage.removeItem('erp_session');
    unsubscribeAllLazy();
    if (isFirebaseConfigured) {
      try {
        await signOut(auth);
        await signInAnonymously(auth);
      } catch (e) {}
    }
  };

  const openModal = (t, d = null) => {
    setEditingItem({ type: t, data: d ? JSON.parse(JSON.stringify(d)) : {} });
    setIsModalOpen(true);
  };
  const closeModal = () => { setEditingItem(null); setIsModalOpen(false); };

  if (isOutdatedVersion) {
    return <VersionGateModal serverVersionConfig={serverVersionConfig} />;
  }

  if (!isLoggedIn) {
    return (
      <>
        <Login
          loginInput={loginInput}
          setLoginInput={setLoginInput}
          handleLogin={handleLogin}
          handleEmailLogin={handleEmailLogin}
          loginError={loginError}
          setLoginError={setLoginError}
          isDbLoading={isFirebaseConfigured ? isDbLoading : false}
          connectionStatus={isFirebaseConfigured ? (isDbLoading ? '데이터베이스 연결 중...' : '연결 완료') : 'Showcase Mode (.env 미설정)'}
          connectionError={isFirebaseConfigured ? connectionError : null}
        />
        {pendingMigrationUser && (
          <EmailMigrationModal
            user={pendingMigrationUser}
            isOpen={Boolean(pendingMigrationUser)}
            onClose={handleCancelMigration}
            onSuccess={handleMigrationSuccess}
            getCollectionRef={getCollectionRef}
          />
        )}
      </>
    );
  }

  return (
    <AppErrorBoundary>
      <div className="h-screen w-screen p-0 bg-transparent overflow-hidden select-none">
        <div className="h-full w-full flex flex-col font-sans text-gray-900 dark:text-gray-100 overflow-hidden bg-gray-50 dark:bg-gray-950 relative">
          <Joyride steps={joyrideSteps} run={true} continuous={true} showSkipButton={true} spotlightClicks={true} />

          {isBannerVisible && (bannerNotices.length > 0 || (pendingRequestsCount > 0 && (currentUserData?.role === 'admin' || currentUserData?.permissions?.includes('all') || currentUserData?.permissions?.includes('admin')))) && (
            <div className="flex-shrink-0 relative group z-[100]">
              <div
                onClick={() => bannerNotices.length > 0 ? setActiveTab('dashboard') : setActiveTab('admin')}
                className={`h-10 marquee-container cursor-pointer transition-all duration-500 shadow-xl border-b ${
                  bannerNotices.length > 0
                    ? 'bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 border-white/10'
                    : 'bg-gradient-to-r from-rose-500 via-pink-500 to-orange-500 border-white/10'
                }`}
              >
                <div className="animate-marquee flex items-center gap-12 py-2">
                  {bannerNotices.map((n) => (
                    <React.Fragment key={n.firestoreId}>
                      <span className="text-white font-black text-xs uppercase flex items-center gap-2">
                        <Megaphone size={14} className="animate-pulse" />
                        [{n.tag}] {n.title} — {n.description?.substring(0, 100)}{n.description?.length > 100 ? '...' : ''}
                      </span>
                      <span className="text-white/40 font-black text-xs">◆</span>
                    </React.Fragment>
                  ))}
                  {pendingRequestsCount > 0 && (currentUserData?.role === 'admin' || currentUserData?.permissions?.includes('all') || currentUserData?.permissions?.includes('admin')) && (
                    <>
                      <span className="text-white font-black text-xs uppercase flex items-center gap-2">
                        <AlertTriangle size={14} className="animate-pulse text-amber-300" />
                        [계정신청] 승인 대기 중인 신청이 {pendingRequestsCount}건 있습니다.
                      </span>
                      <span className="text-white/40 font-black text-xs">◆</span>
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); setIsBannerVisible(false); }}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/10 hover:bg-black/20 text-white flex items-center justify-center transition-all z-20"
                title="닫기"
              >
                <X size={14} strokeWidth={3} />
              </button>
            </div>
          )}

          <div className="flex flex-col md:flex-row flex-1 overflow-hidden relative">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              isSidebarOpen={isSidebarOpen}
              setIsSidebarOpen={setIsSidebarOpen}
              currentUserData={currentUserData}
              handleLogout={handleLogout}
              openModal={openModal}
            />

            <main className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col w-full relative custom-scrollbar dark:bg-gray-900">
              {showDateFilter && (
                <div className="px-4 md:px-8 pt-2 md:pt-4 pb-2">
                  <div className="max-w-[1600px] mx-auto">
                    <div className="border border-[#e5e8eb] dark:border-slate-800 rounded-2xl px-5 py-3 shadow-sm flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900">
                      <div className="flex items-center gap-2 md:mr-2">
                        <div className="w-8 h-8 rounded-xl bg-[#e8f3ff] dark:bg-blue-950/40 flex items-center justify-center text-[#3182f6]">
                          <Calendar size={18} />
                        </div>
                        <span className="text-xs font-bold text-[#8b95a1] dark:text-gray-400">조회 기간</span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '이번달', key: 'this_month' },
                          { label: '지난달', key: 'last_month' },
                          { label: '최근 3개월', key: '3months' },
                          { label: '올해', key: 'this_year' },
                          { label: '전체', key: 'all' },
                        ].map(({ label, key }) => {
                          const now = new Date();
                          const y = now.getFullYear();
                          const m = now.getMonth();
                          const fmt = (d) => d.toISOString().split('T')[0];
                          const pad = (n) => String(n).padStart(2, '0');
                          const presets = {
                            this_month: { from: `${y}-${pad(m + 1)}-01`, to: fmt(now) },
                            last_month: { from: fmt(new Date(y, m - 1, 1)), to: fmt(new Date(y, m, 0)) },
                            '3months': { from: fmt(new Date(y, m - 2, 1)), to: fmt(now) },
                            this_year: { from: `${y}-01-01`, to: fmt(now) },
                            all: { from: '', to: '' },
                          };
                          const isActive = dateRange.from === presets[key].from && dateRange.to === presets[key].to;
                          return (
                            <button
                              key={key}
                              onClick={() => applyPreset(key)}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                                isActive
                                  ? 'bg-[#3182f6] text-white shadow-sm'
                                  : 'bg-[#f2f4f6] dark:bg-slate-800 text-[#4e5968] dark:text-gray-300 hover:bg-[#e5e8eb] dark:hover:bg-slate-700'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-end gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-slate-800">
                        <input
                          type="date"
                          value={tempDateRange.from}
                          onChange={e => setTempDateRange(r => ({ ...r, from: e.target.value }))}
                          onKeyDown={e => e.key === 'Enter' && handleCustomDateSearch()}
                          className="flex-1 min-w-0 sm:flex-initial sm:w-32 px-2.5 py-1.5 text-xs font-semibold text-[#191f28] dark:text-gray-200 bg-[#f2f4f6] dark:bg-slate-800 border border-transparent focus:border-[#3182f6] rounded-xl outline-none transition-all cursor-pointer text-center"
                        />
                        <span className="text-[#8b95a1] font-semibold text-xs">~</span>
                        <input
                          type="date"
                          value={tempDateRange.to}
                          onChange={e => setTempDateRange(r => ({ ...r, to: e.target.value }))}
                          onKeyDown={e => e.key === 'Enter' && handleCustomDateSearch()}
                          className="flex-1 min-w-0 sm:flex-initial sm:w-32 px-2.5 py-1.5 text-xs font-semibold text-[#191f28] dark:text-gray-200 bg-[#f2f4f6] dark:bg-slate-800 border border-transparent focus:border-[#3182f6] rounded-xl outline-none transition-all cursor-pointer text-center"
                        />
                        <button
                          type="button"
                          onClick={handleCustomDateSearch}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#3182f6] hover:bg-[#2272eb] active:scale-95 text-white shadow-sm transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Search size={14} />
                          <span>조회</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex-1 p-4 md:p-8 pt-2 md:pt-4">
                <div className="max-w-[1600px] mx-auto w-full">
                  <Suspense fallback={
                    <div className="flex flex-col items-center justify-center py-32 space-y-3">
                      <div className="w-8 h-8 border-3 border-[#3182f6] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-bold text-[#8b95a1]">화면 불러오는 중...</span>
                    </div>
                  }>
                    <div key={activeTab.startsWith('coupang_2p') ? 'coupang_2p_group' : activeTab.startsWith('naver_2p') ? 'naver_2p_group' : activeTab} className="page-transition w-full">
                      {activeTab === 'dashboard' && <Dashboard processedOrders={processedOrdersData} hierarchicalInventory={hierarchicalInventoryData} dashboardStats={dashboardStats} requests={requests} notices={notices} currentUserData={currentUserData} getCollectionRef={getCollectionRef} deleteItem={deleteItem} dateRange={dateRange} setActiveTab={setActiveTab} openModal={openModal} activeTab={activeTab} />}
                      {activeTab === 'monthly_report' && <MonthlyReport processedOrders={processedOrdersData} />}
                      {activeTab === 'monthly_platform_report' && <MonthlyPlatformReport processedOrders={processedOrdersData} products={products} />}
                      {activeTab === 'market_report' && <MarketReport />}
                      {(activeTab === 'naver_2p' || activeTab.startsWith('naver_2p_')) && (
                        <Naver2pReport
                          processedOrders={processedOrdersData}
                          products={products}
                          categories={categories}
                          vendors={vendors}
                          dateRange={dateRange}
                          activeNavTab={activeTab}
                          onNavTabChange={setActiveTab}
                        />
                      )}
                      {(activeTab === 'coupang_2p' || activeTab.startsWith('coupang_2p_')) && (
                        <Coupang2pReport
                          dateRange={dateRange}
                          activeNavTab={activeTab}
                          onNavTabChange={setActiveTab}
                        />
                      )}
                      {activeTab === 'open_market_category' && <OpenMarketCategoryManagement />}
                      {activeTab === 'open_market_raw' && <OpenMarketRawDataVault />}
                      {activeTab === 'fulfillment' && <Fulfillment vendors={vendors} categories={categories} costMaster={costMaster} openModal={openModal} deleteItem={deleteItem} getCollectionRef={getCollectionRef} />}
                      {activeTab === 'products' && <Products products={products} vendors={vendors} costMaster={costMaster} openModal={openModal} deleteItem={deleteItem} />}
                      {activeTab === 'promotions' && <Promotions promotions={promotions} products={products} vendors={vendors} deleteItem={deleteItem} openModal={openModal} getCollectionRef={getCollectionRef} />}
                      {activeTab === 'orders' && <Orders processedOrders={processedOrdersData} products={products} vendors={vendors} costMaster={costMaster} orderCosts={orderCosts} hierarchicalInventory={hierarchicalInventoryData} promotions={promotions} openModal={openModal} deleteItem={deleteItem} getCollectionRef={getCollectionRef} dateRange={dateRange} cjSettings={cjSettings} />}
                      {activeTab === 'inventory' && <Inventory hierarchicalInventory={hierarchicalInventoryData} products={products} vendors={vendors} inbounds={inbounds} openModal={openModal} deleteItem={deleteItem} getCollectionRef={getCollectionRef} cjSettings={cjSettings} dateRange={dateRange} />}
                      {activeTab === 'portfolio' && <Portfolio processedOrders={processedOrdersData} hierarchicalInventory={hierarchicalInventoryData} products={products} categories={categories} dateRange={dateRange} inbounds={inbounds} />}
                      {activeTab === 'history' && <History inbounds={inbounds} orders={orders} vendors={vendors} products={products} dateRange={dateRange} />}
                      {activeTab === 'price_calculator' && <PriceCalculator products={products} inbounds={inbounds} vendors={vendors} getCollectionRef={getCollectionRef} currentUserData={currentUserData} />}
                      {activeTab === 'admin' && (currentUserData?.role === 'admin' || currentUserData?.permissions?.includes('all') || currentUserData?.permissions?.includes('admin')) && <Admin users={users} requests={requests} cjSettings={cjSettings} githubSettings={githubSettings} youtubeSettings={youtubeSettings} openModal={openModal} deleteItem={deleteItem} getCollectionRef={getCollectionRef} currentUserData={currentUserData} />}
                    </div>
                  </Suspense>
                </div>
              </div>
            </main>

            {isModalOpen && (
              <GlobalModal
                editingItem={editingItem}
                setEditingItem={setEditingItem}
                closeModal={closeModal}
                saveEditedData={saveEditedData}
                vendors={vendors}
                costMaster={costMaster}
                products={products}
                categories={categories}
                currentUserData={currentUserData}
              />
            )}

            {hasNewUpdate && (
              <div className="fixed bottom-6 right-6 z-[999999] max-w-sm w-full bg-white dark:bg-slate-900 border border-[#3182f6]/40 rounded-2xl p-4 shadow-2xl flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-[#3182f6] shrink-0 mt-0.5">
                  <Sparkles size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-black text-[#191f28] dark:text-white">새로운 업데이트가 있습니다</h4>
                  <p className="text-[11px] font-medium text-[#8b95a1] mt-0.5">새로고침 시 최신 버전이 적용됩니다.</p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button type="button" onClick={() => window.location.reload()} className="px-3 py-1.5 rounded-xl bg-[#3182f6] text-white text-xs font-bold cursor-pointer">
                      지금 새로고침
                    </button>
                    <button type="button" onClick={() => setHasNewUpdate(false)} className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#8b95a1] cursor-pointer">
                      나중에
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppErrorBoundary>
  );
}
