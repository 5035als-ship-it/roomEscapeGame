import { gift, giftNote, seat } from "../engine/easy";
import type { Ctx, GameState, Room } from "../engine/types";
import { openLock } from "../engine/locks";
import { audioContext, isMuted } from "../engine/sound";
import { toTreehouse } from "./story";
import { finish, objects, sceneDefs, type Look } from "../engine/scenery";
import { ball, bevel, boards, books, defs, dg, glow, grain, ground, hg, ink, keyhole, knob, leaf, light, metal, metalV, paper, pattern, rng, slab, table, tone, vg, wood } from "../engine/paint";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 다시 하면 바뀌는 답 묶음. 0 번이 처음 답 */
const VERSIONS = [
  { haru: [100, 111, 114.5, 124, 133, 138], hana: [100, 105, 119, 124, 128, 138], flies: [3, 5, 2, 4], hung: [3, 1, 0, 2], train: ["Y", "P", "G", "R", "B"] },
  { haru: [100, 110, 116.5, 121, 130, 133.5], hana: [104.5, 110, 116.5, 125.5, 130, 138], flies: [4, 2, 5, 3], hung: [2, 3, 1, 0], train: ["P", "Y", "B", "R", "G"] },
  { haru: [100, 106, 112, 121, 129, 138], hana: [100, 106, 116.5, 125.5, 133.5, 138], flies: [2, 4, 3, 5], hung: [1, 3, 0, 2], train: ["R", "G", "P", "Y", "B"] },
];

/** 키 재기: 나이마다 두 아이의 키(cm). 키가 똑같은 나이 셋이 새집 상자의 답 */
export const AGES = [4, 5, 6, 7, 8, 9];
export let HARU_CM = VERSIONS[0].haru;
export let HANA_CM = VERSIONS[0].hana;
const sameAges = () => AGES.filter((_, i) => HARU_CM[i] === HANA_CM[i]);
const birdCode = () => sameAges().join(""); // "479"

/** 하루 동안의 그림 네 장 (이른 때부터). 나비 수를 이으면 장난감 상자의 답 */
export const DAY = [
  { when: "아침", caption: "해님이 산 위로 쏙! 잘 잤니?", butterflies: 3 },
  { when: "한낮", caption: "해님이 머리 위에! 도시락 냠냠", butterflies: 5 },
  { when: "저녁", caption: "하늘이 빨개졌다. 집에 가자!", butterflies: 2 },
  { when: "밤", caption: "달님 별님, 모두 잘 자", butterflies: 4 },
];
/** 벽에 걸린 차례 (왼쪽부터, DAY 의 번호). 시간 순서와 다르게 섞여 있다 */
export let HUNG = VERSIONS[0].hung;
const toyCode = () => DAY.map((d) => d.butterflies).join(""); // "3524"

/** 기차 칸: 기호 → [이름, 색] */
export const CAR: Record<string, [string, string]> = {
  Y: ["노랑", "#f2c230"],
  P: ["보라", "#8f63cc"],
  G: ["초록", "#46a65a"],
  R: ["빨강", "#dc4a3e"],
  B: ["파랑", "#3f80da"],
};
/** 그림 속 기차 (기관차 바로 다음 칸부터) */
export let TRAIN_ORDER = VERSIONS[0].train;
const TRAIN_START = ["G", "B", "Y", "P", "R"];

/** 장난감 기차가 지금 이어진 차례. 이상한 값이 들어 있으면 처음 모습으로 */
export function cars(s: GameState): string[] {
  const c = s.inputs.cars;
  return c?.length === TRAIN_ORDER.length && TRAIN_ORDER.every((k) => c.includes(k)) ? c : TRAIN_START;
}

/* ───────────────────────── 그림 도우미 ───────────────────────── */

const n1 = (v: number) => +v.toFixed(1);
export const svg = (inner: string, viewBox = "0 0 800 500") => `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}${defs()}</svg>`;
const L = (d: string, c: string, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string, c: string, line = "", w = 2) => `<path d="${d}" fill="${c}"${line ? ` stroke="${line}" stroke-width="${w}" stroke-linejoin="round"` : ""}/>`;
const O = (x: number, y: number, r: number, c: string, line = "", w = 1.6) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${c}"${line ? ` stroke="${line}" stroke-width="${w}"` : ""}/>`;
const clip = (id: string, shape: string, inner: string) => `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${inner}</g>`;

export function starPath(cx: number, cy: number, r: number, inner = 0.44) {
  return `M${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const k = i % 2 ? r * inner : r;
    return `${n1(cx + k * Math.cos(a))} ${n1(cy + k * Math.sin(a))}`;
  }).join("L")}Z`;
}
/** 해 (하루의 표시) */
const sun = (x: number, y: number, r: number, c = "#ffc928", line = "#8a5a10") =>
  `${L(Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `M${n1(x + Math.cos(a) * r * 1.35)} ${n1(y + Math.sin(a) * r * 1.35)}L${n1(x + Math.cos(a) * r * 1.8)} ${n1(y + Math.sin(a) * r * 1.8)}`; }).join(""), c, n1(r * 0.34))}${O(x, y, r, c, line, n1(r * 0.13))}`;

const HONEY = "#cf9f66";
const BARK = "#8d6644";
const TABLE = "#b27c48";
const HARU_Y = "#f5bd2c";
const HANA_N = "#2f4c94";
const LEAFY = ["#5fa544", "#79bb52", "#4a8f3c", "#93cc62"];
const LOOK: Look = { light: "#fff2bf", lightPower: 0.5, edge: "#3a220c", edgePower: 0.3, tagBg: "#3b2913", tagFg: "#fff2d6", tagY: 34 };

/** 둥글둥글한 나뭇잎 뭉치 */
function crown(cx: number, cy: number, r: number, c: string, seed: number) {
  const q = rng(seed);
  const blobs = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * 6.283 + q() * 0.6;
    return [cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.5, r * (0.42 + q() * 0.16)];
  });
  const layer = (dx: number, dy: number, k: number, fill: string) => `<g fill="${fill}">${blobs.map(([x, y, b]) => `<circle cx="${n1(x + dx * r)}" cy="${n1(y + dy * r)}" r="${n1(b * k)}"/>`).join("")}<circle cx="${n1(cx + dx * r)}" cy="${n1(cy + dy * r)}" r="${n1(r * 0.6 * k)}"/></g>`;
  return layer(0, 0.1, 1, tone(c, -0.26)) + layer(-0.04, -0.04, 0.88, c) + layer(-0.12, -0.16, 0.5, tone(c, 0.2));
}
const cloud = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-46 14Q-62 12 -58 -3Q-54 -15 -38 -13Q-32 -32 -10 -30Q8 -40 24 -24Q44 -26 48 -9Q64 -4 56 12Q52 18 40 16H-40Z" fill="${vg("#ffffff", "#ffffff", "#dcedf6")}"/></g>`;

/** 나무 위에서 내다본 한낮의 숲. base 는 숲이 시작되는 높이(0~1) */
function forest(id: string, x: number, y: number, w: number, h: number, o: { seed?: number; base?: number; more?: string; shape?: string } = {}) {
  const q = rng(o.seed ?? 3);
  const b = y + h * (o.base ?? 0.56);
  const row = (n: number, dy: number, r: number, tones: string[]) => Array.from({ length: n }, (_, i) => crown(n1(x + ((i + 0.2 + q() * 0.6) / n) * w), n1(b + dy + (q() - 0.5) * r * 0.5), r * (0.85 + q() * 0.4), tones[i % tones.length], Math.round(q() * 900) + 1)).join("");
  const low = y + h - b;
  return clip(id, o.shape ?? `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`, `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#6dbbee", "#a9ddf6", "#eaf8ea")}"/>
    ${glow(x + w * 0.74, y + h * 0.2, Math.min(w, h) * 0.5, "#fffbd8", 0.95)}
    ${cloud(n1(x + w * 0.24), n1(y + h * 0.22), n1(w / 330))}${cloud(n1(x + w * 0.66), n1(y + h * 0.36), n1(w / 480))}
    <path d="M${x} ${n1(b - 6)}Q${n1(x + w * 0.2)} ${n1(b - h * 0.16)} ${n1(x + w * 0.42)} ${n1(b - 8)}T${n1(x + w * 0.8)} ${n1(b - h * 0.09)}T${x + w} ${n1(b - 10)}V${y + h}H${x}Z" fill="${vg("#9ccfc4", "#8fc79a")}"/>
    ${o.more ?? ""}
    <rect x="${x}" y="${n1(b + low * 0.2)}" width="${w}" height="${n1(low * 0.8)}" fill="${vg("#6aa862", "#3f7f3a")}"/>
    ${row(Math.round(w / 27), low * 0.16, 20, ["#7dbb74", "#8dc87c", "#70ae6c"])}
    ${row(Math.round(w / 36), low * 0.42, 29, ["#64ad57", "#79bf62", "#589f50"])}
    ${row(Math.round(w / 46), low * 0.72, 38, ["#54a04a", "#69b154", "#4a9343"])}
    ${row(Math.round(w / 60), low * 1.02, 46, ["#4b9343", "#5fa84c", "#43883e"])}`);
}

/** 판자벽: 빛깔이 조금씩 다른 널을 어긋나게 댔다. 틈으로 햇살이 샌다 */
function plankWall() {
  const q = rng(11);
  const H = 42;
  const shades = [-0.13, -0.06, 0, 0.07, 0.14];
  let out = `<rect width="800" height="404" fill="#5f3d1e"/>`;
  for (let row = 0; row < 9; row++) {
    const y = 24 + row * H;
    let x = -40 - q() * 160;
    while (x < 800) {
      const w = 190 + q() * 200;
      const c = tone(HONEY, shades[Math.floor(q() * 5)]);
      out += `<rect x="${n1(x)}" y="${y}" width="${n1(w - 2.4)}" height="${H - 2.6}" rx="2.4" fill="${vg(tone(c, 0.12), c, tone(c, -0.12))}"/><path d="M${n1(x + 2)} ${y + 1.4}H${n1(x + w - 5)}" stroke="#fff" stroke-opacity=".34" stroke-width="1.6"/>`;
      for (const nx of [x + 9, x + w - 13]) for (const ny of [y + 10, y + H - 13]) out += `<circle cx="${n1(nx)}" cy="${ny}" r="2.3" fill="#6d4a2a"/><circle cx="${n1(nx - 0.6)}" cy="${ny - 0.7}" r="0.9" fill="#f7e3bc"/>`;
      x += w;
    }
  }
  const slits = [[36, 2, 92], [610, 1, 70], [300, 6, 84], [700, 5, 78], [20, 7, 66], [505, 7, 60]]
    .map(([x, row, w]) => { const y = 24 + row * H - 1.4; return `<ellipse cx="${x + w / 2}" cy="${y}" rx="${w * 0.66}" ry="15" fill="${light("#fbffc4", 0.8)}"/><path d="M${x} ${y}q${w / 2} -3.4 ${w} 0q${-w / 2} 3.4 ${-w} 0Z" fill="#f7ffc0"/>`; }).join("");
  return `<g pointer-events="none">${out}<rect y="24" width="800" height="380" fill="${grain("h")}"/>${slits}</g>`;
}

/** 통나무 (세로 기둥이나 가로 들보) */
function log(x: number, y: number, w: number, h: number, c = BARK) {
  const v = h > w;
  const q = rng(Math.round(x * 3 + y + w));
  const lines = Array.from({ length: Math.round((v ? w : h) / 6) }, () => {
    const k = 0.14 + q() * 0.72;
    const a = q() * 0.3, b = 0.6 + q() * 0.4;
    return v ? `M${n1(x + w * k)} ${n1(y + h * a)}q${n1((q() - 0.5) * 7)} ${n1(h * 0.2)} 0 ${n1(h * (b - a))}` : `M${n1(x + w * a)} ${n1(y + h * k)}q${n1(w * 0.2)} ${n1((q() - 0.5) * 7)} ${n1(w * (b - a))} 0`;
  }).join("");
  const fill = v ? hg(tone(c, -0.34), tone(c, 0.24), c, tone(c, -0.42)) : vg(tone(c, 0.26), c, tone(c, -0.4));
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.18}" fill="${fill}" stroke="${ink(c)}" stroke-width="2"/><path d="${lines}" fill="none" stroke="${tone(c, -0.5)}" stroke-width="1.7" opacity=".55" stroke-linecap="round"/>`;
}

