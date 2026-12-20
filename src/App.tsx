import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileSearch,
  Flame,
  Gamepad2,
  Home,
  Moon,
  RefreshCw,
  Sun,
  Zap,
} from 'lucide-react';
import {
  backfillActivityIfEmpty,
  getAllDailyActivity,
  getAllGameScores,
  getAllProgress,
  recordDailyActivity,
  saveGameResult,
  upsertProgress,
} from './db';
import { computeStreaks } from './lib/analytics';
import { loadAllDatasets, type ToeicDataset } from './lib/dataLoader';
import { Dashboard } from './components/Dashboard';
import { VocabTrainer, type VocabQueueMode } from './components/VocabTrainer';
import { MiniGames, type GameFinishPayload } from './components/MiniGames';
import { Part5Drill } from './components/Part5Drill';
import { Part7Scanner } from './components/Part7Scanner';
import { StatsReport } from './components/StatsReport';
import { P2PSync } from './components/P2PSync';
import type {
  AppTab,
  DailyActivity,
  GameBestScore,
  MiniGameId,
  PracticeMode,
  UserProgress,
  VocabRating,
} from './types';

type UiTheme = 'light' | 'dark';
const THEME_KEY = 'toeic_ui_theme';

const NAV_ITEMS: { id: AppTab; label: string; title: string; Icon: typeof Home }[] = [
  { id: 'dashboard', label: '首頁', title: '今日戰情儀表板 | TOEIC-400 Sprint', Icon: Home },
  { id: 'vocab', label: '刷單字', title: '中式逐字單字刷詞機 | TOEIC-400 Sprint', Icon: BookOpen },
  { id: 'games', label: '小遊戲', title: '懶人複習遊樂場 | TOEIC-400 Sprint', Icon: Gamepad2 },
  { id: 'practice', label: '刷題', title: 'Part 5 / Part 7 實戰特訓 | TOEIC-400 Sprint', Icon: Zap },
  { id: 'stats', label: '報表', title: '活躍熱力圖與戰績報表 | TOEIC-400 Sprint', Icon: BarChart3 },
];

