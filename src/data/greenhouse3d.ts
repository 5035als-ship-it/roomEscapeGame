import * as THREE from "three";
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
import { HEX, PETALS, SPROUTS, type Dir } from "./greenhouse";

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

const frameMat = () => mat("#e9efe9", { roughness: 0.5, metalness: 0.2 });
const plankMat = () => mat("#9a7a52", { roughness: 0.75 });
const legMat = () => mat("#7a5c3a");
const terracotta = () => mat("#b5603a", { roughness: 0.9 });
const leafMat = (c = "#5fa043") => mat(c, { roughness: 0.7, side: THREE.DoubleSide });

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

/** 낮은 돌 받침 + 유리 + 흰 창살. door 가 있으면 가운데를 비운다 */
function glassWall(g: THREE.Group, withDoor: boolean) {
  const base = 0.45;
  const stone = () => mat("#a49884", { roughness: 0.95 });
  const add = (x0: number, x1: number) => {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    g.add(box(w, base, 0.18, stone(), cx, base / 2, 0));
    if (withDoor) {
      g.add(glassPane(w, HEIGHT - base, cx, base + (HEIGHT - base) / 2));
    }
  };
  if (withDoor) {
    add(-HALF, -DOOR_W / 2 - 0.08);
    add(DOOR_W / 2 + 0.08, HALF);
    g.add(glassPane(DOOR_W + 0.16, HEIGHT - DOOR_H - 0.1, 0, DOOR_H + 0.1 + (HEIGHT - DOOR_H - 0.1) / 2));
  } else {
    g.add(box(HALF * 2, base, 0.18, stone(), 0, base / 2, 0));
    g.add(glassPane(HALF * 2, HEIGHT - base, 0, base + (HEIGHT - base) / 2));
  }
  // 세로 창살 (문 자리는 건너뛴다)
  for (let x = -3; x <= 3; x += 1) {
    if (withDoor && Math.abs(x) < 1) continue;
    g.add(box(0.06, HEIGHT - base, 0.06, frameMat(), x, base + (HEIGHT - base) / 2, 0));
  }
  // 가로 창살
  const rail = (y: number, x0 = -HALF, x1 = HALF) => g.add(box(x1 - x0, 0.06, 0.06, frameMat(), (x0 + x1) / 2, y, 0));
  if (withDoor) {
    rail(1.6, -HALF, -DOOR_W / 2 - 0.08);
    rail(1.6, DOOR_W / 2 + 0.08, HALF);
  } else rail(1.6);
  rail(HEIGHT - 0.03);
  rail(base);
}

/* ───────────── 식물 ───────────── */

/** 새싹: 고개 숙인 방향으로 줄기가 꺾인다 */
function sprout(dir: Dir) {
  const g = new THREE.Group();
  const stemMat = mat("#4f8a3c");
  const low = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 6), stemMat);
  low.position.y = 0.07;
  g.add(low);
  const neck = new THREE.Group();
  neck.position.y = 0.14;
  // 왼쪽(-x)으로 숙이면 +z 축으로 돌린다
  const tilt = { up: 0, left: 1.15, right: -1.15, down: 2.4 }[dir];
  neck.rotation.z = tilt;
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.12, 6), stemMat);
  upper.position.y = 0.06;
  neck.add(upper);
  const leafGeo = new THREE.SphereGeometry(0.045, 10, 6);
  const l1 = new THREE.Mesh(leafGeo, leafMat("#6fb24f"));
  l1.scale.set(1, 0.35, 0.5);
  l1.position.set(-0.035, 0.12, 0);
  l1.rotation.z = 0.5;
  const l2 = new THREE.Mesh(leafGeo, leafMat("#5fa043"));
  l2.scale.set(1, 0.35, 0.5);
  l2.position.set(0.035, 0.12, 0);
  l2.rotation.z = -0.5;
  neck.add(l1, l2);
  g.add(neck);
  return g;
}

function pot(r: number, h: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.72, h, 20), terracotta());
  body.position.y = h / 2;
  body.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.08, h * 0.16, 20), mat("#c9714a", { roughness: 0.9 }));
  rim.position.y = h - h * 0.08;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 20), mat("#4a3426"));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = h - 0.01;
  g.add(body, rim, soil);
  return g;
}

