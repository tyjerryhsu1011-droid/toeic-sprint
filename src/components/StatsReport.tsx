import { useMemo } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  Flame,
  Gamepad2,
  Sparkles,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {
  buildLastNDaysTrend,
  computeLevel,
  computeStreaks,
  computeSuffixBreakdown,
  estimateToeicScore,
  getActivityTotal,
  getWeakVocabList,
} from '../lib/analytics';
import { isSpeechSupported, speakEnglish } from '../lib/speech';
import { ActivityHeatmap } from './ActivityHeatmap';
import type {
  DailyActivity,
  GameBestScore,
  MiniGameId,
  Part5Item,
  Part7Item,
  UserProgress,
  VocabItem,
} from '../types';

interface StatsReportProps {
  vocab: VocabItem[];
  part5: Part5Item[];
  part7: Part7Item[];
  progressMap: Map<string, UserProgress>;
  activityMap: Map<string, DailyActivity>;
  gameScores: Map<MiniGameId, GameBestScore>;
  onPracticeWeakWords: () => void;
  onGoGames: () => void;
}

const GAME_NAMES: Record<MiniGameId, string> = {
  match: '詞義連連看',
  speed: '60 秒極速連擊',
  suffix: '字尾神射手',
};

export function StatsReport({
  vocab,
  part5,
  part7,
  progressMap,
  activityMap,
  gameScores,
  onPracticeWeakWords,
  onGoGames,
}: StatsReportProps) {
  const streaks = useMemo(() => computeStreaks(activityMap), [activityMap]);
  const trend14 = useMemo(() => buildLastNDaysTrend(activityMap, 14), [activityMap]);
  const suffixStats = useMemo(() => computeSuffixBreakdown(vocab, progressMap), [vocab, progressMap]);
  const weakList = useMemo(() => getWeakVocabList(vocab, progressMap, 10), [vocab, progressMap]);
  const scoreEst = useMemo(
    () => estimateToeicScore(vocab, part5, part7, progressMap),
    [vocab, part5, part7, progressMap],
  );

  const totals = useMemo(() => {
    let actions = 0;
    let totalXp = 0;
    for (const a of activityMap.values()) {
      actions += getActivityTotal(a);
      totalXp += a.xp;
    }

    let mastered = 0;
    let fuzzy = 0;
    let forgot = 0;
    let unseen = 0;
    for (const item of vocab) {
      const p = progressMap.get(item.id);
      if (!p) unseen += 1;
      else if (p.mastered) mastered += 1;
      else if (p.lastRating === 'forgot') forgot += 1;
      else fuzzy += 1;
    }

    return { actions, totalXp, mastered, fuzzy, forgot, unseen };
  }, [activityMap, vocab, progressMap]);

  const levelInfo = computeLevel(totals.totalXp);
  const maxTrend = Math.max(5, ...trend14.map((d) => d.total));
  const milestonePct = Math.min(100, Math.max(0, Math.round(((scoreEst.estimated - 350) / 150) * 100)));

  return (
    <div className="space-y-4 animate-pop-in">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black" style={{ color: 'var(--ink)' }}>
          <BarChart3 className="h-5 w-5" aria-hidden="true" />
          學習報表與活躍熱力圖
        </h1>
        <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
          視覺化追蹤刷詞節奏、詞性弱項與多益 500 分距離
        </p>
      </div>

      {/* 四格 KPI */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="neo-card p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
            <Flame className="h-4 w-4" aria-hidden="true" />
            連續打卡
          </div>
          <p className="mt-1 font-mono text-2xl font-black" style={{ color: 'var(--ink)' }}>
            {streaks.currentStreak}
            <span className="ml-1 font-sans text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>天</span>
          </p>
          <p className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            最長紀錄 {streaks.longestStreak} 天
          </p>
        </div>

        <div className="neo-card p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
            <Calendar className="h-4 w-4" aria-hidden="true" />
            累計活躍
          </div>
          <p className="mt-1 font-mono text-2xl font-black" style={{ color: 'var(--ink)' }}>
            {totals.actions}
            <span className="ml-1 font-sans text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>次</span>
          </p>
          <p className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            共出勤 {streaks.activeDays} 天
          </p>
        </div>

        <div className="neo-card p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
            <Award className="h-4 w-4" aria-hidden="true" />
            目前等級
          </div>
          <p className="mt-1 font-mono text-xl font-black" style={{ color: 'var(--ink)' }}>
            Lv.{levelInfo.level}
          </p>
          <p className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            {levelInfo.title}
          </p>
        </div>

        <div className="neo-card p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            戰力預估
          </div>
          <p className="mt-1 font-mono text-2xl font-black" style={{ color: 'var(--ink)' }}>
            {scoreEst.estimated}
            <span className="ml-1 font-sans text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>分</span>
          </p>
          <p className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            距離 500 門檻 {milestonePct}%
          </p>
        </div>
      </section>

      {/* 多益 350 → 500 進度條 */}
      <section className="neo-card p-4">
        <div className="flex items-center justify-between text-xs font-black">
          <span>多益搶分進度條（350 → 500）</span>
          <span className="neo-pill px-2.5 py-0.5 font-mono text-[11px]" style={{ background: 'var(--accent-lavender)', color: 'var(--accent-lavender-ink)' }}>
            {scoreEst.estimated} / 500
          </span>
        </div>
        <div className="neo-progress-track mt-2.5 h-3.5">
          <div
            className="neo-progress-fill h-full"
            style={{ width: `${Math.max(5, milestonePct)}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>
          <span>350 起步</span>
          <span>400 達標</span>
          <span>450 穩過</span>
          <span>500 衝刺</span>
        </div>
      </section>

      {/* 完整 18 週活躍熱力圖 */}
      <section className="neo-card p-4">
        <div className="mb-3">
          <h2 className="text-sm font-black">活躍熱力圖（近 18 週）</h2>
          <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            包含刷單字、Part 5、Part 7 與小遊戲次數
          </p>
        </div>
        <ActivityHeatmap activityMap={activityMap} weeks={18} />
      </section>

      {/* 近 14 天學習曲線 */}
      <section className="neo-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black">近 14 天學習曲線</h2>
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>每日完成動作分佈</p>
          </div>
          <div className="flex items-center gap-2.5 text-[10px] font-black" style={{ color: 'var(--ink-muted)' }}>
            <span className="flex items-center gap-1">
              <i className="h-2.5 w-2.5 rounded-sm border border-current" style={{ background: 'var(--accent-aqua)' }} /> 單字
            </span>
            <span className="flex items-center gap-1">
              <i className="h-2.5 w-2.5 rounded-sm border border-current" style={{ background: 'var(--accent-purple)' }} /> 題庫
            </span>
            <span className="flex items-center gap-1">
              <i className="h-2.5 w-2.5 rounded-sm border border-current" style={{ background: 'var(--accent-pink)' }} /> 遊戲
            </span>
          </div>
        </div>

        <div className="flex h-36 items-end justify-between gap-1.5 pt-4">
          {trend14.map((d) => {
            const totalH = Math.round((d.total / maxTrend) * 100);
            const vocabPct = d.total > 0 ? (d.vocab / d.total) * 100 : 0;
            const quizPct = d.total > 0 ? (d.quiz / d.total) * 100 : 0;
            const gamePct = d.total > 0 ? (d.game / d.total) * 100 : 0;
            return (
              <div
                key={d.date}
                title={`${d.date}：共 ${d.total} 次（單字 ${d.vocab} / 題庫 ${d.quiz} / 遊戲 ${d.game}）`}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              >
                <span className="font-mono text-[9px] font-black" style={{ color: 'var(--ink-muted)' }}>
                  {d.total > 0 ? d.total : ''}
                </span>
                <div
                  className="flex w-full max-w-[20px] flex-1 items-end rounded-md p-0.5"
                  style={{
                    background: 'var(--bg-app)',
                    border: '1.5px solid var(--border-dashed)',
                  }}
                >
                  {d.total > 0 && (
                    <div
                      className="flex w-full flex-col-reverse overflow-hidden rounded-[3px] transition-all duration-500"
                      style={{
                        height: `${Math.max(10, totalH)}%`,
                        border: '1.5px solid var(--border-color)',
                      }}
                    >
                      {d.vocab > 0 && <div className="w-full" style={{ height: `${vocabPct}%`, background: 'var(--accent-aqua)' }} />}
                      {d.quiz > 0 && <div className="w-full" style={{ height: `${quizPct}%`, background: 'var(--accent-purple)' }} />}
                      {d.game > 0 && <div className="w-full" style={{ height: `${gamePct}%`, background: 'var(--accent-pink)' }} />}
                    </div>
                  )}
                </div>
                <span className="font-mono text-[9px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                  {d.shortLabel.split('/')[1]}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 600 字記憶狀態 + 六大詞性字尾掌握度 */}
      <section className="neo-card space-y-4 p-4">
        <div>
          <h2 className="text-sm font-black">600 字記憶狀態分佈</h2>
          <div className="neo-progress-track mt-2.5 flex h-4">
            <div
              style={{
                width: `${(totals.mastered / Math.max(1, vocab.length)) * 100}%`,
                background: 'var(--ok-bg)',
              }}
              title={`已秒認：${totals.mastered}`}
            />
            <div
              style={{
                width: `${(totals.fuzzy / Math.max(1, vocab.length)) * 100}%`,
                background: 'var(--warn-bg)',
              }}
              title={`模糊中：${totals.fuzzy}`}
            />
            <div
              style={{
                width: `${(totals.forgot / Math.max(1, vocab.length)) * 100}%`,
                background: 'var(--accent-pink)',
              }}
              title={`待加強：${totals.forgot}`}
            />
          </div>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center text-[11px]">
            <div className="neo-card-soft py-1.5">
              <p className="font-mono font-black">{totals.mastered}</p>
              <p className="font-bold" style={{ color: 'var(--ink-muted)' }}>已秒認</p>
            </div>
            <div className="neo-card-soft py-1.5">
              <p className="font-mono font-black">{totals.fuzzy}</p>
              <p className="font-bold" style={{ color: 'var(--ink-muted)' }}>模糊中</p>
            </div>
            <div className="neo-card-soft py-1.5">
              <p className="font-mono font-black">{totals.forgot}</p>
              <p className="font-bold" style={{ color: 'var(--ink-muted)' }}>待加強</p>
            </div>
            <div className="neo-card-soft py-1.5">
              <p className="font-mono font-black">{totals.unseen}</p>
              <p className="font-bold" style={{ color: 'var(--ink-muted)' }}>未接觸</p>
            </div>
          </div>
        </div>

        <div className="neo-divider pt-4">
          <h3 className="text-sm font-black">六大詞性字尾掌握度</h3>
          <div className="mt-3 space-y-2.5">
            {suffixStats.map((s) => (
              <div key={s.suffix}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-black">
                    {s.label}{' '}
                    <span className="font-sans text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                      ({s.posHint})
                    </span>
                  </span>
                  <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                    {s.mastered}/{s.total}（{s.rate}%）
                  </span>
                </div>
                <div className="neo-progress-track mt-1 h-2.5">
                  <div className="neo-progress-fill h-full" style={{ width: `${s.rate}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 小遊戲名人堂 */}
      <section className="neo-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-black">
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            小遊戲最高紀錄
          </h2>
          <button
            type="button"
            onClick={onGoGames}
            className="neo-btn neo-btn-pink px-2.5 py-1 text-[11px]"
          >
            去破紀錄 →
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {(['match', 'speed', 'suffix'] as MiniGameId[]).map((gid) => {
            const rec = gameScores.get(gid);
            return (
              <div key={gid} className="neo-card-soft p-2.5 text-center">
                <p className="text-[11px] font-black">{GAME_NAMES[gid]}</p>
                <p className="mt-1 font-mono text-lg font-black">{rec ? rec.bestScore : '—'}</p>
                <p className="text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                  {rec ? `${rec.plays} 局・${rec.bestCombo}x` : '尚未遊玩'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 頑固錯字榜 */}
      <section className="neo-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-black" style={{ color: 'var(--danger-ink)' }}>
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              頑固錯字榜（最常忘記／模糊）
            </h2>
            <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
              這些字多刷兩遍最有感
            </p>
          </div>

          {weakList.length > 0 && (
            <button
              type="button"
              onClick={onPracticeWeakWords}
              className="neo-btn neo-btn-danger inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              專攻弱字
            </button>
          )}
        </div>

        {weakList.length === 0 ? (
          <p className="neo-card-soft mt-3 p-4 text-center text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            目前還沒有錯字紀錄，去刷幾張單字或玩一局小遊戲吧！
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {weakList.map(({ item, progress }) => (
              <div
                key={item.id}
                className="neo-card-soft flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span lang="en" className="font-black">
                      {item.word}
                    </span>
                    <span className="neo-pill px-1.5 py-0 text-[10px]">{item.pos}</span>
                    <span
                      className="neo-pill px-2 py-0 text-[10px]"
                      style={
                        progress.lastRating === 'forgot'
                          ? { background: 'var(--danger-bg)', color: 'var(--danger-ink)' }
                          : { background: 'var(--warn-bg)', color: '#3A2033' }
                      }
                    >
                      {progress.lastRating === 'forgot' ? '上次忘記' : '上次模糊'}
                    </span>
                  </div>
                  <p className="truncate text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
                    {item.meaning}
                  </p>
                </div>

                {isSpeechSupported() && (
                  <button
                    type="button"
                    onClick={() => speakEnglish(item.word)}
                    aria-label={`發音 ${item.word}`}
                    className="neo-btn flex h-8 w-8 shrink-0 items-center justify-center p-0"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
