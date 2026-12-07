import React, { useState, useMemo, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import { Calendar, Download, TrendingUp, DollarSign, PackageMinus, BarChart3, Layers, ShoppingBag, Truck, Filter, RotateCcw, Store } from 'lucide-react';
import * as XLSX from 'xlsx';
import { getSavedOpenMarketData } from '../utils/openMarketParser';
import { getSavedCoupang2pData } from '../utils/coupang2pParser';

export default function MonthlyReport({ processedOrders = [] }) {
  // 데이터 소스 선택 모드: 'ALL' (통합 전체), 'FULFILLMENT' (2P 네이버), 'COUPANG_2P' (2P 쿠팡), 'OPENMARKET' (오픈마켓)
  const [dataSourceMode, setDataSourceMode] = useState('ALL');

  // 조회 기간 상태 (스크린샷 표준 규격 폼)
  const [activePreset, setActivePreset] = useState('this_year');
  const [dateRange, setDateRange] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const fmt = (d) => d.toISOString().split('T')[0];
    return { from: `${y}-01-01`, to: fmt(now) };
  });
  const [tempDateRange, setTempDateRange] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const fmt = (d) => d.toISOString().split('T')[0];
    return { from: `${y}-01-01`, to: fmt(now) };
  });

  const applyPreset = (key) => {
    setActivePreset(key);
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const fmt = (d) => d.toISOString().split('T')[0];
    const pad = (n) => String(n).padStart(2, '0');
    const presets = {
      this_month: { from: `${y}-${pad(m+1)}-01`, to: fmt(now) },
      last_month: { from: fmt(new Date(y, m-1, 1)), to: fmt(new Date(y, m, 0)) },
      '3months':  { from: fmt(new Date(y, m-2, 1)), to: fmt(now) },
      this_year:  { from: `${y}-01-01`, to: fmt(now) },
      all:        { from: '', to: '' },
    };
    const target = presets[key];
    setDateRange(target);
    setTempDateRange(target);
  };

  const handleCustomDateSearch = () => {
    setActivePreset('custom');
    setDateRange({ ...tempDateRange });
  };

  // 실제 오픈마켓 수집 데이터 로드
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

  // 실제 쿠팡 2P 수집 데이터 로드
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

  const activeOpenMarketData = openMarketRecords;

  // 전체 월별 통합 및 개별 집계 로직
  const allMonthlyData = useMemo(() => {
    const map = {};

    const getOrCreateMonth = (monthStr) => {
      if (!map[monthStr]) {
        map[monthStr] = {
          month: monthStr,
          year: monthStr.split('-')[0],
          fulfillmentRevenue: 0,
          coupangRevenue: 0,
          openMarketRevenue: 0,
          totalRevenue: 0,
          fulfillmentCost: 0,
          coupangFee: 0,
          coupangSettlement: 0,
          margin: 0,
          fulfillmentQty: 0,
          coupangQty: 0,
          openMarketQty: 0,
          returnQty: 0,
          dailyBreakdown: {} // { [dayInt]: { fulfillmentRevenue, coupangRevenue, openMarketRevenue } }
        };
      }
      return map[monthStr];
    };

    const addDailyRecord = (item, dateStr, rev, type) => {
      if (!dateStr) return;
      let dayInt = 0;
      const cleanDate = String(dateStr).trim().replace(/\./g, '-');
      const parts = cleanDate.split('-');
      if (parts.length >= 3) {
        dayInt = parseInt(parts[2].substring(0, 2), 10);
      } else if (cleanDate.length === 8 && !cleanDate.includes('-')) {
        dayInt = parseInt(cleanDate.substring(6, 8), 10);
      }
      if (dayInt >= 1 && dayInt <= 31) {
        if (!item.dailyBreakdown[dayInt]) {
          item.dailyBreakdown[dayInt] = { fulfillmentRevenue: 0, coupangRevenue: 0, openMarketRevenue: 0 };
        }
        if (type === 'fulfillment') item.dailyBreakdown[dayInt].fulfillmentRevenue += rev;
        if (type === 'coupang') item.dailyBreakdown[dayInt].coupangRevenue += rev;
        if (type === 'openmarket') item.dailyBreakdown[dayInt].openMarketRevenue += rev;
      }
    };

    // 1. 2P 네이버 풀필먼트 데이터 집계
    processedOrders.forEach(o => {
      if (!o.date) return;
      const monthStr = o.date.substring(0, 7); // 'YYYY-MM'
      const item = getOrCreateMonth(monthStr);

      const rev = Number(o.revenue || 0);
      item.fulfillmentRevenue += rev;
      item.fulfillmentCost += Number(o.fulfillmentCost || 0);
      item.margin += Number(o.margin || 0);
      addDailyRecord(item, o.date, rev, 'fulfillment');

      if (o.type === '판매') item.fulfillmentQty += Number(o.quantity || 0);
      if (o.type === '반품') item.returnQty += Number(o.quantity || 0);
    });

    // 2. 2P 쿠팡 풀필먼트 데이터 집계
    (coupang2pRecords || []).forEach(r => {
      const monthStr = r.month || (r.orderDate ? r.orderDate.substring(0, 7) : '');
      if (!monthStr) return;
      const item = getOrCreateMonth(monthStr);

      const rev = Number(r.revenue || 0);
      const fee = Number(r.totalFee || 0);
      const set = Number(r.settlementAmount || 0);
      const qty = Number(r.quantity || 1);

      item.coupangRevenue += rev;
      item.coupangFee += fee;
      item.coupangSettlement += set;
      item.coupangQty += qty;
      addDailyRecord(item, r.orderDate, rev, 'coupang');
    });

    // 3. 오픈마켓 데이터 집계
    activeOpenMarketData.forEach(r => {
      const monthStr = r.month || (r.orderDate ? r.orderDate.substring(0, 7) : '2026-01');
      const item = getOrCreateMonth(monthStr);

      const amt = Number(r.amount || 0);
      item.openMarketRevenue += amt;
      item.openMarketQty += Number(r.quantity || 1);
      addDailyRecord(item, r.orderDate, amt, 'openmarket');
    });

    // 4. 총 매출액 계산 (선택한 모드에 따라 산출)
    Object.keys(map).forEach(mStr => {
      const item = map[mStr];
      if (dataSourceMode === 'FULFILLMENT') {
        item.totalRevenue = item.fulfillmentRevenue;
      } else if (dataSourceMode === 'COUPANG_2P') {
        item.totalRevenue = item.coupangRevenue;
      } else if (dataSourceMode === 'OPENMARKET') {
        item.totalRevenue = item.openMarketRevenue;
      } else {
        item.totalRevenue = item.fulfillmentRevenue + item.coupangRevenue + item.openMarketRevenue;
      }
    });

    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [processedOrders, activeOpenMarketData, coupang2pRecords, dataSourceMode]);

  // 사용 가능한 연도 목록 추출
  const availableYears = useMemo(() => {
    const years = new Set(allMonthlyData.map(d => d.year));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [allMonthlyData]);

  // 선택된 dateRange 범위(from ~ to) 기준 필터링
  const monthlyData = useMemo(() => {
    return allMonthlyData.filter(d => {
      if (!dateRange.from && !dateRange.to) return true;
      const dMonth = d.month; // 'YYYY-MM'
      const fromMonth = dateRange.from ? dateRange.from.slice(0, 7) : '';
      const toMonth = dateRange.to ? dateRange.to.slice(0, 7) : '';
      if (fromMonth && dMonth < fromMonth) return false;
      if (toMonth && dMonth > toMonth) return false;
      return true;
    });
  }, [allMonthlyData, dateRange]);

  const latestMonth = monthlyData.length > 0 ? monthlyData[monthlyData.length - 1] : null;
  const prevMonth = monthlyData.length > 1 ? monthlyData[monthlyData.length - 2] : null;

  const getGrowth = (current, prev) => {
    if (!prev || prev === 0) return { val: 0, format: '-', isUp: true };
    const diff = current - prev;
    const rate = (diff / Math.abs(prev)) * 100;
    return {
      val: rate,
      format: `${rate > 0 ? '▲' : '▼'} ${Math.abs(rate).toFixed(1)}%`,
      isUp: rate > 0
    };
  };

  // ── ★ [MTD] 전월 동기간 대비 정밀 증감율 산출 엔진 ──
  const { currentRevGrowth, growthComparisonLabel } = useMemo(() => {
    if (!latestMonth) return { currentRevGrowth: { val: 0, format: '-', isUp: true }, growthComparisonLabel: '전월 대비' };
    if (!prevMonth) return { currentRevGrowth: { val: 0, format: '-', isUp: true }, growthComparisonLabel: '전월 데이터 없음' };

    // 최신 월에 기록된 일자(Day) 중 가장 최근 일자 산출
    const recordedDays = Object.keys(latestMonth.dailyBreakdown || {}).map(Number).sort((a, b) => a - b);
    const maxDay = recordedDays.length > 0 ? recordedDays[recordedDays.length - 1] : 31;

    // 현재 현실 세계의 '이번 달'인지 또는 아직 월말(28일 미만) 진행 중인 달인지 판별
    const now = new Date();
    const currentRealMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const isProgressiveMonth = latestMonth.month === currentRealMonth || maxDay < 28;

    let prevCompareRevenue = prevMonth.totalRevenue || 0;
    let label = '전월 대비';

    // 진행 중인 월이면 전월도 1일부터 maxDay일까지의 동기간 매출만 정확하게 합산!
    if (isProgressiveMonth && prevMonth.dailyBreakdown && maxDay < 31) {
      let mtdSum = 0;
      for (let d = 1; d <= maxDay; d++) {
        const dData = prevMonth.dailyBreakdown[d];
        if (dData) {
          if (dataSourceMode === 'FULFILLMENT') mtdSum += (dData.fulfillmentRevenue || 0);
          else if (dataSourceMode === 'COUPANG_2P') mtdSum += (dData.coupangRevenue || 0);
          else if (dataSourceMode === 'OPENMARKET') mtdSum += (dData.openMarketRevenue || 0);
          else mtdSum += (dData.fulfillmentRevenue || 0) + (dData.coupangRevenue || 0) + (dData.openMarketRevenue || 0);
        }
      }
      prevCompareRevenue = mtdSum;
      label = `전월 동기간(1~${maxDay}일) 대비`;
    }

    return {
      currentRevGrowth: getGrowth(latestMonth.totalRevenue || 0, prevCompareRevenue),
      growthComparisonLabel: label
    };
  }, [latestMonth, prevMonth, dataSourceMode]);

  const handleDownload = () => {
    if (monthlyData.length === 0) {
      alert("다운로드할 월별 데이터가 없습니다.");
      return;
    }

    const excelData = [...monthlyData].reverse().map(d => ({
      '해당 월': d.month,
      '총 집계 매출액': d.totalRevenue,
      '2P 네이버 매출': d.fulfillmentRevenue,
      '2P 쿠팡 매출': d.coupangRevenue,
      '오픈마켓 매출': d.openMarketRevenue,
      '물류비/수수료(네이버)': d.fulfillmentCost,
      '판매수수료(쿠팡)': d.coupangFee,
      '정산액(쿠팡)': d.coupangSettlement,
      '네이버 순이익': d.margin,
      '네이버 출고수량': d.fulfillmentQty,
      '쿠팡 판매수량': d.coupangQty,
      '오픈마켓 판매수량': d.openMarketQty,
      '반품 접수 수량': d.returnQty
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '월별실적');
    const periodTag = dateRange.from ? `${dateRange.from}_${dateRange.to}` : 'ALL';
    XLSX.writeFile(workbook, `Monthly_Report_${periodTag}_${dataSourceMode}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // 차트 최대값 (천장에 닿지 않도록 1.25배 헤드룸 부여)
  const rawMax = Math.max(1, ...monthlyData.map(d => Math.max(d.fulfillmentRevenue, d.openMarketRevenue, d.totalRevenue)));
  const maxRevenue = Math.ceil((rawMax * 1.25) / 1000000) * 1000000 || 10000000;

  const formatKrw = (val) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(val || 0);
  const formatKrwShort = (val) => {
    if (val >= 100000000) return `${(val / 100000000).toFixed(1)}억`;
    if (val >= 10000) return `${Math.round(val / 10000).toLocaleString()}만`;
    return val.toLocaleString();
  };

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Calendar size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                MONTHLY TIMELINE REPORT
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {monthlyData.length}개 월 표시 중 (전체 {allMonthlyData.length}개 월)
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              월별 시계열 성과 및 실적 분석 리포트
            </h1>
          </div>
        </div>

        <button 
          onClick={handleDownload} 
          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all"
        >
          <Download size={14} />
          <span>엑셀 추출</span>
        </button>
      </div>

      {/* ── 2. [사용자 요청 폼] TDS 표준 조회 기간 바 (스크린샷 100% 일치) ── */}
      <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl px-4 py-2.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#191f28] dark:text-gray-200 mr-2">
            <Calendar size={15} className="text-[#3182f6]" />
            <span>조회 기간</span>
          </div>
          {[
            { label: '이번달', key: 'this_month' },
            { label: '지난달', key: 'last_month' },
            { label: '최근 3개월', key: '3months' },
            { label: '올해', key: 'this_year' },
            { label: '전체', key: 'all' },
          ].map(({ label, key }) => {
            const isActive = activePreset === key;
            return (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#3182f6] text-white shadow-sm font-bold'
                    : 'bg-[#f2f4f6] dark:bg-slate-800 text-[#4e5968] dark:text-gray-300 hover:bg-[#e5e8eb] dark:hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 ml-auto w-full md:w-auto justify-end">
          <input
            type="date"
            value={tempDateRange.from}
            onChange={e => setTempDateRange(r => ({ ...r, from: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleCustomDateSearch()}
            className="px-3 py-1.5 text-xs font-semibold text-[#191f28] dark:text-gray-200 bg-[#f2f4f6] dark:bg-slate-800 border border-transparent focus:border-[#3182f6] rounded-xl outline-none transition-all cursor-pointer"
          />
          <span className="text-[#8b95a1] font-semibold">~</span>
          <input
            type="date"
            value={tempDateRange.to}
            onChange={e => setTempDateRange(r => ({ ...r, to: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleCustomDateSearch()}
            className="px-3 py-1.5 text-xs font-semibold text-[#191f28] dark:text-gray-200 bg-[#f2f4f6] dark:bg-slate-800 border border-transparent focus:border-[#3182f6] rounded-xl outline-none transition-all cursor-pointer"
          />
          <button
            type="button"
            onClick={handleCustomDateSearch}
            className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#3182f6] hover:bg-[#2272eb] active:scale-95 text-white shadow-sm transition-all flex items-center gap-1.5 shrink-0"
            title="해당 기간 데이터 조회하기"
          >
            <span>조회</span>
          </button>
        </div>
      </div>

      {/* ── 2.5. 데이터 구분 서브 스위처 ── */}
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-bold text-[#8b95a1]">
          {monthlyData.length > 0 ? `${monthlyData[0].month} ~ ${monthlyData[monthlyData.length - 1].month} 분석 중` : '선택된 데이터 없음'}
        </span>
        <div className="flex items-center bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
          <button
            onClick={() => setDataSourceMode('ALL')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              dataSourceMode === 'ALL'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <Layers size={13} />
            <span>통합 전체</span>
          </button>

          <button
            onClick={() => setDataSourceMode('FULFILLMENT')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              dataSourceMode === 'FULFILLMENT'
                ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <Truck size={13} />
            <span>2P 네이버</span>
          </button>

          <button
            onClick={() => setDataSourceMode('COUPANG_2P')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              dataSourceMode === 'COUPANG_2P'
                ? 'bg-white dark:bg-slate-700 text-orange-600 shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <ShoppingBag size={13} />
            <span>2P 쿠팡</span>
          </button>

          <button
            onClick={() => setDataSourceMode('OPENMARKET')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              dataSourceMode === 'OPENMARKET'
                ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow-sm font-black'
                : 'text-[#8b95a1] hover:text-[#191f28]'
            }`}
          >
            <Store size={13} />
            <span>오픈마켓</span>
          </button>
        </div>
      </div>

      {/* KPI 카드리스트 */}
      {latestMonth && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* 총 매출액 KPI */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">
                최신 월 ({latestMonth.month}) {dataSourceMode === 'FULFILLMENT' ? '2P 네이버' : dataSourceMode === 'COUPANG_2P' ? '2P 쿠팡' : dataSourceMode === 'OPENMARKET' ? '오픈마켓' : '통합'} 매출
              </span>
              <span className="w-2 h-2 rounded-full bg-[#3182f6]" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-[#191f28] dark:text-white">
                {formatKrw(latestMonth.totalRevenue)}
              </span>
            </div>
            <div className="mt-1">
              <span className={`text-[11px] font-bold ${currentRevGrowth.isUp ? 'text-emerald-600' : 'text-red-500'}`}>
                {growthComparisonLabel} {currentRevGrowth.format}
              </span>
            </div>
          </div>

          {/* 2P 네이버 매출 */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">2P 네이버 매출액</span>
              <Truck size={14} className="text-[#3182f6]" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-[#191f28] dark:text-white">
                {formatKrw(latestMonth.fulfillmentRevenue)}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#3182f6] font-bold">
              출고 {latestMonth.fulfillmentQty.toLocaleString()}건
            </div>
          </div>

          {/* 2P 쿠팡 매출 */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">2P 쿠팡 매출액</span>
              <ShoppingBag size={14} className="text-orange-500" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-orange-600">
                {formatKrw(latestMonth.coupangRevenue || 0)}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-orange-600 font-bold">
              판매 {(latestMonth.coupangQty || 0).toLocaleString()}건
            </div>
          </div>

          {/* 오픈마켓 수집 매출 */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">오픈마켓 수집 매출</span>
              <Store size={14} className="text-emerald-500" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-emerald-600">
                {formatKrw(latestMonth.openMarketRevenue)}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-emerald-600 font-bold">
              판매 {latestMonth.openMarketQty.toLocaleString()}건
            </div>
          </div>

          {/* 반품 접수 수량 */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b95a1]">반품 접수 수량</span>
              <PackageMinus size={14} className="text-red-500" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-red-500">
                {latestMonth.returnQty.toLocaleString()}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#8b95a1] font-bold">
              전월: {prevMonth ? prevMonth.returnQty.toLocaleString() : '-'}건
            </div>
          </div>
        </div>
      )}

      {/* ── 3. [TDS 차트] 잘림 방지 헤드룸 및 Y축 눈금이 완비된 프리미엄 바 차트 ── */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl shadow-sm border border-[#e5e8eb] dark:border-slate-800 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-[#f2f4f6] dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#191f28] dark:text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 size={16} className="text-[#3182f6]"/>
              <span>월별 매출 추이 비교 차트 ({dateRange.from ? `${dateRange.from} ~ ${dateRange.to}` : '전체 기간'} · {dataSourceMode === 'FULFILLMENT' ? '풀필먼트' : dataSourceMode === 'OPENMARKET' ? '오픈마켓' : '통합'})</span>
            </h3>
            <span className="text-[10px] text-[#8b95a1] font-semibold sm:hidden">
              ← 좌우 스크롤
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
            {(dataSourceMode === 'ALL' || dataSourceMode === 'FULFILLMENT') && (
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded bg-[#3182f6]"></div>
                <span className="text-[11px] font-bold text-[#8b95a1]">2P 네이버 매출</span>
              </div>
            )}
            {(dataSourceMode === 'ALL' || dataSourceMode === 'COUPANG_2P') && (
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded bg-orange-500"></div>
                <span className="text-[11px] font-bold text-[#8b95a1]">2P 쿠팡 매출</span>
              </div>
            )}
            {(dataSourceMode === 'ALL' || dataSourceMode === 'OPENMARKET') && (
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded bg-emerald-500"></div>
                <span className="text-[11px] font-bold text-[#8b95a1]">오픈마켓 매출</span>
              </div>
            )}
          </div>
        </div>
        
        {monthlyData.length > 0 ? (
          <div className="overflow-x-auto custom-scrollbar">
            <div 
              className="relative pt-12 pb-2" 
              style={{ minWidth: `${Math.max(520, monthlyData.length * 60 + 80)}px` }}
            >
              {/* Y축 눈금 및 수평 가이드선 (배경 그리드) */}
              <div className="absolute inset-x-0 top-12 bottom-10 flex flex-col justify-between pointer-events-none pl-12 sm:pl-16 z-0">
                {[1, 0.75, 0.5, 0.25, 0].map(ratio => {
                  const val = maxRevenue * ratio;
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

              {/* 막대 차트 영역 (스마트 툴팁) */}
              <div className="relative flex h-80 items-end gap-2 sm:gap-3 pl-14 sm:pl-18 pr-2 pt-14 z-10">
                {monthlyData.map((d, mIdx) => {
                  const hFul = Math.min(100, Math.max(0, (d.fulfillmentRevenue / maxRevenue) * 100));
                  const hCoup = Math.min(100, Math.max(0, ((d.coupangRevenue || 0) / maxRevenue) * 100));
                  const hOpn = Math.min(100, Math.max(0, (d.openMarketRevenue / maxRevenue) * 100));
                  const maxH = Math.max(hFul, hCoup, hOpn);
                  const isTall = maxH > 55;
                  const isNearRight = mIdx >= monthlyData.length - 2;
                  const isNearLeft = mIdx <= 1;
                  const [yr, mo] = (d.month || '').split('-');
                  
                  return (
                    <div key={d.month} className="flex-1 flex flex-col justify-end items-center group relative min-w-[54px] h-full pb-8">
                      {/* 막대 컨테이너 */}
                      <div className="w-full max-w-[54px] flex items-end gap-1 mx-auto h-full justify-center">
                        {/* 2P 네이버 매출 막대 */}
                        {(dataSourceMode === 'ALL' || dataSourceMode === 'FULFILLMENT') && (
                          <div 
                            style={{ height: `${hFul}%` }} 
                            className="flex-1 rounded-t-md bg-[#3182f6] group-hover:bg-[#2272eb] transition-all duration-300 relative cursor-pointer shadow-sm"
                            title={`2P 네이버: ${formatKrw(d.fulfillmentRevenue)}`}
                          />
                        )}
                        {/* 2P 쿠팡 매출 막대 */}
                        {(dataSourceMode === 'ALL' || dataSourceMode === 'COUPANG_2P') && (
                          <div 
                            style={{ height: `${hCoup}%` }} 
                            className="flex-1 rounded-t-md bg-orange-500 group-hover:bg-orange-400 transition-all duration-300 relative cursor-pointer shadow-sm"
                            title={`2P 쿠팡: ${formatKrw(d.coupangRevenue || 0)}`}
                          />
                        )}
                        {/* 오픈마켓 매출 막대 */}
                        {(dataSourceMode === 'ALL' || dataSourceMode === 'OPENMARKET') && (
                          <div 
                            style={{ height: `${hOpn}%` }} 
                            className="flex-1 rounded-t-md bg-emerald-500 group-hover:bg-emerald-400 transition-all duration-300 relative cursor-pointer shadow-sm"
                            title={`오픈마켓: ${formatKrw(d.openMarketRevenue)}`}
                          />
                        )}
                      </div>
                      
                      {/* 호버 시 툴팁 (잘림 없는 스마트 플립) */}
                      <div 
                        className={`absolute opacity-0 group-hover:opacity-100 transition-all duration-200 bg-slate-900/95 backdrop-blur-md text-white text-[11px] font-bold p-3 rounded-xl shadow-2xl flex flex-col gap-1 pointer-events-none whitespace-nowrap z-50 scale-95 group-hover:scale-100 border border-slate-700 min-w-[170px] ${
                          isTall ? 'top-16' : 'top-2'
                        } ${
                          isNearRight ? 'right-0 origin-top-right' : isNearLeft ? 'left-0 origin-top-left' : 'left-1/2 -translate-x-1/2 origin-bottom'
                        }`}
                      >
                        <span className="text-[#8b95a1] text-[10px] font-mono border-b border-slate-700 pb-1">{d.month} 성과 상세</span>
                        <div className="space-y-0.5 pt-0.5">
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-slate-300">2P 네이버</span>
                            <span className="font-mono text-[#3182f6] font-bold">{formatKrw(d.fulfillmentRevenue)}</span>
                          </div>
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-slate-300">2P 쿠팡</span>
                            <span className="font-mono text-orange-400 font-bold">{formatKrw(d.coupangRevenue || 0)}</span>
                          </div>
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-slate-300">오픈마켓</span>
                            <span className="font-mono text-emerald-400 font-bold">{formatKrw(d.openMarketRevenue)}</span>
                          </div>
                          <div className="flex justify-between items-center text-[10px] border-t border-slate-700 pt-1 mt-1 font-extrabold">
                            <span className="text-white">월 총합계</span>
                            <span className="font-mono text-white">{formatKrw(d.totalRevenue)}</span>
                          </div>
                        </div>
                      </div>

                      {/* 하단 월/연도 라벨 */}
                      <div className="absolute bottom-0 flex flex-col items-center pointer-events-none">
                        <span className="text-[11px] font-extrabold text-[#191f28] dark:text-gray-200">
                          {mo}월
                        </span>
                        {(!dateRange.from || (dateRange.from && dateRange.to && dateRange.from.slice(0,4) !== dateRange.to.slice(0,4))) && (
                          <span className="text-[9px] font-bold text-[#8b95a1]">
                            '{yr.slice(2)}
                          </span>
                        )}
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
             <p className="font-bold text-xs">선택한 기간에 해당하는 월별 데이터가 없습니다.</p>
          </div>
        )}
      </div>

      {/* ── 4. 독립 데이터 집계 상세 테이블 ── */}
      <ResponsiveTable minWidth="900px" className="w-full text-xs text-left">
          <thead className="bg-[#f2f4f6] dark:bg-slate-800/60 text-[#8b95a1] font-black uppercase tracking-wider border-b border-[#e5e8eb] dark:border-slate-800 whitespace-nowrap">
            <tr>
              <th className="p-3.5 sm:p-4 whitespace-nowrap">해당 월 (MONTH)</th>
              <th className="p-3.5 sm:p-4 text-right whitespace-nowrap">2P 네이버 매출</th>
              <th className="p-3.5 sm:p-4 text-right whitespace-nowrap">2P 쿠팡 매출</th>
              <th className="p-3.5 sm:p-4 text-right whitespace-nowrap">오픈마켓 매출</th>
              <th className="p-3.5 sm:p-4 text-right font-black text-[#191f28] dark:text-white bg-[#e8f3ff] dark:bg-[#3182f6]/10 whitespace-nowrap">선택 기준 총 매출액</th>
              <th className="p-3.5 sm:p-4 text-center whitespace-nowrap">네이버 출고 / 반품</th>
              <th className="p-3.5 sm:p-4 text-center whitespace-nowrap">쿠팡 판매 건수</th>
              <th className="p-3.5 sm:p-4 text-center whitespace-nowrap">오픈마켓 판매 건수</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2f4f6] dark:divide-slate-800 text-[#191f28] dark:text-gray-200 font-bold">
            {[...monthlyData].reverse().map(d => (
              <tr key={d.month} className="hover:bg-[#f9fafb] dark:hover:bg-slate-800/40 transition-colors">
                <td className="p-3.5 sm:p-4 font-mono font-black text-[#3182f6]">{d.month}</td>
                <td className="p-3.5 sm:p-4 text-right">{d.fulfillmentRevenue > 0 ? formatKrw(d.fulfillmentRevenue) : '₩0'}</td>
                <td className="p-3.5 sm:p-4 text-right text-orange-600 font-bold">{d.coupangRevenue > 0 ? formatKrw(d.coupangRevenue) : '₩0'}</td>
                <td className="p-3.5 sm:p-4 text-right">{d.openMarketRevenue > 0 ? formatKrw(d.openMarketRevenue) : '₩0'}</td>
                <td className="p-3.5 sm:p-4 text-right font-black text-[#3182f6] bg-[#f8fbff] dark:bg-[#3182f6]/5">{formatKrw(d.totalRevenue)}</td>
                <td className="p-3.5 sm:p-4 text-center text-[#8b95a1]">
                  <span className="text-[#191f28] dark:text-gray-200">{d.fulfillmentQty}건 출고</span> / <span className="text-red-500">{d.returnQty}건 반품</span>
                </td>
                <td className="p-3.5 sm:p-4 text-center text-orange-600 font-bold">
                  {(d.coupangQty || 0).toLocaleString()}건 판매
                </td>
                <td className="p-3.5 sm:p-4 text-center text-emerald-600 font-bold">
                  {d.openMarketQty.toLocaleString()}건 판매
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
    </div>
  );
}
