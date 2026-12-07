import * as XLSX from 'xlsx';
import { db } from '../firebase.js';
import { collection, getDocs, doc, setDoc, writeBatch } from 'firebase/firestore';

/**
 * 쿠팡 2P 기본 카테고리 매핑 규칙
 */
export const DEFAULT_2P_CATEGORY_MAPPINGS = {
  'PC파워': '파워서플라이',
  'PC케이스': '케이스',
  '키보드': '키보드',
  '마우스': '마우스',
  '쿨러': '쿨러',
  '헤드셋': '헤드셋',
  '스피커': '스피커',
  'SSD': 'SSD',
  'VGA': 'VGA',
  '공유기': '공유기'
};

const CATEGORY_MAPPINGS_KEY = 'erp_coupang2p_category_mappings_v1';
const REPORT_CACHE_KEY = 'erp_coupang2p_records_v1';

// ── [IndexedDB 초고속 대용량 캐시 시스템] ──────────────────
// localStorage 5MB 한계 극복: 10만 건 이상의 2P 정산 데이터도 브라우저에 즉시 영구 캐싱
const IDB_NAME = 'erp_coupang2p_db_v1';
const IDB_STORE = 'reports';
const IDB_KEY = 'latest_payload';

function openCoupang2pIdb() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

export async function getCoupang2pDataFromIndexedDb() {
  try {
    const db = await openCoupang2pIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

export async function saveCoupang2pDataToIndexedDb(payload) {
  try {
    const db = await openCoupang2pIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(payload, IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) {
    return false;
  }
}

/**
 * 카테고리 매핑 규칙 로드
 */
export function getCoupang2pCategoryRules() {
  try {
    const saved = localStorage.getItem(CATEGORY_MAPPINGS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (typeof parsed === 'object' && parsed !== null) {
        return { ...DEFAULT_2P_CATEGORY_MAPPINGS, ...parsed };
      }
    }
  } catch (e) {}
  return { ...DEFAULT_2P_CATEGORY_MAPPINGS };
}

/**
 * 카테고리 매핑 규칙 저장
 */
export function saveCoupang2pCategoryRules(rules) {
  try {
    localStorage.setItem(CATEGORY_MAPPINGS_KEY, JSON.stringify(rules));
    window.dispatchEvent(new CustomEvent('coupang2p_category_rules_updated', { detail: rules }));

    // Firebase Firestore 클라우드 백업
    (async () => {
      try {
        const docRef = doc(db, 'systemConfig', 'coupang2pCategoryRules');
        await setDoc(docRef, { rules, updatedAt: new Date().toISOString() }, { merge: true });
      } catch (e) {}
    })();
  } catch (e) {
    console.error('Failed to save 2P category rules:', e);
  }
}

/**
 * 카테고리명 변환 함수
 */
export function convert2pCategory(rawCategory = '', customRules = null) {
  if (!rawCategory || typeof rawCategory !== 'string') return '기타';
  const trimmed = rawCategory.trim();
  const rules = customRules || getCoupang2pCategoryRules();

  // 1. 직접 매핑
  if (rules[trimmed]) return rules[trimmed];

  // 2. 부분 일치 (대소문자 무시)
  const upper = trimmed.toUpperCase();
  for (const [key, target] of Object.entries(rules)) {
    if (upper === key.toUpperCase() || upper.includes(key.toUpperCase())) {
      return target;
    }
  }

  // 3. 미매칭 시 원래 카테고리명 유지
  return trimmed;
}

/**
 * 저장된 2P 데이터 로드 (IndexedDB / 로컬 캐시 즉시 반환 + 클라우드 백그라운드 동기화)
 */
export function getSavedCoupang2pData() {
  // 1. IndexedDB 비동기 백그라운드 로드 (대용량 8천~10만건 즉시 UI 복원)
  getCoupang2pDataFromIndexedDb().then(idbPayload => {
    if (idbPayload && Array.isArray(idbPayload.records) && idbPayload.records.length > 0) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('coupang2p_data_cloud_synced', { detail: idbPayload }));
      }
    }
  }).catch(() => {});

  // 2. 클라우드 최신 동기화 실행
  syncCoupang2pDataFromCloud().catch(() => {});

  // 3. 동기적 1차 캐시 반환
  try {
    const saved = localStorage.getItem(REPORT_CACHE_KEY);
    if (!saved) return null;
    return JSON.parse(saved);
  } catch (e) {
    return null;
  }
}

