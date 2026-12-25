import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toClockTower } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, bricks, defs, dg, glow, ground, hg, knob, metal, metalV, moulding, paper, scribble, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 톱니 세 개. 크기(반지름)는 2D 화면 기준 */
export const GEARS = {
  gearL: { name: "큰 톱니", r: 52 },
  gearS: { name: "작은 톱니", r: 26 },
  gearM: { name: "중간 톱니", r: 38 },
} as const;
export type GearId = keyof typeof GEARS;
/** 시계 장치의 빈 막대 (왼쪽부터). 각 축에 맞는 톱니 */
export const PEGS: GearId[] = ["gearL", "gearS", "gearM"];

/** 시계가 멈춘 시간 = 공구함 비밀번호 */
export const STOPPED = { h: 3, m: 40 };
const TOOLBOX_CODE = `${String(STOPPED.h).padStart(2, "0")}${String(STOPPED.m).padStart(2, "0")}`; // "0340"

/** 기억 상자: 지나온 방 순서 */
export const MEMORY_SYMBOLS = ["📖", "🌱", "⭐", "🎵", "⚙️"];
const MEMORY_ANSWER = ["📖", "🌱", "⭐", "🎵"];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

/** 톱니 모양 (중심, 반지름) */
export function gearPath(cx: number, cy: number, r: number) {
  const teeth = Math.max(8, Math.round(r / 4));
  const pts: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (Math.PI * 2 * i) / (teeth * 4);
    const rr = i % 4 < 2 ? r : r * 0.8;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}"/>`;
}
function gear(cx: number, cy: number, r: number, fill = "#d9a441", spin = "") {
  const dark = tone(fill, -0.66);
  const holes = r > 30 ? 6 : r > 18 ? 5 : 0;
  return `<g ${spin}><g fill="${ball(fill)}" stroke="${dark}" stroke-width="2.2" stroke-linejoin="round">${gearPath(cx, cy, r)}</g>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.7}" fill="none" stroke="${tone(fill, 0.5)}" stroke-width="${Math.max(1.4, r * 0.05)}" opacity=".8"/>
    ${Array.from({ length: holes }, (_, i) => { const t = (i / holes) * Math.PI * 2; return `<circle cx="${(cx + r * 0.5 * Math.cos(t)).toFixed(1)}" cy="${(cy + r * 0.5 * Math.sin(t)).toFixed(1)}" r="${(r * 0.13).toFixed(1)}" fill="${tone(fill, -0.55)}" stroke="${dark}" stroke-width="1.2"/>`; }).join("")}
    <circle cx="${cx}" cy="${cy}" r="${r * 0.26}" fill="${metalV(fill)}" stroke="${dark}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${r * 0.1}" fill="${dark}"/></g>`;
}

const LOOK: Look = { light: "#ffeec0", lightPower: 0.5, lightX: 560, edge: "#1c0e06", edgePower: 0.44, tagBg: "#140e0a", tagFg: "#f6e7cc", tagY: 34 };
const OAK = "#9a5f34";
const GOLD = "#e0b354";
const IRON = "#6c7484";

function wall(label: string, inner: string) {
  const wallFill = bricks("ctBrick", 384, 8, 27, 6, ["#b8724c", "#a9643f", "#c4825c", "#9f5b3a", "#b06a48"], "#6b4632", 3, 2);
  return svg(`${sceneDefs("ct", LOOK)}
    <rect width="800" height="402" fill="${wallFill}"/>
    <rect width="800" height="402" fill="${vg("#ffdca0", "#3a1c0c")}" opacity=".14"/>
    <path d="M520 0L610 0L770 500L560 500Z" fill="#ffe8b0" opacity=".13" pointer-events="none"/>
    ${moulding(0, 28, OAK)}
    ${moulding(388, 14, tone(OAK, -0.1))}
    ${boards(402, "#a5693d", 10)}
    ${objects("ct", inner)}${finish("ct", label, LOOK)}`);
}

/** 끝이 뾰족한 시계바늘 */
function clockHands(cx: number, cy: number, h: number, m: number, color = "#1a1410", k = 1) {
  const hand = (deg: number, len: number, w: number) => `<g transform="rotate(${deg.toFixed(1)} ${cx} ${cy})"><path d="M${cx - w * 0.5} ${cy + 16 * k}L${cx - w} ${cy - len * 0.66}L${cx} ${cy - len}L${cx + w} ${cy - len * 0.66}L${cx + w * 0.5} ${cy + 16 * k}Z" fill="${color}"/><path d="M${cx} ${cy}V${cy - len * 0.9}" stroke="#8a6a44" stroke-width="${w * 0.4}" opacity=".7"/></g>`;
  return `${hand(((h % 12) / 12 + m / 720) * 360, 54 * k, 6.5 * k)}${hand((m / 60) * 360, 79 * k, 4.4 * k)}<circle cx="${cx}" cy="${cy}" r="${9 * k}" fill="${ball("#c99a48")}" stroke="${color}" stroke-width="${2.4 * k}"/>`;
}

