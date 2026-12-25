/**
 * 2D 그림 붓질 모음.
 * 재질(나무·쇠·천·벽돌)과 자주 나오는 물건(탁자·서랍·책·화분·액자…)을 모든 방에서 같은 솜씨로 그린다.
 *
 * 색 번짐과 무늬는 쓴 것만 모아 두었다가 defs() 가 한꺼번에 내놓는다.
 * 그러니 그림 하나(<svg>)마다 맨 끝에 ${defs()} 를 꼭 붙일 것.
 */

let used = new Map<string, string>();
/** 지금까지 쓴 색 번짐·무늬. 그림 맨 끝에 한 번 */
export function defs() {
  const out = [...used.values()].join("");
  used = new Map();
  return out && `<defs>${out}</defs>`;
}

/* ───────────── 색 ───────────── */

/** 색을 밝게(k>0) · 어둡게(k<0) */
export function tone(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const p = Math.abs(k);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * p).toString(16).padStart(2, "0")).join("");
}
/** 테두리 색: 같은 색을 아주 어둡게 */
export const ink = (c: string) => tone(c, -0.66);
const n1 = (v: number) => +v.toFixed(1);

type Stop = [at: number, color: string, alpha?: number];
function grad(kind: "v" | "h" | "d" | "r" | "b", stops: Stop[]) {
  const id = `p${kind}${stops.map(([o, c, a]) => `${Math.round(o * 100)}${c.slice(1)}${a === undefined ? "" : "a" + Math.round(a * 100)}`).join("")}`;
  if (!used.has(id)) {
    const s = stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("");
    const line = { v: `x1="0" y1="0" x2="0" y2="1"`, h: `x1="0" y1="0" x2="1" y2="0"`, d: `x1="0" y1="0" x2="1" y2="1"`, r: "", b: `cx=".36" cy=".3" r=".8"` }[kind];
    const tag = kind === "r" || kind === "b" ? "radialGradient" : "linearGradient";
    used.set(id, `<${tag} id="${id}" ${line}>${s}</${tag}>`);
  }
  return `url(#${id})`;
}
/** 위→아래 번짐 */
export const vg = (...c: string[]) => grad("v", c.map((x, i) => [i / (c.length - 1), x]));
/** 왼쪽→오른쪽 번짐 */
export const hg = (...c: string[]) => grad("h", c.map((x, i) => [i / (c.length - 1), x]));
/** 왼쪽 위→오른쪽 아래 번짐 */
export const dg = (...c: string[]) => grad("d", c.map((x, i) => [i / (c.length - 1), x]));
/** 둥근 공처럼 */
export const ball = (c: string) => grad("b", [[0, tone(c, 0.6)], [0.38, c], [1, tone(c, -0.5)]]);
/** 반짝이는 쇠 (가로로 둥근 기둥) */
export const metal = (c: string) => grad("h", [[0, tone(c, -0.42)], [0.28, tone(c, 0.5)], [0.55, c], [1, tone(c, -0.48)]]);
/** 반짝이는 쇠 (눕힌 기둥·판) */
export const metalV = (c: string) => grad("v", [[0, tone(c, 0.5)], [0.35, c], [0.8, tone(c, -0.35)], [1, tone(c, -0.1)]]);
/** 가운데서 퍼지는 빛 */
export const light = (c: string, a: number) => grad("r", [[0, c, a], [0.45, c, a * 0.4], [1, c, 0]]);

