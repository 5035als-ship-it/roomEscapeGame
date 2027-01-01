import type { Ctx, GameState, Room } from "../engine/types";
import { LETTERS, LOCK_COLORS, openLock } from "../engine/locks";
import { josa } from "../engine/josa";
import { toTwins } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, books, curtain, defs, dg, frame, glow, ground, hg, knob, leaf, metal, metalV, moulding, panelling, pattern, pot, rod, slab, table, tone, vg, wood } from "../engine/paint";

/**
 * 친구와 함께하기 전용 「쌍둥이 방 — 낮과 밤」.
 * 낮의 방(sun_*)과 밤의 방(moon_*) 두 칸. 가운데 벽(낮의 동쪽 = 밤의 서쪽)에
 * 기어서 건너는 작은 통로와, 두 레버를 함께 당기면 열리는 큰 문이 있다.
 * 단서는 늘 "반대편 방"에 있으니, 채팅으로 서로 알려주며 푸는 방이다.
 */

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** ① 낮·북 책상 서랍 (방향) ← 밤·북 별 커튼의 별자리 길 */
export let DIR_CODE = "URURDD";
/** ② 낮·서 새장 (색) ← 밤·동 촛불 불꽃 색, 왼쪽부터 */
export let CANDLE_COLORS = ["B", "P", "R", "G"];
/** ③ 밤·동 부엉이 시계 (번호판) ← 낮·남 「거울 속 부엉이」 그림의 시계 (거울에 비친 7:45) */
export let OWL_TIME = { h: 7, m: 45 };
export let OWL_CODE = "0745";
/** ④ 밤·동 화장대 서랍 (한글) ← 낮·북 해바라기 꼬리표 (번호 순) */
export let HANGUL_WHEEL = ["해", "달", "그", "림", "자", "별", "빛", "밤"];
export let SUNFLOWER_TAGS = [
  { n: 2, ch: "림" },
  { n: 3, ch: "자" },
  { n: 1, ch: "그" },
];
const tagWord = () => [...SUNFLOWER_TAGS].sort((a, b) => a.n - b.n).map((t) => t.ch); // 그림자
/** ⑤ 두 레버를 이 시간 안에 함께 당기면 큰 문이 열린다 (ms) */
export const PULL_MS = 4000;
/** ⑥ 낮·남 해시계 (금고 다이얼 0~11) ← 밤·남 달 시계: 오른쪽이 밝은 달은 오른쪽, 왼쪽이 밝은 달은 왼쪽 */
export let MOON_PHASES: { lit: "R" | "L"; kind: "crescent" | "gibbous"; n: number }[] = [
  { lit: "R", kind: "crescent", n: 7 },
  { lit: "L", kind: "gibbous", n: 2 },
  { lit: "R", kind: "gibbous", n: 10 },
];
const rotaryCode = () => MOON_PHASES.map((p) => [p.lit, p.n] as ["R" | "L", number]);
/** ⑦ 낮·서 서랍장 (버튼) ← 밤·동 촛불이 벽에 만든 그림자 */
export const ANIMALS = ["부엉이", "카나리아", "박쥐", "토끼", "고양이", "여우", "나비", "다람쥐"];
export let SHADOW_ANIMALS = ["박쥐", "토끼", "여우"];
/** ⑧ 밤·남 별 상자 (기호) ← 낮·서 프리즘이 바닥에 비춘 무지개 기호, 왼쪽부터 */
export const SYMBOLS = ["☀", "☾", "★", "☁", "♥", "♣"];
export let RAINBOW_CODE = ["★", "☾", "☁", "☀"];
/** ⑨ 낮·북 해 램프 (알파벳) ← 밤·동 화장대 거울에 비춘 쪽지 */
export let SUN_WORD = "DAWN";
/** 쪽지가 그 낱말을 풀어 말하는 글 */
let SUN_CLUE = "밤과 낮 사이";
/** ⑩ 낮·남 책장 스위치 ← 밤·북 야광 모빌에서 빛나는 행성 */
export const PLANETS = ["수성", "금성", "화성", "목성", "토성", "해왕성"];
export let GLOWING = ["금성", "화성", "토성"];
/** ⑪ 밤·북 달 램프 (숫자) ← 낮·남 책장 뒤 로마 숫자 */
export let ROMAN_PLAQUE = ["Ⅲ", "Ⅶ", "Ⅰ", "Ⅸ"];
export let MOON_CODE = "3719";

/** 다시 할 때 바뀌는 답 (0 = 처음 답). 별자리 길은 3×3 칸을 벗어나지 않고 스스로 겹치지 않는다 */
const VERSIONS = [
  {
    dir: DIR_CODE, candles: CANDLE_COLORS, time: OWL_TIME, owl: OWL_CODE, wheel: HANGUL_WHEEL, tags: SUNFLOWER_TAGS, moons: MOON_PHASES,
    animals: SHADOW_ANIMALS, rainbow: RAINBOW_CODE, word: SUN_WORD, clue: SUN_CLUE, planets: GLOWING, roman: ROMAN_PLAQUE, moon: MOON_CODE,
  },
  {
    dir: "RRULUR", candles: ["G", "B", "R", "P"], time: { h: 8, m: 20 }, owl: "0820",
    wheel: ["해", "달", "무", "지", "개", "별", "빛", "밤"], tags: [{ n: 3, ch: "개" }, { n: 1, ch: "무" }, { n: 2, ch: "지" }],
    moons: [{ lit: "L", kind: "gibbous", n: 4 }, { lit: "R", kind: "crescent", n: 9 }, { lit: "L", kind: "crescent", n: 1 }],
    animals: ["토끼", "부엉이", "나비"], rainbow: ["☁", "♥", "★", "☾"], word: "DUSK", clue: "낮과 밤 사이",
    planets: ["수성", "화성", "해왕성"], roman: ["Ⅵ", "Ⅱ", "Ⅷ", "Ⅴ"], moon: "6285",
  },
  {
    dir: "UURDRU", candles: ["P", "G", "B", "R"], time: { h: 10, m: 15 }, owl: "1015",
    wheel: ["해", "종", "달", "새", "별", "빛", "밤", "꽃"], tags: [{ n: 2, ch: "달" }, { n: 1, ch: "종" }, { n: 3, ch: "새" }],
    moons: [{ lit: "R", kind: "gibbous", n: 5 }, { lit: "L", kind: "crescent", n: 11 }, { lit: "R", kind: "crescent", n: 3 }],
    animals: ["부엉이", "여우", "박쥐"], rainbow: ["♣", "☀", "♥", "★"], word: "NOON", clue: "해가 가장 높이 뜬",
    planets: ["금성", "목성", "해왕성"], roman: ["Ⅷ", "Ⅳ", "Ⅰ", "Ⅴ"], moon: "8415",
  },
] satisfies { moons: typeof MOON_PHASES; [k: string]: unknown }[];

type Side = "sun" | "moon";

/* ───────────────────────── 레버 도우미 ───────────────────────── */

const pullKey = (side: Side) => (side === "sun" ? "lvSun" : "lvMoon");
const wedgeFlag = (side: Side) => (side === "sun" ? "wedgeSun" : "wedgeMoon");
const readyFlag = (side: Side) => (side === "sun" ? "sunLeverReady" : "moonLeverReady");

/**
 * 레버마다 "당겼다"는 표시와, 이 기기가 그 표시를 처음 본 시각.
 * 두 사람 기기의 시계가 몇 초씩 달라도 4초를 똑같이 재려고, 표시에 적힌 시각이 아니라 도착한 때부터 센다.
 */
const seenPull: Partial<Record<Side, { mark: string; at: number }>> = {};

/** 그 쪽 레버를 당긴 시각 (이 기기 시계 기준, 없으면 null) */
function pulledAt(s: GameState, side: Side): number | null {
  const mark = s.inputs[pullKey(side)]?.[0];
  if (!mark) return null;
  if (seenPull[side]?.mark !== mark) seenPull[side] = { mark, at: Date.now() };
  return seenPull[side]!.at;
}

/** 지금 레버가 내려가 있는가 (문이 열렸거나, 나무 조각으로 고정됐거나, 방금 당겼거나) */
export function leverDown(s: GameState, side: Side): boolean {
  if (s.flags.midDoorOpen || s.flags[wedgeFlag(side)]) return true;
  const t = pulledAt(s, side);
  return t !== null && Date.now() - t < PULL_MS;
}

const sideOf = (ctx: Ctx): Side => (ctx.el.getAttribute("data-side") === "moon" ? "moon" : "sun");

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

const GOLD = "#e6b94e";
const SILVER = "#c2cbe0";
const HONEY = "#c98d4e";
const WHITE = "#efe4cc";
const INDIGO = "#4a5cb4";

const SUN: Look = { light: "#fffbe0", lightPower: 0.46, edge: "#8a5210", edgePower: 0.3, tagBg: "#5a3a10", tagFg: "#fff4d6", tagY: 34 };

/** 낮의 방: 노란 꽃무늬 벽지, 흰 나무 벽판, 밝은 마루 */
function sunWall(label: string, inner: string) {
  const flowers = pattern("tsPaper", 88, 92, `<rect width="88" height="92" fill="#f6cf5a"/><rect width="44" height="92" fill="#fadb76"/><path d="M0 0V92M44 0V92" stroke="#fff3c0" stroke-width="1.6"/>${[[22, 24], [66, 70]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0 4Q4 14 0 22M0 14Q8 10 11 15Q4 20 0 16M0 18Q-8 14 -11 19Q-4 24 0 20" fill="#9cc05a" stroke="#7a9c3e" stroke-width="1.2"/>${[0, 60, 120, 180, 240, 300].map((d) => `<ellipse cy="-7" rx="4" ry="6" fill="#fffdf2" stroke="#e8c878" stroke-width=".7" transform="rotate(${d})"/>`).join("")}<circle r="4" fill="#f2953a"/></g>`).join("")}`);
  return svg(`${sceneDefs("ts", SUN)}
    <rect width="800" height="302" fill="${flowers}"/><rect width="800" height="302" fill="${vg("#fffbe0", "#a8641a")}" opacity=".12"/>
    ${moulding(0, 26, WHITE)}${panelling(300, 102, WHITE)}
    ${boards(402, "#d9a262", 21)}
    ${objects("ts", inner)}${finish("ts", label, SUN)}`);
}

const MOON: Look = { light: "#dfe8ff", lightPower: 0.42, edge: "#070a2a", edgePower: 0.42, tagBg: "#0a0e2a", tagFg: "#e6ecff", tagY: 34 };

/** 밤의 방: 별이 뜬 남색 벽지, 푸른 나무 벽판과 마루 */
function moonWall(label: string, inner: string) {
  const s4 = (x: number, y: number, r: number, c: string) => `<path d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${c}"/>`;
  const night = pattern("tmPaper", 132, 116, `<rect width="132" height="116" fill="#3a4c9e"/><rect width="66" height="116" fill="#4154a8"/>${s4(33, 30, 9, "#ffe9a8")}${s4(99, 88, 9, "#ffe9a8")}${s4(100, 26, 5, "#cfdcff")}${s4(30, 86, 5, "#cfdcff")}${[[62, 58], [12, 58], [80, 58], [120, 60], [56, 12], [118, 110], [70, 104], [8, 8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#dfe8ff"/>`).join("")}`);
  return svg(`${sceneDefs("tm", MOON)}
    <rect width="800" height="302" fill="${night}"/><rect width="800" height="302" fill="${vg("#c8d8ff", "#0a1040")}" opacity=".16"/>
    ${moulding(0, 26, "#6a7cc8")}${panelling(300, 102, "#5a6cba")}
    ${boards(402, "#7480b8", 23)}
    ${objects("tm", inner)}${finish("tm", label, MOON)}`);
}

/** 해·달 표시 (글꼴에 기대지 않게 그림으로). 달은 ☾ 모양 */
const sunMark = (x: number, y: number, r: number, c: string) => `<g fill="${c}" stroke="${tone(c, -0.6)}" stroke-width="${Math.max(1, r * 0.09).toFixed(1)}" stroke-linejoin="round">${Array.from({ length: 8 }, (_, i) => `<path d="M${x} ${(y - r).toFixed(1)}L${(x + r * 0.2).toFixed(1)} ${(y - r * 0.64).toFixed(1)}H${(x - r * 0.2).toFixed(1)}Z" transform="rotate(${i * 45} ${x} ${y})"/>`).join("")}<circle cx="${x}" cy="${y}" r="${(r * 0.52).toFixed(1)}"/></g>`;
const moonMark = (x: number, y: number, r: number, c: string) => {
  const p = (k: number) => `${(x + r * 0.1 + r * 0.42).toFixed(1)} ${(y + k * r * 0.9).toFixed(1)}`;
  return `<path d="M${p(-1)}A${r} ${r} 0 1 0 ${p(1)}A${(r * 0.92).toFixed(1)} ${(r * 0.92).toFixed(1)} 0 0 1 ${p(-1)}Z" fill="${c}" stroke="${tone(c, -0.6)}" stroke-width="${Math.max(1, r * 0.09).toFixed(1)}" stroke-linejoin="round"/>`;
};
const mark = (side: Side, x: number, y: number, r: number, c: string) => (side === "sun" ? sunMark : moonMark)(x, y, r, c);

/** 달 모양. lit: 밝은 쪽, kind: 초승(crescent)·볼록(gibbous) */
export function moonPhaseSvg(cx: number, cy: number, r: number, lit: "R" | "L", kind: "crescent" | "gibbous") {
  const light = "#fff0b8";
  const dark = "#1b2240";
  const g = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${dark}" stroke="#8a93c8" stroke-width="2"/>
    <path d="M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx} ${cy + r} Z" fill="${light}"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${r * 0.5}" ry="${r}" fill="${kind === "gibbous" ? light : dark}"/>`;
  return lit === "R" ? g : `<g transform="translate(${2 * cx} 0) scale(-1 1)">${g}</g>`;
}

/** 시계 판 (h:m). mirror 면 좌우가 뒤집힌 모습 */
export function clockSvg(cx: number, cy: number, r: number, h: number, m: number, mirror: boolean) {
  const nums = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2;
    return `<text x="${(cx + r * 0.76 * Math.cos(a)).toFixed(1)}" y="${(cy + r * 0.76 * Math.sin(a) + r * 0.09).toFixed(1)}" font-size="${r * 0.25}" font-weight="bold" text-anchor="middle" fill="#3a2a14" font-family="serif">${i + 1}</text>`;
  }).join("");
  const ma = (m / 60) * Math.PI * 2 - Math.PI / 2;
  const ha = ((h % 12) / 12 + m / 720) * Math.PI * 2 - Math.PI / 2;
  const g = `<circle cx="${cx}" cy="${cy}" r="${r * 1.06}" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="${r * 0.03}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.95}" fill="${vg("#fffdf4", "#f2e6c6")}" stroke="#3a240c" stroke-width="${r * 0.03}"/>${nums}
    <line x1="${cx}" y1="${cy}" x2="${(cx + r * 0.45 * Math.cos(ha)).toFixed(1)}" y2="${(cy + r * 0.45 * Math.sin(ha)).toFixed(1)}" stroke="#2a1d10" stroke-width="${r * 0.08}" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${(cx + r * 0.68 * Math.cos(ma)).toFixed(1)}" y2="${(cy + r * 0.68 * Math.sin(ma)).toFixed(1)}" stroke="#2a1d10" stroke-width="${r * 0.05}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.06}" fill="#2a1d10"/>`;
  return mirror ? `<g transform="translate(${2 * cx} 0) scale(-1 1)">${g}</g>` : g;
}

