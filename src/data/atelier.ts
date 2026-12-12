import type { GameState, Room } from "../engine/types";
import { LETTERS, openLock } from "../engine/locks";
import { toAtelier } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 물감 색 이름 → 칠할 색 */
export const PAINT: Record<string, string> = {
  빨강: "#d0443c",
  노랑: "#e9c845",
  파랑: "#3b6fd1",
  하양: "#f4f1e8",
  검정: "#26221f",
  금색: "#c9a13a",
  주황: "#e8893a",
  초록: "#3f9e5a",
  보라: "#8a55c9",
  분홍: "#f0a3b4",
  회색: "#8d8a86",
};

/** 동쪽 벽 색 섞기 표 (섞는 두 물감 → 만들어지는 색) */
export const MIXES: [string, string, string][] = [
  ["빨강", "노랑", "주황"],
  ["파랑", "노랑", "초록"],
  ["빨강", "파랑", "보라"],
  ["빨강", "하양", "분홍"],
  ["하양", "검정", "회색"],
];

/** 천을 덮어 둔 정물화에 칠한 색 (모두 섞어서 만든 색) */
export const STILL_LIFE = [
  { thing: "오렌지", color: "주황" },
  { thing: "장미", color: "분홍" },
  { thing: "물병", color: "회색" },
];
/** 물감 장(버튼 자물쇠): 튜브 버튼들과 정답 = 정물화 색을 만드는 데 든 튜브 */
export const CABINET_TUBES = ["빨강", "노랑", "파랑", "하양", "검정", "금색"];
export const CABINET_ANSWER = CABINET_TUBES.filter((t) =>
  STILL_LIFE.some((s) => MIXES.some(([a, b, c]) => c === s.color && (a === t || b === t)))
); // 빨강·노랑·하양·검정

/** 동쪽 액자 여섯 점. night = 밤 그림 */
export const FRAMES = [
  { n: "I", title: "해바라기 들판", night: false, sky: "#9fd3f0", ground: "#d9b23a", orb: "#ffd84a" },
  { n: "II", title: "달빛 호수", night: true, sky: "#16244a", ground: "#2a3f6a", orb: "#f4ecc4" },
  { n: "III", title: "별 헤는 언덕", night: true, sky: "#1a1838", ground: "#2e3a2a", orb: "#f4ecc4" },
  { n: "IV", title: "정오의 시장", night: false, sky: "#a8dcf4", ground: "#c07a4a", orb: "#ffe066" },
  { n: "V", title: "등대가 지키는 바다", night: true, sky: "#101a34", ground: "#1c3450", orb: "#fff2a8" },
  { n: "VI", title: "아침 빵집", night: false, sky: "#f6c9a0", ground: "#a8744a", orb: "#ffb347" },
];
/** 조명 스위치(스위치 자물쇠): 밤 그림 액자등만 켠다 */
export const SWITCH_LABELS = FRAMES.map((f) => f.n);
export const SWITCH_ANSWER = FRAMES.filter((f) => f.night).map((f) => f.n); // II·III·V

/** 초상화에 자외선을 비추면 나오는 거울 글씨 = 화구 상자(알파벳 자물쇠) */
export const MIRROR_WORD = "VERSO";

/** 화구 상자 속 물감 튜브 번호 */
export const TUBE_NO: Record<string, number> = { 빨강: 1, 노랑: 2, 파랑: 4 };
/** 남쪽 H의 자화상 옷 색 (위에서부터) */
export const SELF_PORTRAIT = [
  { part: "모자", color: "초록" },
  { part: "목도리", color: "주황" },
  { part: "외투", color: "보라" },
];
/** 그림 뒤 숨은 문의 3자리 다이얼 = 옷 색마다 섞은 두 튜브 번호의 합 */
export const LATCH_CODE = SELF_PORTRAIT.map((p) => {
  const [a, b] = MIXES.find((m) => m[2] === p.color)!;
  return String(TUBE_NO[a] + TUBE_NO[b]);
}).join(""); // "635"

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