export function rng(seed: number) {
  let s = seed * 9301 + 4297;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/* ───────────── 무늬 ───────────── */

/** 나무결. 바탕색은 비쳐 보이므로 어떤 나무 위에나 얹는다 */
export function grain(dir: "h" | "v" = "h") {
  const id = `pGrain${dir}`;
  if (!used.has(id)) {
    const r = rng(7);
    const lines = Array.from({ length: 13 }, (_, i) => {
      const y = n1(3 + i * 7 + (r() - 0.5) * 3);
      const a = () => n1(y + (r() - 0.5) * 9);
      const lit = i % 4 === 2;
      return `<path d="M0 ${y}C40 ${a()} 75 ${a()} 120 ${n1(y + (r() - 0.5) * 4)}S205 ${a()} 240 ${y}" stroke="${lit ? "#fff" : "#000"}" stroke-opacity="${lit ? 0.16 : n1(0.12 + r() * 0.14)}" stroke-width="${n1(0.8 + r() * 1.1)}"/>`;
    }).join("");
    const knot = `<g stroke="#000" stroke-opacity=".2"><ellipse cx="150" cy="46" rx="15" ry="4.4"/><ellipse cx="150" cy="46" rx="8" ry="2.2"/></g>`;
    used.set(id, `<pattern id="${id}" width="240" height="94" patternUnits="userSpaceOnUse"${dir === "v" ? ` patternTransform="rotate(90)"` : ""}><g fill="none">${lines}${knot}</g></pattern>`);
  }
  return `url(#${id})`;
}
/** 반복 무늬 하나. inner 는 w×h 안에 그린다 */
export function pattern(id: string, w: number, h: number, inner: string, transform = "") {
  if (!used.has(id)) used.set(id, `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${transform ? ` patternTransform="${transform}"` : ""}>${inner}</pattern>`);
  return `url(#${id})`;
}

/* ───────────── 기본 조각 ───────────── */

interface Opt {
  r?: number;
  line?: number;
  /** 위·왼쪽 모서리에 도는 빛 0~1 */
  gloss?: number;
  /** 나무결 방향 */
  dir?: "h" | "v";
}
/** 색칠한 판 */
export function slab(x: number, y: number, w: number, h: number, c: string, o: Opt = {}) {
  const l = o.line ?? 2;
  const g = o.gloss ?? 0.3;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 2}" fill="${vg(tone(c, 0.16), tone(c, -0.16))}"${l ? ` stroke="${ink(c)}" stroke-width="${l}"` : ""}/>${
    g ? `<path d="M${n1(x + 2.4)} ${n1(y + h - 3)}V${n1(y + 2.4)}H${n1(x + w - 3)}" fill="none" stroke="#fff" stroke-opacity="${g}" stroke-width="1.6"/>` : ""}`;
}
/** 나무판 */
export function wood(x: number, y: number, w: number, h: number, c: string, o: Opt = {}) {
  return `${slab(x, y, w, h, c, o)}<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="${o.r ?? 2}" fill="${grain(o.dir ?? (h > w ? "v" : "h"))}"/>`;
}
/** 모서리를 깎아 도드라지거나(up) 움푹한 판. b = 깎은 폭 */
export function bevel(x: number, y: number, w: number, h: number, c: string, b = 6, up = true, dir?: "h" | "v" | null) {
  const [t, l, r, d] = up ? [0.32, 0.16, -0.22, -0.36] : [-0.42, -0.26, 0.1, 0.22];
  const X = x + w, Y = y + h;
  return `<path d="M${x} ${y}H${X}L${X - b} ${y + b}H${x + b}Z" fill="${tone(c, t)}"/><path d="M${x} ${y}V${Y}L${x + b} ${Y - b}V${y + b}Z" fill="${tone(c, l)}"/><path d="M${X} ${y}V${Y}L${X - b} ${Y - b}V${y + b}Z" fill="${tone(c, r)}"/><path d="M${x} ${Y}H${X}L${X - b} ${Y - b}H${x + b}Z" fill="${tone(c, d)}"/><rect x="${x + b}" y="${y + b}" width="${w - 2 * b}" height="${h - 2 * b}" fill="${vg(tone(c, 0.07), tone(c, -0.1))}"/>${
    dir === null ? "" : `<rect x="${x + b}" y="${y + b}" width="${w - 2 * b}" height="${h - 2 * b}" fill="${grain(dir ?? (h > w ? "v" : "h"))}"/>`}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${ink(c)}" stroke-opacity=".75" stroke-width="1.4"/>`;
}
/** 액자 테두리 (그림 자리 x,y,w,h 를 두께 t 로 감싼다) */
export function frame(x: number, y: number, w: number, h: number, t: number, c: string) {
  const X = x + w, Y = y + h;
  const side = (d: string, k: number) => `<path d="${d}" fill="${tone(c, k)}"/>`;
  const m = t * 0.5;
  return `<g>${side(`M${x - t} ${y - t}H${X + t}L${X} ${y}H${x}Z`, 0.3)}${side(`M${x - t} ${y - t}V${Y + t}L${x} ${Y}V${y}Z`, 0.12)}${side(`M${X + t} ${y - t}V${Y + t}L${X} ${Y}V${y}Z`, -0.16)}${side(`M${x - t} ${Y + t}H${X + t}L${X} ${Y}H${x}Z`, -0.28)}<rect x="${x - m}" y="${y - m}" width="${w + t}" height="${h + t}" fill="none" stroke="${tone(c, 0.45)}" stroke-opacity=".75" stroke-width="1.6"/><rect x="${x - m + 1.6}" y="${y - m + 1.6}" width="${w + t - 3.2}" height="${h + t - 3.2}" fill="none" stroke="${tone(c, -0.5)}" stroke-opacity=".5" stroke-width="1.2"/><rect x="${x - t}" y="${y - t}" width="${w + t * 2}" height="${h + t * 2}" rx="1.5" fill="none" stroke="${ink(c)}" stroke-width="2"/><path d="M${x} ${Y}V${y}H${X}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="3"/></g>`;
}
/** 둥근 손잡이·단추 */
export const knob = (x: number, y: number, r: number, c = "#e0b354") =>
  `<circle cx="${x}" cy="${n1(y + r * 0.35)}" r="${r}" fill="#000" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r}" fill="${ball(c)}" stroke="${ink(c)}" stroke-width="1.4"/>`;
