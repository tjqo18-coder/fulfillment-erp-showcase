import React from 'react';
import { Database, Edit2, Trash2 } from 'lucide-react';

/**
 * 상품 마스터 관리 화면 컴포넌트
 * @param {Object} props
 * @param {Array} props.products - 상품 마스터 배열
 * @param {Array} props.vendors - 파트너사(벤더) 마스터 배열
 * @param {Array} props.costMaster - 세부 단가(비용) 마스터 배열
 * @param {Function} props.openModal - 데이터 추가/수정용 공통 모달 열기 함수
 * @param {Function} props.deleteItem - 데이터 삭제 함수 (Firestore 연동)
 */
export default function Products({ 
  products = [], 
  vendors = [], 
  costMaster = [], 
  openModal, 
  deleteItem 
}) {
  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Database size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                PRODUCT SKU MASTER HUB
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {products.length}개 상품 등록됨
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              상품 마스터 (SKU) 및 원가 관리
            </h1>
          </div>
        </div>

        <button 
          onClick={() => openModal('product', { 
            id: `P_${Date.now().toString().slice(-4)}`, 
            name: '', 
            costPrice: 0, 
            vendorPrices: {}, 
            defaultCosts: {} 
          })} 
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-xs shadow-sm active:scale-95 transition-all"
        >
          <span>+ 상품 추가</span>
        </button>
      </div>
       
       {/* 상품 리스트 (그리드형 카드 레이아웃) */}
       <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-8">
          {products.map(p => ( 
            <div key={p.firestoreId} className="bg-white p-5 md:p-8 rounded-2xl md:rounded-2xl shadow-sm border border-gray-100 hover:shadow-2xl hover:border-indigo-100 transition-all group">
               
               {/* 카드 헤더 (상품명, ID, 액션 버튼) */}
               <div className="flex justify-between items-start gap-4 mb-6">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-black text-lg text-gray-800 dark:text-white leading-tight truncate" title={p.name}>{p.name}</h4>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <p className="text-[10px] text-gray-400 font-mono uppercase">ID: {p.id}</p>
                      {p.unitsPerRack > 1 && (
                        <span className="text-[9px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-black border border-indigo-100">
                          렉당 {p.unitsPerRack}개 입수
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => openModal('product', p)} 
                      className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                      title="수정"
                    >
                      <Edit2 size={18}/>
                    </button>
                    <button 
                      onClick={() => deleteItem('product', p.firestoreId)} 
                      className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                      title="삭제"
                    >
                      <Trash2 size={18}/>
                    </button>
                  </div>
               </div>
               
               {/* 카드 본문 (단가 및 업체별 맵핑 정보) */}
               <div className="space-y-4 pt-6 border-t border-dashed border-gray-100">
                  <div className="flex justify-between items-center bg-red-50/50 p-4 rounded-2xl">
                    <span className="text-[10px] font-black text-red-500 uppercase tracking-widest">Base Cost</span>
                    <b className="text-red-600 font-black text-lg">{Number(p.costPrice).toLocaleString()}원</b>
                  </div>
                  
                  {/* 업체별 판매가 및 적용된 비용 속성 나열 */}
                  {vendors.map(v => ( 
                    <div key={v.firestoreId} className="space-y-2">
                      <div className="flex justify-between text-[11px] font-bold text-gray-600 bg-gray-50/80 px-4 py-3 rounded-xl border border-gray-100/50">
                        <span>{v.name}</span>
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="text-indigo-600 font-black">
                            판매가 {p.vendorPrices?.[v.id]?.toLocaleString() || '0'}원
                          </span>
                          <span className="text-teal-600 font-black text-[10px]">
                            정산가 {p.vendorSettlementPrices?.[v.id]?.toLocaleString() || '0'}원
                          </span>
                          <span className="text-orange-500 font-black text-[10px]">
                            배송비 {p.vendorShippingCosts?.[v.id]?.toLocaleString() || '0'}원
                          </span>
                        </div>
                      </div>
                      
                      <div className="px-2 pt-2 border-t border-gray-100/50 flex flex-col gap-2">
                        {(() => {
                          const vendorCosts = p.defaultCosts?.[v.id] || [];
                          const summary = { '보관': 0, '출고': 0, '입고': 0, '플랫폼 수수료': 0, '반출': 0 };
                          let otherTotal = 0;
                          
                          const mappedCosts = vendorCosts.map(cid => {
                            const costInfo = costMaster.find(x => x.id === cid);
                            if (costInfo) {
                               const catName = costInfo.category || '';
                               const nameStr = costInfo.name || '';
                               let amount = costInfo.amount ? Number(costInfo.amount) : 0;
                               
                               if (catName.includes('플랫폼') || nameStr.includes('플랫폼') || catName.includes('수수료')) {
                                  summary['플랫폼 수수료'] += amount;
                               } else if (catName.includes('출고') || nameStr.includes('출고') || nameStr.includes('포장') || catName.includes('포장') || nameStr.includes('택배')) {
                                  summary['출고'] += amount;
                               } else if (catName.includes('입고') || nameStr.includes('입고')) {
                                  summary['입고'] += amount;
                               } else if (catName.includes('보관') || nameStr.includes('보관')) {
                                  const rackDivisor = Number(p.unitsPerRack || 1);
                                  summary['보관'] += (amount / rackDivisor);
                               } else if (catName.includes('반출') || nameStr.includes('반출')) {
                                  summary['반출'] += amount;
                               } else if (summary[catName] !== undefined) {
                                  summary[catName] += amount;
                               } else {
                                  otherTotal += amount;
                               }
                            }
                            return costInfo;
                          }).filter(Boolean);

                          return (
                            <>
                              <div className="grid grid-cols-2 gap-1.5 mt-1 bg-indigo-50/40 p-2.5 rounded-xl border border-indigo-100/50">
                                {Object.entries(summary).map(([key, val]) => (
                                  <div key={key} className="flex justify-between items-center bg-white px-2 py-1.5 rounded-lg border border-indigo-50 shadow-sm">
                                    <span className="text-[9px] text-gray-500 font-bold">{key}</span>
                                    <span className={`text-[10px] font-black ${(val > 0) ? 'text-indigo-600' : 'text-gray-300'}`}>
                                      {val > 0 ? (key === '플랫폼 수수료' ? `${val}%` : `+${val.toLocaleString()}원`) : (key === '플랫폼 수수료' ? '0%' : '0원')}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div> 
                  ))}
               </div>
            </div> 
          ))}
       </div>
    </div>
  );
}
