import { gift, giftNote } from "../engine/easy";
import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toGreenhouse } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, defs, glow, ground, hg, knob, leaf, masonry, metal, metalV, pot, rng, slab, table, tiles, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

export type Dir = "up" | "down" | "left" | "right";
/** 선반 위 새싹들이 고개 숙인 방향 (왼쪽 화분부터) = 서랍 방향 자물쇠 */
export let SPROUTS: Dir[] = ["left", "up", "right", "up"];
const ARROW: Record<Dir, string> = { up: "↑", down: "↓", left: "←", right: "→" };

/** 꽃잎 색 (바깥 → 안쪽) = 문의 꽃 모양 장치. 그림일기와 생일 파티에 나오는 「하나의 꽃」이라 다시 해도 그대로 */
export const PETALS = ["blue", "white", "yellow"];
export const RING_COLORS = ["red", "yellow", "blue", "white"];
export const HEX: Record<string, string> = {
  red: "#c0392b",
  yellow: "#e3b23c",
  blue: "#2f6fb5",
  white: "#f4f4f0",
};

export const COLOR_NAME: Record<string, string> = { red: "빨강", yellow: "노랑", blue: "파랑", white: "하양" };

/** 씨앗 봉투: 봉투마다 그려진 꽃의 수 (작업대 왼쪽부터) */
export let SEEDS: { color: string; count: number }[] = [
  { color: "yellow", count: 4 },
  { color: "red", count: 2 },
  { color: "blue", count: 3 },
];
/** 도구 상자에 그려진 꽃 색 순서. 같은 색 봉투의 꽃 수가 그 자리 숫자 */
export let BOX_FLOWERS = ["blue", "yellow", "red"];
const boxCode = () => BOX_FLOWERS.map((c) => SEEDS.find((s) => s.color === c)!.count).join("");

const seeds = (yellow: number, red: number, blue: number) => [{ color: "yellow", count: yellow }, { color: "red", count: red }, { color: "blue", count: blue }];
/** 다시 할 때 바뀌는 답 (0 = 처음 답). 상자 숫자가 봉투를 놓인 대로 읽은 것과 같아지지 않게, 새싹은 오른쪽·왼쪽이 나란히 서서 잎이 겹치지 않게 한다 */
const VERSIONS: { sprouts: Dir[]; seeds: typeof SEEDS; box: string[] }[] = [
  { sprouts: ["left", "up", "right", "up"], seeds: seeds(4, 2, 3), box: ["blue", "yellow", "red"] }, // 342
  { sprouts: ["up", "left", "right", "up"], seeds: seeds(2, 3, 4), box: ["red", "yellow", "blue"] }, // 324
  { sprouts: ["right", "up", "left", "right"], seeds: seeds(3, 4, 2), box: ["blue", "red", "yellow"] }, // 243
];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

const LOOK: Look = { light: "#fffbe0", lightPower: 0.4, lightX: 560, edge: "#1f3a24", edgePower: 0.24, tagBg: "#24341f", tagFg: "#f2f8e8", tagY: 26 };
const PINE = "#b98a55";

/** 유리 너머 뜰. 화분·새싹이 또렷이 보이게 나무는 엷은 색으로 */
function garden() {
  const cloud = (x: number, y: number, k: number) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-46 14Q-62 -6 -36 -11Q-28 -32 -4 -23Q16 -36 28 -15Q56 -15 50 14Z" fill="#fff" opacity=".88"/>`;
  const r = rng(12);
  const tree = (x: number, y: number, k: number, c: string) => {
    const blobs = [[0, -62, 34], [-26, -44, 27], [27, -46, 28], [-12, -28, 26], [15, -26, 27]];
    return `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-5 4L-3 -30H4L6 4Z" fill="${tone("#9a8468", 0.2)}"/>${blobs.map(([bx, by, br]) => `<circle cx="${bx}" cy="${by}" r="${br}" fill="${tone(c, -0.1)}"/>`).join("")}${blobs.map(([bx, by, br]) => `<circle cx="${bx - 4}" cy="${by - 5}" r="${br * 0.78}" fill="${tone(c, 0.12)}"/>`).join("")}${Array.from({ length: 9 }, () => `<circle cx="${(r() * 70 - 36).toFixed(0)}" cy="${(-20 - r() * 64).toFixed(0)}" r="5" fill="${tone(c, 0.34)}" opacity=".7"/>`).join("")}</g>`;
  };
  const bush = (x: number, k: number, c: string) => `<g transform="translate(${x} 352) scale(${k})"><path d="M-52 4Q-60 -22 -34 -24Q-26 -44 -4 -34Q14 -48 28 -28Q54 -28 50 4Z" fill="${c}"/><path d="M-44 -8Q-46 -20 -30 -18Q-20 -36 -4 -28Q12 -38 22 -24" fill="none" stroke="${tone(c, 0.4)}" stroke-width="5" stroke-linecap="round" opacity=".6"/></g>`;
  return `<rect width="800" height="360" fill="${vg("#8fcdf2", "#c5e8fa", "#eef9f0")}"/>
    ${cloud(120, 74, 0.9)}${cloud(350, 52, 0.62)}${cloud(560, 112, 0.8)}${cloud(748, 158, 0.55)}
    <path d="M0 272Q130 226 280 262T560 250T800 268V360H0Z" fill="#cfe8cc"/><path d="M0 296Q180 262 380 290T800 286V360H0Z" fill="#bfe0b0"/>
    ${tree(66, 318, 1.05, "#a6d39a")}${tree(214, 308, 0.72, "#b6dcaa")}${tree(498, 306, 0.78, "#b2daa6")}${tree(596, 314, 0.95, "#a9d59c")}${tree(752, 318, 1.12, "#a2d096")}
    <path d="M0 322Q220 304 460 320T800 316V360H0Z" fill="${vg("#b9de96", "#9ccb78")}"/>
    ${bush(26, 0.95, "#97c983")}${bush(332, 0.7, "#a3d18e")}${bush(690, 0.85, "#99cb86")}`;
}

