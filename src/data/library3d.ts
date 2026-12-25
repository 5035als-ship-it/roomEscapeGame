import * as THREE from "three";
import type { View3D } from "../engine/types";
import { halo } from "../engine/atmosphere";
import { nightView } from "../engine/outdoor";
import { bookPile, books, broadleaf, cornice, doorKnob, doorLeaf, drape, hinge, Kit, moulding, orientalRug, picture, place, pot, PROFILE, rug as makeRug, skirting, strip, turned, turnedLeg, wainscot } from "../engine/props";
import { parquet, printed } from "../engine/surfaces";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, wallPiece } from "../engine/view3d";
import { COLORS, SHELF_BOOKS, clockFace, painting } from "./library";
import { defs } from "../engine/paint";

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

/** 다마스크 벽지: 세로 줄 위에 꽃 모양이 엇갈려 놓인다 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#6f5740";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#664f39";
    for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 64, 512);
    const flower = (x: number, y: number, k: number) => {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.fillStyle = "#86694a";
      const petal = (a: number, d: number, rx: number, ry: number) => {
        g.save();
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, -d, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      };
      for (let i = 0; i < 6; i++) petal((i / 6) * Math.PI * 2, 17, 6.5, 14);
      for (const s of [-1, 1]) {
        petal(s * 0.5, 46, 6, 17);
        petal(Math.PI + s * 0.5, 46, 6, 17);
        petal(s * 1.15, 40, 5, 14);
        petal(Math.PI + s * 1.15, 40, 5, 14);
      }
      petal(0, 60, 5, 19);
      petal(Math.PI, 60, 5, 19);
      g.fillStyle = "#664f39";
      g.beginPath();
      g.arc(0, 0, 6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    for (let y = -1; y < 3; y++) for (let x = 0; x < 5; x++) flower(x * 128 - 32, y * 256 + (x % 2 ? 128 : 0) + 64, 1);
  });

const wood = () => mat("#6f4727", { surface: "wood", roughness: 0.52 });
const darkWood = () => mat("#4a2f17", { surface: "wood", roughness: 0.6 });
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
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.1, 12), wood());
  handle.position.set(0.1, 0, 0);
  handle.rotation.z = Math.PI / 2;
  g.add(rim, glass, handle);
  g.rotation.x = -Math.PI / 2;
  return g;
}

/** 책 여러 권을 한 줄로 꽂는다 (장식용) */
function bookRow(x0: number, x1: number, y: number, seed: number) {
  const g = new THREE.Group();
  g.add(books(x0, x1, y, 0.06, { seed, max: 0.44, depth: 0.27 }));
  return hotspot(g, "plainBooks");
}

/* ───────────── 벽 ───────────── */

