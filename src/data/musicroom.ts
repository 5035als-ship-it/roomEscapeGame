import { openLock } from "../engine/locks";
import type { GameState, Room } from "../engine/types";
import { playNote } from "../engine/sound";
import { toMusicRoom } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { bevel, boards, candle, defs, dg, frame, glow, ground, hg, key, knob, metal, metalV, moulding, nightSky, panelling, paper, pattern, scribble, tone, vg, wood } from "../engine/paint";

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
/** 오르골이 기억하는 노래 = 피아노로 쳐야 할 멜로디 */
export const MELODY = ["sol", "mi", "mi", "fa", "re"];
/** 박자 (초) */
const BEATS = [0, 0.42, 0.84, 1.5, 1.92];

/** 첼로 케이스 자물쇠: 연주회 순서대로 */
export const CASE_SYMBOLS = ["♩", "♪", "♫", "♬"];
export const PROGRAM = [
  { sym: "♫", title: "밤의 노래 — 달빛 아래서" },
  { sym: "♩", title: "왈츠 — 회전목마" },
  { sym: "♬", title: "자장가 — 오르골의 꿈" },
];
const CASE_CODE = PROGRAM.map((p) => p.sym).join("");

export function playMelody() {
  MELODY.forEach((n, i) => playNote(n, BEATS[i], "box"));
}

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

const LOOK: Look = { light: "#ffe6bc", lightPower: 0.46, edge: "#1c060a", edgePower: 0.42, tagBg: "#1e0a0e", tagFg: "#f6e7cc", tagY: 30 };
const CHERRY = "#8f4a2c";
const GOLD = "#e0b354";

function wall(label: string, inner: string) {
  const damask = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M0 -22C9 -12 12 -4 0 8C-12 -4 -9 -12 0 -22Z"/><path d="M-4 9Q-20 6 -18 -8Q-8 -6 -4 9ZM4 9Q20 6 18 -8Q8 -6 4 9Z"/><path d="M0 10Q-7 18 0 26Q7 18 0 10Z"/><circle cx="-13" cy="16" r="2.6"/><circle cx="13" cy="16" r="2.6"/></g>`;
  const wallpaper = pattern("muPaper", 92, 100, `<rect width="92" height="100" fill="#a2323e"/><rect width="46" height="100" fill="#982c39"/><path d="M0 0V100M46 0V100" stroke="#cf6a6c" stroke-width="1.2" opacity=".45"/><g fill="#d0666a" opacity=".62">${damask(23, 26)}${damask(69, 76)}</g>`);
  return svg(`${sceneDefs("mu", LOOK)}
    <rect width="800" height="300" fill="${wallpaper}"/>
    ${panelling(300, 102, CHERRY)}
    <rect y="292" width="800" height="5" fill="${metalV(GOLD)}"/>
    ${moulding(0, 24, GOLD)}
    ${boards(402, "#a86a40", 8)}
    ${objects("mu", inner)}${finish("mu", label, LOOK)}`);
}

