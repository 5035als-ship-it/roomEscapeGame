/**
 * 배경음악과 환경음. 음원 파일 없이 Web Audio 로 그 자리에서 작곡·연주한다.
 *
 * 분위기(Mood)마다 조성·빠르기·화음 진행·악기·환경음이 다르다.
 * 선율은 화음에 맞춰 매번 조금씩 다르게 만들어지므로 같은 방이라도 똑같이 반복되지 않는다.
 * 분위기가 바뀌면 2초 동안 서서히 넘어간다.
 */
import { audioContext, isMuted, onMuteChange } from "./sound";
import { store } from "./storage";

export type MoodName =
  | "title" | "library" | "greenhouse" | "observatory" | "musicroom" | "clocktower"
  | "theater" | "atelier" | "alchemy" | "cabin" | "vault" | "twins"
  | "treehouse" | "train" | "postoffice" | "lighthouse" | "party" | "ending";

type Inst = "piano" | "musicbox" | "bell" | "pluck";
type Amb = "rain" | "wind" | "water" | "waves" | "birds" | "tick" | "drips" | "crackle" | "bubbles" | "creak" | "hum" | "crickets";

interface Mood {
  /** 으뜸음 (MIDI 번호, 57 = A3) */
  root: number;
  /** 음계 (반음 간격) */
  scale: number[];
  /** 화음 진행 (음계 도수, 0 = 으뜸화음). 한 마디에 하나 */
  prog: number[];
  /** 한 마디 박 수와 빠르기 (8분음표 기준이 아니라 박 기준) */
  beats: number;
  bpm: number;
  lead: Inst;
  /** 선율이 나올 확률 (8분음표마다) */
  density: number;
  /** 7화음으로 */
  seventh?: boolean;
  /** 박마다 베이스 */
  pulse?: boolean;
  pad: number;
  amb: [Amb, number][];
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];

const MOODS: Record<MoodName, Mood> = {
  title: { root: 57, scale: MINOR, prog: [0, 5, 3, 4], beats: 4, bpm: 64, lead: "piano", density: 0.32, pad: 1, amb: [["rain", 1], ["wind", 0.5]] },
  library: { root: 50, scale: MINOR, prog: [0, 3, 6, 4], beats: 4, bpm: 70, lead: "piano", density: 0.28, pad: 0.7, amb: [["rain", 0.45], ["tick", 0.5]] },
  greenhouse: { root: 53, scale: MAJOR, prog: [0, 4, 5, 3], beats: 4, bpm: 88, lead: "musicbox", density: 0.4, pad: 0.6, amb: [["birds", 1], ["water", 0.8]] },
  observatory: { root: 52, scale: LYDIAN, prog: [0, 1, 0, 4], beats: 4, bpm: 58, lead: "bell", density: 0.22, pad: 1.2, amb: [["wind", 0.6], ["crickets", 0.4]] },
  musicroom: { root: 55, scale: MINOR, prog: [0, 3, 4, 0], beats: 3, bpm: 100, lead: "musicbox", density: 0.55, pad: 0.6, amb: [["crackle", 0.8]] },
  clocktower: { root: 48, scale: MINOR, prog: [0, 5, 6, 4], beats: 4, bpm: 60, lead: "bell", density: 0.2, pad: 0.8, pulse: true, amb: [["tick", 1.2], ["wind", 0.7]] },
  theater: { root: 53, scale: HARMONIC, prog: [0, 3, 4, 0], beats: 3, bpm: 108, lead: "pluck", density: 0.42, pad: 0.6, amb: [["crackle", 0.7], ["creak", 0.4]] },
  atelier: { root: 58, scale: MAJOR, prog: [0, 5, 1, 4], beats: 4, bpm: 84, lead: "piano", density: 0.42, seventh: true, pad: 0.6, amb: [["birds", 0.35]] },
  alchemy: { root: 52, scale: HARMONIC, prog: [0, 3, 4, 0], beats: 4, bpm: 66, lead: "musicbox", density: 0.3, pad: 1, amb: [["bubbles", 1], ["hum", 0.4]] },
  cabin: { root: 57, scale: DORIAN, prog: [0, 6, 3, 4], beats: 6, bpm: 132, lead: "pluck", density: 0.38, pad: 0.5, amb: [["waves", 1], ["creak", 0.8], ["rain", 0.3]] },
  vault: { root: 54, scale: MINOR, prog: [0, 0, 5, 4], beats: 4, bpm: 76, lead: "piano", density: 0.22, pulse: true, pad: 0.9, amb: [["hum", 0.8], ["tick", 0.35]] },
  twins: { root: 60, scale: LYDIAN, prog: [0, 4, 5, 1], beats: 4, bpm: 80, lead: "musicbox", density: 0.38, seventh: true, pad: 0.8, amb: [["birds", 0.4], ["crickets", 0.4]] },
  treehouse: { root: 55, scale: MAJOR, prog: [0, 3, 4, 0], beats: 4, bpm: 96, lead: "pluck", density: 0.42, pad: 0.5, amb: [["birds", 1], ["wind", 0.4], ["creak", 0.25]] },
  train: { root: 57, scale: DORIAN, prog: [0, 3, 6, 4], beats: 4, bpm: 104, lead: "piano", density: 0.36, seventh: true, pulse: true, pad: 0.8, amb: [["hum", 0.7], ["wind", 0.5], ["tick", 0.3]] },
  postoffice: { root: 58, scale: LYDIAN, prog: [0, 4, 1, 0], beats: 3, bpm: 92, lead: "musicbox", density: 0.44, seventh: true, pad: 0.9, amb: [["wind", 0.7], ["birds", 0.4]] },
  lighthouse: { root: 52, scale: MAJOR, prog: [0, 5, 3, 4], beats: 6, bpm: 112, lead: "bell", density: 0.3, pad: 1, amb: [["waves", 1], ["wind", 0.4], ["crackle", 0.4]] },
  party: { root: 60, scale: MAJOR, prog: [0, 3, 4, 5], beats: 3, bpm: 104, lead: "musicbox", density: 0.5, seventh: true, pad: 0.7, amb: [["crackle", 0.5], ["birds", 0.3]] },
  ending: { root: 60, scale: MAJOR, prog: [0, 4, 5, 3], beats: 4, bpm: 72, lead: "piano", density: 0.45, pad: 1, amb: [["birds", 0.7]] },
};