const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/** 시계 숫자판 (뒤에서 비치는 빛) */
export function clockFaceSvg(cx: number, cy: number, r: number, running: boolean) {
  const at = (deg: number, d: number) => `${(cx + d * Math.sin((deg * Math.PI) / 180)).toFixed(1)} ${(cy - d * Math.cos((deg * Math.PI) / 180)).toFixed(1)}`;
  const nums = ROMAN.map((n, i) => {
    const [x, y] = at(i * 30, r * 0.76).split(" ");
    return `<text x="${x}" y="${(+y + r * 0.06).toFixed(1)}" font-size="${r * 0.17}" text-anchor="middle" fill="#2a1d10" font-family="serif" font-weight="bold">${n}</text>`;
  }).join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r + 11}" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="none" stroke="#7a5018" stroke-width="2"/>${Array.from({ length: 12 }, (_, i) => { const [x, y] = at(i * 30 + 15, r + 6).split(" "); return `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff3c4" stroke="#5a3e12" stroke-width="1"/>`; }).join("")}
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${running ? vg("#fffbe6", "#ffe9a8") : vg("#fff8e8", "#e6d8b4")}" stroke="#3a240c" stroke-width="2.4"/>
    <path d="M${cx - r * 0.97} ${cy}A${r * 0.97} ${r * 0.97} 0 0 1 ${cx + r * 0.97} ${cy}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="5"/>
    ${Array.from({ length: 60 }, (_, i) => `<path d="M${at(i * 6, r * 0.95)}L${at(i * 6, r * (i % 5 ? 0.92 : 0.89))}" stroke="#3a2a14" stroke-width="${i % 5 ? 1.2 : 3}"/>`).join("")}
    <circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="none" stroke="#c9a45a" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${r * 0.57}" fill="none" stroke="#c9a45a" stroke-width="1"/>
    ${nums}
    ${running ? clockHands(cx, cy, 12, 0, "#1a1410", r / 120) : clockHands(cx, cy, STOPPED.h, STOPPED.m, "#1a1410", r / 120)}`;
}

/** 모터 톱니(x 170, r 20)부터 서로 맞물리도록 늘어선 축 위치 */
export const PEG_POS = [{ x: 234, y: 330 }, { x: 304, y: 330 }, { x: 360, y: 330 }];

/* ───────────────────────── 장면 ───────────────────────── */

/** 작은 알전구 (초록 켜짐 · 빨강 꺼짐) */
const bulb = (x: number, y: number, r: number, on: boolean) => `${glow(x, y, r * 2.8, on ? "#7cf29a" : "#ff6a4a", 0.6)}<circle cx="${x}" cy="${y}" r="${r}" fill="${ball(on ? "#4fdc7c" : "#e04a34")}" stroke="#1a0e0a" stroke-width="1.8"/>`;

function northScene(s: GameState) {
  const running = !!s.flags.clockRunning;
  const placed = s.inputs.pegs ?? [];
  const spin = (inner: string, dir: number, dur: number, x: number, y: number) =>
    running ? `<g>${inner}<animateTransform attributeName="transform" type="rotate" from="0 ${x} ${y}" to="${360 * dir} ${x} ${y}" dur="${dur}s" repeatCount="indefinite"/></g>` : inner;
  const pegs = PEGS.map((id, i) => {
    const { x, y } = PEG_POS[i];
    const r = GEARS[id].r;
    if (placed[i]) return spin(gear(x, y, r), i % 2 ? 1 : -1, r / 12, x, y);
    return `<g data-hotspot="peg" data-i="${i}">
      <circle cx="${x}" cy="${y}" r="${r}" fill="#1a0c04" fill-opacity=".5" stroke="#ffe08a" stroke-width="2.6" stroke-dasharray="7 5"/>
      <circle cx="${x}" cy="${y}" r="11" fill="${metalV("#8a92a2")}" stroke="#20242c" stroke-width="2"/>${knob(x, y, 5, "#c2c8d4")}
    </g>`;
  }).join("");
  return wall("북쪽 · 시계 장치", `
    ${wood(176, 268, 292, 124, tone(OAK, -0.24), { r: 4 })}<rect x="184" y="276" width="276" height="108" rx="2" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2"/>${[[190, 282], [454, 282], [190, 378], [454, 378]].map(([x, y]) => knob(x, y, 4)).join("")}
    <g data-hotspot="clockFace">
      ${glow(400, 170, 205, "#ffd76a", running ? 0.95 : 0.4)}
      ${clockFaceSvg(400, 170, 120, running)}
    </g>
    <g data-hotspot="motor">
      ${ground(122, 402, 66)}
      ${slab(78, 292, 90, 108, IRON, { r: 6 })}<path d="M86 300H160" stroke="#20242c" stroke-width="2"/>${slab(88, 308, 70, 30, "#2e333e", { r: 4, gloss: 0.2 })}
      ${bulb(106, 323, 8.5, running)}<circle cx="138" cy="323" r="11" fill="#fff6dc" stroke="#20242c" stroke-width="2"/><path d="M138 323L${running ? "145 316" : "131 319"}" stroke="#c0392b" stroke-width="2.4" stroke-linecap="round"/>
      ${[350, 360, 370, 380].map((y) => `<path d="M90 ${y}H156" stroke="#20242c" stroke-width="4" stroke-linecap="round"/><path d="M90 ${y + 2}H156" stroke="#a5adbd" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>`).join("")}<rect x="84" y="392" width="16" height="10" fill="#20242c"/><rect x="146" y="392" width="16" height="10" fill="#20242c"/>
      <path d="M94 292V280H128V292" fill="${metal("#8a92a2")}" stroke="#20242c" stroke-width="2"/>
      ${spin(gear(170, 330, 20, "#a5adbd"), 1, 1.6, 170, 330)}
    </g>
    ${pegs}
    <g data-hotspot="output">
      <rect x="414" y="290" width="12" height="40" fill="${metal("#a5adbd")}" stroke="#20242c" stroke-width="2"/>
      ${spin(gear(420, 330, 30, "#a5adbd"), 1, 2.5, 420, 330)}
    </g>
  `);
}

