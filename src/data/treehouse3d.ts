import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { paintClouds, paintHills, paintTrees, panorama } from "../engine/outdoor";
import { bookPile, bush, chest, dialWheels, drape, Kit, pipe, place, rod, rug, turned, vine } from "../engine/props";
import { planks, printed, seeded } from "../engine/surfaces";
import { settings } from "../engine/settings";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, svgTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { CAR, cars, drawingArt, heightsArt, HUNG, posterArt, posterHalfArt, svg, TRAIN_ORDER } from "./treehouse";

/**
 * 「비밀 나무집」 3D 버전.
 * 커다란 나무 위에 지은 판자집. 남쪽은 난간으로 트여 있어 숲과 먼 기찻길이 내려다보인다.
 */

const HALF = 3.5;
const HEIGHT = 2.7;
const RIDGE = 3.85; // 지붕 가운데 높이 (용마루는 남북 방향)
const GROUND = -3.4; // 나무집 아래 풀밭
/** 큰 나무가 방을 뚫고 지나가는 자리 (월드) */
const TRUNK = { x: -1.66, z: -2.64, r: 0.5 };
/** 바닥의 사다리 구멍 (월드) */
const HOLE = { x0: -2.42, x1: -1.48, z0: 2.12, z1: 3.06 };
/** 난간 (남쪽 벽) */
const OPEN = { w: 2.6, h: 2.25 };
const FLAGS = ["#e2574c", "#f4bf37", "#4fa65f", "#4a86d8", "#f08a3c", "#9a6bcf"];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
type P3 = [number, number, number];

const honey = () => mat("#c08a52", { surface: "wood", roughness: 0.6 });
const pale = () => mat("#dcae74", { surface: "wood", roughness: 0.62 });
const barkMat = () => mat("#8a6444", { surface: "wood", roughness: 0.92, bump: 1.8 });
const ropeMat = () => mat("#e6d0a0", { surface: "rope", roughness: 1 });
const goldMat = () => mat("#e0b04a", { metalness: 0.75, roughness: 0.32 });
const tinted = (roughness = 0.6) => mat("#ffffff", { surface: "wood", vertexColors: true, roughness });
const plainTint = (roughness = 0.6) => mat("#ffffff", { surface: false, vertexColors: true, roughness, side: THREE.DoubleSide });
const picture = (map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) => mat("#ffffff", { map, roughness: 0.75, ...extra });

const starShape = (r: number, inner = 0.45) => new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5), Math.cos((i * Math.PI) / 5)).multiplyScalar(i % 2 ? r * inner : r)));
const starPlate = (r: number, deep: number, m: THREE.Material, inner = 0.45) => {
  const s = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(r, inner), { depth: deep, bevelEnabled: true, bevelSize: r * 0.05, bevelThickness: r * 0.05, bevelSegments: 2 }), m);
  s.castShadow = true;
  return s;
};
/** 해 모양 판 */
function sunPlate(r: number, m: THREE.Material) {
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.012, 20), place(0, 0, 0.004, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 8; i++) k.add(new THREE.ConeGeometry(r * 0.16, r * 0.34, 4), new THREE.Matrix4().makeRotationZ((i * Math.PI) / 4).multiply(place(0, r * 0.86, 0.004)));
  return k.mesh(m);
}

/* ───────────── 장난감 기차 (먼 기찻길의 진짜 기차도 크게 해서 쓴다) ───────────── */

/** 바퀴 밑이 y 0, 왼쪽(−x)이 앞 */
function wheels(k: Kit, list: [number, number][], deep: number) {
  for (const [x, r] of list)
    for (const s of [-1, 1]) {
      k.add(new THREE.CylinderGeometry(r, r, 0.018, 16), place(x, r, s * deep, [Math.PI / 2, 0, 0]), "#4a3428");
      k.add(new THREE.CylinderGeometry(r * 0.38, r * 0.38, 0.026, 10), place(x, r, s * deep, [Math.PI / 2, 0, 0]), "#f0c860");
    }
}
/** 객차 한 칸. 길이 0.24 */
function carriage(color: string) {
  const k = new Kit();
  const c = new THREE.Color(color);
  const dark = c.clone().multiplyScalar(0.62);
  k.box(0.23, 0.115, 0.13, 0, 0.1, 0, c).box(0.25, 0.022, 0.15, 0, 0.168, 0, dark).box(0.2, 0.018, 0.11, 0, 0.186, 0, dark).box(0.232, 0.014, 0.134, 0, 0.066, 0, "#fff3d0");
  for (const s of [-1, 1]) for (const x of [-0.058, 0.058]) k.box(0.066, 0.05, 0.006, x, 0.116, s * 0.066, "#fff0b4");
  k.box(0.04, 0.012, 0.02, -0.13, 0.05, 0, "#4a3428");
  wheels(k, [[-0.066, 0.03], [0.066, 0.03]], 0.058);
  return k.mesh(tinted(0.45));
}
/** 기관차. 길이 0.34. lid 를 z 축으로 돌리면 지붕이 뒤로 열린다 */
function engine() {
  const g = new THREE.Group();
  const k = new Kit();
  const [blue, red, gold] = ["#34569c", "#d2443a", "#f0c050"];
  k.box(0.33, 0.026, 0.12, 0.005, 0.052, 0, "#26375e");
  k.add(new THREE.CylinderGeometry(0.058, 0.058, 0.19, 22), place(-0.07, 0.12, 0, [0, 0, Math.PI / 2]), blue);
  k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 22), place(-0.168, 0.12, 0, [0, 0, Math.PI / 2]), gold);
  for (const x of [-0.12, -0.03]) k.add(new THREE.CylinderGeometry(0.061, 0.061, 0.012, 22), place(x, 0.12, 0, [0, 0, Math.PI / 2]), gold);
  k.add(new THREE.CylinderGeometry(0.026, 0.018, 0.075, 16), place(-0.125, 0.205, 0), red).add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 16), place(-0.125, 0.245, 0), gold);
  k.add(new THREE.SphereGeometry(0.024, 14, 10), place(-0.055, 0.18, 0), gold);
  k.add(new THREE.ConeGeometry(0.07, 0.07, 4), place(-0.175, 0.045, 0, [0, Math.PI / 4, 0]), red);
  k.add(new THREE.SphereGeometry(0.018, 12, 8), place(-0.178, 0.165, 0), "#fff2b0");
  // 운전실: 위가 뚫린 상자
  for (const s of [-1, 1]) k.box(0.13, 0.14, 0.012, 0.09, 0.135, s * 0.063, blue).box(0.058, 0.05, 0.004, 0.09, 0.155, s * 0.07, "#fff0b4");
  for (const x of [0.031, 0.149]) k.box(0.012, 0.14, 0.12, x, 0.135, 0, blue);
  wheels(k, [[-0.125, 0.026], [-0.05, 0.026], [0.09, 0.042]], 0.066);
  k.box(0.21, 0.009, 0.006, -0.02, 0.03, 0.079, "#dfe4ea");
  g.add(k.mesh(tinted(0.45)));
  const lid = new THREE.Group();
  lid.position.set(0.16, 0.207, 0);
  const roof = new Kit();
  roof.box(0.16, 0.02, 0.16, -0.07, 0.006, 0, red).box(0.12, 0.014, 0.12, -0.07, 0.021, 0, red);
  lid.add(roof.mesh(tinted(0.45)));
  g.add(lid);
  return { g, lid };
}

/** 종이컵 모양 컵. 밑바닥이 원점, 위가 열려 있다 */
function cup(who: "haru" | "hana") {
  const [bg, fg] = who === "haru" ? ["#f5bd2c", "#fff6cf"] : ["#2f4c94", "#ffe98a"];
  const tex = canvasTexture(512, 192, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 192);
    g.fillStyle = g.strokeStyle = fg;
    for (const x of [128, 256, 384]) {
      g.save();
      g.translate(x, 100);
      g.beginPath();
      if (who === "hana") starShape(48).getPoints().forEach((p) => g.lineTo(p.x, -p.y));
      else g.arc(0, 0, 27, 0, 7);
      g.fill();
      if (who === "haru") {
        g.lineWidth = 9;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          g.beginPath();
          g.moveTo(Math.cos(a) * 37, Math.sin(a) * 37);
          g.lineTo(Math.cos(a) * 52, Math.sin(a) * 52);
          g.stroke();
        }
      }
      g.restore();
    }
  });
  const g = new THREE.Group();
  const [r0, r1, h] = [0.036, 0.052, 0.13];
  const side = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 30, 1, true), picture(tex, { roughness: 0.5 }));
  side.rotation.y = Math.PI;
  side.position.y = h / 2;
  side.castShadow = true;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(r1 - 0.003, r0 - 0.003, h, 30, 1, true), mat("#fff8e8", { surface: "paper", side: THREE.BackSide }));
  inner.position.y = h / 2;
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(r0, r0, 0.005, 26), place(0, 0.003, 0)).add(new THREE.TorusGeometry(r1, 0.0045, 8, 30), place(0, h, 0, [Math.PI / 2, 0, 0]));
  g.add(side, inner, k.mesh(mat("#fff8e8", { surface: "paper" })));
  return g;
}

/** 글자를 새긴 나무판 그림 */
const board = (w: number, h: number, bg: string, draw: (g: CanvasRenderingContext2D) => void) =>
  canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    draw(g);
  });

