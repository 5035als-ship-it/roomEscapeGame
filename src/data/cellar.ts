import type { GameState, Room } from "../engine/types";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { toCellar } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/**
 * 북쪽 통 선반: 4×3 통 마구리에 분필로 그린 화살표 (위 줄부터).
 * U D L R = 화살표, X = ✕ 표시(도착). 포도 그림이 있는 칸에서 출발한다.
 */
export const ARROW_GRID = ["DRDL", "RURX", "RULU"];
export const ARROW_START = { c: 0, r: 2 };

/** 포도에서 ✕ 까지 화살표를 따라가며 읽은 방향 = 큰 오크통 방향 자물쇠 */
export const CASK_CODE = (() => {
  let { c, r } = ARROW_START;
  let out = "";
  for (let i = 0; i < 12; i++) {
    const a = ARROW_GRID[r][c];
    if (a === "X") break;
    out += a;
    if (a === "U") r--;
    if (a === "D") r++;
    if (a === "L") c--;
    if (a === "R") c++;
  }
  return out;
})(); // "RUURDR"

export type Wax = "R" | "O" | "Y" | "G" | "P" | "W" | "K";

/** 동쪽 와인 랙의 병 8개 (위 줄 왼쪽부터 4개, 아래 줄 4개) */
export const BOTTLES: { name: string; region: string; red: boolean; year: number; wax: Wax; broken: boolean }[] = [
  { name: "루나", region: "보르도", red: true, year: 1887, wax: "R", broken: false },
  { name: "솔레", region: "토스카나", red: true, year: 1902, wax: "G", broken: true },
  { name: "엘리제", region: "부르고뉴", red: false, year: 1887, wax: "Y", broken: false },
  { name: "노아르", region: "보르도", red: true, year: 1894, wax: "K", broken: true },
  { name: "비앙카", region: "토스카나", red: false, year: 1894, wax: "W", broken: false },
  { name: "로사", region: "부르고뉴", red: true, year: 1911, wax: "P", broken: false },
  { name: "몽블랑", region: "부르고뉴", red: false, year: 1902, wax: "G", broken: false },
  { name: "아우룸", region: "보르도", red: false, year: 1911, wax: "O", broken: true },
];
/** 비스듬히 튀어나온 먼지 쌓인 병 (랙의 7번째 칸) */
export const DUSTY = 6;

/**
 * 병 속 쪽지의 조건: 레드 · 봉인이 멀쩡함 · 같은 해에 담근 다른 병이 보르도산.
 * 이 조건을 모두 만족하는 병은 하나뿐 → 그 해가 와인 상자 다이얼 번호.
 */
export const BIRTHDAY = BOTTLES.filter(
  (b) => b.red && !b.broken && BOTTLES.some((o) => o !== b && o.year === b.year && o.region === "보르도")
);
export const VINTAGE = String(BIRTHDAY[0].year); // "1911" (로사)

/** 와인 상자 속 시음 카드: 이 순서대로 병의 왁스 봉인 색 = 탁자 서랍 색 자물쇠 */
export const TASTING = ["엘리제", "루나", "로사", "노아르"];
export const WAX_ALPHABET: Wax[] = ["R", "O", "Y", "G", "P", "W", "K"];
export const DRAWER_CODE = TASTING.map((n) => BOTTLES.find((b) => b.name === n)!.wax).join(""); // "YRPK"

/** 쇠사슬 버튼 자물쇠: 마개가 열린 병 = 봉인이 깨진 병 + 내가 직접 딴 몽블랑 */
export const GATE_LABELS = BOTTLES.map((b) => b.name);
export const GATE_ANSWER = BOTTLES.filter((b, i) => b.broken || i === DUSTY).map((b) => b.name); // 솔레·노아르·몽블랑·아우룸

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const ARROW_CH: Record<string, string> = { U: "↑", D: "↓", L: "←", R: "→", X: "✕" };
const waxHex = (w: Wax) => LOCK_COLORS[w][1];
const waxName = (w: Wax) => LOCK_COLORS[w][0];

/** 축축한 돌벽 + 아치 천장 + 판석 바닥 */
function wall(label: string, inner: string) {
  const stones = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 10 }, (_, c) => {
      const w = 70 + ((row * 5 + c * 3) % 4) * 8;
      const x = c * 86 - (row % 2) * 40 + ((row * 7) % 3) * 6;
      return `<rect x="${x}" y="${row * 34}" width="${w}" height="31" rx="5" fill="#57504a" opacity="${0.45 + ((row * 3 + c * 7) % 5) * 0.08}"/>`;
    }).join("")
  ).join("");
  const flags = Array.from({ length: 5 }, (_, i) => `<line x1="0" y1="${410 + i * 20}" x2="800" y2="${410 + i * 20}" stroke="#16120f" stroke-width="2"/>`).join("")
    + Array.from({ length: 9 }, (_, i) => `<line x1="${i * 100 + ((i * 37) % 50)}" y1="400" x2="${i * 100 + ((i * 37) % 50) - 20}" y2="500" stroke="#16120f" stroke-width="2"/>`).join("");
  return svg(`
    <rect width="800" height="400" fill="#2f2a26"/>${stones}
    <ellipse cx="120" cy="330" rx="90" ry="40" fill="#2f4a2a" opacity="0.25"/>
    <ellipse cx="690" cy="120" rx="70" ry="30" fill="#2f4a2a" opacity="0.2"/>
    <path d="M0 0 H800 V70 Q400 -40 0 70 Z" fill="#120e0b"/>
    <path d="M0 70 Q400 -40 800 70" fill="none" stroke="#6a5e52" stroke-width="10"/>
    <rect y="400" width="800" height="100" fill="#2a2520"/>${flags}
    <rect y="394" width="800" height="8" fill="#14100d"/>
    ${inner}
    <text x="16" y="96" fill="#f1e6d2" opacity="0.6" font-size="16">${label}</text>`);
}

