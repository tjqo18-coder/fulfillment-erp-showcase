import { create } from 'zustand';
import { collection, onSnapshot, addDoc, query, orderBy, limit, doc } from 'firebase/firestore';
import { db, appId } from '../firebase';
import { 
  calculateFifo, 
  processOrders, 
  calculateHierarchicalInventory, 
  getDashboardStats 
} from '../utils/calculator';

// ── [Local-First] 로컬스토리지 초고속 캐시 시스템 ──────────────────
const LOCAL_CACHE_KEY = 'erp_store_local_cache_v2';

const loadLocalCache = () => {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
};

const saveLocalCache = (partialData) => {
  try {
    const current = loadLocalCache();
    const next = { ...current, ...partialData };
    // Core 및 중요 데이터만 선별하여 저장 (용량 초과 방지)
    const toSave = {
      users: next.users || [],
      vendors: next.vendors || [],
      categories: next.categories || [],
      costMaster: next.costMaster || [],
      products: next.products || [],
      notices: next.notices || [],
      inbounds: (next.inbounds || []).slice(0, 1000),
      orders: (next.orders || []).slice(0, 1000),
      orderCosts: (next.orderCosts || []).slice(0, 1000)
    };
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(toSave));
  } catch (e) {}
};

export const useErpStore = create((set, get) => {
  // Lazy Loading 구독 해제 함수 보관용
  const activeUnsubs = {};
  const activatedGroups = new Set();

  // Helper: Firestore 컬렉션 참조 반환
  const getCollectionRef = (name) => collection(db, 'artifacts', appId, 'public', 'data', name);

  // 로컬 캐시 사전 로드
  const initialCache = loadLocalCache();
  const hasCachedCore = initialCache.users && initialCache.users.length > 0;

  return {
    // ── 1. 상태 정의 (State) ──
    isDbLoading: !hasCachedCore,
    connectionError: null,
    
    // Core 데이터 (Local-First 캐시 즉각 주입)
    users: initialCache.users || [],
    vendors: initialCache.vendors || [],
    categories: initialCache.categories || [],
    costMaster: initialCache.costMaster || [],
    products: initialCache.products || [],
    notices: initialCache.notices || [],
    cjSettings: null,
    githubSettings: null,
    youtubeSettings: null,

    // Lazy 데이터 (Local-First 캐시 즉각 주입)
    inbounds: initialCache.inbounds || [],
    orders: initialCache.orders || [],
    orderCosts: initialCache.orderCosts || [],
    statsDaily: [],
    youtubers: [],
    promotions: [],
    requests: [],
    forecasts: [],

    // 필터 상태
    dateRange: (() => {
      const now = new Date();
      const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const to   = now.toISOString().split('T')[0];
      return { from, to };
    })(),
    activeTab: (() => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const tab = urlParams.get('tab');
        if (tab) return tab;
      } catch (e) {}
      return localStorage.getItem('erp_active_tab') || 'dashboard';
    })(),

    // ── 2. 구독 관리 (Subscriptions) ──
    
    // Core 데이터 구독 (로그인 완료 시 세션당 단 1회만 실행)
    subscribeCore: (user) => {
      if (!user) return;
      if (activatedGroups.has('core')) return () => {};
      activatedGroups.add('core');

      const timeout = setTimeout(() => set({ isDbLoading: false }), 4000);

      const unsubUsers = onSnapshot(getCollectionRef('users'), (s) => {
        const usersList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
        set({ users: usersList, isDbLoading: false });
        saveLocalCache({ users: usersList });
        if (s.empty) {
          addDoc(getCollectionRef('users'), { 
            id: 'admin', 
            name: '시스템 최고관리자', 
            role: 'admin',
            dept: '경영지원 / 전산실',
            permissions: ['all'],
            createdAt: new Date().toISOString()
          });
        }
      }, (e) => { 
        set({ connectionError: "데이터베이스 접근 권한(Rules)이 거부되었습니다.", isDbLoading: false }); 
      });

      const unsubCategories = onSnapshot(getCollectionRef('categories'), (s) => {
        if (s.empty) {
          const defaultCats = ['보관', '입고', '출고', '반품', '플랫폼 수수료'];
          defaultCats.forEach(name => addDoc(getCollectionRef('categories'), { name }));
        } else {
          const cList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
          set({ categories: cList });
          saveLocalCache({ categories: cList });
        }
      });

      const unsubVendors = onSnapshot(getCollectionRef('vendors'), (s) => {
        const vList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
        set({ vendors: vList });
        saveLocalCache({ vendors: vList });
      });
      const unsubCostMaster = onSnapshot(getCollectionRef('costMaster'), (s) => {
        const cmList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
        set({ costMaster: cmList });
        saveLocalCache({ costMaster: cmList });
      });
      const unsubProducts = onSnapshot(getCollectionRef('products'), (s) => {
        const pList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
        set({ products: pList });
        saveLocalCache({ products: pList });
      });
      
      const unsubNotices = onSnapshot(
        query(getCollectionRef('erpNotices'), orderBy('createdAt', 'desc'), limit(50)), 
        (s) => {
          const nList = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
          set({ notices: nList });
          saveLocalCache({ notices: nList });
        }
      );

      const unsubCj = onSnapshot(doc(getCollectionRef('cjSettings'), 'default'), (snap) => {
        if (snap.exists()) set({ cjSettings: { ...snap.data(), firestoreId: snap.id } });
        else set({ cjSettings: null });
      });

      const unsubGithub = onSnapshot(doc(getCollectionRef('githubSettings'), 'default'), (snap) => {
        if (snap.exists()) set({ githubSettings: { ...snap.data(), firestoreId: snap.id } });
        else set({ githubSettings: null });
      });

      const unsubYoutube = onSnapshot(doc(getCollectionRef('youtubeSettings'), 'default'), (snap) => {
        if (snap.exists()) set({ youtubeSettings: { ...snap.data(), firestoreId: snap.id } });
        else set({ youtubeSettings: null });
      });

      // 클린업 함수
      return () => {
        activatedGroups.delete('core');
        unsubUsers();
        unsubCategories();
        unsubVendors();
        unsubCostMaster();
        unsubProducts();
        unsubNotices();
        unsubCj();
        unsubGithub();
        unsubYoutube();
        clearTimeout(timeout);
      };
    },

    // Lazy 데이터 구독 (탭 전환 시 실행, 날짜 필터 변경 시 무한 재구독 원천 차단)
    subscribeLazy: (user, activeTab) => {
      if (!user || !activeTab) return;

      // 1. ERP 운영 그룹 (고정 키: 날짜 필터가 바뀌어도 중복 재구독하지 않음!)
      const erpTabs = [
        'dashboard', 'orders', 'inventory', 'vendor_sales', 'history', 
        'fulfillment', 'monthly_report', 'portfolio', 'naver_2p', 'naver_2p_detail'
      ];
      if (erpTabs.includes(activeTab)) {
        if (!activatedGroups.has('erp_operations')) {
          activatedGroups.add('erp_operations');

          const buildQuery = (collName) => {
            return query(getCollectionRef(collName), orderBy('date', 'desc'), limit(5000));
          };

          activeUnsubs['erp_inbounds'] = onSnapshot(buildQuery('inbounds'), (s) => {
            const list = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
            set({ inbounds: list });
            saveLocalCache({ inbounds: list });
          });
          activeUnsubs['erp_orders'] = onSnapshot(buildQuery('orders'), (s) => {
            const list = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
            set({ orders: list });
            saveLocalCache({ orders: list });
          });
          activeUnsubs['erp_orderCosts'] = onSnapshot(buildQuery('orderCosts'), (s) => {
            const list = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
            set({ orderCosts: list });
            saveLocalCache({ orderCosts: list });
          });
          activeUnsubs['erp_statsDaily'] = onSnapshot(query(getCollectionRef('stats_daily'), orderBy('date', 'desc'), limit(30)), (s) => {
            set({ statsDaily: s.docs.map(d => ({ ...d.data(), firestoreId: d.id })) });
          });
          activeUnsubs['erp_youtubers'] = onSnapshot(query(getCollectionRef('youtubers'), orderBy('name', 'asc')), (s) => {
            set({ youtubers: s.docs.map(d => ({ ...d.data(), firestoreId: d.id })) });
          });
        }
      }

      // 2. 프로모션 그룹
      const promoTabs = ['promotions', 'orders'];
      if (promoTabs.includes(activeTab) && !activatedGroups.has('promotions')) {
        activatedGroups.add('promotions');
        activeUnsubs['promotions'] = onSnapshot(getCollectionRef('promotions'), (s) => {
          set({ promotions: s.docs.map(d => ({ ...d.data(), firestoreId: d.id })) });
        });
      }

      // 3. 어드민 그룹
      if (activeTab === 'admin' && !activatedGroups.has('admin')) {
        activatedGroups.add('admin');
        activeUnsubs['requests'] = onSnapshot(query(getCollectionRef('erpRequests'), limit(300)), (s) => {
          const reqs = s.docs.map(d => ({ ...d.data(), firestoreId: d.id }));
          reqs.sort((a, b) => new Date(b.createdAt || b.timestamp || 0) - new Date(a.createdAt || a.timestamp || 0));
          set({ requests: reqs });
        });
        activeUnsubs['forecasts'] = onSnapshot(query(getCollectionRef('forecasts'), limit(200)), (s) => {
          set({ forecasts: s.docs.map(d => ({ ...d.data(), firestoreId: d.id })) });
        });
      }
    },

    unsubscribeAllLazy: () => {
      Object.values(activeUnsubs).forEach(unsub => {
        if (typeof unsub === 'function') unsub();
      });
      activatedGroups.clear();
      // lazy 데이터 초기화
      set({
        inbounds: [],
        orders: [],
        orderCosts: [],
        statsDaily: [],
        youtubers: [],
        promotions: [],
        requests: [],
        forecasts: []
      });
    },

    // ── 3. 액션 정의 (Actions) ──
    setDateRange: (range) => set({ dateRange: range }),
    setActiveTab: (tab) => set({ activeTab: tab }),

    // ── 4. 연산 파트 (Calculated Selectors) ──
    // 필요 시 store.getState()를 통해 직접 호출 가능한 연산 결과를 제공합니다.
    getCalculatedData: () => {
      const state = get();
      
      // FIFO 계산 실행
      const fifoEngine = calculateFifo(state.inbounds, state.orders, state.vendors);
      
      // 주문 처리
      const processedOrders = processOrders(
        state.orders, 
        state.orderCosts, 
        state.costMaster, 
        state.products, 
        fifoEngine, 
        state.promotions,
        state.vendors
      );

      // 계층형 재고
      const hierarchicalInventory = calculateHierarchicalInventory(
        fifoEngine, 
        state.products, 
        state.vendors, 
        state.costMaster
      );

      // 대시보드 통계
      const dashboardStats = getDashboardStats(
        processedOrders, 
        hierarchicalInventory, 
        state.products, 
        state.vendors, 
        state.promotions, 
        state.dateRange
      );

      return {
        fifoEngine,
        processedOrders,
        hierarchicalInventory,
        dashboardStats
      };
    }
  };
});
