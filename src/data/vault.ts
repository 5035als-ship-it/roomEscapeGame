import type { GameState, Room } from "../engine/types";
import { josa } from "../engine/josa";
import { openLock } from "../engine/locks";
import { toVault } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, defs, dg, frame, glow, ground, hg, knob, metal, metalV, moulding, panelling, paper, pattern, scribble, slab, tiles, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 지구본에 핀을 꽂은 도시: 이름, 창 속 그림 자리(x, y), 3D 지구본 자리(경도, 위도, 이름을 쓰는 쪽) */
type Port = [name: string, x: number, y: number, lon: number, lat: number, side: 1 | -1];

/**
 * 다시 할 때 바뀌는 답 (0 = 처음 답).
 * bars 는 금덩이 번호를 아래 왼쪽부터 쌓은 순서로, fake 는 그중 가짜. letters·arrows 는 사진 Ⅰ~Ⅸ 뒷면의 글자와 화살표
 */
const VERSIONS: { watch: { h: number; m: number }; bars: string; fake: string; ports: Port[]; medals: ["R" | "L", number][]; letters: string; arrows: string }[] = [
  {
    watch: { h: 7, m: 45 }, bars: "273548", fake: "74",
    ports: [["VENEZIA", 178, 92, 13.5, 43, 1], ["AMSTERDAM", 112, 66, 3, 54.5, -1], ["USHUAIA", 96, 240, -68, -54, 1], ["LIMA", 66, 172, -77, -12, -1], ["TOKYO", 226, 134, 139, 36, 1]],
    medals: [["R", 12], ["L", 25], ["R", 33]], letters: "★SUNLIGHT", arrows: "URULDRURD",
  },
  {
    watch: { h: 10, m: 20 }, bars: "631847", fake: "38",
    ports: [["PERTH", 222, 214, 116, -32, -1], ["EDINBURGH", 112, 66, -3, 56, 1], ["ALEXANDRIA", 168, 128, 30, 31, 1], ["RIO", 104, 190, -43, -23, 1], ["LISBON", 98, 104, -9, 38.7, -1]],
    medals: [["L", 30], ["R", 8], ["L", 21]], letters: "★TREASURE", arrows: "RDLURULDR",
  },
  {
    watch: { h: 11, m: 15 }, bars: "461382", fake: "12",
    ports: [["OSAKA", 226, 134, 135.5, 34.7, 1], ["CAPE TOWN", 176, 200, 18.4, -34, -1], ["EDINBURGH", 112, 66, -3, 56, 1], ["AUCKLAND", 206, 240, 172, -37, -1], ["NASSAU", 70, 118, -77, 25, 1]],
    medals: [["R", 17], ["L", 6], ["R", 28]], letters: "★SNOWBALL", arrows: "DRULDLURL",
  },
];

/** 주머니 시계가 멈춘 시간 = 책상 서랍 번호판 */
export let WATCH = VERSIONS[0].watch;
const drawerCode = () => `${String(WATCH.h).padStart(2, "0")}${String(WATCH.m).padStart(2, "0")}`; // "0745"

/** 금덩이 더미: 번호와 진짜 여부 (가짜는 긁힌 자리로 회색 납이 보인다) */
const goldBars = (bars: string, fake: string) => [...bars].map((n) => ({ n, real: !fake.includes(n) }));
export let GOLD_BARS = goldBars(VERSIONS[0].bars, VERSIONS[0].fake);
/** 경보 스위치 판 스위치 (1~8). 진짜 금덩이 번호만 켠다 */
export const SWITCH_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8"];
export const switchOn = () => GOLD_BARS.filter((b) => b.real).map((b) => b.n).sort(); // 2 3 5 8

/** 지구본의 금색 핀 (번호 순) → 도시 첫 글자 = 유리장 알파벳 자물쇠 */
export let PORTS = VERSIONS[0].ports;
const cabinetWord = () => PORTS.map(([name]) => name[0]).join(""); // "VAULT"

/** 유리장 속 메달 → 벽금고 다이얼 (금·은·동 순서) */
const medals = (code: ["R" | "L", number][]) =>
  [["금메달", "#e3b544"], ["은메달", "#c9ced6"], ["동메달", "#b8743a"]].map(([name, color], i) => ({ name, color, dir: code[i][0], n: code[i][1] }));
export let MEDALS = medals(VERSIONS[0].medals);
export const SAFE_MAX = 40;
const safeCode = (): ["R" | "L", number][] => MEDALS.map((m) => [m.dir, m.n]);

/**
 * 지나온 아홉 방의 사진. 보랏빛 손전등으로 비추면 뒷면에
 * 로마 숫자(방 순서) · 글자 · 화살표가 떠오른다.
 * 첫 방(서재)은 글자 대신 ★.
 */
const ROOMS = [
  { id: "library", name: "서재", num: "Ⅰ", emoji: "📚", bg: "#6a4426", desc: "책이 빼곡한 서재. 벽난로 위 낡은 시계가 보인다." },
  { id: "greenhouse", name: "온실", num: "Ⅱ", emoji: "🌿", bg: "#3d7a4a", desc: "햇살 가득한 유리 온실. 화분들이 줄지어 있다." },
  { id: "observatory", name: "천문대", num: "Ⅲ", emoji: "🔭", bg: "#1e2a5a", desc: "둥근 지붕 아래 커다란 망원경이 하늘을 겨눈다." },
  { id: "musicroom", name: "음악실", num: "Ⅳ", emoji: "🎹", bg: "#6a222a", desc: "붉은 벽지의 음악실. 피아노와 오르골이 보인다." },
  { id: "clocktower", name: "시계탑", num: "Ⅴ", emoji: "🕰️", bg: "#5b5048", desc: "거대한 시계 숫자판과 맞물린 톱니바퀴들." },
  { id: "theater", name: "인형극장", num: "Ⅵ", emoji: "🎭", bg: "#5a1a26", desc: "빨간 커튼이 걸린 작은 지하 인형극장." },
  { id: "atelier", name: "화가 작업실", num: "Ⅶ", emoji: "🎨", bg: "#8a6a4a", desc: "그림 받침대와 물감이 흩어진 화가의 작업실." },
  { id: "alchemy", name: "마법 실험실", num: "Ⅷ", emoji: "⚗️", bg: "#2a4a32", desc: "초록 연기가 피어오르는 유리병들." },
  { id: "cabin", name: "선장실", num: "Ⅸ", emoji: "⚓", bg: "#24405a", desc: "둥근 창 너머로 파도가 보이는 선장실." },
];
const photos = (letters: string, arrows: string) => ROOMS.map((r, i) => ({ ...r, letter: [...letters][i], arrow: arrows[i] }));
export let PHOTOS = photos(VERSIONS[0].letters, VERSIONS[0].arrows);
/** 벽마다 걸린 사진 (왼쪽부터). 순서가 뒤섞여 있다 */
export const PHOTO_WALLS: Record<"east" | "south" | "west", string[]> = {
  east: ["clocktower", "library", "alchemy"],
  south: ["cabin", "greenhouse", "atelier"],
  west: ["musicroom", "theater", "observatory"],
};

/** 지구본 받침 방향 자물쇠 = 사진 뒷면 화살표를 Ⅰ~Ⅸ 순서로 */
const globeCode = () => PHOTOS.map((p) => p.arrow).join(""); // "URULDRURD"

/** 옛날 전화기 다이얼의 글자 */
export const PHONE: Record<string, string> = {
  "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ",
};
const toPhone = (c: string) => Object.keys(PHONE).find((d) => PHONE[d].includes(c))!;
/** 사진 Ⅱ~Ⅸ 의 글자 = SUNLIGHT → 전화 숫자 = 비밀 벽 8자리 다이얼 */
const finalWord = () => PHOTOS.slice(1).map((p) => p.letter).join(""); // "SUNLIGHT"
const finalCode = () => [...finalWord()].map(toPhone).join(""); // "78654448"

const ARROW: Record<string, string> = { U: "↑", D: "↓", L: "←", R: "→" };

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

/** 금색 띠를 두른 초록 벽지와 대리석 바닥 */
const LOOK: Look = { light: "#fff0c4", lightPower: 0.46, edge: "#0a1a10", edgePower: 0.42, tagBg: "#0a1410", tagFg: "#f6ecd0", tagY: 34 };
const GREEN = "#3f8f68";
const WALNUT = "#8c5230";
const GOLD = "#e4b64e";
const STEEL = "#8f99a8";
const MARBLE = "#efe8d8";

function wall(label: string, inner: string) {
  const paperFill = pattern("vtDamask", 100, 88, `<rect width="100" height="88" fill="${GREEN}"/><rect width="50" height="88" fill="${tone(GREEN, 0.07)}"/><path d="M0 0V88M50 0V88" stroke="#f0d48a" stroke-width="1.6" opacity=".6"/>${[[25, 30], [75, 74], [75, -14]].map(([x, y]) => `<g transform="translate(${x} ${y})" fill="#f0d48a" opacity=".62"><path d="M0 -19Q6 -10 0 -3Q-6 -10 0 -19Z"/><path d="M0 -1Q-15 -12 -14 2Q-12 10 -3 5ZM0 -1Q15 -12 14 2Q12 10 3 5Z"/><path d="M0 3Q5 11 0 20Q-5 11 0 3Z"/><circle cx="-9" cy="13" r="2"/><circle cx="9" cy="13" r="2"/></g>`).join("")}`);
  return svg(`${sceneDefs("vt", LOOK)}
    <rect width="800" height="302" fill="${paperFill}"/><rect width="800" height="302" fill="${vg("#fff2c4", "#0c2a18")}" opacity=".15"/>
    ${moulding(0, 22, WALNUT)}<rect y="22" width="800" height="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1"/>
    ${panelling(300, 102, WALNUT)}<rect y="293" width="800" height="5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width=".9"/>
    ${tiles(402, "#f7f1e4", "#c3a67c", 6, 8, 0.07, "#8a7450")}
    ${objects("vt", inner)}${finish("vt", label, LOOK)}`);
}

