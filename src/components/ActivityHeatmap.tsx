import { useEffect, useMemo, useRef, useState } from 'react';
import { buildHeatmapGrid, type HeatmapCell } from '../lib/analytics';
import type { DailyActivity } from '../types';

interface ActivityHeatmapProps {
  activityMap: Map<string, DailyActivity>;
  weeks?: number;
  compact?: boolean;
}

const LEVEL_VAR: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'var(--heat-0)',
  1: 'var(--heat-1)',
  2: 'var(--heat-2)',
  3: 'var(--heat-3)',
  4: 'var(--heat-4)',
};

const WEEKDAY_LABELS = ['日', '', '二', '', '四', '', '六'];

export function ActivityHeatmap({
  activityMap,
  weeks = 16,
  compact = false,
}: ActivityHeatmapProps) {
  const columns = useMemo(() => buildHeatmapGrid(activityMap, weeks), [activityMap, weeks]);
  const [selected, setSelected] = useState<HeatmapCell | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);

  // 窄螢幕預設捲到最右側，確保「今天」與最近月份立即可見
  useEffect(() => {
    if (scrollWrapRef.current) {
      scrollWrapRef.current.scrollLeft = scrollWrapRef.current.scrollWidth;
    }
  }, [weeks]);

  const monthLabels = useMemo(() => {
    const labels: { colIndex: number; text: string }[] = [];
    let lastMonth = -1;
    columns.forEach((col, colIdx) => {
      const firstValid = col.find((c) => c.count >= 0);
      if (!firstValid) return;
      const month = Number(firstValid.date.slice(5, 7));
      if (month !== lastMonth) {
        labels.push({ colIndex: colIdx, text: `${month}月` });
        lastMonth = month;
      }
    });
    return labels;
  }, [columns]);

  const cellSize = compact ? 'h-3.5 w-3.5 rounded-[5px]' : 'h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-[5px]';

  return (
    <div className="space-y-2.5">
      <div ref={scrollWrapRef} className="overflow-x-auto pb-1 no-scrollbar">
        <div className="inline-flex min-w-max flex-col gap-1.5 pr-6">
          {!compact && (
            <div className="flex items-center pl-6 text-[10px] font-black" style={{ color: 'var(--ink-muted)' }}>
              {columns.map((_, idx) => {
                const label = monthLabels.find((m) => m.colIndex === idx);
                return (
                  <div
                    key={idx}
                    className="w-[18px] shrink-0 overflow-visible whitespace-nowrap text-left sm:w-[20px]"
                  >
                    {label ? label.text : ''}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-1.5">
            {!compact && (
              <div
                className="flex flex-col justify-between py-0.5 pr-1 text-[10px] font-bold"
                style={{ color: 'var(--ink-muted)' }}
              >
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <span key={idx} className="h-3.5 leading-[14px] sm:h-4">
                    {lbl}
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-1">
              {columns.map((col, colIdx) => (
                <div key={colIdx} className="flex flex-col gap-1">
                  {col.map((cell) => {
                    if (cell.count < 0) {
                      return <span key={cell.date} className={`${cellSize} opacity-0`} aria-hidden="true" />;
                    }
                    const isPicked = selected?.date === cell.date;
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => setSelected(isPicked ? null : cell)}
                        title={`${cell.date}：${cell.count} 次學習`}
                        aria-label={`${cell.date} 完成 ${cell.count} 次學習`}
                        className={`${cellSize} transition-transform hover:scale-125 ${
                          isPicked ? 'scale-125' : ''
                        }`}
                        style={{
                          backgroundColor: LEVEL_VAR[cell.level],
                          border: cell.isToday || isPicked
                            ? '2px solid var(--border-color)'
                            : '1.5px solid var(--border-dashed)',
                          boxShadow: cell.isToday ? 'var(--shadow-neo-xs)' : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 圖例與點選明細 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
        {selected ? (
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-2.5 py-1 text-xs font-bold animate-pop-in"
            style={{
              background: 'var(--accent-lavender)',
              color: 'var(--accent-lavender-ink)',
              border: '1.5px solid var(--border-color)',
              boxShadow: 'var(--shadow-neo-xs)',
            }}
          >
            <span className="font-mono font-black">{selected.date}</span>
            {selected.count === 0 ? (
              <span>這天偷懶休息中</span>
            ) : (
              <>
                <span>共 {selected.count} 次</span>
                {selected.activity && (
                  <span className="text-[11px] opacity-85">
                    （單字 {selected.activity.vocabCount}・題庫{' '}
                    {selected.activity.part5Count + selected.activity.part7Count}・遊戲{' '}
                    {selected.activity.gameCount}・+{selected.activity.xp} XP）
                  </span>
                )}
              </>
            )}
          </div>
        ) : (
          <span>點擊任一格查看當日明細</span>
        )}

        <div className="flex items-center gap-1 text-[10px] font-bold">
          <span>少</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className="h-3 w-3 rounded-[4px]"
              style={{
                backgroundColor: LEVEL_VAR[lvl],
                border: '1.5px solid var(--border-color)',
              }}
              aria-hidden="true"
            />
          ))}
          <span>多</span>
        </div>
      </div>
    </div>
  );
}
