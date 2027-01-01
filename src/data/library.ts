import { gift, giftNote } from "../engine/easy";
import type { Ctx, GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { prologue } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, books, candle, crescent, curtain, defs, dg, frame, glow, ground, hg, key, keyhole, knob, leaf, metal, metalV, moulding, nightSky, panelling, paper, pattern, pot, rng, rod, scribble, slab, table, tone, vg, wood } from "../engine/paint";
import { stampArt } from "./lighthouse";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림 속 새 순서 = 책 누르는 순서 */
export let BOOK_ORDER = ["blue", "yellow", "red", "green"];
/** 시계가 멈춘 시간 = 금고 비밀번호 */
export let CLOCK = { hour: 10, minute: 35 };
const safeCode = () => `${CLOCK.hour}${CLOCK.minute}`;

/** 다시 할 때 바뀌는 답 (0 = 처음 답). 시각은 두 자리 시·두 자리 분만 쓴다 */
const VERSIONS = [
  { books: ["blue", "yellow", "red", "green"], clock: { hour: 10, minute: 35 } },
  { books: ["green", "blue", "yellow", "red"], clock: { hour: 11, minute: 20 } },
  { books: ["yellow", "red", "green", "blue"], clock: { hour: 12, minute: 10 } },
];

export const COLORS: Record<string, { fill: string; name: string }> = {
  red: { fill: "#c0392b", name: "빨간" },
  green: { fill: "#2e8b57", name: "초록" },
  purple: { fill: "#7d3c98", name: "보라" },
  blue: { fill: "#2f6fb5", name: "파란" },
  yellow: { fill: "#e3b23c", name: "노란" },
};
/** 책장에 꽂힌 순서 (정답 순서와 다르게 섞여 있음, 보라는 함정) */
export const SHELF_BOOKS = ["red", "green", "purple", "blue", "yellow"];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string) =>
  `<svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const LOOK: Look = { light: "#fff0c8", lightPower: 0.4, edge: "#10343a", edgePower: 0.26, tagBg: "#1e130a", tagFg: "#f6e7cc", tagY: 26 };
const WOOD = "#96592e";
/** 벽 아래 나무 벽판과 천장 띠. 갈색 가구가 도드라지게 밝은 크림색 */
const CREAM = "#ecdcb9";
const GOLD = "#e0b354";
const dg2 = (c: string) => hg(tone(c, 0.12), tone(c, 0.3), tone(c, -0.12));

const n1 = (v: number) => +v.toFixed(1);
const C = (x: number, y: number, r: number, c: string, more = "") => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c}" ${more}/>`;
const L = (d: string, c: string, w = 3, more = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const star = (x: number, y: number, r: number, c: string, more = "") =>
  `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = (Math.PI / 5) * i - Math.PI / 2; const q = i % 2 ? r * 0.46 : r; return `${n1(x + Math.cos(a) * q)} ${n1(y + Math.sin(a) * q)}`; }).join("L")}Z" fill="${c}" ${more}/>`;

/** 꽃무늬 벽지 */
const daisy = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})">${Array.from({ length: 8 }, (_, k) => `<ellipse cy="-9" rx="2.9" ry="7" transform="rotate(${k * 45})"/>`).join("")}<circle r="3" fill="#c9913a"/></g>`;

function wall(label: string, inner: string) {
  const wallpaper = pattern("lbPaper", 100, 104, `<rect width="100" height="104" fill="#6cb9bb"/><rect width="50" height="104" fill="#5fadb1"/><path d="M0 0V104M50 0V104" stroke="#a4dbd6" stroke-width="1.6" opacity=".8"/><g fill="#f3dc9a" opacity=".95">${daisy(25, 26)}${daisy(75, 78)}</g><g stroke="#f3dc9a" stroke-width="1.6" fill="none" opacity=".75"><path d="M25 42q-7 8 0 16q7 -8 0 -16M75 94q-7 8 0 10M75 -2q7 4 0 8"/></g>`);
  return svg(`${sceneDefs("lb", LOOK)}
    <rect width="800" height="300" fill="${wallpaper}"/>
    ${panelling(296, 106, CREAM)}
    ${moulding(0, 22, CREAM)}
    ${boards(402, "#c4834f", 4)}
    ${objects("lb", inner)}${finish("lb", label, LOOK)}${defs()}`);
}

/* ───────────────────────── 벽에 건 그림 (3D 에서도 그대로 쓴다) ───────────────────────── */

/** 세계 지도 200×132. 먼바다의 작은 섬에 연필로 그린 별 */
export const mapArt = () => `<rect width="200" height="132" fill="${vg("#d6ecea", "#a8d3d8")}"/><path d="M0 33H200M0 66H200M0 99H200M40 0V132M80 0V132M120 0V132M160 0V132" stroke="#7db3ba" stroke-width=".8" opacity=".8"/>
  <g stroke="#7a5a2c" stroke-width="1.5" stroke-linejoin="round">${([["M10 26Q22 10 44 14Q62 10 64 24Q56 30 58 40Q48 44 46 56Q36 58 34 48Q20 46 16 38Q8 36 10 26Z", "#edd692"], ["M42 68Q56 62 62 74Q68 86 58 98Q54 114 46 118Q42 106 42 94Q34 82 42 68Z", "#bfd68c"], ["M90 20Q104 10 120 16Q128 26 120 34Q110 36 104 42Q90 40 90 20Z", "#f1bd8f"], ["M90 54Q106 46 120 54Q130 64 120 78Q116 96 106 100Q98 90 98 78Q86 70 90 54Z", "#edd692"], ["M132 20Q150 8 176 14Q194 20 188 36Q176 40 172 52Q160 58 152 48Q138 46 134 36Q128 28 132 20Z", "#bfd68c"], ["M168 92Q182 86 191 96Q192 108 180 112Q168 112 164 102Z", "#f1bd8f"]] as [string, string][]).map(([d, c]) => `<path d="${d}" fill="${dg(tone(c, 0.2), tone(c, -0.08))}"/>`).join("")}<path d="M138 90Q143 85 150 88Q153 94 146 96Q138 96 138 90Z" fill="#f7e6b0"/></g>
  ${L("M112 26Q136 44 142 78", "#a8604a", 1.6, 'stroke-dasharray="1 4"')}${star(145, 80, 6.5, "#fff3b8", 'stroke="#4a4a58" stroke-width="1.5"')}
  <g transform="translate(22 108)">${C(0, 0, 11, "#fbf3d8", 'stroke="#7a5a2c" stroke-width="1.3"')}<path d="M0 -10L2.600 0L0 10L-2.600 0ZM-10 0L0 -2.600L10 0L0 2.600Z" fill="#a8604a"/></g>`;

/** 밤기차 그림 160×120. 칸은 모두 같은 색 */
export function trainArt() {
  const r = rng(6);
  const sky = Array.from({ length: 26 }, () => C(4 + r() * 152, 4 + r() * 58, n1(0.6 + r() * 1.1), "#fff6d0")).join("");
  const puff = (x: number, y: number, k: number) => C(x, y, k, "#eef2ff", 'opacity=".85"');
  const car = (x: number) => `<rect x="${x}" y="70" width="33" height="19" rx="3" fill="${vg("#e0665a", "#a83a34")}" stroke="#4a1a20" stroke-width="1.5"/><rect x="${x - 1}" y="67" width="35" height="5" rx="2" fill="#7a2c30"/>${[4, 14, 24].map((k) => `<rect x="${x + k - 0.5}" y="75" width="6.500" height="7" rx="1.200" fill="#ffe48a"/>`).join("")}${[8, 25].map((k) => C(x + k, 90, 3.6, "#2a2438", 'stroke="#d9b25a" stroke-width="1.2"')).join("")}`;
  return `<rect width="160" height="120" fill="${vg("#1e2f6e", "#4562ae", "#93a0d6")}"/>${sky}${crescent(24, 24, 10)}<path d="M0 88Q40 66 84 84T160 74V120H0Z" fill="#34508e"/><path d="M0 96Q80 88 160 96V120H0Z" fill="${vg("#3f7a5c", "#2a5646")}"/>
    ${L("M0 95H160", "#c9b48a", 2)}${L("M4 98H156", "#6a5038", 3, 'stroke-dasharray="2 7"')}${car(12)}${car(48)}${car(84)}${L("M45 85H48M81 85H84M117 85H121", "#2a2438", 2.4)}
    <path d="M121 89V66H134V74H147Q152 80 152 89Z" fill="${vg("#4a5a8a", "#26305c")}" stroke="#141a3a" stroke-width="1.5"/><rect x="119" y="63" width="17" height="5" rx="2" fill="#141a3a"/><rect x="124" y="70" width="7" height="7" rx="1.200" fill="#ffe48a"/><path d="M140 74V62H146V74Z" fill="#141a3a"/>${C(127, 90, 4.2, "#2a2438", 'stroke="#d9b25a" stroke-width="1.3"')}${C(144, 90, 4.2, "#2a2438", 'stroke="#d9b25a" stroke-width="1.3"')}${glow(155, 82, 14, "#fff0a8", 0.9)}
    ${puff(140, 54, 4)}${puff(131, 48, 5.6)}${puff(119, 44, 7)}${puff(104, 42, 8)}
    <text x="80" y="114" font-size="11" font-weight="700" text-anchor="middle" fill="#fff3c8" font-family="sans-serif">꼭 타 볼 거야!</text>`;
}

/** 네잎클로버 둘을 나란히 눌러 붙인 그림 100×124 */
export function cloverArt() {
  const clover = (x: number, y: number, r: number, c: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${L("M0 2Q3 24 -4 42", tone(c, -0.3), 2.6)}${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a + 45})"><path d="M0 0Q-13 -8 -10 -18Q-6 -24 0 -18Q6 -24 10 -18Q13 -8 0 0Z" fill="${dg(tone(c, 0.3), tone(c, -0.12))}" stroke="${tone(c, -0.5)}" stroke-width="1.2"/><path d="M0 -3V-15" stroke="${tone(c, 0.5)}" stroke-width="1.2"/></g>`).join("")}</g>`;
  return `<rect width="100" height="124" fill="${vg("#fffaea", "#f3e6c4")}"/><rect x="7" y="7" width="86" height="110" fill="none" stroke="#d9c08a" stroke-width="1.6"/>${clover(32, 48, -8, "#5aa650")}${clover(68, 54, 9, "#4a9a5e")}<path d="M50 104Q42 98 45 94Q48 92 50 96Q52 92 55 94Q58 98 50 104Z" fill="#dd6a5e"/>`;
}

