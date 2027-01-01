import { gift, giftNote } from "../engine/easy";
import type { Ctx, GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toPostoffice } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, defs, dg, frame, glow, ground, hg, ink, knob, light, metal, metalV, moulding, panelling, paper, pattern, rng, scribble, slab, table, tiles, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림 이름 → 글자. 우표·도장·목적지 판이 모두 같은 그림을 쓴다 */
export type Picture = "mountain" | "forest" | "sea" | "sun" | "moon" | "star" | "heart" | "island" | "castle" | "village";
export const WORD: Record<Picture, string> = { mountain: "산", forest: "숲", sea: "바다", sun: "해", moon: "달", star: "별", heart: "하트", island: "섬", castle: "성", village: "마을" };

type Path = [cell: number, turn: number][];
/** 다시 하면 바뀌는 답 묶음. 0 번이 처음 답. 이름(하나하루)과 바다별섬은 이야기라서 그대로 둔다 */
const VERSIONS: { card: { stamp: Picture; mark: Picture }; pipes: string; start: string; path: Path; weights: number[]; wheels: Picture[][] }[] = [
  {
    card: { stamp: "sea", mark: "star" },
    pipes: "LILLLILILILL", start: "013031101102", path: [[0, 2], [4, 0], [5, 0], [6, 3], [2, 1], [3, 2], [7, 1], [11, 0]],
    weights: [6, 3, 9, 2, 5],
    wheels: [["mountain", "sea", "forest"], ["sun", "moon", "star"], ["castle", "island", "village"]],
  },
  {
    card: { stamp: "forest", mark: "moon" },
    pipes: "LIILILLLLILL", start: "010102303112", path: [[0, 2], [4, 1], [8, 0], [9, 0], [10, 3], [6, 1], [7, 2], [11, 0]],
    weights: [4, 8, 1, 5, 7],
    wheels: [["forest", "sea", "mountain"], ["moon", "sun", "star"], ["village", "castle", "island"]],
  },
  {
    card: { stamp: "mountain", mark: "heart" },
    pipes: "ILIILILLLLLL", start: "101030301222", path: [[0, 0], [1, 2], [5, 1], [9, 0], [10, 3], [6, 1], [7, 2], [11, 0]],
    weights: [7, 1, 6, 8, 3],
    wheels: [["mountain", "forest", "sea"], ["sun", "star", "moon"], ["village", "island", "castle"]],
  },
];

/** 편지 선반: 가로줄 = 우표 그림, 세로줄 = 도장 모양 */
export const STAMPS: Picture[] = ["mountain", "forest", "sea"];
export const MARKS: Picture[] = ["sun", "moon", "star", "heart"];
/** 엽서에 붙은 우표와 찍힌 도장 → 하나의 편지가 든 칸 */
let CARD = VERSIONS[0].card;
const hanaCell = () => STAMPS.indexOf(CARD.stamp) * MARKS.length + MARKS.indexOf(CARD.mark);
export let HANA_CELL = hanaCell();

/** 유리관 조각 4칸×3줄. I = 곧은 관, L = 꺾인 관. 어떻게 돌려도 이어지는 길은 하나뿐이다 (계산해서 확인했다) */
export let PIPES = [...VERSIONS[0].pipes] as ("I" | "L")[];
let PIPE_START = [...VERSIONS[0].start];
/** 길을 이루는 칸과 그때의 방향 */
let PIPE_PATH = VERSIONS[0].path;
type Side = "U" | "R" | "D" | "L";
const CLOCK: Side[] = ["U", "R", "D", "L"];
const pipeEnds = (type: "I" | "L", turn: number): Side[] => (type === "I" ? (turn % 2 ? ["U", "D"] : ["L", "R"]) : [CLOCK[turn % 4], CLOCK[(turn + 1) % 4]]);
export const pipeTurns = (s: GameState) => PIPE_START.map((v, i) => Number(s.inputs.pipes?.[i] ?? v) % 4);
/** 입구(왼쪽 위)에서 이어진 칸들. 출구(오른쪽 아래)까지 닿으면 done */
export function flow(turns: number[]) {
  const lit: number[] = [];
  let [r, c] = [0, 0];
  let from: Side = "L";
  for (;;) {
    const k: number = r * 4 + c;
    if (r < 0 || r > 2 || c < 0 || c > 3 || lit.includes(k)) return { lit, done: false };
    const ends = pipeEnds(PIPES[k], turns[k]);
    if (!ends.includes(from)) return { lit, done: false };
    lit.push(k);
    const out: Side = ends[0] === from ? ends[1] : ends[0];
    if (k === 11 && out === "R") return { lit, done: true };
    r += out === "D" ? 1 : out === "U" ? -1 : 0;
    c += out === "R" ? 1 : out === "L" ? -1 : 0;
    from = CLOCK[(CLOCK.indexOf(out) + 2) % 4];
  }
}

/** 기계 화면: 보내는 사람 + 받는 사람 */
const NAMES = ["하", "나", "하", "루"];

/** 편지 자루. 기구에는 딱 세 자루, 딱 10 */
export const SACKS = [
  { name: "빨강 줄무늬 자루", short: "빨강", color: "#e2574a", weight: 6 },
  { name: "노랑 물방울 자루", short: "노랑", color: "#f0b93a", weight: 3 },
  { name: "초록 체크 자루", short: "초록", color: "#56a860", weight: 9 },
  { name: "파랑 물결 자루", short: "파랑", color: "#4a8fd6", weight: 2 },
  { name: "보라 세모 자루", short: "보라", color: "#9a68c8", weight: 5 },
];
export const NEED = { count: 3, weight: 10 };
const weigh = (list: number[]) => list.reduce((n, i) => n + SACKS[i].weight, 0);
/** 알맞은 세 자루 (한 가지뿐이다) */
const goodSacks = () => {
  for (let m = 0; m < 32; m++) {
    const list = [0, 1, 2, 3, 4].filter((i) => m & (1 << i));
    if (list.length === NEED.count && weigh(list) === NEED.weight) return list;
  }
  return [];
};

/** 목적지 판의 그림 바퀴 세 개와 답 (장부의 「바다별섬」) */
export let WHEELS = VERSIONS[0].wheels;
const GOAL: Picture[] = ["sea", "star", "island"];
const PLACE = GOAL.map((p) => WORD[p]).join("");
export const wheelAt = (s: GameState) => WHEELS.map((w, i) => Math.min(w.length - 1, Number(s.inputs.dest?.[i]) || 0));

const nums = (s: GameState, key: string) => (s.inputs[key] ?? []).map(Number).filter((n) => Number.isInteger(n) && n >= 0);
export const loaded = (s: GameState) => nums(s, "load").filter((i) => i < SACKS.length);
export const weighed = (s: GameState) => nums(s, "weighed").filter((i) => i < SACKS.length);
/** 저울에 올라간 자루. 없으면 -1 */
export const onScale = (s: GameState) => nums(s, "onScale").find((i) => i < SACKS.length) ?? -1;
export const openCells = (s: GameState) => nums(s, "cells");

/* ───────────────────────── 그림 조각 ───────────────────────── */

const n1 = (v: number) => +v.toFixed(1);
const svg = (inner: string, viewBox = "0 0 800 500", label = "") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"${label ? ` role="img" aria-label="${label}"` : ""}>${inner}${defs()}</svg>`;
/** 3D 에서 텍스처로 쓰는 그림 한 장 (글꼴이 없어도 되게) */
export const sheet = (inner: string, viewBox: string) => svg(`<g font-family="'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif">${inner}</g>`, viewBox);

const CREAM = "#f0dfbe";
const RED = "#d9503f";
const GOLD = "#e0b354";
const NAVY = "#2f4f86";
const BLUE = "#5a9ccb";
const OAK = "#c08a55";

const starPath = (cx: number, cy: number, R: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 ? R * 0.44 : R;
    return `${n1(cx + r * Math.cos(a))} ${n1(cy + r * Math.sin(a))}`;
  }).join("L")}Z`;
const heartPath = (cx: number, cy: number, r: number) =>
  `M${cx} ${n1(cy + r * 0.86)}C${n1(cx - r * 1.5)} ${n1(cy - r * 0.1)} ${n1(cx - r * 0.75)} ${n1(cy - r * 1.15)} ${cx} ${n1(cy - r * 0.38)}C${n1(cx + r * 0.75)} ${n1(cy - r * 1.15)} ${n1(cx + r * 1.5)} ${n1(cy - r * 0.1)} ${cx} ${n1(cy + r * 0.86)}Z`;
const moonPath = (cx: number, cy: number, r: number) => `M${n1(cx + r * 0.34)} ${n1(cy - r * 0.94)}A${r} ${r} 0 1 0 ${n1(cx + r * 0.94)} ${n1(cy + r * 0.34)}A${n1(r * 0.8)} ${n1(r * 0.8)} 0 0 1 ${n1(cx + r * 0.34)} ${n1(cy - r * 0.94)}Z`;

/** 도장 모양 하나 (해·달·별·하트). 한 가지 색으로 */
export function mark(kind: Picture, x: number, y: number, r: number, c: string) {
  if (kind === "moon") return `<path d="${moonPath(x, y, r * 0.92)}" fill="${c}"/>`;
  if (kind === "star") return `<path d="${starPath(x, y, r * 1.08)}" fill="${c}" stroke="${c}" stroke-width="${n1(r * 0.12)}" stroke-linejoin="round"/>`;
  if (kind === "heart") return `<path d="${heartPath(x, y, r * 0.98)}" fill="${c}"/>`;
  return `<circle cx="${x}" cy="${y}" r="${n1(r * 0.52)}" fill="${c}"/><path d="${Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return `M${n1(x + Math.cos(a) * r * 0.68)} ${n1(y + Math.sin(a) * r * 0.68)}L${n1(x + Math.cos(a) * r * 1.02)} ${n1(y + Math.sin(a) * r * 1.02)}`;
  }).join("")}" stroke="${c}" stroke-width="${n1(r * 0.2)}" stroke-linecap="round"/>`;
}

