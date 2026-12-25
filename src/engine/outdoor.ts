/**
 * 창밖 풍경. 낮 정원·밤하늘을 캔버스에 직접 그린다 (그림 파일 없이).
 * 온실처럼 사방이 트인 방은 panorama() 로 둥글게 두르고, 창문 하나면 nightView()/dayView() 를 붙인다.
 */
import * as THREE from "three";
import { seeded } from "./surfaces";
import { canvasTexture } from "./view3d";

type G = CanvasRenderingContext2D;

const smooth = (g: G, W: number, H: number, stops: [number, string][]) => {
  const s = g.createLinearGradient(0, 0, 0, H);
  for (const [t, c] of stops) s.addColorStop(t, c);
  g.fillStyle = s;
  g.fillRect(0, 0, W, H);
};

/** 뭉게구름. 가로로 이어 붙여도 끊기지 않게 양끝에도 한 번씩 더 그린다 */
export function paintClouds(g: G, W: number, top: number, bottom: number, n: number, seed: number, size = 1) {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const cx = ((i + 0.2 + rnd() * 0.6) / n) * W;
    const cy = top + rnd() * (bottom - top);
    const far = (cy - top) / Math.max(1, bottom - top); // 낮은 구름일수록 멀고 납작하다
    const s = size * (1.15 - far * 0.65) * (0.7 + rnd() * 0.6);
    const puffs: [number, number, number][] = [];
    const m = 9 + Math.floor(rnd() * 6);
    for (let k = 0; k < m; k++) {
      const u = (k + 0.5) / m - 0.5;
      puffs.push([u * 190 * s, -Math.cos(u * Math.PI) * (20 + rnd() * 26) * s, (17 + rnd() * 20) * s * (1 - Math.abs(u) * 0.9)]);
    }
    for (const shift of [-W, 0, W]) {
      if (cx + shift < -220 * s || cx + shift > W + 220 * s) continue;
      for (const [dy, c, a] of [[7 * s, "188,205,222", 0.5], [0, "255,255,255", 0.75]] as [number, string, number][])
        for (const [x, y, r] of puffs) {
          const f = g.createRadialGradient(cx + shift + x, cy + y + dy, 0, cx + shift + x, cy + y + dy, r);
          f.addColorStop(0, `rgba(${c},${a})`);
          f.addColorStop(0.6, `rgba(${c},${a * 0.6})`);
          f.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = f;
          g.fillRect(cx + shift + x - r, cy + y + dy - r, r * 2, r * 2);
        }
    }
  }
}

/** 물결치는 언덕 한 겹. 가로로 이어진다 */
export function paintHills(g: G, W: number, H: number, base: number, amp: number, seed: number, top: string, bottom = top) {
  const rnd = seeded(seed);
  const waves = [1, 2, 3, 5].map((k) => [k, rnd() * 6.28, 1 / k] as const);
  const s = g.createLinearGradient(0, base - amp, 0, base + amp * 2.4);
  s.addColorStop(0, top);
  s.addColorStop(1, bottom);
  g.fillStyle = s;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, base + waves.reduce((y, [k, p, a]) => y + Math.sin((x / W) * Math.PI * 2 * k + p) * a, 0) * amp * 0.55);
  g.lineTo(W, H);
  g.fill();
}

/** 둥근 나무들이 늘어선 숲. 해는 오른쪽 위에 있다 */
export function paintTrees(g: G, W: number, base: number, size: number, n: number, seed: number, tones: string[]) {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const cx = ((i + rnd()) / n) * W;
    const h = size * (0.6 + rnd() * 0.7);
    const w = h * (0.5 + rnd() * 0.35);
    const blobs = Array.from({ length: 16 }, (_, k) => {
      const a = rnd() * 6.28;
      const d = Math.sqrt(rnd()) * 0.62;
      const y = Math.sin(a) * d;
      return [Math.cos(a) * d * w, -h * 0.58 + y * h * 0.62, w * (0.2 + rnd() * 0.17), k < 7 ? 0 : k < 12 ? 1 : 2] as const;
    });
    for (const shift of [-W, 0, W]) {
      const x0 = cx + shift;
      if (x0 < -w * 2 || x0 > W + w * 2) continue;
      g.fillStyle = tones[0];
      g.fillRect(x0 - w * 0.045, base - h * 0.4, w * 0.09, h * 0.42);
      for (const [x, y, r, k] of blobs) {
        g.fillStyle = tones[k];
        const lift = k * w * 0.08;
        g.beginPath();
        g.arc(x0 + x + lift, base + y - lift, r * (1 - k * 0.17), 0, 6.3);
        g.fill();
      }
    }
  }
}

/** 잎이 촘촘한 생울타리 */
export function paintHedge(g: G, W: number, top: number, bottom: number, n: number, seed: number, tones: string[], leaf = 5) {
  const rnd = seeded(seed);
  g.fillStyle = tones[0];
  g.fillRect(0, top + leaf, W, bottom - top);
  for (let i = 0; i < n; i++) {
    const t = rnd();
    const x = rnd() * W;
    g.fillStyle = tones[Math.min(tones.length - 1, Math.floor((1 - t) * tones.length * 0.72 + rnd() * tones.length * 0.42))];
    g.beginPath();
    g.ellipse(x, top + t * (bottom - top), leaf * (0.6 + rnd() * 0.6), leaf * 0.45, rnd() * 3.14, 0, 6.3);
    g.fill();
  }
}

