import type { Ctx, GameState, Room } from "../engine/types";
import { LOCK_COLORS, openLock } from "../engine/locks";
import { boards, defs, moulding, panelling, pattern, tone, vg } from "../engine/paint";
import { josa } from "../engine/josa";
import { toTheater } from "./story";

/*
 * 「지하 인형극장」 (6단계)
 *
 * 흐름: 두 갈래가 동시에 열려 있고, 마지막에 하나로 모인다.
 *   ① 그림자극: 램프 켜기 → 종이 인형 셋을 똑바로 세우기 → 그림자 속 숫자 (처음엔 628)
 *      → 표 파는 곳 서랍(키패드) → 대본
 *   ② 유리장: 포스터의 나오는 순서 + 인형들의 옷 색 → 유리장 색 자물쇠 → 무대 손잡이
 *   손잡이로 막을 올리고, 대본의 마지막 설명대로 무대 배치 다이얼을 맞추면 공연이 끝나고 무대 뒤 문이 열린다.
 */

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림자극 종이 인형 (왼쪽부터). 몸통에 숫자 모양 구멍이 뚫려 있다. start = 처음에 돌아가 있는 정도(90° 단위) */
export let CUTOUTS = cutouts("628", [2, 1, 3]);
function cutouts(digits: string, starts: number[]) {
  return [["rabbit", "토끼"], ["bird", "새"], ["fox", "여우"]].map(([id, name], i) => ({ id, name, digit: digits[i], start: starts[i] }));
}
const shadowCode = () => CUTOUTS.map((c) => c.digit).join(""); // "628"

/** 공연 포스터의 출연진 = 나오는 순서. 옷 색은 유리장 인형을 봐야 안다 */
const ACTORS = {
  rabbit: { name: "토끼", fur: "#e9e3d6", outfit: "조끼" },
  fox: { name: "여우", fur: "#c8682e", outfit: "망토" },
  owl: { name: "부엉이", fur: "#7a5a3a", outfit: "망토" },
  bear: { name: "곰", fur: "#5a3a24", outfit: "조끼" },
} as const;
export type CastId = keyof typeof ACTORS;
const actor = (id: CastId, wear: string) => ({ id, wear, ...ACTORS[id] });
export let CAST = [actor("rabbit", "Y"), actor("fox", "B"), actor("owl", "P"), actor("bear", "G")];
/** 유리장 안에 서 있는 순서 (포스터와 다르다) */
export const SHELF: CastId[] = ["owl", "bear", "rabbit", "fox"];
const cabinetCode = () => CAST.map((c) => c.wear).join(""); // "YBPG"
export const COLOR_ALPHABET = ["R", "O", "Y", "G", "B", "P", "W", "K"];

/** 대본 마지막 장면 설명 → 무대 왼쪽 · 가운데 · 오른쪽 */
export let STAGE_ANSWER = ["부엉이", "곰", "여우"];
/** 대본: 네 장의 줄거리, 마지막 장면의 자리, 가방 속 설명에 쓰는 짧은 자리, 힌트 */
let SCRIPT = {
  acts: [
    "깊은 밤. 토끼가 언덕에 앉아 달에게 노래를 불러 준다.",
    "여우가 긴 사다리를 타고 올라가 달을 훔친다. 그 모습을 본 것은 나무 위의 부엉이뿐.",
    "부엉이가 동굴로 날아가 잠든 곰을 깨운다. 둘은 여우를 쫓는다.",
    "곰이 여우를 붙잡고, 달을 하늘에 다시 걸어 준다.",
  ],
  places: [
    "달을 다시 걸어 준 인형은 무대 <b>한가운데</b>.",
    "도둑을 처음 본 인형은 그 <b>왼쪽</b>.",
    "달을 훔친 인형은 <b>오른쪽</b> 끝에서 고개를 숙인다.",
  ],
  brief: "달을 다시 걸어 준 인형은 한가운데, 도둑을 처음 본 인형은 그 왼쪽, 달을 훔친 인형은 오른쪽 끝.",
  who: "달을 다시 걸어 준 건 곰, 도둑을 처음 본 건 부엉이, 달을 훔친 건 여우. 토끼는 노래만 불렀어.",
};

/** 다시 할 때마다 넘어가는 답 묶음 (0 = 처음 답). 달을 훔친 것은 늘 여우다 (연극 제목) */
const VERSIONS = [
  { cutouts: CUTOUTS, cast: CAST, stage: STAGE_ANSWER, script: SCRIPT },
  {
    cutouts: cutouts("475", [1, 3, 2]),
    cast: [actor("bear", "B"), actor("fox", "G"), actor("rabbit", "P"), actor("owl", "Y")],
    stage: ["여우", "부엉이", "토끼"],
    script: {
      acts: [
        "깊은 밤. 곰이 언덕에 앉아 달에게 노래를 불러 준다.",
        "여우가 긴 사다리를 타고 올라가 달을 훔친다. 그 모습을 본 것은 풀숲 속의 토끼뿐.",
        "토끼가 숲으로 뛰어가 잠든 부엉이를 깨운다. 둘은 여우를 쫓는다.",
        "부엉이가 여우를 붙잡고, 달을 하늘에 다시 걸어 준다.",
      ],
      places: [
        "달을 다시 걸어 준 인형은 무대 <b>한가운데</b>.",
        "도둑을 처음 본 인형은 그 <b>오른쪽</b>.",
        "달을 훔친 인형은 <b>왼쪽</b> 끝에서 고개를 숙인다.",
      ],
      brief: "달을 다시 걸어 준 인형은 한가운데, 도둑을 처음 본 인형은 그 오른쪽, 달을 훔친 인형은 왼쪽 끝.",
      who: "달을 다시 걸어 준 건 부엉이, 도둑을 처음 본 건 토끼, 달을 훔친 건 여우. 곰은 노래만 불렀어.",
    },
  },
  {
    cutouts: cutouts("352", [3, 2, 1]),
    cast: [actor("owl", "G"), actor("fox", "P"), actor("bear", "Y"), actor("rabbit", "B")],
    stage: ["토끼", "여우", "곰"],
    script: {
      acts: [
        "깊은 밤. 부엉이가 나무 위에 앉아 달에게 노래를 불러 준다.",
        "여우가 긴 사다리를 타고 올라가 달을 훔친다. 그 모습을 본 것은 동굴 앞의 곰뿐.",
        "곰이 풀숲으로 달려가 잠든 토끼를 깨운다. 둘은 여우를 쫓는다.",
        "토끼가 여우를 붙잡고, 달을 하늘에 다시 걸어 준다.",
      ],
      places: [
        "달을 훔친 인형은 무대 <b>한가운데</b>에서 고개를 숙인다.",
        "도둑을 처음 본 인형은 그 <b>오른쪽</b>.",
        "달을 다시 걸어 준 인형은 <b>왼쪽</b> 끝.",
      ],
      brief: "달을 훔친 인형은 한가운데, 도둑을 처음 본 인형은 그 오른쪽, 달을 다시 걸어 준 인형은 왼쪽 끝.",
      who: "달을 훔친 건 여우, 도둑을 처음 본 건 곰, 달을 다시 걸어 준 건 토끼. 부엉이는 노래만 불렀어.",
    },
  },
];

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
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

const colorHex = (c: string) => LOCK_COLORS[c][1];
const colorName = (c: string) => LOCK_COLORS[c][0];

