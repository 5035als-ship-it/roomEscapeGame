/**
 * 이야기 컷신 위에 뜨는 그림. story.ts 에서 [그림 이름, 글] 로 부른다. 모두 480×220.
 * 하루는 노랑(낮), 하나는 남색(밤). 어른이 된 하루는 화가의 방 그림처럼 초록 모자·주황 목도리·보라 외투.
 */
import { ball, books, crescent, defs, glow, hg, key, knob, metal, metalV, rng, tone, vg } from "../engine/paint";

const F = (d: string, c: string, more = "") => `<path d="${d}" fill="${c}" ${more}/>`;
const L = (d: string, c: string, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const C = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const bg = (...c: string[]) => `<rect width="480" height="220" fill="${vg(...c)}"/>`;
const NIGHT = ["#16204a", "#2c3f7c", "#5a6fae"];
const DAWN = ["#7fb7e6", "#cfe6f2", "#ffe9c4"];
const HAIR = "#4a2f20";
const SKIN = "#ffdcb8";
const HARU = "#f0b63a";
const HANA = "#33508f";
const GOLD = "#e6b84a";

function stars(n: number, seed: number, h = 130) {
  const r = rng(seed);
  return Array.from({ length: n }, () => `<circle cx="${(r() * 480).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(0.7 + r() * 1.5).toFixed(1)}" fill="#fff6d0" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`).join("");
}
function rain(seed = 3) {
  const r = rng(seed);
  return `<g stroke="#cfe0ff" stroke-width="1.2" opacity=".45">${Array.from({ length: 70 }, () => { const x = r() * 500; const y = r() * 220; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-5 17"/>`; }).join("")}</g>`;
}
const cloud = (x: number, y: number, k = 1, c = "#ffffff") =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-46 14Q-62 12 -58 -3Q-54 -15 -38 -13Q-32 -32 -10 -30Q8 -40 24 -24Q44 -26 48 -9Q64 -4 56 12Q52 18 40 16H-40Z" fill="${vg(tone(c, 0.4), c, tone(c, -0.12))}"/></g>`;
const hill = (y: number, c: string, seed = 1) => F(`M0 ${y + 14}Q${90 + seed * 14} ${y - 26} 210 ${y + 4}T480 ${y - 8}V220H0Z`, vg(tone(c, 0.12), tone(c, -0.3)));
const sea = (y: number, c = "#2f6fa6") =>
  `<rect y="${y}" width="480" height="${220 - y}" fill="${vg(tone(c, 0.18), tone(c, -0.35))}"/>${Array.from({ length: 5 }, (_, i) => L(`M${(i * 53) % 40} ${y + 12 + i * 15}${Array.from({ length: 9 }, () => "q14 -7 28 0t28 0").join("")}`, tone(c, 0.35), 1.4)).join("").replace(/stroke-width/g, 'opacity=".5" stroke-width')}`;

/** 저택. 창문에 불이 켜진 언덕 위의 집 */
const house = (x: number, y: number, k: number, lit = "#ffd978", wall = "#54456e") =>
  `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M-70 0V-62H70V0Z" fill="${vg(tone(wall, 0.12), tone(wall, -0.25))}"/><path d="M-80 -60L-40 -96H40L80 -60Z" fill="${vg("#7a4a62", "#4a2a44")}"/>
    <path d="M-20 -60V-122H20V-60Z" fill="${vg(tone(wall, 0.2), wall)}"/><path d="M-28 -120L0 -156L28 -120Z" fill="${vg("#8a5270", "#4a2a44")}"/>
    <circle cy="-102" r="11" fill="#fff4d2" stroke="#4a2a44" stroke-width="2.4"/>${L("M0 -102L6 -96M0 -102L-5 -108", "#4a2a44", 2)}
    ${[-54, -34, 34, 54].map((dx) => [-46, -20].map((dy) => `<rect x="${dx - 6}" y="${dy - 8}" width="12" height="15" rx="1.5" fill="${lit}" stroke="#3a2440" stroke-width="1.6"/>`).join("")).join("")}
    <rect x="-7" y="-84" width="14" height="16" rx="7" fill="${lit}" stroke="#3a2440" stroke-width="1.6"/>
    <path d="M-12 0V-26Q0 -40 12 -26V0Z" fill="#7a4a2a" stroke="#3a2440" stroke-width="2"/>${C(7, -12, 1.6, GOLD)}
  </g>`;

