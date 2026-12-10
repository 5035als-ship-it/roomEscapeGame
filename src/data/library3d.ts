import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, svgTexture, type Room3D } from "../engine/view3d";
import { COLORS, SHELF_BOOKS, clockFace, painting } from "./library";

/**
 * 「잠긴 서재」 3D 버전.
 * 방은 7m × 7m, 천장 3.2m. 카메라는 가운데에서 네 벽을 바라본다.
 * 벽마다 그룹을 하나씩 두고, 그룹 안에서는 "벽 = z 0, 방 안쪽 = +z, 오른쪽 = +x" 로 배치한다.
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const WALLS = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 } as const;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/* ───────────── 재질 ───────────── */

const wallpaper = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#5e4733";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(0,0,0,0.09)";
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 256);
  g.fillStyle = "rgba(224,179,84,0.10)";
  for (let y = 16; y < 256; y += 64) for (let x = 48; x < 256; x += 64) g.fillRect(x - 2, y, 4, 12);
});
wallpaper.wrapS = wallpaper.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  const tones = ["#3a291b", "#33241a", "#402d1d", "#2e2016"];
  for (let row = 0; row < 8; row++) {
    let x = -((row * 97) % 256);
    while (x < 512) {
      const w = 180 + ((row * 31 + x) % 140);
      g.fillStyle = tones[(row + Math.abs(x)) % tones.length];
      g.fillRect(x, row * 64, w, 64);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(x, row * 64, 2, 64);
      x += w;
    }
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(0, row * 64, 512, 2);
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);

const wood = () => mat("#4a2f1a", { roughness: 0.7 });
const darkWood = () => mat("#2a1a0e", { roughness: 0.85 });
const brass = () => mat("#d6b25e", { metalness: 0.85, roughness: 0.3 });

/* ───────────── 작은 물건 ───────────── */

function makeKey(color: string, size: number) {
  const g = new THREE.Group();
  const m = mat(color, { metalness: 0.9, roughness: 0.25 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035 * size, 0.01 * size, 8, 20), m);
  ring.position.x = -0.06 * size;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * size, 0.008 * size, 0.1 * size, 8), m);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.02 * size;
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.012 * size, 0.03 * size, 0.01 * size), m);
  tooth1.position.set(0.055 * size, -0.018 * size, 0);
  const tooth2 = tooth1.clone();
  tooth2.position.x = 0.035 * size;
  g.add(ring, shaft, tooth1, tooth2);
  g.rotation.x = -Math.PI / 2; // 바닥에 눕힌다
  return g;
}

function makeMagnifier() {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 8, 24), brass());
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.048, 24),
    mat("#bfe3ff", { transparent: true, opacity: 0.45, metalness: 0.2, roughness: 0.05 })
  );
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.1, 8), mat("#3b2414"));
  handle.position.set(0.1, 0, 0);
  handle.rotation.z = Math.PI / 2;
  g.add(rim, glass, handle);
  g.rotation.x = -Math.PI / 2;
  return g;
}

/** 책 여러 권을 한 줄로 꽂는다 (장식용) */
function bookRow(x0: number, x1: number, y: number, seed: number) {
  const palette = ["#6b4a2f", "#7a5a3a", "#4e3b2a", "#8a6b48", "#5a3e2b", "#3f4a3a", "#5b2f2f"];
  const g = new THREE.Group();
  let x = x0;
  let i = seed;
  while (true) {
    const w = 0.06 + ((i * 7) % 5) * 0.012;
    const h = 0.3 + ((i * 13) % 7) * 0.025;
    if (x + w > x1) break;
    const b = box(w, h, 0.26, mat(palette[i % palette.length]), x + w / 2, y + h / 2, 0.2);
    if (i % 5 === 3) b.rotation.z = 0.12; // 살짝 기울어진 책
    g.add(b);
    x += w + 0.006;
    i++;
  }
  return hotspot(g, "plainBooks");
}

/* ───────────── 벽 ───────────── */

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = wallpaper.clone();
  tex.repeat.set(w / 1.2, h / 1.2);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

