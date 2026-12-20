import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, RotateCcw, XCircle } from 'lucide-react';
import { playError, playSuccess } from '../lib/sound';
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
    return <p className="text-sm font-bold" style={{ color: 'var(--ink-muted)' }}>目前沒有 Part 5 題庫資料。</p>;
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
    if (correct) playSuccess(2);
    else playError();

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
    <div className="space-y-4 animate-pop-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black">Part 5 詞性秒殺特訓</h1>
          <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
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
          className={`neo-btn inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs ${
            blindMode ? 'neo-btn-grad' : ''
          }`}
        >
          {blindMode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          遮罩模式：{blindMode ? '開' : '關'}
        </button>
      </div>

      {/* 題幹卡 */}
      <section className="neo-card p-5">
        <div className="mb-3 flex items-center justify-between text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
          <span>
            {blindMode && !peekFull ? '✦ 遮罩中：只看空格前後各 2 個字秒判詞性' : '完整題幹'}
          </span>
          {blindMode && answered && (
            <button
              type="button"
              onClick={() => setPeekFull((v) => !v)}
              className="font-black underline decoration-dotted"
              style={{ color: 'var(--ink)' }}
            >
              {peekFull ? '回到遮罩' : '顯示完整句子'}
            </button>
          )}
        </div>

        <p lang="en" className="text-xl font-black leading-relaxed" style={{ color: 'var(--ink)' }}>
          {blindMode && !peekFull ? (
            <>
              {blindParts.hasPrefixMask && (
                <span
                  className="mr-2 inline-block rounded-lg px-2 py-0.5 text-sm select-none"
                  style={{ background: 'var(--bg-app)', color: 'var(--ink-subtle)', border: '1.5px dashed var(--border-dashed)' }}
                >
                  •••••
                </span>
              )}
              <span>{blindParts.beforeWords}</span>{' '}
              <span
                className="mx-1 inline-block min-w-[74px] rounded-xl px-2.5 py-0.5 text-center font-black"
                style={{
                  background: 'var(--accent-grad)',
                  color: 'var(--grad-ink)',
                  border: '2px solid var(--border-color)',
                }}
              >
                {answered ? current.options[current.answer] : '___'}
              </span>{' '}
              <span>{blindParts.afterWords}</span>
              {blindParts.hasSuffixMask && (
                <span
                  className="ml-2 inline-block rounded-lg px-2 py-0.5 text-sm select-none"
                  style={{ background: 'var(--bg-app)', color: 'var(--ink-subtle)', border: '1.5px dashed var(--border-dashed)' }}
                >
                  •••••
                </span>
              )}
            </>
          ) : (
            current.sentence.split('___').map((segment, i, arr) => (
              <span key={i}>
                {segment}
                {i < arr.length - 1 && (
                  <span
                    className="mx-1 inline-block min-w-[74px] rounded-xl px-2.5 py-0.5 text-center font-black"
                    style={{
                      background: 'var(--accent-grad)',
                      color: 'var(--grad-ink)',
                      border: '2px solid var(--border-color)',
                    }}
                  >
                    {answered ? current.options[current.answer] : '___'}
                  </span>
                )}
              </span>
            ))
          )}
        </p>
      </section>

      {/* 四選一選項 */}
      <div className="space-y-2.5">
        {current.options.map((option, idx) => {
          const isThisCorrect = idx === current.answer;
          const isThisSelected = idx === selected;

          let extraClass = '';
          if (answered) {
            if (isThisCorrect) extraClass = 'neo-btn-mint';
            else if (isThisSelected) extraClass = 'animate-shake neo-btn-danger';
            else extraClass = 'opacity-45';
          }

          return (
            <button
              key={option}
              type="button"
              disabled={answered}
              onClick={() => void handleSelect(idx)}
              className={`neo-btn flex min-h-[54px] w-full items-center justify-between rounded-2xl px-4 py-3 text-left ${extraClass}`}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black"
                  style={{
                    background: 'var(--bg-app)',
                    color: 'var(--ink)',
                    border: '1.5px solid var(--border-color)',
                  }}
                >
                  {OPTION_LABELS[idx]}
                </span>
                <span lang="en" className="text-base font-black">
                  {option}
                </span>
              </div>

              {answered && isThisCorrect && <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />}
              {answered && isThisSelected && !isThisCorrect && <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* 回饋與口訣 */}
      <div aria-live="polite">
        {answered && (
          <div
            className="neo-card p-4 animate-pop-in"
            style={{ background: isCorrect ? 'var(--ok-soft)' : 'var(--danger-bg)' }}
          >
            <p className="text-sm font-black" style={{ color: isCorrect ? 'var(--ink)' : 'var(--danger-ink)' }}>
              {isCorrect
                ? '✦ 答對了！秒殺成功'
                : `答錯了，正確答案是 (${OPTION_LABELS[current.answer]}) ${current.options[current.answer]}`}
            </p>
            <p className="mt-2 text-sm font-bold leading-relaxed" style={{ color: 'var(--ink)' }}>
              <span
                className="neo-pill mr-1.5 px-2 py-0.5 text-[11px]"
                style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
              >
                秒殺口訣
              </span>
              {current.tip}
            </p>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetCurrent}
                className="neo-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                重做這題
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="neo-btn neo-btn-grad inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm"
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
