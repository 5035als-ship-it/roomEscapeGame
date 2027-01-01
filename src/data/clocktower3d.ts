import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { paintClouds, paintHills, paintTrees } from "../engine/outdoor";
import { bookPile, chain as makeChain, fronds, Kit, moulding, pipe, place, pot, PROFILE, rivets, rod, rug, stoneArch, turned, wainscot } from "../engine/props";
import { settings } from "../engine/settings";
import { bricks, planks, seeded } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, tint, wallGroup, type WallName } from "../engine/view3d";
import { gearRow, MEMORY_SYMBOLS, PEGS, played, type Side, STAIR, STOPPED, TRIM, type GearId, type TrimGear, trimR } from "./clocktower";

/**
 * 「시계탑 꼭대기」 3D 버전.
 * 거대한 시계 속. 벽마다 장식 톱니가 맞물려 있고(시계가 가면 같이 돈다) 창밖은 해 뜨는 하늘이다.
 * 북쪽 벽 전체를 차지하는 커다란 시계 숫자판 아래, 모터와 바늘 사이에 톱니 세 개가 빠진 막대가 있다.
 */

const HALF = 3.5;
const HEIGHT = 4.2;
type V3 = [number, number, number];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#d8a850", { metalness: 0.85, roughness: 0.3 });
const iron = () => mat("#6a6d78", { surface: "iron", metalness: 0.65, roughness: 0.42 });
const darkIron = () => mat("#4a4c56", { surface: "iron", metalness: 0.6, roughness: 0.45 });
const wood = () => mat("#8f6743", { surface: "wood", roughness: 0.58 });
const darkWood = () => mat("#5f422b", { surface: "wood", roughness: 0.65 });

let brick: THREE.Material;
/** 창 구멍이 뚫린 벽 한 면 */
function holedWall(hole: THREE.Path) {
  const s = new THREE.Shape([[-HALF, 0], [HALF, 0], [HALF, HEIGHT], [-HALF, HEIGHT]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(hole);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 48), brick);
  m.receiveShadow = true;
  return m;
}
/** 벽 두께만큼 안으로 들어간 구멍의 옆면. pts 는 구멍 둘레 (반시계 방향) */
function sleeve(pts: THREE.Vector2[], depth: number, material: THREE.Material) {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  let run = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = a.distanceTo(b);
    if (len < 1e-5) return;
    const n = pos.length / 3;
    for (const [p, u] of [[a, run], [b, run + len]] as [THREE.Vector2, number][])
      for (const z of [0, -depth]) {
        pos.push(p.x, p.y, z);
        nrm.push(-(b.y - a.y) / len, (b.x - a.x) / len, 0);
        uv.push(u, z);
      }
    idx.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
    run += len;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.worldUv = true;
  return new THREE.Mesh(g, material);
}

/** 장식 톱니: 가는 테와 바큇살뿐인 얇은 판. 구멍 난 두꺼운 판인 퍼즐 톱니와 생김새부터 다르다. 뒤가 z 0 */
function trimWheel(teeth: number, material: THREE.Material) {
  const R = trimR(teeth);
  const deep = 0.029;
  const s = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) {
    const a = ((i - 0.5 + [0.25, -0.25, -0.1, 0.1][i % 4]) / (teeth * 4)) * Math.PI * 2;
    const r = i % 4 < 2 ? R + deep : R - deep;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const spokes = teeth > 11 ? 6 : teeth > 8 ? 5 : 4;
  const [ro, ri] = [R * 0.78, R * 0.3];
  for (let i = 0; i < spokes; i++) {
    const mid = (i / spokes) * Math.PI * 2;
    const [wo, wi] = [Math.PI / spokes - 0.027 / ro, Math.PI / spokes - 0.027 / ri];
    const h = new THREE.Path();
    h.absarc(0, 0, ro, mid - wo, mid + wo, false);
    h.absarc(0, 0, ri, mid + wi, mid - wi, true);
    h.closePath();
    s.holes.push(h);
  }
  const k = new Kit();
  k.add(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 10 }));
  k.add(new THREE.TorusGeometry(R * 0.87, 0.009, 6, 40), place(0, 0, 0.027));
  k.add(new THREE.SphereGeometry(R * 0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeScale(1, 1, 0.5).multiply(place(0, 0, 0.04, [Math.PI / 2, 0, 0])));
  return k.mesh(material);
}

/** 널빤지를 못으로 박은 나무 상자 한 개를 k 에 넣는다. 바닥 가운데가 (x, y, z), turn 만큼 돌린다 */
function addCrate(k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, turn: number, light: string, dark: string) {
  const m = place(x, y, z, [0, turn, 0]);
  const put = (a: number, b: number, c: number, px: number, py: number, pz: number, color: string, rz = 0) => k.box(a, b, c, px, py, pz, color, [0, 0, rz]).last(m);
  const b = 0.055, t = 0.02;
  put(w - t * 2, h - 0.01, d - t * 2, 0, h / 2, 0, dark);
  for (const s of [-1, 1]) {
    for (const yy of [b / 2, h - b / 2]) {
      put(w, b, t, 0, yy, s * (d / 2 - t / 2), light);
      put(t, b, d - t * 2, s * (w / 2 - t / 2), yy, 0, light);
    }
    for (const xx of [-1, 1]) put(b, h - b * 2, t, xx * (w / 2 - b / 2), h / 2, s * (d / 2 - t / 2), light);
    for (const zz of [-1, 1]) put(t, h - b * 2, b, s * (w / 2 - t / 2), h / 2, zz * (d / 2 - b / 2), light);
    put(Math.hypot(w - b * 2, h - b * 2) - 0.03, b * 0.9, t * 0.7, 0, h / 2, s * (d / 2 - t * 0.75), light, Math.atan2(h - b * 2, w - b * 2));
  }
}
/** 둥근 덩어리를 늘여 놓을 자리 */
const blob = (x: number, y: number, z: number, a: number, b: number, c: number, rot: V3 = [0, 0, 0]) => place(x, y, z, rot).multiply(new THREE.Matrix4().makeScale(a, b, c));
const ballG = () => new THREE.SphereGeometry(1, 20, 14);

/** 창밖: 해 뜨는 하늘과 까마득히 아래에 있는 작은 마을 */
const highSky = () => canvasTexture(1024, 768, (g) => {
  const [W, H] = [1024, 768];
  const sky = g.createLinearGradient(0, 0, 0, H);
  for (const [t, c] of [[0, "#5596e0"], [0.4, "#93c2ee"], [0.58, "#ffd9ae"], [0.7, "#ffedc4"]] as [number, string][]) sky.addColorStop(t, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const f = g.createRadialGradient(660, 455, 26, 660, 455, 190);
  for (const [t, c] of [[0, "rgba(255,252,228,1)"], [0.16, "rgba(255,246,196,0.7)"], [1, "rgba(255,236,180,0)"]] as [number, string][]) f.addColorStop(t, c);
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
  paintClouds(g, W, 130, 330, 5, 8, 1.15);
  paintClouds(g, W, 380, 470, 6, 3, 0.8);
  paintHills(g, W, H, 540, 30, 4, "#b9cbb2", "#a9c39a");
  paintHills(g, W, H, 592, 26, 9, "#a5cb84", "#86b768");
  const rnd = seeded(31);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = 612 + rnd() * 120, k = 0.7 + (y - 600) / 150;
    g.fillStyle = "#fff4de";
    g.fillRect(x - 11 * k, y - 14 * k, 22 * k, 16 * k);
    g.fillStyle = "#a97a50";
    g.fillRect(x - 3 * k, y - 8 * k, 6 * k, 10 * k);
    g.fillStyle = ["#d8604a", "#5f8fc4", "#e0a03c", "#c8574a"][i % 4];
    g.beginPath();
    g.moveTo(x - 15 * k, y - 13 * k);
    g.lineTo(x, y - 28 * k);
    g.lineTo(x + 15 * k, y - 13 * k);
    g.fill();
    g.fillStyle = "#6fa05a";
    g.beginPath();
    g.arc(x + 24 * k, y - 5 * k, 8 * k, 0, 7);
    g.fill();
  }
});

/** 가운데 구멍이 난 톱니 */
function gearGeometry(r: number, depth: number) {
  const teeth = Math.max(8, Math.round(r * 30));
  const shape = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    // 이끝은 좁고 뿌리는 넓게
    const rr = i % 4 < 2 ? r : r * 0.84;
    const lean = ((i % 4 === 0 ? 0.35 : i % 4 === 1 ? -0.35 : i % 4 === 2 ? -0.1 : 0.1) * Math.PI * 2) / n;
    const x = Math.cos(a + lean) * rr, y = Math.sin(a + lean) * rr;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.18, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  // 살 사이 창
  if (r > 0.2)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const w = new THREE.Path();
      w.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.17, 0, Math.PI * 2, true);
      shape.holes.push(w);
    }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 16 });
}
/** 톱니: 이가 난 판 + 둥근 테 + 가운데 축받이. 가운데가 원점, 뒤가 z 0 */
function gearMesh(r: number, material: THREE.Material, depth = 0.05) {
  const k = new Kit();
  k.add(gearGeometry(r, depth));
  k.add(new THREE.TorusGeometry(r * 0.74, r * 0.028 + 0.002, 8, 40), place(0, 0, depth + 0.004));
  k.add(new THREE.CylinderGeometry(r * 0.24, r * 0.27, depth * 0.55, 24, 1, true), place(0, 0, depth * 1.2, [Math.PI / 2, 0, 0]));
  k.add(new THREE.RingGeometry(r * 0.16, r * 0.24, 24), place(0, 0, depth * 1.475));
  const m = k.mesh(material);
  return m;
}

/** 톱니 반지름 (3D, m) */
const GEAR_R: Record<GearId, number> = { gearL: 0.42, gearS: 0.21, gearM: 0.31 };
const MOTOR_R = 0.17, OUT_R = 0.25, OVERLAP = 0.05;

function roman(i: number) {
  return ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"][i];
}

