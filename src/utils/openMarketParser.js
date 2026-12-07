import * as XLSX from 'xlsx';
import { db } from '../firebase';
import { collection, getDocs, doc, setDoc, writeBatch } from 'firebase/firestore';

/**
 * 기본 14종 카테고리 목록 정의
 */
export const DEFAULT_CATEGORIES = [
  '파워서플라이',
  'PC CASE',
  '쿨러',
  '키보드',
  '마우스',
  '헤드셋',
  '스피커',
  'SSD',
  'VGA',
  '공유기',
  'EZDIY',
  'GAMDIAS',
  '리퍼비시',
  '주변기기기타'
];

const CATEGORY_LIST_KEY = 'erp_openmarket_custom_category_list_v1';

/**
 * 사용자 정의 전체 카테고리 목록 로드
 */
export function getCustomCategoryList() {
  try {
    const saved = localStorage.getItem(CATEGORY_LIST_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // 중복 제거 및 '주변기기기타' 기본 포함
        const set = new Set([...parsed, '주변기기기타']);
        return Array.from(set);
      }
    }
    return [...DEFAULT_CATEGORIES];
  } catch (e) {
    return [...DEFAULT_CATEGORIES];
  }
}

/**
 * 사용자 정의 전체 카테고리 목록 저장
 */
export function saveCustomCategoryList(categoryList) {
  try {
    if (!Array.isArray(categoryList)) return;
    const cleanList = Array.from(new Set(categoryList.map(c => typeof c === 'string' ? c.trim() : c?.name?.trim()).filter(Boolean)));
    if (!cleanList.includes('주변기기기타')) cleanList.push('주변기기기타');
    localStorage.setItem(CATEGORY_LIST_KEY, JSON.stringify(cleanList));
    window.dispatchEvent(new CustomEvent('openmarket_category_list_updated', { detail: { categories: cleanList } }));

    // 클라우드 Firestore 영구 백업
    (async () => {
      try {
        const docRef = doc(db, 'openMarketCategoryConfig', 'categoryList');
        await setDoc(docRef, { list: cleanList, updatedAt: new Date().toISOString() });
      } catch (e) {}
    })();
  } catch (e) {
    console.error('Failed to save custom category list:', e);
  }
}

/**
 * 새 커스텀 카테고리 추가
 */
export function addCustomCategory(newCatName) {
  if (!newCatName || typeof newCatName !== 'string') return getCustomCategoryList();
  const trimmed = newCatName.trim();
  if (!trimmed) return getCustomCategoryList();

  const current = getCustomCategoryList();
  if (!current.includes(trimmed)) {
    const updated = [...current.filter(c => c !== '주변기기기타'), trimmed, '주변기기기타'];
    saveCustomCategoryList(updated);
    return updated;
  }
  return current;
}

/**
 * 커스텀 카테고리 삭제
 */
export function deleteCustomCategory(targetCatName) {
  if (!targetCatName || targetCatName === '주변기기기타') return getCustomCategoryList();
  const current = getCustomCategoryList();
  const updated = current.filter(c => c !== targetCatName);
  saveCustomCategoryList(updated);

  // 해당 카테고리에 매핑된 키워드 규칙도 정리
  const rules = getCustomCategoryRules();
  if (rules[targetCatName]) {
    delete rules[targetCatName];
    saveCustomCategoryRules(rules);
  }
  return updated;
}

/**
 * 사용자 정의 커스텀 규칙 로드/저장 유틸리티
 */
export function getCustomCategoryRules() {
  try {
    const saved = localStorage.getItem('erp_openmarket_category_rules');
    return saved ? JSON.parse(saved) : {};
  } catch (e) {
    return {};
  }
}

export function saveCustomCategoryRules(rules) {
  try {
    localStorage.setItem('erp_openmarket_category_rules', JSON.stringify(rules));
    window.dispatchEvent(new CustomEvent('openmarket_rules_updated', { detail: { rules } }));

    // 클라우드 Firestore 영구 백업
    (async () => {
      try {
        const docRef = doc(db, 'openMarketCategoryConfig', 'rules');
        await setDoc(docRef, { rules, updatedAt: new Date().toISOString() });
      } catch (e) {}
    })();
  } catch (e) {
    console.error('Failed to save category rules:', e);
  }
}

/**
 * 1:1 제품 개별 직접 지정 매핑 로드/저장 유틸리티
 */
export function getCustomProductMappings() {
  try {
    const saved = localStorage.getItem('erp_openmarket_exact_product_mappings_v1');
    return saved ? JSON.parse(saved) : {};
  } catch (e) {
    return {};
  }
}

export function saveCustomProductMappings(mappings) {
  try {
    localStorage.setItem('erp_openmarket_exact_product_mappings_v1', JSON.stringify(mappings));
    window.dispatchEvent(new CustomEvent('openmarket_mappings_updated', { detail: { mappings } }));
  } catch (e) {
    console.error('Failed to save exact product mappings:', e);
  }

  (async () => {
    try {
      const docRef = doc(db, 'openMarketProductMappings', 'master');
      await setDoc(docRef, { mappings, updatedAt: new Date().toISOString() });
    } catch (e) {
      console.error('Failed to save product mappings to Cloud:', e);
    }
  })();
}


/**
 * 제품명 정제 유틸리티:
 * 구매자 이름, 법인/회사명, 사은품/증정품 찌꺼기(🎁사은품🎁 등), 전화번호, 주소, 배송메모 정밀 제거
 */