function wall(label: string, inner: string) {
  const post = (x: number, w = 9) => `<rect x="${x - w / 2}" y="0" width="${w}" height="352" fill="${hg("#aab8ae", "#ffffff", "#dfe8e2", "#9fada4")}" stroke="#7f8f86" stroke-width="1.2"/>`;
  const rail = (y: number, h: number) => `<rect y="${y}" width="800" height="${h}" fill="${vg("#ffffff", "#dfe8e2", "#9fada4")}" stroke="#7f8f86" stroke-width="1.2"/>`;
  const shine = Array.from({ length: 8 }, (_, i) => (i % 3 === 1 ? "" : `<path d="M${i * 100 + 22} 184L${i * 100 + 74} 22H${i * 100 + 88}L${i * 100 + 36} 184Z" fill="#fff" opacity=".34"/><path d="M${i * 100 + 52} 330L${i * 100 + 86} 222H${i * 100 + 92}L${i * 100 + 60} 330Z" fill="#fff" opacity=".26"/>`)).join("");
  return svg(`${sceneDefs("gh", LOOK)}
    ${garden()}${shine}
    ${Array.from({ length: 9 }, (_, i) => post(i * 100)).join("")}${rail(194, 11)}${rail(0, 15)}
    <g transform="translate(0 354)">${masonry(48, 46, 16, ["#b9684a", "#c67a58", "#a95a3f", "#c98563"], "#d8c7b2", 6, 1.5)}</g>
    ${slab(-4, 344, 808, 14, "#d9d2c2", { r: 1, gloss: 0.6 })}
    ${tiles(402, "#e4dbc6", "#d5cab2", 5, 8, 0.12, "#8d8471")}
    ${[190, 470].map((x) => `<path d="M${x} 402H${x + 120}L${x + 210} 500H${x + 60}Z" fill="#fffbe0" opacity=".22" pointer-events="none"/>`).join("")}
    ${objects("gh", inner)}
    ${finish("gh", label, LOOK)}`);
}

/** 굵은 줄기 (어두운 테두리 + 밝은 속) */
const stem = (d: string, w = 6, c = "#5aa544") => `<g fill="none" stroke-linecap="round"><path d="${d}" stroke="${tone(c, -0.62)}" stroke-width="${w + 3.4}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/><path d="${d}" stroke="${tone(c, 0.45)}" stroke-width="${w * 0.3}" opacity=".8"/></g>`;

function sprout(cx: number, dir: Dir) {
  const y0 = 262;
  const tip = { up: [cx, y0 - 58], left: [cx - 34, y0 - 48], right: [cx + 34, y0 - 48], down: [cx + 30, y0 - 10] }[dir];
  const ctrl = dir === "up" ? [cx, y0 - 30] : [cx, y0 - 47];
  const deg = { up: 0, left: -90, right: 90, down: 150 }[dir];
  return `${stem(`M${cx} ${y0}Q${ctrl[0]} ${ctrl[1]} ${tip[0]} ${tip[1]}`)}${leaf(tip[0], tip[1], 34, deg - 34, "#6cc04a", 0.34)}${leaf(tip[0], tip[1], 34, deg + 34, "#7ccc55", 0.34)}`;
}

function pots(hotspot = "") {
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  const items = SPROUTS.map((d, i) => {
    const cx = 250 + i * 100;
    return `<ellipse cx="${cx}" cy="262" rx="23" ry="4" fill="#4a2e1a"/>${sprout(cx, d)}${pot(cx, 300, 56, 44)}`;
  }).join("");
  return `<g ${attr}>${items}</g>`;
}

/**
 * 세 겹 꽃. 문 장치도 같은 모양이라 꽃과 문이 짝이라는 걸 알아보기 쉽다.
 * part 가 있으면 겹마다 그 속성을 달아 누를 수 있게 한다. center=false 면 한가운데가 빈 구멍이다
 */
function flower(cx: number, cy: number, o: { colors?: string[]; scale?: number; part?: (i: number) => string; center?: boolean } = {}) {
  const colors = o.colors ?? PETALS;
  const part = o.part ?? (() => "");
  const ring = (n: number, rx: number, ry: number, dist: number, color: string, offset = 0) => {
    const c = HEX[color];
    return Array.from({ length: n }, (_, i) =>
      `<g transform="rotate(${(360 / n) * i + offset})"><ellipse cy="${-dist}" rx="${rx}" ry="${ry}" fill="${vg(tone(c, 0.35), c, tone(c, -0.18))}" stroke="${tone(c, -0.55)}" stroke-width="1.6"/><path d="M0 ${-dist + ry * 0.7}V${-dist - ry * 0.5}" stroke="${tone(c, -0.3)}" stroke-width="1.2" opacity=".6"/></g>`
    ).join("");
  };
  const c2 = HEX[colors[2]];
  const middle = o.center === false
    ? `<circle r="11.5" fill="#10241a" stroke="#d9efe2" stroke-width="1.8" stroke-dasharray="3 2.4"/>`
    : `<circle r="11" fill="${ball(c2)}" stroke="${tone(c2, -0.55)}" stroke-width="1.6"/>${Array.from({ length: 7 }, (_, i) => `<circle cx="${(5 * Math.cos(i * 0.9)).toFixed(1)}" cy="${(5 * Math.sin(i * 0.9)).toFixed(1)}" r="1.1" fill="${tone(c2, -0.45)}"/>`).join("")}`;
  // 누를 수 있을 때는 꽃잎 사이 빈 곳도 그 겹으로 친다
  const gap = (r: number) => (o.part ? `<circle r="${r}" fill="#1c4a34"/>` : "");
  return `<g transform="translate(${cx} ${cy}) scale(${o.scale ?? 1})">
    <g ${part(0)}>${gap(49)}${ring(8, 12, 22, 27, colors[0])}</g>
    <g ${part(1)}>${gap(29)}${ring(8, 8.5, 14, 16, colors[1], 22.5)}</g>
    <g ${part(2)}>${middle}</g>
  </g>`;
}

/** 문 한가운데의 꽃 장치 (둥근 초록 판 + 세 겹 꽃). 반지름 r */
function flowerLock(s: GameState, cx: number, cy: number, r: number, clickable = false) {
  const k = r / 58;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${vg("#5db98a", "#22593d")}" stroke="#12301f" stroke-width="${2.6 * Math.max(1, k * 0.8)}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.87}" fill="#1c4a34" stroke="#12301f" stroke-width="${1.4 * Math.max(1, k * 0.8)}"/>
    ${Array.from({ length: 8 }, (_, i) => `<circle cx="${(cx + r * 0.935 * Math.cos((i * Math.PI) / 4)).toFixed(1)}" cy="${(cy + r * 0.935 * Math.sin((i * Math.PI) / 4)).toFixed(1)}" r="${(r * 0.034).toFixed(1)}" fill="#dff5e8"/>`).join("")}
    ${flower(cx, cy, { colors: ringState(s), scale: k, center: !!s.flags.discOn, part: clickable ? (i) => `data-ring="${i}" style="cursor:pointer"` : undefined })}`;
}

/** 씨앗 봉투·도구 상자에 그려진 작은 꽃 (같은 그림이라야 짝을 찾는다) */
const bloomIcon = (x: number, y: number, r: number, color: string) => {
  const c = HEX[color];
  return `<g transform="translate(${x} ${y})">${Array.from({ length: 6 }, (_, i) => `<ellipse cy="${-r * 0.6}" rx="${r * 0.34}" ry="${r * 0.44}" fill="${c}" stroke="${tone(c, -0.5)}" stroke-width="${r * 0.08}" transform="rotate(${i * 60})"/>`).join("")}<circle r="${r * 0.3}" fill="#fff6d8" stroke="#7a5410" stroke-width="${r * 0.08}"/></g>`;
};

/** 꽃 n 송이를 놓는 자리 (봉투 가운데가 0,0) */
export const PACKET_SPOTS: Record<number, [number, number][]> = {
  2: [[0, -24], [0, 24]],
  3: [[0, -26], [-22, 20], [22, 20]],
  4: [[-22, -24], [22, -24], [-22, 24], [22, 24]],
};

/** 씨앗 봉투 하나 (110×150). label 이면 색 이름도 적는다 */
function packet(x: number, y: number, k: number, seed: (typeof SEEDS)[number], rot = 0, label = false) {
  const c = HEX[seed.color];
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">
    <path d="M3 8L11 0L19 8L27 0L35 8L43 0L51 8L59 0L67 8L75 0L83 8L91 0L99 8L107 0V150H3Z" fill="${hg(tone(c, 0.12), tone(c, 0.3), tone(c, -0.16))}" stroke="${tone(c, -0.6)}" stroke-width="${label ? 2.4 : 5}" stroke-linejoin="round"/>
    <rect x="12" y="${label ? 20 : 18}" width="86" height="${label ? 100 : 118}" rx="8" fill="#fffaea" stroke="${tone(c, -0.45)}" stroke-width="${label ? 1.6 : 3}"/>
    ${PACKET_SPOTS[seed.count].map(([dx, dy]) => bloomIcon(55 + dx * 0.95, (label ? 70 : 77) + dy, 21, seed.color)).join("")}
    ${label ? `<text x="55" y="140" font-size="17" font-weight="bold" text-anchor="middle" fill="#fff" stroke="${tone(c, -0.6)}" stroke-width="3.4" paint-order="stroke">${COLOR_NAME[seed.color]}</text>` : ""}
  </g>`;
}