function wall(label: string, inner: string, s: GameState) {
  const lit = !!s.flags.lightsOn;
  const planks = Array.from({ length: 10 }, (_, i) => `<rect x="${i * 80}" y="400" width="78" height="100" fill="${i % 2 ? "#6a4a30" : "#5e4129"}"/>`).join("");
  const splats = [
    [120, 440, "#d0443c"], [300, 470, "#3b6fd1"], [520, 430, "#e9c845"], [690, 465, "#3f9e5a"], [410, 485, "#e8893a"],
  ].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="5" fill="${c}" opacity="0.6"/>`).join("");
  return svg(`
    <rect width="800" height="400" fill="#e6dccb"/>
    <rect width="800" height="400" fill="#000" opacity="${lit ? 0.02 : 0.06}"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${i * 100}" y="0" width="2" height="400" fill="#c8bca6" opacity="0.5"/>`).join("")}
    <rect y="0" width="800" height="16" fill="#8a6a4a"/>
    ${planks}${splats}
    <rect y="394" width="800" height="10" fill="#4a3220"/>
    ${inner}
    <text x="16" y="40" fill="#4a3a2a" opacity="0.6" font-size="16">${label}</text>`);
}

/** 액자 속 작은 풍경화 */
export function miniPainting(f: (typeof FRAMES)[number], x: number, y: number, w: number, h: number) {
  const stars = f.night
    ? Array.from({ length: 6 }, (_, i) => `<circle cx="${x + w * ((i * 37) % 100) / 100}" cy="${y + h * (0.08 + ((i * 23) % 40) / 100)}" r="${Math.max(1, w / 80)}" fill="#fff8d0"/>`).join("")
    : "";
  const orb = f.night
    ? `<circle cx="${x + w * 0.72}" cy="${y + h * 0.25}" r="${w * 0.1}" fill="${f.orb}"/><circle cx="${x + w * 0.76}" cy="${y + h * 0.22}" r="${w * 0.09}" fill="${f.sky}"/>`
    : `<circle cx="${x + w * 0.72}" cy="${y + h * 0.25}" r="${w * 0.12}" fill="${f.orb}"/>`;
  const extra =
    f.n === "V"
      ? `<rect x="${x + w * 0.18}" y="${y + h * 0.3}" width="${w * 0.08}" height="${h * 0.32}" fill="#e8e0d0"/><polygon points="${x + w * 0.22},${y + h * 0.3} ${x + w * 0.6},${y + h * 0.2} ${x + w * 0.6},${y + h * 0.36}" fill="#fff2a8" opacity="0.5"/>`
      : f.n === "VI"
        ? `<rect x="${x + w * 0.2}" y="${y + h * 0.38}" width="${w * 0.45}" height="${h * 0.3}" fill="#e8c8a0"/><polygon points="${x + w * 0.15},${y + h * 0.4} ${x + w * 0.42},${y + h * 0.22} ${x + w * 0.7},${y + h * 0.4}" fill="#a0402a"/>`
        : f.n === "I"
          ? Array.from({ length: 4 }, (_, i) => `<circle cx="${x + w * (0.15 + i * 0.2)}" cy="${y + h * 0.72}" r="${w * 0.06}" fill="#f0b020" stroke="#6a4010"/>`).join("")
          : f.n === "IV"
            ? Array.from({ length: 3 }, (_, i) => `<polygon points="${x + w * (0.1 + i * 0.28)},${y + h * 0.65} ${x + w * (0.22 + i * 0.28)},${y + h * 0.45} ${x + w * (0.34 + i * 0.28)},${y + h * 0.65}" fill="${["#d0443c", "#f4f1e8", "#3b6fd1"][i]}"/>`).join("")
            : f.n === "III"
              ? `<path d="M${x} ${y + h * 0.75} Q ${x + w * 0.5} ${y + h * 0.45} ${x + w} ${y + h * 0.75}" fill="#3a4a32"/>`
              : `<ellipse cx="${x + w * 0.5}" cy="${y + h * 0.78}" rx="${w * 0.4}" ry="${h * 0.08}" fill="#f4ecc4" opacity="0.35"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f.sky}"/>${stars}${orb}
    <rect x="${x}" y="${y + h * 0.66}" width="${w}" height="${h * 0.34}" fill="${f.ground}"/>${extra}`;
}

/** 이젤 위 그리다 만 초상화 (손님 얼굴 반쪽) */
export function guestPortrait(x: number, y: number, w: number, h: number, uv: boolean) {
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  const r = w * 0.28;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${uv ? "#1a1238" : "#f1ead8"}"/>
    <path d="M${cx} ${cy - r * 1.2} A ${r} ${r * 1.2} 0 0 0 ${cx} ${cy + r * 1.2} Z" fill="${uv ? "#3a2a5a" : "#e8b896"}"/>
    <path d="M${cx} ${cy - r * 1.2} A ${r} ${r * 1.2} 0 0 1 ${cx} ${cy + r * 1.2}" fill="none" stroke="${uv ? "#6a5a9a" : "#8a7a6a"}" stroke-width="1.5" stroke-dasharray="4 3"/>
    <path d="M${cx - r * 1.05} ${cy - r * 0.2} Q ${cx - r * 0.9} ${cy - r * 1.6} ${cx} ${cy - r * 1.25}" fill="none" stroke="${uv ? "#4a3a6a" : "#5a3a22"}" stroke-width="${w * 0.06}"/>
    <ellipse cx="${cx - r * 0.45}" cy="${cy - r * 0.15}" rx="${r * 0.14}" ry="${r * 0.08}" fill="${uv ? "#5a4a7a" : "#3a2a1a"}"/>
    <circle cx="${cx + r * 0.45}" cy="${cy - r * 0.15}" r="${r * 0.12}" fill="none" stroke="${uv ? "#6a5a9a" : "#8a7a6a"}" stroke-dasharray="3 2"/>
    <path d="M${cx - r * 0.4} ${cy + r * 0.55} Q ${cx} ${cy + r * 0.7} ${cx} ${cy + r * 0.55}" stroke="${uv ? "#6a4a8a" : "#a0504a"}" stroke-width="3" fill="none"/>
    <path d="M${x + w * 0.15} ${y + h} Q ${cx} ${y + h * 0.72} ${x + w * 0.85} ${y + h}" fill="${uv ? "#2a2048" : "#7a8aa0"}" opacity="0.8"/>
    ${uv ? `<text x="${cx}" y="${y + h * 0.9}" font-size="${w * 0.2}" font-weight="bold" font-family="serif" text-anchor="middle" fill="#9fffd0" transform="translate(${2 * cx} 0) scale(-1 1)">${MIRROR_WORD}</text>` : ""}`;
}

/** 남쪽 벽 H의 자화상 (얼굴은 그림자) */
export function selfPortrait(x: number, y: number, w: number, h: number) {
  const cx = x + w / 2;
  const [hat, scarf, coat] = SELF_PORTRAIT.map((p) => PAINT[p.color]);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#3a3028"/>
    <path d="M${x + w * 0.1} ${y + h} L ${x + w * 0.2} ${y + h * 0.55} Q ${cx} ${y + h * 0.45} ${x + w * 0.8} ${y + h * 0.55} L ${x + w * 0.9} ${y + h} Z" fill="${coat}"/>
    <rect x="${x + w * 0.3}" y="${y + h * 0.46}" width="${w * 0.4}" height="${h * 0.08}" rx="${h * 0.03}" fill="${scarf}"/>
    <rect x="${x + w * 0.52}" y="${y + h * 0.5}" width="${w * 0.1}" height="${h * 0.2}" fill="${scarf}"/>
    <ellipse cx="${cx}" cy="${y + h * 0.34}" rx="${w * 0.17}" ry="${h * 0.13}" fill="#1a1410"/>
    <rect x="${x + w * 0.28}" y="${y + h * 0.16}" width="${w * 0.44}" height="${h * 0.06}" rx="4" fill="${hat}"/>
    <rect x="${x + w * 0.34}" y="${y + h * 0.04}" width="${w * 0.32}" height="${h * 0.14}" rx="6" fill="${hat}"/>`;
}