/** 방 id → 분위기 (새 방은 여기에 추가. 없으면 title) */
const ROOM_MOOD: Record<string, MoodName> = {
  library: "library", greenhouse: "greenhouse", observatory: "observatory", musicroom: "musicroom",
  clocktower: "clocktower", theater: "theater", atelier: "atelier", alchemy: "alchemy", cabin: "cabin",
  vault: "vault", twins: "twins",
  treehouse: "treehouse", train: "train", postoffice: "postoffice", lighthouse: "lighthouse", party: "party",
};
export const moodForRoom = (roomId: string): MoodName => ROOM_MOOD[roomId] ?? "title";

const MUSIC_KEY = "roomEscape:music";
let musicOn = store.get(MUSIC_KEY) !== "0";
const MUSIC_VOL = 0.55;

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/* ───────────── 공용 소리 장치 (처음 쓸 때 만든다) ───────────── */
let bus: { a: AudioContext; master: GainNode; reverb: GainNode; noise: AudioBuffer } | null = null;

function getBus() {
  if (bus) return bus;
  const a = audioContext();
  const master = a.createGain();
  master.gain.value = 0;
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -18;
  master.connect(comp).connect(a.destination);
  // 잔향: 짧게 사라지는 잡음으로 만든 공간 울림
  const len = Math.floor(a.sampleRate * 2.8);
  const ir = a.createBuffer(2, len, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = a.createConvolver();
  conv.buffer = ir;
  const reverb = a.createGain();
  reverb.gain.value = 0.9;
  reverb.connect(conv).connect(master);
  const noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  bus = { a, master, reverb, noise };
  return bus;
}

/* ───────────── 악기 ───────────── */
function voice(out: AudioNode, wet: number, freq: number, t: number, dur: number, inst: Inst, vel = 1) {
  const { a, reverb } = getBus();
  const g = a.createGain();
  const send = a.createGain();
  send.gain.value = wet;
  g.connect(out);
  g.connect(send).connect(reverb);
  const partials: [number, number, OscillatorType][] =
    inst === "piano" ? [[1, 1, "triangle"], [2, 0.25, "sine"], [3, 0.08, "sine"]]
    : inst === "musicbox" ? [[2, 1, "sine"], [4, 0.2, "sine"], [6.01, 0.06, "sine"]]
    : inst === "bell" ? [[1, 1, "sine"], [2.76, 0.4, "sine"], [5.4, 0.15, "sine"]]
    : [[1, 1, "triangle"], [2, 0.3, "triangle"]];
  const decay = inst === "piano" ? Math.max(1.2, dur * 1.4) : inst === "bell" ? 3.2 : inst === "musicbox" ? 1.1 : 0.5;
  const peak = (inst === "piano" ? 0.11 : inst === "bell" ? 0.06 : inst === "musicbox" ? 0.07 : 0.1) * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  let node: AudioNode = g;
  if (inst === "pluck") {
    const lp = a.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.3);
    lp.connect(g);
    node = lp;
  }
  for (const [mul, amp, type] of partials) {
    const o = a.createOscillator();
    const og = a.createGain();
    o.type = type;
    o.frequency.value = freq * mul;
    og.gain.value = amp;
    o.connect(og).connect(node);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}

function padChord(out: AudioNode, freqs: number[], t: number, dur: number, level: number) {
  const { a, reverb } = getBus();
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 900;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.018 * level, t + dur * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
  lp.connect(g);
  g.connect(out);
  g.connect(reverb);
  for (const f of freqs)
    for (const det of [-7, 7]) {
      const o = a.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 1);
    }
}

