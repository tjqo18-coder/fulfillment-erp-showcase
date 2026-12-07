import React, { useState, useMemo, useEffect } from 'react';
import { LayoutDashboard, AlertTriangle, DollarSign, ClipboardList, Plus, X, Trash2, ChevronDown, ChevronUp, CheckCircle2, Clock, Circle, MessageSquare, Calendar, Megaphone, Bell, TrendingUp, Truck, ShoppingBag } from 'lucide-react';
import { addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { getSavedOpenMarketData, syncOpenMarketDataFromCloud } from '../utils/openMarketParser';
import { getSavedCoupang2pData, syncCoupang2pDataFromCloud } from '../utils/coupang2pParser';

// ─── 상수 정의 (Toss TDS Semantic Color Roles) ─────────────────────────────

const PRIORITY_CONFIG = {
  '긴급':   { label: '긴급',   color: 'bg-red-50 text-[#e42939] border-red-100',     dot: 'bg-[#e42939]' },
  '일반':   { label: '일반',   color: 'bg-[#e8f3ff] text-[#1b64da] border-blue-100', dot: 'bg-[#3182f6]' },
  '개선':   { label: '개선',   color: 'bg-emerald-50 text-emerald-600 border-emerald-100',  dot: 'bg-emerald-500' },
};

const CATEGORY_CONFIG = {
  '버그':     { label: '버그',     color: 'bg-rose-50 text-rose-600 border-rose-100' },
  '기능추가': { label: '기능추가', color: 'bg-blue-50 text-blue-600 border-blue-100' },
  'UI개선':   { label: 'UI개선',   color: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
  '데이터':   { label: '데이터',   color: 'bg-amber-50 text-amber-600 border-amber-100' },
  '기타':     { label: '기타',     color: 'bg-[#f2f4f6] text-[#4e5968] border-gray-200' },
};

const NOTICE_TAG_CONFIG = {
  '안내':     { label: '안내',     color: 'bg-[#e8f3ff] text-[#1b64da] border-blue-100' },
  '업데이트': { label: '업데이트', color: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
  '긴급':     { label: '긴급',     color: 'bg-red-50 text-[#e42939] border-red-100' },
};

const STATUS_CONFIG = {
  '접수':   { label: '접수중',  icon: <Circle size={12} />,        color: 'bg-[#f2f4f6] text-[#4e5968]' },
  '진행중': { label: '진행중',  icon: <Clock size={12} />,         color: 'bg-amber-50 text-amber-600' },
  '완료':   { label: '완료',    icon: <CheckCircle2 size={12} />,  color: 'bg-emerald-50 text-emerald-600' },
};

const STATUS_FLOW = ['접수', '진행중', '완료'];

// ─── 요청 카드 컴포넌트 ──────────────────────────────────────────────────────

function RequestCard({ req, currentUserData, getCollectionRef, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const [editingStatus, setEditingStatus] = useState(false);
  const [editingComment, setEditingComment] = useState(false);
  const [commentDraft, setCommentDraft] = useState(req.comment || '');
  const [saving, setSaving] = useState(false);

  const isAdmin = currentUserData?.permissions?.includes('admin');
  const isAuthor = currentUserData?.id === req.createdBy;
  const canEdit = isAdmin || isAuthor;

  const docRef = () => doc(getCollectionRef('erpRequests'), req.firestoreId);

  const handleStatusChange = async (newStatus) => {
    setSaving(true);
    try {
      await updateDoc(docRef(), { status: newStatus, updatedAt: new Date().toISOString().split('T')[0] });
    } finally { setSaving(false); setEditingStatus(false); }
  };

  const handleCommentSave = async () => {
    setSaving(true);
    try {
      await updateDoc(docRef(), { comment: commentDraft, updatedAt: new Date().toISOString().split('T')[0] });
    } finally { setSaving(false); setEditingComment(false); }
  };

  const priorityCfg = PRIORITY_CONFIG[req.priority] || PRIORITY_CONFIG['일반'];
  const catCfg = CATEGORY_CONFIG[req.category] || CATEGORY_CONFIG['기타'];
  const statusCfg = STATUS_CONFIG[req.status] || STATUS_CONFIG['접수'];

  return (
    <div className={`rounded-xl border transition-all ${
      req.status === '완료' 
        ? 'bg-[#f2f4f6]/50 dark:bg-slate-800/30 border-[#e5e8eb] dark:border-slate-800' 
        : 'bg-white dark:bg-slate-900 border-[#e5e8eb] dark:border-slate-800 hover:border-[#3182f6]/40'
    } shadow-sm`}>
      {/* 카드 헤더 */}
      <div
        className="p-4 flex items-start gap-3 cursor-pointer"
        onClick={() => setExpanded(v => !v)}
      >
        <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${priorityCfg.dot} ${req.status === '완료' ? 'opacity-30' : ''}`} />

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${priorityCfg.color}`}>
              {priorityCfg.label}
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${catCfg.color}`}>
              {catCfg.label}
            </span>
            <span className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded ${statusCfg.color}`}>
              {statusCfg.icon} {statusCfg.label}
            </span>
          </div>

          <p className={`text-sm font-bold text-[#191f28] dark:text-white truncate ${req.status === '완료' ? 'line-through text-[#8b95a1]' : ''}`}>
            {req.title}
          </p>

          <p className="text-xs text-[#8b95a1] font-medium mt-0.5">
            @{req.createdBy} · {req.createdAt}
            {req.comment && <span className="ml-2 text-[#3182f6] font-semibold">💬 처리 메모</span>}
          </p>
        </div>

        <div className="shrink-0 text-[#8b95a1] mt-1">
          {expanded ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
        </div>
      </div>

      {/* 확장 영역 */}
      {expanded && (
        <div className="px-5 pb-4 pt-2 space-y-3 border-t border-[#e5e8eb] dark:border-slate-800">
          {req.description && (
            <div>
              <p className="text-[11px] font-bold text-[#8b95a1] uppercase mb-1">상세 내용</p>
              <p className="text-xs text-[#4e5968] dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{req.description}</p>
            </div>
          )}

          <div>
            <p className="text-[11px] font-bold text-[#8b95a1] uppercase mb-1">처리 메모</p>
            {editingComment ? (
              <div className="flex gap-2">
                <input
                  className="flex-1 bg-[#f2f4f6] dark:bg-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold outline-none border border-[#e5e8eb] dark:border-slate-700 focus:border-[#3182f6]"
                  value={commentDraft}
                  onChange={e => setCommentDraft(e.target.value)}
                  placeholder="처리 내용을 입력하세요"
                  onKeyDown={e => { if(e.key === 'Enter') handleCommentSave(); if(e.key === 'Escape') setEditingComment(false); }}
                  autoFocus
                />
                <button onClick={handleCommentSave} disabled={saving} className="px-3 py-1.5 bg-[#3182f6] text-white text-xs font-bold rounded-lg hover:bg-[#2272eb] disabled:opacity-50">저장</button>
                <button onClick={() => setEditingComment(false)} className="px-3 py-1.5 bg-[#f2f4f6] text-[#4e5968] text-xs font-bold rounded-lg hover:bg-gray-200">취소</button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className={`text-xs flex-1 ${req.comment ? 'text-[#191f28] dark:text-gray-200 font-semibold' : 'text-[#8b95a1] italic'}`}>
                  {req.comment || '(처리 메모가 없습니다)'}
                </p>
                {canEdit && (
                  <button onClick={() => { setCommentDraft(req.comment || ''); setEditingComment(true); }} className="text-xs text-[#3182f6] font-bold hover:underline">
                    수정
                  </button>
                )}
              </div>
            )}
          </div>

          {canEdit && (
            <div className="pt-2 border-t border-[#e5e8eb] dark:border-slate-800 flex items-center gap-2 flex-wrap">
              {editingStatus ? (
                <>
                  <span className="text-xs font-bold text-[#8b95a1]">상태 변경:</span>
                  {STATUS_FLOW.map(s => (
                    <button
                      key={s}
                      onClick={() => handleStatusChange(s)}
                      disabled={saving}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-all ${
                        req.status === s 
                          ? 'bg-[#3182f6] text-white border-[#3182f6]' 
                          : 'bg-[#f2f4f6] text-[#4e5968] border-[#e5e8eb] hover:bg-white'
                      }`}
                    >
                      {STATUS_CONFIG[s].label}
                    </button>
                  ))}
                  <button onClick={() => setEditingStatus(false)} className="text-gray-400 hover:text-gray-600"><X size={14}/></button>
                </>
              ) : (
                <button
                  onClick={() => setEditingStatus(true)}
                  className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#e8f3ff] text-[#1b64da] hover:bg-blue-100 transition-all"
                >
                  상태 변경
                </button>
              )}

              <button
                onClick={() => onDelete(req.firestoreId)}
                className="ml-auto text-xs font-bold px-2.5 py-1 rounded-lg text-[#e42939] hover:bg-red-50 transition-all flex items-center gap-1"
              >
                <Trash2 size={12}/> 삭제
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 메인 대시보드 컴포넌트 ─────────────────────────────────────────────────

/**
 * 경영 분석 대시보드 화면 컴포넌트
 * @param {Object} props
 * @param {Array} props.processedOrders - 마진 및 물류비가 계산된 주문/반품 내역 배열
 * @param {Array} props.hierarchicalInventory - 보관료 및 계층형 재고 데이터 배열
 * @param {Object} props.dashboardStats - { inboundRequired, highFeeProducts }
 * @param {Array} props.requests - ERP 수정 요청 목록
 * @param {Object} props.currentUserData - 현재 로그인 사용자 정보
 * @param {Function} props.getCollectionRef - Firestore 컬렉션 참조 반환 함수
 * @param {Function} props.deleteItem - 아이템 삭제 함수
 */
export default function Dashboard({ 
  processedOrders = [], 
  hierarchicalInventory = [], 
  dashboardStats = { inboundRequired: [], highFeeProducts: [] },
  requests = [],
  notices = [],
  currentUserData = null,
  getCollectionRef,
  deleteItem,
  dateRange = { from: '', to: '' },
  setActiveTab,
  openModal,
  activeTab = 'dashboard',
}) {
  
  // ── 오픈마켓(일반 배송) 실시간 데이터 연동 ────────────────────────────────
  const [openMarketState, setOpenMarketState] = useState(() => getSavedOpenMarketData());

  useEffect(() => {
    // 1. 마운트 시 Firestore Cloud DB 비동기 데이터 로드 보장
    syncOpenMarketDataFromCloud()
      .then(cloudData => {
        if (cloudData && Array.isArray(cloudData.records) && cloudData.records.length > 0) {
          setOpenMarketState(cloudData);
        }
      })
      .catch(err => console.error('Dashboard cloud openmarket sync error:', err));

    // 2. 동기화 이벤트 수신 시 e.detail 직접 상태 반영
    const handleSync = (e) => {
      if (e?.detail && Array.isArray(e.detail.records)) {
        setOpenMarketState(e.detail);
      } else {
        const fresh = getSavedOpenMarketData();
        if (fresh) setOpenMarketState(fresh);
      }
    };
    window.addEventListener('openmarket_data_cloud_synced', handleSync);
    return () => window.removeEventListener('openmarket_data_cloud_synced', handleSync);
  }, []);

  const openMarketRecords = useMemo(() => openMarketState?.records || [], [openMarketState]);

  // ── 쿠팡 2P 실시간 데이터 연동 ────────────────────────────────
  const [coupang2pState, setCoupang2pState] = useState(() => getSavedCoupang2pData());

  useEffect(() => {
    syncCoupang2pDataFromCloud()
      .then(cloudData => {
        if (cloudData && Array.isArray(cloudData.records) && cloudData.records.length > 0) {
          setCoupang2pState(cloudData);
        }
      })
      .catch(err => console.error('Dashboard cloud coupang2p sync error:', err));

    const handleCoupangSync = (e) => {
      if (e?.detail && Array.isArray(e.detail.records)) {
        setCoupang2pState(e.detail);
      } else {
        const fresh = getSavedCoupang2pData();
        if (fresh) setCoupang2pState(fresh);
      }
    };
    window.addEventListener('coupang2p_data_cloud_synced', handleCoupangSync);
    return () => window.removeEventListener('coupang2p_data_cloud_synced', handleCoupangSync);
  }, []);

  const coupang2pRecords = useMemo(() => coupang2pState?.records || [], [coupang2pState]);

  // ── 전체 오픈마켓 누적 통계 (현재 날짜 필터 무관 전체 데이터 현황 파악용) ──
  const openMarketTotalStats = useMemo(() => {
    if (!openMarketRecords || openMarketRecords.length === 0) {
      return { totalCount: 0, totalSales: 0, minDate: '', maxDate: '' };
    }
    let totalSales = 0;
    let minDate = '9999-99-99';
    let maxDate = '0000-00-00';

    openMarketRecords.forEach(r => {
      const amt = Number(r.amount) || Number(r.settlementAmount) || 0;
      totalSales += amt;
      const d = String(r.orderDate || r.date || '').substring(0, 10);
      if (d && d.match(/^\d{4}-\d{2}-\d{2}$/)) {
        if (d < minDate) minDate = d;
        if (d > maxDate) maxDate = d;
      }
    });

    return {
      totalCount: openMarketRecords.length,
      totalSales,
      minDate: minDate === '9999-99-99' ? '' : minDate,
      maxDate: maxDate === '0000-00-00' ? '' : maxDate,
    };
  }, [openMarketRecords]);

  // ── dateRange 필터링 (풀필먼트 2P 네이버) ──────────────────────────────────────────
  const rangedOrders = useMemo(() => {
    const { from, to } = dateRange;
    if (!from && !to) return processedOrders;
    return processedOrders.filter(o => {
      if (!o.date) return false;
      const orderDate = String(o.date).substring(0, 10);
      if (from && orderDate < from) return false;
      if (to   && orderDate > to)   return false;
      return true;
    });
  }, [processedOrders, dateRange]);

  // ── dateRange 필터링 (풀필먼트 2P 쿠팡) ──────────────────────────────────────────
  const rangedCoupangRecords = useMemo(() => {
    const { from, to } = dateRange;
    if (!from && !to) return coupang2pRecords;
    return coupang2pRecords.filter(r => {
      const d = r.orderDate;
      if (!d) return true;
      const dStr = String(d).substring(0, 10);
      if (from && dStr < from) return false;
      if (to   && dStr > to)   return false;
      return true;
    });
  }, [coupang2pRecords, dateRange]);

  // ── dateRange 필터링 (오픈마켓 일반배송) ───────────────────────────────────
  const rangedOpenMarketRecords = useMemo(() => {
    const { from, to } = dateRange;
    if (!from && !to) return openMarketRecords;
    return openMarketRecords.filter(r => {
      const d = r.orderDate || r.date;
      if (!d) return true;
      const dStr = String(d).substring(0, 10);
      if (from && dStr < from) return false;
      if (to   && dStr > to)   return false;
      return true;
    });
  }, [openMarketRecords, dateRange]);

  // ── 풀필먼트(2P 네이버) 매출 & 비용 & 마진 계산 ───────────────────────────────────
  const { fulfillmentSales, totalLogisticsFee, netProfit } = useMemo(() => {
    const isFiltered = Boolean(dateRange.from || dateRange.to);
    const unallocatedStorageFee = isFiltered 
      ? 0 
      : (hierarchicalInventory || []).reduce((sum, v) => sum + (v?.totalFee || v?.totalStorageFee || 0), 0);

    return {
      fulfillmentSales: (rangedOrders || []).reduce((sum, v) => {
        if (v?.type === '반출') return sum;
        return sum + (v?.revenue !== undefined ? v.revenue : (v?.type === '반품' ? -(v?.salePrice || 0) : (v?.salePrice || 0)));
      }, 0),
      totalLogisticsFee: (rangedOrders || []).reduce((sum, v) => sum + (v?.fulfillmentCost || 0), 0) + unallocatedStorageFee,
      netProfit: (rangedOrders || []).reduce((sum, v) => sum + (v?.margin || v?.netMargin || 0), 0) - unallocatedStorageFee,
    };
  }, [rangedOrders, hierarchicalInventory, dateRange]);

  // ── 풀필먼트(2P 쿠팡) 매출 & 수수료 & 정산액 계산 ────────────────────────────────
  const { coupangSales, coupangFee, coupangSettlement, coupangQty } = useMemo(() => {
    let sales = 0;
    let fee = 0;
    let settlement = 0;
    let qty = 0;
    (rangedCoupangRecords || []).forEach(r => {
      sales += Number(r.revenue || 0);
      fee += Number(r.totalFee || 0);
      settlement += Number(r.settlementAmount || 0);
      qty += Number(r.quantity || 1);
    });
    return { coupangSales: sales, coupangFee: fee, coupangSettlement: settlement, coupangQty: qty };
  }, [rangedCoupangRecords]);

  // ── 오픈마켓(일반배송) 매출 계산 (금액 & 정산가 상호 폴백) ───────────────
  const openMarketSales = useMemo(() => {
    return (rangedOpenMarketRecords || []).reduce((sum, r) => {
      const amt = Number(r.amount) || Number(r.settlementAmount) || 0;
      return sum + amt;
    }, 0);
  }, [rangedOpenMarketRecords]);

  // ── 통합 총 매출 (2P 네이버 + 2P 쿠팡 + 오픈마켓 일반배송 합산) ────────────────────
  const combinedTotalSales = fulfillmentSales + coupangSales + openMarketSales;
  const fulfillmentRatio = combinedTotalSales > 0 ? Math.round((fulfillmentSales / combinedTotalSales) * 100) : 0;
  const coupangRatio = combinedTotalSales > 0 ? Math.round((coupangSales / combinedTotalSales) * 100) : 0;
  const openMarketRatio = combinedTotalSales > 0 ? Math.max(0, 100 - fulfillmentRatio - coupangRatio) : 0;

  // ── Today 일일 현황 집계 (네이버 + 쿠팡 + 오픈마켓) ──────────────────────────────────
  const todaySummary = useMemo(() => {
    const nowLocal = new Date();
    const offset = nowLocal.getTimezoneOffset() * 60000;
    let nowStr = '';
    try {
      nowStr = new Date(nowLocal.getTime() - offset).toISOString().split('T')[0];
    } catch (e) { nowStr = new Date().toISOString().split('T')[0]; }
    const monthStr = nowStr.substring(0, 7);

    // 2P 네이버 풀필먼트 당일/이달
    let todayFulfillmentSales = 0;
    let todayFulfillmentReturns = 0;
    let monthFulfillmentSales = 0;
    let monthFulfillmentRevenue = 0;

    (processedOrders || []).forEach(o => {
      if (!o || !o.date) return;
      let orderDate = '';
      try {
        if (o.date) orderDate = new Date(o.date).toISOString().split('T')[0];
      } catch (e) { return; }
      if (!orderDate) return;
      
      const isSales = o.type === '판매';
      const isReturn = o.type === '반품';
      
      if (orderDate === nowStr) {
        if (isSales) todayFulfillmentSales += Number(o.quantity || 1);
        if (isReturn) todayFulfillmentReturns += Number(o.quantity || 1);
      }
      
      if (orderDate.startsWith(monthStr)) {
        if (isSales) monthFulfillmentSales += Number(o.quantity || 1);
        monthFulfillmentRevenue += Number(o.revenue || 0);
      }
    });

    // 2P 쿠팡 당일/이달
    let todayCoupangSales = 0;
    let todayCoupangRevenue = 0;
    let monthCoupangSales = 0;
    let monthCoupangRevenue = 0;

    (coupang2pRecords || []).forEach(r => {
      const d = r.orderDate;
      if (!d) return;
      const dStr = String(d).substring(0, 10);
      const amt = Number(r.revenue || 0);
      const qty = Number(r.quantity || 1);

      if (dStr === nowStr) {
        todayCoupangSales += qty;
        todayCoupangRevenue += amt;
      }
      if (dStr.startsWith(monthStr)) {
        monthCoupangSales += qty;
        monthCoupangRevenue += amt;
      }
    });

    // 오픈마켓 당일/이달
    let todayOpenMarketSales = 0;
    let todayOpenMarketRevenue = 0;
    let monthOpenMarketSales = 0;
    let monthOpenMarketRevenue = 0;

    (openMarketRecords || []).forEach(r => {
      const d = r.orderDate || r.date;
      if (!d) return;
      const dStr = String(d).substring(0, 10);
      const amt = Number(r.amount) || Number(r.settlementAmount) || 0;
      const qty = Number(r.quantity) || 1;

      if (dStr === nowStr) {
        todayOpenMarketSales += qty;
        todayOpenMarketRevenue += amt;
      }
      if (dStr.startsWith(monthStr)) {
        monthOpenMarketSales += qty;
        monthOpenMarketRevenue += amt;
      }
    });

    const combinedTodaySalesCount = todayFulfillmentSales + todayCoupangSales + todayOpenMarketSales;
    const combinedMonthRevenue = monthFulfillmentRevenue + monthCoupangRevenue + monthOpenMarketRevenue;

    return { 
      nowStr, 
      monthStr,
      todayFulfillmentSales,
      todayFulfillmentReturns,
      monthFulfillmentRevenue,
      todayCoupangSales,
      todayCoupangRevenue,
      monthCoupangSales,
      monthCoupangRevenue,
      todayOpenMarketSales,
      todayOpenMarketRevenue,
      monthOpenMarketRevenue,
      combinedTodaySalesCount,
      combinedMonthRevenue
    };
  }, [processedOrders, coupang2pRecords, openMarketRecords]);

  // ── 요청 보드 상태 ───────────────────────────────────────────────────────
  const [activeFilter, setActiveFilter] = useState('전체');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: '일반',
    category: '기능추가',
  });
  const [submitting, setSubmitting] = useState(false);

  const FILTERS = ['전체', '접수', '진행중', '완료'];

  const filteredRequests = useMemo(() => {
    const base = (requests || []).filter(r => r.type !== 'access');
    return activeFilter === '전체' ? base : base.filter(r => r.status === activeFilter);
  }, [requests, activeFilter]);

  const statusCounts = useMemo(() => {
    const base = (requests || []).filter(r => r.type !== 'access');
    return {
      '접수':   base.filter(r => r.status === '접수').length,
      '진행중': base.filter(r => r.status === '진행중').length,
      '완료':   base.filter(r => r.status === '완료').length,
    };
  }, [requests]);

  const countByStatus = (s) => statusCounts[s] ?? 0;

  // ── 공지사항 (Notices) 상태 ────────────────────────────────────────────────
  const [showNoticeForm, setShowNoticeForm] = useState(false);
  const [expandedNoticeId, setExpandedNoticeId] = useState(null);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    description: '',
    tag: '안내', 
    showInBanner: false,
    bannerStartDate: '',
    bannerEndDate: ''
  });
  const [submittingNotice, setSubmittingNotice] = useState(false);

  const isAdmin = currentUserData?.permissions?.includes('admin');

  const handleSubmit = async () => {
    if (!form.title.trim()) return;
    setSubmitting(true);
    try {
      await addDoc(getCollectionRef('erpRequests'), {
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        category: form.category,
        status: '접수',
        createdBy: currentUserData?.id || 'unknown',
        createdAt: new Date().toISOString().split('T')[0],
        updatedAt: new Date().toISOString().split('T')[0],
        comment: '',
      });
      setForm({ title: '', description: '', priority: '일반', category: '기능추가' });
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (firestoreId) => {
    if (!window.confirm('이 요청을 삭제할까요?')) return;
    await deleteDoc(doc(getCollectionRef('erpRequests'), firestoreId));
  };

  const handleNoticeSubmit = async () => {
    if (!noticeForm.title.trim()) return;
    setSubmittingNotice(true);
    try {
      await addDoc(getCollectionRef('erpNotices'), {
        title: noticeForm.title.trim(),
        description: noticeForm.description.trim(),
        tag: noticeForm.tag,
        showInBanner: noticeForm.showInBanner || false,
        bannerStartDate: noticeForm.bannerStartDate || '',
        bannerEndDate: noticeForm.bannerEndDate || '',
        createdBy: currentUserData?.id || 'unknown',
        createdAt: new Date().toISOString().split('T')[0],
      });
      setNoticeForm({ title: '', description: '', tag: '안내', showInBanner: false, bannerStartDate: '', bannerEndDate: '' });
      setShowNoticeForm(false);
    } finally {
      setSubmittingNotice(false);
    }
  };

  const handleNoticeDelete = async (firestoreId) => {
    if (!window.confirm('이 공지사항을 삭제할까요?')) return;
    await deleteDoc(doc(getCollectionRef('erpNotices'), firestoreId));
  };

  const toggleNoticeBanner = async (notice) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(getCollectionRef('erpNotices'), notice.firestoreId), {
        showInBanner: !notice.showInBanner
      });
    } catch (err) { console.error(err); }
  };

  return (
    <div className="space-y-6">
      
      {/* ── 1. 상단 웰컴 & 오늘 실시간 요약 바 (Toss TDS Calm Surface) ── */}
      <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#e8f3ff] dark:bg-blue-950/40 text-[#1b64da] dark:text-blue-400 mb-3">
              <span className="w-2 h-2 bg-[#3182f6] rounded-full animate-pulse" />
              <span className="text-xs font-bold">통합 ERP · 라이브 인텔리전스</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#191f28] dark:text-white tracking-tight">
              안녕하세요, {currentUserData?.name || '관리자'}님 👋
            </h1>
            <p className="text-sm text-[#4e5968] dark:text-gray-400 font-medium mt-1">
              오늘({todaySummary.nowStr}) 실시간 2P 풀필먼트(네이버 2P·쿠팡 2P) 및 오픈마켓 일반배송 판매 현황입니다.
            </p>
          </div>

          {/* 오늘자 핵심 요약 위젯 */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full lg:w-auto">
            <div className="p-4 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 border border-[#e5e8eb] dark:border-slate-700/60">
              <p className="text-xs font-bold text-[#8b95a1] uppercase mb-1">오늘 총 판매수량</p>
              <p className="text-2xl font-black text-[#191f28] dark:text-white">
                {todaySummary.combinedTodaySalesCount.toLocaleString()}
                <span className="text-xs font-semibold text-[#8b95a1] ml-1">건</span>
              </p>
              <p className="text-[11px] text-[#8b95a1] font-medium mt-1">
                네이버 2P: {todaySummary.todayFulfillmentSales} / 쿠팡 2P: {todaySummary.todayCoupangSales} / 오픈마켓: {todaySummary.todayOpenMarketSales}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 border border-[#e5e8eb] dark:border-slate-700/60">
              <p className="text-xs font-bold text-[#8b95a1] uppercase mb-1">오늘 네이버 2P 반품</p>
              <p className="text-2xl font-black text-[#e42939]">
                {todaySummary.todayFulfillmentReturns.toLocaleString()}
                <span className="text-xs font-semibold text-[#8b95a1] ml-1">건</span>
              </p>
              <p className="text-[11px] text-[#8b95a1] font-medium mt-1">풀필먼트 물류센터</p>
            </div>

            <div className="col-span-2 sm:col-span-1 p-4 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 border border-[#e5e8eb] dark:border-slate-700/60">
              <p className="text-xs font-bold text-[#8b95a1] uppercase mb-1">이달 누적 총매출</p>
              <p className="text-2xl font-black text-[#3182f6]">
                {Math.round(todaySummary.combinedMonthRevenue / 10000).toLocaleString()}
                <span className="text-xs font-semibold text-[#8b95a1] ml-1">만원</span>
              </p>
              <p className="text-[11px] text-[#8b95a1] font-medium mt-1">
                네이버 2P + 쿠팡 2P + 오픈마켓 합산
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. 핵심 KPI 메트릭 카드 3종 (통합 총매출 / 네이버 2P / 쿠팡 2P) ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        
        {/* 카드 1. 통합 총 매출 (합산) */}
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm hover:border-[#3182f6]/40 transition-all group">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#e8f3ff] text-[#3182f6] flex items-center justify-center">
                <TrendingUp size={18} />
              </div>
              <span className="text-xs font-bold text-[#8b95a1]">통합 총 매출 (합산)</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e8f3ff] text-[#1b64da]">
              네이버 2P + 쿠팡 2P + 오픈마켓
            </span>
          </div>

          <div className="mb-4">
            <p className="text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
              {combinedTotalSales.toLocaleString()} <span className="text-base font-bold text-[#8b95a1]">원</span>
            </p>
          </div>

          {/* 세부 기여도 분할 바 (3채널) */}
          <div className="pt-3 border-t border-[#e5e8eb] dark:border-slate-800 space-y-2">
            <div className="w-full bg-[#f2f4f6] dark:bg-slate-800 h-2 rounded-full overflow-hidden flex">
              <div className="bg-[#3182f6] h-full transition-all" style={{ width: `${fulfillmentRatio}%` }} title={`네이버 2P: ${fulfillmentRatio}%`} />
              <div className="bg-orange-500 h-full transition-all" style={{ width: `${coupangRatio}%` }} title={`쿠팡 2P: ${coupangRatio}%`} />
              <div className="bg-emerald-500 h-full transition-all" style={{ width: `${openMarketRatio}%` }} title={`오픈마켓: ${openMarketRatio}%`} />
            </div>

            <div className="flex flex-wrap items-center justify-between text-xs font-semibold gap-1.5">
              <span className="flex items-center gap-1 text-[#4e5968] dark:text-gray-300">
                <span className="w-2 h-2 rounded-full bg-[#3182f6]" />
                네이버 2P: {fulfillmentSales.toLocaleString()}원 ({fulfillmentRatio}%)
              </span>
              <span className="flex items-center gap-1 text-[#4e5968] dark:text-gray-300">
                <span className="w-2 h-2 rounded-full bg-orange-500" />
                쿠팡 2P: {coupangSales.toLocaleString()}원 ({coupangRatio}%)
              </span>
              <span className="flex items-center gap-1 text-[#4e5968] dark:text-gray-300">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                오픈마켓: {openMarketSales.toLocaleString()}원 ({openMarketRatio}%)
              </span>
            </div>
          </div>

          {/* 오픈마켓 데이터 기간 불일치 친절 안내 뱃지 */}
          {openMarketTotalStats.totalCount > 0 && openMarketSales === 0 && (
            <div className="mt-2.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-amber-800 dark:text-amber-300 font-medium truncate">
                💡 오픈마켓 {openMarketTotalStats.totalCount.toLocaleString()}건({openMarketTotalStats.minDate || '기존'} ~ {openMarketTotalStats.maxDate || '최근'})이 현재 조회 기간 외에 있습니다.
              </span>
              <button 
                onClick={() => setActiveTab && setActiveTab('market_report')}
                className="text-amber-700 dark:text-amber-400 font-bold hover:underline shrink-0 text-[11px]"
              >
                보고서 이동 →
              </button>
            </div>
          )}
        </div>

        {/* 카드 2. 네이버 2P 풀필먼트 */}
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm hover:border-[#3182f6]/40 transition-all group">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#e8f3ff] text-[#3182f6] flex items-center justify-center">
                <Truck size={18} />
              </div>
              <span className="text-xs font-bold text-[#8b95a1]">네이버 2P 풀필먼트</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e8f3ff] text-[#1b64da]">
              네이버 2P
            </span>
          </div>

          <div className="mb-4">
            <p className="text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
              {fulfillmentSales.toLocaleString()} <span className="text-base font-bold text-[#8b95a1]">원</span>
            </p>
          </div>

          <div className="pt-3 border-t border-[#e5e8eb] dark:border-slate-800 text-xs text-[#8b95a1] font-medium flex items-center justify-between">
            <span>풀필먼트 물류/보관비</span>
            <span className="text-rose-500 font-bold text-[11px]">
              {totalLogisticsFee.toLocaleString()}원
            </span>
          </div>
        </div>

        {/* 카드 3. 쿠팡 2P 풀필먼트 */}
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm hover:border-orange-200 transition-all group">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                <ShoppingBag size={18} />
              </div>
              <span className="text-xs font-bold text-[#8b95a1]">쿠팡 2P 풀필먼트</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600">
              쿠팡 2P
            </span>
          </div>

          <div className="mb-4">
            <p className="text-3xl font-black text-orange-600 tracking-tight">
              {coupangSales.toLocaleString()} <span className="text-base font-bold text-[#8b95a1]">원</span>
            </p>
          </div>

          <div className="pt-3 border-t border-[#e5e8eb] dark:border-slate-800 text-xs text-[#8b95a1] font-medium flex items-center justify-between">
            <span>판매수수료 / 정산대상액</span>
            <span className="text-[#191f28] dark:text-gray-300 font-bold text-[11px]">
              수수료: <span className="text-rose-500">{coupangFee.toLocaleString()}원</span> / 정산: <span className="text-emerald-600">{coupangSettlement.toLocaleString()}원</span>
            </span>
          </div>
        </div>

      </div>

      {/* ── 3. 중단 공지사항 & ERP 건의사항 (Clean Card System) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* 공지사항 (Col 8) */}
        <div className="lg:col-span-12 xl:col-span-8 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col min-h-[380px]">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#e8f3ff] text-[#3182f6] flex items-center justify-center">
                <Megaphone size={18} />
              </div>
              <div>
                <h3 className="font-bold text-[#191f28] dark:text-white text-base">공지사항</h3>
                <p className="text-xs text-[#8b95a1]">전사 전달사항 및 시스템 업데이트 소식</p>
              </div>
            </div>

            {isAdmin && (
              <button 
                onClick={() => setShowNoticeForm(!showNoticeForm)} 
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  showNoticeForm 
                    ? 'bg-[#f2f4f6] text-[#4e5968]' 
                    : 'bg-[#3182f6] text-white hover:bg-[#2272eb]'
                }`}
              >
                <Plus size={14} className={showNoticeForm ? 'rotate-45 transition-transform' : ''}/>
                <span>{showNoticeForm ? '닫기' : '새 공지 등록'}</span>
              </button>
            )}
          </div>

          {/* 공지사항 작성 폼 */}
          {showNoticeForm && (
            <div className="mb-5 p-5 bg-[#f2f4f6] dark:bg-slate-800 rounded-xl border border-[#e5e8eb] dark:border-slate-700 space-y-3">
              <div className="flex gap-3">
                <select 
                  value={noticeForm.tag} 
                  onChange={e => setNoticeForm({ ...noticeForm, tag: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                >
                  <option value="안내">안내</option>
                  <option value="긴급">긴급</option>
                  <option value="업데이트">업데이트</option>
                  <option value="행사">행사</option>
                </select>
                <input 
                  type="text" 
                  placeholder="공지 제목을 입력하세요 *" 
                  value={noticeForm.title}
                  onChange={e => setNoticeForm({ ...noticeForm, title: e.target.value })}
                  className="flex-1 px-4 py-2 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-700 rounded-lg text-xs font-semibold outline-none focus:border-[#3182f6]"
                />
              </div>

              <textarea 
                placeholder="공지 상세 내용을 입력하세요." 
                value={noticeForm.description}
                onChange={e => setNoticeForm({ ...noticeForm, description: e.target.value })}
                rows={3}
                className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-700 rounded-lg text-xs font-normal outline-none focus:border-[#3182f6] resize-none"
              />

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#4e5968] dark:text-gray-300">
                  <input 
                    type="checkbox" 
                    checked={noticeForm.showInBanner}
                    onChange={e => setNoticeForm({...noticeForm, showInBanner: e.target.checked})}
                    className="w-4 h-4 rounded text-[#3182f6] focus:ring-0"
                  />
                  <span>상단 띠 배너에 게시</span>
                </label>

                <div className="flex gap-2">
                  <button onClick={() => setShowNoticeForm(false)} className="px-3 py-1.5 text-xs font-semibold text-[#8b95a1] hover:text-[#4e5968]">취소</button>
                  <button 
                    onClick={handleNoticeSubmit} 
                    disabled={submittingNotice}
                    className="px-4 py-1.5 bg-[#3182f6] text-white text-xs font-bold rounded-lg hover:bg-[#2272eb] disabled:opacity-50"
                  >
                    {submittingNotice ? '저장 중...' : '게시하기'}
                  </button>
                </div>
              </div>
            </div>
          )}
          
          {/* 공지사항 리스트 */}
          <div className="space-y-2.5 overflow-y-auto flex-1 custom-scrollbar pr-1">
            {(notices || [])?.map(notice => {
              const isExpanded = expandedNoticeId === notice.firestoreId;
              return (
                <div 
                  key={notice.firestoreId} 
                  onClick={() => setExpandedNoticeId(isExpanded ? null : notice.firestoreId)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isExpanded 
                      ? 'border-[#3182f6] bg-[#e8f3ff]/20 dark:bg-blue-950/20' 
                      : 'bg-white dark:bg-slate-900 border-[#e5e8eb] dark:border-slate-800 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        notice.tag === '긴급' 
                          ? 'bg-red-50 text-[#e42939]' 
                          : 'bg-[#e8f3ff] text-[#1b64da]'
                      }`}>
                        {notice.tag}
                      </span>
                      <span className="text-xs text-[#8b95a1] font-medium">{notice.createdAt}</span>
                    </div>
                    <ChevronDown size={14} className={`text-[#8b95a1] transition-transform ${isExpanded ? 'rotate-180 text-[#3182f6]' : ''}`} />
                  </div>

                  <h4 className="text-sm font-bold text-[#191f28] dark:text-white leading-snug">{notice.title}</h4>
                  
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-[#e5e8eb] dark:border-slate-800">
                      <p className="text-xs text-[#4e5968] dark:text-gray-300 leading-relaxed whitespace-pre-wrap mb-3">
                        {notice.description || '내용이 없습니다.'}
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNoticeBanner(notice);
                          }}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-all ${
                            notice.showInBanner 
                              ? 'bg-amber-50 text-amber-700 border-amber-200' 
                              : 'bg-[#f2f4f6] text-[#8b95a1] border-[#e5e8eb]'
                          }`}
                        >
                          <Bell size={12} className="inline mr-1" />
                          {notice.showInBanner ? '배너 게시 중' : '배너에 올리기'}
                        </button>

                        {isAdmin && (
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                openModal('notice', notice);
                              }}
                              className="text-xs font-bold text-[#3182f6] hover:underline"
                            >
                              수정
                            </button>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                if(window.confirm('이 공지를 삭제할까요?')) handleNoticeDelete(notice.firestoreId);
                              }}
                              className="text-xs font-bold text-[#e42939] hover:underline"
                            >
                              삭제
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {(notices?.length || 0) === 0 && (
              <div className="py-16 text-center text-[#8b95a1]">
                <p className="text-2xl mb-2">📬</p>
                <p className="text-xs font-medium">게시된 공지사항이 없습니다.</p>
              </div>
            )}
          </div>
        </div>

        {/* ERP 건의 & 개선 요청 (Col 4) */}
        <div className="lg:col-span-12 xl:col-span-4 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col min-h-[380px]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#e8f3ff] text-[#3182f6] flex items-center justify-center">
                <ClipboardList size={18} />
              </div>
              <div>
                <h3 className="font-bold text-[#191f28] dark:text-white text-base">ERP 건의 보드</h3>
                <p className="text-xs text-[#8b95a1]">개선 의견 및 오류 접수</p>
              </div>
            </div>

            <button
              onClick={() => setShowForm(v => !v)}
              className="px-3 py-1.5 rounded-xl bg-[#3182f6] text-white text-xs font-bold hover:bg-[#2272eb] flex items-center gap-1"
            >
              {showForm ? <X size={14}/> : <Plus size={14}/>}
              <span>{showForm ? '닫기' : '건의하기'}</span>
            </button>
          </div>

          {/* 건의 작성 폼 */}
          {showForm && (
            <div className="mb-4 p-4 bg-[#f2f4f6] dark:bg-slate-800 rounded-xl border border-[#e5e8eb] dark:border-slate-700 space-y-2.5">
              <input
                className="w-full bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-[#3182f6]"
                placeholder="건의 제목/기능명 *"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              />
              <div className="flex gap-1.5">
                {['긴급', '일반', '개선'].map(p => (
                  <button 
                    key={p} 
                    type="button"
                    onClick={() => setForm(f => ({...f, priority: p}))} 
                    className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition-all ${
                      form.priority === p 
                        ? 'bg-[#3182f6] text-white border-[#3182f6]' 
                        : 'bg-white dark:bg-slate-900 text-[#4e5968] border-[#e5e8eb]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button 
                onClick={handleSubmit} 
                disabled={!form.title.trim() || submitting} 
                className="w-full py-2 bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-xs rounded-lg disabled:opacity-50"
              >
                {submitting ? '제출 중...' : '건의 등록하기'}
              </button>
            </div>
          )}

          {/* 필터 탭 */}
          <div className="flex gap-1 mb-3 border-b border-[#e5e8eb] dark:border-slate-800 pb-2">
            {FILTERS.map(f => (
              <button 
                key={f} 
                onClick={() => setActiveFilter(f)} 
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  activeFilter === f 
                    ? 'bg-[#3182f6] text-white' 
                    : 'text-[#8b95a1] hover:text-[#4e5968]'
                }`}
              >
                {f} <span className="opacity-60 font-normal">{f === '전체' ? requests.length : countByStatus(f)}</span>
              </button>
            ))}
          </div>

          {/* 건의 카드 리스트 */}
          <div className="space-y-2 overflow-y-auto flex-1 custom-scrollbar pr-1">
            {filteredRequests?.map(req => (
              <RequestCard 
                key={req.firestoreId} 
                req={req} 
                currentUserData={currentUserData} 
                getCollectionRef={getCollectionRef} 
                onDelete={handleDelete} 
              />
            ))}
            {(filteredRequests?.length || 0) === 0 && (
              <div className="py-12 text-center text-[#8b95a1] text-xs">
                접수된 건의 내역이 없습니다.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ── 4. 하단 분석 리포트 (2P 네이버 입고 권고 & 보관료 지출 순위) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* 입고 권고 리스트 */}
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle size={16} />
            </div>
            <h3 className="font-bold text-[#191f28] dark:text-white text-sm">2P 네이버 입고 권고 리스트</h3>
          </div>

          <div className="space-y-2">
            {(dashboardStats?.inboundRequired || []).map((item, idx) => (
              <div key={idx} className="flex items-center justify-between p-3.5 bg-[#f2f4f6] dark:bg-slate-800/60 rounded-xl">
                <div className="flex-1 min-w-0 mr-4">
                  <p className="text-xs font-bold text-[#191f28] dark:text-white truncate">{item.productName}</p>
                  <p className="text-[10px] text-[#8b95a1] font-mono">SKU: {item.productId}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-extrabold text-amber-600">발주 권고 {item.gap?.toLocaleString()}개</p>
                  <p className="text-[10px] text-[#8b95a1]">목표: {item.targetStock} / 현재: {item.currentStock}</p>
                </div>
              </div>
            ))}
            {(dashboardStats?.inboundRequired || []).length === 0 && (
              <p className="text-center py-10 text-xs text-[#8b95a1] font-medium">재고가 충분하며 입고 권고 품목이 없습니다.</p>
            )}
          </div>
        </div>

        {/* 보관료 지출 순위 */}
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
            <h3 className="font-bold text-[#191f28] dark:text-white text-sm">2P 네이버 보관료 상위 품목</h3>
          </div>

          <div className="space-y-2">
            {(dashboardStats?.highFeeProducts || []).map(item => (
              <div key={item.productId} className="flex items-center justify-between p-3.5 bg-[#f2f4f6] dark:bg-slate-800/60 rounded-xl">
                <div className="flex-1 min-w-0 mr-4">
                  <p className="text-xs font-bold text-[#191f28] dark:text-white truncate">{item.productName}</p>
                  <p className="text-[10px] text-[#8b95a1] font-mono">SKU: {item.productId}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-black text-[#e42939]">{item.totalFee?.toLocaleString()}원</p>
                </div>
              </div>
            ))}
            {(dashboardStats?.highFeeProducts || []).length === 0 && (
              <p className="text-center py-10 text-xs text-[#8b95a1] font-medium">발생한 보관료가 없습니다.</p>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