let paper: THREE.Material;
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, paper);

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
  paper = printed(wallpaper(), [1.1, 1.1], { relief: 0.7, roughness: 0.8, gloss: 0.5 });
  scene.background = new THREE.Color("#0d0906");
  scene.fog = new THREE.Fog("#0d0906", 6, 14);

  /* 조명 */
  scene.add(new THREE.HemisphereLight("#8a7560", "#1c120b", 0.9));
  const chandelier = new THREE.PointLight("#ffd79c", 19, 0, 1.6);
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), parquet({ tones: ["#6b4527", "#5f3c21", "#77502f", "#54351d"], width: 0.09, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#7d6a52", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 걸레받이·천장 몰딩
  for (const name of Object.keys(WALLS) as (keyof typeof WALLS)[]) {
    const g = wallGroup(name);
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.17), wood()));
    if (name === "south") {
      // 문 양옆만
      for (const s of [-1, 1]) {
        const w = wainscot(HALF - 0.72, 0.92, 4, wood());
        w.position.x = s * (HALF + 0.72) * 0.5;
        g.add(w);
      }
    } else if (name !== "north") g.add(wainscot(HALF * 2, 0.92, 9, wood()));
    else g.add(strip(HALF * 2, skirting(), darkWood()));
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
  // 머리 장식과 받침
  const crown = strip(W + 0.02, [[D, 0], [D + 0.012, 0], [D + 0.012, 0.03], [D + 0.03, 0.045], [D + 0.055, 0.09], [D + 0.075, 0.1], [D + 0.075, 0.13], [0, 0.13]], wood());
  crown.position.y = H - 0.05;
  shelf.add(crown);
  shelf.add(box(W + 0.17, 0.02, D + 0.09, wood(), 0, H + 0.085, (D + 0.09) / 2));
  for (const x of [-W / 2 + T / 2, W / 2 - T / 2]) {
    shelf.add(box(0.03, H - 0.3, 0.014, darkWood(), x, H / 2 + 0.02, D + 0.004));
    shelf.add(box(0.075, 0.12, 0.03, wood(), x, 0.06, D + 0.006));
  }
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
    // 등이 둥근 두꺼운 책. 색은 힌트라서 무늬는 은은하게만
    const cover = mat(COLORS[c].fill, { surface: "paint", roughness: 0.45 });
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 20, 1, false, -Math.PI / 2, Math.PI), cover);
    back.scale.z = 0.4;
    back.position.set(0, 0.23, 0.128);
    back.castShadow = true;
    const gilt = mat("#f4d58d", { metalness: 0.6, roughness: 0.35 });
    const bands = new Kit();
    for (const y of [0.07, 0.11, 0.35, 0.39]) bands.add(new THREE.CylinderGeometry(0.0868, 0.0868, y === 0.07 || y === 0.39 ? 0.018 : 0.008, 20, 1, true, -Math.PI / 2, Math.PI), new THREE.Matrix4().makeScale(1, 1, 0.42).setPosition(0, y, 0.128));
    b.add(box(0.17, 0.46, 0.27, cover, 0, 0.23, -0.01), back, bands.mesh(gilt), box(0.15, 0.004, 0.24, mat("#e6d8b4", { surface: "paper" }), 0, 0.461, 0));
    b.position.set(-0.44 + i * 0.22, 1.15, 0.22);
    shelf.add(hotspot(b, "book", { color: c }));
    return b;
  });

  // 맨 아래 비밀 칸: 아래쪽 경첩으로 앞으로 젖혀진다
  const compartment = hotspot(new THREE.Group(), "compartment");
  compartment.add(box(W - 2 * T, 0.48, 0.02, darkWood(), 0, 0.29, 0.05)); // 안쪽 벽
  const panel = new THREE.Group();
  panel.position.set(0, 0.06, D - 0.02);
  const plank = box(W - 2 * T, 0.46, 0.03, mat("#4d311a", { surface: "wood", roughness: 0.55 }), 0, 0.23, 0);
  const seam = box(0.82, 0.38, 0.035, mat("#432a15", { surface: "wood", roughness: 0.55 }), 0, 0.23, 0);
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
  const shelfFill = new THREE.PointLight("#ffd79c", 2.4, 3.4, 1.4);
  shelfFill.position.set(0, 1.25, 1.5);
  north.add(shelfFill);

  // 화분
  const plant = hotspot(new THREE.Group(), "plant");
  const leaves = broadleaf({ count: 16, height: 1.0, size: 0.36, seed: 4 });
  leaves.position.y = 0.36;
  plant.add(pot(0.23, 0.42), leaves, hitBox(0.7, 1.35, 0.6, 0, 0.7, 0));
  plant.position.set(-2.5, 0, 0.5);
  north.add(plant);

  /* ── 동쪽: 책상 ── */
  const east = wallGroup("east");
  east.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(east);

  // 창문
  const windowG = hotspot(new THREE.Group(), "window");
  const night = nightView(660, 485, { moon: [0.765, 0.27, 0.107], crescent: true });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.99), mat("#ffffff", { map: night, emissive: "#ffffff", emissiveMap: night, emissiveIntensity: 0.75, roughness: 0.55 }));
  glass.position.z = 0.01;
  windowG.add(glass, moulding(1.3, 0.95, PROFILE.casing, wood(), false, 0.95));
  windowG.add(box(0.035, 0.97, 0.04, wood(), 0, 0, 0.03));
  windowG.add(box(1.32, 0.035, 0.04, wood(), 0, 0, 0.03));
  windowG.add(box(1.72, 0.045, 0.19, wood(), 0, -0.6, 0.09)); // 창턱
  // 커튼과 봉
  const velvet = mat("#8a2f2c", { surface: "velvet", roughness: 0.95, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const cur = drape(0.36, 1.36, velvet, { folds: 4, depth: 0.035, seed: s + 3, gather: 0.35 });
    cur.position.set(s * 0.86, 0.73, 0.13);
    windowG.add(cur, turned([[0, 0], [0.022, 0.006], [0.03, 0.03], [0.022, 0.05], [0.01, 0.062], [0, 0.066]], brass(), 14));
    const end = windowG.children[windowG.children.length - 1];
    end.position.set(s * 1.11, 0.76, 0.13);
    end.rotation.z = -s * Math.PI * 0.5;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 20), brass());
    tie.scale.set(1.05, 1, 0.55);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(s * 0.86, -0.1, 0.13);
    windowG.add(tie);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.24, 12), brass());
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 0.76, 0.13);
  windowG.add(rod);
  windowG.position.set(0, 2.0, 0);
  east.add(windowG);

  // 책상
  const deskTopY = 0.8, deskD = 0.8;
  const deskTop = box(2.7, 0.06, deskD, wood(), 0, deskTopY - 0.03, deskD / 2);
  east.add(deskTop);
  // 초록 가죽을 깐 윗면과 둘레 띠
  east.add(box(2.4, 0.004, deskD - 0.2, mat("#2f5a40", { surface: "leather", roughness: 0.6 }), 0, deskTopY + 0.0005, deskD / 2));
  east.add(box(2.62, 0.07, 0.03, wood(), 0, deskTopY - 0.095, deskD - 0.06));
  [[-1.28, 0.1], [1.28, 0.1], [-1.28, deskD - 0.08], [1.28, deskD - 0.08]].forEach(([x, z]) => {
    const leg = turnedLeg(deskTopY - 0.06, 0.05, wood());
    leg.position.set(x, 0, z);
    east.add(leg);
  });
  // 서랍장 몸통 (서랍 오른쪽)
  east.add(box(0.75, 0.16, deskD - 0.05, darkWood(), 0.6, deskTopY - 0.14, deskD / 2 - 0.02));

  // 서랍: 앞으로 빠진다
  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerFront = box(0.66, 0.14, 0.03, mat("#7a5029", { surface: "wood", roughness: 0.48 }), 0, 0, 0.36);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), brass());
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0, 0.01, 0.38);
  const handleBar = box(0.16, 0.02, 0.02, brass(), 0, -0.035, 0.385);
  drawer.add(drawerFront, keyhole, handleBar);
  drawer.add(box(0.6, 0.02, 0.7, darkWood(), 0, -0.06, 0)); // 바닥
  drawer.add(box(0.02, 0.1, 0.7, darkWood(), -0.3, -0.02, 0));
  drawer.add(box(0.02, 0.1, 0.7, darkWood(), 0.3, -0.02, 0));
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
  const steel = () => mat("#78828a", { metalness: 0.6, roughness: 0.42 });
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
  const doorPlate = box(S, S, 0.03, mat("#8b959d", { metalness: 0.65, roughness: 0.36 }), S / 2, S / 2, 0);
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
  safeDoor.add(moulding(S - 0.14, S - 0.14, PROFILE.bead, steel()).translateX(S / 2).translateY(S / 2).translateZ(0.014));
  for (const [x, y] of [[0.035, 0.035], [S - 0.035, 0.035], [0.035, S - 0.035], [S - 0.035, S - 0.035]]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 6), brass());
    rivet.position.set(x, y, 0.014);
    safeDoor.add(rivet);
  }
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
  letter.position.set(-0.6, deskTopY + 0.006, 0.45);
  letter.receiveShadow = true;
  east.add(letter);

  // 스탠드
  const lamp = hotspot(new THREE.Group(), "lamp");
  const shape: [number, number][] = [[0, 0], [0.105, 0], [0.11, 0.012], [0.1, 0.024], [0.05, 0.034], [0.022, 0.05], [0.016, 0.09], [0.03, 0.13], [0.034, 0.16], [0.018, 0.2], [0.011, 0.24], [0.011, 0.44], [0, 0.44]];
  const pole = turned(shape, brass(), 24);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.18, 0.19, 32, 1, true),
    mat("#e0ac4e", { emissive: "#d98a2a", emissiveIntensity: 0.6, side: THREE.DoubleSide, surface: "cloth" })
  );
  shade.position.y = 0.5;
  for (const [y, r] of [[0.405, 0.181], [0.595, 0.086]]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.005, 8, 36), brass());
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
    lamp.add(rim);
  }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: "#fff1c2" }));
  bulb.position.y = 0.44;
  bulb.userData.noPick = true;
  const lampGlow = halo("#ffb95e", 1.05, 0.34);
  lampGlow.position.y = 0.48;
  lamp.add(pole, shade, bulb, lampGlow);
  const lampLight = new THREE.PointLight("#ffbf6b", 2.2, 4, 1.5);
  lampLight.position.y = 0.42;
  lamp.add(lampLight);
  lamp.position.set(1.0, deskTopY, 0.3);
  east.add(lamp);
  const pile = bookPile(3, 5);
  pile.position.set(0.28, deskTopY + 0.003, 0.22);
  pile.rotation.y = 0.3;
  east.add(pile);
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
  const casing = moulding(DW, DH, PROFILE.casing, wood(), true, 1.1);
  casing.position.y = DH / 2;
  south.add(casing);
  for (const s of [-1, 1]) south.add(box(0.03, DH, 0.14, wood(), s * (DW / 2 + 0.012), DH / 2, -0.06));
  south.add(box(DW + 0.05, 0.03, 0.14, wood(), 0, DH + 0.012, -0.06));
  south.add(box(DW + 0.34, 0.05, 0.1, wood(), 0, DH + 0.14, 0.05));

  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  const doorWood = mat("#7a4e2a", { surface: "wood", roughness: 0.46 });
  doorHinge.add(doorLeaf(DW, DH, 0.06, doorWood, mat("#6d4424", { surface: "wood", roughness: 0.46 })));
  const knobD = doorKnob(brass());
  knobD.position.set(DW - 0.1, 1.05, 0.03);
  doorHinge.add(knobD);
  for (const y of [0.3, DH - 0.3]) {
    const h = hinge(brass(), 0.13);
    h.position.set(0.006, y, 0.034);
    doorHinge.add(h);
  }
  door.add(doorHinge);
  south.add(door);
  // 문 열리면 쏟아지는 빛
  const doorLight = new THREE.PointLight("#fff1c2", 0, 6, 1.2);
  doorLight.position.set(0, 1.4, 0.6);
  south.add(doorLight);

  // 옷걸이
  const coatRack = hotspot(new THREE.Group(), "coatRack");
  const rackPole = turned([[0, 0], [0.24, 0], [0.245, 0.02], [0.2, 0.035], [0.08, 0.055], [0.035, 0.09], [0.028, 0.2], [0.026, 0.9], [0.036, 0.95], [0.026, 1.0], [0.024, 1.72], [0.036, 1.76], [0.03, 1.8], [0.04, 1.86], [0.02, 1.9], [0, 1.91]], wood(), 20);
  const hooks = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const at = (r: number, y: number) => v(Math.cos(a) * r, y, Math.sin(a) * r);
    hooks.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0.02, 1.7), at(0.1, 1.68), at(0.16, 1.72), at(0.17, 1.79)]), 10, 0.009, 6));
    hooks.add(new THREE.SphereGeometry(0.017, 10, 8), place(...at(0.17, 1.8).toArray()));
  }
  // 외투: 어깨에서 아래로 갈수록 주름지며 퍼진다
  const cloth = mat("#642a2c", { surface: "cloth", roughness: 0.95, side: THREE.DoubleSide });
  const body = new THREE.CylinderGeometry(1, 1, 1, 48, 14, true);
  const bp = body.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const t = 0.5 - bp.getY(i); // 어깨 0 → 밑단 1
    const a = Math.atan2(bp.getZ(i), bp.getX(i));
    const wide = t < 0.12 ? 0.07 + 0.11 * Math.sin((t / 0.12) * Math.PI * 0.5) : 0.18 + 0.05 * t;
    const fold = 1 + Math.sin(a * 7 + 0.6) * 0.09 * t + Math.sin(a * 13) * 0.03 * t;
    bp.setXYZ(i, Math.cos(a) * wide * fold * 1.12, 1.74 - t * 0.95, Math.sin(a) * wide * fold * 0.72);
  }
  body.computeVertexNormals();
  const coat = new THREE.Mesh(body, cloth);
  coat.position.z = 0.1;
  coat.castShadow = true;
  const extras = new Kit();
  for (const s of [-1, 1]) {
    // 소매
    const arm = new THREE.CatmullRomCurve3([v(s * 0.15, 1.64, 0.1), v(s * 0.235, 1.45, 0.12), v(s * 0.25, 1.2, 0.15), v(s * 0.235, 1.02, 0.17)]);
    extras.add(new THREE.TubeGeometry(arm, 14, 0.052, 12));
    // 깃
    extras.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 1.75, 0.03), v(s * 0.07, 1.74, 0.1), v(s * 0.05, 1.62, 0.205), v(0, 1.48, 0.235)]), 12, 0.02, 8));
  }
  const buttons = new Kit();
  for (let i = 0; i < 4; i++) buttons.add(new THREE.SphereGeometry(0.014, 10, 6), place(0.012, 1.42 - i * 0.14, 0.243 + i * 0.008));
  coatRack.add(rackPole, hooks.mesh(brass()), coat, extras.mesh(mat("#562326", { surface: "cloth", roughness: 0.95 })), buttons.mesh(brass()), hitBox(0.55, 1.9, 0.5, 0, 0.95, 0.05));
  coatRack.position.set(-1.7, 0, 0.5);
  south.add(coatRack);

  // 카펫
  const rug = hotspot(new THREE.Group(), "rug");
  rug.add(makeRug(2.5, 1.5, orientalRug("#6d2527", "#2f4a5e", "#d8ae58", "#3a1614"), { fringe: "#d9c394" }));
  rug.position.set(0, 0, 1.35);
  south.add(rug);

  /* ── 서쪽: 그림과 시계 ── */
  const west = wallGroup("west");
  west.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(west);

  const paintingSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 304 214">${painting(12, 12, 280, 190)}${defs()}</svg>`;
  const paintingG = hotspot(new THREE.Group(), "painting");
  const gilt = mat("#c99a45", { metalness: 0.72, roughness: 0.36 });
  paintingG.add(picture(1.72, 1.21, mat("#ffffff", { map: svgTexture(paintingSvg, 1024, 720), roughness: 0.55 }), gilt));
  paintingG.position.set(-1.0, 1.75, 0);
  west.add(paintingG);

  const clockSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${clockFace(100, 100, 88)}${defs()}</svg>`;
  const clock = hotspot(new THREE.Group(), "clock");
  const clockBody = turned([[0, 0], [0.47, 0], [0.485, 0.02], [0.48, 0.045], [0.455, 0.06], [0.45, 0.085], [0.43, 0.1], [0.418, 0.095], [0.416, 0.07]], mat("#8a5a2b", { surface: "wood", roughness: 0.42 }), 56);
  clockBody.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.417, 0.009, 10, 56), brass());
  rim.position.z = 0.092;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), mat("#ffffff", { map: svgTexture(clockSvg, 512, 512), roughness: 0.45 }));
  face.position.z = 0.074;
  clock.add(clockBody, rim, face);
  clock.position.set(1.6, 2.15, 0);
  west.add(clock);

  // 지구본 + 작은 탁자
  const globe = hotspot(new THREE.Group(), "globe");
  // 서랍 달린 작은 장
  globe.add(box(0.66, 0.42, 0.42, wood(), 0, 0.33, 0.3), box(0.74, 0.035, 0.48, wood(), 0, 0.535, 0.3), box(0.54, 0.13, 0.02, mat("#7a5029", { surface: "wood", roughness: 0.48 }), 0, 0.43, 0.512), box(0.54, 0.15, 0.02, mat("#7a5029", { surface: "wood", roughness: 0.48 }), 0, 0.26, 0.512));
  for (const y of [0.43, 0.26]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), brass());
    k.position.set(0, y, 0.532);
    globe.add(k);
  }
  for (const x of [-0.28, 0.28]) for (const z of [0.13, 0.47]) {
    const leg = turned([[0.02, 0], [0.032, 0.02], [0.022, 0.05], [0.034, 0.1], [0.034, 0.13]], wood(), 14);
    leg.position.set(x, 0, z);
    globe.add(leg);
  }
  const globeTex = canvasTexture(1024, 512, (g) => {
    g.fillStyle = "#3f78ae";
    g.fillRect(0, 0, 1024, 512);
    // 땅: 둥근 덩어리를 여러 개 겹쳐 들쭉날쭉한 해안선을 만든다
    const land = (cx: number, cy: number, rx: number, ry: number, seed: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const a = (k / 60) * Math.PI * 2;
        const r = 1 + 0.17 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2) + 0.05 * Math.sin(a * 13 + seed * 3);
        g.lineTo(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
      }
      g.fill();
    };
    const lands: number[][] = [[150, 150, 105, 80, 1], [270, 330, 55, 95, 2], [560, 145, 95, 55, 3], [570, 290, 70, 95, 4], [740, 150, 150, 80, 5], [860, 350, 72, 46, 6], [400, 70, 46, 28, 7]];
    for (const [x, y, rx, ry, k] of lands) land(x, y, rx + 9, ry + 9, k, "#6fa5cf");
    for (const [x, y, rx, ry, k] of lands) land(x, y, rx, ry, k, "#c9b77a");
    for (const [x, y, rx, ry, k] of lands) land(x, y - ry * 0.08, rx * 0.72, ry * 0.62, k + 4, "#6fa058");
    g.fillStyle = "#eef2f0";
    g.fillRect(0, 0, 1024, 26);
    g.fillRect(0, 486, 1024, 26);
    g.strokeStyle = "rgba(60,40,20,0.35)";
    g.lineWidth = 2;
    for (let x = 0; x < 1024; x += 85.33) g.strokeRect(x, -5, 0.1, 530);
    for (let y = 64; y < 512; y += 64) g.strokeRect(-5, y, 1040, 0.1);
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 48, 32), mat("#ffffff", { map: globeTex, roughness: 0.32 }));
  sphere.position.set(0, 0.86, 0.3);
  sphere.rotation.z = 0.41;
  sphere.castShadow = true;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.01, 8, 32, Math.PI), brass());
  arc.position.copy(sphere.position);
  arc.rotation.z = 0.41 - Math.PI / 2;
  const stem = turned([[0, 0], [0.1, 0], [0.105, 0.012], [0.07, 0.022], [0.025, 0.035], [0.016, 0.06], [0.024, 0.08], [0.012, 0.095], [0, 0.1]], brass());
  stem.position.set(0, 0.552, 0.3);
  globe.add(sphere, arc, stem);
  globe.position.set(1.6, 0, 0);
  west.add(globe);

  /* ── 상태 반영 ── */
  return {
    scene,
    light: { fill: 2, exposure: 1.42 }, // 처음 만나는 방이니 환하게
    shade: [{ half: HALF, height: HEIGHT }],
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