let clipNo = 0;
/** 네모 안에 그린 풍경 하나 (우표·목적지 판). 100×100 기준으로 그려 w×h 에 맞춘다 */
export function view(kind: Picture, x: number, y: number, w: number, h: number) {
  const id = `poV${++clipNo}`;
  const sky = (...c: string[]) => `<rect width="100" height="100" fill="${vg(...c)}"/>`;
  const waves = (y0: number, c: string) => `<path d="M-5 ${y0}q8 -7 16 0t16 0t16 0t16 0t16 0t16 0t16 0V104H-5Z" fill="${c}"/>`;
  const puff = (px: number, py: number, k: number) => `<path transform="translate(${px} ${py}) scale(${k})" d="M-16 5Q-22 4 -20 -2Q-18 -7 -12 -6Q-9 -14 0 -12Q9 -14 11 -6Q20 -7 20 0Q20 5 14 5Z" fill="#fff"/>`;
  const pine = (px: number, py: number, k: number, c: string) => `<g transform="translate(${px} ${py}) scale(${k})"><rect x="-3" y="-8" width="6" height="12" fill="#8a5a34"/><path d="M0 -58L17 -30H9L22 -6H-22L-9 -30H-17Z" fill="${vg(tone(c, 0.2), tone(c, -0.15))}" stroke="${tone(c, -0.45)}" stroke-width="2" stroke-linejoin="round"/></g>`;
  const home = (px: number, py: number, k: number, roof: string) => `<g transform="translate(${px} ${py}) scale(${k})"><rect x="-14" y="-20" width="28" height="22" fill="#fff4de" stroke="#8a6a48" stroke-width="2"/><path d="M-19 -19L0 -38L19 -19Z" fill="${roof}" stroke="${tone(roof, -0.4)}" stroke-width="2" stroke-linejoin="round"/><rect x="-4" y="-11" width="8" height="13" fill="#8a5a34"/></g>`;
  const art: Record<Picture, () => string> = {
    mountain: () => `${sky("#a8dcf6", "#e8f6fb")}${puff(80, 20, 0.8)}<path d="M-4 92L34 24L60 66L74 44L106 92Z" fill="${vg("#8aa4c4", "#5f7c9c")}" stroke="#41597a" stroke-width="2.4" stroke-linejoin="round"/><path d="M34 24L20 49L29 45L35 53L42 45L48 47ZM74 44L64 58L72 56L78 62L85 60Z" fill="#fff" stroke="#41597a" stroke-width="1.6" stroke-linejoin="round"/><path d="M-4 88Q30 76 60 86T104 82V104H-4Z" fill="#8cc46a"/>`,
    forest: () => `${sky("#c6ecd2", "#f0f9e2")}${pine(16, 74, 0.86, "#4f9a5a")}${pine(84, 74, 0.9, "#4f9a5a")}<path d="M-4 76Q40 66 104 76V104H-4Z" fill="#7dba5c"/>${pine(34, 88, 1.08, "#3f8a4c")}${pine(66, 90, 1.16, "#5aa85c")}`,
    sea: () => `${sky("#bfe8fa", "#eefaff")}${puff(24, 20, 0.8)}${waves(56, "#6cbce8")}<path d="M50 14V52" stroke="#7a5230" stroke-width="3"/><path d="M53 16Q76 32 78 50H53Z" fill="#fff" stroke="#c0a888" stroke-width="1.6"/><path d="M47 22Q32 36 30 50H47Z" fill="#ffd9d2" stroke="#c0a888" stroke-width="1.6"/><path d="M26 54H80Q76 68 64 70H42Q30 68 26 54Z" fill="${vg("#e2694e", "#a83c2c")}" stroke="#6a2a1e" stroke-width="2"/>${waves(70, "#3f98d4")}${waves(84, "#2a7ab8")}`,
    sun: () => `${sky("#ffe9a8", "#fff6da")}${mark("sun", 50, 50, 40, "#f39a2c")}<circle cx="50" cy="50" r="20" fill="${ball("#ffcc3f")}" stroke="#d9821c" stroke-width="2"/>`,
    moon: () => `${sky("#2f4386", "#5a72b8")}<g fill="#fff6d0">${[[18, 20], [80, 26], [84, 70], [22, 78], [66, 14]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2"/>`).join("")}</g><path d="${moonPath(48, 50, 30)}" fill="#ffe58a" stroke="#c99a2e" stroke-width="2.4"/>`,
    star: () => `${sky("#24407e", "#4a6cb4")}<g fill="#fff6d0">${[[16, 24], [84, 22], [82, 80], [18, 74]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2"/>`).join("")}</g><path d="${starPath(50, 53, 36)}" fill="${ball("#ffd23f")}" stroke="#b8820c" stroke-width="3" stroke-linejoin="round"/>`,
    heart: () => `${sky("#ffe0e4", "#fff4f4")}<path d="${heartPath(50, 50, 34)}" fill="${ball("#e8566a")}" stroke="#9a2a3c" stroke-width="2.4"/>`,
    island: () => `${sky("#a8e0f8", "#f0fbff")}${puff(80, 18, 0.7)}${waves(62, "#59b4e4")}<path d="M12 78Q20 56 50 56T90 78Z" fill="${vg("#ffe7ac", "#e6c078")}" stroke="#b08a4a" stroke-width="2"/><path d="M52 60Q46 42 54 28" fill="none" stroke="#8a5a34" stroke-width="6" stroke-linecap="round"/>${[[-26, -4], [-18, -16], [4, -20], [22, -12], [26, 4]].map(([a, b]) => `<path d="M54 28Q${54 + a * 0.6} ${20 + b * 0.7} ${54 + a} ${30 + b}Q${54 + a * 0.4} ${30 + b * 0.3} 54 28Z" fill="#4aa85a" stroke="#2c7a3c" stroke-width="1.6"/>`).join("")}${waves(82, "#2f88c4")}`,
    castle: () => `${sky("#d8d0f4", "#fbf4ff")}<path d="M-4 84Q50 70 104 84V104H-4Z" fill="#8cc46a"/><g stroke="#5a5478" stroke-width="2.2" stroke-linejoin="round"><path d="M22 86V48H32V54H42V48H58V54H68V48H78V86Z" fill="${vg("#e6e2f2", "#b4aed0")}"/><path d="M14 86V38H30V86ZM70 86V38H86V86Z" fill="${vg("#f2effa", "#c2bcdc")}"/><path d="M10 38L22 14L34 38ZM66 38L78 14L90 38Z" fill="#d9583f"/><path d="M42 86V72Q50 60 58 72V86Z" fill="#7a5230"/></g>`,
    village: () => `${sky("#ffdcb0", "#fff2dc")}<path d="M-4 78Q50 66 104 78V104H-4Z" fill="#9acb6e"/>${home(22, 80, 0.98, "#d9583f")}${home(78, 80, 0.98, "#4a86c8")}${home(50, 92, 1.18, "#e8a23a")}`,
  };
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 100 100" preserveAspectRatio="none"><clipPath id="${id}"><rect width="100" height="100"/></clipPath><g clip-path="url(#${id})">${art[kind]()}</g></svg>`;
}

/** 톱니 모양 테두리가 있는 우표 */
export function stamp(kind: Picture, x: number, y: number, w: number, h: number) {
  const t = w * 0.075;
  const holes = (len: number) => Math.max(5, Math.round(len / (t * 1.9)));
  const dots: string[] = [];
  for (const [nx, ny] of [[holes(w), 0], [0, holes(h)]])
    for (let i = 0; i <= (nx || ny); i++)
      for (const far of [0, 1]) dots.push(nx ? `<circle cx="${n1(x + (w * i) / nx)}" cy="${y + h * far}" r="${n1(t * 0.62)}"/>` : `<circle cx="${x + w * far}" cy="${n1(y + (h * i) / ny)}" r="${n1(t * 0.62)}"/>`);
  return `<g><rect x="${x + 1.5}" y="${y + 2.5}" width="${w}" height="${h}" fill="#000" opacity=".2"/><g fill="#fffdf6" stroke="#b8a888" stroke-width=".8">${dots.join("")}</g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fffdf6"/>${view(kind, n1(x + t), n1(y + t), n1(w - t * 2), n1(h - t * 2))}<rect x="${n1(x + t)}" y="${n1(y + t)}" width="${n1(w - t * 2)}" height="${n1(h - t * 2)}" fill="none" stroke="#5a4a34" stroke-width="1"/></g>`;
}
/** 동그란 도장 자국 + 물결 */
export function postmark(kind: Picture, x: number, y: number, r: number, c = "#3f5490", tail = true) {
  return `<g opacity=".92" fill="none" stroke="${c}"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="${n1(r * 0.09)}"/><circle cx="${x}" cy="${y}" r="${n1(r * 0.82)}" stroke-width="${n1(r * 0.05)}"/>${tail ? [-0.5, -0.17, 0.17, 0.5].map((k) => `<path d="M${n1(x - r * 1.06)} ${n1(y + r * k)}q${n1(-r * 0.2)} ${n1(-r * 0.16)} ${n1(-r * 0.4)} 0t${n1(-r * 0.4)} 0t${n1(-r * 0.4)} 0" stroke-width="${n1(r * 0.07)}"/>`).join("") : ""}</g>${mark(kind, x, y, r * 0.56, c)}`;
}
/** 봉투 뒷면. 뚜껑이 접히고 가운데 봉인이 있다 */
export function envelope(x: number, y: number, w: number, rot = 0, c = "#fff8e8", seal = RED) {
  const h = w * 0.64;
  const [l, t] = [-w / 2, -h / 2];
  return `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(rot)})"><rect x="${n1(l)}" y="${n1(t)}" width="${n1(w)}" height="${n1(h)}" rx="${n1(w * 0.03)}" fill="${vg(tone(c, 0.3), tone(c, -0.12))}" stroke="${tone(c, -0.5)}" stroke-width="${n1(Math.max(0.8, w * 0.026))}"/><path d="M${n1(l)} ${n1(-t)}L${n1(-w * 0.1)} 0M${n1(-l)} ${n1(-t)}L${n1(w * 0.1)} 0" stroke="${tone(c, -0.3)}" stroke-width="${n1(Math.max(0.6, w * 0.018))}"/><path d="M${n1(l)} ${n1(t)}L0 ${n1(h * 0.12)}L${n1(-l)} ${n1(t)}Z" fill="${tone(c, 0.35)}" stroke="${tone(c, -0.45)}" stroke-width="${n1(Math.max(0.7, w * 0.022))}" stroke-linejoin="round"/><circle cy="${n1(h * 0.08)}" r="${n1(w * 0.085)}" fill="${seal}" stroke="${tone(seal, -0.4)}" stroke-width="${n1(w * 0.014)}"/></g>`;
}
const PAPERS = ["#fff8e8", "#fde4dc", "#e2eefb", "#fdf0c4", "#e6f4dc"];

/** 엽서 앞면 340×220 */
export function postcard(x = 0, y = 0) {
  return `<g transform="translate(${x} ${y})">${paper(0, 0, 340, 220, "#fdf3d8")}<rect x="8" y="8" width="324" height="204" rx="3" fill="none" stroke="#d99a8a" stroke-width="3" stroke-dasharray="12 8"/><path d="M190 34V196" stroke="#d8c39a" stroke-width="1.6"/>
    <g fill="#33426a" font-size="18"><text x="24" y="50" font-weight="bold">오빠에게.</text><text x="24" y="84">벌써 보고 싶어!</text><text x="24" y="114">답장 꼭 해 줘.</text><text x="176" y="156" text-anchor="end" font-weight="bold">— 하나</text></g>
    <path d="M28 176q8 -14 16 0q8 14 16 0q8 -14 16 0" fill="none" stroke="#e08a9a" stroke-width="3" stroke-linecap="round"/><path d="${heartPath(98, 176, 8)}" fill="#e08a9a"/>
    ${stamp(CARD.stamp, 246, 22, 74, 88)}
    <g stroke="#c9b48a" stroke-width="1.6"><path d="M204 142H318M204 166H318M204 190H290"/></g><text x="206" y="161" font-size="13" fill="#7a6a4c">받는 사람</text><text x="274" y="162" font-size="17" font-weight="bold" fill="#33426a">H</text>
    ${postmark(CARD.mark, 244, 104, 29)}</g>`;
}

/** 봉투 앞면: 둘 다 H 라서 기계가 읽지 못한다 */
const hhEnvelope = () => `${paper(0, 0, 300, 150, "#fdf3d8")}<path d="M0 0h20l-20 20zM300 150h-20l20 -20z" fill="#d9705f"/><g fill="#33426a"><text x="20" y="42" font-size="14">보내는 사람</text><text x="108" y="44" font-size="22" font-weight="bold">H</text><text x="112" y="104" font-size="14">받는 사람</text><text x="190" y="108" font-size="26" font-weight="bold">H</text></g><path d="M20 52H140M112 116H270" stroke="#c9b48a" stroke-width="1.6"/>${stamp(CARD.stamp, 236, 14, 46, 54)}${postmark(CARD.mark, 226, 62, 17, "#3f5490", false)}`;

/* ── 펠리컨 우체국장 (발끝이 원점, 키 약 186) ── */
export function pelican(x: number, y: number, k: number, awake: boolean) {
  const LINE = "#5d6d82";
  const beak = `<g transform="rotate(${awake ? -4 : 38} 36 -148)">
      <path d="M34 -146L110 -126Q100 -92 66 -94Q38 -98 32 -138Z" fill="${vg("#ffd27a", "#f0a13c")}" stroke="#a8641c" stroke-width="2.2" stroke-linejoin="round"/><path d="M44 -126Q62 -106 92 -114" fill="none" stroke="#c97a24" stroke-width="1.8" opacity=".7"/>
      <path d="M34 -158Q82 -156 114 -130Q118 -122 109 -122L34 -140Z" fill="${vg("#ffb54a", "#ee8426")}" stroke="#a8541c" stroke-width="2.2" stroke-linejoin="round"/><path d="M42 -152Q78 -150 104 -132" fill="none" stroke="#fff" stroke-width="2" opacity=".55" stroke-linecap="round"/><circle cx="50" cy="-148" r="1.6" fill="#a8541c"/></g>`;
  const eye = awake
    ? `<circle cx="26" cy="-154" r="7.4" fill="#fff" stroke="${LINE}" stroke-width="1.6"/><circle cx="28" cy="-153.4" r="4" fill="#22304a"/><circle cx="29.4" cy="-155" r="1.5" fill="#fff"/><path d="M17 -165Q24 -170 32 -166" fill="none" stroke="${LINE}" stroke-width="2.4" stroke-linecap="round"/>`
    : `<path d="M18 -154Q25 -147 33 -153" fill="none" stroke="#3a4a64" stroke-width="2.8" stroke-linecap="round"/>`;
  const feather = (a: number, b: number) => `<path d="M${a} ${b}q12 8 24 -1" fill="none" stroke="#9fb0c6" stroke-width="2" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <g fill="${vg("#ffb54a", "#e07a22")}" stroke="#a8541c" stroke-width="2" stroke-linejoin="round"><path d="M-16 -16V-3L-26 3H-4L-8 -3V-16ZM8 -16V-3L-2 3H20L16 -3V-16Z"/></g>
    <path d="M-40 -44L-72 -26L-62 -42L-78 -44L-64 -54L-74 -62L-42 -68Z" fill="${vg("#f4f8fc", "#c2cfde")}" stroke="${LINE}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-52 -54Q-54 -106 -14 -112Q34 -114 44 -68Q48 -28 20 -14Q-6 -4 -30 -13Q-50 -26 -52 -54Z" fill="${dg("#ffffff", "#f4f8fc", "#ccd8e6")}" stroke="${LINE}" stroke-width="2.4"/>
    <path d="M-16 -98Q-14 -132 2 -146L38 -144Q36 -112 42 -76Q20 -92 -16 -98Z" fill="${hg("#e2eaf3", "#ffffff", "#e6edf5")}" stroke="${LINE}" stroke-width="2.2"/><path d="M-12 -98Q12 -94 38 -80L36 -98L-10 -110Z" fill="#fdfeff"/>
    <path d="M-48 -64Q-42 -98 -6 -94Q18 -88 14 -58Q6 -32 -26 -28Q-48 -36 -48 -64Z" fill="${vg("#f7fafd", "#b9c8da")}" stroke="${LINE}" stroke-width="2.2"/>${feather(-34, -74)}${feather(-12, -74)}${feather(-38, -60)}${feather(-16, -58)}${feather(-32, -46)}
    <circle cx="20" cy="-152" r="22" fill="${ball("#fbfdff")}" stroke="${LINE}" stroke-width="2.2"/><circle cx="34" cy="-142" r="4" fill="#ffc0b0" opacity=".8"/>
    ${beak}${eye}
    <path d="M-6 -168Q-6 -196 20 -196Q46 -195 46 -172Q20 -180 -6 -168Z" fill="${vg("#4a72b4", "#2a4680")}" stroke="#1a2c54" stroke-width="2.2"/><path d="M-7 -170Q20 -182 47 -174L46 -166Q20 -174 -5 -162Z" fill="${vg("#24407a", "#1c3264")}" stroke="#1a2c54" stroke-width="1.8"/><path d="M42 -173Q60 -174 66 -164Q54 -162 42 -166Z" fill="#1c3264" stroke="#1a2c54" stroke-width="1.6"/>
    <circle cx="28" cy="-184" r="7" fill="${ball("#ffd24e")}" stroke="#8a6010" stroke-width="1.4"/><path d="M24 -186.5H32V-181H24ZM24 -186.5L28 -183.4L32 -186.5" fill="none" stroke="#7a5410" stroke-width="1.2"/>
    <g transform="translate(20 -112) rotate(8)"><path d="M0 0L-17 -9V9ZM0 0L17 -9V9Z" fill="${vg("#f0705e", "#b8362a")}" stroke="#7a2018" stroke-width="1.8" stroke-linejoin="round"/><circle r="4.6" fill="#e8604e" stroke="#7a2018" stroke-width="1.6"/></g>
  </g>`;
}
const zzz = (x: number, y: number) => `<g fill="#3f64a8" stroke="#fff" stroke-width="4" paint-order="stroke" font-weight="bold" pointer-events="none"><text x="${x}" y="${y}" font-size="20">Z</text><text x="${x + 18}" y="${y - 18}" font-size="26">Z</text><text x="${x + 40}" y="${y - 40}" font-size="33">Z</text></g>`;

/* ── 자루 (바닥 가운데가 원점, 키 약 90) ── */
function sackCloth(i: number) {
  const c = SACKS[i].color;
  const k = tone(c, -0.28), l = tone(c, 0.42);
  return [
    () => pattern("poS0", 16, 16, `<rect width="16" height="16" fill="${c}"/><rect width="7" height="16" fill="${l}"/>`),
    () => pattern("poS1", 20, 20, `<rect width="20" height="20" fill="${c}"/><circle cx="5" cy="5" r="3.8" fill="#fff6d6"/><circle cx="15" cy="15" r="3.8" fill="#fff6d6"/>`),
    () => pattern("poS2", 20, 20, `<rect width="20" height="20" fill="${c}"/><rect width="10" height="10" fill="${l}"/><rect x="10" y="10" width="10" height="10" fill="${k}"/>`),
    () => pattern("poS3", 24, 14, `<rect width="24" height="14" fill="${c}"/><path d="M0 7q6 -7 12 0t12 0" fill="none" stroke="#e2f2ff" stroke-width="3.4"/>`),
    () => pattern("poS4", 20, 20, `<rect width="20" height="20" fill="${c}"/><path d="M5 1L10 9H0ZM15 11L20 19H10Z" fill="#f2e2ff"/>`),
  ][i]();
}
function sack(x: number, y: number, i: number, tag: boolean, k = 1) {
  const c = SACKS[i].color;
  const body = "M-14 -70Q-40 -58 -42 -28Q-43 -4 -30 0H30Q43 -4 42 -28Q40 -58 14 -70Z";
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})"><path d="${body}" fill="${sackCloth(i)}"/><path d="${body}" fill="${hg("#ffffff", "#ffffff", "#000000")}" opacity=".16"/><path d="${body}" fill="none" stroke="${ink(c)}" stroke-width="2.6"/>
    <path d="M-24 -52Q-32 -30 -26 -8M-6 -62Q-10 -34 -6 -6M24 -52Q32 -30 27 -8" fill="none" stroke="${tone(c, -0.5)}" stroke-width="2" opacity=".5"/>
    <path d="M-13 -72Q-24 -88 -18 -92Q-8 -84 0 -92Q8 -84 18 -92Q24 -88 13 -72Z" fill="${vg(tone(c, 0.25), tone(c, -0.12))}" stroke="${ink(c)}" stroke-width="2.4" stroke-linejoin="round"/><rect x="-16" y="-75" width="32" height="8" rx="4" fill="${metalV("#e2c48c")}" stroke="#6a4c22" stroke-width="1.6"/>
    ${tag ? `<path d="M10 -70L20 -50" stroke="#6a4c22" stroke-width="1.8"/><g transform="translate(20 -36) rotate(7)"><path d="M-15 -11L-8 -18H8L15 -11V18H-15Z" fill="#fff9e6" stroke="#6a4c22" stroke-width="2"/><circle cy="-11.5" r="2.4" fill="#6a4c22"/><text y="13" font-size="24" font-weight="bold" text-anchor="middle" fill="#3a2a16">${SACKS[i].weight}</text></g>` : ""}</g>`;
}

/* ── 유리관 조각 (한 칸 85×85) ── */
const PIPE_D = { I: "M0 42.5H85", L: "M42.5 0A42.5 42.5 0 0 0 85 42.5" };
export function pipeTile(type: "I" | "L", lit: boolean) {
  const d = PIPE_D[type];
  const collar = `<rect x="78" y="25" width="8" height="35" rx="3" fill="${metalV(GOLD)}" stroke="#7a5820" stroke-width="1.6"/>`;
  const second = type === "I" ? `<rect x="-1" y="25" width="8" height="35" rx="3" fill="${metalV(GOLD)}" stroke="#7a5820" stroke-width="1.6"/>` : `<rect x="25" y="-1" width="35" height="8" rx="3" fill="${metal(GOLD)}" stroke="#7a5820" stroke-width="1.6"/>`;
  return `<g fill="none"><path d="${d}" stroke="${lit ? "#a8641c" : "#4a7a9c"}" stroke-width="30"/><path d="${d}" stroke="${lit ? "#ffcf4e" : "#bfe2f4"}" stroke-width="25"/><path d="${d}" stroke="${lit ? "#fff0b0" : "#e9f7fd"}" stroke-width="13"/><path d="${d}" stroke="#fff" stroke-width="4" opacity=".9" transform="${type === "I" ? "translate(0 -7)" : "translate(5 -5)"}"/></g>${collar}${second}`;
}
/** 기계 앞 유리 속에 보이는 관들 (지금 돌려 둔 모양 그대로) */
function miniPipes(s: GameState, x: number, y: number, cell: number) {
  const turns = pipeTurns(s);
  const { lit } = flow(turns);
  return PIPES.map((t, i) => `<g transform="translate(${x + (i % 4) * cell} ${y + Math.floor(i / 4) * cell}) scale(${n1(cell) / 85}) rotate(${turns[i] * 90} 42.5 42.5)">${pipeTile(t, !!s.flags.valveOn && lit.includes(i))}</g>`).join("");
}