/** 아이. (x, y) 는 발끝 */
const kid = (x: number, y: number, c: string, girl: boolean, k = 1, wave = false) =>
  `<g transform="translate(${x} ${y}) scale(${k})">
    ${girl ? C(-19, -61, 7, HAIR) + C(19, -61, 7, HAIR) : ""}${C(0, -62, 18, HAIR)}${C(0, -57, 16, SKIN)}${F("M-16 -62Q-10 -76 0 -74Q12 -76 16 -62Q4 -68 0 -66Q-6 -68 -16 -62Z", HAIR)}
    ${C(-6, -56, 2, "#3a2414")}${C(6, -56, 2, "#3a2414")}${C(-10, -50, 2.8, "#ffb6a4")}${C(10, -50, 2.8, "#ffb6a4")}${L("M-5 -49Q0 -44 5 -49", "#b04a40", 2)}
    ${L("M-5 -10V-2M5 -10V-2", "#5a4030", 6)}${F("M-11 -40Q0 -45 11 -40L16 -9H-16Z", vg(tone(c, 0.2), tone(c, -0.15)))}
    ${L("M-11 -36L-21 -20", tone(c, -0.05), 6)}${L(wave ? "M11 -36L23 -54" : "M11 -36L21 -20", tone(c, -0.05), 6)}
  </g>`;

/** 하루 할아버지: 초록 모자, 주황 목도리, 보라 외투, 지팡이 */
const haru = (x: number, y: number, k = 1, cane = true) =>
  `<g transform="translate(${x} ${y}) scale(${k})">
    ${L("M-8 -10V-2M8 -10V-2", "#4a3a34", 7)}${F("M-16 -66Q0 -72 16 -66L23 -8H-23Z", vg("#9a6cc0", "#6a4490"))}${L("M0 -60V-10", "#55357a", 1.6)}
    ${C(0, -84, 18, SKIN)}${F("M-15 -80Q-16 -60 0 -58Q16 -60 15 -80Q8 -72 0 -74Q-8 -72 -15 -80Z", "#f6f3ee")}
    ${F("M-20 -92H20L14 -96V-110Q0 -118 -14 -110V-96Z", vg("#5fae66", "#357a44"))}
    ${C(-6, -85, 2, "#3a2414")}${C(6, -85, 2, "#3a2414")}${L("M-5 -72Q0 -68 5 -72", "#b04a40", 2)}
    ${F("M-15 -66Q0 -56 15 -66L14 -59Q0 -50 -14 -59Z", "#f08a34")}${F("M6 -60L14 -62L16 -40L8 -40Z", "#e07a28")}
    ${L("M-16 -60L-25 -38", "#7a50a4", 7)}${L("M16 -60L26 -40", "#7a50a4", 7)}${cane ? L("M27 -2V-40Q27 -48 20 -46", "#7a4a26", 3.4) : ""}
  </g>`;

/** 하나 할머니: 남색 비옷, 하얀 머리를 양쪽으로 묶었다 */
const hana = (x: number, y: number, k = 1, wave = false) =>
  `<g transform="translate(${x} ${y}) scale(${k})">
    ${C(-19, -86, 7, "#f2f0ec")}${C(19, -86, 7, "#f2f0ec")}${C(0, -88, 18, "#f2f0ec")}${C(0, -82, 16, SKIN)}${F("M-16 -88Q-10 -102 0 -100Q12 -102 16 -88Q4 -94 0 -92Q-6 -94 -16 -88Z", "#fbfaf7")}
    ${C(-6, -81, 2, "#3a2414")}${C(6, -81, 2, "#3a2414")}${C(-10, -75, 2.6, "#ffb6a4")}${C(10, -75, 2.6, "#ffb6a4")}${L("M-6 -74Q0 -68 6 -74", "#b04a40", 2)}
    ${L("M-7 -10V-2M7 -10V-2", "#f0c23a", 8)}${F("M-13 -66Q0 -72 13 -66L22 -9H-22Z", vg("#4a6cb4", "#2c4684"))}${[-52, -38, -24].map((v) => C(0, v, 2, GOLD)).join("")}
    ${L("M-14 -60L-24 -38", "#3a5a9e", 7)}${L(wave ? "M14 -60L27 -82" : "M14 -60L24 -38", "#3a5a9e", 7)}
  </g>`;