/** 벽에 걸린 사진 액자 하나 */
function photoFrame(s: GameState, id: string, x: number, y: number, w = 96, h = 80) {
  const p = PHOTOS.find((q) => q.id === id)!;
  const seen = !!s.flags[`uv_${id}`];
  const cx = x + w / 2;
  return `<g data-hotspot="photo" data-room="${id}">
    <rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" fill="${dg(tone(p.bg, 0.42), tone(p.bg, 0.1))}"/>
    <text x="${cx}" y="${y + h * 0.6}" font-size="${h * 0.44}" text-anchor="middle">${p.emoji}</text>
    <path d="M${x + 8} ${y + 8}H${x + w * 0.5}L${x + w * 0.24} ${y + h - 8}H${x + 8}Z" fill="#fff" opacity=".12"/>
    ${frame(x + 7, y + 7, w - 14, h - 14, 8, GOLD)}
    <rect x="${x + 5}" y="${y + h - 7}" width="${w - 10}" height="19" rx="3" fill="${vg("#fff3cc", "#e6c878")}" stroke="#5a3e12" stroke-width="1.4"/>
    <text x="${cx}" y="${y + h + 7.5}" font-size="13" font-weight="bold" text-anchor="middle" fill="#3a2408">${p.name}</text>
    ${seen ? `<circle cx="${x + w - 5}" cy="${y + 5}" r="13" fill="${ball("#8a4ae0")}" stroke="#f0e2ff" stroke-width="2.2"/><text x="${x + w - 5}" y="${y + 10}" font-size="14" font-weight="bold" text-anchor="middle" fill="#fff">${p.num}</text>` : ""}
  </g>`;
}

/** 주머니 시계 숫자판 */
function watchFace(cx: number, cy: number, r: number) {
  const nums = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2;
    return `<text x="${(cx + Math.cos(a) * r * 0.76).toFixed(1)}" y="${(cy + Math.sin(a) * r * 0.76 + r * 0.08).toFixed(1)}" font-size="${r * 0.22}" font-weight="bold" text-anchor="middle" fill="#2a1a0a">${i + 1}</text>`;
  }).join("");
  const hand = (deg: number, len: number, w: number) => `<path d="M${cx - w * 0.6} ${cy + r * 0.14}L${cx - w} ${cy - len * 0.6}L${cx} ${cy - len}L${cx + w} ${cy - len * 0.6}L${cx + w * 0.6} ${cy + r * 0.14}Z" fill="#1a1410" transform="rotate(${deg} ${cx} ${cy})"/>`;
  return `<circle cx="${cx}" cy="${cy - r - 26}" r="13" fill="none" stroke="#5a3e12" stroke-width="9"/><circle cx="${cx}" cy="${cy - r - 26}" r="13" fill="none" stroke="${GOLD}" stroke-width="5"/><rect x="${cx - 9}" y="${cy - r - 20}" width="18" height="14" rx="3" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 11}" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${vg("#fffdf4", "#efe4c6")}" stroke="#3a240c" stroke-width="2"/>${Array.from({ length: 60 }, (_, i) => `<path d="M${cx} ${cy - r * 0.96}v${r * (i % 5 ? 0.04 : 0.08)}" stroke="#3a2a14" stroke-width="${i % 5 ? 1.2 : 2.8}" transform="rotate(${i * 6} ${cx} ${cy})"/>`).join("")}${nums}
    ${hand(((WATCH.h % 12) / 12 + WATCH.m / 720) * 360, r * 0.5, r * 0.06)}${hand((WATCH.m / 60) * 360, r * 0.66, r * 0.04)}${knob(cx, cy, r * 0.075)}
    <path d="M${cx - r * 0.8} ${cy - r * 0.2}Q${cx - r * 0.62} ${cy - r * 0.72} ${cx - r * 0.1} ${cy - r * 0.86}" fill="none" stroke="#fff" stroke-width="${r * 0.06}" stroke-linecap="round" opacity=".8"/>`;
}

/** 금덩이 하나 (사다리꼴) */
function goldBar(x: number, y: number, n: string, real: boolean, big = 1) {
  const w = 70 * big, h = 30 * big;
  return `<path d="M${x} ${y + h}H${x + w}L${x + w - 10 * big} ${y}H${x + 10 * big}Z" fill="${vg("#fff0b0", "#f2c64e", "#c98a1e")}" stroke="#6a4208" stroke-width="2.2" stroke-linejoin="round"/><path d="M${x + 14 * big} ${y + 4 * big}H${x + w - 14 * big}" stroke="#fffbe6" stroke-width="${2.4 * big}" stroke-linecap="round"/><path d="M${x + 5 * big} ${y + h - 4 * big}L${x + 13 * big} ${y + 6 * big}" stroke="#fff6cc" stroke-width="${2 * big}" stroke-linecap="round" opacity=".8"/>
    <text x="${x + w / 2 - (real ? 0 : 9 * big)}" y="${y + h * 0.79}" font-size="${20 * big}" text-anchor="middle" fill="#5a3206" font-weight="bold">${n}</text>
    ${real ? "" : `<path d="M${x + w - 28 * big} ${y + 6 * big}l${15 * big} ${2 * big}l${-5 * big} ${6 * big}l${11 * big} ${4 * big}l${-14 * big} ${6 * big}l${-9 * big} ${-3 * big}l${4 * big} ${-6 * big}Z" fill="${vg("#b4bcc8", "#6c7484")}" stroke="#2e3440" stroke-width="1.6" stroke-linejoin="round"/>`}`;
}

/** 금덩이 여섯 개 (아래 왼쪽부터) */
const goldStack = (at: [number, number][], big = 1) => GOLD_BARS.map((b, i) => goldBar(...at[i], b.n, b.real, big)).join("");

/** 전화기 다이얼 원판 */
function phoneDialSvg(cx: number, cy: number, r: number) {
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
  const holes = digits
    .map((d, i) => {
      const a = (-60 - i * 30) * (Math.PI / 180);
      const hx = +(cx + Math.cos(a) * r * 0.7).toFixed(1), hy = +(cy - Math.sin(a) * r * 0.7).toFixed(1);
      return `<circle cx="${hx}" cy="${hy}" r="${r * 0.174}" fill="#fff8e6" stroke="#0c0e12" stroke-width="2.4"/>
        <text x="${hx}" y="${hy + r * (PHONE[d] ? 0.01 : 0.055)}" font-size="${r * 0.16}" text-anchor="middle" fill="#111" font-weight="bold">${d}</text>
        <text x="${hx}" y="${hy + r * 0.105}" font-size="${r * ((PHONE[d] ?? "").length > 3 ? 0.08 : 0.095)}" text-anchor="middle" fill="#b02020" font-weight="bold">${PHONE[d] ?? ""}</text>`;
    })
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${dg("#4a505c", "#171a20")}" stroke="${GOLD}" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="none" stroke="#5a3e12" stroke-width="1.4"/>${holes}
    <circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="${dg("#fff3cc", "#e0be6a")}" stroke="#5a3e12" stroke-width="2.4"/><text x="${cx}" y="${cy + r * 0.05}" font-size="${r * 0.15}" font-weight="bold" text-anchor="middle" fill="#3a2a10">H 저택</text>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  const petal = (x: number, y: number, c: string, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 4V20" stroke="#2f7a34" stroke-width="2.6"/>${[0, 72, 144, 216, 288].map((d) => `<ellipse cy="-6" rx="4.2" ry="6" fill="${c}" stroke="${tone(c, -0.5)}" stroke-width="1" transform="rotate(${d})"/>`).join("")}<circle r="3.6" fill="#ffd84e" stroke="#8a5a0c" stroke-width="1"/></g>`;
  const gate = (x: number, flip = 1) => `<g transform="translate(${x} 0) scale(${flip} 1)">${bevel(12, 92, 74, 92, GOLD, 7, true, null)}${bevel(12, 202, 74, 180, GOLD, 7, true, null)}<path d="M22 226Q49 206 76 226Q62 238 49 236Q36 238 22 226ZM22 358Q49 378 76 358Q62 346 49 348Q36 346 22 358Z" fill="${tone(GOLD, 0.34)}" stroke="#7a5212" stroke-width="1.4"/><path d="M49 250L62 292L49 334L36 292Z" fill="${tone(GOLD, 0.3)}" stroke="#7a5212" stroke-width="1.4"/></g>`;
  // 비밀 벽: 닫힘 → 열쇠 꽂음(다이얼 드러남) → 열림(정원 햇살)
  const secret = f.wallOpen
    ? `<rect x="300" y="70" width="200" height="332" fill="${vg("#9fdcff", "#e2f6ff", "#fffbe0")}"/>
       ${glow(400, 156, 150, "#fff3b0", 1)}<circle cx="400" cy="156" r="30" fill="#fffbe0" stroke="#ffe27a" stroke-width="4"/>${Array.from({ length: 12 }, (_, i) => `<path d="M400 114L405 92L395 92Z" fill="#ffe27a" transform="rotate(${i * 30} 400 156)"/>`).join("")}
       <path d="M300 306Q350 276 410 300T500 292V402H300Z" fill="#a8dc7a"/><path d="M300 336Q380 306 500 330V402H300Z" fill="#74c05a"/><path d="M372 402Q388 356 396 326H412Q424 360 446 402Z" fill="#f0dcae" stroke="#c9a86a" stroke-width="1.6"/>
       <circle cx="332" cy="300" r="20" fill="${ball("#5fae4a")}"/><circle cx="352" cy="292" r="16" fill="${ball("#74c05a")}"/><circle cx="470" cy="292" r="22" fill="${ball("#5fae4a")}"/>
       ${petal(328, 350, "#ff7a9a", 1.2)}${petal(356, 374, "#ffffff", 1.1)}${petal(470, 352, "#ff9a4a", 1.2)}${petal(446, 336, "#c48aff", 1)}${petal(486, 380, "#ff7a9a", 1.1)}
       ${[1, -1].map((d) => `<path d="M${d > 0 ? 300 : 500} 70L${d > 0 ? 264 : 536} 58V416L${d > 0 ? 300 : 500} 402Z" fill="${hg("#c98f2a", "#f6dc98", "#d9a83c")}" stroke="#5a3e12" stroke-width="2.4"/>`).join("")}`
    : `<rect x="300" y="70" width="200" height="332" fill="${dg("#f9e2a0", "#e0ae46", "#b9822a")}" stroke="#5a3e12" stroke-width="2.6"/>${gate(302)}${gate(498, -1)}
       <path d="M400 70V402" stroke="#5a3e12" stroke-width="2.6"/><path d="M402.5 72V402" stroke="#fff3c4" stroke-width="1.4" opacity=".7"/>
       <circle cx="400" cy="154" r="50" fill="${vg("#fbe9b0", "#d9a83c", "#9a6a1e")}" stroke="#5a3e12" stroke-width="3"/><circle cx="400" cy="154" r="40" fill="${dg("#2f7a58", "#1c5038")}" stroke="#5a3e12" stroke-width="2.4"/>${Array.from({ length: 16 }, (_, i) => `<circle cx="400" cy="109" r="2.6" fill="#fff6d0" stroke="#7a5212" stroke-width=".9" transform="rotate(${i * 22.5} 400 154)"/>`).join("")}
       <text x="400" y="173" font-size="54" text-anchor="middle" fill="#ffe28a" font-family="serif" font-weight="bold">H</text>
       ${f.wallKeyed
         ? `<rect x="314" y="222" width="172" height="52" rx="7" fill="${metalV("#a5adbd")}" stroke="#20242c" stroke-width="2.4"/><rect x="320" y="229" width="160" height="38" rx="3" fill="#20242c"/>
            ${Array.from({ length: 8 }, (_, i) => `<rect x="${323 + i * 19.5}" y="232" width="17.5" height="32" rx="2.5" fill="${vg("#d9c898", "#fffaea", "#d0bd8a")}"/><text x="${331.8 + i * 19.5}" y="255" font-size="20" font-weight="bold" text-anchor="middle" fill="#2b1c10">0</text>`).join("")}
            ${glow(400, 312, 40, "#fff0b0", 0.8)}<rect x="395" y="288" width="10" height="20" fill="${metalV("#ffd76a")}" stroke="#5a3e12" stroke-width="1.6"/><circle cx="400" cy="318" r="11" fill="none" stroke="#5a3e12" stroke-width="9"/><circle cx="400" cy="318" r="11" fill="none" stroke="#ffd76a" stroke-width="5.5"/>`
         : `<rect x="346" y="226" width="108" height="44" rx="6" fill="${metalV(tone(GOLD, 0.12))}" stroke="#5a3e12" stroke-width="2.2"/><path d="M356 236H444M356 260H444" stroke="#7a5212" stroke-width="1.6" opacity=".7"/>${[354, 446].map((x) => `<circle cx="${x}" cy="248" r="3" fill="#fff6d0" stroke="#5a3e12" stroke-width="1"/>`).join("")}<path d="M400 238l3 7l7 1l-5 5l1 7l-6 -3.5l-6 3.5l1 -7l-5 -5l7 -1Z" fill="#fff3c4" stroke="#7a5212" stroke-width="1.2"/>
            <path d="M384 294Q400 280 416 294V322Q400 338 384 322Z" fill="${metal(tone(GOLD, 0.1))}" stroke="#5a3e12" stroke-width="2.2"/><circle cx="400" cy="302" r="6.5" fill="#1a1008"/><path d="M397 304H403L406 321H394Z" fill="#1a1008"/>`}`;
  const drawer = f.drawerOpen
    ? `<path d="M150 322H240L254 350H136Z" fill="${vg("#1c0e06", "#5e3a20")}" stroke="#2a1408" stroke-width="2"/>
       ${paper(206, 330, 30, 18)}${scribble(210, 335, 22, 3, 5)}
       ${f.flashTaken ? "" : `${glow(178, 338, 36, "#fff0b0", 0.9)}<rect x="152" y="333" width="38" height="12" rx="4" fill="${metalV("#ffd76a")}" stroke="#5a3e12" stroke-width="1.6"/><path d="M188 332L200 328V350L188 346Z" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.6"/><path d="M200 329V349" stroke="#fffbe0" stroke-width="3"/><rect x="166" y="331" width="8" height="4" rx="1.5" fill="#d8443a" stroke="#5a1410" stroke-width="1"/>`}
       ${wood(130, 348, 130, 30, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}${knob(195, 363, 5)}`
    : `${bevel(142, 320, 106, 42, tone(WALNUT, 0.08), 5)}
       <rect x="162" y="327" width="66" height="28" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>${[0, 1, 2, 3].map((i) => `<rect x="${166 + i * 15}" y="331" width="13" height="20" rx="2" fill="#20242c"/><text x="${172.5 + i * 15}" y="346.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#ffe28a">0</text>`).join("")}`;
  const globeDrawer = f.globeOpen
    ? `<path d="M582 334H658L672 358H568Z" fill="${vg("#5e1a18", "#a83a34")}" stroke="#2a1408" stroke-width="2"/>
       ${f.keyTaken ? "" : `${glow(620, 346, 46, "#fff0b0", 1)}<circle cx="602" cy="346" r="8" fill="none" stroke="#5a3e12" stroke-width="7.5"/><path d="M610 346H640M632 346v8M639 346v7" stroke="#5a3e12" stroke-width="7"/><circle cx="602" cy="346" r="8" fill="none" stroke="#ffd76a" stroke-width="4.5"/><path d="M610 346H640M632 346v7M639 346v6" stroke="#ffd76a" stroke-width="4"/>`}
       ${wood(562, 356, 116, 26, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}`
    : `${bevel(578, 326, 84, 46, tone(WALNUT, 0.08), 5)}<circle cx="620" cy="349" r="17" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><circle cx="620" cy="349" r="12" fill="#fff6dc" stroke="#5a3e12" stroke-width="1.2"/>${[0, 90, 180, 270].map((d) => `<path d="M620 339l4 6h-8Z" fill="#a0281e" transform="rotate(${d} 620 349)"/>`).join("")}${knob(620, 349, 3)}`;
  return wall("북쪽 · 비밀 벽", `
    ${ground(400, 402, 130)}
    <g data-hotspot="secretWall">${secret}<path d="M288 402V62Q288 54 296 54H504Q512 54 512 62V402H500V70H300V402Z" fill="${vg(tone(WALNUT, 0.3), WALNUT, tone(WALNUT, -0.2))}" stroke="#2a1408" stroke-width="2.2"/></g>
    ${ground(160, 402, 138)}
    ${wood(46, 310, 228, 90, WALNUT, { r: 2 })}${bevel(56, 320, 76, 72, WALNUT, 6)}${bevel(256, 320, 10, 72, WALNUT, 3)}${knob(122, 356, 4)}
    <path d="M52 284H268L284 300H36Z" fill="${vg(tone(WALNUT, 0.12), tone(WALNUT, 0.32))}" stroke="#2a1408" stroke-width="1.8"/><path d="M66 286H254L266 298H54Z" fill="${vg("#2f7a58", "#3f9a70")}" stroke="#1c4a34" stroke-width="1.2"/>${wood(34, 299, 252, 14, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="lamp">
      ${glow(80, 266, 76, "#fff0b0", 0.85)}<path d="M62 298Q62 288 80 287Q98 288 98 298Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><rect x="77" y="250" width="6" height="40" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.2"/>
      <path d="M50 262Q54 230 80 230Q106 230 110 262Z" fill="${vg("#5fc48c", "#1f7a4a")}" stroke="#0e3a22" stroke-width="2.2"/><path d="M60 254Q64 238 78 236" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/><rect x="48" y="259" width="64" height="6" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/><ellipse cx="80" cy="266" rx="22" ry="4.5" fill="#fffbe0"/>
    </g>
    <g data-hotspot="watch">
      <path d="M130 268Q144 254 152 266Q158 280 168 296" stroke="#5a3e12" stroke-width="4" fill="none"/><path d="M130 268Q144 254 152 266Q158 280 168 296" stroke="${GOLD}" stroke-width="2.2" stroke-dasharray="3 2" fill="none"/><circle cx="130" cy="268" r="4.5" fill="none" stroke="${GOLD}" stroke-width="3"/>
      <circle cx="130" cy="288" r="18" fill="${vg("#f6dc98", "#c9933c", "#7a5018")}" stroke="#3a240c" stroke-width="2"/><circle cx="130" cy="288" r="13.5" fill="#fffdf4" stroke="#3a240c" stroke-width="1.2"/>${Array.from({ length: 12 }, (_, i) => `<path d="M130 276v2.6" stroke="#3a2a14" stroke-width="${i % 3 ? 0.9 : 1.8}" transform="rotate(${i * 30} 130 288)"/>`).join("")}<path d="M130 288V281" stroke="#1a1410" stroke-width="2.2" stroke-linecap="round" transform="rotate(${((WATCH.h % 12) / 12 + WATCH.m / 720) * 360} 130 288)"/><path d="M130 288V278.5" stroke="#1a1410" stroke-width="1.5" stroke-linecap="round" transform="rotate(${WATCH.m * 6} 130 288)"/>
    </g>
    <g data-hotspot="phone">
      <path d="M170 296Q172 274 184 268H216Q228 274 230 296Z" fill="${vg("#5a616e", "#20242c")}" stroke="#0c0e12" stroke-width="2"/><path d="M160 262Q160 250 174 250H226Q240 250 240 262Q240 270 230 270H222L218 262H182L178 270H170Q160 270 160 262Z" fill="${vg("#6a7280", "#20242c")}" stroke="#0c0e12" stroke-width="2"/><path d="M168 255H232" stroke="#fff" stroke-width="2" opacity=".4" stroke-linecap="round"/>
      ${f.phoneFixed ? `<circle cx="200" cy="282" r="12.5" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>${Array.from({ length: 10 }, (_, i) => `<circle cx="200" cy="273.5" r="2" fill="#20242c" transform="rotate(${30 + i * 28} 200 282)"/>`).join("")}<circle cx="200" cy="282" r="3.6" fill="#fff6dc"/>` : `<circle cx="200" cy="282" r="12.5" fill="#0c0e12" stroke="#8f99a8" stroke-width="2" stroke-dasharray="4 2.6"/><circle cx="200" cy="282" r="3" fill="#8f99a8"/>`}
    </g>
    <g data-hotspot="letter"><g transform="rotate(-5 258 290)">
      <rect x="240" y="280" width="36" height="21" fill="#000" opacity=".25"/><rect x="239" y="278" width="36" height="21" rx="1.5" fill="${dg("#fffaea", "#ecdfb8")}" stroke="#7a5a2a" stroke-width="1.6"/><path d="M239 278L257 291L275 278" fill="none" stroke="#7a5a2a" stroke-width="1.5"/><circle cx="257" cy="290" r="4.6" fill="${ball("#d8383a")}" stroke="#5a1014" stroke-width="1.2"/></g>
    </g>
    ${ground(620, 402, 66)}
    <g data-hotspot="globe">
      <path d="M612 282H628L632 300H608Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><path d="M592 300Q594 292 620 291Q646 292 648 300Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/>
      <path d="M662 176A64 64 0 1 1 578 274" fill="none" stroke="#5a3e12" stroke-width="10" stroke-linecap="round"/><path d="M662 176A64 64 0 1 1 578 274" fill="none" stroke="${GOLD}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="620" cy="225" r="55" fill="${ball("#3f9ad8")}" stroke="#123a5c" stroke-width="2.4"/><clipPath id="vtGlobe"><circle cx="620" cy="225" r="54"/></clipPath>
      <g clip-path="url(#vtGlobe)"><g fill="none" stroke="#d6f0ff" stroke-width="1" opacity=".5"><path d="M566 225H674M572 198H668M572 252H668"/><ellipse cx="620" cy="225" rx="24" ry="55"/></g>
        <path d="M578 190Q592 170 614 178Q632 186 628 202Q616 214 612 230Q600 236 594 222Q580 212 578 190Z" fill="#7cc46a" stroke="#2f6a34" stroke-width="1.6"/><path d="M596 236Q612 232 616 246Q612 264 602 276Q592 262 596 236Z" fill="#7cc46a" stroke="#2f6a34" stroke-width="1.6"/><path d="M640 186Q662 180 676 196V224Q660 232 652 220Q638 210 640 186Z" fill="#a8cc6a" stroke="#4a6a24" stroke-width="1.6"/><path d="M644 238Q662 232 668 246Q660 260 648 256Q640 248 644 238Z" fill="#e6c878" stroke="#8a6a2a" stroke-width="1.6"/></g>
      <path d="M580 206Q588 184 608 178" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
      ${[[600, 200], [614, 192], [654, 250], [603, 256], [658, 206]].map(([x, y]) => `<path d="M${x} ${y}V${y - 8}" stroke="#5a3e12" stroke-width="2"/>${knob(x, y - 10, 4.8, "#ffd24e")}`).join("")}${knob(663, 175, 5)}${knob(577, 275, 5)}
    </g>
    <g data-hotspot="globeDrawer">
      ${wood(572, 312, 96, 88, WALNUT, { r: 2 })}${wood(562, 299, 116, 15, tone(WALNUT, 0.08), { r: 3, gloss: 0.5 })}${wood(566, 390, 108, 11, tone(WALNUT, -0.06), { r: 2 })}
      ${globeDrawer}
    </g>
    <g data-hotspot="cctv">
      <path d="M757 28V52L742 62" fill="none" stroke="#20242c" stroke-width="9"/><path d="M757 28V52L742 62" fill="none" stroke="#a5adbd" stroke-width="5"/>
      <g transform="rotate(18 740 72)"><rect x="710" y="58" width="60" height="27" rx="5" fill="${vg("#ffffff", "#c2c8d4")}" stroke="#20242c" stroke-width="2.2"/><path d="M702 60H714V83H702Z" fill="#20242c"/><circle cx="706" cy="71.5" r="6" fill="${ball("#5f9ad8")}" stroke="#0c0e12" stroke-width="1.6"/><rect x="738" y="66" width="24" height="5" rx="2" fill="#a5adbd"/></g>${glow(752, 88, 14, "#ff5a4a", 0.9)}<circle cx="752" cy="85" r="3.6" fill="#ff3a2a" stroke="#5a0e0a" stroke-width="1"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.east;
  const medals = MEDALS.map((m, i) => { const x = 350 + i * 50; return `<path d="M${x - 11} 100H${x + 11}L${x + 5} 122H${x - 5}Z" fill="${hg("#a8262c", "#f0585a", "#a8262c")}" stroke="#4a0e12" stroke-width="1.4"/><path d="M${x} 100V122" stroke="#fff6dc" stroke-width="3"/><circle cx="${x}" cy="136" r="17" fill="${metalV(m.color)}" stroke="${tone(m.color, -0.66)}" stroke-width="2"/><circle cx="${x}" cy="136" r="12" fill="none" stroke="${tone(m.color, -0.45)}" stroke-width="1.4"/><path d="M${x} 128l2.4 5l5.4 .6l-4 3.8l1 5.4l-4.8 -2.7l-4.8 2.7l1 -5.4l-4 -3.8l5.4 -.6Z" fill="${tone(m.color, 0.55)}" stroke="${tone(m.color, -0.55)}" stroke-width="1"/>`; }).join("");
  const lens = f.filterTaken ? "" : `${glow(400, 222, 50, "#d0a0ff", 0.95)}<path d="M384 250H416L410 240H390Z" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/><circle cx="400" cy="221" r="22" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/><circle cx="400" cy="221" r="16.5" fill="${ball("#a05af0")}" stroke="#3a1470" stroke-width="1.6"/><path d="M389 216Q392 208 401 207" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>`;
  const door = f.cabinetOpen
    ? `<path d="M310 84L250 68V410L310 392Z" fill="#dff4fa" fill-opacity=".4" stroke="#5a3e12" stroke-width="10"/><path d="M310 84L250 68V410L310 392Z" fill="none" stroke="${GOLD}" stroke-width="6"/><path d="M262 100L296 112V200L262 260Z" fill="#fff" opacity=".35"/>`
    : `<rect x="318" y="88" width="164" height="300" fill="#dff4fa" opacity=".14"/><path d="M330 92H372L326 220V120ZM396 92H410L326 330V290Z" fill="#fff" opacity=".2"/>
       <rect x="352" y="243" width="96" height="36" rx="6" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${357 + i * 17.5}" y="248" width="15.5" height="26" rx="2" fill="${vg("#d9c898", "#fffaea", "#d0bd8a")}" stroke="#5a3e12" stroke-width="1"/><text x="${364.8 + i * 17.5}" y="266.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#6a4a1a">${"ABCDE"[i]}</text>`).join("")}`;
  const coin = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="6" fill="${metalV("#ffd24e")}" stroke="#7a4e0c" stroke-width="1.5"/><ellipse cx="${x}" cy="${y - 1}" rx="7.5" ry="2.8" fill="none" stroke="#a5741a" stroke-width="1.1"/>`;
  return wall("동쪽 · 유리장", `
    ${photoFrame(s, a, 40, 70)}
    ${photoFrame(s, b, 156, 70)}
    ${photoFrame(s, c, 98, 180)}
    <g data-hotspot="coins">
      ${ground(145, 402, 108)}
      ${wood(60, 334, 170, 66, WALNUT, { r: 3 })}${[74, 204].map((x) => `<rect x="${x}" y="334" width="12" height="66" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.4"/>`).join("")}<rect x="129" y="334" width="32" height="26" rx="4" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1.8"/><circle cx="145" cy="343" r="3.6" fill="#1a1008"/><path d="M143.5 344h3l1.5 8h-6Z" fill="#1a1008"/>
      ${glow(145, 318, 96, "#ffe28a", 0.6)}<path d="M66 334Q80 312 145 308Q210 312 224 334Z" fill="#c98a1e"/>${[[82, 330], [108, 330], [134, 330], [160, 330], [186, 330], [208, 330], [94, 323], [120, 322], [146, 321], [172, 322], [196, 324], [108, 315], [134, 313], [160, 313], [184, 316], [146, 305]].map(([x, y]) => coin(x, y)).join("")}${wood(56, 330, 178, 11, tone(WALNUT, 0.1), { r: 3, gloss: 0.5 })}
    </g>
    <g data-hotspot="cabinet">
      ${ground(400, 402, 122)}${wood(304, 80, 192, 320, WALNUT, { dir: "v", r: 3 })}<path d="M292 66H508L498 84H302Z" fill="${vg(tone(WALNUT, 0.36), WALNUT, tone(WALNUT, -0.26))}" stroke="#2a1408" stroke-width="2"/>
      <rect x="318" y="88" width="164" height="300" fill="${vg("#a8323c", "#7a1c28")}" stroke="${GOLD}" stroke-width="4"/><rect x="318" y="88" width="164" height="12" fill="#000" opacity=".25"/>
      ${[158, 254].map((y) => `<rect x="320" y="${y + 6}" width="160" height="7" fill="#000" opacity=".25"/><rect x="320" y="${y}" width="160" height="7" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="1"/>`).join("")}
      ${medals}${lens}
      ${glow(400, 326, 60, "#ffe9a8", 0.6)}<path d="M352 372Q354 350 376 348H424Q446 350 448 372Z" fill="${vg("#c0509a", "#7a2460")}" stroke="#3a0e2c" stroke-width="2"/><path d="M364 350L356 312L378 330L400 300L422 330L444 312L436 350Z" fill="${vg("#fff0b0", "#f2c64e", "#c98a1e")}" stroke="#6a4208" stroke-width="2.2" stroke-linejoin="round"/><rect x="363" y="342" width="74" height="10" rx="3" fill="${metalV("#ffd24e")}" stroke="#6a4208" stroke-width="1.6"/>${[[356, 310, "#e04a5a"], [400, 298, "#4fb0f0"], [444, 310, "#e04a5a"]].map(([x, y, k]) => knob(x as number, y as number, 5, k as string)).join("")}${[[380, "#4fdc8c"], [400, "#e04a5a"], [420, "#4fdc8c"]].map(([x, k]) => `<circle cx="${x}" cy="347" r="3" fill="${k}" stroke="#3a240c" stroke-width=".9"/>`).join("")}
      ${door}
    </g>
    <g data-hotspot="goldBars">
      ${ground(666, 402, 126)}${wood(540, 392, 252, 10, tone(WALNUT, 0.06), { r: 2, gloss: 0.5 })}
      ${goldStack([[557, 362], [631, 362], [705, 362], [594, 331], [668, 331], [631, 300]])}${[[640, 290], [776, 352], [566, 350]].map(([x, y]) => `<path d="M${x} ${y - 9}l2.4 6.6l6.6 2.4l-6.6 2.4l-2.4 6.6l-2.4 -6.6l-6.6 -2.4l6.6 -2.4Z" fill="#fffdf0" opacity=".95"/>`).join("")}
    </g>
  `);
}

function southScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.south;
  const ring = (n: number, d: number, draw: (x: number, y: number) => string) => Array.from({ length: n }, (_, i) => draw(+(400 + Math.cos((i / n) * Math.PI * 2) * d).toFixed(1), +(232 + Math.sin((i / n) * Math.PI * 2) * d).toFixed(1))).join("");
  const spokes = Array.from({ length: 6 }, (_, i) => `<g transform="rotate(${i * 60 + 30} 400 232)"><path d="M394 232V166H406V232Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="2"/><rect x="389" y="150" width="22" height="24" rx="9" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2.2"/></g>`).join("");
  const safe = f.safeOpen
    ? `<rect x="60" y="140" width="130" height="130" fill="${vg("#5e1a24", "#a83a44")}" stroke="#20242c" stroke-width="4"/><path d="M62 142H188L176 154H74Z" fill="#000" opacity=".35"/>
       ${f.phoneDialTaken ? "" : `${glow(125, 206, 62, "#fff0c0", 0.8)}<circle cx="125" cy="206" r="34" fill="${dg("#4a505c", "#171a20")}" stroke="${GOLD}" stroke-width="4"/>${Array.from({ length: 10 }, (_, i) => `<circle cx="125" cy="183" r="5.4" fill="#fff8e6" stroke="#0c0e12" stroke-width="1.2" transform="rotate(${30 + i * 28} 125 206)"/>`).join("")}<circle cx="125" cy="206" r="10" fill="#ffe9a8" stroke="#5a3e12" stroke-width="1.6"/>`}
       <path d="M60 138L16 152V266L60 272Z" fill="${hg(tone(STEEL, -0.24), tone(STEEL, 0.12))}" stroke="#20242c" stroke-width="2.6"/><circle cx="38" cy="207" r="9" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/>`
    : `<rect x="52" y="132" width="146" height="146" rx="5" fill="${metalV(tone(STEEL, -0.18))}" stroke="#20242c" stroke-width="2.4"/>${slab(60, 140, 130, 130, STEEL, { r: 4, gloss: 0.5 })}<rect x="69" y="149" width="112" height="112" rx="3" fill="none" stroke="#3a424e" stroke-width="2"/>
       ${f.knobOn
         ? `<circle cx="118" cy="205" r="37" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="2.2"/><circle cx="118" cy="205" r="30" fill="#262b34" stroke="#20242c" stroke-width="1.4"/>
            ${Array.from({ length: 40 }, (_, i) => `<path d="M118 177v${i % 5 ? 3 : 6.5}" stroke="#fff3d6" stroke-width="${i % 5 ? 0.9 : 1.9}" transform="rotate(${i * 9} 118 205)"/>`).join("")}<circle cx="118" cy="205" r="14" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.8"/><path d="M118 194v10" stroke="#e04a34" stroke-width="3.6" stroke-linecap="round"/><path d="M118 169l-4 -8h8Z" fill="#ffd24e" stroke="#5a3e12" stroke-width="1"/>`
         : `<circle cx="118" cy="205" r="30" fill="${vg("#5a616e", "#8f99a8")}" stroke="#20242c" stroke-width="1.8"/><circle cx="118" cy="205" r="14" fill="#14171c" stroke="#ffe28a" stroke-width="2.2" stroke-dasharray="5 3"/><rect x="114" y="201" width="8" height="8" rx="1.5" fill="#c2c8d4" stroke="#0c0e12" stroke-width="1"/>`}
       <path d="M172 188V222" stroke="#20242c" stroke-width="11" stroke-linecap="round"/><path d="M172 188V222" stroke="${GOLD}" stroke-width="6.5" stroke-linecap="round"/>${[162, 238].map((y) => `<rect x="55" y="${y}" width="12" height="20" rx="3" fill="${metal("#c2c8d4")}" stroke="#20242c" stroke-width="1.6"/>`).join("")}`;
  return wall("남쪽 · 금고문", `
    <g data-hotspot="wallSafe">${safe}</g>
    <g data-hotspot="bust">
      ${ground(125, 402, 56)}
      <path d="M94 332H156V392H94Z" fill="${hg(tone(MARBLE, -0.18), "#ffffff", MARBLE, tone(MARBLE, -0.26))}" stroke="#6a5e48" stroke-width="2"/><path d="M102 340v46M114 340v46M125 340v46M136 340v46M148 340v46" stroke="#b8a98a" stroke-width="2.4"/><rect x="86" y="321" width="78" height="12" rx="2" fill="${metalV(MARBLE)}" stroke="#6a5e48" stroke-width="1.8"/><rect x="88" y="391" width="74" height="10" rx="2" fill="${metalV(MARBLE)}" stroke="#6a5e48" stroke-width="1.8"/>
      <path d="M96 321Q98 302 116 300V292H134V300Q152 302 154 321Z" fill="${hg("#c98a1e", "#ffeaa0", "#e4b64e", "#a5741a")}" stroke="#5a3e12" stroke-width="2.2"/><path d="M116 301L125 312L134 301" fill="none" stroke="#7a5212" stroke-width="1.8"/>
      <path d="M108 276Q106 254 125 253Q144 254 142 276Q140 294 125 296Q110 294 108 276Z" fill="${ball("#f0c65a")}" stroke="#5a3e12" stroke-width="2.2"/><path d="M106 270Q104 246 126 246Q146 248 143 268Q136 258 124 260Q112 260 106 270Z" fill="${vg("#d9a02e", "#a5741a")}" stroke="#5a3e12" stroke-width="1.8"/><path d="M116 273h5M129 273h5M125 274v6" stroke="#6a4208" stroke-width="2.2" stroke-linecap="round"/><path d="M114 284Q120 280 125 283Q130 280 136 284" fill="none" stroke="#6a4208" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <g data-hotspot="vaultDoor">
      ${ground(400, 404, 168, 11)}
      <circle cx="404" cy="237" r="172" fill="#000" opacity=".25"/>
      <circle cx="400" cy="232" r="169" fill="${vg("#fbe9b0", "#d9a83c", "#8a5a18")}" stroke="#3a240c" stroke-width="3"/><circle cx="400" cy="232" r="157" fill="${dg("#c2cad6", "#7a8494", "#4a5260")}" stroke="#20242c" stroke-width="3"/>
      ${ring(16, 144, (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#20242c" opacity=".45"/>${knob(x, y - 1, 7.5, GOLD)}`)}
      <circle cx="400" cy="232" r="129" fill="${metalV("#a5afbf")}" stroke="#20242c" stroke-width="3"/><circle cx="400" cy="232" r="121" fill="${dg("#dfe5ee", "#97a1b0", "#667080")}" stroke="#3a424e" stroke-width="1.8"/>
      ${Array.from({ length: 72 }, (_, i) => `<path d="M400 113v${i % 6 ? 4 : 9}" stroke="#2e3642" stroke-width="${i % 6 ? 1.2 : 2.6}" transform="rotate(${i * 5} 400 232)"/>`).join("")}
      <circle cx="400" cy="232" r="98" fill="${vg("#7a8494", "#b4bcca")}" stroke="#20242c" stroke-width="2.6"/><circle cx="400" cy="232" r="90" fill="${dg("#b4bcca", "#6a7484")}" stroke="#3a424e" stroke-width="1.6"/><path d="M318 200A88 88 0 0 1 372 149" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      <circle cx="403" cy="238" r="66" fill="none" stroke="#000" stroke-width="13" opacity=".22"/><circle cx="400" cy="232" r="66" fill="none" stroke="#5a3e12" stroke-width="13"/><circle cx="400" cy="232" r="66" fill="none" stroke="${GOLD}" stroke-width="8.5"/><circle cx="400" cy="230" r="68" fill="none" stroke="#fff3c4" stroke-width="1.8" opacity=".8"/>${spokes}
      <circle cx="400" cy="232" r="29" fill="${vg("#fbe9b0", "#d9a83c", "#9a6a1e")}" stroke="#5a3e12" stroke-width="2.6"/><circle cx="400" cy="232" r="21" fill="${dg("#2f7a58", "#1c5038")}" stroke="#5a3e12" stroke-width="1.8"/>
      <text x="400" y="242" font-size="28" text-anchor="middle" fill="#ffe28a" font-family="serif" font-weight="bold">H</text>
      ${[176, 262].map((y) => `<rect x="562" y="${y}" width="24" height="42" rx="5" fill="${metal(STEEL)}" stroke="#20242c" stroke-width="2.2"/><path d="M563 ${y + 14}H585M563 ${y + 28}H585" stroke="#20242c" stroke-width="1.6"/>`).join("")}
    </g>
    ${photoFrame(s, a, 596, 70, 88, 76)}
    ${photoFrame(s, b, 698, 70, 88, 76)}
    ${photoFrame(s, c, 646, 180, 96, 76)}
  `);
}

function westScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.west;
  const toggles = SWITCH_LABELS.map((l, i) => {
    const x = 66 + (i % 4) * 33, y = 158 + Math.floor(i / 4) * 66;
    const on = f.alarmOff && switchOn().includes(l);
    return `<rect x="${x}" y="${y}" width="24" height="38" rx="5" fill="#14171c" stroke="#c2c8d4" stroke-width="1.8"/>
      <rect x="${x + 3.5}" y="${on ? y + 4 : y + 19}" width="17" height="15" rx="3" fill="${on ? vg("#b6ffc6", "#3fbe62") : vg("#ffffff", "#a5adbd")}" stroke="#14171c" stroke-width="1"/>
      <text x="${x + 12}" y="${y + 55}" font-size="16" font-weight="bold" text-anchor="middle" fill="#fff6dc">${l}</text>`;
  }).join("");
  const lasers = f.alarmOff
    ? ""
    : [[300, 200, 500, 260], [300, 260, 500, 200], [300, 320, 500, 300], [300, 300, 500, 340], [300, 370, 500, 370]]
        .map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ff4a3a" stroke-width="9" opacity=".3"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ff2a2a" stroke-width="3.6"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ffe0da" stroke-width="1.2"/>`)
        .join("");
  const post = (x: number) => `<rect x="${x - 7}" y="186" width="14" height="214" rx="3" fill="${metal("#5a616e")}" stroke="#0c0e12" stroke-width="2"/>${knob(x, 184, 8, GOLD)}<rect x="${x - 13}" y="392" width="26" height="10" rx="3" fill="#20242c"/>${[200, 260, 300, 320, 340, 370].map((y) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${f.alarmOff ? "#5a616e" : "#ff5a4a"}" stroke="#0c0e12" stroke-width="1.2"/>`).join("")}`;
  const VELVET = "#b8384a";
  return wall("서쪽 · 경보 장치", `
    <g data-hotspot="alarm">
      ${slab(52, 106, 152, 200, "#5a6474", { r: 8, line: 2.6, gloss: 0.5 })}<rect x="60" y="150" width="136" height="148" rx="5" fill="${vg("#262c36", "#3a424e")}" stroke="#14171c" stroke-width="1.6"/>${[[60, 114], [196, 114]].map(([x, y]) => knob(x, y, 3, "#c2c8d4")).join("")}
      <rect x="70" y="118" width="88" height="24" rx="3" fill="#fff6dc" stroke="#14171c" stroke-width="1.4"/><text x="114" y="135.5" font-size="15" font-weight="bold" text-anchor="middle" fill="#2a1a10">경보 장치</text>
      ${glow(180, 130, 28, f.alarmOff ? "#5af07a" : "#ff5a4a", 0.9)}<circle cx="180" cy="130" r="9" fill="${ball(f.alarmOff ? "#3fdc62" : "#ff3a2a")}" stroke="#14171c" stroke-width="2"/>
      ${toggles}
    </g>
    <g data-hotspot="pedestal">
      ${ground(400, 402, 122)}
      <path d="M350 300H450V390H350Z" fill="${hg(tone(MARBLE, -0.18), "#ffffff", MARBLE, tone(MARBLE, -0.26))}" stroke="#6a5e48" stroke-width="2.2"/><path d="M362 306v78M381 306v78M400 306v78M419 306v78M438 306v78" stroke="#b8a98a" stroke-width="3"/><rect x="340" y="388" width="120" height="13" rx="2" fill="${metalV(MARBLE)}" stroke="#6a5e48" stroke-width="1.8"/><rect x="336" y="284" width="128" height="17" rx="3" fill="${metalV(GOLD)}" stroke="#5a3e12" stroke-width="2"/>
      <path d="M358 284Q360 268 378 266H422Q440 268 442 284Z" fill="${vg("#c0384a", "#7a1c28")}" stroke="#3a0a12" stroke-width="1.8"/>
      ${f.knobTaken ? "" : `${glow(400, 246, 48, "#fff0c0", 0.8)}<circle cx="400" cy="246" r="23" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="2.2"/><circle cx="400" cy="246" r="18" fill="#262b34" stroke="#20242c" stroke-width="1.2"/>${Array.from({ length: 24 }, (_, i) => `<path d="M400 229.5v${i % 3 ? 2.6 : 5}" stroke="#fff3d6" stroke-width="${i % 3 ? 0.9 : 1.8}" transform="rotate(${i * 15} 400 246)"/>`).join("")}<circle cx="400" cy="246" r="8.5" fill="${metalV("#c2c8d4")}" stroke="#20242c" stroke-width="1.6"/><path d="M400 239v6" stroke="#e04a34" stroke-width="2.8" stroke-linecap="round"/>`}
      <rect x="352" y="204" width="96" height="80" rx="3" fill="#dff4fa" fill-opacity=".2" stroke="${GOLD}" stroke-width="3.6"/><path d="M360 212H384L360 262Z" fill="#fff" opacity=".45"/>
      ${post(300)}${post(500)}${lasers}
    </g>
    ${photoFrame(s, a, 560, 70, 92, 76)}
    ${photoFrame(s, b, 668, 70, 92, 76)}
    ${photoFrame(s, c, 614, 161, 92, 76)}
    <g data-hotspot="armchair">
      ${ground(655, 402, 112)}${[588, 712].map((x) => `<path d="M${x} 372H${x + 14}L${x + 11} 401H${x + 3}Z" fill="${metal(GOLD)}" stroke="#5a3e12" stroke-width="1.6"/>`).join("")}
      <path d="M586 356V300Q588 268 620 270Q640 254 655 254Q670 254 690 270Q722 268 724 300V356Z" fill="${vg(tone(VELVET, 0.16), tone(VELVET, -0.2))}" stroke="#4a0e1a" stroke-width="2.6"/><path d="M594 340V302Q596 278 622 280Q642 264 655 264Q668 264 688 280Q714 278 716 302V340" fill="none" stroke="${GOLD}" stroke-width="2.6"/>
      ${[[626, 296], [655, 292], [684, 296], [640, 316], [670, 316]].map(([x, y]) => `<path d="M${x - 12} ${y - 9}L${x} ${y}L${x + 12} ${y - 9}M${x - 12} ${y + 9}L${x} ${y}L${x + 12} ${y + 9}" stroke="${tone(VELVET, -0.4)}" stroke-width="1.6" fill="none"/>${knob(x, y, 3.6, GOLD)}`).join("")}
      <path d="M590 334H720V362H590Z" fill="${vg(tone(VELVET, 0.24), tone(VELVET, -0.1))}" stroke="#4a0e1a" stroke-width="2.2"/><path d="M598 340H712" stroke="#fff" stroke-width="2.4" opacity=".35" stroke-linecap="round"/><rect x="580" y="358" width="150" height="20" rx="6" fill="${vg(tone(VELVET, 0.02), tone(VELVET, -0.28))}" stroke="#4a0e1a" stroke-width="2.2"/><path d="M584 374H726" stroke="${GOLD}" stroke-width="3" stroke-dasharray="4 3"/>
      ${[568, 716].map((x) => `<path d="M${x} 378V326Q${x} 312 ${x + 13} 312Q${x + 26} 312 ${x + 26} 326V378Z" fill="${hg(tone(VELVET, -0.1), tone(VELVET, 0.26), tone(VELVET, -0.24))}" stroke="#4a0e1a" stroke-width="2.2"/>${knob(x + 13, 325, 6, GOLD)}`).join("")}
    </g>
  `);
}

/* ───────────────────────── 모달 ───────────────────────── */

const purple = "#b98aff";

function photoBack(p: (typeof PHOTOS)[number]) {
  return `<div style="background:#1a0f2e;border:2px solid ${purple};border-radius:8px;padding:14px;text-align:center;color:#e8d6ff;box-shadow:0 0 18px #7a3fd0 inset">
    <div style="font-size:2.4em;font-family:serif;text-shadow:0 0 8px ${purple}">${p.num}</div>
    <div style="font-size:2em;margin:6px 0;letter-spacing:4px;text-shadow:0 0 8px ${purple}">${p.letter}</div>
    <div style="font-size:2em;text-shadow:0 0 8px ${purple}">${ARROW[p.arrow]}</div>
  </div>`;
}

function seenTable(s: GameState) {
  const seen = PHOTOS.filter((p) => s.flags[`uv_${p.id}`]);
  if (seen.length < 2) return "";
  return `<p class="small-note" style="margin-top:10px">지금까지 비춰 본 사진 뒷면 (Ⅰ~Ⅸ 순서로 정리):</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center">${seen
      .map((p) => `<span style="border:1px solid ${purple};border-radius:4px;padding:2px 6px;color:#e8d6ff;background:#1a0f2e">${p.name} · ${p.num} · ${p.letter} · ${ARROW[p.arrow]}</span>`)
      .join("")}</div>`;
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const vault: Room = {
  id: "vault",
  title: "H의 금고",
  intro: "거대한 원형 금고문이 등 뒤에서 쿵 하고 닫혔다. 금빛으로 꾸민 H의 개인 서재 — 벽마다 지나온 방들의 사진이 걸려 있다. ◀ ▶ 로 둘러보자.",
  story: toVault,
  startScene: "south",
  view3d: () => import("./vault3d").then((m) => m.createVault3D()),
  winMessage:
    "마지막 숫자가 맞물리자 황금 무늬가 둘로 갈라지며 비밀 벽이 천천히 열렸다. 눈부신 아침 햇살과 함께 풀 냄새, 새소리가 금고 안으로 쏟아져 들어온다. 그 너머는 저택 뒤편의 정원이다. H의 금고를 빠져나왔다! …그런데 정원에 누군가 서 있다.",

  items: {
    flashlight: { name: "손전등", icon: "🔦", description: "묵직한 금색 손전등. 앞쪽 렌즈를 돌려 뺄 수 있게 되어 있다." },
    uvFilter: { name: "보라색 렌즈", icon: "🟣", description: "보랏빛 유리 렌즈. 불빛 앞에 끼우는 색유리 같다." },
    uvLight: { name: "보랏빛 손전등", icon: "🔮", description: "보랏빛을 내는 손전등. 보이지 않는 잉크를 비춰 볼 수 있다." },
    dialKnob: { name: "다이얼 손잡이", icon: "🎛️", description: "눈금이 0부터 39까지 새겨진 금고 다이얼 손잡이." },
    phoneDial: { name: "전화 다이얼 원판", icon: "📀", description: "구멍 열 개가 뚫린 검은 원판. 구멍마다 숫자와 영어 글자가 적혀 있다." },
    goldKey: { name: "황금 열쇠", icon: "🔑", description: "머리에 H 무늬가 새겨진 황금 열쇠." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 사진 액자 (동·남·서) ── */
    photo(ctx) {
      const id = ctx.el.getAttribute("data-room") ?? "";
      const p = PHOTOS.find((q) => q.id === id);
      if (!p) return;
      const front = `<div style="background:${p.bg};border:8px solid #c9a24a;border-radius:4px;padding:18px;text-align:center">
          <div style="font-size:3.4em">${p.emoji}</div>
          <div style="color:#f6efdc;margin-top:6px">${p.desc}</div></div>`;
      if (!ctx.has("uvLight")) {
        ctx.play("paper");
        ctx.openModal(`<h3>사진 — ${p.name}</h3>${front}
          <p>액자를 뒤집어 보았다. 뒷면은 비어 있다… 그런데 종이가 살짝 반짝이는 것 같다.</p>`);
        return ctx.say(`${p.name} 사진이다. 뒷면이 무언가 덧칠한 듯 반짝인다.`);
      }
      ctx.set(`uv_${p.id}`);
      ctx.play("select");
      ctx.openModal(`<h3>사진 — ${p.name} (뒷면)</h3>
        <div style="display:flex;gap:12px;align-items:stretch">
          <div style="flex:1">${front}</div>
          <div style="flex:1">${photoBack(p)}</div>
        </div>
        ${seenTable(ctx.state)}`);
      ctx.say("🔮 보랏빛을 비추자 사진 뒷면에 숨은 글씨가 떠올랐다!");
    },

    /* ── 북쪽 ── */
    letter(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>H의 편지</h3>
        <div class="letter">
          <p>여기까지 와 주었구려, 손님.</p>
          <p>여기가 내 금고이자 서재요. 벽의 사진 아홉 장은 손님이 지나온 아홉 방, 하나와 내가 뛰놀던 곳이라오.
          사진들은 보통 빛 아래에선 입을 다물지만, <b>보랏빛</b> 아래에선 많은 것을 말해 준다오.</p>
          <p>그리고 기억하시오. 이 방의 물건들은 하나도 쓸모없는 게 없소. 낡은 전화기마저도.</p>
          <p style="text-align:right">— H</p>
        </div>`);
      ctx.say("책상 위에 H의 편지가 놓여 있다.");
    },
    watch(ctx) {
      ctx.play("tap");
      ctx.openModal(`<h3>주머니 시계</h3>
        ${svg(watchFace(150, 150, 90), "0 0 300 270")}
        <p>시계는 멈춰 있다. 뚜껑 안쪽에 새겨진 글: <i>「내가 이 금고를 마지막으로 닫은 시간」</i></p>`);
      ctx.say("금빛 주머니 시계. 바늘이 멈춰 있다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        const fresh = !ctx.flag("flashTaken");
        if (fresh) {
          ctx.set("flashTaken");
          ctx.give("flashlight");
          ctx.play("pickup");
        } else ctx.play("paper");
        ctx.openModal(`<h3>비밀 안내문</h3>
          <div class="letter">
            <p><b>경보 끄는 방법</b></p>
            <p>1. 서쪽 경보 스위치 판에서 <b>진짜 금덩이에 찍힌 번호</b>의 스위치만 켤 것.<br/>2. 나머지 스위치는 모두 끌 것.</p>
            <p>※ 금덩이 더미에는 겉만 금색인 가짜가 섞여 있다. 가짜는 긁힌 자리로 <b>회색</b>이 드러난다.</p>
            <p style="text-align:right">— 금고 관리인</p>
          </div>`);
        return ctx.say(fresh ? "🔦 서랍 안에서 손전등과 비밀 안내문을 찾았다!" : "서랍 안에 비밀 안내문이 있다.");
      }
      openLock(ctx, {
        id: "vaultDrawer",
        kind: "keypad",
        title: "책상 서랍 번호판",
        desc: "서랍 손잡이 위에 시간을 누르는 작은 번호판이 달려 있다. 책상 위 무언가가 가리키는 시간을 넣으면 될 것 같다.",
        answer: drawerCode(),
        mask: "__:__",
        tone: "black",
        onOpen: () => ctx.set("drawerOpen"),
        success: "삐빅! 서랍이 스르륵 열렸다. 안에 무언가 들어 있다.",
        fail: "삐- 번호가 틀렸다.",
      });
    },
    phone(ctx) {
      if (!ctx.flag("phoneFixed")) {
        if (ctx.selected() === "phoneDial") {
          ctx.consume("phoneDial");
          ctx.set("phoneFixed");
          ctx.play("gear");
          return ctx.say("☎️ 다이얼 원판을 전화기에 딸깍 끼웠다! 이제 숫자와 글자가 또렷이 보인다.");
        }
        ctx.play("locked");
        if (ctx.has("phoneDial")) return ctx.say("가방에서 전화 다이얼 원판을 고른 뒤 전화기를 눌러보자.");
        return ctx.say("낡은 다이얼 전화기. 다이얼 원판이 통째로 빠져 있어 휑하다.");
      }
      ctx.play("bell");
      ctx.openModal(`<h3>H의 다이얼 전화기</h3>
        ${svg(phoneDialSvg(150, 150, 130), "0 0 300 300")}
        <p>전화기를 들어도 “뚜—” 소리만 길게 난다. 구멍마다 숫자와 함께 영어 글자가 적혀 있다.</p>`);
      ctx.say("따르릉… 옛날 전화기는 숫자 하나에 글자 여러 개가 붙어 있다.");
    },
    lamp(ctx) {
      ctx.say("초록 갓을 씌운 책상 램프. 따뜻한 불빛이 책상을 비춘다.");
    },
    cctv(ctx) {
      ctx.play("beep");
      ctx.say("천장 구석의 감시 카메라. 빨간 불이 깜빡인다… H가 지켜보고 있는 걸까?");
    },
    globe(ctx) {
      // 핀과 도시 이름이 서로 겹치지 않게 떨어뜨려 놓는다 (번호 순서 = PORTS)
      ctx.openModal(`<h3>지구본</h3>
        ${svg(`
          <defs><radialGradient id="vtGlobe" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#4f8cc0"/><stop offset=".6" stop-color="#2b5c8a"/><stop offset="1" stop-color="#173a5c"/></radialGradient></defs>
          <circle cx="160" cy="140" r="125" fill="url(#vtGlobe)" stroke="#c9a24a" stroke-width="6"/>
          <g fill="#6a9a5a" stroke="#4d7a42" stroke-width="1.5" stroke-linejoin="round">
            <path d="M92 62 Q 112 38 152 40 Q 196 42 204 70 Q 206 96 176 100 Q 150 104 134 90 Q 104 88 92 62 Z"/>
            <path d="M146 118 Q 184 104 204 128 Q 214 156 192 192 Q 178 206 170 184 Q 166 160 148 150 Q 134 134 146 118 Z"/>
            <path d="M52 146 Q 82 130 104 152 Q 122 178 110 210 Q 104 236 98 250 Q 84 238 80 214 Q 74 196 58 180 Q 44 160 52 146 Z"/>
            <path d="M214 74 Q 246 62 266 96 Q 278 128 258 146 Q 236 154 222 136 Q 204 108 214 74 Z"/>
          </g>
          ${PORTS.map(([name, x, y], i) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 16}" stroke="#2a2a2a" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="2.5" fill="#2a2a2a"/>
            <rect x="${x + 6}" y="${y - 27}" width="${14 + name.length * 9.4}" height="19" rx="5" fill="#fff8e6" stroke="#6b4a14" stroke-width="1.5"/>
            <text x="${x + 15}" y="${y - 13}" font-size="13" fill="#2a1f10" font-weight="bold">${name}</text>
            <circle cx="${x}" cy="${y - 18}" r="10.5" fill="#ffd76a" stroke="#6b4a14" stroke-width="2"/>
            <text x="${x}" y="${y - 13.5}" font-size="13" text-anchor="middle" fill="#3a2a10" font-weight="bold">${i + 1}</text>`).join("")}
        `, "0 0 330 280")}
        <p>지구본을 돌려 보니 다섯 항구 도시에 번호가 새겨진 금색 핀이 꽂혀 있다.</p>`);
      ctx.say("H가 항해하며 닻을 내린 도시들일까? 핀마다 번호가 있다.");
    },
    globeDrawer(ctx) {
      if (ctx.flag("globeOpen")) {
        if (ctx.flag("keyTaken")) return ctx.say("받침 서랍은 비어 있다.");
        ctx.set("keyTaken");
        ctx.give("goldKey");
        ctx.play("pickup");
        return ctx.say("🔑 받침 서랍 안에서 황금 열쇠를 찾았다! 머리에 H 무늬가 새겨져 있다.");
      }
      openLock(ctx, {
        id: "vaultGlobe",
        kind: "direction",
        title: "지구본 받침 — 나침반 자물쇠",
        desc: `받침 서랍에 나침반 모양 방향 자물쇠가 달려 있다. 테두리 글: <i>「첫 방에서 마지막 방까지, 사진이 가리키는 쪽으로」</i>${seenTable(ctx.state)}`,
        answer: globeCode(),
        tone: "brass",
        onOpen: () => ctx.set("globeOpen"),
        success: "철컥! 지구본 받침 서랍이 열렸다. 안에 무언가 들어 있다.",
        fail: "덜컥… 방향이 틀린 것 같다.",
      });
    },
    secretWall(ctx) {
      if (ctx.flag("wallOpen")) return ctx.win();
      if (!ctx.flag("wallKeyed")) {
        if (ctx.selected() === "goldKey") {
          ctx.consume("goldKey");
          ctx.set("wallKeyed");
          ctx.play("gear");
          return ctx.say("🔑 황금 열쇠를 돌리자 무늬 아래 덮개가 미끄러지며 숫자 여덟 칸 다이얼이 드러났다!");
        }
        ctx.play("locked");
        if (ctx.has("goldKey")) return ctx.say("가방에서 황금 열쇠를 고른 뒤 비밀 벽을 눌러보자.");
        return ctx.say("금빛 H 무늬가 새겨진 벽. 가운데가 살짝 갈라져 있고, 무늬 아래에 열쇠 구멍이 있다.");
      }
      openLock(ctx, {
        id: "vaultFinal",
        kind: "dial",
        title: "비밀 벽 — 여덟 자리 다이얼",
        desc: `다이얼 위 금판에 새겨진 글:<br/><i>「지나온 방들이 순서대로 들려주는 글자를,<br/>이 서재의 전화기로 걸어라.」</i>${seenTable(ctx.state)}${ctx.flag("phoneFixed") ? `<p class="small-note">전화기 다이얼: 2 ABC · 3 DEF · 4 GHI · 5 JKL · 6 MNO · 7 PQRS · 8 TUV · 9 WXYZ</p>` : ""}`,
        answer: finalCode(),
        tone: "brass",
        onOpen: () => {
          ctx.set("wallOpen");
          ctx.play("door");
          setTimeout(() => ctx.win(), 900);
        },
        success: "드르르륵… 황금 무늬가 둘로 갈라지며 햇살이 쏟아져 들어온다!",
        fail: "덜컥… 다이얼이 꿈쩍도 하지 않는다.",
      });
    },

    /* ── 동쪽 ── */
    coins(ctx) {
      ctx.play("pickup");
      ctx.say("금화가 넘쳐흐르는 상자. 한 닢 집었다가… 다시 내려놓았다. 지금 필요한 건 이게 아니다.");
    },
    goldBars(ctx) {
      ctx.openModal(`<h3>금덩이 더미</h3>
        ${svg(goldStack([[20, 150], [120, 150], [220, 150], [70, 105], [170, 105], [120, 60]], 1.3), "0 0 330 210")}
        <p>금덩이마다 번호가 찍혀 있다. 그중 몇 개는 긁힌 자국 사이로 칙칙한 회색이 비친다.</p>`);
      ctx.say("번쩍이는 금덩이 더미. 자세히 보니 긁힌 금덩이가 섞여 있다.");
    },
    cabinet(ctx) {
      if (ctx.flag("cabinetOpen")) {
        const fresh = !ctx.flag("filterTaken");
        if (fresh) {
          ctx.set("filterTaken");
          ctx.give("uvFilter");
          ctx.play("pickup");
        } else ctx.play("tap");
        ctx.openModal(`<h3>유리장 속 메달</h3>
          ${svg(MEDALS.map((m, i) => `
            <rect x="${38 + i * 100}" y="10" width="24" height="44" fill="#8a2a2a"/>
            <circle cx="${50 + i * 100}" cy="90" r="40" fill="${m.color}" stroke="#4a3010" stroke-width="4"/>
            <text x="${50 + i * 100}" y="102" font-size="30" text-anchor="middle" fill="#2a1a0a" font-weight="bold">${m.dir === "R" ? "⟳" : "⟲"}${m.n}</text>
            <text x="${50 + i * 100}" y="155" font-size="15" text-anchor="middle" fill="#f1e6d2">${m.name}</text>`).join(""), "0 0 300 170")}
          <div class="letter"><p>받침에 붙은 카드: <i>「시상대는 언제나 1등부터 오른다.」</i></p></div>`);
        return ctx.say(fresh ? "🟣 유리장에서 보라색 렌즈를 꺼냈다. 메달 세 개에도 무언가 새겨져 있다." : "유리장 안에 메달 세 개가 나란히 놓여 있다.");
      }
      openLock(ctx, {
        id: "vaultCabinet",
        kind: "dial",
        title: "유리장 알파벳 자물쇠",
        desc: "유리문에 다섯 칸 알파벳 자물쇠. 이름표: <i>「내가 닻을 내린 다섯 항구」</i>",
        answer: cabinetWord(),
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
        tone: "brass",
        onOpen: () => ctx.set("cabinetOpen"),
        success: "찰칵! 유리장 문이 열렸다. 안에 무언가 들어 있다.",
        fail: "자물쇠가 꿈쩍도 하지 않는다.",
      });
    },

    /* ── 남쪽 ── */
    vaultDoor(ctx) {
      ctx.play("locked");
      ctx.say("거대한 원형 금고문. 들어오자마자 바깥에서 잠겨 버렸다. 돌아갈 길은 없다 — 앞으로 나아갈 뿐.");
    },
    bust(ctx) {
      ctx.say("금빛 조각상. 받침에 'H'. 웃는 얼굴인데 눈은 어딘가 쓸쓸해 보인다.");
    },
    wallSafe(ctx) {
      if (ctx.flag("safeOpen")) {
        if (ctx.flag("phoneDialTaken")) return ctx.say("벽금고 안은 비어 있다.");
        ctx.set("phoneDialTaken");
        ctx.give("phoneDial");
        ctx.play("pickup");
        return ctx.say("📀 벽금고 안에서 전화 다이얼 원판을 찾았다! 구멍마다 숫자와 글자가 적혀 있다.");
      }
      if (!ctx.flag("knobOn")) {
        if (ctx.selected() === "dialKnob") {
          ctx.consume("dialKnob");
          ctx.set("knobOn");
          ctx.play("gear");
          return ctx.say("🎛️ 다이얼 손잡이를 벽금고에 끼웠다. 이제 돌릴 수 있다!");
        }
        ctx.play("locked");
        if (ctx.has("dialKnob")) return ctx.say("가방에서 다이얼 손잡이를 고른 뒤 벽금고를 눌러보자.");
        return ctx.say("벽에 박힌 작은 금고. 다이얼 손잡이가 뽑혀 나가 구멍만 남아 있다.");
      }
      openLock(ctx, {
        id: "vaultSafe",
        kind: "rotary",
        title: "벽금고 다이얼",
        desc: "눈금 0~39. 메달이 가리키는 방향으로 돌려 그 숫자에서 「멈추기」. 세 번 멈춘 뒤 「열기」를 누르면 된다.",
        max: SAFE_MAX,
        answer: safeCode(),
        tone: "steel",
        onOpen: () => ctx.set("safeOpen"),
        success: "철컥, 철컥, 철컥! 벽금고 문이 열렸다. 안에 무언가 들어 있다.",
        fail: "다이얼이 헛돈다. 처음부터 다시.",
      });
    },

    /* ── 서쪽 ── */
    alarm(ctx) {
      if (ctx.flag("alarmOff")) {
        ctx.play("beep");
        return ctx.say("경보 스위치 판의 초록 불이 켜져 있다. 레이저는 꺼졌다.");
      }
      openLock(ctx, {
        id: "vaultAlarm",
        kind: "switches",
        title: "경보 끄는 판",
        desc: "번호가 붙은 스위치 여덟 개. 위에 빨간 경고등이 켜져 있다.",
        labels: SWITCH_LABELS,
        answer: switchOn(),
        tone: "black",
        onOpen: () => ctx.set("alarmOff"),
        success: "삐- 위잉… 경고등이 초록으로 바뀌고 레이저가 꺼졌다!",
        fail: "삐삐삐! 경고음이 짧게 울렸다. 스위치 모양이 틀렸다.",
      });
    },
    pedestal(ctx) {
      if (!ctx.flag("alarmOff")) {
        ctx.play("wrong");
        ctx.effect("shake");
        return ctx.say("붉은 레이저가 받침대를 감싸고 있다. 손을 넣었다간 경보가 울릴 것이다. 유리 상자 안에 무언가 있다.");
      }
      if (ctx.flag("knobTaken")) return ctx.say("받침대 위 유리 상자는 비어 있다.");
      ctx.set("knobTaken");
      ctx.give("dialKnob");
      ctx.play("pickup");
      ctx.say("🎛️ 유리 상자를 열고 금고 다이얼 손잡이를 꺼냈다!");
    },
    armchair(ctx) {
      ctx.say("H가 즐겨 앉던 붉은 푹신한 의자. 아직 온기가 남아 있는 것 같다…?");
    },
  },

  combine: {
    "flashlight+uvFilter"(ctx) {
      ctx.consume("flashlight");
      ctx.consume("uvFilter");
      ctx.give("uvLight");
      ctx.set("uvMade");
      ctx.play("gear");
      ctx.say("🔮 손전등 앞에 보라색 렌즈를 끼웠다! 보랏빛 손전등이 완성됐다.");
    },
  },

  meta: {
    difficulty: 5,
    fear: 2,
    minutes: 25,
    lockRatio: 60,
    tagline: "지나온 아홉 방이 모두 답을 알고 있다",
  },

  versions: VERSIONS.length,
  vary(n) {
    const a = VERSIONS[n];
    WATCH = a.watch;
    GOLD_BARS = goldBars(a.bars, a.fake);
    PORTS = a.ports;
    MEDALS = medals(a.medals);
    PHOTOS = photos(a.letters, a.arrows);
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.drawerOpen)
      return [
        "북쪽 책상 위를 잘 봐. 서랍 번호판은 '시간'을 받는다네.",
        "책상 위 주머니 시계가 멈춘 시간이 바로 서랍 번호야. 시·분을 두 자리씩 넣으면 돼.",
        `주머니 시계는 ${WATCH.h}시 ${WATCH.m}분에 멈췄어. 북쪽 책상 서랍 번호판에 ${josa(drawerCode(), "을/를")} 눌러.`,
      ];
    if (!f.flashTaken)
      return [
        "방금 열린 곳 안을 들여다봤나?",
        "북쪽 책상 서랍을 한 번 더 눌러 안에 든 걸 챙겨.",
        "열린 책상 서랍을 눌러 손전등과 비밀 안내문을 가져가.",
      ];
    if (!f.alarmOff)
      return [
        "서랍 속 비밀 안내문을 다시 읽어 봐. 서쪽 경보 스위치 판과 동쪽 금덩이 더미가 이어져 있지.",
        "동쪽 금덩이 중 긁힌 자리로 회색이 비치는 건 가짜야. 진짜 금덩이 번호의 스위치만 켜고 나머지는 꺼.",
        `진짜 금덩이는 ${switchOn().join("·")}번. 서쪽 경보 스위치 판에서 ${switchOn().join(", ")}번 스위치만 켜.`,
      ];
    if (!f.knobTaken)
      return [
        "레이저가 사라졌으니 이제 손이 닿는 곳이 생겼겠지?",
        "서쪽 받침대 위 유리 상자 안에 든 물건을 꺼내 봐.",
        "서쪽 받침대를 눌러 다이얼 손잡이를 가져가.",
      ];
    if (!f.cabinetOpen)
      return [
        "동쪽 유리장 이름표의 '다섯 항구'는 북쪽 어딘가에 표시돼 있다네.",
        "북쪽 지구본을 눌러 봐. 금색 핀 번호 1~5 순서대로 도시 이름의 첫 글자를 이으면 유리장 알파벳이 돼.",
        `${PORTS.map(([name]) => name).join("·")} → 동쪽 유리장 자물쇠에 ${josa(cabinetWord(), "을/를")} 맞춰.`,
      ];
    if (!f.filterTaken)
      return [
        "유리장 안에 든 걸 아직 다 챙기지 않았어.",
        "열린 동쪽 유리장을 다시 눌러 봐. 메달도 같이 보일 거야.",
        "동쪽 유리장을 눌러 보라색 렌즈를 꺼내고, 메달 세 개의 화살표·숫자를 기억해 둬.",
      ];
    if (!f.uvMade)
      return [
        "보라색 렌즈는 혼자서는 쓸 데가 없지. 무언가의 앞에 끼우는 물건이라네.",
        "가방의 손전등과 보라색 렌즈를 합쳐 봐.",
        "손전등을 고른 채 보라색 렌즈를 누르면 보랏빛 손전등이 된다.",
      ];
    if (!f.knobOn)
      return [
        "손잡이가 빠진 금고가 하나 있었지?",
        "다이얼 손잡이는 남쪽 벽금고의 빈 구멍에 맞아.",
        "다이얼 손잡이를 고르고 남쪽 벽금고를 눌러 끼워.",
      ];
    if (!f.safeOpen)
      return [
        "동쪽 유리장의 메달과 카드 「시상대는 언제나 1등부터 오른다」를 떠올려 봐.",
        "금·은·동 순서로, 메달의 화살표는 돌리는 방향(⟳ 오른쪽, ⟲ 왼쪽), 숫자는 멈출 눈금이야.",
        `남쪽 벽금고 다이얼: ${MEDALS.map((m) => `${m.dir === "R" ? "오른쪽(⟳)" : "왼쪽(⟲)"}으로 ${m.n}`).join(" → ")}.`,
      ];
    if (!f.phoneDialTaken)
      return [
        "벽금고 안이 비었는지 확인했나?",
        "열린 남쪽 벽금고를 한 번 더 눌러 봐.",
        "남쪽 벽금고를 눌러 전화 다이얼 원판을 꺼내.",
      ];
    if (!f.phoneFixed)
      return [
        "원판이 통째로 빠진 물건이 책상 위에 있었지.",
        "전화 다이얼 원판은 북쪽 책상 위 전화기에 끼우는 거야.",
        "전화 다이얼 원판을 고르고 북쪽 책상 위 전화기를 눌러.",
      ];
    if (!PHOTOS.every((p) => f[`uv_${p.id}`]))
      return [
        "내 편지를 기억하나? 사진들은 보랏빛 아래에서 말을 한다네.",
        "보랏빛 손전등을 가진 채 동·남·서쪽 벽의 사진을 하나씩 눌러 뒷면을 비춰 봐. 아홉 장 모두.",
        "사진 아홉 장 뒷면엔 로마 숫자·글자·화살표가 있어. 동쪽 3장, 남쪽 3장, 서쪽 3장을 전부 눌러 기록해.",
      ];
    if (!f.globeOpen)
      return [
        "북쪽 지구본 받침의 글: 「첫 방에서 마지막 방까지, 사진이 가리키는 쪽으로」.",
        "벽에 걸린 순서가 아니라 사진 뒷면의 로마 숫자 Ⅰ~Ⅸ 순서대로 화살표를 읽어 방향 자물쇠에 넣어.",
        `지구본 받침 방향 자물쇠: ${PHOTOS.map((p) => ARROW[p.arrow]).join(" ")} (${globeCode()}).`,
      ];
    if (!f.keyTaken)
      return [
        "지구본 받침 서랍이 열렸어.",
        "북쪽 지구본 받침 서랍을 다시 눌러 안을 봐.",
        "지구본 받침 서랍을 눌러 황금 열쇠를 가져가.",
      ];
    if (!f.wallKeyed)
      return has("goldKey")
        ? [
            "H 무늬가 새겨진 열쇠라… H 무늬가 새겨진 벽이 있었지.",
            "북쪽 비밀 벽 무늬 아래에 열쇠 구멍이 있어.",
            "황금 열쇠를 고르고 북쪽 비밀 벽을 눌러.",
          ]
        : [
            "아직 챙기지 못한 열쇠가 있어.",
            "북쪽 지구본 받침 서랍을 살펴봐.",
            "지구본 받침 서랍에서 황금 열쇠를 꺼낸 뒤 북쪽 비밀 벽에 꽂아.",
          ];
    return [
      "비밀 벽 금판: 「지나온 방들이 순서대로 들려주는 글자를, 이 서재의 전화기로 걸어라」.",
      "사진 뒷면 글자를 Ⅱ~Ⅸ 순서로 읽으면 영어 단어가 돼(Ⅰ은 ★라 빼). 그 글자들을 전화기 다이얼에서 글자가 적힌 숫자로 바꿔.",
      `글자는 ${finalWord()} → 전화 숫자 ${[...finalCode()].join("·")}. 북쪽 비밀 벽 다이얼에 ${josa(finalCode(), "을/를")} 맞춰.`,
    ];
  },
};