/** 폭신한 구름 (가운데 아래가 원점, 폭 약 116) */
const cloud = (x: number, y: number, k = 1, c = "#ffffff", a = 1) =>
  `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})" opacity="${a}"><path d="M-46 0Q-64 -1 -59 -17Q-54 -29 -38 -27Q-32 -46 -10 -44Q8 -54 24 -38Q44 -40 48 -23Q65 -18 57 -3Q53 1 42 0Z" fill="${vg(tone(c, 0.5), c, tone(c, -0.14))}"/><path d="M-34 -20Q-26 -36 -10 -34M14 -34Q24 -34 28 -26" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/></g>`;
/** 구름 바다가 펼쳐진 하늘 (x,y,w,h 안) */
function skyView(id: string, x: number, y: number, w: number, h: number, shape: string, seed = 3) {
  const r = rng(seed);
  const row = (cy: number, k: number, c: string, n: number) => Array.from({ length: n }, (_, i) => cloud(x + (w * (i + 0.5)) / n + (r() - 0.5) * 30, cy + r() * 10, k * (0.85 + r() * 0.35), c)).join("");
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#6fb8ec", "#a6d8f6", "#fdf3dc")}"/><circle cx="${x + w * 0.82}" cy="${y + h * 0.24}" r="${n1(h * 0.42)}" fill="${light("#fff6c8", 0.95)}"/><circle cx="${x + w * 0.82}" cy="${y + h * 0.24}" r="${n1(Math.min(22, h * 0.1))}" fill="#fffbe2"/>
    ${cloud(x + w * 0.22, y + h * 0.3, Math.min(0.8, w / 420), "#ffffff", 0.95)}${cloud(x + w * 0.6, y + h * 0.44, Math.min(0.55, w / 560), "#ffffff", 0.9)}${row(y + h * 0.74, 0.7, "#e6f0fa", 6)}${row(y + h * 0.88, 0.95, "#f2f7fc", 5)}${row(y + h * 1.04, 1.25, "#ffffff", 5)}</g>`;
}

/* ───────────────────────── 벽·바닥 ───────────────────────── */

const LOOK: Look = { light: "#fffbe6", lightPower: 0.45, edge: "#25466e", edgePower: 0.24, tagBg: "#27405f", tagFg: "#f4f9ff", tagY: 102 };

/** 천장 아래를 지나는 유리관. 편지가 떠다닌다 */
const TUBE_Y = 62;
function tube(seed: number, down = 0) {
  const r = rng(seed);
  const c = "#8cc6e4";
  const mails = Array.from({ length: 7 }, (_, i) => envelope(20 + i * 114 + r() * 40, TUBE_Y + 13.5 + (r() - 0.5) * 2, 29, (r() - 0.5) * 24, PAPERS[i % 5], [RED, NAVY, "#5aa060"][i % 3])).join("");
  const glass = (x: number, y: number, w: number, h: number, v = false) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${v ? hg("#ffffff", "#bfe4f6", "#8cc6e4") : vg("#ffffff", "#bfe4f6", "#8cc6e4")}" opacity=".26"/>${v ? `<path d="M${x} ${y}V${y + h}M${x + w} ${y}V${y + h}" stroke="${tone(c, -0.35)}" stroke-width="2"/><path d="M${x + 6} ${y}V${y + h}" stroke="#fff" stroke-width="3" opacity=".85"/>` : `<path d="M${x} ${y}H${x + w}M${x} ${y + h}H${x + w}" stroke="${tone(c, -0.35)}" stroke-width="2"/><path d="M${x} ${y + 6}H${x + w}" stroke="#fff" stroke-width="3" opacity=".85"/>`}`;
  const ring = (x: number) => `<rect x="${x - 5}" y="${TUBE_Y - 4}" width="10" height="34" rx="3" fill="${metalV(GOLD)}" stroke="#7a5820" stroke-width="1.6"/><path d="M${x} ${TUBE_Y - 4}V40" stroke="#7a5820" stroke-width="4"/><path d="M${x} ${TUBE_Y - 4}V40" stroke="${GOLD}" stroke-width="2"/>`;
  return `<g data-hotspot="tube">${down ? `${glass(down - 13, TUBE_Y + 26, 26, 46, true)}${envelope(down, TUBE_Y + 50, 22, 78, PAPERS[1])}` : ""}<rect y="${TUBE_Y}" width="800" height="26" fill="#f2fbff" opacity=".7"/>${mails}${glass(0, TUBE_Y, 800, 26)}${[60, 230, 400, 570, 740].map(ring).join("")}${down ? `<rect x="${down - 19}" y="${TUBE_Y + 22}" width="38" height="9" rx="3" fill="${metal(GOLD)}" stroke="#7a5820" stroke-width="1.6"/>` : ""}</g>`;
}

/** 빨강·하양 차양. 구름 우체국의 지붕 끝 */
function awning() {
  let out = "";
  for (let i = 0; i < 20; i++) {
    const c = i % 2 ? "#fff4e2" : RED;
    out += `<path d="M${i * 40} 8H${i * 40 + 40}V32A20 13 0 0 1 ${i * 40} 32Z" fill="${vg(tone(c, 0.12), tone(c, -0.14))}" stroke="${tone(c, -0.4)}" stroke-width="1.6"/>`;
  }
  return `<g pointer-events="none"><rect y="10" width="800" height="50" fill="${vg("#1c3a5c", "#1c3a5c")}" opacity=".16"/>${out}${moulding(0, 12, "#c24334")}</g>`;
}

