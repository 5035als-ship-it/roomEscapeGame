import type { GameState, Room } from "../engine/types";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { toAlchemy } from "./story";
import { finish, objects, sceneDefs, shade, type Look } from "../engine/scenery";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 금속 표: 행성 기호 ↔ 금속 ↔ 행성 ↔ 요일 ↔ 원소 번호 ↔ 약병 색 (요일 순서) */
export const PLANETS = [
  { sym: "☉", metal: "금", planet: "태양", day: "일", no: 79, color: "Y" },
  { sym: "☽", metal: "은", planet: "달", day: "월", no: 47, color: "W" },
  { sym: "♂", metal: "철", planet: "화성", day: "화", no: 26, color: "R" },
  { sym: "☿", metal: "수은", planet: "수성", day: "수", no: 80, color: "B" },
  { sym: "♃", metal: "주석", planet: "목성", day: "목", no: 50, color: "P" },
  { sym: "♀", metal: "구리", planet: "금성", day: "금", no: 29, color: "G" },
  { sym: "♄", metal: "납", planet: "토성", day: "토", no: 82, color: "K" },
];
export type Planet = (typeof PLANETS)[number];
const bySym = (sym: string) => PLANETS.find((p) => p.sym === sym)!;
const byDay = (day: string) => PLANETS.find((p) => p.day === day)!;
const byMetal = (metal: string) => PLANETS.find((p) => p.metal === metal)!;

/** 약 찬장 기호 자물쇠 바퀴 (연금술 전통 순서). 선반 약병도 이 순서로 놓여 있다 */
export const SYMBOLS = ["☉", "☽", "☿", "♀", "♂", "♃", "♄"];

/** 서쪽 실험 달력: ①②③④ 가 표시된 요일 (실험한 순서) */
export const CAL_ORDER = ["화", "금", "월", "토"];
/** 약 찬장 자물쇠 = 실험한 요일의 행성 기호를 순서대로 → ♂♀☽♄ */
export const CABINET_CODE = CAL_ORDER.map((d) => byDay(d).sym);

/** 두 약병을 섞은 결과 색. code 는 색 자물쇠 기호 (섞어서 나올 수 없는 탁한 색이면 null) */
export function mix(a: string, b: string): { code: string | null; name: string; hex: string } {
  const ca = bySym(a).color;
  const cb = bySym(b).color;
  if (ca === cb) return { code: ca, name: LOCK_COLORS[ca][0], hex: LOCK_COLORS[ca][1] };
  const pair = [ca, cb].sort().join("");
  const pure: Record<string, string> = { RY: "O", BY: "G", BR: "P" };
  if (pure[pair]) return { code: pure[pair], name: LOCK_COLORS[pure[pair]][0], hex: LOCK_COLORS[pure[pair]][1] };
  if (pair.includes("K")) return { code: null, name: "새까맣게 탁한 색", hex: "#1c1a18" };
  if (pair.includes("W")) {
    const other = ca === "W" ? cb : ca;
    return { code: null, name: `옅은 ${LOCK_COLORS[other][0]}`, hex: LOCK_COLORS[other][1] + "88" };
  }
  return { code: null, name: "탁한 흙빛", hex: "#6b4a2b" };
}

/** 마법책의 세 가지 마법 약 만드는 법 (작업대 서랍 = 그 빛깔 순서) */
export const RECIPE: [string, string][] = [
  ["♂", "☉"],
  ["☿", "☉"],
  ["♂", "☿"],
];
export const DRAWER_ALPHABET = ["R", "O", "Y", "G", "B", "P", "W", "K"];
/** → 주황 · 초록 · 보라 = "OGP" */
export const DRAWER_CODE = RECIPE.map(([a, b]) => mix(a, b).code!);

/** 숨은 글씨 종이: 저울추 상자 번호 = 이 금속들의 원소 번호 → 29-80-82 */
export const BOX_METALS = ["구리", "수은", "납"];
export const BOX_CODE = BOX_METALS.map((m) => String(byMetal(m).no)).join("");

/** 작업대 서랍 속 덩어리 세 개 (기호만 찍혀 있다) 와 무게(g) */
export const INGOTS = [
  { sym: "♂", w: 17 },
  { sym: "♀", w: 26 },
  { sym: "♄", w: 33 },
];
/** 저울추 상자의 저울추 (g) */
export const WEIGHTS = [1, 2, 5, 10, 20];
/** 해골 속 쪽지: 금고 = 납 → 철 → 구리 의 무게, 오른쪽·왼쪽·오른쪽 → ⟳33 ⟲17 ⟳26 (다이얼이 0을 넘어가지 않는 순서) */
export const SAFE_METALS = ["납", "철", "구리"];
export const SAFE_CODE: ["R" | "L", number][] = SAFE_METALS.map((m, i) => [
  i % 2 ? "L" : "R",
  INGOTS.find((g) => g.sym === byMetal(m).sym)!.w,
]);

const colorOf = (sym: string) => LOCK_COLORS[bySym(sym).color];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/** 이끼 낀 돌벽 + 판석 바닥 + 떠도는 초록 연기 */
const LOOK: Look = { light: "#9dffb0", lightPower: 0.18, edge: "#020602", edgePower: 0.6, tagBg: "#0a140a", tagFg: "#e2f6da" };

function wall(label: string, inner: string) {
  const stones = Array.from({ length: 10 }, (_, row) =>
    Array.from({ length: 9 }, (_, c) => {
      const x = c * 96 - (row % 2) * 48;
      const shade = 0.45 + ((row * 5 + c * 7) % 6) * 0.07;
      return `<rect x="${x + 2}" y="${row * 40 + 2}" width="92" height="36" rx="5" fill="#3a4636" opacity="${shade}"/>`;
    }).join("")
  ).join("");
  const tiles = Array.from({ length: 9 }, (_, i) => `<line x1="${i * 100}" y1="400" x2="${i * 100 - 60 + i * 15}" y2="500" stroke="#141a13" stroke-width="2"/>`).join("");
  const smoke = [120, 330, 560, 720].map((x, i) => `<ellipse cx="${x}" cy="${60 + (i % 2) * 30}" rx="${90 + i * 10}" ry="22" fill="#7dff9a" opacity="0.07"/>`).join("");
  return svg(`${sceneDefs("al", LOOK)}
    <rect width="800" height="400" fill="#1d241b"/>${stones}
    <rect y="400" width="800" height="100" fill="#2a2a24"/>${tiles}
    <line x1="0" y1="450" x2="800" y2="450" stroke="#141a13" stroke-width="2"/>
    <rect y="394" width="800" height="10" fill="#10140f"/>
    ${smoke}
    ${shade("al")}${objects("al", inner)}${finish("al", label, LOOK)}`);
}

/** 둥근 유리병 하나 */
function flask(cx: number, cy: number, r: number, fill: string) {
  return `<rect x="${cx - r * 0.25}" y="${cy - r * 2}" width="${r * 0.5}" height="${r * 1.3}" fill="#bfe3d0" opacity="0.5" stroke="#dff" stroke-width="1"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#bfe3d0" opacity="0.35" stroke="#dff" stroke-width="1.5"/>
    <path d="M${cx - r * 0.92} ${cy + r * 0.3} A ${r} ${r} 0 0 0 ${cx + r * 0.92} ${cy + r * 0.3} Z" fill="${fill}" opacity="0.85"/>`;
}