/** 언덕 위 저택 그림 160×112 */
export function mansionArt() {
  const tree = (x: number, y: number, k: number) => `<path d="M${x} ${y}v${-10 * k}" stroke="#6a4426" stroke-width="${3 * k}"/>${C(x, y - 18 * k, 10 * k, "#5fa455")}${C(x - 4 * k, y - 21 * k, 5 * k, "#86c472")}`;
  return `<rect width="160" height="112" fill="${vg("#86c9ec", "#d6eef2", "#fff0cc")}"/><path d="M14 26Q10 18 20 18Q24 10 33 15Q44 12 44 24Z" fill="#fff" opacity=".9"/><path d="M118 34Q116 27 124 27Q128 20 136 25Q146 24 145 34Z" fill="#fff" opacity=".9"/>
    <path d="M0 92Q40 66 84 74T160 84V112H0Z" fill="${vg("#a7d277", "#74ad55")}"/><path d="M78 112Q92 98 82 84" fill="none" stroke="#f0dcae" stroke-width="6" stroke-linecap="round"/>
    <g transform="translate(80 84) scale(.62)">${house()}</g>${tree(22, 92, 1)}${tree(136, 94, 1.1)}${tree(40, 86, 0.7)}<path d="M0 104Q60 92 160 104V112H0Z" fill="#63994a"/>`;
}
/** 저택 모양 (밑변 가운데가 원점, 폭 약 160, 키 약 130). 그림과 인형의 집이 같이 쓴다 */
function house(o: { dolls?: boolean } = {}) {
  const win = (x: number, y: number, w = 15, h = 19) => `<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="2" fill="${vg("#fff6c0", "#ffd45e")}" stroke="#4a3558" stroke-width="2"/><path d="M${x} ${y}v${h}M${x - w / 2} ${y + h / 2}h${w}" stroke="#b98a3a" stroke-width="1.4"/>`;
  const doll = (x: number, c: string, girl: boolean) => `<g transform="translate(${x} -34)">${girl ? C(-6.500, -6, 2.8, "#4a2f20") + C(6.500, -6, 2.8, "#4a2f20") : ""}${C(0, -6, 6.2, "#4a2f20")}${C(0, -4.500, 5.2, "#ffdcb8")}${C(-2, -4.500, 0.9, "#2a1a10")}${C(2, -4.500, 0.9, "#2a1a10")}<path d="M-6 6Q-6 0 0 0Q6 0 6 6Z" fill="${c}"/></g>`;
  return `<path d="M-74 0V-62H74V0Z" fill="${vg("#b7a0cc", "#8a72a6")}" stroke="#4a3558" stroke-width="2.4"/><path d="M-84 -60L-46 -92H46L84 -60Z" fill="${vg("#c2607a", "#8a3c5a")}" stroke="#4a2438" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M-22 -58V-108H22V-58Z" fill="${vg("#cbb6dc", "#a48cbe")}" stroke="#4a3558" stroke-width="2.4"/><path d="M-30 -106L0 -138L30 -106Z" fill="${vg("#cf6c86", "#96465f")}" stroke="#4a2438" stroke-width="2.4" stroke-linejoin="round"/>${win(0, -98, 18, 20)}
    ${[-52, 52].map((x) => win(x, -52)).join("")}${[-52, 52].map((x) => win(x, -26)).join("")}
    ${o.dolls ? `<rect x="-24" y="-56" width="48" height="28" rx="3" fill="${vg("#fff6c0", "#ffd45e")}" stroke="#4a3558" stroke-width="2"/>${doll(-10, "#f0b63a", false)}${doll(10, "#4a6cb4", true)}<rect x="-28" y="-31" width="56" height="5" rx="1.500" fill="#fff3dc" stroke="#4a3558" stroke-width="1.6"/>` : win(0, -52)}
    <path d="M-11 0V-17Q0 -28 11 -17V0Z" fill="${vg("#a8703e", "#7a4a26")}" stroke="#4a2c14" stroke-width="2"/>${C(6, -8, 1.6, GOLD)}<rect x="-80" y="-3" width="160" height="5" rx="1.500" fill="#e9dcc4" stroke="#4a3558" stroke-width="1.6"/>`;
}

/** 상장 120×92. 이름 자리에 H 한 글자 */
export const awardArt = () => `<rect width="120" height="92" fill="${dg("#fffcf0", "#f2e4bd")}"/><rect x="5" y="5" width="110" height="82" fill="none" stroke="${GOLD}" stroke-width="2.6"/><rect x="8.500" y="8.500" width="103" height="75" fill="none" stroke="${GOLD}" stroke-width=".9"/>
  <g font-family="sans-serif" text-anchor="middle" font-weight="800"><text x="60" y="27" font-size="15" fill="#8a2f2a">상 장</text><text x="60" y="44" font-size="11.500" fill="#4a3420">수수께끼 대장</text><text x="60" y="72" font-size="25" fill="#2c4684">H</text></g>${L("M22 52H42M78 52H98M22 60H38M82 60H98", "#b9a274", 1.6)}
  <path d="M94 74L88 90L95 86L99 91L101 76Z" fill="#c8423a"/>${Array.from({ length: 10 }, (_, k) => C(97 + Math.cos((k * Math.PI) / 5) * 7.5, 72 + Math.sin((k * Math.PI) / 5) * 7.5, 3.2, "#e05a4c")).join("")}${C(97, 72, 6.4, "#ffd768", 'stroke="#a8781e" stroke-width="1"')}`;

/** 접힌 사진 120×90. 손을 잡은 두 아이 가운데 한쪽이 접혀서 안 보인다 */
export const photoArt = () => `<rect width="120" height="90" fill="#fffaf0"/><rect x="6" y="6" width="108" height="78" fill="${vg("#f6dfae", "#e6bf86")}"/><path d="M6 66Q40 56 114 64V84H6Z" fill="#c99a62"/>${C(24, 22, 7, "#fff0c4")}
  <g transform="translate(50 76)">${L("M-5 -8V0M5 -8V0", "#6a4a34", 5)}<path d="M-11 -34Q0 -39 11 -34L15 -7H-15Z" fill="${vg("#f3c252", "#d99c2c")}"/>${L("M-10 -31L-19 -16", "#e0a838", 5)}${L("M10 -31L24 -19", "#e0a838", 5)}${C(0, -52, 14, "#5a3a26")}${C(0, -48, 12.5, "#ffdcb8")}<path d="M-12 -52Q-8 -62 0 -61Q9 -62 12 -52Q4 -56 0 -55Q-6 -56 -12 -52Z" fill="#5a3a26"/>${C(-4.5, -48, 1.6, "#3a2414")}${C(4.5, -48, 1.6, "#3a2414")}${L("M-4 -42Q0 -38 4 -42", "#b04a40", 1.7)}</g>
  ${L("M88 60L76 58", "#4a6cb4", 5.4)}${C(75, 57.5, 3.4, "#ffdcb8")}
  <path d="M84 0L120 0V90H78Z" fill="#a8895c" opacity=".35"/><path d="M88 2L118 8L114 86L82 88Z" fill="${hg("#d9c79c", "#f7ecd0", "#e9d9b2")}" stroke="#a88a58" stroke-width="1.4" stroke-linejoin="round"/>${L("M88 2L82 88", "#8a6c40", 1.6)}`;

/** 분필로 그린 칠판 그림 140×100. 손잡은 해님과 별님 */
export const chalkArt = () => `<rect width="140" height="100" fill="${dg("#4f8a70", "#35664f")}"/><path d="M8 88Q50 70 90 84T134 80M14 14q30 -8 60 0" stroke="#fff" stroke-width="7" opacity=".06" fill="none"/>
  <g stroke-linecap="round">${Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6; return `<path d="M${n1(42 + Math.cos(a) * 23)} ${n1(46 + Math.sin(a) * 23)}L${n1(42 + Math.cos(a) * 31)} ${n1(46 + Math.sin(a) * 31)}" stroke="#ffe27a" stroke-width="3.4"/>`; }).join("")}${C(42, 46, 18, "none", 'stroke="#ffe27a" stroke-width="3.6"')}${star(100, 44, 28, "none", 'stroke="#eaf4ff" stroke-width="3.6" stroke-linejoin="round"')}
  ${[[42, 44], [100, 45]].map(([x, y]) => `${C(x - 6, y - 2, 2, "#fff")}${C(x + 6, y - 2, 2, "#fff")}${L(`M${x - 6} ${y + 5}Q${x} ${y + 11} ${x + 6} ${y + 5}`, "#ffb3a6", 2.6)}`).join("")}
  ${L("M58 56Q68 68 78 58", "#fff", 3)}${L("M34 64L30 82M50 64L54 82M92 66L88 84M108 66L112 84", "#fff", 3)}${L("M10 85H130", "#bfe0a8", 2.6, 'stroke-dasharray="7 5"')}<path d="M69 34Q60 27 63 22Q67 19 69 25Q71 19 75 22Q78 27 69 34Z" fill="#ffb3a6"/></g>`;

/** 이 방에 오게 만든 초대장. 봉투 240×150. 등대 우표와 H 가 찍힌 빨간 봉인 */
export const inviteArt = () => `<rect x="4" y="6" width="234" height="142" rx="4" fill="#000" opacity=".25"/><rect x="1" y="1" width="234" height="142" rx="4" fill="${vg("#fff6e0", "#ecd9b0")}" stroke="#a88254" stroke-width="2.4"/>${L("M3 3L118 84L233 3", "#b8935e", 2.4)}${C(118, 82, 19, ball("#c0392b"), 'stroke="#6a1a14" stroke-width="1.4"')}<text x="118" y="90" font-size="22" font-weight="800" text-anchor="middle" fill="#ffe6c4" font-family="sans-serif">H</text>${stampArt(184, 12, 42)}${L("M20 112H84M20 124H70", "#8fa6c4", 2.4, 'opacity=".7"')}`;

/** 작은 그림을 (x, y, w, h) 자리에 액자째 건다 */
const hung = (art: string, vw: number, vh: number, x: number, y: number, w: number, t: number, c: string) => `<svg x="${x}" y="${y}" width="${w}" height="${n1((w * vh) / vw)}" viewBox="0 0 ${vw} ${vh}">${art}</svg>${frame(x, y, w, n1((w * vh) / vw), t, c)}`;

/** 장식용 책 (누르면 한마디). 정답 책과 헷갈리지 않게 차분한 색만 쓴다 */
const PLAIN = ["#7a4a2c", "#8e6238", "#5c4130", "#a27f4e", "#55624a", "#41586a", "#6b3a34", "#b39a6c"];
const plainBooks = (x0: number, x1: number, bottom: number, seed: number) =>
  `<g data-hotspot="plainBooks"><rect x="${x0}" y="${bottom - 72}" width="${x1 - x0}" height="72" fill="#000" opacity="0"/>${books(x0, x1, bottom, 50, 70, PLAIN, seed)}</g>`;

