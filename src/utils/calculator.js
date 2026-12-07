/**
 * 1. FIFO 엔진: 재고 차감 및 반품 분리 로직
 * - 반품 시 기존 배치를 건드리지 않고 '중앙 반품 물류 센터'로 고정 입고 처리합니다.
 */
export const calculateFifo = (inbounds = [], orders = [], vendors = []) => {
  const safeVendors = Array.isArray(vendors) ? vendors : [];
  const returnCenter = safeVendors.find(v => v.isReturnCenter || v.id === 'CENTRAL_RETURN_HUB') || {
    id: 'CENTRAL_RETURN_HUB',
    name: '중앙 반품 물류 센터'
  };
  const RETURN_CENTER_ID = returnCenter.id;
  const RETURN_CENTER_NAME = returnCenter.name;

  // 입고 데이터 안전하게 복사 및 수치화
  let inventoryPool = (Array.isArray(inbounds) ? inbounds : []).map(inb => ({ 
    ...inb, 
    remainingQty: Number(inb.quantity || 0) 
  }));
  
  const salesTrace = [];
  const sortedOrders = [...(Array.isArray(orders) ? orders : [])].sort((a, b) => new Date(a.date) - new Date(b.date));

  // A. 반품 처리: 모든 반품은 지정된 반품 거점으로 입고
  sortedOrders.filter(o => o.type === '반품').forEach(order => {
    const returnBatchId = `RETURN_HUB_${order.productId}_${order.date}_${order.firestoreId || order.id || Math.random()}`;
    
    const existingReturnBatch = inventoryPool.find(i => i.firestoreId === returnBatchId);
    
    if (existingReturnBatch) {
      existingReturnBatch.remainingQty += Number(order.quantity || 0);
    } else {
      inventoryPool.push({
        productId: order.productId,
        vendorId: RETURN_CENTER_ID, 
        vendorName: RETURN_CENTER_NAME,
        quantity: Number(order.quantity || 0),
        remainingQty: Number(order.quantity || 0),
        date: order.date,
        firestoreId: returnBatchId,
        isReturnStock: true 
      });
    }
  });

  // B. 판매/반출 처리: 각 거점별 FIFO 원칙에 따라 재고 차감 (거점 미지정/부족 시 fallback 차감)
  sortedOrders.filter(o => o.type !== '반품').forEach(order => {
    let qtyToSubtract = Number(order.quantity || 0);
    if (qtyToSubtract <= 0) return;

    const targetPId = String(order.productId || '').trim();
    const targetVId = String(order.vendorId || '').trim();

    // 1순위: 해당 거점(vendorId)의 입고 배치에서 차감
    let matchingBatches = inventoryPool
      .filter(b => 
        String(b.productId || '').trim() === targetPId && 
        (String(b.vendorId || '').trim() === targetVId || !targetVId)
      )
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // 2순위: 해당 거점 재고가 부족한 경우, 동일 상품의 전체 입고 배치에서 FIFO 차감 (fallback)
    if (matchingBatches.length === 0 || matchingBatches.every(b => b.remainingQty <= 0)) {
      matchingBatches = inventoryPool
        .filter(b => String(b.productId || '').trim() === targetPId)
        .sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    matchingBatches.forEach(batch => {
      if (qtyToSubtract <= 0) return;
      const target = inventoryPool.find(p => p.firestoreId === batch.firestoreId);
      if (target && target.remainingQty > 0) {
        const usedQty = Math.min(target.remainingQty, qtyToSubtract);
        target.remainingQty -= usedQty;
        qtyToSubtract -= usedQty;
        
        const daysToSale = Math.max(0, Math.floor((new Date(order.date) - new Date(batch.date)) / 86400000));
        salesTrace.push({ 
          orderId: String(order.firestoreId || order.id || ""), 
          inboundId: String(batch.firestoreId || ""), 
          qty: usedQty, 
          daysToSale 
        });
      }
    });
  });

  return { inventoryPool, salesTrace };
};

/**
 * 특정 일자의 상품 단가(이력, 스냅샷, 루트)를 결정하는 함수
 */
export const resolvePrice = (product, order = {}, field, vendorId = null) => {
  if (!product) return 0;
  const targetDate = order?.date || new Date().toISOString().slice(0, 10);

  // 1순위: 이력 (priceHistory)에서 올바른 날짜 범위 찾기
  if (product.priceHistory && Array.isArray(product.priceHistory)) {
    const validHistory = product.priceHistory.find(h => {
      const isStartValid = !h.startDate || targetDate >= h.startDate;
      const isEndValid = !h.endDate || targetDate <= h.endDate;
      return isStartValid && isEndValid;
    });
    
    if (validHistory) {
      if (vendorId && validHistory[field]) {
        if (validHistory[field][vendorId] !== undefined) return Number(validHistory[field][vendorId]) || 0;
      } else if (!vendorId && validHistory[field] !== undefined) {
        return Number(validHistory[field]) || 0;
      }
    }
  }

  // 2순위: 스냅샷 확인
  const snapshotMap = {
    'costPrice': 'snapshotCostPrice',
    'vendorPrices': 'snapshotVendorPrice',
    'vendorSettlementPrices': 'snapshotSettlementPrice',
    'vendorShippingCosts': 'snapshotShippingCost'
  };
  const snapField = snapshotMap[field];
  if (snapField && order?.[snapField] !== undefined && order[snapField] > 0) {
    return Number(order[snapField]) || 0;
  }

  // 3순위: 기본 마스터
  if (vendorId && product[field]) {
    return Number(product[field][vendorId] || 0) || 0;
  }
  return Number(product[field] || 0) || 0;
};

/**
 * 1. FIFO 기반 입출고 매핑 엔진(속성 실시간 연동 및 보관료 합산 로직)
 */
export const processOrders = (orders = [], orderCosts = [], costMaster = [], products = [], fifoEngine = { salesTrace: [], inventoryPool: [] }, promotions = [], vendors = []) => {
  const safeOrders = Array.isArray(orders) ? orders : [];
  const safeOrderCosts = Array.isArray(orderCosts) ? orderCosts : [];
  const safeCostMaster = Array.isArray(costMaster) ? costMaster : [];
  const safeProducts = Array.isArray(products) ? products : [];
  const safePromos = Array.isArray(promotions) ? promotions : [];
  const safeVendors = Array.isArray(vendors) ? vendors : [];

  const returnCenter = safeVendors.find(v => v.isReturnCenter || v.id === 'CENTRAL_RETURN_HUB') || {
    id: 'CENTRAL_RETURN_HUB',
    name: '중앙 반품 물류 센터'
  };
  const RETURN_CENTER_ID = returnCenter.id;

  return safeOrders.map(order => {
    const product = safeProducts.find(p => p.id === order.productId) || { costPrice: 0, vendorPrices: {}, defaultCosts: {} };
    const orderIdStr = String(order.firestoreId || order.id || "");
    const isReturn = order.type === '반품';
    const isWithdrawal = order.type === '반출';
    const traces = (fifoEngine.salesTrace || []).filter(t => t.orderId === orderIdStr);

    // 1. 주문 시점 또는 마스터 설정 기반 비용 속성 수집 (누락 방지)
    let initialMappedItems = safeOrderCosts.filter(oc => String(oc.orderId) === orderIdStr).map(oc => ({...oc}));
    const defaultCostIds = product?.defaultCosts?.[order.vendorId] || [];
    
    // 상품 마스터의 최신 세팅값 강제 반영 (과거 주문이더라도 현재 마스터 기준으로 요금 부과)
    defaultCostIds.forEach(cid => {
       const alreadyExists = initialMappedItems.some(item => String(item.costId) === String(cid));
       if (!alreadyExists) {
         initialMappedItems.push({ costId: cid, quantity: order.quantity, isAutoMapped: true });
       }
     });

    // 2. 실제 소비된 재고 배치 기반으로 입고일부터 출고일까지의 경과일을 산정하여 보관료 정산
    let calculatedStorageFee = 0;
    let storagePolicy = safeCostMaster.find(c => 
      c.vendorId === (isReturn ? RETURN_CENTER_ID : order.vendorId) && 
      (c.category === '보관' || c.name?.includes('보관')) && 
      defaultCostIds.includes(c.id)
    );
    if (!storagePolicy) {
      storagePolicy = safeCostMaster.find(c => 
        c.vendorId === (isReturn ? RETURN_CENTER_ID : order.vendorId) && 
        (c.category === '보관' || c.name?.includes('보관'))
      );
    }

    if (storagePolicy && !isReturn && traces.length > 0) {
      const freeDays = storagePolicy.freeDays !== undefined ? Number(storagePolicy.freeDays) : 0;
      const perUnitRackDivisor = Number(product.unitsPerRack || 1);
      const amountPerUnit = Number(storagePolicy.amount || 0) / perUnitRackDivisor;
      
      traces.forEach(trace => {
        const chargeableDays = Math.max(0, trace.daysToSale - freeDays);
        if (chargeableDays > 0) {
          if (storagePolicy.unitType === '일보관') {
            calculatedStorageFee += amountPerUnit * chargeableDays * trace.qty;
          } else if (storagePolicy.unitType === '월보관') {
            calculatedStorageFee += amountPerUnit * Math.ceil(chargeableDays / 30) * trace.qty;
          } else {
            calculatedStorageFee += amountPerUnit * trace.qty; // 일/월 보관이 아닌 건당 보관료라면
          }
        }
      });
    }

    // 3. 판매가 결정
    let finalSaleAmount = Number(order.salePrice || 0);
    if (isWithdrawal) {
      finalSaleAmount = 0;
    } else if (finalSaleAmount === 0) {
      const vendorPrice = resolvePrice(product, order, 'vendorPrices', order.vendorId);
      if (vendorPrice > 0) {
        finalSaleAmount = vendorPrice * Number(order.quantity || 0);
      }
    }

    // 4. 물류비 및 상세 속성 정산 (0원 항목 필터링 및 프로모션 실시간 연동)
    const finalAppliedCosts = [];
    let totalFulfillmentCost = 0;

    initialMappedItems.forEach(item => {
      const costInfo = safeCostMaster.find(c => String(c.id) === String(item.costId) || String(c.firestoreId) === String(item.costId));
      
      const cat = item.snapshotCategory !== undefined ? item.snapshotCategory : (costInfo?.category || '');
      const name = item.snapshotName !== undefined ? item.snapshotName : (costInfo?.name || item.name || "기타 물류비");
      const unitType = item.snapshotUnitType !== undefined ? item.snapshotUnitType : (costInfo?.unitType || '');
      const baseAmount = item.snapshotAmount !== undefined ? item.snapshotAmount : Number(costInfo?.amount || 0);

      // 반품/반출 여부에 따른 카테고리 필터링
      if (isWithdrawal) {
        if (
          cat === '플랫폼 수수료' || cat === '반품' || name.includes('수수료') || name.includes('반품') ||
          cat.includes('배송') || name.includes('배송')
        ) return;
      } else if (isReturn) {
        if (cat !== '반품' && cat !== '플랫폼 수수료') return;
      } else {
        if (cat === '반품' || cat.includes('반출') || name.includes('반출')) return;
      }

      let calculatedAmount = 0;
      let attributeName = name;

      if (item.isCoupon || item.name?.includes('프로모션')) {
        const livePromo = safePromos.find(p => (p.name === item.name || p.name === name) && p.productId === order.productId);
        calculatedAmount = (Number(livePromo?.discountAmount) || Number(item.amount || 0)) * Number(item.quantity || 0);
        attributeName = `[프로모션] ${livePromo?.name || item.name}`;
      } else if (costInfo || item.snapshotAmount !== undefined) {
        if (cat === '플랫폼 수수료' || unitType === '%') {
          const feeAmount = (finalSaleAmount * baseAmount) / 100;
          // 반품 시 플랫폼 수수료는 회수(+)로 처리: 이미 판매 시 차감되었으므로 상계
          calculatedAmount = isReturn ? -feeAmount : feeAmount;
          attributeName += isReturn ? ` (${baseAmount}% 회수)` : ` (${baseAmount}%)`;
        } else if (cat === '보관' || name.includes('보관')) {
          calculatedAmount = 0; // 보관료는 traces 기반으로 따로 처리함
        } else {
          calculatedAmount = baseAmount * Number(item.quantity || 0);
        }
      }

      if (calculatedAmount !== 0) {
        totalFulfillmentCost += calculatedAmount;
        finalAppliedCosts.push({ 
          name: attributeName, 
          amount: calculatedAmount, 
          isCoupon: !!item.isCoupon, 
          isRecovery: calculatedAmount < 0,
          category: cat 
        });
      }
    });

    // 반품 시 배송비 추가 (이력 > 스냅샷 우선)
    if (isReturn) {
      const shippingCost = resolvePrice(product, order, 'vendorShippingCosts', order.vendorId);
      
      if (shippingCost > 0) {
        // 중복 방지 (이미 appliedCostsDetail에 배송비 항목이 있으면 추가하지 않음)
        const hasShippingInCosts = finalAppliedCosts.some(c => c.category === '배송비' || c.name.includes('배송'));
        
        if (!hasShippingInCosts) {
          const totalShipping = shippingCost * Number(order.quantity || 0);
          totalFulfillmentCost += totalShipping;
          finalAppliedCosts.push({ 
            name: isWithdrawal ? '반출 배송비' : '반품 배송비', 
            amount: totalShipping, 
            isShipping: true, 
            category: isWithdrawal ? '배송비' : '반품' 
          });
        }
      }
    }

    // 계산된 실제 출고일 기준 보관료 추가
    if (calculatedStorageFee > 0) {
      totalFulfillmentCost += calculatedStorageFee;
      finalAppliedCosts.push({ name: `출고일 기준 보관료 합산 (무료 ${storagePolicy?.freeDays || 0}일 제외)`, amount: Math.floor(calculatedStorageFee), isStorage: true });
    }

    const revenue = isWithdrawal ? 0 : (isReturn ? -finalSaleAmount : finalSaleAmount);
    const itemCostPrice = resolvePrice(product, order, 'costPrice');
    const productCostTotal = itemCostPrice * Number(order.quantity || 0);
    
    // 마진 계산 (반품/반출 시 원가는 재고로 복구되거나 매출이 아니므로 차감 제외)
    const margin = (isReturn || isWithdrawal) ? (revenue - totalFulfillmentCost) : (revenue - productCostTotal - totalFulfillmentCost);

    return { 
      ...order, 
      salePrice: isWithdrawal ? 0 : Number(order.salePrice || 0),
      revenue: Number(revenue) || 0, 
      fulfillmentCost: Number(totalFulfillmentCost) || 0, 
      margin: Number(margin) || 0, 
      leadTime: Number(traces.length > 0 ? (traces.reduce((s, v) => s + (v.daysToSale || 0), 0) / traces.length).toFixed(0) : 0),
      appliedCostsDetail: finalAppliedCosts // UI에서 바로 반복문 돌릴 수 있게 가공된 데이터 전달
    };
  });
};

/**
 * 3. 계층형 재고 및 보관료 정산 (중앙 물류 센터 고정 반영)
 */
export const calculateHierarchicalInventory = (fifoEngine, products = [], vendors = [], costMaster = []) => {
  const currentDate = new Date();
  const groups = {};
  const pool = fifoEngine?.inventoryPool || [];

  pool.forEach(batch => {
    const p = products.find(p => p.id === batch.productId);
    const inQty = Number(batch.quantity || 0);
    const remQty = Number(batch.remainingQty || 0);
    const soldQty = Math.max(0, inQty - remQty);

    if (!groups[batch.productId]) {
      groups[batch.productId] = {
        productId: batch.productId,
        productName: p?.name || '알 수 없음',
        totalInbound: 0,
        totalSold: 0,
        totalStock: 0,
        totalFee: 0,
        vendorDetails: {}
      };
    }

    const vId = batch.vendorId;
    const returnCenter = vendors.find(v => v.isReturnCenter || v.id === 'CENTRAL_RETURN_HUB');
    const vName = vId === returnCenter?.id 
      ? returnCenter?.name || '중앙 반품 물류 센터' 
      : (vendors.find(v => v.id === vId)?.name || '기타 거점');

    if (!groups[batch.productId].vendorDetails[vId]) {
      const pDefaultCosts = p?.defaultCosts?.[vId] || [];
      let storagePolicy = costMaster.find(c => 
        c.vendorId === vId && 
        (c.category === '보관' || c.name?.includes('보관')) && 
        pDefaultCosts.includes(c.id)
      );
      if (!storagePolicy) {
        storagePolicy = costMaster.find(c => 
          c.vendorId === vId && 
          (c.category === '보관' || c.name?.includes('보관'))
        );
      }
      
      groups[batch.productId].vendorDetails[vId] = {
        vendorName: vName,
        storagePolicy: storagePolicy?.name || '미설정',
        vendorInbound: 0,
        vendorSold: 0,
        vendorStock: 0,
        vendorFee: 0,
        batches: [],
        policyObj: storagePolicy
      };
    }

    const vD = groups[batch.productId].vendorDetails[vId];
    const days = Math.max(0, Math.floor((currentDate - new Date(batch.date)) / 86400000));

    let fee = 0;
    if (vD.policyObj && batch.remainingQty > 0) {
      const freeDays = (vD.policyObj.freeDays !== undefined) ? Number(vD.policyObj.freeDays) : 0;
      const chargeableDays = Math.max(0, days - freeDays);
      if (chargeableDays > 0) {
        const rackDivisor = Number(p?.unitsPerRack || 1);
        const amount = Number(vD.policyObj.amount || 0) / rackDivisor;
        if (vD.policyObj.unitType === '일보관') fee = amount * chargeableDays * batch.remainingQty;
        else if (vD.policyObj.unitType === '월보관') fee = amount * Math.ceil(chargeableDays / 30) * batch.remainingQty;
        else fee = amount * batch.remainingQty;
      }
    }

    groups[batch.productId].totalInbound += inQty;
    groups[batch.productId].totalSold += soldQty;
    groups[batch.productId].totalStock += remQty;
    groups[batch.productId].totalFee += Number(fee || 0);

    vD.vendorInbound += inQty;
    vD.vendorSold += soldQty;
    vD.vendorStock += remQty;
    vD.vendorFee += Number(fee || 0);
    vD.batches.push({ ...batch, storedDays: days, accruedFee: Number(fee || 0) });
  });

  return Object.values(groups);
};

/**
 * 4. 대시보드 통계 지표 추출
 */
export const getDashboardStats = (processedOrders = [], hierarchicalInventory = [], products = [], vendors = [], promotions = [], dateRange = { from: '', to: '' }) => {
  const today = new Date();
  const { from, to } = dateRange;

  // 필수 데이터 부재 시 빈 결과 반환
  if (!products.length) return { inboundRequired: [], highFeeProducts: [], expiringPromos: [] };

  // 0. 날짜 필터링 (Portfolio 로직과 데이터 정합성 유지)
  const filteredOrders = (from || to) 
    ? processedOrders.filter(o => {
        if (!o.date) return false;
        const orderDate = String(o.date).substring(0, 10);
        if (from && orderDate < from) return false;
        if (to && orderDate > to) return false;
        return true;
      })
    : processedOrders;

  // 1. 입고 권고 리스트 (Portfolio 로직 이식)
  const inboundRequired = products.map(product => {
    // 해당 상품의 주문 데이터 (반품/입고 제외)
    const outboundOrders = filteredOrders.filter(o => 
      String(o.productId) === String(product.id) && 
      o.type !== '반품' && 
      !o.type?.includes('입고')
    );
    const outboundQty = outboundOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);
    
    // 분석 기간 계산
    let analysisPeriod = 30;
    if (from && to) {
      const ms = new Date(to).getTime() - new Date(from).getTime();
      analysisPeriod = Math.max(1, ms / (1000 * 60 * 60 * 24));
    } else if (outboundOrders.length > 1) {
      const dates = outboundOrders.map(o => new Date(o.date).getTime());
      analysisPeriod = Math.max(1, (Math.max(...dates) - Math.min(...dates)) / (1000 * 60 * 60 * 24));
    }

    const dailySales = outboundQty / analysisPeriod;
    const expected30DayDemand = Math.ceil(dailySales * 30);
    
    // 현재고 파악
    const invInfo = hierarchicalInventory.find(i => String(i.productId) === String(product.id));
    const currentStock = invInfo?.totalStock || 0;
    const gap = Math.max(0, expected30DayDemand - currentStock);

    return {
      productId: product.id,
      productName: product.name,
      currentStock,
      targetStock: expected30DayDemand,
      gap
    };
  })
  .filter(item => item.gap > 0)
  .sort((a, b) => b.gap - a.gap)
  .slice(0, 5);

  const highFeeProducts = [...(Array.isArray(hierarchicalInventory) ? hierarchicalInventory : [])].sort((a, b) => b.totalFee - a.totalFee).slice(0, 5);
  const expiringPromos = (Array.isArray(promotions) ? promotions : []).filter(p => p.endDate && (new Date(p.endDate) - today) / 86400000 <= 3);

  return { inboundRequired, highFeeProducts, expiringPromos };
};

