/**
 * 스마트 OneDrive 폴더 연동 서비스 (File System Access API 기반)
 * 복잡한 MS 계정 승인/에러 없이, PC의 OneDrive 동기화 폴더를 안전하게 브라우저에 연결하여
 * 매일 새벽 4시 자동 동기화 및 원클릭 즉시 임포트를 완벽하게 수행합니다.
 */
import {
  parseOpenMarketExcel,
  isEligibleOpenMarketFile,
  categorizeProduct,
  getCustomCategoryRules,
  mergeAndDeduplicateOpenMarketData,
  saveOpenMarketData,
  getSavedOpenMarketData
} from './openMarketParser';

const ONEDRIVE_CONFIG_KEY = 'erp_onedrive_sync_config_v1';
const DB_NAME = 'ErpOneDriveFolderDB';
const STORE_NAME = 'FolderHandles';
const HANDLE_KEY = 'onedrive_target_folder_handle';

function openHandleDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function storeDirectoryHandle(handle) {
  try {
    const db = await openHandleDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('Failed to store directory handle in IndexedDB:', e);
  }
}

export async function getStoredDirectoryHandle() {
  try {
    const db = await openHandleDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

export async function clearStoredDirectoryHandle() {
  try {
    const db = await openHandleDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
  } catch (e) {}
}

export function getOneDriveConfig() {
  try {
    const saved = localStorage.getItem(ONEDRIVE_CONFIG_KEY);
    if (saved) {
      return {
        targetFolderName: '2026년',
        hasFolderConnected: false,
        autoSyncEnabled: true,
        lastSyncTime: null,
        lastSyncFileCount: 0,
        lastSyncRecordCount: 0,
        ...JSON.parse(saved)
      };
    }
  } catch (e) {}

  return {
    targetFolderName: '2026년',
    hasFolderConnected: false,
    autoSyncEnabled: true,
    lastSyncTime: null,
    lastSyncFileCount: 0,
    lastSyncRecordCount: 0
  };
}

export function saveOneDriveConfig(config) {
  try {
    const current = getOneDriveConfig();
    const updated = { ...current, ...config };
    localStorage.setItem(ONEDRIVE_CONFIG_KEY, JSON.stringify(updated));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('onedrive_config_updated', { detail: updated }));
    }
    return updated;
  } catch (e) {
    console.error('Failed to save OneDrive config:', e);
    return config;
  }
}

