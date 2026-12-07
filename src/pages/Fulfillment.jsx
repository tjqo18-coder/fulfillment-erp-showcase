import React, { useState } from 'react';
import { Building2, Truck, Layers, Trash2, PlusCircle, Edit2 } from 'lucide-react';
import { addDoc } from 'firebase/firestore';

/**
 * 풀필먼트 및 카테고리 마스터 관리 화면 컴포넌트
 * @param {Object} props
 * @param {Array} props.vendors - 파트너사(벤더) 마스터 배열
 * @param {Array} props.categories - 항목 카테고리 배열
 * @param {Array} props.costMaster - 세부 단가(비용) 마스터 배열
 * @param {Function} props.openModal - 데이터 추가/수정용 공통 모달 열기 함수
 * @param {Function} props.deleteItem - 데이터 삭제 함수 (Firestore 연동)
 * @param {Function} props.getCollectionRef - Firestore 컬렉션 참조 함수
 */
export default function Fulfillment({ 
  vendors = [], 
  categories = [], 
  costMaster = [], 
  openModal, 
  deleteItem, 
  getCollectionRef 
}) {
  // 컴포넌트 내부에서만 사용하는 폼 입력 상태 (로컬 상태)
  const [newVendorInput, setNewVendorInput] = useState({ id: '', name: '' });
  const [newCategoryName, setNewCategoryName] = useState('');

  // 새로운 업체(벤더) 등록 핸들러
  const handleAddVendor = async () => {
    const vId = (newVendorInput.id || '').trim();
    const vName = (newVendorInput.name || '').trim();
    if (!vId || !vName) return;

    // 중복 체크
    if (vendors.some(v => v.id === vId || v.name === vName)) {
      alert('이미 등록된 업체 ID 또는 이름입니다.');
      return;
    }

    try {
      await addDoc(getCollectionRef('vendors'), { id: vId, name: vName });
      setNewVendorInput({ id: '', name: '' }); // 입력 후 폼 초기화
    } catch (error) {
      console.error("업체 등록 실패:", error);
    }
  };

  // 새로운 카테고리 등록 핸들러
  const handleAddCategory = async () => {
    const name = (newCategoryName || '').trim();
    if (!name) return;

    // 중복 체크
    if (categories.some(cat => cat.name === name)) {
      alert('이미 존재하는 카테고리 이름입니다.');
      return;
    }

    try {
      await addDoc(getCollectionRef('categories'), { name });
      setNewCategoryName(''); // 입력 후 폼 초기화
    } catch (error) {
      console.error("카테고리 등록 실패:", error);
    }
  };

  // 기존 중복 데이터 자동 정리 핸들러
  const handleCleanupDuplicates = async () => {
    const seen = new Set();
    const duplicates = [];
    
    categories.forEach(cat => {
      if (seen.has(cat.name)) {
        duplicates.push(cat);
      } else {
        seen.add(cat.name);
      }
    });

    if (duplicates.length === 0) {
      alert("중복된 카테고리가 없습니다.");
      return;
    }

    if (window.confirm(`총 ${duplicates.length}개의 중복 카테고리를 삭제하시겠습니까?`)) {
      try {
        for (const cat of duplicates) {
          await deleteItem('category', cat.firestoreId);
        }
        alert("중복 데이터가 모두 정리되었습니다.");
      } catch (error) {
        console.error("중복 정리 실패:", error);
        alert("일부 데이터를 삭제하지 못했습니다.");
      }
    }
  };

  // UI 표시용 유니크 카테고리 리스트
  const uniqueCategories = categories.reduce((acc, current) => {
    if (!acc.some(item => item.name === current.name)) {
      acc.push(current);
    }
    return acc;
  }, []);

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Building2 size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                FULFILLMENT CONTRACT & COST MASTER
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {vendors.length}개 거점 / {costMaster.length}개 계약단가
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              풀필먼트 서비스 단가 및 카테고리 관리
            </h1>
          </div>
        </div>

        <button 
          onClick={handleCleanupDuplicates}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs border border-slate-700 shadow-sm transition-all"
        >
          <span>중복 카테고리 정리</span>
        </button>
      </div>
      
      {/* 상단 1단: 업체 등록 및 카테고리 관리 카드 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* 1-1. 업체 마스터 관리 */}
        <div className="bg-white p-8 rounded-2xl border border-indigo-100 shadow-sm">
          <h3 className="text-xs font-black text-gray-400 uppercase mb-4 flex items-center gap-2 tracking-widest">
            <Truck size={16} /> 업체 마스터
          </h3>
          <div className="flex gap-4 items-end mb-6">
            <div className="flex-1">
              <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block">ID</label>
              <input 
                className="w-full bg-gray-50 border-none rounded-xl p-3 text-xs font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                value={newVendorInput.id} 
                onChange={e => setNewVendorInput({ ...newVendorInput, id: e.target.value })} 
                placeholder="V_CJ" 
              />
            </div>
            <div className="flex-1">
              <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block">Name</label>
              <input 
                className="w-full bg-gray-50 border-none rounded-xl p-3 text-xs font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                value={newVendorInput.name} 
                onChange={e => setNewVendorInput({ ...newVendorInput, name: e.target.value })} 
                placeholder="CJ대한통운" 
              />
            </div>
            <button 
              disabled={!newVendorInput.id || !newVendorInput.name} 
              onClick={handleAddVendor} 
              className="bg-gray-900 text-white px-6 py-3 rounded-xl font-black text-xs disabled:opacity-50 hover:bg-black transition-all active:scale-95"
            >
              등록
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {vendors.map(v => (
              <div key={v.firestoreId} className="group flex items-center gap-3 bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl">
                <div>
                  <p className="text-[9px] text-indigo-400 font-mono mb-0.5">#{v.id}</p>
                  <p className="text-xs font-black text-gray-800">{v.name}</p>
                </div>
                <button 
                  onClick={() => deleteItem('vendor', v.firestoreId)} 
                  className="text-gray-300 hover:text-red-500 transition-colors"
                  title="삭제"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
        
        {/* 1-2. 카테고리 마스터 관리 */}
        <div className="bg-white p-8 rounded-2xl border border-indigo-100 shadow-sm">
          <h3 className="text-xs font-black text-gray-400 uppercase mb-4 flex items-center gap-2 tracking-widest">
            <Layers size={16} /> 카테고리 설정
          </h3>
          <div className="flex gap-4 items-end mb-6">
            <div className="flex-1">
              <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block">New Category</label>
              <input 
                className="w-full bg-gray-50 border-none rounded-xl p-3 text-xs font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" 
                value={newCategoryName} 
                onChange={e => setNewCategoryName(e.target.value)} 
                placeholder="새 카테고리 이름" 
                onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
              />
            </div>
            <div className="flex gap-2">
              <button 
                disabled={!newCategoryName} 
                onClick={handleAddCategory} 
                className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-black text-xs disabled:opacity-50 hover:bg-indigo-700 transition-all active:scale-95 whitespace-nowrap"
              >
                추가
              </button>
              {categories.length > uniqueCategories.length && (
                <button 
                  onClick={handleCleanupDuplicates}
                  className="bg-red-50 text-red-600 px-4 py-3 rounded-xl font-black text-xs hover:bg-red-100 transition-all active:scale-95 whitespace-nowrap"
                  title="기존 중복 데이터 자동 삭제"
                >
                  중복 정리
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat, idx) => {
              const isDuplicate = categories.findIndex(c => c.name === cat.name) !== idx;
              return (
                <div key={cat.firestoreId || cat.id} className={`group flex items-center gap-3 border px-4 py-2 rounded-xl transition-all ${isDuplicate ? 'bg-red-50 border-red-200 opacity-60' : 'bg-gray-50 border-gray-200'}`}>
                  <p className={`text-xs font-black ${isDuplicate ? 'text-red-400' : 'text-gray-700'}`}>
                    {cat.name} {isDuplicate && <span className="text-[9px] font-bold">(중복)</span>}
                  </p>
                  {cat.firestoreId && (
                    <button 
                      onClick={() => deleteItem('category', cat.firestoreId)} 
                      className="text-gray-300 hover:text-red-500 transition-colors"
                      title="삭제"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        
      </div>

      {/* 상단 2단: 업체별 상세 단가 설정 카드 (반복 렌더링) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {vendors.map(v => (
          <div key={v.firestoreId} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6 md:p-8 shadow-sm min-h-[460px] max-h-[600px] flex flex-col">
            <p className="font-black text-indigo-700 uppercase text-sm border-b border-gray-100 pb-4 mb-6 flex justify-between items-center">
              <span>{v.name}</span>
              <span className="text-[10px] text-gray-300 font-mono">#{v.id}</span>
            </p>
            
            <div className="flex-1 overflow-y-auto space-y-8 pr-2 custom-scrollbar">
              {uniqueCategories.map(cat => (
                <div key={cat.firestoreId || cat.id} className="space-y-3">
                  <div className="flex justify-between items-center group">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-l-4 border-indigo-500 pl-3 leading-none">
                      {cat.name}
                    </p>
                    <button 
                      onClick={() => openModal('cost', { 
                        vendorId: v.id, 
                        category: cat.name, 
                        id: `C_${Date.now().toString().slice(-4)}`, 
                        name: '', 
                        amount: 0, 
                        unitType: '건당', 
                        freeDays: 0 
                      })} 
                      className="text-indigo-500 opacity-0 group-hover:opacity-100 hover:scale-110 transition-all"
                      title="단가 추가"
                    >
                      <PlusCircle size={16} />
                    </button>
                  </div>
                  
                  <div className="space-y-1.5">
                    {costMaster.filter(c => c.vendorId === v.id && c.category === cat.name).map(item => (
                      <div key={item.firestoreId} className="bg-gray-50 p-3.5 rounded-2xl text-[11px] flex justify-between items-center border border-transparent hover:border-indigo-100 hover:bg-white group transition-all">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-bold text-gray-800 text-xs">{item.name}</span>
                          <span className="text-[8px] text-gray-400 font-mono uppercase">
                            {item.unitType}
                            {item.category === '보관' || item.name.includes('보관') ? ` (무료:${item.freeDays}일)` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <b className="text-indigo-600 font-black">{Number(item.amount).toLocaleString()}원</b>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button 
                              onClick={() => openModal('cost', item)} 
                              className="text-blue-400 hover:bg-blue-50 p-1.5 rounded-lg transition-colors"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button 
                              onClick={() => deleteItem('cost', item.firestoreId)} 
                              className="text-red-400 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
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
