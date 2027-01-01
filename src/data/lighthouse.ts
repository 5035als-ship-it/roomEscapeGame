import { gift, giftNote } from "../engine/easy";
import type { Ctx, GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toLighthouse } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, bricks, defs, dg, frame, glow, grain, ground, hg, knob, light, metal, metalV, moulding, panelling, paper, pattern, rng, scribble, slab, table, tone, vg, wood } from "../engine/paint";
import { FLAGS, flagSvg, LIGHTHOUSE_WORD } from "./cabin";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 하나의 마지막 편지. 줄마다 첫 글자를 모으면 장난감 등대 서랍의 답 */
export let LETTER_LINES = ["같은 달을 보고 있을까?", "이 섬은 별이 참 많아.", "놀러 오면 제일 좋은 방을 줄게.", "자, 그럼 또 쓸게."];
export let DRAWER_WORD = LETTER_LINES.map((l) => l[0]); // 같·이·놀·자
/** 글자 바퀴 네 개에 똑같이 새겨진 글자들 */
export let WHEEL_LETTERS = ["별", "이", "달", "자", "섬", "같", "봐", "놀", "또", "줘"];
const WHEEL_START = ["0", "4", "2", "8"];

/** 색 고리에 칠할 수 있는 색 */
export const PAINTS = [
  { name: "빨강", c: "#dc4438" },
  { name: "노랑", c: "#f6c93e" },
  { name: "하양", c: "#f3f0e6" },
  { name: "파랑", c: "#3f82d6" },
  { name: "초록", c: "#3fa066" },
];
/** 등대의 다섯 부분 (위에서부터) 과 진짜 등대 색 */
export const PARTS = ["지붕", "불빛", "몸통", "띠", "몸통"];
export let RING_ANSWER = [0, 1, 2, 0, 2]; // 빨강 노랑 하양 빨강 하양
const RING_START = ["3", "4", "1", "3", "4"];

/** 배가 온 날. 언제나 같은 날수를 두고 온다 */
export let SHIP_DAYS = [3, 8, 13, 18];
const nextDays = () => [1, 2].map((k) => SHIP_DAYS[3] + (SHIP_DAYS[1] - SHIP_DAYS[0]) * k); // 23, 28
export let TODAY = 20;
const cabinetCode = () => nextDays().join(""); // "2328"

/** 다시 할 때 바뀌는 답 (0 = 처음 답). 창문 글자 H 는 이야기라서 그대로 둔다 */
const VERSIONS = [
  { lines: LETTER_LINES, wheel: WHEEL_LETTERS, rings: [0, 1, 2, 0, 2], roof: "빨간", ships: [3, 8, 13, 18], today: 20 },
  {
    lines: ["또 편지를 써.", "만나면 바다부터 보여 줄게.", "나는 날마다 창가에서 배를 기다려.", "자, 그럼 안녕!"],
    wheel: ["별", "나", "달", "만", "섬", "또", "봐", "자", "해", "배"],
    rings: [4, 1, 2, 4, 2], // 초록 노랑 하양 초록 하양
    roof: "초록",
    ships: [5, 9, 13, 17],
    today: 19,
  },
  {
    lines: ["배가 오는 날은 언덕에 올라가.", "타박타박 걸으면 금방이야.", "고래가 인사하는 날도 있어.", "와, 오늘은 별이 참 많다!"],
    wheel: ["별", "고", "달", "와", "섬", "배", "봐", "해", "너", "타"],
    rings: [2, 1, 0, 2, 0], // 하양 노랑 빨강 하양 빨강
    roof: "하얀",
    ships: [12, 15, 18, 21],
    today: 22,
  },
];
/** 열린 지붕을 부르는 말 */
let ROOF_WORD = VERSIONS[0].roof;

/** 저택의 창문 3×3. 켜진 창문이 글자 H 를 그린다 */
export const H_LIGHTS = "101111101";
/** 줄 감는 바퀴를 이만큼 돌리면 등불이 끝까지 올라간다 */
export const LIFT_FULL = 4;

/* ───────────────────────── 지금 상태 읽기 ───────────────────────── */

export const wheelsOf = (s: GameState) => (s.flags.drawerOpen ? DRAWER_WORD.map((c) => String(WHEEL_LETTERS.indexOf(c))) : s.inputs.wheels ?? WHEEL_START);
export const ringsOf = (s: GameState) => (s.flags.roofOpen ? RING_ANSWER.map(String) : s.inputs.rings ?? RING_START);
export const liftOf = (s: GameState) => (s.flags.lampUp ? LIFT_FULL : Math.min(LIFT_FULL, Number(s.inputs.lift?.[0]) || 0));
export const panelOf = (s: GameState) => (s.flags.doorOpen ? [...H_LIGHTS] : s.inputs.panel ?? [..."000000000"]);
export const letterOf = (i: string) => WHEEL_LETTERS[Number(i)] ?? "별";
export const paintOf = (i: string) => PAINTS[Number(i)] ?? PAINTS[2];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

/** 그림 조각을 SVG 한 장으로 (3D 도 이 그림들을 벽에 붙인다) */
export const svg = (inner: string, viewBox = "0 0 800 500", attr = "") => `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" ${attr}>${inner}${defs()}</svg>`;
const n1 = (v: number) => +v.toFixed(1);
const text = (x: number, y: number, t: string, size: number, fill = "#3b2a1a", o = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${o}>${t}</text>`;

const BLUE = "#2f6f9e"; // 바다색 가구
const TEAL = "#4b9aa2"; // 벽 아래 판자
const OAK = "#b27a48";
const PINE = "#d2a266"; // 장난감 등대의 나무
const GOLD = "#e0b354";
const IRON = "#5c6873";
const NIGHT = ["#142a62", "#2a4c92", "#6f8fc4"];

export const starPath = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const q = i % 2 ? r * 0.44 : r;
    return `${n1(x + Math.cos(a) * q)} ${n1(y + Math.sin(a) * q)}`;
  }).join("L")}Z`;

function stars(x: number, y: number, w: number, h: number, n: number, seed: number) {
  const r = rng(seed);
  return `<g fill="#fff">${Array.from({ length: n }, (_, i) => `<circle cx="${n1(x + r() * w)}" cy="${n1(y + r() * h)}" r="${n1(i % 7 ? 0.7 + r() : 1.8)}" opacity="${n1(0.45 + r() * 0.55)}"/>`).join("")}</g>`;
}

/** 진짜 등대 (우표·그림·창밖). cx = 가운데, base = 바닥, h = 키. 색은 RING_ANSWER 그대로 */
export function realTower(cx: number, base: number, h: number, o: { line?: number; glow?: boolean; rings?: number[] } = {}) {
  const k = h / 100;
  const y = (v: number) => n1(base - h + v * k);
  const x = (v: number) => n1(cx + v * k);
  const lw = o.line ?? Math.max(0.8, 1.3 * k);
  const [roof, lamp, top, band, low] = (o.rings ?? RING_ANSWER).map((i) => PAINTS[i].c);
  const half = (v: number) => 11 + ((v - 40) / 60) * 7;
  const part = (a: number, b: number, c: string) =>
    `<path d="M${x(-half(a))} ${y(a)}Q${cx} ${y(a + 3)} ${x(half(a))} ${y(a)}L${x(half(b))} ${y(b)}Q${cx} ${y(b + 3)} ${x(-half(b))} ${y(b)}Z" fill="${hg(tone(c, -0.24), tone(c, 0.3), c, tone(c, -0.3))}" stroke="#4a2c22" stroke-width="${lw}" stroke-linejoin="round"/>`;
  return `${o.glow ? glow(cx, y(29), 34 * k, "#fff0a8", 0.95) : ""}${part(80, 100, low)}${part(60, 80, band)}${part(40, 60, top)}
    <rect x="${x(-8)}" y="${y(20)}" width="${n1(16 * k)}" height="${n1(18 * k)}" fill="${vg(tone(lamp, 0.5), lamp)}" stroke="#4a2c22" stroke-width="${lw}"/><path d="M${x(-2.6)} ${y(20)}V${y(38)}M${x(2.6)} ${y(20)}V${y(38)}" stroke="#4a2c22" stroke-width="${n1(lw * 0.7)}"/>
    <rect x="${x(-14.5)}" y="${y(37)}" width="${n1(29 * k)}" height="${n1(4 * k)}" rx="${n1(k)}" fill="${metalV("#7d8b96")}" stroke="#4a2c22" stroke-width="${lw}"/>
    <path d="M${x(-13)} ${y(20)}Q${x(-8)} ${y(6)} ${cx} ${y(3)}Q${x(8)} ${y(6)} ${x(13)} ${y(20)}Q${cx} ${y(23)} ${x(-13)} ${y(20)}Z" fill="${hg(tone(roof, -0.24), tone(roof, 0.3), roof, tone(roof, -0.3))}" stroke="#4a2c22" stroke-width="${lw}" stroke-linejoin="round"/><circle cx="${cx}" cy="${y(2)}" r="${n1(2.2 * k)}" fill="${GOLD}" stroke="#4a2c22" stroke-width="${lw}"/>`;
}

/** 저택. 창문 3×3 (on 은 켜진 창문 아홉 글자). (cx, base) 가 밑변 가운데, w 는 폭 */
function mansion(cx: number, base: number, w: number, on: string, wall = "#5a4a78") {
  const k = w / 160;
  const x = (v: number) => n1(cx + v * k);
  const y = (v: number) => n1(base - v * k);
  const line = `stroke="#2a2148" stroke-width="${n1(2.2 * k)}" stroke-linejoin="round"`;
  let win = "";
  for (let i = 0; i < 9; i++) {
    const [wx, wy] = [-46 + (i % 3) * 46, 128 - Math.floor(i / 3) * 42];
    const lit = on[i] === "1";
    win += `${lit ? `<circle cx="${x(wx)}" cy="${y(wy - 13)}" r="${n1(27 * k)}" fill="${light("#ffe27a", 0.85)}"/>` : ""}<g class="${lit ? "lh-win" : ""}"><rect x="${x(wx - 13)}" y="${y(wy)}" width="${n1(26 * k)}" height="${n1(28 * k)}" rx="${n1(3 * k)}" fill="${lit ? vg("#fffbd0", "#ffd83e") : "#1b1838"}" ${line}/><path d="M${x(wx)} ${y(wy)}V${y(wy - 28)}M${x(wx - 13)} ${y(wy - 14)}H${x(wx + 13)}" stroke="${lit ? "#b98a1e" : "#3a3460"}" stroke-width="${n1(1.8 * k)}"/></g>`;
  }
  return `<rect x="${x(44)}" y="${y(196)}" width="${n1(16 * k)}" height="${n1(40 * k)}" fill="${tone(wall, -0.2)}" ${line}/><rect x="${x(-76)}" y="${y(138)}" width="${n1(152 * k)}" height="${n1(138 * k)}" fill="${vg(tone(wall, 0.12), tone(wall, -0.12))}" ${line}/><path d="M${x(-88)} ${y(136)}L${x(-52)} ${y(182)}H${x(52)}L${x(88)} ${y(136)}Z" fill="${vg("#6a3f5e", "#4e2f52")}" ${line}/>${win}<path d="M${x(-88)} ${y(0)}H${x(88)}" ${line}/>`;
}

/** 밤바다. on = 등대 불이 켜졌는지 */
export function seaView(x: number, y: number, w: number, h: number, on: boolean) {
  const X = (t: number) => n1(x + w * t);
  const Y = (t: number) => n1(y + h * t);
  const waves = Array.from({ length: 9 }, (_, i) => {
    const t = 0.66 + i * 0.038;
    const s = 0.05 + i * 0.012;
    return `<path d="M${X(((i * 37) % 60) / 100)} ${Y(t)}q${n1(w * s)} ${n1(-h * 0.014)} ${n1(w * s * 2)} 0t${n1(w * s * 2)} 0" stroke="#cfe6ff" stroke-width="${n1(1 + i * 0.12)}" opacity="${n1(0.22 + i * 0.04)}" fill="none"/>`;
  }).join("");
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg(...NIGHT)}"/>${stars(x, y, w, h * 0.52, Math.round((w * h) / 420), 9)}
    ${glow(X(0.24), Y(0.22), h * 0.24, "#fff1c0", 0.7)}<circle cx="${X(0.24)}" cy="${Y(0.22)}" r="${n1(h * 0.085)}" fill="${ball("#ffefb4")}"/>
    <path d="M${X(0.52)} ${Y(0.64)}Q${X(0.66)} ${Y(0.47)} ${X(0.78)} ${Y(0.5)}T${X(1)} ${Y(0.6)}V${Y(0.66)}H${X(0.5)}Z" fill="${vg("#33477e", "#22305e")}"/>
    ${mansion(X(0.76), Y(0.515), w * 0.09, on ? H_LIGHTS : "000000000", on ? "#6a5a8c" : "#2c2a54")}
    <rect x="${x}" y="${Y(0.62)}" width="${w}" height="${n1(h * 0.38)}" fill="${vg("#4a76ac", "#234a80", "#163460")}"/>
    <path d="M${X(0.19)} ${Y(0.63)}H${X(0.29)}L${X(0.34)} ${Y(1)}H${X(0.12)}Z" fill="#ffeeb0" opacity=".2"/>${waves}
    ${on ? `<path d="M${X(0)} ${Y(0.02)}L${X(0.74)} ${Y(0.44)}L${X(0.86)} ${Y(0.56)}L${X(0)} ${Y(0.36)}Z" fill="${hg("#fff6c0", "#ffe88a")}" opacity=".42"/>` : ""}`;
}

/** 배 오는 날 달력. 300×340 */
export function calendarArt() {
  const cell = (d: number): [number, number] => [40 + ((d + 1) % 7) * 36.6, 142 + Math.floor((d + 1) / 7) * 35];
  const boat = (x: number, y: number, k: number, c: string) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-14 2H14L9 10H-9Z" fill="${c}" stroke="#4a2c22" stroke-width="1.6" stroke-linejoin="round"/><path d="M0 0V-18L12 -3Z" fill="#fff" stroke="#4a2c22" stroke-width="1.6" stroke-linejoin="round"/><path d="M0 0V-14L-8 -3Z" fill="#ffe9b0" stroke="#4a2c22" stroke-width="1.4" stroke-linejoin="round"/></g>`;
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = i + 1;
    const [x, y] = cell(d);
    const ship = SHIP_DAYS.includes(d);
    return `${d === TODAY ? `<rect x="${n1(x - 16)}" y="${y - 21}" width="32" height="32" rx="6" fill="#bfe0f4" stroke="#2f6f9e" stroke-width="2"/>` : ""}${ship ? `<circle cx="${n1(x)}" cy="${y - 5}" r="15.5" fill="#ffe3da" stroke="#d0342a" stroke-width="3.4"/>` : ""}${text(n1(x), y + 1, String(d), 18, (d + 1) % 7 === 0 ? "#c8372d" : "#33302c", `font-weight="${ship || d === TODAY ? 800 : 600}"`)}`;
  }).join("");
  return `<rect width="300" height="340" fill="${dg("#fffaf0", "#f0e6cc")}"/>
    <rect width="300" height="76" fill="${vg("#2c5f94", "#5fa0cc")}"/><path d="M0 64q15 -9 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0V76H0Z" fill="#fff" opacity=".55"/>
    ${boat(40, 50, 1.5, "#d0443c")}${text(164, 45, "배 오는 날", 32, "#fff", `font-weight="800"`)}
    <rect x="12" y="84" width="276" height="22" rx="4" fill="#e6dcc0"/>${[..."일월화수목금토"].map((c, i) => text(n1(40 + i * 36.6), 101, c, 15, i ? "#5a4a36" : "#c8372d", `font-weight="700"`)).join("")}
    ${days}
    <path d="M12 304H288" stroke="#c9b48a" stroke-width="1.6" stroke-dasharray="5 4"/>
    <circle cx="30" cy="321" r="8" fill="#ffe3da" stroke="#d0342a" stroke-width="2.6"/>${text(80, 327, "배가 온 날", 15, "#4a3a2a", `font-weight="700"`)}<rect x="178" y="313" width="16" height="16" rx="4" fill="#bfe0f4" stroke="#2f6f9e" stroke-width="1.8"/>${text(218, 327, "오늘", 15, "#4a3a2a", `font-weight="700"`)}`;
}

