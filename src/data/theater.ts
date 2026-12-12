import type { Ctx, GameState, Room } from "../engine/types";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { toTheater } from "./story";

/*
 * 「지하 인형극장」 (6단계)
 *
 * 흐름: 두 갈래가 동시에 열려 있고, 마지막에 하나로 모인다.
 *   ① 그림자극: 램프 켜기 → 종이 인형 셋을 똑바로 세우기 → 그림자 속 숫자 628
 *      → 매표소 서랍(키패드) → 대본
 *   ② 진열장: 포스터의 등장 순서 + 인형들의 옷 색 → 진열장 색 자물쇠 → 무대 크랭크
 *   크랭크로 막을 올리고, 대본의 마지막 지시문대로 무대 배치 다이얼을 맞추면 공연이 끝나고 무대 뒤 문이 열린다.
 */

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림자극 종이 인형 (왼쪽부터). 몸통에 숫자 모양 구멍이 뚫려 있다. start = 처음에 돌아가 있는 정도(90° 단위) */
export const CUTOUTS = [
  { id: "rabbit", name: "토끼", digit: "6", start: 2 },
  { id: "bird", name: "새", digit: "2", start: 1 },
  { id: "fox", name: "여우", digit: "8", start: 3 },
] as const;
export const SHADOW_CODE = CUTOUTS.map((c) => c.digit).join(""); // "628"

/** 공연 포스터의 출연진 = 등장 순서. 옷 색은 진열장 인형을 봐야 안다 */
export const CAST = [
  { id: "rabbit", name: "토끼", fur: "#e9e3d6", wear: "Y", outfit: "조끼" },
  { id: "fox", name: "여우", fur: "#c8682e", wear: "B", outfit: "망토" },
  { id: "owl", name: "부엉이", fur: "#7a5a3a", wear: "P", outfit: "망토" },
  { id: "bear", name: "곰", fur: "#5a3a24", wear: "G", outfit: "조끼" },
] as const;
export type CastId = (typeof CAST)[number]["id"];
/** 진열장 안에 서 있는 순서 (포스터와 다르다) */
export const SHELF: CastId[] = ["owl", "bear", "rabbit", "fox"];
export const CABINET_CODE = CAST.map((c) => c.wear).join(""); // "YBPG"
export const COLOR_ALPHABET = ["R", "O", "Y", "G", "B", "P", "W", "K"];

/** 대본 마지막 장면 지시문 → 무대 왼쪽 · 가운데 · 오른쪽 */
export const STAGE_ALPHABET = CAST.map((c) => c.name);
export const STAGE_ANSWER = ["부엉이", "곰", "여우"];

export const castOf = (id: CastId) => CAST.find((c) => c.id === id)!;

/** 지금 종이 인형들이 돌아가 있는 정도 */
export function shadowRot(s: GameState): number[] {
  const saved = s.inputs.shadowRot;
  return CUTOUTS.map((c, i) => {
    const n = Number(saved?.[i]);
    return Number.isInteger(n) && n >= 0 && n < 4 ? n : c.start;
  });
}

/* ───────────────────────── 실루엣 (SVG·3D 공용) ───────────────────────── */

/**
 * 100×100 상자 안의 실루엣. 발이 아래(y 100 쪽)를 향할 때가 똑바로 선 것.
 * 조각마다 따로 칠한다 (겹쳐도 구멍이 생기지 않게).
 */
export const SIL: Record<string, { parts: string[]; hole: [number, number] }> = {
  rabbit: {
    parts: [
      "M19 70a26 22 0 1 0 52 0a26 22 0 1 0 -52 0Z",
      "M56 46a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z",
      "M62 38Q55 6 62 4Q70 3 70 35Z",
      "M72 35Q76 6 83 8Q89 12 78 39Z",
      "M12 66a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z",
      "M40 87h26a5 5 0 0 1 0 9h-26Z",
    ],
    hole: [44, 72],
  },
  bird: {
    parts: [
      "M20 56a28 17 0 1 0 56 0a28 17 0 1 0 -56 0Z",
      "M64 40a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z",
      "M86 35L99 41L86 46Z",
      "M24 50L2 38L7 52L2 66L24 60Z",
      "M42 70h4v21h-4Z",
      "M54 70h4v21h-4Z",
      "M18 90h68v6h-68Z",
    ],
    hole: [46, 58],
  },
  fox: {
    parts: [
      "M20 58a26 14 0 1 0 52 0a26 14 0 1 0 -52 0Z",
      "M62 50Q70 36 80 40L98 54L80 61Q66 63 62 50Z",
      "M69 43L72 24L80 41Z",
      "M76 41L83 26L86 47Z",
      "M24 56Q0 54 3 28Q9 44 21 46Q31 48 27 57Z",
      "M28 64h5v31h-5Z",
      "M38 66h5v29h-5Z",
      "M52 66h5v29h-5Z",
      "M62 62h5v33h-5Z",
    ],
    hole: [44, 59],
  },
  owl: {
    parts: [
      "M28 60a22 30 0 1 0 44 0a22 30 0 1 0 -44 0Z",
      "M31 38L28 16L44 32Z",
      "M69 38L72 16L56 32Z",
      "M38 88h8v8h-8Z",
      "M54 88h8v8h-8Z",
    ],
    hole: [50, 64],
  },
  bear: {
    parts: [
      "M22 68a28 26 0 1 0 56 0a28 26 0 1 0 -56 0Z",
      "M32 34a18 18 0 1 0 36 0a18 18 0 1 0 -36 0Z",
      "M29 19a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z",
      "M57 19a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z",
    ],
    hole: [50, 68],
  },
};

