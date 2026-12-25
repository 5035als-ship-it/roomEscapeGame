import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toVault } from "./story";
import { finish, objects, sceneDefs, shade, type Look } from "../engine/scenery";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 주머니 시계가 멈춘 시간 = 책상 서랍 번호판 */
export const WATCH = { h: 7, m: 45 };
export const DRAWER_CODE = `${String(WATCH.h).padStart(2, "0")}${String(WATCH.m).padStart(2, "0")}`; // "0745"

/** 금덩이 더미: 번호와 진짜 여부 (가짜는 긁힌 자리로 회색 납이 보인다) */
export const GOLD_BARS = [
  { n: "2", real: true },
  { n: "7", real: false },
  { n: "3", real: true },
  { n: "5", real: true },
  { n: "4", real: false },
  { n: "8", real: true },
];
/** 경보 스위치 판 스위치 (1~8). 진짜 금덩이 번호만 켠다 */
export const SWITCH_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8"];
export const SWITCH_ON = GOLD_BARS.filter((b) => b.real).map((b) => b.n); // 2 3 5 8

/** 지구본의 금색 핀 (번호 순) → 도시 첫 글자 = 유리장 알파벳 자물쇠 */
export const PORTS = ["VENEZIA", "AMSTERDAM", "USHUAIA", "LIMA", "TOKYO"];
export const CABINET_WORD = PORTS.map((p) => p[0]).join(""); // "VAULT"

/** 유리장 속 메달 → 벽금고 다이얼 (금·은·동 순서) */
export const MEDALS = [
  { name: "금메달", color: "#e3b544", dir: "R" as const, n: 12 },
  { name: "은메달", color: "#c9ced6", dir: "L" as const, n: 25 },
  { name: "동메달", color: "#b8743a", dir: "R" as const, n: 33 },
];
export const SAFE_MAX = 40;
export const SAFE_CODE: ["R" | "L", number][] = MEDALS.map((m) => [m.dir, m.n]);

/**
 * 지나온 아홉 방의 사진. 보랏빛 손전등으로 비추면 뒷면에
 * 로마 숫자(방 순서) · 글자 · 화살표가 떠오른다.
 * 첫 방(서재)은 글자 대신 ★.
 */
export const PHOTOS = [
  { id: "library", name: "서재", num: "Ⅰ", emoji: "📚", bg: "#6a4426", letter: "★", arrow: "U", desc: "책이 빼곡한 서재. 벽난로 위 낡은 시계가 보인다." },
  { id: "greenhouse", name: "온실", num: "Ⅱ", emoji: "🌿", bg: "#3d7a4a", letter: "S", arrow: "R", desc: "햇살 가득한 유리 온실. 화분들이 줄지어 있다." },
  { id: "observatory", name: "천문대", num: "Ⅲ", emoji: "🔭", bg: "#1e2a5a", letter: "U", arrow: "U", desc: "둥근 지붕 아래 커다란 망원경이 하늘을 겨눈다." },
  { id: "musicroom", name: "음악실", num: "Ⅳ", emoji: "🎹", bg: "#6a222a", letter: "N", arrow: "L", desc: "붉은 벽지의 음악실. 피아노와 오르골이 보인다." },
  { id: "clocktower", name: "시계탑", num: "Ⅴ", emoji: "🕰️", bg: "#5b5048", letter: "L", arrow: "D", desc: "거대한 시계 숫자판과 맞물린 톱니바퀴들." },
  { id: "theater", name: "인형극장", num: "Ⅵ", emoji: "🎭", bg: "#5a1a26", letter: "I", arrow: "R", desc: "빨간 커튼이 걸린 작은 지하 인형극장." },
  { id: "atelier", name: "화가 작업실", num: "Ⅶ", emoji: "🎨", bg: "#8a6a4a", letter: "G", arrow: "U", desc: "그림 받침대와 물감이 흩어진 화가의 작업실." },
  { id: "alchemy", name: "마법 실험실", num: "Ⅷ", emoji: "⚗️", bg: "#2a4a32", letter: "H", arrow: "R", desc: "초록 연기가 피어오르는 유리병들." },
  { id: "cabin", name: "선장실", num: "Ⅸ", emoji: "⚓", bg: "#24405a", letter: "T", arrow: "D", desc: "둥근 창 너머로 파도가 보이는 선장실." },
];
/** 벽마다 걸린 사진 (왼쪽부터). 순서가 뒤섞여 있다 */
export const PHOTO_WALLS: Record<"east" | "south" | "west", string[]> = {
  east: ["clocktower", "library", "alchemy"],
  south: ["cabin", "greenhouse", "atelier"],
  west: ["musicroom", "theater", "observatory"],
};