/** 열쇠 구멍이 있는 쇠판 */
export const keyhole = (x: number, y: number, k = 1, c = "#e0b354") =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-7 -10Q0 -15 7 -10V9Q0 15 -7 9Z" fill="${metal(c)}" stroke="${ink(c)}" stroke-width="1.3"/><circle cy="-3" r="3.2" fill="#1a0f08"/><path d="M-1.6 -2H1.6L2.6 6H-2.6Z" fill="#1a0f08"/></g>`;
/** 바닥에 지는 그림자 */
export const ground = (cx: number, y: number, rx: number, ry = 9) => `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${grad("r", [[0, "#000", 0.5], [0.6, "#000", 0.3], [1, "#000", 0]])}" pointer-events="none"/>`;
/** 둘레로 번지는 빛 */
export const glow = (cx: number, cy: number, r: number, c = "#ffd98a", a = 0.55) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${light(c, a)}" pointer-events="none"/>`;

/* ───────────── 방 바탕 ───────────── */

/** 두께가 있는 띠 장식 (천장 띠·허리 띠·걸레받이) */
export function moulding(y: number, h: number, c: string) {
  const id = `pMl${c.slice(1)}`;
  if (!used.has(id)) {
    const s: Stop[] = [[0, tone(c, 0.38)], [0.14, tone(c, 0.12)], [0.2, tone(c, -0.38)], [0.27, tone(c, 0.2)], [0.62, c], [0.7, tone(c, -0.34)], [0.77, tone(c, 0.14)], [1, tone(c, -0.3)]];
    used.set(id, `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${s.map(([o, k]) => `<stop offset="${o}" stop-color="${k}"/>`).join("")}</linearGradient>`);
  }
  return `<rect y="${y}" width="800" height="${h}" fill="url(#${id})"/><rect y="${y + h}" width="800" height="${n1(Math.max(4, h * 0.45))}" fill="${grad("v", [[0, "#000", 0.32], [1, "#000", 0]])}"/>`;
}
/** 벽 아래쪽 나무 벽판 (y 부터 h 높이). 윗띠와 걸레받이까지 */
export function panelling(y: number, h: number, c: string, n = 6) {
  const w = 800 / n;
  const panels = Array.from({ length: n }, (_, i) => bevel(n1(i * w + 12), y + 18, n1(w - 24), h - 42, tone(c, 0.06), 7, true, "h")).join("");
  return `<g pointer-events="none"><rect y="${y}" width="800" height="${h}" fill="${vg(tone(c, 0.05), tone(c, -0.14))}"/><rect y="${y}" width="800" height="${h}" fill="${grain("h")}"/>${panels}${moulding(y - 6, 13, tone(c, 0.12))}${moulding(y + h - 15, 15, tone(c, -0.05))}</g>`;
}
/** 앞으로 뻗은 마룻바닥. 판자마다 빛깔이 조금씩 다르다 */
export function boards(top: number, c: string, seed = 3, spread = 0.2) {
  const r = rng(seed);
  const H = 500 - top;
  const at = (i: number, t: number) => n1(400 + i * (46 + 50 * t));
  const y = (t: number) => n1(top + H * t);
  let out = "";
  for (let i = -9; i < 9; i++) {
    let a = 0;
    const cut = 0.12 + r() * 0.5;
    for (const b of r() < 0.35 ? [cut, 1] : [cut, Math.min(0.94, cut + 0.3 + r() * 0.3), 1]) {
      const k = tone(c, (r() - 0.5) * spread * 1.6);
      out += `<path d="M${at(i, a)} ${y(a)}H${at(i + 1, a)}L${at(i + 1, b)} ${y(b)}H${at(i, b)}Z" fill="${k}" stroke="${tone(c, -0.5)}" stroke-width="1.3"/>`;
      for (const f of [0.22 + r() * 0.16, 0.6 + r() * 0.2]) out += `<path d="M${at(i + f, a + 0.01)} ${y(a)}L${at(i + f + (r() - 0.5) * 0.12, b)} ${y(b)}" stroke="${tone(c, -0.36)}" stroke-width="1" opacity=".5"/>`;
      out += `<path d="M${n1(at(i, a) + 1.6)} ${n1(y(a) + 1.4)}H${n1(at(i + 1, a) - 1)}" stroke="#fff" stroke-opacity=".18" stroke-width="1.2"/>`;
      a = b;
    }
  }
  return `<g pointer-events="none"><rect y="${top}" width="800" height="${H}" fill="${c}"/>${out}${floorLight(top)}</g>`;
}
/** 앞으로 뻗은 네모 타일 바닥 (한 가지 색이면 b 를 같게) */
export function tiles(top: number, a: string, b: string, seed = 5, cols = 9, spread = 0.1, joint = tone(a, -0.45)) {
  const r = rng(seed);
  const H = 500 - top;
  const rows = [0, 0.13, 0.31, 0.56, 1];
  const w = 1500 / (cols * 2);
  const at = (i: number, t: number) => n1(400 + i * w * (0.62 + 0.72 * t));
  let out = "";
  for (let k = 0; k < rows.length - 1; k++)
    for (let i = -cols; i < cols; i++) {
      const [t0, t1] = [rows[k], rows[k + 1]];
      if (at(i + 1, t1) < 0 || at(i, t1) > 800) continue;
      const c = tone((i + k) & 1 ? a : b, (r() - 0.5) * spread);
      out += `<path d="M${at(i, t0)} ${n1(top + H * t0)}H${at(i + 1, t0)}L${at(i + 1, t1)} ${n1(top + H * t1)}H${at(i, t1)}Z" fill="${c}" stroke="${joint}" stroke-width="1.4"/><path d="M${n1(at(i, t0) + 2)} ${n1(top + H * t0 + 1.6)}H${n1(at(i + 1, t0) - 2)}" stroke="#fff" stroke-opacity=".28" stroke-width="1.2"/>`;
    }
  return `<g pointer-events="none"><rect y="${top}" width="800" height="${H}" fill="${a}"/>${out}${floorLight(top)}</g>`;
}
const floorLight = (top: number) => `<rect y="${top}" width="800" height="${500 - top}" fill="${grad("v", [[0, "#000", 0.42], [0.22, "#000", 0.12], [0.6, "#000", 0], [1, "#000", 0.12]])}"/><ellipse cx="400" cy="${top + (500 - top) * 0.55}" rx="380" ry="${(500 - top) * 0.42}" fill="${light("#ffffff", 0.16)}"/>`;

