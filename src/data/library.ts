import type { GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { prologue } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { bevel, boards, books, crescent, curtain, defs, frame, glow, ground, hg, key, keyhole, knob, leaf, metal, metalV, moulding, nightSky, panelling, paper, pattern, pot, rod, scribble, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림 속 새 순서 = 책 누르는 순서 */
export const BOOK_ORDER = ["blue", "yellow", "red", "green"];
/** 시계가 멈춘 시간 10:35 = 금고 비밀번호 */
export const CLOCK = { hour: 10, minute: 35 };
const SAFE_CODE = "1035";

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

const LOOK: Look = { light: "#ffe2a8", lightPower: 0.42, edge: "#1c0d04", edgePower: 0.4, tagBg: "#1e130a", tagFg: "#f6e7cc", tagY: 26 };
const WOOD = "#96592e";
const dg2 = (c: string) => hg(tone(c, 0.12), tone(c, 0.3), tone(c, -0.12));

/** 꽃무늬 벽지 */
const daisy = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})">${Array.from({ length: 8 }, (_, k) => `<ellipse cy="-9" rx="2.9" ry="7" transform="rotate(${k * 45})"/>`).join("")}<circle r="3" fill="#a87840"/></g>`;

function wall(label: string, inner: string) {
  const wallpaper = pattern("lbPaper", 100, 104, `<rect width="100" height="104" fill="#a17a4d"/><rect width="50" height="104" fill="#94703f" opacity=".75"/><path d="M0 0V104M50 0V104" stroke="#c49c63" stroke-width="1.4" opacity=".6"/><g fill="#d8b47c" opacity=".85">${daisy(25, 26)}${daisy(75, 78)}</g><g stroke="#caa369" stroke-width="1.6" fill="none" opacity=".7"><path d="M25 42q-7 8 0 16q7 -8 0 -16M75 94q-7 8 0 10M75 -2q7 4 0 8"/></g>`);
  return svg(`${sceneDefs("lb", LOOK)}
    <rect width="800" height="300" fill="${wallpaper}"/>
    ${panelling(296, 106, WOOD)}
    ${moulding(0, 22, WOOD)}
    ${boards(402, "#a8683a", 4)}
    ${objects("lb", inner)}${finish("lb", label, LOOK)}${defs()}`);
}

