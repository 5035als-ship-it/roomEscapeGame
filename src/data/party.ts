import { gift, giftNote, seat } from "../engine/easy";
import type { Ctx, GameState, Hint, Room } from "../engine/types";
import { josa } from "../engine/josa";
import { openLock } from "../engine/locks";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { settings } from "../engine/settings";
import { playNote } from "../engine/sound";
import { ball, bevel, boards, curtain, defs, dg, frame, glow, ground, hg, knob, leaf, light, metal, metalV, moulding, panelling, paper, pattern, pot, rng, slab, table, tone, vg, wood } from "../engine/paint";
import { toParty } from "./story";

/*
 * 「멈춘 생일 파티」 (15단계, 마지막 방)
 *
 * 다섯 가지 파티 준비를 마칠 때마다 남쪽 문 위 깃발에 글자가 하나씩 켜진다. 준비 순서는 자유.
 * 다시 하면 ①·③·⑤ 의 답이 바뀐다 (VERSIONS). 자장가·나이·「함께」는 이야기라서 그대로다.
 *   ① 사진 줄(서쪽)   → ㅎ : 생일 사진 다섯 장을 어릴 때부터 차례로
 *   ② 실로폰(서쪽)     → ㅏ : 악보대로 솔·미·미·파·레
 *   ③ 선물과 시계(동쪽) → ㅁ : 꽃 색(파랑·하양·노랑) → 태엽 열쇠 → 멈춘 시계
 *   ④ 케이크(북쪽)     → ㄲ : 일흔 살 = 큰 초 7, 작은 초 0 → 등대 불씨로 불 붙이기
 *   ⑤ 인형 무대(동쪽)   → ㅔ : 대본대로 토끼·여우·부엉이·곰
 * 다 켜지면 문 자물쇠의 답 「함께」.
 */

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

export interface Prep { flag: string; letter: string; name: string; icon: string; where: string; color: string }
/** 준비 다섯 가지. 깃발 왼쪽부터의 순서 */
export const PREPS: Prep[] = [
  { flag: "photosDone", letter: "ㅎ", name: "사진 줄", icon: "📷", where: "서쪽", color: "#e8574a" },
  { flag: "songDone", letter: "ㅏ", name: "노래", icon: "🎵", where: "서쪽", color: "#f0a02e" },
  { flag: "clockOn", letter: "ㅁ", name: "시계", icon: "🕒", where: "동쪽", color: "#3fa05c" },
  { flag: "candlesLit", letter: "ㄲ", name: "케이크", icon: "🎂", where: "북쪽", color: "#3f7fd0" },
  { flag: "stageDone", letter: "ㅔ", name: "인형극", icon: "🎭", where: "동쪽", color: "#9058c4" },
];
export const DOOR_ANSWER = ["함", "께"];
const DOOR_WHEEL = ["하", "두", "께", "루", "해", "나", "함", "리", "둘", "게"];

export const prepCount = (s: GameState) => PREPS.filter((p) => s.flags[p.flag]).length;
export const allReady = (s: GameState) => prepCount(s) === PREPS.length;

/** 생일 사진. 어릴 때부터 차례로. k 는 [하루, 하나] 의 키 (11번 방 키 재기처럼 7살·9살만 똑같다) */
export let PHOTOS: readonly { age: number; k: readonly [number, number]; caption: string }[] = [
  { age: 5, k: [0.54, 0.46], caption: "첫 케이크" },
  { age: 7, k: [0.62, 0.62], caption: "키가 똑같아!" },
  { age: 9, k: [0.74, 0.74], caption: "인형극 한 날" },
  { age: 12, k: [0.9, 1.01], caption: "여행 책 선물" },
  { age: 20, k: [0.83, 0.8], caption: "스무 살 — 하나가 떠나는 날" },
];
/** 사진을 거는 순서와 그 아래 적힌 글 */
let PHOTO_ANSWER = [0, 1, 2, 3, 4];
export let PHOTO_SIGN = "어릴 때부터 차례로";
const PHOTO_START = ["3", "0", "4", "2", "1"];

/** 실로폰 여덟 음 */
export const NOTES = [
  { id: "do", name: "도", colorName: "빨강", color: "#e0483e" },
  { id: "re", name: "레", colorName: "주황", color: "#ef8a34" },
  { id: "mi", name: "미", colorName: "노랑", color: "#f2c62e" },
  { id: "fa", name: "파", colorName: "초록", color: "#48a35a" },
  { id: "sol", name: "솔", colorName: "파랑", color: "#3f8ade" },
  { id: "la", name: "라", colorName: "남색", color: "#3c4fa8" },
  { id: "si", name: "시", colorName: "보라", color: "#8c57c6" },
  { id: "do2", name: "높은 도", colorName: "분홍", color: "#f0829e" },
] as const;
/** 하나의 자장가 (4번 방 노래) */
export const SONG = ["sol", "mi", "mi", "fa", "re"];
const noteOf = (id: string) => NOTES.find((n) => n.id === id)!;

/** 하나의 꽃: 바깥부터 안쪽으로 */
export let FLOWER: readonly { code: string; name: string; where: string; color: string }[] = [
  { code: "B", name: "파랑", where: "바깥 꽃잎", color: "#4a86dc" },
  { code: "W", name: "하양", where: "안쪽 꽃잎", color: "#ffffff" },
  { code: "Y", name: "노랑", where: "한가운데", color: "#f4c03a" },
];

/** 초: 큰 초는 열 살, 작은 초는 한 살. 스무 살에 헤어지고 오십 년이 지났다 */
const AGE = 20 + 50;
export const CANDLES = [Math.floor(AGE / 10), AGE % 10] as const;
/** 케이크는 오십 년 전 스무 살 생일 그대로라 처음엔 큰 초 두 개 */
const CANDLE_START = [2, 0];

/** 인형 무대의 인형들 */
export type CastId = "rabbit" | "fox" | "owl" | "bear";
export const CAST: { id: CastId; name: string }[] = [
  { id: "rabbit", name: "토끼" },
  { id: "fox", name: "여우" },
  { id: "owl", name: "부엉이" },
  { id: "bear", name: "곰" },
];
/** 왼쪽부터 설 차례 (CAST 번호) */
let STAGE_ANSWER = [0, 1, 2, 3];
const STAGE_START = ["2", "3", "0", "1"];
export let SCRIPT_RULES = [
  "토끼는 맨 왼쪽에 선다.",
  "여우는 토끼 바로 옆에서 부엉이와 나란히 손을 잡는다.",
  "곰은 부엉이 바로 오른쪽에서 달을 든다.",
];
const castNames = () => STAGE_ANSWER.map((k) => CAST[k].name);

const petals = (...list: [code: string, name: string, color: string][]) => list.map(([code, name, color], i) => ({ code, name, color, where: ["바깥 꽃잎", "안쪽 꽃잎", "한가운데"][i] }));
/** 선물 꽃을 부르는 말. 그림일기의 꽃(파랑·하양·노랑)이 아닌 색이면 「가장 좋아하는」이라고 하지 않는다 */
const flowerWord = () => (FLOWER === VERSIONS[0].flower ? "가장 좋아하는" : "오늘 고른");
/** 다시 할 때 바뀌는 답 (0 = 처음 답) */
const VERSIONS = [
  { photos: PHOTOS, hang: PHOTO_ANSWER, sign: PHOTO_SIGN, flower: FLOWER, stage: STAGE_ANSWER, rules: SCRIPT_RULES },
  {
    photos: PHOTOS, hang: [4, 3, 2, 1, 0], sign: "나이 많은 사진부터",
    flower: petals(["Y", "노랑", "#f4c03a"], ["R", "빨강", "#d8453c"], ["B", "파랑", "#4a86dc"]),
    stage: [3, 0, 1, 2],
    rules: ["곰은 맨 왼쪽에서 달을 든다.", "토끼는 곰 바로 옆에서 여우와 나란히 손을 잡는다.", "부엉이는 여우 바로 오른쪽에 선다."],
  },
  {
    photos: [
      { age: 4, k: [0.5, 0.5], caption: "촛불 후후!" },
      { age: 6, k: [0.57, 0.6], caption: "앞니 빠진 날" },
      { age: 8, k: [0.69, 0.66], caption: "눈사람 만든 날" },
      { age: 11, k: [0.84, 0.92], caption: "자전거 선물" },
      PHOTOS[4],
    ] as typeof PHOTOS,
    hang: [0, 1, 2, 3, 4], sign: "어릴 때부터 차례로",
    flower: petals(["P", "보라", "#8a55c9"], ["Y", "노랑", "#f4c03a"], ["R", "빨강", "#d8453c"]),
    stage: [1, 2, 3, 0],
    rules: ["여우는 맨 왼쪽에 선다.", "부엉이는 여우 바로 옆에서 곰과 나란히 손을 잡는다.", "토끼는 달을 든 곰 바로 오른쪽에 선다."],
  },
];

/** 시계가 멈춘 때 */
export const STOPPED = { hour: 3, minute: 40 };

/** 저장된 자리 순서. 이상한 값이면 처음 순서 */
function orderOf(s: GameState, key: string, start: string[]) {
  const v = s.inputs[key];
  return v && v.length === start.length && start.every((x) => v.includes(x)) ? v : start;
}
export const photoOrder = (s: GameState) => orderOf(s, "photos", PHOTO_START).map(Number);
export const stageOrder = (s: GameState) => orderOf(s, "stage", STAGE_START).map(Number);
export function candleCount(s: GameState): [number, number] {
  const v = s.inputs.candles;
  const at = (i: number) => {
    const n = Number(v?.[i]);
    return v && Number.isInteger(n) && n >= 0 && n <= 9 ? n : CANDLE_START[i];
  };
  return [at(0), at(1)];
}

/** 지난 열네 방의 기념품 */
export const SOUVENIRS = [
  { name: "책", line: "잠긴 서재의 책. 여기서 눈을 뜬 것이 꼭 어제 일 같다." },
  { name: "꽃", line: "유리 온실의 꽃. 오십 년 만에 피어서 할아버지 목소리가 떨렸다." },
  { name: "별", line: "천문대의 별. 하루별과 하나별은 지금도 나란히 붙어 있다." },
  { name: "오르골", line: "음악실의 오르골. 하나의 자장가가 들어 있다. 흥얼흥얼…" },
  { name: "톱니", line: "시계탑의 톱니. 이 집의 시간은 톱니만으로는 가지 않는다고 했지." },
  { name: "인형", line: "인형극장의 여우 인형. 사실은 달을 돌려줄 생각이었을 거다." },
  { name: "붓", line: "화가의 작업실 붓. 이제는 웃는 얼굴도 다 그릴 수 있겠다." },
  { name: "약병", line: "실험실의 약병. 실패해서 참 다행인 약이다." },
  { name: "배", line: "선장실의 배. 폭풍이 세 번 돌려세워도 가고 싶던 곳이 있었다." },
  { name: "금화", line: "금고의 금화. 그런데 진짜 보물은 금화가 아니었다." },
  { name: "호루라기", line: "나무집의 호루라기. 불면 밤하늘에서 기차가 온다. 지금은 참자." },
  { name: "기차표", line: "하나가 오빠에게 남긴 기차표. 오십 년 만에 구멍이 뽕뽕 났다." },
  { name: "우표", line: "구름 우체국의 우표. 오백 통이 넘는 편지에 붙어 있었다." },
  { name: "등대", line: "바다별섬의 등대. 이 불빛이 두 사람을 다시 이어 주었다." },
] as const;

/* ───────────────────────── 그림 도구 ───────────────────────── */

export const svg = (inner: string, viewBox = "0 0 800 500") => `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;
const n1 = (v: number) => +v.toFixed(1);
const F = (d: string, c: string, more = "") => `<path d="${d}" fill="${c}" ${more}/>`;
const L = (d: string, c: string, w = 3, more = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const C = (x: number, y: number, r: number, c: string, more = "") => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c}" ${more}/>`;
/** 별 꼭짓점 */
const starPts = (cx: number, cy: number, R: number, r = R * 0.44) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const q = i % 2 ? r : R;
    return `${n1(cx + q * Math.cos(a))},${n1(cy + q * Math.sin(a))}`;
  }).join(" ");
const heart = (x: number, y: number, k: number, c: string) => `<path d="M0 3Q-9 -4 -5 -8Q-1 -10 0 -5Q1 -10 5 -8Q9 -4 0 3Z" transform="translate(${x} ${y}) scale(${k})" fill="${c}"/>`;

const GOLD = "#e6b453";
const LINE = "#6a3a20";
const CREAM = "#f3dbb8";
const OAK = "#b9773f";
export const PARTY_COLORS = ["#e8574a", "#f5b83a", "#4aa566", "#3f8ad4", "#9a62cc", "#f08aa8"];

const LOOK: Look = { light: "#fff2d0", lightPower: 0.5, edge: "#7a3414", edgePower: 0.24, tagBg: "#5a2a18", tagFg: "#fff3dc", tagY: 32 };

/** 삼각 깃발 줄. (x0,y)에서 (x1,y)까지 sag 만큼 처진다 */
function bunting(x0: number, x1: number, y: number, sag: number, n: number, from = 0, size = 26) {
  const at = (t: number) => [x0 + (x1 - x0) * t, y + sag * 4 * t * (1 - t)];
  let out = L(`M${x0} ${y}Q${(x0 + x1) / 2} ${y + sag * 2} ${x1} ${y}`, "#a8744a", 2.4);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = at((i + 0.14) / n);
    const [bx, by] = at((i + 0.86) / n);
    const c = PARTY_COLORS[(i + from) % PARTY_COLORS.length];
    const [mx, my] = [(ax + bx) / 2 - (by - ay) * 0.4, (ay + by) / 2 + size];
    out += `<path d="M${n1(ax)} ${n1(ay)}L${n1(bx)} ${n1(by)}L${n1(mx)} ${n1(my)}Z" fill="${vg(tone(c, 0.2), tone(c, -0.12))}" stroke="${tone(c, -0.5)}" stroke-width="1.3" stroke-linejoin="round"/>`;
    if ((i + from) % 2) out += C(mx, (ay + by) / 2 + size * 0.32, 2.6, "#fff6dc") + C(mx - 5, (ay + by) / 2 + size * 0.14, 1.6, "#fff6dc") + C(mx + 5, (ay + by) / 2 + size * 0.14, 1.6, "#fff6dc");
    else out += L(`M${n1(ax + 4)} ${n1(ay + 5)}L${n1(bx - 4)} ${n1(by + 5)}`, "#fff6dc", 2.2);
  }
  return `<g pointer-events="none">${out}</g>`;
}
/** 접었다 펴는 종이 공 장식 */
function paperBall(x: number, y: number, r: number, c: string, top = 0) {
  const ribs = [-0.72, -0.4, 0, 0.4, 0.72].map((k) => `<ellipse cx="${x}" cy="${y}" rx="${n1(Math.abs(k) * r)}" ry="${r}" fill="none" stroke="${tone(c, -0.3)}" stroke-width="1.2" opacity=".55"/>`).join("");
  return `<g pointer-events="none">${L(`M${x} ${top}V${y - r}`, "#b98a5a", 1.6)}<circle cx="${x}" cy="${y}" r="${r}" fill="${ball(c)}" stroke="${tone(c, -0.5)}" stroke-width="1.6"/>${ribs}${L(`M${x} ${y - r}V${y + r}`, tone(c, -0.3), 1.2, 'opacity=".55"')}${C(x, y - r, 3, GOLD)}${C(x, y + r, 3, GOLD)}${L(`M${x} ${y + r}v10M${x - 3} ${y + r}v8M${x + 3} ${y + r}v8`, c, 1.8)}</g>`;
}
/** 풍선 하나 */
function balloon(x: number, y: number, r: number, c: string, tx: number, ty: number) {
  return `${L(`M${x} ${y + r * 1.22}Q${n1((x + tx) / 2 + (x - tx) * 0.3)} ${n1((y + ty) / 2)} ${tx} ${ty}`, "#fff8e8", 1.8, 'opacity=".85"')}<path d="M${x - 4} ${n1(y + r * 1.26)}L${x} ${n1(y + r * 1.08)}L${x + 4} ${n1(y + r * 1.26)}Z" fill="${tone(c, -0.2)}"/><path d="M${x} ${n1(y + r * 1.14)}C${n1(x - r * 1.05)} ${n1(y + r * 0.6)} ${n1(x - r * 1.05)} ${n1(y - r)} ${x} ${y - r}C${n1(x + r * 1.05)} ${n1(y - r)} ${n1(x + r * 1.05)} ${n1(y + r * 0.6)} ${x} ${n1(y + r * 1.14)}Z" fill="${ball(c)}" stroke="${tone(c, -0.45)}" stroke-width="1.6"/><ellipse cx="${n1(x - r * 0.32)}" cy="${n1(y - r * 0.42)}" rx="${n1(r * 0.16)}" ry="${n1(r * 0.28)}" fill="#fff" opacity=".75" transform="rotate(24 ${n1(x - r * 0.32)} ${n1(y - r * 0.42)})"/>`;
}
/** 고깔모자. 밑변 가운데 (x, y) */
const partyHat = (x: number, y: number, k: number, c: string, c2: string, rot = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><path d="M-15 0Q0 6 15 0L0 -36Z" fill="${hg(tone(c, 0.1), tone(c, 0.35), tone(c, -0.2))}" stroke="${tone(c, -0.5)}" stroke-width="1.6" stroke-linejoin="round"/>${C(-5, -8, 2.6, c2)}${C(5, -10, 2.6, c2)}${C(0, -20, 2.4, c2)}${C(0, -37, 5, c2, `stroke="${tone(c2, -0.4)}" stroke-width="1"`)}</g>`;

/** 공중에 멈춘 색종이. 시계가 가면 천천히 흩날린다. clear 자리(단서가 있는 곳)는 비워 둔다 */
type Rect = [x0: number, y0: number, x1: number, y1: number];
function confetti(seed: number, moving: boolean, clear: Rect[]) {
  const r = rng(seed);
  const piece = (x: number, y: number, i: number) => {
    const c = PARTY_COLORS[i % PARTY_COLORS.length];
    const rot = Math.round(r() * 180);
    const w = n1(5 + r() * 5);
    const shape = i % 4 === 0 ? L("M-6 0q3 -7 6 0t6 0", c, 2.6) : i % 4 === 1 ? C(0, 0, n1(w * 0.42), c) : `<rect x="${-w / 2}" y="${-w * 0.32}" width="${w}" height="${n1(w * 0.64)}" rx="1" fill="${c}"/><path d="M${-w / 2} ${n1(-w * 0.32)}h${w}" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/>`;
    return `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot})">${shape}</g>`;
  };
  const spots: number[][] = [];
  for (let k = 0; k < 400 && spots.length < 34; k++) {
    const [x, y] = [12 + r() * 776, 66 + r() * 330];
    if (!clear.some((c) => x > c[0] && x < c[2] && y > c[1] && y < c[3])) spots.push([x, y]);
  }
  const all = spots.map(([x, y], i) => piece(x, y, i)).join("");
  const landed = moving ? `<g opacity=".95">${Array.from({ length: 30 }, (_, i) => piece(20 + r() * 760, 412 + r() * 80, i)).join("")}</g>` : "";
  if (!moving || settings().reduceMotion) return `<g pointer-events="none">${landed}${all}</g>`;
  return `<g pointer-events="none">${landed}<g>${all}<g transform="translate(0 -500)">${all}</g><animateTransform attributeName="transform" type="translate" values="0 0;14 125;-6 250;12 375;0 500" dur="30s" repeatCount="indefinite"/></g></g>`;
}