/** 별자리 길: 큰 별에서 출발해 DIR_CODE 대로 이어진 점들 (격자 칸 단위) */
export function constellationPoints(): [number, number][] {
  const pts: [number, number][] = [[0, 2]];
  for (const d of DIR_CODE) {
    const [x, y] = pts[pts.length - 1];
    pts.push(d === "U" ? [x, y - 1] : d === "D" ? [x, y + 1] : d === "L" ? [x - 1, y] : [x + 1, y]);
  }
  return pts;
}

function star(cx: number, cy: number, r: number, fill: string) {
  const p = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return `<polygon points="${p}" fill="${fill}"/>`;
}

/** 그림자 동물 실루엣: [가운데 x, y, 모양] */
const SHADOW_ART: Record<string, [number, number, string]> = {
  박쥐: [40, 0, "M0 0 Q 15 -18 30 -6 Q 36 -14 40 -4 Q 44 -14 50 -6 Q 65 -18 80 0 Q 65 -4 58 6 Q 50 2 40 10 Q 30 2 22 6 Q 15 -4 0 0 Z"],
  토끼: [25, -10, "M2 40 C -6 26 6 12 22 15 C 26 8 30 7 31 8 C 26 -6 26 -20 31 -23 C 36 -20 37 -8 37 4 C 38 -8 44 -19 49 -19 C 53 -12 48 0 43 8 C 52 11 57 18 56 24 C 54 29 47 30 43 29 C 44 34 44 39 47 41 C 50 43 49 45 45 45 L 8 45 C 5 45 3 43 2 40 Z M-6 34 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 Z"],
  여우: [36, -16, "M34 51 C 33 40 34 32 38 25 C 34 21 32 16 33 11 L 30 -9 C 34 -8 39 -4 42 0 C 45 -1 48 -1 51 0 C 54 -5 58 -8 62 -9 L 61 9 C 68 13 77 17 84 20 C 86 22 84 25 81 25 C 74 26 67 27 62 28 C 64 36 64 44 63 51 Z M40 51 C 22 53 2 50 -8 36 C -15 25 -14 11 -3 2 C -4 12 1 19 9 23 C 22 28 34 34 40 42 Z"],
  부엉이: [0, 0, "M-20 -30L-10 -22Q0 -25 10 -22L20 -30Q24 -14 24 4Q24 30 6 33V37H34V42H-34V37H-6V33Q-24 30 -24 4Q-24 -14 -20 -30Z M-16 -7a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z M2 -7a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z M-11.5 -7a2.5 2.5 0 1 1 5 0a2.5 2.5 0 1 1 -5 0Z M6.5 -7a2.5 2.5 0 1 1 5 0a2.5 2.5 0 1 1 -5 0Z"],
  나비: [0, 0, "M-2 10C-4 22 -14 36 -22 28C-28 20 -24 6 -6 5C-20 6 -36 2 -36 -14C-36 -36 -8 -30 -2 -10Z M2 -10C8 -30 36 -36 36 -14C36 2 20 6 6 5C24 6 28 20 22 28C14 36 4 22 2 10Z M-3 -12Q0 -18 3 -12V24Q0 31 -3 24Z M-2 -15Q-4 -28 -13 -32L-12 -35Q-1 -30 0 -15Z M0 -15Q1 -30 12 -35L13 -32Q4 -28 2 -15Z"],
};
/** 지금 벽에 비치는 그림자 셋: [x, y, 모양]. 2D와 3D가 함께 쓴다 */
export const shadowPaths = () => SHADOW_ANIMALS.map((a, i): [number, number, string] => { const [cx, y, d] = SHADOW_ART[a]; return [[40, 135, 232][i] - cx, y, d]; });
function shadowShapes(x: number, y: number, k = 1, fill = "#05070f") {
  return `<g fill="${fill}" fill-rule="nonzero" opacity="0.75">${shadowPaths().map(([dx, dy, d]) => `<path transform="translate(${x + dx * k} ${y + dy * k}) scale(${k})" d="${d}"/>`).join("")}</g>`;
}

/** 네모난 숫자칸들 (자물쇠 창) */
const slots = (x: number, y: number, n: number, w: number, h: number, ch: string) => Array.from({ length: n }, (_, i) => `<rect x="${x + i * (w + 2)}" y="${y}" width="${w}" height="${h}" rx="2" fill="${vg("#d9c898", "#fffaea", "#d0bd8a")}" stroke="#3a240c" stroke-width="1"/><text x="${x + i * (w + 2) + w / 2}" y="${y + h * 0.76}" font-size="${h * 0.72}" font-weight="bold" text-anchor="middle" fill="#6a4a1a">${ch}</text>`).join("");

/* ───────────────────────── 낮의 방 장면 ───────────────────────── */

function sunflower(cx: number, cy: number, n: number, root: number) {
  const petals = (k: number, r: number, c: string, off: number) => Array.from({ length: 12 }, (_, i) => `<path d="M0 -8Q${6 * k} ${-r * 0.62} 0 ${-r}Q${-6 * k} ${-r * 0.62} 0 -8Z" fill="${c}" stroke="#a5660c" stroke-width="1" transform="rotate(${i * 30 + off})"/>`).join("");
  return `<path d="M${cx} ${cy + 14}Q${cx + (root - cx) * 0.2} ${cy + 90} ${root} 334" stroke="#234f16" stroke-width="9" fill="none"/><path d="M${cx} ${cy + 14}Q${cx + (root - cx) * 0.2} ${cy + 90} ${root} 334" stroke="#5fa83e" stroke-width="5.5" fill="none"/>
    ${leaf(cx + (root - cx) * 0.3, cy + 92, 34, cx < 660 ? -62 : 62, "#5fa83e", 0.36, 0.1)}
    <g transform="translate(${cx} ${cy})">${petals(1.2, 32, "#f2a81a", 15)}${petals(1.1, 27, "#ffd23e", 0)}<circle r="13.5" fill="${ball("#8a4e1e")}" stroke="#3a1c08" stroke-width="1.8"/>${[[0, 0], [5, 3], [-5, 3], [0, -6], [6, -4], [-6, -4], [0, 7]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#e0a04a"/>`).join("")}</g>
    <path d="M${cx} ${cy + 28}V${cy + 38}" stroke="#c0392b" stroke-width="2"/><path d="M${cx - 14} ${cy + 40}L${cx - 9} ${cy + 35}H${cx + 9}L${cx + 14} ${cy + 40}V${cy + 64}H${cx - 14}Z" fill="${dg("#fffdf4", "#f0e2bc")}" stroke="#6a4a14" stroke-width="1.8" stroke-linejoin="round"/>
    <text x="${cx}" y="${cy + 59}" font-size="20" font-weight="bold" text-anchor="middle" fill="#3a2408">${n}</text>`;
}

function sunNorth(s: GameState) {
  const f = s.flags;
  const OAK = "#c08a4a";
  const door = f.exitOpen
    ? `<rect x="390" y="140" width="140" height="262" fill="${vg("#5a6cc0", "#e8a0b0", "#ffd98a", "#fff6d0")}"/>${glow(460, 330, 110, "#fff3b0", 1)}<path d="M418 330a42 42 0 0 1 84 0Z" fill="#fff6c0" stroke="#ffd24e" stroke-width="3"/>${[-60, -30, 0, 30, 60].map((d) => `<path d="M460 276L464 262H456Z" fill="#ffe27a" transform="rotate(${d} 460 330)"/>`).join("")}<path d="M390 336Q430 322 470 332T530 328V402H390Z" fill="#8cc46c"/><path d="M438 402Q450 360 456 330H468Q476 362 490 402Z" fill="#f0dcae" stroke="#c9a86a" stroke-width="1.4"/>
       <path d="M390 140L364 128V416L390 402Z" fill="${hg(tone(OAK, -0.1), tone(OAK, 0.24))}" stroke="#3a2008" stroke-width="2.2"/><path d="M530 140L556 128V416L530 402Z" fill="${hg(tone(OAK, 0.24), tone(OAK, -0.1))}" stroke="#3a2008" stroke-width="2.2"/>`
    : `${wood(390, 140, 70, 262, OAK, { dir: "v", r: 0 })}${wood(460, 140, 70, 262, OAK, { dir: "v", r: 0 })}
       ${[398, 466].map((x) => `${bevel(x + 2, 152, 52, 72, tone(OAK, 0.08), 6)}${bevel(x + 2, 238, 52, 150, tone(OAK, 0.08), 6)}`).join("")}
       ${knob(452, 268, 5.5)}${knob(468, 268, 5.5)}`;
  const lampOn = (x: number, on: boolean, side: Side) => `${on ? glow(x, 104, 40, side === "sun" ? "#ffd83a" : "#bcd4ff", 1) : ""}<circle cx="${x}" cy="104" r="19" fill="${metalV(side === "sun" ? GOLD : SILVER)}" stroke="#3a2408" stroke-width="2"/><circle cx="${x}" cy="104" r="14.5" fill="${on ? (side === "sun" ? ball("#ffd23a") : ball("#a8c4ff")) : "#5a5040"}" stroke="#3a2408" stroke-width="1.4"/>${mark(side, x, 104, 9.5, on ? "#ffffff" : "#b8a878")}`;
  return sunWall("낮 · 북쪽 · 쌍둥이 문", `
    ${table(56, 294, 228, 402, HONEY, { depth: 22, thick: 14, leg: 16, apron: 0 })}${wood(84, 308, 32, 40, tone(HONEY, -0.14), { r: 0 })}${wood(224, 308, 32, 40, tone(HONEY, -0.14), { r: 0 })}
    <g data-hotspot="desk">
      ${f.deskOpen
        ? `<path d="M114 308H226L236 336H104Z" fill="${vg("#2a1608", "#6e4622")}" stroke="#3a2008" stroke-width="1.8"/>${wood(98, 332, 144, 32, tone(HONEY, 0.1), { r: 3, gloss: 0.5 })}${knob(170, 348, 6)}`
        : `${bevel(112, 309, 116, 40, tone(HONEY, 0.1), 5)}<circle cx="170" cy="329" r="16" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><circle cx="170" cy="329" r="11.5" fill="#fff6dc" stroke="#5a3e12" stroke-width="1.2"/>${[0, 90, 180, 270].map((d) => `<path d="M170 319.5l3.8 5.6h-7.6Z" fill="#c0392b" transform="rotate(${d} 170 329)"/>`).join("")}${knob(170, 329, 3)}`}
      <g transform="rotate(-6 122 262)"><rect x="92" y="236" width="58" height="46" fill="#000" opacity=".2" transform="translate(3 3)"/><rect x="92" y="236" width="58" height="46" rx="1.5" fill="#fffdf6" stroke="#8a7450" stroke-width="1.6"/><circle cx="121" cy="258" r="9" fill="#ffd23e" stroke="#e08a1a" stroke-width="2"/><path d="M121 244v-4M131 248l3 -3M135 258h5M111 248l-3 -3M107 258h-5" stroke="#e08a1a" stroke-width="2.4" stroke-linecap="round"/></g>
      <rect x="196" y="258" width="58" height="27" rx="3" fill="${vg("#5f9af0", "#2f62c0")}" stroke="#12306a" stroke-width="1.8"/>${[["#e84a3a", 202], ["#ffb52e", 212], ["#4fbe5a", 222], ["#a05ae0", 232], ["#ff7ab0", 242]].map(([c, x]) => `<path d="M${x} 260V246L${+x + 3.5} 239L${+x + 7} 246V260Z" fill="${c}" stroke="${tone(c as string, -0.5)}" stroke-width="1.2" stroke-linejoin="round"/>`).join("")}<rect x="196" y="260" width="58" height="25" rx="3" fill="${vg("#5f9af0", "#2f62c0")}" stroke="#12306a" stroke-width="1.8"/>${sunMark(225, 272.5, 8, "#ffe27a")}
    </g>
    <g data-hotspot="sunLamp">
      ${f.sunFinal ? glow(336, 206, 96, "#ffd83a", 1) : ""}
      <rect x="331" y="230" width="10" height="26" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
      ${Array.from({ length: 12 }, (_, i) => `<path d="M336 170L342 184H330Z" fill="${f.sunFinal ? "#ffc02e" : "#e0b45a"}" stroke="#7a5212" stroke-width="1.4" stroke-linejoin="round" transform="rotate(${i * 30} 336 206)"/>`).join("")}
      <circle cx="336" cy="206" r="22" fill="${f.sunFinal ? ball("#ffe04e") : ball("#e6cf92")}" stroke="#7a5212" stroke-width="2.2"/><circle cx="329" cy="203" r="2.4" fill="#5a3206"/><circle cx="343" cy="203" r="2.4" fill="#5a3206"/><path d="M328 211Q336 218 344 211" fill="none" stroke="#5a3206" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="301" y="254" width="70" height="30" rx="5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${slots(306, 259, 4, 13.5, 20, "A")}
    </g>
    ${ground(460, 402, 112)}
    <g data-hotspot="exitDoor">
      <path d="M376 402V126H544V402H530V140H390V402Z" fill="${vg(tone(HONEY, 0.3), tone(HONEY, -0.12))}" stroke="#3a2008" stroke-width="2"/><path d="M366 126H554L546 140H374Z" fill="${vg("#fff8e6", "#d9c79a")}" stroke="#5a4420" stroke-width="1.8"/>
      ${door}
      ${lampOn(428, !!f.sunFinal, "sun")}${lampOn(492, !!f.moonFinal, "moon")}
    </g>
    <g data-hotspot="sunflowers">
      ${ground(660, 402, 82)}${pot(660, 402, 126, 78, "#e0693a")}<ellipse cx="660" cy="332" rx="52" ry="7" fill="#5e3a1c"/><path d="M602 368Q630 382 660 370T718 368" fill="none" stroke="#ffe08a" stroke-width="4" stroke-linecap="round"/>
      ${[1, 0, 2].map((i) => sunflower(612 + i * 48, i === 1 ? 190 : 140, SUNFLOWER_TAGS[i].n, 640 + i * 20)).join("")}
    </g>
  `);
}

function lever(s: GameState, side: Side, x: number) {
  const ready = !!s.flags[readyFlag(side)];
  const down = leverDown(s, side);
  const c = side === "sun" ? GOLD : SILVER;
  const plate = side === "sun" ? "#b5763c" : "#6474b8";
  const hy = down ? 304 : 194;
  return `<g data-hotspot="lever" data-side="${side}">
    ${slab(x - 38, 154, 76, 214, plate, { r: 10, line: 2.6, gloss: 0.45 })}<rect x="${x - 31}" y="161" width="62" height="200" rx="6" fill="none" stroke="${tone(plate, -0.45)}" stroke-width="1.6"/>${[[-29, 164], [29, 164], [-29, 358], [29, 358]].map(([dx, y]) => knob(x + dx, y, 3, c)).join("")}
    <rect x="${x - 9}" y="176" width="18" height="140" rx="8" fill="#14100c" stroke="${c}" stroke-width="2.4"/><path d="M${x - 22} 216v52M${x - 27} 260l5 9l5 -9" stroke="#fff6dc" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
    <circle cx="${x}" cy="338" r="19" fill="${ready ? metalV(c) : "#1c140e"}" stroke="${ready ? tone(c, -0.6) : c}" stroke-width="2.4"/>${mark(side, x, 338, 12, ready ? "#fff6dc" : tone(c, -0.42))}
    <path d="M${x} ${down ? 300 : 206}L${x + 42} ${hy}" stroke="#20242c" stroke-width="15" stroke-linecap="round"/><path d="M${x} ${down ? 300 : 206}L${x + 42} ${hy}" stroke="#c2c8d4" stroke-width="9.5" stroke-linecap="round"/><path d="M${x + 2} ${down ? 297 : 203}L${x + 40} ${hy - 3}" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
    ${knob(x + 46, hy - (down ? -1 : 1), 14, "#e8483a")}
    ${s.flags[wedgeFlag(side)] ? `<path d="M${x - 12} 268H${x + 12}L${x + 3} 298H${x - 3}Z" fill="${metalV("#d9a262")}" stroke="#4a2a0c" stroke-width="2.2" stroke-linejoin="round"/>` : ""}
  </g>`;
}

/** 가운데 벽의 큰 문 (양쪽에서 같은 모양) */
function midDoor(s: GameState, side: Side) {
  const leafC = side === "sun" ? "#f0bc4a" : INDIGO;
  const trim = side === "sun" ? "#b5763c" : "#8a98dc";
  const badge = (x: number, m: Side) => `<circle cx="${x}" cy="192" r="25" fill="${metalV(m === "sun" ? GOLD : SILVER)}" stroke="${tone(leafC, -0.66)}" stroke-width="2.2"/><circle cx="${x}" cy="192" r="19.5" fill="${m === "sun" ? "#fff3c8" : "#26336e"}" stroke="${tone(leafC, -0.66)}" stroke-width="1.4"/>${mark(m, x, 192, 13.5, m === "sun" ? "#f2a01e" : "#e6ecff")}`;
  const beyond = side === "sun"
    ? `<rect x="328" y="138" width="144" height="174" fill="${vg("#3a4c9e", "#4a5cb0")}"/>${[[350, 170], [392, 160], [440, 184], [372, 216], [424, 236], [456, 158], [346, 256]].map(([x, y], i) => `<path d="M${x} ${y - 6}l1.6 4.4l4.4 1.6l-4.4 1.6l-1.6 4.4l-1.6 -4.4l-4.4 -1.6l4.4 -1.6Z" fill="${i % 2 ? "#cfdcff" : "#ffe9a8"}"/>`).join("")}<rect x="328" y="300" width="144" height="50" fill="#6a7cc8" stroke="#26336e" stroke-width="1.6"/><path d="M328 350H472V402H328Z" fill="${vg("#5a659a", "#7f8cc4")}"/>${[352, 376, 400, 424, 448].map((x) => `<path d="M${x} 350L${400 + (x - 400) * 1.5} 402" stroke="#2e3a72" stroke-width="1.6"/>`).join("")}`
    : `<rect x="328" y="138" width="144" height="174" fill="${vg("#fff3b8", "#f8d56a")}"/>${glow(400, 210, 110, "#fffbe0", 1)}<rect x="328" y="300" width="144" height="50" fill="#fbf3e0" stroke="#a88a54" stroke-width="1.6"/><path d="M328 350H472V402H328Z" fill="${vg("#c98d4e", "#e8b674")}"/>${[352, 376, 400, 424, 448].map((x) => `<path d="M${x} 350L${400 + (x - 400) * 1.5} 402" stroke="#8a5a24" stroke-width="1.6"/>`).join("")}`;
  const leafAt = (x: number, m: Side) => `${slab(x, 138, 72, 264, leafC, { r: 0, line: 2, gloss: 0.4 })}${bevel(x + 8, 146, 56, 92, leafC, 6, true, null)}${bevel(x + 8, 248, 56, 144, leafC, 6, true, null)}${badge(x + 36, m)}<path d="M${x + 36} 284L${x + 50} 320L${x + 36} 356L${x + 22} 320Z" fill="${tone(leafC, 0.3)}" stroke="${tone(leafC, -0.5)}" stroke-width="1.4"/>`;
  return `${ground(400, 402, 112)}<g data-hotspot="midDoor" data-side="${side}">
    <path d="M314 402V124H486V402H472V138H328V402Z" fill="${vg(tone(trim, 0.3), tone(trim, -0.12))}" stroke="${tone(trim, -0.66)}" stroke-width="2"/><path d="M304 122H496L488 137H312Z" fill="${vg(tone(trim, 0.5), trim)}" stroke="${tone(trim, -0.66)}" stroke-width="1.8"/>
    ${s.flags.midDoorOpen
      ? `${beyond}<path d="M328 138L296 124V416L328 402Z" fill="${hg(tone(leafC, -0.16), tone(leafC, 0.2))}" stroke="${tone(leafC, -0.66)}" stroke-width="2.2"/><path d="M472 138L504 124V416L472 402Z" fill="${hg(tone(leafC, 0.2), tone(leafC, -0.16))}" stroke="${tone(leafC, -0.66)}" stroke-width="2.2"/>${mark("sun", 312, 192, 11, "#fff3c8")}${mark("moon", 488, 192, 11, "#e6ecff")}`
      : `${leafAt(328, "sun")}${leafAt(400, "moon")}`}
  </g>`;
}

