import { toLocalDateKey } from '../db';
import { isVocabDue } from './sm2';
import type { DailyActivity, Part5Item, Part7Item, UserProgress, VocabItem } from '../types';

export interface HeatmapCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  activity?: DailyActivity;
  isToday: boolean;
}

export interface SuffixStat {
  suffix: string;
  label: string;
  posHint: string;
  total: number;
  mastered: number;
  reviewed: number;
  rate: number;
}

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
}

const LEVEL_TITLES = [
  '沙發覺醒中',
  '字尾見習生',
  '單字拾荒者',
  '詞性狙擊手',
  '中式直譯大師',
  '多益破冰者',
  '400 分守門員',
  '450 分衝刺王',
  '500 分達陣者',
  '金色證書預備軍',
];

export function getActivityTotal(a?: DailyActivity): number {
  if (!a) return 0;
  return a.vocabCount + a.part5Count + a.part7Count + a.gameCount;
}

export function computeLevel(totalXp: number): LevelInfo {
  const step = 120;
  const level = Math.floor(totalXp / step) + 1;
  const currentXp = totalXp % step;
  const title = LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
  return {
    level,
    title,
    currentXp,
    nextLevelXp: step,
    progressPct: Math.min(100, Math.round((currentXp / step) * 100)),
  };
}

export function computeStreaks(activityMap: Map<string, DailyActivity>, now = Date.now()): {
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
} {
  const activeDates = new Set<string>();
  for (const [date, a] of activityMap.entries()) {
    if (getActivityTotal(a) > 0) activeDates.add(date);
  }

  // 計算目前連勝（今天有刷，或昨天有刷都算連勝延續中）
  let currentStreak = 0;
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  const todayKey = toLocalDateKey(today.getTime());
  const yesterday = new Date(today.getTime() - 86400000);
  const yesterdayKey = toLocalDateKey(yesterday.getTime());

  let cursorMs = activeDates.has(todayKey)
    ? today.getTime()
    : activeDates.has(yesterdayKey)
      ? yesterday.getTime()
      : -1;

  if (cursorMs > 0) {
    while (activeDates.has(toLocalDateKey(cursorMs))) {
      currentStreak += 1;
      cursorMs -= 86400000;
    }
  }

  // 計算歷史最長連勝
  const sortedDates = Array.from(activeDates).sort();
  let longestStreak = 0;
  let run = 0;
  let prevDayNum = -1;
  for (const d of sortedDates) {
    const [y, m, day] = d.split('-').map(Number);
    const dayNum = Math.floor(Date.UTC(y, m - 1, day) / 86400000);
    if (dayNum === prevDayNum + 1) {
      run += 1;
    } else {
      run = 1;
    }
    prevDayNum = dayNum;
    if (run > longestStreak) longestStreak = run;
  }

  return { currentStreak, longestStreak, activeDays: activeDates.size };
}

/**
 * 產生最近 N 週的熱力圖陣列（對齊週日～週六，適合 GitHub 風格 7 行直欄渲染）
 */
export function buildHeatmapGrid(
  activityMap: Map<string, DailyActivity>,
  weeks = 16,
  now = Date.now(),
): HeatmapCell[][] {
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  const todayKey = toLocalDateKey(today.getTime());

  // 結束日對齊到本週六（或包含今天）
  const endOffsetToSat = 6 - today.getDay();
  const gridEnd = new Date(today.getTime() + endOffsetToSat * 86400000);
  const totalDays = weeks * 7;
  const gridStart = new Date(gridEnd.getTime() - (totalDays - 1) * 86400000);

  const columns: HeatmapCell[][] = [];
  for (let w = 0; w < weeks; w += 1) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const cellTime = gridStart.getTime() + (w * 7 + d) * 86400000;
      const dateKey = toLocalDateKey(cellTime);
      const isFuture = cellTime > today.getTime();
      const act = isFuture ? undefined : activityMap.get(dateKey);
      const count = getActivityTotal(act);
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count >= 30) level = 4;
      else if (count >= 16) level = 3;
      else if (count >= 6) level = 2;
      else if (count >= 1) level = 1;

      col.push({
        date: dateKey,
        count: isFuture ? -1 : count,
        level,
        activity: act,
        isToday: dateKey === todayKey,
      });
    }
    columns.push(col);
  }
  return columns;
}

export function buildLastNDaysTrend(
  activityMap: Map<string, DailyActivity>,
  days = 14,
  now = Date.now(),
): { date: string; shortLabel: string; vocab: number; quiz: number; game: number; total: number }[] {
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  const list = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = toLocalDateKey(d.getTime());
    const a = activityMap.get(key);
    const vocab = a?.vocabCount ?? 0;
    const quiz = (a?.part5Count ?? 0) + (a?.part7Count ?? 0);
    const game = a?.gameCount ?? 0;
    list.push({
      date: key,
      shortLabel: `${d.getMonth() + 1}/${d.getDate()}`,
      vocab,
      quiz,
      game,
      total: vocab + quiz + game,
    });
  }
  return list;
}

