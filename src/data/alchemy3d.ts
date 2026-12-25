import * as THREE from "three";
import { bookPile, books, chain as makeChain, cornice, flame as makeFlame, hinge, Kit, moulding, mouldingGeometry, pipe as makePipe, place, PROFILE, rivets, rod, strip, turned, turnedLeg } from "../engine/props";
import { bricks, planks, seeded, worldUv } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { CAL_ORDER, DRAWER_CODE, INGOTS, PLANETS, RECIPE, SYMBOLS } from "./alchemy";

/**
 * 「마법사의 실험실」 3D 버전.
 * 이끼 낀 돌벽과 판석 바닥, 방 안을 떠도는 초록 연기.
 * 북쪽엔 증류기·끓는 유리병·솥이 놓인 작업대(색 구슬 서랍), 동쪽엔 행성 약병 선반과 약 찬장, 금속 표,
 * 서쪽엔 양팔저울·저울추 상자·실험 달력·금고, 남쪽엔 해 모양 구멍이 파인 철문과 마법책, 해골.
 *
 * 벽 방향: north local(x,z) → world(x, -3.5+z) / east → world(3.5-z, x) / west → world(-3.5+z, -x) / south → world(-x, 3.5-z)
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#dcae55", { metalness: 0.82, roughness: 0.28 });
const copper = () => mat("#c98255", { metalness: 0.75, roughness: 0.34 });
const iron = () => mat("#666b74", { surface: "iron", metalness: 0.65, roughness: 0.42 });
const wood = () => mat("#8a5f3e", { surface: "wood", roughness: 0.52 });
const darkWood = () => mat("#5f4029", { surface: "wood", roughness: 0.6 });
const parchment = "#f3e7c9";
const glass = (color = "#d6f0e6") => mat(color, { transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
const liquid = (color: string, glow = 0.35) => mat(color, { emissive: color, emissiveIntensity: glow, roughness: 0.2 });

const smokeTex = canvasTexture(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(176,255,196,0.5)");
  grad.addColorStop(1, "rgba(176,255,196,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
});

/** 글자 한 판 (가운데 정렬) */
function labelTex(text: string, w: number, h: number, bg: string, color: string, font: string) {
  return canvasTexture(w * 3, h * 3, (g) => {
    g.scale(3, 3);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

function plane(w: number, h: number, tex: THREE.Texture, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.75 }));
  m.position.set(x, y, z);
  return m;
}

let stone: THREE.Material;
/** 벽 조각. 돌 무늬가 이어지도록 자리는 도형에 바로 담는다 */
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, stone);

const flames: THREE.Group[] = [];
/** 촛농이 흐른 초와 작은 받침 */
function candle(x: number, y: number, z: number, flameColor = "#9dff8a") {
  const g = new THREE.Group();
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(0.02, 0.0215, 0.14, 18), place(0, 0.078, 0), "#f6eedb");
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + x * 9;
    const l = 0.028 + ((i * 37) % 5) * 0.011;
    k.add(new THREE.CapsuleGeometry(0.0052, l, 4, 8), place(Math.cos(a) * 0.02, 0.146 - l / 2, Math.sin(a) * 0.02), "#fbf4e3");
  }
  k.add(new THREE.CylinderGeometry(0.0014, 0.0014, 0.014, 5), place(0, 0.154, 0), "#3a2a1c");
  g.add(k.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.42 })));
  g.add(turned([[0, 0], [0.045, 0], [0.05, 0.006], [0.046, 0.01], [0.027, 0.007], [0.025, 0.02], [0.022, 0.021]], brass(), 24));
  const warm = flameColor !== "#9dff8a";
  const fl = makeFlame(1, warm ? "#ffb347" : "#7dff8a", warm ? "#ffd27a" : "#b8ffa4");
  fl.position.y = 0.156;
  fl.traverse((o) => (o.userData.noPick = true));
  flames.push(fl);
  g.add(fl);
  g.position.set(x, y, z);
  return g;
}

/** 둥근 유리병 (바닥 중심 기준) */
function roundFlask(r: number, color: string) {
  const g = new THREE.Group();
  const s = (pts: [number, number][]) => pts.map(([a, b]) => [a * r, b * r] as [number, number]);
  const liq = turned(s([[0, 0.05], [0.44, 0.06], [0.76, 0.32], [0.92, 0.75], [0.95, 1.05], [0.9, 1.3], [0, 1.3]]), liquid(color), 30);
  const shell = turned(s([[0, 0], [0.48, 0.01], [0.82, 0.28], [0.98, 0.72], [1, 1.05], [0.92, 1.42], [0.68, 1.76], [0.4, 1.98], [0.29, 2.16], [0.27, 2.9], [0.36, 3.0], [0.36, 3.06], [0.28, 3.05]]), glass(), 32);
  shell.castShadow = false;
  // 유리에 맺힌 빛
  const shine = new THREE.Mesh(new THREE.SphereGeometry(r * 1.004, 10, 12, 2.15, 0.34, 0.95, 0.75), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
  shine.position.y = r * 1.03;
  g.add(liq, shell, shine);
  return g;
}

/** 약병 */
function bottle(color: string, sym: string) {
  const g = new THREE.Group();
  const body = turned([[0, 0], [0.058, 0], [0.064, 0.008], [0.064, 0.15], [0.058, 0.178], [0.03, 0.2], [0.024, 0.21]], mat(color, { roughness: 0.12, transparent: true, opacity: 0.94, emissive: color, emissiveIntensity: 0.16 }), 30);
  const neck = turned([[0.024, 0.208], [0.024, 0.25], [0.031, 0.254], [0.031, 0.264], [0.022, 0.266]], glass("#eaf6f0"), 22);
  const cork = turned([[0, 0.25], [0.021, 0.25], [0.024, 0.288], [0.02, 0.294], [0, 0.294]], mat("#c79a62", { surface: "stone", roughness: 0.95 }), 18);
  const lbl = plane(0.085, 0.085, labelTex(sym, 64, 64, parchment, "#3b2a1a", "44px serif"), 0, 0.088, 0.0655);
  const shine = new THREE.Mesh(new THREE.CylinderGeometry(0.0645, 0.0645, 0.12, 6, 1, true, -0.98, 0.2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42, depthWrite: false }));
  shine.position.y = 0.085;
  g.add(body, neck, cork, lbl, shine);
  return g;
}