/** 늘어진 줄에 매단 색색 깃발 */
function bunting(x0: number, x1: number, y: number, drop: number, n: number, from = 0) {
  const tones = ["#e2574c", "#f4bf37", "#4fa65f", "#4a86d8", "#f08a3c", "#9a6bcf"];
  const at = (t: number) => [x0 + (x1 - x0) * t, y + drop * 4 * t * (1 - t)];
  const half = ((x1 - x0) / n) * 0.36;
  const flags = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    const [fx, fy] = at(t);
    const slope = (Math.atan2(drop * 4 * (1 - 2 * t), x1 - x0) * 180) / Math.PI;
    const c = tones[(i + from) % tones.length];
    return `<path transform="translate(${n1(fx)} ${n1(fy)}) rotate(${n1(slope)})" d="M${n1(-half)} 0H${n1(half)}L0 ${n1(half * 2.1)}Z" fill="${vg(tone(c, 0.2), tone(c, -0.12))}" stroke="${ink(c)}" stroke-width="1.4" stroke-linejoin="round"/>`;
  }).join("");
  const rope = `M${x0} ${y}Q${(x0 + x1) / 2} ${y + drop * 2} ${x1} ${y}`;
  return `<g pointer-events="none">${flags}<path d="${rope}" fill="none" stroke="#5a3a1c" stroke-width="3.6"/><path d="${rope}" fill="none" stroke="#f3e2bd" stroke-width="1.8"/></g>`;
}
/** 천장에서 늘어진 잎가지. dir 1 이면 오른쪽으로 뻗는다 */
function spray(x: number, y: number, len: number, dir: number, seed: number) {
  const q = rng(seed);
  const at = (t: number) => [x + dir * len * t, y + 10 * Math.sin(t * 3) + len * 0.12 * t * t];
  const [mx, my] = at(0.5), [ex, ey] = at(1);
  let out = L(`M${x} ${y}Q${n1(mx)} ${n1(my)} ${n1(ex)} ${n1(ey)}`, "#5a3e22", 5) + L(`M${x} ${y}Q${n1(mx)} ${n1(my)} ${n1(ex)} ${n1(ey)}`, "#8d6644", 2.6);
  const n = Math.round(len / 11);
  for (let i = 0; i < n; i++) {
    const [lx, ly] = at((i + 0.7) / n);
    const s = i % 2 ? 1 : -1;
    out += leaf(n1(lx), n1(ly), n1(20 + q() * 13), n1(dir * 90 + s * (46 + q() * 26)), LEAFY[Math.floor(q() * 4)], 0.3, (q() - 0.5) * 0.3);
  }
  return `<g pointer-events="none">${out}</g>`;
}
/** 창으로 비스듬히 드는 햇살 */
const beam = (d: string, a = 0.2) => `<path d="${d}" fill="${vg("#fffbd6", "#fff6b8")}" opacity="${a}" pointer-events="none"/>`;

function wall(label: string, back: string, inner: string, front = "") {
  return svg(`${sceneDefs("th", LOOK)}
    ${plankWall()}
    <g pointer-events="none">${log(-8, -8, 816, 34, "#9a7048")}${boards(402, "#b07f4e", 8, 0.22)}${log(-10, 388, 820, 17, "#8a6240")}</g>
    ${back}${objects("th", inner)}${front}${finish("th", label, LOOK)}`);
}

/* ───────────────────────── 물건 그림 (2D·3D·창에서 같이 쓴다) ───────────────────────── */

/** 나무껍질을 벗긴 자리에 그은 키 재기 줄. 240×400 */
export function heightsArt() {
  const y = (cm: number) => n1(378 - (cm - 98) * 7.6);
  const line = (x0: number, x1: number, at: number, c: string) => `${L(`M${x0} ${at}H${x1}`, tone(c, -0.62), 8)}${L(`M${x0} ${at}H${x1}`, c, 4.6)}`;
  const text = (x: number, at: number, t: string, anchor: string, size = 18) => `<text x="${x}" y="${at}" font-size="${size}" font-weight="bold" text-anchor="${anchor}" fill="#3a2410">${t}</text>`;
  return `<path d="M12 12Q60 3 120 7T228 13Q237 104 231 202T227 388Q170 397 120 392T13 387Q4 304 10 202T12 12Z" fill="${hg("#d9b57c", "#f7e3b8", "#f3dcac", "#cfa86e")}" stroke="#5a3b1e" stroke-width="4"/>
    <g fill="none" stroke="#b98d52" stroke-width="1.5" opacity=".5"><path d="M34 60Q28 190 36 378M72 50Q80 200 70 384M160 48Q152 210 166 384M204 60Q212 220 202 378"/><ellipse cx="160" cy="214" rx="9" ry="19"/><ellipse cx="160" cy="214" rx="4" ry="10"/></g>
    ${sun(30, 34, 8)}${text(48, 41, "하루", "start", 20)}
    <path d="${starPath(210, 35, 13)}" fill="${HANA_N}" stroke="#16264e" stroke-width="1.6"/>${text(192, 41, "하나", "end", 20)}
    <path d="M120 54V384" stroke="#8a6236" stroke-width="1.6" stroke-dasharray="5 6"/>
    ${AGES.map((a, i) => `${line(20, 116, y(HARU_CM[i]), HARU_Y)}${line(124, 220, y(HANA_CM[i]), HANA_N)}${text(25, y(HARU_CM[i]) - 7, `${a}살`, "start")}${text(215, y(HANA_CM[i]) - 7, `${a}살`, "end")}`).join("")}`;
}

/** 나비 한 마리 (세어야 하는 것) */
const butterfly = (x: number, y: number, k: number, c: string, deg = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${k})">
    <path d="M0 -1C-3 -17 -21 -19 -21 -7C-21 3 -8 4 0 1C8 4 21 3 21 -7C21 -19 3 -17 0 -1Z" fill="${c}" stroke="#3a2414" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M0 1C-10 1 -17 8 -13 15C-8 20 -2 11 0 5C2 11 8 20 13 15C17 8 10 1 0 1Z" fill="${tone(c, 0.35)}" stroke="#3a2414" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="-12" cy="-8" r="3" fill="#fff"/><circle cx="12" cy="-8" r="3" fill="#fff"/>
    <path d="M0 -6V10" stroke="#3a2414" stroke-width="4" stroke-linecap="round"/><path d="M0 -7Q-2 -15 -7 -17M0 -7Q2 -15 7 -17" fill="none" stroke="#3a2414" stroke-width="1.8" stroke-linecap="round"/></g>`;
/** 멀리 나는 새 (세면 안 되는 것) */
const bird = (x: number, y: number, k = 1, c = "#4a5a70") => L(`M${x - 11 * k} ${y - 3 * k}Q${x - 5 * k} ${y - 9 * k} ${x} ${y}Q${x + 5 * k} ${y - 9 * k} ${x + 11 * k} ${y - 3 * k}`, c, 2.8 * k);
const tulip = (x: number, y: number, c: string, k = 1) => `${L(`M${x} ${y}V${y - 15 * k}M${x} ${y - 4 * k}Q${x + 7 * k} ${y - 7 * k} ${x + 8 * k} ${y - 13 * k}`, "#4a9a3a", 2.6 * k)}${F(`M${x - 6 * k} ${y - 26 * k}L${x - 2.5 * k} ${y - 21 * k}L${x} ${y - 27 * k}L${x + 2.5 * k} ${y - 21 * k}L${x + 6 * k} ${y - 26 * k}Q${x + 7 * k} ${y - 14 * k} ${x} ${y - 14 * k}Q${x - 7 * k} ${y - 14 * k} ${x - 6 * k} ${y - 26 * k}Z`, c, tone(c, -0.45), 1.3)}`;
/** 그림 속 아이 (발끝이 y) */
const kid = (x: number, y: number, c: string, girl: boolean, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${girl ? O(-11, -33, 4.6, "#5a3a22") + O(11, -33, 4.6, "#5a3a22") : ""}${O(0, -33, 10, "#5a3a22")}${O(0, -30, 8.6, "#ffdcb4")}${O(-3.2, -30, 1.3, "#3a2414")}${O(3.2, -30, 1.3, "#3a2414")}${L("M-3 -26Q0 -23 3 -26", "#c0504a", 1.5)}${L("M-3.5 -5V0M3.5 -5V0", "#5a3a22", 3.4)}${F("M-6 -20H6L10 -5H-10Z", c)}${L("M-7 -17L-13 -9M7 -17L13 -9", "#ffdcb4", 3)}</g>`;

/** 아이들이 크레파스로 그린 하루 동안의 그림. d 는 DAY 의 번호. 240×180 */
export function drawingArt(d: number) {
  const Y = "#ffd23f";
  const ray = (cx: number, cy: number, r0: number, r1: number, from: number, to: number, n: number, c: string) => L(Array.from({ length: n }, (_, i) => { const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180; return `M${n1(cx + Math.cos(a) * r0)} ${n1(cy + Math.sin(a) * r0)}L${n1(cx + Math.cos(a) * r1)} ${n1(cy + Math.sin(a) * r1)}`; }).join(""), c, 3.6);
  // 앞에서부터 나비 수만큼만 그린다
  const flies: [number, number, string, number][][] = [
    [[38, 96, "#ff8ab0", -12], [118, 122, "#7cc0f4", 8], [204, 92, "#ffb23e", 14], [156, 22, "#b48af0", -8]],
    [[34, 66, "#ff8a4a", -10], [82, 38, "#b48af0", 12], [160, 72, "#ff8ab0", -6], [208, 50, "#ffe04a", 16], [198, 92, "#7cc0f4", -12]],
    [[104, 56, "#fff08a", -10], [150, 82, "#8fd4f8", 12], [28, 68, "#ffb0d0", -8], [196, 134, "#fff08a", 10], [150, 53, "#b8f08a", -12]],
    [[30, 86, "#ffb23e", 10], [104, 34, "#ff9ac0", -12], [148, 88, "#a8e07a", 8], [168, 50, "#8fd4f8", -10], [112, 78, "#fff08a", 12]],
  ];
  const scenes = [
    // 아침: 두 산 사이로 해가 반쯤 떠오른다
    () => `<rect width="240" height="150" fill="${vg("#bfe4f7", "#ffe6b8", "#ffd2a0")}"/>${ray(120, 68, 33, 45, -165, -15, 8, "#ff9a3a")}${O(120, 68, 27, Y, "#e8881a", 2.4)}${O(111, 60, 2, "#7a4a10")}${O(129, 60, 2, "#7a4a10")}
      ${F("M-6 122L66 30L132 122Z", "#7fb08a", "#4f7f5a", 2.4)}${F("M66 30L52 48L62 45L69 51L80 48Z", "#fff")}${F("M104 122L176 40L248 122Z", "#94c090", "#4f7f5a", 2.4)}${F("M176 40L163 55L173 52L180 57L189 55Z", "#fff")}
      ${F("M0 114Q60 100 120 112T240 108V150H0Z", "#8fcf62", "#5a9a3a", 2)}${bird(32, 26, 1)}${bird(212, 22, 0.9)}
      ${tulip(24, 146, "#e8584c")}${tulip(64, 144, "#f4c23a")}${tulip(162, 146, "#e8584c")}${tulip(222, 146, "#c07ae0")}`,
    // 한낮: 해가 한가운데 꼭대기에. 돗자리와 도시락
    () => `<rect width="240" height="150" fill="${vg("#6fc0f2", "#bfe8fb")}"/>${ray(120, 20, 26, 37, 0, 180, 9, "#ffae2e")}${O(120, 20, 21, Y, "#e8981a", 2.4)}${O(113, 17, 1.9, "#7a4a10")}${O(127, 17, 1.9, "#7a4a10")}${L("M113 24Q120 31 127 24", "#c0603a", 2)}
      ${cloud(44, 24, 0.5)}${F("M0 104Q70 92 130 102T240 96V150H0Z", "#86cc5a", "#5a9a3a", 2)}
      ${L("M28 116V92", "#8a5a34", 8)}${F("M28 98Q4 98 9 84Q12 72 28 76Q44 72 47 84Q52 98 28 98Z", "#5fae4a", "#3f7f34", 2)}
      ${F("M66 126H178L194 146H50Z", "#ff9f9f", "#c0504a", 2)}${L("M84 126L74 146M104 126L98 146M124 126V146M144 126L148 146M164 126L172 146", "#fff", 2.4)}
      ${kid(92, 138, "#f0b429", false, 1)}${kid(152, 138, "#3f5fa8", true, 1)}${slab(110, 124, 24, 13, "#c98a4a", { line: 1.5 })}${O(116, 125, 4, "#fff")}${O(127, 125, 4, "#e8584c")}
      ${tulip(200, 146, "#f4c23a")}${tulip(224, 144, "#e8584c")}`,
    // 저녁: 빨간 하늘, 지는 해, 집으로
    () => `<rect width="240" height="150" fill="${vg("#d9507a", "#ff8a4a", "#ffc85a")}"/>${ray(62, 104, 34, 46, -168, -12, 7, "#ffe07a")}${O(62, 104, 28, "#ff5a3a", "#c0361a", 2.4)}
      ${F("M0 106Q60 98 120 106T240 102V150H0Z", "#7a9a4a", "#4f6f30", 2)}
      ${F("M176 112V82H224V112Z", "#e8c08a", "#6a4326", 2.2)}${F("M168 84L200 58L232 84Z", "#a8443c", "#5a2420", 2.2)}<rect x="184" y="90" width="12" height="12" fill="#ffe98a" stroke="#6a4326" stroke-width="1.8"/><rect x="204" y="92" width="11" height="20" fill="#8a5a34"/>${L("M214 62Q220 52 212 46Q206 38 216 30", "#fff0e0", 4)}
      ${F("M120 150Q150 128 208 113L215 113Q176 130 166 150Z", "#e8c890")}
      ${kid(106, 142, "#f0b429", false, 1)}${kid(132, 142, "#3f5fa8", true, 1)}
      ${bird(24, 30, 1, "#5a2a3a")}${bird(50, 44, 0.8, "#5a2a3a")}${bird(148, 26, 1, "#5a2a3a")}${bird(174, 38, 0.8, "#5a2a3a")}${bird(76, 22, 0.8, "#5a2a3a")}${tulip(26, 146, "#ffd0e0")}`,
    // 밤: 달과 별
    () => `<rect width="240" height="150" fill="${vg("#1c2a62", "#34509a", "#5a78bc")}"/>${F("M46 14A20 20 0 1 0 66 44A16 16 0 0 1 46 14Z", "#ffe98a", "#d9b03a", 1.6)}
      ${[[84, 62, 6], [70, 24, 5], [134, 20, 7], [198, 24, 8], [222, 40, 5], [184, 70, 5]].map(([x, y, r]) => `<path d="${starPath(x, y, r)}" fill="#fff2a0"/>`).join("")}
      ${F("M0 112Q60 98 120 110T240 106V150H0Z", "#3f7a5a", "#24523c", 2)}${L("M196 142V98", "#6a4326", 13)}${F("M196 104Q160 106 166 88Q170 74 196 80Q222 74 226 88Q232 106 196 104Z", "#4a9a52", "#2c6636", 2)}
      ${F("M178 122V100H214V122Z", "#d9a466", "#5a3a20", 2)}${F("M172 102L196 86L220 102Z", "#b8483c", "#5a2420", 2)}<rect x="188" y="106" width="15" height="11" fill="#ffe98a" stroke="#5a3a20" stroke-width="1.6"/>
      ${kid(54, 142, "#f0b429", false, 1)}${kid(84, 142, "#3f5fa8", true, 1)}${tulip(122, 146, "#c8a8f0")}${tulip(140, 144, "#f0a8c0")}`,
  ];
  return `<rect width="240" height="180" fill="${dg("#fffdf6", "#f4ead2")}"/>${clip(`thDr${d}`, `<rect x="7" y="7" width="226" height="138" rx="3"/>`, scenes[d]() + flies[d].slice(0, DAY[d].butterflies).map(([x, y, c, r]) => butterfly(x, y, 0.62, c, r)).join(""))}
    <rect x="7" y="7" width="226" height="138" rx="3" fill="none" stroke="#5a3a22" stroke-width="1.6" opacity=".6"/>
    <text x="120" y="168" font-size="15.5" font-weight="bold" text-anchor="middle" fill="#4a3018">${DAY[d].caption}</text>`;
}