/** 지구본 받침 방향 자물쇠 = 사진 뒷면 화살표를 Ⅰ~Ⅸ 순서로 */
export const GLOBE_CODE = PHOTOS.map((p) => p.arrow).join(""); // "URULDRURD"

/** 옛날 전화기 다이얼의 글자 */
export const PHONE: Record<string, string> = {
  "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ",
};
const toPhone = (c: string) => Object.keys(PHONE).find((d) => PHONE[d].includes(c))!;
/** 사진 Ⅱ~Ⅸ 의 글자 = SUNLIGHT → 전화 숫자 = 비밀 벽 8자리 다이얼 */
export const FINAL_WORD = PHOTOS.slice(1).map((p) => p.letter).join(""); // "SUNLIGHT"
export const FINAL_CODE = [...FINAL_WORD].map(toPhone).join(""); // "78654448"

const ARROW: Record<string, string> = { U: "↑", D: "↓", L: "←", R: "→" };

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/** 금색 몰딩이 둘린 짙은 초록 벽과 대리석 바닥 */
const LOOK: Look = { light: "#ffe6a0", lightPower: 0.3, edge: "#020806", edgePower: 0.55, tagBg: "#0a1410", tagFg: "#f6ecd0", tagY: 48 };

function wall(label: string, inner: string) {
  const pilasters = Array.from({ length: 9 }, (_, i) => `<rect x="${i * 100 - 4}" y="40" width="8" height="260" fill="#c9a24a" opacity="0.35"/>`).join("");
  const damask = Array.from({ length: 8 }, (_, i) =>
    Array.from({ length: 3 }, (_, j) => `<path d="M${50 + i * 100} ${90 + j * 80} q10 12 0 24 q-10 -12 0 -24z" fill="#d8b35a" opacity="0.12"/>`).join("")
  ).join("");
  const panels = Array.from({ length: 6 }, (_, i) => `<rect x="${18 + i * 132}" y="318" width="112" height="66" rx="3" fill="none" stroke="#c9a24a" stroke-width="2" opacity="0.5"/>`).join("");
  const tiles = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 17 }, (_, c) => `<rect x="${c * 50 - (r % 2) * 25}" y="${400 + r * 25}" width="50" height="25" fill="${(r + c) % 2 ? "#e8e1d0" : "#2a2622"}" opacity="0.9"/>`).join("")
  ).join("");
  return svg(`${sceneDefs("vt", LOOK)}
    <rect width="800" height="300" fill="#1d3029"/>${damask}${pilasters}
    <rect y="0" width="800" height="40" fill="#141f1b"/>
    <rect y="36" width="800" height="6" fill="#c9a24a"/>
    <rect y="300" width="800" height="100" fill="#2a1a12"/>${panels}
    <rect y="296" width="800" height="8" fill="#d8b35a"/>
    <rect y="400" width="800" height="100" fill="#2a2622"/>${tiles}
    <rect y="394" width="800" height="10" fill="#120c08"/>
    ${shade("vt")}${objects("vt", inner)}${finish("vt", label, LOOK)}`);
}

/** 벽에 걸린 사진 액자 하나 */
function photoFrame(s: GameState, id: string, x: number, y: number, w = 96, h = 80) {
  const p = PHOTOS.find((q) => q.id === id)!;
  const seen = !!s.flags[`uv_${id}`];
  return `<g data-hotspot="photo" data-room="${id}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c9a24a" stroke="#6b4a14" stroke-width="3"/>
    <rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" fill="${p.bg}"/>
    <text x="${x + w / 2}" y="${y + h / 2 + 4}" font-size="${h * 0.38}" text-anchor="middle">${p.emoji}</text>
    <rect x="${x + w / 2 - 30}" y="${y + h - 6}" width="60" height="14" rx="2" fill="#e8d6a0" stroke="#6b4a14"/>
    <text x="${x + w / 2}" y="${y + h + 5}" font-size="10" text-anchor="middle" fill="#3a2a10">${p.name}</text>
    ${seen ? `<circle cx="${x + w - 6}" cy="${y + 6}" r="11" fill="#7a3fd0" stroke="#e8d6ff" stroke-width="2"/><text x="${x + w - 6}" y="${y + 10}" font-size="11" text-anchor="middle" fill="#fff">${p.num}</text>` : ""}
  </g>`;
}