/** 벽돌·돌벽. 줄마다 어긋나게 쌓고 돌마다 빛깔을 조금씩 달리한다 */
export function masonry(h: number, bw: number, bh: number, colors: string[], gap: string, seed = 2, round = 2) {
  const r = rng(seed);
  let out = "";
  for (let row = 0; row * bh < h; row++) {
    let x = row % 2 ? -bw / 2 : 0;
    while (x < 800) {
      const w = bw * (0.86 + r() * 0.28);
      const c = tone(colors[Math.floor(r() * colors.length)], (r() - 0.5) * 0.16);
      const X = n1(x + 1.5), Y = n1(row * bh + 1.5), W = n1(Math.min(w, 812 - x) - 3), H = n1(Math.min(bh, h - row * bh) - 3);
      if (H > 4) {
        out += `<rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${round}" fill="${c}"/><path d="M${X} ${n1(Y + H - 1)}V${n1(Y + 1)}H${n1(X + W - 1)}" stroke="#fff" stroke-opacity=".2" stroke-width="1.6" fill="none"/><path d="M${n1(X + 2)} ${n1(Y + H - 0.8)}H${n1(X + W - 0.8)}V${n1(Y + 2)}" stroke="#000" stroke-opacity=".22" stroke-width="1.8" fill="none"/>`;
        if (r() < 0.22) out += `<path d="M${n1(X + W * 0.2)} ${n1(Y + H * 0.4)}q${n1(W * 0.12)} ${n1(H * 0.2)} ${n1(W * 0.3)} 0" stroke="#000" stroke-opacity=".16" stroke-width="1.4" fill="none"/>`;
      }
      x += w;
    }
  }
  return `<g pointer-events="none"><rect width="800" height="${h}" fill="${gap}"/>${out}</g>`;
}

