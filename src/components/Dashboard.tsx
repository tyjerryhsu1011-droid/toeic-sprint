import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  FileSearch,
  Flame,
  Gamepad2,
  RefreshCw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { toLocalDateKey } from '../db';
import {
  computeLevel,
  computeStreaks,
  estimateToeicScore,
  getActivityTotal,
} from '../lib/analytics';
import { ActivityHeatmap } from './ActivityHeatmap';
import type {
  AppTab,
  DailyActivity,
  Part5Item,
  Part7Item,
  PracticeMode,
  UserProgress,
  VocabItem,
} from '../types';

interface DashboardProps {
  vocab: VocabItem[];
  part5: Part5Item[];
  part7: Part7Item[];
  progressMap: Map<string, UserProgress>;
  activityMap: Map<string, DailyActivity>;
  onNavigate: (tab: AppTab, practiceMode?: PracticeMode) => void;
}

const GOAL_PRESETS = [10, 15, 30];
const GOAL_STORAGE_KEY = 'toeic_daily_goal';

function loadDailyGoal(): number {
  try {
    const raw = Number(localStorage.getItem(GOAL_STORAGE_KEY));
    return GOAL_PRESETS.includes(raw) ? raw : 15;
  } catch {
    return 15;
  }
}

export function Dashboard({
  vocab,
  part5,
  part7,
  progressMap,
  activityMap,
  onNavigate,
}: DashboardProps) {
  const [dailyGoal, setDailyGoal] = useState<number>(loadDailyGoal);

  const cycleGoal = () => {
    const next = GOAL_PRESETS[(GOAL_PRESETS.indexOf(dailyGoal) + 1) % GOAL_PRESETS.length];
    setDailyGoal(next);
    try {
      localStorage.setItem(GOAL_STORAGE_KEY, String(next));
    } catch {
      // 忽略
    }
  };

  const todayKey = toLocalDateKey();
  const todayAct = activityMap.get(todayKey);
  const todayCount = getActivityTotal(todayAct);
  const goalPct = Math.min(100, Math.round((todayCount / dailyGoal) * 100));
  const goalDone = todayCount >= dailyGoal;

  let totalXp = 0;
  for (const a of activityMap.values()) totalXp += a.xp;
  const levelInfo = computeLevel(totalXp);
  const { currentStreak } = computeStreaks(activityMap);
  const summary = estimateToeicScore(vocab, part5, part7, progressMap);

  const totalP7Questions = part7.reduce((sum, item) => sum + item.questions.length, 0);
  let p7Solved = 0;
  for (const r of progressMap.values()) {
    if (r.kind === 'part7' && (r.attempts ?? 0) > 0) p7Solved += 1;
  }

  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - goalPct / 100);

  return (
    <div className="space-y-4 animate-pop-in">
      {/* Hero 懶人戰情卡 */}
      <section className="neo-card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="neo-pill px-2.5 py-0.5 text-[11px]"
                style={{ background: 'var(--accent-lavender)', color: 'var(--accent-lavender-ink)' }}
              >
                <Trophy className="h-3 w-3" aria-hidden="true" />
                Lv.{levelInfo.level} {levelInfo.title}
              </span>
              <span
                className="neo-pill px-2.5 py-0.5 text-[11px]"
                style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                連勝 {currentStreak} 天
              </span>
            </div>

            <h1 className="mt-2.5 text-xl font-black tracking-tight sm:text-2xl" style={{ color: 'var(--ink)' }}>
              {goalDone ? '✦ 今日懶人目標達陣！' : '今天先刷 3 分鐘就好'}
            </h1>
            <p className="mt-1 text-xs font-bold leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {goalDone
                ? `已完成 ${todayCount} 次學習動作，想加碼就玩一局小遊戲吧！`
                : `再完成 ${dailyGoal - todayCount} 個動作就點亮今日熱力圖打卡。`}
            </p>

            {/* 等級 XP 進度條 */}
            <div className="mt-3 max-w-[235px]">
              <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                <span>總經驗 {totalXp} XP</span>
                <span className="font-mono">
                  {levelInfo.currentXp}/{levelInfo.nextLevelXp}
                </span>
              </div>
              <div className="neo-progress-track mt-1 h-2.5">
                <div
                  className="neo-progress-fill h-full"
                  style={{ width: `${Math.max(5, levelInfo.progressPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* 今日目標圓環（點擊切換 10 / 15 / 30） */}
          <button
            type="button"
            onClick={cycleGoal}
            title="點擊切換每日懶人目標（10 / 15 / 30）"
            className="group relative flex shrink-0 flex-col items-center"
          >
            <div className="relative flex h-[86px] w-[86px] items-center justify-center">
              <svg width="86" height="86" className="-rotate-90">
                <circle
                  cx="43"
                  cy="43"
                  r={ringRadius}
                  fill="var(--bg-card-soft)"
                  stroke="var(--border-color)"
                  strokeWidth="2"
                />
                <circle
                  cx="43"
                  cy="43"
                  r={ringRadius - 6}
                  fill="none"
                  stroke="var(--bg-app)"
                  strokeWidth="7"
                />
                <circle
                  cx="43"
                  cy="43"
                  r={ringRadius - 6}
                  fill="none"
                  stroke={goalDone ? 'var(--accent-mint)' : 'var(--accent-purple)'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * (ringRadius - 6)}
                  strokeDashoffset={
                    2 * Math.PI * (ringRadius - 6) * (1 - goalPct / 100)
                  }
                  className="transition-all duration-500"
                />
                {/* 保持外部平滑圓弧計算相容 */}
                <circle cx="43" cy="43" r="0" strokeDashoffset={ringOffset} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-black leading-none" style={{ color: 'var(--ink)' }}>
                  {todayCount}
                </span>
                <span className="mt-0.5 text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                  /{dailyGoal} 今日
                </span>
              </div>
            </div>
            <span className="mt-1 text-[10px] font-bold underline decoration-dotted" style={{ color: 'var(--ink-muted)' }}>
              點此換目標
            </span>
          </button>
        </div>

        {/* 一鍵開刷主行動按鈕 */}
        <div className="mt-4 grid grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('vocab')}
            className="neo-btn neo-btn-grad col-span-3 flex min-h-[48px] items-center justify-center gap-1.5 px-3 py-2.5 text-sm whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>刷單字（剩 {summary.dueCount}）</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('games')}
            className="neo-btn neo-btn-pink col-span-2 flex min-h-[48px] items-center justify-center gap-1.5 px-3 py-2.5 text-sm whitespace-nowrap"
          >
            <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>玩小遊戲</span>
          </button>
        </div>

        {/* 三格核心指標 */}
        <div className="neo-divider mt-4 grid grid-cols-3 gap-2 pt-3.5">
          <div className="neo-card-soft px-2.5 py-2 text-center">
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>單字掌握</p>
            <p className="mt-0.5 font-mono text-base font-black" style={{ color: 'var(--ink)' }}>
              {summary.masteredCount}
              <span className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>/{vocab.length}</span>
            </p>
          </div>
          <div className="neo-card-soft px-2.5 py-2 text-center">
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>Part 5 準度</p>
            <p className="mt-0.5 font-mono text-base font-black" style={{ color: 'var(--ink)' }}>
              {summary.p5Acc !== null ? `${summary.p5Acc}%` : '—'}
            </p>
          </div>
          <div className="neo-card-soft px-2.5 py-2 text-center">
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>戰力預估</p>
            <p className="mt-0.5 font-mono text-base font-black" style={{ color: 'var(--ink)' }}>
              {summary.estimated}
              <span className="ml-0.5 text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>分</span>
            </p>
          </div>
        </div>
      </section>

      {/* 迷你活躍熱力圖 */}
      <section className="neo-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                background: 'var(--ok-bg)',
                color: '#3A2033',
                border: '2px solid var(--border-color)',
                boxShadow: 'var(--shadow-neo-xs)',
              }}
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-black" style={{ color: 'var(--ink)' }}>近期活躍熱力圖</h2>
              <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>近 12 週打卡紀錄</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="neo-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs"
          >
            完整報表
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <ActivityHeatmap activityMap={activityMap} weeks={12} compact />
      </section>

      {/* 2x2 特訓卡片 */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-black tracking-wide" style={{ color: 'var(--ink-muted)' }}>
          ✦ 特訓與遊樂場
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('vocab')}
            className="neo-btn flex flex-col justify-between rounded-[20px] p-3.5 text-left"
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  background: 'var(--accent-aqua)',
                  color: '#3A2033',
                  border: '2px solid var(--border-color)',
                }}
              >
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <span
                className="neo-pill px-2 py-0.5 text-[10px]"
                style={{ background: 'var(--accent-lavender)', color: 'var(--accent-lavender-ink)' }}
              >
                中式逐字
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-sm font-black" style={{ color: 'var(--ink)' }}>高頻單字刷詞機</h3>
              <p className="mt-0.5 text-[11px] font-bold leading-snug" style={{ color: 'var(--ink-muted)' }}>
                例句逐字中譯 + 字尾高亮
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('games')}
            className="neo-btn flex flex-col justify-between rounded-[20px] p-3.5 text-left"
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  background: 'var(--accent-pink)',
                  color: '#3A2033',
                  border: '2px solid var(--border-color)',
                }}
              >
                <Gamepad2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span
                className="neo-pill px-2 py-0.5 text-[10px]"
                style={{ background: 'var(--accent-pink)', color: '#3A2033' }}
              >
                3 款遊戲
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-sm font-black" style={{ color: 'var(--ink)' }}>懶人複習遊樂場</h3>
              <p className="mt-0.5 text-[11px] font-bold leading-snug" style={{ color: 'var(--ink-muted)' }}>
                連連看・60 秒・字尾射手
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('practice', 'part5')}
            className="neo-btn flex flex-col justify-between rounded-[20px] p-3.5 text-left"
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  background: 'var(--accent-purple)',
                  color: '#3A2033',
                  border: '2px solid var(--border-color)',
                }}
              >
                <Zap className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="neo-pill px-2 py-0.5 text-[10px]">{part5.length} 題</span>
            </div>
            <div className="mt-3">
              <h3 className="text-sm font-black" style={{ color: 'var(--ink)' }}>Part 5 詞性秒殺</h3>
              <p className="mt-0.5 text-[11px] font-bold leading-snug" style={{ color: 'var(--ink-muted)' }}>
                遮罩前後 2 字 + 秒殺口訣
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('practice', 'part7')}
            className="neo-btn flex flex-col justify-between rounded-[20px] p-3.5 text-left"
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  background: 'var(--warn-bg)',
                  color: '#3A2033',
                  border: '2px solid var(--border-color)',
                }}
              >
                <FileSearch className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="neo-pill px-2 py-0.5 text-[10px]">
                {p7Solved}/{totalP7Questions}
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-sm font-black" style={{ color: 'var(--ink)' }}>Part 7 短文掃描</h3>
              <p className="mt-0.5 text-[11px] font-bold leading-snug" style={{ color: 'var(--ink-muted)' }}>
                商務短文 + 關鍵證據反黃
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* P2P 跨裝置同步橫幅 */}
      <button
        type="button"
        onClick={() => onNavigate('sync')}
        className="neo-btn flex w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-left"
        style={{ background: 'var(--ok-soft)' }}
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: 'var(--ok-bg)',
              color: '#3A2033',
              border: '2px solid var(--border-color)',
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-black" style={{ color: 'var(--ink)' }}>
              P2P 跨裝置同步 & JSON 備份
            </p>
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
              連同熱力圖與遊戲紀錄一起秒同步
            </p>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--ink)' }} aria-hidden="true" />
      </button>
    </div>
  );
}
