import { useMemo, useState } from 'react';
import { RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { calculateVocabReview, getNextIntervalDays, isVocabDue } from '../lib/sm2';
import { isSpeechSupported, speakEnglish } from '../lib/speech';
import type { UserProgress, VocabItem, VocabRating } from '../types';

interface VocabTrainerProps {
  vocab: VocabItem[];
  progressMap: Map<string, UserProgress>;
  onSaveProgress: (record: UserProgress) => Promise<void>;
}

const COMMON_SUFFIXES = ['tion', 'sion', 'ment', 'ful', 'ive', 'ly', 'al'];

function splitWordSuffix(word: string, explicitSuffix?: string): { stem: string; suffix: string } {
  const lower = word.toLowerCase();
  const candidates = explicitSuffix
    ? [explicitSuffix.replace(/^-/, '').toLowerCase(), ...COMMON_SUFFIXES]
    : COMMON_SUFFIXES;

  for (const suffix of candidates) {
    if (suffix && lower.endsWith(suffix) && word.length > suffix.length + 1) {
      return {
        stem: word.slice(0, word.length - suffix.length),
        suffix: word.slice(word.length - suffix.length),
      };
    }
  }
  return { stem: word, suffix: '' };
}

export function VocabTrainer({ vocab, progressMap, onSaveProgress }: VocabTrainerProps) {
  const [reviewAllMode, setReviewAllMode] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  const queue = useMemo(() => {
    const now = Date.now();
    if (reviewAllMode) {
      return vocab;
    }
    return vocab.filter((item) => isVocabDue(progressMap.get(item.id), now));
  }, [vocab, progressMap, reviewAllMode]);

  const currentItem = queue.length > 0 ? queue[cursor % queue.length] : null;
  const currentProgress = currentItem ? progressMap.get(currentItem.id) : undefined;
  const speechReady = isSpeechSupported();

  const handleRate = async (rating: VocabRating) => {
    if (!currentItem) return;
    const updated = calculateVocabReview(currentItem.id, currentProgress, rating);
    await onSaveProgress(updated);

    const ratingLabel =
      rating === 'forgot' ? '忘記（1 天後複習）' : rating === 'fuzzy' ? '模糊（3 天後複習）' : `秒認（${updated.intervalDays} 天後複習）`;
    setStatusMessage(`已記錄「${currentItem.word}」：${ratingLabel}`);
    setSessionReviewed((n) => n + 1);
    setIsFlipped(false);

    if (reviewAllMode) {
      setCursor((prev) => (prev + 1) % Math.max(1, queue.length));
    } else {
      // 在待複習佇列中，剛評分完的字會立即移出今日待複習，保留目前索引即可順接下一張
      setCursor(0);
    }
  };

  if (!currentItem) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-white">高頻單字刷詞機</h1>
          <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            今日已清空
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900 p-7 text-center shadow-lg">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
            <Sparkles className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">今日待複習單字全部完成！</h2>
          <p className="mt-2 text-sm text-slate-400">
            本次已刷 {sessionReviewed} 個單字。系統已依記憶曲線自動排好下次複習日期。
          </p>
          <button
            type="button"
            onClick={() => {
              setReviewAllMode(true);
              setCursor(0);
              setIsFlipped(false);
            }}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-400 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            開啟自由練習（重刷全部 {vocab.length} 字）
          </button>
        </div>
      </div>
    );
  }

  const { stem, suffix } = splitWordSuffix(currentItem.word, currentItem.suffix);
  const instantDays = getNextIntervalDays(currentProgress, 'instant');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">高頻單字刷詞機</h1>
          <p className="text-xs text-slate-400">
            {reviewAllMode ? '全部單字自由複習' : '今日待複習佇列'}・剩餘 {queue.length} 字
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setReviewAllMode((v) => !v);
            setCursor(0);
            setIsFlipped(false);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-sky-500/60 hover:text-white"
        >
          {reviewAllMode ? '切回今日待複習' : '刷全部單字'}
        </button>
      </div>

      {/* Card container: audio controls kept separate from flip button to avoid nested buttons */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/95 p-4 shadow-xl">
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-400">
              {currentItem.id}
            </span>
            {suffix && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                字尾 -{suffix}
              </span>
            )}
          </div>
          {speechReady && (
            <button
              type="button"
              onClick={() => speakEnglish(currentItem.word)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25 active:scale-95"
              aria-label={`朗讀單字 ${currentItem.word}`}
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              發音
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          aria-pressed={isFlipped}
          className="flex min-h-[240px] w-full flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/70 px-5 py-8 text-center transition hover:border-slate-700 active:scale-[0.99]"
        >
          {!isFlipped ? (
            <>
              <p className="text-xs font-medium tracking-wider text-slate-500 uppercase">
                點擊卡片翻面看中文與例句
              </p>
              <p lang="en" className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                <span>{stem}</span>
                {suffix && (
                  <span className="rounded-lg bg-amber-400/20 px-1 text-amber-300 underline decoration-amber-400/70 decoration-2 underline-offset-4">
                    {suffix}
                  </span>
                )}
              </p>
              <span className="mt-6 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-400">
                點一下翻面 ↻
              </span>
            </>
          ) : (
            <div className="w-full space-y-4">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span lang="en" className="text-2xl font-bold text-white">
                  {stem}
                  {suffix && <span className="text-amber-300">{suffix}</span>}
                </span>
                <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-xs font-semibold text-sky-300">
                  {currentItem.pos}
                </span>
              </div>

              <p className="text-2xl font-bold text-emerald-300">{currentItem.meaning}</p>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 text-left">
                <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  多益極簡例句
                </p>
                <p lang="en" className="mt-1 text-sm leading-relaxed text-slate-200">
                  {currentItem.example}
                </p>
              </div>
            </div>
          )}
        </button>

        {isFlipped && speechReady && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => speakEnglish(currentItem.example, 0.92)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:text-white"
            >
              <Volume2 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              朗讀例句
            </button>
          </div>
        )}
      </div>

      {/* Bottom 3 single-hand SM-2 rating buttons */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => void handleRate('forgot')}
          className="flex min-h-[64px] flex-col items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 px-2 py-3 text-rose-200 transition hover:bg-rose-500/25 active:scale-95"
        >
          <span className="text-base font-bold">忘記</span>
          <span className="mt-0.5 text-[11px] text-rose-300/80">1 天後</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRate('fuzzy')}
          className="flex min-h-[64px] flex-col items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 px-2 py-3 text-amber-200 transition hover:bg-amber-500/25 active:scale-95"
        >
          <span className="text-base font-bold">模糊</span>
          <span className="mt-0.5 text-[11px] text-amber-300/80">3 天後</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRate('instant')}
          className="flex min-h-[64px] flex-col items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-2 py-3 text-emerald-200 transition hover:bg-emerald-500/25 active:scale-95"
        >
          <span className="text-base font-bold">秒認</span>
          <span className="mt-0.5 text-[11px] text-emerald-300/80">{instantDays} 天後</span>
        </button>
      </div>

      <p aria-live="polite" className="min-h-[20px] text-center text-xs text-slate-400">
        {statusMessage}
      </p>
    </div>
  );
}