/** 넓은 벽돌·돌벽. W×(rows·bh) 만큼만 쌓아 무늬로 되풀이한다 (줄마다 n 장) */
export function bricks(id: string, W: number, rows: number, bh: number, n: number, colors: string[], gap: string, seed = 2, round = 2) {
  if (used.has(id)) return `url(#${id})`;
  const r = rng(seed);
  let out = "";
  const one = (x: number, y: number, w: number, c: string, crack: boolean) => {
    const X = n1(x + 1.5), Y = y + 1.5, B = n1(x + w - 1.5), D = y + bh - 1.5;
    return `<rect x="${X}" y="${Y}" width="${n1(B - X)}" height="${bh - 3}" rx="${round}" fill="${c}"/><path d="M${X} ${D - 1}V${Y + 0.8}H${n1(B - 1)}" stroke="#fff" stroke-opacity=".24" stroke-width="1.7" fill="none"/><path d="M${n1(X + 1.6)} ${D - 0.6}H${n1(B - 0.6)}V${Y + 1.6}" stroke="#000" stroke-opacity=".24" stroke-width="1.9" fill="none"/>${crack ? `<path d="M${n1(X + w * 0.25)} ${n1(Y + bh * 0.3)}l${n1(w * 0.12)} ${n1(bh * 0.14)}l${n1(w * 0.14)} ${n1(-bh * 0.06)}" stroke="#000" stroke-opacity=".2" stroke-width="1.5" fill="none"/>` : ""}`;
  };
  for (let row = 0; row < rows; row++) {
    const parts = Array.from({ length: n }, () => 0.84 + r() * 0.32);
    const sum = parts.reduce((a, b) => a + b, 0);
    let x = row % 2 ? W / n / 2 : 0;
    for (const p of parts) {
      const w = (p / sum) * W;
      const c = tone(colors[Math.floor(r() * colors.length)], (r() - 0.5) * 0.14);
      const crack = r() < 0.09;
      out += one(x, row * bh, w, c, crack);
      if (x + w > W + 0.1) out += one(x - W, row * bh, w, c, crack); // 오른쪽 끝에서 잘린 돌은 왼쪽 끝에 이어 그린다
      x += w;
    }
  }
  return pattern(id, W, rows * bh, `<rect width="${W}" height="${rows * bh}" fill="${gap}"/>${out}`);
}

/* ───────────── 물건 ───────────── */

