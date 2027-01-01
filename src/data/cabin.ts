import type { GameState, Room } from "../engine/types";
import { josa } from "../engine/josa";
import { openLock } from "../engine/locks";
import { toCabin } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, defs, dg, frame, glow, grain, ground, hg, knob, metal, metalV, panelling, pattern, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 매듭판의 매듭들 (왼쪽 위부터). 시험 상자 스위치 이름과 같다 */
export const KNOTS = [
  { name: "꼬마 매듭", desc: "줄 끝에 작은 혹을 만든다." },
  { name: "토끼 매듭", desc: "줄 끝에 미끄러지지 않는 고리를 만든다." },
  { name: "악수 매듭", desc: "두 줄의 끝을 서로 잇는다." },
  { name: "8자매듭", desc: "숫자 8 모양으로 꼬아 줄 끝을 막는다." },
  { name: "덜렁이 매듭", desc: "악수 매듭을 잘못 묶은 것. 잘 풀린다." },
  { name: "코알라 매듭", desc: "기둥에 두 번 감아 묶는다." },
];
/** 선장 일기가 매듭을 부르는 말 (덜렁이 매듭은 잘 풀려서 답이 되지 않는다) 과 힌트에 쓰는 짧은 말 */
const KNOT_CLUES: Record<string, [string, string]> = {
  "꼬마 매듭": ["작은 혹을 만드는 매듭", "작은 혹"],
  "토끼 매듭": ["고리를 만드는 매듭", "고리"],
  "악수 매듭": ["두 줄을 서로 잇는 매듭", "두 줄 잇기"],
  "8자매듭": ["숫자를 닮은 매듭", "숫자"],
  "코알라 매듭": ["기둥에 감는 매듭", "기둥"],
};

type Dir = "북" | "동" | "남" | "서";
/**
 * 다시 할 때 바뀌는 답 (0 = 처음 답). bow 는 배 앞쪽, piece 는 천장에 걸린 지도 조각 그림(3D)의 뱃길과 섬.
 * 뱃길은 일곱 칸이고, 찢긴 자리(세로줄 2와 3 사이)는 옆으로 한 번만 건넌다. 섬에는 옆이나 아래에서 닿는다 (위에는 '섬' 글자가 있다)
 */
const VERSIONS: { knots: string[]; bow: Dir; port: { c: number; r: number }; route: Dir[]; piece: [number, number][]; isle: [number, number] }[] = [
  { knots: ["토끼 매듭", "8자매듭", "코알라 매듭"], bow: "동", port: { c: 1, r: 1 }, route: ["북", "동", "동", "남", "동", "북", "북"], piece: [[6, 56], [82, 56], [82, 34]], isle: [82, 24] },
  { knots: ["꼬마 매듭", "악수 매듭", "코알라 매듭"], bow: "남", port: { c: 1, r: 1 }, route: ["동", "북", "북", "동", "동", "남", "동"], piece: [[6, 26], [64, 26], [64, 56], [86, 56]], isle: [102, 56] },
  { knots: ["토끼 매듭", "악수 매듭", "8자매듭"], bow: "서", port: { c: 1, r: 2 }, route: ["북", "동", "동", "동", "남", "남", "서"], piece: [[6, 26], [92, 26], [92, 74], [62, 74]], isle: [44, 74] },
];

/** 선장 일기: 고리를 만드는 매듭, 숫자를 닮은 매듭, 기둥에 감는 매듭 */
let KNOT_ANSWER = VERSIONS[0].knots;

/** 지도의 뱃길 (지도 기준 방향, 북쪽이 위) */
let ROUTE = VERSIONS[0].route;
/** 나침반이 알려 주는 배 앞쪽 방향 */
export let BOW = VERSIONS[0].bow;
const COMPASS: Dir[] = ["북", "동", "남", "서"];
/** 나침반에서 오른쪽으로 k 번 돌아간 방향 */
const turned = (d: Dir, k: number) => COMPASS[(COMPASS.indexOf(d) + k) % 4];
const CLOCKWISE_ARROWS = ["U", "R", "D", "L"]; // ↑ → ↓ ←
/** 서랍 방향 자물쇠: ↑ = 배 앞쪽 기준으로 바꾼 뱃길 */
const routeCode = () => ROUTE.map((d) => CLOCKWISE_ARROWS[(COMPASS.indexOf(d) - COMPASS.indexOf(BOW) + 4) % 4]).join(""); // "LUURULL"

/** 지도 격자: 가로줄 = 위도 (아래부터), 세로줄 = 경도 (왼쪽부터) */
export const LAT = ["46°45′", "47°00′", "47°15′", "47°30′", "47°45′"];
export const LON = ["08°30′", "08°36′", "08°42′", "08°48′", "08°54′", "09°00′"];
/** 항구 위치 (세로줄, 가로줄) */
let PORT = VERSIONS[0].port;
const STEP: Record<Dir, [number, number]> = { 북: [0, 1], 남: [0, -1], 동: [1, 0], 서: [-1, 0] };
/** 뱃길이 지나는 점들 (항구부터 섬까지) */
const routePoints = () =>
  ROUTE.reduce(
    (pts, d) => {
      const p = pts[pts.length - 1];
      return [...pts, { c: p.c + STEP[d][0], r: p.r + STEP[d][1] }];
    },
    [PORT]
  );
let ROUTE_POINTS = routePoints();
/** 찢겨 나간 지도 귀퉁이는 이 세로줄 위치 오른쪽 */
const TEAR_C = 2.5;
let ISLAND = ROUTE_POINTS[ROUTE_POINTS.length - 1];
/** 천장에 걸린 지도 조각 (3D 그림) */
export let PIECE = VERSIONS[0].piece;
export let PIECE_ISLE = VERSIONS[0].isle;
/** 쇠문 숫자 자물쇠: 섬의 위도·경도 숫자 8개 */
export const coordCode = () => (LAT[ISLAND.r] + LON[ISLAND.c]).replace(/\D/g, ""); // "47300854"

/** 깃발 글자표: 글자 → 깃발 무늬 */
type FlagPattern = "solid" | "hsplit" | "vsplit" | "cross" | "diag" | "border" | "stripes" | "saltire";
export interface FlagSpec { a: string; b: string; p: FlagPattern }
const C = { R: "#c8372d", Y: "#e8c440", B: "#2f5fb0", W: "#f2efe6", K: "#222222" };
export const FLAGS: Record<string, FlagSpec> = {
  등: { a: C.Y, b: C.Y, p: "solid" },
  파: { a: C.B, b: C.W, p: "hsplit" },
  별: { a: C.B, b: C.W, p: "border" },
  항: { a: C.R, b: C.W, p: "vsplit" },
  닻: { a: C.W, b: C.R, p: "cross" },
  섬: { a: C.Y, b: C.K, p: "diag" },
  보: { a: C.B, b: C.Y, p: "stripes" },
  도: { a: C.B, b: C.W, p: "saltire" },
  바: { a: C.Y, b: C.B, p: "vsplit" },
  구: { a: C.R, b: C.Y, p: "hsplit" },
  물: { a: C.B, b: C.B, p: "solid" },
  다: { a: C.R, b: C.Y, p: "border" },
  대: { a: C.K, b: C.W, p: "stripes" },
};
/** 보물 상자 다이얼에 새겨진 글자 (깃발 글자표와 같은 13개, 섞인 순서) */
export const CHEST_ALPHABET = ["등", "파", "별", "항", "닻", "섬", "보", "도", "바", "구", "물", "다", "대"];
/** 등대 깃대에 걸린 깃발 (위에서 아래로) = 보물 상자 단어. 「바다별섬 등대」 방에도 같은 깃발이 걸려 있어 다시 해도 바뀌지 않는다 */
export const LIGHTHOUSE_WORD = ["바", "다", "별", "섬"];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

/** 천이 살짝 굽이치는 빛 */
const CLOTH = () => pattern("cbCloth", 24, 10, `<rect width="8" height="10" fill="#fff" opacity=".13"/><rect x="14" width="7" height="10" fill="#000" opacity=".1"/>`);

/** 깃발 하나 (x, y 왼쪽 위) */
export function flagSvg(f: FlagSpec, x: number, y: number, w: number, h: number) {
  const r = (xx: number, yy: number, ww: number, hh: number, c: string) => `<rect x="${xx}" y="${yy}" width="${ww}" height="${hh}" fill="${c}"/>`;
  let inner = "";
  switch (f.p) {
    case "solid": inner = r(x, y, w, h, f.a); break;
    case "hsplit": inner = r(x, y, w, h / 2, f.a) + r(x, y + h / 2, w, h / 2, f.b); break;
    case "vsplit": inner = r(x, y, w / 2, h, f.a) + r(x + w / 2, y, w / 2, h, f.b); break;
    case "cross": inner = r(x, y, w, h, f.a) + r(x + w * 0.4, y, w * 0.2, h, f.b) + r(x, y + h * 0.38, w, h * 0.24, f.b); break;
    case "diag": inner = r(x, y, w, h, f.b) + `<polygon points="${x},${y} ${x + w},${y} ${x},${y + h}" fill="${f.a}"/>`; break;
    case "border": inner = r(x, y, w, h, f.a) + r(x + w * 0.28, y + h * 0.28, w * 0.44, h * 0.44, f.b); break;
    case "stripes": inner = r(x, y, w, h, f.a) + r(x, y + h / 3, w, h / 3, f.b); break;
    case "saltire":
      inner = r(x, y, w, h, f.a) +
        `<path d="M${x} ${y} L${x + w} ${y + h} M${x + w} ${y} L${x} ${y + h}" stroke="${f.b}" stroke-width="${h * 0.18}"/>`;
      break;
  }
  return `${inner}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${CLOTH()}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#111" stroke-width="1.5"/>`;
}

/** 깃발 글자표 (서랍 속) */
export function codebookSvg() {
  const cells = CHEST_ALPHABET.slice()
    .sort((a, b) => a.localeCompare(b, "ko"))
    .map((syl, i) => {
      const x = 20 + (i % 5) * 110;
      const y = 20 + Math.floor(i / 5) * 92;
      return `${flagSvg(FLAGS[syl], x, y, 70, 46)}<text x="${x + 35}" y="${y + 72}" font-size="20" text-anchor="middle" fill="#3b2a1a" font-weight="bold">${syl}</text>`;
    })
    .join("");
  return svg(`<rect width="560" height="300" fill="${dg("#fff8e2", "#ecdfb8")}"/><rect x="5" y="5" width="550" height="290" rx="4" fill="none" stroke="#b08a4a" stroke-width="2"/>${cells}`, "0 0 560 300");
}