function eastScene(s: GameState) {
  const open = !!s.flags.toolboxOpen;
  const RED = "#d23c34";
  const bracket = (x: number) => `<path d="M${x} 132V166L${x + 24} 134" fill="none" stroke="#20242c" stroke-width="6" stroke-linejoin="round"/><path d="M${x} 132V164L${x + 22} 134" fill="none" stroke="${IRON}" stroke-width="3" stroke-linejoin="round"/>`;
  return wall("동쪽 · 작업대", `
    ${table(120, 272, 520, 402, OAK, { depth: 14, thick: 20, leg: 20, apron: 24 })}
    ${wood(148, 356, 464, 10, tone(OAK, -0.06), { r: 1, gloss: 0.4 })}
    ${bracket(150)}${bracket(366)}${wood(116, 118, 308, 14, OAK, { r: 3, gloss: 0.5 })}
    ${[[150, 34, "#e8b84e"], [184, 44, "#7fae7a"], [220, 30, "#c9704a"]].map(([x, h, c]) => `<path d="M${x} ${118 - +h}h26v${h}h-26Z" fill="${metal(c as string)}" stroke="${tone(c as string, -0.64)}" stroke-width="2"/><rect x="${+x - 2}" y="${112 - +h}" width="30" height="8" rx="2" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="1.6"/><rect x="${+x + 4}" y="${118 - +h * 0.68}" width="18" height="${+h * 0.4}" fill="#fff6dc" opacity=".9"/>`).join("")}
    <g data-hotspot="oilCan">
      ${s.flags.oilTaken ? "" : `<path d="M362 92L404 66L408 72L370 102Z" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><path d="M326 118Q322 88 342 82H360Q380 88 376 118Z" fill="${hg("#a82c22", "#f0685a", "#d23c34", "#8a1e16")}" stroke="#3a0e0a" stroke-width="2.2"/><path d="M328 100Q308 100 312 86Q318 74 336 84" fill="none" stroke="#3a0e0a" stroke-width="6"/><path d="M328 100Q308 100 312 86Q318 74 336 84" fill="none" stroke="#f0685a" stroke-width="2.6"/><rect x="341" y="72" width="20" height="11" rx="2" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><circle cx="351" cy="102" r="8.5" fill="#fff6dc" stroke="#3a0e0a" stroke-width="1.4"/><path d="M351 96Q357 104 351 108Q345 104 351 96Z" fill="#c9983e"/>`}
    </g>
    <g data-hotspot="blueprint" transform="rotate(-4 250 250)">
      <rect x="170" y="224" width="152" height="50" fill="#000" opacity=".28"/>
      <rect x="168" y="220" width="154" height="51" rx="2" fill="${dg("#3f86c8", "#255a96")}" stroke="#12304f" stroke-width="2"/><path d="M174 233H316M174 246H316M174 259H316M194 222V269M220 222V269M246 222V269M272 222V269M298 222V269" stroke="#9fd6ff" stroke-width=".7" opacity=".45"/>
      <circle cx="205" cy="246" r="16" fill="none" stroke="#e6f6ff" stroke-width="2"/><circle cx="231" cy="246" r="8" fill="none" stroke="#e6f6ff" stroke-width="2"/><circle cx="253" cy="246" r="12" fill="none" stroke="#e6f6ff" stroke-width="2"/><path d="M280 236h30M280 246h24M280 256h28" stroke="#e6f6ff" stroke-width="1.8"/>
    </g>
    <g data-hotspot="toolbox">
      ${open
        ? `<path d="M428 214L440 166H570L582 214Z" fill="${vg("#8a1e16", "#c0342c")}" stroke="#3a0e0a" stroke-width="2.6"/><path d="M440 208L449 173H561L570 208Z" fill="#5e1410"/>
           <rect x="434" y="210" width="142" height="26" fill="${vg("#1c0604", "#5e1410")}"/>
           ${s.flags.smallTaken ? "" : `${glow(505, 220, 40)}${gear(505, 220, 16)}`}
           ${slab(428, 230, 154, 42, RED, { r: 4, gloss: 0.5 })}`
        : `${slab(428, 212, 154, 60, RED, { r: 4, gloss: 0.5 })}
           <path d="M428 214L438 194H572L582 214Z" fill="${vg("#f0685a", "#c0342c")}" stroke="#3a0e0a" stroke-width="2.4"/><path d="M470 194V182H540V194" fill="none" stroke="#20242c" stroke-width="9"/><path d="M470 194V182H540V194" fill="none" stroke="#a5adbd" stroke-width="5"/>
           ${[448, 548].map((x) => `<rect x="${x}" y="206" width="14" height="22" rx="2" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.6"/>`).join("")}
           <rect x="474" y="226" width="62" height="32" rx="4" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="2"/><rect x="479" y="231" width="52" height="22" rx="3" fill="#0f2016"/>
           <text x="505" y="248" font-size="16" font-weight="bold" fill="#86ffab" text-anchor="middle">--:--</text>`}
    </g>
    <g data-hotspot="lamp">
      ${glow(690, 156, 130, "#fff0b8", 0.75)}<path d="M690 28V118" stroke="#20242c" stroke-width="5"/><path d="M690 28V118" stroke="${IRON}" stroke-width="2"/>
      <path d="M678 118H702L706 130Q736 136 744 158H636Q644 136 674 130Z" fill="${vg("#4aa277", "#1f5a3d")}" stroke="#0e2c1c" stroke-width="2.4" stroke-linejoin="round"/><path d="M652 150Q662 138 682 134" stroke="#fff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
      <path d="M674 158Q674 176 690 176Q706 176 706 158Z" fill="#fffbe0" stroke="#c9983e" stroke-width="1.6"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const freed = !!s.flags.rustFreed;
  const weight = (x: number, y: number) => `<path d="M${x} 28V${y}" stroke="#20242c" stroke-width="7" stroke-dasharray="9 4"/><path d="M${x} 28V${y}" stroke="#c2a05a" stroke-width="3.6" stroke-dasharray="9 4"/><path d="M${x - 7} ${y}a7 7 0 0 1 14 0" fill="none" stroke="#20242c" stroke-width="4"/>
    <rect x="${x - 23}" y="${y}" width="46" height="78" rx="8" fill="${metal(IRON)}" stroke="#20242c" stroke-width="2.4"/><path d="M${x - 22} ${y + 14}H${x + 22}M${x - 22} ${y + 64}H${x + 22}" stroke="#20242c" stroke-width="2" opacity=".6"/><rect x="${x - 13}" y="${y + 26}" width="26" height="26" rx="4" fill="#4a5160" stroke="#20242c" stroke-width="1.6"/><circle cx="${x}" cy="${y + 39}" r="6" fill="${ball("#c2c8d4")}"/>`;
  return wall("서쪽 · 녹슨 톱니와 추", `
    <g data-hotspot="weights">${weight(130, 296)}${weight(200, 214)}</g>
    <g data-hotspot="rustyGear">
      ${wood(426, 136, 208, 208, tone(OAK, -0.3), { r: 4, dir: "v" })}<path d="M426 206H634M426 276H634" stroke="#1c0e06" stroke-width="2.4"/>
      <rect x="426" y="136" width="208" height="208" rx="4" fill="none" stroke="#20242c" stroke-width="11"/><rect x="426" y="136" width="208" height="208" rx="4" fill="none" stroke="${IRON}" stroke-width="6.5"/>${[[426, 136], [634, 136], [426, 344], [634, 344]].map(([x, y]) => knob(x, y, 5.5, "#a5adbd")).join("")}
      ${s.flags.bigTaken ? knob(530, 240, 10, "#a5adbd") : gear(530, 240, 78, freed ? "#e0ab48" : "#c06a3c")}
      ${!freed && !s.flags.bigTaken ? `<g fill="#7a3417" opacity=".75"><path d="M486 196q14 -12 24 0q6 14 -8 18q-20 2 -16 -18ZM556 262q12 -8 20 2q4 12 -8 14q-16 0 -12 -16ZM512 292q8 -6 14 0q4 8 -4 10q-12 0 -10 -10ZM574 208q8 -4 12 2q2 8 -6 8q-8 -2 -6 -10Z"/></g><g fill="#e59a5a" opacity=".7"><circle cx="494" cy="202" r="3"/><circle cx="562" cy="266" r="2.6"/><circle cx="548" cy="190" r="2.4"/><circle cx="496" cy="262" r="2.6"/></g>` : ""}
      ${freed && !s.flags.bigTaken ? `<path d="M484 186l4 -10l4 10l10 4l-10 4l-4 10l-4 -10l-10 -4Z" fill="#fff6c8"/>` : ""}
    </g>
    <g data-hotspot="note"><g transform="rotate(4 315 185)">
      ${paper(270, 150, 92, 72)}${scribble(281, 172, 70, 4, 11)}<circle cx="316" cy="155" r="6" fill="${ball("#d8443a")}" stroke="#5a1410" stroke-width="1.4"/></g>
    </g>
  `);
}

function southScene(s: GameState) {
  const running = !!s.flags.clockRunning;
  const arch = "M320 402V190A80 80 0 0 1 480 190V402Z";
  const door = s.flags.doorOpen
    ? `<path d="${arch}" fill="${vg("#8fc4f2", "#ffe2b8", "#fff2d0")}"/><circle cx="440" cy="196" r="19" fill="#fff6c8"/>${glow(440, 196, 60, "#fff0b0", 0.8)}
       <path d="M320 330Q360 308 402 322T480 316V402H320Z" fill="#8cc46c"/><path d="M372 402Q386 360 404 326Q412 362 432 402Z" fill="#e6d2a0"/>
       <path d="M320 402V190Q322 156 344 134L362 156V394Z" fill="${hg("#3a404c", IRON)}" stroke="#14161c" stroke-width="2.6"/><path d="M326 230L360 236M326 310L360 312" stroke="#14161c" stroke-width="6"/>`
    : `<path d="${arch}" fill="${vg("#8a92a2", "#5a6170")}" stroke="#14161c" stroke-width="3.4"/><path d="M366 118V402M434 118V402" stroke="#14161c" stroke-width="2" opacity=".5"/>
       <path d="M328 398V192A72 72 0 0 1 400 119" fill="none" stroke="#fff" stroke-width="2.4" opacity=".35"/>
       ${[206, 322, 374].map((y) => `<rect x="321" y="${y}" width="158" height="15" fill="${metalV("#7a8292")}" stroke="#14161c" stroke-width="1.8"/>${[332, 356, 380, 420, 444, 468].map((x) => `<circle cx="${x}" cy="${y + 7.5}" r="3" fill="#c2c8d4" stroke="#14161c" stroke-width="1"/>`).join("")}`).join("")}
       <circle cx="400" cy="270" r="36" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="2.4"/><circle cx="400" cy="270" r="29" fill="#fff6e0" stroke="#3a240c" stroke-width="2"/>${Array.from({ length: 12 }, (_, i) => `<path d="M400 244v${i % 3 ? 3 : 6}" stroke="#3a2a14" stroke-width="${i % 3 ? 1.4 : 2.4}" transform="rotate(${i * 30} 400 270)"/>`).join("")}
       ${clockHands(400, 270, running ? 12 : STOPPED.h, running ? 0 : STOPPED.m, "#1a1410", 0.26)}
       ${bulb(456, 292, 7, running)}<path d="M462 338a9 9 0 1 1 -0.1 0" fill="none" stroke="#14161c" stroke-width="6"/><path d="M462 338a9 9 0 1 1 -0.1 0" fill="none" stroke="${GOLD}" stroke-width="3"/>`;
  const stone = "#d6c7a6";
  const arc = Array.from({ length: 13 }, (_, i) => {
    const a0 = Math.PI + (i * Math.PI) / 13, a1 = Math.PI + ((i + 1) * Math.PI) / 13;
    const p = (r: number, a: number) => `${(400 + r * Math.cos(a)).toFixed(1)} ${(190 + r * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(80, a0)}L${p(106, a0)}L${p(106, a1)}L${p(80, a1)}Z" fill="${tone(stone, i % 2 ? 0.1 : -0.08)}" stroke="#4e442e" stroke-width="1.8"/>`;
  }).join("") + Array.from({ length: 7 }, (_, i) => [294, 480].map((x) => slab(x, 190 + i * 30.3, 26, 30.3, tone(stone, (i + (x > 400 ? 1 : 0)) % 2 ? 0.1 : -0.08), { line: 1.8, r: 1 })).join("")).join("");
  const cab = s.flags.cabinetOpen
    ? `${wood(578, 200, 144, 200, OAK, { dir: "v", r: 3 })}<rect x="590" y="212" width="120" height="176" fill="${vg("#120904", "#40281a")}" stroke="#1c0e06" stroke-width="2"/>${wood(590, 322, 120, 8, OAK, { r: 0 })}
       ${s.flags.midTaken ? "" : `${glow(650, 294, 52)}${gear(650, 294, 26)}`}
       <path d="M722 202L758 190V412L722 400Z" fill="${hg(tone(OAK, -0.05), tone(OAK, 0.2))}" stroke="#2a1408" stroke-width="2.4"/><path d="M728 214L752 206V396L728 388Z" fill="none" stroke="#2a1408" stroke-width="2" opacity=".7"/>`
    : `${wood(578, 200, 144, 200, OAK, { dir: "v", r: 3 })}
       <rect x="592" y="224" width="116" height="48" rx="5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
       ${[0, 1, 2, 3].map((i) => `<rect x="${598 + i * 26.5}" y="231" width="24" height="34" rx="3" fill="${vg("#e6d8b4", "#ffffff", "#dccca4")}" stroke="#5a3e12" stroke-width="1.6"/><text x="${610 + i * 26.5}" y="255" font-size="18" text-anchor="middle" fill="#8a6a3a" font-weight="bold">?</text>`).join("")}
       <rect x="604" y="282" width="92" height="24" rx="4" fill="#fff6dc" stroke="#5a3e12" stroke-width="1.6"/><text x="650" y="300" font-size="15" font-weight="bold" text-anchor="middle" fill="#5a2a10">지나온 길</text>
       ${bevel(592, 316, 116, 70, OAK, 7)}${knob(692, 351, 5)}`;
  return wall("남쪽 · 철문과 기억 상자", `
    ${ground(400, 402, 122)}${arc}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="cabinet">${ground(650, 402, 88)}${cab}<path d="M566 186H734L726 202H574Z" fill="${vg(tone(OAK, 0.34), OAK, tone(OAK, -0.28))}" stroke="#2a1408" stroke-width="2"/></g>
    <g data-hotspot="bellRope">
      <path d="M150 28V320" stroke="#5a3e1c" stroke-width="11"/><path d="M150 28V320" stroke="#d9ac68" stroke-width="7"/><path d="M150 30V320" stroke="#8a6230" stroke-width="7" stroke-dasharray="2.4 6"/>
      <path d="M140 316H160L164 326H136Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><path d="M137 326H163L168 366Q150 374 132 366Z" fill="${hg("#a8262c", "#f0585a", "#8f1c22")}" stroke="#3a0c10" stroke-width="2"/>${[142, 150, 158].map((x) => `<path d="M${x} 328V366" stroke="#6a1218" stroke-width="1.6"/>`).join("")}
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const clocktower: Room = {
  id: "clocktower",
  title: "시계탑 꼭대기",
  intro: "멈춰 버린 거대한 시계 뒤편, 시계탑 꼭대기다. 시계를 다시 움직여야 문이 열릴 것 같다. ◀ ▶ 로 둘러보자.",
  story: toClockTower,
  startScene: "south",
  view3d: () => import("./clocktower3d").then((m) => m.createClockTower3D()),
  winMessage: "덜컹, 철문의 자물쇠가 풀렸다. 문 밖으로 새벽빛이 쏟아진다… 그런데 계단은 아래로 이어져 있다. 시계탑을 빠져나왔다!",

  items: {
    gearS: { name: "작은 톱니", icon: "⚙️", description: "손바닥만 한 작은 톱니바퀴." },
    gearM: { name: "중간 톱니", icon: "⚙️", description: "중간 크기 톱니바퀴." },
    gearL: { name: "큰 톱니", icon: "⚙️", description: "묵직한 큰 톱니바퀴." },
    oilCan: { name: "기름통", icon: "🛢️", description: "기계용 기름. 녹슨 곳에 쓰면 좋겠다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 북쪽: 시계 장치 */
    clockFace(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("시계가 힘차게 째깍거린다. 바늘은 딱 12시를 가리킨다.");
      ctx.say(`거대한 시계 숫자판이다. 바늘은 ${STOPPED.h}시 ${STOPPED.m}분에 멈춰 있다. 하나가 떠난 그 시간이다.`);
    },
    motor(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("시계 모터가 힘차게 돌고 있다.");
      ctx.say("시계 모터. 힘은 남아 있지만, 시계까지 이어줄 톱니가 빠져 있다.");
    },
    output(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("시계 바늘로 이어지는 톱니. 옆 톱니와 함께 빙글빙글 돈다.");
      ctx.say("시계 바늘로 이어지는 톱니. 왼쪽 모터 사이에 톱니를 끼우는 막대가 세 개 있다.");
    },
    peg(ctx) {
      const i = Number(ctx.el.getAttribute("data-i"));
      const now = ctx.state.inputs.pegs?.[i] as GearId | undefined;
      if (now) return ctx.say(ctx.flag("clockRunning") ? `${GEARS[now].name}가 힘차게 돌고 있다.` : `${GEARS[now].name}를 끼운 막대다. 딱 맞게 끼워져 있다.`);
      const sel = ctx.selected() as GearId | null;
      if (!sel || !(sel in GEARS)) {
        ctx.play("locked");
        return ctx.say("톱니가 빠진 막대다. 막대 둘레에 그려진 원의 크기를 잘 보자.");
      }
      if (PEGS[i] !== sel) {
        ctx.play("wrong");
        ctx.effect("shake");
        return ctx.say(`${GEARS[sel].name}는 이 막대에 맞지 않는다. 옆 톱니와 맞물리지 않아.`);
      }
      const placed = (ctx.state.inputs.pegs ??= ["", "", ""]);
      placed[i] = sel;
      ctx.consume(sel);
      ctx.play("gear");
      if (placed.every(Boolean)) {
        ctx.set("clockRunning");
        ctx.play("bell");
        ctx.effect("flash");
        return ctx.say("마지막 톱니가 맞물리자 시계가 움직이기 시작했다! 뎅— 뎅— 종소리와 함께 어딘가에서 자물쇠 풀리는 소리가 들린다.");
      }
      ctx.say(`${GEARS[sel].name}를 막대에 끼웠다. 딱 맞는다!`);
    },

    /* 동쪽: 작업대 */
    oilCan(ctx) {
      if (ctx.flag("oilTaken")) return ctx.say("선반은 비어 있다.");
      ctx.set("oilTaken");
      ctx.give("oilCan");
      ctx.say("🛢️ 선반에서 기름통을 얻었다!");
    },
    blueprint(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>시계 장치 설계도</h3>
        ${svg(`<rect width="380" height="200" fill="#2b5a8a"/>
          <g fill="none" stroke="#9fd6ff" stroke-width="2">
            <rect x="12" y="70" width="50" height="60"/>
            ${gearPath(110, 100, 46)}${gearPath(175, 100, 22)}${gearPath(228, 100, 34)}${gearPath(305, 100, 28)}
          </g>
          <text x="37" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">모터</text>
          <text x="305" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">바늘</text>
          ${[[110, "큰 것"], [175, "작은 것"], [228, "중간 것"]].map(([x, t]) => `<text x="${x}" y="172" fill="#e3f4ff" font-size="13" text-anchor="middle" font-weight="bold">${t}</text>`).join("")}`, "0 0 380 200")}
        <p>톱니 세 개가 모터와 바늘 사이를 잇는다.</p>`);
      ctx.say("시계 장치 설계도다.");
    },
    lamp(ctx) {
      ctx.say("전등이 작업대를 비춘다. 모서리에 새끼손가락을 건 두 손이 새겨져 있다. 누군가 여기서 약속을 했나 보다.");
    },
    toolbox(ctx) {
      if (ctx.flag("toolboxOpen")) {
        if (ctx.flag("smallTaken")) return ctx.say("공구함엔 녹슨 나사뿐이다.");
        ctx.set("smallTaken");
        ctx.give("gearS");
        return ctx.say("⚙️ 공구함에서 작은 톱니를 찾았다!");
      }
      openLock(ctx, {
        id: "toolbox",
        kind: "keypad",
        title: "공구함",
        desc: "뚜껑에 새겨진 글: <i>「시간이 멈춘 그때」</i>",
        answer: TOOLBOX_CODE,
        mask: "__:__",
        tone: "steel",
        onOpen: () => ctx.set("toolboxOpen"),
        success: "철컥! 공구함이 열렸다.",
        fail: "삐빅! 시간이 틀렸다.",
      });
      ctx.say("시간을 입력하는 자물쇠가 달린 공구함이다.");
    },

    /* 서쪽 */
    weights(ctx) {
      ctx.say("시계를 움직이는 무거운 추가 쇠사슬에 매달려 있다.");
    },
    note(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>벽의 쪽지</h3>
        <div class="letter"><p>이 시계는 내 저택의 심장이오.<br/>심장이 다시 뛰면, 마지막 문이 열릴 것이오.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("벽에 쪽지가 붙어 있다.");
    },
    rustyGear(ctx) {
      if (ctx.flag("bigTaken")) return ctx.say("톱니를 뺀 빈 막대만 남았다.");
      if (ctx.flag("rustFreed")) {
        ctx.set("bigTaken");
        ctx.give("gearL");
        return ctx.say("⚙️ 큰 톱니를 막대에서 빼냈다!");
      }
      if (ctx.selected() === "oilCan") {
        ctx.consume("oilCan");
        ctx.set("rustFreed");
        ctx.play("water");
        return ctx.say("녹슨 톱니에 기름을 듬뿍 발랐다. 끼익… 이제 움직인다!");
      }
      ctx.play("locked");
      if (ctx.has("oilCan")) return ctx.say("가방에서 기름통을 선택하고 톱니를 눌러보자.");
      ctx.say("커다란 톱니가 녹슬어 꿈쩍도 하지 않는다.");
    },

    /* 남쪽 */
    bellRope(ctx) {
      ctx.play("bell");
      ctx.say("밧줄을 당기자 머리 위 어딘가에서 종이 울렸다. 뎅—");
    },
    cabinet(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (ctx.flag("midTaken")) return ctx.say("상자 안은 비어 있다.");
        ctx.set("midTaken");
        ctx.give("gearM");
        return ctx.say("⚙️ 기억 상자 안에서 중간 톱니를 찾았다!");
      }
      openLock(ctx, {
        id: "memoryBox",
        kind: "dial",
        title: "기억 상자",
        desc: "판에 새겨진 글: <i>「손님, 당신이 지나온 길을 기억하시오?」</i>",
        answer: MEMORY_ANSWER,
        alphabet: MEMORY_SYMBOLS,
        onOpen: () => ctx.set("cabinetOpen"),
        success: "딸깍! 기억 상자가 열렸다.",
        fail: "아니다. 지나온 길을 차근차근 떠올려보자.",
      });
      ctx.say("그림 네 칸을 맞추는 자물쇠가 달린 상자다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.flag("clockRunning")) {
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      ctx.say("무거운 철문. 가운데 작은 시계가 북쪽 큰 시계와 같은 시간에 멈춰 있다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const placed = (s.inputs.pegs ?? []).filter(Boolean).length;
    if (!f.toolboxOpen)
      return [
        "동쪽 공구함 뚜껑에 '시간이 멈춘 그때'라고 적혀 있지. 이 탑에서 멈춘 건 뭘까?",
        "북쪽 큰 시계(남쪽 철문의 작은 시계도 같아)가 멈춘 시간을 시·분 두 자리씩, 4자리로 공구함에 넣어.",
        `시계는 ${STOPPED.h}시 ${STOPPED.m}분에 멈춰 있어. 동쪽 공구함에 ${TOOLBOX_CODE}을 누르고 확인.`,
      ];
    if (!f.smallTaken)
      return ["열린 공구함 안을 확인해봐.", "공구함 안에 톱니 하나가 있어.", "동쪽의 열린 공구함을 눌러 작은 톱니를 챙겨."];
    if (!f.oilTaken && !f.rustFreed)
      return [
        "서쪽에 녹슬어 꿈쩍 않는 게 있었지. 녹엔 뭐가 좋을까?",
        "동쪽 작업대 위쪽 선반을 봐.",
        "동쪽 작업대 위 선반의 기름통을 눌러 챙겨.",
      ];
    if (!f.rustFreed)
      return [
        "기름은 녹슨 곳에 쓰는 거지.",
        "서쪽 벽의 커다란 녹슨 톱니에 기름을 발라봐.",
        "기름통을 선택하고 서쪽 녹슨 톱니를 눌러.",
      ];
    if (!f.bigTaken)
      return ["녹이 풀렸어. 이제 움직일 수 있겠지?", "녹을 푼 톱니는 막대에서 뺄 수 있어.", "서쪽 톱니를 한 번 더 눌러 큰 톱니를 챙겨."];
    if (!f.cabinetOpen)
      return [
        "남쪽 기억 상자는 '당신이 지나온 길'을 묻고 있어. 이 저택에서 거쳐온 곳들을 떠올려봐.",
        "그림 하나하나가 지금까지 탈출한 방을 뜻해. 지나온 방 네 곳을 순서대로 맞추면 돼. 톱니(⚙️)는 지금 이 방이라 안 들어가.",
        "기억 상자 네 칸을 📖 · 🌱 · ⭐ · 🎵 (서재 → 온실 → 천문대 → 음악실)로 맞추고 '열기'.",
      ];
    if (!f.midTaken)
      return ["열린 기억 상자 안을 확인해봐.", "상자 안에 마지막 톱니가 있어.", "남쪽의 열린 기억 상자를 눌러 중간 톱니를 챙겨."];
    if (placed < 3)
      return [
        "톱니 세 개가 다 모였어. 북쪽 시계 장치의 빈 막대를 봐.",
        "빈 막대마다 둘레에 원이 그려져 있어. 그 원과 크기가 같은 톱니가 맞는 톱니야. 동쪽 작업대 설계도에도 '큰 것 · 작은 것 · 중간 것'이라고 적혀 있어.",
        "북쪽 빈 막대에 왼쪽부터 큰 톱니 · 작은 톱니 · 중간 톱니를 하나씩 선택해서 끼워.",
      ];
    return [
      "시계가 다시 뛰기 시작했어! 자물쇠 풀리는 소리 들었지?",
      "남쪽 철문이 이제 열려 있어.",
      "남쪽 철문을 눌러 나가!",
    ];
  },
  meta: {
    difficulty: 3,
    fear: 2,
    minutes: 14,
    lockRatio: 45,
    tagline: "멈춘 시계탑, 저택의 심장을 다시 뛰게 하라",
  },
};