function loadInitialTheme(): UiTheme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [theme, setTheme] = useState<UiTheme>(loadInitialTheme);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('part5');
  const [vocabQueueMode, setVocabQueueMode] = useState<VocabQueueMode>('due');

  const [dataset, setDataset] = useState<ToeicDataset | null>(null);
  const [progressMap, setProgressMap] = useState<Map<string, UserProgress>>(new Map());
  const [activityMap, setActivityMap] = useState<Map<string, DailyActivity>>(new Map());
  const [gameScores, setGameScores] = useState<Map<MiniGameId, GameBestScore>>(new Map());

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.getElementById('metaThemeColor');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#1A1523' : '#FFF0F5');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // 忽略隱私模式
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  const refreshLocalState = useCallback(async () => {
    await backfillActivityIfEmpty();
    const [records, activities, scores] = await Promise.all([
      getAllProgress(),
      getAllDailyActivity(),
      getAllGameScores(),
    ]);
    setProgressMap(new Map(records.map((r) => [r.itemId, r])));
    setActivityMap(new Map(activities.map((a) => [a.date, a])));
    setGameScores(new Map(scores.map((s) => [s.gameId, s])));
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [data] = await Promise.all([loadAllDatasets(), refreshLocalState()]);
      setDataset(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '教材載入失敗，請重新整理頁面。');
    } finally {
      setLoading(false);
    }
  }, [refreshLocalState]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    if (activeTab === 'sync') {
      document.title = 'P2P 進度同步 | TOEIC-400 Sprint';
      return;
    }
    const current = NAV_ITEMS.find((item) => item.id === activeTab);
    if (current) {
      document.title = current.title;
    }
  }, [activeTab]);

  const applyActivityUpdate = useCallback((updated: DailyActivity) => {
    setActivityMap((prev) => {
      const next = new Map(prev);
      next.set(updated.date, updated);
      return next;
    });
  }, []);

  const handleSaveVocabProgress = useCallback(
    async (record: UserProgress, rating: VocabRating) => {
      await upsertProgress(record);
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(record.itemId, record);
        return next;
      });
      const updatedAct = await recordDailyActivity({
        vocabCount: 1,
        totalAnswered: 1,
        correctCount: rating === 'instant' ? 1 : 0,
        xp: rating === 'instant' ? 8 : rating === 'fuzzy' ? 6 : 5,
      });
      applyActivityUpdate(updatedAct);
    },
    [applyActivityUpdate],
  );

  const handleSaveQuizProgress = useCallback(
    async (record: UserProgress) => {
      await upsertProgress(record);
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(record.itemId, record);
        return next;
      });
      const isP5 = record.kind === 'part5';
      const updatedAct = await recordDailyActivity({
        part5Count: isP5 ? 1 : 0,
        part7Count: isP5 ? 0 : 1,
        totalAnswered: 1,
        correctCount: record.lastCorrect ? 1 : 0,
        xp: record.lastCorrect ? (isP5 ? 10 : 12) : isP5 ? 4 : 5,
      });
      applyActivityUpdate(updatedAct);
    },
    [applyActivityUpdate],
  );

  const handleGameFinish = useCallback(
    async (payload: GameFinishPayload) => {
      const [savedScore, updatedAct] = await Promise.all([
        saveGameResult(payload.gameId, payload.score, payload.bestCombo),
        recordDailyActivity({
          gameCount: Math.max(1, payload.answered),
          correctCount: payload.correct,
          totalAnswered: payload.answered,
          xp: payload.xp,
        }),
      ]);

      setGameScores((prev) => {
        const next = new Map(prev);
        next.set(savedScore.gameId, savedScore);
        return next;
      });
      applyActivityUpdate(updatedAct);

      if (payload.wrongItems.length > 0) {
        const uniqueWrong = Array.from(new Map(payload.wrongItems.map((w) => [w.id, w])).values());
        const now = Date.now();
        const updates: UserProgress[] = [];
        for (const item of uniqueWrong) {
          const prev = progressMap.get(item.id);
          const updated: UserProgress = {
            ...prev,
            itemId: item.id,
            kind: 'vocab',
            intervalDays: 1,
            repetitions: 0,
            nextReviewAt: now,
            mastered: false,
            lastRating: 'forgot',
            forgotCount: (prev?.forgotCount ?? 0) + 1,
            reviewCount: (prev?.reviewCount ?? 0) + 1,
            updatedAt: now,
          };
          updates.push(updated);
          await upsertProgress(updated);
        }
        setProgressMap((prev) => {
          const next = new Map(prev);
          for (const u of updates) next.set(u.itemId, u);
          return next;
        });
      }
    },
    [applyActivityUpdate, progressMap],
  );

  const scrollToTop = () => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = useCallback((tab: AppTab, nextPractice?: PracticeMode) => {
    if (nextPractice) setPracticeMode(nextPractice);
    if (tab === 'vocab') setVocabQueueMode('due');
    setActiveTab(tab);
    scrollToTop();
  }, []);

  const handlePracticeWeakWords = useCallback(() => {
    setVocabQueueMode('weak');
    setActiveTab('vocab');
    scrollToTop();
  }, []);

  const { currentStreak } = useMemo(() => computeStreaks(activityMap), [activityMap]);

  return (
    <div className="neo-outer">
      <div className="neo-frame">
        {/* 背景四芒星微光裝飾（承襲 chatbotV4 細節） */}
        <svg
          className="bg-sparkle top-[92px] right-[18px]"
          style={{ fill: 'var(--sparkle-a)' }}
          width="22"
          height="22"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>
        <svg
          className="bg-sparkle bottom-[98px] left-[16px]"
          style={{ fill: 'var(--sparkle-b)' }}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>

        {/* 頂部列（Pastel Neo-Brutalism Topbar） */}
        <header
          className="sticky top-0 z-20 shrink-0 backdrop-blur-md"
          style={{
            background: 'var(--bg-header)',
            borderBottom: '2.5px solid var(--border-color)',
          }}
        >
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="relative shrink-0">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full text-base font-black"
                  style={{
                    background: 'var(--accent-grad)',
                    color: 'var(--grad-ink)',
                    border: '2.5px solid var(--border-color)',
                    boxShadow: 'var(--shadow-neo-sm)',
                  }}
                >
                  T
                </span>
                <span
                  className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full"
                  style={{
                    background: 'var(--accent-mint)',
                    border: '2px solid var(--border-color)',
                  }}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-[15px] font-black tracking-tight" style={{ color: 'var(--ink)' }}>
                  TOEIC-400 Sprint
                </span>
                <span
                  className="mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black"
                  style={{
                    background: 'var(--bg-card)',
                    color: 'var(--ink-muted)',
                    border: '1.5px solid var(--border-color)',
                  }}
                >
                  ✦ 離線多益搶分庫
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleNavigate('stats')}
                title="查看活躍熱力圖與連勝紀錄"
                className="neo-btn flex h-9 items-center gap-1 px-2.5 text-xs"
                style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{currentStreak}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('sync')}
                title="P2P 跨裝置進度同步"
                aria-label="P2P 跨裝置進度同步"
                className={`neo-btn flex h-9 items-center gap-1 px-2.5 text-xs ${
                  activeTab === 'sync' ? 'neo-btn-grad' : ''
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">同步</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'light' ? '切換地雷系夜色模式' : '切換夢可愛粉彩模式'}
                aria-label={theme === 'light' ? '切換深色主題' : '切換淺色主題'}
                className="neo-btn flex h-9 w-9 items-center justify-center p-0"
              >
                {theme === 'light' ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" style={{ color: 'var(--accent-yellow)' }} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* 主內容區 */}
        <main
          ref={mainScrollRef}
          className="neo-scroll relative z-10 flex-1 overflow-y-auto px-4 pt-4 pb-28 sm:pb-6"
        >
          {loading ? (
            <div className="space-y-4 py-14 text-center">
              <div
                className="mx-auto h-11 w-11 animate-spin rounded-full border-4"
                style={{
                  borderColor: 'var(--bg-card)',
                  borderTopColor: 'var(--accent-purple)',
                }}
              />
              <p className="text-sm font-bold" style={{ color: 'var(--ink-muted)' }}>
                正在載入多益題庫、逐字中譯字典與學習進度...
              </p>
            </div>
          ) : loadError || !dataset ? (
            <div role="alert" className="neo-card p-6 text-center">
              <p className="font-black" style={{ color: 'var(--danger-ink)' }}>
                {loadError || '無法載入教材資料'}
              </p>
              <button
                type="button"
                onClick={() => void loadInitialData()}
                className="neo-btn neo-btn-grad mt-4 px-5 py-2.5 text-sm"
              >
                重新嘗試
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <Dashboard
                  vocab={dataset.vocab}
                  part5={dataset.part5}
                  part7={dataset.part7}
                  progressMap={progressMap}
                  activityMap={activityMap}
                  onNavigate={handleNavigate}
                />
              )}

              {activeTab === 'vocab' && (
                <VocabTrainer
                  vocab={dataset.vocab}
                  glossDict={dataset.glossDict}
                  progressMap={progressMap}
                  initialMode={vocabQueueMode}
                  onSaveProgress={handleSaveVocabProgress}
                />
              )}

              {activeTab === 'games' && (
                <MiniGames
                  vocab={dataset.vocab}
                  glossDict={dataset.glossDict}
                  progressMap={progressMap}
                  gameScores={gameScores}
                  onGameFinish={handleGameFinish}
                />
              )}

              {activeTab === 'practice' && (
                <div className="space-y-4">
                  <div className="neo-card grid grid-cols-2 gap-2 p-1.5">
                    <button
                      type="button"
                      aria-pressed={practiceMode === 'part5'}
                      onClick={() => setPracticeMode('part5')}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-black transition ${
                        practiceMode === 'part5' ? 'neo-btn neo-btn-grad' : ''
                      }`}
                      style={practiceMode === 'part5' ? undefined : { color: 'var(--ink-muted)' }}
                    >
                      <Zap className="h-4 w-4" aria-hidden="true" />
                      Part 5 詞性秒殺
                    </button>
                    <button
                      type="button"
                      aria-pressed={practiceMode === 'part7'}
                      onClick={() => setPracticeMode('part7')}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-black transition ${
                        practiceMode === 'part7' ? 'neo-btn neo-btn-yellow' : ''
                      }`}
                      style={practiceMode === 'part7' ? undefined : { color: 'var(--ink-muted)' }}
                    >
                      <FileSearch className="h-4 w-4" aria-hidden="true" />
                      Part 7 短文掃描
                    </button>
                  </div>

                  {practiceMode === 'part5' ? (
                    <Part5Drill
                      items={dataset.part5}
                      progressMap={progressMap}
                      onSaveProgress={handleSaveQuizProgress}
                    />
                  ) : (
                    <Part7Scanner
                      items={dataset.part7}
                      progressMap={progressMap}
                      onSaveProgress={handleSaveQuizProgress}
                    />
                  )}
                </div>
              )}

              {activeTab === 'stats' && (
                <StatsReport
                  vocab={dataset.vocab}
                  part5={dataset.part5}
                  part7={dataset.part7}
                  progressMap={progressMap}
                  activityMap={activityMap}
                  gameScores={gameScores}
                  onPracticeWeakWords={handlePracticeWeakWords}
                  onGoGames={() => handleNavigate('games')}
                />
              )}

              {activeTab === 'sync' && <P2PSync onProgressSynced={refreshLocalState} />}
            </>
          )}
        </main>

        {/* 底部 5 格 Neo-Brutalism 導覽列（手機固定底部，桌機貼合漫畫框底） */}
        <nav
          aria-label="主要功能"
          className="safe-bottom fixed inset-x-0 bottom-0 z-20 shrink-0 backdrop-blur-md sm:static"
          style={{
            background: 'var(--bg-header)',
            borderTop: '2.5px solid var(--border-color)',
          }}
        >
          <div className="grid grid-cols-5 gap-1.5 px-2.5 pt-2">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNavigate(id)}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl py-1 text-[11px] font-black transition ${
                    active ? 'neo-btn neo-btn-grad' : ''
                  }`}
                  style={active ? undefined : { color: 'var(--ink-muted)' }}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
