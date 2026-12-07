import React, { useMemo, useState } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import { Package, TrendingUp, DollarSign, Clock, Layers, Star, AlertCircle, Info, Sparkles, ChevronRight } from 'lucide-react';

/**
 * 꺾은선 그래프 컴포넌트 (SVG 기반)
 */
function TrendLineChart({ data = [], granularity = 'day', setGranularity }) {
  if (data.length < 2) {
    return (
      <div className="bg-white rounded-2xl border border-white p-8 shadow-sm premium-shadow mt-6">
        <div className="flex items-center justify-between mb-8">
           <h3 className="text-lg font-black text-gray-800 flex items-center gap-2">
            <TrendingUp size={20} className="text-indigo-600" /> 매출 및 마진 트렌드
          </h3>
          <div className="flex bg-gray-50 p-1 rounded-xl">
            {['day', 'month', 'year'].map(g => (
              <button key={g} onClick={() => setGranularity(g)} className={`px-4 py-1.5 rounded-lg text-[10px] font-black transition-all ${granularity === g ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}>
                {g === 'day' ? '일' : g === 'month' ? '월' : '년'}
              </button>
            ))}
          </div>
        </div>
        <div className="h-48 flex flex-col items-center justify-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
          <TrendingUp size={32} className="text-gray-300 mb-2" />
          <p className="text-gray-400 font-bold text-sm">기록된 데이터가 부족합니다.</p>
        </div>
      </div>
    );
  }

  const width = 1000;
  const height = 340;
  const paddingX = 70;
  const paddingY = 60;
  const innerWidth = width - paddingX * 2;
  const innerHeight = height - paddingY * 2;

  const maxVal = Math.max(...data.map(d => Math.max(d.revenue, d.margin)), 100000);
  
  const getX = (idx) => paddingX + (idx / (data.length - 1)) * innerWidth;
  const getY = (val) => paddingY + innerHeight - (val / maxVal) * innerHeight;

  const revenuePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.revenue)}`).join(' ');
  const marginPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.margin)}`).join(' ');

  return (
    <div className="bg-white rounded-2xl border border-white p-8 shadow-sm premium-shadow mt-6">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h3 className="text-lg font-black text-gray-800 flex items-center gap-2">
            <TrendingUp size={20} className="text-indigo-600" /> 매출 및 마진 트렌드
          </h3>
          <p className="text-xs font-bold text-gray-400 mt-1">단위별 실적 추이 및 상시 수치 표기</p>
        </div>
        <div className="flex items-center gap-8">
          {/* 집계 단위 버튼 */}
          <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 shadow-inner">
            {[
              { label: '일 단위', key: 'day' },
              { label: '월 단위', key: 'month' },
              { label: '연 단위', key: 'year' },
            ].map((g) => (
              <button
                key={g.key}
                onClick={() => setGranularity(g.key)}
                className={`px-5 py-2 rounded-lg text-[11px] font-black transition-all ${
                  granularity === g.key 
                    ? 'bg-white text-indigo-600 shadow-sm' 
                    : 'text-gray-400 hover:text-gray-600'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-6 border-l pl-8 border-gray-100">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-indigo-500 shadow-md shadow-indigo-200"></div>
              <span className="text-[11px] font-black text-gray-400 uppercase tracking-wider">매출</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-md shadow-emerald-200"></div>
              <span className="text-[11px] font-black text-gray-400 uppercase tracking-wider">마진</span>
            </div>
          </div>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto no-scrollbar pt-4">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[900px] h-full">
          {/* 가이드 라인 */}
          {[0, 0.25, 0.5, 0.75, 1].map(r => (
            <line key={r} x1={paddingX} y1={paddingY + innerHeight * r} x2={width - paddingX} y2={paddingY + innerHeight * r} stroke="#f1f5f9" strokeWidth="2" strokeDasharray="4,4" />
          ))}

          {/* 매출액 그래프 */}
          <path d={revenuePath} fill="none" stroke="#6366f1" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="drop-shadow-lg" />
          {data.map((d, i) => (
            <g key={`rev-${i}`}>
              <circle cx={getX(i)} cy={getY(d.revenue)} r={6} fill="#6366f1" stroke="#fff" strokeWidth="3" />
              {/* 값 표기 */}
              <text x={getX(i)} y={getY(d.revenue) - 15} textAnchor="middle" fontSize="10" fontWeight="black" fill="#4338ca" className="pointer-events-none drop-shadow-sm select-none">
                {d.revenue > 1000000 ? `${(d.revenue / 1000000).toFixed(1)}M` : d.revenue.toLocaleString()}
              </text>
            </g>
          ))}

          {/* 마진액 그래프 */}
          <path d={marginPath} fill="none" stroke="#10b981" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="drop-shadow-lg" opacity="0.8" />
          {data.map((d, i) => (
            <g key={`mar-${i}`}>
              <circle cx={getX(i)} cy={getY(d.margin)} r={5} fill="#10b981" stroke="#fff" strokeWidth="2.5" />
              {/* 값 표기 */}
              <text x={getX(i)} y={getY(d.margin) + 22} textAnchor="middle" fontSize="9" fontWeight="black" fill="#047857" className="pointer-events-none drop-shadow-sm select-none">
                {d.margin.toLocaleString()}
              </text>
            </g>
          ))}

          {/* 날짜 레이블 (X축) */}
          {data.map((d, i) => {
            // 레이블 간 최소 간격 확보 (데이터가 적을수록 더 자주 표시, 많을수록 드물게)
            const step = Math.ceil(data.length / 8); 
            const isPeriodic = i % step === 0;
            const isLast = i === data.length - 1;
            // 마지막 레이블이 바로 전 주기 레이블과 너무 가까우면 (데이터 단계 기준 1개 차이 등) 하나만 표시
            const tooCloseToLast = isLast && (i - (Math.floor(i / step) * step) < step / 2);
            
            const show = isPeriodic || (isLast && !tooCloseToLast);
            
            if (show) {
              // 일 단위(YYYY-MM-DD)일 경우 MM-DD로 짧게 표시하여 겹침 방지
              const displayLabel = granularity === 'day' && d.label.length === 10 ? d.label.substring(5) : d.label;
              return (
                <text key={i} x={getX(i)} y={height - 10} textAnchor="middle" fontSize="11" fontWeight="black" fill="#94a3b8" className="select-none">
                  {displayLabel}
                </text>
              );
            }
            return null;
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * 상품별 포트폴리오 (수익성 및 효율성 분석) 화면
 */
export default function Portfolio({ 
  processedOrders = [], 
  hierarchicalInventory = [], 
  products = [], 
  categories = [],
  dateRange = { from: '', to: '' },
  inbounds = []
}) {
  const [forecastDays, setForecastDays] = useState(7);
  const [chartGranularity, setChartGranularity] = useState('day');
  const [expandedFeeProductId, setExpandedFeeProductId] = useState(null);

  // 1. dateRange 기반 필터링 (전역 필터 사용)
  const filteredOrders = useMemo(() => {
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

  // 3. 기말 재고 (Closing Stock) 역산 로직
  const adjustedStockMap = useMemo(() => {
    const { to } = dateRange;
    const today = new Date().toISOString().split('T')[0];
    const isPastPeriod = to && to < today;

    const map = {};
    products.forEach(p => {
      const inv = hierarchicalInventory.find(i => i.productId === p.id);
      let stock = inv?.totalStock || 0;

      if (isPastPeriod) {
        // 종료일 이후의 판매(Out)는 다시 더하고, 입고(In)는 뺍니다.
        const futureOrders = processedOrders.filter(o => o.productId === p.id && o.date > to);
        const futureInbounds = inbounds.filter(i => i.productId === p.id && i.date > to);

        const outQty = futureOrders.reduce((sum, o) => {
          if (o.type === '반품') return sum - (o.quantity || 0); // 반품은 종료일 이후에 들어왔으니 빼야 함
          return sum + (o.quantity || 0); // 판매는 종료일 이후에 나갔으니 다시 더해야 함
        }, 0);

        const inQty = futureInbounds.reduce((sum, i) => sum + (i.quantity || 0), 0);
        stock = stock + outQty - inQty;
      }
      map[p.id] = stock;
    });
    return map;
  }, [hierarchicalInventory, processedOrders, inbounds, dateRange, products]);

  const isHistoricalMode = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return dateRange.to && dateRange.to < today;
  }, [dateRange.to]);

  // 4. 집계된 트렌드 데이터 산출 (날짜 공백을 0으로 채워 규칙적인 타임라인 생성)
  const dailyData = useMemo(() => {
    const dataMap = {};
    filteredOrders.forEach(o => {
      let label = o.date || 'Unknown';
      if (chartGranularity === 'month') label = label.substring(0, 7); // YYYY-MM
      else if (chartGranularity === 'year') label = label.substring(0, 4); // YYYY

      if (!dataMap[label]) dataMap[label] = { revenue: 0, margin: 0, label };
      dataMap[label].revenue += o.revenue || 0;
      dataMap[label].margin += o.margin || 0;
    });

    const sortedKeys = Object.keys(dataMap).sort();
    if (sortedKeys.length === 0) return [];

    // 필터링된 범위 또는 실제 데이터 범위를 기준으로 시작/종료일 설정
    const startStr = dateRange.from || sortedKeys[0];
    const endStr = dateRange.to || sortedKeys[sortedKeys.length - 1];
    const result = [];

    if (chartGranularity === 'day') {
      let curr = new Date(startStr);
      const end = new Date(endStr);
      // 무한 루프 방지 (최대 2년치 데이터로 제한)
      let safetyCounter = 0;
      while (curr <= end && safetyCounter < 730) {
        const label = curr.toISOString().split('T')[0];
        result.push(dataMap[label] || { revenue: 0, margin: 0, label });
        curr.setDate(curr.getDate() + 1);
        safetyCounter++;
      }
    } else if (chartGranularity === 'month') {
      let [y, m] = startStr.split('-').map(Number);
      const [endY, endM] = endStr.split('-').map(Number);
      let safetyCounter = 0;
      while ((y < endY || (y === endY && m <= endM)) && safetyCounter < 60) {
        const label = `${y}-${String(m).padStart(2, '0')}`;
        result.push(dataMap[label] || { revenue: 0, margin: 0, label });
        m++;
        if (m > 12) { m = 1; y++; }
        safetyCounter++;
      }
    } else {
      // Year or other
      return Object.entries(dataMap)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([key, vals]) => ({ ...vals }));
    }

    return result;
  }, [filteredOrders, chartGranularity, dateRange]);

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Package size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                2P NAVER FORECAST INTELLIGENCE
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {products.length}개 상품 포캐스트
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              2P 네이버 포캐스트 (수요 예측 및 발주 권고 리포트)
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-slate-800 text-indigo-300 text-[11px] font-bold px-3 py-1.5 rounded-xl border border-slate-700">
            예상 수요 분석 기간: {forecastDays}일 기준
          </div>
        </div>
      </div>

      {/* ── 트렌드 시각화 차트 ── */}
      <TrendLineChart data={dailyData} granularity={chartGranularity} setGranularity={setChartGranularity} />

      {/* ── 상품 데이터 테이블 ── */}
      <div className="bg-white rounded-2xl border border-white shadow-xl premium-shadow overflow-hidden">
        <div className="p-8 border-b border-gray-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 bg-gray-50/30">
          <h3 className="font-black text-gray-800 flex items-center gap-3 text-xl tracking-tight">
             <Layers size={22} className="text-gray-400"/> 분석 리포트
          </h3>
          
          {/* 예측 기간 셀렉터 */}
          <div className="flex items-center gap-3 bg-white p-1.5 rounded-2xl border border-gray-100 shadow-sm">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-3 pr-2">Forecast Period:</span>
            {[7, 15, 30].map(days => (
              <button
                key={days}
                onClick={() => setForecastDays(days)}
                className={`px-4 py-2 rounded-xl text-[11px] font-black transition-all ${
                  forecastDays === days ? 'bg-indigo-600 text-white shadow-md' : 'text-gray-400 hover:bg-gray-50'
                }`}
              >
                {days}일
              </button>
            ))}
          </div>
        </div>

        <ResponsiveTable className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-50 bg-gray-50/20">
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest pl-10">상품 정보</th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">판매량</th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">
                  {isHistoricalMode ? '기말 재고' : '재고 현황'}
                </th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">회전율</th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">총 마진</th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">이익률</th>
                <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest pr-10">AI 예측 및 권고</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {products.map(product => {
                const productOrders = filteredOrders.filter(o => o.productId === product.id);
                const totalRevenue = productOrders.reduce((sum, o) => sum + (o.revenue || 0), 0);
                const totalMargin = productOrders.reduce((sum, o) => sum + (o.margin || 0), 0);
                const totalQty = productOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);
                const marginRate = totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : 0;
                
                const invInfo = hierarchicalInventory.find(i => i.productId === product.id);
                const currentStock = adjustedStockMap[product.id] || 0;
                const stockValue = currentStock * (product.costPrice || 0);
                const avgLeadTime = currentStock > 0 ? (Object.values(invInfo?.vendorDetails || {}).reduce((acc, v) => acc + (v.batches?.reduce((s, b) => s + (b.storedDays * b.remainingQty), 0) || 0), 0) / currentStock).toFixed(0) : 0;

                // -- AI 수요 예측 (Forecast) 로직 --
                const outboundOrders = productOrders.filter(o => o.type !== '반품' && !o.type?.includes('입고'));
                const outboundQty = outboundOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);
                
                let actualAnalysisDays = 30;
                if (dateRange.from && dateRange.to) {
                  const ms = new Date(dateRange.to).getTime() - new Date(dateRange.from).getTime();
                  actualAnalysisDays = Math.max(1, ms / (1000 * 60 * 60 * 24));
                } else if (outboundOrders.length > 1) {
                  const dates = outboundOrders.map(o => new Date(o.date).getTime());
                  actualAnalysisDays = Math.max(1, (Math.max(...dates) - Math.min(...dates)) / (1000 * 60 * 60 * 24));
                }
                const dailySales = outboundQty / actualAnalysisDays;
                const expectedDemand = Math.ceil(dailySales * forecastDays);
                const showRestock = !isHistoricalMode || dateRange.to >= new Date().toISOString().split('T')[0];
                const requiredRestock = showRestock ? Math.max(0, expectedDemand - currentStock) : 0;

                const isSlowMoving = Number(avgLeadTime) > 30;

                return (
                  <React.Fragment key={product.id}>
                    <tr className={`hover:bg-gray-50/50 transition-colors group ${expandedFeeProductId === product.id ? 'bg-indigo-50/30' : ''}`}>
                      <td className="p-6 pl-10 min-w-[280px]">
                        <div className="flex items-center gap-3 mb-1">
                          <p className="text-sm font-black text-gray-800 line-clamp-1" title={product.name}>{product.name}</p>
                          {isSlowMoving && (
                            <div className="flex items-center gap-1 bg-rose-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-sm">
                              <AlertCircle size={10} /> SLOW
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-100">SKU: {product.id}</span>
                        </div>
                      </td>
                      <td className="p-6 text-center">
                        <p className="text-sm font-black text-gray-700">{totalQty}<span className="text-[11px] font-bold text-gray-400 ml-1">개</span></p>
                      </td>
                      <td className="p-6 text-center">
                        <p className={`text-sm font-black ${isHistoricalMode ? 'text-indigo-600' : 'text-gray-700'}`}>
                          {currentStock.toLocaleString()}<span className="text-[11px] font-bold text-gray-400 ml-1">개</span>
                        </p>
                        <p className="text-[10px] font-bold text-gray-400">{(stockValue / 10000).toFixed(0)}만원</p>
                      </td>
                      <td className="p-6 text-center">
                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black ${isSlowMoving ? 'bg-rose-100 text-rose-600 border border-rose-200 shadow-sm' : 'bg-orange-50 text-orange-600'}`}>
                          <Clock size={12}/> {avgLeadTime}일
                        </div>
                      </td>
                      <td className="p-6 text-right">
                        <div 
                          onClick={() => setExpandedFeeProductId(expandedFeeProductId === product.id ? null : product.id)}
                          className="cursor-pointer group/fee relative inline-block text-right w-full"
                        >
                          <p className={`text-sm font-black transition-transform group-hover/fee:-translate-y-0.5 ${totalMargin >= 0 ? 'text-indigo-600' : 'text-rose-500'}`}>
                            {totalMargin >= 0 ? '+' : ''}{totalMargin.toLocaleString()}원
                          </p>
                          <p className={`text-[10px] font-bold flex items-center justify-end gap-1 transition-colors ${expandedFeeProductId === product.id ? 'text-indigo-600' : 'text-gray-400 group-hover/fee:text-indigo-400'}`}>
                            수수료 상세 {expandedFeeProductId === product.id ? '닫기' : '보기'} 
                            <ChevronRight size={12} className={`transition-transform duration-300 ${expandedFeeProductId === product.id ? 'rotate-90 text-indigo-600' : ''}`} />
                          </p>
                        </div>
                      </td>
                      <td className="p-6 text-right">
                        <div className={`inline-block px-3 py-1 rounded-xl text-xs font-black ${marginRate > 15 ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-50 text-gray-600'}`}>
                          {marginRate.toFixed(1)}%
                        </div>
                      </td>
                      <td className="p-6 pr-10">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1">Forecast ({forecastDays}d)</p>
                            <p className="text-[12px] font-bold text-gray-600 truncate">
                              예상 수요: <span className="font-black text-gray-800">{expectedDemand}개</span>
                            </p>
                          </div>
                          <div className={`px-4 py-2.5 rounded-2xl border text-center shrink-0 min-w-[120px] transition-all ${
                            requiredRestock > 0 ? 'bg-orange-50 border-orange-100 text-orange-600' : 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-200/50'
                          }`}>
                            {requiredRestock > 0 ? (
                              <p className="text-[11px] font-black tracking-tight">발주 권고 <span className="text-sm ml-0.5">{requiredRestock}</span>개</p>
                            ) : (
                              <p className="text-[11px] font-black tracking-tight flex items-center justify-center gap-1.5"><Sparkles size={12}/> 재고 여유</p>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>

                    {/* 확장된 수수료 상세 행 */}
                    {expandedFeeProductId === product.id && (
                      <tr className="bg-indigo-50/20 animate-in fade-in duration-500">
                        <td colSpan={7} className="p-0 border-b border-indigo-100/50">
                          <div className="px-10 py-8 bg-white/40 shadow-inner">
                            <div className="flex items-center justify-between mb-6">
                              <h5 className="text-sm font-black text-indigo-900 border-l-4 border-indigo-500 pl-3">
                                [상세 지출] {product.name}
                              </h5>
                              <div className="flex gap-4">
                                <div className="text-right">
                                  <p className="text-[10px] font-black text-gray-400 uppercase mb-0.5">매출 합계</p>
                                  <p className="text-sm font-black text-gray-800">{totalRevenue.toLocaleString()}원</p>
                                </div>
                                <div className="text-right border-l pl-4 border-gray-100">
                                  <p className="text-[10px] font-black text-indigo-400 uppercase mb-0.5">순 이익 (Net)</p>
                                  <p className="text-sm font-black text-indigo-600">{totalMargin.toLocaleString()}원</p>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                              {(() => {
                                const feeMap = {};
                                productOrders.forEach(o => {
                                  (o.appliedCostsDetail || []).forEach(cost => {
                                    if (!feeMap[cost.name]) feeMap[cost.name] = 0;
                                    feeMap[cost.name] += cost.amount || 0;
                                  });
                                });
                                const fees = Object.entries(feeMap).sort((a,b) => Math.abs(b[1]) - Math.abs(a[1]));
                                if (fees.length === 0) return (
                                  <div className="col-span-full py-4 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                    <p className="text-[11px] text-gray-400 font-bold italic">조회된 기간 내 수수료 지출 내역이 없습니다.</p>
                                  </div>
                                );
                                return fees.map(([name, amount]) => (
                                  <div key={name} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col gap-1 transition-hover hover:border-indigo-200 group">
                                    <span className="text-[10px] font-black text-gray-400 group-hover:text-indigo-400 truncate">{name}</span>
                                    <span className={`text-sm font-black ${amount > 0 ? 'text-rose-500' : 'text-gray-800'}`}>
                                      {amount > 0 ? '-' : ''}{Math.abs(amount).toLocaleString()}
                                      <span className="text-[11px] font-bold ml-0.5 text-gray-400">원</span>
                                    </span>
                                  </div>
                                ));
                              })()}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </ResponsiveTable>

        {products.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 bg-white">
            <AlertCircle size={48} className="text-gray-200 mb-4" />
            <p className="text-gray-400 font-bold">분석 대상 상품이 없습니다.</p>
          </div>
        )}
      </div>

      {/* 하단 정보 팁 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 opacity-80">
        <div className="bg-white/50 p-6 rounded-2xl border border-gray-100 flex gap-4">
          <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-500 shrink-0">
            <Sparkles size={18}/>
          </div>
          <div>
            <h4 className="text-xs font-black text-gray-800 mb-1">AI 수요 예측 가이드</h4>
            <p className="text-[11px] font-bold text-gray-400 leading-relaxed">최근 판매 속도를 분석하여 선택한 기간(7/15/30일) 동안의 예상 출고량을 산출합니다. 권장 발주량은 `예상 수요 - 현재 재고`로 계산됩니다.</p>
          </div>
        </div>
        <div className="bg-white/50 p-6 rounded-2xl border border-gray-100 flex gap-4">
          <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center text-rose-500 shrink-0">
            <AlertCircle size={18}/>
          </div>
          <div>
            <h4 className="text-xs font-black text-gray-800 mb-1">Slow Moving 주의</h4>
            <p className="text-[11px] font-bold text-gray-400 leading-relaxed">평균 보관 리드타임이 30일을 초과하는 품목은 보관료로 인해 마진율이 하락할 수 있습니다. 적극적인 프로모션이나 수량 조절이 필요합니다.</p>
          </div>
        </div>
      </div>

    </div>
  );
}
