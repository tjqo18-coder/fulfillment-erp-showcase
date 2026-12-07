import React, { useState, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import { collection, onSnapshot, doc, setDoc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { 
  Calculator, Plus, Trash2, Download, Settings, 
  RefreshCw, Play, Info, Save, FolderOpen
} from 'lucide-react';

export default function PriceCalculator({ products = [], inbounds = [], vendors = [], getCollectionRef, currentUserData }) {
  // 글로벌 설정 (환율, 물류비, 채널별 마진/수수료 역산율 %)
  const [globalSettings, setGlobalSettings] = useState({
    exchangeRate: 1350,
    shippingRate: 5,
    distMarginRate: 10,     // 우리 총판 마진율 (%)
    compuzoneMarginRate: 12, // 우리 컴퓨존 마진율 (%)
    retailMarginRate: 8,     // 총판 유통 마진율 (%)
    cardMarginRate: 3,       // 카드가 수수료 역산율 (%)
    roundingUnit: '1'        // 최종 가격 단위 조절 ('1', '100_round', '100_floor', '100_ceil', '1000_round', '1000_floor', '1000_ceil')
  });

  // 단가표 항목 리스트
  const [pricingList, setPricingList] = useState([]);
  // 프리셋 목록
  const [presets, setPresets] = useState([]);
  
  // 로딩 및 임시 상태
  const [isLoading, setIsLoading] = useState(true);
  const [isSettingsSaving, setIsSettingsSaving] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  
  // 시뮬레이션용 환율 임시 입력 상태
  const [simExchangeRate, setSimExchangeRate] = useState('');
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const [overrideLockedExchangeRate, setOverrideLockedExchangeRate] = useState(false);

  // 입고 이력 팝업에 표시할 제품 정보
  const [activeInboundHistoryProduct, setActiveInboundHistoryProduct] = useState(null);

  // 본사 PO 입고 내역 데이터 및 등록 모달 상태
  const [poInbounds, setPoInbounds] = useState([]);
  const [isPoRegisterModalOpen, setIsPoRegisterModalOpen] = useState(false);
  const [editingPo, setEditingPo] = useState(null);
  const [newPo, setNewPo] = useState({
    productId: '',
    productName: '',
    date: new Date().toISOString().split('T')[0],
    quantity: '',
    exchangeRate: '',
    fob: ''
  });
  
  // 신규 품목 추가 폼 상태 (수익율 % 입력 위주)
  const [newRow, setNewRow] = useState({
    productId: '', // SKU 마스터 연동 시 ID
    productName: '',
    fob: 0,
    exchangeRate: '',         // 비어있으면 글로벌 설정 적용 (개별 환율)
    shippingRate: '',         // 비어있으면 글로벌 설정 적용
    distMarginRate: '',       // 우리 총판 마진율 % (비어있으면 글로벌)
    compuzoneMarginRate: '',   // 우리 컴퓨존 마진율 % (비어있으면 글로벌)
    retailMarginRate: '',     // 총판 유통 마진율 % (비어있으면 글로벌)
    cardMarginRate: '',       // 카드가 수수료 % (비어있으면 글로벌)
    roundingUnit: ''          // 개별 가격 조절 단위 (비어있으면 글로벌)
  });

  // 1. 글로벌 설정 실시간 구독
  useEffect(() => {
    if (!getCollectionRef) return;
    const docRef = doc(getCollectionRef('priceSettings'), 'default');
    const unsub = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setGlobalSettings({
          exchangeRate: Number(data.exchangeRate) || 1350,
          shippingRate: Number(data.shippingRate) || 5,
          distMarginRate: Number(data.distMarginRate) || 10,
          compuzoneMarginRate: Number(data.compuzoneMarginRate) || 12,
          retailMarginRate: Number(data.retailMarginRate) || 8,
          cardMarginRate: Number(data.cardMarginRate) || 3,
          roundingUnit: data.roundingUnit || '1'
        });
      } else {
        // 기본값으로 문서 생성
        setDoc(docRef, {
          exchangeRate: 1350,
          shippingRate: 5,
          distMarginRate: 10,
          compuzoneMarginRate: 12,
          retailMarginRate: 8,
          cardMarginRate: 3,
          roundingUnit: '1'
        });
      }
    });
    return () => unsub();
  }, [getCollectionRef]);

  // 2. 단가표 목록 실시간 구독
  useEffect(() => {
    if (!getCollectionRef) return;
    const colRef = getCollectionRef('productPricings');
    const unsub = onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({
        ...d.data(),
        firestoreId: d.id
      }));
      // 정렬 순서: 생성시간이 있으면 생성시간 순, 없으면 이름 순
      list.sort((a, b) => {
        if (a.createdAt && b.createdAt) return b.createdAt - a.createdAt;
        return String(a.productName || '').localeCompare(String(b.productName || ''));
      });
      setPricingList(list);
      setIsLoading(false);
    });
    return () => unsub();
  }, [getCollectionRef]);

  // 3. 설정 프리셋 목록 실시간 구독
  useEffect(() => {
    if (!getCollectionRef) return;
    const colRef = getCollectionRef('pricePresets');
    const unsub = onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({
        ...d.data(),
        firestoreId: d.id
      }));
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setPresets(list);
    });
    return () => unsub();
  }, [getCollectionRef]);

  // 4. 본사 PO 입고 내역 실시간 구독
  useEffect(() => {
    if (!getCollectionRef) return;
    const colRef = getCollectionRef('poInbounds');
    const unsub = onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({
        ...d.data(),
        firestoreId: d.id
      }));
      // 정렬: 입고일 최신순, 같으면 생성순
      list.sort((a, b) => {
        if (a.date !== b.date) {
          return String(b.date || '').localeCompare(String(a.date || ''));
        }
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      setPoInbounds(list);
    });
    return () => unsub();
  }, [getCollectionRef]);

  // 글로벌 설정 저장
  const handleSaveGlobalSettings = async (e) => {
    e.preventDefault();
    if (!getCollectionRef) return;
    setIsSettingsSaving(true);
    try {
      const docRef = doc(getCollectionRef('priceSettings'), 'default');
      await setDoc(docRef, {
        exchangeRate: Number(globalSettings.exchangeRate),
        shippingRate: Number(globalSettings.shippingRate),
        distMarginRate: Number(globalSettings.distMarginRate),
        compuzoneMarginRate: Number(globalSettings.compuzoneMarginRate),
        retailMarginRate: Number(globalSettings.retailMarginRate),
        cardMarginRate: Number(globalSettings.cardMarginRate),
        roundingUnit: globalSettings.roundingUnit || '1'
      });
      alert('기준 설정이 성공적으로 저장되었습니다.');
    } catch (err) {
      console.error(err);
      alert('설정 저장 중 오류가 발생했습니다.');
    } finally {
      setIsSettingsSaving(false);
    }
  };

  // 프리셋 신규 저장
  const handleSavePreset = async () => {
    if (!getCollectionRef) return;
    const name = window.prompt('저장할 설정 프리셋 이름을 입력해 주세요:');
    if (!name || !name.trim()) return;

    try {
      const colRef = getCollectionRef('pricePresets');
      await addDoc(colRef, {
        name: name.trim(),
        exchangeRate: Number(globalSettings.exchangeRate),
        shippingRate: Number(globalSettings.shippingRate),
        distMarginRate: Number(globalSettings.distMarginRate),
        compuzoneMarginRate: Number(globalSettings.compuzoneMarginRate),
        retailMarginRate: Number(globalSettings.retailMarginRate),
        cardMarginRate: Number(globalSettings.cardMarginRate),
        roundingUnit: globalSettings.roundingUnit || '1',
        createdAt: Date.now()
      });
      alert(`"${name}" 프리셋이 성공적으로 저장되었습니다.`);
    } catch (err) {
      console.error(err);
      alert('프리셋 저장 중 오류가 발생했습니다.');
    }
  };

  // 프리셋 적용
  const handleLoadPreset = async (presetId) => {
    if (!presetId) return;
    const selected = presets.find(p => p.firestoreId === presetId);
    if (!selected) return;

    setSelectedPresetId(presetId);

    const updated = {
      exchangeRate: Number(selected.exchangeRate) || 1350,
      shippingRate: Number(selected.shippingRate) || 5,
      distMarginRate: Number(selected.distMarginRate) || 10,
      compuzoneMarginRate: Number(selected.compuzoneMarginRate) || 12,
      retailMarginRate: Number(selected.retailMarginRate) || 8,
      cardMarginRate: Number(selected.cardMarginRate) || 3,
      roundingUnit: selected.roundingUnit || '1'
    };

    setGlobalSettings(updated);
    
    // DB의 기본 글로벌 세팅에도 즉시 덮어씌움
    if (getCollectionRef) {
      try {
        const docRef = doc(getCollectionRef('priceSettings'), 'default');
        await setDoc(docRef, updated);
      } catch (e) {
        console.error('글로벌 세팅 동기화 실패:', e);
      }
    }
  };

  // 프리셋 삭제
  const handleDeletePreset = async (e, presetId) => {
    e.stopPropagation();
    if (!getCollectionRef) return;
    if (!window.confirm('선택한 프리셋을 정말 삭제하시겠습니까?')) return;

    try {
      const docRef = doc(getCollectionRef('pricePresets'), presetId);
      await deleteDoc(docRef);
      if (selectedPresetId === presetId) {
        setSelectedPresetId('');
      }
    } catch (err) {
      console.error(err);
      alert('프리셋 삭제 실패');
    }
  };

  // 신규 품목 추가
  const handleAddRow = async (e) => {
    e.preventDefault();
    if (!getCollectionRef) return;
    if (!newRow.productName.trim()) {
      alert('제품명을 입력하거나 선택해 주세요.');
      return;
    }

    try {
      const colRef = getCollectionRef('productPricings');
      await addDoc(colRef, {
        productId: newRow.productId || '',
        productName: newRow.productName.trim(),
        fob: Number(newRow.fob) || 0,
        exchangeRate: newRow.exchangeRate === '' ? null : Number(newRow.exchangeRate),
        shippingRate: newRow.shippingRate === '' ? null : Number(newRow.shippingRate),
        distMarginRate: newRow.distMarginRate === '' ? null : Number(newRow.distMarginRate),
        compuzoneMarginRate: newRow.compuzoneMarginRate === '' ? null : Number(newRow.compuzoneMarginRate),
        retailMarginRate: newRow.retailMarginRate === '' ? null : Number(newRow.retailMarginRate),
        cardMarginRate: newRow.cardMarginRate === '' ? null : Number(newRow.cardMarginRate),
        roundingUnit: newRow.roundingUnit === '' ? null : newRow.roundingUnit,
        createdAt: Date.now()
      });

      // 폼 초기화
      setNewRow({
        productId: '',
        productName: '',
        fob: 0,
        exchangeRate: '',
        shippingRate: '',
        distMarginRate: '',
        compuzoneMarginRate: '',
        retailMarginRate: '',
        cardMarginRate: ''
      });
    } catch (err) {
      console.error(err);
      alert('단가 추가 중 오류가 발생했습니다.');
    }
  };

  // 품목 삭제
  const handleDeleteRow = async (firestoreId) => {
    if (!getCollectionRef) return;
    if (!window.confirm('정말 이 품목을 단가표에서 삭제하시겠습니까?')) return;
    try {
      const docRef = doc(getCollectionRef('productPricings'), firestoreId);
      await deleteDoc(docRef);
    } catch (err) {
      console.error(err);
      alert('삭제 중 오류가 발생했습니다.');
    }
  };

  // 인라인 수정값 업데이트 (onBlur 시 실행)
  const handleUpdateInline = async (firestoreId, field, value) => {
    if (!getCollectionRef) return;
    try {
      const docRef = doc(getCollectionRef('productPricings'), firestoreId);
      let parsedValue = value;
      if (field === 'productName') {
        parsedValue = value.trim();
      } else if (
        field === 'distRounding' || 
        field === 'compRounding' || 
        field === 'retailRounding' || 
        field === 'cardRounding' ||
        field === 'roundingUnit'
      ) {
        parsedValue = value === '' ? null : value;
      } else if (
        field === 'exchangeRate' ||
        field === 'shippingRate' || 
        field === 'distMarginRate' || 
        field === 'compuzoneMarginRate' || 
        field === 'retailMarginRate' || 
        field === 'cardMarginRate'
      ) {
        parsedValue = value === '' ? null : Number(value);
      } else {
        parsedValue = Number(value) || 0;
      }
      
      await updateDoc(docRef, {
        [field]: parsedValue
      });
    } catch (err) {
      console.error(err);
    }
  };

  // SKU 마스터 선택 시 자동완성
  const handleSkuSelect = (prodId) => {
    if (!prodId) {
      setNewRow(prev => ({ ...prev, productId: '', productName: '' }));
      return;
    }
    const selected = products.find(p => p.id === prodId);
    if (selected) {
      setNewRow(prev => ({
        ...prev,
        productId: selected.id,
        productName: selected.name,
      }));
    }
  };

  // 본사 PO 입고 내역 등록
  const handleRegisterPo = async (e) => {
    e.preventDefault();
    if (!getCollectionRef) return;
    if (!newPo.productName.trim() || !newPo.quantity) {
      alert('제품과 수량을 입력해 주세요.');
      return;
    }

    try {
      const colRef = getCollectionRef('poInbounds');
      await addDoc(colRef, {
        productId: newPo.productId || '',
        productName: newPo.productName.trim(),
        date: newPo.date,
        quantity: Number(newPo.quantity) || 0,
        exchangeRate: newPo.exchangeRate === '' ? null : Number(newPo.exchangeRate),
        fob: newPo.fob === '' ? null : Number(newPo.fob),
        createdAt: Date.now()
      });
      alert('본사 PO 입고 내역이 성공적으로 등록되었습니다.');
      setIsPoRegisterModalOpen(false);
      // 폼 초기화
      setNewPo({
        productId: '',
        productName: '',
        date: new Date().toISOString().split('T')[0],
        quantity: '',
        exchangeRate: '',
        fob: ''
      });
    } catch (err) {
      console.error(err);
      alert('PO 등록 중 오류가 발생했습니다.');
    }
  };

  // PO 단가 정보(환율/FOB)를 단가 계산기 행에 적용
  const handleApplyPoToPricing = async (po) => {
    if (!getCollectionRef || !activeInboundHistoryProduct) return;
    try {
      const docRef = doc(getCollectionRef('productPricings'), activeInboundHistoryProduct.firestoreId);
      
      const updateData = {};
      if (po.exchangeRate !== null && po.exchangeRate !== undefined) {
        updateData.exchangeRate = Number(po.exchangeRate);
      }
      if (po.fob !== null && po.fob !== undefined) {
        updateData.fob = Number(po.fob);
      }

      if (Object.keys(updateData).length === 0) {
        alert('이 PO 건에는 적용할 단가 정보(환율 또는 FOB)가 등록되어 있지 않습니다.');
        return;
      }

      await updateDoc(docRef, updateData);
      
      // 로컬 입력값 상태 동기화 (즉시 UI 업데이트가 되도록 처리)
      if (po.exchangeRate !== null && po.exchangeRate !== undefined) {
        setLocalInputs(prev => ({
          ...prev,
          [`${activeInboundHistoryProduct.firestoreId}_exchangeRate`]: Number(po.exchangeRate)
        }));
      }
      if (po.fob !== null && po.fob !== undefined) {
        setLocalInputs(prev => ({
          ...prev,
          [`${activeInboundHistoryProduct.firestoreId}_fob`]: Number(po.fob)
        }));
      }

      alert(`[${activeInboundHistoryProduct.productName}] 제품에 선택한 PO의 단가 정보(환율: ${po.exchangeRate}원, FOB: $${po.fob})가 성공적으로 적용되었습니다.`);
      setActiveInboundHistoryProduct(null);
    } catch (err) {
      console.error(err);
      alert('단가 적용 중 오류가 발생했습니다.');
    }
  };

  // PO 정보 삭제
  const handleDeletePo = async (poId) => {
    if (!getCollectionRef) return;
    if (!window.confirm('정말 이 PO 입고 내역을 삭제하시겠습니까?')) return;
    try {
      const docRef = doc(getCollectionRef('poInbounds'), poId);
      await deleteDoc(docRef);
      alert('PO 입고 내역이 성공적으로 삭제되었습니다.');
    } catch (err) {
      console.error(err);
      alert('PO 삭제 중 오류가 발생했습니다.');
    }
  };

  // PO 정보 수정 저장
  const handleUpdatePoSubmit = async (e) => {
    e.preventDefault();
    if (!getCollectionRef || !editingPo) return;
    try {
      const docRef = doc(getCollectionRef('poInbounds'), editingPo.firestoreId);
      await updateDoc(docRef, {
        productName: editingPo.productName.trim(),
        date: editingPo.date,
        quantity: Number(editingPo.quantity) || 0,
        exchangeRate: editingPo.exchangeRate === '' || editingPo.exchangeRate === null ? null : Number(editingPo.exchangeRate),
        fob: editingPo.fob === '' || editingPo.fob === null ? null : Number(editingPo.fob)
      });
      alert('PO 입고 내역이 성공적으로 수정되었습니다.');
      setEditingPo(null);
    } catch (err) {
      console.error(err);
      alert('PO 수정 중 오류가 발생했습니다.');
    }
  };

  // PO 등록 시 역산 단가표 제품 선택 시 자동완성
  const handlePoPricingSelect = (pricingDocId) => {
    if (!pricingDocId) {
      setNewPo(prev => ({ ...prev, productId: '', productName: '', fob: '', exchangeRate: '' }));
      return;
    }
    const selected = pricingList.find(p => p.firestoreId === pricingDocId);
    if (selected) {
      setNewPo(prev => ({
        ...prev,
        productId: selected.productId || '',
        productName: selected.productName,
        fob: selected.fob || '',
        exchangeRate: selected.exchangeRate || ''
      }));
    }
  };

  // 실시간 환율 적용 (시뮬레이션 모드 여부에 따름)
  const activeExchangeRate = isSimulationMode && simExchangeRate !== '' 
    ? Number(simExchangeRate) 
    : globalSettings.exchangeRate;

  const effectiveExchangeRate = activeExchangeRate;

  // 가격 단위 조절 유틸리티 함수 (1원/100원/1,000원 단위 반올림, 절사, 올림)
  const applyPriceRounding = (price, unitOption) => {
    const p = Number(price) || 0;
    if (!unitOption || unitOption === '1') return p;
    if (unitOption === '100_round') return Math.round(p / 100) * 100;
    if (unitOption === '100_floor') return Math.floor(p / 100) * 100;
    if (unitOption === '100_ceil') return Math.ceil(p / 100) * 100;
    if (unitOption === '1000_round') return Math.round(p / 1000) * 1000;
    if (unitOption === '1000_floor') return Math.floor(p / 1000) * 1000;
    if (unitOption === '1000_ceil') return Math.ceil(p / 1000) * 1000;
    return p;
  };

  // 안전한 마진율 역산 계산 함수
  const calculateReversePrice = (cost, ratePercent) => {
    const rate = Math.min(99.99, Number(ratePercent) || 0); // 최대 99.99% 제한
    return Math.round(cost / (1 - rate / 100));
  };

  // 단가 계산 유틸리티 함수 (부가세 1.1 반영 및 역산 체인)
  const calculatePricingDetails = (item) => {
    const fob = Number(item.fob) || 0;
    
    // 개별 환율 고정 적용
    // (시뮬레이션 모드에서 overrideLockedExchangeRate가 true이면 개별 고정과 상관없이 시뮬레이션 환율 적용)
    let itemExchangeRate = activeExchangeRate;
    if (!isSimulationMode || !overrideLockedExchangeRate) {
      if (item.exchangeRate !== null && item.exchangeRate !== undefined && item.exchangeRate !== '') {
        itemExchangeRate = Number(item.exchangeRate);
      }
    }

    // 개별 %가 비어있으면 글로벌 세팅 연동
    const shipping = item.shippingRate !== null && item.shippingRate !== undefined && item.shippingRate !== ''
      ? Number(item.shippingRate) 
      : globalSettings.shippingRate;

    const distMarginRate = item.distMarginRate !== null && item.distMarginRate !== undefined && item.distMarginRate !== ''
      ? Number(item.distMarginRate)
      : globalSettings.distMarginRate;

    const compuzoneMarginRate = item.compuzoneMarginRate !== null && item.compuzoneMarginRate !== undefined && item.compuzoneMarginRate !== ''
      ? Number(item.compuzoneMarginRate)
      : globalSettings.compuzoneMarginRate;

    const retailMarginRate = item.retailMarginRate !== null && item.retailMarginRate !== undefined && item.retailMarginRate !== ''
      ? Number(item.retailMarginRate)
      : globalSettings.retailMarginRate;

    const cardMarginRate = item.cardMarginRate !== null && item.cardMarginRate !== undefined && item.cardMarginRate !== ''
      ? Number(item.cardMarginRate)
      : globalSettings.cardMarginRate;

    // 4개 가격 컬럼별 독립 단위 지정 (개별 설정 우선 -> 없으면 글로벌 항목별 단위 -> 없으면 '1')
    const effectiveDistRounding = (item.distRounding !== null && item.distRounding !== undefined && item.distRounding !== '')
      ? item.distRounding
      : (globalSettings.distRounding || globalSettings.roundingUnit || '1');

    const effectiveCompRounding = (item.compRounding !== null && item.compRounding !== undefined && item.compRounding !== '')
      ? item.compRounding
      : (globalSettings.compRounding || globalSettings.roundingUnit || '1');

    const effectiveRetailRounding = (item.retailRounding !== null && item.retailRounding !== undefined && item.retailRounding !== '')
      ? item.retailRounding
      : (globalSettings.retailRounding || globalSettings.roundingUnit || '1');

    const effectiveCardRounding = (item.cardRounding !== null && item.cardRounding !== undefined && item.cardRounding !== '')
      ? item.cardRounding
      : (globalSettings.cardRounding || globalSettings.roundingUnit || '1');

    // 1단계: 수입 부가세 가산 후 개별 물류비 마크업 계산
    // 수식: 한화원가 = (FOB * 환율 * 1.1) * (1 + 물류비 % / 100)
    const krwCost = Math.round((fob * itemExchangeRate * 1.1) * (1 + shipping / 100));

    // 2단계: 우리 총판 공급가
    const rawDistributorPrice = calculateReversePrice(krwCost, distMarginRate);
    const distributorPrice = applyPriceRounding(rawDistributorPrice, effectiveDistRounding);

    // 3단계: 우리 컴퓨존 공급가
    const rawCompuzonePrice = calculateReversePrice(krwCost, compuzoneMarginRate);
    const compuzonePrice = applyPriceRounding(rawCompuzonePrice, effectiveCompRounding);

    // 4단계: 유통가 = 총판 공급가 / (1 - 총판 유통 마진율%)
    const rawRetailPrice = calculateReversePrice(distributorPrice, retailMarginRate);
    const retailPrice = applyPriceRounding(rawRetailPrice, effectiveRetailRounding);

    // 5단계: 최종 카드가 = 유통가 / (1 - 카드가 수수료 역산율%)
    const rawCardPrice = calculateReversePrice(retailPrice, cardMarginRate);
    const cardPrice = applyPriceRounding(rawCardPrice, effectiveCardRounding);

    // 검증용 마진액 산출 (조정된 최종 금액 기준 정밀 재산출)
    const ourDistMargin = distributorPrice - krwCost;
    const ourCompMargin = compuzonePrice - krwCost;
    const distMargin = retailPrice - distributorPrice; // 총판의 마진액 (유통가 - 총판공급가)

    return {
      krwCost,
      distributorPrice,
      compuzonePrice,
      retailPrice,
      cardPrice,
      ourDistMargin,
      ourCompMargin,
      distMargin,
      activeExchangeRate: itemExchangeRate,
      activeShippingRate: shipping,
      activeDistMarginRate: distMarginRate,
      activeCompuzoneMarginRate: compuzoneMarginRate,
      activeRetailMarginRate: retailMarginRate,
      activeCardMarginRate: cardMarginRate
    };
  };

  // 마진율 스타일링 헬퍼
  const getMarginBadgeClass = (rate) => {
    if (rate < 0) return 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400 border border-red-100 dark:border-red-900/50';
    if (rate === 0) return 'bg-gray-50 text-gray-500 dark:bg-gray-800/40 dark:text-gray-400 border border-gray-100 dark:border-gray-700/50';
    if (rate < 5) return 'bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400 border border-orange-100 dark:border-orange-900/50';
    if (rate < 15) return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50';
    return 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50';
  };

  // 엑셀(CSV) 다운로드 함수
  const handleExportCSV = () => {
    if (pricingList.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }

    const headers = [
      '제품 ID', '제품명', 'FOB (USD)', '적용 환율 (원)', '물류비 (%)', '한화원가 (부가세 1.1 포함 KRW)', 
      '우리 총판 마진율 (%)', '총판 공급가 (KRW)', '우리 총판 마진액',
      '우리 컴퓨존 마진율 (%)', '컴퓨존 공급가 (KRW)', '우리 컴퓨존 마진액',
      '총판 유통 마진율 (%)', '유통가 (KRW)', '총판 유통 마진액',
      '카드가 수수료 (%)', '최종 카드가 (KRW)'
    ];

    const rows = pricingList.map(item => {
      const calc = calculatePricingDetails(item);
      return [
        item.productId || '-',
        item.productName,
        item.fob,
        calc.activeExchangeRate,
        calc.activeShippingRate,
        calc.krwCost,
        calc.activeDistMarginRate,
        calc.distributorPrice,
        calc.ourDistMargin,
        calc.activeCompuzoneMarginRate,
        calc.compuzonePrice,
        calc.ourCompMargin,
        calc.activeRetailMarginRate,
        calc.retailPrice,
        calc.distMargin,
        calc.activeCardMarginRate,
        calc.cardPrice
      ];
    });

    const csvContent = "\uFEFF" + [
      headers.join(','),
      ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `제품단가표_부가세1.1역산체인_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 인라인 수정 시 즉시 업데이트되는 느낌을 주기 위한 로컬 임시 상태 관리 맵
  const [localInputs, setLocalInputs] = useState({});

  const handleLocalChange = (id, field, val) => {
    setLocalInputs(prev => ({
      ...prev,
      [`${id}_${field}`]: val
    }));
  };

  const getInputValue = (item, field) => {
    const key = `${item.firestoreId}_${field}`;
    if (localInputs[key] !== undefined) return localInputs[key];
    if (item[field] === null || item[field] === undefined) return '';
    return item[field];
  };

  const getEffectiveItem = (item) => {
    const effective = { ...item };
    ['exchangeRate', 'shippingRate', 'distMarginRate', 'compuzoneMarginRate', 'retailMarginRate', 'cardMarginRate', 'roundingUnit', 'distRounding', 'compRounding', 'retailRounding', 'cardRounding', 'fob'].forEach(field => {
      const key = `${item.firestoreId}_${field}`;
      if (localInputs[key] !== undefined) {
        effective[field] = localInputs[key] === '' ? null : localInputs[key];
      }
    });
    return effective;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-gray-900 dark:text-gray-100">
      <style>{`
        /* Chrome, Safari, Edge, Opera: number input spin button 제거 */
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        /* Firefox */
        input[type=number] {
          -moz-appearance: textfield;
        }
      `}</style>
      
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
            <Calculator size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                PRODUCT PRICING & SIMULATION ENGINE
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                기본 환율: {Number(effectiveExchangeRate || 0).toLocaleString()}원
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              제품 단가 시뮬레이션 및 마진 역산 계산기
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* 프리셋 로드 선택 드롭다운 */}
          <div className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-3 py-2 shadow-sm text-xs font-bold w-full sm:w-auto justify-between">
            <span className="text-gray-400 flex items-center gap-1.5 whitespace-nowrap"><FolderOpen size={14} /> 프리셋 적용:</span>
            <select
              className="bg-transparent border-none outline-none cursor-pointer max-w-[150px] font-black"
              value={selectedPresetId}
              onChange={e => handleLoadPreset(e.target.value)}
            >
              <option value="">프리셋 선택 안 함</option>
              {presets.map(p => (
                <option key={p.firestoreId} value={p.firestoreId}>{p.name}</option>
              ))}
            </select>
            {selectedPresetId && (
              <button 
                onClick={(e) => handleDeletePreset(e, selectedPresetId)}
                className="text-red-500 hover:text-red-700 ml-1"
                title="이 프리셋 삭제"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
          <button 
            onClick={() => setIsPoRegisterModalOpen(true)}
            className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/30 dark:hover:bg-indigo-950/50 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/30 px-4 py-2.5 rounded-2xl font-black text-xs transition-all w-full sm:w-auto justify-center"
          >
            <Plus size={14} />
            본사 PO 입고 등록
          </button>
          
          <button 
            onClick={handleSavePreset}
            className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-850 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-750 px-4 py-2.5 rounded-2xl font-black text-xs transition-all w-full sm:w-auto justify-center"
          >
            <Save size={14} />
            현재 설정을 프리셋으로 저장
          </button>

          <button 
            onClick={handleExportCSV}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-2xl font-black shadow-lg hover:shadow-indigo-500/20 active:scale-95 transition-all text-xs w-full sm:w-auto justify-center"
          >
            <Download size={14} />
            단가표 CSV 다운로드
          </button>
        </div>
      </div>

      {/* 설정 및 시뮬레이터 그리드 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* 글로벌 기준 설정 */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900/60 p-6 md:p-8 rounded-2xl border border-gray-100 dark:border-slate-800/80 shadow-2xl shadow-indigo-500/5">
          <h3 className="text-sm font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-5 flex items-center gap-2">
            <Settings size={16} />
            글로벌 기준 설정 (역산율 %)
          </h3>
          <form onSubmit={handleSaveGlobalSettings} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">기준 환율 (USD → KRW)</label>
              <div className="relative">
                <input 
                  type="number"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.exchangeRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, exchangeRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">원</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">기본 물류비 비율</label>
              <div className="relative">
                <input 
                  type="number"
                  step="0.01"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.shippingRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, shippingRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">우리 총판 마진율</label>
              <div className="relative">
                <input 
                  type="number"
                  step="0.1"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.distMarginRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, distMarginRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">우리 컴퓨존 마진율</label>
              <div className="relative">
                <input 
                  type="number"
                  step="0.1"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.compuzoneMarginRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, compuzoneMarginRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">총판 유통 마진율</label>
              <div className="relative">
                <input 
                  type="number"
                  step="0.1"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.retailMarginRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, retailMarginRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">카드가 수수료 역산율</label>
              <div className="relative">
                <input 
                  type="number"
                  step="0.1"
                  className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                  value={globalSettings.cardMarginRate}
                  onChange={e => setGlobalSettings(prev => ({ ...prev, cardMarginRate: e.target.value }))}
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">최종 가격 단위 조절</label>
              <select 
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-xs focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                value={globalSettings.roundingUnit || '1'}
                onChange={e => setGlobalSettings(prev => ({ ...prev, roundingUnit: e.target.value }))}
              >
                <option value="1">1원 단위 (기본 정밀 계산)</option>
                <option value="100_round">100원 단위 반올림</option>
                <option value="100_floor">100원 단위 절사 (버림)</option>
                <option value="100_ceil">100원 단위 올림</option>
                <option value="1000_round">1,000원 단위 반올림</option>
                <option value="1000_floor">1,000원 단위 절사 (버림)</option>
                <option value="1000_ceil">1,000원 단위 올림</option>
              </select>
            </div>
            <div className="sm:col-span-3 flex justify-end mt-2">
              <button 
                type="submit" 
                disabled={isSettingsSaving}
                className="bg-gray-800 dark:bg-slate-700 text-white hover:bg-gray-900 dark:hover:bg-slate-600 px-6 py-3 rounded-xl font-black text-xs transition-all flex items-center gap-2"
              >
                {isSettingsSaving ? '저장 중...' : '기준 설정 저장'}
              </button>
            </div>
          </form>
        </div>

        {/* 환율 시뮬레이터 */}
        <div className="bg-gradient-to-br from-indigo-900 to-indigo-950 text-white p-6 md:p-8 rounded-2xl shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-xs font-black text-indigo-300 uppercase tracking-widest flex items-center gap-2">
                <RefreshCw size={16} className={isSimulationMode ? 'animate-spin' : ''} />
                환율 변동 시뮬레이터
              </h3>
              {isSimulationMode && (
                <span className="bg-red-500/20 text-red-300 text-[9px] px-2 py-0.5 rounded-full font-black border border-red-500/30 animate-pulse">
                  시뮬레이션 중
                </span>
              )}
            </div>
            <p className="text-xs text-indigo-200 leading-relaxed mb-5 font-medium">
              실제 DB 설정을 해치지 않고 환율 변화에 따른 한화원가(부가세 10% 포함) 및 채널별 역산 가격(공급가, 유통가 등) 변동 추이를 임시 분석해봅니다.
            </p>
          </div>
          
          <div className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input 
                  type="number"
                  placeholder="예: 1400"
                  className="w-full bg-white/10 p-3 rounded-xl border border-white/10 text-white placeholder-indigo-300/60 font-bold text-sm outline-none focus:ring-2 focus:ring-white/20"
                  value={simExchangeRate}
                  onChange={e => setSimExchangeRate(e.target.value)}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-indigo-300 font-bold">원</span>
              </div>
              
              <button 
                onClick={() => {
                  if (simExchangeRate === '') {
                    alert('시뮬레이션할 환율을 입력해 주세요.');
                    return;
                  }
                  setIsSimulationMode(true);
                }}
                className={`px-5 py-3 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  isSimulationMode 
                    ? 'bg-amber-500 text-gray-900 hover:bg-amber-400' 
                    : 'bg-white text-indigo-900 hover:bg-indigo-50'
                }`}
              >
                <Play size={12} fill="currentColor" />
                {isSimulationMode ? '재적용' : '적용'}
              </button>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-indigo-200 cursor-pointer font-bold select-none pt-1">
              <input 
                type="checkbox"
                checked={overrideLockedExchangeRate}
                onChange={e => setOverrideLockedExchangeRate(e.target.checked)}
                className="rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 cursor-pointer"
              />
              🔒 개별 환율 고정(PO) 제품도 시뮬레이션 적용
            </label>
            
            {isSimulationMode && (
              <button 
                onClick={() => {
                  setIsSimulationMode(false);
                  setSimExchangeRate('');
                }}
                className="w-full text-center text-xs text-indigo-300 hover:text-white underline font-bold pt-1"
              >
                시뮬레이션 종료 (실제 환율 {globalSettings.exchangeRate}원 복구)
              </button>
            )}
          </div>
        </div>

      </div>

      {/* 신규 행 추가 등록 */}
      <div className="bg-white dark:bg-slate-900/60 p-6 md:p-8 rounded-2xl border border-gray-100 dark:border-slate-800/80 shadow-2xl shadow-indigo-500/5">
        <h3 className="text-sm font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-5 flex items-center gap-2">
          <Plus size={16} />
          새 단가 역산 품목 추가
        </h3>
        <form onSubmit={handleAddRow} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">제품명 (SKU 연동)</label>
            <div className="flex gap-2">
              <select 
                className="bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-xs focus:ring-2 focus:ring-indigo-500/20 max-w-[150px]"
                onChange={e => handleSkuSelect(e.target.value)}
                value={newRow.productId}
              >
                <option value="">SKU 연동 안 함</option>
                {products.map(p => (
                  <option key={p.firestoreId} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input 
                type="text"
                placeholder="제품명을 입력하세요"
                className="flex-1 bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.productName}
                onChange={e => setNewRow(prev => ({ ...prev, productName: e.target.value }))}
                required
              />
            </div>
          </div>
          
          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">FOB 가격 (USD)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.01"
                placeholder="0.00"
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.fob || ''}
                onChange={e => setNewRow(prev => ({ ...prev, fob: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">USD</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">개별 환율 (선택)</label>
            <div className="relative">
              <input 
                type="number"
                placeholder={`기본 ${globalSettings.exchangeRate}원`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.exchangeRate || ''}
                onChange={e => setNewRow(prev => ({ ...prev, exchangeRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">원</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">개별 물류비 % (선택)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.01"
                placeholder={`기본 ${globalSettings.shippingRate}%`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.shippingRate}
                onChange={e => setNewRow(prev => ({ ...prev, shippingRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">우리 총판 마진율 % (선택)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.1"
                placeholder={`기본 ${globalSettings.distMarginRate}%`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.distMarginRate}
                onChange={e => setNewRow(prev => ({ ...prev, distMarginRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">우리 컴퓨존 마진율 % (선택)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.1"
                placeholder={`기본 ${globalSettings.compuzoneMarginRate}%`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.compuzoneMarginRate}
                onChange={e => setNewRow(prev => ({ ...prev, compuzoneMarginRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">총판 유통 마진율 % (선택)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.1"
                placeholder={`기본 ${globalSettings.retailMarginRate}%`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.retailMarginRate}
                onChange={e => setNewRow(prev => ({ ...prev, retailMarginRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">카드가 수수료 % (선택)</label>
            <div className="relative">
              <input 
                type="number"
                step="0.1"
                placeholder={`기본 ${globalSettings.cardMarginRate}%`}
                className="w-full bg-gray-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                value={newRow.cardMarginRate}
                onChange={e => setNewRow(prev => ({ ...prev, cardMarginRate: e.target.value }))}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">%</span>
            </div>
          </div>

          <div className="md:col-span-4 flex justify-end mt-2">
            <button 
              type="submit" 
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3.5 rounded-xl font-black text-xs transition-all shadow-md flex items-center gap-2"
            >
              <Plus size={14} />
              단가표에 추가하기
            </button>
          </div>
        </form>
      </div>

      {/* 시뮬레이션 모드 활성화 안내 배너 */}
      {isSimulationMode && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-300 p-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-3">
            <RefreshCw className="animate-spin text-amber-600 dark:text-amber-400 flex-shrink-0" size={20} />
            <div>
              <span className="font-black text-sm block sm:inline">⚡ 환율 변동 시뮬레이션 가동 중: [{activeExchangeRate.toLocaleString()}원]</span>
              <span className="text-xs text-amber-700 dark:text-amber-400 sm:ml-2">
                {overrideLockedExchangeRate ? '(개별 고정 PO 제품까지 전체 포함 시뮬레이션)' : '(개별 고정 제품 제외)'}
              </span>
            </div>
          </div>
          <button
            onClick={() => {
              setIsSimulationMode(false);
              setSimExchangeRate('');
            }}
            className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-black transition-all shadow-xs whitespace-nowrap"
          >
            시뮬레이션 종료
          </button>
        </div>
      )}

      {/* 제품 단가표 테이블 */}
      <div className="bg-white dark:bg-slate-900/60 rounded-2xl border border-gray-100 dark:border-slate-800/80 shadow-2xl shadow-indigo-500/5 overflow-hidden">
        <div className="p-6 md:p-8 border-b border-gray-100 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h3 className="text-base font-black text-gray-800 dark:text-white flex items-center gap-2">
              역산 단가표 (수입 부가세 10% 선가산)
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              * 한화원가 = `(FOB * 환율 * 1.1) * (1 + 물류비 % / 100)` 수식으로 가산되어 원 단위 반올림 계산됩니다.
            </p>
          </div>
          <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/30 px-4 py-2 rounded-xl flex items-center gap-2">
            <Info size={14} />
            <span>적용 환율: <b>{activeExchangeRate.toLocaleString()}원</b></span>
          </div>
        </div>

        <ResponsiveTable minWidth="1700px" className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50 dark:bg-slate-850/50 border-b border-gray-100 dark:border-slate-800 text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <th className="py-4 px-5 w-64 min-w-[240px] sticky left-0 bg-gray-50 dark:bg-slate-900 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">제품명</th>
                <th className="py-4 px-4 w-32 min-w-[110px] text-center">FOB (USD)</th>
                <th className="py-4 px-4 w-36 min-w-[130px] text-center">적용 환율 (원)</th>
                <th className="py-4 px-4 w-28 min-w-[90px] text-center">물류비 (%)</th>
                <th className="py-4 px-4 text-right bg-gray-50/80 dark:bg-slate-800/40 w-36 min-w-[130px]">한화원가 (부가세포함)</th>
                
                <th className="py-4 px-4 border-l border-gray-100 dark:border-slate-800 w-28 min-w-[95px] text-center">총판 마진 (%)</th>
                <th className="py-4 px-4 text-right bg-brand-start/5 dark:bg-brand-end/5 w-32 min-w-[110px]">총판 공급가</th>
                
                <th className="py-4 px-4 border-l border-gray-100 dark:border-slate-800 w-28 min-w-[95px] text-center">컴퓨존 마진 (%)</th>
                <th className="py-4 px-4 text-right bg-emerald-500/5 w-32 min-w-[110px]">컴퓨존 공급가</th>
                
                <th className="py-4 px-4 border-l border-gray-100 dark:border-slate-800 w-28 min-w-[95px] text-center">총판 유통 (%)</th>
                <th className="py-4 px-4 text-right bg-blue-500/5 w-32 min-w-[110px]">유통가</th>
                
                <th className="py-4 px-4 border-l border-gray-100 dark:border-slate-800 w-28 min-w-[95px] text-center">카드가 (%)</th>
                <th className="py-4 px-4 text-right bg-indigo-500/10 dark:bg-indigo-950/40 w-36 min-w-[130px] text-indigo-600 dark:text-indigo-400">최종 카드가</th>
                
                <th className="py-4 px-5 text-center w-16 min-w-[60px]">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-xs font-bold text-gray-700 dark:text-gray-300">
              {isLoading ? (
                <tr>
                  <td colSpan="14" className="py-12 text-center text-gray-400 dark:text-gray-500">
                    단가표 데이터를 불러오는 중입니다...
                  </td>
                </tr>
              ) : pricingList.length === 0 ? (
                <tr>
                  <td colSpan="14" className="py-12 text-center text-gray-400 dark:text-gray-500">
                    등록된 단가 항목이 없습니다. 상단에서 추가해 주세요.
                  </td>
                </tr>
              ) : (
                pricingList.map(item => {
                  const effectiveItem = getEffectiveItem(item);
                  const calc = calculatePricingDetails(effectiveItem);
                  return (
                    <tr key={item.firestoreId} className="hover:bg-gray-55/30 dark:hover:bg-slate-800/20 transition-colors">
                      {/* 제품명 */}
                      <td className="py-4 px-5 w-64 min-w-[240px] sticky left-0 bg-white dark:bg-slate-900 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            className="flex-1 bg-transparent hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1.5 rounded-lg outline-none focus:bg-white dark:focus:bg-slate-700 focus:ring-1 focus:ring-indigo-500 font-bold"
                            value={getInputValue(item, 'productName')}
                            onChange={e => handleLocalChange(item.firestoreId, 'productName', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'productName', e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => setActiveInboundHistoryProduct(item)}
                            className="p-1 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                            title="입고 이력 조회"
                          >
                            <Info size={14} />
                          </button>
                        </div>
                        {item.productId && (
                          <span className="text-[9px] text-gray-400 font-mono block px-2 mt-0.5">SKU: {item.productId}</span>
                        )}
                      </td>
                      
                      {/* FOB USD */}
                      <td className="py-4 px-4">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <span className="text-gray-400 mr-1 font-mono text-[10px]">$</span>
                          <input
                            type="number"
                            step="0.01"
                            className="w-full bg-transparent outline-none font-bold text-right font-mono"
                            value={getInputValue(item, 'fob')}
                            onChange={e => handleLocalChange(item.firestoreId, 'fob', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'fob', e.target.value)}
                          />
                        </div>
                      </td>

                      {/* 적용 환율 (KRW) */}
                      <td className="py-4 px-4">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            placeholder={isSimulationMode ? `⚡${activeExchangeRate}` : `${globalSettings.exchangeRate}`}
                            className={`w-full bg-transparent outline-none font-bold text-right font-mono ${
                              effectiveItem.exchangeRate !== null && effectiveItem.exchangeRate !== undefined && effectiveItem.exchangeRate !== ''
                                ? 'text-indigo-600 dark:text-indigo-400 font-black'
                                : 'text-gray-400 dark:text-gray-500'
                            }`}
                            value={getInputValue(item, 'exchangeRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'exchangeRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'exchangeRate', e.target.value)}
                          />
                          {effectiveItem.exchangeRate !== null && effectiveItem.exchangeRate !== undefined && effectiveItem.exchangeRate !== '' ? (
                            <button
                              type="button"
                              onClick={() => {
                                handleLocalChange(item.firestoreId, 'exchangeRate', '');
                                handleUpdateInline(item.firestoreId, 'exchangeRate', '');
                              }}
                              className="ml-0.5 text-[10px] hover:scale-125 transition-transform cursor-pointer"
                              title="클릭 시 개별 환율 고정 해제 (글로벌 기준 환율로 복원)"
                            >
                              🔒
                            </button>
                          ) : (
                            <span className="text-gray-400 ml-0.5 text-[10px]">원</span>
                          )}
                        </div>
                      </td>

                      {/* 물류비 % */}
                      <td className="py-4 px-4">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            step="0.1"
                            placeholder={`${globalSettings.shippingRate}`}
                            className="w-full bg-transparent outline-none font-bold text-right font-mono"
                            value={getInputValue(item, 'shippingRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'shippingRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'shippingRate', e.target.value)}
                          />
                          <span className="text-gray-400 ml-1 text-[10px]">%</span>
                        </div>
                      </td>

                      {/* 한화원가 (자동 계산 - 부가세 1.1 적용) */}
                      <td className="py-4 px-4 bg-gray-50/40 dark:bg-slate-800/10 text-right font-mono font-black text-gray-900 dark:text-gray-100">
                        {calc.krwCost.toLocaleString()}원
                      </td>

                      {/* 우리 총판 마진율 (%) */}
                      <td className="py-4 px-4 border-l border-gray-100 dark:border-slate-800">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            step="0.1"
                            placeholder={`${globalSettings.distMarginRate}`}
                            className="w-full bg-transparent outline-none font-bold text-right font-mono text-brand-start font-black"
                            value={getInputValue(item, 'distMarginRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'distMarginRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'distMarginRate', e.target.value)}
                          />
                          <span className="text-brand-start ml-0.5 text-[10px]">%</span>
                        </div>
                      </td>

                      {/* 총판 공급가 (자동 계산) */}
                      <td className="py-4 px-4 text-right font-mono font-black text-gray-900 dark:text-gray-100 bg-brand-start/5 dark:bg-brand-end/5">
                        <div className="flex flex-col items-end group relative">
                          <span>{calc.distributorPrice.toLocaleString()}원</span>
                          <span className="text-[9px] text-gray-400 font-bold mt-0.5">마진: +{calc.ourDistMargin.toLocaleString()}원</span>
                          <select
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border outline-none cursor-pointer mt-1 transition-all ${
                              item.distRounding && item.distRounding !== ''
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300 font-black opacity-100 shadow-xs'
                                : 'opacity-0 group-hover:opacity-100 bg-gray-100 dark:bg-slate-800 text-gray-400 hover:text-gray-600 border-gray-200 dark:border-slate-700'
                            }`}
                            value={getInputValue(item, 'distRounding')}
                            onChange={e => handleLocalChange(item.firestoreId, 'distRounding', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'distRounding', e.target.value)}
                            title="총판 공급가 단위 조절"
                          >
                            <option value="">⚙️ 절삭 (기본)</option>
                            <option value="1">🔢 1원</option>
                            <option value="100_round">🔢 100원 반올림</option>
                            <option value="100_floor">🔢 100원 버림</option>
                            <option value="100_ceil">🔢 100원 올림</option>
                            <option value="1000_round">🔢 1k 반올림</option>
                            <option value="1000_floor">🔢 1k 버림</option>
                            <option value="1000_ceil">🔢 1k 올림</option>
                          </select>
                        </div>
                      </td>

                      {/* 우리 컴퓨존 마진율 (%) */}
                      <td className="py-4 px-4 border-l border-gray-100 dark:border-slate-800">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            step="0.1"
                            placeholder={`${globalSettings.compuzoneMarginRate}`}
                            className="w-full bg-transparent outline-none font-bold text-right font-mono text-emerald-600 font-black"
                            value={getInputValue(item, 'compuzoneMarginRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'compuzoneMarginRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'compuzoneMarginRate', e.target.value)}
                          />
                          <span className="text-emerald-600 ml-0.5 text-[10px]">%</span>
                        </div>
                      </td>

                      {/* 컴퓨존 공급가 (자동 계산) */}
                      <td className="py-4 px-4 text-right font-mono font-black text-gray-900 dark:text-gray-100 bg-emerald-500/5">
                        <div className="flex flex-col items-end group relative">
                          <span>{calc.compuzonePrice.toLocaleString()}원</span>
                          <span className="text-[9px] text-gray-400 font-bold mt-0.5">마진: +{calc.ourCompMargin.toLocaleString()}원</span>
                          <select
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border outline-none cursor-pointer mt-1 transition-all ${
                              item.compRounding && item.compRounding !== ''
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300 font-black opacity-100 shadow-xs'
                                : 'opacity-0 group-hover:opacity-100 bg-gray-100 dark:bg-slate-800 text-gray-400 hover:text-gray-600 border-gray-200 dark:border-slate-700'
                            }`}
                            value={getInputValue(item, 'compRounding')}
                            onChange={e => handleLocalChange(item.firestoreId, 'compRounding', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'compRounding', e.target.value)}
                            title="컴퓨존 공급가 단위 조절"
                          >
                            <option value="">⚙️ 절삭 (기본)</option>
                            <option value="1">🔢 1원</option>
                            <option value="100_round">🔢 100원 반올림</option>
                            <option value="100_floor">🔢 100원 버림</option>
                            <option value="100_ceil">🔢 100원 올림</option>
                            <option value="1000_round">🔢 1k 반올림</option>
                            <option value="1000_floor">🔢 1k 버림</option>
                            <option value="1000_ceil">🔢 1k 올림</option>
                          </select>
                        </div>
                      </td>

                      {/* 총판 유통 마진율 (%) */}
                      <td className="py-4 px-4 border-l border-gray-100 dark:border-slate-800">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            step="0.1"
                            placeholder={`${globalSettings.retailMarginRate}`}
                            className="w-full bg-transparent outline-none font-bold text-right font-mono text-blue-600 font-black"
                            value={getInputValue(item, 'retailMarginRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'retailMarginRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'retailMarginRate', e.target.value)}
                          />
                          <span className="text-blue-600 ml-0.5 text-[10px]">%</span>
                        </div>
                      </td>

                      {/* 유통가 (자동 계산) */}
                      <td className="py-4 px-4 text-right font-mono font-black text-gray-900 dark:text-gray-100 bg-blue-500/5">
                        <div className="flex flex-col items-end group relative">
                          <span>{calc.retailPrice.toLocaleString()}원</span>
                          <span className="text-[9px] text-gray-400 font-bold mt-0.5">총판마진: +{calc.distMargin.toLocaleString()}원</span>
                          <select
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border outline-none cursor-pointer mt-1 transition-all ${
                              item.retailRounding && item.retailRounding !== ''
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300 font-black opacity-100 shadow-xs'
                                : 'opacity-0 group-hover:opacity-100 bg-gray-100 dark:bg-slate-800 text-gray-400 hover:text-gray-600 border-gray-200 dark:border-slate-700'
                            }`}
                            value={getInputValue(item, 'retailRounding')}
                            onChange={e => handleLocalChange(item.firestoreId, 'retailRounding', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'retailRounding', e.target.value)}
                            title="유통가 단위 조절"
                          >
                            <option value="">⚙️ 절삭 (기본)</option>
                            <option value="1">🔢 1원</option>
                            <option value="100_round">🔢 100원 반올림</option>
                            <option value="100_floor">🔢 100원 버림</option>
                            <option value="100_ceil">🔢 100원 올림</option>
                            <option value="1000_round">🔢 1k 반올림</option>
                            <option value="1000_floor">🔢 1k 버림</option>
                            <option value="1000_ceil">🔢 1k 올림</option>
                          </select>
                        </div>
                      </td>

                      {/* 카드가 수수료 역산율 (%) */}
                      <td className="py-4 px-4 border-l border-gray-100 dark:border-slate-800">
                        <div className="flex items-center hover:bg-gray-100 dark:hover:bg-slate-800 px-2 py-1 rounded-lg">
                          <input
                            type="number"
                            step="0.1"
                            placeholder={`${globalSettings.cardMarginRate}`}
                            className="w-full bg-transparent outline-none font-bold text-right font-mono text-indigo-600 dark:text-indigo-400 font-black"
                            value={getInputValue(item, 'cardMarginRate')}
                            onChange={e => handleLocalChange(item.firestoreId, 'cardMarginRate', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'cardMarginRate', e.target.value)}
                          />
                          <span className="text-indigo-600 dark:text-indigo-400 ml-0.5 text-[10px]">%</span>
                        </div>
                      </td>

                      {/* 최종 카드가 (자동 계산) */}
                      <td className="py-4 px-4 bg-indigo-50/20 dark:bg-indigo-950/20 text-right font-mono font-black text-indigo-600 dark:text-indigo-400 text-sm">
                        <div className="flex flex-col items-end group relative">
                          <span>{calc.cardPrice.toLocaleString()}원</span>
                          <select
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border outline-none cursor-pointer mt-1 transition-all ${
                              item.cardRounding && item.cardRounding !== ''
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300 font-black opacity-100 shadow-xs'
                                : 'opacity-0 group-hover:opacity-100 bg-gray-100 dark:bg-slate-800 text-gray-400 hover:text-gray-600 border-gray-200 dark:border-slate-700'
                            }`}
                            value={getInputValue(item, 'cardRounding')}
                            onChange={e => handleLocalChange(item.firestoreId, 'cardRounding', e.target.value)}
                            onBlur={e => handleUpdateInline(item.firestoreId, 'cardRounding', e.target.value)}
                            title="카드가 단위 조절"
                          >
                            <option value="">⚙️ 절삭 (기본)</option>
                            <option value="1">🔢 1원</option>
                            <option value="100_round">🔢 100원 반올림</option>
                            <option value="100_floor">🔢 100원 버림</option>
                            <option value="100_ceil">🔢 100원 올림</option>
                            <option value="1000_round">🔢 1k 반올림</option>
                            <option value="1000_floor">🔢 1k 버림</option>
                            <option value="1000_ceil">🔢 1k 올림</option>
                          </select>
                        </div>
                      </td>

                      {/* 관리 (삭제) */}
                      <td className="py-4 px-5 text-center">
                        <button
                          onClick={() => handleDeleteRow(item.firestoreId)}
                          className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-all"
                          title="삭제"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </ResponsiveTable>
      </div>

      {/* 본사 PO 입고 이력 조회 모달 */}
      {activeInboundHistoryProduct && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all">
          <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            {/* 헤더 */}
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-slate-800 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="text-indigo-600 dark:text-indigo-400" size={20} />
                  [{activeInboundHistoryProduct.productName}] 본사 수입 PO 이력
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  본사 창고에 입고 완료된 수입 PO 발주 내역을 조회하고, 환율/단가 정보를 단가표에 반영합니다.
                </p>
              </div>
              <button 
                onClick={() => setActiveInboundHistoryProduct(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-250 p-2 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 font-bold"
              >
                ✕
              </button>
            </div>
            
            {/* 내용 */}
            <div className="p-6 md:p-8 overflow-y-auto max-h-[60vh] custom-scrollbar">
              {(() => {
                // 이 제품과 관련된 PO 필터링 (productId 매칭 또는 SKU 연동이 없을 경우 이름 매칭)
                const productPos = poInbounds.filter(po => {
                  if (activeInboundHistoryProduct.productId) {
                    return String(po.productId) === String(activeInboundHistoryProduct.productId);
                  }
                  return String(po.productName) === String(activeInboundHistoryProduct.productName);
                });

                if (productPos.length === 0) {
                  return (
                    <div className="py-12 text-center text-gray-400 dark:text-gray-500 font-bold">
                      등록된 본사 PO 입고 내역이 존재하지 않습니다. 상단의 '본사 PO 입고 등록'을 통해 먼저 내역을 추가해 주세요.
                    </div>
                  );
                }

                return (
                  <ResponsiveTable className="w-full text-left border-collapse text-xs font-bold">
                      <thead>
                        <tr className="border-b border-gray-100 dark:border-slate-800 text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                          <th className="py-3 px-2">PO 입고 일자</th>
                          <th className="py-3 px-2 text-right">수입 수량</th>
                          <th className="py-3 px-2 text-right">적용 환율 (원)</th>
                          <th className="py-3 px-2 text-right">FOB 단가 (USD)</th>
                          <th className="py-3 px-4 text-center">작업</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-gray-700 dark:text-gray-300 font-medium">
                        {productPos.map((po, index) => {
                          return (
                            <tr key={po.firestoreId || index} className="hover:bg-gray-55/30 dark:hover:bg-slate-800/20 transition-colors">
                              <td className="py-3.5 px-2 font-mono font-bold text-gray-900 dark:text-white">{po.date}</td>
                              <td className="py-3.5 px-2 text-right font-mono font-bold text-gray-900 dark:text-white">
                                {(po.quantity || 0).toLocaleString()}개
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono font-black text-indigo-600 dark:text-indigo-400">
                                {po.exchangeRate ? `${po.exchangeRate.toLocaleString()}원` : '글로벌 기준 환율'}
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono font-black text-emerald-600">
                                {po.fob ? `$${Number(po.fob).toFixed(2)}` : '마스터 FOB'}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleApplyPoToPricing(po)}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-xl font-black text-[11px] transition-all shadow-xs active:scale-95 whitespace-nowrap"
                                  >
                                    단가표 적용
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPo({ ...po })}
                                    className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
                                    title="이 PO 내역 수정"
                                  >
                                    <Settings size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePo(po.firestoreId)}
                                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                                    title="이 PO 내역 삭제"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </ResponsiveTable>
                );
              })()}
            </div>
            
            {/* 푸터 */}
            <div className="p-6 md:p-8 bg-gray-50 dark:bg-slate-900 border-t border-gray-100 dark:border-slate-800 flex justify-end">
              <button 
                onClick={() => setActiveInboundHistoryProduct(null)}
                className="bg-gray-800 dark:bg-slate-700 text-white hover:bg-gray-900 dark:hover:bg-slate-650 px-6 py-3 rounded-2xl font-black text-xs transition-all shadow-md"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 본사 수입 PO 입고 등록 모달 */}
      {isPoRegisterModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            {/* 헤더 */}
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-slate-800 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Plus className="text-indigo-600 dark:text-indigo-400" size={20} />
                  본사 PO 입고 내역 등록
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  자사 창고에 컨테이너가 입고 완료된 수입 발주 내역을 등록하여 관리합니다.
                </p>
              </div>
              <button 
                onClick={() => setIsPoRegisterModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-250 p-2 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 font-bold"
              >
                ✕
              </button>
            </div>

            {/* 폼 본문 */}
            <form onSubmit={handleRegisterPo}>
              <div className="p-6 md:p-8 space-y-4">
                {/* 상품 선택 */}
                <div>
                  <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">단가표 대상 품목 선택</label>
                  <select 
                    className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                    onChange={e => handlePoPricingSelect(e.target.value)}
                    value={pricingList.find(p => p.productName === newPo.productName && (p.productId || '') === (newPo.productId || ''))?.firestoreId || ''}
                    required
                  >
                    <option value="">단가표 항목 선택...</option>
                    {pricingList.map(p => (
                      <option key={p.firestoreId} value={p.firestoreId}>
                        {p.productName} {p.productId ? `(SKU: ${p.productId})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 상품 수동명 (선택한 품목이 없는 경우에도 수동 입력 가능 백업) */}
                <div>
                  <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">제품명</label>
                  <input 
                    type="text"
                    placeholder="상품을 선택하면 자동 입력됩니다"
                    className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                    value={newPo.productName}
                    onChange={e => setNewPo(prev => ({ ...prev, productName: e.target.value }))}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* 입고 일자 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">PO 입고 일자</label>
                    <input 
                      type="date"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                      value={newPo.date}
                      onChange={e => setNewPo(prev => ({ ...prev, date: e.target.value }))}
                      required
                    />
                  </div>

                  {/* 수량 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">입고 수량 (개)</label>
                    <input 
                      type="number"
                      placeholder="0"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                      value={newPo.quantity}
                      onChange={e => setNewPo(prev => ({ ...prev, quantity: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* 환율 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">적용 환율 (원) (선택)</label>
                    <input 
                      type="number"
                      placeholder={`기본 ${globalSettings.exchangeRate}원`}
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                      value={newPo.exchangeRate}
                      onChange={e => setNewPo(prev => ({ ...prev, exchangeRate: e.target.value }))}
                    />
                  </div>

                  {/* FOB */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">FOB 단가 (USD) (선택)</label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm focus:ring-2 focus:ring-indigo-500/20"
                      value={newPo.fob}
                      onChange={e => setNewPo(prev => ({ ...prev, fob: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* 푸터 버튼 */}
              <div className="p-6 md:p-8 bg-gray-50 dark:bg-slate-900 border-t border-gray-100 dark:border-slate-800 flex justify-end gap-3">
                <button 
                  type="button"
                  onClick={() => setIsPoRegisterModalOpen(false)}
                  className="bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-gray-700 dark:text-gray-300 px-6 py-3 rounded-2xl font-black text-xs transition-all"
                >
                  취소
                </button>
                <button 
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-2xl font-black text-xs transition-all shadow-md"
                >
                  등록하기
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 본사 수입 PO 입고 수정 모달 */}
      {editingPo && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 transition-all animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            {/* 헤더 */}
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-slate-800 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Settings className="text-indigo-600 dark:text-indigo-400" size={20} />
                  본사 PO 입고 내역 수정
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  등록된 수입 발주 내역의 일자, 수량, 환율, FOB 단가를 수정합니다.
                </p>
              </div>
              <button 
                onClick={() => setEditingPo(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-250 p-2 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 font-bold"
              >
                ✕
              </button>
            </div>

            {/* 폼 본문 */}
            <form onSubmit={handleUpdatePoSubmit}>
              <div className="p-6 md:p-8 space-y-4">
                {/* 상품명 */}
                <div>
                  <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">제품명</label>
                  <input 
                    type="text"
                    className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm"
                    value={editingPo.productName || ''}
                    onChange={e => setEditingPo(prev => ({ ...prev, productName: e.target.value }))}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* 입고 일자 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">PO 입고 일자</label>
                    <input 
                      type="date"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm"
                      value={editingPo.date || ''}
                      onChange={e => setEditingPo(prev => ({ ...prev, date: e.target.value }))}
                      required
                    />
                  </div>

                  {/* 수량 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">입고 수량 (개)</label>
                    <input 
                      type="number"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm"
                      value={editingPo.quantity || ''}
                      onChange={e => setEditingPo(prev => ({ ...prev, quantity: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* 환율 */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">적용 환율 (원)</label>
                    <input 
                      type="number"
                      placeholder="글로벌 기준"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm"
                      value={editingPo.exchangeRate ?? ''}
                      onChange={e => setEditingPo(prev => ({ ...prev, exchangeRate: e.target.value }))}
                    />
                  </div>

                  {/* FOB */}
                  <div>
                    <label className="block text-[11px] font-black text-gray-500 dark:text-gray-400 mb-2">FOB 단가 (USD)</label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="마스터 FOB"
                      className="w-full bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-150 dark:border-slate-700 outline-none font-bold text-sm"
                      value={editingPo.fob ?? ''}
                      onChange={e => setEditingPo(prev => ({ ...prev, fob: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* 푸터 버튼 */}
              <div className="p-6 md:p-8 bg-gray-50 dark:bg-slate-900 border-t border-gray-100 dark:border-slate-800 flex justify-end gap-3">
                <button 
                  type="button"
                  onClick={() => setEditingPo(null)}
                  className="bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-gray-700 dark:text-gray-300 px-6 py-3 rounded-2xl font-black text-xs transition-all"
                >
                  취소
                </button>
                <button 
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-2xl font-black text-xs transition-all shadow-md"
                >
                  수정 완료
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
