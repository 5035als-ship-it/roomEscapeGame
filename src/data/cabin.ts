import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { toCabin } from "./story";
import { finish, floorBoards, objects, sceneDefs, shade, type Look } from "../engine/scenery";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 매듭판의 매듭들 (왼쪽 위부터). 시험 상자 스위치 이름과 같다 */
export const KNOTS = [
  { name: "꼬마 매듭", desc: "줄 끝에 작은 혹을 만든다." },
  { name: "토끼 매듭", desc: "줄 끝에 미끄러지지 않는 고리를 만든다." },
  { name: "악수 매듭", desc: "두 줄의 끝을 서로 잇는다." },
  { name: "8자매듭", desc: "숫자 8 모양으로 꼬아 줄 끝을 막는다." },
  { name: "덜렁이 매듭", desc: "악수 매듭을 잘못 묶은 것. 잘 풀린다." },
  { name: "코알라 매듭", desc: "기둥에 두 번 감아 묶는다." },
];
/** 선장 일기: 고리를 만드는 매듭, 숫자를 닮은 매듭, 기둥에 감는 매듭 */
export const KNOT_ANSWER = ["토끼 매듭", "8자매듭", "코알라 매듭"];

/** 지도의 뱃길 (지도 기준 방향, 북쪽이 위) */
export const ROUTE = ["북", "동", "동", "남", "동", "북", "북"] as const;
/** 나침반이 알려 주는 배 앞쪽 방향 */
export const BOW = "동";
const COMPASS = ["북", "동", "남", "서"];
const CLOCKWISE_ARROWS = ["U", "R", "D", "L"]; // ↑ → ↓ ←
/** 서랍 방향 자물쇠: ↑ = 배 앞쪽 기준으로 바꾼 뱃길 */
export const ROUTE_CODE = ROUTE.map((d) => CLOCKWISE_ARROWS[(COMPASS.indexOf(d) - COMPASS.indexOf(BOW) + 4) % 4]).join(""); // "LUURULL"

/** 지도 격자: 가로줄 = 위도 (아래부터), 세로줄 = 경도 (왼쪽부터) */
export const LAT = ["46°45′", "47°00′", "47°15′", "47°30′", "47°45′"];
export const LON = ["08°30′", "08°36′", "08°42′", "08°48′", "08°54′", "09°00′"];
/** 항구 위치 (세로줄, 가로줄) */
export const PORT = { c: 1, r: 1 };
const STEP: Record<string, [number, number]> = { 북: [0, 1], 남: [0, -1], 동: [1, 0], 서: [-1, 0] };
/** 뱃길이 지나는 점들 (항구부터 섬까지) */
export const ROUTE_POINTS: { c: number; r: number }[] = ROUTE.reduce(
  (pts, d) => {
    const p = pts[pts.length - 1];
    return [...pts, { c: p.c + STEP[d][0], r: p.r + STEP[d][1] }];
  },
  [PORT]
);
/** 찢겨 나간 지도 귀퉁이는 이 세로줄 위치 오른쪽 */
const TEAR_C = 2.5;
const ISLAND = ROUTE_POINTS[ROUTE_POINTS.length - 1];
/** 쇠문 숫자 자물쇠: 섬의 위도·경도 숫자 8개 */
export const COORD_CODE = (LAT[ISLAND.r] + LON[ISLAND.c]).replace(/\D/g, ""); // "47300854"

/** 깃발 글자표: 글자 → 깃발 무늬 */
type FlagPattern = "solid" | "hsplit" | "vsplit" | "cross" | "diag" | "border" | "stripes" | "saltire";
export interface FlagSpec { a: string; b: string; p: FlagPattern }
const C = { R: "#c8372d", Y: "#e8c440", B: "#2f5fb0", W: "#f2efe6", K: "#222222" };
export const FLAGS: Record<string, FlagSpec> = {
  등: { a: C.Y, b: C.Y, p: "solid" },
  파: { a: C.B, b: C.W, p: "hsplit" },
  별: { a: C.B, b: C.W, p: "border" },
  항: { a: C.R, b: C.W, p: "vsplit" },
  닻: { a: C.W, b: C.R, p: "cross" },
  섬: { a: C.Y, b: C.K, p: "diag" },
  보: { a: C.B, b: C.Y, p: "stripes" },
  도: { a: C.B, b: C.W, p: "saltire" },
  바: { a: C.Y, b: C.B, p: "vsplit" },
  구: { a: C.R, b: C.Y, p: "hsplit" },
  물: { a: C.B, b: C.B, p: "solid" },
  다: { a: C.R, b: C.Y, p: "border" },
  대: { a: C.K, b: C.W, p: "stripes" },
};
/** 보물 상자 다이얼에 새겨진 글자 (깃발 글자표와 같은 13개, 섞인 순서) */
export const CHEST_ALPHABET = ["등", "파", "별", "항", "닻", "섬", "보", "도", "바", "구", "물", "다", "대"];
/** 등대 깃대에 걸린 깃발 (위에서 아래로) = 보물 상자 단어 */
export const LIGHTHOUSE_WORD = ["바", "다", "별", "섬"];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/** 깃발 하나 (x, y 왼쪽 위) */
export function flagSvg(f: FlagSpec, x: number, y: number, w: number, h: number) {
  const r = (xx: number, yy: number, ww: number, hh: number, c: string) => `<rect x="${xx}" y="${yy}" width="${ww}" height="${hh}" fill="${c}"/>`;
  let inner = "";
  switch (f.p) {
    case "solid": inner = r(x, y, w, h, f.a); break;
    case "hsplit": inner = r(x, y, w, h / 2, f.a) + r(x, y + h / 2, w, h / 2, f.b); break;
    case "vsplit": inner = r(x, y, w / 2, h, f.a) + r(x + w / 2, y, w / 2, h, f.b); break;
    case "cross": inner = r(x, y, w, h, f.a) + r(x + w * 0.4, y, w * 0.2, h, f.b) + r(x, y + h * 0.38, w, h * 0.24, f.b); break;
    case "diag": inner = r(x, y, w, h, f.b) + `<polygon points="${x},${y} ${x + w},${y} ${x},${y + h}" fill="${f.a}"/>`; break;
    case "border": inner = r(x, y, w, h, f.a) + r(x + w * 0.28, y + h * 0.28, w * 0.44, h * 0.44, f.b); break;
    case "stripes": inner = r(x, y, w, h, f.a) + r(x, y + h / 3, w, h / 3, f.b); break;
    case "saltire":
      inner = r(x, y, w, h, f.a) +
        `<path d="M${x} ${y} L${x + w} ${y + h} M${x + w} ${y} L${x} ${y + h}" stroke="${f.b}" stroke-width="${h * 0.18}"/>`;
      break;
  }
  return `${inner}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#111" stroke-width="1.5"/>`;
}

