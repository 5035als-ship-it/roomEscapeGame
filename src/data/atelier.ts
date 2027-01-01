import type { GameState, Room } from "../engine/types";
import { LETTERS, openLock } from "../engine/locks";
import { boards, bricks, defs, hg, moulding, tone, vg, wood } from "../engine/paint";
import { josa } from "../engine/josa";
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

/** 천을 덮어 둔 과일과 꽃 그림에 칠한 색 (모두 섞어서 만든 색) */
export let STILL_LIFE = stillThings("오렌지", "주황", "분홍", "회색");
function stillThings(fruit: string, fruitColor: string, rose: string, jug: string) {
  return [{ thing: fruit, color: fruitColor }, { thing: "장미", color: rose }, { thing: "물병", color: jug }];
}
/** 물감 보관함(버튼 자물쇠): 튜브 버튼들과 정답 = 과일과 꽃 그림 색을 만드는 데 든 튜브 */
export const CABINET_TUBES = ["빨강", "노랑", "파랑", "하양", "검정", "금색"];
const cabinetAnswer = () => CABINET_TUBES.filter((t) =>
  STILL_LIFE.some((s) => MIXES.some(([a, b, c]) => c === s.color && (a === t || b === t)))
); // 빨강·노랑·하양·검정

/** 동쪽 액자에 걸 그림 여섯 점. night = 밤 그림 */
const PICTURES = [
  { art: "I", title: "해바라기 들판", night: false, sky: "#9fd3f0", ground: "#d9b23a", orb: "#ffd84a" },
  { art: "II", title: "달빛 호수", night: true, sky: "#16244a", ground: "#2a3f6a", orb: "#f4ecc4" },
  { art: "III", title: "별 헤는 언덕", night: true, sky: "#1a1838", ground: "#2e3a2a", orb: "#f4ecc4" },
  { art: "IV", title: "정오의 시장", night: false, sky: "#a8dcf4", ground: "#c07a4a", orb: "#ffe066" },
  { art: "V", title: "등대가 지키는 바다", night: true, sky: "#101a34", ground: "#1c3450", orb: "#fff2a8" },
  { art: "VI", title: "아침 빵집", night: false, sky: "#f6c9a0", ground: "#a8744a", orb: "#ffb347" },
];
/** 조명 스위치(스위치 자물쇠): 밤 그림 액자 전등만 켠다 */
export const SWITCH_LABELS = ["I", "II", "III", "IV", "V", "VI"];
/** 액자 I~VI 에 차례로 걸린 그림 (번호는 자리에 붙어 있고 그림만 바뀐다) */
export let FRAMES = hang(SWITCH_LABELS);
function hang(arts: string[]) {
  return arts.map((art, i) => ({ n: SWITCH_LABELS[i], ...PICTURES.find((p) => p.art === art)! }));
}
export const switchAnswer = () => FRAMES.filter((f) => f.night).map((f) => f.n); // II·III·V

/** 얼굴 그림에 보랏빛을 비추면 나오는 거울 글씨 = 그림 도구 상자(알파벳 자물쇠) */
export let MIRROR_WORD = "VERSO";

/** 그림 도구 상자 속 물감 튜브 번호 */
export let TUBE_NO: Record<string, number> = { 빨강: 1, 노랑: 2, 파랑: 4 };
/** 남쪽 H의 그림 옷 색 (위에서부터). 이야기 그림에도 이 옷으로 나와서 바뀌지 않는다 */
export const SELF_PORTRAIT = [
  { part: "모자", color: "초록" },
  { part: "목도리", color: "주황" },
  { part: "외투", color: "보라" },
];
/** 그림 뒤 숨은 문의 3자리 다이얼 = 옷 색마다 섞은 두 튜브 번호의 합 */
const coatSums = () => SELF_PORTRAIT.map((p) => {
  const [a, b] = MIXES.find((m) => m[2] === p.color)!;
  return { color: p.color, a, b, sum: TUBE_NO[a] + TUBE_NO[b] };
});
const latchCode = () => coatSums().map((c) => c.sum).join(""); // "635"

/** 다시 할 때마다 넘어가는 답 묶음 (0 = 처음 답) */
const VERSIONS = [
  { still: STILL_LIFE, frames: FRAMES, word: MIRROR_WORD, tubes: TUBE_NO },
  { still: stillThings("자두", "보라", "분홍", "회색"), frames: hang(["II", "I", "IV", "III", "VI", "V"]), word: "SMILE", tubes: { 빨강: 3, 노랑: 1, 파랑: 4 } },
  { still: stillThings("오렌지", "주황", "분홍", "초록"), frames: hang(["I", "IV", "V", "II", "VI", "III"]), word: "LIGHT", tubes: { 빨강: 2, 노랑: 6, 파랑: 1 } },
];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;

const DEFS = `<defs>
  <linearGradient id="atWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8703f"/><stop offset="1" stop-color="#6e4222"/></linearGradient>
  <linearGradient id="atDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d4d2a"/><stop offset="1" stop-color="#4a2a15"/></linearGradient>
  <linearGradient id="atGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc8c"/><stop offset=".5" stop-color="#cf9f3f"/><stop offset="1" stop-color="#8f631f"/></linearGradient>
  <linearGradient id="atSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb0e8"/><stop offset="1" stop-color="#d2efff"/></linearGradient>
  <linearGradient id="atGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dcebf4"/><stop offset="1" stop-color="#93aebf"/></linearGradient>
  <linearGradient id="atBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe2" stop-opacity=".75"/><stop offset="1" stop-color="#fff2c0" stop-opacity="0"/></linearGradient>
  <radialGradient id="atGlow"><stop offset="0" stop-color="#fff0b0" stop-opacity=".85"/><stop offset="1" stop-color="#ffdf80" stop-opacity="0"/></radialGradient>
  <radialGradient id="atVig" cx=".5" cy=".4" r=".8"><stop offset=".6" stop-color="#3a2010" stop-opacity="0"/><stop offset="1" stop-color="#3a2010" stop-opacity=".42"/></radialGradient>
</defs>`;

const tag = (label: string) => `<g pointer-events="none"><rect x="10" y="34" width="${[...label].length * 13 + 22}" height="28" rx="14" fill="#2a180c" opacity=".74"/><text x="22" y="54" fill="#fff0d4" font-size="15">${label}</text></g>`;
const ground = (cx: number, cy: number, rx: number, ry = 8) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#2a1408" opacity=".32" pointer-events="none"/>`;
/** 바닥에 튄 물감 */
const splat = (x: number, y: number, c: string, k = 1) => `<g transform="translate(${x} ${y}) scale(${k} ${k * 0.42})" fill="${c}" opacity=".85"><path d="M-18 2Q-26 -10 -12 -14Q-6 -26 6 -16Q22 -22 20 -4Q30 8 14 12Q4 24 -6 14Q-20 18 -18 2Z"/><circle cx="32" cy="-12" r="4"/><circle cx="-30" cy="14" r="5"/><circle cx="26" cy="20" r="3"/></g>`;
/** 금테 액자 (안쪽 그림은 x,y,w,h) */
const goldFrame = (x: number, y: number, w: number, h: number, b = 10) => `<rect x="${x - b + 5}" y="${y - b + 7}" width="${w + b * 2}" height="${h + b * 2}" rx="3" fill="#2a1408" opacity=".3"/><rect x="${x - b}" y="${y - b}" width="${w + b * 2}" height="${h + b * 2}" rx="3" fill="url(#atGold)" stroke="#6a4414" stroke-width="2"/><path d="M${x - b + 3} ${y + h + b - 3}V${y - b + 3}H${x + w + b - 3}" fill="none" stroke="#fff2c0" stroke-width="2" opacity=".7"/><rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" fill="#6a4414"/>`;
/** 다리 셋 달린 그림 받침대 (윗꼭지 cx, top) */
const easelLegs = (cx: number, top: number, spread: number, rest: number) => `${ground(cx, 404, spread + 24)}
  <path d="M${cx} ${top + 30}L${cx + 10} 398" stroke="#4a2a15" stroke-width="10" stroke-linecap="round"/>
  ${[-1, 1].map((d) => `<path d="M${cx + d * 8} ${top}L${cx + d * spread} 404" stroke="#4a2a15" stroke-width="13" stroke-linecap="round"/><path d="M${cx + d * 8} ${top}L${cx + d * spread} 404" stroke="#b57c48" stroke-width="8" stroke-linecap="round"/>`).join("")}
  <rect x="${cx - 12}" y="${top - 8}" width="24" height="18" rx="4" fill="url(#atWood)" stroke="#4a2a15" stroke-width="2"/>
  <rect x="${cx - spread - 8}" y="${rest}" width="${spread * 2 + 16}" height="12" rx="3" fill="url(#atWood)" stroke="#4a2a15" stroke-width="2"/>`;

function wall(label: string, inner: string, s: GameState) {
  const lit = !!s.flags.lightsOn;
  const TEAL = "#4b9390";
  const slats = Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" y="337" width="40" height="54" fill="${hg(tone(TEAL, 0.2), tone(TEAL, i % 3 ? 0 : 0.07), tone(TEAL, -0.16))}"/><path d="M${i * 40} 337V391" stroke="${tone(TEAL, -0.62)}" stroke-width="2.2"/>`).join("");
  return svg(`${DEFS}
    <rect width="800" height="334" fill="${bricks("atBrick", 480, 6, 27, 6, ["#f6e6c8", "#efdcba", "#f3e1c0", "#ead4ae", "#f8ebd2"], "#d3b88c", 12)}"/><rect width="800" height="334" fill="${vg("#fffdf2", "#a86a2c")}" opacity="${lit ? 0.1 : 0.16}"/>
    ${slats}<rect y="338" width="800" height="7" fill="#000" opacity=".16"/>${wood(-4, 325, 808, 14, "#b0733f", { r: 0, gloss: 0.5 })}
    ${moulding(0, 24, "#a8683a")}${wood(-4, 388, 808, 15, "#94592f", { r: 0, gloss: 0.4 })}
    ${boards(402, "#bd8250", 17)}
    ${splat(112, 446, "#d0443c", 0.9)}${splat(300, 478, "#3b6fd1", 1.1)}${splat(536, 440, "#e9c845", 0.8)}${splat(700, 474, "#3f9e5a", 1)}${splat(424, 456, "#e8893a", 0.6)}
    ${inner}
    <rect width="800" height="500" fill="url(#atVig)" pointer-events="none"/>${tag(label)}`);
}