/** 주머니 시계 숫자판 */
function watchFace(cx: number, cy: number, r: number) {
  const ma = (WATCH.m / 60) * Math.PI * 2 - Math.PI / 2;
  const ha = ((WATCH.h % 12) / 12 + WATCH.m / 720) * Math.PI * 2 - Math.PI / 2;
  const nums = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2;
    return `<text x="${cx + Math.cos(a) * r * 0.78}" y="${cy + Math.sin(a) * r * 0.78 + 6}" font-size="${r * 0.2}" text-anchor="middle" fill="#2a1a0a">${i + 1}</text>`;
  }).join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r + 10}" fill="#d8b35a" stroke="#6b4a14" stroke-width="4"/>
    <circle cx="${cx}" cy="${cy - r - 22}" r="12" fill="none" stroke="#d8b35a" stroke-width="5"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#f6efdc"/>${nums}
    <line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(ha) * r * 0.5}" y2="${cy + Math.sin(ha) * r * 0.5}" stroke="#1a1410" stroke-width="6" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(ma) * r * 0.75}" y2="${cy + Math.sin(ma) * r * 0.75}" stroke="#1a1410" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="5" fill="#6b4a14"/>`;
}

/** 금덩이 하나 (사다리꼴) */
function goldBar(x: number, y: number, n: string, real: boolean, big = 1) {
  const w = 70 * big, h = 30 * big;
  return `<polygon points="${x},${y + h} ${x + w},${y + h} ${x + w - 10 * big},${y} ${x + 10 * big},${y}" fill="#e3b544" stroke="#8a6a1a" stroke-width="2"/>
    <text x="${x + w / 2}" y="${y + h * 0.72}" font-size="${16 * big}" text-anchor="middle" fill="#6b4a14" font-weight="bold">${n}</text>
    ${real ? "" : `<path d="M${x + w - 24 * big} ${y + 6 * big} l${14 * big} ${8 * big} l-${6 * big} ${4 * big} l${10 * big} ${6 * big}" stroke="#7d8288" stroke-width="${4 * big}" fill="none" stroke-linecap="round"/>`}`;
}

