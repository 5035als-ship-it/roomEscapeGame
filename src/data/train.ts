import { gift, giftNote } from "../engine/easy";
import type { Ctx, GameState, Room } from "../engine/types";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { settings } from "../engine/settings";
import { toTrain } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, curtain, defs, dg, frame, glow, ground, hg, ink, knob, metal, metalV, moulding, panelling, paper, pattern, rng, slab, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 (2D·3D·힌트가 모두 여기 값을 쓴다) ───────────────────────── */

/** 다시 하면 바뀌는 답 묶음. 0 번이 처음 답. months 는 엽서(CARDS 차례)의 도장, late 는 마지막에 더 걸리는 시간 */
const VERSIONS: { months: number[]; signals: string[]; grid: number[][]; holes: [number, number][]; late: number }[] = [
  { months: [9, 3, 12, 6], signals: ["G", "B", "Y", "R"], grid: [[3, 9, 1, 8], [5, 7, 4, 6], [2, 6, 8, 1], [9, 4, 2, 7]], holes: [[0, 1], [2, 3], [3, 0]], late: 0 },
  { months: [8, 5, 11, 2], signals: ["B", "R", "G", "Y"], grid: [[8, 2, 5, 3], [6, 1, 9, 4], [4, 7, 3, 5], [1, 8, 6, 2]], holes: [[0, 2], [2, 3], [3, 0]], late: 1 },
  { months: [7, 10, 12, 4], signals: ["Y", "G", "R", "B"], grid: [[2, 6, 7, 5], [8, 3, 5, 9], [4, 1, 6, 7], [5, 9, 4, 3]], holes: [[0, 1], [2, 3], [3, 0]], late: 2 },
];

export interface Station { id: string; name: string; /** 320×210 역 지도 위의 자리 */ x: number; y: number }
export const STATIONS: Station[] = [
  { id: "forest", name: "숲", x: 44, y: 56 },
  { id: "mtn", name: "산", x: 122, y: 48 },
  { id: "sea", name: "바다", x: 200, y: 58 },
  { id: "castle", name: "성", x: 276, y: 48 },
  { id: "desert", name: "사막", x: 46, y: 146 },
  { id: "moon", name: "달", x: 124, y: 154 },
  { id: "cloud", name: "구름", x: 204, y: 146 },
  { id: "island", name: "섬", x: 276, y: 154 },
];
export const station = (id: string) => STATIONS.find((s) => s.id === id)!;
const RAILS: [string, string][] = [["forest", "mtn"], ["mtn", "sea"], ["sea", "castle"], ["desert", "moon"], ["moon", "cloud"], ["cloud", "island"], ["forest", "desert"], ["mtn", "desert"], ["desert", "sea"], ["sea", "cloud"], ["castle", "island"], ["mtn", "moon"]];
/** 산에서 구름으로 바로 가는 길은 하나가 그 길로 간 묶음에만 있다 */
const rails = (): [string, string][] => (ROUTE[2] === "mtn" ? [...RAILS, ["mtn", "cloud"]] : RAILS);

/** 하나의 그림엽서. 놓인 차례는 뒤섞여 있고, 도장의 달을 보고 차례를 맞춘다 */
export const CARDS = [
  { st: "sea", month: 9, text: "고래가 물을 푸! 뿜었어. 오빠가 봤으면 깜짝 놀라 넘어졌을걸?" },
  { st: "mtn", month: 3, text: "눈 덮인 산이야. 내가 야호! 하면 산도 야호! 해." },
  { st: "cloud", month: 12, text: "드디어 구름 위야! 여기 우체국에서 편지를 잔뜩 부칠 거야." },
  { st: "desert", month: 6, text: "모래밭이 끝이 없어. 낙타가 내 모자를 먹어 버렸어!" },
];
/** 하나가 지나간 역 (이른 달부터) */
const routeNow = () => [...CARDS].sort((a, b) => a.month - b.month).map((c) => c.st);
export let ROUTE = routeNow();
const routeNames = (sep = " → ") => ROUTE.map((id) => station(id).name).join(sep);

/** 창밖 신호등이 지나간 순서 (LOCK_COLORS 기호) */
export let SIGNALS = VERSIONS[0].signals;
const signalNames = () => SIGNALS.map((c) => LOCK_COLORS[c][0]);

/** 별자리표의 숫자와, 차장이 표에 뚫는 구멍 자리 [칸, 줄] */
export let GRID = VERSIONS[0].grid;
export let HOLES = VERSIONS[0].holes;
const bagCode = () => [...HOLES].sort((a, b) => a[0] - b[0]).map(([c, r]) => GRID[r][c]).join("");

const DEPART = { h: 3, m: 40 };
const two = (n: number) => String(n).padStart(2, "0");
export const DEPART_TEXT = `${two(DEPART.h)}:${two(DEPART.m)}`;
/** 마지막에 구름이 많아서 더 걸리는 시간 */
let LATE = VERSIONS[0].late;
const lateName = () => ["", "한 시간", "두 시간"][LATE];
/** 떠난 시각 + 역마다 한 시간 (+ 더 걸리는 시간) */
const arriveHour = () => DEPART.h + ROUTE.length + LATE;
const arrive = () => `${two(arriveHour())}${two(DEPART.m)}`;
const arriveText = () => `${two(arriveHour())}:${two(DEPART.m)}`;

/** 하나가 앉았던, 방석이 볼록한 자리 */
export const HANA_SEAT = 2;
export const HANA_BAG = 1;
/** 멈춤 장치의 등이 초록인가 */
export const brakeReady = (s: GameState) => !!s.flags.routeDone && !!s.flags.arrivalDone;

/* ───────────────────────── 그림 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500", more = "") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"${more}>${inner}${defs()}</svg>`;
/** 3D 에서 그림으로 쓸 때 */
export const sheetSvg = (w: number, h: number, inner: string) => svg(inner, `0 0 ${w} ${h}`);

export function star(cx: number, cy: number, R: number, r = R * 0.45) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const q = i % 2 ? r : R;
    return `${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}
const moonPath = (x: number, y: number, r: number) => `M${x - r * 0.2} ${y - r}A${r} ${r} 0 1 0 ${x + r} ${y + r * 0.35}A${r * 0.82} ${r * 0.82} 0 0 1 ${x - r * 0.2} ${y - r}Z`;

const NAVY = "#3450a8";
const WALNUT = "#a8643a";
const DARK = "#7d4526";
const GOLD = "#e0b354";
const LINE = "#4a2c10";
const LOOK: Look = { light: "#fff0c4", lightPower: 0.5, edge: "#170d20", edgePower: 0.36, tagBg: "#1c2658", tagFg: "#fff0c8", tagY: 56 };

/** 폭신한 구름 한 덩이 */
const puff = (x: number, y: number, k: number, c: string, o = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}" opacity="${o}"><ellipse cx="0" cy="6" rx="46" ry="12"/><circle cx="-20" cy="-2" r="14"/><circle cx="2" cy="-10" r="19"/><circle cx="24" cy="-1" r="13"/></g>`;

/** 별밤을 달리는 창밖 (x,y,w,h 안. 모서리가 둥근 기차 창) */
function pane(id: string, x: number, y: number, w: number, h: number, o: { seed?: number; moon?: [number, number, number]; extra?: string; r?: number } = {}) {
  const r = rng(o.seed ?? 3);
  const n = Math.round((w * h) / 620);
  const stars = Array.from({ length: n }, (_, i) => {
    const [sx, sy] = [(x + 4 + r() * (w - 8)).toFixed(1), (y + 4 + r() * h * 0.72).toFixed(1)];
    return i % 9 === 4 ? `<polygon points="${star(+sx, +sy, 5, 1.7)}" fill="#fff6cf"/>` : `<circle cx="${sx}" cy="${sy}" r="${(0.7 + r() * 1.3).toFixed(1)}" fill="#fff" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
  }).join("");
  const m = o.moon;
  const moon = m ? `${glow(m[0], m[1], m[2] * 3, "#fff2c0", 0.7)}<path d="${moonPath(m[0], m[1], m[2])}" fill="#fff0b4" stroke="#fffbe2" stroke-width="1.2"/>` : "";
  const sea = [0, 1, 2, 3, 4].map((i) => puff(x + (w * (i + 0.2 + r() * 0.6)) / 5, y + h - 12 + r() * 10, 0.8 + r() * 0.5, "#8f98dc", 0.9)).join("") + [0, 1, 2, 3].map((i) => puff(x + (w * (i + 0.1 + r() * 0.7)) / 4, y + h + 6, 0.95 + r() * 0.4, "#c6caf4")).join("");
  const rr = o.r ?? 18;
  return `<clipPath id="tr${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rr}"/></clipPath>
    <rect x="${x - 13}" y="${y - 13}" width="${w + 26}" height="${h + 26}" rx="${rr + 12}" fill="${vg(tone(WALNUT, 0.3), tone(WALNUT, -0.24))}" stroke="${ink(WALNUT)}" stroke-width="2.4"/>
    <rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="${rr + 6}" fill="none" stroke="${GOLD}" stroke-width="4"/><rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="${rr + 6}" fill="none" stroke="#fff3c8" stroke-width="1.2" opacity=".8"/>
    <g clip-path="url(#tr${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#182263", "#33479f", "#6d78c4", "#b9a4d4")}"/>${stars}${moon}${puff(x + w * 0.22, y + h * 0.42, 0.7, "#a9b2ea", 0.55)}${puff(x + w * 0.74, y + h * 0.56, 0.9, "#a9b2ea", 0.5)}${sea}${o.extra ?? ""}
    <path d="M${x + w * 0.12} ${y + h}L${x + w * 0.3} ${y}H${x + w * 0.4}L${x + w * 0.22} ${y + h}Z" fill="#fff" opacity=".09"/></g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rr}" fill="none" stroke="#1a1026" stroke-width="2.6" opacity=".7"/>`;
}
/** 창 위의 주름 장식과 양쪽 커튼 */
function drapes(x: number, y: number, w: number, h: number) {
  const n = Math.round(w / 46);
  const s = w / n;
  return `${curtain(x, y + 6, 34, h, "#c23a4e", -1)}${curtain(x + w - 34, y + 6, 34, h, "#c23a4e", 1)}
    ${Array.from({ length: n }, (_, i) => `<path d="M${(x + i * s).toFixed(1)} ${y}H${(x + (i + 1) * s).toFixed(1)}V${y + 16}Q${(x + (i + 0.5) * s).toFixed(1)} ${y + 36} ${(x + i * s).toFixed(1)} ${y + 16}Z" fill="${vg("#d8566a", "#a42c40")}" stroke="#5a1420" stroke-width="1.6"/><path d="M${(x + i * s + 2).toFixed(1)} ${y + 17}Q${(x + (i + 0.5) * s).toFixed(1)} ${y + 35} ${(x + (i + 1) * s - 2).toFixed(1)} ${y + 17}" fill="none" stroke="${GOLD}" stroke-width="3"/>`).join("")}
    <rect x="${x - 8}" y="${y - 6}" width="${w + 16}" height="9" rx="4.5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>${knob(x - 8, y - 1.5, 7)}${knob(x + w + 8, y - 1.5, 7)}`;
}
/** 천장에 매달린 둥근 등 */
const globe = (x: number, y = 44) => `<g pointer-events="none">${glow(x, y + 26, 88, "#ffe7a0", 0.75)}<path d="M${x} 20V${y}" stroke="#5a3e12" stroke-width="6"/><path d="M${x} 20V${y}" stroke="${GOLD}" stroke-width="3"/><path d="M${x - 13} ${y + 9}Q${x} ${y - 8} ${x + 13} ${y + 9}Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><circle cx="${x}" cy="${y + 22}" r="16" fill="${ball("#fff1c0")}" stroke="#c99a48" stroke-width="1.8"/></g>`;

/** 객실 바탕: 둥근 천장, 나무 벽, 허리 띠, 마루와 남색 깔개 */
function wall(label: string, inner: string, back = "") {
  const veneer = Array.from({ length: 5 }, (_, i) => {
    const x = i * 160;
    return `${wood(x + 1, 52, 158, 246, WALNUT, { dir: "v", line: 0, gloss: 0, r: 0 })}<path d="M${x} 52V298" stroke="${tone(WALNUT, -0.5)}" stroke-width="2.4"/><rect x="${x + 13}" y="66" width="134" height="218" rx="10" fill="none" stroke="${tone(WALNUT, -0.42)}" stroke-width="3.4" opacity=".7"/><rect x="${x + 13}" y="66" width="134" height="218" rx="10" fill="none" stroke="#efcf86" stroke-width="1.6"/>`;
  }).join("");
  const rib = Array.from({ length: 11 }, (_, i) => `<path d="M${i * 80} 0Q${i * 80 + (i - 5) * 2} 20 ${i * 80 + (i - 5) * 3} 38" stroke="#c9ac74" stroke-width="2" fill="none" opacity=".7"/>`).join("");
  const rugStar = [0.2, 0.46, 0.78].flatMap((t) => [-2, -1, 0, 1, 2].map((i) => {
    const y = 412 + 88 * t, x = 400 + i * (104 + 40 * t);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1 .5)"><polygon points="${star(0, 0, 11 + 7 * t)}" fill="#f0c964"/></g>`;
  })).join("");
  return svg(`${sceneDefs("tr", LOOK)}
    <rect width="800" height="42" fill="${vg("#e9d6ac", "#fff6de")}"/>${rib}
    ${veneer}${moulding(36, 18, GOLD)}
    ${panelling(300, 102, DARK, 5)}
    ${boards(402, "#9c6238", 9)}
    <g pointer-events="none"><path d="M118 410H682L786 500H14Z" fill="${vg("#24357c", "#3450a8")}" stroke="#152154" stroke-width="2"/><path d="M130 414H670L762 500M130 414L38 500" fill="none" stroke="#f0c964" stroke-width="3.4"/><path d="M142 418H658L738 500M142 418L62 500" fill="none" stroke="#f0c964" stroke-width="1.4"/>${rugStar}</g>
    ${back}${objects("tr", inner)}${finish("tr", label, LOOK)}`);
}

/* ───────────────────────── 역 그림 · 엽서 · 표 · 지도 ───────────────────────── */