/** 액자 속 작은 풍경화 */
export function miniPainting(f: (typeof FRAMES)[number], x: number, y: number, w: number, h: number) {
  const P = (px: number, py: number) => `${x + w * px} ${y + h * py}`;
  const stars = f.night
    ? Array.from({ length: 11 }, (_, i) => `<circle cx="${x + w * (0.04 + ((i * 37) % 60) / 100)}" cy="${y + h * (0.08 + ((i * 23) % 38) / 100)}" r="${Math.max(0.8, w / (i % 3 ? 110 : 70))}" fill="#fff8d0"/>`).join("")
    : `<path d="M${P(0.1, 0.22)}q${w * 0.04} ${-h * 0.1} ${w * 0.1} ${-h * 0.03}q${w * 0.1} ${-h * 0.06} ${w * 0.14} ${h * 0.05}Z" fill="#fff" opacity=".8"/>`;
  const orb = f.night
    ? `<circle cx="${x + w * 0.76}" cy="${y + h * 0.25}" r="${w * 0.15}" fill="${f.orb}" opacity=".14"/><path d="M${P(0.79, 0.11)}a${w * 0.1} ${w * 0.1} 0 1 0 ${w * 0.055} ${h * 0.21}a${w * 0.085} ${w * 0.085} 0 0 1 ${-w * 0.055} ${-h * 0.21}Z" fill="${f.orb}"/>`
    : `<circle cx="${x + w * 0.76}" cy="${y + h * 0.25}" r="${w * 0.16}" fill="${f.orb}" opacity=".3"/><circle cx="${x + w * 0.76}" cy="${y + h * 0.25}" r="${w * 0.1}" fill="${f.orb}"/>`;
  const ink = `stroke="#2a1812" stroke-opacity=".5" stroke-width="${w / 110}"`;
  const extra: Record<string, string> = {
    I: `<path d="M${P(0, 0.68)}Q${P(0.3, 0.5)} ${P(0.6, 0.64)}T${P(1, 0.6)}V${y + h}H${x}Z" fill="#8aa83e"/>` + [0.14, 0.38, 0.62, 0.86].map((px, i) => { const cx = x + w * px; const cy = y + h * (i % 2 ? 0.66 : 0.6); return `<path d="M${cx} ${cy}V${y + h}" stroke="#3f7a35" stroke-width="${w * 0.025}"/>${Array.from({ length: 8 }, (_, k) => `<ellipse cx="${cx}" cy="${cy - w * 0.075}" rx="${w * 0.026}" ry="${w * 0.045}" fill="#ffc62e" ${ink} transform="rotate(${k * 45} ${cx} ${cy})"/>`).join("")}<circle cx="${cx}" cy="${cy}" r="${w * 0.045}" fill="#6a3a14"/>`; }).join(""),
    II: `<path d="M${P(0, 0.66)}L${P(0.18, 0.42)}L${P(0.34, 0.6)}L${P(0.5, 0.46)}L${P(0.74, 0.66)}Z" fill="#101a38"/><rect x="${x}" y="${y + h * 0.64}" width="${w}" height="${h * 0.36}" fill="#2c4a86"/>${[0.7, 0.78, 0.86, 0.94].map((py, i) => `<ellipse cx="${x + w * 0.77}" cy="${y + h * py}" rx="${w * (0.05 + i * 0.03)}" ry="${h * 0.014}" fill="#f4ecc4" opacity=".8"/>`).join("")}<path d="M${P(0.22, 0.78)}h${w * 0.24}l${-w * 0.04} ${h * 0.08}h${-w * 0.16}Z" fill="#7a4a2a" ${ink}/><path d="M${P(0.34, 0.77)}V${y + h * 0.5}l${w * 0.11} ${h * 0.23}Z" fill="#efe6d0"/>`,
    III: `<path d="M${P(0, 0.8)}Q${P(0.4, 0.4)} ${P(1, 0.74)}V${y + h}H${x}Z" fill="#33503c"/><path d="M${P(0, 0.9)}Q${P(0.6, 0.7)} ${P(1, 0.92)}V${y + h}H${x}Z" fill="#24392c"/><path d="M${P(0.36, 0.62)}v${-h * 0.2}" stroke="#1a120c" stroke-width="${w * 0.025}"/><circle cx="${x + w * 0.36}" cy="${y + h * 0.38}" r="${w * 0.085}" fill="#1f3a2a"/><circle cx="${x + w * 0.54}" cy="${y + h * 0.54}" r="${w * 0.026}" fill="#e8b896"/><path d="M${P(0.51, 0.66)}l${w * 0.03} ${-h * 0.08}l${w * 0.04} ${h * 0.09}Z" fill="#c04a3a"/>`,
    IV: [0, 1, 2].map((i) => { const bx = x + w * (0.06 + i * 0.31); const c = ["#d0443c", "#3f9e5a", "#3b6fd1"][i]; return `<rect x="${bx + w * 0.02}" y="${y + h * 0.56}" width="${w * 0.23}" height="${h * 0.3}" fill="#8a5a36" ${ink}/>${[0, 1, 2, 3].map((k) => `<path d="M${bx + w * 0.0675 * k} ${y + h * 0.42}h${w * 0.0675}v${h * 0.12}a${w * 0.034} ${w * 0.03} 0 0 1 ${-w * 0.0675} 0Z" fill="${k % 2 ? "#fff6e4" : c}" ${ink}/>`).join("")}${[0.06, 0.13, 0.2].map((d) => `<circle cx="${bx + w * d}" cy="${y + h * 0.68}" r="${w * 0.028}" fill="${["#f0b030", "#e0503a", "#7ab040"][(i + Math.round(d * 10)) % 3]}"/>`).join("")}`; }).join(""),
    V: `<rect x="${x}" y="${y + h * 0.66}" width="${w}" height="${h * 0.34}" fill="#1f3f6a"/>${[0.74, 0.84, 0.94].map((py) => `<path d="M${P(0.3, py)}q${w * 0.05} ${-h * 0.04} ${w * 0.1} 0t${w * 0.1} 0t${w * 0.1} 0t${w * 0.1} 0" stroke="#8ab0d8" stroke-width="${w / 80}" fill="none" opacity=".7"/>`).join("")}<path d="M${P(0.22, 0.34)}L${P(0.66, 0.2)}V${y + h * 0.5}Z" fill="#fff2a8" opacity=".5"/><path d="M${P(0, 0.82)}Q${P(0.18, 0.6)} ${P(0.42, 0.8)}V${y + h}H${x}Z" fill="#3a2f2a"/><path d="M${P(0.14, 0.72)}L${P(0.17, 0.38)}h${w * 0.1}l${w * 0.03} ${h * 0.34}Z" fill="#f4ecdc" ${ink}/><path d="M${P(0.162, 0.46)}h${w * 0.116}l${w * 0.008} ${h * 0.09}h${-w * 0.132}Z" fill="#c83a32"/><rect x="${x + w * 0.175}" y="${y + h * 0.29}" width="${w * 0.09}" height="${h * 0.09}" fill="#ffe680" ${ink}/><path d="M${P(0.15, 0.29)}h${w * 0.14}l${-w * 0.07} ${-h * 0.1}Z" fill="#c83a32"/>`,
    VI: `<rect x="${x + w * 0.16}" y="${y + h * 0.42}" width="${w * 0.5}" height="${h * 0.42}" fill="#f4dcb4" ${ink}/><path d="M${P(0.1, 0.44)}L${P(0.41, 0.2)}L${P(0.72, 0.44)}Z" fill="#b04a30" ${ink}/><rect x="${x + w * 0.2}" y="${y + h * 0.54}" width="${w * 0.22}" height="${h * 0.16}" fill="#8ac4e0" ${ink}/>${[0.24, 0.31, 0.38].map((d) => `<ellipse cx="${x + w * d}" cy="${y + h * 0.67}" rx="${w * 0.032}" ry="${h * 0.03}" fill="#c07a34"/>`).join("")}<rect x="${x + w * 0.5}" y="${y + h * 0.56}" width="${w * 0.1}" height="${h * 0.28}" fill="#7a4a2a"/><path d="M${P(0.56, 0.24)}v${-h * 0.1}q${w * 0.06} ${-h * 0.06} 0 ${-h * 0.1}" stroke="#fff" stroke-width="${w / 40}" fill="none" opacity=".8"/>`,
  };
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f.sky}"/><rect x="${x}" y="${y + h * 0.4}" width="${w}" height="${h * 0.28}" fill="#fff" opacity="${f.night ? 0.06 : 0.25}"/>${stars}${orb}
    <rect x="${x}" y="${y + h * 0.66}" width="${w}" height="${h * 0.34}" fill="${f.ground}"/>${extra[f.art]}`;
}

/** 그림 받침대 위 그리다 만 얼굴 그림 (하나의 얼굴 반쪽) */
export function guestPortrait(x: number, y: number, w: number, h: number, uv: boolean) {
  const cx = x + w / 2;
  const cy = y + h * 0.4;
  const r = w * 0.25;
  const c = (a: string, b: string) => (uv ? b : a);
  const at = (dx: number, dy: number) => `${cx + r * dx} ${cy + r * dy}`;
  const pencil = `fill="none" stroke="${c("#7a6a5a", "#7a6ab0")}" stroke-width="${w * 0.012}" stroke-dasharray="${w * 0.03} ${w * 0.016}" stroke-linecap="round"`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c("#faf3e2", "#1a1238")}"/>
    <path d="M${x} ${y}H${cx}V${y + h}H${x}Z" fill="${c("#a9cbd0", "#241a4a")}" opacity=".75"/>${[0.1, 0.26, 0.42, 0.58].map((p, i) => `<path d="M${x + w * 0.03} ${y + h * p}Q${x + w * 0.25} ${y + h * (p - 0.06)} ${x + w * (0.44 + (i % 2) * 0.05)} ${y + h * p}" stroke="${c("#d8ecea", "#3a2c6a")}" stroke-width="${h * 0.035}" fill="none" opacity=".6" stroke-linecap="round"/>`).join("")}
    <path d="M${x + w * 0.06} ${y + h}Q${at(-1.5, 1.75)} ${at(-0.35, 1.5)}H${cx}V${y + h}Z" fill="${c("#4a6a9a", "#2c2258")}"/><path d="M${cx} ${cy + r * 1.5}H${cx + r * 0.35}Q${at(1.5, 1.75)} ${x + w * 0.94} ${y + h}" ${pencil}/>
    <path d="M${at(-0.35, 0.95)}V${cy + r * 1.55}Q${at(-0.1, 1.75)} ${at(0, 1.75)}V${cy + r}Z" fill="${c("#d99a78", "#35265a")}"/>
    <circle cx="${cx - r * 1.42}" cy="${cy - r * 0.5}" r="${r * 0.46}" fill="${c("#5a3620", "#2c2050")}"/><circle cx="${cx - r * 1.5}" cy="${cy - r * 0.6}" r="${r * 0.3}" fill="${c("#6e4428", "#352660")}"/><circle cx="${cx - r * 1.06}" cy="${cy - r * 0.42}" r="${r * 0.12}" fill="${c("#e9c845", "#6a5a9a")}"/><circle cx="${cx + r * 1.42}" cy="${cy - r * 0.5}" r="${r * 0.46}" ${pencil}/>
    <path d="M${at(0, -1.3)}Q${at(-1.3, -1.5)} ${at(-1.16, 0.25)}L${at(-0.9, 0.5)}L${at(0, 0)}Z" fill="${c("#5a3620", "#2c2050")}"/>
    <path d="M${at(0, -1)}Q${at(-1, -1)} ${at(-0.98, 0.05)}Q${at(-0.92, 1.1)} ${at(0, 1.28)}Z" fill="${c("#f0c09c", "#43326e")}"/>
    <path d="M${at(-0.98, 0.1)}Q${at(-0.86, 1.02)} ${at(0, 1.28)}V${cy + r * 1.1}Q${at(-0.7, 0.9)} ${at(-0.98, 0.1)}Z" fill="#8a4a30" opacity=".25"/>
    <path d="M${at(0, -1.3)}Q${at(-1.1, -1.45)} ${at(-1.05, -0.1)}Q${at(-0.75, -0.75)} ${at(0, -0.8)}Z" fill="${c("#6e4428", "#352660")}"/><path d="M${at(-0.85, -0.75)}Q${at(-0.5, -1.15)} ${at(-0.1, -1.1)}" stroke="#fff" stroke-opacity=".25" stroke-width="${w * 0.015}" fill="none"/>
    <path d="M${at(-0.7, -0.32)}Q${at(-0.45, -0.48)} ${at(-0.22, -0.34)}" stroke="${c("#5a3620", "#6a5a9a")}" stroke-width="${w * 0.02}" fill="none" stroke-linecap="round"/>
    <ellipse cx="${cx - r * 0.45}" cy="${cy}" rx="${r * 0.2}" ry="${r * 0.15}" fill="${c("#fff", "#6a5a9a")}"/><circle cx="${cx - r * 0.43}" cy="${cy}" r="${r * 0.12}" fill="${c("#3a2416", "#1a1238")}"/><circle cx="${cx - r * 0.39}" cy="${cy - r * 0.05}" r="${r * 0.04}" fill="#fff"/>
    <ellipse cx="${cx - r * 0.6}" cy="${cy + r * 0.45}" rx="${r * 0.2}" ry="${r * 0.12}" fill="#e8806a" opacity="${uv ? 0.15 : 0.45}"/>
    <path d="M${at(-0.05, 0.1)}Q${at(-0.2, 0.42)} ${at(0, 0.45)}" stroke="${c("#b8765a", "#6a5a9a")}" stroke-width="${w * 0.014}" fill="none"/><path d="M${at(-0.4, 0.72)}Q${at(-0.2, 0.88)} ${at(0, 0.86)}" stroke="${c("#a8443a", "#7a5a9a")}" stroke-width="${w * 0.022}" fill="none" stroke-linecap="round"/>
    <path d="M${cx} ${cy - r * 1.3}Q${at(1.3, -1.5)} ${at(1.12, 0.3)}M${at(0, -0.8)}Q${at(0.75, -0.75)} ${at(1, -0.05)}Q${at(0.92, 1.1)} ${at(0, 1.28)}M${at(0.22, -0.34)}Q${at(0.45, -0.48)} ${at(0.7, -0.32)}M${at(0.25, 0)}a${r * 0.2} ${r * 0.14} 0 1 0 ${r * 0.4} 0a${r * 0.2} ${r * 0.14} 0 1 0 ${-r * 0.4} 0M${at(0, 0.86)}Q${at(0.2, 0.88)} ${at(0.4, 0.72)}" ${pencil}/>
    ${uv ? `<text x="${cx}" y="${y + h * 0.93}" font-size="${w * 0.2}" font-weight="bold" font-family="serif" text-anchor="middle" fill="#9fffd0" transform="translate(${2 * cx} 0) scale(-1 1)">${MIRROR_WORD}</text>` : ""}`;
}

/** 남쪽 벽 H의 그림 (얼굴은 그림자) */
export function selfPortrait(x: number, y: number, w: number, h: number) {
  const [hat, scarf, coat] = SELF_PORTRAIT.map((p) => PAINT[p.color]);
  const X = (p: number) => x + w * p;
  const Y = (p: number) => y + h * p;
  const ink = `stroke="#1a100a" stroke-width="${w * 0.014}" stroke-linejoin="round"`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#4a3a2c"/><ellipse cx="${X(0.5)}" cy="${Y(0.36)}" rx="${w * 0.46}" ry="${h * 0.34}" fill="#8a6a44" opacity=".55"/><ellipse cx="${X(0.5)}" cy="${Y(0.34)}" rx="${w * 0.34}" ry="${h * 0.24}" fill="#b08a58" opacity=".4"/>
    <path d="M${X(0.02)} ${Y(1)}L${X(0.1)} ${Y(0.64)}Q${X(0.16)} ${Y(0.55)} ${X(0.36)} ${Y(0.52)}H${X(0.64)}Q${X(0.84)} ${Y(0.55)} ${X(0.9)} ${Y(0.64)}L${X(0.98)} ${Y(1)}Z" fill="${coat}" ${ink}/>
    <path d="M${X(0.5)} ${Y(0.6)}V${Y(1)}M${X(0.22)} ${Y(0.72)}L${X(0.2)} ${Y(1)}M${X(0.78)} ${Y(0.72)}L${X(0.8)} ${Y(1)}" stroke="#000" stroke-opacity=".35" stroke-width="${w * 0.016}" fill="none"/><path d="M${X(0.36)} ${Y(0.53)}L${X(0.28)} ${Y(0.68)}L${X(0.5)} ${Y(0.84)}L${X(0.72)} ${Y(0.68)}L${X(0.64)} ${Y(0.53)}Z" fill="#000" opacity=".16"/><path d="M${X(0.13)} ${Y(0.64)}Q${X(0.18)} ${Y(0.58)} ${X(0.32)} ${Y(0.55)}" stroke="#fff" stroke-opacity=".4" stroke-width="${w * 0.02}" fill="none"/>
    ${[0.86, 0.94].map((p) => `<circle cx="${X(0.56)}" cy="${Y(p)}" r="${w * 0.022}" fill="#f3d782" stroke="#1a100a" stroke-width="1"/>`).join("")}
    <path d="M${X(0.34)} ${Y(0.36)}Q${X(0.32)} ${Y(0.24)} ${X(0.5)} ${Y(0.2)}Q${X(0.68)} ${Y(0.24)} ${X(0.66)} ${Y(0.36)}Q${X(0.64)} ${Y(0.48)} ${X(0.5)} ${Y(0.5)}Q${X(0.36)} ${Y(0.48)} ${X(0.34)} ${Y(0.36)}Z" fill="#1c130d" ${ink}/><path d="M${X(0.41)} ${Y(0.335)}h${w * 0.05}M${X(0.54)} ${Y(0.335)}h${w * 0.05}" stroke="#f3d782" stroke-opacity=".75" stroke-width="${w * 0.018}" stroke-linecap="round"/>
    <path d="M${X(0.55)} ${Y(0.52)}L${X(0.53)} ${Y(0.76)}H${X(0.68)}L${X(0.67)} ${Y(0.52)}Z" fill="${scarf}" ${ink}/>${[0.545, 0.58, 0.615, 0.65].map((p) => `<path d="M${X(p)} ${Y(0.76)}v${h * 0.022}" stroke="${scarf}" stroke-width="${w * 0.018}"/>`).join("")}<path d="M${X(0.535)} ${Y(0.68)}H${X(0.675)}" stroke="#000" stroke-opacity=".25" stroke-width="${h * 0.014}"/>
    <path d="M${X(0.3)} ${Y(0.48)}Q${X(0.5)} ${Y(0.54)} ${X(0.7)} ${Y(0.48)}Q${X(0.76)} ${Y(0.53)} ${X(0.69)} ${Y(0.56)}Q${X(0.5)} ${Y(0.62)} ${X(0.31)} ${Y(0.56)}Q${X(0.24)} ${Y(0.53)} ${X(0.3)} ${Y(0.48)}Z" fill="${scarf}" ${ink}/><path d="M${X(0.33)} ${Y(0.51)}Q${X(0.5)} ${Y(0.565)} ${X(0.66)} ${Y(0.515)}" stroke="#fff" stroke-opacity=".4" stroke-width="${w * 0.016}" fill="none"/>
    <path d="M${X(0.33)} ${Y(0.22)}L${X(0.31)} ${Y(0.06)}Q${X(0.5)} ${Y(0.03)} ${X(0.69)} ${Y(0.06)}L${X(0.67)} ${Y(0.22)}Z" fill="${hat}" ${ink}/><path d="M${X(0.33)} ${Y(0.19)}Q${X(0.5)} ${Y(0.215)} ${X(0.67)} ${Y(0.19)}" stroke="#000" stroke-opacity=".4" stroke-width="${h * 0.025}" fill="none"/><path d="M${X(0.37)} ${Y(0.07)}L${X(0.385)} ${Y(0.165)}" stroke="#fff" stroke-opacity=".4" stroke-width="${w * 0.025}" stroke-linecap="round"/>
    <path d="M${X(0.2)} ${Y(0.225)}Q${X(0.5)} ${Y(0.175)} ${X(0.8)} ${Y(0.225)}Q${X(0.82)} ${Y(0.26)} ${X(0.5)} ${Y(0.268)}Q${X(0.18)} ${Y(0.26)} ${X(0.2)} ${Y(0.225)}Z" fill="${hat}" ${ink}/>`;
}

/** 과일과 꽃 그림 (처음엔 주황 오렌지, 분홍 장미, 회색 물병). 물감 색은 이 셋뿐이어야 한다 */
export function stillLife(x: number, y: number, w: number, h: number) {
  const [fruit, petal, jug] = STILL_LIFE.map((t) => PAINT[t.color]);
  const plum = STILL_LIFE[0].thing === "자두";
  const X = (p: number) => x + w * p;
  const Y = (p: number) => y + h * p;
  const orange = (px: number, py: number) => `<ellipse cx="${X(px)}" cy="${Y(py) + w * 0.1}" rx="${w * 0.12}" ry="${w * 0.025}" fill="#000" opacity=".14"/><circle cx="${X(px)}" cy="${Y(py)}" r="${w * 0.11}" fill="${fruit}"/><path d="M${X(px) - w * 0.1} ${Y(py) + w * 0.04}A${w * 0.11} ${w * 0.11} 0 0 0 ${X(px) + w * 0.1} ${Y(py) + w * 0.04}Q${X(px)} ${Y(py) + w * 0.1} ${X(px) - w * 0.1} ${Y(py) + w * 0.04}Z" fill="#000" opacity=".16"/><ellipse cx="${X(px) - w * 0.04}" cy="${Y(py) - w * 0.045}" rx="${w * 0.032}" ry="${w * 0.02}" fill="#fff" opacity=".55"/>${plum ? `<path d="M${X(px)} ${Y(py) - w * 0.1}Q${X(px) + w * 0.05} ${Y(py)} ${X(px) + w * 0.01} ${Y(py) + w * 0.1}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="${w * 0.01}"/><path d="M${X(px)} ${Y(py) - w * 0.1}q${w * 0.005} ${-w * 0.035} ${w * 0.03} ${-w * 0.045}" fill="none" stroke="#6a5a4a" stroke-width="${w * 0.014}" stroke-linecap="round"/>` : `<circle cx="${X(px) + w * 0.01}" cy="${Y(py) - w * 0.085}" r="${w * 0.012}" fill="#000" opacity=".4"/>`}`;
  const rose = (px: number, py: number, k = 1) => { const r = w * 0.085 * k; const cx = X(px); const cy = Y(py); return `${Array.from({ length: 5 }, (_, i) => `<circle cx="${cx + Math.cos(i * 1.257 - 1.57) * r * 0.62}" cy="${cy + Math.sin(i * 1.257 - 1.57) * r * 0.62}" r="${r * 0.62}" fill="${petal}" stroke="#000" stroke-opacity=".18" stroke-width="${w * 0.005}"/>`).join("")}<circle cx="${cx}" cy="${cy}" r="${r * 0.52}" fill="${petal}"/><path d="M${cx - r * 0.3} ${cy}a${r * 0.3} ${r * 0.3} 0 1 1 ${r * 0.45} ${r * 0.22}a${r * 0.2} ${r * 0.2} 0 0 1 ${-r * 0.2} ${-r * 0.3}" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="${w * 0.01}"/>`; };
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4ecd8"/><path d="M${x} ${Y(0.74)}H${x + w}" stroke="#b8ad98" stroke-width="1.5"/>${[0.8, 0.88, 0.95].map((p) => `<path d="M${X(0.05)} ${Y(p)}H${X(0.95)}" stroke="#cfc4ac" stroke-width="1" stroke-dasharray="${w * 0.08} ${w * 0.05}"/>`).join("")}
    ${[[0.5, 0.2], [0.62, 0.12], [0.75, 0.1], [0.88, 0.17], [0.69, 0.24]].map(([a, b]) => `<path d="M${X(0.7)} ${Y(0.42)}Q${X((0.7 + a) / 2)} ${Y(0.3)} ${X(a)} ${Y(b)}" stroke="#6a5a4a" stroke-width="${w * 0.012}" fill="none"/>`).join("")}
    <ellipse cx="${X(0.72)}" cy="${Y(0.86)}" rx="${w * 0.2}" ry="${h * 0.02}" fill="#000" opacity=".14"/>
    <path d="M${X(0.63)} ${Y(0.38)}H${X(0.77)}L${X(0.755)} ${Y(0.47)}Q${X(0.9)} ${Y(0.55)} ${X(0.87)} ${Y(0.7)}Q${X(0.85)} ${Y(0.83)} ${X(0.78)} ${Y(0.86)}H${X(0.62)}Q${X(0.55)} ${Y(0.83)} ${X(0.53)} ${Y(0.7)}Q${X(0.5)} ${Y(0.55)} ${X(0.645)} ${Y(0.47)}Z" fill="${jug}"/><path d="M${X(0.78)} ${Y(0.5)}Q${X(0.88)} ${Y(0.58)} ${X(0.85)} ${Y(0.7)}Q${X(0.83)} ${Y(0.82)} ${X(0.77)} ${Y(0.86)}Q${X(0.8)} ${Y(0.66)} ${X(0.78)} ${Y(0.5)}Z" fill="#000" opacity=".2"/><path d="M${X(0.6)} ${Y(0.55)}Q${X(0.555)} ${Y(0.64)} ${X(0.585)} ${Y(0.76)}" stroke="#fff" stroke-width="${w * 0.025}" opacity=".6" fill="none" stroke-linecap="round"/><ellipse cx="${X(0.7)}" cy="${Y(0.38)}" rx="${w * 0.075}" ry="${h * 0.012}" fill="#000" opacity=".4"/>
    ${rose(0.5, 0.2)}${rose(0.88, 0.17, 0.9)}${rose(0.62, 0.11)}${rose(0.76, 0.09, 1.05)}${rose(0.69, 0.24, 1.15)}
    ${orange(0.17, 0.79)}${orange(0.39, 0.81)}${orange(0.28, 0.67)}`;
}

/** 물감 튜브 */
function tube(x: number, y: number, color: string, label = "") {
  return `<g transform="translate(${x} ${y})">
    <path d="M1 0H17L19 40Q9 44 -1 40Z" fill="#f2efe8" stroke="#4a4640" stroke-width="1.5"/><path d="M0.6 10H17.5L18.4 30H-0.3Z" fill="${color}"/><path d="M3 3V38" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M-1 38H19V43H-1Z" fill="#b8b4ac" stroke="#4a4640"/>
    <rect x="4" y="-9" width="10" height="10" rx="2" fill="#3a3630"/>
    ${label ? `<text x="9" y="60" font-size="13" text-anchor="middle" fill="#f6e7cc">${label}</text>` : ""}</g>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  const plant = `<g pointer-events="none"><path d="M96 25V92" stroke="#6a4a2a" stroke-width="2"/><path d="M70 92H122L114 126H78Z" fill="#c8643c" stroke="#5a2814" stroke-width="2"/><rect x="66" y="88" width="60" height="10" rx="3" fill="#dd7a4c" stroke="#5a2814" stroke-width="2"/>${[[-34, 40, -20], [-22, 62, 8], [0, 78, 0], [20, 58, -6], [34, 36, 18]].map(([dx, dy, r]) => `<path d="M96 92Q${96 + dx * 1.3} ${92 + dy * 0.2} ${96 + dx} ${92 + dy}" stroke="#3a7a42" stroke-width="4" fill="none"/><ellipse cx="${96 + dx}" cy="${94 + dy}" rx="8" ry="14" fill="#56a05a" stroke="#2f6236" stroke-width="1.5" transform="rotate(${r} ${96 + dx} ${94 + dy})"/>`).join("")}${[-26, -10, 8, 24].map((dx) => `<ellipse cx="${96 + dx}" cy="82" rx="9" ry="15" fill="#4a9450" stroke="#2f6236" stroke-width="1.5" transform="rotate(${dx * 1.6} ${96 + dx} 88)"/>`).join("")}</g>`;
  const pots = `<g pointer-events="none"><rect x="28" y="262" width="126" height="9" rx="2" fill="url(#atWood)" stroke="#4a2a15" stroke-width="1.5"/><path d="M44 271v14l12 -14M138 271v14l-12 -14" stroke="#4a2a15" stroke-width="3" fill="none"/>${["#e8893a", "#8a55c9", "#3b6fd1", "#f0a0b8"].map((c, i) => `<rect x="${36 + i * 29}" y="234" width="22" height="28" rx="3" fill="#e8eef0" stroke="#5a6a70" stroke-width="1.5"/><rect x="${37.5 + i * 29}" y="244" width="19" height="16" rx="2" fill="${c}"/><rect x="${34 + i * 29}" y="229" width="26" height="7" rx="2" fill="#8a5a36" stroke="#4a2a15"/>`).join("")}</g>`;
  return wall("북쪽 · 지붕 창과 그림 받침대", `
    ${plant}${pots}
    <g data-hotspot="skylight">
      <path d="M276 22H724L700 162H300Z" fill="url(#atDark)" stroke="#3a2010" stroke-width="2"/><path d="M290 32H710L690 152H310Z" fill="url(#atSky)"/>
      <path d="M330 84q4 -18 24 -14q10 -18 30 -6q20 -4 18 16q-2 8 -14 8H342q-12 0 -12 -4Z" fill="#fff" opacity=".92"/><path d="M560 124q4 -14 20 -10q10 -14 26 -4q16 -2 14 12q-2 6 -12 6h-38q-10 0 -10 -4Z" fill="#fff" opacity=".85"/><path d="M600 56q8 -8 14 0q6 -8 14 0" stroke="#3a5a78" stroke-width="2.5" fill="none"/>
      ${[[395, 403], [500, 500], [605, 597]].map(([a, b]) => `<path d="M${a} 30L${b} 154" stroke="#4a2a15" stroke-width="10"/><path d="M${a - 2} 30L${b - 2} 154" stroke="#a8703f" stroke-width="3"/>`).join("")}<path d="M298 90H702" stroke="#4a2a15" stroke-width="9"/><path d="M298 88H702" stroke="#a8703f" stroke-width="3"/>
      <path d="M292 152H708L712 166H288Z" fill="url(#atWood)" stroke="#3a2010" stroke-width="2"/>
    </g>
    <path d="M310 164H690L770 420H180Z" fill="url(#atBeam)" opacity=".55" pointer-events="none"/>
    <g data-hotspot="easel">
      ${easelLegs(330, 182, 82, 352)}
      <rect x="254" y="200" width="152" height="152" fill="#2a1408" opacity=".3"/><rect x="250" y="194" width="160" height="158" rx="2" fill="#efe4cc" stroke="#6a4a2a" stroke-width="3"/>
      ${guestPortrait(257, 201, 146, 144, !!f.uvRevealed)}
      <rect x="314" y="186" width="32" height="14" rx="3" fill="url(#atWood)" stroke="#4a2a15" stroke-width="2"/>
    </g>
    <g data-hotspot="stool">
      ${ground(186, 440, 48)}
      <path d="M160 384L148 438M212 384L224 438M186 386V444" stroke="#4a2a15" stroke-width="10" stroke-linecap="round"/><path d="M160 384L148 438M212 384L224 438M186 386V444" stroke="#a8703f" stroke-width="5" stroke-linecap="round"/><path d="M154 416H218" stroke="#7d4d2a" stroke-width="5"/>
      <ellipse cx="186" cy="382" rx="42" ry="13" fill="#6e4222" stroke="#3a2010" stroke-width="2"/><ellipse cx="186" cy="376" rx="42" ry="13" fill="#b84a3a" stroke="#5a1a12" stroke-width="2"/><ellipse cx="178" cy="373" rx="24" ry="5" fill="#fff" opacity=".2"/><path d="M196 376q10 -6 16 0q-4 6 -16 0Z" fill="#3b6fd1"/>
    </g>
    ${ground(612, 406, 160)}
    <path d="M486 310H502L498 404H484ZM730 310H746L748 404H734Z" fill="url(#atDark)" stroke="#3a2010" stroke-width="2"/>
    <rect x="482" y="302" width="268" height="44" fill="url(#atWood)" stroke="#3a2010" stroke-width="2"/>${[494, 622].map((x) => `<rect x="${x}" y="312" width="116" height="26" rx="3" fill="#8a5a34" stroke="#4a2a15" stroke-width="2"/><circle cx="${x + 58}" cy="325" r="5" fill="url(#atGold)" stroke="#5a3a10"/>`).join("")}
    <rect x="470" y="290" width="292" height="15" rx="3" fill="#c08850" stroke="#3a2010" stroke-width="2"/><path d="M474 293H758" stroke="#f0c490" stroke-width="2" opacity=".7"/>
    <g data-hotspot="palette">
      <path d="M484 282Q478 248 524 240Q586 230 598 262Q602 280 576 278Q562 276 560 286Q556 298 526 296Q490 296 484 282Z" fill="#d8a468" stroke="#5a351c" stroke-width="2.5"/><path d="M490 278Q488 252 526 246Q570 240 586 254" stroke="#fff" stroke-width="2.5" opacity=".4" fill="none"/><ellipse cx="508" cy="280" rx="8" ry="6" fill="#8a5a34" stroke="#5a351c" stroke-width="2"/>
      ${[["#d0443c", 504, 260], ["#e9c845", 524, 253], ["#3b6fd1", 546, 250], ["#f4f1e8", 568, 253], ["#e8893a", 534, 272], ["#3f9e5a", 554, 268]].map(([c, x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${i > 3 ? 7 : 9}" ry="${i > 3 ? 5 : 6.5}" fill="${c}" stroke="#3a2010" stroke-opacity=".35"/><ellipse cx="${(x as number) - 2}" cy="${(y as number) - 2}" rx="3" ry="1.5" fill="#fff" opacity=".6"/>`).join("")}
    </g>
    <g data-hotspot="brushJar">
      ${[[-15, "#d0443c", 186], [-7, "#e9c845", 174], [2, "#3b6fd1", 180], [10, "#3f9e5a", 190]].map(([dx, c, y]) => { const bx = 636 + (dx as number) * 1.7; return `<path d="M${636 + (dx as number) / 2} 250L${bx} ${(y as number) + 14}" stroke="#4a2a15" stroke-width="6"/><path d="M${636 + (dx as number) / 2} 250L${bx} ${(y as number) + 14}" stroke="#d09a58" stroke-width="3"/><path d="M${bx - 4} ${(y as number) + 16}Q${bx - 6} ${y} ${bx} ${(y as number) - 8}Q${bx + 6} ${y} ${bx + 4} ${(y as number) + 16}Z" fill="${c}" stroke="#2a1408" stroke-width="1.5"/>`; }).join("")}
      ${f.knifeTaken ? "" : `<circle cx="668" cy="198" r="26" fill="url(#atGlow)"/><path d="M646 250L662 212" stroke="#6a3a20" stroke-width="8" stroke-linecap="round"/><path d="M659 214L672 172Q684 186 668 218Z" fill="#dfe5ea" stroke="#4a5058" stroke-width="2"/>`}
      <path d="M612 236H662L657 292H617Z" fill="#5f93a8" stroke="#24424e" stroke-width="2.5"/><ellipse cx="637" cy="236" rx="25" ry="6" fill="#3a6272" stroke="#24424e" stroke-width="2"/><path d="M615 254H659" stroke="#f4ecd8" stroke-width="5"/><path d="M622 244L625 286" stroke="#fff" stroke-width="3" opacity=".45"/>
    </g>
    <g data-hotspot="paintBox">
      ${f.boxOpen
        ? `<path d="M678 250L684 208H750L756 250Z" fill="#8a5a34" stroke="#3a2010" stroke-width="2.5"/><path d="M690 244L694 216H740L745 244Z" fill="#f4ecd8"/><rect x="676" y="248" width="82" height="44" rx="3" fill="url(#atWood)" stroke="#3a2010" stroke-width="2.5"/><rect x="682" y="250" width="70" height="14" fill="#2a1408"/>${f.tubesTaken ? "" : ["#d0443c", "#e9c845", "#3b6fd1"].map((c, i) => `<rect x="${688 + i * 21}" y="244" width="15" height="20" rx="3" fill="${c}" stroke="#2a1408"/>`).join("")}`
        : `<path d="M700 226V216Q700 208 717 208Q734 208 734 216V226" fill="none" stroke="#3a2010" stroke-width="6"/><rect x="676" y="226" width="82" height="66" rx="4" fill="url(#atWood)" stroke="#3a2010" stroke-width="2.5"/><path d="M676 246H758" stroke="#3a2010" stroke-width="2.5"/><path d="M681 231H753" stroke="#e8b880" stroke-width="2" opacity=".7"/>${[676, 746].map((x) => `<rect x="${x}" y="226" width="12" height="66" fill="url(#atGold)" opacity=".85"/>`).join("")}<rect x="690" y="252" width="54" height="26" rx="4" fill="#2a1a10" stroke="#f3d782" stroke-width="2"/>${["A", "B", "C", "D", "E"].map((c, i) => `<rect x="${692.5 + i * 10}" y="256" width="9" height="18" rx="2" fill="#f4ecd8"/><text x="${697 + i * 10}" y="269" font-size="10" text-anchor="middle" fill="#2a1a0a" font-weight="bold">${c}</text>`).join("")}`}
    </g>
  `, s);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const frames = FRAMES.map((fr, i) => {
    const x = 46 + (i % 3) * 136;
    const y = 88 + Math.floor(i / 3) * 124;
    const lamp = fr.night && f.lightsOn;
    return `<g data-hotspot="frame" data-n="${fr.n}">
      ${goldFrame(x, y, 98, 64, 8)}${miniPainting(fr, x, y, 98, 64)}
      ${lamp ? `<path d="M${x + 34} ${y - 14}H${x + 64}L${x + 100} ${y + 66}H${x - 2}Z" fill="#fff2b0" opacity=".3"/><circle cx="${x + 49}" cy="${y - 14}" r="34" fill="url(#atGlow)"/>` : ""}
      <path d="M${x + 49} ${y - 10}V${y - 18}" stroke="#5a3a10" stroke-width="4"/><rect x="${x + 27}" y="${y - 24}" width="44" height="9" rx="4.5" fill="${lamp ? "#fff0a0" : "url(#atGold)"}" stroke="#5a3a10" stroke-width="1.5"/>
      <rect x="${x + 30}" y="${y + 66}" width="38" height="17" rx="3" fill="url(#atGold)" stroke="#5a3a10" stroke-width="1.5"/><text x="${x + 49}" y="${y + 79}" font-size="13" text-anchor="middle" fill="#2a1a0a" font-family="serif" font-weight="bold">${fr.n}</text>
    </g>`;
  }).join("");
  const sw = SWITCH_LABELS.map((l, i) => {
    const on = f.lightsOn && switchAnswer().includes(l);
    const x = 467 + i * 18.6;
    return `<rect x="${x}" y="196" width="14" height="30" rx="4" fill="#2a2018"/><rect x="${x + 2}" y="${on ? 198 : 211}" width="10" height="13" rx="3" fill="${on ? "#7cf29a" : "#efe8da"}"/>`;
  }).join("");
  return wall("동쪽 · 액자 벽", `
    ${frames}
    <g data-hotspot="switchPanel">
      <rect x="461" y="165" width="122" height="152" rx="9" fill="#2a1408" opacity=".3"/><rect x="456" y="158" width="122" height="152" rx="9" fill="#e6dcc8" stroke="#5a4a36" stroke-width="3"/>${[[465, 167], [569, 167], [465, 301], [569, 301]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#8a7a60"/>`).join("")}
      <text x="517" y="184" font-size="13" text-anchor="middle" fill="#3a2a1a" font-weight="bold">액자 전등</text>${sw}
      ${f.lightsOn
        ? `<rect x="468" y="238" width="98" height="58" rx="3" fill="#1c120a" stroke="#5a4a36" stroke-width="2"/><path d="M468 296H566L572 306H462Z" fill="#c8bca6" stroke="#5a4a36" stroke-width="2"/>${f.filmTaken ? "" : `<circle cx="517" cy="266" r="34" fill="url(#atGlow)" opacity=".6"/><rect x="494" y="250" width="46" height="34" fill="#9a5ee0" opacity=".9" stroke="#e4ccff" stroke-width="1.5" transform="rotate(-6 517 267)"/>`}`
        : `<rect x="468" y="238" width="98" height="58" rx="3" fill="#cdbfa4" stroke="#5a4a36" stroke-width="2"/><path d="M472 292V242H562" stroke="#fff" stroke-width="2" opacity=".6" fill="none"/><circle cx="552" cy="267" r="5" fill="#6a5a4a"/>`}
    </g>
    <g data-hotspot="colorChart">
      <rect x="615" y="68" width="158" height="186" fill="#2a1408" opacity=".25"/><rect x="608" y="60" width="158" height="186" fill="#fffaf0" stroke="#8a6a44" stroke-width="3"/><rect x="600" y="52" width="174" height="13" rx="5" fill="url(#atWood)" stroke="#4a2a15" stroke-width="2"/><rect x="600" y="241" width="174" height="11" rx="5" fill="url(#atWood)" stroke="#4a2a15" stroke-width="2"/>
      <text x="687" y="87" font-size="16" text-anchor="middle" fill="#3a2a1a" font-weight="bold">색 섞기</text>
      ${MIXES.map(([a, b, c], i) => { const y = 107 + i * 29; const drop = (x: number, col: string, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${PAINT[col]}" stroke="#4a3a2a" stroke-width="1.5"/><ellipse cx="${x - 3}" cy="${y - 4}" rx="3.5" ry="2" fill="#fff" opacity=".5"/>`; return `${drop(634, a, 11)}<text x="656" y="${y + 6}" font-size="17" text-anchor="middle" fill="#3a2a1a" font-weight="bold">+</text>${drop(678, b, 11)}<text x="703" y="${y + 6}" font-size="17" text-anchor="middle" fill="#3a2a1a" font-weight="bold">=</text>${drop(733, c, 13)}`; }).join("")}
    </g>
    <g data-hotspot="bust">
      ${ground(688, 430, 62)}
      <path d="M650 366H726L732 424H644Z" fill="#d8d2c6" stroke="#7a7468" stroke-width="2"/><rect x="640" y="356" width="96" height="13" rx="3" fill="#efeae0" stroke="#7a7468" stroke-width="2"/><rect x="636" y="418" width="104" height="13" rx="3" fill="#efeae0" stroke="#7a7468" stroke-width="2"/><path d="M664 374L661 414M688 374V414M712 374L715 414" stroke="#b0a898" stroke-width="3"/>
      <path d="M652 356Q652 336 676 332V316H700V332Q724 336 724 356Z" fill="#f6f3ec" stroke="#8a8478" stroke-width="2"/><path d="M700 322V332Q724 336 724 356H704Q712 340 696 334Z" fill="#bcb5a6" opacity=".7"/>
      <path d="M668 292Q668 268 688 268Q708 268 708 292Q708 316 688 322Q668 316 668 292Z" fill="#f9f6ef" stroke="#8a8478" stroke-width="2"/><path d="M698 272Q710 280 707 298Q704 314 690 321Q702 300 698 272Z" fill="#c9c2b3" opacity=".7"/>
      <path d="M664 292Q658 270 674 264Q690 254 704 266Q718 274 711 294Q706 282 696 280Q682 282 672 278Q670 286 664 292Z" fill="#e6e0d3" stroke="#8a8478" stroke-width="2"/><path d="M675 292h8M693 292h8M688 293v10h-4M682 310q6 3 12 0" stroke="#8a8478" stroke-width="2" fill="none" stroke-linecap="round"/>
    </g>
    <g pointer-events="none">${ground(360, 416, 84)}<path d="M300 396V414M420 396V414" stroke="#4a2a15" stroke-width="9"/><rect x="284" y="382" width="152" height="17" rx="5" fill="#b84a3a" stroke="#5a1a12" stroke-width="2"/><path d="M290 386H430" stroke="#fff" stroke-width="2" opacity=".3"/></g>
  `, s);
}

function westScene(s: GameState) {
  const f = s.flags;
  const cabOpen = !!f.cabinetOpen;
  return wall("서쪽 · 물감 보관함", `
    <g data-hotspot="canvasStack">
      ${ground(96, 408, 80)}
      ${[0, 1, 2].map((i) => `<g transform="rotate(${-9 + i * 5} ${80 + i * 18} 404)"><rect x="${22 + i * 20}" y="${240 + i * 22}" width="104" height="${164 - i * 22}" fill="${["#d8c49c", "#e8dabb", "#f6eeda"][i]}" stroke="#8a6a44" stroke-width="2.5"/><path d="M${27 + i * 20} ${400}V${245 + i * 22}H${121 + i * 20}" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/></g>`).join("")}
    </g>
    <g data-hotspot="coveredCanvas">
      ${easelLegs(272, 124, 80, 340)}
      ${f.clothOff
        ? `<rect x="208" y="160" width="136" height="184" fill="#2a1408" opacity=".25"/><rect x="202" y="152" width="140" height="188" fill="#efe4cc" stroke="#6a4a2a" stroke-width="3"/>${stillLife(209, 159, 126, 174)}
           <path d="M186 418Q200 380 240 392Q262 376 290 390Q330 378 354 404Q366 420 340 422Q280 412 238 424Q200 428 186 418Z" fill="#f1ead9" stroke="#9a8c70" stroke-width="2"/><path d="M214 412Q230 398 250 404M274 400Q296 396 318 408" stroke="#b8aa8c" stroke-width="2.5" fill="none"/>`
        : `<path d="M196 346Q188 240 204 152Q236 132 272 138Q310 130 340 152Q358 240 350 348Q332 362 316 348Q296 366 272 350Q250 366 230 350Q210 362 196 346Z" fill="#f1ead9" stroke="#8a7a5c" stroke-width="2.5"/>
           <path d="M226 156Q238 250 222 342M262 150Q258 200 268 244M300 152Q318 250 308 342M330 170Q340 250 336 340" stroke="#c8bb9c" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M210 164Q200 250 206 338" stroke="#fff" stroke-width="5" opacity=".7" fill="none"/>
           <path d="M194 246Q272 268 352 246M264 138Q282 246 270 354" stroke="#5a351c" stroke-width="8" fill="none"/><path d="M194 246Q272 268 352 246M264 138Q282 246 270 354" stroke="#c08a50" stroke-width="4.5" stroke-dasharray="7 3" fill="none"/>
           <path d="M274 258Q248 236 250 256Q252 270 274 258Q300 236 300 256Q298 272 274 258M274 260L262 290M276 260L290 288" stroke="#5a351c" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M274 258Q248 236 250 256Q252 270 274 258Q300 236 300 256Q298 272 274 258M274 260L262 290M276 260L290 288" stroke="#d09a58" stroke-width="3.5" fill="none" stroke-linecap="round"/>`}
    </g>
    <g data-hotspot="paintCabinet">
      ${ground(498, 408, 116)}
      <path d="M390 126Q498 92 606 126V142H390Z" fill="url(#atWood)" stroke="#3a2010" stroke-width="3"/><circle cx="498" cy="122" r="9" fill="url(#atGold)" stroke="#5a3a10" stroke-width="1.5"/>
      <rect x="400" y="140" width="196" height="256" fill="url(#atDark)" stroke="#3a2010" stroke-width="3"/><rect x="394" y="384" width="208" height="18" rx="3" fill="url(#atWood)" stroke="#3a2010" stroke-width="2.5"/>
      ${cabOpen
        ? `<rect x="412" y="152" width="172" height="228" fill="#24140a"/>${[222, 300].map((y) => `<rect x="412" y="${y}" width="172" height="8" fill="#a8703f"/>`).join("")}
           ${["#d0443c", "#3f9e5a", "#e8893a", "#8a55c9"].map((c, i) => `<rect x="${422 + i * 40}" y="188" width="30" height="34" rx="4" fill="#e8eef0" stroke="#5a6a70" stroke-width="1.5"/><rect x="${424 + i * 40}" y="200" width="26" height="20" rx="2" fill="${c}"/><rect x="${420 + i * 40}" y="181" width="34" height="9" rx="2" fill="#8a5a36"/>`).join("")}
           ${CABINET_TUBES.map((t, i) => tube(420 + i * 27, 257, PAINT[t])).join("")}
           <path d="M400 140V396L344 416V126Z" fill="url(#atWood)" stroke="#3a2010" stroke-width="3"/><path d="M391 158V262L353 262V150ZM391 280V380L353 392V280Z" fill="#8a5a34" stroke="#4a2a15" stroke-width="2"/><path d="M596 140V396L646 414V128Z" fill="url(#atWood)" stroke="#3a2010" stroke-width="3"/><path d="M604 158V262L638 262V150ZM604 280V380L638 392V280Z" fill="#8a5a34" stroke="#4a2a15" stroke-width="2"/>`
        : `${[406, 500].map((x) => `<rect x="${x}" y="148" width="90" height="234" fill="url(#atWood)" stroke="#3a2010" stroke-width="2"/><rect x="${x + 11}" y="160" width="68" height="54" rx="3" fill="#8a5a34" stroke="#4a2a15" stroke-width="2"/><rect x="${x + 11}" y="308" width="68" height="62" rx="3" fill="#8a5a34" stroke="#4a2a15" stroke-width="2"/><path d="M${x + 4} 378V152H${x + 86}" stroke="#e0aa70" stroke-width="2" opacity=".6" fill="none"/>`).join("")}
           <rect x="432" y="224" width="132" height="74" rx="10" fill="url(#atGold)" stroke="#5a3a10" stroke-width="3"/>${CABINET_TUBES.map((t, i) => { const x = 462 + (i % 3) * 36; const y = 244 + Math.floor(i / 3) * 33; return `<circle cx="${x}" cy="${y + 2}" r="13.5" fill="#3a2010"/><circle cx="${x}" cy="${y}" r="12.5" fill="${PAINT[t]}" stroke="#fff6dc" stroke-width="2"/><ellipse cx="${x - 4}" cy="${y - 5}" rx="4" ry="2.4" fill="#fff" opacity=".6"/>`; }).join("")}
           <circle cx="488" cy="336" r="6" fill="url(#atGold)" stroke="#5a3a10"/><circle cx="508" cy="336" r="6" fill="url(#atGold)" stroke="#5a3a10"/>`}
    </g>
    ${cabOpen ? `<g data-hotspot="cabinetNote"><circle cx="500" cy="344" r="50" fill="url(#atGlow)" opacity=".5"/><g transform="rotate(-5 500 346)"><rect x="454" y="318" width="92" height="56" fill="#fff6e0" stroke="#a88a5a" stroke-width="2"/><path d="M464 332H534M464 344H528M464 356H510" stroke="#8a7a5a" stroke-width="2.5"/></g></g>` : ""}
    <g data-hotspot="lampStand">
      ${ground(704, 432, 46)}
      ${f.lampOn ? `<path d="M672 158H738L790 430H620Z" fill="#fff0b0" opacity=".28"/><circle cx="705" cy="140" r="100" fill="url(#atGlow)"/>` : ""}
      <path d="M705 156V420" stroke="#2a1a10" stroke-width="10"/><path d="M703 156V420" stroke="#d9ae55" stroke-width="4"/><circle cx="705" cy="280" r="8" fill="url(#atGold)" stroke="#5a3a10" stroke-width="1.5"/>
      <path d="M664 432Q668 416 705 414Q742 416 746 432Z" fill="url(#atGold)" stroke="#5a3a10" stroke-width="2"/>
      <path d="M684 92H726L752 158H658Z" fill="${f.lampOn ? "#fff2b8" : "#e8cf96"}" stroke="#6a4a1c" stroke-width="2.5"/><path d="M694 94L678 156M705 94V156M716 94L732 156" stroke="#a8803c" stroke-width="2" opacity=".6"/><path d="M658 158H752" stroke="#b84a3a" stroke-width="6"/><path d="M740 160V186" stroke="#5a3a10" stroke-width="2"/><circle cx="740" cy="189" r="4" fill="#f3d782"/>
    </g>
  `, s);
}

function southScene(s: GameState) {
  const f = s.flags;
  const open = !!f.portraitOpen;
  const frame = `${goldFrame(320, 84, 154, 270, 17)}${selfPortrait(320, 84, 154, 270)}
    ${[[307, 71], [487, 71], [307, 367], [487, 367]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="url(#atGold)" stroke="#6a4414" stroke-width="2"/><circle cx="${x}" cy="${y}" r="5" fill="#fff2c0"/>`).join("")}
    <rect x="352" y="358" width="90" height="24" rx="4" fill="url(#atGold)" stroke="#6a4414" stroke-width="2"/><text x="397" y="375" font-size="14" text-anchor="middle" fill="#2a1a0a" font-weight="bold">H의 그림</text>`;
  return wall("남쪽 · H의 그림", `
    <g data-hotspot="mirror">
      ${ground(150, 424, 98)}
      <path d="M84 300L60 424M216 300L240 424M60 408H240" stroke="#3a2010" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M84 300L60 424M216 300L240 424M60 408H240" stroke="#a8703f" stroke-width="7" stroke-linecap="round" fill="none"/>
      <ellipse cx="150" cy="232" rx="84" ry="160" fill="url(#atWood)" stroke="#3a2010" stroke-width="3"/><ellipse cx="150" cy="232" rx="71" ry="146" fill="url(#atGlass)" stroke="url(#atGold)" stroke-width="5"/>
      <path d="M80 258Q88 340 122 367Q150 388 178 367Q212 340 220 258Z" fill="#a87a4c" opacity=".4"/>
      <path d="M134 168L118 320M166 168L182 320" stroke="#7d4d2a" stroke-width="5" opacity=".75"/><rect x="108" y="184" width="84" height="86" fill="#efe4cc" stroke="#6a4a2a" stroke-width="2"/>
      <g transform="translate(300 0) scale(-1 1)">${guestPortrait(112, 188, 76, 78, !!f.uvRevealed)}</g>${f.uvRevealed ? `<circle cx="150" cy="250" r="56" fill="#9fffd0" opacity=".14"/>` : ""}
      <path d="M96 160L132 112M100 186L148 122" stroke="#fff" stroke-width="7" opacity=".65" stroke-linecap="round"/><circle cx="150" cy="72" r="10" fill="url(#atGold)" stroke="#5a3a10" stroke-width="2"/>
    </g>
    ${open
      ? `<g data-hotspot="door">
           <path d="M312 402V76H482V402Z" fill="url(#atWood)" stroke="#3a2010" stroke-width="3"/><rect x="326" y="90" width="142" height="312" fill="#0b1a12"/>
           <path d="M326 402L362 340H432L468 402Z" fill="#24402e"/><path d="M362 340V170Q397 136 432 170V340Z" fill="#1f5a3a"/><circle cx="397" cy="240" r="69" fill="#5aff9a" opacity=".16"/><circle cx="397" cy="240" r="50" fill="#9affc0" opacity=".2"/>
           <path d="M340 380Q370 350 350 320Q336 296 362 276M446 384Q424 350 448 326Q462 300 440 270" stroke="#8affb8" stroke-width="9" opacity=".3" fill="none" stroke-linecap="round"/>
         </g>
         <g transform="translate(482 0) scale(0.34 1) translate(-303 0)">${frame}</g>`
      : `<g data-hotspot="selfPortrait">${frame}</g>
         <g data-hotspot="latch">
           <circle cx="524" cy="232" r="56" fill="url(#atGlow)" opacity=".6"/><rect x="489" y="226" width="14" height="14" fill="#8f631f"/>
           <rect x="500" y="180" width="48" height="106" rx="9" fill="url(#atGold)" stroke="#5a3a10" stroke-width="3"/>${[0, 1, 2].map((i) => `<rect x="508" y="${189 + i * 30}" width="32" height="27" rx="4" fill="#f4ecd8" stroke="#3a2010" stroke-width="2"/><text x="524" y="${209 + i * 30}" font-size="19" text-anchor="middle" fill="#2a1a0a" font-weight="bold">0</text>`).join("")}
         </g>`}
    <g data-hotspot="apron">
      <rect x="626" y="84" width="112" height="15" rx="4" fill="url(#atWood)" stroke="#3a2010" stroke-width="2"/>${[646, 718].map((x) => `<path d="M${x} 92v14q0 8 8 6" stroke="#8f631f" stroke-width="5" fill="none" stroke-linecap="round"/>`).join("")}
      <path d="M656 152Q648 110 682 106Q716 110 708 152" stroke="#8a6a44" stroke-width="6" fill="none"/>
      <path d="M654 148Q682 158 710 148L716 196Q744 206 742 220L750 350Q682 372 614 350L622 220Q620 206 648 196Z" fill="#e6d6b4" stroke="#6a5030" stroke-width="2.5"/><path d="M660 206Q652 280 656 350M706 206Q714 280 710 350" stroke="#b8a27a" stroke-width="3" fill="none"/>
      <path d="M646 252H718V304Q682 316 646 304Z" fill="#d8c498" stroke="#6a5030" stroke-width="2"/><path d="M682 252V309" stroke="#6a5030" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M662 254L656 222" stroke="#c08a50" stroke-width="5"/><path d="M651 222Q650 206 655 200Q662 208 661 221Z" fill="#3b6fd1" stroke="#2a1408"/>
      ${splat(664, 180, "#d0443c", 0.45)}${splat(722, 248, "#3b6fd1", 0.5)}${splat(640, 320, "#e9c845", 0.6)}${splat(700, 334, "#3f9e5a", 0.5)}${splat(696, 214, "#8a55c9", 0.4)}
    </g>
  `, s);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const atelier: Room = {
  id: "atelier",
  title: "화가의 작업실",
  intro: "물감 냄새가 가득한 화가의 작업실에 갇혔다. 지붕 창으로 빛이 쏟아진다. ◀ ▶ 로 둘러보자.",
  story: toAtelier,
  startScene: "north",
  view3d: () => import("./atelier3d").then((m) => m.createAtelier3D()),
  winMessage: "H 그림이 문처럼 열리자, 그 뒤로 초록빛 연기가 새어 나오는 좁은 통로가 드러났다. 화가의 작업실을 빠져나왔다!",

  items: {
    knife: { name: "물감 칼", icon: "🔪", description: "물감을 섞고 긁어내는 얇은 칼. 끈 정도는 쉽게 자를 수 있겠다." },
    torch: { name: "손전등", icon: "🔦", description: "평범한 손전등. 앞쪽에 무언가를 씌울 수 있다." },
    film: { name: "보라색 셀로판지", icon: "🟪", description: "짙은 보라색 셀로판지. 빛을 비추면 보랏빛이 된다." },
    uvTorch: { name: "보랏빛 손전등", icon: "🔮", description: "보라 셀로판지를 씌운 손전등. 눈에 안 보이던 형광 물감이 빛난다." },
    tubes: {
      name: "번호 붙은 물감 튜브",
      icon: "🎨",
      get description() {
        return `빨강 ${TUBE_NO["빨강"]}번, 노랑 ${TUBE_NO["노랑"]}번, 파랑 ${TUBE_NO["파랑"]}번. 쪽지: 「섞은 색의 번호 = 섞은 두 물감 번호의 합」`;
      },
    },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* 북쪽: 지붕 창·그림 받침대·작업대 */
    skylight(ctx) {
      ctx.say("커다란 지붕 창으로 하얀 빛이 쏟아진다. 낮 그림은 이 빛 하나로 충분하겠다.");
    },
    stool(ctx) {
      ctx.say("물감 얼룩투성이 둥근 의자. 화가는 여기 앉아 오래오래 한 사람의 얼굴만 그렸나 보다.");
    },
    palette(ctx) {
      ctx.say("나무 팔레트. 빨강·노랑·파랑·하양을 짜 두고, 옆에서 주황과 초록을 섞어 만든 자국이 남아 있다.");
    },
    brushJar(ctx) {
      if (ctx.flag("knifeTaken")) return ctx.say("붓통에는 굳은 붓들만 꽂혀 있다.");
      ctx.set("knifeTaken");
      ctx.give("knife");
      ctx.play("pickup");
      ctx.say("🔪 붓들 사이에 꽂힌 물감 칼을 뽑았다!");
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
      ctx.openModal(`<h3>그리다 만 얼굴 그림</h3>
        ${svg(guestPortrait(10, 10, 260, 260, uv), "0 0 280 280")}
        <p>${uv
          ? "보랏빛 아래, 얼굴 그림 아래쪽에 형광 글자가 떠올랐다! 그런데 글자가 모두 좌우로 뒤집혀 있다."
          : "하나의 얼굴이다. 왼쪽 반만 칠해져 있고, 오른쪽은 연필 밑그림뿐이다. 아래쪽 물감이 묘하게 두껍다."}</p>`);
      ctx.say(uv ? "형광 물감은 불을 꺼도 한동안 은은하게 빛난다. 뒤집힌 글자는 어떻게 읽지?" : "그림 받침대 위에 그리다 만 얼굴 그림이 있다.");
    },
    paintBox(ctx) {
      if (!ctx.flag("boxOpen")) {
        return openLock(ctx, {
          id: "atelierBox",
          kind: "dial",
          title: "그림 도구 상자",
          desc: "자물쇠에 알파벳 바퀴 다섯 개. 뚜껑에 <i>「거꾸로 쓴 글씨는 거울이 바로 읽어 준다네」</i> 라고 새겨져 있다.",
          answer: MIRROR_WORD,
          alphabet: LETTERS,
          onOpen: () => {
            ctx.set("boxOpen");
            ctx.set("tubesTaken");
            ctx.give("tubes");
          },
          success: "철컥! 그림 도구 상자가 열렸다. 🎨 번호가 붙은 물감 튜브 세 개와 쪽지를 챙겼다.",
        });
      }
      ctx.play("paper");
      ctx.openModal(`<h3>그림 도구 상자 속 쪽지</h3>
        ${svg(["빨강", "노랑", "파랑"].map((c, i) => tube(30 + i * 70, 20, PAINT[c], `${c} ${TUBE_NO[c]}번`)).join(""), "0 0 240 90")}
        <div class="letter"><p>섞어 만든 색의 번호는<br/>섞은 두 물감의 번호를 더한 것.</p>
        <p>내 그림 뒤의 문은, 내가 입은 옷 색마다<br/><b>그 색의 번호</b>를 위에서부터 차례로 맞추면 열리지.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("그림 도구 상자는 비었다. 쪽지만 남아 있다.");
    },

    /* 동쪽: 액자·스위치·색 섞기 표·조각상 */
    frame(ctx) {
      const n = ctx.el.getAttribute("data-n") ?? "I";
      const fr = FRAMES.find((x) => x.n === n) ?? FRAMES[0];
      ctx.openModal(`<h3>액자 ${fr.n} — 「${fr.title}」</h3>
        ${svg(`<rect width="320" height="240" fill="#b8893a"/>${miniPainting(fr, 14, 14, 292, 212)}`, "0 0 320 240")}`);
      ctx.say(`${fr.n}번 액자 「${fr.title}」.${fr.art === "V" ? " 뒤에 작은 글씨가 있다. 「하나가 세상 끝에서 꼭 살아 보고 싶다던 곳」" : ""}`);
    },
    switchPanel(ctx) {
      if (ctx.flag("lightsOn")) {
        if (!ctx.flag("filmTaken")) {
          ctx.set("filmTaken");
          ctx.give("film");
          ctx.play("pickup");
          return ctx.say("🟪 스위치 아래 칸에서 보라색 셀로판지를 꺼냈다!");
        }
        return ctx.say("밤 그림 세 점에만 액자 전등이 켜져 있다. 아래 칸은 비었다.");
      }
      openLock(ctx, {
        id: "atelierSwitch",
        kind: "switches",
        title: "액자 전등 스위치",
        desc: "스위치마다 액자 번호가 붙어 있다. 아래에 잠긴 작은 칸이 있다.",
        labels: SWITCH_LABELS,
        answer: switchAnswer(),
        tone: "steel",
        onOpen: () => ctx.set("lightsOn"),
        success: "딸깍! 액자 전등 세 개가 켜지며 아래 칸의 덮개가 툭 열렸다.",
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
      ctx.say("하얀 조각상. 눈동자가 없는데도 어쩐지 이쪽을 보는 것 같다.");
    },

    /* 서쪽: 덮인 그림·물감 보관함·스탠드 */
    canvasStack(ctx) {
      ctx.say("벽에 기대 둔 빈 그림판들. 아무것도 그려져 있지 않다.");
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
          ctx.say("물감 칼로 끈을 끊자 천이 스르르 흘러내렸다! 과일과 꽃 그림이 나타났다.");
          return;
        }
        ctx.play("locked");
        if (ctx.has("knife")) return ctx.say("가방에서 물감 칼을 고른 뒤 그림을 눌러보자.");
        return ctx.say("천을 덮은 그림. 천이 끈으로 단단히 묶여 있어 맨손으로는 풀리지 않는다.");
      }
      ctx.openModal(`<h3>「과일과 꽃」</h3>
        ${svg(stillLife(10, 10, 260, 300), "0 0 280 320")}
        <p>${STILL_LIFE.map((t) => t.thing).join(", ")}. 뒷면에 적힌 글: <i>「튜브에서 짠 그대로의 색은 한 방울도 쓰지 않았다. 바탕과 줄기는 칠하지 않았다.」</i></p>`);
      ctx.say(`${STILL_LIFE.map((t) => `${t.color} ${t.thing}`).join(", ")}을 그린 과일과 꽃 그림이다.`);
    },
    paintCabinet(ctx) {
      if (!ctx.flag("cabinetOpen")) {
        return openLock(ctx, {
          id: "atelierCab",
          kind: "buttons",
          title: "물감 보관함",
          desc: "문에 물감 튜브 색 버튼 여섯 개. <i>「덮어 둔 그림을 칠할 때 꺼낸 튜브만 누를 것」</i>",
          labels: CABINET_TUBES,
          answer: cabinetAnswer(),
          onOpen: () => {
            ctx.set("cabinetOpen");
            ctx.give("torch");
          },
          success: "찰칵! 물감 보관함 문이 열렸다. 🔦 안쪽 선반에서 손전등을 챙겼다. 쪽지도 한 장 있다.",
        });
      }
      atelier.hotspots.cabinetNote(ctx);
    },
    cabinetNote(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>물감 보관함 속 쪽지</h3>
        <div class="letter"><p>작업실 액자 전등은 <b>밤을 그린 그림</b>만 비추도록 해 두었소.<br/>낮 그림은 지붕 창 빛이면 충분하니까.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("물감 보관함 안의 쪽지를 읽었다.");
    },

    /* 남쪽: H 그림·거울 */
    mirror(ctx) {
      if (ctx.flag("uvRevealed")) {
        ctx.openModal(`<h3>거울</h3>
          ${svg(`<ellipse cx="140" cy="110" rx="120" ry="95" fill="#9fb0c0"/>
            <rect x="80" y="40" width="120" height="120" fill="#1a1238" opacity="0.85"/>
            <text x="140" y="125" font-size="34" font-weight="bold" font-family="serif" text-anchor="middle" fill="#9fffd0">${MIRROR_WORD}</text>`, "0 0 280 220")}
          <p>맞은편 그림 받침대의 얼굴 그림이 거울에 비친다. 뒤집혀 있던 형광 글자가 거울 속에서는 똑바로 읽힌다!</p>`);
        return ctx.say("거울 속 글자가 또렷하다.");
      }
      ctx.say("커다란 거울. 방 맞은편, 그림 받침대 위 얼굴 그림이 그대로 비친다.");
    },
    apron(ctx) {
      ctx.say("물감이 잔뜩 묻은 앞치마. 주머니에는 낡은 붓 한 자루뿐이다.");
    },
    selfPortrait(ctx) {
      ctx.openModal(`<h3>H의 그림</h3>
        ${svg(selfPortrait(10, 10, 220, 340), "0 0 240 360")}
        <p>얼굴은 그림자에 묻혀 보이지 않는다. 위에서부터 ${SELF_PORTRAIT.map((p) => `${p.color} ${p.part}`).join(", ")}.</p>`);
      ctx.say("커다란 H 그림. 액자 오른쪽에 숫자 세 칸짜리 자물쇠가 달려 있다.");
    },
    latch(ctx) {
      if (ctx.flag("portraitOpen")) return;
      openLock(ctx, {
        id: "atelierLatch",
        kind: "dial",
        title: "액자 자물쇠",
        desc: "H 그림 액자 옆, 숫자 바퀴 세 개짜리 자물쇠. 액자 뒤에서 바람이 새어 나온다.",
        answer: latchCode(),
        onOpen: () => ctx.set("portraitOpen"),
        success: "철컥! 자물쇠가 풀리자 H 그림이 문처럼 스르륵 열렸다. 뒤에 숨은 문이 있다!",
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
      ctx.say("🔮 손전등에 보라색 셀로판지를 씌웠다! 보랏빛 손전등이 됐다.");
    },
  },

  versions: VERSIONS.length,
  vary(n) {
    ({ still: STILL_LIFE, frames: FRAMES, word: MIRROR_WORD, tubes: TUBE_NO } = VERSIONS[n]);
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (f.portraitOpen)
      return [
        "H 그림이 열렸어. 그 뒤를 봐.",
        "남쪽 H 그림 뒤에 숨은 문이 드러났어.",
        "남쪽 H 그림 자리의 문을 눌러서 나가!",
      ];
    if (f.boxOpen)
      return [
        "그림 도구 상자 속 쪽지를 다시 읽어 봐. 튜브 번호와 「내가 입은 옷 색」이 열쇠야.",
        `남쪽 H 그림의 옷 색을 위에서부터(모자·목도리·외투) 읽고, 색 섞기 표에서 그 색을 만든 두 물감의 번호(${["빨강", "노랑", "파랑"].map((c) => c + TUBE_NO[c]).join("·")})를 더해 한 자리씩 만들어.`,
        `${coatSums().map((c) => `${c.color}=${c.a}${TUBE_NO[c.a]}+${c.b}${TUBE_NO[c.b]}=${c.sum}`).join(", ")}. H 그림 옆 자물쇠에 ${latchCode()} ${josa(latchCode(), "을/를").slice(-1)} 맞춰.`,
      ];
    // 칼과 천은 물감 보관함의 답(덮인 그림의 색)을 보려고 쓰는 것이라, 보관함을 열었으면 묻지 않는다
    if (!f.cabinetOpen && !f.knifeTaken)
      return [
        "북쪽 작업대 위 물건들을 하나씩 눌러 봐. 화가의 도구 중에 날이 선 게 있어.",
        "작업대 붓통에 붓 말고 다른 것도 꽂혀 있어.",
        "북쪽 작업대의 붓통을 눌러서 물감 칼을 챙겨.",
      ];
    if (!f.cabinetOpen && !f.clothOff)
      return [
        "천으로 덮어 꽁꽁 묶어 둔 그림이 있지? 끈을 끊을 도구는 이미 가졌어.",
        "서쪽 받침대의 천 덮인 그림은 끈으로 묶여 있어. 물감 칼로 자를 수 있어.",
        "물감 칼을 고르고 서쪽의 천 덮인 그림을 눌러.",
      ];
    if (!f.cabinetOpen)
      return [
        "드러난 과일과 꽃 그림과 그 뒷면 글을 읽어 봐. 서쪽 물감 보관함은 「덮어 둔 그림을 칠할 때 꺼낸 튜브」를 원해.",
        `과일과 꽃 그림 색(${STILL_LIFE.map((t) => t.color).join("·")})은 전부 섞어 만든 색이야. 동쪽 색 섞기 표로 각 색에 들어간 두 물감을 거꾸로 찾아. 금색은 어디에도 안 쓰여.`,
        `물감 보관함 버튼은 ${cabinetAnswer().join(" · ")} 네 개를 눌러 (${CABINET_TUBES.filter((c) => !cabinetAnswer().includes(c)).join("·")}은 누르지 마).`,
      ];
    if (!f.lightsOn)
      return [
        "물감 보관함 속 쪽지를 읽어 봐. 동쪽 액자 전등 스위치와 관련 있어.",
        "액자 여섯 점을 하나씩 열어 봐. 액자 전등은 밤을 그린 그림에만 켜야 해. 별과 초승달이 있는 그림이 밤이야.",
        `동쪽 스위치 판에서 ${FRAMES.filter((fr) => fr.night).map((fr) => `${fr.n}(${fr.title})`).join(", ")}만 켜.`,
      ];
    if (!f.filmTaken)
      return [
        "스위치가 맞았을 때 뭔가 열린 소리가 났지?",
        "스위치 판 아래 작은 칸이 열렸어.",
        "동쪽 스위치 판을 다시 눌러서 보라색 셀로판지를 꺼내.",
      ];
    if (!f.uvRevealed && !has("uvTorch"))
      return [
        "가진 물건 두 개를 합쳐 봐. 손전등 앞쪽에 무언가 씌울 수 있다고 했지?",
        "보라색 셀로판지를 손전등에 씌우면 보랏빛 손전등이 돼.",
        "가방에서 손전등을 고르고 보라색 셀로판지를 눌러.",
      ];
    if (!f.uvRevealed)
      return [
        "보이지 않는 형광 물감을 찾아야 해. 물감이 유난히 두껍게 칠해진 그림이 있었지?",
        "북쪽 그림 받침대의 그리다 만 얼굴 그림, 아래쪽이 수상해. 보랏빛을 비춰 봐.",
        "보랏빛 손전등을 고르고 북쪽 그림 받침대의 얼굴 그림을 눌러.",
      ];
    return [
      "얼굴 그림에 떠오른 글자가 좌우로 뒤집혀 있지? 뒤집힌 걸 바로 보여 주는 물건이 방에 있어.",
      "남쪽 거울에 맞은편 얼굴 그림이 비쳐. 거울로 읽은 다섯 글자 단어가 북쪽 그림 도구 상자 알파벳 자물쇠의 답이야.",
      `북쪽 그림 도구 상자에 ${MIRROR_WORD} ${MIRROR_WORD === "SMILE" ? "을" : "를"} 맞춰.`,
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