/** 장난감 기차 한 칸. (x, y) = 왼쪽 바퀴 밑, w = 폭 */
export function carArt(x: number, y: number, w: number, c: string) {
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1((w / 60) * 100) / 100})"><rect x="-7" y="-15" width="11" height="5" rx="2" fill="#4a3424"/><rect x="2" y="-45" width="56" height="35" rx="5" fill="${vg(tone(c, 0.24), c, tone(c, -0.2))}" stroke="${ink(c)}" stroke-width="2"/>
    <path d="M-1 -44Q0 -53 9 -53H51Q60 -53 61 -44Z" fill="${vg(tone(c, 0.05), tone(c, -0.3))}" stroke="${ink(c)}" stroke-width="2" stroke-linejoin="round"/>
    ${[9, 34].map((wx) => `<rect x="${wx}" y="-39" width="17" height="15" rx="3" fill="${vg("#fffbe0", "#ffe79a")}" stroke="${ink(c)}" stroke-width="1.7"/>`).join("")}<path d="M4 -18H56" stroke="#fff" stroke-width="2.6" opacity=".55"/>
    ${[16, 44].map((wx) => `<circle cx="${wx}" cy="-7" r="7" fill="${ball("#5a4030")}" stroke="#2a1a10" stroke-width="1.8"/><circle cx="${wx}" cy="-7" r="2.3" fill="#f0c860"/>`).join("")}</g>`;
}
/** 기관차 (왼쪽을 본다). 폭 84 를 w 에 맞춘다. open 이면 뒤쪽 지붕이 열렸다 */
export function locoArt(x: number, y: number, w: number, open = false, gift = false) {
  const c = "#34508e";
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1((w / 84) * 100) / 100})">
    ${gift ? `${glow(65, -62, 30, "#ffe9a0", 0.9)}<rect x="66" y="-74" width="13" height="24" rx="1.5" fill="${dg("#fff6dc", "#e9d3a0")}" stroke="#a5813f" stroke-width="1.5" transform="rotate(10 72 -62)"/><rect x="53" y="-69" width="11" height="22" rx="4" fill="${hg("#b8783a", "#eab876", "#8a5424")}" stroke="#4a2a10" stroke-width="1.7"/><rect x="55.5" y="-64" width="6" height="4" rx="1" fill="#3a2010"/>` : ""}
    <path d="M2 -10L12 -22V-10Z" fill="#c23a34" stroke="#4a1410" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="8" y="-42" width="44" height="30" rx="9" fill="${vg(tone(c, 0.4), c, tone(c, -0.32))}" stroke="#141f3c" stroke-width="2"/><path d="M22 -41.5V-12.5M38 -41.5V-12.5" stroke="#f0c860" stroke-width="3"/>
    <path d="M14 -42L12 -60H28L26 -42Z" fill="${hg("#8a2a26", "#e8604e", "#8a2a26")}" stroke="#4a1410" stroke-width="1.8"/><rect x="9" y="-64" width="22" height="6" rx="2.5" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.5"/><path d="M33 -42Q34 -51 40 -51Q46 -51 47 -42Z" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.5"/>
    <rect x="50" y="-54" width="32" height="42" rx="3" fill="${vg(tone(c, 0.2), tone(c, -0.2))}" stroke="#141f3c" stroke-width="2"/>${gift || !open ? "" : `<rect x="53" y="-54" width="26" height="6" fill="#0d1428"/>`}<rect x="57" y="-45" width="18" height="16" rx="3" fill="${vg("#fffbe0", "#ffe79a")}" stroke="#141f3c" stroke-width="1.8"/>
    <g${open ? ` transform="rotate(38 84 -55)"` : ""}><path d="M46 -54Q47 -62 56 -62H77Q86 -62 87 -54Z" fill="${vg("#e8604e", "#a03028")}" stroke="#4a1410" stroke-width="2" stroke-linejoin="round"/></g>
    <circle cx="8" cy="-30" r="5" fill="${ball("#ffe27a")}" stroke="#5a3e12" stroke-width="1.6"/>
    ${[[17, 6], [35, 6], [65, 10]].map(([wx, r]) => `<circle cx="${wx}" cy="${-r}" r="${r}" fill="${ball("#c23a34")}" stroke="#3a100c" stroke-width="1.9"/><circle cx="${wx}" cy="${-r}" r="${r * 0.32}" fill="#f0c860"/>`).join("")}<path d="M17 -6H65" stroke="#d8dce4" stroke-width="2.6" stroke-linecap="round"/></g>`;
}

/** 찢어진 자리의 톱니선 (그림은 480×220) */
const TEAR = Array.from({ length: 12 }, (_, i) => [249 + (i % 2 ? 8 : -6) + ((i * 7) % 5) - 2, i * 20] as const);
/** 「내가 꼭 탈 기차!」 그림의 왼쪽 반 / 오른쪽 반 */
export function posterHalfArt(side: "L" | "R") {
  const edge = TEAR.map(([x, y]) => `${x} ${y}`).join("L");
  const shape = side === "L" ? `M0 0L${edge}L0 220Z` : `M480 0L${edge}L480 220Z`;
  const dots = [[30, 66, 4], [66, 92, 3], [212, 26, 5], [180, 78, 4], [120, 84, 3], [286, 40, 4], [320, 78, 5], [372, 86, 3], [452, 76, 5], [412, 66, 4], [226, 88, 3]];
  const night = `<rect width="480" height="220" fill="${vg("#22306e", "#33509c", "#5472b8")}"/>
    ${dots.map(([x, y, r]) => `<path d="${starPath(x, y, r * 1.6)}" fill="#fff0a8"/>`).join("")}
    <path d="M0 180Q120 172 240 178T480 176V220H0Z" fill="${vg("#3f7a58", "#2c5a40")}"/>
    ${L("M0 176H480", "#1a1410", 6)}${L("M0 175H480", "#c8ccd4", 2.6)}${Array.from({ length: 24 }, (_, i) => `<rect x="${i * 20 + 4}" y="178" width="11" height="5" fill="#6a4628"/>`).join("")}
    ${cloud(66, 104, 0.32)}${cloud(108, 92, 0.42)}
    ${locoArt(14, 174, 86)}${TRAIN_ORDER.map((c, i) => carArt(106 + i * 74, 174, 66, CAR[c][1])).join("")}
    ${TRAIN_ORDER.map((c, i) => `<text x="${139 + i * 74}" y="209" font-size="22" font-weight="bold" text-anchor="middle" fill="#fff8dc" stroke="#12331f" stroke-width="4" paint-order="stroke">${CAR[c][0]}</text>`).join("")}
    <text x="20" y="46" font-size="25" font-weight="bold" fill="#ffe98a" stroke="#16204a" stroke-width="4" paint-order="stroke">내가 꼭 탈 기차!</text>
    <text x="462" y="42" font-size="20" font-weight="bold" text-anchor="end" fill="#fff" stroke="#16204a" stroke-width="4" paint-order="stroke">밤하늘 기차 — 하나</text>`;
  return `${clip(`thPo${side}`, `<path d="${shape}"/>`, `${night}<rect x="3" y="3" width="474" height="214" fill="none" stroke="#fff6e0" stroke-width="7"/>`)}<path d="M${edge}" fill="none" stroke="#fffaf0" stroke-width="3.4" stroke-linejoin="round"/>`;
}
const tape = (x: number, y: number, deg: number) => `<rect x="${x - 17}" y="${y - 7}" width="34" height="14" fill="#fff3b8" opacity=".85" stroke="#cdb878" stroke-width="1" transform="rotate(${deg} ${x} ${y})"/>`;
/** 벽에 붙은 그림. 반쪽만 있거나 온전하거나 */
export const posterArt = (whole: boolean) => `${whole ? "" : `<rect x="238" y="4" width="238" height="212" fill="#ffeec4" opacity=".34"/><path d="M256 4H476V216H256" fill="none" stroke="#7a5630" stroke-width="2" stroke-dasharray="7 7" opacity=".7"/>`}${posterHalfArt("L")}${whole ? posterHalfArt("R") + tape(250, 62, 4) + tape(249, 158, -5) + tape(466, 12, 40) : ""}${tape(14, 12, -40)}${tape(16, 208, 38)}`;

/** 종이컵. (x, y) = 밑바닥 가운데. 하나 것은 남색 별, 하루 것은 노랑 해 */
export function cupArt(x: number, y: number, k: number, who: "haru" | "hana") {
  const c = who === "haru" ? HARU_Y : HANA_N;
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})"><path d="M-21 -52H21L14 0Q0 4 -14 0Z" fill="${hg(tone(c, -0.18), tone(c, 0.24), tone(c, -0.3))}" stroke="${ink(c)}" stroke-width="2.2" stroke-linejoin="round"/>
    ${who === "haru" ? sun(0, -26, 7.5, "#fff3b0", "#c06a1a") : `<path d="${starPath(0, -26, 11)}" fill="#ffe98a"/><circle cx="-12" cy="-40" r="1.7" fill="#fff"/><circle cx="12" cy="-14" r="1.7" fill="#fff"/><circle cx="13" cy="-41" r="1.4" fill="#fff"/>`}
    <ellipse cx="0" cy="-52" rx="22" ry="5.5" fill="#fffaf0" stroke="${ink(c)}" stroke-width="2"/><ellipse cx="0" cy="-51.5" rx="17" ry="3.4" fill="${tone(c, -0.45)}"/></g>`;
}

