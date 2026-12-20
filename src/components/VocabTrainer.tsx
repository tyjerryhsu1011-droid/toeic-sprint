import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Languages,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { calculateVocabReview, getNextIntervalDays, isVocabDue } from '../lib/sm2';
import { getWeakVocabList } from '../lib/analytics';
import { isTargetWordMatch, type GlossDict } from '../lib/glossEngine';
import { playPop, playSuccess } from '../lib/sound';
import { isSpeechSupported, speakEnglish } from '../lib/speech';
import { GlossSentence } from './GlossSentence';
import type { UserProgress, VocabItem, VocabRating } from '../types';

export type VocabQueueMode = 'due' | 'weak' | 'all';
type ExampleDisplayMode = 'gloss' | 'bilingual' | 'english';

interface VocabTrainerProps {
  vocab: VocabItem[];
  glossDict: GlossDict;
  progressMap: Map<string, UserProgress>;
  initialMode?: VocabQueueMode;
  onSaveProgress: (record: UserProgress, rating: VocabRating) => Promise<void>;
}

const COMMON_SUFFIXES = ['tion', 'sion', 'ment', 'ful', 'ive', 'ly', 'al'];
const EXAMPLE_MODE_KEY = 'toeic_example_display_mode';
const FRONT_HINT_KEY = 'toeic_front_example_hint';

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

