import * as THREE from "three";
import { gardenView, panorama } from "../engine/outdoor";
import { halo } from "../engine/atmosphere";
import { bush, fronds, hangingBasket, Kit, leafGeometry, place, pot, turned, vine, broadleaf } from "../engine/props";
import { bricks, printed } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import {
  box,
  canvasTexture,
  createView3D,
  hitBox,
  hotspot,
  mat,
  textTexture,
  wallGroup,
  type Room3D,
  type WallName,
} from "../engine/view3d";
import { BOX_FLOWERS, HEX, PACKET_SPOTS, PETALS, SEEDS, SPROUTS, type Dir } from "./greenhouse";

/**
 * 「유리 온실」 3D 버전.
 * 유리벽 너머로 정원이 보이는 밝은 방. 햇빛이 유리 지붕의 살 그림자를 바닥에 드리운다.
 */

const HALF = 3.5;
const HEIGHT = 3.0;
const DOOR_W = 1.2;
const DOOR_H = 2.3;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const RIDGE = 4.1; // 지붕 가운데 높이

const frameMat = () => mat("#f2f6f0", { roughness: 0.42 });
const plankMat = () => mat("#b48c5e", { surface: "wood", roughness: 0.62 });
const legMat = () => mat("#8a6540", { surface: "wood", roughness: 0.66 });
const greenMetal = () => mat("#2f5a46", { roughness: 0.42 });

/* ───────────── 유리벽 ───────────── */

function glassPane(w: number, h: number, x: number, y: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ color: "#cfe8e0", transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
  );
  m.position.set(x, y, 0);
  m.userData.noPick = true; // 유리 너머 물건도 누를 수 있게
  return m;
}

/** 낮은 벽돌 받침 + 유리 + 흰 창살. door 가 있으면 가운데를 비운다. 앞뒤 벽은 지붕 모양대로 뾰족하다 */
function glassWall(g: THREE.Group, withDoor: boolean, gable: boolean, brick: THREE.Material) {
  const base = 0.45;
  const gap = DOOR_W / 2 + 0.08;
  const spans: [number, number][] = withDoor ? [[-HALF, -gap], [gap, HALF]] : [[-HALF, HALF]];
  const bars = new Kit();
  for (const [x0, x1] of spans) {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    g.add(box(w, base - 0.05, 0.18, brick, cx, (base - 0.05) / 2, 0));
    g.add(box(w + 0.02, 0.055, 0.25, mat("#d8d0bf", { surface: "stone", roughness: 0.8 }), cx, base - 0.025, 0.01));
    g.add(glassPane(w, HEIGHT - base, cx, base + (HEIGHT - base) / 2));
    bars.box(w, 0.05, 0.07, cx, base + 0.025, 0).box(w, 0.045, 0.06, cx, 1.6, 0);
  }
  if (withDoor) g.add(glassPane(DOOR_W + 0.16, HEIGHT - DOOR_H - 0.1, 0, DOOR_H + 0.1 + (HEIGHT - DOOR_H - 0.1) / 2));
  bars.box(HALF * 2 + 0.1, 0.09, 0.12, 0, HEIGHT - 0.03, 0);
  const roofY = (x: number) => HEIGHT + (RIDGE - HEIGHT) * (1 - Math.abs(x) / HALF);
  for (let x = -3; x <= 3; x += 1) {
    const top = gable ? roofY(x) : HEIGHT;
    const from = withDoor && Math.abs(x) < 1 ? DOOR_H + 0.1 : base;
    bars.box(0.055, top - from, 0.07, x, from + (top - from) / 2, 0);
    // 위쪽 창살이 만나는 자리의 둥근 장식
    if (!withDoor || Math.abs(x) >= 1) bars.add(new THREE.SphereGeometry(0.045, 10, 8), place(x, 1.6, 0.012));
  }
  if (gable) {
    const shape = new THREE.Shape([new THREE.Vector2(-HALF, 0), new THREE.Vector2(HALF, 0), new THREE.Vector2(0, RIDGE - HEIGHT)]);
    const pane = new THREE.Mesh(new THREE.ShapeGeometry(shape), glassPane(1, 1, 0, 0).material);
    pane.position.y = HEIGHT;
    pane.userData.noPick = true;
    g.add(pane);
    const len = Math.hypot(HALF, RIDGE - HEIGHT);
    for (const s of [-1, 1]) bars.box(len + 0.06, 0.08, 0.12, (s * HALF) / 2, (HEIGHT + RIDGE) / 2, 0, undefined, [0, 0, -s * Math.atan2(RIDGE - HEIGHT, HALF)]);
  }
  g.add(bars.mesh(frameMat()));
}

/* ───────────── 식물 ───────────── */

/** 새싹: 고개 숙인 방향으로 줄기가 꺾인다 */
function sprout(dir: Dir) {
  // 왼쪽(-x)으로 숙이면 +z 축으로 돌린다
  const tilt = { up: 0, left: 1.15, right: -1.15, down: 2.4 }[dir];
  const at = (d: number) => v(-Math.sin(tilt) * d, 0.14 + Math.cos(tilt) * d, 0);
  const k = new Kit();
  k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 0, 0), v(0, 0.07, 0), v(0, 0.13, 0), at(0.05), at(0.125)]), 18, 0.0115, 8), null, "#5a9a40");
  const tip = new THREE.Matrix4().makeRotationZ(tilt).setPosition(at(0.118));
  for (const [z, len, c] of [[1.25, 0.125, "#78bd52"], [-1.25, 0.125, "#66a844"], [0.12, 0.07, "#93cf66"]] as [number, number, string][])
    k.add(leafGeometry(len, len * 0.56, 0.5, 0.2), tip.clone().multiply(place(0, 0, 0, [0.12, 0, z])), c);
  return k.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.5 }));
}

/** 활짝 핀 꽃 (방 안쪽을 바라본다) */
function bloom() {
  const g = new THREE.Group();
  const ring = (n: number, len: number, wid: number, tilt: number, color: string, offset: number, z: number) => {
    const k = new Kit();
    // 꽃잎은 바깥으로 살짝 휜다
    for (let i = 0; i < n; i++) k.add(leafGeometry(len, wid, -0.5, 0.12), place(0, 0, z, [0, 0, -((i / n) * Math.PI * 2 + offset)]).multiply(place(0, 0.012, 0, [tilt, 0, 0])));
    g.add(k.mesh(mat(HEX[color], { roughness: 0.55, side: THREE.DoubleSide })));
  };
  ring(8, 0.165, 0.1, 0.22, PETALS[0], 0, 0);
  ring(8, 0.1, 0.064, 0.42, PETALS[1], Math.PI / 8, 0.008);
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 12), mat(HEX[PETALS[2]], { surface: "cloth", roughness: 0.8 }));
  center.scale.z = 0.6;
  center.position.z = 0.03;
  center.castShadow = true;
  g.add(center);
  return g;
}