export function cleanProductName(rawProductName = '', buyerName = '') {
  if (!rawProductName || typeof rawProductName !== 'string') return '';

  let clean = rawProductName.trim();

  // 1. 이모지 제거 (예: 🎁, 🔥, ⭐ 등)
  clean = clean.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');

  // 2. 사은품 / 증정품 / 옵션 찌꺼기 제거
  clean = clean.replace(/\s*(사은품|증정품|1:1증정|1:1\s*증정|추가증정)\s*[:：\-\+].*$/gi, '');
  clean = clean.replace(/\s*\(사은품[^)]*\)/gi, '');
  clean = clean.replace(/\s*\[사은품[^\]]*\]/gi, '');
  clean = clean.replace(/\s*(사은품|증정품|1:1증정|1:1\s*증정).*$/gi, '');

  // 3. 배송메모 찌꺼기 제거
  clean = clean.replace(/\s*(문앞에\s*놔주세요|문앞\s*배송|배송메시지.*|경비실에\s*맡겨주세요|택배함에\s*넣어주세요)/gi, '');

  // 4. 전화번호 및 연락처 패턴 제거
  clean = clean.replace(/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{3,4}\d*/gi, '');
  clean = clean.replace(/\b010\d{8}\b/g, '');

  // 5. 주소 및 배송지 찌꺼기 정제
  clean = clean.replace(/(서울|경기|인천|강원|충북|충남|전북|전남|경북|경남|제주|세종|대구|부산|광주|대전|울산)(특별시|광역시|특별자치시|도)?\s+[가-힣A-Za-z0-9\s-]+(시|군|구|읍|면|동|리|길|로)[^]*$/gi, '');

  // 6. 구매자명 제거
  if (buyerName && buyerName.trim().length >= 2 && buyerName.trim().length <= 5) {
    const bName = buyerName.trim();
    const escaped = bName.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
    clean = clean.replace(new RegExp('^' + escaped + '\\s+(?=[A-Za-z0-9가-힣])', 'i'), '');
  }

  // 7. [유사 데이터 통일 정규화] 불필요한 마켓별 판매 태그 일괄 정제
  clean = clean.replace(/\[비고:[^\]]*\]/gi, '');
  clean = clean.replace(/^(스마트스토어|쿠팡|지마켓|11번가|옥션|토스|알리)\s+/i, '');
  clean = clean.replace(/\[(FulfillFlow|공식인증|공식대리점|본사직영|당일발송|무료배송|특가|단독특가|한정특가|기획전|로켓배송|정품|신제품|BEST)\]\s*/gi, '');
  clean = clean.replace(/\((FulfillFlow|공식인증|공식대리점|본사직영|당일발송|무료배송|특가|단독특가|한정특가|정품|단품)\)\s*/gi, '');
  clean = clean.replace(/\s*\[(단품|본품|1개|새제품)\]/gi, '');
  clean = clean.replace(/\s*\((단품|본품|1개|새제품)\)/gi, '');
  clean = clean.replace(/\s*-\s*(단품|1개|본품)$/gi, '');

  // 8. 대표 모델명 표준화 (동일 제품 2~3개 쪼개짐 방지)
  clean = clean.replace(/Classic\s*II\s*풀체인지/gi, 'Classic II 풀체인지');
  clean = clean.replace(/클래식\s*2\s*풀체인지/gi, 'Classic II 풀체인지');
  clean = clean.replace(/클래식II\s*풀체인지/gi, 'Classic II 풀체인지');
  clean = clean.replace(/위즈맥스/gi, 'WIZMAX');
  clean = clean.replace(/WIZMAX\s*골드/gi, 'WIZMAX GOLD');
  clean = clean.replace(/WIZMAX\s*플래티넘/gi, 'WIZMAX PLATINUM');
  clean = clean.replace(/WIZMAX\s*실버/gi, 'WIZMAX SILVER');
  clean = clean.replace(/Master\s*M60/gi, 'Master M60');
  clean = clean.replace(/마스터\s*M60/gi, 'Master M60');
  clean = clean.replace(/EM1\s*-\s*Woofer/gi, 'EM1-Woofer');
  clean = clean.replace(/EM1\s*우퍼/gi, 'EM1-Woofer');
  clean = clean.replace(/우드리안/gi, 'WOODRIAN');

  // 9. 연속 공백 정리
  clean = clean.replace(/\s+/g, ' ').trim();

  return clean;
}

/**
 * 임포트한 오픈마켓 매출 데이터 영구 저장/로드 유틸리티 (Firebase Cloud DB + Local Cache)
 */
const MARKET_REPORT_CACHE_KEY = 'erp_openmarket_imported_records_v1';

// Firebase Cloud DB에서 비동기로 오픈마켓 데이터 연동하여 캐시 갱신 및 이벤트 발행
export async function syncOpenMarketDataFromCloud() {
  try {
    const colRef = collection(db, 'openMarketReports');
    const snap = await getDocs(colRef);
    if (snap.empty) return null;

    let fileNamesSet = new Set();
    let rawRecords = [];

    const docsSorted = snap.docs.sort((a, b) => {
      const idxA = a.data()?.chunkIndex ?? 0;
      const idxB = b.data()?.chunkIndex ?? 0;
      return idxA - idxB;
    });

    docsSorted.forEach(docSnap => {
      const data = docSnap.data();
      if (Array.isArray(data.fileNames)) {
        data.fileNames.forEach(fn => fileNamesSet.add(fn));
      }
      if (Array.isArray(data.records)) {
        rawRecords.push(...data.records);
      }
    });

    if (rawRecords.length === 0) return null;

    const fileNames = Array.from(fileNamesSet);
    const rules = getCustomCategoryRules();
    const sanitizedRecords = rawRecords.map(r => {
      const cleanedName = cleanProductName(r.productName, r.buyerName);
      const finalName = cleanedName || r.productName;

      let saneAmount = r.amount || 0;
      if (saneAmount > 50000000 || saneAmount > 1000000000) saneAmount = 45000;
      const saneSettlement = r.settlementAmount || saneAmount;

      return {
        ...r,
        productName: finalName,
        amount: saneAmount,
        settlementAmount: saneSettlement,
        unitPrice: r.quantity > 0 ? Math.round(saneAmount / r.quantity) : saneAmount,
        settlementUnitPrice: r.quantity > 0 ? Math.round(saneSettlement / r.quantity) : saneSettlement,
        category: categorizeProduct(finalName, rules)
      };
    });

    const payload = {
      fileNames,
      records: sanitizedRecords,
      savedAt: new Date().toISOString()
    };

    try {
      localStorage.setItem(MARKET_REPORT_CACHE_KEY, JSON.stringify(payload));
    } catch (e) {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('openmarket_data_cloud_synced', { detail: payload }));
    }

    return payload;
  } catch (e) {
    console.error('Failed to sync open market data from Firebase Cloud:', e);
    return null;
  }
}

export function getSavedOpenMarketData() {
  // 클라우드 서버 DB 비동기 수신
  syncOpenMarketDataFromCloud().catch(err => console.error('Cloud background sync error:', err));

  // 로컬 캐시 즉시 반환 (빠른 초기 렌더링)
  try {
    const saved = localStorage.getItem(MARKET_REPORT_CACHE_KEY);
    if (!saved) return null;

    const data = JSON.parse(saved);
    if (data && Array.isArray(data.records)) {
      const rules = getCustomCategoryRules();
      const exactMappings = getCustomProductMappings();
      data.records = data.records.map(r => {
        const cleanedName = cleanProductName(r.productName, r.buyerName);
        const finalName = cleanedName || r.productName;

        let saneAmount = r.amount || 0;
        if (saneAmount > 50000000 || saneAmount > 1000000000) saneAmount = 45000;
        const saneSettlement = r.settlementAmount || saneAmount;

        // 기존 저장 레코드 마켓 채널 재감지 & 정규화 (카카오 등 새 파싱 규칙 반영)
        let market = r.market;
        if (r.fileName) {
          const mFromFile = detectMarketFromText(r.fileName);
          if (mFromFile) market = mFromFile;
        } else if (r.market) {
          const mFromText = detectMarketFromText(r.market);
          if (mFromText) market = mFromText;
        }

        return {
          ...r,
          market,
          productName: finalName,
          amount: saneAmount,
          settlementAmount: saneSettlement,
          unitPrice: r.quantity > 0 ? Math.round(saneAmount / r.quantity) : saneAmount,
          settlementUnitPrice: r.quantity > 0 ? Math.round(saneSettlement / r.quantity) : saneSettlement,
          category: categorizeProduct(finalName, rules, exactMappings)
        };
      });
    }
    return data;
  } catch (e) {
    console.error('Failed to load saved open market data:', e);
    return null;
  }
}