/** 장식용 책 (클릭하면 일반 대사). 정답 책과 헷갈리지 않게 차분한 색만 쓴다 */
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
  `);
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

function westScene(_s: GameState) {
  return wall("서쪽 · 그림과 시계", `
    ${painting(110, 92, 280, 186, "painting")}
    ${clockFace(610, 150, 70, "clock")}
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
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const library: Room = {
  id: "library",
  title: "잠긴 서재",
  intro:
    "눈을 떠보니 낯선 서재다. 문은 굳게 잠겨 있다… ◀ ▶ 로 방을 둘러보고, 수상한 물건을 클릭해 조사해보자.",
  story: prologue,
  part: "1부 · 하루의 저택",
  startScene: "south",
  view3d: () => import("./library3d").then((m) => m.createLibrary3D()),
  winMessage: "금색 열쇠가 딸깍 돌아가고, 문 너머로 따뜻한 빛이 쏟아진다. 서재에서 무사히 빠져나왔다!",

  items: {
    smallKey: { name: "작은 열쇠", icon: "🗝️", description: "아주 작은 열쇠. 서랍 같은 데 맞을 것 같다." },
    magnifier: { name: "돋보기", icon: "🔍", description: "작은 글씨도 크게 보인다." },
    brassKey: { name: "금색 열쇠", icon: "🔑", description: "묵직한 금색 열쇠. 문 열쇠일까?" },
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
      const color = ctx.el.getAttribute("data-color")!;
      const input = (ctx.state.inputs.books ??= []);
      if (input.includes(color)) return ctx.say("이미 눌린 책이다.");
      input.push(color);
      const correct = input.every((c, i) => c === BOOK_ORDER[i]);
      if (!correct) {
        ctx.state.inputs.books = [];
        ctx.play("wrong");
        ctx.effect("shake");
        return ctx.say("덜컥… 눌렀던 책들이 전부 튀어나왔다. 순서가 틀린 것 같다.");
      }
      if (input.length === BOOK_ORDER.length) {
        ctx.set("compartmentOpen");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("철컥! 책장 맨 아래 칸에서 무언가 열리는 소리가 났다.");
      }
      ctx.play("press");
      ctx.say(`${COLORS[color].name} 책이 안쪽으로 쑥 들어갔다.`);
    },
    compartment(ctx) {
      if (!ctx.flag("compartmentOpen")) return ctx.say("책장 아래쪽 나무판. 이음새가 살짝 보인다.");
      if (ctx.flag("keyTaken")) return ctx.say("비밀 칸은 이제 비어 있다.");
      ctx.set("keyTaken");
      ctx.give("smallKey");
      ctx.say("🗝️ 작은 열쇠를 얻었다!");
    },
    plainBooks(ctx) {
      ctx.say("낡은 책들이다. 『새들의 말』, 『쌍둥이자리 이야기』… 책장 사이에 아이 글씨가 끼어 있다. 「오빠는 이번에도 못 맞힐걸!」");
    },
    plant(ctx) {
      ctx.say("잘 자란 화분이다. 흙 속엔 아무것도 없다.");
    },

    /* 동쪽: 책상 */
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
        return ctx.say("작은 열쇠가 딱 맞는다! 서랍이 스르륵 열렸다.");
      }
      ctx.play("locked");
      if (ctx.has("smallKey")) return ctx.say("잠겨 있다. 가방에서 열쇠를 선택한 뒤 다시 눌러보자.");
      ctx.say("서랍이 잠겨 있다. 아주 작은 열쇠 구멍이 있다.");
    },
    letter(ctx) {
      const readable = ctx.selected() === "magnifier" || ctx.flag("letterRead");
      if (readable) ctx.set("letterRead");
      const body = readable
        ? `<p>이 서재에 들어온 손님에게.</p>
           <p>내 보물은 책상 아래 금고에 넣어두었다네.<br/>
           비밀번호는 <b>이 방의 시간이 멈춘 그 순간</b>이지.</p>
           <p>(시와 분, 네 자리)</p>
           <p style="text-align:right">— H</p>`
        : `<p>이 서재에 들어온 손님에게.</p>
           <p class="tiny">내 보물은 책상 아래 금고에 넣어두었다네. 비밀번호는 이 방의 시간이 멈춘 그 순간이지.</p>`;
      ctx.play("paper");
      ctx.openModal(`<h3>편지</h3><div class="letter">${body}</div>`);
      ctx.say(readable ? "돋보기로 보니 작은 글씨가 또렷하게 읽힌다." : "첫 줄 아래는 글씨가 너무 작아서 읽을 수 없다…");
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
        answer: SAFE_CODE,
        tone: "steel",
        onOpen: () => ctx.set("safeOpen"),
        success: "삐리릭♪ 금고 문이 열렸다!",
        fail: "삐빅! 비밀번호가 틀렸다.",
      });
      ctx.say("4자리 숫자 금고다.");
    },
    window(ctx) {
      ctx.say("창밖은 깜깜한 밤이다. 창문은 단단히 고정되어 있다.");
    },
    lamp(ctx) {
      ctx.say("따뜻한 빛의 스탠드. 이 불빛 덕분에 방이 보인다.");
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
      if (ctx.has("brassKey")) return ctx.say("가방에서 금색 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("문이 굳게 잠겨 있다. 금색 열쇠 구멍이 보인다.");
    },
    coatRack(ctx) {
      ctx.say("빨간 코트가 걸려 있다. 주머니는 비어 있다.");
    },
    rug(ctx) {
      ctx.say("푹신한 카펫. 들춰봐도 아무것도 없다.");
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
      ctx.say("초침 소리가 들리지 않는다. 시계가 멈춰 있다.");
    },
    globe(ctx) {
      ctx.say("오래된 지구본. 먼 나라마다 작은 별 스티커가 붙어 있다. 누군가 가 보고 싶은 곳을 표시해 두었나 보다.");
    },
  },

  hint(s) {
    const f = s.flags;
    if (!f.compartmentOpen)
      return [
        "서쪽 벽 그림을 다시 살펴봐. 색깔들이 어떤 순서로 늘어서 있지 않아?",
        "그림 속 새 네 마리의 색 순서(왼쪽부터)대로 북쪽 책장 가운데 칸의 같은 색 책을 눌러. 보라 책은 그림에 없으니 함정이야.",
        "북쪽 책장의 책을 파랑 → 노랑 → 빨강 → 초록 순서로 눌러.",
      ];
    if (!f.keyTaken)
      return [
        "책장에서 뭔가 열리는 소리가 났지?",
        "책장 맨 아래 칸 나무판이 열렸어. 그 안을 확인해봐.",
        "북쪽 책장 맨 아래 열린 칸을 눌러 작은 열쇠를 챙겨.",
      ];
    if (!f.drawerOpen)
      return [
        "작은 열쇠가 맞을 만한 작은 열쇠 구멍이 어딘가 있었어.",
        "동쪽 책상에 잠긴 서랍이 있어. 열쇠는 가방에서 선택한 다음 써야 해.",
        "가방에서 작은 열쇠를 선택하고 동쪽 책상 서랍을 눌러.",
      ];
    if (!f.magnifierTaken)
      return ["열린 서랍 안을 살펴봐.", "서랍 안에 쓸 만한 도구가 들어 있어.", "동쪽 책상의 열린 서랍을 눌러 돋보기를 챙겨."];
    if (!f.letterRead)
      return [
        "책상 위에 글씨가 너무 작아 못 읽은 게 있지 않았어?",
        "돋보기를 들고 편지를 보면 작은 글씨가 읽혀.",
        "가방에서 돋보기를 선택하고 동쪽 책상 위 편지를 눌러.",
      ];
    if (!f.safeOpen)
      return [
        "편지는 '이 방의 시간이 멈춘 그 순간'이라고 했지. 이 방에서 멈춰 있는 건 뭘까?",
        "서쪽 벽 시계가 멈춰 있어. 시와 분을 이어서 4자리 숫자로 만들어 금고에 넣어봐.",
        "시계는 10시 35분에 멈춰 있어. 동쪽 책상 아래 금고에 1035를 누르고 확인.",
      ];
    if (!f.brassKeyTaken)
      return ["열린 금고 안을 확인해봐.", "금고 안에 묵직한 열쇠가 있어.", "동쪽의 열린 금고를 눌러 금색 열쇠를 챙겨."];
    return [
      "금색 열쇠가 맞을 만한 곳은 하나뿐이지.",
      "남쪽 출입문에 금색 열쇠 구멍이 있어.",
      "가방에서 금색 열쇠를 선택하고 남쪽 문을 눌러!",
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