export function clockFace(cx: number, cy: number, r: number, hotspot = "") {
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 6 * Math.PI) / 180;
    const len = i % 15 === 0 ? r * 0.17 : i % 5 === 0 ? r * 0.1 : r * 0.045;
    const at = (d: number) => `${(cx + d * Math.sin(a)).toFixed(1)} ${(cy - d * Math.cos(a)).toFixed(1)}`;
    return `<path d="M${at(r * 0.92)}L${at(r * 0.92 - len)}" stroke="#3b2a1a" stroke-width="${i % 15 === 0 ? r * 0.045 : i % 5 === 0 ? r * 0.03 : r * 0.012}"/>`;
  }).join("");
  const hand = (deg: number, len: number, w: number) =>
    `<g transform="rotate(${deg} ${cx} ${cy})"><path d="M${cx - w * 0.6} ${cy + r * 0.12}L${cx - w} ${cy - len * 0.62}L${cx} ${cy - len}L${cx + w} ${cy - len * 0.62}L${cx + w * 0.6} ${cy + r * 0.12}Z" fill="#22160c"/><path d="M${cx} ${cy}V${cy - len * 0.94}" stroke="#7a5a3a" stroke-width="${w * 0.35}"/></g>`;
  const hourDeg = (CLOCK.hour % 12) * 30 + CLOCK.minute * 0.5;
  const minDeg = CLOCK.minute * 6;
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  return `<g ${attr}>
    <circle cx="${cx}" cy="${cy}" r="${r + 8}" fill="${vg("#d99a5a", "#8a4f24", "#5e3214")}" stroke="#2e1a0c" stroke-width="2.4"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="none" stroke="#e8b878" stroke-width="1.6" opacity=".7"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${vg("#fffaf0", "#f1e3c4")}" stroke="${"#c9983e"}" stroke-width="3"/>
    <path d="M${cx - r * 0.97} ${cy}A${r * 0.97} ${r * 0.97} 0 0 1 ${cx + r * 0.97} ${cy}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="4"/>
    ${ticks}${hand(hourDeg, r * 0.52, r * 0.055)}${hand(minDeg, r * 0.8, r * 0.036)}
    ${knob(cx, cy, r * 0.07)}
    <path d="M${cx - r * 0.72} ${cy - r * 0.42}Q${cx - r * 0.4} ${cy - r * 0.82} ${cx + r * 0.1} ${cy - r * 0.84}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${r * 0.07}" stroke-linecap="round"/>
  </g>`;
}

