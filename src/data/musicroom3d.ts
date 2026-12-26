import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { nightView } from "../engine/outdoor";
import { books, bush, cornice, doorKnob, doorLeaf, drape, flame as makeFlame, fronds, hinge, Kit, moulding, mouldingGeometry, picture, pipe, place, pot, PROFILE, rod, strip, turned, turnedLeg, wainscot } from "../engine/props";
import { parquet, printed, seeded } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, textTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { carouselArt, KEYS, MELODY, portraitArt, PROGRAM, svg } from "./musicroom";

/**
 * 「달빛 음악실」 3D 버전.
 * 붉은 벽지와 크림색 벽판, 천장 아래엔 파란 벨벳 장식, 바닥엔 크고 둥근 깔개.
 * 북쪽엔 피아노·달 창·회전목마 그림, 동쪽엔 축음기·오르골·초상화·악보 책꽂이,
 * 서쪽엔 북·메트로놈·지휘자 고양이·첼로 케이스·하프, 남쪽엔 음표 자물쇠 문·포스터·관객 의자·나팔.
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#d8a850", { metalness: 0.85, roughness: 0.28 });
const ebony = () => mat("#1d1210", { roughness: 0.14 });
const wood = () => mat("#7a482c", { surface: "wood", roughness: 0.5 });
const darkWood = () => mat("#532e1c", { surface: "wood", roughness: 0.55 });

/** 붉은 벽지: 금빛 물결 격자 사이에 둥근 꽃 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#ae4a52";
    g.fillRect(0, 0, 512, 512);
    // 이웃한 물결 줄이 128 마다 맞닿아 위아래가 뾰족한 칸을 만든다. 칸 가운데는 (i*64+32, 짝수 줄 128 · 홀수 줄 0)
    const cells: [number, number, boolean][] = [];
    for (let i = -1; i < 9; i++) for (let j = -1; j < 5; j++) cells.push([i * 64 + 32, j * 128, (i + j) % 2 !== 0]);
    g.fillStyle = "#a24049";
    for (const [x, y, center] of cells) {
      if (!center) continue;
      g.beginPath();
      g.ellipse(x, y, 46, 96, 0, 0, 6.3);
      g.fill();
    }
    g.strokeStyle = "#c98466";
    g.lineWidth = 4;
    for (let i = -1; i < 10; i++) {
      g.beginPath();
      for (let y = 0; y <= 512; y += 8) g.lineTo(i * 64 + (i % 2 ? -32 : 32) * Math.cos((y / 128) * Math.PI), y);
      g.stroke();
    }
    for (const [x, y, center] of cells) {
      const r = center ? 27 : 13;
      g.fillStyle = "#d6967a";
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.33, 0, 6.3);
        g.fill();
      }
      g.fillStyle = "#ae4a52";
      g.beginPath();
      g.arc(x, y, r * 0.36, 0, 6.3);
      g.fill();
    }
  });

const noteTex = canvasTexture(64, 64, (g) => {
  g.fillStyle = "#ffd76a";
  g.font = "52px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("♪", 32, 34);
});

let paper: THREE.Material;
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, paper);

/** 허리 높이 나무 판 (금빛 띠를 두른다) */
function panelling(x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0;
  g.add(wainscot(w, 0.96, Math.max(1, Math.round(w / 0.8)), mat("#ecdcbc", { surface: "paint", roughness: 0.5 })));
  g.add(box(w, 0.018, 0.052, brass(), 0, 1.005, 0.026));
  g.position.x = (x0 + x1) / 2;
  return g;
}

const flames: THREE.Group[] = [];
function candle(x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.add(turned([[0, 0], [0.019, 0], [0.019, 0.146], [0.022, 0.152], [0.019, 0.161], [0.012, 0.158], [0, 0.154]], mat("#f6eedb", { roughness: 0.5 }), 16));
  g.add(turned([[0.012, -0.03], [0.018, -0.014], [0.034, -0.006], [0.036, 0.004], [0.022, 0.006], [0.021, 0.022]], brass(), 18));
  const flame = makeFlame(1.25);
  flame.position.y = 0.156;
  flames.push(flame);
  g.add(flame);
  g.position.set(x, y, z);
  return g;
}

/** 오른쪽 반의 점들을 부드럽게 이은 좌우 대칭 모양 */
function mirrored(pts: [number, number][], scale = 1) {
  const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x * scale, y * scale)));
  const half = curve.getPoints(pts.length * 5);
  const s = new THREE.Shape();
  half.forEach((q, i) => (i ? s.lineTo(q.x, q.y) : s.moveTo(q.x, q.y)));
  [...half].reverse().forEach((q) => s.lineTo(-q.x, q.y));
  return s;
}
/** 위가 둥근 첼로 케이스 모양 */
const celloShape = (scale = 1) =>
  mirrored([[0, 0], [0.2, 0.0], [0.34, 0.06], [0.4, 0.22], [0.37, 0.42], [0.285, 0.6], [0.29, 0.74], [0.325, 0.88], [0.29, 1.06], [0.17, 1.2], [0.115, 1.38], [0.115, 1.62], [0.09, 1.75], [0, 1.8]], scale);
/** 바이올린 몸통 모양 */
const violinShape = (scale = 1) =>
  mirrored([[0, 0], [0.06, 0.002], [0.1, 0.03], [0.108, 0.075], [0.09, 0.118], [0.077, 0.136], [0.058, 0.165], [0.056, 0.195], [0.072, 0.222], [0.082, 0.24], [0.088, 0.275], [0.075, 0.32], [0.04, 0.35], [0, 0.356]], scale);

/* ───────────── 새 물건을 만드는 도우미 ───────────── */

type V3 = [number, number, number];
type Col = THREE.ColorRepresentation;
const TAU = Math.PI * 2;
/** 의자·커튼·천장 장식의 파란 벨벳 색 (2D 와 같다) */
const VELVET = "#4467bd";

/** 조각마다 색이 다른 물건용 재질: 천·털 / 칠한 나무 / 매끈한 것 / 불꽃 */
const makeMats = () => ({
  soft: mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
  paint: mat("#ffffff", { surface: "paint", vertexColors: true, roughness: 0.45 }),
  wood: mat("#ffffff", { surface: "wood", vertexColors: true, roughness: 0.5 }),
  gold: mat("#e6b658", { metalness: 0.8, roughness: 0.28, side: THREE.DoubleSide }),
  silver: mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }),
  velvet: mat(VELVET, { surface: "velvet", roughness: 0.92, side: THREE.DoubleSide }),
});
let mats: ReturnType<typeof makeMats>;
/** 물건마다 재질을 따로 준다 (마우스를 올린 물건 하나만 밝아지게. 무늬 그림은 같이 쓴다) */
const own = (name: keyof typeof mats) => mats[name].clone();

const scaled = (m: THREE.Matrix4, k: V3) => m.multiply(new THREE.Matrix4().makeScale(...k));
const blob = (k: Kit, r: number, p: V3, c?: Col, sc: V3 = [1, 1, 1], rot?: V3, seg = 16) => k.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), scaled(place(...p, rot), sc), c);
const lathe = (k: Kit, pts: [number, number][], c?: Col, m: THREE.Matrix4 | null = null, seg = 24) => k.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m, c);
const plate = (k: Kit, pts: [number, number][], d: number, p: V3, c?: Col, rot?: V3) => k.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false }), place(...p, rot), c);
const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0) => {
  o.position.set(x, y, z);
  o.rotation.y = ry;
  return o;
};
/** 자잘한 것은 그림자를 드리우지 않아도 된다 */
const light = <T extends THREE.Mesh>(m: T) => {
  m.castShadow = false;
  return m;
};
/** 2D 그림을 그대로 3D 에 붙인다 */
const art = (inner: string, vb: string, w: number, h: number) => mat("#ffffff", { map: svgTexture(svg(inner, vb).replace("<svg", `<svg font-family="sans-serif"`), w, h), roughness: 0.65 });

/** 천장 아래 늘어진 벨벳 장식을 x0~x1 에 n 폭으로 건다 */
function swags(x0: number, x1: number, n: number, y: number, drop: number, z = 0.02) {
  const [cloth, trim] = [new Kit(), new Kit()];
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const at = (u: number, t: number): V3 => {
      const s = 0.12 + 0.88 * Math.sin(Math.PI * u) ** 0.8;
      return [x0 + w * (i + 0.5 + (u - 0.5) * (1 - 0.05 * t)), y - t * drop * s, z + (0.02 + Math.abs(Math.sin(t * Math.PI * 3.5)) * 0.03) * s];
    };
    const g = new THREE.PlaneGeometry(w, drop, 14, 10);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, ...at(uv.getX(k), 1 - uv.getY(k)));
    g.computeVertexNormals();
    cloth.add(g);
    trim.add(pipe(Array.from({ length: 9 }, (_, k) => at(k / 8, 1)), 0.0105, 16, 6));
  }
  for (let i = 0; i <= n; i++) {
    const x = x0 + w * i;
    lathe(trim, [[0, -0.15], [0.03, -0.15], [0.026, -0.06], [0.012, -0.05], [0.022, -0.03], [0.012, -0.012], [0, -0.01]], undefined, place(x, y, z + 0.035), 10);
    blob(trim, 0.026, [x, y, z + 0.035], undefined, [1, 1, 1], undefined, 10);
  }
  const g = new THREE.Group();
  g.add(light(cloth.mesh(mats.velvet)), light(trim.mesh(mats.gold)));
  g.userData.noPick = true;
  g.traverse((o) => (o.userData.noPick = true));
  return g;
}

/** 촛불 두 개짜리 벽등. 진짜 빛 대신 둘레 빛만 그려서 가볍다 */
function sconce(x: number, y: number) {
  const g = hotspot(new THREE.Group(), "sconce");
  const [metal, wax] = [new Kit(), new Kit()];
  lathe(metal, [[0, 0.03], [0.02, 0.026], [0.045, 0.016], [0.055, 0.004], [0.052, 0]], undefined, scaled(place(0, 0, 0, [Math.PI / 2, 0, 0]), [1, 1, 1.9]), 24);
  const fire = new Kit();
  for (const s of [-1, 1]) {
    metal.add(pipe([[0, -0.03, 0.02], [s * 0.05, -0.065, 0.07], [s * 0.11, -0.05, 0.1], [s * 0.115, 0.01, 0.1]], 0.0085, 16, 8));
    lathe(metal, [[0, 0], [0.012, 0], [0.034, 0.012], [0.036, 0.022], [0.02, 0.022]], undefined, place(s * 0.115, 0.005, 0.1), 16);
    wax.add(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 14), place(s * 0.115, 0.085, 0.1));
    lathe(fire, [[0, 0], [0.008, 0.005], [0.0125, 0.018], [0.0105, 0.036], [0.005, 0.054], [0, 0.068]], undefined, place(s * 0.115, 0.148, 0.1), 10);
    const h = halo("#ffb95e", 0.5, 0.42);
    h.position.set(s * 0.115, 0.18, 0.12);
    g.add(h);
  }
  const flameMesh = light(fire.mesh(new THREE.MeshBasicMaterial({ color: "#ffe39a", toneMapped: false })));
  g.add(metal.mesh(own("gold")), light(wax.mesh(mat("#fbf3e0", { roughness: 0.5 }))), flameMesh, hitBox(0.36, 0.42, 0.16, 0, 0.05, 0.08));
  g.position.set(x, y, 0);
  return g;
}