/** 등대와 깃대 (망원경으로 본 모습) */
export function lighthouseSvg() {
  const flags = LIGHTHOUSE_WORD.map((s, i) => flagSvg(FLAGS[s], 262, 60 + i * 46, 58, 38)).join("");
  return svg(`
    <defs><radialGradient id="cabinTv" cx="50%" cy="50%" r="50%"><stop offset="80%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000"/></radialGradient></defs>
    <rect width="400" height="300" fill="${vg("#5f8fc4", "#a9d2ec", "#e4f1f4")}"/>
    <g fill="#fff" opacity=".85"><path d="M30 74q4 -16 20 -14q8 -16 26 -8q18 -2 18 14q10 6 0 10H34q-12 0 -4 -2Z"/><path d="M300 40q4 -12 16 -10q8 -12 22 -4q14 0 14 10q8 6 0 8H304q-10 0 -4 -4Z" opacity=".8"/></g>
    <rect y="206" width="400" height="94" fill="${vg("#3f8fb8", "#1d5a86")}"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${i * 60 - 20} ${230 + (i % 3) * 14}q15 -10 30 0t30 0" stroke="#d6f0fa" stroke-width="3" fill="none"/>`).join("")}
    <path d="M70 224Q84 200 118 204Q160 192 214 206Q286 202 300 226Q190 242 70 224Z" fill="${vg("#a08a6a", "#6e5c44")}" stroke="#3a2e20" stroke-width="2"/>
    <path d="M118 210L136 72H184L202 210Z" fill="${hg("#cfc4ae", "#ffffff", "#f2ebdc", "#b3a68c")}" stroke="#3a3228" stroke-width="2.2"/>
    <path d="M131.3 108H188.7L191.3 128H128.7ZM125.6 152H194.4L197.5 174H122.7Z" fill="${hg("#8f1f18", "#e8584a", "#c8372d", "#7c1a14")}"/><path d="M152 210v-22a8 8 0 0 1 16 0v22Z" fill="#4a3018" stroke="#2a1a0c" stroke-width="1.6"/><rect x="154" y="134" width="12" height="13" rx="2" fill="#33485c" stroke="#2a1a0c" stroke-width="1.4"/>
    <rect x="126" y="66" width="68" height="8" rx="2" fill="#3a404c"/><rect x="138" y="42" width="44" height="25" fill="${vg("#fff6c4", "#ffd866")}" stroke="#2a2e36" stroke-width="3"/><path d="M152 42V67M168 42V67" stroke="#2a2e36" stroke-width="2.4"/>${glow(160, 54, 52, "#ffeaa0", 0.8)}
    <path d="M130 43L160 18L190 43Z" fill="${hg("#8f1f18", "#e8584a", "#8f1f18")}" stroke="#3a0e0a" stroke-width="2"/>${knob(160, 16, 4)}
    <path d="M255 214V28" stroke="#3a2a1a" stroke-width="7"/><path d="M254 214V28" stroke="#a87a48" stroke-width="3"/><path d="M255 40H330" stroke="#3a2a1a" stroke-width="5"/><path d="M255 39.5H330" stroke="#a87a48" stroke-width="2"/>${knob(255, 26, 5)}
    <line x1="260" y1="42" x2="260" y2="246" stroke="#5a4a34" stroke-width="1.6"/>
    ${flags}
    <rect width="400" height="300" fill="url(#cabinTv)"/>
    <circle cx="200" cy="150" r="148" fill="none" stroke="#000" stroke-width="6"/>`, "0 0 400 300");
}

/** 지도 그림. full 이면 찢긴 귀퉁이까지 붙은 모습 */
export function chartSvg(full: boolean, x = 0, y = 0, w = 520, h = 340) {
  const px = (c: number) => x + 84 + c * ((w - 124) / 5);
  const py = (r: number) => y + h - 40 - r * ((h - 80) / 4);
  const tearX = px(TEAR_C);
  const grid =
    LON.map((l, c) => `<line x1="${px(c)}" y1="${py(0)}" x2="${px(c)}" y2="${py(4)}" stroke="#7a6a4a" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="${px(c)}" y="${y + h - 14}" font-size="20" font-weight="bold" text-anchor="middle" fill="#5a3a1a">${l}</text>`).join("") +
    LAT.map((l, r) => `<line x1="${px(0)}" y1="${py(r)}" x2="${px(5)}" y2="${py(r)}" stroke="#7a6a4a" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="${x + 12}" y="${py(r) + 7}" font-size="20" font-weight="bold" fill="#5a3a1a">${l}</text>`).join("");
  const pts = full ? ROUTE_POINTS : ROUTE_POINTS.filter((p) => p.c <= TEAR_C);
  let route = `<polyline points="${pts.map((p) => `${px(p.c)},${py(p.r)}`).join(" ")}" fill="none" stroke="#a0281e" stroke-width="4" stroke-linejoin="round"/>`;
  if (!full) {
    const last = pts[pts.length - 1];
    route += `<line x1="${px(last.c)}" y1="${py(last.r)}" x2="${tearX}" y2="${py(last.r)}" stroke="#a0281e" stroke-width="4"/>`;
  }
  // 한 칸마다 작은 화살촉
  const heads = (full ? ROUTE : ROUTE.slice(0, pts.length - 1))
    .map((d, i) => {
      const a = ROUTE_POINTS[i];
      const b = ROUTE_POINTS[i + 1];
      const mx = (px(a.c) + px(b.c)) / 2;
      const my = (py(a.r) + py(b.r)) / 2;
      const rot = { 북: -90, 동: 0, 남: 90, 서: 180 }[d];
      return `<polygon points="-7,-6 7,0 -7,6" fill="#a0281e" transform="translate(${mx} ${my}) rotate(${rot})"/>`;
    })
    .join("");
  const port = `<circle cx="${px(PORT.c)}" cy="${py(PORT.r)}" r="9" fill="#3b2a1a"/><text x="${px(PORT.c)}" y="${py(PORT.r) + 28}" font-size="18" font-weight="bold" text-anchor="middle" fill="#3b2a1a">⚓ 항구</text>`;
  const island = full
    ? `<ellipse cx="${px(ISLAND.c)}" cy="${py(ISLAND.r)}" rx="26" ry="14" fill="#c9a66a" stroke="#5a3a1a" stroke-width="2"/>
       <path d="M${px(ISLAND.c) - 7} ${py(ISLAND.r) - 7} l14 14 M${px(ISLAND.c) + 7} ${py(ISLAND.r) - 7} l-14 14" stroke="#a0281e" stroke-width="3"/>
       <text x="${px(ISLAND.c)}" y="${py(ISLAND.r) - 20}" font-size="18" font-weight="bold" text-anchor="middle" fill="#3b2a1a">섬</text>`
    : "";
  const rose = `<g transform="translate(${(px(0) + px(1)) / 2} ${y + 66})">
      <polygon points="0,-28 7,0 0,6 -7,0" fill="#a0281e"/><polygon points="0,28 7,0 0,-6 -7,0" fill="#5a3a1a"/>
      <text y="-32" font-size="18" text-anchor="middle" fill="#3b2a1a" font-weight="bold">북</text></g>`;
  const missing = full
    ? `<path d="M${tearX} ${y} l-6 30 l8 26 l-7 40 l9 50 l-6 44 l7 60 l-5 ${h - 250}" fill="none" stroke="#8a6a3a" stroke-width="2" stroke-dasharray="3 3"/>`
    : `<path d="M${tearX} ${y} l-6 30 l8 26 l-7 40 l9 50 l-6 44 l7 60 l-5 ${h - 250} L${x + w} ${y + h} L${x + w} ${y} Z" fill="#2a1a10"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${dg("#fbf0cf", "#e6d2a0")}" stroke="#5a3a1a" stroke-width="3"/><rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" fill="none" stroke="#a5803a" stroke-width="1.4"/>
    ${grid}${route}${heads}${port}${island}${rose}${missing}`;
}

/** 나침반 (선장이 키 앞에서 내려다본 모습: 위쪽 빨간 선 = 배 앞쪽) */
export function compassSvg(needle: boolean) {
  const rot = needle ? -COMPASS.indexOf(BOW) * 90 : 37;
  const letters = COMPASS.map((d, i) => {
    const a = (i * Math.PI) / 2;
    // 글자는 방향판과 함께 돌지만 똑바로 서 있게
    return `<g transform="translate(${Math.sin(a) * 62} ${-Math.cos(a) * 62}) rotate(${-rot})"><text y="9" font-size="26" text-anchor="middle" fill="#2a1d10" font-weight="bold">${d}</text></g>`;
  }).join("");
  const ticks = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    return `<line x1="${Math.sin(a) * 92}" y1="${-Math.cos(a) * 92}" x2="${Math.sin(a) * (i % 4 ? 86 : 80)}" y2="${-Math.cos(a) * (i % 4 ? 86 : 80)}" stroke="#2a1d10" stroke-width="2"/>`;
  }).join("");
  return svg(`
    <g transform="translate(130 142)">
      <circle r="121" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="4"/><circle r="108" fill="none" stroke="#7a5018" stroke-width="2.5"/>
      <circle r="100" fill="${dg("#fffaea", "#efe2bc")}" stroke="#3a240c" stroke-width="2.5"/>
      <g transform="rotate(${rot})">${ticks}${letters}
        ${needle ? `<path d="M0 -46L10 0H-10Z" fill="#d8382c" stroke="#6a1410" stroke-width="1.5"/><path d="M0 46L10 0H-10Z" fill="#4a505c" stroke="#20242c" stroke-width="1.5"/>${knob(0, 0, 8)}` : ""}
      </g>
      <line x1="0" y1="-122" x2="0" y2="-96" stroke="#d01010" stroke-width="5"/>
      <text y="-126" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffd0c0">배 앞쪽</text>
    </g>`, "0 0 260 280");
}

/** 꼬인 밧줄 한 줄 */
const rope = (d: string, w = 6) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#4a3416" stroke-width="${w + 2.6}"/><path d="${d}" stroke="#eed9a4" stroke-width="${w}"/><path d="${d}" stroke="#b08a4a" stroke-width="${w}" stroke-dasharray="1.6 ${(w * 0.75).toFixed(1)}" stroke-linecap="butt"/></g>`;