/** 꽃삽 (손잡이가 위, 끝이 원점) */
const trowel = (x: number, y: number, rot: number, k = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">
    <path d="M0 0Q-13 -10 -10 -30H10Q13 -10 0 0Z" fill="${metal("#b9c4c9")}" stroke="#39464c" stroke-width="2"/><path d="M0 -8V-27" stroke="#6f7e85" stroke-width="1.6"/>
    <rect x="-2.6" y="-44" width="5.2" height="15" fill="${metal("#b9c4c9")}" stroke="#39464c" stroke-width="1.6"/><rect x="-5.5" y="-72" width="11" height="30" rx="5" fill="${metal("#e2703a")}" stroke="#6a2c0e" stroke-width="2"/></g>`;

/** 꽃이 피면 날아오는 나비 */
const butterfly = (x: number, y: number, k: number, c: string, rot: number) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" pointer-events="none">${[-1, 1].map((d) => `<path d="M0 0Q${d * 6} -17 ${d * 17} -14Q${d * 21} -4 ${d * 3} 1Q${d * 16} 3 ${d * 12} 12Q${d * 5} 14 0 3Z" fill="${vg(tone(c, 0.4), c)}" stroke="${tone(c, -0.55)}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${d * 12}" cy="-8" r="2.4" fill="#fff" opacity=".85"/>`).join("")}<path d="M0 -7V9" stroke="#4a3018" stroke-width="3" stroke-linecap="round"/><path d="M0 -7Q-3 -13 -6 -14M0 -7Q3 -13 6 -14" stroke="#4a3018" stroke-width="1.2" fill="none"/></g>`;

/** 천장에 매단 화분 */
function basket(x: number, len: number, seed: number) {
  const r = rng(seed);
  const y = 15 + len;
  const trail = Array.from({ length: 9 }, (_, i) => {
    const dx = -30 + i * 7.5;
    const down = 20 + r() * 34;
    return `<path d="M${x + dx} ${y}V${(y + down * 0.8).toFixed(1)}" stroke="#4d9b3e" stroke-width="2"/>` + Array.from({ length: 4 }, (_, k) => leaf(x + dx + (r() - 0.5) * 3, y + 2 + (down * k) / 4, 15, (k % 2 ? 120 : 240) + r() * 26, ["#5fb04a", "#74c258", "#4d9b3e"][(i + k) % 3], 0.4)).join("");
  }).join("");
  const top = Array.from({ length: 9 }, (_, i) => leaf(x + (i - 4) * 4, y + 2, 26 + r() * 9, (i - 4) * 21, ["#74c258", "#5fb04a"][i % 2], 0.36)).join("");
  return `<g pointer-events="none"><path d="M${x} 14L${x - 30} ${y}M${x} 14L${x + 30} ${y}M${x} 14V${y}" stroke="#7a5a30" stroke-width="1.8" fill="none"/>${top}<path d="M${x - 33} ${y}H${x + 33}Q${x + 28} ${y + 30} ${x} ${y + 32}Q${x - 28} ${y + 30} ${x - 33} ${y}Z" fill="${hg("#a8733f", "#d9a466", "#8a5a2c")}" stroke="#4a2e12" stroke-width="2"/><path d="M${x - 30} ${y + 10}H${x + 30}M${x - 25} ${y + 20}H${x + 25}" stroke="#6a4420" stroke-width="1.6" opacity=".7"/>${trail}</g>`;
}

/** 문 장치의 꽃잎 색 (바깥부터). 그리기만 할 때는 저장값을 건드리지 않는다 */
const ringState = (s: GameState) => s.inputs.rings ?? ["red", "red", "red"];

/* ───────────────────────── 장면 ───────────────────────── */

const GREEN = "#2f7a54";

function southScene(s: GameState) {
  const jamb = `${ground(400, 402, 120)}${slab(318, 106, 164, 296, GREEN, { r: 3 })}`;
  const door = s.flags.doorOpen
    ? `${jamb}<rect x="334" y="122" width="132" height="280" fill="${vg("#dff4ff", "#fdfdf0", "#ffffff")}"/>
       <path d="M334 330Q400 306 466 328V402H334Z" fill="#a5d982"/><path d="M384 402Q392 356 400 322Q412 356 440 402Z" fill="#efe2bc"/><circle cx="440" cy="154" r="16" fill="#fff3b0"/>
       <path d="M334 122L288 140V396L334 402Z" fill="${hg("#256445", "#3a8f64")}" stroke="#12301f" stroke-width="2.4"/><path d="M326 142L298 153V376L326 382Z" fill="#cdeee4" stroke="#12301f" stroke-width="1.8"/><path d="M322 160L304 222V250L322 190Z" fill="#fff" opacity=".6"/>`
    : `${jamb}<rect x="334" y="122" width="132" height="264" fill="${vg("#cbe9f4", "#dff2e6")}" opacity=".82"/><rect x="334" y="122" width="132" height="264" fill="none" stroke="#12301f" stroke-width="2.4"/>
       <path d="M342 210L382 126H402L352 236ZM356 372L446 176V202L370 372Z" fill="#fff" opacity=".45"/>
       ${slab(334, 326, 132, 10, GREEN, { r: 1 })}
       ${flowerLock(s, 400, 236, 56)}
       <rect x="470" y="246" width="8" height="34" rx="4" fill="${metal("#e0b354")}" stroke="#5a3e12" stroke-width="1.4"/>`;

  const plant = s.flags.bloomed
    ? `${stem("M630 326Q626 280 630 222", 7)}${leaf(629, 300, 46, -62, "#6cc04a", 0.3)}${leaf(630, 284, 44, 58, "#7ccc55", 0.3)}${glow(630, 205, 74, "#fff6c0", 0.7)}${flower(630, 205, { scale: 1.12 })}${butterfly(702, 166, 1.05, "#f0a33c", 18)}${butterfly(566, 140, 0.8, "#e77fb0", -20)}`
    : `${stem("M630 326Q650 262 606 244", 7, "#7f9a4c")}${leaf(608, 246, 42, 196, "#93a85a", 0.36)}${leaf(640, 296, 38, 118, "#8ba354", 0.3)}${leaf(634, 312, 32, 238, "#8ba354", 0.3)}`;

  return wall("남쪽 · 유리문", `
    ${basket(560, 44, 5)}${basket(240, 58, 9)}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="flower">
      ${ground(630, 402, 60)}<ellipse cx="630" cy="326" rx="42" ry="5" fill="#4a2e1a"/>
      ${plant}
      ${pot(630, 400, 104, 78)}
    </g>
    <g data-hotspot="bench">
      ${ground(180, 402, 92)}
      ${[122, 226].map((x) => `<path d="M${x + 4} 344Q${x - 6} 372 ${x + 2} 400M${x + 8} 344Q${x + 18} 372 ${x + 10} 400" fill="none" stroke="#12301f" stroke-width="8" stroke-linecap="round"/><path d="M${x + 4} 344Q${x - 6} 372 ${x + 2} 400M${x + 8} 344Q${x + 18} 372 ${x + 10} 400" fill="none" stroke="#3a8f64" stroke-width="4.4" stroke-linecap="round"/>`).join("")}
      ${[276, 294].map((y) => wood(104, y, 152, 13, PINE, { r: 3, gloss: 0.5 })).join("")}<path d="M124 270V336M236 270V336" stroke="#12301f" stroke-width="7"/><path d="M124 271V336M236 271V336" stroke="#3a8f64" stroke-width="3.6"/>
      ${wood(98, 328, 164, 14, PINE, { r: 3, gloss: 0.5 })}${wood(94, 340, 172, 9, tone(PINE, -0.12), { r: 2 })}
    </g>
  `);
}

function westScene(s: GameState) {
  const pipe = "#a9b7bd";
  const handle = s.flags.handleOn
    ? `<rect x="378" y="214" width="44" height="11" rx="5.5" fill="${metalV("#d8443a")}" stroke="#5a1410" stroke-width="1.8"/><rect x="394.5" y="198" width="11" height="44" rx="5.5" fill="${metal("#d8443a")}" stroke="#5a1410" stroke-width="1.8"/>${knob(400, 220, 6)}`
    : `<path d="M378 214H422V225H378ZM394.5 198H405.5V242H394.5Z" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity=".9"/><circle cx="400" cy="220" r="9" fill="${ball(tone(pipe, -0.2))}" stroke="#39464c" stroke-width="1.8"/><rect x="396" y="216" width="8" height="8" rx="1.5" fill="#20292d"/>`;
  const stone = "#cfc9bd";
  const coil = (r: number) => `<circle cx="150" cy="250" r="${r}" fill="none" stroke="#154a26" stroke-width="12"/><circle cx="150" cy="250" r="${r}" fill="none" stroke="#3fa85a" stroke-width="8.6"/><circle cx="149" cy="248.6" r="${r + 1}" fill="none" stroke="#9fe0a8" stroke-width="2" opacity=".7"/>`;
  return wall("서쪽 · 수도", `
    ${basket(560, 52, 3)}${basket(268, 40, 7)}
    <g data-hotspot="faucet">
      ${wood(346, 168, 108, 104, "#5b9a78", { r: 6, gloss: 0.4 })}${[[354, 176], [446, 176], [354, 264], [446, 264]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#e6f3ea" stroke="#1f4a3d" stroke-width="1"/>`).join("")}
      <rect x="393" y="14" width="14" height="222" fill="${metal(pipe)}" stroke="#39464c" stroke-width="2"/>
      ${[80, 160].map((y) => `<rect x="388" y="${y}" width="24" height="10" rx="2" fill="${metal(tone(pipe, -0.1))}" stroke="#39464c" stroke-width="1.6"/>`).join("")}
      ${s.flags.waterOn ? `<path d="M429 262L426 290H446L443 262Z" fill="${hg("#7cc8ee", "#e2f6ff", "#8fd2f2")}" opacity=".92"/><ellipse cx="436" cy="290" rx="24" ry="5" fill="#dff5fd" opacity=".9"/><circle cx="420" cy="284" r="2.4" fill="#e8f8ff"/><circle cx="453" cy="282" r="2" fill="#e8f8ff"/>` : ""}
      <path d="M400 238H436V264" stroke="#39464c" stroke-width="17" fill="none" stroke-linejoin="round"/><path d="M400 238H436V263" stroke="${pipe}" stroke-width="13" fill="none" stroke-linejoin="round"/><path d="M402 235H432V262" stroke="#eaf3f6" stroke-width="3" fill="none" stroke-linejoin="round" opacity=".8"/>
      <rect x="426" y="256" width="20" height="8" rx="2" fill="${metal(pipe)}" stroke="#39464c" stroke-width="1.6"/>
      <circle cx="400" cy="238" r="12" fill="${ball(pipe)}" stroke="#39464c" stroke-width="2"/>
      ${handle}
    </g>
    <g data-hotspot="basin">
      ${ground(400, 402, 76)}
      <path d="M380 322H420L414 366Q416 382 432 392V402H368V392Q384 382 386 366Z" fill="${hg(tone(stone, -0.14), tone(stone, 0.4), tone(stone, -0.24))}" stroke="#5a5548" stroke-width="2.2"/><path d="M394 326V384M404 326V384" stroke="#8d877a" stroke-width="2" opacity=".6"/>
      <path d="M296 284H504Q502 322 458 326H342Q298 322 296 284Z" fill="${vg(tone(stone, 0.2), tone(stone, -0.22))}" stroke="#5a5548" stroke-width="2.4"/><path d="M308 300Q316 318 348 320" fill="none" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>
      <ellipse cx="400" cy="284" rx="106" ry="12" fill="${tone(stone, 0.3)}" stroke="#5a5548" stroke-width="2.2"/><ellipse cx="400" cy="285" rx="90" ry="7.6" fill="${s.flags.waterOn ? vg("#4fa6d0", "#a8dcf0") : vg("#7d776a", "#aaa497")}"/>
    </g>
    <g data-hotspot="hose">
      <path d="M150 292Q214 300 206 340Q198 372 172 398" fill="none" stroke="#154a26" stroke-width="12" stroke-linecap="round"/><path d="M150 292Q214 300 206 340Q198 372 172 398" fill="none" stroke="#3fa85a" stroke-width="8.6" stroke-linecap="round"/>
      ${coil(45)}${coil(32)}${coil(19)}
      <path d="M140 194H160V210Q174 214 172 224H128Q126 214 140 210Z" fill="${metal("#8a969b")}" stroke="#39464c" stroke-width="2"/>
      <rect x="158" y="392" width="24" height="9" rx="3" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.6" transform="rotate(-24 170 396)"/>
    </g>
    <g data-hotspot="fern">
      ${ground(655, 402, 70)}
      ${[-96, 96, -74, 74, -50, 50, -26, 26, 0].map((d, i) => leaf(655, 348, d === 0 ? 96 : 104 - Math.abs(d) * 0.16, d, ["#4d9b3e", "#5fb04a", "#6fc052"][i % 3], 0.17, d > 0 ? 0.12 : d < 0 ? -0.12 : 0)).join("")}
      ${wood(610, 344, 90, 18, PINE, { r: 2 })}${wood(612, 362, 86, 18, PINE, { r: 2 })}${wood(614, 380, 82, 18, PINE, { r: 2 })}<path d="M624 346V398M686 346V398" stroke="#5a3c1c" stroke-width="7"/><path d="M624 346V398M686 346V398" stroke="${tone(PINE, 0.16)}" stroke-width="4"/>
    </g>
  `);
}

/** 도구 상자: 앞에 그려진 꽃 세 송이가 자물쇠 숫자의 순서 */
function toolbox(s: GameState) {
  const c = "#e8a24a";
  const open = !!s.flags.boxOpen;
  const lid = open
    ? `<path d="M648 330L658 296H762L772 330Z" fill="${vg(tone(c, -0.32), tone(c, -0.14))}" stroke="#5a3408" stroke-width="2.4" stroke-linejoin="round"/><path d="M648 330H772L764 344H656Z" fill="${vg("#1d1006", "#4a2e14")}" stroke="#5a3408" stroke-width="2"/>
       ${s.flags.trowelTaken ? "" : `${glow(712, 322, 44)}${trowel(690, 350, 38, 0.86)}`}`
    : `<path d="M694 322Q694 308 710 308Q726 308 726 322" fill="none" stroke="#39464c" stroke-width="7"/><path d="M694 322Q694 308 710 308Q726 308 726 322" fill="none" stroke="#c3ced3" stroke-width="3.6"/>${slab(644, 320, 132, 20, tone(c, 0.12), { r: 4 })}`;
  return `<g data-hotspot="box">
      ${ground(710, 402, 74)}${lid}
      ${slab(648, 338, 124, 64, c, { r: 4 })}
      <rect x="656" y="${open ? 350 : 354}" width="108" height="40" rx="6" fill="#fffaea" stroke="#5a3408" stroke-width="1.8"/>${BOX_FLOWERS.map((f, i) => bloomIcon(677 + i * 33, open ? 370 : 374, 15, f)).join("")}
      ${open ? "" : `<rect x="699" y="334" width="22" height="17" rx="3" fill="${metal("#e0b354")}" stroke="#5a3e12" stroke-width="1.6"/><circle cx="710" cy="342" r="2.6" fill="#3a260a"/>`}
    </g>`;
}

function northScene(s: GameState) {
  return wall("북쪽 · 화분 선반", `
    <g data-hotspot="sun">
      ${glow(680, 84, 92, "#fff3a8", 0.95)}${Array.from({ length: 12 }, (_, i) => `<path d="M680 34L686 18L674 18Z" fill="#ffe27a" transform="rotate(${i * 30} 680 84)" opacity=".9"/>`).join("")}<circle cx="680" cy="84" r="36" fill="${ball("#ffdf5a")}" stroke="#f2b632" stroke-width="2.4"/>
    </g>
    <g data-hotspot="sign">
      ${[[336, 330], [464, 470]].map(([x0, x1]) => `<path d="M${x0} 15L${x1} 90" stroke="#5a3e20" stroke-width="5"/><path d="M${x0} 15L${x1} 90" stroke="#d9b87c" stroke-width="2.6" stroke-dasharray="5 3"/>`).join("")}
      ${wood(304, 86, 192, 54, "#a8733f", { r: 7, gloss: 0.5 })}<rect x="311" y="93" width="178" height="40" rx="4" fill="none" stroke="#5a3616" stroke-width="1.8"/>${[[314, 96], [486, 96], [314, 130], [486, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#f0cf86" stroke="#5a3616" stroke-width="1"/>`).join("")}
      <text x="400" y="119" fill="#fff6dc" font-size="17" font-weight="bold" text-anchor="middle" stroke="#4a2a10" stroke-width="3" paint-order="stroke">새싹은 길을 기억한다</text>
    </g>
    ${table(186, 300, 428, 402, PINE, { depth: 11, thick: 13, leg: 15, apron: 16 })}
    ${wood(200, 366, 400, 9, tone(PINE, -0.06), { r: 1, gloss: 0.4 })}
    ${pot(262, 366, 34, 26)}${pot(300, 366, 28, 21)}${pot(492, 366, 34, 26)}${[-58, 58, -30, 30, 0].map((d, i) => leaf(400, 344, 25, d, ["#5fb04a", "#6fc052"][i % 2], 0.24)).join("")}${pot(400, 366, 32, 24)}
    ${pots("pots")}
    ${toolbox(s)}
  `);
}

function eastScene(s: GameState) {
  const tin = "#5fae96";
  const can = s.flags.canTaken
    ? ""
    : `<g data-hotspot="can">
        <path d="M216 246Q234 206 256 246" stroke="#1f4a3d" stroke-width="8" fill="none"/><path d="M216 246Q234 206 256 246" stroke="${tin}" stroke-width="4.6" fill="none"/>
        <path d="M256 262L288 236L294 242L262 274Z" fill="${metalV(tin)}" stroke="#1f4a3d" stroke-width="1.8"/><path d="M282 228L302 240L298 248L278 236Z" fill="${metalV(tin)}" stroke="#1f4a3d" stroke-width="1.8"/>
        <path d="M208 242H262L266 280H204Z" fill="${metal(tin)}" stroke="#1f4a3d" stroke-width="2"/><path d="M207 252H263" stroke="#1f4a3d" stroke-width="1.6" opacity=".6"/><ellipse cx="235" cy="242" rx="27" ry="4.6" fill="#2c6655" stroke="#1f4a3d" stroke-width="1.8"/>
      </g>`;
  const drawer = s.flags.drawerOpen
    ? `<g data-hotspot="drawer">
        <rect x="380" y="303" width="180" height="46" fill="${vg("#1a0f07", "#4a3018")}" stroke="#241408" stroke-width="2"/>
        ${s.flags.handleTaken ? "" : `${glow(470, 328, 42)}<g transform="translate(470 330) rotate(12)"><rect x="-21" y="-5" width="42" height="10" rx="5" fill="${metalV("#d8443a")}" stroke="#5a1410" stroke-width="1.6"/><rect x="-5" y="-15" width="10" height="30" rx="5" fill="${metal("#d8443a")}" stroke="#5a1410" stroke-width="1.6"/>${knob(0, 0, 5.5)}</g>`}
        ${wood(366, 342, 208, 22, PINE, { r: 3, gloss: 0.5 })}${knob(470, 353, 4.6)}
      </g>`
    : `<g data-hotspot="drawer">
        ${bevel(380, 304, 180, 48, PINE, 6)}<rect x="444" y="307" width="52" height="42" rx="6" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.8"/>
        <g fill="#2e1c08">
          <polygon points="470,311 462.5,320.5 477.5,320.5"/>
          <polygon points="470,345 462.5,335.5 477.5,335.5"/>
          <polygon points="451,328 460.5,320.5 460.5,335.5"/>
          <polygon points="489,328 479.5,320.5 479.5,335.5"/>
        </g><circle cx="470" cy="328" r="3" fill="#2e1c08"/>
      </g>`;
  return wall("동쪽 · 작업대", `
    ${basket(340, 46, 4)}${basket(706, 60, 8)}
    ${table(170, 282, 460, 402, PINE, { depth: 13, thick: 20, leg: 18, apron: 26 })}
    ${wood(196, 366, 408, 9, tone(PINE, -0.06), { r: 1, gloss: 0.4 })}
    ${drawer}
    ${can}
    <g data-hotspot="seeds">
      ${packet(474, 230, 0.375, SEEDS[0], -5)}${packet(521, 226, 0.375, SEEDS[1])}${packet(568, 226, 0.375, SEEDS[2], 5)}
    </g>
    <g data-hotspot="sack">
      ${ground(702, 402, 62)}
      <path d="M674 304Q680 284 700 282Q720 284 726 304Z" fill="${vg("#7a5232", "#4a2e1a")}" stroke="#2e1a0c" stroke-width="2"/>${s.flags.dug ? trowel(706, 308, 16, 0.8) : `<circle cx="692" cy="292" r="1.8" fill="#a87a50"/><circle cx="706" cy="289" r="1.6" fill="#a87a50"/>`}
      <path d="M654 398Q640 340 672 316Q662 302 672 294Q700 302 730 294Q740 304 728 316Q762 340 750 398Q702 408 654 398Z" fill="${hg("#c4a468", "#ecd9a8", "#d9bf84", "#a88850")}" stroke="#5a4420" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M672 316Q700 324 728 316" stroke="#5a4420" stroke-width="5" fill="none"/><path d="M672 316Q700 324 728 316" stroke="#c0843c" stroke-width="2.6" fill="none"/><path d="M676 296Q700 306 726 296Q716 304 700 304Q684 304 676 296Z" fill="#4a2e1a"/>
      <path d="M668 334Q662 360 668 388M734 334Q740 360 734 388M684 328Q680 344 682 352" stroke="#a5894f" stroke-width="2.4" fill="none" opacity=".8"/>
      <circle cx="702" cy="360" r="20" fill="#fff6dc" stroke="#5a4420" stroke-width="2"/><text x="702" y="367" font-size="20" font-weight="bold" fill="#5a3a1a" text-anchor="middle">흙</text>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const greenhouse: Room = {
  id: "greenhouse",
  title: "유리 온실",
  intro:
    "온실에 갇혔다! ◀ ▶ 로 둘러보며 출구를 찾아보자.",
  story: toGreenhouse,
  startScene: "south",
  view3d: () => import("./greenhouse3d").then((m) => m.createGreenhouse3D()),
  winMessage: "유리문이 열리고 나비가 먼저 날아 나간다. 온실을 무사히 빠져나왔다!",

  items: {
    handle: { name: "손잡이", icon: "➕", description: "십자 모양 손잡이. 어딘가에 끼울 수 있을 것 같다." },
    canEmpty: { name: "빈 물통", icon: "🪣", description: "텅 빈 물통이다. 물을 담을 수 있다." },
    trowel: { name: "꽃삽", icon: "🥄", description: "흙을 파는 작은 삽이다. 부드러운 흙이라면 금방 팔 수 있다." },
    disc: { name: "꽃 단추", icon: "🔘", description: "꽃 한가운데처럼 동그란 단추. 어디선가 빠진 조각 같다." },
    canFull: { name: "물 담긴 물통", icon: "💧", description: "물이 찰랑찰랑 가득 담겨 있다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 북쪽: 단서 */
    pots(ctx) {
      ctx.openModal(`<h3>화분 선반</h3>${svg(pots(), "190 170 420 140")}
        <p>새싹들이 저마다 다른 쪽으로 고개를 숙이고 있다.</p>`);
      ctx.say("작은 화분 네 개. 새싹의 방향이 제각각이다.");
    },
    sign(ctx) {
      ctx.say("나무 팻말: \"새싹은 길을 기억한다\"");
    },
    box(ctx) {
      if (ctx.flag("boxOpen")) {
        if (ctx.flag("trowelTaken")) return ctx.say("도구 상자는 비어 있다.");
        ctx.set("trowelTaken");
        ctx.give("trowel");
        return ctx.say("🥄 도구 상자에서 꽃삽을 찾았다!");
      }
      const row = BOX_FLOWERS.map((c, i) => `${bloomIcon(60 + i * 90, 34, 28, c)}<text x="${60 + i * 90}" y="82" font-size="17" font-weight="bold" text-anchor="middle" fill="#f3e6cf">${COLOR_NAME[c]}</text>`).join("");
      openLock(ctx, {
        id: "ghBox",
        kind: "dial",
        title: "도구 상자",
        desc: `<svg viewBox="0 0 300 92" xmlns="http://www.w3.org/2000/svg" style="width:min(100%,274px);display:block;margin:0 auto" role="img" aria-label="${BOX_FLOWERS.map((c) => COLOR_NAME[c]).join(", ")} 꽃 그림">${row}</svg>상자에 꽃 세 송이가 그려져 있다. 꽃마다 숫자가 하나씩!`,
        answer: boxCode(),
        onOpen: () => ctx.set("boxOpen"),
        success: "달칵! 도구 상자가 열렸다.",
        fail: "덜컥… 열리지 않는다. 같은 색 꽃을 어디서 봤더라?",
      });
      ctx.say("꽃 그림 아래 숫자 세 개를 맞추는 상자다.");
    },
    sun(ctx) {
      ctx.say("유리 지붕 너머로 햇살이 따스하다. 새싹들이 참 좋아하겠다.");
    },

    /* 동쪽: 작업대 */
    can(ctx) {
      ctx.set("canTaken");
      ctx.give("canEmpty");
      ctx.say("🪣 빈 물통을 챙겼다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("handleTaken")) return ctx.say("서랍은 비어 있다.");
        ctx.set("handleTaken");
        ctx.give("handle");
        return ctx.say("➕ 서랍 안에서 십자 손잡이를 찾았다!");
      }
      openLock(ctx, {
        id: "ghDrawer",
        kind: "direction",
        title: "방향 자물쇠",
        desc: "서랍에 화살표 버튼이 달려 있다. 네 번 누르게 되어 있다. 새겨진 글: <i>「길을 따라가라」</i>",
        answer: SPROUTS.map((d) => d[0].toUpperCase()).join(""),
        onOpen: () => ctx.set("drawerOpen"),
        success: "딸깍! 서랍이 열렸다.",
        fail: "덜컹! 열리지 않는다. 순서가 틀린 것 같다.",
      });
      ctx.say("화살표 네 개를 맞추는 자물쇠다.");
    },
    seeds(ctx) {
      ctx.openModal(`<h3>씨앗 봉투</h3>${svg(SEEDS.map((x, i) => packet(12 + i * 122, 8, 1, x, 0, true)).join(""), "0 0 378 166")}
        <p>봉투마다 꽃이 다르게 그려져 있다. 몇 송이일까?</p>`);
      ctx.play("paper");
      ctx.say("씨앗 봉투 세 개. 봉투마다 꽃의 수가 다르다.");
    },
    sack(ctx) {
      if (ctx.flag("dug")) return ctx.say("흙을 다 파 보았다. 이제 흙뿐이다.");
      if (ctx.selected() === "trowel") {
        ctx.consume("trowel");
        ctx.set("dug");
        ctx.give("disc");
        ctx.effect("flash");
        return ctx.say("🔘 사각사각… 흙 속에서 꽃 단추가 나왔다!");
      }
      if (ctx.has("trowel")) return ctx.say("깊은 곳에 딱딱한 게 있다. 가방에서 꽃삽을 고르고 흙 자루를 눌러보자.");
      ctx.say("흙 속 깊은 곳에 딱딱한 게 있는 것 같다. 손이 닿지 않는다. 파낼 도구가 필요하다.");
    },

    /* 서쪽: 수도 */
    faucet(ctx) {
      if (!ctx.flag("handleOn")) {
        if (ctx.selected() === "handle") {
          ctx.consume("handle");
          ctx.set("handleOn");
          ctx.play("unlock");
          return ctx.say("손잡이를 끼웠다! 이제 물을 틀 수 있을 것 같다.");
        }
        ctx.play("locked");
        if (ctx.has("handle")) return ctx.say("가방에서 손잡이를 고른 뒤 수도꼭지를 눌러보자.");
        return ctx.say("수도꼭지에 손잡이가 빠져 있어 돌릴 수가 없다.");
      }
      // 물을 받을 일이 없을 때 다시 누르면 잠근다
      if (ctx.flag("waterOn") && ctx.selected() !== "canEmpty" && !ctx.has("canEmpty")) {
        ctx.set("waterOn", false);
        ctx.play("press");
        return ctx.say("끼익. 물을 잠갔다.");
      }
      ctx.play("water");
      ctx.set("waterOn");
      if (ctx.selected() === "canEmpty") {
        ctx.consume("canEmpty");
        ctx.give("canFull");
        return ctx.say("💧 물통에 물을 가득 받았다!");
      }
      if (ctx.has("canFull")) return ctx.say("물이 콸콸 나온다. 물통은 이미 가득 찼다.");
      if (ctx.has("canEmpty")) return ctx.say("물이 콸콸 나온다. 빈 물통을 고르고 다시 눌러보자.");
      if (ctx.flag("bloomed")) return ctx.say("물이 콸콸 나온다. 꽃에는 이미 물을 듬뿍 주었다.");
      ctx.say("물이 콸콸 나온다. 물을 담을 무언가가 필요하다.");
    },
    basin(ctx) {
      ctx.say("하얀 돌 세면대. 수도를 틀면 물이 여기로 떨어진다.");
    },
    hose(ctx) {
      ctx.say("둘둘 말린 호스. 끝이 막혀 있어 물이 나오지 않는다.");
    },
    fern(ctx) {
      ctx.say("싱그러운 고사리. 잎 사이에서 무당벌레 한 마리가 낮잠을 잔다. 🐞");
    },

    /* 남쪽: 꽃과 유리문 */
    flower(ctx) {
      if (ctx.flag("bloomed")) {
        ctx.openModal(`<h3>활짝 핀 꽃</h3>${svg(flower(120, 120), "40 40 160 160")}
          <p>바깥 꽃잎, 안쪽 꽃잎, 한가운데. 색이 모두 다르다.</p>`);
        return ctx.say("꽃잎이 두 겹, 한가운데는 동그랗다. 이 모양, 문에서도 본 것 같다.");
      }
      if (ctx.selected() === "canFull") {
        ctx.consume("canFull");
        ctx.set("bloomed");
        ctx.play("water");
        ctx.effect("flash");
        return ctx.say("물을 주자 꽃봉오리가 활짝 피어났다! 나비도 날아왔다. 🦋");
      }
      if (ctx.has("canFull")) return ctx.say("목이 말라 보인다. 물 담긴 물통을 고르고 눌러보자.");
      ctx.say("커다란 꽃봉오리가 축 처져 있다. 목이 말라 보인다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "disc") {
        ctx.consume("disc");
        ctx.set("discOn");
        ctx.state.inputs.rings = [...ringState(ctx.state).slice(0, 2), "red"];
        ctx.play("unlock");
        ctx.update();
        ctx.say("딱! 꽃 단추가 꼭 맞게 들어갔다.");
      } else if (ctx.flag("discOn")) ctx.say("꽃 모양 장치다. 누르면 색이 바뀐다.");
      else if (ctx.has("disc")) ctx.say("한가운데가 비어 있다. 가방에서 꽃 단추를 고르고 문을 눌러보자.");
      else ctx.say("문에 꽃 모양 장치가 있다. 그런데 한가운데 조각이 빠져 있다.");

      // 쉬움: 바깥 꽃잎은 미리 맞춰 둔다
      const k = gift(ctx, PETALS.length);
      if (k) {
        const now = [...PETALS.slice(0, k), ...ringState(ctx.state).slice(k)];
        if (now.join() === PETALS.join()) now[1] = RING_COLORS[(RING_COLORS.indexOf(now[1]) + 1) % RING_COLORS.length];
        ctx.state.inputs.rings = now;
        ctx.update();
      }
      const draw = () => svg(flowerLock(ctx.state, 120, 120, 114, true), "0 0 240 240");
      const label = (i: number) => {
        const c = ringState(ctx.state)[i];
        const name = ["바깥", "안쪽", "한가운데"][i];
        if (i === 2 && !ctx.flag("discOn")) return `<span class="petal-dot empty"></span><span>${name}<br><b>비었음</b></span>`;
        return `<span class="petal-dot" style="background:${HEX[c]}"></span><span>${name}<br><b>${COLOR_NAME[c]}</b></span>`;
      };
      ctx.openModal(
        `<h3>꽃 모양 장치</h3>${giftNote(k, "바깥 꽃잎은 이미 맞아요. 나머지만 맞춰 보세요!")}
         <div id="petal-lock"><div id="ring-box">${draw()}</div>
         <div class="petal-btns">${[0, 1, 2].map((i) => `<button type="button" data-ring="${i}" class="${i < k ? "kept" : ""}">${label(i)}</button>`).join("")}</div></div>
         <p>${ctx.flag("discOn") ? "꽃잎을 누르면 색이 바뀐다." : "한가운데 조각을 찾아 끼워야 문이 열린다."}</p>`,
        (root) => {
          const box = root.querySelector<HTMLElement>("#ring-box")!;
          const btns = [...root.querySelectorAll<HTMLElement>(".petal-btns button")];
          root.querySelector("#petal-lock")!.addEventListener("click", (e) => {
            const at = (e.target as Element).closest("[data-ring]");
            if (!at || !box.isConnected || ctx.flag("doorOpen")) return;
            const i = Number(at.getAttribute("data-ring"));
            if (i === 2 && !ctx.flag("discOn")) {
              ctx.play("locked");
              return ctx.say("한가운데는 빈 구멍이다. 여기 맞는 동그란 조각이 어딘가 있을 것이다.");
            }
            if (i < k) {
              ctx.play("locked");
              return ctx.say("바깥 꽃잎은 이미 맞았다. 다른 꽃잎을 눌러 보자.");
            }
            const colors = [...ringState(ctx.state)];
            colors[i] = RING_COLORS[(RING_COLORS.indexOf(colors[i]) + 1) % RING_COLORS.length];
            ctx.state.inputs.rings = colors;
            box.innerHTML = draw();
            btns.forEach((b, k) => (b.innerHTML = label(k)));
            if (ctx.flag("discOn") && colors.join() === PETALS.join()) {
              ctx.set("doorOpen");
              ctx.play("unlock");
              ctx.update();
              ctx.say("철컥! 꽃 장치가 빛나며 문이 열린다!");
              // 다 맞춘 꽃을 잠깐 보여주고, 문이 열리는 모습까지 본 다음 끝낸다
              setTimeout(() => {
                if (box.isConnected) ctx.closeModal();
                ctx.play("door");
                setTimeout(() => {
                  if (!ctx.state.finishedAt) ctx.win();
                }, 1000);
              }, 500);
              return;
            }
            ctx.play("press");
            ctx.update();
          });
        }
      );
    },
    bench(ctx) {
      ctx.say("나무 벤치. 등받이에 ☀ 와 ☾ 가 나란히 새겨져 있다. 두 아이가 앉으면 꼭 맞을 크기다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ sprouts: SPROUTS, seeds: SEEDS, box: BOX_FLOWERS } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    if (!f.drawerOpen)
      return [
        "북쪽 선반의 팻말이 \"새싹은 길을 기억한다\"고 했지. 새싹들을 자세히 봐.",
        "화분 네 개의 새싹이 고개 숙인 방향을 왼쪽 화분부터 차례로, 동쪽 작업대 서랍의 화살표 자물쇠에 누르면 돼.",
        `동쪽 작업대 서랍에 ${SPROUTS.map((d) => ARROW[d]).join(" ")} 를 누르고 열기.`,
      ];
    if (!f.handleTaken)
      return ["열린 서랍 안을 살펴봐.", "서랍 안에 어딘가 끼울 수 있는 물건이 있어.", "동쪽 작업대의 열린 서랍을 눌러 십자 손잡이를 챙겨."];
    if (!f.handleOn)
      return [
        "손잡이가 빠져서 못 쓰는 물건이 있었지?",
        "서쪽 수도꼭지에 손잡이가 없어. 손잡이를 가방에서 고르고 끼워봐.",
        "손잡이를 고르고 서쪽 수도꼭지를 눌러.",
      ];
    if (!f.canTaken)
      return ["물을 틀 수 있게 됐어. 이제 물을 담을 게 필요해.", "동쪽 작업대 위를 다시 봐.", "동쪽 작업대 위 물통을 눌러 챙겨."];
    if (!f.bloomed && !s.inventory.includes("canFull"))
      return [
        "빈 물통은 채워야 쓸모가 있지.",
        "손잡이를 끼운 서쪽 수도에서 물을 받을 수 있어.",
        "빈 물통을 고른 채로 서쪽 수도꼭지를 눌러.",
      ];
    if (!f.bloomed)
      return [
        "이 온실에 목말라 보이는 게 있었어.",
        "남쪽 문 옆 화분의 꽃봉오리가 축 처져 있어. 물을 줘봐.",
        "물 담긴 물통을 고르고 남쪽 문 옆 꽃봉오리를 눌러.",
      ];
    if (!f.boxOpen)
      return [
        "북쪽의 도구 상자에 꽃 세 송이가 그려져 있어. 같은 꽃 그림을 또 어디서 봤지?",
        `동쪽 작업대의 씨앗 봉투를 봐. 봉투마다 꽃이 몇 송이인지 세어서, 상자에 그려진 색 순서(${BOX_FLOWERS.map((c) => COLOR_NAME[c]).join(", ")})대로 숫자를 맞춰.`,
        `북쪽 도구 상자의 숫자를 ${[...boxCode()].join(" · ")} 로 맞추고 열기.`,
      ];
    if (!f.trowelTaken)
      return ["열린 도구 상자 안을 살펴봐.", "상자 안에 흙을 팔 수 있는 도구가 있어.", "북쪽의 열린 도구 상자를 눌러 꽃삽을 챙겨."];
    if (!f.dug)
      return [
        "꽃삽은 흙을 파는 도구야. 흙이 가득 든 게 있었지?",
        "동쪽 흙 자루 깊은 곳에 딱딱한 게 있어. 꽃삽으로 파 봐.",
        "꽃삽을 고르고 동쪽 흙 자루를 눌러.",
      ];
    if (!f.discOn)
      return [
        "꽃 단추는 어디선가 빠진 조각이야. 한가운데가 빈 게 있었지?",
        "남쪽 문의 꽃 모양 장치 한가운데가 비어 있어. 꽃 단추를 끼워봐.",
        "꽃 단추를 고르고 남쪽 문을 눌러.",
      ];
    return [
      "문의 장치와 활짝 핀 꽃, 모양이 똑같지 않아?",
      "활짝 핀 꽃과 똑같은 색으로 문의 꽃을 맞춰. 누를 때마다 빨강 → 노랑 → 파랑 → 하양 순으로 바뀌어.",
      "남쪽 문의 꽃을 바깥 파랑, 안쪽 하양, 한가운데 노랑으로 맞춰. (처음 빨강에서 바깥 2번, 안쪽 3번, 한가운데 1번 누르면 돼.)",
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 35,
    tagline: "햇살 가득한 유리 온실에 갇혔다",
  },
};
