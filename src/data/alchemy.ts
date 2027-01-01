import type { GameState, Room } from "../engine/types";
import { josa } from "../engine/josa";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { toAlchemy } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, bricks, defs, dg, frame, glow, ground, hg, knob, light, metal, metalV, moulding, slab, table, tiles, tone, vg, wood } from "../engine/paint";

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

/**
 * 다시 할 때 바뀌는 답 (0 = 처음 답).
 * weights 는 ♂·♀·♄ 덩어리의 무게(g): 저울추 1·2·5·10·20 으로 잴 수 있는 수만 쓴다 (끝자리 4·9 는 못 잰다).
 * safe 는 큰 수 → 작은 수 → 큰 수가 되는 순서만 쓴다 (다이얼이 0을 넘어가지 않게).
 */
const VERSIONS: { days: string[]; recipe: [string, string][]; box: string[]; weights: [number, number, number]; safe: string[] }[] = [
  { days: ["화", "금", "월", "토"], recipe: [["♂", "☉"], ["☿", "☉"], ["♂", "☿"]], box: ["구리", "수은", "납"], weights: [17, 26, 33], safe: ["납", "철", "구리"] },
  { days: ["목", "수", "토", "월"], recipe: [["☿", "♂"], ["☉", "♂"], ["☉", "☿"]], box: ["주석", "철", "납"], weights: [13, 27, 31], safe: ["구리", "철", "납"] },
  { days: ["토", "화", "목", "금"], recipe: [["☉", "☿"], ["☿", "♂"], ["♂", "☉"]], box: ["은", "금", "구리"], weights: [23, 16, 36], safe: ["납", "구리", "철"] },
];

/** 서쪽 실험 달력: ①②③④ 가 표시된 요일 (실험한 순서) */
export let CAL_ORDER = VERSIONS[0].days;
/** 약 찬장 자물쇠 = 실험한 요일의 행성 기호를 순서대로 → ♂♀☽♄ */
const cabinetCode = () => CAL_ORDER.map((d) => byDay(d).sym);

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
export let RECIPE = VERSIONS[0].recipe;
export const DRAWER_ALPHABET = ["R", "O", "Y", "G", "B", "P", "W", "K"];
/** → 주황 · 초록 · 보라 = "OGP" */
export const drawerCode = () => RECIPE.map(([a, b]) => mix(a, b).code!);

/** 숨은 글씨 종이: 저울추 상자 번호 = 이 금속들의 원소 번호 → 29-80-82 */
let BOX_METALS = VERSIONS[0].box;
const boxCode = (gap = "") => BOX_METALS.map((m) => byMetal(m).no).join(gap);

/** 작업대 서랍 속 덩어리 세 개 (기호만 찍혀 있다) 와 무게(g) */
const ingots = (w: number[]) => ["♂", "♀", "♄"].map((sym, i) => ({ sym, w: w[i] }));
export let INGOTS = ingots(VERSIONS[0].weights);
/** 저울추 상자의 저울추 (g) */
export const WEIGHTS = [1, 2, 5, 10, 20];
/** 해골 속 쪽지: 금고 = 납 → 철 → 구리 의 무게, 오른쪽·왼쪽·오른쪽 → ⟳33 ⟲17 ⟳26 (다이얼이 0을 넘어가지 않는 순서) */
let SAFE_METALS = VERSIONS[0].safe;
const safeCode = (): ["R" | "L", number][] => SAFE_METALS.map((m, i) => [
  i % 2 ? "L" : "R",
  INGOTS.find((g) => g.sym === byMetal(m).sym)!.w,
]);
/** "납(♄) → 철(♂) → 구리(♀)" */
const safeOrder = () => SAFE_METALS.map((m) => `${m}(${byMetal(m).sym})`).join(" → ");

/** 힌트: "♂(빨강)+☉(노랑)=주황, …" 약병 색은 처음 나올 때만 적는다 */
function recipeHint() {
  const told = new Set<string>();
  const name = (sym: string) => (told.has(sym) ? sym : (told.add(sym), `${sym}(${colorOf(sym)[0]})`));
  return RECIPE.map(([a, b]) => `${name(a)}+${name(b)}=${mix(a, b).name}`).join(", ");
}

const colorOf = (sym: string) => LOCK_COLORS[bySym(sym).color];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

/** 이끼 낀 돌벽 + 판석 바닥 + 떠도는 초록 연기 */
const LOOK: Look = { light: "#e8ffd8", lightPower: 0.46, edge: "#0a1408", edgePower: 0.44, tagBg: "#0a140a", tagFg: "#e2f6da", tagY: 34 };
const WALNUT = "#8a5832";
const GOLD = "#e0b354";