/** 큰북 위에 심벌즈, 앞에는 작은북 */
function makeDrums() {
  const g = hotspot(new THREE.Group(), "drum");
  const [paint, metal, wd] = [new Kit(), new Kit(), new Kit()];
  const [R, D, Y] = [0.38, 0.3, 0.47];
  const flat: V3 = [Math.PI / 2, 0, 0];
  paint.add(new THREE.CylinderGeometry(R - 0.012, R - 0.012, D, 44, 1, true), place(0, Y, 0, flat), "#d2474a");
  for (const z of [-1, 1]) paint.add(new THREE.TorusGeometry(R - 0.004, 0.018, 8, 44), place(0, Y, (z * D) / 2), "#f3dfb4");
  paint.add(new THREE.CircleGeometry(R - 0.012, 44), place(0, Y, -D / 2 + 0.002, [0, Math.PI, 0]), "#fbf2dc");
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.31;
    metal.box(0.026, 0.05, D + 0.05, Math.cos(a) * (R + 0.012), Y + Math.sin(a) * (R + 0.012), 0, undefined, [0, 0, a - Math.PI / 2]);
  }
  for (const x of [-1, 1]) {
    wd.box(0.05, 0.16, 0.34, x * 0.21, 0.1, 0, "#9a5c34", [0, 0, x * 0.5]);
    wd.box(0.62, 0.05, 0.05, 0, 0.03, x * 0.14, "#9a5c34");
  }
  const skin = new THREE.Mesh(new THREE.CircleGeometry(R - 0.014, 44), mat("#ffffff", {
    roughness: 0.6,
    map: canvasTexture(512, 512, (c) => {
      const b = c.createRadialGradient(210, 190, 40, 256, 256, 270);
      b.addColorStop(0, "#fffdf4");
      b.addColorStop(1, "#f0dcb0");
      c.fillStyle = b;
      c.fillRect(0, 0, 512, 512);
      c.strokeStyle = "#d9a640";
      c.lineWidth = 12;
      c.beginPath();
      c.arc(256, 256, 134, 0, 7);
      c.stroke();
      c.fillStyle = "#c8443a";
      c.font = "bold 170px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("H", 256, 266);
    }),
  }));
  skin.position.set(0, Y, D / 2 - 0.004);
  // 심벌즈
  metal.add(rod([0.02, Y + R, 0], [0.02, Y + R + 0.21, 0], 0.011));
  lathe(metal, [[0.29, -0.012], [0.16, 0.012], [0.07, 0.02], [0.055, 0.045], [0.02, 0.058], [0, 0.058]], undefined, place(0.02, Y + R + 0.17, 0, [0.16, 0, 0.1]), 40);
  blob(metal, 0.02, [0.02, Y + R + 0.245, 0], undefined, [1, 1, 1], undefined, 10);
  // 북채
  wd.add(rod([-0.48, 0.02, 0.16], [-0.5, 0.5, 0.0], 0.0095, 0.0095, 8), null, "#c98a54");
  // 작은북
  const [sx, sz] = [-0.1, 0.36];
  paint.add(new THREE.CylinderGeometry(0.165, 0.165, 0.2, 32, 1, true), place(sx, 0.17, sz), "#4467bd");
  paint.add(new THREE.CircleGeometry(0.163, 32), place(sx, 0.273, sz, [-Math.PI / 2, 0, 0]), "#fffaf0");
  for (const y of [0.065, 0.272]) metal.add(new THREE.TorusGeometry(0.168, 0.0115, 8, 32), place(sx, y, sz, flat));
  for (let i = 0; i < 16; i++) {
    const p = (j: number): V3 => [sx + Math.cos((j / 16) * TAU) * 0.17, j % 2 ? 0.085 : 0.255, sz + Math.sin((j / 16) * TAU) * 0.17];
    paint.add(rod(p(i), p(i + 1), 0.005, 0.005, 5), null, "#fff0c4");
  }
  for (const a of [0, TAU / 3, (TAU * 2) / 3]) wd.add(rod([sx + Math.cos(a) * 0.12, 0.07, sz + Math.sin(a) * 0.12], [sx + Math.cos(a) * 0.15, 0, sz + Math.sin(a) * 0.15], 0.011, 0.011, 8), null, "#6a4426");
  for (const k of [-1, 1]) {
    wd.add(rod([sx - k * 0.12, 0.287, sz + 0.06], [sx + k * 0.17, 0.32, sz - 0.07], 0.0085, 0.0085, 8), null, "#d9a060");
    blob(wd, 0.014, [sx - k * 0.125, 0.287, sz + 0.062], "#d9a060", [1, 1, 1], undefined, 8);
  }
  const mallet = new Kit();
  blob(mallet, 0.05, [-0.503, 0.53, -0.01], "#fbf0dc");
  g.add(paint.mesh(own("paint")), metal.mesh(own("gold")), wd.mesh(own("wood")), mallet.mesh(own("soft")), skin, hitBox(0.9, 1.1, 0.4, 0, 0.55, 0), hitBox(0.38, 0.36, 0.36, sx, 0.18, sz));
  return g;
}

function makeTambourine() {
  const g = hotspot(new THREE.Group(), "tambourine");
  const [wd, metal, soft] = [new Kit(), new Kit(), new Kit()];
  const [R, z] = [0.2, 0.05];
  const face: V3 = [Math.PI / 2, 0, 0];
  lathe(wd, [[R - 0.012, -0.035], [R + 0.012, -0.035], [R + 0.014, 0], [R + 0.012, 0.035], [R - 0.012, 0.035], [R - 0.012, -0.035]], "#dc9a58", place(0, 0, z, face), 40);
  soft.add(new THREE.CircleGeometry(R - 0.008, 36), place(0, 0, z + 0.03), "#fff3d8");
  for (let i = 0; i < 7; i++) {
    const a = i * (TAU / 7) + 0.45;
    for (const d of [-0.007, 0.007]) metal.add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 16), place(Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), z + d, face));
  }
  for (const [s, c] of [[-1, "#4467bd"], [1, "#eebb4a"]] as [number, string][]) plate(soft, [[-0.022, 0], [0.022, 0], [0.03, -0.21], [0, -0.18], [-0.03, -0.2]], 0.004, [s * 0.03, -R + 0.01, z - 0.02], c, [0, 0, s * 0.28]);
  metal.add(new THREE.SphereGeometry(0.014, 10, 8), place(0, R + 0.05, 0.02));
  soft.add(rod([0, R + 0.05, 0.03], [-0.035, R + 0.005, z], 0.004, 0.004, 5), null, "#8a5228").add(rod([0, R + 0.05, 0.03], [0.035, R + 0.005, z], 0.004, 0.004, 5), null, "#8a5228");
  g.add(wd.mesh(own("wood")), metal.mesh(own("gold")), soft.mesh(own("soft")), hitBox(0.48, 0.66, 0.12, 0, -0.06, 0.05));
  return g;
}

/** 막대로 치는 세모 쇠 */
function makeTriangle() {
  const g = hotspot(new THREE.Group(), "triangle");
  const [metal, soft] = [new Kit(), new Kit()];
  const z = 0.035;
  const [a, b, c]: V3[] = [[0.12, -0.12, z], [-0.16, -0.12, z], [0, 0.13, z]];
  metal.add(rod(a, b, 0.017)).add(rod(b, c, 0.017)).add(rod(c, [0.145, -0.085, z], 0.017));
  for (const p of [b, c]) blob(metal, 0.0195, p, undefined, [1, 1, 1], undefined, 10);
  metal.add(rod([0.23, 0.13, z], [0.21, -0.15, z], 0.0095, 0.0095, 8));
  soft.add(rod([0, 0.22, 0.02], [0, 0.12, z], 0.0035, 0.0035, 5), null, "#fff0d0");
  blob(soft, 0.021, [0.23, 0.14, z], "#d2474a", [1, 1, 1], undefined, 10);
  blob(soft, 0.012, [0, 0.225, 0.015], "#e6b658", [1, 1, 1], undefined, 8);
  g.add(metal.mesh(own("silver")), soft.mesh(own("soft")), hitBox(0.5, 0.48, 0.1, 0.03, 0.02, 0.05));
  return g;
}

/** 지휘봉을 든 고양이 인형. arm 을 까딱이면 지휘하는 것처럼 보인다 */
function makeCat() {
  const g = hotspot(new THREE.Group(), "catDoll");
  const [soft, shiny, wd] = [new Kit(), new Kit(), new Kit()];
  const [fur, cream, coat] = ["#f2a24e", "#fff0d8", "#3d5190"];
  wd.box(0.52, 0.11, 0.42, 0, 0.055, 0, "#a5673c");
  soft.box(0.47, 0.02, 0.37, 0, 0.12, 0, "#cc4852");
  const Y = 0.13;
  for (const s of [-1, 1]) {
    blob(soft, 0.055, [s * 0.055, Y + 0.03, 0.055], cream, [0.95, 0.62, 1.35]);
    blob(soft, 0.05, [s * 0.05, Y + 0.07, 0], coat, [1, 1.3, 1]);
  }
  lathe(soft, [[0, 0.04], [0.115, 0.05], [0.12, 0.11], [0.1, 0.21], [0.066, 0.29], [0, 0.3]], coat, scaled(place(0, Y, 0), [1, 1, 0.86]));
  blob(soft, 0.075, [0, Y + 0.17, 0.064], "#fffaf0", [0.62, 1.35, 0.5]);
  for (const y of [0.13, 0.18]) blob(shiny, 0.0085, [0, Y + y, 0.105 - (y - 0.13) * 0.1], coat, [1, 1, 0.5], undefined, 8);
  // 내린 팔과 꼬리
  soft.add(rod([0.085, Y + 0.25, 0], [0.155, Y + 0.13, 0.05], 0.036, 0.03, 12), null, coat);
  blob(soft, 0.036, [0.165, Y + 0.115, 0.056], cream);
  soft.add(pipe([[0.04, Y + 0.06, -0.08], [0.15, Y + 0.05, -0.12], [0.215, Y + 0.12, -0.1], [0.2, Y + 0.23, -0.09], [0.245, Y + 0.3, -0.08]], 0.021, 24, 10), null, fur);
  blob(soft, 0.024, [0.247, Y + 0.305, -0.08], cream, [1, 1, 1], undefined, 10);
  // 머리
  const H = Y + 0.4;
  blob(soft, 0.135, [0, H, 0], fur, [1.08, 0.94, 0.95], undefined, 24);
  blob(soft, 0.068, [0, H - 0.042, 0.088], cream, [1.1, 0.78, 0.7]);
  for (const s of [-1, 1]) {
    soft.add(new THREE.ConeGeometry(0.052, 0.1, 4), scaled(place(s * 0.085, H + 0.135, -0.005, [0, Math.PI / 4, -s * 0.3]), [1, 1, 0.7]), fur);
    soft.add(new THREE.ConeGeometry(0.03, 0.062, 4), scaled(place(s * 0.084, H + 0.13, 0.018, [0.08, Math.PI / 4, -s * 0.3]), [1, 1, 0.7]), "#f7aca6");
    blob(shiny, 0.0195, [s * 0.052, H + 0.012, 0.118], "#22140c", [0.9, 1.15, 0.55], undefined, 12);
    blob(shiny, 0.0065, [s * 0.052 + 0.006, H + 0.021, 0.1285], "#ffffff", [1, 1, 0.5], undefined, 8);
    shiny.add(pipe([[0, H - 0.042, 0.136], [s * 0.012, H - 0.056, 0.135], [s * 0.028, H - 0.05, 0.129]], 0.0032, 8, 5), null, "#5a3010");
    for (const d of [0, 1]) shiny.add(rod([s * 0.07, H - 0.03 - d * 0.018, 0.112], [s * 0.18, H - 0.018 - d * 0.036, 0.09], 0.0018, 0.0012, 4), null, "#fffaf0");
    soft.add(new THREE.ConeGeometry(0.03, 0.062, 12), scaled(place(s * 0.034, Y + 0.283, 0.082, [0, 0, s * 1.571]), [1, 1, 0.6]), "#d2474a");
  }
  blob(shiny, 0.0125, [0, H - 0.026, 0.139], "#e0707a", [1.2, 0.8, 0.6], undefined, 10);
  blob(soft, 0.016, [0, Y + 0.283, 0.092], "#a82c38", [1, 1, 0.8], undefined, 10);
  for (const x of [-0.034, 0, 0.034]) soft.add(rod([x, H + 0.075, 0.103], [x * 0.8, H + 0.12, 0.052], 0.0075, 0.0075, 6), null, "#c06a24");
  // 든 팔과 지휘봉 (어깨가 축)
  const arm = new THREE.Group();
  const [sleeve, stick] = [new Kit(), new Kit()];
  sleeve.add(rod([0, 0, 0], [-0.11, 0.075, 0.05], 0.036, 0.03, 12), null, coat);
  blob(sleeve, 0.036, [-0.12, 0.085, 0.056], cream);
  stick.add(rod([-0.1, 0.06, 0.06], [-0.2, 0.29, 0.06], 0.0065, 0.0035, 8), null, "#fffbe8");
  blob(stick, 0.0145, [-0.1, 0.06, 0.06], "#e6b658", [1, 1, 1], undefined, 10);
  arm.add(sleeve.mesh(own("soft")), stick.mesh(own("paint")));
  arm.position.set(-0.08, Y + 0.25, 0.01);
  g.add(soft.mesh(own("soft")), shiny.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.2 })), wd.mesh(own("wood")), arm, hitBox(0.56, 0.78, 0.42, 0, 0.39, 0));
  return { group: g, arm };
}