function wall(label: string, inner: string, o: { seed: number; down?: number; hole?: string } = { seed: 1 }) {
  const paperFill = pattern("poPaper", 132, 116, `<rect width="132" height="116" fill="#a9d8ef"/><rect width="66" height="116" fill="#b8e0f3"/><path d="M0 0V116M66 0V116" stroke="#d6eefa" stroke-width="2"/><g fill="#f4fbff"><path transform="translate(33 34) scale(.42)" d="M-46 0Q-64 -1 -59 -17Q-54 -29 -38 -27Q-32 -46 -10 -44Q8 -54 24 -38Q44 -40 48 -23Q65 -18 57 -3Q53 1 42 0Z"/><path transform="translate(99 92) scale(.42)" d="M-46 0Q-64 -1 -59 -17Q-54 -29 -38 -27Q-32 -46 -10 -44Q8 -54 24 -38Q44 -40 48 -23Q65 -18 57 -3Q53 1 42 0Z"/></g><g fill="#fffaf0" stroke="#8cc0dc" stroke-width="1.4"><path d="M89 20h20v13h-20zM89 20l10 8l10 -8M23 78h20v13h-20zM23 78l10 8l10 -8"/></g>`);
  return svg(`${sceneDefs("po", LOOK)}
    <rect width="800" height="302" fill="${paperFill}"/><rect width="800" height="302" fill="${vg("#ffffff", "#7fbfe0")}" opacity=".2"/>
    ${panelling(300, 102, CREAM, 8)}
    ${o.hole ?? ""}
    ${tiles(402, "#f6ead2", "#c9e2ee", 5, 9, 0.06, "#a9b4b4")}
    ${tube(o.seed, o.down)}${awning()}
    ${objects("po", inner)}${finish("po", label, LOOK)}`);
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  const awake = !!f.awake;
  /* 창구 */
  const counter = `${ground(156, 402, 138)}${slab(34, 312, 246, 90, "#e9cf9e", { r: 3 })}${bevel(44, 326, 70, 66, "#f6e6c4", 6, true, null)}${bevel(122, 326, 70, 66, "#f6e6c4", 6, true, null)}${bevel(200, 326, 70, 66, "#f6e6c4", 6, true, null)}
    <circle cx="157" cy="359" r="20" fill="${ball(RED)}" stroke="#7a2018" stroke-width="2"/><path d="M146 351H168V367H146ZM146 351L157 360L168 351" fill="none" stroke="#fff4e2" stroke-width="2.4" stroke-linejoin="round"/>${wood(24, 299, 266, 15, OAK, { r: 4, gloss: 0.5 })}<rect x="34" y="314" width="246" height="5" fill="#000" opacity=".22"/>`;
  const perch = `<path d="M158 300V290" stroke="#5a3e12" stroke-width="11"/><path d="M158 300V290" stroke="${GOLD}" stroke-width="7"/><rect x="104" y="284" width="108" height="9" rx="4.5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>${knob(104, 288.5, 6)}${knob(212, 288.5, 6)}`;
  const bell = `<g data-hotspot="bell"><rect x="230" y="256" width="52" height="46" fill="transparent"/><path d="M238 296Q238 268 256 268Q274 268 274 296Z" fill="${metal("#ffd24e")}" stroke="#7a5410" stroke-width="2.2"/><path d="M246 290Q246 276 253 273" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".8"/><rect x="234" y="294" width="44" height="6" rx="3" fill="${metalV("#7a5230")}" stroke="#3a2414" stroke-width="1.6"/><rect x="253" y="262" width="6" height="8" fill="#8a6010"/>${knob(256, 260, 5, "#ffd24e")}</g>`;
  const ledger = `<g data-hotspot="ledger"><rect x="28" y="246" width="70" height="56" fill="transparent"/><path d="M40 300L58 262H92L84 300Z" fill="${vg(tone(OAK, -0.1), tone(OAK, -0.35))}" stroke="#4a3018" stroke-width="2"/>${
    f.namesOk
      ? `<g transform="rotate(-6 64 274)"><path d="M30 254Q46 246 63 255Q80 246 98 254V290Q80 283 63 291Q46 283 30 290Z" fill="#8a3a32" stroke="#4a1a16" stroke-width="2"/><path d="M34 252Q49 246 63 254Q78 246 94 252V285Q78 279 63 287Q49 279 34 285Z" fill="${hg("#fffaf0", "#e8dcc0", "#fffaf0")}" stroke="#a89468" stroke-width="1.4"/><path d="M63 254V287" stroke="#a89468" stroke-width="1.6"/>${scribble(39, 260, 18, 4, 6, "#7a86a8")}${scribble(69, 260, 19, 4, 6, "#7a86a8")}${f.letterTaken ? "" : `${glow(80, 262, 30, "#ffe9a0", 0.9)}${envelope(80, 262, 30, 12, "#e2eefb", NAVY)}`}</g>`
      : `<g transform="rotate(-6 64 274)"><rect x="34" y="250" width="60" height="42" rx="3" fill="${vg("#c05a4c", "#8a3a32")}" stroke="#4a1a16" stroke-width="2.2"/><rect x="34" y="250" width="9" height="42" fill="#7a2c26"/><rect x="50" y="260" width="36" height="16" rx="2" fill="#fff4d8" stroke="#6a4c22" stroke-width="1.4"/><text x="68" y="272" font-size="11.5" font-weight="bold" text-anchor="middle" fill="#4a3018">장부</text><path d="M40 288H92" stroke="#fff2d2" stroke-width="2.4"/></g>`
  }</g>`;

  /* 분류 기계 */
  const M = BLUE;
  const bolt = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="3" fill="${ball("#d9e2ea")}" stroke="${ink(M)}" stroke-width="1"/>`;
  const on = !!f.pipesOk, ok = !!f.namesOk;
  const valve = f.valveOn
    ? `<g transform="translate(408 340) rotate(${on ? 45 : 0})">${[0, 60, 120].map((a) => `<path d="M-24 0H24" stroke="#17356a" stroke-width="10" stroke-linecap="round" transform="rotate(${a})"/><path d="M-24 0H24" stroke="#4a86e0" stroke-width="6" stroke-linecap="round" transform="rotate(${a})"/>`).join("")}<circle r="25" fill="none" stroke="#17356a" stroke-width="11"/><circle r="25" fill="none" stroke="#4a86e0" stroke-width="7"/><path d="M-20 -15A25 25 0 0 1 8 -23.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>${knob(0, 0, 8, "#7ab0f4")}</g>`
    : `<circle cx="408" cy="340" r="25" fill="#2a4a66" stroke="${ink(M)}" stroke-width="2.4"/><circle cx="408" cy="340" r="15" fill="#14283c"/><path d="M401 333H415V347H401Z" fill="${metalV("#c9d2da")}" stroke="#4a5866" stroke-width="1.6"/><path d="M386 328A25 25 0 0 1 396 318" fill="none" stroke="#6aa0f0" stroke-width="4" stroke-linecap="round"/>`;
  const faces = ok ? NAMES : on ? ["?", "?", "?", "?"] : ["", "", "", ""];
  const machine = `${ground(470, 402, 176)}
    <path d="M352 134H410L398 112H366Z" fill="${metalV(GOLD)}" stroke="#7a5820" stroke-width="2"/>
    <rect x="334" y="388" width="34" height="14" rx="3" fill="#34546c" stroke="#1c3040" stroke-width="2"/><rect x="574" y="388" width="34" height="14" rx="3" fill="#34546c" stroke="#1c3040" stroke-width="2"/>
    <path d="M322 160Q322 132 350 132H592Q620 132 620 160V390H322Z" fill="${vg(tone(M, 0.3), M, tone(M, -0.24))}" stroke="${ink(M)}" stroke-width="3"/><path d="M328 384V162Q328 138 352 138H590" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>
    <rect x="394" y="141" width="154" height="25" rx="12" fill="#fff6e0" stroke="#7a5820" stroke-width="2"/><text x="471" y="159" font-size="15" font-weight="bold" text-anchor="middle" fill="#3a4a6a">편지 분류 기계</text>
    ${bolt(338, 152)}${bolt(604, 152)}${bolt(334, 376)}${bolt(608, 376)}
    <rect x="334" y="170" width="152" height="118" rx="7" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="340" y="176" width="140" height="106" fill="#23425e"/>${miniPipes(s, 340, 176.5, 35)}<path d="M340 282L400 176H424L364 282Z" fill="#fff" opacity=".12"/>
    ${valve}
    <path d="M334 298H608" stroke="${tone(M, -0.45)}" stroke-width="2.4" opacity=".55"/><path d="M334 300.4H608" stroke="#fff" stroke-width="1.6" opacity=".4"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="448" y="${318 + i * 10}" width="42" height="5.4" rx="2.7" fill="#1f3c54"/><path d="M450 ${324.6 + i * 10}H488" stroke="#fff" stroke-width="1.2" opacity=".4"/>`).join("")}
    <path d="M334 380H608" stroke="${GOLD}" stroke-width="4"/><path d="M334 382.6H608" stroke="#7a5820" stroke-width="1.4"/>
    <circle cx="526" cy="342" r="21" fill="#fffaf0" stroke="${ink(M)}" stroke-width="3"/><path d="M512 350A16 16 0 1 1 540 350" fill="none" stroke="#c9b48a" stroke-width="3"/><path d="M526 344L${on ? "537 333" : "514 338"}" stroke="${RED}" stroke-width="3" stroke-linecap="round"/>${knob(526, 344, 3, "#5a4a3a")}
    ${on ? glow(582, 342, 34, ok ? "#9affa0" : "#ffe08a", 0.9) : ""}<circle cx="582" cy="342" r="13" fill="${ball(ok ? "#5ad06a" : on ? "#ffc83a" : "#8a5a54")}" stroke="${ink(M)}" stroke-width="3"/>`;
  const screen = `<g data-hotspot="screen"><rect x="494" y="170" width="114" height="78" rx="9" fill="${metalV("#f0e2c2")}" stroke="#6a5432" stroke-width="2.4"/><rect x="501" y="177" width="100" height="64" rx="6" fill="${on ? vg("#0f3a34", "#165248") : vg("#1a2530", "#24323e")}" stroke="#0c1a1c" stroke-width="2"/>${
    ok ? `<text x="551" y="205" font-size="17" font-weight="bold" text-anchor="middle" fill="#ffe9a0">하나 → 하루</text><path d="${heartPath(551, 224, 9)}" fill="#ff9aa8"/>` : on ? `<text x="551" y="207" font-size="24" font-weight="bold" text-anchor="middle" fill="#8affc0">H → H</text><text x="551" y="230" font-size="14" text-anchor="middle" fill="#ffd27a">누구…?</text>` : `<path d="M508 236L540 180H556L524 236Z" fill="#fff" opacity=".1"/>`}
    <rect x="494" y="254" width="114" height="36" rx="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${faces.map((c, i) => `<rect x="${499 + i * 26.6}" y="258" width="24" height="28" rx="3" fill="${vg("#cfc0a0", "#fffaf0", "#cfc0a0")}" stroke="#5a4422" stroke-width="1.4"/><text x="${511 + i * 26.6}" y="279" font-size="18" font-weight="bold" text-anchor="middle" fill="#33426a">${c}</text>`).join("")}</g>`;

  /* 편지 통 */
  const r = rng(9);
  const heap = (n: number, w: number, top: number) => Array.from({ length: n }, (_, i) => {
    const t = i / n;
    const half = w * (1 - t * 0.82);
    return envelope(717 + (r() - 0.5) * half, 334 - t * top + r() * 6, 40 + r() * 8, (r() - 0.5) * 70, PAPERS[Math.floor(r() * 5)], [RED, NAVY, "#5aa060"][i % 3]);
  }).join("");
  const bin = `<g data-hotspot="letters"><path d="M618 296L652 322V346L618 330Z" fill="${metalV("#c9d8e2")}" stroke="#3a5266" stroke-width="2"/>${ground(717, 402, 78)}${on ? "" : `<path d="M654 334H780L772 346H662Z" fill="#6a4a2c"/>`}${ok ? `${glow(717, 270, 110, "#fff2c0", 0.8)}${heap(44, 118, 116)}` : on ? heap(12, 104, 24) : ""}
    <path d="M652 334H782L772 398Q770 402 764 402H670Q664 402 662 398Z" fill="${vg("#e0b072", "#b07a42")}" stroke="#5a3a1a" stroke-width="2.4"/>${[0, 1, 2].map((i) => `<path d="M${655 + i * 3} ${350 + i * 16}H${779 - i * 3}" stroke="#5a3a1a" stroke-width="2" opacity=".5"/><path d="M${655 + i * 3} ${352 + i * 16}H${779 - i * 3}" stroke="#fff" stroke-width="1.4" opacity=".35"/>`).join("")}${wood(646, 326, 142, 12, "#d9a466", { r: 4, gloss: 0.5 })}
    <rect x="678" y="350" width="78" height="30" rx="4" fill="#fff6e0" stroke="#5a3a1a" stroke-width="1.8"/><text x="717" y="371" font-size="15" font-weight="bold" text-anchor="middle" fill="#3a4a6a">${ok ? "하루에게" : "편지 통"}</text>${ok ? `${envelope(664, 396, 34, -14, PAPERS[1])}${envelope(772, 397, 32, 18, PAPERS[2], NAVY)}` : ""}</g>`;

  return wall("북쪽 · 창구", `
    <g data-hotspot="pelican">${perch}${pelican(158, 287, 0.98, awake)}${awake ? "" : zzz(212, 156)}</g>
    ${counter}${ledger}${bell}
    <g data-hotspot="machine">${machine}</g>${screen}${bin}
  `, { seed: 4, down: 381 });
}

/** 편지 선반의 칸 하나 (장면·창에서 같이 쓴다) */
function cubby(x: number, y: number, w: number, h: number, open: boolean, inside: "" | "letters" | "one") {
  if (!open) return `${bevel(x, y, w, h, "#7fb4d6", Math.max(4, w * 0.08), true, null)}<rect x="${n1(x + w * 0.27)}" y="${n1(y + h * 0.2)}" width="${n1(w * 0.46)}" height="${n1(h * 0.2)}" rx="2" fill="#fff8e6" stroke="#4a6a84" stroke-width="1.2"/><path d="M${n1(x + w * 0.34)} ${n1(y + h * 0.3)}h${n1(w * 0.32)}" stroke="#a8b4c0" stroke-width="1.6"/>${knob(n1(x + w * 0.5), n1(y + h * 0.66), n1(Math.max(3.4, w * 0.065)))}`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#3a2616", "#6a4a2c")}" stroke="#2a1a0c" stroke-width="2"/><path d="M${x} ${y + h}L${n1(x + w * 0.12)} ${n1(y + h * 0.82)}H${n1(x + w * 0.88)}L${x + w} ${y + h}Z" fill="#8a6238"/>${
    inside === "letters" ? `${glow(x + w / 2, y + h / 2, w * 0.6, "#ffeaa8", 0.8)}${[-9, 4, -2].map((r, i) => envelope(x + w * 0.52, y + h * (0.72 - i * 0.16), w * 0.56, r, PAPERS[(i + 1) % 5], [NAVY, RED, "#5aa060"][i])).join("")}<path d="M${n1(x + w * 0.52)} ${n1(y + h * 0.22)}V${n1(y + h * 0.9)}" stroke="${RED}" stroke-width="${n1(w * 0.05)}"/>` : inside === "one" ? envelope(x + w * 0.54, y + h * 0.68, w * 0.5, -8, "#f2e4c8", "#8a7a5a") : ""}
    <path d="M${x} ${y}L${n1(x - w * 0.13)} ${n1(y + h * 0.07)}V${n1(y + h * 1.03)}L${x} ${y + h}Z" fill="${hg("#5a8cb0", "#8ec2e2")}" stroke="#2c4a62" stroke-width="1.6"/>`;
}
const EMPTY_CELLS = [1, 3, 6, 9];
const inCell = (s: GameState, i: number): "" | "letters" | "one" => (i === HANA_CELL ? "letters" : EMPTY_CELLS.includes(i) ? "" : "one");

function westScene(s: GameState) {
  const opened = openCells(s);
  const [cx, cy, cw, ch] = [320, 170, 78, 73];
  const doors = Array.from({ length: 12 }, (_, i) => cubby(cx + (i % 4) * cw + 4, cy + Math.floor(i / 4) * ch + 3, cw - 8, ch - 7, opened.includes(i), inCell(s, i))).join("");
  const shelf = `<g data-hotspot="boxes">${ground(452, 402, 214)}${wood(250, 116, 400, 284, "#d9ab6e", { r: 4, dir: "v" })}<rect x="260" y="130" width="380" height="262" fill="${vg("#a8784a", "#8a5e36")}" stroke="#4a3018" stroke-width="2"/>
    ${wood(242, 104, 416, 17, "#e2b87c", { r: 4, gloss: 0.55 })}${wood(246, 390, 408, 12, "#c8965a", { r: 2 })}
    ${MARKS.map((m, i) => `<circle cx="${cx + i * cw + cw / 2}" cy="149" r="16" fill="#fff8e6" stroke="#5a3e1c" stroke-width="1.8"/>${mark(m, cx + i * cw + cw / 2, 149, 10.5, "#3f5490")}`).join("")}
    ${STAMPS.map((p, i) => stamp(p, 270, cy + i * ch + 12, 40, 48)).join("")}
    <path d="M314 166V390" stroke="#5a3e1c" stroke-width="3" opacity=".6"/><path d="M266 166H636" stroke="#5a3e1c" stroke-width="3" opacity=".6"/>${doors}</g>`;
  const lens = `<g data-hotspot="lens"><rect x="48" y="206" width="96" height="112" fill="transparent"/><path d="M58 318Q58 308 74 307H118Q134 308 134 318Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><path d="M96 308V286" stroke="#5a3e12" stroke-width="10"/><path d="M96 308V286" stroke="${GOLD}" stroke-width="6"/>
    <circle cx="96" cy="250" r="36" fill="${dg("#ffffff", "#cfeaf8", "#9fd0ea")}" opacity=".85"/><path d="M72 238Q80 222 98 220" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="96" cy="250" r="36" fill="none" stroke="#5a3e12" stroke-width="10"/><circle cx="96" cy="250" r="36" fill="none" stroke="${GOLD}" stroke-width="6.4"/><path d="M66 236A33 33 0 0 1 90 217" fill="none" stroke="#fff6d8" stroke-width="2.4" stroke-linecap="round"/></g>`;
  const album = `<g data-hotspot="stampBook"><path d="M158 318L166 262H226L222 318Z" fill="${vg("#5f8fd0", "#36609c")}" stroke="#1e3a68" stroke-width="2.2"/><path d="M158 318L166 262H172L164 318Z" fill="#27497c"/><rect x="178" y="270" width="42" height="13" rx="2" fill="#fff6e0"/><text x="199" y="280.5" font-size="10.5" font-weight="bold" text-anchor="middle" fill="#33426a">우표 책</text>${stamp("forest", 184, 289, 17, 21)}${stamp("mountain", 204, 289, 14, 18)}</g>`;
  const poster = `<g data-hotspot="poster"><rect x="44" y="140" width="176" height="52" fill="${dg("#fffaf0", "#f4e4c4")}"/><text x="132" y="163" font-size="15.5" font-weight="bold" text-anchor="middle" fill="${RED}">편지는 꼭 도착합니다</text><text x="132" y="182" font-size="12.5" text-anchor="middle" fill="#5a6a8a">(조금 늦더라도)</text>${frame(44, 140, 176, 52, 6, "#d9a85a")}</g>`;
  const peg = (x: number) => `<path d="M${x} 158V170Q${x} 178 ${x + 8} 178" fill="none" stroke="#5a3e12" stroke-width="7" stroke-linecap="round"/><path d="M${x} 158V170Q${x} 178 ${x + 8} 178" fill="none" stroke="${GOLD}" stroke-width="4" stroke-linecap="round"/>`;
  const hats = `<g data-hotspot="hats">${wood(672, 146, 116, 18, "#c08a55", { r: 5, gloss: 0.5 })}${peg(698)}${peg(754)}
    <path d="M676 208Q676 176 702 176Q730 176 730 206Q702 196 676 208Z" fill="${vg("#4a72b4", "#2a4680")}" stroke="#1a2c54" stroke-width="2.2"/><path d="M674 206Q702 192 732 204L731 213Q702 202 676 215Z" fill="#1c3264" stroke="#1a2c54" stroke-width="1.8"/><path d="M676 213Q690 226 714 218Q700 208 676 213Z" fill="#16264e"/>${knob(708, 189, 6, "#ffd24e")}<path d="M690 172q-8 -8 -3 -16q7 7 3 16Z" fill="#fff" stroke="#8a9ab0" stroke-width="1.2"/>
    <path d="M760 178Q726 236 736 262M760 178Q786 226 780 262" fill="none" stroke="#5a3416" stroke-width="6"/><path d="M760 178Q726 236 736 262M760 178Q786 226 780 262" fill="none" stroke="#b0703a" stroke-width="3"/><path d="M718 256H792V312Q792 322 782 322H728Q718 322 718 312Z" fill="${vg("#c8854a", "#8f5426")}" stroke="#4a2810" stroke-width="2.4"/><path d="M716 254H794V282Q756 304 716 282Z" fill="${vg("#dc9c5e", "#ae6c36")}" stroke="#4a2810" stroke-width="2.2"/>${knob(755, 291, 5)}${envelope(742, 252, 30, -12, PAPERS[2], NAVY)}<path d="M716 262H794V282Q756 304 716 282Z" fill="${vg("#d4935a", "#ae6c36")}" stroke="#4a2810" stroke-width="2.2"/>${knob(755, 292, 5)}</g>`;
  return wall("서쪽 · 편지 선반", `${poster}${table(36, 330, 200, 402, "#d9ab6e", { depth: 12, thick: 13, leg: 14, apron: 16 })}${lens}${album}${shelf}${hats}`, { seed: 7 });
}