/** 등대 우표. (x, y) 왼쪽 위, w 는 폭 (높이는 1.3배). 첫 방 초대장에도 붙어 있어서, rings 를 안 주면 늘 처음 색이다 */
export function stampArt(x: number, y: number, w: number, rings = VERSIONS[0].rings) {
  const k = w / 100;
  const h = 130;
  const holes: string[] = [];
  for (let i = 0; i < 10; i++) for (const yy of [0, h]) holes.push(`<circle cx="${5 + i * 10}" cy="${yy}" r="3.1"/>`);
  for (let i = 0; i < 13; i++) for (const xx of [0, 100]) holes.push(`<circle cx="${xx}" cy="${5 + i * 10}" r="3.1"/>`);
  return `<g transform="translate(${x} ${y}) scale(${k})"><rect x="2" y="3" width="100" height="${h}" fill="#000" opacity=".22"/><rect width="100" height="${h}" fill="#fffdf6"/><g fill="#dccba4">${holes.join("")}</g>
    <rect x="8" y="8" width="84" height="114" fill="${vg("#3f64ac", "#a9c8ea")}"/>${stars(10, 10, 80, 46, 12, 5)}<path d="M8 100Q30 92 50 98T92 96V122H8Z" fill="${vg("#4f9ad0", "#2c6aa4")}"/><path d="M26 112Q50 94 76 112L82 122H20Z" fill="#8c7a62" stroke="#4a3a2a" stroke-width="1.4"/>
    ${realTower(50, 111, 98, { rings })}</g>`;
}

/** 편지 봉투: 큰 등대 우표와 색 이름. 360×216 */
export function envelopeArt() {
  // 우표 속 등대의 다섯 부분이 있는 높이 (stampArt 의 자리와 같게)
  const [sx, sy, sw] = [236, 14, 108];
  const k = sw / 100;
  const at = [12, 29, 50, 70, 90].map((v) => sy + (111 - 98 + v * 0.98) * k);
  const names = RING_ANSWER.map((c, i) => {
    const y = 26 + i * 29;
    const p = PAINTS[c];
    return `<path d="M228 ${y}L${sx + 50 * k - 12} ${n1(at[i])}" stroke="#6b4a2a" stroke-width="1.6" fill="none"/><circle cx="${n1(sx + 50 * k - 12)}" cy="${n1(at[i])}" r="2.6" fill="#6b4a2a"/><rect x="132" y="${y - 12}" width="96" height="24" rx="12" fill="#fffaf0" stroke="#6b4a2a" stroke-width="1.4"/><circle cx="146" cy="${y}" r="7.5" fill="${p.c}" stroke="#4a3a2a" stroke-width="1.3"/>${text(191, y + 5.5, `${p.name} ${PARTS[i]}`, 15.5, "#3b2a1a", `font-weight="700"`)}`;
  }).join("");
  return `<rect x="4" y="6" width="352" height="208" rx="5" fill="#000" opacity=".25"/><rect x="2" y="2" width="354" height="208" rx="5" fill="${dg("#fff7e2", "#eddcb4")}" stroke="#a98a55" stroke-width="2"/><path d="M4 4L120 96L4 208" fill="none" stroke="#d9c496" stroke-width="2"/>
    ${stampArt(sx, sy, sw, RING_ANSWER)}${names}
    <text x="24" y="186" font-size="21" font-weight="700" fill="#2c3f78">하루 오빠에게</text><text x="190" y="190" font-size="14" fill="#6b4a2a">바다별섬 등대에서, 하나가</text>`;
}

/** 편지 내용. 줄 첫 글자만 조금 크게 쓰는 것이 하나의 버릇이다 */
const letterHtml = () => `<div class="letter" style="padding:16px 14px">${svg(envelopeArt(), "0 0 360 216")}
  <div style="margin-top:12px;font-size:1.14em;line-height:2">${LETTER_LINES.map((l) => `<div><b style="font-size:1.22em;color:#2c3f78">${l[0]}</b>${l.slice(1)}</div>`).join("")}<div style="text-align:right">— 하나</div></div></div>`;

/** 벽에 거는 그림 「등대가 지키는 바다」 200×150 */
export const paintingArt = () => `<rect width="200" height="150" fill="${vg("#25407e", "#6a7cc0", "#f0b48c")}"/>${stars(6, 4, 188, 52, 26, 3)}
  <path d="M148 47L-6 10V44Z" fill="#fff3b4" opacity=".55"/><path d="M148 47L204 34V62Z" fill="#fff3b4" opacity=".5"/>
  <rect y="92" width="200" height="58" fill="${vg("#5f9cc8", "#1f5288")}"/>${[100, 110, 121, 133, 144].map((y, i) => `<path d="M${-12 + i * 7} ${y}q12 -5 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0" stroke="#dff2ff" stroke-width="${1.2 + i * 0.35}" opacity=".6" fill="none"/>`).join("")}
  <path d="M112 104Q122 88 148 86Q176 88 190 106L196 116H106Z" fill="${vg("#8a7a66", "#5a4c40")}" stroke="#3a2c22" stroke-width="1.6"/>${realTower(148, 92, 74, { glow: true })}
  <g transform="translate(52 108)"><path d="M-22 2H22L14 14H-14Z" fill="${vg("#c8743a", "#8a4a20")}" stroke="#3a2010" stroke-width="1.6"/><path d="M0 0V-34L20 -4Z" fill="#fffaf0" stroke="#3a2010" stroke-width="1.5"/><path d="M-3 0V-27L-17 -4Z" fill="#ffe2a8" stroke="#3a2010" stroke-width="1.5"/></g>
  <path d="M84 60q5 -6 10 0q5 -6 10 0M66 46q4 -5 8 0q4 -5 8 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`;

/* ───────────────────────── 장난감 등대 (400×548) ───────────────────────── */

const CX = 200;
const RING_TOP = 70;
const RING_H = 56;
const BASE_Y = 366;
/** 탑 몸통 반폭 */
const hw = (y: number) => 56 + ((y - 182) / 168) * 20;

