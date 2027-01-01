import { gift } from "../engine/easy";
import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { josa } from "../engine/josa";
import { toObservatory } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, candle, defs, dg, frame, glow, ground, hg, knob, light, metal, metalV, moulding, panelling, paper, pattern, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 등불 4개: 누르면 자기와 양옆이 함께 바뀐다. 모두 켜면 성공 */
export let LANTERN_START = ["1", "0", "0", "1"];

/** 달의 밝은 부분: 0 초승달 · 1 반달 · 2 볼록달 · 3 보름달 */
export function moonLit(i: number, x: number, y: number, r: number) {
  const back = [`A${r * 0.45} ${r} 0 0 0 ${x} ${y - r}`, "Z", `A${r * 0.45} ${r} 0 0 1 ${x} ${y - r}`, `A${r} ${r} 0 0 1 ${x} ${y - r}`][i];
  return `M${x} ${y - r} A${r} ${r} 0 0 1 ${x} ${y + r} ${back}`;
}

/** 별자리 (좌표는 각자 왼쪽 위 기준) */
interface Constellation { name: string; pts: number[][]; edges: number[][] }
export const CONST: Record<string, Constellation> = {
  triangle: { name: "삼각 별자리", pts: [[0, 50], [30, 0], [55, 45]], edges: [[0, 1], [1, 2], [2, 0]] },
  dipper: {
    name: "국자 별자리",
    pts: [[0, 0], [20, 5], [38, 15], [55, 28], [60, 55], [85, 60], [88, 32]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
  cross: { name: "십자 별자리", pts: [[25, 30], [25, 0], [25, 70], [0, 25], [50, 25]], edges: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  w: { name: "W 별자리", pts: [[0, 0], [18, 30], [36, 8], [54, 32], [72, 4]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
};
/** 망원경으로 보이는 순서 (왼쪽→오른쪽). 별 개수를 이으면 상자 비밀번호 */
let SKY = [
  { id: "triangle", x: 30, y: 120 },
  { id: "dipper", x: 92, y: 66 },
  { id: "cross", x: 215, y: 162 },
];
const chestCode = () => SKY.map((s) => CONST[s.id].pts.length).join("");

/** 다시 할 때 바뀌는 답 (0 = 처음 답). 별자리는 둥근 하늘 안에 서로 겹치지 않게, 배경의 작은 별과 헷갈리지 않는 자리에 놓는다 */
const VERSIONS = [
  { lanterns: ["1", "0", "0", "1"], sky: [{ id: "triangle", x: 30, y: 120 }, { id: "dipper", x: 92, y: 66 }, { id: "cross", x: 215, y: 162 }] }, // 375 · 등불 모두 한 번씩
  { lanterns: ["0", "0", "1", "0"], sky: [{ id: "dipper", x: 26, y: 146 }, { id: "w", x: 122, y: 80 }, { id: "triangle", x: 212, y: 135 }] }, // 753 · 등불 둘째, 넷째
  { lanterns: ["0", "1", "1", "1"], sky: [{ id: "cross", x: 44, y: 120 }, { id: "triangle", x: 112, y: 58 }, { id: "dipper", x: 173, y: 153 }] }, // 537 · 등불 첫째, 셋째, 넷째
];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

/** 매번 같은 배치가 나오는 의사 난수 */
function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function starfield(x: number, y: number, w: number, h: number, n: number, seed: number) {
  const r = rand(seed);
  return Array.from({ length: n }, () =>
    `<circle cx="${(x + r() * w).toFixed(1)}" cy="${(y + r() * h).toFixed(1)}" r="${(0.6 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`
  ).join("");
}

function starShape(cx: number, cy: number, R: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return pts;
}

function drawConst(id: string, x: number, y: number, s = 1, color = "#fff6c8") {
  const c = CONST[id];
  const p = c.pts.map(([px, py]) => [x + px * s, y + py * s]);
  const lines = c.edges
    .map(([a, b]) => `<line x1="${p[a][0]}" y1="${p[a][1]}" x2="${p[b][0]}" y2="${p[b][1]}" stroke="${color}" stroke-width="1" opacity="0.35"/>`)
    .join("");
  const stars = p.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="${3.2 * Math.sqrt(s)}" fill="${color}"/>`).join("");
  return lines + stars;
}

const LOOK: Look = { light: "#e8ecff", lightPower: 0.42, edge: "#070b26", edgePower: 0.42, tagBg: "#0c1030", tagFg: "#e6ecff", tagY: 32 };
const OAK = "#93604a";
const GOLD = "#e0b354";
const MOONSTONE = "#9aa6d8";

function wall(label: string, inner: string) {
  const star = (x: number, y: number, r: number) => `<polygon points="${starShape(x, y, r, r * 0.42)}"/>`;
  const wallpaper = pattern("obPaper", 96, 92, `<rect width="96" height="92" fill="#3f52b4"/><rect width="48" height="92" fill="#384aa6"/><path d="M0 0V92M48 0V92" stroke="#6478d8" stroke-width="1.2" opacity=".5"/><g fill="#f2d384">${star(24, 22, 7)}${star(72, 68, 7)}</g><g fill="#cdd8ff" opacity=".75"><circle cx="72" cy="20" r="1.8"/><circle cx="24" cy="66" r="1.8"/><circle cx="10" cy="44" r="1.2"/><circle cx="58" cy="44" r="1.2"/><circle cx="86" cy="46" r="1.2"/><circle cx="38" cy="88" r="1.2"/></g>`);
  return svg(`${sceneDefs("ob", LOOK)}
    <rect width="800" height="300" fill="${wallpaper}"/>
    <rect width="800" height="300" fill="${vg("#0a1040", "#3f52b4")}" opacity=".28"/>
    ${panelling(300, 102, OAK)}
    ${moulding(0, 26, GOLD)}
    ${boards(402, "#94614a", 6)}
    ${objects("ob", inner)}${finish("ob", label, LOOK)}`);
}

/** 등불 네 개가 켜져 있는지. 그리기만 할 때는 저장값을 건드리지 않는다 */
const lanterns = (s: GameState) => s.inputs.lanterns ?? [...LANTERN_START];

/** 지금 모양에서 모두 켜려면 한 번씩 눌러야 하는 등불 (왼쪽부터 0). 등불 네 개짜리는 언제나 딱 한 가지 답이 있다 */
function lanternPlan(s: GameState): number[] {
  for (let m = 0; m < 16; m++) {
    const lit = lanterns(s).map((v) => v === "1");
    const press = [0, 1, 2, 3].filter((i) => m & (1 << i));
    for (const i of press) for (const j of [i - 1, i, i + 1]) if (j in lit) lit[j] = !lit[j];
    if (lit.every(Boolean)) return press;
  }
  return [];
}

/* ───────────────────────── 장면 ───────────────────────── */

/** 별이 뜬 밤하늘 */
const NIGHT = () => vg("#101a52", "#26398c", "#4a5cb4");

function northScene(s: GameState) {
  const leg = (x: number) => `<path d="M400 296L${x} 398" stroke="#3a2416" stroke-width="12" stroke-linecap="round"/><path d="M400 296L${x} 398" stroke="${tone(OAK, 0.18)}" stroke-width="8" stroke-linecap="round"/><path d="M${398} 296L${x - 2} 396" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".4"/>`;
  return wall("북쪽 · 망원경", `
    <rect x="330" y="0" width="140" height="250" fill="${NIGHT()}"/>
    ${starfield(332, 4, 136, 240, 46, 7)}
    <path d="M330 0L330 250L470 90V0Z" fill="#fff" opacity=".05"/>
    ${[320, 468].map((x) => `<rect x="${x}" y="0" width="12" height="262" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}<rect x="320" y="248" width="160" height="14" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
    <g data-hotspot="telescope">
      ${ground(400, 402, 92)}
      ${leg(400)}${leg(338)}${leg(462)}
      <path d="M364 356H436" stroke="#3a2416" stroke-width="7"/><path d="M364 356H436" stroke="${GOLD}" stroke-width="4"/>
      <g transform="translate(400 300) rotate(-62)">
        <rect x="-50" y="-18" width="206" height="36" rx="5" fill="${metalV("#c8923a")}" stroke="#4a300c" stroke-width="2.6"/>
        <path d="M-46 -11H152" stroke="#fff" stroke-width="3" opacity=".5"/>
        ${[-20, 58, 128].map((x) => `<rect x="${x}" y="-20.5" width="13" height="41" rx="2" fill="${metalV("#f0cf7a")}" stroke="#4a300c" stroke-width="2"/>`).join("")}
        <rect x="150" y="-25" width="32" height="50" rx="5" fill="${metalV("#e0b354")}" stroke="#4a300c" stroke-width="2.6"/><rect x="178" y="-21" width="7" height="42" rx="3" fill="${vg("#dff2ff", "#8fc4ee")}" stroke="#4a300c" stroke-width="1.8"/>
        <rect x="-74" y="-10" width="26" height="20" rx="2" fill="${s.flags.lensOn ? metalV("#e0b354") : metalV("#4a4a5c")}" stroke="#2a1c08" stroke-width="2"/>
        ${s.flags.lensOn ? `<circle cx="-77" cy="0" r="16" fill="${light("#bfe6ff", 0.9)}"/><circle cx="-77" cy="0" r="8.5" fill="${ball("#9fd6ff")}" stroke="#2a5a80" stroke-width="1.6"/>` : `<rect x="-79" y="-7" width="6" height="14" rx="2" fill="#16161f"/>`}
        <rect x="4" y="-34" width="64" height="11" rx="3" fill="${metalV("#c8923a")}" stroke="#4a300c" stroke-width="1.8"/><path d="M16 -24V-17M56 -24V-17" stroke="#4a300c" stroke-width="4"/>
      </g>
      ${knob(400, 300, 13, "#c8923a")}
    </g>
    <g data-hotspot="globeLamp">
      ${ground(650, 402, 58)}
      ${glow(650, 300, 86, "#fff0b8", 0.85)}
      <path d="M616 398Q618 386 638 384L643 346H657L662 384Q682 386 684 398V402H616Z" fill="${metal(OAK)}" stroke="#3a2416" stroke-width="2"/><ellipse cx="650" cy="338" rx="42" ry="8" fill="${vg(tone(OAK, 0.34), OAK)}" stroke="#3a2416" stroke-width="2"/><path d="M608 338V344Q650 358 692 344V338" fill="${tone(OAK, -0.16)}" stroke="#3a2416" stroke-width="2"/>
      <path d="M634 334Q636 326 650 326Q664 326 666 334Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
      <circle cx="650" cy="301" r="28" fill="${ball("#f7e6ae")}" stroke="#a8894a" stroke-width="2"/>${[[640, 292, 6], [660, 306, 7], [644, 314, 4], [662, 288, 3.4], [634, 304, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#d9c07c" opacity=".75"/><path d="M${x - r * 0.8} ${y - r * 0.4}A${r} ${r} 0 0 1 ${x + r * 0.5} ${y - r * 0.8}" fill="none" stroke="#a8894a" stroke-width="1.2"/>`).join("")}
    </g>
  `);
}

function westScene(s: GameState) {
  const lit = lanterns(s);
  const on = !!s.flags.lightsOn;
  const iron = "#b8863a";
  const lamps = lit.map((v, i) => {
    const x = 190 + i * 140;
    const isOn = v === "1";
    return `<g data-hotspot="lantern" data-i="${i}"><rect x="${x - 34}" y="40" width="68" height="100" fill="transparent"/>
      <path d="M${x} 0V50" stroke="#4a300c" stroke-width="5"/><path d="M${x} 0V50" stroke="#e8c67a" stroke-width="2.4" stroke-dasharray="6 3"/>
      ${isOn ? glow(x, 94, 84, "#ffd76a", 0.95) : ""}
      <circle cx="${x}" cy="50" r="6" fill="none" stroke="#4a300c" stroke-width="5"/><circle cx="${x}" cy="50" r="6" fill="none" stroke="${tone(iron, 0.3)}" stroke-width="2.4"/>
      <path d="M${x - 10} 56H${x + 10}L${x + 25} 70H${x - 25}Z" fill="${metal(iron)}" stroke="#4a300c" stroke-width="2"/>
      <rect x="${x - 19}" y="70" width="38" height="48" fill="${isOn ? vg("#fff6c4", "#ffd24e", "#ffb52e") : dg("#5a6596", "#2c3560", "#3d4880")}" stroke="#4a300c" stroke-width="2"/>
      ${isOn ? `<path d="M${x} 80Q${x + 10} 96 ${x + 6} 106Q${x} 113 ${x - 6} 106Q${x - 10} 96 ${x} 80Z" fill="#fff" opacity=".9"/><path d="M${x} 90Q${x + 5} 99 ${x + 3} 106Q${x} 109 ${x - 3} 106Q${x - 5} 99 ${x} 90Z" fill="#ff9a2e"/>` : `<rect x="${x - 4}" y="100" width="8" height="16" fill="#cfc4a4"/><path d="M${x} 100V95" stroke="#111" stroke-width="1.6"/><path d="M${x - 14} 112L${x + 4} 74H${x + 11}L${x - 7} 112Z" fill="#fff" opacity=".2"/>`}
      <path d="M${x - 19} 70V118M${x + 19} 70V118M${x - 6.5} 70V118M${x + 6.5} 70V118" stroke="#4a300c" stroke-width="3.4"/><path d="M${x - 19} 70V118M${x + 19} 70V118M${x - 6.5} 70V118M${x + 6.5} 70V118" stroke="${tone(iron, 0.35)}" stroke-width="1.5"/>
      <rect x="${x - 24}" y="117" width="48" height="9" rx="3" fill="${metal(iron)}" stroke="#4a300c" stroke-width="2"/>${knob(x, 130, 4, iron)}
    </g>`;
  }).join("");

  const planets = [
    { rx: 60, ry: 12, a: 0.6, r: 6, c: "#cfae88" },
    { rx: 92, ry: 18, a: 2.4, r: 8, c: "#eab35c" },
    { rx: 124, ry: 24, a: 4.0, r: 9.5, c: "#4f96e6" },
    { rx: 156, ry: 30, a: 5.3, r: 7, c: "#d95f42" },
  ];
  const orbits = (front: boolean) => planets.map((p) => {
    const d = `M${400 - p.rx} 260A${p.rx} ${p.ry} 0 0 ${front ? 0 : 1} ${400 + p.rx} 260`;
    return `<path d="${d}" fill="none" stroke="#4a300c" stroke-width="4.6"/><path d="${d}" fill="none" stroke="#e8c067" stroke-width="2.4"/>`;
  }).join("");
  const dots = planets.map((p) => `<circle cx="${(400 + p.rx * Math.cos(p.a)).toFixed(1)}" cy="${(260 + p.ry * Math.sin(p.a)).toFixed(1)}" r="${p.r}" fill="${ball(p.c)}" stroke="${tone(p.c, -0.6)}" stroke-width="1.6"/>`).join("");
  const drawer = on
    ? `<rect x="370" y="340" width="60" height="28" fill="${vg("#120904", "#40281c")}" stroke="#2a1810" stroke-width="2"/>
       ${s.flags.lensTaken ? "" : `${glow(400, 353, 26, "#bfe6ff", 0.9)}<circle cx="400" cy="353" r="10" fill="${ball("#9fd6ff")}" stroke="#e8c067" stroke-width="3"/>`}
       ${wood(364, 364, 72, 11, OAK, { r: 2, gloss: 0.5 })}`
    : `${bevel(370, 340, 60, 28, OAK, 4)}${knob(400, 354, 3.6)}`;

  return wall("서쪽 · 등불", `
    ${lamps}
    <g data-hotspot="orrery">
      ${ground(400, 402, 74)}
      ${wood(358, 334, 84, 66, OAK, { r: 2 })}${wood(350, 322, 100, 13, OAK, { r: 3, gloss: 0.5 })}${wood(352, 390, 96, 12, tone(OAK, -0.1), { r: 2 })}
      ${drawer}
      ${on ? glow(400, 260, 110, "#ffe07a", 0.8) : ""}
      ${orbits(false)}
      <path d="M396 276H404L406 312Q418 314 420 323H380Q382 314 394 312Z" fill="${metal(GOLD)}" stroke="#4a300c" stroke-width="1.8"/>
      <circle cx="400" cy="260" r="19" fill="${ball(on ? "#ffd23f" : "#b39a48")}" stroke="#5a3e12" stroke-width="2"/>
      ${orbits(true)}${dots}
    </g>
  `);
}

function eastScene(s: GameState) {
  const band = (x: number, y: number, h: number) => `<rect x="${x}" y="${y}" width="11" height="${h}" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.5"/><circle cx="${x + 5.5}" cy="${y + 8}" r="1.8" fill="#fff3c4"/><circle cx="${x + 5.5}" cy="${y + h - 8}" r="1.8" fill="#fff3c4"/>`;
  const chest = s.flags.chestOpen
    ? `${ground(660, 402, 84)}
       <path d="M598 340Q600 286 612 280H708Q720 286 722 340Z" fill="${vg(tone(OAK, -0.3), tone(OAK, -0.05))}" stroke="#2e1a10" stroke-width="2.4"/><path d="M604 336Q606 296 616 290H704Q714 296 716 336Z" fill="#40281c"/>
       <rect x="598" y="336" width="124" height="22" fill="${vg("#120904", "#4a2f20")}"/>
       ${s.flags.keyTaken ? "" : `${glow(660, 338, 44)}<polygon points="${starShape(660, 338, 17, 7.4)}" fill="${ball("#ffd23f")}" stroke="#7a5410" stroke-width="2" stroke-linejoin="round"/>`}
       ${wood(588, 352, 144, 48, OAK, { r: 3 })}<path d="M588 368H732M588 384H732" stroke="#2e1a10" stroke-width="1.6" opacity=".6"/>${band(604, 350, 52)}${band(705, 350, 52)}`
    : `${ground(660, 402, 84)}
       ${wood(588, 334, 144, 66, OAK, { r: 3 })}<path d="M588 354H732M588 376H732" stroke="#2e1a10" stroke-width="1.6" opacity=".6"/>
       <path d="M586 336Q590 306 620 302H700Q730 306 734 336Z" fill="${vg(tone(OAK, 0.32), OAK, tone(OAK, -0.2))}" stroke="#2e1a10" stroke-width="2.4"/><path d="M592 326Q600 310 622 307H698" fill="none" stroke="#fff" stroke-width="2" opacity=".4"/>
       ${band(604, 304, 98)}${band(705, 304, 98)}<rect x="586" y="331" width="148" height="8" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>
       <rect x="636" y="340" width="48" height="32" rx="4" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.8"/><rect x="641" y="345" width="38" height="22" rx="3" fill="#0f2016"/>
       <text x="660" y="361" fill="#86ffab" font-size="14" font-weight="bold" text-anchor="middle">---</text>`;
  const drawer = s.flags.drawerOpen
    ? `<rect x="300" y="302" width="130" height="36" fill="${vg("#120904", "#40281c")}" stroke="#2a1810" stroke-width="2"/>
       ${s.flags.tubeTaken ? "" : `${glow(365, 322, 44)}<rect x="330" y="315" width="70" height="15" rx="4" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.8"/><rect x="326" y="312.5" width="10" height="20" rx="2" fill="${metalV("#f0cf7a")}" stroke="#5a3e12" stroke-width="1.6"/><rect x="394" y="312.5" width="10" height="20" rx="2" fill="${metalV("#f0cf7a")}" stroke="#5a3e12" stroke-width="1.6"/>`}
       ${wood(288, 332, 154, 22, OAK, { r: 3, gloss: 0.5 })}${knob(365, 343, 4.6)}`
    : `${bevel(300, 304, 130, 36, OAK, 5)}${knob(365, 321, 5)}`;
  return wall("동쪽 · 책상과 상자", `
    ${table(140, 282, 420, 402, OAK, { depth: 14, thick: 20, leg: 18, apron: 28, top: "#3f5fb8" })}
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="chart" transform="rotate(-5 240 262)">
      ${paper(180, 238, 120, 44, "#f6ecd0")}
      <path d="M180 238Q172 260 180 282M300 238Q308 260 300 282" fill="none" stroke="#b8a070" stroke-width="5" stroke-linecap="round"/>
      <path d="M205 255L215 249L240 266L262 252L278 268" fill="none" stroke="#6a78b8" stroke-width="1.4" stroke-dasharray="3 2"/>
      ${[[205, 255], [215, 249], [240, 266], [262, 252], [278, 268]].map(([x, y]) => `<polygon points="${starShape(x, y, 5, 2.2)}" fill="#2f3f8a"/>`).join("")}
    </g>
    <g data-hotspot="candle"><rect x="456" y="222" width="42" height="60" fill="transparent"/>
      ${candle(477, 276, 30, true, 13)}<path d="M462 280Q462 274 470 274H484Q492 274 492 280Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>
    </g>
    <g data-hotspot="chest">${chest}</g>
  `);
}

function southScene(s: GameState) {
  const arch = "M330 402V210A70 70 0 0 1 470 210V402Z";
  const door = s.flags.doorOpen
    ? `<path d="${arch}" fill="${NIGHT()}"/>
       ${starfield(335, 145, 130, 160, 28, 3)}<circle cx="436" cy="186" r="13" fill="#ffefb4"/>${glow(436, 186, 40, "#fff1c0", 0.6)}
       <path d="M331 346Q366 322 400 336T469 330V401H331Z" fill="#3f7a4c"/><path d="M376 402Q388 366 402 340Q414 366 428 402Z" fill="#d9caa0"/>
       <path d="M330 402V210Q330 176 350 156L364 172V396Z" fill="${hg(tone(OAK, -0.3), OAK)}" stroke="#2e1a10" stroke-width="2.4"/>`
    : `<path d="${arch}" fill="${vg(tone(OAK, 0.16), tone(OAK, -0.12))}" stroke="#2e1a10" stroke-width="3"/>
       ${[352, 376, 424, 448].map((x) => `<path d="M${x} ${x === 352 || x === 448 ? 160 : 145}V402" stroke="#2e1a10" stroke-width="2" opacity=".55"/><path d="M${x + 2.5} ${x === 352 || x === 448 ? 162 : 147}V402" stroke="#fff" stroke-width="1.4" opacity=".22"/>`).join("")}
       <path d="M400 140V402" stroke="#2e1a10" stroke-width="3.4"/>
       ${[214, 362].map((y) => `<path d="M330 ${y}H384L392 ${y + 7}L384 ${y + 14}H330ZM470 ${y}H416L408 ${y + 7}L416 ${y + 14}H470Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
       <circle cx="400" cy="285" r="28" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="2.4"/><circle cx="400" cy="285" r="22" fill="none" stroke="#7a5410" stroke-width="1.6"/>
       <polygon points="${starShape(400, 286, 17, 7.4)}" fill="#1a1030" stroke="#5a3e12" stroke-width="1"/>`;
  const stones = Array.from({ length: 13 }, (_, i) => {
    // 문 둘레의 돌. 아래 기둥은 네모, 위는 부채꼴
    const a0 = Math.PI + (i * Math.PI) / 13, a1 = Math.PI + ((i + 1) * Math.PI) / 13;
    const p = (r: number, a: number) => `${(400 + r * Math.cos(a)).toFixed(1)} ${(210 + r * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(70, a0)}L${p(94, a0)}L${p(94, a1)}L${p(70, a1)}Z" fill="${tone(MOONSTONE, i % 2 ? 0.1 : -0.06)}" stroke="#39427a" stroke-width="1.8"/>`;
  }).join("") + Array.from({ length: 6 }, (_, i) => [306, 470].map((x) => slab(x, 210 + i * 32, 24, 32, tone(MOONSTONE, (i + (x > 400 ? 1 : 0)) % 2 ? 0.1 : -0.06), { line: 1.8, r: 1 })).join("")).join("");
  return wall("남쪽 · 별 문", `
    ${ground(400, 402, 120)}${stones}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="poster">
      <rect x="110" y="120" width="140" height="180" fill="${dg("#fff6da", "#e9dcb6")}"/>
      ${[0, 1, 2, 3].map((i) => {
        // 초승달 → 반달 → 볼록달 → 보름달. 어두운 동그라미 위에 밝은 부분을 그린다
        const x = 147 + (i % 2) * 66;
        const y = 172 + Math.floor(i / 2) * 76;
        return `<circle cx="${x}" cy="${y}" r="23" fill="none" stroke="#c9a45a" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="20" fill="#26306a"/><path d="${moonLit(i, x, y, 20)}" fill="#ffe99a" stroke="#c9a45a" stroke-width="1"/>`;
      }).join("")}
      ${frame(110, 120, 140, 180, 9, "#c99a48")}
    </g>
    <g data-hotspot="stool">
      ${ground(620, 402, 52)}
      ${[[590, 582], [650, 658], [612, 610], [630, 632]].map(([a, b2]) => `<path d="M${a} 342L${b2} 399" stroke="#2e1a10" stroke-width="9.5" stroke-linecap="round"/><path d="M${a} 342L${b2} 399" stroke="${tone(OAK, 0.12)}" stroke-width="6" stroke-linecap="round"/>`).join("")}<path d="M587 376H653" stroke="#2e1a10" stroke-width="6"/><path d="M587 376H653" stroke="${tone(OAK, 0.2)}" stroke-width="3"/>
      <path d="M576 336V344Q620 360 664 344V336Z" fill="#2c46a0" stroke="#14204e" stroke-width="2"/><ellipse cx="620" cy="336" rx="44" ry="11" fill="${vg("#6f8cf0", "#3f5ec4")}" stroke="#14204e" stroke-width="2"/><ellipse cx="612" cy="333" rx="22" ry="4" fill="#fff" opacity=".28"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const observatory: Room = {
  id: "observatory",
  title: "별의 천문대",
  intro: "천문대에 갇혔다! ◀ ▶ 로 둘러보며 별들이 알려주는 길을 찾아보자.",
  story: toObservatory,
  startScene: "south",
  view3d: () => import("./observatory3d").then((m) => m.createObservatory3D()),
  winMessage: "별 열쇠가 딸깍 돌아가고, 문 너머로 달빛이 비치는 긴 복도가 나타난다. 천문대를 빠져나왔다!",

  items: {
    lens: { name: "렌즈", icon: "🔘", description: "맑은 유리 렌즈. 이것만으론 쓸 데가 없다. 무언가와 합쳐볼까?" },
    tube: { name: "금색 통", icon: "🔩", description: "짧은 금색 통. 한쪽에 렌즈를 끼울 구멍이 있다." },
    eyepiece: { name: "눈 대는 렌즈", icon: "🔭", description: "렌즈를 끼운 통. 망원경에 달 수 있을 것 같다." },
    starKey: { name: "별 열쇠", icon: "⭐", description: "별 모양으로 생긴 금빛 열쇠." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 서쪽: 등불 스위치 퍼즐 */
    lantern(ctx) {
      if (ctx.flag("lightsOn")) return ctx.say("등불이 모두 환하게 켜져 있다.");
      const i = Number(ctx.el.getAttribute("data-i"));
      const lit = [...lanterns(ctx.state)];
      ctx.state.inputs.lanterns = lit;
      for (const j of [i - 1, i, i + 1]) if (lit[j] !== undefined) lit[j] = lit[j] === "1" ? "0" : "1";
      if (lit.every((v) => v === "1")) {
        ctx.set("lightsOn");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("등불 네 개가 모두 켜지자 태양계 모형이 윙 돌기 시작했다! 받침대 서랍이 열렸다.");
      }
      ctx.play("press");
      const left = gift(ctx, 4) ? lanternPlan(ctx.state) : [];
      ctx.say(`딸깍. 누른 등불과 그 양옆 등불이 함께 바뀌었다.${left.length > 1 ? ` 🌱 왼쪽에서 ${left[0] + 1}번째 등불을 눌러 볼까?` : left.length ? " 🌱 이제 딱 하나만 더 누르면 된다! 어느 것일까?" : ""}`);
    },
    orrery(ctx) {
      if (!ctx.flag("lightsOn")) return ctx.say("태양계 모형. 받침대 서랍이 닫혀 있고, 위쪽 등불과 전선으로 이어져 있다.");
      if (ctx.flag("lensTaken")) return ctx.say("태양계 모형이 천천히 돌고 있다.");
      ctx.set("lensTaken");
      ctx.give("lens");
      ctx.say("🔘 받침대 서랍에서 렌즈를 찾았다!");
    },

    /* 동쪽: 책상 */
    drawer(ctx) {
      if (!ctx.flag("drawerOpen")) {
        ctx.set("drawerOpen");
        ctx.play("unlock");
        return ctx.say("서랍이 스르륵 열렸다. 안에 무언가 있다.");
      }
      if (ctx.flag("tubeTaken")) return ctx.say("서랍은 비어 있다.");
      ctx.set("tubeTaken");
      ctx.give("tube");
      ctx.say("🔩 금색 통을 얻었다!");
    },
    chart(ctx) {
      const cells = ["triangle", "dipper", "w", "cross"]
        .map((id, i) => {
          const x = 20 + (i % 2) * 170;
          const y = 30 + Math.floor(i / 2) * 120;
          const c = CONST[id];
          return `${drawConst(id, x + 10, y, 0.9, "#2b2f4a")}
            <text x="${x + 50}" y="${y + 92}" font-size="13" text-anchor="middle" fill="#3b2a1a">${c.name} · 별 ${c.pts.length}개</text>`;
        })
        .join("");
      ctx.play("paper");
      ctx.openModal(`<h3>별자리 수첩</h3>
        <div class="letter">${svg(cells, "0 0 340 260")}
        <p>"하늘의 순서대로 별을 세어라." — H</p></div>`);
      ctx.say("별자리가 그려진 수첩이다. 별의 개수가 적혀 있다.");
    },
    candle(ctx) {
      ctx.say("촛불이 조용히 흔들린다.");
    },
    chest(ctx) {
      if (ctx.flag("chestOpen")) {
        if (ctx.flag("keyTaken")) return ctx.say("상자는 비어 있다.");
        ctx.set("keyTaken");
        ctx.give("starKey");
        return ctx.say("⭐ 상자 안에서 별 열쇠를 얻었다!");
      }
      openLock(ctx, {
        id: "starChest",
        kind: "keypad",
        title: "별 상자",
        desc: "뚜껑에 새겨진 글: <i>「망원경이 보여주는 하늘」</i>",
        answer: chestCode(),
        tone: "steel",
        onOpen: () => ctx.set("chestOpen"),
        success: "철컥! 상자 뚜껑이 열렸다.",
        fail: "삐빅! 숫자가 틀렸다.",
      });
      ctx.say("숫자 세 개를 맞추는 자물쇠가 달린 상자다.");
    },

    /* 북쪽: 망원경 */
    telescope(ctx) {
      if (!ctx.flag("lensOn")) {
        if (ctx.selected() === "eyepiece") {
          ctx.consume("eyepiece");
          ctx.set("lensOn");
          ctx.play("unlock");
          ctx.effect("flash");
          return ctx.say("눈 대는 렌즈를 망원경에 끼웠다! 이제 들여다볼 수 있다.");
        }
        ctx.play("locked");
        if (ctx.has("eyepiece")) return ctx.say("가방에서 눈 대는 렌즈를 고르고 망원경을 눌러보자.");
        if (ctx.has("lens") && ctx.has("tube")) return ctx.say("눈을 대는 부분이 비어 있다. 가방 속 렌즈와 금색 통을 합치면 끼울 수 있을 것 같다.");
        if (ctx.has("lens")) return ctx.say("눈을 대는 부분이 비어 있다. 렌즈만으로는 끼울 수 없을 것 같다.");
        if (ctx.has("tube")) return ctx.say("눈을 대는 부분이 비어 있다. 통만 끼워서는 아무것도 안 보인다. 안에 넣을 렌즈가 필요하다.");
        return ctx.say("커다란 망원경. 눈을 대는 렌즈가 빠져 있다.");
      }
      const sky = SKY.map((s) => drawConst(s.id, s.x, s.y)).join("");
      ctx.openModal(`<h3>망원경 속 하늘</h3>
        ${svg(`<defs><clipPath id="scope"><circle cx="150" cy="150" r="140"/></clipPath></defs>
          <circle cx="150" cy="150" r="146" fill="#000"/>
          <g clip-path="url(#scope)">
            <rect width="300" height="300" fill="${NIGHT()}"/>
            ${starfield(0, 0, 300, 300, 70, 11)}
            ${sky}
          </g>`, "0 0 300 300")}
        <p>밤하늘에 별자리 세 개가 나란히 떠 있다.</p>`);
      ctx.say("망원경 너머로 왼쪽부터 별자리 세 개가 보인다.");
    },
    globeLamp(ctx) {
      ctx.say("달 모양 램프. 밑에 삐뚤빼뚤한 글씨가 있다. 「하나 거! 오빠는 만지지 말 것」");
    },

    /* 남쪽: 문 */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "starKey") {
        ctx.consume("starKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("starKey")) return ctx.say("가방에서 별 열쇠를 고른 뒤 문을 눌러보자.");
      ctx.say("문 한가운데 별 모양 열쇠 구멍이 있다.");
    },
    poster(ctx) {
      ctx.say("달의 모양 변화를 그린 그림. 아름답지만 문을 여는 단서는 아닌 것 같다.");
    },
    stool(ctx) {
      ctx.say("별을 볼 때 앉는 작은 의자다.");
    },
  },

  combine: {
    "lens+tube"(ctx) {
      ctx.consume("lens");
      ctx.consume("tube");
      ctx.give("eyepiece");
      ctx.say("🔭 렌즈를 통에 끼웠다! 눈 대는 렌즈가 완성됐다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ lanterns: LANTERN_START, sky: SKY } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    // 숫자를 먼저 맞혀 상자를 연 손님에게 이미 지난 일을 알려 주지 않는다
    if (f.keyTaken)
      return [
        "별 모양 열쇠 구멍을 어디서 봤더라?",
        "남쪽 문 한가운데 별 모양 열쇠 구멍이 있어.",
        "별 열쇠를 고르고 남쪽 문을 눌러!",
      ];
    if (f.chestOpen)
      return ["열린 상자 안을 살펴봐.", "상자 안에 별 모양 물건이 있어.", "동쪽의 열린 상자를 눌러 별 열쇠를 챙겨."];
    if (!f.lightsOn)
      return [
        "서쪽 등불 네 개가 태양계 모형과 이어져 있어. 등불을 모두 밝혀야 할 것 같지?",
        "등불 하나를 누르면 그 등불과 바로 옆 등불이 함께 바뀌어. 같은 등불을 두 번 누르면 처음으로 돌아오니, 등불마다 한 번 누를지 말지만 정하면 돼.",
        `서쪽 등불을 왼쪽부터 세서 ${lanternPlan(s).map((i) => ["첫째", "둘째", "셋째", "넷째"][i]).join(", ")} 등불을 한 번씩만 눌러 (순서는 상관없어). 그러면 네 개가 다 켜져.`,
      ];
    if (!f.lensTaken)
      return [
        "등불이 켜지자 무언가 움직였지?",
        "태양계 모형 받침대의 서랍이 열렸어.",
        "서쪽 태양계 모형을 눌러 렌즈를 챙겨.",
      ];
    if (!f.tubeTaken)
      return [
        "렌즈만으론 쓸 데가 없어. 짝이 될 물건을 찾아봐.",
        "동쪽 책상 서랍은 잠겨 있지 않아.",
        "동쪽 책상 서랍을 눌러 열고, 한 번 더 눌러 금색 통을 챙겨.",
      ];
    if (!f.lensOn && !has("eyepiece"))
      return [
        "가진 물건 두 개가 서로 딱 맞을 것 같지 않아?",
        "금색 통에 렌즈를 끼울 구멍이 있어. 아이템 하나를 든 채 다른 아이템을 누르면 합쳐져.",
        "가방에서 렌즈를 고르고 금색 통을 눌러 눈 대는 렌즈를 만들어.",
      ];
    if (!f.lensOn)
      return [
        "눈 대는 렌즈가 빠진 물건이 이 방에 있어.",
        "북쪽의 커다란 망원경에 눈 대는 부분이 비어 있어.",
        "눈 대는 렌즈를 고르고 북쪽 망원경을 눌러.",
      ];
    return [
      "상자에는 '망원경이 보여주는 하늘'이라고 적혀 있어. 망원경을 들여다봐.",
      "망원경 속 별자리 세 개를 왼쪽부터 보고, 각 별자리의 별 개수를 세어 이어 붙여. 동쪽 책상 위 별자리 수첩에 별 개수가 적혀 있어.",
      `${SKY.map(({ id }) => `${CONST[id].name.split(" ")[0]}(${CONST[id].pts.length})`).join(" · ")}. 동쪽 상자에 ${josa(chestCode(), "을/를")} 누르고 확인.`,
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 20,
    tagline: "망원경 너머 별들이 길을 알려준다",
  },
};