export function createClockTower3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  brick = bricks({ tones: ["#c08a66", "#b37d5a", "#cb9875", "#a87251"], gap: "#97765c", brick: [0.3, 0.105], rough: 0.6, roughness: 0.88 });
  scene.background = new THREE.Color("#cfe0ee");

  const hemi = new THREE.HemisphereLight("#e2e4ee", "#8a6a4c", 1.0);
  scene.add(hemi);
  const lamp = new THREE.PointLight("#ffcf8a", 8, 0, 1.6);
  lamp.position.set(0, 3.2, 0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#94694a", "#855c40", "#a27654", "#784f36"], width: 0.21, nails: true, wear: 1.3, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#8a6547", "#7d5a3f", "#967050"], width: 0.24, roughness: 0.8 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 들보
  for (const x of [-2.2, 0, 2.2]) {
    const beam = box(0.22, 0.26, HALF * 2, darkWood(), x, HEIGHT - 0.13, 0);
    beam.userData.noPick = true;
    scene.add(beam);
  }
  // 천장에 매달린 종
  const bell = new THREE.Group();
  const bronze = mat("#cf9b48", { metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
  const bellBody = turned([[0.4, -0.62], [0.405, -0.6], [0.37, -0.55], [0.3, -0.44], [0.24, -0.3], [0.21, -0.18], [0.185, -0.1], [0.13, -0.04], [0.05, -0.015], [0, -0.01]], bronze, 40);
  const bellTrim = new Kit();
  for (const [r, y] of [[0.375, -0.545], [0.31, -0.455], [0.222, -0.2]]) bellTrim.add(new THREE.TorusGeometry(r, 0.008, 8, 48), place(0, y, 0, [Math.PI / 2, 0, 0]));
  bellTrim.add(new THREE.TorusGeometry(0.05, 0.014, 8, 20), place(0, 0.02, 0));
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), iron());
  clapper.position.y = -0.62;
  bell.add(bellBody, bellTrim.mesh(bronze), clapper);
  bell.position.set(0, HEIGHT - 0.26, 0.6);
  bell.traverse((o) => (o.userData.noPick = true));
  scene.add(bell);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    walls[name] = g;
    scene.add(g);
  }

  /* ── 벽을 두르는 것: 나무 판, 들보, 장식 톱니 ── */
  const blue = mat("#5580ad", { surface: "wood", bump: 0.45, roughness: 0.5 });
  const DADO = 0.9;
  for (const [name, w, x, n] of [["north", 7, 0, 8], ["east", 7, 0, 8], ["west", 7, 0, 8], ["south", 2.6, -2.2, 3], ["south", 2.6, 2.2, 3]] as [WallName, number, number, number][]) walls[name].add(wainscot(w, DADO, n, blue).translateX(x));
  const frameKit = new Kit();
  const addTo = (name: WallName, w: number, h: number, d: number, x: number, y: number, z: number) => {
    walls[name].updateMatrix();
    frameKit.box(w, h, d, x, y, z).last(walls[name].matrix);
  };
  for (const name of ["east", "south", "west"] as WallName[]) addTo(name, HALF * 2, 0.24, 0.16, 0, 3.2, 0.08);
  for (const x of [-1, 1]) addTo("north", 1.95, 0.24, 0.16, x * 2.52, 3.2, 0.08);
  for (const x of [-1, 1]) for (const z of [-1, 1]) frameKit.box(0.2, HEIGHT, 0.2, x * (HALF - 0.09), HEIGHT / 2, z * (HALF - 0.09));
  const timber = frameKit.mesh(mat("#7a5437", { surface: "wood", roughness: 0.6 }));
  timber.castShadow = false; // 벽에 긴 그림자 띠가 생기지 않게
  timber.userData.noPick = true;
  scene.add(timber);
  const trimMats = ["#e6cf9c", "#86aed8"].map((c) => mat(c, { surface: "wood", bump: 0.25, roughness: 0.6 })); // 2D 의 크림색·하늘색 (빛을 받아 옅어진다)
  const trims: { mesh: THREE.Object3D; g: TrimGear }[] = [];
  for (const side of Object.keys(TRIM) as Side[]) {
    const group = hotspot(new THREE.Group(), "wallGears");
    for (const g of TRIM[side]) {
      const wheel = trimWheel(g.teeth, trimMats[g.tone]);
      wheel.position.set(g.x, g.y, 0.024);
      wheel.rotation.z = g.turn;
      group.add(wheel);
      trims.push({ mesh: wheel, g });
    }
    walls[side].add(group);
  }

  /* ── 가운데 둥근 깔개 ── */
  const carpet = hotspot(rug(5.32, 5.32, (g, W) => {
    const c = W / 2;
    const disc = (r: number, col: string) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(c, c, (r / 2.66) * c, 0, 7);
      g.fill();
    };
    const zig = (r0: number, r1: number, n: number, col: string, wide: number) => {
      g.strokeStyle = col;
      g.lineWidth = wide;
      g.lineJoin = "round";
      g.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const r = ((i % 2 ? r0 : r1) / 2.66) * c;
        g[i ? "lineTo" : "moveTo"](c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      g.stroke();
    };
    disc(2.66, "#dfa83c");
    disc(2.6, "#2c5688");
    zig(2.44, 2.53, 90, "#f6e6bc", 3);
    disc(2.38, "#f6e6bc");
    disc(2.33, "#c24a30");
    disc(1.8, "#f6e6bc");
    disc(1.75, "#2c5688");
    zig(1.55, 1.68, 40, "#e6bb5c", 3);
    disc(1.4, "#e6bb5c");
    disc(1.35, "#f6e6bc");
    // 가운데는 꽃잎
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.fillStyle = i % 2 ? "#cf5f45" : "#7ba0cc";
      g.beginPath();
      g.ellipse(c + Math.cos(a) * c * 0.27, c + Math.sin(a) * c * 0.27, c * 0.2, c * 0.075, a, 0, 7);
      g.fill();
    }
    disc(0.3, "#e6bb5c");
  }, { fringe: "#c99a45", round: true }), "rug");
  scene.add(carpet);

  /* ── 창: 서쪽은 둥근 창, 동쪽은 위가 둥근 창 ── */
  const skyMat = new THREE.MeshBasicMaterial({ map: highSky(), toneMapped: false, fog: false });
  const white = mat("#e2d0ae", { surface: "wood", bump: 0.25, roughness: 0.6 });
  const stoneIn = mat("#d8c3a6", { surface: "stone", roughness: 0.9 });
  const rayTex = canvasTexture(64, 256, (g) => {
    const across = g.createLinearGradient(0, 0, 64, 0);
    for (const [t, a] of [[0, 0], [0.5, 1], [1, 0]]) across.addColorStop(t, `rgba(255,255,255,${a})`);
    g.fillStyle = across;
    g.fillRect(0, 0, 64, 256);
    const fade = g.createLinearGradient(0, 0, 0, 256);
    for (const [t, a] of [[0, 1], [0.24, 0.15], [0.4, 0], [1, 1]]) fade.addColorStop(t, `rgba(0,0,0,${a})`);
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 256);
  });
  const rayMat = new THREE.MeshBasicMaterial({ map: rayTex, color: "#fff0c8", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  /** 벽에 창을 낸다. outline(m) = 창 둘레를 m 만큼 키운 모양 */
  const addWindow = (wall: THREE.Group, i: number, cx: number, cy: number, outline: (m: number) => THREE.Shape, bars: [number, number, number, number][]) => {
    const pts = outline(0).getPoints(40);
    if (pts[0].distanceTo(pts[pts.length - 1]) < 1e-4) pts.pop();
    wall.add(holedWall(new THREE.Path([...pts].reverse())), sleeve(pts, 0.24, stoneIn));
    const win = hotspot(new THREE.Group(), "window", { i: String(i) });
    const ring = outline(0.085);
    ring.holes.push(new THREE.Path([...outline(-0.012).getPoints(40)].reverse()));
    const k = new Kit();
    k.add(new THREE.ExtrudeGeometry(ring, { depth: 0.04, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 40 }));
    for (const [x, y, w, h] of bars) k.box(w, h, 0.035, x, y, -0.05);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.15), skyMat);
    // 가운데 서서 볼 때 창에 해와 마을이 함께 보이는 자리
    pane.position.set(cx * 1.32 - 0.25, 1.5 + (cy - 1.5) * 1.32 + 0.08, -1.1);
    win.add(k.mesh(white), pane);
    wall.add(win);
    for (let n = 0; n < 3; n++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 3.1), rayMat);
      const down = v(-Math.sign(cx) * 0.42, -0.72, 0.62).normalize();
      const side = v(1, 0, 0).addScaledVector(down, -down.x).normalize();
      ray.matrixAutoUpdate = false;
      ray.matrix.makeBasis(side, down.clone().negate(), v(0, 0, 0).crossVectors(side, down.clone().negate())).setPosition(v(cx + (n - 1) * 0.26, cy + (n % 2) * 0.12, 0.05).addScaledVector(down, 1.5));
      ray.userData.noPick = true;
      wall.add(ray);
    }
    return win;
  };
  const WR = { x: 2.68, y: 1.98, r: 0.55 };
  addWindow(walls.west, 0, WR.x, WR.y, (m) => {
    const s = new THREE.Shape();
    s.absarc(WR.x, WR.y, WR.r + m, 0, Math.PI * 2, false);
    return s;
  }, [[WR.x, WR.y, 0.045, WR.r * 2], [WR.x, WR.y, WR.r * 2, 0.045]]);
  const WA = { x: 2.45, half: 0.42, low: 1.07, spring: 2.26 };
  const eastWindow = addWindow(walls.east, 1, WA.x, 1.88, (m) => {
    const s = new THREE.Shape();
    s.moveTo(WA.x - WA.half - m, WA.low - m);
    s.lineTo(WA.x + WA.half + m, WA.low - m);
    s.lineTo(WA.x + WA.half + m, WA.spring);
    s.absarc(WA.x, WA.spring, WA.half + m, 0, Math.PI, false);
    s.closePath();
    return s;
  }, [[WA.x, 1.88, 0.045, 1.64], [WA.x, 2.24, 0.84, 0.045], [WA.x, 1.66, 0.84, 0.045]]);
  eastWindow.add(box(1.16, 0.05, 0.2, white, WA.x, WA.low - 0.09, 0.09, 0.01));

  /* ── 북쪽: 커다란 시계 숫자판 ── */
  const north = walls.north;
  const CY = 2.27, CR = 1.1;
  // 숫자판 둘레 벽 (가운데 둥근 구멍)
  const hole = new THREE.Path();
  hole.absarc(0, CY, CR, 0, Math.PI * 2, true);
  north.add(holedWall(hole));
  // 숫자판을 두르는 돌 고리
  const stones = new Kit();
  const srnd = seeded(5);
  for (let i = 0; i < 28; i++) {
    const [a0, a1] = [(i / 28) * Math.PI * 2 + 0.004, ((i + 1) / 28) * Math.PI * 2 - 0.004];
    const s = new THREE.Shape();
    for (let j = 0; j <= 3; j++) s[j ? "lineTo" : "moveTo"](Math.cos(a0 + ((a1 - a0) * j) / 3) * (CR + 0.02), Math.sin(a0 + ((a1 - a0) * j) / 3) * (CR + 0.02));
    for (let j = 3; j >= 0; j--) s.lineTo(Math.cos(a0 + ((a1 - a0) * j) / 3) * (CR + 0.25), Math.sin(a0 + ((a1 - a0) * j) / 3) * (CR + 0.25));
    s.closePath();
    stones.add(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.01, bevelSegments: 2 }), place(0, CY, 0), new THREE.Color().setScalar(0.84 + srnd() * 0.3));
  }
  north.add(stones.mesh(mat("#b3a48f", { surface: "stone", vertexColors: true, roughness: 0.85 })));

  const clockFace = hotspot(new THREE.Group(), "clockFace");
  const faceTex = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = "#e9dfc4";
    g.beginPath();
    g.arc(512, 512, 512, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(58,42,20,0.5)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(512, 512, 300, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      g.lineWidth = i % 5 ? 4 : 10;
      g.beginPath();
      g.moveTo(512 + Math.sin(a) * 470, 512 - Math.cos(a) * 470);
      g.lineTo(512 + Math.sin(a) * (i % 5 ? 445 : 425), 512 - Math.cos(a) * (i % 5 ? 445 : 425));
      g.stroke();
    }
    g.fillStyle = "#2a1d10";
    g.font = "bold 80px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillText(roman(i), 512 + Math.sin(a) * 365, 512 - Math.cos(a) * 365);
    }
  });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, emissive: "#ffd98a", emissiveMap: faceTex, emissiveIntensity: 0.25, transparent: true, opacity: 0.95, roughness: 0.6 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(CR, 64), faceMat);
  face.position.set(0, CY, -0.02);
  const rim = turned([[CR + 0.085, 0], [CR + 0.09, 0.09], [CR + 0.07, 0.125], [CR + 0.03, 0.135], [CR + 0.005, 0.11], [CR - 0.02, 0.09], [CR - 0.03, 0.04], [CR - 0.03, -0.02]], brass(), 96);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, CY, 0);
  const bolts = rivets(Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * Math.PI * 2 + Math.PI / 12) * (CR + 0.05), CY + Math.cos((i / 12) * Math.PI * 2 + Math.PI / 12) * (CR + 0.05), 0.13] as [number, number, number]), 0.017, darkIron());
  clockFace.add(face, rim, bolts);
  // 바늘 (가운데 축)
  const handMat = mat("#1d1712", { metalness: 0.45, roughness: 0.42 });
  /** 끝이 뾰족한 옛날 시계 바늘. y 방향으로 len */
  const handShape = (len: number, tail: number, w: number, fancy: boolean) => {
    const s = new THREE.Shape();
    const pts: [number, number][] = fancy
      ? [[w * 0.55, -tail], [w * 0.42, len * 0.5], [w * 1.25, len * 0.66], [w * 1.0, len * 0.78], [w * 0.4, len * 0.86], [0, len]]
      : [[w * 0.6, -tail], [w * 0.36, len * 0.86], [0, len]];
    s.moveTo(-pts[0][0], pts[0][1]);
    pts.forEach(([x, y]) => s.lineTo(x, y));
    [...pts].reverse().slice(1).forEach(([x, y]) => s.lineTo(-x, y));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 2 }), handMat);
    m.castShadow = true;
    return m;
  };
  const hourHand = new THREE.Group();
  hourHand.add(handShape(0.68, 0.08, 0.075, true));
  const minuteHand = new THREE.Group();
  minuteHand.add(handShape(1.04, 0.16, 0.058, false));
  hourHand.position.set(0, CY, 0.06);
  minuteHand.position.set(0, CY, 0.09);
  const hub = turned([[0, 0.075], [0.03, 0.072], [0.06, 0.055], [0.078, 0.03], [0.08, -0.06], [0, -0.06]].reverse() as [number, number][], brass(), 28);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, CY, 0.08);
  clockFace.add(hourHand, minuteHand, hub);
  clockFace.add(hitBox(CR * 2, CR * 2, 0.2, 0, CY, 0.05));
  north.add(clockFace);
  // 숫자판 너머 아침 빛
  const behind = new THREE.PointLight("#ffe6c0", 3, 6, 1.5);
  behind.position.set(0, CY, -1.2);
  north.add(behind);
  const faceLight = new THREE.PointLight("#ffd98a", 0, 5, 1.5);
  faceLight.position.set(0, CY, 0.8);
  north.add(faceLight);

  // 톱니 장치 판
  const GY = 0.72;
  const GZ = 0.1; // 톱니가 놓이는 앞면 깊이
  north.add(box(3.3, 0.8, 0.06, mat("#4a3527", { surface: "wood", roughness: 0.6 }), -0.65, GY, 0.03));
  north.add(moulding(3.2, 0.7, PROFILE.plain, brass(), false, 0.9).translateX(-0.65).translateY(GY).translateZ(0.045));
  north.add(rivets([-2.27, -1.45, -0.65, 0.15, 0.97].flatMap((x) => [0.365, -0.365].map((y) => [x, GY + y, 0.075] as [number, number, number])), 0.014, darkIron()));
  const motor = hotspot(new THREE.Group(), "motor");
  motor.add(box(0.6, 0.86, 0.5, iron(), 0, 0.45, 0.3, 0.02), box(0.68, 0.06, 0.58, darkIron(), 0, 0.03, 0.3));
  const engine = new Kit();
  for (let i = 0; i < 6; i++) engine.box(0.34, 0.016, 0.012, 0.06, 0.2 + i * 0.045, 0.552);
  engine.box(0.62, 0.02, 0.52, 0, 0.64, 0.3).box(0.62, 0.02, 0.52, 0, 0.13, 0.3);
  // 위에 얹은 둥근 통과 관
  engine.add(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 28), place(0, 0.97, 0.28, [0, 0, Math.PI / 2]));
  for (const x of [-0.17, -0.06, 0.05, 0.16]) engine.add(new THREE.TorusGeometry(0.153, 0.011, 8, 32), place(x, 0.97, 0.28, [0, Math.PI / 2, 0]));
  motor.add(engine.mesh(darkIron()));
  const tubes = new Kit();
  tubes.add(pipe([[-0.22, 0.97, 0.28], [-0.27, 0.97, 0.3], [-0.275, 0.9, 0.36], [-0.27, 0.6, 0.5], [-0.27, 0.4, 0.57], [-0.27, 0.28, 0.56]], 0.014));
  tubes.add(new THREE.TorusGeometry(0.056, 0.009, 8, 24), place(-0.15, 0.75, 0.552));
  motor.add(tubes.mesh(brass()));
  // 바늘 달린 눈금
  const dial = turned([[0, 0], [0.058, 0], [0.062, 0.012], [0.05, 0.02], [0.048, 0.012], [0, 0.012]], brass(), 24);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.13, 0.75, 0.55);
  const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.047, 24), mat("#f3ead2", { surface: false, roughness: 0.5 }));
  dialFace.position.set(0.13, 0.75, 0.563);
  const needle = box(0.005, 0.036, 0.003, mat("#b03a2a", { surface: false }), 0.14, 0.762, 0.565);
  needle.rotation.z = -0.6;
  motor.add(dial, dialFace, needle);
  const motorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 18, 12), new THREE.MeshBasicMaterial({ color: "#c0533a" }));
  motorLamp.position.set(-0.15, 0.75, 0.56);
  motor.add(motorLamp);
  motor.position.set(-2.4, 0, 0);
  north.add(motor);
  let gx = -2.4 + 0.3 + MOTOR_R - 0.04; // 모터 톱니 중심
  const motorGear = gearMesh(MOTOR_R, iron());
  motorGear.position.set(gx, GY, GZ);
  north.add(motorGear);
  const gearMat = brass();
  const pegs = PEGS.map((id, i) => {
    const r = GEAR_R[id];
    gx += (i === 0 ? MOTOR_R : GEAR_R[PEGS[i - 1]]) + r - OVERLAP;
    const peg = hotspot(new THREE.Group(), "peg", { i: String(i) });
    peg.position.set(gx, GY, GZ);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 18), iron());
    axle.rotation.x = Math.PI / 2;
    axle.position.z = 0.03;
    // 빈 자리 표시 (점선 대신 은은한 금빛 고리)
    const outline = new THREE.Mesh(new THREE.RingGeometry(r - 0.02, r, 48), new THREE.MeshBasicMaterial({ color: "#e0b354", transparent: true, opacity: 0.75 }));
    outline.position.z = -0.01;
    const g = gearMesh(r, gearMat);
    g.position.z = -0.005;
    peg.add(axle, outline, g, hitBox(r * 2, r * 2, 0.2));
    north.add(peg);
    return { peg, outline, gear: g, r, dir: i % 2 ? 1 : -1 };
  });
  gx += GEAR_R[PEGS[PEGS.length - 1]] + OUT_R - OVERLAP;
  const output = hotspot(new THREE.Group(), "output");
  const outGear = gearMesh(OUT_R, iron());
  outGear.position.z = 0;
  const shaft = box(0.06, CY - CR - GY + 0.05, 0.06, iron(), 0, (CY - CR - GY) / 2 + 0.03, 0.03);
  output.add(outGear, shaft);
  output.position.set(gx, GY, GZ);
  north.add(output);
  const gearLight = new THREE.PointLight("#ffd9a0", 4, 3.5, 1.5);
  gearLight.position.set(-0.9, 1.5, 1.1);
  north.add(gearLight);

  // 나선 계단: 가운데 기둥을 감고 올라가는 부채꼴 발판
  const stairs = hotspot(new THREE.Group(), "stairs");
  const treads = new Kit();
  const railing = new Kit();
  const handrail: V3[] = [];
  const wedge = new THREE.Shape();
  const turn = (STAIR.turn * Math.PI) / 180, gapA = 0.02;
  wedge.moveTo(0.04, 0);
  for (let j = 0; j <= 5; j++) wedge.lineTo(Math.cos(((-turn - gapA) * j) / 5) * STAIR.r, Math.sin(((-turn - gapA) * j) / 5) * STAIR.r);
  wedge.closePath();
  for (let i = 0; i < STAIR.steps; i++) {
    const y = STAIR.rise * (i + 1);
    const a = (STAIR.from * Math.PI) / 180 + turn * i; // 오른쪽이 0, 방 안쪽이 90도
    // 모양은 바닥에 눕혀 a+turn 에서 a 까지를 덮는다
    treads.add(new THREE.ExtrudeGeometry(wedge, { depth: 0.04, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 1 }), place(0, y - 0.005, 0, [Math.PI / 2, 0, 0]).premultiply(new THREE.Matrix4().makeRotationY(-(a + turn))));
    const mid = a + turn / 2;
    const [bx, bz] = [Math.cos(mid) * (STAIR.r - 0.03), Math.sin(mid) * (STAIR.r - 0.03)];
    railing.add(rod([bx, y - 0.02, bz], [bx, y + 0.82, bz], 0.011, 0.011, 8)).add(new THREE.SphereGeometry(0.02, 10, 8), place(bx, y + 0.3, bz));
    handrail.push([bx, y + 0.83, bz]);
  }
  railing.add(new THREE.CylinderGeometry(0.05, 0.05, HEIGHT, 20), place(0, HEIGHT / 2, 0)).add(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 24), place(0, 0.025, 0));
  stairs.add(treads.mesh(mat("#b98350", { surface: "wood", roughness: 0.5 })), railing.mesh(mat("#8b95a3", { metalness: 0.7, roughness: 0.4 })), new Kit().add(pipe(handrail, 0.019, 110, 8)).mesh(brass()));
  // 위층으로 뚫린 밝은 구멍
  const hatch = new THREE.Mesh(new THREE.CircleGeometry(STAIR.r + 0.1, 40), new THREE.MeshBasicMaterial({ color: "#fff1cc", toneMapped: false }));
  hatch.rotation.x = Math.PI / 2;
  hatch.position.y = HEIGHT - 0.012;
  const hatchRing = new THREE.Mesh(new THREE.TorusGeometry(STAIR.r + 0.12, 0.04, 8, 48), wood());
  hatchRing.rotation.x = Math.PI / 2;
  hatchRing.position.y = HEIGHT - 0.01;
  stairs.add(hatch, hatchRing, hitBox(STAIR.r * 1.7, HEIGHT - 0.2, STAIR.r * 1.7, 0, HEIGHT / 2, 0));
  stairs.position.set(STAIR.x, 0, STAIR.z);
  north.add(stairs);

  /* ── 동쪽: 작업대 ── */
  const east = walls.east;
  const benchTop = new THREE.Group();
  const topPlanks = new Kit();
  for (let i = 0; i < 4; i++) topPlanks.box(2.6, 0.07, 0.197, 0, 0.905, 0.1 + i * 0.2);
  benchTop.add(topPlanks.mesh(mat("#94693f", { surface: "wood", roughness: 0.55 })));
  east.add(benchTop);
  const benchLegs = new Kit();
  for (const [x, z] of [[-1.2, 0.1], [1.2, 0.1], [-1.2, 0.7], [1.2, 0.7]]) benchLegs.box(0.09, 0.87, 0.09, x, 0.435, z);
  for (const x of [-1.2, 1.2]) benchLegs.box(0.06, 0.08, 0.6, x, 0.2, 0.4);
  benchLegs.box(2.4, 0.1, 0.04, 0, 0.82, 0.74).box(2.4, 0.06, 0.05, 0, 0.2, 0.14).box(2.36, 0.025, 0.5, 0, 0.245, 0.4);
  east.add(benchLegs.mesh(darkWood()));
  // 아래 칸의 나무 상자와 깡통
  const under = new Kit();
  under.box(0.5, 0.26, 0.36, -0.7, 0.39, 0.4).box(0.54, 0.025, 0.4, -0.7, 0.53, 0.4);
  east.add(under.mesh(wood()), turned([[0, 0], [0.1, 0], [0.1, 0.2], [0.106, 0.205], [0.1, 0.215], [0, 0.215]], mat("#8aa0a8", { metalness: 0.6, roughness: 0.4 }), 24).translateX(0.75).translateY(0.258).translateZ(0.42), turned([[0, 0], [0.075, 0], [0.075, 0.15], [0, 0.15]], mat("#c78a3a", { roughness: 0.5 }), 24).translateX(0.98).translateY(0.258).translateZ(0.38));
  // 선반과 받침쇠
  const shelfBoard = box(1.46, 0.045, 0.3, wood(), -0.62, 1.7525, 0.15); // 오른쪽 끝이 공구판(0.2부터)에 닿지 않게
  const brackets = new Kit();
  for (const x of [-1.2, -0.02]) brackets.add(pipe([[x, 1.52, 0.012], [x, 1.56, 0.06], [x, 1.68, 0.12], [x, 1.728, 0.25]], 0.01)).box(0.02, 0.24, 0.012, x, 1.61, 0.006);
  east.add(shelfBoard, brackets.mesh(darkIron()));
  const pile = bookPile(3, 12);
  pile.position.set(-0.28, 1.776, 0.15);
  pile.rotation.y = 0.2;
  east.add(pile);
  const jars = new Kit();
  for (const [x, h] of [[-1.24, 0.13], [0.02, 0.16]]) jars.add(new THREE.CylinderGeometry(0.055, 0.055, h, 20), place(x, 1.776 + h / 2, 0.14), x < 0 ? "#e8b84e" : "#7fae7a").add(new THREE.CylinderGeometry(0.058, 0.058, 0.024, 20), place(x, 1.785 + h, 0.14), "#8f9aa8");
  east.add(hotspot(jars.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.35 })), "jars"));
  // 공구 걸이판
  const toolBoard = hotspot(new THREE.Group(), "tools");
  east.add(toolBoard);
  toolBoard.add(box(1.0, 0.6, 0.02, mat("#b58d5f", { surface: "wood", roughness: 0.7 }), 0.7, 1.55, 0.01), moulding(1.0, 0.6, PROFILE.bead, wood()).translateX(0.7).translateY(1.55).translateZ(0.004));
  const steelTools = new Kit();
  const grips = new Kit();
  // 망치 · 스패너 · 드라이버 · 톱
  grips.add(rod([0.36, 1.36, 0.04], [0.36, 1.68, 0.04], 0.014, 0.011), null, "#b0733c");
  steelTools.box(0.13, 0.042, 0.04, 0.355, 1.7, 0.04).box(0.03, 0.05, 0.048, 0.29, 1.7, 0.04);
  steelTools.box(0.026, 0.24, 0.01, 0.53, 1.56, 0.032).add(new THREE.TorusGeometry(0.03, 0.012, 8, 18, 4.5), place(0.53, 1.71, 0.032, [0, 0, 2.45])).add(new THREE.TorusGeometry(0.022, 0.009, 8, 18), place(0.53, 1.42, 0.032));
  grips.add(new THREE.CylinderGeometry(0.017, 0.014, 0.12, 14), place(0.69, 1.7, 0.036), "#c9402f");
  steelTools.add(rod([0.69, 1.65, 0.036], [0.69, 1.44, 0.036], 0.0055));
  const blade = new THREE.Shape([[0, 0], [0.32, 0.035], [0.32, 0.075], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)));
  steelTools.add(new THREE.ExtrudeGeometry(blade, { depth: 0.004, bevelEnabled: false }), place(0.86, 1.72, 0.028, [0, 0, -1.35]));
  grips.add(new THREE.TorusGeometry(0.038, 0.013, 8, 18), new THREE.Matrix4().makeScale(1, 0.8, 1).setPosition(0.92, 1.735, 0.032), "#b0733c");
  steelTools.add(pipe([[1.07, 1.43, 0.034], [1.055, 1.52, 0.034], [1.08, 1.6, 0.034], [1.065, 1.69, 0.034]], 0.008)).add(pipe([[1.12, 1.43, 0.034], [1.135, 1.52, 0.034], [1.11, 1.6, 0.034], [1.125, 1.69, 0.034]], 0.008));
  toolBoard.add(steelTools.mesh(mat("#a9b1b8", { metalness: 0.75, roughness: 0.32 })), grips.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.5 })));

  const oilCan = hotspot(new THREE.Group(), "oilCan");
  const canRed = mat("#d4553c", { metalness: 0.35, roughness: 0.36 });
  const canParts = new Kit();
  canParts.add(pipe([[0, 0.17, 0], [0.02, 0.22, 0], [0.09, 0.28, 0], [0.18, 0.31, 0]], 0.009));
  canParts.add(pipe([[-0.07, 0.03, 0], [-0.13, 0.05, 0], [-0.13, 0.14, 0], [-0.05, 0.15, 0]], 0.007));
  canParts.add(new THREE.CylinderGeometry(0.02, 0.024, 0.02, 16), place(0, 0.175, 0));
  oilCan.add(turned([[0, 0], [0.086, 0], [0.09, 0.008], [0.09, 0.075], [0.084, 0.088], [0.05, 0.125], [0.026, 0.15], [0.02, 0.17], [0, 0.175]], canRed, 28), canParts.mesh(brass()), hitBox(0.3, 0.35, 0.25, 0, 0.15, 0));
  oilCan.scale.setScalar(1.25);
  oilCan.position.set(-0.86, 1.775, 0.15);
  east.add(oilCan);

  const blueTex = canvasTexture(1024, 640, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#2b5a8a";
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "#9fd6ff";
    g.lineWidth = 2;
    g.strokeRect(10, 60, 30, 40);
    const row = gearRow(46, { gearL: 34, gearS: 17, gearM: 25 }, [3, 2]);
    [...row, { x: 218, r: 20 }].forEach(({ x, r }) => {
      g.beginPath();
      g.arc(x, 80, r, 0, Math.PI * 2);
      g.stroke();
    });
    // 이름은 저마다 제 톱니 바로 밑에
    g.fillStyle = "#d7efff";
    g.font = "bold 14px sans-serif";
    g.textAlign = "center";
    for (const [t, x] of [["모터", 25], ...row.map((p, i) => [p.short, p.x + [0, -2, 1][i]]), ["바늘", 220]] as [string, number][]) g.fillText(t, x, 138);
  });
  // 나무 받침에 비스듬히 세워 둔다: 눕혀 두면 정면에서 납작해 안 보이고, 뒤의 파란 나무 판과도 섞인다
  const blueprint = hotspot(new THREE.Group(), "blueprint");
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.335), mat("#ffffff", { map: blueTex, roughness: 0.8 }));
  sheet.position.set(0, 0.195, 0.0125);
  blueprint.add(sheet, box(0.6, 0.395, 0.02, mat("#ecd5a4", { surface: "wood", roughness: 0.6 }), 0, 0.1975, 0), box(0.6, 0.02, 0.05, mat("#c98f52", { surface: "wood", roughness: 0.6 }), 0, 0.01, 0.025));
  blueprint.rotation.set(-0.55, 0.08, 0);
  blueprint.position.set(-0.6, 0.944, 0.5);
  east.add(blueprint);

  const toolbox = hotspot(new THREE.Group(), "toolbox");
  const TW = 0.55, TD = 0.3, TH = 0.22;
  const red = mat("#b5342f", { metalness: 0.3, roughness: 0.36 });
  toolbox.add(box(TW, 0.02, TD, red, 0, 0.01, 0));
  toolbox.add(box(TW, TH, 0.02, red, 0, TH / 2, -TD / 2 + 0.01));
  toolbox.add(box(TW, TH, 0.02, red, 0, TH / 2, TD / 2 - 0.01));
  toolbox.add(box(0.02, TH, TD, red, -TW / 2 + 0.01, TH / 2, 0));
  toolbox.add(box(0.02, TH, TD, red, TW / 2 - 0.01, TH / 2, 0));
  const codeTex = canvasTexture(512, 192, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#1f2a22";
    g.fillRect(0, 0, 128, 48);
    g.fillStyle = "#7cf29a";
    g.font = "bold 30px monospace";
    g.textAlign = "center";
    g.fillText("--:--", 64, 35);
  });
  const codePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.055), new THREE.MeshBasicMaterial({ map: codeTex, toneMapped: false }));
  codePanel.position.set(0, TH / 2, TD / 2 + 0.0105);
  toolbox.add(box(0.17, 0.082, 0.016, darkIron(), 0, TH / 2, TD / 2 + 0.002));
  toolbox.add(codePanel);
  const tbLid = new THREE.Group();
  tbLid.position.set(0, TH, -TD / 2);
  tbLid.add(box(TW + 0.02, 0.045, TD + 0.02, mat("#c63d36", { metalness: 0.3, roughness: 0.34 }), 0, 0.0225, TD / 2, 0.012));
  const fittings = new Kit();
  fittings.add(pipe([[-0.12, 0.04, TD / 2], [-0.115, 0.085, TD / 2], [-0.06, 0.1, TD / 2], [0.06, 0.1, TD / 2], [0.115, 0.085, TD / 2], [0.12, 0.04, TD / 2]], 0.011));
  for (const x of [-0.19, 0.19]) fittings.box(0.045, 0.06, 0.012, x, -0.005, TD + 0.012);
  tbLid.add(fittings.mesh(mat("#c3c8cc", { metalness: 0.8, roughness: 0.3 })));
  toolbox.add(tbLid);
  const smallGear = gearMesh(0.09, brass(), 0.03);
  smallGear.rotation.x = -0.75;
  smallGear.position.set(0, 0.2, 0); // 공구 위에 비스듬히 얹혀 있어 앞에서도 보인다
  toolbox.add(box(TW - 0.06, 0.12, TD - 0.06, mat("#777e86", { surface: "iron", metalness: 0.6 }), 0, 0.07, 0));
  toolbox.add(smallGear, hitBox(TW + 0.06, 0.4, TD + 0.06, 0, 0.17, 0));
  toolbox.position.set(0.55, 0.941, 0.42);
  east.add(toolbox);

  const workLamp = hotspot(new THREE.Group(), "lamp");
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.5, 6), mat("#222"));
  cord.position.y = 0.75;
  const lampShade = turned([[0.2, -0.07], [0.203, -0.062], [0.19, -0.045], [0.13, 0.0], [0.07, 0.035], [0.04, 0.06], [0.035, 0.1], [0.02, 0.115], [0, 0.118]], mat("#3f7a63", { roughness: 0.3, side: THREE.DoubleSide }), 40);
  const inside = turned([[0.196, -0.066], [0.186, -0.047], [0.127, -0.004], [0.07, 0.028], [0, 0.03]], new THREE.MeshBasicMaterial({ color: "#ffeec2", side: THREE.DoubleSide }), 32);
  inside.castShadow = false;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 12), new THREE.MeshBasicMaterial({ color: "#fff6d8", toneMapped: false }));
  bulb.position.y = -0.045;
  const lampGlow = halo("#ffd894", 1.1, 0.42);
  lampGlow.position.y = -0.06;
  workLamp.add(cord, lampShade, inside, bulb, lampGlow);
  const benchLight = new THREE.PointLight("#ffe0a8", 4, 3.2, 1.5);
  benchLight.position.y = -0.15;
  workLamp.add(benchLight);
  workLamp.position.set(0, HEIGHT - 1.6, 0.7);
  east.add(workLamp);

  // 바닥에서 천장으로 올라가는 기다란 관
  const pipes = hotspot(new THREE.Group(), "pipes");
  const PX = [-2.62, -2.36];
  const copper = new Kit();
  copper.add(rod([PX[0], 0.03, 0.1], [PX[0], HEIGHT, 0.1], 0.05, 0.05, 18)).add(rod([PX[1], 0.03, 0.1], [PX[1], 1.95, 0.1], 0.05, 0.05, 18));
  copper.add(pipe([[PX[1], 1.94, 0.1], [PX[1], 2.06, 0.1], [PX[1] - 0.05, 2.15, 0.1], [PX[1] - 0.14, 2.18, 0.1], [PX[0], 2.18, 0.1]], 0.05, 24, 18));
  const joints = new Kit();
  const joint = (x: number, y: number) => joints.add(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 20), place(x, y, 0.1));
  for (const y of [0.06, 1.2, 2.06, 2.3]) joint(PX[0], y);
  for (const y of [0.06, 1.2, 1.9]) joint(PX[1], y);
  joints.box(0.52, 0.045, 0.02, -2.49, 0.66, 0.155).box(0.03, 0.045, 0.13, -2.74, 0.66, 0.09).box(0.03, 0.045, 0.13, -2.24, 0.66, 0.09);
  pipes.add(copper.mesh(mat("#d99264", { metalness: 0.7, roughness: 0.34 })), joints.mesh(mat("#c3c8cc", { metalness: 0.75, roughness: 0.35 })), hitBox(0.46, 2.4, 0.2, -2.49, 1.2, 0.1));
  east.add(pipes);
  // 이음매에서 새는 하얀 김
  const puffTex = canvasTexture(64, 64, (g) => {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [t, a] of [[0, 0.8], [0.5, 0.4], [1, 0]]) f.addColorStop(t, `rgba(255,255,255,${a})`);
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  });
  const puffs = [0, 1, 2].map((i) => {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false }));
    p.position.set(PX[1] + 0.1, 2.0, 0.17);
    p.raycast = () => {};
    pipes.add(p);
    return { p, at: i / 3 };
  });

  // 창가의 나무통과 화분
  const barrel = hotspot(new THREE.Group(), "barrel");
  barrel.add(turned([[0, 0], [0.19, 0], [0.225, 0.14], [0.238, 0.3], [0.225, 0.46], [0.195, 0.6], [0.18, 0.6], [0.178, 0.58], [0, 0.58]], mat("#b9824c", { surface: "wood", roughness: 0.6 }), 32));
  const hoops = new Kit();
  for (const [y, r] of [[0.1, 0.217], [0.49, 0.222]]) hoops.add(new THREE.CylinderGeometry(r, r, 0.045, 32, 1, true), place(0, y, 0));
  const planter = pot(0.13, 0.19, "#d8694a");
  planter.position.y = 0.58;
  const fern = fronds({ count: 13, len: 0.36, width: 0.075, seed: 4, spread: 0.85 });
  fern.position.y = 0.75;
  barrel.add(hoops.mesh(iron()), planter, fern, hitBox(0.5, 1.0, 0.5, 0, 0.5, 0));
  barrel.position.set(2.32, 0, 0.5);
  east.add(barrel);

  /* ── 서쪽: 녹슨 톱니·추 ── */
  const west = walls.west;
  const weights = hotspot(new THREE.Group(), "weights");
  const weightObjs = [-1.9, -1.4].map((x, i) => {
    const g = new THREE.Group();
    const chainLen = 1.6 + i * 0.7;
    const chain = makeChain(chainLen, brass(), 0.021);
    const w = turned([[0, 0], [0.1, 0], [0.112, 0.012], [0.112, 0.05], [0.104, 0.062], [0.104, 0.44], [0.112, 0.452], [0.112, 0.49], [0.09, 0.505], [0.03, 0.52], [0.016, 0.55], [0, 0.55]], darkIron(), 32);
    w.position.y = -chainLen - 0.54;
    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.009, 8, 32), brass());
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = -chainLen - 0.075;
    const ringLow = ringTop.clone();
    ringLow.position.y = -chainLen - 0.51;
    g.add(ringTop, ringLow);
    g.add(chain, w);
    g.position.set(x, HEIGHT - 0.3, 0.3);
    weights.add(g);
    return g;
  });
  weights.add(hitBox(0.9, 2.6, 0.4, -1.65, 1.8, 0.3));
  west.add(weights);

  const rusty = hotspot(new THREE.Group(), "rustyGear");
  const boards = new Kit();
  for (let i = 0; i < 5; i++) boards.box(0.276, 1.4, 0.05, -0.56 + i * 0.28, 0, 0.025);
  const boardMesh = boards.mesh(darkWood());
  const frame = moulding(1.32, 1.32, PROFILE.plain, darkIron(), false, 1.1);
  frame.position.z = 0.04;
  rusty.add(boardMesh, frame, rivets([-0.69, 0.69].flatMap((x) => [-0.69, 0, 0.69].map((y) => [x, y, 0.075] as [number, number, number])), 0.016, iron()));
  const axleW = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 20), iron());
  axleW.rotation.x = Math.PI / 2;
  axleW.position.z = 0.1;
  const rustMat = mat("#a8582f", { surface: "stone", metalness: 0.2, roughness: 0.95 });
  const bigGear = gearMesh(0.55, rustMat, 0.07);
  bigGear.position.z = 0.07;
  rusty.add(axleW, bigGear, hitBox(1.4, 1.4, 0.3, 0, 0, 0.1));
  rusty.position.set(0.9, 1.8, 0);
  west.add(rusty);
  const rustLight = new THREE.PointLight("#ffcf8a", 1.2, 3, 1.5);
  rustLight.position.set(0.9, 2.2, 1.2);
  west.add(rustLight);

  const noteTex = canvasTexture(400, 320, (g) => {
    g.scale(2, 2);
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 200, 160);
    g.strokeStyle = "#555";
    g.lineWidth = 3;
    [40, 70, 100, 125].forEach((y, i) => {
      g.beginPath();
      g.moveTo(20, y);
      g.lineTo(180 - i * 20, y);
      g.stroke();
    });
  });
  const note = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.37), mat("#ffffff", { map: noteTex, roughness: 0.85 })), "note");
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8), mat("#d4453a", { roughness: 0.3 }));
  pin.position.set(0, 0.16, 0.008);
  note.add(pin);
  note.rotation.z = 0.06;
  note.position.set(-0.4, 1.6, 0.012);
  west.add(note);

  // 창 밑 선반의 비둘기 둥지
  const nest = hotspot(new THREE.Group(), "pigeon");
  const ledge = new Kit();
  ledge.box(1.06, 0.045, 0.42, 0, -0.0225, 0.21);
  for (const x of [-0.36, 0.36]) ledge.box(0.045, 0.2, 0.04, x, -0.14, 0.02).add(rod([x, -0.22, 0.03], [x, -0.05, 0.32], 0.016, 0.016, 8));
  nest.add(ledge.mesh(wood()));
  const twigs = new Kit();
  const trnd = seeded(8);
  twigs.add(new THREE.TorusGeometry(0.135, 0.042, 8, 24), place(0, 0.045, 0.16, [Math.PI / 2, 0, 0]), "#96682c").add(new THREE.CylinderGeometry(0.14, 0.12, 0.03, 20), place(0, 0.02, 0.16), "#6e4a1e");
  for (let i = 0; i < 46; i++) {
    const a = trnd() * 6.283, r = 0.13 + trnd() * 0.05, y = 0.02 + trnd() * 0.07;
    const lean = a + Math.PI / 2 + (trnd() - 0.5) * 0.9, l = 0.05 + trnd() * 0.05;
    const c = [Math.cos(a) * r, y, 0.16 + Math.sin(a) * r];
    twigs.add(rod([c[0] - Math.cos(lean) * l, y - 0.012, c[2] - Math.sin(lean) * l], [c[0] + Math.cos(lean) * l, y + 0.012, c[2] + Math.sin(lean) * l], 0.0045, 0.0035, 5), null, ["#c79a50", "#8f6428", "#b08040", "#74501e"][i % 4]);
  }
  const home = new THREE.Group(); // 둥지와 비둘기 (선반 위에 1.35배로)
  home.scale.setScalar(1.35);
  nest.add(home);
  home.add(twigs.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.9 })));
  // 비둘기: 부리는 +x 를 본다. 머리는 따로 움직인다
  const feather = mat("#ffffff", { vertexColors: true, surface: "cloth", roughness: 0.85 });
  const bodyKit = new Kit();
  bodyKit.add(ballG(), blob(0, 0.13, 0, 0.125, 0.082, 0.078, [0, 0, 0.22]), "#8ea8ca").add(ballG(), blob(0.08, 0.18, 0, 0.055, 0.075, 0.05, [0, 0, -0.35]), "#58a890").add(ballG(), blob(-0.15, 0.1, 0, 0.09, 0.016, 0.036, [0, 0, 0.18]), "#546c92");
  for (const q of [-1, 1]) bodyKit.add(ballG(), blob(-0.03, 0.135, q * 0.062, 0.11, 0.05, 0.022, [0, q * 0.12, 0.2]), "#6f89ae").add(ballG(), blob(-0.1, 0.12, q * 0.066, 0.05, 0.018, 0.018, [0, q * 0.2, 0.2]), "#34486c");
  const headKit = new Kit();
  headKit.add(ballG(), blob(0, 0.03, 0, 0.05, 0.047, 0.045), "#8ea8ca").add(new THREE.ConeGeometry(0.013, 0.045, 12), place(0.062, 0.022, 0, [0, 0, -Math.PI / 2 - 0.1]), "#f0a03a").add(ballG(), blob(0.042, 0.03, 0, 0.012, 0.012, 0.014), "#f6f2ea");
  for (const q of [-1, 1]) headKit.add(ballG(), blob(0.022, 0.043, q * 0.038, 0.0095, 0.0095, 0.006), "#241a14").add(ballG(), blob(0.025, 0.047, q * 0.043, 0.003, 0.003, 0.003), "#ffffff");
  const bird = new THREE.Group();
  const birdHead = new THREE.Group();
  birdHead.position.set(0.105, 0.225, 0);
  birdHead.add(headKit.mesh(feather));
  bird.add(bodyKit.mesh(feather), birdHead);
  bird.position.set(-0.03, 0.03, 0.14);
  bird.rotation.y = -0.45;
  bird.scale.setScalar(1.15);
  const chicks = [[0.09, 0.105, 0.22, -0.7], [-0.115, 0.1, 0.225, -1.9]].map(([x, y, z, r]) => {
    const k = new Kit();
    k.add(ballG(), blob(0, 0, 0, 0.034, 0.033, 0.034), "#f8db72").add(new THREE.ConeGeometry(0.009, 0.026, 10), place(0.038, -0.002, 0, [0, 0, -Math.PI / 2]), "#f09a34");
    for (const q of [-1, 1]) k.add(ballG(), blob(0.02, 0.012, q * 0.022, 0.006, 0.006, 0.005), "#241a14");
    const m = k.mesh(feather);
    m.position.set(x, y, z);
    m.rotation.y = r;
    home.add(m);
    return m;
  });
  home.add(bird);
  nest.add(hitBox(0.7, 0.52, 0.42, 0, 0.22, 0.2));
  nest.position.set(WR.x, 1.27, 0);
  west.add(nest);

  // 나무 상자 두 개
  const crates = hotspot(new THREE.Group(), "crates");
  const crateKit = new Kit();
  addCrate(crateKit, 0.62, 0.5, 0.5, 0, 0, 0, 0.14, "#d6a064", "#a8743f");
  addCrate(crateKit, 0.42, 0.34, 0.36, 0.02, 0.505, -0.02, -0.25, "#e2b47c", "#b5834c");
  crates.add(crateKit.mesh(mat("#ffffff", { surface: "wood", vertexColors: true, roughness: 0.6 })));
  crates.position.set(-2.52, 0, 0.42);
  west.add(crates);

  // 비둘기 콩 자루
  const beans = hotspot(new THREE.Group(), "beans");
  const burlap = turned([[0, 0], [0.17, 0], [0.225, 0.05], [0.235, 0.16], [0.205, 0.32], [0.175, 0.4], [0.205, 0.45], [0.2, 0.465], [0.17, 0.44], [0.16, 0.4], [0, 0.4]], mat("#b8894e", { surface: "cloth", roughness: 1 }), 30);
  burlap.scale.z = 0.88;
  const beanKit = new Kit();
  const brnd = seeded(3);
  const bean = () => new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4, r = Math.sqrt((i + 0.5) / 60) * 0.155;
    beanKit.add(bean(), blob(Math.cos(a) * r, 0.425 + (0.155 - r) * 0.28 + brnd() * 0.008, Math.sin(a) * r * 0.88, 0.021, 0.016, 0.017, [0, brnd() * 3, 0]), ["#6fae3a", "#8cc04a", "#e0b43c"][i % 3]);
  }
  for (const [x, z] of [[-0.27, 0.12], [-0.24, 0.2], [-0.31, 0.2], [0.05, 0.28]]) beanKit.add(bean(), blob(x, 0.014, z, 0.021, 0.014, 0.017), "#8cc04a");
  beans.add(burlap, beanKit.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.55 })), hitBox(0.46, 0.5, 0.42, 0, 0.25, 0));
  beans.position.set(2.42, 0, 0.5);
  west.add(beans);

  // 태엽 오리
  const duck = hotspot(new THREE.Group(), "duck");
  const duckBody = new THREE.Group();
  const dk = new Kit();
  const YOLK = "#ffc82e";
  dk.add(ballG(), blob(0, 0.13, 0, 0.145, 0.095, 0.1, [0, 0, 0.08]), YOLK).add(ballG(), blob(-0.13, 0.17, 0, 0.06, 0.035, 0.05, [0, 0, -0.7]), YOLK).add(ballG(), blob(0.09, 0.265, 0, 0.078, 0.074, 0.072), YOLK).add(ballG(), blob(0.07, 0.2, 0, 0.055, 0.06, 0.055), YOLK);
  dk.add(ballG(), blob(0.172, 0.25, 0, 0.045, 0.014, 0.036), "#f0903a").add(ballG(), blob(0.166, 0.238, 0, 0.034, 0.01, 0.028), "#dd7a28");
  for (const q of [-1, 1]) {
    dk.add(ballG(), blob(-0.03, 0.145, q * 0.09, 0.085, 0.052, 0.022, [0, q * 0.12, 0.1]), "#f2ae1c");
    dk.add(ballG(), blob(0.138, 0.29, q * 0.044, 0.012, 0.014, 0.009), "#241a14").add(ballG(), blob(0.143, 0.295, q * 0.049, 0.004, 0.004, 0.004), "#ffffff");
    dk.box(0.1, 0.02, 0.06, 0.03, 0.01, q * 0.055, "#f0903a").add(rod([0.01, 0.01, q * 0.05], [0.0, 0.07, q * 0.045], 0.013, 0.013, 8), null, "#f0903a");
  }
  duckBody.add(dk.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.38 })));
  const windup = new THREE.Group();
  const wk = new Kit();
  wk.add(rod([0, 0, 0], [0, 0.075, 0], 0.008, 0.008, 10));
  for (const q of [-1, 1]) wk.add(new THREE.TorusGeometry(0.028, 0.009, 8, 20), place(q * 0.032, 0.095, 0));
  windup.add(wk.mesh(mat("#d2482f", { metalness: 0.3, roughness: 0.35 })));
  windup.scale.setScalar(1.45);
  windup.position.set(-0.05, 0.21, 0);
  duckBody.add(windup);
  duck.add(duckBody, hitBox(0.4, 0.38, 0.26, 0.01, 0.19, 0));
  duck.position.set(-0.45, 0, 0.62);
  duck.rotation.y = -0.35;
  duck.scale.setScalar(1.25);
  west.add(duck);

  /* ── 남쪽: 철문·기억 상자 ── */
  const south = walls.south;
  const DW = 1.4, DH = 2.5;
  // 아치형 문 구멍이 뚫린 벽
  const sShape = new THREE.Shape();
  sShape.moveTo(-HALF, 0);
  sShape.lineTo(-DW / 2, 0);
  sShape.lineTo(-DW / 2, DH - DW / 2);
  sShape.absarc(0, DH - DW / 2, DW / 2, Math.PI, 0, true);
  sShape.lineTo(DW / 2, 0);
  sShape.lineTo(HALF, 0);
  sShape.lineTo(HALF, HEIGHT);
  sShape.lineTo(-HALF, HEIGHT);
  sShape.lineTo(-HALF, 0);
  const southWall = new THREE.Mesh(new THREE.ShapeGeometry(sShape, 32), brick);
  southWall.receiveShadow = true;
  south.add(southWall);
  const arch = stoneArch(DW / 2, DH - DW / 2, 0.19, 0.22, "#b3a48f", 11);
  arch.position.z = 0.03;
  south.add(arch);
  // 문 밖: 새벽 하늘과 정원
  const dawnTex = canvasTexture(768, 640, (g) => {
    const s = g.createLinearGradient(0, 0, 0, 640);
    for (const [t, c] of [[0, "#7fa6d8"], [0.4, "#f3c9b0"], [0.62, "#ffe0ae"], [1, "#fff0cc"]] as [number, string][]) s.addColorStop(t, c);
    g.fillStyle = s;
    g.fillRect(0, 0, 768, 640);
    const f = g.createRadialGradient(460, 330, 20, 460, 330, 260);
    f.addColorStop(0, "rgba(255,250,220,1)");
    f.addColorStop(0.2, "rgba(255,240,190,0.7)");
    f.addColorStop(1, "rgba(255,230,170,0)");
    g.fillStyle = f;
    g.fillRect(0, 0, 768, 640);
    paintClouds(g, 768, 60, 260, 4, 6, 0.9);
    paintHills(g, 768, 640, 420, 26, 4, "#c9a9a4", "#b7b08e");
    paintTrees(g, 768, 468, 60, 18, 5, ["#6f8a58", "#88a266", "#a7bb78"]);
    paintHills(g, 768, 640, 474, 14, 9, "#94b468", "#6f9a4e");
  });
  const dawn = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: dawnTex, toneMapped: false }));
  dawn.position.set(0, 1.5, -3);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: "#7aa554", toneMapped: false }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.6, -1.6);
  const outside = new THREE.Group();
  outside.add(dawn, lawn);
  outside.traverse((o) => (o.userData.noPick = true));
  south.add(outside);
  const dawnLight = new THREE.PointLight("#ffd0a0", 0, 7, 1.2);
  dawnLight.position.set(0, 1.5, 0.8);
  south.add(dawnLight);

  const archShape = new THREE.Shape();
  archShape.moveTo(0, 0);
  archShape.lineTo(DW, 0);
  archShape.lineTo(DW, DH - DW / 2);
  archShape.absarc(DW / 2, DH - DW / 2, DW / 2, 0, Math.PI, false);
  archShape.lineTo(0, 0);
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape, { depth: 0.08, bevelEnabled: false, curveSegments: 24 }), iron());
  slab.castShadow = true;
  doorHinge.add(slab);
  const bandKit = new Kit();
  const doorNails: [number, number, number][] = [];
  for (const y of [0.42, 1.08, 2.02]) {
    bandKit.box(DW - 0.02, 0.085, 0.024, DW / 2, y, 0.09);
    for (let i = 0; i < 7; i++) doorNails.push([0.09 + (i * (DW - 0.18)) / 6, y, 0.104]);
  }
  // 문 둘레를 따라 박은 띠와 못
  const edge: [number, number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI;
    edge.push([DW / 2 + Math.cos(a) * (DW / 2 - 0.05), DH - DW / 2 + Math.sin(a) * (DW / 2 - 0.05), 0.082]);
    if (i % 3 === 1) doorNails.push([DW / 2 + Math.cos(a) * (DW / 2 - 0.05), DH - DW / 2 + Math.sin(a) * (DW / 2 - 0.05), 0.094]);
  }
  bandKit.add(pipe([[DW - 0.05, 0.03, 0.082], [DW - 0.05, 1, 0.082], ...edge, [0.05, 1, 0.082], [0.05, 0.03, 0.082]], 0.016, 120, 8));
  // 고리 손잡이
  bandKit.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), place(DW - 0.2, 0.84, 0.09, [Math.PI / 2, 0, 0]));
  doorHinge.add(bandKit.mesh(darkIron()), rivets(doorNails, 0.02, mat("#a9adb6", { metalness: 0.75, roughness: 0.35 })));
  const pull = new Kit();
  pull.add(new THREE.TorusGeometry(0.068, 0.012, 10, 28), place(DW - 0.2, 0.775, 0.112)).add(new THREE.SphereGeometry(0.024, 14, 10), place(DW - 0.2, 0.843, 0.105));
  doorHinge.add(pull.mesh(brass()));
  // 문의 작은 시계
  const mini = new THREE.Group();
  const miniTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#f3ead2";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#3a2a14";
    for (let i = 0; i < 12; i++) {
      g.save();
      g.translate(128, 128);
      g.rotate((i / 12) * Math.PI * 2);
      g.fillRect(-3, -118, i % 3 ? 6 : 9, i % 3 ? 16 : 26);
      g.restore();
    }
  });
  const miniFace = new THREE.Mesh(new THREE.CircleGeometry(0.17, 40), mat("#ffffff", { map: miniTex, roughness: 0.5 }));
  const miniRim = turned([[0.162, 0.0], [0.166, 0.016], [0.185, 0.026], [0.205, 0.016], [0.21, -0.02]], brass(), 44);
  miniRim.rotation.x = Math.PI / 2;
  const miniHour = new THREE.Group();
  miniHour.add(box(0.025, 0.09, 0.01, handMat, 0, 0.04, 0.005));
  const miniMin = new THREE.Group();
  miniMin.add(box(0.016, 0.13, 0.01, handMat, 0, 0.06, 0.01));
  mini.add(miniFace, miniRim, miniHour, miniMin);
  mini.position.set(DW / 2, 1.55, 0.104);
  const statusLamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 18, 12), new THREE.MeshBasicMaterial({ color: "#c0533a" }));
  statusLamp.position.set(DW - 0.2, 1.24, 0.1);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 8, 24), brass());
  bezel.position.set(DW - 0.2, 1.24, 0.09);
  doorHinge.add(bezel);
  doorHinge.add(mini, statusLamp);
  door.add(doorHinge);
  south.add(door);

  const cabinet = hotspot(new THREE.Group(), "cabinet");
  const CW = 0.9, CH = 1.5, CD = 0.45;
  cabinet.add(box(CW, CH, 0.03, darkWood(), 0, CH / 2, 0.015));
  cabinet.add(box(0.03, CH, CD, wood(), -CW / 2 + 0.015, CH / 2, CD / 2));
  cabinet.add(box(0.03, CH, CD, wood(), CW / 2 - 0.015, CH / 2, CD / 2));
  cabinet.add(box(CW, 0.03, CD, wood(), 0, CH - 0.015, CD / 2));
  cabinet.add(box(CW, 0.03, CD, wood(), 0, 0.015, CD / 2));
  cabinet.add(box(CW - 0.06, 0.02, CD - 0.04, wood(), 0, 0.75, CD / 2));
  const midGear = gearMesh(0.13, brass(), 0.03);
  midGear.rotation.x = -0.3; // 칸막이에 세워 두어 톱니 모양이 보인다
  midGear.position.set(-0.08, 0.885, CD / 2 - 0.06);
  cabinet.add(midGear);
  const cabDoor = new THREE.Group();
  cabDoor.position.set(CW / 2, 0, CD); // 오른쪽에 경첩 (왼쪽으로 열면 동쪽 창가를 가린다)
  const MID = -CW / 2;
  const cabWood = mat("#8f633f", { surface: "wood", roughness: 0.46 });
  const crown = new Kit();
  crown.box(CW + 0.1, 0.05, CD + 0.08, 0, CH + 0.02, CD / 2 + 0.02).box(CW + 0.05, 0.03, CD + 0.05, 0, CH - 0.015, CD / 2 + 0.012);
  cabinet.add(crown.mesh(wood()));
  cabDoor.add(box(CW, CH - 0.03, 0.03, cabWood, MID, CH / 2 - 0.015, 0));
  cabDoor.add(moulding(CW - 0.18, 0.5, PROFILE.bead, cabWood, false, 1.2).translateX(MID).translateY(0.36).translateZ(0.014));
  cabDoor.add(moulding(CW - 0.14, 0.56, PROFILE.bead, cabWood, false, 1.2).translateX(MID).translateY(1.06).translateZ(0.014));
  const cabKnob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), brass());
  cabKnob.position.set(-CW + 0.045, 0.76, 0.035);
  cabDoor.add(cabKnob);
  // 그림 네 칸 자물쇠
  MEMORY_SYMBOLS.slice(0, 4).forEach((_, i) => {
    const tileTex = canvasTexture(192, 240, (g) => {
      g.scale(3, 3);
      g.fillStyle = "#efe3c6";
      g.fillRect(0, 0, 64, 80);
      g.fillStyle = "#3b2a1a";
      g.font = "44px serif";
      g.textAlign = "center";
      g.fillText("?", 32, 56);
    });
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.17), mat("#ffffff", { map: tileTex, roughness: 0.6 }));
    tile.position.set(MID - 0.255 + i * 0.17, 1.12, 0.023);
    cabDoor.add(box(0.15, 0.19, 0.016, brass(), tile.position.x, 1.12, 0.0145), tile);
  });
  const plaqueTex = canvasTexture(768, 192, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f0cf86";
    g.fillRect(0, 0, 256, 64);
    g.strokeStyle = "#a87b35";
    g.lineWidth = 3;
    g.strokeRect(4, 4, 248, 56);
    g.fillStyle = "#2a1a10";
    g.font = "bold 30px sans-serif";
    g.textAlign = "center";
    g.fillText("지나온 길", 128, 43);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), mat("#ffffff", { map: plaqueTex, metalness: 0.15, roughness: 0.42 }));
  plaque.position.set(MID, 0.92, 0.0225);
  cabDoor.add(box(0.42, 0.115, 0.012, brass(), MID, 0.92, 0.0155));
  cabDoor.add(plaque);
  cabinet.add(cabDoor);
  const cabLight = new THREE.PointLight("#ffd27a", 0, 1.6, 1.5);
  cabLight.position.set(0, 1.2, CD + 0.3);
  cabinet.add(cabLight, hitBox(CW + 0.05, CH, CD + 0.1, 0, CH / 2, CD / 2));
  cabinet.position.set(-2.0, 0, 0.05); // 벽 아래 나무 판에 파묻히지 않게
  south.add(cabinet);
  const southFill = new THREE.PointLight("#ffcf8a", 1.4, 3.5, 1.5);
  southFill.position.set(-1.6, 2.0, 1.4);
  south.add(southFill);

  const rope = hotspot(new THREE.Group(), "bellRope");
  const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.45, 12), mat("#c99c5e", { surface: "rope", roughness: 1 }));
  ropeMesh.position.y = 1.1 + 1.45 / 2;
  // 밧줄이 매달린 종과 벽에서 뻗은 나무 팔
  const arm = new Kit();
  arm.box(0.11, 0.12, 0.86, 0, 3.0, -0.18).add(rod([0, 2.55, -0.58], [0, 2.95, -0.12], 0.032, 0.032, 10)).box(0.16, 0.62, 0.05, 0, 2.78, -0.575);
  const hand = new THREE.Group();
  hand.position.y = 2.95;
  const handBell = turned([[0.215, -0.4], [0.218, -0.388], [0.198, -0.36], [0.16, -0.29], [0.128, -0.2], [0.112, -0.12], [0.098, -0.07], [0.07, -0.035], [0.028, -0.02], [0, -0.018]], mat("#e0ab4c", { metalness: 0.75, roughness: 0.3, side: THREE.DoubleSide }), 36);
  const handTrim = new Kit();
  handTrim.add(new THREE.TorusGeometry(0.2, 0.006, 8, 40), place(0, -0.355, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.118, 0.006, 8, 36), place(0, -0.14, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.03, 0.009, 8, 18), place(0, 0.005, 0)).add(new THREE.SphereGeometry(0.036, 14, 10), place(0, -0.4, 0));
  hand.add(handBell, handTrim.mesh(darkIron()));
  rope.add(arm.mesh(wood()), hand, hitBox(0.5, 0.55, 0.45, 0, 2.75, 0));
  const tasselKit = new Kit();
  tasselKit.add(new THREE.SphereGeometry(0.045, 18, 12), place(0, 1.12, 0));
  tasselKit.add(new THREE.CylinderGeometry(0.033, 0.033, 0.022, 18), place(0, 1.075, 0));
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / 22);
    tasselKit.add(rod([Math.cos(a) * d * 0.024, 1.07, Math.sin(a) * d * 0.024], [Math.cos(a) * d * 0.048, 0.93 - (i % 3) * 0.006, Math.sin(a) * d * 0.048], 0.0068, 0.0062, 6));
  }
  const tassel = tasselKit.mesh(mat("#d4553c", { surface: "cloth", roughness: 0.9 }));
  rope.add(ropeMesh, tassel, hitBox(0.2, 1.9, 0.2, 0, 1.85, 0));
  rope.position.set(1.55, -0.06, 0.6);
  south.add(rope);

  // 폭신한 의자
  const chair = hotspot(new THREE.Group(), "chair");
  const honey = mat("#d9992a", { surface: "cloth", roughness: 0.9 });
  const seat = new Kit();
  seat.box(0.72, 0.2, 0.6, 0, 0.22, 0.02);
  const puffBox = (w: number, h: number, d: number, x: number, y: number, z: number, r: number, rx = 0) => {
    const m = box(w, h, d, honey, x, y, z, r);
    m.rotation.x = rx;
    chair.add(m);
  };
  puffBox(0.5, 0.15, 0.52, 0, 0.385, 0.06, 0.05);
  puffBox(0.66, 0.66, 0.17, 0, 0.66, -0.24, 0.07, -0.12);
  for (const x of [-0.33, 0.33]) {
    puffBox(0.16, 0.34, 0.6, x, 0.4, 0.03, 0.05);
    seat.add(new THREE.CylinderGeometry(0.088, 0.088, 0.6, 20), place(x, 0.57, 0.035, [Math.PI / 2, 0, 0]));
  }
  seat.add(new THREE.CylinderGeometry(0.095, 0.095, 0.66, 22), place(0, 0.98, -0.285, [0, 0, Math.PI / 2]));
  const legs = new Kit();
  for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.26]) legs.add(rod([x, 0, z], [x, 0.13, z], 0.022, 0.032, 12));
  for (const x of [-0.33, 0.33]) legs.add(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 20), place(x, 0.57, 0.338, [Math.PI / 2, 0, 0]));
  const cushion = box(0.34, 0.34, 0.12, mat("#5f8fc4", { surface: "cloth", roughness: 0.9 }), -0.06, 0.6, -0.06, 0.05);
  cushion.rotation.set(-0.3, 0.12, 0.2);
  chair.add(seat.mesh(honey), legs.mesh(wood()), cushion, hitBox(0.84, 1.05, 0.68, 0, 0.53, 0));
  chair.scale.setScalar(0.9);
  chair.position.set(2.42, 0, 0.42);
  chair.rotation.y = -0.22;
  south.add(chair);

  /* ── 상태 반영 ── */
  let running = false;
  let runSince = 0;
  let now = 0;
  const handAngles = (h: number, m: number) => ({ hour: -((h % 12) / 12 + m / 720) * Math.PI * 2, min: -(m / 60) * Math.PI * 2 });
  const stopped = handAngles(STOPPED.h, STOPPED.m);

  return {
    scene,
    light: { fill: 1.25, exposure: 1.2 },
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [motor, benchTop, cabinet, weightObjs[0], weightObjs[1], stairs, barrel, crates, beans, duck, chair] },
    closeups: {
      gears: { scene: "north", eye: v(-0.9, 1.25, -1.9), look: v(-0.9, 0.75, -3.5), hotspots: ["peg", "motor", "output"] },
      clock: { scene: "north", eye: v(0, 2.2, -0.9), look: v(0, 2.3, -3.5), hotspots: ["clockFace"] },
      bench: { scene: "east", eye: v(1.5, 1.95, 0.15), look: v(3.3, 1.2, 0.15), hotspots: ["toolbox", "blueprint", "oilCan"] },
      rusty: { scene: "west", eye: v(-1.4, 1.8, -0.9), look: v(-3.5, 1.8, -0.9), hotspots: ["rustyGear", "note"] },
      cabinet: { scene: "south", eye: v(2.25, 1.35, 1.5), look: v(1.88, 0.98, 3.5), hotspots: ["cabinet"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const placed = s.inputs.pegs ?? [];
      pegs.forEach((p, i) => {
        p.gear.visible = !!placed[i];
        p.outline.visible = !placed[i];
      });
      const wasRunning = running;
      running = !!f.clockRunning;
      if (running && !wasRunning) runSince = now;
      // 바늘: 멈춘 시간 → 딱 12시 (앞으로 돌아간다)
      const target = running ? { hour: -Math.PI * 2, min: -Math.PI * 2 * 3 } : stopped;
      animate(hourHand, { rotation: e(0, 0, target.hour) });
      animate(minuteHand, { rotation: e(0, 0, target.min) });
      miniHour.rotation.z = running ? 0 : stopped.hour;
      miniMin.rotation.z = running ? 0 : stopped.min;
      faceMat.emissiveIntensity = running ? 0.9 : 0.25;
      faceLight.intensity = running ? 3 : 0;
      (motorLamp.material as THREE.MeshBasicMaterial).color.set(running ? "#7cf29a" : "#c0533a");
      (statusLamp.material as THREE.MeshBasicMaterial).color.set(running ? "#7cf29a" : "#c0533a");

      animate(tbLid, { rotation: e(f.toolboxOpen ? -1.8 : 0, 0, 0) });
      smallGear.visible = !!f.toolboxOpen && !f.smallTaken;

      oilCan.visible = !f.oilTaken;
      tint(rustMat, f.rustFreed ? "#dcae5a" : "#a8582f");
      rustMat.metalness = f.rustFreed ? 0.8 : 0.3;
      rustMat.roughness = f.rustFreed ? 0.35 : 0.95;
      bigGear.visible = !f.bigTaken;

      animate(cabDoor, { rotation: e(0, f.cabinetOpen ? 2.15 : 0, 0) });
      midGear.visible = !!f.cabinetOpen && !f.midTaken;
      cabLight.intensity = midGear.visible ? 1.2 : 0;

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.6 : 0, 0) });
      dawnLight.intensity = f.doorOpen ? 6 : 0;
    },
    tick(t) {
      now = t;
      const still = settings().reduceMotion;
      // 밧줄을 당기면 종이, 태엽을 감으면 오리가 잠깐 움직인다
      const rung = Math.max(0, 1 - (t - played.bell) / 2.6);
      hand.rotation.z = still ? 0 : Math.sin((t - played.bell) * 8) * 0.3 * rung * rung;
      const walk = still ? 0 : Math.max(0, 1 - (t - played.duck) / 1.8);
      duckBody.rotation.x = Math.sin((t - played.duck) * 13) * 0.17 * Math.min(1, walk * 3);
      duckBody.position.y = Math.abs(Math.sin((t - played.duck) * 13)) * 0.018 * Math.min(1, walk * 3);
      windup.rotation.y = walk * walk * 14;
      if (!still) {
        // 비둘기는 가끔 고개를 갸웃하고, 아기 비둘기는 까딱까딱
        birdHead.rotation.set(0.32 * Math.max(0, Math.sin(t * 0.9) - 0.6) * 2.5, 0.5 * Math.sin(Math.floor(t * 0.7) * 2.1), 0);
        chicks.forEach((c, i) => (c.position.y = 0.1 + Math.max(0, Math.sin(t * 2.2 + i * 2)) * 0.014));
        for (const { p, at } of puffs) {
          const k = (t * 0.3 + at) % 1;
          p.position.set(PX[1] + 0.09 + k * 0.05, 1.98 + k * 0.4, 0.17);
          p.scale.setScalar(0.08 + k * 0.2);
          p.material.opacity = Math.sin(k * Math.PI) * 0.4;
        }
      }
      if (running) {
        for (const { mesh, g } of trims) mesh.rotation.z = g.turn + (t - runSince) * g.ratio * 3.4;
        const sp = 0.9;
        motorGear.rotation.z = t * sp;
        pegs.forEach((p) => (p.gear.rotation.z = (t * sp * MOTOR_R * p.dir) / p.r));
        outGear.rotation.z = (t * sp * MOTOR_R) / OUT_R;
        // 종이 울리며 흔들리다 잦아든다
        const k = Math.max(0, 1 - (t - runSince) / 6);
        bell.rotation.z = Math.sin((t - runSince) * 5) * 0.3 * k;
        weightObjs.forEach((w, i) => (w.position.y = HEIGHT - 0.3 + Math.sin(t * 0.5 + i) * 0.05));
      }
      lamp.intensity = 8 + Math.sin(t * 1.7) * 0.2;
    },
  };
}