/** 나무 아래에서 올려다보는 하루 할아버지. 발밑이 원점, 앞이 +z */
function haruDoll() {
  const g = new THREE.Group();
  const k = new Kit();
  for (const s of [-1, 1]) k.box(0.12, 0.1, 0.24, s * 0.1, 0.05, 0.04, "#4a3a34");
  k.add(new THREE.LatheGeometry([[0, 0.06], [0.3, 0.08], [0.27, 0.45], [0.2, 0.86], [0.13, 1.0], [0, 1.02]].map(([r, y]) => new THREE.Vector2(r, y)), 24), null, "#8a5cb0");
  k.add(new THREE.TorusGeometry(0.13, 0.055, 10, 22), place(0, 1.02, 0, [Math.PI / 2, 0, 0]), "#f08a34").box(0.09, 0.3, 0.05, 0.1, 0.84, 0.18, "#e07a28", [-0.18, 0, 0]);
  // 사다리를 붙잡은 팔, 흔드는 팔
  k.add(rod([-0.17, 0.9, 0], [-0.3, 1.02, 0.28], 0.065, 0.055), null, "#7a4ea0").add(rod([0.17, 0.9, 0], [0.42, 1.24, 0.06], 0.065, 0.055), null, "#7a4ea0");
  k.add(new THREE.SphereGeometry(0.055, 12, 10), place(-0.3, 1.04, 0.32), "#ffdcb8").add(new THREE.SphereGeometry(0.055, 12, 10), place(0.44, 1.3, 0.06), "#ffdcb8");
  g.add(k.mesh(plainTint(0.8)));
  // 위를 보도록 젖힌 머리
  const head = new Kit();
  head.add(new THREE.SphereGeometry(0.17, 24, 18), place(0, 0, 0), "#ffdcb8").add(new THREE.SphereGeometry(0.15, 20, 14), new THREE.Matrix4().makeScale(1, 0.8, 0.7).setPosition(0, -0.1, 0.075), "#fbf8f2");
  head.add(new THREE.SphereGeometry(0.03, 10, 8), place(0, 0.0, 0.17), "#f5b896");
  for (const s of [-1, 1]) head.add(new THREE.SphereGeometry(0.019, 10, 8), place(s * 0.062, 0.045, 0.155), "#2a1a10");
  head.add(new THREE.CylinderGeometry(0.25, 0.25, 0.022, 26), place(0, 0.105, -0.03, [-0.16, 0, 0]), "#3f8f50").add(new THREE.CylinderGeometry(0.15, 0.175, 0.15, 24), place(0, 0.18, -0.045, [-0.16, 0, 0]), "#4a9f5c").add(new THREE.CylinderGeometry(0.178, 0.178, 0.03, 24), place(0, 0.128, -0.035, [-0.16, 0, 0]), "#f2bd3c");
  const h = head.mesh(plainTint(0.75));
  h.position.set(0, 1.2, 0.02);
  h.rotation.x = -0.95;
  g.add(h);
  return g;
}

/* ───────────── 방 만들기 ───────────── */

export function createTreehouse3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