/** 벽지·벽판·바닥까지 갖춘 벽 하나 */
function wall(label: string, s: GameState, seed: number, clear: Rect[], inner: string) {
  const star = (x: number, y: number, r: number, c: string) => `<polygon points="${starPts(x, y, r)}" fill="${c}"/>`;
  const wallpaper = pattern("ptPaper", 128, 120, `<rect width="128" height="120" fill="#fbdcae"/><rect width="64" height="120" fill="#f9d09c"/><path d="M0 0V120M64 0V120" stroke="#fff3da" stroke-width="2.4"/><g opacity=".8">${star(32, 28, 8, "#f39a80")}${star(96, 88, 8, "#f39a80")}${heart(96, 32, 1.1, "#8cc4b4")}${heart(32, 92, 1.1, "#8cc4b4")}${C(12, 60, 2.6, "#f2b84e")}${C(52, 62, 2.6, "#8fb6de")}${C(76, 58, 2.6, "#8fb6de")}${C(116, 62, 2.6, "#f2b84e")}${C(64, 6, 1.8, "#f39a80")}${C(64, 116, 1.8, "#f39a80")}</g>`);
  return svg(`${sceneDefs("pt", LOOK)}
    <rect width="800" height="302" fill="${wallpaper}"/>
    <rect width="800" height="302" fill="${vg("#e88a4a", "#ffe9c4")}" opacity=".14"/>
    ${panelling(300, 102, CREAM)}${moulding(0, 22, GOLD)}${boards(402, "#c98b52", 12, 0.16)}
    ${objects("pt", inner)}
    ${confetti(seed, !!s.flags.clockOn, clear)}
    ${finish("pt", label, LOOK)}`);
}

/* ───────────────────────── 사람과 인형 ───────────────────────── */

const HAIR = "#5a3822";
const SKIN = "#ffdcb8";
const HARU = "#f2b632";
const HANA = "#3c5eac";

/** 사진 속 쌍둥이. (x, y) 는 발끝, k 는 키. grown 이면 어른 */
export function twin(x: number, y: number, k: number, girl: boolean, grown = false) {
  const c = girl ? HANA : HARU;
  const leg = grown ? 34 : 12;
  const top = -leg - (grown ? 40 : 30);
  const head = top - 14;
  const r = grown ? 15 : 18;
  return `<g transform="translate(${x} ${y}) scale(${k})">
    ${L(`M-5 ${-leg}V-2M5 ${-leg}V-2`, "#5a4030", 6)}${L("M-8 -1H-3M3 -1H8", "#3a2418", 5)}
    ${F(girl ? `M-10 ${top}Q0 ${top - 4} 10 ${top}L17 ${-leg + 6}H-17Z` : `M-11 ${top}Q0 ${top - 4} 11 ${top}L13 ${-leg + 3}H-13Z`, vg(tone(c, 0.2), tone(c, -0.18)), `stroke="${tone(c, -0.5)}" stroke-width="1"`)}
    ${L(`M-11 ${top + 5}L-19 ${top + 22}M11 ${top + 5}L19 ${top + 22}`, tone(c, -0.05), 6)}
    ${girl ? C(-r - 1, head - 3, r * 0.4, HAIR) + C(r + 1, head - 3, r * 0.4, HAIR) + C(-r + 2, head - 6, 2.4, "#f08aa8") + C(r - 2, head - 6, 2.4, "#f08aa8") : ""}
    ${C(0, head - 4, r, HAIR)}${C(0, head, r - 2, SKIN)}${F(`M${-r + 1} ${head - 4}Q${-r * 0.5} ${head - r - 3} 0 ${head - r}Q${r * 0.5} ${head - r - 3} ${r - 1} ${head - 4}Q4 ${head - 11} 0 ${head - 9}Q-6 ${head - 11} ${-r + 1} ${head - 4}Z`, HAIR)}
    ${C(-5.5, head + 1, 2, "#3a2414")}${C(5.5, head + 1, 2, "#3a2414")}${C(-9.5, head + 6, 2.6, "#ffb0a0")}${C(9.5, head + 6, 2.6, "#ffb0a0")}
    ${grown && !girl ? L(`M-3.5 ${head + 8}Q0 ${head + 7} 3.5 ${head + 8}`, "#b04a40", 2) + L(`M-8 ${head - 3}l5 -2M8 ${head - 3}l-5 -2`, HAIR, 1.6) : L(`M-5 ${head + 6}Q0 ${head + 11} 5 ${head + 6}`, "#b04a40", 2)}
    ${grown && girl ? `<rect x="15" y="-24" width="24" height="18" rx="3" fill="#a8683a" stroke="#5a3218" stroke-width="1.6"/>${L("M22 -24v-4h10v4M15 -15h24", "#5a3218", 1.8)}` : ""}</g>`;
}

/** 생일 사진 한 장 (120×140). caption 이면 아래 여백에 글씨까지 */
export function photoArt(i: number, caption = true) {
  const p = PHOTOS[i];
  const grown = p.age >= 20;
  const rows = p.age <= 7 ? [p.age] : [Math.floor(p.age / 2), Math.ceil(p.age / 2)];
  const step = p.age >= 20 ? 4.6 : p.age <= 7 ? 7 : 8;
  const candles = rows.map((n, row) => {
    const back = rows.length === 2 && row === 0;
    const y = back ? 67 : 73;
    const h = back ? 13 : 9;
    return Array.from({ length: n }, (_, j) => {
      const x = n1(60 + (j - (n - 1) / 2) * step);
      const c = PARTY_COLORS[(j + row * 2) % 4];
      return `<rect x="${n1(x - 1.3)}" y="${y - h}" width="2.6" height="${h}" fill="${c}"/><ellipse cx="${x}" cy="${y - h - 2.6}" rx="1.7" ry="2.8" fill="#ff9a2a"/><ellipse cx="${x}" cy="${y - h - 2}" rx=".8" ry="1.5" fill="#fff6c0"/>`;
    }).join("");
  }).join("");
  const bg = [["#ffe6b8", "#ffd0a0"], ["#d6eef2", "#b6dce6"], ["#e2f0d0", "#c4e0ae"], ["#f6dcea", "#e8bcd4"], ["#d8dcf4", "#b4bce4"]][i];
  return `<g><rect x="2" y="3" width="118" height="137" fill="#000" opacity=".22"/><rect width="118" height="137" rx="2" fill="${dg("#fffefa", "#f1e8d8")}" stroke="#b9a68a" stroke-width="1.2"/>
    <svg x="7" y="7" width="104" height="100" viewBox="7 7 104 100">
      <rect x="7" y="7" width="104" height="100" fill="${vg(bg[0], bg[1])}"/>
      ${L("M7 16Q34 26 60 16T111 16", "#b98a5a", 1)}${[14, 27, 40, 53, 66, 79, 92, 104].map((x, k) => F(`M${x - 4} ${18 + (k % 3)}h8l-4 8Z`, PARTY_COLORS[(k + i) % 6])).join("")}
      <rect x="7" y="96" width="104" height="11" fill="#c98b52"/><path d="M7 96H111" stroke="#8a5428" stroke-width="1"/>
      ${twin(24, 104, p.k[0], false, grown)}${twin(96, 104, p.k[1], true, grown)}
      <rect x="35" y="87" width="50" height="17" fill="${vg("#ffffff", "#ecdcc8")}" stroke="#c9a884" stroke-width="1"/>${L("M35 98q4 5 8 0t8 0t8 0t8 0t8 0t8 0", "#f08a72", 1.6)}
      <rect x="35.5" y="73" width="49" height="14" rx="3" fill="${vg("#fff3e2", "#f2cfb4")}" stroke="#b87a5a" stroke-width="1"/><ellipse cx="60" cy="72" rx="24.5" ry="5" fill="#fffaf0" stroke="#b87a5a" stroke-width=".9"/>${L("M36 79q4 4 8 0t8 0t8 0t8 0t8 0t8 0", "#f08aa8", 2.4)}
      ${candles}
    </svg><rect x="7" y="7" width="104" height="100" fill="none" stroke="#8a7a62" stroke-opacity=".5" stroke-width="1"/>
    ${caption ? (grown ? `<text x="59" y="119" font-size="11" font-weight="bold" text-anchor="middle" fill="#5a3a28">스무 살</text><text x="59" y="132" font-size="10.5" text-anchor="middle" fill="#5a3a28">하나가 떠나는 날</text>` : `<text x="59" y="126" font-size="12" text-anchor="middle" fill="#5a3a28">${p.caption}</text>`) : ""}</g>`;
}

/** 하루 할아버지·하나 할머니. 문이 열리면 서 있다. (x, y) 는 발끝 */
const oldHaru = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})">${L("M-8 -12V-2M8 -12V-2", "#4a3a34", 7)}${F("M-16 -66Q0 -73 16 -66L23 -9H-23Z", vg("#9f72c6", "#6a4490"), 'stroke="#3c2658" stroke-width="1.6"')}${L("M0 -58V-11", "#53337a", 1.6)}${C(-4, -40, 1.8, GOLD)}${C(-4, -26, 1.8, GOLD)}
  ${C(0, -84, 18, SKIN, 'stroke="#a87850" stroke-width="1"')}${F("M-16 -80Q-17 -59 0 -57Q17 -59 16 -80Q8 -72 0 -74Q-8 -72 -16 -80Z", "#f8f5f0", 'stroke="#c9c0b4" stroke-width="1"')}${F("M-21 -92Q0 -87 21 -92L15 -97V-111Q0 -119 -15 -111V-97Z", vg("#62b56a", "#357a44"), 'stroke="#1f4a28" stroke-width="1.6"')}${L("M-15 -98Q0 -94 15 -98", "#f0c04a", 3)}
  ${L("M-9 -85q3 -4 6 0M3 -85q3 -4 6 0", "#3a2414", 2)}${L("M-5 -71Q0 -66 5 -71", "#b04a40", 2)}${C(-11, -79, 3, "#ffb0a0")}${C(11, -79, 3, "#ffb0a0")}${F("M-16 -66Q0 -56 16 -66L15 -58Q0 -49 -15 -58Z", "#f4903a")}${F("M7 -60L15 -62L17 -39L8 -39Z", "#e27c2a")}${L("M-16 -60L-25 -38M16 -60L27 -72", "#7a50a4", 7)}${C(28, -74, 4, SKIN)}${C(-26, -36, 4, SKIN)}</g>`;
const oldHana = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})">${C(-19, -86, 7.5, "#f6f4f0")}${C(19, -86, 7.5, "#f6f4f0")}${C(-13, -90, 3, "#f08aa8")}${C(13, -90, 3, "#f08aa8")}${C(0, -88, 18, "#f6f4f0")}${C(0, -82, 16, SKIN, 'stroke="#a87850" stroke-width="1"')}${F("M-16 -88Q-10 -103 0 -101Q12 -103 16 -88Q4 -95 0 -92Q-6 -95 -16 -88Z", "#ffffff", 'stroke="#d0c8bc" stroke-width="1"')}
  ${L("M-9 -81q3 -4 6 0M3 -81q3 -4 6 0", "#3a2414", 2)}${L("M-6 -74Q0 -67 6 -74", "#b04a40", 2)}${C(-10, -75, 3, "#ffb0a0")}${C(10, -75, 3, "#ffb0a0")}${L("M-7 -12V-2M7 -12V-2", "#f2c53c", 8)}${F("M-13 -66Q0 -73 13 -66L22 -10H-22Z", vg("#5478c4", "#2c4684"), 'stroke="#1a2c5a" stroke-width="1.6"')}${[-52, -38, -24].map((v) => C(0, v, 2, GOLD)).join("")}${L("M14 -60L24 -38M-14 -60L-26 -74", "#3f62ac", 7)}${C(-27, -76, 4, SKIN)}${C(25, -36, 4, SKIN)}</g>`;

