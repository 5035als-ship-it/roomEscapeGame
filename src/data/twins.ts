import type { Ctx, GameState, Room } from "../engine/types";
import { LETTERS, LOCK_COLORS, openLock } from "../engine/locks";
import { toTwins } from "./story";
import { finish, floorBoards, objects, sceneDefs, shade, type Look } from "../engine/scenery";

/**
 * 친구와 함께하기 전용 「쌍둥이 방 — 낮과 밤」.
 * 낮의 방(sun_*)과 밤의 방(moon_*) 두 칸. 가운데 벽(낮의 동쪽 = 밤의 서쪽)에
 * 기어서 건너는 작은 통로와, 두 레버를 함께 당기면 열리는 큰 문이 있다.
 * 단서는 늘 "반대편 방"에 있으니, 채팅으로 서로 알려주며 푸는 방이다.
 */

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** ① 낮·북 책상 서랍 (방향) ← 밤·북 별 커튼의 별자리 길 */
export const DIR_CODE = "URURDD";
/** ② 낮·서 새장 (색) ← 밤·동 촛불 불꽃 색, 왼쪽부터 */
export const CANDLE_COLORS = ["B", "P", "R", "G"];
/** ③ 밤·동 부엉이 시계 (번호판) ← 낮·남 「거울 속 부엉이」 그림의 시계 (거울에 비친 7:45) */
export const OWL_TIME = { h: 7, m: 45 };
export const OWL_CODE = "0745";
/** ④ 밤·동 화장대 서랍 (한글) ← 낮·북 해바라기 꼬리표 (번호 순) */
export const HANGUL_WHEEL = ["해", "달", "그", "림", "자", "별", "빛", "밤"];
export const SUNFLOWER_TAGS = [
  { n: 2, ch: "림" },
  { n: 3, ch: "자" },
  { n: 1, ch: "그" },
];
export const HANGUL_CODE = [...SUNFLOWER_TAGS].sort((a, b) => a.n - b.n).map((t) => t.ch); // 그림자
/** ⑤ 두 레버를 이 시간 안에 함께 당기면 큰 문이 열린다 (ms) */
export const PULL_MS = 4000;
/** ⑥ 낮·남 해시계 (금고 다이얼 0~11) ← 밤·남 달 시계: 오른쪽이 밝은 달은 오른쪽, 왼쪽이 밝은 달은 왼쪽 */
export const MOON_PHASES: { lit: "R" | "L"; kind: "crescent" | "gibbous"; n: number }[] = [
  { lit: "R", kind: "crescent", n: 7 },
  { lit: "L", kind: "gibbous", n: 2 },
  { lit: "R", kind: "gibbous", n: 10 },
];
export const ROTARY_CODE = MOON_PHASES.map((p) => [p.lit, p.n] as ["R" | "L", number]);
/** ⑦ 낮·서 서랍장 (버튼) ← 밤·동 촛불이 벽에 만든 그림자 */
export const ANIMALS = ["부엉이", "카나리아", "박쥐", "토끼", "고양이", "여우", "나비", "다람쥐"];
export const SHADOW_ANIMALS = ["박쥐", "토끼", "여우"];
/** ⑧ 밤·남 별 상자 (기호) ← 낮·서 프리즘이 바닥에 비춘 무지개 기호, 왼쪽부터 */
export const SYMBOLS = ["☀", "☾", "★", "☁", "♥", "♣"];
export const RAINBOW_CODE = ["★", "☾", "☁", "☀"];
/** ⑨ 낮·북 해 램프 (알파벳) ← 밤·동 화장대 거울에 비춘 쪽지 */
export const SUN_WORD = "DAWN";
/** ⑩ 낮·남 책장 스위치 ← 밤·북 야광 모빌에서 빛나는 행성 */
export const PLANETS = ["수성", "금성", "화성", "목성", "토성", "해왕성"];
export const GLOWING = ["금성", "화성", "토성"];
/** ⑪ 밤·북 달 램프 (숫자) ← 낮·남 책장 뒤 로마 숫자 */
export const ROMAN_PLAQUE = ["Ⅲ", "Ⅶ", "Ⅰ", "Ⅸ"];
export const MOON_CODE = "3719";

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
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const SUN: Look = { light: "#fff8d8", lightPower: 0.4, edge: "#5a3a10", edgePower: 0.3, tagBg: "#5a3a10", tagFg: "#fff4d6" };

/** 낮의 방: 노란 꽃무늬 벽지, 흰 징두리, 밝은 마루 */
function sunWall(label: string, inner: string) {
  const dots = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 14 }, (_, c) => `<circle cx="${30 + c * 58 + (r % 2) * 29}" cy="${20 + r * 34}" r="5" fill="#e0a93a" opacity="0.45"/>`).join("")
  ).join("");
  return svg(`${sceneDefs("ts", SUN)}
    <rect width="800" height="320" fill="#f3d77a"/>${dots}
    <rect y="320" width="800" height="80" fill="#fbf3dc"/>
    <rect y="316" width="800" height="6" fill="#d9b55a"/>
    <rect y="400" width="800" height="100" fill="#d8a96a"/>${floorBoards(402, "#a0703a", 0.55)}
    <rect y="394" width="800" height="8" fill="#a8783e"/>
    ${shade("ts")}${objects("ts", inner)}${finish("ts", label, SUN)}`);
}

const MOON: Look = { light: "#c8d4ff", lightPower: 0.25, edge: "#04061a", edgePower: 0.55, tagBg: "#0a0e2a", tagFg: "#e6ecff" };

/** 밤의 방: 남색 벽에 작은 별, 어두운 마루 */
function moonWall(label: string, inner: string) {
  const stars = Array.from({ length: 40 }, (_, i) => {
    const x = (i * 197) % 790 + 5;
    const y = (i * 89) % 300 + 10;
    return `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.4 : 2.4}" fill="#dfe6ff" opacity="${0.25 + (i % 4) * 0.12}"/>`;
  }).join("");
  return svg(`${sceneDefs("tm", MOON)}
    <rect width="800" height="320" fill="#1d2550"/>${stars}
    <rect y="320" width="800" height="80" fill="#151b3a"/>
    <rect y="316" width="800" height="6" fill="#8a93c8"/>
    <rect y="400" width="800" height="100" fill="#2e3350"/>${floorBoards(402, "#121628", 0.7)}
    <rect y="394" width="800" height="8" fill="#0e1122"/>
    ${shade("tm")}${objects("tm", inner)}${finish("tm", label, MOON)}`);
}