/** 색 고리 한 칸 */
function ringArt(i: number, c: string) {
  const [y0, y1] = [RING_TOP + i * RING_H, RING_TOP + (i + 1) * RING_H];
  const fill = hg(tone(c, -0.34), tone(c, 0.34), c, tone(c, -0.12), tone(c, -0.42));
  const line = tone(c, -0.66);
  if (i === 0)
    return `<path d="M${CX} ${y0 + 4}V${y0 - 6}" stroke="#5a3e12" stroke-width="5"/><circle cx="${CX}" cy="${y0 - 8}" r="8" fill="${ball(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      <path d="M140 ${y1 - 6}Q172 ${y0 + 20} 186 ${y0 + 4}Q200 ${y0 - 3} 214 ${y0 + 4}Q228 ${y0 + 20} 260 ${y1 - 6}Q200 ${y1 + 8} 140 ${y1 - 6}Z" fill="${fill}" stroke="${line}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M172 ${y1 - 8}Q188 ${y0 + 22} 194 ${y0 + 5}M228 ${y1 - 8}Q212 ${y0 + 22} 206 ${y0 + 5}M200 ${y1 - 5}V${y0 + 3}" stroke="${line}" stroke-width="1.8" fill="none" opacity=".5"/>
      <path d="M138 ${y1 - 8}Q200 ${y1 + 8} 262 ${y1 - 8}V${y1 - 1}Q200 ${y1 + 15} 138 ${y1 - 1}Z" fill="${hg(tone(GOLD, -0.3), tone(GOLD, 0.4), GOLD, tone(GOLD, -0.4))}" stroke="#5a3e12" stroke-width="1.6"/>`;
  if (i === 1) {
    const lit = c === PAINTS[RING_ANSWER[1]].c;
    return `${lit ? glow(CX, y0 + 26, 76, "#ffe88a", 0.75) : ""}<rect x="160" y="${y0}" width="80" height="${RING_H - 8}" fill="${hg(tone(c, -0.24), tone(c, 0.5), tone(c, 0.12), tone(c, -0.3))}" stroke="${line}" stroke-width="2.4"/>
      <path d="M176 ${y0 + 3}V${y1 - 12}" stroke="#fff" stroke-width="6" opacity=".4"/>
      ${[160, 186.5, 213.5, 240].map((x) => `<path d="M${x} ${y0}V${y1 - 8}" stroke="#5a3e12" stroke-width="5"/><path d="M${x} ${y0}V${y1 - 8}" stroke="${GOLD}" stroke-width="2.4"/>`).join("")}
      <path d="M128 ${y1 - 9}Q200 ${y1 - 1} 272 ${y1 - 9}V${y1 - 1}Q200 ${y1 + 9} 128 ${y1 - 1}Z" fill="${hg("#7a5418", "#ffe6a0", GOLD, "#7a5418")}" stroke="#5a3e12" stroke-width="1.8"/>
      ${[134, 150, 250, 266].map((x) => `<path d="M${x} ${y1 - 8}V${y1 - 25}" stroke="#5a3e12" stroke-width="3"/>`).join("")}<path d="M132 ${y1 - 26}H157M243 ${y1 - 26}H268" stroke="#5a3e12" stroke-width="4" stroke-linecap="round"/><path d="M132 ${y1 - 26.5}H157M243 ${y1 - 26.5}H268" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  const [a, b] = [hw(y0), hw(y1)];
  const grip = [0.93, 0.85, 0.76].flatMap((t) => [-t, t]).map((t) => `M${n1(CX + a * t)} ${n1(y0 + 12 + 6 * (1 - Math.abs(t)))}L${n1(CX + b * t)} ${n1(y1 - 8 + 6 * (1 - Math.abs(t)))}`).join("");
  const door = i === 4 ? `<path d="M184 ${y1 + 4}V${y0 + 26}Q200 ${y0 + 6} 216 ${y0 + 26}V${y1 + 4}Z" fill="${vg("#4a7fb4", "#2c5686")}" stroke="#1c3252" stroke-width="2"/><path d="M200 ${y0 + 17}V${y1 + 4}" stroke="#1c3252" stroke-width="1.4"/><circle cx="208" cy="${y0 + 37}" r="2.4" fill="${GOLD}"/>` : `<path d="M189 ${y0 + 44}V${y0 + 26}Q200 ${y0 + 13} 211 ${y0 + 26}V${y0 + 44}Z" fill="${vg("#24406e", "#5a86b8")}" stroke="#2a2420" stroke-width="2"/><path d="M200 ${y0 + 19}V${y0 + 44}M189 ${y0 + 32}H211" stroke="#fff6dc" stroke-width="1.8"/>`;
  return `<path d="M${n1(CX - a)} ${y0}Q${CX} ${y0 + 12} ${n1(CX + a)} ${y0}L${n1(CX + b)} ${y1}Q${CX} ${y1 + 12} ${n1(CX - b)} ${y1}Z" fill="${fill}" stroke="${line}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${grip}" stroke="${line}" stroke-width="2.2" opacity=".42"/><path d="M${n1(CX - a + 3)} ${y0 + 5}Q${CX} ${y0 + 16} ${n1(CX + a - 3)} ${y0 + 5}" fill="none" stroke="#fff" stroke-width="2.4" opacity=".5"/>${door}`;
}

/** 겉껍질(나무 등대)의 왼쪽 반. 이음매는 x=200 */
const HALF_SHELL = "M200 54Q190 55 184 63Q146 78 136 116Q135 124 142 124H152V164H116V181H130L106 362H200Z";

/** 닫힌 겉껍질: 색칠하지 않은 나무 등대 */
function shellClosed() {
  const side = (flip: boolean) => `<g${flip ? ` transform="matrix(-1 0 0 1 400 0)"` : ""}>
    <path d="${HALF_SHELL}" fill="${flip ? hg(tone(PINE, -0.42), tone(PINE, -0.12), PINE) : hg(tone(PINE, -0.3), tone(PINE, 0.26), PINE)}" stroke="#5a3818" stroke-width="3" stroke-linejoin="round"/>
    <path d="${HALF_SHELL}" fill="${grain("v")}"/>
    <path d="M136 117Q165 127 200 128" fill="none" stroke="#5a3818" stroke-width="2.4"/><path d="M160 116Q164 82 190 62M182 121Q184 86 196 60" fill="none" stroke="#5a3818" stroke-width="1.8" opacity=".5"/>
    <path d="M118 166H200M118 180H200" stroke="#5a3818" stroke-width="2" opacity=".6"/><path d="M119 169H200" stroke="#fff" stroke-width="2" opacity=".4"/>
    ${[121, 134, 147].map((x) => `<path d="M${x} 164V146" stroke="#5a3818" stroke-width="3.4"/>`).join("")}<path d="M118 145H152" stroke="#5a3818" stroke-width="5" stroke-linecap="round"/><path d="M119 144.4H151" stroke="${tone(PINE, 0.25)}" stroke-width="2" stroke-linecap="round"/>
    <path d="M122 242Q158 252 200 253M114 300Q152 311 200 312" fill="none" stroke="#5a3818" stroke-width="2.4" opacity=".6"/><path d="M122 246Q158 256 200 257M114 304Q152 315 200 316" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35"/>
    ${[204, 326].map((y) => `<rect x="${y === 204 ? 121 : 105}" y="${y}" width="22" height="12" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
    <path d="M120 350q7 -9 14 0t14 0t14 0M124 336q7 -9 14 0t14 0" fill="none" stroke="#2f6f9e" stroke-width="3.6" stroke-linecap="round"/>
    <path d="${starPath(160, 222, 9)}M0 0${starPath(150, 280, 7)}" fill="#2c3f78"/>
  </g>`;
  const pane = (x: number) => `<rect x="${x}" y="131" width="21" height="31" rx="2" fill="${vg("#24406e", "#6d92c0")}" stroke="#5a3818" stroke-width="2.4"/><path d="M${x + 4} 157L${x + 15} 135" stroke="#fff" stroke-width="2.6" opacity=".4"/>`;
  return `${side(false)}${side(true)}${pane(155)}${pane(178)}${pane(201)}${pane(224)}
    <path d="M180 362V334Q200 308 220 334V362Z" fill="${vg("#4a7fb4", "#2c5686")}" stroke="#3a2210" stroke-width="2.6"/><circle cx="193" cy="347" r="2.6" fill="${GOLD}"/><circle cx="207" cy="347" r="2.6" fill="${GOLD}"/>
    <circle cx="200" cy="47" r="9" fill="${ball(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
    <path d="M200 57V362" stroke="#3a2210" stroke-width="3.4"/>
    <circle cx="200" cy="262" r="27" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.4"/><circle cx="200" cy="262" r="20.5" fill="${ball("#2c5686")}" stroke="#5a3e12" stroke-width="1.6"/><path d="${starPath(200, 262, 14)}" fill="#ffe08a" stroke="#7a5410" stroke-width="1.2"/>`;
}

/** 활짝 열린 겉껍질 (안쪽이 보인다). names 면 고리 색 이름표를 단다 */
function shellOpen(rings: string[], names: boolean) {
  const inner = hg("#1f3468", "#3d5fa4", "#24396e");
  const left = `<g transform="matrix(-1 0 0 1 224 0)"><path d="${HALF_SHELL}" fill="${inner}" stroke="${tone(PINE, -0.1)}" stroke-width="7" stroke-linejoin="round"/><path d="${HALF_SHELL}" fill="none" stroke="#5a3818" stroke-width="1.8" stroke-linejoin="round"/></g>`;
  const right = `<g transform="matrix(1 0 0 1 176 0)"><path d="${HALF_SHELL}" fill="${inner}" stroke="${tone(PINE, -0.16)}" stroke-width="7" stroke-linejoin="round"/><path d="${HALF_SHELL}" fill="none" stroke="#5a3818" stroke-width="1.8" stroke-linejoin="round"/></g>`;
  const rays = Array.from({ length: 8 }, (_, i) => `<path d="M0 -21V-28" transform="rotate(${i * 45})" stroke="#ffd54a" stroke-width="4" stroke-linecap="round"/>`).join("");
  const plates = names
    ? rings
        .map((v, i) => {
          const p = paintOf(v);
          const y = RING_TOP + i * RING_H + (i ? 30 : 42);
          return `<g><rect x="304" y="${y - 14}" width="76" height="28" rx="14" fill="#fffaf0" stroke="#4a3a2a" stroke-width="1.8"/><circle cx="319" cy="${y}" r="8.5" fill="${p.c}" stroke="#4a3a2a" stroke-width="1.5"/>${text(352, y + 6.5, p.name, 18, "#2a2018", `font-weight="800"`)}</g>`;
        })
        .join("")
    : `<g fill="#ffe9a0"><path d="${starPath(352, 214, 9)}"/><path d="${starPath(340, 262, 7)}"/><path d="${starPath(356, 312, 10)}"/></g>`;
  return `${left}${right}<g transform="translate(64 220)"><circle r="16" fill="${ball("#ffc93a")}" stroke="#8a5a10" stroke-width="1.6"/>${rays}<path d="M-5 -2v2M5 -2v2M-6 5Q0 10 6 5" stroke="#6a4010" stroke-width="2" fill="none" stroke-linecap="round"/></g>
    <g transform="translate(64 306)"><path d="M7 -17A18 18 0 1 0 17 8A15 15 0 0 1 7 -17Z" fill="#fff0b0" stroke="#a8894a" stroke-width="1.5"/><path d="${starPath(14, -10, 6)}" fill="#fff"/></g><path d="M44 262H84" stroke="#ffe9a0" stroke-width="2" stroke-dasharray="3 5"/>${plates}`;
}

/** 쇠 손잡이 (ㄱ자 쇠와 나무 손잡이). 가운데가 원점, 폭 약 130 */
const crankArt = (k = 1) => `<g transform="scale(${k})"><path d="M-58 20H18V-20H36" fill="none" stroke="#22282e" stroke-width="16" stroke-linejoin="round"/><path d="M-58 20H18V-20H36" fill="none" stroke="#93a2ad" stroke-width="11" stroke-linejoin="round"/><path d="M-56 17H15V-22" fill="none" stroke="#fff" stroke-width="2.6" opacity=".6"/><rect x="-68" y="11" width="16" height="18" rx="2" fill="${metalV("#c3ccd2")}" stroke="#22282e" stroke-width="2"/><rect x="28" y="-33" width="42" height="26" rx="11" fill="${vg(tone("#d0443c", 0.3), "#d0443c", tone("#d0443c", -0.35))}" stroke="#5a1612" stroke-width="2.2"/><path d="M36 -28H60" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/></g>`;

/** 성냥갑. 왼쪽 위 원점, 58×34 */
const matchArt = () => `<g><g stroke="#c89a5a" stroke-width="3.4">${[10, 18, 26, 34, 42, 50].map((x, i) => `<path d="M${x} 6V${-8 - (i % 2) * 3}"/>`).join("")}</g>${[10, 18, 26, 34, 42, 50].map((x, i) => `<ellipse cx="${x}" cy="${-10 - (i % 2) * 3}" rx="3.4" ry="4.4" fill="#d0342a" stroke="#6a120c" stroke-width="1"/>`).join("")}<rect y="0" width="58" height="34" rx="2" fill="${vg("#ffd66a", "#e8a52e")}" stroke="#6a4410" stroke-width="2"/><rect y="26" width="58" height="8" fill="#5a3a2a"/>${text(29, 20, "성냥", 17, "#8a1f16", `font-weight="800"`)}</g>`;

/** 등대 속 작은 인형 둘: 하루(초록 모자)와 하나(남색 옷)가 손을 잡았다 */
const dolls = () => `<g stroke="#3a2414" stroke-width="1.3"><path d="M194 166L190 150H180L176 166Z" fill="#8a5cba"/><path d="M224 166L219 150H207L203 166Z" fill="#33508e"/><path d="M192 156L206 156" stroke="#f1c9a4" stroke-width="3.6"/><circle cx="185" cy="144" r="7" fill="#f6d3b0"/><circle cx="213" cy="144" r="7" fill="#f6d3b0"/><path d="M177.500 142Q185 131 192.5 142Z" fill="#3f9e62"/><path d="M206 143Q206 134 213 135Q220 134 220 143Q213 138 206 143Z" fill="#5a3a20"/><circle cx="205" cy="142" r="3" fill="#5a3a20"/><circle cx="221" cy="142" r="3" fill="#5a3a20"/></g>`;

interface ToyOpts {
  /** 창 안: 누를 수 있는 칸과 이름표가 있다 */
  live?: boolean;
  /** 방금 열린 겹 (움직임을 보여 준다) */
  just?: "" | "drawer" | "roof";
}

/** 장난감 등대. 한 겹씩 열린 모습까지 (3D 는 따로 만든다) */
function toyArt(s: GameState, o: ToyOpts = {}) {
  const f = s.flags;
  const live = !!o.live;
  const rings = ringsOf(s);
  const wheels = wheelsOf(s);
  const open = !!f.drawerOpen;
  const roof = !!f.roofOpen;
  const face = (i: number, y: number, h: number) => {
    const x = 57 + i * 74;
    return `<rect x="${x}" y="${y}" width="64" height="${h}" rx="5" fill="${vg("#cbb98e", "#fffaf0", "#fffaf0", "#c4b184")}" stroke="#4a300c" stroke-width="2.4"/><g class="lh-face" data-face="${i}">${text(x + 32, y + h / 2 + 13, letterOf(wheels[i]), 37, "#2a2018", `font-weight="800"`)}</g>`;
  };
  // 받침 상자: 바다색 나무. 닫혀 있으면 글자 바퀴, 열리면 서랍 속
  const arrows = [0, 1, 2, 3]
    .map((i) => {
      const x = 57 + i * 74;
      const tri = (y: number, up: boolean, d: string) => `<g ${live ? `data-w="${i}" data-d="${d}" role="button" tabindex="0" aria-label="${i + 1}번째 글자 ${up ? "위로" : "아래로"}"` : ""} class="lh-btn"><rect x="${x - 4}" y="${y}" width="72" height="56" fill="transparent"/><rect x="${x + 4}" y="${y + 8}" width="56" height="40" rx="9" fill="${vg(tone(GOLD, 0.35), GOLD, tone(GOLD, -0.25))}" stroke="#5a3e12" stroke-width="2"/><path d="M${x + 32} ${up ? y + 17 : y + 39}L${x + 46} ${up ? y + 38 : y + 18}H${x + 18}Z" fill="#4a300c"/></g>`;
      return `${tri(BASE_Y + 4, true, "-1")}${tri(BASE_Y + 114, false, "1")}`;
    })
    .join("");
  const base = open
    ? `${wood(36, BASE_Y, 328, 170, BLUE, { r: 6, line: 3 })}<rect x="48" y="${BASE_Y + 12}" width="304" height="148" fill="${vg("#0c1626", "#22304a")}" stroke="#0c1626" stroke-width="2"/>
      <g class="${o.just === "drawer" ? "lh-slide" : ""}"><path d="M56 ${BASE_Y + 24}H344L362 ${BASE_Y + 104}H38Z" fill="${vg("#5a2433", "#a8414e")}" stroke="#2a1018" stroke-width="2.4"/><path d="M56 ${BASE_Y + 24}L38 ${BASE_Y + 104}M344 ${BASE_Y + 24}L362 ${BASE_Y + 104}" stroke="${tone(BLUE, 0.1)}" stroke-width="7"/>
      ${
        f.crankTaken
          ? `<g transform="rotate(-2 200 ${BASE_Y + 64})">${paper(86, BASE_Y + 32, 228, 62, "#fff6dc")}${text(200, BASE_Y + 57, "진짜 등대처럼.", 21, "#2c3f78", `font-weight="800"`)}${text(200, BASE_Y + 83, "우표를 봐!", 21, "#2c3f78", `font-weight="800"`)}</g>`
          : `${glow(200, BASE_Y + 62, 78, "#ffe9a8", 0.6)}<g transform="translate(200 ${BASE_Y + 64})">${crankArt(1.25)}</g>`
      }
      ${wood(24, BASE_Y + 100, 352, 78, BLUE, { r: 6, line: 3, gloss: 0.5 })}<rect x="48" y="${BASE_Y + 105}" width="304" height="68" rx="6" fill="${metalV("#b98a3a")}" stroke="#4a300c" stroke-width="2"/>${[0, 1, 2, 3].map((i) => face(i, BASE_Y + 111, 56)).join("")}</g>`
    : `${wood(30, BASE_Y, 340, 176, BLUE, { r: 7, line: 3, gloss: 0.45 })}<rect x="44" y="${BASE_Y + 5}" width="312" height="166" rx="8" fill="${metalV("#c49a48")}" stroke="#4a300c" stroke-width="2.4"/>${[0, 1, 2, 3].map((i) => face(i, BASE_Y + 60, 54)).join("")}${arrows}`;
  // 섬 바위
  const rock = `<path d="M40 ${BASE_Y + 4}Q46 ${BASE_Y - 14} 74 ${BASE_Y - 12}Q96 ${BASE_Y - 26} 120 ${BASE_Y - 16}H280Q306 ${BASE_Y - 26} 326 ${BASE_Y - 12}Q354 ${BASE_Y - 14} 360 ${BASE_Y + 4}Z" fill="${vg("#a59a86", "#6e6252")}" stroke="#3a3026" stroke-width="2.6" stroke-linejoin="round"/><path d="M58 ${BASE_Y - 3}q8 -6 16 0t16 0M306 ${BASE_Y - 3}q8 -6 16 0t16 0" stroke="#e8f6ff" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const ring = (i: number, extra = "") => {
    const y = RING_TOP + i * RING_H;
    const hot = live && open && !roof;
    return `<g class="lh-ring ${hot ? "lh-btn" : ""}" ${hot ? `data-r="${i}" role="button" tabindex="0" aria-label="위에서 ${i + 1}번째 고리, 지금 ${paintOf(rings[i]).name}"` : ""}>${hot ? `<rect x="118" y="${i ? y : y - 16}" width="268" height="${i ? RING_H : RING_H + 16}" fill="transparent"/>` : ""}${ringArt(i, paintOf(rings[i]).c)}${extra}</g>`;
  };
  const tower = open
    ? `<g class="${o.just === "drawer" ? "lh-unfold" : ""}">${shellOpen(rings, live && !roof)}</g>
       ${ring(4)}${ring(3)}${ring(2)}${ring(1, roof ? dolls() : "")}
       ${
         roof
           ? `<g class="${o.just === "roof" ? "lh-pop" : ""}">${f.matchesTaken ? "" : `${glow(196, 104, 62, "#fff0b0", 0.85)}<g transform="translate(160 94)">${matchArt()}</g>`}</g><path d="M158 126H242" stroke="#5a3e12" stroke-width="7"/><path d="M158 125H242" stroke="${GOLD}" stroke-width="3"/>
              <g class="${o.just === "roof" ? "lh-lid" : ""}" style="transform-origin:258px 126px"><g transform="rotate(48 258 126)">${ringArt(0, paintOf(rings[0]).c)}</g></g>`
           : ring(0)
       }`
    : shellClosed();
  return `${rock}${base}${tower}`;
}

/* ───────────────────────── 장면 바탕 ───────────────────────── */

const LOOK: Look = { light: "#ffe9bd", lightPower: 0.5, edge: "#0e2038", edgePower: 0.36, tagBg: "#123048", tagFg: "#eaf6ff", tagY: 34 };

function wall(label: string, inner: string) {
  const stone = bricks("lhStone", 270, 6, 33, 4, ["#eff1ec", "#e4eae9", "#f7f4ea", "#dbe4e6"], "#b4c3c8", 5, 5);
  return svg(`${sceneDefs("lh", LOOK)}<defs><linearGradient id="lhRound" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0e2c48" stop-opacity=".5"/><stop offset=".2" stop-color="#0e2c48" stop-opacity=".1"/><stop offset=".5" stop-color="#fff" stop-opacity=".1"/><stop offset=".8" stop-color="#0e2c48" stop-opacity=".1"/><stop offset="1" stop-color="#0e2c48" stop-opacity=".5"/></linearGradient></defs>
    <rect width="800" height="304" fill="${stone}"/>
    ${panelling(304, 98, TEAL, 8)}
    ${rope(300)}
    <rect width="800" height="402" fill="url(#lhRound)"/>
    ${moulding(0, 28, "#a87546")}
    ${boards(402, "#b98d60", 9)}
    ${objects("lh", inner)}${finish("lh", label, LOOK)}`);
}
/** 벽을 두르는 밧줄 */
const rope = (y: number) => `<g pointer-events="none"><rect y="${y - 5}" width="800" height="10" fill="${pattern("lhRope", 14, 10, `<rect width="14" height="10" fill="#d9bd86"/><path d="M-2 11L8 -1M5 11L15 -1M12 11L22 -1" stroke="#8a6a38" stroke-width="2.2"/><rect width="14" height="3" y="1" fill="#fff" opacity=".28"/>`)}" stroke="#6a4e24" stroke-width="1.2"/></g>`;

/* ───────────────────────── 북쪽: 장난감 등대 ───────────────────────── */

function shellArt(x: number, y: number, k: number, c: string) {
  return `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0Q-22 -6 -20 -22Q-14 -40 0 -40Q14 -40 20 -22Q22 -6 0 0Z" fill="${vg(tone(c, 0.4), c)}" stroke="${tone(c, -0.6)}" stroke-width="2"/><path d="M0 -2L-14 -31M0 -2L-6 -37M0 -2L6 -37M0 -2L14 -31" stroke="${tone(c, -0.45)}" stroke-width="1.6" opacity=".7"/><path d="M-7 0H7L5 -5H-5Z" fill="${c}" stroke="${tone(c, -0.6)}" stroke-width="1.6"/></g>`;
}
const conch = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-26 0Q-30 -16 -14 -22Q0 -28 12 -18L34 -14Q26 0 4 1Z" fill="${dg("#fff0dc", "#e8a878")}" stroke="#7a4424" stroke-width="2"/><path d="M-6 -4Q8 -14 28 -13Q18 -2 -2 -1Z" fill="#f7b9a0" stroke="#7a4424" stroke-width="1.4"/><path d="M-20 -17Q-10 -8 -12 0M-12 -22Q-2 -14 -4 -4" fill="none" stroke="#b06a3c" stroke-width="1.6"/></g>`;
const starfish = (x: number, y: number, r: number) => `<path d="${starPath(x, y, r)}" fill="${ball("#f0883e")}" stroke="#7a3410" stroke-width="2.2" stroke-linejoin="round"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${n1(x + Math.sin(i * 1.257) * r * 0.45)}" cy="${n1(y - Math.cos(i * 1.257) * r * 0.45)}" r="1.5" fill="#ffd9a8"/>`).join("")}`;

/** 병 속 편지 (누운 병). 가운데 원점 */
const bottleArt = () => `<g><path d="M-38 -13H14Q24 -13 28 -6H42V6H28Q24 13 14 13H-38Q-45 0 -38 -13Z" fill="#a8dcd4" fill-opacity=".55" stroke="#2f6a68" stroke-width="2"/><path d="M-30 -7L6 -9L8 6L-29 7Z" fill="#fff3d0" stroke="#8a6a3a" stroke-width="1.5"/><path d="M-25 -3H2M-24 1H0" stroke="#8a6a3a" stroke-width="1.3"/><rect x="41" y="-6.5" width="11" height="13" rx="2" fill="#c08a50" stroke="#5a3818" stroke-width="1.5"/><path d="M-34 -8H12" stroke="#fff" stroke-width="2.6" opacity=".7" stroke-linecap="round"/></g>`;

function northScene(s: GameState) {
  const placed = !!s.flags.letterPlaced;
  const shelf = `<path d="M62 200V228Q62 214 84 206M208 200V228Q208 214 186 206" fill="none" stroke="#1c3c56" stroke-width="7"/><path d="M62 200V228Q62 214 84 206M208 200V228Q208 214 186 206" fill="none" stroke="${tone(BLUE, 0.1)}" stroke-width="4"/>${wood(40, 190, 190, 13, BLUE, { r: 3, gloss: 0.5 })}`;
  // 편지꽂이: 나무 받침에 물결 모양 칸막이 두 장
  const rack = `${wood(188, 284, 92, 12, OAK, { r: 3 })}
    ${placed ? `<g transform="rotate(-4 234 250)">${paper(196, 226, 76, 52, "#fff4da")}<path d="M197 227L222 252L197 277" fill="none" stroke="#c9a96a" stroke-width="1.4"/>${stampArt(244, 230, 24, RING_ANSWER)}</g>` : `${paper(206, 238, 40, 40, "#dcecf6")}`}
    <path d="M190 286V268Q202 254 214 264Q224 254 234 264Q244 254 254 264Q266 254 278 268V286Z" fill="${vg(tone(OAK, 0.24), tone(OAK, -0.1))}" stroke="#4a2c14" stroke-width="2"/><path d="M190 286V268Q202 254 214 264Q224 254 234 264Q244 254 254 264Q266 254 278 268V286Z" fill="${grain("h")}"/>
    <path d="M234 270l-7 7h14ZM227 271h14v9h-14Z" fill="#fff4da" stroke="#4a2c14" stroke-width="1.2"/>`;
  const lampOn = `${glow(562, 246, 92, "#ffd9a0", 0.9)}<path d="M530 296Q532 286 562 286Q592 286 594 296Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><path d="M562 288Q524 280 526 250Q534 212 562 212Q590 212 598 250Q600 280 562 288Z" fill="${vg("#fff6da", "#ffd58e")}" stroke="#9a6a34" stroke-width="2.2"/><path d="M562 286L536 229M562 286L549 215M562 286L575 215M562 286L588 229M562 286V212" stroke="#d99a56" stroke-width="2"/>`;
  return wall("북쪽 · 장난감 등대", `
    ${shelf}
    <g data-hotspot="shells">${shellArt(66, 190, 0.9, "#f6b8a8")}${conch(110, 189, 0.8)}${starfish(152, 172, 17)}<rect x="44" y="148" width="126" height="42" fill="transparent"/></g>
    <g data-hotspot="bottle"><path d="M176 190H224L220 184H180Z" fill="${tone(OAK, -0.1)}" stroke="#4a2c14" stroke-width="1.4"/><g transform="translate(196 172) scale(.86)">${bottleArt()}</g><rect x="160" y="152" width="78" height="38" fill="transparent"/></g>
    <g data-hotspot="painting"><defs><clipPath id="lhPic"><rect x="600" y="78" width="160" height="120"/></clipPath></defs><g clip-path="url(#lhPic)"><g transform="translate(600 78) scale(.8)">${paintingArt()}</g></g>${frame(600, 78, 160, 120, 11, "#c99a48")}<rect x="616" y="213" width="128" height="20" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>${text(680, 227.5, "등대가 지키는 바다", 13, "#3a2410", `font-weight="700"`)}</g>
    ${table(158, 298, 484, 402, OAK, { depth: 17, thick: 17, leg: 21, apron: 26, top: "#dfeaf0" })}
    <g data-hotspot="letterstand"><rect x="184" y="216" width="100" height="82" fill="transparent"/>${rack}</g>
    <g data-hotspot="shellLamp">${lampOn}</g>
    <g data-hotspot="model">${ground(400, 296, 92, 8)}<g transform="translate(312 56) scale(.44)">${toyArt(s)}</g></g>
  `);
}