/** 정물화 (주황 오렌지, 분홍 장미, 회색 물병) */
export function stillLife(x: number, y: number, w: number, h: number) {
  const c = (n: string) => PAINT[n];
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#efe8d6"/>
    <line x1="${x}" y1="${y + h * 0.72}" x2="${x + w}" y2="${y + h * 0.72}" stroke="#b8ad98" stroke-width="1.5"/>
    <path d="M${x + w * 0.62} ${y + h * 0.82} L ${x + w * 0.6} ${y + h * 0.45} Q ${x + w * 0.6} ${y + h * 0.3} ${x + w * 0.68} ${y + h * 0.26} L ${x + w * 0.68} ${y + h * 0.18} L ${x + w * 0.78} ${y + h * 0.18} L ${x + w * 0.78} ${y + h * 0.26} Q ${x + w * 0.86} ${y + h * 0.3} ${x + w * 0.86} ${y + h * 0.45} L ${x + w * 0.84} ${y + h * 0.82} Z" fill="${c("회색")}"/>
    ${[0.18, 0.32, 0.25].map((px, i) => `<circle cx="${x + w * px}" cy="${y + h * (i === 2 ? 0.66 : 0.76)}" r="${w * 0.08}" fill="${c("주황")}"/>`).join("")}
    ${[0.66, 0.73, 0.8].map((px, i) => `<line x1="${x + w * 0.73}" y1="${y + h * 0.2}" x2="${x + w * px}" y2="${y + h * (0.06 + (i % 2) * 0.04)}" stroke="#6a5a4a" stroke-width="2"/><circle cx="${x + w * px}" cy="${y + h * (0.06 + (i % 2) * 0.04)}" r="${w * 0.045}" fill="${c("분홍")}"/>`).join("")}`;
}

/** 물감 튜브 */
function tube(x: number, y: number, color: string, label = "") {
  return `<g transform="translate(${x} ${y})">
    <rect x="0" y="0" width="16" height="42" rx="3" fill="#e8e4dc" stroke="#555" stroke-width="1"/>
    <rect x="0" y="10" width="16" height="20" fill="${color}"/>
    <rect x="4" y="-8" width="8" height="9" fill="#333"/>
    ${label ? `<text x="8" y="58" font-size="12" text-anchor="middle" fill="#2a2018">${label}</text>` : ""}</g>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  const beams = `<polygon points="200,20 600,20 700,400 100,400" fill="#fff6d8" opacity="0.12"/>`;
  return wall("북쪽 · 천창과 이젤", `
    <g data-hotspot="skylight">
      <polygon points="180,22 620,22 590,150 210,150" fill="#a9d4f0" stroke="#5a4a3a" stroke-width="8"/>
      ${[290, 400, 510].map((x) => `<line x1="${x}" y1="22" x2="${x - (x - 400) * 0.07}" y2="150" stroke="#5a4a3a" stroke-width="5"/>`).join("")}
      <line x1="195" y1="86" x2="605" y2="86" stroke="#5a4a3a" stroke-width="5"/>
      <ellipse cx="300" cy="60" rx="40" ry="10" fill="#fff" opacity="0.6"/>
    </g>
    ${beams}
    <g data-hotspot="easel">
      <line x1="300" y1="395" x2="345" y2="170" stroke="#7a5432" stroke-width="9"/>
      <line x1="390" y1="395" x2="345" y2="170" stroke="#7a5432" stroke-width="9"/>
      <line x1="345" y1="395" x2="345" y2="230" stroke="#6a4428" stroke-width="7"/>
      <rect x="282" y="324" width="126" height="10" fill="#6a4428"/>
      <rect x="275" y="190" width="140" height="138" fill="#c8b898" stroke="#5a3a22" stroke-width="3"/>
      ${guestPortrait(281, 196, 128, 126, !!f.uvRevealed)}
    </g>
    <g data-hotspot="stool">
      <ellipse cx="200" cy="350" rx="38" ry="10" fill="#7a5432"/>
      <line x1="175" y1="355" x2="168" y2="398" stroke="#5a3a22" stroke-width="6"/><line x1="225" y1="355" x2="232" y2="398" stroke="#5a3a22" stroke-width="6"/>
      <path d="M180 346 Q 200 330 220 346" fill="#b44a3a"/>
    </g>
    <rect x="500" y="290" width="240" height="14" fill="#7a5432"/>
    <rect x="512" y="304" width="12" height="94" fill="#5a3a22"/><rect x="716" y="304" width="12" height="94" fill="#5a3a22"/>
    <g data-hotspot="palette">
      <path d="M520 284 Q 520 262 560 262 Q 610 262 612 280 Q 600 290 580 286 Q 570 296 540 292 Z" fill="#c8a070" stroke="#6a4428" stroke-width="2"/>
      ${[["#d0443c", 538], ["#e9c845", 556], ["#3b6fd1", 574], ["#f4f1e8", 592]].map(([c, x]) => `<circle cx="${x}" cy="272" r="5" fill="${c}"/>`).join("")}
      <circle cx="550" cy="284" r="4" fill="#e8893a"/><circle cx="566" cy="283" r="4" fill="#3f9e5a"/>
    </g>
    <g data-hotspot="brushJar">
      <rect x="632" y="248" width="30" height="42" rx="4" fill="#5a7a8a" stroke="#2a3a4a" stroke-width="2"/>
      ${[[-10, "#d0443c"], [-3, "#e9c845"], [5, "#3b6fd1"], [12, "#3f9e5a"]].map(([dx, c]) => `<line x1="${647 + (dx as number) / 2}" y1="250" x2="${647 + (dx as number) * 1.6}" y2="208" stroke="#8a5a2a" stroke-width="3"/><circle cx="${647 + (dx as number) * 1.6}" cy="207" r="3" fill="${c}"/>`).join("")}
      ${f.knifeTaken ? "" : `<polygon points="655,250 668,212 672,214 662,250" fill="#c8ccd0" stroke="#555"/><rect x="655" y="236" width="8" height="16" fill="#6a4428"/>`}
    </g>
    <g data-hotspot="paintBox">
      ${f.boxOpen
        ? `<rect x="676" y="258" width="56" height="32" fill="#8a5a32" stroke="#4a2a12" stroke-width="2"/>
           <polygon points="676,258 732,258 726,228 682,228" fill="#a06a3a" stroke="#4a2a12" stroke-width="2"/>
           ${f.tubesTaken ? "" : ["#d0443c", "#e9c845", "#3b6fd1"].map((c, i) => `<rect x="${684 + i * 15}" y="262" width="10" height="20" rx="2" fill="${c}"/>`).join("")}`
        : `<rect x="676" y="258" width="56" height="32" fill="#8a5a32" stroke="#4a2a12" stroke-width="2"/>
           <rect x="676" y="252" width="56" height="8" fill="#a06a3a" stroke="#4a2a12" stroke-width="2"/>
           <rect x="686" y="266" width="36" height="14" rx="2" fill="#c9a13a"/>
           <text x="704" y="277" font-size="9" text-anchor="middle" fill="#2a1a0a">A·B·C</text>`}
    </g>
  `, s);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const frames = FRAMES.map((fr, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 120 + col * 110;
    const y = 80 + row * 130;
    const lamp = fr.night && f.lightsOn;
    return `<g data-hotspot="frame" data-n="${fr.n}">
      ${lamp ? `<polygon points="${x + 35},${y - 8} ${x + 55},${y - 8} ${x + 90},${y + 85} ${x},${y + 85}" fill="#fff2b0" opacity="0.28"/>` : ""}
      <rect x="${x + 30}" y="${y - 16}" width="30" height="8" rx="3" fill="${lamp ? "#ffe680" : "#8a7a5a"}"/>
      <rect x="${x}" y="${y}" width="90" height="70" fill="#b8893a" stroke="#5a3a12" stroke-width="3"/>
      ${miniPainting(fr, x + 7, y + 7, 76, 56)}
      <rect x="${x + 30}" y="${y + 76}" width="30" height="14" rx="2" fill="#c9a13a"/>
      <text x="${x + 45}" y="${y + 87}" font-size="11" text-anchor="middle" fill="#2a1a0a" font-family="serif">${fr.n}</text>
    </g>`;
  }).join("");
  const sw = SWITCH_LABELS.map((l, i) => {
    const on = f.lightsOn && SWITCH_ANSWER.includes(l);
    return `<rect x="${474 + i * 16}" y="${on ? 252 : 262}" width="8" height="14" rx="2" fill="${on ? "#7cf29a" : "#ddd"}"/>`;
  }).join("");
  return wall("동쪽 · 액자 벽", `
    ${frames}
    <g data-hotspot="switchPanel">
      <rect x="462" y="232" width="112" height="90" rx="6" fill="#d8d0c0" stroke="#6a5a4a" stroke-width="3"/>
      <rect x="468" y="246" width="100" height="30" fill="#8a7a6a"/>
      ${sw}
      ${f.lightsOn
        ? `<rect x="472" y="284" width="92" height="32" fill="#2a2018"/>${f.filmTaken ? "" : `<rect x="496" y="290" width="44" height="20" fill="#8a55c9" opacity="0.8"/>`}`
        : `<rect x="472" y="284" width="92" height="32" fill="#c8bca6" stroke="#6a5a4a"/><circle cx="556" cy="300" r="3" fill="#6a5a4a"/>`}
    </g>
    <g data-hotspot="colorChart">
      <rect x="610" y="80" width="150" height="190" fill="#f6f2e8" stroke="#6a5a4a" stroke-width="3"/>
      <text x="685" y="102" font-size="13" text-anchor="middle" fill="#3a2a1a">색 섞기</text>
      ${MIXES.map(([a, b, c], i) => `<circle cx="630" cy="${122 + i * 32}" r="9" fill="${PAINT[a]}" stroke="#888"/><text x="646" y="${127 + i * 32}" font-size="12" fill="#333">+</text>
        <circle cx="664" cy="${122 + i * 32}" r="9" fill="${PAINT[b]}" stroke="#888"/><text x="680" y="${127 + i * 32}" font-size="12" fill="#333">=</text>
        <circle cx="704" cy="${122 + i * 32}" r="11" fill="${PAINT[c]}" stroke="#888"/>`).join("")}
    </g>
    <g data-hotspot="bust">
      <rect x="640" y="300" width="80" height="96" fill="#d8d4cc" stroke="#9a968e" stroke-width="2"/>
      <path d="M650 300 Q 680 270 710 300 Z" fill="#ecebe6"/>
      <ellipse cx="680" cy="250" rx="24" ry="30" fill="#f0efea" stroke="#b8b4ac"/>
      <path d="M660 236 Q 680 210 700 236" fill="#e4e2dc"/>
      <rect x="672" y="276" width="16" height="16" fill="#e8e6e0"/>
    </g>
  `, s);
}