/**
 * ISO 주차 ID(예: 2026_32) 또는 날짜(예: 2026-08-05)를 '8월 1주차' 형태의 가독성 있는 라벨로 변환합니다.
 */
export function formatWeekIdToWeekLabel(weekId) {
  if (!weekId) return '';
  const str = String(weekId).trim();

  // 1) 이미 '8월 1주차', '7월 2주차' 형태로 되어 있는 경우
  if (str.includes('월') && str.includes('주')) {
    return str;
  }

  // 2) 'YYYY_WW' 또는 'YYYY_WW_part1' 형태인 경우 (예: '2026_32')
  if (str.includes('_')) {
    const parts = str.split('_');
    const year = parseInt(parts[0], 10);
    const week = parseInt(parts[1], 10);
    if (!isNaN(year) && !isNaN(week)) {
      // ISO 8601 기준: 1월 4일이 속한 주가 Week 1
      const jan4 = new Date(year, 0, 4);
      const jan4Day = jan4.getDay() || 7; // 일요일은 7
      const week1Mon = new Date(jan4);
      week1Mon.setDate(jan4.getDate() - jan4Day + 1);

      // 해당 주차의 목요일(Thursday) 기준 날짜 계산
      const targetThu = new Date(week1Mon);
      targetThu.setDate(week1Mon.getDate() + (week - 1) * 7 + 3);

      const month = targetThu.getMonth() + 1;
      const day = targetThu.getDate();
      const weekNum = Math.min(5, Math.max(1, Math.ceil(day / 7)));
      return `${month}월 ${weekNum}주차`;
    }
  }

  // 3) 'YYYY-MM-DD' 날짜 형태인 경우 (예: '2026-08-05')
  if (str.match(/^\d{4}-\d{2}-\d{2}/)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const month = d.getMonth() + 1;
      const day = d.getDate();
      const weekNum = Math.min(5, Math.max(1, Math.ceil(day / 7)));
      return `${month}월 ${weekNum}주차`;
    }
  }

  return str;
}

