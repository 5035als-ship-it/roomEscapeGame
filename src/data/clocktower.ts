import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toClockTower } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { settings } from "../engine/settings";
import { ball, bevel, boards, bricks, defs, dg, glow, ground, hg, knob, leaf, metal, metalV, moulding, panelling, paper, pot, rng, scribble, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 톱니 세 개. 크기(반지름)는 2D 화면 기준 */
export const GEARS = {
  gearL: { name: "큰 톱니", r: 52 },
  gearS: { name: "작은 톱니", r: 26 },
  gearM: { name: "중간 톱니", r: 38 },
} as const;
export type GearId = keyof typeof GEARS;
/** 시계 장치의 빈 막대 (왼쪽부터). 각 축에 맞는 톱니 */
export let PEGS: GearId[] = ["gearL", "gearS", "gearM"];

/** 시계가 멈춘 시간. 하나가 떠난 시각이라 (다른 방에도 나온다) 바뀌지 않는다 */
export const STOPPED = { h: 3, m: 40 };
/** 공구함 비밀번호 = 멈춘 시간에서 later 시간 뒤. carved 는 뚜껑에 새겨진 글 */
let TOOLBOX = { later: 0, carved: "시간이 멈춘 그때" };
const toolboxCode = () => `${String(STOPPED.h + TOOLBOX.later).padStart(2, "0")}${String(STOPPED.m).padStart(2, "0")}`; // "0340"

/** 기억 상자: 지나온 방 순서 */
export const MEMORY_SYMBOLS = ["📖", "🌱", "⭐", "🎵", "⚙️"];
const MEMORY_ROOMS: Record<string, string> = { "📖": "서재", "🌱": "온실", "⭐": "천문대", "🎵": "음악실", "⚙️": "시계탑" };
const FROM_FIRST = { answer: ["📖", "🌱", "⭐", "🎵"], carved: "맨 처음 방부터 차례로", recall: "맨 처음 방부터 하나씩", tip: "지나온 방 네 곳을 순서대로 맞추면 돼. 톱니(⚙️)는 지금 이 방이라 안 들어가." };
let MEMORY = FROM_FIRST;

/** 다시 할 때마다 넘어가는 답 묶음 (0 = 처음 답) */
const VERSIONS: { pegs: GearId[]; toolbox: typeof TOOLBOX; memory: typeof MEMORY }[] = [
  { pegs: ["gearL", "gearS", "gearM"], toolbox: TOOLBOX, memory: FROM_FIRST },
  {
    pegs: ["gearM", "gearL", "gearS"],
    toolbox: { later: 1, carved: "시간이 멈추고 딱 한 시간 뒤" },
    memory: { answer: ["🎵", "⭐", "🌱", "📖"], carved: "바로 앞 방부터 거꾸로", recall: "바로 앞 방부터 거꾸로 하나씩", tip: "지나온 방 네 곳을 거꾸로, 바로 앞 방부터 맞추면 돼. 톱니(⚙️)는 지금 이 방이라 안 들어가." },
  },
  {
    pegs: ["gearS", "gearM", "gearL"],
    toolbox: { later: -1, carved: "시간이 멈추기 딱 한 시간 전" },
    memory: { answer: ["🌱", "⭐", "🎵", "⚙️"], carved: "두 번째 방부터 지금 이 방까지 차례로", recall: "두 번째 방부터 이 방까지 하나씩", tip: "두 번째 방부터 차례로 네 곳을 맞추면 돼. 톱니(⚙️)가 지금 이 방이야. 맨 처음 방은 안 들어가." },
  },
];

/** 반지름이 저마다 다른 톱니 셋을 left 부터 맞물려 늘어놓는다. gap 은 이웃과 겹치는 만큼 (설계도 그림용) */
export function gearRow(left: number, size: Record<GearId, number>, gap: [number, number]) {
  let edge = left;
  return PEGS.map((id, i) => {
    const r = size[id];
    const x = edge + r;
    edge = x + r - (gap[i] ?? 0);
    return { id, x, r, short: GEARS[id].name.replace(" 톱니", "") };
  });
}

/* ───────────────────────── 2D·3D 가 같이 쓰는 꾸밈 ───────────────────────── */

export type Side = "north" | "east" | "south" | "west";
/** 방금 종을 울리고 오리 태엽을 감은 시각(초). 3D 가 보고 흔들리게 한다 (저장하지 않는다) */
export const played = { bell: -99, duck: -99 };
const stamp = (k: keyof typeof played) => (played[k] = performance.now() / 1000);

/** 벽에 붙은 장식 톱니. 자리는 m (벽 가운데 바닥이 0). turn = 멈춰 있을 때 각도, ratio = 도는 빠르기와 방향 */
export interface TrimGear {
  x: number;
  y: number;
  teeth: number;
  tone: number;
  turn: number;
  ratio: number;
}
/** 장식 톱니의 반지름 (이 가운데 높이까지). 잇수에 비례해야 서로 꼭 맞물린다 */
export const trimR = (teeth: number) => teeth / 26;
/** 톱니를 잇달아 맞물린다. 첫 톱니 [x, y, 잇수], 다음부터 [몇 번째 톱니에 붙는지, 방향(도), 잇수] */
function gearTrain(root: [x: number, y: number, teeth: number], links: [from: number, deg: number, teeth: number][]): TrimGear[] {
  const all: TrimGear[] = [{ x: root[0], y: root[1], teeth: root[2], tone: 0, turn: 0, ratio: 1 / root[2] }];
  for (const [from, deg, teeth] of links) {
    const p = all[from];
    const a = (deg * Math.PI) / 180;
    const d = trimR(p.teeth) + trimR(teeth);
    // 앞 톱니의 이가 있는 자리에 이 톱니의 골이 오게 돌려 둔다
    const turn = a + Math.PI - Math.PI / teeth + ((a - p.turn) * p.teeth) / teeth;
    all.push({ x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a), teeth, tone: 1 - p.tone, turn, ratio: (-p.ratio * p.teeth) / teeth });
  }
  return all;
}
/** 퍼즐 톱니(금빛·쇠)와 헷갈리지 않게 옅은 크림색·하늘색만 쓴다 */
export const TRIM_TONES = ["#f0e2bf", "#b9cfe2"];
export const TRIM: Record<Side, TrimGear[]> = {
  north: gearTrain([-2.72, 2.72, 16], [[0, -35, 9], [0, -100, 7]]),
  east: gearTrain([-1.5, 3.12, 15], [[0, 195, 8], [0, -11, 9]]),
  south: gearTrain([-2.3, 2.86, 17], [[0, -24, 10]]).concat(gearTrain([2.95, 2.78, 12], [[0, -78, 7]])),
  west: gearTrain([-0.45, 3.15, 18], [[0, -5, 9], [1, 6, 11]]).concat(gearTrain([-2.88, 2.8, 13], [[0, -80, 8]])),
};
/** 나선 계단 (북쪽 벽 오른쪽). 각도는 오른쪽이 0, 방 안쪽이 90도 */
export const STAIR = { x: 1.86, z: 0.78, r: 0.6, steps: 20, rise: 0.2, from: 112, turn: -30 };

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

const LOOK: Look = { light: "#fff0cc", lightPower: 0.5, lightX: 560, edge: "#2a1608", edgePower: 0.3, tagBg: "#140e0a", tagFg: "#f6e7cc", tagY: 34 };
const OAK = "#9a5f34";
const GOLD = "#e0b354";
const IRON = "#6c7484";
/** 벽 아래쪽을 두른 나무 판 */
const BLUE = "#7f9dbd";
const INK = "#20242c";