function wall(label: string, inner: string) {
  const stones = bricks("alStone", 400, 6, 43, 4, ["#94a084", "#87937a", "#a0aa8e", "#7f8b74", "#99a08a"], "#4c5644", 7, 5);
  const moss = [[92, 86, 1], [410, 86, 0.8], [706, 129, 1], [548, 301, 0.7], [26, 258, 0.9]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${[[-26, 1, 5], [-18, -2, 7], [-8, -3, 8], [3, -2, 8], [13, -1, 7], [22, 1, 5], [-13, 5, 5], [6, 6, 6], [-2, 10, 4]].map(([dx, dy, r]) => `<circle cx="${dx}" cy="${dy}" r="${r}" fill="#6f9a4e"/>`).join("")}${[[-19, -5], [-6, -7], [5, -5], [15, -3]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="2.6" fill="#a8cc7a"/>`).join("")}</g>`).join("");
  const smoke = [[120, 60, 120], [340, 92, 130], [570, 58, 140], [730, 96, 110]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="26" fill="${light("#a8ffbc", 0.4)}"/>`).join("");
  return svg(`${sceneDefs("al", LOOK)}
    <rect width="800" height="402" fill="${stones}"/>${moss}
    <rect width="800" height="402" fill="${vg("#d8ffd0", "#1c2a14")}" opacity=".16"/>
    ${moulding(0, 28, tone(WALNUT, -0.18))}
    <rect y="386" width="800" height="17" fill="${vg("#a7ae96", "#5c6652")}" stroke="#353d2e" stroke-width="1.6"/>
    ${tiles(402, "#a3a28e", "#949480", 9, 7, 0.14, "#5a5c4a")}
    ${objects("al", inner)}<g pointer-events="none">${smoke}</g>${finish("al", label, LOOK)}`);
}

const GLASS = "#d6f2ea";
/** 유리에 비친 빛 */
const shine = (cx: number, cy: number, r: number) => `<path d="M${cx - r * 0.62} ${cy - r * 0.1}A${r * 0.66} ${r * 0.66} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.64}" fill="none" stroke="#fff" stroke-width="${Math.max(2, r * 0.14)}" stroke-linecap="round" opacity=".85"/>`;
/** 둥근 유리병 하나 */
function flask(cx: number, cy: number, r: number, fill: string) {
  return `<path d="M${cx - r * 0.26} ${cy - r * 1.95}H${cx + r * 0.26}V${cy - r * 0.94}A${r} ${r} 0 1 1 ${cx - r * 0.26} ${cy - r * 0.94}Z" fill="${GLASS}" fill-opacity=".5" stroke="#2c4a42" stroke-width="1.8"/>
    <path d="M${cx - r * 0.9} ${cy + r * 0.12}A${r * 0.92} ${r * 0.92} 0 0 0 ${cx + r * 0.9} ${cy + r * 0.12}Q${cx} ${cy + r * 0.26} ${cx - r * 0.9} ${cy + r * 0.12}Z" fill="${vg(tone(fill, 0.35), fill)}"/><ellipse cx="${cx}" cy="${cy + r * 0.13}" rx="${r * 0.9}" ry="${r * 0.13}" fill="${tone(fill, 0.55)}"/>
    <rect x="${cx - r * 0.38}" y="${cy - r * 2.08}" width="${r * 0.76}" height="${r * 0.24}" rx="1.6" fill="${GLASS}" stroke="#2c4a42" stroke-width="1.5"/>${shine(cx, cy, r)}`;
}

/** 금속 덩어리 (사다리꼴 + 찍힌 기호) */
function ingot(x: number, y: number, sym: string, w = 34) {
  return `<path d="M${x} ${y + 15}H${x + w}L${x + w - 5} ${y}H${x + 5}Z" fill="${vg("#e6e4da", "#a8a49a", "#7a776c")}" stroke="#2e2c26" stroke-width="1.7" stroke-linejoin="round"/><path d="M${x + 7} ${y + 2}H${x + w - 7}" stroke="#fff" stroke-width="1.6" opacity=".8"/>
    <text x="${x + w / 2}" y="${y + 13}" font-size="12.5" text-anchor="middle" fill="#1c1a14" font-weight="bold">${sym}</text>`;
}

/** 저울추 몇 개 */
function weightSet(x: number, y: number) {
  return [8, 10, 12, 14, 16]
    .map((h, i) => `<rect x="${x + i * 12}" y="${y - h}" width="10" height="${h}" rx="2" fill="${metal("#d9a441")}" stroke="#5a3e12" stroke-width="1.2"/><circle cx="${x + i * 12 + 5}" cy="${y - h - 2.4}" r="2.6" fill="${ball("#f0cf7a")}" stroke="#5a3e12" stroke-width="1"/>`)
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
    <path d="M${x - 44} ${y + 70} Q ${x} ${y + 92} ${x + 44} ${y + 70} Z" fill="${metalV("#d9a441")}" stroke="#5a3e12" stroke-width="2"/>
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
    `<path d="M146 236Q150 222 178 220H202Q230 222 234 236Z" fill="${metalV("#d9a441")}" stroke="#5a3e12" stroke-width="2"/>
     <rect x="184" y="60" width="12" height="162" fill="${metal("#d9a441")}" stroke="#5a3e12" stroke-width="1.8"/>
     <line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#5a3e12" stroke-width="11" stroke-linecap="round"/><line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#ecc56a" stroke-width="7" stroke-linecap="round"/>
     ${knob(px, py, 11)}
     <polygon points="${px - 5},${py + 4} ${px + 5},${py + 4} ${px},${py + 34}" fill="#e0b354" transform="rotate(${deg} ${px} ${py})"/>
     ${pan(lx, ly, leftContent)}${pan(rx, ry, rightContent)}`,
    "0 0 380 240"
  );
}

/* ───────────────────────── 장면 ───────────────────────── */

function southScene(s: GameState) {
  const f = s.flags;
  const arch = "M330 402V215Q330 150 400 150Q470 150 470 215V402Z";
  const stone = "#c3c9b0";
  const quoins = Array.from({ length: 7 }, (_, i) => [302, 470].map((x) => slab(x, 212 + i * 27.2, 28, 27.2, tone(stone, (i + (x > 400 ? 1 : 0)) % 2 ? 0.12 : -0.08), { line: 1.8, r: 2 })).join("")).join("");
  const arc = Array.from({ length: 11 }, (_, i) => {
    const a0 = Math.PI + (i * Math.PI) / 11, a1 = Math.PI + ((i + 1) * Math.PI) / 11;
    const p = (rx: number, ry: number, a: number) => `${(400 + rx * Math.cos(a)).toFixed(1)} ${(213 + ry * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(70, 64, a0)}L${p(98, 92, a0)}L${p(98, 92, a1)}L${p(70, 64, a1)}Z" fill="${tone(stone, i % 2 ? 0.12 : -0.08)}" stroke="#46503c" stroke-width="1.8"/>`;
  }).join("");
  const door = f.doorOpen
    ? `<path d="${arch}" fill="${vg("#2a6a86", "#8fd4e4", "#d8f6f2")}"/>
       <ellipse cx="400" cy="384" rx="64" ry="13" fill="#5ec0d8"/><path d="M344 384q14 -6 28 0t28 0t28 0t28 0" fill="none" stroke="#e8fbff" stroke-width="2.4"/>
       ${glow(400, 250, 62, "#ff8a7a", 0.9)}<path d="M380 260L400 224L420 260L400 276Z" fill="${dg("#ff9a8a", "#d0302a")}" stroke="#6a1010" stroke-width="2.2" stroke-linejoin="round"/>
       <path d="M330 402V215Q331 184 350 168L366 184V396Z" fill="${hg(tone(WALNUT, -0.3), WALNUT)}" stroke="#241208" stroke-width="2.4"/>`
    : `<path d="${arch}" fill="${vg(tone(WALNUT, 0.16), tone(WALNUT, -0.12))}" stroke="#241208" stroke-width="3"/>
       ${[358, 386, 414, 442].map((x) => `<path d="M${x} ${x === 358 || x === 442 ? 166 : 152}V402" stroke="#241208" stroke-width="2.2" opacity=".6"/><path d="M${x + 2.5} ${x === 358 || x === 442 ? 168 : 154}V402" stroke="#fff" stroke-width="1.4" opacity=".2"/>`).join("")}
       ${[196, 322, 372].map((y) => `<rect x="331" y="${y}" width="138" height="13" fill="${metalV("#6c7484")}" stroke="#14161c" stroke-width="1.8"/>${[342, 372, 428, 458].map((x) => `<circle cx="${x}" cy="${y + 6.5}" r="2.8" fill="#c2c8d4" stroke="#14161c" stroke-width="1"/>`).join("")}`).join("")}
       ${Array.from({ length: 12 }, (_, i) => `<path d="M400 211L405 222H395Z" fill="#f0cf7a" stroke="#5a3e12" stroke-width="1.2" transform="rotate(${i * 30} 400 254)"/>`).join("")}<circle cx="400" cy="254" r="32" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.4"/><circle cx="400" cy="254" r="22" fill="${vg("#2a2018", "#463626")}" stroke="#5a3e12" stroke-width="2"/>
       <text x="400" y="264" font-size="28" text-anchor="middle" fill="#ffd97a" font-weight="bold">☉</text>
       ${knob(456, 302, 8)}`;
  return wall("남쪽 · 문", `
    ${ground(400, 402, 118)}${quoins}${arc}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="grimoire">
      ${ground(175, 402, 66)}
      <path d="M118 400Q122 384 158 382L164 268H186L192 382Q228 384 232 400Z" fill="${hg(tone(WALNUT, -0.28), tone(WALNUT, 0.26), tone(WALNUT, -0.34))}" stroke="#241208" stroke-width="2.2"/><ellipse cx="175" cy="330" rx="17" ry="8" fill="${metalV(tone(WALNUT, 0.1))}" stroke="#241208" stroke-width="1.8"/>
      <path d="M104 266H246L234 226H116Z" fill="${vg(tone(WALNUT, 0.2), tone(WALNUT, -0.14))}" stroke="#241208" stroke-width="2.4" stroke-linejoin="round"/><path d="M104 266H246V275H104Z" fill="${tone(WALNUT, -0.24)}" stroke="#241208" stroke-width="2"/>
      <path d="M112 258L122 224Q150 210 175 224L228 224L238 258Q205 246 175 262Q145 246 112 258Z" fill="#7a2432" stroke="#2e0a12" stroke-width="1.8"/>
      <path d="M118 250L126 221Q152 206 175 220V254Q146 240 118 250Z" fill="${hg("#fff8e4", "#f0e2bc")}" stroke="#7a5a2a" stroke-width="1.6"/><path d="M175 220Q198 206 224 221L232 250Q204 240 175 254Z" fill="${hg("#e6d6aa", "#fff8e4")}" stroke="#7a5a2a" stroke-width="1.6"/>
      <g fill="#2c6a3a" font-weight="bold" font-size="13" text-anchor="middle"><text x="149" y="229">${RECIPE[0].join("")}</text><text x="146" y="243">${RECIPE[1].join("")}</text><text x="201" y="235">${RECIPE[2].join("")}</text></g>
      ${f.parchmentTaken ? "" : `<g transform="rotate(14 225 235)"><rect x="213" y="216" width="26" height="36" fill="#000" opacity=".25"/><rect x="211" y="213" width="26" height="36" rx="1" fill="#fff6d8" stroke="#a5803a" stroke-width="1.8"/><path d="M215 221h18M215 228h15M215 235h17M215 242h11" stroke="#b89a5a" stroke-width="1.6"/></g>`}
    </g>
    <g data-hotspot="skull">
      ${table(556, 304, 112, 402, WALNUT, { depth: 9, thick: 10, leg: 11, apron: 13, inset: 8 })}
      <path d="M582 262Q578 230 612 229Q646 231 641 264Q639 276 630 280L629 ${f.skullRead ? 300 : 295}Q612 ${f.skullRead ? 306 : 300} 595 ${f.skullRead ? 300 : 295}L594 280Q584 276 582 262Z" fill="${dg("#fffaea", "#e6d9b6", "#b8a878")}" stroke="#4a3e22" stroke-width="2.2" stroke-linejoin="round"/>
      <ellipse cx="601" cy="261" rx="9" ry="10" fill="#1e1a12"/><ellipse cx="623" cy="261" rx="9" ry="10" fill="#1e1a12"/>${glow(601, 262, 14, "#7dff9a", 0.9)}${glow(623, 262, 14, "#7dff9a", 0.9)}<circle cx="601" cy="262" r="3.6" fill="#b6ffc6"/><circle cx="623" cy="262" r="3.6" fill="#b6ffc6"/>
      <path d="M612 270L607 279H617Z" fill="#2e281a"/><path d="M596 286H628M602 282V291M608 282V292M612 282V292M617 282V292M622 282V291" stroke="#4a3e22" stroke-width="1.6"/>
      ${f.skullRead ? `<g transform="rotate(-5 612 296)"><rect x="600" y="288" width="26" height="13" fill="#fff6d8" stroke="#a5803a" stroke-width="1.4"/><path d="M603 292h18M603 296h13" stroke="#b89a5a" stroke-width="1.3"/></g>` : ""}
      ${glow(648, 262, 34, "#9dff8a", 0.9)}<rect x="643" y="276" width="11" height="24" rx="2" fill="${hg("#d9ccac", "#fffbee", "#c9b98f")}" stroke="#5a4e2a" stroke-width="1.4"/><path d="M648.5 276v-5" stroke="#241208" stroke-width="1.6"/><path d="M648.5 254Q655 266 648.5 273Q642 266 648.5 254Z" fill="#7dec6a" stroke="#2f8a3a" stroke-width="1"/><path d="M640 300H658L655 305H643Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>
    </g>
    <g data-hotspot="robe">
      <path d="M716 100Q716 86 728 90Q736 98 725 106V116" fill="none" stroke="#5a3e12" stroke-width="7" stroke-linecap="round"/><path d="M716 100Q716 86 728 90Q736 98 725 106V116" fill="none" stroke="${GOLD}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M725 114Q706 118 692 140L676 232L690 238L682 344Q726 354 770 344L762 238L776 232L758 140Q744 118 725 114Z" fill="${hg("#1f3a86", "#4a74d8", "#2f54b4", "#1a3274")}" stroke="#0e1a42" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M700 240L694 342M725 180V350M750 240L756 342" stroke="#142a66" stroke-width="2.6" fill="none"/><path d="M712 118L725 176L738 118" fill="#23408f" stroke="#0e1a42" stroke-width="2"/><path d="M684 336Q726 346 768 336" stroke="${GOLD}" stroke-width="4" fill="none"/>
      ${[[708, 160], [744, 196], [706, 262], [746, 286], [716, 316], [738, 246]].map(([x, y]) => `<path d="M${x} ${y - 5}l1.6 3.400l3.6 .4l-2.7 2.500l.8 3.700l-3.3 -1.900l-3.3 1.900l.8 -3.700l-2.7 -2.500l3.6 -.4Z" fill="#ffe08a"/>`).join("")}
      <text x="725" y="232" font-size="32" text-anchor="middle" fill="#ffe08a" font-weight="bold">☽</text>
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
  const panAt = (x: number, y: number) => `<path d="M${x} ${y}L${x - 24} ${y + 50}M${x} ${y}L${x + 24} ${y + 50}M${x} ${y}V${y + 50}" stroke="#7a5418" stroke-width="1.8"/>
    <path d="M${x - 30} ${y + 50}Q${x} ${y + 70} ${x + 30} ${y + 50}Z" fill="${metalV("#d9a441")}" stroke="#5a3e12" stroke-width="1.8"/>`;
  const STEEL = "#7d8796";
  const safeDoor = f.safeOpen
    ? `<rect x="575" y="185" width="150" height="200" fill="${vg("#14181e", "#3c4450")}" stroke="#14161c" stroke-width="2"/>
       <rect x="575" y="282" width="150" height="8" fill="${metalV(STEEL)}" stroke="#14161c" stroke-width="1.4"/>
       ${f.stoneTaken ? "" : `${glow(650, 256, 60, "#ff7a6a", 0.95)}<path d="M632 264L650 230L668 264L650 280Z" fill="${dg("#ff9a8a", "#d0302a")}" stroke="#6a1010" stroke-width="2.2" stroke-linejoin="round"/><path d="M632 264H668M650 230L642 264L650 280L658 264Z" fill="none" stroke="#ffd0c6" stroke-width="1.2" opacity=".8"/>`}
       <path d="M725 180L790 160V412L725 390Z" fill="${hg(tone(STEEL, -0.2), tone(STEEL, 0.14))}" stroke="#14161c" stroke-width="2.6"/><path d="M734 194L780 180V394L734 380Z" fill="none" stroke="#14161c" stroke-width="1.8" opacity=".6"/><circle cx="757" cy="285" r="19" fill="${metalV("#a5adbd")}" stroke="#14161c" stroke-width="2.2"/><circle cx="757" cy="285" r="7" fill="${ball("#c2c8d4")}" stroke="#14161c" stroke-width="1.6"/>`
    : `${slab(575, 185, 150, 200, STEEL, { r: 4, gloss: 0.4 })}<rect x="585" y="195" width="130" height="180" rx="3" fill="none" stroke="#2a303a" stroke-width="2"/>
       <circle cx="650" cy="270" r="44" fill="${metalV("#b4bcca")}" stroke="#14161c" stroke-width="2.6"/><circle cx="650" cy="270" r="36" fill="#262b34" stroke="#14161c" stroke-width="1.6"/>
       ${Array.from({ length: 40 }, (_, i) => `<path d="M650 236v${i % 5 ? 4 : 8}" stroke="#fff3d6" stroke-width="${i % 5 ? 1.1 : 2.2}" transform="rotate(${i * 9} 650 270)"/>`).join("")}
       <circle cx="650" cy="270" r="17" fill="${metalV("#a5adbd")}" stroke="#14161c" stroke-width="2"/><path d="M650 256v13" stroke="#e04a34" stroke-width="4" stroke-linecap="round"/><path d="M650 226l-5 -9h10Z" fill="#ffd24e" stroke="#5a3e12" stroke-width="1.2"/>
       <path d="M676 340H712" stroke="#14161c" stroke-width="13" stroke-linecap="round"/><path d="M676 340H712" stroke="#c2c8d4" stroke-width="7.6" stroke-linecap="round"/>${knob(680, 340, 8, "#a5adbd")}
       ${[212, 344].map((y) => `<rect x="568" y="${y}" width="14" height="26" rx="3" fill="${metal("#a5adbd")}" stroke="#14161c" stroke-width="1.8"/>`).join("")}`;
  return wall("서쪽 · 금고와 저울", `
    <g data-hotspot="calendar">
      <rect x="60" y="70" width="190" height="170" fill="${dg("#fff8e2", "#ecdfb8")}"/>
      <text x="155" y="97" font-size="17" text-anchor="middle" fill="#3b2a1a" font-weight="bold">실험 기록 · 지난 주</text>
      ${calendarSvg(72, 121, 166)}
      <text x="155" y="222" font-size="13" text-anchor="middle" fill="#6b4a14">숫자 = 실험한 순서</text>
      ${frame(60, 70, 190, 170, 9, WALNUT)}
    </g>
    ${table(250, 298, 292, 402, WALNUT, { depth: 12, thick: 13, leg: 14, apron: 18 })}
    <g data-hotspot="scale">
      <path d="M${px - 38} 296Q${px - 34} 284 ${px - 10} 282H${px + 10}Q${px + 34} 284 ${px + 38} 296Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      <rect x="${px - 5}" y="205" width="10" height="78" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
      <line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#5a3e12" stroke-width="9" stroke-linecap="round"/><line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#f0cf7a" stroke-width="5" stroke-linecap="round"/>
      ${knob(px, py, 8)}
      ${panAt(lx, ly)}${panAt(rx, ry)}
      ${f.ingotsPlaced ? ingot(lx - 21, ly + 37, "♂♀♄", 42) : ""}
      ${f.weightsPlaced ? weightSet(rx - 29, ry + 53) : ""}
    </g>
    <g data-hotspot="weightBox">
      ${f.boxOpen
        ? `<path d="M452 262L459 226H517L524 262Z" fill="${vg("#5e341c", "#a86a3c")}" stroke="#241208" stroke-width="2.2"/><rect x="455" y="256" width="66" height="14" fill="#1c0e06"/>${f.weightsTaken ? "" : weightSet(459, 272)}${wood(451, 266, 74, 30, WALNUT, { r: 2 })}`
        : `${wood(451, 262, 74, 34, WALNUT, { r: 2 })}${wood(448, 250, 80, 14, tone(WALNUT, 0.1), { r: 3, gloss: 0.5 })}
           <rect x="470" y="266" width="36" height="27" rx="3" fill="${metalV("#a5adbd")}" stroke="#14161c" stroke-width="1.6"/>
           ${Array.from({ length: 6 }, (_, i) => `<rect x="${474 + (i % 3) * 10}" y="${270 + Math.floor(i / 3) * 10.5}" width="8" height="8.5" rx="1.5" fill="#fff6dc" stroke="#14161c" stroke-width="1"/>`).join("")}`}
    </g>
    <g data-hotspot="safe">
      ${ground(650, 404, 112, 11)}
      ${slab(558, 168, 184, 232, tone(STEEL, -0.2), { r: 7, line: 2.6, gloss: 0.4 })}
      ${safeDoor}
      <rect x="570" y="396" width="26" height="9" rx="2" fill="#14161c"/><rect x="704" y="396" width="26" height="9" rx="2" fill="#14161c"/>
    </g>
    <g data-hotspot="owl">
      <path d="M625 112L630 94L644 108ZM675 112L670 94L656 108Z" fill="#8a5e36" stroke="#2e1a0c" stroke-width="2" stroke-linejoin="round"/>
      <path d="M650 104C626 104 620 126 622 146Q626 168 650 168Q674 168 678 146C680 126 674 104 650 104Z" fill="${vg("#b8854e", "#8a5e36")}" stroke="#2e1a0c" stroke-width="2.2"/><path d="M650 134Q634 136 634 152Q638 166 650 166Q662 166 666 152Q666 136 650 134Z" fill="#e6c592"/>${[[642, 148], [650, 148], [658, 148], [646, 156], [654, 156]].map(([x, y]) => `<path d="M${x - 3} ${y}q3 4 6 0" fill="none" stroke="#8a5e36" stroke-width="1.6"/>`).join("")}
      <path d="M623 130Q614 146 626 160ZM677 130Q686 146 674 160Z" fill="#7a5230" stroke="#2e1a0c" stroke-width="1.8"/>
      <circle cx="640" cy="126" r="11" fill="#fff6dc" stroke="#2e1a0c" stroke-width="1.8"/><circle cx="660" cy="126" r="11" fill="#fff6dc" stroke="#2e1a0c" stroke-width="1.8"/><circle cx="639" cy="127" r="5.6" fill="#1c140c"/><circle cx="659" cy="127" r="5.6" fill="#1c140c"/><circle cx="641" cy="124.5" r="1.9" fill="#fff"/><circle cx="661" cy="124.5" r="1.9" fill="#fff"/>
      <path d="M646 133H654L650 141Z" fill="#f2a63a" stroke="#5a3e12" stroke-width="1.4"/><path d="M638 168v4M644 168v4M656 168v4M662 168v4" stroke="#d98a24" stroke-width="3" stroke-linecap="round"/>
    </g>
  `);
}

function northScene(s: GameState) {
  const f = s.flags;
  const COPPER = "#d07a44";
  const drawer = f.drawerOpen
    ? `<path d="M320 308H480L498 370H302Z" fill="${vg("#1c0e06", "#5e3a20")}" stroke="#241208" stroke-width="2"/>
       ${f.ingotsTaken ? "" : `${glow(400, 340, 80, "#fff0c0", 0.5)}${ingot(334, 336, "♂", 40)}${ingot(380, 336, "♀", 40)}${ingot(426, 336, "♄", 40)}`}
       ${wood(294, 366, 212, 30, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}${knob(400, 381, 5.5)}`
    : `${bevel(318, 316, 164, 62, tone(WALNUT, 0.08), 6)}<rect x="364" y="331" width="72" height="32" rx="5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
       ${[0, 1, 2].map((i) => `<circle cx="${380 + i * 20}" cy="347" r="8" fill="${ball("#f6f2e6")}" stroke="#5a3e12" stroke-width="1.8"/>`).join("")}`;
  return wall("북쪽 · 작업대", `
    <g data-hotspot="hood">
      <rect x="368" y="0" width="64" height="44" fill="${metal(COPPER)}" stroke="#4a200c" stroke-width="2.2"/><rect x="362" y="34" width="76" height="11" rx="2" fill="${metalV(COPPER)}" stroke="#4a200c" stroke-width="1.8"/>
      <path d="M350 45H450L504 122H296Z" fill="${hg("#8a441e", "#f0a06a", "#d07a44", "#8a441e")}" stroke="#4a200c" stroke-width="2.6" stroke-linejoin="round"/><path d="M372 47L344 120M428 47L456 120" stroke="#6a3014" stroke-width="2" opacity=".6"/>
      <rect x="288" y="118" width="224" height="17" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${300 + i * 25}" cy="126.5" r="2.6" fill="#fff3c4" stroke="#5a3e12" stroke-width=".9"/>`).join("")}
      ${[0, 1, 2].map((i) => `<ellipse cx="${388 + (i % 2) * 24}" cy="${152 + i * 14}" rx="${36 - i * 6}" ry="13" fill="${light("#a8ffbc", 0.75)}"/>`).join("")}
    </g>
    ${ground(400, 402, 310, 12)}
    ${wood(118, 298, 564, 102, WALNUT, { r: 2 })}
    ${[[134, 72], [212, 72], [516, 72], [594, 72]].map(([x, w]) => `${bevel(x, 312, w, 78, WALNUT, 7)}`).join("")}${[200, 218, 582, 600].map((x) => knob(x, 350, 4)).join("")}
    <path d="M122 268H678L696 284H104Z" fill="${vg(tone(WALNUT, 0.14), tone(WALNUT, 0.34))}" stroke="#241208" stroke-width="1.8"/>${wood(102, 283, 596, 17, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="alembic">
      <rect x="152" y="272" width="56" height="8" rx="2" fill="#3a404c" stroke="#14161c" stroke-width="1.6"/><path d="M160 280L154 286M200 280L206 286" stroke="#14161c" stroke-width="4"/>
      <path d="M182 210Q190 180 216 184Q250 196 268 232" stroke="#4a200c" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M182 210Q190 180 216 184Q250 196 268 232" stroke="${COPPER}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M186 202Q194 184 214 187Q240 196 258 222" stroke="#ffc79a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      ${flask(180, 242, 30, "#3fae62")}${flask(272, 258, 19, "#6fdc8a")}<circle cx="272" cy="236" r="3" fill="#a8ffbc"/><circle cx="172" cy="250" r="3" fill="#d4ffe0"/><circle cx="188" cy="256" r="2.2" fill="#d4ffe0"/>
    </g>
    <g data-hotspot="flasks">
      <path d="M312 262H428M320 262V280M420 262V280" stroke="#14161c" stroke-width="8" stroke-linecap="round"/><path d="M312 262H428M320 262V280M420 262V280" stroke="#7a8292" stroke-width="4" stroke-linecap="round"/>
      ${[335, 370, 405].map((x) => `${glow(x, 272, 20, "#ffb03a", 0.9)}<path d="M${x} 262Q${x + 6} 271 ${x} 278Q${x - 6} 271 ${x} 262Z" fill="#ffb52e" stroke="#e8741a" stroke-width="1"/><rect x="${x - 6}" y="277" width="12" height="6" rx="1.5" fill="#a5adbd" stroke="#14161c" stroke-width="1.2"/>`).join("")}
      ${flask(335, 240, 17, "#3fae62")}${flask(370, 234, 21, "#7dec8a")}${flask(405, 240, 17, "#35c0a0")}
      ${[0, 1, 2, 3].map((i) => `<circle cx="${345 + i * 18}" cy="${186 - i * 9}" r="${4 + (i % 2) * 1.5}" fill="#c8ffd2" stroke="#4fae6a" stroke-width="1" opacity=".8"/>`).join("")}
    </g>
    <g data-hotspot="cauldron">
      <path d="M492 276L486 286M568 276L574 286" stroke="#0e1014" stroke-width="8" stroke-linecap="round"/>
      <path d="M470 222Q462 282 530 284Q598 282 590 222Z" fill="${hg("#1c2026", "#5e6674", "#343a44", "#14171c")}" stroke="#0a0c10" stroke-width="2.6"/><path d="M480 236Q480 264 502 274" fill="none" stroke="#fff" stroke-width="4" opacity=".3" stroke-linecap="round"/>
      <path d="M466 236a9 10 0 0 0 0 18M594 236a9 10 0 0 1 0 18" fill="none" stroke="#0a0c10" stroke-width="6"/>
      <ellipse cx="530" cy="220" rx="64" ry="13" fill="${vg("#6a7280", "#2a2f38")}" stroke="#0a0c10" stroke-width="2.6"/><ellipse cx="530" cy="221" rx="54" ry="8.5" fill="${vg("#4fae5a", "#9cf08a")}" stroke="#1c4a24" stroke-width="1.6"/>
      ${[[506, 220, 5], [534, 222, 6.5], [556, 219, 4], [520, 216, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ball("#b6ff9a")}" stroke="#2f8a3a" stroke-width="1"/>`).join("")}${glow(530, 206, 60, "#a8ffbc", 0.5)}
    </g>
    <g data-hotspot="mortar">
      <path d="M642 262L672 220" stroke="#3a3c34" stroke-width="13" stroke-linecap="round"/><path d="M642 262L672 220" stroke="#d6d4c4" stroke-width="8.6" stroke-linecap="round"/>
      <path d="M610 252Q612 274 626 278L622 285H656L652 278Q666 274 668 252Z" fill="${hg("#8f8d7e", "#f0eee0", "#b8b6a6", "#7a786a")}" stroke="#3a3c34" stroke-width="2.2"/><ellipse cx="639" cy="252" rx="29" ry="6.5" fill="${vg("#5e5c50", "#a8a696")}" stroke="#3a3c34" stroke-width="2"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const bottles = SYMBOLS.map((sym, i) => {
    const x = 366 + i * 34;
    const [, hex] = colorOf(sym);
    return `<g data-hotspot="bottle" data-i="${i}">
      <rect x="${x + 7}" y="184" width="14" height="18" fill="${GLASS}" stroke="#241a10" stroke-width="1.6"/><rect x="${x + 6}" y="177" width="16" height="9" rx="2" fill="${vg("#d9a870", "#8a5832")}" stroke="#241208" stroke-width="1.4"/>
      <rect x="${x}" y="198" width="28" height="39" rx="7" fill="${hg(tone(hex, -0.12), tone(hex, 0.4), hex, tone(hex, -0.34))}" stroke="#14100a" stroke-width="2"/><path d="M${x + 5} 205V230" stroke="#fff" stroke-width="2.6" opacity=".55" stroke-linecap="round"/>
      <rect x="${x + 4}" y="208" width="20" height="21" rx="2" fill="#fff8e4" stroke="#5a4420" stroke-width="1"/>
      <text x="${x + 14}" y="225" font-size="17" text-anchor="middle" fill="#2a1a0c" font-weight="bold">${sym}</text>
    </g>`;
  }).join("");
  const cabinet = f.cabinetOpen
    ? `<rect x="360" y="270" width="240" height="124" fill="${vg("#1c0e06", "#5e3a20")}" stroke="#241208" stroke-width="2"/>${wood(360, 366, 240, 9, WALNUT, { r: 0 })}
       ${f.reagentTaken ? "" : `${glow(480, 330, 66, "#dff0ff", 0.9)}<rect x="472" y="304" width="16" height="16" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><path d="M466 324Q466 316 474 316H486Q494 316 494 324V360Q494 366 488 366H472Q466 366 466 360Z" fill="${hg("#a8b0c0", "#ffffff", "#d0d6e2", "#8a92a2")}" stroke="#20242c" stroke-width="2"/><rect x="470" y="332" width="20" height="18" fill="#fff8e4" stroke="#5a4420" stroke-width="1"/><path d="M473 338h14M473 343h10" stroke="#8a7450" stroke-width="1.5"/>`}
       <path d="M360 270L322 260V406L360 394Z" fill="${hg(tone(WALNUT, 0.16), tone(WALNUT, -0.14))}" stroke="#241208" stroke-width="2.4"/><path d="M600 270L638 260V406L600 394Z" fill="${hg(tone(WALNUT, -0.14), tone(WALNUT, 0.16))}" stroke="#241208" stroke-width="2.4"/><path d="M352 284L330 278V390L352 382ZM608 284L630 278V390L608 382Z" fill="none" stroke="#241208" stroke-width="1.8" opacity=".6"/>`
    : `${bevel(362, 272, 117, 122, WALNUT, 9)}${bevel(481, 272, 117, 122, WALNUT, 9)}
       <rect x="438" y="312" width="84" height="38" rx="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/>
       ${[0, 1, 2, 3].map((i) => `<rect x="${443 + i * 19}" y="318" width="17" height="26" rx="2.5" fill="${vg("#e6d8b4", "#ffffff", "#dccca4")}" stroke="#5a3e12" stroke-width="1.4"/><text x="${451.5 + i * 19}" y="337" font-size="16" text-anchor="middle" fill="#6a4a1a" font-weight="bold">?</text>`).join("")}`;
  const potion = ["#7fc8a0", "#a8d8c0", "#8ab8d0", "#c0d8a0", "#a0c8c8"];
  return wall("동쪽 · 약 찬장", `
    <g data-hotspot="crocodile" transform="translate(132 -9)">
      <path d="M140 37V46M282 37V46" stroke="#3a2c1c" stroke-width="5"/><path d="M140 37V46M282 37V46" stroke="#d9b87c" stroke-width="2.4" stroke-dasharray="4 3"/>
      <path d="M52 62Q80 44 120 44Q170 36 224 42Q262 42 290 48Q330 50 352 60Q354 66 344 68L296 70Q270 80 226 78Q160 84 116 74Q84 74 52 62Z" fill="${vg("#8fc06a", "#5e9444", "#4a7836")}" stroke="#1c3414" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M116 74Q170 82 226 78Q264 78 292 70" fill="none" stroke="#e2eeb8" stroke-width="5" opacity=".75"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${96 + i * 15} ${45 - (i > 2 && i < 9 ? 3 : 0)}l5 -7l5 7Z" fill="#6ea850" stroke="#1c3414" stroke-width="1.4" stroke-linejoin="round"/>`).join("")}
      <path d="M150 78l-6 12h12l4 -10ZM240 77l-4 12h12l4 -12Z" fill="#6ea850" stroke="#1c3414" stroke-width="1.8" stroke-linejoin="round"/><path d="M302 62H350" stroke="#1c3414" stroke-width="1.8"/><path d="M308 62l3 5l3 -5l3 5l3 -5l3 5l3 -5l3 5l3 -5l3 5l3 -5l3 5l3 -5" fill="#fff" stroke="#1c3414" stroke-width=".9"/>
      <circle cx="298" cy="49" r="7" fill="#ffe27a" stroke="#1c3414" stroke-width="1.8"/><circle cx="299" cy="49.5" r="3" fill="#141c0c"/><circle cx="348" cy="58" r="1.5" fill="#1c3414"/>
    </g>
    <g data-hotspot="chart">
      <rect x="60" y="110" width="260" height="250" fill="${dg("#fffaea", "#efe2bc")}"/>
      <text x="190" y="140" font-size="20" text-anchor="middle" fill="#3b2a1a" font-weight="bold">금속 표</text>
      ${chartTable(true)}
      ${frame(60, 110, 260, 250, 10, WALNUT)}
    </g>
    ${ground(480, 402, 152)}
    ${wood(346, 98, 268, 302, WALNUT, { dir: "v", r: 3 })}<rect x="358" y="110" width="244" height="128" fill="${vg("#4a2c16", "#6e4626")}" stroke="#241208" stroke-width="2"/><path d="M419 110V238M480 110V238M541 110V238" stroke="#241208" stroke-width="1.6" opacity=".5"/><rect x="358" y="110" width="244" height="12" fill="#000" opacity=".3"/>
    <path d="M334 82H626L616 100H344Z" fill="${vg(tone(WALNUT, 0.36), WALNUT, tone(WALNUT, -0.28))}" stroke="#241208" stroke-width="2"/>
    ${[0, 1, 2, 3, 4].map((i) => { const h = 24 + (i % 2) * 6, x = 374 + i * 46, c2 = potion[i]; return `<path d="M${x + 6} ${156 - h - 9}h10v9q6 3 6 9v${h - 9}h-22v${-(h - 9)}q0 -6 6 -9Z" fill="${hg(tone(c2, -0.2), tone(c2, 0.4), tone(c2, -0.28))}" stroke="#1c2a22" stroke-width="1.6"/><rect x="${x + 5}" y="${156 - h - 14}" width="12" height="6" rx="1.5" fill="#b98a58" stroke="#241208" stroke-width="1.2"/>`; }).join("")}
    <rect x="358" y="163" width="244" height="9" fill="#000" opacity=".3"/>${wood(356, 155, 248, 9, tone(WALNUT, 0.1), { r: 0, gloss: 0.5 })}
    ${bottles}
    ${wood(350, 236, 260, 12, tone(WALNUT, 0.1), { r: 1, gloss: 0.5 })}${wood(350, 248, 260, 22, WALNUT, { r: 0 })}
    <g data-hotspot="cabinet">${cabinet}</g>
    <g data-hotspot="hourglass">
      ${ground(700, 402, 60)}
      ${wood(660, 338, 80, 62, WALNUT, { r: 2 })}${bevel(669, 348, 62, 42, WALNUT, 6)}${knob(700, 369, 4)}${wood(652, 329, 96, 11, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}
      <path d="M678 260H722Q722 280 706 291Q722 302 722 322H678Q678 302 694 291Q678 280 678 260Z" fill="${GLASS}" fill-opacity=".62" stroke="#2c4a42" stroke-width="2"/><path d="M684 268H716Q714 280 700 289Q686 280 684 268Z" fill="${vg("#ffe08a", "#e8a83a")}"/><path d="M700 289V318" stroke="#f0b84e" stroke-width="2"/><path d="M682 321Q684 310 700 306Q716 310 718 321Z" fill="${vg("#ffe08a", "#e8a83a")}"/><path d="M684 266Q684 278 692 286" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".9"/>
      ${[250, 320].map((y) => `<rect x="668" y="${y}" width="64" height="11" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>`).join("")}${[672, 724].map((x) => `<rect x="${x}" y="260" width="5" height="61" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>`).join("")}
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
      get description() {
        return `초록 글씨가 떠올랐다: 「저울추 상자는 ${BOX_METALS.join(" · ")}, 세 금속의 번호를 차례로 기억한다.」`;
      },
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
      if (ctx.has("stone")) return ctx.say("가방에서 마법의 돌을 고른 뒤 문을 눌러보자.");
      ctx.say("무거운 철문. 가운데에 ☉ 해 모양의 둥근 구멍이 파여 있다. 무언가를 끼워야 할 것 같다.");
    },
    grimoire(ctx) {
      const big = (i: number, k: number) => `<span style="font-size:1.3em">${RECIPE[i][k]}</span>`;
      ctx.play("paper");
      ctx.openModal(
        letter(
          "📕 마법사의 마법책",
          `<p><b>제7장 · 세 가지 마법 약</b></p>
           <p>첫째 마법 약은 ${big(0, 0)} 와 ${big(0, 1)} 를 한 솥에,<br/>
              둘째 마법 약은 ${big(1, 0)} 와 ${big(1, 1)} 를,<br/>
              셋째 마법 약은 ${big(2, 0)} 와 ${big(2, 1)} 를 섞는다.</p>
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
           <p style="font-size:1.2em;text-align:center">${safeOrder()}</p>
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
        answer: boxCode(),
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
        if (ctx.has("weights") || ctx.has("ingots")) return ctx.say("가방에서 저울에 올릴 것을 고르고 저울을 눌러보자.");
        return ctx.say("반짝이는 양팔저울. 하지만 올릴 저울추도, 잴 물건도 없다.");
      }
      if (!g) return ctx.say(ctx.has("ingots") ? "덩어리를 고르고 저울을 눌러보자." : "저울추는 준비됐다. 그런데 무엇의 무게를 재야 할까?");
      if (!w) return ctx.say(ctx.has("weights") ? "저울추를 고르고 저울을 눌러보자." : "덩어리를 올릴 수는 있는데, 비교할 저울추가 없다.");

      let cur = 0;
      const on = new Set<number>();
      ctx.openModal(
        `<h3>⚖️ 양팔저울</h3>
         <p>왼쪽 접시에 덩어리를 하나 올리고, 오른쪽 접시에 저울추를 올려 균형을 맞춰보자.</p>
         <div style="display:flex;gap:8px;justify-content:center;margin:6px 0">${INGOTS.map(
           (x, i) => `<button type="button" data-g="${i}" style="font-size:1.2em">${x.sym} 덩어리</button>`
         ).join("")}</div>
         <div id="sc-view" data-live></div>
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
        answer: safeCode(),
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
        answer: drawerCode(),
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
      ctx.say("모래시계다. 「모래가 다 떨어지면 그만 보고 싶겠지」라고 적혀 있다. 금빛 모래는 아직도 떨어지고 있다.");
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
        answer: cabinetCode(),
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
      ctx.say(`📜 물약을 종이에 붓자 초록 글씨가 스르르 떠올랐다! 「저울추 상자는 ${BOX_METALS.join(" · ")}, 세 금속의 번호를 차례로 기억한다.」`);
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    const a = VERSIONS[n];
    CAL_ORDER = a.days;
    RECIPE = a.recipe;
    BOX_METALS = a.box;
    INGOTS = ingots(a.weights);
    SAFE_METALS = a.safe;
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (f.stoneTaken)
      return [
        "남쪽 문 가운데에 둥근 구멍이 있었지. 손에 든 따뜻한 돌을 떠올려봐.",
        "마법의 돌을 문의 ☉ 해 모양 구멍에 끼우면 돼.",
        "가방에서 마법의 돌을 고르고 남쪽 문을 눌러!",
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
        `달력 순서는 ${CAL_ORDER.join(" → ")}. 약 찬장 자물쇠를 ${cabinetCode().join(" ")} 로 맞춰.`,
      ];
    if (!f.boxOpen && !f.reagentTaken)
      return ["약 찬장이 열렸어. 안을 들여다봐.", "동쪽 약 찬장 안에 물약이 하나 있어.", "동쪽 열린 약 찬장을 눌러 비밀 글씨 물약을 챙겨."];
    if (!f.boxOpen && has("parchment") && has("reagent"))
      return [
        "아무것도 안 적힌 종이와 '숨은 글씨를 깨운다'는 물약… 어울리지 않아?",
        "가방에서 두 아이템을 합쳐 봐. 하나를 든 채로 다른 하나를 누르면 돼.",
        "비밀 글씨 물약을 고른 채로 가방의 빈 종이를 눌러. 숨은 글씨가 떠오를 거야.",
      ];
    if (!f.boxOpen)
      return [
        "글씨가 나타난 종이에 금속 이름이 적혀 있지. 금속마다 붙은 '숫자'가 어딘가 있었어.",
        `동쪽 금속 표에서 ${BOX_METALS.join(" · ")}의 '번호' 칸을 차례로 읽어, 서쪽 저울추 상자 번호판에 두 자리씩 넣어봐.`,
        `저울추 상자 번호는 ${boxCode("-")} 야 (${BOX_METALS.map((m) => `${m} ${byMetal(m).no}`).join(", ")}).`,
      ];
    if (!f.weightsTaken)
      return ["저울추 상자가 열렸어. 안을 살펴봐.", "서쪽 저울추 상자 안에 금색 저울추가 들어 있어.", "서쪽 열린 저울추 상자를 눌러 금색 저울추를 챙겨."];
    if (!f.drawerOpen)
      return [
        "북쪽 작업대 서랍은 '빛깔'을 묻고 있어. 마법책에 세 가지 마법 약 만드는 법이 있었지?",
        "책에 적힌 기호는 동쪽 선반 약병에 붙어 있어. 북쪽 솥에서 두 약병씩 섞어 나온 색을 책에 적힌 순서대로 서랍 구슬에 맞춰봐.",
        `${recipeHint()}. 서랍을 ${RECIPE.map(([a, b]) => mix(a, b).name).join(" · ")} ${josa(mix(...RECIPE[2]).name, "으로/로").slice(2)} 맞춰.`,
      ];
    if (!f.ingotsTaken)
      return ["작업대 서랍이 열렸어. 안을 살펴봐.", "북쪽 서랍 안에 금속 덩어리가 있어.", "북쪽 열린 서랍을 눌러 금속 덩어리 세 개를 챙겨."];
    if (!f.weightsPlaced || !f.ingotsPlaced)
      return [
        "저울추와 덩어리, 둘 다 무게와 관련 있지. 서쪽에 그걸 재는 도구가 있어.",
        "가방에서 저울추나 덩어리를 고르고 서쪽 양팔저울을 누르면 둘 다 올려져.",
        "저울추(또는 덩어리)를 고르고 서쪽 저울을 눌러 둘 다 늘어놓은 뒤, 저울을 다시 눌러 무게를 재.",
      ];
    if (!f.skullRead)
      return [
        "남쪽 탁자 위의 해골, 입을 꼭 다물고 있지 않아?",
        "남쪽 해골을 눌러봐. 입 속에 쪽지가 있어. 금고와 관련된 내용이야.",
        `남쪽 해골을 눌러 쪽지를 읽어. ${safeOrder()}, 오른쪽 · 왼쪽 · 오른쪽 이라고 적혀 있어.`,
      ];
    return [
      "금고는 세 금속의 '무게'를 기억해. 덩어리에는 기호만 찍혀 있으니 무엇이 무엇인지 알아내야 해.",
      `서쪽 저울에 ${SAFE_METALS.map((m) => byMetal(m).sym).join(" · ")} 덩어리를 하나씩 올리고 저울추로 균형을 맞춰 무게를 읽은 다음, 쪽지 순서·방향대로 금고 다이얼을 멈춰.`,
      `${SAFE_METALS.map((m, i) => `${byMetal(m).sym}=${safeCode()[i][1]}g`).join(", ")}. 금고 다이얼을 ${safeCode().map(([d, n]) => `${d === "R" ? "⟳오른쪽" : "⟲왼쪽"} ${n}`).join(" · ")} 에서 차례로 멈춰.`,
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