/** 매듭 하나의 그림. (0,0) 을 가운데로 */
function knotDoodle(i: number) {
  return [
    `${rope("M-32 0H32")}<ellipse rx="10" ry="12" fill="#eed9a4" stroke="#4a3416" stroke-width="1.8"/><path d="M-5 -9Q2 0 -4 9M2 -11Q8 0 3 10" stroke="#a67f42" stroke-width="2" fill="none"/>`,
    `${rope("M0 -32V-8")}${rope("M0 -8C22 -6 20 30 0 30C-20 30 -22 -6 0 -8")}<ellipse cy="-9" rx="8.5" ry="6.5" fill="#eed9a4" stroke="#4a3416" stroke-width="1.8"/><path d="M-4 -13Q2 -9 -3 -4M2 -14Q7 -9 3 -4" stroke="#a67f42" stroke-width="1.8" fill="none"/>`,
    `${rope("M-34 -8H-14C6 -8 8 10 -8 10C-20 10 -16 -8 -2 -12")}${rope("M34 8H14C-6 8 -8 -10 8 -10C20 -10 16 8 2 12")}`,
    `${rope("M0 -32C2 -22 18 -22 16 -11C14 0 -16 0 -16 12C-16 24 14 24 14 12C14 0 -16 0 -16 -12C-16 -22 -2 -22 0 -14", 5.4)}${rope("M0 20V32", 5.4)}`,
    `${rope("M-34 -7H-8C10 -7 14 -4 14 0C14 5 8 7 -34 7")}${rope("M34 -7H8C-10 -7 -14 -4 -14 0C-14 5 -8 7 34 7")}${rope("M-20 -7H-4")}`,
    `<rect x="-7" y="-32" width="14" height="64" rx="4" fill="${hg("#5e341c", "#c08048", "#7a4a26")}" stroke="#2a1408" stroke-width="1.8"/>${rope("M-32 -14H-9")}${rope("M-9 -12L9 -4M-9 2L9 10M-9 -12L9 10")}${rope("M9 12H32")}`,
  ][i];
}

/** 긴 글은 가운데 띄어쓰기에서 두 줄로 */
function twoLines(t: string) {
  if (t.length < 14) return [t];
  const gaps = [...t].map((c, i) => (c === " " ? i : -1)).filter((i) => i > 0);
  const cut = gaps.reduce((a, b) => (Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a));
  return [t.slice(0, cut), t.slice(cut + 1)];
}

export function knotBoardSvg(x: number, y: number, w: number, h: number, withText: boolean) {
  const cw = w / 3;
  const ch = h / 2;
  const k = withText ? 0.94 : 0.76;
  const cells = KNOTS.map((knot, i) => {
    const cx = x + (i % 3) * cw + cw / 2;
    const cy = y + Math.floor(i / 3) * ch + ch / 2 - (withText ? 24 : 8);
    return `<g transform="translate(${cx} ${cy}) scale(${k})">${knotDoodle(i)}</g>
      <text x="${cx}" y="${cy + (withText ? 50 : 38)}" font-size="${withText ? 18 : 12.5}" font-weight="bold" text-anchor="middle" fill="#fff3d6">${knot.name}</text>
      ${withText ? twoLines(knot.desc).map((t, k2) => `<text x="${cx}" y="${cy + 68 + k2 * 15.5}" font-size="14" text-anchor="middle" fill="#f0e4c0">${t}</text>`).join("") : ""}`;
  }).join("");
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${dg("#4f8a68", "#2f6248")}"/>${withText ? `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" fill="none" stroke="#a5672f" stroke-width="8"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" fill="none" stroke="#3a1c0c" stroke-width="1.6"/>` : ""}${cells}`;
}

/* ───────────────────────── 장면 ───────────────────────── */

const LOOK: Look = { light: "#ffeac0", lightPower: 0.44, lightX: 400, edge: "#1c0e06", edgePower: 0.42, tagBg: "#1a0e06", tagFg: "#f6e7cc", tagY: 34 };
const MAHOG = "#a5562f";
const TEAK = "#9a6236";
const GOLD = "#e0b354";
const STEEL = "#7d95a2";

function wall(label: string, inner: string) {
  const planks = pattern("cbPlank", 400, 102, ["#b6c5ae", "#adbca4", "#c0cdb6"].map((c, i) => {
    const y = i * 34, cut = [118, 306, 212][i];
    return `<rect y="${y}" width="400" height="34" fill="${c}"/><path d="M0 ${y + 1.2}H400" stroke="#fff" stroke-opacity=".5" stroke-width="1.8"/><path d="M0 ${y + 33}H400" stroke="#45553f" stroke-opacity=".62" stroke-width="2.2"/><path d="M${cut} ${y}v34" stroke="#45553f" stroke-opacity=".5" stroke-width="1.8"/>${[cut - 8, cut + 8].map((x) => `<circle cx="${x}" cy="${y + 10}" r="1.8" fill="#5c6a54"/><circle cx="${x}" cy="${y + 25}" r="1.8" fill="#5c6a54"/>`).join("")}`;
  }).join(""));
  const ribs = [30, 290, 510, 770].map((x) => `<rect x="${x + 13}" y="0" width="7" height="300" fill="#000" opacity=".2"/>${wood(x - 13, 0, 26, 306, MAHOG, { dir: "v", r: 0 })}<path d="M${x - 13} 40H${x + 13}V62Q${x + 13} 92 ${x} 96Q${x - 13} 92 ${x - 13} 62Z" fill="${metal(tone(MAHOG, 0.1))}" stroke="#2a1008" stroke-width="1.6" opacity=".9"/>${knob(x, 62, 4)}`).join("");
  return svg(`${sceneDefs("cb", LOOK)}
    <rect width="800" height="302" fill="${planks}"/><rect width="800" height="302" fill="${grain("h")}" opacity=".45"/>
    <rect width="800" height="302" fill="${vg("#fff4d6", "#3a4a38")}" opacity=".16"/>${ribs}
    <path d="M0 38Q400 66 800 38V46Q400 76 0 46Z" fill="#000" opacity=".22"/><path d="M0 0H800V36Q400 64 0 36Z" fill="${vg(tone(MAHOG, 0.24), tone(MAHOG, -0.2))}" stroke="#2a1008" stroke-width="2"/><path d="M0 0H800V36Q400 64 0 36Z" fill="${grain("h")}"/><path d="M0 28Q400 56 800 28" fill="none" stroke="#2a1008" stroke-width="1.6" opacity=".6"/><path d="M0 31Q400 59 800 31" fill="none" stroke="#fff" stroke-width="1.4" opacity=".3"/>
    ${panelling(300, 102, MAHOG)}
    ${boards(402, "#bd8850", 14)}
    ${objects("cb", inner)}${finish("cb", label, LOOK)}`);
}