/** 역마다 동그란 그림 (가운데 0,0 · 반지름 28) */
export function stationArt(id: string): string {
  const disc = (c: string) => `<circle r="28" fill="${c}"/>`;
  /** 동그라미 아래쪽을 채우는 땅·바다 */
  const land = (y: number, c: string, bend = 6) => {
    const x = Math.sqrt(28 * 28 - y * y).toFixed(1);
    return `<path d="M-${x} ${y}Q0 ${y - bend} ${x} ${y}A28 28 0 0 1 -${x} ${y}Z" fill="${c}"/>`;
  };
  const F = (d: string, c: string, s = "") => `<path d="${d}" fill="${c}"${s ? ` stroke="${s}" stroke-width="1.6" stroke-linejoin="round"` : ""}/>`;
  const art: Record<string, () => string> = {
    mtn: () => `${disc("#c3e2f8")}${F("M-25 12L-9 -15L1 0L9 -11L25 12A28 28 0 0 1 -25 12Z", "#7089b6", "#3c5078")}${F("M-9 -15L-16 -3L-11 -6L-7 -2L-2 -5ZM9 -11L4 -4L9 -6L15 -3Z", "#fff")}${land(17, "#8fbf72")}`,
    forest: () => `${disc("#dcf2c8")}${land(12, "#8cc06a")}${[[-13, 14, 0.9], [13, 13, 0.85], [0, 17, 1.15]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${F("M-2.6 0V-7H2.6V0Z", "#7a4a26")}${F("M-10 -5L0 -21L10 -5ZM-8 -14L0 -30L8 -14Z", "#3f8f4a", "#1f5a2c")}</g>`).join("")}`,
    sea: () => `${disc("#d3f0fb")}${land(3, "#4b9bd8")}${F("M-15 9Q-16 -7 2 -7Q15 -6 17 7Q20 6 23 1Q24 11 16 14H-8Q-14 14 -15 9Z", "#2f5fa8", "#173a70")}<circle cx="-7" cy="2" r="2" fill="#fff"/><path d="M-3 -9Q-5 -18 -11 -17M-3 -9Q-3 -19 4 -19" fill="none" stroke="#4b9bd8" stroke-width="3" stroke-linecap="round"/><path d="M-26 9q5 -4 9 0t9 0t9 0t9 0t9 0t8 -2" transform="translate(0 7)" fill="none" stroke="#d3f0fb" stroke-width="2.4"/>`,
    castle: () => `${disc("#eadcf8")}${land(15, "#9cc878")}${F("M-17 17V-5H-13V-9H-9V-5H-6V-1H6V-5H9V-9H13V-5H17V17Z", "#c9b6e6", "#5c4684")}${F("M-19 -7L-11.5 -20L-4 -7ZM4 -7L11.5 -20L19 -7Z", "#e0607a", "#84283c")}${F("M-4 17V9A4 4 0 0 1 4 9V17Z", "#5c4684")}`,
    desert: () => `${disc("#ffe9b0")}<circle cx="13" cy="-12" r="6.5" fill="#ff9d4a"/>${land(3, "#e9b45e", 12)}${land(13, "#d8964a", -8)}<path d="M-9 15V-12M-9 2H-17V-5M-9 6H-2V-3" fill="none" stroke="#2f6e3c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M-9 14V-12M-9 2H-17V-5M-9 6H-2V-3" fill="none" stroke="#55a862" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    moon: () => `${disc("#2a3a8c")}<path d="${moonPath(-3, 0, 16)}" fill="#ffe99a" stroke="#fff8d8" stroke-width="1.4"/><polygon points="${star(12, -12, 6)}" fill="#fff"/><circle cx="17" cy="8" r="2" fill="#fff"/><circle cx="-18" cy="-14" r="1.8" fill="#fff"/>`,
    cloud: () => `${disc("#7db8f0")}<g fill="#fff" stroke="#4a86c4" stroke-width="1.6"><path d="M-17 11A8 8 0 0 1 -15 -4A11 11 0 0 1 5 -9A9 9 0 0 1 17 -2A7 7 0 0 1 17 11Z"/></g><path d="M-10 4Q-8 -2 -2 -2" fill="none" stroke="#cfe4f8" stroke-width="2.6" stroke-linecap="round"/>`,
    island: () => `${disc("#d0f4f4")}${land(6, "#3fa9c4")}<ellipse cx="0" cy="11" rx="19" ry="7" fill="#f2d28a" stroke="#a87c3a" stroke-width="1.4"/><path d="M1 10Q-3 -2 3 -10" fill="none" stroke="#7a4a26" stroke-width="4" stroke-linecap="round"/>${F("M3 -10Q-8 -18 -15 -8Q-6 -11 3 -10Q-3 -22 9 -21Q4 -16 3 -10Q15 -18 19 -6Q12 -11 3 -10Z", "#3f9a50", "#1f5a2c")}`,
  };
  return `${art[id]()}<circle r="28" fill="none" stroke="#3a2a14" stroke-width="2.6"/><path d="M-19 -17A25.5 25.5 0 0 1 4 -25" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>`;
}

/** 엽서 앞면 160×100: 그림과 날짜 도장 */
export function postcardArt(i: number): string {
  const c = CARDS[i];
  const hana = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cx="-9" cy="-25" r="4" fill="#5a3a22"/><circle cx="9" cy="-25" r="4" fill="#5a3a22"/><circle cy="-25" r="8.5" fill="#5a3a22"/><circle cy="-22.5" r="7.2" fill="#ffd9b0"/><circle cx="-2.6" cy="-22.5" r="1.1" fill="#3a2414"/><circle cx="2.6" cy="-22.5" r="1.1" fill="#3a2414"/><path d="M-6 -15H6L9 0H-9Z" fill="#3f5fa8"/><path d="M-6 -13L-13 -20M6 -13L13 -20" stroke="#ffd9b0" stroke-width="3" stroke-linecap="round"/></g>`;
  const pic: Record<string, () => string> = {
    mtn: () => `<rect width="160" height="100" fill="${vg("#8ec6f0", "#dff2fc")}"/><path d="M-6 84L40 22L66 56L92 16L166 84Z" fill="${vg("#8ba0c8", "#5c74a4")}"/><path d="M40 22L26 41L36 38L43 46L52 38ZM92 16L77 38L88 34L98 43L106 32Z" fill="#fff"/><path d="M0 78Q50 66 90 80T160 76V100H0Z" fill="#fbfdff"/>${hana(62, 92)}`,
    desert: () => `<rect width="160" height="100" fill="${vg("#ffc27a", "#ffedbe")}"/><circle cx="34" cy="28" r="12" fill="#ff8f3e"/><path d="M0 62Q46 38 92 62T160 54V100H0Z" fill="#eab45c"/><path d="M0 82Q60 62 110 82T160 78V100H0Z" fill="#d5954a"/><path d="M22 78V46M22 64H12V54M22 68H32V58" fill="none" stroke="#3f8f50" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M92 86V70Q92 60 98 62Q100 50 107 60Q112 50 118 61Q124 62 125 58L127 48H138V54H132L129 70Q127 74 122 74V86M98 74V86M118 74V86" fill="#b9763a" stroke="#7a4a1e" stroke-width="2" stroke-linejoin="round"/>${hana(70, 92, 0.86)}`,
    sea: () => `<rect width="160" height="100" fill="${vg("#9ad8f4", "#e6f8fc")}"/><path d="M0 58Q20 50 40 58T80 58T120 58T160 58V100H0Z" fill="#3f8fd0"/><path d="M44 74Q42 42 82 42Q112 44 118 70Q126 68 132 56Q136 78 118 84H58Q46 84 44 74Z" fill="#2f5aa0" stroke="#173a70" stroke-width="2"/><path d="M52 80Q80 88 112 80Q100 90 76 90Q58 90 52 80Z" fill="#cfe2f4"/><circle cx="60" cy="64" r="3" fill="#fff"/><path d="M78 40Q76 18 60 20M78 40Q80 16 98 20" fill="none" stroke="#e6f8fc" stroke-width="6" stroke-linecap="round"/><path d="M0 88Q20 80 40 88T80 88T120 88T160 88V100H0Z" fill="#2c74b4"/>`,
    cloud: () => `<rect width="160" height="100" fill="${vg("#5a9ae0", "#bfe0fa")}"/>${puff(30, 30, 0.7, "#fff", 0.9)}${puff(80, 92, 1.7, "#fff")}${puff(140, 88, 1.1, "#eef6ff")}${puff(16, 90, 1, "#eef6ff")}<rect x="86" y="46" width="34" height="26" fill="#fff4de" stroke="#a8703a" stroke-width="1.6"/><path d="M80 48L103 30L126 48Z" fill="#e0584a" stroke="#8a2c22" stroke-width="1.6"/><rect x="98" y="56" width="10" height="16" fill="#4a78c0"/>${hana(58, 78)}`,
  };
  return `${pic[c.st]()}<rect x="2.5" y="2.5" width="155" height="95" fill="none" stroke="#fffaf0" stroke-width="5"/><g transform="translate(136 25) rotate(8)"><circle r="19" fill="#fffaf0" opacity=".93"/><circle r="17" fill="none" stroke="#b0303c" stroke-width="2"/><circle r="13.8" fill="none" stroke="#b0303c" stroke-width="1"/><text y="5" font-size="14" font-weight="bold" text-anchor="middle" fill="#b0303c">${c.month}월</text></g>`;
}

/** 기차표 272×200. 구멍은 별자리표의 숫자 칸(68×50)과 딱 맞는다 */
export function ticketArt(punched: boolean): string {
  const at = HOLES.map(([c, r]) => [c * 68 + 34, r * 50 + 25]);
  const edge = Array.from({ length: 11 }, (_, i) => `<circle cx="0" cy="${i * 20}" r="5" fill="#000"/><circle cx="272" cy="${i * 20}" r="5" fill="#000"/>`).join("");
  return `<mask id="trTicket"><rect width="272" height="200" fill="#fff"/>${edge}${punched ? at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="19" fill="#000"/>`).join("") : ""}</mask>
    <g mask="url(#trTicket)"><rect width="272" height="200" fill="${dg("#ffeec0", "#f2cf86")}"/><rect x="11" y="8" width="250" height="184" rx="6" fill="none" stroke="#a8622a" stroke-width="2.4"/>
    <text x="100" y="36" font-size="23" font-weight="bold" text-anchor="middle" fill="#2c3f8f">밤하늘 기차</text><path d="M22 47H200" stroke="#a8622a" stroke-width="1.6" stroke-dasharray="4 3"/>
    <text x="170" y="70" font-size="14" text-anchor="middle" fill="#6a3f18">떠나는 시각 (새벽)</text><text x="170" y="116" font-size="47" font-weight="bold" text-anchor="middle" fill="#b0303c">${DEPART_TEXT}</text><text x="170" y="141" font-size="15" font-weight="bold" text-anchor="middle" fill="#6a3f18">${DEPART.h}시 ${DEPART.m}분</text>
    <text x="72" y="176" font-size="15" font-weight="bold" text-anchor="middle" fill="#2c3f8f">손님 이름: 하루</text><polygon points="${star(236, 164, 17)}" fill="#3450a8"/><text x="236" y="170" font-size="14" font-weight="bold" text-anchor="middle" fill="#ffe99a">H</text>
    ${punched ? "" : at.map(([x, y]) => `<polygon points="${star(x, y, 14)}" fill="none" stroke="#a8622a" stroke-width="1.8" stroke-dasharray="3 2.5"/>`).join("")}</g>
    ${punched ? at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="19" fill="none" stroke="#8a4a1c" stroke-width="2.6"/>`).join("") : ""}`;
}

/** 별자리표 300×258: 별마다 숫자가 하나씩. 칸 하나는 68×50, 왼쪽 위 칸이 (14,46) 에서 시작한다 */
export function chartArt(): string {
  const at = (c: number, r: number) => [14 + c * 68 + 34, 46 + r * 50 + 25];
  const links = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 2, 1], [2, 1, 3, 0], [0, 1, 0, 2], [0, 2, 1, 2], [1, 2, 1, 3], [2, 2, 3, 2], [3, 2, 3, 3], [2, 2, 2, 3], [3, 1, 3, 2], [0, 2, 0, 3]];
  const r = rng(12);
  return `<rect width="300" height="258" rx="8" fill="${vg("#1d2a6c", "#33479f")}"/>${Array.from({ length: 46 }, () => `<circle cx="${(6 + r() * 288).toFixed(1)}" cy="${(6 + r() * 246).toFixed(1)}" r="${(0.6 + r()).toFixed(1)}" fill="#fff" opacity=".6"/>`).join("")}
    <text x="150" y="31" font-size="23" font-weight="bold" text-anchor="middle" fill="#ffe99a">별자리표</text>
    ${links.map(([a, b, c, d]) => { const [p, q] = [at(a, b), at(c, d)]; return `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}" stroke="#9fb0ee" stroke-width="1.6" stroke-dasharray="4 3" opacity=".7"/>`; }).join("")}
    ${GRID.flatMap((row, y) => row.map((n, x) => { const [cx, cy] = at(x, y); return `<circle cx="${cx}" cy="${cy}" r="19.5" fill="#fff3c4" stroke="#c99a3c" stroke-width="2.2"/><text x="${cx}" y="${cy + 8.5}" font-size="24" font-weight="bold" text-anchor="middle" fill="#22307c">${n}</text>`; })).join("")}`;
}

/** 역 지도 바탕 320×210. lit = 지나간 길 (다 맞혔을 때) */
export function routeArt(done: boolean, icons = true): string {
  const seg = (a: string, b: string) => { const [p, q] = [station(a), station(b)]; return `M${p.x} ${p.y}L${q.x} ${q.y}`; };
  const road = ROUTE.slice(1).map((id, i) => seg(ROUTE[i], id)).join("");
  const r = rng(31);
  return `<rect width="320" height="210" rx="8" fill="${vg("#22347e", "#3b56b0")}"/>${Array.from({ length: 34 }, () => `<circle cx="${(4 + r() * 312).toFixed(1)}" cy="${(4 + r() * 202).toFixed(1)}" r="${(0.6 + r() * 0.8).toFixed(1)}" fill="#fff" opacity=".55"/>`).join("")}
    <path d="${rails().map(([a, b]) => seg(a, b)).join("")}" stroke="#141f58" stroke-width="8" fill="none"/><path d="${rails().map(([a, b]) => seg(a, b)).join("")}" stroke="#a9b8f0" stroke-width="5" fill="none"/><path d="${rails().map(([a, b]) => seg(a, b)).join("")}" stroke="#3b56b0" stroke-width="2.4" stroke-dasharray="4 4" fill="none"/>
    ${done ? `<path d="${road}" stroke="#ffd84a" stroke-width="15" opacity=".35" fill="none" stroke-linecap="round"/><path d="${road}" stroke="#ffe27a" stroke-width="7" fill="none" stroke-linecap="round"/><path d="${road}" stroke="#fffbe0" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : ""}
    ${icons ? STATIONS.map((s) => { const on = done && ROUTE.includes(s.id); return `${on ? glow(s.x, s.y, 44, "#ffe27a", 0.95) : ""}<g transform="translate(${s.x} ${s.y}) scale(.86)">${stationArt(s.id)}</g>${on ? `<circle cx="${s.x}" cy="${s.y}" r="26.5" fill="none" stroke="#ffe27a" stroke-width="4"/>` : ""}<text x="${s.x}" y="${s.y + 42}" font-size="15" font-weight="bold" text-anchor="middle" fill="#fff" stroke="#17225c" stroke-width="3.5" paint-order="stroke">${s.name}</text>`; }).join("") : ""}`;
}

