import React, { useState, useMemo, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import {
  ShoppingBag, TrendingUp, Filter, Calendar, Layers, Download, CheckCircle2,
  ChevronRight, BarChart3, Tag, Box, X, Search, AlertCircle, ArrowUpRight,
  RefreshCw, FileSpreadsheet, Package, DollarSign, PieChart, Store, Truck, Percent
} from 'lucide-react';
import * as XLSX from 'xlsx';

/**
 * 토스(Toss) 스타일 미니멀 & 클린 UI
 * 2P 풀필먼트 네이버 실적 대시보드 & 상세 리포트
 */
export default function Naver2pReport({
  processedOrders = [],
  products = [],
  categories = [],
  vendors = [],
  dateRange = { from: '', to: '' },
  activeNavTab,
  onNavTabChange
}) {
  // ── 1. 서브 탭 상태 ('dashboard', 'table') ──
  const mapNavToSubTab = (navKey) => {
    switch (navKey) {
      case 'naver_2p_detail': return 'table';
      case 'naver_2p':
      default: return 'dashboard';
    }
  };

  const mapSubTabToNav = (subTabKey) => {
    switch (subTabKey) {
      case 'table': return 'naver_2p_detail';
      case 'dashboard':
      default: return 'naver_2p';
    }
  };

  const [activeTab, setActiveTab] = useState(() => mapNavToSubTab(activeNavTab));

  useEffect(() => {
    if (activeNavTab) {
      setActiveTab(mapNavToSubTab(activeNavTab));
    }
  }, [activeNavTab]);

  const handleSubTabChange = (tabId) => {
    setActiveTab(tabId);
    if (onNavTabChange) {
      onNavTabChange(mapSubTabToNav(tabId));
    }
  };

  // ── 2. 필터 상태 ──
  // 기본적으로 상단 헤더 기간 연동('CUSTOM') 모드로 동작하여 쾌적한 속도 유지
  const [periodPreset, setPeriodPreset] = useState('CUSTOM'); // 'CUSTOM', 'THIS_MONTH', 'LAST_MONTH', 'ALL'
  const [selectedTradeType, setSelectedTradeType] = useState('ALL'); // 'ALL', '출고', '반품'
  const [searchTerm, setSearchTerm] = useState('');
  const [rankingSortBy, setRankingSortBy] = useState('revenue'); // 'revenue' | 'quantity' | 'margin'
  const [chartMetric, setChartMetric] = useState('revenue'); // 'revenue' | 'margin' | 'quantity'

  // 상단 글로벌 날짜 변경 시 자동으로 상단 날짜 연동 모드로 동기화
  useEffect(() => {
    if (dateRange?.from || dateRange?.to) {
      setPeriodPreset('CUSTOM');
    }
  }, [dateRange?.from, dateRange?.to]);

  // 페이징 (테이블 탭용)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // ── 3. 필터링 로직 ──
  const filteredOrders = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const thisMonthStr = `${curYear}-${curMonth}`;

    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    return (processedOrders || []).filter(order => {
      const d = String(order.date || order.orderDate || '').substring(0, 10);

      // 기간 프리셋 필터
      if (periodPreset === 'THIS_MONTH' && !d.startsWith(thisMonthStr)) return false;
      if (periodPreset === 'LAST_MONTH' && !d.startsWith(lastMonthStr)) return false;
      if (periodPreset === 'CUSTOM') {
        if (dateRange?.from && d < dateRange.from) return false;
        if (dateRange?.to && d > dateRange.to) return false;
      }

      // 거래유형 필터 (출고/판매, 반품, 반출)
      if (selectedTradeType !== 'ALL') {
        const isOutbound = order.type === '출고' || order.type === '판매';
        if (selectedTradeType === '출고' && !isOutbound) return false;
        if (selectedTradeType === '반품' && order.type !== '반품') return false;
      }

      // 검색어 필터 (주문번호, 상품명, 주문자명)
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const p = products.find(prod => prod.id === order.productId);
        const pName = (order.productName || p?.name || '').toLowerCase();
        const orderId = String(order.orderId || order.id || '').toLowerCase();
        const buyer = String(order.buyerName || '').toLowerCase();
        if (!pName.includes(q) && !orderId.includes(q) && !buyer.includes(q)) return false;
      }

      return true;
    });
  }, [processedOrders, products, periodPreset, dateRange, selectedTradeType, searchTerm]);

  // ── 4. 통계 메트릭 계산 ──
  const summaryMetrics = useMemo(() => {
    let totalRevenue = 0;
    let totalFulfillmentCost = 0;
    let totalMargin = 0;
    let totalQty = 0;
    let normalOrderCount = 0;
    let returnCount = 0;
    let returnAmount = 0;

    filteredOrders.forEach(o => {
      const isReturn = o.type === '반품';
      const rev = Number(o.revenue) || 0;
      const cost = Number(o.fulfillmentCost) || 0;
      const margin = Number(o.margin) || 0;
      const qty = Number(o.quantity) || 0;

      totalRevenue += rev;
      totalFulfillmentCost += cost;
      totalMargin += margin;

      if (isReturn) {
        returnCount += 1;
        returnAmount += Math.abs(rev);
      } else {
        normalOrderCount += 1;
        totalQty += qty;
      }
    });

    const feeRate = totalRevenue > 0 ? ((totalFulfillmentCost / totalRevenue) * 100).toFixed(1) : 0;
    const marginRate = totalRevenue > 0 ? ((totalMargin / totalRevenue) * 100).toFixed(1) : 0;
    const returnRate = (normalOrderCount + returnCount) > 0
      ? ((returnCount / (normalOrderCount + returnCount)) * 100).toFixed(1)
      : 0;

    return {
      totalRevenue,
      totalFulfillmentCost,
      totalMargin,
      totalQty,
      normalOrderCount,
      returnCount,
      returnAmount,
      feeRate,
      marginRate,
      returnRate
    };
  }, [filteredOrders]);

  // ── 5. 일별 매출/마진/출고 추이 데이터 ──
  const dailyTrend = useMemo(() => {
    const map = {};
    filteredOrders.forEach(o => {
      const d = String(o.date || o.orderDate || '').substring(0, 10);
      if (!d || !d.match(/^\d{4}-\d{2}-\d{2}$/)) return;
      if (!map[d]) {
        map[d] = { date: d, revenue: 0, margin: 0, cost: 0, qty: 0 };
      }
      map[d].revenue += Number(o.revenue) || 0;
      map[d].margin += Number(o.margin) || 0;
      map[d].cost += Number(o.fulfillmentCost) || 0;
      if (o.type !== '반품') {
        map[d].qty += Number(o.quantity) || 0;
      }
    });

    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredOrders]);

  const maxChartValue = useMemo(() => {
    if (chartMetric === 'quantity') {
      return Math.max(...dailyTrend.map(d => d.qty), 10);
    }
    if (chartMetric === 'margin') {
      return Math.max(...dailyTrend.map(d => Math.max(0, d.margin)), 100000);
    }
    return Math.max(...dailyTrend.map(d => Math.max(0, d.revenue)), 1000000);
  }, [dailyTrend, chartMetric]);

  // ── 7. 베스트셀러 상품 랭킹 (Top 10) ──
  const topProducts = useMemo(() => {
    const map = {};
    filteredOrders.forEach(o => {
      const p = products.find(prod => prod.id === o.productId);
      const id = o.productId || o.productName || '미확인';
      const name = o.productName || p?.name || '상품명 없음';
      const cat = o.category || p?.category || '기타';

      if (!map[id]) {
        map[id] = { productId: id, productName: name, category: cat, revenue: 0, margin: 0, qty: 0, orderCount: 0 };
      }
      map[id].revenue += Number(o.revenue) || 0;
      map[id].margin += Number(o.margin) || 0;
      map[id].orderCount += 1;
      if (o.type !== '반품') {
        map[id].qty += Number(o.quantity) || 0;
      }
    });

    const arr = Object.values(map);
    if (rankingSortBy === 'quantity') arr.sort((a, b) => b.qty - a.qty);
    else if (rankingSortBy === 'margin') arr.sort((a, b) => b.margin - a.margin);
    else arr.sort((a, b) => b.revenue - a.revenue);

    return arr.slice(0, 10);
  }, [filteredOrders, products, rankingSortBy]);

  // ── 8. 비용 항목별 세부 구성 분석 ──
  const costBreakdown = useMemo(() => {
    const map = {};
    filteredOrders.forEach(o => {
      if (Array.isArray(o.appliedCostsDetail)) {
        o.appliedCostsDetail.forEach(c => {
          const cat = c.category || c.name || '기타 비용';
          if (!map[cat]) map[cat] = 0;
          map[cat] += Number(c.amount) || 0;
        });
      }
    });

    const total = Object.values(map).reduce((s, v) => s + v, 0);
    return Object.entries(map).map(([name, amount]) => ({
      name,
      amount,
      share: total > 0 ? ((amount / total) * 100).toFixed(1) : 0
    })).sort((a, b) => b.amount - a.amount);
  }, [filteredOrders]);

  // ── 9. 페이징 처리 (테이블용) ──
  const totalPages = Math.ceil(filteredOrders.length / pageSize) || 1;
  const pagedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // ── 10. 엑셀 다운로드 ──
  const handleExportExcel = () => {
    if (!filteredOrders.length) {
      alert('추출할 데이터가 없습니다.');
      return;
    }

    const excelRows = filteredOrders.map((o, idx) => {
      const p = products.find(prod => prod.id === o.productId);
      return {
        'No': idx + 1,
        '주문일자': String(o.date || o.orderDate || '').substring(0, 10),
        '주문번호': o.orderId || o.id || '',
        '상품코드': o.productId || '',
        '상품명': o.productName || p?.name || '',
        '카테고리': o.category || p?.category || '',
        '거래유형': o.type || '출고',
        '수량': Number(o.quantity) || 0,
        '판매단가': Number(o.salePrice) || 0,
        '총 매출액': Number(o.revenue) || 0,
        '풀필먼트 비용': Number(o.fulfillmentCost) || 0,
        '순 마진': Number(o.margin) || 0,
        '구매자명': o.buyerName || ''
      };
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '2P네이버실적');
    XLSX.writeFile(wb, `2P_풀필먼트_네이버_실적_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="space-y-6">
      
      {/* ── 상단 헤더 & 서브 탭 네비게이션 ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#e5e8eb] dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-[#191f28] dark:text-white tracking-tight flex items-center gap-2">
              <span className="w-2.5 h-6 bg-emerald-500 rounded-full" />
              2P 풀필먼트 네이버 실적 대시보드
            </h2>
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              NAVER 2P
            </span>
          </div>
          <p className="text-xs font-bold text-[#8b95a1] mt-1">
            네이버 2P 풀필먼트 출고·반품 실적과 마진 및 풀필먼트 비용을 실시간으로 정밀 분석합니다.
          </p>
        </div>

        {/* 탭 전환 바 */}
        <div className="flex bg-[#f2f4f6] dark:bg-slate-800/80 p-1 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shrink-0">
          <button
            onClick={() => handleSubTabChange('dashboard')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'dashboard'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs font-black'
                : 'text-[#8b95a1] hover:text-[#4e5968]'
            }`}
          >
            <BarChart3 size={15} />
            <span>2P 대시보드</span>
          </button>
          <button
            onClick={() => handleSubTabChange('table')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'table'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs font-black'
                : 'text-[#8b95a1] hover:text-[#4e5968]'
            }`}
          >
            <FileSpreadsheet size={15} />
            <span>판매 상세 내역 ({filteredOrders.length})</span>
          </button>
        </div>
      </div>

      {/* ── 공통 필터 바 ── */}
      <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* 기간 프리셋 */}
          <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
            {[
              {
                id: 'CUSTOM',
                label: dateRange?.from && dateRange?.to
                  ? `상단 기간 (${dateRange.from} ~ ${dateRange.to})`
                  : '상단 날짜필터 연동 (기본)'
              },
              { id: 'THIS_MONTH', label: '이번 달' },
              { id: 'LAST_MONTH', label: '지난 달' },
              { id: 'ALL', label: '전체 기간' }
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setPeriodPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodPreset === p.id
                    ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs font-black'
                    : 'text-[#8b95a1] hover:text-[#4e5968]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* 거래유형 필터 */}
          <select
            value={selectedTradeType}
            onChange={e => setSelectedTradeType(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-bold border border-transparent focus:border-[#3182f6] outline-none cursor-pointer"
          >
            <option value="ALL">전체 거래유형</option>
            <option value="출고">정상 출고만</option>
            <option value="반품">반품 내역만</option>
          </select>
        </div>

        {/* 우측 검색 및 엑셀 추출 */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="주문번호, 상품명, 구매자 검색..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-semibold border border-transparent focus:border-[#3182f6] outline-none"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400">
                <X size={13} />
              </button>
            )}
          </div>

          <button
            onClick={handleExportExcel}
            disabled={filteredOrders.length === 0}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Download size={14} />
            <span>엑셀 추출</span>
          </button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 1. 2P 네이버 실적 대시보드 ───────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* 핵심 KPI 카드 4종 (토스 스타일) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* 총 매출액 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>네이버 2P 총 매출액</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
                {summaryMetrics.totalRevenue.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>정상 출고: {summaryMetrics.normalOrderCount}건</span>
                {summaryMetrics.returnAmount > 0 && (
                  <span className="text-rose-500 font-bold">반품 -{summaryMetrics.returnAmount.toLocaleString()}원</span>
                )}
              </p>
            </div>

            {/* 순 마진액 (영업이익) */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>네이버 2P 순 마진 (영업이익)</span>
                <span className="w-2 h-2 rounded-full bg-[#3182f6]" />
              </div>
              <p className={`text-2xl md:text-3xl font-black tracking-tight ${
                summaryMetrics.totalMargin >= 0 ? 'text-[#3182f6]' : 'text-rose-500'
              }`}>
                {summaryMetrics.totalMargin.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>순 마진율</span>
                <span className={`font-bold ${summaryMetrics.totalMargin >= 0 ? 'text-[#3182f6]' : 'text-rose-500'}`}>
                  {summaryMetrics.marginRate}%
                </span>
              </p>
            </div>

            {/* 풀필먼트 수수료/비용 총액 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>풀필먼트 비용 및 수수료</span>
                <span className="w-2 h-2 rounded-full bg-rose-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-rose-500 tracking-tight">
                {summaryMetrics.totalFulfillmentCost.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>실효 비용률</span>
                <span className="text-rose-500 font-bold">{summaryMetrics.feeRate}%</span>
              </p>
            </div>

            {/* 순 출고수량 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>순 출고수량</span>
                <span className="w-2 h-2 rounded-full bg-purple-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
                {summaryMetrics.totalQty.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">개</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>반품 {summaryMetrics.returnCount}건</span>
                <span className="text-amber-600 font-bold">반품률 {summaryMetrics.returnRate}%</span>
              </p>
            </div>

          </div>

          {/* ── 일별 실적 추이 바 차트 (전폭 Full Width 카드) ── */}
          <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  chartMetric === 'revenue' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600' :
                  chartMetric === 'margin' ? 'bg-blue-50 dark:bg-blue-950/40 text-[#3182f6]' :
                  'bg-purple-50 dark:bg-purple-950/40 text-purple-600'
                }`}>
                  <TrendingUp size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">
                    일별 {chartMetric === 'revenue' ? '매출액' : chartMetric === 'margin' ? '순 마진' : '출고 수량'} 추이
                  </h3>
                  <p className="text-xs text-[#8b95a1] mt-0.5">
                    조회 기간 총 {dailyTrend.length}일간의 일자별 실적 변동 그래프
                  </p>
                </div>
              </div>

              {/* 지표 토글 (매출액 / 마진 / 출고수량) */}
              <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl text-xs font-bold shrink-0 self-start sm:self-auto">
                <button
                  onClick={() => setChartMetric('revenue')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    chartMetric === 'revenue'
                      ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs font-black'
                      : 'text-[#8b95a1] hover:text-[#4e5968]'
                  }`}
                >
                  매출액 (원)
                </button>
                <button
                  onClick={() => setChartMetric('margin')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    chartMetric === 'margin'
                      ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs font-black'
                      : 'text-[#8b95a1] hover:text-[#4e5968]'
                  }`}
                >
                  순 마진 (원)
                </button>
                <button
                  onClick={() => setChartMetric('quantity')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    chartMetric === 'quantity'
                      ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-400 shadow-xs font-black'
                      : 'text-[#8b95a1] hover:text-[#4e5968]'
                  }`}
                >
                  출고 수량 (개)
                </button>
              </div>
            </div>

            {/* 바 차트 렌더링 영역 */}
            {dailyTrend.length > 0 ? (
              <div className="space-y-3">
                <div className="h-56 flex items-end gap-2 pt-8 pb-3 border-b border-[#e5e8eb] dark:border-slate-800 overflow-x-auto custom-scrollbar">
                  {dailyTrend.map(d => {
                    const val = chartMetric === 'quantity' ? d.qty : chartMetric === 'margin' ? Math.max(0, d.margin) : Math.max(0, d.revenue);
                    const hRatio = maxChartValue > 0 ? Math.max(Math.min((val / maxChartValue) * 100, 100), val > 0 ? 6 : 2) : 2;

                    const barColor = 
                      chartMetric === 'revenue' 
                        ? 'bg-emerald-500 group-hover:bg-emerald-600' 
                        : chartMetric === 'margin'
                        ? 'bg-[#3182f6] group-hover:bg-[#2272eb]'
                        : 'bg-purple-500 group-hover:bg-purple-600';

                    return (
                      <div key={d.date} className="flex-1 min-w-[38px] sm:min-w-[44px] h-full flex flex-col justify-end items-center group relative cursor-pointer">
                        {/* 마우스 호버 토스 스타일 툴팁 */}
                        <div className="absolute top-0 opacity-0 group-hover:opacity-100 transition-all duration-150 bg-slate-900/95 backdrop-blur-md text-white text-[11px] font-bold px-3 py-2 rounded-xl pointer-events-none whitespace-nowrap z-30 shadow-xl border border-slate-700 -translate-y-2 group-hover:translate-y-0">
                          <div className="font-mono text-emerald-400 font-extrabold mb-1">{d.date}</div>
                          <div className="text-slate-100">매출: <span className="font-mono font-bold text-white">{d.revenue.toLocaleString()}원</span></div>
                          <div className="text-blue-300">순마진: <span className="font-mono font-bold">{d.margin.toLocaleString()}원</span></div>
                          <div className="text-purple-300">출고: <span className="font-mono font-bold">{d.qty.toLocaleString()}개</span></div>
                        </div>

                        {/* 막대 배경 트랙 및 채우기 바 */}
                        <div className="w-full max-w-[28px] sm:max-w-[34px] bg-[#f2f4f6] dark:bg-slate-800 rounded-t-lg flex-1 flex items-end overflow-hidden">
                          <div 
                            className={`w-full ${barColor} rounded-t-lg transition-all duration-300 shadow-2xs`}
                            style={{ height: `${hRatio}%` }}
                          />
                        </div>

                        {/* 하단 날짜 라벨 (MM-DD) */}
                        <span className="text-[10px] font-mono font-bold text-[#8b95a1] truncate w-full text-center mt-2 shrink-0">
                          {d.date.substring(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* 하단 요약 및 힌트 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#8b95a1] pt-1 font-medium">
                  <span className="flex items-center gap-1.5">
                    <span>💡</span>
                    <span>막대에 마우스를 올리면 해당 일자의 상세 매출·마진·출고량이 표시됩니다.</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-4 font-mono font-bold text-[#191f28] dark:text-white text-xs">
                    <span>
                      일 최고: <strong className="text-emerald-600 dark:text-emerald-400">{maxChartValue.toLocaleString()}{chartMetric === 'quantity' ? '개' : '원'}</strong>
                    </span>
                    <span>
                      일 평균: <strong className="text-[#3182f6]">{dailyTrend.length > 0 ? Math.round((chartMetric === 'quantity' ? summaryMetrics.totalQty : chartMetric === 'margin' ? summaryMetrics.totalMargin : summaryMetrics.totalRevenue) / dailyTrend.length).toLocaleString() : 0}{chartMetric === 'quantity' ? '개' : '원'}</strong>
                    </span>
                    <span>
                      영업일: <strong className="text-purple-600">{dailyTrend.length}일</strong>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center text-[#8b95a1] text-xs font-medium">
                해당 기간에 집계된 일별 실적 데이터가 없습니다.
              </div>
            )}
          </div>

          {/* ── 베스트셀러 TOP 10 상품 & 풀필먼트 비용 세부 구성 ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* 베스트셀러 TOP 10 (Col 7) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Package size={17} className="text-purple-600" />
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">네이버 2P 인기 상품 TOP 10</h3>
                </div>

                {/* 정렬 토글 */}
                <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-0.5 rounded-lg text-xs font-bold">
                  <button
                    onClick={() => setRankingSortBy('revenue')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      rankingSortBy === 'revenue' ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-xs' : 'text-[#8b95a1]'
                    }`}
                  >
                    매출순
                  </button>
                  <button
                    onClick={() => setRankingSortBy('quantity')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      rankingSortBy === 'quantity' ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-xs' : 'text-[#8b95a1]'
                    }`}
                  >
                    수량순
                  </button>
                  <button
                    onClick={() => setRankingSortBy('margin')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      rankingSortBy === 'margin' ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-xs' : 'text-[#8b95a1]'
                    }`}
                  >
                    마진순
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e5e8eb] dark:border-slate-800 text-[#8b95a1]">
                      <th className="py-2.5 font-bold w-10 text-center">순위</th>
                      <th className="py-2.5 font-bold">상품명</th>
                      <th className="py-2.5 font-bold text-right">수량</th>
                      <th className="py-2.5 font-bold text-right">매출액</th>
                      <th className="py-2.5 font-bold text-right">순마진</th>
                      <th className="py-2.5 font-bold text-right">마진율</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e8eb] dark:divide-slate-800">
                    {topProducts.map((p, idx) => {
                      const mRate = p.revenue > 0 ? Math.round((p.margin / p.revenue) * 100) : 0;
                      return (
                        <tr key={p.productId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 text-center font-bold">
                            <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] ${
                              idx === 0 ? 'bg-amber-100 text-amber-700 font-black' :
                              idx === 1 ? 'bg-slate-200 text-slate-700 font-bold' :
                              idx === 2 ? 'bg-orange-100 text-orange-700 font-bold' :
                              'text-slate-400 font-medium'
                            }`}>
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-2.5 max-w-[200px] truncate font-bold text-[#191f28] dark:text-white" title={p.productName}>
                            {p.productName}
                          </td>
                          <td className="py-2.5 text-right font-mono text-purple-600 font-bold">
                            {p.qty.toLocaleString()}개
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-[#191f28] dark:text-white">
                            {p.revenue.toLocaleString()}원
                          </td>
                          <td className={`py-2.5 text-right font-mono font-bold ${
                            p.margin >= 0 ? 'text-[#3182f6]' : 'text-rose-500'
                          }`}>
                            {p.margin.toLocaleString()}원
                          </td>
                          <td className={`py-2.5 text-right font-mono font-bold ${
                            mRate >= 0 ? 'text-emerald-600' : 'text-rose-500'
                          }`}>
                            {mRate}%
                          </td>
                        </tr>
                      );
                    })}
                    {topProducts.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-[#8b95a1]">
                          해당 조건의 판매 상품이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 풀필먼트 비용 세부 구성 (Col 5) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Truck size={17} className="text-rose-500" />
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">풀필먼트 비용 구성</h3>
                </div>
                <span className="text-xs text-rose-500 font-bold">
                  총 {summaryMetrics.totalFulfillmentCost.toLocaleString()}원
                </span>
              </div>

              <div className="space-y-3">
                {costBreakdown.map(item => (
                  <div key={item.name} className="p-3 bg-[#f9fafb] dark:bg-slate-800/60 rounded-xl border border-[#e5e8eb] dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#191f28] dark:text-white">{item.name}</p>
                      <p className="text-[11px] text-[#8b95a1] font-mono mt-0.5">비중 {item.share}%</p>
                    </div>
                    <p className="text-xs font-bold text-rose-500 font-mono">
                      {item.amount.toLocaleString()}원
                    </p>
                  </div>
                ))}
                {costBreakdown.length === 0 && (
                  <p className="text-xs text-[#8b95a1] text-center py-6">부과된 풀필먼트 비용 내역이 없습니다.</p>
                )}
              </div>
            </div>

          </div>

        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 2. 판매 상세 내역 테이블 ──────────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'table' && (
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
          
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#191f28] dark:text-white text-base flex items-center gap-2">
              <FileSpreadsheet size={17} className="text-emerald-600" />
              <span>네이버 2P 판매 상세 내역 ({filteredOrders.length}건)</span>
            </h3>

            {/* 페이지당 행 수 */}
            <div className="flex items-center gap-2 text-xs font-bold text-[#8b95a1]">
              <span>페이지당:</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-[#f2f4f6] dark:bg-slate-800 border border-transparent outline-none cursor-pointer"
              >
                <option value={25}>25개</option>
                <option value={50}>50개</option>
                <option value={100}>100개</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#f9fafb] dark:bg-slate-800/60 border-y border-[#e5e8eb] dark:border-slate-800 text-[#8b95a1]">
                  <th className="py-3 px-3 font-bold">주문일자</th>
                  <th className="py-3 px-3 font-bold">주문번호</th>
                  <th className="py-3 px-3 font-bold">상품명</th>
                  <th className="py-3 px-3 font-bold">카테고리</th>
                  <th className="py-3 px-3 font-bold text-center">유형</th>
                  <th className="py-3 px-3 font-bold text-right">수량</th>
                  <th className="py-3 px-3 font-bold text-right">판매단가</th>
                  <th className="py-3 px-3 font-bold text-right">매출액</th>
                  <th className="py-3 px-3 font-bold text-right">풀필먼트비용</th>
                  <th className="py-3 px-3 font-bold text-right">순마진</th>
                  <th className="py-3 px-3 font-bold text-center">구매자</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8eb] dark:divide-slate-800">
                {pagedOrders.map(o => {
                  const p = products.find(prod => prod.id === o.productId);
                  const isReturn = o.type === '반품';
                  return (
                    <tr key={o.firestoreId || o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-mono text-[#8b95a1] whitespace-nowrap">
                        {String(o.date || o.orderDate || '').substring(0, 10)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#191f28] dark:text-white whitespace-nowrap">
                        {o.orderId || o.id || '-'}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#191f28] dark:text-white max-w-[240px] truncate" title={o.productName || p?.name}>
                        {o.productName || p?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-[#8b95a1] whitespace-nowrap">
                        {o.category || p?.category || '-'}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isReturn ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        }`}>
                          {o.type === '판매' ? '출고' : (o.type || '출고')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold">
                        {Number(o.quantity || 0).toLocaleString()}개
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#8b95a1]">
                        {Number(o.salePrice || 0).toLocaleString()}원
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[#191f28] dark:text-white">
                        {Number(o.revenue || 0).toLocaleString()}원
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-rose-500 font-bold">
                        {Number(o.fulfillmentCost || 0).toLocaleString()}원
                      </td>
                      <td className={`py-3 px-3 text-right font-mono font-bold ${
                        Number(o.margin || 0) >= 0 ? 'text-[#3182f6]' : 'text-rose-500'
                      }`}>
                        {Number(o.margin || 0).toLocaleString()}원
                      </td>
                      <td className="py-3 px-3 text-center text-[#8b95a1] whitespace-nowrap">
                        {o.buyerName || '-'}
                      </td>
                    </tr>
                  );
                })}
                {pagedOrders.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-xs text-[#8b95a1]">
                      해당 조건의 판매 상세 내역이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 페이징 컨트롤 */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-[#e5e8eb] dark:border-slate-800 text-xs">
              <span className="text-[#8b95a1]">
                총 <strong>{filteredOrders.length}</strong>건 중 {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredOrders.length)}건 표시
              </span>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage <= 1}
                  className="px-3 py-1 rounded-lg border border-[#e5e8eb] dark:border-slate-800 text-[#8b95a1] hover:text-[#191f28] disabled:opacity-40 cursor-pointer"
                >
                  이전
                </button>
                <span className="px-3 py-1 font-mono font-bold text-[#191f28] dark:text-white">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage >= totalPages}
                  className="px-3 py-1 rounded-lg border border-[#e5e8eb] dark:border-slate-800 text-[#8b95a1] hover:text-[#191f28] disabled:opacity-40 cursor-pointer"
                >
                  다음
                </button>
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
}