/** 하루 할아버지: 초록 모자, 주황 목도리, 보라 외투 */
const haruArt = (x: number, y: number, k: number, cup = false) =>
  `<g transform="translate(${x} ${y}) scale(${k})">
    ${L("M-8 -10V-2M8 -10V-2", "#4a3a34", 7)}${F("M-16 -66Q0 -72 16 -66L23 -8H-23Z", vg("#9a6cc0", "#6a4490"), "#43275f", 1.6)}${L("M0 -60V-10", "#55357a", 1.6)}
    ${O(0, -84, 18, "#ffdcb8")}${F("M-15 -80Q-16 -60 0 -58Q16 -60 15 -80Q8 -72 0 -74Q-8 -72 -15 -80Z", "#f6f3ee")}
    ${F("M-20 -92H20L14 -96V-110Q0 -118 -14 -110V-96Z", vg("#5fae66", "#357a44"), "#1f4a2a", 1.6)}
    ${O(-6, -85, 2, "#3a2414")}${O(6, -85, 2, "#3a2414")}${L("M-5 -72Q0 -68 5 -72", "#b04a40", 2)}
    ${F("M-15 -66Q0 -56 15 -66L14 -59Q0 -50 -14 -59Z", "#f08a34")}${F("M6 -60L14 -62L16 -40L8 -40Z", "#e07a28")}
    ${cup ? `${L("M-15 -58L-30 -62L-22 -80", "#7a50a4", 7)}<g transform="translate(-34 -84) rotate(-78)">${cupArt(0, 14, 0.46, "haru")}</g>` : L("M-16 -60L-25 -38", "#7a50a4", 7)}${L("M16 -60L27 -82", "#7a50a4", 7)}${O(28, -86, 4.5, "#ffdcb8")}</g>`;

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const f = s.flags;
  const q = rng(23);
  // 방을 뚫고 지나가는 굵은 나무
  const bark = Array.from({ length: 17 }, (_, i) => { const x = 92 + i * 10.6; return `M${n1(x)} ${n1(q() * 60)}Q${n1(x + (q() - 0.5) * 16)} ${n1(110 + q() * 60)} ${n1(x + (q() - 0.5) * 7)} ${n1(220 + q() * 90)}T${n1(x + (x - 178) * 0.32)} ${n1(388)}`; }).join("");
  const trunk = `${ground(180, 404, 150, 11)}
    <path d="M250 78Q340 62 430 -16H486Q376 84 262 134Z" fill="${vg(tone(BARK, 0.16), tone(BARK, -0.24))}" stroke="${ink(BARK)}" stroke-width="2.6"/>
    <path d="M100 236Q56 226 -6 236V214Q58 200 102 202Z" fill="${vg(tone(BARK, 0.2), tone(BARK, -0.26))}" stroke="${ink(BARK)}" stroke-width="2.6"/>
    <path d="M86 -4C82 120 96 240 86 326C80 372 60 392 34 405H326C300 392 280 372 274 326C264 240 280 120 274 -4Z" fill="${hg(tone(BARK, -0.4), tone(BARK, 0.06), tone(BARK, 0.24), BARK, tone(BARK, -0.44))}" stroke="${ink(BARK)}" stroke-width="3"/>
    <path d="${bark}" fill="none" stroke="${tone(BARK, -0.52)}" stroke-width="2.6" opacity=".55" stroke-linecap="round"/><path d="${bark}" transform="translate(3 2)" fill="none" stroke="${tone(BARK, 0.4)}" stroke-width="1.3" opacity=".5"/>`;
  const nest = `<g data-hotspot="nest"><rect x="6" y="158" width="78" height="66" fill="transparent"/>
      ${[[28, 0], [45, 1], [61, 2]].map(([x, i]) => `${O(x, 184 - (i === 1 ? 6 : 0), 11, ball(["#f7d24a", "#ffdf6a", "#f2c43a"][i]), "#8a6212", 1.6)}${O(x - 4, 181 - (i === 1 ? 6 : 0), 1.7, "#2a1a10")}${O(x + 4, 181 - (i === 1 ? 6 : 0), 1.7, "#2a1a10")}${F(`M${x - 4} ${185 - (i === 1 ? 6 : 0)}L${x} ${182 - (i === 1 ? 6 : 0)}L${x + 4} ${185 - (i === 1 ? 6 : 0)}L${x} ${191 - (i === 1 ? 6 : 0)}Z`, "#f0803a", "#8a3a10", 1)}`).join("")}
      <path d="M8 190Q44 204 82 190Q80 218 45 220Q10 218 8 190Z" fill="${vg("#b98a50", "#7a5228")}" stroke="#4a2f14" stroke-width="2"/>
      ${L("M12 198L40 208M24 194L58 214M50 202L78 196M34 216L70 204M16 206L30 216M62 196L74 208", "#d9b071", 1.8)}${L("M6 192L18 200M80 190L72 202M40 220L52 212", "#4a2f14", 1.6)}</g>`;
  // 빨간 바둑무늬 커튼
  const check = pattern("thChk", 16, 16, `<rect width="16" height="16" fill="#fffaf0"/><path d="M0 0H8V16H0ZM0 0H16V8H0Z" fill="#e2574c" opacity=".42"/>`);
  const drapes = [1, -1].map((s) => {
    const X = (d: number) => (s > 0 ? 340 + d : 580 - d);
    const shape = `M${X(0)} 80H${X(66)}Q${X(58)} 140 ${X(22)} 178L${X(34)} 236H${X(0)}Z`;
    return `<path d="${shape}" fill="#fff"/><path d="${shape}" fill="${check}" stroke="#7a2a20" stroke-width="2" stroke-linejoin="round"/>${L(`M${X(18)} 84Q${X(18)} 140 ${X(9)} 174M${X(40)} 84Q${X(38)} 136 ${X(15)} 174M${X(12)} 186L${X(14)} 232`, "#b8483c", 1.8)}<path d="M${X(-3)} 172H${X(27)}V183H${X(-3)}Z" fill="${vg("#ffe07a", "#e0a838")}" stroke="#7a5210" stroke-width="1.5"/>`;
  }).join("");
  // 창 너머 숲 사이로 저택 지붕이 조그맣게
  const manor = `<g transform="translate(410 170) scale(.5)"><path d="M-30 8V-24H30V8Z" fill="#8a7aa8"/><path d="M-38 -22L-16 -42H16L38 -22Z" fill="#7a4a62"/><path d="M-8 -30V-56H8V-30Z" fill="#9a8ab8"/><path d="M-13 -55L0 -76L13 -55Z" fill="#8a5270"/></g>`;
  const window = `<g data-hotspot="window">
      ${forest("thNw", 352, 96, 216, 142, { seed: 5, base: 0.6, more: manor })}
      <path d="M352 238L352 170L420 96H470L372 238Z" fill="#fff" opacity=".14"/>
      ${wood(454, 96, 9, 142, "#a87444", { dir: "v", r: 0 })}${wood(352, 162, 216, 9, "#a87444", { r: 0 })}
      ${wood(334, 80, 252, 18, "#b98250", { r: 3, gloss: 0.5 })}${wood(334, 96, 18, 144, "#b98250", { dir: "v", r: 1 })}${wood(568, 96, 18, 144, "#b98250", { dir: "v", r: 1 })}${wood(326, 236, 268, 16, "#c08a56", { r: 3, gloss: 0.5 })}${drapes}
    </g>`;
  const sign = `<g data-hotspot="sign">
      ${L("M640 96L692 62L744 96", "#6a4a28", 4)}${L("M640 96L692 62L744 96", "#e8d2a0", 1.8)}${knob(692, 62, 5, "#8a8f98")}
      ${wood(616, 94, 152, 108, "#a56f3e", { r: 6, gloss: 0.45 })}<path d="M616 130H768M616 166H768" stroke="#5a3717" stroke-width="1.8" opacity=".6"/>
      <text x="692" y="124" font-size="21" font-weight="bold" text-anchor="middle" fill="#fff6d8" stroke="#4a2b10" stroke-width="3.5" paint-order="stroke">비밀 기지</text>
      ${sun(646, 148, 7)}<text x="664" y="154" font-size="17" font-weight="bold" fill="#ffe28a">하루</text><path d="${starPath(716, 148, 10)}" fill="#a9c6ff" stroke="#1c2f62" stroke-width="1.4"/><text x="730" y="154" font-size="17" font-weight="bold" fill="#cfe0ff">하나</text>
      <text x="692" y="190" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffd0c0">어른 출입 금지!</text></g>`;
  const band = (x: number, y: number, h: number) => `<rect x="${x}" y="${y}" width="13" height="${h}" fill="${metal("#c8963c")}" stroke="#5a3e12" stroke-width="1.6"/><circle cx="${x + 6.5}" cy="${y + 9}" r="2.2" fill="#fff0b8"/><circle cx="${x + 6.5}" cy="${y + h - 9}" r="2.2" fill="#fff0b8"/>`;
  const C = "#a5622e";
  const chest = f.chestOpen
    ? `${ground(520, 404, 118)}<path d="M424 322Q428 262 448 256H592Q612 262 616 322Z" fill="${vg("#7a4420", "#5a3014")}" stroke="#321a08" stroke-width="2.6"/><path d="M434 318Q438 272 454 267H586Q602 272 606 318Z" fill="${vg("#2b3f80", "#1c2b5c")}"/>
       ${[[470, 284], [520, 278], [572, 286], [496, 300], [548, 300]].map(([x, y]) => `<path d="${starPath(x, y, 6)}" fill="#ffe08a" opacity=".85"/>`).join("")}
       <g transform="rotate(-4 578 300)">${paper(556, 276, 40, 44, "#fff3d0")}<path d="M563 286h26M563 293h22M563 300h26M563 307h15" stroke="#7a5a30" stroke-width="1.8"/></g>
       <rect x="424" y="316" width="192" height="24" fill="${vg("#1c0e04", "#4a2a12")}"/>
       ${f.cupHanaTaken ? "" : `${glow(500, 304, 58, "#ffe9a0", 0.9)}${L("M508 322Q540 330 532 314Q526 302 546 316", "#fff6dc", 2.6)}${cupArt(500, 334, 1.05, "hana")}`}
       ${wood(414, 334, 212, 68, C, { r: 4 })}<path d="M414 356H626M414 379H626" stroke="#321a08" stroke-width="1.8" opacity=".6"/>${band(438, 332, 72)}${band(589, 332, 72)}`
    : `${ground(520, 404, 118)}${wood(414, 322, 212, 80, C, { r: 4 })}<path d="M414 348H626M414 375H626" stroke="#321a08" stroke-width="1.8" opacity=".6"/>
       <path d="M410 324Q414 278 458 272H582Q626 278 630 324Z" fill="${vg(tone(C, 0.34), C, tone(C, -0.22))}" stroke="#321a08" stroke-width="2.6"/><path d="M410 324Q414 278 458 272H582Q626 278 630 324Z" fill="${grain("h")}"/><path d="M420 310Q428 284 460 279H580" fill="none" stroke="#fff" stroke-width="2.2" opacity=".45"/>
       ${band(438, 277, 125)}${band(589, 277, 125)}<rect x="408" y="318" width="224" height="10" rx="2" fill="${metalV("#c8963c")}" stroke="#5a3e12" stroke-width="1.6"/>
       <path d="${starPath(520, 338, 35, 0.52)}" fill="${metalV("#eebf52")}" stroke="#5a3e12" stroke-width="2.4" stroke-linejoin="round"/>${keyhole(520, 340, 1.15, "#c8963c")}`;
  const lantern = `<g data-hotspot="lantern">${ground(716, 404, 58)}
      ${wood(668, 344, 96, 58, "#b8854f", { r: 2 })}<path d="M668 363H764M668 382H764" stroke="#5a3717" stroke-width="2.2" opacity=".7"/>${bevel(674, 350, 10, 46, "#a4713e", 2, true, null)}${bevel(748, 350, 10, 46, "#a4713e", 2, true, null)}
      ${L("M700 296Q716 268 732 296", "#4a4f5a", 4)}<path d="M698 300H734L728 290H704Z" fill="${metalV("#7a94b8")}" stroke="#2a3648" stroke-width="1.8"/><rect x="700" y="300" width="32" height="36" fill="${dg("#e8f4fa", "#b8d4e4")}" stroke="#2a3648" stroke-width="2"/><path d="${starPath(716, 318, 11)}" fill="#ffd95a" stroke="#a87a1a" stroke-width="1.5"/><rect x="694" y="335" width="44" height="9" rx="2.5" fill="${metalV("#7a94b8")}" stroke="#2a3648" stroke-width="1.8"/></g>`;
  return wall("북쪽 · 키 재는 나무", window, `
    ${trunk}
    <g data-hotspot="heights"><g transform="translate(101 108) scale(.65)">${heightsArt()}</g></g>
    ${nest}${sign}
    <g data-hotspot="chest">${chest}</g>${lantern}`,
    `${beam("M352 240H568L690 470H300Z", 0.16)}${spray(330, 58, 120, 1, 6)}${spray(40, 30, 96, 1, 9)}${bunting(286, 806, 34, 17, 10, 1)}${spray(806, 44, 90, -1, 4)}`);
}