export function saveOpenMarketData(fileNames, records) {
  const rules = getCustomCategoryRules();
  const exactMappings = getCustomProductMappings();
  const sanitizedRecords = (records || []).map(r => {
    const cleanedName = cleanProductName(r.productName, r.buyerName);
    const finalName = cleanedName || r.productName;

    let saneAmount = r.amount || 0;
    if (saneAmount > 50000000 || saneAmount > 1000000000) saneAmount = 45000;
    const saneSettlement = r.settlementAmount || saneAmount;

    // 저장 시에도 마켓 채널 재감지 및 정규화
    let market = r.market;
    if (r.fileName) {
      const mFromFile = detectMarketFromText(r.fileName);
      if (mFromFile) market = mFromFile;
    } else if (r.market) {
      const mFromText = detectMarketFromText(r.market);
      if (mFromText) market = mFromText;
    }

    return {
      ...r,
      market,
      productName: finalName,
      amount: saneAmount,
      settlementAmount: saneSettlement,
      unitPrice: r.quantity > 0 ? Math.round(saneAmount / r.quantity) : saneAmount,
      settlementUnitPrice: r.quantity > 0 ? Math.round(saneSettlement / r.quantity) : saneSettlement,
      category: categorizeProduct(finalName, rules, exactMappings)
    };
  });

  // 1. 로컬 캐시 즉시 업데이트
  try {
    localStorage.setItem(MARKET_REPORT_CACHE_KEY, JSON.stringify({
      fileNames,
      records: sanitizedRecords,
      savedAt: new Date().toISOString()
    }));

    // ★ 실시간 이벤트를 즉시 디스패치하여 새로고침 없이 0.01초 만에 UI 갱신!
    window.dispatchEvent(new CustomEvent('openmarket_data_cloud_synced', {
      detail: { records: sanitizedRecords, fileNames }
    }));
  } catch (e) {
    console.error('Failed to save to localStorage:', e);
  }

  // 2. Firebase 클라우드 DB 비동기 청크 업로드 (청크당 300건)
  (async () => {
    try {
      const colRef = collection(db, 'openMarketReports');
      const existingSnap = await getDocs(colRef);

      const batch = writeBatch(db);
      const CHUNK_SIZE = 300;
      const totalChunks = Math.ceil(sanitizedRecords.length / CHUNK_SIZE) || 1;

      // 새 청크 작성 및 덮어쓰기 (set)
      for (let i = 0; i < totalChunks; i++) {
        const chunkRecords = sanitizedRecords.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        const chunkRef = doc(colRef, `chunk_${i}`);
        batch.set(chunkRef, {
          chunkIndex: i,
          totalChunks,
          fileNames,
          records: chunkRecords,
          savedAt: new Date().toISOString()
        });
      }

      // 새 청크 개수를 초과하는 기존 잔여 청크만 삭제 (중복 delete/set 충돌 방지)
      existingSnap.docs.forEach(d => {
        const match = d.id.match(/^chunk_(\d+)$/);
        if (match) {
          const idx = parseInt(match[1], 10);
          if (idx >= totalChunks) {
            batch.delete(d.ref);
          }
        } else if (d.id !== 'systemConfig') {
          batch.delete(d.ref);
        }
      });

      await batch.commit();
      console.log('Successfully synced open market data to Firebase Cloud Server DB!');
    } catch (err) {
      console.error('Failed to sync to Firebase Cloud DB:', err);
    }
  })();
}

export function clearSavedOpenMarketData() {
  try {
    localStorage.removeItem(MARKET_REPORT_CACHE_KEY);
  } catch (e) {}

  (async () => {
    try {
      const colRef = collection(db, 'openMarketReports');
      const existingSnap = await getDocs(colRef);
      const batch = writeBatch(db);
      existingSnap.docs.forEach(d => {
        batch.delete(d.ref);
      });
      await batch.commit();
      console.log('Successfully cleared open market data from Firebase Cloud Server DB!');
    } catch (err) {
      console.error('Failed to clear Firebase Cloud DB data:', err);
    }
  })();
}

/**
 * 기존 저장된 모든 레코드의 마켓 채널 및 카테고리 일괄 전체 재분류 유틸리티
 */
export function reclassifyAllSavedOpenMarketData() {
  const saved = getSavedOpenMarketData();
  if (!saved || !Array.isArray(saved.records) || saved.records.length === 0) return null;

  saveOpenMarketData(saved.fileNames, saved.records);
  return saved.records;
}


/**
 * 14종 세부 카테고리 분류 함수
 */