/** 실루엣 하나 (SVG). 회전은 상자 가운데를 축으로 */
function silSvg(id: string, x: number, y: number, size: number, fill: string, rot = 0, hole?: { text: string; color: string }) {
  const s = SIL[id];
  const k = size / 100;
  return `<g transform="translate(${x} ${y}) scale(${k}) rotate(${rot * 90} 50 50)">
    ${s.parts.map((d) => `<path d="${d}" fill="${fill}"/>`).join("")}
    ${hole ? `<text x="${s.hole[0]}" y="${s.hole[1] + 8}" font-size="24" font-weight="900" text-anchor="middle" fill="${hole.color}" font-family="sans-serif">${hole.text}</text>` : ""}
  </g>`;
}

/** 3D·캔버스용: 같은 실루엣을 캔버스에 칠한다 */
export function drawSil(g: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, fill: string, rot = 0, hole?: { text: string; color: string }) {
  const s = SIL[id];
  g.save();
  g.translate(x + size / 2, y + size / 2);
  g.rotate((rot * Math.PI) / 2);
  g.scale(size / 100, size / 100);
  g.translate(-50, -50);
  g.fillStyle = fill;
  s.parts.forEach((d) => g.fill(new Path2D(d)));
  if (hole) {
    g.fillStyle = hole.color;
    g.font = "900 24px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(hole.text, s.hole[0], s.hole[1] + 1);
  }
  g.restore();
}

/** 그림자 스크린 위 모습 (SVG). 불이 꺼져 있으면 아무것도 안 보인다 */
export function screenSvg(s: GameState, w = 420, h = 200) {
  const on = !!s.flags.lampOn;
  const rot = shadowRot(s);
  const light = "#f6e7bf";
  const slot = Math.min(w / 3.4, h * 0.82);
  return `<rect width="${w}" height="${h}" fill="${on ? light : "#3a332c"}"/>
    ${on ? `<radialGradient id="scrGlow"><stop offset="0" stop-color="#fff6dc"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
      <ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="url(#scrGlow)"/>
      ${CUTOUTS.map((c, i) => silSvg(c.id, w * (0.18 + i * 0.32) - slot / 2, (h - slot) / 2, slot, "#2a2018", rot[i], { text: c.digit, color: light })).join("")}` : ""}`;
}

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const colorHex = (c: string) => LOCK_COLORS[c][1];
const colorName = (c: string) => LOCK_COLORS[c][0];