function eastScene(s: GameState) {
  const f = s.flags;
  const order = cars(s);
  // 장난감 상자: 빨강 노랑 초록 파랑 판을 이어 붙였다
  const panels = (y: number, h: number) => ["#e0584c", "#f2bd3c", "#4fa862", "#4a86d8"].map((c, i) => wood(554 + i * 48, y, 48, h, c, { r: 0, dir: "v", line: 1.6 })).join("");
  const marks = (y: number) => `${sun(578, y, 8, "#fff3b0", "#8a2a20")}<path d="${starPath(722, y, 13)}" fill="#eaf2ff" stroke="#1f3f7a" stroke-width="1.6"/>`;
  const plate = `<rect x="612" y="334" width="76" height="34" rx="5" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="2"/>${[0, 1, 2, 3].map((i) => `<rect x="${617 + i * 17}" y="339" width="15" height="24" rx="2" fill="${vg("#cfc4a8", "#fffaf0", "#cfc4a8")}" stroke="#5a3e12" stroke-width="1.3"/><text x="${624.5 + i * 17}" y="357" font-size="16" font-weight="bold" text-anchor="middle" fill="#3a2410">0</text>`).join("")}`;
  const toybox = f.toyOpen
    ? `${ground(650, 404, 116)}<path d="M550 306L562 240H738L750 306Z" fill="${vg("#d98a4a", "#b0672e")}" stroke="#4a2a10" stroke-width="2.6" stroke-linejoin="round"/><path d="M562 300L572 248H728L738 300Z" fill="${vg("#8a4a20", "#6a3614")}"/>
       <rect x="554" y="300" width="192" height="22" fill="${vg("#200f05", "#52301a")}"/>
       ${O(594, 300, 23, ball("#e8584c"), "#6a1a14", 2)}${L("M574 292Q594 304 616 294", "#fff", 4)}
       ${O(706, 296, 21, "#b9824a", "#5a3616", 2)}${O(691, 280, 7.5, "#b9824a", "#5a3616", 2)}${O(721, 280, 7.5, "#b9824a", "#5a3616", 2)}${O(700, 294, 2.2, "#2a1608")}${O(712, 294, 2.2, "#2a1608")}<ellipse cx="706" cy="302" rx="6.5" ry="5" fill="#f0d2a4"/>${O(706, 300, 2.3, "#2a1608")}
       ${f.halfTaken ? "" : `${glow(650, 280, 62, "#ffe9a0", 0.95)}<g transform="translate(622 238) rotate(-7) scale(.3)"><g transform="translate(-246 0)">${posterHalfArt("R")}</g></g>`}
       ${panels(318, 84)}<rect x="548" y="314" width="204" height="12" rx="3" fill="${vg("#d99a5a", "#a5692e")}" stroke="#4a2a10" stroke-width="2"/><rect x="548" y="392" width="204" height="11" rx="3" fill="${vg("#c0824a", "#8a5424")}" stroke="#4a2a10" stroke-width="2"/>${marks(356)}`
    : `${ground(650, 404, 116)}${panels(304, 98)}<rect x="544" y="282" width="212" height="26" rx="6" fill="${vg("#e2a566", "#b0702f")}" stroke="#4a2a10" stroke-width="2.6"/><rect x="546" y="284" width="208" height="22" rx="5" fill="${grain("h")}"/><path d="M552 287H748" stroke="#fff" stroke-width="2.2" opacity=".5"/>
       <rect x="548" y="392" width="204" height="11" rx="3" fill="${vg("#c0824a", "#8a5424")}" stroke="#4a2a10" stroke-width="2"/>${marks(352)}${plate}`;
  const train = `<g data-hotspot="toytrain"><rect x="104" y="240" width="370" height="66" fill="transparent"/>
      ${Array.from({ length: 19 }, (_, i) => `<rect x="${104 + i * 19.6}" y="300" width="11" height="6" rx="1" fill="#8a5a30" stroke="#4a2c12" stroke-width="1"/>`).join("")}<rect x="100" y="297" width="378" height="4.5" rx="2" fill="${metalV("#aab4c4")}" stroke="#3a424e" stroke-width="1.3"/>
      ${locoArt(108, 297, 74, !!f.trainDone, !!f.trainDone && !f.whistleTaken)}${order.map((c, i) => carArt(187 + i * 57, 297, 51, CAR[c][1])).join("")}</g>`;
  return wall("동쪽 · 장난감", `<g data-hotspot="porthole">
      ${forest("thEp", 582, 88, 136, 136, { seed: 12, base: 0.62, shape: `<circle cx="650" cy="156" r="64"/>` })}
      <circle cx="650" cy="156" r="71" fill="none" stroke="#4a2a10" stroke-width="21"/><circle cx="650" cy="156" r="71" fill="none" stroke="#c08a56" stroke-width="16"/><circle cx="650" cy="156" r="77" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/><path d="M650 92V220M586 156H714" stroke="#4a2a10" stroke-width="9"/><path d="M650 92V220M586 156H714" stroke="#b98250" stroke-width="5.5"/>
      ${[45, 135, 225, 315].map((a) => knob(n1(650 + Math.cos((a * Math.PI) / 180) * 71), n1(156 + Math.sin((a * Math.PI) / 180) * 71), 3.4, "#8a8f98")).join("")}</g>`, `
    <g data-hotspot="poster" transform="translate(90 70) scale(.765)">${posterArt(!!f.posterWhole)}</g>
    ${table(66, 318, 446, 402, TABLE, { depth: 14, thick: 15, leg: 19, apron: 18 })}
    ${train}
    <g data-hotspot="comics">${ground(290, 403, 70)}
      ${[["#e8584c", 236, 390, 104], ["#4a86d8", 244, 377, 98], ["#f2bd3c", 238, 364, 100], ["#4fa862", 250, 351, 92]].map(([c, x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="12" rx="2" fill="${vg(tone(c as string, 0.2), tone(c as string, -0.2))}" stroke="${ink(c as string)}" stroke-width="1.7"/><rect x="${(x as number) + (w as number) - 15}" y="${(y as number) + 2.5}" width="12" height="7" fill="#fff6e0"/><path d="M${(x as number) + 9} ${(y as number) + 6}h30" stroke="#fff" stroke-width="2.4" opacity=".8"/>`).join("")}</g>
    <g data-hotspot="toybox">${toybox}</g>`,
    `${beam("M596 200H708L650 470H400Z", 0.13)}${spray(806, 36, 118, -1, 15)}${spray(-6, 40, 82, 1, 12)}${bunting(-6, 584, 27, 6, 15, 3)}`);
}

function southScene(s: GameState) {
  const f = s.flags;
  // 먼 숲을 가르는 기찻길. 호루라기를 불면 기차 불빛이 다가온다
  const rails = `<path d="M196 214Q330 196 440 212T606 200" fill="none" stroke="#8a7452" stroke-width="13"/><path d="M196 214Q330 196 440 212T606 200" fill="none" stroke="#5a4630" stroke-width="13" stroke-dasharray="3 7"/><path d="M196 210Q330 192 440 208T606 196M196 218Q330 200 440 216T606 204" fill="none" stroke="#c8ccd2" stroke-width="2"/>
    ${f.whistled ? `${cloud(318, 150, 0.36)}${cloud(352, 136, 0.5)}<g transform="translate(262 206) rotate(-1) scale(1.02)">${glow(4, -30, 48, "#fff0a0", 0.95)}${locoArt(0, 0, 54)}${carArt(56, 0, 40, "#34508e")}${carArt(100, -2, 40, "#34508e")}${carArt(144, -4, 40, "#34508e")}</g>` : ""}`;
  const balusters = Array.from({ length: 9 }, (_, i) => { const x = 226 + i * 43; return `<path d="M${x - 5} 300H${x + 5}L${x + 3.5} 316L${x + 7} 344L${x + 3.5} 378L${x + 5} 392H${x - 5}L${x - 3.5} 378L${x - 7} 344L${x - 3.5} 316Z" fill="${hg("#8a5a30", "#dca56a", "#7a4c26")}" stroke="#432610" stroke-width="1.7"/>`; }).join("");
  const phone = f.phoneOn
    ? `${L("M372 262Q386 300 402 402", "#5a3a1c", 4)}${L("M372 262Q386 300 402 402", "#fff6dc", 2.2)}<g transform="translate(352 284) rotate(96)">${cupArt(0, 0, 0.98, "hana")}</g>`
    : "";
  const balcony = `<g data-hotspot="balcony">
      ${forest("thSb", 204, 62, 392, 342, { seed: 8, base: 0.42, more: rails })}
      ${wood(204, 386, 392, 18, "#b98250", { r: 0 })}${balusters}
      ${wood(196, 284, 408, 18, "#c48c56", { r: 5, gloss: 0.55 })}${phone}</g>
    ${log(178, 40, 28, 364)}${log(594, 40, 28, 364)}${log(168, 38, 464, 27)}
    ${[[206, 66, 34, 96], [594, 66, -34, 96]].map(([x, y, dx, dy]) => `<path d="M${x} ${y + dy}L${x + dx * 1.6} ${y}" stroke="${ink(BARK)}" stroke-width="13" stroke-linecap="round"/><path d="M${x} ${y + dy}L${x + dx * 1.6} ${y}" stroke="${tone(BARK, 0.1)}" stroke-width="9" stroke-linecap="round"/>`).join("")}`;
  // 도시락을 끌어 올리던 바구니
  const basket = `<g data-hotspot="basket"><rect x="506" y="64" width="62" height="140" fill="transparent"/>${L("M537 66V136", "#5a3a1c", 4.5)}${L("M537 66V136", "#e8d2a0", 2.2)}
      <circle cx="537" cy="80" r="13" fill="${metal("#a87444")}" stroke="#432610" stroke-width="2"/><circle cx="537" cy="80" r="4" fill="#e0b354" stroke="#432610" stroke-width="1.4"/>
      ${L("M513 162Q537 116 561 162", "#6a4622", 5)}${L("M513 162Q537 116 561 162", "#c99a58", 2.4)}
      <path d="M510 158H564L557 194Q537 200 517 194Z" fill="${pattern("thWeave", 12, 10, `<rect width="12" height="10" fill="#c58f4e"/><path d="M0 0H12V5H0Z" fill="#dcae6c"/><path d="M0 5H12M6 0V5M0 5V10M12 5V10" stroke="#7a4f22" stroke-width="1.2"/>`)}" stroke="#4a2c10" stroke-width="2.2"/><rect x="507" y="153" width="60" height="9" rx="4" fill="${vg("#e2b676", "#a8733a")}" stroke="#4a2c10" stroke-width="1.8"/>
      <path d="M520 156Q530 140 544 148Q556 146 558 156Z" fill="#f6f0e4" stroke="#b8483c" stroke-width="1.8"/></g>`;
  const scope = `<g data-hotspot="telescope">${ground(98, 404, 66)}
      ${[[98, 62], [98, 134], [98, 100]].map(([a, b]) => `<path d="M${a} 300L${b} 398" stroke="#432610" stroke-width="10" stroke-linecap="round"/><path d="M${a} 300L${b} 398" stroke="#c48c56" stroke-width="6" stroke-linecap="round"/>`).join("")}
      <g transform="translate(98 288) rotate(-20)"><rect x="-52" y="-13" width="46" height="26" rx="4" fill="${metalV("#e2574c")}" stroke="#4a120c" stroke-width="2.2"/><rect x="-8" y="-17" width="44" height="34" rx="4" fill="${metalV("#f2bd3c")}" stroke="#5a3e12" stroke-width="2.2"/><rect x="34" y="-22" width="40" height="44" rx="5" fill="${metalV("#4a86d8")}" stroke="#12305e" stroke-width="2.2"/><rect x="70" y="-19" width="7" height="38" rx="3" fill="${vg("#eaf8ff", "#9fd0ee")}" stroke="#12305e" stroke-width="1.8"/><rect x="-64" y="-9" width="13" height="18" rx="3" fill="#3a2414"/></g>${knob(98, 300, 9, "#c8963c")}</g>`;
  // 사다리 구멍: 아래 풀밭에서 하루가 사다리를 붙잡고 올려다본다
  const hole = "M646 414H752L786 482H636Z";
  const hatch = `<g data-hotspot="hatch"><path d="${hole}" fill="#5a3717"/>${clip("thHt", `<path d="M654 419H746L775 477H646Z"/>`, `<rect x="630" y="410" width="160" height="80" fill="${vg("#4f8f3e", "#8fcf5e")}"/>${[[660, 430], [672, 468], [752, 436], [764, 466], [700, 426]].map(([x, y]) => L(`M${x} ${y}l-3 -7M${x} ${y}l1 -8M${x} ${y}l4 -6`, "#3a7a30", 2)).join("")}
        <ellipse cx="712" cy="462" rx="28" ry="14" fill="#7a50a4" stroke="#43275f" stroke-width="2"/><ellipse cx="712" cy="456" rx="17" ry="9" fill="#f08a34"/><circle cx="712" cy="448" r="13" fill="#ffdcb8" stroke="#8a5a34" stroke-width="1.5"/><path d="M701 452Q712 468 723 452Q712 458 701 452Z" fill="#fff"/><circle cx="707.5" cy="447" r="1.7" fill="#2a1a10"/><circle cx="716.5" cy="447" r="1.7" fill="#2a1a10"/><path d="M698 441Q712 424 726 441Q712 447 698 441Z" fill="#46965a" stroke="#1f4a2a" stroke-width="1.7"/>`)}
      <path d="${hole}" fill="none" stroke="#3a200c" stroke-width="3"/><path d="M654 419H746L775 477H646Z" fill="none" stroke="#c48c56" stroke-width="4"/>
      ${[[668, 676], [730, 724]].map(([x, b]) => `<path d="M${x} 352L${b} 440" stroke="#432610" stroke-width="10" stroke-linecap="round"/><path d="M${x} 352L${b} 440" stroke="#dca56a" stroke-width="6" stroke-linecap="round"/>`).join("")}
      ${[372, 398, 424].map((y, i) => `<path d="M${670 + i * 2} ${y}H${728 - i * 2}" stroke="#432610" stroke-width="9" stroke-linecap="round"/><path d="M${670 + i * 2} ${y}H${728 - i * 2}" stroke="#e8b87c" stroke-width="5" stroke-linecap="round"/>`).join("")}</g>`;
  return wall("남쪽 · 난간", "", `${balcony}${basket}${scope}${hatch}`,
    `${beam("M208 66H590L640 498H110Z", 0.13)}${spray(-6, 36, 150, 1, 21)}${spray(806, 34, 150, -1, 22)}${bunting(-6, 806, 30, 5, 15, 2)}`);
}