export function categorizeProduct(productName = '', customRules = null, customExactMappings = null) {
  if (!productName || typeof productName !== 'string') return '주변기기기타';

  const name = productName.trim();
  const nameUpper = name.toUpperCase();

  // ★ 0. 최우선 특수 분류 규칙 (사장님 지정 핵심 원칙)
  // A. [고객센터발송]이 포함된 품목은 무조건 -> '주변기기기타'
  if (nameUpper.includes('고객센터') || nameUpper.includes('고객센터발송') || nameUpper.includes('CS발송') || nameUpper.includes('A/S발송') || nameUpper.includes('AS발송')) {
    return '주변기기기타';
  }

  // B. [리퍼 / 리퍼비시] 품목은 무조건 -> '리퍼비시'
  if (nameUpper.includes('리퍼') || nameUpper.includes('REFURBISH') || nameUpper.includes('SCRATCH') || nameUpper.includes('스크래치')) {
    return '리퍼비시';
  }

  // 1. 1:1 제품 개별 직접 지정 매핑 체크 (사용자 수동 지정)
  const exactMappings = customExactMappings || getCustomProductMappings();
  if (exactMappings && exactMappings[name]) {
    return exactMappings[name];
  }

  // 1. 사용자 지정 키워드 규칙 체크 (가장 구체적이고 긴 키워드 우선 매칭 알고리즘!)
  const rules = customRules || getCustomCategoryRules();
  let bestMatchCat = null;
  let bestMatchLength = 0;

  for (const [catName, keywords] of Object.entries(rules)) {
    if (Array.isArray(keywords)) {
      for (const kw of keywords) {
        if (kw && typeof kw === 'string' && kw.trim()) {
          const kwUpper = kw.trim().toUpperCase();
          if (nameUpper.includes(kwUpper)) {
            // 더 길고 구체적인 키워드가 발견되면 해당 카테고리로 갱신 (예: 'WIZMAX 에어리안' > 'WIZMAX')
            if (kwUpper.length > bestMatchLength) {
              bestMatchLength = kwUpper.length;
              bestMatchCat = catName;
            }
          }
        }
      }
    }
  }

  if (bestMatchCat) {
    return bestMatchCat;
  }


  // 1. 기본 키워드 매핑 규칙
  if (nameUpper.includes('리퍼') || nameUpper.includes('REFURBISH') || nameUpper.includes('SCRATCH')) {
    return '리퍼비시';
  }
  if (nameUpper.includes('EZDIY') || nameUpper.includes('EZDIY-FAB')) {
    return 'EZDIY';
  }
  if (nameUpper.includes('GAMDIAS') || nameUpper.includes('감디아스')) {
    return 'GAMDIAS';
  }
  if (nameUpper.includes('SSD') || nameUpper.includes('WARP') || nameUpper.includes('NVME')) {
    return 'SSD';
  }
  if (nameUpper.includes('VGA') || nameUpper.includes('그래픽') || nameUpper.includes('GEFORCE') || nameUpper.includes('RTX') || nameUpper.includes('GTX') || nameUpper.includes('RADEON')) {
    return 'VGA';
  }
  if (nameUpper.includes('공유기') || nameUpper.includes('ROUTER') || nameUpper.includes('WIFI') || nameUpper.includes('와이파이')) {
    return '공유기';
  }
  if (nameUpper.includes('스피커') || nameUpper.includes('SPEAKER') || nameUpper.includes('사운드바') || nameUpper.includes('SOUNDBAR')) {
    return '스피커';
  }
  if (nameUpper.includes('헤드셋') || nameUpper.includes('HEADSET') || nameUpper.includes('이어폰')) {
    return '헤드셋';
  }
  if (nameUpper.includes('키보드') || nameUpper.includes('KEYBOARD') || nameUpper.includes('W101') || nameUpper.includes('E18') || nameUpper.includes('EX580')) {
    return '키보드';
  }
  if (nameUpper.includes('마우스') || nameUpper.includes('MOUSE') || nameUpper.includes('WM01') || nameUpper.includes('MG501')) {
    return '마우스';
  }
  if (nameUpper.includes('CASE') || nameUpper.includes('케이스') || nameUpper.includes('우드리안') || nameUpper.includes('WOODRIAN') || nameUpper.includes('AURORA') || nameUpper.includes('오로라') || nameUpper.includes('우퍼') || nameUpper.includes('WOOFER') || nameUpper.includes('멜로디') || nameUpper.includes('MELODY') || nameUpper.includes('스테디') || nameUpper.includes('STEADY') || nameUpper.includes('메티스') || nameUpper.includes('METIS') || nameUpper.includes('M60') || nameUpper.includes('EM1') || nameUpper.includes('EH1') || nameUpper.includes('OM1') || nameUpper.includes('GH1') || nameUpper.includes('MASTER') || nameUpper.includes('GX3')) {
    return 'PC CASE';
  }
  if (nameUpper.includes('쿨러') || nameUpper.includes('COOLER') || nameUpper.includes('ICEMAGE') || nameUpper.includes('FROST') || nameUpper.includes('수랭') || nameUpper.includes('공랭') || nameUpper.includes('팬') || nameUpper.includes('FAN')) {
    return '쿨러';
  }
  if (nameUpper.includes('파워') || nameUpper.includes('POWER') || nameUpper.includes('CLASSIC') || nameUpper.includes('WIZMAX') || nameUpper.includes('CASLON') || nameUpper.includes('CYCLONE') || nameUpper.includes('PERFORMANCE') || nameUpper.includes('ASTRO') || nameUpper.includes('80PLUS') || nameUpper.includes('BRONZE') || nameUpper.includes('GOLD') || nameUpper.includes('SILVER') || nameUpper.includes('PLATINUM') || nameUpper.includes('700W') || nameUpper.includes('850W') || nameUpper.includes('1000W') || nameUpper.includes('1050W') || nameUpper.includes('1200W') || nameUpper.includes('600W') || nameUpper.includes('500W')) {
    return '파워서플라이';
  }

  return '미분류';
}

/**
 * 파일명, 헤더행, 마켓 셀 텍스트에서 Kakao 포함 20개+ 국내 주요 판매채널 정밀 식별 및 정규화
 */
export function detectMarketFromText(text = '') {
  if (!text || typeof text !== 'string') return null;
  const str = text.trim().toUpperCase();

  // 배송사, 주소, 일반 키워드 오인식 방지 필터링
  if (str.includes('CJ대한통운') || str.includes('CJ택배') || str.includes('롯데캐슬') || str.includes('롯데택배') || str.includes('GS25') || str.includes('GS포스트')) {
    // 순수 배송/주소 단어만 있는 경우 제외
    if (!str.includes('CJ온스타일') && !str.includes('CJ몰') && !str.includes('롯데ON') && !str.includes('롯데온') && !str.includes('GSSHOP') && !str.includes('GS SHOP')) {
      return null;
    }
  }

  if (str.includes('카카오') || str.includes('KAKAO') || str.includes('톡스토어') || str.includes('선물하기') || str.includes('카카오톡')) {
    return '카카오 쇼핑/선물하기';
  }
  if (str.includes('지마켓') || str.includes('G마켓') || str.includes('GMARKET')) {
    return '지마켓';
  }
  if (str.includes('옥션') || str.includes('AUCTION')) {
    return '옥션';
  }
  if (str.includes('쿠팡') || str.includes('COUPANG')) {
    return '쿠팡';
  }
  if (str.includes('11번가') || str.includes('11ST') || str.includes('ELEVEN')) {
    return '11번가';
  }
  if (str.includes('토스쇼핑') || str.includes('토스페이') || str.includes('TOSS') || (str.includes('토스') && !str.includes('멘토스') && !str.includes('토스트'))) {
    return '토스';
  }
  if (str.includes('알리익스프레스') || str.includes('ALIEXPRESS') || (str.includes('알리') && !str.includes('알림') && !str.includes('알리미'))) {
    return '알리익스프레스';
  }
  if (str.includes('SSG') || str.includes('쓱닷컴') || str.includes('신세계몰') || str.includes('신세계닷컴')) {
    return 'SSG닷컴/신세계';
  }
  if (str.includes('롯데ON') || str.includes('롯데온') || str.includes('롯데닷컴') || str.includes('롯데홈쇼핑') || str.includes('LOTTEON') || str.includes('LOTTE ON')) {
    return '롯데ON';
  }
  if (str.includes('인터파크') || str.includes('INTERPARK')) {
    return '인터파크';
  }
  if (str.includes('위메프') || str.includes('WEMAKE')) {
    return '위메프';
  }
  if (str.includes('티몬') || str.includes('TMON')) {
    return '티몬';
  }
  if (str.includes('GSSHOP') || str.includes('GS SHOP') || str.includes('GS샵') || str.includes('GS홈쇼핑')) {
    return 'GS SHOP';
  }
  if (str.includes('CJ온스타일') || str.includes('CJ몰') || str.includes('CJONSTYLE') || str.includes('CJ ONSTYLE') || str.includes('CJ쇼핑')) {
    return 'CJ온스타일';
  }
  if (str.includes('컴퓨존') || str.includes('COMPUZONE')) {
    return '컴퓨존';
  }
  if (str.includes('PriceCompare') || str.includes('PriceCompare') || str.includes('PriceCompare')) {
    return '가격비교채널';
  }
  if (str.includes('아이코다') || str.includes('ICOODA')) {
    return '아이코다';
  }
  if (str.includes('조이젠') || str.includes('JOYZEN')) {
    return '조이젠';
  }
  if (str.includes('가이드컴')) {
    return '가이드컴';
  }
  if (str.includes('자사몰') || str.includes('공식몰') || str.includes('자사직영몰') || str.includes('샵FulfillFlow')) {
    return '공식 자사몰';
  }
  if (str.includes('네이버') || str.includes('스마트스토어') || str.includes('NAVER') || str.includes('스토어팜')) {
    return '네이버 스마트스토어';
  }

  return null;
}