/** 줄 인형 하나. 100×100 상자, 발이 아래. 6번 방 인형들과 같은 옷을 입었다 */
export function puppet(id: CastId, x: number, y: number, size: number) {
  const fur = { rabbit: "#f4eee4", fox: "#e58040", owl: "#ab8050", bear: "#94603c" }[id];
  const wear = { rabbit: "#eec62e", fox: "#3f74d4", owl: "#8e5ac8", bear: "#43a35c" }[id];
  const cape = id === "fox" || id === "owl";
  const line = `stroke="#2a1812" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
  const limb = (d: string, c = fur) => `<path d="${d}" fill="none" stroke="#2a1812" stroke-width="12" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="8.5" stroke-linecap="round"/>`;
  const eye = (cx: number) => `<ellipse cx="${cx}" cy="31" rx="3.4" ry="4.2" fill="#241410"/><circle cx="${cx + 1.2}" cy="29.4" r="1.3" fill="#fff"/>`;
  const cheek = `<ellipse cx="35" cy="39" rx="4" ry="2.6" fill="#f08a8a" opacity=".65"/><ellipse cx="65" cy="39" rx="4" ry="2.6" fill="#f08a8a" opacity=".65"/>`;
  const back = {
    rabbit: `<ellipse cx="40" cy="-2" rx="7" ry="20" fill="${fur}" ${line} transform="rotate(-8 40 12)"/><ellipse cx="60" cy="-2" rx="7" ry="20" fill="${fur}" ${line} transform="rotate(8 60 12)"/><ellipse cx="40" cy="0" rx="3.2" ry="14" fill="#f2a9ac" transform="rotate(-8 40 12)"/><ellipse cx="60" cy="0" rx="3.2" ry="14" fill="#f2a9ac" transform="rotate(8 60 12)"/>`,
    fox: `<path d="M72 88Q98 92 96 62Q92 50 84 60Q88 76 70 80Z" fill="${fur}" ${line}/><path d="M96 64Q94 50 84 60Q88 66 96 64Z" fill="#fff6ea" ${line}/><path d="M30 24L28 -2L46 14ZM70 24L72 -2L54 14Z" fill="${fur}" ${line}/><path d="M33 17L32 5L41 13ZM67 17L68 5L59 13Z" fill="#4a2418"/>`,
    bear: `<circle cx="31" cy="14" r="9" fill="${fur}" ${line}/><circle cx="69" cy="14" r="9" fill="${fur}" ${line}/><circle cx="31" cy="14" r="4.5" fill="#dfae80"/><circle cx="69" cy="14" r="4.5" fill="#dfae80"/>`,
    owl: `<path d="M30 22L27 2L45 13ZM70 22L73 2L55 13Z" fill="#7a5632" ${line}/>`,
  }[id];
  const face = {
    rabbit: `${eye(41)}${eye(59)}${cheek}<path d="M47 37h6l-3 3.6Z" fill="#e27a80"/><path d="M50 41v2M50 43q-4 4 -7 1M50 43q4 4 7 1" fill="none" ${line}/><rect x="47.4" y="44.6" width="5.2" height="4.6" rx="1" fill="#fff" stroke="#2a1812" stroke-width="1"/>`,
    fox: `<path d="M28 34Q36 36 43 31Q50 42 57 31Q64 36 72 34Q68 52 50 54Q32 52 28 34Z" fill="#fff6ea"/>${eye(41)}${eye(59)}<ellipse cx="50" cy="43" rx="4" ry="3" fill="#241410"/><path d="M50 46q-5 5 -9 1M50 46q5 5 9 1" fill="none" ${line}/>`,
    bear: `<ellipse cx="50" cy="42" rx="11" ry="8.5" fill="#e8c298"/>${eye(41)}${eye(59)}${cheek}<ellipse cx="50" cy="38.5" rx="4.4" ry="3.2" fill="#241410"/><path d="M50 42q-4 5 -7 1M50 42q4 5 7 1" fill="none" ${line}/>`,
    owl: `<circle cx="40" cy="31" r="10.5" fill="#f8ecc8" ${line}/><circle cx="60" cy="31" r="10.5" fill="#f8ecc8" ${line}/><circle cx="41" cy="31" r="5" fill="#241410"/><circle cx="59" cy="31" r="5" fill="#241410"/><circle cx="42.6" cy="29" r="1.7" fill="#fff"/><circle cx="60.6" cy="29" r="1.7" fill="#fff"/><path d="M46 37h8l-4 8Z" fill="#eba63a" ${line}/>`,
  }[id];
  const clothes = cape
    ? `<path d="M34 53Q50 47 66 53L84 93Q68 102 50 99Q32 102 16 93Z" fill="${wear}" ${line}/><path d="M40 60L30 95M50 58V98M60 60L70 95" stroke="#000" stroke-opacity=".26" stroke-width="2.4" fill="none"/><path d="M34 54Q24 72 18 91" stroke="#fff" stroke-opacity=".4" stroke-width="2.4" fill="none"/><path d="M31 54Q50 64 69 54Q66 48 50 49Q34 48 31 54Z" fill="${wear}" ${line}/><circle cx="50" cy="58" r="4" fill="#f4d070" ${line}/>`
    : `<path d="M33 55Q50 48 67 55L71 86Q50 94 29 86Z" fill="${wear}" ${line}/><path d="M42 52L50 66L58 52Z" fill="${fur}" ${line}/><path d="M50 66V90" stroke="#2a1812" stroke-width="1.8"/><circle cx="54.5" cy="72" r="1.9" fill="#fff3c4"/><circle cx="54.5" cy="80" r="1.9" fill="#fff3c4"/><path d="M36 57L33 84" stroke="#fff" stroke-opacity=".45" stroke-width="2.4"/>`;
  // 곰은 언제나 종이 달을 들고 있다
  const moon = id === "bear" ? `${L("M85 74V30", "#8a5a30", 3)}<path d="M92 -8A17 17 0 1 0 98 20A14 14 0 0 1 92 -8Z" fill="#ffe08a" ${line}/>` : "";
  const arms = cape ? "" : id === "bear" ? limb("M34 60L18 73") + limb("M66 60L84 66") : limb("M34 60L18 73") + limb("M66 60L82 73");
  return `<g transform="translate(${x} ${y}) scale(${n1(size) / 100})">${back}${limb("M42 86V94")}${limb("M58 86V94")}<ellipse cx="39" cy="98" rx="8" ry="4.5" fill="#3a2016" ${line}/><ellipse cx="61" cy="98" rx="8" ry="4.5" fill="#3a2016" ${line}/>
    ${moon}${arms}${clothes}<ellipse cx="50" cy="32" rx="24" ry="22" fill="${fur}" ${line}/><path d="M31 24Q36 14 47 12" stroke="#fff" stroke-opacity=".45" stroke-width="3" fill="none" stroke-linecap="round"/>${face}</g>`;
}

/* ───────────────────────── 단서와 물건 그림 ───────────────────────── */

/** 꽃잎 테두리 색 */
const petalInk = (c: string) => ({ "#4a86dc": "#1f4a90", "#ffffff": "#9aa8bc", "#f4c03a": "#a8741a" })[c] ?? tone(c, -0.45);
/** 하나의 꽃. 가운데 (x, y), 반지름 r */
export function flowerHead(x: number, y: number, r: number) {
  const petal = (n: number, d: number, rx: number, ry: number, c: string, ink: string, off = 0) =>
    Array.from({ length: n }, (_, i) => `<ellipse cx="${x}" cy="${n1(y - d)}" rx="${n1(rx)}" ry="${n1(ry)}" fill="${vg(tone(c, 0.25), tone(c, c === "#ffffff" ? -0.1 : -0.18))}" stroke="${ink}" stroke-width="${n1(Math.max(0.8, r * 0.025))}" transform="rotate(${off + (i * 360) / n} ${x} ${y})"/>`).join("");
  return `${petal(8, r * 0.66, r * 0.23, r * 0.36, FLOWER[0].color, petalInk(FLOWER[0].color))}${petal(8, r * 0.36, r * 0.15, r * 0.24, FLOWER[1].color, petalInk(FLOWER[1].color), 22.5)}<circle cx="${x}" cy="${y}" r="${n1(r * 0.22)}" fill="${ball(FLOWER[2].color)}" stroke="${petalInk(FLOWER[2].color)}" stroke-width="${n1(Math.max(0.8, r * 0.03))}"/>`;
}

/** 자장가 악보 (320×200) */
export function sheetArt() {
  const line = (k: number) => 118 - k * 13;
  const at: Record<string, number> = { re: -0.5, mi: 0, fa: 0.5, sol: 1 };
  const notes = SONG.map((id, i) => {
    const n = noteOf(id);
    const x = 92 + i * 48;
    const y = line(at[id]);
    return `${L(`M${x + 9} ${y - 2}V${y - 42}`, "#3a2414", 3)}<ellipse cx="${x}" cy="${y}" rx="11" ry="8.5" fill="${n.color}" stroke="#3a2414" stroke-width="2" transform="rotate(-18 ${x} ${y})"/>
      <rect x="${x - 19}" y="140" width="38" height="28" rx="7" fill="${n.color}" stroke="#3a2414" stroke-width="1.4"/><text x="${x}" y="161" font-size="20" font-weight="bold" text-anchor="middle" fill="${id === "mi" ? "#3a2414" : "#fff"}">${n.name}</text><text x="${x}" y="184" font-size="13" text-anchor="middle" fill="#5a3a24">${n.colorName}</text>`;
  }).join("");
  return `<rect width="320" height="200" rx="3" fill="${dg("#fffaf0", "#f4e4c4")}" stroke="#b9945a" stroke-width="2"/><text x="160" y="34" font-size="22" font-weight="bold" text-anchor="middle" fill="#33508f">하나의 자장가</text>
    ${[0, 1, 2, 3, 4].map((k) => L(`M22 ${line(k)}H300`, "#8a6a4a", 1.6)).join("")}<path d="M48 128Q34 126 38 112Q44 98 54 86Q62 72 54 60Q44 66 46 84L53 126Q54 138 44 136M50 118Q62 116 60 106Q54 98 46 106" fill="none" stroke="#3a2414" stroke-width="3" stroke-linecap="round"/>${notes}`;
}

/** 케이크 (360×300). 밑면이 y 290. big·small 은 꽂힌 초의 수 */
export function cakeArt(big: number, small: number, lit: boolean) {
  const drip = (x0: number, x1: number, y: number, c: string, seed: number) => {
    const r = rng(seed);
    const n = Math.round((x1 - x0) / 22);
    let d = `M${x0} ${y}`;
    for (let i = 0; i < n; i++) {
      const w = (x1 - x0) / n;
      d += `q${n1(w * 0.12)} ${n1(12 + r() * 14)} ${n1(w * 0.5)} ${n1(12 + r() * 4)}t${n1(w * 0.5)} 0`;
      d += `L${n1(x0 + w * (i + 1))} ${y}`;
    }
    return `<path d="${d}Z" fill="${c}"/>`;
  };
  const tier = (x: number, y: number, w: number, h: number, ry: number, body: string, icing: string, seed: number) =>
    `<path d="M${x} ${y}V${y + h}A${w / 2} ${ry} 0 0 0 ${x + w} ${y + h}V${y}Z" fill="${hg(tone(body, -0.14), tone(body, 0.2), tone(body, -0.22))}" stroke="#8a4a34" stroke-width="2"/>${drip(x, x + w, y + 2, icing, seed)}<ellipse cx="${x + w / 2}" cy="${y}" rx="${w / 2}" ry="${ry}" fill="${vg(tone(icing, 0.25), icing)}" stroke="#8a4a34" stroke-width="1.8"/>`;
  const berry = (x: number, y: number) => `<path d="M${x} ${y + 9}Q${x - 9} ${y + 1} ${x - 6} ${y - 5}Q${x} ${y - 9} ${x + 6} ${y - 5}Q${x + 9} ${y + 1} ${x} ${y + 9}Z" fill="${ball("#e2433e")}" stroke="#7a1a18" stroke-width="1.2"/>${L(`M${x - 5} ${y - 6}l5 2l5 -2M${x} ${y - 4}v-5`, "#3f8a3a", 2)}`;
  const one = (x: number, y: number, h: number, w: number, c: string) => `${lit ? glow(x, y - h - 12, 30, "#ffcf6a", 0.75) : ""}<rect x="${n1(x - w / 2)}" y="${y - h}" width="${w}" height="${h}" rx="1.5" fill="${hg(tone(c, -0.1), tone(c, 0.35), tone(c, -0.25))}" stroke="${tone(c, -0.55)}" stroke-width="1.2"/>${Array.from({ length: Math.floor(h / 13) }, (_, i) => L(`M${n1(x - w / 2 + 1)} ${y - h + 11 + i * 13}l${w - 2} -5`, "#fff", 2.6, 'opacity=".85"')).join("")}${L(`M${n1(x)} ${y - h}v-5`, "#3a2414", 1.8)}${
    lit ? `<path d="M${x} ${y - h - 24}Q${x + 7} ${y - h - 12} ${x} ${y - h - 4}Q${x - 7} ${y - h - 12} ${x} ${y - h - 24}Z" fill="#ffb02e" stroke="#e8741a" stroke-width="1"/><path d="M${x} ${y - h - 15}Q${x + 3} ${y - h - 9} ${x} ${y - h - 5}Q${x - 3} ${y - h - 9} ${x} ${y - h - 15}Z" fill="#fff8d0"/>` : ""}`;
  const row = (n: number, y: number, h: number, w: number, step: number, from: number) => Array.from({ length: n }, (_, i) => one(n1(180 + (i - (n - 1) / 2) * step), y, h, w, PARTY_COLORS[(i + from) % 5])).join("");
  const cream = (cx: number, cy: number) => `<path d="M${cx - 9} ${cy + 5}Q${cx - 10} ${cy - 4} ${cx} ${cy - 10}Q${cx + 10} ${cy - 4} ${cx + 9} ${cy + 5}Q${cx} ${cy + 9} ${cx - 9} ${cy + 5}Z" fill="${vg("#ffffff", "#f6dccb")}" stroke="#c9926e" stroke-width="1"/>`;
  return `<ellipse cx="180" cy="284" rx="172" ry="14" fill="${metalV("#e8d3a2")}" stroke="#8a6a34" stroke-width="2"/>
    ${tier(32, 206, 296, 62, 16, "#fff0dc", "#f590ae", 3)}${Array.from({ length: 13 }, (_, i) => cream(44 + i * 22.7, 272 + Math.sin((i / 12) * Math.PI) * 11)).join("")}
    <polygon points="${starPts(98, 248, 11)}" fill="${GOLD}" stroke="#a8741a" stroke-width="1"/>${heart(180, 260, 1.5, "#e8574a")}<path d="M270 234A13 13 0 1 0 274 257A10.5 10.5 0 0 1 270 234Z" fill="#3f62b4"/>
    ${tier(72, 136, 216, 60, 14, "#ffe2c4", "#fff8ee", 9)}${[92, 126, 234, 268].map((x) => berry(x, 200 + (x > 120 && x < 240 ? 4 : 0))).join("")}<text x="180" y="188" font-size="22" font-weight="bold" text-anchor="middle" fill="#c9503e">하루 ♥ 하나</text>
    ${row(big, 134, 62, 11, 22, 0)}${row(small, 143, 34, 7, 20, 2)}`;
}

/** 벽시계 얼굴. 멈춰 있으면 3시 40분 */
export function clockFace(cx: number, cy: number, r: number, hands: { h: number; m: number } | null, running = false) {
  const p = (d: number, a: number) => `${n1(cx + d * Math.sin(a))} ${n1(cy - d * Math.cos(a))}`;
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i * Math.PI) / 30; return `<path d="M${p(r * 0.93, a)}L${p(r * (i % 5 ? 0.89 : 0.84), a)}" stroke="#5a3a24" stroke-width="${n1(r * (i % 5 ? 0.012 : 0.03))}"/>`; }).join("");
  const nums = Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<text x="${n1(cx + r * 0.67 * Math.sin(a))}" y="${n1(cy - r * 0.67 * Math.cos(a) + r * 0.075)}" font-size="${n1(r * 0.21)}" font-weight="bold" text-anchor="middle" fill="#4a2c1c">${i || 12}</text>`; }).join("");
  const hand = (deg: number, len: number, w: number, c: string) => `<g transform="rotate(${n1(deg)} ${cx} ${cy})"><path d="M${cx} ${n1(cy + r * 0.12)}V${n1(cy - len)}" stroke="${c}" stroke-width="${n1(w)}" stroke-linecap="round"/></g>`;
  const second = running
    ? `<g>${L(`M${cx} ${n1(cy + r * 0.16)}V${n1(cy - r * 0.78)}`, "#d0443c", n1(r * 0.02))}${settings().reduceMotion ? "" : `<animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="60s" repeatCount="indefinite"/>`}</g>` : "";
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${vg("#fffdf6", "#f6e8cc")}" stroke="#5a3a1c" stroke-width="${n1(r * 0.02)}"/>${ticks}${nums}<text x="${cx}" y="${n1(cy + r * 0.42)}" font-size="${n1(r * 0.17)}" font-weight="bold" text-anchor="middle" fill="#b9843a">H</text>${
    hands ? `${hand(((hands.h % 12) + hands.m / 60) * 30, r * 0.46, r * 0.075, "#3a2414")}${hand(hands.m * 6, r * 0.7, r * 0.05, "#3a2414")}${second}<circle cx="${cx}" cy="${cy}" r="${n1(r * 0.065)}" fill="${GOLD}" stroke="#5a3a1c" stroke-width="1.4"/>` : ""}`;
}

/** 문 위 깃발 한 장. 준비를 마치면 글자가 켜지고, 그 전에는 할 일이 흐리게 그려져 있다 */
export function pennantArt(i: number, on: boolean, x: number, y: number, w: number, h: number) {
  const p = PREPS[i];
  const c = on ? p.color : "#b9a68e";
  return `<g>${on ? glow(x + w / 2, y + h * 0.45, w * 0.95, "#ffe27a", 0.95) : ""}<path d="M${x} ${y}H${x + w}V${n1(y + h * 0.78)}L${n1(x + w / 2)} ${y + h}L${x} ${n1(y + h * 0.78)}Z" fill="${vg(tone(c, 0.18), tone(c, -0.16))}" stroke="${tone(c, -0.55)}" stroke-width="2" stroke-linejoin="round"/><path d="M${x + w * 0.1} ${n1(y + h * 0.09)}H${n1(x + w * 0.9)}V${n1(y + h * 0.73)}L${n1(x + w / 2)} ${n1(y + h * 0.9)}L${n1(x + w * 0.1)} ${n1(y + h * 0.73)}Z" fill="none" stroke="${on ? "#fff2c0" : "#e8dcc6"}" stroke-width="1.6" stroke-dasharray="4 3"/>${
    on ? `<text x="${x + w / 2}" y="${n1(y + h * 0.62)}" font-size="${n1(w * 0.66)}" font-weight="900" text-anchor="middle" fill="#fff" stroke="${tone(p.color, -0.5)}" stroke-width="${n1(w * 0.05)}" paint-order="stroke">${p.letter}</text>` : `<text x="${x + w / 2}" y="${n1(y + h * 0.56)}" font-size="${n1(w * 0.46)}" text-anchor="middle" opacity=".62">${p.icon}</text>`}</g>`;
}