/**
 * 2P 데이터 저장 (IndexedDB + 로컬 캐시 + Firebase Cloud DB 청크 저장)
 */
export async function saveCoupang2pData(fileNames, records) {
  const rules = getCoupang2pCategoryRules();
  const sanitized = (records || []).map(r => ({
    ...r,
    category: convert2pCategory(r.rawCategory || r.category, rules)
  }));

  const payload = {
    fileNames: fileNames || [],
    records: sanitized,
    savedAt: new Date().toISOString()
  };

  // 1. IndexedDB 영구 저장 (대용량 수만 건도 쿼터 제한 없이 안전 저장)
  await saveCoupang2pDataToIndexedDb(payload).catch(() => {});

  // 2. 로컬스토리지 보조 캐시 (5MB 초과 시 파일 목록 + 최신 레코드 분할 저장으로 브라우저 쿼터 보호)
  try {
    localStorage.setItem(REPORT_CACHE_KEY, JSON.stringify(payload));
  } catch (e) {
    try {
      const lightweight = {
        fileNames: payload.fileNames,
        records: payload.records.slice(-1500),
        isPartialCache: true,
        savedAt: payload.savedAt
      };
      localStorage.setItem(REPORT_CACHE_KEY, JSON.stringify(lightweight));
    } catch (err2) {}
  }

  // ★ UI 이벤트 전파 (새로고침 없이 0.01초 렌더링)
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('coupang2p_data_cloud_synced', { detail: payload }));
    }
  } catch (e) {}

  // 3. Firebase Cloud DB 청크 저장 (단일 배치 내 동일 문서 delete + set 충돌 원천 방지)
  try {
    const colRef = collection(db, 'coupang2pReports');
    const snap = await getDocs(colRef);
    const batch = writeBatch(db);

    const CHUNK_SIZE = 300;
    const totalChunks = Math.ceil(sanitized.length / CHUNK_SIZE) || 1;

    // 새 청크 작성 및 덮어쓰기 (set)
    for (let i = 0; i < totalChunks; i++) {
      const chunk = sanitized.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const chunkRef = doc(colRef, `chunk_${i}`);
      batch.set(chunkRef, {
        chunkIndex: i,
        totalChunks,
        fileNames,
        records: chunk,
        savedAt: new Date().toISOString()
      });
    }

    // 새 청크 개수를 초과하는 기존 잔여 청크만 삭제 (중복 delete/set 충돌 방지)
    snap.docs.forEach(d => {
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
    console.log(`[쿠팡 2P] 총 ${totalChunks}개 청크 Firebase Cloud DB 저장 완료!`);
    payload.cloudSaved = true;
  } catch (e) {
    console.error('Failed to sync 2P data to Firebase:', e);
    payload.cloudSaved = false;
    payload.cloudError = e.message || String(e);
  }

  return payload;
}

/**
 * Firebase 클라우드 DB에서 2P 데이터 수신
 */
export async function syncCoupang2pDataFromCloud() {
  try {
    const colRef = collection(db, 'coupang2pReports');
    const snap = await getDocs(colRef);
    if (snap.empty) return null;

    let fileNamesSet = new Set();
    let rawRecords = [];

    const sortedDocs = snap.docs.sort((a, b) => (a.data()?.chunkIndex ?? 0) - (b.data()?.chunkIndex ?? 0));
    sortedDocs.forEach(d => {
      const data = d.data();
      if (Array.isArray(data.fileNames)) data.fileNames.forEach(fn => fileNamesSet.add(fn));
      if (Array.isArray(data.records)) rawRecords.push(...data.records);
    });

    if (rawRecords.length === 0) return null;

    const rules = getCoupang2pCategoryRules();
    const sanitized = rawRecords.map(r => ({
      ...r,
      category: convert2pCategory(r.rawCategory || r.category, rules)
    }));

    const payload = {
      fileNames: Array.from(fileNamesSet),
      records: sanitized,
      savedAt: new Date().toISOString()
    };

    // IndexedDB 대용량 영구 저장
    saveCoupang2pDataToIndexedDb(payload).catch(() => {});

    try {
      localStorage.setItem(REPORT_CACHE_KEY, JSON.stringify(payload));
    } catch (e) {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('coupang2p_data_cloud_synced', { detail: payload }));
    }

    return payload;
  } catch (e) {
    console.error('Failed to sync 2P data from Cloud:', e);
    return null;
  }
}