/** 저울 눈금판 (가운데 cx, cy). 0~10 */
export function dial(cx: number, cy: number, r: number, n: number) {
  const at = (v: number, k: number) => {
    const a = ((-225 + v * 27) * Math.PI) / 180;
    return [n1(cx + Math.cos(a) * r * k), n1(cy + Math.sin(a) * r * k)];
  };
  const marks = Array.from({ length: 11 }, (_, i) => {
    const [[x0, y0], [x1, y1], [tx, ty]] = [at(i, 0.94), at(i, 0.82), at(i, 0.64)];
    return `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#3a2a16" stroke-width="${n1(r * 0.04)}"/><text x="${tx}" y="${n1(ty + r * 0.08)}" font-size="${n1(r * 0.23)}" font-weight="bold" text-anchor="middle" fill="#3a2a16">${i}</text>`;
  }).join("");
  const [hx, hy] = at(n, 0.78);
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${vg("#fffdf4", "#f0e2c2")}" stroke="#5a3e12" stroke-width="${n1(r * 0.05)}"/>${marks}${n < 0 ? "" : `<path d="M${cx} ${cy}L${hx} ${hy}" stroke="${RED}" stroke-width="${n1(r * 0.075)}" stroke-linecap="round"/>${knob(cx, cy, n1(r * 0.11))}`}`;
}

function eastScene(s: GameState) {
  const [up, load, tags] = [onScale(s), loaded(s), weighed(s)];
  const window = `${skyView("poWin", 280, 116, 300, 148, `<rect x="280" y="116" width="300" height="148"/>`, 5)}`;
  const frameW = `${frame(280, 116, 300, 148, 12, "#f6ead0")}<path d="M430 116V264M280 190H580" stroke="#8a7a58" stroke-width="9"/><path d="M430 116V264M280 190H580" stroke="#fbf1da" stroke-width="6"/>${wood(256, 274, 348, 12, "#e9cf9e", { r: 4, gloss: 0.5 })}`;
  const scale = `<g data-hotspot="scale">${ground(134, 402, 104)}<path d="M104 246L98 386H170L164 246Z" fill="${metal(BLUE)}" stroke="${ink(BLUE)}" stroke-width="2.4"/><circle cx="134" cy="196" r="64" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2.4"/>${dial(134, 196, 55, up < 0 ? 0 : SACKS[up].weight)}
    <rect x="100" y="262" width="68" height="25" rx="5" fill="#1c3040" stroke="#0c1a24" stroke-width="2"/><text x="134" y="281" font-size="18" font-weight="bold" text-anchor="middle" fill="#9affc0">${up < 0 ? "0" : SACKS[up].weight}</text>
    <path d="M44 384H224L232 402H36Z" fill="${metalV("#8fa6b6")}" stroke="#34485a" stroke-width="2.2"/><rect x="48" y="376" width="172" height="10" rx="4" fill="${metalV("#d6e2ea")}" stroke="#34485a" stroke-width="2"/></g>${up < 0 ? "" : `<g data-hotspot="sack" data-i="${up}">${sack(134, 378, up, tags.includes(up), 0.94)}</g>`}`;
  const bench = `${ground(528, 402, 270)}${wood(276, 370, 506, 14, OAK, { r: 4, gloss: 0.5 })}${[292, 520, 748].map((x) => wood(x, 384, 20, 18, tone(OAK, -0.12), { r: 1 })).join("")}<rect x="312" y="384" width="436" height="7" fill="#000" opacity=".2"/>`;
  const spots = SACKS.map((k, i) => {
    const x = 330 + i * 100;
    const here = up !== i && !load.includes(i);
    return `<g data-hotspot="sack" data-i="${i}"><rect x="${x - 46}" y="282" width="92" height="90" fill="transparent"/><ellipse cx="${x}" cy="371" rx="40" ry="4.4" fill="${k.color}" stroke="${ink(k.color)}" stroke-width="1.4"/>${here ? sack(x, 371, i, tags.includes(i), 0.94) : `<text x="${x}" y="362" font-size="13" font-weight="bold" text-anchor="middle" fill="${tone(k.color, -0.45)}">${load.includes(i) ? "기구에 있음" : "저울에 있음"}</text>`}</g>`;
  }).join("");
  const plane = `<g data-hotspot="plane"><path d="M664 90L682 150M752 90L734 146" stroke="#7a6a4a" stroke-width="1.8"/><path d="M618 158L782 126L716 186L700 168Z" fill="${dg("#ffffff", "#e2ecf6")}" stroke="#6a7a92" stroke-width="2.2" stroke-linejoin="round"/><path d="M700 168L782 126L706 190Z" fill="#b9c9dc" stroke="#6a7a92" stroke-width="2" stroke-linejoin="round"/><path d="M618 158L782 126L682 164Z" fill="#fff" stroke="#6a7a92" stroke-width="1.8" stroke-linejoin="round"/></g>`;
  return wall("동쪽 · 저울", `<g data-hotspot="clouds">${window}${frameW}</g>${scale}${bench}${spots}${plane}`, { seed: 11 });
}

/** 편지 기구. (x, y) 는 바구니 바닥 가운데, 키 약 300 */
export function balloon(s: GameState, x: number, y: number, k: number) {
  const load = loaded(s);
  const gore = (a: number, b: number, c: string) => `<path d="M0 -288Q${a * 1.5} -286 ${a} -196Q${a * 0.8} -132 ${n1(a * 0.22)} -96H${n1(b * 0.22)}Q${b * 0.8} -132 ${b} -196Q${b * 1.5} -286 0 -288Z" fill="${c}"/>`;
  const wide = "M0 -290Q-88 -286 -90 -202Q-88 -142 -22 -94H22Q88 -142 90 -202Q88 -286 0 -290Z";
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <clipPath id="poBal"><path d="${wide}"/></clipPath><path d="${wide}" fill="#fff4e2"/><g clip-path="url(#poBal)">${gore(-120, -52, RED)}${gore(-18, 18, RED)}${gore(52, 120, RED)}</g><path d="${wide}" fill="${hg("#ffffff", "#ffffff", "#40203a")}" opacity=".2"/><path d="${wide}" fill="none" stroke="#7a2a20" stroke-width="2.8"/><path d="M-62 -240Q-50 -272 -22 -280" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>
    <circle cy="-204" r="35" fill="#fffaf0" stroke="${GOLD}" stroke-width="4"/>${envelope(0, -204, 46, 0, "#fff8e8", RED)}
    <rect x="-24" y="-98" width="48" height="8" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><path d="M-20 -92L-38 -52M20 -92L38 -52M-8 -92L-14 -52M8 -92L14 -52" stroke="#7a5a34" stroke-width="2.4"/>
    ${load.map((i, n) => sack(-24 + n * 24, -34, i, false, 0.34)).join("")}
    <path d="M-44 -50H44L36 -4Q35 0 30 0H-30Q-35 0 -36 -4Z" fill="${pattern("poWeave", 16, 12, `<rect width="16" height="12" fill="#c98d4e"/><path d="M0 3H8M8 9H16" stroke="#f0c388" stroke-width="4"/><path d="M8 0V6M0 6V12M16 6V12" stroke="#8a5a2a" stroke-width="1.6"/>`)}" stroke="#5a3a1a" stroke-width="2.6"/><rect x="-48" y="-56" width="96" height="10" rx="5" fill="${metalV("#e0a864")}" stroke="#5a3a1a" stroke-width="2"/>
  </g>`;
}

function southScene(s: GameState) {
  const f = s.flags;
  const arch = "M250 402V262A150 150 0 0 1 550 262V402Z";
  const stones = Array.from({ length: 15 }, (_, i) => {
    const [a0, a1] = [Math.PI + (i * Math.PI) / 15, Math.PI + ((i + 1) * Math.PI) / 15];
    const p = (r: number, a: number) => `${n1(400 + r * Math.cos(a))} ${n1(262 + r * Math.sin(a))}`;
    return `<path d="M${p(150, a0)}L${p(174, a0)}L${p(174, a1)}L${p(150, a1)}Z" fill="${tone("#f3e3c4", i % 2 ? 0.25 : -0.05)}" stroke="#a8905e" stroke-width="1.8"/>`;
  }).join("") + Array.from({ length: 5 }, (_, i) => [226, 550].map((x) => slab(x, 262 + i * 28, 24, 28, tone("#f3e3c4", (i + (x > 400 ? 1 : 0)) % 2 ? 0.25 : -0.05), { line: 1.6, r: 1 })).join("")).join("");
  const hole = `${skyView("poGate", 250, 112, 300, 290, `<path d="${arch}"/>`, 8)}<path d="M262 402L300 376H500L538 402Z" fill="${vg("#d9ab6e", "#b98448")}" stroke="#6a4824" stroke-width="2"/><path d="M322 376L294 402M348 376L330 402M374 376L366 402M400 376V402M426 376L434 402M452 376L470 402M478 376L506 402" stroke="#6a4824" stroke-width="1.6" opacity=".7"/>${stones}`;
  const leaf = (x: number, side: number) => `<g transform="translate(${x} 0) scale(${side} 1)"><path d="M0 402V232Q4 184 36 160V392Z" fill="${hg("#dcebf6", "#ffffff")}" stroke="#7a94ac" stroke-width="2.4"/><path d="M8 382V246Q10 212 28 192V372Z" fill="none" stroke="#a8c0d4" stroke-width="2.4"/>${knob(8, 306, 5)}</g>`;
  const rise = f.flying ? 60 : f.loadOk ? 14 : 0;
  const rope = `<path d="M366 ${388 - rise}Q${f.loadOk ? 344 : 326} ${f.loadOk ? 392 - rise / 2 : 402} 318 394" fill="none" stroke="#5a3a1a" stroke-width="5"/><path d="M366 ${388 - rise}Q${f.loadOk ? 344 : 326} ${f.loadOk ? 392 - rise / 2 : 402} 318 394" fill="none" stroke="#e2c48c" stroke-width="2.6" stroke-dasharray="5 2.4"/><rect x="311" y="378" width="13" height="21" rx="3" fill="${metal("#7a5230")}" stroke="#3a2414" stroke-width="1.8"/><circle cx="317.5" cy="378" r="7.5" fill="${ball("#a8764a")}" stroke="#3a2414" stroke-width="1.6"/>`;
  const sign = `<g data-hotspot="sign">${ground(112, 402, 84)}<path d="M76 268L58 400M148 268L166 400M112 268V396" stroke="#4a3018" stroke-width="9" stroke-linecap="round"/><path d="M76 268L58 400M148 268L166 400M112 268V396" stroke="${OAK}" stroke-width="5.4" stroke-linecap="round"/>${slab(32, 176, 160, 124, "#fff3d6", { r: 4 })}${frame(38, 182, 148, 112, 9, "#c98f52")}<text x="112" y="210" font-size="14" text-anchor="middle" fill="#5a6a8a">🎈 편지 기구 타는 법</text><text x="112" y="240" font-size="22" font-weight="bold" text-anchor="middle" fill="${RED}">딱 세 자루!</text><text x="112" y="266" font-size="19" font-weight="bold" text-anchor="middle" fill="#2f4f86">무게는 딱 10!</text><text x="112" y="286" font-size="13" text-anchor="middle" fill="#5a6a8a">그래야 떠요</text></g>`;
  const at = wheelAt(s);
  const board = `<g data-hotspot="destination">${ground(692, 402, 92)}${wood(630, 300, 14, 100, tone(OAK, -0.1), { dir: "v" })}${wood(740, 300, 14, 100, tone(OAK, -0.1), { dir: "v" })}<path d="M600 160L692 134L784 160V176H600Z" fill="${vg("#e8705e", "#b83c2e")}" stroke="#6a1c14" stroke-width="2.4" stroke-linejoin="round"/>${wood(602, 174, 180, 138, "#d9ab6e", { r: 5, gloss: 0.5 })}
    <rect x="636" y="182" width="112" height="24" rx="12" fill="${f.destOk ? "#e4f6dc" : "#fff6e0"}" stroke="#5a3a1a" stroke-width="1.8"/><text x="692" y="199.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#3a4a6a">${f.destOk ? `${PLACE} 행` : "어디로 갈까?"}</text>
    ${at.map((v, i) => `<rect x="${609 + i * 57}" y="214" width="52" height="86" rx="5" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>${view(WHEELS[i][v], 612 + i * 57, 218, 46, 52)}<rect x="${612 + i * 57}" y="218" width="46" height="52" fill="none" stroke="#5a3e12" stroke-width="1.6"/><rect x="${612 + i * 57}" y="273" width="46" height="22" rx="3" fill="#fffaf0" stroke="#5a3e12" stroke-width="1.2"/><text x="${635 + i * 57}" y="289.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#33426a">${WORD[WHEELS[i][v]]}</text>`).join("")}</g>`;
  return wall("남쪽 · 편지 기구", `${leaf(226, -1)}${leaf(574, 1)}<g data-hotspot="balloon"><path d="M318 402V300H482V402Z" fill="transparent"/><ellipse cx="400" cy="394" rx="${f.loadOk ? 34 : 48}" ry="6" fill="#000" opacity="${f.loadOk ? 0.14 : 0.24}"/>${balloon(s, 400, 394 - rise, 0.96)}${f.flying ? "" : rope}</g>${sign}${board}`, { seed: 15, hole });
}

/* ───────────────────────── 글 ───────────────────────── */