/** 앞에서 본 탁자. y = 윗면 앞 모서리, foot = 바닥. depth 만큼 윗면이 보인다 */
export function table(x: number, y: number, w: number, foot: number, c: string, o: { depth?: number; thick?: number; leg?: number; apron?: number; inset?: number; top?: string } = {}) {
  const d = o.depth ?? 12, t = o.thick ?? 12, g = o.leg ?? 16, a = o.apron ?? 22, s = o.inset ?? 10;
  const legs = [x + s, x + w - s - g].map((lx) => `${wood(lx, y + t, g, foot - y - t, tone(c, -0.08), { dir: "v", r: 1 })}<rect x="${lx - 2}" y="${foot - 9}" width="${g + 4}" height="9" rx="2" fill="${tone(c, -0.3)}" stroke="${ink(c)}" stroke-width="1.4"/>`).join("");
  return `${ground(x + w / 2, foot, w / 2 + 14)}<rect x="${x + s + g}" y="${y + t}" width="${w - 2 * (s + g)}" height="${foot - y - t}" fill="#000" opacity=".14" pointer-events="none"/>${legs}${a ? wood(x + s + g - 2, y + t, w - 2 * (s + g) + 4, a, tone(c, -0.14), { r: 0 }) : ""}${
    d ? `<path d="M${x + d * 1.5} ${y - d}H${x + w - d * 1.5}L${x + w} ${y}H${x}Z" fill="${vg(tone(c, 0.1), tone(c, 0.3))}" stroke="${ink(c)}" stroke-width="1.6"/>${o.top ? `<path d="M${x + d * 1.5 + 18} ${y - d + 2.4}H${x + w - d * 1.5 - 18}L${x + w - 18} ${y - 2.4}H${x + 18}Z" fill="${o.top}"/>` : `<path d="M${x + d * 1.5} ${y - d}H${x + w - d * 1.5}L${x + w} ${y}H${x}Z" fill="${grain("h")}"/>`}` : ""}${wood(x - 2, y, w + 4, t, c, { r: 3, gloss: 0.45 })}<rect x="${x + s}" y="${y + t}" width="${w - 2 * s}" height="5" fill="#000" opacity=".28" pointer-events="none"/>`;
}
/** 책 여러 권. 아래 모서리 y */
export function books(x0: number, x1: number, y: number, lo: number, hi: number, palette: string[], seed: number) {
  const r = rng(seed);
  let x = x0;
  let out = "";
  while (x < x1 - 7) {
    const w = n1(Math.min(9 + r() * 11, x1 - x));
    const h = n1(lo + r() * (hi - lo));
    const c = palette[Math.floor(r() * palette.length)];
    const top = n1(y - h);
    out += `<rect x="${n1(x)}" y="${top}" width="${w}" height="${h}" rx="1.6" fill="${hg(tone(c, -0.28), tone(c, 0.24), tone(c, -0.34))}" stroke="${ink(c)}" stroke-width="1.1"/>`;
    if (r() < 0.72) out += `<path d="M${n1(x + 1)} ${n1(top + 7)}h${n1(w - 2)}M${n1(x + 1)} ${n1(y - 8)}h${n1(w - 2)}" stroke="#f0d79a" stroke-opacity=".75" stroke-width="1.8"/>`;
    if (w > 13 && r() < 0.55) out += `<rect x="${n1(x + 3)}" y="${n1(top + h * 0.3)}" width="${n1(w - 6)}" height="${n1(h * 0.2)}" rx="1" fill="${r() < 0.5 ? "#f3e2ba" : tone(c, -0.45)}" opacity=".8"/>`;
    x += w + 0.4;
  }
  return out;
}
/** 화분 (밑변 가운데 cx, 바닥 y) */
export function pot(cx: number, y: number, w: number, h: number, c = "#c9683a") {
  const rim = n1(h * 0.26);
  const t = w / 2;
  const L = (k: number) => n1(cx - t * k), R = (k: number) => n1(cx + t * k);
  return `<path d="M${L(0.88)} ${y - h + rim}L${L(0.64)} ${y - 2}Q${cx} ${y + 3} ${R(0.64)} ${y - 2}L${R(0.88)} ${y - h + rim}Z" fill="${hg(tone(c, -0.12), tone(c, 0.3), tone(c, -0.4))}" stroke="${ink(c)}" stroke-width="2"/><rect x="${L(0.9)}" y="${y - h + rim}" width="${n1(w * 0.9)}" height="4" fill="#000" opacity=".25"/><rect x="${L(1)}" y="${y - h}" width="${w}" height="${rim}" rx="3" fill="${hg(tone(c, 0), tone(c, 0.42), tone(c, -0.3))}" stroke="${ink(c)}" stroke-width="2"/>`;
}
/** 잎 하나. deg 0 = 위쪽 */
export function leaf(x: number, y: number, len: number, deg: number, c: string, fat = 0.3, bend = 0) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const nx = -dy, ny = dx;
  const f = len * fat, b = len * bend;
  const P = (t: number, k: number) => `${n1(x + dx * len * t + nx * k)} ${n1(y + dy * len * t + ny * k)}`;
  return `<path d="M${n1(x)} ${n1(y)}C${P(0.25, f)} ${P(0.7, f * 0.9 + b * 0.6)} ${P(1, b)}C${P(0.6, -f * 0.8 + b * 0.6)} ${P(0.2, -f)} ${n1(x)} ${n1(y)}Z" fill="${dg(tone(c, 0.28), tone(c, -0.2))}" stroke="${ink(c)}" stroke-width="1.5" stroke-linejoin="round"/><path d="M${n1(x)} ${n1(y)}Q${P(0.5, 0)} ${P(0.86, b * 0.8)}" fill="none" stroke="${tone(c, 0.5)}" stroke-width="1.3" opacity=".75"/>`;
}
/** 종이 한 장 */
export function paper(x: number, y: number, w: number, h: number, c = "#fbf0d4") {
  return `<rect x="${x + 2}" y="${y + 3}" width="${w}" height="${h}" fill="#000" opacity=".25"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${dg(tone(c, 0.35), tone(c, -0.1))}" stroke="${tone(c, -0.5)}" stroke-width="1.5"/>`;
}
/** 글씨가 있는 척하는 줄 */
export function scribble(x: number, y: number, w: number, n: number, step = 8, c = "#8a7450") {
  const r = rng(Math.round(x + y + w));
  return `<path d="${Array.from({ length: n }, (_, i) => `M${x} ${n1(y + i * step)}h${n1(w * (i === n - 1 ? 0.55 : 0.82 + r() * 0.18))}`).join("")}" stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;
}
/** 초 한 자루 (바닥 y). lit 이면 불꽃 */
export function candle(cx: number, y: number, h: number, lit: boolean, w = 11) {
  const t = y - h;
  return `${lit ? glow(cx, t - 14, 46, "#ffcf6a", 0.6) : ""}<rect x="${cx - w / 2}" y="${t}" width="${w}" height="${h}" rx="2" fill="${hg("#d9ccac", "#fffbee", "#c9b98f")}" stroke="#6a5a3a" stroke-width="1.4"/><path d="M${cx - w / 2} ${t + 3}q2 9 4 1q2 5 4 -1" fill="#fff" stroke="#b9a87c" stroke-width=".8"/><path d="M${cx} ${t}v-5" stroke="#2a1c10" stroke-width="1.8"/>${
    lit ? `<path d="M${cx} ${t - 21}Q${cx + 7} ${t - 10} ${cx} ${t - 3}Q${cx - 7} ${t - 10} ${cx} ${t - 21}Z" fill="#ffb52e" stroke="#e8741a" stroke-width="1"/><path d="M${cx} ${t - 14}Q${cx + 3} ${t - 8} ${cx} ${t - 4}Q${cx - 3} ${t - 8} ${cx} ${t - 14}Z" fill="#fff6c8"/>` : ""}`;
}
/** 커튼 한 폭. 주름이 잡히고 아래가 살짝 퍼진다. side −1 왼쪽, 1 오른쪽 */
export function curtain(x: number, y: number, w: number, h: number, c: string, side: number, tie = true) {
  const folds = 4;
  const pull = tie ? w * 0.34 * side : 0;
  const my = y + h * 0.62;
  const X = (k: number) => x + (w * k) / folds;
  let out = `<path d="M${x} ${y}H${x + w}Q${n1(x + w + pull * (side > 0 ? 1 : 0.15))} ${n1(y + h * 0.4)} ${n1(x + w + (side < 0 ? pull : 0))} ${n1(my)}L${x + w} ${y + h}H${x}L${n1(x + (side > 0 ? pull : 0))} ${n1(my)}Q${n1(x + pull * (side < 0 ? 1 : 0.15) * (side < 0 ? 0 : 1))} ${n1(y + h * 0.4)} ${x} ${y}Z" fill="${vg(tone(c, 0.1), tone(c, -0.14))}" stroke="${ink(c)}" stroke-width="2"/>`;
  for (let k = 1; k < folds; k++) {
    const mx = n1(X(k) + (side < 0 ? pull * (k / folds) : pull * (1 - k / folds)));
    out += `<path d="M${n1(X(k))} ${y + 3}Q${n1(X(k))} ${n1(y + h * 0.4)} ${mx} ${n1(my)}T${n1(X(k))} ${y + h - 3}" fill="none" stroke="${tone(c, -0.42)}" stroke-width="3" opacity=".6"/><path d="M${n1(X(k) + 4)} ${y + 3}Q${n1(X(k) + 4)} ${n1(y + h * 0.4)} ${n1(mx + 3)} ${n1(my)}T${n1(X(k) + 4)} ${y + h - 3}" fill="none" stroke="${tone(c, 0.35)}" stroke-width="2.4" opacity=".5"/>`;
  }
  if (tie) out += `<path d="M${n1(x + (side > 0 ? pull : 0) - 1)} ${n1(my - 4)}h${n1(w - Math.abs(pull) + 2)}v8h${n1(-(w - Math.abs(pull) + 2))}Z" fill="${metalV("#e0b354")}" stroke="#5a3e12" stroke-width="1.2"/>`;
  return out;
}
/** 양쪽 끝에 방울이 달린 커튼 봉 */
export const rod = (x0: number, x1: number, y: number, c = "#d9a94a") => `<rect x="${x0}" y="${y - 3}" width="${x1 - x0}" height="6" rx="3" fill="${metalV(c)}" stroke="${ink(c)}" stroke-width="1.4"/>${knob(x0, y, 6, c)}${knob(x1, y, 6, c)}`;
/** 밤하늘 창밖 (x,y,w,h 안) */
export function nightSky(x: number, y: number, w: number, h: number, seed = 4, hills = true) {
  const r = rng(seed);
  const stars = Array.from({ length: Math.round((w * h) / 900) }, () => `<circle cx="${n1(x + 4 + r() * (w - 8))}" cy="${n1(y + 4 + r() * h * 0.62)}" r="${n1(0.6 + r() * 1.1)}"/>`).join("");
  const tree = (tx: number, s: number) => `<path d="M${n1(tx)} ${n1(y + h)}l${n1(-9 * s)} 0l${n1(6 * s)} ${n1(-14 * s)}h${n1(-4 * s)}l${n1(7 * s)} ${n1(-20 * s)}l${n1(7 * s)} ${n1(20 * s)}h${n1(-4 * s)}l${n1(6 * s)} ${n1(14 * s)}Z"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${vg("#182a66", "#3f5ca8", "#8a93c8")}"/><g fill="#fff" opacity=".9">${stars}</g>${
    hills ? `<path d="M${x} ${n1(y + h * 0.8)}Q${n1(x + w * 0.25)} ${n1(y + h * 0.62)} ${n1(x + w * 0.5)} ${n1(y + h * 0.78)}T${x + w} ${n1(y + h * 0.72)}V${y + h}H${x}Z" fill="#33478c"/><path d="M${x} ${n1(y + h * 0.92)}Q${n1(x + w * 0.4)} ${n1(y + h * 0.8)} ${x + w} ${n1(y + h * 0.9)}V${y + h}H${x}Z" fill="#1f2f63"/><g fill="#18264f">${[0.06, 0.13, 0.22, 0.8, 0.9, 0.96].map((k, i) => tree(x + w * k, 0.75 + ((i * 7) % 5) * 0.12)).join("")}</g>` : ""}`;
}
/** 초승달 */
export function crescent(cx: number, cy: number, r: number) {
  const at = (deg: number) => `${n1(cx + r * Math.cos((deg * Math.PI) / 180))} ${n1(cy + r * Math.sin((deg * Math.PI) / 180))}`;
  return `${glow(cx, cy, r * 2.8, "#fff1c0", 0.55)}<path d="M${at(-100)}A${r} ${r} 0 1 0 ${at(35)}A${r} ${r} 0 0 1 ${at(-100)}Z" fill="#ffefb4" stroke="#fff8dc" stroke-width="1"/>`;
}