function northScene(s: GameState) {
  const needle = !!s.flags.needleIn;
  const spoke = (i: number) => `<g transform="rotate(${i * 45} 490 230)"><path d="M486 214V166H494V214Z" fill="${metal(TEAK)}" stroke="#2a1408" stroke-width="1.6"/><path d="M485 160Q481 146 486 136Q490 130 494 136Q499 146 495 160Z" fill="${metal(TEAK)}" stroke="#2a1408" stroke-width="1.8"/></g>`;
  return wall("배 앞쪽 · 운전대와 둥근 창", `
    <g data-hotspot="porthole">
      <circle cx="152" cy="175" r="76" fill="#000" opacity=".28"/>
      <circle cx="150" cy="170" r="76" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="2.6"/>
      <circle cx="150" cy="170" r="58" fill="${vg("#4f86c0", "#b6dcee")}" stroke="#3a240c" stroke-width="3"/>
      <clipPath id="cabinPort"><circle cx="150" cy="170" r="56.5"/></clipPath>
      <g clip-path="url(#cabinPort)"><g fill="#fff" opacity=".85"><path d="M104 146q3 -12 14 -10q6 -10 18 -4q12 0 12 10q6 4 0 6H106q-8 0 -2 -2Z"/></g>
        <path d="M170 184Q178 174 188 174Q202 176 210 184Z" fill="#7a6a50"/><path d="M181 176L183 146H190L192 176Z" fill="#fff8ec" stroke="#4a4030" stroke-width="1"/><path d="M182.2 158H190.8V165H181.7Z" fill="#d8443a"/><rect x="182" y="138" width="9" height="8" fill="#ffe27a" stroke="#3a3428" stroke-width="1.2"/><path d="M180 139L186.5 131L193 139Z" fill="#c8372d"/>${glow(186, 142, 22, "#fff0a8", 0.9)}
        <rect x="90" y="182" width="120" height="50" fill="${vg("#3f9ac4", "#1c5c8c")}"/><path d="M90 192q15 -11 30 0t30 0t30 0t30 0" stroke="#e6f8ff" stroke-width="3" fill="none"/><path d="M84 208q15 -10 30 0t30 0t30 0t30 0" stroke="#a8dcf0" stroke-width="2.6" fill="none"/></g>
      <path d="M108 156Q116 128 142 120" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      ${Array.from({ length: 8 }, (_, i) => knob(+(150 + Math.cos((i * Math.PI) / 4) * 67).toFixed(1), +(170 + Math.sin((i * Math.PI) / 4) * 67).toFixed(1), 4.6)).join("")}
    </g>
    <g data-hotspot="telescope">
      ${ground(310, 402, 46)}
      ${[284, 338, 311].map((x) => `<path d="M311 306L${x} 400" stroke="#2a1408" stroke-width="9" stroke-linecap="round"/><path d="M310 306L${x - 0.6} 399" stroke="#b97a44" stroke-width="5" stroke-linecap="round"/>`).join("")}<circle cx="311" cy="306" r="9" fill="${ball(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      <g transform="rotate(-24 310 296)"><rect x="236" y="288" width="22" height="16" rx="2" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="1.8"/><rect x="254" y="284" width="66" height="24" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="318" y="280" width="56" height="32" rx="3" fill="${metalV(tone(GOLD, 0.1))}" stroke="#5a3e12" stroke-width="2"/><rect x="370" y="277" width="13" height="38" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="274" y="283" width="7" height="26" fill="${metalV(MAHOG)}" stroke="#2a1008" stroke-width="1.4"/><rect x="334" y="279" width="7" height="34" fill="${metalV(MAHOG)}" stroke="#2a1008" stroke-width="1.4"/></g>
    </g>
    <g data-hotspot="wheel">
      ${ground(490, 402, 62)}
      <path d="M470 262H510L522 384H458Z" fill="${hg(tone(MAHOG, -0.2), tone(MAHOG, 0.24), tone(MAHOG, -0.28))}" stroke="#2a1008" stroke-width="2.4"/><path d="M478 292H502L508 366H472Z" fill="none" stroke="#2a1008" stroke-width="1.8" opacity=".6"/>${wood(448, 382, 84, 18, MAHOG, { r: 3, gloss: 0.5 })}
      ${Array.from({ length: 8 }, (_, i) => spoke(i)).join("")}
      <circle cx="490" cy="230" r="70" fill="none" stroke="#2a1408" stroke-width="19"/><circle cx="490" cy="230" r="70" fill="none" stroke="${TEAK}" stroke-width="15"/><circle cx="490" cy="230" r="75" fill="none" stroke="#fff" stroke-width="2.4" opacity=".35"/><circle cx="490" cy="230" r="70" fill="none" stroke="${GOLD}" stroke-width="4"/><circle cx="490" cy="230" r="70" fill="none" stroke="#5a3e12" stroke-width=".9"/>
      <circle cx="490" cy="230" r="24" fill="${metalV(TEAK)}" stroke="#2a1408" stroke-width="2.2"/><circle cx="490" cy="230" r="16" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${knob(490, 230, 6.5)}
    </g>
    <g data-hotspot="compass">
      ${ground(645, 402, 52)}
      <path d="M614 316H676L684 388H606Z" fill="${hg(tone(MAHOG, -0.2), tone(MAHOG, 0.24), tone(MAHOG, -0.28))}" stroke="#2a1008" stroke-width="2.4"/><path d="M622 328H668L673 376H617Z" fill="none" stroke="#2a1008" stroke-width="1.8" opacity=".6"/>${wood(600, 386, 90, 15, MAHOG, { r: 3, gloss: 0.5 })}
      ${[[603, "#3fae62"], [687, "#e04a34"]].map(([x, c]) => `<path d="M${x} 318H645" stroke="#5a3e12" stroke-width="6"/><path d="M${x} 317H645" stroke="${GOLD}" stroke-width="2.6"/><circle cx="${x}" cy="316" r="13" fill="${ball(c as string)}" stroke="${tone(c as string, -0.66)}" stroke-width="2"/>`).join("")}
      <path d="M600 306Q600 326 645 326Q690 326 690 306Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
      <ellipse cx="645" cy="302" rx="46" ry="15" fill="${metalV(tone(GOLD, 0.1))}" stroke="#5a3e12" stroke-width="2.2"/><ellipse cx="645" cy="301" rx="37" ry="11" fill="${needle ? "#fffaea" : "#e6dcc0"}" stroke="#5a3e12" stroke-width="1.6"/>
      ${needle ? `<path d="M618 301L645 297.5V304.5Z" fill="#d8382c" stroke="#6a1410" stroke-width="1"/><path d="M672 301L645 297.5V304.5Z" fill="#4a505c" stroke="#20242c" stroke-width="1"/>${knob(645, 301, 3)}` : `<path d="M645 292v4M645 306v4M612 301h5M673 301h5" stroke="#8a7450" stroke-width="2"/><circle cx="645" cy="301" r="2.6" fill="#8a7450"/>`}
      <path d="M602 298Q606 256 645 254Q684 256 688 298" fill="#dff4fa" fill-opacity=".38" stroke="${GOLD}" stroke-width="3.6"/><path d="M602 298Q606 256 645 254Q684 256 688 298" fill="none" stroke="#5a3e12" stroke-width=".9" transform="translate(0 -2)"/><path d="M614 288Q618 268 638 262" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".85"/>${knob(645, 252, 5.5)}
    </g>
    <g data-hotspot="shipBell">
      ${wood(704, 104, 62, 12, MAHOG, { r: 2, gloss: 0.5 })}<path d="M729 116v-3a6 6 0 0 1 12 0v3" fill="none" stroke="#5a3e12" stroke-width="5"/><path d="M729 116v-3a6 6 0 0 1 12 0v3" fill="none" stroke="${GOLD}" stroke-width="2.4"/>
      <circle cx="735" cy="178" r="7" fill="${ball("#a5743a")}" stroke="#3a240c" stroke-width="1.8"/><path d="M735 116Q752 118 752 138Q752 162 766 172H704Q718 162 718 138Q718 118 735 116Z" fill="${hg("#8a5e1e", "#fbe6a4", "#e0b354", "#8a5e1e")}" stroke="#5a3e12" stroke-width="2.4" stroke-linejoin="round"/><path d="M720 150H750M710 166H760" stroke="#5a3e12" stroke-width="1.8" opacity=".55"/><rect x="700" y="169" width="70" height="7" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      ${rope("M735 184V222", 4)}<path d="M730 220H740L743 240Q735 246 727 240Z" fill="${hg("#a8262c", "#f0585a", "#8f1c22")}" stroke="#3a0c10" stroke-width="1.6"/>
    </g>
  `);
}

/** 탁자 위에 비스듬히 펼친 지도 */
function flatChart(full: boolean) {
  const at = (u: number, v: number) => `${(222 + v * -14 + u * (158 + v * 28)).toFixed(1)} ${(216 + v * 34).toFixed(1)}`;
  const c = (p: { c: number; r: number }) => at((p.c + 0.5) / 6.2, 1 - (p.r + 0.6) / 5.2);
  const pts = full ? ROUTE_POINTS : ROUTE_POINTS.filter((p) => p.c <= TEAR_C);
  const edge = full ? `L${at(1, 0)}L${at(1, 1)}` : `L${at(0.5, 0)}L${at(0.47, 0.16)}L${at(0.52, 0.34)}L${at(0.47, 0.55)}L${at(0.53, 0.76)}L${at(0.49, 1)}`;
  const line = (d: string) => `<path d="${d}" stroke="#a5803a" stroke-width=".9" stroke-dasharray="3 2.4"/>`;
  const w = full ? 1 : 0.46;
  return `<path d="M${at(0, 0)}${edge}L${at(0, 1)}Z" fill="#000" opacity=".25" transform="translate(3 3)"/><path d="M${at(0, 0)}${edge}L${at(0, 1)}Z" fill="${vg("#fff6d8", "#ecd9a6")}" stroke="#7a5a2a" stroke-width="1.8" stroke-linejoin="round"/>
    ${[0.2, 0.4, 0.6, 0.8].map((v) => line(`M${at(0.04, v)}L${at(w, v)}`)).join("")}${[0.14, 0.3, 0.46, 0.62, 0.78, 0.92].filter((u) => u <= w).map((u) => line(`M${at(u, 0.05)}L${at(u, 0.95)}`)).join("")}
    <path d="M${pts.map(c).join("L")}${full ? "" : `L${at(0.48, 1 - (pts[pts.length - 1].r + 0.6) / 5.2)}`}" fill="none" stroke="#c8281e" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="${c(PORT).split(" ")[0]}" cy="${c(PORT).split(" ")[1]}" r="4" fill="#3b2a1a"/>${full ? `<ellipse cx="${c(ISLAND).split(" ")[0]}" cy="${c(ISLAND).split(" ")[1]}" rx="11" ry="4.5" fill="#d9ac68" stroke="#5a3a1a" stroke-width="1.4"/>` : ""}
    <path d="M${at(0.07, 0.08)}l5 5l-5 5l-5 -5Z" fill="#c8281e"/>`;
}