function westScene(s: GameState) {
  const f = s.flags;
  // 줄에 집게로 매단 그림 네 장
  const ropeY = (x: number) => 66 + 15 * 4 * ((x - 40) / 540) * (1 - (x - 40) / 540);
  const drawings = HUNG.map((d, i) => {
    const x = 58 + i * 127;
    const y = n1(ropeY(x + 59));
    const deg = [-2.5, 1.5, -1.2, 2.4][i];
    return `<g data-hotspot="drawing" data-i="${i}" transform="rotate(${deg} ${x + 59} ${y})"><rect x="${x + 3}" y="${y + 5}" width="118" height="89" fill="#000" opacity=".2"/><g transform="translate(${x} ${y}) scale(.4917)">${drawingArt(d)}</g><rect x="${x}" y="${y}" width="118" height="88.5" fill="none" stroke="#7a5a34" stroke-width="1.6"/>
      ${[x + 22, x + 96].map((px) => `<rect x="${px - 4}" y="${y - 10}" width="8" height="21" rx="2" fill="${vg("#f4d49a", "#c0843e")}" stroke="#5a3616" stroke-width="1.3"/><path d="M${px - 4} ${y}h8" stroke="#5a3616" stroke-width="1.6"/>`).join("")}</g>`;
  }).join("");
  const rope = "M40 66Q310 96 580 66";
  const net = pattern("thNet", 17, 17, `<path d="M0 8.5L8.5 0L17 8.5L8.5 17Z" fill="none" stroke="#7a5426" stroke-width="3"/><path d="M0 8.5L8.5 0L17 8.5L8.5 17Z" fill="none" stroke="#f0dcae" stroke-width="1.7"/>`);
  const hammock = `<g data-hotspot="hammock">${ground(310, 404, 190, 8)}
      ${[0, 1, 2, 3, 4].map((i) => `${L(`M46 238L${96 + i * 5} ${270 + i * 9}`, "#7a5426", 3)}${L(`M574 238L${524 - i * 5} ${270 + i * 9}`, "#7a5426", 3)}${L(`M46 238L${96 + i * 5} ${270 + i * 9}`, "#ecd6a4", 1.3)}${L(`M574 238L${524 - i * 5} ${270 + i * 9}`, "#ecd6a4", 1.3)}`).join("")}
      <path d="M92 268Q310 352 528 268L506 310Q310 420 114 310Z" fill="#b98a4e" opacity=".42"/>
      <path d="M118 262Q122 244 142 246L196 262Q212 270 206 288L198 316Q160 312 124 292Z" fill="${dg("#5a80cc", "#33539c")}" stroke="#182c5c" stroke-width="2.4" stroke-linejoin="round"/><path d="${starPath(162, 282, 15)}" fill="#ffe28a" stroke="#a87a1a" stroke-width="1.4"/>
      <path d="M330 306Q420 296 500 276L516 292Q500 330 452 352Q392 372 326 366Q318 330 330 306Z" fill="${dg("#ffd968", "#eeab2c")}" stroke="#7a5210" stroke-width="2.2" stroke-linejoin="round"/>${sun(396, 330, 9, "#fff6c8", "#c0801a")}${sun(462, 312, 8, "#fff6c8", "#c0801a")}<path d="M334 362Q396 368 452 346T510 296" fill="none" stroke="#fff" stroke-width="2.2" stroke-dasharray="5 5" opacity=".7"/>
      <path d="M92 268Q310 352 528 268L506 310Q310 420 114 310Z" fill="${net}"/><path d="M92 268Q310 352 528 268" fill="none" stroke="#5a3a16" stroke-width="7"/><path d="M92 268Q310 352 528 268" fill="none" stroke="#e8cf9a" stroke-width="4"/><path d="M114 310Q310 420 506 310" fill="none" stroke="#5a3a16" stroke-width="6"/><path d="M114 310Q310 420 506 310" fill="none" stroke="#e8cf9a" stroke-width="3.4"/>
      ${wood(86, 258, 11, 60, "#c48c56", { dir: "v", r: 4 })}${wood(523, 258, 11, 60, "#c48c56", { dir: "v", r: 4 })}</g>`;
  const R = "#d2523f";
  const body = "#e6b878";
  const bird = f.birdOpen
    ? `<rect x="640" y="212" width="104" height="114" fill="${vg("#241207", "#5a3a20")}" stroke="#432610" stroke-width="2"/>${L("M646 320Q690 306 738 320", "#c9a058", 5)}${f.cupHaruTaken ? "" : `${glow(692, 284, 56, "#fff0a8", 0.95)}${cupArt(692, 316, 1.12, "haru")}`}
       <path d="M640 212L612 226V336L640 326Z" fill="${hg(tone(body, -0.1), tone(body, -0.34))}" stroke="#432610" stroke-width="2.2" stroke-linejoin="round"/><ellipse cx="626" cy="250" rx="5" ry="13" fill="#2a1508"/>`
    : `${wood(640, 212, 104, 114, body, { r: 2, dir: "v" })}${[666, 692, 718].map((x) => `<path d="M${x} 212V326" stroke="#7a5228" stroke-width="1.7" opacity=".65"/>`).join("")}
       <circle cx="692" cy="240" r="18" fill="#7a4a22" stroke="#432610" stroke-width="2"/><circle cx="692" cy="241" r="13.5" fill="#1d0e05"/>${L("M692 264V272", "#7a4a22", 7)}${knob(692, 266, 5, "#c48c56")}
       <rect x="657" y="282" width="70" height="34" rx="5" fill="${metalV("#d2d8e0")}" stroke="#2f3a48" stroke-width="2"/>${[0, 1, 2].map((i) => `<rect x="${662 + i * 21}" y="287" width="18" height="24" rx="2" fill="${vg("#cfc4a8", "#fffaf0", "#cfc4a8")}" stroke="#2f3a48" stroke-width="1.3"/><text x="${671 + i * 21}" y="305" font-size="17" font-weight="bold" text-anchor="middle" fill="#3a2410">0</text>`).join("")}`;
  const birdhouse = `<g data-hotspot="birdhouse">${ground(692, 404, 90)}
      <path d="M632 344Q634 382 616 402H768Q750 382 752 344Z" fill="${hg(tone(BARK, -0.36), tone(BARK, 0.16), tone(BARK, -0.4))}" stroke="${ink(BARK)}" stroke-width="2.6"/>${L("M650 356Q648 380 642 398M676 360Q676 384 672 400M706 360Q708 384 712 400M734 356Q736 380 742 398", tone(BARK, -0.5), 2.4)}
      <ellipse cx="692" cy="342" rx="61" ry="14" fill="${vg("#f0d3a0", "#d9b078")}" stroke="${ink(BARK)}" stroke-width="2.6"/><ellipse cx="692" cy="342" rx="42" ry="9" fill="none" stroke="#b08a50" stroke-width="1.6"/><ellipse cx="692" cy="342" rx="22" ry="4.5" fill="none" stroke="#b08a50" stroke-width="1.6"/>
      ${wood(630, 324, 124, 13, "#c08a50", { r: 3, gloss: 0.5 })}${bird}
      <path d="M692 128L774 210L758 226L692 162L626 226L610 210Z" fill="${vg(tone(R, 0.26), R, tone(R, -0.2))}" stroke="${ink(R)}" stroke-width="2.6" stroke-linejoin="round"/><path d="M642 213L692 164L742 213Z" fill="${vg(tone(body, 0.12), tone(body, -0.1))}" stroke="#432610" stroke-width="2"/><path d="M692 180C686 170 672 176 678 187Q682 194 692 202Q702 194 706 187C712 176 698 170 692 180Z" fill="#e2574c" stroke="#7a1a14" stroke-width="1.7"/>
      <path d="M622 210L692 141L762 210" fill="none" stroke="#fff" stroke-width="2.2" opacity=".4"/></g>`;
  return wall("서쪽 · 그림과 새집", "", `
    ${log(26, 24, 30, 380)}${log(564, 24, 30, 380)}
    <path d="${rope}" fill="none" stroke="#5a3a1c" stroke-width="4.4" pointer-events="none"/><path d="${rope}" fill="none" stroke="#f3e2bd" stroke-width="2.2" pointer-events="none"/>
    ${hammock}${drawings}${birdhouse}`,
    `${spray(806, 40, 130, -1, 31)}${spray(600, 30, 70, 1, 33)}`);
}

/* ───────────────────────── 창 ───────────────────────── */

/** 보물 상자에 들어 있던 규칙 쪽지 */
function showRules(ctx: Ctx) {
  ctx.play("paper");
  ctx.openModal(`<h3>비밀 기지 규칙</h3><div class="letter">
    <p style="margin-top:0"><b>혼자서는 못 연다. 꼭 둘이 같이!</b></p>
    <p>컵 하나는 내 거, 하나는 오빠 거.<br>실로 이어야 목소리가 들려!</p><p style="text-align:right;margin-bottom:0">— 하나</p></div>`);
}

/** 실 전화기로 하루와 이야기한다. 지금 할 일에 맞춰 말이 달라진다 */
function call(ctx: Ctx) {
  const f = ctx.state.flags;
  const talk = !f.toyOpen
    ? ["여보시오, 여보시오! 오, 잘 들리는구려!", "장난감 상자 비밀번호 말이오? 벽에 걸린 그림마다 <b>나비가 몇 마리</b>인지 세어 보시오.", "<b>아침</b> 그림부터 한낮, 저녁, <b>밤</b> 그림까지 차례대로!"]
    : !f.trainDone
      ? ["상자가 열렸소? 하하, 역시 손님이오!", "찢어진 그림은 우리가 다투다가 그만… 두 쪽을 다시 이어 주시겠소?", "장난감 기차도 그 그림이랑 똑같이 줄 세워 보시오."]
      : ["장난감 기차가 저 혼자 달렸다고? 그 소리, 오십 년 만이구려!", "호루라기가 나왔으면 거기 난간에서 힘껏 불어 보시오."];
  ctx.play("bell");
  ctx.openModal(`<h3>☎️ 실 전화기</h3>${svg(`<rect width="340" height="196" rx="10" fill="${vg("#8accf2", "#d6f0f6", "#cfeaa8")}"/>${cloud(196, 34, 0.6)}
      ${crown(330, 96, 42, "#6cb45a", 4)}${crown(236, 118, 30, "#86c66a", 7)}<path d="M0 168Q120 152 220 162T340 158V196H0Z" fill="${vg("#86c65c", "#5fa344")}"/>
      ${crown(24, 20, 52, "#5aa24a", 9)}${crown(98, 10, 40, "#6cb45a", 12)}${log(14, 20, 44, 158)}
      ${wood(0, 92, 134, 12, "#c08a50", { r: 2 })}${[72, 92, 112].map((x) => wood(x, 62, 7, 30, "#b98250", { dir: "v", r: 1 })).join("")}${wood(58, 54, 76, 9, "#c99660", { r: 3 })}
      ${L("M146 60Q190 128 238 112", "#5a3a1c", 3.4)}${L("M146 60Q190 128 238 112", "#fff8e0", 1.8)}<g transform="translate(142 58) rotate(-96)">${cupArt(0, 0, 0.72, "hana")}</g>
      ${haruArt(278, 184, 0.98, true)}`, "0 0 340 196")}
    <div class="letter" style="margin-top:10px">${talk.map((t, i) => `<p style="margin:${i ? 8 : 0}px 0 0">「${t}」</p>`).join("")}</div>`);
  ctx.say("컵을 귀에 대자 실이 팽팽해지며 하루 할아버지의 목소리가 들려온다!");
}