/** 달 모양. lit: 밝은 쪽, kind: 초승(crescent)·볼록(gibbous) */
export function moonPhaseSvg(cx: number, cy: number, r: number, lit: "R" | "L", kind: "crescent" | "gibbous") {
  const light = "#f4ecc4";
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
    return `<text x="${(cx + r * 0.76 * Math.cos(a)).toFixed(1)}" y="${(cy + r * 0.76 * Math.sin(a) + r * 0.09).toFixed(1)}" font-size="${r * 0.24}" text-anchor="middle" fill="#3a2a14" font-family="serif">${i + 1}</text>`;
  }).join("");
  const ma = (m / 60) * Math.PI * 2 - Math.PI / 2;
  const ha = ((h % 12) / 12 + m / 720) * Math.PI * 2 - Math.PI / 2;
  const g = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fbf3dc" stroke="#6b4a14" stroke-width="${r * 0.08}"/>${nums}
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

/** 그림자 동물 실루엣 (박쥐·토끼·여우): [x, y, 모양]. 2D와 3D가 함께 쓴다 */
export const SHADOW_PATHS: [number, number, string][] = [
  [0, 0, "M0 0 Q 15 -18 30 -6 Q 36 -14 40 -4 Q 44 -14 50 -6 Q 65 -18 80 0 Q 65 -4 58 6 Q 50 2 40 10 Q 30 2 22 6 Q 15 -4 0 0 Z"],
  [110, -10, "M2 40 C -6 26 6 12 22 15 C 26 8 30 7 31 8 C 26 -6 26 -20 31 -23 C 36 -20 37 -8 37 4 C 38 -8 44 -19 49 -19 C 53 -12 48 0 43 8 C 52 11 57 18 56 24 C 54 29 47 30 43 29 C 44 34 44 39 47 41 C 50 43 49 45 45 45 L 8 45 C 5 45 3 43 2 40 Z M-6 34 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 Z"],
  [196, -16, "M34 51 C 33 40 34 32 38 25 C 34 21 32 16 33 11 L 30 -9 C 34 -8 39 -4 42 0 C 45 -1 48 -1 51 0 C 54 -5 58 -8 62 -9 L 61 9 C 68 13 77 17 84 20 C 86 22 84 25 81 25 C 74 26 67 27 62 28 C 64 36 64 44 63 51 Z M40 51 C 22 53 2 50 -8 36 C -15 25 -14 11 -3 2 C -4 12 1 19 9 23 C 22 28 34 34 40 42 Z"],
];
function shadowShapes(x: number, y: number, k = 1, fill = "#05070f") {
  return `<g fill="${fill}" fill-rule="nonzero" opacity="0.75">${SHADOW_PATHS.map(([dx, dy, d]) => `<path transform="translate(${x + dx * k} ${y + dy * k}) scale(${k})" d="${d}"/>`).join("")}</g>`;
}

/* ───────────────────────── 낮의 방 장면 ───────────────────────── */

