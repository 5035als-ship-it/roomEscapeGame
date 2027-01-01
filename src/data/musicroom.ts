import { gift, giftNote } from "../engine/easy";
import { openLock } from "../engine/locks";
import type { Ctx, GameState, Room } from "../engine/types";
import { playNote } from "../engine/sound";
import { toMusicRoom } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, books, candle, curtain, defs, dg, frame, glow, ground, hg, ink, key, knob, leaf, light, metal, metalV, moulding, nightSky, panelling, paper, pattern, pot, rng, rod, scribble, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 피아노 건반 (왼쪽부터) */
export const KEYS = [
  { id: "do", name: "도" },
  { id: "re", name: "레" },
  { id: "mi", name: "미" },
  { id: "fa", name: "파" },
  { id: "sol", name: "솔" },
  { id: "la", name: "라" },
  { id: "si", name: "시" },
  { id: "do2", name: "도" },
];
/** 오르골이 기억하는 노래 = 피아노로 쳐야 할 멜로디. 생일 파티에 또 나오는 하나의 자장가라 다시 해도 같은 노래지만, 첫 음이 달라져서 누를 건반이 바뀐다 */
export let MELODY = ["sol", "mi", "mi", "fa", "re"];
/** 박자 (초) */
const BEATS = [0, 0.42, 0.84, 1.5, 1.92];

/** 첼로 케이스 자물쇠: 연주회 순서대로 */
export const CASE_SYMBOLS = ["♩", "♪", "♫", "♬"];
const [NIGHT, WALTZ, LULLABY] = [
  { sym: "♫", title: "밤의 노래 — 달빛 아래서" },
  { sym: "♩", title: "왈츠 — 회전목마" },
  { sym: "♬", title: "자장가 — 오르골의 꿈" },
];
/** 다시 할 때 바뀌는 연주회 순서와 자장가의 음 (0 = 처음 답). 노래는 한 음 높게, 한 음 낮게 */
const VERSIONS = [
  { program: [NIGHT, WALTZ, LULLABY], melody: MELODY },
  { program: [WALTZ, LULLABY, NIGHT], melody: ["la", "fa", "fa", "sol", "mi"] },
  { program: [LULLABY, NIGHT, WALTZ], melody: ["fa", "re", "re", "mi", "do"] },
];
export let PROGRAM = VERSIONS[0].program;

export function playMelody() {
  MELODY.forEach((n, i) => playNote(n, BEATS[i], "box"));
}

/* ───────────────────────── SVG 도우미 ───────────────────────── */

export const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;
const n1 = (v: number) => +v.toFixed(1);
/** 둥근 끝 선 · 색칠한 모양 · 동그라미 */
const L = (d: string, c: string, w: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string, c: string, more = "") => `<path d="${d}" fill="${c}" ${more}/>`;
const C = (x: number, y: number, r: number, c: string, more = "") => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c}" ${more}/>`;
/** 금빛 대롱: 어두운 테두리 위에 밝은 선 */
const tube = (d: string, w: number, c = GOLD) => L(d, ink(c), w + 3) + L(d, c, w) + `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="${n1(w * 0.28)}" stroke-linecap="round"/>`;

const LOOK: Look = { light: "#fff0cf", lightPower: 0.5, edge: "#4a1410", edgePower: 0.26, tagBg: "#3a1216", tagFg: "#fff0d6", tagY: 30 };
const CHERRY = "#8f4a2c";
const GOLD = "#e0b354";
const CREAM = "#ecd9b6";
/** 의자·커튼·천장 장식에 쓰는 파란 벨벳 */
const VELVET = "#3f63b8";
const [HAIR, SKIN] = ["#5a3a22", "#f8d2a8"];

/** 천장 아래 물결처럼 늘어진 벨벳 (x0 부터 x1 까지 n 폭) */
function swags(x0: number, x1: number, n: number, y = 25, drop = 25) {
  const w = (x1 - x0) / n;
  const arc = (x: number, k: number) => `M${n1(x + w * 0.04 * (1 - k))} ${y}Q${n1(x + w / 2)} ${n1(y + drop * 2 * k)} ${n1(x + w * (1 - 0.04 * (1 - k)))} ${y}`;
  const one = (x: number) => `${F(`${arc(x, 1)}Z`, vg(tone(VELVET, 0.22), VELVET, tone(VELVET, -0.28)))}${[0.3, 0.55, 0.78].map((k) => `<path d="${arc(x, k)}" fill="none" stroke="${tone(VELVET, -0.42)}" stroke-width="2" opacity=".6"/><path d="${arc(x, k + 0.08)}" fill="none" stroke="${tone(VELVET, 0.5)}" stroke-width="1.6" opacity=".5"/>`).join("")}<path d="${arc(x, 1)}" fill="none" stroke="#7a5418" stroke-width="6"/><path d="${arc(x, 1)}" fill="none" stroke="#f3cf78" stroke-width="4" stroke-dasharray="2.6 1.6"/>`;
  const tassel = (x: number) => `${F(`M${n1(x - 4)} ${y + 6}H${n1(x + 4)}L${n1(x + 6)} ${y + 24}H${n1(x - 6)}Z`, metal(GOLD), `stroke="#5a3e12" stroke-width="1.2"`)}${knob(n1(x), y + 3, 5.5)}`;
  return `<g pointer-events="none">${Array.from({ length: n }, (_, i) => one(x0 + i * w)).join("")}${Array.from({ length: n + 1 }, (_, i) => tassel(x0 + i * w)).join("")}</g>`;
}
/** 바닥의 크고 둥근 깔개 (앞쪽만 보인다) */
function carpet() {
  const ring = (k: number, c: string) => `<ellipse cx="400" cy="566" rx="${n1(560 * k)}" ry="${n1(128 * k)}" fill="${c}"/>`;
  // 마름모와 점을 번갈아 (둥근 무늬 안에 점을 찍으면 눈처럼 보인다)
  const marks = (k: number, n: number, w: number, h: number, dot: string) =>
    Array.from({ length: n }, (_, i) => {
      const a = Math.PI * (1.08 + (0.84 * (i + 0.5)) / n);
      const [x, y] = [400 + Math.cos(a) * 560 * k, 566 + Math.sin(a) * 128 * k];
      return i % 2 ? `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="4.4" ry="1.8" fill="${dot}"/>` : `<path d="M${n1(x - w)} ${n1(y)}L${n1(x)} ${n1(y - h)}L${n1(x + w)} ${n1(y)}L${n1(x)} ${n1(y + h)}Z" fill="#f3d58a"/>`;
    }).join("");
  return `<g pointer-events="none"><ellipse cx="400" cy="570" rx="566" ry="130" fill="#000" opacity=".22"/>${ring(1, "#e6bb62")}${ring(0.975, "#3a5aa6")}${ring(0.8, "#e6bb62")}${ring(0.785, "#a8404a")}${ring(0.6, "#e6bb62")}${ring(0.588, "#3a5aa6")}
    ${marks(0.888, 41, 15, 6.6, "#a9bdea")}${marks(0.692, 27, 13, 5.4, "#f0b0a8")}</g>`;
}

/** 벽. swag 는 벨벳 장식을 거는 [시작, 끝, 폭 수] */
function wall(label: string, inner: string, swag: [number, number, number] = [0, 800, 7]) {
  const damask = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M0 -22C9 -12 12 -4 0 8C-12 -4 -9 -12 0 -22Z"/><path d="M-4 9Q-20 6 -18 -8Q-8 -6 -4 9ZM4 9Q20 6 18 -8Q8 -6 4 9Z"/><path d="M0 10Q-7 18 0 26Q7 18 0 10Z"/><circle cx="-13" cy="16" r="2.6"/><circle cx="13" cy="16" r="2.6"/></g>`;
  const wallpaper = pattern("muPaper", 92, 100, `<rect width="92" height="100" fill="#c04f56"/><rect width="46" height="100" fill="#b5454e"/><path d="M0 0V100M46 0V100" stroke="#e79a8c" stroke-width="1.2" opacity=".55"/><g fill="#e8a088" opacity=".5">${damask(23, 26)}${damask(69, 76)}</g>`);
  return svg(`${sceneDefs("mu", LOOK)}
    <rect width="800" height="300" fill="${wallpaper}"/>
    ${panelling(300, 102, CREAM)}
    <rect y="292" width="800" height="5" fill="${metalV(GOLD)}"/>
    ${moulding(0, 24, GOLD)}
    ${boards(402, "#bb7d4c", 8, 0.16)}${carpet()}${swags(...swag)}
    ${objects("mu", inner)}${finish("mu", label, LOOK)}`);
}

/* ───────────────────────── 벽에 거는 그림 (3D 도 같은 그림을 쓴다) ───────────────────────── */

