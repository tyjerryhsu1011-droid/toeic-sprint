import { useMemo, useState } from 'react';
import { glossClozeSentence, glossExampleSentence, type GlossDict } from '../lib/glossEngine';

interface GlossSentenceProps {
  sentence: string;
  targetWord: string;
  dict: GlossDict;
  cloze?: boolean;
  interactive?: boolean;
  className?: string;
}

export function GlossSentence({
  sentence,
  targetWord,
  dict,
  cloze = false,
  interactive = true,
  className = '',
}: GlossSentenceProps) {
  const [peekedIndices, setPeekedIndices] = useState<Set<number>>(new Set());

  const tokens = useMemo(() => {
    setPeekedIndices(new Set());
    return cloze
      ? glossClozeSentence(sentence, targetWord, dict)
      : glossExampleSentence(sentence, targetWord, dict);
  }, [sentence, targetWord, dict, cloze]);

  const togglePeek = (idx: number, e: React.MouseEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    setPeekedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <p className={`leading-relaxed font-bold ${className}`} style={{ color: 'var(--ink)' }}>
      {tokens.map((tok, idx) => {
        if (tok.kind === 'punct') {
          return <span key={idx}>{tok.display}</span>;
        }

        if (tok.kind === 'target') {
          return (
            <span
              key={idx}
              lang="en"
              className="mx-0.5 inline-block rounded-lg px-2 py-0.5 font-black"
              style={{
                background: 'var(--accent-grad)',
                color: 'var(--grad-ink)',
                border: '1.5px solid var(--border-color)',
                boxShadow: 'var(--shadow-neo-xs)',
              }}
            >
              {tok.display}
            </span>
          );
        }

        if (tok.kind === 'kept') {
          return (
            <span
              key={idx}
              lang="en"
              className="mx-0.5 inline-block rounded-md px-1 py-0.5 font-mono text-[0.84em] font-bold"
              style={{
                background: 'var(--bg-app)',
                color: 'var(--ink-muted)',
                border: '1px dashed var(--border-dashed)',
              }}
            >
              {tok.display}
            </span>
          );
        }

        const isPeeked = peekedIndices.has(idx);
        if (!interactive) {
          return <span key={idx}>{tok.display}</span>;
        }

        return (
          <span
            key={idx}
            role="button"
            tabIndex={0}
            title={`原文：${tok.raw}（點擊切換）`}
            onClick={(e) => togglePeek(idx, e)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setPeekedIndices((prev) => {
                  const next = new Set(prev);
                  if (next.has(idx)) next.delete(idx);
                  else next.add(idx);
                  return next;
                });
              }
            }}
            className="inline-block cursor-pointer rounded-md px-0.5 transition"
            style={
              isPeeked
                ? {
                    background: 'var(--warn-bg)',
                    color: '#3A2033',
                    border: '1.5px solid var(--border-color)',
                  }
                : undefined
            }
          >
            {tok.display}
            {isPeeked && (
              <span lang="en" className="ml-0.5 font-mono text-[0.82em] font-black">
                ({tok.raw})
              </span>
            )}
          </span>
        );
      })}
    </p>
  );
}