/** 깃발 글자표 (서랍 속) */
export function codebookSvg() {
  const cells = CHEST_ALPHABET.slice()
    .sort((a, b) => a.localeCompare(b, "ko"))
    .map((syl, i) => {
      const x = 20 + (i % 5) * 110;
      const y = 20 + Math.floor(i / 5) * 92;
      return `${flagSvg(FLAGS[syl], x, y, 70, 46)}<text x="${x + 35}" y="${y + 72}" font-size="20" text-anchor="middle" fill="#3b2a1a" font-weight="bold">${syl}</text>`;
    })
    .join("");
  return svg(`<rect width="560" height="300" fill="#efe3c6"/>${cells}`, "0 0 560 300");
}

/** 등대와 깃대 (망원경으로 본 모습) */
export function lighthouseSvg() {
  const flags = LIGHTHOUSE_WORD.map((s, i) => flagSvg(FLAGS[s], 262, 60 + i * 46, 58, 38)).join("");
  return svg(`
    <defs><radialGradient id="cabinTv" cx="50%" cy="50%" r="50%"><stop offset="80%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000"/></radialGradient></defs>
    <rect width="400" height="300" fill="#4b5f78"/>
    <rect y="210" width="400" height="90" fill="#1d3a52"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${i * 60 - 20} ${230 + (i % 3) * 14} q 15 -10 30 0 t 30 0" stroke="#9fc3d8" stroke-width="3" fill="none"/>`).join("")}
    <polygon points="120,210 200,210 185,70 135,70" fill="#efe6d2" stroke="#333" stroke-width="2"/>
    <rect x="135" y="110" width="50" height="22" fill="#c8372d"/><rect x="140" y="160" width="42" height="22" fill="#c8372d"/>
    <rect x="128" y="40" width="64" height="32" fill="#333"/><rect x="138" y="46" width="44" height="22" fill="#ffe9a0"/>
    <polygon points="124,40 196,40 160,18" fill="#c8372d"/>
    <line x1="255" y1="210" x2="255" y2="30" stroke="#3a2a1a" stroke-width="5"/>
    <line x1="255" y1="40" x2="330" y2="40" stroke="#3a2a1a" stroke-width="3"/>
    <line x1="258" y1="40" x2="258" y2="250" stroke="#555" stroke-width="1"/>
    ${flags}
    <rect width="400" height="300" fill="url(#cabinTv)"/>
    <circle cx="200" cy="150" r="148" fill="none" stroke="#000" stroke-width="6"/>`, "0 0 400 300");
}

/** 지도 그림. full 이면 찢긴 귀퉁이까지 붙은 모습 */
export function chartSvg(full: boolean, x = 0, y = 0, w = 520, h = 340) {
  const px = (c: number) => x + 70 + c * ((w - 100) / 5);
  const py = (r: number) => y + h - 40 - r * ((h - 80) / 4);
  const tearX = px(TEAR_C);
  const grid =
    LON.map((l, c) => `<line x1="${px(c)}" y1="${py(0)}" x2="${px(c)}" y2="${py(4)}" stroke="#7a6a4a" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="${px(c)}" y="${y + h - 12}" font-size="17" font-weight="bold" text-anchor="middle" fill="#5a3a1a">${l}</text>`).join("") +
    LAT.map((l, r) => `<line x1="${px(0)}" y1="${py(r)}" x2="${px(5)}" y2="${py(r)}" stroke="#7a6a4a" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="${x + 4}" y="${py(r) + 6}" font-size="17" font-weight="bold" fill="#5a3a1a">${l}</text>`).join("");
  const pts = full ? ROUTE_POINTS : ROUTE_POINTS.filter((p) => p.c <= TEAR_C);
  let route = `<polyline points="${pts.map((p) => `${px(p.c)},${py(p.r)}`).join(" ")}" fill="none" stroke="#a0281e" stroke-width="4" stroke-linejoin="round"/>`;
  if (!full) {
    const last = pts[pts.length - 1];
    route += `<line x1="${px(last.c)}" y1="${py(last.r)}" x2="${tearX}" y2="${py(last.r)}" stroke="#a0281e" stroke-width="4"/>`;
  }
  // 한 칸마다 작은 화살촉
  const heads = (full ? ROUTE : ROUTE.slice(0, pts.length - 1))
    .map((d, i) => {
      const a = ROUTE_POINTS[i];
      const b = ROUTE_POINTS[i + 1];
      const mx = (px(a.c) + px(b.c)) / 2;
      const my = (py(a.r) + py(b.r)) / 2;
      const rot = { 북: -90, 동: 0, 남: 90, 서: 180 }[d];
      return `<polygon points="-7,-6 7,0 -7,6" fill="#a0281e" transform="translate(${mx} ${my}) rotate(${rot})"/>`;
    })
    .join("");
  const port = `<circle cx="${px(PORT.c)}" cy="${py(PORT.r)}" r="9" fill="#3b2a1a"/><text x="${px(PORT.c)}" y="${py(PORT.r) + 24}" font-size="13" text-anchor="middle" fill="#3b2a1a">⚓ 항구</text>`;
  const island = full
    ? `<ellipse cx="${px(ISLAND.c)}" cy="${py(ISLAND.r)}" rx="26" ry="14" fill="#c9a66a" stroke="#5a3a1a" stroke-width="2"/>
       <path d="M${px(ISLAND.c) - 7} ${py(ISLAND.r) - 7} l14 14 M${px(ISLAND.c) + 7} ${py(ISLAND.r) - 7} l-14 14" stroke="#a0281e" stroke-width="3"/>
       <text x="${px(ISLAND.c)}" y="${py(ISLAND.r) - 20}" font-size="13" text-anchor="middle" fill="#3b2a1a">섬</text>`
    : "";
  const rose = `<g transform="translate(${(px(0) + px(1)) / 2} ${y + 66})">
      <polygon points="0,-28 7,0 0,6 -7,0" fill="#a0281e"/><polygon points="0,28 7,0 0,-6 -7,0" fill="#5a3a1a"/>
      <text y="-32" font-size="14" text-anchor="middle" fill="#3b2a1a" font-weight="bold">북</text></g>`;
  const missing = full
    ? `<path d="M${tearX} ${y} l-6 30 l8 26 l-7 40 l9 50 l-6 44 l7 60 l-5 ${h - 250}" fill="none" stroke="#8a6a3a" stroke-width="2" stroke-dasharray="3 3"/>`
    : `<path d="M${tearX} ${y} l-6 30 l8 26 l-7 40 l9 50 l-6 44 l7 60 l-5 ${h - 250} L${x + w} ${y + h} L${x + w} ${y} Z" fill="#2a1a10"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9d9b0" stroke="#5a3a1a" stroke-width="3"/>
    ${grid}${route}${heads}${port}${island}${rose}${missing}`;
}

/** 나침반 (선장이 키 앞에서 내려다본 모습: 위쪽 빨간 선 = 배 앞쪽) */
export function compassSvg(needle: boolean) {
  const rot = needle ? -COMPASS.indexOf(BOW) * 90 : 37;
  const letters = COMPASS.map((d, i) => {
    const a = (i * Math.PI) / 2;
    // 글자는 방향판과 함께 돌지만 똑바로 서 있게
    return `<g transform="translate(${Math.sin(a) * 60} ${-Math.cos(a) * 60}) rotate(${-rot})"><text y="8" font-size="24" text-anchor="middle" fill="#2a1d10" font-weight="bold">${d}</text></g>`;
  }).join("");
  const ticks = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    return `<line x1="${Math.sin(a) * 92}" y1="${-Math.cos(a) * 92}" x2="${Math.sin(a) * (i % 4 ? 86 : 80)}" y2="${-Math.cos(a) * (i % 4 ? 86 : 80)}" stroke="#2a1d10" stroke-width="2"/>`;
  }).join("");
  return svg(`
    <g transform="translate(130 142)">
      <circle r="120" fill="#8a6a2a" stroke="#4a3010" stroke-width="6"/>
      <circle r="100" fill="#f1e6c8"/>
      <g transform="rotate(${rot})">${ticks}${letters}
        ${needle ? `<polygon points="0,-60 8,0 0,8 -8,0" fill="#c8372d"/><polygon points="0,60 8,0 0,-8 -8,0" fill="#333"/><circle r="6" fill="#c99a48"/>` : ""}
      </g>
      <line x1="0" y1="-122" x2="0" y2="-96" stroke="#d01010" stroke-width="5"/>
      <text y="-128" font-size="13" text-anchor="middle" fill="#ffd0c0">배 앞쪽</text>
    </g>`, "0 0 260 280");
}

/** 매듭 하나의 그림 (대충 생긴 모양) */
function knotDoodle(i: number, x: number, y: number) {
  const s = `stroke="#d9c08a" stroke-width="5" fill="none" stroke-linecap="round"`;
  const shapes = [
    `<path d="M${x - 30} ${y} L${x - 6} ${y}" ${s}/><circle cx="${x}" cy="${y}" r="7" fill="#d9c08a"/><path d="M${x + 6} ${y} L${x + 30} ${y}" ${s}/>`,
    `<path d="M${x} ${y - 30} L${x} ${y - 6}" ${s}/><ellipse cx="${x}" cy="${y + 12}" rx="14" ry="18" ${s}/>`,
    `<path d="M${x - 30} ${y - 6} Q${x} ${y - 20} ${x + 30} ${y - 6} M${x - 30} ${y + 6} Q${x} ${y + 20} ${x + 30} ${y + 6}" ${s}/><path d="M${x - 8} ${y - 12} Q${x} ${y + 12} ${x + 8} ${y - 12}" ${s}/>`,
    `<path d="M${x} ${y - 30} C${x + 22} ${y - 20} ${x - 22} ${y} ${x} ${y} C${x + 22} ${y} ${x - 22} ${y + 20} ${x} ${y + 30}" ${s}/>`,
    `<path d="M${x - 30} ${y - 6} Q${x} ${y - 20} ${x + 30} ${y + 6} M${x - 30} ${y + 6} Q${x} ${y + 20} ${x + 30} ${y - 6}" ${s}/>`,
    `<rect x="${x - 6}" y="${y - 30}" width="12" height="60" fill="#5a3a1a"/><path d="M${x - 26} ${y - 6} L${x + 10} ${y - 10} M${x - 10} ${y + 10} L${x + 26} ${y + 6}" ${s}/>`,
  ];
  return shapes[i];
}

export function knotBoardSvg(x: number, y: number, w: number, h: number, withText: boolean) {
  const cw = w / 3;
  const ch = h / 2;
  const cells = KNOTS.map((k, i) => {
    const cx = x + (i % 3) * cw + cw / 2;
    const cy = y + Math.floor(i / 3) * ch + ch / 2 - (withText ? 14 : 4);
    return `${knotDoodle(i, cx, cy)}
      <text x="${cx}" y="${cy + 46}" font-size="${withText ? 15 : 10}" text-anchor="middle" fill="#f1e6d2">${k.name}</text>
      ${withText ? `<text x="${cx}" y="${cy + 66}" font-size="11" text-anchor="middle" fill="#cdbb94">${k.desc}</text>` : ""}`;
  }).join("");
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#2e4a3a" stroke="#6b4a14" stroke-width="8"/>${cells}`;
}