/** 기념품 하나. (0, 0) 이 밑변 가운데이고 44×44 안에 든다 */
function souvenir(i: number) {
  const o = (c: string) => `stroke="${tone(c, -0.55)}" stroke-width="1.4" stroke-linejoin="round"`;
  return [
    () => `<rect x="-18" y="-34" width="10" height="34" rx="1.5" fill="${hg("#a02c24", "#e0584a", "#8a241e")}" ${o("#a02c24")}/><rect x="-7" y="-38" width="11" height="38" rx="1.5" fill="${hg("#2a5a96", "#5a92d4", "#244c80")}" ${o("#2a5a96")}/><g transform="rotate(14 16 0)"><rect x="6" y="-34" width="10" height="34" rx="1.5" fill="${hg("#b98420", "#f2c850", "#a06f18")}" ${o("#b98420")}/></g>${L("M-16 -27h6M-5 -30h7", "#ffe9a8", 2)}`,
    () => `${pot(0, 0, 24, 16)}${L("M0 -14V-26", "#3f8a3a", 3)}${leaf(0, -16, 13, 62, "#5aa84a")}${flowerHead(0, -30, 14)}`,
    () => `<rect x="-12" y="-6" width="24" height="6" rx="2" fill="${metalV(GOLD)}" ${o(GOLD)}/>${L("M0 -6V-12", "#a8741a", 3)}<polygon points="${starPts(0, -26, 17, 7.6)}" fill="${ball("#ffd23f")}" stroke="#8a5e10" stroke-width="1.6" stroke-linejoin="round"/>`,
    () => `<path d="M-19 -18L-15 -34H15L19 -18Z" fill="${vg("#a85a34", "#7a3a20")}" ${o("#a85a34")}/><path d="M-13 -21L-11 -31H11L13 -21Z" fill="#c22a3b"/>${wood(-19, -18, 38, 18, "#a8603a", { r: 2 })}${metalKnob(19, -9)}<text x="0" y="-22" font-size="12" font-weight="bold" text-anchor="middle" fill="#ffe9a8">♪</text>`,
    () => gearArt(-4, -19, 18, 10, "#d6a84a") + gearArt(15, -9, 9, 8, "#b9844a"),
    () => puppet("fox", -20, -40, 40),
    () => `<path d="M-20 -14Q-20 -34 2 -34Q22 -33 20 -17Q18 -10 9 -12Q3 -13 4 -6Q5 0 -4 0Q-20 -1 -20 -14Z" fill="${dg("#e2b27a", "#b87c44")}" ${o("#b87c44")}/>${C(-11, -22, 3.4, "#e8574a")}${C(-3, -28, 3.4, "#f5b83a")}${C(7, -27, 3.4, "#4aa566")}${C(-12, -12, 3.4, "#3f8ad4")}<g transform="rotate(32 8 -18)"><rect x="6" y="-20" width="4" height="26" rx="2" fill="#8a4a2a"/><rect x="5.5" y="-26" width="5" height="7" fill="#c9ccd2"/><path d="M5 -26Q8 -38 11 -26Z" fill="#9a62cc"/></g>`,
    () => `<path d="M-5 -34V-24Q-17 -20 -17 -10Q-17 0 0 0Q17 0 17 -10Q17 -20 5 -24V-34Z" fill="#eafff6" fill-opacity=".8" stroke="#5a8a80" stroke-width="1.6"/><path d="M-15 -13Q0 -17 15 -13Q17 -1 0 -1Q-17 -1 -15 -13Z" fill="${vg("#ff9ac0", "#e2568e")}"/>${C(-4, -8, 2, "#ffe0ee")}${C(5, -10, 1.5, "#ffe0ee")}<rect x="-6" y="-39" width="12" height="7" rx="2" fill="#b98450" ${o("#b98450")}/>`,
    () => `<path d="M-20 -22Q-20 -32 -8 -32H8Q14 -32 16 -26H22V-18H16Q14 -10 8 -10H-8Q-20 -10 -20 -22Z" fill="#d6f0fa" fill-opacity=".85" stroke="#4a7a96" stroke-width="1.6"/><path d="M-13 -17H6L2 -12H-9Z" fill="#8a4a2a"/><path d="M-3 -29V-17M-2 -28L6 -19H-2ZM-4 -27L-11 -19H-4Z" fill="#fff" stroke="#5a3a24" stroke-width="1"/><rect x="21" y="-25" width="5" height="10" rx="1.5" fill="#b98450"/><path d="M-15 0L-11 -10H7L11 0Z" fill="${vg("#a8683a", "#7a4622")}" ${o("#7a4622")}/>`,
    () => `${[0, 1, 2].map((k) => `<ellipse cx="${-6 + k}" cy="${-4 - k * 5}" rx="13" ry="4.6" fill="${metalV("#e8b93e")}" stroke="#8a5e10" stroke-width="1.3"/>`).join("")}<circle cx="9" cy="-16" r="13" fill="${ball("#f2c648")}" stroke="#8a5e10" stroke-width="1.6"/><circle cx="9" cy="-16" r="9.5" fill="none" stroke="#a8741a" stroke-width="1"/><text x="9" y="-10.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#8a5e10">H</text>`,
    () => `<path d="M-20 -20H2Q18 -20 18 -9Q18 1 6 1Q-4 1 -5 -8H-20Z" fill="${vg("#d99a5a", "#a0622c")}" ${o("#a0622c")}/><rect x="-6" y="-24" width="7" height="5" fill="#3a2010"/>${C(7, -9, 5, "#7a4420")}${C(7, -9, 2.5, "#f0c89a")}${L("M17 -12Q26 -22 14 -30", "#e8574a", 2.4)}`,
    () => `<g transform="rotate(-8 0 -16)"><path d="M-21 -30H21V-24A4 4 0 0 0 21 -16V-6H-21V-14A4 4 0 0 0 -21 -22Z" fill="${dg("#fff0c4", "#eac888")}" stroke="#8a5a2a" stroke-width="1.4"/><text x="0" y="-13" font-size="13" font-weight="bold" text-anchor="middle" fill="#33508f">3:40</text>${[-9, 0, 9].map((x) => C(x, -25, 1.7, "#6a4a2a")).join("")}</g>`,
    () => `<path d="M-16 -38H16V0H-16Z" fill="#fff" stroke="#b9a68a" stroke-width="1.6" stroke-dasharray="3 2"/><rect x="-12" y="-34" width="24" height="30" fill="${vg("#a8d8f4", "#d8eefa")}"/><rect x="-12" y="-10" width="24" height="6" fill="#4f9ad0"/><path d="M-5 -8L-3.5 -24H3.5L5 -8Z" fill="#fff" stroke="#8a98a8" stroke-width=".8"/><path d="M-4.5 -13L-4 -18H4L4.5 -13Z" fill="#e0483e"/><rect x="-3" y="-28" width="6" height="4" fill="#ffd54a"/><path d="M-5 -28L0 -33L5 -28Z" fill="#e0483e"/>`,
    () => `${glow(0, -33, 18, "#ffe27a", 0.8)}<path d="M-16 0Q-14 -7 0 -7Q14 -7 16 0Z" fill="#8a7a68"/><path d="M-9 -5L-6 -28H6L9 -5Z" fill="${hg("#dfe6ee", "#ffffff", "#b4c2d2")}" ${o("#8a98a8")}/><path d="M-8 -12L-7 -20H7L8 -12Z" fill="#e0483e"/><rect x="-5" y="-35" width="10" height="7" fill="#ffe27a" stroke="#6a4a2a" stroke-width="1.2"/><path d="M-8 -35L0 -43L8 -35Z" fill="#e0483e" ${o("#a02c24")}/>`,
  ][i]();
}
const metalKnob = (x: number, y: number) => `${L(`M${x} ${y}h5v-7`, "#a8741a", 2.4)}${C(x + 5, y - 8, 2.4, GOLD)}`;
function gearArt(x: number, y: number, r: number, teeth: number, c: string) {
  const t = Array.from({ length: teeth }, (_, i) => `<rect x="${n1(x - r * 0.15)}" y="${n1(y - r)}" width="${n1(r * 0.3)}" height="${n1(r * 0.4)}" rx="1" fill="${c}" stroke="${tone(c, -0.5)}" stroke-width="1" transform="rotate(${n1((i * 360) / teeth)} ${x} ${y})"/>`).join("");
  return `${t}<circle cx="${x}" cy="${y}" r="${n1(r * 0.76)}" fill="${ball(c)}" stroke="${tone(c, -0.5)}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="${n1(r * 0.28)}" fill="#5a3a1c"/>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

/** 노을빛 아침 바다. 멀리 등대가 보인다 */
export function dawnView(x: number, y: number, w: number, h: number) {
  const X = (k: number) => n1(x + w * k);
  const Y = (k: number) => n1(y + h * k);
  const cloud = (cx: number, cy: number, k: number, c: string) => `<path transform="translate(${cx} ${cy}) scale(${k})" d="M-46 10Q-60 8 -54 -4Q-46 -14 -34 -9Q-26 -26 -8 -21Q10 -30 22 -14Q42 -16 46 -2Q60 2 50 10Z" fill="${c}"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#8fbdec", "#ffd9b0", "#ffae7c", "#ff9a78")}"/>${glow(+X(0.2), +Y(0.6), h * 0.72, "#fff3b8", 1)}${C(+X(0.2), +Y(0.6), 21, "#fff8d6")}
    ${cloud(+X(0.62), +Y(0.2), 0.9, "#fff0e0")}${cloud(+X(0.16), +Y(0.2), 0.62, "#fff4ea")}${cloud(+X(0.86), +Y(0.4), 0.6, "#ffdcc4")}
    <path d="M${x} ${Y(0.72)}Q${X(0.14)} ${Y(0.58)} ${X(0.32)} ${Y(0.73)}Z" fill="#c98a86"/><path d="M${X(0.76)} ${Y(0.73)}Q${X(0.9)} ${Y(0.63)} ${x + w} ${Y(0.69)}V${Y(0.73)}Z" fill="#b98a94"/>
    <rect x="${x}" y="${Y(0.72)}" width="${w}" height="${n1(h * 0.28)}" fill="${vg("#f7b28c", "#6fa0c4", "#4c86b4")}"/>${[0.77, 0.83, 0.9].map((k, i) => L(`M${X(0.05 + i * 0.03)} ${Y(k)}h${n1(w * (0.26 - i * 0.04))}M${X(0.58)} ${Y(k + 0.02)}h${n1(w * 0.2)}`, "#fff3d0", 2.4, 'opacity=".75"')).join("")}
    <g transform="translate(${X(0.87)} ${Y(0.69)})">${glow(0, -22, 22, "#fff3a8", 0.95)}<path d="M-4 0L-2.5 -20H2.5L4 0Z" fill="#fff" stroke="#8a6a7a" stroke-width=".9"/><path d="M-3.4 -7L-3 -13H3L3.4 -7Z" fill="#e0483e"/><rect x="-2.5" y="-24" width="5" height="4" fill="#ffe27a"/><path d="M-4 -24L0 -29L4 -24Z" fill="#e0483e"/></g>`;
}

/** 고깔모자를 쓴 곰 인형과 작은 의자 */
const teddy = (x: number, y: number) => {
  const fur = "#c98f5a";
  const o = `stroke="#5a3418" stroke-width="2"`;
  return `<g transform="translate(${x} ${y})">${ground(0, 0, 66)}
    ${[-38, 38].map((k) => wood(k - 5, -46, 10, 46, "#4a86c4", { dir: "v", r: 2 })).join("")}<path d="M-44 -46V-128Q0 -150 44 -128V-46Z" fill="${vg("#6aa4dc", "#3f78b8")}" stroke="#1f4270" stroke-width="2.2"/><path d="M-34 -56V-118Q0 -134 34 -118V-56Z" fill="${vg("#5290cc", "#76aee0")}" stroke="#1f4270" stroke-width="1.4"/><polygon points="${starPts(0, -112, 11)}" fill="#ffe08a"/>
    <path d="M-48 -54Q0 -66 48 -54V-42Q0 -36 -48 -42Z" fill="${vg("#f39a86", "#d8604e")}" stroke="#7a2a20" stroke-width="2"/>
    <ellipse cx="-24" cy="-46" rx="13" ry="10" fill="${ball(fur)}" ${o}/><ellipse cx="24" cy="-46" rx="13" ry="10" fill="${ball(fur)}" ${o}/><ellipse cx="-24" cy="-45" rx="6" ry="5" fill="#f0d0a4"/><ellipse cx="24" cy="-45" rx="6" ry="5" fill="#f0d0a4"/>
    <ellipse cx="0" cy="-66" rx="24" ry="24" fill="${ball(fur)}" ${o}/><ellipse cx="0" cy="-62" rx="14" ry="14" fill="#f0d0a4"/>
    <ellipse cx="-24" cy="-72" rx="8" ry="15" fill="${ball(fur)}" ${o} transform="rotate(34 -24 -72)"/><ellipse cx="24" cy="-72" rx="8" ry="15" fill="${ball(fur)}" ${o} transform="rotate(-34 24 -72)"/>
    <circle cx="-19" cy="-116" r="9" fill="${ball(fur)}" ${o}/><circle cx="19" cy="-116" r="9" fill="${ball(fur)}" ${o}/><circle cx="0" cy="-103" r="24" fill="${ball(fur)}" ${o}/><ellipse cx="0" cy="-96" rx="11" ry="8.5" fill="#f0d0a4"/>${C(-9, -106, 3, "#241410")}${C(9, -106, 3, "#241410")}${C(-8, -107, 1, "#fff")}${C(10, -107, 1, "#fff")}<ellipse cx="0" cy="-99" rx="4.4" ry="3.2" fill="#241410"/>${L("M0 -96q-4 5 -7 1M0 -96q4 5 7 1", "#5a3418", 1.8)}
    ${F("M-12 -82L0 -78L12 -82L11 -73L0 -77L-11 -73Z", "#e8574a", 'stroke="#7a2a20" stroke-width="1.4"')}${partyHat(2, -124, 0.92, "#9a62cc", "#ffe08a", 5)}</g>`;
};

function northScene(s: GameState) {
  const [big, small] = candleCount(s);
  const lit = !!s.flags.candlesLit;
  const [wx, wy, ww, wh] = [236, 44, 328, 218];
  const cup = (x: number, c: string) => `<ellipse cx="${x}" cy="309" rx="19" ry="5.5" fill="${vg("#ffffff", "#dfe6ee")}" stroke="#8a94a6" stroke-width="1.4"/><path d="M${x - 10} 294H${x + 10}L${x + 7} 307H${x - 7}Z" fill="${hg(tone(c, -0.1), tone(c, 0.3), tone(c, -0.2))}" stroke="${tone(c, -0.5)}" stroke-width="1.3"/><path d="M${x - 12} 295Q${x - 13} 284 ${x - 3} 283Q${x} 274 ${x + 4} 283Q${x + 13} 284 ${x + 12} 295Z" fill="${vg("#fff8f0", "#f8cfd8")}" stroke="#b9788a" stroke-width="1.3"/>${C(x, 277, 4, ball("#e2433e"))}`;
  const waves = Array.from({ length: 12 }, (_, i) => `Q${n1(178 + i * 37 + 18.5)} ${i % 2 ? 396 : 404} ${n1(178 + (i + 1) * 37)} 390`).join("");
  return wall("북쪽 · 생일 케이크", s, 3, [[190, 180, 500, 330]], `
    <g data-hotspot="window">
      <clipPath id="ptWin"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="4"/></clipPath>
      <g clip-path="url(#ptWin)">${dawnView(wx, wy, ww, wh)}</g>
      ${[wx + ww / 3, wx + (ww * 2) / 3].map((x) => `<rect x="${n1(x - 4)}" y="${wy}" width="8" height="${wh}" fill="${hg("#fffaf0", "#e2cfae")}" stroke="${LINE}" stroke-opacity=".5" stroke-width="1"/>`).join("")}<rect x="${wx}" y="${wy + 62}" width="${ww}" height="8" fill="${vg("#fffaf0", "#e2cfae")}" stroke="${LINE}" stroke-opacity=".5" stroke-width="1"/>
      ${frame(wx, wy, ww, wh, 11, "#efdcbc")}${wood(wx - 22, wy + wh + 8, ww + 44, 12, "#efdcbc", { r: 3, gloss: 0.6 })}
    </g>
    <g pointer-events="none">${curtain(196, 38, 54, 226, "#ee7f6c", -1)}${curtain(550, 38, 54, 226, "#ee7f6c", 1)}<rect x="184" y="33" width="432" height="8" rx="4" fill="${metalV(GOLD)}" stroke="#7a5418" stroke-width="1.4"/>${knob(184, 37, 7, GOLD)}${knob(616, 37, 7, GOLD)}</g>
    ${bunting(0, 190, 30, 13, 6)}${bunting(610, 800, 30, 13, 6, 2)}
    ${paperBall(646, 116, 25, "#f5b83a", 24)}${paperBall(764, 92, 19, "#4aa5a0", 24)}
    <g data-hotspot="balloons">${ground(96, 402, 42)}<rect x="36" y="80" width="124" height="190" fill="transparent"/>
      ${balloon(66, 132, 27, "#f5b83a", 96, 376)}${balloon(128, 122, 27, "#3f8ad4", 96, 376)}${balloon(98, 172, 28, "#e8574a", 96, 376)}${balloon(52, 200, 24, "#4aa566", 96, 376)}${balloon(142, 196, 25, "#f08aa8", 96, 376)}${balloon(98, 232, 22, "#9a62cc", 96, 376)}
      ${slab(74, 374, 44, 28, "#f5b83a", { r: 3 })}<rect x="91" y="374" width="10" height="28" fill="#e8574a"/><path d="M96 374Q82 358 80 370Q84 376 96 374Q110 358 112 370Q108 376 96 374Z" fill="#e8574a" stroke="#7a2a20" stroke-width="1.4"/>
    </g>
    <g data-hotspot="teddy">${teddy(712, 402)}</g>
    <g pointer-events="none">${ground(400, 402, 250, 11)}${[200, 588].map((x) => wood(x, 384, 14, 18, OAK, { r: 2 })).join("")}
      <path d="M196 298H604L624 320H176Z" fill="${vg("#fffaf0", "#fff3e0")}" stroke="#c9a47c" stroke-width="1.6"/>
      <path d="M176 320H624L622 390${waves.split("Q").slice(1).reverse().map((_, i) => `Q${n1(622 - i * 37 - 18.5)} ${i % 2 ? 397 : 404} ${n1(622 - (i + 1) * 37)} 390`).join("")}Z" fill="${vg("#fffdf8", "#f6e2cc")}" stroke="#c9a47c" stroke-width="1.8"/>
      ${Array.from({ length: 11 }, (_, i) => L(`M${215 + i * 37} 324Q${211 + i * 37} 356 ${215 + i * 37} 388`, "#dfc3a4", 2.6, 'opacity=".7"')).join("")}
      <path d="M176 334${Array.from({ length: 16 }, () => "q14 16 28 0").join("")}" fill="none" stroke="#ee7f6c" stroke-width="5"/><path d="M176 334${Array.from({ length: 16 }, () => "q14 16 28 0").join("")}" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 5"/>
      ${Array.from({ length: 12 }, (_, i) => (i % 2 ? heart(195 + i * 37, 368, 1.2, "#f39a80") : `<polygon points="${starPts(195 + i * 37, 366, 8)}" fill="#f5c04e"/>`)).join("")}
    </g>
    <g data-hotspot="cakeCard"><path d="M192 316L200 262H250L246 316Z" fill="${dg("#fff8e2", "#f2dcae")}" stroke="#a87a3a" stroke-width="2"/><path d="M250 262L258 312L246 316Z" fill="#d9b985" stroke="#a87a3a" stroke-width="1.4"/><text x="223" y="283" font-size="14" font-weight="bold" text-anchor="middle" fill="#33508f">생일 카드</text>${heart(223, 298, 1, "#e8574a")}${L("M204 306h36", "#b99a6a", 1.8)}</g>
    <g data-hotspot="cake">
      <g transform="translate(301 152) scale(.55)">${cakeArt(big, small, lit)}</g>
      <path d="M266 296H308L304 317H270Z" fill="${vg("#7ac4bc", "#4a9a94")}" stroke="#1f5a56" stroke-width="1.6"/>${[272, 281, 290, 299].map((x, i) => `<rect x="${x}" y="${276 + (i % 2) * 5}" width="6" height="${22 - (i % 2) * 5}" rx="1" fill="${PARTY_COLORS[i]}" stroke="${tone(PARTY_COLORS[i], -0.5)}" stroke-width="1"/>`).join("")}<path d="M266 296H308L307 303H267Z" fill="${vg("#8ed4cc", "#5aaaa4")}"/>
    </g>
    <g data-hotspot="treats"><rect x="500" y="270" width="112" height="46" fill="transparent"/>${cup(520, "#f5b83a")}${cup(557, "#3f6ac0")}${cup(594, "#4aa566")}</g>
  `);
}

function eastScene(s: GameState) {
  const done = !!s.flags.stageDone;
  const running = !!s.flags.clockOn;
  const open = !!s.flags.giftOpen;
  const order = stageOrder(s);
  const [sx, sy, sw, sh] = [62, 132, 268, 142]; // 무대 구멍
  const drapeV = (x: number, w: number, side: number) => curtain(x, sy, w, sh, "#d23a48", side, true);
  const closed = `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="#b02c3a"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${n1(sx + i * (sw / 12))} ${sy}h${n1(sw / 12)}v${sh - 6}q${n1(-sw / 24)} 8 ${n1(-sw / 12)} 0Z" fill="${hg("#a82434", "#e8525c", "#a82434")}"/>`).join("")}<path d="M${sx} ${sy + sh - 14}H${sx + sw}" stroke="#f0c45a" stroke-width="5"/>`;
  const ribbon = (x: number, w: number, c: string, y: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${hg(tone(c, -0.1), tone(c, 0.3), tone(c, -0.2))}" stroke="${tone(c, -0.5)}" stroke-width="1"/>`;
  const bow = (x: number, y: number, c: string, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0Q-26 -24 -28 -5Q-24 8 0 0Q26 -24 28 -5Q24 8 0 0Z" fill="${vg(tone(c, 0.3), tone(c, -0.1))}" stroke="${tone(c, -0.5)}" stroke-width="1.6"/><path d="M-3 0L-13 14M3 0L13 14" stroke="${tone(c, -0.1)}" stroke-width="5"/>${C(0, -1, 5.5, c, `stroke="${tone(c, -0.5)}" stroke-width="1.4"`)}</g>`;
  const tagLabel = (x: number, y: number, t: string, c: string) => `<g><rect x="${x - 27}" y="${y - 10}" width="54" height="20" rx="4" fill="#fffaf0" stroke="${c}" stroke-width="1.6"/><text x="${x}" y="${y + 5}" font-size="13" font-weight="bold" text-anchor="middle" fill="${c}">${t}</text></g>`;
  const haruBox = open
    ? `<rect x="488" y="262" width="92" height="56" fill="${vg("#fbd45c", "#eeb434")}" stroke="#8a5e10" stroke-width="2"/><path d="M488 262H580L572 250H496Z" fill="#8a5a18"/><g opacity=".9">${[502, 534, 566].map((x) => `<g transform="translate(${x} 296)">${C(0, 0, 5, "#fff3c0")}${Array.from({ length: 8 }, (_, i) => `<path d="M0 -7v-4" stroke="#fff3c0" stroke-width="2" transform="rotate(${i * 45})"/>`).join("")}</g>`).join("")}</g>
       ${s.flags.keyTaken ? `<rect x="514" y="236" width="40" height="22" rx="2" fill="#fffaf0" stroke="#a87a3a" stroke-width="1.4" transform="rotate(-6 534 247)"/>` : `${glow(534, 244, 40, "#ffe27a", 0.95)}<g transform="translate(534 246)">${C(-8, -8, 7, "none", 'stroke="#c98f1e" stroke-width="5"')}${C(8, -8, 7, "none", 'stroke="#c98f1e" stroke-width="5"')}${L("M0 -4V10M0 6h6", "#c98f1e", 5)}</g>`}
       <g transform="translate(478 318) rotate(-68)">${slab(0, -14, 72, 13, "#f2bc3c", { r: 2 })}</g>`
    : `<rect x="488" y="262" width="92" height="56" fill="${vg("#fbd45c", "#eeb434")}" stroke="#8a5e10" stroke-width="2"/><g opacity=".9">${[502, 566].map((x) => `<g transform="translate(${x} 292)">${C(0, 0, 5, "#fff3c0")}${Array.from({ length: 8 }, (_, i) => `<path d="M0 -7v-4" stroke="#fff3c0" stroke-width="2" transform="rotate(${i * 45})"/>`).join("")}</g>`).join("")}</g>
       ${slab(482, 246, 104, 18, "#f2bc3c", { r: 3, gloss: 0.6 })}${ribbon(526, 16, "#e8574a", 246, 72)}${bow(534, 246, "#e8574a")}
       <rect x="516" y="272" width="36" height="24" rx="4" fill="${metalV(GOLD)}" stroke="#6a4412" stroke-width="1.6"/>${[524, 534, 544].map((x) => C(x, 284, 4.2, "#f6ecd8", 'stroke="#6a4412" stroke-width="1.2"')).join("")}
       ${tagLabel(534, 307, "하루에게", "#b9741a")}`;
  return wall("동쪽 · 인형 무대와 선물", s, 8, [[90, 70, 300, 280], [370, 220, 455, 320], [585, 55, 695, 165], [480, 235, 780, 325]], `
    ${bunting(0, 400, 26, 15, 12, 1)}${bunting(400, 800, 26, 15, 12, 4)}
    <g data-hotspot="stage">
      ${ground(196, 402, 176)}
      ${wood(38, 286, 316, 114, "#c0474e", { r: 3 })}${[0, 1, 2].map((i) => `${bevel(54 + i * 98, 308, 86, 74, "#cc565c", 6)}<polygon points="${starPts(97 + i * 98, 345, 22)}" fill="${ball("#f4c848")}" stroke="#8a5e10" stroke-width="1.6"/>`).join("")}${wood(32, 392, 328, 10, "#8a5a34", { r: 2 })}
      <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="${vg("#22326e", "#4a68b0", "#86a4d4")}"/>${Array.from({ length: 22 }, (_, i) => { const r = rng(i + 5); r(); return C(sx + 34 + r() * (sw - 68), sy + 34 + r() * 54, n1(0.8 + r() * 1.4), "#fff6d0"); }).join("")}<path d="M${sx} ${sy + 114}Q${sx + 80} ${sy + 88} ${sx + 150} ${sy + 110}T${sx + sw} ${sy + 102}V${sy + sh}H${sx}Z" fill="${vg("#5a9a5e", "#3a7448")}"/>
      ${done ? closed : `${drapeV(sx, 36, -1)}${drapeV(sx + sw - 36, 36, 1)}`}
      <path d="M${sx} ${sy}H${sx + sw}V${sy + 16}${Array.from({ length: 6 }, () => `q${n1(-sw / 12)} 18 ${n1(-sw / 6)} 0`).join("")}Z" fill="${vg("#e8525c", "#b02c3a")}" stroke="#7a1a26" stroke-width="1.4"/><path d="M${sx + sw} ${sy + 17}${Array.from({ length: 6 }, () => `q${n1(-sw / 12)} 18 ${n1(-sw / 6)} 0`).join("")}" fill="none" stroke="#f4c848" stroke-width="3.4"/>
      ${order.map((k, i) => puppet(CAST[k].id, sx + (done ? 14 : 36) + i * (done ? 62 : 50), sy + (done ? 82 : 72), done ? 68 : 60)).join("")}
      ${frame(sx, sy, sw, sh, 20, GOLD)}${wood(34, 272, 324, 18, "#d9984e", { r: 3, gloss: 0.6 })}
      ${Array.from({ length: 15 }, (_, i) => `${C(sx - 6 + i * 20, sy - 10, 5, light("#fff3b0", 0.9))}${C(sx - 6 + i * 20, sy - 10, 2.8, "#fff8d8", 'stroke="#8a5e10" stroke-width=".8"')}`).join("")}
      <path d="M118 112Q120 78 196 74Q272 78 274 112Z" fill="${vg("#d23a48", "#a82434")}" stroke="#7a5410" stroke-width="3"/><text x="196" y="103" font-size="19" font-weight="bold" text-anchor="middle" fill="#ffe9a8">H 인형극</text>
      ${done ? `<g transform="translate(196 299)"><rect x="-26" y="-14" width="52" height="24" rx="5" fill="#fffaf0" stroke="#a87a3a" stroke-width="1.6"/><text y="4" font-size="15" font-weight="bold" text-anchor="middle" fill="#b02c3a">짝짝짝</text></g>` : ""}
    </g>
    <g data-hotspot="script">
      ${ground(412, 402, 32)}${L("M412 300V392", "#5a3418", 8)}${L("M412 300V392", OAK, 4.6)}${L("M412 388L390 400M412 388L434 400", "#5a3418", 8)}${L("M412 388L390 400M412 388L434 400", OAK, 4.6)}
      <g transform="rotate(-3 412 270)">${wood(376, 226, 72, 88, OAK, { r: 3 })}${paper(382, 231, 60, 74, "#fdf3da")}<text x="412" y="249" font-size="13" font-weight="bold" text-anchor="middle" fill="#a82434">대본</text>${L("M390 260h44M390 270h40M390 280h44M390 290h30", "#a08658", 2.2)}${wood(372, 306, 80, 9, tone(OAK, 0.1), { r: 2 })}</g>
    </g>
    <g data-hotspot="clock">
      <path d="M582 102Q584 58 640 52Q696 58 698 102V214Q698 224 640 228Q582 224 582 214Z" fill="${hg("#8a4f28", "#c07c46", "#7a4220")}" stroke="#3a1e0c" stroke-width="2.6"/><path d="M590 104Q594 66 640 60" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>
      <rect x="608" y="160" width="64" height="56" rx="6" fill="${vg("#2a1408", "#5a3218")}" stroke="#3a1e0c" stroke-width="1.6"/>
      <g>${L("M640 156V194", "#e0b453", 3.4)}${C(640, 199, 11, ball(GOLD), 'stroke="#7a5410" stroke-width="1.6"')}${running && !settings().reduceMotion ? `<animateTransform attributeName="transform" type="rotate" values="-14 640 150;14 640 150;-14 640 150" dur="2s" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" repeatCount="indefinite"/>` : ""}</g>
      <path d="M612 212L650 162" stroke="#fff" stroke-width="5" opacity=".12"/>
      <circle cx="640" cy="112" r="50" fill="${metal(GOLD)}" stroke="#5a3a12" stroke-width="2"/>${clockFace(640, 112, 44, running ? { h: 3, m: 42 } : { h: STOPPED.hour, m: STOPPED.minute }, running)}
      ${running ? glow(640, 112, 70, "#fff0b0", 0.4) : ""}<circle cx="626" cy="128" r="3.2" fill="#3a1e0c" stroke="${GOLD}" stroke-width="1.4"/>
    </g>
    <g pointer-events="none">${table(470, 330, 312, 402, "#c98a52", { depth: 16, thick: 13, leg: 15, apron: 22, top: "#f7b3a4" })}</g>
    <g data-hotspot="giftHaru">${haruBox}</g>
    <g data-hotspot="vase">
      <path d="M610 322Q598 300 612 282Q616 276 612 270H648Q644 276 648 282Q662 300 650 322Z" fill="${hg("#5aa8a0", "#a6e0d8", "#4a928c")}" stroke="#1f5a56" stroke-width="2"/>${L("M607 298Q630 306 653 298", "#fff", 2.6, 'opacity=".8"')}
      ${L("M626 272Q616 254 606 246M630 272V240M634 272Q646 256 656 250", "#3f8a3a", 3.6)}${leaf(622, 262, 20, -50, "#5aa84a")}${leaf(638, 262, 20, 52, "#5aa84a")}
      ${flowerHead(630, 238, 27)}${flowerHead(603, 250, 16)}${flowerHead(658, 252, 16)}
      <g transform="rotate(5 640 314)">${paper(620, 300, 44, 22, "#fffaf0")}<text x="642" y="315" font-size="11" font-weight="bold" text-anchor="middle" fill="#33508f">하나의 꽃</text></g>
    </g>
    <g data-hotspot="giftHana">
      <rect x="682" y="258" width="88" height="62" fill="${vg("#4a6cc0", "#2f4a96")}" stroke="#16244e" stroke-width="2"/>${[[694, 274], [712, 300], [748, 280], [760, 306], [698, 310]].map(([x, y]) => `<polygon points="${starPts(x, y, 5)}" fill="#ffe08a"/>`).join("")}
      ${slab(676, 242, 100, 18, "#3f5eb0", { r: 3, gloss: 0.6 })}${ribbon(718, 16, "#f5c23a", 242, 78)}${bow(726, 242, "#f5c23a")}${tagLabel(726, 306, "하나에게", "#33508f")}
    </g>
  `);
}

function southScene(s: GameState) {
  const open = !!s.flags.doorOpen;
  const ready = allReady(s);
  const [dx, dy, dw, dh] = [306, 148, 188, 254];
  const leafDoor = (x: number, w: number, emblem: string) => `${slab(x, dy, w, dh, "#f7e6c8", { line: 2.4 })}${bevel(x + 11, dy + 14, w - 22, 100, "#f2d9b0", 6, true, null)}${bevel(x + 11, dy + 126, w - 22, 114, "#f2d9b0", 6, true, null)}${emblem}`;
  const sun = (x: number, y: number) => `<g transform="translate(${x} ${y})">${Array.from({ length: 12 }, (_, i) => `<path d="M-4 -19L0 -30L4 -19Z" fill="#f0a02e" transform="rotate(${i * 30})"/>`).join("")}${C(0, 0, 18, ball("#fbc832"), 'stroke="#a8741a" stroke-width="1.6"')}${C(-6, -2, 2.2, "#5a3a12")}${C(6, -2, 2.2, "#5a3a12")}${L("M-6 5Q0 11 6 5", "#5a3a12", 2)}</g>`;
  const moon = (x: number, y: number) => `<g transform="translate(${x} ${y})">${C(0, 0, 28, ball("#3f5eb0"), 'stroke="#1f2f66" stroke-width="1.6"')}<path d="M4 -18A18 18 0 1 0 16 12A15 15 0 0 1 4 -18Z" fill="#ffe9a0" stroke="#a8842a" stroke-width="1.2"/><polygon points="${starPts(12, -6, 7)}" fill="#fff3c0"/></g>`;
  const mid = dx + dw / 2;
  const doors = open
    ? `<rect x="${dx}" y="${dy}" width="${dw}" height="${dh}" fill="${vg("#fff8dc", "#ffe6b0", "#ffd49a")}"/>${glow(mid, 270, 150, "#ffffff", 1)}<path d="M${dx} 402L${dx + 24} 372H${dx + dw - 24}L${dx + dw} 402Z" fill="#e2b27a"/>${oldHaru(362, 396, 1.08)}${oldHana(438, 396, 1.08)}${heart(400, 300, 2.2, "#e8574a")}
       <path d="M${dx} ${dy}L${dx - 40} ${dy - 8}V410L${dx} 402Z" fill="${hg("#e2c69a", "#f7e6c8")}" stroke="${LINE}" stroke-width="2"/><path d="M${dx + dw} ${dy}L${dx + dw + 40} ${dy - 8}V410L${dx + dw} 402Z" fill="${hg("#f7e6c8", "#dcbf92")}" stroke="${LINE}" stroke-width="2"/>`
    : `${leafDoor(dx, dw / 2, sun(dx + dw / 4, 212))}${leafDoor(mid, dw / 2, moon(mid + dw / 4, 212))}
       ${[dy + 26, dy + dh - 40].map((y) => `<rect x="${dx - 3}" y="${y}" width="8" height="18" rx="2" fill="${metalV(GOLD)}" stroke="#6a4412" stroke-width="1"/><rect x="${dx + dw - 5}" y="${y}" width="8" height="18" rx="2" fill="${metalV(GOLD)}" stroke="#6a4412" stroke-width="1"/>`).join("")}
       ${ready ? glow(mid, 292, 60, "#ffe27a", 0.9) : ""}<rect x="${mid - 34}" y="268" width="68" height="46" rx="8" fill="${metalV("#e8b84e")}" stroke="#6a4412" stroke-width="2.2"/>${[-15, 15].map((k) => `<rect x="${mid + k - 12}" y="276" width="24" height="30" rx="3" fill="${vg("#cbb58c", "#fffaf0", "#cbb58c")}" stroke="#6a4412" stroke-width="1.4"/><text x="${mid + k}" y="297" font-size="16" font-weight="bold" text-anchor="middle" fill="#4a2c1c">${ready ? "?" : "·"}</text>`).join("")}
       ${knob(mid - 14, 336, 6)}${knob(mid + 14, 336, 6)}`;
  const flames = (k: number, c: string) => `<path d="M${n1(150 - 34 * k)} 388Q${n1(150 - 46 * k)} ${n1(388 - 40 * k)} ${n1(150 - 22 * k)} ${n1(388 - 58 * k)}Q${n1(150 - 20 * k)} ${n1(388 - 40 * k)} ${n1(150 - 8 * k)} ${n1(388 - 46 * k)}Q${n1(150 - 12 * k)} ${n1(388 - 74 * k)} ${n1(150 + 6 * k)} ${n1(388 - 88 * k)}Q${n1(150 + 4 * k)} ${n1(388 - 62 * k)} ${n1(150 + 18 * k)} ${n1(388 - 52 * k)}Q${n1(150 + 26 * k)} ${n1(388 - 58 * k)} ${n1(150 + 26 * k)} ${n1(388 - 70 * k)}Q${n1(150 + 46 * k)} ${n1(388 - 40 * k)} ${n1(150 + 34 * k)} 388Z" fill="${c}"/>`;
  const brick = pattern("ptBrick", 44, 24, `<rect width="44" height="24" fill="#e8c8a8"/>${[[0, 0, 21], [22, 0, 21], [-11, 12, 21], [11, 12, 21], [33, 12, 21]].map(([x, y, w], i) => `<rect x="${x + 0.8}" y="${y + 0.8}" width="${w}" height="10.4" rx="1.5" fill="${["#d2785a", "#c96c50", "#da8666", "#cc7256", "#d2785a"][i]}"/><path d="M${x + 1.6} ${y + 1.8}h${w - 2}" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>`).join("")}`);
  const rows = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10], [11, 12, 13]];
  const [bx, by, bw] = [552, 128, 224];
  return wall("남쪽 · 두 짝 문", s, 14, [[255, 30, 545, 125], [360, 260, 440, 320], [560, 130, 770, 390]], `
    ${bunting(0, 250, 28, 12, 8, 3)}${bunting(550, 800, 28, 12, 8)}
    <g data-hotspot="banner">
      <rect x="252" y="24" width="296" height="102" fill="transparent"/>${L("M250 34Q400 62 550 34", "#a8744a", 3)}
      ${PREPS.map((p, i) => { const x = 264 + i * 56; const y = [42, 46, 48, 46, 42][i]; return `<g transform="rotate(${[4, 2, 0, -2, -4][i]} ${x + 24} ${y})">${pennantArt(i, !!s.flags[p.flag], x, y, 48, 68)}</g>`; }).join("")}
    </g>
    <g data-hotspot="door">
      ${ground(mid, 402, 130)}
      ${[dx - 20, dx + dw].map((x) => `${wood(x, dy - 4, 20, dh + 4, "#efd3a4", { dir: "v", r: 1 })}`).join("")}${wood(dx - 28, dy - 22, dw + 56, 22, "#efd3a4", { r: 3, gloss: 0.6 })}<rect x="${dx - 32}" y="${dy - 27}" width="${dw + 64}" height="7" rx="3" fill="${metalV(GOLD)}" stroke="#7a5418" stroke-width="1.2"/>
      ${doors}
    </g>
    <g data-hotspot="portrait">
      <rect x="92" y="78" width="116" height="100" fill="${vg("#dcf0fa", "#bfe2c4")}"/>${C(186, 96, 11, "#ffd23f")}<path d="M92 160Q150 144 208 160V178H92Z" fill="#7ab85a"/>${twin(130, 174, 0.86, false)}${twin(170, 174, 0.86, true)}${heart(150, 112, 1.2, "#e8574a")}${frame(92, 78, 116, 100, 10, "#d9a44a")}
    </g>
    <g data-hotspot="fireplace">
      ${ground(150, 402, 128)}<rect x="48" y="222" width="204" height="180" fill="${brick}" stroke="${LINE}" stroke-width="2"/>
      <path d="M88 402V308Q90 274 150 270Q210 274 212 308V402Z" fill="${vg("#2a0e06", "#6a2a12")}" stroke="#4a2010" stroke-width="3"/><path d="M80 402V306Q82 264 150 260Q218 264 220 306V402H212V308Q210 274 150 270Q90 274 88 308V402Z" fill="${vg("#f7dcc0", "#d9a888")}" stroke="${LINE}" stroke-width="1.6"/>
      ${glow(150, 356, 84, "#ff9a3a", 0.95)}${flames(1, "#f0662a")}${flames(0.74, "#ffae34")}${flames(0.44, "#fff0a8")}
      ${[[112, 392, 10], [188, 392, -10], [150, 397, 0]].map(([x, y, r]) => `<g transform="rotate(${r} ${x} ${y})">${slab(x - 34, y - 7, 68, 13, "#7a4a28", { r: 6 })}${C(x + 32, y - 1, 5.5, "#d9a06a", 'stroke="#4a2810" stroke-width="1.2"')}</g>`).join("")}
      ${wood(30, 204, 240, 20, "#efdcbc", { r: 4, gloss: 0.6 })}<rect x="42" y="224" width="216" height="6" fill="#000" opacity=".18"/>
      ${[52, 246].map((x) => `<rect x="${x - 7}" y="180" width="14" height="24" rx="2" fill="${hg("#e2d2b0", "#fffbee", "#d0bc92")}" stroke="#8a6a3a" stroke-width="1.2"/>${L(`M${x} 180v-5`, "#3a2414", 1.6)}<path d="M${x} 162Q${x + 6} 170 ${x} 176Q${x - 6} 170 ${x} 162Z" fill="#ffb02e"/>${glow(x, 170, 24, "#ffd98a", 0.6)}`).join("")}
    </g>
    <g data-hotspot="cushion" transform="translate(26 -4)">
      ${ground(158, 446, 104, 12)}
      <g><path d="M72 432Q62 416 80 414Q114 406 146 414Q162 416 154 432Q160 448 144 448Q112 454 82 448Q66 448 72 432Z" fill="${vg("#ffd86a", "#eeae2c")}" stroke="#8a5e10" stroke-width="2"/><g transform="translate(113 430) scale(1 .55)">${C(0, 0, 11, "#fff6d0")}${Array.from({ length: 8 }, (_, i) => `<path d="M0 -15v-7" stroke="#fff6d0" stroke-width="4" stroke-linecap="round" transform="rotate(${i * 45})"/>`).join("")}</g></g>
      <g><path d="M168 434Q158 418 176 416Q210 408 242 416Q258 418 250 434Q256 450 240 450Q208 456 178 450Q162 450 168 434Z" fill="${vg("#5a7ccc", "#2f4a94")}" stroke="#16244e" stroke-width="2"/><g transform="translate(209 432) scale(1 .6)"><polygon points="${starPts(0, 0, 19)}" fill="#ffe9a0"/></g></g>
    </g>
    <g>${ground(bx + bw / 2, 402, 126)}
      ${wood(bx, by, bw, 274, "#c98a52", { r: 4 })}<rect x="${bx + 10}" y="${by + 12}" width="${bw - 20}" height="250" fill="${vg("#8a5228", "#a8683a")}"/>
      ${rows.map((row, k) => { const y = by + 72 + k * 62; return `<rect x="${bx + 10}" y="${y - 60}" width="${bw - 20}" height="9" fill="#000" opacity=".22" pointer-events="none"/>${row.map((i, j) => { const x = bx + 10 + ((bw - 20) * (j + 0.5)) / row.length; return `<g data-hotspot="shelf" data-i="${i}"><rect x="${n1(x - 24)}" y="${y - 52}" width="48" height="52" fill="transparent"/><g transform="translate(${n1(x)} ${y})">${souvenir(i)}</g></g>`; }).join("")}${wood(bx + 8, y, bw - 16, 9, "#d99c62", { r: 1, gloss: 0.5 })}`; }).join("")}
      ${wood(bx - 8, by - 12, bw + 16, 14, "#d99c62", { r: 3, gloss: 0.6 })}${partyHat(bx + 40, by - 12, 0.8, "#4aa566", "#ffe08a")}${partyHat(bx + 176, by - 12, 0.9, "#f08aa8", "#fff6dc", 6)}
      <rect x="${bx + 62}" y="${by - 14}" width="96" height="22" rx="6" fill="#fffaf0" stroke="#a87a3a" stroke-width="1.6"/><text x="${bx + 110}" y="${by + 2}" font-size="13" font-weight="bold" text-anchor="middle" fill="#8a4a24">추억 선반</text>
    </g>
  `);
}

/** 흔들 목마 */
const rockingHorse = (x: number, y: number) => `<g transform="translate(${x} ${y})">${ground(0, 0, 64)}
  <path d="M-62 -14Q0 18 62 -14L58 -4Q0 28 -58 -4Z" fill="${vg("#e8574a", "#b83a30")}" stroke="#6a1a14" stroke-width="2" transform="translate(0 -8)"/>
  ${[[-26, -56, -34, -8], [24, -56, 34, -8], [-18, -54, -20, -4], [16, -54, 20, -4]].map(([a, b, c2, d], i) => L(`M${a} ${b}L${c2} ${d}`, "#5a3418", 11) + L(`M${a} ${b}L${c2} ${d}`, i > 1 ? "#d9b48a" : "#f4dcb8", 7.5)).join("")}
  <path d="M-38 -62Q-42 -84 -18 -84Q6 -80 18 -88Q22 -112 36 -122Q52 -126 62 -112Q70 -104 62 -98Q50 -98 46 -90Q46 -66 32 -58Q0 -46 -38 -62Z" fill="${vg("#fdeccc", "#e6c696")}" stroke="#5a3418" stroke-width="2.2"/>
  <path d="M36 -122L34 -134L44 -124Z" fill="#fdeccc" stroke="#5a3418" stroke-width="1.8"/><path d="M36 -122Q18 -112 20 -86Q12 -92 14 -106Q20 -124 36 -122Z" fill="#f0922e" stroke="#8a4a10" stroke-width="1.6"/><path d="M-38 -76Q-58 -76 -56 -46Q-48 -50 -46 -58Q-42 -66 -36 -66Z" fill="#f0922e" stroke="#8a4a10" stroke-width="1.6"/>
  <path d="M-24 -86Q-6 -76 14 -88L12 -70Q-6 -62 -24 -70Z" fill="${vg("#5a86d4", "#3560b0")}" stroke="#1f3a70" stroke-width="1.8"/><path d="M-24 -72Q-6 -64 12 -72" fill="none" stroke="#f5c23a" stroke-width="2.6"/>${C(49, -110, 2.8, "#241410")}${L("M50 -98Q40 -104 38 -118M58 -99Q42 -92 22 -90", "#b83a30", 2.6)}</g>`;

function westScene(s: GameState) {
  const order = photoOrder(s);
  const done = !!s.flags.photosDone;
  const at = (i: number) => [142 + i * 130, 78 + [-8, 4, 8, 4, -8][i]];
  const bars = NOTES.map((n, i) => {
    const x = 214 + i * 30;
    const h = 60 - i * 3.6;
    const y = 305;
    return `<g>${`<path d="M${x} ${n1(y - h / 2)}H${x + 24}L${x + 24.8} ${n1(y + h / 2)}H${x - 0.8}Z" fill="${vg(tone(n.color, 0.3), n.color, tone(n.color, -0.2))}" stroke="${tone(n.color, -0.55)}" stroke-width="1.6"/><path d="M${x + 3} ${n1(y - h / 2 + 4)}V${n1(y + h / 2 - 5)}" stroke="#fff" stroke-width="2.4" opacity=".5"/>`}${C(x + 12, y - h / 2 + 7, 2.4, "#fff3d0", 'stroke="#5a3a1c" stroke-width=".8"')}${C(x + 12, y + h / 2 - 7, 2.4, "#fff3d0", 'stroke="#5a3a1c" stroke-width=".8"')}<text x="${x + 12}" y="${y + 5}" font-size="${n.name.length > 1 ? 10 : 14}" font-weight="bold" text-anchor="middle" fill="${n.id === "mi" ? "#4a2c10" : "#fff"}">${n.name.length > 1 ? "도" : n.name}</text></g>`;
  }).join("");
  return wall("서쪽 · 사진과 노래", s, 21, [[85, 60, 715, 235], [200, 265, 460, 345], [495, 230, 660, 330]], `
    ${bunting(0, 800, 24, 10, 24, 2, 20)}
    <g data-hotspot="photos">
      <rect x="66" y="58" width="668" height="150" fill="transparent"/>${L("M52 62Q400 104 748 62", "#8a5a34", 3.4)}${knob(52, 60, 6, GOLD)}${knob(748, 60, 6, GOLD)}
      ${order.map((k, i) => { const [x, y] = at(i); return `<g transform="translate(${x} ${y}) rotate(${[-4, 3, -2, 4, -3][i]})"><g transform="translate(-50 0) scale(.86)">${photoArt(k)}</g>${done ? glow(0, 60, 74, "#fff0a0", 0.28) : ""}<rect x="-4" y="-10" width="8" height="20" rx="2" fill="${vg("#e8bc80", "#b9803e")}" stroke="#6a3e18" stroke-width="1.2"/></g>`; }).join("")}
      <g transform="translate(400 214)"><rect x="-84" y="-6" width="168" height="26" rx="6" fill="#fffaf0" stroke="#a87a3a" stroke-width="1.8"/><text y="12" font-size="15" font-weight="bold" text-anchor="middle" fill="#8a4a24">${PHOTO_SIGN}</text></g>
    </g>
    <g data-hotspot="horse">${rockingHorse(94, 402)}</g>
    <g data-hotspot="xylophone">
      ${table(190, 350, 270, 402, "#8ec4b4", { depth: 24, thick: 12, leg: 15, apron: 18 })}
      <path d="M204 276L456 284V292L204 288ZM204 330L456 322V330L204 342Z" fill="${vg("#d99a5a", "#9a5e2c")}" stroke="#5a3210" stroke-width="1.6"/>${bars}
      <g>${L("M392 346L452 304", "#7a4622", 4)}${L("M410 350L468 312", "#7a4622", 4)}${C(390, 347, 7, ball("#e8574a"), 'stroke="#7a1a18" stroke-width="1.2"')}${C(408, 351, 7, ball("#3f8ad4"), 'stroke="#1a3a6a" stroke-width="1.2"')}</g>
      ${s.flags.songDone ? `<g font-size="24" font-weight="bold">${[[236, 268, 0], [300, 258, 1], [366, 262, 2], [430, 270, 3]].map(([x, y, i]) => `<text x="${x}" y="${y}" fill="${PARTY_COLORS[i]}" stroke="#fff" stroke-width="3" paint-order="stroke">♪</text>`).join("")}</g>` : ""}
    </g>
    <g data-hotspot="sheet">
      ${ground(578, 402, 44)}${L("M578 320V390", "#5a3a12", 8)}${L("M578 320V390", GOLD, 4.4)}${L("M578 384L548 400M578 384L608 400M578 384V400", "#5a3a12", 7.5)}${L("M578 384L548 400M578 384L608 400M578 384V400", GOLD, 4)}
      ${wood(500, 236, 156, 92, "#a8683a", { r: 4 })}<g transform="translate(507 241) scale(.444 .41)">${sheetArt()}</g><rect x="494" y="322" width="168" height="10" rx="4" fill="${metalV(GOLD)}" stroke="#6a4412" stroke-width="1.4"/>
    </g>
    <g data-hotspot="plant">
      ${ground(728, 402, 46)}${[[-58, 74], [-30, 96], [-4, 108], [24, 98], [52, 78], [-76, 50], [72, 52], [-16, 70], [14, 66]].map(([a, l], i) => leaf(728, 354, l, a, ["#4a9a4a", "#5cae54", "#3f8a44"][i % 3], 0.2, (a / 90) * 0.18)).join("")}
      ${pot(728, 402, 66, 54, "#f08a72")}<path d="M700 372Q728 380 756 372" fill="none" stroke="#fff" stroke-width="4"/><path d="M728 376Q712 360 710 372Q714 380 728 376Q744 360 746 372Q742 380 728 376Z" fill="#f5c23a" stroke="#8a5e10" stroke-width="1.2"/>
    </g>
  `);
}

/* ───────────────────────── 창 ───────────────────────── */

const CSS = `<style>
.pt-note{color:#f0e0c4;line-height:1.6;margin:4px 0 12px}
.pt-row{display:grid;gap:8px;grid-template-columns:repeat(var(--n),minmax(0,1fr))}
.pt-4{--n:4}.pt-5{--n:5}
.modal-box:has(.pt-5){width:min(860px,100%)}
.pt-row>button{position:relative;padding:8px 4px 6px;display:grid;gap:4px;justify-items:center;align-content:start;border-radius:12px;border:2px solid #7a5f40;background:#3b2c1f;color:#fff3dc;font-size:.9rem;line-height:1.3;min-width:0}
.pt-row>button.on{border-color:#ffd76a;box-shadow:0 0 0 3px rgba(255,215,106,.45);background:#574026}
.pt-row>button>b.no{position:absolute;left:4px;top:4px;z-index:1;width:22px;height:22px;border-radius:50%;background:#ffd76a;color:#3a2414;font-size:.85rem;line-height:22px}
.pt-row svg{display:block;width:100%;max-height:none}
.pt-good>button{border-color:#8fd08a}
.pt-msg{min-height:1.6em;margin:12px 0 0;font-weight:700;color:#ffe08a}
.pt-pips{display:flex;gap:10px;justify-content:center;margin:6px 0 12px}
.pt-pips i{width:22px;height:22px;border-radius:50%;border:2px solid #a88a5e;background:#2a2018}
.pt-xylo{display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 10px;border-radius:14px;background:linear-gradient(#c08a52,#8a5a30)}
.pt-xylo button{flex:1 1 0;min-width:0;height:calc(230px - var(--k)*14px);padding:0;border-radius:9px;border:2px solid rgba(40,20,8,.65);background:var(--c);color:#fff;font-weight:800;font-size:1.05rem;line-height:1.25;text-shadow:0 1px 2px rgba(0,0,0,.65);box-shadow:inset 0 0 0 3px rgba(255,255,255,.22)}
.pt-xylo button{white-space:normal;word-break:keep-all}
.pt-xylo button small{display:block;font-size:.72rem;font-weight:600}
.pt-xylo button.hit{filter:brightness(1.35);transform:translateY(3px)}
.pt-count{display:grid;grid-template-columns:minmax(0,1fr) 54px 44px 54px;gap:8px;align-items:center;margin:8px auto;max-width:400px;text-align:left}
.pt-count button{min-height:48px;padding:0;font-size:1.5rem;font-weight:700}
.pt-count output{text-align:center;font-size:1.6rem;font-weight:800;color:#ffe08a}
.pt-flags{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.pt-flags div{font-size:.85rem;line-height:1.35}
@media(max-width:520px){.pt-5{--n:3}.pt-row{gap:6px}
.pt-xylo{flex-direction:column;gap:4px;padding:10px}.pt-xylo button{flex:none;width:calc(100% - var(--k)*5%);height:44px;min-height:44px}
.pt-xylo button small{display:inline;margin-left:6px;font-size:.8rem}}
</style>`;

/** 준비 하나를 마쳤다: 깃발을 켜고, 열려 있던 창은 잠깐 보여 준 뒤 닫는다 */
function finishPrep(ctx: Ctx, flag: string, message: string, inWindow?: HTMLElement) {
  const p = PREPS.find((x) => x.flag === flag)!;
  ctx.set(flag);
  ctx.play("unlock");
  ctx.effect("flash");
  const n = prepCount(ctx.state);
  ctx.say(`${message} 남쪽 문 위 깃발에 「${p.letter}」 글자가 켜졌다! ${n === PREPS.length ? "깃발 다섯 장이 모두 켜졌다. 이제 문으로 가 보자!" : `(파티 준비 ${n}/${PREPS.length})`}`);
  ctx.update();
  if (inWindow) setTimeout(() => inWindow.isConnected && ctx.closeModal(), 1700);
}

/** 두 개를 차례로 누르면 자리가 바뀌는 판 (사진 줄·인형 무대) */
function swapBoard(ctx: Ctx, o: { key: string; flag: string; order: (s: GameState) => number[]; head: string; cls: string; cell: (k: number) => string; about?: (k: number) => string; answer: number[]; good: string; message: string }) {
  const locked = () => ctx.flag(o.flag);
  const k = locked() ? 0 : gift(ctx, o.answer.length);
  if (k) {
    ctx.state.inputs[o.key] = seat(o.order(ctx.state).map(String), o.answer.map(String), k);
    ctx.update();
  }
  ctx.openModal(`${CSS}${o.head}${giftNote(k)}<div class="pt-row ${o.cls}" id="pt-board"></div><p class="pt-msg" id="pt-msg"></p>`, (root) => {
    const board = root.querySelector<HTMLElement>("#pt-board")!;
    const msg = root.querySelector<HTMLElement>("#pt-msg")!;
    let picked = -1;
    const giftNow = () => (locked() ? 0 : k);
    const draw = () => {
      board.innerHTML = o.order(ctx.state).map((k, i) => `<button type="button" data-slot="${i}" data-is="${k}" class="${i === picked ? "on" : i < giftNow() ? "kept" : ""}" aria-pressed="${i === picked}"><b class="no">${i + 1}</b>${o.cell(k)}</button>`).join("");
      board.classList.toggle("pt-good", locked());
      msg.textContent = locked() ? o.good : picked < 0 ? "" : "자리를 바꿀 다른 하나를 누르자.";
      board.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
        b.disabled = locked() || Number(b.dataset.slot) < k;
        b.addEventListener("click", () => press(Number(b.dataset.slot)));
      });
    };
    const press = (i: number) => {
      if (locked()) return draw();
      if (picked < 0 || picked === i) {
        picked = picked === i ? -1 : i;
        ctx.play("select");
        draw();
        if (picked >= 0 && o.about) msg.textContent = `${o.about(o.order(ctx.state)[i])} ${msg.textContent}`;
        return;
      }
      const now = o.order(ctx.state).map(String);
      [now[picked], now[i]] = [now[i], now[picked]];
      ctx.state.inputs[o.key] = now;
      picked = -1;
      if (now.every((v, k) => v === String(o.answer[k]))) finishPrep(ctx, o.flag, o.message, board);
      else {
        ctx.play("press");
        ctx.update();
      }
      draw();
    };
    draw();
  });
}

const cardHtml = () => `<h3>💌 생일 카드</h3><div class="letter">
  <p style="margin:0 0 8px">오늘은 <b>하루와 하나의 생일</b>이에요!<br/>스무 살 생일에 헤어지고, 꼭 <b>오십 년</b>이 지났어요.</p>
  <p style="margin:0 0 8px">케이크의 초는 아직 스무 살 그대로랍니다. <b>오늘 나이</b>에 맞게 다시 꽂아 주세요. 우리는 쌍둥이라 나이가 같으니까, 한 사람 나이만큼만요!</p>
  <p style="margin:0">큰 초 하나 = <b>열 살</b><br/>작은 초 하나 = <b>한 살</b></p><p style="text-align:right;margin:6px 0 0">— 하나</p></div>`;

function openCake(ctx: Ctx, note = "") {
  ctx.openModal(`${CSS}<h3>🎂 생일 케이크</h3><p class="pt-note" id="pt-note">${note || "오늘 나이에 맞게 초를 꽂자. 나이는 옆에 있는 카드를 보면 알 수 있다."}</p>
    <div id="pt-cake"></div>
    ${[["큰 초", "한 개에 열 살"], ["작은 초", "한 개에 한 살"]].map(([a, b], i) => `<div class="pt-count"><span><b>${a}</b><br/><small>${b}</small></span><button type="button" data-c="${i}" data-d="-1" aria-label="${a} 빼기">−</button><output id="pt-n${i}"></output><button type="button" data-c="${i}" data-d="1" aria-label="${a} 꽂기">＋</button></div>`).join("")}
    <button type="button" class="primary" id="pt-fire" style="margin-top:8px;width:min(320px,100%);min-height:52px">🔥 등대 불씨로 불 붙이기</button>`, (root) => {
    const pic = root.querySelector<HTMLElement>("#pt-cake")!;
    const noteEl = root.querySelector<HTMLElement>("#pt-note")!;
    const draw = () => {
      const [a, b] = candleCount(ctx.state);
      pic.innerHTML = svg(cakeArt(a, b, ctx.flag("candlesLit")), "0 34 360 266");
      root.querySelector("#pt-n0")!.textContent = String(a);
      root.querySelector("#pt-n1")!.textContent = String(b);
      root.querySelectorAll<HTMLButtonElement>("button").forEach((x) => (x.disabled = ctx.flag("candlesLit")));
    };
    root.querySelectorAll<HTMLElement>("[data-c]").forEach((b) =>
      b.addEventListener("click", () => {
        if (ctx.flag("candlesLit")) return draw();
        const now = candleCount(ctx.state);
        const i = Number(b.dataset.c);
        now[i] = Math.max(0, Math.min(9, now[i] + Number(b.dataset.d)));
        ctx.state.inputs.candles = now.map(String);
        ctx.play("tap");
        ctx.update();
        draw();
      })
    );
    root.querySelector("#pt-fire")!.addEventListener("click", () => {
      if (ctx.flag("candlesLit")) return draw();
      const wrong = candleTrouble(ctx.state);
      if (wrong) {
        noteEl.textContent = wrong;
        ctx.play("wrong");
        ctx.effect("shake", "modal");
        return ctx.say(wrong);
      }
      lightCandles(ctx, pic);
      noteEl.textContent = "초 일곱 개에 불이 환하게 켜졌다!";
      draw();
    });
    draw();
  });
}
/** 초의 수가 틀렸으면 불을 붙이기 전에 알려 줄 말 */
function candleTrouble(s: GameState) {
  const [a, b] = candleCount(s);
  if (a === CANDLES[0] && b === CANDLES[1]) return "";
  const age = a * 10 + b;
  if (age === 0) return "초가 하나도 없다. 불을 붙일 곳이 없잖아!";
  if (age === 20) return "잠깐! 지금 꽂힌 초는 스무 살이다. 그 뒤로 오십 년이 지났으니 나이가 다르다. 카드를 다시 읽어 보자.";
  return `잠깐! 지금 꽂힌 초는 ${age}살이다. 오늘 나이와 다르다. 카드를 다시 읽어 보자.`;
}
function lightCandles(ctx: Ctx, inWindow?: HTMLElement) {
  ctx.consume("ember");
  finishPrep(ctx, "candlesLit", "🎂 등대 불씨가 톡톡 옮겨붙어 초 일곱 개가 환하게 켜졌다.", inWindow);
}

const giftCard = (first: boolean) => `<h3>🎁 하루에게 — 하나가</h3><div class="letter"><p style="margin:0 0 8px">오빠, 생일 축하해!</p><p style="margin:0 0 8px">내가 없어도 오빠의 시간이 가도록, 시계 태엽 열쇠를 선물할게. 매일 한 번씩 감아 줘.</p><p style="text-align:right;margin:0">— 하나</p></div><p>${first ? "카드 옆에 나비처럼 생긴 태엽 열쇠가 놓여 있었다." : "오십 년 동안 아무도 열지 못한 선물이었다."}</p>`;

const scriptHtml = () => `<h3>📜 인형극 대본</h3><div class="letter"><p style="text-align:center;margin:0 0 4px"><b>《달을 훔친 여우》</b><br/><small>하나가 새로 쓴 마지막 장</small></p>
  <p style="margin:8px 0">여우는 이제 도둑이 아니다. 넷이 나란히 서서 함께 달을 본다.</p>
  <ul style="margin:0;padding-left:1.2em">${SCRIPT_RULES.map((r) => `<li style="margin:4px 0">${r}</li>`).join("")}</ul>
  <p style="margin:8px 0 0"><small>* 왼쪽·오른쪽은 무대를 보는 사람 쪽에서 말하는 거예요.</small></p></div>`;

/** 문 뒤에서 들리는 소리. 준비가 하나씩 끝날 때마다 바뀐다 */
const BEHIND = [
  "문 왼쪽 뒤에서 헛기침 소리가 난다. 「흠흠. 서두르지 마시오, 손님. …그런데 얼마나 남았소?」",
  "문 오른쪽 뒤에서 작은 목소리가 난다. 「가슴이 콩닥콩닥해요. 오빠가 저를 알아볼까요?」",
  "문 왼쪽 뒤에서 바스락거린다. 「손님, 이 목도리가 삐뚤어지지 않았소?」",
  "문 오른쪽 뒤에서 한숨 소리가 난다. 「하고 싶은 말을 다 적어 왔는데, 떨려서 하나도 안 읽혀요!」",
  "문 왼쪽 뒤에서 중얼거린다. 「첫마디는 뭐라고 하면 좋겠소? '늦었잖아'는… 너무 딱딱하오?」",
  "문 양쪽 뒤에서 숨을 꼴깍 삼키는 소리가 난다. 「준비됐소!」 「준비됐어요!」",
];

/* ───────────────────────── 방 정의 ───────────────────────── */

export const party: Room = {
  id: "party",
  title: "멈춘 생일 파티",
  intro: "오십 년 전 생일 그대로 멈춘 방. 색종이까지 공중에 멈춰 있다! ◀ ▶ 로 둘러보며 다섯 가지 파티 준비를 마치자. 남쪽 문 위 깃발이 도와줄 것이다.",
  story: toParty,
  startScene: "north",
  startItems: ["ember"],
  view3d: () => import("./party3d").then((m) => m.createParty3D()),
  winMessage: "두 짝 문이 활짝 열리고 아침 햇살이 쏟아져 들어온다. 왼쪽에는 하루, 오른쪽에는 하나. 오십 년 만에, 함께하는 생일 파티가 시작된다!",

  items: {
    ember: { name: "등대 불씨", icon: "🔥", description: "하나 할머니가 등대에서 가져온 작은 불씨. 생일 초에 불을 붙일 수 있다." },
    giftKey: { name: "시계 태엽 열쇠", icon: "🗝️", description: "하나가 하루에게 주려던 생일 선물. 나비처럼 생긴 태엽 열쇠다. 멈춘 시계에 맞을 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 북쪽: 케이크 ── */
    cake(ctx) {
      if (ctx.flag("candlesLit")) return ctx.say("초 일곱 개가 환하게 타고 있다. 하루와 하나의 일흔 살 생일 케이크다!");
      if (ctx.selected() === "ember") {
        const wrong = candleTrouble(ctx.state);
        if (!wrong) return lightCandles(ctx);
        ctx.say(wrong);
        return openCake(ctx, wrong);
      }
      openCake(ctx);
      const [a, b] = candleCount(ctx.state);
      ctx.say(a === CANDLE_START[0] && b === CANDLE_START[1] ? "커다란 생일 케이크. 큰 초가 두 개 꽂혀 있다. 스무 살 생일 그대로다." : `커다란 생일 케이크. 지금은 큰 초 ${a}개, 작은 초 ${b}개가 꽂혀 있다.`);
    },
    cakeCard(ctx) {
      ctx.play("paper");
      ctx.openModal(cardHtml());
      ctx.say("하나 할머니가 써 둔 생일 카드다. 초를 몇 개 꽂아야 할지 알 수 있을 것 같다.");
    },
    treats(ctx) {
      ctx.say("작은 케이크가 담긴 접시가 셋. 노란 컵은 하루, 남색 컵은 하나… 그럼 초록 컵은 누구 거지?");
    },
    balloons(ctx) {
      ctx.play("press");
      ctx.say(ctx.flag("clockOn") ? "풍선을 톡 건드리자 둥실둥실 춤을 춘다." : "풍선을 톡 건드려도 꼼짝하지 않는다. 풍선도 시간이 멈춘 모양이다.");
    },
    teddy(ctx) {
      ctx.say("고깔모자를 쓴 곰 인형. 오십 년 전부터 맨 앞자리에 앉아 파티가 시작되기를 기다렸다. 참을성이 대단하다.");
    },
    window(ctx) {
      ctx.say("노을빛 아침 바다. 저 멀리 바다별섬 등대가 아직 반짝이고 있다.");
    },

    /* ── 서쪽: 사진과 노래 ── */
    photos(ctx) {
      const cell = (k: number) => `${svg(photoArt(k, false), "-1 -1 122 142")}<span>${PHOTOS[k].caption}</span>`;
      swapBoard(ctx, {
        key: "photos", flag: "photosDone", order: photoOrder, answer: PHOTO_ANSWER, cls: "pt-5", cell,
        head: `<h3>📷 생일 사진 줄</h3><p class="pt-note">「<b>${PHOTO_SIGN}</b>」 걸어 주세요.<br/>사진을 누르면 초를 세어 준다. 두 장을 차례로 누르면 자리가 바뀐다.</p>`,
        about: (k) => `초가 ${PHOTOS[k].age}개 꽂혀 있다.`,
        good: PHOTO_ANSWER[0] ? "하루와 하나가 점점 어려진다!" : "하루와 하나가 쑥쑥 자란다!",
        message: "📷 사진이 제자리를 찾자 다섯 번의 생일이 한 줄로 이어졌다.",
      });
      ctx.say(ctx.flag("photosDone") ? `${PHOTOS[0].age === 4 ? "네" : "다섯"} 살부터 스무 살까지, 두 사람은 언제나 나란히 서 있다.` : "생일 사진 다섯 장이 뒤섞여 걸려 있다. 케이크의 초를 세어 보면 몇 살 생일인지 알 수 있다.");
    },
    xylophone(ctx) {
      const k = ctx.flag("songDone") ? 0 : gift(ctx, SONG.length);
      let at = k;
      ctx.openModal(`${CSS}<h3>🎵 무지개 실로폰</h3>${giftNote(k, `${SONG.slice(0, k).map((n) => noteOf(n).name).join("·")}까지는 이미 쳤어요. 그다음 음부터 쳐 보세요!`)}<p class="pt-note">${ctx.flag("songDone") ? "이제 마음껏 쳐 보자!" : "하나가 좋아하던 노래를 쳐 보자. 악보는 바로 옆에 있다."}</p>
        <div class="pt-pips" aria-hidden="true">${SONG.map(() => "<i></i>").join("")}</div>
        <div class="pt-xylo">${NOTES.map((n, i) => `<button type="button" data-note="${n.id}" style="--k:${i};--c:${n.color}">${n.name}<small>${n.colorName}</small></button>`).join("")}</div><p class="pt-msg" id="pt-msg"></p>`, (root) => {
        const box = root.querySelector<HTMLElement>(".pt-xylo")!;
        const msg = root.querySelector<HTMLElement>("#pt-msg")!;
        const pips = [...root.querySelectorAll<HTMLElement>(".pt-pips i")];
        const show = () => pips.forEach((p, i) => (p.style.background = i < at ? noteOf(SONG[i]).color : ""));
        show();
        root.querySelectorAll<HTMLButtonElement>("[data-note]").forEach((b) =>
          b.addEventListener("click", () => {
            const id = b.dataset.note!;
            playNote(id);
            b.classList.add("hit");
            setTimeout(() => b.classList.remove("hit"), 140);
            if (ctx.flag("songDone")) return;
            if (id === SONG[at]) at++;
            else if (k) {
              msg.textContent = "앗, 다른 음이다. 맞은 데까지는 그대로 있다!";
              return;
            } else {
              const slip = at > 0;
              at = id === SONG[0] ? 1 : 0;
              msg.textContent = slip ? "앗, 다른 음이다. 처음부터 다시!" : at ? "" : "노래의 첫 음이 아니다. 옆에 있는 악보를 보고 오자.";
              return show();
            }
            msg.textContent = "";
            show();
            if (at < SONG.length) return;
            msg.textContent = "하나의 자장가다!";
            root.querySelectorAll("button[data-note]").forEach((x) => ((x as HTMLButtonElement).disabled = true));
            // 방금 친 노래를 오르골 소리로 한 번 더 들려준다
            SONG.forEach((n, i) => playNote(n, 0.5 + i * 0.26, "box"));
            finishPrep(ctx, "songDone", "🎵 하나의 자장가가 방 안 가득 퍼졌다. 문 뒤에서 누군가 콧노래로 따라 부른다.", box);
          })
        );
      });
      ctx.say(ctx.flag("songDone") ? "실로폰에서 맑은 소리가 난다." : "막대마다 색과 음 이름이 적힌 무지개 실로폰. 무슨 노래를 치면 좋을까?");
    },
    sheet(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>🎼 하나의 자장가</h3>${svg(sheetArt(), "-2 -2 324 204")}<p>왼쪽부터 차례로 치면 된다. 색이 실로폰 막대와 똑같다.</p>`);
      ctx.say("하나가 만든 자장가 악보. 음마다 이름과 색이 적혀 있다.");
    },
    horse(ctx) {
      ctx.play("press");
      ctx.say("흔들 목마. 배에 작은 글씨로 「하루 열 번, 하나 열 번, 번갈아 타기!」 라고 적혀 있다.");
    },
    plant(ctx) {
      ctx.say("리본을 맨 화분. 온실에서 가져온 모양이다. 잎사귀에 색종이가 한 장 걸려 있다.");
    },

    /* ── 동쪽: 인형 무대·선물·시계 ── */
    stage(ctx) {
      swapBoard(ctx, {
        key: "stage", flag: "stageDone", order: stageOrder, answer: STAGE_ANSWER, cls: "pt-4",
        cell: (k) => `${svg(`<rect x="-8" y="-28" width="124" height="134" rx="8" fill="${vg("#2a3c80", "#6a8ac8")}"/><path d="M-8 84Q54 72 116 84V106H-8Z" fill="#4a8a54"/>${puppet(CAST[k].id, 0, 0, 100)}`, "-8 -28 124 134")}<b>${CAST[k].name}</b>`,
        head: `<h3>🎭 인형 무대</h3><p class="pt-note">대본에 적힌 대로 인형을 세우자.<br/>인형 둘을 차례로 누르면 자리가 바뀐다.</p>`,
        good: "막이 내린다. 짝짝짝!",
        message: "🎭 넷이 나란히 달을 바라보자 막이 내렸다. 짝짝짝! 인형들이 앞으로 나와 꾸벅 인사한다.",
      });
      ctx.say(ctx.flag("stageDone") ? `공연이 끝났다. ${josa(castNames().join(", "), "이/가")} 나란히 인사한다.` : "토끼, 여우, 부엉이, 곰 인형이 서 있는 작은 무대. 옆에 대본이 있다.");
    },
    script(ctx) {
      ctx.play("paper");
      ctx.openModal(scriptHtml());
      ctx.say("《달을 훔친 여우》의 대본. 하나가 마지막 장을 새로 써 두었다.");
    },
    clock(ctx) {
      if (ctx.flag("clockOn")) return ctx.say("째깍, 째깍. 시계가 씩씩하게 가고 있다. 오십 년 만의 3시 41분, 42분…");
      if (ctx.selected() === "giftKey") {
        ctx.consume("giftKey");
        ctx.play("gear");
        finishPrep(ctx, "clockOn", "🗝️ 태엽을 감자… 째깍, 째깍! 멈춘 시계가 가기 시작하고, 공중의 색종이가 하늘하늘 흩날린다.");
        return;
      }
      ctx.play("locked");
      if (ctx.has("giftKey")) return ctx.say("시계에 태엽 구멍이 있다. 가방에서 시계 태엽 열쇠를 고른 뒤 시계를 눌러 보자.");
      ctx.say("벽시계가 새벽 3시 40분에 멈춰 있다. 하나가 떠난 바로 그 시각이다. 태엽 구멍은 있는데 열쇠가 없다.");
    },
    giftHaru(ctx) {
      if (ctx.flag("giftOpen")) {
        const first = !ctx.flag("keyTaken");
        if (first) {
          ctx.set("keyTaken");
          ctx.give("giftKey");
        } else ctx.play("paper");
        ctx.openModal(giftCard(first));
        return ctx.say(first ? "🗝️ 선물 상자에서 시계 태엽 열쇠를 얻었다!" : "빈 상자와 카드. 선물은 벌써 시계에게 갔다.".replace("벌써 시계에게 갔다", ctx.flag("clockOn") ? "벌써 시계를 움직이고 있다" : "가방 안에 있다"));
      }
      openLock(ctx, {
        id: "partyGift",
        kind: "dial",
        colors: true,
        title: "하루에게 — 하나가",
        desc: `리본에 적힌 글:<br/><i>「내가 ${flowerWord().replace("가장 ", "")} 꽃 색이야. 바깥부터 안쪽으로!」</i>`,
        alphabet: ["R", "O", "Y", "G", "B", "P", "W"],
        answer: FLOWER.map((f) => f.code),
        tone: "red",
        onOpen: () => ctx.set("giftOpen"),
        success: "리본이 스르르 풀리고 선물 상자가 열렸다! 안에서 무언가 반짝인다.",
        fail: `리본이 풀리지 않는다. 하나가 ${flowerWord().replace("가장 ", "")} 꽃이 가까이에 있을 것 같다.`,
      });
      ctx.say("해님 무늬 선물 상자. 리본에 색을 맞추는 자물쇠가 달려 있다.");
    },
    giftHana(ctx) {
      ctx.say("「하나에게 — 하루가」 별무늬 선물 상자. 전해 주지 못한 선물이다. 이건 하나 할머니가 직접 열어야지.");
    },
    vase(ctx) {
      ctx.openModal(`<h3>💐 하나의 꽃</h3>${svg(`<rect width="360" height="230" rx="8" fill="${dg("#fffaf0", "#f6e4c4")}"/>${L("M118 230Q122 180 118 118", "#3f8a3a", 9)}${leaf(120, 206, 66, 58, "#5aa84a")}${leaf(118, 218, 60, -56, "#5aa84a")}${flowerHead(118, 112, 98)}
        ${FLOWER.map((f, i) => { const y = [40, 112, 184][i]; const from = [[180, 58], [152, 100], [128, 118]][i]; return `${L(`M${from[0]} ${from[1]}L214 ${y}`, "#8a6a4a", 2)}${C(from[0], from[1], 3.5, "#8a6a4a")}<circle cx="230" cy="${y}" r="13" fill="${f.color}" stroke="#6a4a2a" stroke-width="2"/><text x="250" y="${y - 4}" font-size="15" fill="#6a4a2a">${f.where}</text><text x="250" y="${y + 17}" font-size="20" font-weight="bold" fill="#3a2414">${f.name}</text>`; }).join("")}`, "0 0 360 230")}
        <p>꽃 카드: 「하나가 ${flowerWord()} 꽃. 바깥 꽃잎은 ${FLOWER[0].name}, 안쪽 꽃잎은 ${FLOWER[1].name}, 한가운데는 ${FLOWER[2].name}.」</p>`);
      ctx.say(`꽃병에 하나가 ${flowerWord()} 꽃이 꽂혀 있다. 세 가지 색이 겹겹이 들어 있다.`);
    },

    /* ── 남쪽: 문 ── */
    banner(ctx) {
      const left = PREPS.filter((p) => !ctx.flag(p.flag));
      ctx.openModal(`${CSS}<h3>🚩 문 위의 깃발 다섯 장</h3><p class="pt-note">파티 준비를 하나 마칠 때마다 글자가 하나씩 켜진다.</p>
        <div class="pt-flags">${PREPS.map((p, i) => `<div>${svg(pennantArt(i, ctx.flag(p.flag), 6, 6, 60, 84), "0 0 72 96")}${ctx.flag(p.flag) ? "<b>준비 끝!</b>" : `${p.name}<br/><small>${p.where}</small>`}</div>`).join("")}</div>
        <p>${left.length ? `아직 켜지지 않은 깃발: ${left.length}장` : "글자를 모아서 두 글자로 만들면…?"}</p>`);
      ctx.say(left.length ? `깃발 다섯 장 가운데 ${PREPS.length - left.length}장에 글자가 켜져 있다.` : "깃발에 글자가 모두 켜졌다! 글자를 모으면 두 글자가 된다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      const left = PREPS.length - prepCount(ctx.state);
      openLock(ctx, {
        id: "partyDoor",
        kind: "dial",
        title: "두 짝 문",
        desc: `문에 새겨진 글:<br/><i>「H 는 하루의 H, 하나의 H, 그리고 <b>○○</b>의 H」</i>${left ? `<p class="small-note">문 위 깃발이 아직 ${left}장 꺼져 있다. 깃발이 모두 켜져야 문이 열린다.</p>` : `<p class="small-note">문 위 깃발: <b>${PREPS.map((p) => p.letter).join(" · ")}</b></p>`}`,
        alphabet: DOOR_WHEEL,
        // 준비가 다 끝나기 전에는 어떤 글자를 맞춰도 문이 꿈쩍하지 않는다
        answer: left ? ["", ""] : DOOR_ANSWER,
        onOpen: () => {
          ctx.set("doorOpen");
          ctx.play("door");
          setTimeout(() => ctx.win(), 1500);
        },
        success: "「함께!」 두 짝 문이 활짝 열리고 햇살이 쏟아진다!",
        fail: left ? `문이 꼼짝하지 않는다. 아직 파티 준비가 끝나지 않았다! 꺼진 깃발이 ${left}장 남았다.` : "덜컥… 이 말이 아닌가 보다. 깃발 글자 다섯 개를 모두 써서 두 글자를 만들어 보자.",
      });
      ctx.say(BEHIND[prepCount(ctx.state)]);
    },
    shelf(ctx) {
      const i = Number(ctx.el.getAttribute("data-i"));
      const it = SOUVENIRS[i];
      ctx.say(it ? `「${it.name}」 — ${it.line}` : "지나온 열네 방의 기념품이 놓인 추억 선반이다.");
    },
    portrait(ctx) {
      ctx.say("손을 꼭 잡은 어린 하루와 하나의 그림. 뒷면에 「백 살까지 같이 놀기!」 라고 적혀 있다.");
    },
    fireplace(ctx) {
      ctx.say(ctx.flag("clockOn") ? "타닥타닥. 난로가 따뜻하게 타고 있다." : "난로의 불꽃도 활활 타오르던 모습 그대로 멈춰 있다. 그래도 따뜻하다. 신기하네!");
    },
    cushion(ctx) {
      ctx.say("노란 해님 방석과 남색 별님 방석이 나란히 놓여 있다. 폭신폭신하다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ photos: PHOTOS, hang: PHOTO_ANSWER, sign: PHOTO_SIGN, flower: FLOWER, stage: STAGE_ANSWER, rules: SCRIPT_RULES } = VERSIONS[n]);
  },

  hint(s): Hint {
    const hung = PHOTO_ANSWER.map((k) => PHOTOS[k]);
    const f = s.flags;
    const bag = (id: string) => s.inventory.includes(id);
    if (f.doorOpen) return ["문이 활짝 열렸어!", "남쪽 문 앞으로 가 봐.", "남쪽의 열린 문을 눌러!"];
    if (allReady(s))
      return [
        "깃발 다섯 장이 모두 켜졌어. 남쪽 문에 새겨진 글을 읽어 봐.",
        "깃발 글자 ㅎ · ㅏ · ㅁ · ㄲ · ㅔ 를 왼쪽부터 붙여서 읽어 봐. 두 글자가 돼.",
        "ㅎ+ㅏ+ㅁ = 함, ㄲ+ㅔ = 께. 남쪽 문의 바퀴를 「함」 「께」 로 맞추고 열기를 눌러!",
      ];
    // 하던 일이 있으면 그것부터
    if (bag("giftKey"))
      return ["태엽 열쇠를 꽂을 곳이 있을 거야. 이 방에서 멈춘 것이 뭐였지?", "동쪽 벽에 3시 40분에 멈춘 시계가 있어. 태엽 구멍이 보여.", "가방에서 시계 태엽 열쇠를 고르고 동쪽 벽시계를 눌러."];
    if (f.giftOpen && !f.keyTaken) return ["선물 상자가 열렸어. 안을 들여다봐.", "동쪽 탁자 위, 해님 무늬 선물 상자야.", "동쪽의 열린 「하루에게」 상자를 눌러 태엽 열쇠를 챙겨."];
    if (!f.photosDone)
      return [
        PHOTO_ANSWER[0] ? "서쪽 벽의 생일 사진이 뒤섞여 있어. 언제 나이가 더 많은지 보면 돼." : "서쪽 벽의 생일 사진이 뒤섞여 있어. 누가 더 어린지 보면 돼.",
        `케이크에 꽂힌 초를 세어 봐. ${PHOTO_ANSWER[0] ? "초가 많은 사진이 나이가 더 많을 때야. 초가 가장 많은" : "초가 적은 사진이 더 어릴 때야. 초가 가장 적은"} 사진을 맨 앞에 걸어.`,
        `서쪽 사진 줄을 누르고, 초가 ${hung.map((p) => p.age).join(" → ")}개가 되게 1번부터 걸어. (${hung.map((p) => p.caption.split(" — ")[0]).join(" → ")}) 사진 두 장을 차례로 누르면 자리가 바뀌어.`,
      ];
    if (!f.songDone)
      return [
        "서쪽 실로폰으로 노래를 한 곡 쳐야 해. 어떤 노래일까?",
        "실로폰 오른쪽에 있는 악보를 봐. 왼쪽 음부터 차례로, 같은 색 막대를 치면 돼.",
        `서쪽 실로폰에서 ${SONG.map((n) => noteOf(n).name).join(" · ")} (${SONG.map((n) => noteOf(n).colorName).join(" · ")}) 를 차례로 눌러.`,
      ];
    if (!f.clockOn)
      return [
        "동쪽에 하루에게 주는 선물이 있어. 리본의 자물쇠는 꽃 색으로 열려.",
        "선물 옆 꽃병을 눌러 봐. 꽃의 바깥 색부터 안쪽 색으로 차례대로 맞추면 돼.",
        `동쪽 「하루에게」 상자의 자물쇠를 왼쪽부터 ${FLOWER.map((x) => x.name).join(" · ")} 으로 맞추고 열기를 눌러.`,
      ];
    if (!f.candlesLit) {
      if (!candleTrouble(s)) return ["초를 딱 맞게 꽂았어. 이제 불만 붙이면 돼.", "하나 할머니가 준 등대 불씨가 가방에 있어.", "북쪽 케이크를 누르고 「등대 불씨로 불 붙이기」를 눌러."];
      return [
        "북쪽 케이크의 초가 오십 년 전 그대로야. 오늘은 몇 살 생일일까?",
        "케이크 옆 카드를 봐. 스무 살에 헤어지고 오십 년이 지났으니 20 + 50 이야. 큰 초 하나가 열 살이고.",
        `북쪽 케이크를 누르고 큰 초 ${CANDLES[0]}개, 작은 초 ${CANDLES[1]}개로 맞춘 다음 「등대 불씨로 불 붙이기」를 눌러.`,
      ];
    }
    return [
      "동쪽 인형 무대가 마지막 장면을 기다리고 있어. 대본을 읽어 봐.",
      `대본은 무대 오른쪽에 있어. 맨 왼쪽부터 ${castNames()[0]}, 그 옆에 ${josa(castNames()[1], "을/를")} 세우고, 나머지 둘도 대본대로 세워 봐.`,
      `동쪽 인형 무대를 누르고 왼쪽부터 ${castNames().join(" · ")} 순서로 세워. 인형 둘을 차례로 누르면 자리가 바뀌어.`,
    ];
  },
  meta: {
    difficulty: 4,
    fear: 1,
    minutes: 18,
    lockRatio: 30,
    tagline: "오십 년 만에 다시 여는 생일 파티",
  },
};
