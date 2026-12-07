import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { ShoppingCart, RotateCcw, Timer, Edit2, Trash2, User, AlertCircle, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, DollarSign, Download, Warehouse, Search, Layers, CopyX, X, CheckCircle2 } from 'lucide-react';
import { addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { getOutboundActuals, getReturnActuals, getParcelTracking } from '../utils/cjApi';

/**
 * 엑셀 추출 유틸리티
 */
const exportOrdersToExcel = (processedOrders, products, vendors) => {
  const xlsxLib = XLSX || window.XLSX;
  if (!xlsxLib) {
    alert("엑셀 모듈을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const excelData = processedOrders.map(o => {
    const product = products.find(p => p.id === o.productId);
    const vendor = vendors.find(v => v.id === o.vendorId);
    return {
      '거래일자': o.date,
      '구분': o.type,
      '상품명': product?.name || '정보 없음',
      'SKU ID': o.productId,
      '판매처(업체)': vendor?.name || '-',
      '수량': o.type === '반품' ? -Number(o.quantity) : Number(o.quantity),
      '매출액(환불액)': o.revenue,
      '물류비/수수료': o.fulfillmentCost,
      '최종 순이익': o.margin,
      '반품자/반출처': o.returnerName || '-',
      '반품/반출사유': o.type === '반출' ? (o.returnReasonDetail || '-') : (o.returnReasonType === '기타' ? o.returnReasonDetail : (o.returnReasonType || '-'))
    };
  });
  const worksheet = xlsxLib.utils.json_to_sheet(excelData);
  const workbook = xlsxLib.utils.book_new();
  xlsxLib.utils.book_append_sheet(workbook, worksheet, "주문매출내역");
  xlsxLib.writeFile(workbook, `Order_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
};

export default function Orders({ 
  processedOrders = [], 
  products = [], 
  vendors = [], 
  costMaster = [], 
  orderCosts = [], 
  hierarchicalInventory = [], // 보관료 연동을 위해 추가
  promotions = [], 
  openModal, 
  deleteItem,
  getCollectionRef,
  dateRange = { from: '', to: '' },
  cjSettings
}) {
  const [newOrder, setNewOrder] = useState({ 
    type: '판매', date: new Date().toISOString().split('T')[0], 
    productId: '', vendorId: '', quantity: 1, salePrice: '',
    returnerName: '', returnReasonType: '단순변심', returnReasonDetail: ''
  });
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });
  const [uploadProgress, setUploadProgress] = useState(null);
  const [lastUploadDate, setLastUploadDate] = useState(localStorage.getItem('last_orders_upload') || null);

  // 🔍 중복 주문 데이터 검사 관련 상태
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [duplicateOrderGroups, setDuplicateOrderGroups] = useState([]);
  const [isDeletingDuplicates, setIsDeletingDuplicates] = useState(false);

  // ── 페이지네이션 상태 ──
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ── O(1) 룩업 맵: products/vendors 배열이 바뀔 때만 재생성 ──
  const productMap = useMemo(() => Object.fromEntries(products.map(p => [p.id, p])), [products]);
  const vendorMap  = useMemo(() => Object.fromEntries(vendors.map(v => [v.id, v])),  [vendors]);

  /** ── 안전한 날짜 포맷팅 (시차 오류 방지) ── */
  const formatDateSafe = (date) => {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  /** ── 특정 날짜에 해당하는 상품 단가 정보(과거 이력 대조) 가져오기 ── */
  const getHistoricalProductSnapshot = (product, date) => {
    const normalizedDate = formatDateSafe(date);
    if (!product || !product.priceHistory || product.priceHistory.length === 0) return product;

    // 해당 날짜가 포함된 이력 찾기
    const historyEntry = product.priceHistory.find(h => {
      const start = formatDateSafe(h.startDate) || '0000-00-00';
      const end = formatDateSafe(h.endDate) || '9999-12-31';
      return normalizedDate >= start && normalizedDate <= end;
    });

    if (!historyEntry) return product;

    // 이력이 있으면 해당 시점의 정보를 덮어씌운 가상 상품 객체 반환
    return {
      ...product,
      costPrice: historyEntry.costPrice ?? product.costPrice,
      vendorPrices: { ...product.vendorPrices, ...(historyEntry.vendorPrices || {}) },
      vendorSettlementPrices: { ...product.vendorSettlementPrices, ...(historyEntry.vendorSettlementPrices || {}) },
      vendorShippingCosts: { ...product.vendorShippingCosts, ...(historyEntry.vendorShippingCosts || {}) }
    };
  };

  // ── dateRange 필터링 ──────────────────────────────────────────────────
  const rangedOrders = useMemo(() => {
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

  // 검색/정렬/필터 변경 시 페이지 초기화
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, itemsPerPage, dateRange, sortConfig]);

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const createOrderWithCosts = async (data, product, existingOrderId = null) => {
    const isReturn = data.type === '반품';
    const isWithdrawal = data.type === '반출';
    const orderData = { 
      ...data, 
      salePrice: isWithdrawal ? 0 : Number(data.salePrice || 0), 
      quantity: Number(data.quantity),
      snapshotCostPrice: product ? Number(product.costPrice || 0) : 0,
      snapshotVendorPrice: isWithdrawal ? 0 : (product ? Number(product.vendorPrices?.[data.vendorId] || 0) : 0),
      snapshotSettlementPrice: isWithdrawal ? 0 : (product ? Number(product.vendorSettlementPrices?.[data.vendorId] || 0) : 0),
      snapshotShippingCost: product ? Number(product.vendorShippingCosts?.[data.vendorId] || 0) : 0
    };
    if (!isReturn && !isWithdrawal) { 
      delete orderData.returnerName; 
      delete orderData.returnReasonType; 
      delete orderData.returnReasonDetail; 
    }
    
    let orderId;
    if (existingOrderId) {
      // 기존 주문 업데이트
      await updateDoc(doc(getCollectionRef('orders'), existingOrderId), orderData);
      orderId = existingOrderId;
      // 기존 연결된 물류비(orderCosts) 삭제
      const oldCosts = orderCosts.filter(c => c.orderId === existingOrderId);
      for (const c of oldCosts) {
        if (c.firestoreId) await deleteDoc(doc(getCollectionRef('orderCosts'), c.firestoreId));
      }
    } else {
      // 신규 주문 생성
      const orderRef = await addDoc(getCollectionRef('orders'), orderData);
      orderId = orderRef.id;
    }
    
    const autoItems = (product?.defaultCosts?.[data.vendorId] || []).map(cid => {
       const costInfo = costMaster.find(c => c.id === cid || c.firestoreId === cid);
       if (costInfo) {
         if (isWithdrawal) {
            if (costInfo.category.includes('플랫폼') || costInfo.category.includes('수수료') || costInfo.name.includes('수수료') || costInfo.category.includes('반품') || costInfo.name.includes('반품') || costInfo.category.includes('배송') || costInfo.name.includes('배송')) return null;
          } else if (isReturn) {
           if (!costInfo.category.includes('반품') && !costInfo.name.includes('반품')) return null;
         } else {
           if (costInfo.category.includes('반품') || costInfo.name.includes('반품') || costInfo.category.includes('반출') || costInfo.name.includes('반출')) return null;
         }
         return { 
           orderId, 
           costId: cid, 
           quantity: Number(data.quantity),
           snapshotAmount: Number(costInfo.amount || 0),
           snapshotUnitType: costInfo.unitType || '',
           snapshotCategory: costInfo.category || '',
           snapshotName: costInfo.name || ''
         };
       }
       return null;
    }).filter(Boolean);

    if (!isReturn && !isWithdrawal) {
       const promo = promotions.find(p => p.productId === data.productId && (p.vendorId === data.vendorId || p.vendorId === '') && data.date >= p.startDate && (p.endDate === '' || data.date <= p.endDate));
       if (promo) autoItems.push({ orderId, isCoupon: true, name: promo.name, amount: Number(promo.discountAmount), quantity: Number(data.quantity) });
    }
    for (const item of autoItems) { await addDoc(getCollectionRef('orderCosts'), item); }
    return orderId;
  };

  const handleAddOrder = async () => {
    if(!newOrder.productId || !newOrder.vendorId) return;
    const rawProduct = products.find(p => p.id === newOrder.productId);
    if (!rawProduct) return;
    
    // 날짜에 맞는 단가 대조 (타임라인 이력 확인)
    const product = getHistoricalProductSnapshot(rawProduct, newOrder.date);

    try {
      const duplicate = processedOrders.find(o => {
        const pMatch = String(o.productId || '').trim() === String(newOrder.productId || '').trim();
        const isReceiptMatch = newOrder.receiptNumber && o.receiptNumber && String(o.receiptNumber).trim() === String(newOrder.receiptNumber).trim();
        const isTrackingMatch = newOrder.trackingNumber && o.trackingNumber && String(o.trackingNumber).trim() === String(newOrder.trackingNumber).trim();
        return pMatch && (isReceiptMatch || isTrackingMatch);
      });
      await createOrderWithCosts(newOrder, product, duplicate?.firestoreId);
      setNewOrder({ ...newOrder, quantity: 1, salePrice: '', returnerName: '', returnReasonType: '단순변심', returnReasonDetail: '' });
      if (duplicate) alert('동일 거래번호/송장번호가 감지되어 기존 데이터를 성공적으로 업데이트했습니다.');
    } catch (error) { console.error("등록 실패:", error); }
  };

  // 🔍 주문 데이터 중복 스캔 로직 (거래번호/접수번호 또는 송장번호 기준)
  const scanOrderDuplicates = () => {
    const map = {};

    processedOrders.forEach(item => {
      const rNum = String(item.receiptNumber || '').trim();
      const tNum = String(item.trackingNumber || '').trim();
      const pId  = String(item.productId || '').trim();
      const type = String(item.type || '판매').trim();
      const vId  = String(item.vendorId || '').trim();

      // 키 생성 기준: 거래번호가 있거나 송장번호가 있으면 해당 식별자를 교차 매핑
      let key = '';
      if (rNum && tNum) {
        key = `BOTH_${rNum}_${tNum}_${pId}`;
      } else if (rNum) {
        key = `RECEIPT_${rNum}_${pId}_${type}`;
      } else if (tNum) {
        key = `TRACKING_${tNum}_${pId}_${type}`;
      } else {
        key = `FULL_${item.date || ''}_${pId}_${vId}_${type}_${item.quantity || 0}_${item.salePrice || 0}`;
      }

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
          type: original.type,
          receiptNumber: original.receiptNumber || '',
          trackingNumber: original.trackingNumber || '',
          quantity: original.quantity,
          salePrice: original.salePrice,
          totalCount: items.length,
          deleteCount: duplicatesToDelete.length
        });
      }
    });

    setDuplicateOrderGroups(dupes);
    setDuplicateModalOpen(true);
  };

  // 🗑️ 중복 주문 데이터 일괄 삭제 (연관된 orderCosts 포함)
  const handleBulkDeleteDuplicateOrders = async () => {
    if (duplicateOrderGroups.length === 0) return;
    
    const totalToDelete = duplicateOrderGroups.reduce((sum, g) => sum + g.duplicatesToDelete.length, 0);
    const confirmDelete = window.confirm(
      `총 ${duplicateOrderGroups.length}개 항목 그룹에서 ${totalToDelete}개의 중복 주문 데이터를 일괄 삭제하시겠습니까?\n(원본 1건만 보존되고 연관 물류비 상세 내역 및 중복 주문이 안전하게 삭제됩니다.)`
    );
    if (!confirmDelete) return;

    try {
      setIsDeletingDuplicates(true);
      let deletedOrders = 0;
      let deletedCosts = 0;

      for (const group of duplicateOrderGroups) {
        for (const dupItem of group.duplicatesToDelete) {
          const docId = dupItem.firestoreId || dupItem.id;
          if (docId) {
            // 연관된 orderCosts도 함께 삭제
            const relatedCosts = (orderCosts || []).filter(c => c.orderId === docId);
            for (const c of relatedCosts) {
              if (c.firestoreId) await deleteDoc(doc(getCollectionRef('orderCosts'), c.firestoreId));
              deletedCosts++;
            }
            // 주문 문서 삭제
            await deleteDoc(doc(getCollectionRef('orders'), docId));
            deletedOrders++;
          }
        }
      }

      alert(`성공적으로 중복 주문 데이터 ${deletedOrders}건 (물류비 상세 ${deletedCosts}건)을 일괄 삭제했습니다.`);
      setDuplicateModalOpen(false);
      setDuplicateOrderGroups([]);
    } catch (err) {
      console.error("중복 주문 삭제 중 오류:", err);
      alert("중복 주문 삭제 중 오류가 발생했습니다.");
    } finally {
      setIsDeletingDuplicates(false);
    }
  };

  /** ──────── CJ API 주문 동기화 ──────── */
  const handleCjOrderSync = async () => {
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
      // 1. 출고 실적 가져오기
      const response = await getOutboundActuals(cjSettings, start, end);
      const syncList = response.RCV_ORD_LIST || response.OUTB_H;
      
      if (!syncList || syncList.length === 0) {
        alert("해당 기간의 CJ 출고 실적이 없습니다.");
        return;
      }

      // 2. 택배 트래킹 정보 가져오기 (배송상태 1091 검사용)
      // 배송완료 상태인 주문/송장의 Set을 만듭니다.
      setUploadProgress({ current: 50, total: 100 });
      const trackResponse = await getParcelTracking(cjSettings, '01', start, end);
      const deliveredSet = new Set();
      
      if (trackResponse && trackResponse.TRACKLIST) {
        trackResponse.TRACKLIST.forEach(t => {
          if (String(t.TRACKING_STATUS) === '1091') {
             if (t.ORDER_ID) deliveredSet.add(t.ORDER_ID.trim());
             if (t.HAWB_NO) deliveredSet.add(t.HAWB_NO.trim());
          }
        });
      }

      let success = 0;
      let updated = 0;
      let skip = 0;
      let notDeliveredSkip = 0;

      for (let i = 0; i < syncList.length; i++) {
        const item = syncList[i];
        setUploadProgress({ current: i, total: syncList.length });

        const pReceipt = String(item.REF_ORD_NO || item.ORDER_NO || '').trim();
        const pTracking = String(item.HAWB_NO || '').trim();

        // 배송완료(1091)건만 추출: 발주번호나 운송장번호가 배송완료 Set에 있을 때만 통과
        if (!deliveredSet.has(pReceipt) && !deliveredSet.has(pTracking)) {
            notDeliveredSkip++;
            continue;
        }

        // 필수 매핑 정보
        const pId = String(item.ITEM_CD || '').trim();
        const pQty = Number(item.QTY || item.ITEM_QTY || item.CONF_QTY || 0);
        
        let pDate = new Date().toISOString().split('T')[0];
        if (item.OUT_DATE || item.OUTB_DATE) {
          const d = item.OUT_DATE || item.OUTB_DATE;
          pDate = `${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}`;
        }
        
        // 창고 매핑 (WH_CD -> vendorId)
        const vendor = vendors.find(v => v.id === item.WH_CD) || vendors[0];
        const product = products.find(p => p.id === pId);

        if (!product || !vendor) {
           skip++;
           continue;
        }

        const historicalProduct = getHistoricalProductSnapshot(product, pDate);
        
        // 중복 체크
        const existingOrder = processedOrders.find(o => o.receiptNumber === pReceipt && o.productId === pId);
        
        const orderData = {
          type: '판매',
          date: pDate,
          productId: pId,
          vendorId: vendor.id,
          quantity: pQty,
          salePrice: Number(item.ORD_AMT || item.ITEM_AMT || 0) || Number(historicalProduct.vendorPrices?.[vendor.id] || 0) * pQty,
          receiptNumber: pReceipt,
          trackingNumber: pTracking,
          cjStatus: '배송완료', // 트래킹 검증을 거쳤으므로 상태를 고정
          syncAt: new Date().toISOString()
        };

        await createOrderWithCosts(orderData, historicalProduct, existingOrder?.firestoreId);
        if (existingOrder) updated++; else success++;
      }

      alert(`CJ 동기화 완료!\n(배송완료 신규: ${success}건, 업데이트: ${updated}건)\n생략된 내역:\n- 미배송/배송중: ${notDeliveredSkip}건\n- 재고 매핑 실패: ${skip}건`);
    } catch (err) {
      console.error("CJ 동기화 오류:", err);
      alert(`동기화 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setUploadProgress(null);
    }
  };

  /** ──────── CJ API 반품 동기화 ──────── */
  const handleCjReturnSync = async () => {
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
      const response = await getReturnActuals(cjSettings, start, end);
      
      if (!response.OUTB_H || response.OUTB_H.length === 0) {
        alert("해당 기간의 CJ 반품 확정 실적이 없습니다.");
        return;
      }

      const syncList = response.OUTB_H;
      let success = 0;
      let updated = 0;
      let skip = 0;

      for (let i = 0; i < syncList.length; i++) {
        const header = syncList[i];
        const items = header.ITEMLIST || [];
        
        for (const item of items) {
          setUploadProgress({ current: i, total: syncList.length });

          const pId = String(item.ITEM_CD || '').trim();
          const pQty = Number(item.CONF_QTY || 0);
          const pDate = `${header.INB_DATE.slice(0,4)}-${header.INB_DATE.slice(4,6)}-${header.INB_DATE.slice(6,8)}`;
          const pReceipt = String(header.REF_ORD_NO || '').trim();
          
          const vendor = vendors.find(v => v.id === cjSettings.whCd) || vendors[0];
          const product = products.find(p => p.id === pId);

          if (!product || !vendor) {
             skip++;
             continue;
          }

          const historicalProduct = getHistoricalProductSnapshot(product, pDate);
          
          // 중복 체크 (반품 타입 포함)
          const existingOrder = processedOrders.find(o => o.type === '반품' && o.receiptNumber === pReceipt && o.productId === pId);
          
          const orderData = {
            type: '반품',
            date: pDate,
            productId: pId,
            vendorId: vendor.id,
            quantity: pQty,
            salePrice: 0, // 반품은 통상 매출액 0 또는 환불액 별도 처리
            receiptNumber: pReceipt,
            returnerName: header.HAWB_NO || 'CJ반품',
            returnReasonType: '기타',
            returnReasonDetail: item.INB_REASON || 'CJ 반품 확정',
            syncAt: new Date().toISOString()
          };

          await createOrderWithCosts(orderData, historicalProduct, existingOrder?.firestoreId);
          if (existingOrder) updated++; else success++;
        }
      }

      alert(`CJ 반품 동기화 완료!\n(신규: ${success}건, 업데이트: ${updated}건, 건너뜀: ${skip}건)`);
    } catch (err) {
      console.error("CJ 반품 동기화 오류:", err);
      alert(`반품 동기화 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setUploadProgress(null);
    }
  };

  const handleExcelUpload = async (e) => {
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

        // 헤더 행 찾기 (첫 10행 중 '품목코드'가 포함된 행을 헤더로 간주)
        let headerIdx = -1;
        for (let i = 0; i < Math.min(rows.length, 10); i++) {
          const rowStr = JSON.stringify(rows[i]);
          if (rowStr.includes("품목코드")) {
             headerIdx = i;
             break;
          }
        }

        if (headerIdx === -1) {
          const firstRow = rows[0] ? rows[0].join(", ") : "없음";
          alert(`'품목코드' 컬럼을 찾을 수 없습니다.\n현재 확인된 상단 내용: ${firstRow}\n엑셀의 첫 번째 줄(혹은 상단 10줄 이내)에 '품목코드'라는 제목이 있는지 확인해 주세요.`);
          return;
        }

        const headers = rows[headerIdx].map(h => String(h || "").replace(/\s/g, ""));
        const dataRows = rows.slice(headerIdx + 1);

        // 유연한 컬럼 매칭 (여러 가능한 이름 시도)
        const findIdx = (names) => {
          for (const name of names) {
            const idx = headers.indexOf(name.replace(/\s/g, ""));
            if (idx !== -1) return idx;
          }
          return -1;
        };

        const idxProductId = findIdx(["품목코드", "상품코드", "SKUID"]);
        const idxDate = findIdx(["출고일자", "주문일자", "거래일자"]);
        const idxStatus = findIdx(["배송상세상태", "주문상세상태", "배송진행상태", "주문상태"]);
        const idxReceipt = findIdx(["접수번호", "주문번호"]);
        const idxTracking = findIdx(["운송장번호", "대표운송장번호", "송장번호"]);
        const idxQuantity = findIdx(["수량", "주문수량", "판매수량", "출고수량"]);
        const idxSalePrice = findIdx(["금액", "판매금액", "판매가", "매출액", "결제금액"]);

        if (idxProductId === -1 || idxStatus === -1) {
          alert(`필수 항목을 찾을 수 없습니다.\n- 품목코드: ${idxProductId !== -1 ? 'OK' : '미발견'}\n- 상태컬럼: ${idxStatus !== -1 ? 'OK' : '미발견'}\n\n인식된 전체 항목: ${headers.join(", ")}`);
          return;
        }

        let success = 0, updated = 0, skip = 0;
        let skipReasons = { status: 0, product: 0 };
        
        setUploadProgress({ current: 0, total: dataRows.length });

        for (let i = 0; i < dataRows.length; i++) {
          const row = dataRows[i];
          // UI 렌더링을 위해 일정 주기마다 이벤트 루프 양보
          if (i % 2 === 0) {
            setUploadProgress({ current: i, total: dataRows.length });
            await new Promise(resolve => setTimeout(resolve, 0)); 
          }

          if (!row || row.length === 0 || !row[idxProductId]) continue;

          const pCode = String(row[idxProductId] || "").trim();
          const pStatus = String(row[idxStatus] || "").replace(/\s/g, "");
          const pDate = row[idxDate];
          const pReceipt = String(row[idxReceipt] || "").trim();
          const pTracking = String(row[idxTracking] || "").trim();

          if (pStatus !== '배송완료') { 
            skip++; skipReasons.status++; 
            continue; 
          }
          
          const product = products.find(p => String(p.id).trim() === pCode);
          if (!product) { 
            skip++; skipReasons.product++; 
            continue; 
          }

          let dateStr = formatDateSafe(new Date());
          if (pDate) {
            const d = formatDateSafe(pDate);
            if (d) dateStr = d;
          }

          // 수량 파싱: 엑셀에 수량 컬럼이 있으면 사용, 없으면 1
          let pQty = 1;
          if (idxQuantity !== -1 && row[idxQuantity] !== undefined && row[idxQuantity] !== '') {
            const parsedQty = parseInt(row[idxQuantity], 10);
            if (!isNaN(parsedQty) && parsedQty > 0) pQty = parsedQty;
          }

          // 판매금액 파싱: 엑셀에 금액 컬럼이 있으면 사용 (이미 총액), 없으면 0 (마스터 가격 적용)
          let pSalePrice = 0;
          if (idxSalePrice !== -1 && row[idxSalePrice] !== undefined && row[idxSalePrice] !== '') {
            const parsedPrice = parseFloat(String(row[idxSalePrice]).replace(/,/g, ''));
            if (!isNaN(parsedPrice) && parsedPrice > 0) pSalePrice = parsedPrice;
          }

          const orderData = {
            type: '판매',
            date: dateStr,
            productId: product.id,
            vendorId: newOrder.vendorId || vendors[0]?.id || '',
            quantity: pQty,
            salePrice: pSalePrice,
            receiptNumber: pReceipt,
            trackingNumber: pTracking,
            deliveryStatus: '배송완료'
          };

          const duplicate = processedOrders.find(o => {
            const pMatch = String(o.productId || '').trim() === product.id;
            const isReceiptMatch = pReceipt && o.receiptNumber && String(o.receiptNumber).trim() === pReceipt;
            const isTrackingMatch = pTracking && o.trackingNumber && String(o.trackingNumber).trim() === pTracking;
            return pMatch && (isReceiptMatch || isTrackingMatch);
          });
          
          // 실시간 단가 이력 대조 (타임라인 기반 단가 자동 선택)
          const contextProduct = getHistoricalProductSnapshot(product, dateStr);
          await createOrderWithCosts(orderData, contextProduct, duplicate?.firestoreId);
          
          if (duplicate) updated++;
          else success++;
        }
        
        let msg = `업로드 완료!\n- 신규: ${success}건\n- 업데이트: ${updated}건\n- 건너뜀: ${skip}건`;
        if (skip > 0) {
          msg += `\n\n[생략 사유]\n- 배송완료 아님: ${skipReasons.status}건\n- 상품ID 미등록: ${skipReasons.product}건`;
        }
        
        // 마지막 업로드 시간 기록
        const now = new Date().toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
        localStorage.setItem('last_orders_upload', now);
        setLastUploadDate(now);
        
        alert(msg);
      } catch (err) { 
        console.error("엑셀 업로드 실패:", err); 
        alert("파일 처리 중 오류가 발생했습니다."); 
      } finally {
        setUploadProgress(null);
        e.target.value = null; // input 파일 리셋
      }
    };
    reader.readAsBinaryString(file);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-gray-900">
       <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0">
          <h2 className="text-xl md:text-2xl font-black text-gray-800 flex items-center gap-3"><ShoppingCart size={24} className="text-indigo-600" /> 주문 및 반품 실적 등록</h2>
          <div className="flex flex-wrap md:flex-nowrap items-center gap-3 w-full md:w-auto">
            <div className="relative">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="text" 
                placeholder="검색 (상품, 거점...)"
                value={searchKeyword}
                onChange={e => setSearchKeyword(e.target.value)}
                className="bg-white border border-gray-100 rounded-2xl py-3 pl-10 pr-4 text-xs font-bold w-full md:w-64 shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
              />
            </div>
            <button 
              onClick={() => exportOrdersToExcel(processedOrders, products, vendors)} 
              className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-3 rounded-2xl font-black text-xs hover:bg-emerald-700 shadow-lg active:scale-95 transition-all whitespace-nowrap shrink-0"
              title="실적 엑셀 파일 다운로드"
            >
              <Download size={16} /> 실적 엑셀 다운로드
            </button>
            <button 
              type="button"
              onClick={scanOrderDuplicates} 
              className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-5 py-3 rounded-2xl font-black text-xs shadow-lg active:scale-95 transition-all whitespace-nowrap"
              title="중복 주문 데이터 검사 및 일괄 정리"
            >
              <CopyX size={16} /> 중복 주문 검사
            </button>
            <div className="relative flex flex-col items-end gap-1">
              <input type="file" accept=".xlsx, .xls" onChange={handleExcelUpload} id="excel-upload" className="hidden" />
              {uploadProgress ? (
                <div className="flex items-center gap-3 bg-indigo-50 px-5 py-3 rounded-2xl border border-indigo-100 shadow-sm w-48">
                  <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                    <div className="bg-indigo-600 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.max(5, Math.round((uploadProgress.current / uploadProgress.total) * 100))}%` }}></div>
                  </div>
                  <span className="text-[10px] font-black text-indigo-600 min-w-[28px] text-right">{Math.round((uploadProgress.current / uploadProgress.total) * 100)}%</span>
                </div>
              ) : (
                <label htmlFor="excel-upload" className="flex items-center gap-2 bg-indigo-900 text-white px-5 py-3 rounded-2xl font-black text-xs hover:bg-black shadow-lg cursor-pointer active:scale-95 transition-all whitespace-nowrap">
                  <Download size={16} className="rotate-180" /> 주문 실적 일괄 등록 (.xlsx)
                </label>
              )}
              {!uploadProgress && (
                <div className="flex flex-col items-end w-full">
                  <span className="text-[9px] font-bold text-gray-400 mt-1.5">(eflexs-주문관리-주문현황-주문상세현황-엑셀다운로드)</span>
                  {lastUploadDate && <span className="text-[9px] font-black text-indigo-400 mt-0.5 whitespace-nowrap">마지막 업로드: {lastUploadDate}</span>}
                </div>
              )}
            </div>
          </div>
       </div>
       
       <div className="bg-white dark:bg-gray-800/60 p-5 md:p-8 rounded-2xl md:rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 md:gap-4 items-end">
            <div><label className="text-[10px] font-black block mb-2 uppercase text-gray-400">구분</label><select className={`w-full border-none rounded-2xl p-3 md:p-4 text-xs md:text-sm font-black outline-none focus:ring-2 ${newOrder.type === '판매' ? 'bg-indigo-50 text-indigo-600' : newOrder.type === '반출' ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'}`} value={newOrder.type} onChange={e => setNewOrder({...newOrder, type: e.target.value})}><option value="판매">판매 등록</option><option value="반출">반출 등록</option><option value="반품">반품 등록</option></select></div>
            <div><label className="text-[10px] font-black block mb-2 uppercase text-gray-400">Date</label><input type="date" className="w-full bg-gray-50 border-none rounded-2xl p-3 md:p-4 text-xs md:text-sm font-bold shadow-inner outline-none" value={newOrder.date} onChange={e => setNewOrder({...newOrder, date: e.target.value})} /></div>
            <div><label className="text-[10px] font-black block mb-2 uppercase text-gray-400">SKU</label><select className="w-full bg-gray-50 border-none rounded-2xl p-3 md:p-4 text-xs md:text-sm font-bold shadow-inner outline-none" value={newOrder.productId} onChange={e => setNewOrder({...newOrder, productId: e.target.value})}><option value="">선택</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="text-[10px] font-black block mb-2 uppercase text-gray-400">Warehouse</label><select className="w-full bg-gray-50 border-none rounded-2xl p-3 md:p-4 text-xs md:text-sm font-bold shadow-inner outline-none" value={newOrder.vendorId} onChange={e => setNewOrder({...newOrder, vendorId: e.target.value})}><option value="">선택</option>{vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
            <div><label className="text-[10px] font-black block mb-2 uppercase text-gray-400">Qty</label><input type="number" className="w-full bg-gray-50 border-none rounded-2xl p-3 md:p-4 text-xs md:text-sm font-bold shadow-inner outline-none" value={newOrder.quantity} onChange={e => setNewOrder({...newOrder, quantity: Number(e.target.value)})} /></div>
            <button disabled={!newOrder.productId || !newOrder.vendorId} onClick={handleAddOrder} className={`col-span-2 md:col-span-1 p-3 md:p-4 rounded-2xl font-black h-[48px] md:h-[54px] shadow-xl disabled:opacity-50 active:scale-95 transition-all text-white ${newOrder.type === '판매' ? 'bg-indigo-600 hover:bg-indigo-700' : newOrder.type === '반출' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-red-600 hover:bg-red-700'}`}>{newOrder.type} 확정</button>
          </div>
          {newOrder.type === '반품' && (
            <div className="pt-6 border-t border-red-50 grid grid-cols-1 md:grid-cols-3 gap-6 animate-in slide-in-from-top-2">
              <div><label className="text-[10px] font-black block mb-2 uppercase text-red-400">반품자 성함</label><div className="relative"><User className="absolute left-4 top-1/2 -translate-y-1/2 text-red-300" size={16} /><input className="w-full bg-red-50/30 border border-red-100 rounded-2xl p-4 pl-12 text-sm font-bold outline-none" value={newOrder.returnerName} onChange={e => setNewOrder({...newOrder, returnerName: e.target.value})} placeholder="구매자 이름" /></div></div>
              <div><label className="text-[10px] font-black block mb-2 uppercase text-red-400">반품 유형</label><select className="w-full bg-red-50/30 border border-red-100 rounded-2xl p-4 text-sm font-bold outline-none" value={newOrder.returnReasonType} onChange={e => setNewOrder({...newOrder, returnReasonType: e.target.value})}><option value="단순변심">단순변심</option><option value="파손">파손</option><option value="불량">불량</option><option value="기타">기타 (직접 입력)</option></select></div>
              {newOrder.returnReasonType === '기타' && (<div><label className="text-[10px] font-black block mb-2 uppercase text-red-400">상세 사유 입력</label><input className="w-full bg-red-50/30 border border-red-100 rounded-2xl p-4 text-sm font-bold outline-none" value={newOrder.returnReasonDetail} onChange={e => setNewOrder({...newOrder, returnReasonDetail: e.target.value})} placeholder="사유를 입력해 주세요." /></div>)}
            </div>
          )}
          {newOrder.type === '반출' && (
             <div className="pt-6 border-t border-amber-50 grid grid-cols-1 md:grid-cols-2 gap-6 animate-in slide-in-from-top-2">
               <div>
                 <label className="text-[10px] font-black block mb-2 uppercase text-amber-500">반출처 (인수처/인수자)</label>
                 <div className="relative">
                   <User className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-300" size={16} />
                   <input className="w-full bg-amber-50/30 border border-amber-100 rounded-2xl p-4 pl-12 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500" value={newOrder.returnerName || ''} onChange={e => setNewOrder({...newOrder, returnerName: e.target.value})} placeholder="반출 대상 또는 인수자명" />
                 </div>
               </div>
               <div>
                 <label className="text-[10px] font-black block mb-2 uppercase text-amber-500">반출 사유</label>
                 <input className="w-full bg-amber-50/30 border border-amber-100 rounded-2xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500" value={newOrder.returnReasonDetail || ''} onChange={e => setNewOrder({...newOrder, returnReasonDetail: e.target.value})} placeholder="예: 재고 회수, 기증, 폐기 등" />
               </div>
             </div>
           )}
       </div>

       {/* 정렬 바 및 보기 개수 선택 */}
       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 md:px-8 py-4 bg-gray-50/50 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-4 md:gap-8 text-[10px] font-black text-gray-400 uppercase tracking-widest">
            <button onClick={() => handleSort('date')} className={`flex items-center gap-1 hover:text-indigo-600 transition-colors ${sortConfig.key === 'date' ? 'text-indigo-600' : ''}`}>
              출고일자 {sortConfig.key === 'date' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
            </button>
            <button onClick={() => handleSort('productName')} className={`flex items-center gap-1 hover:text-indigo-600 transition-colors ${sortConfig.key === 'productName' ? 'text-indigo-600' : ''}`}>
              상품명 {sortConfig.key === 'productName' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
            </button>
            <button onClick={() => handleSort('amount')} className={`flex items-center gap-1 hover:text-indigo-600 transition-colors ${sortConfig.key === 'amount' ? 'text-indigo-600' : ''}`}>
              금액 {sortConfig.key === 'amount' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
            </button>
          </div>

          <div className="flex items-center gap-2 bg-white/60 p-1 rounded-2xl border border-white shadow-sm">
            {[10, 20, 50].map(size => (
              <button
                key={size}
                onClick={() => setItemsPerPage(size)}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all ${itemsPerPage === size ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' : 'text-gray-400 hover:bg-white hover:text-indigo-600'}`}
              >
                {size}개씩
              </button>
            ))}
          </div>
       </div>

       <div className="bg-white dark:bg-gray-800/60 rounded-2xl border border-gray-100 dark:border-gray-700 overflow-hidden shadow-sm divide-y dark:divide-gray-700">
          {(() => {
            // 1. 검색 및 정렬된 전체 목록 생성
            const finalFilteredOrders = rangedOrders
              .filter(o => {
                if (!searchKeyword.trim()) return true;
                const term = searchKeyword.toLowerCase();
                const product = productMap[o.productId];
                const vendor  = vendorMap[o.vendorId];
                return (
                  (product?.name || '').toLowerCase().includes(term) ||
                  (vendor?.name  || '').toLowerCase().includes(term) ||
                  o.type.includes(term) ||
                  o.date.includes(term)
                );
              })
              .sort((a, b) => {
                const { key, direction } = sortConfig;
                let valA, valB;
                if (key === 'date') { valA = a.date; valB = b.date; }
                else if (key === 'productName') { valA = productMap[a.productId]?.name || ''; valB = productMap[b.productId]?.name || ''; }
                else if (key === 'amount') { valA = Number(a.revenue || 0) || Number(a.fulfillmentCost || 0); valB = Number(b.revenue || 0) || Number(b.fulfillmentCost || 0); if (valA === valB) { valA = a.date; valB = b.date; } }
                if (valA < valB) return direction === 'asc' ? -1 : 1;
                if (valA > valB) return direction === 'asc' ? 1 : -1;
                return 0;
              });

            // 2. 페이지네이션 슬라이싱
            const totalCount = finalFilteredOrders.length;
            const totalPages = Math.ceil(totalCount / itemsPerPage);
            const paginatedOrders = finalFilteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

            if (totalCount === 0) return <div className="p-20 text-center text-gray-300 font-bold">검색 결과가 없습니다.</div>;

            return (
              <>
                {paginatedOrders.map(o => {
                  const isExpanded = expandedOrderId === o.firestoreId;
                  const product = productMap[o.productId];
                  return (
                    <div key={o.firestoreId} className={`transition-all ${isExpanded ? 'bg-indigo-50/30 dark:bg-indigo-900/10' : 'hover:bg-indigo-50/10 dark:hover:bg-gray-700/30'}`}>
                      <div onClick={() => setExpandedOrderId(isExpanded ? null : o.firestoreId)} className="p-5 md:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 cursor-pointer group hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                         <div className="flex items-start md:items-center gap-4 w-full md:w-auto min-w-0 flex-1 pr-4 md:pr-0">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-sm shrink-0 ${o.type === '반품' ? 'bg-red-50 dark:bg-red-900/20 text-red-400 border-red-100 dark:border-red-800' : o.type === '반출' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-500 border-amber-100 dark:border-amber-800' : 'bg-white dark:bg-gray-700 text-gray-400 border-gray-100 dark:border-gray-600'}`}>{o.type === '반품' ? <RotateCcw size={20}/> : o.type === '반출' ? <Warehouse size={20}/> : <ShoppingCart size={20}/>}</div>
                            <div className="min-w-0 flex-1">
                               <p className="font-black text-base text-gray-800 dark:text-gray-100 flex items-center gap-2 flex-wrap">
                                <span className="truncate max-w-[280px] sm:max-w-[400px] inline-block align-bottom">{product?.name || '상품 정보 없음'}</span>
                                <span className={`shrink-0 ${o.type === '반품' ? 'text-red-600' : o.type === '반출' ? 'text-amber-600' : 'text-indigo-600'}`}>{o.type === '반품' ? '+' : '-'}{o.quantity}개</span>
                                {isExpanded ? <ChevronUp size={16} className="text-indigo-300 shrink-0"/> : <ChevronDown size={16} className="text-gray-300 shrink-0"/>}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <p className="text-[10px] text-gray-400 font-mono uppercase">{o.date} | {vendorMap[o.vendorId]?.name} | {o.type}</p>
                                {(o.receiptNumber || o.trackingNumber) && (
                                  <p className="text-[9px] text-indigo-500 font-bold mt-0.5">
                                    {o.receiptNumber && `거래번호: ${o.receiptNumber} `}
                                    {o.trackingNumber && `| 송장: ${o.trackingNumber}`}
                                  </p>
                                )}
                                {o.type === '반품' && (
                                  <div className="flex items-center gap-1 bg-red-50 px-2 py-0.5 rounded-lg text-[9px] font-black text-red-500"><AlertCircle size={10}/> {o.returnerName || '익명'} : {o.returnReasonType === '기타' ? o.returnReasonDetail : o.returnReasonType}</div>
                                )}
                                {o.type === '반출' && (
                                   <div className="flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-lg text-[9px] font-black text-amber-600"><Warehouse size={10}/> 반출처: {o.returnerName || '미지정'} ({o.returnReasonDetail || '사유 없음'})</div>
                                )}
                              </div>
                            </div>
                         </div>
                         <div className="flex flex-row items-center justify-between w-full md:w-auto md:gap-8 mt-2 md:mt-0 pt-3 md:pt-0 border-t md:border-none border-gray-100 shrink-0">
                            <div className="text-left md:text-right">
                              <p className="text-[9px] font-black text-gray-400 uppercase mb-1">Financial Impact</p>
                              <p className={`text-lg font-black ${o.revenue < 0 ? 'text-red-500' : o.type === '반출' ? 'text-gray-500 dark:text-gray-400' : 'text-indigo-600'}`}>{o.revenue.toLocaleString()}원</p>
                              <p className={`text-[10px] font-bold mt-0.5 ${o.margin < 0 ? 'text-red-400' : 'text-green-600'}`}>Net: {o.margin.toLocaleString()}원</p>
                            </div>
                            <div className="flex gap-2 shrink-0">
                              <button onClick={(e) => { e.stopPropagation(); openModal('order', o); }} className="p-2.5 bg-white border rounded-xl text-gray-400 hover:text-blue-500 shadow-sm transition-all"><Edit2 size={16}/></button>
                              <button onClick={(e) => { e.stopPropagation(); deleteItem('order', o.firestoreId); }} className="p-2.5 bg-white border rounded-xl text-gray-400 hover:text-red-500 shadow-sm transition-all"><Trash2 size={16}/></button>
                            </div>
                         </div>
                      </div>

                      {isExpanded && (
                        <div className="px-5 md:px-10 pb-5 md:pb-8 animate-in slide-in-from-top-2 duration-300">
                          <div className="bg-white rounded-3xl border border-indigo-100 p-5 md:p-8 shadow-inner space-y-5">
                            <div className="flex items-center gap-2 text-[10px] font-black text-indigo-500 uppercase tracking-widest mb-2"><DollarSign size={12}/> Financial Breakdown</div>
                            
                            <div className="space-y-3">
                              {o.type !== '반출' && (
                                <div className="flex justify-between items-center text-xs"><span className="text-gray-500 font-bold">판매 금액 (Gross Sales)</span><span className="text-indigo-600 font-black">+{Number(o.revenue).toLocaleString()}원</span></div>
                              )}
                              {o.type !== '반품' && o.type !== '반출' && (
                                <div className="flex justify-between items-center text-xs"><span className="text-gray-400">상품 원가 (Purchase Cost)</span><span className="text-gray-500 font-bold">-{ ((o.snapshotCostPrice || 0) * o.quantity).toLocaleString() }원</span></div>
                              )}
                            </div>

                            <div className="pt-4 border-t border-dashed border-gray-100 space-y-3">
                              {(() => {
                                const summary = { '보관': 0, '출고': 0, '입고': 0, '플랫폼 수수료': 0, '배송비': 0, '반출': 0 };
                                (o.appliedCostsDetail || []).forEach(detail => {
                                   const nameStr = detail.name || ''; const catStr = detail.category || ''; const amount = detail.amount || 0;
                                   if (catStr.includes('플랫폼') || catStr.includes('수수료') || nameStr.includes('플랫폼') || nameStr.includes('수수료')) { summary['플랫폼 수수료'] += amount; }
                                   else if (detail.isShipping || nameStr.includes('배송비')) { summary['배송비'] += amount; }
                                   else if (catStr.includes('입고') || nameStr.includes('입고')) { summary['입고'] += amount; }
                                   else if (catStr.includes('보관') || detail.isStorage || nameStr.includes('보관')) { summary['보관'] += amount; }
                                   else if (catStr.includes('반출') || nameStr.includes('반출')) { summary['반출'] += amount; }
                                   else { summary['출고'] += amount; }
                                });
                                return (
                                  <>
                                    <p className="text-[9px] font-black text-indigo-500 uppercase tracking-widest mb-2 mt-2">Cost Summary (항목별 요약)</p>
                                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 bg-indigo-50/30 p-4 rounded-3xl border border-indigo-50 mb-4">
                                      {Object.entries(summary).filter(([, val]) => val !== 0).map(([key, val]) => (
                                        <div key={key} className="bg-white rounded-2xl p-3 border border-indigo-100/50 shadow-sm flex flex-col justify-center">
                                          <span className="text-[10px] text-gray-400 font-bold block mb-1">{key}</span>
                                          <span className={`text-sm font-black ${val < 0 ? 'text-green-600' : val > 0 ? 'text-red-500' : 'text-gray-300'}`}>{val < 0 ? '+' : val > 0 ? '-' : ''}{Math.abs(val).toLocaleString()}원</span>
                                        </div>
                                      ))}
                                    </div>
                                  </>
                                );
                              })()}
                              <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest pt-2">Detailed Attributes (개별 상세 내역)</p>
                              <div className="space-y-2">
                                {(o.appliedCostsDetail && o.appliedCostsDetail.length > 0) ? o.appliedCostsDetail.map((detail, idx) => (
                                    <div key={idx} className={`flex justify-between items-center text-[11px] px-3 py-2 rounded-xl mb-1 border ${detail.isStorage ? 'bg-red-50/30 border-red-50/50' : detail.isRecovery ? 'bg-green-50/30 border-green-50/50' : detail.isShipping ? 'bg-orange-50/30 border-orange-50/50' : 'bg-gray-50/50 border-gray-100/50'}`}>
                                      <span className={`font-bold flex items-center gap-2 ${detail.isStorage ? 'text-red-500' : detail.isRecovery ? 'text-green-600' : detail.isShipping ? 'text-orange-500' : 'text-gray-600'}`}>{detail.isStorage ? <Warehouse size={12}/> : null}{detail.name}</span>
                                      <span className={`${detail.isCoupon || detail.isRecovery ? 'text-green-600' : 'text-red-400'} font-bold`}>{detail.isCoupon || detail.isRecovery ? '+' : '-'}{Math.abs(detail.amount).toLocaleString()}원</span>
                                    </div>
                                )) : <p className="text-[10px] text-gray-300 italic px-2">연결된 물류비 속성이 없습니다.</p>}
                              </div>
                            </div>
                            <div className="pt-4 border-t border-indigo-100 flex justify-between items-center"><span className="text-xs font-black text-gray-800">최종 순이익 (Net Margin)</span><span className={`text-lg font-black ${o.margin < 0 ? 'text-red-500' : 'text-green-600'}`}>{o.margin.toLocaleString()}원</span></div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* 페이지네이션 버튼 바 */}
                <div className="p-8 bg-gray-50/30 flex flex-col md:flex-row items-center justify-between gap-6 border-t border-gray-100">
                  <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">
                    총 <span className="text-indigo-600">{totalCount.toLocaleString()}</span>건 중 
                    <span className="text-gray-700 ml-1">{(currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, totalCount)}번째</span> 표시 중
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      className="p-3 bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-gray-400 shadow-sm transition-all"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1)
                        .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                        .map((p, idx, arr) => (
                          <React.Fragment key={p}>
                            {idx > 0 && arr[idx-1] !== p - 1 && <span className="px-2 text-gray-300 font-black">...</span>}
                            <button
                              onClick={() => setCurrentPage(p)}
                              className={`w-10 h-10 rounded-2xl text-xs font-black transition-all ${currentPage === p ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-white text-gray-400 border border-gray-100 hover:border-indigo-200 hover:text-indigo-600'}`}
                            >
                              {p}
                            </button>
                          </React.Fragment>
                        ))
                      }
                    </div>

                    <button
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      className="p-3 bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-gray-400 shadow-sm transition-all"
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
       </div>

      {/* 🔍 중복 주문 데이터 검사 및 일괄 정리 모달 */}
      {duplicateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CopyX className="text-amber-500" size={24} />
                  중복 주문 데이터 검사 및 일괄 정리
                </h3>
                <p className="text-xs text-slate-500 font-bold mt-1">
                  동일 접수번호/일자, 상품코드, 판매처, 수량의 중복 주문을 감지했습니다.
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
              {duplicateOrderGroups.length === 0 ? (
                <div className="py-16 text-center text-slate-400">
                  <CheckCircle2 size={48} className="mx-auto text-emerald-500 mb-3" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">중복 주문 데이터가 없습니다!</p>
                  <p className="text-xs mt-1">모든 주문 및 반품 실적 데이터가 정상 상태입니다.</p>
                </div>
              ) : (
                duplicateOrderGroups.map((group, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-600 text-white">{group.date}</span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md text-white ${group.type === '판매' ? 'bg-indigo-500' : 'bg-rose-500'}`}>{group.type}</span>
                        <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">{group.productName}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-500">
                        판매처: {group.vendorName} | 수량: {group.quantity}개 {group.receiptNumber && `| 거래번호: ${group.receiptNumber}`} {group.trackingNumber && `| 송장: ${group.trackingNumber}`}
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

            {duplicateOrderGroups.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center gap-4">
                <p className="text-xs font-bold text-slate-500">
                  총 <span className="text-amber-600 font-black">{duplicateOrderGroups.length}</span>개 그룹 중 <span className="text-rose-600 font-black">{duplicateOrderGroups.reduce((sum, g) => sum + g.duplicatesToDelete.length, 0)}</span>건 삭제 대상
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setDuplicateModalOpen(false)}
                    className="px-5 py-3 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    취소
                  </button>
                  <button
                    onClick={handleBulkDeleteDuplicateOrders}
                    disabled={isDeletingDuplicates}
                    className="px-6 py-3 rounded-2xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20 active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                    <span>{isDeletingDuplicates ? '삭제 중...' : '중복 주문 일괄 삭제'}</span>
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
