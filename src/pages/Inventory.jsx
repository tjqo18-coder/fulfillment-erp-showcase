import React, { useState } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import * as XLSX from 'xlsx';
import { addDoc, deleteDoc, doc } from 'firebase/firestore';
import { getStockStatus, getInboundActuals } from '../utils/cjApi';
import { 
  RotateCcw, AlertTriangle, CheckCircle2, 
  Warehouse, Truck, ChevronRight, Edit2, Trash2, Download, Package, RefreshCw,
  CopyX, X
} from 'lucide-react';

/**
 * 계층형 재고 및 보관료 정산 화면 컴포넌트
 * @param {Object} props
 * @param {Array} props.hierarchicalInventory - 계층형으로 가공된 재고 및 보관료 배열
 * @param {Array} props.products - 상품 마스터 배열
 * @param {Array} props.vendors - 파트너사 마스터 배열
 * @param {Function} props.openModal - 데이터 수정용 공통 모달 열기 함수
 * @param {Function} props.deleteItem - 데이터 삭제 함수
 * @param {Function} props.getCollectionRef - Firestore 컬렉션 참조 함수
 */
export default function Inventory({ 
  hierarchicalInventory = [], 
  products = [], 
  vendors = [], 
  openModal, 
  deleteItem,
  getCollectionRef,
  cjSettings,
  inbounds = [],
  dateRange = { from: '', to: '' }
}) {
  // 신규 입고 등록을 위한 폼 상태
  const [newInbound, setNewInbound] = useState({ 
    date: new Date().toISOString().split('T')[0], 
    productId: '', 
    vendorId: '', 
    quantity: '',
    fcName: '',
    inboundNumber: '',
    inboundType: '정상입고'
  });
  
  // 아코디언(펼침/접힘) UI 상태 관리를 위한 Set
  const [expandedProductIds, setExpandedProductIds] = useState(new Set());
  
  // 엑셀 업로드 진행률 상태
  const [uploadProgress, setUploadProgress] = useState(null);
  
  // 마지막 업로드 시간 기록
  const [lastUploadDate, setLastUploadDate] = useState(localStorage.getItem('last_inventory_upload') || null);

  // CJ 재고 대조 데이터를 저장할 상태
  const [cjStockData, setCjStockData] = useState({});
  const [isSyncingCj, setIsSyncingCj] = useState(false);

  // 🔍 중복 데이터 검사 및 일괄 정리 관련 상태
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [isDeletingDuplicates, setIsDeletingDuplicates] = useState(false);

  // 입고 승인(등록) 핸들러
  const handleAddInbound = async () => {
    if (!newInbound.productId || !newInbound.quantity) {
      alert("상품과 수량을 입력해 주세요.");
      return;
    }

    const pQty = Number(newInbound.quantity);
    const targetVendorId = newInbound.vendorId || (vendors[0]?.id || '');
    const dateStr = newInbound.date;

    // 단건 등록 시 중복 여부 사전 확인
    const isDuplicate = inbounds.some(ex => 
      ex.productId === newInbound.productId &&
      ex.date === dateStr &&
      Number(ex.quantity) === pQty &&
      (ex.vendorId === targetVendorId || !newInbound.vendorId) &&
      (newInbound.inboundNumber ? (ex.inboundNumber || '').trim() === newInbound.inboundNumber.trim() : true)
    );

    if (isDuplicate) {
      const confirmAdd = window.confirm(
        "⚠️ 동일한 날짜, 상품, 수량(및 입고번호)의 입고 내역이 이미 존재합니다.\n그래도 중복으로 등록하시겠습니까?"
      );
      if (!confirmAdd) return;
    }
    
    try {
      await addDoc(getCollectionRef('inbounds'), { 
        ...newInbound, 
        vendorId: targetVendorId,
        quantity: pQty 
      });
      // 등록 완료 후 수량 및 선택 입력값 초기화
      setNewInbound({ ...newInbound, quantity: '', fcName: '', inboundNumber: '', inboundType: '정상입고' });
    } catch (error) {
      console.error("입고 등록 실패:", error);
      alert("입고 등록 중 오류가 발생했습니다.");
    }
  };

  // 🔍 전체 입고 데이터 중복 검사 로직
  const scanDuplicates = () => {
    const map = {};
    inbounds.forEach(item => {
      const key = `${item.date || ''}_${item.productId || ''}_${item.vendorId || ''}_${item.quantity || 0}_${(item.inboundNumber || '').trim()}`;
      if (!map[key]) map[key] = [];
      map[key].push(item);
    });

    const dupes = [];
    Object.entries(map).forEach(([key, items]) => {
      if (items.length > 1) {
        const original = items[0];
        const duplicatesToDelete = items.slice(1);
        
        const product = products.find(p => p.id === original.productId);
        const vendor = vendors.find(v => v.id === original.vendorId);

        dupes.push({
          key,
          original,
          duplicatesToDelete,
          productName: product?.name || original.productId,
          vendorName: vendor?.name || original.vendorId,
          date: original.date,
          quantity: original.quantity,
          totalCount: items.length,
          deleteCount: duplicatesToDelete.length
        });
      }
    });

    setDuplicateGroups(dupes);
    setDuplicateModalOpen(true);
  };

  // 🗑️ 중복 데이터 일괄 삭제 핸들러
  const handleBulkDeleteDuplicates = async () => {
    if (duplicateGroups.length === 0) return;
    
    const totalToDelete = duplicateGroups.reduce((sum, g) => sum + g.duplicatesToDelete.length, 0);
    const confirmDelete = window.confirm(`총 ${duplicateGroups.length}개 항목 그룹에서 ${totalToDelete}개의 중복 입고 데이터를 일괄 삭제하시겠습니까?\n(원본 1건만 보존되고 중복건이 전량 삭제됩니다.)`);
    if (!confirmDelete) return;

    try {
      setIsDeletingDuplicates(true);
      let deleted = 0;

      for (const group of duplicateGroups) {
        for (const dupItem of group.duplicatesToDelete) {
          const docId = dupItem.firestoreId || dupItem.id;
          if (docId) {
            await deleteDoc(doc(getCollectionRef('inbounds'), docId));
            deleted++;
          }
        }
      }

      alert(`성공적으로 중복 입고 데이터 ${deleted}건을 일괄 삭제했습니다.`);
      setDuplicateModalOpen(false);
      setDuplicateGroups([]);
    } catch (err) {
      console.error("중복 삭제 중 오류:", err);
      alert("중복 데이터 삭제 중 오류가 발생했습니다.");
    } finally {
      setIsDeletingDuplicates(false);
    }
  };

  const handleInboundExcelUpload = async (e) => {
    const file = e.target.files[0];
    const xlsxLib = XLSX || window.XLSX;
    if (!file) return;
    if (!xlsxLib) {
      alert("엑셀 처리 라이브러리를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = xlsxLib.read(bstr, { type: 'binary', cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = xlsxLib.utils.sheet_to_json(ws, { header: 1 });
        
        if (rows.length < 1) { alert("엑셀 데이터가 없습니다."); return; }

        let headerIdx = -1;
        for (let i = 0; i < Math.min(rows.length, 10); i++) {
          const rowStr = JSON.stringify(rows[i]);
          if (rowStr.includes("품목코드")) { headerIdx = i; break; }
        }

        if (headerIdx === -1) {
          alert(`'품목코드' 컬럼을 찾을 수 없습니다. 상단 10줄 이내에 제목이 있는지 확인해 주세요.`);
          return;
        }

        const headers = rows[headerIdx].map(h => String(h || "").replace(/\s/g, ""));
        const dataRows = rows.slice(headerIdx + 1);

        const findIdx = (names) => {
          for (const name of names) {
            const idx = headers.indexOf(name.replace(/\s/g, ""));
            if (idx !== -1) return idx;
          }
          return -1;
        };

        const idxProductId = findIdx(["품목코드", "상품코드"]);
        const idxDate = findIdx(["입고일자", "일자"]);
        const idxQty = findIdx(["입고확정수량(정상)", "입고수량", "수량"]);
        const idxFc = findIdx(["FC명", "창고명"]);
        const idxNum = findIdx(["입고번호", "관리번호"]);

        if (idxProductId === -1 || idxQty === -1) {
          alert(`필수 항목(품목코드, 입고수량)을 찾을 수 없습니다. 인식된 항목: ${headers.join(", ")}`);
          return;
        }

        let success = 0, skip = 0;

        // 기존 입고 내역 (이미 구독 중인 inbounds prop 활용 → getDocs 제거로 Firestore Read 절감)
        const existingInbounds = [...inbounds];
        
        setUploadProgress({ current: 0, total: dataRows.length });

        for (let i = 0; i < dataRows.length; i++) {
          const row = dataRows[i];
          
          if (i % 2 === 0) {
            setUploadProgress({ current: i, total: dataRows.length });
            await new Promise(resolve => setTimeout(resolve, 0));
          }

          if (!row || row.length === 0 || !row[idxProductId]) continue;

          const pCode = String(row[idxProductId] || "").trim();
          const pQty = Number(row[idxQty] || 0);
          const pDateRaw = row[idxDate];
          const pFc = String(row[idxFc] || "").trim();
          const pNum = String(row[idxNum] || "").trim();

          const product = products.find(p => String(p.id).trim() === pCode);
          if (!product || pQty <= 0) { skip++; continue; }

          let dateStr = new Date().toISOString().split('T')[0];
          if (pDateRaw) {
            const d = new Date(pDateRaw);
            if (!isNaN(d.getTime())) dateStr = d.toISOString().split('T')[0];
          }

          const targetVendorId = newInbound.vendorId || (vendors[0]?.id || '');

          // 중복 검사
          const isDuplicate = existingInbounds.some(ex => 
            ex.productId === product.id &&
            ex.date === dateStr &&
            Number(ex.quantity) === pQty &&
            (ex.fcName || '').trim() === pFc &&
            (ex.inboundNumber || '').trim() === pNum &&
            ex.vendorId === targetVendorId
          );

          if (isDuplicate) {
            skip++;
            continue;
          }

          const newDocData = {
            date: dateStr,
            productId: product.id,
            vendorId: targetVendorId,
            quantity: pQty,
            fcName: pFc,
            inboundNumber: pNum,
            inboundType: '정상입고'
          };

          await addDoc(getCollectionRef('inbounds'), newDocData);
          existingInbounds.push(newDocData); // 업로드 중 발생한 파일 내부 중복도 건너뛰기
          success++;
        }
        
        // 마지막 업로드 시간 기록
        const now = new Date().toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
        localStorage.setItem('last_inventory_upload', now);
        setLastUploadDate(now);

        alert(`업로드 완료! (성공: ${success}건, 건너뜀: ${skip}건)`);
      } catch (err) { 
        console.error("엑셀 업로드 실패:", err); 
        alert("파일 처리 중 오류가 발생했습니다."); 
      } finally {
        setUploadProgress(null);
        e.target.value = null;
      }
    };
    reader.readAsBinaryString(file);
  };

  /** ──────── CJ 실시간 재고 대조 로직 ──────── */
  const handleCjStockReconciliation = async () => {
    if (!cjSettings || !cjSettings.apiId) {
      alert("어드민 계정에서 CJ API 설정 정보를 먼저 등록해 주세요.");
      return;
    }

    try {
      setIsSyncingCj(true);
      // 현재 리스트에 있는 모든 상품 코드 추출
      const itemCodes = hierarchicalInventory.map(p => p.productId);
      
      if (itemCodes.length === 0) {
        alert("대조할 상품이 없습니다.");
        return;
      }

      // CJ API 호출 (최대 100건씩 끊어서 호출해야 할수도 있으나 우선 전체 호출 시도)
      const response = await getStockStatus(cjSettings, itemCodes);
      
      if (!response.ITEMLIST || response.ITEMLIST.length === 0) {
        alert("CJ로부터 조회된 재고 정보가 없습니다.");
        return;
      }

      // 결과 매핑 { ITEM_CD: FREE_QTY }
      const stockMap = {};
      response.ITEMLIST.forEach(item => {
        stockMap[item.ITEM_CD] = Number(item.FREE_QTY || 0);
      });

      setCjStockData(stockMap);
      alert("CJ 실재고 데이터를 성공적으로 가져왔습니다.\n리스트에서 전산 재고와 대조 결과를 확인하세요.");
    } catch (err) {
      console.error("CJ 재고 조회 오류:", err);
      alert(`재고 조회 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setIsSyncingCj(false);
    }
  };

  /** ──────── CJ API 입고 동기화 ──────── */
  const handleCjInboundSync = async () => {
    if (!cjSettings || !cjSettings.apiId) {
      alert("어드민 계정에서 CJ API 설정 정보를 먼저 등록해 주세요.");
      return;
    }
    if (!dateRange.from || !dateRange.to) {
      alert("상단 기간 필터를 설정해 주세요. (조회 기간 기준 동기화)");
      return;
    }

    const start = dateRange.from.replace(/-/g, '');
    const end = dateRange.to.replace(/-/g, '');

    try {
      setUploadProgress({ current: 0, total: 100 });
      const response = await getInboundActuals(cjSettings, start, end);
      
      const syncList = response.INB_H || [];
      if (syncList.length === 0) {
        alert("해당 기간의 CJ 입고 확정 실적이 없습니다.");
        return;
      }

      let success = 0;
      let skip = 0;

      for (let i = 0; i < syncList.length; i++) {
        const header = syncList[i];
        const items = header.ITEMLIST || [];
        
        for (const item of items) {
          setUploadProgress({ current: i, total: syncList.length });

          const pId = String(item.ITEM_CD || '').trim();
          const pQty = Number(item.CONFIRM_QTY || 0);
          const pDate = `${header.INB_DATE.slice(0,4)}-${header.INB_DATE.slice(4,6)}-${header.INB_DATE.slice(6,8)}`;
          const pNum = String(header.CUSTR_PO_NO || header.INB_NO || '').trim();
          const pFc = String(header.WH_NM || '').trim();
          
          const product = products.find(p => p.id === pId);
          const targetVendorId = cjSettings.whCd || (vendors[0]?.id || '');

          if (!product || pQty <= 0) {
             skip++;
             continue;
          }

          // 중복 체크
          const isDuplicate = inbounds.some(ex => 
            ex.productId === product.id &&
            ex.date === pDate &&
            Number(ex.quantity) === pQty &&
            (ex.inboundNumber || '').trim() === pNum &&
            ex.vendorId === targetVendorId
          );

          if (isDuplicate) {
            skip++;
            continue;
          }

          const newDocData = {
            date: pDate,
            productId: product.id,
            vendorId: targetVendorId,
            quantity: pQty,
            fcName: pFc,
            inboundNumber: pNum,
            inboundType: 'CJ입고연동'
          };

          await addDoc(getCollectionRef('inbounds'), newDocData);
          success++;
        }
      }

      alert(`CJ 입고 동기화 완료!\n(신규: ${success}건, 건너뜀: ${skip}건)`);
      
      const now = new Date().toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      localStorage.setItem('last_inventory_upload', now);
      setLastUploadDate(now);
    } catch (err) {
      console.error("CJ 입고 동기화 오류:", err);
      alert(`입고 동기화 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setUploadProgress(null);
    }
  };

  // 아코디언 토글 핸들러
  const toggleAccordion = (productId) => {
    const newExpanded = new Set(expandedProductIds);
    if (newExpanded.has(productId)) {
      newExpanded.delete(productId);
    } else {
      newExpanded.add(productId);
    }
    setExpandedProductIds(newExpanded);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-gray-900">
      
      {/* 상단 타이틀 */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0 mb-6">
        <h2 className="text-xl md:text-2xl font-black text-gray-800 flex items-center gap-3">
          <Warehouse size={24} className="text-indigo-600" /> 재고 및 보관료 현황
        </h2>
        <div className="flex flex-col items-start md:items-end gap-1 w-full md:w-auto">
          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            <button 
              type="button"
              onClick={scanDuplicates} 
              className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-5 py-3 rounded-2xl font-black text-xs shadow-lg active:scale-95 transition-all whitespace-nowrap"
              title="중복 입고 데이터 검사 및 일괄 정리"
            >
              <CopyX size={16} /> 중복 데이터 검사
            </button>
            <input type="file" accept=".xlsx, .xls" onChange={handleInboundExcelUpload} id="inbound-excel" className="hidden" />
            {uploadProgress ? (
              <div className="flex items-center gap-3 bg-indigo-50 px-5 py-3 rounded-2xl border border-indigo-100 shadow-sm w-48">
                <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                  <div className="bg-indigo-600 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.max(5, Math.round((uploadProgress.current / uploadProgress.total) * 100))}%` }}></div>
                </div>
                <span className="text-[10px] font-black text-indigo-600 min-w-[28px] text-right">{Math.round((uploadProgress.current / uploadProgress.total) * 100)}%</span>
              </div>
            ) : (
              <label htmlFor="inbound-excel" className="flex items-center gap-2 bg-indigo-900 text-white px-5 py-3 rounded-2xl font-black text-xs hover:bg-black shadow-lg cursor-pointer active:scale-95 transition-all whitespace-nowrap">
                <Download size={16} className="rotate-180" /> 입고 실적 일괄 등록 (.xlsx)
              </label>
            )}
          </div>
          {!uploadProgress && (
            <div className="flex flex-col items-end w-full">
              <span className="text-[9px] font-bold text-gray-400 mt-1.5">(eflexs-입고/반품관리-입고-입고실적현황-엑셀다운로드)</span>
              {lastUploadDate && <span className="text-[9px] font-black text-indigo-400 mt-0.5 whitespace-nowrap">마지막 업로드: {lastUploadDate}</span>}
            </div>
          )}
        </div>
      </div>
      
      {/* 신규 입고 등록 폼 */}
      <div className="bg-white dark:bg-gray-800/60 p-8 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="text-[10px] font-black text-gray-400 block mb-2 uppercase tracking-widest">Inbound Date (입고일자)</label>
            <input type="date" className="w-full bg-gray-50 rounded-2xl p-4 text-sm font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.date} onChange={e => setNewInbound({...newInbound, date: e.target.value})} />
          </div>
          <div>
            <label className="text-[10px] font-black text-gray-400 block mb-2 uppercase tracking-widest">Warehouse (입고거점)</label>
            <select className="w-full bg-gray-50 rounded-2xl p-4 text-sm font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.vendorId} onChange={e => setNewInbound({...newInbound, vendorId: e.target.value})}>
              <option value="">선택</option>
              {vendors.map(v => <option key={v.firestoreId} value={v.id}>{v.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-gray-400 block mb-2 uppercase tracking-widest">Product (상품명)</label>
            <select className="w-full bg-gray-50 rounded-2xl p-4 text-sm font-bold shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.productId} onChange={e => setNewInbound({...newInbound, productId: e.target.value})}>
              <option value="">선택</option>
              {products.map(p => <option key={p.firestoreId} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-gray-400 block mb-2 uppercase tracking-widest">Qty (수량)</label>
            <input type="number" className="w-full bg-gray-50 rounded-2xl p-4 text-sm font-black shadow-inner outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.quantity} onChange={e => setNewInbound({...newInbound, quantity: e.target.value})} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end pt-4 border-t border-gray-50 border-dashed">
          <div>
            <label className="text-[10px] font-black text-indigo-400 block mb-2 uppercase tracking-widest">FC명 (선택)</label>
            <input type="text" placeholder="예: 양주FC" className="w-full bg-indigo-50/30 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.fcName} onChange={e => setNewInbound({...newInbound, fcName: e.target.value})} />
          </div>
          <div>
            <label className="text-[10px] font-black text-indigo-400 block mb-2 uppercase tracking-widest">입고번호 (선택)</label>
            <input type="text" placeholder="예: INB-2024-001" className="w-full bg-indigo-50/30 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.inboundNumber} onChange={e => setNewInbound({...newInbound, inboundNumber: e.target.value})} />
          </div>
          <div>
            <label className="text-[10px] font-black text-indigo-400 block mb-2 uppercase tracking-widest">입고유형 (선택)</label>
            <select className="w-full bg-indigo-50/30 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500" value={newInbound.inboundType} onChange={e => setNewInbound({...newInbound, inboundType: e.target.value})}>
              <option value="정상입고">정상입고</option>
              <option value="회수반품">회수반품</option>
              <option value="거점이관">거점이관</option>
              <option value="기타">기타</option>
            </select>
          </div>
          <button disabled={!newInbound.productId || !newInbound.quantity} onClick={handleAddInbound} className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black shadow-xl disabled:opacity-50 hover:bg-indigo-700 transition-all active:scale-95 h-[54px]">
            입고 승인
          </button>
        </div>
      </div>
      
      {/* 계층형 재고 리스트 영역 */}
      <div className="space-y-4">
        {hierarchicalInventory.length === 0 && (
          <div className="p-10 text-center text-gray-400 text-sm font-bold bg-white rounded-2xl border border-gray-100">
            등록된 재고 데이터가 없습니다.
          </div>
        )}
        
        {hierarchicalInventory.map(p => {
          const isEx = expandedProductIds.has(p.productId);
          
          return (
            <div 
              key={p.productId} 
              className={`bg-white dark:bg-gray-800/60 border rounded-2xl overflow-hidden transition-all duration-300 ${isEx ? 'shadow-2xl ring-2 ring-indigo-50 dark:ring-indigo-900/30 border-indigo-100 dark:border-indigo-700/50' : 'border-gray-100 dark:border-gray-700 shadow-sm'}`}
            >
              {/* 아코디언 헤더 (상품별 요약) - 반응형 미니카드 그리드 렌더링 */}
              <div 
                onClick={() => toggleAccordion(p.productId)} 
                className="p-5 md:p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 cursor-pointer group relative hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
              >
                {/* 1. 상품 아이콘 및 상품명/ID */}
                <div className="flex items-center gap-4 min-w-0 flex-1 w-full lg:w-auto pr-10 lg:pr-0">
                  <div className={`w-12 h-12 md:w-13 md:h-13 rounded-2xl flex items-center justify-center transition-all shrink-0 ${isEx ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20' : 'bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-300'}`}>
                    <Package size={22} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-base md:text-lg font-black text-slate-800 dark:text-white leading-tight truncate group-hover:text-indigo-600 transition-colors">{p.productName}</h4>
                    <p className="text-[10px] text-slate-400 font-mono tracking-widest mt-1 uppercase">ID: {p.productId}</p>
                  </div>
                </div>
                
                {/* 2. 입출고 및 재고 상태 미니 태그 뱃지 파이프라인 */}
                <div className="flex flex-wrap items-center gap-2 md:gap-3 w-full lg:w-auto justify-start lg:justify-end">
                  <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-black text-slate-400 uppercase">총 입고</span>
                    <span className="text-sm font-black text-slate-800 dark:text-slate-200">{(p.totalInbound || p.totalStock).toLocaleString()}개</span>
                  </div>

                  <span className="text-slate-300 font-bold hidden sm:inline">-</span>

                  <div className="flex items-center gap-2 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-2 rounded-2xl border border-rose-100/60 dark:border-rose-900/30">
                    <span className="text-[10px] font-black text-rose-400 uppercase">총 출고</span>
                    <span className="text-sm font-black text-rose-500">{(p.totalSold || 0).toLocaleString()}개</span>
                  </div>

                  <span className="text-slate-300 font-bold hidden sm:inline">=</span>

                  <div className="flex items-center gap-2 bg-indigo-50/80 dark:bg-indigo-950/40 px-3.5 py-2 rounded-2xl border border-indigo-100 dark:border-indigo-900/50">
                    <span className="text-[10px] font-black text-indigo-400 uppercase">잔여 재고</span>
                    <span className="text-base font-black text-indigo-600 dark:text-indigo-400">{p.totalStock.toLocaleString()}개</span>
                  </div>

                  {cjStockData[p.productId] !== undefined && (
                    <div className="flex items-center gap-2 bg-amber-50/80 dark:bg-amber-950/40 px-3.5 py-2 rounded-2xl border border-amber-100 dark:border-amber-900/50">
                      <span className="text-[10px] font-black text-amber-500 uppercase flex items-center gap-1">
                        CJ 가용
                        {p.totalStock !== cjStockData[p.productId] ? <AlertTriangle size={12} className="text-amber-500 animate-pulse" /> : <CheckCircle2 size={12} className="text-emerald-500" />}
                      </span>
                      <span className={`text-sm font-black ${p.totalStock !== cjStockData[p.productId] ? 'text-amber-600 underline' : 'text-slate-700 dark:text-slate-300'}`}>
                        {cjStockData[p.productId].toLocaleString()}개
                      </span>
                    </div>
                  )}

                  {/* 3. 누적 보관료 뱃지 */}
                  <div className="flex items-center gap-2 bg-red-50/80 dark:bg-red-950/40 px-3.5 py-2 rounded-2xl border border-red-100 dark:border-red-900/50">
                    <span className="text-[10px] font-black text-red-400 uppercase">누적 보관료</span>
                    <span className="text-base font-black text-red-500">{p.totalFee.toLocaleString()}원</span>
                  </div>

                  <ChevronRight 
                    size={20} 
                    className={`text-slate-400 transition-transform duration-300 ml-1 shrink-0 ${isEx ? 'rotate-90 text-indigo-600' : ''}`}
                  />
                </div>
              </div>
              
              {/* 아코디언 펼침 내용 (거점 및 입고 배치별 상세 내역) */}
              {isEx && (
                <div className="p-8 bg-gray-50/50 dark:bg-gray-900/40 border-t border-gray-50 dark:border-gray-700 animate-in slide-in-from-top-4">
                  {Object.keys(p.vendorDetails).length === 0 && (
                    <p className="text-center text-xs font-bold text-gray-400 py-4">
                      해당 상품의 입고 내역이 없습니다.
                    </p>
                  )}
                  
                  {Object.entries(p.vendorDetails).map(([vId, d]) => (
                    <div key={vId} className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 mb-8 overflow-hidden shadow-sm last:mb-0">
                      <div className="bg-gray-900 p-5 text-white text-xs font-black flex justify-between items-center">
                        <span className="flex items-center gap-2">
                          <Truck size={14} className="text-indigo-400"/> {d.vendorName}
                          <span className="text-[10px] text-gray-400 font-mono font-normal ml-2">
                            (총입고: { (d.vendorInbound || d.vendorStock).toLocaleString() }개 | 출고: { (d.vendorSold || 0).toLocaleString() }개 | 잔여: { d.vendorStock.toLocaleString() }개)
                          </span>
                        </span>
                        <span className="text-[9px] text-gray-400 uppercase">
                          보관기준: {d.storagePolicy} (무료: {d.policyObj?.freeDays || 0}일)
                        </span>
                      </div>
                      
                      <ResponsiveTable minWidth="600px" className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b">
                            <tr>
                              <th className="p-4 md:p-5 whitespace-nowrap">입고일자</th>
                              <th className="p-4 md:p-5 text-center whitespace-nowrap">경과</th>
                              <th className="p-4 md:p-5 text-center text-red-500 whitespace-nowrap">과금일수</th>
                              <th className="p-4 md:p-5 text-right whitespace-nowrap">최초 입고 수량</th>
                              <th className="p-4 md:p-5 text-right whitespace-nowrap">잔여 재고</th>
                              <th className="p-4 md:p-5 text-right whitespace-nowrap">누적 보관료</th>
                              <th className="p-4 md:p-5 text-center whitespace-nowrap">작업</th>
                            </tr>
                          </thead>
                        <tbody className="divide-y divide-gray-50">
                          {d.batches.map(b => (
                            <tr 
                              key={b.firestoreId} 
                              className={b.remainingQty === 0 ? 'opacity-30 grayscale italic bg-gray-50/20' : 'hover:bg-indigo-50/5 transition-colors'}
                            >
                              <td className="p-5">
                                <span className="font-mono font-bold text-gray-700 block">{b.date}</span>
                                {(b.fcName || b.inboundNumber || b.inboundType) && (
                                  <span className="text-[9px] text-indigo-400 font-bold mt-1 block">
                                    {b.fcName && `[FC: ${b.fcName}] `}
                                    {b.inboundNumber && `[No: ${b.inboundNumber}] `}
                                    {b.inboundType && `[${b.inboundType}]`}
                                  </span>
                                )}
                              </td>
                              <td className="p-5 text-center font-black text-gray-500">{b.storedDays}일차</td>
                              <td className="p-5 text-center font-black text-red-500">
                                {Math.max(0, b.storedDays - (d.policyObj?.freeDays || 0))}일
                              </td>
                              <td className="p-5 text-right font-black text-gray-700 dark:text-gray-200">
                                {Number(b.quantity || 0).toLocaleString()}개
                              </td>
                              <td className="p-5 text-right font-black text-indigo-600">
                                {Number(b.remainingQty || 0).toLocaleString()}개
                              </td>
                              <td className="p-5 text-right font-black text-red-500">
                                {b.accruedFee.toLocaleString()}원
                              </td>
                              <td className="p-5 text-center flex justify-center gap-2">
                                <button 
                                  onClick={() => openModal('inbound', b)} 
                                  className="text-blue-500 p-1.5 hover:bg-blue-50 rounded-lg transition-colors"
                                  title="수정"
                                >
                                  <Edit2 size={14}/>
                                </button>
                                <button 
                                  onClick={() => deleteItem('inbound', b.firestoreId)} 
                                  className="text-red-500 p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                                  title="삭제"
                                >
                                  <Trash2 size={14}/>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </ResponsiveTable>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* 🔍 중복 입고 데이터 검사 및 일괄 정리 모달 */}
      {duplicateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CopyX className="text-amber-500" size={24} />
                  중복 입고 데이터 검사 및 일괄 정리
                </h3>
                <p className="text-xs text-slate-500 font-bold mt-1">
                  동일 일자, 상품코드, 입고거점, 수량의 중복 데이터를 감지했습니다.
                </p>
              </div>
              <button 
                onClick={() => setDuplicateModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-1">
              {duplicateGroups.length === 0 ? (
                <div className="py-16 text-center text-slate-400">
                  <CheckCircle2 size={48} className="mx-auto text-emerald-500 mb-3" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">중복 입고 데이터가 없습니다!</p>
                  <p className="text-xs mt-1">모든 입고 실적 데이터가 정상 상태입니다.</p>
                </div>
              ) : (
                duplicateGroups.map((group, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500 text-white">{group.date}</span>
                        <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">{group.productName}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-500">
                        거점: {group.vendorName} | 수량: {group.quantity}개
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-black text-rose-600 block">
                        중복 {group.totalCount}건 발생
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        (원본 1건 보존 / {group.deleteCount}건 삭제 예정)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {duplicateGroups.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center gap-4">
                <p className="text-xs font-bold text-slate-500">
                  총 <span className="text-amber-600 font-black">{duplicateGroups.length}</span>개 그룹 중 <span className="text-rose-600 font-black">{duplicateGroups.reduce((sum, g) => sum + g.duplicatesToDelete.length, 0)}</span>건 삭제 대상
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setDuplicateModalOpen(false)}
                    className="px-5 py-3 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    취소
                  </button>
                  <button
                    onClick={handleBulkDeleteDuplicates}
                    disabled={isDeletingDuplicates}
                    className="px-6 py-3 rounded-2xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20 active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                    <span>{isDeletingDuplicates ? '삭제 중...' : '중복 데이터 일괄 삭제'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