function eastScene(s: GameState) {
  const drawerOpen = !!s.flags.drawerOpen;
  const fixed = !!s.flags.chartFixed;
  return wall("배 오른쪽 · 지도 탁자", `
    <g data-hotspot="lantern">
      ${glow(660, 146, 130, "#ffdc8a", 0.85)}
      <path d="M660 40V84" stroke="#20242c" stroke-width="5"/><path d="M660 40V84" stroke="${STEEL}" stroke-width="2" stroke-dasharray="6 3"/><path d="M642 100Q642 82 660 82Q678 82 678 100" fill="none" stroke="#5a3e12" stroke-width="6"/><path d="M642 100Q642 82 660 82Q678 82 678 100" fill="none" stroke="${GOLD}" stroke-width="3"/>
      <path d="M640 108L648 96H672L680 108Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="640" y="108" width="40" height="58" rx="4" fill="${vg("#fff8d0", "#ffd25a", "#ffb43a")}" stroke="#5a3e12" stroke-width="2"/><path d="M660 122Q673 144 660 158Q647 144 660 122Z" fill="#fffbe6" stroke="#f29a2a" stroke-width="1.4"/><path d="M650 108V166M670 108V166M640 128H680M640 148H680" stroke="#5a3e12" stroke-width="2.2"/><rect x="634" y="164" width="52" height="10" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
    </g>
    <g data-hotspot="bottleShip">
      ${[84, 214].map((x) => `<path d="M${x - 8} 172H${x + 8}L${x} 194Z" fill="${tone(MAHOG, -0.2)}" stroke="#2a1008" stroke-width="1.8" stroke-linejoin="round"/>`).join("")}${wood(56, 162, 198, 12, MAHOG, { r: 3, gloss: 0.5 })}
      <path d="M92 162L98 150H112L118 162ZM176 162L182 150H196L202 162Z" fill="${metalV(TEAK)}" stroke="#2a1408" stroke-width="1.6"/>
      <path d="M80 128Q80 100 112 100H186Q206 102 214 118H234V138H214Q206 154 186 156H112Q80 156 80 128Z" fill="#dff4fa" fill-opacity=".58" stroke="#3a6a78" stroke-width="2.2"/><rect x="232" y="119" width="16" height="18" rx="2" fill="${metalV("#c08a52")}" stroke="#2a1408" stroke-width="1.6"/>
      <path d="M88 144q9 -6 18 0t18 0t18 0t18 0t18 0t20 0Q196 152 184 152H114Q94 152 88 144Z" fill="#4fa8d0"/><path d="M116 132H180L170 146H126Z" fill="${vg("#b8703a", "#7a4420")}" stroke="#2a1408" stroke-width="1.6"/><path d="M148 132V104" stroke="#2a1408" stroke-width="2.4"/><path d="M151 107Q170 116 172 129H151Z" fill="#fffdf4" stroke="#6a5a3a" stroke-width="1.3"/><path d="M145 109Q130 118 126 129H145Z" fill="#ffe9c8" stroke="#6a5a3a" stroke-width="1.3"/><path d="M148 104h11l-3 3l3 3h-11Z" fill="#d8382c"/>
      <path d="M94 116Q100 107 116 106H168" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".9"/>
    </g>
    ${table(140, 254, 440, 402, TEAK, { depth: 42, thick: 16, leg: 20, apron: 0 })}${wood(168, 270, 78, 44, tone(TEAK, -0.14), { r: 0 })}${wood(474, 270, 78, 44, tone(TEAK, -0.14), { r: 0 })}
    <g data-hotspot="chart">${flatChart(fixed)}</g>
    <g data-hotspot="logbook">
      <path d="M432 246L440 220H512L520 246Z" fill="#000" opacity=".25" transform="translate(2 4)"/><path d="M430 238L439 212H511L518 238V247H430Z" fill="#fff6dc" stroke="#5a1418" stroke-width="1.6"/><path d="M432 242H517M432 245H517" stroke="#c9b98f" stroke-width="1"/>
      <path d="M428 236L438 209H512L520 236Z" fill="${vg("#c0383e", "#8f2228")}" stroke="#3a0a0e" stroke-width="2.2" stroke-linejoin="round"/><path d="M446 209L439 236" stroke="${GOLD}" stroke-width="4"/><path d="M463 217H498L502 228H460Z" fill="${GOLD}" stroke="#5a3e12" stroke-width="1.2"/><path d="M468 222.5H494" stroke="#6a3a10" stroke-width="2"/>
    </g>
    <g data-hotspot="drawer">
      ${drawerOpen
        ? `<path d="M250 270H470L486 306H234Z" fill="${vg("#1c0e06", "#5e3a20")}" stroke="#2a1408" stroke-width="2"/>
           ${glow(360, 288, 90, "#fff0c0", 0.5)}<path d="M296 302L304 276H396L404 302Z" fill="${dg("#fffaea", "#ecdfb8")}" stroke="#7a5a2a" stroke-width="1.6"/>${CHEST_ALPHABET.slice(0, 5).map((syl, i) => flagSvg(FLAGS[syl], 309 + i * 17.5, 281, 13, 8)).join("")}<path d="M308 296H392" stroke="#a5803a" stroke-width="1.6"/>
           ${wood(228, 302, 264, 42, tone(TEAK, 0.06), { r: 3, gloss: 0.5 })}${knob(360, 323, 7)}`
        : `${bevel(248, 272, 224, 46, tone(TEAK, 0.06), 6)}
           <circle cx="360" cy="295" r="18" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><circle cx="360" cy="295" r="13" fill="#fff6dc" stroke="#5a3e12" stroke-width="1.4"/>${[0, 90, 180, 270].map((d) => `<path d="M360 284.5l4 6h-8Z" fill="#a0281e" transform="rotate(${d} 360 295)"/>`).join("")}${knob(360, 295, 3.4)}`}
    </g>
    <g data-hotspot="barrel">
      ${ground(660, 402, 66)}
      <path d="M612 306Q598 352 614 400H706Q722 352 708 306Z" fill="${hg(tone(TEAK, -0.3), tone(TEAK, 0.3), TEAK, tone(TEAK, -0.38))}" stroke="#2a1408" stroke-width="2.4"/>${[628, 644, 660, 676, 692].map((x) => `<path d="M${x} 306Q${x + (x - 660) * 0.24} 352 ${x} 400" fill="none" stroke="#2a1408" stroke-width="1.6" opacity=".55"/>`).join("")}
      ${[318, 378].map((y) => `<path d="M606.5 ${y}Q660 ${y + 12} 713.5 ${y}V${y + 11}Q660 ${y + 23} 606.5 ${y + 11}Z" fill="${metal(STEEL)}" stroke="#20242c" stroke-width="1.8"/>`).join("")}
      <ellipse cx="660" cy="306" rx="48" ry="12" fill="${metalV(tone(TEAK, 0.14))}" stroke="#2a1408" stroke-width="2.4"/><ellipse cx="660" cy="306" rx="39" ry="8.5" fill="${tone(TEAK, 0.26)}" stroke="#2a1408" stroke-width="1.4"/><path d="M640 298.5V313.5M660 297.5V314.5M680 298.5V313.5" stroke="#2a1408" stroke-width="1.2" opacity=".5"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const unlocked = !!s.flags.hatchUnlocked;
  const open = !!s.flags.hatchOpen;
  const door = open
    ? `<rect x="320" y="120" width="160" height="282" rx="12" fill="${vg("#8fd0f4", "#dff4fb")}" stroke="#20242c" stroke-width="2"/><circle cx="442" cy="160" r="17" fill="#fff6c8"/>${glow(442, 160, 56, "#fff0b0", 0.9)}
       <path d="M350 402V126M450 402V126" stroke="#2a1408" stroke-width="13"/><path d="M349 402V126M449 402V126" stroke="#b97a44" stroke-width="8"/>${Array.from({ length: 7 }, (_, i) => wood(344, 372 - i * 38, 112, 13, TEAK, { r: 2, gloss: 0.5 })).join("")}
       <path d="M320 132Q320 120 332 120L304 108Q288 112 288 128V396Q288 408 300 410L332 402Q320 402 320 390Z" fill="${hg(tone(STEEL, -0.3), STEEL)}" stroke="#20242c" stroke-width="2.2"/>`
    : `${slab(320, 120, 160, 282, STEEL, { r: 12, line: 2.6, gloss: 0.45 })}<rect x="330" y="130" width="140" height="262" rx="7" fill="none" stroke="#2f3f48" stroke-width="2"/><rect x="331.5" y="131.5" width="137" height="259" rx="7" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.4"/>
       ${[140, 380].map((y) => [338, 369, 400, 431, 462].map((x) => knob(x, y, 3.8, "#c2ccd4")).join("")).join("")}${[180, 220, 260, 300, 340].map((y) => [338, 462].map((x) => (x === 462 && y === 300 ? "" : knob(x, y, 3.8, "#c2ccd4"))).join("")).join("")}
       ${[166, 346].map((y) => `<rect x="312" y="${y}" width="34" height="18" rx="4" fill="${metalV("#a5b4be")}" stroke="#20242c" stroke-width="1.8"/>${knob(338, y + 9, 3)}`).join("")}
       <rect x="350" y="154" width="100" height="25" rx="3" fill="${vg("#fbe6a4", "#e6bf62")}" stroke="#5a3e12" stroke-width="1.8"/><text x="400" y="172" font-size="14" font-weight="bold" text-anchor="middle" fill="#4a2a10">위도 · 경도</text>
       <rect x="342" y="190" width="116" height="44" rx="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><rect x="347" y="196" width="106" height="32" rx="3" fill="#20242c"/>
       ${Array.from({ length: 8 }, (_, i) => `<rect x="${349 + i * 13}" y="199" width="11.5" height="26" rx="2" fill="${unlocked ? vg("#a8f0bc", "#5fdc88", "#3fae62") : vg("#d9c898", "#fff6dc", "#d0bd8a")}"/><text x="${354.8 + i * 13}" y="217.5" font-size="13" font-weight="bold" text-anchor="middle" fill="#2b1c10">${unlocked ? coordCode()[i] : 0}</text>`).join("")}
       <circle cx="440" cy="302" r="21" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/><path d="M436 290H444V298H452V306H444V314H436V306H428V298H436Z" fill="#15110d" stroke="#5a3e12" stroke-width="1.2"/>`;
  const steelFrame = `<path d="M308 402V122Q308 106 324 106H476Q492 106 492 122V402H480V132Q480 120 468 120H332Q320 120 320 132V402Z" fill="${vg(tone(MAHOG, 0.24), tone(MAHOG, -0.1))}" stroke="#2a1008" stroke-width="2.4"/>`;
  return wall("배 뒤쪽 · 쇠문과 매듭판", `
    ${ground(400, 402, 110)}
    <g data-hotspot="hatch">${steelFrame}${door}</g>
    <g data-hotspot="knotBoard">${knotBoardSvg(54, 84, 226, 172, false)}${frame(54, 84, 226, 172, 9, MAHOG)}</g>
    <g data-hotspot="knotBox">
      ${slab(104, 274, 130, 72, STEEL, { r: 7, line: 2.4, gloss: 0.45 })}
      ${s.flags.knotsOpen
        ? `<rect x="113" y="282" width="112" height="56" rx="4" fill="${vg("#5e1a18", "#a83a34")}" stroke="#20242c" stroke-width="1.8"/>${s.flags.needleTaken ? "" : `${glow(169, 309, 46, "#fff0c0", 0.8)}<path d="M132 309L169 302V316Z" fill="#e8402e" stroke="#6a1410" stroke-width="1.6"/><path d="M206 309L169 302V316Z" fill="#c2ccd4" stroke="#20242c" stroke-width="1.6"/>${knob(169, 309, 4.5)}`}`
        : `${Array.from({ length: 6 }, (_, i) => `<rect x="${115 + i * 18.5}" y="287" width="13" height="32" rx="6" fill="#20242c" stroke="#a5b4be" stroke-width="1.4"/><path d="M${121.5 + i * 18.5} 303V${i % 2 ? 314 : 292}" stroke="#fff6dc" stroke-width="4" stroke-linecap="round"/>${knob(121.5 + i * 18.5, i % 2 ? 314 : 292, 5, "#e04a34")}`).join("")}<rect x="112" y="324" width="114" height="16" rx="3" fill="#fff6dc" stroke="#5a3e12" stroke-width="1.2"/><text x="169" y="336.5" font-size="12.5" font-weight="bold" text-anchor="middle" fill="#4a2a10">매듭 시험 상자</text>`}
    </g>
    <g data-hotspot="ropeCoil">
      <rect x="556" y="246" width="146" height="152" fill="transparent"/>${ground(622, 402, 78)}
      ${[0, 1, 2, 3].map((i) => rope(`M${620 - 60 + i * 4} ${386 - i * 12}a${60 - i * 4} 13 0 1 0 ${120 - i * 8} 0a${60 - i * 4} 13 0 1 0 ${-(120 - i * 8)} 0`, 9)).join("")}
      ${s.flags.ropeTaken ? "" : rope("M662 356Q704 314 676 268Q672 252 688 250", 7.5)}
    </g>
    <g data-hotspot="portrait">
      <rect x="566" y="82" width="116" height="140" fill="${vg("#7fb0d0", "#cfe4e2")}"/><path d="M566 172q14 -8 29 0t29 0t29 0t29 0V222H566Z" fill="#3f86ac"/>
      <path d="M578 222Q584 186 612 180H638Q666 186 672 222Z" fill="${hg("#1c3a78", "#3f68b8", "#1c3a78")}" stroke="#0e1a3a" stroke-width="2"/><path d="M612 180L625 204L638 180Z" fill="#fffaf0" stroke="#0e1a3a" stroke-width="1.4"/>${[196, 210].map((y) => [609, 641].map((x) => knob(x, y, 3)).join("")).join("")}
      <circle cx="600" cy="142" r="6" fill="#e2b088" stroke="#6a4024" stroke-width="1.4"/><circle cx="650" cy="142" r="6" fill="#e2b088" stroke="#6a4024" stroke-width="1.4"/><ellipse cx="625" cy="142" rx="24" ry="27" fill="${ball("#f2c49a")}" stroke="#6a4024" stroke-width="1.8"/>
      <path d="M602 146Q600 178 625 182Q650 178 648 146Q640 158 625 154Q610 158 602 146Z" fill="${vg("#4a3a30", "#2a1f1a")}" stroke="#1c140c" stroke-width="1.6"/><path d="M616 160Q625 166 634 160" stroke="#e08a72" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M625 142v7" stroke="#a8704a" stroke-width="2" stroke-linecap="round"/><circle cx="616" cy="138" r="2.8" fill="#1c140c"/><circle cx="634" cy="138" r="2.8" fill="#1c140c"/><path d="M610 131q6 -4 11 0M629 131q6 -4 11 0" stroke="#2a1f1a" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M594 122Q594 98 625 96Q656 98 656 122Z" fill="${vg("#fffdf6", "#d8d4c6")}" stroke="#2a3040" stroke-width="1.8"/><path d="M596 118H654V126Q625 134 596 126Z" fill="#1c2c56" stroke="#0e1a3a" stroke-width="1.6"/><path d="M625 104v10M620 109h10M619 116q6 5 12 0" stroke="${GOLD}" stroke-width="2.2" fill="none"/>
      ${frame(566, 82, 116, 140, 10, GOLD)}
    </g>
  `);
}

function westScene(s: GameState) {
  const chestOpen = !!s.flags.chestOpen;
  const coin = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="6" fill="${metalV("#ffd24e")}" stroke="#7a4e0c" stroke-width="1.4"/>`;
  return wall("배 왼쪽 · 그물 침대와 보물 상자", `
    <g data-hotspot="beam">
      <rect y="88" width="800" height="10" fill="#000" opacity=".18"/>${wood(-4, 60, 808, 28, MAHOG, { r: 0, gloss: 0.4 })}${[30, 290, 510, 770].map((x) => `${knob(x - 6, 74, 3.4, "#a5b4be")}${knob(x + 6, 74, 3.4, "#a5b4be")}`).join("")}
      ${s.flags.pieceTaken ? "" : `${glow(546, 72, 46, "#fff0c0", 0.7)}<path d="M518 64L528 58L534 62L546 55L570 58L578 90L560 88L548 94L534 89L520 92L524 78Z" fill="${dg("#fff8dc", "#e6d2a0")}" stroke="#7a5a2a" stroke-width="2" stroke-linejoin="round"/><path d="M528 80L540 72H556V64" stroke="#c8281e" stroke-width="3" fill="none" stroke-linejoin="round"/><circle cx="564" cy="80" r="3.6" fill="#d9ac68" stroke="#5a3a1a" stroke-width="1.2"/>`}
    </g>
    <g data-hotspot="hammock">
      ${rope("M118 88L182 200", 5)}${rope("M462 88L408 200", 5)}${knob(118, 88, 6, "#a5b4be")}${knob(462, 88, 6, "#a5b4be")}
      <path d="M182 200Q295 344 408 200Q352 244 295 246Q238 244 182 200Z" fill="${vg("#fbeecb", "#d9bf86")}" stroke="#5a4420" stroke-width="2.4" stroke-linejoin="round"/><path d="M182 200Q238 244 295 246Q352 244 408 200Q352 232 295 233Q238 232 182 200Z" fill="${vg("#c9ab6c", "#a5854a")}" stroke="#5a4420" stroke-width="2"/>
      ${Array.from({ length: 9 }, (_, i) => { const t = (i + 1) / 10, x = 182 + t * 226, d = Math.sin(t * Math.PI); return `<path d="M${x.toFixed(1)} ${(200 + d * 45).toFixed(1)}L${(x + (295 - x) * 0.08).toFixed(1)} ${(200 + d * 71).toFixed(1)}" stroke="#8a6a34" stroke-width="1.8" opacity=".75"/>`; }).join("")}<path d="M200 219Q295 316 390 219" fill="none" stroke="#8a6a34" stroke-width="1.8" opacity=".7"/>
      <path d="M200 208Q216 192 240 206Q252 218 240 228Q216 226 200 208Z" fill="${vg("#e8584a", "#a82c22")}" stroke="#4a0e0a" stroke-width="1.8"/>
      ${s.flags.hookTaken ? "" : `${glow(304, 250, 40, "#fff6d8", 0.9)}<path d="M308 224V254Q308 272 293 272Q279 272 280 257" stroke="#20242c" stroke-width="9.5" fill="none" stroke-linecap="round"/><path d="M308 224V254Q308 272 293 272Q279 272 280 257" stroke="#c2ccd4" stroke-width="5.6" fill="none" stroke-linecap="round"/><path d="M280 246L288 259L273 259Z" fill="#c2ccd4" stroke="#20242c" stroke-width="1.8" stroke-linejoin="round"/><circle cx="308" cy="220" r="7" fill="none" stroke="#20242c" stroke-width="7"/><circle cx="308" cy="220" r="7" fill="none" stroke="#c2ccd4" stroke-width="3.4"/>`}
    </g>
    <g data-hotspot="chest">
      ${ground(580, 402, 124, 11)}
      ${chestOpen
        ? `<path d="M480 304Q484 226 510 216H650Q676 226 680 304Z" fill="${vg(tone(MAHOG, 0.1), tone(MAHOG, -0.3))}" stroke="#2a1008" stroke-width="2.4"/><path d="M496 300Q500 240 518 232H642Q660 240 664 300Z" fill="${vg("#5e1a18", "#9a322c")}" stroke="#2a1008" stroke-width="1.6"/><path d="M492 288Q498 236 514 224M668 288Q662 236 646 224" stroke="${GOLD}" stroke-width="6" fill="none"/>
           <rect x="484" y="292" width="192" height="24" fill="#2a1008"/>${glow(580, 296, 110, "#ffe08a", 0.7)}
           ${[[502, 304], [520, 300], [538, 305], [512, 294], [640, 303], [658, 306], [624, 306], [648, 295], [530, 293]].map(([x, y]) => coin(x, y)).join("")}
           ${s.flags.handleTaken ? "" : `<g transform="rotate(-10 582 290)"><path d="M574 262H590V282H612V298H590V318H574V298H552V282H574Z" fill="${metalV("#ffd76a")}" stroke="#5a3e12" stroke-width="2.2" stroke-linejoin="round"/>${[[582, 262], [582, 318], [552, 290], [612, 290]].map(([x, y]) => knob(x, y, 6.5, "#ffd76a")).join("")}${knob(582, 290, 8, "#ffd76a")}</g>`}
           ${wood(480, 310, 200, 90, MAHOG, { r: 3 })}`
        : `${wood(480, 306, 200, 94, MAHOG, { r: 3 })}
           <path d="M478 308Q480 256 520 252H640Q680 256 682 308Z" fill="${vg(tone(MAHOG, 0.3), tone(MAHOG, -0.12))}" stroke="#2a1008" stroke-width="2.4"/><path d="M478 308Q480 256 520 252H640Q680 256 682 308Z" fill="${grain("h")}"/><path d="M486 286Q490 262 522 259H638" fill="none" stroke="#fff" stroke-width="2.4" opacity=".35"/>`}
      ${[500, 646].map((x) => `<rect x="${x}" y="${chestOpen ? 312 : 308}" width="14" height="${chestOpen ? 88 : 92}" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>${chestOpen ? "" : `<path d="M${x} 306Q${x} 262 ${x + (x < 580 ? 10 : -4)} 252H${x + (x < 580 ? 22 : 8)}Q${x + 14} 262 ${x + 14} 306Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`}${[326, 382].map((y) => `<circle cx="${x + 7}" cy="${y}" r="2.6" fill="#fff3c4" stroke="#5a3e12" stroke-width="1"/>`).join("")}`).join("")}
      <rect x="478" y="${chestOpen ? 308 : 302}" width="204" height="11" rx="2" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><rect x="476" y="390" width="208" height="11" rx="2" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      ${chestOpen ? "" : `<rect x="538" y="294" width="84" height="48" rx="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/>${[0, 1, 2, 3].map((i) => `<rect x="${543 + i * 19}" y="302" width="17" height="32" rx="2.5" fill="${vg("#d9c898", "#fff6dc", "#d0bd8a")}" stroke="#5a3e12" stroke-width="1.2"/><text x="${551.5 + i * 19}" y="323.5" font-size="16" font-weight="bold" text-anchor="middle" fill="#6a4a1a">?</text>`).join("")}`}
    </g>
    <g data-hotspot="oilLamp">
      <rect x="696" y="150" width="70" height="110" fill="transparent"/>${glow(732, 196, 96, "#ffdc8a", 0.85)}
      <path d="M770 236H738Q732 236 732 230" fill="none" stroke="#5a3e12" stroke-width="8"/><path d="M770 236H738Q732 236 732 230" fill="none" stroke="${GOLD}" stroke-width="4"/>
      <path d="M714 226Q712 246 732 248Q752 246 750 226Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="718" y="216" width="28" height="11" rx="2" fill="${metalV(tone(GOLD, 0.1))}" stroke="#5a3e12" stroke-width="1.8"/><path d="M732 184Q743 202 732 215Q721 202 732 184Z" fill="#ffb52e" stroke="#e8741a" stroke-width="1.4"/><path d="M732 196Q737 206 732 213Q727 206 732 196Z" fill="#fffbe0"/>
      <path d="M720 217Q710 194 723 176L725 154H739L741 176Q754 194 744 217Z" fill="#fff8e0" fill-opacity=".36" stroke="#8a7a4a" stroke-width="1.8"/><path d="M720 206Q716 192 726 178" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const cabin: Room = {
  id: "cabin",
  title: "폭풍의 선장실",
  intro: "삐걱삐걱… 방 전체가 파도에 흔들린다. H의 낡은 배, 선장실에 갇혔다. ◀ ▶ 로 둘러보자.",
  story: toCabin,
  startScene: "south",
  sceneLabels: { north: "배 앞쪽", east: "배 오른쪽", south: "배 뒤쪽", west: "배 왼쪽" },
  view3d: () => import("./cabin3d").then((m) => m.createCabin3D()),
  winMessage: "손잡이를 돌리자 쇠문이 열리고, 사다리 위로 배 타는 곳의 등불이 보인다. 선장실을 빠져나왔다!",

  items: {
    hook: { name: "쇠 갈고리", icon: "🪝", description: "작은 쇠 갈고리. 이것만으로는 손이 닿지 않는 곳에 쓸 수 없다." },
    rope: { name: "밧줄", icon: "🪢", description: "튼튼한 밧줄 한 토막." },
    grapple: { name: "갈고리 밧줄", icon: "⚓", description: "밧줄 끝에 갈고리를 묶었다. 높은 곳에 던져 걸 수 있다." },
    chartPiece: { name: "지도 조각", icon: "🗺️", description: "찢겨 나간 지도 귀퉁이. 붉은 뱃길이 이어지고 작은 섬이 그려져 있다." },
    needle: { name: "나침반 바늘", icon: "🧭", description: "자석으로 된 나침반 바늘. 빨간 끝이 북쪽을 가리킨다." },
    handle: { name: "쇠문 손잡이", icon: "🔩", description: "금색 십자 손잡이. 문의 빈 구멍에 꼭 맞을 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 남쪽 ── */
    ropeCoil(ctx) {
      if (ctx.flag("ropeTaken")) return ctx.say("둘둘 말린 굵은 밧줄 더미. 더 쓸 만한 토막은 없다.");
      ctx.set("ropeTaken");
      ctx.give("rope");
      ctx.play("pickup");
      ctx.say("🪢 밧줄 더미에서 삐져나온 한 토막을 풀어 챙겼다.");
    },
    knotBoard(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>매듭판</h3>${svg(knotBoardSvg(10, 10, 600, 300, true), "0 0 620 320")}
        <p class="small-note">선원이라면 누구나 아는 여섯 가지 매듭.</p>
        <ul style="text-align:left;margin:6px 0 0 1em">${KNOTS.map((k) => `<li><b>${k.name}</b> — ${k.desc}</li>`).join("")}</ul>`);
      ctx.say("녹색 판에 여섯 가지 매듭이 묶여 있다.");
    },
    knotBox(ctx) {
      if (ctx.flag("knotsOpen")) {
        if (ctx.flag("needleTaken")) return ctx.say("시험 상자 안은 비어 있다.");
        ctx.set("needleTaken");
        ctx.give("needle");
        ctx.play("pickup");
        return ctx.say("🧭 시험 상자 안에서 나침반 바늘을 찾았다!");
      }
      openLock(ctx, {
        id: "cabinKnots",
        kind: "switches",
        title: "매듭 시험 상자",
        desc: "「선장이 일기에 적어 둔 세 매듭에만 스위치를 올려라.」",
        labels: KNOTS.map((k) => k.name),
        answer: KNOT_ANSWER,
        tone: "steel",
        onOpen: () => ctx.set("knotsOpen"),
        success: "딸깍! 시험 상자 뚜껑이 튀어 올랐다. 안에 무언가 보인다.",
        fail: "삐— 시험 상자가 고개를 젓듯 덜컥거린다.",
      });
    },
    portrait(ctx) {
      ctx.say("선장 모자를 쓴 젊은 하루의 그림. 수염이 아직 까맣다. 먼바다만 바라보고 있다.");
    },
    hatch(ctx) {
      if (ctx.flag("hatchOpen")) return ctx.win();
      if (!ctx.flag("hatchUnlocked")) {
        return openLock(ctx, {
          id: "cabinHatch",
          kind: "dial",
          title: "쇠문 숫자 자물쇠",
          desc: "위도 ○○°○○′ · 경도 ○○°○○′<br/>「내가 돌아갈 곳을 맞춰라.」",
          answer: coordCode(),
          tone: "brass",
          onOpen: () => ctx.set("hatchUnlocked"),
          success: "철컥! 숫자 자물쇠가 풀렸다. 그런데 문에 손잡이가 없다.",
          fail: "바퀴가 덜그럭거릴 뿐 열리지 않는다.",
        });
      }
      if (ctx.selected() === "handle") {
        ctx.consume("handle");
        ctx.set("hatchOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("handle")) return ctx.say("가방에서 쇠문 손잡이를 고른 뒤 문을 눌러보자.");
      ctx.say("자물쇠는 풀렸지만 손잡이가 빠진 구멍만 있다. 돌릴 것이 필요하다.");
    },

    /* ── 서쪽 ── */
    hammock(ctx) {
      if (ctx.flag("hookTaken")) return ctx.say("파도에 맞춰 그물 침대가 천천히 흔들린다. 누우면 바로 잠들 것 같다.");
      ctx.set("hookTaken");
      ctx.give("hook");
      ctx.play("pickup");
      ctx.say("🪝 그물 침대 사이에 쇠 갈고리가 끼어 있었다.");
    },
    beam(ctx) {
      if (ctx.flag("pieceTaken")) return ctx.say("천장 나무 기둥. 아까 걸려 있던 종이는 이제 없다.");
      if (ctx.selected() === "grapple") {
        ctx.consume("grapple");
        ctx.set("pieceTaken");
        ctx.give("chartPiece");
        ctx.play("pickup");
        return ctx.say("🗺️ 갈고리 밧줄을 던져 천장 나무 기둥에 걸린 종이를 끌어내렸다. 찢긴 지도 조각이다!");
      }
      ctx.play("locked");
      if (ctx.has("grapple")) return ctx.say("가방에서 갈고리 밧줄을 고른 뒤 천장 나무 기둥을 눌러보자.");
      if (ctx.has("hook") || ctx.has("rope")) return ctx.say("너무 높다. 무언가에 무언가를 묶어 던지면 닿을지도…");
      ctx.say("천장 나무 기둥 위에 누런 종이가 걸려 있다. 손이 닿지 않는다.");
    },
    chest(ctx) {
      if (ctx.flag("chestOpen")) {
        const fresh = !ctx.flag("handleTaken");
        if (fresh) {
          ctx.set("handleTaken");
          ctx.give("handle");
          ctx.play("pickup");
        } else ctx.play("paper");
        ctx.openModal(`<h3>보물 상자 속 쪽지</h3>
          <div class="letter"><p>금화 몇 개는 미끼일 뿐.<br/>내가 정말 찾고 싶은 것은 <b>뱃길이 끝나는 섬</b>에 있다.</p>
          <p>쇠문 자물쇠는 그 섬의 위도(가로줄 숫자)와 경도(세로줄 숫자)를 기억한다.</p><p style="text-align:right">— 선장 H</p></div>`);
        ctx.update();
        return ctx.say(fresh ? "🔩 금화 사이에 쇠문 손잡이가 있었다. 쪽지도 함께." : "상자 속 쪽지를 다시 읽었다.");
      }
      openLock(ctx, {
        id: "cabinChest",
        kind: "dial",
        title: "보물 상자",
        desc: "네 칸짜리 글자 다이얼. 바퀴마다 열세 글자가 새겨져 있다.",
        answer: LIGHTHOUSE_WORD,
        alphabet: CHEST_ALPHABET,
        tone: "red",
        onOpen: () => ctx.set("chestOpen"),
        success: "철컥! 묵직한 뚜껑이 열리며 금화가 반짝인다. 금화 사이에 무언가 보인다.",
        fail: "자물쇠가 꿈쩍도 하지 않는다.",
      });
    },
    oilLamp(ctx) {
      ctx.say("벽에 매달린 기름 램프. 배가 기울 때마다 불꽃도 함께 기운다.");
    },

    /* ── 북쪽 ── */
    porthole(ctx) {
      ctx.play("water");
      ctx.say("둥근 창 밖으로 거센 파도가 부딪힌다. 멀리 등대 하나가 깜빡인다. 맨눈으로는 너무 멀다.");
    },
    telescope(ctx) {
      ctx.openModal(`<h3>망원경</h3>${lighthouseSvg()}
        <p>멀리 등대 옆 깃대에 네 장의 깃발이 펄럭인다.</p>`);
      ctx.say("망원경으로 둥근 창 밖을 보았다. 등대 옆 깃대에 깃발이 걸려 있다.");
    },
    wheel(ctx) {
      ctx.play("gear");
      ctx.say("커다란 배 운전대. 힘껏 돌려 봐도 줄이 끊어졌는지 헛돌기만 한다.");
    },
    shipBell(ctx) {
      ctx.play("bell");
      ctx.say("땡— 땡— 배의 종이 울린다. 아무도 대답하지 않는다.");
    },
    compass(ctx) {
      if (!ctx.flag("needleIn")) {
        if (ctx.selected() === "needle") {
          ctx.consume("needle");
          ctx.set("needleIn");
          ctx.play("press");
        } else {
          ctx.play("locked");
          ctx.openModal(`<h3>나침반</h3>${compassSvg(false)}<p>바늘이 빠져 있어 방향판이 제멋대로 빙글빙글 돈다.</p>`);
          if (ctx.has("needle")) return ctx.say("가방에서 나침반 바늘을 고른 뒤 나침반을 눌러보자.");
          return ctx.say("운전대 옆의 나침반. 바늘이 없다.");
        }
      }
      ctx.openModal(`<h3>나침반</h3>${compassSvg(true)}
        <p>바늘이 북쪽을 가리키며 방향판이 멈췄다. 유리 위 빨간 선은 언제나 <b>배 앞쪽</b>을 가리킨다.</p>`);
      ctx.update();
      ctx.say("나침반이 살아났다. 배 앞쪽이 어느 방향을 향하는지 보인다.");
    },

    /* ── 동쪽 ── */
    chart(ctx) {
      if (!ctx.flag("chartFixed") && ctx.selected() === "chartPiece") {
        ctx.consume("chartPiece");
        ctx.set("chartFixed");
        ctx.play("paper");
        ctx.update();
        ctx.say("🗺️ 찢긴 귀퉁이를 맞춰 붙이자 뱃길이 섬까지 이어졌다!");
      } else ctx.play("paper");
      const full = !!ctx.flag("chartFixed");
      ctx.openModal(`<h3>지도</h3>${svg(chartSvg(full, 10, 10, 520, 340), "0 0 540 360")}
        <p class="small-note">${full ? "항구에서 섬까지 붉은 뱃길이 한 칸씩 이어진다." : "오른쪽 귀퉁이가 찢겨 나가 뱃길이 끊겼다."}</p>`);
      if (!full) ctx.say(ctx.has("chartPiece") ? "가방에서 지도 조각을 고른 뒤 지도를 눌러보자." : "항구에서 시작된 붉은 뱃길이 찢긴 곳에서 끊겨 있다.");
    },
    logbook(ctx) {
      const eg = BOW === "서" ? "동" : "서"; // 보기가 답을 말해 버리지 않게
      ctx.play("paper");
      ctx.openModal(`<h3>선장 일기</h3>
        <div class="letter" style="max-height:60vh;overflow:auto">
          <p><b>3월 2일, 폭풍.</b> 나침반 바늘을 빼서 매듭 시험 상자에 넣어 두었다. 시험 상자는 풀리지 않는 매듭 셋만 알아본다 —
            <i>${KNOT_ANSWER.map((k) => KNOT_CLUES[k][0]).join(", ")}.</i></p>
          <p><b>3월 5일.</b> 지도는 언제나 북쪽이 위다. 그러나 서랍 자물쇠의 화살표는 <i>배</i>를 기준으로 한다.
            ↑ 는 배 앞쪽. 배가 어느 방향을 보고 있는지는 나침반이 안다.<br/>
            <small>(예: 배가 ${eg}쪽을 보고 있다면 지도의 ${eg}쪽이 ↑, ${turned(eg, 1)}쪽이 →, ${turned(eg, 2)}쪽이 ↓, ${turned(eg, 3)}쪽이 ← 가 된다.)</small></p>
          <p><b>3월 9일.</b> 바람에 지도 귀퉁이가 날아가 그물 침대 위 천장 나무 기둥에 걸렸다. 내 팔로는 닿지 않는다.</p>
          <p><b>3월 12일.</b> 먼 섬의 등대지기가 깃발로 인사를 한다. 너무 멀어서 얼굴은 보이지 않는다. 깃발은 <i>위에서 아래로</i> 읽는다. 깃발 글자표는 지도 탁자 서랍에.</p>
          <p><b>3월 15일.</b> 보물 상자의 비밀 단어는 등대가 알고 있다.</p>
        </div>`);
      ctx.say("가죽 표지의 선장 일기. 날짜마다 짧은 기록이 있다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        ctx.play("paper");
        ctx.openModal(`<h3>깃발 글자표</h3>${codebookSvg()}<p class="small-note">깃발 하나가 글자 하나.</p>`);
        return ctx.say("서랍 속 깃발 글자표. 깃발마다 글자가 하나씩 적혀 있다.");
      }
      openLock(ctx, {
        id: "cabinDrawer",
        kind: "direction",
        title: "지도 탁자 서랍",
        desc: "손잡이 둘레에 새김: ↑ 배 앞쪽 · ↓ 배 뒤쪽 · ← 배 왼쪽 · → 배 오른쪽<br/>「뱃길을 처음부터 끝까지, 지도 한 칸마다 화살표 하나.」",
        answer: routeCode(),
        tone: "brass",
        onOpen: () => ctx.set("drawerOpen"),
        success: "철컥! 서랍이 스르륵 미끄러져 나왔다.",
        fail: "덜컥… 서랍이 열리지 않는다. 방향이 어긋난 걸까?",
      });
    },
    lantern(ctx) {
      ctx.say("천장에 매달린 랜턴이 배의 흔들림을 따라 천천히 그네를 탄다.");
    },
    bottleShip(ctx) {
      ctx.say("병 속에 든 작은 돛단배. 어떻게 넣었는지는 선장만 안다.");
    },
    barrel(ctx) {
      ctx.play("water");
      ctx.say("나무통이다. 두드려 보니 출렁… 반쯤 차 있다.");
    },
  },

  combine: {
    "hook+rope"(ctx) {
      ctx.consume("hook");
      ctx.consume("rope");
      ctx.give("grapple");
      ctx.say("⚓ 밧줄 끝에 갈고리를 단단히 묶었다. 갈고리 밧줄 완성!");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    const a = VERSIONS[n];
    KNOT_ANSWER = a.knots;
    BOW = a.bow;
    PORT = a.port;
    ROUTE = a.route;
    ROUTE_POINTS = routePoints();
    ISLAND = ROUTE_POINTS[ROUTE_POINTS.length - 1];
    PIECE = a.piece;
    PIECE_ISLE = a.isle;
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    /** 나침반(배가 향한 쪽)은 지도 탁자 서랍을 여는 데만 쓴다 */
    const needCompass = !f.drawerOpen && !f.chestOpen;
    if (needCompass && !f.knotsOpen)
      return [
        "배 뒤쪽 매듭 시험 상자는 매듭 이름 스위치야. 선장이 어떤 매듭을 믿는지 어딘가 적어 뒀을 거야.",
        `배 오른쪽 탁자의 선장 일기 3월 2일 기록을 읽고, 배 뒤쪽 매듭판의 쓰임새 설명과 맞춰봐. ${KNOT_ANSWER.map((k) => KNOT_CLUES[k][1]).join(" · ")}에 해당하는 매듭만 올리면 돼.`,
        `시험 상자에서 ${KNOT_ANSWER.join(" · ")} 스위치만 올려.`,
      ];
    if (needCompass && !f.needleTaken)
      return ["시험 상자가 열렸어. 안을 들여다봐.", "배 뒤쪽 시험 상자 안에 빨간 바늘이 있어.", "배 뒤쪽 열린 시험 상자를 눌러 나침반 바늘을 챙겨."];
    if (needCompass && !f.needleIn)
      return [
        "바늘이 빠져서 빙글빙글 도는 물건이 하나 있었지?",
        "배 앞쪽, 운전대 옆의 나침반에 바늘이 없어. 거기 끼워봐.",
        `나침반 바늘을 고르고 배 앞쪽 나침반을 눌러. 빨간 선(배 앞쪽)이 '${BOW}'${josa(BOW, "을/를").slice(1)} 가리키는 걸 기억해둬.`,
      ];
    /** 이어 붙인 지도는 서랍(뱃길)과 쇠문(섬의 자리)에 쓴다 */
    const needChart = needCompass || !f.hatchUnlocked;
    if (needChart && !f.pieceTaken && !has("grapple")) {
      if (!f.hookTaken || !f.ropeTaken)
        return [
          "배 왼쪽 천장 나무 기둥에 종이가 걸려 있는데 손이 안 닿지. 닿게 해줄 도구를 모아봐.",
          "배 왼쪽 그물 침대와 배 뒤쪽 밧줄 더미를 뒤져봐. 둘을 합치면 높은 곳에 던질 수 있어.",
          "배 왼쪽 그물 침대를 눌러 쇠 갈고리를, 배 뒤쪽 밧줄 더미를 눌러 밧줄을 챙겨.",
        ];
      return [
        "갈고리와 밧줄, 따로는 쓸모없지만 합치면 달라져.",
        "가방에서 하나를 든 채로 다른 하나를 눌러 묶어봐.",
        "쇠 갈고리를 고르고 가방의 밧줄을 눌러 갈고리 밧줄을 만들어.",
      ];
    }
    if (needChart && !f.pieceTaken)
      return [
        "갈고리 밧줄로 높은 곳에 걸린 걸 끌어내릴 수 있겠지.",
        "배 왼쪽 천장 나무 기둥에 걸린 종이를 노려봐.",
        "갈고리 밧줄을 고르고 배 왼쪽 천장 나무 기둥을 눌러 지도 조각을 얻어.",
      ];
    if (needChart && !f.chartFixed)
      return [
        "찢긴 종이 조각… 어디선가 귀퉁이가 떨어져 나간 게 있었지?",
        "배 오른쪽 탁자 위 지도의 오른쪽 귀퉁이가 찢겨 있어. 조각을 맞춰 붙이면 뱃길이 이어져.",
        "지도 조각을 고르고 배 오른쪽 탁자의 지도를 눌러.",
      ];
    if (needCompass)
      return [
        "지도 탁자 서랍은 화살표로 '뱃길'을 묻고 있어. 그런데 화살표는 지도가 아니라 배 기준이야.",
        `지도는 북쪽이 위지만 서랍의 ↑ 는 배 앞쪽이야. 나침반에서 배 앞쪽은 '${BOW}'${BOW === "서" ? "" : "이"}니까, ${BOW}=↑, ${turned(BOW, 1)}=→, ${turned(BOW, 3)}=←, ${turned(BOW, 2)}=↓ 로 바꿔 항구부터 섬까지 한 칸씩 입력해.`,
        `뱃길은 ${ROUTE.join(" · ")}. 서랍에 ${[...routeCode()].map((a) => "↑→↓←"[CLOCKWISE_ARROWS.indexOf(a)]).join(" ")} 를 눌러.`,
      ];
    if (!f.chestOpen)
      return [
        "선장 일기에 '보물 상자의 비밀 단어는 등대가 알고 있다'고 했지. 멀리 있는 등대를 볼 방법이 있어.",
        "배 앞쪽 망원경으로 등대 깃대의 깃발 네 장을 위에서 아래로 보고, 배 오른쪽 서랍 속 깃발 글자표에서 글자를 찾아 배 왼쪽 보물 상자에 맞춰.",
        "보물 상자 단어는 바 · 다 · 별 · 섬 이야.",
      ];
    if (!f.handleTaken)
      return ["보물 상자가 열렸어. 금화 사이를 살펴봐.", "배 왼쪽 보물 상자 안에 손잡이와 쪽지가 있어.", "배 왼쪽 열린 보물 상자를 눌러 쇠문 손잡이를 챙기고 쪽지를 읽어."];
    if (!f.hatchUnlocked)
      return [
        "상자 속 쪽지가 '뱃길이 끝나는 섬'의 자리를 말하고 있어. 쇠문 자물쇠엔 숫자 여덟 칸이 있지.",
        "완성된 배 오른쪽 지도에서 섬이 놓인 가로줄의 위도와 세로줄의 경도를 읽어, 숫자만 차례로 배 뒤쪽 쇠문에 넣어봐.",
        `섬은 위도 ${LAT[ISLAND.r]}, 경도 ${LON[ISLAND.c]}. 쇠문 자물쇠에 ${coordCode()} 를 맞춰.`,
      ];
    return [
      "자물쇠는 풀렸는데 쇠문을 돌릴 게 없지. 상자에서 뭘 챙겼더라?",
      "쇠문 손잡이를 문의 빈 구멍에 끼우면 돼.",
      "가방에서 쇠문 손잡이를 고르고 배 뒤쪽 쇠문을 눌러!",
    ];
  },
  meta: {
    difficulty: 4,
    fear: 2,
    minutes: 20,
    lockRatio: 55,
    tagline: "폭풍 속 흔들리는 선장실, 뱃길을 따라가라",
  },
};