function sunNorth(s: GameState) {
  const f = s.flags;
  const deskOpen = !!f.deskOpen;
  const door = f.exitOpen
    ? `<rect x="390" y="140" width="140" height="256" fill="#fff6d0"/><rect x="390" y="140" width="140" height="256" fill="#ffd76a" opacity="0.5"/>`
    : `<rect x="390" y="140" width="140" height="256" fill="#c9a26a" stroke="#6b4a14" stroke-width="4"/>
       <line x1="460" y1="140" x2="460" y2="396" stroke="#6b4a14" stroke-width="3"/>
       <rect x="404" y="220" width="44" height="150" fill="none" stroke="#8a6a34" stroke-width="2"/><rect x="472" y="220" width="44" height="150" fill="none" stroke="#8a6a34" stroke-width="2"/>`;
  return sunWall("낮 · 북쪽 · 쌍둥이 문", `
    <g data-hotspot="desk">
      <rect x="60" y="292" width="220" height="16" fill="#a8743a" stroke="#5a3a14" stroke-width="2"/>
      <rect x="72" y="308" width="16" height="90" fill="#7a5226"/><rect x="252" y="308" width="16" height="90" fill="#7a5226"/>
      ${deskOpen
        ? `<rect x="112" y="310" width="116" height="40" fill="#5a3a14"/><rect x="104" y="342" width="132" height="22" fill="#a8743a" stroke="#5a3a14" stroke-width="2"/>`
        : `<rect x="120" y="310" width="100" height="32" fill="#b98447" stroke="#5a3a14" stroke-width="2"/>
           <circle cx="170" cy="326" r="10" fill="#e8d6a8" stroke="#5a3a14" stroke-width="2"/><path d="M170 318 L 174 326 L 170 334 L 166 326 Z" fill="#c0533a"/>`}
      <rect x="90" y="250" width="40" height="42" fill="#efe3c6" stroke="#8a6a34"/>
      <rect x="200" y="262" width="56" height="30" rx="4" fill="#3b6fd1" opacity="0.6"/>
    </g>
    <g data-hotspot="sunLamp">
      <rect x="334" y="250" width="24" height="26" rx="3" fill="#6b4a14"/>
      <rect x="338" y="256" width="16" height="12" fill="#f3e3b0"/>
      <circle cx="346" cy="210" r="${f.sunFinal ? 40 : 0}" fill="#ffd76a" opacity="0.4"/>
      ${Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return `<line x1="${346 + Math.cos(a) * 20}" y1="${210 + Math.sin(a) * 20}" x2="${346 + Math.cos(a) * 30}" y2="${210 + Math.sin(a) * 30}" stroke="${f.sunFinal ? "#ffb020" : "#b89a5a"}" stroke-width="4"/>`;
      }).join("")}
      <circle cx="346" cy="210" r="17" fill="${f.sunFinal ? "#ffe680" : "#c9b27a"}" stroke="#6b4a14" stroke-width="3"/>
      <rect x="343" y="227" width="6" height="24" fill="#6b4a14"/>
    </g>
    <g data-hotspot="exitDoor">
      <rect x="378" y="128" width="164" height="270" fill="#8a5a24"/>
      ${door}
      <circle cx="428" cy="110" r="16" fill="${f.sunFinal ? "#ffd23a" : "#6a5a3a"}" stroke="#6b4a14" stroke-width="3"/>
      <text x="428" y="117" font-size="18" text-anchor="middle" fill="#3a2a14">☀</text>
      <circle cx="492" cy="110" r="16" fill="${f.moonFinal ? "#cfe0ff" : "#3a3f5a"}" stroke="#6b4a14" stroke-width="3"/>
      <text x="492" y="117" font-size="18" text-anchor="middle" fill="#1d2550">☾</text>
    </g>
    <g data-hotspot="sunflowers">
      <path d="M610 400 L 600 330 L 720 330 L 710 400 Z" fill="#c0533a" stroke="#6a2a14" stroke-width="3"/>
      ${SUNFLOWER_TAGS.map((t, i) => {
        const cx = 620 + i * 40;
        const cy = 150 + (i % 2) * 40;
        const petals = Array.from({ length: 12 }, (_, k) => {
          const a = (k / 12) * Math.PI * 2;
          return `<ellipse cx="${cx + Math.cos(a) * 20}" cy="${cy + Math.sin(a) * 20}" rx="10" ry="5" transform="rotate(${(a * 180) / Math.PI} ${cx + Math.cos(a) * 20} ${cy + Math.sin(a) * 20})" fill="#f6c21a"/>`;
        }).join("");
        return `<line x1="${cx}" y1="${cy}" x2="${640 + i * 20}" y2="330" stroke="#3f7a2a" stroke-width="5"/>
          <ellipse cx="${cx + 10}" cy="${cy + 70}" rx="14" ry="6" fill="#4f9a3a"/>
          ${petals}<circle cx="${cx}" cy="${cy}" r="13" fill="#6a3a14"/>
          <rect x="${cx - 12}" y="${cy + 30}" width="24" height="22" fill="#fbf3dc" stroke="#6a4a14"/>
          <text x="${cx}" y="${cy + 46}" font-size="13" text-anchor="middle" fill="#3a2a14">${t.n}</text>`;
      }).join("")}
    </g>
  `);
}

function lever(s: GameState, side: Side, x: number) {
  const ready = !!s.flags[readyFlag(side)];
  const down = leverDown(s, side);
  const sym = side === "sun" ? "☀" : "☾";
  const plate = side === "sun" ? "#c99a48" : "#9aa4c8";
  return `<g data-hotspot="lever" data-side="${side}">
    <rect x="${x - 34}" y="160" width="68" height="200" rx="8" fill="#5a4a3a" stroke="#2a1f14" stroke-width="3"/>
    <rect x="${x - 6}" y="180" width="12" height="150" rx="5" fill="#1a1410"/>
    <circle cx="${x}" cy="335" r="18" fill="${ready ? plate : "#2a1f14"}" stroke="#2a1f14" stroke-width="3"/>
    ${ready ? `<text x="${x}" y="342" font-size="18" text-anchor="middle" fill="#2a1f14">${sym}</text>` : `<text x="${x}" y="341" font-size="14" text-anchor="middle" fill="${plate}" opacity="0.7">${sym}</text>`}
    <line x1="${x}" y1="${down ? 300 : 200}" x2="${x + 40}" y2="${down ? 310 : 186}" stroke="#888" stroke-width="10" stroke-linecap="round"/>
    <circle cx="${x + 42}" cy="${down ? 311 : 185}" r="12" fill="#c0533a" stroke="#4a1a10" stroke-width="2"/>
    ${s.flags[wedgeFlag(side)] ? `<polygon points="${x - 8},${290} ${x + 8},${290} ${x},${316}" fill="#a8743a" stroke="#5a3a14" stroke-width="2"/>` : ""}
  </g>`;
}

/** 가운데 벽의 큰 문 (양쪽에서 같은 모양) */
function midDoor(s: GameState, side: Side) {
  const open = !!s.flags.midDoorOpen;
  const beyond = side === "sun" ? "#1d2550" : "#f3d77a";
  const leaf = side === "sun" ? "#e8c46a" : "#3a4478";
  const edge = side === "sun" ? "#8a6a24" : "#1a1f3a";
  return `<g data-hotspot="midDoor" data-side="${side}">
    <rect x="318" y="128" width="164" height="270" fill="${edge}"/>
    <rect x="328" y="138" width="144" height="258" fill="${open ? beyond : leaf}"/>
    ${open
      ? `<polygon points="328,138 300,150 300,384 328,396" fill="${leaf}" stroke="${edge}" stroke-width="2"/>
         <polygon points="472,138 500,150 500,384 472,396" fill="${leaf}" stroke="${edge}" stroke-width="2"/>
         <rect x="328" y="300" width="144" height="96" fill="${side === "sun" ? "#2a2e44" : "#d8a96a"}"/>`
      : `<line x1="400" y1="138" x2="400" y2="396" stroke="${edge}" stroke-width="3"/>
         <circle cx="364" cy="190" r="22" fill="none" stroke="${edge}" stroke-width="3"/><text x="364" y="198" font-size="22" text-anchor="middle" fill="${edge}">☀</text>
         <circle cx="436" cy="190" r="22" fill="none" stroke="${edge}" stroke-width="3"/><text x="436" y="198" font-size="22" text-anchor="middle" fill="${edge}">☾</text>`}
  </g>`;
}

function hatch(side: Side, x: number) {
  const beyond = side === "sun" ? "#1d2550" : "#f3d77a";
  return `<g data-hotspot="hatch" data-side="${side}">
    <rect x="${x - 48}" y="290" width="96" height="96" fill="#5a3a14"/>
    <rect x="${x - 40}" y="298" width="80" height="80" fill="${beyond}"/>
    <rect x="${x - 40}" y="298" width="80" height="12" fill="#000" opacity="0.3"/>
    <text x="${x}" y="346" font-size="22" text-anchor="middle" fill="${side === "sun" ? "#dfe6ff" : "#6a4a10"}" opacity="0.6">${side === "sun" ? "☾" : "☀"}</text>
  </g>`;
}

function sunEast(s: GameState) {
  return sunWall("낮 · 동쪽 · 가운데 벽", `
    <g data-hotspot="sunPhoto">
      <rect x="120" y="140" width="104" height="84" fill="#8a6a34"/>
      <rect x="128" y="148" width="88" height="68" fill="#e8dcc0"/>
      <rect x="168" y="152" width="8" height="60" fill="#8a6a34"/>
      <circle cx="148" cy="172" r="9" fill="#a0785a"/><rect x="140" y="182" width="16" height="26" fill="#f6c21a"/>
      <circle cx="196" cy="172" r="9" fill="#a0785a"/><rect x="188" y="182" width="16" height="26" fill="#3a4478"/>
    </g>
    ${hatch("sun", 172)}
    ${midDoor(s, "sun")}
    ${lever(s, "sun", 610)}
  `);
}

function sunSouth(s: GameState) {
  const f = s.flags;
  const dialOpen = !!f.sundialOpen;
  const roman = ["Ⅻ", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ"];
  const books = Array.from({ length: 14 }, (_, i) => {
    const row = Math.floor(i / 7);
    const x = 572 + (i % 7) * 23;
    const y = row ? 320 : 150;
    const h = 48 + ((i * 7) % 4) * 6;
    return `<rect x="${x}" y="${y + 56 - h}" width="20" height="${h}" fill="${["#c0533a", "#3b6fd1", "#3f9e5a", "#e8893a", "#8a55c9"][i % 5]}" stroke="#2a1f14"/>`;
  }).join("");
  return sunWall("낮 · 남쪽 · 해시계", `
    <g data-hotspot="owlPainting">
      <rect x="80" y="70" width="180" height="190" fill="#8a6a34"/>
      <rect x="92" y="82" width="156" height="166" fill="#2a3060"/>
      <ellipse cx="135" cy="190" rx="26" ry="34" fill="#8a6a4a"/><circle cx="125" cy="170" r="8" fill="#fbf3dc"/><circle cx="145" cy="170" r="8" fill="#fbf3dc"/>
      <circle cx="125" cy="170" r="3" fill="#111"/><circle cx="145" cy="170" r="3" fill="#111"/>
      <polygon points="116,150 122,160 128,152" fill="#8a6a4a"/><polygon points="154,150 148,160 142,152" fill="#8a6a4a"/>
      ${clockSvg(205, 135, 34, OWL_TIME.h, OWL_TIME.m, true)}
      <rect x="92" y="226" width="156" height="22" fill="#000" opacity="0.4"/>
      <text x="170" y="242" font-size="12" text-anchor="middle" fill="#efe3c6">거울 속 부엉이</text>
    </g>
    <g data-hotspot="rockingChair">
      <path d="M100 398 Q 170 410 240 398" stroke="#7a5226" stroke-width="6" fill="none"/>
      <rect x="120" y="330" width="100" height="12" fill="#a8743a"/>
      <rect x="196" y="270" width="12" height="70" fill="#a8743a"/><rect x="130" y="342" width="10" height="56" fill="#7a5226"/><rect x="200" y="342" width="10" height="56" fill="#7a5226"/>
      <rect x="150" y="300" width="54" height="34" rx="6" fill="#f3e3b0" opacity="0.8"/>
    </g>
    <g data-hotspot="sundial">
      <rect x="370" y="300" width="60" height="96" fill="#d8cdb4" stroke="#7a6a4a" stroke-width="3"/>
      <rect x="352" y="388" width="96" height="12" fill="#b8ad94"/>
      ${dialOpen ? `<rect x="330" y="288" width="140" height="16" fill="#3a3020"/>` : ""}
      <g transform="${dialOpen ? "translate(40 -14) rotate(8 400 290)" : ""}">
        <ellipse cx="400" cy="290" rx="78" ry="22" fill="#e8dfc8" stroke="#7a6a4a" stroke-width="3"/>
        ${roman.map((r, i) => {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          return `<text x="${(400 + Math.cos(a) * 62).toFixed(1)}" y="${(294 + Math.sin(a) * 16).toFixed(1)}" font-size="9" text-anchor="middle" fill="#5a4a2a">${r}</text>`;
        }).join("")}
        <polygon points="400,290 400,252 430,290" fill="#b8893a" stroke="#6b4a14" stroke-width="2"/>
        <line x1="400" y1="290" x2="352" y2="300" stroke="#5a4a2a" stroke-width="6" opacity="0.35"/>
      </g>
    </g>
    <g data-hotspot="bookshelf">
      <rect x="560" y="110" width="180" height="290" fill="#7a5226" stroke="#3a2410" stroke-width="3"/>
      <rect x="568" y="120" width="164" height="86" fill="#3a2410"/>${books}
      <rect x="568" y="290" width="164" height="86" fill="#3a2410"/>
      <rect x="560" y="206" width="180" height="8" fill="#7a5226"/><rect x="560" y="282" width="180" height="8" fill="#7a5226"/>
      ${f.shelfOpen
        ? `<rect x="568" y="214" width="164" height="68" fill="#2a1a0a"/>
           <rect x="580" y="222" width="140" height="52" fill="#efe3c6" stroke="#b8893a" stroke-width="2"/>
           <text x="650" y="238" font-size="10" text-anchor="middle" fill="#3a2a14">달의 램프에게</text>
           <text x="650" y="264" font-size="20" text-anchor="middle" fill="#1d2550" font-family="serif">${ROMAN_PLAQUE.join(" ")}</text>`
        : `<rect x="568" y="214" width="164" height="68" fill="#8a6234"/>
           ${PLANETS.map((_, i) => `<rect x="${580 + i * 25}" y="236" width="14" height="24" rx="3" fill="#2a1f14"/><circle cx="${587 + i * 25}" cy="${(s.inputs.lk_twShelf ?? []).includes(String(i)) ? 243 : 253}" r="5" fill="#e8d6a8"/>`).join("")}`}
    </g>
  `);
}