/** 도착 시계의 글자판 200×64 */
export function arrivalArt(done: boolean): string {
  const chars = done ? [...arriveText()] : ["-", "-", ":", "-", "-"];
  const xs = [66, 94, 116, 138, 166];
  return `<rect width="200" height="64" rx="6" fill="${vg("#23283e", "#12162a")}"/><text x="26" y="29" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffe99a">도착</text><text x="26" y="48" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffe99a">시각</text>
    ${chars.map((c, i) => (c === ":" ? `<text x="${xs[i]}" y="44" font-size="34" font-weight="bold" text-anchor="middle" fill="${done ? "#8dffb0" : "#ffcf5a"}">:</text>` : `<rect x="${xs[i] - 12.5}" y="10" width="25" height="44" rx="3" fill="${vg("#3c4260", "#272c46")}" stroke="#0a0c18" stroke-width="1.4"/><text x="${xs[i]}" y="44" font-size="34" font-weight="bold" text-anchor="middle" fill="${done ? "#8dffb0" : "#ffcf5a"}">${c}</text><path d="M${xs[i] - 12.5} 32H${xs[i] + 12.5}" stroke="#0a0c18" stroke-width="1.6" opacity=".7"/>`)).join("")}`;
}

/** 기차 식당 차림표 108×126 */
export const menuArt = () => `<rect x="6" y="6" width="96" height="114" fill="none" stroke="#b0303c" stroke-width="2"/><text x="54" y="30" font-size="17" font-weight="bold" text-anchor="middle" fill="#b0303c">기차 식당</text><path d="M16 38H92" stroke="#b0303c" stroke-width="1.4"/>${["별사탕 주스", "달걀 달빵", "구름 솜사탕"].map((t, i) => `<text x="54" y="${56 + i * 18}" font-size="13.5" text-anchor="middle" fill="#3a2a14">${t}</text>`).join("")}<path d="M41 100H69L65 115H45Z" fill="#8fb8e8" stroke="#2c4a80" stroke-width="1.6"/><path d="M69 103q8 1 5 7q-3 3 -7 2" fill="none" stroke="#2c4a80" stroke-width="2"/>`;
/** 50년 전 사진 112×122: 로봇 차장과 어린 하나 */
export const photoArt = () => `<rect width="112" height="122" fill="${dg("#f4e2bc", "#d9bd8c")}"/><path d="M0 96Q60 86 112 96V122H0Z" fill="#b8925a"/><rect y="26" width="112" height="46" fill="#6a7ba8"/><rect y="34" width="112" height="6" fill="#c9a45a"/>${[8, 40, 72].map((x) => `<rect x="${x}" y="44" width="24" height="17" rx="2" fill="#fff0c0" stroke="#4a3a20" stroke-width="1.2"/>`).join("")}
  <g transform="translate(34 116)"><rect x="-13" y="-34" width="26" height="30" rx="9" fill="#4a5a8c" stroke="#2a2440" stroke-width="1.6"/><path d="M-8 -5V0M8 -5V0" stroke="#2a2440" stroke-width="5"/><rect x="-14" y="-60" width="28" height="26" rx="10" fill="#f0ecdc" stroke="#4a4440" stroke-width="1.6"/><path d="M-15 -56Q-14 -68 0 -68Q14 -68 15 -56Z" fill="#4a5a8c" stroke="#2a2440" stroke-width="1.4"/><circle cx="-5" cy="-48" r="2.6" fill="#2a2440"/><circle cx="5" cy="-48" r="2.6" fill="#2a2440"/><path d="M-4 -41Q0 -38 4 -41" fill="none" stroke="#2a2440" stroke-width="1.5"/></g>
  <g transform="translate(76 118)"><path d="M-4 -2V0M4 -2V0" stroke="#5a3a22" stroke-width="4"/><circle cx="-10" cy="-34" r="4.5" fill="#5a3a22"/><circle cx="10" cy="-34" r="4.5" fill="#5a3a22"/><circle cy="-35" r="9.5" fill="#5a3a22"/><circle cy="-32" r="8" fill="#ffe0b8"/><circle cx="-3" cy="-32" r="1.2" fill="#2a1a0c"/><circle cx="3" cy="-32" r="1.2" fill="#2a1a0c"/><path d="M-3 -28Q0 -25 3 -28" fill="none" stroke="#a03a30" stroke-width="1.4"/><path d="M-7 -23H7L11 0H-11Z" fill="#5a6cae" stroke="#2a2f58" stroke-width="1.4"/><path d="M7 -20L16 -36" stroke="#ffe0b8" stroke-width="4" stroke-linecap="round"/></g>`;

/** 신호등 하나 (가운데 0,0). c 가 없으면 꺼진 등 */
const signalArt = (c?: string) => {
  const col = c ? LOCK_COLORS[c][1] : "#4a5068";
  return `<rect x="-4" y="26" width="8" height="70" fill="${metal("#8a90a8")}" stroke="#20243a" stroke-width="1.6"/>${c ? glow(0, 0, 62, tone(col, 0.35), 0.95) : ""}<rect x="-25" y="-28" width="50" height="58" rx="14" fill="${vg("#454c6a", "#22263c")}" stroke="#12162a" stroke-width="2.4"/><circle r="18" fill="${c ? ball(col) : ball("#4a5068")}" stroke="#0c0f1e" stroke-width="2.4"/><path d="M-22 -14Q0 -32 22 -14" fill="none" stroke="#12162a" stroke-width="5"/>`;
};

/* ───────────────────────── 장면 ───────────────────────── */

