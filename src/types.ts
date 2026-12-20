export interface VocabItem {
  id: string;
  word: string;
  pos: string;
  suffix: string;
  meaning: string;
  example: string;
}

export interface Part5Item {
  id: string;
  sentence: string;
  options: string[];
  answer: number;
  tip: string;
}

export interface Part7Question {
  q: string;
  options: string[];
  answer: number;
  evidenceText: string;
}

export type Part7DocType = 'email' | 'message' | 'ad' | 'notice';

export interface Part7Item {
  id: string;
  type: Part7DocType;
  title: string;
  content: string;
  questions: Part7Question[];
}

export type ProgressKind = 'vocab' | 'part5' | 'part7';

export type VocabRating = 'forgot' | 'fuzzy' | 'instant';

export interface UserProgress {
  itemId: string;
  kind: ProgressKind;
  updatedAt: number;
  // Vocab SM-2 fields
  intervalDays?: number;
  repetitions?: number;
  nextReviewAt?: number;
  mastered?: boolean;
  lastRating?: VocabRating;
  forgotCount?: number;
  reviewCount?: number;
  // Quiz fields (Part 5 / Part 7)
  attempts?: number;
  correctCount?: number;
  lastCorrect?: boolean;
  lastSelected?: number;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD (local)
  vocabCount: number;
  part5Count: number;
  part7Count: number;
  gameCount: number;
  correctCount: number;
  totalAnswered: number;
  xp: number;
  updatedAt: number;
}

export type MiniGameId = 'match' | 'speed' | 'suffix';

export interface GameBestScore {
  gameId: MiniGameId;
  bestScore: number;
  bestCombo: number;
  plays: number;
  updatedAt: number;
}

export interface MergeSummary {
  totalReceived: number;
  addedFromRemote: number;
  updatedFromRemote: number;
  keptLocal: number;
  totalAfterMerge: number;
  mergedActivityDays?: number;
}

export interface BackupPayload {
  version: 1 | 2;
  exportedAt: number;
  userProgress: UserProgress[];
  dailyActivity?: DailyActivity[];
  gameScores?: GameBestScore[];
}

export type AppTab = 'dashboard' | 'vocab' | 'games' | 'practice' | 'stats' | 'sync';
export type PracticeMode = 'part5' | 'part7';