const nameCar = (c: string) => CAR[c][0];

/** 장난감 기차: 두 칸을 차례로 누르면 자리가 바뀐다 */
function openTrain(ctx: Ctx) {
  const whole = ctx.flag("posterWhole");
  let picked = -1;
  const k = ctx.flag("trainDone") ? 0 : gift(ctx, TRAIN_ORDER.length);
  if (k) {
    ctx.state.inputs.cars = seat(cars(ctx.state), TRAIN_ORDER, k);
    ctx.update();
  }
  ctx.openModal(
    `<style>
      .th-road{overflow:hidden;border-radius:10px;padding:12px 4px 0;background:linear-gradient(#cfeaf6,#eaf6d8 62%,#b98a56 62%,#8f6536)}
      .th-cars{display:flex;align-items:flex-end;gap:2px}
      .th-cars svg{display:block}
      .th-loco{flex:1.4 1 0;min-width:0;padding-bottom:30px}
      #modal-body .th-cars button{flex:1 1 0;min-width:0;min-height:76px;padding:0 0 5px;border:2px solid transparent;border-radius:8px;background:none;color:#fffaf0;font-weight:700;font-size:.92rem;line-height:1.5;transition:transform .15s}
      #modal-body .th-cars button.on{transform:translateY(-9px);border-color:#ffd44d;background:rgba(255,236,150,.55);color:#3a2410}
      .th-go{animation:thGo 1.7s ease-in-out}
      @keyframes thGo{0%{transform:none}45%{transform:translateX(-115%)}45.1%{transform:translateX(115%)}100%{transform:none}}
      .reduce-motion .th-go{animation:none}
    </style>
    <h3>장난감 기차</h3>${giftNote(k)}
    <p style="margin:0 0 10px">바닥에 하나의 글씨가 있다.<br><b>「내가 그린 기차랑 똑같이 이어 줘!」</b></p>
    <div class="th-road"><div class="th-cars"><div class="th-loco">${svg(locoArt(4, 66, 84), "0 0 94 68")}</div>${TRAIN_ORDER.map((_, i) => `<button type="button" data-car="${i}"></button>`).join("")}</div></div>
    <p class="small-note" style="margin-top:12px">두 칸을 차례로 누르면 자리가 서로 바뀐다. 맨 왼쪽이 기관차다.${whole ? "" : "<br>벽에 붙은 기차 그림은 아직 반쪽뿐이다."}</p>`,
    (root) => {
      const row = root.querySelector<HTMLElement>(".th-cars")!;
      const btns = [...root.querySelectorAll<HTMLButtonElement>("[data-car]")];
      const show = () => {
        const order = cars(ctx.state);
        btns.forEach((b, i) => {
          b.innerHTML = `${svg(carArt(6, 58, 60, CAR[order[i]][1]), "-3 0 74 60")}${nameCar(order[i])}`;
          b.setAttribute("aria-label", `${i + 1}번째 칸 ${nameCar(order[i])}`);
          b.classList.toggle("on", i === picked);
          b.classList.toggle("kept", i < k);
        });
      };
      btns.forEach((b, i) =>
        b.addEventListener("click", () => {
          if (ctx.flag("trainDone")) return;
          if (i < k) return ctx.play("locked");
          if (picked < 0 || picked === i) {
            picked = picked === i ? -1 : i;
            ctx.play("select");
            return show();
          }
          const order = [...cars(ctx.state)];
          [order[picked], order[i]] = [order[i], order[picked]];
          picked = -1;
          ctx.state.inputs.cars = order;
          ctx.play("press");
          show();
          if (order.every((c, k) => c === TRAIN_ORDER[k])) {
            ctx.set("trainDone");
            btns.forEach((x) => (x.disabled = true));
            ctx.play("gear");
            row.classList.add("th-go");
            ctx.say("칙칙폭폭! 장난감 기차가 저 혼자 달리기 시작했다!");
            setTimeout(() => {
              if (!row.isConnected) return;
              ctx.play("unlock");
              ctx.closeModal();
              ctx.effect("flash");
              ctx.say("한 바퀴를 돈 기차의 지붕이 딸깍 열렸다. 안에 무언가 들어 있다!");
              ctx.update();
            }, 1800);
          }
          ctx.update();
        })
      );
      show();
    }
  );
}

/** 망원경으로 본 먼 기찻길 */
function openScope(ctx: Ctx) {
  const near = ctx.flag("trainDone");
  ctx.openModal(`<h3>망원경</h3>${svg(`<circle cx="150" cy="150" r="147" fill="#1a120a"/>${clip("thSc", `<circle cx="150" cy="150" r="138"/>`, `
      <rect width="300" height="300" fill="${vg("#7cc4f0", "#c8ebf8", "#e8f6d8")}"/>${cloud(82, 62, 0.8)}${cloud(220, 44, 0.6)}
      <path d="M0 150Q80 128 160 146T300 134V300H0Z" fill="#8fc98a"/>${[20, 62, 104, 190, 236, 282].map((x, i) => crown(x, 150 - (i % 2) * 8, 24, ["#6cb45a", "#82c268"][i % 2], i + 5)).join("")}
      <rect y="166" width="300" height="140" fill="${vg("#9ad268", "#6fae48")}"/>
      ${near ? glow(150, 158, 46, "#fff2a0", 1) + O(150, 158, 7, "#fffbe0") : ""}
      <path d="M142 162L64 300H236L158 162Z" fill="#a5875c"/>${[172, 186, 204, 228, 258, 292].map((y, i) => `<path d="M${n1(150 - (y - 148) * 0.62)} ${y}H${n1(150 + (y - 148) * 0.62)}" stroke="#6a4628" stroke-width="${4 + i * 1.6}"/>`).join("")}${L("M146 162L92 300M154 162L208 300", "#a8623a", 5)}
      ${[[40, 262], [70, 212], [256, 214], [240, 284]].map(([x, y]) => L(`M${x} ${y}l-6 -14M${x} ${y}l1 -18M${x} ${y}l8 -13`, "#4a8a34", 3)).join("")}
      ${wood(212, 184, 9, 72, "#8a5a30", { dir: "v" })}${wood(158, 112, 118, 78, "#f0dcae", { r: 5, gloss: 0.5 })}
      ${["호루라기를", "크게 불면", "기차가 온다"].map((t, i) => `<text x="217" y="${137 + i * 21}" font-size="17" font-weight="bold" text-anchor="middle" fill="#7a2418">${t}</text>`).join("")}`)}
      <circle cx="150" cy="150" r="138" fill="none" stroke="#000" stroke-width="7" opacity=".4"/>`, "0 0 300 300")}
    <p>풀에 덮인 옛날 기찻길이 보인다. 옆에 팻말이 서 있다.${near ? "<br>기찻길 끝에서 작은 불빛이 깜빡인다. 무언가를 기다리는 것 같다." : ""}</p>`);
  ctx.say(near ? "기찻길 끝에 불빛이 보인다! 호루라기 소리를 기다리는 걸까?" : "팻말에 「호루라기를 크게 불면 기차가 온다」라고 적혀 있다.");
}

