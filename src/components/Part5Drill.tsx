import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, RotateCcw, XCircle } from 'lucide-react';
import type { Part5Item, UserProgress } from '../types';

interface Part5DrillProps {
  items: Part5Item[];
  progressMap: Map<string, UserProgress>;
  onSaveProgress: (record: UserProgress) => Promise<void>;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

function getBlindWindow(sentence: string): {
  hasPrefixMask: boolean;
  beforeWords: string;
  afterWords: string;
  hasSuffixMask: boolean;
} {
  const parts = sentence.split('___');
  if (parts.length < 2) {
    return { hasPrefixMask: false, beforeWords: sentence, afterWords: '', hasSuffixMask: false };
  }

  const beforeTokens = parts[0].trim().split(/\s+/).filter(Boolean);
  const afterTokens = parts.slice(1).join('___').trim().split(/\s+/).filter(Boolean);

  return {
    hasPrefixMask: beforeTokens.length > 2,
    beforeWords: beforeTokens.slice(-2).join(' '),
    afterWords: afterTokens.slice(0, 2).join(' '),
    hasSuffixMask: afterTokens.length > 2,
  };
}

export function Part5Drill({ items, progressMap, onSaveProgress }: Part5DrillProps) {
  const [index, setIndex] = useState(0);
  const [blindMode, setBlindMode] = useState(true);
  const [peekFull, setPeekFull] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  if (items.length === 0) {
    return <p className="text-sm text-slate-400">目前沒有 Part 5 題庫資料。</p>;
  }

  const current = items[index];
  const answered = selected !== null;
  const isCorrect = selected === current.answer;
  const blindParts = getBlindWindow(current.sentence);

  const handleSelect = async (optionIdx: number) => {
    if (answered) return;
    setSelected(optionIdx);

    const prev = progressMap.get(current.id);
    const correct = optionIdx === current.answer;
    const record: UserProgress = {
      itemId: current.id,
      kind: 'part5',
      attempts: (prev?.attempts ?? 0) + 1,
      correctCount: (prev?.correctCount ?? 0) + (correct ? 1 : 0),
      lastCorrect: correct,
      lastSelected: optionIdx,
      updatedAt: Date.now(),
    };
    await onSaveProgress(record);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % items.length);
    setSelected(null);
    setPeekFull(false);
  };

  const handleResetCurrent = () => {
    setSelected(null);
    setPeekFull(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">Part 5 詞性秒殺特訓</h1>
          <p className="text-xs text-slate-400">
            第 {index + 1} / {items.length} 題（{current.id}）
          </p>
        </div>

        <button
          type="button"
          aria-pressed={blindMode}
          onClick={() => {
            setBlindMode((v) => !v);
            setPeekFull(false);
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            blindMode
              ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
              : 'border-slate-700 bg-slate-900 text-slate-300'
          }`}
        >
          {blindMode ? (
            <EyeOff className="h-4 w-4 text-violet-300" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
          遮罩模式：{blindMode ? '開' : '關'}
        </button>
      </div>

      {/* Question Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
        <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
          <span>
            {blindMode && !peekFull
              ? '遮罩中：只看空格前後各 2 個字秒判詞性'
              : '完整題幹'}
          </span>
          {blindMode && answered && (
            <button
              type="button"
              onClick={() => setPeekFull((v) => !v)}
              className="font-semibold text-sky-400 hover:text-sky-300"
            >
              {peekFull ? '回到遮罩' : '顯示完整句子'}
            </button>
          )}
        </div>

        <p lang="en" className="text-xl leading-relaxed font-semibold text-white">
          {blindMode && !peekFull ? (
            <>
              {blindParts.hasPrefixMask && (
                <span className="mr-2 inline-block rounded bg-slate-800 px-2 py-0.5 text-sm text-slate-500 select-none">
                  •••••
                </span>
              )}
              <span>{blindParts.beforeWords}</span>{' '}
              <span className="mx-1 inline-block min-w-[72px] rounded-lg border-b-2 border-sky-400 bg-sky-500/15 px-2.5 py-0.5 text-center font-bold text-sky-300">
                {answered ? current.options[current.answer] : '___'}
              </span>{' '}
              <span>{blindParts.afterWords}</span>
              {blindParts.hasSuffixMask && (
                <span className="ml-2 inline-block rounded bg-slate-800 px-2 py-0.5 text-sm text-slate-500 select-none">
                  •••••
                </span>
              )}
            </>
          ) : (
            current.sentence.split('___').map((segment, i, arr) => (
              <span key={i}>
                {segment}
                {i < arr.length - 1 && (
                  <span className="mx-1 inline-block min-w-[72px] rounded-lg border-b-2 border-sky-400 bg-sky-500/15 px-2.5 py-0.5 text-center font-bold text-sky-300">
                    {answered ? current.options[current.answer] : '___'}
                  </span>
                )}
              </span>
            ))
          )}
        </p>
      </section>

      {/* Options */}
      <div className="space-y-2.5">
        {current.options.map((option, idx) => {
          const isThisCorrect = idx === current.answer;
          const isThisSelected = idx === selected;

          let styleClass =
            'border-slate-800 bg-slate-900/90 text-slate-100 hover:border-sky-500/60 hover:bg-slate-900';
          if (answered) {
            if (isThisCorrect) {
              styleClass = 'border-emerald-400 bg-emerald-500/15 text-emerald-100';
            } else if (isThisSelected) {
              styleClass = 'border-rose-400 bg-rose-500/15 text-rose-100';
            } else {
              styleClass = 'border-slate-800/70 bg-slate-900/40 text-slate-500';
            }
          }

          return (
            <button
              key={option}
              type="button"
              disabled={answered}
              onClick={() => void handleSelect(idx)}
              className={`flex min-h-[56px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition active:scale-[0.99] disabled:cursor-default ${styleClass}`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-slate-300">
                  {OPTION_LABELS[idx]}
                </span>
                <span lang="en" className="text-base font-semibold">
                  {option}
                </span>
              </div>

              {answered && isThisCorrect && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              {answered && isThisSelected && !isThisCorrect && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* Feedback & Tip */}
      <div aria-live="polite">
        {answered && (
          <div
            className={`rounded-2xl border p-4 ${
              isCorrect
                ? 'border-emerald-500/40 bg-emerald-950/50'
                : 'border-rose-500/40 bg-rose-950/50'
            }`}
          >
            <p className={`text-sm font-bold ${isCorrect ? 'text-emerald-300' : 'text-rose-300'}`}>
              {isCorrect
                ? '答對了！秒殺成功'
                : `答錯了，正確答案是 (${OPTION_LABELS[current.answer]}) ${current.options[current.answer]}`}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-100">
              <span className="mr-1.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-xs font-bold text-amber-300">
                秒殺口訣
              </span>
              {current.tip}
            </p>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetCurrent}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                重做這題
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99]"
              >
                下一題
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
