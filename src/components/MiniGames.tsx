import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Gamepad2,
  Heart,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isVocabDue } from '../lib/sm2';
import { type GlossDict } from '../lib/glossEngine';
import {
  isSoundMuted,
  playCelebrate,
  playError,
  playPop,
  playSuccess,
  setSoundMuted,
} from '../lib/sound';
import { isSpeechSupported, speakEnglish } from '../lib/speech';
import { GlossSentence } from './GlossSentence';
import type { GameBestScore, MiniGameId, UserProgress, VocabItem } from '../types';

export interface GameFinishPayload {
  gameId: MiniGameId;
  score: number;
  bestCombo: number;
  answered: number;
  correct: number;
  xp: number;
  wrongItems: VocabItem[];
}

interface MiniGamesProps {
  vocab: VocabItem[];
  glossDict: GlossDict;
  progressMap: Map<string, UserProgress>;
  gameScores: Map<MiniGameId, GameBestScore>;
  onGameFinish: (payload: GameFinishPayload) => Promise<void>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shortMeaning(meaning: string): string {
  return meaning.split(/[；;]/)[0].trim();
}

function normalizePos(pos: string): 'n.' | 'v.' | 'adj.' | 'adv.' | null {
  const clean = pos.trim().toLowerCase();
  if (clean.startsWith('n')) return 'n.';
  if (clean.startsWith('v')) return 'v.';
  if (clean.startsWith('adj')) return 'adj.';
  if (clean.startsWith('adv')) return 'adv.';
  return null;
}

const POS_OPTIONS: { key: 'n.' | 'v.' | 'adj.' | 'adv.'; label: string; hint: string; bgVar: string }[] = [
  { key: 'n.', label: '名詞 n.', hint: '-tion / -ment', bgVar: 'var(--accent-aqua)' },
  { key: 'v.', label: '動詞 v.', hint: '動作 / 行為', bgVar: 'var(--ok-bg)' },
  { key: 'adj.', label: '形容詞 adj.', hint: '-ful / -ive / -al', bgVar: 'var(--warn-bg)' },
  { key: 'adv.', label: '副詞 adv.', hint: '-ly 修飾動/形', bgVar: 'var(--accent-pink)' },
];

export function MiniGames({
  vocab,
  glossDict,
  progressMap,
  gameScores,
  onGameFinish,
}: MiniGamesProps) {
  const [activeGame, setActiveGame] = useState<MiniGameId | null>(null);
  const [poolMode, setPoolMode] = useState<'priority' | 'all'>('priority');
  const [muted, setMuted] = useState<boolean>(isSoundMuted);
  const [result, setResult] = useState<(GameFinishPayload & { isNewRecord: boolean }) | null>(null);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const gamePool = useMemo(() => {
    if (poolMode === 'all') return shuffle(vocab);
    const now = Date.now();
    const priority = vocab.filter((v) => {
      const p = progressMap.get(v.id);
      return p?.lastRating === 'forgot' || p?.lastRating === 'fuzzy' || isVocabDue(p, now);
    });
    if (priority.length >= 24) return shuffle(priority);
    const priorityIds = new Set(priority.map((v) => v.id));
    const rest = shuffle(vocab.filter((v) => !priorityIds.has(v.id)));
    return [...shuffle(priority), ...rest.slice(0, 40 - priority.length)];
  }, [vocab, progressMap, poolMode]);

  const handleComplete = useCallback(
    async (payload: GameFinishPayload) => {
      const prevBest = gameScores.get(payload.gameId)?.bestScore ?? 0;
      const isNewRecord = payload.score > prevBest && payload.score > 0;
      await onGameFinish(payload);
      playCelebrate();
      setResult({ ...payload, isNewRecord });
    },
    [gameScores, onGameFinish],
  );

  // 結算畫面
  if (result) {
    const accuracy = result.answered > 0 ? Math.round((result.correct / result.answered) * 100) : 0;
    const uniqueWrong = Array.from(new Map(result.wrongItems.map((w) => [w.id, w])).values());

    return (
      <div className="space-y-4 animate-pop-in">
        <div className="neo-card p-6 text-center">
          {result.isNewRecord && (
            <span
              className="neo-pill mb-2 px-3 py-1 text-xs"
              style={{ background: 'var(--warn-bg)', color: '#3A2033' }}
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              打破個人最高紀錄！
            </span>
          )}
          <h2 className="text-xl font-black">✦ 本局結算</h2>
          <p
            className="mx-auto mt-2 inline-block rounded-2xl px-6 py-2 font-mono text-4xl font-black"
            style={{
              background: 'var(--accent-grad)',
              color: 'var(--grad-ink)',
              border: '2.5px solid var(--border-color)',
              boxShadow: 'var(--shadow-neo-sm)',
            }}
          >
            {result.score}
          </p>
          <p className="mt-2 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
            獲得 +{result.xp} XP・已點亮今日活躍熱力圖！
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="neo-card-soft p-2.5">
              <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>正確率</p>
              <p className="mt-0.5 font-mono text-lg font-black">{accuracy}%</p>
            </div>
            <div className="neo-card-soft p-2.5">
              <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>最高連擊</p>
              <p className="mt-0.5 font-mono text-lg font-black">{result.bestCombo}x</p>
            </div>
            <div className="neo-card-soft p-2.5">
              <p className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>答對題數</p>
              <p className="mt-0.5 font-mono text-lg font-black">
                {result.correct}/{result.answered}
              </p>
            </div>
          </div>

          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setActiveGame(null);
              }}
              className="neo-btn flex min-h-[46px] flex-1 items-center justify-center gap-1.5 px-4 text-sm"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              回遊樂場
            </button>
            <button
              type="button"
              onClick={() => {
                const replay = result.gameId;
                setResult(null);
                setActiveGame(replay);
              }}
              className="neo-btn neo-btn-grad flex min-h-[46px] flex-1 items-center justify-center gap-1.5 px-4 text-sm"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              再來一局
            </button>
          </div>
        </div>

        {uniqueWrong.length > 0 && (
          <section className="neo-card p-4">
            <h3 className="text-sm font-black" style={{ color: 'var(--danger-ink)' }}>
              本局失誤單字回顧（{uniqueWrong.length} 個）
            </h3>
            <div className="mt-3 space-y-2">
              {uniqueWrong.map((item) => (
                <div
                  key={item.id}
                  className="neo-card-soft flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span lang="en" className="font-black">
                        {item.word}
                      </span>
                      <span className="neo-pill px-1.5 py-0 text-[10px]">{item.pos}</span>
                    </div>
                    <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
                      {item.meaning}
                    </p>
                  </div>
                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={() => speakEnglish(item.word)}
                      aria-label={`發音 ${item.word}`}
                      className="neo-btn flex h-9 w-9 shrink-0 items-center justify-center p-0"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (activeGame === 'match') {
    return (
      <MatchBlitzGame
        pool={gamePool}
        onExit={() => setActiveGame(null)}
        onFinish={handleComplete}
      />
    );
  }
  if (activeGame === 'speed') {
    return (
      <SpeedQuizGame
        pool={gamePool}
        allVocab={vocab}
        glossDict={glossDict}
        onExit={() => setActiveGame(null)}
        onFinish={handleComplete}
      />
    );
  }
  if (activeGame === 'suffix') {
    return (
      <SuffixSniperGame
        pool={gamePool}
        glossDict={glossDict}
        onExit={() => setActiveGame(null)}
        onFinish={handleComplete}
      />
    );
  }

  const games: {
    id: MiniGameId;
    title: string;
    subtitle: string;
    tag: string;
    duration: string;
    iconBg: string;
    Icon: typeof Sparkles;
  }[] = [
    {
      id: 'match',
      title: '詞義連連看',
      subtitle: '左英文配右中文，3 盤限時消除衝連擊，最解壓的單字速刷！',
      tag: '手感配對',
      duration: '60 秒',
      iconBg: 'var(--accent-aqua)',
      Icon: Sparkles,
    },
    {
      id: 'speed',
      title: '60 秒極速連擊',
      subtitle: '搭配「中式逐字例句」提示快速四選一，3 顆愛心挑戰 FEVER 倍率！',
      tag: '中式例句支援',
      duration: '60 秒',
      iconBg: 'var(--accent-pink)',
      Icon: Flame,
    },
    {
      id: 'suffix',
      title: '字尾神射手',
      subtitle: '看單字字尾與中式挖空句，秒判名詞／動詞／形容詞／副詞，直衝 Part 5！',
      tag: 'Part 5 必殺',
      duration: '45 秒',
      iconBg: 'var(--warn-bg)',
      Icon: Target,
    },
  ];

  return (
    <div className="space-y-4 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black">
            <Gamepad2 className="h-5 w-5" aria-hidden="true" />
            懶人複習遊樂場
          </h1>
          <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            邊玩邊把多益單字刻進反射神經，每局都算熱力圖
          </p>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? '開啟音效' : '靜音'}
          className="neo-btn flex h-10 w-10 items-center justify-center p-0"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* 出題範圍切換 */}
      <div className="neo-card-soft flex items-center justify-between px-3.5 py-2">
        <span className="text-xs font-black">出題範圍</span>
        <div className="flex gap-1 text-xs">
          <button
            type="button"
            onClick={() => setPoolMode('priority')}
            className={`rounded-lg px-3 py-1 font-black transition ${
              poolMode === 'priority' ? 'neo-btn neo-btn-pink' : ''
            }`}
            style={poolMode === 'priority' ? undefined : { color: 'var(--ink-muted)' }}
          >
            優先弱字／待複習
          </button>
          <button
            type="button"
            onClick={() => setPoolMode('all')}
            className={`rounded-lg px-3 py-1 font-black transition ${
              poolMode === 'all' ? 'neo-btn neo-btn-grad' : ''
            }`}
            style={poolMode === 'all' ? undefined : { color: 'var(--ink-muted)' }}
          >
            全 600 字隨機
          </button>
        </div>
      </div>

      {/* 遊戲列表 */}
      <div className="space-y-3">
        {games.map(({ id, title, subtitle, tag, duration, iconBg, Icon }) => {
          const rec = gameScores.get(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                playPop();
                setActiveGame(id);
              }}
              className="neo-btn w-full rounded-[22px] p-4 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                    style={{
                      background: iconBg,
                      color: '#3A2033',
                      border: '2px solid var(--border-color)',
                      boxShadow: 'var(--shadow-neo-xs)',
                    }}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-base font-black">{title}</h2>
                      <span
                        className="neo-pill px-2 py-0.5 text-[10px]"
                        style={{ background: 'var(--accent-lavender)', color: 'var(--accent-lavender-ink)' }}
                      >
                        {tag}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                      {subtitle}
                    </p>
                  </div>
                </div>
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: 'var(--accent-grad)',
                    color: 'var(--grad-ink)',
                    border: '2px solid var(--border-color)',
                    boxShadow: 'var(--shadow-neo-xs)',
                  }}
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                </span>
              </div>

              <div className="neo-divider mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
                  <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                  {duration}
                </span>
                <span className="font-mono font-black">
                  {rec ? `最高 ${rec.bestScore} 分・最佳 ${rec.bestCombo}x 連擊` : '尚未留下紀錄'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ======================== 遊戲 1：詞義連連看 ======================== */

function MatchBlitzGame({
  pool,
  onExit,
  onFinish,
}: {
  pool: VocabItem[];
  onExit: () => void;
  onFinish: (payload: GameFinishPayload) => Promise<void>;
}) {
  const TOTAL_ROUNDS = 3;
  const PAIRS_PER_ROUND = 5;

  const [round, setRound] = useState(1);
  const [timeLeft, setTimeLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<{ left: string; right: string } | null>(null);

  const statsRef = useRef({ answered: 0, correct: 0, wrongItems: [] as VocabItem[], finished: false });

  const roundPairs = useMemo(() => {
    const start = (round - 1) * PAIRS_PER_ROUND;
    const slice = pool.slice(start, start + PAIRS_PER_ROUND);
    const items = slice.length >= PAIRS_PER_ROUND ? slice : shuffle(pool).slice(0, PAIRS_PER_ROUND);
    return {
      left: shuffle(items),
      right: shuffle(items),
      byId: new Map(items.map((it) => [it.id, it])),
    };
  }, [pool, round]);

  const finishNow = useCallback(
    (finalScore: number, finalBestCombo: number, bonusTime: number) => {
      if (statsRef.current.finished) return;
      statsRef.current.finished = true;
      const totalScore = finalScore + bonusTime * 5;
      void onFinish({
        gameId: 'match',
        score: totalScore,
        bestCombo: finalBestCombo,
        answered: statsRef.current.answered,
        correct: statsRef.current.correct,
        xp: Math.max(15, Math.round(statsRef.current.correct * 3 + bonusTime * 0.5)),
        wrongItems: statsRef.current.wrongItems,
      });
    },
    [onFinish],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (timeLeft === 0) finishNow(score, bestCombo, 0);
  }, [timeLeft, score, bestCombo, finishNow]);

  const checkPair = (leftId: string, rightId: string) => {
    statsRef.current.answered += 1;
    if (leftId === rightId) {
      const nextCombo = combo + 1;
      const nextBest = Math.max(bestCombo, nextCombo);
      const gain = 20 + Math.min(nextCombo, 8) * 5;
      const nextScore = score + gain;
      const nextMatched = new Set(matchedIds);
      nextMatched.add(leftId);

      statsRef.current.correct += 1;
      playSuccess(nextCombo);
      setCombo(nextCombo);
      setBestCombo(nextBest);
      setScore(nextScore);
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);

      if (nextMatched.size >= roundPairs.left.length) {
        if (round >= TOTAL_ROUNDS) {
          window.setTimeout(() => finishNow(nextScore, nextBest, timeLeft), 320);
        } else {
          window.setTimeout(() => {
            setRound((r) => r + 1);
            setMatchedIds(new Set());
          }, 360);
        }
      }
    } else {
      playError();
      const wrongVocab = roundPairs.byId.get(leftId);
      if (wrongVocab) statsRef.current.wrongItems.push(wrongVocab);
      setCombo(0);
      setWrongFlash({ left: leftId, right: rightId });
      window.setTimeout(() => {
        setWrongFlash(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 340);
    }
  };

  const pickLeft = (id: string) => {
    if (matchedIds.has(id) || wrongFlash) return;
    playPop();
    setSelectedLeft(id);
    if (selectedRight) checkPair(id, selectedRight);
  };

  const pickRight = (id: string) => {
    if (matchedIds.has(id) || wrongFlash) return;
    playPop();
    setSelectedRight(id);
    if (selectedLeft) checkPair(selectedLeft, id);
  };

  return (
    <div className="space-y-3.5 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="neo-btn inline-flex items-center gap-1 px-3 py-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          離開
        </button>

        <div className="flex items-center gap-1.5 text-xs font-black">
          <span className="neo-pill px-2.5 py-1">
            第 {round}/{TOTAL_ROUNDS} 盤
          </span>
          <span
            className="neo-pill px-2.5 py-1 font-mono"
            style={timeLeft <= 10 ? { background: 'var(--danger-bg)', color: 'var(--danger-ink)' } : undefined}
          >
            ⏱ {timeLeft}s
          </span>
          <span className="neo-pill px-2.5 py-1 font-mono" style={{ background: 'var(--warn-bg)', color: '#3A2033' }}>
            {score} 分
          </span>
        </div>
      </div>

      <div className="neo-card-soft flex items-center justify-between px-3.5 py-2 text-xs font-bold">
        <span style={{ color: 'var(--ink-muted)' }}>左點英文、右點對應中文消除</span>
        <span className="font-mono font-black">
          {combo >= 2 ? `🔥 ${combo}x COMBO` : '準備連擊'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2.5">
          {roundPairs.left.map((item) => {
            const done = matchedIds.has(item.id);
            const active = selectedLeft === item.id;
            const bad = wrongFlash?.left === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={done}
                onClick={() => pickLeft(item.id)}
                className={`neo-btn flex min-h-[58px] w-full flex-col items-center justify-center rounded-2xl px-2.5 py-2 text-center ${
                  done ? 'animate-match-done neo-btn-mint' : bad ? 'animate-shake neo-btn-danger' : active ? 'neo-btn-grad' : ''
                }`}
              >
                <span lang="en" className="text-sm font-black sm:text-base">
                  {item.word}
                </span>
                <span className="text-[10px] font-bold opacity-75">{item.pos}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {roundPairs.right.map((item) => {
            const done = matchedIds.has(item.id);
            const active = selectedRight === item.id;
            const bad = wrongFlash?.right === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={done}
                onClick={() => pickRight(item.id)}
                className={`neo-btn flex min-h-[58px] w-full items-center justify-center rounded-2xl px-2.5 py-2 text-center text-sm font-black ${
                  done ? 'animate-match-done neo-btn-mint' : bad ? 'animate-shake neo-btn-danger' : active ? 'neo-btn-pink' : ''
                }`}
              >
                {shortMeaning(item.meaning)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ======================== 遊戲 2：60 秒極速連擊 ======================== */

function SpeedQuizGame({
  pool,
  allVocab,
  glossDict,
  onExit,
  onFinish,
}: {
  pool: VocabItem[];
  allVocab: VocabItem[];
  glossDict: GlossDict;
  onExit: () => void;
  onFinish: (payload: GameFinishPayload) => Promise<void>;
}) {
  const [timeLeft, setTimeLeft] = useState(60);
  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [feedback, setFeedback] = useState<{ pickedId: string; correctId: string } | null>(null);

  const statsRef = useRef({ answered: 0, correct: 0, wrongItems: [] as VocabItem[], finished: false });

  const questionOrder = useMemo(() => shuffle(pool), [pool]);
  const current = questionOrder[qIndex % questionOrder.length];

  const options = useMemo(() => {
    if (!current) return [];
    const distractors = shuffle(allVocab.filter((v) => v.id !== current.id)).slice(0, 3);
    return shuffle([current, ...distractors]);
  }, [current, allVocab]);

  const finishNow = useCallback(
    (finalScore: number, finalBestCombo: number) => {
      if (statsRef.current.finished) return;
      statsRef.current.finished = true;
      void onFinish({
        gameId: 'speed',
        score: finalScore,
        bestCombo: finalBestCombo,
        answered: statsRef.current.answered,
        correct: statsRef.current.correct,
        xp: Math.max(12, statsRef.current.correct * 4),
        wrongItems: statsRef.current.wrongItems,
      });
    },
    [onFinish],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (timeLeft === 0 || hearts <= 0) finishNow(score, bestCombo);
  }, [timeLeft, hearts, score, bestCombo, finishNow]);

  if (!current) return null;

  const multiplier = combo >= 8 ? 4 : combo >= 5 ? 3 : combo >= 2 ? 2 : 1;

  const handleAnswer = (picked: VocabItem) => {
    if (feedback) return;
    statsRef.current.answered += 1;
    const isRight = picked.id === current.id;
    setFeedback({ pickedId: picked.id, correctId: current.id });

    if (isRight) {
      statsRef.current.correct += 1;
      const nextCombo = combo + 1;
      const nextBest = Math.max(bestCombo, nextCombo);
      const nextScore = score + 15 * multiplier;
      playSuccess(nextCombo);
      setCombo(nextCombo);
      setBestCombo(nextBest);
      setScore(nextScore);
      window.setTimeout(() => {
        setFeedback(null);
        setQIndex((i) => i + 1);
      }, 280);
    } else {
      playError();
      statsRef.current.wrongItems.push(current);
      setCombo(0);
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      window.setTimeout(() => {
        setFeedback(null);
        if (nextHearts > 0) setQIndex((i) => i + 1);
      }, 720);
    }
  };

  return (
    <div className="space-y-4 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="neo-btn inline-flex items-center gap-1 px-3 py-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          離開
        </button>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5" aria-label={`剩餘 ${hearts} 顆愛心`}>
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className="h-4 w-4"
                style={{
                  fill: i < hearts ? 'var(--danger-solid)' : 'transparent',
                  color: i < hearts ? 'var(--border-color)' : 'var(--ink-subtle)',
                }}
              />
            ))}
          </div>
          <span
            className="neo-pill px-2.5 py-1 font-mono text-xs"
            style={timeLeft <= 10 ? { background: 'var(--danger-bg)', color: 'var(--danger-ink)' } : undefined}
          >
            ⏱ {timeLeft}s
          </span>
          <span className="neo-pill px-2.5 py-1 font-mono text-xs" style={{ background: 'var(--warn-bg)', color: '#3A2033' }}>
            {score}
          </span>
        </div>
      </div>

      <div className="neo-card p-5 text-center">
        <div className="flex items-center justify-between">
          <span
            className="neo-pill px-2.5 py-0.5 text-[11px]"
            style={{ background: multiplier > 1 ? 'var(--accent-pink)' : 'var(--accent-lavender)', color: multiplier > 1 ? '#3A2033' : 'var(--accent-lavender-ink)' }}
          >
            {multiplier > 1 ? `🔥 FEVER x${multiplier}（${combo} 連擊）` : `第 ${qIndex + 1} 題`}
          </span>
          {isSpeechSupported() && (
            <button
              type="button"
              onClick={() => speakEnglish(current.word)}
              className="neo-btn flex h-8 w-8 items-center justify-center p-0"
              aria-label={`發音 ${current.word}`}
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <p lang="en" className="mt-4 text-3xl font-black sm:text-4xl">
          {current.word}
        </p>
        <p className="mt-1 text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
          {current.pos}
        </p>

        <div className="neo-card-soft mt-4 p-3 text-left">
          <p className="text-[10px] font-black" style={{ color: 'var(--ink-muted)' }}>中式逐字語境提示</p>
          <GlossSentence
            sentence={current.example}
            targetWord={current.word}
            dict={glossDict}
            interactive={false}
            className="mt-1 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {options.map((opt) => {
          let extraClass = '';
          if (feedback) {
            if (opt.id === feedback.correctId) extraClass = 'neo-btn-mint';
            else if (opt.id === feedback.pickedId) extraClass = 'animate-shake neo-btn-danger';
            else extraClass = 'opacity-45';
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => handleAnswer(opt)}
              className={`neo-btn flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 py-3 text-base font-black ${extraClass}`}
            >
              {opt.meaning}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ======================== 遊戲 3：字尾神射手 ======================== */

function SuffixSniperGame({
  pool,
  glossDict,
  onExit,
  onFinish,
}: {
  pool: VocabItem[];
  glossDict: GlossDict;
  onExit: () => void;
  onFinish: (payload: GameFinishPayload) => Promise<void>;
}) {
  const [timeLeft, setTimeLeft] = useState(45);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [idx, setIdx] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);

  const statsRef = useRef({ answered: 0, correct: 0, wrongItems: [] as VocabItem[], finished: false });

  const eligible = useMemo(
    () => shuffle(pool.filter((v) => normalizePos(v.pos) !== null)),
    [pool],
  );
  const current = eligible[idx % Math.max(1, eligible.length)];

  const finishNow = useCallback(
    (finalScore: number, finalBestCombo: number) => {
      if (statsRef.current.finished) return;
      statsRef.current.finished = true;
      void onFinish({
        gameId: 'suffix',
        score: finalScore,
        bestCombo: finalBestCombo,
        answered: statsRef.current.answered,
        correct: statsRef.current.correct,
        xp: Math.max(12, statsRef.current.correct * 4),
        wrongItems: statsRef.current.wrongItems,
      });
    },
    [onFinish],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (timeLeft === 0) finishNow(score, bestCombo);
  }, [timeLeft, score, bestCombo, finishNow]);

  if (!current) return null;

  const targetPos = normalizePos(current.pos);
  const suffixStr = current.suffix ? current.suffix.replace(/^-/, '') : '';
  const hasSuffix = suffixStr && current.word.toLowerCase().endsWith(suffixStr.toLowerCase());
  const stem = hasSuffix ? current.word.slice(0, current.word.length - suffixStr.length) : current.word;
  const tail = hasSuffix ? current.word.slice(current.word.length - suffixStr.length) : '';

  const pickPos = (picked: 'n.' | 'v.' | 'adj.' | 'adv.') => {
    if (flash) return;
    statsRef.current.answered += 1;
    if (picked === targetPos) {
      statsRef.current.correct += 1;
      const nextCombo = combo + 1;
      const nextBest = Math.max(bestCombo, nextCombo);
      playSuccess(nextCombo);
      setCombo(nextCombo);
      setBestCombo(nextBest);
      setScore((s) => s + 20 + Math.min(nextCombo, 6) * 5);
      setFlash('ok');
      window.setTimeout(() => {
        setFlash(null);
        setIdx((i) => i + 1);
      }, 240);
    } else {
      playError();
      statsRef.current.wrongItems.push(current);
      setCombo(0);
      setFlash('bad');
      window.setTimeout(() => {
        setFlash(null);
        setIdx((i) => i + 1);
      }, 620);
    }
  };

  return (
    <div className="space-y-4 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="neo-btn inline-flex items-center gap-1 px-3 py-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          離開
        </button>

        <div className="flex items-center gap-2 font-mono text-xs font-black">
          <span
            className="neo-pill px-2.5 py-1"
            style={timeLeft <= 10 ? { background: 'var(--danger-bg)', color: 'var(--danger-ink)' } : undefined}
          >
            ⏱ {timeLeft}s
          </span>
          <span className="neo-pill px-2.5 py-1" style={{ background: 'var(--warn-bg)', color: '#3A2033' }}>
            {score} 分
          </span>
        </div>
      </div>

      <div
        className={`neo-card p-5 text-center ${flash === 'bad' ? 'animate-shake' : ''}`}
        style={
          flash === 'ok'
            ? { background: 'var(--ok-soft)' }
            : flash === 'bad'
              ? { background: 'var(--danger-bg)' }
              : undefined
        }
      >
        <p className="text-xs font-black" style={{ color: 'var(--ink-muted)' }}>
          ✦ 看字尾與語境秒判詞性！{combo >= 2 ? `（🔥 ${combo}x）` : ''}
        </p>

        <p lang="en" className="mt-4 text-4xl font-black">
          <span>{stem}</span>
          {tail && (
            <span
              className="ml-0.5 inline-block rounded-xl px-1.5"
              style={{
                background: 'var(--warn-bg)',
                color: '#3A2033',
                border: '2px solid var(--border-color)',
              }}
            >
              {tail}
            </span>
          )}
        </p>
        <p className="mt-1.5 text-sm font-bold" style={{ color: 'var(--ink-muted)' }}>
          {current.meaning}
        </p>

        <div className="neo-card-soft mt-4 p-3 text-left">
          <GlossSentence
            sentence={current.example}
            targetWord={current.word}
            dict={glossDict}
            cloze
            interactive={false}
            className="text-sm"
          />
        </div>

        {flash === 'bad' && (
          <p className="mt-3 text-xs font-black" style={{ color: 'var(--danger-ink)' }}>
            正確詞性是：{current.pos}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {POS_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            disabled={Boolean(flash)}
            onClick={() => pickPos(opt.key)}
            className="neo-btn flex min-h-[70px] flex-col items-center justify-center rounded-2xl px-3 py-3"
            style={{ background: opt.bgVar, color: '#3A2033' }}
          >
            <span className="text-base font-black">{opt.label}</span>
            <span className="mt-0.5 text-[11px] font-bold opacity-80">{opt.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