/**
 * 브랜드명을 정규화하여 통일된 브랜드명(예: '맥스엘리트')으로 반환합니다.
 */
export function normalizeBrandName(rawBrand, productName = '') {
  let b = String(rawBrand || '').trim();

  // 원본 브랜드 정보가 없거나 '기타'일 때 제품명 첫 단어 추출
  if (!b || b === '기타' || b === 'undefined') {
    b = String(productName).trim().split(/\s+/)[0] || '';
  }

  // 괄호 제거 (예: "맥스엘리트(MAXELITE)" -> "맥스엘리트")
  if (b.includes('(')) {
    b = b.split('(')[0].trim();
  }

  if (b.includes('맥스엘리트') || /^maxelite/i.test(b)) return '맥스엘리트';
  if (b.includes('FulfillFlow') || /^fulfillflow/i.test(b)) return 'SampleBrand';
  if (b.includes('FSP') || /fsp/i.test(b) || b.includes('VITA') || /vita/i.test(b)) return 'FSP';
  if (b.includes('쿨러마스터') || /coolermaster/i.test(b)) return '쿨러마스터';
  if (b.includes('시소닉') || /seasonic/i.test(b)) return '시소닉';
  if (b.includes('잘만') || /zalman/i.test(b)) return '잘만';
  if (b.includes('SuperFlower') || /superflower/i.test(b) || b.includes('슈퍼플라워')) return 'SuperFlower';
  if (b.includes('몬스타') || /monstar/i.test(b)) return '몬스타';
  if (b.includes('앱코') || /abko/i.test(b)) return '앱코';
  if (b.includes('다크플래쉬') || /darkflash/i.test(b)) return 'darkFlash';
  if (b.includes('3RSYS') || /3rsys/i.test(b) || b.includes('쓰리알시스')) return '3RSYS';
  if (b.includes('커세어') || /corsair/i.test(b)) return 'Corsair';
  if (b.includes('안텍') || /antec/i.test(b)) return 'Antec';

  return b || '기타';
}