/** 첫 연주회의 H. 첼로를 켜는 아이와, 맨 앞줄에서 손뼉 치는 양 갈래 머리 아이 (340×440) */
export function portraitArt() {
  const line = `stroke="#4a2c18" stroke-width="2.4" stroke-linejoin="round"`;
  const [coat, dress] = ["#efb52e", "#3f5fa8"];
  const drapery = `${F("M0 0H92Q84 150 30 250Q22 300 34 352L0 360Z", hg("#8f2430", "#cf4a50", "#a02c38"), line)}${[20, 42, 64].map((x) => L(`M${x} 30Q${x - 2} 150 ${n1(x * 0.42)} 244`, "#7a1a28", 4)).join("")}${F("M0 236L36 242L30 258L0 254Z", GOLD, `stroke="#7a5418" stroke-width="2"`)}`;
  const scallop = Array.from({ length: 4 }, (_, i) => `<path d="M${i * 85} 0V22Q${i * 85 + 42.5} 62 ${i * 85 + 85} 22V0Z" fill="${vg("#cf4a50", "#a02c38")}" stroke="#7a1a28" stroke-width="2"/><path d="M${i * 85} 22Q${i * 85 + 42.5} 62 ${i * 85 + 85} 22" fill="none" stroke="#f3cf78" stroke-width="5"/>`).join("");
  const cello = `<g transform="rotate(11 180 350)">${L("M180 334V356", "#3a2a20", 5)}
    ${F("M180 214C206 214 226 226 224 246C222 262 210 264 212 276C214 290 234 292 234 314C234 336 208 344 180 344C152 344 126 336 126 314C126 292 146 290 148 276C150 264 138 262 136 246C134 226 154 214 180 214Z", dg("#e09a56", "#b8662e", "#8f4a1e"), line)}
    ${L("M146 240Q144 252 152 262M138 308Q140 326 158 334", "#f6c890", 4)}${L("M162 266q-7 14 1 30M198 266q7 14 -1 30", "#4a2410", 3.6)}
    ${F("M173 116H187L189 280H171Z", "#3a2418", line)}${F("M166 292H194V298H166Z", "#f0d8a0", `stroke="#6a4418" stroke-width="1.4"`)}${F("M171 304H189L186 332H174Z", "#2e1a10")}${F("M170 116Q168 94 182 94Q194 98 188 116Z", "#a85a28", line)}${L("M166 102H172M188 108H195M166 110H172", "#3a2418", 5)}${L("M176 118V306M180 118V306M184 118V306", "#fff2d4", 1.2)}</g>`;
  return `<rect width="340" height="440" fill="${vg("#fbe7bd", "#f0c98c")}"/><ellipse cx="172" cy="196" rx="170" ry="190" fill="${light("#fffbe8", 1)}"/>
    <path d="M118 34L40 344H308L226 34Z" fill="#fffdf0" opacity=".34"/>
    <rect y="322" width="340" height="66" fill="${vg("#d49a5e", "#b27a44")}"/>${L("M0 340H340M0 360H340", "#9a6432", 1.6)}<ellipse cx="176" cy="356" rx="112" ry="15" fill="#6a3c1c" opacity=".28"/>
    ${drapery}<g transform="translate(340 0) scale(-1 1)">${drapery}</g>${scallop}
    ${L("M146 292V352M210 292V352", "#6a3e20", 9)}${F("M128 278H226V294H128Z", "#9a5c30", line)}
    ${L("M158 274Q116 288 116 344", "#24305a", 31)}${L("M158 274Q116 288 116 344", "#415390", 26)}${L("M196 274Q244 288 246 344", "#24305a", 31)}${L("M196 274Q244 288 246 344", "#415390", 26)}
    ${F("M96 358Q98 344 116 344Q132 346 130 358ZM232 358Q230 346 246 344Q264 344 266 358Z", "#4a2c1c", line)}
    ${F("M132 286Q122 208 148 186Q176 172 204 186Q230 208 220 286Z", vg(tone(coat, 0.25), coat, tone(coat, -0.16)), line)}${F("M160 180L176 214L192 180Z", "#fffaf0", `stroke="#b9a07a" stroke-width="1.4"`)}
    ${C(176, 128, 46, HAIR, line)}${C(134, 138, 8, SKIN, line)}${C(218, 138, 8, SKIN, line)}${C(176, 136, 40, SKIN)}
    ${F("M133 132Q134 84 178 84Q222 86 219 134Q208 118 202 104Q176 122 148 112Q144 124 133 132Z", HAIR)}${L("M156 92Q166 88 178 90", "#8a6040", 4)}
    ${L("M154 140q7 -8 14 0M184 140q7 -8 14 0", "#2e1a10", 4)}${C(150, 154, 8, "#f7a898")}${C(202, 154, 8, "#f7a898")}${L("M166 156Q176 166 186 156", "#b04a40", 4)}${L("M176 144v4", "#d99a72", 4)}
    ${F("M176 184L158 174V194ZM176 184L194 174V194Z", "#d8434a", `stroke="#7a1a28" stroke-width="2" stroke-linejoin="round"`)}${C(176, 184, 5, "#b02c38")}
    ${cello}
    ${L("M146 204Q104 226 112 262", ink(coat), 27)}${L("M146 204Q104 226 112 262", coat, 22)}${L("M112 270L278 252", "#4a2410", 7)}${L("M112 270L278 252", "#c07a40", 3.6)}${L("M114 276L276 258", "#fff8e8", 2.4)}${C(114, 270, 11, SKIN, line)}
    ${L("M206 204Q256 216 238 172", ink(coat), 25)}${L("M206 204Q256 216 238 172", tone(coat, 0.06), 20)}${C(228, 164, 10, SKIN, line)}
    <rect y="386" width="340" height="54" fill="${vg("#a8444c", "#7e2c38")}"/><rect y="384" width="340" height="6" fill="${GOLD}"/>
    ${[196, 288].map((x) => `<rect x="${x - 36}" y="404" width="72" height="50" rx="14" fill="${vg("#5878c4", "#34508f")}" stroke="#20325e" stroke-width="2.4"/>`).join("")}
    ${L("M106 424Q132 414 124 382", ink(dress), 17)}${L("M106 424Q132 414 124 382", dress, 12.5)}
    ${F("M36 444Q36 412 78 410Q120 412 120 444Z", vg(tone(dress, 0.2), dress), `stroke="#1c2c58" stroke-width="2.4"`)}
    ${C(41, 388, 15, HAIR, line)}${C(115, 388, 15, HAIR, line)}${C(78, 380, 33, HAIR, line)}${L("M78 350V404", "#7a5234", 3)}${C(51, 382, 6, "#f58aa6")}${C(105, 382, 6, "#f58aa6")}
    ${F("M117 384Q112 362 122 352Q130 356 129 384Z", SKIN, line)}${F("M123 384Q128 360 139 354Q144 364 133 386Z", tone(SKIN, 0.2), line)}${L("M112 344L106 336M127 340V330M144 346L152 338", "#fff6c8", 5)}`;
}

/** 돌아가는 회전목마 그림 (220×152) */
export function carouselArt() {
  const horse = (x: number, y: number, c: string, saddle: string) => `<g transform="translate(${x} ${y})">${L("M0 -46V34", "#c8902e", 4)}${L("M0 -46V34", "#ffe9a8", 1.4)}<g stroke="#4a2c18" stroke-width="1.6" stroke-linejoin="round">${F("M-17 -5Q-26 -8 -27 6Q-22 4 -18 4Z", tone(c, -0.35))}${F("M-16 2L-22 18L-17 19L-10 6ZM10 4L20 14L16 18L6 8ZM-10 4L-8 20L-3 20L-3 5ZM5 4L8 21L13 20L11 3Z", tone(c, -0.08))}${F("M-18 -4Q-18 -12 -6 -11H6Q10 -22 14 -28L18 -34L21 -28Q30 -22 30 -17L26 -14L18 -17Q17 -6 14 2Q0 9 -14 5Q-18 2 -18 -4Z", c)}${F("M5 -11Q8 -24 15 -31L11 -31Q2 -24 0 -11Z", tone(c, -0.35))}</g>${F("M-8 -12Q0 -8 6 -12L8 -1Q0 3 -9 -1Z", saddle)}${C(20.5, -23, 1.5, "#2a1810")}</g>`;
  const stripes = Array.from({ length: 8 }, (_, i) => F(`M110 14L${30 + i * 20} 54H${50 + i * 20}Z`, i % 2 ? "#fff3d8" : "#dd5a5e")).join("");
  return `<rect width="220" height="152" fill="${vg("#a9d8ee", "#fdf0cf")}"/>${C(36, 30, 12, "#fff6c0")}${F("M0 116Q50 96 110 112T220 104V152H0Z", "#93c774")}
    <g fill="#fff" opacity=".85"><ellipse cx="180" cy="26" rx="20" ry="6"/><ellipse cx="192" cy="20" rx="11" ry="7"/></g>
    <ellipse cx="110" cy="130" rx="90" ry="14" fill="#5a3a20" opacity=".25"/><ellipse cx="110" cy="122" rx="84" ry="13" fill="${vg("#f2c868", "#c98f36")}" stroke="#6a4418" stroke-width="2"/><ellipse cx="110" cy="118" rx="80" ry="10" fill="#e8876a"/>
    <rect x="98" y="54" width="24" height="60" fill="${hg("#d8a850", "#fff0c0", "#c08a34")}" stroke="#6a4418" stroke-width="1.4"/>
    ${horse(56, 96, "#fdf6ea", "#3f6fc0")}${horse(164, 96, "#d9a066", "#d8505a")}${horse(110, 102, "#f6c9cf", "#3f9a6a")}
    ${stripes}<path d="M110 14L30 54H190Z" fill="none" stroke="#6a2a1c" stroke-width="2" stroke-linejoin="round"/>${Array.from({ length: 8 }, (_, i) => `<path d="M${30 + i * 20} 54a10 9 0 0 0 20 0Z" fill="${i % 2 ? "#dd5a5e" : "#fff3d8"}" stroke="#6a2a1c" stroke-width="1.2"/>${C(40 + i * 20, 54, 2.6, "#ffe27a", `stroke="#a8741c" stroke-width=".8"`)}`).join("")}${L("M110 14V5", "#6a4418", 2.4)}${F("M110 3L124 7L110 11Z", "#3f6fc0")}`;
}
/** 그림을 정해진 자리에 끼운다 */
const inset = (art: string, x: number, y: number, w: number, h: number, vb: string) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="none">${art}</svg>`;

/* ───────────────────────── 음악실 물건 ───────────────────────── */

/** 촛불 두 개짜리 벽등 */
const sconce = (x: number, y: number) => `<g data-hotspot="sconce"><rect x="${x - 28}" y="${y - 44}" width="56" height="78" fill="transparent"/>${F(`M${x} ${y - 14}Q${x + 11} ${y - 8} ${x + 9} ${y + 8}Q${x + 7} ${y + 22} ${x} ${y + 28}Q${x - 7} ${y + 22} ${x - 9} ${y + 8}Q${x - 11} ${y - 8} ${x} ${y - 14}Z`, metal(GOLD), `stroke="#5a3e12" stroke-width="1.8"`)}${tube(`M${x - 18} ${y}Q${x - 18} ${y + 15} ${x} ${y + 11}Q${x + 18} ${y + 15} ${x + 18} ${y}`, 3.4)}${[-18, 18].map((d) => `${candle(x + d, y - 3, 20, true, 8)}${F(`M${x + d - 9} ${y - 4}H${x + d + 9}L${x + d + 5} ${y + 4}H${x + d - 5}Z`, metalV(GOLD), `stroke="#5a3e12" stroke-width="1.3"`)}`).join("")}</g>`;

/** 큰북 위에 심벌즈를 얹고, 앞에 작은북을 놓았다 */
function drums(x: number) {
  const [cx, cy, r] = [x, 344, 50];
  const clamp = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + 0.31; return `<rect x="-3.4" y="-6" width="6.8" height="12" rx="2" transform="translate(${n1(cx + Math.cos(a) * (r - 3.5))} ${n1(cy + Math.sin(a) * (r - 3.5))}) rotate(${n1((a * 180) / Math.PI + 90)})" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1"/>`; }).join("");
  const rope = Array.from({ length: 5 }, (_, i) => `L${7 + i * 11.6} ${i % 2 ? 368 : 392}`).join("");
  return `${ground(cx, 402, 70)}${wood(cx - 44, 388, 88, 13, CHERRY, { r: 4 })}${F(`M${cx - 40} 390L${cx - 26} 366L${cx - 16} 390ZM${cx + 40} 390L${cx + 26} 366L${cx + 16} 390Z`, CHERRY, `stroke="${ink(CHERRY)}" stroke-width="1.8"`)}
    ${tube(`M${cx + 6} 298V262`, 4)}<g transform="rotate(-7 ${cx + 6} 262)"><ellipse cx="${cx + 6}" cy="264" rx="46" ry="8.6" fill="#7a5418"/><ellipse cx="${cx + 6}" cy="261.6" rx="46" ry="8.4" fill="${hg("#c08a30", "#fbe6a4", "#dda63e", "#fff0bc", "#b57e28")}" stroke="#5a3e12" stroke-width="1.8"/><ellipse cx="${cx + 6}" cy="260.6" rx="29" ry="5" fill="none" stroke="#a8741c" stroke-width="1"/><path d="M${cx - 7} 260Q${cx + 6} 246 ${cx + 19} 260Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.5"/></g>${knob(cx + 6, 248, 4)}
    ${C(cx, cy, r + 2, ink("#c8443a"))}${C(cx, cy, r, ball("#d8504a"))}${C(cx, cy, r - 7, "#6a4412")}${C(cx, cy, r - 8.4, dg("#fffdf2", "#fbedcc", "#e6cd9c"))}${clamp}
    ${C(cx, cy, 25, "none", `stroke="${GOLD}" stroke-width="2.6"`)}<text x="${cx}" y="${cy + 11}" font-size="31" font-weight="bold" text-anchor="middle" fill="#c8443a">H</text>
    ${L(`M${cx + 50} 398L${cx + 62} 330`, "#4a2814", 6)}${L(`M${cx + 50} 398L${cx + 62} 330`, "#c98a54", 3)}${C(cx + 63, 325, 8.5, ball("#fbf0dc"), `stroke="#8a7450" stroke-width="1.6"`)}
    ${F("M5 364V396Q30 408 57 396V364Z", hg(tone(VELVET, -0.2), tone(VELVET, 0.3), tone(VELVET, -0.35)), `stroke="${ink(VELVET)}" stroke-width="2"`)}<path d="M7 368${rope}" fill="none" stroke="#fff0c4" stroke-width="2.2" stroke-linejoin="round"/><path d="M4 392Q31 406 58 392V398Q31 411 4 398Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.3"/>
    <ellipse cx="31" cy="365" rx="28" ry="8" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><ellipse cx="31" cy="363" rx="24" ry="6" fill="#fff8e4" stroke="#b9983e" stroke-width="1"/>${L("M14 354L44 365M50 352L20 366", "#7a4a24", 4.4)}${L("M14 354L44 365M50 352L20 366", "#e0a868", 2.2)}${C(44, 365, 3, "#e0a868")}${C(20, 366, 3, "#e0a868")}`;
}
/** 벽에 건 탬버린과, 막대로 치는 세모 쇠 */
const tambourine = (x: number, y: number) => `${C(x, y - 42, 4, ball(GOLD), `stroke="#5a3e12" stroke-width="1.2"`)}${L(`M${x} ${y - 42}L${x - 9} ${y - 32}M${x} ${y - 42}L${x + 9} ${y - 32}`, "#7a4a22", 2.4)}
  ${C(x, y, 36, "none", `stroke="${ink("#c98a4a")}" stroke-width="13"`)}${C(x, y, 36, "none", `stroke="${dg("#eab878", "#b87636")}" stroke-width="10"`)}${C(x, y, 30.5, dg("#fffdf2", "#f3dfb6"), `stroke="#8a5e2c" stroke-width="1.6"`)}
  ${Array.from({ length: 7 }, (_, i) => { const a = i * 51.4 - 64; return `<g transform="translate(${x} ${y}) rotate(${n1(a)}) translate(36 0)"><rect x="-4.6" y="-8" width="9.2" height="16" rx="2" fill="#5a3214"/><ellipse cx="-2.2" rx="2.4" ry="7" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1"/><ellipse cx="2.4" rx="2.4" ry="7" fill="${metalV("#f3d27e")}" stroke="#5a3e12" stroke-width="1"/></g>`; }).join("")}
  ${F(`M${x - 5} ${y + 38}L${x - 20} ${y + 72}L${x - 11} ${y + 69}L${x - 5} ${y + 76}L${x + 2} ${y + 42}Z`, dg(tone(VELVET, 0.3), tone(VELVET, -0.2)), `stroke="${ink(VELVET)}" stroke-width="1.5"`)}${F(`M${x} ${y + 40}L${x + 9} ${y + 78}L${x + 15} ${y + 69}L${x + 24} ${y + 70}L${x + 8} ${y + 38}Z`, dg("#f7d98c", "#d9a036"), `stroke="#6a4412" stroke-width="1.5"`)}`;
const triangle = (x: number, y: number) => `<rect x="${x - 40}" y="${y - 40}" width="84" height="84" fill="transparent"/>${C(x, y - 34, 4, ball(GOLD), `stroke="#5a3e12" stroke-width="1.2"`)}${L(`M${x} ${y - 34}L${x} ${y - 17}`, "#fff0d0", 2)}${tube(`M${x + 21} ${y + 24}H${x - 28}L${x} ${y - 18}L${x + 26} ${y + 17}`, 5, "#c4cddb")}${L(`M${x + 40} ${y - 26}L${x + 36} ${y + 30}`, "#4a5264", 5.4)}${L(`M${x + 40} ${y - 26}L${x + 36} ${y + 30}`, "#dfe6f0", 2.8)}${C(x + 40, y - 28, 4, "#d8504a", `stroke="#6a1a1a" stroke-width="1.2"`)}`;

/** 지휘봉을 든 고양이 인형 */
function catDoll(x: number) {
  const [fur, edge] = ["#f0a050", `stroke="#5a3010" stroke-width="2" stroke-linejoin="round"`];
  const head = 312;
  return `${ground(x, 402, 54)}${wood(x - 42, 386, 84, 15, CHERRY, { r: 3, gloss: 0.5 })}<path d="M${x - 40} 386L${x - 32} 380H${x + 32}L${x + 40} 386Z" fill="${vg("#e0606a", "#b8343f")}" stroke="#5a121c" stroke-width="1.6"/>
    ${L(`M${x + 18} 374Q${x + 46} 376 ${x + 42} 348Q${x + 40} 334 ${x + 50} 330`, "#5a3010", 11)}${L(`M${x + 18} 374Q${x + 46} 376 ${x + 42} 348Q${x + 40} 334 ${x + 50} 330`, fur, 7.4)}
    <ellipse cx="${x - 11}" cy="381" rx="10" ry="5" fill="${tone(fur, 0.4)}" ${edge}/><ellipse cx="${x + 11}" cy="381" rx="10" ry="5" fill="${tone(fur, 0.4)}" ${edge}/>
    ${F(`M${x - 21} 378Q${x - 24} 344 ${x - 12} 332H${x + 12}Q${x + 24} 344 ${x + 21} 378Q${x} 384 ${x - 21} 378Z`, vg("#4a5f9c", "#2c3c6c"), `stroke="#18233f" stroke-width="2"`)}${F(`M${x - 7} 333H${x + 7}L${x + 5} 370L${x} 375L${x - 5} 370Z`, "#fffaf0")}${C(x, 352, 1.8, "#2c3c6c")}${C(x, 361, 1.8, "#2c3c6c")}
    ${L(`M${x + 15} 342L${x + 27} 356`, "#18233f", 12)}${L(`M${x + 15} 342L${x + 27} 356`, "#4a5f9c", 8.4)}${C(x + 28, 358, 5.6, tone(fur, 0.4), edge)}
    ${L(`M${x - 15} 342L${x - 33} 326`, "#18233f", 12)}${L(`M${x - 15} 342L${x - 33} 326`, "#4a5f9c", 8.4)}${L(`M${x - 34} 324L${x - 52} 290`, "#5a3e20", 4)}${L(`M${x - 34} 324L${x - 52} 290`, "#fffbe8", 2.2)}${C(x - 35, 324, 5.6, tone(fur, 0.4), edge)}
    ${F(`M${x - 25} ${head - 8}L${x - 23} ${head - 35}L${x - 5} ${head - 23}ZM${x + 25} ${head - 8}L${x + 23} ${head - 35}L${x + 5} ${head - 23}Z`, fur, edge)}${F(`M${x - 21} ${head - 14}L${x - 19.6} ${head - 28}L${x - 10} ${head - 21}ZM${x + 21} ${head - 14}L${x + 19.6} ${head - 28}L${x + 10} ${head - 21}Z`, "#f7b0a8")}
    <ellipse cx="${x}" cy="${head}" rx="27" ry="24" fill="${ball(fur)}" ${edge}/><ellipse cx="${x}" cy="${head + 9}" rx="13" ry="10" fill="#fff4e0"/>${L(`M${x - 6} ${head - 21}V${head - 13}M${x} ${head - 23}V${head - 13}M${x + 6} ${head - 21}V${head - 13}`, "#c06a24", 3)}
    ${C(x - 11, head - 1, 4, "#2a1810")}${C(x + 11, head - 1, 4, "#2a1810")}${C(x - 9.6, head - 2.6, 1.4, "#fff")}${C(x + 12.4, head - 2.6, 1.4, "#fff")}${F(`M${x - 3.4} ${head + 4}H${x + 3.4}L${x} ${head + 8}Z`, "#e0707a")}${L(`M${x} ${head + 8}Q${x - 5} ${head + 14} ${x - 8} ${head + 10}M${x} ${head + 8}Q${x + 5} ${head + 14} ${x + 8} ${head + 10}`, "#5a3010", 1.8)}${L(`M${x - 17} ${head + 6}L${x - 33} ${head + 3}M${x - 17} ${head + 10}L${x - 32} ${head + 12}M${x + 17} ${head + 6}L${x + 33} ${head + 3}M${x + 17} ${head + 10}L${x + 32} ${head + 12}`, "#fff8ea", 1.5)}
    ${F(`M${x} 337L${x - 13} 330V344ZM${x} 337L${x + 13} 330V344Z`, "#d8434a", `stroke="#6a121c" stroke-width="1.6" stroke-linejoin="round"`)}${C(x, 337, 3.4, "#b02c38")}`;
}

/** 큰 하프. x = 기둥 자리, 오른쪽으로 몸통이 기운다 */
function harp(x: number) {
  const [x1, topY, botY] = [x + 96, 218, 384];
  const P = [[x, 186], [x + 28, 142], [x + 48, 246], [x1, topY]];
  const neck = (t: number, k: 0 | 1) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k];
  const strings = Array.from({ length: 13 }, (_, i) => {
    const t = 0.12 + i * 0.066;
    const sx = neck(t, 0);
    const down = Math.min(botY, botY - ((sx - (x + 18)) / (x1 - x - 18)) * (botY - topY));
    return `M${n1(sx)} ${n1(neck(t, 1))}V${n1(down)}`;
  }).join("");
  const curve = `M${P[0]}C${P[1]} ${P[2]} ${P[3]}`;
  return `${ground(x + 38, 402, 74)}<path d="${strings}" stroke="#8a5a1c" stroke-width="2.6" opacity=".55"/><path d="${strings}" stroke="#fff8e0" stroke-width="1.4"/>
    ${F(`M${x1 - 6} ${topY - 2}L${x1 + 9} ${topY + 6}Q${x + 72} 316 ${x + 42} 390H${x + 8}Z`, dg("#f7e0a0", "#d9a346", "#a06c1e"), `stroke="#5a3e12" stroke-width="2.4" stroke-linejoin="round"`)}${L(`M${x1 - 2} ${topY + 12}Q${x + 62} 318 ${x + 34} 382`, "#fff2c4", 3)}${[250, 290, 330].map((y) => C(x + 88 - (y - 226) * 0.4, y, 4.4, "#7a4e14")).join("")}
    ${L(curve, "#5a3e12", 19)}${L(curve, "#dfae4c", 15)}<path d="${curve}" transform="translate(0 -4)" fill="none" stroke="#fff0bc" stroke-width="3" stroke-linecap="round" opacity=".8"/>${Array.from({ length: 13 }, (_, i) => C(neck(0.12 + i * 0.066, 0), neck(0.12 + i * 0.066, 1) + 3, 2, "#7a5418")).join("")}
    <rect x="${x - 7}" y="188" width="14" height="196" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${Array.from({ length: 7 }, (_, i) => L(`M${x - 6} ${226 + i * 20}L${x + 6} ${216 + i * 20}`, "#a8741c", 2)).join("")}${[204, 372].map((y) => `<rect x="${x - 11}" y="${y}" width="22" height="9" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
    ${F(`M${x - 13} 190Q${x - 17} 172 ${x - 8} 166L${x - 4} 174L${x} 160L${x + 4} 174L${x + 8} 166Q${x + 17} 172 ${x + 13} 190Z`, metal(GOLD), `stroke="#5a3e12" stroke-width="2" stroke-linejoin="round"`)}${knob(x, 157, 5)}
    ${F(`M${x - 18} 402Q${x - 18} 384 ${x - 4} 382H${x + 40}Q${x + 56} 386 ${x + 56} 402Z`, vg("#f3d58a", "#b57e28"), `stroke="#5a3e12" stroke-width="2.2"`)}${L(`M${x - 8} 392H${x + 46}`, "#8a5e1a", 2)}`;
}

/** 벽에 건 긴 나팔과, 동그랗게 말린 나팔 */
const trumpet = (x: number, y: number) => `<g transform="translate(${x} ${y}) rotate(-7)"><rect x="-76" y="-34" width="152" height="76" fill="transparent"/>
  ${F("M-30 8L-38 58L-22 50L-8 62L-6 10Z", dg(tone(VELVET, 0.34), tone(VELVET, -0.16)), `stroke="${ink(VELVET)}" stroke-width="1.6" stroke-linejoin="round"`)}${L("M-34 50L-22 43L-10 54", "#f3cf78", 3)}
  ${tube("M-40 0H-30Q-44 0 -44 13Q-44 26 -30 26H22Q36 26 36 13Q36 0 22 0", 6.4)}${tube("M-66 0H44", 6.4)}
  ${F("M34 -4.6Q56 -6 72 -27Q79 -12 79 0Q79 12 72 27Q56 6 34 4.6Z", dg("#fff0bc", "#e2b04a", "#a06c1e"), `stroke="#5a3e12" stroke-width="2.2" stroke-linejoin="round"`)}<ellipse cx="73" cy="0" rx="6.4" ry="26" fill="${hg("#7a5012", "#c08a30")}" stroke="#5a3e12" stroke-width="1.6"/>
  ${[-14, 0, 14].map((d) => `<rect x="${d - 5}" y="-9" width="10" height="36" rx="3" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><rect x="${d - 1.6}" y="-19" width="3.2" height="10" fill="#d8dfea" stroke="#4a5264" stroke-width=".9"/><ellipse cx="${d}" cy="-20" rx="5" ry="2.6" fill="#fffaf0" stroke="#7a5418" stroke-width="1.2"/>`).join("")}
  ${F("M-80 -6Q-70 -3 -64 -3V3Q-70 3 -80 6Z", metalV("#dfe5ee"), `stroke="#4a5264" stroke-width="1.6"`)}</g>`;
const roundHorn = (x: number, y: number) => `${C(x, y - 50, 4.4, ball(GOLD), `stroke="#5a3e12" stroke-width="1.2"`)}${tube(`M${x - 33} ${y - 26}Q${x - 58} ${y - 40} ${x - 66} ${y - 28}`, 5)}${F(`M${x - 74} ${y - 26}L${x - 64} ${y - 34}L${x - 60} ${y - 26}L${x - 70} ${y - 18}Z`, metalV("#dfe5ee"), `stroke="#4a5264" stroke-width="1.4"`)}
  ${tube(`M${x - 41} ${y}A41 41 0 1 1 ${x + 41} ${y}A41 41 0 0 1 ${x + 4} ${y + 41}`, 7)}${tube(`M${x - 41} ${y}A41 41 0 0 0 ${x + 14} ${y + 38}`, 7)}${tube(`M${x - 27} ${y}A27 27 0 1 1 ${x + 27} ${y}A27 27 0 1 1 ${x - 27} ${y}`, 5)}${tube(`M${x - 24} ${y - 12}L${x + 20} ${y + 16}M${x - 16} ${y - 20}L${x + 25} ${y + 6}`, 4)}${[[-10, -6], [2, 2], [14, 9]].map(([a, b]) => C(x + a, y + b, 6, ball("#f3d27e"), `stroke="#5a3e12" stroke-width="1.5"`)).join("")}
  ${F(`M${x + 2} ${y + 34}Q${x + 20} ${y + 34} ${x + 30} ${y + 8}Q${x + 52} ${y + 18} ${x + 62} ${y + 38}Q${x + 52} ${y + 62} ${x + 26} ${y + 68}Q${x + 20} ${y + 46} ${x + 2} ${y + 44}Z`, dg("#fff0bc", "#e2b04a", "#a06c1e"), `stroke="#5a3e12" stroke-width="2.2" stroke-linejoin="round"`)}<ellipse cx="${x + 45}" cy="${y + 50}" rx="12" ry="27" transform="rotate(44 ${x + 45} ${y + 50})" fill="${dg("#6a4412", "#d09a3c")}" stroke="#5a3e12" stroke-width="1.8"/>`;

/** 레코드판이 꽂힌 나무 상자 */
function records(x: number) {
  const tones = ["#e8b83e", "#4a86c8", "#e8806a", "#6ab08a", "#f3e6c8", "#a878c0", "#d8505a", "#5aa8b8", "#f0a050"];
  const sleeves = tones.map((c, i) => `<g transform="rotate(${[-7, -5, -3, -4, 0, 2, 1, 4, 6][i]} ${x + 10 + i * 9} 392)"><rect x="${x + 4 + i * 9}" y="${[318, 312, 320, 310, 316, 308, 319, 313, 317][i]}" width="12" height="76" rx="1.6" fill="${hg(tone(c, 0.24), c, tone(c, -0.26))}" stroke="${ink(c)}" stroke-width="1.4"/>${i % 2 ? "" : `<path d="M${x + 13.4 + i * 9} 330q5 9 0 18Z" fill="#1a1a1e"/>`}</g>`).join("");
  return `${ground(x + 47, 402, 60)}${sleeves}${wood(x, 352, 94, 48, "#c08a54", { r: 3, gloss: 0.45 })}${wood(x - 2, 350, 98, 13, "#cc985f", { r: 3 })}${wood(x - 2, 386, 98, 14, "#cc985f", { r: 3 })}<rect x="${x + 32}" y="366" width="30" height="12" rx="6" fill="#4a2c14"/>${[[x + 6, 356.5], [x + 88, 356.5], [x + 6, 393], [x + 88, 393]].map(([a, b]) => C(a, b, 2, "#5a3a1c")).join("")}`;
}

/** 악보가 가득한 책꽂이와 그 위의 곱슬머리 음악가 조각상 */
function scoreShelf(x: number) {
  const W = 162, wd = "#a5673c";
  const tones = ["#c8505a", "#3f6fb8", "#e0a83e", "#4f9a72", "#8a5fae", "#f0e2c0", "#d98048"];
  const row = (y: number, h: number, inner: string) => `<rect x="${x + 10}" y="${y}" width="${W - 20}" height="${h}" fill="${vg("#4a2a18", "#6e4228")}"/>${inner}${wood(x + 8, y + h, W - 16, 8, tone(wd, 0.12), { r: 1 })}`;
  const sheets = (sx: number, y: number, w: number, n: number, seed: number) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => { const d = (r() - 0.5) * 5; const c = i % 4 === 3 ? tones[(i + seed) % 5] : "#fff6e0"; return `<rect x="${n1(sx + d)}" y="${n1(y - 4.2 * (i + 1))}" width="${w}" height="4" rx=".8" fill="${c}" stroke="#7a5a3a" stroke-width=".9"/>`; }).join(""); };
  const rolls = [[0, 0], [16, 0], [32, 0], [8, -13], [24, -13]].map(([a, b], i) => `${C(x + 104 + a, 319 + b, 7.6, "#fff3d6", `stroke="#8a6a44" stroke-width="1.5"`)}${C(x + 104 + a, 319 + b, 3.4, "none", `stroke="#b9965e" stroke-width="1.2"`)}${i % 2 ? "" : C(x + 104 + a, 319 + b, 1.6, "#6a4a2c")}`).join("");
  const cx = x + W / 2;
  const curls = [[-19, 126], [-22, 138], [-17, 114], [-8, 106], [4, 104], [15, 110], [21, 122], [22, 136], [-20, 150], [21, 149], [-3, 112], [9, 114]].map(([a, y]) => C(cx + a, y, 8, ball("#efe7d8"), `stroke="#a89a84" stroke-width="1.2"`)).join("");
  return `${ground(cx, 402, W / 2 + 14)}
    <g>${F(`M${cx - 20} 190V182H${cx + 20}V190ZM${cx - 34} 183Q${cx - 34} 166 ${cx - 12} 162L${cx - 9} 148H${cx + 9}L${cx + 12} 162Q${cx + 34} 166 ${cx + 34} 183Z`, dg("#fffdf6", "#ded2be"), `stroke="#8f8068" stroke-width="1.8" stroke-linejoin="round"`)}${curls}<ellipse cx="${cx}" cy="134" rx="18" ry="22" fill="${dg("#fffdf6", "#e2d7c4")}" stroke="#a89a84" stroke-width="1.4"/>${[[-14, 116], [-4, 113], [7, 114], [15, 119]].map(([a, y]) => C(cx + a, y, 6.6, ball("#efe7d8"), `stroke="#a89a84" stroke-width="1"`)).join("")}${L(`M${cx - 12} 127l8 -3M${cx + 4} 124l8 3`, "#9a8a70", 2.4)}${L(`M${cx - 10} 134q3 -3 6 0M${cx + 4} 134q3 -3 6 0`, "#7a6a54", 2)}${L(`M${cx} 133l-2 8h4`, "#b5a68e", 1.6)}${L(`M${cx - 6} 147q6 5 12 0`, "#9a7a64", 2)}${F(`M${cx} 166L${cx - 10} 160V173ZM${cx} 166L${cx + 10} 160V173Z`, "#efe7d8", `stroke="#a89a84" stroke-width="1.3"`)}</g>
    ${wood(x, 200, W, 200, wd, { dir: "v", r: 3 })}${wood(x - 6, 190, W + 12, 13, tone(wd, 0.14), { r: 3, gloss: 0.5 })}
    ${row(208, 54, books(x + 13, x + W - 14, 262, 34, 49, tones, 5))}${row(270, 58, `${sheets(x + 16, 328, 66, 9, 4)}${rolls}`)}${row(336, 52, `${books(x + 13, x + 74, 388, 30, 45, tones, 11)}${sheets(x + 82, 388, 60, 6, 8)}`)}
    <rect x="${cx - 24}" y="192" width="48" height="17" rx="4" fill="#fff6dc" stroke="#7a5418" stroke-width="1.6"/><text x="${cx}" y="205" font-size="12.5" font-weight="bold" text-anchor="middle" fill="#6a2a1c">악보</text>${wood(x - 4, 392, W + 8, 10, tone(wd, -0.1), { r: 2 })}`;
}