/** 다른 칸에 든 것들. 하나의 묶음이 든 칸의 글은 쓰지 않는다 */
const CELL_TEXT = [
  "「산 너머 할머니께. 감자 잘 받았어요. 그런데 감자마다 왜 얼굴을 그리셨어요? 귀여워서 못 먹겠어요.」",
  "텅 비었다. 먼지 뭉치가 데구루루 굴러 나온다.",
  "「메아리에게. 오늘은 네가 먼저 말해 봐. — 산에 온 사람」",
  "비었다. 사탕 껍질만 한 개 있다. 누가 몰래 먹었을까?",
  "「다람쥐에게. 도토리를 어디 묻었는지 잊었다고? 나도. — 옆집 다람쥐」",
  "「부엉이 님께. 밤에 조금만 조용히 노래해 주세요. — 아랫집 토끼」",
  "비었다. 솔방울 하나가 자고 있다. 문을 살살 닫아 주자.",
  "「나무에게. 그늘이 시원했어. 고마워. — 지나가던 사람」",
  "「고래 씨께. 재채기할 때는 미리 말해 주세요. — 배 위에 널어 둔 빨래」",
  "비었다. 조개껍데기를 귀에 대니 쏴아— 하고 바다 소리가 난다.",
  "「문어에게. 악수는 한 번만 하자. 여덟 번은 너무 길어. — 게」",
  "「갈매기에게. 내 과자 돌려줘!」 답장도 들어 있다. 「싫어.」",
];

/** 하나의 편지 몇 통. [언제 어디서, 글] */
const LETTERS: [string, string][] = [
  ["첫 번째 편지 · 밤기차에서", "하루 오빠에게.\n\n기차에서 바로 쓰는 편지야. 우리 집이 콩알만 해졌어.\n창문으로 손을 흔들었는데, 봤어? 못 봤으면 지금 다시 흔들게.\n\n흔들흔들."],
  ["서른일곱 번째 편지 · 눈 덮인 산에서", "하루 오빠에게.\n\n눈사람을 만들었어. 오빠처럼 입을 꾹 다문 눈사람.\n그런데 자꾸 보니까 심심해 보여서, 웃는 입으로 바꿔 줬어.\n\n오빠도 지금 웃고 있으면 좋겠다."],
  ["백 번째 편지 · 뜨거운 사막에서", "하루 오빠에게.\n\n축하해 줘, 백 번째 편지야! 그런데 할 말을 다 써 버렸어.\n그러니까 그냥 부를게. 오빠, 오빠, 오빠, 오빠, 오빠.\n\n추신. 낙타가 내 모자를 먹었어."],
  ["백오십 번째 편지 · 비 오는 항구에서", "하루 오빠에게.\n\n아직 화났어? 나무집에 숨겨 둔 오빠 표는 찾았어?\n그날 기차가 떠날 때까지 나는 역 문만 보고 있었어.\n혼자 간다고 말해서 미안해. 이 말을 못 하고 와서, 편지마다 쓰고 있어.\n\n미안해, 오빠."],
  ["이백 번째 편지 · 생일날 빵집에서", "하루 오빠에게.\n\n오늘은 우리 생일이야. 케이크를 두 조각 샀어. 하나는 오빠 거.\n기다려도 안 와서 오빠 것까지 내가 먹었어. 배가 아파.\n\n다음에는 꼭 같이 먹자."],
  ["삼백 번째 편지 · 긴 다리 위에서", "하루 오빠에게.\n\n요즘 일어날 때마다 무릎에서 뚝 소리가 나.\n오빠도 나지? 우리는 쌍둥이니까.\n\n무릎이 뚝 하면 내 생각을 해 줘. 나도 뚝 하면 오빠 생각을 할게."],
  ["사백 번째 편지 · 세상 끝의 등대에서", "하루 오빠에게.\n\n세상 끝까지 왔어. 정말 멋져!\n그런데 제일 보고 싶은 건 우리 집 부엌이더라.\n\n여기서는 맑은 날 오빠네 언덕이 보여. 그래서 여기 살기로 했어.\n밤마다 등대 불을 깜빡일게. 그건 \"잘 자, 오빠\"라는 뜻이야."],
  ["오백 번째 편지 · 등대에서", "하루 오빠에게.\n\n오백 번째야. 이제 답장은 안 해도 돼.\n\n그냥… 밥은 잘 먹고 있지?"],
];

/* ───────────────────────── 창 ───────────────────────── */

const STYLE = `<style>
  .po-letter { white-space: pre-line; font-size: 1.05em; line-height: 1.75; min-height: 11.5em; }
  .po-letter + .small-note { margin-top: 12px; }
  .po-letter b { display: block; margin-bottom: 8px; color: #a8483a; font-size: .92em; }
  .po-letter i { display: block; text-align: right; font-style: normal; font-weight: 700; margin-top: 8px; }
  .po-nav { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-top: 14px; }
  .po-nav button { flex: 0 1 124px; padding: 8px 6px; } .po-nav button:disabled { opacity: .35; }
  .po-say { background: #f7fbff; color: #26364f; border-radius: 14px; padding: 14px 16px; text-align: left; line-height: 1.65; margin-top: 10px; }
  .po-note { min-height: 3.1em; margin: 12px 0 0; line-height: 1.55; }
  .po-grid { display: grid; grid-template-columns: 50px repeat(4, minmax(0, 1fr)); gap: 6px; align-items: center; background: #8a5e36; border-radius: 10px; padding: 8px; }
  .po-grid button { padding: 0; min-height: 0; border: 0; background: none; border-radius: 4px; display: block; }
  .po-grid svg, .po-w svg, .po-sacks svg { display: block; width: 100%; }
  .po-head { color: #fff3d8; font-size: .92em; line-height: 1.25; }
  .po-w { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .po-w > div { background: #c99a4c; border-radius: 10px; padding: 6px; } .po-w button { width: 100%; padding: 0; }
  .po-w strong { display: block; background: #fffaf0; color: #33426a; border-radius: 6px; margin: 5px 0; padding: 3px 0; font-size: 1.15em; }
  .po-sacks { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
  .po-sacks button { padding: 5px 1px; font-size: .84em; line-height: 1.3; } .po-sacks button.on { border-color: #8fe39b; background: #2c4a34; }
  .po-board g[data-p] { cursor: pointer; outline: none; } .po-board g.kept { cursor: default; } .po-board g.kept .po-plate { stroke: #3f9e5a; stroke-width: 5; fill: #c9ecc4; } .po-board g[data-p]:focus-visible .po-plate { stroke: #e0b354; stroke-width: 5; }
  .po-turn { transform-box: view-box; transition: transform .16s ease-out; }
  .po-ledger { width: 100%; border-collapse: collapse; font-size: .96em; } .po-ledger td { padding: 5px 4px; border-bottom: 1px dashed #c9b48a; vertical-align: top; } .po-ledger td:first-child { white-space: nowrap; color: #a8483a; width: 1%; padding-right: 10px; }
  .po-ledger tr.last td { background: #fff0b8; font-weight: 700; }
</style>`;

/** 앞뒤로 넘겨 보는 창 */
function pager(ctx: Ctx, title: string, pages: string[], done: string) {
  ctx.openModal("", (root) => {
    let i = 0;
    const draw = () => {
      root.innerHTML = `${STYLE}<h3>${title}</h3>${pages[i]}<div class="po-nav"><button type="button" data-p="-1" ${i ? "" : "disabled"}>◀ 앞</button><span>${i + 1} / ${pages.length}</span><button type="button" data-p="1" class="primary">${i === pages.length - 1 ? done : "다음 ▶"}</button></div>`;
      root.querySelectorAll<HTMLButtonElement>(".po-nav button").forEach((b) =>
        b.addEventListener("click", () => {
          i += Number(b.dataset.p);
          if (i >= pages.length) return ctx.closeModal();
          ctx.play("paper");
          draw();
        })
      );
    };
    draw();
  });
}
const pelicanSays = (text: string, awake = true) => `${svg(`<rect width="320" height="200" rx="14" fill="${vg("#a9d8ef", "#eaf6fb")}"/>${cloud(50, 60, 0.6)}${cloud(276, 92, 0.7)}<rect y="184" width="320" height="16" fill="${OAK}"/>${pelican(146, 184, 0.86, awake)}${awake ? "" : zzz(206, 74)}`, "0 0 320 200", awake ? "눈을 뜬 펠리컨 우체국장" : "자는 펠리컨 우체국장")}<p class="po-say">${text}</p>`;

function showPostcard(ctx: Ctx) {
  ctx.play("paper");
  ctx.openModal(`<h3>돋보기로 본 엽서</h3>${svg(`<rect width="380" height="256" rx="12" fill="${vg("#7a5230", "#9a6c40")}"/>${postcard(20, 16)}`, "0 0 380 256", `하나의 엽서. 우표 그림은 ${WORD[CARD.stamp]}, 동그란 도장 모양은 ${WORD[CARD.mark]}`)}
    <p>우표에는 <b>그림</b>이, 동그란 도장에는 <b>모양</b>이 하나 있다.<br>이 두 가지를 잘 기억해 두자.</p>`);
  ctx.say("엽서를 돋보기 밑에 놓았다. 우표 그림과 도장 모양이 또렷하다!");
}

function showBundle(ctx: Ctx) {
  // 잔 곳도 우표 그림을 따라간다
  const [where, who] = CARD.stamp === "sea" ? ["바닷가", "파도"] : CARD.stamp === "forest" ? ["숲속", "부엉이"] : ["산 위", "메아리"];
  ctx.play("paper");
  ctx.openModal(`${STYLE}<h3>하나의 편지 묶음</h3><div style="max-width:380px;margin:0 auto">${svg(`<g transform="translate(10 8)">${hhEnvelope()}</g>`, "0 0 320 170", "봉투에는 보내는 사람 H, 받는 사람 H 라고 적혀 있다")}</div>
    <div class="letter" style="margin-top:12px">펠리컨 우체국장님!<br>오빠한테 잘 전해 달라고 <b>물고기 쿠키</b>를 넣었어요.<br>이걸 제일 좋아하신다면서요? 꼭 부탁해요!<div style="text-align:right;font-weight:700">— 하나</div></div>
    <div class="letter" style="margin-top:12px"><b>하루 오빠에게.</b><br>오늘은 ${where}에서 잤어. 밤새 누가 "오빠, 오빠" 하고 부르는 거야. ${who}인 줄 알았는데, 내 잠꼬대였대.<br>답장 꼭 해 줘!<div style="text-align:right;font-weight:700">— 하나</div></div>
    <p class="small-note">봉투에는 이름 대신 H 라고만 적혀 있다.</p>`);
}

function openShelf(ctx: Ctx) {
  const cell = (i: number, open: boolean) => svg(cubby(9, 3, 62, 60, open, inCell(ctx.state, i)), "0 0 76 68");
  const heads = MARKS.map((m) => `<div class="po-head">${svg(`<circle cx="24" cy="24" r="22" fill="#fff8e6" stroke="#5a3e1c" stroke-width="2"/>${mark(m, 24, 24, 14, "#3f5490")}`, "0 0 48 48")}${WORD[m]}</div>`).join("");
  const rows = STAMPS.map((p, r) => `<div class="po-head">${svg(stamp(p, 4, 4, 42, 48), "0 0 50 58")}${WORD[p]}</div>${MARKS.map((m, c) => {
    const i = r * 4 + c;
    return `<button type="button" data-c="${i}" aria-label="${WORD[p]} 우표, ${WORD[m]} 도장 칸">${cell(i, openCells(ctx.state).includes(i))}</button>`;
  }).join("")}`).join("");
  ctx.openModal(`${STYLE}<h3>편지 선반</h3><p>「<b>우표 그림</b>은 옆으로,<br><b>도장 모양</b>은 아래로 찾으세요」</p><div class="po-grid"><span></span>${heads}${rows}</div><p class="po-note" aria-live="polite">엽서와 똑같은 우표와 도장이 만나는 칸을 열어 보자.</p>`, (root) => {
    const note = root.querySelector<HTMLElement>(".po-note")!;
    root.querySelectorAll<HTMLButtonElement>("[data-c]").forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.c);
        const list = openCells(ctx.state);
        if (!list.includes(i)) ctx.state.inputs.cells = [...list, i].map(String);
        b.innerHTML = cell(i, true);
        if (i !== HANA_CELL) {
          ctx.play("paper");
          note.textContent = CELL_TEXT[i];
          return ctx.update();
        }
        if (!ctx.flag("bundle")) {
          ctx.set("bundle");
          ctx.consume("postcard");
          ctx.give("cookie");
          ctx.say("🐟 하나의 편지 묶음을 찾았다! 물고기 쿠키를 얻었다. 엽서는 묶음에 함께 끼워 두었다.");
        } else ctx.say("하나의 편지 묶음이다. 봉투에는 보내는 사람도 H, 받는 사람도 H 라고 적혀 있다.");
        ctx.update();
        showBundle(ctx);
      })
    );
  });
}

/** 쉬움에서 미리 이어 둔 관 (길의 앞쪽 반) */
function giftPipes(ctx: Ctx): number[] {
  if (ctx.flag("pipesOk")) return [];
  const k = gift(ctx, PIPE_PATH.length);
  if (!k) return [];
  const turns = pipeTurns(ctx.state);
  for (const [i, t] of PIPE_PATH.slice(0, k)) turns[i] = t;
  if (flow(turns).done) turns[PIPE_PATH[PIPE_PATH.length - 1][0]] += 1; // 마지막 한 조각은 아이 몫으로 남긴다
  ctx.state.inputs.pipes = turns.map((v) => String(v % 4));
  ctx.update();
  return PIPE_PATH.slice(0, k).map(([i]) => i);
}

function openPipes(ctx: Ctx) {
  const kept = giftPipes(ctx);
  const [ox, oy, c] = [30, 40, 85];
  const tileG = PIPES.map((t, i) => `<g data-p="${i}" role="button" tabindex="0" aria-label="${Math.floor(i / 4) + 1}째 줄 ${(i % 4) + 1}째 칸 관 돌리기" transform="translate(${ox + (i % 4) * c} ${oy + Math.floor(i / 4) * c})"><rect class="po-plate" x="2" y="2" width="81" height="81" rx="8" fill="${vg("#fdf3dc", "#e6d2a8")}" stroke="#a8864e" stroke-width="2"/><g class="po-turn" style="transform-origin:42.5px 42.5px"><g data-off>${pipeTile(t, false)}</g><g data-on>${pipeTile(t, true)}</g></g></g>`).join("");
  const stub = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M0 0H30" stroke="#a8641c" stroke-width="30"/><path d="M0 0H30" stroke="#ffcf4e" stroke-width="25"/><path d="M0 0H30" stroke="#fff0b0" stroke-width="13"/></g>`;
  ctx.openModal(`${STYLE}<h3>유리관 잇기</h3>${giftNote(kept.length, "초록 칸은 이미 이었어요. 그다음부터 이어 보세요!")}<p>조각을 누르면 빙글 돌아간다. <b>길 잃은 편지</b>에서 <b>창구</b>까지 이어 보자.</p><div class="po-board">${svg(`<rect x="22" y="32" width="356" height="271" rx="12" fill="#23425e" stroke="#16304a" stroke-width="3"/>${stub(0, oy + c / 2)}${stub(370, oy + c * 2.5)}${tileG}<text x="4" y="21" font-size="18" font-weight="bold" fill="#ffd98a">📨 길 잃은 편지 ↓</text><text x="396" y="328" font-size="18" font-weight="bold" text-anchor="end" fill="#ffd98a">창구 ↑</text><g class="po-mail" style="opacity:0">${envelope(0, 0, 34)}</g>`, "0 0 400 340")}</div><p class="po-note" aria-live="polite"></p>`, (root) => {
    const cells = [...root.querySelectorAll<SVGGElement>("[data-p]")];
    const note = root.querySelector<HTMLElement>(".po-note")!;
    kept.forEach((i) => cells[i].classList.add("kept"));
    // 돌릴 때마다 앞으로만 돌게, 화면의 각도는 따로 센다
    const shown = pipeTurns(ctx.state);
    const paint = () => {
      const turns = pipeTurns(ctx.state);
      const { lit, done } = flow(turns);
      cells.forEach((g, i) => {
        while (shown[i] % 4 !== turns[i]) shown[i]++;
        g.querySelector<SVGGElement>(".po-turn")!.style.transform = `rotate(${shown[i] * 90}deg)`;
        g.querySelector<SVGGElement>("[data-on]")!.style.display = lit.includes(i) ? "" : "none";
        g.querySelector<SVGGElement>("[data-off]")!.style.display = lit.includes(i) ? "none" : "";
      });
      note.textContent = done ? "이어졌다! 편지가 슝슝 달려간다!" : lit.length ? `노란 불이 ${lit.length}칸까지 이어졌다.` : "왼쪽 위 칸부터 노란 불을 이어 보자.";
      return done;
    };
    const turn = (i: number) => {
      if (ctx.flag("pipesOk")) return;
      if (kept.includes(i)) {
        note.textContent = "초록 칸은 이미 맞았다. 다른 조각을 돌려 보자.";
        return ctx.play("locked");
      }
      ctx.state.inputs.pipes = pipeTurns(ctx.state).map((v, k) => String(k === i ? (v + 1) % 4 : v));
      ctx.play("press");
      if (paint()) {
        ctx.set("pipesOk");
        ctx.play("unlock");
        ctx.effect("flash");
        ctx.say("유리관이 이어졌다! 길 잃은 편지가 와르르 쏟아지고, 기계 화면에 불이 켜졌다.");
        ride();
      }
      ctx.update();
    };
    /** 편지 한 통이 이어진 길을 달린 다음 창이 닫힌다 */
    const ride = () => {
      const mail = root.querySelector<SVGGElement>(".po-mail")!;
      const stops = [[0, oy + c / 2], ...PIPE_PATH.map(([k]) => [ox + ((k % 4) + 0.5) * c, oy + (Math.floor(k / 4) + 0.5) * c]), [398, oy + c * 2.5]];
      let k = 0;
      const step = () => {
        if (!mail.isConnected) return;
        if (k >= stops.length) return ctx.closeModal();
        mail.style.opacity = "1";
        mail.setAttribute("transform", `translate(${stops[k][0]} ${stops[k][1]})`);
        k++;
        setTimeout(step, 170);
      };
      setTimeout(step, 250);
    };
    cells.forEach((g, i) => {
      g.addEventListener("click", () => turn(i));
      g.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        turn(i);
      });
    });
    paint();
  });
}