async function collectEligibleFilesFromHandle(dirHandle, targetSubFolderName = '') {
  let activeDir = dirHandle;

  // 만약 사용자가 상위 폴더를 선택했고, 그 안에 targetSubFolderName(예: '2026년')이 있다면 하위로 진입
  if (targetSubFolderName && dirHandle.name.toLowerCase() !== targetSubFolderName.toLowerCase()) {
    try {
      const subDir = await dirHandle.getDirectoryHandle(targetSubFolderName, { create: false });
      if (subDir) {
        activeDir = subDir;
      }
    } catch (e) {}
  }

  const eligibleFiles = [];

  // ★ 하위 날짜별 폴더(예: 260102 등)까지 깊숙이 파고드는 재귀 탐색 (Deep Recursive Scan)
  async function scanDirectory(directoryHandle, currentDepth = 0) {
    if (currentDepth > 10) return; // 무한 루프 방지

    for await (const entry of directoryHandle.values()) {
      if (entry.kind === 'file') {
        const name = entry.name.toLowerCase();
        // 임시 락 파일(~$) 제외 및 발주 엑셀 검사
        if (!entry.name.startsWith('~$') && (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv'))) {
          if (isEligibleOpenMarketFile(entry.name)) {
            eligibleFiles.push(entry);
          }
        }
      } else if (entry.kind === 'directory') {
        // 하위 날짜 폴더(260102 등)로 재귀 진입!
        try {
          await scanDirectory(entry, currentDepth + 1);
        } catch (err) {
          console.warn(`Failed to scan subfolder ${entry.name}:`, err);
        }
      }
    }
  }

  await scanDirectory(activeDir);
  return { activeDir, eligibleFiles };
}

export async function connectOneDriveFolder() {
  if (!('showDirectoryPicker' in window)) {
    throw new Error('현재 브라우저가 폴더 연결 기능을 지원하지 않습니다. Chrome 또는 Edge 브라우저를 권장합니다.');
  }

  const dirHandle = await window.showDirectoryPicker({
    id: 'onedrive_picker',
    mode: 'read',
    startIn: 'desktop'
  });

  await storeDirectoryHandle(dirHandle);

  const updatedConfig = saveOneDriveConfig({
    targetFolderName: dirHandle.name,
    hasFolderConnected: true
  });

  return { dirHandle, config: updatedConfig };
}

export async function syncOneDriveFolderData(targetFolderName = null, onProgress = null) {
  const config = getOneDriveConfig();
  const folderName = targetFolderName || config.targetFolderName || '2026년';

  let dirHandle = await getStoredDirectoryHandle();

  if (!dirHandle) {
    if (onProgress) onProgress({ status: 'selecting', message: `OneDrive '${folderName}' 폴더를 선택해주세요...` });
    const connection = await connectOneDriveFolder();
    dirHandle = connection.dirHandle;
  }

  if (dirHandle.queryPermission) {
    const perm = await dirHandle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      if (dirHandle.requestPermission) {
        const reqPerm = await dirHandle.requestPermission({ mode: 'read' });
        if (reqPerm !== 'granted') {
          const connection = await connectOneDriveFolder();
          dirHandle = connection.dirHandle;
        }
      }
    }
  }

  if (onProgress) onProgress({ status: 'scanning', message: `'${dirHandle.name}' 폴더 스캔 중...` });
  const { activeDir, eligibleFiles } = await collectEligibleFilesFromHandle(dirHandle, folderName);

  if (eligibleFiles.length === 0) {
    throw new Error(`'${activeDir.name}' 폴더 내에 오픈마켓 발주 엑셀 파일(날짜 및 오전/오후 포함)이 없습니다.`);
  }

  if (onProgress) onProgress({
    status: 'downloading',
    message: `총 ${eligibleFiles.length}개 파일 파싱 시작...`,
    total: eligibleFiles.length,
    current: 0
  });

  const categoryRules = getCustomCategoryRules();
  let allParsedRecords = [];
  const processedFileNames = [];

  for (let i = 0; i < eligibleFiles.length; i++) {
    const entry = eligibleFiles[i];
    if (onProgress) onProgress({
      status: 'parsing',
      message: `[${i + 1}/${eligibleFiles.length}] ${entry.name} 파싱 중...`,
      total: eligibleFiles.length,
      current: i + 1,
      fileName: entry.name
    });

    try {
      const file = await entry.getFile();
      const buffer = await file.arrayBuffer();
      const records = parseOpenMarketExcel(buffer, entry.name);

      const refreshedRecords = records.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, categoryRules)
      }));

      allParsedRecords.push(...refreshedRecords);
      processedFileNames.push(entry.name);
    } catch (err) {
      console.error(`Error processing local file ${entry.name}:`, err);
    }
  }

  if (allParsedRecords.length === 0) {
    throw new Error('선택된 파일들에서 유효한 주문 레코드를 추출하지 못했습니다.');
  }

  const currentSaved = getSavedOpenMarketData();
  const existingRecords = currentSaved?.records || [];
  const existingNames = currentSaved?.fileNames || [];

  const { mergedNames, mergedRecords } = mergeAndDeduplicateOpenMarketData(
    existingRecords,
    existingNames,
    allParsedRecords,
    processedFileNames
  );

  saveOpenMarketData(mergedNames, mergedRecords);

  const syncTime = new Date().toISOString();
  saveOneDriveConfig({
    targetFolderName: activeDir.name,
    hasFolderConnected: true,
    lastSyncTime: syncTime,
    lastSyncFileCount: eligibleFiles.length,
    lastSyncRecordCount: mergedRecords.length
  });

  if (onProgress) onProgress({
    status: 'completed',
    message: `동기화 완료! ${eligibleFiles.length}개 파일, 총 ${mergedRecords.length}건 반영됨`,
    total: eligibleFiles.length,
    recordCount: mergedRecords.length
  });

  return {
    success: true,
    fileCount: eligibleFiles.length,
    recordCount: mergedRecords.length,
    syncTime,
    folderName: activeDir.name
  };
}