/* ───────────────────────── 장면 ───────────────────────── */

const LOOK: Look = { light: "#ffcf88", lightPower: 0.3, lightX: 380, edge: "#0a0502", edgePower: 0.6, tagBg: "#1a0e06", tagFg: "#f6e7cc", tagY: 46 };

function wall(label: string, inner: string) {
  const planks = Array.from({ length: 12 }, (_, i) => `<rect x="0" y="${i * 34}" width="800" height="32" fill="#5a3b24" opacity="${0.75 + ((i * 7) % 5) * 0.06}"/>`).join("");
  const nails = Array.from({ length: 12 }, (_, i) => `<circle cx="${40 + ((i * 3) % 4) * 200}" cy="${17 + i * 34}" r="2" fill="#2a1a10"/>`).join("");
  return svg(`${sceneDefs("cb", LOOK)}
    <rect width="800" height="400" fill="#3a2414"/>${planks}${nails}
    <path d="M0 0 L800 0 L800 40 Q400 70 0 40 Z" fill="#2a1a0e"/>
    ${[120, 400, 680].map((xx) => `<rect x="${xx - 14}" y="0" width="28" height="400" fill="#2e1d10" opacity="0.8"/>`).join("")}
    <rect y="400" width="800" height="100" fill="#4a3522"/>${floorBoards(404, "#1e140c", 0.7)}
    <rect y="394" width="800" height="10" fill="#1a0f08"/>
    ${shade("cb")}${objects("cb", inner)}${finish("cb", label, LOOK)}`);
}