/** 포도송이 그림 (분필·물감) */
function grapes(x: number, y: number, k = 1, fill = "#7a3a8a") {
  const pts = [[0, 0], [-6, 0], [6, 0], [-3, 6], [3, 6], [0, 12]];
  return `<g>${pts.map(([dx, dy]) => `<circle cx="${x + dx * k}" cy="${y + dy * k}" r="${4 * k}" fill="${fill}"/>`).join("")}
    <path d="M${x} ${y - 5 * k} q ${4 * k} ${-6 * k} ${9 * k} ${-5 * k}" stroke="${fill}" stroke-width="${2 * k}" fill="none"/></g>`;
}

/** 통 마구리 12개 (북쪽 선반과 클로즈업 공용) */
function barrelEnds(x0: number, y0: number, step: number, rad: number, lit: boolean) {
  return ARROW_GRID.map((row, r) =>
    [...row].map((a, c) => {
      const cx = x0 + c * step;
      const cy = y0 + r * step * 0.88;
      const start = c === ARROW_START.c && r === ARROW_START.r;
      return `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="#6b4526" stroke="#2a1a10" stroke-width="4"/>
        <circle cx="${cx}" cy="${cy}" r="${rad * 0.84}" fill="none" stroke="#3b3836" stroke-width="3"/>
        <line x1="${cx - rad * 0.8}" y1="${cy}" x2="${cx + rad * 0.8}" y2="${cy}" stroke="#4a2e18" stroke-width="2"/>
        <line x1="${cx - rad * 0.7}" y1="${cy - rad * 0.4}" x2="${cx + rad * 0.7}" y2="${cy - rad * 0.4}" stroke="#4a2e18" stroke-width="1.5"/>
        <line x1="${cx - rad * 0.7}" y1="${cy + rad * 0.4}" x2="${cx + rad * 0.7}" y2="${cy + rad * 0.4}" stroke="#4a2e18" stroke-width="1.5"/>
        ${lit
          ? `<text x="${cx}" y="${cy + rad * 0.36}" font-size="${rad * 1.05}" text-anchor="middle" fill="#f4f0e4" font-weight="bold">${ARROW_CH[a]}</text>
             ${start ? grapes(cx - rad * 0.55, cy - rad * 0.6, rad / 38, "#e8e0f0") : ""}`
          : ""}`;
    }).join("")
  ).join("");
}

/** 랙의 병 하나 (병목이 앞을 보고 누워 있다) */
function bottleNeck(cx: number, cy: number, i: number, k = 1) {
  const b = BOTTLES[i];
  const crack = b.broken
    ? `<path d="M${cx - 10 * k} ${cy - 6 * k} l ${8 * k} ${5 * k} l ${-3 * k} ${6 * k} l ${9 * k} ${4 * k}" stroke="#111" stroke-width="${2 * k}" fill="none"/>
       <circle cx="${cx + 9 * k}" cy="${cy - 9 * k}" r="${3 * k}" fill="#1d2a1c"/>`
    : "";
  return `<circle cx="${cx}" cy="${cy}" r="${32 * k}" fill="#1d2a1c" stroke="#0c120b" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${21 * k}" fill="#2b3d28"/>
    <circle cx="${cx}" cy="${cy}" r="${14 * k}" fill="${waxHex(b.wax)}" stroke="#000" stroke-opacity="0.4" stroke-width="2"/>
    ${crack}
    <ellipse cx="${cx - 12 * k}" cy="${cy - 14 * k}" rx="${6 * k}" ry="${3 * k}" fill="#fff" opacity="0.12"/>`;
}