function wallGroup(name: keyof typeof WALLS) {
  const g = new THREE.Group();
  const yaw = WALLS[name];
  g.rotation.y = yaw;
  g.position.set(-Math.sin(yaw) * HALF, 0, -Math.cos(yaw) * HALF);
  return g;
}

/* ───────────── 방 만들기 ───────────── */

export function createLibrary3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0d0906");
  scene.fog = new THREE.Fog("#0d0906", 6, 14);

  /* 조명 */
  scene.add(new THREE.HemisphereLight("#8a7560", "#1c120b", 0.9));
  const chandelier = new THREE.PointLight("#ffcf8a", 14, 0, 1.6);
  chandelier.position.set(0, 2.85, 0.3);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  chandelier.shadow.radius = 4;
  scene.add(chandelier);
  const moon = new THREE.DirectionalLight("#8fb0ff", 0.35);
  moon.position.set(6, 4, 1);
  scene.add(moon);

  /* 바닥·천장 */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#2a1d12"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 걸레받이·천장 몰딩
  for (const name of Object.keys(WALLS) as (keyof typeof WALLS)[]) {
    const g = wallGroup(name);
    g.add(box(HALF * 2, 0.14, 0.03, darkWood(), 0, 0.07, 0.015));
    g.add(box(HALF * 2, 0.12, 0.08, wood(), 0, HEIGHT - 0.06, 0.04));
    scene.add(g);
  }

  /* ── 북쪽: 책장 ── */
  const north = wallGroup("north");
  north.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(north);

  const shelf = new THREE.Group();
  const W = 3.0, H = 2.7, D = 0.45, T = 0.05;
  shelf.add(box(W, H, 0.03, darkWood(), 0, H / 2, 0.015)); // 뒤판
  shelf.add(box(T, H, D, wood(), -W / 2 + T / 2, H / 2, D / 2));
  shelf.add(box(T, H, D, wood(), W / 2 - T / 2, H / 2, D / 2));
  shelf.add(box(W, T, D, wood(), 0, H - T / 2, D / 2));
  const boards = [0.55, 1.15, 1.75, 2.35];
  boards.forEach((y) => shelf.add(box(W - 2 * T, T, D, wood(), 0, y - T / 2, D / 2)));
  const inner0 = -W / 2 + T + 0.02, inner1 = W / 2 - T - 0.02;
  shelf.add(bookRow(inner0, inner1, 0.55, 1));
  shelf.add(bookRow(inner0, inner1, 1.75, 9));
  shelf.add(bookRow(inner0, -0.55, 1.15, 3));
  shelf.add(bookRow(0.6, inner1, 1.15, 5));

  // 색깔 책 다섯 권 (퍼즐)
  const colorBooks = SHELF_BOOKS.map((c, i) => {
    const b = new THREE.Group();
    const cover = box(0.17, 0.46, 0.3, mat(COLORS[c].fill, { roughness: 0.55 }), 0, 0.23, 0);
    const band = (y: number) => box(0.172, 0.025, 0.302, mat("#f4d58d", { metalness: 0.6, roughness: 0.35 }), 0, y, 0);
    b.add(cover, band(0.08), band(0.38));
    b.position.set(-0.44 + i * 0.22, 1.15, 0.22);
    shelf.add(hotspot(b, "book", { color: c }));
    return b;
  });

  // 맨 아래 비밀 칸: 아래쪽 경첩으로 앞으로 젖혀진다
  const compartment = hotspot(new THREE.Group(), "compartment");
  compartment.add(box(W - 2 * T, 0.48, 0.02, darkWood(), 0, 0.29, 0.05)); // 안쪽 벽
  const panel = new THREE.Group();
  panel.position.set(0, 0.06, D - 0.02);
  const plank = box(W - 2 * T, 0.46, 0.03, mat("#3d2715"), 0, 0.23, 0);
  const seam = box(0.82, 0.38, 0.035, mat("#33200f"), 0, 0.23, 0);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), brass());
  knob.position.set(0, 0.36, 0.03);
  panel.add(plank, seam, knob);
  compartment.add(panel);
  const smallKey = makeKey("#c9a14a", 1);
  smallKey.position.set(0, 0.1, 0.25);
  compartment.add(smallKey);
  compartment.add(hitBox(W - 2 * T, 0.5, D + 0.1, 0, 0.3, D / 2 + 0.05));
  // 열리면 안쪽을 비추는 작은 불빛
  const compLight = new THREE.PointLight("#ffd27a", 0, 1.2, 1.5);
  compLight.position.set(0, 0.45, 0.35);
  compartment.add(compLight);
  shelf.add(compartment);
  north.add(shelf);
  // 책장 아래 칸이 보이도록 비추는 보조 조명
  const shelfFill = new THREE.PointLight("#ffcf8a", 0.8, 2.2, 1.5);
  shelfFill.position.set(0, 0.7, 1.3);
  north.add(shelfFill);

  // 화분
  const plant = hotspot(new THREE.Group(), "plant");
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.42, 20), mat("#8a4b2a"));
  pot.position.y = 0.21;
  pot.castShadow = true;
  plant.add(pot);
  [[0, 0.75, 0, 0.34], [-0.15, 0.95, 0.05, 0.22], [0.14, 0.9, -0.04, 0.24], [0.02, 1.1, 0.02, 0.18]].forEach(([x, y, z, r]) => {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat("#3f6b3a", { flatShading: true }));
    leaf.position.set(x, y, z);
    leaf.castShadow = true;
    plant.add(leaf);
  });
  plant.position.set(-2.5, 0, 0.5);
  north.add(plant);

  /* ── 동쪽: 책상 ── */
  const east = wallGroup("east");
  east.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(east);

  // 창문
  const windowG = hotspot(new THREE.Group(), "window");
  windowG.add(box(1.5, 1.15, 0.08, wood(), 0, 0, 0.04));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.97), mat("#16233d", { emissive: "#0b1426", roughness: 0.15, metalness: 0.3 }));
  glass.position.z = 0.081;
  windowG.add(glass);
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: "#f1e6b0" }));
  moonDisc.position.set(0.35, 0.22, 0.083);
  const moonShadow = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshBasicMaterial({ color: "#16233d" }));
  moonShadow.position.set(0.39, 0.25, 0.084);
  windowG.add(moonDisc, moonShadow);
  windowG.add(box(0.05, 0.97, 0.06, wood(), 0, 0, 0.1));
  windowG.add(box(1.32, 0.05, 0.06, wood(), 0, 0, 0.1));
  windowG.add(box(1.6, 0.06, 0.16, wood(), 0, -0.6, 0.08)); // 창턱
  windowG.position.set(0, 2.0, 0);
  east.add(windowG);

  // 책상
  const deskTopY = 0.8, deskD = 0.8;
  const deskTop = box(2.7, 0.06, deskD, wood(), 0, deskTopY - 0.03, deskD / 2);
  east.add(deskTop);
  [[-1.28, 0.1], [1.28, 0.1], [-1.28, deskD - 0.08], [1.28, deskD - 0.08]].forEach(([x, z]) =>
    east.add(box(0.08, deskTopY - 0.06, 0.08, darkWood(), x, (deskTopY - 0.06) / 2, z))
  );
  // 서랍장 몸통 (서랍 오른쪽)
  east.add(box(0.75, 0.16, deskD - 0.05, darkWood(), 0.6, deskTopY - 0.14, deskD / 2 - 0.02));

  // 서랍: 앞으로 빠진다
  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerFront = box(0.66, 0.14, 0.03, mat("#6b4524"), 0, 0, 0.36);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), brass());
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0, 0.01, 0.38);
  const handleBar = box(0.16, 0.02, 0.02, brass(), 0, -0.035, 0.385);
  drawer.add(drawerFront, keyhole, handleBar);
  drawer.add(box(0.6, 0.02, 0.7, mat("#2a1a0e"), 0, -0.06, 0)); // 바닥
  drawer.add(box(0.02, 0.1, 0.7, mat("#2a1a0e"), -0.3, -0.02, 0));
  drawer.add(box(0.02, 0.1, 0.7, mat("#2a1a0e"), 0.3, -0.02, 0));
  const magnifier = makeMagnifier();
  magnifier.position.set(-0.05, -0.035, -0.05);
  drawer.add(magnifier);
  drawer.add(hitBox(0.66, 0.2, 0.75, 0, 0, 0.05));
  east.add(drawer);
  const drawerClosed = v(0.6, deskTopY - 0.14, deskD / 2 + 0.03);
  const drawerOpen = v(0.6, deskTopY - 0.14, deskD / 2 + 0.58); // 안이 보이도록 깊게 빠진다

  // 금고: 책상 아래 왼쪽, 왼쪽 경첩
  const safe = hotspot(new THREE.Group(), "safe");
  const S = 0.55;
  // 안이 보이도록 판 다섯 장으로 만든다
  const steel = () => mat("#585e64", { metalness: 0.6, roughness: 0.45 });
  const st = 0.04;
  safe.add(box(S, S, st, mat("#15181b"), 0, S / 2, -S / 2 + st / 2));
  safe.add(box(st, S, S, steel(), -S / 2 + st / 2, S / 2, 0));
  safe.add(box(st, S, S, steel(), S / 2 - st / 2, S / 2, 0));
  safe.add(box(S, st, S, steel(), 0, S - st / 2, 0));
  safe.add(box(S, st, S, mat("#15181b"), 0, st / 2, 0));
  const brassKey = makeKey("#e0b354", 1.6);
  brassKey.position.set(0, st + 0.01, 0.05);
  safe.add(brassKey);
  const safeDoor = new THREE.Group();
  safeDoor.position.set(-S / 2, 0, S / 2 + 0.015);
  const doorPlate = box(S, S, 0.03, mat("#6a7177", { metalness: 0.7, roughness: 0.35 }), S / 2, S / 2, 0);
  const screen = canvasTexture(128, 64, (g) => {
    g.fillStyle = "#1f2a22";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#7cf29a";
    g.font = "bold 34px monospace";
    g.textAlign = "center";
    g.fillText("----", 64, 44);
  });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), mat("#ffffff", { map: screen, emissive: "#7cf29a", emissiveIntensity: 0.25, emissiveMap: screen }));
  display.position.set(S / 2 - 0.1, S / 2 + 0.1, 0.017);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 24), mat("#8e959b", { metalness: 0.8, roughness: 0.3 }));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(S / 2 + 0.12, S / 2 - 0.06, 0.03);
  const dialMark = box(0.015, 0.05, 0.01, mat("#22262a"), S / 2 + 0.12, S / 2 - 0.03, 0.05);
  safeDoor.add(doorPlate, display, dial, dialMark);
  safe.add(safeDoor);
  safe.add(hitBox(S + 0.02, S + 0.02, S + 0.04, 0, S / 2, 0.02));
  safe.position.set(-0.75, 0, 0.82); // 책상 밑에서 살짝 나와 있다
  east.add(safe);

  // 편지
  const letterTex = canvasTexture(256, 160, (g) => {
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "#8a7a60";
    g.lineWidth = 3;
    [36, 62, 86, 108, 128].forEach((y, i) => {
      g.beginPath();
      g.moveTo(24, y);
      g.lineTo(232 - i * 22, y);
      g.stroke();
    });
  });
  const letter = hotspot(
    new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), mat("#ffffff", { map: letterTex, roughness: 0.9 })),
    "letter"
  );
  letter.rotation.set(-Math.PI / 2, 0, 0.15);
  letter.position.set(-0.6, deskTopY + 0.002, 0.45);
  letter.receiveShadow = true;
  east.add(letter);

  // 스탠드
  const lamp = hotspot(new THREE.Group(), "lamp");
  lamp.add(box(0.22, 0.04, 0.22, mat("#3b2a1a"), 0, 0.02, 0));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 8), mat("#3b2a1a"));
  pole.position.y = 0.25;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.17, 0.18, 20, 1, true),
    mat("#d9a441", { emissive: "#d98a2a", emissiveIntensity: 0.6, side: THREE.DoubleSide })
  );
  shade.position.y = 0.5;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: "#fff1c2" }));
  bulb.position.y = 0.44;
  bulb.userData.noPick = true;
  lamp.add(pole, shade, bulb);
  const lampLight = new THREE.PointLight("#ffbf6b", 2.2, 4, 1.5);
  lampLight.position.y = 0.42;
  lamp.add(lampLight);
  lamp.position.set(1.0, deskTopY, 0.3);
  east.add(lamp);
  // 책상 아래 금고가 너무 어둡지 않게 비추는 보조 조명
  const fill = new THREE.PointLight("#ffcf8a", 1.2, 2.5, 1.5);
  fill.position.set(-0.75, 0.9, 1.6);
  east.add(fill);

  /* ── 남쪽: 문 ── */
  const south = wallGroup("south");
  const DW = 1.2, DH = 2.3;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  scene.add(south);
  // 문 너머 빛
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(DW + 0.2, DH + 0.1), new THREE.MeshBasicMaterial({ color: "#fff6d8" }));
  outside.position.set(0, DH / 2, -0.12);
  outside.userData.noPick = true;
  south.add(outside);
  // 문틀
  south.add(box(0.12, DH + 0.1, 0.14, wood(), -DW / 2 - 0.06, (DH + 0.1) / 2, 0.04));
  south.add(box(0.12, DH + 0.1, 0.14, wood(), DW / 2 + 0.06, (DH + 0.1) / 2, 0.04));
  south.add(box(DW + 0.36, 0.14, 0.14, wood(), 0, DH + 0.07, 0.04));

  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  const slab = box(DW, DH, 0.06, mat("#6b4524", { roughness: 0.6 }), DW / 2, DH / 2, 0);
  doorHinge.add(slab);
  // 문 판넬 장식
  [[DH * 0.72, 0.8], [DH * 0.3, 0.95]].forEach(([y, h]) =>
    doorHinge.add(box(DW - 0.3, h * 0.6, 0.02, mat("#5d3b1f"), DW / 2, y, 0.035))
  );
  const knobD = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), brass());
  knobD.position.set(DW - 0.13, 1.05, 0.07);
  const plate = box(0.06, 0.16, 0.01, brass(), DW - 0.13, 0.96, 0.035);
  doorHinge.add(knobD, plate);
  door.add(doorHinge);
  south.add(door);
  // 문 열리면 쏟아지는 빛
  const doorLight = new THREE.PointLight("#fff1c2", 0, 6, 1.2);
  doorLight.position.set(0, 1.4, 0.6);
  south.add(doorLight);

  // 옷걸이
  const coatRack = hotspot(new THREE.Group(), "coatRack");
  const rackPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 10), mat("#3b2414"));
  rackPole.position.y = 0.95;
  rackPole.castShadow = true;
  const rackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.05, 16), mat("#3b2414"));
  rackBase.position.y = 0.025;
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 0.85, 16), mat("#6a2b2b", { roughness: 0.95 }));
  coat.position.set(0, 1.35, 0.1);
  coat.castShadow = true;
  const collar = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#5a2222"));
  collar.position.set(0, 1.75, 0.1);
  coatRack.add(rackPole, rackBase, coat, collar);
  coatRack.position.set(-1.7, 0, 0.5);
  south.add(coatRack);

  // 카펫
  const rug = hotspot(new THREE.Group(), "rug");
  const rugBody = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat("#7a2e2e", { roughness: 1 }));
  const rugEdge = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), mat("#c9a04a", { roughness: 1 }));
  rugEdge.position.z = 0.001;
  rug.add(rugBody, rugEdge);
  rug.rotation.x = -Math.PI / 2;
  rug.scale.set(1.15, 0.6, 1);
  rug.position.set(0, 0.005, 1.25);
  rugBody.receiveShadow = true;
  south.add(rug);

  /* ── 서쪽: 그림과 시계 ── */
  const west = wallGroup("west");
  west.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(west);

  const paintingSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 304 214">${painting(12, 12, 280, 190)}</svg>`;
  const paintingG = hotspot(new THREE.Group(), "painting");
  paintingG.add(box(1.78, 1.26, 0.05, mat("#6b4a14"), 0, 0, 0.025));
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.21), mat("#ffffff", { map: svgTexture(paintingSvg, 1024, 720), roughness: 0.7 }));
  canvasMesh.position.z = 0.052;
  paintingG.add(canvasMesh);
  paintingG.position.set(-1.0, 1.75, 0);
  west.add(paintingG);

  const clockSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${clockFace(100, 100, 88)}</svg>`;
  const clock = hotspot(new THREE.Group(), "clock");
  const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40), mat("#8a5a2b", { roughness: 0.5 }));
  clockBody.rotation.x = Math.PI / 2;
  clockBody.position.z = 0.04;
  clockBody.castShadow = true;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), mat("#ffffff", { map: svgTexture(clockSvg, 512, 512), roughness: 0.5 }));
  face.position.z = 0.082;
  clock.add(clockBody, face);
  clock.position.set(1.6, 2.15, 0);
  west.add(clock);

  // 지구본 + 작은 탁자
  const globe = hotspot(new THREE.Group(), "globe");
  globe.add(box(0.7, 0.55, 0.45, mat("#5a3a1f"), 0, 0.275, 0.3));
  const globeTex = canvasTexture(256, 128, (g) => {
    g.fillStyle = "#3d7ab8";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#5f9b4f";
    [[40, 40, 30, 22], [70, 80, 14, 24], [140, 36, 40, 18], [150, 70, 18, 26], [210, 90, 22, 12]].forEach(([x, y, rx, ry]) => {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
      g.fill();
    });
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 20), mat("#ffffff", { map: globeTex, roughness: 0.4 }));
  sphere.position.set(0, 0.86, 0.3);
  sphere.rotation.z = 0.41;
  sphere.castShadow = true;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.01, 8, 32, Math.PI), brass());
  arc.position.copy(sphere.position);
  arc.rotation.z = 0.41 - Math.PI / 2;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.12, 10), brass());
  stem.position.set(0, 0.61, 0.3);
  globe.add(sphere, arc, stem);
  globe.position.set(1.6, 0, 0);
  west.add(globe);

  /* ── 상태 반영 ── */
  return {
    scene,
    // 월드 좌표: 북쪽 벽 z=-3.5, 동쪽 x=+3.5, 서쪽 x=-3.5
    // 자유 시점에서 통과할 수 없는 가구
    walk: { half: HALF, solids: [shelf, plant, deskTop, safe, coatRack, globe] },
    closeups: {
      shelf: { scene: "north", eye: v(0, 1.05, -1.5), look: v(0, 0.85, -3.3), hotspots: ["book", "compartment", "plainBooks"] },
      desk: { scene: "east", eye: v(1.15, 1.5, -0.2), look: v(3.3, 0.45, -0.2), hotspots: ["drawer", "safe", "letter", "lamp"] },
      painting: { scene: "west", eye: v(-1.75, 1.75, 1.0), look: v(-3.5, 1.72, 1.0), hotspots: ["painting"] },
      clock: { scene: "west", eye: v(-2.2, 2.0, -1.6), look: v(-3.5, 2.1, -1.6), hotspots: ["clock"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const pressed = s.inputs.books ?? [];
      colorBooks.forEach((b, i) => {
        const isIn = !!f.compartmentOpen || pressed.includes(SHELF_BOOKS[i]);
        animate(b, { position: v(b.position.x, 1.15, isIn ? 0.1 : 0.22) });
      });
      animate(panel, { rotation: e(f.compartmentOpen ? 1.45 : 0, 0, 0) });
      smallKey.visible = !!f.compartmentOpen && !f.keyTaken;
      compLight.intensity = f.compartmentOpen ? 0.6 : 0;

      animate(drawer, { position: f.drawerOpen ? drawerOpen : drawerClosed });
      magnifier.visible = !!f.drawerOpen && !f.magnifierTaken;

      animate(safeDoor, { rotation: e(0, f.safeOpen ? -1.9 : 0, 0) });
      brassKey.visible = !!f.safeOpen && !f.brassKeyTaken;

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.75 : 0, 0) });
      doorLight.intensity = f.doorOpen ? 6 : 0;
    },
    tick(t) {
      // 샹들리에가 아주 살짝 일렁인다
      chandelier.intensity = 14 + Math.sin(t * 2.3) * 0.4 + Math.sin(t * 5.1) * 0.25;
      sphere.rotation.y = t * 0.08;
    },
  };
}
