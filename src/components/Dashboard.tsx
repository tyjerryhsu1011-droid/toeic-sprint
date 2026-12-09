import { BookOpen, CheckCircle2, FileSearch, Flame, RefreshCw, Zap } from 'lucide-react';
import { isVocabDue } from '../lib/sm2';
import type { AppTab, Part5Item, Part7Item, UserProgress, VocabItem } from '../types';

interface DashboardProps {
  vocab: VocabItem[];
  part5: Part5Item[];
  part7: Part7Item[];
  progressMap: Map<string, UserProgress>;
  onNavigate: (tab: AppTab) => void;
}

export function Dashboard({ vocab, part5, part7, progressMap, onNavigate }: DashboardProps) {
  const now = Date.now();

  let dueVocabCount = 0;
  let masteredVocabCount = 0;
  for (const item of vocab) {
    const p = progressMap.get(item.id);
    if (isVocabDue(p, now)) {
      dueVocabCount += 1;
    }
    if (p?.mastered) {
      masteredVocabCount += 1;
    }
  }

  let p5Attempts = 0;
  let p5Correct = 0;
  let p7Solved = 0;
  for (const record of progressMap.values()) {
    if (record.kind === 'part5') {
      p5Attempts += record.attempts ?? 0;
      p5Correct += record.correctCount ?? 0;
    } else if (record.kind === 'part7' && (record.attempts ?? 0) > 0) {
      p7Solved += 1;
    }
  }

  const p5Accuracy = p5Attempts > 0 ? Math.round((p5Correct / p5Attempts) * 100) : null;
  const totalP7Questions = part7.reduce((sum, item) => sum + item.questions.length, 0);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/50 p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-sky-400 uppercase">
              TOEIC 350 → 500 搶分衝刺
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">今日戰情儀表板</h1>
            <p className="mt-1 text-sm text-slate-400">
              每天 10 分鐘刷高頻字尾、秒殺詞性題，所有進度離線保存在本機。
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            離線可用
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-xs text-amber-300">
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>今日待複習</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-white">{dueVocabCount}</p>
            <p className="text-[11px] text-slate-400">共 {vocab.length} 個單字</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>已掌握單字</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-white">{masteredVocabCount}</p>
            <p className="text-[11px] text-slate-400">
              {vocab.length > 0 ? Math.round((masteredVocabCount / vocab.length) * 100) : 0}% 達成率
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-xs text-sky-300">
              <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Part 5 正確率</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-white">
              {p5Accuracy !== null ? `${p5Accuracy}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-400">
              {p5Attempts > 0 ? `${p5Correct} / ${p5Attempts} 題` : '尚未作答'}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold tracking-wide text-slate-300">快速進入特訓模組</h2>

        <button
          type="button"
          onClick={() => onNavigate('vocab')}
          className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-sky-500/60 hover:bg-slate-900 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">高頻單字刷詞機</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                字尾自動高亮 + 語音發音 + SM-2 記憶排程
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-300">
            待刷 {dueVocabCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('part5')}
          className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-violet-500/60 hover:bg-slate-900 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Zap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Part 5 詞性秒殺特訓</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                支援「遮罩模式」只看空格前後 2 字 + 秒殺口訣
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-semibold text-violet-300">
            {part5.length} 題
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('part7')}
          className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-amber-500/60 hover:bg-slate-900 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <FileSearch className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Part 7 短文掃描器</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Email / 簡訊 / 廣告 / 公告 + 原文關鍵證據反黃
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-300">
            {p7Solved}/{totalP7Questions}
          </span>
        </button>
      </section>

      <section>
        <button
          type="button"
          onClick={() => onNavigate('sync')}
          className="flex w-full items-center justify-between gap-4 rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-950/80 to-teal-950/70 p-4 text-left shadow-md transition hover:border-emerald-400/70 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <RefreshCw className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-emerald-100">P2P 跨裝置進度同步</h3>
              <p className="mt-0.5 text-xs text-emerald-200/80">
                手機掃描電腦 QR Code 秒同步學習進度，另支援 JSON 備份
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950">
            開始同步
          </span>
        </button>
      </section>
    </div>
  );
}