/** 파란 벨벳 관객 의자 하나 */
const seat = (x: number) => `${ground(x + 26, 402, 36, 7)}${[x + 3, x + 42].map((a) => wood(a, 366, 7, 35, "#b0743c", { dir: "v", r: 1 })).join("")}
  <rect x="${x}" y="306" width="52" height="56" rx="13" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="${x + 5}" y="311" width="42" height="48" rx="9" fill="${vg(tone(VELVET, 0.26), VELVET, tone(VELVET, -0.2))}" stroke="${ink(VELVET)}" stroke-width="1.4"/>${[[16, 326], [36, 326], [26, 340]].map(([a, b]) => C(x + a, b, 2, tone(VELVET, -0.45))).join("")}${L(`M${x + 11} 317H${x + 38}`, "#fff", 2.2).replace("/>", ` opacity=".4"/>`)}
  <path d="M${x - 3} 372Q${x - 4} 354 ${x + 8} 354H${x + 44}Q${x + 56} 354 ${x + 55} 372Z" fill="${vg(tone(VELVET, 0.34), tone(VELVET, -0.12))}" stroke="${ink(VELVET)}" stroke-width="2"/><rect x="${x - 3}" y="370" width="58" height="6" rx="2" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.3"/>`;

/** 분홍 꽃이 핀 화분 · 키 큰 초록 화분 */
function flowerPot(x: number) {
  const bloom = (a: number, b: number, k: number) => `<g transform="translate(${x + a} ${b}) scale(${k})">${Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * Math.PI * 2; return C(Math.cos(t) * 7, Math.sin(t) * 7, 5.8, i % 2 ? "#ffb3c4" : "#ff9cb4", `stroke="#b84a68" stroke-width="1.1"`); }).join("")}${C(0, 0, 4.8, "#ffe08a", `stroke="#b8801c" stroke-width="1"`)}</g>`;
  return `${ground(x, 402, 46)}${[[-74, 48], [-48, 62], [-22, 68], [6, 70], [32, 66], [58, 58], [80, 46], [-34, 46], [18, 48], [44, 44]].map(([a, l], i) => leaf(x, 358, l, a, ["#4a9a4a", "#5cae54", "#3f8a44"][i % 3], 0.32, (a / 90) * 0.12)).join("")}
    ${[[-36, 318, 1], [-14, 298, 1.1], [14, 304, 1], [36, 322, 0.95], [0, 326, 1.05]].map(([a, b, k]) => bloom(a, b, k)).join("")}${pot(x, 402, 62, 50, "#4a7fc0")}<path d="M${x - 27} 380Q${x} 390 ${x + 27} 380" fill="none" stroke="#f3cf78" stroke-width="4"/>`;
}
const palm = (x: number) => `${ground(x, 402, 50)}${[[-64, 78], [-40, 112], [-19, 146], [2, 160], [17, 140], [36, 96], [-84, 60], [70, 60], [-30, 92], [10, 112], [52, 70]].map(([a, l], i) => leaf(x, 360, l, a, ["#4a9a4a", "#5cae54", "#3f8a44", "#6aba5c"][i % 4], 0.13, (a / 90) * 0.24)).join("")}${pot(x, 402, 66, 56, "#f0c25a")}<path d="M${x - 29} 380Q${x} 390 ${x + 29} 380" fill="none" stroke="#fff6dc" stroke-width="4"/>`;