export function painting(x: number, y: number, w: number, h: number, hotspot = "") {
  const s = w / 280;
  const birds = BOOK_ORDER.map((c, i) => {
    const f = COLORS[c].fill;
    const line = `stroke="${tone(f, -0.6)}" stroke-width="1.6" stroke-linejoin="round"`;
    return `<g transform="translate(${x + w * (0.2 + i * 0.2)} ${y + h * 0.55}) scale(${s * 1.12})">
        <path d="M-12 -3L-30 -9L-26 5L-12 5Z" fill="${tone(f, -0.15)}" ${line}/>
        <path d="M-15 0Q-14 -13 2 -12Q4 -21 13 -20Q23 -19 21 -8Q20 12 0 13Q-14 12 -15 0Z" fill="${vg(tone(f, 0.28), f, tone(f, -0.18))}" ${line}/>
        <path d="M-9 -2Q0 -8 8 -1Q2 9 -7 6Z" fill="${tone(f, -0.22)}" ${line}/>
        <path d="M20 -13L30 -9L20 -6Z" fill="#f2a63a" stroke="#7a4a10" stroke-width="1.4"/><circle cx="14.5" cy="-12.5" r="2.4" fill="#1a1210"/><circle cx="15.3" cy="-13.3" r=".9" fill="#fff"/>
        <path d="M-3 13v5M4 13v5" stroke="#7a4a10" stroke-width="2"/>
      </g>`;
  }).join("");
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  const cloud = (cx: number, cy: number, k: number) => `<path transform="translate(${cx} ${cy}) scale(${k * s})" d="M-26 8Q-34 -4 -20 -6Q-16 -18 -2 -13Q10 -20 16 -8Q32 -8 28 8Z" fill="#fff" opacity=".85"/>`;
  return `<g ${attr}>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#8fc8ec", "#cfe9f5", "#eef6e4")}"/>
    ${cloud(x + w * 0.18, y + h * 0.18, 1)}${cloud(x + w * 0.62, y + h * 0.13, 0.8)}${cloud(x + w * 0.87, y + h * 0.25, 0.6)}
    <path d="M${x} ${y + h * 0.78}Q${x + w * 0.3} ${y + h * 0.66} ${x + w * 0.58} ${y + h * 0.76}T${x + w} ${y + h * 0.72}V${y + h}H${x}Z" fill="${vg("#a9cf82", "#7fae5c")}"/>
    <path d="M${x} ${y + h * 0.9}Q${x + w * 0.4} ${y + h * 0.8} ${x + w} ${y + h * 0.89}V${y + h}H${x}Z" fill="#6b9b4c"/>
    <path d="M${x + 4} ${y + h * 0.655}Q${x + w / 2} ${y + h * 0.61} ${x + w - 4} ${y + h * 0.67}" stroke="#4a3018" stroke-width="${w / 42}" fill="none" stroke-linecap="round"/><path d="M${x + 6} ${y + h * 0.648}Q${x + w / 2} ${y + h * 0.603} ${x + w - 8} ${y + h * 0.662}" stroke="#9a7048" stroke-width="${w / 130}" fill="none"/>
    ${birds}
    <path d="M${x + w * 0.06} ${y + h}L${x + w * 0.3} ${y}H${x + w * 0.42}L${x + w * 0.18} ${y + h}Z" fill="#fff" opacity=".12"/>
    ${frame(x, y, w, h, 12, "#cf9a3a")}
  </g>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

/** 눕힌 책 한 권 */
const flatBook = (x: number, y: number, w: number, h: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${vg(tone(c, 0.3), c, tone(c, -0.25))}" stroke="${tone(c, -0.6)}" stroke-width="1.3"/><path d="M${x + 6} ${y + 1}v${h - 2}M${x + w - 7} ${y + 1}v${h - 2}" stroke="#f0d79a" stroke-width="1.8"/>`;

/** 책을 쌓아 둔 발판. cx = 가운데 */
function bookSteps(cx: number) {
  const x = (v: number) => cx + v;
  const rail = (k: number) => `<path d="M${x(k * 47)} 402L${x(k * 30)} 296H${x(k * 22)}L${x(k * 37)} 402Z" fill="${hg(tone(WOOD, 0.1), tone(WOOD, 0.34), tone(WOOD, -0.1))}" stroke="${tone(WOOD, -0.66)}" stroke-width="1.8" stroke-linejoin="round"/>`;
  return `<g data-hotspot="steps">${ground(cx, 402, 62)}<rect x="${x(-48)}" y="240" width="96" height="162" fill="transparent"/>
    ${L(`M${x(-26)} 300L${x(-32)} 398M${x(26)} 300L${x(32)} 398`, tone(WOOD, -0.45), 6)}
    ${rail(-1)}${rail(1)}
    ${flatBook(x(-28), 355, 44, 11, "#6b3a34")}${flatBook(x(-24), 345, 38, 10, "#a27f4e")}
    ${flatBook(x(-22), 321, 40, 11, "#41586a")}
    ${[[-42, 366, 84], [-37, 332, 74], [-32, 294, 64]].map(([a, y, w]) => wood(x(a), y, w, 9, tone(WOOD, 0.14), { r: 2, gloss: 0.5 })).join("")}
    ${flatBook(x(-25), 281, 50, 13, "#55624a")}${flatBook(x(-21), 269, 44, 12, "#8e6238")}
    <path d="M${x(-29)} 266Q${x(-14)} 256 ${cx} 264Q${x(14)} 256 ${x(29)} 266L${x(26)} 250Q${x(14)} 241 ${cx} 249Q${x(-14)} 241 ${x(-26)} 250Z" fill="${vg("#fffaf0", "#eadcb8")}" stroke="#7a5a34" stroke-width="1.6" stroke-linejoin="round"/>${L(`M${cx} 249V264`, "#b99c6c", 1.6)}${L(`M${x(-21)} 254Q${x(-13)} 250 ${x(-5)} 254M${x(-22)} 259Q${x(-13)} 255 ${x(-5)} 259`, "#a8926a", 1.3)}${L(`M${x(8)} 251L${x(18)} 259M${x(18)} 250L${x(8)} 260`, "#d0443c", 2.4)}
  </g>`;
}

/** 키다리 등 */
const tallLamp = (cx: number) => `<g data-hotspot="floorLamp">${ground(cx, 402, 34, 7)}<rect x="${cx - 32}" y="164" width="64" height="238" fill="transparent"/>${glow(cx, 204, 96, "#ffe2a0", 0.75)}
  <path d="M${cx - 24} 401Q${cx - 22} 391 ${cx - 5} 389H${cx + 5}Q${cx + 22} 391 ${cx + 24} 401Z" fill="${metal(GOLD)}" stroke="#5a3c10" stroke-width="1.7"/><rect x="${cx - 3}" y="212" width="6" height="178" fill="${metal(GOLD)}" stroke="#5a3c10" stroke-width="1.3"/>${knob(cx, 300, 5.5)}${knob(cx, 384, 6)}
  <path d="M${cx - 33} 216L${cx - 18} 168H${cx + 18}L${cx + 33} 216Z" fill="${vg("#fff6da", "#ffe6a4", "#f6c768")}" stroke="#9a6a24" stroke-width="2"/><path d="M${cx - 20} 214L${cx - 11} 170M${cx} 214V170M${cx + 20} 214L${cx + 11} 170" stroke="#d9a650" stroke-width="1.3" opacity=".7"/><path d="M${cx - 34} 216H${cx + 34}" stroke="#9a6a24" stroke-width="4" stroke-linecap="round"/>${L(`M${cx + 16} 218v16`, GOLD, 1.7)}${knob(cx + 16, 236, 3.2)}</g>`;

function northScene(s: GameState) {
  const pressed = s.inputs.books ?? [];
  const open = !!s.flags.compartmentOpen;
  const clueBooks = SHELF_BOOKS.map((c, i) => {
    const x = 262 + i * 40;
    const isPressed = open || pressed.includes(c);
    const f = COLORS[c].fill;
    return `<g data-hotspot="book" data-color="${c}" transform="translate(0 ${isPressed ? 6 : 0})" opacity="${isPressed ? 0.62 : 1}">
      <rect x="${x}" y="166" width="36" height="74" rx="2.5" fill="${hg(tone(f, -0.24), tone(f, 0.34), tone(f, 0.04), tone(f, -0.34))}" stroke="${tone(f, -0.66)}" stroke-width="2"/>
      <path d="M${x + 1} 179h34M${x + 1} 184h34M${x + 1} 222h34M${x + 1} 227h34" stroke="#f8e0a0" stroke-width="2.2"/>
      <rect x="${x + 8}" y="194" width="20" height="18" rx="2" fill="#f8e6b8" stroke="${tone(f, -0.5)}" stroke-width="1.2"/><path d="M${x + 12} 200h12M${x + 13} 206h10" stroke="${tone(f, -0.3)}" stroke-width="1.6"/>
    </g>`;
  }).join("");

  const compartment = open
    ? `<g data-hotspot="compartment">
        <rect x="235" y="340" width="330" height="50" fill="#000" opacity="0"/>
        <rect x="340" y="342" width="120" height="46" fill="${vg("#0e0703", "#3a2412")}" stroke="#1c0e06" stroke-width="2"/><path d="M340 388L352 376H448L460 388Z" fill="#5e3a1e"/>
        ${s.flags.keyTaken ? "" : `${glow(400, 366, 56, "#ffe9b0")}${key(400, 366, 0.72, "#d3dae8")}`}
        ${wood(334, 384, 132, 8, WOOD)}
      </g>`
    : `<g data-hotspot="compartment"><rect x="235" y="340" width="330" height="50" fill="#000" opacity="0"/>${bevel(341, 343, 118, 45, WOOD, 6)}${knob(400, 365, 4.5)}</g>`;
  const post = (x: number) => `${wood(x, 74, 18, 318, WOOD, { dir: "v" })}<path d="M${x + 6} 88V330M${x + 12} 88V330" stroke="#000" stroke-opacity=".3" stroke-width="2"/>${wood(x - 3, 334, 24, 62, WOOD, { dir: "v" })}`;
  const shelf = (y: number) => `<rect x="235" y="${y + 10}" width="330" height="12" fill="#000" opacity=".35"/>${wood(235, y, 330, 11, tone(WOOD, 0.1), { r: 0, gloss: 0.5 })}`;

  return wall("북쪽 · 책장", `
    ${ground(400, 402, 220, 12)}
    <rect x="232" y="70" width="336" height="324" fill="${vg("#3a2212", "#5a381e")}"/>
    <path d="M298 75V330M364 75V330M436 75V330M502 75V330" stroke="#1c0e05" stroke-width="2" opacity=".5"/>
    <rect x="232" y="72" width="336" height="16" fill="#000" opacity=".35"/>
    ${plainBooks(240, 560, 150, 1)}
    ${plainBooks(240, 260, 240, 3)}
    ${plainBooks(464, 560, 240, 5)}
    ${plainBooks(240, 560, 330, 9)}
    ${shelf(150)}${shelf(240)}${shelf(330)}
    ${clueBooks}
    ${bevel(236, 343, 102, 45, WOOD, 6)}${bevel(462, 343, 102, 45, WOOD, 6)}
    ${compartment}
    ${post(218)}${post(564)}
    <path d="M206 44H594L584 66Q582 74 572 76H228Q218 74 216 66Z" fill="${vg(tone(WOOD, 0.36), WOOD, tone(WOOD, -0.3))}" stroke="${tone(WOOD, -0.66)}" stroke-width="2"/><path d="M210 52H590M216 62H584" stroke="#000" stroke-opacity=".25" stroke-width="2"/><path d="M208 47H592" stroke="#fff" stroke-opacity=".4" stroke-width="2"/>
    ${wood(212, 390, 376, 12, tone(WOOD, -0.12))}
    <g data-hotspot="plant">
      ${ground(120, 402, 56)}
      ${[[-64, 92, 0.24], [58, 96, 0.24], [-38, 112, 0.26], [36, 108, 0.26], [-14, 122, 0.24], [14, 116, 0.24], [-80, 66, 0.26], [76, 70, 0.26], [0, 92, 0.3]].map(([d, l, f], i) => `<path d="M120 346Q${120 + d * 0.2} 320 ${120 + Math.sin((d * Math.PI) / 180) * l * 0.35} ${346 - Math.cos((d * Math.PI) / 180) * l * 0.4}" stroke="#3f7a34" stroke-width="3" fill="none"/>${leaf(120 + Math.sin((d * Math.PI) / 180) * l * 0.3, 346 - Math.cos((d * Math.PI) / 180) * l * 0.36, l * 0.78, d * 1.12, i % 2 ? "#4f9a42" : "#66b04e", f, d > 0 ? 0.08 : -0.08)}`).join("")}
      ${pot(120, 400, 70, 60)}
    </g>
    <g data-hotspot="map">${hung(mapArt(), 200, 132, 622, 58, 122, 8, "#b5763c")}</g>
    ${bookSteps(652)}
    ${tallLamp(750)}
  `);
}

/** 아이 키만 한 칠판 */
function chalkEasel(cx: number) {
  const leg = (d: string, c: string) => `${L(d, tone(c, -0.6), 10)}${L(d, c, 6.5)}`;
  return `<g data-hotspot="chalkboard">${ground(cx, 402, 58)}${leg(`M${cx - 4} 250L${cx + 4} 392`, tone(WOOD, -0.25))}${leg(`M${cx - 12} 246L${cx - 46} 399`, tone(WOOD, 0.12))}${leg(`M${cx + 12} 246L${cx + 46} 399`, tone(WOOD, 0.12))}
    <svg x="${cx - 52}" y="264" width="104" height="74.300" viewBox="0 0 140 100">${chalkArt()}</svg>${frame(cx - 52, 264, 104, 74.3, 7, tone(WOOD, 0.2))}
    ${wood(cx - 62, 344, 124, 9, tone(WOOD, 0.2), { r: 2, gloss: 0.5 })}<path d="M${cx - 44} 342h16M${cx - 20} 342h12" stroke="#fffaf0" stroke-width="5" stroke-linecap="round"/><path d="M${cx + 2} 342h13" stroke="#ffd96a" stroke-width="5" stroke-linecap="round"/><rect x="${cx + 26}" y="334" width="24" height="10" rx="2" fill="${vg("#d9b98a", "#8a6238")}" stroke="#4a3018" stroke-width="1.3"/></g>`;
}

function eastScene(s: GameState) {
  const drawer = s.flags.drawerOpen
    ? `<g data-hotspot="drawer">
        <rect x="430" y="300" width="170" height="48" fill="${vg("#120904", "#3a2412")}" stroke="#1c0e06" stroke-width="2"/>
        <path d="M430 348L418 338V348ZM600 348L612 338V348Z" fill="#3a2412"/>
        ${s.flags.magnifierTaken ? "" : `${glow(515, 326, 40)}<text x="515" y="340" font-size="27" text-anchor="middle">🔍</text>`}
        ${wood(416, 340, 198, 24, WOOD, { r: 3, gloss: 0.5 })}${knob(515, 352, 5)}
      </g>`
    : `<g data-hotspot="drawer">${bevel(430, 303, 170, 42, WOOD, 6)}${keyhole(515, 324, 0.95)}</g>`;

  const steel = "#8b979c";
  const rivets = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.2" fill="${tone(steel, 0.5)}" stroke="#2a3136" stroke-width=".8"/>`).join("");
  const safe = s.flags.safeOpen
    ? `<g data-hotspot="safe">
        ${ground(240, 401, 120)}
        ${slab(190, 318, 142, 82, steel, { r: 4 })}
        <rect x="201" y="329" width="120" height="60" rx="2" fill="${vg("#10161a", "#39444a")}" stroke="#1c2226" stroke-width="2"/><path d="M201 389L212 378H310L321 389Z" fill="#56636a"/>
        ${s.flags.brassKeyTaken ? "" : `${glow(260, 362, 46)}<text x="260" y="374" font-size="30" text-anchor="middle">🔑</text>`}
        <path d="M190 320L120 312V408L190 400Z" fill="${hg(tone(steel, -0.12), tone(steel, 0.2))}" stroke="#22292d" stroke-width="2.4"/><path d="M180 330L132 325V394L180 390Z" fill="none" stroke="#4a555b" stroke-width="2.4"/><circle cx="146" cy="360" r="9" fill="${metal("#aab4b8")}" stroke="#22292d" stroke-width="1.6"/>
      </g>`
    : `<g data-hotspot="safe">
        ${ground(262, 401, 90)}
        ${slab(190, 318, 142, 82, steel, { r: 4 })}
        <rect x="198" y="326" width="126" height="66" rx="3" fill="${dg2(steel)}" stroke="#2a3136" stroke-width="2"/><path d="M200 390V328H322" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.6"/>
        ${rivets(203, 331, 116, 56)}
        <path d="M194 338v12M194 370v12" stroke="#2a3136" stroke-width="7"/><path d="M194 338v12M194 370v12" stroke="${tone(steel, 0.3)}" stroke-width="4"/>
        <rect x="209" y="336" width="50" height="24" rx="3" fill="#0f2016" stroke="#22292d" stroke-width="2"/><text x="234" y="353" fill="#86ffab" font-size="15" text-anchor="middle" font-weight="bold">----</text>
        <circle cx="292" cy="361" r="19" fill="${metal("#b9c2c5")}" stroke="#22292d" stroke-width="2"/>${Array.from({ length: 12 }, (_, k) => `<path d="M292 344v4" stroke="#22292d" stroke-width="1.6" transform="rotate(${k * 30} 292 361)"/>`).join("")}<circle cx="292" cy="361" r="10" fill="${metalV("#8b979c")}" stroke="#22292d" stroke-width="1.6"/><path d="M292 353v9" stroke="#22292d" stroke-width="3" stroke-linecap="round"/>
      </g>`;

  return wall("동쪽 · 책상", `
    <g data-hotspot="trainPic">${hung(trainArt(), 160, 120, 52, 80, 126, 9, "#b5763c")}</g>
    <g data-hotspot="cloverPic">${hung(cloverArt(), 100, 124, 698, 84, 66, 8, "#cf9a3a")}</g>
    <g data-hotspot="dollhouse">${table(12, 330, 116, 402, tone(WOOD, 0.1), { depth: 8, thick: 9, leg: 11, apron: 12, inset: 8 })}<g transform="translate(70 326) scale(.66 .74)">${house({ dolls: true })}</g></g>
    ${chalkEasel(731)}
    <g data-hotspot="window">
      ${nightSky(302, 62, 196, 146)}${crescent(450, 98, 17)}
      <path d="M306 206L352 64H380L334 206Z" fill="#fff" opacity=".1"/>
      ${wood(396, 60, 9, 150, "#a5683a", { dir: "v", line: 1.4 })}${wood(300, 131, 200, 9, "#a5683a", { line: 1.4 })}
      ${frame(302, 62, 196, 146, 13, "#a5683a")}
      ${wood(278, 218, 244, 12, "#a5683a", { r: 3, gloss: 0.5 })}
      ${rod(246, 554, 40)}
      ${curtain(252, 44, 48, 186, "#b8323c", -1)}${curtain(500, 44, 48, 186, "#b8323c", 1)}
    </g>
    ${table(140, 282, 520, 402, WOOD, { depth: 15, thick: 20, leg: 20, apron: 30, top: "#3f7a58" })}
    ${drawer}
    ${safe}
    <g data-hotspot="letter" transform="rotate(-8 250 265)">${paper(213, 246, 74, 42)}${scribble(221, 256, 56, 4, 8)}<path d="M213 246L250 262L287 246" fill="none" stroke="#c9b48a" stroke-width="1.4"/></g>
    <g data-hotspot="lamp"><rect x="546" y="158" width="78" height="124" fill="transparent"/>
      ${glow(585, 196, 120, "#ffd27a", 0.7)}
      <path d="M560 280Q560 268 578 267H592Q610 268 610 280Z" fill="${metal("#d9a441")}" stroke="#5a3c10" stroke-width="1.8"/><path d="M582 268Q576 250 582 238Q590 226 583 206H588Q594 226 588 238Q594 250 589 268Z" fill="${metal("#d9a441")}" stroke="#5a3c10" stroke-width="1.6"/>
      <path d="M550 208L568 162H602L620 208Z" fill="${vg("#ffe9b0", "#ffcf6e", "#f3ac44")}" stroke="#8a5a1a" stroke-width="2"/><path d="M563 206L576 163M585 207V163M607 206L594 163" stroke="#c98a34" stroke-width="1.4" opacity=".7"/><path d="M549 208H621" stroke="#8a5a1a" stroke-width="4" stroke-linecap="round"/><path d="M556 230v-22" stroke="#d9a441" stroke-width="1.6"/>${knob(556, 232, 3)}
    </g>
  `);
}

/** 문 옆 벽등 */
const wallLight = (cx: number) => `<g data-hotspot="wallLight"><rect x="${cx - 22}" y="136" width="44" height="82" fill="transparent"/>${glow(cx, 162, 62, "#ffe2a0", 0.8)}<path d="M${cx - 9} 186Q${cx} 178 ${cx + 9} 186V206Q${cx} 218 ${cx - 9} 206Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>${L(`M${cx} 198V178`, "#5a3e12", 6)}${L(`M${cx} 198V178`, GOLD, 3)}<path d="M${cx - 11} 180H${cx + 11}L${cx + 7} 186H${cx - 7}Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/><path d="M${cx - 12} 179Q${cx - 18} 158 ${cx - 9} 145Q${cx} 140 ${cx + 9} 145Q${cx + 18} 158 ${cx + 12} 179Z" fill="${vg("#fffbe6", "#ffe49a", "#ffcf6e")}" stroke="#b9863a" stroke-width="1.7"/></g>`;

/** 우산꽂이. 어른 우산 하나와 아이 우산 둘 */
function umbrellaStand(cx: number) {
  const shut = (x: number, top: number, c: string, lean: number, deco: string) => `<g transform="translate(${x} 388) rotate(${lean})">${L(`M0 ${top}V${top - 16}Q0 ${top - 28} 9 ${top - 27}Q17 ${top - 25} 14 ${top - 15}`, "#4a2c14", 6)}${L(`M0 ${top}V${top - 16}Q0 ${top - 28} 9 ${top - 27}Q17 ${top - 25} 14 ${top - 15}`, "#b5763c", 3.2)}<path d="M-4 ${top - 2}H4L11 ${top + 56}L4 -6H-4L-11 ${top + 56}Z" fill="${hg(tone(c, -0.25), tone(c, 0.3), tone(c, -0.3))}" stroke="${tone(c, -0.62)}" stroke-width="1.7" stroke-linejoin="round"/>${L(`M0 ${top}V-6`, tone(c, -0.35), 1.5)}${deco}</g>`;
  return `<g data-hotspot="umbrella">${ground(cx, 402, 38)}<rect x="${cx - 34}" y="262" width="68" height="140" fill="transparent"/>${shut(cx - 2, -108, "#4a5a68", -4, "")}${shut(cx - 13, -80, "#f0b63a", -10, C(0, -44, 4.5, "#fff3c0"))}${shut(cx + 13, -80, "#4a6cb4", 10, star(0, -44, 5.5, "#ffe9a0"))}
    <path d="M${cx - 27} 350H${cx + 27}L${cx + 22} 401H${cx - 22}Z" fill="${hg("#c9a06a", "#f0d6a4", "#a87a42")}" stroke="#5a3c18" stroke-width="2"/><path d="M${cx - 25} 364H${cx + 25}M${cx - 24} 376H${cx + 24}M${cx - 23} 388H${cx + 23}" stroke="#8a5f2e" stroke-width="2" opacity=".7"/><rect x="${cx - 30}" y="345" width="60" height="8" rx="4" fill="${vg("#f0d6a4", "#b98a4e")}" stroke="#5a3c18" stroke-width="1.8"/></g>`;
}

/** 작은 탁자 위의 찻잔과 초대장 */
const teaTable = (cx: number) => `<g data-hotspot="tea">${ground(cx, 402, 40)}${wood(cx - 5, 338, 10, 52, WOOD, { dir: "v" })}<path d="M${cx - 4} 380Q${cx - 26} 384 ${cx - 30} 401H${cx - 21}Q${cx - 16} 392 ${cx} 391Q${cx + 16} 392 ${cx + 21} 401H${cx + 30}Q${cx + 26} 384 ${cx + 4} 380Z" fill="${vg(tone(WOOD, 0.2), tone(WOOD, -0.2))}" stroke="${tone(WOOD, -0.66)}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${cx - 34} 322H${cx + 34}L${cx + 40} 332H${cx - 40}Z" fill="${tone(WOOD, 0.34)}" stroke="${tone(WOOD, -0.66)}" stroke-width="1.6"/>${wood(cx - 40, 331, 80, 9, tone(WOOD, 0.1), { r: 3, gloss: 0.5 })}</g>
  <g data-hotspot="invite"><rect x="${cx - 6}" y="286" width="48" height="42" fill="transparent"/><g transform="rotate(5 ${cx + 17} 310)"><svg x="${cx - 5}" y="294" width="46" height="29" viewBox="0 0 240 150">${inviteArt()}</svg></g></g>
  <g data-hotspot="tea"><rect x="${cx - 42}" y="280" width="36" height="48" fill="transparent"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"><path d="M${cx - 28} 302q-5 -6 0 -12t0 -11M${cx - 19} 302q-5 -6 0 -12t0 -11"/></g><ellipse cx="${cx - 23}" cy="327" rx="18" ry="4" fill="${vg("#fffdf6", "#dfe9e6")}" stroke="#7a8a8a" stroke-width="1.3"/><path d="M${cx - 34} 306H${cx - 12}Q${cx - 12} 325 ${cx - 23} 325Q${cx - 34} 325 ${cx - 34} 306Z" fill="${hg("#dfe9e6", "#fffdf6", "#d3e0dd")}" stroke="#6a7a7a" stroke-width="1.5"/><ellipse cx="${cx - 23}" cy="306" rx="11" ry="2.800" fill="#b5703a" stroke="#6a7a7a" stroke-width="1.3"/>${L(`M${cx - 35} 311q-8 0 -6 7q2 5 9 2`, "#6a7a7a", 4)}${L(`M${cx - 35} 311q-8 0 -6 7q2 5 9 2`, "#fffdf6", 2)}<path d="M${cx - 31} 316h16" stroke="#e0665a" stroke-width="2.4"/></g>`;

/** 푹신한 안락의자 */
function armchair(cx: number) {
  const c = "#d86a5e";
  const line = `stroke="${tone(c, -0.62)}" stroke-width="2.2" stroke-linejoin="round"`;
  const x = (v: number) => cx + v;
  return `<g data-hotspot="armchair">${ground(cx, 402, 92)}
    ${[-58, 58].map((k) => `<path d="M${x(k - 7)} 384H${x(k + 7)}L${x(k + 4)} 402H${x(k - 4)}Z" fill="${vg(tone(WOOD, 0.2), tone(WOOD, -0.3))}" stroke="${tone(WOOD, -0.66)}" stroke-width="1.6"/>`).join("")}
    <path d="M${x(-56)} 372V262Q${x(-58)} 214 ${x(-22)} 212Q${cx} 204 ${x(22)} 212Q${x(58)} 214 ${x(56)} 262V372Z" fill="${vg(tone(c, 0.2), c, tone(c, -0.2))}" ${line}/>
    <path d="M${x(-42)} 334V266Q${x(-44)} 228 ${x(-16)} 226Q${cx} 220 ${x(16)} 226Q${x(44)} 228 ${x(42)} 266V334Z" fill="${vg(tone(c, 0.32), tone(c, 0.06))}" stroke="${tone(c, -0.4)}" stroke-width="1.6"/>
    ${[[-20, 254], [0, 250], [20, 254], [-11, 280], [11, 280]].map(([a, y]) => `${L(`M${x(a - 9)} ${y - 9}L${x(a)} ${y}L${x(a + 9)} ${y - 9}`, tone(c, -0.2), 1.5, 'opacity=".6"')}${C(x(a), y, 3, tone(c, -0.3))}`).join("")}
    <path d="M${x(-58)} 388V352H${x(58)}V388Q${cx} 394 ${x(-58)} 388Z" fill="${vg(c, tone(c, -0.28))}" ${line}/>
    <path d="M${x(-46)} 354Q${x(-52)} 334 ${x(-38)} 332Q${cx} 326 ${x(38)} 332Q${x(52)} 334 ${x(46)} 354Q${cx} 360 ${x(-46)} 354Z" fill="${vg(tone(c, 0.42), tone(c, 0.02))}" ${line}/>
    <g transform="rotate(-9 ${x(14)} 316)"><rect x="${x(-6)}" y="296" width="42" height="40" rx="9" fill="${vg("#fbe7b4", "#e9bf62")}" stroke="#7a5410" stroke-width="1.9"/><path d="M${x(-2)} 308H${x(32)}M${x(-2)} 323H${x(32)}" stroke="#fffaf0" stroke-width="3.6" opacity=".85"/></g>
    ${[-1, 1].map((k) => `<path d="M${x(k * 46)} 388V322Q${x(k * 44)} 304 ${x(k * 62)} 303Q${x(k * 80)} 304 ${x(k * 78)} 322V386Q${x(k * 62)} 392 ${x(k * 46)} 388Z" fill="${vg(tone(c, 0.3), c, tone(c, -0.24))}" ${line}/>${C(x(k * 62), 320, 10, tone(c, 0.14), `stroke="${tone(c, -0.45)}" stroke-width="1.6"`)}${C(x(k * 62), 320, 3.4, tone(c, -0.25))}`).join("")}
  </g>`;
}

function southScene(s: GameState) {
  const door = s.flags.doorOpen
    ? `<ellipse class="door-glow" cx="400" cy="420" rx="170" ry="40" fill="#fff1c2"/>
       <rect x="320" y="110" width="160" height="290" fill="${vg("#fffdf0", "#ffeeb8", "#ffe098")}"/>
       <path d="M320 110L372 130V382L320 402Z" fill="${hg(tone(WOOD, -0.3), WOOD)}" stroke="${tone(WOOD, -0.66)}" stroke-width="2"/><path d="M330 134L362 146V236L330 232ZM330 262L362 262V356L330 372Z" fill="none" stroke="${tone(WOOD, -0.5)}" stroke-width="2.4"/>`
    : `${wood(320, 110, 160, 292, tone(WOOD, 0.1), { dir: "v", r: 0 })}
       ${bevel(338, 128, 56, 108, tone(WOOD, 0.14), 7)}${bevel(406, 128, 56, 108, tone(WOOD, 0.14), 7)}
       ${bevel(338, 272, 56, 112, tone(WOOD, 0.14), 7)}${bevel(406, 272, 56, 112, tone(WOOD, 0.14), 7)}
       <rect x="446" y="238" width="22" height="52" rx="4" fill="${metal("#e0b354")}" stroke="#5a3e12" stroke-width="1.6"/>${knob(457, 252, 8)}<circle cx="457" cy="272" r="3.4" fill="#1a0f08"/><path d="M455 272h4l1.4 10h-6.8Z" fill="#1a0f08"/>
       ${[150, 340].map((y) => `<rect x="316" y="${y}" width="9" height="26" rx="2" fill="${metalV("#d9a94a")}" stroke="#5a3e12" stroke-width="1.2"/>`).join("")}`;
  return wall("남쪽 · 출입문", `
    <g data-hotspot="mirror"><ellipse cx="53" cy="140" rx="33" ry="45" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/><ellipse cx="53" cy="140" rx="26" ry="38" fill="${dg("#f4fbfb", "#a9d3d8", "#dff1f0")}" stroke="#8a6420" stroke-width="2"/><path d="M38 160L62 110M48 166L72 122" stroke="#fff" stroke-width="5" opacity=".6" stroke-linecap="round"/>${knob(53, 92, 6)}</g>
    <g data-hotspot="mansionPic">${hung(mansionArt(), 160, 112, 634, 66, 122, 9, "#cf9a3a")}</g>
    ${wallLight(268)}${wallLight(532)}
    ${umbrellaStand(48)}
    ${teaTable(552)}
    ${armchair(692)}
    ${ground(400, 402, 130)}
    ${wood(302, 104, 18, 298, WOOD, { dir: "v", r: 0 })}${wood(480, 104, 18, 298, WOOD, { dir: "v", r: 0 })}
    ${wood(302, 92, 196, 18, WOOD, { r: 0 })}
    <path d="M292 78H508L500 94H300Z" fill="${vg(tone(WOOD, 0.36), WOOD, tone(WOOD, -0.28))}" stroke="${tone(WOOD, -0.66)}" stroke-width="2"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="coatRack">
      ${ground(154, 402, 46, 8)}
      <path d="M122 400Q124 390 146 388H162Q184 390 186 400Z" fill="${vg(tone(WOOD, 0.2), tone(WOOD, -0.3))}" stroke="${tone(WOOD, -0.66)}" stroke-width="2"/>
      <rect x="149" y="146" width="10" height="244" rx="4" fill="${metal("#a5683a")}" stroke="${tone(WOOD, -0.66)}" stroke-width="1.6"/>
      ${knob(154, 142, 7, "#a5683a")}
      ${[-1, 1].map((k) => `<path d="M154 172Q${154 + k * 20} 176 ${154 + k * 28} 158" fill="none" stroke="#5a3e12" stroke-width="6.5" stroke-linecap="round"/><path d="M154 172Q${154 + k * 20} 176 ${154 + k * 28} 158" fill="none" stroke="#e0b354" stroke-width="3.6" stroke-linecap="round"/>${knob(154 + k * 28, 156, 4)}`).join("")}
      <path d="M136 178Q126 182 121 196L108 282Q116 290 126 286L128 316Q154 326 182 316L184 286Q194 290 202 282L188 196Q183 182 172 178Q154 192 136 178Z" fill="${hg("#8a262c", "#c8424a", "#a02d35", "#701c22")}" stroke="#3a0c10" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M128 284L131 210M182 284L178 210" stroke="#5e1419" stroke-width="2.4" fill="none"/><path d="M154 190V321" stroke="#4a1014" stroke-width="2"/><path d="M136 178L148 214L154 196L161 214L172 178" fill="#a8323a" stroke="#3a0c10" stroke-width="1.8" stroke-linejoin="round"/>
      ${[226, 250, 274, 298].map((y) => knob(160, y, 3)).join("")}<path d="M136 264h12M162 264h14" stroke="#4a1014" stroke-width="2.4"/>
    </g>
    <g data-hotspot="rug">
      <path d="M246 422H554L620 486H180Z" fill="#000" opacity=".25"/>
      ${Array.from({ length: 27 }, (_, k) => `<path d="M${182 + k * 16.8} 484l-1 8" stroke="#ecd6a4" stroke-width="3"/>`).join("")}
      <path d="M246 418H554L620 484H180Z" fill="${vg("#a02c32", "#c23a3e")}" stroke="#4a1014" stroke-width="2"/>
      <path d="M256 423H544L601 478H199Z" fill="none" stroke="#ecd6a4" stroke-width="3"/><path d="M270 429H530L575 472H225Z" fill="${vg("#2f5570", "#3c6c8a")}" stroke="#ecd6a4" stroke-width="1.6"/>
      <path d="M400 433Q470 434 500 450Q470 468 400 468Q330 468 300 450Q330 434 400 433Z" fill="#b8343a" stroke="#ecd6a4" stroke-width="2"/><path d="M400 440L430 450L400 461L370 450Z" fill="#ecd6a4"/><circle cx="400" cy="450" r="5" fill="#a02c32"/>
      ${[[288, 440], [512, 440], [262, 462], [538, 462]].map(([x, y]) => `<path d="M${x} ${y - 5}l9 5l-9 5l-9 -5Z" fill="#ecd6a4"/>`).join("")}
    </g>
  `);
}

/** 난로. cx = 가운데 */
function fireplace(cx: number) {
  const x = (v: number) => n1(cx + v);
  const brick = pattern("lbBrick", 44, 24, `<rect width="44" height="24" fill="#ecd2b0"/>${[[0, 0], [22, 0], [-11, 12], [11, 12], [33, 12]].map(([a, b], i) => `<rect x="${a + 0.8}" y="${b + 0.8}" width="20.500" height="10.400" rx="1.500" fill="${["#c9694e", "#bd5d45", "#d4775a", "#c2644a", "#c9694e"][i]}"/><path d="M${a + 1.6} ${b + 1.8}h19" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>`).join("")}`);
  const flame = (k: number, c: string) => `<path d="M${x(-34 * k)} 392Q${x(-46 * k)} ${n1(392 - 34 * k)} ${x(-22 * k)} ${n1(392 - 50 * k)}Q${x(-20 * k)} ${n1(392 - 34 * k)} ${x(-8 * k)} ${n1(392 - 40 * k)}Q${x(-12 * k)} ${n1(392 - 62 * k)} ${x(6 * k)} ${n1(392 - 72 * k)}Q${x(4 * k)} ${n1(392 - 52 * k)} ${x(18 * k)} ${n1(392 - 44 * k)}Q${x(26 * k)} ${n1(392 - 50 * k)} ${x(26 * k)} ${n1(392 - 60 * k)}Q${x(46 * k)} ${n1(392 - 34 * k)} ${x(34 * k)} 392Z" fill="${c}"/>`;
  const arch = (r: number, top: number) => `M${x(-r)} 402V${top + 44}Q${x(-r)} ${top} ${cx} ${top}Q${x(r)} ${top} ${x(r)} ${top + 44}V402`;
  return `<g data-hotspot="fireplace">${ground(cx, 402, 160)}
    <rect x="${x(-120)}" y="286" width="240" height="116" fill="${brick}" stroke="#4a2014" stroke-width="2"/>
    <path d="${arch(66, 308)}Z" fill="${vg("#f6e6c6", "#d9bd92")}" stroke="#7a5a34" stroke-width="1.8"/>${[-54, -28, 28, 54].map((a) => L(`M${x(a * 0.92)} ${n1(308 + Math.abs(a) * 0.32 + 12)}L${x(a)} ${n1(308 + Math.abs(a) * 0.32)}`, "#a8875a", 1.6)).join("")}
    <path d="${arch(55, 320)}Z" fill="${vg("#2c1008", "#7a3014")}" stroke="#4a2010" stroke-width="2.4"/>
    ${glow(cx, 366, 84, "#ff9a3a", 0.95)}${flame(1, "#f0662a")}${flame(0.74, "#ffae34")}${flame(0.44, "#fff0a8")}
    ${[[-17, 394, 8], [17, 394, -8]].map(([a, y, r]) => `<g transform="rotate(${r} ${x(a)} ${y})">${slab(x(a - 27), y - 6, 54, 11, "#7a4a28", { r: 5 })}${C(cx + a + 25, y - 0.5, 4.8, "#d9a06a", 'stroke="#4a2810" stroke-width="1.2"')}</g>`).join("")}
    ${[-1, 1].map((k) => `${wood(cx + k * 121 - 14, 288, 28, 114, WOOD, { dir: "v", r: 1 })}<path d="M${cx + k * 121 - 5} 304V382M${cx + k * 121 + 5} 304V382" stroke="#000" stroke-opacity=".28" stroke-width="2.2"/>${wood(cx + k * 121 - 17, 388, 34, 14, tone(WOOD, -0.06), { r: 2 })}${wood(cx + k * 121 - 17, 286, 34, 10, tone(WOOD, 0.12), { r: 2 })}`).join("")}
    ${wood(x(-138), 282, 276, 9, tone(WOOD, -0.06), { r: 1 })}${wood(x(-150), 270, 300, 13, tone(WOOD, 0.16), { r: 4, gloss: 0.6 })}
    ${candle(cx - 122, 270, 17, true, 9)}${candle(cx + 122, 270, 17, true, 9)}</g>
    <g data-hotspot="photo"><rect x="${x(-28)}" y="238" width="56" height="34" fill="transparent"/><svg x="${x(-17)}" y="243" width="34" height="25" viewBox="0 0 120 90" preserveAspectRatio="none">${photoArt()}</svg>${frame(cx - 17, 243, 34, 25, 3.4, GOLD)}</g>`;
}

/** 방석에서 자는 고양이. (cx, y) 는 방석 아래 가운데 */
function cat(cx: number, y: number) {
  const f = "#eda454";
  const line = `stroke="#7a3e12" stroke-width="1.9" stroke-linejoin="round"`;
  return `<g data-hotspot="cat" transform="translate(${cx} ${y})">${ground(0, 0, 70, 10)}
    <path d="M-60 -10Q-62 -24 -40 -25H40Q62 -24 60 -10Q58 2 0 3Q-58 2 -60 -10Z" fill="${vg("#fbeed2", "#dcb97e")}" stroke="#7a5a2c" stroke-width="2"/><path d="M-59 -9Q0 2 59 -9" fill="none" stroke="#d86a5e" stroke-width="3.4"/>
    <path d="M-34 -16Q-44 -40 -18 -49Q12 -58 34 -42Q50 -28 38 -15Q0 -8 -34 -16Z" fill="${vg(tone(f, 0.24), f, tone(f, -0.12))}" ${line}/>
    ${L("M2 -52Q5 -44 1 -38M14 -51Q18 -43 14 -36M25 -46Q30 -39 27 -32", "#c9742a", 3.4)}
    <path d="M42 -26Q52 -10 24 -11Q0 -11 -12 -15" fill="none" stroke="#7a3e12" stroke-width="12.500" stroke-linecap="round"/><path d="M42 -26Q52 -10 24 -11Q0 -11 -12 -15" fill="none" stroke="${f}" stroke-width="9" stroke-linecap="round"/><path d="M-4 -12.500Q-9 -14 -12 -15" fill="none" stroke="#fff6e6" stroke-width="9" stroke-linecap="round"/>
    <path d="M-44 -38L-45 -52L-33 -45ZM-16 -45L-6 -53L-7 -38Z" fill="${f}" ${line}/><path d="M-41 -42L-42 -48L-36 -45ZM-13 -45L-8.500 -49L-9 -42Z" fill="#ffc2b0"/>
    <path d="M-46 -30Q-47 -46 -26 -46Q-5 -46 -6 -30Q-7 -15 -26 -15Q-45 -15 -46 -30Z" fill="${vg(tone(f, 0.3), f)}" ${line}/>${L("M-31 -45V-39M-26 -46V-38M-21 -45V-39", "#c9742a", 2.6)}
    <ellipse cx="-26" cy="-22" rx="9.500" ry="6.500" fill="#fff6e6"/><path d="M-29 -26H-23L-26 -23Z" fill="#e0665a"/>${L("M-41 -30Q-37 -26 -33 -30M-19 -30Q-15 -26 -11 -30", "#4a2410", 2.2)}${L("M-30 -20Q-28 -18 -26 -21Q-24 -18 -22 -20", "#4a2410", 1.6)}${C(-40, -23, 2.6, "#ffb39a")}${C(-12, -23, 2.6, "#ffb39a")}
    <g font-family="sans-serif" font-weight="800" fill="#fffaf0" stroke="#3a6a70" stroke-width="2.4" paint-order="stroke"><text x="-58" y="-52" font-size="13">z</text><text x="-68" y="-64" font-size="17">z</text></g>
  </g>`;
}

/** 장작 바구니 */
function logBasket(cx: number) {
  const log = (a: number, y: number, r: number) => `${C(cx + a, y, r, ball("#e8c08a"), 'stroke="#5a3416" stroke-width="3"')}${C(cx + a, y, r * 0.58, "none", 'stroke="#b07c44" stroke-width="1.6"')}${C(cx + a, y, r * 0.22, "#b07c44")}`;
  return `<g data-hotspot="logs">${ground(cx, 402, 58)}${log(-17, 338, 14)}${log(15, 336, 15)}${log(-1, 322, 13)}
    <path d="M${cx - 46} 348H${cx + 46}L${cx + 37} 401H${cx - 37}Z" fill="${hg("#b9854a", "#ecca92", "#a06c34")}" stroke="#5a3814" stroke-width="2.200"/>${Array.from({ length: 4 }, (_, r) => Array.from({ length: 8 }, (_, k) => (r + k) % 2 ? "" : `<rect x="${n1(cx - 42 + r * 2 + k * (10.5 - r * 0.5))}" y="${355 + r * 11}" width="9" height="9" rx="2" fill="#8a5a28" opacity=".45"/>`).join("")).join("")}
    <rect x="${cx - 50}" y="343" width="100" height="9" rx="4.500" fill="${vg("#f0d29a", "#b07c42")}" stroke="#5a3814" stroke-width="2"/></g>`;
}

function westScene(_s: GameState) {
  return wall("서쪽 · 그림과 시계", `
    ${painting(192, 38, 280, 186, "painting")}
    ${clockFace(610, 150, 70, "clock")}
    <g data-hotspot="award">${hung(awardArt(), 120, 92, 34, 112, 108, 8, "#b5763c")}</g>
    ${logBasket(88)}
    ${fireplace(332)}
    <g data-hotspot="globe">
      ${ground(610, 402, 66)}
      ${wood(556, 332, 108, 62, WOOD, { r: 2 })}${bevel(564, 344, 92, 20, WOOD, 4)}${bevel(564, 368, 92, 20, WOOD, 4)}${knob(610, 354, 3.4)}${knob(610, 378, 3.4)}
      ${wood(548, 322, 124, 12, WOOD, { r: 3, gloss: 0.5 })}
      <rect x="562" y="394" width="12" height="8" fill="${tone(WOOD, -0.4)}"/><rect x="646" y="394" width="12" height="8" fill="${tone(WOOD, -0.4)}"/>
      <path d="M592 322Q594 314 606 312V302H614V312Q626 314 628 322Z" fill="${metal("#d9a441")}" stroke="#5a3c10" stroke-width="1.6"/>
      <circle cx="610" cy="272" r="32" fill="${vg("#8fd0f2", "#3f8fcf", "#235c98")}" stroke="#143a63" stroke-width="2"/>
      <path d="M590 254q12 -10 21 0q7 12 -5 19q-14 5 -16 -19ZM613 281q10 -5 15 5q-3 10 -13 7ZM622 252q10 2 13 12q-7 5 -12 -2ZM588 288q8 -3 12 4q-3 5 -8 3Z" fill="#7fc05e" stroke="#3f7a34" stroke-width="1.3"/>
      <path d="M592 252Q602 243 614 243" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/>
      <path d="M604 234A38 38 0 1 0 648 276" stroke="#5a3c10" stroke-width="6" fill="none" transform="rotate(-24 610 272)"/><path d="M604 234A38 38 0 1 0 648 276" stroke="#eabf5e" stroke-width="3" fill="none" transform="rotate(-24 610 272)"/>
    </g>
    ${cat(514, 462)}
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

/** 쉬움: 처음 두 권은 미리 눌러 둔다. 방금 눌러 주었으면 그 책들의 이름 */
function giftBooks(ctx: Ctx): string {
  const k = gift(ctx, BOOK_ORDER.length);
  if (!k || ctx.flag("compartmentOpen") || (ctx.state.inputs.books ?? []).length >= k) return "";
  ctx.state.inputs.books = BOOK_ORDER.slice(0, k);
  ctx.update();
  return ctx.state.inputs.books.map((c) => COLORS[c].name).join("·");
}

/** 책 한 권을 누른다. 그림 속 새 순서와 다르면 모두 튀어나온다 */
function pressBook(ctx: Ctx, color: string) {
  const gave = giftBooks(ctx);
  if (gave) {
    ctx.play("press");
    return ctx.say(`🌱 ${gave} 책은 벌써 쏙 들어가 있다. 그다음 책부터 눌러 보자.`);
  }
  const input = (ctx.state.inputs.books ??= []);
  if (input.includes(color)) return ctx.say("이미 눌린 책이다.");
  input.push(color);
  if (!input.every((c, i) => c === BOOK_ORDER[i])) {
    const k = gift(ctx, BOOK_ORDER.length);
    ctx.state.inputs.books = k ? input.slice(0, -1) : [];
    ctx.play("wrong");
    ctx.effect("shake");
    if (k) return ctx.say(`덜컥… ${COLORS[color].name} 책이 도로 튀어나왔다. 다른 책이 먼저인 것 같다.`);
    return ctx.say("덜컥… 눌렀던 책이 모두 튀어나왔다. 누르는 순서가 틀린 것 같다.");
  }
  if (input.length === BOOK_ORDER.length) {
    ctx.set("compartmentOpen");
    ctx.play("unlock");
    ctx.effect("flash");
    return ctx.say("철컥! 책장 맨 아래 칸이 열렸다. 안에 뭔가 있다!");
  }
  ctx.play("press");
  ctx.say(`${COLORS[color].name} 책이 안쪽으로 쑥 들어갔다.`);
}

/** 책 다섯 권을 손가락으로 누르기 좋게 크게 */
function bigBooks(ctx: Ctx) {
  giftBooks(ctx);
  const k = gift(ctx, BOOK_ORDER.length);
  ctx.openModal(
    `<h3>책장</h3>${giftNote(k, "들어가 있는 책은 이미 맞아요. 그다음부터 눌러 보세요!")}<div class="big-books">${SHELF_BOOKS.map((c) => `<button type="button" data-book="${c}" aria-label="${COLORS[c].name} 책" style="--c:${COLORS[c].fill}"><i></i><span>${COLORS[c].name}</span></button>`).join("")}</div><p class="small-note">책을 누르면 안쪽으로 들어간다. 어떤 순서로 누를까?</p>`,
    (root) => {
      const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-book]")];
      const draw = () => buttons.forEach((b) => b.classList.toggle("in", (ctx.state.inputs.books ?? []).includes(b.dataset.book!)));
      draw();
      for (const b of buttons)
        b.addEventListener("click", () => {
          pressBook(ctx, b.dataset.book!);
          ctx.update();
          draw();
          if (ctx.flag("compartmentOpen")) ctx.closeModal();
        });
    }
  );
  ctx.say("색깔 책 다섯 권이 꽂혀 있다.");
}

export const library: Room = {
  id: "library",
  title: "잠긴 서재",
  intro:
    "눈을 떠 보니 낯선 서재다. 문은 꼭 잠겨 있다… ◀ ▶ 를 눌러 방을 둘러보고, 수상한 물건을 눌러 보자.",
  story: prologue,
  part: "1부 · 하루의 저택",
  startScene: "south",
  view3d: () => import("./library3d").then((m) => m.createLibrary3D()),
  winMessage: "금색 열쇠가 딸깍 돌아가고, 문 너머로 따뜻한 빛이 쏟아진다. 서재에서 무사히 빠져나왔다!",

  items: {
    smallKey: { name: "작은 열쇠", icon: "🗝️", description: "아주 작은 열쇠. 서랍 같은 데 맞을 것 같다." },
    magnifier: { name: "돋보기", icon: "🔍", description: "작은 글씨도 크게 보인다." },
    brassKey: { name: "금색 열쇠", icon: "🔑", description: "묵직한 금색 열쇠. 혹시 문 열쇠일까?" },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* 북쪽: 책장 퍼즐 */
    book(ctx) {
      if (ctx.flag("compartmentOpen")) return ctx.say("책들은 모두 안쪽으로 눌려 있다.");
      // 세운 휴대폰에서는 책 사이가 너무 좁아 옆 책이 눌린다. 크게 보여 주고 거기서 누르게 한다
      const wide = ctx.el.getBoundingClientRect().width;
      if (wide > 0 && wide < 30) return bigBooks(ctx);
      pressBook(ctx, ctx.el.getAttribute("data-color")!);
    },
    compartment(ctx) {
      if (!ctx.flag("compartmentOpen")) return ctx.say("책장 맨 아래 나무판이다. 가운데에 작은 문처럼 네모난 금이 있다. 지금은 꼼짝도 안 한다.");
      if (ctx.flag("keyTaken")) return ctx.say("비밀 칸은 이제 비어 있다.");
      ctx.set("keyTaken");
      ctx.give("smallKey");
      ctx.say("🗝️ 작은 열쇠를 얻었다!");
    },
    plainBooks(ctx) {
      ctx.say("낡은 책들이다. 『새들의 말』, 『쌍둥이자리 이야기』… 책갈피에 아이 글씨로 이렇게 적혀 있다. 「오빠는 이번에도 못 맞힐걸!」");
    },
    plant(ctx) {
      ctx.say("키가 쑥쑥 자란 화분이다. 흙 속에는 아무것도 없다.");
    },

    map: (ctx) => ctx.say("세계 지도다. 넓은 바다 한가운데 작은 섬에 누가 연필로 별을 하나 그려 놓았다."),
    steps: (ctx) => ctx.say("높은 책을 꺼낼 때 밟는 발판. 『수수께끼 백 개』가 펼쳐져 있다. 답마다 빨간 글씨로 「땡! 틀렸어, 오빠!」"),
    floorLamp: (ctx) => ctx.say("키다리 등이다. 목을 쭉 빼고 같이 책을 읽는 것 같다."),

    /* 동쪽: 책상 */
    trainPic: (ctx) => ctx.say("밤하늘을 달리는 기차 그림. 밑에 아이 글씨로 「꼭 타 볼 거야!」라고 적혀 있다."),
    dollhouse: (ctx) => ctx.say("이 저택을 꼭 닮은 인형의 집이다. 창가에 꼬마 인형 둘이 사이좋게 앉아 있다."),
    cloverPic: (ctx) => ctx.say("네잎클로버 둘을 나란히 붙여 놓았다. 행운도 두 배!"),
    chalkboard: (ctx) => ctx.say("칠판에서 해님과 별님이 손을 잡고 웃는다. 보고 있으니 나도 웃음이 난다."),
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("magnifierTaken")) return ctx.say("서랍은 비어 있다.");
        ctx.set("magnifierTaken");
        ctx.give("magnifier");
        return ctx.say("🔍 서랍 안에서 돋보기를 찾았다!");
      }
      if (ctx.selected() === "smallKey") {
        ctx.consume("smallKey");
        ctx.set("drawerOpen");
        ctx.play("unlock");
        return ctx.say("작은 열쇠가 딱 맞는다! 서랍이 스르륵 열렸다. 안에 뭔가 있다!");
      }
      ctx.play("locked");
      if (ctx.has("smallKey")) return ctx.say("잠겨 있다. 가방에서 작은 열쇠를 먼저 고르고 다시 눌러 보자.");
      ctx.say("서랍이 잠겨 있다. 아주 작은 열쇠 구멍이 있다.");
    },
    letter(ctx) {
      const readable = ctx.selected() === "magnifier" || ctx.flag("letterRead");
      if (readable) ctx.set("letterRead");
      const body = readable
        ? `<p>이 서재에 들어온 손님에게.</p>
           <p>내 보물은 책상 아래 금고에 넣어 두었다네.<br/>
           비밀번호는 <b>이 방의 시간이 멈춘 그 순간</b>이지.</p>
           <p>(몇 시 몇 분, 숫자 네 개)</p>
           <p style="text-align:right">— H</p>`
        : `<p>이 서재에 들어온 손님에게.</p>
           <p class="tiny">내 보물은 책상 아래 금고에 넣어 두었다네. 비밀번호는 이 방의 시간이 멈춘 그 순간이지.</p>`;
      ctx.play("paper");
      ctx.openModal(`<h3>편지</h3><div class="letter">${body}</div>`);
      ctx.say(readable ? "돋보기로 보니 작은 글씨가 또렷하게 읽힌다." : ctx.has("magnifier") ? "글씨가 너무 작다. 가방에서 돋보기를 먼저 고르고 편지를 다시 눌러 보자." : "첫 줄 아래는 글씨가 너무 작아서 읽을 수 없다… 크게 보여 주는 물건이 어디 없을까?");
    },
    safe(ctx) {
      if (ctx.flag("safeOpen")) {
        if (ctx.flag("brassKeyTaken")) return ctx.say("금고는 비어 있다.");
        ctx.set("brassKeyTaken");
        ctx.give("brassKey");
        return ctx.say("🔑 금고 안에서 금색 열쇠를 얻었다!");
      }
      openLock(ctx, {
        id: "librarySafe",
        kind: "keypad",
        title: "금고",
        answer: safeCode(),
        tone: "steel",
        onOpen: () => ctx.set("safeOpen"),
        success: "삐리릭♪ 금고 문이 열렸다!",
        fail: "삐빅! 비밀번호가 틀렸다.",
      });
      ctx.say("숫자 네 개를 눌러야 열리는 금고다.");
    },
    window(ctx) {
      ctx.say("창밖은 깜깜한 밤이다. 창문은 꼭 닫혀서 열리지 않는다.");
    },
    lamp(ctx) {
      ctx.say("책상 위를 비추는 따뜻한 등이다. 편지 읽기 딱 좋다.");
    },

    /* 남쪽: 출입문 */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "brassKey") {
        ctx.consume("brassKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("brassKey")) return ctx.say("가방에서 금색 열쇠를 먼저 고르고 문을 눌러 보자.");
      ctx.say("문이 꼭 잠겨 있다. 손잡이 밑에 금색 열쇠 구멍이 보인다.");
    },
    mansionPic: (ctx) => ctx.say("언덕 위 저택 그림이다. 창문마다 불이 환하다. 지금은 왜 이렇게 조용할까?"),
    wallLight: (ctx) => ctx.say("문 양쪽의 등 두 개가 쌍둥이처럼 똑같이 생겼다."),
    mirror: (ctx) => ctx.say("거울 속에 내가 있다! 볼에 쿠션 자국이 났다. 푹 잤나 보다."),
    umbrella: (ctx) => ctx.say("빗물이 똑똑 떨어지는 건 내 우산이다. 옆에는 아이 우산이 둘. 하나는 해님, 하나는 별님 무늬다."),
    armchair: (ctx) => ctx.say("푹신푹신한 의자다. 아까 여기서 잠들었나 보다. 앉은 자리가 아직 따뜻하다."),
    tea: (ctx) => ctx.say("내가 마시던 차다. 아직도 김이 모락모락 난다. 누가 새로 따라 준 걸까?"),
    invite(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>초대장</h3><svg viewBox="0 0 240 150" style="width:min(100%,340px)">${inviteArt()}${defs()}</svg>
        <div class="letter" style="font-family:inherit;color:#2c4684;font-weight:600;margin-top:12px"><p>수수께끼를 좋아하는 손님께.</p><p>언덕 위 저택에 잠든 보물을 찾아 주세요.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("내가 받은 초대장이다. 글씨가 동글동글하다. 어라, 책상 위 편지하고는 글씨가 다른 것 같은데?");
    },
    coatRack(ctx) {
      ctx.say("빨간 코트가 걸려 있다. 주머니는 비어 있다.");
    },
    rug(ctx) {
      ctx.say("폭신한 카펫이다. 들춰 봐도 아무것도 없다.");
    },

    /* 서쪽: 그림과 시계 */
    painting(ctx) {
      ctx.openModal(
        `<h3>그림</h3><svg viewBox="80 60 340 250">${painting(110, 90, 280, 190)}${defs()}</svg>
         <p>새 네 마리가 나뭇가지에 나란히 앉아 있다.</p>`
      );
      ctx.say("새들이 왼쪽부터 차례대로 앉아 있는 그림이다. 색깔이 제각각이다.");
    },
    clock(ctx) {
      ctx.openModal(`<h3>벽시계</h3><svg viewBox="0 0 240 240">${clockFace(120, 120, 100)}${defs()}</svg>`);
      ctx.say("째깍째깍 소리가 안 난다. 시계가 멈춰 있다.");
    },
    award: (ctx) => ctx.say("「수수께끼 대장」에게 주는 상장이다. 이름 자리에는 그냥 H 라고만 적혀 있다."),
    logs: (ctx) => ctx.say("난로에 넣을 장작이다. 나무 냄새가 솔솔 난다."),
    fireplace: (ctx) => ctx.say("타닥타닥. 난로가 따뜻하다. 비에 젖은 옷이 벌써 다 말랐다."),
    cat: (ctx) => ctx.say("고양이가 난로 앞에서 골골 잔다. 쉿, 깨우지 말자."),
    photo(ctx) {
      ctx.openModal(`<h3>작은 사진</h3><svg viewBox="-10 -10 140 110">${photoArt()}${frame(0, 0, 120, 90, 8, GOLD)}${defs()}</svg>
        <p>한쪽이 접혀 있다. 웃는 아이가 누군가와 손을 잡고 있다.</p>`);
      ctx.say("꼬마 둘이 찍은 사진인데 한쪽이 접혀서, 한 명은 손만 보인다. 누구 손일까?");
    },
    globe(ctx) {
      ctx.say("오래된 지구본. 먼 나라마다 작은 별 스티커가 붙어 있다. 누군가 가 보고 싶은 곳을 표시해 두었나 보다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ books: BOOK_ORDER, clock: CLOCK } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    if (!f.compartmentOpen)
      return [
        "서쪽 벽의 새 그림을 봐. 새 색깔이 어떤 순서로 늘어서 있지?",
        "그림 속 새 네 마리와 같은 색 책이 북쪽 책장 가운데 칸에 있어. 새가 앉은 순서대로, 왼쪽부터 눌러 봐. 보라 새는 없으니 보라 책은 누르지 마.",
        `북쪽 책장의 책을 ${BOOK_ORDER.map((c) => ({ red: "빨강", green: "초록", blue: "파랑", yellow: "노랑" })[c]).join(" → ")} 순서로 눌러.`,
      ];
    if (!f.keyTaken)
      return [
        "책장에서 뭔가 열리는 소리가 났지?",
        "책장 맨 아래 칸 나무판이 열렸어. 그 안을 눌러 봐.",
        "북쪽 책장 맨 아래 열린 칸을 눌러 작은 열쇠를 챙겨.",
      ];
    if (!f.drawerOpen)
      return [
        "작은 열쇠가 맞을 만한 작은 열쇠 구멍이 어딘가 있었어.",
        "동쪽 책상에 잠긴 서랍이 있어. 열쇠는 가방에서 먼저 골라야 쓸 수 있어.",
        "가방에서 작은 열쇠를 고르고 동쪽 책상 서랍을 눌러.",
      ];
    if (!f.magnifierTaken)
      return ["열린 서랍 안을 살펴봐.", "서랍 안에 쓸모 있는 물건이 들어 있어.", "동쪽 책상의 열린 서랍을 눌러 돋보기를 챙겨."];
    if (!f.letterRead)
      return [
        "책상 위에 글씨가 너무 작아 못 읽은 게 있지 않았어?",
        "돋보기를 들고 편지를 보면 작은 글씨가 읽혀.",
        "가방에서 돋보기를 고르고 동쪽 책상 위 편지를 눌러.",
      ];
    if (!f.safeOpen)
      return [
        "편지는 '이 방의 시간이 멈춘 그 순간'이라고 했지. 이 방에서 멈춰 있는 건 뭘까?",
        "서쪽 벽 시계가 멈춰 있어. 몇 시 몇 분인지 읽고, 두 숫자를 이어서 금고에 눌러 봐. 숫자는 모두 네 개야.",
        `시계는 ${CLOCK.hour}시 ${CLOCK.minute}분에 멈춰 있어. 동쪽 책상 아래 금고를 누르고 ${[...safeCode()].join(", ")} 차례로 눌러.`,
      ];
    if (!f.brassKeyTaken)
      return ["열린 금고 안을 들여다봐.", "금고 안에 묵직한 열쇠가 있어.", "동쪽의 열린 금고를 눌러 금색 열쇠를 챙겨."];
    return [
      "금색 열쇠가 맞을 만한 곳은 하나뿐이지.",
      "남쪽 출입문에 금색 열쇠 구멍이 있어.",
      "가방에서 금색 열쇠를 고르고 남쪽 문을 눌러!",
    ];
  },
  meta: {
    difficulty: 1,
    fear: 1,
    minutes: 8,
    lockRatio: 30,
    tagline: "눈을 뜨니 낯선 서재, 첫 번째 방",
  },
};