export function computeSuffixBreakdown(
  vocab: VocabItem[],
  progressMap: Map<string, UserProgress>,
): SuffixStat[] {
  const groups: { suffix: string; label: string; posHint: string }[] = [
    { suffix: 'tion', label: '-tion / -sion', posHint: '名詞' },
    { suffix: 'ment', label: '-ment', posHint: '名詞' },
    { suffix: 'ful', label: '-ful', posHint: '形容詞' },
    { suffix: 'ive', label: '-ive', posHint: '形容詞' },
    { suffix: 'al', label: '-al', posHint: '形容詞' },
    { suffix: 'ly', label: '-ly', posHint: '副詞' },
  ];

  return groups.map((g) => {
    const items = vocab.filter((v) => {
      const s = (v.suffix || '').replace(/^-/, '').toLowerCase();
      if (g.suffix === 'tion') return s === 'tion' || s === 'sion' || v.word.endsWith('tion') || v.word.endsWith('sion');
      return s === g.suffix || v.word.toLowerCase().endsWith(g.suffix);
    });
    let mastered = 0;
    let reviewed = 0;
    for (const item of items) {
      const p = progressMap.get(item.id);
      if (p) {
        reviewed += 1;
        if (p.mastered) mastered += 1;
      }
    }
    return {
      ...g,
      total: items.length,
      mastered,
      reviewed,
      rate: items.length > 0 ? Math.round((mastered / items.length) * 100) : 0,
    };
  });
}

export function getWeakVocabList(
  vocab: VocabItem[],
  progressMap: Map<string, UserProgress>,
  limit = 12,
): { item: VocabItem; progress: UserProgress; score: number }[] {
  const candidates: { item: VocabItem; progress: UserProgress; score: number }[] = [];
  for (const item of vocab) {
    const p = progressMap.get(item.id);
    if (!p) continue;
    const forgot = p.forgotCount ?? (p.lastRating === 'forgot' ? 1 : 0);
    const fuzzyPenalty = p.lastRating === 'fuzzy' ? 2 : 0;
    const forgotPenalty = p.lastRating === 'forgot' ? 5 : 0;
    const score = forgot * 4 + forgotPenalty + fuzzyPenalty - (p.mastered ? 6 : 0);
    if (score > 0 || p.lastRating === 'forgot' || p.lastRating === 'fuzzy') {
      candidates.push({ item, progress: p, score });
    }
  }
  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function estimateToeicScore(
  vocab: VocabItem[],
  part5: Part5Item[],
  part7: Part7Item[],
  progressMap: Map<string, UserProgress>,
): { estimated: number; vocabPct: number; p5Acc: number | null; p7Acc: number | null; dueCount: number; masteredCount: number } {
  const now = Date.now();
  let dueCount = 0;
  let masteredCount = 0;
  for (const item of vocab) {
    const p = progressMap.get(item.id);
    if (isVocabDue(p, now)) dueCount += 1;
    if (p?.mastered) masteredCount += 1;
  }

  let p5Attempts = 0;
  let p5Correct = 0;
  let p7Attempts = 0;
  let p7Correct = 0;
  for (const r of progressMap.values()) {
    if (r.kind === 'part5') {
      p5Attempts += r.attempts ?? 0;
      p5Correct += r.correctCount ?? 0;
    } else if (r.kind === 'part7') {
      p7Attempts += r.attempts ?? 0;
      p7Correct += r.correctCount ?? 0;
    }
  }

  const vocabPct = vocab.length > 0 ? masteredCount / vocab.length : 0;
  const p5Acc = p5Attempts > 0 ? Math.round((p5Correct / p5Attempts) * 100) : null;
  const p7Acc = p7Attempts > 0 ? Math.round((p7Correct / p7Attempts) * 100) : null;

  // 趣味性預估指標：基礎 350 + 單字貢獻最高 100 + Part 5/7 實戰最高 80
  const p5Bonus = p5Acc !== null ? Math.round((p5Acc / 100) * Math.min(1, p5Attempts / Math.max(10, part5.length * 0.25)) * 45) : 0;
  const totalP7Q = part7.reduce((sum, p) => sum + p.questions.length, 0);
  const p7Bonus = p7Acc !== null ? Math.round((p7Acc / 100) * Math.min(1, p7Attempts / Math.max(6, totalP7Q * 0.4)) * 35) : 0;
  const estimated = Math.min(550, Math.round(350 + vocabPct * 110 + p5Bonus + p7Bonus));

  return { estimated, vocabPct: Math.round(vocabPct * 100), p5Acc, p7Acc, dueCount, masteredCount };
}
