import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Mail,
  Megaphone,
  MessageSquare,
  Pin,
} from 'lucide-react';
import type { Part7DocType, Part7Item, UserProgress } from '../types';

interface Part7ScannerProps {
  items: Part7Item[];
  progressMap: Map<string, UserProgress>;
  onSaveProgress: (record: UserProgress) => Promise<void>;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const DOC_META: Record<
  Part7DocType,
  { label: string; badgeClass: string; cardClass: string; Icon: typeof Mail }
> = {
  email: {
    label: 'Email 電子郵件',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    cardClass: 'border-sky-500/30 bg-slate-900',
    Icon: Mail,
  },
  message: {
    label: '即時通訊簡訊',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    cardClass: 'border-emerald-500/30 bg-slate-900',
    Icon: MessageSquare,
  },
  ad: {
    label: '宣傳廣告',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
    cardClass: 'border-fuchsia-500/40 bg-gradient-to-br from-slate-900 to-fuchsia-950/30',
    Icon: Megaphone,
  },
  notice: {
    label: '官方公告',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    cardClass: 'border-l-4 border-l-amber-400 border-slate-800 bg-slate-900',
    Icon: Pin,
  },
};

function HighlightedText({
  text,
  evidence,
  markRef,
}: {
  text: string;
  evidence: string | null;
  markRef?: MutableRefObject<HTMLElement | null>;
}) {
  if (!evidence) {
    return <>{text}</>;
  }
  const lowerText = text.toLowerCase();
  const lowerTarget = evidence.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerTarget);
  if (matchIdx === -1) {
    return <>{text}</>;
  }

  const before = text.slice(0, matchIdx);
  const matched = text.slice(matchIdx, matchIdx + evidence.length);
  const after = text.slice(matchIdx + evidence.length);

  return (
    <>
      {before}
      <mark
        ref={markRef}
        className="rounded bg-amber-300 px-1 py-0.5 font-semibold text-slate-950 shadow-sm"
      >
        {matched}
      </mark>
      {after}
    </>
  );
}