function bass(out: AudioNode, freq: number, t: number, dur: number, level = 1) {
  const { a } = getBus();
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09 * level, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/* ───────────── 환경음 ───────────── */
interface Running {
  stop(): void;
}

function noiseSource(out: AudioNode, setup: (src: AudioBufferSourceNode, a: AudioContext) => AudioNode) {
  const { a, noise } = getBus();
  const src = a.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  setup(src, a).connect(out);
  src.start();
  return src;
}

function lfo(a: AudioContext, target: AudioParam, rate: number, depth: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  return o;
}

/** 일정하지 않은 간격으로 소리를 낸다 */
function every(min: number, max: number, fire: (t: number) => void): Running {
  let alive = true;
  let timer = 0;
  const loop = () => {
    if (!alive) return;
    try {
      fire(getBus().a.currentTime + 0.05);
    } catch {
      /* 무시 */
    }
    timer = window.setTimeout(loop, rand(min, max) * 1000);
  };
  timer = window.setTimeout(loop, rand(0.2, max) * 1000);
  return { stop: () => ((alive = false), clearTimeout(timer)) };
}

function blip(out: AudioNode, t: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = "sine", wet = 0) {
  const { a, reverb } = getBus();
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  if (wet) {
    const s = a.createGain();
    s.gain.value = wet;
    g.connect(s).connect(reverb);
  }
  o.start(t);
  o.stop(t + dur + 0.05);
}

function click(out: AudioNode, t: number, freq: number, gain: number, dur = 0.03) {
  const { a, noise } = getBus();
  const src = a.createBufferSource();
  src.buffer = noise;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = 6;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}

function ambience(kind: Amb, out: AudioNode, level: number): Running {
  const { a } = getBus();
  const g = a.createGain();
  g.gain.value = level;
  g.connect(out);
  const nodes: { stop(): void }[] = [];
  const keep = (n: { stop(): void }) => nodes.push(n);

  switch (kind) {
    case "rain":
      keep(noiseSource(g, (src) => {
        const hp = a.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 500;
        const lp = a.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 5000;
        const v = a.createGain();
        v.gain.value = 0.05;
        src.connect(hp).connect(lp).connect(v);
        return v;
      }));
      keep(every(0.05, 0.25, (t) => click(g, t, rand(2500, 6000), rand(0.01, 0.03), 0.02)));
      break;
    case "wind":
      keep(noiseSource(g, (src) => {
        const bp = a.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 450;
        bp.Q.value = 0.8;
        const v = a.createGain();
        v.gain.value = 0.035;
        keep(lfo(a, v.gain, 0.09, 0.025));
        keep(lfo(a, bp.frequency, 0.05, 200));
        src.connect(bp).connect(v);
        return v;
      }));
      break;
    case "water":
      keep(noiseSource(g, (src) => {
        const bp = a.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1600;
        bp.Q.value = 1.5;
        const v = a.createGain();
        v.gain.value = 0.02;
        src.connect(bp).connect(v);
        return v;
      }));
      keep(every(0.15, 0.6, (t) => blip(g, t, rand(600, 1400), rand(1500, 2400), 0.05, 0.012)));
      break;
    case "waves":
      keep(noiseSource(g, (src) => {
        const lp = a.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 700;
        keep(lfo(a, lp.frequency, 0.11, 450));
        const v = a.createGain();
        v.gain.value = 0.06;
        keep(lfo(a, v.gain, 0.11, 0.045));
        src.connect(lp).connect(v);
        return v;
      }));
      break;
    case "birds":
      keep(every(1.2, 4.5, (t) => {
        const n = Math.floor(rand(2, 5));
        const base = rand(2200, 3600);
        for (let i = 0; i < n; i++) blip(g, t + i * rand(0.08, 0.14), base, base * rand(1.2, 1.6), 0.07, 0.025, "sine", 0.3);
      }));
      break;
    case "crickets":
      keep(every(0.8, 2.6, (t) => {
        for (let i = 0; i < 3; i++) blip(g, t + i * 0.06, 4300, 4200, 0.035, 0.008);
      }));
      break;
    case "tick": {
      let tock = false;
      keep(every(1, 1, (t) => {
        click(g, t, tock ? 1900 : 2600, 0.06, 0.025);
        tock = !tock;
      }));
      break;
    }
    case "drips":
      keep(every(0.9, 3.5, (t) => blip(g, t, rand(1100, 1900), rand(500, 800), 0.12, 0.05, "sine", 1.2)));
      break;
    case "crackle":
      keep(every(0.04, 0.4, (t) => click(g, t, rand(1500, 5000), rand(0.01, 0.05), 0.008)));
      keep(noiseSource(g, (src) => {
        const bp = a.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 3000;
        const v = a.createGain();
        v.gain.value = 0.004;
        src.connect(bp).connect(v);
        return v;
      }));
      break;
    case "bubbles":
      keep(every(0.25, 1.4, (t) => blip(g, t, rand(250, 500), rand(700, 1300), 0.09, 0.03, "sine", 0.4)));
      break;
    case "creak":
      keep(every(4, 10, (t) => blip(g, t, rand(90, 120), rand(55, 75), rand(0.6, 1.1), 0.03, "sawtooth", 0.5)));
      break;
    case "hum": {
      for (const [f, v] of [[55, 0.03], [110, 0.012]] as const) {
        const o = a.createOscillator();
        const og = a.createGain();
        o.frequency.value = f;
        og.gain.value = v;
        keep(lfo(a, og.gain, 0.07, v * 0.6));
        o.connect(og).connect(g);
        o.start();
        keep(o);
      }
      break;
    }
  }
  return {
    stop() {
      for (const n of nodes) {
        try {
          n.stop();
        } catch {
          /* 이미 멈춤 */
        }
      }
      g.disconnect();
    },
  };
}

/* ───────────── 작곡·연주 ───────────── */
class Player {
  private out: GainNode;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private bar = 0;
  private lastDeg = 7;
  private ambs: Running[];

  constructor(private m: Mood) {
    const { a, master } = getBus();
    this.out = a.createGain();
    this.out.gain.setValueAtTime(0.0001, a.currentTime);
    this.out.gain.linearRampToValueAtTime(1, a.currentTime + 2.5);
    this.out.connect(master);
    this.ambs = m.amb.map(([k, lvl]) => ambience(k, this.out, lvl));
    this.nextTime = a.currentTime + 0.3;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  private note(deg: number, octave = 0) {
    const { scale, root } = this.m;
    const o = Math.floor(deg / scale.length);
    const d = ((deg % scale.length) + scale.length) % scale.length;
    return root + scale[d] + 12 * (o + octave);
  }

  private schedule() {
    const { a } = getBus();
    const eighth = 60 / this.m.bpm / 2;
    while (this.nextTime < a.currentTime + 0.4) {
      this.playStep(this.nextTime, eighth);
      this.nextTime += eighth;
      this.step++;
      if (this.step >= this.m.beats * 2) {
        this.step = 0;
        this.bar++;
      }
    }
  }

  private playStep(t: number, eighth: number) {
    const m = this.m;
    const chordDeg = m.prog[this.bar % m.prog.length];
    const chord = [0, 2, 4, ...(m.seventh ? [6] : [])].map((x) => chordDeg + x);
    const barLen = eighth * 2 * m.beats;

    if (this.step === 0) {
      // 화음 깔개와 베이스
      if (m.pad > 0) padChord(this.out, chord.map((d) => midiHz(this.note(d))), t, barLen, m.pad);
      bass(this.out, midiHz(this.note(chordDeg, -1)), t, barLen * 0.9);
    } else if (m.pulse && this.step % 2 === 0) {
      bass(this.out, midiHz(this.note(chordDeg, -1)), t, eighth * 1.6, 0.6);
    }
    // 왈츠·6/8 은 반주 화음을 박마다
    if ((m.beats === 3 || m.beats === 6) && this.step % 2 === 0 && this.step > 0) {
      const d = chord[1 + (this.step % 4 === 0 ? 1 : 0)];
      voice(this.out, 0.2, midiHz(this.note(d)), t, eighth, m.lead === "pluck" ? "pluck" : "musicbox", 0.45);
    }

    // 선율: 강박엔 화음음, 사이엔 음계를 따라 걷는다. 마디 끝은 잠깐 쉰다
    const strong = this.step % 2 === 0;
    const lastStep = this.step >= m.beats * 2 - 1;
    const p = m.density * (strong ? 1.3 : 0.7) * (lastStep ? 0.3 : 1);
    if (Math.random() < p) {
      let deg: number;
      if (strong || Math.random() < 0.4) {
        // 지금 선율에서 가까운 화음음
        const targets = chord.flatMap((d) => [d, d + 7]).map((d) => ((d % 7) + 7) % 7 + 7);
        deg = targets.sort((x, y) => Math.abs(x - this.lastDeg) - Math.abs(y - this.lastDeg))[Math.random() < 0.7 ? 0 : 1];
      } else {
        deg = this.lastDeg + pick([-1, 1, -2, 2]);
      }
      deg = Math.max(4, Math.min(12, deg));
      this.lastDeg = deg;
      const len = eighth * pick([1, 2, 2, 3]);
      voice(this.out, m.lead === "bell" ? 0.8 : 0.45, midiHz(this.note(deg)), t, len, m.lead, strong ? 1 : 0.75);
    }
  }

  stop() {
    const { a } = getBus();
    clearInterval(this.timer);
    this.out.gain.cancelScheduledValues(a.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, a.currentTime);
    this.out.gain.linearRampToValueAtTime(0.0001, a.currentTime + 2);
    setTimeout(() => {
      this.ambs.forEach((x) => x.stop());
      this.out.disconnect();
    }, 2300);
  }
}

/* ───────────── 바깥에서 쓰는 것 ───────────── */
let wanted: MoodName | null = null;
let playing: { name: MoodName; player: Player } | null = null;
let unlocked = false;

function refresh() {
  const should = musicOn && !isMuted() && unlocked && wanted;
  if (!should) {
    playing?.player.stop();
    playing = null;
    return;
  }
  if (playing?.name === wanted) return;
  try {
    const { a, master } = getBus();
    master.gain.setTargetAtTime(MUSIC_VOL, a.currentTime, 0.5);
    playing?.player.stop();
    playing = { name: wanted!, player: new Player(MOODS[wanted!]) };
  } catch (err) {
    console.warn("배경음악을 재생하지 못했습니다", err);
  }
}

/** 이 분위기의 음악을 튼다 (null 이면 멈춤). 브라우저 정책상 첫 클릭 뒤부터 소리가 난다 */
export function setMood(name: MoodName | null) {
  wanted = name;
  refresh();
}

export function isMusicOn() {
  return musicOn;
}

export function toggleMusic() {
  musicOn = !musicOn;
  store.set(MUSIC_KEY, musicOn ? "1" : "0");
  refresh();
  return musicOn;
}

onMuteChange(refresh);

// 첫 클릭·키 입력 뒤에 오디오를 깨운다
const unlock = () => {
  if (unlocked) return;
  unlocked = true;
  try {
    void audioContext().resume();
  } catch {
    /* 무시 */
  }
  refresh();
};
for (const ev of ["pointerdown", "keydown", "touchend"]) window.addEventListener(ev, unlock, { once: true, capture: true });

// 개발 중 확인용: 지금 분위기와 음량
if (import.meta.env.DEV)
  (window as unknown as Record<string, unknown>).__music = {
    set: setMood,
    get mood() {
      return playing?.name ?? null;
    },
    level() {
      if (!bus) return 0;
      const an = bus.a.createAnalyser();
      bus.master.connect(an);
      const d = new Float32Array(an.fftSize);
      return new Promise<number>((r) =>
        setTimeout(() => {
          an.getFloatTimeDomainData(d);
          bus!.master.disconnect(an);
          r(Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length));
        }, 300),
      );
    },
  };
