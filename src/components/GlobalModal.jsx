import React from 'react';
import { Edit2, Sparkles, X, User, AlertCircle, Package, Truck, ShieldCheck, Database, Layers, Tag, Globe, Warehouse } from 'lucide-react';

/**
 * 전역 데이터 추가/수정 모달 컴포넌트
 */
export default function GlobalModal({
  editingItem,
  setEditingItem,
  closeModal,
  saveEditedData,
  vendors = [],
  costMaster = [],
  categories = [],
  products = [],
  currentUserData = null
}) {
  if (!editingItem || !editingItem.data) return null;

  // 데이터 변경 핸들러 (수정 기능 복구의 핵심)
  const handleChange = (field, value) => {
    setEditingItem({
      ...editingItem,
      data: {
        ...editingItem.data,
        [field]: value
      }
    });
  };

  const isPlatformFee = editingItem.data.category === '플랫폼 수수료';

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-6 z-[100] animate-in fade-in duration-200 font-sans text-gray-900">
      <div className="bg-white w-full max-w-2xl rounded-t-[2rem] md:rounded-[3rem] shadow-2xl overflow-hidden apple-modal-in border border-white/20 flex flex-col max-h-[90vh]">
        
        {/* 상단 헤더 영역 */}
        <div className="bg-gray-900 p-6 md:p-8 text-white flex justify-between items-center relative overflow-hidden shrink-0">
          <div className="absolute top-0 right-0 p-12 opacity-5 scale-150 rotate-12"><Edit2 size={120} /></div>
          <div className="relative z-10">
            <h3 className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
              <Sparkles className="text-indigo-400" /> {editingItem.type.toUpperCase()} Editor
            </h3>
            <p className="text-gray-400 text-xs font-bold mt-1 tracking-widest uppercase">System Master Control</p>
          </div>
          <button onClick={closeModal} className="relative z-10 p-2 bg-white/10 rounded-full hover:bg-red-500 transition-colors"><X size={24} /></button>
        </div>

        {/* 본문 영역 (스크롤 가능) */}
        <div className="p-6 md:p-10 space-y-6 md:space-y-8 overflow-y-auto custom-scrollbar flex-1">
          
          {/* 1. 카테고리 수정 */}
          {editingItem.type === 'category' && (
            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest mb-3 block">Category Name</label>
              <input 
                className="w-full bg-gray-50 border-none rounded-2xl p-5 font-black text-indigo-600 text-xl outline-none shadow-inner focus:ring-2 focus:ring-indigo-500" 
                value={editingItem.data.name || ''} 
                onChange={e => handleChange('name', e.target.value)} 
              />
            </div>
          )}

          {/* 2. 풀필먼트 단가/수수료 수정 (수수료 % 표기 로직 포함) */}
          {editingItem.type === 'cost' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest mb-2 block">ID / Code</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.id || ''} onChange={e => handleChange('id', e.target.value)} />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest mb-2 block">Item Name</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.name || ''} onChange={e => handleChange('name', e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest mb-2 block">
                    {isPlatformFee ? '수수료율 (%)' : 'Amount (단가)'}
                  </label>
                  <input 
                    type="number" 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-black text-indigo-600 shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                    value={editingItem.data.amount} 
                    onChange={e => handleChange('amount', Number(e.target.value))} 
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest mb-2 block">Unit (단위)</label>
                  <select 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                    value={isPlatformFee ? '%' : editingItem.data.unitType} 
                    onChange={e => handleChange('unitType', e.target.value)}
                    disabled={isPlatformFee}
                  >
                    {isPlatformFee ? (
                      <option value="%">% (판매가 대비)</option>
                    ) : (
                      <>
                        <option value="건당">건당</option>
                        <option value="일보관">일보관</option>
                        <option value="월보관">월보관</option>
                        <option value="박스당">박스당</option>
                        <option value="PLT당">PLT당</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
              {(editingItem.data.category === '보관' || editingItem.data.name?.includes('보관')) && (
                <div className="p-6 bg-indigo-50 rounded-2xl border border-indigo-100 animate-in slide-in-from-top-2">
                  <label className="text-[10px] font-black uppercase text-indigo-500 tracking-widest mb-3 block">Free Storage Days (무료 보관)</label>
                  <div className="flex items-center gap-4">
                    <input 
                      type="number" 
                      className="w-32 bg-white border-none rounded-xl p-4 font-black text-indigo-600 shadow-sm outline-none focus:ring-2 focus:ring-indigo-500" 
                      value={editingItem.data.freeDays ?? 30} 
                      onChange={e => handleChange('freeDays', Number(e.target.value))} 
                    />
                    <span className="text-sm font-bold text-indigo-400">일까지 보관료 0원 적용 (이후 과금)</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. 상품 마스터 수정 */}
          {editingItem.type === 'product' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black text-gray-400 mb-2 block uppercase">SKU Code</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner" value={editingItem.data.id || ''} onChange={e => handleChange('id', e.target.value)} />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-400 mb-2 block uppercase">Product Name</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner" value={editingItem.data.name || ''} onChange={e => handleChange('name', e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black text-indigo-500 mb-2 block uppercase tracking-widest">Product Category (카테고리)</label>
                <select 
                  className="w-full bg-indigo-50/30 border border-indigo-100 rounded-2xl p-4 font-black shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                  value={editingItem.data.categoryId || ''} 
                  onChange={e => handleChange('categoryId', e.target.value)}
                >
                  <option value="">카테고리 선택 (없음)</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="text-[10px] font-black text-gray-400 mb-2 block uppercase">Base Purchase Cost (원가)</label>
                  <input type="number" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-black text-red-600 shadow-inner outline-none focus:ring-2 focus:ring-red-500" value={editingItem.data.costPrice || 0} onChange={e => handleChange('costPrice', Number(e.target.value))} />
                </div>
                <div>
                  <label className="text-[10px] font-black text-indigo-500 mb-2 block uppercase tracking-widest">렉당 입수량 (Units per Rack)</label>
                  <div className="relative">
                    <Layers className="absolute left-4 top-1/2 -translate-y-1/2 text-indigo-300" size={18} />
                    <input 
                      type="number" 
                      className="w-full bg-indigo-50/30 border border-indigo-100 rounded-2xl p-4 pl-12 font-black text-indigo-600 shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                      value={editingItem.data.unitsPerRack || 1} 
                      onChange={e => handleChange('unitsPerRack', Math.max(1, Number(e.target.value)))} 
                      placeholder="예: 5"
                    />
                  </div>
                  <p className="text-[9px] text-gray-400 mt-2 font-bold ml-1">보관료 단가를 이 숫자로 나누어 각 상품에 부과합니다.</p>
                </div>
              </div>
              <div className="pt-4 border-t border-gray-100">
                <p className="text-[11px] font-black text-indigo-500 uppercase tracking-widest mb-4">Vendor Channels & Costs</p>
                {vendors.map(v => (
                  <div key={v.id} className="bg-gray-50 p-4 rounded-2xl mb-4 last:mb-0">
                    <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                      <span className="text-xs font-black text-gray-700">{v.name} 판매가</span>
                      <input 
                        type="number" 
                        className="w-32 bg-white rounded-xl p-2 text-right font-black text-indigo-600 shadow-sm outline-none" 
                        value={editingItem.data.vendorPrices?.[v.id] || 0} 
                        onChange={e => {
                          const newPrices = { ...editingItem.data.vendorPrices, [v.id]: Number(e.target.value) };
                          handleChange('vendorPrices', newPrices);
                        }} 
                      />
                    </div>
                    <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                      <span className="text-xs font-black text-teal-600">{v.name} 정산가</span>
                      <input 
                        type="number" 
                        className="w-32 bg-white rounded-xl p-2 text-right font-black text-teal-600 shadow-sm outline-none border border-teal-100 focus:ring-2 focus:ring-teal-400" 
                        value={editingItem.data.vendorSettlementPrices?.[v.id] || 0} 
                        onChange={e => {
                          const newPrices = { ...editingItem.data.vendorSettlementPrices, [v.id]: Number(e.target.value) };
                          handleChange('vendorSettlementPrices', newPrices);
                        }} 
                        placeholder="정산 단가"
                      />
                    </div>
                    <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                      <span className="text-xs font-black text-orange-500">{v.name} 배송비</span>
                      <input 
                        type="number" 
                        className="w-32 bg-white rounded-xl p-2 text-right font-black text-orange-500 shadow-sm outline-none border border-orange-100 focus:ring-2 focus:ring-orange-400" 
                        value={editingItem.data.vendorShippingCosts?.[v.id] || 0} 
                        onChange={e => {
                          const newPrices = { ...editingItem.data.vendorShippingCosts, [v.id]: Number(e.target.value) };
                          handleChange('vendorShippingCosts', newPrices);
                        }} 
                        placeholder="반품 배송비"
                      />
                    </div>
                    {(() => {
                      const vendorCosts = editingItem.data.defaultCosts?.[v.id] || [];
                      const vendorCostMaster = costMaster.filter(c => c.vendorId === v.id);
                      
                      // 벤더가 보유한 모든 카테고리 추출
                      const vendorCategories = [...new Set(vendorCostMaster.map(c => c.category))];
                      // 주요 4개 속성을 먼저 나오도록 정렬
                      const sortOrder = { '보관': 1, '출고': 2, '입고': 3, '플랫폼 수수료': 4 };
                      vendorCategories.sort((a, b) => (sortOrder[a] || 99) - (sortOrder[b] || 99));

                      return (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100/50 mb-3">
                          {vendorCategories.map(catName => {
                            const availableOpts = vendorCostMaster.filter(c => c.category === catName);
                            // 현재 이 카테고리에서 선택된 costId 찾기
                            const selectedCostId = vendorCosts.find(cid => availableOpts.some(opt => opt.id === cid)) || "";
                            const selectedCost = availableOpts.find(opt => opt.id === selectedCostId);

                            return (
                              <div key={catName} className="flex flex-col bg-white p-2 rounded-lg border border-indigo-50 shadow-sm transition-all focus-within:ring-2 focus-within:ring-indigo-400">
                                <div className="flex justify-between items-center mb-1.5 px-0.5">
                                  <label className="text-[9px] text-gray-500 font-bold">{catName}</label>
                                  <span className={`text-[9px] font-black ${selectedCost ? 'text-indigo-600' : 'text-gray-300'}`}>
                                    {selectedCost 
                                      ? (selectedCost.category === '플랫폼 수수료' || selectedCost.unitType === '%' ? `${selectedCost.amount}%` : `+${Number(selectedCost.amount).toLocaleString()}원`) 
                                      : '0원'}
                                  </span>
                                </div>
                                <select 
                                  className="w-full bg-gray-50 rounded text-[10px] font-bold text-gray-700 outline-none p-1 cursor-pointer border border-transparent hover:border-gray-200"
                                  value={selectedCostId}
                                  onChange={(e) => {
                                    const newSelectedId = e.target.value;
                                    let newVendorCosts = [...vendorCosts];
                                    
                                    // 기존에 선택된 해당 카테고리 값 제거
                                    if (selectedCostId) {
                                      newVendorCosts = newVendorCosts.filter(cid => cid !== selectedCostId);
                                    }
                                    
                                    // 새로운 값 추가
                                    if (newSelectedId) {
                                      newVendorCosts.push(newSelectedId);
                                    }
                                    
                                    handleChange('defaultCosts', { ...editingItem.data.defaultCosts, [v.id]: newVendorCosts });
                                  }}
                                >
                                  <option value="">미지정</option>
                                  {availableOpts.map(opt => (
                                    <option key={opt.id} value={opt.id}>{opt.name}</option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                          
                          {vendorCategories.length === 0 && (
                            <div className="col-span-full text-[10px] text-gray-400 text-center py-2 font-bold">
                              설정 가능한 수수료 속성이 없습니다. 관리 카테고리에서 추가해 주세요.
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
              <div className="pt-6 border-t border-gray-100">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-sm font-black text-indigo-800">⏱ 기간별 가격 이력 (타임라인)</h4>
                  <button
                    onClick={() => {
                      const newHistory = [...(editingItem.data.priceHistory || [])];
                      newHistory.push({
                        startDate: '', endDate: '', costPrice: editingItem.data.costPrice || 0,
                        vendorPrices: { ...editingItem.data.vendorPrices },
                        vendorSettlementPrices: { ...editingItem.data.vendorSettlementPrices },
                        vendorShippingCosts: { ...editingItem.data.vendorShippingCosts }
                      });
                      handleChange('priceHistory', newHistory);
                    }}
                    className="bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-xl text-[10px] font-black hover:bg-indigo-100 transition-colors"
                  >
                    + 이력 추가
                  </button>
                </div>
                
                {(editingItem.data.priceHistory || []).map((history, idx) => (
                  <div key={idx} className="bg-white border border-indigo-100 rounded-2xl p-4 mb-4 shadow-sm relative animate-in fade-in zoom-in-95">
                    <button 
                      onClick={() => {
                        const newHistory = [...editingItem.data.priceHistory];
                        newHistory.splice(idx, 1);
                        handleChange('priceHistory', newHistory);
                      }}
                      className="absolute top-4 right-4 text-gray-300 hover:text-red-500 transition-colors"
                    >
                      <X size={16} />
                    </button>
                    
                    <div className="flex items-center gap-2 mb-4 pr-8">
                      <div className="flex-1">
                        <label className="text-[9px] font-black text-gray-400 uppercase mb-1 block">시작일</label>
                        <input type="date" className="w-full bg-gray-50 border-none rounded-xl p-2 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-200" 
                          value={history.startDate || ''} 
                          onChange={e => {
                            const newHistory = [...editingItem.data.priceHistory];
                            newHistory[idx].startDate = e.target.value;
                            handleChange('priceHistory', newHistory);
                          }}/>
                      </div>
                      <span className="text-gray-300 mt-4 font-black">~</span>
                      <div className="flex-1">
                        <label className="text-[9px] font-black text-gray-400 uppercase mb-1 block">종료일</label>
                        <input type="date" className="w-full bg-gray-50 border-none rounded-xl p-2 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-200" 
                          value={history.endDate || ''} 
                          onChange={e => {
                            const newHistory = [...editingItem.data.priceHistory];
                            newHistory[idx].endDate = e.target.value;
                            handleChange('priceHistory', newHistory);
                          }}/>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 border-t border-gray-50 pt-4">
                      <div>
                        <label className="text-[9px] font-black text-red-400 uppercase mb-1 block">이 기간의 기초 원가</label>
                        <input type="number" className="w-full bg-gray-50 border-none rounded-xl p-2 text-xs font-black text-red-600 outline-none focus:ring-2 focus:ring-red-200" 
                          value={history.costPrice || 0} 
                          onChange={e => {
                            const newHistory = [...editingItem.data.priceHistory];
                            newHistory[idx].costPrice = Number(e.target.value);
                            handleChange('priceHistory', newHistory);
                          }}/>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      {vendors.map(v => (
                        <div key={v.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-gray-50 p-3 sm:p-2 rounded-xl">
                          <div>
                            <label className="text-[8px] font-black text-gray-500 block mb-1">{v.name} 판매가</label>
                            <input type="number" className="w-full bg-white rounded-lg p-1.5 text-xs text-right font-black outline-none border border-transparent focus:border-indigo-300" 
                              value={history.vendorPrices?.[v.id] || 0} 
                              onChange={e => {
                                const newHistory = [...editingItem.data.priceHistory];
                                if (!newHistory[idx].vendorPrices) newHistory[idx].vendorPrices = {};
                                newHistory[idx].vendorPrices[v.id] = Number(e.target.value);
                                handleChange('priceHistory', newHistory);
                              }}/>
                          </div>
                          <div>
                            <label className="text-[8px] font-black text-teal-600 block mb-1">{v.name} 정산가</label>
                            <input type="number" className="w-full bg-white rounded-lg p-1.5 text-xs text-right font-black text-teal-600 outline-none border border-transparent focus:border-teal-300" 
                              value={history.vendorSettlementPrices?.[v.id] || 0} 
                              onChange={e => {
                                const newHistory = [...editingItem.data.priceHistory];
                                if (!newHistory[idx].vendorSettlementPrices) newHistory[idx].vendorSettlementPrices = {};
                                newHistory[idx].vendorSettlementPrices[v.id] = Number(e.target.value);
                                handleChange('priceHistory', newHistory);
                              }}/>
                          </div>
                          <div>
                            <label className="text-[8px] font-black text-orange-500 block mb-1">{v.name} 배송비</label>
                            <input type="number" className="w-full bg-white rounded-lg p-1.5 text-xs text-right font-black text-orange-500 outline-none border border-transparent focus:border-orange-300" 
                              value={history.vendorShippingCosts?.[v.id] || 0} 
                              onChange={e => {
                                const newHistory = [...editingItem.data.priceHistory];
                                if (!newHistory[idx].vendorShippingCosts) newHistory[idx].vendorShippingCosts = {};
                                newHistory[idx].vendorShippingCosts[v.id] = Number(e.target.value);
                                handleChange('priceHistory', newHistory);
                              }}/>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. 주문/반품 수정 */}
          {editingItem.type === 'order' && (
            <div className="space-y-8">
              <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h4 className="text-sm font-black text-indigo-800 flex items-center gap-2"><Database size={16}/> Snapshot Synchronization</h4>
                  <p className="text-[10px] text-gray-500 font-bold mt-1">주문 생성 시점의 가격이 보존되어 있습니다. 마스터 최신가로 갱신하려면 우측 버튼을 누르세요.</p>
                </div>
                <button 
                  onClick={() => {
                    const currentProduct = products.find(p => p.id === editingItem.data.productId);
                    if (currentProduct) {
                      setEditingItem(prev => ({
                        ...prev,
                        data: {
                          ...prev.data,
                          snapshotCostPrice: Number(currentProduct.costPrice || 0),
                          snapshotVendorPrice: Number(currentProduct.vendorPrices?.[prev.data.vendorId] || 0),
                          snapshotSettlementPrice: Number(currentProduct.vendorSettlementPrices?.[prev.data.vendorId] || 0),
                          snapshotShippingCost: Number(currentProduct.vendorShippingCosts?.[prev.data.vendorId] || 0)
                        }
                      }));
                      alert('현재 운영 중인 최신 마스터 단가로 스냅샷이 갱신되었습니다.\n[적용하기]를 눌러 저장하세요.');
                    } else {
                      alert('상품 마스터에서 해당 상품을 찾을 수 없습니다.');
                    }
                  }}
                  className="bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest px-4 py-2.5 rounded-xl hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                >
                  최신가 재동기화
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block">Qty (수량)</label>
                  <input type="number" className="w-full bg-gray-50 rounded-2xl p-4 font-black shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.quantity || 0} onChange={e => handleChange('quantity', Number(e.target.value))} />
                </div>
                {editingItem.data.type !== '반출' && (
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block">Sale Price (판매가 총액)</label>
                    <input type="number" className="w-full bg-gray-50 rounded-2xl p-4 font-black text-indigo-600 shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.salePrice || 0} onChange={e => handleChange('salePrice', Number(e.target.value))} />
                  </div>
                )}
              </div>

              {editingItem.data.type === '반품' && (
                <div className="p-8 bg-red-50/50 rounded-[2rem] border border-red-100 space-y-6">
                  <div className="flex items-center gap-2 text-red-500 font-black text-xs uppercase tracking-widest">
                    <AlertCircle size={14}/> Return Details
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-red-400 uppercase mb-2 block">반품자 성함</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-red-300" size={18} />
                      <input className="w-full bg-white border border-red-100 rounded-2xl p-4 pl-12 text-sm font-bold outline-none focus:ring-2 focus:ring-red-500" value={editingItem.data.returnerName || ''} onChange={e => handleChange('returnerName', e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="text-[10px] font-black text-red-400 uppercase mb-2 block">반품 유형</label>
                      <select className="w-full bg-white border border-red-100 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-red-500" value={editingItem.data.returnReasonType || '단순변심'} onChange={e => handleChange('returnReasonType', e.target.value)}>
                        <option value="단순변심">단순변심</option>
                        <option value="파손">파손</option>
                        <option value="불량">불량</option>
                        <option value="기타">기타</option>
                      </select>
                    </div>
                    {editingItem.data.returnReasonType === '기타' && (
                      <div>
                        <label className="text-[10px] font-black text-red-400 uppercase mb-2 block">기타 사유 상세</label>
                        <input className="w-full bg-white border border-red-100 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-red-500" value={editingItem.data.returnReasonDetail || ''} onChange={e => handleChange('returnReasonDetail', e.target.value)} />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {editingItem.data.type === '반출' && (
                <div className="p-8 bg-amber-50/50 rounded-[2rem] border border-amber-100 space-y-6">
                  <div className="flex items-center gap-2 text-amber-600 font-black text-xs uppercase tracking-widest">
                    <Warehouse size={14}/> Withdrawal Details (반출 상세 정보)
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-amber-500 uppercase mb-2 block">반출처 (인수처/인수자)</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-300" size={18} />
                      <input className="w-full bg-white border border-amber-100 rounded-2xl p-4 pl-12 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500" value={editingItem.data.returnerName || ''} onChange={e => handleChange('returnerName', e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-amber-500 uppercase mb-2 block">반출 사유</label>
                    <input className="w-full bg-white border border-amber-100 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500" value={editingItem.data.returnReasonDetail || ''} onChange={e => handleChange('returnReasonDetail', e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. 사용자 계정 수정 (본인인 경우와 관리자인 경우 구분) */}
          {editingItem.type === 'user' && (() => {
            const isMe = currentUserData?.id === editingItem.data.id;
            return (
              <div className="space-y-6">
                {isMe && (
                  <div className="p-6 bg-indigo-50 rounded-2xl border border-indigo-100 mb-6">
                    <h4 className="text-sm font-black text-indigo-800 flex items-center gap-2 mb-2"><ShieldCheck size={16}/> My Profile Security</h4>
                    <p className="text-[10px] text-gray-500 font-bold">계정 보안을 위해 비밀번호만 변경 가능합니다. 다른 정보 수정은 관리자에게 문의하세요.</p>
                  </div>
                )}
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block">User ID</label>
                  <input 
                    className={`w-full bg-gray-50 border-none rounded-2xl p-4 font-black shadow-inner outline-none ${isMe ? 'opacity-50 cursor-not-allowed' : ''}`}
                    value={editingItem.data.id || ''} 
                    onChange={e => !isMe && handleChange('id', e.target.value)} 
                    disabled={isMe}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block">Display Name</label>
                  <input 
                    className={`w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none ${isMe ? 'opacity-50 cursor-not-allowed' : ''}`}
                    value={editingItem.data.name || ''} 
                    onChange={e => !isMe && handleChange('name', e.target.value)} 
                    disabled={isMe}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-indigo-500 mb-2 block tracking-widest">
                    {isMe ? 'New Password (새 비밀번호)' : 'Force New Password (강제 변경)'}
                  </label>
                  <input 
                    type="password" 
                    className="w-full bg-indigo-50 border-none rounded-2xl p-4 font-bold outline-none shadow-inner text-indigo-600 focus:ring-2 focus:ring-indigo-500" 
                    placeholder="변경할 비밀번호 입력" 
                    value={editingItem.data.password || ''}
                    onChange={e => handleChange('password', e.target.value)} 
                  />
                  <p className="text-[9px] text-red-500 font-black mt-2 px-1 flex items-center gap-1 animate-pulse leading-none">
                    <ShieldCheck size={10} /> 9자 이상 + 대문자 1개 + 특수문자 1개 필수
                  </p>
                </div>
              </div>
            );
          })()}

          {/* 6. 입고 내역 수정 */}
          {editingItem.type === 'inbound' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black text-gray-400 mb-2 block uppercase">Inbound Date</label>
                  <input type="date" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner" value={editingItem.data.date || ''} onChange={e => handleChange('date', e.target.value)} />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-400 mb-2 block uppercase">Inbound Qty</label>
                  <input type="number" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-black text-indigo-600 shadow-inner" value={editingItem.data.quantity || 0} onChange={e => handleChange('quantity', Number(e.target.value))} />
                </div>
              </div>
            </div>
          )}

          {/* 7. 프로모션 수정 (종료일 필드 포함) */}
          {editingItem.type === 'promo' && (
            <div className="space-y-6">
              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Campaign Name</label>
                <input 
                  className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
                  value={editingItem.data.name || ''} 
                  onChange={e => handleChange('name', e.target.value)} 
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Start Date</label>
                  <input 
                    type="date" 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
                    value={editingItem.data.startDate || ''} 
                    onChange={e => handleChange('startDate', e.target.value)} 
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-pink-500 mb-2 block tracking-widest">End Date (종료일)</label>
                  <input 
                    type="date" 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500 border border-pink-100" 
                    value={editingItem.data.endDate || ''} 
                    onChange={e => handleChange('endDate', e.target.value)} 
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Discount Amount (할인액)</label>
                <input 
                  type="number" 
                  className="w-full bg-gray-50 border-none rounded-2xl p-4 font-black text-pink-600 shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
                  value={editingItem.data.discountAmount || 0} 
                  onChange={e => handleChange('discountAmount', Number(e.target.value))} 
                />
              </div>
            </div>
          )}

          {/* 8. CJ API 설정 정보 수정 */}
          {editingItem.type === 'settings' && (
            <div className="space-y-6">
              <div className="p-6 bg-indigo-50 rounded-[2rem] border border-indigo-100 mb-6">
                <h4 className="text-sm font-black text-indigo-800 flex items-center gap-2 mb-2"><Database size={16}/> CJ API Connectivity Settings</h4>
                <p className="text-[10px] text-gray-500 font-bold">CJ대한통운 물류 시스템과 연동하기 위한 필수 인증 정보를 입력해 주세요.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">API ID (승인 ID)</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.apiId || ''} onChange={e => handleChange('apiId', e.target.value)} placeholder="CJ에서 발급받은 ID" />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Security Code (보안키)</label>
                  <input type="password" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.securityCd || ''} onChange={e => handleChange('securityCd', e.target.value)} placeholder="보안 인증 키" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">WH CD (창고코드)</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.whCd || ''} onChange={e => handleChange('whCd', e.target.value)} placeholder="창고 코드 (예: CJ01)" />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">STRR ID (고객사코드)</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.strrId || ''} onChange={e => handleChange('strrId', e.target.value)} placeholder="고객사 식별 코드" />
                </div>
              </div>

              <div className="p-6 bg-gray-900 rounded-[2.5rem] flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-white flex items-center gap-2">Live Mode 활성화</h4>
                  <p className="text-[10px] text-gray-400 font-bold mt-1">OFF 시 테스트 서버(Staging)로 접속합니다.</p>
                </div>
                <button 
                  onClick={() => handleChange('isLive', !editingItem.data.isLive)}
                  className={`w-14 h-8 rounded-full transition-all relative ${editingItem.data.isLive ? 'bg-indigo-600' : 'bg-gray-700'}`}
                >
                  <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all ${editingItem.data.isLive ? 'right-1' : 'left-1'}`}></div>
                </button>
              </div>
            </div>
          )}

          {/* 9. GitHub Scraper 설정 정보 수정 */}
          {editingItem.type === 'githubSettings' && (
            <div className="space-y-6">
              <div className="p-6 bg-indigo-50 rounded-[2rem] border border-indigo-100 mb-6">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="text-sm font-black text-indigo-800 flex items-center gap-2 mb-2"><Globe size={16}/> GitHub Scraper 자동화 설정</h4>
                    <p className="text-[10px] text-gray-500 font-bold">깃허브 서버(Actions)를 통해 데이터를 수집하기 위한 정보를 입력해 주세요.</p>
                  </div>
                  <button 
                    onClick={() => {
                        const el = document.getElementById('github-docs-accordion');
                        if (el) el.classList.toggle('hidden');
                    }}
                    className="flex items-center gap-1 text-[10px] font-black uppercase text-indigo-600 bg-white border border-indigo-200 px-4 py-2 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                  >
                    발급방법 안내
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7"></path></svg>
                  </button>
                </div>
                
                <div id="github-docs-accordion" className="hidden mt-6 pt-6 border-t border-indigo-100 animate-in slide-in-from-top-2">
                  <div className="space-y-4">
                    <div className="bg-white p-5 rounded-[1.5rem] shadow-sm border border-indigo-50">
                      <h5 className="text-xs font-black text-indigo-800 mb-3 border-b border-indigo-50 pb-3 flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-indigo-600"></div>1. GitHub PAT (어드민 설정 입력용) 발급</h5>
                      <ol className="list-decimal list-inside text-[11px] text-gray-600 font-bold space-y-2 pl-2">
                        <li>GitHub 우측 상단 프로필 클릭 → <span className="text-indigo-600">Settings</span></li>
                        <li>좌측 하단 <span className="text-indigo-600">Developer settings</span> → <span className="text-indigo-600">Personal access tokens</span> → <span className="text-indigo-600">Tokens (classic)</span></li>
                        <li><span className="text-indigo-600">Generate new token (classic)</span> 클릭</li>
                        <li>Select scopes에서 <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-mono">repo</span> 항목에 체크 후 생성</li>
                        <li>생성된 영문/숫자 토큰을 복사하여 아래 <strong className="text-gray-900">PAT 입력란</strong>에 붙여넣기</li>
                      </ol>
                    </div>
                    <div className="bg-white p-5 rounded-[1.5rem] shadow-sm border border-orange-50">
                      <h5 className="text-xs font-black text-orange-600 mb-3 border-b border-orange-50 pb-3 flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-orange-500"></div>2. Firebase 계정 키 (GitHub Secret용) 발급</h5>
                      <ol className="list-decimal list-inside text-[11px] text-gray-600 font-bold space-y-2 pl-2">
                        <li>Firebase 콘솔 → 톱니바퀴 아이콘 → <span className="text-orange-600">프로젝트 설정</span> → <span className="text-orange-600">서비스 계정</span> 탭으로 이동</li>
                        <li><span className="text-orange-600">새 비공개 키 생성</span> 클릭 (.json 파일 다운로드)</li>
                        <li>다운받은 파일을 메모장으로 열고 <strong>내용 전체 복사</strong></li>
                        <li>GitHub 대상 저장소 → <span className="text-gray-900">Settings</span> → <span className="text-gray-900">Secrets and variables</span> → <span className="text-gray-900">Actions</span></li>
                        <li><span className="text-gray-900">New repository secret</span> 클릭</li>
                        <li>Name: <span className="bg-gray-100 border border-gray-200 text-red-600 px-1.5 py-0.5 rounded font-mono">FIREBASE_SERVICE_ACCOUNT</span></li>
                        <li>Secret: <strong>복사한 json 내용 붙여넣기</strong></li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">저장소 소유자 (User / Org)</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.owner || ''} onChange={e => handleChange('owner', e.target.value)} placeholder="예: your-github-username" />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">저장소 이름 (Repo)</label>
                  <input className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.repo_name || ''} onChange={e => handleChange('repo_name', e.target.value)} placeholder="예: fulfillment-erp-showcase" />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Personal Access Token (PAT)</label>
                <input type="password" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={editingItem.data.pat || ''} onChange={e => handleChange('pat', e.target.value)} placeholder="your_github_token" />
              </div>
              
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-100">
                <p className="text-[10px] text-amber-700 font-bold">
                  ⚠️ PAT는 'Repository Dispatch' 권한(또는 Actions 권한)이 있어야 수집 버튼이 작동합니다.
                </p>
              </div>
            </div>
          )}

          {/* 10. YouTube API Settings 수정 */}
          {editingItem.type === 'youtubeSettings' && (
            <div className="space-y-6">
              <div className="p-6 bg-red-50 rounded-[2rem] border border-red-100 mb-6">
                <div className="flex flex-col">
                  <h4 className="text-sm font-black text-red-800 flex items-center gap-2 mb-2"><Globe size={16}/> YouTube Data API 설정</h4>
                  <p className="text-[10px] text-gray-500 font-bold">크리에이터 협업 관리(유튜브)에서 조회수/좋아요 수 집계를 위해 필요한 API 키를 입력합니다.</p>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">YouTube Data API v3 Key</label>
                <input type="password" className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-red-500 text-red-600" value={editingItem.data.apiKey || ''} onChange={e => handleChange('apiKey', e.target.value)} placeholder="your_youtube_api_key" />
              </div>

              <div className="bg-amber-50 p-4 rounded-xl border border-amber-100">
                <p className="text-[10px] text-amber-700 font-bold">
                  ⚠️ Google Cloud Console에서 'YouTube Data API v3' 리소스가 활성화된 키여야 합니다. 
                </p>
              </div>
            </div>
          )}

          {/* 11. 공지사항 수정 */}
          {editingItem.type === 'notice' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-1">
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Tag</label>
                  <select 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500"
                    value={editingItem.data.tag || '안내'}
                    onChange={e => handleChange('tag', e.target.value)}
                  >
                    <option value="안내">안내</option>
                    <option value="긴급">긴급</option>
                    <option value="업데이트">업데이트</option>
                    <option value="행사">행사</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Title</label>
                  <input 
                    className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500"
                    value={editingItem.data.title || ''}
                    onChange={e => handleChange('title', e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 mb-2 block tracking-widest">Description</label>
                <textarea 
                  className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500 min-h-[150px] resize-none"
                  value={editingItem.data.description || ''}
                  onChange={e => handleChange('description', e.target.value)}
                />
              </div>
              <div className="p-6 bg-brand-end/5 rounded-[2.5rem] border border-brand-end/10 space-y-4">
                <div className="flex items-center gap-2">
                  <input 
                    type="checkbox" 
                    id="edit_banner_toggle" 
                    checked={editingItem.data.showInBanner || false}
                    onChange={e => handleChange('showInBanner', e.target.checked)}
                    className="w-4 h-4 rounded text-brand-end focus:ring-brand-end"
                  />
                  <label htmlFor="edit_banner_toggle" className="text-xs font-black text-gray-700 cursor-pointer">상단 띠 배너에 게시하기</label>
                </div>
                {editingItem.data.showInBanner && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in slide-in-from-top-2">
                    <div>
                      <label className="text-[9px] font-black text-gray-400 uppercase mb-1 block">Start Date & Time</label>
                      <input 
                        type="datetime-local" 
                        className="w-full bg-white border border-gray-100 rounded-xl px-4 py-2 text-xs font-bold shadow-sm outline-none focus:ring-2 focus:ring-brand-end"
                        value={editingItem.data.bannerStartDate || ''}
                        onChange={e => handleChange('bannerStartDate', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-gray-400 uppercase mb-1 block">End Date & Time</label>
                      <input 
                        type="datetime-local" 
                        className="w-full bg-white border border-gray-100 rounded-xl px-4 py-2 text-xs font-bold shadow-sm outline-none focus:ring-2 focus:ring-brand-end"
                        value={editingItem.data.bannerEndDate || ''}
                        onChange={e => handleChange('bannerEndDate', e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          
        </div>

        {/* 하단 푸터 (수정 완료/취소) */}
        <div className="p-6 md:p-8 bg-gray-50 flex gap-4 border-t border-gray-100 shrink-0">
          <button onClick={closeModal} className="flex-1 bg-white border border-gray-200 p-4 md:p-5 rounded-2xl font-black text-gray-500 hover:bg-gray-100 uppercase tracking-widest text-xs transition-all">Dismiss</button>
          <button 
            onClick={saveEditedData} 
            className="flex-1 bg-indigo-600 text-white p-4 md:p-5 rounded-2xl font-black shadow-xl hover:bg-indigo-700 active:scale-[0.98] transition-all uppercase tracking-widest text-xs"
          >
            Commit Changes (적용하기)
          </button>
        </div>
      </div>
    </div>
  );
}