function northScene(s: GameState) {
  const needle = !!s.flags.needleIn;
  return wall("배 앞쪽 · 운전대와 둥근 창", `
    <g data-hotspot="porthole">
      <circle cx="150" cy="170" r="74" fill="#c99a48" stroke="#5a3a10" stroke-width="6"/>
      <circle cx="150" cy="170" r="58" fill="#33455c"/>
      <clipPath id="cabinPort"><circle cx="150" cy="170" r="58"/></clipPath>
      <rect x="92" y="180" width="116" height="50" fill="#1d3a52" clip-path="url(#cabinPort)"/>
      <path d="M96 186 q 14 -12 28 0 t 28 0 t 28 0 t 26 0" stroke="#9fc3d8" stroke-width="3" fill="none"/>
      <path d="M100 206 q 14 -10 28 0 t 28 0 t 28 0 t 22 0" stroke="#9fc3d8" stroke-width="2" fill="none" opacity="0.7"/>
      <rect x="182" y="150" width="6" height="28" fill="#efe6d2"/><rect x="180" y="146" width="10" height="5" fill="#ffe9a0"/>
      ${Array.from({ length: 8 }, (_, i) => `<circle cx="${150 + Math.cos((i * Math.PI) / 4) * 66}" cy="${170 + Math.sin((i * Math.PI) / 4) * 66}" r="4" fill="#5a3a10"/>`).join("")}
    </g>
    <g data-hotspot="telescope">
      <line x1="290" y1="396" x2="310" y2="300" stroke="#4a3018" stroke-width="5"/>
      <line x1="330" y1="396" x2="310" y2="300" stroke="#4a3018" stroke-width="5"/>
      <line x1="310" y1="396" x2="310" y2="300" stroke="#4a3018" stroke-width="5"/>
      <g transform="rotate(-24 310 296)"><rect x="250" y="286" width="120" height="20" rx="4" fill="#c99a48" stroke="#5a3a10" stroke-width="2"/>
        <rect x="236" y="290" width="18" height="12" fill="#a07a30"/><rect x="368" y="282" width="14" height="28" rx="3" fill="#a07a30"/></g>
    </g>
    <g data-hotspot="wheel">
      <rect x="470" y="300" width="40" height="96" fill="#4a2e18" stroke="#1a0f08" stroke-width="3"/>
      <circle cx="490" cy="230" r="70" fill="none" stroke="#6b4220" stroke-width="12"/>
      ${Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return `<line x1="490" y1="230" x2="${490 + Math.cos(a) * 96}" y2="${230 + Math.sin(a) * 96}" stroke="#6b4220" stroke-width="8" stroke-linecap="round"/>`;
      }).join("")}
      <circle cx="490" cy="230" r="16" fill="#c99a48" stroke="#4a3010" stroke-width="3"/>
    </g>
    <g data-hotspot="compass">
      <rect x="610" y="300" width="70" height="96" fill="#5a3a22" stroke="#1a0f08" stroke-width="3"/>
      <path d="M600 300 Q645 250 690 300 Z" fill="#c99a48" stroke="#5a3a10" stroke-width="3"/>
      <ellipse cx="645" cy="300" rx="34" ry="8" fill="${needle ? "#f1e6c8" : "#a89a7a"}"/>
      ${needle ? `<line x1="630" y1="300" x2="660" y2="300" stroke="#c8372d" stroke-width="3"/>` : ""}
      <circle cx="604" cy="318" r="10" fill="#2a5a2a"/><circle cx="686" cy="318" r="10" fill="#8a2020"/>
    </g>
    <g data-hotspot="shipBell">
      <rect x="716" y="110" width="40" height="8" fill="#4a2e18"/>
      <path d="M720 118 Q722 150 712 170 L760 170 Q750 150 752 118 Z" fill="#d9a838" stroke="#6b4a14" stroke-width="3"/>
      <circle cx="736" cy="176" r="5" fill="#6b4a14"/>
      <line x1="736" y1="180" x2="736" y2="220" stroke="#d9c08a" stroke-width="3"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const drawerOpen = !!s.flags.drawerOpen;
  const fixed = !!s.flags.chartFixed;
  return wall("배 오른쪽 · 지도 탁자", `
    <g data-hotspot="lantern">
      <line x1="660" y1="40" x2="660" y2="100" stroke="#222" stroke-width="3"/>
      <rect x="640" y="100" width="40" height="56" rx="6" fill="#3a3a40" stroke="#111" stroke-width="2"/>
      <rect x="648" y="108" width="24" height="40" fill="#ffd27a"/>
      <circle cx="660" cy="128" r="40" fill="#ffd27a" opacity="0.12"/>
    </g>
    <g data-hotspot="bottleShip">
      <rect x="60" y="150" width="190" height="10" fill="#4a2e18"/>
      <ellipse cx="150" cy="130" rx="70" ry="22" fill="#9fd6c8" opacity="0.35" stroke="#cfeee6" stroke-width="2"/>
      <rect x="216" y="122" width="22" height="14" rx="3" fill="#9fd6c8" opacity="0.5"/><rect x="236" y="124" width="10" height="10" fill="#8a5a2a"/>
      <path d="M115 140 L185 140 L175 150 L125 150 Z" fill="#6b3a1a"/>
      <polygon points="150,112 150,138 172,136" fill="#f2efe6"/><polygon points="140,118 140,138 124,136" fill="#f2efe6"/>
    </g>
    <rect x="140" y="250" width="440" height="20" fill="#5a3a22" stroke="#1a0f08" stroke-width="3"/>
    <rect x="160" y="270" width="18" height="126" fill="#3a2414"/><rect x="542" y="270" width="18" height="126" fill="#3a2414"/>
    <g data-hotspot="chart" transform="translate(210 214) scale(0.5 0.105)">
      ${chartSvg(fixed, 0, 0, 300, 340)}
    </g>
    ${fixed ? "" : `<polygon points="212,214 362,214 366,250 208,250" fill="none" stroke="#e9d9b0" stroke-width="2" opacity="0.5"/>`}
    <g data-hotspot="logbook">
      <rect x="420" y="226" width="80" height="26" rx="3" fill="#6b1f1f" stroke="#2a0a0a" stroke-width="2"/>
      <rect x="424" y="222" width="74" height="6" fill="#efe3c6"/>
      <line x1="440" y1="230" x2="440" y2="252" stroke="#c99a48" stroke-width="2"/>
    </g>
    <g data-hotspot="drawer">
      ${drawerOpen
        ? `<rect x="250" y="270" width="220" height="60" fill="#2a1a10" stroke="#1a0f08" stroke-width="3"/>
           <rect x="236" y="300" width="248" height="40" fill="#6b4422" stroke="#1a0f08" stroke-width="3"/>
           <rect x="290" y="284" width="90" height="22" fill="#efe3c6"/>
           <line x1="300" y1="290" x2="370" y2="290" stroke="#8a7a5a" stroke-width="2"/><line x1="300" y1="298" x2="360" y2="298" stroke="#8a7a5a" stroke-width="2"/>`
        : `<rect x="250" y="272" width="220" height="46" fill="#6b4422" stroke="#1a0f08" stroke-width="3"/>
           <circle cx="360" cy="295" r="14" fill="#c99a48" stroke="#5a3a10" stroke-width="2"/>
           <text x="360" y="300" font-size="13" text-anchor="middle" fill="#3a2414">✥</text>`}
    </g>
    <g data-hotspot="barrel">
      <ellipse cx="660" cy="396" rx="50" ry="10" fill="#1a0f08"/>
      <path d="M612 300 Q604 348 614 396 L706 396 Q716 348 708 300 Z" fill="#7a4a24" stroke="#2a1a10" stroke-width="3"/>
      <rect x="608" y="318" width="104" height="6" fill="#3a3a3a"/><rect x="608" y="372" width="104" height="6" fill="#3a3a3a"/>
      <ellipse cx="660" cy="300" rx="48" ry="10" fill="#8a5a2a" stroke="#2a1a10" stroke-width="3"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const unlocked = !!s.flags.hatchUnlocked;
  const open = !!s.flags.hatchOpen;
  const door = open
    ? `<rect x="320" y="120" width="160" height="276" fill="#101820"/>
       ${Array.from({ length: 7 }, (_, i) => `<rect x="350" y="${370 - i * 36}" width="100" height="8" fill="#5a3a22"/>`).join("")}
       <line x1="350" y1="120" x2="350" y2="396" stroke="#5a3a22" stroke-width="6"/><line x1="450" y1="120" x2="450" y2="396" stroke="#5a3a22" stroke-width="6"/>`
    : `<rect x="320" y="120" width="160" height="276" rx="10" fill="#4a3220" stroke="#1a0f08" stroke-width="5"/>
       ${[160, 250, 340].map((y) => `<rect x="320" y="${y}" width="160" height="10" fill="#2a1a10"/>`).join("")}
       ${[160, 250, 340].map((y) => [334, 466].map((x) => `<circle cx="${x}" cy="${y + 5}" r="3" fill="#c99a48"/>`).join("")).join("")}
       <rect x="344" y="192" width="112" height="40" rx="5" fill="#2a2a2a" stroke="#c99a48" stroke-width="2"/>
       ${Array.from({ length: 8 }, (_, i) => `<rect x="${350 + i * 13}" y="200" width="10" height="24" rx="2" fill="${unlocked ? "#7cf29a" : "#c9b98a"}"/>`).join("")}
       <circle cx="455" cy="290" r="12" fill="#1a0f08" stroke="#c99a48" stroke-width="3"/>`;
  return wall("배 뒤쪽 · 쇠문과 매듭판", `
    <rect x="310" y="110" width="180" height="12" fill="#6b4422"/>
    <g data-hotspot="hatch">${door}</g>
    <g data-hotspot="knotBoard">${knotBoardSvg(60, 90, 210, 150, false)}</g>
    <g data-hotspot="knotBox">
      <rect x="110" y="270" width="120" height="70" rx="6" fill="#3a3a40" stroke="#15151a" stroke-width="3"/>
      ${s.flags.knotsOpen
        ? `<rect x="118" y="278" width="104" height="54" fill="#15151a"/>${s.flags.needleTaken ? "" : `<polygon points="150,305 190,300 150,295" fill="#c8372d"/>`}`
        : Array.from({ length: 6 }, (_, i) => `<rect x="${120 + i * 17}" y="292" width="10" height="24" rx="3" fill="#8a8a92"/><circle cx="${125 + i * 17}" cy="${i % 2 ? 310 : 298}" r="5" fill="#ddd"/>`).join("")}
      <text x="170" y="356" font-size="12" text-anchor="middle" fill="#f1e6d2" opacity="0.8">매듭 시험 상자</text>
    </g>
    <g data-hotspot="ropeCoil">
      <rect x="556" y="246" width="146" height="152" fill="transparent"/>
      ${[0, 1, 2, 3].map((i) => `<ellipse cx="620" cy="${386 - i * 9}" rx="${60 - i * 4}" ry="12" fill="none" stroke="#c9a66a" stroke-width="7"/>`).join("")}
      ${s.flags.ropeTaken ? "" : `<path d="M660 360 Q700 300 680 250" stroke="#c9a66a" stroke-width="6" fill="none"/>`}
    </g>
    <g data-hotspot="portrait">
      <rect x="560" y="90" width="120" height="140" fill="#6b4a14"/>
      <rect x="570" y="100" width="100" height="120" fill="#3a4a5a"/>
      <circle cx="620" cy="146" r="20" fill="#d9b48a"/>
      <path d="M592 132 L648 132 L640 118 L600 118 Z" fill="#1a1a2a"/>
      <path d="M594 220 Q620 160 646 220 Z" fill="#1a2a4a"/>
      <path d="M601 150 Q602 172 620 172 Q638 172 639 150 Q632 160 620 157 Q608 160 601 150 Z" fill="#1c1712"/><path d="M612 160 Q620 164 628 160" stroke="#a8705a" stroke-width="2" fill="none"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const chestOpen = !!s.flags.chestOpen;
  return wall("배 왼쪽 · 그물 침대와 보물 상자", `
    <g data-hotspot="beam">
      <rect x="0" y="60" width="800" height="26" fill="#2a1a0e"/>
      ${s.flags.pieceTaken ? "" : `<polygon points="520,62 568,58 574,86 516,90" fill="#e9d9b0" stroke="#5a3a1a" stroke-width="2"/><path d="M530 72 L560 76" stroke="#a0281e" stroke-width="3"/>`}
    </g>
    <g data-hotspot="hammock">
      <line x1="120" y1="86" x2="180" y2="200" stroke="#c9a66a" stroke-width="4"/>
      <line x1="460" y1="86" x2="410" y2="200" stroke="#c9a66a" stroke-width="4"/>
      <path d="M180 200 Q295 300 410 200 Q295 250 180 200 Z" fill="#c8b48a" stroke="#6b5a3a" stroke-width="3"/>
      ${Array.from({ length: 6 }, (_, i) => `<line x1="${200 + i * 36}" y1="${206 + Math.sin(i / 1.6) * 30}" x2="${206 + i * 36}" y2="${240 + Math.sin(i / 1.6) * 20}" stroke="#8a7a5a" stroke-width="2"/>`).join("")}
      ${s.flags.hookTaken ? "" : `<path d="M300 236 q 0 16 -12 16 q -10 0 -10 -8" stroke="#9aa0a8" stroke-width="5" fill="none"/><line x1="300" y1="236" x2="300" y2="222" stroke="#9aa0a8" stroke-width="5"/>`}
    </g>
    <g data-hotspot="chest">
      ${chestOpen
        ? `<rect x="480" y="300" width="200" height="96" fill="#6b3a1a" stroke="#2a1408" stroke-width="3"/>
           <path d="M480 300 L500 220 L700 220 L680 300 Z" fill="#7a4420" stroke="#2a1408" stroke-width="3"/>
           <rect x="490" y="296" width="180" height="16" fill="#2a1408"/>
           <circle cx="530" cy="300" r="8" fill="#e8c440"/><circle cx="550" cy="304" r="8" fill="#e8c440"/><circle cx="640" cy="300" r="8" fill="#e8c440"/>
           ${s.flags.handleTaken ? "" : `<rect x="575" y="292" width="40" height="10" rx="4" fill="#c99a48"/>`}`
        : `<rect x="480" y="300" width="200" height="96" fill="#6b3a1a" stroke="#2a1408" stroke-width="3"/>
           <path d="M480 300 Q580 240 680 300 Z" fill="#7a4420" stroke="#2a1408" stroke-width="3"/>
           <rect x="480" y="296" width="200" height="10" fill="#c99a48"/>
           <rect x="555" y="296" width="50" height="40" rx="4" fill="#c99a48" stroke="#5a3a10" stroke-width="2"/>
           ${[0, 1, 2, 3].map((i) => `<rect x="${560 + i * 11}" y="306" width="9" height="20" fill="#3a2414"/>`).join("")}`}
    </g>
    <g data-hotspot="oilLamp">
      <rect x="696" y="164" width="64" height="92" fill="transparent"/>
      <rect x="720" y="200" width="16" height="50" fill="#4a2e18"/>
      <ellipse cx="728" cy="196" rx="16" ry="20" fill="#ffd27a" opacity="0.6"/>
      <circle cx="728" cy="196" r="36" fill="#ffd27a" opacity="0.1"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const cabin: Room = {
  id: "cabin",
  title: "폭풍의 선장실",
  intro: "삐걱삐걱… 방 전체가 파도에 흔들린다. H의 낡은 배, 선장실에 갇혔다. ◀ ▶ 로 둘러보자.",
  story: toCabin,
  startScene: "south",
  sceneLabels: { north: "배 앞쪽", east: "배 오른쪽", south: "배 뒤쪽", west: "배 왼쪽" },
  view3d: () => import("./cabin3d").then((m) => m.createCabin3D()),
  winMessage: "손잡이를 돌리자 쇠문이 열리고, 사다리 위로 배 타는 곳의 등불이 보인다. 선장실을 빠져나왔다!",

  items: {
    hook: { name: "쇠 갈고리", icon: "🪝", description: "작은 쇠 갈고리. 이것만으로는 손이 닿지 않는 곳에 쓸 수 없다." },
    rope: { name: "밧줄", icon: "🪢", description: "튼튼한 밧줄 한 토막." },
    grapple: { name: "갈고리 밧줄", icon: "⚓", description: "밧줄 끝에 갈고리를 묶었다. 높은 곳에 던져 걸 수 있다." },
    chartPiece: { name: "지도 조각", icon: "🗺️", description: "찢겨 나간 지도 귀퉁이. 붉은 뱃길이 이어지고 작은 섬이 그려져 있다." },
    needle: { name: "나침반 바늘", icon: "🧭", description: "자석으로 된 나침반 바늘. 빨간 끝이 북쪽을 가리킨다." },
    handle: { name: "쇠문 손잡이", icon: "🔩", description: "금색 십자 손잡이. 문의 빈 구멍에 꼭 맞을 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* ── 남쪽 ── */
    ropeCoil(ctx) {
      if (ctx.flag("ropeTaken")) return ctx.say("둘둘 말린 굵은 밧줄 더미. 더 쓸 만한 토막은 없다.");
      ctx.set("ropeTaken");
      ctx.give("rope");
      ctx.play("pickup");
      ctx.say("🪢 밧줄 더미에서 삐져나온 한 토막을 풀어 챙겼다.");
    },
    knotBoard(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>매듭판</h3>${svg(knotBoardSvg(10, 10, 600, 300, true), "0 0 620 320")}
        <p class="small-note">선원이라면 누구나 아는 여섯 가지 매듭.</p>
        <ul style="text-align:left;margin:6px 0 0 1em">${KNOTS.map((k) => `<li><b>${k.name}</b> — ${k.desc}</li>`).join("")}</ul>`);
      ctx.say("녹색 판에 여섯 가지 매듭이 묶여 있다.");
    },
    knotBox(ctx) {
      if (ctx.flag("knotsOpen")) {
        if (ctx.flag("needleTaken")) return ctx.say("시험 상자 안은 비어 있다.");
        ctx.set("needleTaken");
        ctx.give("needle");
        ctx.play("pickup");
        return ctx.say("🧭 시험 상자 안에서 나침반 바늘을 찾았다!");
      }
      openLock(ctx, {
        id: "cabinKnots",
        kind: "switches",
        title: "매듭 시험 상자",
        desc: "「선장이 일기에 적어 둔 세 매듭에만 스위치를 올려라.」",
        labels: KNOTS.map((k) => k.name),
        answer: KNOT_ANSWER,
        tone: "steel",
        onOpen: () => ctx.set("knotsOpen"),
        success: "딸깍! 시험 상자 뚜껑이 튀어 올랐다. 안에 무언가 보인다.",
        fail: "삐— 시험 상자가 고개를 젓듯 덜컥거린다.",
      });
    },
    portrait(ctx) {
      ctx.say("선장 모자를 쓴 젊은 H의 그림. 수염이 아직 까맣다.");
    },
    hatch(ctx) {
      if (ctx.flag("hatchOpen")) return ctx.win();
      if (!ctx.flag("hatchUnlocked")) {
        return openLock(ctx, {
          id: "cabinHatch",
          kind: "dial",
          title: "쇠문 숫자 자물쇠",
          desc: "위도 ○○°○○′ · 경도 ○○°○○′<br/>「내가 돌아갈 곳을 맞춰라.」",
          answer: COORD_CODE,
          tone: "brass",
          onOpen: () => ctx.set("hatchUnlocked"),
          success: "철컥! 숫자 자물쇠가 풀렸다. 그런데 문에 손잡이가 없다.",
          fail: "바퀴가 덜그럭거릴 뿐 열리지 않는다.",
        });
      }
      if (ctx.selected() === "handle") {
        ctx.consume("handle");
        ctx.set("hatchOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("handle")) return ctx.say("가방에서 쇠문 손잡이를 선택한 뒤 문을 눌러보자.");
      ctx.say("자물쇠는 풀렸지만 손잡이가 빠진 구멍만 있다. 돌릴 것이 필요하다.");
    },

    /* ── 서쪽 ── */
    hammock(ctx) {
      if (ctx.flag("hookTaken")) return ctx.say("파도에 맞춰 그물 침대가 천천히 흔들린다. 누우면 바로 잠들 것 같다.");
      ctx.set("hookTaken");
      ctx.give("hook");
      ctx.play("pickup");
      ctx.say("🪝 그물 침대 사이에 쇠 갈고리가 끼어 있었다.");
    },
    beam(ctx) {
      if (ctx.flag("pieceTaken")) return ctx.say("천장 나무 기둥. 아까 걸려 있던 종이는 이제 없다.");
      if (ctx.selected() === "grapple") {
        ctx.consume("grapple");
        ctx.set("pieceTaken");
        ctx.give("chartPiece");
        ctx.play("pickup");
        return ctx.say("🗺️ 갈고리 밧줄을 던져 천장 나무 기둥에 걸린 종이를 끌어내렸다. 찢긴 지도 조각이다!");
      }
      ctx.play("locked");
      if (ctx.has("grapple")) return ctx.say("가방에서 갈고리 밧줄을 선택한 뒤 천장 나무 기둥을 눌러보자.");
      if (ctx.has("hook") || ctx.has("rope")) return ctx.say("너무 높다. 무언가에 무언가를 묶어 던지면 닿을지도…");
      ctx.say("천장 나무 기둥 위에 누런 종이가 걸려 있다. 손이 닿지 않는다.");
    },
    chest(ctx) {
      if (ctx.flag("chestOpen")) {
        const fresh = !ctx.flag("handleTaken");
        if (fresh) {
          ctx.set("handleTaken");
          ctx.give("handle");
          ctx.play("pickup");
        } else ctx.play("paper");
        ctx.openModal(`<h3>보물 상자 속 쪽지</h3>
          <div class="letter"><p>금화 몇 개는 미끼일 뿐.<br/>진짜 보물은 <b>뱃길이 끝나는 섬</b>에 묻어 두었다.</p>
          <p>쇠문 자물쇠는 그 섬의 위도(가로줄 숫자)와 경도(세로줄 숫자)를 기억한다.</p><p style="text-align:right">— 선장 H</p></div>`);
        ctx.update();
        return ctx.say(fresh ? "🔩 금화 사이에 쇠문 손잡이가 있었다. 쪽지도 함께." : "상자 속 쪽지를 다시 읽었다.");
      }
      openLock(ctx, {
        id: "cabinChest",
        kind: "dial",
        title: "보물 상자",
        desc: "네 칸짜리 글자 다이얼. 바퀴마다 열세 글자가 새겨져 있다.",
        answer: LIGHTHOUSE_WORD,
        alphabet: CHEST_ALPHABET,
        tone: "red",
        onOpen: () => ctx.set("chestOpen"),
        success: "철컥! 묵직한 뚜껑이 열리며 금화가 반짝인다. 금화 사이에 무언가 보인다.",
        fail: "자물쇠가 꿈쩍도 하지 않는다.",
      });
    },
    oilLamp(ctx) {
      ctx.say("벽에 매달린 기름 램프. 배가 기울 때마다 불꽃도 함께 기운다.");
    },

    /* ── 북쪽 ── */
    porthole(ctx) {
      ctx.play("water");
      ctx.say("둥근 창 밖으로 거센 파도가 부딪힌다. 멀리 등대 하나가 깜빡인다. 맨눈으로는 너무 멀다.");
    },
    telescope(ctx) {
      ctx.openModal(`<h3>망원경</h3>${lighthouseSvg()}
        <p>멀리 등대 옆 깃대에 네 장의 깃발이 펄럭인다.</p>`);
      ctx.say("망원경으로 둥근 창 밖을 보았다. 등대 옆 깃대에 깃발이 걸려 있다.");
    },
    wheel(ctx) {
      ctx.play("gear");
      ctx.say("커다란 배 운전대. 힘껏 돌려 봐도 줄이 끊어졌는지 헛돌기만 한다.");
    },
    shipBell(ctx) {
      ctx.play("bell");
      ctx.say("땡— 땡— 배의 종이 울린다. 아무도 대답하지 않는다.");
    },
    compass(ctx) {
      if (!ctx.flag("needleIn")) {
        if (ctx.selected() === "needle") {
          ctx.consume("needle");
          ctx.set("needleIn");
          ctx.play("press");
        } else {
          ctx.play("locked");
          ctx.openModal(`<h3>나침반</h3>${compassSvg(false)}<p>바늘이 빠져 있어 방향판이 제멋대로 빙글빙글 돈다.</p>`);
          if (ctx.has("needle")) return ctx.say("가방에서 나침반 바늘을 선택한 뒤 나침반을 눌러보자.");
          return ctx.say("운전대 옆의 나침반. 바늘이 없다.");
        }
      }
      ctx.openModal(`<h3>나침반</h3>${compassSvg(true)}
        <p>바늘이 북쪽을 가리키며 방향판이 멈췄다. 유리 위 빨간 선은 언제나 <b>배 앞쪽</b>을 가리킨다.</p>`);
      ctx.update();
      ctx.say("나침반이 살아났다. 배 앞쪽이 어느 방향을 향하는지 보인다.");
    },

    /* ── 동쪽 ── */
    chart(ctx) {
      if (!ctx.flag("chartFixed") && ctx.selected() === "chartPiece") {
        ctx.consume("chartPiece");
        ctx.set("chartFixed");
        ctx.play("paper");
        ctx.update();
        ctx.say("🗺️ 찢긴 귀퉁이를 맞춰 붙이자 뱃길이 섬까지 이어졌다!");
      } else ctx.play("paper");
      const full = !!ctx.flag("chartFixed");
      ctx.openModal(`<h3>지도</h3>${svg(chartSvg(full, 10, 10, 520, 340), "0 0 540 360")}
        <p class="small-note">${full ? "항구에서 섬까지 붉은 뱃길이 한 칸씩 이어진다." : "오른쪽 귀퉁이가 찢겨 나가 뱃길이 끊겼다."}</p>`);
      if (!full) ctx.say(ctx.has("chartPiece") ? "가방에서 지도 조각을 선택한 뒤 지도를 눌러보자." : "항구에서 시작된 붉은 뱃길이 찢긴 곳에서 끊겨 있다.");
    },
    logbook(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>선장 일기</h3>
        <div class="letter" style="max-height:60vh;overflow:auto">
          <p><b>3월 2일, 폭풍.</b> 나침반 바늘을 빼서 매듭 시험 상자에 넣어 두었다. 시험 상자는 풀리지 않는 매듭 셋만 알아본다 —
            <i>고리를 만드는 매듭, 숫자를 닮은 매듭, 기둥에 감는 매듭.</i></p>
          <p><b>3월 5일.</b> 지도는 언제나 북쪽이 위다. 그러나 서랍 자물쇠의 화살표는 <i>배</i>를 기준으로 한다.
            ↑ 는 배 앞쪽. 배가 어느 방향을 보고 있는지는 나침반이 안다.<br/>
            <small>(예: 배가 서쪽을 보고 있다면 지도의 서쪽이 ↑, 북쪽이 →, 동쪽이 ↓, 남쪽이 ← 가 된다.)</small></p>
          <p><b>3월 9일.</b> 바람에 지도 귀퉁이가 날아가 그물 침대 위 천장 나무 기둥에 걸렸다. 내 팔로는 닿지 않는다.</p>
          <p><b>3월 12일.</b> 등대지기 친구는 깃발로 인사를 한다. 깃발은 <i>위에서 아래로</i> 읽는다. 깃발 글자표는 지도 탁자 서랍에.</p>
          <p><b>3월 15일.</b> 보물 상자의 비밀 단어는 등대가 알고 있다.</p>
        </div>`);
      ctx.say("가죽 표지의 선장 일기. 날짜마다 짧은 기록이 있다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        ctx.play("paper");
        ctx.openModal(`<h3>깃발 글자표</h3>${codebookSvg()}<p class="small-note">깃발 하나가 글자 하나.</p>`);
        return ctx.say("서랍 속 깃발 글자표. 깃발마다 글자가 하나씩 적혀 있다.");
      }
      openLock(ctx, {
        id: "cabinDrawer",
        kind: "direction",
        title: "지도 탁자 서랍",
        desc: "손잡이 둘레에 새김: ↑ 배 앞쪽 · ↓ 배 뒤쪽 · ← 배 왼쪽 · → 배 오른쪽<br/>「뱃길을 처음부터 끝까지, 지도 한 칸마다 화살표 하나.」",
        answer: ROUTE_CODE,
        tone: "brass",
        onOpen: () => ctx.set("drawerOpen"),
        success: "철컥! 서랍이 스르륵 미끄러져 나왔다.",
        fail: "덜컥… 서랍이 열리지 않는다. 방향이 어긋난 걸까?",
      });
    },
    lantern(ctx) {
      ctx.say("천장에 매달린 랜턴이 배의 흔들림을 따라 천천히 그네를 탄다.");
    },
    bottleShip(ctx) {
      ctx.say("병 속에 든 작은 돛단배. 어떻게 넣었는지는 선장만 안다.");
    },
    barrel(ctx) {
      ctx.play("water");
      ctx.say("나무통이다. 두드려 보니 출렁… 반쯤 차 있다.");
    },
  },

  combine: {
    "hook+rope"(ctx) {
      ctx.consume("hook");
      ctx.consume("rope");
      ctx.give("grapple");
      ctx.say("⚓ 밧줄 끝에 갈고리를 단단히 묶었다. 갈고리 밧줄 완성!");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    /** 나침반(배가 향한 쪽)은 지도 탁자 서랍을 여는 데만 쓴다 */
    const needCompass = !f.drawerOpen && !f.chestOpen;
    if (needCompass && !f.knotsOpen)
      return [
        "배 뒤쪽 매듭 시험 상자는 매듭 이름 스위치야. 선장이 어떤 매듭을 믿는지 어딘가 적어 뒀을 거야.",
        "배 오른쪽 탁자의 선장 일기 3월 2일 기록을 읽고, 배 뒤쪽 매듭판의 쓰임새 설명과 맞춰봐. 고리 · 숫자 · 기둥에 해당하는 매듭만 올리면 돼.",
        "시험 상자에서 토끼 매듭 · 8자매듭 · 코알라 매듭 스위치만 올려.",
      ];
    if (needCompass && !f.needleTaken)
      return ["시험 상자가 열렸어. 안을 들여다봐.", "배 뒤쪽 시험 상자 안에 빨간 바늘이 있어.", "배 뒤쪽 열린 시험 상자를 눌러 나침반 바늘을 챙겨."];
    if (needCompass && !f.needleIn)
      return [
        "바늘이 빠져서 빙글빙글 도는 물건이 하나 있었지?",
        "배 앞쪽, 운전대 옆의 나침반에 바늘이 없어. 거기 끼워봐.",
        "나침반 바늘을 선택하고 배 앞쪽 나침반을 눌러. 빨간 선(배 앞쪽)이 '동'을 가리키는 걸 기억해둬.",
      ];
    /** 이어 붙인 지도는 서랍(뱃길)과 쇠문(섬의 자리)에 쓴다 */
    const needChart = needCompass || !f.hatchUnlocked;
    if (needChart && !f.pieceTaken && !has("grapple")) {
      if (!f.hookTaken || !f.ropeTaken)
        return [
          "배 왼쪽 천장 나무 기둥에 종이가 걸려 있는데 손이 안 닿지. 닿게 해줄 도구를 모아봐.",
          "배 왼쪽 그물 침대와 배 뒤쪽 밧줄 더미를 뒤져봐. 둘을 합치면 높은 곳에 던질 수 있어.",
          "배 왼쪽 그물 침대를 눌러 쇠 갈고리를, 배 뒤쪽 밧줄 더미를 눌러 밧줄을 챙겨.",
        ];
      return [
        "갈고리와 밧줄, 따로는 쓸모없지만 합치면 달라져.",
        "가방에서 하나를 든 채로 다른 하나를 눌러 묶어봐.",
        "쇠 갈고리를 선택하고 가방의 밧줄을 눌러 갈고리 밧줄을 만들어.",
      ];
    }
    if (needChart && !f.pieceTaken)
      return [
        "갈고리 밧줄로 높은 곳에 걸린 걸 끌어내릴 수 있겠지.",
        "배 왼쪽 천장 나무 기둥에 걸린 종이를 노려봐.",
        "갈고리 밧줄을 선택하고 배 왼쪽 천장 나무 기둥을 눌러 지도 조각을 얻어.",
      ];
    if (needChart && !f.chartFixed)
      return [
        "찢긴 종이 조각… 어디선가 귀퉁이가 떨어져 나간 게 있었지?",
        "배 오른쪽 탁자 위 지도의 오른쪽 귀퉁이가 찢겨 있어. 조각을 맞춰 붙이면 뱃길이 이어져.",
        "지도 조각을 선택하고 배 오른쪽 탁자의 지도를 눌러.",
      ];
    if (needCompass)
      return [
        "지도 탁자 서랍은 화살표로 '뱃길'을 묻고 있어. 그런데 화살표는 지도가 아니라 배 기준이야.",
        "지도는 북쪽이 위지만 서랍의 ↑ 는 배 앞쪽이야. 나침반에서 배 앞쪽은 '동'이니까, 동=↑, 남=→, 북=←, 서=↓ 로 바꿔 항구부터 섬까지 한 칸씩 입력해.",
        "뱃길은 북 · 동 · 동 · 남 · 동 · 북 · 북. 서랍에 ← ↑ ↑ → ↑ ← ← 를 입력해.",
      ];
    if (!f.chestOpen)
      return [
        "선장 일기에 '보물 상자의 비밀 단어는 등대가 알고 있다'고 했지. 멀리 있는 등대를 볼 방법이 있어.",
        "배 앞쪽 망원경으로 등대 깃대의 깃발 네 장을 위에서 아래로 보고, 배 오른쪽 서랍 속 깃발 글자표에서 글자를 찾아 배 왼쪽 보물 상자에 맞춰.",
        "보물 상자 단어는 바 · 다 · 별 · 섬 이야.",
      ];
    if (!f.handleTaken)
      return ["보물 상자가 열렸어. 금화 사이를 살펴봐.", "배 왼쪽 보물 상자 안에 손잡이와 쪽지가 있어.", "배 왼쪽 열린 보물 상자를 눌러 쇠문 손잡이를 챙기고 쪽지를 읽어."];
    if (!f.hatchUnlocked)
      return [
        "상자 속 쪽지가 '뱃길이 끝나는 섬'의 자리를 말하고 있어. 쇠문 자물쇠엔 숫자 여덟 칸이 있지.",
        "완성된 배 오른쪽 지도에서 섬이 놓인 가로줄의 위도와 세로줄의 경도를 읽어, 숫자만 차례로 배 뒤쪽 쇠문에 넣어봐.",
        "섬은 위도 47°30′, 경도 08°54′. 쇠문 자물쇠에 47300854 를 맞춰.",
      ];
    return [
      "자물쇠는 풀렸는데 쇠문을 돌릴 게 없지. 상자에서 뭘 챙겼더라?",
      "쇠문 손잡이를 문의 빈 구멍에 끼우면 돼.",
      "가방에서 쇠문 손잡이를 선택하고 배 뒤쪽 쇠문을 눌러!",
    ];
  },
  meta: {
    difficulty: 4,
    fear: 2,
    minutes: 20,
    lockRatio: 55,
    tagline: "폭풍 속 흔들리는 선장실, 뱃길을 따라가라",
  },
};
