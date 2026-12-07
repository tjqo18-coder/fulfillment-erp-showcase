import { collection, addDoc, getDocs, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

// 로컬 스토리지 캐시 키
const AUDIT_CACHE_KEY = 'erp_cached_audit_logs';
const MAX_LOCAL_CACHE = 300;

/**
 * 브라우저 로컬스토리지에서 현재 사용자 정보 자동 추출
 */
function getCurrentUserInfo(passedUser) {
  if (passedUser && (passedUser.name || passedUser.id || passedUser.email)) {
    return {
      id: passedUser.id || passedUser.email || 'unknown',
      name: passedUser.name || '관리자',
      email: passedUser.email || '',
      dept: passedUser.dept || passedUser.department || '',
      role: passedUser.role || ''
    };
  }

  try {
    const raw = localStorage.getItem('user') || localStorage.getItem('currentUser') || localStorage.getItem('authUser');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        id: parsed.id || parsed.email || parsed.uid || 'unknown',
        name: parsed.name || parsed.displayName || '관리자',
        email: parsed.email || '',
        dept: parsed.dept || parsed.department || '',
        role: parsed.role || ''
      };
    }
  } catch (e) {
    // ignore
  }

  return {
    id: 'unknown',
    name: '사용자',
    email: '',
    dept: '',
    role: ''
  };
}

/**
 * 캐시된 감사 로그 불러오기
 */
export function getCachedAuditLogs() {
  try {
    const raw = localStorage.getItem(AUDIT_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

/**
 * 캐시에 감사 로그 저장 (최신순 300건 유지)
 */
function saveAuditLogsToCache(logs) {
  try {
    const trimmed = Array.isArray(logs) ? logs.slice(0, MAX_LOCAL_CACHE) : [];
    localStorage.setItem(AUDIT_CACHE_KEY, JSON.stringify(trimmed));
  } catch (e) {
    // quota exceeded 등 방지
  }
}

/**
 * 시스템 전역 감사 로그 기록 함수 (Local-First + Firestore 동기화)
 * @param {Object} params
 * @param {'CREATE' | 'UPDATE' | 'DELETE' | 'UPLOAD' | 'PERMISSION' | 'LOGIN' | 'EXPORT'} params.action - 작업 유형
 * @param {string} params.menu - 메뉴명 (예: '상품 마스터', '쿠팡 2P 주문', '계정 권한 관리')
 * @param {string} params.details - 상세 변경 내역 (예: 'Sample PSU 700W 단가 68,000원 -> 65,000원 수정')
 * @param {string} [params.targetId] - 대상 식별자 (SKU, 주문번호, 계정ID 등)
 * @param {Object} [params.user] - 실행 사용자 객체 (누락 시 자동 추출)
 * @param {Object} [params.extra] - 추가 메타데이터
 */
export async function logAudit({
  action = 'UPDATE',
  menu = '시스템',
  details = '',
  targetId = '',
  user = null,
  extra = null
}) {
  const userInfo = getCurrentUserInfo(user);
  const now = new Date();
  const timestamp = now.toISOString();

  const logEntry = {
    action,
    menu,
    details: String(details || ''),
    targetId: String(targetId || ''),
    userName: userInfo.name,
    userId: userInfo.id,
    userEmail: userInfo.email,
    userDept: userInfo.dept,
    userRole: userInfo.role,
    timestamp,
    clientApp: 'ERP_PRO_WEB',
    ...(extra ? { extra } : {})
  };

  // 1. Local-First: 브라우저 로컬 캐시에 즉시 추가하여 0.01초 내 반영
  try {
    const cached = getCachedAuditLogs();
    const updated = [logEntry, ...cached.filter(item => item.timestamp !== timestamp)];
    saveAuditLogsToCache(updated);
  } catch (err) {
    console.warn('[AuditLog] Local caching failed:', err);
  }

  // 2. Firestore Cloud DB에 영구 적재 (비동기 처리)
  try {
    const colRef = collection(db, 'audit_logs');
    await addDoc(colRef, {
      ...logEntry,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.error('[AuditLog] Firestore recording failed:', err);
  }

  return logEntry;
}

/**
 * Firestore로부터 최신 감사 로그 조회
 * Local-First 캐시를 우선 반환 후 Firestore에서 최신 데이터를 동기화합니다.
 */
export async function fetchAuditLogs(limitCount = 100) {
  // 1. 우선 로컬 캐시 반환
  const cached = getCachedAuditLogs();

  try {
    const colRef = collection(db, 'audit_logs');
    const q = query(colRef, orderBy('timestamp', 'desc'), limit(limitCount));
    const snapshot = await getDocs(q);

    const fetched = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      fetched.push({
        id: docSnap.id,
        ...data
      });
    });

    if (fetched.length > 0) {
      saveAuditLogsToCache(fetched);
      return fetched;
    }
  } catch (err) {
    console.warn('[AuditLog] Cloud fetch failed, using local cache:', err);
  }

  return cached;
}