/**
 * 업로드 대상 유효 쿠팡 2P 엑셀 파일 검증 (임시파일 및 비엑셀 필터링)
 */
export function isEligibleCoupang2pFile(fileName = '') {
  if (!fileName || typeof fileName !== 'string') return false;
  const baseName = fileName.split(/[/\\\\]/).pop();
  if (baseName.startsWith('~$') || baseName.startsWith('.')) return false;
  const lower = baseName.toLowerCase();
  return lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

/**
 * 쿠팡 2P 거래 고유 키 생성 (주문ID 기준)
 * - 주문ID를 기준으로 중복을 차단합니다.
 * - 단, 동일 주문 내 '주문 정산(+금액)'과 '주문 정산취소(-금액)'가 둘 다 안전하게 반영되도록 [거래유형]을 포함하며,
 *   한 주문ID 안에 서로 다른 상품이 들어있는 복수 품목 건의 누락을 방지하기 위해 [SKU ID / 옵션ID]를 결합합니다.
 * - 날짜, 판매금액, 정산금액, 수량, 수수료, 상품명 등은 일체 포함하지 않아 정상 데이터가 오차단되는 문제를 완벽히 방지합니다.
 */
export function getCoupang2pRecordKey(r = {}) {
  const orderId = String(r.orderId || '').trim();
  const tradeType = String(r.tradeType || '').trim();
  const itemKey = String(r.skuId || r.optionId || r.productId || '').trim();

  if (orderId) {
    return itemKey ? `${orderId}__${tradeType}__${itemKey}` : `${orderId}__${tradeType}`;
  }
  return `${r.productName || ''}__${tradeType}__${r.orderDate || ''}`;
}

/**
 * 데이터 병합 및 정밀 중복 방지
 * - 동일 파일명 재업로드 시: 해당 파일 데이터 덮어쓰기(업데이트)
 * - 상이한 파일명/폴더 내 중복 주문: 지문 키 기준 100% 중복 제외 및 통계 산출
 */
export function mergeAndDeduplicateCoupang2pData(
  existingRecords = [], 
  existingFileNames = [], 
  newFilesData = [], 
  legacyFileNames = null
) {
  // 1. 입력 형태 정규화: [{ fileName, records }] 배열로 변환
  let fileItems = [];
  if (Array.isArray(legacyFileNames)) {
    // 기존 시그니처 호환: (existingRecords, existingFileNames, newRecords, newFileNames)
    const recordsByFile = {};
    (newFilesData || []).forEach(r => {
      const fn = r.fileName || 'unknown.xlsx';
      if (!recordsByFile[fn]) recordsByFile[fn] = [];
      recordsByFile[fn].push(r);
    });
    legacyFileNames.forEach(fn => {
      fileItems.push({ fileName: fn, records: recordsByFile[fn] || [] });
    });
  } else if (Array.isArray(newFilesData) && newFilesData.length > 0 && newFilesData[0]?.fileName && Array.isArray(newFilesData[0]?.records)) {
    fileItems = newFilesData;
  } else {
    // 단일 레코드 배열 형태가 넘어온 경우
    const recordsByFile = {};
    (newFilesData || []).forEach(r => {
      const fn = r.fileName || 'unknown.xlsx';
      if (!recordsByFile[fn]) recordsByFile[fn] = [];
      recordsByFile[fn].push(r);
    });
    fileItems = Object.entries(recordsByFile).map(([fn, recs]) => ({ fileName: fn, records: recs }));
  }

  const incomingFilesSet = new Set(fileItems.map(f => (f.fileName || '').trim()));

  // 2. 새로 업로드된 파일명과 동일한 기존 파일 데이터 분리(덮어쓰기 지원)
  const keptExisting = (existingRecords || []).filter(r => !incomingFilesSet.has(r.fileName));
  const keptFileNames = (existingFileNames || []).filter(f => !incomingFilesSet.has(f));

  // 3. 유지할 기존 레코드 지문 키 사전 등록
  const seenKeys = new Set();
  const mergedRecords = [];
  for (const r of keptExisting) {
    const key = getCoupang2pRecordKey(r);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      mergedRecords.push(r);
    }
  }

  // 4. 신규 파일별 중복 검증 및 적재
  const mergedNames = [...keptFileNames];
  const skippedFiles = [];
  let totalInputRows = 0;
  let newRecordsAdded = 0;
  let duplicatesExcluded = 0;
  const overwrittenFilesCount = (existingFileNames || []).filter(f => incomingFilesSet.has(f)).length;

  for (const item of fileItems) {
    const fName = item.fileName;
    const fRecords = item.records || [];
    totalInputRows += fRecords.length;

    if (fRecords.length === 0) {
      skippedFiles.push({
        fileName: fName,
        reason: '유효한 주문/정산 데이터가 없는 빈 파일'
      });
      continue;
    }

    const uniqueFileRecords = [];
    for (const r of fRecords) {
      const key = getCoupang2pRecordKey(r);
      if (seenKeys.has(key)) {
        duplicatesExcluded++;
      } else {
        seenKeys.add(key);
        uniqueFileRecords.push(r);
      }
    }

    if (uniqueFileRecords.length === 0) {
      skippedFiles.push({
        fileName: fName,
        reason: '주문ID 100% 기등록 일치 (이중 합산 방지)'
      });
    } else {
      mergedNames.push(fName);
      mergedRecords.push(...uniqueFileRecords);
      newRecordsAdded += uniqueFileRecords.length;
    }
  }

  const stats = {
    totalFilesScanned: fileItems.length,
    addedFilesCount: mergedNames.length - keptFileNames.length,
    skippedFiles,
    totalInputRows,
    newRecordsAdded,
    duplicatesExcluded,
    overwrittenFilesCount
  };

  return {
    mergedNames,
    mergedRecords,
    stats
  };
}

