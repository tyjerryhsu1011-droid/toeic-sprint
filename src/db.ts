import Dexie, { type Table } from 'dexie';
import type { BackupPayload, MergeSummary, UserProgress } from './types';

class ToeicSprintDB extends Dexie {
  userProgress!: Table<UserProgress, string>;

  constructor() {
    super('ToeicSprintDB');
    this.version(1).stores({
      userProgress: 'itemId, kind, nextReviewAt, updatedAt',
    });
  }
}

export const db = new ToeicSprintDB();

export async function getAllProgress(): Promise<UserProgress[]> {
  return db.userProgress.toArray();
}

export async function upsertProgress(record: UserProgress): Promise<void> {
  await db.userProgress.put(record);
}

/**
 * 雙向同步合併演算法（Last-Write-Wins）：
 * 以 itemId 為主鍵比對 updatedAt 時間戳，保留較新的紀錄並原子寫回 IndexedDB。
 */
export async function mergeProgressRecords(incoming: UserProgress[]): Promise<MergeSummary> {
  let addedFromRemote = 0;
  let updatedFromRemote = 0;
  let keptLocal = 0;

  await db.transaction('rw', db.userProgress, async () => {
    const existingList = await db.userProgress.toArray();
    const existingMap = new Map(existingList.map((item) => [item.itemId, item]));
    const toWrite: UserProgress[] = [];

    for (const remote of incoming) {
      if (!remote || typeof remote.itemId !== 'string' || typeof remote.updatedAt !== 'number') {
        continue;
      }
      const local = existingMap.get(remote.itemId);
      if (!local) {
        toWrite.push(remote);
        existingMap.set(remote.itemId, remote);
        addedFromRemote += 1;
      } else if (remote.updatedAt > local.updatedAt) {
        toWrite.push(remote);
        existingMap.set(remote.itemId, remote);
        updatedFromRemote += 1;
      } else {
        keptLocal += 1;
      }
    }

    if (toWrite.length > 0) {
      await db.userProgress.bulkPut(toWrite);
    }
  });

  const totalAfterMerge = await db.userProgress.count();
  return {
    totalReceived: incoming.length,
    addedFromRemote,
    updatedFromRemote,
    keptLocal,
    totalAfterMerge,
  };
}

export async function createBackupPayload(): Promise<BackupPayload> {
  const userProgress = await getAllProgress();
  return {
    version: 1,
    exportedAt: Date.now(),
    userProgress,
  };
}

export async function parseAndImportBackup(jsonText: string): Promise<MergeSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('JSON 格式錯誤，請確認匯入的是正確的備份檔。');
  }

  let records: UserProgress[] | null = null;
  if (Array.isArray(parsed)) {
    records = parsed as UserProgress[];
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'userProgress' in parsed &&
    Array.isArray((parsed as { userProgress: unknown }).userProgress)
  ) {
    records = (parsed as { userProgress: UserProgress[] }).userProgress;
  }

  if (!records) {
    throw new Error('備份檔缺少 userProgress 資料欄位。');
  }

  const validRecords = records.filter(
    (r) =>
      r &&
      typeof r.itemId === 'string' &&
      (r.kind === 'vocab' || r.kind === 'part5' || r.kind === 'part7') &&
      typeof r.updatedAt === 'number',
  );

  return mergeProgressRecords(validRecords);
}