function openLedger(ctx: Ctx) {
  const lines: [string, string][] = [["1", "밤기차 — 하루에게"], ["37", "눈 덮인 산 — 하루에게"], ["100", "뜨거운 사막 — 하루에게"], ["…", "하루에게, 하루에게, 하루에게…"], ["512", `${PLACE} 등대 — 하루에게 <b>(마지막 편지)</b>`]];
  const first = !ctx.flag("letterTaken");
  ctx.play("paper");
  ctx.openModal(`${STYLE}<h3>길 잃은 편지 장부</h3><div class="letter"><table class="po-ledger">${lines.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}<tr class="last"><td>끝 줄</td><td>${PLACE} 등대에서 보냄 — 초대장 한 통.<br>받는 사람: 수수께끼를 좋아하는 손님</td></tr></table></div>
    <p>${first ? "장부 사이에서 <b>하나의 마지막 편지</b>가 나왔다. 아직 아무도 뜯지 않았다." : "편지를 보낸 곳은 모두 다른데, 받는 사람은 모두 같다."}</p>`);
  if (!first) return ctx.say(`장부의 끝 줄에 「${PLACE} 등대」라고 적혀 있다.`);
  ctx.set("letterTaken");
  ctx.give("lastLetter");
  ctx.say(`💌 하나의 마지막 편지를 얻었다! 보낸 곳은 「${PLACE} 등대」. 그런데 이 초대장… 어디서 본 것 같다.`);
}

const ready = (s: GameState) => !!(s.flags.loadOk && s.flags.destOk && s.flags.letterTaken);
/** 기구가 뜨기 전에 아직 남은 일 */
function missing(s: GameState) {
  if (!s.flags.letterTaken) return "그런데 배달할 편지를 아직 못 찾았다. 창구 위 장부에 단서가 있을 것 같다.";
  if (!s.flags.destOk) return "이제 어디로 갈지 정하자. 옆의 목적지 판을 돌리면 된다.";
  return "";
}