/** 비스듬히 놓인 열쇠. (cx, cy) 가 가운데, k 는 크기. note 면 머리가 음표 모양 */
export function key(cx: number, cy: number, k: number, c: string, note = false) {
  const body = note
    ? `<path d="M-13 6V-14L5 -18V2" fill="none" stroke-width="5" stroke-linejoin="round"/><path d="M-13 -9L5 -13" stroke-width="5"/><ellipse cx="-18" cy="7" rx="6.5" ry="5" transform="rotate(-16 -18 7)"/><ellipse cx="0" cy="3" rx="6.5" ry="5" transform="rotate(-16 0 3)"/><path d="M5 -4H30M22 -4V6M30 -4V8" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<circle cx="-16" r="9" fill="none" stroke-width="5.5"/><path d="M-6 0H26M17 0V9M26 0V11" fill="none" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const part = (stroke: string, grow: number, fill: string) => `<g fill="${fill}" stroke="${stroke}" stroke-width="${grow}">${body.replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${+w + grow}"`)}</g>`;
  return `<g transform="translate(${cx} ${cy}) rotate(-32) scale(${k})">${part(tone(c, -0.72), 3.4, tone(c, -0.72))}${part(c, 0, c)}<path d="${note ? "M-12 -13L4 -16.6M6 -5H29" : "M-23 -4A8.5 8.5 0 0 1 -12 -7.5M-4 -1.4H25"}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".85"/></g>`;
}