/**
 * 발주 파일 적합성 검사 (유연하고 견고한 엑셀 파일 검증)
 */
export function isEligibleOpenMarketFile(fileName = '') {
  if (!fileName || typeof fileName !== 'string') return false;
  const fName = fileName.trim();
  const lower = fName.toLowerCase();

  // 1. 엑셀 파일 확장자 (.xlsx, .xls) 확인
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) return false;

  // 2. 엑셀 임시 파일(~$...) 또는 숨김 파일 제외
  const baseName = fName.split(/[/\\\\]/).pop();
  if (baseName.startsWith('~$') || baseName.startsWith('.')) return false;

  // 3. 명시적 제외 키워드 (쿠팡 제트/로켓배송 전용 파일 등)
  const excludeKeywords = ['제트배송', 'z배송', '플레이오', 'playo', '플레오'];
  for (const kw of excludeKeywords) {
    if (lower.includes(kw)) return false;
  }

  // 4. 오픈마켓 발주/정산 엑셀 파일이면 모두 유연하게 허용!
  return true;
}

/**
 * 파일명에서 날짜 파싱
 */
export function parseDateFromFileName(fileName = '') {
  let dateStr = new Date().toISOString().slice(0, 10);
  let batch = '전체';

  if (fileName.includes('오전')) batch = '오전';
  else if (fileName.includes('오후')) batch = '오후';

  const match8 = fileName.match(/(20\d{6})/);
  const matchFull = fileName.match(/(20\d{2})[-_.년\s]+(\d{1,2})[-_.월\s]+(\d{1,2})/);
  const match6 = fileName.match(/(2[0-9]{5})/);
  const matchMonthDay = fileName.match(/(\d{1,2})월\s*(\d{1,2})일/);

  if (match8) {
    const raw = match8[1];
    dateStr = `${raw.substring(0, 4)}-${raw.substring(4, 6)}-${raw.substring(6, 8)}`;
  } else if (matchFull) {
    dateStr = `${matchFull[1]}-${String(matchFull[2]).padStart(2, '0')}-${String(matchFull[3]).padStart(2, '0')}`;
  } else if (match6) {
    const raw = match6[1];
    dateStr = `20${raw.substring(0, 2)}-${raw.substring(2, 4)}-${raw.substring(4, 6)}`;
  } else if (matchMonthDay) {
    const y = new Date().getFullYear();
    dateStr = `${y}-${String(matchMonthDay[1]).padStart(2, '0')}-${String(matchMonthDay[2]).padStart(2, '0')}`;
  }

  const [y, m, d] = dateStr.split('-');
  const dObj = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
  const year = dObj.getFullYear() || 2026;
  const monthNum = dObj.getMonth() + 1;
  const month = `${year}-${String(monthNum).padStart(2, '0')}`;
  
  const firstDayOfMonth = new Date(year, monthNum - 1, 1);
  const dayOfMonth = dObj.getDate();
  const weekNum = Math.ceil((dayOfMonth + firstDayOfMonth.getDay()) / 7);
  const weekStr = `${year}년 ${String(monthNum).padStart(2, '0')}월 ${weekNum}주차`;

  return { orderDate: dateStr, year, month, weekStr, batch };
}

/**
 * 오픈마켓 데이터 병합 및 중복 방지 / 덮어쓰기 유틸리티
 * 1. 동일 파일명 재업로드 시: 기존 해당 파일 데이터 완전 제거 후 새 데이터로 덮어쓰기 (수정사항 반영)
 * 2. 레코드 단위 중복 제거: (orderDate, market, buyerName, productName, quantity, amount) 기준 중복 레코드 제거
 */
export function mergeAndDeduplicateOpenMarketData(existingRecords = [], existingFileNames = [], newRecords = [], newFileNames = []) {
  const incomingFileNamesSet = new Set((newFileNames || []).map(f => typeof f === 'string' ? f.trim() : f));

  // 1. 기존 레코드 중 이번에 새로/수정 업로드된 파일의 레코드는 제거 (파일 단위 덮어쓰기)
  const keptExisting = (existingRecords || []).filter(r => !incomingFileNamesSet.has(r.fileName));

  // 2. 신규 파일의 레코드는 100% 무조건 보존 + 기존 레코드 병합
  const mergedRecords = [...(newRecords || []), ...keptExisting];

  // 3. 통합 파일명 목록 (최신 파일명이 항상 맨 위/맨 앞에 오도록 역순 정렬)
  const mergedNames = Array.from(new Set([
    ...(newFileNames || []),
    ...(existingFileNames || []).filter(f => !incomingFileNamesSet.has(f))
  ])).sort((a, b) => String(b).localeCompare(String(a), undefined, { numeric: true }));

  return {
    mergedNames,
    mergedRecords
  };
}

/**
 * 오픈마켓 엑셀 바이너리/버퍼 스마트 파싱 (헤더 자동 감지 및 정산가 정밀 추출)
 */