/** 금속 덩어리 (사다리꼴 + 찍힌 기호) */
function ingot(x: number, y: number, sym: string, w = 34) {
  return `<polygon points="${x},${y + 14} ${x + w},${y + 14} ${x + w - 6},${y} ${x + 6},${y}" fill="#9a958a" stroke="#3a3a34" stroke-width="1.5"/>
    <text x="${x + w / 2}" y="${y + 12}" font-size="11" text-anchor="middle" fill="#2a2a24">${sym}</text>`;
}

/** 저울추 몇 개 */
function weightSet(x: number, y: number) {
  return [8, 10, 12, 14, 16]
    .map((h, i) => `<rect x="${x + i * 12}" y="${y - h}" width="9" height="${h}" rx="2" fill="#c99a48" stroke="#6b4a14"/>`)
    .join("");
}

/** 금속 표 (장면 그림과 모달 모두) */
function chartTable(small: boolean) {
  const head = ["기호", "금속", "행성", "요일", "번호"];
  if (small) {
    const cols = [92, 142, 192, 240, 288];
    return `${head.map((h, i) => `<text x="${cols[i]}" y="160" font-size="12" text-anchor="middle" fill="#7a5a24" font-weight="bold">${h}</text>`).join("")}
      <path d="M72 166H308" stroke="#6b4a14" stroke-width="1.5"/>
      ${PLANETS.map((p, i) => [p.sym, p.metal, p.planet, p.day, p.no]
        .map((v, c) => `<text x="${cols[c]}" y="${186 + i * 25}" font-size="${c ? 14 : 18}" text-anchor="middle" fill="#3b2a1a">${v}</text>`).join("")).join("")}`;
  }
  return `<table style="width:100%;border-collapse:collapse;text-align:center;font-size:1.05em">
    <tr>${head.map((h) => `<th style="border-bottom:2px solid #6b4a14;padding:4px">${h}</th>`).join("")}</tr>
    ${PLANETS.map(
      (p) => `<tr><td style="font-size:1.5em">${p.sym}</td><td>${p.metal}</td><td>${p.planet}</td><td>${p.day}요일</td><td>${p.no}</td></tr>`
    ).join("")}
  </table>`;
}

/** 실험 달력 */
function calendarSvg(x: number, y: number, w: number) {
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  const cw = w / 7;
  return days
    .map((d, i) => {
      const mark = CAL_ORDER.indexOf(d);
      return `<text x="${x + cw * (i + 0.5)}" y="${y}" font-size="13" text-anchor="middle" fill="#3b2a1a">${d}</text>
        <rect x="${x + cw * i + 2}" y="${y + 8}" width="${cw - 4}" height="${cw}" fill="none" stroke="#6b4a14" stroke-width="1"/>
        ${mark >= 0 ? `<circle cx="${x + cw * (i + 0.5)}" cy="${y + 8 + cw / 2}" r="${cw * 0.32}" fill="none" stroke="#8a2a2a" stroke-width="2"/>
          <text x="${x + cw * (i + 0.5)}" y="${y + 13 + cw / 2}" font-size="13" text-anchor="middle" fill="#8a2a2a" font-weight="bold">${mark + 1}</text>` : ""}`;
    })
    .join("");
}

/** 천칭 그림 (모달용). left: 왼쪽 덩어리 무게, right: 오른쪽 저울추 합 */
function balanceSvg(leftSym: string | null, left: number, rightWeights: number[]) {
  const right = rightWeights.reduce((a, b) => a + b, 0);
  const diff = left - right;
  const deg = -Math.max(-14, Math.min(14, diff * 0.9)); // 무거운 쪽이 내려간다
  const a = (deg * Math.PI) / 180;
  const L = 120;
  const px = 190, py = 60;
  const lx = px - L * Math.cos(a), ly = py - L * Math.sin(a);
  const rx = px + L * Math.cos(a), ry = py + L * Math.sin(a);
  const pan = (x: number, y: number, content: string) => `
    <line x1="${x}" y1="${y}" x2="${x - 36}" y2="${y + 70}" stroke="#c99a48" stroke-width="1.5"/>
    <line x1="${x}" y1="${y}" x2="${x + 36}" y2="${y + 70}" stroke="#c99a48" stroke-width="1.5"/>
    <path d="M${x - 44} ${y + 70} Q ${x} ${y + 92} ${x + 44} ${y + 70} Z" fill="#b8893a" stroke="#6b4a14" stroke-width="2"/>
    ${content}`;
  const leftContent = leftSym ? ingot(lx - 22, ly + 52, leftSym, 44) : "";
  const rightContent = rightWeights
    .map((w, i) => {
      const h = 8 + Math.log2(w + 1) * 5;
      return `<rect x="${rx - 38 + i * 16}" y="${ry + 68 - h}" width="13" height="${h}" rx="2" fill="#c99a48" stroke="#6b4a14"/>
        <text x="${rx - 31.5 + i * 16}" y="${ry + 64 - h}" font-size="9" text-anchor="middle" fill="#f1e6d2">${w}</text>`;
    })
    .join("");
  return svg(
    `<rect x="170" y="220" width="40" height="12" rx="3" fill="#6b4a14"/>
     <rect x="186" y="60" width="8" height="162" fill="#8a6a2a"/>
     <line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#d9b45a" stroke-width="7" stroke-linecap="round"/>
     <circle cx="${px}" cy="${py}" r="9" fill="#e0b354" stroke="#6b4a14" stroke-width="2"/>
     <polygon points="${px - 5},${py + 4} ${px + 5},${py + 4} ${px},${py + 34}" fill="#e0b354" transform="rotate(${deg} ${px} ${py})"/>
     ${pan(lx, ly, leftContent)}${pan(rx, ry, rightContent)}`,
    "0 0 380 240"
  );
}

/* ───────────────────────── 장면 ───────────────────────── */