function sunWest(s: GameState) {
  const f = s.flags;
  const cageOpen = !!f.cageOpen;
  const chestOpen = !!f.chestOpen;
  const rainbow = f.prismSet
    ? `<polygon points="380,282 420,282 560,490 240,490" fill="url(#twRainbow)" opacity="0.45"/>
       ${RAINBOW_CODE.map((sym, i) => `<text x="${300 + i * 66}" y="470" font-size="30" text-anchor="middle" fill="#fff8d0" stroke="#6a4a10" stroke-width="1">${sym}</text>`).join("")}`
    : "";
  return sunWall("낮 · 서쪽 · 햇살 창", `
    <defs><linearGradient id="twRainbow" x1="0" x2="1"><stop offset="0" stop-color="#d0443c"/><stop offset="0.25" stop-color="#e9c845"/><stop offset="0.5" stop-color="#3f9e5a"/><stop offset="0.75" stop-color="#3b6fd1"/><stop offset="1" stop-color="#8a55c9"/></linearGradient></defs>
    <polygon points="300,80 500,80 620,400 180,400" fill="#fff6c0" opacity="0.18"/>
    <g data-hotspot="sunWindow">
      <rect x="296" y="76" width="208" height="208" fill="#fbf3dc"/>
      <rect x="306" y="86" width="188" height="188" fill="#9fd6ff"/>
      <circle cx="440" cy="130" r="30" fill="#fff2a0"/><circle cx="440" cy="130" r="44" fill="#fff2a0" opacity="0.4"/>
      <line x1="400" y1="86" x2="400" y2="274" stroke="#fbf3dc" stroke-width="8"/><line x1="306" y1="180" x2="494" y2="180" stroke="#fbf3dc" stroke-width="8"/>
      <rect x="286" y="282" width="228" height="12" fill="#e8dcc0" stroke="#a8743a"/>
      ${f.prismSet ? `<polygon points="388,282 412,282 400,258" fill="#cfefff" stroke="#6a8aa8" stroke-width="2"/><rect x="384" y="280" width="32" height="4" fill="#b8893a"/>` : ""}
    </g>
    ${rainbow}
    <g data-hotspot="birdcage">
      <rect x="92" y="92" width="116" height="306" fill="transparent"/>
      <line x1="150" y1="40" x2="150" y2="110" stroke="#8a6a34" stroke-width="3"/>
      <rect x="146" y="200" width="8" height="196" fill="#8a6a34"/><rect x="116" y="390" width="68" height="8" fill="#8a6a34"/>
      <path d="M100 200 L 100 140 Q 150 90 200 140 L 200 200 Z" fill="none" stroke="#c99a48" stroke-width="3"/>
      ${Array.from({ length: 7 }, (_, i) => `<line x1="${108 + i * 14}" y1="${200}" x2="${108 + i * 14}" y2="${130 - Math.abs(3 - i) * -3}" stroke="#c99a48" stroke-width="2"/>`).join("")}
      <rect x="96" y="196" width="108" height="8" fill="#c99a48"/>
      ${cageOpen
        ? `<rect x="182" y="150" width="36" height="44" fill="none" stroke="#c99a48" stroke-width="3" transform="rotate(-50 182 194)"/>`
        : `<rect x="134" y="168" width="32" height="24" rx="4" fill="#5a4a3a"/>
           ${CANDLE_COLORS.map((_, i) => `<rect x="${136 + i * 7.5}" y="174" width="6" height="12" fill="#ccc"/>`).join("")}`}
      <g transform="translate(${cageOpen ? 60 : 0} 0)"><ellipse cx="150" cy="${cageOpen ? 120 : 160}" rx="14" ry="10" fill="#f6d23a"/><circle cx="162" cy="${cageOpen ? 114 : 154}" r="6" fill="#f6d23a"/><polygon points="168,${cageOpen ? 114 : 154} 176,${cageOpen ? 116 : 156} 168,${cageOpen ? 118 : 158}" fill="#e8893a"/></g>
    </g>
    <g data-hotspot="wateringCan">
      <path d="M520 360 L 560 360 L 556 398 L 524 398 Z" fill="#3f9e5a" stroke="#1f5a2a" stroke-width="2"/>
      <path d="M560 368 L 590 346" stroke="#3f9e5a" stroke-width="6"/>
      <path d="M528 360 Q 540 340 552 360" stroke="#1f5a2a" stroke-width="3" fill="none"/>
    </g>
    <g data-hotspot="chest">
      <rect x="610" y="250" width="150" height="148" fill="#e8dcc0" stroke="#8a6a34" stroke-width="3"/>
      ${chestOpen
        ? `<rect x="620" y="262" width="130" height="40" fill="#5a3a14"/><rect x="612" y="292" width="146" height="20" fill="#e8dcc0" stroke="#8a6a34" stroke-width="2"/>`
        : `<rect x="620" y="262" width="130" height="38" fill="#f3e9d2" stroke="#8a6a34"/>
           ${[0, 1, 2, 3].map((i) => `<circle cx="${650 + i * 24}" cy="281" r="7" fill="#c99a48" stroke="#6b4a14"/>`).join("")}`}
      <rect x="620" y="310" width="130" height="38" fill="#f3e9d2" stroke="#8a6a34"/><circle cx="685" cy="329" r="5" fill="#8a6a34"/>
      <rect x="620" y="352" width="130" height="38" fill="#f3e9d2" stroke="#8a6a34"/><circle cx="685" cy="371" r="5" fill="#8a6a34"/>
    </g>
  `);
}

