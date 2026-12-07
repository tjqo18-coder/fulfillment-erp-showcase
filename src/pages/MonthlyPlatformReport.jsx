import React, { useState, useMemo, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import { Calendar, Download, Store, Package, Layers, TrendingUp, DollarSign, Filter, RotateCcw, BarChart3, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { getSavedOpenMarketData } from '../utils/openMarketParser';
import { getSavedCoupang2pData } from '../utils/coupang2pParser';

export default function MonthlyPlatformReport({ processedOrders = [], products = [] }) {
  // 활성 탭: 'platform' (플랫폼별), 'category' (제품 카테고리별)
  const [activeAnalysisType, setActiveAnalysisType] = useState('platform');

  // 금액 기준 모드: 'revenue' (결제 매출), 'settlement' (정산 입금액)
  const [metricMode, setMetricMode] = useState('revenue');

  // 연도 선택 상태 (기본값: 2026년)
  const [selectedYear, setSelectedYear] = useState('2026');

  // 오픈마켓 데이터 로드 & 실시간 동기화
  const [openMarketRecords, setOpenMarketRecords] = useState(() => {
    const saved = getSavedOpenMarketData();
    return saved?.records || [];
  });

  useEffect(() => {
    const handleSync = (e) => {
      if (e.detail && Array.isArray(e.detail.records)) {
        setOpenMarketRecords(e.detail.records);
      }
    };
    window.addEventListener('openmarket_data_cloud_synced', handleSync);
    return () => window.removeEventListener('openmarket_data_cloud_synced', handleSync);
  }, []);

  // 쿠팡 2P 데이터 로드 & 실시간 동기화
  const [coupang2pRecords, setCoupang2pRecords] = useState(() => {
    const saved = getSavedCoupang2pData();
    return saved?.records || [];
  });

  useEffect(() => {
    const handleCoupangSync = (e) => {
      if (e.detail && Array.isArray(e.detail.records)) {
        setCoupang2pRecords(e.detail.records);
      } else {
        const saved = getSavedCoupang2pData();
        setCoupang2pRecords(saved?.records || []);
      }
    };
    window.addEventListener('coupang2p_data_cloud_synced', handleCoupangSync);
    return () => window.removeEventListener('coupang2p_data_cloud_synced', handleCoupangSync);
  }, []);

  // 2P 네이버 상품 ID -> 카테고리 매핑 사전
  const productCategoryMap = useMemo(() => {
    const map = {};
    (products || []).forEach(p => {
      if (p.id) map[p.id] = p.category || '2P 네이버 풀필먼트 상품';
    });
    return map;
  }, [products]);

  // 통합 트랜잭션 정규화 (2P 풀필먼트 네이버 + 오픈마켓 통합 풀)
  const unifiedTransactions = useMemo(() => {
    const list = [];

    // 1. 2P 네이버 풀필먼트 데이터 추가 (플랫폼 = '2P 풀필먼트 네이버')
    (processedOrders || []).forEach(o => {
      if (!o.date || o.type === '반품') return;
      const dStr = String(o.date).substring(0, 10);
      const monthStr = dStr.substring(0, 7);
      const cat = productCategoryMap[o.productId] || '네이버 풀필먼트';
      const rev = Number(o.revenue || 0);
      const set = Number(o.revenue || 0) - Number(o.fulfillmentCost || 0);

      list.push({
        date: dStr,
        month: monthStr,
        year: monthStr.split('-')[0],
        platform: '2P 풀필먼트 네이버',
        category: cat,
        amount: rev,
        settlementAmount: set,
        quantity: Number(o.quantity || 1)
      });
    });

    // 2. 오픈마켓 데이터 추가 (쿠팡 및 모든 마켓 날짜/연도 정밀 정규화)
    (openMarketRecords || []).forEach(r => {
      let dateStr = String(r.orderDate || '').trim();
      let monthStr = String(r.month || '').trim();
      let yearStr = String(r.year || '').trim();

      // dateStr 정규화 (YYYY-MM-DD)
      if (dateStr.match(/^\d{4}[-.]\d{1,2}[-.]\d{1,2}/)) {
        const parts = dateStr.replace(/\./g, '-').split('-');
        dateStr = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].substring(0, 2).padStart(2, '0')}`;
        if (!monthStr) monthStr = `${parts[0]}-${parts[1].padStart(2, '0')}`;
        if (!yearStr) yearStr = parts[0];
      } else if (dateStr.match(/^\d{8}$/)) {
        dateStr = `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
        if (!monthStr) monthStr = dateStr.substring(0, 7);
        if (!yearStr) yearStr = dateStr.substring(0, 4);
      }

      // monthStr 정규화 (YYYY-MM)
      if (monthStr.match(/^\d{4}[-.]\d{1,2}$/)) {
        const [y, m] = monthStr.replace(/\./g, '-').split('-');
        monthStr = `${y}-${m.padStart(2, '0')}`;
        if (!yearStr) yearStr = y;
      }

      if (!yearStr) yearStr = '2026';
      if (!monthStr) monthStr = `${yearStr}-01`;
      if (!dateStr) dateStr = `${monthStr}-01`;

      const cat = r.category || '주변기기기타';
      const mkt = r.market || '기타 오픈마켓';
      const rev = Number(r.amount || 0);
      const set = Number(r.settlementAmount || r.amount || 0);

      list.push({
        date: dateStr,
        month: monthStr,
        year: yearStr,
        platform: mkt,
        category: cat,
        amount: rev,
        settlementAmount: set,
        quantity: Number(r.quantity || 1)
      });
    });

    // 3. 2P 쿠팡 풀필먼트 데이터 추가 (플랫폼 = '2P 풀필먼트 쿠팡')
    (coupang2pRecords || []).forEach(r => {
      let dateStr = String(r.orderDate || '').trim();
      let monthStr = String(r.month || '').trim();
      let yearStr = String(r.year || '').trim();

      if (dateStr.match(/^\d{4}[-.]\d{1,2}[-.]\d{1,2}/)) {
        const parts = dateStr.replace(/\./g, '-').split('-');
        dateStr = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].substring(0, 2).padStart(2, '0')}`;
        if (!monthStr) monthStr = `${parts[0]}-${parts[1].padStart(2, '0')}`;
        if (!yearStr) yearStr = parts[0];
      }
      if (!yearStr && monthStr) yearStr = monthStr.split('-')[0];
      if (!yearStr) yearStr = '2026';
      if (!monthStr) monthStr = `${yearStr}-01`;
      if (!dateStr) dateStr = `${monthStr}-01`;

      const cat = r.category || '기타';
      const rev = Number(r.revenue || 0);
      const set = Number(r.settlementAmount || 0);

      list.push({
        date: dateStr,
        month: monthStr,
        year: yearStr,
        platform: '2P 풀필먼트 쿠팡',
        category: cat,
        amount: rev,
        settlementAmount: set,
        quantity: Number(r.quantity || 1)
      });
    });

    return list;
  }, [processedOrders, openMarketRecords, coupang2pRecords, productCategoryMap]);

  // 쿠팡 발생 통계 추출
  const coupangStats = useMemo(() => {
    const yearsWithCoupang = {};
    let totalCoupangAmount = 0;
    unifiedTransactions.forEach(t => {
      if (t.platform === '쿠팡' || t.platform === '2P 풀필먼트 쿠팡') {
        yearsWithCoupang[t.year] = (yearsWithCoupang[t.year] || 0) + t.amount;
        totalCoupangAmount += t.amount;
      }
    });
    return { yearsWithCoupang, totalCoupangAmount };
  }, [unifiedTransactions]);

  // 사용 가능한 연도 목록 자동 추출 ('ALL' 전체 기간 포함)
  const availableYears = useMemo(() => {
    const years = new Set(unifiedTransactions.map(t => t.year).filter(Boolean));
    if (!years.has('2026')) years.add('2026');
    const sorted = Array.from(years).sort((a, b) => b.localeCompare(a));
    return ['ALL', ...sorted];
  }, [unifiedTransactions]);

  // 사용 가능한 모든 플랫폼 목록 및 카테고리 목록
  const allPlatforms = useMemo(() => {
    const set = new Set();
    unifiedTransactions.forEach(t => set.add(t.platform));
    const arr = Array.from(set).filter(p => p !== '2P 풀필먼트 네이버' && p !== '2P 풀필먼트 쿠팡');
    const priority = [];
    if (set.has('2P 풀필먼트 네이버')) priority.push('2P 풀필먼트 네이버');
    if (set.has('2P 풀필먼트 쿠팡')) priority.push('2P 풀필먼트 쿠팡');
    return [...priority, ...arr.sort()];
  }, [unifiedTransactions]);

  const allCategories = useMemo(() => {
    const set = new Set();
    unifiedTransactions.forEach(t => set.add(t.category));
    return Array.from(set).sort();
  }, [unifiedTransactions]);

  // 월별 매트릭스 피벗 집계 (1월부터 12월 중 실제 데이터가 존재하는 월만 활성화)
  const matrixData = useMemo(() => {
    const monthMap = {};
    const columns = activeAnalysisType === 'platform' ? allPlatforms : allCategories;

    // 1. 전체 기간 or 선택된 연도 뼈대 준비
    if (selectedYear !== 'ALL') {
      for (let m = 1; m <= 12; m++) {
        const padM = String(m).padStart(2, '0');
        const monthKey = `${selectedYear}-${padM}`;
        monthMap[monthKey] = {
          month: monthKey,
          monthNum: m,
          year: selectedYear,
          total: 0,
          totalQty: 0,
          breakdown: {}
        };
        columns.forEach(col => {
          monthMap[monthKey].breakdown[col] = { amount: 0, quantity: 0 };
        });
      }
    }

    // 2. 선택된 연도(또는 전체 연도)의 트랜잭션 집계
    unifiedTransactions.forEach(t => {
      if (selectedYear !== 'ALL' && t.year !== selectedYear) return;
      const m = t.month;
      if (!monthMap[m]) {
        monthMap[m] = {
          month: m,
          monthNum: parseInt(m.split('-')[1] || '1', 10),
          year: t.year,
          total: 0,
          totalQty: 0,
          breakdown: {}
        };
        columns.forEach(col => {
          monthMap[m].breakdown[col] = { amount: 0, quantity: 0 };
        });
      }

      const colKey = activeAnalysisType === 'platform' ? t.platform : t.category;
      const val = metricMode === 'revenue' ? t.amount : t.settlementAmount;
      if (!monthMap[m].breakdown[colKey]) {
        monthMap[m].breakdown[colKey] = { amount: 0, quantity: 0 };
      }
      monthMap[m].breakdown[colKey].amount += val;
      monthMap[m].breakdown[colKey].quantity += t.quantity;
      monthMap[m].total += val;
      monthMap[m].totalQty += t.quantity;
    });

    // 3. [사용자 요청] 없는 달은 활성화시키지 말고 보이지 않게 처리 (데이터가 입력되면 살아남!)
    const activeMonths = Object.values(monthMap)
      .filter(row => row.total > 0 || row.totalQty > 0)
      .sort((a, b) => a.month.localeCompare(b.month));

    return activeMonths;
  }, [unifiedTransactions, selectedYear, activeAnalysisType, allPlatforms, allCategories, metricMode]);

  // 컬럼별 총 합계 계산 (하단 서머리 및 비중 계산용)
  const columnTotals = useMemo(() => {
    const columns = activeAnalysisType === 'platform' ? allPlatforms : allCategories;
    const totals = {};
    let grandTotal = 0;

    columns.forEach(col => {
      totals[col] = 0;
    });

    matrixData.forEach(row => {
      columns.forEach(col => {
        totals[col] += (row.breakdown[col]?.amount || 0);
      });
      grandTotal += row.total;
    });

    return { totals, grandTotal };
  }, [matrixData, activeAnalysisType, allPlatforms, allCategories]);

  // 상위 주요 컬럼들
  const topColumns = useMemo(() => {
    const columns = activeAnalysisType === 'platform' ? allPlatforms : allCategories;
    return [...columns].sort((a, b) => (columnTotals.totals[b] || 0) - (columnTotals.totals[a] || 0));
  }, [activeAnalysisType, allPlatforms, allCategories, columnTotals]);

  // 차트 최대값 계산 (20% 헤드룸 부여)
  const maxMonthlyTotal = Math.max(1, ...matrixData.map(d => d.total));
  const chartMax = Math.ceil((maxMonthlyTotal * 1.25) / 1000000) * 1000000 || 10000000;

  const formatKrw = (val) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(val || 0);
  const formatKrwShort = (val) => {
    if (val >= 100000000) return `${(val / 100000000).toFixed(1)}억`;
    if (val >= 10000) return `${Math.round(val / 10000).toLocaleString()}만`;
    return val.toLocaleString();
  };

  // 테마 컬러 매핑
  const getColor = (name, idx) => {
    const palette = [
      '#3182f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', 
      '#06b6d4', '#f97316', '#64748b', '#14b8a6', '#6366f1'
    ];
    if (name === '2P 풀필먼트 네이버' || name === '1P 풀필먼트') return '#3182f6';
    if (name === '2P 풀필먼트 쿠팡') return '#f97316';
    if (name === '네이버 스마트스토어') return '#03c75a';
    if (name === '쿠팡') return '#e61e2b';
    if (name === '알리익스프레스') return '#ff4747';
    if (name === '파워서플라이') return '#3182f6';
    if (name === 'PC CASE') return '#ec4899';
    return palette[idx % palette.length];
  };

  // 엑셀 내보내기
  const handleExportExcel = () => {
    if (matrixData.length === 0) {
      alert("내보낼 데이터가 없습니다.");
      return;
    }

    const columns = topColumns;
    const excelRows = matrixData.map(row => {
      const obj = { '해당 월': row.month, '월 총매출': row.total };
      columns.forEach(col => {
        obj[col] = row.breakdown[col]?.amount || 0;
      });
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeAnalysisType === 'platform' ? `${selectedYear}년_월별_플랫폼_매출` : `${selectedYear}년_월별_카테고리_매출`);
    XLSX.writeFile(wb, `Monthly_${selectedYear}_${activeAnalysisType.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Store size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                MONTHLY PLATFORM & CATEGORY INTELLIGENCE
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {selectedYear}년 ({matrixData.length}개 유효 월 활성화됨)
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              월별 플랫폼 및 제품 카테고리 매출 리포트
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* 금액 모드 스위처 (결제매출 vs 정산가) */}
          <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs font-bold">
            <button
              onClick={() => setMetricMode('revenue')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                metricMode === 'revenue' ? 'bg-[#3182f6] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              결제 매출액
            </button>
            <button
              onClick={() => setMetricMode('settlement')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                metricMode === 'settlement' ? 'bg-[#3182f6] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              정산 입금액
            </button>
          </div>

          <button 
            onClick={handleExportExcel} 
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all"
          >
            <Download size={14} />
            <span>엑셀 추출</span>
          </button>
        </div>
      </div>

      {/* ── 2. [사용자 요청] 연도 전용 깔끔한 선택 바 ── */}
      <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#191f28] dark:text-gray-200 mr-2">
            <Calendar size={16} className="text-[#3182f6]" />
            <span>조회 연도:</span>
          </div>
          <div className="flex items-center bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
            {availableYears.map(yr => {
              const isActive = selectedYear === yr;
              return (
                <button
                  key={yr}
                  onClick={() => setSelectedYear(yr)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-[#3182f6] text-white shadow-sm font-black'
                      : 'text-[#4e5968] dark:text-gray-300 hover:bg-[#e5e8eb] dark:hover:bg-slate-700'
                  }`}
                >
                  {yr}년
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-xs text-[#8b95a1] font-semibold flex items-center gap-1.5">
          <CheckCircle2 size={13} className="text-emerald-500" />
          <span>매출 데이터가 존재하는 월만 자동 활성화 (데이터 입력 시 자동 추가)</span>
        </div>
      </div>

      {/* ── 3. 분석 구분 탭 스위처 (플랫폼별 vs 카테고리별) ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-1">
        <div className="flex items-center bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
          <button
            onClick={() => setActiveAnalysisType('platform')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeAnalysisType === 'platform'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <Store size={14} />
            <span>월 단위 플랫폼별 매출 (풀필먼트 포함)</span>
          </button>

          <button
            onClick={() => setActiveAnalysisType('category')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeAnalysisType === 'category'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <Package size={14} />
            <span>월 단위 제품 카테고리별 매출</span>
          </button>
        </div>

        <div className="text-xs font-bold text-[#8b95a1]">
          {selectedYear === 'ALL' ? '전체 기간 통합 총액' : `${selectedYear}년 총액`}: <span className="font-black text-[#191f28] dark:text-white ml-1">{formatKrw(columnTotals.grandTotal)}</span>
        </div>
      </div>

      {/* ── 4. 상단 누적 비교 시각화 바 차트 (Y축 눈금 완비) ── */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl shadow-sm border border-[#e5e8eb] dark:border-slate-800 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-[#f2f4f6] dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#191f28] dark:text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 size={16} className="text-[#3182f6]" />
              <span>
                {selectedYear === 'ALL' ? '전체 기간' : `${selectedYear}년`} 월별 {activeAnalysisType === 'platform' ? '플랫폼 구성 비중 추이' : '제품군 구성 비중 추이'} ({metricMode === 'revenue' ? '결제매출' : '정산액'})
              </span>
            </h3>
            <span className="text-[10px] text-[#8b95a1] font-semibold sm:hidden">
              ← 좌우 스크롤
            </span>
          </div>

          {/* 전체 활성 플랫폼/카테고리 범례 (쿠팡 포함 빠짐없이 표시) */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs max-w-2xl justify-end">
            {topColumns.filter(name => (columnTotals.totals[name] || 0) > 0 || name === '쿠팡').map((name, idx) => (
              <div key={name} className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: getColor(name, idx) }} />
                <span className={`text-[11px] font-bold ${name === '쿠팡' ? 'text-red-500 font-black' : 'text-[#8b95a1] dark:text-slate-300'}`}>
                  {name}
                </span>
              </div>
            ))}
          </div>
        </div>

        {matrixData.length > 0 ? (
          <div className="overflow-x-auto custom-scrollbar">
            <div 
              className="relative pt-12 pb-2" 
              style={{ minWidth: `${Math.max(520, matrixData.length * 60 + 80)}px` }}
            >
              {/* Y축 눈금 및 수평 가이드선 */}
              <div className="absolute inset-x-0 top-12 bottom-10 flex flex-col justify-between pointer-events-none pl-12 sm:pl-16 z-0">
                {[1, 0.75, 0.5, 0.25, 0].map(ratio => {
                  const val = chartMax * ratio;
                  return (
                    <div key={ratio} className="relative w-full flex items-center">
                      <span className="absolute -left-12 sm:-left-16 text-[10px] font-bold text-[#8b95a1] w-10 sm:w-14 text-right">
                        {formatKrwShort(val)}
                      </span>
                      <div className="w-full border-b border-dashed border-[#e5e8eb] dark:border-slate-800" />
                    </div>
                  );
                })}
              </div>

              {/* 스택형 바 차트 영역 */}
              <div className="relative flex h-80 items-end gap-2 sm:gap-3 pl-14 sm:pl-18 pr-2 pt-14 z-10">
                {matrixData.map((row, rIdx) => {
                  const heightPercent = Math.min(100, (row.total / chartMax) * 100);
                  const isTall = heightPercent > 55;
                  const isNearRight = rIdx >= matrixData.length - 2;
                  const isNearLeft = rIdx <= 1;

                  return (
                    <div key={row.month} className="flex-1 flex flex-col justify-end items-center group relative min-w-[54px] h-full pb-8">
                      {/* 막대 스택 */}
                      <div className="w-full max-w-[40px] flex flex-col-reverse mx-auto justify-end rounded-t-md overflow-hidden bg-slate-100 dark:bg-slate-800 shadow-sm" style={{ height: `${heightPercent}%` }}>
                        {topColumns.map((col, idx) => {
                          const itemVal = row.breakdown[col]?.amount || 0;
                          if (itemVal <= 0 || row.total <= 0) return null;
                          const heightPct = (itemVal / row.total) * 100;
                          return (
                            <div
                              key={col}
                              style={{ 
                                height: `${heightPct}%`,
                                backgroundColor: getColor(col, idx)
                              }}
                              className="w-full transition-all duration-300 relative"
                              title={`${col}: ${formatKrw(itemVal)}`}
                            />
                          );
                        })}
                      </div>

                      {/* 호버 시 툴팁 */}
                      <div 
                        className={`absolute opacity-0 group-hover:opacity-100 transition-all duration-200 bg-slate-900/95 backdrop-blur-md text-white text-[11px] font-bold p-3 rounded-xl shadow-2xl flex flex-col gap-1 pointer-events-none whitespace-nowrap z-50 scale-95 group-hover:scale-100 border border-slate-700 min-w-[170px] ${
                          isTall ? 'top-16' : 'top-2'
                        } ${
                          isNearRight ? 'right-0 origin-top-right' : isNearLeft ? 'left-0 origin-top-left' : 'left-1/2 -translate-x-1/2 origin-bottom'
                        }`}
                      >
                        <span className="text-[#8b95a1] text-[10px] font-mono">{row.month} 월 총합: {formatKrw(row.total)}</span>
                        <div className="space-y-1 mt-1 border-t border-slate-700 pt-1 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                          {topColumns.map((col) => {
                            const v = row.breakdown[col]?.amount || 0;
                            if (v <= 0) return null;
                            return (
                              <div key={col} className="flex justify-between items-center text-[10px] gap-3">
                                <span className={`font-medium ${col === '쿠팡' ? 'text-red-400 font-bold' : 'text-slate-300'}`}>{col}</span>
                                <span className="font-mono text-white font-bold">{formatKrw(v)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* 하단 월 라벨 (X월) */}
                      <div className="absolute bottom-0 flex flex-col items-center pointer-events-none">
                        <span className="text-[11px] font-extrabold text-[#191f28] dark:text-gray-200">
                          {row.monthNum}월
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-20 flex flex-col items-center justify-center text-[#8b95a1] gap-3">
            <BarChart3 size={40} className="text-[#e5e8eb]" />
            <p className="font-bold text-xs">{selectedYear}년에 등록된 매출 데이터가 없습니다.</p>
          </div>
        )}
      </div>

      {/* ── 5. 교차 매트릭스 데이터 테이블 (월 x 플랫폼/카테고리) ── */}
      <ResponsiveTable minWidth="900px" className="w-full text-xs text-left">
          <thead className="bg-[#f2f4f6] dark:bg-slate-800/60 text-[#8b95a1] font-black uppercase tracking-wider border-b border-[#e5e8eb] dark:border-slate-800">
            <tr>
              <th className="p-3.5 sm:p-4 whitespace-nowrap">해당 월</th>
              <th className="p-3.5 sm:p-4 text-right whitespace-nowrap bg-[#e8f3ff] dark:bg-[#3182f6]/10 text-[#3182f6] font-black">
                월 총매출액
              </th>
              {topColumns.map((col, idx) => (
                <th key={col} className="p-3.5 sm:p-4 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: getColor(col, idx) }} />
                    <span>{col}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2f4f6] dark:divide-slate-800 text-[#191f28] dark:text-gray-200 font-bold">
            {[...matrixData].reverse().map(row => (
              <tr key={row.month} className="hover:bg-[#f9fafb] dark:hover:bg-slate-800/40 transition-colors">
                <td className="p-3.5 sm:p-4 font-mono font-black text-[#3182f6] whitespace-nowrap">{row.month}</td>
                <td className="p-3.5 sm:p-4 text-right font-mono font-black text-[#3182f6] bg-[#f8fbff] dark:bg-[#3182f6]/5 whitespace-nowrap">
                  {formatKrw(row.total)}
                </td>
                {topColumns.map(col => {
                  const val = row.breakdown[col]?.amount || 0;
                  const pct = row.total > 0 ? ((val / row.total) * 100).toFixed(1) : '0.0';
                  return (
                    <td key={col} className="p-3.5 sm:p-4 text-right font-mono whitespace-nowrap">
                      {val > 0 ? (
                        <div>
                          <span className="font-bold text-[#191f28] dark:text-gray-200">{formatKrw(val)}</span>
                          <span className="text-[10px] text-[#8b95a1] ml-1">({pct}%)</span>
                        </div>
                      ) : (
                        <span className="text-[#8b95a1]/40 font-normal">-</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {/* 하단 총 합계 행 */}
          <tfoot className="bg-[#f9fafb] dark:bg-slate-800/70 border-t-2 border-[#e5e8eb] dark:border-slate-700 font-black">
            <tr>
              <td className="p-4 text-slate-800 dark:text-white">{selectedYear}년 합계</td>
              <td className="p-4 text-right text-[#3182f6] font-mono bg-[#e8f3ff] dark:bg-[#3182f6]/10">
                {formatKrw(columnTotals.grandTotal)}
              </td>
              {topColumns.map(col => {
                const totalVal = columnTotals.totals[col] || 0;
                const grand = columnTotals.grandTotal;
                const pct = grand > 0 ? ((totalVal / grand) * 100).toFixed(1) : '0.0';
                return (
                  <td key={col} className="p-4 text-right font-mono text-[#191f28] dark:text-gray-200">
                    <div>
                      <span>{formatKrw(totalVal)}</span>
                      <span className="text-[10px] text-[#3182f6] ml-1">({pct}%)</span>
                    </div>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </ResponsiveTable>

    </div>
  );
}
