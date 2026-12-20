import Dexie, { type Table } from 'dexie';
import type {
  BackupPayload,
  DailyActivity,
  GameBestScore,
  MergeSummary,
  MiniGameId,
  UserProgress,
} from './types';

class ToeicSprintDB extends Dexie {
  userProgress!: Table<UserProgress, string>;
  dailyActivity!: Table<DailyActivity, string>;
  gameScores!: Table<GameBestScore, MiniGameId>;

  constructor() {
    super('ToeicSprintDB');
    this.version(1).stores({
      userProgress: 'itemId, kind, nextReviewAt, updatedAt',
    });
    this.version(2).stores({
      userProgress: 'itemId, kind, nextReviewAt, updatedAt',
      dailyActivity: 'date, updatedAt',
      gameScores: 'gameId, updatedAt',
    });
  }
}

export const db = new ToeicSprintDB();

export function toLocalDateKey(timestamp = Date.now()): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function getAllProgress(): Promise<UserProgress[]> {
  return db.userProgress.toArray();
}

export async function upsertProgress(record: UserProgress): Promise<void> {
  await db.userProgress.put(record);
}

export async function getAllDailyActivity(): Promise<DailyActivity[]> {
  return db.dailyActivity.toArray();
}

export async function getAllGameScores(): Promise<GameBestScore[]> {
  return db.gameScores.toArray();
}

export interface ActivityDelta {
  vocabCount?: number;
  part5Count?: number;
  part7Count?: number;
  gameCount?: number;
  correctCount?: number;
  totalAnswered?: number;
  xp?: number;
}

export async function recordDailyActivity(delta: ActivityDelta, now = Date.now()): Promise<DailyActivity> {
  const date = toLocalDateKey(now);
  let saved!: DailyActivity;

  await db.transaction('rw', db.dailyActivity, async () => {
    const existing = await db.dailyActivity.get(date);
    saved = {
      date,
      vocabCount: (existing?.vocabCount ?? 0) + (delta.vocabCount ?? 0),
      part5Count: (existing?.part5Count ?? 0) + (delta.part5Count ?? 0),
      part7Count: (existing?.part7Count ?? 0) + (delta.part7Count ?? 0),
      gameCount: (existing?.gameCount ?? 0) + (delta.gameCount ?? 0),
      correctCount: (existing?.correctCount ?? 0) + (delta.correctCount ?? 0),
      totalAnswered: (existing?.totalAnswered ?? 0) + (delta.totalAnswered ?? 0),
      xp: (existing?.xp ?? 0) + (delta.xp ?? 0),
      updatedAt: now,
    };
    await db.dailyActivity.put(saved);
  });

  return saved;
}

export async function saveGameResult(
  gameId: MiniGameId,
  score: number,
  combo: number,
  now = Date.now(),
): Promise<GameBestScore> {
  let saved!: GameBestScore;
  await db.transaction('rw', db.gameScores, async () => {
    const prev = await db.gameScores.get(gameId);
    saved = {
      gameId,
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      bestCombo: Math.max(prev?.bestCombo ?? 0, combo),
      plays: (prev?.plays ?? 0) + 1,
      updatedAt: now,
    };
    await db.gameScores.put(saved);
  });
  return saved;
}

/**
 * 舊版升級相容：若 dailyActivity 為空但已有 userProgress，從 updatedAt 回填歷史活躍點
 */
export async function backfillActivityIfEmpty(): Promise<void> {
  const existingCount = await db.dailyActivity.count();
  if (existingCount > 0) return;

  const progress = await db.userProgress.toArray();
  if (progress.length === 0) return;

  const byDate = new Map<string, DailyActivity>();
  for (const r of progress) {
    if (!r.updatedAt) continue;
    const date = toLocalDateKey(r.updatedAt);
    const cur = byDate.get(date) ?? {
      date,
      vocabCount: 0,
      part5Count: 0,
      part7Count: 0,
      gameCount: 0,
      correctCount: 0,
      totalAnswered: 0,
      xp: 0,
      updatedAt: r.updatedAt,
    };
    if (r.kind === 'vocab') {
      cur.vocabCount += 1;
      cur.totalAnswered += 1;
      if (r.lastRating === 'instant') cur.correctCount += 1;
      cur.xp += r.lastRating === 'instant' ? 8 : 5;
    } else if (r.kind === 'part5') {
      cur.part5Count += 1;
      cur.totalAnswered += 1;
      if (r.lastCorrect) cur.correctCount += 1;
      cur.xp += r.lastCorrect ? 10 : 4;
    } else if (r.kind === 'part7') {
      cur.part7Count += 1;
      cur.totalAnswered += 1;
      if (r.lastCorrect) cur.correctCount += 1;
      cur.xp += r.lastCorrect ? 12 : 5;
    }
    cur.updatedAt = Math.max(cur.updatedAt, r.updatedAt);
    byDate.set(date, cur);
  }

  if (byDate.size > 0) {
    await db.dailyActivity.bulkPut(Array.from(byDate.values()));
  }
}