function openBalloon(ctx: Ctx) {
  ctx.openModal("", (root) => {
    let note = "";
    const draw = () => {
      const s = ctx.state;
      const [on, tags] = [loaded(s), weighed(s)];
      const done = ctx.flag("loadOk");
      root.innerHTML = `${STYLE}<h3>편지 기구</h3>${svg(`<rect width="400" height="230" rx="12" fill="${vg("#6fb8ec", "#cfeafa")}"/>${cloud(70, 90, 0.8)}${cloud(330, 70, 0.7)}${cloud(60, 236, 1.3)}${cloud(200, 246, 1.5)}${cloud(340, 238, 1.3)}${balloon(s, 200, done ? 206 : 220, 0.7)}`, "0 0 400 230", "편지 기구")}
        <p>「딱 <b>세 자루</b>, 무게는 딱 <b>10</b>이어야 떠요」<br>실은 자루 <b>${on.length}</b> / ${NEED.count}</p>
        <div class="po-sacks">${SACKS.map((k, i) => `<button type="button" data-k="${i}" class="${on.includes(i) ? "on" : ""}" aria-pressed="${on.includes(i)}" aria-label="${k.name}">${svg(sack(50, 98, i, false), "0 0 100 102")}${k.short}<br><b>${tags.includes(i) ? `무게 ${k.weight}` : "무게 ?"}</b></button>`).join("")}</div>
        <p class="po-note" aria-live="polite">${note || (done ? "바구니가 두둥실 떠올랐다. 자루는 이대로 두자." : tags.length < SACKS.length ? "자루를 누르면 싣고, 다시 누르면 내린다. 무게는 동쪽 저울로 잴 수 있다." : "자루를 누르면 싣고, 다시 누르면 내린다.")}</p>`;
      root.querySelectorAll<HTMLButtonElement>("[data-k]").forEach((b) => b.addEventListener("click", () => toggle(Number(b.dataset.k))));
    };
    const toggle = (i: number) => {
      const s = ctx.state;
      const on = loaded(s);
      if (ctx.flag("loadOk")) {
        note = "";
        return draw();
      }
      if (on.includes(i)) {
        s.inputs.load = on.filter((k) => k !== i).map(String);
        note = `${SACKS[i].name}를 내렸다.`;
        ctx.play("press");
      } else if (on.length >= NEED.count) {
        note = "바구니가 꽉 찼다. 먼저 한 자루를 내리자.";
        ctx.play("locked");
      } else {
        const now = [...on, i];
        s.inputs.load = now.map(String);
        if (onScale(s) === i) s.inputs.onScale = [];
        note = `${SACKS[i].name}를 실었다.`;
        ctx.play("press");
        if (now.length === NEED.count) {
          if (weigh(now) === NEED.weight) {
            ctx.set("loadOk");
            ctx.play("unlock");
            ctx.effect("flash", "modal");
            note = "딱 10! 바구니가 두둥실 떠올랐다!";
            ctx.say(`🎈 기구가 두둥실 떠올랐다! ${missing(s) || "이제 기구를 누르면 밧줄을 풀 수 있다."}`);
          } else {
            note = "바구니가 꿈쩍도 안 한다. 10보다 무겁다! 다른 자루로 바꿔 보자.";
            ctx.play("wrong");
            ctx.effect("shake", "modal");
          }
        }
      }
      ctx.update();
      draw();
    };
    draw();
  });
}

function openDestination(ctx: Ctx) {
  ctx.openModal("", (root) => {
    let note = "그림 바퀴 세 개를 돌려 갈 곳의 이름을 만들자.";
    const draw = () => {
      const at = wheelAt(ctx.state);
      root.innerHTML = `${STYLE}<h3>목적지 판</h3><p>「가고 싶은 곳을 그림으로 알려 주세요」</p><div class="po-w">${at.map((v, i) => `<div><button type="button" data-w="${i}" data-d="-1" aria-label="${i + 1}번째 바퀴 위로">▲</button>${svg(view(WHEELS[i][v], 0, 0, 100, 100), "0 0 100 100", WORD[WHEELS[i][v]])}<strong>${WORD[WHEELS[i][v]]}</strong><button type="button" data-w="${i}" data-d="1" aria-label="${i + 1}번째 바퀴 아래로">▼</button></div>`).join("")}</div>
        <p class="po-note" aria-live="polite">${note}</p><button type="button" class="primary" data-go>여기로 정하기</button>`;
      root.querySelectorAll<HTMLButtonElement>("[data-w]").forEach((b) =>
        b.addEventListener("click", () => {
          const [i, d] = [Number(b.dataset.w), Number(b.dataset.d)];
          ctx.state.inputs.dest = wheelAt(ctx.state).map((v, k) => String(k === i ? (v + d + WHEELS[k].length) % WHEELS[k].length : v));
          ctx.play("gear");
          note = `지금은 「${wheelAt(ctx.state).map((v, k) => WORD[WHEELS[k][v]]).join(" · ")}」.`;
          ctx.update();
          draw();
          root.querySelector<HTMLButtonElement>(`[data-w="${i}"][data-d="${d}"]`)?.focus({ preventScroll: true });
        })
      );
      root.querySelector("[data-go]")!.addEventListener("click", () => {
        const name = wheelAt(ctx.state).map((v, k) => WORD[WHEELS[k][v]]);
        if (name.join("") !== PLACE) {
          ctx.play("wrong");
          ctx.effect("shake", "modal");
          note = `「${name.join("")}」… 그런 곳은 지도에 없다. ${ctx.flag("letterTaken") ? "장부의 끝 줄을 다시 볼까?" : "하나가 마지막 편지를 보낸 곳을 알아야 한다."}`;
          return draw();
        }
        ctx.set("destOk");
        ctx.play("bell");
        ctx.effect("flash");
        ctx.closeModal();
        ctx.say(`댕! 목적지 판에 「${PLACE} 행」이라는 불이 켜졌다. ${!ctx.flag("letterTaken") || ctx.flag("loadOk") ? missing(ctx.state) || "이제 기구를 누르면 밧줄을 풀 수 있다." : "이제 기구에 자루를 실을 차례다."}`);
        ctx.update();
      });
    };
    draw();
  });
}

const PELICAN_TALK = [
  "하나 양의 편지요? 그럼요, 알지요. 오백 통이 넘게 여기 있답니다.<br>제가 게을러서 안 보낸 게 아니에요!",
  "분류 기계가 알아보질 못해요. 보내는 사람 <b>H</b>, 받는 사람 <b>H</b>…<br>둘 다 H 잖아요!",
  "이 <b>파란 손잡이</b>를 기계에 끼워 보세요. 네? 왜 제가 갖고 있었냐고요?<br>…베개로 쓰기 딱 좋았거든요.",
];

/* ───────────────────────── 방 정의 ───────────────────────── */

const NTH = ["첫째", "둘째", "셋째", "넷째"];
/** 지금 모양에서 몇 번씩 눌러야 관이 이어지는지 */
const pipePlan = (s: GameState) => {
  const turns = pipeTurns(s);
  return PIPE_PATH.map(([k, want]) => [k, (((want - turns[k]) % (PIPES[k] === "I" ? 2 : 4)) + 4) % (PIPES[k] === "I" ? 2 : 4)])
    .filter(([, n]) => n)
    .sort((a, b) => a[0] - b[0])
    .map(([k, n]) => `${NTH[Math.floor(k / 4)]} 줄 ${NTH[k % 4]} 칸 ${n}번`)
    .join(", ");
};

export const postoffice: Room = {
  id: "postoffice",
  title: "구름 우체국",
  intro: "폭신한 구름 위의 우체국이다. ◀ ▶ 로 둘러보며 하나의 편지가 왜 길을 잃었는지 알아보자.",
  story: toPostoffice,
  startScene: "north",
  startItems: ["postcard"],
  versions: VERSIONS.length,
  vary(n) {
    const v = VERSIONS[n];
    ({ card: CARD, path: PIPE_PATH, wheels: WHEELS } = v);
    HANA_CELL = hanaCell();
    PIPES = [...v.pipes] as ("I" | "L")[];
    PIPE_START = [...v.start];
    SACKS.forEach((k, i) => (k.weight = v.weights[i]));
  },
  view3d: () => import("./postoffice3d").then((m) => m.createPostoffice3D()),
  winMessage: "밧줄이 스르르 풀리고, 편지 기구가 하얀 구름 위로 두둥실 떠올랐다. 하나의 마지막 편지를 품에 안고, 바다별섬으로!",

  items: {
    postcard: { name: "하나의 엽서", icon: "🖼️", description: "「오빠에게. 벌써 보고 싶어! 답장 꼭 해 줘. — 하나」 우표와 도장이 작아서 잘 안 보인다. 돋보기가 있으면 좋겠다." },
    cookie: { name: "물고기 쿠키", icon: "🐟", description: "물고기 모양 쿠키. 오십 년이 지났는데도 고소한 냄새가 솔솔 난다." },
    valve: { name: "파란 손잡이", icon: "🔵", description: "기계에 끼우는 동그란 손잡이. 베개로 쓰였는지 하얀 깃털이 붙어 있다." },
    lastLetter: { name: "하나의 마지막 편지", icon: "💌", description: "등대 우표가 붙은 봉투. 아직 아무도 뜯지 않았다. 등대에 가서 열어 보자." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 북쪽 ── */
    pelican(ctx) {
      const f = ctx.state.flags;
      if (!f.awake) {
        if (ctx.selected() === "cookie") {
          ctx.consume("cookie");
          ctx.set("awake");
          ctx.give("valve");
          ctx.effect("flash");
          ctx.say("🔵 펠리컨 우체국장이 잠에서 깼다! 파란 손잡이를 얻었다.");
          return pager(ctx, "펠리컨 우체국장", [
            pelicanSays("킁킁… 이 냄새는… <b>물고기 쿠키!</b><br>꿀꺽. 아, 잘 잤다! 어서 오세요, 구름 우체국입니다."),
            ...PELICAN_TALK.map((t) => pelicanSays(t)),
          ], "고마워요!");
        }
        if (ctx.has("cookie")) return ctx.say("펠리컨의 부리가 실룩실룩 움직인다. 가방에서 물고기 쿠키를 고른 다음 펠리컨을 눌러 보자.");
        return ctx.say("모자를 쓴 펠리컨 우체국장이 쿨쿨 잔다. 「음냐… 물고기…」 맛있는 냄새가 나면 깰지도 모른다.");
      }
      if (ready(ctx.state)) return ctx.say("「편지를 배달해 줄 손님이라니! 오십 년 동안 기다렸답니다. 밧줄만 풀면 출발이에요!」");
      if (f.letterTaken) return ctx.say("「마지막 편지를 배달해 주신다고요? 남쪽 문에 편지 기구가 있어요. 자루도 좀 실어 주세요!」");
      if (f.namesOk) return ctx.say("「하나가 하루에게! 이렇게 쉬운 걸… 장부도 이제 다 채워졌어요. 한번 펼쳐 보세요.」");
      if (f.pipesOk) return ctx.say("「편지가 내려왔네요! 이제 기계 화면에 진짜 이름을 알려 주세요. 편지 안에 적혀 있을 거예요.」");
      if (f.valveOn) return ctx.say("「유리관 조각을 돌려서 길을 이어 주세요. 저는 돌리다가 어지러워서 잠들었거든요.」");
      pager(ctx, "펠리컨 우체국장", PELICAN_TALK.map((t) => pelicanSays(t)), "알겠어요!"); // 급히 닫았어도 다시 들을 수 있게
      ctx.say("「파란 손잡이는 분류 기계의 동그란 구멍에 끼우면 돼요!」");
    },
    bell(ctx) {
      ctx.play("bell");
      if (ctx.flag("awake")) return ctx.say("댕— 「네, 네! 안 잤어요! 정말이에요!」");
      ctx.say(ctx.has("cookie") ? "댕— 「음냐… 물고기…」 종소리로는 안 깬다. 그런데 가방에서 고소한 냄새가 난다." : "댕— 「음냐… 물고기…」 펠리컨은 잠꼬대만 하고 다시 잔다.");
    },
    ledger(ctx) {
      if (ctx.flag("namesOk")) return openLedger(ctx);
      ctx.play("paper");
      ctx.say("「길 잃은 편지 장부」. 줄마다 「보낸 사람 H, 받는 사람 H, 어디로 갈지 모름」이라고만 적혀 있다.");
    },
    machine(ctx) {
      if (ctx.flag("namesOk")) return ctx.say("분류 기계가 콧노래를 부르듯 윙윙 돈다.");
      if (ctx.flag("pipesOk")) return ctx.say("편지가 모두 내려왔다. 이제 화면에 이름을 알려 주면 된다.");
      if (ctx.flag("valveOn")) return openPipes(ctx);
      if (ctx.selected() === "valve") {
        ctx.consume("valve");
        ctx.set("valveOn");
        ctx.play("gear");
        ctx.say("파란 손잡이가 딱 맞는다! 유리관 조각들이 돌아갈 준비를 한다.");
        return openPipes(ctx);
      }
      ctx.play("locked");
      if (ctx.has("valve")) return ctx.say("동그란 구멍이 있다. 가방에서 파란 손잡이를 고른 다음 기계를 눌러 보자.");
      ctx.say("편지 분류 기계. 손잡이가 빠진 동그란 구멍에 파란 칠이 묻어 있다. 우체국장은 어디 있는지 알 텐데, 자고 있다.");
    },
    screen(ctx) {
      if (ctx.flag("namesOk")) return ctx.say("화면에 「하나 → 하루」라고 떠 있다. 이제는 기계도 잊지 않을 것이다.");
      if (!ctx.flag("pipesOk")) {
        ctx.play("locked");
        return ctx.say("화면이 꺼져 있다. 편지가 내려와야 켜질 것 같다.");
      }
      openLock(ctx, {
        id: "names",
        kind: "dial",
        title: "분류 기계 화면",
        desc: "「<b>H → H</b> 는 읽을 수 없습니다.<br>앞의 두 칸에 <b>보내는 사람</b>, 뒤의 두 칸에 <b>받는 사람</b>의 진짜 이름을 적어 주세요.」",
        answer: NAMES,
        alphabet: ["하", "루", "나", "별", "구", "름", "바", "다"],
        arrowAt: 2,
        tone: "steel",
        onOpen: () => {
          ctx.set("namesOk");
          ctx.effect("flash");
        },
        success: "「하나가 하루에게!」 오백 통이 넘는 편지가 차곡차곡 줄을 섰다. 창구의 장부도 저절로 채워진다.",
        fail: "삐— 「그런 이름은 없습니다.」 편지 묶음에 적힌 이름을 다시 볼까?",
      });
      ctx.say("화면이 이름을 기다린다. 편지를 보낸 사람은 누구고, 받을 사람은 누구일까?");
    },
    letters(ctx) {
      if (!ctx.flag("pipesOk")) return ctx.say("커다란 편지 통이 텅 비어 있다. 편지들이 기계 안에서 길을 잃은 모양이다.");
      if (!ctx.flag("namesOk")) return ctx.say("봉투마다 「H 가 H 에게」라고만 적혀 있다. 이름을 모르니 뒤죽박죽이다.");
      ctx.play("paper");
      pager(ctx, "하루에게 온 편지들", LETTERS.map(([when, text]) => `<div class="letter po-letter"><b>${when}</b>${text}<i>— 하나</i></div>`), "잘 넣어 두기");
      ctx.say("오백 통이 넘는 편지. 받는 사람은 모두 하루다. 몇 통만 살짝 읽어 보자.");
    },
    tube(ctx) {
      ctx.say("유리관 속으로 편지들이 슝슝 날아다닌다. 어떤 편지는 신이 나서 재주를 넘는다.");
    },

    /* ── 서쪽 ── */
    lens(ctx) {
      showPostcard(ctx);
    },
    boxes(ctx) {
      ctx.play("press");
      openShelf(ctx);
      ctx.say(ctx.flag("bundle") ? `작은 문이 열두 개 달린 편지 선반. 하나의 묶음은 ${WORD[CARD.stamp]} 줄, ${WORD[CARD.mark]} 칸에 있다.` : "작은 문이 열두 개 달린 편지 선반. 하나의 엽서와 짝이 맞는 칸은 어디일까?");
    },
    stampBook(ctx) {
      ctx.play("paper");
      ctx.say("우표 책이다. 산, 숲, 바다… 맨 뒤의 등대 우표는 한 장 비어 있다. 누가 초대장에 붙였을까?");
    },
    poster(ctx) {
      ctx.say("「편지는 꼭 도착합니다. (조금 늦더라도)」 …조금이 오십 년일 줄은 몰랐다.");
    },
    hats(ctx) {
      ctx.say("우체부 모자와 편지 가방. 모자에 하얀 깃털이 붙어 있다. 누구 모자인지 알 것 같다.");
    },

    /* ── 동쪽 ── */
    clouds(ctx) {
      ctx.say("창밖에 구름이 양 떼처럼 지나간다. 저쪽 구름은 꼭 펠리컨을 닮았다.");
    },
    scale(ctx) {
      const i = onScale(ctx.state);
      ctx.say(i < 0 ? "커다란 저울이다. 옆의 자루를 누르면 저울에 올려 무게를 잴 수 있다." : `저울 바늘이 ${SACKS[i].weight}에 멈춰 있다. ${SACKS[i].name}의 무게다.`);
    },
    sack(ctx) {
      const s = ctx.state;
      const i = Number(ctx.el.getAttribute("data-i"));
      const k = SACKS[i];
      if (!k) return;
      if (loaded(s).includes(i)) return ctx.say(`${k.name}는 남쪽 기구에 실려 있다. 기구에서 내리면 여기로 돌아온다.`);
      ctx.play("press");
      if (onScale(s) === i) {
        s.inputs.onScale = [];
        return ctx.say(`${k.name}를 제자리에 내려놓았다. 무게는 ${k.weight}.`);
      }
      s.inputs.onScale = [String(i)];
      if (!weighed(s).includes(i)) s.inputs.weighed = [...weighed(s), i].map(String);
      ctx.say(`${k.name}를 저울에 올렸다. 무게는 ${k.weight}! 꼬리표에 적어 두었다.`);
    },
    plane(ctx) {
      ctx.say("편지지로 접은 비행기다. 「제일 빠른 편지. 단, 어디로 갈지는 바람 마음」이라고 적혀 있다.");
    },

    /* ── 남쪽 ── */
    sign(ctx) {
      ctx.say("「딱 세 자루! 무게는 딱 10! 그래야 떠요.」 자루는 동쪽 저울 옆에 있다.");
    },
    destination(ctx) {
      if (ctx.flag("destOk")) return ctx.say(`「${PLACE} 행」. 하나가 마지막 편지를 보낸 곳이다.`);
      ctx.play("press");
      openDestination(ctx);
      ctx.say(ctx.flag("letterTaken") ? "목적지 판이다. 장부의 끝 줄에 적힌 곳은 어디였더라?" : "목적지 판이다. 하나가 마지막 편지를 보낸 곳을 알아내야 한다.");
    },
    balloon(ctx) {
      if (ctx.flag("flying")) return ctx.win();
      if (ready(ctx.state)) {
        ctx.set("flying");
        ctx.play("door");
        ctx.say("밧줄을 풀었다. 기구가 하얀 구름 위로 두둥실 떠오른다!");
        setTimeout(() => ctx.win(), 1100);
        return;
      }
      if (ctx.flag("loadOk")) {
        ctx.play("locked");
        return ctx.say(`기구는 뜰 준비가 끝났다. ${missing(ctx.state)}`);
      }
      ctx.play("press");
      openBalloon(ctx);
      ctx.say("빨강 하양 편지 기구. 바구니에 편지 자루를 실어야 뜬다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (ready(s)) return ["준비가 다 됐어. 이제 떠나기만 하면 돼!", "남쪽 구름 문 앞에서 편지 기구가 두둥실 떠 있어.", "남쪽의 편지 기구를 눌러 밧줄을 풀어!"];
    if (f.letterTaken) {
      if (!f.destOk)
        return [
          "하나가 마지막 편지를 보낸 곳으로 가자. 그곳 이름이 어디 적혀 있었지?",
          `북쪽 창구의 장부 끝 줄에 「${PLACE} 등대」라고 적혀 있어. 남쪽 목적지 판의 그림으로 그 이름을 만들어 봐.`,
          `남쪽 목적지 판을 누르고 바퀴를 왼쪽부터 ${GOAL.map((p) => WORD[p]).join(" · ")}으로 맞춘 다음 「여기로 정하기」를 눌러.`,
        ];
      const left = SACKS.map((_, i) => i).filter((i) => !weighed(s).includes(i) && !loaded(s).includes(i));
      if (left.length)
        return [
          "편지 기구 옆 팻말을 읽어 봐. 자루의 무게를 알아야 해.",
          "동쪽 자루를 하나씩 누르면 저울이 무게를 알려 줘. 다섯 자루를 모두 재 보자.",
          `동쪽에서 자루를 모두 재 봐. 그다음 남쪽 기구를 누르고 ${goodSacks().map((i) => `${SACKS[i].short}(${SACKS[i].weight})`).join(", ")} 자루를 실으면 딱 10이야.`,
        ];
      return [
        "세 자루의 무게를 더해서 딱 10이 되어야 해.",
        "무거운 자루는 빼는 게 좋아. 가벼운 쪽부터 세 자루를 더해 봐.",
        `남쪽 기구를 누르고 ${goodSacks().map((i) => `${SACKS[i].short}(${SACKS[i].weight})`).join(", ")} 자루만 실어. 다른 자루가 실려 있으면 눌러서 내려.`,
      ];
    }
    if (f.namesOk) return ["이름을 알려 주자 북쪽 창구에서도 무언가 달라졌어.", "창구 위 장부가 활짝 펼쳐졌어. 사이에 편지가 끼워져 있네.", "북쪽 창구 왼쪽의 장부를 눌러 하나의 마지막 편지를 챙겨."];
    if (f.pipesOk)
      return [
        "기계는 H 가 누구인지 몰라. 편지를 쓴 사람과 받을 사람의 진짜 이름을 알려 주자.",
        `서쪽 편지 선반의 ${WORD[CARD.stamp]} 줄, ${WORD[CARD.mark]} 칸에 있는 묶음을 다시 봐. 「하루 오빠에게」로 시작해서 「— 하나」로 끝나. 보내는 사람을 먼저 적어야 해.`,
        `북쪽 기계 화면을 누르고 왼쪽부터 ${NAMES.join(" · ")}로 맞춘 다음 「열기」를 눌러.`,
      ];
    if (f.valveOn)
      return [
        "북쪽 분류 기계의 유리관이 끊어져 있어. 조각을 돌려 길을 이어 보자.",
        "왼쪽 위 칸부터 시작해. 노란 불이 켜진 칸의 끝이 다음 칸과 만나게 돌리면 돼. 쓰지 않는 조각도 네 개 있어.",
        `북쪽 기계를 누르고 이렇게 돌려: ${pipePlan(s)}.`,
      ];
    if (has("valve")) return ["펠리컨이 준 물건은 어디에 쓰는 걸까?", "북쪽 분류 기계에 파란 칠이 묻은 동그란 구멍이 있어.", "가방에서 파란 손잡이를 고른 다음 북쪽 분류 기계를 눌러."];
    if (f.bundle) return ["고소한 물고기 쿠키를 제일 좋아하는 건 누구일까?", "북쪽 창구에서 자는 펠리컨이 「물고기…」 하고 잠꼬대를 해.", "가방에서 물고기 쿠키를 고른 다음 북쪽의 펠리컨을 눌러."];
    return [
      "기차에서 주운 엽서를 자세히 보고 싶지 않아? 크게 보여 주는 물건이 있어.",
      "서쪽 돋보기로 엽서를 보면 우표 그림과 도장 모양이 보여. 편지 선반에서 우표는 옆으로, 도장은 아래로 찾아서 둘이 만나는 칸을 열어.",
      `서쪽 편지 선반을 누르고 ${WORD[CARD.stamp]} 우표 줄(${["맨 위", "가운데", "맨 아래"][STAMPS.indexOf(CARD.stamp)]})과 ${WORD[CARD.mark]} 도장 줄(왼쪽에서 ${NTH[MARKS.indexOf(CARD.mark)]})이 만나는 칸을 열어.`,
    ];
  },
  meta: {
    difficulty: 3,
    fear: 1,
    minutes: 15,
    lockRatio: 25,
    tagline: "구름 위 우체국에 길 잃은 편지가 산더미",
  },
};