/** 와인 랙 라벨을 모아 본 카드들 */
function rackCards(s: GameState) {
  return BOTTLES.map((b, i) => {
    const x = 10 + (i % 4) * 150;
    const y = 10 + Math.floor(i / 4) * 170;
    const empty = i === DUSTY && !!s.flags.bottleTaken;
    return `<g>
      <rect x="${x}" y="${y}" width="140" height="160" rx="8" fill="#2a1d14" stroke="#6b4a2a" stroke-width="2"/>
      ${empty
        ? `<circle cx="${x + 70}" cy="${y + 48}" r="32" fill="#0c0806"/>
           <text x="${x + 70}" y="${y + 53}" font-size="13" text-anchor="middle" fill="#8a7a66">빈 칸</text>`
        : bottleNeck(x + 70, y + 48, i, 0.95)}
      <rect x="${x + 12}" y="${y + 90}" width="116" height="62" rx="4" fill="${b.red ? "#e9d8c4" : "#e6ecd2"}"/>
      <text x="${x + 70}" y="${y + 111}" font-size="17" font-weight="bold" text-anchor="middle" fill="${b.red ? "#6a1a24" : "#3a5a22"}">${b.name}</text>
      <text x="${x + 70}" y="${y + 128}" font-size="12" text-anchor="middle" fill="#3a2a1a">${b.region} · ${b.red ? "레드" : "화이트"}</text>
      <text x="${x + 70}" y="${y + 145}" font-size="14" text-anchor="middle" fill="#3a2a1a">${b.year}</text>
    </g>`;
  }).join("");
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const lit = !!s.flags.sconceLit;
  const open = !!s.flags.caskOpen;
  // 큰 오크통의 널빤지 선
  const staves = Array.from({ length: 11 }, (_, i) => {
    const dx = -100 + i * 20;
    const h = Math.sqrt(120 * 120 - dx * dx);
    return `<line x1="${640 + dx}" y1="${265 - h}" x2="${640 + dx}" y2="${265 + h}" stroke="#4e2e16" stroke-width="2"/>`;
  }).join("");
  const hatch = open
    ? `<rect x="605" y="228" width="70" height="70" fill="#120a06" stroke="#2a2a2a" stroke-width="4"/>
       <polygon points="605,228 572,236 572,306 605,298" fill="#3a3a3a" stroke="#1a1a1a" stroke-width="2"/>
       ${s.flags.corkscrewTaken ? "" : `<g stroke="#c9ccd2" stroke-width="3" fill="none">
         <line x1="625" y1="250" x2="655" y2="250"/><line x1="640" y1="250" x2="640" y2="258"/>
         <path d="M640 258 q 8 4 0 8 q -8 4 0 8 q 8 4 0 8 q -8 4 0 8"/></g>
         <circle cx="640" cy="268" r="26" fill="#ffd76a" opacity="0.15"/>`}`
    : `<rect x="605" y="228" width="70" height="70" fill="#3a3a3a" stroke="#1a1a1a" stroke-width="3"/>
       ${[0, 1].map((i) => `<circle cx="${612 + i * 56}" cy="235" r="3" fill="#777"/><circle cx="${612 + i * 56}" cy="291" r="3" fill="#777"/>`).join("")}
       <rect x="620" y="248" width="40" height="34" rx="5" fill="#8a8f99" stroke="#2a2a2a" stroke-width="2"/>
       <text x="640" y="271" font-size="14" text-anchor="middle" fill="#1a1a1a">✥</text>`;
  return wall("북쪽 · 통 선반", `
    <g data-hotspot="barrelRack">
      <rect x="44" y="112" width="392" height="284" fill="#24180f" stroke="#120c08" stroke-width="4"/>
      ${[150, 240, 330].map((y) => `<rect x="44" y="${y + 32}" width="392" height="8" fill="#3a2616"/>`).join("")}
      ${barrelEnds(95, 160, 97, 38, lit)}
      ${lit
        ? `<text x="240" y="134" font-size="16" text-anchor="middle" fill="#f4f0e4" opacity="0.9">포도에서 출발 → ✕ 에서 멈출 것</text>`
        : `<rect x="40" y="108" width="400" height="292" fill="#000" opacity="0.55"/>`}
    </g>
    <g data-hotspot="sconce">
      <path d="M468 190 h 22 v -10 h 6 v 26 h -6 v -8 h -22 z" fill="#2a2a2a"/>
      <rect x="474" y="168" width="22" height="10" rx="3" fill="#3a3a3a"/>
      ${lit
        ? `<circle cx="485" cy="130" r="170" fill="#ffcf7a" opacity="0.09"/>
           <rect x="480" y="140" width="10" height="28" fill="#efe6d2"/>
           <ellipse cx="485" cy="133" rx="5" ry="10" fill="#ffb347"/><circle cx="485" cy="138" r="22" fill="#ffd76a" opacity="0.2"/>`
        : `<line x1="485" y1="168" x2="485" y2="158" stroke="#555" stroke-width="2"/>`}
    </g>
    <g data-hotspot="drip">
      <path d="M540 70 q -4 14 -3 30" stroke="#5c7468" stroke-width="5" fill="none" opacity="0.6"/>
      <ellipse cx="538" cy="112" rx="3" ry="5" fill="#9ec4d4" opacity="0.8"/>
      <ellipse cx="538" cy="180" rx="2.5" ry="4" fill="#9ec4d4" opacity="0.6"/>
      <ellipse cx="538" cy="440" rx="42" ry="9" fill="#3c4c52" opacity="0.8"/>
      <ellipse cx="538" cy="440" rx="22" ry="4" fill="none" stroke="#9ec4d4" stroke-width="1.5" opacity="0.6"/>
    </g>
    <g data-hotspot="bigCask">
      <path d="M545 396 l 30 -40 h 130 l 30 40 z" fill="#3a2414"/>
      <circle cx="640" cy="265" r="122" fill="#7a4a28" stroke="#2a1a10" stroke-width="5"/>
      ${staves}
      <circle cx="640" cy="265" r="112" fill="none" stroke="#2f2f2f" stroke-width="8"/>
      <circle cx="640" cy="265" r="70" fill="none" stroke="#2f2f2f" stroke-width="5" opacity="0.7"/>
      <text x="640" y="190" font-size="18" text-anchor="middle" fill="#f1e6d2" opacity="0.55">H · 1881</text>
      ${hatch}
    </g>
  `);
}

function eastScene(s: GameState) {
  const cells = BOTTLES.map((b, i) => {
    const x = 60 + (i % 4) * 100;
    const y = 92 + Math.floor(i / 4) * 125;
    const neck = i === DUSTY ? `<circle cx="${x + 50}" cy="${y + 50}" r="32" fill="#0c0806"/>` : bottleNeck(x + 50, y + 50, i, 0.9);
    return `<rect x="${x + 4}" y="${y + 4}" width="92" height="117" fill="#120c08"/>
      ${neck}
      <rect x="${x + 16}" y="${y + 92}" width="68" height="20" rx="2" fill="#d8c9a0"/>
      <text x="${x + 50}" y="${y + 107}" font-size="13" text-anchor="middle" fill="#3a2414">${b.name}</text>`;
  }).join("");
  const dx = 60 + (DUSTY % 4) * 100 + 50;
  const dy = 92 + Math.floor(DUSTY / 4) * 125 + 50;
  const dusty = s.flags.bottleTaken
    ? ""
    : `<g data-hotspot="dustyBottle">
        <circle cx="${dx + 4}" cy="${dy + 4}" r="38" fill="#24301f" stroke="#0c120b" stroke-width="3"/>
        <circle cx="${dx + 4}" cy="${dy + 4}" r="24" fill="#33452e"/>
        <circle cx="${dx + 4}" cy="${dy + 4}" r="15" fill="${waxHex(BOTTLES[DUSTY].wax)}"/>
        ${Array.from({ length: 14 }, (_, k) => `<circle cx="${dx - 26 + ((k * 13) % 56)}" cy="${dy - 22 + ((k * 7) % 50)}" r="${1.5 + (k % 3)}" fill="#a89c88" opacity="0.5"/>`).join("")}
      </g>`;
  const crateOpen = !!s.flags.crateOpen;
  return wall("동쪽 · 와인 랙", `
    <g data-hotspot="wineRack">
      <rect x="54" y="84" width="412" height="262" fill="#3a2616" stroke="#1a100a" stroke-width="5"/>
      ${cells}
      <rect x="54" y="340" width="412" height="10" fill="#2a1a0e"/>
      <rect x="62" y="350" width="14" height="46" fill="#2a1a0e"/><rect x="444" y="350" width="14" height="46" fill="#2a1a0e"/>
    </g>
    ${dusty}
    <g data-hotspot="winePress">
      <rect x="500" y="320" width="96" height="76" rx="6" fill="#5a3a20" stroke="#2a1a0e" stroke-width="3"/>
      <rect x="500" y="334" width="96" height="6" fill="#2f2f2f"/><rect x="500" y="378" width="96" height="6" fill="#2f2f2f"/>
      <rect x="506" y="180" width="12" height="142" fill="#3a2414"/><rect x="578" y="180" width="12" height="142" fill="#3a2414"/>
      <rect x="498" y="170" width="100" height="18" fill="#4a2e18"/>
      <rect x="543" y="150" width="10" height="170" fill="#6a6a6a"/>
      <line x1="520" y1="214" x2="576" y2="206" stroke="#4a2e18" stroke-width="6"/>
      <rect x="512" y="296" width="72" height="24" fill="#4a2e18"/>
    </g>
    <g data-hotspot="crate">
      <rect x="616" y="300" width="160" height="96" fill="#7a5530" stroke="#2a1a0e" stroke-width="3"/>
      <line x1="616" y1="332" x2="776" y2="332" stroke="#4a2e18" stroke-width="2"/><line x1="616" y1="364" x2="776" y2="364" stroke="#4a2e18" stroke-width="2"/>
      <text x="696" y="356" font-size="22" text-anchor="middle" fill="#3a2010" font-family="serif" opacity="0.8">H</text>
      ${crateOpen
        ? `<polygon points="616,300 776,300 760,250 632,250" fill="#5e4024" stroke="#2a1a0e" stroke-width="3"/>
           <rect x="626" y="296" width="140" height="8" fill="#1a0f08"/>
           ${s.flags.cardTaken ? "" : `<rect x="670" y="282" width="52" height="20" fill="#efe3c6" transform="rotate(-6 696 292)"/>`}`
        : `<rect x="612" y="292" width="168" height="12" fill="#6a4828" stroke="#2a1a0e" stroke-width="2"/>
           <rect x="672" y="308" width="48" height="22" rx="3" fill="#b8893a" stroke="#3a2a10" stroke-width="2"/>
           ${[0, 1, 2, 3].map((k) => `<rect x="${676 + k * 11}" y="312" width="8" height="14" fill="#2a1d10"/>`).join("")}`}
    </g>
  `);
}