function southScene(s: GameState) {
  const f = s.flags;
  const arch = "M330 400 L330 215 Q330 150 400 150 Q470 150 470 215 L470 400 Z";
  const door = f.doorOpen
    ? `<path d="${arch}" fill="#0c1a20"/>
       <ellipse cx="400" cy="380" rx="60" ry="14" fill="#3a8aa0" opacity="0.4"/>
       <path d="M350 400 L 370 300 L 430 300 L 450 400 Z" fill="#14262c"/>
       <circle cx="400" cy="250" r="18" fill="#d0443c" opacity="0.9"/>`
    : `<path d="${arch}" fill="#3a2a1c" stroke="#120c08" stroke-width="4"/>
       ${[200, 290, 370].map((y) => `<rect x="332" y="${y}" width="136" height="10" fill="#2a2a2a"/>`).join("")}
       <circle cx="400" cy="250" r="26" fill="#2a2a2a" stroke="#c99a48" stroke-width="3"/>
       <circle cx="400" cy="250" r="16" fill="#111"/>
       <text x="400" y="257" font-size="18" text-anchor="middle" fill="#c99a48">☉</text>
       <circle cx="455" cy="315" r="7" fill="#c99a48"/>`;
  return wall("남쪽 · 문", `
    <path d="M320 400 L320 212 Q320 138 400 138 Q480 138 480 212 L480 400" fill="none" stroke="#596455" stroke-width="12"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="grimoire">
      <rect x="165" y="250" width="20" height="148" fill="#3a2414"/>
      <rect x="130" y="388" width="90" height="12" rx="3" fill="#3a2414"/>
      <polygon points="110,255 240,255 228,228 122,228" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
      <path d="M124 230 Q 150 214 175 226 L 175 250 Q 150 240 124 252 Z" fill="#e8dcbc" stroke="#6b4a14"/>
      <path d="M175 226 Q 200 214 226 230 L 226 252 Q 200 240 175 250 Z" fill="#efe3c6" stroke="#6b4a14"/>
      <text x="149" y="232" font-size="11" text-anchor="middle" fill="#3b6b3a">♂☉</text>
      <text x="149" y="243" font-size="11" text-anchor="middle" fill="#3b6b3a">☿☉</text>
      <text x="198" y="237" font-size="11" text-anchor="middle" fill="#3b6b3a">♂☿</text>
      ${f.parchmentTaken ? "" : `<rect x="214" y="220" width="22" height="30" fill="#f6eed6" stroke="#b8a070" transform="rotate(14 225 235)"/>`}
    </g>
    <g data-hotspot="skull">
      <rect x="560" y="300" width="100" height="12" rx="3" fill="#3a2414"/>
      <rect x="570" y="312" width="10" height="86" fill="#2a1a10"/><rect x="640" y="312" width="10" height="86" fill="#2a1a10"/>
      <ellipse cx="610" cy="262" rx="28" ry="26" fill="#e6dcc2" stroke="#7a6a4a" stroke-width="2"/>
      <ellipse cx="600" cy="262" rx="7" ry="8" fill="#1a1a14"/><ellipse cx="620" cy="262" rx="7" ry="8" fill="#1a1a14"/>
      <circle cx="600" cy="263" r="2.5" fill="#7dff9a"/><circle cx="620" cy="263" r="2.5" fill="#7dff9a"/>
      <polygon points="610,270 606,278 614,278" fill="#2a2a20"/>
      <rect x="596" y="${f.skullRead ? 292 : 282}" width="28" height="12" rx="4" fill="#e0d6bc" stroke="#7a6a4a"/>
      ${f.skullRead ? `<rect x="604" y="283" width="14" height="9" fill="#f6eed6"/>` : ""}
      <rect x="634" y="276" width="8" height="24" fill="#efe6d2"/><ellipse cx="638" cy="270" rx="4" ry="7" fill="#9dff8a"/>
    </g>
    <g data-hotspot="robe">
      <circle cx="725" cy="108" r="6" fill="#c99a48"/>
      <path d="M725 112 L 690 140 L 680 340 L 770 340 L 760 140 Z" fill="#2d3e5a" stroke="#141c2a" stroke-width="3"/>
      <text x="725" y="230" font-size="22" text-anchor="middle" fill="#e0b354" opacity="0.8">☽</text>
    </g>
  `);
}

function westScene(s: GameState) {
  const f = s.flags;
  const tilt = ((f.weightsPlaced ? 1 : 0) - (f.ingotsPlaced ? 1 : 0)) * 8;
  const a = (tilt * Math.PI) / 180;
  const px = 346, py = 205, L = 72; // 추 상자(455부터)에 오른쪽 접시의 추가 가리지 않는 자리
  const lx = px - L * Math.cos(a), ly = py - L * Math.sin(a);
  const rx = px + L * Math.cos(a), ry = py + L * Math.sin(a);
  const panAt = (x: number, y: number) => `<line x1="${x}" y1="${y}" x2="${x - 20}" y2="${y + 50}" stroke="#c99a48"/><line x1="${x}" y1="${y}" x2="${x + 20}" y2="${y + 50}" stroke="#c99a48"/>
    <path d="M${x - 26} ${y + 50} Q ${x} ${y + 64} ${x + 26} ${y + 50} Z" fill="#b8893a" stroke="#6b4a14"/>`;
  const safeDoor = f.safeOpen
    ? `<rect x="575" y="185" width="150" height="200" fill="#121416"/>
       <rect x="575" y="280" width="150" height="6" fill="#3a3d44"/>
       ${f.stoneTaken ? "" : `<circle cx="650" cy="262" r="26" fill="#ff6a5a" opacity="0.2"/><polygon points="636,272 650,244 664,272 650,282" fill="#d0443c" stroke="#7a1a1a" stroke-width="2"/>`}
       <polygon points="725,180 790,160 790,410 725,390" fill="#4a4e56" stroke="#22252a" stroke-width="3"/>
       <circle cx="760" cy="285" r="16" fill="#2b2d31" stroke="#8a8f99" stroke-width="2"/>`
    : `<rect x="575" y="185" width="150" height="200" rx="4" fill="#4a4e56" stroke="#22252a" stroke-width="3"/>
       <circle cx="650" cy="275" r="34" fill="#2b2d31" stroke="#8a8f99" stroke-width="4"/>
       ${Array.from({ length: 20 }, (_, i) => {
         const t = (i / 20) * Math.PI * 2;
         return `<line x1="${650 + Math.sin(t) * 26}" y1="${275 - Math.cos(t) * 26}" x2="${650 + Math.sin(t) * 32}" y2="${275 - Math.cos(t) * 32}" stroke="#e8dcc0" stroke-width="1.5"/>`;
       }).join("")}
       <circle cx="650" cy="275" r="11" fill="#55595f"/>
       <rect x="690" y="320" width="22" height="6" rx="3" fill="#8a8f99"/>`;
  return wall("서쪽 · 금고와 저울", `
    <g data-hotspot="calendar">
      <rect x="60" y="70" width="190" height="170" fill="#efe3c6" stroke="#6b4a14" stroke-width="4"/>
      <text x="155" y="96" font-size="15" text-anchor="middle" fill="#3b2a1a" font-weight="bold">실험 기록 · 지난 주</text>
      ${calendarSvg(72, 120, 166)}
      <text x="155" y="222" font-size="11" text-anchor="middle" fill="#6b4a14">숫자 = 실험한 순서</text>
    </g>
    <rect x="250" y="296" width="290" height="14" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
    <rect x="262" y="310" width="12" height="88" fill="#3a2414"/><rect x="516" y="310" width="12" height="88" fill="#3a2414"/>
    <g data-hotspot="scale">
      <rect x="${px - 32}" y="286" width="64" height="10" rx="3" fill="#6b4a14"/>
      <rect x="${px - 4}" y="205" width="8" height="82" fill="#8a6a2a"/>
      <line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#d9b45a" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${px}" cy="${py}" r="6" fill="#e0b354"/>
      ${panAt(lx, ly)}${panAt(rx, ry)}
      ${f.ingotsPlaced ? ingot(lx - 17, ly + 38, "♂♀♄") : ""}
      ${f.weightsPlaced ? weightSet(rx - 28, ry + 52) : ""}
    </g>
    <g data-hotspot="weightBox">
      <rect x="455" y="262" width="66" height="34" fill="#5a3422" stroke="#1e0f0b" stroke-width="2"/>
      ${f.boxOpen
        ? `<polygon points="455,262 521,262 516,230 460,230" fill="#6b3f28" stroke="#1e0f0b" stroke-width="2"/>
           ${f.weightsTaken ? "" : weightSet(460, 276)}`
        : `<rect x="455" y="252" width="66" height="10" fill="#6b3f28" stroke="#1e0f0b" stroke-width="2"/>
           <rect x="474" y="268" width="28" height="22" rx="2" fill="#222"/>
           ${Array.from({ length: 6 }, (_, i) => `<rect x="${477 + (i % 3) * 8}" y="${271 + Math.floor(i / 3) * 9}" width="6" height="6" fill="#9a9a9a"/>`).join("")}`}
    </g>
    <g data-hotspot="safe">
      <rect x="560" y="170" width="180" height="228" rx="6" fill="#33363c" stroke="#16181b" stroke-width="4"/>
      ${safeDoor}
      <rect x="570" y="390" width="24" height="10" fill="#16181b"/><rect x="706" y="390" width="24" height="10" fill="#16181b"/>
    </g>
    <g data-hotspot="owl">
      <ellipse cx="650" cy="140" rx="24" ry="30" fill="#7a5a3a"/>
      <circle cx="641" cy="132" r="8" fill="#f1e6d2"/><circle cx="659" cy="132" r="8" fill="#f1e6d2"/>
      <circle cx="638" cy="134" r="4" fill="#1a1410"/><circle cx="656" cy="134" r="4" fill="#1a1410"/>
      <polygon points="650,138 646,146 654,146" fill="#c99a48"/>
      <polygon points="630,114 636,104 640,116" fill="#7a5a3a"/><polygon points="670,114 664,104 660,116" fill="#7a5a3a"/>
    </g>
  `);
}