/** 악보의 콩나물 (장식. 자물쇠 기호와 헷갈리지 않게 모두 같은 모양) */
const notes = (x: number, y: number) => [0, 9, 18, 27, 36].map((d, i) => `<ellipse cx="${x + d}" cy="${y + ((i * 5) % 7) + 3}" rx="2.4" ry="1.8" fill="#3a2a1a"/><path d="M${x + d + 2} ${y + ((i * 5) % 7) + 3}v-9" stroke="#3a2a1a" stroke-width="1.1"/>`).join("");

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
    <g data-hotspot="window">
      <clipPath id="muWin"><rect x="60" y="60" width="130" height="190" rx="65"/></clipPath>
      <g clip-path="url(#muWin)">${nightSky(60, 60, 130, 190, 9)}${glow(140, 115, 62, "#fff1c0", 0.8)}<circle cx="140" cy="115" r="21" fill="#fff3c0"/><circle cx="133" cy="110" r="4" fill="#ecd998"/><circle cx="146" cy="121" r="5" fill="#ecd998"/><path d="M60 230L140 60H160L70 250Z" fill="#fff" opacity=".1"/></g>
      <path d="M125 60V250M60 160H190" stroke="#4a300c" stroke-width="8"/><path d="M125 60V250M60 160H190" stroke="${GOLD}" stroke-width="4.4"/>
      <rect x="60" y="60" width="130" height="190" rx="65" fill="none" stroke="#4a300c" stroke-width="15"/><rect x="60" y="60" width="130" height="190" rx="65" fill="none" stroke="#c9933c" stroke-width="11"/><rect x="58" y="58" width="134" height="194" rx="67" fill="none" stroke="#f6dc98" stroke-width="2.4"/>
    </g>
    <g data-hotspot="piano">
      ${ground(400, 402, 190, 12)}
      <rect x="238" y="158" width="324" height="134" fill="${vg("#4a2e28", "#2a1815")}" stroke="#120806" stroke-width="2.6"/>
      ${bevel(254, 172, 292, 84, BLACK, 7, false, null)}${gloss(260, 178, 280, 72)}
      ${paper(346, 184, 108, 56)}<path d="M400 185V239" stroke="#c9b48a" stroke-width="1.6"/>${[196, 210, 224].map((y) => `<path d="M352 ${y}h42M352 ${y + 3}h42M352 ${y + 6}h42M406 ${y}h42M406 ${y + 3}h42M406 ${y + 6}h42" stroke="#8a7450" stroke-width=".8"/>`).join("")}${notes(356, 194)}${notes(410, 208)}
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
  `);
}

function eastScene(s: GameState) {
  const wound = !!s.flags.boxWound;
  return wall("동쪽 · 오르골", `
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
    <g data-hotspot="frame">
      <rect x="632" y="102" width="96" height="126" fill="${dg("#f6e6bc", "#dcc48c")}"/>
      <path d="M652 228Q652 186 676 176H688Q712 186 712 228Z" fill="${vg("#4a4a62", "#26263a")}" stroke="#16161f" stroke-width="1.8"/><path d="M672 178L682 196L692 178Z" fill="#fff" stroke="#16161f" stroke-width="1.2"/><path d="M676 182L688 190V182L676 190Z" fill="#c0392b"/>
      <circle cx="682" cy="150" r="21" fill="#f2c9a0" stroke="#5a3418" stroke-width="1.8"/><path d="M660 150Q656 122 684 124Q712 124 704 154Q700 140 690 138Q672 142 664 138Q664 146 660 150Z" fill="#5a3a24" stroke="#2e1a0c" stroke-width="1.6"/><circle cx="675" cy="151" r="2" fill="#1a1210"/><circle cx="690" cy="151" r="2" fill="#1a1210"/><path d="M676 161Q682 166 689 161" fill="none" stroke="#7a3a24" stroke-width="1.8" stroke-linecap="round"/>
      ${frame(632, 102, 96, 126, 13, "#c99a48")}
    </g>
  `);
}

function westScene(s: GameState) {
  const open = !!s.flags.caseOpen;
  const caseBody = `M520 400C470 400 470 330 500 300C470 260 480 200 520 180L530 90Q545 80 560 90L570 180C610 200 620 260 590 300C620 330 620 400 570 400Z`;
  const GREEN = "#4f7a4a";
  const VIOLIN = "#c8743a";
  return wall("서쪽 · 첼로 케이스", `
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
    <g data-hotspot="violin">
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
    ${ground(400, 402, 112)}
    ${wood(314, 146, 17, 256, CHERRY, { dir: "v", r: 0 })}${wood(469, 146, 17, 256, CHERRY, { dir: "v", r: 0 })}
    <path d="M304 130H496L488 150H312Z" fill="${vg("#f6dc98", GOLD, "#9a6a1e")}" stroke="#5a3e12" stroke-width="2"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="poster">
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
      <g transform="rotate(-3 620 220)">${paper(586, 192, 68, 54)}${[202, 214, 226].map((y) => `<path d="M592 ${y}h56M592 ${y + 3}h56M592 ${y + 6}h56" stroke="#8a7450" stroke-width=".8"/>`).join("")}${notes(598, 201)}${notes(602, 225)}</g>
    </g>
  `);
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
      ctx.openModal(`<h3>H의 연주회 프로그램</h3>
        <div class="letter">
          ${PROGRAM.map((p, i) => `<p><b>${i + 1}부</b> &nbsp;<span style="font-size:1.4em">${p.sym}</span> &nbsp;${p.title}</p>`).join("")}
          <p style="text-align:right">— 오늘 밤, 단 한 명의 관객을 위하여</p>
        </div>`);
      ctx.say("연주회 순서가 적힌 포스터다. 곡마다 음표 기호가 붙어 있다.");
    },
    stand(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>악보 받침대 위의 쪽지</h3>
        <div class="letter"><p>피아노는 그 노래를 잊어버렸다.<br/>오르골은 아직 기억하고 있지.</p><p style="text-align:right">— H</p></div>`);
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
      if (ctx.has("noteKey")) return ctx.say("가방에서 음표 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("문에 음표(♪) 모양 열쇠 구멍이 있다.");
    },

    /* 서쪽 */
    metronome(ctx) {
      ctx.play("beep");
      ctx.say("똑, 딱, 똑, 딱… 메트로놈이 일정한 박자를 새긴다.");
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
        desc: "음표 기호 세 칸을 맞추는 자물쇠다. 칸을 누르거나 ▲▼ 로 돌려보자.",
        answer: [...CASE_CODE],
        alphabet: CASE_SYMBOLS,
        onOpen: () => ctx.set("caseOpen"),
        success: "찰칵! 첼로 케이스가 열렸다.",
        fail: "자물쇠가 꿈쩍도 하지 않는다.",
      });
      ctx.say("음표 기호 자물쇠로 잠긴 첼로 케이스다.");
    },

    /* 북쪽 */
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
      const played: string[] = [];
      const name = (id: string) => KEYS.find((k) => k.id === id)!.name;
      ctx.openModal(
        `<h3>피아노</h3>
         <div class="keypad-display piano-display" id="piano-display">♪</div>
         <div class="piano">${KEYS.map((k) => `<button type="button" data-note="${k.id}"><span>${k.name}</span></button>`).join("")}</div>
         <p class="small-note">건반을 눌러 연주해보자.</p>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#piano-display")!;
          root.querySelectorAll<HTMLButtonElement>("[data-note]").forEach((b) =>
            b.addEventListener("click", () => {
              const n = b.dataset.note!;
              playNote(n);
              played.push(n);
              if (played.length > MELODY.length) played.shift();
              display.textContent = played.map(name).join(" ");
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
      ctx.say("낡은 피아노. 건반 위에 음 이름이 적힌 스티커가 붙어 있다.");
    },

    /* 동쪽 */
    gramophone(ctx) {
      ctx.say("옛날 레코드 기계. 바늘이 부러져 소리를 낼 수 없다.");
    },
    frame(ctx) {
      ctx.say("첼로를 켜는 사람의 그림. 'H, 첫 연주회에서' 라고 적혀 있다. 맨 앞줄에서 양 갈래 머리 아이가 손뼉을 치고 있다.");
    },
    musicBox(ctx) {
      if (!ctx.flag("boxWound")) {
        if (ctx.selected() === "crank") {
          ctx.consume("crank");
          ctx.set("boxWound");
        } else {
          ctx.play("locked");
          if (ctx.has("crank")) return ctx.say("가방에서 돌리는 손잡이를 선택하고 오르골을 눌러보자.");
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

  hint(s) {
    const f = s.flags;
    if (f.keyTaken)
      return [
        "음표 모양 열쇠 구멍을 어디서 봤더라?",
        "남쪽 문에 ♪ 모양 열쇠 구멍이 있어.",
        "음표 열쇠를 선택하고 남쪽 문을 눌러!",
      ];
    if (f.pianoOpen)
      return ["피아노에서 뭔가 열렸지?", "피아노 윗뚜껑 안에 열쇠가 있어.", "북쪽 피아노를 눌러 음표 열쇠를 챙겨."];
    if (!f.caseOpen)
      return [
        "서쪽 첼로 케이스 자물쇠엔 음표 기호가 들어가. 이 방 어딘가에 음표 기호가 줄지어 적힌 곳이 있어.",
        "남쪽 벽 'H의 연주회' 포스터에 1부·2부·3부 곡마다 음표 기호가 붙어 있어. 그 순서대로 케이스 칸을 맞춰.",
        "첼로 케이스 세 칸을 ♫ · ♩ · ♬ 로 맞추고 '열기'.",
      ];
    if (!f.crankTaken)
      return ["열린 첼로 케이스 안을 확인해봐.", "케이스 안에 작은 금색 손잡이가 있어.", "서쪽의 열린 첼로 케이스를 눌러 돌리는 손잡이를 챙겨."];
    if (!f.boxWound)
      return [
        "돌려서 감아야 하는 물건이 이 방에 있어.",
        "동쪽 오르골 옆구리에 손잡이 끼우는 구멍이 비어 있어.",
        "돌리는 손잡이를 선택하고 동쪽 오르골을 눌러.",
      ];
    return [
      "악보 받침대 쪽지에 '피아노는 그 노래를 잊었고, 오르골은 기억한다'고 했지.",
      "오르골 원통의 핀 다섯 개를 1번부터 읽어. 핀의 높이가 왼쪽에 적힌 음 이름이야. 그 음들을 북쪽 피아노로 똑같이 쳐.",
      "북쪽 피아노에서 솔 · 미 · 미 · 파 · 레 를 차례로 쳐.",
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