/** 로봇 차장. 발이 바닥(y 402), 가운데 x */
function robot(x: number, on: boolean) {
  const steel = "#dfe5f0", coat = "#2f49a0";
  const cap = `<path d="M-46 -34Q-52 -66 0 -68Q52 -66 46 -34Z" fill="${vg(tone(coat, 0.24), tone(coat, -0.1))}" stroke="${ink(coat)}" stroke-width="2.4"/><rect x="-47" y="-42" width="94" height="13" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><path d="M-44 -30H44Q50 -20 34 -19Q0 -26 -34 -19Q-50 -20 -44 -30Z" fill="${vg("#2a2f48", "#12152a")}" stroke="#0a0c18" stroke-width="1.8"/><polygon points="${star(0, -53, 10)}" fill="${ball("#ffd23f")}" stroke="#7a5410" stroke-width="1.4"/>`;
  const eyes = on
    ? [-19, 19].map((e) => `<circle cx="${e}" cy="4" r="13.5" fill="#fff" stroke="#2a3350" stroke-width="2.2"/><circle cx="${e}" cy="5" r="8.5" fill="${ball("#3aa0e8")}"/><circle cx="${e}" cy="5" r="4.2" fill="#101830"/><circle cx="${e - 3}" cy="1.5" r="2.6" fill="#fff"/>`).join("") + `<path d="M-13 25Q0 38 13 25Z" fill="#c2404e" stroke="#5a1420" stroke-width="1.8" stroke-linejoin="round"/>`
    : [-19, 19].map((e) => `<circle cx="${e}" cy="4" r="13.5" fill="#b9c2d6" stroke="#2a3350" stroke-width="2.2"/><path d="M${e - 9} 5Q${e} 13 ${e + 9} 5" fill="none" stroke="#2a3350" stroke-width="3" stroke-linecap="round"/>`).join("") + `<path d="M-8 28H8" stroke="#5a6480" stroke-width="3.2" stroke-linecap="round"/>`;
  const head = `<g transform="translate(0 -196) ${on ? "" : "rotate(9)"}"><rect x="-56" y="-8" width="112" height="26" rx="8" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="-48" y="-36" width="96" height="80" rx="34" fill="${vg("#f6f9ff", steel, "#a9b4cc")}" stroke="#48526e" stroke-width="2.6"/><path d="M-40 -8Q-38 -26 -20 -30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/>${on ? `<circle cx="-33" cy="21" r="7" fill="#ff9aa4" opacity=".75"/><circle cx="33" cy="21" r="7" fill="#ff9aa4" opacity=".75"/>` : ""}${eyes}${cap}</g>`;
  const arm = (s: number, up: boolean) => {
    const d = up ? `M${s * 52} -120Q${s * 84} -112 ${s * 82} -146` : `M${s * 52} -120Q${s * 74} -96 ${s * 68} -62`;
    const [hx, hy] = up ? [s * 82, -154] : [s * 68, -54];
    return `<path d="${d}" fill="none" stroke="${ink(coat)}" stroke-width="22" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${coat}" stroke-width="17" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".28" transform="translate(-4 -2)"/><circle cx="${hx}" cy="${hy}" r="12.5" fill="${ball("#f6f9ff")}" stroke="#48526e" stroke-width="2.2"/>`;
  };
  // 배에 있는 태엽 자리. 열쇠를 꽂으면 나비 모양 손잡이가 보인다
  const wind = on
    ? `<circle cy="-88" r="21" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><g fill="${ball("#f2c95c")}" stroke="#5a3e12" stroke-width="2"><circle cx="-14" cy="-88" r="11.5"/><circle cx="14" cy="-88" r="11.5"/></g><circle cx="-14" cy="-88" r="4" fill="#5a3e12"/><circle cx="14" cy="-88" r="4" fill="#5a3e12"/><circle cy="-88" r="5" fill="#fff3c8" stroke="#5a3e12" stroke-width="1.6"/>`
    : `<circle cy="-88" r="21" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><circle cy="-88" r="15" fill="none" stroke="#8a6420" stroke-width="1.6"/><circle cy="-92" r="6" fill="#1c1020"/><path d="M-3 -90H3L5 -76H-5Z" fill="#1c1020"/>`;
  return `<g transform="translate(${x} 402)">${ground(0, 0, 84, 10)}
    ${[-24, 24].map((f) => `<rect x="${f - 9}" y="-30" width="18" height="24" fill="${metal("#8f9ab4")}" stroke="#48526e" stroke-width="1.8"/><path d="M${f - 21} 0Q${f - 21} -17 ${f} -17Q${f + 21} -17 ${f + 21} 0Z" fill="${vg("#3a3f58", "#171a2c")}" stroke="#0a0c18" stroke-width="2"/>`).join("")}
    ${arm(-1, false)}${arm(1, on)}
    <path d="M-52 -140Q0 -160 52 -140Q66 -96 58 -46Q50 -20 0 -20Q-50 -20 -58 -46Q-66 -96 -52 -140Z" fill="${hg(tone(coat, -0.2), tone(coat, 0.26), tone(coat, -0.26))}" stroke="${ink(coat)}" stroke-width="2.6"/>
    <path d="M0 -146V-112M0 -64V-22" stroke="${ink(coat)}" stroke-width="2.4"/>${[-126, -52, -36].map((y) => `${knob(-13, y, 4.4)}${knob(13, y, 4.4)}`).join("")}
    <path d="M-60 -57Q0 -40 60 -57L59 -45Q0 -28 -59 -45Z" fill="#c23a4e" stroke="#5a1420" stroke-width="1.8"/>
    ${[-1, 1].map((s) => `<path d="M${s * 36} -145L${s * 60} -135L${s * 58} -126L${s * 34} -135Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
    <path d="M-20 -151L0 -139L20 -151L12 -128L0 -139L-12 -128Z" fill="#c23a4e" stroke="#5a1420" stroke-width="1.8" stroke-linejoin="round"/>
    ${wind}${head}
    ${on ? "" : `<g fill="#fff6d0" font-weight="bold" stroke="#4a2c10" stroke-width="3" paint-order="stroke"><text x="62" y="-236" font-size="20">z</text><text x="76" y="-254" font-size="26">Z</text></g>`}</g>`;
}

function northScene(s: GameState) {
  const f = s.flags;
  const open = !!f.stopped;
  const green = brakeReady(s);
  // 가운데 미닫이문. 멈추면 왼쪽 벽 속으로 들어가고 구름 역이 보인다
  const DX = 338, DY = 120, DW = 124, DH = 282;
  const clouds = `<rect x="${DX}" y="${DY}" width="${DW}" height="${DH}" fill="${vg("#7fbcf0", "#d6ecfb", "#fff2dc")}"/>${glow(DX + 92, DY + 60, 70, "#fff6cc", 1)}
    <g transform="translate(${DX + 66} 268)"><rect x="-24" y="-26" width="48" height="34" fill="#fff4de" stroke="#a8703a" stroke-width="1.6"/><path d="M-32 -24L0 -48L32 -24Z" fill="#e0584a" stroke="#8a2c22" stroke-width="1.8"/><rect x="-7" y="-12" width="14" height="20" rx="6" fill="#4a78c0"/></g>
    ${puff(DX + 60, 290, 1.1, "#fff")}${puff(DX + 20, 330, 1.2, "#f4f9ff")}${puff(DX + 104, 340, 1.2, "#fff")}${puff(DX + 60, 384, 1.5, "#fff")}${puff(DX + 30, 180, 0.5, "#fff", 0.9)}`;
  const leaf = `${wood(DX, DY, DW, DH, "#96532c", { dir: "v", r: 2 })}<rect x="${DX + 9}" y="${DY + 9}" width="${DW - 18}" height="${DH - 18}" rx="6" fill="none" stroke="#efcf86" stroke-width="2"/>
    ${bevel(DX + 20, 300, DW - 40, 82, "#a8643a", 8)}<polygon points="${star(400, 342, 20)}" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
    ${bevel(DX + DW - 23, 258, 13, 38, "#c99a45", 4, false, null)}`;
  const door = open
    ? `<g clip-path="url(#trDoor)">${clouds}<g transform="translate(-92 0)">${leaf}</g></g>${glow(400, 270, 120, "#fff6d8", 0.55)}`
    : `<g clip-path="url(#trDoor)">${leaf}</g>`;
  const windowInDoor = open ? "" : pane("Dw", DX + 24, 144, DW - 48, 104, { seed: 21, moon: [414, 176, 13], r: 30 });

  const brake = `<g data-hotspot="brake"><rect x="536" y="268" width="150" height="134" fill="transparent"/>
      ${ground(596, 402, 72)}
      ${wood(546, 386, 100, 16, DARK, { r: 3 })}
      <path d="M556 388L562 306Q563 298 572 298H620Q629 298 630 306L636 388Z" fill="${hg("#8a2430", "#dc5462", "#8a2430")}" stroke="#4a1018" stroke-width="2.6"/><path d="M566 380L571 309H616" fill="none" stroke="#fff" stroke-width="2" opacity=".4"/>
      <rect x="566" y="358" width="60" height="22" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><text x="596" y="374.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#3a2410">멈춤</text>
      ${green ? glow(578, 326, 44, "#7dffa0", 0.95) : glow(578, 326, 34, "#ff8a7a", 0.7)}<circle cx="578" cy="326" r="13" fill="${ball(green ? "#3fc866" : "#d8382e")}" stroke="#2a0c10" stroke-width="2.6"/>
      ${f.handleOn
        ? (f.stopped
          ? `<path d="M612 328L664 352" stroke="#3a3f52" stroke-width="13" stroke-linecap="round"/><path d="M612 328L664 352" stroke="#c6cede" stroke-width="8" stroke-linecap="round"/><circle cx="668" cy="354" r="13" fill="${ball("#e8433a")}" stroke="#5a1010" stroke-width="2"/>`
          : `<path d="M612 328L650 284" stroke="#3a3f52" stroke-width="13" stroke-linecap="round"/><path d="M612 328L650 284" stroke="#c6cede" stroke-width="8" stroke-linecap="round"/><circle cx="654" cy="280" r="13" fill="${ball("#e8433a")}" stroke="#5a1010" stroke-width="2"/>`) + knob(612, 328, 10, "#c6cede")
        : `<circle cx="612" cy="328" r="12" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="606.5" y="322.5" width="11" height="11" rx="1.5" fill="#1a0f14"/>`}
    </g>`;

  const pinned = f.cardsPinned ? [0, 1, 2, 3].map((i) => `<g transform="translate(${540 + i * 58} 262) rotate(${[-5, 4, -3, 6][i]}) scale(.31)">${paper(-6, -6, 172, 112)}${postcardArt(i)}</g>`).join("") : "";

  return wall("앞쪽 · 로봇 차장", `
    <clipPath id="trDoor"><rect x="${DX}" y="${DY}" width="${DW}" height="${DH}"/></clipPath>
    <g data-hotspot="door">${ground(400, 402, 88)}<rect x="${DX - 16}" y="${DY - 14}" width="${DW + 32}" height="${DH + 14}" rx="4" fill="${hg(tone(DARK, 0.1), tone(DARK, 0.3), tone(DARK, -0.1))}" stroke="${ink(DARK)}" stroke-width="2.6"/><rect x="${DX - 5}" y="${DY - 5}" width="${DW + 10}" height="${DH + 5}" fill="${metalV(GOLD)}"/>${door}${windowInDoor}<rect x="${DX}" y="${DY}" width="${DW}" height="${DH}" fill="none" stroke="#2a1408" stroke-width="2.6"/></g>
    <g data-hotspot="arrival"><g transform="translate(306 46) scale(.94)">${arrivalArt(!!f.arrivalDone)}</g>${frame(306, 46, 188, 60.2, 6, "#c99a48")}</g>
    <g data-hotspot="robot">${robot(176, !!f.robotOn)}</g>
    <g data-hotspot="route"><rect x="496" y="62" width="282" height="200" fill="transparent"/><g transform="translate(506 72) scale(.82)">${routeArt(!!f.routeDone)}</g>${frame(506, 72, 262.4, 172.2, 9, "#c99a48")}${pinned}</g>
    ${brake}
    <g data-hotspot="lantern"><rect x="700" y="290" width="70" height="112" fill="transparent"/>${ground(736, 402, 40)}
      ${wood(706, 356, 60, 10, WALNUT, { r: 3, gloss: 0.5 })}${[712, 750].map((x) => wood(x, 366, 9, 36, DARK, { dir: "v", r: 1 })).join("")}
      ${glow(736, 326, 46, "#ffd76a", 0.85)}<path d="M718 310Q736 282 754 310" fill="none" stroke="#5a3e12" stroke-width="4"/><path d="M718 310Q736 282 754 310" fill="none" stroke="${GOLD}" stroke-width="2"/><path d="M722 308H750L755 316H717Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><rect x="720" y="316" width="32" height="32" rx="3" fill="${vg("#fff6c4", "#ffd24e")}" stroke="#5a3e12" stroke-width="2"/><path d="M736 322Q743 333 739 341Q736 344 733 341Q729 333 736 322Z" fill="#ff9a2e"/><path d="M730 316V348M742 316V348" stroke="#5a3e12" stroke-width="1.8"/><rect x="716" y="347" width="40" height="9" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/></g>
  `, `${globe(262)}`);
}

const CUSHIONS = [
  { name: "달무늬", c: "#4fa7a0" },
  { name: "줄무늬", c: "#d8705a" },
  { name: "별무늬", c: "#8a5cc4" },
  { name: "구름무늬", c: "#5a9ad8" },
];
/** 방석 천 (3D 에서도 같은 무늬를 쓴다). 100×100 칸을 채우는 무늬 */
export function cushionCloth(i: number): string {
  const c = CUSHIONS[i].c;
  const spot = [[25, 25], [75, 25], [50, 55], [22, 82], [78, 82]];
  const mark = [
    spot.map(([x, y]) => `<path d="${moonPath(x, y, 10)}" fill="#fff3c4"/>`).join(""),
    [10, 30, 50, 70, 90].map((x) => `<rect x="${x - 5}" width="10" height="100" fill="#fff0d2"/>`).join(""),
    spot.map(([x, y]) => `<polygon points="${star(x, y, 13)}" fill="#ffe27a"/>`).join(""),
    spot.map(([x, y]) => `<g fill="#fff"><circle cx="${x - 7}" cy="${y + 2}" r="6"/><circle cx="${x + 1}" cy="${y - 3}" r="8"/><circle cx="${x + 9}" cy="${y + 2}" r="5.5"/></g>`).join(""),
  ][i];
  return `<rect width="100" height="100" fill="${c}"/>${mark}`;
}
const clothFill = (i: number) => pattern(`trCloth${i}`, 100, 100, cushionCloth(i), "scale(.42)");

/** 벨벳 의자 하나 (폭 145, 왼쪽 x) */
function seat(i: number, x: number, s: GameState) {
  const c = CUSHIONS[i].c;
  const up = i === HANA_SEAT && !!s.flags.cushionUp;
  const key = i === HANA_SEAT && !s.flags.windKeyTaken;
  const tuft: string[] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - (r % 2); k++) tuft.push(`<circle cx="${x + 34 + k * 26 + (r % 2) * 13}" cy="${270 + r * 18}" r="2.6" fill="${tone(NAVY, 0.4)}" stroke="${ink(NAVY)}" stroke-width="1"/>`);
  const quilt = pattern("trQuilt", 26, 36, `<path d="M0 0L26 36M26 0L0 36" stroke="#16235c" stroke-width="1.8" opacity=".45"/><path d="M1.5 0L27.5 36" stroke="#fff" stroke-width="1" opacity=".12"/>`, "translate(8 252)");
  const pad = up
    ? `<g transform="rotate(-10 ${x + 40} 336)"><rect x="${x + 16}" y="268" width="66" height="70" rx="15" fill="${clothFill(i)}" stroke="${ink(c)}" stroke-width="2.4"/><rect x="${x + 16}" y="268" width="66" height="70" rx="15" fill="${dg(tone(c, 0.3), tone(c, -0.3))}" opacity=".22"/></g>
       ${key ? `${glow(x + 104, 334, 34, "#ffe9a0", 0.95)}<g transform="translate(${x + 104} 335) rotate(-14)" fill="${ball("#f2c95c")}" stroke="#5a3e12" stroke-width="1.8"><rect x="-3" y="-2" width="27" height="6" rx="2"/><rect x="17" y="2" width="6" height="8" rx="1"/><circle cx="-11" cy="-6" r="8"/><circle cx="-11" cy="8" r="8"/></g><circle cx="${x + 94}" cy="${331}" r="2.6" fill="#5a3e12"/>` : ""}`
    : (() => {
      const top = key ? `Q${x + 20} 326 ${x + 36} 325Q${x + 50} 324 ${x + 56} 312Q${x + 66} 297 ${x + 84} 304Q${x + 94} 309 ${x + 98} 320Q${x + 104} 326 ${x + 114} 326` : `Q${x + 18} 326 ${x + 32} 325H${x + 112}`;
      const d = `M${x + 17} 342${top}Q${x + 129} 327 ${x + 128} 342Q${x + 126} 350 ${x + 114} 350H${x + 31}Q${x + 18} 350 ${x + 17} 342Z`;
      return `<path d="${d}" fill="${clothFill(i)}" stroke="${ink(c)}" stroke-width="2.4" stroke-linejoin="round"/><path d="${d}" fill="${vg("#ffffff", tone(c, -0.6))}" opacity=".2"/><path d="M${x + 21} 341H${x + 124}" stroke="${tone(c, -0.45)}" stroke-width="1.6" stroke-dasharray="4 2.5"/>${key ? `<path d="M${x + 58} 317Q${x + 66} 305 ${x + 80} 307" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>` : ""}`;
    })();
  return `<g data-hotspot="seat" data-i="${i}">
    <path d="M${x + 7} 350V262Q${x + 8} 236 ${x + 36} 235H${x + 109}Q${x + 137} 236 ${x + 138} 262V350Z" fill="${vg(tone(NAVY, 0.2), tone(NAVY, -0.16))}" stroke="${ink(NAVY)}" stroke-width="2.6"/>
    <path d="M${x + 16} 350V264Q${x + 17} 245 ${x + 38} 244H${x + 107}Q${x + 128} 245 ${x + 129} 264V350" fill="${quilt}" stroke="#f0c964" stroke-width="2.2"/>${tuft.join("")}
    <path d="M${x + 38} 234H${x + 107}V262q-5 7 -9.9 0q-5 7 -9.9 0q-5 7 -9.9 0q-5 7 -9.9 0q-5 7 -9.9 0q-5 7 -9.9 0q-5 7 -9.9 0Z" fill="${vg("#fffdf4", "#eadfc8")}" stroke="#b09a72" stroke-width="1.6"/><polygon points="${star(x + 72, 249, 6)}" fill="#8fa2dc"/>
    <path d="M${x + 6} 346H${x + 139}V368Q${x + 139} 376 ${x + 128} 376H${x + 17}Q${x + 6} 376 ${x + 6} 368Z" fill="${vg(tone(NAVY, 0.26), NAVY, tone(NAVY, -0.3))}" stroke="${ink(NAVY)}" stroke-width="2.4"/>
    ${wood(x + 4, 374, 137, 16, WALNUT, { r: 2, gloss: 0.5 })}${[x + 14, x + 117].map((a) => `<path d="M${a} 390H${a + 15}L${a + 11} 402H${a + 4}Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
    ${pad}</g>`;
}
const armrest = (x: number) => `<g pointer-events="none">${wood(x + 3, 320, 14, 72, WALNUT, { dir: "v", r: 2 })}<rect x="${x - 2}" y="306" width="24" height="20" rx="9" fill="${vg(tone(NAVY, 0.34), tone(NAVY, -0.1))}" stroke="${ink(NAVY)}" stroke-width="2.2"/><circle cx="${x + 10}" cy="316" r="4.5" fill="${ball(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/></g>`;

