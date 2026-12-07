/**
 * 오픈마켓 OneDrive 매일 새벽 4시 자동 동기화 스케줄러 & 스마트 캐치업 모듈
 */
import { getOneDriveConfig, syncOneDriveFolderData, getStoredDirectoryHandle } from './oneDriveSyncService';

let schedulerTimerId = null;
let isSyncing = false;

function getMillisecondsUntilNext4AM() {
  const now = new Date();
  const next4AM = new Date(now);
  next4AM.setHours(4, 0, 0, 0);

  if (now >= next4AM) {
    next4AM.setDate(next4AM.getDate() + 1);
  }

  return next4AM.getTime() - now.getTime();
}

function hasSyncedTodayAfter4AM() {
  const config = getOneDriveConfig();
  if (!config.lastSyncTime) return false;

  const lastSync = new Date(config.lastSyncTime);
  const now = new Date();

  const today4AM = new Date(now);
  today4AM.setHours(4, 0, 0, 0);

  if (now < today4AM) {
    const yesterday4AM = new Date(today4AM);
    yesterday4AM.setDate(yesterday4AM.getDate() - 1);
    return lastSync >= yesterday4AM;
  }

  return lastSync >= today4AM;
}

export async function checkAndPerformCatchupSync() {
  const config = getOneDriveConfig();
  if (!config.autoSyncEnabled) return;
  if (isSyncing) return;

  const handle = await getStoredDirectoryHandle();
  if (!handle) {
    return;
  }

  if (!hasSyncedTodayAfter4AM()) {
    console.log('[AutoSync] 오늘 새벽 4시 이후 동기화 이력이 없어 스마트 캐치업을 실행합니다.');
    isSyncing = true;
    try {
      await syncOneDriveFolderData(config.targetFolderName, (p) => {
        console.log(`[AutoSync Progress] ${p.message}`);
      });
      console.log('[AutoSync] 스마트 캐치업 동기화 완료');
    } catch (e) {
      console.warn('[AutoSync] 스마트 캐치업 오류:', e.message);
    } finally {
      isSyncing = false;
    }
  }
}

export function initDaily4AMSyncScheduler() {
  if (schedulerTimerId) {
    clearTimeout(schedulerTimerId);
  }

  const scheduleNext = () => {
    const msUntil4AM = getMillisecondsUntilNext4AM();
    const hours = (msUntil4AM / (1000 * 60 * 60)).toFixed(1);
    console.log(`[AutoSync Scheduler] 다음 새벽 4시 자동 동기화까지 ${hours}시간 남았습니다.`);

    schedulerTimerId = setTimeout(async () => {
      const config = getOneDriveConfig();
      if (config.autoSyncEnabled && !isSyncing) {
        console.log('[AutoSync Scheduler] 새벽 4시 정기 동기화 작업을 시작합니다.');
        isSyncing = true;
        try {
          await syncOneDriveFolderData(config.targetFolderName, (p) => {
            console.log(`[4AM Sync] ${p.message}`);
          });
        } catch (err) {
          console.error('[4AM Sync Error]', err);
        } finally {
          isSyncing = false;
        }
      }
      scheduleNext();
    }, msUntil4AM);
  };

  scheduleNext();

  setTimeout(() => {
    checkAndPerformCatchupSync();
  }, 2000);
}

export function stopDaily4AMSyncScheduler() {
  if (schedulerTimerId) {
    clearTimeout(schedulerTimerId);
    schedulerTimerId = null;
  }
}