/* ───────────────────────── 동쪽: 바다 창·등불·줄 감는 바퀴 ───────────────────────── */

/** 천장에 매단 커다란 유리 등. 가운데 위(고리)가 원점, 높이 약 190 */
function lampArt(oil: boolean, lit: boolean) {
  const glass = lit ? hg("#ffd76a", "#fffbe0", "#ffe99a", "#f0b83e") : hg("#7fa6bc", "#e4f4fa", "#b4d2de", "#6f94aa");
  return `${lit ? glow(0, 96, 150, "#ffe08a", 0.95) : ""}
    <circle cy="6" r="9" fill="none" stroke="#3a2a10" stroke-width="7"/><circle cy="6" r="9" fill="none" stroke="${GOLD}" stroke-width="3.4"/>
    <path d="M-12 14H12L18 24Q50 30 56 50H-56Q-50 30 -18 24Z" fill="${metal("#c8923a")}" stroke="#3a2a10" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M-48 50H48Q58 94 48 138H-48Q-58 94 -48 50Z" fill="${glass}" stroke="#3a4a54" stroke-width="2.4"/>
    ${[62, 74, 114, 126].map((y) => `<path d="M-51 ${y}Q0 ${y + 8} 51 ${y}" fill="none" stroke="${lit ? "#d99a2e" : "#5f8296"}" stroke-width="2.2" opacity=".8"/><path d="M-51 ${y + 3}Q0 ${y + 11} 51 ${y + 3}" fill="none" stroke="#fff" stroke-width="1.8" opacity=".7"/>`).join("")}
    ${lit ? `<path d="M0 74Q17 96 10 112Q0 122 -10 112Q-17 96 0 74Z" fill="#ffb52e"/><path d="M0 88Q8 101 5 111Q0 116 -5 111Q-8 101 0 88Z" fill="#fffbe0"/>` : `<path d="M-5 108V96Q0 91 5 96V108Z" fill="#fff6e0" stroke="#5a4a34" stroke-width="1.6"/><path d="M-2 95Q0 88 3 94" stroke="#2a1c10" stroke-width="3" fill="none"/>`}
    <path d="M-18 137Q-16 120 -9 118H9Q16 120 18 137Z" fill="${metal(GOLD)}" stroke="#3a2a10" stroke-width="1.8"/><rect x="-9" y="106" width="18" height="13" rx="3" fill="${metal("#c8923a")}" stroke="#3a2a10" stroke-width="1.8"/>
    <path d="M-38 56Q-44 94 -38 132" fill="none" stroke="#fff" stroke-width="7" opacity=".55" stroke-linecap="round"/>
    <path d="M-48 50Q-58 94 -48 138M48 50Q58 94 48 138M-17 50Q-20 94 -17 138M17 50Q20 94 17 138" fill="none" stroke="#3a2a10" stroke-width="5"/><path d="M-48 50Q-58 94 -48 138M48 50Q58 94 48 138M-17 50Q-20 94 -17 138M17 50Q20 94 17 138" fill="none" stroke="${GOLD}" stroke-width="2.2"/>
    <rect x="-56" y="134" width="112" height="10" rx="4" fill="${metal("#e0b354")}" stroke="#3a2a10" stroke-width="2"/>
    <path d="M-50 144H50L42 178Q0 192 -42 178Z" fill="${metal("#c8923a")}" stroke="#3a2a10" stroke-width="2.4" stroke-linejoin="round"/>
    <rect x="-25" y="150" width="50" height="22" rx="4" fill="#fffaf0" stroke="#3a2a10" stroke-width="2"/><rect x="-23" y="152" width="${oil ? 46 : 5}" height="18" rx="2" fill="${oil ? "#f0a82e" : "#d0443c"}"/>${text(0, 166.5, "기름", 14, "#2a1a0c", `font-weight="800"`)}`;
}

/** 벽의 줄 감는 바퀴. 가운데가 원점, 약 124×150 */
function winchArt(crank: boolean, turns: number) {
  return `${wood(-58, -72, 116, 144, OAK, { r: 6, line: 2.4 })}${[[-48, -62], [48, -62], [-48, 62], [48, 62]].map(([x, y]) => knob(x, y, 4.5, "#8f9ca6")).join("")}
    <path d="M-40 -34H40V34H-40Z" fill="#000" opacity=".25"/>
    <rect x="-46" y="-40" width="14" height="80" rx="4" fill="${metalV(IRON)}" stroke="#1c242c" stroke-width="2"/><rect x="32" y="-40" width="14" height="80" rx="4" fill="${metalV(IRON)}" stroke="#1c242c" stroke-width="2"/>
    <rect x="-32" y="-26" width="64" height="52" fill="${metalV("#a9b6be")}" stroke="#1c242c" stroke-width="2"/>${Array.from({ length: 4 + turns }, (_, i) => `<path d="M${-28 + i * 7.4} -27Q${-23 + i * 7.4} 0 ${-28 + i * 7.4} 27" fill="none" stroke="#1c242c" stroke-width="6.6"/><path d="M${-28 + i * 7.4} -27Q${-23 + i * 7.4} 0 ${-28 + i * 7.4} 27" fill="none" stroke="#dfe6ea" stroke-width="3.2" stroke-dasharray="6 3"/>`).join("")}
    <circle r="25" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="2.4"/>${Array.from({ length: 12 }, (_, i) => `<rect x="-3.5" y="-30" width="7" height="8" rx="1.5" fill="${GOLD}" stroke="#4a300c" stroke-width="1.4" transform="rotate(${i * 30 + turns * 90})"/>`).join("")}<circle r="17" fill="${ball("#f0cf7a")}" stroke="#4a300c" stroke-width="1.6"/><rect x="-7" y="-7" width="14" height="14" rx="1.5" fill="#1a1208" stroke="#4a300c" stroke-width="1.4"/>
    ${crank ? `<g transform="rotate(${turns * 90})"><path d="M0 0V50" stroke="#22282e" stroke-width="13" stroke-linecap="round"/><path d="M0 0V50" stroke="#93a2ad" stroke-width="8.5" stroke-linecap="round"/><circle r="8.5" fill="${ball("#c3ccd2")}" stroke="#22282e" stroke-width="1.8"/><circle cy="52" r="13" fill="${ball("#d0443c")}" stroke="#5a1612" stroke-width="2.2"/></g>` : ""}`;
}

/** 삼각대에 올린 망원경 */
const scopeArt = () => `${ground(236, 394, 66)}
  ${[[236, 396], [188, 396], [286, 396]].map(([x, y]) => `<path d="M240 296L${x} ${y - 4}" stroke="#3a2210" stroke-width="12" stroke-linecap="round"/><path d="M240 296L${x} ${y - 4}" stroke="${tone(OAK, 0.14)}" stroke-width="8" stroke-linecap="round"/>`).join("")}<path d="M209 358H266" stroke="#3a2210" stroke-width="6"/><path d="M209 358H266" stroke="${GOLD}" stroke-width="3"/>
  <g transform="translate(240 284) rotate(24)"><rect x="-104" y="-22" width="150" height="44" rx="5" fill="${metalV(BLUE)}" stroke="#14283c" stroke-width="2.6"/><path d="M-98 -13H40" stroke="#fff" stroke-width="3.4" opacity=".45"/><rect x="-128" y="-28" width="34" height="56" rx="6" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="2.6"/><rect x="-134" y="-23" width="8" height="46" rx="4" fill="${vg("#e6f6ff", "#8fc4ee")}" stroke="#4a300c" stroke-width="1.8"/>${[-50, 34].map((x) => `<rect x="${x}" y="-24.5" width="14" height="49" rx="2" fill="${metalV("#f0cf7a")}" stroke="#4a300c" stroke-width="2"/>`).join("")}<rect x="48" y="-14" width="44" height="28" rx="3" fill="${metalV("#c8923a")}" stroke="#4a300c" stroke-width="2.4"/><rect x="88" y="-18" width="14" height="36" rx="5" fill="${metalV("#3a4450")}" stroke="#14181c" stroke-width="2"/></g>${knob(240, 296, 12, GOLD)}`;