function westScene(s: GameState) {
  const open = !!s.flags.drawerOpen;
  const drawer = open
    ? `<rect x="320" y="300" width="160" height="70" fill="#4a2e18" stroke="#1a100a" stroke-width="3"/>
       <rect x="330" y="306" width="140" height="44" fill="#1e120a"/>
       ${s.flags.keyTaken ? `<rect x="350" y="316" width="60" height="26" fill="#d8c9a0" transform="rotate(-4 380 329)"/>`
         : `<rect x="350" y="316" width="60" height="26" fill="#d8c9a0" transform="rotate(-4 380 329)"/>
            <g fill="none" stroke="#9aa0a8" stroke-width="4"><circle cx="436" cy="326" r="8"/><line x1="444" y1="326" x2="462" y2="326"/><line x1="456" y1="326" x2="456" y2="334"/></g>
            <circle cx="440" cy="326" r="20" fill="#ffd76a" opacity="0.15"/>`}
       <rect x="320" y="350" width="160" height="20" fill="#6b4528"/>`
    : `<rect x="340" y="296" width="120" height="38" fill="#6b4528" stroke="#2a1a0e" stroke-width="2"/>
       <rect x="370" y="304" width="60" height="22" rx="3" fill="#8a8f99" stroke="#2a2a2a" stroke-width="2"/>
       ${[0, 1, 2, 3].map((k) => `<circle cx="${379 + k * 14}" cy="315" r="5" fill="#cfc8bc" stroke="#555"/>`).join("")}`;
  return wall("서쪽 · 시음 탁자", `
    ${[150, 650].map((x) => `<rect x="${x - 4}" y="150" width="8" height="30" fill="#2a2a2a"/>
      <rect x="${x - 5}" y="128" width="10" height="22" fill="#efe6d2"/><ellipse cx="${x}" cy="122" rx="4" ry="8" fill="#ffb347"/>
      <circle cx="${x}" cy="128" r="40" fill="#ffd76a" opacity="0.08"/>`).join("")}
    <path d="M300 110 h 200 v 90 h -200 z" fill="#3a2a1e" stroke="#6b4a2a" stroke-width="5"/>
    ${[0, 1, 2, 3, 4].map((k) => grapes(330 + k * 35, 140 + (k % 2) * 12, 1.3, "#5a2a5e")).join("")}
    <path d="M310 135 q 90 -30 180 0" stroke="#3f6a32" stroke-width="4" fill="none"/>
    <rect x="180" y="268" width="440" height="20" rx="3" fill="#5a3a22" stroke="#24160c" stroke-width="2"/>
    <rect x="196" y="288" width="408" height="50" fill="#4a2e18"/>
    <rect x="204" y="338" width="16" height="58" fill="#3a2414"/><rect x="580" y="338" width="16" height="58" fill="#3a2414"/>
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="candleStub">
      ${s.flags.candleTaken
        ? `<ellipse cx="250" cy="267" rx="16" ry="4" fill="#efe6d2" opacity="0.7"/>`
        : `<ellipse cx="250" cy="267" rx="18" ry="5" fill="#efe6d2"/><rect x="242" y="240" width="16" height="27" fill="#efe6d2"/>
           <line x1="250" y1="240" x2="250" y2="233" stroke="#222" stroke-width="2"/>`}
    </g>
    <g data-hotspot="decanter">
      <path d="M420 268 q -34 0 -30 -30 q 4 -22 22 -26 v -30 h 16 v 30 q 18 4 22 26 q 4 30 -30 30 z" fill="#c8d8e0" opacity="0.45" stroke="#e6eef2" stroke-width="2"/>
      <path d="M396 244 q 24 10 48 0 q 2 22 -24 22 q -26 0 -24 -22 z" fill="#6a1a2a" opacity="0.85"/>
    </g>
    <g data-hotspot="glasses">
      ${[520, 560].map((x, k) => `<path d="M${x - 12} 220 q 0 26 12 28 q 12 -2 12 -28 z" fill="#c8d8e0" opacity="0.4" stroke="#e6eef2" stroke-width="1.5"/>
        ${k === 0 ? `<path d="M${x - 10} 236 q 10 14 20 0 z" fill="#6a1a2a" opacity="0.8"/>` : ""}
        <line x1="${x}" y1="248" x2="${x}" y2="266" stroke="#e6eef2" stroke-width="2"/><ellipse cx="${x}" cy="267" rx="10" ry="3" fill="#e6eef2" opacity="0.6"/>`).join("")}
    </g>
  `);
}