function eastScene(s: GameState) {
  const [A, B] = [40, 470];
  const writing = `<g data-hotspot="writing"><path d="M560 116Q564 92 604 94Q676 88 702 102Q724 118 712 146Q700 166 640 162Q572 166 562 146Q554 132 560 116Z" fill="#dfe6ff" opacity=".34"/><text x="637" y="124" font-size="21" text-anchor="middle" fill="#fff" font-weight="bold" transform="rotate(-3 637 130)">오빠,</text><text x="637" y="149" font-size="21" text-anchor="middle" fill="#fff" font-weight="bold" transform="rotate(-3 637 130)">편지할게!</text></g>`;
  return wall("오른쪽 창가 · 의자", `
    <g data-hotspot="window">${pane("E1", A + 30, 86, 230, 124, { seed: 5, moon: [A + 206, 122, 20] })}${drapes(A + 10, 66, 270, 158)}</g>
    <g data-hotspot="window">${pane("E2", B + 30, 86, 230, 124, { seed: 8 })}</g>${writing}<g data-hotspot="window">${drapes(B + 10, 66, 270, 158)}</g>
    ${ground(A + 145, 402, 160)}${ground(B + 145, 402, 160)}
    ${seat(0, A, s)}${seat(1, A + 145, s)}${seat(2, B, s)}${seat(3, B + 145, s)}
    ${[A - 10, A + 135, A + 280, B - 10, B + 135, B + 280].map(armrest).join("")}
    <g data-hotspot="nametag"><rect x="${B + 40}" y="216" width="66" height="26" fill="transparent"/><rect x="${B + 44}" y="217" width="57" height="23" rx="5" fill="${metalV("#f0cf7a")}" stroke="#5a3e12" stroke-width="2"/><text x="${B + 72.5}" y="234" font-size="15" font-weight="bold" text-anchor="middle" fill="#2c3f8f">하나</text></g>
    <g data-hotspot="umbrella"><rect x="362" y="238" width="76" height="164" fill="transparent"/>${ground(400, 402, 46)}
      ${([[388, 262, "#d8465a", -7], [411, 256, "#e8b23a", 6], [400, 248, "#3f8fd0", 0]] as [number, number, string, number][]).map(([x, y, c, r]) => `<g transform="rotate(${r} 400 390)"><path d="M${x} ${y}V390" stroke="#3a2414" stroke-width="4"/><path d="M${x} ${y + 1}V${y - 6}Q${x} ${y - 17} ${x + 9} ${y - 16}Q${x + 17} ${y - 14} ${x + 15} ${y - 5}" fill="none" stroke="#4a2c10" stroke-width="7" stroke-linecap="round"/><path d="M${x} ${y + 1}V${y - 6}Q${x} ${y - 17} ${x + 9} ${y - 16}Q${x + 17} ${y - 14} ${x + 15} ${y - 5}" fill="none" stroke="#b87a42" stroke-width="3.6" stroke-linecap="round"/><path d="M${x - 5} ${y + 18}L${x - 13} 372H${x + 13}L${x + 5} ${y + 18}Z" fill="${hg(tone(c, -0.24), tone(c, 0.24), tone(c, -0.36))}" stroke="${ink(c)}" stroke-width="2"/><path d="M${x} ${y + 20}V370" stroke="${tone(c, -0.5)}" stroke-width="1.4"/></g>`).join("")}
      <path d="M370 326H430L423 400Q400 407 377 400Z" fill="${hg(tone("#b5813c", -0.24), tone("#d9a75a", 0.3), tone("#b5813c", -0.4))}" stroke="#4a2c10" stroke-width="2.4"/><ellipse cx="400" cy="326" rx="30" ry="7" fill="none" stroke="#4a2c10" stroke-width="5"/><ellipse cx="400" cy="326" rx="30" ry="7" fill="none" stroke="${GOLD}" stroke-width="2.6"/><path d="M373 348Q400 356 427 348M376 382Q400 390 424 382" fill="none" stroke="${GOLD}" stroke-width="3"/><polygon points="${star(400, 368, 9)}" fill="${GOLD}"/></g>
  `, `${globe(400)}`);
}

/** 짐칸 가방의 겉모습 */
function bag(i: number, s: GameState) {
  const brown = "#b5703a";
  const handle = (x: number, y: number, c: string) => `<path d="M${x - 20} ${y}V${y - 9}Q${x - 20} ${y - 17} ${x - 11} ${y - 17}H${x + 11}Q${x + 20} ${y - 17} ${x + 20} ${y - 9}V${y}" fill="none" stroke="${ink(c)}" stroke-width="8"/><path d="M${x - 20} ${y}V${y - 9}Q${x - 20} ${y - 17} ${x - 11} ${y - 17}H${x + 11}Q${x + 20} ${y - 17} ${x + 20} ${y - 9}V${y}" fill="none" stroke="${tone(c, 0.2)}" stroke-width="4"/>`;
  const corner = (x: number, y: number, w: number, h: number, c: string) => [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].map(([a, b, p, q]) => `<path d="M${a} ${b + 16 * q}V${b + 6 * q}Q${a} ${b} ${a + 6 * p} ${b}H${a + 16 * p}Q${a + 14 * p} ${b + 14 * q} ${a} ${b + 16 * q}Z" fill="${c}" stroke="${ink(c)}" stroke-width="1.4"/>`).join("");
  if (i === 0) {
    const [x, y] = [352, 150];
    return `${handle(x + 82, y, brown)}${slab(x, y, 164, 86, brown, { r: 9, line: 2.6 })}${corner(x, y, 164, 86, "#7a4522")}
      ${[x + 30, x + 122].map((a) => `<rect x="${a}" y="${y}" width="13" height="86" fill="${hg("#6a3a1a", "#9a5c30", "#6a3a1a")}" stroke="#3a1c08" stroke-width="1.4"/><rect x="${a - 3}" y="${y + 36}" width="19" height="16" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
      <g transform="translate(${x + 82} ${y + 46})"><circle r="25" fill="#fff6e0" stroke="#7a4522" stroke-width="2"/><path d="M-14 -4L-13 -18L-5 -11H5L13 -18L14 -4Q15 13 0 14Q-15 13 -14 -4Z" fill="#f0a04a" stroke="#7a4a14" stroke-width="1.8" stroke-linejoin="round"/><circle cx="-5.5" cy="-1" r="2.2" fill="#2a1a0c"/><circle cx="5.5" cy="-1" r="2.2" fill="#2a1a0c"/><path d="M0 3V5M-5 7Q0 10 5 7M-20 2L-9 4M-20 8L-9 7M20 2L9 4M20 8L9 7" fill="none" stroke="#2a1a0c" stroke-width="1.5" stroke-linecap="round"/></g>`;
  }
  if (i === 1) {
    const [x, y, c] = [578, 144, "#2f49a0"];
    const open = !!s.flags.bagOpen;
    const badge = (bx: number, by: number) => `<polygon points="${star(bx, by, 27, 13)}" fill="${ball("#ffd23f")}" stroke="#7a5410" stroke-width="2.2" stroke-linejoin="round"/><text x="${bx}" y="${by + 8}" font-size="21" font-weight="bold" text-anchor="middle" fill="#22307c">H</text>`;
    if (open)
      return `<path d="M${x + 4} ${y + 44}L${x + 14} ${y - 30}H${x + 154}L${x + 164} ${y + 44}Z" fill="${vg(tone("#c98a5a", -0.1), "#e8b98a")}" stroke="${ink(c)}" stroke-width="3"/><path d="M${x + 14} ${y - 30}H${x + 154}" stroke="${GOLD}" stroke-width="4"/>
        <rect x="${x + 2}" y="${y + 38}" width="164" height="16" fill="${vg("#120a1c", "#3a2438")}"/>
        ${s.flags.cardsTaken ? "" : `${glow(x + 84, y + 34, 56, "#ffe9a0", 0.95)}${[0, 1, 2, 3].map((k) => `<g transform="translate(${x + 20 + k * 30} ${y + 12 + (k % 2) * 5}) rotate(${[-9, -3, 4, 10][k]}) scale(.36)">${paper(-6, -6, 172, 112)}${postcardArt(k)}</g>`).join("")}`}
        ${slab(x, y + 46, 168, 46, c, { r: 7, line: 2.6 })}${badge(x + 84, y + 70)}<rect x="${x + 14}" y="${y + 48}" width="24" height="10" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/><rect x="${x + 130}" y="${y + 48}" width="24" height="10" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>`;
    return `${handle(x + 84, y, c)}${slab(x, y, 168, 92, c, { r: 9, line: 2.6 })}${corner(x, y, 168, 92, "#d9a94a")}<path d="M${x + 2} ${y + 34}H${x + 166}" stroke="${ink(c)}" stroke-width="2.2"/><path d="M${x + 2} ${y + 36}H${x + 166}" stroke="#fff" stroke-width="1" opacity=".3"/>
      ${badge(x + 46, y + 48)}${[[x + 18, y + 14, 5], [x + 150, y + 76, 6], [x + 82, y + 80, 4.5]].map(([a, b, r]) => `<polygon points="${star(a, b, r)}" fill="#ffe99a"/>`).join("")}
      <rect x="${x + 84}" y="${y + 18}" width="70" height="38" rx="6" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="2"/>${[0, 1, 2].map((k) => `<rect x="${x + 90 + k * 20}" y="${y + 24}" width="17" height="26" rx="2" fill="${vg("#cfc4a0", "#fffbe8", "#cfc4a0")}" stroke="#3a2a10" stroke-width="1.4"/><text x="${x + 98.5 + k * 20}" y="${y + 43}" font-size="17" font-weight="bold" text-anchor="middle" fill="#2a1c0c">0</text>`).join("")}`;
  }
  if (i === 2) {
    const [x, y, c] = [364, 284, "#e88aa4"];
    return `<path d="M${x + 4} ${y + 22}V${y + 72}Q${x + 70} ${y + 96} ${x + 136} ${y + 72}V${y + 22}Z" fill="${hg(tone(c, -0.2), tone(c, 0.3), tone(c, -0.26))}" stroke="${ink(c)}" stroke-width="2.4"/>${[18, 44, 70, 96, 122].map((k) => `<path d="M${x + k} ${y + 34}V${y + (k === 70 ? 87 : k === 18 || k === 122 ? 80 : 85)}" stroke="#fff" stroke-width="9" opacity=".72"/>`).join("")}
      <path d="M${x} ${y + 14}V${y + 28}Q${x + 70} ${y + 50} ${x + 140} ${y + 28}V${y + 14}Z" fill="${hg(tone(c, -0.1), tone(c, 0.4), tone(c, -0.16))}" stroke="${ink(c)}" stroke-width="2.2"/><ellipse cx="${x + 70}" cy="${y + 14}" rx="70" ry="15" fill="${vg("#fff", "#f6bccb")}" stroke="${ink(c)}" stroke-width="2.2"/>
      <path d="M${x + 70} ${y + 12}Q${x + 40} ${y - 14} ${x + 36} ${y + 6}Q${x + 44} ${y + 18} ${x + 70} ${y + 12}Q${x + 100} ${y - 14} ${x + 104} ${y + 6}Q${x + 96} ${y + 18} ${x + 70} ${y + 12}Z" fill="${vg("#5a8ae0", "#2f56a8")}" stroke="#17306a" stroke-width="2"/><circle cx="${x + 70}" cy="${y + 11}" r="6" fill="#7aa4f0" stroke="#17306a" stroke-width="1.6"/>`;
  }
  const [x, y, c] = [576, 280, "#4f9a5c"];
  return `${handle(x + 84, y, c)}${slab(x, y, 168, 90, c, { r: 14, line: 2.6 })}<path d="M${x + 12} ${y + 12}H${x + 156}V${y + 78}H${x + 12}Z" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="5 4" opacity=".55"/>
    <rect x="${x + 26}" y="${y + 22}" width="116" height="46" rx="4" fill="${dg("#fffdf0", "#ecdcae")}" stroke="#7a5a20" stroke-width="1.8" transform="rotate(-3 ${x + 84} ${y + 45})"/><g transform="rotate(-3 ${x + 84} ${y + 45})" text-anchor="middle" font-weight="bold" fill="#3a2a10"><text x="${x + 84}" y="${y + 42}" font-size="15">열지 마시오</text><text x="${x + 84}" y="${y + 60}" font-size="13" fill="#b0303c">도시락 냄새 심함</text></g>`;
}

function southScene(s: GameState) {
  const post = (x: number) => `<rect x="${x}" y="112" width="13" height="288" rx="3" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${knob(x + 6.5, 108, 10)}`;
  const shelf = (y: number) => `${wood(326, y, 444, 14, DARK, { r: 3, gloss: 0.5 })}<rect x="332" y="${y + 14}" width="432" height="7" fill="#000" opacity=".25"/>`;
  const rail = (y: number) => `<path d="M334 ${y}H762" stroke="#5a3e12" stroke-width="7"/><path d="M334 ${y}H762" stroke="${GOLD}" stroke-width="4"/><path d="M334 ${y - 1.2}H762" stroke="#fff3c8" stroke-width="1.2" opacity=".8"/>`;
  return wall("뒤쪽 짐칸", `
    <g data-hotspot="seatChart"><g transform="translate(44 104) scale(.72)">${chartArt()}</g>${frame(44, 104, 216, 185.8, 10, "#c99a48")}</g>
    <g data-hotspot="lostBox">${ground(154, 402, 96)}
      <path d="M94 330Q100 300 126 304Q132 316 128 332Z" fill="#8a5cc4" stroke="#3a2060" stroke-width="2"/><path d="M168 334V306Q168 296 178 298Q190 300 188 312V334Z" fill="#e8b23a" stroke="#7a5410" stroke-width="2"/><circle cx="206" cy="322" r="15" fill="${ball("#e8604e")}" stroke="#6a1c14" stroke-width="2"/><path d="M193 316Q206 324 219 316" stroke="#fff" stroke-width="3" fill="none"/><path d="M136 332L142 296L152 292L150 332Z" fill="#6ab06a" stroke="#1f5a2c" stroke-width="2"/>
      ${wood(72, 328, 164, 72, "#c08448", { r: 3 })}<path d="M72 352H236M72 376H236" stroke="${ink("#c08448")}" stroke-width="1.8" opacity=".55"/>${[76, 218].map((x) => wood(x, 326, 14, 76, "#a06a34", { dir: "v", r: 1 })).join("")}
      <rect x="98" y="342" width="112" height="42" rx="4" fill="${dg("#fff8e2", "#ecdcae")}" stroke="#7a5a20" stroke-width="1.8"/><g text-anchor="middle" font-weight="bold" fill="#3a2a10" font-size="15"><text x="154" y="359.5">주인을</text><text x="154" y="377">찾습니다</text></g></g>
    ${ground(548, 402, 236)}<rect x="336" y="124" width="424" height="262" fill="#000" opacity=".16"/>
    ${rail(206)}${rail(338)}
    <g data-hotspot="bag" data-i="0">${bag(0, s)}</g><g data-hotspot="bag" data-i="1">${bag(1, s)}</g>
    ${shelf(236)}
    <g data-hotspot="bag" data-i="2">${bag(2, s)}</g><g data-hotspot="bag" data-i="3">${bag(3, s)}</g>
    ${shelf(370)}${post(324)}${post(759)}<path d="M330 122H766" stroke="#5a3e12" stroke-width="9"/><path d="M330 122H766" stroke="${GOLD}" stroke-width="5.5"/>
  `, `${globe(300)}${globe(690, 40)}`);
}

