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
import { playError, playSuccess } from '../lib/sound';
import type { Part7DocType, Part7Item, UserProgress } from '../types';

interface Part7ScannerProps {
  items: Part7Item[];
  progressMap: Map<string, UserProgress>;
  onSaveProgress: (record: UserProgress) => Promise<void>;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const DOC_META: Record<
  Part7DocType,
  { label: string; badgeBg: string; Icon: typeof Mail }
> = {
  email: { label: 'Email 電子郵件', badgeBg: 'var(--accent-aqua)', Icon: Mail },
  message: { label: '即時通訊簡訊', badgeBg: 'var(--ok-bg)', Icon: MessageSquare },
  ad: { label: '宣傳廣告', badgeBg: 'var(--accent-pink)', Icon: Megaphone },
  notice: { label: '官方公告', badgeBg: 'var(--warn-bg)', Icon: Pin },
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
  if (!evidence) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerTarget = evidence.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerTarget);
  if (matchIdx === -1) return <>{text}</>;

  const before = text.slice(0, matchIdx);
  const matched = text.slice(matchIdx, matchIdx + evidence.length);
  const after = text.slice(matchIdx + evidence.length);

  return (
    <>
      {before}
      <mark
        ref={markRef}
        className="rounded-md px-1.5 py-0.5 font-black"
        style={{
          background: 'var(--warn-bg)',
          color: '#3A2033',
          border: '1.5px solid var(--border-color)',
        }}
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
    return <p className="text-sm font-bold" style={{ color: 'var(--ink-muted)' }}>目前沒有 Part 7 短文資料。</p>;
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
    if (correct) playSuccess(2);
    else playError();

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
                <p key={i} className="text-sm font-bold leading-relaxed">
                  <HighlightedText text={line} evidence={activeEvidence} markRef={highlightRef} />
                </p>
              );
            }
            return (
              <div
                key={i}
                className={`rounded-2xl px-3.5 py-2.5 text-sm font-bold ${isAltSpeaker ? 'ml-4' : 'mr-4'}`}
                style={{
                  background: isAltSpeaker ? 'var(--accent-lavender)' : 'var(--bg-card-soft)',
                  color: isAltSpeaker ? 'var(--accent-lavender-ink)' : 'var(--ink)',
                  border: '2px solid var(--border-color)',
                  boxShadow: 'var(--shadow-neo-xs)',
                }}
              >
                <p className="text-[11px] font-black opacity-75">{match[1]}</p>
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
        if (inHeader && /^(From|To|Subject|Date):/i.test(line)) headerLines.push(line);
        else {
          inHeader = false;
          bodyLines.push(line);
        }
      }

      return (
        <div className="space-y-3">
          {headerLines.length > 0 && (
            <div
              className="space-y-1 rounded-xl p-3 font-mono text-xs font-bold"
              style={{ background: 'var(--bg-card-soft)', border: '1.5px solid var(--border-color)' }}
            >
              {headerLines.map((line, i) => (
                <p key={i}>
                  <HighlightedText text={line} evidence={activeEvidence} markRef={highlightRef} />
                </p>
              ))}
            </div>
          )}
          <div className="space-y-2 text-sm font-bold leading-relaxed whitespace-pre-line">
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
      <div className="text-sm font-bold leading-relaxed whitespace-pre-line">
        <HighlightedText text={current.content} evidence={activeEvidence} markRef={highlightRef} />
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black">Part 7 短文掃描器</h1>
          <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            第 {passageIdx + 1} / {items.length} 篇（{current.id}）
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchPassage((passageIdx - 1 + items.length) % items.length)}
            aria-label="上一篇短文"
            className="neo-btn flex h-10 w-10 items-center justify-center p-0"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => switchPassage((passageIdx + 1) % items.length)}
            aria-label="下一篇短文"
            className="neo-btn flex h-10 w-10 items-center justify-center p-0"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 上半部短文卡 */}
      <article className="neo-card p-4">
        <div className="neo-divider-bottom mb-3 flex flex-wrap items-center justify-between gap-2 pb-2.5" style={{ borderBottom: '2px dashed var(--border-dashed)' }}>
          <span
            className="neo-pill px-2.5 py-1 text-xs"
            style={{ background: meta.badgeBg, color: '#3A2033' }}
          >
            <DocIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {meta.label}
          </span>
          {activeEvidence && (
            <button
              type="button"
              onClick={() => setActiveEvidence(null)}
              className="text-xs font-black underline decoration-dotted"
            >
              清除反黃
            </button>
          )}
        </div>

        <h2 lang="en" className="mb-3 text-base font-black">
          {current.title}
        </h2>

        <div lang="en" className="max-h-[38vh] overflow-y-auto pr-1">
          {renderPassageBody()}
        </div>
      </article>

      {/* 下半部題目 */}
      <section className="space-y-3">
        {current.questions.map((question, qIdx) => {
          const key = `${current.id}_q${qIdx}`;
          const picked = answers[key];
          const isAnswered = picked !== undefined;
          const isHighlightActive = activeEvidence === question.evidenceText;

          return (
            <div key={key} className="neo-card p-4">
              <p lang="en" className="text-sm font-black">
                Q{qIdx + 1}. {question.q}
              </p>

              <div className="mt-3 space-y-2">
                {question.options.map((opt, optIdx) => {
                  const isCorrectOpt = optIdx === question.answer;
                  const isPickedOpt = optIdx === picked;

                  let extraClass = '';
                  if (isAnswered) {
                    if (isCorrectOpt) extraClass = 'neo-btn-mint';
                    else if (isPickedOpt) extraClass = 'neo-btn-danger';
                    else extraClass = 'opacity-45';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => void handlePickOption(qIdx, optIdx)}
                      className={`neo-btn flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm ${extraClass}`}
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-black"
                        style={{
                          background: 'var(--bg-app)',
                          color: 'var(--ink)',
                          border: '1.5px solid var(--border-color)',
                        }}
                      >
                        {OPTION_LABELS[optIdx]}
                      </span>
                      <span lang="en" className="font-bold">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="neo-divider mt-3 flex flex-wrap items-center justify-between gap-2 pt-3">
                  <span
                    className="text-xs font-black"
                    style={{ color: picked === question.answer ? 'var(--ink)' : 'var(--danger-ink)' }}
                  >
                    {picked === question.answer
                      ? '✦ 答對了！'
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
                    className={`neo-btn inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs ${
                      isHighlightActive ? 'neo-btn-yellow' : ''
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
