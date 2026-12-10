/**
 * 효과음: 음원 파일 없이 Web Audio로 즉석 합성한다.
 * 첫 클릭(사용자 제스처) 이후에 AudioContext가 만들어진다.
 */
export type SoundName =
  | "tap" | "step" | "select" | "pickup" | "press" | "wrong"
  | "unlock" | "locked" | "paper" | "beep" | "door" | "win" | "water" | "type"
  | "gear" | "bell";

import { store } from "./storage";
import { buzz } from "./settings";

const MUTE_KEY = "roomEscape:muted";
let ctx: AudioContext | null = null;
let muted = store.get(MUTE_KEY) === "1";

function audio(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** 배경음악(music.ts)도 같은 오디오를 쓴다 */
export const audioContext = audio;

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  at?: number;      // 시작 지연(초)
  slideTo?: number; // 끝 주파수
}

function tone(freq: number, dur: number, { type = "sine", gain = 0.2, at = 0, slideTo }: ToneOpts = {}) {
  const a = audio();
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, { gain = 0.15, at = 0, filter = 1200, q = 1 } = {}) {
  const a = audio();
  const t = a.currentTime + at;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = filter;
  bp.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
}

const sounds: Record<SoundName, () => void> = {
  tap: () => tone(520, 0.06, { type: "triangle", gain: 0.08 }),
  step: () => noise(0.18, { gain: 0.12, filter: 400 }),
  select: () => tone(660, 0.08, { type: "triangle", gain: 0.1 }),
  pickup: () => {
    [660, 880, 1320].forEach((f, i) => tone(f, 0.14, { type: "triangle", gain: 0.14, at: i * 0.07 }));
  },
  press: () => {
    noise(0.08, { gain: 0.2, filter: 300 });
    tone(140, 0.12, { type: "sine", gain: 0.2, slideTo: 90 });
  },
  wrong: () => {
    tone(220, 0.15, { type: "square", gain: 0.08 });
    tone(165, 0.25, { type: "square", gain: 0.08, at: 0.14 });
  },
  unlock: () => {
    noise(0.05, { gain: 0.3, filter: 3000, q: 4 });
    noise(0.07, { gain: 0.3, filter: 2200, q: 4, at: 0.09 });
    tone(880, 0.3, { type: "sine", gain: 0.08, at: 0.12 });
  },
  locked: () => {
    for (let i = 0; i < 3; i++) noise(0.04, { gain: 0.22, filter: 1800, q: 3, at: i * 0.06 });
  },
  paper: () => noise(0.25, { gain: 0.1, filter: 4000, q: 0.5 }),
  beep: () => tone(1200, 0.07, { type: "square", gain: 0.05 }),
  door: () => {
    tone(90, 0.9, { type: "sawtooth", gain: 0.05, slideTo: 140 });
    noise(0.9, { gain: 0.06, filter: 600 });
  },
  type: () => tone(1500 + Math.random() * 300, 0.025, { type: "square", gain: 0.02 }),
  water: () => {
    noise(0.9, { gain: 0.12, filter: 2500, q: 0.4 });
    noise(0.9, { gain: 0.08, filter: 900, q: 0.7, at: 0.05 });
  },
  gear: () => {
    for (let i = 0; i < 4; i++) noise(0.05, { gain: 0.18, filter: 900 + i * 300, q: 5, at: i * 0.09 });
    tone(70, 0.4, { type: "sawtooth", gain: 0.04 });
  },
  bell: () => {
    [0, 1.1, 2.2].forEach((at) => {
      tone(392, 1.6, { type: "sine", gain: 0.18, at });
      tone(784, 1.0, { type: "sine", gain: 0.06, at });
      tone(1176, 0.6, { type: "sine", gain: 0.03, at });
    });
  },
  win: () => {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => tone(f, i === notes.length - 1 ? 0.6 : 0.18, { type: "triangle", gain: 0.15, at: 0.5 + i * 0.13 }));
  },
};

/** 소리와 함께 오는 손맛 (진동) */
const HAPTIC: Partial<Record<SoundName, number | number[]>> = {
  tap: 6, press: 15, select: 8, pickup: [12, 30, 12], wrong: [40, 50, 40], unlock: [20, 40, 70], door: 60, win: [30, 60, 30, 60, 90], gear: 10,
};

export function play(name: SoundName) {
  const h = HAPTIC[name];
  if (h) buzz(h);
  if (muted) return;
  try {
    sounds[name]();
  } catch {
    /* 오디오를 쓸 수 없는 환경이면 조용히 무시 */
  }
}

export function isMuted() {
  return muted;
}

const muteListeners: (() => void)[] = [];
/** 음소거가 바뀔 때 (배경음악이 따라 멈추게) */
export function onMuteChange(fn: () => void) {
  muteListeners.push(fn);
}

export function toggleMute() {
  muted = !muted;
  store.set(MUTE_KEY, muted ? "1" : "0");
  muteListeners.forEach((fn) => fn());
  return muted;
}

/** 음 이름 → 주파수 (4옥타브 도~시, 높은 도) */
export const NOTE_FREQ: Record<string, number> = {
  do: 261.63, re: 293.66, mi: 329.63, fa: 349.23, sol: 392.0, la: 440.0, si: 493.88, do2: 523.25,
};

/** 오르골·피아노 음 하나. style 이 "box" 면 맑고 짧은 오르골 소리 */
export function playNote(note: string, at = 0, style: "piano" | "box" = "piano") {
  if (muted) return;
  const f = NOTE_FREQ[note];
  if (!f) return;
  try {
    if (style === "box") {
      tone(f * 2, 0.7, { type: "sine", gain: 0.14, at });
      tone(f * 4, 0.25, { type: "sine", gain: 0.04, at });
    } else {
      tone(f, 0.9, { type: "triangle", gain: 0.2, at });
      tone(f * 2, 0.4, { type: "sine", gain: 0.05, at });
    }
  } catch {
    /* 무시 */
  }
}