/** 씨앗 봉투와 도구 상자에 똑같이 그려진 작은 꽃 */
function paintBloom(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.lineWidth = r * 0.12;
  g.strokeStyle = "rgba(40,24,8,.85)";
  g.fillStyle = HEX[color];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.6, r * 0.34, r * 0.44, a, 0, 6.3);
    g.fill();
    g.stroke();
  }
  g.fillStyle = "#fff6d8";
  g.beginPath();
  g.arc(x, y, r * 0.3, 0, 6.3);
  g.fill();
  g.stroke();
}

/** 문 장치의 꽃잎 한 겹: 도톰한 타원 여덟 장 */
function petalRing(dist: number, wide: number, long: number, thick: number, offset: number, color = HEX.red) {
  const k = new Kit();
  const ball = new THREE.SphereGeometry(1, 18, 10);
  for (let i = 0; i < 8; i++)
    k.add(ball.clone(), place(0, 0, 0, [0, 0, -((i / 8) * Math.PI * 2 + offset)]).multiply(new THREE.Matrix4().makeScale(wide, long, thick).setPosition(0, dist, 0)));
  return k.mesh(mat(color, { surface: false, roughness: 0.38 }));
}

/** 꽃삽: 손잡이가 위, 날 끝이 아래 */
function makeTrowel() {
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(0.015, 0.019, 0.13, 14), place(0, 0.27, 0), "#dd6a34");
  k.add(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8), place(0, 0.165, 0), "#aab4b9");
  k.add(new THREE.SphereGeometry(0.05, 16, 10), new THREE.Matrix4().makeScale(0.8, 1.7, 0.22).setPosition(0, 0.06, 0), "#aab4b9");
  return k.mesh(mat("#ffffff", { vertexColors: true, surface: false, metalness: 0.3, roughness: 0.4 }));
}

/** 나비: 날개 두 짝을 tick 에서 파닥인다 */
function butterfly(color: string) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.012);
  shape.bezierCurveTo(0.02, 0.07, 0.085, 0.085, 0.088, 0.045);
  shape.bezierCurveTo(0.088, 0.015, 0.05, 0.004, 0.022, 0);
  shape.bezierCurveTo(0.065, -0.012, 0.066, -0.05, 0.04, -0.056);
  shape.bezierCurveTo(0.02, -0.056, 0.006, -0.03, 0, -0.016);
  const geo = new THREE.ShapeGeometry(shape, 8);
  const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.6, emissive: color, emissiveIntensity: 0.25 });
  const wings = [1, -1].map((d) => {
    const w = new THREE.Mesh(geo, m);
    w.scale.x = d;
    g.add(w);
    return w;
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.05, 4, 8), new THREE.MeshStandardMaterial({ color: "#4a3018", roughness: 0.8 }));
  g.add(body);
  g.traverse((o) => (o.userData.noPick = true));
  return { g, wings };
}

/** 빨간 십자 손잡이 (앞이 +z) */
function redCross(size: number, thick: number, deep: number) {
  const k = new Kit();
  k.box(size, thick, deep).box(thick, size, deep);
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.add(new THREE.SphereGeometry(thick * 0.62, 12, 8), place((x * size) / 2, (y * size) / 2, 0));
  k.add(new THREE.CylinderGeometry(thick * 0.8, thick * 0.8, deep * 1.25, 16), place(0, 0, 0, [Math.PI / 2, 0, 0]));
  return k.mesh(mat("#c93a2b", { roughness: 0.4 }));
}

/* ───────────── 방 만들기 ───────────── */