const envelope = (x: number, y: number, k: number, r = 0, c = "#fff8ea") =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><rect x="-30" y="-20" width="60" height="40" rx="2" fill="${vg(c, tone(c, -0.1))}" stroke="#b08a5a" stroke-width="1.6"/>${L("M-30 -20L0 5L30 -20", "#b08a5a", 1.6)}</g>`;
/** 등대 우표 */
const stamp = (x: number, y: number, k: number) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-13" y="-16" width="26" height="32" fill="#fff" stroke="#c9b48a" stroke-width="1.6" stroke-dasharray="3 2"/><rect x="-10" y="-13" width="20" height="26" fill="#bfe0f4"/><path d="M-5 9L-3 -6H3L5 9Z" fill="#fff"/><path d="M-4.200 3L-3.500 -1H3.500L4.200 3Z" fill="#d0443c"/><rect x="-3" y="-10" width="6" height="4" fill="#ffd54a"/><rect x="-10" y="9" width="20" height="4" fill="#4f9ad0"/></g>`;
const lighthouse = (x: number, y: number, k: number, on: boolean) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${on ? `<path d="M0 -104L-300 -150V-40Z" fill="#fff0b0" opacity=".45"/>${glow(0, -104, 46, "#ffe79a", 0.9)}` : ""}
    <path d="M-20 0L-13 -92H13L20 0Z" fill="${hg("#e6ecf2", "#ffffff", "#b4c2d2")}"/><path d="M-17.500 -30L-15.500 -56H15.500L17.500 -30Z" fill="${hg("#c23a34", "#e8604e", "#962a26")}"/>
    <rect x="-17" y="-96" width="34" height="6" rx="2" fill="#4a5668"/><rect x="-10" y="-114" width="20" height="18" fill="${on ? "#ffe57a" : "#8fa2b8"}" stroke="#4a5668" stroke-width="2"/><path d="M-14 -113L0 -128L14 -113Z" fill="#c23a34"/></g>`;
const boxOpen = (x: number, y: number, k: number) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-60 -34L-48 -62H48L60 -34Z" fill="${vg("#8a5426", "#5a3214")}"/><rect x="-60" y="-34" width="120" height="50" rx="4" fill="${vg("#b0743a", "#7a4a20")}" stroke="#4a2a10" stroke-width="2"/><rect x="-54" y="-34" width="108" height="16" fill="${vg("#7a1f34", "#a83a4c")}"/><rect x="-60" y="-6" width="120" height="6" fill="${metalV(GOLD)}"/></g>`;
const flowerHead = (x: number, y: number, r: number) =>
  `${Array.from({ length: 8 }, (_, i) => `<ellipse cx="${x}" cy="${y - r}" rx="${r * 0.42}" ry="${r * 0.72}" fill="${vg("#5a9ae6", "#2f62b4")}" transform="rotate(${i * 45} ${x} ${y})"/>`).join("")}${C(x, y, r * 0.72, "#ffffff")}${C(x, y, r * 0.34, ball("#f4c03a"))}`;