/** 큰 하프. 기둥이 왼쪽, 울림통이 오른쪽으로 비스듬하다 */
function makeHarp() {
  const g = hotspot(new THREE.Group(), "harp");
  const [metal, wd, line] = [new Kit(), new Kit(), new Kit()];
  const neck = new THREE.CatmullRomCurve3([[0, 1.5, 0], [0.1, 1.6, 0], [0.24, 1.52, 0], [0.38, 1.36, 0], [0.52, 1.34, 0], [0.64, 1.42, 0]].map((p) => v(...(p as V3))));
  metal.add(new THREE.TubeGeometry(neck, 40, 0.036, 12));
  lathe(metal, [[0, 0.12], [0.065, 0.12], [0.07, 0.15], [0.05, 0.19], [0.032, 0.24], [0.03, 0.4], [0.042, 0.42], [0.03, 0.44], [0.028, 1.32], [0.042, 1.34], [0.03, 1.37], [0.04, 1.43], [0.066, 1.52], [0.074, 1.56], [0.05, 1.575], [0.03, 1.6], [0.034, 1.63], [0, 1.66]]);
  for (let i = 0; i < 5; i++) blob(metal, 0.017, [Math.cos((i / 5) * TAU) * 0.066, 1.585, Math.sin((i / 5) * TAU) * 0.066], undefined, [1, 1.7, 1], undefined, 8);
  // 기둥을 감아 오르는 띠
  metal.add(pipe(Array.from({ length: 40 }, (_, i) => [Math.cos(i * 0.72) * 0.031, 0.48 + i * 0.0205, Math.sin(i * 0.72) * 0.031] as V3), 0.0065, 150, 5));
  // 울림통: 아래로 갈수록 넓다
  const [top, low] = [v(0.64, 1.4, 0), v(0.13, 0.16, 0)];
  const dir = low.clone().sub(top);
  const body = new THREE.CylinderGeometry(0.052, 0.15, dir.length(), 20, 1);
  const turn = new THREE.Quaternion().setFromUnitVectors(v(0, -1, 0), dir.clone().normalize());
  const mid = top.clone().add(low).multiplyScalar(0.5);
  wd.add(body, new THREE.Matrix4().compose(mid, turn, v(0.62, 1, 1)), "#dca04c");
  blob(metal, 0.052, [0.645, 1.41, 0]);
  const out = v(-dir.y, dir.x, 0).normalize(); // 울림통 앞(줄 쪽)을 보는 방향
  if (out.x > 0) out.negate();
  for (let i = 1; i <= 4; i++) {
    const p = top.clone().addScaledVector(dir, i * 0.17).addScaledVector(out, -(0.034 + i * 0.011));
    blob(wd, 0.021, [p.x, p.y, 0], "#6a4012", [0.4, 1.3, 1], [0, 0, 0.38], 10);
  }
  wd.box(0.44, 0.09, 0.32, 0.12, 0.085, 0, "#c98a3a").box(0.5, 0.045, 0.37, 0.12, 0.0225, 0, "#a86c28");
  // 줄
  for (let i = 0; i < 14; i++) {
    const p = neck.getPointAt(0.12 + i * 0.061);
    const t = (p.x - top.x) / dir.x;
    const y = top.y + dir.y * t;
    line.add(rod([p.x, p.y - 0.02, 0.0], [p.x, Math.max(0.15, y + 0.045), 0], 0.0024, 0.0024, 4));
    blob(metal, 0.0085, [p.x, p.y, 0.038], undefined, [1, 1, 1], undefined, 6);
  }
  g.add(metal.mesh(own("gold")), wd.mesh(own("wood")), light(line.mesh(mat("#fff8e4", { surface: false, roughness: 0.35 }))), hitBox(0.86, 1.72, 0.36, 0.3, 0.86, 0));
  return g;
}

/** 단추 셋 달린 긴 나팔 (왼쪽이 입 대는 곳) */
function makeTrumpet() {
  const g = hotspot(new THREE.Group(), "trumpet");
  const [metal, ends, soft] = [new Kit(), new Kit(), new Kit()];
  const z = 0.07;
  metal.add(rod([-0.38, 0, z], [0.2, 0, z], 0.0165, 0.0165, 12));
  metal.add(pipe([[-0.16, 0, z - 0.03], [-0.24, -0.012, z - 0.03], [-0.262, -0.07, z - 0.03], [-0.24, -0.128, z - 0.03], [-0.16, -0.14, z - 0.03], [0.1, -0.14, z - 0.03], [0.18, -0.128, z - 0.03], [0.202, -0.07, z - 0.03], [0.18, -0.012, z - 0.03], [0.1, 0, z - 0.03]], 0.0165, 64, 10));
  const bell = Array.from({ length: 14 }, (_, i): [number, number] => [0.017 + 0.125 * Math.pow(i / 13, 3.2) + (i / 13) * 0.012, (i / 13) * 0.24]);
  lathe(metal, [...bell, [0.154, 0.245], [0.15, 0.25]], undefined, place(0.18, 0, z, [0, 0, -Math.PI / 2]), 32);
  for (const x of [-0.075, 0, 0.075]) {
    metal.add(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 16), place(x, -0.055, z - 0.012));
    metal.add(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 16), place(x, 0.045, z - 0.012));
    ends.add(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 8), place(x, 0.08, z - 0.012)).add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 14), place(x, 0.112, z - 0.012));
  }
  lathe(ends, [[0.011, 0], [0.013, 0.05], [0.028, 0.075], [0.03, 0.085], [0.016, 0.082]], undefined, place(-0.37, 0, z, [0, 0, Math.PI / 2]), 16);
  for (const [x, c, r] of [[-0.19, "#4467bd", -0.16], [-0.13, "#eebb4a", 0.14]] as [number, string, number][]) plate(soft, [[-0.03, 0], [0.03, 0], [0.036, -0.3], [0, -0.26], [-0.036, -0.3]], 0.004, [x, -0.13, z - 0.02], c, [0, 0, r]);
  g.add(metal.mesh(own("gold")), ends.mesh(own("silver")), soft.mesh(own("soft")), hitBox(0.9, 0.5, 0.14, 0, -0.08, 0.07));
  return g;
}

/** 달팽이처럼 돌돌 말린 나팔 */
function makeRoundHorn() {
  const g = hotspot(new THREE.Group(), "roundHorn");
  const [metal, ends] = [new Kit(), new Kit()];
  const z = 0.06;
  metal.add(new THREE.TorusGeometry(0.2, 0.022, 10, 48), place(0, 0, z)).add(new THREE.TorusGeometry(0.13, 0.0165, 10, 40), place(0.005, 0, z + 0.02));
  metal.add(pipe([[-0.15, 0.13, z], [-0.22, 0.19, z], [-0.3, 0.19, z], [-0.34, 0.13, z]], 0.0145, 24, 8));
  metal.add(pipe([[-0.12, 0.06, z + 0.02], [-0.02, 0.0, z + 0.03], [0.1, -0.08, z + 0.02]], 0.01, 16, 8)).add(pipe([[-0.09, 0.1, z + 0.02], [0.02, 0.04, z + 0.03], [0.125, -0.04, z + 0.02]], 0.01, 16, 8));
  for (const [x, y] of [[-0.05, 0.04], [0.01, 0.005], [0.07, -0.03]]) metal.add(new THREE.CylinderGeometry(0.027, 0.027, 0.045, 16), place(x, y, z + 0.035, [Math.PI / 2, 0, 0]));
  const bell = Array.from({ length: 14 }, (_, i): [number, number] => [0.02 + 0.13 * Math.pow(i / 13, 2.6) + (i / 13) * 0.02, (i / 13) * 0.3]);
  lathe(metal, [...bell, [0.175, 0.305], [0.17, 0.31]], undefined, place(0.05, -0.14, z + 0.01, [0.42, 0, -2.25]), 32);
  lathe(ends, [[0.01, 0], [0.012, 0.03], [0.026, 0.055], [0.027, 0.062], [0.014, 0.06]], undefined, place(-0.337, 0.14, z, [0, 0, 2.7]), 14);
  metal.add(new THREE.SphereGeometry(0.018, 10, 8), place(0, 0.235, 0.02));
  g.add(metal.mesh(own("gold")), ends.mesh(own("silver")), hitBox(0.6, 0.6, 0.16, 0, -0.02, 0.08));
  return g;
}

/** 레코드판이 꽂힌 나무 상자 */
function makeRecords() {
  const g = hotspot(new THREE.Group(), "records");
  const [wd, soft, disc] = [new Kit(), new Kit(), new Kit()];
  const [W, D] = [0.6, 0.38];
  for (const z of [-1, 1]) for (const y of [0.05, 0.145, 0.24]) wd.box(W, 0.082, 0.016, 0, y, (z * D) / 2, y > 0.2 ? "#dca56a" : "#cd9258");
  for (const x of [-1, 1]) {
    wd.box(0.016, 0.27, D - 0.02, (x * (W - 0.016)) / 2, 0.145, 0, "#c0854c");
    for (const z of [-1, 1]) wd.box(0.034, 0.29, 0.034, x * (W / 2 - 0.03), 0.145, z * (D / 2 - 0.022), "#b87c44");
  }
  wd.box(W - 0.03, 0.016, D - 0.03, 0, 0.02, 0, "#a8703c");
  const tones = ["#e8b83e", "#4a86c8", "#e8806a", "#6ab08a", "#f3e6c8", "#a878c0", "#d8505a", "#5aa8b8", "#f0a050"];
  tones.forEach((c, i) => {
    const x = -0.225 + i * 0.056;
    const [y, rot]: [number, V3] = [0.205 + [0, 0.02, -0.01, 0.025, 0.005, 0.03, -0.005, 0.015, 0.02][i], [0, 0, [0.12, 0.09, 0.05, 0.07, 0, -0.04, -0.02, -0.08, -0.11][i]]];
    soft.box(0.02, 0.315, 0.315, x, y, 0, c, rot);
    if (i % 2 === 0) disc.add(new THREE.CylinderGeometry(0.15, 0.15, 0.005, 32), place(x, y + 0.035, 0.03, [0, 0, Math.PI / 2 + rot[2]]));
  });
  g.add(wd.mesh(own("wood")), soft.mesh(own("paint")), disc.mesh(mat("#1a191d", { surface: false, roughness: 0.25 })), hitBox(W, 0.42, D, 0, 0.21, 0));
  return g;
}

