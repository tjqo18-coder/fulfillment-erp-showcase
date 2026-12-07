import React, { useState } from 'react';
import { Tag, Trash2, Edit2, Calendar } from 'lucide-react';
import { addDoc } from 'firebase/firestore';

/**
 * 프로모션 및 쿠폰 캠페인 관리 화면 컴포넌트
 */
export default function Promotions({ 
  promotions = [], 
  products = [], 
  vendors = [], 
  deleteItem,
  openModal,
  getCollectionRef
}) {
  // 새로운 프로모션 등록을 위한 컴포넌트 내부 상태
  const [newPromo, setNewPromo] = useState({ 
    name: '', 
    productId: '', 
    vendorId: '', 
    startDate: new Date().toISOString().split('T')[0], 
    endDate: '', 
    discountAmount: '' 
  });

  // 프로모션 캠페인 생성 핸들러
  const handleAddPromo = async () => {
    if (!newPromo.name || !newPromo.productId) return;
    
    try {
      await addDoc(getCollectionRef('promotions'), {
        ...newPromo,
        discountAmount: Number(newPromo.discountAmount)
      });
      
      // 저장 완료 후 폼 초기화
      setNewPromo({ 
        name: '', 
        productId: '', 
        vendorId: '', 
        startDate: new Date().toISOString().split('T')[0], 
        endDate: '', 
        discountAmount: '' 
      });
    } catch (error) {
      console.error("프로모션 등록 실패:", error);
    }
  };

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30">
            <Tag size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-pink-500/20 text-pink-300 border border-pink-500/30">
                PROMOTION & COUPON INTELLIGENCE
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {promotions.length}개 캠페인 등록됨
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              프로모션 및 쿠폰 캠페인 할인 관리
            </h1>
          </div>
        </div>
      </div>
       
       {/* 프로모션 생성 폼 영역 */}
       <div className="bg-white p-8 rounded-2xl border border-pink-100 shadow-sm flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block tracking-widest">
              Campaign Name
            </label>
            <input 
              className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
              value={newPromo.name} 
              onChange={e => setNewPromo({...newPromo, name: e.target.value})} 
              placeholder="봄맞이 특가 쿠폰" 
            />
          </div>
          
          <div className="w-48">
            <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block tracking-widest">
              SKU
            </label>
            <select 
              className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
              value={newPromo.productId} 
              onChange={e => setNewPromo({...newPromo, productId: e.target.value})}
            >
              <option value="">상품 선택</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          
          <div className="w-40">
            <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block tracking-widest">
              Start Date
            </label>
            <input 
              type="date" 
              className="w-full bg-gray-50 border-none rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
              value={newPromo.startDate} 
              onChange={e => setNewPromo({...newPromo, startDate: e.target.value})} 
            />
          </div>

          {/* 종료일 필드 추가 */}
          <div className="w-40">
            <label className="text-[10px] font-black text-pink-500 uppercase mb-2 block tracking-widest">
              End Date (종료일)
            </label>
            <input 
              type="date" 
              className="w-full bg-gray-50 border border-pink-100 rounded-2xl p-4 font-bold shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
              value={newPromo.endDate} 
              onChange={e => setNewPromo({...newPromo, endDate: e.target.value})} 
            />
          </div>
          
          <div className="w-40">
            <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block tracking-widest">
              Discount
            </label>
            <input 
              type="number" 
              className="w-full bg-gray-50 border-none rounded-2xl p-4 font-black text-pink-600 shadow-inner outline-none focus:ring-2 focus:ring-pink-500" 
              value={newPromo.discountAmount} 
              onChange={e => setNewPromo({...newPromo, discountAmount: e.target.value})} 
              placeholder="금액(원)"
            />
          </div>
          
          <button 
            disabled={!newPromo.name || !newPromo.productId} 
            onClick={handleAddPromo} 
            className="bg-pink-600 text-white px-8 py-4 rounded-2xl font-black shadow-xl disabled:opacity-50 hover:bg-pink-700 transition-all active:scale-95"
          >
            캠페인 생성
          </button>
       </div>
       
       {/* 등록된 프로모션 리스트 영역 */}
       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {promotions.map(p => (
            <div key={p.firestoreId} className="bg-white p-8 rounded-3xl border border-pink-50 flex justify-between items-center shadow-sm hover:shadow-md transition-shadow group">
               <div>
                 <div className="flex items-center gap-2 mb-1">
                   <p className="font-black text-gray-800 text-lg">{p.name}</p>
                   {p.endDate && new Date(p.endDate) < new Date() && (
                     <span className="bg-gray-100 text-gray-400 text-[10px] font-black px-2 py-0.5 rounded-lg uppercase">Expired</span>
                   )}
                 </div>
                 <div className="flex items-center gap-2 text-xs text-gray-400 font-bold uppercase">
                   <span>{products.find(x => x.id === p.productId)?.name || '알 수 없음'}</span>
                   <span>•</span>
                   <div className="flex items-center gap-1">
                     <Calendar size={12}/>
                     <span>{p.startDate} ~ {p.endDate || '무기한'}</span>
                   </div>
                 </div>
               </div>
               <div className="flex items-center gap-6">
                 <p className="text-2xl font-black text-pink-600">
                   -{Number(p.discountAmount).toLocaleString()}원
                 </p>
                 <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                   <button 
                     onClick={() => openModal('promo', p)} 
                     className="p-3 bg-gray-50 rounded-xl text-gray-400 hover:text-indigo-600 shadow-sm"
                     title="수정"
                   >
                     <Edit2 size={18}/>
                   </button>
                   <button 
                     onClick={() => deleteItem('promo', p.firestoreId)} 
                     className="p-3 bg-gray-50 rounded-xl text-gray-400 hover:text-red-500 shadow-sm"
                     title="캠페인 삭제"
                   >
                     <Trash2 size={18}/>
                   </button>
                 </div>
               </div>
            </div>
          ))}
          {promotions.length === 0 && (
            <div className="col-span-full py-10 text-center text-gray-400 text-xs font-bold">
              등록된 프로모션 캠페인이 없습니다.
            </div>
          )}
       </div>

    </div>
  );
}