const ART: Record<string, () => string> = {
  invite: () => `${bg("#3a2c44", "#6a4a52", "#8a6048")}${glow(240, 96, 210, "#ffd9a0", 0.5)}<rect y="176" width="480" height="44" fill="${vg("#7a4c2c", "#4a2c18")}"/>
    <g transform="rotate(-4 240 112)"><rect x="126" y="44" width="228" height="140" rx="4" fill="${vg("#fff6e0", "#e8d4ac")}" stroke="#a88254" stroke-width="2.4"/>${L("M126 46L240 126L354 46", "#a88254", 2.4)}${C(240, 124, 22, ball("#c0392b"))}<text x="240" y="133" font-size="25" font-weight="bold" text-anchor="middle" fill="#ffe6c4">H</text></g>${stamp(322, 74, 1.5)}`,
  mansion: () => `${bg(...NIGHT)}${stars(20, 5, 90)}${cloud(90, 44, 1.2, "#8a96c0")}${cloud(400, 34, 1.1, "#8a96c0")}${hill(168, "#31486a", 2)}${house(246, 178, 1.02)}${hill(192, "#243a52", 5)}${rain()}`,
  /** 눈을 떠 보니 낯선 서재 */
  study: () => `${bg("#3f6f78", "#5a8f94")}${Array.from({ length: 11 }, (_, i) => `<rect x="${i * 46 - 6}" width="22" height="170" fill="#fff" opacity=".05"/>`).join("")}${glow(330, 70, 170, "#ffe6b0", 0.6)}
    <rect y="172" width="480" height="48" fill="${vg("#9a6238", "#5e3a1e")}"/><rect y="168" width="480" height="6" fill="#6a4426"/>
    <rect x="22" y="22" width="150" height="150" rx="3" fill="${hg("#7a4c28", "#a06a3c", "#6a4022")}" stroke="#4a2c14" stroke-width="2"/>${[0, 1, 2].map((r) => `<rect x="32" y="${32 + r * 46}" width="130" height="38" fill="#3a2212"/>${["#c0503a", "#3f78b0", "#e0b040", "#4a9060", "#8a5aa8", "#c98a4a", "#5a8a9a", "#b04a5a", "#6a9a4a", "#d0a050"].map((c, i) => `<rect x="${35 + i * 12.6}" y="${38 + r * 46 + ((i * 7 + r * 5) % 4) * 2}" width="10.500" height="${32 - ((i * 7 + r * 5) % 4) * 2}" rx="1" fill="${vg(tone(["#c0503a", "#3f78b0", "#e0b040", "#4a9060", "#8a5aa8", "#c98a4a", "#5a8a9a", "#b04a5a", "#6a9a4a", "#d0a050"][(i + r * 3) % 10], 0.15), c)}"/>`).join("")}`).join("")}
    <rect x="206" y="40" width="84" height="132" fill="#4a2c14"/><rect x="212" y="46" width="72" height="126" fill="${hg("#a8703e", "#c08a54", "#94602f")}"/>${[0, 1].map((r) => [0, 1].map((c) => `<rect x="${219 + c * 32}" y="${54 + r * 58}" width="26" height="50" fill="none" stroke="#6a4020" stroke-width="2.4"/>`).join("")).join("")}${C(276, 112, 4.5, GOLD)}<path d="M272 121h8v11h-8z" fill="${metalV(GOLD)}"/>${C(276, 126, 1.7, "#2a1a10")}
    <path d="M330 172V104Q330 78 366 78Q402 78 402 104V172Z" fill="${vg("#d0645a", "#8a3230")}" stroke="#5a1e20" stroke-width="2"/><rect x="318" y="118" width="22" height="54" rx="10" fill="${vg("#d86e62", "#94383a")}"/><rect x="392" y="118" width="22" height="54" rx="10" fill="${vg("#d86e62", "#94383a")}"/><rect x="338" y="134" width="56" height="20" rx="8" fill="${vg("#e07a6c", "#a84444")}"/>
    <rect x="428" y="136" width="44" height="6" rx="2" fill="#a06a3c"/>${L("M436 142V174M464 142V174", "#7a4c28", 4)}${F("M440 122H458Q458 134 449 135Q440 134 440 122Z", "#fffaf0", 'stroke="#c0a888" stroke-width="1.2"')}${L("M458 125q6 0 5 5q-1 4 -7 3", "#fffaf0", 2)}${L("M446 116q-4 -6 0 -11t0 -11M453 116q-4 -6 0 -11t0 -11", "#ffffff", 1.8)}
    ${L("M352 60q5 -8 10 0", "#fff6d8", 0)}<text x="376" y="66" font-size="24" font-weight="bold" fill="#fff6d8">?</text><text x="394" y="50" font-size="17" font-weight="bold" fill="#fff6d8">?</text>`,
  /** 나선 계단 위의 천문대 */
  dome: () => `${bg(...NIGHT)}${stars(46, 11, 150)}${crescent(70, 50, 20)}${hill(186, "#2e4a6a", 3)}<g transform="translate(250 0)"><path d="M-84 200V118H84V200Z" fill="${hg("#8a8fb4", "#c0c6e0", "#70769c")}"/><path d="M-92 120A92 80 0 0 1 92 120Z" fill="${hg("#5a6aa8", "#8a9ad4", "#46548c")}" stroke="#2c3868" stroke-width="2"/><path d="M-6 120Q-14 62 10 41L36 48Q22 74 26 120Z" fill="#1a2450"/><path d="M4 104L46 30L58 36L22 110Z" fill="${hg("#c99a3c", "#f2d98a", "#a5762a")}" stroke="#6a4a18" stroke-width="1.6"/><rect x="-96" y="116" width="192" height="8" rx="3" fill="${metalV(GOLD)}"/><path d="M-16 200V160Q0 142 16 160V200Z" fill="#7a4a2a" stroke="#4a2c18" stroke-width="2"/>${[-58, 58].map((x) => `<path d="M${x - 11} 172V152Q${x} 138 ${x + 11} 152V172Z" fill="#ffe08a" stroke="#4a5078" stroke-width="2"/>`).join("")}</g>`,
  frozen: () => `${bg("#4a3a5c", "#6a547a")}${[["#8ed08a", "🌱"], ["#2c3f8a", "⭐"], ["#c98a4a", "🎵"]].map(([c, e], i) => `<g transform="translate(${62 + i * 130} 0)"><path d="M0 196V74Q48 18 96 74V196Z" fill="${vg(tone(c, 0.35), c)}" stroke="#d9b25a" stroke-width="5"/>${glow(48, 110, 62, "#fff4c8", 0.6)}<text x="48" y="128" font-size="38" text-anchor="middle">${e}</text></g>`).join("")}<rect y="196" width="480" height="24" fill="${vg("#8a5a3a", "#5a3a26")}"/>`,
  flower: () => `${bg("#d9f0e2", "#a6d8b4")}${glow(240, 90, 170, "#fffbe0", 0.9)}${L("M240 220Q234 160 240 112", "#3f8a3a", 7)}${F("M238 176Q198 176 184 146Q222 142 238 168Z", vg("#6ab84e", "#3f8a3a"))}${F("M240 190Q282 188 296 156Q256 154 241 180Z", vg("#6ab84e", "#3f8a3a"))}${flowerHead(240, 88, 40)}<g transform="translate(322 62) rotate(14)">${F("M0 0Q-20 -24 -28 -6Q-26 10 0 4Q26 10 28 -6Q20 -24 0 0Z", "#7a5ac0")}${L("M0 -6V8", "#3a2850", 3)}</g>`,
  twinshadow: () => `${bg("#4c4468", "#6e6088")}<rect x="112" y="18" width="256" height="170" rx="4" fill="${metalV(GOLD)}"/><rect x="126" y="32" width="228" height="142" fill="${vg("#f8ecd0", "#e4cfa2")}"/><g fill="#4a3a5a">${[204, 276].map((x, i) => `<g transform="translate(${x} 166)"><circle cy="-88" r="21"/>${i ? `<circle cx="-24" cy="-94" r="8"/><circle cx="24" cy="-94" r="8"/>` : ""}<path d="M-14 -66H14L22 -14H-22Z"/><path d="M-6 -16V0M6 -16V0" stroke="#4a3a5a" stroke-width="7"/></g>`).join("")}</g>${L("M218 108Q240 132 262 108", "#4a3a5a", 8)}`,
  clock: () => `${bg("#4a4254", "#776880")}${glow(240, 108, 160, "#ffe9b0", 0.6)}<circle cx="240" cy="110" r="94" fill="${metal(GOLD)}"/><circle cx="240" cy="110" r="82" fill="${vg("#fffaf0", "#f0e2c0")}"/>${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<text x="${(240 + Math.sin(a) * 66).toFixed(1)}" y="${(118 - Math.cos(a) * 66).toFixed(1)}" font-size="20" font-weight="bold" text-anchor="middle" fill="#4a3420">${i || 12}</text>`; }).join("")}<g transform="translate(240 110)"><path d="M0 8V-36" stroke="#2c2030" stroke-width="8" stroke-linecap="round" transform="rotate(110)"/><path d="M0 10V-58" stroke="#2c2030" stroke-width="5" stroke-linecap="round" transform="rotate(240)"/></g>${knob(240, 110, 7)}`,
  theater: () => `${bg("#5a2436", "#8a3a48")}${glow(240, 120, 150, "#ffe9b4", 0.9)}<rect y="184" width="480" height="36" fill="${vg("#a8703e", "#6a4020")}"/>
    <g transform="translate(196 184)">${F("M-18 0L-22 -46L0 -60L22 -46L18 0Z", vg("#f09a4a", "#c8641e"))}${F("M-22 -44L-24 -68L-8 -54ZM22 -44L24 -68L8 -54Z", "#d8742a")}${C(-7, -40, 2.4, "#222")}${C(7, -40, 2.4, "#222")}${F("M-10 -30Q0 -18 10 -30Z", "#fff")}${L("M0 -60V-184", "#e8d8c0", 1.2)}</g>
    <g transform="translate(284 184)">${F("M-22 0Q-30 -46 -16 -64Q0 -52 16 -64Q30 -46 22 0Z", vg("#b0885a", "#7a5836"))}${C(-8, -42, 9, "#fff")}${C(8, -42, 9, "#fff")}${C(-8, -42, 3.6, "#222")}${C(8, -42, 3.6, "#222")}${F("M-4 -34H4L0 -26Z", "#f0b63a")}${L("M0 -60V-184", "#e8d8c0", 1.2)}</g>
    ${F("M0 0H96Q84 110 20 200H0ZM480 0H384Q396 110 460 200H480Z", hg("#8a1a2c", "#d2384a", "#8a1a2c", "#d2384a", "#8a1a2c"))}<rect width="480" height="24" fill="${vg("#d2384a", "#8a1a2c")}"/>${Array.from({ length: 12 }, (_, i) => F(`M${i * 40} 22H${i * 40 + 40}Q${i * 40 + 20} 48 ${i * 40} 22Z`, i % 2 ? "#d2384a" : "#b02a3c")).join("")}`,
  portrait: () => `${bg("#e2ecf0", "#c6d4da")}${L("M176 214L214 20M304 214L266 20M240 20V44", "#9a6a3a", 8)}<rect x="164" y="30" width="152" height="162" fill="#fffdf6" stroke="#b8905a" stroke-width="5"/><clipPath id="saHalf"><rect x="164" y="30" width="76" height="162"/></clipPath>
    <g transform="translate(240 196)" stroke="#a8a098" stroke-width="1.600" fill="none"><circle cy="-74" r="34"/><circle cx="40" cy="-88" r="13"/><path d="M8 -80h10M4 -60Q14 -56 20 -62"/></g><g clip-path="url(#saHalf)"><g transform="translate(240 196)">${C(-40, -88, 14, HAIR)}${C(0, -84, 38, HAIR)}${C(0, -74, 34, SKIN)}${F("M-34 -84Q-20 -112 4 -108V-90Q-14 -92 -34 -84Z", HAIR)}${C(-13, -74, 4, "#3a2414")}${C(-21, -61, 5.5, "#ffb6a4")}${L("M-12 -58Q-4 -48 6 -50", "#b04a40", 3)}<path d="M-40 0Q-34 -40 4 -42V0Z" fill="${HANA}"/></g></g>`,
  potion: () => `${bg("#274a46", "#4c7a66")}${glow(240, 120, 150, "#a6f0b0", 0.7)}<rect y="186" width="480" height="34" fill="${vg("#7a5434", "#4a3020")}"/><path d="M216 54H264V96Q306 118 298 156Q290 186 240 186Q190 186 182 156Q174 118 216 96Z" fill="#e6fff4" opacity=".5" stroke="#eafff6" stroke-width="3"/><path d="M190 136Q240 122 290 136Q304 184 240 184Q176 184 190 136Z" fill="${vg("#9af0a0", "#3fa868")}"/><rect x="208" y="44" width="64" height="12" rx="5" fill="#e6fff4" opacity=".8"/>${[[222, 34, 7], [252, 18, 10], [236, 150, 5], [262, 162, 4], [214, 164, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#d6ffd8" opacity=".7"/>`).join("")}${books(40, 130, 186, 44, 62, ["#8a3a4a", "#3a6a8a", "#c9983a"], 3)}<text x="372" y="172" font-size="44">🌙</text>`,
  ship: () => `${bg("#4a6a92", "#86a6c0")}${cloud(70, 40, 1.2, "#aebcd0")}${cloud(410, 50, 1.3, "#aebcd0")}${sea(148, "#2c648e")}<g transform="translate(240 160) rotate(-5)">${F("M-74 -8H78L56 26H-52Z", vg("#a8683a", "#6a3c1c"))}${L("M-4 -8V-112", "#6a4020", 6)}${F("M4 -108Q62 -76 58 -22H4Z", vg("#fffaf0", "#dccfb0"))}${F("M-10 -98Q-52 -66 -48 -22H-10Z", vg("#fffaf0", "#dccfb0"))}<text x="26" y="-44" font-size="24" font-weight="bold" fill="#c0392b">H</text></g>${lighthouse(430, 150, 0.42, true)}${rain(8)}`,
  vault: () => `${bg("#5a5470", "#7c7690")}<circle cx="240" cy="112" r="98" fill="${metal("#a8b0be")}"/><circle cx="240" cy="112" r="80" fill="${metal("#c6ccd6")}"/>${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return knob(+(240 + Math.sin(a) * 89).toFixed(1), +(112 - Math.cos(a) * 89).toFixed(1), 5, "#d6dae2"); }).join("")}<g stroke="${GOLD}" stroke-width="9" stroke-linecap="round">${[0, 60, 120].map((d) => `<path d="M240 66V158" transform="rotate(${d} 240 112)"/>`).join("")}</g>${knob(240, 112, 17)}${Array.from({ length: 4 }, (_, i) => `<rect x="${[20, 72, 372, 424][i]}" y="${i % 2 ? 60 : 84}" width="38" height="46" fill="${["#c9a24a", "#6ab84e", "#4a78c0", "#d0605a"][i]}" stroke="${GOLD}" stroke-width="4"/>`).join("")}`,
  meet: () => `${bg(...DAWN)}${glow(396, 46, 120, "#fff2c0", 1)}${C(396, 46, 20, "#fff6d6")}${cloud(120, 44, 0.9)}${hill(160, "#8cc46a", 3)}${house(110, 172, 0.62, "#cfe6f2", "#a48cb8")}${hill(186, "#6aae54", 6)}${haru(270, 208, 1.25)}${[[40, "#e8604e"], [72, "#f4c03a"], [350, "#5a8ae0"], [388, "#e8604e"], [430, "#ffffff"]].map(([x, c]) => `${L(`M${x} 216V200`, "#3f7a34", 2.5)}${C(Number(x), 197, 6, String(c))}`).join("")}`,
  goldkey: () => `${bg("#6a4c3a", "#a07a54")}${glow(240, 110, 170, "#ffe9a8", 0.8)}${boxOpen(240, 178, 1.7)}<g transform="translate(200 104) rotate(-16)">${key(0, 0, 2.3, GOLD)}</g><g transform="translate(330 84) rotate(8)"><rect x="-46" y="-22" width="92" height="42" rx="5" fill="#fff8e4" stroke="#c9a86a" stroke-width="2"/><text y="7" font-size="19" text-anchor="middle" fill="#33508f" font-weight="bold">— 하나</text></g>`,
  train: () => `${bg(...NIGHT)}${stars(40, 9)}${crescent(70, 46, 22)}${hill(172, "#2e4a6a", 4)}<rect y="200" width="480" height="5" fill="#9aa4b8"/>${Array.from({ length: 13 }, (_, i) => `<rect x="${i * 40}" y="203" width="12" height="8" fill="#5a4030"/>`).join("")}
    <path d="M412 158L480 128V200L412 180Z" fill="#fff0b0" opacity=".5"/><g><rect x="20" y="118" width="142" height="70" rx="9" fill="${vg("#4a74c4", "#2c4a8a")}"/><rect x="172" y="118" width="142" height="70" rx="9" fill="${vg("#4a74c4", "#2c4a8a")}"/><path d="M324 188V112H364V136H410Q418 160 414 188Z" fill="${vg("#e0584a", "#a03228")}"/><rect x="386" y="108" width="14" height="30" fill="#3a4258"/>${[34, 76, 118, 186, 228, 270].map((x) => `<rect x="${x}" y="130" width="30" height="26" rx="4" fill="#ffe9a4"/>`).join("")}<rect x="332" y="120" width="24" height="20" rx="3" fill="#ffe9a4"/><rect x="20" y="164" width="294" height="5" fill="${GOLD}"/>${[48, 134, 200, 286, 344, 394].map((x) => C(x, 192, 11, "#28304a") + C(x, 192, 5, "#c0c8d8")).join("")}${C(412, 162, 6, "#fff6c8")}</g>${cloud(368, 82, 0.6, "#e2e6f2")}${cloud(300, 58, 0.8, "#e2e6f2")}`,
  cloudpost: () => `${bg("#8ec4ee", "#d6ecfa", "#fdf2dc")}${cloud(70, 70, 1)}${cloud(420, 56, 1.1)}<g transform="translate(240 168)"><rect x="-70" y="-78" width="140" height="80" fill="${vg("#fff4e2", "#ecd6b4")}" stroke="#b08a5a" stroke-width="2"/><path d="M-84 -76L0 -126L84 -76Z" fill="${vg("#e8604e", "#b03a30")}"/><rect x="-16" y="-44" width="32" height="46" rx="12" fill="#4a78c0" stroke="#2c4a84" stroke-width="2"/>${[-46, 46].map((x) => `<rect x="${x - 13}" y="-54" width="26" height="24" rx="3" fill="#bfe4fa" stroke="#b08a5a" stroke-width="2"/>`).join("")}${envelope(0, -90, 0.5)}</g>${cloud(130, 192, 1.6)}${cloud(350, 194, 1.7)}${cloud(240, 212, 1.8)}`,
  letters: () => `${bg("#f6e2c0", "#e2be8c")}${glow(240, 90, 190, "#fffbe6", 0.9)}${Array.from({ length: 26 }, (_, i) => { const r = rng(i + 3); r(); return envelope(40 + ((i * 83) % 400), 200 - Math.floor(i / 7) * 32 + r() * 14, 0.9, r() * 50 - 25, ["#fff8ea", "#fde6e0", "#e6f0fb", "#fdf3cc"][i % 4]); }).join("")}<g transform="translate(240 64) rotate(-5)"><rect x="-96" y="-34" width="192" height="68" rx="3" fill="#fffdf6" stroke="#b08a5a" stroke-width="2"/><text y="9" font-size="23" text-anchor="middle" fill="#33508f" font-weight="bold">하루 오빠에게</text></g>`,
  balloon: () => `${bg("#28386e", "#6a7cb4", "#e0b0a0")}${stars(16, 4, 80)}${sea(170, "#35608e")}${lighthouse(410, 178, 0.8, false)}<g transform="translate(170 98)">${F("M-52 -30Q-54 -84 0 -86Q54 -84 52 -30Q40 14 12 34H-12Q-40 14 -52 -30Z", hg("#c23a4a", "#ee7a6a", "#fff0dc", "#ee7a6a", "#c23a4a"))}${envelope(0, -36, 0.8)}${L("M-12 34L-14 56M12 34L14 56", "#7a5a34", 2)}<rect x="-18" y="56" width="36" height="24" rx="4" fill="${vg("#c08a4c", "#7a5026")}"/>${kid(0, 60, "#4a9a78", false, 0.34)}</g>${cloud(300, 70, 0.8, "#c8cce6")}`,
  hana: () => `${bg("#3a4a72", "#7a7ea4")}<path d="M480 40L140 -10V140Z" fill="#fff0b4" opacity=".35"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${250 + i * 38}" y="${184 - i * 24}" width="240" height="${40 + i * 24}" fill="${vg(tone("#a89c94", 0.1 - i * 0.03), tone("#a89c94", -0.2))}"/>`).join("")}${L("M262 140L470 8", "#5a4a44", 5)}${hana(296, 160, 1.15, true)}<rect y="208" width="480" height="12" fill="#6a605c"/>${glow(296, 90, 100, "#ffe9b0", 0.4)}`,
  reunion: () => `${bg("#ffe6c0", "#f6c08c")}${glow(240, 100, 210, "#fffbe8", 1)}<rect y="196" width="480" height="24" fill="${vg("#c0804c", "#8a5430")}"/>${Array.from({ length: 11 }, (_, i) => F(`M${i * 44} ${10 + Math.sin(i / 1.6) * 6}h40l-20 26Z`, ["#e8604e", "#f4c03a", "#4a8ad0", "#5aae6a"][i % 4])).join("")}${haru(170, 204, 1.22, false)}${hana(310, 204, 1.22)}<g transform="translate(240 200)"><rect x="-32" y="-34" width="64" height="32" rx="5" fill="${vg("#fff6ea", "#f2d6c2")}"/><path d="M-32 -26q8 12 16 0t16 0t16 0t16 0V-34H-32Z" fill="#f08aa0"/>${[-16, 0, 16].map((x) => `<rect x="${x - 2}" y="-50" width="4" height="16" fill="#5a9ae0"/>${C(x, -55, 4, "#ffb83a")}`).join("")}</g>`,
  thirdkey: () => `${bg("#5a4a78", "#a87c96")}${glow(240, 104, 170, "#ffe9b0", 0.9)}${boxOpen(240, 180, 1.8)}<g transform="translate(180 100) rotate(-12)">${key(0, 0, 2, GOLD)}</g><g transform="translate(306 92) rotate(9)"><rect x="-54" y="-34" width="108" height="68" rx="3" fill="#fffdf4" stroke="#c9a86a" stroke-width="2"/><text x="40" y="24" font-size="17" text-anchor="end" fill="#a88a5a">— H</text></g>${stamp(334, 66, 0.9)}`,
  blankcard: () => `${bg("#3f3a66", "#8a6e96")}${glow(240, 104, 190, "#ffe9b0", 0.9)}<rect y="182" width="480" height="38" fill="${vg("#8a5a34", "#54341e")}"/><g transform="rotate(-3 240 110)"><rect x="140" y="40" width="200" height="130" rx="4" fill="${vg("#fffdf6", "#efe2c4")}" stroke="#c9a86a" stroke-width="2.4"/>${[74, 98, 122].map((y) => L(`M162 ${y}H${y === 122 ? 250 : 300}`, "#e2d2ac", 2)).join("")}<text x="318" y="154" font-size="22" text-anchor="end" fill="#a88a5a" font-weight="bold">— H</text></g>${stamp(316, 62, 1.1)}<g transform="translate(386 172) rotate(34)">${F("M-5 0V-92H5V0L0 14Z", hg("#e8b03a", "#ffd97a", "#c98a24"))}${F("M-5 0H5L0 14Z", "#f2dcb8")}${F("M-1.8 9H1.8L0 14Z", "#33508f")}<rect x="-5" y="-100" width="10" height="10" rx="2" fill="#e8808a"/></g>`,
  diarylast: () => `${bg("#f0dcb8", "#d8b888")}<g transform="translate(240 112) rotate(-2)"><rect x="-150" y="-96" width="300" height="190" rx="4" fill="#fffaf0" stroke="#c9a878" stroke-width="2"/>${C(110, -66, 18, "#ffcf3f")}${Array.from({ length: 8 }, (_, i) => `<path d="M110 -90v-9" stroke="#ffcf3f" stroke-width="4" stroke-linecap="round" transform="rotate(${i * 45} 110 -66)"/>`).join("")}${L("M-140 74H140", "#7ab84a", 9)}${haru(-74, 72, 0.98, false)}${hana(74, 72, 0.98)}${kid(0, 72, "#4a9a78", false, 1.1, true)}</g>`,
};

/** 그림 이름 → SVG. 없는 이름이면 빈 글 */
export function storyArt(name: string): string {
  const draw = ART[name];
  return draw ? `<svg viewBox="0 0 480 220" role="img" aria-label="이야기 그림">${draw()}${defs()}</svg>` : "";
}
export const STORY_ART_NAMES = Object.keys(ART);