function southScene(s: GameState) {
  const open = !!s.flags.gateOpen;
  const chained = !s.flags.chainOff;
  const bars = open
    ? `<polygon points="310,190 340,200 340,396 310,396" fill="none" stroke="#2a2a2a" stroke-width="6"/>
       ${[0, 1, 2].map((k) => `<line x1="${316 + k * 9}" y1="${196 + k * 3}" x2="${316 + k * 9}" y2="396" stroke="#2a2a2a" stroke-width="5"/>`).join("")}`
    : `${Array.from({ length: 8 }, (_, k) => `<line x1="${322 + k * 22}" y1="${k === 0 || k === 7 ? 190 : 120}" x2="${322 + k * 22}" y2="396" stroke="#2a2a2a" stroke-width="6"/>`).join("")}
       ${[220, 300, 380].map((y) => `<rect x="310" y="${y}" width="180" height="8" fill="#2f2f2f"/>`).join("")}
       <rect x="456" y="250" width="24" height="34" rx="3" fill="#4a4a4a" stroke="#1a1a1a" stroke-width="2"/>
       <rect x="465" y="262" width="6" height="12" fill="#111"/>
       ${chained ? `<path d="M320 286 q 40 22 80 6 q 40 -14 80 4" stroke="#6a6a6a" stroke-width="7" fill="none" stroke-dasharray="10 4"/>
          <rect x="382" y="290" width="38" height="40" rx="5" fill="#8a8f99" stroke="#2a2a2a" stroke-width="2"/>
          <path d="M389 292 v -10 a 12 12 0 0 1 24 0 v 10" fill="none" stroke="#6a6a6a" stroke-width="4"/>
          ${[0, 1, 2, 3].map((k) => `<circle cx="${393 + (k % 2) * 16}" cy="${302 + Math.floor(k / 2) * 14}" r="4" fill="#3a3a3a"/>`).join("")}` : ""}`;
  return wall("남쪽 · 쇠창살 문", `
    <g data-hotspot="stairs">
      ${Array.from({ length: 6 }, (_, k) => `<polygon points="${40 + k * 30},${396 - k * 40} ${230},${396 - k * 40} ${230},${356 - k * 40} ${40 + k * 30},${356 - k * 40}" fill="${k % 2 ? "#4a433c" : "#544c44"}" stroke="#1e1a16" stroke-width="2"/>`).join("")}
      <rect x="226" y="150" width="10" height="250" fill="#1e1a16"/>
    </g>
    <path d="M300 396 V 190 A 100 100 0 0 1 500 190 V 396 Z" fill="#5c534a" stroke="#1e1a16" stroke-width="4"/>
    <path d="M310 396 V 190 A 90 90 0 0 1 490 190 V 396 Z" fill="${open ? "#3a2c1a" : "#070605"}"/>
    ${open ? `<ellipse cx="400" cy="300" rx="70" ry="110" fill="#ffd9a0" opacity="0.25"/>
      <path d="M350 396 L 380 300 L 420 300 L 450 396 Z" fill="#4a3a28"/>` : ""}
    <g data-hotspot="gate">
      <rect x="300" y="110" width="200" height="290" fill="#000" opacity="0"/>
      ${bars}
    </g>
    <g data-hotspot="niche">
      <path d="M600 250 V 175 A 45 45 0 0 1 690 175 V 250 Z" fill="#14100d" stroke="#6a5e52" stroke-width="6"/>
      <rect x="596" y="248" width="98" height="8" fill="#6a5e52"/>
      ${s.flags.matchesTaken ? "" : `<rect x="628" y="230" width="34" height="18" fill="#c0392b" stroke="#3a1a10" stroke-width="2"/>
        <rect x="628" y="236" width="34" height="6" fill="#e9c845"/>`}
    </g>
    <g data-hotspot="cobweb">
      <g stroke="#d8d4cc" stroke-width="1.2" fill="none" opacity="0.55">
        <line x1="800" y1="70" x2="700" y2="70"/><line x1="800" y1="70" x2="800" y2="170"/>
        <line x1="800" y1="70" x2="720" y2="140"/><line x1="800" y1="70" x2="760" y2="160"/><line x1="800" y1="70" x2="710" y2="105"/>
        ${[20, 40, 60, 80].map((r) => `<path d="M${800 - r * 1.2} 70 Q ${800 - r} ${70 + r * 0.4} ${800 - r * 0.7} ${70 + r * 0.75} Q ${800 - r * 0.4} ${70 + r} 800 ${70 + r * 1.2}"/>`).join("")}
      </g>
      <circle cx="752" cy="118" r="5" fill="#111"/>
      <rect x="690" y="66" width="110" height="110" fill="#000" opacity="0"/>
    </g>
    <g data-hotspot="ratHole">
      <path d="M700 396 q 0 -34 28 -34 q 28 0 28 34 z" fill="#050403"/>
      <circle cx="722" cy="384" r="2" fill="#e0c060"/><circle cx="732" cy="384" r="2" fill="#e0c060"/>
    </g>
  `);
}

/* ───────────────────────── 쪽지·카드 글 ───────────────────────── */

const NOTE_HTML = `<div class="letter">
  <p>나의 생일에 담근 와인을 찾아보시오.</p>
  <p>· 그것은 붉은 포도로 빚었소.<br/>
     · 그 병의 봉인은 아직 한 번도 깨진 적이 없소.<br/>
     · 같은 해에 담근 형제 병이 이 저장고에 하나 더 있는데, 그 병은 보르도에서 왔소.</p>
  <p>그 병이 태어난 해가 내 상자를 연다오.</p>
  <p style="text-align:right">— H</p></div>`;

const CARD_HTML = `<div class="letter" style="text-align:center">
  <p><b>오늘 밤의 시음 순서</b></p>
  ${TASTING.map((n, i) => `<p style="font-size:1.2em">${["①", "②", "③", "④"][i]} ${n}</p>`).join("")}
  <p style="font-size:0.9em;opacity:0.8">마개를 따기 전, 봉인의 빛깔부터 눈에 담을 것.</p></div>`;

const PARCHMENT_HTML = `<div class="letter">
  <p>쇠사슬의 문지기는 술맛을 모르오. 다만 <b>마개가 열린 병</b>의 이름만은 잊지 않지.</p>
  <p>봉인이 깨진 병들, 그리고 오늘 밤 새로 열린 병까지 —<br/>그 이름을 빠짐없이 누르되, 닫힌 병은 하나도 누르지 마시오.</p>
  <p style="text-align:right">— 저장고지기 H</p></div>`;

/* ───────────────────────── 방 정의 ───────────────────────── */

export const cellar: Room = {
  id: "cellar",
  title: "지하 와인 저장고",
  intro: "돌계단 아래, 축축한 아치 천장의 와인 저장고에 갇혔다. 촛불 몇 개뿐이라 구석은 어둡다. ◀ ▶ 로 둘러보자.",
  story: toCellar,
  startScene: "south",
  view3d: () => import("./cellar3d").then((m) => m.createCellar3D()),
  winMessage: "열쇠를 돌리자 녹슨 쇠창살이 비명을 지르며 열렸다. 좁은 통로 끝에서 물감 냄새가 풍겨 온다. 와인 저장고를 빠져나왔다!",

  items: {
    matches: { name: "성냥갑", icon: "🔥", description: "눅눅하지만 아직 몇 개비는 불이 붙을 것 같다." },
    candle: { name: "몽당초", icon: "🕯️", description: "시음 탁자에 있던 짧은 초. 심지가 살아 있다." },
    litCandle: { name: "켜진 초", icon: "🪔", description: "불을 붙인 몽당초. 어디 꽂아 둘 곳이 있으면 좋겠다." },
    corkscrew: { name: "코르크스크루", icon: "🌀", description: "T자 손잡이의 낡은 코르크 따개." },
    dustyBottle: {
      name: "먼지 쌓인 병",
      icon: "🍾",
      description: "라벨: 몽블랑 · 부르고뉴 · 화이트 · 1902. 초록 왁스 봉인. 흔들면 안에서 종이 같은 게 사각거린다.",
    },
    bottleNote: {
      name: "병 속 쪽지",
      icon: "📜",
      description: "H의 생일 와인: 레드 · 봉인이 한 번도 깨지지 않음 · 같은 해에 담근 형제 병은 보르도산. 그 해가 상자를 연다.",
    },
    tastingCard: { name: "시음 카드", icon: "📋", description: `오늘 밤의 시음 순서: ${TASTING.join(" → ")}. "봉인의 빛깔부터 눈에 담을 것."` },
    gateKey: { name: "쇠창살 열쇠", icon: "🗝️", description: "녹슨 쇠 열쇠. 손잡이에 포도 덩굴이 새겨져 있다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 남쪽: 쇠창살 문 */
    gate(ctx) {
      if (ctx.flag("gateOpen")) return ctx.win();
      if (!ctx.flag("chainOff")) {
        if (ctx.selected() === "gateKey") {
          ctx.play("locked");
          return ctx.say("열쇠 구멍에 닿기 전에 쇠사슬이 문을 칭칭 감고 있다. 사슬 자물쇠부터 풀어야 한다.");
        }
        return openLock(ctx, {
          id: "cellarChain",
          kind: "buttons",
          title: "쇠사슬 버튼 자물쇠",
          desc: "쇠창살을 감은 사슬에 버튼 여덟 개짜리 자물쇠가 걸려 있다. 버튼마다 와인 이름이 새겨져 있다.",
          labels: GATE_LABELS,
          answer: GATE_ANSWER,
          tone: "steel",
          onOpen: () => ctx.set("chainOff"),
          success: "철컥! 자물쇠가 열리고 쇠사슬이 와르르 바닥에 떨어졌다. 이제 열쇠 구멍이 보인다.",
          fail: "덜컥… 사슬이 꿈쩍도 하지 않는다.",
        });
      }
      if (ctx.selected() === "gateKey") {
        ctx.consume("gateKey");
        ctx.set("gateOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("gateKey")) return ctx.say("인벤토리에서 쇠창살 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("사슬은 풀렸지만 문에 커다란 열쇠 구멍이 남아 있다.");
    },
    niche(ctx) {
      if (ctx.flag("matchesTaken")) return ctx.say("벽 감실은 비어 있다. 촛농 자국만 남았다.");
      ctx.set("matchesTaken");
      ctx.give("matches");
      ctx.say("🔥 벽 감실에서 눅눅한 성냥갑을 찾았다!");
    },
    stairs(ctx) {
      ctx.play("step");
      ctx.say("내려온 돌계단. 위쪽 철문은 등 뒤에서 굳게 닫혀버렸다.");
    },
    cobweb(ctx) {
      ctx.say("천장 구석에 거미줄이 겹겹이. 주인 거미가 꼼짝 않고 이쪽을 본다.");
    },
    ratHole(ctx) {
      ctx.say("쥐구멍 안에서 반짝이는 눈 두 개가 휙 사라졌다.");
    },

    /* 서쪽: 시음 탁자 */
    candleStub(ctx) {
      if (ctx.flag("candleTaken")) return ctx.say("탁자 위에 촛농 자국만 남아 있다.");
      ctx.set("candleTaken");
      ctx.give("candle");
      ctx.say("🕯️ 시음 탁자에서 몽당초를 집었다. 불은 꺼져 있다.");
    },
    decanter(ctx) {
      ctx.say("크리스털 디캔터. 바닥에 짙은 와인이 조금 남아 향이 여전히 진하다.");
    },
    glasses(ctx) {
      ctx.say("시음잔 두 개. 하나엔 붉은 자국이 남아 있다. 누군가 방금까지 여기 있었던 걸까?");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (!ctx.flag("keyTaken")) {
          ctx.set("keyTaken");
          ctx.give("gateKey");
          ctx.openModal(`<h3>서랍 속 양피지</h3>${PARCHMENT_HTML}`);
          return ctx.say("🗝️ 서랍에서 쇠창살 열쇠를 꺼냈다! 밑에 양피지 한 장이 깔려 있다.");
        }
        ctx.play("paper");
        ctx.openModal(`<h3>서랍 속 양피지</h3>${PARCHMENT_HTML}`);
        return ctx.say("서랍 속 양피지를 다시 읽었다.");
      }
      openLock(ctx, {
        id: "cellarDrawer",
        kind: "dial",
        title: "시음 탁자 서랍",
        desc: "서랍 손잡이에 색 바퀴 네 개짜리 자물쇠가 달려 있다. 바퀴마다 왁스 방울이 박혀 있다.",
        answer: DRAWER_CODE,
        alphabet: WAX_ALPHABET,
        colors: true,
        tone: "brass",
        onOpen: () => ctx.set("drawerOpen"),
        success: "찰칵! 서랍이 스르륵 미끄러져 나왔다.",
        fail: "색이 맞지 않는지 서랍이 꿈쩍도 하지 않는다.",
      });
    },

    /* 북쪽: 통 선반 */
    sconce(ctx) {
      if (ctx.flag("sconceLit")) return ctx.say("벽 촛대의 촛불이 통 선반을 은은하게 비춘다.");
      const sel = ctx.selected();
      if (sel === "litCandle") {
        ctx.consume("litCandle");
        ctx.set("sconceLit");
        ctx.play("select");
        ctx.effect("flash");
        return ctx.say("켜진 초를 벽 촛대에 꽂았다. 불빛이 번지자 통 마구리마다 분필 화살표가 떠올랐다!");
      }
      if (sel === "candle") return ctx.say("불이 꺼진 초를 꽂아봤자 어둡기만 하다. 먼저 불을 붙이자.");
      if (sel === "matches") return ctx.say("성냥을 그어봤자 금세 꺼진다. 오래 타는 게 필요하다.");
      ctx.say("녹슨 벽 촛대. 꽂혀 있던 초는 다 타고 없다. 통 선반 쪽이 유난히 어둡다.");
    },
    barrelRack(ctx) {
      if (!ctx.flag("sconceLit")) return ctx.say("통 열두 개가 누워 있는 선반. 너무 어두워서 마구리에 뭐가 그려졌는지 보이지 않는다.");
      ctx.openModal(`<h3>통 마구리의 분필 그림</h3>
        ${svg(`<rect width="420" height="300" fill="#24180f"/>${barrelEnds(60, 70, 100, 42, true)}
          <text x="210" y="290" font-size="15" text-anchor="middle" fill="#f4f0e4">포도에서 출발 → ✕ 에서 멈출 것</text>`, "0 0 420 300")}
        <p>통마다 분필 화살표가 하나씩. 한 통엔 포도송이가, 한 통엔 ✕ 가 그려져 있다.</p>`);
      ctx.say("촛불 아래 분필 그림이 또렷하다. 화살표가 가리키는 통으로 옮겨 가 보자.");
    },
    bigCask(ctx) {
      if (ctx.flag("caskOpen")) {
        if (ctx.flag("corkscrewTaken")) return ctx.say("큰 오크통 속은 텅 비었다. 시큼한 냄새만 난다.");
        ctx.set("corkscrewTaken");
        ctx.give("corkscrew");
        return ctx.say("🌀 오크통 덮개 안에서 코르크스크루를 꺼냈다!");
      }
      openLock(ctx, {
        id: "cellarCask",
        kind: "direction",
        title: "큰 오크통 쇠 덮개",
        desc: "마구리 한가운데 쇠 덮개가 방향 자물쇠로 잠겨 있다. 덮개에 새겨진 글: 「길을 아는 자만 통 속을 맛보리라」",
        answer: CASK_CODE,
        tone: "black",
        onOpen: () => ctx.set("caskOpen"),
        success: "철컥! 쇠 덮개가 삐걱이며 열렸다.",
        fail: "덜컥… 덮개가 열리지 않는다. 길을 잘못 든 모양이다.",
      });
    },
    drip(ctx) {
      ctx.play("water");
      ctx.say("천장 틈에서 똑, 똑 물방울이 떨어져 웅덩이를 만든다. 차갑고 쇠 맛이 난다.");
    },

    /* 동쪽: 와인 랙 */
    wineRack(ctx) {
      ctx.openModal(`<h3>와인 랙</h3>
        ${svg(rackCards(ctx.state), "0 0 610 350")}
        <p>병목마다 왁스 봉인이, 칸마다 라벨이 붙어 있다. 금 간 봉인도 몇 개 보인다.</p>`);
      ctx.say("병 여덟 칸짜리 와인 랙. 라벨과 봉인을 하나하나 살펴보았다.");
    },
    dustyBottle(ctx) {
      if (ctx.flag("bottleTaken")) return;
      ctx.set("bottleTaken");
      ctx.give("dustyBottle");
      ctx.say("🍾 비스듬히 튀어나온 먼지투성이 병을 뽑았다. 흔드니 안에서 사각사각 종이 소리가 난다!");
    },
    crate(ctx) {
      if (ctx.flag("crateOpen")) {
        if (!ctx.flag("cardTaken")) {
          ctx.set("cardTaken");
          ctx.give("tastingCard");
          ctx.openModal(`<h3>시음 카드</h3>${CARD_HTML}`);
          return ctx.say("📋 상자 속 짚더미에서 시음 카드를 찾았다!");
        }
        return ctx.say("상자 안엔 짚더미뿐이다.");
      }
      openLock(ctx, {
        id: "cellarCrate",
        kind: "dial",
        title: "와인 상자",
        desc: "뚜껑에 인두로 지진 글씨: 「주인의 해」. 숫자 바퀴 네 개짜리 자물쇠.",
        answer: VINTAGE,
        tone: "brass",
        onOpen: () => ctx.set("crateOpen"),
        success: "찰칵! 와인 상자 뚜껑이 들썩 열렸다.",
        fail: "덜컥… 그 해가 아닌가 보다.",
      });
    },
    winePress(ctx) {
      ctx.play("gear");
      ctx.say("포도 압착기. 나사를 돌려보니 끼익 — 바닥에 말라붙은 보랏빛 얼룩이 보인다.");
    },
  },

  combine: {
    "candle+matches"(ctx) {
      ctx.consume("candle");
      ctx.consume("matches");
      ctx.give("litCandle");
      ctx.say("🪔 눅눅한 성냥을 세 번 그은 끝에 몽당초에 불이 붙었다!");
    },
    "corkscrew+dustyBottle"(ctx) {
      ctx.consume("corkscrew");
      ctx.consume("dustyBottle");
      ctx.set("noteFound");
      ctx.give("bottleNote");
      ctx.play("paper");
      ctx.openModal(`<h3>병 속 쪽지</h3>${NOTE_HTML}`);
      ctx.say("📜 뽁! 코르크를 뽑자 와인 대신 돌돌 말린 쪽지가 나왔다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.matchesTaken)
      return [
        "어두운 곳에서 제일 먼저 필요한 건 불이야. 문 근처 벽을 잘 봐.",
        "남쪽 쇠창살 문 오른쪽, 벽에 움푹 파인 감실 안에 뭔가 놓여 있어.",
        "남쪽 벽 감실을 눌러서 성냥갑을 챙겨.",
      ];
    if (!f.candleTaken)
      return [
        "성냥만으론 금방 꺼져. 오래 타는 게 필요하지 않아?",
        "서쪽 시음 탁자 위, 디캔터 옆에 작은 초가 있어.",
        "서쪽 시음 탁자 왼쪽의 몽당초를 눌러서 가져가.",
      ];
    if (!f.sconceLit && !has("litCandle"))
      return [
        "가진 물건 두 개를 합쳐 봐.",
        "성냥갑으로 몽당초에 불을 붙일 수 있어. 아이템을 든 채 다른 아이템을 누르면 돼.",
        "인벤토리에서 성냥갑을 선택하고 몽당초를 눌러. 켜진 초가 생겨.",
      ];
    if (!f.sconceLit)
      return [
        "켜진 초를 꽂아 둘 자리가 어딘가 있어. 유난히 어두운 벽이 있지?",
        "북쪽 통 선반 옆에 초가 다 타 버린 녹슨 벽 촛대가 있어.",
        "켜진 초를 선택하고 북쪽 벽 촛대를 눌러. 통 마구리에 그림이 떠오를 거야.",
      ];
    if (!f.caskOpen)
      return [
        "불이 켜졌으니 북쪽 통 선반의 마구리를 들여다봐. 길이 하나 그려져 있어.",
        "포도가 그려진 통(맨 아래 줄 왼쪽)에서 출발해 화살표가 가리키는 통으로 옮겨 가. ✕ 에서 멈추고, 지나온 화살표를 순서대로 큰 오크통 방향 자물쇠에 넣어.",
        "큰 오크통 방향 자물쇠는 → ↑ ↑ → ↓ → 야.",
      ];
    if (!f.corkscrewTaken)
      return [
        "방금 연 곳을 그냥 지나치지 마.",
        "큰 오크통 쇠 덮개 안에 도구가 하나 들어 있어.",
        "북쪽 큰 오크통을 다시 눌러서 코르크스크루를 꺼내.",
      ];
    if (!f.bottleTaken)
      return [
        "와인 랙을 보면 혼자 어긋나 있는 병이 하나 있어.",
        "동쪽 와인 랙 아래 줄, 먼지를 뒤집어쓰고 비스듬히 튀어나온 병이야.",
        "동쪽 와인 랙의 먼지 쌓인 병(몽블랑)을 눌러서 뽑아.",
      ];
    if (!f.noteFound)
      return [
        "병을 흔들면 종이 소리가 나지? 열 도구도 이미 가졌어.",
        "코르크스크루로 먼지 쌓인 병의 마개를 따면 돼.",
        "코르크스크루를 선택하고 인벤토리의 먼지 쌓인 병을 눌러. 쪽지가 나와.",
      ];
    if (!f.crateOpen)
      return [
        "쪽지에 적힌 내 생일 와인의 세 조건을 와인 랙 라벨과 맞춰 봐. 동쪽 와인 상자는 「주인의 해」를 원해.",
        "레드 + 봉인이 멀쩡한 병은 루나(1887)와 로사(1911)뿐이야. 같은 해 형제 병이 보르도산인 건 어느 쪽일까? 1887의 형제 엘리제는 부르고뉴야.",
        "생일 와인은 로사, 해는 1911. 동쪽 와인 상자 다이얼에 1911을 넣어.",
      ];
    if (!f.cardTaken)
      return [
        "열린 상자 안을 확인해 봐.",
        "와인 상자 짚더미 속에 카드가 하나 있어.",
        "동쪽 와인 상자를 다시 눌러서 시음 카드를 꺼내.",
      ];
    if (!f.drawerOpen)
      return [
        "시음 카드가 말하길 「봉인의 빛깔부터 눈에 담을 것」. 서쪽 탁자 서랍은 색 자물쇠야.",
        "카드의 순서(엘리제 → 루나 → 로사 → 노아르)대로 와인 랙에서 각 병의 왁스 봉인 색을 찾아 서랍 색 바퀴에 맞춰.",
        "서쪽 탁자 서랍 색 자물쇠는 노랑 · 빨강 · 보라 · 검정이야.",
      ];
    if (!f.keyTaken)
      return [
        "열린 서랍 안을 봐.",
        "서랍 속에 열쇠와 양피지가 같이 들어 있어.",
        "서쪽 탁자 서랍을 다시 눌러서 쇠창살 열쇠와 양피지를 챙겨.",
      ];
    if (!f.chainOff)
      return [
        "양피지를 다시 읽어 봐. 쇠사슬 자물쇠는 「마개가 열린 병」의 이름만 기억해.",
        "와인 랙에서 봉인에 금이 간 병들, 그리고 네가 오늘 직접 코르크를 딴 병까지 전부 눌러. 닫힌 병은 누르면 안 돼.",
        "남쪽 쇠사슬 버튼 자물쇠에서 솔레 · 노아르 · 몽블랑 · 아우룸 네 개를 눌러.",
      ];
    return [
      "사슬은 풀렸어. 이제 문에 남은 건 열쇠 구멍뿐이지.",
      "서랍에서 찾은 쇠창살 열쇠를 써.",
      "쇠창살 열쇠를 선택하고 남쪽 쇠창살 문을 눌러!",
    ];
  },
  meta: {
    difficulty: 3,
    fear: 3,
    minutes: 16,
    lockRatio: 65,
    tagline: "촛불 하나에 기대 걷는 축축한 지하 저장고",
  },
};