/** 방 둘레를 감싸는 풍경 벽. 그림 한 장을 repeat 번 이어 두른다. 안개의 영향을 받지 않는다 */
export function panorama(tex: THREE.Texture, o: { radius: number; bottom: number; height: number; repeat: number; turn?: number }) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(-o.repeat, 1); // 안쪽에서 보면 좌우가 뒤집히므로 되돌린다
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(o.radius, o.radius, o.height, 48, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, toneMapped: false })
  );
  m.position.y = o.bottom + o.height / 2;
  m.rotation.y = o.turn ?? 0;
  m.userData.noPick = true;
  return m;
}

/** 맑은 낮의 정원 (panorama 용. 아래 1/12 은 울타리) */
export const gardenView = () =>
  canvasTexture(2048, 640, (g) => {
    const [W, H] = [2048, 640];
    smooth(g, W, H, [[0, "#86c1ea"], [0.45, "#b4dcf2"], [0.82, "#e3f2f2"], [1, "#eaf4e6"]]);
    paintClouds(g, W, 130, 420, 9, 5, 1.25);
    paintHills(g, W, H, 498, 34, 3, "#a9cdd6", "#c9e0dc");
    paintHills(g, W, H, 522, 26, 8, "#9ccaa0", "#bcdcae");
    paintTrees(g, W, 556, 44, 90, 21, ["#7fae7c", "#92bd86", "#a5cb92"]);
    paintHills(g, W, H, 560, 10, 14, "#a8cf86", "#8fbf6c");
    paintTrees(g, W, 588, 92, 30, 33, ["#4c7f47", "#649a52", "#83b463"]);
    paintHedge(g, W, 582, H, 5200, 9, ["#2f5a2f", "#3f7238", "#558c45", "#74a955"], 4.5);
  });

/** 별과 달이 뜬 밤 (창문용) */
export function nightView(w: number, h: number, o: { moon?: [number, number, number]; crescent?: boolean; seed?: number; hills?: boolean } = {}) {
  return canvasTexture(w, h, (g) => {
    const rnd = seeded(o.seed ?? 5);
    smooth(g, w, h, [[0, "#14224a"], [0.7, "#2f4a82"], [1, "#5a6f9c"]]);
    for (let i = 0; i < 110; i++) {
      g.fillStyle = `rgba(255,250,225,${0.3 + rnd() * 0.65})`;
      g.beginPath();
      g.arc(rnd() * w, rnd() * h * 0.78, i % 9 ? w * 0.0016 : w * 0.0032, 0, 6.3);
      g.fill();
    }
    if (o.moon) {
      const [mx, my, r] = [o.moon[0] * w, o.moon[1] * h, o.moon[2] * h];
      const glow = g.createRadialGradient(mx, my, r * 0.4, mx, my, r * 3.6);
      glow.addColorStop(0, "rgba(255,240,190,0.55)");
      glow.addColorStop(1, "rgba(255,240,190,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fbf0c0";
      g.beginPath();
      if (o.crescent) {
        g.arc(mx, my, r, Math.PI * 0.5, Math.PI * 1.5, false);
        g.bezierCurveTo(mx - r * 0.5, my - r * 0.7, mx - r * 0.5, my + r * 0.7, mx, my + r);
      } else g.arc(mx, my, r, 0, 6.3);
      g.fill();
      if (!o.crescent) {
        g.fillStyle = "rgba(205,190,140,0.5)";
        for (const [x, y, k] of [[-0.3, -0.25, 0.22], [0.25, 0.1, 0.28], [-0.1, 0.45, 0.16], [0.4, -0.4, 0.13]]) {
          g.beginPath();
          g.arc(mx + x * r, my + y * r, k * r, 0, 6.3);
          g.fill();
        }
      }
    }
    if (o.hills !== false) {
      paintHills(g, w, h, h * 0.83, h * 0.07, 4, "#2c4274", "#24396a");
      paintHills(g, w, h, h * 0.9, h * 0.05, 9, "#1c2f58", "#182a50");
      g.fillStyle = "#101d3a";
      for (let i = 0; i < 9; i++) {
        const x = (i < 5 ? rnd() * 0.24 : 0.78 + rnd() * 0.22) * w;
        const t = h * (0.18 + rnd() * 0.17);
        g.beginPath();
        g.moveTo(x, h * 0.97 - t);
        g.lineTo(x + t * 0.2, h * 0.97);
        g.lineTo(x - t * 0.2, h * 0.97);
        g.fill();
      }
      paintHills(g, w, h, h * 0.96, h * 0.03, 17, "#101d3a");
    }
  });
}

/** 해가 비치는 낮 (창문용) */
export function dayView(w: number, h: number, o: { sun?: [number, number, number]; seed?: number; land?: boolean } = {}) {
  return canvasTexture(w, h, (g) => {
    smooth(g, w, h, [[0, "#7fc0ee"], [0.6, "#c0e2f4"], [1, "#eaf5f0"]]);
    if (o.sun) {
      const [x, y, r] = [o.sun[0] * w, o.sun[1] * h, o.sun[2] * h];
      const glow = g.createRadialGradient(x, y, r * 0.5, x, y, r * 4);
      glow.addColorStop(0, "rgba(255,246,196,0.95)");
      glow.addColorStop(0.25, "rgba(255,244,190,0.45)");
      glow.addColorStop(1, "rgba(255,244,190,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fffbe0";
      g.beginPath();
      g.arc(x, y, r, 0, 6.3);
      g.fill();
    }
    paintClouds(g, w, h * 0.12, h * 0.6, 4, o.seed ?? 3, h / 420);
    if (o.land !== false) {
      paintHills(g, w, h, h * 0.78, h * 0.06, 3, "#a5cfae", "#c4e0b8");
      paintTrees(g, w, h * 0.88, h * 0.15, 16, 7, ["#6c9f63", "#86b673", "#a2cb84"]);
      paintHills(g, w, h, h * 0.9, h * 0.03, 11, "#a4cd7c", "#8cbc66");
    }
  });
}