const n1 = (v: number) => +v.toFixed(1);
/** 3D 방의 자리(m)를 2D 그림 자리로. z 는 벽에서 나온 거리 */
const SCALE = 119;
function at3(x: number, y: number, z = 0): [number, number] {
  const k = 3.5 / (3.5 - z);
  return [n1(400 + x * k * SCALE), n1(402 - SCALE * (1.5 + (y - 1.5) * k))];
}
const poly = (pts: [number, number][]) => `M${pts.map((p) => p.join(" ")).join("L")}Z`;

/** 장식 톱니 하나: 가는 테와 바큇살뿐이라 벽돌이 비쳐 보인다 */
function trimWheel(g: TrimGear, running: boolean) {
  const [cx, cy] = at3(g.x, g.y);
  const c = TRIM_TONES[g.tone];
  const R = trimR(g.teeth) * SCALE;
  const deep = 3.4;
  const teeth = Array.from({ length: g.teeth * 4 }, (_, i) => {
    const a = ((i - 0.5 + [0.25, -0.25, -0.1, 0.1][i % 4]) / (g.teeth * 4)) * Math.PI * 2;
    const r = i % 4 < 2 ? R + deep : R - deep;
    return [n1(r * Math.cos(a)), n1(-r * Math.sin(a))] as [number, number];
  });
  const spokes = g.teeth > 11 ? 6 : g.teeth > 8 ? 5 : 4;
  const [ro, ri] = [R * 0.78 - 1, R * 0.3];
  const holes = Array.from({ length: spokes }, (_, i) => {
    const half = Math.PI / spokes;
    const mid = (i / spokes) * Math.PI * 2;
    const [wo, wi] = [half - 3.4 / ro, half - 3.4 / ri];
    const p = (r: number, a: number) => `${n1(r * Math.cos(a))} ${n1(r * Math.sin(a))}`;
    return `M${p(ro, mid - wo)}A${n1(ro)} ${n1(ro)} 0 0 1 ${p(ro, mid + wo)}L${p(ri, mid + wi)}A${n1(ri)} ${n1(ri)} 0 0 0 ${p(ri, mid - wi)}Z`;
  }).join("");
  const shape = `<path d="${poly(teeth)}${holes}" fill-rule="evenodd"/>`;
  const deg = n1((-g.turn * 180) / Math.PI);
  const move = running && !settings().reduceMotion
    ? `<animateTransform attributeName="transform" type="rotate" from="${deg}" to="${deg - 360 * Math.sign(g.ratio)}" dur="${n1(1.7 / Math.abs(g.ratio))}s" repeatCount="indefinite"/>` : "";
  const turn = (inner: string) => `<g transform="rotate(${deg})">${inner}${move}</g>`;
  return `<g transform="translate(${cx} ${cy})"><g transform="translate(3 5)" fill="#3a1c0c" opacity=".3">${turn(shape)}</g>${turn(`<g fill="${tone(c, -0.05)}" stroke="${tone(c, -0.5)}" stroke-width="1.6" stroke-linejoin="round">${shape}</g><circle r="${n1(R * 0.88)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>`)}<circle r="${n1(R * 0.17 + 1)}" fill="${ball(c)}" stroke="${tone(c, -0.5)}" stroke-width="1.4"/><circle r="${n1(R * 0.06 + 1)}" fill="${tone(c, -0.45)}"/></g>`;
}
const trimGears = (side: Side, s: GameState) => `<g data-hotspot="wallGears">${TRIM[side].map((g) => trimWheel(g, !!s.flags.clockRunning)).join("")}</g>`;

/** 방 가운데 깔린 둥근 깔개. 이쪽 끝만 보인다 */
function floorRug() {
  const arc = (r: number) => {
    const pts: [number, number][] = [];
    for (let a = -40; a <= 40; a += 2) {
      const [X, Y] = at3(r * Math.sin((a * Math.PI) / 180), 0.012, 3.5 - r * Math.cos((a * Math.PI) / 180));
      pts.push([X, Math.min(Y, 510)]);
    }
    return poly(pts);
  };
  const zig = Array.from({ length: 41 }, (_, i) => {
    const a = ((i - 20) * 2 * Math.PI) / 180;
    const r = i % 2 ? 2.53 : 2.44;
    return at3(r * Math.sin(a), 0.012, 3.5 - r * Math.cos(a)).join(" ");
  });
  return `<g data-hotspot="rug"><path d="${arc(2.7)}" fill="#000" opacity=".22"/><path d="${arc(2.66)}" fill="#e6bb5c" stroke="#6a4a18" stroke-width="1.4"/><path d="${arc(2.6)}" fill="#3f6592"/><path d="M${zig.join("L")}" fill="none" stroke="#f6e6bc" stroke-width="3" stroke-linejoin="round"/><path d="${arc(2.38)}" fill="#f6e6bc"/><path d="${arc(2.33)}" fill="#cf5f45"/></g>`;
}

function wall(label: string, side: Side, s: GameState, inner: string) {
  const wallFill = bricks("ctBrick", 384, 8, 27, 6, ["#d8a27a", "#cc936a", "#e0b08a", "#c4875f", "#d19a72"], "#a47a5a", 3, 2);
  return svg(`${sceneDefs("ct", LOOK)}
    <rect width="800" height="402" fill="${wallFill}"/>
    <rect width="800" height="402" fill="${vg("#fff2cc", "#5a3018")}" opacity=".1"/>
    ${trimGears(side, s)}
    <path d="M520 0L610 0L770 500L560 500Z" fill="#fff0c4" opacity=".13" pointer-events="none"/>
    ${moulding(0, 28, OAK)}
    ${panelling(294, 108, BLUE, 8)}
    ${boards(402, "#b57a48", 10)}
    ${floorRug()}
    ${objects("ct", inner)}${finish("ct", label, LOOK)}`);
}

/* ───────────────────────── 꾸밈 물건 ───────────────────────── */