/**
 * 雙向同步合併演算法（Last-Write-Wins + 活躍紀錄取較大值避免遺失）
 */
export async function mergeSyncData(
  incomingProgress: UserProgress[],
  incomingActivity: DailyActivity[] = [],
  incomingScores: GameBestScore[] = [],
): Promise<MergeSummary> {
  let addedFromRemote = 0;
  let updatedFromRemote = 0;
  let keptLocal = 0;
  let mergedActivityDays = 0;

  await db.transaction('rw', db.userProgress, db.dailyActivity, db.gameScores, async () => {
    const existingList = await db.userProgress.toArray();
    const existingMap = new Map(existingList.map((item) => [item.itemId, item]));
    const toWrite: UserProgress[] = [];

    for (const remote of incomingProgress) {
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

    if (incomingActivity.length > 0) {
      const existingAct = await db.dailyActivity.toArray();
      const actMap = new Map(existingAct.map((a) => [a.date, a]));
      const actWrite: DailyActivity[] = [];

      for (const remote of incomingActivity) {
        if (!remote || typeof remote.date !== 'string') continue;
        const local = actMap.get(remote.date);
        if (!local) {
          actWrite.push(remote);
          actMap.set(remote.date, remote);
          mergedActivityDays += 1;
        } else {
          // 同日紀錄取各指標較大值，防止雙裝置同天學習互相覆蓋
          const merged: DailyActivity = {
            date: remote.date,
            vocabCount: Math.max(local.vocabCount, remote.vocabCount || 0),
            part5Count: Math.max(local.part5Count, remote.part5Count || 0),
            part7Count: Math.max(local.part7Count, remote.part7Count || 0),
            gameCount: Math.max(local.gameCount, remote.gameCount || 0),
            correctCount: Math.max(local.correctCount, remote.correctCount || 0),
            totalAnswered: Math.max(local.totalAnswered, remote.totalAnswered || 0),
            xp: Math.max(local.xp, remote.xp || 0),
            updatedAt: Math.max(local.updatedAt, remote.updatedAt || 0),
          };
          actWrite.push(merged);
          actMap.set(remote.date, merged);
          mergedActivityDays += 1;
        }
      }
      if (actWrite.length > 0) {
        await db.dailyActivity.bulkPut(actWrite);
      }
    }

    if (incomingScores.length > 0) {
      const existingScores = await db.gameScores.toArray();
      const scoreMap = new Map(existingScores.map((s) => [s.gameId, s]));
      const scoreWrite: GameBestScore[] = [];
      for (const remote of incomingScores) {
        if (!remote || !remote.gameId) continue;
        const local = scoreMap.get(remote.gameId);
        if (!local) {
          scoreWrite.push(remote);
        } else {
          scoreWrite.push({
            gameId: remote.gameId,
            bestScore: Math.max(local.bestScore, remote.bestScore || 0),
            bestCombo: Math.max(local.bestCombo, remote.bestCombo || 0),
            plays: Math.max(local.plays, remote.plays || 0),
            updatedAt: Math.max(local.updatedAt, remote.updatedAt || 0),
          });
        }
      }
      if (scoreWrite.length > 0) {
        await db.gameScores.bulkPut(scoreWrite);
      }
    }
  });

  const totalAfterMerge = await db.userProgress.count();
  return {
    totalReceived: incomingProgress.length,
    addedFromRemote,
    updatedFromRemote,
    keptLocal,
    totalAfterMerge,
    mergedActivityDays,
  };
}

export async function mergeProgressRecords(incoming: UserProgress[]): Promise<MergeSummary> {
  return mergeSyncData(incoming);
}

export async function createBackupPayload(): Promise<BackupPayload> {
  const [userProgress, dailyActivity, gameScores] = await Promise.all([
    getAllProgress(),
    getAllDailyActivity(),
    getAllGameScores(),
  ]);
  return {
    version: 2,
    exportedAt: Date.now(),
    userProgress,
    dailyActivity,
    gameScores,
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
  let activity: DailyActivity[] = [];
  let scores: GameBestScore[] = [];

  if (Array.isArray(parsed)) {
    records = parsed as UserProgress[];
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'userProgress' in parsed &&
    Array.isArray((parsed as { userProgress: unknown }).userProgress)
  ) {
    const obj = parsed as BackupPayload;
    records = obj.userProgress;
    if (Array.isArray(obj.dailyActivity)) activity = obj.dailyActivity;
    if (Array.isArray(obj.gameScores)) scores = obj.gameScores;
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

  return mergeSyncData(validRecords, activity, scores);
}