/* ───────────────────────── 밤의 방 장면 ───────────────────────── */

function moonNorth(s: GameState) {
  const f = s.flags;
  const pts = constellationPoints();
  const gx = (x: number) => 175 + x * 50;
  const gy = (y: number) => 120 + y * 55;
  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${gx(x)} ${gy(y)}`).join(" ");
  return moonWall("밤 · 북쪽 · 별 커튼", `
    <g data-hotspot="starCurtain">
      <rect x="110" y="60" width="240" height="10" fill="#8a93c8"/>
      <path d="M120 70 L 340 70 L 340 300 Q 230 312 120 300 Z" fill="#2c3672" stroke="#141a3a" stroke-width="2"/>
      ${[150, 190, 230, 270, 310].map((x) => `<line x1="${x}" y1="70" x2="${x}" y2="304" stroke="#141a3a" stroke-width="2" opacity="0.5"/>`).join("")}
      <path d="${path}" stroke="#cfe0ff" stroke-width="2" fill="none" stroke-dasharray="4 4"/>
      ${pts.map(([x, y], i) => (i === 0
        ? `<circle cx="${gx(x)}" cy="${gy(y)}" r="16" fill="#fff6c0" opacity="0.3"/>${star(gx(x), gy(y), 13, "#fff6c0")}`
        : star(gx(x), gy(y), 7, "#cfe0ff"))).join("")}
      <text x="230" y="290" font-size="11" text-anchor="middle" fill="#cfe0ff" opacity="0.8">가장 밝은 별에서 출발</text>
    </g>
    <g data-hotspot="mobile">
      <line x1="460" y1="0" x2="460" y2="40" stroke="#8a93c8" stroke-width="2"/>
      <line x1="400" y1="40" x2="520" y2="40" stroke="#8a93c8" stroke-width="3"/>
      ${PLANETS.map((p, i) => {
        const x = 400 + i * 24;
        const y = 90 + (i % 3) * 28;
        const glow = GLOWING.includes(p);
        return `<line x1="${x}" y1="40" x2="${x}" y2="${y - 10}" stroke="#8a93c8" stroke-width="1"/>
          ${glow ? `<circle cx="${x}" cy="${y}" r="16" fill="#b8ff9a" opacity="0.3"/>` : ""}
          <circle cx="${x}" cy="${y}" r="9" fill="${glow ? "#d8ffb8" : "#4a5280"}" stroke="#141a3a"/>
          <text x="${x}" y="${y + 24}" font-size="9" text-anchor="middle" fill="#cfe0ff" opacity="0.8">${p}</text>`;
      }).join("")}
    </g>
    <g data-hotspot="moonLamp">
      <rect x="536" y="176" width="78" height="112" fill="transparent"/>
      <rect x="568" y="250" width="24" height="26" rx="3" fill="#3a4478"/>
      <rect x="572" y="256" width="16" height="12" fill="#cfd6f0"/>
      <circle cx="580" cy="210" r="${f.moonFinal ? 40 : 0}" fill="#cfe0ff" opacity="0.4"/>
      ${moonPhaseSvg(580, 210, 20, "R", "crescent")}
      ${f.moonFinal ? `<circle cx="580" cy="210" r="22" fill="#e8f0ff" opacity="0.5"/>` : ""}
      <rect x="577" y="230" width="6" height="22" fill="#3a4478"/>
    </g>
    <g data-hotspot="moonBed">
      <rect x="620" y="220" width="16" height="180" fill="#3a2a4a"/>
      <rect x="636" y="310" width="164" height="60" fill="#e8e0f0"/>
      <rect x="636" y="300" width="164" height="30" fill="#3a4478"/>
      ${[0, 1, 2, 3].map((i) => star(670 + i * 36, 345, 7, "#f4ecc4")).join("")}
      <ellipse cx="668" cy="298" rx="26" ry="12" fill="#f4f0ff"/><ellipse cx="726" cy="297" rx="26" ry="12" fill="#e2dcf4" transform="rotate(-9 726 297)"/>
      <rect x="636" y="370" width="164" height="30" fill="#2a2040"/>
    </g>
  `);
}

function moonWest(s: GameState) {
  return moonWall("밤 · 서쪽 · 가운데 벽", `
    <g data-hotspot="moonPhoto">
      <rect x="576" y="140" width="104" height="84" fill="#3a4478"/>
      <rect x="584" y="148" width="88" height="68" fill="#c8c0d8"/>
      <rect x="624" y="152" width="8" height="60" fill="#3a4478"/>
      <circle cx="604" cy="172" r="9" fill="#a0785a"/><rect x="596" y="182" width="16" height="26" fill="#3a4478"/>
      <circle cx="652" cy="172" r="9" fill="#a0785a"/><rect x="644" y="182" width="16" height="26" fill="#f6c21a"/>
    </g>
    ${lever(s, "moon", 190)}
    ${midDoor(s, "moon")}
    ${hatch("moon", 628)}
  `);
}

function moonSouth(s: GameState) {
  const f = s.flags;
  const lit = !!f.midDoorOpen;
  const open = !!f.starBoxOpen;
  return moonWall("밤 · 남쪽 · 달 시계", `
    ${lit ? `<polygon points="0,500 0,380 230,60 310,60" fill="#fff6c0" opacity="0.12"/>` : ""}
    <g data-hotspot="moonClock">
      <rect x="100" y="70" width="220" height="210" rx="16" fill="#3a3f6a" stroke="#141a3a" stroke-width="4"/>
      <rect x="114" y="84" width="192" height="182" rx="10" fill="${lit ? "#e8e4d0" : "#10142a"}"/>
      ${lit
        ? `${MOON_PHASES.map((p, i) => `${moonPhaseSvg(150 + i * 60, 150, 22, p.lit, p.kind)}
             <text x="${150 + i * 60}" y="210" font-size="22" text-anchor="middle" fill="#1d2550" font-family="serif">${p.n}</text>
             <text x="${150 + i * 60}" y="236" font-size="10" text-anchor="middle" fill="#5a5a7a">${i + 1}</text>`).join("")}`
        : `<text x="210" y="180" font-size="13" text-anchor="middle" fill="#4a5280">너무 어둡다…</text>`}
      <text x="210" y="108" font-size="11" text-anchor="middle" fill="${lit ? "#5a5a7a" : "#2a3050"}">달 시계</text>
    </g>
    <g data-hotspot="starBox">
      <rect x="360" y="320" width="130" height="14" fill="#3a2a4a"/>
      <rect x="372" y="334" width="10" height="64" fill="#2a1f3a"/><rect x="468" y="334" width="10" height="64" fill="#2a1f3a"/>
      <rect x="380" y="276" width="90" height="44" fill="#2c3672" stroke="#c9c2e8" stroke-width="2"/>
      ${open
        ? `<polygon points="380,276 470,276 460,236 390,236" fill="#3a4478" stroke="#c9c2e8" stroke-width="2"/><rect x="386" y="280" width="78" height="10" fill="#0e1122"/>`
        : `<rect x="380" y="266" width="90" height="12" fill="#3a4478" stroke="#c9c2e8" stroke-width="2"/>
           ${star(425, 298, 12, "#f4ecc4")}`}
    </g>
    <g data-hotspot="telescope">
      <line x1="640" y1="300" x2="610" y2="398" stroke="#6a6a7a" stroke-width="4"/>
      <line x1="640" y1="300" x2="670" y2="398" stroke="#6a6a7a" stroke-width="4"/>
      <line x1="640" y1="300" x2="642" y2="398" stroke="#6a6a7a" stroke-width="4"/>
      <rect x="580" y="250" width="140" height="26" rx="8" fill="#c99a48" transform="rotate(-24 640 290)" stroke="#6b4a14" stroke-width="2"/>
    </g>
  `);
}

function moonEast(s: GameState) {
  const f = s.flags;
  const lit = !!f.candlesLit;
  const owlOpen = !!f.owlOpen;
  const vanityOpen = !!f.vanityOpen;
  return moonWall("밤 · 동쪽 · 부엉이 시계", `
    ${lit ? `<circle cx="400" cy="270" r="160" fill="#ffcf8a" opacity="0.12"/>${shadowShapes(300, 140, 1)}` : ""}
    <g data-hotspot="owlClock">
      <ellipse cx="170" cy="180" rx="74" ry="100" fill="#6a4a3a" stroke="#2a1a10" stroke-width="3"/>
      <polygon points="110,96 126,120 140,100" fill="#6a4a3a"/><polygon points="230,96 214,120 200,100" fill="#6a4a3a"/>
      <circle cx="140" cy="140" r="24" fill="#f4ecc4" stroke="#2a1a10" stroke-width="3"/><circle cx="200" cy="140" r="24" fill="#f4ecc4" stroke="#2a1a10" stroke-width="3"/>
      ${owlOpen
        ? `<circle cx="140" cy="140" r="10" fill="#111"/><circle cx="200" cy="140" r="10" fill="#111"/>`
        : `<path d="M120 140 Q 140 150 160 140" stroke="#2a1a10" stroke-width="4" fill="none"/><path d="M180 140 Q 200 150 220 140" stroke="#2a1a10" stroke-width="4" fill="none"/>`}
      <polygon points="162,160 178,160 170,176" fill="#e8893a"/>
      ${owlOpen
        ? `<rect x="130" y="196" width="80" height="62" rx="8" fill="#1a1008"/><rect x="86" y="196" width="40" height="62" rx="6" fill="#8a6a4a" stroke="#2a1a10"/>`
        : `<rect x="130" y="196" width="80" height="62" rx="8" fill="#8a6a4a" stroke="#2a1a10" stroke-width="2"/>
           ${Array.from({ length: 9 }, (_, i) => `<rect x="${140 + (i % 3) * 22}" y="${202 + Math.floor(i / 3) * 18}" width="16" height="12" rx="2" fill="#efe3c6"/>`).join("")}`}
    </g>
    <g data-hotspot="candelabra">
      <rect x="340" y="330" width="120" height="12" fill="#3a2a4a"/>
      <rect x="352" y="342" width="10" height="56" fill="#2a1f3a"/><rect x="438" y="342" width="10" height="56" fill="#2a1f3a"/>
      <rect x="396" y="290" width="8" height="40" fill="#c9c2e8"/>
      <path d="M352 290 Q 400 316 448 290" stroke="#c9c2e8" stroke-width="5" fill="none"/>
      ${CANDLE_COLORS.map((c, i) => {
        const x = 355 + i * 30;
        const h = 34 + (i % 2) * 8;
        return `<rect x="${x - 5}" y="${290 - h}" width="10" height="${h}" fill="#f4f0e4"/>
          ${lit ? `<circle cx="${x}" cy="${282 - h}" r="12" fill="${LOCK_COLORS[c][1]}" opacity="0.35"/><ellipse cx="${x}" cy="${282 - h}" rx="5" ry="10" fill="${LOCK_COLORS[c][1]}"/>` : `<line x1="${x}" y1="${290 - h}" x2="${x}" y2="${284 - h}" stroke="#222" stroke-width="2"/>`}`;
      }).join("")}
    </g>
    <g data-hotspot="vanityMirror">
      <ellipse cx="660" cy="190" rx="70" ry="90" fill="#8a93c8" stroke="#c9c2e8" stroke-width="8"/>
      <ellipse cx="660" cy="190" rx="60" ry="80" fill="${f.noteRead ? "#e8f0ff" : "#b8c4e8"}" opacity="0.8"/>
      <path d="M620 140 L 640 120" stroke="#fff" stroke-width="4" opacity="0.6"/>
    </g>
    <g data-hotspot="vanity">
      <rect x="560" y="290" width="200" height="16" fill="#3a2a4a" stroke="#1a1428"/>
      <rect x="570" y="306" width="14" height="92" fill="#2a1f3a"/><rect x="736" y="306" width="14" height="92" fill="#2a1f3a"/>
      ${vanityOpen
        ? `<rect x="610" y="308" width="100" height="30" fill="#0e0a18"/><rect x="600" y="332" width="120" height="22" fill="#4a3a5a" stroke="#1a1428" stroke-width="2"/>`
        : `<rect x="610" y="308" width="100" height="30" fill="#4a3a5a" stroke="#1a1428" stroke-width="2"/>
           <rect x="640" y="314" width="40" height="18" rx="3" fill="#c9c2e8"/>
           ${[0, 1, 2].map((i) => `<rect x="${644 + i * 12}" y="317" width="9" height="12" fill="#2a1f3a"/>`).join("")}`}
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
        ${svg(`<rect width="300" height="200" fill="#2a3060"/>
          <ellipse cx="80" cy="130" rx="38" ry="50" fill="#8a6a4a"/><circle cx="64" cy="104" r="12" fill="#fbf3dc"/><circle cx="96" cy="104" r="12" fill="#fbf3dc"/>
          <circle cx="64" cy="104" r="5" fill="#111"/><circle cx="96" cy="104" r="5" fill="#111"/>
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
        answer: ROTARY_CODE,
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
      if (ctx.has("prism")) return ctx.say("창틀에 햇살이 가득하다. 가방에서 프리즘을 선택하고 창을 눌러 보자.");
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
        ${svg(`<rect width="260" height="220" fill="#2c3672"/>
          <path d="${pts.map(([x, y], i) => `${i ? "L" : "M"}${gx(x)} ${gy(y)}`).join(" ")}" stroke="#cfe0ff" stroke-width="2" fill="none" stroke-dasharray="5 5"/>
          ${pts.map(([x, y], i) => (i === 0 ? `<circle cx="${gx(x)}" cy="${gy(y)}" r="20" fill="#fff6c0" opacity="0.3"/>${star(gx(x), gy(y), 16, "#fff6c0")}` : star(gx(x), gy(y), 9, "#cfe0ff"))).join("")}`, "0 0 260 220")}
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
        ${svg(`<rect width="300" height="140" rx="10" fill="#e8e4d0"/>
          ${MOON_PHASES.map((p, i) => `${moonPhaseSvg(60 + i * 90, 55, 30, p.lit, p.kind)}<text x="${60 + i * 90}" y="118" font-size="26" text-anchor="middle" fill="#1d2550" font-family="serif">${p.n}</text>`).join("")}`, "0 0 300 140")}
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
          ${svg(`<rect width="320" height="170" fill="#1d2550"/><circle cx="160" cy="150" r="120" fill="#ffcf8a" opacity="0.12"/>${shadowShapes(26, 62, 0.96)}
            ${CANDLE_COLORS.map((c, i) => `<rect x="${86 + i * 50}" y="128" width="12" height="40" fill="#f4f0e4"/><ellipse cx="${92 + i * 50}" cy="118" rx="6" ry="12" fill="${LOCK_COLORS[c][1]}"/>`).join("")}`, "0 0 320 170")}
          <p>초 네 자루가 (왼쪽부터) ${CANDLE_COLORS.map((c) => LOCK_COLORS[c][0]).join(" · ")} 불꽃으로 타오른다.<br/>벽에는 촛대 장식이 만든 박쥐 · 토끼 · 여우 그림자가 일렁인다.</p>`);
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
      if (ctx.has("matches")) return ctx.say("가방에서 성냥을 선택하고 촛대를 눌러보자.");
      ctx.say("초 네 자루가 꽂힌 은 촛대. 불을 붙일 것이 없다.");
    },
    vanityMirror(ctx) {
      if (ctx.selected() === "mirrorNote" || ctx.flag("noteRead")) {
        ctx.set("noteRead");
        ctx.play("paper");
        ctx.openModal(`<h3>거울에 비친 쪽지</h3>
          <div class="letter"><p>「낮의 램프는 밤과 낮 사이, 그 시간의 이름으로 깨어난다.」</p>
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
        answer: HANGUL_CODE,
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
        "낮·북쪽 책상 서랍: ↑ → ↑ → ↓ ↓ (URURDD). 열면 성냥이 나와.",
      ];
    if (!f.sunFinal && !f.candlesLit)
      return [
        "성냥이 생겼지? 불을 붙일 곳은 어두운 쪽 방에 있어.",
        "밤의 방 동쪽에 초 네 자루가 꽂힌 촛대가 있어. 가방은 함께 쓰니까 거기 있는 친구가 붙여도 되고, 통로로 건너가도 돼.",
        "성냥을 선택하고 밤·동쪽 촛대를 눌러 불을 붙여.",
      ];
    if (!f.sunFinal && !f.cageOpen)
      return [
        "낮·서쪽 새장의 카나리아는 「밤에 켜진 불꽃들」을 그리워해. 친구 쪽 방을 봐.",
        "친구 쪽 방(밤·동쪽) 촛대를 눌러 불꽃 색을 왼쪽부터 읽고, 새장 색 자물쇠에 그 순서대로 맞춰.",
        "낮·서쪽 새장 색 자물쇠: 파랑 · 보라 · 빨강 · 초록. 열면 해 원반이 나와.",
      ];
    if (!f.sunFinal && !f.owlOpen)
      return [
        "밤·동쪽 부엉이 시계는 「눈을 뜨는 시간」을 원해. 그 시간은 낮의 방 쪽 그림에 있어.",
        "낮·남쪽 「거울 속 부엉이」 그림의 시계는 좌우가 뒤집힌 모습이야. 거울을 되돌려 진짜 시간을 읽고, 시를 두 자리로 눌러.",
        "진짜 시간은 7시 45분. 밤·동쪽 부엉이 시계 번호판에 0745를 눌러. 달 원반이 나와.",
      ];
    if (!f.sunFinal && !f.midDoorOpen && (!f.sunLeverReady || !f.moonLeverReady))
      return [
        "원반 두 개가 생겼지? 가운데 벽 양쪽에 모양 구멍이 빈 레버가 있어.",
        "해 원반은 낮의 방 레버, 달 원반은 친구 쪽 밤의 방 레버에 맞아. 원반을 들고 레버를 눌러.",
        "해 원반을 선택하고 낮·동쪽 레버, 달 원반을 선택하고 밤·서쪽 레버를 눌러 끼워.",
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
          "친구와 동시에 낮·동쪽, 밤·서쪽 레버를 당겨. 혼자라면 밤·동쪽 화장대 서랍에 그·림·자를 맞춰 나무 조각을 얻어.",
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
        "낮·남쪽 해시계: 오른쪽(⟳)으로 7 → 왼쪽(⟲)으로 2 → 오른쪽(⟳)으로 10. 삼각 유리가 나와.",
      ];
    if (!f.sunFinal && !f.chestOpen)
      return [
        "낮·서쪽 서랍장은 「밤의 벽에 사는 동물」을 원해. 친구 쪽 방 벽을 봐.",
        "친구 쪽 방(밤·동쪽) 촛불이 벽에 만든 그림자가 어떤 동물인지 물어봐. 그 동물 버튼만 눌러.",
        "낮·서쪽 서랍장 버튼: 박쥐 · 토끼 · 여우. 금색 받침이 나와.",
      ];
    if (!f.sunFinal && !f.prismSet && !has("prism"))
      return [
        "삼각 유리는 혼자서는 똑바로 서지 않지.",
        "삼각 유리와 금색 받침을 합쳐 봐.",
        "삼각 유리를 선택한 채 금색 받침을 누르면 프리즘이 된다.",
      ];
    if (!f.sunFinal && !f.prismSet)
      return [
        "프리즘은 햇빛을 받아야 일을 해.",
        "낮의 방에서 햇살이 가장 많이 드는 곳 — 서쪽 창틀에 받침 자국이 있어.",
        "프리즘을 선택하고 낮·서쪽 햇살 창을 눌러.",
      ];
    if (!f.sunFinal && !f.starBoxOpen)
      return [
        "밤·남쪽 별 상자는 「낮의 무지개가 바닥에 새긴 차례」를 원해. 그건 낮의 방에 있어.",
        "낮·서쪽 햇살 창을 눌러 바닥 무지개 속 기호 네 개를 왼쪽부터 읽고, 친구에게 알려 줘.",
        "밤·남쪽 별 상자 기호 자물쇠: ★ ☾ ☁ ☀. 거울 쪽지가 나와.",
      ];
    if (!f.sunFinal && !f.noteRead)
      return [
        "글씨가 뒤집힌 쪽지라… 거울이 필요하겠지.",
        "밤·동쪽 화장대 위 둥근 거울에 쪽지를 비춰 봐.",
        "거울 쪽지를 선택하고 밤·동쪽 화장대 거울을 눌러.",
      ];
    if (!f.sunFinal)
      return [
        "낮·북쪽 해 램프는 「밤이 거울 속에서 알려준 말」로 깨어나. 친구 쪽 방 거울을 떠올려.",
        "밤·동쪽 거울에 비친 쪽지의 영어 단어(밤과 낮 사이 시간의 이름)를 낮·북쪽 해 램프 알파벳 다이얼에 맞춰.",
        "낮·북쪽 해 램프에 DAWN을 맞춰.",
      ];
    if (!f.shelfOpen)
      return [
        "낮·남쪽 책장 스위치는 「캄캄한 밤에도 스스로 빛나는 것」만 깨워. 친구 쪽 방 천장을 봐.",
        "친구 쪽 방(밤·북쪽) 행성 모빌에서 연둣빛으로 빛나는 행성만 물어보고, 그 스위치만 켜.",
        "낮·남쪽 책장 스위치: 금성 · 화성 · 토성만 켜.",
      ];
    return [
      "밤·북쪽 달 램프는 「낮의 책장이 감춘 숫자」를 원해. 그건 낮의 방에 있어.",
      "낮·남쪽 책장 뒤 판의 로마 숫자를 친구에게 읽어 주고, 1, 2, 3 같은 숫자로 바꿔 달 램프에 넣어. (Ⅰ=1, Ⅴ=5, Ⅹ=10)",
      "Ⅲ Ⅶ Ⅰ Ⅸ → 밤·북쪽 달 램프에 3719를 맞춰.",
    ];
  },
};