function eastScene(s: GameState) {
  const f = s.flags;
  const lift = liftOf(s);
  const up = !!f.lampUp;
  const rivet = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<circle cx="${n1(196 + Math.cos(a) * 97)}" cy="${n1(162 + Math.sin(a) * 97)}" r="4" fill="${ball("#fff0c0")}" stroke="#5a3e12" stroke-width="1.2"/>`;
  }).join("");
  const y = 146 - lift * 46;
  return wall("동쪽 · 바다 창", `
    <defs><clipPath id="lhPort"><circle cx="196" cy="162" r="87"/></clipPath><clipPath id="lhLift"><rect x="300" y="21" width="340" height="400"/></clipPath></defs>
    <g data-hotspot="sea"><circle cx="196" cy="162" r="107" fill="${metal("#d2a24a")}" stroke="#4a300c" stroke-width="3"/><circle cx="196" cy="162" r="97" fill="none" stroke="#7a5418" stroke-width="1.6" opacity=".7"/>${rivet}
      <g clip-path="url(#lhPort)">${seaView(108, 74, 176, 176, up)}</g><circle cx="196" cy="162" r="87" fill="none" stroke="#4a300c" stroke-width="4"/><path d="M127 138Q137 100 169 87" fill="none" stroke="#fff" stroke-width="7" opacity=".35" stroke-linecap="round"/></g>
    <g data-hotspot="telescope"><g transform="translate(26 8)"><rect x="124" y="232" width="190" height="60" fill="transparent"/>${scopeArt()}</g></g>
    <g data-hotspot="lamp">
      ${up ? `<path d="M414 26H526L590 402H350Z" fill="${vg("#fff3b0", "#ffe9a0")}" opacity=".34"/><ellipse cx="470" cy="404" rx="130" ry="20" fill="${light("#fff3b0", 0.8)}"/>` : ""}
      <ellipse cx="470" cy="21" rx="86" ry="15" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="2.4"/><ellipse cx="470" cy="22" rx="74" ry="10.5" fill="${up ? "#fff3b0" : vg("#0c1626", "#22304a")}" stroke="#4a300c" stroke-width="1.8"/>${up ? glow(470, 24, 120, "#fff0a8", 0.9) : ""}
      ${up ? `<rect x="376" y="10" width="190" height="394" fill="transparent"/>` : `<g clip-path="url(#lhLift)"><path d="M470 22V${y}" stroke="#2a323a" stroke-width="7"/><path d="M470 22V${y}" stroke="#c3ccd2" stroke-width="3.4" stroke-dasharray="8 4"/><g transform="translate(470 ${y})">${lampArt(!!f.oilIn, !!f.lit)}</g></g>`}
    </g>
    <path d="M556 21H672" stroke="#2a323a" stroke-width="6"/><path d="M556 21H672" stroke="#c3ccd2" stroke-width="3" stroke-dasharray="8 4"/>
    <circle cx="676" cy="34" r="17" fill="${metalV(IRON)}" stroke="#1c242c" stroke-width="2.4"/><circle cx="676" cy="34" r="6" fill="${ball(GOLD)}" stroke="#4a300c" stroke-width="1.4"/>
    <g data-hotspot="winch"><path d="M690 38V170" stroke="#2a323a" stroke-width="7"/><path d="M690 38V170" stroke="#c3ccd2" stroke-width="3.4" stroke-dasharray="8 4"/><g transform="translate(690 206)">${winchArt(!!f.crankOn, lift)}</g></g>
    <g data-hotspot="crate">${ground(690, 402, 74)}${wood(628, 322, 124, 78, "#c08a54", { r: 3 })}${[348, 374].map((v) => `<path d="M628 ${v}H752" stroke="#4a2c14" stroke-width="2.4" opacity=".7"/>`).join("")}${wood(622, 316, 14, 86, "#a87444", { r: 2 })}${wood(744, 316, 14, 86, "#a87444", { r: 2 })}<rect x="656" y="338" width="68" height="38" rx="3" fill="${dg("#fffaf0", "#eadcb8")}" stroke="#5a3818" stroke-width="1.6"/>${text(690, 364, "기름", 20, "#a8321f", `font-weight="800"`)}</g>
  `);
}

/* ───────────────────────── 남쪽: 철문과 계단 ───────────────────────── */

const boot = (x: number, y: number, k: number, c: string, flip = 1) => `<g transform="translate(${x} ${y}) scale(${k * flip} ${k})"><path d="M-14 -62H16V-22Q34 -18 38 -4V0H-14Z" fill="${hg(tone(c, -0.12), tone(c, 0.4), c, tone(c, -0.25))}" stroke="#6a4408" stroke-width="2.2" stroke-linejoin="round"/><path d="M-15 0H39V5H-15Z" fill="#6a4a1a" stroke="#3a2608" stroke-width="1.4"/><rect x="-16" y="-66" width="34" height="9" rx="3" fill="${tone(c, 0.2)}" stroke="#6a4408" stroke-width="1.8"/><path d="M-6 -52V-14" stroke="#fff" stroke-width="4" opacity=".55" stroke-linecap="round"/></g>`;

const gullArt = () => `<g><path d="M-9 0V-14M8 0V-14" stroke="#e08a2a" stroke-width="4"/><path d="M-14 1H-2M3 1H15" stroke="#e08a2a" stroke-width="4" stroke-linecap="round"/><path d="M-40 -34Q-22 -52 4 -50Q8 -80 28 -80Q46 -78 44 -60Q42 -46 34 -38Q28 -10 -4 -12Q-26 -14 -40 -34Z" fill="${vg("#ffffff", "#dfe8ee")}" stroke="#3a4650" stroke-width="2.2" stroke-linejoin="round"/><path d="M-44 -32Q-22 -46 8 -42Q22 -36 14 -24Q-8 -14 -50 -26Z" fill="${vg("#b4c2cc", "#8798a6")}" stroke="#3a4650" stroke-width="2" stroke-linejoin="round"/><path d="M-50 -26L-36 -31" stroke="#22282e" stroke-width="5" stroke-linecap="round"/><path d="M43 -66L62 -60Q56 -54 43 -56Z" fill="#f4a62e" stroke="#7a4a0c" stroke-width="1.8" stroke-linejoin="round"/><circle cx="34" cy="-66" r="3.4" fill="#1a1a1a"/><circle cx="35.2" cy="-67" r="1.1" fill="#fff"/></g>`;

/** 문에 달린 3×3 빛 단추판 (그림) */
export function panelArt(lights: string[], power: boolean, x: number, y: number, step: number, r: number) {
  return lights
    .map((v, i) => {
      const [cx, cy] = [x + (i % 3) * step, y + Math.floor(i / 3) * step];
      const on = power && v === "1";
      return `${on ? glow(cx, cy, r * 2, "#ffe27a", 0.9) : ""}<circle cx="${cx}" cy="${cy}" r="${r}" fill="${on ? ball("#ffd84a") : power ? ball("#6f86a0") : ball("#3c4650")}" stroke="#1c242c" stroke-width="2"/>`;
    })
    .join("");
}

function southScene(s: GameState) {
  const f = s.flags;
  const open = !!f.doorOpen;
  const stoneC = "#c9d3d4";
  // 문 둘레 돌
  const arch = Array.from({ length: 11 }, (_, i) => {
    const [a0, a1] = [Math.PI + (i * Math.PI) / 11, Math.PI + ((i + 1) * Math.PI) / 11];
    const p = (r: number, a: number) => `${n1(400 + r * Math.cos(a))} ${n1(172 + r * Math.sin(a))}`;
    return `<path d="M${p(80, a0)}L${p(106, a0)}L${p(106, a1)}L${p(80, a1)}Z" fill="${tone(stoneC, i % 2 ? 0.1 : -0.1)}" stroke="#5f7278" stroke-width="1.8"/>`;
  }).join("") + Array.from({ length: 6 }, (_, i) => [294, 480].map((x) => slab(x, 172 + i * 32, 26, 32, tone(stoneC, (i + (x > 400 ? 1 : 0)) % 2 ? 0.1 : -0.1), { line: 1.8, r: 2 })).join("")).join("");
  const hole = "M320 364V172A80 80 0 0 1 480 172V364Z";
  const door = open
    ? `<path d="${hole}" fill="${vg("#ffe9b0", "#f0b868", "#b87a3c")}"/>${glow(400, 170, 120, "#fff6d0", 0.9)}
       ${Array.from({ length: 6 }, (_, i) => `<path d="M${330 + i * 14} ${364 - i * 32}H${478 - i * 4}V${336 - i * 32}H${330 + i * 14}Z" fill="${vg(tone(OAK, 0.3 - i * 0.03), tone(OAK, -0.18))}" stroke="#4a2c14" stroke-width="2"/>`).join("")}
       <path d="M344 356L434 150" stroke="#4a2c14" stroke-width="8" stroke-linecap="round"/><path d="M344 356L434 150" stroke="${GOLD}" stroke-width="4" stroke-linecap="round"/>
       <path d="M320 364V172Q320 128 346 112L292 132Q270 146 270 190V376Z" fill="${hg(tone(IRON, -0.2), tone(IRON, 0.2))}" stroke="#1c242c" stroke-width="2.6" stroke-linejoin="round"/>`
    : `<path d="${hole}" fill="${hg(tone(IRON, -0.2), tone(IRON, 0.26), IRON, tone(IRON, -0.24))}" stroke="#1c242c" stroke-width="3"/>
       <path d="M331 356V174A69 69 0 0 1 469 174V356Z" fill="none" stroke="#1c242c" stroke-width="2" opacity=".6"/><path d="M333 356V175A67 67 0 0 1 467 175V356" fill="none" stroke="#fff" stroke-width="1.6" opacity=".3"/>
       ${[318, 340].map((y) => `<path d="M320 ${y}H480" stroke="#1c242c" stroke-width="2" opacity=".5"/>`).join("")}
       ${[[326, 200], [326, 250], [326, 300], [326, 350], [474, 200], [474, 250], [474, 300], [474, 350], [400, 98], [360, 108], [440, 108], [334, 144], [466, 144]].map(([x, y]) => knob(x, y, 3.6, "#a9b6be")).join("")}
       <circle cx="400" cy="140" r="25" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="2.4"/><circle cx="400" cy="140" r="18" fill="${vg("#ffe9a8", "#f0b45a")}" stroke="#4a300c" stroke-width="2"/><path d="M400 122V158M382 140H418" stroke="#4a300c" stroke-width="2.6"/>
       <rect x="346" y="184" width="108" height="108" rx="10" fill="${metalV("#38424c")}" stroke="#14181c" stroke-width="2.6"/>${panelArt(panelOf(s), !!f.lampUp, 368, 206, 32, 12)}
       <rect x="352" y="298" width="96" height="20" rx="4" fill="${metalV(GOLD)}" stroke="#4a300c" stroke-width="1.6"/>${text(400, 313, "창문처럼", 14.5, "#3a2410", `font-weight="800"`)}
       <g transform="translate(456 332)"><circle r="17" fill="none" stroke="#14181c" stroke-width="8"/><circle r="17" fill="none" stroke="#c3ccd2" stroke-width="4"/><path d="M-17 0H17M0 -17V17" stroke="#c3ccd2" stroke-width="4"/>${knob(0, 0, 5, "#c3ccd2")}</g>`;
  const step = (x: number, y: number, w: number, h: number) => `${slab(x, y, w, h, stoneC, { r: 3, line: 2.2, gloss: 0.6 })}<path d="M${x + w * 0.33} ${y + 3}V${y + h - 2}M${x + w * 0.67} ${y + 3}V${y + h - 2}" stroke="#7f9296" stroke-width="1.6" opacity=".7"/>`;
  return wall("남쪽 · 철문", `
    ${arch}
    <g data-hotspot="door">${door}</g>
    <g pointer-events="none">${ground(400, 402, 160, 10)}${step(290, 362, 220, 20)}${step(266, 382, 268, 21)}</g>
    <g><rect x="318" y="34" width="164" height="30" rx="5" fill="${vg(tone(OAK, 0.2), tone(OAK, -0.12))}" stroke="#4a2c14" stroke-width="2.2"/><rect x="319" y="35" width="162" height="28" rx="5" fill="${grain("h")}"/>${text(400, 55, "↑ 등대지기의 방", 18, "#fff6dc", `font-weight="800"`)}</g>
    <g data-hotspot="flags">
      <path d="M118 60H206" stroke="#4a2c14" stroke-width="8" stroke-linecap="round"/><path d="M118 60H206" stroke="${tone(OAK, 0.2)}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M130 60V292" stroke="#6a4e24" stroke-width="5"/><path d="M130 60V292" stroke="#e8d2a0" stroke-width="2.6" stroke-dasharray="5 3"/>
      ${LIGHTHOUSE_WORD.map((c, i) => flagSvg(FLAGS[c], 132, 72 + i * 54, 70, 46)).join("")}
      <g transform="rotate(4 240 176)">${paper(214, 142, 58, 66, "#fff6dc")}${scribble(222, 160, 42, 5, 9, "#4a6aa8")}</g><circle cx="243" cy="146" r="4.5" fill="${ball("#d0443c")}" stroke="#5a1612" stroke-width="1.2"/>
    </g>
    <g data-hotspot="boots">${ground(152, 402, 82)}${boot(104, 397, 0.86, "#f2c033")}${boot(136, 398, 0.86, "#f2c033")}${boot(186, 397, 1, "#ffd23f")}${boot(222, 398, 1, "#ffd23f")}<path d="M176 342Q168 352 172 362" stroke="#8a6a3a" stroke-width="1.8" fill="none"/><g transform="rotate(8 172 374)"><rect x="152" y="362" width="44" height="22" rx="3" fill="#fffaf0" stroke="#8a6a3a" stroke-width="1.6"/>${text(174, 378, "오빠 것", 11.5, "#2c3f78", `font-weight="800"`)}</g></g>
    <g data-hotspot="scarf">
      ${wood(560, 92, 196, 20, OAK, { r: 4, gloss: 0.5 })}${[590, 658, 726].map((x) => `<path d="M${x} 104V122Q${x} 130 ${x + 9} 126" fill="none" stroke="#4a300c" stroke-width="7" stroke-linecap="round"/><path d="M${x} 104V122Q${x} 130 ${x + 9} 126" fill="none" stroke="${GOLD}" stroke-width="3.6" stroke-linecap="round"/>`).join("")}
      <path d="M560 144Q562 122 590 120Q618 122 620 144Q590 156 560 144Z" fill="${vg("#ffe07a", "#e8b22e")}" stroke="#6a4408" stroke-width="2.2"/><path d="M546 146Q590 164 634 146Q636 156 590 162Q544 156 546 146Z" fill="${tone("#f2c033", -0.1)}" stroke="#6a4408" stroke-width="2"/>
      <path d="M644 122Q660 112 676 122L684 258H658L659 160L654 236H630Z" fill="${hg("#1f3468", "#4a6cb4", "#2c4684", "#4a6cb4", "#1f3468")}" stroke="#101c3c" stroke-width="2.2" stroke-linejoin="round"/>${[150, 172, 194, 216].map((y) => `<path d="M${n1(641 - (y - 150) * 0.1)} ${y}L${n1(656 - (y - 150) * 0.03)} ${y + 1}M660 ${y + 4}L${n1(678 + (y - 150) * 0.03)} ${y + 3}" stroke="#ffe08a" stroke-width="5"/>`).join("")}${[632, 638, 644, 650].map((x) => `<path d="M${x} 236V246" stroke="#ffe08a" stroke-width="2.6"/>`).join("")}${[661, 667, 673, 680].map((x) => `<path d="M${x} 258V268" stroke="#ffe08a" stroke-width="2.6"/>`).join("")}
      <path d="M714 124Q730 116 742 126V176Q744 194 728 194Q712 194 714 176Z" fill="${hg("#c8b48c", "#f4e6c4", "#c0a878")}" stroke="#5a4424" stroke-width="2"/><path d="M716 140H741M715 156H742M715 172H743M722 124V192M732 122V193" stroke="#8a6a3a" stroke-width="1.3" opacity=".7"/>
    </g>
    <g data-hotspot="gull">${ground(662, 402, 58)}<path d="M616 318Q606 358 616 400H708Q718 358 708 318Z" fill="${hg(tone(OAK, -0.35), tone(OAK, 0.25), OAK, tone(OAK, -0.4))}" stroke="#3a2010" stroke-width="2.4"/>${[636, 662, 688].map((x) => `<path d="M${x} 319V399" stroke="#3a2010" stroke-width="1.8" opacity=".55"/>`).join("")}${[330, 380].map((y) => `<path d="M612 ${y}Q662 ${y + 8} 712 ${y}V${y + 11}Q662 ${y + 19} 612 ${y + 11}Z" fill="${metalV("#7d8b96")}" stroke="#1c242c" stroke-width="1.8"/>`).join("")}<ellipse cx="662" cy="318" rx="46" ry="9" fill="${vg(tone(OAK, 0.3), OAK)}" stroke="#3a2010" stroke-width="2.2"/><g transform="translate(660 317) scale(.86)">${gullArt()}</g></g>
  `);
}

/* ───────────────────────── 서쪽: 난로·달력·찬장 ───────────────────────── */

/** 빨간 기름통. 밑변 가운데가 원점, 높이 약 60 */
const oilArt = (k = 1) => `<g transform="scale(${k})"><path d="M18 -34L44 -58" stroke="#5a1612" stroke-width="9" stroke-linecap="round"/><path d="M18 -34L44 -58" stroke="#d0443c" stroke-width="5" stroke-linecap="round"/><path d="M-24 0V-36Q-22 -46 -8 -47V-55H8V-47Q22 -46 24 -36V0Z" fill="${hg("#8a241c", "#f0786a", "#d0443c", "#8a241c")}" stroke="#5a1612" stroke-width="2.2" stroke-linejoin="round"/><path d="M-10 -56Q0 -70 -22 -40" fill="none" stroke="#5a1612" stroke-width="4"/><rect x="-19" y="-32" width="38" height="22" rx="3" fill="#fffaf0" stroke="#5a1612" stroke-width="1.5"/>${text(0, -15, "기름", 16, "#8a1f16", `font-weight="800"`)}</g>`;

function westScene(s: GameState) {
  const f = s.flags;
  const flameArt = `<path d="M128 336Q120 306 142 286Q140 304 152 300Q150 276 168 266Q166 292 178 298Q184 292 182 284Q196 306 186 336Z" fill="#ff8a2a"/><path d="M138 336Q134 318 148 306Q150 318 158 312Q160 298 168 292Q168 312 176 318Q180 328 176 336Z" fill="#ffd24e"/><path d="M148 336Q148 326 156 320Q164 326 164 336Z" fill="#fff6c8"/>`;
  const stove = `${slab(60, 390, 196, 13, "#b9c4c6", { r: 3, line: 2.2 })}
    ${metalPipe()}
    ${[[104, 92], [204, 216]].map(([a, b]) => `<path d="M${a} 366L${b} 391" stroke="#14181c" stroke-width="13" stroke-linecap="round"/><path d="M${a} 366L${b} 391" stroke="${tone(IRON, 0.1)}" stroke-width="8" stroke-linecap="round"/>`).join("")}
    <path d="M92 244H216Q226 304 214 372H94Q82 304 92 244Z" fill="${hg(tone(IRON, -0.42), tone(IRON, 0.22), IRON, tone(IRON, -0.45))}" stroke="#14181c" stroke-width="2.6"/>
    <rect x="80" y="232" width="148" height="14" rx="5" fill="${metalV(tone(IRON, 0.1))}" stroke="#14181c" stroke-width="2.2"/><rect x="86" y="366" width="136" height="10" rx="4" fill="${metalV(IRON)}" stroke="#14181c" stroke-width="2"/>
    <rect x="108" y="258" width="92" height="88" rx="14" fill="${metalV(tone(IRON, 0.16))}" stroke="#14181c" stroke-width="2.4"/><rect x="117" y="267" width="74" height="70" rx="9" fill="${vg("#3a1408", "#8a2a0c")}" stroke="#14181c" stroke-width="2.4"/>
    ${flameArt}<path d="M122 337H186M126 331L180 338" stroke="#5a3218" stroke-width="6" stroke-linecap="round"/><path d="M142 267V337M166 267V337" stroke="#14181c" stroke-width="3"/>${glow(154, 306, 92, "#ff9a3a", 0.6)}
    ${knob(206, 302, 5, GOLD)}<path d="M126 356H182" stroke="#14181c" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 7"/>`;
  const kettle = `<path d="M176 208Q184 190 200 190Q216 190 222 208" fill="none" stroke="#1c3c56" stroke-width="4.5"/><path d="M174 231Q168 206 198 205Q230 206 224 231Z" fill="${hg(tone(BLUE, -0.3), tone(BLUE, 0.4), BLUE, tone(BLUE, -0.35))}" stroke="#14283c" stroke-width="2.2"/><path d="M176 220Q162 218 160 206" fill="none" stroke="#14283c" stroke-width="8" stroke-linecap="round"/><path d="M176 220Q162 218 160 206" fill="none" stroke="${BLUE}" stroke-width="4" stroke-linecap="round"/>${knob(199, 204, 4, GOLD)}`;
  const logs = `${[[236, 390], [262, 390], [249, 368]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${ball("#e2b980")}" stroke="#4a2c14" stroke-width="3"/><circle cx="${x}" cy="${y}" r="7.5" fill="none" stroke="#a8743c" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#a8743c" stroke-width="1.4"/>`).join("")}`;
  const chairC = "#a86a3a";
  const bar = (d: string, w = 9) => `<path d="${d}" fill="none" stroke="#3a1e0c" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${chairC}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1.8" opacity=".25" stroke-linecap="round" stroke-linejoin="round"/>`;
  const chair = `${ground(384, 403, 78)}${bar("M306 384Q376 414 462 382", 9)}${bar("M336 392L342 346", 8)}${bar("M422 394L424 346", 8)}${bar("M428 346L450 238", 10)}${bar("M336 304H436", 8)}${bar("M344 304V344", 7)}
    <path d="M330 344Q380 334 438 344L436 356H332Z" fill="${vg(tone(chairC, 0.2), tone(chairC, -0.2))}" stroke="#3a1e0c" stroke-width="2.2"/>
    <path d="M336 344Q336 328 352 328H418Q432 328 430 344Z" fill="${vg("#f0d28a", "#c89a48")}" stroke="#6a4a14" stroke-width="2"/>
    <path d="M430 234Q444 226 460 232L452 262Q448 300 434 330L414 326Q424 280 430 234Z" fill="${vg("#5f86cc", "#2c4684")}" stroke="#14204e" stroke-width="2.2" stroke-linejoin="round"/><path d="M428 254L455 258M425 276L450 280M420 300L444 306" stroke="#ffe9a8" stroke-width="4.5"/>`;
  const fish = (x: number) => `<g transform="translate(${x} 250)"><path d="M-22 0Q-4 -17 16 0Q-4 17 -22 0Z" fill="#dff0f6" stroke="#16324a" stroke-width="2"/><path d="M14 0L27 -9V9Z" fill="#dff0f6" stroke="#16324a" stroke-width="2" stroke-linejoin="round"/><circle cx="-11" cy="-2" r="2.2" fill="#16324a"/><path d="M-2 -8Q3 0 -2 8" stroke="#16324a" stroke-width="1.6" fill="none"/></g>`;
  const jar = (x: number, y: number, c: string, h = 34) => `<rect x="${x}" y="${y - h}" width="26" height="${h}" rx="5" fill="${hg(tone(c, -0.2), tone(c, 0.45), c)}" stroke="${tone(c, -0.6)}" stroke-width="1.8"/><rect x="${x + 2}" y="${y - h - 7}" width="22" height="8" rx="2" fill="${metalV("#b9c4c6")}" stroke="#3a4650" stroke-width="1.5"/>`;
  const cabinet = f.cabinetOpen
    ? `<rect x="518" y="206" width="204" height="178" fill="${vg("#12283c", "#24445e")}" stroke="#0c1c2c" stroke-width="2"/>
       ${wood(516, 290, 208, 10, tone(BLUE, 0.05), { r: 1 })}
       ${jar(530, 290, "#e8873a")}${jar(564, 290, "#7fb35a", 28)}<g transform="translate(610 290)"><rect x="0" y="-18" width="44" height="18" rx="4" fill="${hg("#8a9aa4", "#eef4f6", "#9aa8b2")}" stroke="#3a4650" stroke-width="1.8"/><rect x="0" y="-13" width="44" height="8" fill="#3f86d0"/><rect x="4" y="-36" width="44" height="18" rx="4" fill="${hg("#8a9aa4", "#eef4f6", "#9aa8b2")}" stroke="#3a4650" stroke-width="1.8"/><rect x="4" y="-31" width="44" height="8" fill="#d0443c"/></g>${jar(676, 290, "#f2d06a", 30)}
       ${jar(532, 384, "#b48ad0", 36)}<g transform="translate(686 384)"><ellipse cy="-10" rx="24" ry="10" fill="none" stroke="#8a6a38" stroke-width="7"/><ellipse cy="-18" rx="22" ry="9" fill="none" stroke="#d9bd86" stroke-width="7"/></g>
       ${f.oilTaken ? `<ellipse cx="614" cy="381" rx="26" ry="4" fill="#000" opacity=".3"/>` : `${glow(618, 352, 58, "#ffe9a8", 0.75)}<g transform="translate(612 383)">${oilArt(1.1)}</g>`}
       <path d="M518 204L478 218V396L518 384Z" fill="${hg(tone(BLUE, 0.1), tone(BLUE, -0.2))}" stroke="#12283c" stroke-width="2.4" stroke-linejoin="round"/><path d="M722 204L762 218V396L722 384Z" fill="${hg(tone(BLUE, -0.2), tone(BLUE, 0.1))}" stroke="#12283c" stroke-width="2.4" stroke-linejoin="round"/>
       <path d="M510 218L486 227V382L510 374ZM730 218L754 227V382L730 374Z" fill="none" stroke="#12283c" stroke-width="1.8" opacity=".6"/>`
    : `${[520, 622].map((x) => bevel(x, 208, 98, 172, BLUE, 9, true, "v")).join("")}${fish(566)}<g transform="matrix(-1 0 0 1 1240 0)">${fish(570)}</g>
       <rect x="556" y="280" width="128" height="50" rx="8" fill="${metalV("#d2a24a")}" stroke="#4a300c" stroke-width="2.6"/>${[0, 1, 2, 3].map((i) => `<rect x="${563 + i * 29}" y="288" width="26" height="34" rx="3" fill="${vg("#cbb98e", "#fffaf0", "#c4b184")}" stroke="#4a300c" stroke-width="1.6"/>${text(576 + i * 29, 313, "0", 22, "#2a2018", `font-weight="800"`)}`).join("")}`;
  return wall("서쪽 · 난로", `
    <g data-hotspot="stove"><rect x="76" y="186" width="164" height="60" fill="transparent"/>${stove}${kettle}${logs}<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".5"><path d="M158 196q-8 -10 0 -19t0 -18"/></g></g>
    <g data-hotspot="calendar"><g transform="translate(300 54) scale(.5)">${calendarArt()}</g><rect x="300" y="54" width="150" height="170" fill="none" stroke="#6a4e24" stroke-width="2"/><rect x="294" y="46" width="162" height="13" rx="5" fill="${metalV(OAK)}" stroke="#4a2c14" stroke-width="2"/>${knob(375, 44, 5, "#d0443c")}</g>
    <g data-hotspot="chair">${chair}</g>
    <g data-hotspot="cabinet">${ground(620, 402, 124)}${wood(506, 188, 228, 208, BLUE, { r: 3, line: 2.6 })}${cabinet}${wood(494, 176, 252, 16, tone(BLUE, 0.12), { r: 4, gloss: 0.55 })}${wood(500, 386, 240, 16, tone(BLUE, -0.1), { r: 3 })}</g>
    <g data-hotspot="boat"><path d="M548 176H692L684 168H556Z" fill="${tone(OAK, -0.05)}" stroke="#4a2c14" stroke-width="1.6"/><path d="M572 152H672L654 169H590Z" fill="${vg("#e07a4a", "#a8462a")}" stroke="#4a1c0c" stroke-width="2.2" stroke-linejoin="round"/><path d="M572 157H670" stroke="#fff" stroke-width="3" opacity=".8"/><path d="M618 152V80" stroke="#4a2c14" stroke-width="5"/><path d="M623 84Q664 112 660 146H623Z" fill="${dg("#fffdf4", "#e0d4b4")}" stroke="#6a5a3a" stroke-width="2"/><path d="M613 92Q586 118 586 146H613Z" fill="${dg("#fffdf4", "#e0d4b4")}" stroke="#6a5a3a" stroke-width="2"/><path d="M618 80L640 72L618 66Z" fill="#d0443c" stroke="#5a1612" stroke-width="1.5"/>${text(640, 132, "H", 24, "#2c3f78", `font-weight="800"`)}</g>
  `);
}
const metalPipe = () => `<rect x="118" y="24" width="34" height="210" fill="${metal(IRON)}" stroke="#14181c" stroke-width="2.2"/>${[60, 130, 200].map((y) => `<rect x="114" y="${y}" width="42" height="11" rx="3" fill="${metal(tone(IRON, 0.2))}" stroke="#14181c" stroke-width="1.8"/>`).join("")}<rect x="106" y="24" width="58" height="10" rx="3" fill="${metal(tone(IRON, 0.1))}" stroke="#14181c" stroke-width="1.8"/>`;

/* ───────────────────────── 창 ───────────────────────── */

const TOY_CSS = `<style>
  .lh-toy{display:grid;gap:8px;justify-items:center}
  .lh-toy svg.lh-main{max-height:none;width:min(100%,400px,max(320px,calc((100dvh - 236px)*.73)));display:block;touch-action:manipulation;user-select:none;-webkit-user-select:none}
  .lh-toy .lh-btn{cursor:pointer;outline:none}
  .lh-toy .lh-btn:hover,.lh-toy .lh-btn:focus-visible{filter:brightness(1.14)}
  .lh-toy .lh-btn:active{filter:brightness(.88)}
  .lh-sign{width:min(100%,400px);box-sizing:border-box;margin:0;padding:8px 12px;border-radius:8px;background:linear-gradient(#e9c877,#c39a45);color:#33220a;font-weight:700;line-height:1.45;box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 2px 6px rgba(0,0,0,.4)}
  .lh-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  .lh-acts button{min-height:48px}
  .lh-toy .lh-kept{cursor:default;filter:none!important}.lh-toy [data-w].lh-kept{display:none}.lh-toy [data-face].lh-kept text{fill:#1d8a3c}
  .lh-spin{animation:lhSpin .16s ease-out}
  .lh-turned{animation:lhTurned .24s ease-out}
  .lh-slide{animation:lhSlide .7s cubic-bezier(.2,.9,.3,1.1)}
  .lh-unfold{animation:lhUnfold .8s .25s cubic-bezier(.2,.8,.3,1.1) backwards;transform-box:fill-box;transform-origin:50% 50%}
  .lh-lid{animation:lhLid .7s cubic-bezier(.2,.8,.3,1.3)}
  .lh-pop{animation:lhPop .6s .35s cubic-bezier(.2,.8,.3,1.4) backwards;transform-origin:200px 130px}
  @keyframes lhSpin{from{transform:translateY(var(--from,-14px));opacity:.2}}
  @keyframes lhTurned{from{transform:translateX(-9px);filter:brightness(1.5)}}
  @keyframes lhSlide{from{transform:translateY(-26px)}}
  @keyframes lhUnfold{from{transform:scaleX(.3);opacity:0}}
  @keyframes lhLid{from{transform:rotate(-48deg)}}
  @keyframes lhPop{from{transform:translateY(30px) scale(.4);opacity:0}}
  @media (max-height:520px) and (min-width:600px){.lh-toy{grid-template-columns:320px minmax(0,1fr);align-items:center}.lh-toy svg.lh-main{grid-row:1 / span 2;width:320px}.lh-toy>.lh-sign{align-self:end}.lh-toy>.lh-acts{align-self:start}.lh-toy.lh-low{grid-template-rows:1fr auto}.lh-toy:not(.lh-low){grid-template-rows:auto 1fr}}
</style>`;

/** 쉬움: 장난감 등대의 글자 바퀴와 색 고리를 앞쪽 반만 미리 맞춘다. 맞춘 개수 */
function giftToy(ctx: Ctx): number {
  const f = ctx.state.flags;
  if (f.roofOpen) return 0;
  if (!f.drawerOpen) {
    const k = gift(ctx, DRAWER_WORD.length);
    if (k) ctx.state.inputs.wheels = wheelsOf(ctx.state).map((v, i) => (i < k ? String(WHEEL_LETTERS.indexOf(DRAWER_WORD[i])) : v));
    return k;
  }
  const k = gift(ctx, RING_ANSWER.length);
  if (k) {
    const at = ringsOf(ctx.state).map((v, i) => (i < k ? RING_ANSWER[i] : Number(v)));
    if (at.every((v, i) => v === RING_ANSWER[i])) at[at.length - 1] = (at[at.length - 1] + 1) % PAINTS.length;
    ctx.state.inputs.rings = at.map(String);
  }
  return k;
}

/** 장난감 등대 창. 누를 때마다 다시 그린다 (바퀴는 글자만 바꿔 손맛이 끊기지 않게) */
function openToy(ctx: Ctx) {
  const hasLetter = () => ctx.has("lastLetter") || ctx.flag("letterPlaced");
  ctx.openModal(`${TOY_CSS}<h3>장난감 등대</h3><div class="lh-toy"></div>`, (root) => {
    const box = root.querySelector<HTMLElement>(".lh-toy")!;
    let reading = false;
    let k = 0;
    const draw = (just: ToyOpts["just"] = "") => {
      k = giftToy(ctx);
      const s = ctx.state;
      const f = s.flags;
      box.classList.toggle("lh-low", !f.drawerOpen && !reading);
      if (reading) {
        box.innerHTML = `<div style="width:100%">${letterHtml()}</div><div class="lh-acts"><button type="button" data-act="toy" class="primary">← 장난감 등대로</button></div>`;
        return;
      }
      const sign = !f.drawerOpen
        ? "서랍에 새긴 글: 「줄마다 첫 글자만 읽어 봐」"
        : !f.crankTaken
          ? "서랍이 열리고 나무 껍질이 활짝 갈라졌다! 서랍 속에 무언가 있다."
          : !f.roofOpen
            ? "「진짜 등대처럼. 우표를 봐」<br>고리를 누르면 색이 바뀐다."
            : !f.matchesTaken
              ? "지붕이 열렸다! 안에 성냥이 있다."
              : "작은 인형 둘이 손을 꼭 잡고 서 있다. 하루와 하나다.";
      const acts = [
        !f.drawerOpen ? `<button type="button" data-act="pull" class="primary">서랍 당기기</button>` : "",
        f.drawerOpen && !f.crankTaken ? `<button type="button" data-act="crank" class="primary">쇠 손잡이 꺼내기</button>` : "",
        f.roofOpen && !f.matchesTaken ? `<button type="button" data-act="matches" class="primary">성냥 꺼내기</button>` : "",
        !f.roofOpen && hasLetter() ? `<button type="button" data-act="letter">편지 보기</button>` : "",
      ].join("");
      box.innerHTML = `${svg(`${toyArt(s, { live: true, just })}${f.drawerOpen && !f.crankTaken ? `<rect data-act="crank" class="lh-btn" x="60" y="${BASE_Y + 22}" width="280" height="78" fill="transparent"/>` : ""}${f.roofOpen && !f.matchesTaken ? `<rect data-act="matches" class="lh-btn" x="150" y="70" width="80" height="60" fill="transparent"/>` : ""}`, "14 30 372 518", `class="lh-main"`)}<p class="lh-sign">${k && (!f.drawerOpen || f.crankTaken) ? `🌱 ${f.drawerOpen ? "위의 두 고리는" : "초록 글자는"} 이미 맞아요.<br>` : ""}${sign}</p><div class="lh-acts">${acts}</div>`;
      for (let i = 0; i < k; i++) box.querySelectorAll(f.drawerOpen ? `[data-r="${i}"]` : `[data-w="${i}"],[data-face="${i}"]`).forEach((g) => g.classList.add("lh-kept"));
    };
    /** 두 번째 겹까지 열렸는지 살핀다 */
    const pull = () => {
      if (ctx.flag("drawerOpen")) return draw();
      if (wheelsOf(ctx.state).every((v, i) => letterOf(v) === DRAWER_WORD[i])) {
        ctx.set("drawerOpen");
        delete ctx.state.inputs.wheels;
        ctx.play("unlock");
        ctx.say("달칵! 서랍이 스르륵 나오고, 나무 껍질이 양쪽으로 활짝 열렸다. 등대 속에 또 등대가 있다!");
        draw("drawer");
      } else {
        ctx.play("wrong");
        ctx.effect("shake", "modal");
        ctx.say(hasLetter() ? "덜컥… 서랍이 꼼짝도 안 한다. 편지를 줄마다 첫 글자만 읽어 볼까?" : "덜컥… 서랍이 꼼짝도 안 한다.");
      }
      ctx.update();
    };
    const take = (item: "crank" | "matches") => {
      const [need, taken] = item === "crank" ? ["drawerOpen", "crankTaken"] : ["roofOpen", "matchesTaken"];
      if (!ctx.flag(need) || ctx.flag(taken)) return draw();
      ctx.set(taken);
      ctx.give(item);
      ctx.say(item === "crank" ? "쇠 손잡이를 얻었다! 벽에 달린 무언가에 끼우는 물건 같다." : "성냥을 얻었다! 불을 붙일 수 있다.");
      ctx.update();
      draw();
    };
    const act = (el: Element) => {
      const w = el.getAttribute("data-w");
      const r = el.getAttribute("data-r");
      const a = el.getAttribute("data-act");
      if (w !== null) {
        if (ctx.flag("drawerOpen")) return draw();
        if (Number(w) < k) return ctx.play("locked");
        const at = [...wheelsOf(ctx.state)];
        const d = Number(el.getAttribute("data-d"));
        at[Number(w)] = String((Number(at[Number(w)]) + d + WHEEL_LETTERS.length) % WHEEL_LETTERS.length);
        ctx.state.inputs.wheels = at;
        ctx.play("tap");
        const face = box.querySelector<SVGGElement>(`[data-face="${w}"]`);
        if (face) {
          face.querySelector("text")!.textContent = letterOf(at[Number(w)]);
          face.style.setProperty("--from", d > 0 ? "14px" : "-14px");
          face.classList.remove("lh-spin");
          void face.getBoundingClientRect();
          face.classList.add("lh-spin");
        }
        ctx.update();
      } else if (r !== null) {
        if (!ctx.flag("drawerOpen") || ctx.flag("roofOpen")) return draw();
        if (Number(r) < k) return ctx.play("locked");
        const at = [...ringsOf(ctx.state)];
        at[Number(r)] = String((Number(at[Number(r)]) + 1) % PAINTS.length);
        ctx.state.inputs.rings = at;
        if (at.every((v, i) => Number(v) === RING_ANSWER[i])) {
          ctx.set("roofOpen");
          delete ctx.state.inputs.rings;
          ctx.play("unlock");
          ctx.effect("flash");
          ctx.say(`찰칵! 진짜 등대와 똑같아졌다. ${ROOF_WORD} 지붕이 뿅 하고 열렸다!`);
          draw("roof");
        } else {
          ctx.play("gear");
          draw();
          box.querySelector(`[data-r="${r}"]`)?.classList.add("lh-turned");
          box.querySelector<SVGGElement>(`[data-r="${r}"]`)?.focus({ preventScroll: true });
        }
        ctx.update();
      } else if (a === "pull") pull();
      else if (a === "crank" || a === "matches") take(a);
      else if (a === "letter" || a === "toy") {
        reading = a === "letter";
        ctx.play("paper");
        draw();
        box.closest(".modal-box")?.scrollTo({ top: 0 });
      }
    };
    box.addEventListener("click", (e) => {
      const el = (e.target as Element).closest("[data-w],[data-r],[data-act]");
      if (el) act(el);
    });
    box.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = (e.target as Element).closest("g[data-w],g[data-r]");
      if (!el) return;
      e.preventDefault();
      act(el);
    });
    draw();
    // 가로로 눕힌 휴대폰에서는 창이 낮아서, 먼저 맞출 글자 바퀴가 있는 아래쪽을 보여 준다
    if (!ctx.flag("drawerOpen") && window.innerHeight <= 520) box.closest(".modal-box")?.scrollTo({ top: 9999 });
  });
}