/** 숲이 끝없이 펼쳐진 먼 풍경 */
const farForest = () =>
  canvasTexture(2048, 768, (g) => {
    const [W, H] = [2048, 768];
    const sky = g.createLinearGradient(0, 0, 0, H);
    for (const [t, c] of [[0, "#63b4ec"], [0.35, "#9ed4f4"], [0.62, "#e2f3f4"], [1, "#e8f4e0"]] as [number, string][]) sky.addColorStop(t, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    paintClouds(g, W, 130, 400, 9, 12, 1.35);
    paintHills(g, W, H, 486, 34, 4, "#a4cfd6", "#c2e0d8");
    paintHills(g, W, H, 512, 24, 9, "#94c8a2", "#a8d4a4");
    paintTrees(g, W, 556, 46, 110, 5, ["#78b074", "#8cc07e", "#a2d08c"]);
    paintTrees(g, W, 612, 82, 74, 17, ["#5c9e56", "#74b462", "#90c874"]);
    paintTrees(g, W, 690, 120, 52, 29, ["#478a44", "#5fa450", "#7cba60"]);
    paintTrees(g, W, 800, 160, 42, 43, ["#3a7a3a", "#4f9446", "#69aa54"]);
  });

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#8ccaf0");
  const rand = seeded(77);

  /* ── 빛: 밝은 하늘 + 난간으로 비스듬히 드는 햇살 + 천장 등 ── */
  scene.add(new THREE.HemisphereLight("#fff6e4", "#b08a5c", 1.35));
  const sun = new THREE.DirectionalLight("#fff0c8", 3.1);
  sun.position.set(-3.4, 7.4, 9.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  /* ── 바깥: 숲 ── */
  scene.add(panorama(farForest(), { radius: 36, bottom: -10.2, height: 32, repeat: 2, turn: 0.4 }));
  const grass = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#7fbb58";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4600; i++) {
      const [x, y] = [rand() * 512, rand() * 512];
      g.strokeStyle = ["#6fae4c", "#90ca66", "#62a044", "#a2d678"][Math.floor(rand() * 4)];
      g.lineWidth = 1 + rand() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 9, y - 6 - rand() * 12);
      g.stroke();
    }
  });
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(36, 40), printed(grass, [2.4, 2.4], { relief: 0.8, roughness: 1 }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = GROUND;
  lawn.receiveShadow = true;
  scene.add(lawn);
  const crowns = [1, 2, 3].map((seed) => bush(1, { leaves: 190, size: 0.34, seed, squash: 0.82, tones: [["#5fa84a", "#78bd58", "#4f9640", "#94d06c"], ["#6cb054", "#8aca66", "#58a048", "#a2d878"], ["#4c9444", "#66aa50", "#3f8238", "#82c460"]][seed - 1] }));
  const crown = (i: number, x: number, y: number, z: number, r: number) => {
    const m = new THREE.Mesh(crowns[i % 3].geometry, crowns[i % 3].material);
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    m.rotation.y = i * 1.9;
    m.userData.noPick = true;
    scene.add(m);
    return m;
  };
  // 눈높이보다 낮은 나무 꼭대기들. 가운데 남쪽은 더 낮아서 기찻길이 보인다
  for (let i = 0; i < 26; i++) {
    const a = ((i + rand() * 0.6) / 26) * Math.PI * 2;
    const d = 7.4 + rand() * 7;
    const r = 1.5 + rand() * 1.1;
    const south = Math.max(0, Math.sin(a));
    crown(i, Math.cos(a) * d, (Math.cos(a) > 0.7 ? 2.3 : 1.5) - r * 1.64 - south * 1.3 - rand() * 0.7, Math.sin(a) * d, r);
  }

  // 먼 언덕 위 기찻길
  const south = wallGroup("south", HALF);
  const railZ = -15.6;
  const railY = 0.12;
  const bank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 60, 24), lawn.material);
  bank.rotation.z = Math.PI / 2;
  bank.scale.set(0.72, 1, 1);
  bank.position.set(0, railY - 2.12, railZ);
  bank.userData.noPick = true;
  const track = new Kit();
  for (let i = 0; i < 64; i++) track.box(0.26, 0.1, 2.0, -29.5 + i * 0.94, railY + 0.04, railZ, "#7a5636");
  for (const s of [-0.62, 0.62]) track.box(60, 0.1, 0.1, 0, railY + 0.13, railZ + s, "#b9643a");
  const tracks = track.mesh(plainTint(0.7));
  tracks.userData.noPick = true;
  south.add(bank, tracks);
  // 호루라기를 불면 달려오는 밤하늘 기차
  const night = new THREE.Group();
  const nightEngine = engine();
  night.add(nightEngine.g);
  for (let i = 0; i < 4; i++) {
    const c = carriage("#34569c");
    c.position.x = 0.31 + i * 0.262;
    night.add(c);
  }
  const headlight = halo("#fff0a8", 0.4, 0.95);
  headlight.position.set(-0.2, 0.165, 0.05);
  const steam = [0, 1, 2].map((i) => {
    const s = halo("#ffffff", 0.17 + i * 0.07, 0.42);
    s.position.set(-0.1 + i * 0.12, 0.32 + i * 0.055, 0);
    return s;
  });
  night.add(headlight, ...steam);
  night.scale.setScalar(9.5);
  night.position.set(30, railY + 0.17, railZ);
  night.traverse((o) => (o.userData.noPick = true));
  south.add(night);

  /* ── 바닥 (사다리 구멍만 비운다) ── */
  const floorMat = planks({ tones: ["#b98a58", "#ab7c4b", "#c79a66", "#b3824f"], width: 0.2, length: 1.5, nails: true, grain: 0.7, wear: 0.5, gap: "#4a2f18", roughness: 0.62 });
  for (const [x0, x1, z0, z1] of [[-HALF, HALF, -HALF, HOLE.z0], [-HALF, HALF, HOLE.z1, HALF + 0.75], [-HALF, HOLE.x0, HOLE.z0, HOLE.z1], [HOLE.x1, HALF, HOLE.z0, HOLE.z1]]) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const [uv, p] = [g.getAttribute("uv"), g.getAttribute("position")];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    g.userData.worldUv = true;
    const m = new THREE.Mesh(g, floorMat);
    m.receiveShadow = true;
    scene.add(m);
  }

  /* ── 벽: 창과 난간 자리를 뚫은 판자벽 ── */
  const wallMat = planks({ tones: ["#e0b67e", "#d4a86e", "#e9c48e", "#cda068"], width: 0.21, length: 1.7, nails: true, grain: 0.6, wear: 0.5, gap: "#5a3a1c", roughness: 0.7 });
  const walls = {} as Record<WallName, THREE.Group>;
  const rect = (x: number, y: number, w: number, h: number) => new THREE.Path([v2(x - w / 2, y - h / 2), v2(x - w / 2, y + h / 2), v2(x + w / 2, y + h / 2), v2(x + w / 2, y - h / 2)]);
  function v2(x: number, y: number) {
    return new THREE.Vector2(x, y);
  }
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = name === "south" ? south : wallGroup(name, HALF);
    const gable = name === "north" || name === "south";
    const pts = name === "south" ? [v2(-HALF, 0), v2(-OPEN.w / 2, 0), v2(-OPEN.w / 2, OPEN.h), v2(OPEN.w / 2, OPEN.h), v2(OPEN.w / 2, 0), v2(HALF, 0)] : [v2(-HALF, 0), v2(HALF, 0)];
    pts.push(v2(HALF, HEIGHT));
    if (gable) pts.push(v2(0, RIDGE));
    pts.push(v2(-HALF, HEIGHT));
    const shape = new THREE.Shape(pts);
    if (name === "north") shape.holes.push(rect(0.35, 1.72, 1.36, 1.0));
    if (name === "east") shape.holes.push(new THREE.Path().absarc(1.7, 1.92, 0.42, 0, Math.PI * 2, true));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 28), wallMat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    scene.add(g);
    walls[name] = g;
  }
  const { north, east, west } = walls;

  /* ── 지붕 ── */
  const slope = Math.hypot(HALF, RIDGE - HEIGHT);
  const pitch = Math.atan2(RIDGE - HEIGHT, HALF);
  const roofMat = planks({ tones: ["#c89560", "#ba8650", "#d4a470", "#b98048"], width: 0.24, length: 1.8, wear: 0.6, gap: "#553619", roughness: 0.75, seed: 5 });
  roofMat.side = THREE.DoubleSide;
  for (const s of [-1, 1]) {
    // u = 남북(판자 방향), v = 처마에서 용마루로
    const [zz, l] = [HALF + 0.5, slope + 0.35];
    const g = new THREE.BufferGeometry();
    const at = (t: number): [number, number] => [s * HALF * (1 - t / slope), HEIGHT + (RIDGE - HEIGHT) * (t / slope)];
    const [x0, y0] = at(-0.35);
    const [x1, y1] = at(slope);
    g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y0, -zz, x0, y0, zz, x1, y1, zz, x1, y1, -zz], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, zz * 2, 0, zz * 2, l, 0, l], 2));
    g.setIndex(s < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    g.userData.worldUv = true;
    const m = new THREE.Mesh(g, roofMat);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }
  const beams = new Kit();
  for (const z of [-2.3, -0.75, 0.8, 2.35]) for (const s of [-1, 1]) beams.box(slope, 0.13, 0.09, (s * HALF) / 2, (HEIGHT + RIDGE) / 2 - 0.07, z, undefined, [0, 0, -s * pitch]);
  beams.add(rod([0, RIDGE - 0.1, -HALF], [0, RIDGE - 0.1, HALF], 0.1));
  for (const x of [-1, 1]) beams.add(rod([x * (HALF - 0.05), HEIGHT - 0.04, -HALF], [x * (HALF - 0.05), HEIGHT - 0.04, HALF], 0.085));
  for (const z of [-1, 1]) beams.add(rod([-HALF, HEIGHT - 0.04, z * (HALF - 0.05)], [HALF, HEIGHT - 0.04, z * (HALF - 0.05)], 0.085));
  for (const x of [-1, 1]) for (const z of [-1, 1]) beams.add(rod([x * (HALF - 0.05), 0, z * (HALF - 0.05)], [x * (HALF - 0.05), HEIGHT, z * (HALF - 0.05)], 0.09));
  // 벽 아래 통나무 걸레받이 (난간 자리는 비운다)
  for (const [a, b] of [[[-HALF, 0.06, -HALF + 0.03], [HALF, 0.06, -HALF + 0.03]], [[HALF - 0.03, 0.06, -HALF], [HALF - 0.03, 0.06, HALF]], [[-HALF + 0.03, 0.06, -HALF], [-HALF + 0.03, 0.06, HALF]], [[-HALF, 0.06, HALF - 0.03], [-OPEN.w / 2 - 0.05, 0.06, HALF - 0.03]], [[OPEN.w / 2 + 0.05, 0.06, HALF - 0.03], [HALF, 0.06, HALF - 0.03]]] as [P3, P3][]) beams.add(rod(a, b, 0.06));
  scene.add(beams.mesh(mat("#97693f", { surface: "wood", roughness: 0.8 })));

  /* ── 방을 뚫고 자란 큰 나무 ── */
  const tree = new THREE.Group();
  const trunkGeo = new THREE.LatheGeometry([[1.3, GROUND], [0.95, GROUND + 0.4], [0.72, GROUND + 1.4], [0.62, -0.4], [0.6, 0], [0.54, 0.35], [0.5, 0.6], [0.5, 1.95], [0.51, 2.4], [0.56, 3.2], [0.62, 4.2]].map(([r, y]) => v2(r, y)), 44);
  // 껍질처럼 울퉁불퉁하게. 키를 잰 자리(방 가운데 쪽)는 반듯하다
  {
    const p = trunkGeo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(x, z);
      const facing = Math.cos(a - Math.atan2(-TRUNK.x, -TRUNK.z)) > 0.62 && y > 0.5 && y < 2.1;
      const k = facing ? 0.985 : 1 + 0.055 * Math.sin(a * 11 + Math.sin(y * 2) * 0.8) + 0.03 * Math.sin(a * 23 + y);
      p.setXYZ(i, x * k, y, z * k);
    }
    trunkGeo.computeVertexNormals();
  }
  const trunk = new THREE.Mesh(trunkGeo, barkMat());
  trunk.castShadow = trunk.receiveShadow = true;
  tree.add(trunk);
  const limbs = new Kit();
  limbs.add(pipe([[0.2, 1.85, -0.1], [0.55, 2.12, -0.3], [0.95, 2.34, -0.42], [1.5, 2.62, -0.62], [2.0, 2.95, -0.95]], 0.075, 26, 12));
  limbs.add(pipe([[0.55, 2.12, -0.3], [0.72, 2.06, -0.12], [0.86, 2.1, 0.06]], 0.032, 12, 8));
  limbs.add(pipe([[-0.1, 2.1, 0.2], [-0.6, 2.4, 0.6], [-1.1, 2.62, 1.1], [-1.75, 3.0, 1.6]], 0.08, 22, 12));
  tree.add(limbs.mesh(barkMat()));
  tree.position.set(TRUNK.x, 0, TRUNK.z);
  scene.add(tree);
  // 키 재기 판: 나무를 따라 둥글게 굽은 자리
  const heights = hotspot(new THREE.Group(), "heights");
  const [plateH, plateR] = [1.24, TRUNK.r + 0.012];
  const arc = (plateH * 0.6) / plateR;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(plateR, plateR, plateH, 24, 1, true, -arc / 2, arc), picture(svgTexture(svg(heightsArt(), "0 0 240 400"), 768, 1280), { transparent: true, roughness: 0.8 }));
  plate.receiveShadow = true;
  heights.add(plate, hitBox(0.8, plateH, 0.2, 0, 0, plateR));
  heights.position.set(TRUNK.x, 1.26, TRUNK.z);
  heights.rotation.y = Math.atan2(-TRUNK.x, -TRUNK.z);
  scene.add(heights);

  /* 둥지와 아기 새 */
  const nest = hotspot(new THREE.Group(), "nest");
  const straw = new Kit();
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.28;
    const y = rand();
    straw.add(new THREE.TorusGeometry(0.095 + y * 0.045 + rand() * 0.012, 0.0055, 5, 14, 1.4 + rand()), place(0, 0.015 + y * 0.075, 0, [Math.PI / 2 + (rand() - 0.5) * 0.35, (rand() - 0.5) * 0.3, a]), ["#c99a58", "#a87a40", "#dcb473", "#8a6230"][i % 4]);
  }
  straw.add(new THREE.SphereGeometry(0.115, 18, 8, 0, 6.3, Math.PI / 2, Math.PI / 2), new THREE.Matrix4().makeScale(1, 0.5, 1).setPosition(0, 0.055, 0), "#7a5228");
  nest.add(straw.mesh(plainTint(0.95)));
  const chicks = [[-0.06, 0.02], [0.06, 0.03], [0, -0.045]].map(([x, z], i) => {
    const k = new Kit();
    k.add(new THREE.SphereGeometry(0.046, 16, 12), place(0, 0, 0), ["#ffd84a", "#ffe272", "#f8cc3c"][i]);
    for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.0075, 8, 6), place(s * 0.019, 0.014, 0.04), "#2a1a10");
    k.add(new THREE.ConeGeometry(0.017, 0.03, 4), place(0, 0.006, 0.054, [Math.PI / 2 - 0.35, 0, 0]), "#f5873a").add(new THREE.ConeGeometry(0.014, 0.024, 4), place(0, -0.011, 0.049, [Math.PI / 2 + 0.4, 0, 0]), "#e0662a");
    const m = k.mesh(plainTint(0.8));
    m.position.set(x, 0.12, z);
    nest.add(m);
    return m;
  });
  nest.add(hitBox(0.36, 0.34, 0.34, 0, 0.1, 0));
  nest.scale.setScalar(1.35);
  nest.position.set(TRUNK.x + 0.92, 2.12, TRUNK.z + 0.02);
  nest.rotation.y = 0.3;
  scene.add(nest);

  /* 천장 덩굴과 잎가지 */
  const climb = (pts: P3[], seed: number, leaves = 44, size = 0.12) => scene.add(vine(pts, { seed, size, leaves, thick: 0.008, tones: ["#5fa648", "#7ac05a", "#4c923c", "#96d26c"] }));
  climb([[-1.3, 2.35, -3.0], [-0.6, 2.72, -3.3], [0.4, 2.66, -3.36], [1.5, 2.74, -3.36], [2.6, 2.62, -3.34], [3.3, 2.72, -3.3]], 1);
  climb([[3.36, 2.72, -3.2], [3.34, 2.6, -2.2], [3.36, 2.7, -1], [3.34, 2.62, 0.4], [3.36, 2.7, 1.8], [3.3, 2.6, 3.2]], 2);
  climb([[3.2, 2.7, 3.34], [2.1, 2.6, 3.36], [1.3, 2.4, 3.34], [0.4, 2.56, 3.36], [-0.8, 2.5, 3.36], [-1.4, 2.3, 3.34], [-2.4, 2.62, 3.36], [-3.3, 2.7, 3.3]], 3, 60);
  climb([[-3.34, 2.7, 3.2], [-3.36, 2.6, 2], [-3.34, 2.7, 0.6], [-3.36, 2.58, -1], [-3.34, 2.7, -2.2]], 4);
  climb([[-1.46, 2.32, 3.36], [-1.42, 1.8, 3.4], [-1.46, 1.2, 3.38], [-1.42, 0.7, 3.38]], 5, 22, 0.1);

  /* 색색 깃발 줄 */
  const flags = new Kit();
  const cords = new Kit();
  const bunting = (a: P3, b: P3, drop: number, n: number, from: number) => {
    const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    cords.add(pipe(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.006, 30, 6));
    const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    for (let i = 0; i < n; i++) {
      const t = new THREE.Shape([v2(-0.095, 0), v2(0.095, 0), v2(0, -0.21)]);
      flags.add(new THREE.ShapeGeometry(t), place(...at((i + 0.5) / n), [0.06 * Math.sin(i * 2.1), yaw, 0.05 * Math.sin(i * 1.7)]), FLAGS[(i + from) % 6]);
    }
  };
  bunting([-0.9, 2.66, -3.3], [3.4, 2.68, -3.3], 0.06, 18, 1);
  bunting([3.32, 2.66, -3.3], [3.32, 2.66, 3.3], 0.1, 24, 3);
  bunting([3.3, 2.64, 3.32], [-3.3, 2.64, 3.32], 0.05, 24, 2);
  bunting([-3.32, 2.66, 3.3], [-3.32, 2.66, -3.3], 0.06, 24, 4);
  scene.add(flags.mesh(plainTint(0.85)), cords.mesh(ropeMat()));

  /* 천장에 매단 별 등 */
  const lamp = new THREE.Group();
  const lampStar = starPlate(0.17, 0.07, new THREE.MeshStandardMaterial({ color: "#ffe39a", emissive: "#ffcf5a", emissiveIntensity: 0.85, roughness: 0.5 }));
  lampStar.position.z = -0.035;
  lampStar.castShadow = false;
  const lampCord = new Kit();
  lampCord.add(rod([0, 0.17, 0], [0, 0.62, 0], 0.007));
  lamp.add(lampStar, lampCord.mesh(ropeMat()), halo("#ffdf8a", 0.9, 0.35));
  lamp.position.set(0.2, 3.05, -0.75);
  const glow = new THREE.PointLight("#ffdca0", 7, 9, 1.7);
  glow.position.set(0.2, 2.75, -0.5);
  scene.add(lamp, glow);

  /* ── 북쪽 ── */
  const window = hotspot(new THREE.Group(), "window");
  const sash = new Kit();
  sash.box(1.6, 0.13, 0.16, 0, 0.56, 0).box(1.68, 0.08, 0.26, 0, -0.54, 0.05);
  for (const s of [-1, 1]) sash.box(0.13, 1.06, 0.16, s * 0.735, 0, 0);
  sash.box(0.05, 1.0, 0.06, 0, 0, 0).box(1.36, 0.05, 0.06, 0, 0.03, 0);
  window.add(sash.mesh(pale()), hitBox(1.36, 1.0, 0.05, 0, 0, -0.04));
  // 빨간 바둑무늬 커튼
  const veil = printed(canvasTexture(128, 128, (g) => {
    g.fillStyle = "#fffaf0";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "rgba(222,72,58,.5)";
    for (const [x, y, w, h] of [[0, 0, 64, 128], [0, 0, 128, 64]]) g.fillRect(x, y, w, h);
  }), [0.13, 0.13], { weave: 0.006, roughness: 0.95 });
    veil.side = THREE.DoubleSide;
  for (const s of [-1, 1]) {
    const c = drape(0.36, 1.12, veil, { folds: 4, depth: 0.026, seed: s + 3, gather: 0.5 });
    c.position.set(s * 0.72, 0.62, 0.14);
    window.add(c);
  }
  const pole = new Kit();
  pole.add(rod([-1.0, 0.63, 0.14], [1.0, 0.63, 0.14], 0.016));
  for (const s of [-1, 1]) pole.add(new THREE.SphereGeometry(0.034, 14, 10), place(s * 1.0, 0.63, 0.14)).add(rod([s * 0.93, 0.63, 0], [s * 0.93, 0.63, 0.14], 0.012));
  window.add(pole.mesh(honey()));
  window.position.set(0.35, 1.72, 0);
  north.add(window);
  // 숲 너머로 보이는 저택 지붕
  const manor = new Kit();
  manor.box(4.2, 2.4, 2.6, 0, 0, 0, "#b6a6cc").box(1.3, 4.4, 1.3, 0, 1.2, 0.4, "#c4b6d8").add(new THREE.ConeGeometry(1.25, 2, 4), place(0, 4.3, 0.4, [0, Math.PI / 4, 0]), "#9a5c7c");
  for (const s of [-1, 1]) manor.add(new THREE.ConeGeometry(1.9, 1.5, 4), place(s * 1.35, 1.9, 0, [0, Math.PI / 4, 0]), "#8f5474");
  const far = manor.mesh(plainTint(0.9));
  far.position.set(-1.6, 0.3, -22);
  far.scale.setScalar(0.8);
  far.userData.noPick = true;
  north.add(far);

  const chestSpot = hotspot(new THREE.Group(), "chest");
  const [cW, cH, cD] = [1.08, 0.44, 0.62];
  const { group: treasure, lid: chestLid } = chest(cW, cH, cD, mat("#a9672f", { surface: "wood", roughness: 0.55 }), goldMat(), { straps: [-0.33, 0.33], lining: "#2c4284", arch: 0.75 });
  chestSpot.add(treasure);
  const star = new THREE.Group();
  star.add(starPlate(0.135, 0.014, goldMat(), 0.52));
  const key = new Kit();
  key.add(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 18), place(0, 0.012, 0.024, [Math.PI / 2, 0, 0])).box(0.017, 0.05, 0.006, 0, -0.018, 0.024);
  star.add(key.mesh(mat("#1c1008", { surface: false })));
  star.position.set(0, cH - 0.08, cD / 2 + 0.008);
  chestSpot.add(star);
  // 안: 폭신한 천 위의 컵과 쪽지
  const nestCloth = new Kit();
  nestCloth.box(cW - 0.1, 0.05, cD - 0.1, 0, cH - 0.17, 0);
  chestSpot.add(nestCloth.mesh(mat("#3d5aa8", { surface: "velvet", roughness: 1 })));
  const cupHana = new THREE.Group();
  const blueCup = cup("hana");
  blueCup.scale.setScalar(1.75);
  const string = new Kit();
  string.add(pipe([[0.02, 0.0, 0.04], [0.16, 0.012, 0.1], [0.26, 0.012, 0.02], [0.17, 0.014, -0.06], [0.1, 0.014, 0.05], [0.24, 0.016, 0.12], [0.34, 0.014, 0.06]], 0.006, 50, 6));
  cupHana.add(blueCup, string.mesh(mat("#fff8e4", { surface: "rope" })));
  cupHana.position.set(-0.16, cH - 0.142, 0.02);
  chestSpot.add(cupHana);
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.23), picture(board(200, 230, "#fff3d0", (g) => {
    g.fillStyle = "#5a3a1c";
    g.font = "bold 40px sans-serif";
    ["꼭 둘이", "같이!"].forEach((t, i) => g.fillText(t, 100, 70 + i * 54));
    g.font = "bold 28px sans-serif";
    g.fillText("— 하나", 138, 194);
  })));
  // 뚜껑 안쪽에 붙어 있어서, 뚜껑이 열리면 이쪽을 본다
  note.position.set(0.24, 0.1, cD / 2);
  note.rotation.set(Math.PI / 2 + 0.28, 0, 0);
  chestLid.add(note);
  chestSpot.add(hitBox(cW, 0.8, cD, 0, 0.4, 0));
  chestSpot.position.set(0.55, 0, 0.95);
  north.add(chestSpot);

  const sign = hotspot(new THREE.Group(), "sign");
  const signTex = board(640, 448, "#a8713e", (g) => {
    g.strokeStyle = "rgba(70,38,12,.45)";
    g.lineWidth = 5;
    for (const y of [150, 300]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(640, y);
      g.stroke();
    }
    const text = (t: string, x: number, y: number, size: number, c: string) => {
      g.font = `bold ${size}px sans-serif`;
      g.strokeStyle = "#432610";
      g.lineWidth = 14;
      g.lineJoin = "round";
      g.strokeText(t, x, y);
      g.fillStyle = c;
      g.fillText(t, x, y);
    };
    text("비밀 기지", 320, 82, 92, "#fff6d8");
    text("☀ 하루", 176, 226, 70, "#ffe07a");
    text("★ 하나", 462, 226, 70, "#cfe0ff");
    text("어른 출입 금지!", 320, 372, 64, "#ffd0c0");
  });
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.658), printed(signTex, [0.94, 0.658], { relief: 0.5, grain: 1, roughness: 0.65 }));
  signFace.position.z = 0.027;
  const signBack = new Kit();
  signBack.box(1.0, 0.72, 0.045, 0, 0, 0);
  const signRope = new Kit();
  signRope.add(rod([-0.38, 0.34, 0], [0, 0.6, 0], 0.009)).add(rod([0.38, 0.34, 0], [0, 0.6, 0], 0.009)).add(new THREE.SphereGeometry(0.024, 10, 8), place(0, 0.6, 0));
  sign.add(signBack.mesh(honey()), signFace, signRope.mesh(ropeMat()));
  sign.position.set(2.05, 1.72, 0.05);
  sign.rotation.z = -0.02;
  north.add(sign);

  const lantern = hotspot(new THREE.Group(), "lantern");
  const crate = new Kit();
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) crate.box(0.62, 0.135, 0.022, 0, 0.075 + i * 0.148, s * 0.24).box(0.022, 0.135, 0.46, s * 0.3, 0.075 + i * 0.148, 0);
  for (let i = 0; i < 4; i++) crate.box(0.64, 0.022, 0.122, 0, 0.452, -0.192 + i * 0.128);
  for (const x of [-1, 1]) for (const z of [-1, 1]) crate.box(0.05, 0.44, 0.05, x * 0.285, 0.22, z * 0.228);
  const lampBody = new Kit();
  lampBody.box(0.21, 0.03, 0.21, 0, 0.478, 0).box(0.2, 0.022, 0.2, 0, 0.71, 0).add(new THREE.ConeGeometry(0.15, 0.09, 4), place(0, 0.765, 0, [0, Math.PI / 4, 0]));
  for (const x of [-1, 1]) for (const z of [-1, 1]) lampBody.box(0.017, 0.22, 0.017, x * 0.088, 0.6, z * 0.088);
  lampBody.add(new THREE.TorusGeometry(0.07, 0.008, 8, 20, Math.PI), place(0, 0.8, 0));
  const lampGlass = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.17), new THREE.MeshStandardMaterial({ color: "#e6f6ff", transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false }));
  lampGlass.position.y = 0.6;
  const lampHeart = starPlate(0.062, 0.02, mat("#ffd24a", { surface: false, emissive: "#8a5c00", roughness: 0.4 }));
  lampHeart.position.set(0, 0.6, 0);
  lantern.add(crate.mesh(honey()), lampBody.mesh(mat("#4f79ac", { metalness: 0.55, roughness: 0.4 })), lampGlass, lampHeart, hitBox(0.64, 0.9, 0.5, 0, 0.45, 0));
  lantern.position.set(2.2, 0, 0.62);
  lantern.rotation.y = -0.16;
  north.add(lantern);

  /* ── 동쪽 ── */
  const poster = hotspot(new THREE.Group(), "poster");
  const [pW, pH] = [1.9, (1.9 * 228) / 492];
  const [half, whole] = [false, true].map((full) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pW, pH), picture(svgTexture(svg(posterArt(full), "-6 -4 492 228"), 1476, 684), { transparent: true, roughness: 0.8 }));
    m.position.z = 0.014;
    m.receiveShadow = true;
    poster.add(m);
    return m;
  });
  poster.add(hitBox(pW, pH, 0.03, 0, 0, 0.012));
  poster.position.set(-0.98, 1.9, 0);
  east.add(poster);

  const [tX, tZ, tTop] = [-0.98, 0.58, 0.78];
  const table = new THREE.Group();
  const top = new Kit();
  for (let i = 0; i < 5; i++) top.box(2.62, 0.05, 0.162, 0, tTop - 0.025, -0.336 + i * 0.168);
  for (const x of [-1.2, 1.2]) for (const z of [-0.33, 0.33]) top.box(0.085, tTop - 0.05, 0.085, x, (tTop - 0.05) / 2, z);
  top.box(2.4, 0.1, 0.03, 0, tTop - 0.1, 0.36).box(2.4, 0.06, 0.05, 0, 0.2, -0.33);
  for (const x of [-1.2, 1.2]) top.box(0.05, 0.06, 0.62, x, 0.2, 0);
  table.add(top.mesh(honey()));
  table.position.set(tX, 0, tZ);
  east.add(table);

  // 탁자 위를 한 바퀴 도는 기찻길
  const toy = hotspot(new THREE.Group(), "toytrain");
  const [straight, bend] = [1.84, 0.27];
  const around = Math.PI * bend;
  const lap = straight * 2 + around * 2;
  /** 앞쪽 곧은 길의 왼쪽 끝에서 s 만큼 달린 자리. [x, z, 도는 각] */
  const onTrack = (s: number): P3 => {
    s = ((s % lap) + lap) % lap;
    if (s < around) {
      const a = s / bend;
      return [-straight / 2 - Math.sin(a) * bend, Math.cos(a) * bend, -a];
    }
    if ((s -= around) < straight) return [-straight / 2 + s, -bend, -Math.PI];
    if ((s -= straight) < around) {
      const a = s / bend;
      return [straight / 2 + Math.sin(a) * bend, -Math.cos(a) * bend, -Math.PI - a];
    }
    return [straight / 2 - (s - around), bend, 0];
  };
  const rails = new Kit();
  const ties = 64;
  for (let i = 0; i < ties; i++) {
    const [x, z, a] = onTrack((i / ties) * lap);
    rails.box(0.034, 0.012, 0.17, x, 0.006, z, "#8f5f34", [0, a, 0]);
  }
  for (const s of [-0.052, 0.052]) {
    const ring = new THREE.CatmullRomCurve3(Array.from({ length: 72 }, (_, i) => { const [x, z, a] = onTrack((i / 72) * lap); return v(x + Math.sin(a) * s, 0.018, z + Math.cos(a) * s); }), true);
    rails.add(new THREE.TubeGeometry(ring, 150, 0.0062, 6, true), null, "#c3cad6");
  }
  toy.add(rails.mesh(plainTint(0.45)));
  const loco = engine();
  toy.add(loco.g);
  const wagons = Object.fromEntries(TRAIN_ORDER.map((c) => [c, carriage(CAR[c][1])]));
  toy.add(...Object.values(wagons));
  // 지붕 밑에 숨어 있던 호루라기와 기차표
  const prize = new THREE.Group();
  const whistle = new Kit();
  whistle.add(new THREE.CylinderGeometry(0.03, 0.03, 0.046, 20), place(0.075, 0.232, 0.02, [Math.PI / 2, 0, 0])).box(0.075, 0.024, 0.04, 0.11, 0.25, 0.02).add(new THREE.TorusGeometry(0.013, 0.004, 6, 14), place(0.045, 0.262, 0.02));
  const ticket = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.085), picture(board(300, 170, "#fbe6b0", (g) => {
    g.strokeStyle = "#a5723a";
    g.lineWidth = 8;
    g.strokeRect(9, 9, 282, 152);
    g.fillStyle = "#6a3a18";
    g.font = "bold 44px sans-serif";
    g.fillText("밤하늘 기차", 150, 60);
    g.fillText("3시 40분", 150, 116);
  }), { side: THREE.DoubleSide }));
  ticket.position.set(0.09, 0.3, -0.025);
  ticket.rotation.set(-0.12, 0, 0.16);
  prize.add(whistle.mesh(mat("#c8823e", { surface: "wood", roughness: 0.45 })), ticket);
  prize.scale.setScalar(1.45);
  prize.position.set(-0.05, -0.12, 0.0);
  loco.g.add(prize);
  toy.add(hitBox(2.3, 0.3, 0.68, 0, 0.14, 0));
  toy.position.set(tX, tTop, tZ + 0.02);
  east.add(toy);

  const comics = hotspot(new THREE.Group(), "comics");
  const pile = bookPile(6, 4, ["#e8584c", "#4a86d8", "#f2bd3c", "#4fa862", "#f08a3c"]);
  pile.rotation.y = 0.3;
  const pile2 = bookPile(3, 9, ["#9a6bcf", "#f2bd3c", "#e8584c"]);
  pile2.position.set(0.42, 0, 0.05);
  pile2.rotation.y = -0.25;
  comics.add(pile, pile2, hitBox(0.9, 0.34, 0.42, 0.2, 0.15, 0));
  comics.position.set(tX - 0.2, 0, tZ + 0.1);
  east.add(comics);

  const porthole = hotspot(new THREE.Group(), "porthole");
  const ring = new THREE.Mesh(new THREE.LatheGeometry([[0.55, 0], [0.55, 0.045], [0.53, 0.065], [0.42, 0.065], [0.4, 0.05], [0.4, -0.05]].map(([r, y]) => v2(r, y)), 48), pale());
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  const cross = new Kit();
  cross.box(0.045, 0.84, 0.045).box(0.84, 0.045, 0.045);
  porthole.add(ring, cross.mesh(pale()), hitBox(0.84, 0.84, 0.04, 0, 0, -0.03));
  // 창밖 가지에 앉은 다람쥐
  const squirrel = new THREE.Group();
  const sq = new Kit();
  const fur = "#c9783a";
  sq.add(new THREE.SphereGeometry(0.075, 16, 12), new THREE.Matrix4().makeScale(0.85, 1.15, 0.9).setPosition(0, 0.085, 0), fur).add(new THREE.SphereGeometry(0.05, 14, 10), place(0, 0.085, 0.035), "#ffe6c4");
  sq.add(new THREE.SphereGeometry(0.056, 16, 12), place(0, 0.205, 0.02), fur).add(new THREE.SphereGeometry(0.026, 10, 8), place(0, 0.19, 0.06), "#ffe6c4").add(new THREE.SphereGeometry(0.009, 8, 6), place(0, 0.197, 0.085), "#2a1a10");
  for (const s of [-1, 1]) sq.add(new THREE.SphereGeometry(0.0095, 8, 6), place(s * 0.026, 0.222, 0.064), "#2a1a10").add(new THREE.ConeGeometry(0.017, 0.042, 8), place(s * 0.034, 0.262, 0.01), fur).add(rod([s * 0.055, 0.12, 0.03], [s * 0.018, 0.115, 0.085], 0.014), null, fur);
  sq.add(new THREE.SphereGeometry(0.027, 12, 8), place(0, 0.118, 0.095), "#8a5a2c").add(new THREE.SphereGeometry(0.029, 12, 6, 0, 6.3, 0, 1.3), place(0, 0.125, 0.095), "#5f3c1c");
  sq.add(pipe([[0.05, 0.03, -0.05], [0.14, 0.08, -0.07], [0.15, 0.2, -0.07], [0.1, 0.29, -0.07]], 0.046, 20, 12), null, "#d98f4e").add(new THREE.SphereGeometry(0.056, 12, 10), place(0.09, 0.3, -0.07), "#d98f4e");
  squirrel.add(sq.mesh(plainTint(0.9)));
  squirrel.position.set(0.12, -0.3, -0.42);
  squirrel.rotation.y = -0.1;
  const perch = new Kit();
  perch.add(pipe([[-0.9, -0.42, -0.5], [-0.2, -0.33, -0.43], [0.4, -0.33, -0.42], [1.1, -0.22, -0.5]], 0.035, 20, 9));
  const perchMesh = perch.mesh(barkMat());
  porthole.add(squirrel, perchMesh);
  porthole.position.set(1.7, 1.92, 0);
  east.add(porthole);

  const toybox = hotspot(new THREE.Group(), "toybox");
  const [bW, bH, bD] = [1.12, 0.52, 0.6];
  const sides = new Kit();
  ["#e2594c", "#f4bf3c", "#4fa862", "#4a86d8"].forEach((c, i) => {
    for (const s of [-1, 1]) sides.box(bW / 4 - 0.002, bH - 0.05, 0.03, -bW * 0.375 + (i * bW) / 4, bH / 2 + 0.02, s * (bD / 2 - 0.015), c);
  });
  for (const s of [-1, 1]) sides.box(0.03, bH - 0.05, bD - 0.06, s * (bW / 2 - 0.015), bH / 2 + 0.02, 0, s < 0 ? "#e2594c" : "#4a86d8");
  const trimTone = "#c98a50";
  for (const y of [0.03, bH]) {
    for (const s of [-1, 1]) sides.box(bW + 0.05, 0.055, 0.05, 0, y, s * (bD / 2), trimTone).box(0.05, 0.055, bD, s * (bW / 2), y, 0, trimTone);
  }
  sides.box(bW - 0.06, 0.02, bD - 0.06, 0, 0.05, 0, "#8a5a30");
  toybox.add(sides.mesh(tinted(0.5)));
  const boxSun = sunPlate(0.095, mat("#fff0a4", { surface: false, roughness: 0.5 }));
  boxSun.position.set(-bW * 0.375, bH * 0.52, bD / 2 + 0.002);
  const boxStar = starPlate(0.09, 0.008, mat("#eaf2ff", { surface: false, roughness: 0.5 }));
  boxStar.position.set(bW * 0.375, bH * 0.52, bD / 2 + 0.003);
  const boxDial = dialWheels(["0", "0", "0", "0"], 0.125, goldMat());
  boxDial.position.set(0, bH * 0.54, bD / 2 + 0.03);
  toybox.add(boxSun, boxStar, boxDial);
  const boxLid = new THREE.Group();
  boxLid.position.set(0, bH + 0.03, -bD / 2);
  const lidKit = new Kit();
  for (let i = 0; i < 4; i++) lidKit.box(bW + 0.08, 0.045, 0.16, 0, 0.022, 0.08 + i * 0.162);
  boxLid.add(lidKit.mesh(pale()));
  toybox.add(boxLid);
  const toys = new Kit();
  toys.add(new THREE.SphereGeometry(0.15, 26, 18), place(-0.32, bH - 0.17, 0.04), "#e8584c").add(new THREE.TorusGeometry(0.149, 0.012, 8, 34), place(-0.32, bH - 0.17, 0.04, [1.1, 0.4, 0]), "#fff6e0");
  // 곰 인형
  const bear = (x: number, y: number, z: number, r: number, c = "#b9824a") => toys.add(new THREE.SphereGeometry(r, 18, 14), place(0.33 + x, bH - 0.165 + y, 0.02 + z), c);
  bear(0, 0.03, 0, 0.12), bear(0, -0.16, 0, 0.13), bear(-0.085, 0.13, 0, 0.042), bear(0.085, 0.13, 0, 0.042), bear(0, 0.0, 0.09, 0.052, "#f0d2a4"), bear(0, 0.018, 0.14, 0.015, "#2a1608"), bear(-0.042, 0.062, 0.104, 0.013, "#2a1608"), bear(0.042, 0.062, 0.104, 0.013, "#2a1608");
  toys.box(0.3, 0.16, 0.2, 0.02, 0.18, -0.1, "#9a6bcf", [0, 0.4, 0]).box(0.2, 0.2, 0.2, -0.02, 0.2, 0.16, "#f2bd3c", [0, 0.3, 0]);
  toybox.add(toys.mesh(plainTint(0.75)));
  // 삐죽 나온 그림 반쪽 
  const scrapW = 0.46;
  const scrap = new THREE.Mesh(new THREE.PlaneGeometry(scrapW, (scrapW * 228) / 246), picture(svgTexture(svg(posterHalfArt("R"), "238 -4 246 228"), 738, 684), { side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.8 }));
  scrap.position.set(0.0, bH + 0.1, 0.03);
  scrap.rotation.set(-0.2, 0.08, 0.12);
  scrap.castShadow = true;
  toybox.add(scrap, hitBox(bW, 0.85, bD, 0, 0.42, 0));
  toybox.position.set(1.72, 0, 0.6);
  toybox.rotation.y = -0.08;
  east.add(toybox);

  /* ── 남쪽: 난간 ── */
  const balcony = hotspot(new THREE.Group(), "balcony");
  const posts = new Kit();
  for (const s of [-1, 1]) {
    posts.add(rod([s * (OPEN.w / 2 + 0.05), 0, 0.02], [s * (OPEN.w / 2 + 0.05), OPEN.h + 0.05, 0.02], 0.1));
    posts.add(rod([s * (OPEN.w / 2), OPEN.h - 0.5, 0.0], [s * (OPEN.w / 2 - 0.5), OPEN.h, 0.0], 0.045));
    posts.add(rod([s * (OPEN.w / 2 + 0.02), 0, -0.7], [s * (OPEN.w / 2 + 0.02), 1.06, -0.7], 0.07)).add(new THREE.SphereGeometry(0.085, 16, 12), place(s * (OPEN.w / 2 + 0.02), 1.1, -0.7));
    posts.add(rod([s * (OPEN.w / 2 + 0.02), 0.9, 0], [s * (OPEN.w / 2 + 0.02), 0.9, -0.7], 0.04));
  }
  posts.add(rod([-OPEN.w / 2 - 0.2, OPEN.h + 0.06, 0.02], [OPEN.w / 2 + 0.2, OPEN.h + 0.06, 0.02], 0.09));
  balcony.add(posts.mesh(barkMat()));
  const fence = new Kit();
  fence.box(OPEN.w, 0.055, 0.14, 0, 0.93, -0.7).box(OPEN.w, 0.05, 0.07, 0, 0.12, -0.7);
  const spindle = [[0.024, 0.13], [0.024, 0.2], [0.042, 0.34], [0.026, 0.48], [0.024, 0.54], [0.04, 0.7], [0.024, 0.84], [0.024, 0.91]].map(([r, y]) => v2(r, y));
  for (let i = 0; i < 11; i++) fence.add(new THREE.LatheGeometry(spindle, 12), place(-1.15 + i * 0.23, 0, -0.7));
  balcony.add(fence.mesh(pale()));
  // 난간에 걸어 둔 실 전화기
  const phone = new THREE.Group();
  const phoneCup = cup("hana");
  phoneCup.scale.setScalar(2.3);
  phoneCup.rotation.set(0.25, 0, Math.PI / 2 - 0.12);
  phoneCup.position.set(0.13, 1.06, 0.01);
  const line = new Kit();
  line.add(pipe([[0.13, 1.06, 0.01], [0.21, 1.05, -0.04], [0.26, 0.7, -0.14], [0.26, -0.4, -0.3], [0.5, -2.2, -0.2]], 0.006, 50, 6));
  phone.add(phoneCup, line.mesh(mat("#fff8e4", { surface: "rope" })));
  phone.position.set(-0.45, 0, -0.68);
  balcony.add(phone, hitBox(OPEN.w, OPEN.h - 0.05, 0.02, 0, OPEN.h / 2, -0.78));
  south.add(balcony);

  // 도시락을 끌어 올리던 바구니
  const basket = hotspot(new THREE.Group(), "basket");
  const pulley = new Kit();
  pulley.add(new THREE.TorusGeometry(0.062, 0.018, 10, 24), place(0, 0, 0)).add(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 20), place(0, 0, 0, [Math.PI / 2, 0, 0])).box(0.02, 0.14, 0.05, 0, 0.09, 0);
  const lift = new THREE.Group();
  const weave = turned([[0, 0], [0.105, 0], [0.118, 0.03], [0.142, 0.15], [0.15, 0.16], [0.142, 0.17], [0.13, 0.15], [0.108, 0.02]], mat("#d3a05c", { surface: "rope", roughness: 0.95, side: THREE.DoubleSide, bump: 1.6 }), 28);
  const loop = new Kit();
  loop.add(new THREE.TorusGeometry(0.145, 0.009, 8, 28, Math.PI), place(0, 0.16, 0));
  loop.add(rod([0, 0.3, 0], [0, 0.96, 0], 0.007));
  const snack = new Kit();
  snack.add(new THREE.SphereGeometry(0.115, 18, 10), new THREE.Matrix4().makeScale(1, 0.45, 1).setPosition(0, 0.155, 0), "#fdf6e8").box(0.08, 0.07, 0.02, 0.04, 0.2, 0.05, "#e8584c", [0.3, 0.3, 0.7]);
  lift.add(weave, loop.mesh(ropeMat()), snack.mesh(plainTint(0.9)));
  lift.position.y = -0.95;
  basket.add(pulley.mesh(mat("#8a5a30", { surface: "wood", roughness: 0.5 })), lift, hitBox(0.36, 0.5, 0.3, 0, -0.78, 0));
  basket.position.set(0.86, OPEN.h - 0.13, -0.28);
  south.add(basket);

  const scope = hotspot(new THREE.Group(), "telescope");
  const legs = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    legs.add(rod([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [Math.cos(a) * 0.04, 0.98, Math.sin(a) * 0.04], 0.021, 0.026));
  }
  legs.add(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 18), place(0, 1.0, 0));
  const tube = new Kit();
  for (const [x, r, l, c] of [[-0.27, 0.05, 0.24, "#e2574c"], [-0.02, 0.066, 0.28, "#f4bf37"], [0.27, 0.085, 0.32, "#4a86d8"]] as [number, number, number, string][]) {
    tube.add(new THREE.CylinderGeometry(r, r, l, 26, 1, true), place(x, 0, 0, [0, 0, Math.PI / 2]), c);
    for (const s of [-1, 1]) tube.add(new THREE.TorusGeometry(r, 0.009, 8, 26), place(x + (s * l) / 2, 0, 0, [0, Math.PI / 2, 0]), "#f0d490");
  }
  tube.add(new THREE.CylinderGeometry(0.036, 0.044, 0.07, 18), place(-0.42, 0, 0, [0, 0, Math.PI / 2]), "#3a2414").add(new THREE.CylinderGeometry(0.08, 0.08, 0.006, 26), place(0.41, 0, 0, [0, 0, Math.PI / 2]), "#bfe6fa");
  const tubeMesh = tube.mesh(plainTint(0.35));
  tubeMesh.position.y = 1.12;
  tubeMesh.rotation.set(0, 0.62, 0.2);
  scope.add(legs.mesh(honey()), tubeMesh, hitBox(0.8, 1.35, 0.6, 0, 0.68, 0));
  scope.position.set(-2.15, 0, 0.72);
  south.add(scope);

  /* 사다리 구멍 */
  const hatch = hotspot(new THREE.Group(), "hatch");
  const [hx, hz, hs] = [(HOLE.x0 + HOLE.x1) / 2, (HOLE.z0 + HOLE.z1) / 2, HOLE.x1 - HOLE.x0];
  const rim = new Kit();
  for (const s of [-1, 1]) rim.box(hs + 0.16, 0.05, 0.09, 0, 0.012, s * (hs / 2 + 0.03)).box(0.09, 0.05, hs, s * (hs / 2 + 0.03), 0.012, 0).box(hs, 0.16, 0.03, 0, -0.09, s * (hs / 2)).box(0.03, 0.16, hs, s * (hs / 2), -0.09, 0);
  hatch.add(rim.mesh(pale()));
  // 뒤쪽(남쪽) 가장자리에 기대어 아래 풀밭까지 내려가는 사다리
  const ladder = new Kit();
  const step = (t: number): P3 => [0, 0.85 + (GROUND - 0.85) * t, hs / 2 - 0.08 + t * 1.15];
  for (const s of [-1, 1]) {
    const [a, b] = [step(0), step(1)];
    ladder.add(rod([s * 0.21, a[1], a[2]], [s * 0.21, b[1], b[2]], 0.026));
  }
  for (let i = 0; i < 14; i++) {
    const [, y, z] = step((i + 0.5) / 14);
    ladder.add(rod([-0.21, y, z], [0.21, y, z], 0.018));
  }
  hatch.add(ladder.mesh(pale()));
  const haru = haruDoll();
  haru.scale.setScalar(1.12);
  haru.position.set(0.62, GROUND, 1.0);
  haru.rotation.y = Math.PI + 0.3;
  haru.userData.noPick = true;
  hatch.add(haru, hitBox(hs + 0.1, 0.03, hs + 0.1, 0, 0.0, 0), hitBox(0.5, 0.8, 0.06, 0, 0.45, hs / 2 - 0.08));
  hatch.position.set(hx, 0, hz);
  scene.add(hatch);
  const hatchBlock = new THREE.Mesh(new THREE.BoxGeometry(hs, 0.02, hs));
  hatchBlock.position.set(hx, 0, hz);
  hatchBlock.updateMatrixWorld(true);

  /* ── 서쪽 ── */
  // 줄에 집게로 매단 그림 네 장
  const wire = (x: number) => 2.36 - 0.1 * 4 * ((x + 2.45) / 3.4) * (1 - (x + 2.45) / 3.4);
  const wire2 = new Kit();
  wire2.add(pipe(Array.from({ length: 11 }, (_, i) => { const x = -2.45 + i * 0.34; return [x, wire(x), 0.075] as P3; }), 0.007, 50, 6));
  for (const x of [-2.45, 0.95]) wire2.add(new THREE.SphereGeometry(0.026, 10, 8), place(x, wire(x), 0.06));
  west.add(wire2.mesh(ropeMat()));
  const pegs = new Kit();
  HUNG.forEach((d, i) => {
    const g = hotspot(new THREE.Group(), "drawing", { i: String(i) });
    const [w, h] = [0.74, 0.555];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), picture(svgTexture(svg(drawingArt(d), "0 0 240 180"), 720, 540), { side: THREE.DoubleSide, roughness: 0.85 }));
    m.position.y = -h / 2;
    m.castShadow = m.receiveShadow = true;
    g.add(m, hitBox(w, h, 0.03, 0, -h / 2, 0));
    const x = -2.0 + i * 0.83;
    const tilt = [0.03, -0.02, 0.018, -0.03][i];
    g.position.set(x, wire(x) - 0.01, 0.078);
    g.rotation.set(-0.02, 0, tilt);
    west.add(g);
    for (const s of [-1, 1]) pegs.box(0.026, 0.085, 0.03, x + s * 0.28, wire(x + s * 0.28) - 0.012, 0.08, undefined, [0, 0, tilt]);
  });
  west.add(pegs.mesh(mat("#efcf96", { surface: "wood", roughness: 0.6 })));

  // 그물 침대
  const hammock = hotspot(new THREE.Group(), "hammock");
  const [hW, hD] = [2.5, 0.74];
  const sag = (u: number, w: number): P3 => [-hW / 2 + u * hW, 0.92 - 0.42 * 4 * u * (1 - u) + 0.15 * (w * 2 - 1) ** 2, (w - 0.5) * hD * (0.8 + 0.2 * Math.sin(u * Math.PI))];
  const net = new Kit();
  for (let i = -8; i <= 24; i++)
    for (const s of [0, 1]) {
      const pts: P3[] = [];
      for (let j = 0; j <= 8; j++) {
        const u = (i + j) / 24;
        if (u >= 0 && u <= 1) pts.push(sag(u, s ? j / 8 : 1 - j / 8));
      }
      if (pts.length > 1) net.add(pipe(pts, 0.0055, pts.length * 2, 4));
    }
  for (const w of [0, 1]) net.add(pipe(Array.from({ length: 13 }, (_, i) => sag(i / 12, w)), 0.014, 36, 8));
  const spread = new Kit();
  for (const u of [0, 1]) {
    const [x] = sag(u, 0);
    const s = u ? 1 : -1;
    spread.add(rod([x, 1.07, -hD * 0.45], [x, 1.07, hD * 0.45], 0.022));
    for (let i = 0; i < 6; i++) net.add(rod([x, 1.06, -hD * 0.4 + i * hD * 0.16], [x + s * 0.34, 1.38, 0], 0.0055, 0.0055, 5));
    spread.add(rod([x + s * 0.36, 0, 0], [x + s * 0.36, 1.62, 0], 0.062, 0.05)).box(0.44, 0.06, 0.1, x + s * 0.36, 0.03, 0).box(0.1, 0.06, 0.6, x + s * 0.36, 0.03, 0);
  }
  hammock.add(net.mesh(ropeMat()), spread.mesh(honey()));
  // 이불과 베개
  const quiltGeo = new THREE.PlaneGeometry(1, 1, 18, 14);
  {
    const p = quiltGeo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = sag(0.42 + (p.getX(i) + 0.5) * 0.48, 0.06 + (0.5 - p.getY(i)) * 0.88);
      p.setXYZ(i, x, y + 0.028, z);
    }
    quiltGeo.computeVertexNormals();
  }
  const quilt = new THREE.Mesh(quiltGeo, picture(canvasTexture(512, 384, (g) => {
    const tones = ["#ffd968", "#ff9a7a", "#8ec5f0", "#a6d98a"];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        g.fillStyle = tones[(i + j * 2 + (j === 1 ? 1 : 0)) % 4];
        g.fillRect(i * 128, j * 128, 128, 128);
        g.fillStyle = "rgba(255,255,255,.75)";
        g.save();
        g.translate(i * 128 + 64, j * 128 + 64);
        g.beginPath();
        if ((i + j) % 2) starShape(34).getPoints().forEach((q) => g.lineTo(q.x, -q.y));
        else g.arc(0, 0, 26, 0, 7);
        g.fill();
        g.restore();
        g.strokeStyle = "rgba(255,255,255,.9)";
        g.lineWidth = 4;
        g.setLineDash([10, 8]);
        g.strokeRect(i * 128 + 7, j * 128 + 7, 114, 114);
      }
  }), { side: THREE.DoubleSide, roughness: 0.95 }));
  quilt.castShadow = quilt.receiveShadow = true;
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 28, 18), mat("#4a6fbe", { surface: "cloth", roughness: 1 }));
  pillow.scale.set(0.8, 0.42, 1.15);
  pillow.position.set(-0.76, 0.79, 0);
  pillow.rotation.z = -0.36;
  pillow.castShadow = true;
  const pillowStar = starPlate(0.085, 0.01, mat("#ffe08a", { surface: "cloth", roughness: 1 }));
  pillowStar.position.set(-0.72, 0.89, 0.06);
  pillowStar.rotation.set(-0.95, 0.2, 0);
  hammock.add(quilt, pillow, pillowStar, hitBox(2.3, 0.62, 0.8, 0, 0.75, 0));
  hammock.position.set(-0.75, 0, 0.72);
  west.add(hammock);

  // 그루터기 위의 새집 상자
  const birdhouse = hotspot(new THREE.Group(), "birdhouse");
  const stumpH = 0.5;
  const stump = turned([[0.42, 0], [0.36, 0.07], [0.31, 0.2], [0.3, stumpH - 0.02], [0.28, stumpH]], barkMat(), 30);
  const ringsTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#e8c790";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#b98e52";
    for (let r = 12; r < 125; r += 13) {
      g.lineWidth = 2 + (r % 3);
      g.beginPath();
      g.ellipse(126, 130, r, r * 0.94, 0.4, 0, 7);
      g.stroke();
    }
  });
  const stumpTop = new THREE.Mesh(new THREE.CircleGeometry(0.29, 30), picture(ringsTex));
  stumpTop.rotation.x = -Math.PI / 2;
  stumpTop.position.y = stumpH + 0.001;
  stumpTop.receiveShadow = true;
  birdhouse.add(stump, stumpTop);
  const house = new THREE.Group();
  const [w0, h0, d0] = [0.46, 0.5, 0.34];
  const shell = new Kit();
  shell.box(w0 + 0.1, 0.035, d0 + 0.12, 0, 0.018, 0.01).box(w0, h0, 0.025, 0, h0 / 2 + 0.03, -d0 / 2);
  for (const s of [-1, 1]) shell.box(0.025, h0, d0, s * (w0 / 2 - 0.0125), h0 / 2 + 0.03, 0);
  // 앞뒤 세모
  for (const z of [-d0 / 2 - 0.012, d0 / 2 - 0.012]) shell.add(new THREE.ExtrudeGeometry(new THREE.Shape([v2(-w0 / 2, 0), v2(w0 / 2, 0), v2(0, 0.24)]), { depth: 0.024, bevelEnabled: false }), place(0, h0 + 0.03, z));
  house.add(shell.mesh(mat("#eabf80", { surface: "wood", roughness: 0.6 })));
  const roofKit = new Kit();
  const lean = Math.atan2(0.24, w0 / 2);
  for (const s of [-1, 1]) roofKit.box(0.44, 0.03, d0 + 0.16, s * 0.15, h0 + 0.03 + 0.24 - 0.15 * Math.tan(lean) + 0.022, 0, undefined, [0, 0, -s * lean]);
  house.add(roofKit.mesh(mat("#d9543f", { surface: "wood", roughness: 0.5 })));
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.05);
  heart.bezierCurveTo(-0.08, 0.0, -0.055, 0.065, 0, 0.032);
  heart.bezierCurveTo(0.055, 0.065, 0.08, 0.0, 0, -0.05);
  const heartMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(heart, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), mat("#e2473c", { surface: false, roughness: 0.4 }));
  heartMesh.position.set(0, h0 + 0.115, d0 / 2 + 0.013);
  heartMesh.castShadow = true;
  house.add(heartMesh);
  const door = new THREE.Group();
  door.position.set(-w0 / 2 + 0.028, 0.035, d0 / 2);
  const leaf = new THREE.Shape([v2(0, 0), v2(w0 - 0.056, 0), v2(w0 - 0.056, h0 - 0.01), v2(0, h0 - 0.01)]);
  leaf.holes.push(new THREE.Path().absarc((w0 - 0.056) / 2, 0.36, 0.065, 0, 7, true));
  const doorKit = new Kit();
  doorKit.add(new THREE.ExtrudeGeometry(leaf, { depth: 0.022, bevelEnabled: false, curveSegments: 24 }), place(0, 0, -0.011));
  doorKit.add(new THREE.TorusGeometry(0.068, 0.012, 8, 26), place((w0 - 0.056) / 2, 0.36, 0.012)).add(rod([(w0 - 0.056) / 2, 0.262, 0], [(w0 - 0.056) / 2, 0.262, 0.09], 0.011));
  door.add(doorKit.mesh(mat("#dcab68", { surface: "wood", roughness: 0.6 })));
  const doorDial = dialWheels(["0", "0", "0"], 0.115, mat("#c4ccd6", { metalness: 0.7, roughness: 0.35 }));
  doorDial.position.set((w0 - 0.056) / 2, 0.13, 0.03);
  door.add(doorDial);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.066, 24), new THREE.MeshBasicMaterial({ color: "#2a1408" }));
  dark.position.set((w0 - 0.056) / 2, 0.36, 0.002);
  door.add(dark);
  house.add(door);
  const hay = new Kit();
  for (let i = 0; i < 26; i++) hay.add(rod([(rand() - 0.5) * 0.36, 0.04 + rand() * 0.03, (rand() - 0.5) * 0.24], [(rand() - 0.5) * 0.36, 0.045 + rand() * 0.04, (rand() - 0.5) * 0.24], 0.005, 0.005, 5));
  house.add(hay.mesh(mat("#e6c268", { surface: false, roughness: 0.95 })));
  const cupHaru = cup("haru");
  cupHaru.scale.setScalar(1.75);
  cupHaru.position.set(0, 0.07, 0.0);
  house.add(cupHaru);
  house.position.y = stumpH;
  birdhouse.add(house, hitBox(0.66, 1.35, 0.6, 0, 0.68, 0));
  birdhouse.position.set(1.95, 0, 0.78);
  birdhouse.rotation.y = -0.42;
  west.add(birdhouse);

  /* 가운데 깔개와 방석 */
  const carpet = rug(2.3, 2.3, (g, W, H) => {
    const c = W / 2;
    for (const [r, col] of [[1, "#e2654e"], [0.88, "#fff0cc"], [0.8, "#f2bd3c"], [0.6, "#fff0cc"], [0.54, "#4a7fc8"]] as [number, string][]) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(c, H / 2, c * r, 0, 7);
      g.fill();
    }
    g.fillStyle = "#ffe07a";
    g.save();
    g.translate(c, H / 2);
    g.beginPath();
    starShape(c * 0.44).getPoints().forEach((p) => g.lineTo(p.x, p.y));
    g.fill();
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8);
      g.fillStyle = i % 2 ? "#e2654e" : "#4fa65f";
      g.beginPath();
      g.arc(0, c * 0.7, c * 0.05, 0, 7);
      g.fill();
    }
    g.restore();
  }, { round: true, fringe: "#c04a36" });
  carpet.position.set(0.3, 0, -0.1);
  scene.add(carpet);
  for (const [x, z, c, r] of [[1.35, 2.75, "#f2bd3c", 0.4], [1.15, 0.35, "#4a9e74", 1.2]] as [number, number, string, number][]) {
    const q = new THREE.Mesh(new THREE.SphereGeometry(0.25, 26, 14), mat(c, { surface: "cloth", roughness: 1 }));
    q.scale.set(1, 0.36, 1);
    q.position.set(x, 0.085, z);
    q.rotation.y = r;
    q.castShadow = q.receiveShadow = true;
    scene.add(q);
  }

  /* ── 상태 반영 ── */
  const slots = TRAIN_ORDER.map((c) => ({ c, now: 0, to: 0 }));
  let ready = false;
  let lapFrom = -1; // 한 바퀴 달리기 시작한 때 (초). -1 이면 멈춰 있다
  let comeFrom = -1; // 먼 기차가 달려오기 시작한 때
  let trainDone = false;
  let prizeLeft = false; // 기관차 안에 물건이 남아 있는지
  let whistled = false;
  const now = () => performance.now() / 1000;
  const calmMotion = () => settings().reduceMotion;
  const LAP = 2.6;
  const COME = 3.2;
  const home = (straight - (0.34 + 5 * 0.262)) / 2 + 0.17; // 곧은 길 가운데에 기차가 서는 자리
  const setTrain = (run: number) => {
    const put = (o: THREE.Object3D, back: number, lift = 0) => {
      const [x, z, a] = onTrack(run - home - back);
      o.position.set(x, 0.022 + lift, z);
      o.rotation.y = a;
    };
    put(loco.g, 0);
    for (const p of slots) put(wagons[p.c], 0.312 + p.now * 0.262, Math.min(1, Math.abs(p.to - p.now) * 2) * (p.to < p.now ? 0.16 : 0));
  };

  return {
    scene,
    light: { fill: 0.55, env: 0.4, exposure: 1.14 },
    shade: [{ half: HALF, height: HEIGHT, skip: ["ceiling"] }],
    walk: { half: HALF, solids: [trunk, chestSpot, lantern, table, toybox, scope, hatchBlock, hammock, birdhouse] },
    closeups: {
      heights: { scene: "north", eye: v(-0.8, 1.36, -1.28), look: v(-1.38, 1.24, -2.2), hotspots: ["heights"] },
      chest: { scene: "north", eye: v(0.55, 1.4, -1.35), look: v(0.55, 0.38, -2.6), hotspots: ["chest"] },
      poster: { scene: "east", eye: v(1.95, 1.8, -0.98), look: v(3.5, 1.86, -0.98), hotspots: ["poster"] },
      train: { scene: "east", eye: v(1.32, 1.5, -0.98), look: v(2.95, 1.06, -0.98), hotspots: ["toytrain"] },
      toybox: { scene: "east", eye: v(1.4, 1.35, 1.72), look: v(2.9, 0.45, 1.72), hotspots: ["toybox"] },
      drawings: { scene: "west", eye: v(-1.6, 1.85, 0.75), look: v(-3.5, 1.97, 0.75), hotspots: ["drawing"] },
      birdhouse: { scene: "west", eye: v(-1.5, 1.3, -1.35), look: v(-2.72, 0.86, -1.95), hotspots: ["birdhouse"] },
      hatch: { scene: "south", eye: v(-1.92, 1.55, 1.72), look: v(-1.95, -1.6, 2.62), hotspots: ["hatch"] },
    },
    sync(s, animate) {
      const f = s.flags;
      animate(chestLid, { rotation: e(f.chestOpen ? -1.75 : 0, 0, 0) });
      star.visible = !f.chestOpen;
      cupHana.visible = !!f.chestOpen && !f.cupHanaTaken;
      note.visible = !!f.chestOpen;

      animate(door, { rotation: e(0, f.birdOpen ? -2.0 : 0, 0) });
      cupHaru.visible = !!f.birdOpen && !f.cupHaruTaken;

      half.visible = !f.posterWhole;
      whole.visible = !!f.posterWhole;
      animate(boxLid, { rotation: e(f.toyOpen ? -1.85 : 0, 0, 0) });
      scrap.visible = !!f.toyOpen && !f.halfTaken;
      boxDial.visible = !f.toyOpen;

      phone.visible = !!f.phoneOn;

      const order = cars(s);
      slots.forEach((p) => {
        p.to = order.indexOf(p.c);
        if (!ready) p.now = p.to;
      });
      if (f.trainDone && !trainDone && ready && !calmMotion()) lapFrom = now();
      trainDone = !!f.trainDone;
      prizeLeft = trainDone && !f.whistleTaken;
      prize.visible = prizeLeft && lapFrom < 0; // 달리는 동안은 지붕이 닫혀 있다
      if (!ready) loco.lid.rotation.z = trainDone ? -1.9 : 0;
      if (f.whistled && !whistled && ready && !calmMotion()) comeFrom = now();
      whistled = !!f.whistled;
      if (!whistled) comeFrom = -1;
      night.visible = whistled;
      if (whistled && comeFrom < 0) night.position.x = -4.6;
      setTrain(0);
      ready = true;
    },
    tick(t) {
      const n = now();
      // 장난감 기차: 자리를 바꾸는 칸은 미끄러지고, 다 맞으면 한 바퀴 달린다
      for (const p of slots) p.now = Math.abs(p.to - p.now) < 0.01 ? p.to : p.now + (p.to - p.now) * 0.18;
      let run = 0;
      if (lapFrom >= 0) {
        const k = (n - lapFrom) / LAP;
        if (k >= 1) {
          lapFrom = -1;
          prize.visible = prizeLeft;
        } else run = lap * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
      }
      const open = trainDone && lapFrom < 0 ? -1.9 : 0;
      loco.lid.rotation.z += (open - loco.lid.rotation.z) * 0.2;
      setTrain(run);
      // 먼 기찻길로 기차가 들어온다
      if (comeFrom >= 0) {
        const k = Math.min(1, (n - comeFrom) / COME);
        night.position.x = 26 - 30.6 * (1 - (1 - k) ** 2.2);
        if (k >= 1) comeFrom = -1;
      }
      if (night.visible) {
        headlight.material.opacity = 0.85 + Math.sin(t * 5) * 0.1;
        steam.forEach((s, i) => s.scale.setScalar(0.17 + i * 0.07 + Math.sin(t * 3 + i) * 0.03));
      }
      chicks.forEach((c, i) => {
        c.position.y = 0.12 + Math.max(0, Math.sin(t * 5 + i * 2.1)) * 0.016;
        c.rotation.x = -0.25 * Math.max(0, Math.sin(t * 5 + i * 2.1));
      });
      squirrel.rotation.z = Math.sin(t * 1.6) * 0.03;
      lift.rotation.z = Math.sin(t * 0.9) * 0.035;
      lamp.rotation.y = Math.sin(t * 0.4) * 0.5;
    },
  };
}