/** 활짝 핀 꽃 (방 안쪽을 바라본다) */
function bloom() {
  const g = new THREE.Group();
  const ring = (n: number, len: number, wid: number, dist: number, color: string, offset: number, z: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + offset;
      const p = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat(HEX[color], { roughness: 0.6 }));
      p.scale.set(wid, len, 0.012);
      p.position.set(Math.sin(a) * dist, Math.cos(a) * dist, z);
      p.rotation.z = -a;
      p.castShadow = true;
      g.add(p);
    }
  };
  ring(8, 0.075, 0.04, 0.085, PETALS[0], 0, 0);
  ring(8, 0.045, 0.028, 0.05, PETALS[1], Math.PI / 8, 0.012);
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 10), mat(HEX[PETALS[2]], { roughness: 0.5 }));
  center.scale.z = 0.6;
  center.position.z = 0.025;
  g.add(center);
  return g;
}

/* ───────────── 방 만들기 ───────────── */

export function createGreenhouse3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#bfe3f0");
  scene.fog = new THREE.Fog("#cfe9ee", 12, 40);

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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat("#8cbb7a", { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);
  const rand = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const d = 8 + rand() * 14;
    const r = 0.6 + rand() * 1.2;
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(rand() > 0.5 ? "#6fa65a" : "#5c9450", { flatShading: true }));
    bush.position.set(Math.cos(a) * d, r * 0.6, Math.sin(a) * d);
    scene.add(bush);
  }
  // 문 밖 돌길
  for (let i = 0; i < 6; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 14), mat("#c9c1ae"));
    stone.position.set((i % 2 ? 0.15 : -0.15), 0.0, HALF + 0.7 + i * 0.8);
    stone.receiveShadow = true;
    scene.add(stone);
  }

  /* 바닥 타일 */
  const tiles = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#a49884";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#7d7364";
    g.lineWidth = 4;
    g.strokeRect(0, 0, 128, 128);
    g.strokeRect(128, 0, 128, 128);
    g.strokeRect(0, 128, 128, 128);
    g.strokeRect(128, 128, 128, 128);
    g.fillStyle = "rgba(255,255,255,0.05)";
    g.fillRect(8, 8, 112, 112);
    g.fillRect(136, 136, 112, 112);
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(3.5, 3.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: tiles, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* 유리벽·지붕 */
  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    glassWall(g, name === "south");
    scene.add(g);
    walls[name] = g;
  }
  const roof = new THREE.Group();
  const roofGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ color: "#dff2ee", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
  );
  roofGlass.rotation.x = Math.PI / 2;
  roofGlass.userData.noPick = true;
  roof.add(roofGlass);
  for (let x = -3; x <= 3; x += 1) roof.add(box(0.06, 0.06, HALF * 2, frameMat(), x, 0, 0));
  for (let z = -3; z <= 3; z += 1.5) roof.add(box(HALF * 2, 0.05, 0.05, frameMat(), 0, 0, z));
  roof.position.y = HEIGHT;
  roof.traverse((o) => ((o as THREE.Mesh).receiveShadow = false));
  scene.add(roof);

  /* ── 북쪽: 화분 선반 (단서) ── */
  const north = walls.north;
  const shelf = new THREE.Group();
  shelf.add(box(2.8, 0.06, 0.45, plankMat(), 0, 0.9, 0.4));
  [-1.25, 1.25].forEach((x) => {
    shelf.add(box(0.07, 0.9, 0.07, legMat(), x, 0.45, 0.25));
    shelf.add(box(0.07, 0.9, 0.07, legMat(), x, 0.45, 0.57));
  });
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
  const signTex = textTexture("새싹은 길을 기억한다", 512, 128, { bg: "#8a6b48", color: "#f5ecd8", font: "bold 44px 'Nanum Myeongjo', serif" });
  const board = box(1.3, 0.32, 0.04, mat("#8a6b48"), 0, 0, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.28), mat("#ffffff", { map: signTex }));
  face.position.z = 0.021;
  sign.add(board, face);
  [-0.5, 0.5].forEach((x) => {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.75, 4), mat("#6b4f33"));
    rope.position.set(x, 0.5, 0);
    sign.add(rope);
  });
  sign.position.set(0, 2.05, 0.35);
  north.add(sign);

  // 해: 유리 너머 하늘 높이
  const sunDisc = hotspot(new THREE.Group(), "sun");
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), new THREE.MeshBasicMaterial({ color: "#fff3b0", fog: false }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16), new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0.3, fog: false }));
  sunDisc.add(disc, halo);
  sunDisc.position.set(2.6, 3.6, -9);
  north.add(sunDisc);

  /* ── 동쪽: 작업대 ── */
  const east = walls.east;
  const bench = new THREE.Group();
  bench.add(box(2.8, 0.07, 0.75, plankMat(), 0, 0.85, 0.5));
  [[-1.3, 0.2], [1.3, 0.2], [-1.3, 0.82], [1.3, 0.82]].forEach(([x, z]) => bench.add(box(0.08, 0.82, 0.08, legMat(), x, 0.41, z)));
  bench.add(box(0.8, 0.16, 0.7, mat("#7a5c3a"), 0, 0.71, 0.48)); // 서랍장 몸통
  east.add(bench);

  // 방향 자물쇠 서랍
  const drawer = hotspot(new THREE.Group(), "drawer");
  const arrows = canvasTexture(256, 96, (g) => {
    g.fillStyle = "#8a6b48";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = "#3b2a1a";
    const tri = (pts: number[]) => {
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.fill();
    };
    tri([128, 14, 116, 32, 140, 32]);
    tri([128, 82, 116, 64, 140, 64]);
    tri([100, 48, 116, 36, 116, 60]);
    tri([156, 48, 140, 36, 140, 60]);
  });
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.03), [
    mat("#8a6b48"), mat("#8a6b48"), mat("#8a6b48"), mat("#8a6b48"), mat("#ffffff", { map: arrows }), mat("#8a6b48"),
  ]);
  front.position.z = 0.35;
  front.castShadow = true;
  drawer.add(front);
  drawer.add(box(0.66, 0.02, 0.68, mat("#3b2a1a"), 0, -0.06, 0));
  drawer.add(box(0.02, 0.1, 0.68, mat("#3b2a1a"), -0.33, -0.02, 0));
  drawer.add(box(0.02, 0.1, 0.68, mat("#3b2a1a"), 0.33, -0.02, 0));
  // 십자 손잡이 (서랍 안)
  const handleItem = new THREE.Group();
  handleItem.add(box(0.16, 0.025, 0.04, mat("#c0392b"), 0, 0, 0));
  handleItem.add(box(0.04, 0.025, 0.16, mat("#c0392b"), 0, 0, 0));
  handleItem.position.set(0, -0.035, -0.05);
  drawer.add(handleItem);
  drawer.add(hitBox(0.72, 0.2, 0.75, 0, 0, 0.05));
  east.add(drawer);
  const drawerClosed = v(0, 0.71, 0.5);
  const drawerOpen = v(0, 0.71, 1.05);

  // 물뿌리개
  const can = hotspot(new THREE.Group(), "can");
  const canMat = () => mat("#6f9c8a", { metalness: 0.5, roughness: 0.4 });
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.22, 20), canMat());
  canBody.position.y = 0.11;
  canBody.castShadow = true;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.3, 10), canMat());
  spout.position.set(0.2, 0.2, 0);
  spout.rotation.z = -0.9;
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.04, 12), mat("#5a8273"));
  rose.position.set(0.32, 0.29, 0);
  rose.rotation.z = -0.9;
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 8, 16, Math.PI), canMat());
  canHandle.position.set(-0.02, 0.22, 0);
  can.add(canBody, spout, rose, canHandle, hitBox(0.5, 0.4, 0.3, 0.08, 0.18, 0));
  can.position.set(-0.95, 0.885, 0.45);
  can.rotation.y = 0.4;
  east.add(can);

  // 씨앗 봉투
  const seeds = hotspot(new THREE.Group(), "seeds");
  ["#e3b23c", "#c0392b", "#2f6fb5"].forEach((c, i) => {
    const b = box(0.11, 0.15, 0.025, mat(c, { roughness: 0.9 }), 0.75 + i * 0.15, 0.96, 0.35);
    b.rotation.set(-0.15, 0, (i - 1) * 0.12);
    seeds.add(b);
  });
  east.add(seeds);

  // 흙 포대
  const sack = hotspot(new THREE.Group(), "sack");
  const sackBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.6, 16), mat("#c9b48a", { roughness: 1 }));
  sackBody.position.y = 0.3;
  sackBody.castShadow = true;
  const sackTop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#bba67c", { roughness: 1 }));
  sackTop.position.y = 0.6;
  sackTop.scale.y = 0.4;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), mat("#ffffff", { map: textTexture("흙", 128, 96, { bg: "#c9b48a", color: "#6b5a3a", font: "bold 60px serif" }) }));
  label.position.set(0, 0.33, 0.27);
  label.rotation.x = -0.13;
  sack.add(sackBody, sackTop, label);
  sack.position.set(2.0, 0, 0.6);
  east.add(sack);

  /* ── 서쪽: 수도와 세면대 ── */
  const west = walls.west;
  const pipeMat = () => mat("#8a9399", { metalness: 0.8, roughness: 0.3 });
  const faucet = hotspot(new THREE.Group(), "faucet");
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 12), pipeMat());
  riser.position.set(0, 1.85, 0.12);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), pipeMat());
  elbow.position.set(0, 1.25, 0.12);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.3, 12), pipeMat());
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 1.25, 0.27);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.12, 12), pipeMat());
  nozzle.position.set(0, 1.19, 0.42);
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16), pipeMat());
  valve.rotation.x = Math.PI / 2;
  valve.position.set(0, 1.45, 0.16);
  const stub = box(0.02, 0.06, 0.04, pipeMat(), 0, 1.45, 0.2);
  const tap = new THREE.Group();
  tap.add(box(0.2, 0.035, 0.035, mat("#c0392b"), 0, 0, 0), box(0.035, 0.2, 0.035, mat("#c0392b"), 0, 0, 0));
  tap.position.set(0, 1.45, 0.21);
  faucet.add(riser, elbow, arm, nozzle, valve, stub, tap, hitBox(0.35, 0.6, 0.5, 0, 1.35, 0.3));
  west.add(faucet);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: "#9fd3ff", transparent: true, opacity: 0.6, roughness: 0.1 })
  );
  water.position.set(0, 0.98, 0.42);
  water.userData.noPick = true;
  west.add(water);

  const basin = hotspot(new THREE.Group(), "basin");
  const stoneMat = () => mat("#b9b4aa", { roughness: 0.9 });
  basin.add(box(1.1, 0.08, 0.6, stoneMat(), 0, 0.72, 0.4)); // 바닥
  basin.add(box(1.1, 0.18, 0.06, stoneMat(), 0, 0.84, 0.13));
  basin.add(box(1.1, 0.18, 0.06, stoneMat(), 0, 0.84, 0.67));
  basin.add(box(0.06, 0.18, 0.6, stoneMat(), -0.52, 0.84, 0.4));
  basin.add(box(0.06, 0.18, 0.6, stoneMat(), 0.52, 0.84, 0.4));
  basin.add(box(0.3, 0.68, 0.3, mat("#a8a296"), 0, 0.34, 0.4));
  west.add(basin);

  const hose = hotspot(new THREE.Group(), "hose");
  [0.3, 0.23, 0.16].forEach((r, i) => {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 32), mat("#3f8a4a", { roughness: 0.6 }));
    coil.position.z = 0.05 + i * 0.04;
    coil.castShadow = true;
    hose.add(coil);
  });
  hose.add(box(0.08, 0.1, 0.06, mat("#6d6455"), 0, 0.35, 0.03));
  hose.position.set(-1.8, 1.4, 0.1);
  west.add(hose);

  const fern = hotspot(new THREE.Group(), "fern");
  const fernPot = box(0.5, 0.45, 0.5, mat("#8a7a66"), 0, 0.225, 0);
  fern.add(fernPot);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.8), leafMat(i % 2 ? "#4f8a3c" : "#5c9a46"));
    frond.position.set(Math.sin(a) * 0.16, 0.75, Math.cos(a) * 0.16);
    frond.rotation.set(0, a, 0);
    frond.rotateX(0.75);
    frond.castShadow = true;
    fern.add(frond);
  }
  fern.position.set(2.0, 0, 0.5);
  west.add(fern);

  /* ── 남쪽: 유리문과 꽃 ── */
  const south = walls.south;
  const doorFrameMat = () => mat("#2f4f3f", { roughness: 0.5, metalness: 0.3 });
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
  const doorGlass = glassPane(dW - 0.16, dH - 0.18, dW / 2, dH / 2);
  doorGlass.userData.noPick = false; // 문 유리는 눌러야 한다
  doorHinge.add(doorGlass);
  // 세 겹 원 장치
  const ringPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 40), doorFrameMat());
  ringPlate.rotation.x = Math.PI / 2;
  ringPlate.position.set(dW / 2, 1.25, 0.03);
  doorHinge.add(ringPlate);
  const ringMeshes = [0.22, 0.15, 0.075].map((r, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 40), mat(HEX.red, { roughness: 0.5 }));
    m.rotation.x = Math.PI / 2;
    m.position.set(dW / 2, 1.25, 0.05 + i * 0.012);
    doorHinge.add(m);
    return m;
  });
  door.add(doorHinge);
  south.add(door);

  // 꽃 화분 (문 오른쪽)
  const flower = hotspot(new THREE.Group(), "flower");
  const bigPot = pot(0.26, 0.42);
  flower.add(bigPot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.75, 8), mat("#4f8a3c"));
  stem.position.y = 0.42 + 0.37;
  flower.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 6), leafMat());
  leaf.scale.set(1, 0.3, 0.45);
  leaf.position.set(-0.08, 0.68, 0);
  leaf.rotation.z = 0.5;
  flower.add(leaf);
  // 처진 봉오리
  const bud = new THREE.Group();
  const budStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.25, 8), mat("#5b7a3c"));
  budStem.position.set(-0.07, 1.12, 0);
  budStem.rotation.z = 0.9;
  const budHead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), mat("#7a944f"));
  budHead.scale.set(0.8, 1.3, 0.8);
  budHead.position.set(-0.17, 1.03, 0);
  budHead.rotation.z = 0.6;
  bud.add(budStem, budHead);
  flower.add(bud);
  const blossom = bloom();
  blossom.position.set(0, 1.22, 0.04);
  blossom.rotation.x = -0.15;
  flower.add(blossom);
  flower.add(hitBox(0.6, 1.4, 0.6, 0, 0.7, 0));
  flower.position.set(1.9, 0, 0.55);
  south.add(flower);

  // 벤치 (문 왼쪽)
  const benchSeat = hotspot(new THREE.Group(), "bench");
  benchSeat.add(box(1.4, 0.06, 0.4, plankMat(), 0, 0.45, 0));
  benchSeat.add(box(1.4, 0.3, 0.05, plankMat(), 0, 0.75, -0.18));
  [-0.6, 0.6].forEach((x) => benchSeat.add(box(0.06, 0.45, 0.36, legMat(), x, 0.22, 0)));
  benchSeat.position.set(-1.9, 0, 0.45);
  south.add(benchSeat);

  /* ── 상태 반영 ── */
  let waterUntil = 0;
  let lastFaucetFlags = "";

  return {
    scene,
    light: { fill: 0, env: 0.15, exposure: 1.1 }, // 이미 밝은 방
    walk: { half: HALF, solids: [shelf, bench, sack, basin, fern, flower, benchSeat] },
    closeups: {
      shelf: { scene: "north", eye: v(0, 1.45, -1.7), look: v(0, 1.05, -3.2), hotspots: ["pots", "sign"] },
      bench: { scene: "east", eye: v(1.4, 1.55, 0), look: v(3.2, 0.7, 0), hotspots: ["drawer", "can", "seeds"] },
      faucet: { scene: "west", eye: v(-1.5, 1.5, 0), look: v(-3.3, 1.1, 0), hotspots: ["faucet", "basin"] },
      flower: { scene: "south", eye: v(-1.9, 1.45, 1.6), look: v(-1.9, 1.0, 3.1), hotspots: ["flower"] },
      door: { scene: "south", eye: v(0, 1.4, 1.7), look: v(0, 1.25, 3.5), hotspots: ["door"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const rings = s.inputs.rings ?? ["red", "red", "red"];
      ringMeshes.forEach((m, i) => (m.material as THREE.MeshStandardMaterial).color.set(HEX[rings[i]]));
      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.75 : 0, 0) });

      animate(drawer, { position: f.drawerOpen ? drawerOpen : drawerClosed });
      handleItem.visible = !!f.drawerOpen && !f.handleTaken;
      can.visible = !f.canTaken;

      tap.visible = !!f.handleOn;
      stub.visible = !f.handleOn;

      bud.visible = !f.bloomed;
      blossom.visible = !!f.bloomed;
      // 꽃은 작게 숨어 있다가 물을 주면 피어난다
      if (f.bloomed) animate(blossom, { scale: 1.5 });
      else blossom.scale.setScalar(0.01);

      // 수도를 틀면(물통이 바뀌면) 잠깐 물줄기를 보여준다
      const key = `${f.handleOn}|${s.inventory.includes("canFull")}|${f.bloomed}`;
      if (lastFaucetFlags && key !== lastFaucetFlags && f.handleOn) waterUntil = performance.now() / 1000 + 1.6;
      lastFaucetFlags = key;
    },
    tick(t) {
      water.visible = t < waterUntil;
      if (water.visible) water.scale.y = 0.9 + Math.sin(t * 40) * 0.1;
      // 꽃이 살랑거린다
      blossom.rotation.z = Math.sin(t * 1.3) * 0.05;
      sunDisc.rotation.y = t * 0.1;
    },
  };
}
