import type { UserProgress, VocabRating } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;

export function getNextIntervalDays(
  current: UserProgress | undefined,
  rating: VocabRating,
): number {
  if (rating === 'forgot') {
    return 1;
  }
  if (rating === 'fuzzy') {
    return 3;
  }
  // 秒認：首次 7 天，之後逐次倍增（上限 180 天）
  const prevInterval = current?.intervalDays ?? 0;
  if (prevInterval >= 7) {
    return Math.min(180, prevInterval * 2);
  }
  return 7;
}

export function calculateVocabReview(
  itemId: string,
  current: UserProgress | undefined,
  rating: VocabRating,
  now = Date.now(),
): UserProgress {
  const intervalDays = getNextIntervalDays(current, rating);
  const prevReps = current?.repetitions ?? 0;
  const repetitions =
    rating === 'forgot' ? 0 : rating === 'fuzzy' ? Math.max(1, prevReps) : prevReps + 1;

  return {
    itemId,
    kind: 'vocab',
    intervalDays,
    repetitions,
    nextReviewAt: now + intervalDays * DAY_MS,
    mastered: rating === 'instant',
    lastRating: rating,
    forgotCount: (current?.forgotCount ?? 0) + (rating === 'forgot' ? 1 : 0),
    reviewCount: (current?.reviewCount ?? 0) + 1,
    updatedAt: now,
  };
}

export function isVocabDue(progress: UserProgress | undefined, now = Date.now()): boolean {
  if (!progress || !progress.nextReviewAt) {
    return true;
  }
  return progress.nextReviewAt <= now;
}