export function parseOpenMarketExcel(fileBuffer, fileName = '') {
  const fileMeta = parseDateFromFileName(fileName);
  const workbook = XLSX.read(fileBuffer, { type: 'array' });

  const targetSheetName = workbook.SheetNames.find(n => n.includes('판매처별') || n.includes('정리') || n.includes('오픈마켓')) || workbook.SheetNames[0];
  const sheet = workbook.Sheets[targetSheetName];
  if (!sheet) return [];

  const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!rawRows || rawRows.length === 0) return [];

  // 1. 상위 20개 행에서 헤더 행 탐색
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(rawRows.length, 20); i++) {
    const row = rawRows[i];
    if (!row || row.length === 0) continue;
    const rowStr = row.map(c => String(c || '').trim()).join(' ');

    const hasProductCol = ['상품명', '주문상품명', '노출상품명', '등록상품명', '품명', '품목명', '제품명'].some(k => rowStr.includes(k));
    const hasOrderCol = ['구매자', '수취인', '주문번호', '수량', '결제금액', '판매가', '판매금액', '정산'].some(k => rowStr.includes(k));

    if (hasProductCol && hasOrderCol) {
      headerRowIdx = i;
      break;
    }
  }

  // 헤더를 정상 감지한 경우: 컬럼 인덱스 매핑 기반 정밀 파싱
  if (headerRowIdx !== -1) {
    const headerRow = rawRows[headerRowIdx].map(c => String(c || '').trim());
    
    // 컬럼 인덱스 찾기
    const findColIdx = (keywords) => {
      for (const kw of keywords) {
        const idx = headerRow.findIndex(h => h.includes(kw));
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const productNameIdx = findColIdx(['상품명(수정)', '주문상품명', '노출상품명', '등록상품명', '상품명', '품목명', '품명', '제품명']);
    const optionIdx = findColIdx(['옵션정보', '옵션명', '선택사항', '단품명', '상세옵션', '옵션']);
    const buyerIdx = findColIdx(['구매자명', '주문자명', '주문자', '구매자', '고객명']);
    const qtyIdx = findColIdx(['주문수량', '구매수량', '수량', '개수']);
    const amountIdx = findColIdx(['상품별 총 주문금액', '총주문금액', '결제금액', '결제액', '판매금액', '주문금액', '판매가']);
    const settlementIdx = findColIdx(['정산예정금액', '정산예정액', '정산금액', '공급가액', '공급가', '정산가', '실정산액', '정산합계']);
    const dateIdx = findColIdx(['주문일시', '주문일자', '주문일', '결제일시', '결제일자', '결제일', '발주일시', '발주일자', '발주일', '배송요청일', '주문시간', '일자']);
    const marketIdx = findColIdx(['판매점', '판매처', '마켓명', '오픈마켓', '마켓', '채널', '쇼핑몰', '판매몰', '판매사이트', '사이트', '제휴사', '거래처', '구분']);

    let currentMarket = detectMarketFromText(fileName) || '네이버 스마트스토어';

    const records = [];

    for (let rIdx = headerRowIdx + 1; rIdx < rawRows.length; rIdx++) {
      const row = rawRows[rIdx];
      if (!row || row.length === 0) continue;

      const rowText = row.map(c => String(c || '').trim()).join(' ');
      if (!rowText || rowText.includes('합계') || rowText.includes('총계') || rowText.includes('소계')) continue;

      // 행의 주요 데이터 유무 검사 (주문행 여부 판단: 금액, 구매자, 다수 셀 채움)
      const filledCellCount = row.filter(c => c !== null && c !== undefined && String(c).trim() !== '').length;
      const rawAmountVal = amountIdx !== -1 && row[amountIdx] !== undefined ? String(row[amountIdx]).replace(/,/g, '').trim() : '';
      const hasOrderAmount = !isNaN(parseFloat(rawAmountVal)) && parseFloat(rawAmountVal) > 0;
      const hasBuyer = buyerIdx !== -1 && String(row[buyerIdx] || '').trim().length > 0;
      const isOrderRow = hasOrderAmount || (hasBuyer && filledCellCount >= 4);

      // 섹션 마켓 구분 헤더 정밀 감지 (노란색 구분행 등: 주문금액이 없고 주문 데이터가 아닌 구분행)
      if (!isOrderRow) {
        const detectedMarketHeader = detectMarketFromText(rowText);
        if (detectedMarketHeader) {
          currentMarket = detectedMarketHeader;
          continue;
        }
      }

      // 개별 행 판매점(마켓) 결정: 판매점 컬럼이 명시된 경우만 해당 셀 추출, 아니면 현재 섹션의 currentMarket 적용
      let market = currentMarket;
      if (marketIdx !== -1 && row[marketIdx]) {
        const mVal = String(row[marketIdx]).trim();
        if (mVal) {
          market = detectMarketFromText(mVal) || mVal;
        }
      }

      const buyerName = buyerIdx !== -1 ? String(row[buyerIdx] || '').trim() : '고객';
      let rawProdName = productNameIdx !== -1 ? String(row[productNameIdx] || '').trim() : '';
      const optionVal = optionIdx !== -1 ? String(row[optionIdx] || '').trim() : '';

      // 상품명에 옵션 결합 (중복 방지)
      if (optionVal && !rawProdName.includes(optionVal) && !optionVal.includes('선택:없음') && optionVal !== '-') {
        rawProdName = `${rawProdName} (${optionVal})`;
      }

      const cleanedProdName = cleanProductName(rawProdName, buyerName);
      const finalProductName = cleanedProdName || rawProdName;

      // 수량 파싱
      let quantity = 1;
      if (qtyIdx !== -1 && row[qtyIdx] !== undefined) {
        const qParsed = parseInt(String(row[qtyIdx]).replace(/,/g, '').trim(), 10);
        if (!isNaN(qParsed) && qParsed > 0) quantity = qParsed;
      }

      // 결제금액 파싱
      let amount = 0;
      if (amountIdx !== -1 && row[amountIdx] !== undefined) {
        const aParsed = parseFloat(String(row[amountIdx]).replace(/,/g, '').trim());
        if (!isNaN(aParsed) && aParsed >= 0) amount = Math.round(aParsed);
      }

      // 정산가 파싱
      let settlementAmount = 0;
      if (settlementIdx !== -1 && row[settlementIdx] !== undefined && String(row[settlementIdx]).trim() !== '') {
        const sParsed = parseFloat(String(row[settlementIdx]).replace(/,/g, '').trim());
        if (!isNaN(sParsed) && sParsed > 0) settlementAmount = Math.round(sParsed);
      }

      // 결제금액과 정산가 상호 폴백 보장
      if (amount <= 0 && settlementAmount > 0) {
        amount = settlementAmount;
      } else if (settlementAmount <= 0 && amount > 0) {
        settlementAmount = amount;
      }

      // 유효하지 않은 데이터 건너뛰기
      if (!finalProductName || (quantity === 0 && amount === 0)) continue;

      // 행별 주문일자 파싱 (엑셀 셀에 날짜가 있으면 우선 적용, 없으면 파일명 날짜 폴백)
      let rowOrderDate = fileMeta.orderDate;
      let rowYear = fileMeta.year;
      let rowMonth = fileMeta.month;
      let rowWeekStr = fileMeta.weekStr;

      if (dateIdx !== -1 && row[dateIdx]) {
        const rawDateCell = String(row[dateIdx]).trim();
        const dMatch = rawDateCell.match(/(20\d{2})[-/.년\s]+(\d{1,2})[-/.월\s]+(\d{1,2})/);
        if (dMatch) {
          const y = dMatch[1];
          const m = String(parseInt(dMatch[2], 10)).padStart(2, '0');
          const d = String(parseInt(dMatch[3], 10)).padStart(2, '0');
          rowOrderDate = `${y}-${m}-${d}`;
          rowYear = parseInt(y, 10);
          rowMonth = `${y}-${m}`;
          const dObj = new Date(rowYear, parseInt(m, 10) - 1, parseInt(d, 10));
          const firstDay = new Date(rowYear, parseInt(m, 10) - 1, 1);
          const weekNum = Math.ceil((dObj.getDate() + firstDay.getDay()) / 7);
          rowWeekStr = `${rowYear}년 ${m}월 ${weekNum}주차`;
        }
      }

      const category = categorizeProduct(finalProductName);

      records.push({
        id: `${fileName}_${rIdx}_${Math.random().toString(36).substring(2, 7)}`,
        fileName,
        orderDate: rowOrderDate,
        year: rowYear,
        month: rowMonth,
        weekStr: rowWeekStr,
        batch: fileMeta.batch,
        market,
        buyerName: buyerName || '고객',
        productName: finalProductName,
        category,
        quantity: quantity || 1,
        amount: amount || 0,
        settlementAmount: settlementAmount || amount,
        unitPrice: quantity > 0 ? Math.round(amount / quantity) : amount,
        settlementUnitPrice: quantity > 0 ? Math.round(settlementAmount / quantity) : settlementAmount
      });
    }

    return records;
  }

  // 2. Fallback: 헤더 행을 못 찾았을 때의 정밀 추출 로직
  const records = [];
  let currentMarket = '네이버 스마트스토어';

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!row || row.length === 0) continue;

    const rowText = row.map(c => String(c || '').trim()).join(' ');

    if (rowText.includes('지마켓') || rowText.includes('G마켓') || rowText.includes('GMARKET')) {
      currentMarket = '지마켓';
      continue;
    } else if (rowText.includes('토스') || rowText.includes('TOSS')) {
      currentMarket = '토스';
      continue;
    } else if (rowText.includes('알리') || rowText.includes('ALIEXPRESS') || rowText.includes('알리익스프레스')) {
      currentMarket = '알리익스프레스';
      continue;
    } else if (rowText.includes('옥션') || rowText.includes('AUCTION')) {
      currentMarket = '옥션';
      continue;
    } else if (rowText.includes('11번가') || rowText.includes('11ST')) {
      currentMarket = '11번가';
      continue;
    } else if (rowText.includes('쿠팡') || rowText.includes('COUPANG')) {
      currentMarket = '쿠팡';
      continue;
    } else if (rowText.includes('네이버') || rowText.includes('스마트스토어')) {
      currentMarket = '네이버 스마트스토어';
      continue;
    }

    if (rowText.includes('구매자') || rowText.includes('상품명') || rowText.includes('수량') || (rowText.includes('합계') && !rowText.match(/\d/))) {
      continue;
    }

    let buyerName = '';
    let rawProductName = '';
    let quantity = 0;
    let amount = 0;
    let settlementAmount = 0;

    const cells = row.map(c => String(c || '').trim()).filter(c => c !== '');
    if (cells.length === 0) continue;

    for (let cIdx = 0; cIdx < cells.length; cIdx++) {
      const val = cells[cIdx];
      const cleanVal = val.replace(/,/g, '').trim();

      if (cleanVal.length >= 12 || /^01\d{8,9}$/.test(cleanVal) || /^0\d{8,11}$/.test(cleanVal) || /^\d{11,}$/.test(cleanVal)) {
        continue;
      }
      if (/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{3,4}/.test(val) || /^010\d{7,8}$/.test(val) || val.includes('010-')) {
        continue;
      }

      const numVal = Number(cleanVal);
      if (!isNaN(numVal) && numVal > 0) {
        if (numVal < 500 && quantity === 0) {
          quantity = numVal;
        } else if (numVal >= 500 && numVal <= 50000000) {
          if (amount === 0) {
            amount = numVal;
          } else if (settlementAmount === 0 && Math.abs(numVal - amount) < amount * 0.7) {
            settlementAmount = numVal;
          }
        }
      } else {
        // 제품 키워드가 포함된 긴 문자열은 상품명으로 취급
        if (val.length > 6 || /(마이크로|WIZMAX|CLASSIC|COOLMAX|12V|키보드|마우스|파워|케이스|쿨러|SSD|RTX|GAMDIAS|EZDIY)/i.test(val)) {
          if (rawProductName) rawProductName += ' ' + val;
          else rawProductName = val;
        } else if (!buyerName && val.length <= 5 && !/(블랙|화이트|실버|골드|그레이|레드|블루)/i.test(val)) {
          buyerName = val;
        }
      }
    }

    const cleanedProduct = cleanProductName(rawProductName, buyerName);
    const finalProductName = cleanedProduct || rawProductName;

    if (!finalProductName || (quantity === 0 && amount === 0)) continue;

    const category = categorizeProduct(finalProductName);
    const finalSettlement = settlementAmount > 0 ? settlementAmount : amount;

    records.push({
      id: `${fileName}_${i}_${Math.random().toString(36).substring(2, 7)}`,
      fileName,
      orderDate: fileMeta.orderDate,
      year: fileMeta.year,
      month: fileMeta.month,
      weekStr: fileMeta.weekStr,
      batch: fileMeta.batch,
      market: currentMarket,
      buyerName: buyerName || '고객',
      productName: finalProductName,
      category,
      quantity: quantity || 1,
      amount: amount || 0,
      settlementAmount: finalSettlement,
      unitPrice: quantity > 0 ? Math.round(amount / quantity) : amount,
      settlementUnitPrice: quantity > 0 ? Math.round(finalSettlement / quantity) : finalSettlement
    });
  }

  return records;
}