/** 피아노 위 벽에 붙은 금빛 장식 (작은 하프 모양) */
const crest = (x: number, y: number) => `${F(`M${x - 58} ${y - 6}Q${x - 40} ${y + 24} ${x - 8} ${y + 22}Q${x - 30} ${y + 8} ${x - 32} ${y - 10}Q${x - 44} ${y + 2} ${x - 58} ${y - 6}ZM${x + 58} ${y - 6}Q${x + 40} ${y + 24} ${x + 8} ${y + 22}Q${x + 30} ${y + 8} ${x + 32} ${y - 10}Q${x + 44} ${y + 2} ${x + 58} ${y - 6}Z`, metalV(GOLD), `stroke="#5a3e12" stroke-width="1.8" stroke-linejoin="round"`)}${tube(`M${x - 13} ${y - 21}Q${x - 24} ${y - 14} ${x - 16} ${y}Q${x - 14} ${y + 16} ${x} ${y + 17}Q${x + 14} ${y + 16} ${x + 16} ${y}Q${x + 24} ${y - 14} ${x + 13} ${y - 21}`, 5)}${tube(`M${x - 17} ${y - 10}H${x + 17}`, 4)}${L([-8, -3, 3, 8].map((d) => `M${x + d} ${y - 8}V${y + 14}`).join(""), "#fff6d8", 1.4)}${knob(x, y + 22, 5)}`;