const cloud = (x: number, y: number, k: number, o = 0.95) => `<g transform="translate(${x} ${y}) scale(${k})" opacity="${o}"><path d="M-46 12Q-60 10 -56 -1Q-52 -12 -38 -9Q-34 -26 -16 -24Q-4 -38 14 -28Q30 -30 34 -14Q52 -16 54 -2Q56 12 42 12Z" fill="#fff"/><path d="M-46 12Q-56 8 -52 0Q-30 8 0 5T54 -2Q56 12 42 12Z" fill="#d9c8d8" opacity=".6"/></g>`;
/** 해 뜨는 하늘과 발밑의 작은 마을 (x, y, w, h 안) */
function dawnSky(x: number, y: number, w: number, h: number) {
  const X = (k: number) => n1(x + w * k), Y = (k: number) => n1(y + h * k);
  const house = (kx: number, ky: number, k: number, c: string) => `<g transform="translate(${X(kx)} ${Y(ky)}) scale(${k})"><rect x="-6" y="-8" width="12" height="9" fill="#fff4dc" stroke="#7a5a4a" stroke-width=".8"/><path d="M-8 -7L0 -15L8 -7Z" fill="${c}" stroke="#6a3a2a" stroke-width=".8"/><rect x="-2" y="-5" width="4" height="6" fill="#9a6a44"/></g>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#7fb4ea", "#b9d8f2", "#ffe3bc", "#fff0cc")}"/>
    ${glow(X(0.68), Y(0.5), h * 0.42, "#fff3b8", 0.95)}<circle cx="${X(0.68)}" cy="${Y(0.5)}" r="${n1(h * 0.075)}" fill="#fffbe0"/>
    ${cloud(X(0.26), Y(0.24), w / 210)}${cloud(X(0.82), Y(0.3), w / 290, 0.9)}${cloud(X(0.4), Y(0.56), w / 260, 0.85)}
    <path d="M${x} ${Y(0.76)}Q${X(0.25)} ${Y(0.66)} ${X(0.5)} ${Y(0.74)}T${X(1)} ${Y(0.7)}V${Y(1)}H${x}Z" fill="#b6cfa6"/>
    <path d="M${x} ${Y(0.86)}Q${X(0.35)} ${Y(0.74)} ${X(0.65)} ${Y(0.84)}T${X(1)} ${Y(0.82)}V${Y(1)}H${x}Z" fill="#8fbf74"/>
    ${house(0.22, 0.86, w / 150, "#d8604a")}${house(0.36, 0.9, w / 130, "#5f8fc4")}${house(0.6, 0.88, w / 150, "#e0a03c")}${house(0.8, 0.92, w / 130, "#d8604a")}`;
}
const WHITE = "#f4ead4";
/** 서쪽의 둥근 창 */
function roundWindow(cx: number, cy: number, r: number) {
  return `<g data-hotspot="window" data-i="0"><clipPath id="ctWinR"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
    <circle cx="${cx}" cy="${cy}" r="${r + 10}" fill="${dg(tone(WHITE, 0.4), tone(WHITE, -0.22))}" stroke="${tone(WHITE, -0.6)}" stroke-width="2.4"/>
    <g clip-path="url(#ctWinR)">${dawnSky(cx - r, cy - r, r * 2, r * 2)}<path d="M${cx - r} ${cy - r}h${r * 2}v12q${-r} -9 ${-r * 2} 0Z" fill="#000" opacity=".12"/></g>
    <path d="M${cx} ${cy - r}V${cy + r}M${cx - r} ${cy}H${cx + r}" stroke="${tone(WHITE, -0.6)}" stroke-width="8"/><path d="M${cx} ${cy - r}V${cy + r}M${cx - r} ${cy}H${cx + r}" stroke="${WHITE}" stroke-width="5"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${tone(WHITE, -0.6)}" stroke-width="2.4"/></g>`;
}
/** 동쪽의 위가 둥근 창 */
function archWindow(x: number, y: number, w: number, h: number) {
  const r = w / 2;
  const shape = (m: number) => `M${x - m} ${y + h + m}V${y + r}A${r + m} ${r + m} 0 0 1 ${x + w + m} ${y + r}V${y + h + m}Z`;
  const bars = `M${x + r} ${y}V${y + h}M${x} ${y + r + 4}H${x + w}M${x} ${n1(y + r + (h - r) / 2)}H${x + w}`;
  return `<g data-hotspot="window" data-i="1"><clipPath id="ctWinA"><path d="${shape(0)}"/></clipPath>
    <path d="${shape(10)}" fill="${dg(tone(WHITE, 0.4), tone(WHITE, -0.22))}" stroke="${tone(WHITE, -0.6)}" stroke-width="2.4"/>
    <g clip-path="url(#ctWinA)">${dawnSky(x - 24, y, w + 48, h)}</g>
    <path d="${bars}" stroke="${tone(WHITE, -0.6)}" stroke-width="7.6"/><path d="${bars}" stroke="${WHITE}" stroke-width="4.6"/>
    <path d="${shape(0)}" fill="none" stroke="${tone(WHITE, -0.6)}" stroke-width="2.4"/>
    ${slab(x - 18, y + h + 6, w + 36, 11, WHITE, { r: 3 })}</g>`;
}
/** 창에서 바닥으로 비스듬히 드는 빛 */
const sunbeam = (d: string) => `<path d="${d}" fill="${vg("#fff6d0", "#fff0c0")}" opacity=".2" pointer-events="none"/>`;