/**
 * 다차원 집계 유틸리티 (연/월/주/마켓/카테고리 종합)
 */
export function aggregateMarketData(records = []) {
  const byMarket = {};
  const byCategory = {};
  const byYear = {};
  const byMonth = {};
  const byWeek = {};
  const marketCategoryMatrix = {};
  const categoryMarketMatrix = {};
  const timeSeries = {};

  let totalRevenue = 0;
  let totalSettlement = 0;
  let totalQuantity = 0;
  let totalOrders = records.length;

  records.forEach(r => {
    const rev = r.amount || 0;
    const set = r.settlementAmount || rev;
    const qty = r.quantity || 1;

    totalRevenue += rev;
    totalSettlement += set;
    totalQuantity += qty;

    // 1. 마켓별 집계
    if (!byMarket[r.market]) {
      byMarket[r.market] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    byMarket[r.market].amount += rev;
    byMarket[r.market].settlementAmount += set;
    byMarket[r.market].quantity += qty;
    byMarket[r.market].count += 1;

    // 2. 카테고리별 집계
    if (!byCategory[r.category]) {
      byCategory[r.category] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    byCategory[r.category].amount += rev;
    byCategory[r.category].settlementAmount += set;
    byCategory[r.category].quantity += qty;
    byCategory[r.category].count += 1;

    // 3. 연도별 집계
    const yKey = String(r.year || '2026');
    if (!byYear[yKey]) {
      byYear[yKey] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    byYear[yKey].amount += rev;
    byYear[yKey].settlementAmount += set;
    byYear[yKey].quantity += qty;
    byYear[yKey].count += 1;

    // 4. 월별 집계
    const mKey = r.month || '2026-01';
    if (!byMonth[mKey]) {
      byMonth[mKey] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    byMonth[mKey].amount += rev;
    byMonth[mKey].settlementAmount += set;
    byMonth[mKey].quantity += qty;
    byMonth[mKey].count += 1;

    // 5. 주차별 집계
    const wKey = r.weekStr || '2026년 01월 1주차';
    if (!byWeek[wKey]) {
      byWeek[wKey] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    byWeek[wKey].amount += rev;
    byWeek[wKey].settlementAmount += set;
    byWeek[wKey].quantity += qty;
    byWeek[wKey].count += 1;

    // 6. 마켓 x 카테고리 매트릭스
    if (!marketCategoryMatrix[r.market]) marketCategoryMatrix[r.market] = {};
    if (!marketCategoryMatrix[r.market][r.category]) {
      marketCategoryMatrix[r.market][r.category] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    marketCategoryMatrix[r.market][r.category].amount += rev;
    marketCategoryMatrix[r.market][r.category].settlementAmount += set;
    marketCategoryMatrix[r.market][r.category].quantity += qty;
    marketCategoryMatrix[r.market][r.category].count += 1;

    // 7. 카테고리 x 마켓 매트릭스
    if (!categoryMarketMatrix[r.category]) categoryMarketMatrix[r.category] = {};
    if (!categoryMarketMatrix[r.category][r.market]) {
      categoryMarketMatrix[r.category][r.market] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    categoryMarketMatrix[r.category][r.market].amount += rev;
    categoryMarketMatrix[r.category][r.market].settlementAmount += set;
    categoryMarketMatrix[r.category][r.market].quantity += qty;
    categoryMarketMatrix[r.category][r.market].count += 1;

    // 8. 시계열(주차)
    if (!timeSeries[wKey]) {
      timeSeries[wKey] = { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    }
    timeSeries[wKey].amount += rev;
    timeSeries[wKey].settlementAmount += set;
    timeSeries[wKey].quantity += qty;
    timeSeries[wKey].count += 1;
  });

  return {
    totalRevenue,
    totalSettlement,
    totalQuantity,
    totalOrders,
    byMarket,
    byCategory,
    byYear,
    byMonth,
    byWeek,
    marketCategoryMatrix,
    categoryMarketMatrix,
    timeSeries
  };
}

/**
 * ── ★ 카테고리 매핑 & 규칙 클라우드 3중 안전 동기화 엔진 ──
 * 서버 실행, 브라우저 캐시 삭제, 다른 PC 접속 시에도 단 1개의 매핑도 유실되지 않도록
 * Firestore 클라우드와 로컬 저장소를 실시간 병합 및 자동 복원합니다.
 */
let isCloudSyncInitialized = false;

export function initCategoryCloudSync() {
  if (isCloudSyncInitialized) return;
  isCloudSyncInitialized = true;

  // 1. 1:1 제품 매핑 실시간 클라우드 동기화 및 복원
  try {
    const productDocRef = doc(db, 'openMarketProductMappings', 'master');
    onSnapshot(productDocRef, (snap) => {
      if (snap.exists()) {
        const cloudData = snap.data();
        const cloudMappings = cloudData?.mappings || {};
        const localMappings = getCustomProductMappings();
        
        // 로컬과 클라우드 합집합 병합 (새로운 매핑 우선 보존)
        const mergedMappings = { ...cloudMappings, ...localMappings };
        localStorage.setItem('erp_openmarket_exact_product_mappings_v1', JSON.stringify(mergedMappings));
        window.dispatchEvent(new CustomEvent('openmarket_mappings_updated', { detail: { mappings: mergedMappings } }));

        // 로컬에 새 항목이 더 많으면 클라우드에도 즉시 반영
        if (Object.keys(localMappings).length > Object.keys(cloudMappings).length) {
          setDoc(productDocRef, { mappings: mergedMappings, updatedAt: new Date().toISOString() }).catch(() => {});
        }
      } else {
        // 클라우드에 아직 없으면 현재 로컬 매핑을 클라우드에 첫 업로드
        const localMappings = getCustomProductMappings();
        if (Object.keys(localMappings).length > 0) {
          setDoc(productDocRef, { mappings: localMappings, updatedAt: new Date().toISOString() }).catch(() => {});
        }
      }
    });

    // 2. 카테고리 목록 클라우드 동기화
    const catListRef = doc(db, 'openMarketCategoryConfig', 'categoryList');
    onSnapshot(catListRef, (snap) => {
      if (snap.exists()) {
        const cloudList = snap.data()?.list;
        if (Array.isArray(cloudList) && cloudList.length > 0) {
          const localList = getCustomCategoryList();
          const mergedList = Array.from(new Set([...cloudList, ...localList]));
          localStorage.setItem(CATEGORY_LIST_KEY, JSON.stringify(mergedList));
          window.dispatchEvent(new CustomEvent('openmarket_category_list_updated', { detail: { categories: mergedList } }));
        }
      }
    });

    // 3. 키워드 규칙 클라우드 동기화
    const rulesRef = doc(db, 'openMarketCategoryConfig', 'rules');
    onSnapshot(rulesRef, (snap) => {
      if (snap.exists()) {
        const cloudRules = snap.data()?.rules;
        if (cloudRules && typeof cloudRules === 'object') {
          const localRules = getCustomCategoryRules();
          const mergedRules = { ...cloudRules, ...localRules };
          localStorage.setItem('erp_openmarket_category_rules', JSON.stringify(mergedRules));
          window.dispatchEvent(new CustomEvent('openmarket_rules_updated', { detail: { rules: mergedRules } }));
        }
      }
    });

  } catch (err) {
    console.error('Error initializing Category Cloud Sync:', err);
  }
}

// 모듈 로드 시 자동 실행
initCategoryCloudSync();