/** 악보 책꽂이와 곱슬머리 음악가 조각상 */
function makeShelf() {
  const g = hotspot(new THREE.Group(), "shelf");
  const [W, H, D] = [1.12, 1.44, 0.32];
  const [wd, paperK, bust] = [new Kit(), new Kit(), new Kit()];
  const [tone, pale] = ["#a5673c", "#bb7c4c"];
  wd.box(W - 0.03, H - 0.05, 0.016, 0, H / 2, 0.012, "#7a4a2c");
  for (const x of [-1, 1]) wd.box(0.04, H - 0.04, D, x * (W / 2 - 0.02), H / 2 - 0.01, D / 2, tone);
  const rows = [0.1, 0.52, 0.96];
  for (const y of rows) wd.box(W - 0.07, 0.03, D - 0.02, 0, y - 0.015, D / 2, pale);
  wd.box(W, 0.075, D + 0.01, 0, 0.0375, D / 2, tone).box(W + 0.08, 0.045, D + 0.05, 0, H - 0.01, D / 2 + 0.01, pale);
  const tones = ["#d2545e", "#4a7cc8", "#e6b248", "#5aa880", "#9a6cbe", "#f3e6c6", "#e08a54"];
  g.add(books(-W / 2 + 0.06, W / 2 - 0.07, rows[2], 0.05, { seed: 5, tones, max: 0.36, depth: 0.22 }), books(-W / 2 + 0.06, -0.02, rows[0], 0.05, { seed: 11, tones, max: 0.33, depth: 0.22 }));
  const rnd = seeded(41);
  const pile = (x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++) paperK.box(0.3, 0.013, 0.2, x + (rnd() - 0.5) * 0.025, y + 0.0075 + i * 0.0145, 0.17 + (rnd() - 0.5) * 0.02, i % 4 === 3 ? tones[(i + n) % 5] : "#fff5de", [0, (rnd() - 0.5) * 0.12, 0]);
  };
  pile(-0.3, rows[1], 17);
  pile(0.28, rows[0], 9);
  // 돌돌 만 악보
  for (const [x, y] of [[0.1, 0], [0.2, 0], [0.3, 0], [0.4, 0], [0.15, 0.085], [0.25, 0.085], [0.35, 0.085], [0.2, 0.17], [0.3, 0.17]]) {
    lathe(paperK, [[0.02, 0], [0.047, 0], [0.047, 0.2], [0.02, 0.2], [0.02, 0.17]], "#fff1d2", place(x, rows[1] + 0.049 + y, 0.06, [Math.PI / 2, 0, 0]), 16);
    paperK.add(new THREE.CircleGeometry(0.021, 12), place(x, rows[1] + 0.049 + y, 0.235), "#8a6238");
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.085), mat("#ffffff", { map: textTexture("악보", 384, 126, { bg: "#fff6dc", color: "#6a2a1c", font: "bold 88px sans-serif" }), roughness: 0.6 }));
  label.position.set(0, H - 0.075, D + 0.012);
  wd.box(0.29, 0.11, 0.012, 0, H - 0.075, D + 0.004, "#e0b45c");
  // 조각상 (가벼운 도형으로)
  const white = "#fbf5ea";
  const B = H + 0.012;
  lathe(bust, [[0, 0], [0.09, 0], [0.095, 0.014], [0.07, 0.03], [0.06, 0.05], [0.085, 0.07]], white, place(0, B, 0.17));
  const at = (x: number, y: number, z: number): V3 => [x, B + y, 0.17 + z];
  blob(bust, 0.155, at(0, 0.135, 0), white, [1.16, 0.58, 0.72], undefined, 22);
  bust.add(new THREE.CylinderGeometry(0.047, 0.066, 0.12, 18), place(...at(0, 0.215, 0.005)), white);
  blob(bust, 0.098, at(0, 0.34, 0.01), white, [0.9, 1.1, 0.98], undefined, 24);
  bust.add(new THREE.ConeGeometry(0.016, 0.05, 10), place(...at(0, 0.335, 0.11), [-0.28, 0, 0]), white);
  for (const s of [-1, 1]) {
    blob(bust, 0.016, at(s * 0.036, 0.352, 0.092), "#e6dac6", [1.2, 0.55, 0.6], undefined, 10);
    bust.add(rod(at(s * 0.018, 0.384, 0.1), at(s * 0.056, 0.39, 0.084), 0.0065, 0.005, 6), null, "#e0d3bc");
    bust.add(pipe([at(0, 0.291, 0.103), at(s * 0.016, 0.294, 0.101), at(s * 0.03, 0.304, 0.092)], 0.005, 8, 6), null, "#cdb9a0");
    bust.add(new THREE.ConeGeometry(0.03, 0.06, 12), scaled(place(...at(s * 0.03, 0.185, 0.11), [0, 0, s * 1.571]), [1, 1, 0.5]), "#efe6d6");
  }
  for (let i = 0; i < 40; i++) {
    const y = 1 - (i / 40) * 1.5;
    const a = i * 2.39996;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const [cx, cz] = [Math.cos(a) * r, Math.sin(a) * r];
    if (cz > 0.35 && y < 0.6) continue; // 얼굴 자리
    blob(bust, 0.034 + (i % 3) * 0.004, at(cx * 0.094, 0.355 + y * 0.1, cz * 0.096 - 0.008), i % 2 ? white : "#efe6d6", [1, 0.86, 1], undefined, 9);
  }
  g.add(wd.mesh(own("wood")), paperK.mesh(own("paint")), label, bust.mesh(mat("#ffffff", { surface: "marble", vertexColors: true, roughness: 0.55 })), hitBox(W + 0.06, H, D + 0.06, 0, H / 2, D / 2), hitBox(0.4, 0.5, 0.3, 0, H + 0.25, 0.17));
  return g;
}

/** 파란 벨벳 관객 의자 셋 */
function makeChairs(n: number, step: number) {
  const g = hotspot(new THREE.Group(), "chairs");
  const [soft, metal, wd] = [new Kit(), new Kit(), new Kit()];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * step;
    soft.add(new THREE.CapsuleGeometry(0.055, 0.001, 4, 8), scaled(place(x, 0.46, 0.02), [4.1, 0.95, 3.7]));
    soft.box(0.38, 0.36, 0.06, x, 0.72, -0.185, undefined, [-0.1, 0, 0]);
    metal.box(0.47, 0.03, 0.43, x, 0.415, 0.02);
    metal.add(mouldingGeometry(0.37, 0.35, [[0, 0], [0, 0.03], [0.012, 0.036], [0.034, 0.03], [0.042, 0.014], [0.042, 0]]), place(x, 0.72, -0.175, [-0.1, 0, 0]));
    blob(metal, 0.026, [x, 0.95, -0.185], undefined, [1.5, 1, 0.8], undefined, 12);
    for (const a of [-1, 1]) {
      wd.add(rod([x + a * 0.19, 0.41, 0.19], [x + a * 0.2, 0, 0.205], 0.021, 0.014, 10), null, "#b0743c");
      wd.add(rod([x + a * 0.19, 0.42, -0.16], [x + a * 0.2, 0, -0.2], 0.021, 0.014, 10), null, "#b0743c");
      metal.add(rod([x + a * 0.19, 0.41, -0.165], [x + a * 0.19, 0.56, -0.17], 0.016, 0.016, 8));
    }
    for (const [a, b] of [[-0.09, 0.78], [0.09, 0.78], [0, 0.68]]) blob(metal, 0.011, [x + a, b, -0.151 - (b - 0.72) * 0.1], undefined, [1, 1, 0.5], undefined, 8);
  }
  g.add(soft.mesh(own("velvet")), metal.mesh(own("gold")), wd.mesh(own("wood")), hitBox(step * n - 0.06, 0.98, 0.44, 0, 0.49, 0));
  return g;
}

/** 분홍 꽃이 핀 화분 */
function makeFlowers() {
  const g = hotspot(new THREE.Group(), "flowers");
  const k = new Kit();
  const rnd = seeded(12);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996;
    const y = 0.95 - (i / 14) * 0.95;
    const r = Math.sqrt(1 - y * y);
    const n = v(Math.cos(a) * r, y * 0.9, Math.sin(a) * r);
    const m = new THREE.Matrix4().compose(n.clone().multiplyScalar(0.245).add(v(0, 0.56, 0)), new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), n.clone().normalize()), v(1, 1, 1).multiplyScalar(0.9 + rnd() * 0.3));
    for (let j = 0; j < 6; j++) k.add(new THREE.SphereGeometry(0.03, 8, 6), m.clone().multiply(scaled(place(Math.cos((j / 6) * TAU) * 0.034, Math.sin((j / 6) * TAU) * 0.034, 0.008), [1, 1, 0.5])), j % 2 ? "#ffb6c6" : "#ff9db6");
    k.add(new THREE.SphereGeometry(0.021, 8, 6), m.clone().multiply(place(0, 0, 0.018)), "#ffe08a");
  }
  const vase = pot(0.19, 0.34, "#4a78c4");
  g.add(vase, put(bush(0.23, { leaves: 110, size: 0.13, seed: 6, tones: ["#4a9a4a", "#5cae54", "#3f8a44"] }), 0, 0.31, 0), k.mesh(own("soft")), hitBox(0.56, 0.86, 0.5, 0, 0.43, 0));
  return { group: g, vase };
}

