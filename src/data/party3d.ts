import * as THREE from "three";
import type { GameState, View3D } from "../engine/types";
import { halo } from "../engine/atmosphere";
import { broadleaf, cornice, doorKnob, doorLeaf, drape, flame, hinge, Kit, moulding, mouldingGeometry, picture, pipe, place, pot, PROFILE, rod, rug, strip, swag, turned, turnedLeg, wainscot } from "../engine/props";
import { settings } from "../engine/settings";
import { bricks, parquet, printed, seeded } from "../engine/surfaces";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, type WallName, wallGroup, wallPiece } from "../engine/view3d";
import { allReady, candleCount, CAST, type CastId, clockFace, dawnView, FLOWER, NOTES, PARTY_COLORS, pennantArt, PHOTO_SIGN, photoArt, photoOrder, PREPS, SCRIPT_RULES, sheetArt, SOUVENIRS, stageOrder, STOPPED, svg, twin } from "./party";

/**
 * 「멈춘 생일 파티」 3D 버전.
 * 방은 7m × 7m, 천장 3.2m. 벽마다 그룹을 하나씩 두고 그 안에서는
 * "벽 = z 0, 방 안쪽 = +z, 오른쪽 = +x, 바닥 = y 0" 으로 놓는다. 단서 그림은 2D 그림을 그대로 쓴다.
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const TAU = Math.PI * 2;

type V3 = [number, number, number];
type Col = THREE.ColorRepresentation;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
const shade = (c: Col, k: number) => new THREE.Color(c).multiplyScalar(k);
const blend = (c: Col, d: Col, k: number) => new THREE.Color(c).lerp(new THREE.Color(d), k);

/** 벽 안의 자리 → 방 전체 좌표 (다가가는 자리를 정할 때) */
const at = (wall: WallName, x: number, y: number, z: number) =>
  ({ north: v(x, y, z - HALF), south: v(-x, y, HALF - z), east: v(HALF - z, y, x), west: v(z - HALF, y, -x) })[wall];

/* ───────────── 재질 (여러 물건이 같이 쓴다) ───────────── */

/** 조각마다 색이 다른 물건용: soft 천·털, paint 칠한 나무, shiny 매끈한 것, glow 스스로 빛나는 것 */
const makeMats = () => ({
  soft: mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
  paint: mat("#ffffff", { surface: "paint", vertexColors: true, roughness: 0.5 }),
  woodV: mat("#ffffff", { surface: "wood", vertexColors: true, roughness: 0.5 }),
  shiny: mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.2 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  gold: mat("#e2b355", { metalness: 0.78, roughness: 0.3 }),
  oak: mat("#b0733c", { surface: "wood", roughness: 0.48 }),
  oakDark: mat("#7a4a26", { surface: "wood", roughness: 0.55 }),
  cream: mat("#f6e3c6", { surface: "paint", roughness: 0.5 }),
  creamDeep: mat("#eccf9e", { surface: "paint", roughness: 0.5 }),
});
type Mats = ReturnType<typeof makeMats>;
let M: Mats;

/* ───────────── 그림 붙이기 ───────────── */