export function createGreenhouse3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#86c1ea");

  /* 빛: 밝은 하늘 + 유리 지붕으로 들어오는 햇빛 */
  scene.add(new THREE.HemisphereLight("#eaf6ff", "#8a9a6a", 1.4));
  const sun = new THREE.DirectionalLight("#fff1cf", 2.6);
  sun.position.set(4, 9, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  /* 바깥 정원 */
  scene.add(panorama(gardenView(), { radius: 34, bottom: -1.2, height: 23, repeat: 3, turn: 0.5 }));
  const rand = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  const grass = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#86b862";
    g.fillRect(0, 0, 512, 512);
    const tones = ["#76a955", "#93c46d", "#6b9e4d", "#a3cf7b", "#7fb25b"];
    for (let i = 0; i < 5200; i++) {
      const [x, y] = [rand() * 512, rand() * 512];
      const h = 6 + rand() * 12;
      g.strokeStyle = tones[Math.floor(rand() * 5)];
      g.lineWidth = 1 + rand() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 8, y - h);
      g.stroke();
    }
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(34.5, 48), printed(grass, [2.2, 2.2], { relief: 0.8, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);
  // 가까운 떨기나무와 나무. 모양 네 가지를 크기만 바꿔 다시 쓴다
  const shapes = [1, 2, 3, 4].map((seed) => bush(1, { leaves: 210, size: 0.3, seed, squash: 0.85, tones: ["#5f9c4b", "#74b35a", "#549048", "#8ac56a"] }));
  const flowers = [1, 2].map((seed) => {
    const k = new Kit();
    for (let i = 0; i < 46; i++) {
      const y = 0.25 + (i / 46) * 0.72;
      const a = i * 2.39996 + seed;
      const r = Math.sqrt(Math.max(0, 1 - (y * 2 - 0.9) ** 2)) * 0.98;
      k.add(new THREE.SphereGeometry(0.05, 7, 5), new THREE.Matrix4().makeScale(1, 0.7, 1).setPosition(Math.cos(a) * r, y * 1.7, Math.sin(a) * r), seed === 1 ? "#fff8ec" : "#fbdfe8");
    }
    return k.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.8 }));
  });
  const outside = (m: THREE.Mesh, x: number, y: number, z: number, r: number) => {
    const o = new THREE.Mesh(m.geometry, m.material);
    o.position.set(x, y, z);
    o.scale.setScalar(r);
    o.rotation.y = rand() * 6;
    o.userData.noPick = true;
    scene.add(o);
  };
  for (let i = 0; i < 30; i++) {
    const a = ((i + rand() * 0.7) / 30) * Math.PI * 2;
    const d = 6.2 + rand() * 6;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.24) continue; // 문 앞은 비운다
    const r = 0.45 + rand() * 0.6;
    outside(shapes[i % 4], Math.cos(a) * d, -0.1, Math.sin(a) * d, r);
    if (i % 3 === 0) outside(flowers[(i / 3) % 2], Math.cos(a) * d, -0.05, Math.sin(a) * d, r * 1.02);
  }
  const trunk = mat("#7a5c40", { surface: "wood", roughness: 0.9 });
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.3 + rand() * 0.4) / 9) * Math.PI * 2;
    const d = 13 + rand() * 7;
    const h = 1.9 + rand() * 1.2;
    const t = turned([[0.2, 0], [0.14, 0.3], [0.11, h], [0.08, h + 1]], trunk, 10);
    t.position.set(Math.cos(a) * d, -0.05, Math.sin(a) * d);
    t.userData.noPick = true;
    scene.add(t);
    outside(shapes[i % 4], t.position.x, h - 0.4, t.position.z, 1.5 + rand() * 0.6);
  }
  // 문 밖 돌길
  for (let i = 0; i < 7; i++) {
    const stone = turned([[0.33, 0], [0.34, 0.02], [0.31, 0.045], [0, 0.05]], mat("#d3cab6", { surface: "stone", roughness: 0.9 }), 18);
    stone.scale.set(1 + rand() * 0.2, 1, 0.85 + rand() * 0.2);
    stone.position.set(i % 2 ? 0.15 : -0.15, -0.02, HALF + 0.7 + i * 0.8);
    scene.add(stone);
  }

  /* 바닥 타일 */
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    bricks({ tones: ["#cdbfa4", "#c2b397", "#d6cab2", "#bdae94"], gap: "#8d8270", brick: [0.5, 0.5], bond: false, rough: 0.25, polish: 0.35, joint: 0.014, roughness: 0.7 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* 유리벽·지붕 */
  const walls = {} as Record<WallName, THREE.Group>;
  const brick = bricks({ tones: ["#cf8d6d", "#c27f60", "#da9c7c", "#b87457"], gap: "#e2d9c8", brick: [0.21, 0.072], rough: 0.4, joint: 0.011 });
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    glassWall(g, name === "south", name === "north" || name === "south", brick);
    scene.add(g);
    walls[name] = g;
  }
  // 가운데가 뾰족한 유리 지붕
  const roof = new Kit();
  const rise = Math.atan2(RIDGE - HEIGHT, HALF);
  const slope = Math.hypot(HALF, RIDGE - HEIGHT);
  for (const s of [-1, 1]) {
    const pane = glassPane(slope, HALF * 2, (s * HALF) / 2, (HEIGHT + RIDGE) / 2);
    pane.quaternion.setFromEuler(new THREE.Euler(0, 0, -s * rise)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
    scene.add(pane);
    for (let z = -3; z <= 3; z += 1) roof.box(slope, 0.07, 0.05, (s * HALF) / 2, (HEIGHT + RIDGE) / 2, z, undefined, [0, 0, -s * rise]);
    for (const t of [0.36, 0.7]) roof.box(0.05, 0.05, HALF * 2, s * HALF * (1 - t), HEIGHT + (RIDGE - HEIGHT) * t, 0);
  }
  roof.box(0.1, 0.14, HALF * 2 + 0.1, 0, RIDGE - 0.02, 0);
  // 지붕을 받치는 가로 막대
  for (const z of [-1, 1.5]) roof.add(new THREE.CylinderGeometry(0.016, 0.016, HALF * 2, 8), place(0, HEIGHT - 0.02, z, [0, 0, Math.PI / 2]));
  const roofBars = roof.mesh(frameMat());
  roofBars.receiveShadow = false;
  scene.add(roofBars);

  /* 걸이 화분과 덩굴 */
  for (const [x, z, y, seed] of [[-2.55, -2.35, 3.28, 1], [2.55, -2.35, 3.28, 2], [2.6, 2.3, 3.26, 3], [-2.6, 1.5, 3.26, 4]] as [number, number, number, number][]) {
    const b = hangingBasket(0.17, 0.72, { seed, trail: 0.42 });
    b.position.set(x, y, z);
    scene.add(b);
  }
  const climb = (pts: [number, number, number][], seed: number) => scene.add(vine(pts, { seed, size: 0.115, leaves: 70, thick: 0.008 }));
  climb([[-3.4, 0.1, -3.4], [-3.38, 0.9, -3.36], [-3.42, 1.7, -3.38], [-3.36, 2.5, -3.36], [-3.2, 2.96, -3.38], [-2.6, 3.12, -3.4], [-1.9, 3.4, -3.42]], 1);
  climb([[3.4, 0.1, 3.4], [3.38, 1, 3.36], [3.4, 1.9, 3.38], [3.36, 2.7, 3.36], [3.0, 3.05, 3.38], [2.3, 3.24, 3.4], [1.6, 3.45, 3.42]], 2);
  climb([[-3.4, 0.1, 3.4], [-3.38, 1, 3.38], [-3.4, 2.1, 3.36], [-3.38, 2.88, 3.2], [-3.36, 2.92, 2.4], [-3.38, 2.9, 1.5]], 3);

  /* ── 북쪽: 화분 선반 (단서) ── */
  const north = walls.north;
  const shelf = new THREE.Group();
  const top = new Kit();
  for (let i = 0; i < 4; i++) top.box(2.8, 0.045, 0.108, 0, 0.907, 0.235 + i * 0.112);
  for (let i = 0; i < 3; i++) top.box(2.5, 0.03, 0.1, 0, 0.3, 0.29 + i * 0.112);
  shelf.add(top.mesh(plankMat()));
  const legs = new Kit();
  for (const x of [-1.25, 1.25]) {
    for (const z of [0.25, 0.57]) legs.box(0.07, 0.885, 0.07, x, 0.4425, z);
    legs.box(0.05, 0.06, 0.32, x, 0.27, 0.41);
  }
  legs.box(2.5, 0.08, 0.03, 0, 0.84, 0.575);
  shelf.add(legs.mesh(legMat()));
  // 아래 칸: 겹쳐 둔 빈 화분과 작은 화초
  for (const [x, n, r] of [[-0.95, 3, 0.1], [-0.68, 2, 0.085], [0.95, 2, 0.11]] as [number, number, number][])
    for (let i = 0; i < n; i++) {
      const p = pot(r, r * 1.5, i % 2 ? "#bd6b45" : "#ad5f3b");
      p.position.set(x, 0.315 + i * r * 0.42, 0.4);
      shelf.add(p);
    }
  const small = pot(0.1, 0.15);
  const smallLeaves = fronds({ count: 12, len: 0.26, width: 0.04, seed: 5 });
  smallLeaves.position.y = 0.13;
  small.add(smallLeaves);
  small.position.set(0.45, 0.315, 0.42);
  shelf.add(small);
  north.add(shelf);
  const pots = hotspot(new THREE.Group(), "pots");
  SPROUTS.forEach((d, i) => {
    const p = pot(0.11, 0.18);
    const s = sprout(d);
    s.position.y = 0.17;
    s.scale.setScalar(1.7); // 단서라서 잘 보이게 크게
    p.add(s);
    p.position.set(-0.9 + i * 0.6, 0.93, 0.4);
    pots.add(p);
  });
  pots.add(hitBox(2.4, 0.5, 0.4, 0, 1.15, 0.4));
  north.add(pots);

  const sign = hotspot(new THREE.Group(), "sign");
  const signTex = textTexture("새싹은 길을 기억한다", 512, 128, { bg: "#6a4826", color: "#ffffff", font: "bold 48px 'Nanum Myeongjo', serif" });
  const board = box(1.34, 0.36, 0.04, mat("#a87c4e", { surface: "wood", roughness: 0.6 }), 0, 0, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.28), printed(signTex, [1.24, 0.28], { relief: 0.6, grain: 0.6, roughness: 0.6 }));
  face.position.z = 0.0215;
  sign.add(board, face);
  const cords = new Kit();
  for (const x of [-0.5, 0.5]) {
    cords.add(new THREE.CylinderGeometry(0.008, 0.008, 1.32, 6), place(x, 0.8, 0));
    cords.add(new THREE.TorusGeometry(0.022, 0.006, 6, 14), place(x, 0.16, 0));
  }
  sign.add(cords.mesh(mat("#a08258", { surface: "rope", roughness: 1 })));
  sign.position.set(0, 2.05, 0.35);
  north.add(sign);

  // 도구 상자: 앞에 그려진 꽃 세 송이가 자물쇠 숫자의 순서
  const chest = hotspot(new THREE.Group(), "box");
  const [cW, cH, cD] = [0.66, 0.34, 0.4];
  const paint = () => mat("#e39a42", { surface: "wood", roughness: 0.5 });
  const shell = new Kit();
  shell.box(cW, 0.03, cD, 0, 0.015, 0).box(cW, cH, 0.025, 0, cH / 2, cD / 2 - 0.0125).box(cW, cH, 0.025, 0, cH / 2, -cD / 2 + 0.0125);
  for (const x of [-1, 1]) shell.box(0.025, cH, cD - 0.05, x * (cW / 2 - 0.0125), cH / 2, 0);
  chest.add(shell.mesh(paint()));
  const corners = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.03, cH - 0.03]) corners.box(0.06, 0.06, 0.06, x * (cW / 2 - 0.024), y, z * (cD / 2 - 0.024));
  chest.add(corners.mesh(mat("#7f8b90", { metalness: 0.8, roughness: 0.35 })));
  const flowersTex = canvasTexture(480, 176, (g) => {
    g.fillStyle = "#fffaea";
    g.fillRect(0, 0, 480, 176);
    g.strokeStyle = "#8a5a1c";
    g.lineWidth = 8;
    g.strokeRect(6, 6, 468, 164);
    BOX_FLOWERS.forEach((c, i) => paintBloom(g, 90 + i * 150, 90, 66, c));
  });
  const flowersPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.183), mat("#ffffff", { map: flowersTex, roughness: 0.6 }));
  flowersPlate.position.set(0, 0.145, cD / 2 + 0.002);
  chest.add(flowersPlate);
  const lid = new THREE.Group();
  lid.position.set(0, cH, -cD / 2);
  const lidKit = new Kit();
  lidKit.box(cW + 0.03, 0.05, cD + 0.03, 0, 0.026, cD / 2);
  lid.add(lidKit.mesh(paint()));
  const grip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(-0.1, 0.05, cD / 2), v(-0.09, 0.105, cD / 2), v(0, 0.12, cD / 2), v(0.09, 0.105, cD / 2), v(0.1, 0.05, cD / 2)]), 20, 0.011, 10), mat("#7f8b90", { metalness: 0.8, roughness: 0.35 }));
  grip.castShadow = true;
  lid.add(grip);
  chest.add(lid);
  const chestLock = box(0.075, 0.075, 0.03, mat("#d2a550", { metalness: 0.75, roughness: 0.35 }), 0, cH - 0.035, cD / 2 + 0.018);
  chest.add(chestLock);
  const trowelItem = makeTrowel();
  trowelItem.position.set(-0.12, 0.13, 0.03);
  trowelItem.rotation.set(0.1, 0.25, -0.62);
  trowelItem.scale.setScalar(1.5);
  chest.add(trowelItem, hitBox(cW, cH + 0.12, cD, 0, (cH + 0.12) / 2, 0));
  chest.position.set(1.84, 0, 0.66);
  chest.rotation.y = -0.18;
  north.add(chest);

  // 해: 유리 너머 하늘 높이
  const sunDisc = hotspot(new THREE.Group(), "sun");
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), new THREE.MeshBasicMaterial({ color: "#fffbe4", toneMapped: false }));
  sunDisc.add(disc, halo("#fff0b4", 5.5, 0.85));
  sunDisc.position.set(6.6, 6.1, -9.5);
  sunDisc.userData.far = true; // 하늘에 있어 다가갈 수 없다. 멀리서 바로 본다
  north.add(sunDisc);

  /* ── 동쪽: 작업대 ── */
  const east = walls.east;
  const bench = new THREE.Group();
  const benchTop = new Kit();
  for (let i = 0; i < 5; i++) benchTop.box(2.8, 0.055, 0.146, 0, 0.857, 0.2 + i * 0.15);
  bench.add(benchTop.mesh(plankMat()));
  const benchLegs = new Kit();
  for (const [x, z] of [[-1.3, 0.2], [1.3, 0.2], [-1.3, 0.82], [1.3, 0.82]]) benchLegs.box(0.08, 0.83, 0.08, x, 0.415, z);
  benchLegs.box(2.6, 0.1, 0.03, 0, 0.78, 0.85).box(2.6, 0.06, 0.04, 0, 0.2, 0.2);
  for (const x of [-1.3, 1.3]) benchLegs.box(0.05, 0.07, 0.6, x, 0.2, 0.5);
  benchLegs.box(0.8, 0.16, 0.7, 0, 0.71, 0.48); // 서랍장 몸통
  bench.add(benchLegs.mesh(legMat()));
  // 작업대 위 모종판과 꽃삽
  const tray = new THREE.Group();
  tray.add(box(0.52, 0.07, 0.3, mat("#7a5636", { surface: "wood", roughness: 0.7 }), 0, 0.035, 0), box(0.47, 0.012, 0.25, mat("#4a3524", { surface: "soil", roughness: 1 }), 0, 0.068, 0));
  const seedling = new Kit();
  for (let i = 0; i < 15; i++) {
    const m = place(-0.19 + (i % 5) * 0.095, 0.07, -0.08 + Math.floor(i / 5) * 0.08, [0, i * 1.7, 0]);
    for (const s of [-1, 1]) seedling.add(leafGeometry(0.05, 0.026, 0.6, 0.2), m.clone().multiply(place(0, 0, 0, [0, 0, s * 0.55])), i % 2 ? "#7cc255" : "#69ae48");
  }
  tray.add(seedling.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide })));
  tray.position.set(-0.28, 0.886, 0.42);
  tray.rotation.y = -0.12;
  bench.add(tray);
  east.add(bench);

  // 방향 자물쇠 서랍
  const drawer = hotspot(new THREE.Group(), "drawer");
  const arrows = canvasTexture(256, 160, (g) => {
    g.fillStyle = "#f0d9a0";
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "#8a6326";
    g.lineWidth = 8;
    g.strokeRect(8, 8, 240, 144);
    g.fillStyle = "#3b2a1a";
    const tri = (...pts: number[]) => {
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.fill();
    };
    tri(128, 26, 106, 56, 150, 56);
    tri(128, 134, 106, 104, 150, 104);
    tri(62, 80, 92, 58, 92, 102);
    tri(194, 80, 164, 58, 164, 102);
  });
  const drawerWood = mat("#a27748", { surface: "wood", roughness: 0.55 });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.112), mat("#ffffff", { map: arrows, metalness: 0.25, roughness: 0.4 }));
  plate.position.z = 0.3665;
  drawer.add(box(0.72, 0.14, 0.03, drawerWood, 0, 0, 0.35), plate);
  for (const x of [-0.24, 0.24]) {
    const knob = turned([[0.012, 0], [0.01, 0.012], [0.02, 0.022], [0.021, 0.032], [0.012, 0.04], [0, 0.042]], mat("#d2a550", { metalness: 0.8, roughness: 0.32 }), 16);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(x, 0, 0.365);
    drawer.add(knob);
  }
  const inside = new Kit();
  inside.box(0.66, 0.02, 0.68, 0, -0.06, 0).box(0.02, 0.1, 0.68, -0.33, -0.02, 0).box(0.02, 0.1, 0.68, 0.33, -0.02, 0);
  drawer.add(inside.mesh(mat("#6b4a2c", { surface: "wood", roughness: 0.75 })));
  // 십자 손잡이 (서랍 안)
  const handleItem = new THREE.Group();
  handleItem.add(redCross(0.16, 0.04, 0.026).rotateX(-Math.PI / 2));
  handleItem.position.set(0, -0.035, -0.05);
  drawer.add(handleItem);
  drawer.add(hitBox(0.72, 0.2, 0.75, 0, 0, 0.05));
  east.add(drawer);
  const drawerClosed = v(0, 0.71, 0.5);
  const drawerOpen = v(0, 0.71, 1.05);

  // 물뿌리개
  const can = hotspot(new THREE.Group(), "can");
  const canMat = mat("#9accb6", { metalness: 0.5, roughness: 0.36 });
  const canBody = turned([[0, 0], [0.128, 0], [0.133, 0.008], [0.13, 0.018], [0.124, 0.06], [0.122, 0.16], [0.128, 0.175], [0.122, 0.19], [0.112, 0.218], [0.104, 0.224], [0.1, 0.216], [0.1, 0.12], [0, 0.12]], canMat, 32);
  const canParts = new Kit();
  canParts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.1, 0.05, 0), v(0.18, 0.1, 0), v(0.25, 0.2, 0), v(0.315, 0.285, 0)]), 16, 0.016, 10));
  canParts.add(new THREE.CylinderGeometry(0.046, 0.017, 0.05, 18), place(0.33, 0.305, 0, [0, 0, -0.72]));
  canParts.add(new THREE.TorusGeometry(0.098, 0.0105, 10, 24, Math.PI), place(0, 0.215, 0, [0, 0.0, 0]));
  canParts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(-0.12, 0.19, 0), v(-0.21, 0.2, 0), v(-0.23, 0.12, 0), v(-0.125, 0.05, 0)]), 16, 0.0105, 8));
  can.add(canBody, canParts.mesh(canMat), hitBox(0.5, 0.4, 0.3, 0.08, 0.18, 0));
  can.position.set(-0.95, 0.885, 0.45);
  can.rotation.y = 0.4;
  east.add(can);

  // 씨앗 봉투
  const seeds = hotspot(new THREE.Group(), "seeds");
  SEEDS.forEach((seed, i) => {
    const c = HEX[seed.color];
    const art = canvasTexture(220, 300, (g) => {
      g.fillStyle = c;
      g.fillRect(0, 0, 220, 300);
      g.fillStyle = "#fffaea";
      g.fillRect(20, 38, 180, 224);
      for (const [dx, dy] of PACKET_SPOTS[seed.count]) paintBloom(g, 110 + dx * 1.9, 150 + dy * 2.1, 40, seed.color);
    });
    const b = box(0.165, 0.225, 0.02, mat(c, { surface: "paper", roughness: 0.8 }), 0.52 + i * 0.205, 0.995, 0.36);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.22), mat("#ffffff", { map: art, roughness: 0.7 }));
    front.position.z = 0.0105;
    b.add(front);
    b.rotation.set(-0.15, 0, (1 - i) * 0.05);
    seeds.add(b);
  });
  east.add(seeds);

  // 흙 포대
  const sack = hotspot(new THREE.Group(), "sack");
  const burlap = mat("#cfb88a", { surface: "cloth", roughness: 1, bump: 1.6 });
  const sackBody = turned([[0, 0], [0.24, 0], [0.29, 0.03], [0.305, 0.1], [0.3, 0.25], [0.28, 0.42], [0.262, 0.52], [0.275, 0.57], [0.287, 0.6], [0.28, 0.625], [0.255, 0.62], [0.245, 0.58], [0.24, 0.52]], burlap, 36);
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#5a4230", { surface: "soil", roughness: 1 }));
  heap.scale.y = 0.42;
  heap.position.y = 0.54;
  heap.receiveShadow = true;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.294, 0.306, 0.17, 14, 1, true, -0.42, 0.84),
    mat("#ffffff", { map: textTexture("흙", 192, 128, { bg: "#f1e6c8", color: "#5c4526", font: "bold 84px 'Noto Sans KR', sans-serif" }), roughness: 0.85 })
  );
  label.position.y = 0.32;
  // 다 판 뒤 흙에 꽂아 둔 꽃삽
  const trowelMesh = makeTrowel();
  trowelMesh.position.set(0.07, 0.6, 0.04);
  trowelMesh.rotation.set(-0.25, 0.4, -0.35);
  // 파낸 자리
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.032, 10, 22), mat("#6b4e38", { surface: "soil", roughness: 1 }));
  hole.rotation.x = -Math.PI / 2 + 0.35;
  hole.position.set(-0.04, 0.625, 0.1);
  sack.add(sackBody, heap, label, trowelMesh, hole);
  sack.position.set(2.0, 0, 0.6);
  east.add(sack);

  /* ── 서쪽: 수도와 세면대 ── */
  const west = walls.west;
  const pipeMat = () => mat("#b9c2c6", { metalness: 0.85, roughness: 0.28 });
  const faucet = hotspot(new THREE.Group(), "faucet");
  const pipes = new Kit();
  pipes.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, HEIGHT - 0.03, 0.09), v(0, 2.6, 0.12), v(0, 1.5, 0.12), v(0, 1.32, 0.125), v(0, 1.26, 0.19), v(0, 1.25, 0.3), v(0, 1.245, 0.39), v(0, 1.21, 0.42), v(0, 1.15, 0.42)]), 60, 0.034, 16));
  pipes.add(new THREE.CylinderGeometry(0.042, 0.045, 0.05, 20), place(0, 1.155, 0.42));
  for (const y of [1.62, 2.45]) pipes.add(new THREE.TorusGeometry(0.041, 0.01, 8, 20), place(0, y, 0.12, [Math.PI / 2, 0, 0])).box(0.03, 0.03, 0.1, 0, y, 0.06);
  for (const y of [1.36, 1.54]) pipes.add(new THREE.CylinderGeometry(0.046, 0.046, 0.034, 20), place(0, y, 0.12));
  pipes.add(new THREE.SphereGeometry(0.066, 20, 14), place(0, 1.45, 0.125));
  pipes.add(new THREE.CylinderGeometry(0.026, 0.036, 0.06, 16), place(0, 1.45, 0.17, [Math.PI / 2, 0, 0]));
  const stub = box(0.032, 0.032, 0.05, mat("#d2a550", { metalness: 0.75, roughness: 0.35 }), 0, 1.45, 0.215);
  // 밖의 나무에 묻히지 않게 뒤에 초록 나무판을 댄다
  const backing = new Kit();
  for (const x of [-0.24, 0, 0.24]) backing.box(0.232, 0.92, 0.03, x, 1.42, 0.055);
  backing.box(0.74, 0.06, 0.02, 0, 1.8, 0.078).box(0.74, 0.06, 0.02, 0, 1.05, 0.078);
  faucet.add(backing.mesh(mat("#4f8f6c", { surface: "wood", roughness: 0.55 })));
  const tap = new THREE.Group();
  tap.add(redCross(0.26, 0.046, 0.04));
  tap.position.set(0, 1.45, 0.21);
  faucet.add(pipes.mesh(pipeMat()), stub, tap, hitBox(0.5, 0.7, 0.5, 0, 1.38, 0.3));
  west.add(faucet);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.026, 0.33, 12),
    new THREE.MeshStandardMaterial({ color: "#9fd3ff", transparent: true, opacity: 0.6, roughness: 0.1 })
  );
  water.position.set(0, 0.98, 0.42);
  water.userData.noPick = true;
  west.add(water);
  // 세면대에 고이는 물
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.48), new THREE.MeshStandardMaterial({ color: "#7cc4ea", transparent: true, opacity: 0.75, roughness: 0.08, metalness: 0.1 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.83, 0.4);
  pool.userData.noPick = true;
  west.add(pool);

  const basin = hotspot(new THREE.Group(), "basin");
  const stoneMat = () => mat("#cfcabf", { surface: "stone", roughness: 0.7 });
  basin.add(box(1.1, 0.08, 0.6, stoneMat(), 0, 0.72, 0.4)); // 바닥
  basin.add(box(1.1, 0.18, 0.06, stoneMat(), 0, 0.84, 0.13));
  basin.add(box(1.1, 0.18, 0.06, stoneMat(), 0, 0.84, 0.67));
  basin.add(box(0.06, 0.18, 0.6, stoneMat(), -0.52, 0.84, 0.4));
  basin.add(box(0.06, 0.18, 0.6, stoneMat(), 0.52, 0.84, 0.4));
  basin.add(box(1.18, 0.04, 0.09, stoneMat(), 0, 0.935, 0.115), box(1.18, 0.04, 0.09, stoneMat(), 0, 0.935, 0.685), box(0.09, 0.04, 0.6, stoneMat(), -0.545, 0.935, 0.4), box(0.09, 0.04, 0.6, stoneMat(), 0.545, 0.935, 0.4));
  basin.add(turned([[0.22, 0], [0.22, 0.05], [0.17, 0.08], [0.14, 0.14], [0.13, 0.42], [0.15, 0.56], [0.22, 0.64], [0.24, 0.68]], stoneMat(), 28).translateZ(0.4));
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 18), mat("#8f989c", { metalness: 0.8, roughness: 0.35 }));
  drain.position.set(0, 0.7625, 0.42);
  basin.add(drain);
  west.add(basin);

  const hose = hotspot(new THREE.Group(), "hose");
  // 둥글게 감아 걸어 둔 호스 (한 줄로 이어진다)
  const turns: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.4;
    const r = 0.29 - (i % 48) * 0.0012 + (i > 48 ? -0.035 : 0);
    turns.push(v(Math.cos(a) * r * 0.92, Math.sin(a) * r - 0.02, 0.045 + Math.sin(i * 0.9) * 0.008 + (i / 96) * 0.075));
  }
  turns.push(v(0.31, -0.2, 0.14), v(0.33, -0.42, 0.13));
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 260, 0.021, 10), mat("#4fa35a", { roughness: 0.45 }));
  coil.castShadow = true;
  const hoseMetal = new Kit();
  hoseMetal.add(new THREE.CylinderGeometry(0.022, 0.028, 0.09, 14), place(0.333, -0.46, 0.13));
  hoseMetal.box(0.1, 0.14, 0.012, 0, 0.3, -0.03).add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 0.3, -0.03), v(0, 0.25, 0.08), v(0, 0.27, 0.17), v(0, 0.33, 0.18)]), 14, 0.011, 8));
  hose.add(coil, hoseMetal.mesh(mat("#c9a25a", { metalness: 0.75, roughness: 0.35 })));
  hose.position.set(-1.8, 1.4, 0.1);
  west.add(hose);

  const fern = hotspot(new THREE.Group(), "fern");
  const crate = new Kit();
  for (const y of [0.08, 0.22, 0.36]) for (const s of [-1, 1]) crate.box(0.52, 0.125, 0.022, 0, y, s * 0.25).box(0.022, 0.125, 0.52, s * 0.25, y, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) crate.box(0.045, 0.46, 0.045, x * 0.232, 0.23, z * 0.232);
  fern.add(crate.mesh(mat("#a98256", { surface: "wood", roughness: 0.75 })), box(0.46, 0.02, 0.46, mat("#4a3524", { surface: "soil", roughness: 1 }), 0, 0.4, 0));
  const fernLeaves = fronds({ count: 26, len: 0.78, seed: 3, feather: true, spread: 1.05, tones: ["#4f9440", "#5ea84c", "#3f8238", "#74b85a"] });
  fernLeaves.position.y = 0.4;
  fern.add(fernLeaves);
  fern.position.set(2.0, 0, 0.5);
  west.add(fern);

  /* ── 남쪽: 유리문과 꽃 ── */
  const south = walls.south;
  const doorFrameMat = greenMetal;
  south.add(box(0.1, DOOR_H + 0.1, 0.12, doorFrameMat(), -DOOR_W / 2 - 0.05, (DOOR_H + 0.1) / 2, 0));
  south.add(box(0.1, DOOR_H + 0.1, 0.12, doorFrameMat(), DOOR_W / 2 + 0.05, (DOOR_H + 0.1) / 2, 0));
  south.add(box(DOOR_W + 0.2, 0.1, 0.12, doorFrameMat(), 0, DOOR_H + 0.05, 0));

  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DOOR_W / 2, 0, 0);
  const dW = DOOR_W, dH = DOOR_H;
  doorHinge.add(box(0.08, dH, 0.05, doorFrameMat(), 0.04, dH / 2, 0));
  doorHinge.add(box(0.08, dH, 0.05, doorFrameMat(), dW - 0.04, dH / 2, 0));
  doorHinge.add(box(dW, 0.08, 0.05, doorFrameMat(), dW / 2, dH - 0.04, 0));
  doorHinge.add(box(dW, 0.1, 0.05, doorFrameMat(), dW / 2, 0.05, 0));
  const latch = turned([[0.012, 0], [0.012, 0.03], [0.022, 0.038], [0.03, 0.05], [0.026, 0.064], [0, 0.07]], mat("#d2a550", { metalness: 0.8, roughness: 0.3 }), 18);
  latch.rotation.x = Math.PI / 2;
  latch.position.set(dW - 0.04, 1.05, 0.025);
  doorHinge.add(latch);
  const doorGlass = glassPane(dW - 0.16, dH - 0.18, dW / 2, dH / 2);
  doorGlass.userData.noPick = false; // 문 유리는 눌러야 한다
  doorHinge.add(doorGlass);
  // 꽃 모양 장치: 활짝 핀 꽃과 같은 모양
  const lockAt = (m: THREE.Object3D, z: number) => {
    m.position.set(dW / 2, 1.25, z);
    doorHinge.add(m);
    return m;
  };
  const disk = (r: number, h: number, m: THREE.Material) => {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), m);
    d.rotation.x = Math.PI / 2;
    return d;
  };
  lockAt(disk(0.31, 0.03, mat("#4a9a72", { roughness: 0.42 })), 0.03);
  lockAt(disk(0.27, 0.01, mat("#1c4a34", { surface: false, roughness: 0.6 })), 0.045);
  const rim = lockAt(new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.016, 10, 56), mat("#d2a550", { metalness: 0.75, roughness: 0.34 })), 0.045) as THREE.Mesh;
  rim.castShadow = true;
  const socket = lockAt(disk(0.062, 0.012, mat("#14251c", { surface: false, roughness: 0.8 })), 0.078);
  const socketRim = lockAt(new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.007, 8, 32), mat("#d2a550", { metalness: 0.75, roughness: 0.34 })), 0.083);
  const ringMeshes = [petalRing(0.165, 0.056, 0.095, 0.016, 0), petalRing(0.092, 0.036, 0.058, 0.018, Math.PI / 8), new THREE.Mesh(new THREE.SphereGeometry(0.06, 28, 14), mat(HEX.red, { surface: false, roughness: 0.35 }))];
  ringMeshes[2].scale.z = 0.4;
  // 두 겹이 같은 색일 때도 나뉘어 보이게 꽃잎마다 어두운 테두리를 깐다
  lockAt(petalRing(0.165, 0.063, 0.102, 0.008, 0, "#2b120d"), 0.053);
  lockAt(petalRing(0.092, 0.043, 0.065, 0.012, Math.PI / 8, "#2b120d"), 0.07);
  ringMeshes.forEach((m, i) => lockAt(m, [0.054, 0.074, 0.09][i]));
  door.add(doorHinge);
  south.add(door);

  // 꽃 화분 (문 오른쪽)
  const flower = hotspot(new THREE.Group(), "flower");
  const bigPot = pot(0.26, 0.42);
  flower.add(bigPot);
  const greens = new Kit();
  greens.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 0.36, 0), v(0.015, 0.6, 0), v(-0.01, 0.9, 0), v(0, 1.2, 0.02)]), 24, 0.0165, 10), null, "#5a9a40");
  [[0.55, 0.9, 0.3], [0.66, 3.6, 0.32], [0.78, 2.2, 0.27], [0.9, 5.2, 0.24], [0.5, 4.6, 0.26], [0.62, 0, 0.24]].forEach(([y, a, len], i) => greens.add(leafGeometry(len, len * 0.42, 1.1, 0.22), place(0, y, 0, [0, a, 0]).multiply(place(0, 0, 0.01, [0.75, 0, 0])), i % 2 ? "#6fb550" : "#5ca343"));
  flower.add(greens.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 })));
  // 처진 봉오리
  const bud = new THREE.Group();
  const budStem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 1.18, 0.02), v(-0.06, 1.24, 0.03), v(-0.14, 1.2, 0.04), v(-0.175, 1.1, 0.045)]), 16, 0.0135, 8), mat("#5a9a40", { roughness: 0.6 }));
  const budHead = new Kit();
  for (let i = 0; i < 7; i++) budHead.add(leafGeometry(0.19, 0.085, -0.5, 0.3), place(-0.178, 1.11, 0.045, [Math.PI, (i / 7) * 6.283, 0]).multiply(place(0, 0, 0.022, [0.24, 0, 0])), i % 2 ? "#8bb35a" : "#a2c46c");
  bud.add(budStem, budHead.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 })));
  flower.add(bud);
  const blossom = bloom();
  blossom.position.set(0, 1.22, 0.04);
  blossom.rotation.x = -0.15;
  flower.add(blossom);
  flower.add(hitBox(0.6, 1.4, 0.6, 0, 0.7, 0));
  flower.position.set(1.9, 0, 0.55);
  south.add(flower);
  const flies = [butterfly("#f2a63a"), butterfly("#ef86b6")];
  flies.forEach((b) => south.add(b.g));

  // 벤치 (문 왼쪽)
  const benchSeat = hotspot(new THREE.Group(), "bench");
  const slats = new Kit();
  for (let i = 0; i < 4; i++) slats.box(1.4, 0.032, 0.088, 0, 0.462, -0.15 + i * 0.1);
  for (let i = 0; i < 3; i++) slats.box(1.4, 0.088, 0.028, 0, 0.66 + i * 0.105, -0.205 - i * 0.012);
  benchSeat.add(slats.mesh(plankMat()));
  // 돌돌 말린 쇠다리
  const iron = new Kit();
  for (const x of [-0.58, 0.58]) {
    iron.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(x, 0, 0.21), v(x, 0.16, 0.13), v(x, 0.34, 0.2), v(x, 0.435, 0.16), v(x, 0.44, -0.1), v(x, 0.52, -0.2), v(x, 0.92, -0.25)]), 40, 0.017, 8));
    iron.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(x, 0, -0.25), v(x, 0.18, -0.15), v(x, 0.34, -0.2), v(x, 0.44, -0.12)]), 20, 0.017, 8));
    iron.add(new THREE.TorusGeometry(0.06, 0.012, 8, 20), place(x, 0.22, -0.01, [0, Math.PI / 2, 0]));
    iron.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(x, 0.62, -0.2), v(x, 0.68, -0.05), v(x, 0.66, 0.12), v(x, 0.58, 0.19), v(x, 0.46, 0.17)]), 20, 0.015, 8));
  }
  benchSeat.add(iron.mesh(mat("#3c5a4a", { roughness: 0.45, metalness: 0.3 })));
  benchSeat.position.set(-1.9, 0, 0.45);
  south.add(benchSeat);

  // 구석마다 놓인 큰 화초
  for (const [x, z, seed, h] of [[-3.05, -3.0, 2, 1.25], [3.05, -3.05, 6, 1.05], [-3.05, 2.95, 9, 1.1]] as [number, number, number, number][]) {
    const g = pot(0.21, 0.36, seed === 6 ? "#e7e0d2" : "#b0603a");
    const l = broadleaf({ count: 14, height: h, size: 0.34, seed });
    l.position.y = 0.3;
    g.add(l);
    g.position.set(x, 0, z);
    scene.add(g);
  }

  /* ── 상태 반영 ── */
  let waterUntil = 0;
  let waterOn = false;
  let lastFaucetFlags = "";

  return {
    scene,
    light: { fill: 0, env: 0.45, exposure: 1.05 }, // 이미 밝은 방
    shade: [{ half: HALF, height: HEIGHT, skip: ["north", "east", "south", "west", "ceiling"] }],
    walk: { half: HALF, solids: [shelf, chest, bench, sack, basin, fern, flower, benchSeat] },
    closeups: {
      shelf: { scene: "north", eye: v(0, 1.45, -1.7), look: v(0, 1.05, -3.2), hotspots: ["pots", "sign"] },
      box: { scene: "north", eye: v(1.6, 1.2, -1.45), look: v(1.82, 0.25, -2.86), hotspots: ["box"] },
      bench: { scene: "east", eye: v(1.4, 1.55, 0), look: v(3.2, 0.7, 0), hotspots: ["drawer", "can", "seeds"] },
      faucet: { scene: "west", eye: v(-1.5, 1.5, 0), look: v(-3.3, 1.1, 0), hotspots: ["faucet", "basin"] },
      flower: { scene: "south", eye: v(-1.9, 1.45, 1.6), look: v(-1.9, 1.0, 3.1), hotspots: ["flower"] },
      door: { scene: "south", eye: v(0, 1.4, 1.7), look: v(0, 1.25, 3.5), hotspots: ["door"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const rings = s.inputs.rings ?? ["red", "red", "red"];
      ringMeshes.forEach((m, i) => (m.material as THREE.MeshStandardMaterial).color.set(HEX[rings[i]]));
      ringMeshes[2].visible = !!f.discOn;
      socket.visible = socketRim.visible = !f.discOn;
      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.75 : 0, 0) });

      animate(drawer, { position: f.drawerOpen ? drawerOpen : drawerClosed });
      handleItem.visible = !!f.drawerOpen && !f.handleTaken;
      can.visible = !f.canTaken;
      animate(lid, { rotation: e(f.boxOpen ? -1.9 : 0, 0, 0) });
      chestLock.visible = !f.boxOpen;
      trowelItem.visible = !!f.boxOpen && !f.trowelTaken;
      trowelMesh.visible = hole.visible = !!f.dug;

      tap.visible = !!f.handleOn;
      stub.visible = !f.handleOn;

      bud.visible = !f.bloomed;
      blossom.visible = !!f.bloomed;
      flies.forEach((b) => (b.g.visible = !!f.bloomed));
      // 꽃은 작게 숨어 있다가 물을 주면 피어난다
      if (f.bloomed) animate(blossom, { scale: 1.5 });
      else blossom.scale.setScalar(0.01);

      // 수도를 틀면(물통이 바뀌면) 잠깐 물줄기를 보여준다
      const key = `${f.handleOn}|${s.inventory.includes("canFull")}|${f.bloomed}`;
      if (lastFaucetFlags && key !== lastFaucetFlags && f.handleOn) waterUntil = performance.now() / 1000 + 1.6;
      lastFaucetFlags = key;
      waterOn = !!f.waterOn;
    },
    tick(t) {
      water.visible = waterOn || t < waterUntil;
      pool.visible = water.visible;
      if (water.visible) water.scale.y = 0.9 + Math.sin(t * 40) * 0.1;
      // 꽃이 살랑거린다
      blossom.rotation.z = Math.sin(t * 1.3) * 0.05;
      sunDisc.rotation.y = t * 0.1;
      // 나비가 꽃 둘레를 천천히 맴돈다
      if (flies[0].g.visible)
        flies.forEach((b, i) => {
          const a = t * (0.5 + i * 0.13) + i * 2.6;
          b.g.position.set(1.9 + Math.cos(a) * (0.42 + i * 0.12), 1.42 + i * 0.16 + Math.sin(t * 1.7 + i) * 0.07, 0.62 + Math.sin(a) * 0.22);
          b.g.rotation.set(-0.35, Math.sin(a) * 0.6, Math.sin(t * 0.9 + i) * 0.3);
          const flap = 0.25 + Math.abs(Math.sin(t * 7 + i)) * 0.95;
          b.wings[0].rotation.y = -flap;
          b.wings[1].rotation.y = flap;
        });
    },
  };
}
