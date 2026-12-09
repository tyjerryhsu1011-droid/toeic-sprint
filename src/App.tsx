import { useCallback, useEffect, useState } from 'react';
import { BookOpen, FileSearch, Home, RefreshCw, Zap } from 'lucide-react';
import { getAllProgress, upsertProgress } from './db';
import { loadAllDatasets, type ToeicDataset } from './lib/dataLoader';
import { Dashboard } from './components/Dashboard';
import { VocabTrainer } from './components/VocabTrainer';
import { Part5Drill } from './components/Part5Drill';
import { Part7Scanner } from './components/Part7Scanner';
import { P2PSync } from './components/P2PSync';
import type { AppTab, UserProgress } from './types';

const NAV_ITEMS: { id: AppTab; label: string; title: string; Icon: typeof Home }[] = [
  { id: 'dashboard', label: '首頁', title: '今日戰情儀表板 | TOEIC-400 Sprint', Icon: Home },
  { id: 'vocab', label: '刷單字', title: '高頻單字刷詞機 | TOEIC-400 Sprint', Icon: BookOpen },
  { id: 'part5', label: 'Part 5', title: 'Part 5 詞性秒殺 | TOEIC-400 Sprint', Icon: Zap },
  { id: 'part7', label: 'Part 7', title: 'Part 7 短文掃描 | TOEIC-400 Sprint', Icon: FileSearch },
  { id: 'sync', label: '同步', title: 'P2P 進度同步 | TOEIC-400 Sprint', Icon: RefreshCw },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [dataset, setDataset] = useState<ToeicDataset | null>(null);
  const [progressMap, setProgressMap] = useState<Map<string, UserProgress>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshProgress = useCallback(async () => {
    const records = await getAllProgress();
    setProgressMap(new Map(records.map((r) => [r.itemId, r])));
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [data] = await Promise.all([loadAllDatasets(), refreshProgress()]);
      setDataset(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '教材載入失敗，請重新整理頁面。');
    } finally {
      setLoading(false);
    }
  }, [refreshProgress]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const current = NAV_ITEMS.find((item) => item.id === activeTab);
    if (current) {
      document.title = current.title;
    }
  }, [activeTab]);

  const handleSaveProgress = useCallback(async (record: UserProgress) => {
    await upsertProgress(record);
    setProgressMap((prev) => {
      const next = new Map(prev);
      next.set(record.itemId, record);
      return next;
    });
  }, []);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-black text-slate-950">
              T
            </span>
            <span className="text-sm font-extrabold tracking-tight text-white">
              TOEIC-400 Sprint
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            P2P 同步
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 pt-5 pb-28">
        {loading ? (
          <div className="space-y-4 py-12 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-800 border-t-sky-400" />
            <p className="text-sm text-slate-400">正在載入多益題庫與本機進度...</p>
          </div>
        ) : loadError || !dataset ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/40 bg-rose-950/50 p-6 text-center"
          >
            <p className="font-bold text-rose-200">{loadError || '無法載入教材資料'}</p>
            <button
              type="button"
              onClick={() => void loadInitialData()}
              className="mt-4 rounded-xl bg-sky-500 px-4 py-2 text-sm font-bold text-slate-950"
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
                onNavigate={setActiveTab}
              />
            )}
            {activeTab === 'vocab' && (
              <VocabTrainer
                vocab={dataset.vocab}
                progressMap={progressMap}
                onSaveProgress={handleSaveProgress}
              />
            )}
            {activeTab === 'part5' && (
              <Part5Drill
                items={dataset.part5}
                progressMap={progressMap}
                onSaveProgress={handleSaveProgress}
              />
            )}
            {activeTab === 'part7' && (
              <Part7Scanner
                items={dataset.part7}
                progressMap={progressMap}
                onSaveProgress={handleSaveProgress}
              />
            )}
            {activeTab === 'sync' && <P2PSync onProgressSynced={refreshProgress} />}
          </>
        )}
      </main>

      {/* Mobile-first single-hand bottom navigation */}
      <nav
        aria-label="主要功能"
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-slate-800 bg-slate-950/95 backdrop-blur"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 px-2 pt-2">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-semibold transition ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