/** 나선 계단: 가운데 기둥을 감고 올라가는 부채꼴 발판 (3D 와 같은 모양을 같은 눈높이에서 본 그림) */
function spiralStair() {
  const { x, z, r, steps, rise, from, turn } = STAIR;
  const rad = (d: number) => (d * Math.PI) / 180;
  const p = (rr: number, a: number, y: number) => at3(x + rr * Math.cos(rad(a)), y, z + rr * Math.sin(rad(a)));
  const front = (pts: [number, number][]) => pts.reduce((sum, [ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; return sum + ax * by - bx * ay; }, 0) > 0;
  const PINE = "#c98f56";
  const parts: { depth: number; art: string }[] = [];
  const rail = (a: number, y: number) => p(r - 0.02, a, y + 0.82);
  for (let i = 0; i < steps - 1; i++) {
    const a0 = from + turn * i, a1 = a0 + turn - 3;
    const y = rise * (i + 1), low = y - 0.055;
    const arc = [0, 0.25, 0.5, 0.75, 1].map((k) => a0 + (a1 - a0) * k);
    const top = [p(0.05, a0, y), ...arc.map((a) => p(r, a, y)), p(0.05, a1, y)];
    const bottom = [p(0.05, a0, low), ...arc.map((a) => p(r, a, low)), p(0.05, a1, low)];
    const face = (pts: [number, number][], c: string, wide = 1.4) => (front(pts) ? `<path d="${poly(pts)}" fill="${c}" stroke="${tone(PINE, -0.6)}" stroke-width="${wide}" stroke-linejoin="round"/>` : "");
    let art = face([...top].reverse(), tone(PINE, 0.22)) + face(bottom, tone(PINE, -0.28));
    for (let k = 0; k < 4; k++) art += face([p(r, arc[k], y), p(r, arc[k + 1], y), p(r, arc[k + 1], low), p(r, arc[k], low)], tone(PINE, 0.05), 0.6);
    art += face([p(0.05, a0, y), p(r, a0, y), p(r, a0, low), p(0.05, a0, low)], tone(PINE, -0.08));
    art += face([p(r, a1, y), p(0.05, a1, y), p(0.05, a1, low), p(r, a1, low)], tone(PINE, -0.08));
    const mid = a0 + turn / 2;
    const [bx, by] = p(r - 0.03, mid, y);
    const [tx, ty] = rail(mid, y);
    art += `<path d="M${bx} ${by}L${tx} ${ty}" stroke="${INK}" stroke-width="4.4"/><path d="M${bx} ${by}L${tx} ${ty}" stroke="#8a92a2" stroke-width="1.8"/>`;
    const bend = [0, 0.25, 0.5, 0.75, 1].map((k) => rail(mid + turn * k, y + rise * k).join(" ")).join("L");
    if (i < steps - 2) art += `<path d="M${bend}" fill="none" stroke="#5a3e12" stroke-width="8" stroke-linecap="round"/><path d="M${bend}" fill="none" stroke="${GOLD}" stroke-width="4.8" stroke-linecap="round"/>`;
    parts.push({ depth: Math.sin(rad(mid)), art });
  }
  const [px, py] = at3(x, 0, z);
  const pole = `<rect x="${px - 7}" y="0" width="14" height="${py}" fill="${metal("#8a92a2")}" stroke="${INK}" stroke-width="2"/><rect x="${px - 13}" y="${py - 9}" width="26" height="10" rx="2" fill="${metal("#8a92a2")}" stroke="${INK}" stroke-width="2"/>`;
  const order = parts.sort((a, b) => a.depth - b.depth);
  return `<g data-hotspot="stairs">${ground(px, py, 88, 13)}${order.filter((q) => q.depth < 0).map((q) => q.art).join("")}${pole}${order.filter((q) => q.depth >= 0).map((q) => q.art).join("")}<rect x="${px - 88}" y="28" width="176" height="${py - 28}" fill="#000" fill-opacity="0"/></g>`;
}

/** 비둘기 (발밑 가운데) */
const pigeon = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M-20 -12L-46 -4L-44 -12L-22 -24Z" fill="${vg("#8fa3bb", "#64789a")}" stroke="#33415c" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M-28 -18Q-22 -34 -2 -34Q10 -36 12 -48Q14 -60 25 -60Q37 -59 36 -46Q35 -34 28 -22Q20 -4 0 -3Q-20 -3 -28 -18Z" fill="${vg("#c6d4e4", "#9db0c8")}" stroke="#33415c" stroke-width="1.8"/>
    <path d="M11 -44Q22 -36 35 -40Q33 -30 27 -22Q16 -26 9 -36Z" fill="#7fbfa8" opacity=".85"/>
    <path d="M-27 -20Q-10 -34 8 -26Q6 -10 -12 -9Q-24 -10 -27 -20Z" fill="${vg("#9db0c8", "#7489a8")}" stroke="#33415c" stroke-width="1.6"/><path d="M-20 -17Q-8 -14 2 -20M-16 -12Q-6 -11 1 -15" fill="none" stroke="#33415c" stroke-width="1.5"/>
    <path d="M36 -51L46 -47L35 -44Z" fill="#f0a83c" stroke="#7a4a10" stroke-width="1.2" stroke-linejoin="round"/><circle cx="27" cy="-51" r="3" fill="#241a14"/><circle cx="28" cy="-52" r="1" fill="#fff"/></g>`;
/** 둥지에서 고개를 내민 아기 비둘기 */
const chick = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="7.4" fill="${ball("#f6d76a")}" stroke="#8a6418" stroke-width="1.2"/><path d="M${x + 5} ${y - 1}L${x + 12} ${y + 1.6}L${x + 5} ${y + 4}Z" fill="#f09a34" stroke="#7a4a10" stroke-width=".8"/><circle cx="${x + 2}" cy="${y - 2}" r="1.4" fill="#241a14"/>`;
/** 선반 위 비둘기 둥지 (선반 윗면 y) */
function nest(cx: number, y: number) {
  const r = rng(12);
  const twigs = Array.from({ length: 26 }, () => {
    const a = (r() - 0.5) * 62, h = r() * 17;
    return `M${n1(cx + a - 9 - r() * 6)} ${n1(y - 3 - h)}L${n1(cx + a + 9 + r() * 6)} ${n1(y - 3 - h + (r() - 0.5) * 9)}`;
  }).join("");
  return `<g data-hotspot="pigeon">${pigeon(cx - 6, y - 12, 0.92)}${chick(cx + 17, y - 24)}${chick(cx - 27, y - 23)}
    <path d="M${cx - 42} ${y - 20}Q${cx} ${y - 11} ${cx + 42} ${y - 20}Q${cx + 40} ${y} ${cx + 22} ${y}H${cx - 22}Q${cx - 40} ${y} ${cx - 42} ${y - 20}Z" fill="${vg("#c99a58", "#8a6030")}" stroke="#4a3010" stroke-width="1.8"/><path d="${twigs}" stroke="#5e3f18" stroke-width="1.8" stroke-linecap="round"/><path d="${twigs}" stroke="#e8c488" stroke-width=".9" stroke-linecap="round"/></g>`;
}
/** 널빤지를 못으로 박은 나무 상자 */
function crate(x: number, y: number, w: number, h: number, c: string) {
  const b = 9;
  return `${wood(x, y, w, h, tone(c, -0.12), { r: 2 })}${[1, 2, 3].map((i) => `<path d="M${x + b} ${n1(y + (h * i) / 4)}H${x + w - b}" stroke="${tone(c, -0.6)}" stroke-width="1.6"/>`).join("")}
    <path d="M${x + b} ${y + h - b}L${x + w - b - 9} ${y + b}H${x + w - b}V${y + b + 6}L${x + b + 9} ${y + h - b}Z" fill="${tone(c, 0.12)}" stroke="${tone(c, -0.6)}" stroke-width="1.4"/>
    ${wood(x, y, w, b, c, { r: 1 })}${wood(x, y + h - b, w, b, c, { r: 1 })}${wood(x, y, b, h, c, { r: 1, dir: "v" })}${wood(x + w - b, y, b, h, c, { r: 1, dir: "v" })}
    ${[[x + 4.5, y + 4.5], [x + w - 4.5, y + 4.5], [x + 4.5, y + h - 4.5], [x + w - 4.5, y + h - 4.5]].map(([X, Y]) => `<circle cx="${X}" cy="${Y}" r="1.7" fill="#3a2a18"/>`).join("")}`;
}
/** 비둘기 콩이 든 자루 (바닥 가운데) */
function beanSack(cx: number, y: number) {
  const r = rng(5);
  const beans = Array.from({ length: 26 }, (_, i) => `<ellipse cx="${n1(cx + (r() - 0.5) * 42)}" cy="${n1(y - 66 - r() * 9)}" rx="4.2" ry="3.2" fill="${["#8fbf5a", "#a8cf6a", "#e6c45a"][i % 3]}" stroke="#4a5a20" stroke-width=".8"/>`).join("");
  return `<g data-hotspot="beans">${ground(cx, y, 44)}<ellipse cx="${cx}" cy="${y - 66}" rx="27" ry="8" fill="#6a4a24"/>${beans}
    <path d="M${cx - 29} ${y - 66}Q${cx} ${y - 53} ${cx + 29} ${y - 66}Q${cx + 24} ${y - 54} ${cx + 33} ${y - 34}Q${cx + 41} ${y - 8} ${cx + 28} ${y}H${cx - 28}Q${cx - 41} ${y - 8} ${cx - 33} ${y - 34}Q${cx - 24} ${y - 54} ${cx - 29} ${y - 66}Z" fill="${hg("#b98f58", "#e6c998", "#a87e48")}" stroke="#5e4220" stroke-width="2"/>
    <path d="M${cx - 18} ${y - 52}Q${cx - 24} ${y - 26} ${cx - 16} ${y - 6}M${cx + 14} ${y - 50}Q${cx + 22} ${y - 26} ${cx + 18} ${y - 8}" fill="none" stroke="#8a6434" stroke-width="1.6" opacity=".7"/>
    <g transform="translate(${cx} ${y - 27}) scale(.32)" fill="#5f7fa6" opacity=".9"><path d="M-28 -18Q-22 -34 -2 -34Q10 -36 12 -48Q14 -60 25 -60Q37 -59 36 -46Q35 -34 28 -22Q20 -4 0 -3Q-20 -3 -28 -18ZM-20 -12L-46 -4L-22 -24ZM36 -51L46 -47L35 -44Z"/></g>${[-24, 24].map((d) => `<ellipse cx="${cx + d + (d > 0 ? 18 : -14)}" cy="${y + 3}" rx="4" ry="3" fill="#a8cf6a" stroke="#4a5a20" stroke-width=".8"/>`).join("")}</g>`;
}
/** 태엽 오리 (발밑 가운데) */
const duck = (x: number, y: number) => `<g data-hotspot="duck">${ground(x, y, 42, 7)}<g data-duck>
    <path d="M${x - 8} ${y}q-9 1 -9 -5h13v-6M${x + 12} ${y}q-9 1 -9 -5h13v-6" fill="#f0903a" stroke="#7a4210" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M${x - 12} ${y - 40}V${y - 56}" stroke="${INK}" stroke-width="6"/><path d="M${x - 12} ${y - 40}V${y - 56}" stroke="#c2c8d4" stroke-width="3"/><g fill="none" stroke="${INK}" stroke-width="7.4"><circle cx="${x - 20}" cy="${y - 62}" r="6"/><circle cx="${x - 4}" cy="${y - 62}" r="6"/></g><g fill="none" stroke="#e0523c" stroke-width="4"><circle cx="${x - 20}" cy="${y - 62}" r="6"/><circle cx="${x - 4}" cy="${y - 62}" r="6"/></g>
    <path d="M${x - 40} ${y - 36}Q${x - 30} ${y - 30} ${x - 22} ${y - 38}Q${x - 6} ${y - 46} ${x + 10} ${y - 38}Q${x + 2} ${y - 62} ${x + 20} ${y - 66}Q${x + 40} ${y - 66} ${x + 38} ${y - 48}Q${x + 36} ${y - 40} ${x + 28} ${y - 36}Q${x + 34} ${y - 10} ${x + 4} ${y - 9}H${x - 12}Q${x - 38} ${y - 12} ${x - 40} ${y - 36}Z" fill="${vg("#ffe470", "#f2b830")}" stroke="#7a5210" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M${x - 24} ${y - 28}Q${x - 6} ${y - 38} ${x + 10} ${y - 28}Q${x + 4} ${y - 15} ${x - 10} ${y - 16}Q${x - 20} ${y - 18} ${x - 24} ${y - 28}Z" fill="#f9cf4e" stroke="#7a5210" stroke-width="1.8"/>
    <path d="M${x + 36} ${y - 56}Q${x + 50} ${y - 56} ${x + 51} ${y - 49}Q${x + 44} ${y - 44} ${x + 36} ${y - 47}Z" fill="#f0903a" stroke="#7a4210" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${x + 27}" cy="${y - 56}" r="3.4" fill="#241a14"/><circle cx="${x + 28}" cy="${y - 57}" r="1.2" fill="#fff"/></g></g>`;
/** 바닥에서 천장으로 올라가는 기다란 관 */
function pipes() {
  const COPPER = "#d98f5c";
  const tube = (x: number, y0: number, y1: number) => `<rect x="${x - 7}" y="${y0}" width="14" height="${y1 - y0}" fill="${metal(COPPER)}" stroke="#4a2410" stroke-width="1.8"/>`;
  const ring = (x: number, y: number, c = "#c2c8d4") => `<rect x="${x - 11}" y="${y}" width="22" height="9" rx="3" fill="${metalV(c)}" stroke="${INK}" stroke-width="1.6"/>`;
  const steam = (dx: number, dy: number, r: number, at: number) => `<circle cx="${70 + dx}" cy="${dy}" r="${r}" fill="#fff" opacity=".5">${settings().reduceMotion ? "" : `<animate attributeName="cy" values="${dy + 10};${dy - 22}" dur="3.2s" begin="${at}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.6;0" dur="3.2s" begin="${at}s" repeatCount="indefinite"/>`}</circle>`;
  return `<g data-hotspot="pipes">${tube(34, 28, 398)}${tube(62, 176, 398)}
    <path d="M62 180V160Q62 146 48 146H34" fill="none" stroke="#4a2410" stroke-width="17"/><path d="M62 180V160Q62 146 48 146H34" fill="none" stroke="${COPPER}" stroke-width="13.4"/><path d="M58 180V161Q58 150 47 150H36" fill="none" stroke="${tone(COPPER, 0.5)}" stroke-width="3" opacity=".8"/>
    ${ring(34, 104)}${ring(34, 141)}${ring(62, 178)}${ring(34, 262)}${ring(62, 262)}${ring(34, 384)}${ring(62, 384)}<rect x="22" y="312" width="52" height="8" rx="3" fill="${metalV(IRON)}" stroke="${INK}" stroke-width="1.6"/>${knob(48, 316, 3, "#c2c8d4")}${steam(8, 172, 6, 0)}${steam(14, 164, 4.6, -1.1)}${steam(5, 160, 5.2, -2.1)}</g>`;
}
/** 공구가 걸린 판 */
const toolBoard = (x: number, y: number) => `<g data-hotspot="tools">${wood(x, y, 128, 84, "#d3a56a", { r: 3 })}<rect x="${x + 4}" y="${y + 4}" width="120" height="76" fill="none" stroke="${tone(OAK, -0.1)}" stroke-width="4"/>
    <rect x="${x + 19}" y="${y + 26}" width="7" height="44" rx="3" fill="${hg("#8a5228", "#d08a4c", "#7a4420")}" stroke="#3a1e0a" stroke-width="1.4"/><path d="M${x + 11} ${y + 14}H${x + 30}Q${x + 36} ${y + 15} ${x + 37} ${y + 22}H${x + 30}L${x + 28} ${y + 27}H${x + 11}Z" fill="${metalV("#a5adbd")}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M${x + 48} ${y + 14}a8 8 0 0 0 -1 13v31a8 8 0 1 0 8 0v-31a8 8 0 0 0 -1 -13v8h-6Z" fill="${metal("#b6becb")}" stroke="${INK}" stroke-width="1.5"/>
    <rect x="${x + 69}" y="${y + 12}" width="10" height="24" rx="4" fill="${hg("#a8262c", "#f0685a", "#8f1c22")}" stroke="#3a0c10" stroke-width="1.4"/><path d="M${x + 74} ${y + 36}V${y + 70}" stroke="${INK}" stroke-width="5"/><path d="M${x + 74} ${y + 36}V${y + 69}" stroke="#c2c8d4" stroke-width="2.4"/>
    <path d="M${x + 95} ${y + 32}L${x + 113} ${y + 32}L${x + 107} ${y + 72}L${x + 101} ${y + 72}Z" fill="${metal("#c2c8d4")}" stroke="${INK}" stroke-width="1.5"/><path d="M${x + 95} ${y + 34}l-2.6 4l4 3l-2.6 4l4 3l-2.6 4l4 3l-2.6 4l4 3l-1 4" fill="none" stroke="${INK}" stroke-width="1.2"/><path d="M${x + 94} ${y + 32}Q${x + 92} ${y + 12} ${x + 104} ${y + 12}Q${x + 116} ${y + 12} ${x + 114} ${y + 32}ZM${x + 100} ${y + 27}Q${x + 99} ${y + 18} ${x + 104} ${y + 18}Q${x + 109} ${y + 18} ${x + 108} ${y + 27}Z" fill="${vg("#d08a4c", "#8a5228")}" fill-rule="evenodd" stroke="#3a1e0a" stroke-width="1.4"/></g>`;
/** 화분을 얹은 나무통 (바닥 가운데) */
function barrel(cx: number, y: number) {
  const W = "#b9824c";
  const h = 92;
  const body = `M${cx - 30} ${y - h}Q${cx - 46} ${y - h / 2} ${cx - 30} ${y}H${cx + 30}Q${cx + 46} ${y - h / 2} ${cx + 30} ${y - h}Z`;
  const hoop = (dy: number, w: number) => `<path d="M${cx - w} ${y - dy}Q${cx} ${y - dy + 6} ${cx + w} ${y - dy}V${y - dy + 8}Q${cx} ${y - dy + 14} ${cx - w} ${y - dy + 8}Z" fill="${metal(IRON)}" stroke="${INK}" stroke-width="1.4"/>`;
  return `<g data-hotspot="barrel">${ground(cx, y, 48)}<path d="${body}" fill="${hg(tone(W, -0.35), tone(W, 0.22), W, tone(W, -0.42))}" stroke="#3e2410" stroke-width="2.2"/><path d="M${cx - 17} ${y - h}Q${cx - 26} ${y - h / 2} ${cx - 17} ${y}M${cx} ${y - h}V${y}M${cx + 17} ${y - h}Q${cx + 26} ${y - h / 2} ${cx + 17} ${y}" fill="none" stroke="#3e2410" stroke-width="1.4" opacity=".6"/>${hoop(80, 34.5)}${hoop(26, 35.5)}
    <ellipse cx="${cx}" cy="${y - h}" rx="30" ry="6" fill="${tone(W, 0.16)}" stroke="#3e2410" stroke-width="1.8"/>
    ${[[-52, 40], [-26, 50], [0, 54], [26, 48], [50, 38]].map(([a, l]) => leaf(cx, y - h - 24, l as number, a as number, "#5fa65a", 0.24, (a as number) / 260)).join("")}${pot(cx, y - h + 1, 38, 28, "#d8694a")}</g>`;
}
/** 폭신한 의자 (바닥 가운데) */
function armchair(cx: number, y: number) {
  const C = "#e0a53e";
  const puff = (x: number, top: number, w: number, h: number, r: number, k = 0) => `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="${r}" fill="${vg(tone(C, 0.2 + k), tone(C, -0.16 + k))}" stroke="${tone(C, -0.62)}" stroke-width="2.2"/>`;
  return `<g data-hotspot="chair">${ground(cx, y, 62)}${[-42, 34].map((d) => `<path d="M${cx + d} ${y - 14}h9l-2 14h-5Z" fill="${OAK}" stroke="#2a1408" stroke-width="1.6"/>`).join("")}
    ${puff(cx - 39, y - 112, 78, 80, 18)}${[[-16, -86], [16, -86], [0, -68]].map(([dx, dy]) => `<circle cx="${cx + dx}" cy="${y + dy}" r="2.6" fill="${tone(C, -0.4)}"/>`).join("")}
    ${puff(cx - 36, y - 46, 72, 24, 9, 0.12)}${puff(cx - 40, y - 26, 80, 15, 4, -0.08)}${puff(cx - 52, y - 62, 20, 52, 9)}${puff(cx + 32, y - 62, 20, 52, 9)}
    <g transform="rotate(-10 ${cx - 6} ${y - 62})"><rect x="${cx - 26}" y="${y - 82}" width="38" height="38" rx="8" fill="${vg("#7fa6d4", "#4f79ae")}" stroke="#22395a" stroke-width="1.8"/><circle cx="${cx - 7}" cy="${y - 63}" r="7" fill="#fff1c0"/></g></g>`;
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
const pegPos = () => gearRow(182, { gearL: GEARS.gearL.r, gearS: GEARS.gearS.r, gearM: GEARS.gearM.r }, [8, 8]).map(({ x }) => ({ x, y: 330 }));

/* ───────────────────────── 장면 ───────────────────────── */

/** 작은 알전구 (초록 켜짐 · 빨강 꺼짐) */
const bulb = (x: number, y: number, r: number, on: boolean) => `${glow(x, y, r * 2.8, on ? "#7cf29a" : "#ff6a4a", 0.6)}<circle cx="${x}" cy="${y}" r="${r}" fill="${ball(on ? "#4fdc7c" : "#e04a34")}" stroke="#1a0e0a" stroke-width="1.8"/>`;

function northScene(s: GameState) {
  const running = !!s.flags.clockRunning;
  const placed = s.inputs.pegs ?? [];
  const spin = (inner: string, dir: number, dur: number, x: number, y: number) =>
    running ? `<g>${inner}<animateTransform attributeName="transform" type="rotate" from="0 ${x} ${y}" to="${360 * dir} ${x} ${y}" dur="${dur}s" repeatCount="indefinite"/></g>` : inner;
  const pos = pegPos();
  const pegs = PEGS.map((id, i) => {
    const { x, y } = pos[i];
    const r = GEARS[id].r;
    if (placed[i]) return spin(gear(x, y, r), i % 2 ? 1 : -1, r / 12, x, y);
    return `<g data-hotspot="peg" data-i="${i}">
      <circle cx="${x}" cy="${y}" r="${r}" fill="#1a0c04" fill-opacity=".5" stroke="#ffe08a" stroke-width="2.6" stroke-dasharray="7 5"/>
      <circle cx="${x}" cy="${y}" r="11" fill="${metalV("#8a92a2")}" stroke="#20242c" stroke-width="2"/>${knob(x, y, 5, "#c2c8d4")}
    </g>`;
  }).join("");
  return wall("북쪽 · 시계 장치", "north", s, `
    ${spiralStair()}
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
  const jar = (x: number, h: number, c: string) => `<path d="M${x} ${150 - h}h26v${h}h-26Z" fill="${metal(c)}" stroke="${tone(c, -0.64)}" stroke-width="2"/><rect x="${x - 2}" y="${144 - h}" width="30" height="8" rx="2" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="1.6"/><rect x="${x + 4}" y="${n1(150 - h * 0.68)}" width="18" height="${n1(h * 0.4)}" fill="#fff6dc" opacity=".9"/>`;
  return wall("동쪽 · 작업대", "east", s, `
    ${sunbeam("M642 120L744 120L640 500L380 500Z")}
    ${pipes()}${archWindow(644, 82, 96, 192)}${toolBoard(474, 66)}
    ${table(120, 272, 520, 402, OAK, { depth: 14, thick: 20, leg: 20, apron: 24 })}
    ${crate(160, 312, 78, 46, "#c08a52")}<rect x="520" y="322" width="34" height="36" rx="3" fill="${metal("#a9c0cc")}" stroke="#20242c" stroke-width="1.8"/><rect x="560" y="332" width="26" height="26" rx="3" fill="${metal("#e0a03c")}" stroke="#5a3a10" stroke-width="1.8"/>
    ${wood(148, 356, 464, 10, tone(OAK, -0.06), { r: 1, gloss: 0.4 })}
    <g transform="translate(0 32)">${bracket(126)}${bracket(300)}${wood(102, 118, 246, 14, OAK, { r: 3, gloss: 0.5 })}</g>
    <g data-hotspot="jars">${jar(118, 34, "#e8b84e")}${jar(152, 44, "#7fae7a")}${jar(188, 30, "#c9704a")}</g>
    <g data-hotspot="oilCan" transform="translate(-82 32)">
      ${s.flags.oilTaken ? "" : `<path d="M362 92L404 66L408 72L370 102Z" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><path d="M326 118Q322 88 342 82H360Q380 88 376 118Z" fill="${hg("#a82c22", "#f0685a", "#d23c34", "#8a1e16")}" stroke="#3a0e0a" stroke-width="2.2"/><path d="M328 100Q308 100 312 86Q318 74 336 84" fill="none" stroke="#3a0e0a" stroke-width="6"/><path d="M328 100Q308 100 312 86Q318 74 336 84" fill="none" stroke="#f0685a" stroke-width="2.6"/><rect x="341" y="72" width="20" height="11" rx="2" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><circle cx="351" cy="102" r="8.5" fill="#fff6dc" stroke="#3a0e0a" stroke-width="1.4"/><path d="M351 96Q357 104 351 108Q345 104 351 96Z" fill="#c9983e"/>`}
    </g>
    <g data-hotspot="blueprint" transform="rotate(-4 250 250)">
      <rect x="170" y="224" width="152" height="50" fill="#000" opacity=".28"/>
      <rect x="168" y="220" width="154" height="51" rx="2" fill="${dg("#3f86c8", "#255a96")}" stroke="#12304f" stroke-width="2"/><path d="M174 233H316M174 246H316M174 259H316M194 222V269M220 222V269M246 222V269M272 222V269M298 222V269" stroke="#9fd6ff" stroke-width=".7" opacity=".45"/>
      ${gearRow(189, { gearL: 16, gearS: 8, gearM: 12 }, [-2, -2]).map(({ x, r }) => `<circle cx="${x}" cy="246" r="${r}" fill="none" stroke="#e6f6ff" stroke-width="2"/>`).join("")}<path d="M280 236h30M280 246h24M280 256h28" stroke="#e6f6ff" stroke-width="1.8"/>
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
    <g data-hotspot="lamp" transform="translate(-280 -6)">
      ${glow(690, 156, 130, "#fff0b8", 0.75)}<path d="M690 28V118" stroke="#20242c" stroke-width="5"/><path d="M690 28V118" stroke="${IRON}" stroke-width="2"/>
      <path d="M678 118H702L706 130Q736 136 744 158H636Q644 136 674 130Z" fill="${vg("#4aa277", "#1f5a3d")}" stroke="#0e2c1c" stroke-width="2.4" stroke-linejoin="round"/><path d="M652 150Q662 138 682 134" stroke="#fff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
      <path d="M674 158Q674 176 690 176Q706 176 706 158Z" fill="#fffbe0" stroke="#c9983e" stroke-width="1.6"/>
    </g>
    ${barrel(704, 408)}
  `);
}

function westScene(s: GameState) {
  const freed = !!s.flags.rustFreed;
  const weight = (x: number, y: number) => `<path d="M${x} 28V${y}" stroke="#20242c" stroke-width="7" stroke-dasharray="9 4"/><path d="M${x} 28V${y}" stroke="#c2a05a" stroke-width="3.6" stroke-dasharray="9 4"/><path d="M${x - 7} ${y}a7 7 0 0 1 14 0" fill="none" stroke="#20242c" stroke-width="4"/>
    <rect x="${x - 23}" y="${y}" width="46" height="78" rx="8" fill="${metal(IRON)}" stroke="#20242c" stroke-width="2.4"/><path d="M${x - 22} ${y + 14}H${x + 22}M${x - 22} ${y + 64}H${x + 22}" stroke="#20242c" stroke-width="2" opacity=".6"/><rect x="${x - 13}" y="${y + 26}" width="26" height="26" rx="4" fill="#4a5160" stroke="#20242c" stroke-width="1.6"/><circle cx="${x}" cy="${y + 39}" r="6" fill="${ball("#c2c8d4")}"/>`;
  return wall("서쪽 · 녹슨 톱니와 추", "west", s, `
    ${sunbeam("M664 130L776 130L700 500L430 500Z")}
    ${roundWindow(719, 158, 64)}
    <path d="M676 262V284L690 264M762 262V284L748 264" fill="none" stroke="#2a1408" stroke-width="5" stroke-linejoin="round"/>${wood(654, 250, 130, 12, OAK, { r: 3, gloss: 0.5 })}${nest(719, 250)}
    <g data-hotspot="crates">${ground(54, 414, 56)}${crate(12, 342, 86, 72, "#c89058")}${crate(24, 292, 60, 50, "#d8a468")}</g>
    ${beanSack(738, 412)}${duck(330, 432)}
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
  return wall("남쪽 · 철문과 기억 상자", "south", s, `
    ${ground(400, 402, 122)}${arc}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="cabinet" transform="translate(-500 0)">${ground(650, 402, 88)}${cab}<path d="M566 186H734L726 202H574Z" fill="${vg(tone(OAK, 0.34), OAK, tone(OAK, -0.28))}" stroke="#2a1408" stroke-width="2"/></g>
    ${armchair(722, 410)}
    <g data-hotspot="bellRope">
      ${wood(560, 44, 120, 13, OAK, { r: 2 })}<path d="M572 57V84L598 58" fill="none" stroke="#2a1408" stroke-width="8" stroke-linejoin="round"/><path d="M572 57V82L596 58" fill="none" stroke="${OAK}" stroke-width="4.6" stroke-linejoin="round"/>
      <g data-bell style="transform-origin:640px 60px"><path d="M632 57h16v9h-16Z" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="1.6"/><circle cx="640" cy="123" r="8" fill="${ball("#8a92a2")}" stroke="#20242c" stroke-width="1.6"/>
      <path d="M606 118Q616 108 619 88Q622 66 640 66Q658 66 661 88Q664 108 674 118Q640 126 606 118Z" fill="${hg("#a87828", "#fbe6a4", "#d9a441", "#8a5e1c")}" stroke="#4a300a" stroke-width="2.4"/><path d="M618 94Q640 100 662 94M611 112Q640 119 669 112" fill="none" stroke="#7a5418" stroke-width="2"/></g>
      <path d="M640 130V320" stroke="#5a3e1c" stroke-width="11"/><path d="M640 130V320" stroke="#d9ac68" stroke-width="7"/><path d="M640 132V320" stroke="#8a6230" stroke-width="7" stroke-dasharray="2.4 6"/>
      <g transform="translate(490 0)"><path d="M140 316H160L164 326H136Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><path d="M137 326H163L168 366Q150 374 132 366Z" fill="${hg("#a8262c", "#f0585a", "#8f1c22")}" stroke="#3a0c10" stroke-width="2"/>${[142, 150, 158].map((x) => `<path d="M${x} 328V366" stroke="#6a1218" stroke-width="1.6"/>`).join("")}</g>
    </g>
  `);
}

/** 2D 그림 속 물건을 잠깐 흔든다. 각도(도)를 차례로 지난다 (3D 는 played 를 보고 스스로 흔든다) */
function wiggle(el: Element, part: string, degs: number[], ms: number) {
  if (settings().reduceMotion) return;
  const box = el.querySelector?.<SVGGElement>(part);
  if (!box) return;
  if (!box.style.transformOrigin) Object.assign(box.style, { transformBox: "fill-box", transformOrigin: "50% 100%" });
  box.animate(degs.map((d) => ({ transform: `rotate(${d}deg)` })), { duration: ms, easing: "ease-in-out" });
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
        return ctx.say(`${GEARS[sel].name}는 이 막대에 맞지 않는다. 막대 둘레의 원과 크기가 같은 톱니를 끼워야 한다.`);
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

    wallGears(ctx) {
      if (!ctx.flag("clockRunning")) return ctx.say("벽을 꾸민 장식 톱니다. 꼭 붙어 있어서 떨어지지 않는다. 시계가 움직이면 같이 돌 것 같다.");
      ctx.play("gear");
      ctx.say("벽의 장식 톱니들도 신이 나서 빙글빙글 돈다!");
    },
    stairs(ctx) {
      ctx.play("step");
      ctx.say("빙글빙글 도는 계단이다. 위에는 커다란 종이 있을 뿐, 나가는 문은 없다. 어지러우니 그만 올라가자!");
    },
    rug(ctx) {
      ctx.play("paper");
      ctx.say("깔개를 살짝 들춰 보았다. 먼지뿐이다. 에… 에취!");
    },

    /* 동쪽: 작업대 */
    pipes(ctx) {
      ctx.play("water");
      ctx.say("기다란 관에 귀를 대 보았다. 꼬르륵… 시계탑도 배가 고픈가 보다.");
    },
    jars(ctx) {
      ctx.say("유리병마다 나사와 못이 가득하다. 흔들면 짤랑짤랑 소리가 난다.");
    },
    tools(ctx) {
      ctx.say("망치와 톱이 나란히 걸려 있다. H는 정리를 참 잘하나 보다. 지금은 쓸 데가 없다.");
    },
    barrel(ctx) {
      ctx.say("나무통 위에 화분이 앉아 있다. 햇빛이 좋은지 잎이 창문 쪽으로 쭉 뻗었다.");
    },
    window(ctx) {
      if (ctx.el.getAttribute("data-i") === "1") return ctx.say("해가 떠오르고 있다. 저 아래 마을 지붕들이 장난감처럼 작다.");
      ctx.say("구름이 바로 옆에 떠 있다! 시계탑은 정말 높구나.");
    },
    oilCan(ctx) {
      if (ctx.flag("oilTaken")) return ctx.say("기름통이 있던 자리에 동그란 자국만 남았다.");
      ctx.set("oilTaken");
      ctx.give("oilCan");
      ctx.say("🛢️ 선반에서 기름통을 얻었다!");
    },
    blueprint(ctx) {
      const row = gearRow(64, { gearL: 46, gearS: 22, gearM: 34 }, [3, 3]);
      ctx.play("paper");
      ctx.openModal(`<h3>시계 장치 설계도</h3>
        ${svg(`<rect width="380" height="200" fill="#2b5a8a"/>
          <g fill="none" stroke="#9fd6ff" stroke-width="2">
            <rect x="12" y="70" width="50" height="60"/>
            ${row.map(({ x, r }) => gearPath(x, 100, r)).join("")}${gearPath(305, 100, 28)}
          </g>
          <text x="37" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">모터</text>
          <text x="305" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">바늘</text>
          ${row.map(({ x, short }) => `<text x="${x}" y="172" fill="#e3f4ff" font-size="13" text-anchor="middle" font-weight="bold">${short} 것</text>`).join("")}`, "0 0 380 200")}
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
        desc: `뚜껑에 새겨진 글: <i>「${TOOLBOX.carved}」</i>`,
        answer: toolboxCode(),
        mask: "__:__",
        tone: "steel",
        onOpen: () => ctx.set("toolboxOpen"),
        success: "철컥! 공구함이 열렸다.",
        fail: TOOLBOX.later ? "삐빅! 그 시간이 아니다. 이 탑에서 멈춰 있는 것을 찾고, 뚜껑의 글을 다시 읽어 보자." : "삐빅! 그 시간이 아니다. 이 탑에서 멈춰 있는 것을 찾아보자.",
      });
      ctx.say("시간을 맞추는 자물쇠가 달린 공구함이다.");
    },

    /* 서쪽 */
    pigeon(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("구구구! 종소리를 듣고 비둘기 가족이 활짝 깼다.");
      ctx.say("구구구… 비둘기 가족이 둥지에서 꾸벅꾸벅 존다. 종이 울리지 않으니 늦잠을 자나 보다.");
    },
    beans(ctx) {
      ctx.play("paper");
      ctx.say("비둘기가 먹을 콩이 든 자루다. 몇 알 놓아 주자 콕콕콕! 잘도 먹는다.");
    },
    crates(ctx) {
      ctx.play("press");
      ctx.say("나무 상자를 똑똑 두드렸다. 안에서 용수철이 「뿅!」 하고 대답한다.");
    },
    duck(ctx) {
      stamp("duck");
      ctx.play("gear");
      wiggle(ctx.el, "[data-duck]", [0, -9, 8, -9, 8, -6, 0], 1500);
      ctx.say("장난감 오리의 태엽을 감아 주었다. 뒤뚱뒤뚱, 꽥꽥! 그러고는 다시 멈췄다.");
    },
    weights(ctx) {
      ctx.say("시계를 움직이는 무거운 추가 쇠사슬에 매달려 있다.");
    },
    note(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>벽의 쪽지</h3>
        <div class="letter"><p>이 시계는 내 저택의 심장이오.<br/>심장이 다시 뛰면, 철문이 열릴 것이오.</p><p style="text-align:right">— H</p></div>`);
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
      if (ctx.has("oilCan")) return ctx.say("가방에서 기름통을 고르고 톱니를 눌러보자.");
      ctx.say("커다란 톱니가 녹슬어 꿈쩍도 하지 않는다.");
    },

    /* 남쪽 */
    bellRope(ctx) {
      stamp("bell");
      ctx.play("bell");
      wiggle(ctx.el, "[data-bell]", [0, 16, -14, 11, -8, 5, 0], 1800);
      ctx.say("밧줄을 당기자 종이 흔들렸다. 뎅— 뎅— 속이 다 시원하다!");
    },
    chair(ctx) {
      ctx.play("press");
      ctx.say("폭신한 의자다. 앉으니 잠이 솔솔… 안 돼, 시계부터 움직이자!");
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
        desc: `판에 새겨진 글: <i>「손님, 지나온 방들을 기억하시오? ${MEMORY.carved} 맞춰 보시오.」</i>`,
        answer: MEMORY.answer,
        alphabet: MEMORY_SYMBOLS,
        onOpen: () => ctx.set("cabinetOpen"),
        success: "딸깍! 기억 상자가 열렸다.",
        fail: `아니다. ${MEMORY.recall} 떠올려 보자.`,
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

  versions: VERSIONS.length,
  vary(n) {
    ({ pegs: PEGS, toolbox: TOOLBOX, memory: MEMORY } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    const placed = (s.inputs.pegs ?? []).filter(Boolean).length;
    if (!f.toolboxOpen)
      return [
        `동쪽 공구함 뚜껑에 '${TOOLBOX.carved}'${TOOLBOX.later < 0 ? "이라" : "라"}고 적혀 있지. 이 탑에서 멈춘 건 뭘까?`,
        `북쪽 큰 시계(남쪽 철문의 작은 시계도 같아)가 멈춘 시간을 ${TOOLBOX.later ? `보고, 거기서 한 시간 ${TOOLBOX.later > 0 ? "뒤" : "전"} 시각을 ` : ""}시·분 두 자리씩, 4자리로 공구함에 넣어.`,
        `시계는 ${STOPPED.h}시 ${STOPPED.m}분에 멈춰 있어. ${TOOLBOX.later ? `한 시간 ${TOOLBOX.later > 0 ? "뒤는" : "전은"} ${STOPPED.h + TOOLBOX.later}시 ${STOPPED.m}분이야. ` : ""}동쪽 공구함에 ${toolboxCode()}을 누르고 확인.`,
      ];
    if (!f.smallTaken)
      return ["열린 공구함 안을 살펴봐.", "공구함 안에 톱니 하나가 있어.", "동쪽의 열린 공구함을 눌러 작은 톱니를 챙겨."];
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
        "기름통을 고르고 서쪽 녹슨 톱니를 눌러.",
      ];
    if (!f.bigTaken)
      return ["녹이 풀렸어. 이제 움직일 수 있겠지?", "녹을 푼 톱니는 막대에서 뺄 수 있어.", "서쪽 톱니를 한 번 더 눌러 큰 톱니를 챙겨."];
    if (!f.cabinetOpen)
      return [
        "남쪽 기억 상자는 '당신이 지나온 길'을 묻고 있어. 이 저택에서 거쳐온 곳들을 떠올려봐.",
        `그림 하나하나가 ${MEMORY.answer.includes("⚙️") ? "이 저택의" : "지금까지 탈출한"} 방을 뜻해. ${MEMORY.tip}`,
        `기억 상자 네 칸을 ${MEMORY.answer.join(" · ")} (${MEMORY.answer.map((m) => MEMORY_ROOMS[m]).join(" → ")})로 맞추고 '열기'.`,
      ];
    if (!f.midTaken)
      return ["열린 기억 상자 안을 살펴봐.", "상자 안에 마지막 톱니가 있어.", "남쪽의 열린 기억 상자를 눌러 중간 톱니를 챙겨."];
    if (placed < 3)
      return [
        "톱니 세 개가 다 모였어. 북쪽 시계 장치의 빈 막대를 봐.",
        `빈 막대마다 둘레에 원이 그려져 있어. 그 원과 크기가 같은 톱니가 맞는 톱니야. 동쪽 작업대 설계도에도 '${PEGS.map((id) => GEARS[id].name.replace("톱니", "것")).join(" · ")}'이라고 적혀 있어.`,
        `북쪽 빈 막대에 왼쪽부터 ${PEGS.map((id) => GEARS[id].name).join(" · ")}를 하나씩 골라서 끼워.`,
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