function westScene(s: GameState) {
  const f = s.flags;
  const cabOpen = !!f.cabinetOpen;
  return wall("서쪽 · 물감 장", `
    <g data-hotspot="canvasStack">
      ${[0, 1, 2].map((i) => `<rect x="${60 + i * 14}" y="${280 - i * 10}" width="90" height="${116 + i * 10}" fill="${["#c8b898", "#d8cbb0", "#bfae8e"][i]}" stroke="#7a6a4a" stroke-width="2" transform="rotate(${-6 + i * 3} ${100 + i * 14} 396)"/>`).join("")}
    </g>
    <g data-hotspot="coveredCanvas">
      <line x1="215" y1="396" x2="255" y2="150" stroke="#7a5432" stroke-width="8"/><line x1="325" y1="396" x2="285" y2="150" stroke="#7a5432" stroke-width="8"/>
      <rect x="208" y="318" width="124" height="10" fill="#6a4428"/>
      ${f.clothOff
        ? `<rect x="214" y="186" width="112" height="132" fill="#c8b898" stroke="#5a3a22" stroke-width="3"/>${stillLife(220, 192, 100, 120)}
           <path d="M200 396 Q 240 370 290 380 Q 330 372 350 396 Z" fill="#d8d0c0" stroke="#a89a80"/>`
        : `<path d="M200 330 Q 196 250 210 180 Q 270 160 330 180 Q 344 250 340 330 Q 270 345 200 330 Z" fill="#e8e2d4" stroke="#a89a80" stroke-width="2"/>
           <path d="M230 190 Q 240 260 228 325 M290 185 Q 300 260 310 330" stroke="#c8bfae" stroke-width="2" fill="none"/>
           <path d="M204 255 Q 270 268 338 255" stroke="#8a5a2a" stroke-width="4" fill="none"/>
           <circle cx="270" cy="262" r="5" fill="#8a5a2a"/>`}
    </g>
    <g data-hotspot="paintCabinet">
      <rect x="400" y="150" width="170" height="246" fill="#6a4a32" stroke="#3a2414" stroke-width="3"/>
      ${cabOpen
        ? `<rect x="410" y="160" width="150" height="226" fill="#2a1a10"/>
           ${[220, 290].map((y) => `<rect x="410" y="${y}" width="150" height="6" fill="#6a4a32"/>`).join("")}
           ${CABINET_TUBES.map((t, i) => tube(420 + i * 22, 236 + (i % 2) * 4, PAINT[t])).join("")}
           <polygon points="400,150 400,396 352,410 352,140" fill="#7a5a3a" stroke="#3a2414" stroke-width="3"/>`
        : `<line x1="485" y1="160" x2="485" y2="386" stroke="#3a2414" stroke-width="3"/>
           <rect x="436" y="230" width="98" height="64" rx="6" fill="#c9a13a" stroke="#5a4010" stroke-width="2"/>
           ${CABINET_TUBES.map((t, i) => `<circle cx="${452 + (i % 3) * 33}" cy="${250 + Math.floor(i / 3) * 26}" r="9" fill="${PAINT[t]}" stroke="#3a2a10"/>`).join("")}
           <circle cx="478" cy="320" r="5" fill="#c9a13a"/><circle cx="492" cy="320" r="5" fill="#c9a13a"/>`}
    </g>
    ${cabOpen ? `<g data-hotspot="cabinetNote"><rect x="440" y="320" width="80" height="50" fill="#f4ecd8" transform="rotate(-4 480 345)"/><line x1="450" y1="336" x2="508" y2="334" stroke="#777"/><line x1="450" y1="348" x2="504" y2="346" stroke="#777"/></g>` : ""}
    <g data-hotspot="lampStand">
      ${f.lampOn ? `<polygon points="640,150 700,150 760,396 580,396" fill="#ffe9a8" opacity="0.18"/>` : ""}
      <line x1="670" y1="150" x2="670" y2="390" stroke="#2a2a2a" stroke-width="6"/>
      <line x1="670" y1="390" x2="630" y2="398" stroke="#2a2a2a" stroke-width="5"/><line x1="670" y1="390" x2="710" y2="398" stroke="#2a2a2a" stroke-width="5"/>
      <polygon points="640,150 700,150 688,110 652,110" fill="${f.lampOn ? "#f6e2a0" : "#d8c890"}" stroke="#6a5a3a" stroke-width="2"/>
      ${f.lampOn ? `<circle cx="670" cy="152" r="9" fill="#fff6c8"/>` : ""}
    </g>
  `, s);
}

function southScene(s: GameState) {
  const f = s.flags;
  const open = !!f.portraitOpen;
  const frame = `<rect x="320" y="110" width="170" height="270" fill="#b8893a" stroke="#5a3a12" stroke-width="4"/>${selfPortrait(334, 124, 142, 242)}
    <rect x="370" y="352" width="70" height="14" fill="#c9a13a"/><text x="405" y="363" font-size="9" text-anchor="middle" fill="#2a1a0a">H 자화상</text>`;
  return wall("남쪽 · H의 자화상", `
    <g data-hotspot="mirror">
      <ellipse cx="160" cy="230" rx="70" ry="120" fill="#7a5a32"/>
      <ellipse cx="160" cy="230" rx="60" ry="110" fill="${f.uvRevealed ? "#a8b8c8" : "#bccad6"}"/>
      <path d="M120 170 L 150 140 M130 210 L 175 165" stroke="#fff" stroke-width="4" opacity="0.6"/>
      ${f.uvRevealed ? `<text x="160" y="250" font-size="16" text-anchor="middle" font-family="serif" fill="#7affc8" opacity="0.8">${MIRROR_WORD}</text>` : `<rect x="140" y="230" width="40" height="40" fill="#c8b898" opacity="0.5"/>`}
      <line x1="120" y1="350" x2="110" y2="398" stroke="#5a3a22" stroke-width="6"/><line x1="200" y1="350" x2="210" y2="398" stroke="#5a3a22" stroke-width="6"/>
    </g>
    ${open
      ? `<g data-hotspot="door">
           <rect x="334" y="124" width="142" height="272" fill="#0e1a12"/>
           <rect x="334" y="124" width="142" height="272" fill="#3aff8a" opacity="0.08"/>
           <path d="M345 396 L 360 330 L 450 330 L 465 396 Z" fill="#1a2a1e"/>
           <circle cx="405" cy="220" r="40" fill="#5aff9a" opacity="0.12"/>
         </g>
         <g transform="translate(320 0) scale(0.35 1) translate(-320 0)">${frame}</g>`
      : `<g data-hotspot="selfPortrait">${frame}</g>
         <g data-hotspot="latch">
           <rect x="480" y="236" width="34" height="50" rx="4" fill="#c9a13a" stroke="#5a4010" stroke-width="2"/>
           ${[0, 1, 2].map((i) => `<rect x="486" y="${242 + i * 14}" width="22" height="11" rx="2" fill="#2a2018"/><text x="497" y="${251 + i * 14}" font-size="9" text-anchor="middle" fill="#e8dcc0">0</text>`).join("")}
         </g>`}
    <g data-hotspot="apron">
      <rect x="600" y="120" width="10" height="10" fill="#5a3a22"/>
      <path d="M605 128 L 580 160 L 572 300 Q 605 312 640 300 L 632 160 Z" fill="#cfc4ae" stroke="#8a7a5a" stroke-width="2"/>
      ${[["#d0443c", 590, 200], ["#3b6fd1", 615, 240], ["#e9c845", 596, 270], ["#3f9e5a", 622, 190]].map(([c, x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${c}" opacity="0.8"/>`).join("")}
    </g>
  `, s);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const atelier: Room = {
  id: "atelier",
  title: "화가의 아틀리에",
  intro: "물감 냄새가 가득한 화가의 작업실에 갇혔다. 천창으로 빛이 쏟아진다. ◀ ▶ 로 둘러보자.",
  story: toAtelier,
  startScene: "north",
  view3d: () => import("./atelier3d").then((m) => m.createAtelier3D()),
  winMessage: "자화상이 문처럼 열리자, 그 뒤로 초록빛 연기가 새어 나오는 좁은 통로가 드러났다. 화가의 아틀리에를 빠져나왔다!",

  items: {
    knife: { name: "팔레트 나이프", icon: "🔪", description: "물감을 섞고 긁어내는 얇은 금속 칼. 끈 정도는 쉽게 자를 수 있겠다." },
    torch: { name: "손전등", icon: "🔦", description: "평범한 손전등. 렌즈 앞에 무언가 덧댈 수 있는 홈이 있다." },
    film: { name: "보라색 필름", icon: "🟪", description: "짙은 보라색 셀로판 필름. 빛을 비추면 보랏빛이 된다." },
    uvTorch: { name: "자외선 손전등", icon: "🔮", description: "보라 필름을 씌운 손전등. 눈에 안 보이던 형광 물감이 빛난다." },
    tubes: {
      name: "번호 붙은 물감 튜브",
      icon: "🎨",
      description: `빨강 ${TUBE_NO["빨강"]}번, 노랑 ${TUBE_NO["노랑"]}번, 파랑 ${TUBE_NO["파랑"]}번. 쪽지: 「섞은 색의 번호 = 섞은 두 물감 번호의 합」`,
    },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* 북쪽: 천창·이젤·작업대 */
    skylight(ctx) {
      ctx.say("커다란 천창으로 하얀 빛이 쏟아진다. 낮 그림은 이 빛 하나로 충분하겠다.");
    },
    stool(ctx) {
      ctx.say("물감 얼룩투성이 둥근 의자. 화가는 여기 앉아 당신을 그리고 있었던 걸까?");
    },
    palette(ctx) {
      ctx.say("나무 팔레트. 빨강·노랑·파랑·하양을 짜 두고, 옆에서 주황과 초록을 섞어 만든 자국이 남아 있다.");
    },
    brushJar(ctx) {
      if (ctx.flag("knifeTaken")) return ctx.say("붓통에는 굳은 붓들만 꽂혀 있다.");
      ctx.set("knifeTaken");
      ctx.give("knife");
      ctx.play("pickup");
      ctx.say("🔪 붓들 사이에 꽂힌 팔레트 나이프를 뽑았다!");
    },
    easel(ctx) {
      const sel = ctx.selected();
      if (!ctx.flag("uvRevealed") && sel === "uvTorch") {
        ctx.set("uvRevealed");
        ctx.play("beep");
        ctx.effect("flash");
      } else if (!ctx.flag("uvRevealed") && sel === "torch") {
        return ctx.say("손전등으로 비춰 봤지만 평범한 빛으로는 아무것도 달라지지 않는다.");
      }
      const uv = ctx.flag("uvRevealed");
      ctx.openModal(`<h3>그리다 만 초상화</h3>
        ${svg(guestPortrait(10, 10, 260, 260, uv), "0 0 280 280")}
        <p>${uv
          ? "보랏빛 아래, 초상화 아래쪽에 형광 글자가 떠올랐다! 그런데 글자가 모두 좌우로 뒤집혀 있다."
          : "당신의 얼굴이다. 왼쪽 반만 칠해져 있고, 오른쪽은 연필 밑그림뿐이다. 아래쪽 물감이 묘하게 두껍다."}</p>`);
      ctx.say(uv ? "형광 물감은 불을 꺼도 한동안 은은하게 빛난다. 뒤집힌 글자는 어떻게 읽지?" : "이젤 위에 그리다 만 초상화가 있다.");
    },
    paintBox(ctx) {
      if (!ctx.flag("boxOpen")) {
        return openLock(ctx, {
          id: "atelierBox",
          kind: "dial",
          title: "화구 상자",
          desc: "놋쇠 걸쇠에 알파벳 바퀴 다섯 개. 뚜껑에 <i>「거꾸로 쓴 글씨는 거울이 바로 읽어 준다네」</i> 라고 새겨져 있다.",
          answer: MIRROR_WORD,
          alphabet: LETTERS,
          onOpen: () => {
            ctx.set("boxOpen");
            ctx.set("tubesTaken");
            ctx.give("tubes");
          },
          success: "철컥! 화구 상자가 열렸다. 🎨 번호가 붙은 물감 튜브 세 개와 쪽지를 챙겼다.",
        });
      }
      ctx.play("paper");
      ctx.openModal(`<h3>화구 상자 속 쪽지</h3>
        ${svg(["빨강", "노랑", "파랑"].map((c, i) => tube(30 + i * 70, 20, PAINT[c], `${c} ${TUBE_NO[c]}번`)).join(""), "0 0 240 90")}
        <div class="letter"><p>섞어 만든 색의 번호는<br/>섞은 두 물감의 번호를 더한 것.</p>
        <p>내 그림 뒤의 문은, 내가 입은 옷 색마다<br/><b>그 색의 번호</b>를 위에서부터 차례로 맞추면 열리지.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("화구 상자는 비었다. 쪽지만 남아 있다.");
    },

    /* 동쪽: 액자·스위치·색 섞기 표·석고상 */
    frame(ctx) {
      const n = ctx.el.getAttribute("data-n") ?? "I";
      const fr = FRAMES.find((x) => x.n === n) ?? FRAMES[0];
      ctx.openModal(`<h3>액자 ${fr.n} — 「${fr.title}」</h3>
        ${svg(`<rect width="320" height="240" fill="#b8893a"/>${miniPainting(fr, 14, 14, 292, 212)}`, "0 0 320 240")}`);
      ctx.say(`${fr.n}번 액자 「${fr.title}」.`);
    },
    switchPanel(ctx) {
      if (ctx.flag("lightsOn")) {
        if (!ctx.flag("filmTaken")) {
          ctx.set("filmTaken");
          ctx.give("film");
          ctx.play("pickup");
          return ctx.say("🟪 스위치 아래 칸에서 보라색 필름을 꺼냈다!");
        }
        return ctx.say("밤 그림 세 점에만 액자등이 켜져 있다. 아래 칸은 비었다.");
      }
      openLock(ctx, {
        id: "atelierSwitch",
        kind: "switches",
        title: "액자등 스위치",
        desc: "스위치마다 액자 번호가 붙어 있다. 아래에 잠긴 작은 칸이 있다.",
        labels: SWITCH_LABELS,
        answer: SWITCH_ANSWER,
        tone: "steel",
        onOpen: () => ctx.set("lightsOn"),
        success: "딸깍! 액자등 세 개가 켜지며 아래 칸의 덮개가 툭 열렸다.",
        fail: "불이 잠깐 깜빡이더니 모두 꺼졌다. 칸은 그대로 잠겨 있다.",
      });
    },
    colorChart(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>색 섞기 표</h3>
        <div class="letter">${MIXES.map(
          ([a, b, c]) =>
            `<p>${[a, b].map((x) => `<span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${PAINT[x]};border:1px solid #777;vertical-align:middle"></span> ${x}`).join(" + ")}
             = <span style="display:inline-block;width:16px;height:16px;border-radius:50%;background:${PAINT[c]};border:1px solid #777;vertical-align:middle"></span> <b>${c}</b></p>`
        ).join("")}</div>`);
      ctx.say("벽에 붙은 색 섞기 표다.");
    },
    bust(ctx) {
      ctx.say("하얀 석고상. 눈동자가 없는데도 어쩐지 이쪽을 보는 것 같다.");
    },

    /* 서쪽: 덮인 캔버스·물감 장·스탠드 */
    canvasStack(ctx) {
      ctx.say("벽에 기대 둔 빈 캔버스들. 아무것도 그려져 있지 않다.");
    },
    lampStand(ctx) {
      ctx.set("lampOn", !ctx.flag("lampOn"));
      ctx.play("press");
      ctx.say(ctx.flag("lampOn") ? "조명 스탠드를 켰다. 작업실이 조금 밝아졌을 뿐이다." : "조명 스탠드를 껐다.");
    },
    coveredCanvas(ctx) {
      if (!ctx.flag("clothOff")) {
        if (ctx.selected() === "knife") {
          ctx.consume("knife");
          ctx.set("clothOff");
          ctx.play("paper");
          ctx.say("팔레트 나이프로 끈을 끊자 천이 스르르 흘러내렸다! 정물화가 나타났다.");
          return;
        }
        ctx.play("locked");
        if (ctx.has("knife")) return ctx.say("인벤토리에서 팔레트 나이프를 선택한 뒤 캔버스를 눌러보자.");
        return ctx.say("천을 덮은 캔버스. 천이 끈으로 단단히 묶여 있어 맨손으로는 풀리지 않는다.");
      }
      ctx.openModal(`<h3>「정물」</h3>
        ${svg(stillLife(10, 10, 260, 300), "0 0 280 320")}
        <p>오렌지, 장미, 물병. 뒷면에 적힌 글: <i>「튜브에서 짠 그대로의 색은 한 방울도 쓰지 않았다. 바탕과 줄기는 칠하지 않았다.」</i></p>`);
      ctx.say("주황 오렌지, 분홍 장미, 회색 물병을 그린 정물화다.");
    },
    paintCabinet(ctx) {
      if (!ctx.flag("cabinetOpen")) {
        return openLock(ctx, {
          id: "atelierCab",
          kind: "buttons",
          title: "물감 장",
          desc: "문에 물감 튜브 색 버튼 여섯 개. <i>「덮어 둔 그림을 칠할 때 꺼낸 튜브만 누를 것」</i>",
          labels: CABINET_TUBES,
          answer: CABINET_ANSWER,
          onOpen: () => {
            ctx.set("cabinetOpen");
            ctx.give("torch");
          },
          success: "찰칵! 물감 장 문이 열렸다. 🔦 안쪽 선반에서 손전등을 챙겼다. 쪽지도 한 장 있다.",
        });
      }
      atelier.hotspots.cabinetNote(ctx);
    },
    cabinetNote(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>물감 장 속 쪽지</h3>
        <div class="letter"><p>작업실 액자등은 <b>밤을 그린 그림</b>만 비추도록 해 두었소.<br/>낮 그림은 천창 빛이면 충분하니까.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("물감 장 안의 쪽지를 읽었다.");
    },

    /* 남쪽: 자화상·거울 */
    mirror(ctx) {
      if (ctx.flag("uvRevealed")) {
        ctx.openModal(`<h3>거울</h3>
          ${svg(`<ellipse cx="140" cy="110" rx="120" ry="95" fill="#9fb0c0"/>
            <rect x="80" y="40" width="120" height="120" fill="#1a1238" opacity="0.85"/>
            <text x="140" y="125" font-size="34" font-weight="bold" font-family="serif" text-anchor="middle" fill="#9fffd0">${MIRROR_WORD}</text>`, "0 0 280 220")}
          <p>맞은편 이젤의 초상화가 거울에 비친다. 뒤집혀 있던 형광 글자가 거울 속에서는 똑바로 읽힌다!</p>`);
        return ctx.say("거울 속 글자가 또렷하다.");
      }
      ctx.say("커다란 전신 거울. 방 맞은편, 이젤 위 초상화가 그대로 비친다.");
    },
    apron(ctx) {
      ctx.say("물감이 잔뜩 묻은 앞치마. 주머니는 비어 있다.");
    },
    selfPortrait(ctx) {
      ctx.openModal(`<h3>H의 자화상</h3>
        ${svg(selfPortrait(10, 10, 220, 340), "0 0 240 360")}
        <p>얼굴은 그림자에 묻혀 보이지 않는다. 위에서부터 ${SELF_PORTRAIT.map((p) => `${p.color} ${p.part}`).join(", ")}.</p>`);
      ctx.say("커다란 자화상. 액자 오른쪽에 숫자 세 칸짜리 걸쇠가 달려 있다.");
    },
    latch(ctx) {
      if (ctx.flag("portraitOpen")) return;
      openLock(ctx, {
        id: "atelierLatch",
        kind: "dial",
        title: "액자 걸쇠",
        desc: "자화상 액자 옆, 숫자 바퀴 세 개짜리 걸쇠. 액자 뒤에서 바람이 새어 나온다.",
        answer: LATCH_CODE,
        onOpen: () => ctx.set("portraitOpen"),
        success: "철컥! 걸쇠가 풀리자 자화상이 문처럼 스르륵 열렸다. 뒤에 숨은 문이 있다!",
      });
    },
    door(ctx) {
      ctx.play("door");
      ctx.set("doorOpen");
      ctx.win();
    },
  },

  combine: {
    "film+torch"(ctx) {
      ctx.consume("film");
      ctx.consume("torch");
      ctx.give("uvTorch");
      ctx.play("pickup");
      ctx.say("🔮 손전등에 보라색 필름을 씌웠다! 자외선 손전등이 됐다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.knifeTaken)
      return [
        "북쪽 작업대 위 물건들을 하나씩 눌러 봐. 화가의 도구 중에 날이 선 게 있어.",
        "작업대 붓통에 붓 말고 다른 것도 꽂혀 있어.",
        "북쪽 작업대의 붓통을 눌러서 팔레트 나이프를 챙겨.",
      ];
    if (!f.clothOff)
      return [
        "천으로 덮어 꽁꽁 묶어 둔 그림이 있지? 끈을 끊을 도구는 이미 가졌어.",
        "서쪽 이젤의 천 덮인 캔버스는 끈으로 묶여 있어. 팔레트 나이프로 자를 수 있어.",
        "팔레트 나이프를 선택하고 서쪽의 천 덮인 캔버스를 눌러.",
      ];
    if (!f.cabinetOpen)
      return [
        "드러난 정물화와 그 뒷면 글을 읽어 봐. 서쪽 물감 장은 「덮어 둔 그림을 칠할 때 꺼낸 튜브」를 원해.",
        "정물화 색(주황·분홍·회색)은 전부 섞어 만든 색이야. 동쪽 색 섞기 표로 각 색에 들어간 두 물감을 거꾸로 찾아. 금색은 어디에도 안 쓰여.",
        "물감 장 버튼은 빨강 · 노랑 · 하양 · 검정 네 개를 눌러 (파랑·금색은 누르지 마).",
      ];
    if (!f.lightsOn)
      return [
        "물감 장 속 쪽지를 읽어 봐. 동쪽 액자등 스위치와 관련 있어.",
        "액자 여섯 점을 하나씩 열어 봐. 액자등은 밤을 그린 그림에만 켜야 해. 별과 초승달이 있는 그림이 밤이야.",
        "동쪽 스위치 패널에서 II(달빛 호수), III(별 헤는 언덕), V(등대가 지키는 바다)만 켜.",
      ];
    if (!f.filmTaken)
      return [
        "스위치가 맞았을 때 뭔가 열린 소리가 났지?",
        "스위치 패널 아래 작은 칸이 열렸어.",
        "동쪽 스위치 패널을 다시 눌러서 보라색 필름을 꺼내.",
      ];
    if (!f.uvRevealed && !has("uvTorch"))
      return [
        "가진 물건 두 개를 합쳐 봐. 손전등 렌즈 앞에 홈이 있다고 했지?",
        "보라색 필름을 손전등에 씌우면 자외선 손전등이 돼.",
        "인벤토리에서 손전등을 선택하고 보라색 필름을 눌러.",
      ];
    if (!f.uvRevealed)
      return [
        "보이지 않는 형광 물감을 찾아야 해. 물감이 유난히 두껍게 칠해진 그림이 있었지?",
        "북쪽 이젤의 그리다 만 초상화, 아래쪽이 수상해. 자외선을 비춰 봐.",
        "자외선 손전등을 선택하고 북쪽 이젤의 초상화를 눌러.",
      ];
    if (!f.boxOpen)
      return [
        "초상화에 떠오른 글자가 좌우로 뒤집혀 있지? 뒤집힌 걸 바로 보여 주는 물건이 방에 있어.",
        "남쪽 거울에 맞은편 초상화가 비쳐. 거울로 읽은 다섯 글자 단어가 북쪽 화구 상자 알파벳 자물쇠의 답이야.",
        "북쪽 화구 상자에 VERSO 를 맞춰.",
      ];
    if (!f.portraitOpen)
      return [
        "화구 상자 속 쪽지를 다시 읽어 봐. 튜브 번호와 「내가 입은 옷 색」이 열쇠야.",
        "남쪽 자화상의 옷 색을 위에서부터(모자·목도리·외투) 읽고, 색 섞기 표에서 그 색을 만든 두 물감의 번호(빨강1·노랑2·파랑4)를 더해 한 자리씩 만들어.",
        "초록=파랑4+노랑2=6, 주황=빨강1+노랑2=3, 보라=빨강1+파랑4=5. 자화상 옆 걸쇠에 635 를 맞춰.",
      ];
    return [
      "자화상이 열렸어. 그 뒤를 봐.",
      "남쪽 자화상 뒤에 숨은 문이 드러났어.",
      "남쪽 자화상 자리의 문을 눌러서 나가!",
    ];
  },
  meta: {
    difficulty: 3,
    fear: 1,
    minutes: 16,
    lockRatio: 60,
    tagline: "물감 냄새 가득한 작업실, 그림이 말을 건다",
  },
};
