// 使用瀏覽器原生 Web Audio API 產生輕量回饋音效，完全離線零資源依賴

let audioCtx: AudioContext | null = null;
const MUTE_KEY = 'toeic_sprint_muted';

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // 忽略隱私模式儲存失敗
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined' || isSoundMuted()) return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSuccess(combo = 1): void {
  const boost = Math.min(combo - 1, 8) * 35;
  playTone(523.25 + boost, 0.11, 'triangle', 0.09, 0);
  playTone(659.25 + boost, 0.15, 'triangle', 0.09, 0.07);
}

export function playError(): void {
  playTone(220, 0.14, 'sawtooth', 0.06, 0);
  playTone(175, 0.18, 'sawtooth', 0.05, 0.08);
}

export function playCelebrate(): void {
  playTone(523.25, 0.12, 'triangle', 0.09, 0);
  playTone(659.25, 0.12, 'triangle', 0.09, 0.09);
  playTone(783.99, 0.14, 'triangle', 0.1, 0.18);
  playTone(1046.5, 0.25, 'triangle', 0.1, 0.28);
}

export function playPop(): void {
  playTone(440, 0.06, 'sine', 0.05, 0);
}