/** 삐익— 하는 호루라기, 잠시 뒤 먼 숲에서 부우웅— 하고 대답하는 기차 */
function toot() {
  if (isMuted()) return;
  const a = audioContext();
  const t = a.currentTime;
  const voice = (type: OscillatorType, freq: number, at: number, dur: number, gain: number, trill = 0) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t + at);
    if (trill) {
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.frequency.value = trill;
      depth.gain.value = freq * 0.035;
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t + at);
      lfo.stop(t + at + dur);
    }
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.exponentialRampToValueAtTime(gain, t + at + 0.06);
    g.gain.setValueAtTime(gain, t + at + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    o.connect(g).connect(a.destination);
    o.start(t + at);
    o.stop(t + at + dur + 0.05);
  };
  voice("triangle", 2250, 0, 0.75, 0.13, 26);
  for (const [freq, gain] of [[311, 0.06], [370, 0.05], [466, 0.04]]) {
    voice("triangle", freq, 1.15, 0.5, gain);
    voice("triangle", freq, 1.8, 1.1, gain);
  }
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const treehouse: Room = {
  id: "treehouse",
  title: "비밀 나무집",
  part: "2부 · 하나를 찾아서",
  intro: "커다란 나무 위 비밀 기지다! ◀ ▶ 로 둘러보며 하나가 숨겨 둔 것을 찾아보자. 하루 할아버지는 나무 아래에서 기다린다.",
  story: toTreehouse,
  startScene: "north",
  startItems: ["hanaKey"],
  versions: VERSIONS.length,
  vary(n) {
    const v = VERSIONS[n];
    ({ haru: HARU_CM, hana: HANA_CM, hung: HUNG, train: TRAIN_ORDER } = v);
    DAY.forEach((d, i) => (d.butterflies = v.flies[i]));
  },
  view3d: () => import("./treehouse3d").then((m) => m.createTreehouse3D()),
  winMessage: "먼 숲에서 부우웅— 기차가 대답했다! 나뭇잎이 흔들리고, 녹슨 기찻길 위로 불빛이 다가온다. 비밀 나무집의 수수께끼를 모두 풀었다!",

  items: {
    hanaKey: { name: "하나의 열쇠", icon: "🗝️", description: "꼬리표가 달린 황금 열쇠. 「우리 비밀 기지 열쇠!」라고 적혀 있다. 별 모양 장식이 있다." },
    cupHana: { name: "실 달린 컵", icon: "🌙", description: "별이 그려진 남색 컵. 바닥에 긴 실이 달려 있다. 실 끝에 묶을 짝이 있어야 할 것 같다." },
    cupHaru: { name: "노란 컵", icon: "☀️", description: "해가 그려진 노란 컵. 바닥에 실을 꿰는 작은 구멍이 있다." },
    phone: { name: "실 전화기", icon: "☎️", description: "컵 두 개를 긴 실로 이었다. 컵 하나를 나무 아래 하루 할아버지에게 내려 주면 이야기할 수 있다." },
    posterHalf: { name: "찢어진 그림 반쪽", icon: "🧩", description: "기차 그림의 오른쪽 반. 색깔 칸이 세 개 그려져 있다. 나머지 반쪽은 어디 있을까?" },
    whistle: { name: "나무 호루라기", icon: "📯", description: "나무로 깎은 호루라기. 탁 트인 곳에서 불면 먼 숲까지 들릴 것 같다." },
    ticket: { name: "낡은 기차표", icon: "🎫", description: "「밤하늘 기차 · 3시 40분 출발」. 뒤에 하나의 글씨가 있다. 「이건 오빠 표야. 같이 가자!」 한 번도 쓰지 않은 표다." },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* ── 북쪽 ── */
    chest(ctx) {
      if (!ctx.flag("chestOpen")) {
        if (ctx.selected() === "hanaKey") {
          ctx.consume("hanaKey");
          ctx.set("chestOpen");
          ctx.play("unlock");
          ctx.effect("flash");
          return ctx.say("찰칵! 별 모양 자물쇠가 풀리고 보물 상자가 열렸다. 안에 무언가 있다!");
        }
        ctx.play("locked");
        return ctx.say(ctx.has("hanaKey") ? "별 모양 자물쇠에 열쇠 구멍이 있다. 가방에서 하나의 열쇠를 고른 다음 상자를 눌러 보자." : "별 모양 자물쇠에 열쇠 구멍이 있다.");
      }
      if (!ctx.flag("cupHanaTaken")) {
        ctx.set("cupHanaTaken");
        ctx.give("cupHana");
        showRules(ctx);
        return ctx.say("🌙 별이 그려진 남색 컵을 얻었다! 바닥에 긴 실이 달려 있다. 쪽지도 있다.");
      }
      showRules(ctx);
      ctx.say("상자 뚜껑에 하나의 쪽지가 붙어 있다. 실로 이을 컵은 모두 두 개.");
    },
    heights(ctx) {
      ctx.openModal(`<h3>키 재기 나무</h3>${svg(heightsArt(), "0 0 240 400")}
        <p>왼쪽 노란 줄은 하루, 오른쪽 남색 줄은 하나.<br>생일마다 키를 재서 줄을 그었다.</p>`);
      ctx.say("엎치락뒤치락, 해마다 키가 큰 사람이 바뀐다. 둘이 똑같은 해도 있다!");
    },
    nest(ctx) {
      ctx.say("아기 새 세 마리가 입을 쩍 벌린다. 짹짹! 엄마 새가 벌레를 물고 올 모양이다.");
    },
    window(ctx) {
      ctx.say("창밖은 온통 초록 숲이다. 저 멀리 저택 지붕이 콩알만 하게 보인다.");
    },
    sign(ctx) {
      ctx.say("「비밀 기지. 어른 출입 금지!」 하루 할아버지는 이제 들어오면 안 되는 걸까?");
    },
    lantern(ctx) {
      ctx.say("별 모양 등불이다. 낮이라 꺼 두었다. 밤에는 여기서 둘이 무서운 이야기를 했겠지?");
    },

    /* ── 서쪽 ── */
    birdhouse(ctx) {
      if (!ctx.flag("birdOpen")) {
        openLock(ctx, {
          id: "birdhouse",
          kind: "dial",
          title: "새집 모양 상자",
          desc: "지붕 밑에 적힌 글: <b>「우리 키가 똑같았던 나이 셋. 어릴 때부터 차례로!」</b>",
          answer: birdCode(),
          tone: "steel",
          onOpen: () => ctx.set("birdOpen"),
          success: "달칵! 새집 앞문이 열렸다. 안에 노란 것이 보인다.",
          fail: "열리지 않는다. 북쪽 키 재기 나무를 다시 살펴볼까?",
        });
        return ctx.say("새집처럼 생긴 상자다. 숫자 세 개를 맞춰야 열린다.");
      }
      if (ctx.flag("cupHaruTaken")) return ctx.say("새집 안에는 폭신한 지푸라기만 남았다.");
      ctx.set("cupHaruTaken");
      ctx.give("cupHaru");
      ctx.say("☀️ 해가 그려진 노란 컵을 얻었다! 「하루 거! 만지지 마!」라고 적혀 있다.");
    },
    drawing(ctx) {
      const d = HUNG[Number(ctx.el.getAttribute("data-i"))] ?? 0;
      ctx.play("paper");
      ctx.openModal(`<h3>아이들이 그린 그림</h3>${svg(drawingArt(d), "0 0 240 180")}`);
      ctx.say(`「${DAY[d].caption}」 크레파스로 꾹꾹 눌러 그린 그림이다. 나비도 날아다닌다.`);
    },
    hammock(ctx) {
      ctx.say("흔들흔들, 그물 침대다. 누우면 바로 잠들 것 같다. 지금은 참자!");
    },

    /* ── 동쪽 ── */
    toybox(ctx) {
      if (!ctx.flag("toyOpen")) {
        openLock(ctx, {
          id: "toybox",
          kind: "dial",
          title: "장난감 상자",
          desc: "뚜껑에 적힌 글: <b>「하루 오빠가 답을 아는 자물쇠」</b>",
          answer: toyCode(),
          tone: "brass",
          onOpen: () => ctx.set("toyOpen"),
          success: "철컥! 장난감 상자가 열렸다. 공이랑 곰 인형 사이에 종이가 끼어 있다.",
          fail: ctx.flag("phoneOn") ? "열리지 않는다. 그림 속 나비를 다시 세어 볼까? 아침 그림부터!" : "열리지 않는다. 답은 하루 할아버지가 안다는데…",
        });
        return ctx.say(ctx.flag("phoneOn") ? "숫자 네 개를 맞추는 자물쇠다. 하루 할아버지가 뭐라고 했더라?" : "숫자 네 개를 맞추는 자물쇠다. 답은 하루 할아버지가 안다는데, 할아버지는 나무 아래에 있다.");
      }
      if (ctx.flag("halfTaken")) return ctx.say("빨간 공과 곰 인형이 들어 있다. 곰 인형이 웃고 있다.");
      ctx.set("halfTaken");
      ctx.give("posterHalf");
      ctx.say("🧩 찢어진 그림 반쪽을 얻었다! 기차가 그려져 있다.");
    },
    poster(ctx) {
      if (!ctx.flag("posterWhole") && ctx.selected() === "posterHalf") {
        ctx.consume("posterHalf");
        ctx.set("posterWhole");
        ctx.play("paper");
        ctx.effect("flash");
      }
      const whole = ctx.flag("posterWhole");
      ctx.openModal(`<h3>하나가 그린 기차</h3>${svg(posterArt(whole), "-6 -4 492 228")}
        <p>${whole ? "찢어진 자리가 꼭 맞는다! 기관차 다음 칸부터 색이 차례대로 다 보인다." : "오른쪽 반이 찢어지고 없다. 뒤쪽 칸은 무슨 색일까?"}</p>`);
      if (whole) return ctx.say("「내가 꼭 탈 기차!」 색깔 칸이 다섯 개다. 탁자 위 장난감 기차랑 닮았다.");
      ctx.say(ctx.has("posterHalf") ? "가방에서 찢어진 그림 반쪽을 고른 다음 이 그림을 눌러 보자." : "「내가 꼭 탈 기차!」 하나가 그린 그림이다. 반쪽이 찢어지고 없다.");
    },
    toytrain(ctx) {
      if (!ctx.flag("trainDone")) {
        openTrain(ctx);
        return ctx.say("나무로 만든 장난감 기차다. 색깔 칸을 바꿔 이을 수 있다.");
      }
      if (ctx.flag("whistleTaken")) return ctx.say("장난감 기차가 만족한 듯 가만히 서 있다. 칙칙폭폭, 수고했어!");
      ctx.set("whistleTaken");
      ctx.give("ticket");
      ctx.give("whistle");
      ctx.say("📯 나무 호루라기와 🎫 낡은 기차표를 얻었다! 표 뒤에는 「이건 오빠 표야. 같이 가자!」라고 적혀 있다.");
    },
    comics(ctx) {
      ctx.say("「우주 토끼 대모험」 만화책이다. 7권만 없다. 누가 아직 안 돌려줬나 보다.");
    },
    porthole(ctx) {
      ctx.say("동그란 창이다. 다람쥐가 도토리를 들고 지나가다 눈이 딱 마주쳤다.");
    },

    /* ── 남쪽 ── */
    balcony(ctx) {
      if (ctx.flag("whistled")) return ctx.win();
      const held = ctx.selected();
      if (held === "whistle") {
        ctx.consume("whistle");
        ctx.set("whistled");
        ctx.play("select");
        toot();
        // 기차가 다가오는 모습을 보고 나서 끝난다 (그사이 처음부터 다시 하면 그만둔다)
        setTimeout(() => {
          if (ctx.flag("whistled") && !ctx.state.finishedAt) ctx.win();
        }, 3000);
        return ctx.say("삐이이익—! …잠시 뒤, 먼 숲에서 「부우우웅—」 하고 기차가 대답한다!");
      }
      if (held === "phone") {
        ctx.consume("phone");
        ctx.set("phoneOn");
        return call(ctx);
      }
      if (held === "cupHana" || held === "cupHaru") return ctx.say("컵 하나로는 이야기할 수 없다. 컵 두 개를 실로 이어야 한다.");
      if (held === "ticket") return ctx.say("기차표를 흔들어 봤지만 기차가 없다. 먼저 기차를 불러야겠다.");
      if (ctx.flag("phoneOn")) return call(ctx);
      if (ctx.has("phone")) return ctx.say("가방에서 실 전화기를 고른 다음 난간을 누르면 아래로 컵을 내려 줄 수 있다.");
      if (ctx.has("whistle")) return ctx.say("탁 트인 난간이다. 가방에서 호루라기를 고른 다음 여기서 불어 보자.");
      if (ctx.has("cupHana") && ctx.has("cupHaru")) return ctx.say("컵이 두 개다! 가방에서 컵 하나를 고르고 다른 컵을 누르면 실로 이을 수 있다.");
      ctx.say("난간 너머로 숲이 한눈에 보인다. 아래에서 하루 할아버지가 뭐라고 외치는데, 너무 높아서 안 들린다.");
    },
    telescope(ctx) {
      openScope(ctx);
    },
    hatch(ctx) {
      ctx.say(
        ctx.flag("phoneOn")
          ? "하루 할아버지가 사다리를 꼭 붙잡고 있다. 한 손에는 노란 컵을 들고 활짝 웃는다."
          : "하루 할아버지가 사다리를 꼭 붙잡고 올려다본다. 「……! ……요!」 너무 높아서 목소리가 안 들린다. 멀리서도 이야기할 방법이 없을까?"
      );
    },
    basket(ctx) {
      ctx.say("도시락을 줄로 끌어 올리던 바구니다. 과자 부스러기가 조금 남아 있다.");
    },
  },

  combine: {
    "cupHana+cupHaru"(ctx) {
      ctx.consume("cupHana");
      ctx.consume("cupHaru");
      ctx.give("phone");
      ctx.say("☎️ 노란 컵 구멍에 실을 꿰어 묶었다. 실 전화기 완성! 이제 하루 할아버지와 이야기할 수 있을까?");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    const order = TRAIN_ORDER.map(nameCar).join("·");
    if (f.whistled) return ["기차가 대답했어!", "남쪽 난간에서 기차가 오는 걸 지켜봐.", "남쪽 난간을 한 번 더 눌러."];
    if (has("whistle"))
      return ["큰 소리를 내는 물건이 생겼지? 멀리까지 들리는 곳은 어디일까?", "남쪽 망원경을 보면 기찻길 옆 팻말이 보여. 탁 트인 난간에서 호루라기를 불어 봐.", "가방에서 나무 호루라기를 고른 다음 남쪽 난간을 눌러."];
    if (f.trainDone) return ["장난감 기차가 달라졌어. 다시 살펴봐.", "동쪽 탁자 위 기관차의 지붕이 열렸어.", "동쪽 장난감 기차를 눌러 호루라기와 기차표를 챙겨."];
    if (f.posterWhole)
      return [
        "이어 붙인 그림과 닮은 물건이 바로 옆에 있어.",
        "동쪽 탁자 위 장난감 기차를 눌러 봐. 두 칸을 차례로 누르면 자리가 바뀌어. 벽의 그림과 똑같이 만들어.",
        `동쪽 장난감 기차를 눌러서 기관차 다음 칸부터 ${order} 순서로 놓아.`,
      ];
    if (has("posterHalf")) return ["찢어진 종이의 짝을 어디서 봤더라?", "동쪽 벽에 붙은 기차 그림이 반쪽뿐이었어.", "가방에서 찢어진 그림 반쪽을 고른 다음 동쪽 벽의 기차 그림을 눌러."];
    if (f.toyOpen) return ["열린 상자 안을 살펴봐.", "장난감 상자 안에 종이가 끼어 있어.", "동쪽의 열린 장난감 상자를 눌러 그림 반쪽을 챙겨."];
    if (f.phoneOn)
      return [
        "하루 할아버지가 세어 보라고 한 게 있었지?",
        "서쪽 벽의 그림 네 장에서 나비만 세어 봐. 새나 꽃은 세지 마. 해와 달을 보면 어느 그림이 아침이고 밤인지 알 수 있어. 숫자는 동쪽 장난감 상자에 넣어.",
        `아침 ${DAY[0].butterflies}마리, 한낮 ${DAY[1].butterflies}마리, 저녁 ${DAY[2].butterflies}마리, 밤 ${DAY[3].butterflies}마리. 동쪽 장난감 상자를 ${toyCode()}에 맞추고 열기를 눌러.`,
      ];
    if (has("phone")) return ["멀리 있는 사람과 이야기할 수 있는 물건이 생겼어.", "하루 할아버지는 나무 아래에 있어. 아래로 줄을 내릴 수 있는 곳을 찾아봐.", "가방에서 실 전화기를 고른 다음 남쪽 난간을 눌러."];
    if (has("cupHana") && has("cupHaru")) return ["컵 두 개가 서로 짝인 것 같아.", "쪽지에 '실로 이어야 목소리가 들려'라고 적혀 있었어. 가방에서 두 컵을 합쳐 봐.", "가방에서 실 달린 컵을 고르고 노란 컵을 눌러 실 전화기를 만들어."];
    if (!f.chestOpen) return ["하나의 열쇠는 어디에 맞을까?", "북쪽 창문 아래에 열쇠 구멍이 있는 보물 상자가 있어.", "가방에서 하나의 열쇠를 고른 다음 북쪽 보물 상자를 눌러."];
    if (!f.cupHanaTaken) return ["열린 상자 안을 살펴봐.", "보물 상자 안에 컵과 쪽지가 있어.", "북쪽의 열린 보물 상자를 눌러 남색 컵을 챙겨."];
    if (f.birdOpen) return ["새집 안을 들여다봐.", "서쪽 새집 문이 열려 있어.", "서쪽의 열린 새집을 눌러 노란 컵을 챙겨."];
    return [
      "쪽지에 컵이 두 개라고 했어. 하나 더 찾아야 해.",
      "서쪽 새집 모양 상자에 숫자 자물쇠가 있어. 북쪽 키 재기 나무에서 두 사람의 줄 높이가 똑같은 나이를 찾아봐.",
      `키가 똑같은 나이는 ${sameAges().map((a) => `${a}살`).join(", ")}이야. 서쪽 새집을 ${birdCode()}에 맞추고 열기를 눌러.`,
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 45,
    tagline: "꼭 둘이 같이 열어야 하는 나무 위 비밀 기지",
  },
};