/** 짙은 자줏빛 벽지 + 나무 징두리 + 마룻바닥 */
function wall(label: string, inner: string) {
  const stripes = Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" y="0" width="18" height="300" fill="#4a1f2c" opacity="0.55"/>`).join("");
  const boards = Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${408 + i * 16}" x2="800" y2="${408 + i * 16}" stroke="#2a180e" stroke-width="2"/>`).join("");
  return svg(`
    <rect width="800" height="400" fill="#3a1722"/>${stripes}
    <rect y="300" width="800" height="100" fill="#4a2c1a"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${12 + i * 100}" y="312" width="76" height="76" fill="none" stroke="#2e1a0e" stroke-width="4"/>`).join("")}
    <rect y="296" width="800" height="8" fill="#b08a3e"/>
    <rect width="800" height="16" fill="#b08a3e"/>
    <rect y="400" width="800" height="100" fill="#5a3a22"/>${boards}
    <rect y="394" width="800" height="8" fill="#22140a"/>
    ${inner}
    <text x="16" y="40" fill="#f3e2c8" opacity="0.65" font-size="16">${label}</text>`);
}

/** 줄에 매달린 인형 하나 (진열장·무대 공용) */
function puppetSvg(id: CastId, x: number, y: number, size: number, withStrings = true) {
  const c = castOf(id);
  const k = size / 100;
  const cape = c.outfit === "망토"
    ? `<path d="M${x + 24 * k} ${y + 50 * k} L${x + 76 * k} ${y + 50 * k} L${x + 86 * k} ${y + 96 * k} L${x + 14 * k} ${y + 96 * k} Z" fill="${colorHex(c.wear)}" stroke="#1a1010" stroke-width="2"/>`
    : `<rect x="${x + 30 * k}" y="${y + 52 * k}" width="${40 * k}" height="${34 * k}" rx="${6 * k}" fill="${colorHex(c.wear)}" stroke="#1a1010" stroke-width="2"/>
       <line x1="${x + 50 * k}" y1="${y + 54 * k}" x2="${x + 50 * k}" y2="${y + 84 * k}" stroke="#1a1010" stroke-width="2"/>`;
  const strings = withStrings
    ? `<line x1="${x + 20 * k}" y1="${y - 60 * k}" x2="${x + 80 * k}" y2="${y - 60 * k}" stroke="#6a4a2a" stroke-width="${6 * k}"/>
       <line x1="${x + 50 * k}" y1="${y - 72 * k}" x2="${x + 50 * k}" y2="${y - 48 * k}" stroke="#6a4a2a" stroke-width="${6 * k}"/>
       ${[22, 50, 78].map((dx) => `<line x1="${x + dx * k}" y1="${y - 60 * k}" x2="${x + dx * k}" y2="${y + 30 * k}" stroke="#ddd" stroke-width="1" opacity="0.7"/>`).join("")}`
    : "";
  const eyes = id === "owl"
    ? `<circle cx="${x + 42 * k}" cy="${y + 44 * k}" r="${6 * k}" fill="#f4e08a"/><circle cx="${x + 58 * k}" cy="${y + 44 * k}" r="${6 * k}" fill="#f4e08a"/>`
    : "";
  return `${strings}${silSvg(id, x, y, size, c.fur)}${eyes}${cape}`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function southScene(s: GameState) {
  const open = !!s.flags.boothOpen;
  return wall("남쪽 · 매표소", `
    <g data-hotspot="stairs">
      ${Array.from({ length: 6 }, (_, k) => `<polygon points="${30 + k * 26},${396 - k * 38} 200,${396 - k * 38} 200,${358 - k * 38} ${30 + k * 26},${358 - k * 38}" fill="${k % 2 ? "#5a3a24" : "#6a4630"}" stroke="#22140a" stroke-width="2"/>`).join("")}
      <rect x="196" y="160" width="8" height="240" fill="#b08a3e"/>
    </g>
    <g data-hotspot="poster">
      <rect x="236" y="70" width="150" height="210" fill="#efe0bd" stroke="#b08a3e" stroke-width="6"/>
      <circle cx="350" cy="104" r="18" fill="#f4d46a"/><circle cx="342" cy="100" r="16" fill="#efe0bd"/>
      <text x="311" y="102" font-size="15" text-anchor="middle" fill="#6a1a24" font-weight="bold">달을 훔친 여우</text>
      <text x="311" y="128" font-size="11" text-anchor="middle" fill="#3a2a1a">출연 (등장 순서)</text>
      ${CAST.map((c, i) => silSvg(c.id, 246 + i * 34, 140, 32, "#2a2018") + `<text x="${262 + i * 34}" y="188" font-size="10" text-anchor="middle" fill="#3a2a1a">${c.name}</text>`).join("")}
      <text x="311" y="230" font-size="11" text-anchor="middle" fill="#6a1a24">H 인형극단</text>
      <text x="311" y="258" font-size="10" text-anchor="middle" fill="#3a2a1a">전 석 매 진</text>
    </g>
    <g data-hotspot="booth">
      <rect x="440" y="120" width="300" height="276" fill="#6a2a1e" stroke="#2a1008" stroke-width="5"/>
      <rect x="452" y="96" width="276" height="34" rx="6" fill="#b08a3e"/>
      <text x="590" y="120" font-size="20" text-anchor="middle" fill="#3a1a0a" font-weight="bold">매 표 소</text>
      <path d="M490 270 V 190 A 100 60 0 0 1 690 190 V 270 Z" fill="#20140c" stroke="#b08a3e" stroke-width="5"/>
      ${[520, 560, 600, 640].map((x) => `<line x1="${x}" y1="150" x2="${x}" y2="270" stroke="#b08a3e" stroke-width="3" opacity="0.8"/>`).join("")}
      <rect x="478" y="268" width="224" height="14" fill="#8a5a30"/>
      <rect x="520" y="300" width="140" height="54" fill="#5a2418" stroke="#2a1008" stroke-width="3"/>
      ${open
        ? `<rect x="520" y="330" width="140" height="40" fill="#3a1610" stroke="#2a1008" stroke-width="3"/>
           <rect x="530" y="336" width="120" height="20" fill="#120806"/>`
        : `<rect x="560" y="312" width="60" height="30" rx="4" fill="#9aa0a8" stroke="#2a2a2a" stroke-width="2"/>
           ${[0, 1, 2].map((k) => `<rect x="${566 + k * 18}" y="318" width="12" height="18" fill="#2a2a2a"/>`).join("")}`}
      <text x="590" y="296" font-size="11" text-anchor="middle" fill="#f3e2c8" opacity="0.85">서랍 번호는 그림자에게 물어보시오</text>
    </g>
  `);
}

function westScene(s: GameState) {
  const on = !!s.flags.lampOn;
  const rot = shadowRot(s);
  return wall("서쪽 · 그림자극 무대", `
    ${on ? `<polygon points="400,330 120,80 680,80" fill="#ffe9a8" opacity="0.10"/>` : ""}
    <g data-hotspot="screen">
      <rect x="150" y="56" width="500" height="200" fill="#2a1a10"/>
      ${svg(screenSvg(s, 480, 180), "0 0 480 180").replace("<svg", `<svg x="160" y="66" width="480" height="180"`)}
      <rect x="150" y="56" width="500" height="200" fill="none" stroke="#b08a3e" stroke-width="8"/>
      <text x="400" y="50" font-size="13" text-anchor="middle" fill="#f3e2c8" opacity="0.85">그림자 인형은 언제나 두 발로 서야 한다</text>
    </g>
    <rect x="170" y="262" width="460" height="8" fill="#3a2414"/>
    ${CUTOUTS.map((c, i) => `<g data-hotspot="cutout" data-i="${i}">
        <line x1="${250 + i * 150}" y1="262" x2="${250 + i * 150}" y2="282" stroke="#3a2414" stroke-width="3"/>
        <rect x="${210 + i * 150}" y="282" width="80" height="80" fill="#000" opacity="0"/>
        ${silSvg(c.id, 214 + i * 150, 284, 72, "#a8804e", rot[i], { text: c.digit, color: "#1a100a" })}
      </g>`).join("")}
    <g data-hotspot="lamp">
      <rect x="380" y="370" width="40" height="26" fill="#3a3a3a"/>
      <path d="M372 372 L428 372 L414 336 L386 336 Z" fill="${on ? "#ffd76a" : "#6a6a6a"}" stroke="#222" stroke-width="2"/>
      ${on ? `<circle cx="400" cy="350" r="40" fill="#ffd76a" opacity="0.25"/>` : ""}
    </g>
    <g data-hotspot="trunk">
      <rect x="660" y="326" width="120" height="70" rx="6" fill="#6a3a22" stroke="#2a1008" stroke-width="3"/>
      <rect x="660" y="340" width="120" height="6" fill="#b08a3e"/>
      <rect x="710" y="350" width="20" height="16" fill="#b08a3e"/>
      <path d="M680 326 q 10 -18 22 -2" stroke="#d0443c" stroke-width="5" fill="none"/>
    </g>
  `);
}

function northScene(s: GameState) {
  const up = !!s.flags.curtainUp;
  const done = !!s.flags.playDone;
  const backdrop = done
    ? `<rect x="250" y="110" width="300" height="200" fill="#1a1006"/>
       <rect x="340" y="140" width="120" height="170" fill="#ffd9a0" opacity="0.85"/>
       <rect x="350" y="150" width="100" height="160" fill="#f6c27a"/>`
    : `<rect x="250" y="110" width="300" height="200" fill="#16204a"/>
       ${Array.from({ length: 18 }, (_, k) => `<circle cx="${262 + ((k * 53) % 280)}" cy="${122 + ((k * 31) % 120)}" r="${1 + (k % 3)}" fill="#fff" opacity="0.8"/>`).join("")}
       <circle cx="470" cy="150" r="22" fill="#f4e08a"/>
       <path d="M250 300 q 60 -40 120 -10 q 60 30 180 -20 v 40 h -300 z" fill="#1d3a22"/>`;
  const marks = `${[300, 400, 500].map((x, i) => `<text x="${x}" y="336" font-size="14" text-anchor="middle" fill="#f3e2c8" opacity="0.7">${["왼쪽", "가운데", "오른쪽"][i]}</text>`).join("")}`;
  const actors = done ? STAGE_ANSWER.map((n, i) => puppetSvg(CAST.find((c) => c.name === n)!.id, 266 + i * 100, 230, 68, false)).join("") : "";
  return wall("북쪽 · 인형극 무대", `
    <g data-hotspot="stage">
      <rect x="200" y="300" width="400" height="96" fill="#5a3418" stroke="#22140a" stroke-width="4"/>
      ${backdrop}
      ${up ? marks + actors : ""}
      ${up
        ? `<path d="M230 90 h 340 v 30 q -170 26 -340 0 z" fill="#8a1a24"/>
           <path d="M230 90 v 220 q 20 -100 10 -220 z" fill="#8a1a24"/><path d="M570 90 v 220 q -20 -100 -10 -220 z" fill="#8a1a24"/>`
        : `<path d="M230 90 h 340 v 220 h -340 z" fill="#8a1a24"/>
           ${Array.from({ length: 9 }, (_, k) => `<line x1="${250 + k * 38}" y1="92" x2="${250 + k * 38}" y2="308" stroke="#5a0e16" stroke-width="5"/>`).join("")}`}
      <path d="M190 400 V 90 Q 190 60 220 60 H 580 Q 610 60 610 90 V 400 H 580 V 96 H 220 V 400 Z" fill="#b08a3e" stroke="#5a3a10" stroke-width="3"/>
      <text x="400" y="84" font-size="16" text-anchor="middle" fill="#3a1a0a" font-weight="bold">H 인형극장</text>
      ${up ? `<g><rect x="370" y="344" width="60" height="30" rx="4" fill="#3a2414" stroke="#b08a3e" stroke-width="2"/>
        ${[0, 1, 2].map((k) => `<rect x="${376 + k * 17}" y="350" width="13" height="18" fill="${done ? "#f4d46a" : "#e8dcc0"}"/>`).join("")}</g>` : ""}
      ${[260, 330, 470, 540].map((x) => `<circle cx="${x}" cy="304" r="5" fill="${up ? "#ffe9a8" : "#7a6a4a"}"/>`).join("")}
    </g>
    <g data-hotspot="crankSocket">
      <rect x="640" y="250" width="50" height="60" rx="6" fill="#3a3a3a" stroke="#1a1a1a" stroke-width="3"/>
      <circle cx="665" cy="280" r="14" fill="#1a1a1a"/>
      ${up ? `<line x1="665" y1="280" x2="700" y2="250" stroke="#8a8f99" stroke-width="6"/><circle cx="700" cy="250" r="6" fill="#6a4a2a"/>` : `<rect x="660" y="275" width="10" height="10" fill="#555"/>`}
      <text x="665" y="330" font-size="11" text-anchor="middle" fill="#f3e2c8" opacity="0.7">막 올림</text>
    </g>
    <g data-hotspot="seats">
      ${[60, 110].map((x) => `<rect x="${x}" y="350" width="40" height="46" rx="6" fill="#8a1a24" stroke="#3a0a10" stroke-width="2"/>`).join("")}
      ${[690, 740].map((x) => `<rect x="${x}" y="350" width="40" height="46" rx="6" fill="#8a1a24" stroke="#3a0a10" stroke-width="2"/>`).join("")}
    </g>
  `);
}

function eastScene(s: GameState) {
  const open = !!s.flags.cabinetOpen;
  return wall("동쪽 · 인형 진열장", `
    <g data-hotspot="puppets">
      <rect x="120" y="60" width="440" height="336" fill="#3a2414" stroke="#1a100a" stroke-width="6"/>
      <rect x="136" y="76" width="408" height="300" fill="#1e120a"/>
      <rect x="136" y="96" width="408" height="10" fill="#6a4a2a"/>
      ${SHELF.map((id, i) => puppetSvg(id, 150 + i * 100, 180, 82)).join("")}
      ${SHELF.map((id, i) => `<rect x="${158 + i * 100}" y="${290}" width="66" height="20" rx="3" fill="#d8c9a0"/>
        <text x="${191 + i * 100}" y="305" font-size="12" text-anchor="middle" fill="#3a2414">${castOf(id).name}</text>`).join("")}
      ${open
        ? `<polygon points="544,76 580,90 580,362 544,376" fill="#a8c8d8" opacity="0.25" stroke="#6a4a2a" stroke-width="4"/>`
        : `<rect x="136" y="76" width="408" height="300" fill="#a8c8d8" opacity="0.12"/>
           <line x1="170" y1="90" x2="240" y2="200" stroke="#fff" stroke-width="3" opacity="0.15"/>`}
      ${open && !s.flags.crankTaken ? `<g><line x1="300" y1="350" x2="380" y2="350" stroke="#8a8f99" stroke-width="7"/><circle cx="380" cy="350" r="9" fill="#6a4a2a"/><circle cx="340" cy="350" r="30" fill="#ffd76a" opacity="0.18"/></g>` : ""}
    </g>
    <g data-hotspot="cabinetLock">
      <rect x="76" y="200" width="44" height="60" rx="5" fill="#b8893a" stroke="#3a2a10" stroke-width="2"/>
      ${open ? `<path d="M86 200 v -14 a 12 12 0 0 1 24 0" fill="none" stroke="#8a6a2a" stroke-width="4"/>`
        : `<path d="M86 200 v -10 a 12 12 0 0 1 24 0 v 10" fill="none" stroke="#8a6a2a" stroke-width="4"/>
           ${[0, 1, 2, 3].map((k) => `<circle cx="98" cy="${212 + k * 12}" r="4" fill="${colorHex(COLOR_ALPHABET[k * 2])}"/>`).join("")}`}
    </g>
    <g data-hotspot="mirror">
      <ellipse cx="690" cy="170" rx="58" ry="80" fill="#b08a3e"/>
      <ellipse cx="690" cy="170" rx="48" ry="70" fill="#9ab0b8"/>
      <path d="M660 130 q 20 -20 40 -10" stroke="#fff" stroke-width="4" fill="none" opacity="0.5"/>
      ${[-58, 58].map((dx) => [100, 170, 240].map((y) => `<circle cx="${690 + dx}" cy="${y}" r="5" fill="#ffe9a8"/>`).join("")).join("")}
      <rect x="620" y="270" width="140" height="16" fill="#5a3a22"/>
    </g>
  `);
}

/* ───────────────────────── 글 ───────────────────────── */

const SCRIPT_HTML = `<div class="letter">
  <p style="text-align:center"><b>《달을 훔친 여우》 대본</b><br/><small>H 인형극단 · 무대 감독용</small></p>
  <p><b>1막</b> — 깊은 밤. 토끼가 언덕에 앉아 달에게 노래를 불러 준다.</p>
  <p><b>2막</b> — 여우가 긴 사다리를 타고 올라가 달을 훔친다. 그 광경을 본 것은 나무 위의 부엉이뿐.</p>
  <p><b>3막</b> — 부엉이가 동굴로 날아가 잠든 곰을 깨운다. 둘은 여우를 쫓는다.</p>
  <p><b>4막</b> — 곰이 여우를 붙잡고, 달을 하늘에 다시 걸어 준다.</p>
  <hr/>
  <p><b>마지막 장면 (무대 배치)</b><br/>
  · 달을 다시 걸어 준 이는 무대 <b>한가운데</b>.<br/>
  · 도둑을 처음 본 이는 그 <b>왼쪽</b>.<br/>
  · 달을 훔친 이는 <b>오른쪽</b> 끝에서 고개를 숙인다.<br/>
  · 노래만 부른 이는 무대에 오르지 않는다.</p>
  <p style="text-align:right">— H</p></div>`;

function puppetsModal(s: GameState) {
  return `<h3>인형 진열장</h3>
    ${svg(`<rect width="420" height="230" fill="#1e120a"/>
      ${SHELF.map((id, i) => puppetSvg(id, 14 + i * 102, 80, 84)).join("")}
      ${SHELF.map((id, i) => `<rect x="${20 + i * 102}" y="194" width="72" height="24" rx="3" fill="#d8c9a0"/>
        <text x="${56 + i * 102}" y="211" font-size="14" text-anchor="middle" fill="#3a2414" font-weight="bold">${castOf(id).name}</text>`).join("")}`, "0 0 420 230")}
    <p>${SHELF.map((id) => `${castOf(id).name}: ${colorName(castOf(id).wear)} ${castOf(id).outfit}`).join(" · ")}</p>
    <p>${s.flags.cabinetOpen ? "유리문이 열려 있다." : "유리문은 옆의 색 자물쇠로 잠겨 있다."}</p>`;
}

function posterModal() {
  return `<h3>공연 포스터</h3>
    ${svg(`<rect width="420" height="280" fill="#efe0bd"/>
      <rect x="6" y="6" width="408" height="268" fill="none" stroke="#b08a3e" stroke-width="6"/>
      <circle cx="360" cy="52" r="26" fill="#f4d46a"/><circle cx="348" cy="46" r="24" fill="#efe0bd"/>
      <text x="210" y="56" font-size="28" text-anchor="middle" fill="#6a1a24" font-weight="bold">달을 훔친 여우</text>
      <text x="210" y="88" font-size="14" text-anchor="middle" fill="#3a2a1a">출연 (등장 순서)</text>
      ${CAST.map((c, i) => `<text x="${60 + i * 100}" y="118" font-size="16" text-anchor="middle" fill="#6a1a24" font-weight="bold">${i + 1}</text>`
        + silSvg(c.id, 22 + i * 100, 124, 76, "#2a2018")
        + `<text x="${60 + i * 100}" y="222" font-size="16" text-anchor="middle" fill="#3a2a1a" font-weight="bold">${c.name}</text>`).join("")}
      <text x="210" y="258" font-size="13" text-anchor="middle" fill="#6a1a24">H 인형극단 · 전석 매진</text>`, "0 0 420 280")}
    <p>출연진이 그림자처럼 까맣게 그려져 있다. 옷 색깔은 알 수 없다.</p>`;
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const theater: Room = {
  id: "theater",
  replaces: ["cellar"], // 예전 6단계 「지하 와인 저장고」
  title: "지하 인형극장",
  intro: "계단 아래, 붉은 막이 드리운 작은 인형극장. 오늘의 공연은 끝나지 않은 채 멈춰 있다. ◀ ▶ 로 둘러보자.",
  story: toTheater,
  startScene: "south",
  view3d: () => import("./theater3d").then((m) => m.createTheater3D()),
  winMessage: "인형들이 인사를 하자 객석 어딘가에서 박수 소리가 울렸다. 무대 뒤 작은 문이 열리고, 물감 냄새가 흘러든다. 인형극장을 빠져나왔다!",

  items: {
    script: {
      name: "공연 대본",
      icon: "📜",
      description: "《달을 훔친 여우》 마지막 장면: 달을 다시 걸어 준 이는 한가운데, 도둑을 처음 본 이는 그 왼쪽, 달을 훔친 이는 오른쪽 끝. 노래만 부른 이는 무대에 오르지 않는다. (전문은 매표소 서랍을 누르면 다시 읽을 수 있다)",
    },
    crank: { name: "무대 크랭크", icon: "🔧", description: "L자 쇠 손잡이. 무대 막을 감아 올리는 장치에 끼우는 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 남쪽: 매표소 · 포스터 */
    poster(ctx) {
      ctx.play("paper");
      ctx.openModal(posterModal());
      ctx.say("공연 포스터. 출연진이 등장 순서대로 그려져 있다.");
    },
    booth(ctx) {
      if (ctx.flag("boothOpen")) {
        ctx.play("paper");
        ctx.openModal(`<h3>공연 대본</h3>${SCRIPT_HTML}`);
        if (!ctx.flag("scriptTaken")) {
          ctx.set("scriptTaken");
          ctx.give("script");
          return ctx.say("📜 서랍 속에서 공연 대본을 찾았다! 마지막 장의 무대 배치 지시문이 눈에 띈다.");
        }
        return ctx.say("대본을 다시 읽었다.");
      }
      openLock(ctx, {
        id: "theaterBooth",
        kind: "keypad",
        mask: "___",
        title: "매표소 서랍",
        desc: "서랍에 세 자리 숫자 자물쇠. 창구 위 팻말: 「서랍 번호는 그림자에게 물어보시오 — 왼쪽부터」",
        answer: SHADOW_CODE,
        tone: "steel",
        onOpen: () => ctx.set("boothOpen"),
        success: "찰칵! 서랍이 열렸다. 안에 종이 뭉치가 보인다. 매표소를 다시 눌러 꺼내자.",
        fail: "삐— 번호가 틀렸다. 그림자를 다시 보자.",
      });
    },
    stairs(ctx) {
      ctx.play("step");
      ctx.say("내려온 나무 계단. 위쪽 문은 등 뒤에서 잠겨 버렸다.");
    },
    seats(ctx) {
      ctx.say("빨간 벨벳 객석. 앉으면 삐걱 소리가 난다. 관객은 아무도 없다… 아마도.");
    },

    /* 서쪽: 그림자극 */
    lamp(ctx) {
      if (ctx.flag("lampOn")) return ctx.say("램프가 스크린을 환하게 비추고 있다. 종이 인형의 그림자가 또렷하다.");
      ctx.set("lampOn");
      ctx.play("select");
      ctx.effect("flash");
      if (ctx.flag("shadowSolved")) return ctx.say("딸깍! 램프가 켜지자 똑바로 선 세 그림자 속에 숫자가 또렷이 빛난다.");
      ctx.say("딸깍! 램프가 켜지자 스크린에 종이 인형 셋의 그림자가 비쳤다. 그런데 옆으로, 거꾸로 누워 있다…");
    },
    cutout(ctx) {
      const i = Math.max(0, Math.min(2, Number(ctx.el.getAttribute("data-i")) || 0));
      if (ctx.flag("shadowSolved")) return ctx.say(`${CUTOUTS[i].name} 종이 인형이 똑바로 서 있다. 몸통에 숫자 모양 구멍이 뚫려 있다.`);
      const rot = shadowRot(ctx.state);
      rot[i] = (rot[i] + 1) % 4;
      ctx.state.inputs.shadowRot = rot.map(String);
      ctx.play("tap");
      if (rot.every((r) => r === 0)) {
        ctx.set("shadowSolved");
        if (ctx.flag("lampOn")) {
          ctx.play("select");
          ctx.effect("flash");
          return ctx.say("모두 두 발로 섰다! 스크린 위 그림자 속에 숫자 세 개가 또렷이 빛난다.");
        }
        return ctx.say("세 인형이 모두 똑바로 섰다. 몸통의 숫자 구멍이 바로 읽힌다. 램프를 켜면 그림자로도 보일 것 같다.");
      }
      ctx.say(`${CUTOUTS[i].name} 종이 인형을 빙그르르 90° 돌렸다.`);
    },
    screen(ctx) {
      const s = ctx.state;
      ctx.openModal(`<h3>그림자 스크린</h3>
        ${svg(screenSvg(s), "0 0 420 200")}
        <p>${s.flags.lampOn
          ? s.flags.shadowSolved ? "세 그림자가 모두 두 발로 서 있다. 숫자가 또렷하다." : "그림자들이 옆으로, 거꾸로 누워 있다. 인형을 눌러 돌려 보자."
          : "불이 꺼져 있어 아무것도 비치지 않는다. 아래의 램프를 켜 보자."}</p>
        <p style="opacity:0.8">스크린 위 글귀: 「그림자 인형은 언제나 두 발로 서야 한다」</p>`);
      ctx.say("하얀 그림자극 스크린을 들여다보았다.");
    },
    trunk(ctx) {
      ctx.say("의상 트렁크. 작은 망토와 조끼가 가득하다. 인형 옷을 손수 지은 모양이다.");
    },

    /* 북쪽: 무대 */
    stage(ctx) {
      if (ctx.flag("playDone")) {
        ctx.play("door");
        return ctx.win();
      }
      if (!ctx.flag("curtainUp")) {
        if (ctx.selected() === "crank") return raiseCurtain(ctx);
        ctx.play("locked");
        if (ctx.has("crank")) return ctx.say("막이 무겁다. 무대 크랭크를 선택하고 오른쪽 '막 올림' 장치를 눌러 보자.");
        return ctx.say("두꺼운 붉은 막이 내려져 있다. 손으로는 꿈쩍도 않는다. 오른쪽 금빛 기둥의 '막 올림' 장치에 손잡이가 빠져 있다.");
      }
      openLock(ctx, {
        id: "theaterStage",
        kind: "dial",
        title: "무대 배치 다이얼",
        desc: "프롬프터 상자에 바퀴 셋. 「마지막 장면 — 왼쪽 · 가운데 · 오른쪽에 설 배우는?」",
        answer: STAGE_ANSWER,
        alphabet: STAGE_ALPHABET,
        tone: "brass",
        onOpen: () => ctx.set("playDone"),
        success: "덜컹! 인형 셋이 줄을 타고 내려와 무대에 섰다. 음악이 흐르고… 달 그림 뒤로 작은 문이 열렸다!",
        fail: "삐걱… 인형들이 고개를 젓는다. 대본과 다른 배치다.",
      });
    },
    crankSocket(ctx) {
      if (ctx.flag("curtainUp")) return ctx.say("크랭크가 꽂혀 있다. 막은 끝까지 올라갔다.");
      if (ctx.selected() === "crank") return raiseCurtain(ctx);
      ctx.play("locked");
      if (ctx.has("crank")) return ctx.say("인벤토리에서 무대 크랭크를 선택한 뒤 이 장치를 눌러 보자.");
      ctx.say("'막 올림'이라고 적힌 쇠 장치. 네모난 구멍에 손잡이를 끼워 돌리는 식인데, 손잡이가 없다.");
    },

    /* 동쪽: 진열장 */
    puppets(ctx) {
      if (ctx.flag("cabinetOpen") && !ctx.flag("crankTaken")) {
        ctx.set("crankTaken");
        ctx.give("crank");
        return ctx.say("🔧 진열장 바닥에서 무대 크랭크를 꺼냈다!");
      }
      ctx.openModal(puppetsModal(ctx.state));
      ctx.say("유리 진열장 안에 줄 인형 넷. 저마다 색깔 옷을 입었다.");
    },
    cabinetLock(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (!ctx.flag("crankTaken")) {
          ctx.set("crankTaken");
          ctx.give("crank");
          return ctx.say("🔧 진열장 바닥에서 무대 크랭크를 꺼냈다!");
        }
        return ctx.say("열린 자물쇠가 문고리에 걸려 있다.");
      }
      openLock(ctx, {
        id: "theaterCabinet",
        kind: "dial",
        title: "진열장 색 자물쇠",
        desc: "색 바퀴 네 개. 손잡이에 새겨진 글: 「배우들이 무대에 오르는 순서대로, 그들의 옷 색을」",
        answer: CABINET_CODE,
        alphabet: COLOR_ALPHABET,
        colors: true,
        tone: "brass",
        onOpen: () => {
          ctx.set("cabinetOpen");
          ctx.set("crankTaken");
          ctx.give("crank");
        },
        success: "찰칵! 유리문이 열렸다. 인형들 발치에서 무대 크랭크를 꺼냈다. 🔧",
        fail: "덜컥… 색이 맞지 않는다.",
      });
    },
    mirror(ctx) {
      ctx.say("전구가 둘러진 분장 거울. 거울 속 객석에… 방금 누가 앉아 있었던 것 같다. 기분 탓이겠지.");
    },
  },

  combine: {},

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.boothOpen) {
      if (!f.lampOn && !f.shadowSolved)
        return [
          "서쪽 그림자극 무대가 어둡지? 그림자극엔 빛이 필요해.",
          "서쪽 스크린 아래 바닥에 램프가 있어.",
          "서쪽 램프를 눌러 켜. 스크린에 그림자가 비칠 거야.",
        ];
      if (!f.shadowSolved)
        return [
          "스크린 위 글귀를 읽어 봐. 그림자들이 어떤 자세여야 할까?",
          "종이 인형을 누르면 90°씩 돌아가. 셋 다 발이 아래로 가게 세워 봐.",
          "토끼·새·여우 종이 인형을 눌러서 모두 똑바로(발이 아래로) 세워. 그러면 그림자 속 숫자가 6 · 2 · 8 로 읽혀.",
        ];
      return [
        "남쪽 매표소 팻말: 「서랍 번호는 그림자에게 물어보시오」.",
        "스크린에 비친 그림자 속 숫자를 왼쪽부터 읽어서 매표소 서랍에 넣어.",
        "남쪽 매표소 서랍에 628 을 입력해.",
      ];
    }
    if (!f.scriptTaken)
      return ["열린 서랍 안을 확인해 봐.", "매표소 서랍 안에 종이 뭉치가 있어.", "남쪽 매표소를 다시 눌러서 대본을 꺼내."];
    if (!f.cabinetOpen)
      return [
        "동쪽 진열장 자물쇠는 「무대에 오르는 순서대로, 옷 색을」 원해. 순서는 어디서 알 수 있을까?",
        "남쪽 포스터에 등장 순서(토끼 → 여우 → 부엉이 → 곰)가 있어. 각 인형의 옷 색은 동쪽 진열장에서 확인해.",
        "동쪽 진열장 색 자물쇠는 노랑 · 파랑 · 보라 · 초록 이야.",
      ];
    if (!f.curtainUp)
      return [
        "진열장에서 얻은 손잡이를 쓸 곳이 있어. 막이 내려진 곳은?",
        "북쪽 무대 오른쪽 금빛 기둥의 '막 올림' 장치에 무대 크랭크를 끼워 돌려.",
        has("crank") ? "인벤토리에서 무대 크랭크를 선택하고 북쪽 '막 올림' 장치를 눌러." : "동쪽 진열장을 눌러 크랭크를 챙긴 뒤 북쪽 '막 올림' 장치에 써.",
      ];
    if (!f.playDone)
      return [
        "막이 올랐어. 대본의 마지막 장면 지시문을 천천히 읽어 봐.",
        "달을 다시 걸어 준 건 곰, 도둑을 처음 본 건 부엉이, 달을 훔친 건 여우. 토끼는 노래만 불렀어.",
        "북쪽 무대 배치 다이얼을 왼쪽 부엉이 · 가운데 곰 · 오른쪽 여우 로 맞춰.",
      ];
    return [
      "공연이 끝났어. 무대 뒤를 봐.",
      "달 그림 뒤로 문이 열렸어.",
      "북쪽 무대를 눌러서 밖으로 나가!",
    ];
  },
  meta: {
    difficulty: 3,
    fear: 2,
    minutes: 12,
    lockRatio: 55,
    tagline: "멈춰 버린 공연을 끝까지 올려야 나갈 수 있는 작은 인형극장",
  },
};

/** 크랭크로 막 올리기 */
function raiseCurtain(ctx: Ctx) {
  ctx.consume("crank");
  ctx.set("curtainUp");
  ctx.play("gear");
  ctx.effect("shake");
  ctx.say("끼릭끼릭… 크랭크를 돌리자 붉은 막이 양옆으로 천천히 걷혔다! 무대 위엔 달밤 배경과 '왼쪽 · 가운데 · 오른쪽' 표시가 있다.");
}