/** 글씨가 있는 척하는 다섯 물음표 악보 (어떤 노래인지 아직 모른다) */
const unknownSong = (x: number, y: number, w: number) => `${[0, 26].map((d) => `<path d="${[0, 3.4, 6.8, 10.2].map((k) => `M${x + 8} ${n1(y + 12 + d + k)}h${w - 16}`).join("")}" stroke="#a8936c" stroke-width=".8"/>`).join("")}<text x="${x + w / 2}" y="${y + 35}" font-size="15" font-weight="bold" letter-spacing="7.4" text-anchor="middle" fill="#9a2430" stroke="#fff8e4" stroke-width="3" paint-order="stroke">?????</text>`;

/** 오르골 원통의 핀 배열 (가로 = 시간, 세로 = 음) */
export function pinGrid(x: number, y: number, w: number, h: number, ink = "#3b2a1a") {
  const rows = KEYS.slice(0, 7); // 도~시
  const rh = h / rows.length;
  const cw = (w - 40) / MELODY.length;
  const lines = rows
    .map((k, r) => {
      const ry = y + h - (r + 0.5) * rh;
      return `<text x="${x + 14}" y="${ry + 5}" font-size="14" text-anchor="middle" fill="${ink}">${k.name}</text>
        <line x1="${x + 30}" y1="${ry}" x2="${x + w}" y2="${ry}" stroke="${ink}" stroke-width="1" opacity="0.3"/>`;
    })
    .join("");
  const pins = MELODY.map((n, c) => {
    const r = rows.findIndex((k) => k.id === n);
    const cx = x + 40 + (c + 0.5) * cw;
    const cy = y + h - (r + 0.5) * rh;
    return `<circle cx="${cx}" cy="${cy}" r="7" fill="#c99a48" stroke="${ink}" stroke-width="2"/>
      <text x="${cx}" y="${y + h + 18}" font-size="12" text-anchor="middle" fill="${ink}" opacity="0.7">${c + 1}</text>`;
  }).join("");
  return `<rect x="${x + 30}" y="${y}" width="${w - 30}" height="${h}" rx="8" fill="none" stroke="${ink}" stroke-width="2" opacity="0.5"/>${lines}${pins}`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const open = !!s.flags.pianoOpen;
  const BLACK = "#33201c";
  const keys = Array.from({ length: 22 }, (_, i) => `<rect x="${252 + i * 13.5}" y="292" width="13" height="40" rx="1.4" fill="${vg("#ffffff", "#f1ead8")}" stroke="#8a8070" stroke-width=".9"/>`).join("");
  const blacks = Array.from({ length: 22 }, (_, i) => ([0, 1, 3, 4, 5].includes(i % 7) && i < 21 ? `<rect x="${261 + i * 13.5}" y="291" width="8.4" height="25" rx="1.4" fill="${hg("#0c0a0c", "#4a464c", "#0c0a0c")}" stroke="#000" stroke-width=".8"/>` : "")).join("");
  const lid = open
    ? `<path d="M236 152L262 106H590L564 152Z" fill="${vg("#5a3a32", "#2c1916")}" stroke="#120806" stroke-width="2.4"/><path d="M268 112H580" stroke="#fff" stroke-width="2" opacity=".35"/>
       <rect x="246" y="150" width="308" height="26" fill="${vg("#0a0403", "#3a221c")}" stroke="#120806" stroke-width="2"/>
       ${s.flags.keyTaken ? "" : `${glow(400, 160, 64, "#ffe9b0")}${key(398, 164, 0.8, "#d9e0ee", true)}`}`
    : `<path d="M228 160L234 142H566L572 160Z" fill="${vg("#6a463c", "#2c1916")}" stroke="#120806" stroke-width="2.4"/><path d="M238 146H562" stroke="#fff" stroke-width="2" opacity=".5"/>`;
  const gloss = (x: number, y: number, w: number, h: number) => `<path d="M${x + w * 0.08} ${y + h}L${x + w * 0.22} ${y}H${x + w * 0.34}L${x + w * 0.2} ${y + h}Z" fill="#fff" opacity=".09"/>`;
  return wall("북쪽 · 피아노", `
    <g data-hotspot="flowers">${flowerPot(124)}</g>
    <g data-hotspot="window">
      <clipPath id="muWin"><rect x="60" y="60" width="130" height="190" rx="65"/></clipPath>
      <g clip-path="url(#muWin)">${nightSky(60, 60, 130, 190, 9)}${glow(140, 115, 62, "#fff1c0", 0.8)}<circle cx="140" cy="115" r="21" fill="#fff3c0"/><circle cx="133" cy="110" r="4" fill="#ecd998"/><circle cx="146" cy="121" r="5" fill="#ecd998"/><path d="M60 230L140 60H160L70 250Z" fill="#fff" opacity=".1"/></g>
      <path d="M125 60V250M60 160H190" stroke="#4a300c" stroke-width="8"/><path d="M125 60V250M60 160H190" stroke="${GOLD}" stroke-width="4.4"/>
      <rect x="60" y="60" width="130" height="190" rx="65" fill="none" stroke="#4a300c" stroke-width="15"/><rect x="60" y="60" width="130" height="190" rx="65" fill="none" stroke="#c9933c" stroke-width="11"/><rect x="58" y="58" width="134" height="194" rx="67" fill="none" stroke="#f6dc98" stroke-width="2.4"/>
      ${curtain(18, 50, 44, 236, "#efc05a", -1)}${curtain(186, 50, 40, 236, "#efc05a", 1)}${rod(12, 232, 48)}
    </g>
    <g data-hotspot="crest">${crest(400, 78)}</g>
    <g data-hotspot="carousel">${inset(carouselArt(), 638, 64, 118, 81.5, "0 0 220 152")}${frame(638, 64, 118, 81.5, 8, "#d8a648")}</g>
    <g data-hotspot="piano">
      ${ground(400, 402, 190, 12)}
      <rect x="238" y="158" width="324" height="134" fill="${vg("#4a2e28", "#2a1815")}" stroke="#120806" stroke-width="2.6"/>
      ${bevel(254, 172, 292, 84, BLACK, 7, false, null)}${gloss(260, 178, 280, 72)}
      ${paper(338, 180, 124, 62)}<path d="M400 181V241" stroke="#d9c69c" stroke-width="1.6"/>${unknownSong(338, 180, 124)}
      <rect x="250" y="258" width="300" height="7" rx="2" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>
      ${lid}
      <path d="M236 276H564L572 292V338H228V292Z" fill="${vg("#54362e", "#2a1815")}" stroke="#120806" stroke-width="2.4"/><rect x="248" y="287" width="304" height="47" fill="#120806"/><rect x="248" y="286" width="304" height="4" fill="#a02c38"/>
      ${keys}${blacks}
      <rect x="226" y="333" width="348" height="12" rx="3" fill="${vg("#6a463c", "#2c1916")}" stroke="#120806" stroke-width="2"/>
      <rect x="244" y="345" width="312" height="52" fill="${vg("#3c241f", "#241412")}" stroke="#120806" stroke-width="2"/>${bevel(262, 351, 276, 38, BLACK, 5, false, null)}
      ${[232, 546].map((x) => `<path d="M${x} 345H${x + 22}L${x + 18} 396H${x + 4}Z" fill="${hg("#24120f", "#5a3a32", "#24120f")}" stroke="#120806" stroke-width="2"/>${knob(x + 11, 398, 6)}`).join("")}
      ${[384, 400, 416].map((x) => `<path d="M${x - 4} 388H${x + 4}L${x + 5} 400H${x - 5}Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>`).join("")}
    </g>
    <g data-hotspot="bench">
      ${ground(400, 428, 92, 8)}
      ${[326, 460].map((x) => wood(x, 380, 14, 46, CHERRY, { dir: "v", r: 2 })).join("")}${wood(316, 374, 168, 12, CHERRY, { r: 2, gloss: 0.5 })}
      <path d="M318 374Q316 358 332 358H468Q484 358 482 374Z" fill="${vg("#d8505a", "#8f2430")}" stroke="#3a0c12" stroke-width="2.2"/><path d="M332 363H466" stroke="#fff" stroke-width="2.4" opacity=".4" stroke-linecap="round"/>${[356, 400, 444].map((x) => `<circle cx="${x}" cy="367" r="2.6" fill="#5a121c"/>`).join("")}
    </g>
    <g data-hotspot="candelabra">
      ${ground(655, 402, 54)}
      <path d="M616 400Q620 386 646 384V260H664V384Q690 386 694 400Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/>${[284, 330, 368].map((y) => `<ellipse cx="655" cy="${y}" rx="13" ry="7" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
      <path d="M625 234Q626 266 655 268Q684 266 685 234" stroke="#5a3e12" stroke-width="10" fill="none"/><path d="M625 234Q626 266 655 268Q684 266 685 234" stroke="${GOLD}" stroke-width="6" fill="none"/><path d="M655 236V268" stroke="#5a3e12" stroke-width="10"/><path d="M655 236V268" stroke="${GOLD}" stroke-width="6"/>
      ${[625, 655, 685].map((x) => `${candle(x, 230, 30, true)}<path d="M${x - 11} 228H${x + 11}L${x + 7} 237H${x - 7}Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.5"/>`).join("")}
    </g>
  `, [252, 800, 5]);
}

function eastScene(s: GameState) {
  const wound = !!s.flags.boxWound;
  return wall("동쪽 · 오르골", `
    <g data-hotspot="roundHorn">${roundHorn(108, 142)}</g>
    <g data-hotspot="records">${records(258)}</g>
    <g data-hotspot="gramophone">
      ${ground(165, 402, 96)}
      ${wood(88, 312, 154, 88, CHERRY, { r: 3 })}${bevel(100, 326, 130, 58, CHERRY, 7)}${knob(165, 334, 4)}
      ${wood(94, 286, 142, 26, tone(CHERRY, 0.1), { r: 3, gloss: 0.5 })}${wood(82, 306, 166, 10, CHERRY, { r: 3, gloss: 0.5 })}
      <ellipse cx="156" cy="286" rx="56" ry="11" fill="#5a5f66" stroke="#1a1c20" stroke-width="2"/><ellipse cx="156" cy="283" rx="54" ry="10" fill="${hg("#101014", "#4a4a54", "#101014")}" stroke="#000" stroke-width="1.6"/><ellipse cx="156" cy="283" rx="38" ry="7" fill="none" stroke="#5a5a66" stroke-width="1"/><ellipse cx="156" cy="283" rx="16" ry="3.6" fill="#d8443a" stroke="#5a1410" stroke-width="1.2"/>
      <path d="M222 292Q236 268 214 252Q196 240 206 218L218 212Q212 236 228 246Q252 264 236 292Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/><path d="M214 254L176 280" stroke="#5a3e12" stroke-width="7" stroke-linecap="round"/><path d="M214 254L176 280" stroke="#f0cf7a" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M204 222Q222 150 252 110Q300 100 340 138Q352 186 326 214Q270 214 218 222Q206 232 204 222Z" fill="${dg("#f8e2a0", "#dca845", "#9a6a1e")}" stroke="#5a3e12" stroke-width="2.4" stroke-linejoin="round"/>
      <ellipse cx="300" cy="160" rx="34" ry="62" transform="rotate(-38 300 160)" fill="${dg("#6a4412", "#c08a30", "#f0cc78")}" stroke="#5a3e12" stroke-width="2.4"/><path d="M208 220Q232 172 268 122M212 224Q262 200 322 208M210 222Q250 184 290 162" stroke="#7a5418" stroke-width="1.8" fill="none" opacity=".7"/>
    </g>
    <g data-hotspot="musicBox">
      ${ground(470, 402, 118)}
      ${wood(372, 312, 196, 88, CHERRY, { r: 3 })}${bevel(384, 324, 84, 62, CHERRY, 6)}${bevel(472, 324, 84, 62, CHERRY, 6)}${knob(460, 355, 3.6)}${knob(480, 355, 3.6)}${wood(362, 298, 216, 14, CHERRY, { r: 3, gloss: 0.5 })}
      ${wound
        ? `<path d="M400 252L416 194H524L540 252Z" fill="${vg("#7a3a24", "#b8683e")}" stroke="#3b1f10" stroke-width="2.4"/><path d="M412 246L424 202H516L528 246Z" fill="#a8323e" stroke="#5e1419" stroke-width="1.6"/><text x="470" y="236" font-size="27" text-anchor="middle" fill="#ffe08a">♪ ♫</text>${glow(470, 214, 70, "#ffe08a", 0.6)}
           <rect x="404" y="248" width="132" height="22" fill="${vg("#120806", "#4a2a1c")}"/><rect x="424" y="248" width="92" height="19" rx="8" fill="${metalV("#e8b84e")}" stroke="#5a3e12" stroke-width="1.8"/>${Array.from({ length: 16 }, (_, i) => `<circle cx="${430 + i * 5.4}" cy="${252 + ((i * 5) % 11)}" r="1.5" fill="#5a3e12"/>`).join("")}`
        : `<path d="M400 254L418 234H522L540 254Z" fill="${vg("#d88a56", "#a85a34")}" stroke="#3b1f10" stroke-width="2.4"/><path d="M422 238H518" stroke="#fff" stroke-width="2" opacity=".5"/>`}
      ${wood(398, wound ? 266 : 252, 144, wound ? 34 : 48, "#b8683e", { r: 3, gloss: 0.5 })}<rect x="406" y="${wound ? 273 : 260}" width="128" height="${wound ? 20 : 32}" rx="3" fill="none" stroke="${GOLD}" stroke-width="2"/><text x="470" y="${wound ? 289 : 283}" font-size="18" text-anchor="middle" fill="#ffe08a">♪</text>
      ${wound
        ? `<path d="M540 281H560V268" stroke="#5a3e12" stroke-width="8" fill="none" stroke-linejoin="round"/><path d="M540 281H560V268" stroke="${GOLD}" stroke-width="4.6" fill="none" stroke-linejoin="round"/>${knob(560, 262, 8)}`
        : `<circle cx="543" cy="274" r="7" fill="#24120a" stroke="${GOLD}" stroke-width="3"/>`}
    </g>
    <g data-hotspot="frame">${inset(portraitArt(), 427, 68, 86, 111.3, "0 0 340 440")}${frame(427, 68, 86, 111.3, 10, "#dcaa4c")}</g>
    ${sconce(377, 124)}${sconce(568, 124)}
    <g data-hotspot="shelf">${scoreShelf(622)}</g>
  `);
}

function westScene(s: GameState) {
  const open = !!s.flags.caseOpen;
  const caseBody = `M520 400C470 400 470 330 500 300C470 260 480 200 520 180L530 90Q545 80 560 90L570 180C610 200 620 260 590 300C620 330 620 400 570 400Z`;
  const GREEN = "#4f7a4a";
  const VIOLIN = "#c8743a";
  return wall("서쪽 · 첼로 케이스", `
    <g data-hotspot="drum">${drums(78)}</g>
    <g data-hotspot="tambourine">${tambourine(92, 136)}</g>
    <g data-hotspot="triangle">${triangle(222, 114)}</g>
    <g data-hotspot="metronome">
      ${ground(210, 402, 82)}
      ${wood(150, 308, 120, 92, CHERRY, { r: 3 })}${bevel(162, 322, 96, 62, CHERRY, 7)}${knob(210, 332, 4)}${wood(142, 298, 136, 12, CHERRY, { r: 3, gloss: 0.5 })}
      <path d="M176 298L196 190Q210 178 224 190L244 298Z" fill="${hg("#8a4524", "#c87a48", "#7a3a1e")}" stroke="#3a1a0c" stroke-width="2.4" stroke-linejoin="round"/><path d="M190 284L202 204H218L230 284Z" fill="${vg("#f6e6bc", "#dcc48c")}" stroke="#5a3418" stroke-width="1.6"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${205 - i * 0.4} ${214 + i * 10}h${10 + i * 0.8}" stroke="#7a5a34" stroke-width="1.4"/>`).join("")}
      <path d="M210 288L226 204" stroke="#4a300c" stroke-width="5.4" stroke-linecap="round"/><path d="M210 288L226 204" stroke="#f0cf7a" stroke-width="2.8" stroke-linecap="round"/><path d="M213 232L230 235L227 250L211 247Z" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="1.6"/>
      <rect x="172" y="284" width="76" height="14" rx="2" fill="${vg("#c87a48", "#7a3a1e")}" stroke="#3a1a0c" stroke-width="2"/>
    </g>
    <g data-hotspot="cello">
      ${ground(545, 402, 86)}
      ${open
        ? `<path d="M520 180C476 200 472 262 494 300C470 332 470 396 514 400L520 400Z" fill="${hg(tone(GREEN, -0.3), GREEN)}" transform="translate(-34 0) skewY(-3) translate(0 26)" stroke="#142414" stroke-width="2.6"/>
           <path d="${caseBody}" fill="${GREEN}" stroke="#142414" stroke-width="3"/><path d="M522 392C480 392 482 334 510 302C482 262 492 208 528 188L536 100Q545 94 554 100L562 188C598 208 608 262 580 302C608 334 608 392 568 392Z" fill="${vg("#8f2a3c", "#5e1626")}" stroke="#2e0a12" stroke-width="2"/><path d="M530 380C500 380 500 336 522 304C500 268 508 218 536 200" fill="none" stroke="#c85a6a" stroke-width="2.4" opacity=".7"/>
           ${s.flags.crankTaken ? "" : `${glow(546, 334, 46)}<path d="M524 340H556V326" stroke="#5a3e12" stroke-width="10" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M524 340H556V326" stroke="${GOLD}" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>${knob(556, 322, 8)}`}`
        : `<path d="${caseBody}" fill="${hg(tone(GREEN, -0.24), tone(GREEN, 0.26), GREEN, tone(GREEN, -0.36))}" stroke="#142414" stroke-width="3"/><path d="M524 390C486 390 486 336 512 302C486 262 496 210 530 190L537 102Q545 97 553 102L560 190C594 210 604 262 578 302C604 336 604 390 566 390Z" fill="none" stroke="#a8d29a" stroke-width="2" opacity=".55" stroke-dasharray="6 4"/>
           <path d="M508 214C498 236 498 258 508 278M500 340C496 356 498 372 506 382" stroke="#fff" stroke-width="4" opacity=".3" stroke-linecap="round" fill="none"/>
           ${[[478, 236], [604, 236], [474, 356], [608, 356]].map(([x, y]) => `<rect x="${x - 2}" y="${y}" width="14" height="20" rx="3" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.5"/>`).join("")}
           <rect x="516" y="256" width="58" height="36" rx="5" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="2"/><rect x="522" y="262" width="46" height="24" rx="3" fill="#fff3d0" stroke="#7a5418" stroke-width="1.2"/>
           <text x="545" y="280" font-size="16" text-anchor="middle" fill="#3a1410" font-weight="bold">♩♪♫</text>`}
    </g>
    <g data-hotspot="catDoll">${catDoll(352)}</g>
    <g data-hotspot="harp">${harp(684)}</g>
    ${sconce(728, 112)}
    <g data-hotspot="violin" transform="translate(0 8)">
      <path d="M306 84L454 236" stroke="#2e1a0c" stroke-width="6" stroke-linecap="round"/><path d="M306 84L454 236" stroke="#c89058" stroke-width="3" stroke-linecap="round"/><path d="M310 92L448 234" stroke="#fff6dc" stroke-width="1.4"/>
      <path d="M380 128C356 126 348 146 358 162C364 170 362 174 356 182C342 206 352 234 380 234C408 234 418 206 404 182C398 174 396 170 402 162C412 146 404 126 380 128Z" fill="${dg(tone(VIOLIN, 0.32), VIOLIN, tone(VIOLIN, -0.3))}" stroke="#3a1a0c" stroke-width="2.6"/><path d="M362 146Q360 156 368 166M360 192Q354 212 366 224" stroke="#fff" stroke-width="3" opacity=".45" fill="none" stroke-linecap="round"/>
      <path d="M368 184q-4 10 2 20M392 184q4 10 -2 20" stroke="#3a1a0c" stroke-width="2.4" fill="none" stroke-linecap="round"/><rect x="368" y="198" width="24" height="5" rx="1" fill="#f0d8a0" stroke="#3a1a0c" stroke-width="1.2"/><path d="M374 208H386L384 228H376Z" fill="#241410"/>
      <path d="M375 78H385L386 172H374Z" fill="#3a2016" stroke="#1a0c06" stroke-width="1.6"/><path d="M372 78Q372 62 382 62Q392 64 388 74Q384 78 372 78Z" fill="${tone(VIOLIN, -0.1)}" stroke="#3a1a0c" stroke-width="2"/><path d="M366 84H374M386 90H394M366 96H374M386 102H394" stroke="#3a2016" stroke-width="4" stroke-linecap="round"/><path d="M377 80V226M380 80V226M383 80V226" stroke="#f6ecd0" stroke-width=".9"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const D = tone(CHERRY, 0.12);
  const door = s.flags.doorOpen
    ? `<rect x="330" y="150" width="140" height="252" fill="${vg("#3a2a3c", "#5a4048")}"/>
       ${Array.from({ length: 6 }, (_, i) => `<path d="M${346 + i * 9} ${388 - i * 34}H${454 - i * 9}V${402 - i * 34}H${346 + i * 9}Z" fill="${tone("#c08a54", -i * 0.09)}" stroke="#3a1f10" stroke-width="1.6"/>`).join("")}<circle cx="400" cy="176" r="12" fill="#ffe9a8"/>${glow(400, 176, 56, "#ffdf8a", 0.8)}
       <path d="M330 150L370 166V390L330 402Z" fill="${hg(tone(CHERRY, -0.3), D)}" stroke="#2e120a" stroke-width="2.4"/>`
    : `${wood(330, 150, 140, 252, D, { dir: "v", r: 0 })}
       ${bevel(346, 166, 108, 92, D, 8)}${bevel(346, 282, 108, 104, D, 8)}
       <circle cx="400" cy="212" r="25" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="2.2"/><circle cx="400" cy="212" r="19.5" fill="none" stroke="#7a5418" stroke-width="1.4"/>
       <text x="400" y="223" font-size="30" text-anchor="middle" fill="#3a1410">♪</text>
       <rect x="444" y="256" width="17" height="38" rx="4" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.5"/>${knob(452, 270, 7)}`;
  return wall("남쪽 · 문", `
    <g data-hotspot="curtain">${curtain(258, 106, 46, 290, VELVET, -1)}${curtain(496, 106, 46, 290, VELVET, 1)}</g>
    ${ground(400, 402, 112)}
    ${wood(314, 146, 17, 256, CHERRY, { dir: "v", r: 0 })}${wood(469, 146, 17, 256, CHERRY, { dir: "v", r: 0 })}
    <path d="M304 130H496L488 150H312Z" fill="${vg("#f6dc98", GOLD, "#9a6a1e")}" stroke="#5a3e12" stroke-width="2"/>
    ${rod(252, 548, 104)}
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="chairs">${seat(58)}${seat(122)}${seat(186)}</g>
    <g data-hotspot="trumpet">${trumpet(640, 118)}</g>
    <g data-hotspot="palm">${palm(738)}</g>
    <g data-hotspot="poster" transform="translate(-15 -28)">
      <rect x="100" y="100" width="150" height="200" fill="${dg("#fff6da", "#ecdcb0")}"/>
      <path d="M106 106H244V294H106Z" fill="none" stroke="#b8323c" stroke-width="2"/><path d="M106 106l12 0l-12 12ZM244 106l-12 0l12 12ZM106 294l12 0l-12 -12ZM244 294l-12 0l12 -12Z" fill="#b8323c"/>
      <text x="175" y="136" font-size="18" text-anchor="middle" fill="#8f1f2c" font-weight="bold">H의 연주회</text><path d="M126 146H224" stroke="#c9983e" stroke-width="2"/>
      ${PROGRAM.map((p, i) => `<circle cx="128" cy="${170 + i * 38}" r="14" fill="#fff" stroke="#c9983e" stroke-width="1.8"/><text x="128" y="${177 + i * 38}" font-size="22" text-anchor="middle" fill="#6a1822" font-weight="bold">${p.sym}</text>${scribble(150, 166 + i * 38, 82, 2, 9, "#a5806a")}`).join("")}
      ${frame(100, 100, 150, 200, 9, "#c99a48")}
    </g>
    <g data-hotspot="stand">
      ${ground(620, 404, 52)}
      <path d="M620 248V384M620 380L584 402M620 380L656 402M620 384V404" stroke="#14141a" stroke-width="9" stroke-linecap="round"/><path d="M620 248V384M620 380L584 402M620 380L656 402M620 384V404" stroke="#5a5a6a" stroke-width="5" stroke-linecap="round"/>${knob(620, 316, 6, "#8a8a9a")}
      <path d="M566 252H674L662 184H578Z" fill="${vg("#5a5a6a", "#2e2e3a")}" stroke="#14141a" stroke-width="2.4" stroke-linejoin="round"/><path d="M560 250H680V258H560Z" fill="${metalV("#6a6a7c")}" stroke="#14141a" stroke-width="1.8"/>
      <g transform="rotate(-3 620 220)">${paper(586, 188, 68, 60)}${scribble(594, 201, 52, 4, 9, "#8a6a48")}<text x="646" y="242" font-size="13" font-weight="bold" text-anchor="end" fill="#8f1f2c">H</text></g>
    </g>
  `);
}

/** 둥, 둥, 챙! */
function drumRoll(ctx: Ctx) {
  ctx.play("press");
  setTimeout(() => ctx.play("press"), 230);
  setTimeout(() => ctx.play("paper"), 460);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const musicroom: Room = {
  id: "musicroom",
  title: "달빛 음악실",
  intro: "붉은 벽지의 음악실에 갇혔다. 어딘가에서 오르골 소리가 들릴 것만 같다. ◀ ▶ 로 둘러보자.",
  story: toMusicRoom,
  startScene: "south",
  view3d: () => import("./musicroom3d").then((m) => m.createMusicRoom3D()),
  winMessage: "음표 열쇠를 돌리자 문이 열리고, 위로 이어지는 나무 계단에서 째깍째깍 소리가 들려온다. 음악실을 빠져나왔다!",

  items: {
    crank: { name: "돌리는 손잡이", icon: "🗝️", description: "작은 금색 손잡이. 무언가를 돌려서 감을 때 쓸 것 같다." },
    noteKey: { name: "음표 열쇠", icon: "🎵", description: "머리가 음표 모양인 은빛 열쇠." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 남쪽 */
    poster(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>H의 연주회 순서표</h3>
        <div class="letter">
          ${PROGRAM.map((p, i) => `<p><b>${i + 1}부</b> &nbsp;<span style="font-size:1.4em">${p.sym}</span> &nbsp;${p.title}</p>`).join("")}
          <p style="text-align:right">— 오늘 밤, 단 한 명의 관객을 위하여</p>
        </div>`);
      ctx.say("연주회 순서가 적힌 포스터다. 곡마다 음표 기호가 붙어 있다.");
    },
    stand(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>악보 받침대 위의 쪽지</h3>
        <div class="letter"><p>피아노는 그 노래를 잊어버렸소.<br/>하지만 오르골은 아직 기억하고 있다오.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("악보 받침대에 쪽지가 꽂혀 있다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "noteKey") {
        ctx.consume("noteKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("noteKey")) return ctx.say("가방에서 음표 열쇠를 고른 뒤 문을 눌러보자.");
      ctx.say("문에 음표(♪) 모양 열쇠 구멍이 있다.");
    },
    chairs(ctx) {
      ctx.say("푹신한 관객 의자. 오늘 밤 관객은 딱 한 명, 바로 나!");
    },
    curtain(ctx) {
      ctx.play("step");
      ctx.say("파란 커튼을 살짝 들춰 보니… 그냥 벽이다. 숨바꼭질하기 딱 좋겠다.");
    },
    trumpet(ctx) {
      ctx.play("door");
      ctx.say("길쭉한 나팔을 힘껏 불었다. 뿌우웅! …방귀 소리 같다.");
    },
    palm(ctx) {
      ctx.say("잎이 길쭉길쭉한 화분. 음악을 들으며 쑥쑥 자랐나 보다.");
    },

    /* 서쪽 */
    metronome(ctx) {
      ctx.play("beep");
      ctx.say("똑, 딱, 똑, 딱… 박자를 세어 주는 메트로놈이다.");
    },
    violin(ctx) {
      ctx.say("벽에 걸린 바이올린. 줄이 하나 끊어져 있다.");
    },
    cello(ctx) {
      if (ctx.flag("caseOpen")) {
        if (ctx.flag("crankTaken")) return ctx.say("케이스 안은 비어 있다. 첼로는 어디 간 걸까?");
        ctx.set("crankTaken");
        ctx.give("crank");
        return ctx.say("🗝️ 케이스 안에서 돌리는 손잡이를 찾았다!");
      }
      openLock(ctx, {
        id: "celloCase",
        kind: "dial",
        title: "첼로 케이스",
        desc: "꼬리표에 「연주회 순서대로」라고 적혀 있다. 칸을 누르거나 ▲▼ 로 음표를 맞춰 보자.",
        answer: PROGRAM.map((p) => p.sym),
        alphabet: CASE_SYMBOLS,
        onOpen: () => ctx.set("caseOpen"),
        success: "찰칵! 첼로 케이스가 열렸다.",
        fail: "자물쇠가 꿈쩍도 하지 않는다.",
      });
      ctx.say("첼로 케이스가 음표 자물쇠로 잠겨 있다. 「연주회 순서대로」라는 꼬리표가 달려 있다.");
    },

    drum(ctx) {
      drumRoll(ctx);
      ctx.say("둥, 둥, 챙! 배 속까지 둥둥 울린다.");
    },
    tambourine(ctx) {
      ctx.play("locked");
      ctx.say("탬버린을 흔들었다. 찰찰찰! 어깨가 들썩들썩한다.");
    },
    triangle(ctx) {
      ctx.play("select");
      ctx.say("트라이앵글을 톡 쳤다. 땡— 맑은 소리가 오래오래 남는다.");
    },
    catDoll(ctx) {
      ctx.play("beep");
      ctx.say("지휘봉을 든 고양이 인형. 똑딱 소리에 맞춰 아주 진지하게 지휘하고 있다.");
    },
    harp(ctx) {
      ctx.play("pickup");
      ctx.say("커다란 하프의 줄을 쓸어내렸다. 띠리링— 별이 쏟아지는 소리 같다.");
    },
    sconce(ctx) {
      ctx.say("따뜻한 벽등. 후— 불어도 촛불이 꺼지지 않는다.");
    },

    /* 북쪽 */
    flowers(ctx) {
      ctx.say("분홍 꽃 화분. 노래를 들려주면 더 잘 핀다고 한다.");
    },
    crest(ctx) {
      ctx.say("작은 하프 모양 장식. 누가 매일 닦은 것처럼 반짝반짝하다.");
    },
    carousel(ctx) {
      ctx.say("빙글빙글 회전목마 그림. 보고 있으니 쿵짝짝, 쿵짝짝 춤추고 싶어진다.");
    },
    window(ctx) {
      ctx.say("둥근 창 밖으로 커다란 보름달이 떠 있다.");
    },
    bench(ctx) {
      ctx.say("피아노 의자. 앉으면 삐걱 소리가 난다.");
    },
    candelabra(ctx) {
      ctx.say("세 갈래 촛대에 촛불이 흔들린다.");
    },
    piano(ctx) {
      if (ctx.flag("pianoOpen")) {
        if (ctx.flag("keyTaken")) return ctx.say("피아노 뚜껑 안은 비어 있다.");
        ctx.set("keyTaken");
        ctx.give("noteKey");
        return ctx.say("🎵 피아노 뚜껑 안에서 음표 열쇠를 찾았다!");
      }
      // 쉬움: 앞의 음은 이미 쳐 두었고, 다른 음을 눌러도 맞은 데까지는 남는다
      const k = gift(ctx, MELODY.length);
      const played: string[] = MELODY.slice(0, k);
      const name = (id: string) => KEYS.find((k) => k.id === id)!.name;
      ctx.openModal(
        `<h3>피아노</h3>${giftNote(k, "초록색 음은 이미 쳤어요. 그다음 음부터 쳐 보세요!")}
         <div class="keypad-display piano-display" id="piano-display">♪</div>
         <div class="piano">${KEYS.map((k) => `<button type="button" data-note="${k.id}"><span>${k.name}</span></button>`).join("")}</div>
         <p class="small-note">건반을 눌러 연주해보자.</p>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#piano-display")!;
          const show = () => (display.innerHTML = MELODY.map((_, i) => (i < played.length ? `<span class="lk-ok">${name(played[i])}</span>` : "?")).join(" "));
          if (k) show();
          root.querySelectorAll<HTMLButtonElement>("[data-note]").forEach((b) =>
            b.addEventListener("click", () => {
              const n = b.dataset.note!;
              playNote(n);
              if (ctx.flag("pianoOpen")) return;
              if (k) {
                if (n === MELODY[played.length]) played.push(n);
                root.querySelector(".small-note")!.textContent = n === played[played.length - 1] ? "좋아, 맞았다!" : `${name(n)}? 다른 음인 것 같다. 초록색은 그대로 있으니 다시 쳐 보자.`;
                show();
              } else {
                played.push(n);
                if (played.length > MELODY.length) played.shift();
                display.textContent = played.map(name).join(" ");
              }
              if (played.join() === MELODY.join()) {
                ctx.set("pianoOpen");
                setTimeout(() => {
                  ctx.play("unlock");
                  ctx.effect("flash");
                  if (display.isConnected) ctx.closeModal(); // 그새 다른 창을 열었으면 그 창은 그대로 둔다
                  ctx.say("마지막 음이 울리자 피아노 윗뚜껑이 스르륵 열렸다!");
                  ctx.update();
                }, 600);
              }
            })
          );
        }
      );
      ctx.say("낡은 피아노. 건반마다 음 이름이 붙어 있다. 그런데 악보에는 물음표만 다섯 개… 어떤 노래일까?");
    },

    /* 동쪽 */
    gramophone(ctx) {
      ctx.say("옛날 레코드 기계. 바늘이 부러져 소리를 낼 수 없다.");
    },
    frame(ctx) {
      ctx.openModal(`<h3>액자 속 그림</h3>
        <div style="max-width:270px;margin:0 auto;border:9px solid #d9a646;border-radius:4px;line-height:0;box-shadow:0 0 0 2px #6a4412">${svg(portraitArt(), "0 0 340 440")}</div>
        <p style="text-align:center;margin:12px 0 0">「H, 첫 연주회에서」</p>`);
      ctx.say("첼로를 켜는 아이의 그림. 'H, 첫 연주회에서' 라고 적혀 있다. 맨 앞줄에서 양 갈래 머리 아이가 손뼉을 치고 있다.");
    },
    roundHorn(ctx) {
      ctx.play("door");
      ctx.say("달팽이처럼 돌돌 말린 나팔. 뿌우우— 코끼리가 대답할 것 같다.");
    },
    records(ctx) {
      ctx.play("paper");
      ctx.say("레코드판 상자. 「코끼리의 낮잠」, 「비 오는 날 춤추기」… 제목이 다 재미있다.");
    },
    shelf(ctx) {
      ctx.play("paper");
      ctx.say("악보가 가득한 책꽂이. 위에 앉은 곱슬머리 음악가가 「쉿, 조용히!」 하는 것 같다.");
    },
    musicBox(ctx) {
      if (!ctx.flag("boxWound")) {
        if (ctx.selected() === "crank") {
          ctx.consume("crank");
          ctx.set("boxWound");
        } else {
          ctx.play("locked");
          if (ctx.has("crank")) return ctx.say("가방에서 돌리는 손잡이를 고르고 오르골을 눌러보자.");
          return ctx.say("예쁜 오르골. 옆구리에 손잡이를 끼우는 구멍이 비어 있다.");
        }
      }
      playMelody();
      ctx.openModal(`<h3>오르골</h3>
        ${svg(pinGrid(10, 10, 360, 200, "#f1e6d2"), "0 0 380 240")}
        <p>뚜껑이 열리며 맑은 노래가 흘러나온다. 돌아가는 원통에 핀 다섯 개가 박혀 있다.</p>
        <button type="button" id="box-again">🎶 다시 듣기</button>`,
        (root) => root.querySelector("#box-again")!.addEventListener("click", playMelody));
      ctx.update();
      ctx.say("오르골이 노래한다. 원통의 핀이 어떤 음을 치는지 잘 봐두자.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ program: PROGRAM, melody: MELODY } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    if (f.keyTaken)
      return [
        "음표 모양 열쇠 구멍을 어디서 봤더라?",
        "남쪽 문에 ♪ 모양 열쇠 구멍이 있어.",
        "음표 열쇠를 고르고 남쪽 문을 눌러!",
      ];
    if (f.pianoOpen)
      return ["피아노에서 뭔가 열렸지?", "피아노 윗뚜껑 안에 열쇠가 있어.", "북쪽 피아노를 눌러 음표 열쇠를 챙겨."];
    if (!f.caseOpen)
      return [
        "서쪽 첼로 케이스 자물쇠엔 음표 기호가 들어가. 이 방 어딘가에 음표 기호가 줄지어 적힌 곳이 있어.",
        "남쪽 벽 'H의 연주회' 포스터에 1부·2부·3부 곡마다 음표 기호가 붙어 있어. 그 순서대로 케이스 칸을 맞춰.",
        `첼로 케이스 세 칸을 ${PROGRAM.map((p) => p.sym).join(" · ")} 로 맞추고 '열기'.`,
      ];
    if (!f.crankTaken)
      return ["열린 첼로 케이스 안을 살펴봐.", "케이스 안에 작은 금색 손잡이가 있어.", "서쪽의 열린 첼로 케이스를 눌러 돌리는 손잡이를 챙겨."];
    if (!f.boxWound)
      return [
        "돌려서 감아야 하는 물건이 이 방에 있어.",
        "동쪽 오르골 옆구리에 손잡이 끼우는 구멍이 비어 있어.",
        "돌리는 손잡이를 고르고 동쪽 오르골을 눌러.",
      ];
    return [
      "악보 받침대 쪽지에 '피아노는 그 노래를 잊었고, 오르골은 기억한다'고 했지.",
      "오르골 원통의 핀 다섯 개를 1번부터 읽어. 핀의 높이가 왼쪽에 적힌 음 이름이야. 그 음들을 북쪽 피아노로 똑같이 쳐.",
      `북쪽 피아노에서 ${MELODY.map((n) => KEYS.find((k) => k.id === n)!.name).join(" · ")} 차례로 쳐.`,
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 40,
    tagline: "달빛 아래, 잊힌 노래를 되살려라",
  },
};