/** 2D 그림 조각을 텍스처로. 글자가 또렷한 고딕으로 나오게 한다 */
const art = (inner: string, viewBox: string, w: number, h: number) => svgTexture(svg(inner, viewBox).replace("<svg", `<svg font-family="sans-serif"`), w, h);
const flatPic = (tex: THREE.Texture, w: number, h: number, o: { glow?: number; clear?: boolean; rough?: number } = {}) => {
  const m = mat("#ffffff", { map: tex, roughness: o.rough ?? 0.7, ...(o.glow ? { emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: o.glow } : {}), ...(o.clear ? { transparent: true, alphaTest: 0.35 } : {}) });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.receiveShadow = true;
  return p;
};
/** 글자 팻말 (캔버스). bg 가 없으면 글자만 */
function sign(text: string, w: number, h: number, o: { bg?: string; color?: string; line?: string; px?: number; size?: number } = {}) {
  const px = o.px ?? 512;
  const H = Math.round((px * h) / w);
  const tex = canvasTexture(px, H, (g) => {
    if (o.bg) {
      g.fillStyle = o.bg;
      g.fillRect(0, 0, px, H);
    }
    if (o.line) {
      g.strokeStyle = o.line;
      g.lineWidth = H * 0.07;
      g.strokeRect(H * 0.08, H * 0.08, px - H * 0.16, H - H * 0.16);
    }
    g.fillStyle = o.color ?? "#5a2a18";
    g.font = `bold ${Math.round(H * (o.size ?? 0.58))}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, px / 2, H * 0.53);
  });
  return flatPic(tex, w, h, { clear: !o.bg });
}

/* ───────────── 작은 도형 ───────────── */

const starShape = (R: number, r = R * 0.45, n = 5) => {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU + Math.PI / 2;
    const q = i % 2 ? r : R;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return s;
};
const moonShape = (R: number) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, 0.75, TAU - 0.75, false);
  s.absarc(R * 0.62, 0, R * 0.69, TAU - 1.72, 1.72, true);
  s.closePath();
  return s;
};
const heartShape = (k: number) => {
  const s = new THREE.Shape();
  s.moveTo(0, -k);
  s.bezierCurveTo(-k * 1.6, 0, -k * 0.9, k * 1.1, 0, k * 0.35);
  s.bezierCurveTo(k * 0.9, k * 1.1, k * 1.6, 0, 0, -k);
  return s;
};
/** 얇게 도려낸 조각 */
const cut = (s: THREE.Shape, d = 0.012) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: d * 0.35, bevelThickness: d * 0.35, bevelSegments: 2, curveSegments: 14 });
const scaled = (m: THREE.Matrix4, s: V3) => m.multiply(new THREE.Matrix4().makeScale(...s));
const blob = (k: Kit, r: number, p: V3, c: Col, s: V3 = [1, 1, 1], rot?: V3, seg = 20) => k.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), scaled(place(...p, rot), s), c);
const lathe = (k: Kit, pts: [number, number][], c: Col, m: THREE.Matrix4 | null = null, seg = 26, from = 0, len = TAU) => k.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len), m, c);
const noPick = <T extends THREE.Object3D>(o: T) => {
  o.traverse((x) => (x.userData.noPick = true));
  return o;
};
/** 그룹 하나에 묶기 */
const group = (...kids: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...kids);
  return g;
};
const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0) => {
  o.position.set(x, y, z);
  o.rotation.y = ry;
  return o;
};
/** 리본 매듭 */
function bow(k: Kit, p: V3, c: Col, s = 1) {
  for (const d of [-1, 1]) {
    k.add(new THREE.TorusGeometry(0.05 * s, 0.017 * s, 10, 20), scaled(place(p[0] + d * 0.05 * s, p[1] + 0.022 * s, p[2], [0, 0, d * 0.35]), [1.15, 0.72, 1]), c);
    k.add(rod([p[0], p[1], p[2]], [p[0] + d * 0.075 * s, p[1] - 0.055 * s, p[2] + 0.012], 0.012 * s, 0.017 * s, 8), null, shade(c, 0.86));
  }
  blob(k, 0.022 * s, p, shade(c, 0.92));
}
/** 고깔모자 */
function partyHat(k: Kit, shinyK: Kit, p: V3, c: Col, dot: Col, s = 1, rot: V3 = [0, 0, 0]) {
  const m = place(p[0], p[1], p[2], rot, s);
  k.add(new THREE.ConeGeometry(0.075, 0.19, 26), m.clone().multiply(place(0, 0.095, 0)), c);
  blob(k, 0.022, v(0, 0.195, 0).applyMatrix4(m).toArray() as V3, dot, [s, s, s]);
  for (let i = 0; i < 9; i++) {
    const [t, a] = [0.16 + ((i * 0.37) % 0.6), i * 2.4];
    const r = 0.075 * (1 - t) + 0.001;
    shinyK.add(new THREE.SphereGeometry(0.009, 8, 6), m.clone().multiply(scaled(place(Math.sin(a) * r, t * 0.19, Math.cos(a) * r), [1, 1, 0.7])), dot);
  }
}

/* ───────────── 벽지와 깔개 ───────────── */

const drawStar = (g: CanvasRenderingContext2D, x: number, y: number, R: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const q = i % 2 ? R * 0.45 : R;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};
const drawHeart = (g: CanvasRenderingContext2D, x: number, y: number, k: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y + k);
  g.bezierCurveTo(x - k * 1.6, y, x - k * 0.9, y - k * 1.1, x, y - k * 0.35);
  g.bezierCurveTo(x + k * 0.9, y - k * 1.1, x + k * 1.6, y, x, y + k);
  g.fill();
};
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#ffbe80";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#fcae6c";
    g.fillRect(0, 0, 128, 512);
    g.fillRect(256, 0, 128, 512);
    g.fillStyle = "#fdebd0";
    for (let x = 0; x < 512; x += 128) g.fillRect(x - 3, 0, 6, 512);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const [x, y] = [64 + i * 128, 64 + j * 256 + (i % 2 ? 128 : 0)];
      drawStar(g, x, y, 32, "#e8705c");
      drawHeart(g, x, (y + 128) % 512, 21, "#5fb0a2");
      for (const [dx, c] of [[-38, "#f8dc8a"], [38, "#7aa6d8"]] as [number, string][]) {
        g.fillStyle = c;
        for (const edge of [0, 512]) {
          // 이음매에 걸린 점은 위아래에 한 번씩
          g.beginPath();
          g.arc(x + dx, ((y + 64) % 512) + edge, 8, 0, TAU);
          g.fill();
        }
      }
    }
  });

const partyRug = (g: CanvasRenderingContext2D, W: number, H: number) => {
  const ring = (r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(W / 2, H / 2, W * r, 0, TAU);
    g.fill();
  };
  ring(0.5, "#d9604c");
  ring(0.465, "#f6e2b8");
  ring(0.445, "#3f8f8a");
  for (let i = 0; i < 18; i++) drawStar(g, W / 2 + Math.cos((i / 18) * TAU) * W * 0.395, H / 2 + Math.sin((i / 18) * TAU) * W * 0.395, W * 0.026, "#f6d98a");
  ring(0.345, "#f6e2b8");
  ring(0.33, "#e6a84c");
  for (let i = 0; i < 12; i++) {
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate((i / 12) * TAU);
    g.fillStyle = PARTY_COLORS[i % 6];
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, W * 0.27, -TAU / 24, TAU / 24);
    g.fill();
    g.restore();
  }
  ring(0.15, "#f6e2b8");
  drawStar(g, W / 2, H / 2, W * 0.12, "#e2735c");
};

/** 삼각 깃발 줄 */
function bunting(k: Kit, x0: number, x1: number, y: number, sag: number, n: number, from = 0, z = 0.07) {
  const pos = (t: number): V3 => [x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z];
  k.add(pipe([0, 0.25, 0.5, 0.75, 1].map(pos), 0.006, 28, 6), null, "#a8744a");
  const w = (Math.abs(x1 - x0) / n) * 0.8;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const [x, yy] = pos(t);
    const slope = Math.atan2(-sag * 4 * (1 - 2 * t), x1 - x0);
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, -w * 1.12);
    s.closePath();
    const c = PARTY_COLORS[(i + from) % 6];
    const m = place(x, yy, z + 0.004, [0.05, 0, slope]);
    k.add(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), m, c);
    if ((i + from) % 2) k.add(new THREE.CircleGeometry(w * 0.12, 14), m.clone().multiply(place(0, -w * 0.36, 0.0055)), "#fff3d0");
    else k.add(new THREE.PlaneGeometry(w * 0.78, w * 0.09), m.clone().multiply(place(0, -w * 0.12, 0.0055)), "#fff3d0");
  }
}
/** 천장 띠를 따라 늘어진 꼬마전구 줄 */
function fairyLights(x0: number, x1: number, n: number) {
  const wire = new Kit();
  const bulbs = new Kit();
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const pt = (t: number): V3 => [x0 + (i + t) * w, 3.06 - 0.24 * t * (1 - t), 0.13];
    wire.add(pipe([0, 0.5, 1].map(pt), 0.0035, 10, 5), null, "#6a8a4a");
    for (const t of [0.08, 0.36, 0.64, 0.92]) {
      const [x, y, z] = pt(t);
      wire.add(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 8), place(x, y - 0.012, z), "#4a6a34");
      bulbs.add(new THREE.SphereGeometry(0.017, 10, 8), scaled(place(x, y - 0.036, z), [1, 1.35, 1]), ["#fff0b0", "#ff9a8a", "#a8e0ff", "#ffd05a"][(i * 4 + Math.round(t * 3.5)) % 4]);
    }
  }
  const g = noPick(group(wire.mesh(M.soft), bulbs.mesh(M.glow)));
  g.children[0].castShadow = g.children[1].castShadow = false;
  return g;
}
/** 주름 종이 공 등. 매단 자리에서 drop 만큼 아래 */
function lantern(k: Kit, x: number, y: number, z: number, r: number, drop: number, c: string) {
  const g = new THREE.SphereGeometry(r, 48, 18);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const f = 1 - 0.07 * Math.abs(Math.sin(a * 8));
    p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
  }
  g.computeVertexNormals();
  k.add(rod([x, y, z], [x, y - drop, z], 0.004, 0.004, 5), null, "#8a5a34");
  k.add(g, place(x, y - drop - r, z), c);
  for (const s of [1, -1]) k.add(new THREE.CylinderGeometry(r * 0.24, r * 0.24, 0.02, 16), place(x, y - drop - r + s * r * 0.98, z), "#e2b355");
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    k.add(rod([x + Math.cos(a) * r * 0.1, y - drop - r * 2, z + Math.sin(a) * r * 0.1], [x + Math.cos(a) * r * 0.16, y - drop - r * 2 - 0.11, z + Math.sin(a) * r * 0.16], 0.004, 0.006, 5), null, shade(c, 0.85));
  }
}

/* ───────────── 줄 인형 (6번 방과 같은 옷차림) ───────────── */

/** 발 밑이 원점, 앞이 +z. 키는 0.47~0.6m */
function makePuppet(id: CastId) {
  const fur = { rabbit: "#f2ece2", fox: "#ea7f36", owl: "#b98a58", bear: "#a06a42" }[id];
  const wear = { rabbit: "#ecbe1e", fox: "#3468cc", owl: "#8450c0", bear: "#35944e" }[id];
  const cape = id === "fox" || id === "owl";
  const light = blend(fur, "#fff2dc", 0.62);
  const dark = shade(fur, 0.62);
  const soft = new Kit();
  const shiny = new Kit();
  for (const x of [-0.036, 0.036]) {
    soft.add(rod([x, 0.025, 0], [x, 0.14, 0], 0.019, 0.021, 12), null, fur);
    blob(shiny, 0.026, [x, 0.018, 0.012], "#5b3622", [0.95, 0.7, 1.4]);
  }
  if (cape) {
    lathe(soft, [[0, 0.115], [0.06, 0.118], [0.07, 0.16], [0.062, 0.26], [0.042, 0.33], [0, 0.335]], shade(wear, 0.72));
    const c = new THREE.CylinderGeometry(0.047, 0.125, 0.27, 56, 6, true, 0.3, TAU - 0.6);
    const p = c.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const f = 1 + Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 11) * 0.085 * (0.5 - p.getY(i) / 0.27);
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f * 0.86);
    }
    c.computeVertexNormals();
    soft.add(c, place(0, 0.195, 0), wear);
    soft.add(new THREE.TorusGeometry(0.049, 0.014, 10, 28), place(0, 0.325, 0, [Math.PI / 2, 0, 0]), shade(wear, 1.12));
    blob(shiny, 0.015, [0, 0.312, 0.054], "#f2c65a", [1, 1, 0.6]);
  } else {
    lathe(soft, [[0, 0.112], [0.066, 0.114], [0.082, 0.15], [0.08, 0.2], [0.064, 0.28], [0.044, 0.33], [0, 0.335]], fur);
    lathe(soft, [[0.07, 0.125], [0.088, 0.15], [0.087, 0.2], [0.071, 0.28], [0.054, 0.32], [0.049, 0.322]], wear, null, 34, 0.2, TAU - 0.4);
    for (const y of [0.165, 0.21, 0.255]) blob(shiny, 0.0085, [0.026, y, 0.086 - Math.max(0, y - 0.18) * 0.16], "#f2d27a", [1, 1, 0.6], undefined, 10);
    for (const s of [-1, 1]) soft.add(new THREE.ConeGeometry(0.014, 0.034, 10), scaled(place(s * 0.017, 0.322, 0.056, [0, 0, s * 1.571]), [1, 1, 0.6]), shade(wear, 0.78));
  }
  for (const s of [-1, 1]) {
    // 곰은 오른손을 들어 달을 받친다
    const hand: V3 = id === "bear" && s > 0 ? [0.135, 0.235, 0.05] : [s * 0.124, 0.158, 0.022];
    soft.add(rod([s * 0.056, 0.29, 0.005], hand, 0.019, 0.015, 12), null, cape ? shade(wear, 0.72) : fur);
    blob(soft, 0.02, hand, light, [0.9, 1.1, 0.8]);
  }
  const Y = id === "owl" ? 0.385 : 0.395;
  const eye = (x: number, y: number, z: number, r = 0.0125) => {
    blob(shiny, r, [x, y, z], "#15100e", [1, 1.12, 0.6], undefined, 14);
    blob(shiny, r * 0.34, [x + r * 0.32, y + r * 0.42, z + r * 0.52], "#ffffff", undefined, undefined, 8);
  };
  const blush = (x: number, y: number, z: number) => blob(soft, 0.013, [x, y, z], "#f0a2a0", [1, 0.7, 0.35], undefined, 10);
  if (id === "rabbit") {
    blob(soft, 0.07, [0, Y, 0], fur, [1, 0.96, 0.95]);
    for (const s of [-1, 1]) {
      blob(soft, 0.02, [s * 0.032, Y + 0.125, -0.006], fur, [1, 3.7, 0.55], [0, 0, -s * 0.14]);
      blob(soft, 0.012, [s * 0.033, Y + 0.125, 0.004], "#f2aab2", [1, 4.6, 0.4], [0, 0, -s * 0.14]);
      blob(soft, 0.021, [s * 0.015, Y - 0.022, 0.058], "#ffffff", [1, 0.85, 0.7]);
      eye(s * 0.028, Y + 0.012, 0.06);
      blush(s * 0.045, Y - 0.016, 0.05);
    }
    blob(shiny, 0.0085, [0, Y - 0.008, 0.074], "#e2808e", [1.25, 0.85, 0.7]);
  } else if (id === "fox") {
    blob(soft, 0.071, [0, Y, 0], fur, [1.04, 0.94, 0.94]);
    for (const s of [-1, 1]) {
      soft.add(new THREE.ConeGeometry(0.03, 0.075, 18), scaled(place(s * 0.042, Y + 0.074, -0.004, [0, 0, -s * 0.2]), [1, 1, 0.55]), fur);
      soft.add(new THREE.ConeGeometry(0.018, 0.05, 14), scaled(place(s * 0.042, Y + 0.07, 0.008, [0, 0, -s * 0.2]), [1, 1, 0.5]), "#4a2a20");
      blob(soft, 0.034, [s * 0.03, Y - 0.02, 0.036], light, [1, 0.8, 0.85]);
      eye(s * 0.03, Y + 0.016, 0.059);
    }
    soft.add(new THREE.ConeGeometry(0.032, 0.085, 20), place(0, Y - 0.016, 0.082, [Math.PI / 2 + 0.06, 0, 0]), fur);
    blob(shiny, 0.0115, [0, Y - 0.016, 0.125], "#15100e", [1.15, 0.9, 0.9]);
    blob(soft, 0.036, [0.1, 0.12, -0.075], fur, [1, 2.5, 1], [0.5, 0, -0.75]);
    blob(soft, 0.026, [0.152, 0.168, -0.044], "#fff4e2", [1, 1.5, 1], [0.5, 0, -0.75]);
  } else if (id === "owl") {
    blob(soft, 0.083, [0, Y, 0], fur, [1, 0.94, 0.9]);
    for (const s of [-1, 1]) {
      soft.add(new THREE.ConeGeometry(0.02, 0.055, 12), place(s * 0.052, Y + 0.078, 0.004, [0, 0, -s * 0.45]), dark);
      soft.add(new THREE.CylinderGeometry(0.036, 0.034, 0.012, 26), place(s * 0.033, Y + 0.008, 0.066, [Math.PI / 2, 0, s * -0.14]), light);
      blob(shiny, 0.0235, [s * 0.033, Y + 0.008, 0.069], "#ffd95c", [1, 1, 0.4]);
      blob(shiny, 0.0135, [s * 0.032, Y + 0.008, 0.0775], "#15100e", [1, 1, 0.45]);
      blob(shiny, 0.0042, [s * 0.032 + 0.005, Y + 0.014, 0.0835], "#ffffff");
    }
    shiny.add(new THREE.ConeGeometry(0.012, 0.034, 12), place(0, Y - 0.024, 0.08, [Math.PI - 0.25, 0, 0]), "#f0a63a");
    for (let i = 0; i < 5; i++) blob(soft, 0.011, [(i - 2) * 0.019, Y + 0.058 - Math.abs(i - 2) * 0.006, 0.05], dark, [0.8, 1.3, 0.5], undefined, 10);
  } else {
    blob(soft, 0.073, [0, Y, 0], fur, [1.04, 0.96, 0.95]);
    for (const s of [-1, 1]) {
      blob(soft, 0.027, [s * 0.053, Y + 0.056, -0.004], fur, [1, 1, 0.6]);
      blob(soft, 0.017, [s * 0.053, Y + 0.056, 0.007], light, [1, 1, 0.5]);
      eye(s * 0.029, Y + 0.018, 0.06);
      blush(s * 0.05, Y - 0.012, 0.048);
    }
    blob(soft, 0.034, [0, Y - 0.018, 0.05], light, [1.05, 0.85, 0.85]);
    blob(shiny, 0.0125, [0, Y - 0.004, 0.079], "#15100e", [1.25, 0.85, 0.7]);
    // 막대에 단 종이 달
    soft.add(rod([0.135, 0.2, 0.055], [0.135, 0.4, 0.055], 0.0055, 0.0055, 8), null, "#8a5a30");
    shiny.add(cut(moonShape(0.075), 0.012), place(0.14, 0.45, 0.05, [0, 0, 0.35]), "#ffd75e");
  }
  return group(soft.mesh(M.soft), shiny.mesh(M.shiny));
}

/* ───────────── 할아버지와 할머니 (문이 열리면 서 있다) ───────────── */

function makePerson(haru: boolean) {
  const soft = new Kit();
  const shiny = new Kit();
  const coat = haru ? "#8656b4" : "#3a5ca8";
  const skin = "#f6cfa4";
  for (const s of [-1, 1]) {
    soft.add(rod([s * 0.075, 0.06, 0], [s * 0.075, 0.3, 0], 0.05, 0.052, 14), null, haru ? "#5a463c" : "#efbd2e");
    blob(soft, 0.062, [s * 0.075, 0.045, 0.03], haru ? "#3e2c24" : "#e0a820", [0.95, 0.72, 1.45]);
    // 바깥쪽 팔은 내리고 안쪽 팔은 서로에게 뻗는다
    const inside = haru ? s > 0 : s < 0;
    const hand: V3 = inside ? [s * 0.36, 0.86, 0.12] : [s * 0.27, 0.5, 0.06];
    soft.add(rod([s * 0.13, 0.82, 0], hand, 0.055, 0.05, 14), null, shade(coat, 0.9));
    blob(soft, 0.052, hand, skin);
  }
  lathe(soft, [[0, 0.17], [0.25, 0.17], [0.255, 0.2], [0.22, 0.45], [0.18, 0.7], [0.15, 0.84], [0.08, 0.92], [0, 0.93]], coat, scaled(place(0, 0, 0), [1, 1, 0.82]), 36);
  for (const y of [0.34, 0.48, 0.62, 0.75]) blob(shiny, 0.016, [0, y, 0.82 * (y < 0.45 ? 0.253 - (y - 0.2) * 0.12 : 0.22 - (y - 0.45) * 0.17) + 0.004], "#f2c65a", [1, 1, 0.5], undefined, 12);
  const Y = 1.08;
  blob(soft, 0.17, [0, Y, 0], skin, [1, 0.98, 0.95], undefined, 30);
  for (const s of [-1, 1]) {
    // 웃는 눈
    shiny.add(new THREE.TorusGeometry(0.026, 0.0065, 8, 16, Math.PI), place(s * 0.062, Y + 0.012, 0.15, [0, s * 0.36, 0]), "#2a1a10");
    blob(soft, 0.03, [s * 0.1, Y - 0.04, 0.123], "#f2a08e", [1, 0.7, 0.35]);
  }
  blob(soft, 0.02, [0, Y - 0.015, 0.165], shade(skin, 0.93));
  if (haru) {
    blob(soft, 0.125, [0, Y - 0.1, 0.075], "#f6f2ea", [1.15, 1.05, 0.75]);
    for (const s of [-1, 1]) blob(soft, 0.045, [s * 0.038, Y - 0.052, 0.158], "#ffffff", [1.1, 0.5, 0.5], [0, 0, -s * 0.25]);
    lathe(soft, [[0, 0.05], [0.24, 0.05], [0.245, 0.062], [0.17, 0.075], [0.165, 0.2], [0.13, 0.235], [0, 0.24]], "#3f9450", place(0, Y + 0.03, -0.01, [-0.06, 0, 0]), 32);
    soft.add(new THREE.TorusGeometry(0.168, 0.014, 8, 32), scaled(place(0, Y + 0.118, -0.012, [Math.PI / 2 - 0.06, 0, 0]), [1, 1, 1.4]), "#efbd3a");
    soft.add(new THREE.TorusGeometry(0.125, 0.042, 12, 28), place(0, 0.9, 0, [Math.PI / 2, 0, 0]), "#ee8a30");
    soft.box(0.085, 0.27, 0.03, 0.075, 0.76, 0.155, "#e07a22", [-0.1, 0, -0.05]);
  } else {
    blob(soft, 0.178, [0, Y + 0.022, -0.022], "#f4f0ea", [1.02, 1, 0.96], undefined, 30);
    for (const s of [-1, 1]) {
      blob(soft, 0.075, [s * 0.185, Y + 0.05, -0.02], "#f4f0ea");
      blob(soft, 0.1, [s * 0.066, Y + 0.12, 0.07], "#ffffff", [1, 0.52, 0.85], [0, 0, -s * 0.4]);
      blob(shiny, 0.026, [s * 0.135, Y + 0.09, 0.06], "#ee7f9c");
    }
    soft.add(new THREE.TorusGeometry(0.03, 0.0075, 8, 16, Math.PI), place(0, Y - 0.055, 0.152, [0, 0, Math.PI]), "#b04a40");
    soft.add(new THREE.TorusGeometry(0.1, 0.03, 10, 26), place(0, 0.89, 0, [Math.PI / 2, 0, 0]), "#f2d9a0");
  }
  return group(soft.mesh(M.soft), shiny.mesh(M.shiny));
}

/* ───────────── 추억 선반의 기념품 ───────────── */

/** 밑변 가운데가 원점, 높이 0.3m 안쪽 */
function makeSouvenir(i: number): THREE.Object3D {
  const p = new Kit(); // 칠한 것
  const s = new Kit(); // 매끈한 것
  const g = new THREE.Group();
  const paper = (inner: string, vb: string, w: number, h: number, px: number) => flatPic(art(inner, vb, px, Math.round((px * h) / w)), w, h);
  switch (SOUVENIRS[i].name) {
    case "책":
      [["#b8322a", 0.24, -0.075, 0], ["#2f66a8", 0.27, -0.015, 0], ["#d29a26", 0.235, 0.065, -0.24]].forEach(([c, h, x, r]) => {
        p.box(0.05, h as number, 0.16, x as number, (h as number) / 2 + 0.003, 0, c as string, [0, 0, r as number]);
        for (const k of [0.25, 0.78]) s.box(0.052, 0.012, 0.162, (x as number) - Math.sin(r as number) * ((h as number) * (k - 0.5)), (h as number) * k, 0, "#ffe2a0", [0, 0, r as number]);
      });
      break;
    case "꽃": {
      const t = pot(0.07, 0.1, "#c96a40");
      flowerKit(p, [0, 0.215, 0.03], 0.075);
      p.add(rod([0, 0.08, 0], [0, 0.21, 0.01], 0.006), null, "#4a8f3a");
      for (const d of [-1, 1]) p.add(new THREE.SphereGeometry(0.035, 12, 8), scaled(place(d * 0.045, 0.125, 0, [0, 0, -d * 0.7]), [0.45, 1.2, 0.2]), "#5aa84a");
      g.add(t);
      break;
    }
    case "별":
      s.add(cut(starShape(0.105), 0.03), place(0, 0.165, -0.015), "#ffce3a");
      s.add(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10), place(0, 0.055, 0), "#d2a048");
      s.add(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 24), place(0, 0.0125, 0), "#d2a048");
      break;
    case "오르골":
      p.box(0.24, 0.1, 0.16, 0, 0.052, 0, "#3f9a94").box(0.25, 0.014, 0.17, 0, 0.007, 0, "#efc466").box(0.24, 0.02, 0.16, 0, 0.17, -0.09, "#3f9a94", [-1.15, 0, 0]);
      g.add(put(sign("♪", 0.09, 0.09, { px: 128, size: 0.95, color: "#fff0b8" }), 0, 0.054, 0.0815));
      p.box(0.21, 0.006, 0.13, 0, 0.104, 0, "#d8465a");
      s.add(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 18), place(0, 0.115, 0.01, [0, 0, Math.PI / 2]), "#e8bf66");
      s.add(pipe([[0.12, 0.055, 0], [0.155, 0.055, 0], [0.155, 0.095, 0.01]], 0.006, 12, 6), null, "#e8bf66");
      blob(s, 0.012, [0.155, 0.1, 0.01], "#b8322a");
      break;
    case "톱니": {
      const gear = (R: number, n: number, c: Col, m: THREE.Matrix4) => {
        const sh = new THREE.Shape();
        for (let k = 0; k < n * 4; k++) {
          const a = ((k + 0.5) / (n * 4)) * TAU;
          const r = k % 4 < 2 ? R : R * 0.8;
          sh[k ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
        }
        sh.closePath();
        const hole = new THREE.Path();
        hole.absarc(0, 0, R * 0.24, 0, TAU, true);
        sh.holes.push(hole);
        s.add(cut(sh, 0.022), m, c);
      };
      gear(0.11, 12, "#d8a040", place(-0.03, 0.112, 0, [-0.06, 0, 0]));
      gear(0.062, 8, "#b87a44", place(0.1, 0.066, 0.045, [-0.06, 0, 0.2]));
      break;
    }
    case "인형": {
      const f = makePuppet("fox");
      f.scale.setScalar(0.5);
      g.add(f);
      break;
    }
    case "붓": {
      const sh = new THREE.Shape();
      sh.absellipse(0, 0, 0.125, 0.095, 0, TAU, false, 0);
      const hole = new THREE.Path();
      hole.absarc(0.06, -0.035, 0.022, 0, TAU, true);
      sh.holes.push(hole);
      const m = place(-0.01, 0.1, -0.02, [-0.22, 0, 0]);
      p.add(cut(sh, 0.012), m, "#d2a068");
      [[-0.075, 0.02], [-0.035, 0.055], [0.02, 0.058], [0.068, 0.03], [-0.07, -0.035]].forEach(([x, y], k) => s.add(new THREE.SphereGeometry(0.02, 14, 8), m.clone().multiply(scaled(place(x, y, 0.018), [1, 1, 0.4])), PARTY_COLORS[k]));
      p.add(rod([0.03, 0.02, 0.05], [0.115, 0.2, 0.02], 0.007, 0.005, 8), null, "#8a4a2a");
      p.add(new THREE.ConeGeometry(0.012, 0.045, 12), place(0.127, 0.226, 0.016, [0, 0, -0.44]), "#8450c0");
      break;
    }
    case "약병":
      g.add(turned([[0, 0], [0.075, 0.002], [0.09, 0.03], [0.088, 0.07], [0.06, 0.115], [0.028, 0.14], [0.026, 0.2], [0.032, 0.205]], mat("#e2fff4", { transparent: true, opacity: 0.32, roughness: 0.05 }), 30));
      lathe(s, [[0, 0.006], [0.07, 0.008], [0.083, 0.032], [0.081, 0.068], [0.066, 0.092], [0, 0.092]], "#ee6aa0", null, 28);
      p.add(new THREE.CylinderGeometry(0.028, 0.024, 0.04, 16), place(0, 0.215, 0), "#b98450");
      break;
    case "배": {
      const bottle = turned([[0, 0], [0.07, 0.004], [0.085, 0.03], [0.085, 0.17], [0.06, 0.205], [0.032, 0.22], [0.032, 0.265], [0.036, 0.27]], mat("#e6f8ff", { transparent: true, opacity: 0.22, roughness: 0.04 }), 30);
      bottle.rotation.z = -Math.PI / 2;
      bottle.position.set(-0.135, 0.125, 0);
      g.add(bottle);
      p.box(0.11, 0.024, 0.036, -0.04, 0.085, 0, "#3f86d0");
      p.box(0.03, 0.018, 0.003, -0.03, 0.193, 0, "#d8463c");
      p.add(rod([-0.045, 0.09, 0], [-0.045, 0.185, 0], 0.003), null, "#5a3a24");
      for (const [x, w] of [[-0.02, 0.05], [-0.07, 0.036]]) p.box(w, 0.06, 0.004, x, 0.14, 0.004, "#fff6e4");
      p.add(new THREE.CylinderGeometry(0.03, 0.028, 0.04, 16), place(0.142, 0.125, 0, [0, 0, Math.PI / 2]), "#b98450");
      for (const x of [-0.09, 0.03]) p.box(0.024, 0.05, 0.15, x, 0.025, 0, "#8a5228");
      break;
    }
    case "금화":
      for (let k = 0; k < 4; k++) s.add(new THREE.CylinderGeometry(0.06, 0.06, 0.017, 28), place(-0.05 + (k % 2) * 0.006, 0.009 + k * 0.018, 0), "#eab63a");
      for (let k = 0; k < 2; k++) s.add(new THREE.CylinderGeometry(0.06, 0.06, 0.017, 28), place(0.085, 0.009 + k * 0.018, 0.02), "#eab63a");
      s.add(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 32), place(0.045, 0.115, 0.03, [Math.PI / 2 - 0.2, 0, 0]), "#f4c84a");
      g.add(put(sign("H", 0.085, 0.085, { px: 128, size: 0.9, color: "#8a5e10" }), 0.045, 0.1155, 0.0395));
      g.children[g.children.length - 1].rotation.x = -0.2;
      break;
    case "호루라기":
      s.add(new THREE.CylinderGeometry(0.06, 0.06, 0.055, 30), place(0.03, 0.062, 0, [Math.PI / 2, 0, 0]), "#c98744");
      s.box(0.15, 0.036, 0.055, -0.05, 0.104, 0, "#c98744").box(0.03, 0.02, 0.056, -0.02, 0.118, 0, "#4a2810");
      s.add(new THREE.CylinderGeometry(0.03, 0.03, 0.058, 20), place(0.03, 0.062, 0, [Math.PI / 2, 0, 0]), "#7a4420");
      p.add(pipe([[0.085, 0.07, 0], [0.12, 0.03, 0.03], [0.08, 0.008, 0.07], [-0.02, 0.006, 0.075], [-0.1, 0.006, 0.05]], 0.006, 26, 6), null, "#d8483c");
      break;
    case "기차표": {
      const t = paper(`<rect width="240" height="130" rx="14" fill="#f6dfa8" stroke="#8a5a2a" stroke-width="6"/><text x="120" y="96" font-size="58" font-weight="bold" text-anchor="middle" fill="#2c4a90">3:40</text>${[60, 90, 120, 150, 180].map((x) => `<circle cx="${x}" cy="28" r="8" fill="#6a4a2a"/>`).join("")}`, "0 0 240 130", 0.24, 0.13, 384);
      p.box(0.05, 0.09, 0.05, 0, 0.045, -0.035, "#8a5228");
      t.position.set(0, 0.085, 0.006);
      t.rotation.x = -0.2;
      g.add(t);
      break;
    }
    case "우표": {
      const t = paper(`<rect x="4" y="4" width="152" height="180" fill="#fffaf0" stroke="#b9a68a" stroke-width="6" stroke-dasharray="12 8"/><rect x="20" y="20" width="120" height="148" fill="#a8d8f0"/><rect x="20" y="130" width="120" height="38" fill="#4f9ad0"/><path d="M62 146L70 70H90L98 146Z" fill="#fff"/><path d="M64 122L67 98H93L96 122Z" fill="#e0483e"/><rect x="70" y="50" width="20" height="20" fill="#ffd54a"/><path d="M62 50L80 30L98 50Z" fill="#e0483e"/>`, "0 0 160 188", 0.17, 0.2, 320);
      p.box(0.18, 0.21, 0.012, 0, 0.115, -0.008, "#f4ead6", [-0.12, 0, 0]).box(0.12, 0.02, 0.09, 0, 0.01, -0.01, "#8a5228");
      t.position.set(0, 0.1165, 0.0005);
      t.rotation.x = -0.12;
      g.add(t);
      break;
    }
    default: // 등대
      lathe(p, [[0, 0], [0.085, 0], [0.08, 0.02], [0.05, 0.028], [0, 0.028]], "#8a7a68");
      for (let k = 0; k < 5; k++) lathe(p, [[0.046 - k * 0.0042, 0.028 + k * 0.032], [0.0418 - k * 0.0042, 0.06 + k * 0.032]], k % 2 ? "#d8463c" : "#f6f0e4", null, 24);
      p.add(new THREE.CylinderGeometry(0.037, 0.034, 0.01, 22), place(0, 0.193, 0), "#5a4a44");
      p.add(new THREE.ConeGeometry(0.036, 0.04, 22), place(0, 0.258, 0), "#d8463c");
      const lamp = new Kit();
      lamp.add(new THREE.CylinderGeometry(0.019, 0.019, 0.04, 16), place(0, 0.218, 0), "#ffe9a0");
      const h = halo("#ffdf8a", 0.4, 0.55);
      h.position.y = 0.22;
      g.add(lamp.mesh(M.glow), h);
  }
  for (const m of [p.mesh(M.paint), s.mesh(M.shiny)]) if (m.geometry.getAttribute("position").count) g.add(m);
  return g;
}

/** 하나의 꽃 (바깥 · 안쪽 · 가운데 색은 FLOWER 대로). 얼굴이 +z */
function flowerKit(k: Kit, p: V3, r: number, tilt: V3 = [0, 0, 0]) {
  const m = place(...p, tilt);
  const petals = (n: number, d: number, a: number, b: number, z: number, c: Col, off: number) => {
    for (let i = 0; i < n; i++) {
      const t = off + (i / n) * TAU;
      k.add(new THREE.SphereGeometry(1, 16, 10), m.clone().multiply(place(Math.sin(t) * d, Math.cos(t) * d, z, [0, 0, -t])).multiply(new THREE.Matrix4().makeScale(a, b, r * 0.07)), i % 2 ? c : shade(c, 0.93));
    }
  };
  petals(8, r * 0.64, r * 0.25, r * 0.37, 0, FLOWER[0].color, 0);
  petals(8, r * 0.36, r * 0.15, r * 0.24, r * 0.08, FLOWER[1].color === "#ffffff" ? "#fdfaf2" : FLOWER[1].color, TAU / 16);
  k.add(new THREE.SphereGeometry(r * 0.21, 18, 12), m.clone().multiply(scaled(place(0, 0, r * 0.13), [1, 1, 0.55])), FLOWER[2].color);
}

/* ───────────── 케이크 ───────────── */

function makeCake() {
  const g = new THREE.Group();
  const p = new Kit();
  const s = new Kit();
  const rnd = seeded(5);
  lathe(s, [[0, 0], [0.13, 0], [0.14, 0.012], [0.05, 0.03], [0.045, 0.055], [0.4, 0.07], [0.425, 0.085], [0.425, 0.095], [0, 0.095]], "#f0dcae", null, 48);
  const tier = (r: number, y: number, h: number, body: Col, icing: Col, drips: number) => {
    lathe(p, [[0, y], [r, y], [r, y + h - 0.02], [r - 0.012, y + h], [0, y + h]], body, null, 56);
    lathe(s, [[r + 0.006, y + h - 0.035], [r + 0.011, y + h - 0.015], [r + 0.002, y + h + 0.007], [r - 0.02, y + h + 0.012], [0, y + h + 0.012]], icing, null, 56);
    for (let i = 0; i < drips; i++) {
      const a = (i / drips) * TAU;
      const l = (0.028 + rnd() * 0.04) * (r < 0.3 ? 0.5 : 1);
      blob(s, 0.02, [Math.sin(a) * (r + 0.002), y + h - 0.028 - l * 0.4, Math.cos(a) * (r + 0.002)], icing, [1.05, 0.9 + l * 18, 0.55], [0, a, 0], 12);
    }
  };
  tier(0.355, 0.095, 0.19, "#f7dcb8", "#f08aa8", 26);
  tier(0.255, 0.285, 0.2, "#ffe2c0", "#fff6ea", 20);
  // 크림과 딸기
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    lathe(s, [[0, 0], [0.036, 0.002], [0.04, 0.014], [0.026, 0.034], [0.01, 0.048], [0, 0.052]], "#fff4e6", place(Math.sin(a) * 0.372, 0.095, Math.cos(a) * 0.372), 12);
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    const at3: V3 = [Math.sin(a) * 0.305, 0.32, Math.cos(a) * 0.305];
    blob(s, 0.024, at3, "#dc3a34", [1, 1.2, 1], undefined, 14);
    s.add(new THREE.ConeGeometry(0.018, 0.012, 6), place(at3[0], at3[1] + 0.028, at3[2]), "#4a9a3e");
  }
  // 앞면 장식: 별 · 하트 · 달
  const deco = (sh: THREE.Shape, a: number, c: Col) => s.add(cut(sh, 0.008), place(Math.sin(a) * 0.357, 0.185, Math.cos(a) * 0.357, [0, a, 0]), c);
  deco(starShape(0.036), -0.62, "#eeb23a");
  deco(heartShape(0.026), 0, "#e0503f");
  deco(moonShape(0.034), 0.62, "#3f62b4");
  // 이름 띠
  const tex = canvasTexture(1024, 200, (c) => {
    c.font = "bold 128px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#c2442f";
    c.fillText("하루 ♥ 하나", 512, 106);
  });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2585, 0.2585, 0.1, 40, 1, true, -1, 2), mat("#ffffff", { map: tex, transparent: true, alphaTest: 0.3, roughness: 0.6 }));
  band.position.y = 0.378;
  noPick(band);
  g.add(p.mesh(M.paint), s.mesh(M.shiny), band);
  // 초: 줄무늬가 감긴 큰 초와 작은 초
  const candle = (h: number, r: number, c: string) => {
    const k = new Kit();
    const geo = new THREE.CylinderGeometry(r, r, h, 16, 1);
    k.add(geo, place(0, h / 2, 0), c);
    const turns = Math.round(h / 0.034);
    k.add(pipe(Array.from({ length: turns * 6 + 1 }, (_, i): V3 => [Math.sin((i / 6) * TAU) * r, 0.004 + ((h - 0.008) * i) / (turns * 6), Math.cos((i / 6) * TAU) * r]), r * 0.24, turns * 18, 5), null, "#fff8ea");
    k.add(rod([0, h, 0], [0, h + 0.012, 0], 0.0016, 0.0016, 5), null, "#3a2414");
    return k.mesh(M.shiny);
  };
  const TOP = 0.495;
  const big = Array.from({ length: 9 }, (_, i) => candle(0.145, 0.0135, PARTY_COLORS[i % 5]));
  const small = Array.from({ length: 9 }, (_, i) => candle(0.078, 0.0085, PARTY_COLORS[(i + 2) % 5]));
  g.add(...big, ...small);
  const flames = big.map(() => {
    const f = flame(1.15, "#ffb347", "#ffb02e");
    for (const k of [0, 1]) ((f.children[k] as THREE.Mesh).material as THREE.MeshBasicMaterial).toneMapped = false;
    f.children[2].visible = false; // 빛 번짐이 일곱 겹으로 쌓이면 불꽃이 안 보인다. 아래 하나로 대신한다
    f.visible = false;
    g.add(f);
    return f;
  });
  const shine = halo("#ffb95a", 1.0, 0.36);
  shine.position.set(0, TOP + 0.19, -0.05);
  g.add(shine);
  const set = (a: number, b: number, lit: boolean) => {
    shine.visible = lit;
    big.forEach((c, i) => {
      c.visible = i < a;
      c.position.set((i - (a - 1) / 2) * 0.052, TOP, -0.02);
      flames[i].visible = lit && i < a;
      flames[i].position.set(c.position.x, TOP + 0.157, -0.02);
    });
    small.forEach((c, i) => {
      c.visible = i < b;
      c.position.set((i - (b - 1) / 2) * 0.044, TOP, 0.09);
    });
  };
  return { g, set, flames };
}

/* ───────────── 방 만들기 ───────────── */

export function createParty3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  M = makeMats();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffe2b4");
  const paper = printed(wallpaper(), [1.0, 1.0], { relief: 0.35, roughness: 0.85, gloss: 0.3 });
  /** 시계가 가는 중인지 (시계가 멈춘 동안에는 색종이·난로·풍선도 멈춰 있다) */
  let running = false;
  let since = -1;

  /* ── 조명 ── */
  scene.add(new THREE.HemisphereLight("#fff3e4", "#a07050", 1.0));
  const lamp = new THREE.PointLight("#ffecd2", 15, 0, 1.5);
  lamp.position.set(0, 2.72, 0.2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.radius = 5;
  scene.add(lamp);
  const dawn = new THREE.DirectionalLight("#ffc896", 0.5);
  dawn.position.set(-1.5, 3, -5);
  scene.add(dawn);

  /* ── 바닥·천장·벽 ── */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), parquet({ tones: ["#b07840", "#a56d38", "#bd854b", "#9a6432"], width: 0.1, roughness: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#fff0d8", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  const carpet = rug(3.0, 3.0, partyRug, { round: true, fringe: "#d9604c" });
  scene.add(noPick(carpet));

  const DW = 1.5;
  const DH = 2.24;
  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name === "south") {
      const side = HALF - DW / 2;
      for (const s of [-1, 1]) {
        g.add(wallPiece(side, HEIGHT, s * (HALF + DW / 2) * 0.5, HEIGHT / 2, paper));
        const w = wainscot(side - 0.13, 0.92, 4, M.cream);
        w.position.x = s * (HALF + DW / 2 + 0.13) * 0.5;
        g.add(w);
      }
      g.add(wallPiece(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2, paper));
    } else g.add(wallPiece(HALF * 2, HEIGHT, 0, HEIGHT / 2, paper), wainscot(HALF * 2, 0.92, 9, M.cream));
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.16), M.gold));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 천장 장식: 등과 색 테이프 ── */
  const chand = new THREE.Group();
  chand.add(turned([[0, -0.15], [0.016, -0.14], [0.03, -0.115], [0.014, -0.09], [0.055, -0.045], [0.066, -0.015], [0.034, 0.02], [0.014, 0.06], [0.011, 0.36], [0.07, 0.36], [0.075, 0.38], [0, 0.38]], M.gold, 24));
  const arms = new Kit();
  const bulbs = new Kit();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.26;
    const q = (d: number, y: number): V3 => [Math.cos(a) * d, y, Math.sin(a) * d];
    arms.add(pipe([q(0.04, -0.02), q(0.16, -0.085), q(0.3, -0.07), q(0.37, -0.01), q(0.37, 0.01)], 0.009));
    arms.add(new THREE.CylinderGeometry(0.032, 0.015, 0.02, 18), place(...q(0.37, 0.014)));
    bulbs.add(new THREE.SphereGeometry(0.044, 18, 14), place(...q(0.37, 0.066)), k % 2 ? "#ffd9a0" : "#fff2d0");
    const h = halo("#ffd596", 0.55, 0.3);
    h.position.set(...q(0.37, 0.066));
    chand.add(h);
  }
  chand.add(arms.mesh(M.gold), bulbs.mesh(M.glow));
  chand.position.set(0, HEIGHT - 0.38, 0.2);
  scene.add(noPick(chand));
  const tape = new Kit();
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    const reach = 3.42 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const n = 40;
    const g = new THREE.PlaneGeometry(1, 0.07, n, 1);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const t = p.getX(k) + 0.5;
      const w = p.getY(k);
      const d = 0.1 + (reach - 0.1) * t;
      const twist = t * TAU * 3 + i;
      p.setXYZ(k, Math.cos(a) * d - Math.sin(a) * Math.cos(twist) * w, 3.13 - 0.55 * t * (1 - t) - 0.02 * t + Math.sin(twist) * w, 0.2 * (1 - t) + Math.sin(a) * d + Math.cos(a) * Math.cos(twist) * w);
    }
    g.computeVertexNormals();
    tape.add(g, null, PARTY_COLORS[i % 6]);
  }
  const tapes = tape.mesh(M.soft);
  tapes.castShadow = false;
  scene.add(noPick(tapes));

  /* 깃발 줄과 종이 등 */
  const flags = { north: new Kit(), east: new Kit(), south: new Kit(), west: new Kit() };
  for (const n of ["north", "east", "west"] as const) for (let i = 0; i < 3; i++) bunting(flags[n], -3.42 + i * 2.28, -3.42 + (i + 1) * 2.28, 2.99, 0.13, 10, i * 10 + { north: 0, east: 2, west: 4 }[n]);
  bunting(flags.south, -3.42, -1.06, 2.99, 0.14, 10, 1);
  bunting(flags.south, 1.06, 3.42, 2.99, 0.14, 10, 3);
  lantern(flags.north, -2.75, 3.1, 0.55, 0.17, 0.16, "#f0883e");
  lantern(flags.north, 2.95, 3.1, 0.7, 0.16, 0.1, "#3f9a94");
  lantern(flags.north, 2.2, 3.1, 0.5, 0.2, 0.28, "#e8574a");
  lantern(flags.east, 3.0, 3.1, 0.55, 0.18, 0.2, "#f0b03a");
  lantern(flags.west, -3.0, 3.1, 0.6, 0.18, 0.22, "#9a62cc");
  for (const n of ["north", "east", "south", "west"] as const) walls[n].add(noPick(flags[n].mesh(M.soft)), ...(n === "south" ? [fairyLights(-3.4, -1.05, 4), fairyLights(1.05, 3.4, 4)] : [fairyLights(-3.4, 3.4, 11)]));

  /* ───────── 북쪽: 창과 케이크 상 ───────── */
  const north = walls.north;
  const win = hotspot(new THREE.Group(), "window");
  const WW = 2.2, WH = 1.4;
  const view = flatPic(art(dawnView(0, 0, 660, 420), "0 0 660 420", 1320, 840), WW, WH, { glow: 0.5, rough: 0.6 });
  (view.material as THREE.MeshStandardMaterial).color.set("#a8a8a8"); // 바깥 빛이 하얗게 뜨지 않게
  view.position.z = 0.012;
  win.add(view, moulding(WW, WH, PROFILE.casing, M.cream, false, 1.05));
  const bars = new Kit();
  for (const x of [-WW / 6, WW / 6]) bars.box(0.045, WH, 0.04, x, 0, 0.032);
  bars.box(WW, 0.04, 0.036, 0, 0.3, 0.03).box(WW + 0.5, 0.05, 0.2, 0, -WH / 2 - 0.12, 0.1).box(WW + 0.36, 0.09, 0.05, 0, -WH / 2 - 0.19, 0.03);
  win.add(bars.mesh(M.cream));
  const coral = mat("#dd6a55", { surface: "velvet", roughness: 0.9, side: THREE.DoubleSide });
  const fringe = mat("#efc466", { surface: "rope", roughness: 0.6, side: THREE.DoubleSide });
  const ties = new Kit();
  for (const s of [-1, 1]) {
    const c = drape(0.46, 1.78, coral, { folds: 5, depth: 0.036, seed: s + 4, gather: 0.4 });
    c.position.set(s * 1.32, 0.86, 0.15);
    ties.add(new THREE.TorusGeometry(0.135, 0.014, 8, 24), scaled(place(s * 1.32, -0.12, 0.15, [Math.PI / 2, 0, 0]), [1.05, 0.6, 1]));
    ties.add(new THREE.SphereGeometry(0.038, 16, 12), place(s * 1.64, 0.88, 0.15));
    win.add(c);
  }
  ties.add(rod([-1.62, 0.88, 0.15], [1.62, 0.88, 0.15], 0.016, 0.016, 12));
  for (let i = 0; i < 4; i++) {
    const w = swag(0.72, 0.25, coral, fringe);
    w.position.set((i - 1.5) * 0.7, 0.87, 0.18 + (i % 2) * 0.012);
    win.add(w);
  }
  win.add(ties.mesh(M.gold));
  win.position.set(0, 1.86, 0);
  north.add(win);

  // 상과 하얀 상보
  const TW = 2.5, TD = 0.85, TY = 0.78, TZ = 0.36;
  const table = new THREE.Group();
  const clothTex = canvasTexture(512, 768, (g) => {
    g.fillStyle = "#fbf1e2";
    g.fillRect(0, 0, 512, 768);
    g.strokeStyle = "#dd6a55";
    g.lineWidth = 26;
    for (const x of [0, 256]) {
      g.beginPath();
      g.arc(x + 128, 40, 122, 0.12, Math.PI - 0.12);
      g.stroke();
    }
    for (const x of [0, 256]) {
      g.fillStyle = "#efbe4c";
      g.beginPath();
      g.arc(x, 62, 17, 0, TAU);
      g.arc(x + 256, 62, 17, 0, TAU);
      g.fill();
    }
    drawStar(g, 128, 400, 62, "#f0ba48");
    drawHeart(g, 384, 400, 44, "#ea8f7c");
    for (const [x, y] of [[256, 280], [0, 280], [512, 280], [256, 540], [0, 540], [512, 540]]) {
      g.fillStyle = "#8cc4b8";
      g.beginPath();
      g.arc(x, y, 13, 0, TAU);
      g.fill();
    }
    g.fillStyle = "#dd6a55";
    g.fillRect(0, 726, 512, 14);
  });
  clothTex.wrapS = THREE.RepeatWrapping;
  const CW = TW + 0.06, CD = TD + 0.03, CH = 0.66, SC = 0.22;
  const total = CD * 2 + CW;
  const skirt = new THREE.PlaneGeometry(1, 1, 220, 10);
  {
    const p = skirt.getAttribute("position") as THREE.BufferAttribute;
    const uv = skirt.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const s = uv.getX(i) * total;
      const t = 1 - uv.getY(i);
      const off = 0.008 + t * 0.035 + Math.sin((s / SC) * TAU) * 0.02 * t;
      const y = -t * (CH - 0.05 * (1 - Math.abs(Math.sin((s / SC) * Math.PI))));
      if (s < CD) p.setXYZ(i, -CW / 2 - off, y, s);
      else if (s < CD + CW) p.setXYZ(i, -CW / 2 + (s - CD), y, CD + off);
      else p.setXYZ(i, CW / 2 + off, y, CD - (s - CD - CW));
      uv.setXY(i, (s - CD - CW / 2) / (SC * 2) + 0.25, 1 - t);
    }
    skirt.computeVertexNormals();
    skirt.userData.worldUv = true;
  }
  const skirtMesh = new THREE.Mesh(skirt, mat("#ffffff", { map: clothTex, roughness: 0.92, side: THREE.DoubleSide }));
  skirtMesh.position.set(0, TY + 0.001, TZ - 0.015);
  skirtMesh.castShadow = skirtMesh.receiveShadow = true;
  table.add(skirtMesh, box(CW + 0.02, 0.02, CD + 0.02, mat("#fbf1e2", { surface: "cloth", roughness: 0.92 }), 0, TY - 0.008, TZ + TD / 2, 0.008));
  for (const x of [-TW / 2 + 0.12, TW / 2 - 0.12]) for (const z of [TZ + 0.1, TZ + TD - 0.1]) table.add(put(turnedLeg(TY - 0.04, 0.045, M.oak), x, 0, z));
  north.add(noPick(table));
  const top = TY + 0.003;

  const cakeG = hotspot(new THREE.Group(), "cake");
  const cake = makeCake();
  cake.g.scale.setScalar(1.18);
  cake.g.position.set(0, top, TZ + 0.42);
  // 초가 담긴 통
  const boxK = new Kit();
  lathe(boxK, [[0, 0], [0.06, 0], [0.075, 0.1], [0.079, 0.1], [0.079, 0.116], [0.068, 0.116], [0.056, 0.012]], "#4aa39c", null, 28);
  for (let i = 0; i < 9; i++) boxK.add(rod([Math.cos(i * 2.2) * 0.03, 0.02, Math.sin(i * 2.2) * 0.03], [Math.cos(i * 2.2) * 0.055, 0.17 + (i % 3) * 0.018, Math.sin(i * 2.2) * 0.055], 0.0095, 0.0095, 10), null, PARTY_COLORS[i % 5]);
  cakeG.add(cake.g, put(boxK.mesh(M.shiny), -0.64, top, TZ + 0.6), hitBox(1.02, 0.86, 0.9, 0, top + 0.43, TZ + 0.42), hitBox(0.22, 0.24, 0.2, -0.64, top + 0.1, TZ + 0.6));
  north.add(cakeG);
  const cakeLight = new THREE.PointLight("#ffbe66", 0, 3.2, 1.6);
  cakeLight.position.set(0, top + 0.78, TZ + 0.6);
  north.add(cakeLight);

  const cardG = hotspot(new THREE.Group(), "cakeCard");
  const cardArt = art(`<rect width="300" height="340" fill="#fff6de"/><rect x="12" y="12" width="276" height="316" fill="none" stroke="#dd6a55" stroke-width="7" stroke-dasharray="16 10"/><text x="150" y="104" font-size="56" font-weight="bold" text-anchor="middle" fill="#2c4a90">생일 카드</text><g transform="translate(60 128) scale(1.05)">${twin(46, 150, 1.25, false)}${twin(130, 150, 1.25, true)}</g>`, "0 0 300 340", 480, 544);
  const front = flatPic(cardArt, 0.27, 0.306);
  front.position.set(0, 0.15, 0.0045);
  const leafF = group(box(0.28, 0.315, 0.006, mat("#fbeccb", { surface: "paper" }), 0, 0.15, 0), front);
  const leafB = box(0.28, 0.315, 0.006, mat("#f0dcb0", { surface: "paper" }), 0, 0.15, 0);
  leafF.rotation.x = -0.2;
  leafF.position.z = 0.055;
  leafB.rotation.x = 0.24;
  leafB.position.z = -0.075;
  cardG.add(leafF, leafB, hitBox(0.34, 0.36, 0.26, 0, 0.17, 0));
  put(cardG, -0.99, top, TZ + 0.42, 0.28);
  north.add(cardG);

  const treats = hotspot(new THREE.Group(), "treats");
  const tr = new Kit();
  ["#efb52e", "#34569c", "#46a05c"].forEach((c, i) => {
    const [x, z] = [(i - 1) * 0.25, i === 1 ? 0.09 : 0];
    lathe(tr, [[0, 0], [0.06, 0], [0.105, 0.014], [0.11, 0.018], [0.06, 0.008], [0, 0.008]], "#f4f2ee", place(x, 0, z), 32);
    const cup = new THREE.CylinderGeometry(0.05, 0.036, 0.07, 48, 1);
    const cp = cup.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < cp.count; k++) {
      const a = Math.atan2(cp.getX(k), cp.getZ(k));
      const f = 1 + 0.045 * Math.sin(a * 16);
      cp.setXYZ(k, cp.getX(k) * f, cp.getY(k), cp.getZ(k) * f);
    }
    cup.computeVertexNormals();
    tr.add(cup, place(x, 0.044, z), c);
    [[0.052, 0.09], [0.04, 0.115], [0.026, 0.138]].forEach(([r, y]) => tr.add(new THREE.TorusGeometry(r * 0.55, r * 0.5, 12, 26), place(x, y, z, [Math.PI / 2, 0, 0]), "#fdeee0"));
    blob(tr, 0.017, [x, 0.168, z], "#d8362f");
  });
  treats.add(tr.mesh(M.shiny), hitBox(0.8, 0.26, 0.36, 0, 0.12, 0.04));
  treats.scale.setScalar(1.12);
  put(treats, 0.86, top, TZ + 0.5);
  north.add(treats);

  // 풍선
  const balloons = hotspot(new THREE.Group(), "balloons");
  const bk = new Kit();
  const strings = new Kit();
  const spots: [number, number, number, number, string][] = [[-0.3, 1.9, -0.05, 0.2, "#efb02e"], [0.13, 2.02, -0.12, 0.2, "#3f86d0"], [-0.05, 1.66, 0.14, 0.205, "#df4e42"], [0.36, 1.7, 0.02, 0.185, "#ec7f9e"], [-0.42, 1.5, 0.08, 0.175, "#42a05c"], [0.2, 1.36, 0.13, 0.165, "#9058c4"]];
  for (const [x, y, z, r, c] of spots) {
    const g = new THREE.SphereGeometry(r, 30, 22);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / r;
      const f = t < 0 ? 1 - 0.24 * t * t : 1;
      p.setXYZ(i, p.getX(i) * f, p.getY(i) * (t < 0 ? 1.28 : 1.06), p.getZ(i) * f);
    }
    g.computeVertexNormals();
    bk.add(g, place(x, y, z), c);
    bk.add(new THREE.ConeGeometry(0.022, 0.03, 12), place(x, y - r * 1.3, z), shade(c, 0.8));
    strings.add(pipe([[x, y - r * 1.34, z], [x * 0.7 + 0.03, y * 0.62, z * 0.7], [x * 0.25, 0.6, z * 0.3], [0, 0.26, 0]], 0.0028, 18, 5), null, "#fff4dc");
  }
  const air = group(bk.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.16 })), strings.mesh(M.soft));
  const weight = new Kit();
  weight.box(0.26, 0.22, 0.26, 0, 0.11, 0, "#efb02e").box(0.272, 0.05, 0.272, 0, 0.215, 0, "#e09c1e");
  for (const r of [0, Math.PI / 2]) weight.box(0.045, 0.247, 0.277, 0, 0.1235, 0, "#d8463c", [0, r, 0]);
  bow(weight, [0, 0.262, 0], "#d8463c", 0.95);
  balloons.add(air, weight.mesh(M.paint), hitBox(1.0, 1.0, 0.5, 0, 1.72, 0), hitBox(0.36, 0.4, 0.36, 0, 0.18, 0));
  put(balloons, -2.2, 0, 0.62);
  north.add(balloons);

  // 의자에 앉은 곰 인형 손님
  const teddy = hotspot(new THREE.Group(), "teddy");
  const chair = new Kit();
  const blue = "#4a86c4";
  for (const x of [-0.23, 0.23]) {
    chair.box(0.05, 0.46, 0.05, x, 0.23, 0.2, blue).box(0.05, 1.02, 0.05, x, 0.51, -0.2, blue);
  }
  const back = new THREE.Shape();
  back.moveTo(-0.25, 0);
  back.lineTo(0.25, 0);
  back.lineTo(0.25, 0.34);
  back.quadraticCurveTo(0.18, 0.5, 0, 0.51);
  back.quadraticCurveTo(-0.18, 0.5, -0.25, 0.34);
  back.closePath();
  chair.add(cut(back, 0.026), place(0, 0.62, -0.215), blue);
  chair.add(cut(starShape(0.075), 0.01), place(0, 0.985, -0.18), "#f4c84a");
  chair.box(0.54, 0.05, 0.48, 0, 0.455, 0, blue).box(0.42, 0.035, 0.03, 0, 0.2, 0.2, shade(blue, 0.85)).box(0.42, 0.035, 0.03, 0, 0.26, -0.2, shade(blue, 0.85));
  const bear = new Kit();
  const eyes = new Kit();
  const fur = "#c08248", belly = "#ecc894";
  bear.add(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 32), scaled(place(0, 0.51, 0.01), [1, 1, 0.92]), "#dd6a55");
  blob(bear, 0.155, [0, 0.68, 0], fur, [1, 1.02, 0.9], undefined, 28);
  blob(bear, 0.115, [0, 0.67, 0.055], belly, [1, 1.05, 0.8], undefined, 24);
  for (const s of [-1, 1]) {
    blob(bear, 0.07, [s * 0.115, 0.575, 0.14], fur, [0.95, 0.95, 1.6], [0, s * 0.3, 0]);
    blob(bear, 0.045, [s * 0.148, 0.58, 0.243], belly, [1, 1.05, 0.4], [0, s * 0.3, 0]);
    blob(bear, 0.052, [s * 0.165, 0.7, 0.045], fur, [0.9, 1.9, 0.9], [0.5, 0, s * 0.55]);
    blob(bear, 0.052, [s * 0.108, 1.015, -0.01], fur, [1, 1, 0.6]);
    blob(bear, 0.032, [s * 0.108, 1.013, 0.016], belly, [1, 1, 0.5]);
    blob(eyes, 0.017, [s * 0.052, 0.94, 0.128], "#15100e", [1, 1.1, 0.6]);
    blob(eyes, 0.005, [s * 0.052 + 0.006, 0.948, 0.138], "#ffffff");
  }
  blob(bear, 0.142, [0, 0.93, 0], fur, [1.05, 0.97, 0.95], undefined, 28);
  blob(bear, 0.062, [0, 0.898, 0.112], belly, [1.08, 0.85, 0.8]);
  blob(eyes, 0.02, [0, 0.918, 0.157], "#15100e", [1.25, 0.85, 0.7]);
  bow(bear, [0, 0.8, 0.135], "#d8463c", 0.85);
  partyHat(bear, eyes, [0.02, 1.045, 0.005], "#8c54c4", "#ffd766", 1.05, [-0.05, 0, -0.1]);
  teddy.add(chair.mesh(M.paint), bear.mesh(M.soft), eyes.mesh(M.shiny), hitBox(0.62, 1.3, 0.62, 0, 0.65, 0.02));
  put(teddy, 2.12, 0, 0.72, -0.5);
  north.add(teddy);

  /* ───────── 동쪽: 인형 무대 · 선물 · 시계 ───────── */
  const east = walls.east;
  const stage = hotspot(new THREE.Group(), "stage");
  const SW = 1.98, OW = 1.64, FLOOR = 0.98, OTOP = 2.0;
  const redWood = mat("#c23f44", { surface: "wood", roughness: 0.45 });
  const gilt = mat("#e0ad4c", { metalness: 0.7, roughness: 0.34 });
  stage.add(box(SW, 0.93, 0.66, redWood, 0, 0.465, 0.36), box(SW + 0.12, 0.05, 0.84, M.oak, 0, FLOOR - 0.025, 0.42), box(SW + 0.06, 0.07, 0.72, M.oakDark, 0, 0.035, 0.37));
  const deco = new Kit();
  for (let i = 0; i < 3; i++) {
    deco.add(mouldingGeometry(0.44, 0.56, PROFILE.bead, false, 1.2), place((i - 1) * 0.59, 0.5, 0.688));
    deco.add(cut(starShape(0.13), 0.016), place((i - 1) * 0.59, 0.49, 0.69));
  }
  // 금빛 무대 틀
  const fh = OTOP - FLOOR;
  for (const s of [-1, 1]) deco.box(0.17, fh, 0.12, s * (OW / 2 + 0.085), FLOOR + fh / 2, 0.6).box(0.2, 0.08, 0.15, s * (OW / 2 + 0.085), FLOOR + 0.04, 0.6).add(mouldingGeometry(0.075, fh - 0.24, PROFILE.bead, false, 0.8), place(s * (OW / 2 + 0.085), FLOOR + fh / 2 + 0.03, 0.659));
  deco.box(SW + 0.06, 0.2, 0.13, 0, OTOP + 0.1, 0.6).box(SW + 0.12, 0.04, 0.18, 0, OTOP + 0.21, 0.6);
  stage.add(deco.mesh(gilt));
  const crown = new THREE.Shape();
  crown.moveTo(-0.56, 0);
  crown.quadraticCurveTo(-0.52, 0.27, 0, 0.3);
  crown.quadraticCurveTo(0.52, 0.27, 0.56, 0);
  crown.closePath();
  const crownM = new THREE.Mesh(cut(crown, 0.05), redWood);
  crownM.position.set(0, OTOP + 0.23, 0.575);
  crownM.castShadow = true;
  const name = sign("H 인형극", 0.8, 0.19, { color: "#ffe6a0", px: 512, size: 0.76 });
  name.position.set(0, OTOP + 0.35, 0.6455);
  stage.add(crownM, name);
  const marquee = new Kit();
  for (let i = 0; i < 17; i++) marquee.add(new THREE.SphereGeometry(0.017, 12, 8), place((i - 8) * 0.112, OTOP + 0.1, 0.672), "#ffe9b0");
  stage.add(marquee.mesh(M.glow));
  // 옆판·윗판과 달밤 배경
  const shell = new Kit();
  for (const s of [-1, 1]) shell.box(0.04, fh + 0.2, 0.56, s * (SW / 2 - 0.02), FLOOR + (fh + 0.2) / 2, 0.3);
  shell.box(SW, 0.04, 0.58, 0, OTOP + 0.19, 0.3);
  stage.add(shell.mesh(redWood));
  const hill = flatPic(
    canvasTexture(1024, 700, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 700);
      for (const [t, c] of [[0, "#1c2c70"], [0.55, "#3a5aa6"], [1, "#86a8d8"]] as [number, string][]) sky.addColorStop(t, c);
      g.fillStyle = sky;
      g.fillRect(0, 0, 1024, 700);
      const rnd = seeded(17);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(255,248,214,${0.45 + rnd() * 0.5})`;
        g.beginPath();
        g.arc(rnd() * 1024, rnd() * 420, 1.4 + rnd() * 2.8, 0, TAU);
        g.fill();
      }
      for (const [x, y, r] of [[170, 150, 30], [430, 90, 22], [690, 170, 28], [900, 100, 24]]) drawStar(g, x, y, r, "#ffdf86");
      for (const [c, y, a] of [["#3f7a5a", 500, 46], ["#4f9658", 575, 34], ["#6ab060", 640, 20]] as [string, number, number][]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, 700);
        for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 130 + y) * a);
        g.lineTo(1024, 700);
        g.fill();
      }
    }),
    OW + 0.3, fh + 0.16, { rough: 0.9, glow: 0.22 }
  );
  hill.position.set(0, FLOOR + fh / 2 + 0.04, 0.045);
  stage.add(hill);
  const red = mat("#c22c3c", { surface: "velvet", roughness: 0.9, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const c = drape(0.2, fh, red, { folds: 4, depth: 0.026, seed: s + 9, gather: 0.35 });
    c.position.set(s * (OW / 2 - 0.03), OTOP, 0.53);
    stage.add(c);
  }
  for (let i = 0; i < 4; i++) {
    const w = swag(0.42, 0.2, red, fringe);
    w.position.set((i - 1.5) * 0.41, OTOP + 0.02, 0.555 + (i % 2) * 0.012);
    stage.add(w);
  }
  // 공연이 끝나면 위에서 내려오는 막
  const drop = drape(OW + 0.04, fh, red, { folds: 14, depth: 0.026, seed: 3 });
  drop.position.set(0, OTOP, 0.44);
  drop.scale.y = 0.02;
  stage.add(drop);
  const puppets = CAST.map((c) => {
    const p = makePuppet(c.id);
    p.scale.setScalar(1.24);
    stage.add(p);
    return p;
  });
  const clap = group(sign("짝짝짝!", 0.46, 0.15, { bg: "#fff6e2", color: "#b02c3a", line: "#e0ad4c", px: 384, size: 0.6 }), box(0.48, 0.17, 0.016, M.oak, 0, 0, -0.012));
  clap.position.set(0, 0.87, 0.875);
  stage.add(clap);
  const stageLight = new THREE.PointLight("#fff0cc", 1.1, 2.4, 1.4);
  stageLight.position.set(0, OTOP + 0.05, 1.15);
  stage.add(stageLight, hitBox(SW + 0.1, 2.4, 0.86, 0, 1.2, 0.43));
  put(stage, -1.52, 0, 0);
  east.add(stage);
  let dropTo = 0.02;

  // 대본
  const script = hotspot(new THREE.Group(), "script");
  const sk = new Kit();
  sk.add(rod([0, 0.1, 0], [0, 1.02, 0], 0.018, 0.015, 14));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    sk.add(pipe([[0, 0.16, 0], [Math.cos(a) * 0.12, 0.13, Math.sin(a) * 0.12], [Math.cos(a) * 0.21, 0.02, Math.sin(a) * 0.21]], 0.014, 14, 8));
  }
  const cutLine = (t: string) => { const i = t.length > 15 ? t.indexOf(" ", 12) : -1; return i < 0 ? [t] : [t.slice(0, i), t.slice(i + 1)]; };
  let ly = 128;
  const scriptArt = art(`<rect width="420" height="540" fill="#fdf2d8"/><rect x="14" y="14" width="392" height="512" fill="none" stroke="#c23f44" stroke-width="5"/><text x="210" y="72" font-size="44" font-weight="bold" text-anchor="middle" fill="#a82434">대본</text><text x="210" y="118" font-size="28" text-anchor="middle" fill="#5a3a28">《달을 훔친 여우》 마지막 장</text>${SCRIPT_RULES.map((r) => cutLine(r).map((l, i) => { const o = `<text x="${i ? 54 : 30}" y="${(ly += i ? 42 : 66)}" font-size="29" font-weight="bold" fill="#3a2414">${i ? "" : "· "}${l}</text>`; return o; }).join("")).join("")}`, "0 0 420 540", 840, 1080);
  const page = group(box(0.44, 0.56, 0.018, M.oak, 0, 0, -0.012), flatPic(scriptArt, 0.4, 0.514), box(0.46, 0.028, 0.06, M.oakDark, 0, -0.285, 0.014));
  page.children[1].position.z = 0.0005;
  page.position.set(0, 1.27, 0.02);
  page.rotation.x = -0.24;
  script.add(sk.mesh(M.oak), page, hitBox(0.5, 1.6, 0.42, 0, 0.8, 0));
  put(script, -0.17, 0, 0.62, 0.08);
  east.add(script);

  // 선물이 놓인 탁자
  const gt = new THREE.Group();
  const GX = 1.45, GY = 0.66, GW = 2.05, GD = 0.62;
  gt.add(box(GW, 0.05, GD, M.oak, GX, GY - 0.025, 0.42), box(GW - 0.16, 0.09, GD - 0.12, M.oak, GX, GY - 0.09, 0.42));
  for (const x of [-GW / 2 + 0.09, GW / 2 - 0.09]) for (const z of [0.18, 0.66]) gt.add(put(turnedLeg(GY - 0.05, 0.046, M.oak), GX + x, 0, z));
  gt.add(box(GW - 0.5, 0.006, GD + 0.012, mat("#ee9c8a", { surface: "cloth", roughness: 0.95 }), GX, GY + 0.002, 0.42, 0.002), box(GW - 0.5, 0.16, 0.006, mat("#ee9c8a", { surface: "cloth", roughness: 0.95 }), GX, GY - 0.075, 0.42 + GD / 2 + 0.006, 0.002));
  east.add(noPick(gt));

  /** 선물 상자. 뚜껑은 따로 움직인다 */
  const gift = (id: string, w: number, h: number, d: number, body: Col, ribbon: Col, motif: THREE.Shape, dots: V3[], motifColor: Col, tag: string, tagColor: string) => {
    const g = hotspot(new THREE.Group(), id);
    const b = new Kit();
    const T = 0.012;
    b.box(w, T, d, 0, T / 2, 0, body);
    for (const s of [-1, 1]) b.box(T, h, d, s * (w / 2 - T / 2), h / 2, 0, body).box(w, h, T, 0, h / 2, s * (d / 2 - T / 2), body);
    b.box(0.055, h, 0.004, 0, h / 2, d / 2 + 0.002, ribbon);
    for (const s of [-1, 1]) b.box(0.004, h, 0.055, s * (w / 2 + 0.002), h / 2, 0, ribbon);
    for (const [x, y, k] of dots) b.add(cut(motif, 0.004), place(x, y, d / 2 + 0.001, [0, 0, 0], k), motifColor);
    const lid = new Kit();
    lid.box(w + 0.035, 0.07, d + 0.035, 0, 0.012, 0, shade(body, 0.92)).box(0.056, 0.074, d + 0.041, 0, 0.0125, 0, ribbon).box(w + 0.041, 0.074, 0.056, 0, 0.0125, 0, ribbon);
    bow(lid, [0, 0.068, 0], ribbon, 1.5);
    const lidM = lid.mesh(M.paint);
    lidM.position.y = h - 0.01;
    const tagM = sign(tag, 0.3, 0.1, { bg: "#fff8e8", color: tagColor, line: tagColor, px: 320, size: 0.56 });
    tagM.position.set(0, 0.072, d / 2 + 0.012);
    const tagB = box(0.306, 0.106, 0.008, mat("#fff8e8", { surface: "paper" }), 0, 0.072, d / 2 + 0.007);
    g.add(b.mesh(M.paint), lidM, tagB, tagM);
    return { g, lid: lidM };
  };
  const sunDots: V3[] = [[-0.16, 0.24, 1], [0.16, 0.24, 1], [-0.17, 0.09, 1], [0.17, 0.09, 1]];
  const haruGift = gift("giftHaru", 0.46, 0.32, 0.38, "#f0b83a", "#d8463c", starShape(0.042, 0.026, 10), sunDots, "#fff0b4", "하루에게", "#a8621a");
  const lock = new Kit();
  lock.box(0.17, 0.085, 0.03, 0, 0, 0, "#dda83e");
  for (let i = 0; i < 3; i++) lock.add(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 22), place((i - 1) * 0.05, 0, 0.016, [Math.PI / 2, 0, 0]), "#f6ecd8");
  const lockM = lock.mesh(M.shiny);
  lockM.position.set(0, 0.19, 0.205);
  // 태엽 열쇠 (나비 모양)
  const windKey = () => {
    const k = new Kit();
    for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.034, 0.0105, 10, 22), scaled(place(s * 0.036, 0.055, 0, [0, 0, s * 0.3]), [1.1, 0.85, 1]));
    k.add(rod([0, 0.045, 0], [0, -0.055, 0], 0.011, 0.011, 14)).add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.03, 16), place(0, -0.052, 0));
    return k.mesh(M.gold);
  };
  const keyM = group(windKey(), halo("#ffe08a", 0.6, 0.6));
  keyM.position.set(0, 0.36, 0.02);
  keyM.scale.setScalar(1.35);
  const slip = box(0.2, 0.13, 0.004, mat("#fff8e8", { surface: "paper" }), -0.06, 0.32, -0.08);
  slip.rotation.set(-0.2, 0, 0.1);
  haruGift.g.add(lockM, keyM, slip, hitBox(0.52, 0.56, 0.46, 0, 0.26, 0));
  put(haruGift.g, GX - 0.66, GY + 0.005, 0.4, 0.08);
  east.add(haruGift.g);
  const hanaGift = gift("giftHana", 0.44, 0.38, 0.38, "#3f62b4", "#f0b83a", starShape(0.03), [[-0.15, 0.3, 1], [0.13, 0.27, 1.2], [-0.12, 0.18, 1.25], [0.16, 0.12, 1], [-0.17, 0.08, 0.9]], "#ffe28a", "하나에게", "#2c4a90");
  hanaGift.g.add(hitBox(0.5, 0.56, 0.44, 0, 0.27, 0));
  put(hanaGift.g, GX + 0.68, GY + 0.005, 0.4, -0.1);
  east.add(hanaGift.g);

  // 꽃병
  const vase = hotspot(new THREE.Group(), "vase");
  const vk = new Kit();
  const stems = new Kit();
  lathe(vk, [[0, 0], [0.055, 0], [0.085, 0.05], [0.09, 0.1], [0.062, 0.17], [0.05, 0.2], [0.062, 0.225], [0.056, 0.225], [0.044, 0.2]], "#4fa69e", null, 36);
  vk.add(new THREE.TorusGeometry(0.0885, 0.006, 8, 36), place(0, 0.09, 0, [Math.PI / 2, 0, 0]), "#fff4dc");
  const heads: [V3, number, V3][] = [[[0, 0.46, 0.05], 0.145, [-0.05, 0, 0]], [[-0.18, 0.37, 0.03], 0.09, [0, -0.3, 0.2]], [[0.18, 0.36, 0.03], 0.09, [0, 0.3, -0.2]]];
  for (const [p, r, tilt] of heads) {
    flowerKit(stems, p, r, tilt);
    stems.add(pipe([[0, 0.18, 0], [p[0] * 0.5, 0.26, 0], [p[0], p[1], p[2] - 0.02]], 0.0065, 14, 7), null, "#4a8f3a");
  }
  for (const s of [-1, 1]) for (const [y, l] of [[0.25, 0.75], [0.3, 0.5]]) blob(stems, 0.05, [s * 0.07, y, 0.04], "#5aa84a", [0.4, 1.25, 0.14], [0.2, 0, -s * l]);
  const vtag = sign("하나의 꽃", 0.28, 0.09, { bg: "#fff8e8", color: "#2c4a90", line: "#8cb4dc", px: 384, size: 0.58 });
  vtag.position.set(0, 0.052, 0.128);
  vtag.rotation.x = -0.25;
  const vtagB = box(0.286, 0.096, 0.006, mat("#fff8e8", { surface: "paper" }), 0, 0.051, 0.123);
  vtagB.rotation.x = -0.25;
  vase.add(vk.mesh(M.shiny), stems.mesh(M.paint), vtag, vtagB, hitBox(0.5, 0.66, 0.3, 0, 0.32, 0.03));
  put(vase, GX + 0.02, GY + 0.008, 0.44);
  east.add(vase);

  // 벽시계
  const clock = hotspot(new THREE.Group(), "clock");
  const caseS = new THREE.Shape();
  caseS.moveTo(-0.31, -0.62);
  caseS.lineTo(0.31, -0.62);
  caseS.lineTo(0.31, 0.12);
  caseS.absarc(0, 0.12, 0.31, 0, Math.PI, false);
  caseS.lineTo(-0.31, -0.62);
  const caseM = new THREE.Mesh(cut(caseS, 0.1), mat("#9a5c30", { surface: "wood", roughness: 0.42 }));
  caseM.castShadow = caseM.receiveShadow = true;
  caseM.position.z = 0.03;
  const FACE = 0.262;
  const rim = turned([[FACE - 0.006, 0], [FACE + 0.024, 0], [FACE + 0.03, 0.012], [FACE + 0.018, 0.03], [FACE + 0.002, 0.03], [FACE - 0.006, 0.014]], M.gold, 56);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.12, 0.165);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(FACE, 56), mat("#ffffff", { map: art(clockFace(100, 100, 98, null), "0 0 200 200", 768, 768), roughness: 0.5 }));
  dial.position.set(0, 0.12, 0.1725);
  const hand = (len: number, w: number, c: string, z: number) => {
    const g = new THREE.Group();
    const k = new Kit();
    k.box(w, len, 0.006, 0, len / 2 - 0.03, 0, c);
    k.add(new THREE.CylinderGeometry(w * 0.9, w * 0.9, 0.006, 18), place(0, 0, 0, [Math.PI / 2, 0, 0]), c);
    g.add(k.mesh(M.shiny));
    g.position.set(0, 0.12, 0.178 + z);
    return g;
  };
  const hourHand = hand(0.155, 0.02, "#3a2414", 0);
  const minHand = hand(0.225, 0.014, "#3a2414", 0.008);
  const secHand = hand(0.24, 0.006, "#d0443c", 0.016);
  const face2 = new Kit();
  face2.add(new THREE.SphereGeometry(0.018, 16, 10), place(0, 0.12, 0.196)); // 가운데 못
  face2.add(new THREE.TorusGeometry(0.02, 0.005, 8, 20), place(-0.085, 0.03, 0.176)); // 태엽 구멍
  const holeD = new THREE.Mesh(new THREE.CircleGeometry(0.018, 18), new THREE.MeshBasicMaterial({ color: "#1c0e06" }));
  holeD.position.set(-0.085, 0.03, 0.1755);
  const boxW = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.32), mat("#3a2010", { surface: "wood", roughness: 0.7 }));
  boxW.position.set(0, -0.4, 0.1655);
  const pend = new THREE.Group();
  pend.add(turned([[0, 0], [0.058, 0.004], [0.062, 0.012], [0.05, 0.02], [0, 0.024]], M.gold, 30));
  pend.children[0].rotation.x = Math.PI / 2;
  pend.children[0].position.y = -0.27;
  const pr = new Kit().add(rod([0, 0, 0.006], [0, -0.23, 0.006], 0.006)).mesh(M.gold);
  pend.add(pr);
  pend.position.set(0, -0.215, 0.175);
  const finial = new Kit();
  blob(finial, 0.035, [0, 0.47, 0.085], "#ffffff");
  finial.add(new THREE.ConeGeometry(0.014, 0.05, 12), place(0, 0.52, 0.085)).box(0.7, 0.035, 0.18, 0, -0.63, 0.09);
  const wound = windKey();
  wound.position.set(-0.085, 0.03, 0.235);
  wound.rotation.x = -Math.PI / 2;
  wound.scale.setScalar(0.8);
  clock.add(caseM, rim, dial, hourHand, minHand, secHand, face2.mesh(M.gold), holeD, boxW, moulding(0.36, 0.32, PROFILE.bead, M.gold, false, 0.9).translateY(-0.4).translateZ(0.163), pend, finial.mesh(M.gold), wound, hitBox(0.72, 1.24, 0.24, 0, -0.08, 0.12));
  clock.scale.setScalar(1.14);
  put(clock, GX + 0.02, 2.13, 0);
  east.add(clock);

  /* ───────── 남쪽: 두 짝 문 ───────── */
  const south = walls.south;
  // 문 너머: 아침 햇살이 드는 작은 현관
  const porch = new THREE.Group();
  const bright = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.4), new THREE.MeshBasicMaterial({ map: canvasTexture(512, 400, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 400);
    for (const [t, c] of [[0, "#ffe2a4"], [0.5, "#fff4d0"], [0.72, "#ffe6b8"]] as [number, string][]) sky.addColorStop(t, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 400);
    const sun = g.createRadialGradient(256, 190, 10, 256, 190, 190);
    sun.addColorStop(0, "rgba(255,255,255,1)");
    sun.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = sun;
    g.fillRect(0, 0, 512, 400);
  }), toneMapped: false }));
  bright.position.set(0, 1.4, -1.35);
  const porchFloor = box(2.6, 0.04, 1.4, mat("#d8a468", { surface: "wood" }), 0, -0.02, -0.7);
  const haru = makePerson(true);
  const hana = makePerson(false);
  put(haru, -0.34, 0, -0.42, 0.28);
  put(hana, 0.34, 0, -0.42, -0.28);
  const love = new THREE.Mesh(cut(heartShape(0.08), 0.03), mat("#e8503f", { surface: false, roughness: 0.3, emissive: "#e8503f", emissiveIntensity: 0.35 }));
  love.position.set(0, 1.42, -0.42);
  porch.add(bright, porchFloor, haru, hana, love);
  south.add(noPick(porch));
  const porchLight = new THREE.PointLight("#fff0c8", 0, 6, 1.2);
  porchLight.position.set(0, 1.9, 0.5);
  south.add(porchLight);
  const caseD = moulding(DW, DH, PROFILE.casing, M.creamDeep, true, 1.15);
  caseD.position.y = DH / 2;
  const jamb = new Kit();
  for (const s of [-1, 1]) jamb.box(0.03, DH, 0.16, s * (DW / 2 + 0.012), DH / 2, -0.07);
  jamb.box(DW + 0.05, 0.03, 0.16, 0, DH + 0.012, -0.07).box(DW + 0.38, 0.05, 0.12, 0, DH + 0.15, 0.06);
  south.add(caseD, jamb.mesh(M.creamDeep));

  const door = hotspot(new THREE.Group(), "door");
  const doorWood = mat("#f7e4c2", { surface: "paint", roughness: 0.42 });
  const doorIn = mat("#efc98e", { surface: "paint", roughness: 0.42 });
  const half = DW / 2;
  const leaves = [-1, 1].map((s) => {
    const hingeG = new THREE.Group();
    hingeG.position.set(s * half, 0, 0);
    const l = doorLeaf(half - 0.004, DH, 0.055, doorWood, doorIn, [[0.5, 0.71, 0.74, 0.42], [0.5, 0.25, 0.74, 0.36]]);
    l.position.x = s < 0 ? 0 : -half + 0.004;
    const kn = doorKnob(M.gold, false);
    kn.position.set(-s * (half - 0.09), 0.92, 0.028);
    hingeG.add(l, kn);
    for (const y of [0.25, DH / 2, DH - 0.25]) {
      const h = hinge(M.gold, 0.13);
      h.position.set(-s * 0.006, y, 0.032);
      hingeG.add(h);
    }
    door.add(hingeG);
    return hingeG;
  });
  // 해와 달 장식
  const sunK = new Kit();
  for (let i = 0; i < 12; i++) sunK.add(new THREE.ConeGeometry(0.03, 0.075, 4), scaled(place(Math.sin((i / 12) * TAU) * 0.165, Math.cos((i / 12) * TAU) * 0.165, 0, [0, 0, (-i / 12) * TAU]), [1, 1, 0.4]), "#ee9a2a");
  sunK.add(new THREE.SphereGeometry(0.125, 32, 20), scaled(place(0, 0, 0), [1, 1, 0.22]), "#f7c02c");
  for (const x of [-0.042, 0.042]) blob(sunK, 0.014, [x, 0.02, 0.024], "#5a3412", [1, 1.2, 0.5]);
  sunK.add(new THREE.TorusGeometry(0.045, 0.007, 8, 20, Math.PI), place(0, -0.012, 0.024, [0, 0, Math.PI]), "#5a3412");
  const sunM = sunK.mesh(M.shiny);
  sunM.position.set(half / 2, DH * 0.71, 0.046);
  leaves[0].add(sunM);
  const moonK = new Kit();
  moonK.add(new THREE.SphereGeometry(0.185, 36, 20), scaled(place(0, 0, 0), [1, 1, 0.14]), "#3a58a8");
  moonK.add(cut(moonShape(0.115), 0.012), place(-0.03, 0, 0.022, [0, 0, 0.4]), "#ffe08a");
  moonK.add(cut(starShape(0.042), 0.01), place(0.075, 0.03, 0.022), "#fff0b8");
  moonK.add(cut(starShape(0.024), 0.01), place(0.03, 0.1, 0.018), "#fff0b8");
  const moonM = moonK.mesh(M.shiny);
  moonM.position.set(-half / 2, DH * 0.71, 0.042);
  leaves[1].add(moonM);
  const lockG = new THREE.Group();
  const plate = box(0.4, 0.27, 0.06, M.gold, 0, 0, 0, 0.022);
  const wheels = new Kit();
  for (const s of [-1, 1]) wheels.add(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 30), place(s * 0.078, 0, 0.006, [0, 0, Math.PI / 2]), "#fbf1dc");
  const wheelText = ["?", "·"].map((t) => {
    const p = sign(`${t} ${t}`, 0.3, 0.14, { px: 384, size: 0.8, color: "#4a2c1c" });
    p.position.set(0, 0, 0.0825);
    return p;
  });
  const lockGlow = halo("#ffe08a", 1.3, 0.65);
  lockGlow.position.z = 0.09;
  lockG.add(plate, wheels.mesh(M.shiny), ...wheelText, lockGlow);
  lockG.position.set(0, 1.2, 0.055);
  door.add(lockG, hitBox(DW, DH, 0.1, 0, DH / 2, 0));
  south.add(door);

  // 문 위 깃발 다섯 장
  const banner = hotspot(new THREE.Group(), "banner");
  const line = new Kit();
  line.add(pipe([[-1.02, 3.0, 0.07], [-0.5, 2.945, 0.09], [0, 2.93, 0.1], [0.5, 2.945, 0.09], [1.02, 3.0, 0.07]], 0.009, 30, 8), null, "#a8744a");
  const pennants = PREPS.map((_, i) => {
    const g = new THREE.Group();
    const [on, off] = [true, false].map((lit) => {
      const t = art(pennantArt(i, lit, 5, 4, 60, 84), "0 0 70 92", 420, 552);
      return flatPic(t, 0.35, 0.46, { clear: true, glow: lit ? 0.45 : 0.05 });
    });
    const shine = halo("#ffe27a", 0.62, 0.42);
    shine.position.z = -0.01;
    g.add(on, off, shine);
    g.position.set((i - 2) * 0.37, [2.755, 2.72, 2.71, 2.72, 2.755][i], 0.115);
    g.rotation.set(-0.04, 0, [0.07, 0.03, 0, -0.03, -0.07][i]);
    line.box(0.03, 0.05, 0.03, (i - 2) * 0.37, [2.957, 2.935, 2.93, 2.935, 2.957][i], 0.1, "#c98a4e");
    banner.add(g);
    return { g, on, off, shine };
  });
  banner.add(line.mesh(M.soft), hitBox(1.95, 0.5, 0.12, 0, 2.74, 0.1));
  south.add(banner);

  // 난로
  const FX = -2.0;
  const fire = hotspot(new THREE.Group(), "fireplace");
  const brick = bricks({ tones: ["#c4674a", "#b85c42", "#cf7354", "#ad5139"], gap: "#dcc0a0", brick: [0.2, 0.075], rough: 0.3, joint: 0.009 });
  const FW = 1.44, FH = 1.16, FD = 0.4, HW = 0.78, HH = 0.76;
  const bk2 = new Kit();
  for (const s of [-1, 1]) bk2.box((FW - HW) / 2, FH, FD, s * (FW + HW) * 0.25, FH / 2, FD / 2);
  bk2.box(HW, FH - HH, FD, 0, HH + (FH - HH) / 2, FD / 2);
  const inside = new Kit();
  // 안쪽 뒷면은 벽판보다 앞에 두어 비치지 않게 한다
  inside.box(HW, HH, 0.02, 0, HH / 2, 0.065, "#4a2416").box(HW, 0.02, FD, 0, 0.01, FD / 2, "#3a1c10");
  const mantel = new Kit();
  mantel.box(FW + 0.24, 0.07, FD + 0.16, 0, FH + 0.075, (FD + 0.16) / 2).box(FW + 0.12, 0.045, FD + 0.08, 0, FH + 0.02, (FD + 0.08) / 2);
  const surround = moulding(HW, HH, PROFILE.casing, M.cream, true, 0.85);
  surround.position.set(0, HH / 2, FD);
  const hearth = box(FW + 0.1, 0.035, 0.3, mat("#c9b49a", { surface: "stone", roughness: 0.8 }), 0, 0.0175, FD + 0.15);
  const logs = new Kit();
  ([[-0.26, 0.07, 0.24, 0.26, 0.085, 0.24, 0.05], [-0.24, 0.075, 0.13, 0.22, 0.07, 0.15, 0.048], [-0.15, 0.15, 0.2, 0.18, 0.165, 0.17, 0.043]] as number[][]).forEach(([a, b, c, d, f, g2, r]) => {
    logs.add(rod([a, b, c], [d, f, g2], r, r * 0.9, 14), null, "#7a4a2a");
    for (const [x, y, z] of [[a, b, c], [d, f, g2]]) blob(logs, r * 0.94, [x, y, z], "#d8a06a", [0.14, 1, 1], undefined, 14);
  });
  const fireLayers = ([
    ["#ff7a2a", 1, 0.17, [[-0.2, 0.62], [-0.07, 0.95], [0.08, 1.08], [0.21, 0.72]]],
    ["#ffb23a", 0.74, 0.2, [[-0.14, 0.8], [0.0, 1.05], [0.14, 0.9]]],
    ["#fff0a8", 0.46, 0.225, [[-0.07, 1], [0.07, 1.15]]],
  ] as [string, number, number, [number, number][]][]).map(([c, k, z, tongues]) => {
    const m = new Kit();
    for (const [x, h] of tongues) lathe(m, [[0, 0], [0.075, 0.012], [0.1, 0.07], [0.086, 0.15], [0.05, 0.24], [0.02, 0.305], [0, 0.33]], c, scaled(place(x, 0, 0, [0, 0, -x * 0.5]), [k, k * h * 1.25, k * 0.6]), 20);
    const f = noPick(m.mesh(M.glow));
    f.castShadow = f.receiveShadow = false;
    f.position.set(0, 0.13, z);
    fire.add(f);
    return f;
  });
  const fireHalo = halo("#ff9a3a", 1.5, 0.5);
  fireHalo.position.set(0, 0.32, 0.26);
  fire.add(fireHalo);
  const fireLight = new THREE.PointLight("#ff9440", 2.6, 3.4, 1.5);
  fireLight.position.set(0, 0.5, 0.55);
  const mk = new Kit();
  const mantelFlames = [-0.62, 0.62].map((x) => {
    lathe(mk, [[0, 0], [0.05, 0], [0.052, 0.012], [0.02, 0.03], [0.016, 0.06], [0.034, 0.075], [0, 0.078]], "#dda83e", place(x, FH + 0.11, 0.3), 22);
    mk.add(new THREE.CylinderGeometry(0.021, 0.022, 0.15, 18), place(x, FH + 0.262, 0.3), "#fff4de");
    const f = flame(0.95);
    f.position.set(x, FH + 0.34, 0.3);
    fire.add(f);
    return f;
  });
  fire.add(bk2.mesh(brick), inside.mesh(M.paint), mantel.mesh(M.cream), surround, hearth, logs.mesh(M.woodV), mk.mesh(M.shiny), fireLight, hitBox(FW + 0.2, 1.22, 0.5, 0, 0.61, 0.26));
  put(fire, FX, 0, 0);
  south.add(fire);

  const portrait = hotspot(new THREE.Group(), "portrait");
  portrait.add(picture(0.84, 0.72, mat("#ffffff", { map: art(`<rect width="140" height="120" fill="#c8e8f4"/><circle cx="116" cy="22" r="13" fill="#ffd23f"/><path d="M0 92Q70 70 140 92V120H0Z" fill="#7ab85a"/><path d="M0 104Q50 90 140 106V120H0Z" fill="#94cc6a"/>${twin(46, 112, 1.08, false)}${twin(94, 112, 1.08, true)}<path d="M70 44Q58 34 62 28Q68 24 70 32Q72 24 78 28Q82 34 70 44Z" fill="#e8574a"/>`, "0 0 140 120", 840, 720), roughness: 0.55 }), M.gold, PROFILE.gilt, 0.95));
  portrait.position.set(FX, 1.98, 0.012);
  south.add(portrait);

  // 방석 두 개 (일기장이 숨어 있는 자리)
  const cushion = hotspot(new THREE.Group(), "cushion");
  const pillow = (c: string, edge: string, draw: (g: CanvasRenderingContext2D) => void) => {
    const g = new THREE.SphereGeometry(1, 48, 24);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      // 둥근 공을 네모난 방석으로: 모서리 쪽만 바깥으로 당긴다
      const r = Math.hypot(x, z);
      const k = r > 0.001 ? Math.min(1.22, r / Math.pow(Math.abs(x) ** 3.4 + Math.abs(z) ** 3.4, 1 / 3.4)) : 1;
      const [sx, sz] = [x * k, z * k];
      p.setXYZ(i, sx * 0.235, y * 0.075, sz * 0.2);
      uv.setXY(i, 0.5 + sx / 2.3, 0.5 - sz / 2.3);
    }
    g.computeVertexNormals();
    g.userData.worldUv = true;
    const tex = canvasTexture(256, 256, (cx) => {
      cx.fillStyle = c;
      cx.fillRect(0, 0, 256, 256);
      draw(cx);
    });
    const m = new THREE.Mesh(g, mat("#ffffff", { map: tex, roughness: 0.92 }));
    m.castShadow = m.receiveShadow = true;
    const tassel = new Kit();
    for (const a of [-1, 1]) for (const b of [-1, 1]) blob(tassel, 0.022, [a * 0.222, 0, b * 0.19], edge);
    return group(m, tassel.mesh(M.soft));
  };
  const sunP = pillow("#f0b63a", "#d8463c", (g) => {
    g.fillStyle = "#fff0b8";
    for (let i = 0; i < 12; i++) {
      g.save();
      g.translate(128, 128);
      g.rotate((i / 12) * TAU);
      g.beginPath();
      g.moveTo(-10, -54);
      g.lineTo(10, -54);
      g.lineTo(0, -86);
      g.fill();
      g.restore();
    }
    g.beginPath();
    g.arc(128, 128, 44, 0, TAU);
    g.fill();
  });
  const starP = pillow("#3f5eb0", "#f0b83a", (g) => {
    drawStar(g, 128, 128, 76, "#ffe28a");
    for (const [x, y] of [[50, 60], [206, 66], [56, 200], [202, 198]]) drawStar(g, x, y, 14, "#ffe28a");
  });
  sunP.position.set(-0.27, 0.12, 0);
  sunP.rotation.set(0.34, 0.1, 0);
  starP.position.set(0.27, 0.12, 0.01);
  starP.rotation.set(0.34, -0.12, 0);
  cushion.add(sunP, starP, hitBox(1.08, 0.3, 0.46, 0, 0.13, 0));
  put(cushion, FX + 0.42, 0, 0.84);
  south.add(cushion);

  // 추억 선반
  const BX = 1.92, BW = 1.52, BH = 2.06, BD = 0.32;
  const shelfG = new THREE.Group();
  const sh = new Kit();
  sh.box(0.05, BH, BD, -BW / 2 + 0.025, BH / 2, BD / 2).box(0.05, BH, BD, BW / 2 - 0.025, BH / 2, BD / 2).box(BW + 0.1, 0.05, BD + 0.06, 0, BH + 0.02, (BD + 0.06) / 2).box(BW, 0.12, BD - 0.01, 0, 0.06, BD / 2);
  const rowsY = [1.6, 1.12, 0.64, 0.14];
  for (const y of rowsY) sh.box(BW - 0.08, 0.035, BD - 0.02, 0, y - 0.0175, BD / 2);
  shelfG.add(sh.mesh(M.oak), box(BW - 0.06, BH - 0.04, 0.02, mat("#8a5a34", { surface: "wood", roughness: 0.6 }), 0, BH / 2, 0.012));
  const hats = new Kit();
  const hatDots = new Kit();
  partyHat(hats, hatDots, [-0.5, BH + 0.045, 0.2], "#42a05c", "#ffd766", 1.15);
  partyHat(hats, hatDots, [0.52, BH + 0.045, 0.2], "#ec7f9e", "#fff4dc", 1.25);
  const shelfSign = group(sign("추억 선반", 0.5, 0.13, { bg: "#fff6e2", color: "#8a4a24", line: "#dda83e", px: 512, size: 0.58 }), box(0.52, 0.15, 0.016, M.oak, 0, 0, -0.012));
  shelfSign.position.set(0, BH + 0.02, BD + 0.085);
  shelfG.add(hats.mesh(M.soft), hatDots.mesh(M.shiny), shelfSign);
  [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10], [11, 12, 13]].forEach((row, r) =>
    row.forEach((i, j) => {
      const cell = (BW - 0.1) / row.length;
      const o = hotspot(group(makeSouvenir(i), hitBox(Math.min(cell - 0.02, 0.36), 0.36, BD, 0, 0.18, 0)), "shelf", { i: String(i) });
      o.children[0].scale.setScalar(1.12);
      o.position.set((j - (row.length - 1) / 2) * cell, rowsY[r], BD / 2 + 0.02);
      shelfG.add(o);
    })
  );
  put(shelfG, BX, 0, 0.05); // 벽판이 뒤로 비치지 않게
  south.add(shelfG);

  /* ───────── 서쪽: 사진과 노래 ───────── */
  const west = walls.west;
  const photosG = hotspot(new THREE.Group(), "photos");
  const ROPE = (t: number): V3 => [-2.4 + 4.8 * t, 2.64 - 0.17 * 4 * t * (1 - t), 0.06];
  const rope = new Kit();
  rope.add(pipe([0, 0.25, 0.5, 0.75, 1].map(ROPE), 0.008, 40, 7), null, "#8a5a34");
  for (const t of [0, 1]) blob(rope, 0.034, ROPE(t), "#e2b355");
  const slot = (i: number) => {
    const [x, y] = ROPE(0.5 + (i - 2) * 0.176);
    return { x, y: y - 0.4 };
  };
  const photos = photoOrder({ flags: {}, inputs: {} } as unknown as GameState).map((_, k) => {
    const g = new THREE.Group();
    const pic = flatPic(art(photoArt(k), "0 0 120 139", 720, 834), 0.69, 0.8, { rough: 0.6 });
    pic.position.z = 0.0045;
    g.add(box(0.68, 0.788, 0.006, mat("#f6eedd", { surface: "paper" }), -0.002, 0.002, 0), pic);
    photosG.add(g);
    return g;
  });
  for (let i = 0; i < 5; i++) {
    const s = slot(i);
    rope.box(0.03, 0.1, 0.034, s.x, s.y + 0.392, 0.092, "#d8a25c");
  }
  photosG.add(rope.mesh(M.woodV));
  const tilt = [0.05, -0.035, 0.02, -0.045, 0.04];
  const label = group(sign(PHOTO_SIGN, 1.14, 0.17, { bg: "#fff6e2", color: "#8a4a24", line: "#dda83e", px: 1024, size: 0.56 }), box(1.17, 0.2, 0.02, M.oak, 0, 0, -0.0125));
  label.position.set(0, 1.5, 0.03);
  photosG.add(label, hitBox(4.3, 1.0, 0.1, 0, 2.12, 0.06), hitBox(1.2, 0.22, 0.06, 0, 1.5, 0.04));
  west.add(photosG);

  // 실로폰
  const xylo = hotspot(new THREE.Group(), "xylophone");
  const mint = mat("#6fb8a6", { surface: "wood", roughness: 0.45 });
  xylo.add(box(1.42, 0.05, 0.6, mint, 0, 0.665, 0, 0.012), box(1.26, 0.09, 0.48, mint, 0, 0.6, 0));
  for (const x of [-0.62, 0.62]) for (const z of [-0.21, 0.21]) xylo.add(put(turnedLeg(0.64, 0.045, mint), x, 0, z));
  const bed = new THREE.Group();
  const frameK = new Kit();
  for (const s of [-1, 1]) frameK.add(rod([-0.6, 0.0, s * 0.19], [0.6, 0.0, s * 0.12], 0.02, 0.02, 10));
  frameK.box(0.035, 0.05, 0.5, -0.6, -0.01, 0).box(0.035, 0.05, 0.34, 0.6, -0.01, 0);
  for (const [x, z] of [[-0.6, -0.2], [0.6, -0.13]]) frameK.box(0.035, 0.24, 0.035, x, -0.12, z);
  const barK = new Kit();
  const pegs = new Kit();
  NOTES.forEach((n, i) => {
    const x = (i - 3.5) * 0.148;
    const len = 0.52 - i * 0.03;
    barK.box(0.128, 0.026, len, x, 0.034, 0, n.color);
    for (const s of [-1, 1]) pegs.add(new THREE.SphereGeometry(0.0115, 12, 8), place(x, 0.048, s * (0.19 - ((x + 0.6) / 1.2) * 0.07)));
  });
  const names = new THREE.Mesh(
    new THREE.PlaneGeometry(8 * 0.148, 0.148),
    mat("#ffffff", {
      map: canvasTexture(1536, 192, (g) => {
        g.textAlign = "center";
        g.textBaseline = "middle";
        NOTES.forEach((n, i) => {
          g.fillStyle = n.id === "mi" ? "#3a2010" : "#fffaf0";
          const two = n.name.split(" ");
          g.font = `bold ${two.length > 1 ? 74 : 124}px sans-serif`;
          two.forEach((t, k) => g.fillText(t, 96 + i * 192, 100 + (two.length > 1 ? (k - 0.5) * 78 : 0)));
        });
      }),
      transparent: true, alphaTest: 0.3, roughness: 0.4,
    })
  );
  names.rotation.x = -Math.PI / 2;
  names.position.set(0, 0.0485, 0.0);
  noPick(names);
  bed.add(frameK.mesh(M.oak), barK.mesh(M.paint), pegs.mesh(M.gold), names);
  bed.position.set(0, 0.86, -0.02);
  bed.rotation.x = 0.62;
  const mallets = new Kit();
  for (const [x, z, a, c] of [[0.42, 0.245, 0.16, "#d8463c"], [0.36, 0.2, 0.3, "#3f86d0"]] as [number, number, number, string][]) {
    const tip: V3 = [x - 0.5 * Math.cos(a), 0.718, z + 0.02];
    mallets.add(rod([x + 0.12, 0.703, z + 0.02 - Math.sin(a) * 0.1], tip, 0.0075, 0.0075, 8), null, "#c98a4e");
    blob(mallets, 0.03, tip, c);
  }
  // 노래를 마치면 떠오르는 음표
  const noteK = new Kit();
  for (let i = 0; i < 4; i++) {
    const [x, y] = [-0.45 + i * 0.3, 1.24 + (i % 2) * 0.1];
    const c = PARTY_COLORS[i];
    blob(noteK, 0.03, [x, y, 0], c, [1.15, 0.8, 0.6], [0, 0, 0.35]);
    noteK.add(rod([x + 0.029, y + 0.006, 0], [x + 0.029, y + 0.13, 0], 0.006), null, c);
    noteK.add(pipe([[x + 0.029, y + 0.13, 0], [x + 0.06, y + 0.1, 0], [x + 0.055, y + 0.065, 0]], 0.008, 10, 7), null, c);
  }
  const noteM = noPick(noteK.mesh(M.shiny));
  xylo.add(bed, mallets.mesh(M.woodV), noteM, hitBox(1.45, 0.75, 0.66, 0, 0.85, 0));
  put(xylo, -0.52, 0, 0.55);
  west.add(xylo);

  // 악보대
  const stand = hotspot(new THREE.Group(), "sheet");
  const st = new Kit();
  st.add(rod([0, 0.1, 0], [0, 1.0, 0], 0.016, 0.013, 14)).add(new THREE.SphereGeometry(0.026, 16, 12), place(0, 0.62, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    st.add(pipe([[0, 0.2, 0], [Math.cos(a) * 0.14, 0.15, Math.sin(a) * 0.14], [Math.cos(a) * 0.24, 0.015, Math.sin(a) * 0.24]], 0.012, 14, 8));
  }
  const sheetP = flatPic(art(sheetArt(), "0 0 320 200", 1280, 800), 0.76, 0.475, { rough: 0.8 });
  sheetP.position.z = 0.002;
  const deskS = group(box(0.84, 0.56, 0.018, M.oak, 0, 0, -0.011), sheetP, box(0.86, 0.03, 0.07, M.gold, 0, -0.27, 0.02));
  deskS.position.set(0, 1.2, 0.02);
  deskS.rotation.x = -0.26;
  stand.add(st.mesh(M.gold), deskS, hitBox(0.88, 1.5, 0.45, 0, 0.75, 0));
  put(stand, 1.04, 0, 0.6, -0.14);
  west.add(stand);

  // 흔들 목마
  const horse = hotspot(new THREE.Group(), "horse");
  const hk = new Kit();
  const hs = new Kit();
  const hs2 = new Kit();
  const coatC = "#f0d8ae", mane = "#e8862a";
  for (const s of [-1, 1]) {
    hk.add(pipe([[-0.46, 0.16, s * 0.15], [-0.25, 0.045, s * 0.15], [0, 0.015, s * 0.15], [0.25, 0.045, s * 0.15], [0.46, 0.16, s * 0.15]], 0.026, 34, 10), null, "#d8463c");
    hk.add(rod([-0.2, 0.5, s * 0.07], [-0.27, 0.07, s * 0.15], 0.04, 0.028, 14), null, coatC);
    hk.add(rod([0.19, 0.5, s * 0.07], [0.27, 0.07, s * 0.15], 0.04, 0.028, 14), null, coatC);
    hk.add(new THREE.ConeGeometry(0.024, 0.075, 12), place(0.33, 1.035, s * 0.045, [0, 0, 0.2]), coatC);
    blob(hs, 0.017, [0.43, 0.945, s * 0.078], "#15100e", [1, 1.15, 0.6]);
    blob(hs, 0.026, [0.46, 0.885, s * 0.07], "#f0a090", [1, 0.7, 0.35]);
    blob(hs, 0.03, [0.385, 0.83, s * 0.082], "#d8463c", [1, 1, 0.4]);
  }
  for (const x of [-0.27, 0.27]) hk.box(0.05, 0.022, 0.34, x, 0.075, 0, "#c23f34");
  blob(hk, 0.17, [0, 0.55, 0], coatC, [1.72, 0.95, 0.86], undefined, 30);
  hk.add(rod([0.2, 0.6, 0], [0.34, 0.9, 0], 0.125, 0.085, 20), null, coatC);
  blob(hk, 0.095, [0.38, 0.925, 0], coatC, [1.15, 1, 0.85], [0, 0, -0.4], 24);
  blob(hk, 0.07, [0.49, 0.86, 0], shade(coatC, 0.95), [1.25, 0.95, 0.9], [0, 0, -0.5], 20);
  for (let i = 0; i < 7; i++) blob(hs2, 0.055, [0.33 - i * 0.034 - (i > 3 ? (i - 3) * 0.004 : 0), 1.02 - i * 0.056, 0], i % 2 ? mane : shade(mane, 0.9), [0.95, 1, 0.75]);
  hs2.add(pipe([[-0.27, 0.6, 0], [-0.4, 0.62, 0], [-0.47, 0.5, 0], [-0.45, 0.34, 0]], 0.045, 20, 12), null, mane);
  hs2.add(new THREE.SphereGeometry(0.17, 28, 16, 0, TAU, 0, 1.25), scaled(place(-0.03, 0.572, 0), [1.02, 0.98, 0.98]), "#3f6cc0");
  hs2.add(new THREE.TorusGeometry(0.165, 0.013, 8, 30), scaled(place(-0.03, 0.622, 0, [Math.PI / 2, 0, 0]), [1.02, 0.96, 1]), "#f0b83a");
  hs.add(new THREE.CylinderGeometry(0.013, 0.013, 0.32, 14), place(0.31, 0.9, 0, [Math.PI / 2, 0, 0]), "#b07a44");
  horse.add(hk.mesh(M.paint), hs2.mesh(M.soft), hs.mesh(M.shiny), hitBox(1.05, 1.1, 0.42, 0, 0.55, 0));
  put(horse, -2.02, 0, 0.72, -0.28);
  west.add(horse);

  // 화분
  const plant = hotspot(new THREE.Group(), "plant");
  const ribbon = new Kit();
  ribbon.add(new THREE.CylinderGeometry(0.2, 0.192, 0.05, 32, 1, true), place(0, 0.22, 0), "#fff4dc");
  bow(ribbon, [0, 0.225, 0.2], "#efb02e", 1.2);
  plant.add(pot(0.22, 0.38, "#e2765f"), put(broadleaf({ count: 18, height: 1.0, size: 0.36, seed: 8, tones: ["#4a9a48", "#5cae54", "#3f8a44", "#74bc5c"] }), 0, 0.33, 0), ribbon.mesh(M.soft), hitBox(0.75, 1.35, 0.6, 0, 0.68, 0));
  put(plant, 2.25, 0, 0.58);
  west.add(plant);

  /* ───────── 공중에 멈춘 색종이 ───────── */
  const cAt = (wall: WallName, eye: V3, look: V3) => ({ scene: wall, eye: at(wall, ...eye), look: at(wall, ...look) });
  const closeups: Room3D["closeups"] = {
    cake: { ...cAt("north", [0, 1.62, 2.35], [0, 1.02, 0.7]), hotspots: ["cake", "cakeCard", "treats"] },
    stage: { ...cAt("east", [-1.52, 1.55, 2.35], [-1.52, 1.42, 0.4]), hotspots: ["stage"] },
    script: { ...cAt("east", [-0.13, 1.42, 1.42], [-0.17, 1.24, 0.6]), hotspots: ["script"] },
    gifts: { ...cAt("east", [1.47, 1.5, 2.25], [1.47, 0.9, 0.4]), hotspots: ["giftHaru", "vase", "giftHana"] },
    clock: { ...cAt("east", [1.47, 2.02, 1.6], [1.47, 2.04, 0]), hotspots: ["clock"] },
    banner: { ...cAt("south", [0, 2.25, 2.1], [0, 2.62, 0]), hotspots: ["banner"] },
    shelf: { ...cAt("south", [1.92, 1.35, 2.15], [1.92, 1.12, 0]), hotspots: ["shelf"] },
    photos: { ...cAt("west", [0, 1.92, 2.55], [0, 2.02, 0]), hotspots: ["photos"] },
    xylophone: { ...cAt("west", [-0.52, 1.75, 1.75], [-0.52, 0.86, 0.5]), hotspots: ["xylophone"] },
    sheet: { ...cAt("west", [0.92, 1.42, 1.6], [1.04, 1.2, 0.6]), hotspots: ["sheet"] },
  };

  const N = 240;
  const bit = new THREE.PlaneGeometry(0.052, 0.034);
  bit.userData.worldUv = true;
  const confettiMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0.06 });
  const confetti = new THREE.InstancedMesh(bit, confettiMat, N);
  const landed = new THREE.InstancedMesh(bit, confettiMat, N);
  const rnd = seeded(77);
  const sight = Object.values(closeups).map((c) => new THREE.Line3(c.eye, c.look));
  const near = new THREE.Vector3(), foot = new THREE.Vector3();
  const bits = Array.from({ length: N }, () => {
    let [x, y, z] = [0, 0, 0];
    // 얼굴 바로 앞이나, 물건에 다가갔을 때 눈앞에 오는 자리에는 두지 않는다
    do {
      x = (rnd() - 0.5) * 6.4;
      z = (rnd() - 0.5) * 6.4;
      y = 0.5 + rnd() * 2.4;
    } while (Math.hypot(x, z) < 1.5 || sight.some((l) => l.closestPointToPoint(near.set(x, y, z), true, foot).distanceTo(near) < 0.42));
    return { x, z, y, a: rnd() * TAU, b: rnd() * TAU, c: rnd() * TAU, v: 0.1 + rnd() * 0.09, w: 0.6 + rnd() * 1.4 };
  });
  const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const layBits = (t: number) => {
    bits.forEach((b, i) => {
      // 천천히 떨어지다가 바닥에 닿으면 다시 천장에서
      const y = 0.03 + ((((b.y - b.v * t) % 2.95) + 2.95) % 2.95);
      pos.set(b.x + Math.sin(t * b.w + b.a) * 0.06 * Math.min(1, t), y, b.z + Math.cos(t * b.w * 0.8 + b.b) * 0.06 * Math.min(1, t));
      eul.set(b.a + t * b.w, b.b + t * b.w * 0.6, b.c);
      confetti.setMatrixAt(i, mtx.compose(pos, quat.setFromEuler(eul), one));
    });
    confetti.instanceMatrix.needsUpdate = true;
  };
  const tone = new THREE.Color();
  bits.forEach((b, i) => {
    confetti.setColorAt(i, tone.set(PARTY_COLORS[i % 6]));
    landed.setColorAt(i, tone.set(PARTY_COLORS[(i + 3) % 6]));
    pos.set((rnd() - 0.5) * 6.6, 0.0155, (rnd() - 0.5) * 6.6);
    landed.setMatrixAt(i, mtx.compose(pos, quat.setFromEuler(eul.set(-Math.PI / 2, 0, b.a, "YXZ")), one));
  });
  eul.order = "XYZ";
  layBits(0);
  confetti.frustumCulled = landed.frustumCulled = false;
  for (const m of [confetti, landed]) {
    m.raycast = () => {};
    m.userData.noPick = true;
    scene.add(m);
  }

  /* ───────── 상태 ───────── */
  let now = 0;
  const setHands = (extra: number) => {
    const m = STOPPED.minute + extra;
    minHand.rotation.z = (-m / 60) * TAU;
    hourHand.rotation.z = (-(STOPPED.hour + m / 60) / 12) * TAU;
  };
  setHands(0);
  const lidShut = haruGift.lid.position.clone();

  return {
    scene,
    light: { fill: 0.55, env: 0.42, exposure: 0.98 }, // 이미 밝은 방이라 색이 바래지 않을 만큼만,
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [skirtMesh, teddy, weightSolid(balloons, 0.36), stage, script, gt, fire, shelfG, xylo, stand, horse, plant] },
    closeups,
    sync(s, animate) {
      const f = s.flags;
      running = !!f.clockOn;
      if (!running) {
        since = -1;
        setHands(0);
      }
      landed.visible = running;
      // 북쪽
      const [a, b] = candleCount(s);
      cake.set(a, b, !!f.candlesLit);
      cakeLight.intensity = f.candlesLit ? 1.6 : 0;
      // 서쪽
      photoOrder(s).forEach((k, i) => {
        const p = slot(i);
        animate(photos[k], { position: v(p.x, p.y, 0.075), rotation: e(0, 0, tilt[i]) });
      });
      noteM.visible = !!f.songDone;
      // 동쪽
      const done = !!f.stageDone;
      dropTo = done ? 1 : 0.02;
      stageOrder(s).forEach((k, i) => animate(puppets[k], { position: v((i - 1.5) * (done ? 0.36 : 0.325), FLOOR + 0.002, done ? 0.7 : 0.37), rotation: e(done ? 0.16 : 0, 0, 0) }));
      clap.visible = done;
      const open = !!f.giftOpen;
      animate(haruGift.lid, { position: open ? v(-0.36, 0.2, 0.12) : lidShut, rotation: e(0, open ? 0.2 : 0, open ? 1.25 : 0) });
      lockM.visible = !open;
      keyM.visible = open && !f.keyTaken;
      slip.visible = open;
      wound.visible = secHand.visible = running;
      holeD.visible = !running;
      // 남쪽
      PREPS.forEach((p, i) => {
        const on = !!f[p.flag];
        pennants[i].on.visible = pennants[i].shine.visible = on;
        pennants[i].off.visible = !on;
      });
      const ready = allReady(s);
      wheelText[0].visible = lockGlow.visible = ready;
      wheelText[1].visible = !ready;
      lockG.visible = !f.doorOpen;
      porch.visible = !!f.doorOpen;
      porchLight.intensity = f.doorOpen ? 7 : 0;
      animate(leaves[0], { rotation: e(0, f.doorOpen ? -1.8 : 0, 0) });
      animate(leaves[1], { rotation: e(0, f.doorOpen ? 1.8 : 0, 0) });
    },
    tick(t) {
      const dt = Math.min(0.1, Math.max(0, t - now));
      now = t;
      if (Math.abs(drop.scale.y - dropTo) > 0.002) drop.scale.y += (dropTo - drop.scale.y) * Math.min(1, dt * 4);
      for (const f of mantelFlames) f.userData.tick(running ? t : 0);
      for (const f of cake.flames) if (f.visible) f.userData.tick(t);
      if (keyM.visible) keyM.rotation.y = Math.sin(t * 1.2) * 0.5;
      if (!running) return;
      if (since < 0) since = t;
      const go = t - since;
      fireLayers.forEach((f, i) => {
        f.scale.set(1 + Math.sin(t * 5 + i * 2) * 0.03, 1 + Math.sin(t * 8.3 + i * 1.7) * 0.07 + Math.sin(t * 13.1 + i) * 0.03, 1);
        f.rotation.z = Math.sin(t * 3.4 + i * 2.2) * 0.03;
      });
      fireLight.intensity = 2.6 + Math.sin(t * 7.3) * 0.22 + Math.sin(t * 12.1) * 0.14;
      pend.rotation.z = Math.sin(go * Math.PI) * 0.2;
      secHand.rotation.z = (-Math.floor(go) / 60) * TAU;
      setHands(1 + go / 60);
      if (settings().reduceMotion) return;
      layBits(go);
      air.rotation.z = Math.sin(go * 0.8) * 0.022;
      horse.rotation.z = Math.sin(go * 1.3) * 0.03 * Math.min(1, go / 4);
      noteM.position.y = Math.sin(go * 1.6) * 0.025;
    },
  };
}

/** 풍선처럼 위만 넓은 물건은 바닥에 닿는 만큼만 길을 막는다 */
function weightSolid(o: THREE.Object3D, size: number) {
  const m = hitBox(size, 0.3, size, 0, 0.15, 0);
  m.userData.noPick = true;
  o.add(m);
  return m;
}