/** 장면 전체에서 쓰는 색 번짐·무늬 (한 화면에 한 번만 넣는다) */
const DEFS = `<defs>
  <linearGradient id="thGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc8c"/><stop offset=".5" stop-color="#c79a3e"/><stop offset="1" stop-color="#8a5f1e"/></linearGradient>
  <linearGradient id="thGoldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5f1e"/><stop offset=".35" stop-color="#f3d782"/><stop offset=".65" stop-color="#c79a3e"/><stop offset="1" stop-color="#7a5218"/></linearGradient>
  <linearGradient id="thWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c4a2c"/><stop offset="1" stop-color="#4a2917"/></linearGradient>
  <linearGradient id="thRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f1b2a"/><stop offset="1" stop-color="#c22a3b"/></linearGradient>
  <pattern id="thPleat" width="34" height="10" patternUnits="userSpaceOnUse"><rect width="34" height="10" fill="#a51e2e"/><rect width="7" height="10" fill="#64101b"/><rect x="7" width="5" height="10" fill="#8a1825"/><rect x="18" width="8" height="10" fill="#d03a4b"/></pattern>
  <linearGradient id="thSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1640"/><stop offset="1" stop-color="#3a4c9a"/></linearGradient>
  <radialGradient id="thGlow"><stop offset="0" stop-color="#ffe6a0" stop-opacity=".75"/><stop offset="1" stop-color="#ffd070" stop-opacity="0"/></radialGradient>
  <radialGradient id="thVig" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a0408" stop-opacity=".4"/></radialGradient>
</defs>`;