function hatch(side: Side, x: number) {
  const c = side === "sun" ? HONEY : "#7a88d0";
  const far = side === "sun" ? vg("#3a4c9e", "#5a6cba") : vg("#ffe48a", "#fff6d0");
  return `<g data-hotspot="hatch" data-side="${side}">
    ${ground(x, 402, 62, 7)}<rect x="${x - 41}" y="297" width="82" height="100" fill="#1a120a"/>
    <path d="M${x - 41} 297L${x - 25} 313V385L${x - 41} 397Z" fill="${tone(c, -0.5)}"/><path d="M${x + 41} 297L${x + 25} 313V385L${x + 41} 397Z" fill="${tone(c, -0.36)}"/><path d="M${x - 41} 297H${x + 41}L${x + 25} 313H${x - 25}Z" fill="${tone(c, -0.62)}"/><path d="M${x - 41} 397H${x + 41}L${x + 25} 385H${x - 25}Z" fill="${tone(c, -0.2)}"/>
    <rect x="${x - 25}" y="313" width="50" height="72" fill="${far}"/>${glow(x, 349, 44, side === "sun" ? "#cfdcff" : "#fffbe0", 0.9)}${mark(side === "sun" ? "moon" : "sun", x, 349, 16, side === "sun" ? "#ffe9a8" : "#f2a01e")}
    ${frame(x - 41, 297, 82, 100, 9, c)}${[[-46, 292], [46, 292], [-46, 402], [46, 402]].map(([dx, y]) => knob(x + dx, y - (y > 400 ? 1 : 0), 3, side === "sun" ? GOLD : SILVER)).join("")}
  </g>`;
}

/** 문을 사이에 둔 두 아이 사진 */
function twinsPhoto(x: number, y: number, left: string, right: string, c: string) {
  const kid = (cx: number, col: string) => `<path d="M${cx - 15} ${y + 74}Q${cx - 15} ${y + 46} ${cx} ${y + 45}Q${cx + 15} ${y + 46} ${cx + 15} ${y + 74}Z" fill="${vg(tone(col, 0.2), tone(col, -0.16))}" stroke="${tone(col, -0.62)}" stroke-width="1.6"/><circle cx="${cx}" cy="${y + 31}" r="13" fill="#f2c49a" stroke="#6a4024" stroke-width="1.5"/><path d="M${cx - 14} ${y + 32}Q${cx - 16} ${y + 14} ${cx} ${y + 14}Q${cx + 16} ${y + 14} ${cx + 14} ${y + 32}Q${cx + 8} ${y + 22} ${cx} ${y + 24}Q${cx - 8} ${y + 22} ${cx - 14} ${y + 32}Z" fill="#5a3418" stroke="#2a1408" stroke-width="1.4"/><circle cx="${cx - 4.5}" cy="${y + 32}" r="1.7" fill="#2a1408"/><circle cx="${cx + 4.5}" cy="${y + 32}" r="1.7" fill="#2a1408"/><path d="M${cx - 4.5} ${y + 37}Q${cx} ${y + 41} ${cx + 4.5} ${y + 37}" fill="none" stroke="#a8503a" stroke-width="1.6" stroke-linecap="round"/>`;
  return `<rect x="${x}" y="${y}" width="104" height="76" fill="${dg("#fffaea", "#e8d9b4")}"/>${kid(x + 24, left)}${kid(x + 80, right)}<rect x="${x + 46}" y="${y + 6}" width="12" height="70" fill="${metal(HONEY)}" stroke="#3a2008" stroke-width="1.4"/>${frame(x, y, 104, 76, 8, c)}`;
}

function sunEast(s: GameState) {
  return sunWall("낮 · 동쪽 · 가운데 벽", `
    <g data-hotspot="sunPhoto">${twinsPhoto(120, 132, "#ffc62e", "#3f52a8", HONEY)}</g>
    ${hatch("sun", 172)}
    ${midDoor(s, "sun")}
    ${lever(s, "sun", 610)}
  `);
}

/** 부엉이 (배 가운데 cx, 발치 y). k 는 크기 */
const owl = (cx: number, y: number, k: number) => `<g transform="translate(${cx} ${y}) scale(${k})"><path d="M-22 -74L-26 -96L-8 -82ZM22 -74L26 -96L8 -82Z" fill="#8a5a34" stroke="#2e1a0c" stroke-width="2" stroke-linejoin="round"/><path d="M0 -86C-28 -86 -34 -58 -32 -36Q-28 0 0 0Q28 0 32 -36C34 -58 28 -86 0 -86Z" fill="${vg("#c08a54", "#8a5a34")}" stroke="#2e1a0c" stroke-width="2.2"/><path d="M0 -46Q-20 -44 -19 -24Q-15 -4 0 -4Q15 -4 19 -24Q20 -44 0 -46Z" fill="#eccf9e"/>${[[-9, -32], [0, -32], [9, -32], [-5, -22], [5, -22], [0, -12]].map(([x, yy]) => `<path d="M${x - 4} ${yy}q4 5 8 0" fill="none" stroke="#8a5a34" stroke-width="1.8"/>`).join("")}<path d="M-31 -48Q-44 -26 -28 -10ZM31 -48Q44 -26 28 -10Z" fill="#7a4e2c" stroke="#2e1a0c" stroke-width="2"/><circle cx="-13" cy="-58" r="13" fill="#fff6dc" stroke="#2e1a0c" stroke-width="2"/><circle cx="13" cy="-58" r="13" fill="#fff6dc" stroke="#2e1a0c" stroke-width="2"/><circle cx="-12" cy="-57" r="6.5" fill="#1c140c"/><circle cx="12" cy="-57" r="6.5" fill="#1c140c"/><circle cx="-10" cy="-60" r="2.2" fill="#fff"/><circle cx="14" cy="-60" r="2.2" fill="#fff"/><path d="M-5 -50H5L0 -40Z" fill="#f2a63a" stroke="#5a3e12" stroke-width="1.5"/></g>`;