/** 망원경 창. 등대가 켜지면 저택 창문이 깜빡인다 */
function openTelescope(ctx: Ctx) {
  const on = ctx.flag("lampUp");
  const lit = on ? H_LIGHTS : "000000000";
  ctx.openModal(`<style>.lh-win{animation:lhBlink 2.6s ease-in-out infinite}@keyframes lhBlink{0%,58%,100%{opacity:1}76%{opacity:.35}}</style><h3>망원경으로 본 바다 건너</h3>
    ${svg(`<defs><clipPath id="lhScope"><circle cx="170" cy="170" r="156"/></clipPath></defs><circle cx="170" cy="170" r="168" fill="#0c1220"/><circle cx="170" cy="170" r="162" fill="none" stroke="${GOLD}" stroke-width="5"/>
      <g clip-path="url(#lhScope)"><rect width="340" height="340" fill="${on ? vg("#1f3a7c", "#4a68ac", "#8a9ccc") : vg("#0e1a40", "#1c2f62", "#2c4274")}"/>${stars(14, 14, 312, 150, on ? 40 : 46, 12)}
      ${on ? `<path d="M-10 340L70 150L200 90L340 40V200L120 340Z" fill="#fff3b4" opacity=".16"/>` : ""}
      <path d="M-10 296Q70 246 170 246T350 290V340H-10Z" fill="${on ? vg("#3f6a58", "#2c4c48") : vg("#141f3c", "#0e1730")}"/>
      ${on ? mansion(170, 262, 178, lit, "#7a68a4") : `<path d="M86 262V110H72L112 60H214V42H232V60H232L268 110H254V262Z" fill="#101a38"/>`}
      <path d="M-10 306Q40 296 90 306T190 304T290 306T360 304V340H-10Z" fill="${on ? "#2f6294" : "#142a50"}"/></g>`, "0 0 340 340")}
    <p>${on ? "창문 아홉 개 가운데 일곱 개가 노랗게 켜졌다! 켜진 창문이 글자 하나를 그린다.<br><b>하루가 답을 보내고 있다!</b>" : "깜깜한 언덕뿐이다. <br>저 언덕 위에 하루의 저택이 있을 텐데.<br>등대에 불이 켜지면 하루도 이쪽을 볼 수 있을까?"}</p>`);
  if (on) ctx.set("seenH");
  ctx.say(on ? "저택 창문이 반짝반짝! 켜진 창문 모양을 잘 기억해 두자." : "너무 깜깜해서 아무것도 안 보인다.");
}

/** 철문의 빛 단추판 */
function openPanel(ctx: Ctx) {
  const power = ctx.flag("lampUp");
  // 쉬움: 켜야 할 단추의 앞쪽 반은 미리 켜 둔다
  const lit = [...H_LIGHTS].flatMap((v, i) => (v === "1" ? [i] : []));
  const kept = power && !ctx.flag("doorOpen") ? lit.slice(0, gift(ctx, lit.length)) : [];
  const giftPanel = (from: string[]) => {
    if (!kept.length) return;
    const at = from.map((v, i) => (kept.includes(i) ? "1" : v));
    if (at.join("") === H_LIGHTS) at[lit[lit.length - 1]] = "0";
    ctx.state.inputs.panel = at;
  };
  giftPanel(panelOf(ctx.state));
  ctx.openModal(
    `<style>
      .lh-plate{width:min(100%,320px,max(232px,calc(100dvh - 190px)));box-sizing:border-box;margin:0 auto 12px;padding:14px;border-radius:18px;background:linear-gradient(160deg,#9aa8b2,#525e68);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 -4px 0 rgba(0,0,0,.3),0 6px 18px rgba(0,0,0,.4)}
      .lh-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:14px;border-radius:12px;background:#232b34}
      .lh-grid button{aspect-ratio:1;min-height:0;padding:0;border-radius:14px;border:3px solid #10151a;background:radial-gradient(circle at 38% 30%,#93a9c0,#4c6076 75%);transition:background .15s,box-shadow .15s}
      .lh-grid button.on{background:radial-gradient(circle at 40% 34%,#fffce0,#ffd63e 62%,#eba51e);box-shadow:0 0 18px 5px rgba(255,218,90,.7)}
      .lh-off .lh-grid button{background:radial-gradient(circle at 38% 30%,#4a545e,#2a323a 75%)}
      .lh-mark{margin:12px 0 0;padding:6px;border-radius:6px;background:linear-gradient(#e9c877,#c39a45);color:#33220a;font-weight:800}
    </style><h3>철문의 빛 단추</h3>${giftNote(kept.length, "초록 테두리는 이미 맞아요. 나머지만 켜 보세요!")}
    <div class="lh-plate ${power ? "" : "lh-off"}"><div class="lh-grid">${panelOf(ctx.state).map((v, i) => `<button type="button" data-b="${i}" class="${power && v === "1" ? "on" : ""}${kept.includes(i) ? " kept" : ""}" aria-pressed="${power && v === "1"}" aria-label="${["위", "가운데", "아래"][Math.floor(i / 3)]}줄 ${["왼쪽", "가운데", "오른쪽"][i % 3]}"></button>`).join("")}</div>
      <p class="lh-mark">창문에 켜진 불처럼</p></div>
    ${power ? `<button type="button" id="lh-clear">모두 끄기</button>` : `<p>단추에 불이 안 들어온다. 등대가 잠들어 있어서 전기가 없는 모양이다.</p>`}`,
    (root) => {
      const btns = [...root.querySelectorAll<HTMLElement>("[data-b]")];
      const show = () => panelOf(ctx.state).forEach((v, i) => {
        btns[i].classList.toggle("on", v === "1");
        btns[i].setAttribute("aria-pressed", String(v === "1"));
      });
      btns.forEach((b, i) =>
        b.addEventListener("click", () => {
          if (ctx.flag("doorOpen")) return;
          if (!ctx.flag("lampUp")) {
            ctx.play("locked");
            return ctx.say("꾹. 아무 일도 일어나지 않는다. 먼저 등대에 불을 켜야 한다.");
          }
          if (kept.includes(i)) return ctx.play("locked");
          const at = [...panelOf(ctx.state)];
          at[i] = at[i] === "1" ? "0" : "1";
          ctx.state.inputs.panel = at;
          show();
          if (at.join("") !== H_LIGHTS) {
            ctx.play("press");
            return ctx.update();
          }
          ctx.set("doorOpen");
          delete ctx.state.inputs.panel;
          ctx.play("unlock");
          setTimeout(() => {
            if (!ctx.flag("doorOpen")) return;
            if (btns[0].isConnected) ctx.closeModal();
            ctx.play("door");
            ctx.effect("flash");
            ctx.say("끼이익— 철문이 열렸다! 또각또각 발소리와 콧노래가 계단을 내려온다. ♪");
            ctx.update();
          }, 650);
          setTimeout(() => {
            if (ctx.flag("doorOpen") && !ctx.state.finishedAt) ctx.win(); // 그사이 처음부터 다시 했으면 그만둔다
          }, 2600);
        })
      );
      root.querySelector("#lh-clear")?.addEventListener("click", () => {
        if (ctx.flag("doorOpen")) return;
        delete ctx.state.inputs.panel;
        giftPanel([..."000000000"]);
        ctx.play("select");
        show();
        ctx.update();
      });
    }
  );
  ctx.say(power ? "단추에 희미하게 불이 들어왔다. 누르면 켜지고, 다시 누르면 꺼진다." : "철문은 꼭 닫혀 있다. 단추 아홉 개가 달려 있지만 깜깜하다.");
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const lighthouse: Room = {
  id: "lighthouse",
  title: "바다별섬 등대",
  intro: "불 꺼진 등대에 도착했다! 위층에서 누가 콧노래를 부른다. ◀ ▶ 로 둘러보며 등대에 불을 켤 방법을 찾아보자.",
  story: toLighthouse,
  startScene: "north",
  startItems: ["lastLetter"],
  sceneLabels: { north: "장난감 등대 쪽", east: "바다 창 쪽", south: "철문 쪽", west: "난로 쪽" },
  view3d: () => import("./lighthouse3d").then((m) => m.createLighthouse3D()),
  winMessage: "철문이 열리고 따뜻한 불빛이 쏟아진다. 계단 위에서 누군가 활짝 웃으며 내려온다. 손에는 작은 등대 불씨를 들고 있다. 바다별섬 등대에 다시 불이 켜졌다!",

  items: {
    lastLetter: { name: "하나의 마지막 편지", icon: "✉️", description: "등대 우표가 붙은 편지. 골라서 편지꽂이에 꽂으면 크게 볼 수 있다." },
    crank: { name: "쇠 손잡이", icon: "🔧", description: "ㄱ자로 굽은 쇠 손잡이. 끝이 네모나다. 네모난 구멍에 끼워 돌리는 물건이다." },
    matches: { name: "성냥", icon: "🔥", description: "작은 성냥갑. '등대를 켤 때 쓰세요'라고 적혀 있다." },
    oil: { name: "기름통", icon: "🛢️", description: "찰랑찰랑 소리가 나는 빨간 통. 등불에 넣는 기름이다." },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* 북쪽 */
    model(ctx) {
      const f = ctx.state.flags;
      openToy(ctx);
      ctx.play("press");
      ctx.say(!f.drawerOpen ? "나무로 만든 장난감 등대. 맨 아래 서랍에 글자 바퀴 네 개가 달려 있다." : !f.roofOpen ? "등대 속에 또 등대! 색 고리 다섯 개가 빙글빙글 돌아간다." : "하나가 만든 장난감 등대다. 지붕까지 활짝 열렸다.");
    },
    letterstand(ctx) {
      if (!ctx.flag("letterPlaced")) {
        if (ctx.selected() !== "lastLetter") return ctx.say(ctx.has("lastLetter") ? "비어 있는 편지꽂이. 가방에서 하나의 마지막 편지를 고르고 눌러 보자." : "나무로 만든 편지꽂이다.");
        ctx.consume("lastLetter");
        ctx.set("letterPlaced");
      }
      ctx.play("paper");
      ctx.openModal(`<h3>하나의 마지막 편지</h3>${letterHtml()}`);
      ctx.say("하나의 편지를 펼쳤다. 봉투에는 커다란 등대 우표가 붙어 있다.");
    },
    shells: (ctx) => ctx.say("조개껍데기와 불가사리. 귀에 대 보니 「쏴아아—」 바다가 코를 곤다."),
    bottle(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>병 속의 편지</h3><div class="letter"><p>이 병은 어느 바다로 갈까?<br>오빠네 집 앞이면 참 좋겠다.</p><p>(세 번 띄웠는데 세 번 다 이 섬으로 돌아옴. 병도 여기가 좋은가 봐.)</p><p style="text-align:right">— 하나</p></div>`);
      ctx.say("병 속에 돌돌 말린 편지가 들어 있다.");
    },
    painting: (ctx) => ctx.say("하나가 그린 「등대가 지키는 바다」. 등대가 작은 배에게 불을 비춰 준다."),
    shellLamp: (ctx) => ctx.say("커다란 조개로 만든 등. 달걀 노른자처럼 따뜻한 빛이 난다."),

    /* 동쪽 */
    sea: (ctx) => ctx.say(ctx.flag("lampUp") ? "빛줄기가 바다를 가로질러 저 멀리 언덕까지 닿았다! 망원경으로 보면 더 잘 보일 것 같다." : "별이 가득한 밤바다. 저 멀리 언덕 위에 불 꺼진 집이 콩알만 하게 보인다."),
    telescope: openTelescope,
    lamp(ctx) {
      const f = ctx.state.flags;
      const pick = ctx.selected();
      if (f.lampUp) return ctx.say("등불이 천장 위 꼭대기 방에서 빙글빙글 돈다. 등대가 깨어났다!");
      if (pick === "crank") return ctx.say("등불에는 손잡이를 끼울 데가 없다. 오른쪽 벽에 네모난 구멍이 있는 줄 감는 바퀴가 있다.");
      if (!f.oilIn) {
        if (pick === "oil") {
          ctx.consume("oil");
          ctx.set("oilIn");
          ctx.play("water");
          return ctx.say("꼴꼴꼴… 기름을 가득 채웠다. 이제 불만 붙이면 된다.");
        }
        ctx.play("locked");
        if (pick === "matches") return ctx.say("치익— 성냥을 가까이 대 봤지만 기름이 없어서 불이 붙지 않는다. 성냥은 아껴 두자.");
        return ctx.say(ctx.has("oil") ? "기름 칸이 비어 있다. 가방에서 기름통을 고르고 등불을 눌러 보자." : "커다란 유리 등불이 쇠줄에 매달려 있다. 기름 칸이 텅 비었다.");
      }
      if (!f.lit) {
        if (pick === "matches") {
          ctx.consume("matches");
          ctx.set("lit");
          ctx.play("unlock");
          ctx.effect("flash");
          return ctx.say("화르륵! 등불이 환하게 켜졌다. 하지만 방 안에 있으면 바다까지 비출 수 없다. 위로 올려야 한다.");
        }
        return ctx.say(ctx.has("matches") ? "기름은 가득하다. 가방에서 성냥을 고르고 등불을 눌러 보자." : "기름은 가득하다. 이제 불을 붙일 것이 필요하다.");
      }
      ctx.say(f.crankOn ? "등불이 활활 탄다. 벽의 줄 감는 바퀴를 돌려 위로 올리자." : "등불이 활활 탄다. 벽의 줄 감는 바퀴로 끌어올릴 수 있을 것 같은데, 손잡이가 없다.");
    },
    winch(ctx) {
      const f = ctx.state.flags;
      if (f.lampUp) return ctx.say("쇠줄이 팽팽하게 다 감겼다. 등불은 꼭대기에 잘 있다.");
      if (!f.crankOn) {
        if (ctx.selected() !== "crank") {
          ctx.play("locked");
          return ctx.say(ctx.has("crank") ? "네모난 구멍이 있다. 가방에서 쇠 손잡이를 고르고 눌러 보자." : "쇠줄을 감는 바퀴다. 손잡이가 빠져 있고 네모난 구멍만 남았다.");
        }
        ctx.consume("crank");
        ctx.set("crankOn");
        ctx.play("unlock");
        return ctx.say(f.lit ? "철컥! 손잡이가 딱 맞는다. 이제 줄 감는 바퀴를 눌러 돌려 보자." : "철컥! 손잡이가 딱 맞는다. 등불을 켠 다음에 돌리면 되겠다.");
      }
      if (!f.lit) {
        ctx.play("locked");
        return ctx.say(f.oilIn ? "불 꺼진 등을 올려 봐야 깜깜하다. 먼저 등불에 불을 붙이자." : "불 꺼진 등을 올려 봐야 깜깜하다. 먼저 등불에 기름을 넣고 불을 붙이자.");
      }
      const n = liftOf(ctx.state) + 1;
      if (n < LIFT_FULL) {
        ctx.state.inputs.lift = [String(n)];
        ctx.play("gear");
        return ctx.say(["", "드르륵… 등불이 조금 올라갔다. 계속 돌리자!", "드르륵드르륵… 이제 반쯤 올라갔다.", "영차! 거의 다 올라갔다. 한 번만 더!"][n]);
      }
      ctx.set("lampUp");
      delete ctx.state.inputs.lift;
      ctx.play("bell");
      ctx.effect("flash");
      ctx.say("덜컹! 등불이 꼭대기에 딱 멈췄다. 빛줄기가 밤바다로 쭉 뻗어 나간다! …저 멀리 언덕에서도 무언가 반짝인다?");
    },
    crate: (ctx) => ctx.say(ctx.flag("oilIn") ? "텅 빈 기름 상자. 다음 배가 오면 다시 가득 찰 것이다." : "텅 빈 기름 상자. 「기름은 배가 가져다준다. 받은 기름은 찬장에!」라고 적혀 있다."),

    /* 남쪽 */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      openPanel(ctx);
    },
    flags: (ctx) => ctx.say("배에게 인사하는 깃발 네 장. 옆에 작은 쪽지가 있다. 「낡은 배 한 척이 세 번 왔다가 폭풍에 세 번 돌아갔다. 누구였을까?」"),
    boots: (ctx) => ctx.say("노란 장화 두 켤레. 큰 쪽은 한 번도 안 신은 새것이다. 꼬리표에 「오빠 것」이라고 적혀 있다."),
    scarf: (ctx) => ctx.say("남색 목도리가 걸려 있다. 하루의 주황 목도리와 뜨개 무늬가 똑같다! 비옷 자리는 비어 있다."),
    gull: (ctx) => ctx.say("갈매기가 고개를 갸웃한다. 「끼룩?」 …생선 통조림을 기다리는 얼굴이다."),

    /* 서쪽 */
    stove: (ctx) => ctx.say("난로가 타닥타닥 탄다. 주전자에서는 코코아 냄새가 난다."),
    calendar(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>벽에 걸린 달력</h3>${svg(calendarArt(), "0 0 300 340")}<p>배는 언제나 똑같은 날수를 두고 온다.<br>오늘 뒤로는 아직 동그라미가 없다.</p>`);
      ctx.say("배가 온 날마다 빨간 동그라미가 그려져 있다.");
    },
    chair: (ctx) => ctx.say("흔들의자가 아직 흔들흔들한다. 방금까지 누가 앉아 있었나 보다."),
    boat: (ctx) => ctx.say("장난감 배. 돛에 「H」라고 적혀 있다. 하루의 H일까, 하나의 H일까?"),
    cabinet(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (ctx.flag("oilTaken")) return ctx.say("잼과 생선 통조림이 남아 있다. 생선이 훨씬 많다. 갈매기 몫인가?");
        ctx.set("oilTaken");
        ctx.give("oil");
        return ctx.say("기름통을 얻었다! 흔드니 찰랑찰랑 소리가 난다.");
      }
      openLock(ctx, {
        id: "lhCabinet",
        kind: "dial",
        title: "기름 찬장",
        desc: "문에 적힌 글: <b>「다음에 배가 올 두 날」</b><br>앞의 두 칸은 먼저 오는 날, 뒤의 두 칸은 그다음 날",
        answer: cabinetCode(),
        onOpen: () => ctx.set("cabinetOpen"),
        success: "철컥! 찬장 문이 활짝 열렸다.",
        fail: "덜컥… 열리지 않는다. 배가 며칠마다 오는지 달력에서 세어 보자.",
      });
      ctx.say("숫자 네 자리 자물쇠가 달린 찬장이다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ lines: LETTER_LINES, wheel: WHEEL_LETTERS, rings: RING_ANSWER, roof: ROOF_WORD, ships: SHIP_DAYS, today: TODAY } = VERSIONS[n]);
    DRAWER_WORD = LETTER_LINES.map((l) => l[0]);
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (f.doorOpen) return ["철문이 열렸어!", "남쪽 계단 위에서 누가 기다리고 있어.", "남쪽 철문을 한 번 더 눌러!"];
    if (f.lampUp && !f.seenH)
      return ["등대 불빛이 바다를 건너갔어. 저 멀리서 누가 답을 보내고 있지 않을까?", "동쪽 창가에 망원경이 있어.", "동쪽 망원경을 눌러 저택 창문을 봐. 켜진 창문이 글자 H 모양이야."];
    if (f.lampUp)
      return ["저택 창문 아홉 개와 똑같이 생긴 단추판을 어디서 봤더라?", "남쪽 철문에 단추가 아홉 개 있어. 망원경으로 본 창문처럼 켜면 돼.", "남쪽 철문을 누르고 글자 H 모양으로 켜. 왼쪽 세로줄 세 개, 한가운데 하나, 오른쪽 세로줄 세 개!"];
    if (f.lit && f.crankOn) return ["환한 등불은 높은 곳에 있어야 멀리까지 보여.", "줄 감는 바퀴를 돌리면 쇠줄이 감기면서 등불이 올라가.", "동쪽 벽의 줄 감는 바퀴를 등불이 꼭대기에 닿을 때까지 여러 번 눌러."];
    if (f.lit && has("crank")) return ["등불을 위로 끌어올릴 장치가 있어.", "동쪽 벽의 줄 감는 바퀴에 네모난 구멍이 있지? 가방에 딱 맞는 물건이 있어.", "가방에서 쇠 손잡이를 고르고 동쪽 벽의 줄 감는 바퀴를 눌러."];
    if (f.oilIn && !f.lit && has("matches")) return ["등불에 기름은 찼어. 이제 무엇이 필요할까?", "성냥으로 등불을 켤 수 있어.", "가방에서 성냥을 고르고 동쪽의 큰 등불을 눌러."];
    if (has("oil")) return ["기름은 어디에 넣는 물건일까?", "동쪽 큰 등불의 기름 칸이 비어 있어.", "가방에서 기름통을 고르고 동쪽의 큰 등불을 눌러."];
    if (!f.drawerOpen)
      return [
        "북쪽 장난감 등대의 맨 아래 서랍에 「줄마다 첫 글자만 읽어 봐」라고 적혀 있어. 줄이 여러 개인 글을 가지고 있지 않아?",
        "가방 속 하나의 마지막 편지를 봐. 편지꽂이에 꽂거나, 장난감 등대 창에서 「편지 보기」를 누르면 크게 보여. 네 줄의 첫 글자만 이어서 읽어 봐.",
        `북쪽 장난감 등대를 누르고, 글자 바퀴를 왼쪽부터 ${DRAWER_WORD.join("·")} 로 맞춘 뒤 「서랍 당기기」를 눌러.`,
      ];
    if (!f.crankTaken) return ["열린 서랍 안을 봤어?", "장난감 등대 서랍 속에 쇠 손잡이가 있어.", "북쪽 장난감 등대를 누르고 「쇠 손잡이 꺼내기」를 눌러."];
    if (!f.roofOpen)
      return [
        "장난감 등대를 진짜 등대와 똑같은 색으로 만들어야 해. 진짜 등대 그림이 어디 있더라?",
        "하나의 편지 봉투에 등대 우표가 붙어 있어. 색 이름도 적혀 있으니, 위에서부터 차례로 맞춰 봐.",
        `북쪽 장난감 등대의 고리를 눌러 위에서부터 ${RING_ANSWER.map((i) => PAINTS[i].name).join("·")} 으로 맞춰.`,
      ];
    if (!f.matchesTaken) return ["지붕이 열린 장난감 등대 속을 봤어?", "장난감 등대 꼭대기에 성냥이 있어.", "북쪽 장난감 등대를 누르고 「성냥 꺼내기」를 눌러."];
    if (!f.cabinetOpen)
      return [
        "서쪽 찬장에 기름이 있을 것 같아. 「다음에 배가 올 두 날」은 어떻게 알 수 있을까?",
        `서쪽 달력을 봐. 배는 ${SHIP_DAYS.join("일, ")}일에 왔어. 며칠마다 오는지 세어 보고, 그다음 두 번을 알아맞혀 봐.`,
        `배는 ${SHIP_DAYS[1] - SHIP_DAYS[0]}일마다 와. 다음은 ${nextDays().join("일과 ")}일이야. 서쪽 찬장 자물쇠를 ${cabinetCode()} 로 맞춰.`,
      ];
    return ["찬장 문이 열렸어. 안을 살펴봐.", "찬장 아래 칸에 빨간 통이 있어.", "서쪽의 열린 찬장을 눌러 기름통을 챙겨."];
  },
  meta: {
    difficulty: 4,
    fear: 1,
    minutes: 16,
    lockRatio: 35,
    tagline: "불 꺼진 등대, 상자 속의 상자, 그리고 바다 건너 온 답장",
  },
};