/** 금속 덩어리 (기호 찍힘) */
function ingotMesh(sym: string) {
  const g = new THREE.Group();
  // 위가 좁은 금괴 모양
  const geo = new THREE.BoxGeometry(0.11, 0.035, 0.06);
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.86, p.getY(i), p.getZ(i) * 0.76);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat("#c3beb2", { metalness: 0.8, roughness: 0.3 }));
  m.position.y = 0.0175;
  m.castShadow = true;
  g.add(m);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.043, 0.043), mat("#ffffff", { map: labelTex(sym, 64, 64, "#b9b4a8", "#2a2a24", "48px serif"), roughness: 0.4 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.0358;
  g.add(top);
  return g;
}

/** 저울추 다섯 개 (바닥 중심) */
function weightRow() {
  const k = new Kit();
  [0.03, 0.04, 0.05, 0.06, 0.07].forEach((h, i) => {
    const r = 0.013 + i * 0.003;
    k.add(new THREE.LatheGeometry([[0, 0], [r, 0], [r * 1.08, h * 0.06], [r, h * 0.6], [r * 0.4, h * 0.7], [r * 0.34, h * 0.78], [r * 0.62, h * 0.88], [r * 0.5, h * 0.98], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 20), place(-0.08 + i * 0.04, 0, 0));
  });
  const g = new THREE.Group();
  g.add(k.mesh(brass()));
  return g;
}

/** 붉은 보석 (각진 면) */
function gem(glow: number) {
  const g = new THREE.LatheGeometry([[0, -0.088], [0.072, 0.012], [0.07, 0.022], [0.046, 0.05], [0, 0.052]].map(([r, y]) => new THREE.Vector2(r, y)), 9).toNonIndexed();
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat("#e04a42", { emissive: "#ff3a2a", emissiveIntensity: glow, roughness: 0.12 }));
}

export function createAlchemy3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  flames.length = 0;
  stone = bricks({ tones: ["#9a9b8e", "#8d9083", "#a6a698", "#858a7c"], gap: "#666a5d", brick: [0.46, 0.235], rough: 0.85, joint: 0.016, roughness: 0.92 });
  scene.background = new THREE.Color("#070b07");
  scene.fog = new THREE.Fog("#0c140c", 6, 14);

  scene.add(new THREE.HemisphereLight("#dfe6d2", "#6a604c", 1.0));
  const lamp = new THREE.PointLight("#ffd9a0", 9, 0, 1.6);
  lamp.position.set(0, 2.8, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp);
  // 천장 철 고리 등
  const lampG = new THREE.Group();
  const hoop = new Kit();
  hoop.add(new THREE.CylinderGeometry(0.345, 0.345, 0.04, 48, 1, true)).add(new THREE.CylinderGeometry(0.325, 0.325, 0.04, 48, 1, true)).add(new THREE.RingGeometry(0.325, 0.345, 48), place(0, 0.02, 0, [-Math.PI / 2, 0, 0])).add(new THREE.RingGeometry(0.325, 0.345, 48), place(0, -0.02, 0, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    hoop.add(rod([Math.cos(a) * 0.33, 0.01, Math.sin(a) * 0.33], [0, 0.27, 0], 0.006, 0.006, 8));
  }
  const hoopMat = iron();
  hoopMat.side = THREE.DoubleSide;
  lampG.add(hoop.mesh(hoopMat));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    lampG.add(candle(Math.cos(a) * 0.335, 0.02, Math.sin(a) * 0.335, "#ffcf7a"));
  }
  lampG.add(makeChain(0.24, iron(), 0.017).translateY(0.5));
  lampG.position.set(0, 2.7, 0);
  lampG.traverse((o) => (o.userData.noPick = true));
  scene.add(lampG);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), bricks({ tones: ["#928b7a", "#857f70", "#9e9785", "#7c7769"], gap: "#5a5548", brick: [0.58, 0.58], bond: false, rough: 0.5, polish: 0.25, joint: 0.014, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#7a5a3e", "#6d5037", "#866446", "#634832"], width: 0.24, roughness: 0.75 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  const beams = new Kit();
  for (const z of [-2.3, 0, 2.3]) beams.box(HALF * 2, 0.18, 0.2, 0, HEIGHT - 0.09, z);
  const beamMesh = beams.mesh(darkWood());
  beamMesh.userData.noPick = true;
  scene.add(beamMesh);
  // 바닥의 분필 연금술 원
  const circleTex = canvasTexture(1024, 1024, (g) => {
    g.scale(2, 2);
    g.strokeStyle = "rgba(236,250,226,0.85)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(256, 256, 230, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(256, 256, 190, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      g[i ? "lineTo" : "moveTo"](256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190);
    }
    g.stroke();
    g.fillStyle = "rgba(236,250,226,0.9)";
    g.font = "bold 40px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    SYMBOLS.forEach((s, i) => {
      const a = (i / 7) * Math.PI * 2;
      g.fillText(s, 256 + Math.cos(a) * 211, 256 + Math.sin(a) * 211);
    });
  });
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: circleTex, transparent: true, depthWrite: false }));
  chalk.rotation.x = -Math.PI / 2;
  chalk.position.y = 0.005;
  chalk.userData.noPick = true;
  scene.add(chalk);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.16), darkWood()));
    walls[name] = g;
    scene.add(g);
  }

  /* ───────── 북쪽: 작업대 ───────── */
  const north = walls.north;
  const bench = new THREE.Group();
  const topKit = new Kit();
  for (let i = 0; i < 4; i++) topKit.box(3.0, 0.075, 0.2095, 0, 0.9025, 0.13 + i * 0.2125);
  bench.add(topKit.mesh(mat("#9c6e48", { surface: "wood", roughness: 0.46 })));
  const bodyKit = new Kit();
  bodyKit.box(2.86, 0.8, 0.66, 0, 0.45, 0.38).box(2.94, 0.07, 0.72, 0, 0.035, 0.39).box(2.92, 0.045, 0.7, 0, 0.845, 0.39);
  for (const x of [-1.42, -0.42, 0.42, 1.42]) bodyKit.box(0.07, 0.76, 0.05, x, 0.45, 0.715);
  bench.add(bodyKit.mesh(darkWood()));
  const panelKit = new Kit();
  for (const x of [-0.92, 0.92]) for (const s of [-1, 1]) panelKit.add(mouldingGeometry(0.34, 0.56, PROFILE.bead, false, 1.1), place(x + s * 0.23, 0.45, 0.709)).box(0.33, 0.55, 0.014, x + s * 0.23, 0.45, 0.707);
  panelKit.add(mouldingGeometry(0.7, 0.3, PROFILE.bead, false, 1), place(0, 0.29, 0.709));
  bench.add(panelKit.mesh(wood()));
  const pulls = new Kit();
  for (const x of [-0.98, -0.86, 0.86, 0.98]) pulls.add(new THREE.SphereGeometry(0.02, 16, 12), place(x, 0.47, 0.74));
  bench.add(pulls.mesh(brass()));
  north.add(bench);

  // 색 구슬 서랍 (앞으로 미끄러져 나온다)
  const drawer = hotspot(new THREE.Group(), "drawer");
  drawer.add(box(0.7, 0.24, 0.6, wood(), 0, 0, 0)); // 서랍 상자
  drawer.add(box(0.74, 0.28, 0.03, mat("#a8683f", { surface: "wood", roughness: 0.44 }), 0, 0, 0.31, 0.008)); // 앞판
  drawer.add(moulding(0.68, 0.22, PROFILE.bead, brass(), false, 0.55).translateZ(0.323));
  drawer.add(box(0.26, 0.1, 0.02, brass(), 0, 0, 0.335, 0.008), rivets([-0.115, 0.115].flatMap((x) => [-0.036, 0.036].map((y) => [x, y, 0.345] as [number, number, number])), 0.006, iron()));
  const rings = new Kit();
  for (const x of [-0.27, 0.27]) rings.add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 18), place(x, 0.02, 0.33, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.03, 0.0048, 8, 24), place(x, -0.008, 0.343));
  drawer.add(rings.mesh(brass()));
  const beads = [0, 1, 2].map((i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 20, 14), mat("#dddddd", { surface: false, roughness: 0.2 }));
    b.position.set(-0.07 + i * 0.07, 0, 0.35);
    drawer.add(b);
    return b;
  });
  const drawerIngots = new THREE.Group();
  INGOTS.forEach((g, i) => {
    const m = ingotMesh(g.sym);
    m.position.set(-0.18 + i * 0.18, 0.12, 0);
    drawerIngots.add(m);
  });
  drawer.add(drawerIngots);
  drawer.add(hitBox(0.8, 0.34, 0.2, 0, 0, 0.3));
  drawer.position.set(0, 0.68, 0.45);
  north.add(drawer);

  // 증류기
  const alembic = hotspot(new THREE.Group(), "alembic");
  const retort = roundFlask(0.15, "#3f9e5a");
  retort.position.set(0, 0.115, 0);
  const tripod = new Kit();
  tripod.add(new THREE.TorusGeometry(0.088, 0.0085, 8, 32), place(0, 0.118, 0, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    tripod.add(rod([Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14], [Math.cos(a) * 0.088, 0.118, Math.sin(a) * 0.088], 0.0072, 0.0072, 8));
  }
  alembic.add(retort, tripod.mesh(iron()), turned([[0, 0], [0.05, 0], [0.055, 0.01], [0.045, 0.03], [0.02, 0.045], [0.016, 0.055], [0, 0.056]], brass(), 24));
  const cap = turned([[0.052, 0.0], [0.056, 0.02], [0.05, 0.05], [0.066, 0.09], [0.06, 0.13], [0.03, 0.16], [0.02, 0.17], [0, 0.17]], copper(), 28);
  cap.position.set(0, 0.52, 0);
  // 구불구불한 구리 관
  const coil: [number, number, number][] = [[0.0, 0.64, 0], [0.12, 0.69, 0], [0.25, 0.66, 0], [0.33, 0.58, 0]];
  for (let i = 0; i <= 30; i++) coil.push([0.4 + Math.cos(i * 0.72 + Math.PI) * 0.062, 0.55 - i * 0.0066, Math.sin(i * 0.72) * 0.062]);
  coil.push([0.5, 0.345, 0], [0.52, 0.32, 0], [0.52, 0.27, 0]);
  const tube = new Kit();
  tube.add(makePipe(coil, 0.0125, 200, 10));
  const tubeMesh = tube.mesh(copper());
  const receiver = roundFlask(0.09, "#7dff9a");
  receiver.position.set(0.52, 0, 0);
  alembic.add(cap, tubeMesh, receiver, hitBox(0.75, 0.6, 0.35, 0.25, 0.3, 0));
  alembic.position.set(-1.15, 0.94, 0.4);
  north.add(alembic);

  // 끓는 유리병 셋
  const flasks = hotspot(new THREE.Group(), "flasks");
  const rack = new Kit();
  rack.box(0.62, 0.022, 0.24, 0, 0.011, 0).box(0.62, 0.012, 0.2, 0, 0.134, 0);
  for (const x of [-0.29, 0.29]) for (const z of [-0.085, 0.085]) rack.add(rod([x, 0.02, z], [x, 0.134, z], 0.0075, 0.0075, 8));
  flasks.add(rack.mesh(iron()));
  const burners = new Kit();
  for (const x of [-0.18, 0, 0.18]) burners.add(new THREE.LatheGeometry([[0, 0.022], [0.036, 0.022], [0.038, 0.03], [0.02, 0.04], [0.012, 0.046], [0.012, 0.078], [0.015, 0.08], [0, 0.08]].map(([r, y]) => new THREE.Vector2(r, y)), 22), place(x, 0, 0));
  flasks.add(burners.mesh(brass()));
  const burnerFlames: THREE.Mesh[] = [];
  const bubbles: THREE.Mesh[] = [];
  [["#3f9e5a", 0.08], ["#6fe08a", 0.1], ["#2f7e4a", 0.08]].forEach(([c, r], i) => {
    const x = -0.18 + i * 0.18;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.05, 14), new THREE.MeshBasicMaterial({ color: "#8fc0ff", transparent: true, opacity: 0.85 }));
    fl.position.set(x, 0.104, 0);
    fl.userData.noPick = true;
    burnerFlames.push(fl);
    const fk = roundFlask(r as number, c as string);
    fk.position.set(x, 0.14, 0);
    flasks.add(fl, fk);
    for (let k = 0; k < 2; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), mat("#b6ffa8", { emissive: "#9dff8a", emissiveIntensity: 0.6, transparent: true, opacity: 0.7 }));
      b.userData.noPick = true;
      b.userData.x = x;
      b.userData.phase = i * 0.33 + k * 0.5;
      b.userData.top = 0.14 + (r as number) * 3.1;
      flasks.add(b);
      bubbles.push(b);
    }
  });
  flasks.add(hitBox(0.66, 0.45, 0.3, 0, 0.22, 0));
  flasks.position.set(-0.3, 0.94, 0.4);
  north.add(flasks);
  const flaskLight = new THREE.PointLight("#7dff9a", 2.2, 3.2, 1.5);
  flaskLight.position.set(-0.3, 1.45, 0.7);
  north.add(flaskLight);

  // 솥
  const cauldron = hotspot(new THREE.Group(), "cauldron");
  const pot = turned([[0, 0.035], [0.08, 0.036], [0.16, 0.062], [0.222, 0.12], [0.246, 0.19], [0.238, 0.25], [0.222, 0.275], [0.228, 0.29], [0.256, 0.298], [0.262, 0.31], [0.25, 0.318], [0.225, 0.3], [0.226, 0.2], [0.0, 0.1]], mat("#5b6068", { surface: "iron", metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide }), 44);
  const fittings = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    fittings.add(new THREE.CapsuleGeometry(0.017, 0.04, 4, 10), place(Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13));
  }
  fittings.add(new THREE.TorusGeometry(0.249, 0.0055, 8, 48), place(0, 0.19, 0, [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) fittings.add(new THREE.TorusGeometry(0.042, 0.0085, 8, 22), place(s * 0.27, 0.225, 0, [0, 0, 0]));
  const rim = fittings.mesh(brass());
  const brew = new THREE.Mesh(new THREE.CircleGeometry(0.226, 40), liquid("#5fb35f", 0.5));
  brew.rotation.x = -Math.PI / 2;
  brew.position.y = 0.268;
  const froth = new Kit();
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.4) / 13) * 0.18;
    froth.add(new THREE.SphereGeometry(0.012 + ((i * 7) % 5) * 0.005, 14, 8), place(Math.cos(a) * d, 0.267, Math.sin(a) * d).multiply(new THREE.Matrix4().makeScale(1, 0.55, 1)));
  }
  cauldron.add(froth.mesh(liquid("#a6e88e", 0.35)));
  cauldron.add(pot, rim, brew, hitBox(0.52, 0.32, 0.52, 0, 0.16, 0));
  cauldron.position.set(0.55, 0.94, 0.42);
  north.add(cauldron);

  // 막자사발
  const mortar = hotspot(new THREE.Group(), "mortar");
  const bowl = turned([[0, 0], [0.055, 0], [0.06, 0.008], [0.045, 0.02], [0.05, 0.03], [0.085, 0.06], [0.096, 0.1], [0.1, 0.112], [0.09, 0.115], [0.076, 0.08], [0.04, 0.05], [0, 0.045]], mat("#dcd8cc", { surface: "marble", roughness: 0.4, side: THREE.DoubleSide }), 34);
  const pestle = turned([[0, 0], [0.018, 0.004], [0.024, 0.02], [0.016, 0.045], [0.011, 0.09], [0.013, 0.17], [0.018, 0.19], [0.012, 0.205], [0, 0.207]], mat("#cfcabd", { surface: "marble", roughness: 0.4 }), 20);
  pestle.position.set(-0.02, 0.055, 0);
  pestle.rotation.z = -0.55;
  mortar.add(bowl, pestle, hitBox(0.22, 0.24, 0.22, 0, 0.1, 0));
  mortar.position.set(1.2, 0.94, 0.45);
  north.add(mortar);

  // 연기 후드
  const hood = hotspot(new THREE.Group(), "hood");
  const coneGeo = new THREE.CylinderGeometry(0.2, 0.7, 0.6, 4, 1, true);
  worldUv(coneGeo);
  const flat = coneGeo.toNonIndexed(); // 네 면이 또렷하게 꺾이도록
  flat.computeVertexNormals();
  flat.userData.worldUv = true;
  const hoodMat = copper();
  hoodMat.side = THREE.DoubleSide;
  const hoodCone = new THREE.Mesh(flat, hoodMat);
  hoodCone.castShadow = true;
  hoodCone.rotation.y = Math.PI / 4;
  const trimKit = new Kit();
  for (const s of [-1, 1]) trimKit.box(1.02, 0.055, 0.03, 0, -0.29, s * 0.495).box(0.03, 0.055, 1.02, s * 0.495, -0.29, 0);
  trimKit.add(new THREE.TorusGeometry(0.168, 0.016, 10, 36), place(0, 0.3, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.163, 0.012, 10, 36), place(0, 0.62, 0, [Math.PI / 2, 0, 0]));
  const nails: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) nails.push([-0.44 + i * 0.11, -0.29, 0.512]);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.8, 32), copper());
  flue.position.y = 0.65;
  hood.add(hoodCone, trimKit.mesh(brass()), rivets(nails, 0.0095, brass()), flue);
  hood.position.set(-0.3, 2.35, 0.5);
  hood.traverse((o) => (o.castShadow = false)); // 천장 등에서 진 그림자가 벽에 초록 띠처럼 남는다
  north.add(hood);
  north.add(candle(1.35, 0.94, 0.25), candle(-1.4, 0.94, 0.2));
  // 벽 선반: 책과 단지
  const wallShelf = new THREE.Group();
  const boards = new Kit();
  boards.box(1.25, 0.045, 0.27, 0, 0, 0.135);
  for (const x of [-0.48, 0.48]) boards.box(0.045, 0.22, 0.045, x, -0.13, 0.025).box(0.04, 0.04, 0.2, x, -0.045, 0.12).add(rod([x, -0.2, 0.04], [x, -0.05, 0.2], 0.014, 0.014, 8));
  wallShelf.add(boards.mesh(wood()));
  wallShelf.add(books(-0.58, 0.02, 0.0225, 0.02, { seed: 12, max: 0.34, depth: 0.2, tones: ["#7a4a38", "#4d6a58", "#6a5a86", "#9a7a48", "#4a5f7d"] }));
  const pile = bookPile(2, 5);
  pile.position.set(0.21, 0.0225, 0.14);
  wallShelf.add(pile, candle(0.21, 0.112, 0.13));
  wallShelf.add(turned([[0, 0], [0.07, 0], [0.085, 0.03], [0.088, 0.1], [0.06, 0.15], [0.05, 0.165], [0.06, 0.18], [0.045, 0.19], [0.02, 0.2], [0.018, 0.215], [0, 0.22]], mat("#7f9a86", { surface: "clay", roughness: 0.4 }), 30).translateX(0.46).translateY(0.0225).translateZ(0.14));
  wallShelf.position.set(2.45, 1.75, 0);
  wallShelf.traverse((o) => (o.userData.noPick = true));
  north.add(wallShelf);
  // 들보에 매달아 말리는 풀 다발
  const herbs = new Kit();
  const hr = seeded(14);
  for (const [x, len, tone] of [[-2.75, 0.5, "#7f9a5a"], [-2.35, 0.42, "#a08a5e"], [-1.95, 0.55, "#6f8f62"]] as [number, number, string][]) {
    herbs.add(rod([x, HEIGHT - 0.16, 0.36], [x, 2.62, 0.36], 0.0035, 0.0035, 5), null, "#b79a68");
    herbs.add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), place(x, 2.61, 0.36), "#c9a46a");
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996;
      const d = 0.02 + hr() * 0.1;
      const tip: [number, number, number] = [x + Math.cos(a) * d, 2.6 - len * (0.7 + hr() * 0.3), 0.36 + Math.sin(a) * d];
      herbs.add(rod([x + Math.cos(a) * 0.012, 2.62, 0.36 + Math.sin(a) * 0.012], tip, 0.003, 0.002, 5), null, tone);
      for (let j = 0; j < 4; j++) {
        const t = 0.45 + j * 0.17;
        const c = new THREE.Color(tone).multiplyScalar(0.8 + hr() * 0.5);
        herbs.add(new THREE.SphereGeometry(0.017, 7, 5), place(x + Math.cos(a) * d * t, 2.62 + (tip[1] - 2.62) * t, 0.36 + Math.sin(a) * d * t, [hr() * 3, hr() * 3, 0]).multiply(new THREE.Matrix4().makeScale(0.55, 1.5, 0.3)), c);
      }
    }
  }
  const herbMesh = herbs.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.9 }));
  herbMesh.userData.noPick = true;
  north.add(herbMesh);

  /* ───────── 동쪽: 약병 선반·약 찬장·금속 표 ───────── */
  const east = walls.east;
  const chart = hotspot(new THREE.Group(), "chart");
  const chartTex = canvasTexture(1260, 1140, (g) => {
    g.scale(3, 3);
    g.fillStyle = parchment;
    g.fillRect(0, 0, 420, 380);
    g.strokeStyle = "#6b4a14";
    g.lineWidth = 6;
    g.strokeRect(6, 6, 408, 368);
    g.fillStyle = "#3b2a1a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 28px serif";
    g.fillText("금속 표", 210, 34);
    g.font = "bold 16px sans-serif";
    ["기호", "금속", "행성", "요일", "번호"].forEach((h, i) => g.fillText(h, 50 + i * 80, 70));
    PLANETS.forEach((p, r) => {
      const y = 108 + r * 38;
      g.font = "30px serif";
      g.fillText(p.sym, 50, y);
      g.font = "20px sans-serif";
      g.fillText(p.metal, 130, y);
      g.fillText(p.planet, 210, y);
      g.fillText(p.day + "요일", 290, y);
      g.fillText(String(p.no), 370, y);
    });
  });
  chart.add(box(1.32, 1.2, 0.02, darkWood(), 0, 0, 0.012), moulding(1.28, 1.16, PROFILE.gilt, wood(), false, 0.9).translateZ(0.016));
  chart.add(plane(1.28, 1.16, chartTex, 0, 0, 0.0235));
  chart.position.set(-1.7, 1.65, 0);
  east.add(chart);

  // 약병 선반 (위) + 약 찬장 (아래)
  const SX = 0.75;
  const shelfG = new THREE.Group();
  shelfG.add(box(1.5, 1.0, 0.03, mat("#a98a66", { surface: "wood", roughness: 0.7 }), 0, 1.45, 0.02)); // 뒤판
  const shelfKit = new Kit();
  for (const y of [1.0, 1.45, 1.95]) shelfKit.box(1.5, 0.04, 0.32, 0, y, 0.16);
  for (const x of [-0.75, 0.75]) shelfKit.box(0.045, 1.0, 0.33, x, 1.45, 0.165);
  shelfKit.box(1.62, 0.04, 0.38, 0, 1.99, 0.18).box(1.56, 0.05, 0.35, 0, 2.03, 0.165);
  shelfG.add(shelfKit.mesh(wood()));
  // 윗칸엔 먼지 쌓인 단지들 (조사 X)
  const crocks = new Kit();
  const crockShapes: [number, number][][] = [
    [[0, 0], [0.062, 0], [0.075, 0.03], [0.075, 0.11], [0.05, 0.15], [0.055, 0.16], [0.04, 0.17], [0.015, 0.185], [0, 0.2]],
    [[0, 0], [0.05, 0], [0.058, 0.02], [0.058, 0.19], [0.062, 0.2], [0.062, 0.225], [0.02, 0.235], [0.016, 0.25], [0, 0.252]],
    [[0, 0], [0.045, 0], [0.08, 0.06], [0.07, 0.12], [0.03, 0.16], [0.025, 0.2], [0.035, 0.21], [0, 0.212]],
  ];
  for (let i = 0; i < 5; i++) crocks.add(new THREE.LatheGeometry(crockShapes[[0, 1, 2, 1, 0][i]].map(([r, y]) => new THREE.Vector2(r, y)), 28), place(-0.55 + i * 0.275, 1.471, 0.17), ["#a9b7a0", "#c7ab82", "#8fa5a8", "#b99c93", "#9aa88a"][i]);
  shelfG.add(crocks.mesh(mat("#ffffff", { surface: "clay", vertexColors: true, roughness: 0.5 })));
  shelfG.position.set(SX, 0, 0);
  east.add(shelfG);
  // 일곱 약병
  SYMBOLS.forEach((sym, i) => {
    const color = LOCK_COLORS[PLANETS.find((p) => p.sym === sym)!.color][1];
    const b = hotspot(bottle(color, sym), "bottle", { i: String(i) });
    b.add(hitBox(0.17, 0.32, 0.17, 0, 0.15, 0));
    b.position.set(SX - 0.6 + i * 0.2, 1.02, 0.18);
    east.add(b);
  });
  const shelfLight = new THREE.PointLight("#c8ffd0", 1.4, 2.5, 1.5);
  shelfLight.position.set(SX, 1.8, 0.8);
  east.add(shelfLight);

  const cabinet = hotspot(new THREE.Group(), "cabinet");
  // 속이 빈 장 (문이 열리면 안이 보이게)
  cabinet.add(box(1.5, 0.9, 0.03, mat("#a98a66", { surface: "wood", roughness: 0.7 }), 0, 0.45, 0.015));
  const cabKit = new Kit();
  for (const x of [-0.735, 0.735]) cabKit.box(0.035, 0.9, 0.45, x, 0.45, 0.225);
  cabKit.box(1.5, 0.04, 0.45, 0, 0.88, 0.225).box(1.5, 0.06, 0.45, 0, 0.03, 0.225).box(1.6, 0.04, 0.52, 0, 0.92, 0.25).box(1.56, 0.07, 0.49, 0, 0.035, 0.24);
  cabinet.add(cabKit.mesh(wood()));
  const leaf = (s: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(s * 0.73, 0.46, 0.46);
    const w = mat("#9b6540", { surface: "wood", roughness: 0.44 });
    g.add(box(0.72, 0.8, 0.03, w, -s * 0.36, 0.01, 0.015), moulding(0.52, 0.6, PROFILE.bead, w, false, 1.1).translateX(-s * 0.36).translateY(0.01).translateZ(0.028));
    for (const y of [-0.28, 0.3]) g.add(hinge(brass(), 0.09).translateX(-s * 0.004).translateY(y).translateZ(0.028));
    g.add(turned([[0.012, 0], [0.01, 0.012], [0.021, 0.022], [0.02, 0.034], [0, 0.04]], brass(), 18).translateX(-s * 0.66).translateY(-0.12).translateZ(0.028).rotateX(Math.PI / 2));
    return g;
  };
  const leftDoor = leaf(-1);
  const rightDoor = leaf(1);
  const lockPlate = plane(0.3, 0.13, labelTex("? ? ? ?", 192, 84, "#f0cf7c", "#2a150e", "38px serif"), 0, 0.05, 0.048);
  lockPlate.position.x = -0.62;
  rightDoor.add(box(0.325, 0.155, 0.018, brass(), -0.62, 0.05, 0.038), lockPlate);
  cabinet.add(leftDoor, rightDoor);
  // 약 찬장 속 은빛 물약
  const reagent = new THREE.Group();
  reagent.add(turned([[0, 0], [0.06, 0], [0.068, 0.012], [0.066, 0.09], [0.045, 0.15], [0.022, 0.18], [0.02, 0.22], [0.028, 0.225], [0.028, 0.236], [0, 0.236]], mat("#e3eaf0", { metalness: 0.9, roughness: 0.12 }), 30));
  reagent.add(turned([[0, 0.23], [0.019, 0.23], [0.022, 0.262], [0, 0.268]], mat("#c79a62", { roughness: 0.9 }), 16));
  reagent.position.set(0, 0.06, 0.25);
  const reagentGlow = new THREE.PointLight("#cfe8ff", 0, 1.4, 1.5);
  reagentGlow.position.set(0, 0.5, 0.7);
  cabinet.add(reagent, reagentGlow);
  cabinet.add(hitBox(1.5, 0.9, 0.1, 0, 0.45, 0.5));
  cabinet.position.set(SX, 0, 0);
  east.add(cabinet);

  // 모래시계
  const hourglass = hotspot(new THREE.Group(), "hourglass");
  const plinth = new Kit();
  plinth.box(0.46, 0.68, 0.41, 0, 0.375, 0).box(0.54, 0.04, 0.49, 0, 0.73, 0).box(0.52, 0.06, 0.47, 0, 0.03, 0);
  plinth.add(mouldingGeometry(0.3, 0.46, PROFILE.bead, false, 1.1), place(0, 0.38, 0.203));
  hourglass.add(plinth.mesh(darkWood()));
  const hg = new THREE.Group();
  const frameKit = new Kit();
  for (const y of [0, 0.4]) frameKit.add(new THREE.CylinderGeometry(0.115, 0.122, 0.022, 36), place(0, y, 0)).add(new THREE.CylinderGeometry(0.1, 0.1, 0.016, 32), place(0, y + (y ? -0.018 : 0.018), 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    frameKit.add(rod([Math.cos(a) * 0.1, 0.01, Math.sin(a) * 0.1], [Math.cos(a) * 0.1, 0.39, Math.sin(a) * 0.1], 0.0072, 0.0072, 10)).add(new THREE.SphereGeometry(0.012, 12, 8), place(Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1));
  }
  const bulbs = turned([[0.03, 0.026], [0.07, 0.04], [0.081, 0.085], [0.066, 0.135], [0.025, 0.178], [0.009, 0.2], [0.025, 0.222], [0.066, 0.265], [0.081, 0.315], [0.07, 0.36], [0.03, 0.374]], glass(), 32);
  bulbs.castShadow = false;
  const grains = new Kit();
  grains.add(new THREE.LatheGeometry([[0, 0.028], [0.066, 0.036], [0.074, 0.062], [0.05, 0.078], [0, 0.112]].map(([r, y]) => new THREE.Vector2(r, y)), 28)).add(new THREE.LatheGeometry([[0, 0.202], [0.008, 0.204], [0.023, 0.224], [0.052, 0.254], [0.03, 0.258], [0, 0.248]].map(([r, y]) => new THREE.Vector2(r, y)), 28)).add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.1, 6), place(0, 0.155, 0));
  hg.add(frameKit.mesh(brass()), grains.mesh(mat("#eccd5a", { surface: "soil", roughness: 1 })), bulbs);
  hg.position.y = 0.765;
  hourglass.add(hg, hitBox(0.3, 0.45, 0.3, 0, 0.98, 0));
  hourglass.position.set(2.5, 0, 0.4);
  east.add(hourglass);

  // 천장 악어 인형 (방 안쪽으로 조금 떨어져 매달림)
  const croc = hotspot(new THREE.Group(), "crocodile");
  const cr = new Kit();
  const [hide, hideDark, belly] = ["#7d9a58", "#5e7a42", "#d8cf9a"];
  // 꼬리 끝에서 주둥이까지 한 번에 돌려 깎은 몸통 (y 축을 x 축으로 눕힌다)
  const spine: [number, number][] = [[-1.38, 0], [-1.3, 0.014], [-1.05, 0.036], [-0.8, 0.058], [-0.55, 0.088], [-0.3, 0.122], [0, 0.134], [0.25, 0.12], [0.4, 0.098], [0.52, 0.1], [0.62, 0.094], [0.7, 0.066], [0.82, 0.052], [0.96, 0.05], [1.02, 0.042], [1.05, 0.02], [1.055, 0]];
  const lay = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);
  const hideGeo = new THREE.LatheGeometry(spine.map(([y, r]) => new THREE.Vector2(r, y)), 28);
  cr.add(hideGeo, new THREE.Matrix4().makeScale(1, 0.72, 1).multiply(lay), hide);
  cr.add(new THREE.LatheGeometry(spine.slice(2, -2).map(([y, r]) => new THREE.Vector2(r * 0.96, y)), 24), place(0, -0.0125, 0).multiply(new THREE.Matrix4().makeScale(1, 0.7, 0.86)).multiply(lay), belly);
  // 등줄기 비늘
  for (let i = 0; i < 30; i++) {
    const x = -1.28 + i * 0.058;
    const r = spine.reduce((best, [y, q]) => (Math.abs(y - x) < Math.abs(best[0] - x) ? [y, q] : best), spine[0])[1];
    for (const s of x > -0.72 ? [-1, 0, 1] : [0]) cr.add(new THREE.ConeGeometry(0.014 + r * 0.09, 0.03 + r * 0.14, 5), place(x + (s ? 0.028 : 0), r * 0.72 * (s ? 0.9 : 1) + 0.008, s * r * 0.44, [s * 0.42, i, 0]), hideDark);
  }
  // 눈두덩 · 콧구멍 · 다리
  for (const s of [-1, 1]) {
    cr.add(new THREE.SphereGeometry(0.03, 16, 12), place(0.57, 0.072, s * 0.046), hide);
    cr.add(new THREE.SphereGeometry(0.0155, 14, 10), place(0.585, 0.078, s * 0.062), "#ffd95c");
    cr.add(new THREE.SphereGeometry(0.0085, 10, 8), place(0.592, 0.08, s * 0.072), "#17120e");
    cr.add(new THREE.SphereGeometry(0.0125, 12, 8), place(1.0, 0.036, s * 0.018), hideDark);
    for (let i = 0; i < 9; i++) cr.add(new THREE.ConeGeometry(0.0068, 0.02, 6), place(0.7 + i * 0.038, -0.004 - i * 0.0008, s * (0.063 - i * 0.0016), [Math.PI, 0, 0]), "#fff8e6");
    for (const [x, lean] of [[0.24, 0.3], [-0.36, -0.35]]) {
      cr.add(new THREE.CapsuleGeometry(0.03, 0.1, 5, 12), place(x + lean * 0.05, -0.085, s * 0.14, [s * -0.6, 0, lean]), hide);
      cr.add(new THREE.SphereGeometry(0.032, 14, 10), place(x + lean * 0.11 + 0.02, -0.145, s * 0.18).multiply(new THREE.Matrix4().makeScale(1.4, 0.45, 1)), hide);
      for (let k = -1; k <= 1; k++) cr.add(new THREE.ConeGeometry(0.0065, 0.022, 6), place(x + lean * 0.11 + 0.066, -0.15, s * 0.18 + k * 0.018, [0, 0, -Math.PI / 2]), "#efe6d0");
    }
  }
  croc.add(cr.mesh(mat("#ffffff", { surface: "leather", vertexColors: true, roughness: 0.62 })));
  const ropes = new Kit();
  for (const x of [-0.36, 0.34]) ropes.add(rod([x, 0.06, 0], [x, 0.5, 0], 0.0075, 0.0075, 8)).add(new THREE.TorusGeometry(0.128, 0.0085, 8, 32), new THREE.Matrix4().makeScale(1, 0.76, 1).setPosition(x, 0, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)));
  croc.add(ropes.mesh(mat("#c7a36c", { surface: "rope", roughness: 1 })));
  croc.add(hitBox(2.0, 0.3, 0.35, -0.1, 0, 0));
  croc.position.set(-1.6, 2.7, 0.9);
  east.add(croc);

  /* ───────── 서쪽: 달력·저울·저울추 상자·금고 ───────── */
  const west = walls.west;
  const calendar = hotspot(new THREE.Group(), "calendar");
  const calTex = canvasTexture(1260, 900, (g) => {
    g.scale(3, 3);
    g.fillStyle = parchment;
    g.fillRect(0, 0, 420, 300);
    g.strokeStyle = "#6b4a14";
    g.lineWidth = 6;
    g.strokeRect(6, 6, 408, 288);
    g.fillStyle = "#3b2a1a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 26px serif";
    g.fillText("실험 기록 · 지난 주", 210, 40);
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    days.forEach((d, i) => {
      const x = 30 + i * 52 + 26;
      g.fillStyle = "#3b2a1a";
      g.font = "22px sans-serif";
      g.fillText(d, x, 90);
      g.strokeStyle = "#6b4a14";
      g.lineWidth = 2;
      g.strokeRect(x - 24, 108, 48, 70);
      const mark = CAL_ORDER.indexOf(d);
      if (mark >= 0) {
        g.strokeStyle = "#8a2a2a";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, 143, 18, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "#8a2a2a";
        g.font = "bold 22px sans-serif";
        g.fillText(String(mark + 1), x, 144);
      }
    });
    g.fillStyle = "#6b4a14";
    g.font = "18px sans-serif";
    g.fillText("숫자 = 실험한 순서", 210, 220);
  });
  calendar.add(box(0.88, 0.64, 0.014, darkWood(), 0, 0, 0.009), moulding(0.86, 0.62, PROFILE.plain, wood(), false, 0.9).translateZ(0.008));
  calendar.add(plane(0.86, 0.62, calTex, 0, 0, 0.0175));
  calendar.position.set(2.1, 1.75, 0);
  west.add(calendar);

  const table = new THREE.Group();
  const tk = new Kit();
  for (let i = 0; i < 4; i++) tk.box(1.6, 0.05, 0.197, 0, 0.855, 0.15 + i * 0.2);
  table.add(tk.mesh(mat("#9c6e48", { surface: "wood", roughness: 0.46 })));
  const apronKit = new Kit();
  apronKit.box(1.44, 0.11, 0.03, 0, 0.775, 0.8).box(1.44, 0.11, 0.03, 0, 0.775, 0.1).box(0.03, 0.11, 0.68, -0.72, 0.775, 0.45).box(0.03, 0.11, 0.68, 0.72, 0.775, 0.45).box(1.4, 0.03, 0.05, 0, 0.17, 0.45);
  for (const x of [-0.71, 0.71]) apronKit.box(0.05, 0.03, 0.62, x, 0.17, 0.45);
  table.add(apronKit.mesh(darkWood()));
  for (const x of [-0.71, 0.71]) for (const z of [0.12, 0.78]) table.add(turnedLeg(0.83, 0.042, darkWood()).translateX(x).translateZ(z));
  table.position.set(0.5, 0, 0);
  west.add(table);

  // 양팔저울
  const scale = hotspot(new THREE.Group(), "scale");
  scale.add(box(0.34, 0.035, 0.22, wood(), 0, 0.0175, 0, 0.012));
  scale.add(turned([[0, 0.035], [0.06, 0.035], [0.064, 0.045], [0.04, 0.06], [0.018, 0.08], [0.024, 0.1], [0.013, 0.13], [0.012, 0.4], [0.02, 0.43], [0.013, 0.46], [0.016, 0.54], [0.022, 0.555], [0.01, 0.575], [0.017, 0.595], [0, 0.612]], brass(), 26));
  const beam = new THREE.Group();
  beam.position.y = 0.52;
  const bk = new Kit();
  for (const s of [-1, 1]) bk.add(rod([0, 0, 0], [s * 0.33, 0, 0], 0.013, 0.007, 12)).add(makePipe([[s * 0.02, 0.05, 0], [s * 0.1, 0.026, 0], [s * 0.2, 0.012, 0], [s * 0.3, 0.004, 0]], 0.0042, 24, 8)).add(new THREE.SphereGeometry(0.0125, 14, 10), place(s * 0.335, 0, 0));
  bk.add(new THREE.CylinderGeometry(0.024, 0.024, 0.034, 22), place(0, 0, 0, [Math.PI / 2, 0, 0])).add(new THREE.ConeGeometry(0.006, 0.12, 8), place(0, -0.07, 0.024, [Math.PI, 0, 0]));
  beam.add(bk.mesh(brass()));
  const pans: THREE.Group[] = [-0.33, 0.33].map((x) => {
    const p = new THREE.Group();
    p.position.set(x, 0, 0);
    const hang = new THREE.Group(); // 기울어도 접시는 수평으로
    const pk = new Kit();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      pk.add(rod([0, -0.01, 0], [Math.cos(a) * 0.108, -0.256, Math.sin(a) * 0.108], 0.0022, 0.0022, 6));
    }
    pk.add(new THREE.TorusGeometry(0.011, 0.0028, 6, 16), place(0, -0.008, 0));
    hang.add(pk.mesh(brass()));
    const dishMat = brass();
    dishMat.side = THREE.DoubleSide;
    const dish = turned([[0, -0.286], [0.05, -0.284], [0.09, -0.272], [0.112, -0.256], [0.115, -0.252], [0.11, -0.252], [0.088, -0.268], [0.05, -0.279], [0, -0.281]], dishMat, 34);
    hang.add(dish);
    p.add(hang);
    beam.add(p);
    return hang;
  });
  scale.add(beam);
  const panIngots = new THREE.Group();
  INGOTS.forEach((g, i) => {
    const m = ingotMesh(g.sym);
    m.scale.setScalar(0.6);
    m.position.set(-0.05 + i * 0.05, 0, (i % 2) * 0.03 - 0.015);
    m.rotation.y = i * 0.6;
    panIngots.add(m);
  });
  panIngots.position.y = -0.278;
  pans[0].add(panIngots);
  const panWeights = weightRow();
  panWeights.scale.setScalar(0.7);
  panWeights.position.y = -0.278;
  pans[1].add(panWeights);
  scale.add(hitBox(0.85, 0.6, 0.3, 0, 0.3, 0));
  scale.position.set(0.25, 0.88, 0.45);
  west.add(scale);

  // 저울추 상자 (번호판)
  const weightBox = hotspot(new THREE.Group(), "weightBox");
  weightBox.add(box(0.3, 0.1, 0.2, mat("#a8683f", { surface: "wood", roughness: 0.44 }), 0, 0.05, 0, 0.006));
  const guard = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) guard.box(0.026, 0.104, 0.026, x * 0.14, 0.051, z * 0.09);
  weightBox.add(guard.mesh(brass()));
  const keypadTex = canvasTexture(288, 288, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#2c3036";
    g.fillRect(0, 0, 96, 96);
    g.fillStyle = "#d5d2c8";
    for (let i = 0; i < 12; i++) g.fillRect(12 + (i % 3) * 26, 10 + Math.floor(i / 3) * 21, 20, 15);
  });
  weightBox.add(box(0.092, 0.092, 0.008, brass(), 0, 0.05, 0.101), plane(0.08, 0.08, keypadTex, 0, 0.05, 0.1055));
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.1, -0.1);
  boxLid.add(box(0.312, 0.03, 0.212, mat("#b67448", { surface: "wood", roughness: 0.42 }), 0, 0.015, 0.1, 0.008), box(0.05, 0.03, 0.012, brass(), 0, 0.008, 0.209));
  weightBox.add(boxLid);
  const boxWeights = weightRow();
  boxWeights.scale.setScalar(0.65);
  boxWeights.position.set(0, 0.1, 0);
  weightBox.add(boxWeights);
  weightBox.add(hitBox(0.34, 0.2, 0.26, 0, 0.08, 0));
  weightBox.position.set(0.95, 0.88, 0.5);
  west.add(weightBox);

  // 금고
  const safe = hotspot(new THREE.Group(), "safe");
  const SW = 1.0, SH = 1.3, SD = 0.8;
  const steel = mat("#6d7681", { metalness: 0.62, roughness: 0.4 });
  const shell = new Kit();
  shell.box(SW, SH, 0.05, 0, SH / 2 + 0.08, 0.025);
  for (const s of [-1, 1]) shell.box(0.05, SH, SD, s * (SW / 2 - 0.025), SH / 2 + 0.08, SD / 2);
  shell.box(SW, 0.05, SD, 0, SH + 0.055, SD / 2).box(SW, 0.05, SD, 0, 0.105, SD / 2).box(SW - 0.1, 0.03, SD - 0.1, 0, 0.7, SD / 2);
  safe.add(shell.mesh(steel));
  // 놋빛 모서리 띠와 둥근 발
  const edgeKit = new Kit();
  for (const s of [-1, 1]) {
    edgeKit.box(0.045, SH + 0.01, 0.012, s * (SW / 2 - 0.02), SH / 2 + 0.08, SD - 0.002).box(0.012, SH + 0.01, 0.045, s * (SW / 2 + 0.001), SH / 2 + 0.08, SD - 0.02);
    edgeKit.box(0.012, 0.045, SD, s * (SW / 2 + 0.001), SH + 0.06, SD / 2).box(0.012, 0.045, SD, s * (SW / 2 + 0.001), 0.1, SD / 2);
    for (const z of [0.1, SD - 0.1]) edgeKit.add(new THREE.SphereGeometry(0.05, 18, 12), place(s * (SW / 2 - 0.09), 0.045, z).multiply(new THREE.Matrix4().makeScale(1, 0.85, 1)));
  }
  edgeKit.box(SW + 0.012, 0.012, 0.045, 0, SH + 0.081, SD - 0.02);
  safe.add(edgeKit.mesh(brass()));
  const safeDoor = new THREE.Group();
  safeDoor.position.set(SW / 2, SH / 2 + 0.08, SD);
  safeDoor.add(box(SW, SH, 0.08, mat("#7c8692", { metalness: 0.6, roughness: 0.36 }), -SW / 2, 0, 0.04, 0.014));
  safeDoor.add(moulding(SW - 0.2, SH - 0.2, PROFILE.bead, brass(), false, 1).translateX(-SW / 2).translateZ(0.077));
  safeDoor.add(rivets([-0.055, -SW / 2, -SW + 0.055].flatMap((x) => [-0.59, -0.2, 0.2, 0.59].map((y) => [x, y, 0.08] as [number, number, number])).filter(([x, y]) => x !== -SW / 2 || Math.abs(y) > 0.5), 0.014, brass()));
  for (const y of [-0.42, 0.42]) safeDoor.add(hinge(brass(), 0.16).translateX(0.008).translateY(y).translateZ(0.07));
  const dialTex = canvasTexture(512, 512, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#2b2d31";
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#e8dcc0";
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      g.lineWidth = i % 5 ? 1 : 2.5;
      g.beginPath();
      g.moveTo(64 + Math.sin(a) * (i % 5 ? 52 : 46), 64 - Math.cos(a) * (i % 5 ? 52 : 46));
      g.lineTo(64 + Math.sin(a) * 60, 64 - Math.cos(a) * 60);
      g.stroke();
    }
    g.fillStyle = "#55595f";
    g.beginPath();
    g.arc(64, 64, 20, 0, Math.PI * 2);
    g.fill();
  });
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 48), [mat("#9aa1a8", { surface: false, metalness: 0.7, roughness: 0.35 }), mat("#ffffff", { map: dialTex, roughness: 0.4 }), steel]);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(-SW / 2, 0.1, 0.1);
  // 다이얼 손잡이와 배의 키 같은 돌림 손잡이
  const knobKit = new Kit();
  knobKit.add(new THREE.TorusGeometry(0.134, 0.0085, 10, 48), place(-SW / 2, 0.1, 0.094));
  const [hx, hy] = [-SW / 2, -0.24];
  knobKit.add(new THREE.CylinderGeometry(0.036, 0.044, 0.05, 24), place(hx, hy, 0.1, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.085, 0.0085, 10, 36), place(hx, hy, 0.118));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    knobKit.add(rod([hx, hy, 0.118], [hx + Math.cos(a) * 0.118, hy + Math.sin(a) * 0.118, 0.118], 0.0085, 0.0085, 10)).add(new THREE.SphereGeometry(0.0145, 14, 10), place(hx + Math.cos(a) * 0.122, hy + Math.sin(a) * 0.122, 0.118));
  }
  const grip = turned([[0.034, 0], [0.036, 0.018], [0.028, 0.026], [0, 0.028]], brass(), 24);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(-SW / 2, 0.1, 0.12);
  safeDoor.add(dial, grip, knobKit.mesh(brass()));
  safe.add(safeDoor);
  const redStone = gem(0.7);
  redStone.position.set(0, 0.82, 0.4);
  safe.add(turned([[0, 0.715], [0.07, 0.715], [0.075, 0.725], [0.045, 0.74], [0.035, 0.75], [0, 0.75]], brass(), 26).translateZ(0.4));
  const stoneGlow = new THREE.PointLight("#ff6a5a", 0, 1.8, 1.5);
  stoneGlow.position.set(0, 0.9, 0.7);
  safe.add(redStone, stoneGlow);
  safe.add(hitBox(SW + 0.05, SH, 0.2, 0, SH / 2 + 0.08, SD + 0.05));
  safe.position.set(-1.6, 0, 0);
  west.add(safe);

  // 금고 위 부엉이 박제
  const owl = hotspot(new THREE.Group(), "owl");
  const ok = new Kit();
  const [plume1, plume2, cream] = ["#a97f55", "#8a6340", "#efdcb8"];
  ok.add(new THREE.SphereGeometry(0.145, 28, 20), place(0, 0.205, 0).multiply(new THREE.Matrix4().makeScale(1, 1.22, 0.92)), plume1);
  ok.add(new THREE.SphereGeometry(0.128, 28, 18), place(0, 0.345, 0.012).multiply(new THREE.Matrix4().makeScale(1.08, 0.86, 0.95)), plume1);
  // 가슴 깃털은 비늘처럼 겹친다
  for (let r = 0; r < 6; r++)
    for (let i = 0; i < 7; i++) {
      const a = (i - 3 + (r % 2) * 0.5) * 0.24;
      const y = 0.13 + r * 0.032;
      const rr = 0.136 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.205) / 0.177) ** 2));
      ok.add(new THREE.SphereGeometry(0.02, 12, 8), place(Math.sin(a) * rr, y, Math.cos(a) * rr * 0.92 + 0.004, [0.35, a, 0]).multiply(new THREE.Matrix4().makeScale(0.92, 1.25, 0.4)), (r + i) % 2 ? cream : "#dcc295");
    }
  for (const s of [-1, 1]) {
    // 날개 · 귀 깃 · 얼굴판 · 발
    ok.add(new THREE.SphereGeometry(0.1, 20, 16), place(s * 0.125, 0.195, -0.01, [0.12, s * 0.25, s * 0.12]).multiply(new THREE.Matrix4().makeScale(0.42, 1.32, 0.86)), plume2);
    ok.add(new THREE.ConeGeometry(0.028, 0.1, 14), place(s * 0.085, 0.45, 0.012, [0.1, 0, -s * 0.42]), plume2);
    ok.add(new THREE.SphereGeometry(0.057, 22, 14), place(s * 0.052, 0.352, 0.098, [0, s * 0.3, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.4)), cream);
    for (const d of [-1, 0, 1]) ok.add(new THREE.CapsuleGeometry(0.009, 0.026, 4, 8), place(s * 0.052 + d * 0.019, 0.045, 0.105, [Math.PI / 2, 0, 0]), "#e0a040");
  }
  ok.add(new THREE.ConeGeometry(0.016, 0.044, 14), place(0, 0.325, 0.137, [Math.PI - 0.3, 0, 0]), "#e8a83c");
  owl.add(ok.mesh(mat("#ffffff", { surface: "velvet", vertexColors: true, roughness: 0.95 })));
  const eyesKit = new Kit();
  for (const s of [-1, 1]) {
    eyesKit.add(new THREE.SphereGeometry(0.03, 20, 14), place(s * 0.055, 0.352, 0.113, [0, s * 0.3, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.45)), "#ffcf4a");
    eyesKit.add(new THREE.SphereGeometry(0.0165, 16, 12), place(s * 0.0575, 0.352, 0.1225, [0, s * 0.3, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.45)), "#17120e");
    eyesKit.add(new THREE.SphereGeometry(0.0052, 10, 8), place(s * 0.0575 + 0.007, 0.36, 0.1285), "#ffffff");
  }
  owl.add(eyesKit.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.12 })));
  owl.add(turned([[0, 0], [0.17, 0], [0.178, 0.008], [0.17, 0.028], [0.15, 0.036], [0, 0.036]], wood(), 34));
  owl.position.set(-1.6, SH + 0.08, 0.4);
  owl.rotation.y = 0.4; // 저울 쪽을 본다
  west.add(owl);
  const westLight = new THREE.PointLight("#ffd9a0", 1.8, 4, 1.5);
  westLight.position.set(0.3, 2.2, 1.4);
  west.add(westLight);

  /* ───────── 남쪽: 문·마법책·해골·로브 ───────── */
  const south = walls.south;
  const DW = 1.2, DH = 2.4;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  const jambs = new Kit();
  const jr = seeded(6);
  const tone = () => new THREE.Color().setScalar(0.86 + jr() * 0.26);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) jambs.box(i % 2 ? 0.2 : 0.27, DH / 8 - 0.006, 0.2, s * (DW / 2 + (i % 2 ? 0.1 : 0.135)), (DH / 8) * (i + 0.5), 0.05, tone());
  for (let i = 0; i < 5; i++) jambs.box(i === 2 ? 0.34 : 0.32, i === 2 ? 0.36 : 0.28, i === 2 ? 0.26 : 0.21, (i - 2) * 0.334, DH + (i === 2 ? 0.17 : 0.14), 0.05, tone());
  south.add(jambs.mesh(mat("#b5b1a0", { surface: "stone", vertexColors: true, roughness: 0.85 })));
  // 문 너머: 물에 비친 푸른 통로
  const beyond = new THREE.Group();
  beyond.add(box(DW, 0.02, 3, mat("#2b6a80", { emissive: "#16465a", roughness: 0.06, metalness: 0.2 }), 0, 0.01, -1.5));
  const tunnel = mat("#6f8f98", { surface: "stone", roughness: 0.9 });
  beyond.add(box(0.1, DH, 3, tunnel, -DW / 2 - 0.05, DH / 2, -1.55), box(0.1, DH, 3, tunnel, DW / 2 + 0.05, DH / 2, -1.55), box(DW + 0.2, 0.1, 3, tunnel, 0, DH + 0.05, -1.55));
  const glowEnd = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 256, (g) => {
    const f = g.createRadialGradient(64, 130, 8, 64, 130, 150);
    f.addColorStop(0, "#eafcff");
    f.addColorStop(0.4, "#8ed6e8");
    f.addColorStop(1, "#1f5468");
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 256);
  }), toneMapped: false }));
  glowEnd.position.set(0, DH / 2, -3);
  beyond.add(glowEnd);
  const beyondLight = new THREE.PointLight("#6ac8e0", 0, 4, 1.5);
  beyondLight.position.set(0, 1.6, -1.4);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  const slabKit = new Kit();
  for (let i = 0; i < 6; i++) slabKit.box(DW / 6 - 0.005, DH, 0.075, (DW / 6) * (i + 0.5), DH / 2, 0);
  slabKit.box(DW - 0.02, DH - 0.02, 0.03, DW / 2, DH / 2, 0);
  doorHinge.add(slabKit.mesh(mat("#7a5338", { surface: "wood", roughness: 0.55 })));
  const bandKit = new Kit();
  const doorNails: [number, number, number][] = [];
  for (const y of [0.4, 1.12, 2.08]) {
    bandKit.box(DW - 0.12, 0.085, 0.016, DW / 2 - 0.05, y, 0.043).add(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 4), place(DW - 0.12, y, 0.043, [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 6; i++) doorNails.push([0.07 + i * 0.19, y, 0.052]);
  }
  for (const y of [0.4, 1.12, 2.08]) bandKit.add(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 16), place(0.004, y, 0.042));
  doorHinge.add(bandKit.mesh(iron()), rivets(doorNails, 0.0145, mat("#a9b0b8", { metalness: 0.75, roughness: 0.32 })));
  // 해 모양 홈
  const sunKit = new Kit();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const long = i % 2 === 0;
    sunKit.add(new THREE.ConeGeometry(long ? 0.026 : 0.018, long ? 0.095 : 0.06, 4), place(DW / 2 + Math.cos(a) * (long ? 0.205 : 0.19), 1.6 + Math.sin(a) * (long ? 0.205 : 0.19), 0.05, [0, 0, a - Math.PI / 2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.42)));
  }
  sunKit.add(new THREE.TorusGeometry(0.152, 0.018, 12, 48), place(DW / 2, 1.6, 0.052));
  const recessTex = labelTex("☉", 128, 128, "#241c14", "#e6b95e", "80px serif");
  const recess = new THREE.Mesh(new THREE.CircleGeometry(0.145, 44), mat("#ffffff", { map: recessTex, roughness: 0.5 }));
  recess.position.set(DW / 2, 1.6, 0.046);
  const recessRing = sunKit.mesh(brass());
  const doorStone = gem(0.9);
  doorStone.position.set(DW / 2, 1.6, 0.09);
  const pull = new Kit();
  pull.add(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 24), place(DW - 0.13, 1.33, 0.045, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.062, 0.0115, 10, 28), place(DW - 0.13, 1.268, 0.068)).add(new THREE.SphereGeometry(0.02, 14, 10), place(DW - 0.13, 1.33, 0.06));
  const knob = pull.mesh(brass());
  doorHinge.add(recess, recessRing, doorStone, knob);
  door.add(doorHinge);
  south.add(door);

  // 책 받침대와 마법책
  const grimoire = hotspot(new THREE.Group(), "grimoire");
  grimoire.add(turned([[0, 0.05], [0.13, 0.05], [0.14, 0.07], [0.1, 0.1], [0.055, 0.14], [0.075, 0.2], [0.05, 0.27], [0.045, 0.6], [0.075, 0.72], [0.045, 0.82], [0.06, 0.94], [0.1, 0.99], [0, 1.0]], wood(), 34));
  const footKit = new Kit();
  footKit.box(0.52, 0.05, 0.42, 0, 0.025, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) footKit.add(new THREE.SphereGeometry(0.03, 14, 10), place(x * 0.24, 0.02, z * 0.19));
  grimoire.add(footKit.mesh(wood()));
  const lectTop = new THREE.Group();
  lectTop.position.set(0, 1.05, 0);
  lectTop.rotation.x = 0.45;
  lectTop.add(box(0.64, 0.03, 0.46, wood(), 0, -0.012, 0, 0.01), box(0.64, 0.035, 0.022, wood(), 0, 0.012, 0.222));
  const pageTex = canvasTexture(1024, 640, (g) => {
    g.scale(4, 4);
    g.fillStyle = parchment;
    g.fillRect(0, 0, 256, 160);
    // 가운데 접힌 곳은 어둡게
    const fold = g.createLinearGradient(108, 0, 148, 0);
    fold.addColorStop(0, "rgba(120,90,50,0)");
    fold.addColorStop(0.5, "rgba(120,90,50,0.55)");
    fold.addColorStop(1, "rgba(120,90,50,0)");
    g.fillStyle = fold;
    g.fillRect(108, 0, 40, 160);
    g.fillStyle = "#3b6b3a";
    g.font = "26px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    RECIPE.forEach(([a, b], i) => g.fillText(`${a} + ${b}`, i < 2 ? 64 : 192, i < 2 ? 50 + i * 50 : 60));
    g.fillStyle = "#6b4a14";
    g.font = "14px sans-serif";
    g.fillText("세 가지 마법 약", 192, 110);
  });
  const pageGeo = new THREE.PlaneGeometry(0.52, 0.34, 32, 1);
  const pp = pageGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    const u = Math.abs(pp.getX(i)) / 0.26;
    pp.setZ(i, 0.026 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.72)) ** 0.75 * (1 - u * 0.25));
  }
  pageGeo.computeVertexNormals();
  const pages = new THREE.Mesh(pageGeo, mat("#ffffff", { map: pageTex, side: THREE.DoubleSide, roughness: 0.8 }));
  pages.rotation.x = -Math.PI / 2;
  pages.position.y = 0.012;
  const cover = new THREE.Group();
  cover.add(box(0.56, 0.018, 0.37, mat("#8a3434", { surface: "leather", roughness: 0.5 }), 0, 0.007, 0, 0.006));
  const paperKit = new Kit();
  for (const s of [-1, 1]) paperKit.box(0.235, 0.014, 0.336, s * 0.128, 0.018, 0);
  cover.add(paperKit.mesh(mat("#e9dcb8", { surface: "paper", roughness: 0.9 })));
  const cornerKit = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) cornerKit.box(0.045, 0.022, 0.045, x * 0.262, 0.007, z * 0.167);
  cover.add(cornerKit.mesh(brass()));
  const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.14), mat("#fff8e2", { surface: "paper", side: THREE.DoubleSide }));
  slip.rotation.set(-Math.PI / 2, 0, 0.3);
  slip.position.set(0.26, 0.042, -0.05);
  lectTop.add(cover, pages, slip);
  grimoire.add(lectTop, hitBox(0.65, 0.4, 0.5, 0, 1.05, 0));
  grimoire.position.set(-1.8, 0, 0.6);
  south.add(grimoire);
  const readLight = new THREE.PointLight("#ffe0a0", 1.4, 2.4, 1.5);
  readLight.position.set(-1.8, 1.8, 1.0);
  south.add(readLight);

  // 해골 (작은 선반 위)
  const skull = hotspot(new THREE.Group(), "skull");
  skull.add(turned([[0, 0.885], [0.25, 0.885], [0.262, 0.893], [0.262, 0.91], [0.25, 0.92], [0, 0.92]], wood(), 44));
  skull.add(turned([[0, 0.05], [0.05, 0.05], [0.034, 0.12], [0.05, 0.2], [0.028, 0.3], [0.03, 0.6], [0.055, 0.72], [0.03, 0.8], [0.09, 0.885], [0, 0.885]], darkWood(), 30));
  const feet = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    feet.add(makePipe([[c * 0.02, 0.17, s * 0.02], [c * 0.09, 0.13, s * 0.09], [c * 0.16, 0.05, s * 0.16], [c * 0.22, 0.02, s * 0.22]], 0.019, 22)).add(new THREE.SphereGeometry(0.026, 14, 10), place(c * 0.23, 0.022, s * 0.23));
  }
  skull.add(feet.mesh(darkWood()));
  const bone = mat("#f1e7cd", { surface: "stone", roughness: 0.5 });
  const sk = new Kit();
  const lump = (r: number, x: number, y: number, z: number, s: [number, number, number]) => sk.add(new THREE.SphereGeometry(r, 26, 18), place(x, y, z).multiply(new THREE.Matrix4().makeScale(...s)));
  lump(0.13, 0, 1.125, -0.014, [0.98, 0.94, 1.1]);
  lump(0.088, 0, 1.06, 0.056, [1.04, 0.72, 0.8]);
  for (const s of [-1, 1]) {
    lump(0.036, s * 0.078, 1.055, 0.082, [1, 0.72, 0.9]);
    lump(0.03, s * 0.047, 1.153, 0.112, [1.5, 0.42, 0.7]);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.235;
    sk.box(0.0165, 0.024, 0.012, Math.sin(a) * 0.076, 1.004, 0.05 + Math.cos(a) * 0.068, undefined, [0, a, 0]);
  }
  skull.add(sk.mesh(bone));
  const holes = new Kit();
  for (const s of [-1, 1]) holes.add(new THREE.SphereGeometry(0.035, 20, 14), place(s * 0.047, 1.108, 0.108).multiply(new THREE.Matrix4().makeScale(1, 1, 0.5))).add(new THREE.SphereGeometry(0.0095, 12, 8), place(s * 0.0085, 1.052, 0.126, [0, 0, s * 0.35]).multiply(new THREE.Matrix4().makeScale(0.8, 1.7, 0.5)));
  skull.add(holes.mesh(mat("#1c1815", { surface: false, roughness: 0.9 })));
  const glints = new Kit();
  for (const s of [-1, 1]) glints.add(new THREE.SphereGeometry(0.0105, 12, 10), place(s * 0.047, 1.108, 0.126));
  skull.add(glints.mesh(new THREE.MeshBasicMaterial({ color: "#8dffa8", toneMapped: false })));
  const jaw = new THREE.Group();
  jaw.position.set(0, 1.0, -0.04);
  const jk = new Kit();
  jk.add(makePipe([[-0.082, 0.03, -0.01], [-0.082, -0.022, 0.045], [-0.06, -0.034, 0.115], [0, -0.038, 0.152], [0.06, -0.034, 0.115], [0.082, -0.022, 0.045], [0.082, 0.03, -0.01]], 0.0175, 44, 12));
  for (let i = 0; i < 6; i++) {
    const a = (i - 2.5) * 0.24;
    jk.box(0.0155, 0.02, 0.011, Math.sin(a) * 0.072, -0.013, 0.082 + Math.cos(a) * 0.066, undefined, [0, a, 0]);
  }
  jaw.add(jk.mesh(bone));
  const jawNote = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), mat("#fff8e2", { surface: "paper", side: THREE.DoubleSide }));
  jawNote.rotation.x = -Math.PI / 2;
  jawNote.position.set(0, 0.025, 0.1);
  jaw.add(jawNote);
  skull.add(jaw, candle(0.17, 0.92, 0.05));
  skull.add(hitBox(0.4, 0.4, 0.35, 0, 1.08, 0));
  skull.position.set(1.7, 0, 0.35);
  south.add(skull);
  const skullLight = new THREE.PointLight("#9dff8a", 0.9, 1.6, 1.5);
  skullLight.position.set(1.7, 1.4, 0.8);
  south.add(skullLight);

  // 로브
  const robe = hotspot(new THREE.Group(), "robe");
  // 별이 수놓인 마법사 옷과 고깔모자
  const starTex = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = "#3d5796";
    g.fillRect(0, 0, 1024, 1024);
    const rs = seeded(3);
    for (let i = 0; i < 46; i++) {
      const [x, y, r] = [((i % 7) * 146 + (Math.floor(i / 7) % 2) * 73 + rs() * 40) % 1024, Math.floor(i / 7) * 146 + 60 + rs() * 30, 13 + rs() * 13];
      g.fillStyle = "#f3cf6a";
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * 6.283 - 1.571;
        const q = k % 2 ? r * 0.42 : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
    }
    g.fillStyle = "#e6b95e";
    g.fillRect(0, 962, 1024, 26);
    g.fillRect(0, 1000, 1024, 8);
  });
  const gown = new THREE.CylinderGeometry(0.13, 0.33, 1.42, 72, 16, true, -Math.PI / 2, Math.PI);
  const gp = gown.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const t = 0.5 - gp.getY(i) / 1.42;
    const a = Math.atan2(gp.getX(i), gp.getZ(i));
    const r = Math.hypot(gp.getX(i), gp.getZ(i)) * (1 + Math.sin(a * 13 + Math.sin(t * 3)) * 0.1 * Math.min(1, t * 1.6));
    gp.setXYZ(i, Math.sin(a) * r, gp.getY(i) + (t < 0.02 ? Math.cos(a) * 0.02 : 0), Math.cos(a) * r * 0.62);
  }
  gown.computeVertexNormals();
  const gownMat = new THREE.MeshStandardMaterial({ map: starTex, side: THREE.DoubleSide, roughness: 0.95 });
  const cloth = new THREE.Mesh(gown, gownMat);
  cloth.castShadow = true;
  cloth.receiveShadow = true;
  cloth.position.set(0, -0.79, 0.01);
  robe.add(cloth);
  // 소매 두 폭
  for (const s of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.115, 0.62, 28, 4, true), gownMat);
    sleeve.scale.z = 0.55;
    sleeve.rotation.z = s * 0.26;
    sleeve.position.set(s * 0.225, -0.44, 0.09);
    sleeve.castShadow = true;
    robe.add(sleeve);
  }
  const hatGeo = new THREE.LatheGeometry([[0.225, 0.0], [0.228, 0.006], [0.13, 0.02], [0.118, 0.04], [0.09, 0.16], [0.052, 0.3], [0.02, 0.4], [0.004, 0.44], [0, 0.442]].map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const ht = hatGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < ht.count; i++) {
    const y = ht.getY(i);
    ht.setX(i, ht.getX(i) + Math.max(0, y - 0.18) ** 2 * 1.5); // 끝이 살짝 휜다
  }
  hatGeo.computeVertexNormals();
  const hat = new THREE.Mesh(hatGeo, gownMat);
  hat.castShadow = true;
  hat.rotation.set(0.5, 0, 0.1);
  hat.position.set(0.0, 0.02, 0.12);
  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.011, 10, 40), brass());
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.y = 0.045;
  hat.add(hatBand);
  const peg = new THREE.Mesh(new THREE.SphereGeometry(0.035, 18, 12), brass());
  robe.add(hat, peg, hitBox(0.7, 1.8, 0.35, 0, -0.55, 0.12));
  robe.position.set(2.85, 2.2, 0.05);
  south.add(robe);

  /* ───────── 떠도는 초록 연기 ───────── */
  const smoke = Array.from({ length: 14 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.3 }));
    sp.userData.noPick = true;
    sp.userData.phase = i / 14;
    sp.userData.r = 1.2 + (i % 4) * 0.5;
    sp.userData.a = i * 2.4;
    sp.scale.set(1.2, 1.2, 1);
    scene.add(sp);
    return sp;
  });
  // 유리병에서 후드로 올라가는 연기
  const plume = Array.from({ length: 6 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false }));
    sp.userData.noPick = true;
    sp.userData.phase = i / 6;
    north.add(sp);
    return sp;
  });

  /* ───────── 상태 반영 ───────── */
  const BEAD_OFF = "#dddddd";
  return {
    scene,
    light: { fill: 0.9, exposure: 1.1 },
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [bench, shelfG, cabinet, hourglass, table, safe, grimoire, skull] },
    closeups: {
      bench: { scene: "north", eye: v(0, 1.75, -1.45), look: v(0, 0.86, -3.1), hotspots: ["drawer", "flasks", "cauldron", "alembic", "mortar"] },
      shelf: { scene: "east", eye: v(1.5, 1.35, 0.75), look: v(3.3, 1.0, 0.75), hotspots: ["bottle", "cabinet"] },
      chart: { scene: "east", eye: v(2.0, 1.65, -1.7), look: v(3.5, 1.65, -1.7), hotspots: ["chart"] },
      scale: { scene: "west", eye: v(-1.85, 1.55, -0.6), look: v(-3.05, 1.0, -0.6), hotspots: ["scale", "weightBox"] },
      calendar: { scene: "west", eye: v(-2.2, 1.75, -2.1), look: v(-3.5, 1.75, -2.1), hotspots: ["calendar"] },
      safe: { scene: "west", eye: v(-1.3, 1.35, 1.6), look: v(-3.1, 0.9, 1.6), hotspots: ["safe", "owl"] },
      lectern: { scene: "south", eye: v(1.8, 1.75, 1.75), look: v(1.8, 1.05, 2.95), hotspots: ["grimoire"] },
      skull: { scene: "south", eye: v(-1.7, 1.45, 2.0), look: v(-1.7, 1.08, 3.15), hotspots: ["skull"] },
    },
    sync(s, animate) {
      const f = s.flags;

      // 북쪽 서랍
      animate(drawer, { position: v(0, 0.68, f.drawerOpen ? 0.95 : 0.45) });
      drawerIngots.visible = !!f.drawerOpen && !f.ingotsTaken;
      DRAWER_CODE.forEach((c, i) => {
        const m = beads[i].material as THREE.MeshStandardMaterial;
        const hex = f.drawerOpen ? LOCK_COLORS[c][1] : BEAD_OFF;
        m.color.set(hex);
        m.emissive.set(f.drawerOpen ? hex : "#000000");
        m.emissiveIntensity = f.drawerOpen ? 0.6 : 0;
      });

      // 동쪽 약 찬장
      animate(leftDoor, { rotation: e(0, f.cabinetOpen ? -1.9 : 0, 0) });
      animate(rightDoor, { rotation: e(0, f.cabinetOpen ? 1.9 : 0, 0) });
      reagent.visible = !!f.cabinetOpen && !f.reagentTaken;
      reagentGlow.intensity = reagent.visible ? 1.2 : 0;

      // 서쪽 저울추 상자·저울
      animate(boxLid, { rotation: e(f.boxOpen ? -1.6 : 0, 0, 0) });
      boxWeights.visible = !!f.boxOpen && !f.weightsTaken;
      panIngots.visible = !!f.ingotsPlaced;
      panWeights.visible = !!f.weightsPlaced;
      const tilt = ((f.ingotsPlaced ? 1 : 0) - (f.weightsPlaced ? 1 : 0)) * 0.14; // 무거운 쪽이 내려간다
      animate(beam, { rotation: e(0, 0, tilt) });
      pans.forEach((p) => animate(p, { rotation: e(0, 0, -tilt) }));

      // 금고
      animate(safeDoor, { rotation: e(0, f.safeOpen ? 1.7 : 0, 0) });
      redStone.visible = !!f.safeOpen && !f.stoneTaken;
      stoneGlow.intensity = redStone.visible ? 1.6 : 0;

      // 남쪽
      slip.visible = !f.parchmentTaken;
      animate(jaw, { rotation: e(f.skullRead ? 0.45 : 0, 0, 0) });
      jawNote.visible = !!f.skullRead;
      doorStone.visible = !!f.doorOpen;
      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.doorOpen ? 4 : 0;
    },
    tick(t) {
      lamp.intensity = 9 + Math.sin(t * 2.3) * 0.4;
      flames.forEach((fl) => fl.userData.tick(t));
      flaskLight.intensity = 2.2 + Math.sin(t * 7) * 0.3 + Math.sin(t * 13) * 0.15;
      burnerFlames.forEach((fl, i) => (fl.scale.y = 1 + Math.sin(t * 17 + i) * 0.25));
      bubbles.forEach((b) => {
        const p = (t * 0.7 + b.userData.phase) % 1;
        b.position.set(b.userData.x + Math.sin(p * 9) * 0.01, b.userData.top * (0.5 + p * 0.5), 0);
        (b.material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - p);
      });
      (brew.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.45 + Math.sin(t * 2) * 0.12;
      smoke.forEach((sp) => {
        const a = sp.userData.a + t * 0.05;
        const p = (t * 0.03 + sp.userData.phase) % 1;
        sp.position.set(Math.cos(a) * sp.userData.r, 0.3 + p * 2.4, Math.sin(a) * sp.userData.r);
        (sp.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.22;
      });
      plume.forEach((sp) => {
        const p = (t * 0.2 + sp.userData.phase) % 1;
        sp.position.set(-0.3 + Math.sin(p * 5 + sp.userData.phase * 7) * 0.1, 1.4 + p * 0.95, 0.42 + p * 0.05);
        sp.scale.setScalar(0.25 + p * 0.5);
        (sp.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.5;
      });
      hg.rotation.y = Math.sin(t * 0.3) * 0.05;
    },
  };
}