function northScene(s: GameState) {
  const f = s.flags;
  const drawer = f.drawerOpen
    ? `<polygon points="320,312 480,312 500,372 300,372" fill="#5a3422" stroke="#1e0f0b" stroke-width="2"/>
       <polygon points="310,330 490,330 494,342 306,342" fill="#1e0f0b"/>
       ${f.ingotsTaken ? "" : `${ingot(338, 322, "♂")}${ingot(383, 322, "♀")}${ingot(428, 322, "♄")}`}
       <rect x="300" y="372" width="200" height="22" fill="#6b3f28" stroke="#1e0f0b" stroke-width="2"/>`
    : `<rect x="320" y="318" width="160" height="56" fill="#6b3f28" stroke="#1e0f0b" stroke-width="2"/>
       <rect x="370" y="332" width="60" height="26" rx="4" fill="#b8893a"/>
       ${[0, 1, 2].map((i) => `<circle cx="${383 + i * 17}" cy="345" r="6" fill="#ddd" stroke="#6b4a14"/>`).join("")}`;
  return wall("북쪽 · 작업대", `
    <g data-hotspot="hood">
      <polygon points="300,130 500,130 450,40 350,40" fill="#3a3d36" stroke="#1a1c18" stroke-width="3"/>
      <rect x="370" y="0" width="60" height="42" fill="#2e302a"/>
      ${[0, 1, 2].map((i) => `<ellipse cx="${380 + i * 20}" cy="${150 + i * 12}" rx="${30 + i * 8}" ry="12" fill="#7dff9a" opacity="0.18"/>`).join("")}
    </g>
    <rect x="110" y="280" width="580" height="16" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
    <rect x="120" y="296" width="560" height="102" fill="#3a2414"/>
    <rect x="140" y="312" width="150" height="72" fill="none" stroke="#24160c" stroke-width="3"/>
    <rect x="510" y="312" width="150" height="72" fill="none" stroke="#24160c" stroke-width="3"/>
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="alembic">
      <circle cx="180" cy="248" r="30" fill="#bfe3d0" opacity="0.35" stroke="#dff" stroke-width="2"/>
      <path d="M152 258 A 30 30 0 0 0 208 258 Z" fill="#3f9e5a" opacity="0.8"/>
      <path d="M180 218 Q 190 190 215 192 L 270 230" stroke="#c99a48" stroke-width="6" fill="none"/>
      <circle cx="275" cy="258" r="18" fill="#bfe3d0" opacity="0.35" stroke="#dff" stroke-width="2"/>
      <circle cx="275" cy="${266}" r="4" fill="#7dff9a"/>
      <rect x="160" y="276" width="40" height="6" fill="#2a2a2a"/>
    </g>
    <g data-hotspot="flasks">
      <rect x="315" y="262" width="110" height="18" rx="3" fill="#2a2a2a"/>
      ${[0, 1, 2].map((i) => `<ellipse cx="${335 + i * 35}" cy="262" rx="8" ry="5" fill="#ff9a3a" opacity="0.7"/>`).join("")}
      ${flask(335, 238, 16, "#3f9e5a")}${flask(370, 232, 20, "#6fe08a")}${flask(405, 238, 16, "#2f7e4a")}
      ${[0, 1, 2, 3].map((i) => `<circle cx="${345 + i * 18}" cy="${190 - i * 9}" r="${3 + (i % 2)}" fill="#9dff8a" opacity="0.6"/>`).join("")}
    </g>
    <g data-hotspot="cauldron">
      <path d="M470 220 Q 470 282 530 282 Q 590 282 590 220 Z" fill="#26282a" stroke="#0e0f10" stroke-width="3"/>
      <ellipse cx="530" cy="220" rx="60" ry="12" fill="#1a1c1e" stroke="#0e0f10" stroke-width="3"/>
      <ellipse cx="530" cy="222" rx="52" ry="8" fill="#5a8a5a"/>
      <circle cx="515" cy="221" r="3" fill="#9dff8a"/><circle cx="545" cy="223" r="2" fill="#9dff8a"/>
    </g>
    <g data-hotspot="mortar">
      <path d="M612 256 Q 612 280 638 280 Q 664 280 664 256 Z" fill="#8a8a80" stroke="#3a3a34" stroke-width="2"/>
      <line x1="642" y1="262" x2="668" y2="226" stroke="#6a6a60" stroke-width="7" stroke-linecap="round"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const bottles = SYMBOLS.map((sym, i) => {
    const x = 368 + i * 34;
    const [, hex] = colorOf(sym);
    return `<g data-hotspot="bottle" data-i="${i}">
      <rect x="${x + 8}" y="186" width="10" height="14" fill="#d9e8e0" opacity="0.7"/>
      <rect x="${x + 7}" y="182" width="12" height="5" fill="#6b4a14"/>
      <rect x="${x}" y="200" width="26" height="36" rx="6" fill="${hex}" stroke="#0e140e" stroke-width="2" opacity="0.92"/>
      <rect x="${x + 4}" y="210" width="18" height="16" fill="#efe3c6"/>
      <text x="${x + 13}" y="223" font-size="13" text-anchor="middle" fill="#3b2a1a">${sym}</text>
    </g>`;
  }).join("");
  const cabinet = f.cabinetOpen
    ? `<rect x="360" y="270" width="240" height="122" fill="#160e08"/>
       ${f.reagentTaken ? "" : `<circle cx="480" cy="345" r="26" fill="#cfe8ff" opacity="0.15"/><rect x="468" y="322" width="24" height="44" rx="6" fill="#c8d0d8" stroke="#555"/><rect x="474" y="312" width="12" height="12" fill="#888"/>`}
       <polygon points="360,270 320,262 320,402 360,392" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
       <polygon points="600,270 640,262 640,402 600,392" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>`
    : `<rect x="360" y="270" width="120" height="122" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
       <rect x="480" y="270" width="120" height="122" fill="#4a2e1a" stroke="#1e120a" stroke-width="2"/>
       <rect x="378" y="286" width="84" height="90" fill="none" stroke="#2a1a0e" stroke-width="3"/>
       <rect x="498" y="286" width="84" height="90" fill="none" stroke="#2a1a0e" stroke-width="3"/>
       <rect x="446" y="314" width="68" height="34" rx="5" fill="#b8893a" stroke="#6b4a14" stroke-width="2"/>
       <text x="480" y="337" font-size="14" text-anchor="middle" fill="#1e0f0b">? ? ? ?</text>`;
  return wall("동쪽 · 약 찬장", `
    <g data-hotspot="crocodile">
      <line x1="140" y1="0" x2="140" y2="40" stroke="#555"/><line x1="280" y1="0" x2="280" y2="40" stroke="#555"/>
      <path d="M70 50 Q 120 34 200 42 L 300 44 Q 330 46 345 52 Q 320 60 300 58 L 200 62 Q 120 66 70 50 Z" fill="#4a5a3a" stroke="#1e2a16" stroke-width="2"/>
      ${[110, 150, 190, 230, 270].map((x) => `<line x1="${x}" y1="44" x2="${x}" y2="60" stroke="#2a3a22" stroke-width="2"/>`).join("")}
      <circle cx="318" cy="48" r="2.5" fill="#e9c845"/>
    </g>
    <g data-hotspot="chart">
      <rect x="60" y="110" width="260" height="250" fill="#efe3c6" stroke="#6b4a14" stroke-width="5"/>
      <text x="190" y="138" font-size="17" text-anchor="middle" fill="#3b2a1a" font-weight="bold">금속 표</text>
      ${chartTable(true)}
    </g>
    <rect x="350" y="100" width="260" height="170" fill="#2a1a0e" stroke="#1e120a" stroke-width="3"/>
    <rect x="350" y="236" width="260" height="8" fill="#5a3422"/>
    <rect x="350" y="150" width="260" height="6" fill="#5a3422"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="${372 + i * 46}" y="${126 - (i % 2) * 6}" width="22" height="${24 + (i % 2) * 6}" rx="4" fill="#3a4a3a" opacity="0.8"/>`).join("")}
    ${bottles}
    <g data-hotspot="cabinet">${cabinet}</g>
    <g data-hotspot="hourglass">
      <rect x="660" y="330" width="80" height="68" fill="#3a2414"/>
      <rect x="668" y="250" width="64" height="8" fill="#6b4a14"/><rect x="668" y="322" width="64" height="8" fill="#6b4a14"/>
      <path d="M676 258 L 724 258 L 702 290 L 724 322 L 676 322 L 698 290 Z" fill="#cfe8e0" opacity="0.4" stroke="#dff"/>
      <polygon points="684,262 716,262 700,284" fill="#e9c845" opacity="0.8"/>
      <polygon points="692,322 708,322 700,312" fill="#e9c845" opacity="0.8"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

const letter = (title: string, body: string) => `<h3>${title}</h3><div class="letter">${body}</div>`;

export const alchemy: Room = {
  id: "alchemy",
  title: "마법사의 실험실",
  intro: "초록 연기가 낮게 깔린 실험실. 유리병이 보글보글 끓고, 약병마다 낯선 별 기호가 붙어 있다. ◀ ▶ 로 둘러보자.",
  story: toAlchemy,
  startScene: "south",
  view3d: () => import("./alchemy3d").then((m) => m.createAlchemy3D()),
  winMessage: "마법의 돌을 해 모양 구멍에 끼우자 돌이 붉게 타오르며 문이 스르륵 열렸다. 문 너머에서 짠 바닷바람과 파도 소리가 밀려든다. 실험실을 빠져나왔다!",

  items: {
    parchment: { name: "빈 종이", icon: "📜", description: "마법책 사이에 끼어 있던 종이. 아무것도 안 적혀 있다… 정말일까?" },
    reagent: { name: "비밀 글씨 물약", icon: "🧪", description: "은빛으로 출렁이는 물약. 라벨: '숨은 글씨를 깨운다'." },
    secretNote: {
      name: "글씨가 나타난 종이",
      icon: "📜",
      description: "초록 글씨가 떠올랐다: 「저울추 상자는 구리 · 수은 · 납, 세 금속의 번호를 차례로 기억한다.」",
    },
    weights: { name: "금색 저울추", icon: "⚖️", description: "1g·2g·5g·10g·20g 짜리 금색 저울추 다섯 개." },
    ingots: { name: "금속 덩어리 세 개", icon: "🧱", description: "기호만 찍힌 작은 덩어리 셋: ♂ · ♀ · ♄. 무게가 서로 다르다." },
    stone: { name: "마법의 돌", icon: "🔴", description: "손바닥에서 따뜻하게 빛나는 붉은 돌. 문의 해 모양 구멍에 꼭 맞을 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 남쪽 ── */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "stone") {
        ctx.consume("stone");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("stone")) return ctx.say("가방에서 마법의 돌을 선택한 뒤 문을 눌러보자.");
      ctx.say("무거운 철문. 가운데에 ☉ 해 모양의 둥근 구멍이 파여 있다. 무언가를 끼워야 할 것 같다.");
    },
    grimoire(ctx) {
      ctx.play("paper");
      ctx.openModal(
        letter(
          "📕 마법사의 마법책",
          `<p><b>제7장 · 세 가지 마법 약</b></p>
           <p>첫째 마법 약은 <span style="font-size:1.3em">♂</span> 와 <span style="font-size:1.3em">☉</span> 를 한 솥에,<br/>
              둘째 마법 약은 <span style="font-size:1.3em">☿</span> 와 <span style="font-size:1.3em">☉</span> 를,<br/>
              셋째 마법 약은 <span style="font-size:1.3em">♂</span> 와 <span style="font-size:1.3em">☿</span> 를 섞는다.</p>
           <p>세 마법 약의 빛깔을 끓인 차례대로 — 그것이 작업대 서랍의 열쇠다.</p>
           <p style="opacity:.75">구석의 메모: 「기호는 동쪽 선반 약병에 붙은 별이다. 빛깔은 북쪽 솥에서 직접 섞어 볼 것.」</p>
           <p style="text-align:right">— 마법사 H</p>`
        )
      );
      if (!ctx.flag("parchmentTaken")) {
        ctx.set("parchmentTaken");
        ctx.give("parchment");
        return ctx.say("📜 책장 사이에서 빈 종이 한 장이 툭 떨어졌다!");
      }
      ctx.say("두꺼운 마법책. 마법 약 만드는 법이 적힌 장이 펼쳐져 있다.");
    },
    skull(ctx) {
      if (!ctx.flag("skullRead")) {
        ctx.set("skullRead");
        ctx.play("press");
        ctx.say("해골의 턱을 살짝 내리자 입 속에 접힌 쪽지가 보인다!");
      } else ctx.play("paper");
      ctx.openModal(
        letter(
          "💀 해골 입 속의 쪽지",
          `<p>금고는 세 금속의 <b>무게</b>를 기억한다.</p>
           <p style="font-size:1.2em;text-align:center">납(♄) → 철(♂) → 구리(♀)</p>
           <p style="text-align:center">⟳ 오른쪽 · ⟲ 왼쪽 · ⟳ 오른쪽</p>
           <p>무게마다 멈출 것.</p>`
        )
      );
    },
    robe(ctx) {
      ctx.say("별과 달이 수놓인 남색 망토. 주머니엔 마른 약초 부스러기뿐이다.");
    },

    /* ── 서쪽 ── */
    calendar(ctx) {
      ctx.play("paper");
      ctx.openModal(
        letter(
          "📅 실험 기록 · 지난 주",
          `${svg(calendarSvg(10, 24, 340), "0 0 360 90")}
           <p>약 찬장에서 약을 꺼낸 날마다 동그라미를 쳤다. 숫자는 실험한 순서.</p>
           <p style="opacity:.75">「약 찬장 자물쇠는 그날그날의 별을 기억하게 해두었다.」</p>`
        )
      );
      ctx.say("벽에 걸린 실험 달력. 요일 네 칸에 번호가 매겨져 있다.");
    },
    owl(ctx) {
      ctx.say("금고 위의 부엉이 인형. 유리 눈알이 저울 쪽을 노려보는 것 같다.");
    },
    weightBox(ctx) {
      if (ctx.flag("boxOpen")) {
        if (ctx.flag("weightsTaken")) return ctx.say("저울추 상자는 비어 있다. 구멍만 다섯 개 남았다.");
        ctx.set("weightsTaken");
        ctx.give("weights");
        return ctx.say("⚖️ 금색 저울추 다섯 개를 챙겼다!");
      }
      openLock(ctx, {
        id: "alchWeightBox",
        kind: "keypad",
        title: "저울추 상자 번호판",
        desc: "뚜껑에 작은 번호판이 달려 있다. 칸은 두 자리씩 세 묶음.",
        answer: BOX_CODE,
        mask: "__-__-__",
        tone: "steel",
        onOpen: () => ctx.set("boxOpen"),
        success: "삑! 저울추 상자 뚜껑이 톡 튀어 올랐다.",
        fail: "삐빅— 번호가 틀렸다.",
      });
    },
    scale(ctx) {
      const sel = ctx.selected();
      // 저울추와 덩어리를 둘 다 가졌으면 한 번에 늘어놓는다
      if ((sel === "weights" || sel === "ingots") && ctx.has("weights") && ctx.has("ingots")) {
        ctx.consume("weights");
        ctx.consume("ingots");
        ctx.set("weightsPlaced");
        ctx.set("ingotsPlaced");
        ctx.play("press");
        ctx.say("저울추와 덩어리를 저울 곁에 늘어놓았다. 저울을 다시 눌러 무게를 재 보자.");
        return;
      }
      if (sel === "weights") {
        ctx.consume("weights");
        ctx.set("weightsPlaced");
        ctx.play("press");
        ctx.say("저울추를 저울 옆 받침에 늘어놓았다. 이제 오른쪽 접시에 골라 올릴 수 있다.");
        return;
      }
      if (sel === "ingots") {
        ctx.consume("ingots");
        ctx.set("ingotsPlaced");
        ctx.play("press");
        ctx.say("덩어리 세 개를 저울 곁에 두었다. 왼쪽 접시에 하나씩 올려볼 수 있다.");
        return;
      }
      const w = ctx.flag("weightsPlaced");
      const g = ctx.flag("ingotsPlaced");
      if (!w && !g) {
        if (ctx.has("weights") || ctx.has("ingots")) return ctx.say("가방에서 저울에 올릴 것을 선택하고 저울을 눌러보자.");
        return ctx.say("반짝이는 양팔저울. 하지만 올릴 저울추도, 잴 물건도 없다.");
      }
      if (!g) return ctx.say(ctx.has("ingots") ? "덩어리를 선택하고 저울을 눌러보자." : "저울추는 준비됐다. 그런데 무엇의 무게를 재야 할까?");
      if (!w) return ctx.say(ctx.has("weights") ? "저울추를 선택하고 저울을 눌러보자." : "덩어리를 올릴 수는 있는데, 비교할 저울추가 없다.");

      let cur = 0;
      const on = new Set<number>();
      ctx.openModal(
        `<h3>⚖️ 양팔저울</h3>
         <p>왼쪽 접시에 덩어리를 하나 올리고, 오른쪽 접시에 저울추를 올려 균형을 맞춰보자.</p>
         <div style="display:flex;gap:8px;justify-content:center;margin:6px 0">${INGOTS.map(
           (x, i) => `<button type="button" data-g="${i}" style="font-size:1.2em">${x.sym} 덩어리</button>`
         ).join("")}</div>
         <div id="sc-view"></div>
         <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:6px">${WEIGHTS.map(
           (x, i) => `<button type="button" data-w="${i}">${x}g</button>`
         ).join("")}</div>
         <p id="sc-msg" class="small-note" style="text-align:center"></p>`,
        (root) => {
          const view = root.querySelector<HTMLElement>("#sc-view")!;
          const msg = root.querySelector<HTMLElement>("#sc-msg")!;
          const draw = () => {
            const ws = WEIGHTS.filter((_, i) => on.has(i));
            const left = INGOTS[cur].w;
            const sum = ws.reduce((a, b) => a + b, 0);
            view.innerHTML = balanceSvg(INGOTS[cur].sym, left, ws);
            msg.textContent =
              left === sum ? `⚖️ 딱 균형! 오른쪽 저울추 합: ${sum}g` : left > sum ? "왼쪽(덩어리)이 더 무겁다." : "오른쪽(저울추)이 더 무겁다.";
            // 잰 무게는 수첩처럼 적어 둔다 (외우지 않아도 되게)
            const log = (ctx.state.inputs.weighed ??= []);
            if (left === sum && !log.includes(String(cur))) {
              log.push(String(cur));
              ctx.say(`📝 ${INGOTS[cur].sym} 덩어리 = ${sum}g 이라고 적어 두었다.`);
            }
            const notes = INGOTS.map((x, i) => (log.includes(String(i)) ? `${x.sym}=${x.w}g` : "")).filter(Boolean);
            if (notes.length) msg.textContent += `  · 기록: ${notes.join(" · ")}`;
            root.querySelectorAll<HTMLElement>("[data-g]").forEach((b) => (b.style.outline = Number(b.dataset.g) === cur ? "3px solid #e0b354" : ""));
            root.querySelectorAll<HTMLElement>("[data-w]").forEach((b) => {
              const lit = on.has(Number(b.dataset.w));
              b.style.outline = lit ? "3px solid #e0b354" : "";
              b.style.background = lit ? "#e0b354" : "";
              b.style.color = lit ? "#1e0f0b" : "";
            });
          };
          root.querySelectorAll<HTMLElement>("[data-g]").forEach((b) =>
            b.addEventListener("click", () => {
              cur = Number(b.dataset.g);
              ctx.play("tap");
              draw();
            })
          );
          root.querySelectorAll<HTMLElement>("[data-w]").forEach((b) =>
            b.addEventListener("click", () => {
              const i = Number(b.dataset.w);
              if (on.has(i)) on.delete(i);
              else on.add(i);
              ctx.play("press");
              draw();
            })
          );
          draw();
        }
      );
      ctx.say("양팔저울. 덩어리마다 균형을 맞춰 무게를 알아내자.");
    },
    safe(ctx) {
      if (ctx.flag("safeOpen")) {
        if (ctx.flag("stoneTaken")) return ctx.say("금고 안은 텅 비었다. 바닥에 붉은 가루만 조금 남았다.");
        ctx.set("stoneTaken");
        ctx.give("stone");
        return ctx.say("🔴 금고 안에서 마법의 돌을 꺼냈다! 손바닥이 따뜻하다.");
      }
      openLock(ctx, {
        id: "alchSafe",
        kind: "rotary",
        title: "마법사의 금고",
        desc: "0부터 39까지 눈금이 새겨진 묵직한 다이얼. 세 번 멈춰야 열린다.",
        max: 40,
        answer: SAFE_CODE,
        tone: "black",
        onOpen: () => ctx.set("safeOpen"),
        success: "철컹! 묵직한 금고 문이 열렸다. 안에서 붉은 빛이 새어 나온다.",
        fail: "다이얼이 헛돈다. 순서나 숫자가 틀린 것 같다.",
      });
    },

    /* ── 북쪽 ── */
    hood(ctx) {
      ctx.play("water");
      ctx.say("연기를 빨아들이는 통. 초록 연기가 빨려 올라가지만, 반은 방 안에 그대로 맴돈다.");
    },
    alembic(ctx) {
      ctx.play("water");
      ctx.say("구불구불한 유리관 끝에서 초록 방울이 똑… 똑… 떨어진다. 냄새만 맡아도 머리가 핑 돈다.");
    },
    flasks(ctx) {
      ctx.play("water");
      ctx.say("작은 불꽃 위에서 유리병 셋이 보글보글 끓는다. 함부로 만지면 데겠다.");
    },
    mortar(ctx) {
      ctx.say("약 빻는 그릇에 갈다 만 은빛 가루가 남아 있다. 물고기 비늘 같은 냄새가 난다.");
    },
    cauldron(ctx) {
      const picks: string[] = [];
      ctx.openModal(
        `<div class="lk lk-kind-buttons lk-tone-black">
           <h3>🫕 실험용 솥</h3>
           <div class="lk-desc">선반 약병 중 <b>두 가지</b>를 골라 섞어 보자.<br/><small class="pc-only">키보드: 숫자 1~7 로 고르고 Enter 로 섞기</small></div>
           <div class="lk-body"><div class="lk-buttons">${SYMBOLS.map((s, i) => `<button type="button" data-p="${s}" aria-label="${i + 1}번 약병 ${s}"><span style="font-size:1.8rem">${s}</span></button>`).join("")}</div></div>
           <div class="cd-out" id="cd-out"></div>
           <div class="lk-row">
             <button type="button" class="primary lk-open" id="cd-mix">섞기</button>
             <button type="button" class="lk-small" id="cd-clear">솥 비우기</button>
           </div>
         </div>`,
        (root) => {
          const out = root.querySelector<HTMLElement>("#cd-out")!;
          const show = (extra = "") => {
            out.innerHTML = `${picks.length ? `<span class="cd-picks">${picks.join(" + ")}</span>` : `<span class="small-note">약병을 골라 보자</span>`}${extra}`;
            root.querySelectorAll<HTMLElement>("[data-p]").forEach((b) => {
              const on = picks.includes(b.dataset.p!);
              b.classList.toggle("on", on);
              b.setAttribute("aria-pressed", String(on));
            });
          };
          const toggle = (p: string) => {
            if (picks.includes(p)) picks.splice(picks.indexOf(p), 1);
            else {
              if (picks.length >= 2) picks.shift();
              picks.push(p);
            }
            ctx.play("tap");
            show();
          };
          root.querySelectorAll<HTMLElement>("[data-p]").forEach((b) => b.addEventListener("click", () => toggle(b.dataset.p!)));
          const mixBtn = root.querySelector<HTMLElement>("#cd-mix")!;
          const clearBtn = root.querySelector<HTMLElement>("#cd-clear")!;
          mixBtn.addEventListener("click", () => {
            if (picks.length < 2) {
              ctx.play("wrong");
              return show(`<span class="small-note">약병을 두 개 골라야 한다.</span>`);
            }
            const r = mix(picks[0], picks[1]);
            ctx.play("water");
            show(` = <span class="cd-swatch" style="background:${r.hex};box-shadow:0 0 18px ${r.hex}"></span> <b>${r.name}</b>`);
          });
          clearBtn.addEventListener("click", () => {
            picks.length = 0;
            ctx.play("select");
            show();
          });
          // PC 키보드: 1~7 고르기, Enter 섞기, Backspace 비우기
          const lk = root.querySelector<HTMLElement>(".lk")!;
          const keydown = (e: KeyboardEvent) => {
            if (!lk.isConnected) return document.removeEventListener("keydown", keydown);
            if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
            const n = Number(e.key);
            if (n >= 1 && n <= SYMBOLS.length) toggle(SYMBOLS[n - 1]);
            else if (e.key === "Enter" && !document.activeElement?.matches(".modal-box button:focus-visible")) mixBtn.click();
            else if (e.key === "Backspace") clearBtn.click();
            else return;
            e.preventDefault();
          };
          document.addEventListener("keydown", keydown);
          show();
        }
      );
      ctx.say("까만 쇠솥. 약을 섞어 보는 데 쓰는 것 같다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("ingotsTaken")) return ctx.say("서랍 안은 비어 있다.");
        ctx.set("ingotsTaken");
        ctx.give("ingots");
        return ctx.say("🧱 서랍 안에서 기호가 찍힌 금속 덩어리 세 개를 꺼냈다!");
      }
      openLock(ctx, {
        id: "alchDrawer",
        kind: "dial",
        colors: true,
        alphabet: DRAWER_ALPHABET,
        answer: DRAWER_CODE,
        title: "작업대 서랍",
        desc: "금색 판에 빈 색 구슬 세 칸. 구슬을 돌리면 빛깔이 바뀐다. 아래에 새긴 글: 「세 마법 약의 빛깔을 끓인 차례대로.」",
        tone: "brass",
        onOpen: () => ctx.set("drawerOpen"),
        success: "딸깍! 세 구슬이 차례로 빛나며 서랍이 미끄러져 나왔다.",
        fail: "구슬이 탁하게 흐려진다. 빛깔이 틀렸다.",
      });
    },

    /* ── 동쪽 ── */
    crocodile(ctx) {
      ctx.say("천장에 매달린 악어 인형. 마법사의 실험실엔 꼭 하나씩 있다더니…");
    },
    hourglass(ctx) {
      ctx.play("tap");
      ctx.say("모래시계다. 금빛 모래가 사르르 흘러내린다.");
    },
    chart(ctx) {
      ctx.play("paper");
      ctx.openModal(letter("📜 금속 표", `${chartTable(false)}<p style="opacity:.75;margin-top:8px">일곱 행성은 일곱 금속을, 그리고 일곱 요일을 다스린다.</p>`));
      ctx.say("행성 기호와 금속, 요일, 번호가 나란히 적힌 금속 표다.");
    },
    bottle(ctx) {
      const sym = SYMBOLS[Number(ctx.el.getAttribute("data-i"))] ?? SYMBOLS[0];
      ctx.play("tap");
      ctx.say(`${sym} 기호가 붙은 ${colorOf(sym)[0]} 약병. 마개가 꽉 닫혀 있다.`);
    },
    cabinet(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (ctx.flag("reagentTaken")) return ctx.say("약 찬장 안은 비어 있다.");
        ctx.set("reagentTaken");
        ctx.give("reagent");
        return ctx.say("🧪 약 찬장 안에서 은빛 물약을 꺼냈다! 라벨에 '숨은 글씨를 깨운다' 라고 적혀 있다.");
      }
      openLock(ctx, {
        id: "alchCabinet",
        kind: "dial",
        alphabet: SYMBOLS,
        answer: CABINET_CODE,
        title: "약 찬장 자물쇠",
        desc: "행성 기호가 새겨진 바퀴 네 개. 「실험한 날의 별을, 실험한 순서대로.」",
        tone: "brass",
        onOpen: () => ctx.set("cabinetOpen"),
        success: "찰칵! 약 찬장 문이 양쪽으로 열렸다.",
        fail: "별들이 맞지 않는다.",
      });
    },
  },

  combine: {
    "parchment+reagent"(ctx) {
      ctx.consume("parchment");
      ctx.consume("reagent");
      ctx.give("secretNote");
      ctx.play("water");
      ctx.say("📜 물약을 종이에 붓자 초록 글씨가 스르르 떠올랐다! 「저울추 상자는 구리 · 수은 · 납, 세 금속의 번호를 차례로 기억한다.」");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (f.stoneTaken)
      return [
        "남쪽 문 가운데에 둥근 구멍이 있었지. 손에 든 따뜻한 돌을 떠올려봐.",
        "마법의 돌을 문의 ☉ 해 모양 구멍에 끼우면 돼.",
        "가방에서 마법의 돌을 선택하고 남쪽 문을 눌러!",
      ];
    if (f.safeOpen)
      return ["금고가 열렸어. 안에서 붉은 빛이 나지?", "서쪽 금고 안에 마법의 돌이 있어.", "서쪽 열린 금고를 눌러 마법의 돌을 챙겨."];
    // 마법책은 빈 종이(저울추 상자)와 약 만드는 법(작업대 서랍) 때문에 읽는다
    if (!f.parchmentTaken && !(f.boxOpen && f.drawerOpen))
      return [
        "남쪽 책 받침대에 펼쳐진 책이 있지? 마법사는 늘 책부터 펼쳐 둔단다.",
        "남쪽의 마법책을 눌러 읽어봐. 마법 약 만드는 법이 적혀 있고, 책장 사이에 뭔가 끼어 있을 거야.",
        "남쪽 책 받침대의 마법책을 눌러. 책을 읽으면 빈 종이가 떨어지니 챙겨둬.",
      ];
    // 약 찬장 → 은빛 물약 → 빈 종이의 글씨는 모두 저울추 상자 번호를 알아내려는 것
    if (!f.boxOpen && !f.cabinetOpen)
      return [
        "동쪽 약 찬장 자물쇠엔 행성 기호가 있어. 서쪽 벽에 '언제' 실험했는지 적힌 게 걸려 있지 않아?",
        "서쪽 실험 달력의 ①②③④ 요일을 차례로 읽고, 동쪽 금속 표에서 그 요일에 해당하는 행성 기호로 바꿔봐.",
        "달력 순서는 화 → 금 → 월 → 토. 약 찬장 자물쇠를 ♂ ♀ ☽ ♄ 로 맞춰.",
      ];
    if (!f.boxOpen && !f.reagentTaken)
      return ["약 찬장이 열렸어. 안을 들여다봐.", "동쪽 약 찬장 안에 물약이 하나 있어.", "동쪽 열린 약 찬장을 눌러 비밀 글씨 물약을 챙겨."];
    if (!f.boxOpen && has("parchment") && has("reagent"))
      return [
        "아무것도 안 적힌 종이와 '숨은 글씨를 깨운다'는 물약… 어울리지 않아?",
        "가방에서 두 아이템을 합쳐 봐. 하나를 든 채로 다른 하나를 누르면 돼.",
        "비밀 글씨 물약을 선택한 채로 가방의 빈 종이를 눌러. 숨은 글씨가 떠오를 거야.",
      ];
    if (!f.boxOpen)
      return [
        "글씨가 나타난 종이에 금속 이름이 적혀 있지. 금속마다 붙은 '숫자'가 어딘가 있었어.",
        "동쪽 금속 표에서 구리 · 수은 · 납의 '번호' 칸을 차례로 읽어, 서쪽 저울추 상자 번호판에 두 자리씩 넣어봐.",
        "저울추 상자 번호는 29-80-82 야 (구리 29, 수은 80, 납 82).",
      ];
    if (!f.weightsTaken)
      return ["저울추 상자가 열렸어. 안을 확인해봐.", "서쪽 저울추 상자 안에 금색 저울추가 들어 있어.", "서쪽 열린 저울추 상자를 눌러 금색 저울추를 챙겨."];
    if (!f.drawerOpen)
      return [
        "북쪽 작업대 서랍은 '빛깔'을 묻고 있어. 마법책에 세 가지 마법 약 만드는 법이 있었지?",
        "책에 적힌 기호는 동쪽 선반 약병에 붙어 있어. 북쪽 솥에서 두 약병씩 섞어 나온 색을 책에 적힌 순서대로 서랍 구슬에 맞춰봐.",
        "♂(빨강)+☉(노랑)=주황, ☿(파랑)+☉=초록, ♂+☿=보라. 서랍을 주황 · 초록 · 보라 로 맞춰.",
      ];
    if (!f.ingotsTaken)
      return ["작업대 서랍이 열렸어. 안을 확인해봐.", "북쪽 서랍 안에 금속 덩어리가 있어.", "북쪽 열린 서랍을 눌러 금속 덩어리 세 개를 챙겨."];
    if (!f.weightsPlaced || !f.ingotsPlaced)
      return [
        "저울추와 덩어리, 둘 다 무게와 관련 있지. 서쪽에 그걸 재는 도구가 있어.",
        "가방에서 저울추나 덩어리를 선택하고 서쪽 양팔저울을 누르면 둘 다 올려져.",
        "저울추(또는 덩어리)를 선택하고 서쪽 저울을 눌러 둘 다 늘어놓은 뒤, 저울을 다시 눌러 무게를 재.",
      ];
    if (!f.skullRead)
      return [
        "남쪽 탁자 위의 해골, 입을 꼭 다물고 있지 않아?",
        "남쪽 해골을 눌러봐. 입 속에 쪽지가 있어. 금고와 관련된 내용이야.",
        "남쪽 해골을 눌러 쪽지를 읽어. 납(♄) → 철(♂) → 구리(♀), 오른쪽 · 왼쪽 · 오른쪽 이라고 적혀 있어.",
      ];
    return [
      "금고는 세 금속의 '무게'를 기억해. 덩어리에는 기호만 찍혀 있으니 무엇이 무엇인지 알아내야 해.",
      "서쪽 저울에 ♄ · ♂ · ♀ 덩어리를 하나씩 올리고 저울추로 균형을 맞춰 무게를 읽은 다음, 쪽지 순서·방향대로 금고 다이얼을 멈춰.",
      "♄=33g, ♂=17g, ♀=26g. 금고 다이얼을 ⟳오른쪽 33 · ⟲왼쪽 17 · ⟳오른쪽 26 에서 차례로 멈춰.",
    ];
  },
  meta: {
    difficulty: 4,
    fear: 2,
    minutes: 20,
    lockRatio: 55,
    tagline: "별과 금속의 비밀을 풀어 마법의 돌을 찾아라",
  },
};