export function createMusicRoom3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  flames.length = 0;
  mats = makeMats();
  paper = printed(wallpaper(), [1.25, 1.25], { relief: 0.7, gloss: 0.7, roughness: 0.75 });
  scene.background = new THREE.Color("#0c0607");
  scene.fog = new THREE.Fog("#0c0607", 7, 15);

  scene.add(new THREE.HemisphereLight("#f0d6c0", "#8a5a44", 0.9));
  const chandelier = new THREE.PointLight("#ffd9a2", 13, 0, 1.6);
  chandelier.position.set(0, 2.8, 0);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  scene.add(chandelier);
  // 샹들리에 모양
  const chand = new THREE.Group();
  chand.add(turned([[0, -0.2], [0.018, -0.19], [0.03, -0.165], [0.014, -0.14], [0.03, -0.1], [0.07, -0.05], [0.075, -0.02], [0.04, 0.02], [0.02, 0.06], [0.034, 0.11], [0.016, 0.15], [0.012, 0.5], [0, 0.5]], brass(), 24));
  const arms6 = new Kit();
  const drops = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at = (d: number, y: number): [number, number, number] => [Math.cos(a) * d, y, Math.sin(a) * d];
    arms6.add(pipe([at(0.05, -0.03), at(0.16, -0.09), at(0.3, -0.1), at(0.39, -0.05), at(0.4, 0.0)], 0.009));
    chand.add(candle(Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4));
    for (const [d, y] of [[0.4, -0.05], [0.3, -0.13], [0.2, -0.12]]) drops.add(new THREE.OctahedronGeometry(0.018), new THREE.Matrix4().makeScale(0.8, 1.7, 0.8).setPosition(...at(d, y - 0.03)));
  }
  chand.add(arms6.mesh(brass()), drops.mesh(mat("#f4f8ff", { surface: false, metalness: 0.3, roughness: 0.05 })));
  chand.position.set(0, 2.7, 0);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), parquet({ tones: ["#9c6a48", "#8e5d3e", "#a87552", "#825336"], width: 0.095, roughness: 0.38 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#e2c9ae", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 방을 거의 채우는 둥근 깔개. 어느 벽을 보아도 앞자락이 보인다
  const RUG = 2.76;
  const rugArt = canvasTexture(1024, 1024, (g) => {
    const c = 512;
    const disc = (r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(c, c, r * c, 0, 6.3);
      g.fill();
    };
    const petals = (n: number, d: number, l: number, w: number, color: string, off = 0) => {
      g.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const a = ((i + off) / n) * TAU;
        g.beginPath();
        g.ellipse(c + Math.cos(a) * d * c, c + Math.sin(a) * d * c, l * c, w * c, a, 0, 6.3);
        g.fill();
      }
    };
    for (const [r, color] of [[1.5, "#e2b75f"], [0.975, "#3c5ba6"], [0.8, "#e2b75f"], [0.787, "#a03e49"], [0.62, "#e2b75f"], [0.608, "#3c5ba6"], [0.4, "#e2b75f"], [0.388, "#a8434d"]] as [number, string][]) disc(r, color);
    // 마름모와 점을 번갈아 (둥근 무늬 안에 점을 찍으면 눈처럼 보인다)
    const diamonds = (n: number, d: number, l: number, w: number, color: string) => {
      g.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const at = (r: number, t: number): [number, number] => [c + (Math.cos(a) * r - Math.sin(a) * t) * c, c + (Math.sin(a) * r + Math.cos(a) * t) * c];
        g.beginPath();
        for (const p of [at(d - l, 0), at(d, w), at(d + l, 0), at(d, -w)]) g.lineTo(...p);
        g.fill();
      }
    };
    diamonds(40, 0.888, 0.05, 0.03, "#ecc97c");
    petals(40, 0.888, 0.011, 0.011, "#a9bdea", 0.5);
    diamonds(28, 0.703, 0.045, 0.026, "#ecc97c");
    petals(28, 0.703, 0.011, 0.011, "#f0b0a8", 0.5);
    petals(18, 0.505, 0.055, 0.018, "#ecc97c");
    petals(18, 0.505, 0.014, 0.014, "#8fa8de", 0.5);
    petals(12, 0.24, 0.12, 0.036, "#ecc97c");
    petals(12, 0.24, 0.08, 0.02, "#3c5ba6");
    disc(0.1, "#ecc97c");
    disc(0.082, "#3c5ba6");
    petals(8, 0.042, 0.03, 0.013, "#ecc97c");
  });
  const rugTop = new THREE.Mesh(new THREE.CircleGeometry(RUG, 72), printed(rugArt, [RUG * 2, RUG * 2], { weave: 0.011, relief: 0.4, roughness: 0.95, bump: 0.8 }));
  rugTop.rotation.x = -Math.PI / 2;
  rugTop.position.y = 0.012;
  rugTop.receiveShadow = true;
  const rugEdge = new THREE.Mesh(new THREE.CylinderGeometry(RUG, RUG, 0.012, 72, 1, true), mat("#e2b75f", { surface: "cloth", roughness: 1 }));
  rugEdge.position.y = 0.006;
  scene.add(rugTop, rugEdge);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") {
      g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
      g.add(panelling(-HALF, HALF));
    }
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.17), mats.gold));
    // 벨벳 장식. 북쪽은 창문 커튼 자리를 비운다
    g.add(name === "north" ? swags(-1.12, 3.46, 4, 3.045, 0.24) : swags(-3.46, 3.46, 6, 3.045, 0.24));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 피아노 ── */
  const north = walls.north;
  // 둥근 달 창
  const windowG = hotspot(new THREE.Group(), "window");
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.45, -0.7);
  archShape.lineTo(0.45, -0.7);
  archShape.lineTo(0.45, 0.25);
  archShape.absarc(0, 0.25, 0.45, 0, Math.PI, false);
  archShape.lineTo(-0.45, -0.7);
  const skyGeo = new THREE.ShapeGeometry(archShape, 24);
  const suv = skyGeo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < suv.count; i++) suv.setXY(i, (suv.getX(i) + 0.45) / 0.9, (suv.getY(i) + 0.7) / 1.4);
  const nightTex = nightView(450, 700, { moon: [0.62, 0.27, 0.115], seed: 9 });
  const sky = new THREE.Mesh(skyGeo, mat("#ffffff", { map: nightTex, emissive: "#ffffff", emissiveMap: nightTex, emissiveIntensity: 0.7, roughness: 0.5 }));
  sky.position.z = 0.012;
  // 둥근 창틀
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-0.54, -0.78);
  frameShape.lineTo(0.54, -0.78);
  frameShape.lineTo(0.54, 0.25);
  frameShape.absarc(0, 0.25, 0.54, 0, Math.PI, false);
  frameShape.lineTo(-0.54, -0.78);
  frameShape.holes.push(new THREE.Path(archShape.getPoints(24)));
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 24 }), wood());
  frame.castShadow = true;
  windowG.add(frame, sky);
  windowG.add(box(0.032, 1.38, 0.035, wood(), 0, -0.01, 0.03), box(0.9, 0.032, 0.035, wood(), 0, 0.05, 0.03), box(1.2, 0.04, 0.16, wood(), 0, -0.8, 0.07));
  const gold = mat("#c79a4e", { surface: "velvet", roughness: 0.95, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const cur = drape(0.34, 1.72, gold, { folds: 4, depth: 0.03, seed: s + 5, gather: 0.4 });
    cur.position.set(s * 0.69, 0.92, 0.13);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.011, 8, 20), brass());
    tie.scale.set(1.05, 1, 0.55);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(s * 0.69, -0.18, 0.13);
    const end = turned([[0, 0], [0.022, 0.006], [0.03, 0.03], [0.022, 0.05], [0.01, 0.062], [0, 0.066]], brass(), 14);
    end.position.set(s * 0.94, 0.94, 0.13);
    end.rotation.z = -s * Math.PI * 0.5;
    windowG.add(cur, tie, end);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.9, 12), brass());
  pole.rotation.z = Math.PI / 2;
  pole.position.set(0, 0.94, 0.13);
  windowG.add(pole);
  windowG.position.set(-2.2, 1.95, 0.01);
  north.add(windowG);
  const moonLight = new THREE.SpotLight("#9fb4ff", 6, 7, 0.5, 0.6, 1.2);
  moonLight.position.set(-2.2, 2.2, 0.3);
  moonLight.target.position.set(-1.2, 0, 2.5);
  north.add(moonLight, moonLight.target);

  const piano = hotspot(new THREE.Group(), "piano");
  const PW = 1.6;
  piano.add(box(PW, 1.25, 0.6, ebony(), 0, 0.68, 0.3, 0.008)); // 몸통
  piano.add(box(PW + 0.06, 0.07, 0.72, ebony(), 0, 0.035, 0.36, 0.01)); // 받침
  piano.add(box(PW + 0.02, 0.1, 0.34, ebony(), 0, 0.72, 0.77, 0.012)); // 건반 받침
  const trim = new Kit();
  trim.add(mouldingGeometry(0.34, 0.32, PROFILE.bead), place(-0.58, 1.1, 0.6));
  trim.add(mouldingGeometry(0.34, 0.32, PROFILE.bead), place(0.58, 1.1, 0.6));
  trim.add(mouldingGeometry(1.3, 0.4, PROFILE.bead, false, 1.3), place(0, 0.36, 0.6));
  for (const x of [-1, 1]) {
    trim.box(0.055, 0.17, 0.34, x * (PW / 2 - 0.018), 0.815, 0.77); // 건반 양옆
    trim.box(0.07, 0.1, 0.16, x * (PW / 2 - 0.045), 0.1, 0.84);
  }
  piano.add(trim.mesh(ebony()));
  for (const x of [-1, 1]) {
    const leg = turnedLeg(0.52, 0.042, ebony());
    leg.position.set(x * (PW / 2 - 0.045), 0.15, 0.85);
    piano.add(leg);
  }
  // 발판과 금빛 장식
  const gilt = new Kit();
  for (const x of [-0.11, 0, 0.11]) gilt.box(0.045, 0.014, 0.13, x, 0.085, 0.66).add(new THREE.CylinderGeometry(0.0225, 0.0225, 0.014, 16), place(x, 0.085, 0.725));
  gilt.box(PW - 0.06, 0.006, 0.006, 0, 0.93, 0.603);
  for (const x of [-0.66, 0.66]) gilt.add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), place(x, 1.3, 0.05, [0, 0, Math.PI / 2]));
  piano.add(gilt.mesh(brass()));
  // 건반
  const whites = 28;
  const KW = (PW - 0.1) / whites;
  const ivory = new Kit();
  const blacks = new Kit();
  for (let i = 0; i < whites; i++) {
    const x = -(PW - 0.1) / 2 + (i + 0.5) * KW;
    ivory.box(KW - 0.003, 0.025, 0.24, x, 0.785, 0.78);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < whites - 1) blacks.box(KW * 0.55, 0.034, 0.145, x + KW / 2, 0.807, 0.735);
  }
  const ivoryMesh = ivory.mesh(mat("#fbf7ec", { roughness: 0.22 }));
  const blackMesh = blacks.mesh(ebony());
  ivoryMesh.castShadow = blackMesh.castShadow = false;
  piano.add(ivoryMesh, blackMesh);
  piano.add(box(PW - 0.09, 0.12, 0.04, ebony(), 0, 0.86, 0.62)); // 건반 뚜껑 뒤판
  piano.add(box(PW - 0.1, 0.012, 0.012, mat("#a8323a", { surface: "velvet", roughness: 1 }), 0, 0.801, 0.655));
  // 악보대와 악보
  const music = box(0.7, 0.32, 0.02, ebony(), 0, 1.12, 0.625);
  music.rotation.x = -0.12;
  const ledge = box(0.72, 0.02, 0.06, ebony(), 0, 0.96, 0.655);
  piano.add(music, ledge);
  const sheetTex = canvasTexture(768, 384, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f7edd2";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "rgba(120,90,50,0.25)";
    g.fillRect(127, 0, 2, 128);
    g.strokeStyle = "#666";
    g.lineWidth = 0.8;
    for (let r = 0; r < 2; r++) for (let l = 0; l < 5; l++) {
      g.beginPath();
      g.moveTo(12, 24 + r * 56 + l * 7);
      g.lineTo(244, 24 + r * 56 + l * 7);
      g.stroke();
    }
    g.fillStyle = "#8a2a2a";
    g.font = "bold 34px sans-serif";
    g.textAlign = "center";
    g.lineWidth = 5;
    g.strokeStyle = "#f7edd2";
    g.strokeText("? ? ? ? ?", 128, 78);
    g.fillText("? ? ? ? ?", 128, 78);
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), mat("#ffffff", { map: sheetTex }));
  sheet.position.set(0, 1.135, 0.639);
  sheet.rotation.x = -0.12;
  piano.add(sheet);
  // 윗뚜껑: 뒤쪽 경첩으로 열린다
  const lid = new THREE.Group();
  lid.position.set(0, 1.31, 0.02);
  lid.add(box(PW + 0.04, 0.04, 0.62, ebony(), 0, 0.02, 0.31, 0.012));
  piano.add(lid);
  // 뚜껑 안 음표 열쇠
  const noteKey = new THREE.Group();
  const keyHead = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 12, 28), mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }));
  const keyShaft = box(0.012, 0.16, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0, -0.12, 0);
  const flag = box(0.06, 0.014, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0.03, -0.19, 0);
  noteKey.add(keyHead, keyShaft, flag);
  noteKey.position.set(0, 1.545, 0.3); // 윗판(1.31) 위에 세워져 보이게
  const keyGlow = new THREE.PointLight("#ffe7a0", 0, 1.2, 1.5);
  keyGlow.position.set(0, 1.6, 0.4);
  piano.add(noteKey, keyGlow);
  piano.add(hitBox(PW + 0.1, 1.5, 1.0, 0, 0.75, 0.5));
  piano.position.set(0.2, 0, 0);
  north.add(piano);

  const bench = hotspot(new THREE.Group(), "bench");
  bench.add(box(0.9, 0.08, 0.36, darkWood(), 0, 0.48, 0));
  bench.add(box(0.88, 0.075, 0.34, mat("#b23a44", { surface: "velvet", roughness: 0.95 }), 0, 0.553, 0, 0.034));
  const buttons = new Kit();
  for (let i = 0; i < 5; i++) for (const z of [-0.08, 0.08]) buttons.add(new THREE.SphereGeometry(0.011, 10, 6), new THREE.Matrix4().makeScale(1, 0.5, 1).setPosition(-0.32 + i * 0.16, 0.591, z));
  bench.add(buttons.mesh(brass()));
  for (const [x, z] of [[-0.4, -0.14], [0.4, -0.14], [-0.4, 0.14], [0.4, 0.14]]) {
    const leg = turnedLeg(0.45, 0.032, darkWood());
    leg.position.set(x, 0, z);
    bench.add(leg);
  }
  bench.position.set(0.2, 0, 1.3);
  north.add(bench);

  const crest = hotspot(new THREE.Group(), "crest");
  const crestK = new Kit();
  for (const x of [-1, 1]) {
    crestK.add(pipe([[x * 0.085, 0.17, 0.03], [x * 0.14, 0.12, 0.03], [x * 0.095, 0.0, 0.03], [x * 0.09, -0.09, 0.03], [0, -0.135, 0.03]], 0.019, 26, 10)).add(new THREE.SphereGeometry(0.025, 12, 8), place(x * 0.083, 0.175, 0.03));
    // 양쪽으로 펼친 잎
    for (let i = 0; i < 6; i++) crestK.add(new THREE.SphereGeometry(0.07, 14, 8), place(x * (0.16 + i * 0.052), -0.11 + i * i * 0.0085, 0.022, [0, 0, x * (0.45 + i * 0.1)]).multiply(new THREE.Matrix4().makeScale(1, 0.44, 0.26)));
  }
  crestK.add(rod([-0.125, 0.085, 0.03], [0.125, 0.085, 0.03], 0.011)).add(new THREE.SphereGeometry(0.03, 14, 10), place(0, -0.14, 0.03));
  for (const x of [-0.05, -0.017, 0.017, 0.05]) crestK.add(rod([x, 0.085, 0.03], [x, -0.125, 0.03], 0.0035, 0.0035, 5));
  crest.add(crestK.mesh(own("gold")), hitBox(0.95, 0.42, 0.08, 0, 0, 0.04));
  crest.position.set(0.2, 2.45, 0);
  crest.scale.setScalar(1.12);
  const carousel = hotspot(new THREE.Group(), "carousel");
  carousel.add(picture(0.72, 0.497, art(carouselArt(), "0 0 220 152", 880, 608), mat("#d8a850", { metalness: 0.72, roughness: 0.36 }), PROFILE.gilt, 0.85));
  carousel.position.set(2.15, 2.3, 0);
  const flowers = makeFlowers();
  put(flowers.group, -2.12, 0, 0.42);
  north.add(crest, carousel, flowers.group);

  const candelabra = hotspot(new THREE.Group(), "candelabra");
  candelabra.add(turned([[0, 0], [0.17, 0], [0.175, 0.015], [0.15, 0.03], [0.08, 0.05], [0.04, 0.09], [0.025, 0.16], [0.02, 0.4], [0.034, 0.44], [0.02, 0.48], [0.018, 0.9], [0.032, 0.94], [0.018, 0.98], [0.016, 1.28], [0.036, 1.33], [0.02, 1.38], [0.014, 1.45], [0, 1.45]], brass(), 28));
  const arms = new Kit();
  for (const s of [-1, 1]) arms.add(pipe([[0, 1.32, 0], [s * 0.07, 1.27, 0], [s * 0.15, 1.31, 0], [s * 0.165, 1.4, 0], [s * 0.16, 1.47, 0]], 0.0095));
  candelabra.add(arms.mesh(brass()), candle(-0.16, 1.49, 0), candle(0, 1.49, 0), candle(0.16, 1.49, 0));
  const candleLight = new THREE.PointLight("#ffb860", 1.6, 3.5, 1.5);
  candleLight.position.set(0, 1.8, 0.1);
  candelabra.add(candleLight);
  candelabra.position.set(1.9, 0, 0.45);
  north.add(candelabra);

  /* ── 동쪽: 오르골·축음기 ── */
  const east = walls.east;
  const gram = hotspot(new THREE.Group(), "gramophone");
  const cabinet = (w: number, h: number, d: number, doors: number) => {
    const g = new THREE.Group();
    const k = new Kit();
    k.box(w, h - 0.13, d, 0, 0.1 + (h - 0.13) / 2, d / 2 + 0.03).box(w + 0.05, 0.06, d + 0.04, 0, 0.09, d / 2 + 0.03).box(w + 0.07, 0.035, d + 0.06, 0, h - 0.0175, d / 2 + 0.03);
    for (const x of [-1, 1]) for (const z of [0, 1]) k.add(new THREE.SphereGeometry(0.036, 14, 10), new THREE.Matrix4().makeScale(1, 0.85, 1).setPosition(x * (w / 2 - 0.04), 0.03, 0.06 + z * (d - 0.06)));
    g.add(k.mesh(wood()));
    const cw = (w - 0.08) / doors;
    const panels = new Kit();
    const knobs = new Kit();
    for (let i = 0; i < doors; i++) {
      const x = -w / 2 + 0.04 + cw * (i + 0.5);
      panels.box(cw - 0.02, h - 0.27, 0.02, x, 0.12 + (h - 0.24) / 2, d + 0.034);
      panels.add(mouldingGeometry(cw - 0.13, h - 0.4, PROFILE.bead), place(x, 0.12 + (h - 0.24) / 2, d + 0.044));
      knobs.add(new THREE.SphereGeometry(0.014, 14, 10), place(x + (doors > 1 ? (i ? -1 : 1) * (cw / 2 - 0.035) : cw / 2 - 0.045), h * 0.55, d + 0.055));
    }
    g.add(panels.mesh(mat("#8a5534", { surface: "wood", roughness: 0.45 })), knobs.mesh(brass()));
    return g;
  };
  gram.add(cabinet(0.68, 0.8, 0.52, 1));
  const gramBox = new Kit();
  gramBox.box(0.56, 0.1, 0.44, 0, 0.87, 0.3).box(0.62, 0.03, 0.5, 0, 0.815, 0.3).box(0.6, 0.02, 0.48, 0, 0.922, 0.3);
  gram.add(gramBox.mesh(mat("#8f5632", { surface: "wood", roughness: 0.4 })));
  const recordTex = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#17161a";
    g.fillRect(0, 0, 512, 512);
    for (let r = 84; r < 250; r += 3) {
      g.strokeStyle = r % 2 ? "#26252b" : "#0f0f12";
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(256, 256, r, 0, 6.3);
      g.stroke();
    }
    g.fillStyle = "#b23a3a";
    g.beginPath();
    g.arc(256, 256, 76, 0, 6.3);
    g.fill();
    g.fillStyle = "#e8c06a";
    g.fillRect(212, 214, 88, 8);
    g.fillRect(226, 230, 60, 5);
    g.beginPath();
    g.arc(256, 256, 8, 0, 6.3);
    g.fill();
  });
  const record = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.008, 48), [mat("#17161a", { surface: false }), mat("#ffffff", { map: recordTex, roughness: 0.28 }), mat("#17161a", { surface: false })]);
  record.position.set(-0.03, 0.94, 0.32);
  record.castShadow = true;
  // 나팔: 꽃처럼 벌어지고 가장자리가 물결친다
  const bell = new THREE.LatheGeometry(Array.from({ length: 22 }, (_, i) => new THREE.Vector2(0.016 + 0.3 * Math.pow(i / 21, 2.6) + (i / 21) * 0.03, (i / 21) * 0.56)), 64);
  const bp = bell.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const t = bp.getY(i) / 0.56;
    const k = 1 + 0.05 * t * t * Math.cos(Math.atan2(bp.getZ(i), bp.getX(i)) * 8);
    bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) - (k - 1) * 0.2 * t, bp.getZ(i) * k);
  }
  bell.computeVertexNormals();
  const horn = new THREE.Mesh(bell, mat("#dcab4e", { metalness: 0.85, roughness: 0.26, side: THREE.DoubleSide }));
  horn.castShadow = true;
  horn.position.set(0.17, 1.08, 0.14);
  horn.quaternion.setFromUnitVectors(v(0, 1, 0), v(-0.42, 0.5, 0.75).normalize());
  const gramMetal = new Kit();
  gramMetal.add(pipe([[0.2, 0.92, 0.1], [0.2, 1.0, 0.09], [0.185, 1.06, 0.115], [0.165, 1.09, 0.15]], 0.016));
  gramMetal.add(pipe([[0.2, 0.99, 0.1], [0.19, 1.01, 0.2], [0.13, 0.985, 0.3], [0.08, 0.955, 0.34]], 0.009));
  gramMetal.add(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 16), place(0.075, 0.955, 0.345));
  gramMetal.add(pipe([[0.28, 0.87, 0.3], [0.34, 0.87, 0.3], [0.345, 0.865, 0.34], [0.345, 0.82, 0.38]], 0.007)).add(new THREE.SphereGeometry(0.014, 10, 8), place(0.345, 0.815, 0.385));
  gramMetal.add(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), place(-0.03, 0.95, 0.32));
  gram.add(record, horn, gramMetal.mesh(brass()));
  gram.position.set(-1.8, 0, 0);
  east.add(gram);

  // 오르골 받침 장
  east.add(cabinet(1.04, 0.9, 0.48, 2).translateX(0.6));
  const musicBox = hotspot(new THREE.Group(), "musicBox");
  const BW = 0.44, BD = 0.3;
  const boxWood = mat("#b0683c", { surface: "wood", roughness: 0.35 });
  musicBox.add(box(BW, 0.02, BD, boxWood, 0, 0.01, 0));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, -BD / 2 + 0.01));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, BD / 2 - 0.01));
  musicBox.add(box(0.02, 0.16, BD, boxWood, -BW / 2 + 0.01, 0.08, 0));
  musicBox.add(box(0.02, 0.16, BD, boxWood, BW / 2 - 0.01, 0.08, 0));
  // 금빛 귀퉁이와 테두리
  const boxGilt = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) boxGilt.box(0.028, 0.162, 0.028, (x * (BW - 0.024)) / 2, 0.081, (z * (BD - 0.024)) / 2).add(new THREE.SphereGeometry(0.017, 12, 8), place((x * (BW - 0.03)) / 2, 0.006, (z * (BD - 0.03)) / 2));
  boxGilt.box(BW - 0.03, 0.01, 0.006, 0, 0.022, BD / 2 + 0.001).box(BW - 0.03, 0.01, 0.006, 0, 0.142, BD / 2 + 0.001);
  boxGilt.add(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 18), place(0, 0.085, BD / 2 + 0.002, [Math.PI / 2, 0, 0]));
  musicBox.add(boxGilt.mesh(brass()));
  // 핀이 박힌 원통 + 빗살
  const cylinder = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 32), brass());
  drum.rotation.z = Math.PI / 2;
  cylinder.add(drum);
  MELODY.forEach((n, i) => {
    const row = KEYS.findIndex((k) => k.id === n);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), mat("#fff"));
    const a = i * 0.9;
    pin.position.set(-0.13 + row * 0.04, Math.cos(a) * 0.048, Math.sin(a) * 0.048);
    cylinder.add(pin);
  });
  cylinder.position.set(0, 0.08, -0.04);
  musicBox.add(cylinder);
  for (let i = 0; i < 7; i++) musicBox.add(box(0.03, 0.006, 0.09, mat("#d0d4d8", { metalness: 0.9, roughness: 0.2 }), -0.12 + i * 0.04, 0.09, 0.06));
  // 뚜껑 (뒤 경첩)
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.16, -BD / 2);
  boxLid.add(box(BW + 0.02, 0.03, BD + 0.02, boxWood, 0, 0.015, BD / 2, 0.01));
  boxLid.add(moulding(BW - 0.1, BD - 0.1, PROFILE.bead, brass(), false, 0.45).rotateX(-Math.PI / 2).translateZ(0.03).translateY(-BD / 2));
  const lidInner = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.04, BD - 0.04), mat("#a8323f", { surface: "velvet", roughness: 1 }));
  lidInner.rotation.x = Math.PI / 2;
  lidInner.position.set(0, -0.001, BD / 2);
  boxLid.add(lidInner);
  musicBox.add(boxLid);
  // 돌리는 손잡이 (감은 뒤에만)
  const crank = new THREE.Group();
  crank.add(box(0.08, 0.012, 0.012, brass(), 0.04, 0, 0));
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8), brass());
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0.08, 0, 0.02);
  crank.add(knob);
  crank.position.set(BW / 2 + 0.01, 0.08, 0);
  musicBox.add(crank);
  musicBox.add(hitBox(BW + 0.1, 0.4, BD + 0.1, 0, 0.15, 0));
  musicBox.position.set(0.6, 0.9, 0.3);
  east.add(musicBox);
  const boxLight = new THREE.PointLight("#ffd9a0", 1.5, 2.2, 1.5);
  boxLight.position.set(0.6, 1.8, 0.9);
  east.add(boxLight);
  // 떠오르는 음표
  const notes = Array.from({ length: 5 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false }));
    sp.scale.set(0.12, 0.12, 1);
    sp.userData.noPick = true;
    sp.userData.phase = i / 5;
    sp.visible = false;
    musicBox.add(sp);
    return sp;
  });

  const frameG = hotspot(new THREE.Group(), "frame");
  // 2D 와 같은 그림을 그대로 건다
  frameG.add(picture(0.68, 0.88, art(portraitArt(), "0 0 340 440", 816, 1056), mat("#cf9f49", { metalness: 0.72, roughness: 0.36 }), PROFILE.gilt, 1));
  frameG.position.set(0.6, 2.05, 0);
  east.add(frameG);
  const shelf = put(makeShelf(), 2.22, 0, 0);
  const records = put(makeRecords(), -0.68, 0, 0.36);
  east.add(sconce(-0.17, 2.08), sconce(1.37, 2.08), shelf, records, put(makeRoundHorn(), -2.32, 2.25, 0));

  /* ── 서쪽: 첼로 케이스·메트로놈 ── */
  const west = walls.west;
  const cello = hotspot(new THREE.Group(), "cello");
  const caseBack = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelOffset: -0.02, bevelSegments: 4 }), mat("#3f6549", { roughness: 0.36 }));
  caseBack.castShadow = true;
  cello.add(caseBack);
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(celloShape(0.9)), mat("#9a3345", { surface: "velvet", roughness: 1 }));
  inner.position.set(0, 0.08, 0.185);
  cello.add(inner);
  // 뚜껑: 왼쪽 경첩
  const caseLid = new THREE.Group();
  caseLid.position.set(-0.4, 0, 0.18);
  const lidMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.035, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.03, bevelOffset: -0.035, bevelSegments: 6 }), mat("#477353", { roughness: 0.34 }));
  lidMesh.castShadow = true;
  lidMesh.position.z = 0.012;
  lidMesh.position.x = 0.4;
  const latch = box(0.27, 0.15, 0.022, brass(), 0.4, 0.85, 0.078);
  const clasps = new Kit();
  for (const [x, y] of [[0.8, 0.24], [0.71, 0.9], [0.52, 1.5]]) clasps.box(0.05, 0.04, 0.05, x - 0.012, y, 0.02).add(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 10), place(x + 0.012, y, 0.045));
  clasps.add(pipe([[0.735, 0.6, 0.03], [0.79, 0.63, 0.04], [0.79, 0.77, 0.04], [0.735, 0.8, 0.03]], 0.012));
  caseLid.add(clasps.mesh(brass()));
  const latchTex = canvasTexture(384, 192, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f0cf86";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#1e0f0b";
    g.font = "bold 46px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♩♪♫", 64, 34);
  });
  const latchFace = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), mat("#ffffff", { map: latchTex, roughness: 0.45 }));
  latchFace.position.set(0.4, 0.85, 0.0905);
  caseLid.add(lidMesh, latch, latchFace);
  cello.add(caseLid);
  const crankItem = new THREE.Group();
  crankItem.add(box(0.12, 0.018, 0.018, brass(), 0, 0, 0));
  const ck = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 14), brass());
  ck.position.x = 0.08;
  crankItem.add(ck);
  crankItem.position.set(0, 0.7, 0.2);
  const caseGlow = new THREE.PointLight("#ffd27a", 0, 1.5, 1.5);
  caseGlow.position.set(0, 0.9, 0.6);
  cello.add(crankItem, caseGlow);
  cello.add(hitBox(0.9, 1.85, 0.4, 0, 0.9, 0.15));
  cello.rotation.x = -0.12; // 벽에 기대 있다
  cello.position.set(0.9, 0, 0.28);
  west.add(cello);

  const metronome = hotspot(new THREE.Group(), "metronome");
  metronome.add(cabinet(0.56, 0.85, 0.42, 1));
  const pyramid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.13, 0.36, 4), mat("#9a5530", { surface: "wood", roughness: 0.38 }));
  pyramid.castShadow = true;
  pyramid.rotation.y = Math.PI / 4;
  pyramid.position.set(0, 1.055, 0.28);
  const arm = new THREE.Group();
  // 앞면의 눈금판과 추
  const tilt = new THREE.Group();
  tilt.position.set(0, 0.89, 0.372);
  tilt.rotation.x = -0.17;
  const scaleTex = canvasTexture(128, 384, (g) => {
    g.fillStyle = "#f2e4bf";
    g.fillRect(0, 0, 128, 384);
    g.fillStyle = "#5a3a22";
    for (let i = 0; i < 13; i++) g.fillRect(i % 2 ? 44 : 30, 24 + i * 27, i % 2 ? 40 : 68, 4);
  });
  const scalePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.25), mat("#ffffff", { map: scaleTex, roughness: 0.6 }));
  scalePlate.position.set(0, 0.145, -0.004);
  arm.position.z = 0.012;
  arm.add(box(0.007, 0.31, 0.004, brass(), 0, 0.155, 0), box(0.042, 0.034, 0.016, brass(), 0, 0.2, 0, 0.006));
  tilt.add(scalePlate, arm);
  const plinth = new Kit();
  plinth.box(0.23, 0.03, 0.23, 0, 0.865, 0.28).box(0.08, 0.02, 0.08, 0, 1.235, 0.28);
  metronome.add(pyramid, tilt, plinth.mesh(mat("#7a3f25", { surface: "wood", roughness: 0.4 })));
  metronome.add(hitBox(0.3, 0.45, 0.3, 0, 1.05, 0.32));
  metronome.position.set(-1.4, 0, 0);
  west.add(metronome);

  const violin = hotspot(new THREE.Group(), "violin");
  const varnish = mat("#c06a34", { surface: "wood", roughness: 0.22 });
  const VS = 1.15;
  const vBody = new THREE.Mesh(new THREE.ExtrudeGeometry(violinShape(VS), { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelOffset: -0.004, bevelSegments: 4 }), varnish);
  vBody.castShadow = true;
  const black = new Kit();
  black.box(0.028, 0.29, 0.012, 0, 0.45, 0.062); // 지판
  black.add(new THREE.BoxGeometry(0.03, 0.12, 0.01), place(0, 0.085, 0.052));
  black.add(new THREE.SphereGeometry(0.03, 16, 8), new THREE.Matrix4().makeScale(1, 1.2, 0.35).setPosition(-0.052, 0.045, 0.048));
  for (const s of [-1, 1]) black.add(pipe([[s * 0.045, 0.235, 0.0435], [s * 0.034, 0.215, 0.0435], [s * 0.044, 0.18, 0.0435], [s * 0.054, 0.15, 0.0435], [s * 0.043, 0.13, 0.0435]], 0.0032, 20, 6));
  for (const [s, y] of [[-1, 0.62], [1, 0.635], [-1, 0.65], [1, 0.665]]) black.add(new THREE.CylinderGeometry(0.0045, 0.007, 0.06, 8), place(s * 0.022, y, 0.05, [0, 0, (s * Math.PI) / 2]));
  const neck = new Kit();
  neck.add(pipe([[0, 0.39, 0.04], [0, 0.6, 0.045], [0, 0.68, 0.045]], 0.013, 12));
  neck.add(new THREE.TorusGeometry(0.014, 0.011, 10, 20), place(0, 0.695, 0.04, [0, Math.PI / 2, 0]));
  neck.box(0.05, 0.028, 0.006, 0, 0.19, 0.058); // 줄 받침
  const strings = new Kit();
  [-0.009, -0.003, 0.003].forEach((x) => strings.add(rod([x * 1.4, 0.13, 0.062], [x, 0.66, 0.071], 0.0009, 0.0009, 5)));
  strings.add(pipe([[0.0126, 0.13, 0.062], [0.014, 0.2, 0.074], [0.03, 0.26, 0.07], [0.022, 0.3, 0.09]], 0.0009, 16, 5)); // 끊어진 줄
  violin.add(vBody, black.mesh(mat("#1c1414", { roughness: 0.3 })), neck.mesh(varnish), strings.mesh(mat("#f0ead8", { surface: false, roughness: 0.3 })));
  const peg = turned([[0.02, 0], [0.008, 0.02], [0.007, 0.07], [0.016, 0.08], [0, 0.088]], brass(), 14);
  peg.rotation.x = Math.PI / 2;
  peg.position.set(0.028, 0.6, -0.01);
  violin.add(peg);
  violin.rotation.z = 0.5;
  violin.scale.setScalar(1.25);
  violin.position.set(-0.3, 1.46, 0.02);
  west.add(violin);
  const drums = put(makeDrums(), -2.12, 0, 0.36, 0.1);
  const cat = makeCat();
  put(cat.group, -0.55, 0, 0.5, 0.1);
  cat.group.scale.setScalar(1.14);
  const harp = put(makeHarp(), 1.93, 0, 0.5, 0.16);
  west.add(drums, cat.group, harp, put(makeTambourine(), -2.2, 2.12, 0), put(makeTriangle(), -1.42, 2.2, 0), sconce(2.3, 2.4));
  const westFill = new THREE.PointLight("#ffcf8a", 2, 4, 1.5);
  westFill.position.set(0, 2.2, 1.6);
  west.add(westFill);

  /* ── 남쪽: 문 ── */
  const south = walls.south;
  const DW = 1.1, DH = 2.3;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  south.add(panelling(-HALF, -DW / 2 - 0.12), panelling(DW / 2 + 0.12, HALF));
  // 문 너머: 위로 오르는 계단
  const beyond = new THREE.Group();
  for (let i = 0; i < 8; i++) beyond.add(box(DW, 0.18, 0.3, mat("#8a5a3a", { surface: "wood" }), 0, 0.09 + i * 0.18, -0.3 - i * 0.3));
  // 계단 위에서 새어 나오는 따뜻한 불빛 (깜깜하면 무섭다)
  const glowTex = canvasTexture(256, 512, (g) => {
    const b = g.createLinearGradient(0, 0, 0, 512);
    b.addColorStop(0, "#ffe7ad");
    b.addColorStop(0.45, "#e0a470");
    b.addColorStop(1, "#8a5a52");
    g.fillStyle = b;
    g.fillRect(0, 0, 256, 512);
  });
  const warm = new THREE.MeshBasicMaterial({ map: glowTex, side: THREE.DoubleSide });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.4), warm);
  backdrop.position.set(0, 1.7, -2.7);
  beyond.add(backdrop);
  for (const x of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.4), warm);
    side.rotation.y = Math.PI / 2;
    side.position.set(x * 0.62, 1.7, -1.38);
    beyond.add(side);
  }
  const beyondLight = new THREE.PointLight("#ffe0a0", 0, 4, 1.5);
  beyondLight.position.set(0, 2, -1.5);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const casing = moulding(DW, DH, PROFILE.casing, wood(), true, 1.1);
  casing.position.y = DH / 2;
  south.add(casing);
  for (const s of [-1, 1]) south.add(box(0.03, DH, 0.14, wood(), s * (DW / 2 + 0.012), DH / 2, -0.06));
  south.add(box(DW + 0.05, 0.03, 0.14, wood(), 0, DH + 0.012, -0.06), box(DW + 0.34, 0.05, 0.1, wood(), 0, DH + 0.14, 0.05));
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  doorHinge.add(
    doorLeaf(DW, DH, 0.06, mat("#8c5232", { surface: "wood", roughness: 0.44 }), mat("#7e482b", { surface: "wood", roughness: 0.44 }), [
      [0.5, 0.885, 0.7, 0.11],
      [0.29, 0.25, 0.3, 0.34],
      [0.71, 0.25, 0.3, 0.34],
      [0.5, 0.63, 0.7, 0.26],
    ])
  );
  for (const y of [0.3, DH - 0.3]) {
    const h = hinge(brass(), 0.13);
    h.position.set(0.006, y, 0.034);
    doorHinge.add(h);
  }
  const lockTex = canvasTexture(384, 384, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f0cf86";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#1e0f0b";
    g.font = "96px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♪", 64, 70);
  });
  const lockPlate = new THREE.Group();
  const lockFace = new THREE.Mesh(new THREE.CircleGeometry(0.115, 40), mat("#ffffff", { map: lockTex, metalness: 0.2, roughness: 0.4 }));
  lockFace.position.z = 0.0215;
  const lockRim = turned([[0, 0], [0.145, 0], [0.15, 0.008], [0.146, 0.022], [0.13, 0.03], [0.115, 0.022], [0, 0.02]], brass(), 44);
  lockRim.rotation.x = Math.PI / 2;
  lockPlate.add(lockRim, lockFace);
  lockPlate.position.set(DW / 2, 1.45, 0.034);
  const knobD = doorKnob(brass(), false);
  knobD.position.set(DW - 0.09, 1.05, 0.03);
  doorHinge.add(lockPlate, knobD);
  door.add(doorHinge);
  south.add(door);

  const posterTex = canvasTexture(900, 1200, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f5ead0";
    g.fillRect(0, 0, 300, 400);
    g.strokeStyle = "#8a2a2a";
    g.lineWidth = 6;
    g.strokeRect(12, 12, 276, 376);
    g.fillStyle = "#4a1f24";
    g.textAlign = "center";
    g.font = "bold 30px serif";
    g.fillText("H의 연주회", 150, 70);
    g.font = "16px sans-serif";
    g.fillText("단 한 명의 관객을 위하여", 150, 100);
    PROGRAM.forEach((p, i) => {
      g.font = "48px serif";
      g.textAlign = "left";
      g.fillText(p.sym, 34, 175 + i * 75);
      g.font = "17px sans-serif";
      g.fillText(`${i + 1}부  ${p.title.split(" — ")[0]}`, 90, 165 + i * 75);
      g.font = "13px sans-serif";
      g.fillText(p.title.split(" — ")[1], 90, 186 + i * 75);
    });
  });
  // 문 양옆의 커튼
  const curtain = hotspot(new THREE.Group(), "curtain");
  const curtainK = new Kit();
  curtainK.add(new THREE.CylinderGeometry(0.0165, 0.0165, 2.3, 14), place(0, 2.7, 0.15, [0, 0, Math.PI / 2]));
  for (const x of [-1, 1]) {
    const cur = drape(0.34, 2.62, own("velvet"), { folds: 4, depth: 0.03, seed: x + 9, gather: 0.36 });
    cur.position.set(x * 0.92, 2.69, 0.15);
    curtain.add(cur);
    curtainK.add(new THREE.TorusGeometry(0.115, 0.013, 8, 22), scaled(place(x * 0.92, 1.2, 0.15, [Math.PI / 2, 0, 0]), [1.05, 0.55, 1])).add(new THREE.SphereGeometry(0.034, 14, 10), place(x * 1.17, 2.7, 0.15)).add(rod([x * 1.1, 2.7, 0], [x * 1.1, 2.7, 0.15], 0.009));
  }
  curtain.add(curtainK.mesh(own("gold")));
  south.add(curtain, swags(-1.09, 1.09, 3, 2.7, 0.17, 0.13));
  const chairs = put(makeChairs(3, 0.565), -1.9, 0, 0.34);
  const palmPot = pot(0.21, 0.36, "#eabb52");
  const palm = put(hotspot(new THREE.Group(), "palm"), 2.47, 0, 0.42);
  palm.add(palmPot, put(fronds({ count: 20, len: 0.92, width: 0.12, spread: 0.72, seed: 4, tones: ["#4a9a48", "#5cae54", "#3f8a44", "#74bc5c"] }), 0, 0.32, 0), hitBox(0.6, 1.1, 0.6, 0, 0.55, 0));
  const trumpet = put(makeTrumpet(), 1.88, 2.25, 0);
  trumpet.scale.setScalar(1.15);
  trumpet.rotation.z = 0.08;
  south.add(chairs, palm, trumpet);
  const poster = hotspot(new THREE.Group(), "poster");
  poster.add(picture(0.74, 0.99, mat("#ffffff", { map: posterTex, roughness: 0.8 }), mat("#cf9f49", { metalness: 0.72, roughness: 0.36 }), PROFILE.plain, 1.1));
  poster.position.set(-1.9, 1.7, 0);
  south.add(poster);

  const stand = hotspot(new THREE.Group(), "stand");
  const iron = mat("#3a3a40", { metalness: 0.6, roughness: 0.38 });
  const standBody = new Kit();
  standBody.add(rod([0, 0.18, 0], [0, 0.72, 0], 0.014)).add(rod([0, 0.7, 0], [0, 1.16, 0], 0.0095)).add(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), place(0, 0.7, 0));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    standBody.add(pipe([[0, 0.36, 0], [Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.08], [Math.cos(a) * 0.2, 0.09, Math.sin(a) * 0.2], [Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25]], 0.009));
    standBody.add(new THREE.SphereGeometry(0.014, 10, 8), place(Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25));
  }
  const desk = box(0.5, 0.34, 0.012, iron, 0, 1.2, 0);
  desk.rotation.x = -0.35;
  const lip = box(0.5, 0.014, 0.05, iron, 0, 1.045, 0.078);
  lip.rotation.x = -0.35;
  const paperTex = canvasTexture(300, 240, (g) => {
    g.fillStyle = "#f7edd2";
    g.fillRect(0, 0, 300, 240);
    g.fillStyle = "#8b7350";
    for (let i = 0; i < 4; i++) g.fillRect(40, 60 + i * 32, i === 3 ? 90 : 220 - (i % 2) * 30, 6);
  });
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), mat("#ffffff", { map: paperTex, roughness: 0.85 }));
  note.position.set(0, 1.203, 0.009);
  note.rotation.x = -0.35;
  stand.add(standBody.mesh(iron), desk, lip, note);
  stand.position.set(1.7, 0, 0.8);
  south.add(stand);

  /* ── 상태 반영 ── */
  let wound = false;
  return {
    scene,
    light: { fill: 1.15, exposure: 1.08 },
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [piano, bench, candelabra, gram, musicBox, cello, metronome, stand, flowers.vase, shelf, records, drums, cat.group, harp, chairs, palmPot] },
    closeups: {
      piano: { scene: "north", eye: v(0.2, 1.7, -1.4), look: v(0.2, 1.05, -3.2), hotspots: ["piano"] },
      musicBox: { scene: "east", eye: v(2.5, 1.45, 0.6), look: v(3.25, 1.0, 0.6), hotspots: ["musicBox"] },
      cello: { scene: "west", eye: v(-1.6, 1.25, -0.9), look: v(-3.3, 0.9, -0.9), hotspots: ["cello"] },
      poster: { scene: "south", eye: v(1.9, 1.65, 1.8), look: v(1.9, 1.65, 3.5), hotspots: ["poster"] },
    },
    sync(s, animate) {
      const f = s.flags;
      animate(lid, { rotation: e(f.pianoOpen ? -1.2 : 0, 0, 0) });
      noteKey.visible = !!f.pianoOpen && !f.keyTaken;
      keyGlow.intensity = noteKey.visible ? 1.5 : 0;

      animate(caseLid, { rotation: e(0, f.caseOpen ? -2.5 : 0, 0) });
      crankItem.visible = !!f.caseOpen && !f.crankTaken;
      caseGlow.intensity = crankItem.visible ? 1.2 : 0;

      wound = !!f.boxWound;
      crank.visible = wound;
      animate(boxLid, { rotation: e(wound ? -1.9 : 0, 0, 0) });
      notes.forEach((n) => (n.visible = wound));

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.doorOpen ? 4 : 0;
    },
    tick(t) {
      flames.forEach((f) => f.userData.tick(t));
      candleLight.intensity = 1.6 + Math.sin(t * 9) * 0.15 + Math.sin(t * 23) * 0.1;
      chandelier.intensity = 13 + Math.sin(t * 2.1) * 0.3;
      arm.rotation.z = Math.sin(t * Math.PI) * 0.35;
      cat.arm.rotation.z = Math.sin(t * Math.PI) * 0.16; // 똑딱 소리에 맞춰 지휘한다
      if (wound) {
        cylinder.rotation.x = t * 0.8;
        crank.rotation.x = t * 1.5;
        notes.forEach((n) => {
          const p = (t * 0.25 + n.userData.phase) % 1;
          n.position.set(Math.sin(p * 6 + n.userData.phase * 9) * 0.15, 0.25 + p * 0.7, 0);
          (n.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI);
        });
      }
      record.rotation.y = t * 0.5;
    },
  };
}