function westScene(s: GameState) {
  const f = s.flags;
  // 옆에서 본 의자. side 1 = 오른쪽을 본다
  const side = (x: number, k: number) => `<g transform="translate(${x} 0) scale(${k} 1)">${ground(52, 402, 66)}
    ${wood(12, 380, 92, 12, WALNUT, { r: 2 })}${[18, 88].map((a) => `<path d="M${a} 392H${a + 13}L${a + 9} 402H${a + 4}Z" fill="${GOLD}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
    <path d="M10 382V252Q10 224 34 226Q50 230 48 262L46 344Q46 382 40 382Z" fill="${hg(tone(NAVY, -0.24), tone(NAVY, 0.26))}" stroke="${ink(NAVY)}" stroke-width="2.6"/><path d="M17 376V254Q18 234 32 234" fill="none" stroke="#f0c964" stroke-width="2.4"/><path d="M22 226Q50 222 48 256L47 282Q40 288 38 280V244Q36 234 22 234Z" fill="#fffaf0" stroke="#b09a72" stroke-width="1.6"/>
    <path d="M40 340H98Q110 340 110 352V372Q110 382 98 382H36Z" fill="${vg(tone(NAVY, 0.26), tone(NAVY, -0.24))}" stroke="${ink(NAVY)}" stroke-width="2.6"/><path d="M44 332Q46 324 56 324H94Q106 324 106 333Q106 342 94 342H52Q44 342 44 332Z" fill="${vg("#e8b04a", "#c0802a")}" stroke="#5a3e12" stroke-width="2.2"/>
    <path d="M42 304H86Q96 304 96 313Q96 320 86 320H42Z" fill="${vg(tone(WALNUT, 0.3), WALNUT)}" stroke="${ink(WALNUT)}" stroke-width="2.2"/><path d="M84 320V342" stroke="${ink(WALNUT)}" stroke-width="8"/><path d="M84 320V342" stroke="${WALNUT}" stroke-width="4.5"/></g>`;
  const wheel = SIGNALS.map((_, i) => `<rect x="${361 + i * 20}" y="318" width="18" height="16" rx="3" fill="${LOCK_COLORS.R[1]}" stroke="#2a1c08" stroke-width="1.6"/>`).join("");
  const drawer = f.drawerOpen
    ? `<rect x="330" y="306" width="140" height="34" fill="${vg("#120904", "#4a2c1a")}" stroke="#2a1408" stroke-width="2"/>${f.handleTaken ? "" : `${glow(400, 324, 46, "#ffe9a0", 0.9)}<path d="M360 326L428 320" stroke="#3a3f52" stroke-width="11" stroke-linecap="round"/><path d="M360 326L428 320" stroke="#c6cede" stroke-width="7" stroke-linecap="round"/><circle cx="434" cy="319" r="12" fill="${ball("#e8433a")}" stroke="#5a1010" stroke-width="2"/>`}${wood(318, 334, 164, 32, WALNUT, { r: 3, gloss: 0.5 })}${knob(340, 350, 4)}${knob(460, 350, 4)}`
    : `${bevel(330, 306, 140, 38, WALNUT, 5)}<rect x="354" y="312" width="92" height="27" rx="5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>${wheel}`;
  // 지나가는 신호등은 창을 눌러야 하나씩 보인다. 그림에는 불 꺼진 등 하나만
  const twin = `${glow(318, 122, 26, "#fff2a8", 0.9)}<polygon points="${star(318, 122, 10, 3.6)}" fill="#fff2a8"/>${glow(342, 116, 20, "#bfe0ff", 0.9)}<polygon points="${star(342, 116, 7.5, 2.8)}" fill="#d8ecff"/>`;
  const post = `${twin}<g transform="translate(494 176) scale(.62)">${signalArt()}</g>`;
  return wall("왼쪽 창가 · 식탁", `
    <g data-hotspot="signals">${pane("W1", 252, 84, 296, 132, { seed: 14, extra: post })}${drapes(230, 64, 340, 172)}</g>
    <g data-hotspot="menu">${paper(36, 92, 108, 126, "#fff6de")}<g transform="translate(36 92)">${menuArt()}</g>${knob(90, 97, 4, "#d0443c")}</g>
    <g data-hotspot="photo"><g transform="translate(640 94)">${photoArt()}</g>${frame(640, 94, 112, 122, 9, "#b98a4a")}</g>
    <g data-hotspot="diner">${side(110, 1)}${side(690, -1)}</g>
    ${ground(400, 402, 130)}
    <rect x="296" y="304" width="208" height="94" fill="#000" opacity=".2"/>${[290, 494].map((x) => wood(x, 302, 16, 98, DARK, { dir: "v", r: 2 })).join("")}${wood(302, 302, 196, 46, DARK, { r: 0 })}
    <path d="M286 270H514L536 290H264Z" fill="${vg("#f4ead4", "#fffaf0")}" stroke="#a89468" stroke-width="1.8"/>${wood(262, 290, 276, 13, WALNUT, { r: 3, gloss: 0.5 })}<path d="M264 290H536V297${Array.from({ length: 17 }, () => "q-8 9 -16 0").join("")}Z" fill="#fffaf0" stroke="#b8a478" stroke-width="1.4"/>
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="tableLamp"><rect x="370" y="196" width="60" height="86" fill="transparent"/>${glow(400, 226, 70, "#ffd98a", 0.85)}<path d="M386 280Q388 272 397 270V240H403V270Q412 272 414 280Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><path d="M385 204H415L430 242H370Z" fill="${vg("#fff2c4", "#ffb48a")}" stroke="#8a4a2a" stroke-width="2"/><path d="M370 242q5 7 10 0q5 7 10 0q5 7 10 0q5 7 10 0q5 7 10 0q5 7 10 0" fill="none" stroke="#c23a4e" stroke-width="2.6"/></g>
    <g data-hotspot="tea"><rect x="446" y="236" width="72" height="48" fill="transparent"/><path d="M452 262Q450 244 470 243Q490 244 488 262Q487 280 470 280Q453 280 452 262Z" fill="${hg("#c8d8f0", "#ffffff", "#a4b8dc")}" stroke="#3a4a78" stroke-width="2"/><path d="M488 254Q500 256 499 244" fill="none" stroke="#3a4a78" stroke-width="6" stroke-linecap="round"/><path d="M488 254Q500 256 499 244" fill="none" stroke="#e6eefa" stroke-width="3" stroke-linecap="round"/><path d="M460 245Q470 236 480 245Z" fill="#dfe9f8" stroke="#3a4a78" stroke-width="1.8"/><circle cx="470" cy="237" r="3.6" fill="${GOLD}" stroke="#5a3e12" stroke-width="1.2"/><polygon points="${star(470, 262, 7)}" fill="#5a78c8"/>
      <path d="M496 266H518L515 280H499Z" fill="#f4f8ff" stroke="#3a4a78" stroke-width="1.8"/><path d="M503 260q-3 -5 0 -9q3 -4 0 -8M511 260q-3 -5 0 -9q3 -4 0 -8" fill="none" stroke="#fff" stroke-width="2" opacity=".75"/></g>
    <g data-hotspot="cookie"><rect x="290" y="248" width="70" height="36" fill="transparent"/><ellipse cx="326" cy="278" rx="33" ry="6.5" fill="${vg("#fff", "#c8d4ea")}" stroke="#3a4a78" stroke-width="1.8"/>${[[312, 270], [338, 271], [325, 263]].map(([x, y]) => `<polygon points="${star(x, y, 12, 6)}" fill="${ball("#e8a850")}" stroke="#7a4a14" stroke-width="1.6" stroke-linejoin="round"/>`).join("")}</g>
  `, `${globe(204, 38)}${globe(596, 38)}`);
}

/* ───────────────────────── 창 ───────────────────────── */

/** 기차표를 크게 본다 */
function showTicket(ctx: Ctx, punched: boolean) {
  ctx.play("paper");
  ctx.openModal(`<h3>🎫 ${punched ? "구멍 난 기차표" : "낡은 기차표"}</h3>
    <div style="max-width:360px;margin:0 auto">${svg(ticketArt(punched), "-6 -6 284 212")}</div>
    <p>${punched ? "구멍이 세 개 뚫렸다. 뒤쪽 짐칸의 「별자리표」에 겹치면 딱 맞을 것 같다." : `50년 전, 하나가 오빠에게 주려고 산 기차표. 떠나는 시각은 새벽 ${DEPART.h}시 ${DEPART.m}분이다.`}</p>`);
}

/** 별자리표. over 면 구멍 난 표를 위에 겹친다 */
function showChart(ctx: Ctx, over: boolean) {
  ctx.openModal(`<h3>⭐ 별자리표</h3>
    <style>@keyframes trSlide{from{transform:translate(320px,-24px) rotate(9deg)}to{transform:none}}.tr-slide{animation:trSlide .9s cubic-bezier(.2,.8,.3,1)}body.reduce-motion .tr-slide{animation:none}</style>
    <div style="max-width:420px;margin:0 auto">${svg(`${chartArt()}${over ? `<g class="tr-slide"><g transform="translate(14 46)" filter="drop-shadow(0 3px 3px rgba(0,0,0,.5))">${ticketArt(true)}</g></g>` : ""}`, "0 0 300 258")}</div>
    <p>${over ? "표를 겹치자 구멍으로 <b>숫자 세 개</b>만 보인다!" : "별마다 숫자가 하나씩 적혀 있다. 숫자가 너무 많아서 어느 것을 봐야 할지 모르겠다."}</p>
    ${!over && ctx.has("punched") ? `<button type="button" class="primary" id="tr-over">🎫 구멍 난 표를 겹쳐 본다</button>` : ""}`,
  (root) => root.querySelector("#tr-over")?.addEventListener("click", () => {
    ctx.play("paper");
    ctx.set("chartSeen");
    showChart(ctx, true);
    ctx.say("표를 별자리표에 겹쳤다. 구멍으로 숫자 세 개가 보인다!");
    ctx.update();
  }));
}

/** 역 지도: 엽서를 보고 네 역을 차례로 누른다 */
function showRoute(ctx: Ctx) {
  const done = () => ctx.flag("routeDone");
  const pressed = () => ctx.state.inputs.route ?? [];
  // 쉬움: 앞의 두 역은 미리 켜 두고, 틀려도 맞은 역은 남긴다
  const easyK = done() ? 0 : gift(ctx, ROUTE.length);
  const right = (p: string[]) => {
    let n = 0;
    while (n < p.length && p[n] === ROUTE[n]) n++;
    return ROUTE.slice(0, Math.max(easyK, Math.min(n, ROUTE.length - 1)));
  };
  if (ROUTE.slice(0, easyK).some((id, i) => pressed()[i] !== id)) ctx.state.inputs.route = right(pressed());
  const cards = ctx.flag("cardsPinned") || ctx.flag("routeDone");
  const btn = (s: Station) => `<button type="button" class="tr-st" data-st="${s.id}" aria-label="${s.name} 역" style="left:${((s.x / 320) * 100).toFixed(2)}%;top:${((s.y / 210) * 100).toFixed(2)}%"><svg viewBox="-31 -31 62 62">${stationArt(s.id)}</svg><b>${s.name}</b><i></i></button>`;
  const cardHtml = `<div class="tr-cards">${CARDS.map((c, i) => `<figure>${svg(postcardArt(i), "0 0 160 100")}<figcaption>${c.text}</figcaption></figure>`).join("")}</div>`;
  ctx.openModal(`<h3>🗺️ 역 지도</h3>${giftNote(easyK, "1번과 2번 역은 이미 맞아요. 3번부터 눌러 보세요!")}
    <style>
      .tr-map{position:relative;max-width:480px;margin:0 auto}.tr-map>svg{display:block;max-height:none}
      .tr-st{position:absolute;width:17.5%;min-height:0;padding:0;border:0;background:none;transform:translate(-50%,-50%);line-height:1;border-radius:50%}
      .tr-st svg{display:block;width:100%;max-height:none;border-radius:50%}
      .tr-st b{position:absolute;left:50%;top:102%;transform:translateX(-50%);font-size:.92rem;color:#fff;white-space:nowrap;text-shadow:0 0 3px #101a50,0 0 3px #101a50,0 1px 2px #101a50}
      .tr-st i{position:absolute;right:-6px;top:-6px;width:24px;height:24px;border-radius:50%;background:#ffe27a;color:#2a1c0c;font:bold 15px/24px sans-serif;display:none}
      .tr-st.on svg{box-shadow:0 0 0 4px #ffe27a,0 0 16px 6px rgba(255,226,122,.75)}.tr-st.on i{display:block}.tr-st.sure svg{box-shadow:0 0 0 4px #6fd07f,0 0 14px 5px rgba(111,208,127,.7)}.tr-st.sure i{background:#7be08c}
      .tr-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:14px}
      .tr-cards figure{margin:0;background:#fff8e6;color:#3b2a1a;border-radius:6px;padding:6px;text-align:left;box-shadow:0 3px 8px rgba(0,0,0,.4)}
      .tr-cards svg{display:block;border-radius:3px}.tr-cards figcaption{font-size:.84rem;line-height:1.4;padding:5px 2px 1px}
      @media(max-width:420px){.tr-st b{font-size:.8rem}}
    </style>
    <p style="margin:0 0 10px">「하나가 지나간 <b>네 역</b>을 <b>이른 달부터</b> 차례로 누르시오.」</p>
    <div class="tr-map">${svg(routeArt(done(), false), "0 0 320 210")}${STATIONS.map(btn).join("")}</div>
    <p id="tr-say" style="min-height:1.5em;margin:14px 0 0"></p>
    ${cards ? cardHtml : ctx.has("cards") ? `<button type="button" class="primary" id="tr-pin">📮 하나의 엽서를 지도 옆에 꽂는다</button>` : ""}`,
  (root) => {
    const say = root.querySelector<HTMLElement>("#tr-say")!;
    let busy = false;
    const paint = () => {
      const p = done() ? ROUTE : pressed();
      root.querySelectorAll<HTMLElement>(".tr-st").forEach((b) => {
        const k = p.indexOf(b.dataset.st!);
        b.classList.toggle("on", k >= 0);
        b.classList.toggle("sure", k >= 0 && k < easyK);
        b.querySelector("i")!.textContent = k >= 0 ? String(k + 1) : "";
      });
      if (done()) say.textContent = `불빛 길이 생겼다: ${routeNames()}`;
      else say.textContent = p.length ? `${p.length} / ${ROUTE.length} 역` : cards ? "엽서의 도장에 적힌 달을 보자." : ctx.has("cards") ? "하나의 엽서가 도움이 될 것 같다!" : "하나가 어느 역을 지나갔는지 알려 줄 물건이 필요하다.";
    };
    paint();
    root.querySelector("#tr-pin")?.addEventListener("click", () => {
      pinCards(ctx);
      ctx.update();
      showRoute(ctx);
    });
    root.querySelectorAll<HTMLElement>(".tr-st").forEach((b) => b.addEventListener("click", () => {
      if (done() || busy) return;
      const id = b.dataset.st!;
      let p = [...pressed()];
      if (ROUTE.includes(id) && ROUTE.indexOf(id) < easyK) {
        ctx.play("locked");
        say.textContent = "이 역은 이미 맞았다. 그다음 역을 눌러 보자.";
        return;
      }
      if (p.includes(id)) p = p.slice(0, p.indexOf(id)); // 켜진 역을 다시 누르면 거기부터 지운다
      else p.push(id);
      ctx.state.inputs.route = p;
      ctx.play("press");
      paint();
      if (p.length < ROUTE.length) return ctx.update();
      if (p.every((x, i) => x === ROUTE[i])) {
        ctx.set("routeDone");
        ctx.play("unlock");
        ctx.effect("flash");
        ctx.say(`지도에 불빛 길이 생겼다! ${routeNames()}. 마지막 역은 구름 역이다.${ctx.flag("arrivalDone") ? " 멈춤 장치의 등이 초록이 되었다!" : ""}`);
        ctx.update();
        return showRoute(ctx);
      }
      // 틀렸다: 잠깐 보여 주고 불이 꺼진다
      busy = true;
      ctx.play("wrong");
      ctx.effect("shake", "modal");
      say.textContent = easyK ? "앗, 차례가 다르다. 맞은 역만 남는다." : "불이 툭 꺼졌다. 처음부터 다시!";
      ctx.state.inputs.route = easyK ? right(p) : [];
      ctx.say(cards ? "차례가 다른 것 같다. 엽서 도장의 달이 이른 것부터 눌러 보자." : "불이 꺼졌다. 하나가 지나간 역을 알려 줄 물건이 있으면 좋겠다.");
      ctx.update();
      setTimeout(() => {
        busy = false;
        if (say.isConnected) {
          paint();
          say.textContent = easyK ? `${pressed().length}번 역까지 맞았다. 그다음 역을 다시 눌러 보자.` : "불이 꺼졌다. 처음부터 다시 눌러 보자.";
        }
      }, 900);
    }));
  });
}
function pinCards(ctx: Ctx) {
  ctx.consume("cards");
  ctx.set("cardsPinned");
  ctx.play("paper");
  ctx.say("엽서 네 장을 역 지도 아래에 나란히 꽂았다. 도장마다 달이 적혀 있다.");
}

/** 창밖 신호등: 하나씩 지나가고, 다 지나가면 번호를 붙여 나란히 보여 준다 */
function showSignals(ctx: Ctx, replay = false) {
  const still = settings().reduceMotion || (ctx.flag("signalsSeen") && !replay);
  const name = (c: string) => LOCK_COLORS[c][0];
  ctx.openModal(`<h3>🚦 창밖의 신호등</h3>
    <style>
      .tr-win{position:relative;max-width:460px;margin:0 auto}.tr-win>svg{display:block}
      .tr-sig{transform:translate(520px,92px);transition:none}
      .tr-sig.go{transform:translate(-120px,92px);transition:transform 1.9s cubic-bezier(.25,.62,.75,.38)}
      .tr-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;max-width:460px;margin:12px auto 0}
      .tr-row div{background:#1c2658;border-radius:8px;padding:6px 2px;visibility:hidden}.tr-row div.on{visibility:visible}
      .tr-row b{display:block;font-size:1.25rem;color:#ffe99a}.tr-row span{display:block;width:34px;height:34px;border-radius:50%;margin:4px auto;border:3px solid #fff}
    </style>
    <div class="tr-win">${svg(`${pane("Sg", 14, 14, 372, 190, { seed: 14 })}<clipPath id="trSigClip"><rect x="14" y="14" width="372" height="190" rx="18"/></clipPath><g clip-path="url(#trSigClip)">${SIGNALS.map((c, i) => `<g class="tr-sig" data-n="${i}">${signalArt(c)}<rect x="-32" y="40" width="64" height="28" rx="8" fill="#fffaf0" stroke="#12162a" stroke-width="2"/><text y="60.5" font-size="19" font-weight="bold" text-anchor="middle" fill="#1a1c30">${name(c)}</text></g>`).join("")}</g>`, "0 0 400 218")}</div>
    <p id="tr-sig-say" style="min-height:1.5em;margin:10px 0 0">${still ? "신호등이 지나간 순서" : "신호등이 하나씩 지나간다. 색을 잘 보자!"}</p>
    <div class="tr-row">${SIGNALS.map((c, i) => `<div data-r="${i}"><b>${i + 1}</b><span style="background:${LOCK_COLORS[c][1]}"></span>${name(c)}</div>`).join("")}</div>
    <button type="button" id="tr-again" style="margin-top:12px;visibility:hidden">↺ 다시 보기</button>`,
  (root) => {
    const again = root.querySelector<HTMLElement>("#tr-again")!;
    const say = root.querySelector<HTMLElement>("#tr-sig-say")!;
    again.addEventListener("click", () => showSignals(ctx, true));
    const showRow = (i: number) => root.querySelector(`[data-r="${i}"]`)?.classList.add("on");
    const end = () => {
      SIGNALS.forEach((_, i) => showRow(i));
      say.textContent = "신호등이 지나간 순서";
      if (!settings().reduceMotion) again.style.visibility = "visible";
      if (!ctx.flag("signalsSeen")) {
        ctx.set("signalsSeen");
        ctx.update();
      }
    };
    if (still) return end();
    let i = 0;
    const step = () => {
      if (!again.isConnected) return; // 창을 닫았다
      if (i > 0) showRow(i - 1);
      if (i >= SIGNALS.length) return end();
      say.textContent = `${["첫", "두", "세", "네"][i]} 번째: ${name(SIGNALS[i])}`;
      root.querySelector(`.tr-sig[data-n="${i}"]`)?.classList.add("go");
      ctx.play("tap");
      i++;
      setTimeout(step, 1750);
    };
    setTimeout(step, 450);
  });
}

/* ───────────────────────── 방 정의 ───────────────────────── */

/** 태엽이 감긴 뒤 로봇 차장이 차례로 들려주는 말 */
const ROBOT_TALK = [
  "로봇 차장: 「삐빅! 말이 술술 나오네요. 오십 년 전에도 똑같은 표에 구멍을 뚫어 드렸답니다. 하나 손님이었지요. 옆자리는 오빠 자리라며 밤새 비워 두셨어요.」",
  "로봇 차장: 「하나 손님은 창가에 앉아 밤새 편지를 쓰셨어요. 받는 사람은 늘 똑같았지요. '하루 오빠에게.'」",
  "로봇 차장: 「삐빅. 손님, 구멍 세 개는 짐칸의 별자리표에 딱 맞는답니다. 제가 정성껏 뚫었거든요!」",
];
const BAG_TALK = [
  "고양이 스티커가 붙은 갈색 가방. 안에서 「야옹」 소리가 난다. …못 들은 걸로 하자.",
  "",
  "둥근 모자 상자. 이름표에 「모자 열두 개. 머리는 하나」 라고 적혀 있다.",
  "「열지 마시오. 도시락 냄새 심함」 …김치볶음밥 같다. 얌전히 두자.",
];
const SEAT_TALK = [
  "달무늬 방석. 눌러 보니 푹신하다. 밑에는 아무것도 없다.",
  "줄무늬 방석. 납작하고 반듯하다. 밑에는 아무것도 없다.",
  "",
  "구름무늬 방석. 한 번 통통 튀어 보았다. 밑에는 아무것도 없다.",
];

export const train: Room = {
  id: "train",
  title: "밤하늘 기차",
  intro: "별밤을 달리는 기차에 올라탔다. 손님은 나 혼자뿐이고, 저 앞의 로봇 차장은 꼼짝도 하지 않는다. ◀ ▶ 로 둘러보자.",
  story: toTrain,
  startScene: "north",
  startItems: ["ticket"],
  versions: VERSIONS.length,
  vary(n) {
    const v = VERSIONS[n];
    ({ signals: SIGNALS, grid: GRID, holes: HOLES, late: LATE } = v);
    CARDS.forEach((c, i) => (c.month = v.months[i]));
    ROUTE = routeNow();
  },
  sceneLabels: { north: "앞쪽", east: "오른쪽 창가", south: "뒤쪽 짐칸", west: "왼쪽 창가" },
  view3d: () => import("./train3d").then((m) => m.createTrain3D()),
  winMessage: "끼이익— 기차가 부드럽게 멈추고 문이 스르르 열렸다. 문밖은 온통 하얀 구름! 로봇 차장이 모자를 벗고 인사한다. 「구름 역, 구름 역입니다. 하나 손님께 안부 전해 주세요!」",

  items: {
    ticket: { name: "낡은 기차표", icon: "🎫", description: `「밤하늘 기차 · 떠나는 시각 새벽 ${DEPART_TEXT}」 하나가 오빠에게 남긴 표다. 차장에게 보여 주면 될 것 같다.` },
    windKey: { name: "태엽 열쇠", icon: "🗝️", description: "나비처럼 생긴 금색 태엽 열쇠. 무언가의 태엽을 감을 때 쓴다." },
    punched: { name: "구멍 난 기차표", icon: "🎟️", description: `로봇 차장이 구멍을 세 개 뚫어 준 표. 떠나는 시각 ${DEPART_TEXT}. 「별자리표」에 겹쳐 보라고 했다.` },
    cards: { name: "하나의 엽서", icon: "📮", description: "하나가 여행하며 쓴 그림엽서 네 장. 도장마다 달이 적혀 있다. 앞쪽 역 지도 옆에 꽂아 놓고 보면 좋겠다." },
    handle: { name: "빨간 손잡이", icon: "🕹️", description: "끝이 네모난 쇠막대에 빨간 공이 달렸다. 어딘가의 네모난 구멍에 끼우는 물건이다." },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* ── 앞쪽 ── */
    robot(ctx) {
      const held = ctx.selected();
      if (!ctx.flag("robotOn")) {
        if (held === "windKey") {
          ctx.consume("windKey");
          ctx.set("robotOn");
          ctx.play("gear");
          ctx.effect("flash");
          return ctx.say("끼릭, 끼릭, 끼릭! 로봇 차장의 눈이 반짝 떠졌다. 「표, 를, 보, 여, 주, 세, 요!」");
        }
        ctx.play("locked");
        if (ctx.has("windKey")) return ctx.say("로봇 차장의 배에 열쇠 구멍이 있다. 가방에서 태엽 열쇠를 고르고 눌러 보자.");
        if (held === "ticket") return ctx.say("표를 내밀어도 쿨쿨 잠만 잔다. 먼저 배에 있는 태엽을 감아야 할 것 같다.");
        return ctx.say("로봇 차장이 쿨쿨 잠들어 있다. 태엽이 다 풀렸나 보다. 배에 열쇠 구멍이 있다.");
      }
      if (!ctx.flag("punched")) {
        if (held === "ticket") {
          ctx.consume("ticket");
          ctx.set("punched");
          ctx.give("punched");
          return ctx.say("찰칵, 찰칵, 찰칵! 로봇 차장이 표에 구멍을 세 개 뚫어 주었다. 「별, 자, 리, 표, 에, 겹, 쳐, 보, 세, 요!」");
        }
        if (held) return ctx.say("로봇 차장: 「그, 건, 표, 가, 아, 닙, 니, 다!」");
        return ctx.say("로봇 차장: 「표, 를, 보, 여, 주, 세, 요!」 가방에서 기차표를 고르고 차장을 눌러 보자.");
      }
      const n = Number(ctx.state.inputs.talk?.[0] ?? 0) % ROBOT_TALK.length;
      ctx.state.inputs.talk = [String(n + 1)];
      if (held === "punched") return showTicket(ctx, true);
      ctx.say(ROBOT_TALK[n]);
    },
    route(ctx) {
      if (ctx.selected() === "cards") pinCards(ctx);
      else if (ctx.flag("routeDone")) ctx.say(`불빛 길이 반짝인다. ${routeNames()}. 모두 네 역이다.`);
      else if (ctx.flag("cardsPinned")) ctx.say("역 지도 옆에 하나의 엽서가 꽂혀 있다. 이른 달부터 차례로 누르면 된다.");
      else if (ctx.has("cards")) ctx.say("하나의 엽서를 지도 옆에 꽂아 놓고 보면 좋겠다.");
      else ctx.say("역이 여덟 개 그려진 지도. 하나는 어느 역을 지나갔을까?");
      showRoute(ctx);
    },
    arrival(ctx) {
      if (ctx.flag("arrivalDone")) return ctx.say(`도착 시각 ${arriveText()}. 숫자가 초록빛으로 빛난다.`);
      const have = ctx.has("ticket") ? "a" : ctx.has("punched") ? "b" : "";
      openLock(ctx, {
        id: "arrival",
        kind: "keypad",
        title: "도착 시각 맞추기",
        desc: `<b>마지막 역에 닿는 시각</b>을 맞추시오.<br>역 하나를 갈 때마다 꼭 <b>한 시간</b>이 걸린다.<br><small>보기) 1시에 떠나면 첫 번째 역에는 2시, 두 번째 역에는 3시</small>${LATE ? `<br>☁️ 오늘은 구름이 많다. 마지막 역에는 <b>${lateName()} 더</b> 늦게 닿는다.` : ""}
          ${have ? `<details style="margin-top:8px"><summary style="cursor:pointer;min-height:46px;width:fit-content;margin:0 auto;padding:0 20px;border:1px solid #e0b354;border-radius:10px;color:#ffe2a0;background:#2c2118;display:flex;align-items:center;justify-content:center;gap:6px;font-weight:bold">🎫 내 기차표 꺼내 보기</summary><div style="max-width:250px;margin:4px auto 0">${svg(ticketArt(have === "b"), "-6 -6 284 212")}</div></details>` : ""}`,
        answer: arrive(),
        mask: "__:__",
        tone: "black",
        onOpen: () => ctx.set("arrivalDone"),
        success: "띵동! 도착 시각이 맞춰졌다.",
        fail: `삐빅. 떠난 시각에 지나온 역 수만큼 한 시간씩 더해 보자.${LATE ? ` 구름 때문에 늦는 ${lateName()}도 더하자.` : ""}`,
      });
      ctx.say(ctx.flag("routeDone") ? "떠난 시각은 기차표에, 지나온 역은 역 지도에 있다." : "떠난 시각은 기차표에 있다. 그런데 몇 번째 역에서 내려야 할까? 역 지도를 먼저 보자.");
    },
    brake(ctx) {
      if (ctx.flag("stopped")) return ctx.win();
      const ready = brakeReady(ctx.state);
      if (!ctx.flag("handleOn")) {
        if (ctx.selected() === "handle") {
          ctx.consume("handle");
          ctx.set("handleOn");
          ctx.play("press");
          return ctx.say(ready ? "빨간 손잡이가 쏙 들어갔다! 등도 초록이다. 이제 당기면 된다." : "빨간 손잡이가 쏙 들어갔다. 그런데 등이 아직 빨강이라 움직이지 않는다.");
        }
        ctx.play("locked");
        if (ctx.has("handle")) return ctx.say("네모난 구멍이 있다. 가방에서 빨간 손잡이를 고르고 눌러 보자.");
        return ctx.say(`기차를 멈추는 장치다. 손잡이가 빠지고 네모난 구멍만 남아 있다. ${ready ? "등은 초록이다." : "등은 빨강이다."}`);
      }
      if (!ready) {
        ctx.play("locked");
        const left = [ctx.flag("routeDone") ? "" : "지나온 길(역 지도)", ctx.flag("arrivalDone") ? "" : "도착 시각"].filter(Boolean).join("과 ");
        return ctx.say(`등이 빨강이라 손잡이가 꼼짝도 안 한다. 어디서 멈출지 아직 정하지 않았다. ${left}을 맞춰야 한다.`);
      }
      ctx.set("stopped");
      ctx.play("door");
      ctx.effect("shake");
      ctx.say("영차! 손잡이를 당기자 끼이익— 기차가 천천히 멈추고 앞문이 스르르 열린다!");
      setTimeout(() => ctx.win(), 1700);
    },
    door(ctx) {
      if (ctx.flag("stopped")) return ctx.win();
      ctx.play("locked");
      ctx.say("별이 그려진 앞문. 「달리는 동안에는 열리지 않습니다」 먼저 기차를 멈춰야 한다.");
    },
    lantern(ctx) {
      ctx.say("차장님이 밤마다 들고 다니는 등. 덕분에 객실이 환하다.");
    },

    /* ── 오른쪽 창가 ── */
    seat(ctx) {
      const i = Number(ctx.el.getAttribute("data-i"));
      if (i !== HANA_SEAT) return ctx.say(SEAT_TALK[i] ?? "폭신한 의자다.");
      if (!ctx.flag("cushionUp")) {
        ctx.set("cushionUp");
        ctx.play("press");
        return ctx.say("별무늬 방석이 볼록하다! 들춰 보니 밑에 금색 열쇠가 숨어 있다.");
      }
      if (ctx.flag("windKeyTaken")) return ctx.say("별무늬 방석. 하나가 앉았던 자리다. 이제 볼록하지 않다.");
      ctx.set("windKeyTaken");
      ctx.give("windKey");
      ctx.say("🗝️ 나비 모양 태엽 열쇠를 얻었다! 태엽이 풀린 게 누구였더라?");
    },
    nametag(ctx) {
      ctx.say("작은 이름표에 「하나」 라고 적혀 있다. 하나는 이 창가 자리에 앉아서 갔나 보다.");
    },
    writing(ctx) {
      ctx.say("뿌연 유리에 손가락으로 쓴 글씨가 남아 있다. 「오빠, 편지할게!」");
    },
    window(ctx) {
      ctx.say("별과 구름이 창밖으로 흘러간다. 달은 기차를 졸졸 따라온다.");
    },
    umbrella(ctx) {
      ctx.say("우산이 세 개 꽂혀 있다. 별밤인데 비가 올까?");
    },

    /* ── 뒤쪽 짐칸 ── */
    seatChart(ctx) {
      if (ctx.selected() === "punched") {
        ctx.play("paper");
        ctx.set("chartSeen");
        ctx.say("표를 별자리표에 겹쳤다. 구멍으로 숫자 세 개가 보인다!");
        return showChart(ctx, true);
      }
      if (ctx.has("punched")) ctx.say("별마다 숫자가 가득하다. 구멍 난 표를 겹치면 몇 개만 보일 것 같다.");
      else if (ctx.selected() === "ticket") ctx.say("표를 겹치니 숫자가 다 가려진다. 표에 구멍이 있으면 좋을 텐데. 구멍은 차장님이 잘 뚫는다.");
      else ctx.say("별마다 숫자가 가득한 표다. 이대로는 어느 숫자를 봐야 할지 모르겠다.");
      showChart(ctx, false);
    },
    bag(ctx) {
      const i = Number(ctx.el.getAttribute("data-i"));
      if (i !== HANA_BAG) return ctx.say(BAG_TALK[i] ?? "누군가의 가방이다.");
      if (ctx.flag("bagOpen")) {
        if (ctx.flag("cardsTaken")) return ctx.say("하나의 남색 가방. 편지지 부스러기만 남아 있다.");
        ctx.set("cardsTaken");
        ctx.give("cards");
        return ctx.say(`📮 하나의 그림엽서 네 장을 얻었다! ${routeNames(", ")}… 여기저기 다녔구나.`);
      }
      openLock(ctx, {
        id: "hanaBag",
        kind: "dial",
        title: "남색 가방의 자물쇠",
        desc: "<i>「별자리표에서 내 숫자 세 개를 찾아 줘. 왼쪽부터 차례로! — 하나」</i>",
        answer: bagCode(),
        tone: "brass",
        onOpen: () => ctx.set("bagOpen"),
        success: "딸깍! 남색 가방이 열렸다. 안에 그림엽서가 들어 있다.",
        fail: "덜컥. 열리지 않는다. 별자리표의 숫자 세 개를 왼쪽부터 넣어 보자.",
      });
      ctx.say("별과 「H」가 붙은 남색 가방. 세 자리 숫자 자물쇠가 달려 있다.");
    },
    lostBox(ctx) {
      ctx.say("「주인을 찾습니다」 상자. 장갑 한 짝, 고무공, 그리고 숟가락 여섯 개. 숟가락은 왜?");
    },

    /* ── 왼쪽 창가 ── */
    signals(ctx) {
      ctx.say(ctx.flag("signalsSeen") ? "아까 지나간 신호등을 떠올려 보았다." : "창밖으로 색깔 신호등이 하나씩 지나간다. 순서를 잘 보자!");
      showSignals(ctx);
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("handleTaken")) return ctx.say("식탁 서랍은 비어 있다. 과자 부스러기뿐이다.");
        ctx.set("handleTaken");
        ctx.give("handle");
        return ctx.say("🕹️ 빨간 손잡이를 얻었다! 끝이 네모나다. 네모난 구멍을 어디서 봤더라?");
      }
      openLock(ctx, {
        id: "drawer",
        kind: "dial",
        title: "식탁 서랍",
        desc: "<i>「창밖 신호등이 지나간 순서대로. 왼쪽 칸부터!」</i>",
        answer: SIGNALS,
        alphabet: ["R", "Y", "G", "B", "P", "O"],
        colors: true,
        onOpen: () => ctx.set("drawerOpen"),
        success: "찰칵! 식탁 서랍이 열렸다. 빨간 공이 달린 손잡이가 들어 있다.",
        fail: "덜컥. 색 순서가 다르다. 창밖 신호등을 다시 보자.",
      });
      ctx.say("식탁 서랍에 색깔 자물쇠가 달려 있다. 네 칸이다.");
    },
    menu(ctx) {
      ctx.say("기차 식당 차림표. 별사탕 주스, 달걀 달빵, 구름 솜사탕. 다 먹고 싶다!");
    },
    photo(ctx) {
      ctx.say("50년 전 사진. 로봇 차장 옆에서 양 갈래 머리 손님이 손을 흔들고 있다. 하나다!");
    },
    diner(ctx) {
      ctx.say("식탁 의자 두 개가 마주 보고 있다. 앉으면 배가 고파질 것 같다.");
    },
    tableLamp(ctx) {
      ctx.say("식탁 등이 기차를 따라 살짝살짝 흔들린다.");
    },
    tea(ctx) {
      ctx.say("코코아가 아직 따뜻하다. 누가 방금 따라 놓은 것 같다.");
    },
    cookie(ctx) {
      ctx.say("별 모양 과자. 하나만 먹어 볼까… 바삭! 달콤하다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const holes = [...bagCode()].join(", ");
    if (f.stopped) return ["기차가 멈췄어! 밖으로 나가자.", "앞쪽 문이 활짝 열려 있어.", "앞쪽의 열린 문을 눌러!"];
    if (f.handleOn && brakeReady(s))
      return ["이제 기차를 멈출 준비가 다 됐어.", "앞쪽 멈춤 장치의 등이 초록이야.", "앞쪽의 빨간 멈춤 장치를 눌러서 손잡이를 당겨!"];
    // 길 찾기: 태엽 → 표 → 가방 → 엽서 → 역 지도
    if (!f.routeDone) {
      if (f.cardsPinned)
        return ["엽서마다 동그란 도장이 찍혀 있어.", `도장에 적힌 달이 이른 것부터 차례로 역을 누르면 돼. ${Math.min(...CARDS.map((c) => c.month))}월이 가장 먼저야.`, `앞쪽 역 지도를 눌러 ${routeNames()} 순서로 눌러.`];
      if (f.cardsTaken)
        return ["하나의 엽서에 나온 곳을 지도에서 찾아봐.", "가방의 엽서를 고르고 앞쪽 역 지도를 누르면 나란히 꽂아 놓고 볼 수 있어.", `엽서를 역 지도에 꽂고 ${routeNames()} 순서로 눌러.`];
      if (f.bagOpen) return ["열린 가방 안을 봤어?", "뒤쪽 짐칸의 남색 가방 안에 엽서가 있어.", "뒤쪽 짐칸에서 열린 남색 가방을 눌러 엽서를 챙겨."];
      if (f.punched)
        return ["차장님이 한 말을 떠올려 봐. '별자리표에 겹쳐 보세요!'", "뒤쪽 짐칸 벽에 별자리표가 있어. 구멍 난 표를 겹치면 숫자 세 개만 보여. 그 숫자로 남색 가방을 열어.", `구멍 난 표를 고르고 뒤쪽의 별자리표를 누르면 왼쪽부터 ${holes}. 남색 가방의 자물쇠를 ${bagCode()}로 맞추고 열기를 눌러.`];
      if (f.robotOn) return ["로봇 차장이 무언가를 보여 달라고 해.", "처음부터 가방에 들어 있던 기차표야.", "가방에서 낡은 기차표를 고르고 앞쪽의 로봇 차장을 눌러."];
      if (f.windKeyTaken) return ["태엽이 풀려서 잠든 친구가 있었지?", "앞쪽 로봇 차장의 배에 열쇠 구멍이 있어.", "가방에서 태엽 열쇠를 고르고 앞쪽의 로봇 차장을 눌러."];
      if (f.cushionUp) return ["방석 밑에 무언가 있어.", "오른쪽 창가의 별무늬 방석 자리에 금색 열쇠가 있어.", "오른쪽 창가에서 별무늬 방석 자리를 한 번 더 눌러 태엽 열쇠를 챙겨."];
      return ["로봇 차장을 깨우려면 태엽을 감을 열쇠가 필요해. 의자들을 잘 살펴봐.", "오른쪽 창가 의자 가운데 방석이 볼록한 자리가 하나 있어.", "오른쪽 창가에서 '하나' 이름표가 붙은 별무늬 방석을 눌러 들추고, 한 번 더 눌러 태엽 열쇠를 챙겨."];
    }
    if (!f.arrivalDone)
      return ["떠난 시각을 알면 도착 시각도 알 수 있어. 앞문 위의 시계를 눌러 봐.", `기차표에 적힌 떠난 시각은 ${DEPART.h}시 ${DEPART.m}분이야. 역 하나에 한 시간씩, 네 역을 지나가.${LATE ? ` 그리고 구름이 많아서 ${lateName()} 더 걸려.` : ""}`, `${DEPART.h}시 ${DEPART.m}분에서 ${["네", "다섯", "여섯"][LATE]} 시간 뒤는 ${arriveHour()}시 ${DEPART.m}분. 앞쪽 문 위의 도착 시계에 ${arrive()}을 누르고 확인을 눌러.`];
    if (!f.handleOn) {
      if (f.handleTaken) return ["빨간 손잡이의 끝이 네모났지?", "앞쪽에 네모난 구멍이 있는 멈춤 장치가 있어.", "빨간 손잡이를 고르고 앞쪽의 멈춤 장치를 눌러 끼운 다음, 한 번 더 눌러 당겨."];
      if (f.drawerOpen) return ["열린 서랍 안을 봤어?", "왼쪽 창가 식탁 서랍에 빨간 손잡이가 있어.", "왼쪽 창가에서 열린 식탁 서랍을 눌러 손잡이를 챙겨."];
      return ["멈춤 장치에 끼울 손잡이가 필요해. 왼쪽 창가의 식탁을 봐.", "식탁 위 큰 창을 누르면 신호등이 하나씩 지나가. 그 순서가 식탁 서랍의 답이야.", `왼쪽 창가 식탁 서랍의 네 칸을 ${signalNames().join(", ")} 순서로 맞추고 열기를 눌러.`];
    }
    return ["멈춤 장치의 등을 봐.", "앞쪽 멈춤 장치를 살펴봐.", "앞쪽의 빨간 멈춤 장치를 눌러."];
  },

  meta: {
    difficulty: 3,
    fear: 1,
    minutes: 14,
    lockRatio: 40,
    tagline: "별밤을 달리는 기차, 하나가 떠난 길을 따라간다",
  },
};