function HighlightEnglishExample({ sentence, targetWord }: { sentence: string; targetWord: string }) {
  const parts = sentence.match(/([A-Za-z]+(?:'[A-Za-z]+)?|[^A-Za-z]+)/g) ?? [sentence];
  return (
    <p lang="en" className="text-sm font-bold leading-relaxed" style={{ color: 'var(--ink)' }}>
      {parts.map((part, i) =>
        /[A-Za-z]/.test(part) && isTargetWordMatch(part, targetWord) ? (
          <span
            key={i}
            className="rounded-md px-1.5 py-0.5 font-black"
            style={{
              background: 'var(--accent-grad)',
              color: 'var(--grad-ink)',
              border: '1.5px solid var(--border-color)',
            }}
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}

function loadExampleMode(): ExampleDisplayMode {
  try {
    const v = localStorage.getItem(EXAMPLE_MODE_KEY);
    if (v === 'gloss' || v === 'bilingual' || v === 'english') return v;
  } catch {
    // 忽略
  }
  return 'gloss';
}

function loadFrontHint(): boolean {
  try {
    const v = localStorage.getItem(FRONT_HINT_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export function VocabTrainer({
  vocab,
  glossDict,
  progressMap,
  initialMode = 'due',
  onSaveProgress,
}: VocabTrainerProps) {
  const [queueMode, setQueueMode] = useState<VocabQueueMode>(initialMode);
  const [exampleMode, setExampleMode] = useState<ExampleDisplayMode>(loadExampleMode);
  const [showFrontExample, setShowFrontExample] = useState<boolean>(loadFrontHint);
  const [cursor, setCursor] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    setQueueMode(initialMode);
    setCursor(0);
    setIsFlipped(false);
  }, [initialMode]);

  const changeExampleMode = (mode: ExampleDisplayMode) => {
    setExampleMode(mode);
    try {
      localStorage.setItem(EXAMPLE_MODE_KEY, mode);
    } catch {
      // 忽略
    }
  };

  const toggleFrontHint = () => {
    setShowFrontExample((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FRONT_HINT_KEY, next ? '1' : '0');
      } catch {
        // 忽略
      }
      return next;
    });
  };

  const weakItems = useMemo(
    () => getWeakVocabList(vocab, progressMap, 60).map((x) => x.item),
    [vocab, progressMap],
  );

  const queue = useMemo(() => {
    const now = Date.now();
    if (queueMode === 'all') return vocab;
    if (queueMode === 'weak') return weakItems;
    return vocab.filter((item) => isVocabDue(progressMap.get(item.id), now));
  }, [vocab, progressMap, queueMode, weakItems]);

  const currentItem = queue.length > 0 ? queue[cursor % queue.length] : null;
  const currentProgress = currentItem ? progressMap.get(currentItem.id) : undefined;
  const speechReady = isSpeechSupported();

  const handleRate = useCallback(
    async (rating: VocabRating) => {
      if (!currentItem) return;
      const updated = calculateVocabReview(currentItem.id, currentProgress, rating);
      await onSaveProgress(updated, rating);

      if (rating === 'instant') playSuccess(2);
      else playPop();

      const ratingLabel =
        rating === 'forgot'
          ? '忘記（1 天後複習）'
          : rating === 'fuzzy'
            ? '模糊（3 天後複習）'
            : `秒認（${updated.intervalDays} 天後複習）`;
      setStatusMessage(`已記錄「${currentItem.word}」：${ratingLabel}`);
      setSessionReviewed((n) => n + 1);
      setIsFlipped(false);

      if (queueMode === 'all' || queueMode === 'weak') {
        setCursor((prev) => (prev + 1) % Math.max(1, queue.length));
      } else {
        setCursor(0);
      }
    },
    [currentItem, currentProgress, onSaveProgress, queueMode, queue.length],
  );

  useEffect(() => {
    if (!currentItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === '1') {
        void handleRate('forgot');
      } else if (e.key === '2') {
        void handleRate('fuzzy');
      } else if (e.key === '3') {
        void handleRate('instant');
      } else if (e.key.toLowerCase() === 's') {
        speakEnglish(currentItem.word);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentItem, handleRate]);

  const switchQueueMode = (mode: VocabQueueMode) => {
    setQueueMode(mode);
    setCursor(0);
    setIsFlipped(false);
  };

  if (!currentItem) {
    return (
      <div className="space-y-4 animate-pop-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-black">高頻單字刷詞機</h1>
          <div className="neo-card-soft flex gap-1 p-1 text-xs">
            {(['due', 'weak', 'all'] as VocabQueueMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchQueueMode(m)}
                className={`rounded-lg px-2.5 py-1 font-black transition ${
                  queueMode === m ? 'neo-btn neo-btn-grad' : ''
                }`}
                style={queueMode === m ? undefined : { color: 'var(--ink-muted)' }}
              >
                {m === 'due' ? '待複習' : m === 'weak' ? `弱字(${weakItems.length})` : '全600'}
              </button>
            ))}
          </div>
        </div>

        <div className="neo-card p-7 text-center">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              background: 'var(--ok-bg)',
              color: '#3A2033',
              border: '2.5px solid var(--border-color)',
              boxShadow: 'var(--shadow-neo-sm)',
            }}
          >
            <Sparkles className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-black">
            {queueMode === 'weak' ? '目前沒有頑固弱字！' : '今日待複習單字全部清空！'}
          </h2>
          <p className="mt-2 text-sm font-bold" style={{ color: 'var(--ink-muted)' }}>
            本次已刷 {sessionReviewed} 個單字。系統已依記憶曲線排好下次複習日期。
          </p>
          <button
            type="button"
            onClick={() => switchQueueMode('all')}
            className="neo-btn neo-btn-grad mt-5 inline-flex items-center gap-2 px-5 py-3 text-sm"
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
    <div className="space-y-3.5 animate-pop-in">
      {/* 標題與佇列切換 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black">高頻單字刷詞機</h1>
          <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            {queueMode === 'all'
              ? '全部單字自由複習'
              : queueMode === 'weak'
                ? '頑固弱字專攻模式'
                : '今日待複習佇列'}
            ・剩餘 <span className="font-mono font-black" style={{ color: 'var(--ink)' }}>{queue.length}</span> 字
          </p>
        </div>

        <div className="neo-card-soft flex gap-1 p-1 text-xs">
          {(['due', 'weak', 'all'] as VocabQueueMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchQueueMode(m)}
              className={`rounded-lg px-2.5 py-1 font-black transition ${
                queueMode === m ? 'neo-btn neo-btn-grad' : ''
              }`}
              style={queueMode === m ? undefined : { color: 'var(--ink-muted)' }}
            >
              {m === 'due' ? '待複習' : m === 'weak' ? `弱字(${weakItems.length})` : '全600'}
            </button>
          ))}
        </div>
      </div>

      {/* 中式逐字模式設定列 */}
      <div className="neo-card-soft flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Languages className="h-4 w-4" aria-hidden="true" />
          <div className="flex gap-1 text-[11px]">
            {(
              [
                { id: 'gloss', label: '中式逐字' },
                { id: 'bilingual', label: '雙語對照' },
                { id: 'english', label: '純英文' },
              ] as { id: ExampleDisplayMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => changeExampleMode(opt.id)}
                className={`rounded-lg px-2.5 py-1 font-black transition ${
                  exampleMode === opt.id ? 'neo-btn neo-btn-grad' : ''
                }`}
                style={exampleMode === opt.id ? undefined : { color: 'var(--ink-muted)' }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={toggleFrontHint}
          className="neo-pill cursor-pointer px-2.5 py-1 text-[11px]"
          style={
            showFrontExample
              ? { background: 'var(--ok-bg)', color: '#3A2033' }
              : { background: 'var(--bg-card)', color: 'var(--ink-muted)' }
          }
        >
          {showFrontExample ? (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          正面例句：{showFrontExample ? '開' : '關'}
        </button>
      </div>

      {/* 主單字漫畫卡片 */}
      <div className="neo-card p-4">
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="neo-pill px-2 py-0.5 font-mono text-[11px]">
              {currentItem.id}
            </span>
            {suffix && (
              <span
                className="neo-pill px-2.5 py-0.5 text-[11px]"
                style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
              >
                字尾 -{suffix}
              </span>
            )}
            {currentProgress?.lastRating === 'forgot' && (
              <span
                className="neo-pill px-2 py-0.5 text-[11px]"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-ink)' }}
              >
                曾忘記
              </span>
            )}
          </div>

          {speechReady && (
            <button
              type="button"
              onClick={() => speakEnglish(currentItem.word)}
              className="neo-btn inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs"
              style={{ background: 'var(--accent-aqua)', color: '#3A2033' }}
              aria-label={`朗讀單字 ${currentItem.word}`}
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              發音
            </button>
          )}
        </div>

        {/* 卡片翻面區 */}
        <div
          role="button"
          tabIndex={0}
          aria-pressed={isFlipped}
          onClick={() => setIsFlipped((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setIsFlipped((prev) => !prev);
            }
          }}
          className="neo-card-soft flex min-h-[255px] w-full cursor-pointer flex-col items-center justify-center px-4 py-6 text-center"
        >
          {!isFlipped ? (
            <div className="w-full space-y-5">
              <p className="text-[11px] font-black tracking-wide" style={{ color: 'var(--ink-muted)' }}>
                ✦ 點擊卡片翻面看中文釋義（空白鍵）
              </p>

              <p lang="en" className="text-4xl font-black tracking-tight sm:text-5xl" style={{ color: 'var(--ink)' }}>
                <span>{stem}</span>
                {suffix && (
                  <span
                    className="ml-0.5 inline-block rounded-xl px-1.5 py-0.5"
                    style={{
                      background: 'var(--warn-bg)',
                      color: '#3A2033',
                      border: '2px solid var(--border-color)',
                      boxShadow: 'var(--shadow-neo-xs)',
                    }}
                  >
                    {suffix}
                  </span>
                )}
              </p>

              {showFrontExample && (
                <div
                  className="mx-auto max-w-md rounded-2xl p-3.5 text-left"
                  style={{
                    background: 'var(--bg-card)',
                    border: '2px solid var(--border-color)',
                    boxShadow: 'var(--shadow-neo-sm)',
                  }}
                >
                  <p className="mb-1.5 text-[10px] font-black tracking-wide" style={{ color: 'var(--ink-muted)' }}>
                    {exampleMode === 'english' ? '英文例句語境' : '中式逐字語境（點中文字偷看原文）'}
                  </p>
                  {exampleMode === 'english' ? (
                    <HighlightEnglishExample sentence={currentItem.example} targetWord={currentItem.word} />
                  ) : (
                    <GlossSentence
                      sentence={currentItem.example}
                      targetWord={currentItem.word}
                      dict={glossDict}
                      className="text-[15px]"
                    />
                  )}
                </div>
              )}

              <span className="neo-pill px-3.5 py-1 text-xs">
                點一下翻面看解答 ↻
              </span>
            </div>
          ) : (
            <div className="w-full space-y-4 animate-pop-in">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span lang="en" className="text-2xl font-black">
                  {stem}
                  {suffix && (
                    <span
                      className="ml-0.5 rounded-md px-1"
                      style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
                    >
                      {suffix}
                    </span>
                  )}
                </span>
                <span
                  className="neo-pill px-2.5 py-0.5 text-xs"
                  style={{ background: 'var(--accent-lavender)', color: 'var(--accent-lavender-ink)' }}
                >
                  {currentItem.pos}
                </span>
              </div>

              <p
                className="inline-block rounded-2xl px-4 py-2 text-2xl font-black sm:text-3xl"
                style={{
                  background: 'var(--ok-soft)',
                  color: 'var(--ink)',
                  border: '2px solid var(--border-color)',
                }}
              >
                {currentItem.meaning}
              </p>

              <div
                className="space-y-2.5 rounded-2xl p-4 text-left"
                style={{
                  background: 'var(--bg-card)',
                  border: '2px solid var(--border-color)',
                  boxShadow: 'var(--shadow-neo-sm)',
                }}
              >
                {exampleMode !== 'english' && (
                  <div>
                    <p className="text-[10px] font-black" style={{ color: 'var(--ink-muted)' }}>
                      中式逐字例句（點中文字看原英文・虛詞保留原樣）
                    </p>
                    <GlossSentence
                      sentence={currentItem.example}
                      targetWord={currentItem.word}
                      dict={glossDict}
                      className="mt-1.5 text-[15px]"
                    />
                  </div>
                )}

                {exampleMode !== 'gloss' && (
                  <div className={exampleMode === 'bilingual' ? 'neo-divider pt-2.5' : ''}>
                    <p className="text-[10px] font-black" style={{ color: 'var(--ink-muted)' }}>
                      原版英文例句
                    </p>
                    <div className="mt-1">
                      <HighlightEnglishExample sentence={currentItem.example} targetWord={currentItem.word} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {isFlipped && speechReady && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
              快捷鍵：1 忘記 / 2 模糊 / 3 秒認
            </span>
            <button
              type="button"
              onClick={() => speakEnglish(currentItem.example, 0.92)}
              className="neo-btn inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              朗讀整句英文
            </button>
          </div>
        )}
      </div>

      {/* 底部三顆漫畫硬陰影評分按鈕 */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => void handleRate('forgot')}
          className="neo-btn neo-btn-danger flex min-h-[66px] flex-col items-center justify-center rounded-2xl px-2 py-2.5"
        >
          <span className="text-base font-black">忘記</span>
          <span className="mt-0.5 text-[11px] font-bold opacity-85">1 天後・+5 XP</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRate('fuzzy')}
          className="neo-btn neo-btn-yellow flex min-h-[66px] flex-col items-center justify-center rounded-2xl px-2 py-2.5"
        >
          <span className="text-base font-black">模糊</span>
          <span className="mt-0.5 text-[11px] font-bold opacity-85">3 天後・+6 XP</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRate('instant')}
          className="neo-btn neo-btn-mint flex min-h-[66px] flex-col items-center justify-center rounded-2xl px-2 py-2.5"
        >
          <span className="text-base font-black">秒認</span>
          <span className="mt-0.5 text-[11px] font-bold opacity-85">{instantDays} 天後・+8 XP</span>
        </button>
      </div>

      <p aria-live="polite" className="min-h-[20px] text-center text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
        {statusMessage}
      </p>
    </div>
  );
}
