import React, { useState } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
// 컴포넌트 이름(History)과 겹치지 않도록 아이콘 이름을 HistoryIcon으로 별칭(Alias) 처리합니다.
import { History as HistoryIcon, Download } from 'lucide-react';

// 이전 단계에서 분리한 엑셀 추출 유틸리티를 불러옵니다.
import { exportHistoryToExcel } from '../utils/exportExcel';
import { resolvePrice } from '../utils/calculator';

/**
 * 통합 트랜잭션 마스터 로그 화면 컴포넌트
 * @param {Object} props
 * @param {Array} props.inbounds - 입고 내역 배열
 * @param {Array} props.orders - 주문 및 반품 내역 배열
 * @param {Array} props.vendors - 파트너사 마스터 배열 (엑셀 추출 및 표기용)
 * @param {Array} props.products - 상품 마스터 배열 (엑셀 추출 및 표기용)
 */
export default function History({ 
  inbounds = [], 
  orders = [], 
  vendors = [], 
  products = [],
  dateRange = { from: '', to: '' },
}) {
  // 트랜잭션 필터 상태 (전체, 입고, 판매, 반품)를 컴포넌트 내부에서 독립적으로 관리
  const [historyTypeFilter, setHistoryTypeFilter] = useState('전체');

  // 입고 내역과 주문/반품 내역을 하나의 배열로 병합 후, dateRange 필터링 및 최신순 정렬
  const combinedHistory = [
    ...inbounds.map(i => ({ ...i, type: '입고' })),
    ...orders.map(o => ({ ...o }))
  ]
    .filter(it => {
      // 타입 필터
      if (historyTypeFilter !== '전체' && it.type !== historyTypeFilter) return false;
      // 날짜 범위 필터
      const { from, to } = dateRange;
      if (!it.date) return false;
      const itemDate = String(it.date).substring(0, 10);
      if (from && itemDate < from) return false;
      if (to   && itemDate > to)   return false;
      return true;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  // 엑셀 다운로드 실행 핸들러
  const handleDownloadExcel = () => {
    exportHistoryToExcel(inbounds, orders, historyTypeFilter, vendors, products);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-gray-900">
       
       {/* 상단 타이틀 및 컨트롤(필터, 엑셀 다운로드) 영역 */}
       <div className="flex justify-between items-center">
          <h2 className="text-2xl font-black text-gray-800 flex items-center gap-3">
            <HistoryIcon size={24} className="text-indigo-600" /> 
            통합 트랜잭션 마스터 로그
          </h2>
          
          <div className="flex gap-4">
            {/* 필터 버튼 그룹 */}
            <div className="flex bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm">
              {['전체', '입고', '판매', '반품', '반출'].map(t => (
                <button 
                  key={t} 
                  onClick={() => setHistoryTypeFilter(t)} 
                  className={`px-5 py-2 rounded-xl text-[11px] font-black transition-all ${
                    historyTypeFilter === t 
                      ? 'bg-gray-900 text-white shadow-lg' 
                      : 'text-gray-400 hover:text-gray-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            
            {/* 엑셀 추출 버튼 */}
            <button 
              onClick={handleDownloadExcel} 
              className="flex items-center gap-2 bg-green-600 text-white px-5 py-3 rounded-2xl font-black text-xs hover:bg-green-700 shadow-lg active:scale-95 transition-all"
            >
              <Download size={14} /> 엑셀 추출
            </button>
          </div>
       </div>
       
       {/* 트랜잭션 로그 데이터 테이블 영역 */}
       <ResponsiveTable minWidth="700px" className="w-full text-sm text-left">
           <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-widest border-b border-gray-100 text-gray-400">
             <tr>
               <th className="p-7">거래 일자</th>
               <th className="p-7">구분</th>
               <th className="p-7">풀필먼트 (거점)</th>
               <th className="p-7">상품 SKU</th>
               <th className="p-7 text-right">수량</th>
               <th className="p-7 text-right">금액</th>
             </tr>
           </thead>
           <tbody className="divide-y divide-gray-50">
             {combinedHistory.map((item, idx) => ( 
               <tr key={idx} className="hover:bg-indigo-50/10 transition-colors group">
                 <td className="p-7 font-mono text-xs text-gray-500">
                   {item.date}
                 </td>
                 <td className="p-7">
                    <span className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tighter ${
                      item.type === '입고' 
                        ? 'bg-blue-50 text-blue-600 border border-blue-100'
                        : item.type === '반품' 
                          ? 'bg-red-50 text-red-600 border border-red-100'
                          : item.type === '반출' 
                            ? 'bg-amber-50 text-amber-600 border border-amber-100'
                            : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                    }`}>
                      {item.type}
                    </span>
                 </td>
                 <td className="p-7 font-black text-gray-700">
                   {vendors.find(v => v.id === item.vendorId)?.name || '-'}
                 </td>
                 <td className="p-7 font-bold text-gray-600">
                   {products.find(p => p.id === item.productId)?.name || '-'}
                 </td>
                 <td className={`p-7 text-right font-black text-lg ${
                   item.type === '반품' ? 'text-red-600' : item.type === '반출' ? 'text-amber-600' : 'text-indigo-600'
                 }`}>
                   {item.type === '반품' ? '+' : item.type === '반출' ? '-' : ''}{Number(item.quantity).toLocaleString()}
                 </td>
                 <td className="p-7 text-right font-black text-gray-800">
                    {(() => {
                      const product = products.find(p => p.id === item.productId);
                      const settlementPrice = resolvePrice(product, item, 'vendorSettlementPrices', item.vendorId);
                      if (item.type === '반출') {
                        return '0원';
                      }
                      if (settlementPrice && item.type !== '입고') {
                        const amount = Number(settlementPrice) * Number(item.quantity || 0);
                        return `${item.type === '반품' ? '-' : ''}${amount.toLocaleString()}원`;
                      }
                      return item.salePrice 
                        ? `${item.type === '반품' ? '-' : ''}${Number(item.salePrice).toLocaleString()}원` 
                        : '-';
                    })()}
                 </td>
               </tr> 
             ))}
             
             {/* 데이터가 없을 경우 처리 */}
             {combinedHistory.length === 0 && (
               <tr>
                 <td colSpan="6" className="p-10 text-center text-gray-400 text-xs font-bold">
                   선택한 조건에 해당하는 트랜잭션 내역이 없습니다.
                 </td>
               </tr>
             )}
           </tbody>
         </ResponsiveTable>

    </div>
  );
}