/** 전화기 다이얼 원판 */
function phoneDialSvg(cx: number, cy: number, r: number) {
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
  const holes = digits
    .map((d, i) => {
      const a = (-60 - i * 28) * (Math.PI / 180);
      const hx = cx + Math.cos(a) * r * 0.72, hy = cy - Math.sin(a) * r * 0.72;
      return `<circle cx="${hx}" cy="${hy}" r="${r * 0.15}" fill="#f2ecdc" stroke="#222" stroke-width="2"/>
        <text x="${hx}" y="${hy - 1}" font-size="${r * 0.13}" text-anchor="middle" fill="#111" font-weight="bold">${d}</text>
        <text x="${hx}" y="${hy + r * 0.1}" font-size="${r * 0.075}" text-anchor="middle" fill="#8a2a2a">${PHONE[d] ?? ""}</text>`;
    })
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#1a1a1a" stroke="#c9a24a" stroke-width="4"/>${holes}
    <circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="#e8d6a0"/><text x="${cx}" y="${cy + 5}" font-size="${r * 0.14}" text-anchor="middle" fill="#3a2a10">H 저택</text>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  // 비밀 벽: 닫힘 → 열쇠 꽂음(다이얼 드러남) → 열림(정원 햇살)
  const secret = f.wallOpen
    ? `<rect x="300" y="70" width="200" height="326" fill="#fff6d0"/>
       <circle cx="400" cy="170" r="46" fill="#fff9e0"/>
       ${Array.from({ length: 10 }, (_, i) => `<line x1="400" y1="170" x2="${400 + Math.cos(i * 0.63) * 120}" y2="${170 + Math.sin(i * 0.63) * 120}" stroke="#ffe9a0" stroke-width="5" opacity="0.6"/>`).join("")}
       <path d="M300 300 Q 400 270 500 300 L 500 396 L 300 396 Z" fill="#6fbf5a"/>
       <circle cx="350" cy="320" r="6" fill="#f06a8a"/><circle cx="450" cy="330" r="6" fill="#f0d24a"/>
       <rect x="282" y="70" width="18" height="326" fill="#a8822e"/><rect x="500" y="70" width="18" height="326" fill="#a8822e"/>`
    : `<rect x="300" y="70" width="200" height="326" fill="#a8822e" stroke="#6b4a14" stroke-width="4"/>
       <rect x="316" y="86" width="168" height="294" fill="none" stroke="#e3c46a" stroke-width="3"/>
       <line x1="400" y1="70" x2="400" y2="396" stroke="#6b4a14" stroke-width="2"/>
       <circle cx="400" cy="170" r="48" fill="#c9a24a" stroke="#6b4a14" stroke-width="4"/>
       <text x="400" y="188" font-size="52" text-anchor="middle" fill="#4a3010" font-family="serif" font-weight="bold">H</text>
       ${f.wallKeyed
         ? `<rect x="320" y="250" width="160" height="40" rx="4" fill="#2a1a0a" stroke="#e3c46a" stroke-width="2"/>
            ${Array.from({ length: 8 }, (_, i) => `<rect x="${326 + i * 19}" y="256" width="15" height="28" rx="2" fill="#f2ecdc"/><text x="${333.5 + i * 19}" y="276" font-size="13" text-anchor="middle" fill="#222">0</text>`).join("")}
            <rect x="394" y="300" width="12" height="20" fill="#e3b544"/><circle cx="400" cy="328" r="9" fill="none" stroke="#e3b544" stroke-width="4"/>`
         : `<rect x="350" y="250" width="100" height="40" rx="4" fill="#c9a24a" stroke="#6b4a14" stroke-width="2"/>
            <circle cx="400" cy="304" r="12" fill="#c9a24a" stroke="#6b4a14" stroke-width="3"/>
            <path d="M400 298 l-4 10 h8 z" fill="#1a1008"/><circle cx="400" cy="300" r="4" fill="#1a1008"/>`}`;
  const drawer = f.drawerOpen
    ? `<rect x="140" y="338" width="110" height="34" fill="#4a2a18" stroke="#1e0f0b" stroke-width="2"/>
       ${f.flashTaken ? "" : `<rect x="160" y="344" width="44" height="12" rx="4" fill="#555"/><rect x="200" y="341" width="12" height="18" fill="#888"/>`}
       <rect x="210" y="346" width="30" height="20" fill="#efe3c6" transform="rotate(-6 225 356)"/>`
    : `<rect x="150" y="322" width="90" height="34" fill="#4a2a18" stroke="#1e0f0b" stroke-width="2"/>
       <rect x="182" y="330" width="26" height="18" rx="2" fill="#222" stroke="#c9a24a"/>
       ${[0, 1, 2].map((i) => `<circle cx="${188 + i * 7}" cy="339" r="2" fill="#c9a24a"/>`).join("")}`;
  const globeDrawer = f.globeOpen
    ? `<rect x="572" y="336" width="96" height="30" fill="#3a2214" stroke="#1e0f0b" stroke-width="2"/>
       ${f.keyTaken ? "" : `<circle cx="608" cy="350" r="7" fill="none" stroke="#ffd76a" stroke-width="4"/><rect x="614" y="348" width="26" height="4" fill="#ffd76a"/><circle cx="620" cy="350" r="16" fill="#ffd76a" opacity="0.25"/>`}`
    : `<rect x="590" y="330" width="60" height="26" rx="3" fill="#c9a24a" stroke="#6b4a14" stroke-width="2"/>
       <text x="620" y="349" font-size="14" text-anchor="middle" fill="#3a2a10">✥</text>`;
  return wall("북쪽 · 비밀 벽", `
    <g data-hotspot="secretWall">${secret}</g>
    <!-- 책상 -->
    <rect x="40" y="300" width="240" height="14" fill="#5a3422" stroke="#1e0f0b" stroke-width="2"/>
    <rect x="50" y="314" width="220" height="82" fill="#3a1f12" stroke="#1e0f0b" stroke-width="2"/>
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="lamp">
      <rect x="76" y="250" width="6" height="50" fill="#c9a24a"/>
      <rect x="62" y="294" width="34" height="8" rx="2" fill="#c9a24a"/>
      <path d="M56 258 Q 79 228 104 258 Z" fill="#2f6a3a" stroke="#1a3a20" stroke-width="2"/>
      <ellipse cx="80" cy="262" rx="20" ry="5" fill="#ffe6a0" opacity="0.8"/>
    </g>
    <g data-hotspot="watch">
      <circle cx="130" cy="292" r="16" fill="#d8b35a" stroke="#6b4a14" stroke-width="2"/>
      <circle cx="130" cy="292" r="12" fill="#f6efdc"/>
      <path d="M130 282 q 10 -8 22 2" stroke="#d8b35a" stroke-width="2" fill="none"/>
    </g>
    <g data-hotspot="phone">
      <rect x="168" y="272" width="62" height="28" rx="6" fill="#1a1a1a"/>
      <rect x="162" y="260" width="74" height="12" rx="6" fill="#222"/>
      <circle cx="199" cy="286" r="11" fill="${f.phoneFixed ? "#c9a24a" : "#0a0a0a"}" stroke="#555" stroke-width="2"/>
    </g>
    <g data-hotspot="letter">
      <rect x="240" y="290" width="34" height="10" fill="#efe3c6" stroke="#8a6a3a" transform="rotate(-4 257 295)"/>
      <circle cx="262" cy="294" r="3" fill="#a02020"/>
    </g>
    <!-- 지구본 -->
    <g data-hotspot="globe">
      <circle cx="620" cy="225" r="58" fill="#2b5c8a" stroke="#c9a24a" stroke-width="5"/>
      <path d="M585 200 q 20 -20 40 -5 q 10 25 -15 35 q -25 -5 -25 -30z" fill="#6a9a5a"/>
      <path d="M630 240 q 25 -10 30 15 q -10 20 -30 5z" fill="#6a9a5a"/>
      ${[[598, 205], [612, 198], [640, 255], [600, 245], [655, 215]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#ffd76a" stroke="#6b4a14"/>`).join("")}
      <path d="M560 225 A 60 60 0 0 1 680 225" stroke="#c9a24a" stroke-width="4" fill="none" transform="rotate(-20 620 225)"/>
      <rect x="614" y="283" width="12" height="20" fill="#c9a24a"/>
    </g>
    <g data-hotspot="globeDrawer">
      <rect x="570" y="300" width="100" height="96" fill="#4a2a18" stroke="#1e0f0b" stroke-width="2"/>
      ${globeDrawer}
    </g>
    <g data-hotspot="cctv">
      <rect x="716" y="58" width="46" height="20" rx="4" fill="#d8d8d8" transform="rotate(20 740 68)"/>
      <rect x="752" y="44" width="6" height="20" fill="#888"/>
      <circle cx="722" cy="62" r="4" fill="#e02020"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.east;
  const medals = MEDALS.map((m, i) => `<circle cx="${350 + i * 50}" cy="140" r="14" fill="${m.color}" stroke="#4a3010" stroke-width="2"/><rect x="${345 + i * 50}" y="112" width="10" height="14" fill="#8a2a2a"/>`).join("");
  const lens = f.filterTaken ? "" : `<circle cx="400" cy="232" r="20" fill="#8a4ad8" stroke="#c9a24a" stroke-width="4" opacity="0.9"/>`;
  const door = f.cabinetOpen
    ? `<polygon points="310,82 250,100 250,380 310,394" fill="#bcd8e8" opacity="0.35" stroke="#c9a24a" stroke-width="4"/>`
    : `<rect x="318" y="88" width="164" height="300" fill="#bcd8e8" opacity="0.25"/>
       <rect x="370" y="248" width="60" height="30" rx="4" fill="#c9a24a" stroke="#6b4a14" stroke-width="2"/>
       <text x="400" y="268" font-size="12" text-anchor="middle" fill="#3a2a10">A·B·C</text>`;
  return wall("동쪽 · 유리장", `
    ${photoFrame(s, a, 40, 70)}
    ${photoFrame(s, b, 150, 70)}
    ${photoFrame(s, c, 95, 180)}
    <g data-hotspot="coins">
      <rect x="60" y="330" width="170" height="66" fill="#5a3422" stroke="#2a120c" stroke-width="3"/>
      <rect x="60" y="322" width="170" height="12" fill="#6b3f28"/>
      ${Array.from({ length: 14 }, (_, i) => `<ellipse cx="${72 + (i % 7) * 24}" cy="${318 - Math.floor(i / 7) * 8}" rx="12" ry="5" fill="#e3b544" stroke="#8a6a1a"/>`).join("")}
    </g>
    <g data-hotspot="cabinet">
      <rect x="306" y="78" width="188" height="318" fill="#4a2a18" stroke="#c9a24a" stroke-width="4"/>
      <rect x="318" y="88" width="164" height="300" fill="#1a1410"/>
      <rect x="318" y="160" width="164" height="6" fill="#c9a24a"/>
      <rect x="318" y="256" width="164" height="6" fill="#c9a24a"/>
      ${medals}${lens}
      <rect x="350" y="300" width="100" height="60" fill="#3a2214"/>
      <text x="400" y="336" font-size="22" text-anchor="middle">👑</text>
      ${door}
    </g>
    <g data-hotspot="goldBars">
      ${goldBar(560, 366, "2", true)}${goldBar(632, 366, "7", false)}${goldBar(704, 366, "3", true)}
      ${goldBar(596, 336, "5", true)}${goldBar(668, 336, "4", false)}
      ${goldBar(632, 306, "8", true)}
    </g>
  `);
}

function southScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.south;
  const bolts = Array.from({ length: 16 }, (_, i) => {
    const t = (i / 16) * Math.PI * 2;
    return `<circle cx="${400 + Math.cos(t) * 145}" cy="${232 + Math.sin(t) * 145}" r="7" fill="#d8b35a" stroke="#6b4a14"/>`;
  }).join("");
  const spokes = Array.from({ length: 6 }, (_, i) => {
    const t = (i / 6) * Math.PI * 2;
    return `<line x1="400" y1="232" x2="${400 + Math.cos(t) * 70}" y2="${232 + Math.sin(t) * 70}" stroke="#c9a24a" stroke-width="10" stroke-linecap="round"/>
      <circle cx="${400 + Math.cos(t) * 70}" cy="${232 + Math.sin(t) * 70}" r="9" fill="#e3b544"/>`;
  }).join("");
  const safe = f.safeOpen
    ? `<rect x="60" y="140" width="130" height="130" fill="#1a1c20" stroke="#555" stroke-width="4"/>
       ${f.phoneDialTaken ? "" : `<circle cx="125" cy="215" r="26" fill="#1a1a1a" stroke="#c9a24a" stroke-width="3"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${125 + Math.cos(i) * 16}" cy="${215 + Math.sin(i) * 16}" r="4" fill="#f2ecdc"/>`).join("")}`}
       <polygon points="60,140 20,154 20,262 60,270" fill="#6a6f78" stroke="#333" stroke-width="3"/>`
    : `<rect x="60" y="140" width="130" height="130" rx="4" fill="#6a6f78" stroke="#333" stroke-width="4"/>
       <rect x="70" y="150" width="110" height="110" rx="3" fill="none" stroke="#454a52" stroke-width="2"/>
       ${f.knobOn
         ? `<circle cx="125" cy="205" r="30" fill="#2b2d31" stroke="#c9a24a" stroke-width="3"/>
            ${Array.from({ length: 12 }, (_, i) => `<line x1="${125 + Math.cos(i * 0.52) * 22}" y1="${205 + Math.sin(i * 0.52) * 22}" x2="${125 + Math.cos(i * 0.52) * 28}" y2="${205 + Math.sin(i * 0.52) * 28}" stroke="#e8dcc0" stroke-width="2"/>`).join("")}
            <circle cx="125" cy="205" r="10" fill="#55595f"/>`
         : `<circle cx="125" cy="205" r="14" fill="#1a1a1a" stroke="#333" stroke-width="3"/><circle cx="125" cy="205" r="4" fill="#555"/>`}
       <rect x="160" y="196" width="10" height="20" rx="2" fill="#c9a24a"/>`;
  return wall("남쪽 · 금고문", `
    <g data-hotspot="wallSafe">${safe}</g>
    <g data-hotspot="bust">
      <rect x="95" y="320" width="60" height="76" fill="#e8e1d0" stroke="#8a8270" stroke-width="2"/>
      <rect x="88" y="312" width="74" height="10" fill="#d8d0bc"/>
      <path d="M100 312 Q 125 270 150 312 Z" fill="#d8b35a" stroke="#8a6a1a" stroke-width="2"/>
      <circle cx="125" cy="270" r="18" fill="#e3b544" stroke="#8a6a1a" stroke-width="2"/>
    </g>
    <g data-hotspot="vaultDoor">
      <circle cx="400" cy="232" r="165" fill="#3a3d44" stroke="#c9a24a" stroke-width="8"/>
      <circle cx="400" cy="232" r="130" fill="#55595f" stroke="#2b2d31" stroke-width="4"/>
      ${bolts}
      <circle cx="400" cy="232" r="90" fill="#6a6f78" stroke="#2b2d31" stroke-width="3"/>
      ${spokes}
      <circle cx="400" cy="232" r="24" fill="#c9a24a" stroke="#6b4a14" stroke-width="4"/>
      <text x="400" y="240" font-size="22" text-anchor="middle" fill="#3a2a10" font-family="serif" font-weight="bold">H</text>
    </g>
    ${photoFrame(s, a, 596, 70, 86, 76)}
    ${photoFrame(s, b, 692, 70, 86, 76)}
    ${photoFrame(s, c, 644, 180, 86, 76)}
  `);
}

function westScene(s: GameState) {
  const f = s.flags;
  const [a, b, c] = PHOTO_WALLS.west;
  const toggles = SWITCH_LABELS.map((l, i) => {
    const x = 74 + (i % 4) * 30, y = 170 + Math.floor(i / 4) * 60;
    const on = f.alarmOff && SWITCH_ON.includes(l);
    return `<rect x="${x}" y="${y}" width="18" height="34" rx="4" fill="#222" stroke="#888"/>
      <rect x="${x + 3}" y="${on ? y + 3 : y + 17}" width="12" height="14" rx="3" fill="${on ? "#7ad07a" : "#bbb"}"/>
      <text x="${x + 9}" y="${y + 48}" font-size="11" text-anchor="middle" fill="#ddd">${l}</text>`;
  }).join("");
  const lasers = f.alarmOff
    ? ""
    : [[300, 200, 500, 260], [300, 260, 500, 200], [300, 320, 500, 300], [300, 300, 500, 340], [300, 370, 500, 370]]
        .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ff2a2a" stroke-width="2.5" opacity="0.85"/>`)
        .join("");
  return wall("서쪽 · 경보 장치", `
    <g data-hotspot="alarm">
      <rect x="54" y="112" width="148" height="190" rx="6" fill="#1a1c20" stroke="#6a6f78" stroke-width="4"/>
      <text x="128" y="138" font-size="14" text-anchor="middle" fill="#ddd">경보 장치</text>
      <circle cx="180" cy="132" r="7" fill="${f.alarmOff ? "#3ad04a" : "#ff2a2a"}"/>
      ${toggles}
    </g>
    <g data-hotspot="pedestal">
      <rect x="296" y="190" width="8" height="206" fill="#333"/><rect x="496" y="190" width="8" height="206" fill="#333"/>
      <rect x="350" y="290" width="100" height="106" fill="#e8e1d0" stroke="#8a8270" stroke-width="2"/>
      <rect x="340" y="282" width="120" height="12" fill="#d8b35a"/>
      <rect x="362" y="214" width="76" height="68" fill="#bcd8e8" opacity="0.3" stroke="#c9a24a" stroke-width="2"/>
      ${f.knobTaken ? "" : `<circle cx="400" cy="256" r="18" fill="#2b2d31" stroke="#c9a24a" stroke-width="3"/><rect x="396" y="240" width="8" height="32" fill="#55595f"/>`}
      ${lasers}
    </g>
    ${photoFrame(s, a, 560, 70, 90, 76)}
    ${photoFrame(s, b, 660, 70, 90, 76)}
    ${photoFrame(s, c, 610, 168, 90, 76)}
    <g data-hotspot="armchair">
      <rect x="580" y="268" width="150" height="80" rx="20" fill="#6a1f2a" stroke="#3a0f14" stroke-width="3"/>
      <rect x="566" y="320" width="178" height="50" rx="14" fill="#7a2a34" stroke="#3a0f14" stroke-width="3"/>
      <rect x="590" y="366" width="10" height="30" fill="#c9a24a"/><rect x="710" y="366" width="10" height="30" fill="#c9a24a"/>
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
    "마지막 숫자가 맞물리자 황금 무늬가 둘로 갈라지며 비밀 벽이 천천히 열렸다. 눈부신 아침 햇살과 함께 풀 냄새, 새소리가 금고 안으로 쏟아져 들어온다. 그 너머는 저택 뒤편의 정원 — 마침내 H의 저택을 빠져나왔다!",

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
          <p>마지막 방까지 와 주었구려, 손님.</p>
          <p>여기가 내 금고이자 서재요. 벽의 사진 아홉 장은 손님을 위해 준비한 아홉 방이라오.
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
        desc: "서랍 손잡이 위에 시간을 입력하는 작은 번호판이 달려 있다. 책상 위 무언가가 가리키는 시간을 넣으면 될 것 같다.",
        answer: DRAWER_CODE,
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
        if (ctx.has("phoneDial")) return ctx.say("가방에서 전화 다이얼 원판을 선택한 뒤 전화기를 눌러보자.");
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
      const pins: [number, number][] = [[178, 92], [112, 66], [96, 240], [66, 172], [226, 134]];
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
          ${pins.map(([x, y], i) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 16}" stroke="#2a2a2a" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="2.5" fill="#2a2a2a"/>
            <rect x="${x + 6}" y="${y - 27}" width="${14 + PORTS[i].length * 9.4}" height="19" rx="5" fill="#fff8e6" stroke="#6b4a14" stroke-width="1.5"/>
            <text x="${x + 15}" y="${y - 13}" font-size="13" fill="#2a1f10" font-weight="bold">${PORTS[i]}</text>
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
        answer: GLOBE_CODE,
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
        if (ctx.has("goldKey")) return ctx.say("가방에서 황금 열쇠를 선택한 뒤 비밀 벽을 눌러보자.");
        return ctx.say("금빛 H 무늬가 새겨진 벽. 가운데가 살짝 갈라져 있고, 무늬 아래에 열쇠 구멍이 있다.");
      }
      openLock(ctx, {
        id: "vaultFinal",
        kind: "dial",
        title: "비밀 벽 — 여덟 자리 다이얼",
        desc: `다이얼 위 금판에 새겨진 글:<br/><i>「지나온 방들이 순서대로 들려주는 글자를,<br/>이 서재의 전화기로 걸어라.」</i>${seenTable(ctx.state)}${ctx.flag("phoneFixed") ? `<p class="small-note">전화기 다이얼: 2 ABC · 3 DEF · 4 GHI · 5 JKL · 6 MNO · 7 PQRS · 8 TUV · 9 WXYZ</p>` : ""}`,
        answer: FINAL_CODE,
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
        ${svg(`${goldBar(20, 150, "2", true, 1.3)}${goldBar(120, 150, "7", false, 1.3)}${goldBar(220, 150, "3", true, 1.3)}
          ${goldBar(70, 105, "5", true, 1.3)}${goldBar(170, 105, "4", false, 1.3)}
          ${goldBar(120, 60, "8", true, 1.3)}`, "0 0 330 210")}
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
        answer: CABINET_WORD,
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
      ctx.say("금빛 조각상. 받침에 'H'. 얼굴은 미소 짓고 있지만 눈은 어딘가 장난스럽다.");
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
        if (ctx.has("dialKnob")) return ctx.say("가방에서 다이얼 손잡이를 선택한 뒤 벽금고를 눌러보자.");
        return ctx.say("벽에 박힌 작은 금고. 다이얼 손잡이가 뽑혀 나가 구멍만 남아 있다.");
      }
      openLock(ctx, {
        id: "vaultSafe",
        kind: "rotary",
        title: "벽금고 다이얼",
        desc: "눈금 0~39. 메달이 가리키는 방향으로 돌려 그 숫자에서 「멈추기」. 세 번 멈춘 뒤 「열기」를 누르면 된다.",
        max: SAFE_MAX,
        answer: SAFE_CODE,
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
        answer: SWITCH_ON,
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
    tagline: "지나온 아홉 방이 남긴 마지막 수수께끼",
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.drawerOpen)
      return [
        "북쪽 책상 위를 잘 봐. 서랍 번호판은 '시간'을 받는다네.",
        "책상 위 주머니 시계가 멈춘 시간이 바로 서랍 번호야. 시·분을 두 자리씩 넣으면 돼.",
        "주머니 시계는 7시 45분에 멈췄어. 북쪽 책상 서랍 번호판에 0745를 눌러.",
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
        "진짜 금덩이는 2·3·5·8번. 서쪽 경보 스위치 판에서 2, 3, 5, 8번 스위치만 켜.",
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
        "VENEZIA·AMSTERDAM·USHUAIA·LIMA·TOKYO → 동쪽 유리장 자물쇠에 VAULT를 맞춰.",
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
        "손전등을 선택한 채 보라색 렌즈를 누르면 보랏빛 손전등이 된다.",
      ];
    if (!f.knobOn)
      return [
        "손잡이가 빠진 금고가 하나 있었지?",
        "다이얼 손잡이는 남쪽 벽금고의 빈 구멍에 맞아.",
        "다이얼 손잡이를 선택하고 남쪽 벽금고를 눌러 끼워.",
      ];
    if (!f.safeOpen)
      return [
        "동쪽 유리장의 메달과 카드 「시상대는 언제나 1등부터 오른다」를 떠올려 봐.",
        "금·은·동 순서로, 메달의 화살표는 돌리는 방향(⟳ 오른쪽, ⟲ 왼쪽), 숫자는 멈출 눈금이야.",
        "남쪽 벽금고 다이얼: 오른쪽(⟳)으로 12 → 왼쪽(⟲)으로 25 → 오른쪽(⟳)으로 33.",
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
        "전화 다이얼 원판을 선택하고 북쪽 책상 위 전화기를 눌러.",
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
        "지구본 받침 방향 자물쇠: ↑ → ↑ ← ↓ → ↑ → ↓ (URULDRURD).",
      ];
    if (!f.keyTaken)
      return [
        "지구본 받침 서랍이 열렸어.",
        "북쪽 지구본 받침 서랍을 다시 눌러 안을 확인해.",
        "지구본 받침 서랍을 눌러 황금 열쇠를 가져가.",
      ];
    if (!f.wallKeyed)
      return has("goldKey")
        ? [
            "H 무늬가 새겨진 열쇠라… H 무늬가 새겨진 벽이 있었지.",
            "북쪽 비밀 벽 무늬 아래에 열쇠 구멍이 있어.",
            "황금 열쇠를 선택하고 북쪽 비밀 벽을 눌러.",
          ]
        : [
            "아직 챙기지 못한 열쇠가 있어.",
            "북쪽 지구본 받침 서랍을 확인해 봐.",
            "지구본 받침 서랍에서 황금 열쇠를 꺼낸 뒤 북쪽 비밀 벽에 꽂아.",
          ];
    return [
      "비밀 벽 금판: 「지나온 방들이 순서대로 들려주는 글자를, 이 서재의 전화기로 걸어라」.",
      "사진 뒷면 글자를 Ⅱ~Ⅸ 순서로 읽으면 영어 단어가 돼(Ⅰ은 ★라 빼). 그 글자들을 전화기 다이얼에서 글자가 적힌 숫자로 바꿔.",
      "글자는 SUNLIGHT → 전화 숫자 7·8·6·5·4·4·4·8. 북쪽 비밀 벽 다이얼에 78654448을 맞춰.",
    ];
  },
};