/** 방 이름표 (그림 위에서도 잘 읽히게) */
const tag = (label: string) => `<g pointer-events="none"><rect x="10" y="26" width="${[...label].length * 13 + 22}" height="28" rx="14" fill="#1a0c10" opacity=".72"/><text x="22" y="46" fill="#f6e7cc" font-size="15">${label}</text></g>`;
/** 바닥에 떨어지는 그림자 */
const ground = (cx: number, cy: number, rx: number, ry = 8) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity=".35" pointer-events="none"/>`;
/** 벽 촛대등 */
const sconce = (x: number, y: number) => `<g pointer-events="none"><circle cx="${x}" cy="${y}" r="70" fill="url(#thGlow)"/>
  <path d="M${x} ${y + 34}q-16 -4 -12 -18h24q4 14 -12 18Z" fill="url(#thGold)"/><rect x="${x - 3}" y="${y + 14}" width="6" height="22" fill="url(#thGoldH)"/>
  <path d="M${x - 14} ${y + 16}L${x - 9} ${y - 10}H${x + 9}L${x + 14} ${y + 16}Z" fill="#fff0c0"/><path d="M${x - 14} ${y + 16}h28" stroke="#c79a3e" stroke-width="3"/></g>`;

/** 붉은 무늬 벽지 + 나무 벽판 + 원근감 있는 마룻바닥 */
function wall(label: string, inner: string) {
  const c = "#a83a55";
  const damask = (x: number, y: number) => `<g transform="translate(${x} ${y})" fill="${tone(c, 0.24)}"><path d="M0 -26Q12 -12 0 4Q-12 -12 0 -26Z"/><path d="M-3 4Q-22 2 -20 -16Q-8 -12 -3 4ZM3 4Q22 2 20 -16Q8 -12 3 4Z"/><path d="M0 6Q9 15 0 28Q-9 15 0 6Z"/><circle cx="-13" cy="13" r="2.8"/><circle cx="13" cy="13" r="2.8"/></g>`;
  const paper = pattern("thPaper", 104, 96, `<rect width="104" height="96" fill="${c}"/><rect x="52" width="52" height="96" fill="${tone(c, -0.12)}"/><path d="M0 0V96M52 0V96" stroke="${tone(c, 0.3)}" stroke-opacity=".5" stroke-width="1.6"/>${damask(26, 34)}${damask(78, 82)}${damask(78, -14)}`);
  return svg(`${DEFS}
    <rect width="800" height="302" fill="${paper}"/><rect width="800" height="302" fill="${vg("#ffd8c0", "#2a0614")}" opacity=".2"/>
    ${moulding(0, 22, "#d9ab4c")}${panelling(300, 102, "#91553a")}${boards(402, "#a9683f", 31)}
    ${inner}
    <rect width="800" height="500" fill="url(#thVig)" pointer-events="none"/>${tag(label)}`);
}

/** 앞을 보고 선 줄 인형 하나 (유리장·무대 공용). 100×100 상자, 발이 아래 */
function puppetSvg(id: CastId, x: number, y: number, size: number, withStrings = true) {
  const c = castOf(id);
  const wear = colorHex(c.wear);
  const fur = { rabbit: "#f2ece2", fox: "#e07b38", owl: "#a47a4c", bear: "#8a5a38" }[id as string] ?? c.fur;
  const line = `stroke="#2a1812" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
  const limb = (d: string) => `<path d="${d}" fill="none" stroke="#2a1812" stroke-width="12" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${fur}" stroke-width="8.5" stroke-linecap="round"/>`;
  const eye = (cx: number) => `<ellipse cx="${cx}" cy="31" rx="3.4" ry="4.2" fill="#241410"/><circle cx="${cx + 1.2}" cy="29.4" r="1.3" fill="#fff"/>`;
  const cheek = `<ellipse cx="35" cy="39" rx="4" ry="2.6" fill="#f08a8a" opacity=".6"/><ellipse cx="65" cy="39" rx="4" ry="2.6" fill="#f08a8a" opacity=".6"/>`;
  const back: Record<string, string> = {
    rabbit: `<ellipse cx="40" cy="-2" rx="7" ry="20" fill="${fur}" ${line} transform="rotate(-8 40 12)"/><ellipse cx="60" cy="-2" rx="7" ry="20" fill="${fur}" ${line} transform="rotate(8 60 12)"/><ellipse cx="40" cy="0" rx="3.2" ry="14" fill="#f2a9ac" transform="rotate(-8 40 12)"/><ellipse cx="60" cy="0" rx="3.2" ry="14" fill="#f2a9ac" transform="rotate(8 60 12)"/>`,
    fox: `<path d="M72 88Q100 92 98 62Q94 50 86 60Q88 76 70 80Z" fill="${fur}" ${line}/><path d="M98 64Q96 50 86 60Q90 66 98 64Z" fill="#fff6ea" ${line}/><path d="M30 24L28 -2L46 14Z" fill="${fur}" ${line}/><path d="M70 24L72 -2L54 14Z" fill="${fur}" ${line}/><path d="M33 17L32 5L41 13Z" fill="#4a2418"/><path d="M67 17L68 5L59 13Z" fill="#4a2418"/>`,
    bear: `<circle cx="31" cy="14" r="9" fill="${fur}" ${line}/><circle cx="69" cy="14" r="9" fill="${fur}" ${line}/><circle cx="31" cy="14" r="4.5" fill="#d9a878"/><circle cx="69" cy="14" r="4.5" fill="#d9a878"/>`,
    owl: `<path d="M30 22L27 2L45 13Z" fill="#7a5632" ${line}/><path d="M70 22L73 2L55 13Z" fill="#7a5632" ${line}/>`,
  };
  const face: Record<string, string> = {
    rabbit: `${eye(41)}${eye(59)}${cheek}<path d="M47 37h6l-3 3.6Z" fill="#e27a80"/><path d="M50 41v2M50 43q-4 4 -7 1M50 43q4 4 7 1" fill="none" ${line}/><rect x="47.4" y="44.6" width="5.2" height="4.6" rx="1" fill="#fff" stroke="#2a1812" stroke-width="1"/>`,
    fox: `<path d="M28 34Q36 36 43 31Q50 42 57 31Q64 36 72 34Q68 52 50 54Q32 52 28 34Z" fill="#fff6ea"/>${eye(41)}${eye(59)}<ellipse cx="50" cy="43" rx="4" ry="3" fill="#241410"/><path d="M50 46q-5 5 -9 1M50 46q5 5 9 1" fill="none" ${line}/>`,
    bear: `<ellipse cx="50" cy="42" rx="11" ry="8.5" fill="#e2b98c"/>${eye(41)}${eye(59)}${cheek}<ellipse cx="50" cy="38.5" rx="4.4" ry="3.2" fill="#241410"/><path d="M50 42q-4 5 -7 1M50 42q4 5 7 1" fill="none" ${line}/>`,
    owl: `<circle cx="40" cy="31" r="10.5" fill="#f8ecc8" ${line}/><circle cx="60" cy="31" r="10.5" fill="#f8ecc8" ${line}/><circle cx="41" cy="31" r="5" fill="#241410"/><circle cx="59" cy="31" r="5" fill="#241410"/><circle cx="42.6" cy="29" r="1.7" fill="#fff"/><circle cx="60.6" cy="29" r="1.7" fill="#fff"/><path d="M46 37h8l-4 8Z" fill="#eba63a" ${line}/>`,
  };
  const cape = c.outfit === "망토";
  const clothes = cape
    ? `<path d="M34 53Q50 47 66 53L89 93Q70 103 50 99Q30 103 11 93Z" fill="${wear}" ${line}/><path d="M38 60L26 95M50 58V98M62 60L74 95" stroke="#000" stroke-opacity=".28" stroke-width="2.4" fill="none"/><path d="M34 53Q22 72 13 91" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" fill="none"/><path d="M31 54Q50 64 69 54Q66 48 50 49Q34 48 31 54Z" fill="${wear}" ${line}/><circle cx="50" cy="58" r="4" fill="#f4d070" ${line}/>`
    : `<path d="M33 55Q50 48 67 55L71 86Q50 94 29 86Z" fill="${wear}" ${line}/><path d="M42 52L50 66L58 52Z" fill="${fur}" ${line}/><path d="M50 66V90" stroke="#2a1812" stroke-width="1.8"/><circle cx="54.5" cy="72" r="1.9" fill="#fff3c4"/><circle cx="54.5" cy="80" r="1.9" fill="#fff3c4"/><path d="M34 76h9M58.5 76h8" stroke="#000" stroke-opacity=".35" stroke-width="2"/><path d="M36 57L33 84" stroke="#fff" stroke-opacity=".4" stroke-width="2.4"/>`;
  const strings = withStrings
    ? `<path d="M19 -58H81M50 -70V-46" stroke="#4a2c18" stroke-width="8" stroke-linecap="round"/><path d="M19 -59H81" stroke="#a06a3e" stroke-width="3" stroke-linecap="round"/>
       <path d="M20 -56L${cape ? "22 78" : "17 73"}M50 -56V12M80 -56L${cape ? "78 78" : "83 73"}" stroke="#efe6d4" stroke-width="1" opacity=".75"/>`
    : "";
  return `<g transform="translate(${x} ${y}) scale(${size / 100})">${strings}${back[id]}
    ${limb("M42 86V94")}${limb("M58 86V94")}<ellipse cx="39" cy="98" rx="8" ry="4.5" fill="#3a2016" ${line}/><ellipse cx="61" cy="98" rx="8" ry="4.5" fill="#3a2016" ${line}/>
    ${cape ? "" : limb("M34 60L18 73") + limb("M66 60L82 73")}${clothes}
    <ellipse cx="50" cy="32" rx="24" ry="22" fill="${fur}" ${line}/><path d="M31 24Q36 14 47 12" stroke="#fff" stroke-opacity=".4" stroke-width="3" fill="none" stroke-linecap="round"/>${face[id]}</g>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function southScene(s: GameState) {
  const open = !!s.flags.boothOpen;
  const steps = Array.from({ length: 6 }, (_, k) => {
    const y = 364 - k * 34;
    const r = 214 - k * 28;
    return `<rect x="0" y="${y}" width="${r}" height="${402 - y}" fill="${k % 2 ? "#5f3a24" : "#6b432a"}"/><rect x="0" y="${y}" width="${r + 5}" height="8" rx="2" fill="#a87448"/><rect x="0" y="${y + 8}" width="${r}" height="5" fill="#000" opacity=".3"/>`;
  });
  const rail = Array.from({ length: 6 }, (_, k) => `<rect x="${196 - k * 28}" y="${304 - k * 34}" width="6" height="62" rx="2" fill="url(#thGoldH)"/>`).join("");
  return wall("남쪽 · 표 파는 곳", `
    ${sconce(420, 190)}
    <g data-hotspot="stairs">
      <path d="M0 194V82Q28 54 56 82V194Z" fill="#1a0c08" stroke="url(#thGold)" stroke-width="5"/><path d="M0 194V92Q24 68 46 92V194Z" fill="#4a2a18"/><circle cx="38" cy="142" r="4" fill="#f3d782"/>
      ${steps.join("")}${rail}
      <path d="M204 304L56 124" stroke="#3a1f11" stroke-width="13" stroke-linecap="round"/><path d="M203 301L56 122" stroke="#b27a4a" stroke-width="5" stroke-linecap="round"/><circle cx="206" cy="300" r="10" fill="url(#thGold)"/>
    </g>
    <g data-hotspot="poster">
      <rect x="240" y="66" width="156" height="222" fill="#000" opacity=".3"/>
      <rect x="232" y="58" width="156" height="222" fill="url(#thGold)"/><rect x="240" y="66" width="140" height="206" fill="#f5e6c4"/>
      <rect x="240" y="66" width="140" height="72" fill="url(#thSky)"/>${[[254, 80], [276, 92], [300, 76], [262, 112], [322, 88]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff"/>`).join("")}
      <path d="M358 84a17 17 0 1 0 8 26a14 14 0 0 1 -8 -26Z" fill="#ffe28a"/><path d="M240 138V126Q280 106 320 124Q352 136 380 120V138Z" fill="#20305e"/>
      <text x="310" y="160" font-size="18" text-anchor="middle" fill="#8a1b2a" font-weight="bold">달을 훔친 여우</text>
      <text x="310" y="178" font-size="11" text-anchor="middle" fill="#3a2a1a">나오는 순서</text>
      ${CAST.map((c, i) => silSvg(c.id, 244 + i * 34, 184, 31, "#2a2018") + `<text x="${260 + i * 34}" y="228" font-size="9.5" text-anchor="middle" fill="#3a2a1a">${c.name}</text>`).join("")}
      <path d="M252 238H368" stroke="#c79a3e" stroke-width="1.5"/><text x="310" y="256" font-size="11" text-anchor="middle" fill="#8a1b2a" font-weight="bold">H 인형 극단</text>
    </g>
    <g data-hotspot="booth">
      ${ground(590, 404, 170, 10)}
      <rect x="440" y="130" width="300" height="268" fill="url(#thWood)" stroke="#2a1008" stroke-width="4"/>
      <rect x="440" y="290" width="300" height="108" fill="#7a2230" stroke="#2a1008" stroke-width="4"/>
      ${[452, 676].map((x) => `<rect x="${x}" y="304" width="52" height="82" rx="3" fill="#5a1622"/><rect x="${x + 5}" y="309" width="42" height="72" rx="2" fill="none" stroke="#c79a3e" stroke-width="2"/>`).join("")}
      <path d="M486 280V206Q590 120 694 206V280Z" fill="#2a1409" stroke="url(#thGold)" stroke-width="7"/>
      <circle cx="590" cy="222" r="80" fill="url(#thGlow)"/>
      <path d="M492 278V208Q520 182 544 176Q540 240 492 278ZM688 278V208Q660 182 636 176Q640 240 688 278Z" fill="url(#thRed)" stroke="#5a0e16" stroke-width="2"/>
      <path d="M586 168v18M576 186h28l6 14h-40Z" fill="#f3d782" stroke="#8a5f1e" stroke-width="2"/>
      <rect x="470" y="272" width="240" height="16" rx="4" fill="#a87448" stroke="#3a1f11" stroke-width="2"/>
      <path d="M636 272a17 15 0 0 1 34 0Z" fill="url(#thGold)" stroke="#6a4414" stroke-width="1.5"/><circle cx="653" cy="255" r="3.5" fill="#f6dc8c"/>
      <g transform="rotate(-6 540 264)"><rect x="520" y="258" width="38" height="14" rx="2" fill="#ffe9b4" stroke="#a5803a"/><path d="M530 258v14" stroke="#a5803a" stroke-dasharray="2 2"/></g>
      ${Array.from({ length: 10 }, (_, k) => `<path d="M${430 + k * 32} 112H${462 + k * 32}V142a16 14 0 0 1 -32 0Z" fill="${k % 2 ? "#f5e6c4" : "#c22a3b"}" stroke="#5a0e16" stroke-width="1.5"/>`).join("")}
      <rect x="476" y="66" width="228" height="48" rx="12" fill="#5a1622" stroke="url(#thGold)" stroke-width="5"/>
      <text x="590" y="98" font-size="23" text-anchor="middle" fill="#ffe9a8" font-weight="bold">표 파는 곳</text>
      ${[496, 540, 590, 640, 684].map((x) => `<circle cx="${x}" cy="66" r="10" fill="url(#thGlow)"/><circle cx="${x}" cy="66" r="4" fill="#fff3c4"/>`).join("")}
      <text x="590" y="306" font-size="10.5" text-anchor="middle" fill="#ffeecb">서랍 번호는 그림자에게 물어보시오</text>
      ${open
        ? `<rect x="518" y="314" width="144" height="34" fill="#140806"/><path d="M518 330H662L674 378H506Z" fill="#3a1a10" stroke="#2a1008" stroke-width="2"/>${s.flags.scriptTaken ? "" : `<g transform="rotate(-4 590 350)"><rect x="552" y="334" width="76" height="30" fill="#fff5dc" stroke="#a5803a"/><path d="M560 342h58M560 349h50M560 356h54" stroke="#8a7a5a" stroke-width="1.5"/></g>`}<rect x="506" y="376" width="168" height="18" rx="3" fill="#8a5a36" stroke="#2a1008" stroke-width="2"/>`
        : `<rect x="516" y="314" width="148" height="66" rx="4" fill="#8a5a36" stroke="#2a1008" stroke-width="3"/><path d="M520 376V318H660" stroke="#c08a58" stroke-width="2" fill="none"/>
           <rect x="548" y="326" width="84" height="40" rx="7" fill="#c3c8cf" stroke="#33363c" stroke-width="2.5"/>${[0, 1, 2].map((k) => `<rect x="${556 + k * 24}" y="333" width="20" height="26" rx="3" fill="#1d1a18"/><text x="${566 + k * 24}" y="352" font-size="17" text-anchor="middle" fill="#7cf29a" font-weight="bold">_</text>`).join("")}`}
    </g>
  `);
}

function westScene(s: GameState) {
  const on = !!s.flags.lampOn;
  const rot = shadowRot(s);
  return wall("서쪽 · 그림자극 무대", `
    <path d="M110 402L70 500H730L690 402Z" fill="#7a1a2a"/><path d="M122 402L86 500M678 402L714 500" stroke="#d9ae55" stroke-width="3"/>
    <g data-hotspot="screen">
      <rect x="142" y="60" width="516" height="206" rx="6" fill="#2a160c"/><rect x="136" y="54" width="528" height="208" rx="6" fill="url(#thWood)" stroke="#2a160c" stroke-width="2"/>
      ${svg(screenSvg(s, 480, 180), "0 0 480 180").replace("<svg", `<svg x="160" y="70" width="480" height="180"`)}
      <rect x="156" y="66" width="488" height="188" fill="none" stroke="url(#thGold)" stroke-width="7"/>
      <path d="M124 50Q170 60 168 130Q164 200 128 264H108V50ZM676 50Q630 60 632 130Q636 200 672 264H692V50Z" fill="url(#thPleat)" stroke="#5a0e16" stroke-width="2"/>
      <path d="M112 196Q132 206 156 192M688 196Q668 206 644 192" stroke="#f3d782" stroke-width="6" fill="none"/>
      <rect x="244" y="26" width="312" height="34" rx="10" fill="#5a1622" stroke="url(#thGold)" stroke-width="4"/>
      <text x="400" y="48" font-size="14" text-anchor="middle" fill="#ffe9b4">그림자 인형은 언제나 똑바로 서야 한다</text>
    </g>
    ${on ? `<path d="M400 432L150 262H650Z" fill="#ffe9a8" opacity=".13" pointer-events="none"/>` : ""}
    <rect x="150" y="274" width="500" height="9" rx="4" fill="url(#thGold)"/><circle cx="150" cy="278" r="8" fill="url(#thGold)"/><circle cx="650" cy="278" r="8" fill="url(#thGold)"/>
    ${CUTOUTS.map((c, i) => `<g data-hotspot="cutout" data-i="${i}">
        <rect x="${194 + i * 150}" y="282" width="112" height="110" fill="#000" opacity="0"/>
        <line x1="${250 + i * 150}" y1="280" x2="${250 + i * 150}" y2="300" stroke="#efe6d4" stroke-width="2"/>
        <g opacity=".35">${silSvg(c.id, 209 + i * 150, 301, 88, "#000", rot[i])}</g>
        ${silSvg(c.id, 205 + i * 150, 296, 88, "#e0b476", rot[i], { text: c.digit, color: "#2a1408" })}
      </g>`).join("")}
    <g data-hotspot="lamp">
      ${ground(400, 484, 58, 8)}${on ? `<circle cx="400" cy="440" r="92" fill="url(#thGlow)"/>` : ""}
      <rect x="352" y="412" width="96" height="76" fill="#000" opacity="0"/>
      <path d="M368 484h64l-8 -14h-48Z" fill="#3a3d44" stroke="#17181c" stroke-width="2"/><rect x="394" y="452" width="12" height="20" fill="#6d737c"/>
      <path d="M372 456Q368 424 384 420H416Q432 424 428 456Z" fill="${on ? "#e0b354" : "#6d737c"}" stroke="#17181c" stroke-width="2.5"/><ellipse cx="400" cy="422" rx="20" ry="7" fill="${on ? "#fffbe0" : "#33363c"}" stroke="#17181c" stroke-width="2"/><path d="M380 450Q378 434 385 428" stroke="#fff" stroke-width="3" opacity=".45" fill="none"/>
    </g>
    <g data-hotspot="trunk">
      ${ground(722, 452, 70)}
      <path d="M662 372Q664 344 690 350Q700 336 716 350Q738 338 748 354Q774 350 778 372Z" fill="#8a55c9" stroke="#2a1812" stroke-width="2"/><path d="M700 372Q704 350 722 352Q742 356 740 372Z" fill="#3f9e5a" stroke="#2a1812" stroke-width="2"/><path d="M744 372Q750 356 768 360L774 372Z" fill="#e9c845" stroke="#2a1812" stroke-width="2"/>
      <rect x="656" y="370" width="130" height="78" rx="6" fill="#8a5030" stroke="#2a1008" stroke-width="3"/><rect x="656" y="370" width="130" height="14" fill="#a86a42" stroke="#2a1008" stroke-width="2"/>
      ${[676, 754].map((x) => `<rect x="${x}" y="370" width="12" height="78" fill="url(#thGoldH)"/>`).join("")}<rect x="710" y="378" width="22" height="22" rx="3" fill="url(#thGold)" stroke="#5a3a10"/><circle cx="721" cy="389" r="3" fill="#2a1008"/>
    </g>
  `);
}

function northScene(s: GameState) {
  const up = !!s.flags.curtainUp;
  const done = !!s.flags.playDone;
  const star = (x: number, y: number, r: number) => `<path d="M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z" fill="#fff6cf"/>`;
  const backdrop = `<rect x="222" y="104" width="356" height="212" fill="url(#thSky)"/>
    ${Array.from({ length: 18 }, (_, k) => `<circle cx="${240 + ((k * 53) % 320)}" cy="${126 + ((k * 31) % 96)}" r="${1 + (k % 2)}" fill="#fff" opacity=".8"/>`).join("")}${star(290, 160, 8)}${star(392, 146, 7)}${star(540, 212, 7)}
    <circle cx="484" cy="172" r="46" fill="#ffe9a0" opacity=".16"/><circle cx="484" cy="172" r="28" fill="#ffe28a"/><circle cx="476" cy="164" r="5" fill="#e8c262" opacity=".7"/><circle cx="492" cy="180" r="7" fill="#e8c262" opacity=".6"/>
    <path d="M222 268Q280 224 340 256Q400 286 460 246Q520 218 578 256V316H222Z" fill="#24407a"/><path d="M222 292Q300 250 400 286Q500 316 578 276V316H222Z" fill="#2c6a48"/>
    <path d="M268 288V232M268 250L252 238M268 244L284 230" stroke="#3a2418" stroke-width="7" stroke-linecap="round"/><circle cx="268" cy="222" r="23" fill="#3a8a5a"/><circle cx="250" cy="236" r="15" fill="#347e50"/><circle cx="287" cy="234" r="14" fill="#44986a"/>
    ${done ? `<path d="M352 300V206Q400 160 448 206V300Z" fill="#3a2010" stroke="url(#thGold)" stroke-width="6"/><path d="M360 300V210Q400 174 440 210V300Z" fill="#ffd890"/><circle cx="400" cy="240" r="90" fill="url(#thGlow)"/>` : ""}`;
  const actors = done ? STAGE_ANSWER.map((n, i) => ground(292 + i * 108, 322, 32, 5) + puppetSvg(CAST.find((c) => c.name === n)!.id, 247 + i * 108, 232, 90, false)).join("") : "";
  const valance = `<path d="M222 98H578V128${[7, 6, 5, 4, 3, 2, 1, 0].map((k) => `Q${222 + k * 44.5 + 22} 162 ${222 + k * 44.5} 128`).join("")}Z" fill="url(#thPleat)" stroke="#5a0e16" stroke-width="2"/><path d="M578 130${[7, 6, 5, 4, 3, 2, 1, 0].map((k) => `Q${222 + k * 44.5 + 22} 164 ${222 + k * 44.5} 130`).join("")}" fill="none" stroke="#f3d782" stroke-width="5"/>`;
  const seat = (x: number) => `${ground(x + 42, 496, 50, 6)}<path d="M${x} 500V442Q${x} 418 ${x + 42} 416Q${x + 84} 418 ${x + 84} 442V500Z" fill="#6a1220" stroke="#2c060c" stroke-width="2.5"/><path d="M${x + 8} 500V446Q${x + 8} 428 ${x + 42} 426Q${x + 76} 428 ${x + 76} 446V500Z" fill="url(#thRed)"/><path d="M${x} 442Q${x} 418 ${x + 42} 416Q${x + 84} 418 ${x + 84} 442" fill="none" stroke="#e8c068" stroke-width="4"/>${[[24, 452], [42, 448], [60, 452], [33, 474], [51, 474]].map(([dx, y]) => `<circle cx="${x + dx}" cy="${y}" r="2.6" fill="#5a0e16"/>`).join("")}`;
  return wall("북쪽 · 인형극 무대", `
    ${sconce(100, 170)}
    <path d="M310 402L240 500H560L490 402Z" fill="#8f1b2a"/><path d="M322 402L258 500M478 402L542 500" stroke="#e8c068" stroke-width="3"/>
    <g data-hotspot="stage">
      ${ground(400, 404, 240, 10)}
      ${backdrop}
      <path d="M222 306H578L596 330H204Z" fill="#a87448"/>${Array.from({ length: 11 }, (_, k) => `<line x1="${236 + k * 33}" y1="306" x2="${222 + k * 36}" y2="330" stroke="#6b432a" stroke-width="1.5"/>`).join("")}
      ${actors}
      ${up
        ? `<path d="M222 100H292Q282 190 238 246Q262 290 254 320H222ZM578 100H508Q518 190 562 246Q538 290 546 320H578Z" fill="url(#thPleat)" stroke="#5a0e16" stroke-width="2"/><path d="M222 250Q238 256 252 238M578 250Q562 256 548 238" stroke="#f3d782" stroke-width="7" fill="none"/>`
        : `<rect x="222" y="100" width="178" height="222" fill="url(#thPleat)"/><rect x="400" y="100" width="178" height="222" fill="url(#thPleat)"/><path d="M400 100V322" stroke="#4a0a14" stroke-width="5"/><path d="M222 314H578" stroke="#f3d782" stroke-width="7"/><path d="M222 100H578V150H222Z" fill="#000" opacity=".2"/>`}
      ${valance}
      <rect x="196" y="330" width="408" height="66" fill="url(#thWood)" stroke="#2a160c" stroke-width="3"/>${[206, 280, 450, 524].map((x) => `<rect x="${x}" y="342" width="68" height="44" rx="3" fill="none" stroke="#c79a3e" stroke-width="2.5"/>`).join("")}
      ${[238, 292, 346, 454, 508, 562].map((x) => `${up ? `<circle cx="${x}" cy="326" r="26" fill="url(#thGlow)"/>` : ""}<path d="M${x - 11} 334a11 12 0 0 1 22 0Z" fill="${up ? "#ffe9a8" : "#b89a5a"}" stroke="#6a4414" stroke-width="2"/>`).join("")}
      ${[186, 580].map((x) => `<rect x="${x}" y="92" width="34" height="304" fill="url(#thGoldH)" stroke="#5a3a10" stroke-width="2"/>${[9, 17, 25].map((d) => `<line x1="${x + d}" y1="118" x2="${x + d}" y2="368" stroke="#6a4414" stroke-width="2" opacity=".6"/>`).join("")}<rect x="${x - 6}" y="372" width="46" height="26" rx="3" fill="url(#thGold)" stroke="#5a3a10" stroke-width="2"/><rect x="${x - 6}" y="92" width="46" height="20" rx="4" fill="url(#thGold)" stroke="#5a3a10" stroke-width="2"/>`).join("")}
      <path d="M176 96V74Q176 58 200 58H326Q400 16 474 58H600Q624 58 624 74V96Z" fill="url(#thGold)" stroke="#5a3a10" stroke-width="3"/><rect x="300" y="60" width="200" height="30" rx="10" fill="#6a1220" stroke="#5a3a10" stroke-width="2"/>
      <text x="400" y="82" font-size="18" text-anchor="middle" fill="#ffe9a8" font-weight="bold">H 인형극장</text>${star(400, 46, 10)}
      ${up
        ? `${["왼쪽", "가운데", "오른쪽"].map((t, i) => `<g><rect x="${262 + i * 108}" y="336" width="60" height="20" rx="10" fill="#f5e6c4"/><text x="${292 + i * 108}" y="351" font-size="13" text-anchor="middle" fill="#4a1420" font-weight="bold">${t}</text></g>`).join("")}
          <rect x="356" y="360" width="88" height="32" rx="6" fill="#2a160c" stroke="#f3d782" stroke-width="2.5"/>${[0, 1, 2].map((k) => `<rect x="${363 + k * 26}" y="365" width="22" height="22" rx="3" fill="${done ? "#ffd76a" : "#f4ecd8"}"/>`).join("")}`
        : ""}
    </g>
    <g data-hotspot="crankSocket">
      ${up ? "" : `<circle cx="680" cy="236" r="56" fill="url(#thGlow)" opacity=".5"/>`}
      <rect x="644" y="196" width="72" height="84" rx="8" fill="#6d737c" stroke="#22252a" stroke-width="3"/><rect x="650" y="202" width="60" height="72" rx="5" fill="#8f969f"/>${[[656, 208], [704, 208], [656, 268], [704, 268]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#33363c"/>`).join("")}
      <circle cx="680" cy="238" r="21" fill="#3a3d44" stroke="#22252a" stroke-width="3"/>
      ${up ? `<path d="M680 238L726 202" stroke="#22252a" stroke-width="13" stroke-linecap="round"/><path d="M680 238L726 202" stroke="#c3c8cf" stroke-width="7" stroke-linecap="round"/><circle cx="728" cy="200" r="10" fill="#a8452e" stroke="#2a1008" stroke-width="2"/>` : `<rect x="672" y="230" width="16" height="16" rx="2" fill="#0c0c0e"/>`}
      <rect x="640" y="286" width="80" height="24" rx="5" fill="#f5e6c4" stroke="#8a5f1e" stroke-width="2"/><text x="680" y="303" font-size="14" text-anchor="middle" fill="#4a1420" font-weight="bold">커튼 열기</text>
    </g>
    <g data-hotspot="seats">${[26, 124, 592, 690].map(seat).join("")}</g>
  `);
}

function eastScene(s: GameState) {
  const open = !!s.flags.cabinetOpen;
  return wall("동쪽 · 인형 유리장", `
    <g data-hotspot="puppets">
      ${ground(340, 404, 250, 10)}
      <path d="M100 66Q340 14 580 66V84H100Z" fill="url(#thWood)" stroke="#22120a" stroke-width="3"/><path d="M340 34l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1Z" fill="url(#thGold)"/>
      <rect x="110" y="80" width="460" height="314" fill="url(#thWood)" stroke="#22120a" stroke-width="4"/><rect x="128" y="94" width="424" height="248" fill="#1d2b4a"/><rect x="128" y="94" width="424" height="248" fill="url(#thGlow)" opacity=".45"/>
      <path d="M128 94H168Q160 210 128 342ZM552 94H512Q520 210 552 342Z" fill="url(#thPleat)" opacity=".9"/>
      <rect x="128" y="104" width="424" height="9" rx="3" fill="url(#thGold)"/>
      <path d="M128 318H552V342H128Z" fill="#8a5a36"/><path d="M128 318H552" stroke="#c08a58" stroke-width="3"/>
      ${SHELF.map((id, i) => ground(194 + i * 98, 304, 34, 5) + puppetSvg(id, 147 + i * 98, 206, 94)).join("")}
      ${SHELF.map((id, i) => `<rect x="${160 + i * 98}" y="314" width="68" height="24" rx="5" fill="url(#thGold)" stroke="#5a3a10" stroke-width="1.5"/><text x="${194 + i * 98}" y="331" font-size="14" text-anchor="middle" fill="#2f1a0c" font-weight="bold">${castOf(id).name}</text>`).join("")}
      ${open && !s.flags.crankTaken ? `<circle cx="340" cy="316" r="40" fill="url(#thGlow)"/><path d="M300 324H372V306" stroke="#c3c8cf" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="372" cy="302" r="8" fill="#a8452e"/>` : ""}
      ${open
        ? `<path d="M552 94L606 112V360L552 342Z" fill="#bfe0ee" opacity=".25"/><path d="M552 94L606 112V360L552 342Z" fill="none" stroke="#8a5a36" stroke-width="7"/>`
        : `<rect x="128" y="94" width="424" height="248" fill="#bfe0ee" opacity=".08"/><path d="M150 100H206L138 250V126ZM420 100H444L338 340H314Z" fill="#fff" opacity=".1"/>`}
      <rect x="128" y="94" width="424" height="248" fill="none" stroke="url(#thGold)" stroke-width="6"/>
      ${[136, 346].map((x) => `<rect x="${x}" y="352" width="198" height="34" rx="3" fill="#6b432a" stroke="#22120a" stroke-width="2"/><circle cx="${x + 99}" cy="369" r="5" fill="url(#thGold)"/>`).join("")}
    </g>
    <g data-hotspot="cabinetLock">
      ${open ? "" : `<circle cx="72" cy="226" r="62" fill="url(#thGlow)" opacity=".55"/>`}
      <path d="M56 190V${open ? 166 : 172}a17 17 0 0 1 34 0V${open ? 172 : 190}" fill="none" stroke="#33363c" stroke-width="11"/><path d="M56 190V${open ? 166 : 172}a17 17 0 0 1 34 0V${open ? 172 : 190}" fill="none" stroke="#c3c8cf" stroke-width="6"/>
      <rect x="42" y="186" width="62" height="92" rx="10" fill="url(#thGold)" stroke="#5a3a10" stroke-width="3"/><rect x="54" y="195" width="38" height="75" rx="7" fill="#2a1a10"/>
      ${[0, 1, 2, 3].map((k) => `<circle cx="73" cy="${206 + k * 17.5}" r="7" fill="${colorHex(COLOR_ALPHABET[k * 2])}" stroke="#f4ecd8" stroke-width="1.5"/>`).join("")}
      ${open ? "" : `<path d="M92 232H112" stroke="#c79a3e" stroke-width="6"/>`}
    </g>
    <g data-hotspot="mirror">
      ${ground(706, 404, 92)}<circle cx="706" cy="170" r="120" fill="url(#thGlow)" opacity=".7"/>
      <rect x="632" y="62" width="148" height="216" rx="60" fill="url(#thWood)" stroke="#22120a" stroke-width="3"/><rect x="652" y="82" width="108" height="178" rx="46" fill="#a9c4cf" stroke="url(#thGold)" stroke-width="5"/>
      <path d="M655 236V200Q706 180 757 200V236Q740 258 706 257Q672 258 655 236Z" fill="#6a2a38" opacity=".55"/>${[676, 706, 736].map((x) => `<path d="M${x - 12} 232v-16a12 11 0 0 1 24 0v16Z" fill="#a51e2e" opacity=".7"/>`).join("")}
      <path d="M668 150L704 98M672 178L724 102" stroke="#fff" stroke-width="5" opacity=".5" stroke-linecap="round"/>
      ${[[642, 120], [642, 165], [642, 210], [770, 120], [770, 165], [770, 210], [672, 78], [706, 70], [740, 78]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff3c4" stroke="#c79a3e" stroke-width="1.5"/>`).join("")}
      <rect x="618" y="286" width="176" height="14" rx="4" fill="#a87448" stroke="#22120a" stroke-width="2"/><rect x="626" y="300" width="160" height="38" fill="url(#thWood)" stroke="#22120a" stroke-width="2"/><rect x="634" y="306" width="68" height="26" rx="3" fill="#8a5a36" stroke="#22120a"/><rect x="710" y="306" width="68" height="26" rx="3" fill="#8a5a36" stroke="#22120a"/><circle cx="668" cy="319" r="4" fill="#f3d782"/><circle cx="744" cy="319" r="4" fill="#f3d782"/>
      <path d="M634 338L628 402H638L646 338ZM778 338L784 402H774L766 338Z" fill="#5f3a24" stroke="#22120a" stroke-width="2"/>
      <rect x="640" y="268" width="16" height="18" rx="3" fill="#d9738a"/><rect x="643" y="262" width="10" height="7" fill="#f3d782"/><ellipse cx="746" cy="282" rx="20" ry="5" fill="#f5e6c4"/><circle cx="746" cy="276" r="8" fill="#f2b6c2"/>
    </g>
  `);
}

/* ───────────────────────── 글 ───────────────────────── */

const scriptHtml = () => `<div class="letter">
  <p style="text-align:center"><b>《달을 훔친 여우》 대본</b><br/><small>H 인형 극단 · 무대 준비용</small></p>
  ${SCRIPT.acts.map((a, i) => `<p><b>${i + 1}장</b> — ${a}</p>`).join("\n  ")}
  <hr/>
  <p><b>마지막 장면 (인형이 설 자리)</b><br/>
  ${SCRIPT.places.map((p) => `· ${p}<br/>`).join("\n  ")}
  · 노래만 부른 인형은 무대에 오르지 않는다.</p>
  <p style="text-align:right">— H</p></div>`;

function puppetsModal(s: GameState) {
  return `<h3>인형 유리장</h3>
    ${svg(`<rect width="420" height="230" rx="10" fill="#1d2b4a"/><rect y="186" width="420" height="44" fill="#8a5a36"/><rect y="186" width="420" height="4" fill="#c08a58"/>
      ${SHELF.map((id, i) => puppetSvg(id, 10 + i * 102, 88, 92)).join("")}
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
      <text x="210" y="88" font-size="14" text-anchor="middle" fill="#3a2a1a">나오는 순서</text>
      ${CAST.map((c, i) => `<text x="${60 + i * 100}" y="118" font-size="16" text-anchor="middle" fill="#6a1a24" font-weight="bold">${i + 1}</text>`
        + silSvg(c.id, 22 + i * 100, 124, 76, "#2a2018")
        + `<text x="${60 + i * 100}" y="222" font-size="16" text-anchor="middle" fill="#3a2a1a" font-weight="bold">${c.name}</text>`).join("")}
      <text x="210" y="258" font-size="13" text-anchor="middle" fill="#6a1a24">H 인형 극단 · 표가 모두 팔렸어요</text>`, "0 0 420 280")}
    <p>배우들이 그림자처럼 까맣게 그려져 있다. 옷 색깔은 알 수 없다.</p>`;
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const theater: Room = {
  id: "theater",
  replaces: ["cellar"], // 예전 6단계 「지하 와인 저장고」
  title: "지하 인형극장",
  intro: "계단 아래, 빨간 커튼이 걸린 작은 인형극장. 오늘의 공연은 끝나지 않은 채 멈춰 있다. ◀ ▶ 로 둘러보자.",
  story: toTheater,
  startScene: "south",
  view3d: () => import("./theater3d").then((m) => m.createTheater3D()),
  winMessage: "인형들이 인사를 하자 관객석 어딘가에서 박수 소리가 울렸다. 무대 뒤 작은 문이 열리고, 물감 냄새가 흘러든다. 인형극장을 빠져나왔다!",

  items: {
    script: {
      name: "공연 대본",
      icon: "📜",
      get description() {
        return `《달을 훔친 여우》 마지막 장면: ${SCRIPT.brief} 노래만 부른 인형은 무대에 오르지 않는다. (전체 글은 표 파는 곳 서랍을 누르면 다시 읽을 수 있다)`;
      },
    },
    crank: { name: "무대 손잡이", icon: "🔧", description: "ㄱ자 모양 쇠 손잡이. 무대 커튼을 여는 장치에 끼우는 것 같다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 남쪽: 표 파는 곳 · 포스터 */
    poster(ctx) {
      ctx.play("paper");
      ctx.openModal(posterModal());
      ctx.say("공연 포스터. 배우들이 나오는 순서대로 그려져 있다.");
    },
    booth(ctx) {
      if (ctx.flag("boothOpen")) {
        ctx.play("paper");
        ctx.openModal(`<h3>공연 대본</h3>${scriptHtml()}`);
        if (!ctx.flag("scriptTaken")) {
          ctx.set("scriptTaken");
          ctx.give("script");
          return ctx.say("📜 서랍 속에서 공연 대본을 찾았다! 마지막 장에 적힌 인형들의 자리가 눈에 띈다.");
        }
        return ctx.say("대본을 다시 읽었다.");
      }
      openLock(ctx, {
        id: "theaterBooth",
        kind: "keypad",
        mask: "___",
        title: "표 파는 곳 서랍",
        desc: "서랍에 세 자리 숫자 자물쇠. 서랍 위 팻말: 「서랍 번호는 그림자에게 물어보시오」<br/>왼쪽 그림자부터 차례로 넣으면 될 것 같다.",
        answer: shadowCode(),
        tone: "steel",
        onOpen: () => ctx.set("boothOpen"),
        success: "찰칵! 서랍이 열렸다. 안에 종이 뭉치가 보인다. 표 파는 곳을 다시 눌러 꺼내자.",
        fail: "삐— 번호가 틀렸다. 그림자를 다시 보자.",
      });
    },
    stairs(ctx) {
      ctx.play("step");
      ctx.say("내려온 나무 계단. 위쪽 문은 등 뒤에서 잠겨 버렸다.");
    },
    seats(ctx) {
      ctx.say("빨간 관객 의자. 앉으면 삐걱 소리가 난다. 관객은 아무도 없다… 아마도.");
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
          return ctx.say("모두 똑바로 섰다! 스크린 위 그림자 속에 숫자 세 개가 또렷이 빛난다.");
        }
        return ctx.say("세 인형이 모두 똑바로 섰다. 몸통의 숫자 구멍이 바로 읽힌다. 램프를 켜면 그림자로도 보일 것 같다.");
      }
      ctx.say(`${CUTOUTS[i].name} 종이 인형을 빙그르르 돌렸다.`);
    },
    screen(ctx) {
      const s = ctx.state;
      ctx.openModal(`<h3>그림자 스크린</h3>
        ${svg(screenSvg(s), "0 0 420 200")}
        <p>${s.flags.lampOn
          ? s.flags.shadowSolved ? "세 그림자가 모두 똑바로 서 있다. 숫자가 또렷하다." : "그림자들이 옆으로, 거꾸로 누워 있다. 인형을 눌러 돌려 보자."
          : "불이 꺼져 있어 아무것도 비치지 않는다. 아래의 램프를 켜 보자."}</p>
        <p style="opacity:0.8">스크린 위 글귀: 「그림자 인형은 언제나 똑바로 서야 한다」</p>`);
      ctx.say("하얀 그림자극 스크린을 들여다보았다.");
    },
    trunk(ctx) {
      ctx.say("옷 가방. 작은 망토와 조끼가 가득하다. 인형 옷을 손수 지은 모양이다.");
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
        if (ctx.has("crank")) return ctx.say("커튼이 무겁다. 무대 손잡이를 고르고 오른쪽 '커튼 열기' 장치를 눌러 보자.");
        return ctx.say("두꺼운 빨간 커튼이 닫혀 있다. 손으로는 꿈쩍도 않는다. 오른쪽 금빛 기둥의 '커튼 열기' 장치에 손잡이가 빠져 있다.");
      }
      openLock(ctx, {
        id: "theaterStage",
        kind: "dial",
        title: "인형 자리 다이얼",
        desc: "무대 앞 상자에 바퀴가 세 개. 「마지막 장면 — 왼쪽 · 가운데 · 오른쪽에 설 배우는?」",
        answer: STAGE_ANSWER,
        alphabet: CAST.map((c) => c.name),
        tone: "brass",
        onOpen: () => ctx.set("playDone"),
        success: "덜컹! 인형 셋이 줄을 타고 내려와 무대에 섰다. 음악이 흐르고… 달 그림 뒤로 작은 문이 열렸다!",
        fail: "삐걱… 인형들이 고개를 젓는다. 대본과 자리가 다르다.",
      });
    },
    crankSocket(ctx) {
      if (ctx.flag("curtainUp")) return ctx.say("손잡이가 꽂혀 있다. 커튼은 활짝 열렸다.");
      if (ctx.selected() === "crank") return raiseCurtain(ctx);
      ctx.play("locked");
      if (ctx.has("crank")) return ctx.say("가방에서 무대 손잡이를 고른 뒤 이 장치를 눌러 보자.");
      ctx.say("'커튼 열기'라고 적힌 쇠 장치. 네모난 구멍에 손잡이를 끼워 돌리는 식인데, 손잡이가 없다.");
    },

    /* 동쪽: 유리장 */
    puppets(ctx) {
      if (ctx.flag("cabinetOpen") && !ctx.flag("crankTaken")) {
        ctx.set("crankTaken");
        ctx.give("crank");
        return ctx.say("🔧 유리장 바닥에서 무대 손잡이를 꺼냈다!");
      }
      ctx.openModal(puppetsModal(ctx.state));
      ctx.say("유리장 안에 줄 인형 넷. 저마다 색깔 옷을 입었다.");
    },
    cabinetLock(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (!ctx.flag("crankTaken")) {
          ctx.set("crankTaken");
          ctx.give("crank");
          return ctx.say("🔧 유리장 바닥에서 무대 손잡이를 꺼냈다!");
        }
        return ctx.say("열린 자물쇠가 문고리에 걸려 있다.");
      }
      openLock(ctx, {
        id: "theaterCabinet",
        kind: "dial",
        title: "유리장 색 자물쇠",
        desc: "색 바퀴 네 개. 손잡이에 새겨진 글: 「배우들이 무대에 오르는 순서대로, 그들의 옷 색을」",
        answer: cabinetCode(),
        alphabet: COLOR_ALPHABET,
        colors: true,
        tone: "brass",
        onOpen: () => {
          ctx.set("cabinetOpen");
          ctx.set("crankTaken");
          ctx.give("crank");
        },
        success: "찰칵! 유리문이 열렸다. 인형들 발밑에서 무대 손잡이를 꺼냈다. 🔧",
        fail: "덜컥… 색이 맞지 않는다.",
      });
    },
    mirror(ctx) {
      ctx.say("전구가 둘러진 화장 거울. 거울 속 관객석에… 방금 누가 앉아 있었던 것 같다. 기분 탓이겠지.");
    },
  },

  combine: {},

  versions: VERSIONS.length,
  vary(n) {
    ({ cutouts: CUTOUTS, cast: CAST, stage: STAGE_ANSWER, script: SCRIPT } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (f.playDone)
      return [
        "공연이 끝났어. 무대 뒤를 봐.",
        "달 그림 뒤로 문이 열렸어.",
        "북쪽 무대를 눌러서 밖으로 나가!",
      ];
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
          "종이 인형을 누르면 조금씩 돌아가. 셋 다 발이 아래로 가게 세워 봐.",
          `토끼·새·여우 종이 인형을 눌러서 모두 똑바로(발이 아래로) 세워. 그러면 그림자 속 숫자가 ${[...shadowCode()].join(" · ")} 로 읽혀.`,
        ];
      return [
        "남쪽 표 파는 곳 팻말: 「서랍 번호는 그림자에게 물어보시오」.",
        f.lampOn
          ? "서쪽 스크린에 비친 그림자 속 숫자를 왼쪽부터 읽어서 표 파는 곳 서랍에 넣어."
          : "서쪽 종이 인형 몸통에 뚫린 숫자를 왼쪽부터 읽어 봐. 아래 램프를 켜면 그림자로 더 잘 보여. 그 숫자가 서랍 번호야.",
        `남쪽 표 파는 곳 서랍에 ${shadowCode()} ${josa(shadowCode(), "을/를").slice(-1)} 넣어.`,
      ];
    }
    if (!f.scriptTaken)
      return ["열린 서랍 안을 살펴봐.", "표 파는 곳 서랍 안에 종이 뭉치가 있어.", "남쪽 표 파는 곳을 다시 눌러서 대본을 꺼내."];
    if (!f.cabinetOpen)
      return [
        "동쪽 유리장 자물쇠는 「무대에 오르는 순서대로, 옷 색을」 원해. 순서는 어디서 알 수 있을까?",
        `남쪽 포스터에 나오는 순서(${CAST.map((c) => c.name).join(" → ")})가 있어. 각 인형의 옷 색은 동쪽 유리장에서 봐.`,
        `동쪽 유리장 색 자물쇠는 ${CAST.map((c) => colorName(c.wear)).join(" · ")} 이야.`,
      ];
    if (!f.curtainUp)
      return [
        "유리장에서 얻은 손잡이를 쓸 곳이 있어. 커튼이 닫힌 곳은?",
        "북쪽 무대 오른쪽 금빛 기둥의 '커튼 열기' 장치에 무대 손잡이를 끼워 돌려.",
        has("crank") ? "가방에서 무대 손잡이를 고르고 북쪽 '커튼 열기' 장치를 눌러." : "동쪽 유리장을 눌러 손잡이를 챙긴 뒤 북쪽 '커튼 열기' 장치에 써.",
      ];
    return [
      "커튼이 열렸어. 대본의 마지막 장면 설명을 천천히 읽어 봐.",
      SCRIPT.who,
      `북쪽 인형 자리 다이얼을 왼쪽 ${STAGE_ANSWER[0]} · 가운데 ${STAGE_ANSWER[1]} · 오른쪽 ${STAGE_ANSWER[2]} ${josa(STAGE_ANSWER[2], "으로/로").slice(STAGE_ANSWER[2].length)} 맞춰.`,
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

/** 손잡이로 막 올리기 */
function raiseCurtain(ctx: Ctx) {
  ctx.consume("crank");
  ctx.set("curtainUp");
  ctx.play("gear");
  ctx.effect("shake");
  ctx.say("끼릭끼릭… 손잡이를 돌리자 빨간 커튼이 양옆으로 천천히 걷혔다! 무대 위엔 달밤 배경과 '왼쪽 · 가운데 · 오른쪽' 표시가 있다.");
}