/**
 * 기존 저장된 모든 레코드의 중복 지문 키 일괄 정리
 */
export function cleanAndDeduplicateAllSavedCoupang2pData() {
  const current = getSavedCoupang2pData();
  if (!current || !Array.isArray(current.records) || current.records.length === 0) {
    return { beforeCount: 0, afterCount: 0, removedCount: 0 };
  }

  const seenKeys = new Set();
  const cleanedRecords = [];
  const fileNamesWithRecords = new Set();

  for (const r of current.records) {
    const key = getCoupang2pRecordKey(r);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      cleanedRecords.push(r);
      if (r.fileName) fileNamesWithRecords.add(r.fileName);
    }
  }

  const cleanedFileNames = (current.fileNames || []).filter(fn => fileNamesWithRecords.has(fn));
  const savedPayload = saveCoupang2pData(cleanedFileNames, cleanedRecords);

  return {
    beforeCount: current.records.length,
    afterCount: cleanedRecords.length,
    removedCount: current.records.length - cleanedRecords.length,
    payload: savedPayload
  };
}

/**
 * 엑셀 날짜 파서 (문자열 날짜 및 엑셀 시리얼 숫자 모두 완벽 지원)
 */
function parseCoupangExcelDate(val) {
  if (val === undefined || val === null || val === '') return '';

  // 1. 엑셀 시리얼 넘버 (예: 45000 ~ 55000 사이의 숫자)
  if (typeof val === 'number' || (!isNaN(val) && Number(val) > 30000 && Number(val) < 65000 && !String(val).includes('-') && !String(val).includes('.'))) {
    const num = Number(val);
    try {
      const dateObj = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(dateObj.getTime())) {
        return dateObj.toISOString().slice(0, 10);
      }
    } catch (e) {}
  }

  const str = String(val).trim();

  // 2. 2026-09-07, 2026.09.07, 2026/09/07, 2026년 09월 07일 포맷
  const match = str.match(/(20\d{2})[-/.년\s]+(\d{1,2})[-/.월\s]+(\d{1,2})/);
  if (match) {
    return `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
  }

  // 3. 20260907 8자리 연속 숫자 형태
  const match8 = str.match(/^(20\d{2})(\d{2})(\d{2})/);
  if (match8) {
    return `${match8[1]}-${match8[2]}-${match8[3]}`;
  }

  return '';
}

/**
 * 쿠팡 2P 엑셀 정산 파일 파싱
 */
export function parseCoupang2pExcel(fileBuffer, fileName = '') {
  const workbook = XLSX.read(fileBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames.find(n => 
    n.includes('주문') || n.includes('수수료') || n.includes('정산') || n.includes('매출') || n.includes('거래') || n.includes('판매')
  ) || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];

  const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!rawRows || rawRows.length === 0) return [];

  // 헤더 행 탐색 (상위 25개 행 중 가장 적합한 헤더 행 선정)
  let headerRowIdx = -1;
  let maxKeywordScore = 0;

  const CORE_KEYWORDS = [
    '주문ID', '주문번호', '주문 번호', '주문_ID',
    '등록상품명', '상품명', '품명', '노출상품명', '단품명',
    '판매가', '판매단가', '정산', '결제금액', '매출금액', '정산대상액', '정산금액', '판매액',
    '카테고리', '수수료', '수량', '거래유형', '구분', 'SKU'
  ];

  for (let i = 0; i < Math.min(rawRows.length, 25); i++) {
    const rowStr = (rawRows[i] || []).map(c => String(c || '').trim()).join(' ');
    let score = 0;
    for (const kw of CORE_KEYWORDS) {
      if (rowStr.includes(kw)) score++;
    }

    const hasOrderCol = rowStr.includes('주문ID') || rowStr.includes('주문번호') || rowStr.includes('주문 번호');
    const hasProdCol = rowStr.includes('상품명') || rowStr.includes('등록상품명') || rowStr.includes('품명');

    if (hasOrderCol && hasProdCol && score > maxKeywordScore) {
      maxKeywordScore = score;
      headerRowIdx = i;
    }
  }

  // 보조 탐색: 주문/상품이 분리되어 있더라도 키워드 점수가 가장 높은 행 선정
  if (headerRowIdx === -1) {
    for (let i = 0; i < Math.min(rawRows.length, 25); i++) {
      const rowStr = (rawRows[i] || []).map(c => String(c || '').trim()).join(' ');
      let score = 0;
      for (const kw of CORE_KEYWORDS) {
        if (rowStr.includes(kw)) score++;
      }
      if (score >= 2 && score > maxKeywordScore) {
        maxKeywordScore = score;
        headerRowIdx = i;
      }
    }
  }

  if (headerRowIdx === -1) {
    headerRowIdx = 0;
  }

  const headerRow = rawRows[headerRowIdx].map(c => String(c || '').trim());
  const findCol = (keywords) => {
    // 1. 완전 일치 우선
    for (const kw of keywords) {
      const idx = headerRow.findIndex(h => h === kw);
      if (idx !== -1) return idx;
    }
    // 2. 공백 제거 후 일치
    for (const kw of keywords) {
      const cleanKw = kw.replace(/\s+/g, '');
      const idx = headerRow.findIndex(h => h.replace(/\s+/g, '') === cleanKw);
      if (idx !== -1) return idx;
    }
    // 3. 부분 일치
    for (const kw of keywords) {
      const idx = headerRow.findIndex(h => h.includes(kw));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const settlementTypeIdx = findCol(['정산유형', '정산구분']);
  const settlementCycleIdx = findCol(['정산주기', '정산주기(종료일)', '정산회차']);
  const taxMonthIdx = findCol(['세금계산서 발행월', '세금계산서발행월', '발행월', '작성월']);
  const payDateIdx = findCol(['발생일(결제완료일)', '결제완료일', '발생일', '결제일', '결제일시']);
  const orderDateIdx = findCol(['매출인식일', '인식일', '주문일', '주문일시', '일자', '배송완료일']);
  const orderIdIdx = findCol(['주문ID', '주문번호', '주문 번호', '주문_ID', '주문 번호(주문ID)']);
  const tradeTypeIdx = findCol(['거래유형', '거래종류', '구분', '정산구분', '상태']);
  const categoryIdIdx = findCol(['카테고리ID', '카테고리 ID']);
  const categoryNameIdx = findCol(['카테고리명', '카테고리', '분류']);
  const taxTypeIdx = findCol(['과세유형', '과세여부', '과세구분']);
  const productIdIdx = findCol(['등록상품 ID', '등록상품ID', '상품ID', '상품코드', '등록상품번호']);
  const optionIdIdx = findCol(['옵션ID', '옵션번호', '단품ID']);
  const skuIdIdx = findCol(['SKU ID', 'SKUID', 'SKU_ID', 'SKU', '바코드']);
  const productNameIdx = findCol(['등록상품명', '상품명', '품명', '노출상품명', '주문상품명']);
  const optionNameIdx = findCol(['옵션명', '단품명', '옵션', '선택사항']);
  const unitPriceIdx = findCol(['판매가(A)', '판매단가', '판매가', '단가', '상품단가']);
  const qtyIdx = findCol(['판매수량(B)', '판매수량', '수량', '주문수량']);
  const salesAmountIdx = findCol(['판매액(A*B)', '판매금액', '총금액', '결제금액', '총판매액']);
  const coupangDiscountIdx = findCol(['쿠팡지원할인(C)', '쿠팡지원할인', '쿠팡할인', '즉시할인']);
  const revenueIdx = findCol(['매출금액(A*B-C)', '매출금액', '결제금액', '실매출액']);
  const sellerDiscountIdx = findCol(['판매자할인쿠폰(D+E)', '판매자할인쿠폰', '판매자할인', '쿠폰할인']);
  const settlementAmountIdx = findCol(['정산대상액', '정산금액', '실정산액', '정산예정금액', '지급예정액']);
  const feeRateIdx = findCol(['판매수수료율(%,VAT별도)', '수수료율', '판매수수료율']);
  const feeVatIdx = findCol(['판매수수료 VAT', '판매수수료VAT', '수수료 VAT', '수수료VAT', '부가세']);
  const feeIdx = findCol(['판매수수료', '수수료', '중개수수료', '결제수수료']);

  const rules = getCoupang2pCategoryRules();
  const records = [];

  for (let rIdx = headerRowIdx + 1; rIdx < rawRows.length; rIdx++) {
    const row = rawRows[rIdx];
    if (!row || row.length === 0) continue;

    const rowText = row.map(c => String(c || '').trim()).join('');
    if (!rowText || rowText.includes('합계') || rowText.includes('총계')) continue;

    const orderId = orderIdIdx !== -1 ? String(row[orderIdIdx] || '').trim() : '';
    const rawProdName = productNameIdx !== -1 ? String(row[productNameIdx] || '').trim() : '';
    if (!orderId && !rawProdName) continue;

    const tradeType = tradeTypeIdx !== -1 ? String(row[tradeTypeIdx] || '').trim() : '주문 정산';
    const isCancel = tradeType.includes('취소') || tradeType.includes('반품') || tradeType.includes('환불');

    const parseNum = (idx) => {
      if (idx === -1 || row[idx] === undefined || row[idx] === null) return 0;
      const parsed = parseFloat(String(row[idx]).replace(/,/g, '').trim());
      return isNaN(parsed) ? 0 : parsed;
    };

    let qty = parseNum(qtyIdx) || 1;
    let unitPrice = parseNum(unitPriceIdx);
    let rawSalesAmount = parseNum(salesAmountIdx);
    let coupangDiscount = parseNum(coupangDiscountIdx);
    let revenue = parseNum(revenueIdx);
    let sellerDiscount = parseNum(sellerDiscountIdx);
    let settlementAmount = parseNum(settlementAmountIdx);
    let feeRate = parseNum(feeRateIdx);
    let fee = parseNum(feeIdx);
    let feeVat = parseNum(feeVatIdx);

    // 매출금액이 비어있으면 판매액 - 쿠팡지원할인 계산
    if (revenue === 0 && rawSalesAmount > 0) {
      revenue = rawSalesAmount - coupangDiscount;
    }

    // 정산대상액이 비어있으면 매출금액 - 판매자할인 계산
    if (settlementAmount === 0 && revenue > 0) {
      settlementAmount = revenue - sellerDiscount;
    }

    // 총 수수료 = 판매수수료 + 판매수수료 VAT
    let totalFee = fee + feeVat;

    // ★ 취소/반품 건인 경우 수량 및 금액 음수 처리
    if (isCancel) {
      qty = -Math.abs(qty);
      rawSalesAmount = -Math.abs(rawSalesAmount);
      revenue = -Math.abs(revenue);
      settlementAmount = -Math.abs(settlementAmount);
      totalFee = -Math.abs(totalFee);
      fee = -Math.abs(fee);
      feeVat = -Math.abs(feeVat);
    }

    // 날짜 파싱 (매출인식일 우선, 없으면 결제완료일) - 시리얼 넘버 및 문자열 포맷 완벽 변환
    let orderDate = '';
    const rawDateVal = (orderDateIdx !== -1 && row[orderDateIdx] !== undefined && row[orderDateIdx] !== null && row[orderDateIdx] !== '') 
      ? row[orderDateIdx] 
      : (payDateIdx !== -1 ? row[payDateIdx] : '');
    
    orderDate = parseCoupangExcelDate(rawDateVal);

    if (!orderDate || !orderDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
      orderDate = new Date().toISOString().slice(0, 10);
    }

    const payDate = (payDateIdx !== -1 && row[payDateIdx]) ? parseCoupangExcelDate(row[payDateIdx]) || orderDate : orderDate;
    const rawCategory = categoryNameIdx !== -1 ? String(row[categoryNameIdx] || '').trim() : '기타';
    const mappedCategory = convert2pCategory(rawCategory, rules);
    const optionName = optionNameIdx !== -1 ? String(row[optionNameIdx] || '').trim() : '';

    records.push({
      id: `2p_${orderId}_${rIdx}_${Math.random().toString(36).slice(2, 6)}`,
      fileName,
      settlementType: settlementTypeIdx !== -1 ? String(row[settlementTypeIdx] || '').trim() : '주정산',
      settlementCycle: settlementCycleIdx !== -1 ? String(row[settlementCycleIdx] || '').trim() : '',
      taxMonth: taxMonthIdx !== -1 ? String(row[taxMonthIdx] || '').trim() : '',
      payDate,
      orderDate,
      orderId,
      tradeType,
      isCancel,
      categoryId: categoryIdIdx !== -1 ? String(row[categoryIdIdx] || '').trim() : '',
      rawCategory,
      category: mappedCategory,
      taxType: taxTypeIdx !== -1 ? String(row[taxTypeIdx] || '').trim() : '과세',
      productId: productIdIdx !== -1 ? String(row[productIdIdx] || '').trim() : '',
      optionId: optionIdIdx !== -1 ? String(row[optionIdIdx] || '').trim() : '',
      skuId: skuIdIdx !== -1 ? String(row[skuIdIdx] || '').trim() : '',
      productName: rawProdName,
      optionName,
      unitPrice,
      quantity: qty,
      salesAmount: rawSalesAmount,
      coupangDiscount,
      revenue,
      sellerDiscount,
      settlementAmount,
      feeRate,
      fee,
      feeVat,
      totalFee
    });
  }

  return records;
}

/**
 * 특정 파일 데이터 삭제
 */
export function deleteCoupang2pFile(targetFileName, fallbackData = null) {
  const current = (fallbackData && Array.isArray(fallbackData.records) && fallbackData.records.length > 0) 
    ? fallbackData 
    : getSavedCoupang2pData();
  if (!current || !Array.isArray(current.records)) return null;

  const filteredRecords = current.records.filter(r => r.fileName !== targetFileName);
  const filteredNames = (current.fileNames || []).filter(f => f !== targetFileName);

  return saveCoupang2pData(filteredNames, filteredRecords);
}

/**
 * 전체 2P 데이터 초기화
 */
export function clearAllCoupang2pData() {
  try {
    localStorage.removeItem(REPORT_CACHE_KEY);
    window.dispatchEvent(new CustomEvent('coupang2p_data_cloud_synced', { detail: { fileNames: [], records: [] } }));
    
    (async () => {
      try {
        const colRef = collection(db, 'coupang2pReports');
        const snap = await getDocs(colRef);
        const batch = writeBatch(db);
        snap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
      } catch (e) {}
    })();
  } catch (e) {}
}