function sunSouth(s: GameState) {
  const f = s.flags;
  const dialOpen = !!f.sundialOpen;
  const roman = ["Ⅻ", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ"];
  const STONE = "#e2d8bf";
  const OAK = "#a86c38";
  const inks = ["#d8503e", "#4a7ad8", "#4aa85e", "#f0963e", "#9a62d4", "#e8c04a"];
  return sunWall("낮 · 남쪽 · 해시계", `
    <g data-hotspot="owlPainting">
      <rect x="90" y="80" width="160" height="150" fill="${vg("#2c3c86", "#5a6cba")}"/>${[[106, 96], [146, 88], [112, 128], [232, 206], [150, 214], [238, 96]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.9" fill="#fff6c8"/>`).join("")}
      <path d="M90 214Q120 202 176 210T250 204" stroke="#4a2c14" stroke-width="9" fill="none"/>${owl(129, 208, 0.94)}
      ${clockSvg(203, 134, 41, OWL_TIME.h, OWL_TIME.m, true)}
      ${frame(90, 80, 160, 150, 10, GOLD)}<rect x="106" y="230" width="128" height="22" rx="3" fill="${vg("#fff3cc", "#e6c878")}" stroke="#5a3e12" stroke-width="1.4"/><text x="170" y="246" font-size="15" font-weight="bold" text-anchor="middle" fill="#3a2408">거울 속 부엉이</text>
    </g>
    <g data-hotspot="rockingChair">
      ${ground(170, 404, 86)}
      <path d="M92 390Q170 418 250 386" stroke="#3a2008" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M92 390Q170 418 250 386" stroke="${HONEY}" stroke-width="6" fill="none" stroke-linecap="round"/>
      ${["M124 344L112 396", "M206 342L216 396", "M124 372H212", "M206 344L228 262", "M190 340L210 262"].map((d) => `<path d="${d}" stroke="#3a2008" stroke-width="10" stroke-linecap="round"/><path d="${d}" stroke="${HONEY}" stroke-width="6" stroke-linecap="round"/>`).join("")}
      <path d="M200 262Q222 252 240 264L236 276Q218 266 200 274Z" fill="${metalV(HONEY)}" stroke="#3a2008" stroke-width="1.8"/><path d="M128 312H200" stroke="#3a2008" stroke-width="10" stroke-linecap="round"/><path d="M128 312H200" stroke="${tone(HONEY, 0.14)}" stroke-width="6" stroke-linecap="round"/><path d="M132 314V342" stroke="#3a2008" stroke-width="8"/><path d="M132 314V342" stroke="${HONEY}" stroke-width="4.5"/>
      ${wood(110, 340, 108, 12, HONEY, { r: 5, gloss: 0.5 })}<path d="M116 340Q114 326 130 326H190Q206 326 204 340Z" fill="${vg("#ff9a6a", "#d85a34")}" stroke="#5a1c0a" stroke-width="1.8"/><path d="M186 326Q176 300 190 280Q204 278 210 286Q206 312 200 330Z" fill="${vg("#fff3c8", "#f0c65a")}" stroke="#7a5212" stroke-width="1.8"/>
    </g>
    <g data-hotspot="sundial">
      ${ground(400, 402, 72)}
      <path d="M372 312H428L434 386H366Z" fill="${hg(tone(STONE, -0.2), "#ffffff", STONE, tone(STONE, -0.28))}" stroke="#5e5238" stroke-width="2.2"/><path d="M384 318L381 382M400 318V382M416 318L419 382" stroke="#b0a27e" stroke-width="2.4"/><rect x="350" y="385" width="100" height="16" rx="3" fill="${metalV(STONE)}" stroke="#5e5238" stroke-width="2"/><path d="M358 306H442L430 316H370Z" fill="${tone(STONE, -0.12)}" stroke="#5e5238" stroke-width="1.8"/>
      ${dialOpen ? `<ellipse cx="400" cy="298" rx="66" ry="18" fill="${metalV(STONE)}" stroke="#5e5238" stroke-width="2"/><ellipse cx="400" cy="297" rx="48" ry="12" fill="${vg("#2a1c0c", "#7a5a30")}" stroke="#5e5238" stroke-width="1.8"/>` : ""}
      <g transform="${dialOpen ? "translate(46 -20) rotate(10 400 290)" : ""}">
        <path d="M314 286V296Q318 322 400 322Q482 322 486 296V286Z" fill="${hg(tone(STONE, -0.3), tone(STONE, 0.1), tone(STONE, -0.34))}" stroke="#5e5238" stroke-width="2.2"/><ellipse cx="400" cy="286" rx="86" ry="26" fill="${vg("#fffaf0", STONE)}" stroke="#5e5238" stroke-width="2.2"/><ellipse cx="400" cy="286" rx="54" ry="15" fill="none" stroke="#a8986e" stroke-width="1.8"/>
        ${roman.map((r, i) => {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          return `<text x="${(400 + Math.cos(a) * 70).toFixed(1)}" y="${(290.5 + Math.sin(a) * 19.5).toFixed(1)}" font-size="13" font-weight="bold" text-anchor="middle" fill="#4a3412">${r}</text>`;
        }).join("")}
        <path d="M400 288L350 300" stroke="#3a2a10" stroke-width="8" opacity=".3" stroke-linecap="round"/><path d="M396 292L398 240L436 288Z" fill="${hg("#f6dc98", GOLD, "#a5741a")}" stroke="#5a3e12" stroke-width="2.2" stroke-linejoin="round"/>${knob(398, 290, 4)}
      </g>
    </g>
    <g data-hotspot="bookshelf">
      ${ground(650, 402, 108)}${wood(558, 112, 184, 288, OAK, { dir: "v", r: 2 })}<path d="M546 96H754L744 114H556Z" fill="${vg(tone(OAK, 0.4), OAK, tone(OAK, -0.2))}" stroke="#3a2008" stroke-width="2"/>
      ${[[122, 84], [294, 92]].map(([y, h]) => `<rect x="570" y="${y}" width="160" height="${h}" fill="${vg("#3a200c", "#7a4c26")}" stroke="#2a1406" stroke-width="1.8"/>`).join("")}
      ${books(574, 700, 206, 48, 72, inks, 5)}<circle cx="714" cy="192" r="13" fill="${ball("#4a9ad8")}" stroke="#123a5c" stroke-width="1.8"/><path d="M706 206H722" stroke="${GOLD}" stroke-width="4"/>
      ${books(604, 726, 386, 50, 78, inks, 9)}${pot(588, 386, 28, 22, "#f2f0ea")}${[-34, 0, 34].map((d) => leaf(588, 366, 28, d, "#5fa83e", 0.32)).join("")}
      ${wood(560, 206, 180, 9, tone(OAK, 0.12), { r: 0, gloss: 0.5 })}${wood(560, 285, 180, 9, tone(OAK, 0.12), { r: 0, gloss: 0.5 })}${wood(560, 386, 180, 14, tone(OAK, 0.02), { r: 0, gloss: 0.5 })}
      ${f.shelfOpen
        ? `<rect x="568" y="215" width="164" height="70" fill="${vg("#1c0e04", "#5e3a1a")}" stroke="#2a1406" stroke-width="1.8"/>${glow(650, 250, 100, "#fff0b0", 0.7)}
           <rect x="577" y="221" width="146" height="58" rx="4" fill="${dg("#fff6d8", "#e6cc8a")}" stroke="#7a5212" stroke-width="2.4"/>
           <text x="650" y="240" font-size="13" font-weight="bold" text-anchor="middle" fill="#5a3206">달의 램프에게</text>
           <text x="650" y="268" font-size="25" text-anchor="middle" fill="#26336e" font-family="serif" font-weight="bold" letter-spacing="3">${ROMAN_PLAQUE.join(" ")}</text>`
        : `${bevel(568, 215, 164, 70, tone(OAK, 0.16), 5)}
           ${PLANETS.map((_, i) => { const on = (s.inputs.lk_twShelf ?? []).includes(String(i)); const x = 577 + i * 25; return `<rect x="${x}" y="230" width="20" height="38" rx="5" fill="#20160c" stroke="${GOLD}" stroke-width="1.8"/><rect x="${x + 3}" y="${on ? 233 : 249}" width="14" height="16" rx="3" fill="${on ? vg("#fff6b0", "#f2b01e") : vg("#ffffff", "#c9bfa8")}" stroke="#20160c" stroke-width="1"/>`; }).join("")}`}
    </g>
  `);
}

function sunWest(s: GameState) {
  const f = s.flags;
  const cageOpen = !!f.cageOpen;
  const chestOpen = !!f.chestOpen;
  const rainbow = f.prismSet
    ? `<path d="M380 288H420L574 494H226Z" fill="url(#twRainbow)" opacity=".62"/>
       ${RAINBOW_CODE.map((sym, i) => `<text x="${298 + i * 68}" y="474" font-size="42" font-weight="bold" text-anchor="middle" fill="#fffef0" stroke="#4a2a08" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${sym}</text>`).join("")}`
    : "";
  const cageBar = (k: number) => `<path d="M${150 + k * 48} 200V146Q${150 + k * 46} 112 150 98" fill="none" stroke="#5a3e12" stroke-width="3.6"/><path d="M${150 + k * 48} 200V146Q${150 + k * 46} 112 150 98" fill="none" stroke="#f6d88a" stroke-width="1.8"/>`;
  const canary = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M-14 2L-30 -4L-26 8Z" fill="#f0b81e" stroke="#7a5208" stroke-width="1.4" stroke-linejoin="round"/><ellipse rx="17" ry="12.5" fill="${ball("#ffd83a")}" stroke="#7a5208" stroke-width="1.6"/><path d="M-8 -2Q2 6 8 -3Q4 -9 -8 -2Z" fill="#f0a81e" stroke="#7a5208" stroke-width="1.2"/><circle cx="13" cy="-9" r="9" fill="${ball("#ffd83a")}" stroke="#7a5208" stroke-width="1.6"/><path d="M21 -11L30 -8L21 -5Z" fill="#f28a2a" stroke="#7a3a08" stroke-width="1.2" stroke-linejoin="round"/><circle cx="15" cy="-11" r="2" fill="#1c140c"/><path d="M-3 12v6M4 12v6" stroke="#d97a1e" stroke-width="2"/></g>`;
  const PALE = "#f3ead8";
  return sunWall("낮 · 서쪽 · 햇살 창", `
    <defs><linearGradient id="twRainbow" x1="0" x2="1"><stop offset="0" stop-color="#e8483a"/><stop offset="0.25" stop-color="#ffd23e"/><stop offset="0.5" stop-color="#4fbe5e"/><stop offset="0.75" stop-color="#4a86ea"/><stop offset="1" stop-color="#a05ae0"/></linearGradient></defs>
    <g data-hotspot="sunWindow">
      ${frame(306, 86, 188, 188, 12, WHITE)}
      <rect x="306" y="86" width="188" height="188" fill="${vg("#6fc0f6", "#d6f0fc")}"/>${glow(440, 130, 84, "#fff6b0", 1)}<circle cx="440" cy="130" r="27" fill="#fff3a0" stroke="#ffd84e" stroke-width="3"/>
      <path d="M318 142q4 -16 20 -13q8 -14 24 -6q16 -2 16 12q8 6 0 9H322q-10 0 -4 -2Z" fill="#fff" opacity=".95"/><path d="M306 236Q350 214 400 230T494 222V274H306Z" fill="#a4d86e"/><path d="M306 254Q370 238 494 250V274H306Z" fill="#74bc4e"/>${[[336, 228], [352, 224], [466, 222]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12" fill="${ball("#5fae4a")}"/>`).join("")}${[[330, 262, "#ff7a9a"], [362, 258, "#fff"], [430, 258, "#ff9a4a"], [472, 264, "#ff7a9a"]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.5" fill="#ffd84e"/>`).join("")}
      <path d="M306 86L372 86L306 190Z" fill="#fff" opacity=".28"/>
      ${slab(395, 86, 10, 188, WHITE, { r: 0, line: 1.6 })}${slab(306, 175, 188, 10, WHITE, { r: 0, line: 1.6 })}<path d="M306 274V86H494" fill="none" stroke="#6a5a3a" stroke-width="2"/>
      ${curtain(276, 72, 44, 206, "#fff3d6", 1)}${curtain(480, 72, 44, 206, "#fff3d6", -1)}${rod(270, 530, 68)}
      ${slab(284, 284, 232, 15, WHITE, { r: 3, gloss: 0.6 })}
      ${f.prismSet ? `${glow(400, 262, 50, "#ffffff", 1)}<path d="M382 280L400 244L418 280Z" fill="${dg("#ffffff", "#a8dcf6", "#e6c8ff")}" stroke="#3a6a90" stroke-width="2" stroke-linejoin="round"/><path d="M400 244L406 280" stroke="#3a6a90" stroke-width="1.4" opacity=".7"/><rect x="378" y="279" width="44" height="7" rx="2" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>` : `<path d="M386 286H414" stroke="#8a7450" stroke-width="3" stroke-dasharray="4 3"/>`}
    </g>
    <path d="M306 86H494L640 402H160Z" fill="#fffbe0" opacity=".13" pointer-events="none"/>
    ${rainbow}
    <g data-hotspot="birdcage">
      <rect x="92" y="92" width="116" height="306" fill="transparent"/>${ground(150, 402, 58)}
      <rect x="145" y="208" width="10" height="182" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>${knob(150, 300, 9)}<path d="M112 402Q114 388 150 384Q186 388 188 402Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
      <path d="M102 200V146Q104 98 150 98Q196 98 198 146V200Z" fill="#fff" opacity=".22"/>${[-1, -0.66, -0.33].map(cageBar).join("")}
      ${canary(cageOpen ? 222 : 146, cageOpen ? 116 : 146)}<path d="M112 166H188" stroke="#8a5a24" stroke-width="4" stroke-linecap="round"/>
      ${[0, 0.33, 0.66, 1].map(cageBar).join("")}<path d="M101 146H199" stroke="#5a3e12" stroke-width="4.5"/><path d="M101 146H199" stroke="#f6d88a" stroke-width="2.2"/>
      <circle cx="150" cy="89" r="8" fill="none" stroke="#5a3e12" stroke-width="5.5"/><circle cx="150" cy="89" r="8" fill="none" stroke="${GOLD}" stroke-width="3"/><rect x="94" y="196" width="112" height="14" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
      ${cageOpen
        ? `<path d="M192 152L226 168V214L192 198Z" fill="none" stroke="#5a3e12" stroke-width="5"/><path d="M192 152L226 168V214L192 198Z" fill="none" stroke="#f6d88a" stroke-width="2.8"/><path d="M203 158V203M214 163V208" stroke="#f6d88a" stroke-width="2"/>`
        : `<rect x="112" y="170" width="76" height="25" rx="5" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="2"/>${CANDLE_COLORS.map((_, i) => `<rect x="${117 + i * 17}" y="174" width="15" height="17" rx="2" fill="${vg("#c9c2b4", "#ffffff", "#bdb5a4")}" stroke="#20242c" stroke-width="1.2"/><circle cx="${124.5 + i * 17}" cy="182.5" r="4" fill="#d6d0c4" stroke="#6a6458" stroke-width="1"/>`).join("")}`}
    </g>
    <g data-hotspot="wateringCan">
      ${ground(552, 402, 48, 7)}
      <path d="M568 384L600 346L606 352L578 396Z" fill="${metalV("#4fbe6e")}" stroke="#123f20" stroke-width="2"/><path d="M592 338L614 350L606 360L590 350Z" fill="${metalV("#e6b94e")}" stroke="#5a3e12" stroke-width="1.8"/><path d="M526 366Q498 360 504 386Q508 398 528 394" fill="none" stroke="#123f20" stroke-width="8"/><path d="M526 366Q498 360 504 386Q508 398 528 394" fill="none" stroke="#4fbe6e" stroke-width="4"/>
      <path d="M522 354H576L572 400H526Z" fill="${hg("#2a8a48", "#8cecaa", "#4fbe6e", "#1f6a36")}" stroke="#123f20" stroke-width="2.2"/><ellipse cx="549" cy="354" rx="27" ry="6.5" fill="${vg("#1f6a36", "#3a9a56")}" stroke="#123f20" stroke-width="2"/><path d="M532 352Q549 326 566 352" fill="none" stroke="#123f20" stroke-width="7"/><path d="M532 352Q549 326 566 352" fill="none" stroke="#4fbe6e" stroke-width="3.4"/>${sunMark(549, 379, 10, "#ffe27a")}
    </g>
    <g data-hotspot="chest">
      ${ground(692, 402, 96)}${slab(618, 246, 148, 152, PALE, { r: 3, gloss: 0.6 })}
      ${chestOpen
        ? `<path d="M628 260H756L766 288H618Z" fill="${vg("#5e3a1a", "#a87a44")}" stroke="#5a4420" stroke-width="1.8"/>${slab(610, 284, 164, 30, PALE, { r: 3, gloss: 0.7 })}${knob(692, 299, 5)}`
        : `${bevel(626, 256, 132, 46, PALE, 4, true, null)}${Array.from({ length: 8 }, (_, i) => { const x = 646 + (i % 4) * 31, y = 270 + Math.floor(i / 4) * 18; return `<rect x="${x - 12}" y="${y - 7}" width="24" height="14.5" rx="5" fill="${metalV(["#ffb84e", "#7ac8f0", "#f28ab0", "#9cd06a"][(i * 3) % 4])}" stroke="#5a3e12" stroke-width="1.4"/>`; }).join("")}`}
      ${[chestOpen ? 320 : 308, 354].map((y, i) => `${bevel(626, y, 132, i ? 38 : chestOpen ? 30 : 40, PALE, 4, true, null)}${[660, 724].map((x) => knob(x, y + (i ? 19 : chestOpen ? 15 : 20), 4.6)).join("")}`).join("")}
      ${slab(608, 236, 168, 13, PALE, { r: 4, gloss: 0.7 })}<path d="M622 398l4 8h8v-8M750 398v8h8l4 -8" fill="${tone(PALE, -0.12)}" stroke="#5a4420" stroke-width="1.6"/>
    </g>
  `);
}

/* ───────────────────────── 밤의 방 장면 ───────────────────────── */

function moonNorth(s: GameState) {
  const f = s.flags;
  const pts = constellationPoints();
  const gx = (x: number) => 175 + x * 55;
  const gy = (y: number) => 118 + y * 56;
  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${gx(x)} ${gy(y)}`).join(" ");
  const VIOLET = "#7a62c8";
  return moonWall("밤 · 북쪽 · 별 커튼", `
    <g data-hotspot="starCurtain">
      <path d="M116 74H344L350 296Q316 308 290 298Q260 310 230 299Q200 310 170 298Q142 308 110 296Z" fill="#000" opacity=".28" transform="translate(5 6)"/>
      <path d="M116 74H344L350 296Q316 308 290 298Q260 310 230 299Q200 310 170 298Q142 308 110 296Z" fill="${vg("#3a4aa8", "#26347e")}" stroke="#0e153e" stroke-width="2.2"/>${[146, 186, 230, 274, 314].map((x, i) => `<path d="M${x} 78Q${x + (i - 2) * 2} 190 ${x + (i - 2) * 4} 299" stroke="#141c52" stroke-width="7" opacity=".45" fill="none"/><path d="M${x + 7} 78Q${x + 7 + (i - 2) * 2} 190 ${x + 7 + (i - 2) * 4} 299" stroke="#8a9aec" stroke-width="4" opacity=".35" fill="none"/>`).join("")}
      <path d="M111 284Q142 296 170 286Q200 298 230 287Q260 298 290 286Q316 296 349 284" stroke="#ffe08a" stroke-width="3" fill="none"/>
      <path d="${path}" stroke="#e6eeff" stroke-width="3" fill="none" stroke-dasharray="6 5"/>
      ${pts.map(([x, y], i) => (i === 0
        ? `${glow(gx(x), gy(y), 38, "#fff3b0", 1)}${star(gx(x), gy(y), 17, "#fff0a0")}`
        : `${glow(gx(x), gy(y), 18, "#e6eeff", 0.8)}${star(gx(x), gy(y), 9.5, "#f0f5ff")}`)).join("")}
      <rect x="142" y="256" width="176" height="24" rx="12" fill="#141c52" opacity=".72"/><text x="230" y="273.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#fff3c8">가장 밝은 별에서 출발</text>
      ${rod(104, 356, 70, SILVER)}${[122, 158, 194, 230, 266, 302, 338].map((x) => `<circle cx="${x}" cy="71" r="6" fill="none" stroke="#3a4264" stroke-width="4"/><circle cx="${x}" cy="71" r="6" fill="none" stroke="${SILVER}" stroke-width="2"/>`).join("")}
    </g>
    <g data-hotspot="mobile">
      <path d="M459 26V46" stroke="#20264a" stroke-width="4"/><path d="M459 26V46" stroke="${SILVER}" stroke-width="2"/><rect x="384" y="43" width="150" height="7" rx="3.5" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.6"/>${knob(459, 46, 6, SILVER)}
      ${PLANETS.map((p, i) => {
        const x = 391 + i * 27;
        const y = 86 + (i % 3) * 36;
        const on = GLOWING.includes(p);
        const c = on ? "#b6f56a" : "#5a628c";
        return `<path d="M${x} 50V${y - 12}" stroke="#dfe8ff" stroke-width="1.3"/>${on ? glow(x, y, 32, "#c8ff8a", 1) : ""}${p === "토성" ? `<ellipse cx="${x}" cy="${y}" rx="20" ry="5.5" fill="none" stroke="${on ? "#eaffb8" : "#8a92bc"}" stroke-width="3" transform="rotate(-16 ${x} ${y})"/>` : ""}
          <circle cx="${x}" cy="${y}" r="12" fill="${ball(c)}" stroke="${tone(c, -0.6)}" stroke-width="1.6"/>${p === "목성" ? `<path d="M${x - 11} ${y - 3}Q${x} ${y} ${x + 11} ${y - 3}M${x - 11} ${y + 4}Q${x} ${y + 7} ${x + 11} ${y + 4}" stroke="${tone(c, -0.3)}" stroke-width="2" fill="none"/>` : ""}
          <text x="${x}" y="${y + 26}" font-size="13" font-weight="bold" text-anchor="middle" fill="${on ? "#eaffc8" : "#c8d2f6"}" stroke="#141c52" stroke-width="3" paint-order="stroke">${p}</text>`;
      }).join("")}
    </g>
    <g data-hotspot="moonLamp">
      <rect x="542" y="170" width="72" height="122" fill="transparent"/>
      ${f.moonFinal ? glow(578, 206, 96, "#cfe0ff", 1) : ""}<rect x="573" y="232" width="10" height="26" fill="${metal(SILVER)}" stroke="#20264a" stroke-width="1.6"/>
      <circle cx="578" cy="206" r="31" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="2"/><circle cx="578" cy="206" r="25" fill="#1c2658" stroke="#20264a" stroke-width="1.4"/><path d="M572 183A24 24 0 0 1 572 229A30 30 0 0 0 572 183Z" fill="${f.moonFinal ? "#fffbe0" : "#d9d2ae"}" stroke="${f.moonFinal ? "#ffe9a0" : "#8a845e"}" stroke-width="1.6" stroke-linejoin="round"/>${[[562, 198], [566, 214]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#ffe9a8"/>`).join("")}
      <rect x="543" y="256" width="70" height="30" rx="5" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="2"/>${slots(548, 261, 4, 13.5, 20, "0")}
    </g>
    <g data-hotspot="moonBed">
      <path d="M622 402V214Q622 196 640 200Q660 208 676 232Q720 238 800 236V402Z" fill="${vg(tone(VIOLET, 0.1), tone(VIOLET, -0.3))}" stroke="#241a4a" stroke-width="2.4"/>${knob(630, 200, 10, SILVER)}<path d="M640 300V228Q660 246 800 250V300Z" fill="${tone(VIOLET, 0.24)}" stroke="#241a4a" stroke-width="1.8"/>${moonMark(746, 274, 13, "#ffe9a8")}
      <path d="M634 402V306H800V402Z" fill="${tone(VIOLET, -0.24)}" stroke="#241a4a" stroke-width="2"/><path d="M640 300Q640 290 652 290H800V318H640Z" fill="${vg("#ffffff", "#d6dcf4")}" stroke="#4a5488" stroke-width="1.8"/>
      <path d="M646 292Q642 270 662 270H692Q712 270 708 292Q706 304 676 304Q648 304 646 292Z" fill="${vg("#ffffff", "#ccd4f2")}" stroke="#4a5488" stroke-width="2"/><path d="M716 290Q714 268 734 268H764Q784 270 780 292Q776 304 746 303Q718 302 716 290Z" fill="${vg("#fff6e0", "#e6d6b8")}" stroke="#7a6a48" stroke-width="2" transform="rotate(-7 748 286)"/>
      <path d="M638 318Q660 310 690 316T750 314T800 316V376Q770 384 740 377T680 380T638 376Z" fill="${vg("#5a72d8", "#3547a0")}" stroke="#141c52" stroke-width="2.2"/><path d="M638 328Q660 320 690 326T750 324T800 326" stroke="#cfdcff" stroke-width="2.4" fill="none" opacity=".8"/>${[[664, 352, 10], [700, 344, 8], [734, 356, 10], [768, 344, 8], [790, 362, 7], [684, 368, 6]].map(([x, y, r]) => star(x, y, r, "#ffe9a8")).join("")}
    </g>
  `);
}

function moonWest(s: GameState) {
  return moonWall("밤 · 서쪽 · 가운데 벽", `
    <g data-hotspot="moonPhoto">${twinsPhoto(576, 132, "#3f52a8", "#ffc62e", SILVER)}</g>
    ${lever(s, "moon", 190)}
    ${midDoor(s, "moon")}
    ${hatch("moon", 628)}
  `);
}

function moonSouth(s: GameState) {
  const f = s.flags;
  const lit = !!f.midDoorOpen;
  const open = !!f.starBoxOpen;
  const VIOLET = "#7a62c8";
  return moonWall("밤 · 남쪽 · 달 시계", `
    <g data-hotspot="moonClock">
      <path d="M92 84Q92 66 110 66H310Q328 66 328 84V268Q328 286 310 286H110Q92 286 92 268Z" fill="${metalV("#7a88d0")}" stroke="#141c52" stroke-width="2.6"/><rect x="104" y="78" width="212" height="196" rx="10" fill="none" stroke="#dfe8ff" stroke-width="1.6" opacity=".6"/>
      <rect x="112" y="86" width="196" height="180" rx="8" fill="${lit ? dg("#fffbea", "#e8dfc0") : vg("#141a40", "#232c62")}" stroke="#141c52" stroke-width="2"/>${[[98, 72], [322, 72], [98, 280], [322, 280]].map(([x, y]) => knob(x, y, 4.5, SILVER)).join("")}
      <text x="210" y="112" font-size="17" font-weight="bold" text-anchor="middle" fill="${lit ? "#3a4480" : "#6a78c0"}">달 시계</text>
      ${lit
        ? `${MOON_PHASES.map((p, i) => `${moonPhaseSvg(148 + i * 62, 154, 25, p.lit, p.kind)}
             <text x="${148 + i * 62}" y="216" font-size="30" font-weight="bold" text-anchor="middle" fill="#1d2550" font-family="serif">${p.n}</text>
             <circle cx="${148 + i * 62}" cy="242" r="10.5" fill="#5a6cba"/><text x="${148 + i * 62}" y="247" font-size="14" font-weight="bold" text-anchor="middle" fill="#fff">${i + 1}</text>`).join("")}`
        : `${[148, 210, 272].map((x) => `<circle cx="${x}" cy="154" r="25" fill="none" stroke="#3a4684" stroke-width="2"/>`).join("")}<text x="210" y="222" font-size="17" font-weight="bold" text-anchor="middle" fill="#8a98dc">너무 어둡다…</text>`}
    </g>
    ${lit ? `<path d="M0 500V360L200 40H330L180 500Z" fill="#fff6c0" opacity=".17" pointer-events="none"/>` : ""}
    ${table(356, 324, 138, 402, VIOLET, { depth: 14, thick: 12, leg: 13, apron: 14 })}
    <g data-hotspot="starBox">
      ${open
        ? `<path d="M378 270L388 226H462L472 270Z" fill="${vg("#3a4aa8", "#26347e")}" stroke="#0e153e" stroke-width="2.2"/><path d="M388 264L396 234H454L462 264Z" fill="${vg("#7a62c8", "#a890ec")}" stroke="#0e153e" stroke-width="1.4"/><rect x="380" y="264" width="90" height="16" fill="#10163c"/>${[[404, 270], [430, 274], [450, 269]].map(([x, y]) => star(x, y, 4, "#ffe9a8")).join("")}${slab(376, 274, 98, 46, INDIGO, { r: 4, line: 2.2, gloss: 0.5 })}${star(425, 297, 14, "#ffe9a8")}`
        : `${slab(376, 266, 98, 54, INDIGO, { r: 4, line: 2.2, gloss: 0.5 })}${[384, 456].map((x) => `<rect x="${x}" y="266" width="9" height="54" fill="${metal(SILVER)}" stroke="#20264a" stroke-width="1.2"/>`).join("")}
           <path d="M374 268Q376 244 396 242H454Q474 244 476 268Z" fill="${vg("#6a7ce0", "#3a4aa8")}" stroke="#0e153e" stroke-width="2.2"/>${star(425, 256, 9, "#ffe9a8")}<rect x="370" y="264" width="110" height="7" rx="2" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.4"/>
           <rect x="398" y="276" width="54" height="24" rx="4" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.6"/>${[0, 1, 2, 3].map((i) => `<rect x="${401 + i * 12.2}" y="279" width="11" height="18" rx="1.5" fill="${vg("#d9c898", "#fffaea", "#d0bd8a")}" stroke="#3a240c" stroke-width=".9"/><circle cx="${406.5 + i * 12.2}" cy="288" r="2.4" fill="#8a7450"/>`).join("")}`}
    </g>
    <g data-hotspot="telescope">
      ${ground(640, 402, 58)}
      ${["M640 300L604 400", "M640 300L676 400", "M640 300L641 400"].map((d) => `<path d="${d}" stroke="#20264a" stroke-width="9" stroke-linecap="round"/><path d="${d}" stroke="#8a98dc" stroke-width="5" stroke-linecap="round"/>`).join("")}${knob(640, 300, 10, SILVER)}
      <g transform="rotate(-24 640 290)"><rect x="560" y="266" width="24" height="18" rx="3" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="1.8"/><rect x="580" y="261" width="72" height="28" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><rect x="650" y="256" width="66" height="38" rx="4" fill="${metalV(tone(GOLD, 0.1))}" stroke="#5a3e12" stroke-width="2.2"/><rect x="712" y="252" width="15" height="46" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><rect x="600" y="260" width="8" height="30" fill="${metalV(VIOLET)}" stroke="#241a4a" stroke-width="1.4"/><rect x="668" y="255" width="8" height="40" fill="${metalV(VIOLET)}" stroke="#241a4a" stroke-width="1.4"/></g>
    </g>
  `);
}

/** 색깔 불꽃 (심지 x, y 위) */
const flame = (x: number, y: number, c: string, k = 1) => `${glow(x, y - 10 * k, 34 * k, tone(c, 0.3), 0.95)}<path d="M${x} ${y - 28 * k}Q${x + 11 * k} ${y - 11 * k} ${x} ${y}Q${x - 11 * k} ${y - 11 * k} ${x} ${y - 28 * k}Z" fill="${c}" stroke="#fff" stroke-width="1.6"/><path d="M${x} ${y - 14 * k}Q${x + 4.5 * k} ${y - 6 * k} ${x} ${y - 1.5}Q${x - 4.5 * k} ${y - 6 * k} ${x} ${y - 14 * k}Z" fill="#fff" opacity=".85"/>`;

function moonEast(s: GameState) {
  const f = s.flags;
  const lit = !!f.candlesLit;
  const owlOpen = !!f.owlOpen;
  const vanityOpen = !!f.vanityOpen;
  const VIOLET = "#7a62c8";
  const eye = (x: number) => `<circle cx="${x}" cy="140" r="28" fill="${metalV(GOLD)}" stroke="#2a1a10" stroke-width="2.2"/><circle cx="${x}" cy="140" r="22.5" fill="#fff6dc" stroke="#2a1a10" stroke-width="1.6"/>${owlOpen ? `<circle cx="${x}" cy="140" r="11.5" fill="#1c140c"/><circle cx="${x + 4}" cy="135" r="4" fill="#fff"/>` : `<path d="M${x - 22} 138A22.5 22.5 0 0 1 ${x + 22} 138Q${x} 152 ${x - 22} 138Z" fill="#b07c4a" stroke="#2a1a10" stroke-width="2"/><path d="M${x - 21} 139Q${x} 153 ${x + 21} 139" stroke="#2a1a10" stroke-width="3.6" fill="none" stroke-linecap="round"/>`}`;
  return moonWall("밤 · 동쪽 · 부엉이 시계", `
    ${lit ? `${glow(400, 200, 250, "#ffe0a0", 0.95)}${shadowShapes(300, 128, 1, "#0a0e30")}` : ""}
    <g data-hotspot="owlClock">
      <path d="M112 118L98 78L146 100ZM228 118L242 78L194 100Z" fill="#8a5a34" stroke="#2a1a10" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M170 90C108 90 92 140 94 184Q98 276 170 284Q242 276 246 184C248 140 232 90 170 90Z" fill="${vg("#c08a54", "#7a4c2a")}" stroke="#2a1a10" stroke-width="2.6"/><path d="M97 160Q74 216 112 258ZM243 160Q266 216 228 258Z" fill="#6e4424" stroke="#2a1a10" stroke-width="2.2"/>
      <path d="M170 178Q118 180 118 224Q124 276 170 278Q216 276 222 224Q222 180 170 178Z" fill="#eccf9e" stroke="#a5743a" stroke-width="1.8"/>
      ${eye(140)}${eye(200)}<path d="M160 156H180L170 176Z" fill="#f2a63a" stroke="#5a3e12" stroke-width="2" stroke-linejoin="round"/><path d="M146 282v8M156 283v8M184 283v8M194 282v8" stroke="#e08a2a" stroke-width="6" stroke-linecap="round"/>
      ${owlOpen
        ? `<rect x="132" y="190" width="76" height="76" rx="8" fill="${vg("#1a1008", "#5e3a1a")}" stroke="#2a1a10" stroke-width="2.4"/><path d="M132 190L98 200V262L132 266Z" fill="${metalV("#a5743a")}" stroke="#2a1a10" stroke-width="2.2"/>${knob(106, 230, 4)}`
        : `<rect x="130" y="188" width="80" height="80" rx="8" fill="${metalV("#a5743a")}" stroke="#2a1a10" stroke-width="2.4"/><rect x="138" y="194" width="64" height="16" rx="3" fill="#0f2016" stroke="#2a1a10" stroke-width="1.4"/><text x="170" y="207" font-size="13.5" font-weight="bold" text-anchor="middle" fill="#86ffab">--:--</text>
           ${Array.from({ length: 9 }, (_, i) => `<rect x="${139 + (i % 3) * 22}" y="${214 + Math.floor(i / 3) * 16.5}" width="18" height="13.5" rx="2.5" fill="${vg("#ffffff", "#e0d2ac")}" stroke="#2a1a10" stroke-width="1.2"/><text x="${148 + (i % 3) * 22}" y="${225 + Math.floor(i / 3) * 16.5}" font-size="11.5" font-weight="bold" text-anchor="middle" fill="#3a2408">${i + 1}</text>`).join("")}`}
    </g>
    ${table(334, 334, 132, 402, VIOLET, { depth: 16, thick: 11, leg: 13, apron: 13 })}
    <g data-hotspot="candelabra">
      <path d="M374 330Q376 318 400 316Q424 318 426 330Z" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.8"/><rect x="395" y="284" width="10" height="34" fill="${metal(SILVER)}" stroke="#20264a" stroke-width="1.6"/>
      ${["M346 284Q348 308 400 306Q452 308 454 284", "M382 284Q382 298 400 298Q418 298 418 284"].map((d) => `<path d="${d}" stroke="#20264a" stroke-width="9" fill="none"/><path d="${d}" stroke="${SILVER}" stroke-width="5.5" fill="none"/>`).join("")}${knob(400, 306, 8, SILVER)}
      ${CANDLE_COLORS.map((c, i) => {
        const x = 346 + i * 36;
        const h = 36 + (i % 2) * 8;
        return `<path d="M${x - 11} 278H${x + 11}L${x + 7} 288H${x - 7}Z" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.6"/><rect x="${x - 6.5}" y="${279 - h}" width="13" height="${h}" rx="2" fill="${hg("#d9ccac", "#fffdf4", "#c9b98f")}" stroke="#6a5a3a" stroke-width="1.4"/><path d="M${x} ${279 - h}v-6" stroke="#20160c" stroke-width="2.2"/>
          ${lit ? flame(x, 276 - h, LOCK_COLORS[c][1]) : ""}`;
      }).join("")}
    </g>
    <g data-hotspot="vanityMirror">
      <ellipse cx="664" cy="184" rx="78" ry="96" fill="#000" opacity=".28"/><ellipse cx="660" cy="180" rx="78" ry="96" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="2.6"/>${Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * Math.PI * 2; return `<circle cx="${(660 + Math.cos(t) * 72).toFixed(1)}" cy="${(180 + Math.sin(t) * 90).toFixed(1)}" r="4" fill="${ball("#eef2ff")}" stroke="#3a4270" stroke-width="1"/>`; }).join("")}
      <ellipse cx="660" cy="180" rx="64" ry="82" fill="${f.noteRead ? dg("#ffffff", "#cfe0ff") : dg("#eaf2ff", "#8fa8e6")}" stroke="#20264a" stroke-width="2"/><path d="M612 160Q622 116 660 106" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".9"/><path d="M616 184L668 108M630 214L706 118" stroke="#fff" stroke-width="5" opacity=".35"/>${moonMark(660, 88, 9, "#ffe9a8")}
    </g>
    ${table(556, 292, 208, 402, VIOLET, { depth: 20, thick: 13, leg: 15, apron: 0 })}
    <g data-hotspot="vanity">
      ${wood(581, 305, 158, 42, tone(VIOLET, -0.12), { r: 0 })}
      ${vanityOpen
        ? `<path d="M604 306H716L728 334H592Z" fill="${vg("#1c1238", "#4a3a8a")}" stroke="#241a4a" stroke-width="1.8"/><path d="M640 320H676V326H640ZM642 326v5M647 326v5M652 326v5M657 326v5M662 326v5M667 326v5M672 326v5" stroke="${SILVER}" stroke-width="2" fill="${SILVER}"/>${wood(586, 330, 148, 32, tone(VIOLET, 0.14), { r: 3, gloss: 0.5 })}${knob(660, 346, 5.5, SILVER)}`
        : `${bevel(600, 307, 120, 38, tone(VIOLET, 0.14), 5)}<rect x="628" y="312" width="64" height="28" rx="4" fill="${metalV(SILVER)}" stroke="#20264a" stroke-width="1.8"/>${slots(632, 316, 3, 17, 20, "?")}`}
    </g>
  `);
}

/* ───────────────────────── 핸들러 도우미 ───────────────────────── */

function letter(ctx: Ctx, title: string, html: string, say: string) {
  ctx.play("paper");
  ctx.openModal(`<h3>${title}</h3><div class="letter">${html}</div>`);
  ctx.say(say);
}

/** 두 레버가 모두 내려갔다 → 큰 문 열림 */
function openMidDoor(ctx: Ctx) {
  ctx.set("midDoorOpen");
  delete ctx.state.inputs.lvSun;
  delete ctx.state.inputs.lvMoon;
  ctx.play("door");
  ctx.effect("flash");
  ctx.say("철컹! 두 레버가 함께 내려가자 쿠구궁— 가운데 큰 문이 양쪽으로 열렸다! 문틈으로 햇살이 밤의 방까지 흘러든다.");
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const twins: Room = {
  id: "twins",
  title: "쌍둥이 방 — 낮과 밤",
  intro: "햇살 가득한 '낮의 방'에서 눈을 떴다. 동쪽 벽 아래 작은 통로 너머는 '밤의 방'. 친구와 나눠서 살펴보고, 채팅으로 단서를 알려주자!",
  story: toTwins,
  part: "특별 · 둘이서만 여는 방",
  startScene: "sun_north",
  coop: true,
  sceneLabels: {
    sun_north: "낮·북쪽",
    sun_east: "낮·동쪽",
    sun_south: "낮·남쪽",
    sun_west: "낮·서쪽",
    moon_north: "밤·북쪽",
    moon_east: "밤·동쪽",
    moon_south: "밤·남쪽",
    moon_west: "밤·서쪽",
  },
  view3d: () => import("./twins3d").then((m) => m.createTwins3D()),
  winMessage: "해 램프와 달 램프가 함께 빛나자 쌍둥이 문이 활짝 열렸다. 낮과 밤이 손을 맞잡고 — 쌍둥이 방을 탈출했다!",

  items: {
    matches: { name: "성냥", icon: "🔥", description: "해바라기 그림이 그려진 성냥갑. 성냥이 몇 개 남아 있다." },
    sunDisk: { name: "해 원반", icon: "🌞", description: "해 모양이 새겨진 둥근 금색 원반. 어딘가의 구멍에 꼭 맞을 것 같다." },
    moonDisk: { name: "달 원반", icon: "🌙", description: "초승달이 새겨진 둥근 은 원반. 어딘가의 구멍에 꼭 맞을 것 같다." },
    wedge: { name: "나무 조각", icon: "📐", description: "단단한 나무 조각. 무언가를 끼워 고정해 둘 수 있겠다." },
    glass: { name: "삼각 유리", icon: "🔺", description: "투명한 삼각기둥 유리. 혼자서는 똑바로 서지 않는다." },
    stand: { name: "금색 받침", icon: "🔩", description: "삼각형 구멍이 파인 작은 금색 받침." },
    prism: { name: "프리즘", icon: "💎", description: "받침에 세운 삼각 유리. 햇빛을 받으면 무지개를 만들 것 같다." },
    mirrorNote: { name: "거울 쪽지", icon: "📜", description: "글씨가 전부 좌우로 뒤집혀 있어 읽기 어렵다. 거울에 비춰 보면 어떨까?" },
  },

  combine: {
    "glass+stand"(ctx) {
      ctx.consume("glass");
      ctx.consume("stand");
      ctx.give("prism");
      ctx.say("💎 삼각 유리를 금색 받침 구멍에 꽂았다. 반짝이는 프리즘이 되었다!");
    },
  },

  scenes: {
    sun_north: { left: "sun_west", right: "sun_east", render: sunNorth },
    sun_east: { left: "sun_north", right: "sun_south", render: sunEast },
    sun_south: { left: "sun_east", right: "sun_west", render: sunSouth },
    sun_west: { left: "sun_south", right: "sun_north", render: sunWest },
    moon_north: { left: "moon_west", right: "moon_east", render: moonNorth },
    moon_east: { left: "moon_north", right: "moon_south", render: moonEast },
    moon_south: { left: "moon_east", right: "moon_west", render: moonSouth },
    moon_west: { left: "moon_south", right: "moon_north", render: moonWest },
  },

  hotspots: {
    /* ── 가운데 벽: 통로 · 큰 문 · 레버 ── */
    hatch(ctx) {
      const side = sideOf(ctx);
      ctx.play("step");
      if (side === "sun") {
        ctx.state.scene = "moon_west";
        ctx.say("끙차… 무릎을 꿇고 좁은 통로를 기어서 밤의 방으로 건너왔다. 바지에 먼지가 잔뜩 묻었다.");
      } else {
        ctx.state.scene = "sun_east";
        ctx.say("끙차… 좁은 통로를 기어서 낮의 방으로 건너왔다. 눈이 부시다!");
      }
      ctx.update();
    },
    midDoor(ctx) {
      const side = sideOf(ctx);
      if (ctx.flag("midDoorOpen")) {
        ctx.play("step");
        ctx.state.scene = side === "sun" ? "moon_west" : "sun_east";
        ctx.say(side === "sun" ? "활짝 열린 문으로 성큼 밤의 방에 들어섰다." : "활짝 열린 문으로 성큼 낮의 방에 들어섰다.");
        ctx.update();
        return;
      }
      ctx.play("locked");
      ctx.say("손잡이 없는 커다란 문. 양쪽으로 열리는 문짝에 ☀ 와 ☾ 가 나란히 새겨져 있다. 양쪽 방의 레버가 함께 내려가야 열릴 것 같다.");
    },
    lever(ctx) {
      const side = sideOf(ctx);
      const other: Side = side === "sun" ? "moon" : "sun";
      const disk = side === "sun" ? "sunDisk" : "moonDisk";
      const otherDisk = side === "sun" ? "moonDisk" : "sunDisk";
      if (ctx.flag("midDoorOpen")) return ctx.say("레버는 내려간 채 단단히 걸려 있다.");
      if (!ctx.flag(readyFlag(side))) {
        if (ctx.selected() === disk) {
          ctx.consume(disk);
          ctx.set(readyFlag(side));
          ctx.play("gear");
          return ctx.say(side === "sun" ? "🌞 해 원반을 레버 받침에 끼웠다. 철컥, 레버가 풀렸다!" : "🌙 달 원반을 레버 받침에 끼웠다. 철컥, 레버가 풀렸다!");
        }
        ctx.play("locked");
        if (ctx.selected() === otherDisk) return ctx.say("모양이 맞지 않는다. 받침의 구멍은 " + (side === "sun" ? "해(☀)" : "달(☾)") + " 모양이다.");
        return ctx.say("레버 받침에 둥근 " + (side === "sun" ? "해(☀)" : "달(☾)") + " 모양 구멍이 비어 있다. 레버가 꿈쩍도 하지 않는다.");
      }
      if (ctx.flag(wedgeFlag(side))) return ctx.say("나무 조각으로 눌러 둔 레버다. 이제 반대편 방의 레버만 당기면 된다.");

      const otherDown = leverDown(ctx.state, other);

      if (ctx.selected() === "wedge") {
        ctx.consume("wedge");
        ctx.set(wedgeFlag(side));
        ctx.play("press");
        if (otherDown) return openMidDoor(ctx);
        return ctx.say("레버를 끝까지 당긴 뒤 나무 조각을 끼워 두었다. 이제 반대편 방의 레버만 당기면 된다!");
      }

      const mark = String(Date.now());
      ctx.state.inputs[pullKey(side)] = [mark];
      ctx.play("press");
      if (otherDown) return openMidDoor(ctx);
      ctx.say("끼이익— 레버를 끝까지 당겼다! 하지만 스프링이 세서 곧 다시 올라갈 것 같다…");
      // 둘이 정말로 동시에 당기면 서로 상대가 당긴 걸 모른 채 당긴다. 그래서 당긴 뒤에도 잠깐 지켜본다
      const watch = setInterval(() => {
        const s = ctx.state;
        if (s.flags.midDoorOpen || s.inputs[pullKey(side)]?.[0] !== mark) return clearInterval(watch);
        if (!leverDown(s, other)) return;
        clearInterval(watch);
        openMidDoor(ctx);
        ctx.update();
      }, 150);
      // 4초 안에 반대편이 당기지 않으면 레버가 다시 올라간다
      setTimeout(() => {
        clearInterval(watch);
        const s = ctx.state;
        if (s.flags.midDoorOpen || s.inputs[pullKey(side)]?.[0] !== mark) return;
        delete s.inputs[pullKey(side)];
        ctx.say("텅! 레버가 다시 올라가 버렸다. 반대편 레버도 4초 안에 함께 당겨야 하나 보다.");
        ctx.update();
      }, PULL_MS);
    },
    sunPhoto(ctx) {
      ctx.say("문을 사이에 두고 웃는 두 아이의 사진. 왼쪽 아이는 노란 옷, 오른쪽 아이는 남색 옷을 입었다.");
    },
    moonPhoto(ctx) {
      ctx.say("낮의 방에서 본 것과 같은 사진… 그런데 좌우가 뒤집혀 있다. 이 방은 거울 같은 방인가 보다.");
    },

    /* ── 낮 · 북쪽 ── */
    desk(ctx) {
      if (ctx.flag("deskOpen")) return ctx.say("열린 서랍은 비어 있다. 책상 위엔 그리다 만 해 그림이 있다.");
      openLock(ctx, {
        id: "twDesk",
        kind: "direction",
        answer: DIR_CODE,
        title: "책상 서랍 — 방향 자물쇠",
        desc: "손잡이 옆에 작은 글씨: <b>「밤하늘의 길을 따라 손잡이를 움직일 것」</b>",
        tone: "brass",
        success: "철컥! 서랍이 열렸다. 🔥 성냥갑이 들어 있다!",
        onOpen: () => {
          ctx.set("deskOpen");
          ctx.give("matches");
        },
      });
      ctx.say("책상 서랍에 십자 모양 방향 자물쇠가 달려 있다.");
    },
    sunLamp(ctx) {
      if (ctx.flag("sunFinal")) return ctx.say("해 램프가 환하게 빛나고 있다. 쌍둥이 문의 ☀ 표시에도 불이 들어왔다.");
      openLock(ctx, {
        id: "twSunLamp",
        kind: "dial",
        answer: SUN_WORD,
        alphabet: LETTERS,
        title: "해 램프 — 알파벳 다이얼",
        desc: "램프 받침에 새겨진 글: <b>「밤이 거울 속에서 알려준 말로 해를 깨울 것」</b>",
        tone: "brass",
        success: "램프에 따스한 불이 들어왔다! 쌍둥이 문의 ☀ 표시가 빛난다.",
        onOpen: () => ctx.set("sunFinal"),
      });
      ctx.say("해 모양 벽 램프. 받침에 알파벳 다이얼 네 칸이 있다.");
    },
    exitDoor(ctx) {
      const f = ctx.state.flags;
      if (f.exitOpen || (f.sunFinal && f.moonFinal)) {
        ctx.set("exitOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      ctx.say(`쌍둥이 문. 위에 ☀ 등(${f.sunFinal ? "켜짐" : "꺼짐"})과 ☾ 등(${f.moonFinal ? "켜짐" : "꺼짐"})이 있다. 두 등이 모두 켜져야 열릴 것 같다.`);
    },
    sunflowers(ctx) {
      letter(
        ctx,
        "해바라기 화분",
        `<p>세 송이 해바라기 줄기마다 작은 꼬리표가 달려 있다. 꽃잎 사이에도 글자가 하나씩 숨어 있다.</p>
         <p style="font-size:1.4em;text-align:center">${SUNFLOWER_TAGS.map((t) => `[${t.n}] ${t.ch}`).join(" &nbsp; ")}</p>
         <p style="text-align:right">— 낮의 꽃들은 차례대로 속삭인다</p>`,
        "해바라기마다 번호 꼬리표와 글자가 하나씩 있다."
      );
    },

    /* ── 낮 · 남쪽 ── */
    owlPainting(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>그림 「거울 속 부엉이」</h3>
        ${svg(`<rect width="300" height="200" fill="${vg("#2c3c86", "#5a6cba")}"/>${[[20, 22], [54, 40], [110, 18], [122, 60], [286, 26], [280, 178]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#fff6c8"/>`).join("")}
          <path d="M0 184Q60 172 150 182T300 176" stroke="#4a2c14" stroke-width="13" fill="none"/>${owl(72, 178, 1.4)}
          ${clockSvg(205, 100, 70, OWL_TIME.h, OWL_TIME.m, true)}`, "0 0 300 200")}
        <div class="letter"><p>「부엉이는 이 시간에 눈을 뜬다. 다만 그림은 거울에 비친 모습을 그렸을 뿐.」</p></div>`);
      ctx.say("그림 속 시계의 숫자가 모두 좌우로 뒤집혀 있다. 거울에 비친 시계다.");
    },
    rockingChair(ctx) {
      ctx.say("햇볕에 데워진 흔들의자. 앉자마자 졸음이 쏟아질 것 같다.");
    },
    sundial(ctx) {
      if (ctx.flag("sundialOpen")) return ctx.say("해시계 판이 비켜나 있다. 안쪽 구멍은 비어 있다.");
      openLock(ctx, {
        id: "twSundial",
        kind: "rotary",
        max: 12,
        answer: rotaryCode(),
        title: "해시계 — 돌리는 다이얼",
        desc: `해시계 받침의 글: <b>「달에게 물어라. 오른쪽이 밝은 달은 오른쪽(⟳)으로, 왼쪽이 밝은 달은 왼쪽(⟲)으로, 달이 가리키는 숫자에서 멈출 것.」</b><br/>판을 돌리면 0부터 11까지 숫자가 나온다.`,
        tone: "steel",
        success: "드르륵… 해시계 판이 옆으로 비켜났다. 🔺 안쪽 구멍에서 삼각 유리를 꺼냈다!",
        onOpen: () => {
          ctx.set("sundialOpen");
          ctx.give("glass");
        },
      });
      ctx.say("커다란 돌 해시계. 판 전체가 금고 다이얼처럼 돌아간다.");
    },
    bookshelf(ctx) {
      if (ctx.flag("shelfOpen")) {
        return letter(
          ctx,
          "책장 뒤 숨은 판",
          `<p>「달의 램프에게」</p><p style="font-size:2em;text-align:center;font-family:serif">${ROMAN_PLAQUE.join(" &nbsp; ")}</p>`,
          "스위치 판이 열린 자리에 로마 숫자가 새겨진 판이 있다."
        );
      }
      openLock(ctx, {
        id: "twShelf",
        kind: "switches",
        labels: PLANETS,
        answer: GLOWING,
        title: "책장 가운데 — 행성 스위치",
        desc: "스위치 위 금색 글씨: <b>「캄캄한 밤에도 스스로 빛나는 것들만 깨울 것」</b>",
        tone: "brass",
        success: "딸깍, 딸깍… 스위치 판이 스르륵 뒤로 물러나며 무언가 새겨진 판이 나타났다!",
        onOpen: () => ctx.set("shelfOpen"),
      });
      ctx.say("책장 가운데 칸에 행성 이름이 적힌 스위치 여섯 개가 있다.");
    },

    /* ── 낮 · 서쪽 ── */
    sunWindow(ctx) {
      if (ctx.flag("prismSet")) {
        ctx.play("select");
        ctx.openModal(`<h3>바닥에 비친 무지개</h3>
          <p>프리즘을 지난 햇살이 바닥에 무지개를 그렸다. 빛 속에 기호들이 떠오른다. (창을 바라보고 왼쪽부터)</p>
          <p style="font-size:2.4em;text-align:center;letter-spacing:0.3em">${RAINBOW_CODE.join("")}</p>`);
        return ctx.say("무지개 속에 기호 네 개가 비친다.");
      }
      if (ctx.selected() === "prism") {
        ctx.consume("prism");
        ctx.set("prismSet");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("💎 프리즘을 창틀에 올렸다. 햇살이 일곱 빛깔로 갈라지며 바닥에 무지개를 그린다… 무지개 속에 기호가 보인다!");
      }
      if (ctx.has("prism")) return ctx.say("창틀에 햇살이 가득하다. 가방에서 프리즘을 고르고 창을 눌러 보자.");
      if (ctx.has("glass") && ctx.has("stand")) return ctx.say("창틀에 햇살이 가득하다. 가방 속 삼각 유리와 금색 받침을 합치면 여기 세울 수 있겠다.");
      if (ctx.has("glass")) return ctx.say("창틀에 햇살이 가득하다. 삼각 유리를 세워 둘 받침이 있으면 좋겠다.");
      if (ctx.has("stand")) return ctx.say("창틀에 햇살이 가득하다. 받침 구멍에 꽂을 유리가 있으면 좋겠다.");
      ctx.say("커다란 창으로 햇살이 쏟아진다. 창틀 가운데에 작은 받침 자국이 있다.");
    },
    birdcage(ctx) {
      if (ctx.flag("cageOpen")) return ctx.say("새장 문이 열려 있다. 장난감 카나리아가 기분 좋게 짹짹거린다.");
      openLock(ctx, {
        id: "twCage",
        kind: "dial",
        answer: CANDLE_COLORS,
        alphabet: Object.keys(LOCK_COLORS),
        colors: true,
        title: "새장 — 색 자물쇠",
        desc: "새장 문에 걸린 꼬리표: <b>「카나리아는 밤에 켜진 불꽃들을 그리워한다 (왼쪽부터)」</b>",
        tone: "brass",
        success: "딸깍! 새장 문이 열리고 카나리아가 날개를 퍼덕인다. 바닥에서 🌞 해 원반을 찾았다!",
        onOpen: () => {
          ctx.set("cageOpen");
          ctx.give("sunDisk");
        },
      });
      ctx.say("장난감 카나리아가 든 새장. 문에 색 다이얼 네 칸이 걸려 있다.");
    },
    wateringCan(ctx) {
      ctx.say("초록 물뿌리개. 해바라기에 줄 물이 반쯤 남아 있다.");
    },
    chest(ctx) {
      if (ctx.flag("chestOpen")) return ctx.say("맨 윗서랍은 비어 있다. 아래 서랍엔 노란 이불만 가득하다.");
      openLock(ctx, {
        id: "twChest",
        kind: "buttons",
        labels: ANIMALS,
        answer: SHADOW_ANIMALS,
        title: "서랍장 — 동물 버튼",
        desc: "서랍 위 그림: 촛불과 벽. <b>「밤의 벽에 사는 동물만 누를 것」</b>",
        tone: "brass",
        success: "철컥! 맨 윗서랍이 열렸다. 🔩 금색 받침이 들어 있다!",
        onOpen: () => {
          ctx.set("chestOpen");
          ctx.give("stand");
        },
      });
      ctx.say("하얀 서랍장. 맨 윗서랍에 동물 이름 버튼 여덟 개가 있다.");
    },

    /* ── 밤 · 북쪽 ── */
    starCurtain(ctx) {
      const pts = constellationPoints();
      const gx = (x: number) => 40 + x * 70;
      const gy = (y: number) => 30 + y * 70;
      ctx.play("paper");
      ctx.openModal(`<h3>별 커튼</h3>
        ${svg(`<rect width="260" height="220" fill="${vg("#3a4aa8", "#26347e")}"/>${[30, 82, 134, 186, 238].map((x) => `<path d="M${x} 0V220" stroke="#141c52" stroke-width="12" opacity=".35"/><path d="M${x + 11} 0V220" stroke="#8a9aec" stroke-width="6" opacity=".25"/>`).join("")}
          <path d="${pts.map(([x, y], i) => `${i ? "L" : "M"}${gx(x)} ${gy(y)}`).join(" ")}" stroke="#e6eeff" stroke-width="3" fill="none" stroke-dasharray="7 6"/>
          ${pts.map(([x, y], i) => (i === 0 ? `${glow(gx(x), gy(y), 44, "#fff3b0", 1)}${star(gx(x), gy(y), 19, "#fff0a0")}` : `${glow(gx(x), gy(y), 20, "#e6eeff", 0.8)}${star(gx(x), gy(y), 11, "#f0f5ff")}`)).join("")}`, "0 0 260 220")}
        <div class="letter"><p>커튼 아래 실로 쓴 글: 「가장 밝은 별에서 출발해 선을 따라갈 것」</p></div>`);
      ctx.say("남색 커튼에 실로 별자리를 그려 놓았다. 별들이 선으로 이어져 있다.");
    },
    mobile(ctx) {
      ctx.play("select");
      ctx.say(`천장에 매달린 행성 모빌. 어둠 속에서 ${GLOWING.join("·")}만 연둣빛으로 은은하게 빛난다. 나머지(${PLANETS.filter((p) => !GLOWING.includes(p)).join("·")})는 캄캄하다.`);
    },
    moonLamp(ctx) {
      if (ctx.flag("moonFinal")) return ctx.say("달 램프가 은은하게 빛나고 있다. 낮의 방 쌍둥이 문의 ☾ 표시도 켜졌을 것이다.");
      openLock(ctx, {
        id: "twMoonLamp",
        kind: "dial",
        answer: MOON_CODE,
        title: "달 램프 — 숫자 다이얼",
        desc: "램프 받침에 새겨진 글: <b>「낮의 책장이 감춘 숫자로 달을 깨울 것」</b>",
        tone: "steel",
        success: "달 램프에 은빛 불이 들어왔다! 저 멀리 쌍둥이 문의 ☾ 표시가 켜지는 소리가 난다.",
        onOpen: () => ctx.set("moonFinal"),
      });
      ctx.say("초승달 모양 벽 램프. 받침에 숫자 다이얼 네 칸이 있다.");
    },
    moonBed(ctx) {
      ctx.say("별무늬 이불이 덮인 침대. 베개가 두 개인데 하나는 낮의 방 쪽을 향해 놓여 있다.");
    },

    /* ── 밤 · 남쪽 ── */
    moonClock(ctx) {
      if (!ctx.flag("midDoorOpen")) {
        ctx.play("locked");
        return ctx.say("달 시계 판이 너무 어두워 아무것도 보이지 않는다. 낮의 햇살이 조금만 들어온다면…");
      }
      ctx.play("select");
      ctx.openModal(`<h3>달 시계</h3>
        ${svg(`<rect width="300" height="140" rx="10" fill="${dg("#fffbea", "#e8dfc0")}"/><rect x="5" y="5" width="290" height="130" rx="7" fill="none" stroke="#7a88d0" stroke-width="2.5"/>
          ${MOON_PHASES.map((p, i) => `${moonPhaseSvg(60 + i * 90, 55, 30, p.lit, p.kind)}<text x="${60 + i * 90}" y="118" font-size="30" font-weight="bold" text-anchor="middle" fill="#1d2550" font-family="serif">${p.n}</text>`).join("")}`, "0 0 300 140")}
        <p class="small-note">왼쪽부터 첫째·둘째·셋째 달.</p>`);
      ctx.say("문으로 든 햇살 덕분에 달 시계가 보인다. 달 세 개와 숫자가 있다.");
    },
    starBox(ctx) {
      if (ctx.flag("starBoxOpen")) return ctx.say("별 상자는 비어 있다. 안쪽 부드러운 천에 별가루가 묻어 있다.");
      openLock(ctx, {
        id: "twStarBox",
        kind: "dial",
        answer: RAINBOW_CODE,
        alphabet: SYMBOLS,
        title: "별 상자 — 기호 자물쇠",
        desc: "뚜껑의 글: <b>「낮의 무지개가 바닥에 새긴 차례대로」</b>",
        tone: "black",
        success: "찰칵! 별 상자가 열렸다. 📜 글씨가 뒤집힌 쪽지가 들어 있다!",
        onOpen: () => {
          ctx.set("starBoxOpen");
          ctx.give("mirrorNote");
        },
      });
      ctx.say("남색 별 상자. 기호 다이얼 네 칸으로 잠겨 있다.");
    },
    telescope(ctx) {
      ctx.say("작은 망원경. 들여다보니… 창 밖이 아니라 벽에 그려진 별만 보인다.");
    },

    /* ── 밤 · 동쪽 ── */
    owlClock(ctx) {
      if (ctx.flag("owlOpen")) return ctx.say("눈을 번쩍 뜬 부엉이 시계. 배의 작은 문이 열려 있다.");
      openLock(ctx, {
        id: "twOwl",
        kind: "keypad",
        answer: OWL_CODE,
        mask: "__:__",
        title: "부엉이 시계 — 번호판",
        desc: "부엉이 배의 글: <b>「내가 눈을 뜨는 시간을 누를 것」</b> (1~12시로, 시는 두 자리)",
        tone: "black",
        success: "부엉— 부엉이가 눈을 번쩍 떴다! 배의 문이 열리며 🌙 달 원반이 굴러 나왔다.",
        onOpen: () => {
          ctx.set("owlOpen");
          ctx.give("moonDisk");
        },
      });
      ctx.say("눈을 감고 조는 부엉이 모양 시계. 배에 번호판이 달려 있다.");
    },
    candelabra(ctx) {
      if (ctx.flag("candlesLit")) {
        ctx.play("select");
        ctx.openModal(`<h3>촛대</h3>
          ${svg(`<rect width="320" height="170" fill="#4154a8"/>${glow(160, 90, 210, "#ffe0a0", 1)}${shadowShapes(26, 46, 0.96, "#0a0e30")}
            ${CANDLE_COLORS.map((c, i) => `<rect x="${84 + i * 50}" y="136" width="16" height="36" rx="2" fill="${hg("#d9ccac", "#fffdf4", "#c9b98f")}" stroke="#6a5a3a" stroke-width="1.4"/>${flame(92 + i * 50, 134, LOCK_COLORS[c][1], 1.1)}`).join("")}`, "0 0 320 170")}
          <p>초 네 자루가 (왼쪽부터) ${CANDLE_COLORS.map((c) => LOCK_COLORS[c][0]).join(" · ")} 불꽃으로 타오른다.<br/>벽에는 촛대 장식이 만든 ${SHADOW_ANIMALS.join(" · ")} 그림자가 일렁인다.</p>`);
        return ctx.say("색색의 불꽃이 흔들리고, 벽에 동물 그림자가 춤춘다.");
      }
      if (ctx.selected() === "matches") {
        ctx.consume("matches");
        ctx.set("candlesLit");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("🔥 남은 성냥을 모두 그어 초 네 자루에 불을 붙였다. 불꽃이 저마다 다른 색으로 타오르고, 벽에 이상한 그림자가 생겼다!");
      }
      ctx.play("locked");
      if (ctx.has("matches")) return ctx.say("가방에서 성냥을 고르고 촛대를 눌러보자.");
      ctx.say("초 네 자루가 꽂힌 은 촛대. 불을 붙일 것이 없다.");
    },
    vanityMirror(ctx) {
      if (ctx.selected() === "mirrorNote" || ctx.flag("noteRead")) {
        ctx.set("noteRead");
        ctx.play("paper");
        ctx.openModal(`<h3>거울에 비친 쪽지</h3>
          <div class="letter"><p>「낮의 램프는 ${SUN_CLUE}, 그 시간의 이름으로 깨어난다.」</p>
          <p style="font-size:2em;text-align:center;letter-spacing:0.4em">${SUN_WORD}</p><p style="text-align:right">— 쌍둥이의 엄마가</p></div>`);
        return ctx.say("거울 속에서 쪽지 글씨가 똑바로 읽힌다!");
      }
      if (ctx.has("mirrorNote")) return ctx.say("거울 쪽지를 손에 들고 거울을 눌러보자.");
      ctx.say("은색 테두리의 둥근 거울. 거울 속 방은 낮의 방과 똑 닮았다.");
    },
    vanity(ctx) {
      if (ctx.flag("vanityOpen")) return ctx.say("화장대 서랍은 비어 있다. 은빗 하나만 굴러다닌다.");
      openLock(ctx, {
        id: "twVanity",
        kind: "dial",
        answer: tagWord(),
        alphabet: HANGUL_WHEEL,
        title: "화장대 서랍 — 한글 다이얼",
        desc: "서랍의 글: <b>「낮의 꽃들이 차례대로 속삭이는 말」</b>",
        tone: "steel",
        success: "덜컥! 서랍이 열렸다. 📐 나무 조각이 들어 있다. 무언가를 고정해 둘 때 쓰면 좋겠다.",
        onOpen: () => {
          ctx.set("vanityOpen");
          ctx.give("wedge");
        },
      });
      ctx.say("화장대 서랍에 한글 다이얼 세 칸이 있다.");
    },
  },

  meta: {
    difficulty: 4,
    fear: 1,
    minutes: 20,
    lockRatio: 70,
    tagline: "낮과 밤, 둘이 함께해야 열리는 방",
  },

  versions: VERSIONS.length,
  vary(n) {
    ({
      dir: DIR_CODE, candles: CANDLE_COLORS, time: OWL_TIME, owl: OWL_CODE, wheel: HANGUL_WHEEL, tags: SUNFLOWER_TAGS, moons: MOON_PHASES,
      animals: SHADOW_ANIMALS, rainbow: RAINBOW_CODE, word: SUN_WORD, clue: SUN_CLUE, planets: GLOWING, roman: ROMAN_PLAQUE, moon: MOON_CODE,
    } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    const has = (i: string) => s.inventory.includes(i);
    if (f.sunFinal && f.moonFinal)
      return [
        "해와 달이 모두 깨어났다네.",
        "쌍둥이 문 위 ☀·☾ 등이 둘 다 켜졌어. 낮의 방 북쪽으로 가 봐.",
        "낮·북쪽 쌍둥이 문을 눌러 탈출해!",
      ];
    if (!f.sunFinal && !f.deskOpen)
      return [
        "낮·북쪽 책상 서랍은 방향 자물쇠야. 「밤하늘의 길」은 친구 쪽 방에 있지.",
        "친구 쪽 방(밤·북쪽) 별 커튼에 별자리 길이 그려져 있어. 가장 밝은 별에서 출발해 선이 꺾이는 방향을 차례로 읽어 달라고 해.",
        `낮·북쪽 책상 서랍: ${[...DIR_CODE].map((d) => ({ U: "↑", D: "↓", L: "←", R: "→" })[d]).join(" ")} (${DIR_CODE}). 열면 성냥이 나와.`,
      ];
    if (!f.sunFinal && !f.candlesLit)
      return [
        "성냥이 생겼지? 불을 붙일 곳은 어두운 쪽 방에 있어.",
        "밤의 방 동쪽에 초 네 자루가 꽂힌 촛대가 있어. 가방은 함께 쓰니까 거기 있는 친구가 붙여도 되고, 통로로 건너가도 돼.",
        "성냥을 고르고 밤·동쪽 촛대를 눌러 불을 붙여.",
      ];
    if (!f.sunFinal && !f.cageOpen)
      return [
        "낮·서쪽 새장의 카나리아는 「밤에 켜진 불꽃들」을 그리워해. 친구 쪽 방을 봐.",
        "친구 쪽 방(밤·동쪽) 촛대를 눌러 불꽃 색을 왼쪽부터 읽고, 새장 색 자물쇠에 그 순서대로 맞춰.",
        `낮·서쪽 새장 색 자물쇠: ${CANDLE_COLORS.map((c) => LOCK_COLORS[c][0]).join(" · ")}. 열면 해 원반이 나와.`,
      ];
    if (!f.sunFinal && !f.owlOpen)
      return [
        "밤·동쪽 부엉이 시계는 「눈을 뜨는 시간」을 원해. 그 시간은 낮의 방 쪽 그림에 있어.",
        "낮·남쪽 「거울 속 부엉이」 그림의 시계는 좌우가 뒤집힌 모습이야. 거울을 되돌려 진짜 시간을 읽고, 시를 두 자리로 눌러.",
        `진짜 시간은 ${OWL_TIME.h}시 ${OWL_TIME.m}분. 밤·동쪽 부엉이 시계 번호판에 ${josa(OWL_CODE, "을/를")} 눌러. 달 원반이 나와.`,
      ];
    if (!f.sunFinal && !f.midDoorOpen && (!f.sunLeverReady || !f.moonLeverReady))
      return [
        "원반 두 개가 생겼지? 가운데 벽 양쪽에 모양 구멍이 빈 레버가 있어.",
        "해 원반은 낮의 방 레버, 달 원반은 친구 쪽 밤의 방 레버에 맞아. 원반을 들고 레버를 눌러.",
        "해 원반을 고르고 낮·동쪽 레버, 달 원반을 고르고 밤·서쪽 레버를 눌러 끼워.",
      ];
    if (!f.sunFinal && !f.midDoorOpen) {
      if (f.wedgeSun || f.wedgeMoon)
        return [
          "레버 하나는 나무 조각으로 고정해 뒀어. 이제 하나만 더 당기면 돼.",
          `${f.wedgeSun ? "낮" : "밤"}의 방 레버는 내려가 있어. 반대편 ${f.wedgeSun ? "밤" : "낮"}의 방으로 가 봐.`,
          f.wedgeSun ? "밤·서쪽 레버를 당겨." : "낮·동쪽 레버를 당겨.",
        ];
      if (!f.vanityOpen && !has("wedge"))
        return [
          "가운데 큰 문은 양쪽 레버가 함께 내려가야 열려. 혼자라면 레버를 고정할 무언가가 필요해.",
          "친구와 4초 안에 각자 레버를 당기면 돼. 아니면 밤·동쪽 화장대 서랍을 열어 봐 — 답은 낮·북쪽 해바라기 꼬리표의 번호 순서야.",
          `친구와 동시에 낮·동쪽, 밤·서쪽 레버를 당겨. 혼자라면 밤·동쪽 화장대 서랍에 ${josa(tagWord().join("·"), "을/를")} 맞춰 나무 조각을 얻어.`,
        ];
      return [
        "레버 두 개를 동시에 내리기만 하면 돼.",
        "친구와 4초 안에 각자 레버를 당기거나, 나무 조각으로 한쪽 레버를 고정해 둬.",
        "나무 조각을 들고 한쪽 레버를 눌러 고정한 뒤, 반대편 방 레버를 당겨. (친구와 4초 안에 함께 당겨도 돼.)",
      ];
    }
    if (!f.sunFinal && !f.sundialOpen)
      return [
        "큰 문이 열리며 밤의 방에도 햇살이 들었어. 어두워서 안 보이던 게 보일 거야.",
        "친구 쪽 방(밤·남쪽) 달 시계의 달 세 개를 봐. 밝은 쪽이 오른쪽이면 ⟳, 왼쪽이면 ⟲로 돌려 그 숫자에 멈추는 게 낮·남쪽 해시계 규칙이야.",
        `낮·남쪽 해시계: ${MOON_PHASES.map((p) => `${p.lit === "R" ? "오른쪽(⟳)" : "왼쪽(⟲)"}으로 ${p.n}`).join(" → ")}. 삼각 유리가 나와.`,
      ];
    if (!f.sunFinal && !f.chestOpen)
      return [
        "낮·서쪽 서랍장은 「밤의 벽에 사는 동물」을 원해. 친구 쪽 방 벽을 봐.",
        "친구 쪽 방(밤·동쪽) 촛불이 벽에 만든 그림자가 어떤 동물인지 물어봐. 그 동물 버튼만 눌러.",
        `낮·서쪽 서랍장 버튼: ${SHADOW_ANIMALS.join(" · ")}. 금색 받침이 나와.`,
      ];
    if (!f.sunFinal && !f.prismSet && !has("prism"))
      return [
        "삼각 유리는 혼자서는 똑바로 서지 않지.",
        "삼각 유리와 금색 받침을 합쳐 봐.",
        "삼각 유리를 고른 채 금색 받침을 누르면 프리즘이 된다.",
      ];
    if (!f.sunFinal && !f.prismSet)
      return [
        "프리즘은 햇빛을 받아야 일을 해.",
        "낮의 방에서 햇살이 가장 많이 드는 곳 — 서쪽 창틀에 받침 자국이 있어.",
        "프리즘을 고르고 낮·서쪽 햇살 창을 눌러.",
      ];
    if (!f.sunFinal && !f.starBoxOpen)
      return [
        "밤·남쪽 별 상자는 「낮의 무지개가 바닥에 새긴 차례」를 원해. 그건 낮의 방에 있어.",
        "낮·서쪽 햇살 창을 눌러 바닥 무지개 속 기호 네 개를 왼쪽부터 읽고, 친구에게 알려 줘.",
        `밤·남쪽 별 상자 기호 자물쇠: ${RAINBOW_CODE.join(" ")}. 거울 쪽지가 나와.`,
      ];
    if (!f.sunFinal && !f.noteRead)
      return [
        "글씨가 뒤집힌 쪽지라… 거울이 필요하겠지.",
        "밤·동쪽 화장대 위 둥근 거울에 쪽지를 비춰 봐.",
        "거울 쪽지를 고르고 밤·동쪽 화장대 거울을 눌러.",
      ];
    if (!f.sunFinal)
      return [
        "낮·북쪽 해 램프는 「밤이 거울 속에서 알려준 말」로 깨어나. 친구 쪽 방 거울을 떠올려.",
        `밤·동쪽 거울에 비친 쪽지의 영어 단어(${SUN_CLUE} 시간의 이름)를 낮·북쪽 해 램프 알파벳 다이얼에 맞춰.`,
        `낮·북쪽 해 램프에 ${josa(SUN_WORD, "을/를")} 맞춰.`,
      ];
    if (!f.shelfOpen)
      return [
        "낮·남쪽 책장 스위치는 「캄캄한 밤에도 스스로 빛나는 것」만 깨워. 친구 쪽 방 천장을 봐.",
        "친구 쪽 방(밤·북쪽) 행성 모빌에서 연둣빛으로 빛나는 행성만 물어보고, 그 스위치만 켜.",
        `낮·남쪽 책장 스위치: ${GLOWING.join(" · ")}만 켜.`,
      ];
    return [
      "밤·북쪽 달 램프는 「낮의 책장이 감춘 숫자」를 원해. 그건 낮의 방에 있어.",
      "낮·남쪽 책장 뒤 판의 로마 숫자를 친구에게 읽어 주고, 1, 2, 3 같은 숫자로 바꿔 달 램프에 넣어. (Ⅰ=1, Ⅴ=5, Ⅹ=10)",
      `${ROMAN_PLAQUE.join(" ")} → 밤·북쪽 달 램프에 ${josa(MOON_CODE, "을/를")} 맞춰.`,
    ];
  },
};