export function Part7Scanner({ items, progressMap, onSaveProgress }: Part7ScannerProps) {
  const [passageIdx, setPassageIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [activeEvidence, setActiveEvidence] = useState<string | null>(null);
  const highlightRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeEvidence && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeEvidence]);

  if (items.length === 0) {
    return <p className="text-sm text-slate-400">目前沒有 Part 7 短文資料。</p>;
  }

  const current = items[passageIdx];
  const meta = DOC_META[current.type] ?? DOC_META.notice;
  const DocIcon = meta.Icon;

  const handlePickOption = async (qIdx: number, optIdx: number) => {
    const key = `${current.id}_q${qIdx}`;
    if (answers[key] !== undefined) return;

    setAnswers((prev) => ({ ...prev, [key]: optIdx }));

    const prevRecord = progressMap.get(key);
    const correct = optIdx === current.questions[qIdx].answer;
    await onSaveProgress({
      itemId: key,
      kind: 'part7',
      attempts: (prevRecord?.attempts ?? 0) + 1,
      correctCount: (prevRecord?.correctCount ?? 0) + (correct ? 1 : 0),
      lastCorrect: correct,
      lastSelected: optIdx,
      updatedAt: Date.now(),
    });
  };

  const switchPassage = (nextIdx: number) => {
    setPassageIdx(nextIdx);
    setActiveEvidence(null);
  };

  const renderPassageBody = () => {
    const lines = current.content.split('\n');

    if (current.type === 'message') {
      return (
        <div className="space-y-2.5">
          {lines.map((line, i) => {
            const match = line.match(/^([^:]+?):\s*(.+)$/);
            const isAltSpeaker = i % 2 === 1;
            if (!match) {
              return (
                <p key={i} className="text-sm leading-relaxed text-slate-200">
                  <HighlightedText text={line} evidence={activeEvidence} markRef={highlightRef} />
                </p>
              );
            }
            return (
              <div
                key={i}
                className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                  isAltSpeaker
                    ? 'ml-4 border border-emerald-500/20 bg-emerald-950/50 text-slate-100'
                    : 'mr-4 border border-slate-700 bg-slate-800/80 text-slate-100'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-400">{match[1]}</p>
                <p className="mt-0.5 leading-relaxed">
                  <HighlightedText text={match[2]} evidence={activeEvidence} markRef={highlightRef} />
                </p>
              </div>
            );
          })}
        </div>
      );
    }

    if (current.type === 'email') {
      const headerLines: string[] = [];
      const bodyLines: string[] = [];
      let inHeader = true;
      for (const line of lines) {
        if (inHeader && /^(From|To|Subject|Date):/i.test(line)) {
          headerLines.push(line);
        } else {
          inHeader = false;
          bodyLines.push(line);
        }
      }

      return (
        <div className="space-y-3">
          {headerLines.length > 0 && (
            <div className="space-y-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs text-slate-300">
              {headerLines.map((line, i) => (
                <p key={i}>
                  <HighlightedText text={line} evidence={activeEvidence} markRef={highlightRef} />
                </p>
              ))}
            </div>
          )}
          <div className="space-y-2 text-sm leading-relaxed text-slate-200 whitespace-pre-line">
            <HighlightedText
              text={bodyLines.join('\n').trim()}
              evidence={activeEvidence}
              markRef={highlightRef}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="text-sm leading-relaxed text-slate-200 whitespace-pre-line">
        <HighlightedText text={current.content} evidence={activeEvidence} markRef={highlightRef} />
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + Passage Navigation */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">Part 7 短文掃描器</h1>
          <p className="text-xs text-slate-400">
            第 {passageIdx + 1} / {items.length} 篇（{current.id}）
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchPassage((passageIdx - 1 + items.length) % items.length)}
            aria-label="上一篇短文"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-sky-500/60"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => switchPassage((passageIdx + 1) % items.length)}
            aria-label="下一篇短文"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-sky-500/60"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Top Half: Passage Card */}
      <article className={`rounded-2xl border p-4 shadow-lg ${meta.cardClass}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            <DocIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {meta.label}
          </span>
          {activeEvidence && (
            <button
              type="button"
              onClick={() => setActiveEvidence(null)}
              className="text-xs font-medium text-amber-300 hover:underline"
            >
              清除反黃
            </button>
          )}
        </div>

        <h2 lang="en" className="mb-3 text-base font-bold text-white">
          {current.title}
        </h2>

        <div lang="en" className="max-h-[40vh] overflow-y-auto pr-1">
          {renderPassageBody()}
        </div>
      </article>

      {/* Bottom Half: Questions */}
      <section className="space-y-3">
        {current.questions.map((question, qIdx) => {
          const key = `${current.id}_q${qIdx}`;
          const picked = answers[key];
          const isAnswered = picked !== undefined;
          const isHighlightActive = activeEvidence === question.evidenceText;

          return (
            <div key={key} className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <p lang="en" className="text-sm font-bold text-white">
                Q{qIdx + 1}. {question.q}
              </p>

              <div className="mt-3 space-y-2">
                {question.options.map((opt, optIdx) => {
                  const isCorrectOpt = optIdx === question.answer;
                  const isPickedOpt = optIdx === picked;

                  let btnClass =
                    'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-sky-500/50';
                  if (isAnswered) {
                    if (isCorrectOpt) {
                      btnClass = 'border-emerald-400 bg-emerald-500/15 text-emerald-100';
                    } else if (isPickedOpt) {
                      btnClass = 'border-rose-400 bg-rose-500/15 text-rose-100';
                    } else {
                      btnClass = 'border-slate-800/60 bg-slate-950/40 text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => void handlePickOption(qIdx, optIdx)}
                      className={`flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition disabled:cursor-default ${btnClass}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-xs font-bold text-slate-300">
                        {OPTION_LABELS[optIdx]}
                      </span>
                      <span lang="en">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                  <span
                    className={`text-xs font-bold ${
                      picked === question.answer ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {picked === question.answer
                      ? '答對了！'
                      : `正確答案：(${OPTION_LABELS[question.answer]})`}
                  </span>

                  <button
                    type="button"
                    aria-pressed={isHighlightActive}
                    onClick={() =>
                      setActiveEvidence((prev) =>
                        prev === question.evidenceText ? null : question.evidenceText,
                      )
                    }
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      isHighlightActive
                        ? 'border-amber-300 bg-amber-300 text-slate-950'
                        : 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
                    {isHighlightActive ? '已反黃原文' : '高亮關鍵字'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
