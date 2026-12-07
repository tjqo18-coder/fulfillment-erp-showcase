import React, { useState, useMemo, useEffect, useCallback } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import { 
  ShieldCheck, Edit2, Trash2, Database, Globe, UserPlus, FileCheck, XCircle, Clock, 
  ChevronDown, ChevronUp, Search, LayoutGrid, List, CheckCircle2, AlertCircle, Video, 
  Monitor, Download, Key, Shield, UserCheck, X, Sparkles, Filter, Settings, Check,
  SlidersHorizontal, Layers, Users, Bell, ArrowRight, RefreshCw, FileSpreadsheet,
  Activity, Eye, UserX
} from 'lucide-react';
import { addDoc, updateDoc, doc, deleteDoc, getDoc, setDoc, onSnapshot, writeBatch, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { APP_VERSION } from '../version';
import { logAudit, fetchAuditLogs, getCachedAuditLogs } from '../utils/auditLogger';

// 시스템에서 제어할 수 있는 전체 메뉴(권한) 목록입니다.
const AVAILABLE_PERMISSIONS = [
  { id: 'dashboard', name: '종합 대시보드', group: 'ERP' },
  { id: 'monthly_report', name: '월별 리포트', group: 'ERP' },
  { id: 'monthly_platform_report', name: '월별 플랫폼 리포트', group: 'ERP' },
  { id: 'market_report', name: '오픈마켓 판매 보고서', group: 'ERP' },
  { id: 'open_market_category', name: '카테고리 매핑 관리', group: 'ERP' },
  { id: 'open_market_raw', name: '오픈마켓 로우 데이터', group: 'ERP' },
  { id: 'coupang_2p', name: '2P 쿠팡 실적 대시보드', group: 'ERP' },
  { id: 'coupang_2p_detail', name: '2P 쿠팡 판매 상세 내역', group: 'ERP' },
  { id: 'coupang_2p_upload', name: '2P 쿠팡 엑셀 업로드/관리', group: 'ERP' },
  { id: 'coupang_2p_category', name: '2P 쿠팡 카테고리 매핑', group: 'ERP' },
  { id: 'naver_2p', name: '2P 네이버 실적 대시보드', group: 'ERP' },
  { id: 'naver_2p_detail', name: '2P 네이버 판매 상세 내역', group: 'ERP' },
  { id: 'fulfillment', name: '네이버 2P 풀필먼트 관리', group: 'ERP' },
  { id: 'products', name: '상품 마스터', group: 'ERP' },
  { id: 'promotions', name: '프로모션 관리', group: 'ERP' },
  { id: 'orders', name: '네이버 2P 주문/반품 등록', group: 'ERP' },
  { id: 'inventory', name: '네이버 2P 입고/재고 관리', group: 'ERP' },
  { id: 'portfolio', name: '네이버 2P 포캐스트', group: 'ERP' },
  { id: 'history', name: '네이버 2P 통합 내역 조회', group: 'ERP' },
  { id: 'price_calculator', name: '제품 단가 계산기', group: 'ERP' },
  { id: 'admin', name: '어드민 관리', group: 'ERP' },
]

/**
 * 시스템 계정 및 권한 제어 토스 스타일 어드민 센터 컴포넌트
 */
export default function Admin({ 
  users = [], 
  requests = [],
  cjSettings,
  githubSettings,
  youtubeSettings,
  openModal, 
  deleteItem,
  getCollectionRef,
  currentUserData = null
}) {
  // ── 탭 네비게이션 상태 ('users' | 'requests' | 'apis' | 'version' | 'audit') ──
  const [activeTab, setActiveTab] = useState('users');

  // ── 감사 로그(Audit Trail) 상태 관리 ──
  const [auditLogs, setAuditLogs] = useState(() => getCachedAuditLogs());
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditDateFilter, setAuditDateFilter] = useState('all'); // 'all' | 'today' | '7d' | '30d'
  const [selectedAuditLog, setSelectedAuditLog] = useState(null);

  // 감사 로그 새로고침 핸들러
  const loadAuditData = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const fetched = await fetchAuditLogs(150);
      setAuditLogs(fetched);
    } catch (err) {
      console.error("감사 로그 조회 실패:", err);
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  // 감사 로그 탭 진입 시 최신 로그 자동 동기화
  useEffect(() => {
    if (activeTab === 'audit') {
      loadAuditData();
    }
  }, [activeTab, loadAuditData]);

  // 필터링된 감사 로그 목록
  const filteredAuditLogs = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    return auditLogs.filter(log => {
      // 1. 액션 필터
      if (auditActionFilter !== 'ALL' && log.action !== auditActionFilter) {
        return false;
      }

      // 2. 일자 필터
      if (auditDateFilter === 'today' && (!log.timestamp || !log.timestamp.startsWith(todayStr))) {
        return false;
      }
      if (auditDateFilter === '7d' && (!log.timestamp || log.timestamp < sevenDaysAgo)) {
        return false;
      }
      if (auditDateFilter === '30d' && (!log.timestamp || log.timestamp < thirtyDaysAgo)) {
        return false;
      }

      // 3. 검색어 필터
      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase();
        const matchName = log.userName?.toLowerCase().includes(q);
        const matchId = log.userId?.toLowerCase().includes(q);
        const matchEmail = log.userEmail?.toLowerCase().includes(q);
        const matchMenu = log.menu?.toLowerCase().includes(q);
        const matchDetails = log.details?.toLowerCase().includes(q);
        const matchTarget = log.targetId?.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchEmail && !matchMenu && !matchDetails && !matchTarget) {
          return false;
        }
      }

      return true;
    });
  }, [auditLogs, auditActionFilter, auditDateFilter, auditSearch]);

  // 감사 로그 CSV 다운로드 핸들러
  const handleExportAuditCsv = () => {
    if (filteredAuditLogs.length === 0) {
      alert('내보낼 감사 로그 데이터가 없습니다.');
      return;
    }

    const headers = ['일시', '작업구분', '메뉴', '작업자명', '계정ID/이메일', '부서/직급', '대상식별자', '상세내역'];
    const rows = filteredAuditLogs.map(l => [
      l.timestamp ? new Date(l.timestamp).toLocaleString() : '',
      l.action || '',
      `"${(l.menu || '').replace(/"/g, '""')}"`,
      `"${(l.userName || '').replace(/"/g, '""')}"`,
      `"${(l.userEmail || l.userId || '').replace(/"/g, '""')}"`,
      `"${((l.userDept ? l.userDept + ' ' : '') + (l.userRole || '')).trim()}"`,
      `"${(l.targetId || '').replace(/"/g, '""')}"`,
      `"${(l.details || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `감사로그_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 대기 중인 계정 신청서 목록 & 처리 완료 목록
  const pendingRequests = useMemo(() => {
    return requests?.filter(r => r.status === 'pending' && (!r.type || r.type === 'access')) || [];
  }, [requests]);

  const processedRequests = useMemo(() => {
    return requests?.filter(r => (r.status === 'approved' || r.status === 'rejected') && (!r.type || r.type === 'access')) || [];
  }, [requests]);

  // 대기 신청이 있으면 상단 배지 노출 및 알림
  const pendingCount = pendingRequests.length;
  const adminCount = useMemo(() => users.filter(u => u.permissions?.includes('admin')).length, [users]);
  const migratedCount = useMemo(() => users.filter(u => u.firebaseUid || u.email).length, [users]);

  // ── 검색 및 필터 ──
  const [searchKeyword, setSearchKeyword] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('card'); // 'card' | 'matrix'
  const [expandedUsers, setExpandedUsers] = useState({}); // { [userId]: { ERP: bool, DATA: bool } }

  // 신규 사용자 등록 폼 토글 및 상태
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserInput, setNewUserInput] = useState({ 
    id: '', 
    email: '',
    password: '', 
    name: '', 
    dept: '영업부', 
    role: '사원',
    preset: 'dashboard' 
  });

  // 상세 권한 선택 승인 모달 상태
  const [approvalModalReq, setApprovalModalReq] = useState(null);
  const [modalSelectedPerms, setModalSelectedPerms] = useState(['dashboard']);
  const [modalSelectedRole, setModalSelectedRole] = useState('사원');

  // 부서 목록 자동 추출
  const departmentList = useMemo(() => {
    const set = new Set();
    users.forEach(u => { if (u.dept) set.add(u.dept); });
    pendingRequests.forEach(r => { 
      const d = r.dept || r.department; 
      if (d) set.add(d); 
    });
    return Array.from(set);
  }, [users, pendingRequests]);

  // 필터링된 사용자 목록
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const kw = searchKeyword.toLowerCase();
      const matchKw = !kw || u.name?.toLowerCase().includes(kw) || u.id?.toLowerCase().includes(kw);
      const matchDept = deptFilter === 'ALL' || u.dept === deptFilter;
      return matchKw && matchDept;
    });
  }, [users, searchKeyword, deptFilter]);

  // ── 버전 관리 제어기 상태 ──
  const [versionConfig, setVersionConfig] = useState({
    minRequiredVersion: '1.4.0',
    latestVersion: '1.4.0',
    updateNotice: '보안 및 안정성 강화를 위해 최신 버전으로 업데이트해야 이용하실 수 있습니다.',
    downloadUrl: 'https://demo.fulfillflow.example.com'
  });
  const [isSavingVersion, setIsSavingVersion] = useState(false);

  useEffect(() => {
    try {
      const vRef = doc(db, 'systemConfig', 'version');
      const unsub = onSnapshot(vRef, (snap) => {
        if (snap.exists()) {
          setVersionConfig(prev => ({ ...prev, ...snap.data() }));
        }
      });
      return () => unsub();
    } catch (e) {}
  }, []);

  const handleSaveVersionConfig = async (e) => {
    e.preventDefault();
    if (!window.confirm(`[구버전 차단 경고]\n최소 요구 버전을 v${versionConfig.minRequiredVersion} (으)로 변경하시겠습니까?\n\n이 버전보다 낮은 구버전을 사용하는 사용자는 화면이 즉시 잠기며 최신 버전 다운로드 창이 표시됩니다.`)) {
      return;
    }
    setIsSavingVersion(true);
    try {
      const vRef = doc(db, 'systemConfig', 'version');
      await setDoc(vRef, {
        ...versionConfig,
        updatedAt: new Date().toISOString()
      });
      logAudit({
        action: 'UPDATE',
        menu: '버전 및 보안 정책',
        details: `최소 요구 버전 v${versionConfig.minRequiredVersion} / 최신 배포 v${versionConfig.latestVersion} 설정 저장`,
        user: currentUserData
      });
      alert('버전 정책이 성공적으로 적용되었습니다! 이제 최소 버전 미만은 즉시 차단됩니다.');
    } catch (err) {
      console.error(err);
      alert('버전 정책 저장 실패: ' + err.message);
    } finally {
      setIsSavingVersion(false);
    }
  };

  // ── 계정 신청 승인 핸들러 (runTransaction 기반 원자성 + 동시성 제어) ──
  const handleApproveRequest = async (req, customPerms = null, customRole = '사원') => {
    const targetUid = req.firebaseUid || req.uid;

    // 1. Firebase Auth UID 필수 검증 (누락 시 즉시 중단하여 불완전 승인 방지)
    if (!targetUid || typeof targetUid !== 'string' || targetUid.trim() === '') {
      alert('[승인 거부] 이메일 인증 UID가 누락된 비정상 신청서입니다. 유효한 UID가 없으면 승인할 수 없습니다.');
      return;
    }

    try {
      const targetId = req.desiredId || (req.name.replace(/\s/g, '').toLowerCase() + Math.floor(Math.random() * 1000));
      const targetDept = req.dept || req.department || '미지정';
      
      // 2. 신청서의 req.role을 절대 신뢰하지 않고, 관리자가 지정한 값만 반영 (기본: 사원)
      const assignedRole = (customRole && typeof customRole === 'string' && customRole.trim() !== '') ? customRole.trim() : '사원';
      const grantedPerms = (customPerms && customPerms.length > 0) ? customPerms : ['dashboard'];

      // 3. Firestore runTransaction으로 원자성(Atomicity) 및 동시성(Concurrency) 중복 승인 제어
      await runTransaction(db, async (transaction) => {
        const reqRef = doc(getCollectionRef('erpRequests'), req.firestoreId);
        const reqSnap = await transaction.get(reqRef);

        if (!reqSnap.exists()) {
          throw new Error('신청서가 존재하지 않습니다.');
        }

        const currentStatus = reqSnap.data().status;
        if (currentStatus === 'approved') {
          throw new Error('이미 다른 관리자에 의해 승인 처리된 신청서입니다.');
        }

        // 이미 동일 UID로 승인된 레코드가 있는지 검증
        const approvedRef = doc(db, 'approved_uids', targetUid);
        const approvedSnap = await transaction.get(approvedRef);
        if (approvedSnap.exists()) {
          throw new Error(`이미 승인 완료된 UID(@${targetUid})입니다. 중복 승인할 수 없습니다.`);
        }

        // A. users 문서 생성 (password 평문 제거, 보안 scrypt는 Firebase Auth로 관리)
        const userRef = doc(getCollectionRef('users'));
        transaction.set(userRef, {
          id: targetId,
          name: req.name,
          email: req.email ? req.email.trim().toLowerCase() : '',
          firebaseUid: targetUid,
          dept: targetDept,
          role: assignedRole, // 신청서 role을 무시하고 관리자가 지정한 역할만 부여
          permissions: grantedPerms,
          createdAt: new Date().toISOString()
        });

        // B. approved_uids 승인 플래그 생성
        transaction.set(approvedRef, {
          approvedAt: new Date().toISOString(),
          email: req.email ? req.email.trim().toLowerCase() : '',
          name: req.name,
          role: assignedRole,
          approvedBy: currentUserData?.email || 'admin'
        });

        // C. erpRequests 상태 approved 갱신
        transaction.update(reqRef, {
          status: 'approved',
          processedAt: new Date().toISOString(),
          grantedPermissions: grantedPerms,
          assignedRole: assignedRole
        });
      });

      logAudit({
        action: 'CREATE',
        menu: '계정 신청 승인',
        details: `사원 [${req.name}] 계정(@${targetId}) 트랜잭션 원자적 승인 완료 (부서: ${targetDept}, 직급: ${assignedRole}, 권한 ${grantedPerms.length}개 부여, UID: ${targetUid})`,
        targetId: targetId,
        user: currentUserData
      });

      setApprovalModalReq(null);
      alert(`[트랜잭션 승인 완료]\n이름: ${req.name}\n아이디: ${targetId}\n부서: ${targetDept}\n부여 직급: ${assignedRole}\n계정이 활성화되었습니다.`);
    } catch (err) {
      console.error(err);
      alert('[승인 실패 및 롤백] ' + err.message);
    }
  };

  const handleRejectRequest = async (reqId) => {
    if (!window.confirm('해당 계정 신청을 반려(거절)하시겠습니까?')) return;
    try {
      await updateDoc(doc(getCollectionRef('erpRequests'), reqId), {
        status: 'rejected',
        processedAt: new Date().toISOString()
      });
      logAudit({
        action: 'DELETE',
        menu: '계정 신청 승인',
        details: `계정 신청 반려 (신청서 ID: ${reqId})`,
        targetId: reqId,
        user: currentUserData
      });
      alert('신청이 반려 처리되었습니다.');
    } catch (err) {
      console.error(err);
      alert('반려 처리 오류');
    }
  };

  // ── 신규 사용자 직접 등록 핸들러 ──
  const handleAddUser = async (e) => {
    e?.preventDefault();
    if (!newUserInput.id || !newUserInput.name || !newUserInput.password) {
      alert('아이디, 이름, 비밀번호를 모두 입력해주세요.');
      return;
    }

    // 비밀번호 규칙 검증
    const passwordRegex = /^(?=.*[A-Z])(?=.*[!@#$%^&*(),.?":{}|<>]).{9,}$/;
    if (!passwordRegex.test(newUserInput.password)) {
      alert('비밀번호는 9자 이상이어야 하며, 대문자와 특수문자를 각각 최소 1개 이상 포함해야 합니다.');
      return;
    }

    // 초기 권한 세팅 (프리셋 반영)
    let initialPerms = ['dashboard'];
    if (newUserInput.preset === 'all') {
      initialPerms = AVAILABLE_PERMISSIONS.map(p => p.id);
    } else if (newUserInput.preset === 'erp') {
      initialPerms = Array.from(new Set([...AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP').map(p => p.id), 'dashboard']));
    } else if (newUserInput.preset === 'data') {
      initialPerms = Array.from(new Set([...AVAILABLE_PERMISSIONS.filter(p => p.group === 'DATA').map(p => p.id), 'dashboard']));
    }

    try {
      await addDoc(getCollectionRef('users'), {
        id: newUserInput.id.trim(),
        name: newUserInput.name.trim(),
        email: newUserInput.email?.trim().toLowerCase() || '',
        password: newUserInput.password,
        dept: newUserInput.dept || '영업부',
        role: newUserInput.role || '사원',
        permissions: initialPerms,
        createdAt: new Date().toISOString()
      });

      logAudit({
        action: 'CREATE',
        menu: '사용자 직접 등록',
        details: `신규 사원 [${newUserInput.name.trim()}] 계정(@${newUserInput.id.trim()}) 직접 등록 (${newUserInput.dept || '영업부'}/${newUserInput.role || '사원'}, 초기 권한: ${initialPerms.length}개)`,
        targetId: newUserInput.id.trim(),
        user: currentUserData
      });

      setNewUserInput({ id: '', email: '', password: '', name: '', dept: '영업부', role: '사원', preset: 'dashboard' });
      setIsAddUserOpen(false);
      alert(`계정(@${newUserInput.id})이 성공적으로 생성되었습니다.`);
    } catch (error) {
      console.error("계정 생성 실패:", error);
      alert("계정 생성 실패: " + error.message);
    }
  };

  // ── 개별 권한 토글 핸들러 ──
  const togglePermission = async (user, tabId) => {
    const hasPermission = user.permissions?.includes(tabId);
    const nextPermissions = hasPermission 
      ? user.permissions.filter(p => p !== tabId) 
      : [...(user.permissions || []), tabId];

    try {
      await updateDoc(doc(getCollectionRef('users'), user.firestoreId), { 
        permissions: nextPermissions 
      });
      logAudit({
        action: 'PERMISSION',
        menu: '사용자 권한 관리',
        details: `[${user.name}(@${user.id})] '${tabId}' 권한 ${hasPermission ? '회수(OFF)' : '부여(ON)'}`,
        targetId: user.id,
        user: currentUserData
      });
    } catch (error) {
      console.error("권한 업데이트 실패:", error);
    }
  };

  // ── 원클릭 권한 프리셋 일괄 적용 ──
  const applyPermissionPreset = async (user, presetType) => {
    let nextPerms = [];
    const erpIds = AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP').map(p => p.id);
    const dataIds = AVAILABLE_PERMISSIONS.filter(p => p.group === 'DATA').map(p => p.id);

    if (presetType === 'all') {
      if (!window.confirm(`[슈퍼 관리자 권한 부여]\n${user.name} 계정에 모든 메뉴(ERP + 데이터센터 + 어드민)의 전체 접근 권한을 부여하시겠습니까?`)) return;
      nextPerms = AVAILABLE_PERMISSIONS.map(p => p.id);
    } else if (presetType === 'erp') {
      nextPerms = Array.from(new Set([...erpIds, 'dashboard']));
    } else if (presetType === 'data') {
      nextPerms = Array.from(new Set([...dataIds, 'dashboard']));
    } else if (presetType === 'viewer') {
      nextPerms = ['dashboard', 'monthly_report', 'monthly_platform_report', 'market_report'];
    } else if (presetType === 'clear') {
      if (!window.confirm(`${user.name} 계정의 권한을 대시보드 1개만 남기고 모두 초기화하시겠습니까?`)) return;
      nextPerms = ['dashboard'];
    }

    try {
      await updateDoc(doc(getCollectionRef('users'), user.firestoreId), { 
        permissions: nextPerms 
      });
      logAudit({
        action: 'PERMISSION',
        menu: '사용자 권한 프리셋',
        details: `[${user.name}(@${user.id})] 권한 프리셋 '${presetType}' 적용 (${nextPerms.length}개 메뉴)`,
        targetId: user.id,
        user: currentUserData
      });
    } catch (error) {
      console.error("권한 프리셋 실패:", error);
      alert("권한 업데이트에 실패했습니다.");
    }
  };

  const handleDeleteUser = async (user) => {
    if (users.length <= 1) {
      alert("최소 한 명의 관리자 계정은 유지되어야 합니다.");
      return;
    }
    if (window.confirm(`[경고] ${user.name}(@${user.id}) 계정을 영구 삭제하시겠습니까?\n삭제 후에는 복구할 수 없습니다.`)) {
      await deleteItem('user', user.firestoreId);
      
      // approved_uids 문서도 함께 삭제하여 승인 권한(DB 접근) 즉시 회수!
      if (user.firebaseUid) {
        try {
          await deleteDoc(doc(db, 'approved_uids', user.firebaseUid));
        } catch (e) {
          console.warn('approved_uids 삭제 건너뜀 (이미 없거나 권한 없음):', e);
        }
      }

      logAudit({
        action: 'DELETE',
        menu: '사용자 관리',
        details: `[${user.name}(@${user.id})] 사원 계정 영구 삭제 및 승인 권한(approved_uids) 즉시 회수 (부서: ${user.dept}, 직급: ${user.role})`,
        targetId: user.id,
        user: currentUserData
      });
    }
  };

  const toggleUserGroup = (userId, groupId) => {
    setExpandedUsers(prev => ({
      ...prev,
      [userId]: {
        ...(prev[userId] || {}),
        [groupId]: !prev[userId]?.[groupId]
      }
    }));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 text-[#191f28] max-w-[1600px] mx-auto pb-16">
      
      {/* ── 1. 상단 미니멀 토스 헤더 ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 sm:p-8 rounded-2xl border border-[#e5e8eb] shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#3182f6] flex items-center justify-center font-black">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#191f28]">
                시스템 관리 센터
              </h2>
              <p className="text-xs font-semibold text-[#8b95a1]">
                사원 계정 승인, 메뉴별 접근 권한 제어 및 핵심 API 연동을 직관적으로 관리합니다.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={() => {
              const link = document.createElement('a');
              link.href = './release/ERP PRO Setup 1.0.0.exe';
              link.download = 'ERP PRO Setup 1.0.0.exe';
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            className="flex-1 md:flex-initial flex items-center justify-center gap-2 bg-[#191f28] hover:bg-black text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all whitespace-nowrap cursor-pointer"
            title="Windows 전용 데스크톱 프로그램 (.exe) 설치 파일 다운로드"
          >
            <Monitor size={15} /> PC 전용 앱 (.exe)
            <Download size={13} className="opacity-70" />
          </button>
        </div>
      </div>

      {/* ── 2. 핵심 KPI 상태 카드 요약 (4열 그리드) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 승인 대기 신청 (강조) */}
        <div 
          onClick={() => setActiveTab('requests')}
          className={`p-5 rounded-2xl border transition-all cursor-pointer select-none active:scale-[0.98] ${
            pendingCount > 0 
              ? 'bg-amber-50/80 border-amber-300 shadow-sm hover:border-amber-400' 
              : 'bg-white border-[#e5e8eb] shadow-sm hover:border-blue-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-bold ${pendingCount > 0 ? 'text-amber-800' : 'text-[#8b95a1]'}`}>
              계정 승인 대기
            </span>
            {pendingCount > 0 ? (
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
            ) : (
              <CheckCircle2 size={16} className="text-emerald-500" />
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <span className={`text-2xl font-black ${pendingCount > 0 ? 'text-amber-600' : 'text-[#191f28]'}`}>
              {pendingCount}
            </span>
            <span className="text-xs font-bold text-[#8b95a1]">건 대기중</span>
          </div>
          <p className={`text-[11px] font-semibold mt-1 truncate ${pendingCount > 0 ? 'text-amber-700' : 'text-[#8b95a1]'}`}>
            {pendingCount > 0 ? '클릭하여 즉시 승인/반려 검토' : '모든 계정 신청 처리 완료'}
          </p>
        </div>

        {/* 전체 등록 사원 */}
        <div 
          onClick={() => setActiveTab('users')}
          className="p-5 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm hover:border-blue-200 transition-all cursor-pointer select-none"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#8b95a1]">전체 등록 사원</span>
            <Users size={16} className="text-[#3182f6]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#191f28]">{users.length}</span>
            <span className="text-xs font-bold text-[#8b95a1]">명</span>
          </div>
          <p className="text-[11px] font-semibold text-[#8b95a1] mt-1">
            이메일 보안 전환: <strong className="text-emerald-600 font-bold">{migratedCount}</strong> / {users.length}명
          </p>
        </div>

        {/* 시스템 관리자 */}
        <div 
          onClick={() => setActiveTab('users')}
          className="p-5 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm hover:border-blue-200 transition-all cursor-pointer select-none"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#8b95a1]">시스템 관리자</span>
            <Shield size={16} className="text-indigo-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-indigo-600">{adminCount}</span>
            <span className="text-xs font-bold text-[#8b95a1]">명 보유</span>
          </div>
          <p className="text-[11px] font-semibold text-[#8b95a1] mt-1">
            전체 어드민 제어 권한자
          </p>
        </div>

        {/* 시스템 클라이언트 버전 */}
        <div 
          onClick={() => setActiveTab('version')}
          className="p-5 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm hover:border-blue-200 transition-all cursor-pointer select-none"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#8b95a1]">시스템 배포 버전</span>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
              최신
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#191f28]">v{APP_VERSION}</span>
            <span className="text-xs font-bold text-[#8b95a1]">(서버 최소 v{versionConfig.minRequiredVersion})</span>
          </div>
          <p className="text-[11px] font-semibold text-[#8b95a1] mt-1 truncate">
            구버전 자동 차단 정책 가동중
          </p>
        </div>
      </div>

      {/* ── 3. 대기 신청 상단 알림 배너 (1건 이상 시 상시 노출) ── */}
      {pendingCount > 0 && activeTab !== 'requests' && (
        <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl p-4 sm:p-5 text-white shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Bell size={18} className="animate-bounce" />
            </div>
            <div>
              <p className="text-sm font-black">
                승인 대기 중인 신규 계정 신청이 {pendingCount}건 있습니다.
              </p>
              <p className="text-xs text-amber-100 font-medium">
                로그인 화면에서 사원이 신청한 계정을 검토하고 권한을 부여하세요.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('requests')}
            className="bg-white text-amber-700 hover:bg-amber-50 px-4 py-2 rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5 shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            신청 확인 및 승인 <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* ── 4. 토스 스타일 세그먼트 탭 메뉴 ── */}
      <div className="flex items-center gap-2 p-1.5 bg-[#e5e8eb]/70 rounded-2xl overflow-x-auto custom-scrollbar">
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'users'
              ? 'bg-white text-[#191f28] shadow-sm font-black'
              : 'text-[#8b95a1] hover:text-[#191f28]'
          }`}
        >
          <Users size={16} className={activeTab === 'users' ? 'text-[#3182f6]' : ''} />
          사용자 및 권한 관리 ({users.length})
        </button>

        <button
          onClick={() => setActiveTab('requests')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'requests'
              ? 'bg-white text-[#191f28] shadow-sm font-black'
              : 'text-[#8b95a1] hover:text-[#191f28]'
          }`}
        >
          <UserPlus size={16} className={activeTab === 'requests' ? 'text-amber-500' : ''} />
          계정 신청 승인
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-white animate-pulse">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('apis')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'apis'
              ? 'bg-white text-[#191f28] shadow-sm font-black'
              : 'text-[#8b95a1] hover:text-[#191f28]'
          }`}
        >
          <Database size={16} className={activeTab === 'apis' ? 'text-indigo-600' : ''} />
          시스템 연동 API (CJ / GitHub / YouTube)
        </button>

        <button
          onClick={() => setActiveTab('version')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'version'
              ? 'bg-white text-[#191f28] shadow-sm font-black'
              : 'text-[#8b95a1] hover:text-[#191f28]'
          }`}
        >
          <Shield size={16} className={activeTab === 'version' ? 'text-rose-600' : ''} />
          버전 및 보안 정책
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'audit'
              ? 'bg-white text-[#191f28] shadow-sm font-black'
              : 'text-[#8b95a1] hover:text-[#191f28]'
          }`}
        >
          <Clock size={16} className={activeTab === 'audit' ? 'text-emerald-500' : ''} />
          감사 로그 (Audit Trail)
          {auditLogs.length > 0 && (
            <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-emerald-100 text-emerald-700">
              {auditLogs.length}
            </span>
          )}
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          탭 1: 사용자 및 권한 관리 (Users & Permissions)
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'users' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          
          {/* 상단 툴바 (검색, 부서 필터, 뷰 전환, 신규 등록 버튼) */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#e5e8eb] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              {/* 검색창 */}
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b95a1]" />
                <input 
                  type="text"
                  placeholder="이름 또는 ID 검색..."
                  value={searchKeyword}
                  onChange={e => setSearchKeyword(e.target.value)}
                  className="w-full bg-[#f2f4f6] border border-transparent focus:border-[#3182f6] rounded-xl py-2 pl-10 pr-4 text-xs font-bold text-[#191f28] outline-none transition-all"
                />
                {searchKeyword && (
                  <button 
                    onClick={() => setSearchKeyword('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a1] hover:text-[#191f28]"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* 부서 필터 */}
              <select
                value={deptFilter}
                onChange={e => setDeptFilter(e.target.value)}
                className="bg-[#f2f4f6] border border-transparent focus:border-[#3182f6] rounded-xl px-3 py-2 text-xs font-bold text-[#191f28] outline-none transition-all cursor-pointer"
              >
                <option value="ALL">전체 부서 ({users.length})</option>
                {departmentList.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {/* 뷰 전환 */}
              <div className="flex bg-[#f2f4f6] p-1 rounded-xl gap-1">
                <button 
                  onClick={() => setViewMode('card')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === 'card' ? 'bg-white text-[#3182f6] shadow-sm' : 'text-[#8b95a1] hover:text-[#191f28]'
                  }`}
                  title="카드 뷰"
                >
                  <LayoutGrid size={15} />
                </button>
                <button 
                  onClick={() => setViewMode('matrix')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === 'matrix' ? 'bg-white text-[#3182f6] shadow-sm' : 'text-[#8b95a1] hover:text-[#191f28]'
                  }`}
                  title="전체 매트릭스 뷰"
                >
                  <List size={15} />
                </button>
              </div>

              {/* 신규 계정 추가 토글 버튼 */}
              <button
                onClick={() => setIsAddUserOpen(!isAddUserOpen)}
                className="flex items-center gap-1.5 bg-[#3182f6] hover:bg-[#2272eb] text-white px-4 py-2 rounded-xl text-xs font-black shadow-sm active:scale-95 transition-all whitespace-nowrap cursor-pointer"
              >
                <UserPlus size={15} />
                <span>{isAddUserOpen ? '닫기' : '신규 계정 등록'}</span>
              </button>
            </div>
          </div>

          {/* 신규 계정 생성 패널 (토글) */}
          {isAddUserOpen && (
            <div className="bg-white p-6 rounded-2xl border-2 border-blue-200 shadow-md animate-in slide-in-from-top-3 duration-200">
              <div className="flex items-center justify-between pb-4 border-b border-[#e5e8eb] mb-4">
                <div className="flex items-center gap-2">
                  <UserPlus size={18} className="text-[#3182f6]" />
                  <h3 className="text-sm font-black text-[#191f28]">새 사원 계정 직접 등록</h3>
                </div>
                <button onClick={() => setIsAddUserOpen(false)} className="text-[#8b95a1] hover:text-[#191f28]">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddUser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">사원 이름 *</label>
                    <input 
                      type="text"
                      required
                      placeholder="예: 홍길동"
                      value={newUserInput.name}
                      onChange={e => setNewUserInput({ ...newUserInput, name: e.target.value })}
                      className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">공식 이메일 주소</label>
                    <input 
                      type="email"
                      placeholder="user@example.com"
                      value={newUserInput.email}
                      onChange={e => setNewUserInput({ ...newUserInput, email: e.target.value })}
                      className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">사용자 ID *</label>
                    <input 
                      type="text"
                      required
                      placeholder="예: gildong12"
                      value={newUserInput.id}
                      onChange={e => setNewUserInput({ ...newUserInput, id: e.target.value.toLowerCase().replace(/\s/g, '') })}
                      className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">소속 부서 / 직급</label>
                    <div className="flex gap-2">
                      <input 
                        type="text"
                        placeholder="부서 (영업부)"
                        value={newUserInput.dept}
                        onChange={e => setNewUserInput({ ...newUserInput, dept: e.target.value })}
                        className="w-1/2 bg-[#f2f4f6] rounded-xl px-3 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                      />
                      <input 
                        type="text"
                        placeholder="직급 (사원)"
                        value={newUserInput.role}
                        onChange={e => setNewUserInput({ ...newUserInput, role: e.target.value })}
                        className="w-1/2 bg-[#f2f4f6] rounded-xl px-3 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">
                      비밀번호 * <span className="text-[10px] text-rose-500 font-normal">(9자+)</span>
                    </label>
                    <input 
                      type="password"
                      required
                      placeholder="9자 이상, 대문자/특수 포함"
                      value={newUserInput.password}
                      onChange={e => setNewUserInput({ ...newUserInput, password: e.target.value })}
                      className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#191f28] outline-none focus:ring-2 focus:ring-[#3182f6]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#8b95a1]">초기 부여 권한:</span>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                      <input 
                        type="radio" 
                        name="preset" 
                        checked={newUserInput.preset === 'dashboard'} 
                        onChange={() => setNewUserInput({ ...newUserInput, preset: 'dashboard' })} 
                      />
                      기본(대시보드)
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                      <input 
                        type="radio" 
                        name="preset" 
                        checked={newUserInput.preset === 'erp'} 
                        onChange={() => setNewUserInput({ ...newUserInput, preset: 'erp' })} 
                      />
                      ERP 전체
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                      <input 
                        type="radio" 
                        name="preset" 
                        checked={newUserInput.preset === 'data'} 
                        onChange={() => setNewUserInput({ ...newUserInput, preset: 'data' })} 
                      />
                      데이터센터 전체
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                      <input 
                        type="radio" 
                        name="preset" 
                        checked={newUserInput.preset === 'all'} 
                        onChange={() => setNewUserInput({ ...newUserInput, preset: 'all' })} 
                      />
                      슈퍼 관리자(전체)
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="bg-[#3182f6] hover:bg-[#2272eb] text-white px-6 py-2.5 rounded-xl text-xs font-black shadow-sm active:scale-95 transition-all cursor-pointer"
                  >
                    새 계정 즉시 생성
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ── 사용자 카드 뷰 ── */}
          {viewMode === 'card' ? (
            <div className="grid grid-cols-1 gap-3">
              {filteredUsers.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-[#e5e8eb] text-center">
                  <Users size={36} className="mx-auto text-[#8b95a1] mb-2 opacity-50" />
                  <p className="text-sm font-bold text-[#8b95a1]">검색 조건과 일치하는 사용자가 없습니다.</p>
                </div>
              ) : (
                filteredUsers.map(u => {
                  const isAdmin = u.permissions?.includes('admin');
                  const erpPerms = AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP');
                  const dataPerms = AVAILABLE_PERMISSIONS.filter(p => p.group === 'DATA');
                  const erpCount = erpPerms.filter(p => u.permissions?.includes(p.id)).length;
                  const dataCount = dataPerms.filter(p => u.permissions?.includes(p.id)).length;
                  const isErpOpen = expandedUsers[u.id]?.ERP ?? false;
                  const isDataOpen = expandedUsers[u.id]?.DATA ?? false;

                  return (
                    <div 
                      key={u.firestoreId} 
                      className="bg-white p-5 rounded-2xl border border-[#e5e8eb] shadow-sm hover:shadow-md transition-all space-y-4"
                    >
                      {/* 사용자 상단 행: 기본 정보 + 원클릭 프리셋 버튼 + 관리 버튼 */}
                      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        {/* 프로필 & 기본 정보 */}
                        <div className="flex items-center gap-3.5 min-w-[220px]">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-base shadow-sm ${
                            isAdmin 
                              ? 'bg-gradient-to-tr from-indigo-600 to-blue-600 text-white' 
                              : 'bg-[#191f28] text-white'
                          }`}>
                            {u.name?.[0] || 'U'}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-[#191f28]">{u.name}</span>
                              <span className="text-xs font-mono text-[#8b95a1]">@{u.id}</span>
                              {isAdmin && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  관리자
                                </span>
                              )}
                              {u.firebaseUid || u.email ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1" title={u.email || '이메일 인증 완료'}>
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  이메일 연동됨
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1" title="기존 평문 ID 로그인 계정 (미전환)">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                  기존 ID
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-[#8b95a1] font-medium mt-0.5 flex-wrap">
                              <span>{u.dept || '부서 미지정'}</span>
                              <span>•</span>
                              <span>{u.role || '사원'}</span>
                              {u.email && (
                                <>
                                  <span>•</span>
                                  <span className="text-[#3182f6] font-mono font-bold">{u.email}</span>
                                </>
                              )}
                              <span>•</span>
                              <span className="text-[#3182f6] font-bold">
                                총 {u.permissions?.length || 0}개 권한
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 원클릭 권한 프리셋 버튼 (빠른 부여) */}
                        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
                          <span className="text-[11px] font-bold text-[#8b95a1] mr-1 hidden sm:inline">빠른 권한:</span>
                          <button
                            type="button"
                            onClick={() => applyPermissionPreset(u, 'erp')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-[#3182f6] border border-blue-200 active:scale-95 transition-all cursor-pointer"
                            title="ERP 풀필먼트 전체 메뉴 권한을 부여합니다"
                          >
                            ERP 전체
                          </button>
                          <button
                            type="button"
                            onClick={() => applyPermissionPreset(u, 'data')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 active:scale-95 transition-all cursor-pointer"
                            title="데이터 센터 전체 메뉴 권한을 부여합니다"
                          >
                            데이터 전체
                          </button>
                          <button
                            type="button"
                            onClick={() => applyPermissionPreset(u, 'all')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 active:scale-95 transition-all cursor-pointer"
                            title="모든 메뉴에 대한 최고 관리자 권한을 부여합니다"
                          >
                            슈퍼 관리자
                          </button>
                          <button
                            type="button"
                            onClick={() => applyPermissionPreset(u, 'clear')}
                            className="px-2 py-1.5 rounded-lg text-[11px] font-bold bg-gray-50 hover:bg-gray-100 text-gray-500 border border-gray-200 active:scale-95 transition-all cursor-pointer"
                            title="대시보드 외 모든 권한을 초기화합니다"
                          >
                            초기화
                          </button>
                        </div>

                        {/* 액션 버튼 (수정, 삭제) */}
                        <div className="flex items-center gap-1.5 shrink-0 ml-auto lg:ml-0">
                          <button 
                            onClick={() => openModal('user', u, u.firestoreId)}
                            className="p-2 rounded-xl text-[#8b95a1] hover:text-[#3182f6] hover:bg-blue-50 transition-colors cursor-pointer"
                            title="사용자 정보 수정"
                          >
                            <Edit2 size={16} />
                          </button>
                          {users.length > 1 && (
                            <button 
                              onClick={() => handleDeleteUser(u)}
                              className="p-2 rounded-xl text-[#8b95a1] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="계정 삭제"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 권한 그룹 토글 카드 (ERP & DATA) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#f2f4f6]">
                        {/* ERP 그룹 */}
                        <div className="bg-[#f8f9fa] rounded-xl p-3.5 border border-[#e5e8eb]">
                          <div 
                            className="flex items-center justify-between cursor-pointer select-none"
                            onClick={() => toggleUserGroup(u.id, 'ERP')}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-[#3182f6]"></span>
                              <span className="text-xs font-bold text-[#191f28]">2P 풀필먼트(ERP)</span>
                              <span className="text-[11px] font-bold text-[#3182f6]">
                                ({erpCount}/{erpPerms.length})
                              </span>
                            </div>
                            <span className="text-xs text-[#8b95a1]">
                              {isErpOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </span>
                          </div>

                          {isErpOpen && (
                            <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#e5e8eb] animate-in fade-in duration-200">
                              {erpPerms.map(p => {
                                const has = u.permissions?.includes(p.id);
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => togglePermission(u, p.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                      has 
                                        ? 'bg-[#3182f6] text-white shadow-sm' 
                                        : 'bg-white text-[#8b95a1] border border-[#e5e8eb] hover:border-blue-300'
                                    }`}
                                  >
                                    <Check size={11} className={has ? 'opacity-100' : 'opacity-0'} />
                                    <span>{p.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* 데이터 센터 그룹 */}
                        <div className="bg-[#f8f9fa] rounded-xl p-3.5 border border-[#e5e8eb]">
                          <div 
                            className="flex items-center justify-between cursor-pointer select-none"
                            onClick={() => toggleUserGroup(u.id, 'DATA')}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                              <span className="text-xs font-bold text-[#191f28]">데이터 센터</span>
                              <span className="text-[11px] font-bold text-amber-600">
                                ({dataCount}/{dataPerms.length})
                              </span>
                            </div>
                            <span className="text-xs text-[#8b95a1]">
                              {isDataOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </span>
                          </div>

                          {isDataOpen && (
                            <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#e5e8eb] animate-in fade-in duration-200">
                              {dataPerms.map(p => {
                                const has = u.permissions?.includes(p.id);
                                const isAction = p.id.startsWith('can_') || p.id.includes('_can_');
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => togglePermission(u, p.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                      has 
                                        ? 'bg-amber-500 text-white shadow-sm' 
                                        : isAction
                                          ? 'bg-white text-[#8b95a1] border border-amber-200 border-dashed hover:border-amber-400'
                                          : 'bg-white text-[#8b95a1] border border-[#e5e8eb] hover:border-amber-300'
                                    }`}
                                  >
                                    <Check size={11} className={has ? 'opacity-100' : 'opacity-0'} />
                                    <span>{p.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* ── 전체 권한 매트릭스 뷰 ── */
            <AdminMatrix 
              users={filteredUsers} 
              permissions={AVAILABLE_PERMISSIONS} 
              togglePermission={togglePermission} 
              handleDeleteUser={handleDeleteUser}
              openModal={openModal}
            />
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          탭 2: 계정 신청 승인 관리 (Account Requests)
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'requests' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* 섹션 1: 대기 중인 신청 */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#e5e8eb] shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-4 border-b border-[#e5e8eb]">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#191f28] flex items-center gap-2">
                  <UserPlus size={20} className="text-amber-500" />
                  승인 대기 중인 계정 신청 ({pendingRequests.length}건)
                </h3>
                <p className="text-xs font-semibold text-[#8b95a1] mt-0.5">
                  로그인 화면에서 사원들이 직접 제출한 계정 생성 신청 내역입니다. 승인 시 계정이 즉시 활성화됩니다.
                </p>
              </div>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="py-16 text-center bg-[#f8f9fa] rounded-2xl border border-dashed border-[#e5e8eb]">
                <CheckCircle2 size={40} className="mx-auto text-emerald-500 mb-3" />
                <p className="text-sm font-black text-[#191f28]">현재 승인 대기 중인 신청이 없습니다.</p>
                <p className="text-xs text-[#8b95a1] font-semibold mt-1">
                  사원이 로그인 화면에서 [계정 신청]을 완료하면 이곳에 즉시 실시간으로 나타납니다.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingRequests.map(req => {
                  const dept = req.dept || req.department || '미지정';
                  const role = req.role || '사원';
                  const dateStr = req.createdAt ? req.createdAt.split('T')[0] : '';
                  const timeStr = req.createdAt && req.createdAt.includes('T') ? req.createdAt.split('T')[1].slice(0, 5) : '';

                  return (
                    <div 
                      key={req.firestoreId} 
                      className="bg-amber-50/40 border-2 border-amber-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-amber-300 transition-all"
                    >
                      <div className="space-y-3">
                        {/* 신청자 인적사항 */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-amber-500 text-white font-black flex items-center justify-center text-base shadow-sm">
                              {req.name?.[0] || '신'}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-base font-black text-[#191f28]">{req.name}</p>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                                  {dept} / {role}
                                </span>
                              </div>
                              <div className="flex flex-col text-xs font-mono mt-0.5">
                                {req.email ? (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[#3182f6] font-bold">{req.email}</span>
                                    {req.emailVerified ? (
                                      <span className="px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                        인증완료 🟢
                                      </span>
                                    ) : null}
                                  </div>
                                ) : (
                                  <span className="text-[#8b95a1]">식별 ID: @{req.desiredId}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-[#8b95a1] font-medium">
                            <span className="flex items-center gap-1 justify-end font-bold text-gray-500">
                              <Clock size={12} /> {dateStr}
                            </span>
                            <span>{timeStr}</span>
                          </div>
                        </div>

                        {/* 신청 사유 */}
                        <div className="bg-white p-3.5 rounded-xl border border-amber-100 text-xs text-[#191f28]">
                          <p className="text-[10px] font-bold text-[#8b95a1] uppercase mb-1">신청 사유</p>
                          <p className="font-medium italic leading-relaxed text-gray-700">
                            "{req.reason || '사유 미입력'}"
                          </p>
                        </div>
                      </div>

                      {/* 승인 및 반려 액션 */}
                      <div className="space-y-2 pt-2 border-t border-amber-200/60">
                        <div className="flex flex-wrap gap-2">
                          {/* 원클릭 기본 승인 */}
                          <button
                            type="button"
                            onClick={() => handleApproveRequest(req, ['dashboard'])}
                            className="flex-1 bg-[#3182f6] hover:bg-[#2272eb] text-white py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                            title="기본 대시보드 권한으로 즉시 승인합니다"
                          >
                            <FileCheck size={15} /> 기본 승인
                          </button>

                          {/* ERP 권한으로 승인 */}
                          <button
                            type="button"
                            onClick={() => {
                              const erpIds = AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP').map(p => p.id);
                              handleApproveRequest(req, Array.from(new Set([...erpIds, 'dashboard'])));
                            }}
                            className="bg-blue-50 hover:bg-blue-100 text-[#3182f6] border border-blue-200 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
                            title="ERP 전체 권한을 부여하여 승인합니다"
                          >
                            ERP 전체 부여
                          </button>

                          {/* 상세 권한 선택 승인 모달 열기 */}
                          <button
                            type="button"
                            onClick={() => {
                              setApprovalModalReq(req);
                              setModalSelectedPerms(['dashboard']);
                            }}
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
                            title="승인 시 부여할 권한을 직접 선택합니다"
                          >
                            <SlidersHorizontal size={14} /> 권한 지정...
                          </button>

                          {/* 반려 */}
                          <button
                            type="button"
                            onClick={() => handleRejectRequest(req.firestoreId)}
                            className="bg-white hover:bg-rose-50 text-rose-500 border border-rose-200 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
                          >
                            <XCircle size={14} /> 반려
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 섹션 2: 최근 처리 완료된 신청 내역 (이력) */}
          {processedRequests.length > 0 && (
            <div className="bg-white p-6 rounded-2xl border border-[#e5e8eb] shadow-sm space-y-4">
              <h4 className="text-sm font-black text-[#191f28] flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-500" />
                최근 처리된 신청 이력 ({processedRequests.length}건)
              </h4>

              <div className="divide-y divide-[#f2f4f6] max-h-72 overflow-y-auto custom-scrollbar">
                {processedRequests.slice(0, 15).map(req => {
                  const isApproved = req.status === 'approved';
                  return (
                    <div key={req.firestoreId} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {isApproved ? '승인완료' : '반려됨'}
                        </span>
                        <span className="font-black text-[#191f28]">{req.name}</span>
                        <span className="text-[#8b95a1] font-mono">(@{req.desiredId})</span>
                        <span className="text-[#8b95a1]">[{req.dept || req.department || '미지정'}]</span>
                      </div>
                      <span className="text-[11px] text-[#8b95a1] font-medium">
                        {req.processedAt ? req.processedAt.split('T')[0] : (req.createdAt ? req.createdAt.split('T')[0] : '')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          탭 3: 시스템 연동 API 설정 (APIs)
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'apis' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-in fade-in duration-200">
          
          {/* CJ대한통운 Fulfillment API */}
          <div className="bg-white p-6 rounded-2xl border border-[#e5e8eb] shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black">
                  <Database size={20} />
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                  cjSettings?.isLive ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {cjSettings?.isLive ? '실운영 (Live)' : '테스트 (Staging)'}
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-[#191f28]">CJ대한통운 물류 API</h3>
                <p className="text-xs font-semibold text-[#8b95a1] mt-1">
                  주문/입고/재고 데이터를 CJ대한통운 eFLEX 물류 시스템과 실시간 연동합니다.
                </p>
              </div>

              <div className="space-y-2 bg-[#f8f9fa] p-3.5 rounded-xl border border-[#e5e8eb] text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">API ID</span>
                  <span className="font-bold text-[#191f28]">{cjSettings?.apiId || '미설정'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">창고 코드</span>
                  <span className="font-bold text-[#191f28]">{cjSettings?.whCd || '미설정'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">고객사 ID</span>
                  <span className="font-bold text-[#191f28]">{cjSettings?.strrId || '미설정'}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openModal('settings', cjSettings || { apiId: '', securityCd: '', whCd: '', strrId: '', isLive: false })}
              className="w-full bg-[#191f28] hover:bg-black text-white py-2.5 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              {cjSettings ? 'CJ API 설정 정보 수정' : 'CJ API 연결 정보 등록'}
            </button>
          </div>

          {/* GitHub Danawa Scraper 자동화 */}
          <div className="bg-white p-6 rounded-2xl border border-[#e5e8eb] shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black">
                  <Globe size={20} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-700">
                  GitHub Actions
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-[#191f28]">자동화 워크플로우 연동</h3>
                <p className="text-xs font-semibold text-[#8b95a1] mt-1">
                  외부 데이터 동기화(GitHub Actions) 원격 제어용 설정입니다.
                </p>
              </div>

              <div className="space-y-2 bg-[#f8f9fa] p-3.5 rounded-xl border border-[#e5e8eb] text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">Repository</span>
                  <span className="font-bold text-[#191f28] truncate max-w-[140px]">
                    {githubSettings ? `${githubSettings.owner}/${githubSettings.repo_name}` : '미설정'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">Access Token</span>
                  <span className="font-bold text-purple-600">
                    {githubSettings?.pat ? '••••••••••••••••' : '미등록'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openModal('githubSettings', githubSettings || { repo_name: 'Fulfillment', owner: 'your-github-username', pat: '' })}
              className="w-full bg-[#191f28] hover:bg-black text-white py-2.5 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              {githubSettings ? 'GitHub 토큰 수정' : 'GitHub 연결 정보 등록'}
            </button>
          </div>

          {/* YouTube Data API */}
          <div className="bg-white p-6 rounded-2xl border border-[#e5e8eb] shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center font-black">
                  <Video size={20} />
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                  youtubeSettings?.apiKey ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  {youtubeSettings?.apiKey ? '키 등록 완료' : '미설정'}
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-[#191f28]">YouTube Data API</h3>
                <p className="text-xs font-semibold text-[#8b95a1] mt-1">
                  크리에이터 협업 영상의 조회수, 좋아요, 댓글 성과를 실시간 동기화합니다.
                </p>
              </div>

              <div className="space-y-2 bg-[#f8f9fa] p-3.5 rounded-xl border border-[#e5e8eb] text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">API Key</span>
                  <span className="font-bold text-red-600">
                    {youtubeSettings?.apiKey ? `••••••••${youtubeSettings.apiKey.slice(-4)}` : '미등록'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openModal('youtubeSettings', youtubeSettings || { apiKey: '' })}
              className="w-full bg-[#191f28] hover:bg-black text-white py-2.5 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              {youtubeSettings ? 'YouTube API 키 수정' : 'YouTube API 키 등록'}
            </button>
          </div>

          {/* 4. Google Gemini AI API */}
          <div className="bg-white border border-[#e5e8eb] p-6 rounded-2xl flex flex-col justify-between shadow-sm">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#3182f6] flex items-center justify-center font-black">
                  <Sparkles size={20} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700">
                  Gemini 3.6 Flash Free
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-[#191f28]">Google Gemini AI API</h3>
                <p className="text-xs font-semibold text-[#8b95a1] mt-1">
                  통합 워크플로우 맵의 실시간 데이터 파이프라인 진단 및 전략 조언을 생성합니다.
                </p>
              </div>

              <div className="space-y-2 bg-[#f8f9fa] p-3.5 rounded-xl border border-[#e5e8eb] text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8b95a1] font-bold font-sans">API Key</span>
                  <span className="font-bold text-[#3182f6]">
                    {localStorage.getItem('erp_gemini_api_key_v1')
                      ? `••••••••${localStorage.getItem('erp_gemini_api_key_v1').slice(-6)} (활성)`
                      : '미등록'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const current = localStorage.getItem('erp_gemini_api_key_v1') || '';
                const newKey = window.prompt('새로운 AI API Key를 입력하세요:', current);
                if (newKey !== null && newKey.trim() !== '') {
                  localStorage.setItem('erp_gemini_api_key_v1', newKey.trim());
                  window.dispatchEvent(new CustomEvent('gemini_api_key_updated'));
                  alert('Gemini API 키가 성공적으로 저장되었습니다.');
                }
              }}
              className="w-full bg-[#191f28] hover:bg-black text-white py-2.5 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer mt-4"
            >
              Gemini API 키 관리
            </button>
          </div>

        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          탭 4: 버전 및 보안 정책 제어 (Version Gate)
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'version' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#e5e8eb] shadow-sm space-y-6 animate-in fade-in duration-200 max-w-4xl">
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#e5e8eb]">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-black shadow-sm">
              <Shield size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-[#191f28]">버전 관리 및 구버전 차단 제어기</h3>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-700">
                  현재 시스템 v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-[#8b95a1] font-semibold mt-0.5">
                서버 최소 요구 버전을 올리면, 이보다 낮은 구버전을 실행 중인 사원은 접속이 즉시 100% 차단됩니다.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveVersionConfig} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black text-[#191f28] mb-1.5">
                  서버 최소 요구 버전 (이 미만은 즉시 화면 차단)
                </label>
                <input
                  type="text"
                  required
                  value={versionConfig.minRequiredVersion}
                  onChange={e => setVersionConfig({ ...versionConfig, minRequiredVersion: e.target.value })}
                  placeholder="예: 1.4.0"
                  className="w-full bg-[#f2f4f6] border-2 border-rose-200 focus:border-rose-500 rounded-xl px-4 py-2.5 text-xs font-mono font-black text-rose-600 outline-none"
                />
                <p className="text-[11px] text-[#8b95a1] mt-1">※ 구버전 사용 시 강제 업데이트 안내 창이 노출됩니다.</p>
              </div>

              <div>
                <label className="block text-xs font-black text-[#191f28] mb-1.5">
                  최신 권장 배포 버전
                </label>
                <input
                  type="text"
                  required
                  value={versionConfig.latestVersion}
                  onChange={e => setVersionConfig({ ...versionConfig, latestVersion: e.target.value })}
                  placeholder="예: 1.4.0"
                  className="w-full bg-[#f2f4f6] border border-[#e5e8eb] focus:border-[#3182f6] rounded-xl px-4 py-2.5 text-xs font-mono font-black text-emerald-600 outline-none"
                />
                <p className="text-[11px] text-[#8b95a1] mt-1">※ 직원들에게 추천할 최신 정식 버전입니다.</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-[#191f28] mb-1.5">
                최신 무설치 응용프로그램(.exe) 다운로드 링크 URL
              </label>
              <input
                type="url"
                required
                value={versionConfig.downloadUrl}
                onChange={e => setVersionConfig({ ...versionConfig, downloadUrl: e.target.value })}
                placeholder="https://..."
                className="w-full bg-[#f2f4f6] border border-[#e5e8eb] focus:border-[#3182f6] rounded-xl px-4 py-2.5 text-xs font-medium text-[#191f28] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-[#191f28] mb-1.5">
                구버전 차단 시 표시할 안내 문구
              </label>
              <input
                type="text"
                required
                value={versionConfig.updateNotice}
                onChange={e => setVersionConfig({ ...versionConfig, updateNotice: e.target.value })}
                placeholder="보안 및 안정성 강화를 위해 최신 버전으로 업데이트해야 합니다."
                className="w-full bg-[#f2f4f6] border border-[#e5e8eb] focus:border-[#3182f6] rounded-xl px-4 py-2.5 text-xs font-medium text-[#191f28] outline-none"
              />
            </div>

            <div className="pt-3 flex justify-end">
              <button
                type="submit"
                disabled={isSavingVersion}
                className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-sm active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span>{isSavingVersion ? '적용 중...' : '버전 정책 저장 및 구버전 즉시 차단 적용'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          탭 5: 시스템 감사 로그 (Audit Trail)
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'audit' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          
          {/* 상단 안내 & 통계 배너 */}
          <div className="bg-white p-6 rounded-2xl border border-[#e5e8eb] shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black shadow-sm">
                <Clock size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-[#191f28]">
                    시스템 감사 로그 및 보안 추적 (Audit Trail)
                  </h3>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-700">
                    실시간 암호화 기록중
                  </span>
                </div>
                <p className="text-xs text-[#8b95a1] font-semibold mt-0.5">
                  단가 변경, 사원 계정 승인 및 권한 부여, 주문 삭제 등 시스템의 모든 중요 작업 이력을 초 단위로 영구 보관합니다.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <button
                type="button"
                onClick={loadAuditData}
                disabled={isLoadingAudit}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white border border-[#e5e8eb] hover:bg-slate-50 text-[#191f28] rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
                title="최신 로그 다시 불러오기"
              >
                <RefreshCw size={14} className={isLoadingAudit ? 'animate-spin text-[#3182f6]' : 'text-[#8b95a1]'} />
                <span>{isLoadingAudit ? '동기화 중...' : '새로고침'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#191f28] hover:bg-black text-white rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                title="현재 필터링된 감사 로그 내역을 CSV 파일로 다운로드합니다"
              >
                <FileSpreadsheet size={14} className="text-emerald-400" />
                <span>로그 엑셀(CSV) 저장</span>
              </button>
            </div>
          </div>

          {/* 상단 4대 핵심 요약 카드 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm">
              <span className="text-[11px] font-bold text-[#8b95a1]">전체 추적 로그</span>
              <div className="text-xl font-black text-[#191f28] mt-1">{auditLogs.length}건</div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm">
              <span className="text-[11px] font-bold text-emerald-600">오늘 발생한 작업</span>
              <div className="text-xl font-black text-emerald-600 mt-1">
                {auditLogs.filter(l => l.timestamp?.startsWith(new Date().toISOString().slice(0, 10))).length}건
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm">
              <span className="text-[11px] font-bold text-[#3182f6]">수정(UPDATE) 이력</span>
              <div className="text-xl font-black text-[#3182f6] mt-1">
                {auditLogs.filter(l => l.action === 'UPDATE').length}건
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#e5e8eb] shadow-sm">
              <span className="text-[11px] font-bold text-rose-600">삭제(DELETE) 이력</span>
              <div className="text-xl font-black text-rose-600 mt-1">
                {auditLogs.filter(l => l.action === 'DELETE').length}건
              </div>
            </div>
          </div>

          {/* 검색 및 필터 툴바 */}
          <div className="bg-white p-4 rounded-2xl border border-[#e5e8eb] shadow-sm space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* 검색창 */}
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b95a1]" />
                <input
                  type="text"
                  placeholder="작업자 이름, 계정ID, 메뉴, 상세 작업 내용, 대상 식별자 검색..."
                  value={auditSearch}
                  onChange={e => setAuditSearch(e.target.value)}
                  className="w-full bg-[#f2f4f6] pl-10 pr-4 py-2.5 rounded-xl text-xs font-semibold text-[#191f28] placeholder-[#8b95a1] outline-none border border-transparent focus:border-[#3182f6] transition-all"
                />
                {auditSearch && (
                  <button 
                    onClick={() => setAuditSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* 기간 선택 필터 */}
              <div className="flex items-center gap-1 bg-[#f2f4f6] p-1 rounded-xl shrink-0 overflow-x-auto">
                {[
                  { id: 'all', label: '전체 기간' },
                  { id: 'today', label: '오늘만' },
                  { id: '7d', label: '최근 7일' },
                  { id: '30d', label: '최근 30일' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAuditDateFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      auditDateFilter === tab.id
                        ? 'bg-white text-[#191f28] shadow-sm'
                        : 'text-[#8b95a1] hover:text-[#191f28]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 작업 구분 태그 필터 */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 custom-scrollbar">
              <span className="text-[11px] font-bold text-[#8b95a1] mr-1 shrink-0">작업 구분:</span>
              {[
                { id: 'ALL', label: '전체' },
                { id: 'UPDATE', label: '수정 (UPDATE)', color: 'text-[#3182f6]' },
                { id: 'DELETE', label: '삭제 (DELETE)', color: 'text-rose-600' },
                { id: 'CREATE', label: '신규등록 (CREATE)', color: 'text-emerald-600' },
                { id: 'PERMISSION', label: '권한제어 (PERMISSION)', color: 'text-purple-600' },
                { id: 'UPLOAD', label: '대량업로드 (UPLOAD)', color: 'text-amber-600' },
              ].map(item => {
                const isSelected = auditActionFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAuditActionFilter(item.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#191f28] text-white border-[#191f28] shadow-xs'
                        : 'bg-white border-[#e5e8eb] text-[#8b95a1] hover:border-gray-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 메인 감사 로그 테이블 */}
          <div className="bg-white rounded-2xl border border-[#e5e8eb] shadow-sm overflow-hidden">
            <ResponsiveTable>
              <thead className="bg-[#f8f9fa] border-b border-[#e5e8eb] text-xs font-black text-[#8b95a1]">
                <tr>
                  <th className="p-3.5 text-left whitespace-nowrap w-40">일시</th>
                  <th className="p-3.5 text-left whitespace-nowrap w-28">작업 구분</th>
                  <th className="p-3.5 text-left whitespace-nowrap w-36">대상 메뉴</th>
                  <th className="p-3.5 text-left whitespace-nowrap w-48">작업자 (계정)</th>
                  <th className="p-3.5 text-left whitespace-nowrap w-36">식별 키 (ID)</th>
                  <th className="p-3.5 text-left">상세 변경 내역</th>
                  <th className="p-3.5 text-center whitespace-nowrap w-20">보기</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f4f6] text-xs">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-[#8b95a1]">
                      <Clock size={32} className="mx-auto mb-2 opacity-30 text-[#8b95a1]" />
                      <p className="font-bold text-sm text-[#191f28]">기록된 감사 로그가 없습니다.</p>
                      <p className="text-xs mt-1">검색 조건이나 기간 필터를 조정해 보세요.</p>
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log, idx) => {
                    const formattedTime = log.timestamp 
                      ? new Date(log.timestamp).toLocaleString('ko-KR', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: false
                        })
                      : '-';

                    // 작업 유형별 컬러 뱃지
                    let actionBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-gray-100 text-gray-700 border border-gray-200">
                        {log.action}
                      </span>
                    );
                    if (log.action === 'UPDATE') {
                      actionBadge = (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-blue-50 text-[#3182f6] border border-blue-200">
                          수정 UPDATE
                        </span>
                      );
                    } else if (log.action === 'DELETE') {
                      actionBadge = (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-rose-50 text-rose-600 border border-rose-200">
                          삭제 DELETE
                        </span>
                      );
                    } else if (log.action === 'CREATE') {
                      actionBadge = (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                          등록 CREATE
                        </span>
                      );
                    } else if (log.action === 'PERMISSION') {
                      actionBadge = (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-purple-50 text-purple-600 border border-purple-200">
                          권한 PERM
                        </span>
                      );
                    } else if (log.action === 'UPLOAD') {
                      actionBadge = (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                          업로드 UPLOAD
                        </span>
                      );
                    }

                    return (
                      <tr 
                        key={log.id || `${log.timestamp}_${idx}`} 
                        className="hover:bg-blue-50/20 transition-colors cursor-pointer group"
                        onClick={() => setSelectedAuditLog(log)}
                      >
                        {/* 1. 일시 */}
                        <td className="p-3.5 font-mono text-[11px] text-[#8b95a1] whitespace-nowrap">
                          {formattedTime}
                        </td>

                        {/* 2. 구분 */}
                        <td className="p-3.5 whitespace-nowrap">
                          {actionBadge}
                        </td>

                        {/* 3. 메뉴 */}
                        <td className="p-3.5 font-bold text-[#191f28] whitespace-nowrap">
                          <span className="px-2 py-1 rounded-md bg-[#f2f4f6] text-[#191f28] font-semibold text-[11px]">
                            {log.menu || '공통'}
                          </span>
                        </td>

                        {/* 4. 작업자 */}
                        <td className="p-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs shrink-0">
                              {(log.userName || '관')[0]}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[#191f28]">{log.userName || '관리자'}</span>
                                {log.userDept && (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                                    {log.userDept}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#8b95a1] font-mono truncate max-w-[140px]">
                                {log.userEmail || (log.userId ? `@${log.userId}` : '')}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 5. 식별 키 */}
                        <td className="p-3.5 font-mono text-[11px] text-[#8b95a1] whitespace-nowrap">
                          {log.targetId ? (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                              {log.targetId}
                            </span>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>

                        {/* 6. 상세 변경 내역 */}
                        <td className="p-3.5 font-medium text-[#191f28] max-w-md">
                          <p className="line-clamp-2 leading-relaxed">
                            {log.details || '-'}
                          </p>
                        </td>

                        {/* 7. 상세 보기 액션 */}
                        <td className="p-3.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAuditLog(log);
                            }}
                            className="p-1.5 rounded-lg text-[#8b95a1] hover:text-[#3182f6] hover:bg-blue-50 transition-all cursor-pointer"
                            title="로그 상세 정보 열람"
                          >
                            <Eye size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </ResponsiveTable>
          </div>

          {/* 안내 풋터 */}
          <div className="p-4 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb] flex flex-col sm:flex-row items-center justify-between text-xs text-[#8b95a1] font-semibold gap-2">
            <span>
              총 <strong>{filteredAuditLogs.length}</strong>건의 감사 내역이 조회되었습니다.
            </span>
            <span className="text-[11px]">
              ※ 감사 로그는 시스템 무결성과 보안을 위해 임의 삭제가 불가능하며 영구 보존됩니다.
            </span>
          </div>

        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          감사 로그 단건 상세 모달 (Audit Log Detail Modal)
          ═══════════════════════════════════════════════════════════════ */}
      {selectedAuditLog && (
        <div 
          onClick={() => setSelectedAuditLog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden flex flex-col shadow-2xl border border-[#e5e8eb] animate-in zoom-in-95 duration-200"
          >
            {/* 모달 헤더 */}
            <div className="p-5 border-b border-[#e5e8eb] flex items-center justify-between bg-[#f8f9fa]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#3182f6] flex items-center justify-center font-black">
                  <Activity size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#191f28]">감사 로그 상세 내역</h3>
                  <p className="text-[11px] text-[#8b95a1] font-mono">
                    {selectedAuditLog.timestamp}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedAuditLog(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* 모달 본문 */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb]">
                  <span className="text-[10px] font-bold text-[#8b95a1] block mb-1">작업 구분</span>
                  <span className="font-black text-sm text-[#191f28]">{selectedAuditLog.action}</span>
                </div>
                <div className="p-3 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb]">
                  <span className="text-[10px] font-bold text-[#8b95a1] block mb-1">대상 메뉴</span>
                  <span className="font-black text-sm text-[#3182f6]">{selectedAuditLog.menu || '공통'}</span>
                </div>
              </div>

              {/* 작업자 상세 */}
              <div className="p-4 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb] space-y-2 text-xs">
                <span className="text-[10px] font-bold text-[#8b95a1] block">작업자 정보</span>
                <div className="flex items-center justify-between">
                  <span className="text-[#8b95a1]">이름/직급:</span>
                  <span className="font-bold text-[#191f28]">
                    {selectedAuditLog.userName} ({selectedAuditLog.userRole || '사원'})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8b95a1]">소속 부서:</span>
                  <span className="font-bold text-[#191f28]">{selectedAuditLog.userDept || '미지정'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8b95a1]">계정 ID / Email:</span>
                  <span className="font-mono font-bold text-slate-700">
                    {selectedAuditLog.userEmail || `@${selectedAuditLog.userId}`}
                  </span>
                </div>
              </div>

              {/* 식별자 */}
              {selectedAuditLog.targetId && (
                <div className="p-3 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb] text-xs">
                  <span className="text-[10px] font-bold text-[#8b95a1] block mb-1">대상 식별 키 (ID/SKU/주문번호)</span>
                  <span className="font-mono font-bold text-[#191f28] bg-white px-2 py-1 rounded border border-[#e5e8eb] inline-block">
                    {selectedAuditLog.targetId}
                  </span>
                </div>
              )}

              {/* 상세 작업 내용 */}
              <div className="p-4 rounded-xl bg-[#f8f9fa] border border-[#e5e8eb] space-y-1.5 text-xs">
                <span className="text-[10px] font-bold text-[#8b95a1] block">상세 작업 내용</span>
                <p className="font-medium text-[#191f28] leading-relaxed whitespace-pre-wrap bg-white p-3 rounded-lg border border-[#e5e8eb]">
                  {selectedAuditLog.details}
                </p>
              </div>

              {/* 추가 메타데이터가 있는 경우 */}
              {selectedAuditLog.extra && (
                <div className="p-3 rounded-xl bg-slate-900 text-slate-200 text-[11px] font-mono overflow-x-auto">
                  <span className="text-[10px] font-bold text-slate-400 block mb-1">추가 메타데이터</span>
                  <pre>{JSON.stringify(selectedAuditLog.extra, null, 2)}</pre>
                </div>
              )}
            </div>

            {/* 모달 풋터 */}
            <div className="p-4 border-t border-[#e5e8eb] bg-[#f8f9fa] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedAuditLog(null)}
                className="px-5 py-2.5 rounded-xl bg-[#191f28] hover:bg-black text-white font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          상세 권한 선택 승인 모달 (Approval Modal with custom permissions)
          ═══════════════════════════════════════════════════════════════ */}
      {approvalModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border border-[#e5e8eb] animate-in zoom-in-95 duration-200">
            {/* 헤더 */}
            <div className="p-5 border-b border-[#e5e8eb] flex items-center justify-between bg-[#f8f9fa]">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal size={18} className="text-[#3182f6]" />
                <div>
                  <h3 className="text-sm font-black text-[#191f28]">
                    [{approvalModalReq.name}] 사원 계정 승인 및 권한 부여
                  </h3>
                  <p className="text-[11px] text-[#8b95a1] font-semibold">
                    희망 ID: @{approvalModalReq.desiredId} | 소속: {approvalModalReq.dept || approvalModalReq.department || '미지정'}
                  </p>
                </div>
              </div>
              <button onClick={() => setApprovalModalReq(null)} className="text-[#8b95a1] hover:text-[#191f28]">
                <X size={18} />
              </button>
            </div>

            {/* 관리자 직접 직급(Role) 지정 바 - 신청서 role을 맹신하지 않고 관리자가 직접 선택 */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-[#e5e8eb] flex items-center justify-between">
              <span className="text-xs font-bold text-[#191f28]">부여할 직급(Role) 직접 지정:</span>
              <select
                value={modalSelectedRole}
                onChange={e => setModalSelectedRole(e.target.value)}
                className="bg-white border border-[#e5e8eb] rounded-lg px-3 py-1.5 text-xs font-bold text-[#191f28] outline-none focus:border-[#3182f6]"
              >
                <option value="사원">사원 (기본 권한)</option>
                <option value="대리">대리</option>
                <option value="과장">과장</option>
                <option value="차장">차장</option>
                <option value="부장">부장</option>
                <option value="팀장">팀장</option>
                <option value="admin">최고관리자 (admin)</option>
              </select>
            </div>

            {/* 프리셋 버튼 바 */}
            <div className="px-5 py-3 bg-blue-50/50 border-b border-blue-100 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-900">권한 프리셋:</span>
              <button
                type="button"
                onClick={() => setModalSelectedPerms(AVAILABLE_PERMISSIONS.map(p => p.id))}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 cursor-pointer"
              >
                전체 선택
              </button>
              <button
                type="button"
                onClick={() => setModalSelectedPerms(Array.from(new Set([...AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP').map(p => p.id), 'dashboard'])))}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-[#3182f6] border border-blue-200 hover:bg-blue-50 cursor-pointer"
              >
                ERP 전체
              </button>
              <button
                type="button"
                onClick={() => setModalSelectedPerms(Array.from(new Set([...AVAILABLE_PERMISSIONS.filter(p => p.group === 'DATA').map(p => p.id), 'dashboard'])))}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-amber-700 border border-amber-200 hover:bg-amber-50 cursor-pointer"
              >
                데이터센터 전체
              </button>
              <button
                type="button"
                onClick={() => setModalSelectedPerms(['dashboard'])}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 cursor-pointer"
              >
                대시보드만
              </button>
            </div>

            {/* 권한 체크박스 목록 */}
            <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-4">
              <div>
                <p className="text-xs font-black text-[#3182f6] mb-2">2P 풀필먼트(ERP) 메뉴</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AVAILABLE_PERMISSIONS.filter(p => p.group === 'ERP').map(p => {
                    const checked = modalSelectedPerms.includes(p.id);
                    return (
                      <label 
                        key={p.id} 
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                          checked ? 'bg-blue-50 border-[#3182f6] text-[#3182f6]' : 'bg-white border-[#e5e8eb] text-gray-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setModalSelectedPerms(prev => 
                              checked ? prev.filter(id => id !== p.id) : [...prev, p.id]
                            );
                          }}
                        />
                        <span>{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-black text-amber-600 mb-2">데이터 센터 메뉴</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AVAILABLE_PERMISSIONS.filter(p => p.group === 'DATA').map(p => {
                    const checked = modalSelectedPerms.includes(p.id);
                    return (
                      <label 
                        key={p.id} 
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                          checked ? 'bg-amber-50 border-amber-500 text-amber-700' : 'bg-white border-[#e5e8eb] text-gray-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setModalSelectedPerms(prev => 
                              checked ? prev.filter(id => id !== p.id) : [...prev, p.id]
                            );
                          }}
                        />
                        <span>{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 푸터 */}
            <div className="p-4 border-t border-[#e5e8eb] bg-[#f8f9fa] flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">
                선택된 권한: <strong className="text-[#3182f6]">{modalSelectedPerms.length}</strong>개
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setApprovalModalReq(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#8b95a1] hover:bg-gray-100 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveRequest(approvalModalReq, modalSelectedPerms, modalSelectedRole)}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-[#3182f6] hover:bg-[#2272eb] text-white shadow-sm active:scale-95 transition-all cursor-pointer"
                >
                  선택 권한 및 직급으로 최종 승인
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

/**
 * 권한 매트릭스 (표 형식) 컴포넌트
 */
function AdminMatrix({ users, permissions, togglePermission, handleDeleteUser, openModal }) {
  const erpPerms = permissions.filter(p => p.group === 'ERP');
  const dataPerms = permissions.filter(p => p.group === 'DATA');

  return (
    <div className="bg-white rounded-2xl border border-[#e5e8eb] shadow-sm overflow-hidden animate-in fade-in duration-300">
      <ResponsiveTable minWidth="1300px" className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f8f9fa] border-b border-[#e5e8eb]">
              <th className="p-4 sticky left-0 bg-[#f8f9fa] z-20 w-48 border-r border-[#e5e8eb]">
                <span className="text-[10px] font-black text-[#8b95a1] uppercase tracking-widest">사용자 정보</span>
              </th>
              {/* ERP Perms Headers */}
              {erpPerms.map(p => (
                <th key={p.id} className="p-2 text-center border-r border-[#e5e8eb]/60 w-24 align-middle">
                  <div className="writing-mode-vertical whitespace-nowrap text-[10px] font-black text-[#3182f6] uppercase tracking-tighter rotate-180" style={{ writingMode: 'vertical-rl' }}>
                    {p.name.replace('[권한] ', '')}
                  </div>
                </th>
              ))}
              {/* Data Perms Headers */}
              {dataPerms.map(p => (
                <th key={p.id} className="p-2 text-center border-r border-[#e5e8eb]/60 w-24 align-middle">
                  <div className="writing-mode-vertical whitespace-nowrap text-[10px] font-black text-amber-600 uppercase tracking-tighter rotate-180" style={{ writingMode: 'vertical-rl' }}>
                    {p.name.replace('[권한] ', '')}
                  </div>
                </th>
              ))}
              <th className="p-4 text-center w-24 sticky right-0 bg-[#f8f9fa] border-l border-[#e5e8eb]">
                <span className="text-[10px] font-black text-[#8b95a1] uppercase tracking-widest">관리</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2f4f6]">
            {users.map(u => (
              <tr key={u.firestoreId} className="hover:bg-blue-50/20 transition-colors group">
                <td className="p-3 sticky left-0 bg-white group-hover:bg-blue-50/10 z-10 border-r border-[#e5e8eb]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#191f28] text-white flex items-center justify-center text-xs font-black shrink-0 shadow-sm">
                      {u.name?.[0]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-black text-[#191f28] truncate">{u.name}</p>
                        {u.firebaseUid || u.email ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title={`이메일 연동됨: ${u.email || '완료'}`} />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" title="기존 ID (미전환)" />
                        )}
                      </div>
                      <p className="text-[10px] text-[#8b95a1] font-mono truncate">
                        {u.email ? u.email : `@${u.id}`}
                      </p>
                    </div>
                  </div>
                </td>
                {/* ERP Toggles */}
                {erpPerms.map(p => {
                  const isActive = u.permissions?.includes(p.id);
                  return (
                    <td key={p.id} className="p-2 border-r border-[#f2f4f6] text-center">
                      <button 
                        onClick={() => togglePermission(u, p.id)}
                        className={`w-6 h-6 rounded-md transition-all border cursor-pointer ${
                          isActive 
                            ? 'bg-[#3182f6] border-[#3182f6] shadow-sm text-white' 
                            : 'bg-white border-[#e5e8eb] text-transparent hover:border-blue-300'
                        } flex items-center justify-center mx-auto`}
                      >
                        <Check size={12} className={isActive ? 'opacity-100' : 'opacity-0'} />
                      </button>
                    </td>
                  );
                })}
                {/* Data Toggles */}
                {dataPerms.map(p => {
                  const isActive = u.permissions?.includes(p.id);
                  return (
                    <td key={p.id} className="p-2 border-r border-[#f2f4f6] text-center">
                      <button 
                        onClick={() => togglePermission(u, p.id)}
                        className={`w-6 h-6 rounded-md transition-all border cursor-pointer ${
                          isActive 
                            ? 'bg-amber-500 border-amber-500 shadow-sm text-white' 
                            : 'bg-white border-[#e5e8eb] text-transparent hover:border-amber-300'
                        } flex items-center justify-center mx-auto`}
                      >
                        <Check size={12} className={isActive ? 'opacity-100' : 'opacity-0'} />
                      </button>
                    </td>
                  );
                })}
                <td className="p-3 sticky right-0 bg-white group-hover:bg-blue-50/10 z-10 border-l border-[#e5e8eb]">
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => openModal('user', u, u.firestoreId)} className="p-1.5 text-[#8b95a1] hover:text-[#3182f6] transition-colors cursor-pointer"><Edit2 size={14}/></button>
                    <button onClick={() => handleDeleteUser(u)} className="p-1.5 text-[#8b95a1] hover:text-rose-500 transition-colors cursor-pointer"><Trash2 size={14}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
    </div>
  );
}
