import * as THREE from "three";
import type { View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, wallGroup, type Room3D, type WallName } from "../engine/view3d";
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

const brass = () => mat("#c99a48", { metalness: 0.8, roughness: 0.3 });
const iron = () => mat("#3a3d44", { metalness: 0.7, roughness: 0.45 });
const wood = () => mat("#4a2e1a", { roughness: 0.75 });
const darkWood = () => mat("#2a1a0e", { roughness: 0.85 });
const glass = (color = "#bfe3d0") => mat(color, { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 });
const liquid = (color: string, glow = 0.35) => mat(color, { emissive: color, emissiveIntensity: glow, roughness: 0.2 });

const stoneTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#1d241b";
  g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 4; c++) {
      const x = c * 64 - (r % 2) * 32;
      g.fillStyle = `rgba(${58 + ((r * 5 + c * 7) % 6) * 5}, ${70 + ((r * 3 + c) % 5) * 5}, 54, 1)`;
      g.fillRect(x + 2, r * 43 + 2, 60, 39);
      if (x < 0) g.fillRect(x + 258, r * 43 + 2, 60, 39);
    }
  g.fillStyle = "rgba(90,160,80,0.18)"; // 이끼
  for (let i = 0; i < 30; i++) g.fillRect((i * 53) % 256, (i * 97) % 256, 10 + (i % 4) * 4, 3);
});
stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#26261f";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      g.fillStyle = ["#33332a", "#2e2e26", "#383830"][(i + j * 2) % 3];
      g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);

const smokeTex = canvasTexture(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(140,255,160,0.55)");
  grad.addColorStop(1, "rgba(140,255,160,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
});

/** 글자 한 판 (가운데 정렬) */
function labelTex(text: string, w: number, h: number, bg: string, color: string, font: string) {
  return canvasTexture(w, h, (g) => {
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, z);
  return m;
}

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = stoneTex.clone();
  tex.repeat.set(w / 1.4, h / 1.4);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

function candle(x: number, y: number, z: number, flameColor = "#9dff8a") {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.14, 10), mat("#efe6d2"));
  stick.position.y = 0.07;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), new THREE.MeshBasicMaterial({ color: flameColor }));
  flame.scale.y = 1.8;
  flame.position.y = 0.17;
  flame.userData.noPick = true;
  g.add(stick, flame);
  g.position.set(x, y, z);
  return g;
}

/** 둥근 유리병 (바닥 중심 기준) */
function roundFlask(r: number, color: string) {
  const g = new THREE.Group();
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), glass());
  bulb.position.y = r;
  const liq = new THREE.Mesh(new THREE.SphereGeometry(r * 0.86, 18, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), liquid(color));
  liq.position.y = r;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, r * 1.3, 10, 1, true), glass());
  neck.position.y = r * 2.4;
  g.add(bulb, liq, neck);
  return g;
}

/** 약병 */
function bottle(color: string, sym: string) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.2, 14), mat(color, { roughness: 0.15, transparent: true, opacity: 0.9, emissive: color, emissiveIntensity: 0.15 }));
  body.position.y = 0.1;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.06, 10), glass("#d9e8e0"));
  neck.position.y = 0.23;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.03, 10), mat("#6b4a14"));
  cork.position.y = 0.27;
  const lbl = plane(0.085, 0.085, labelTex(sym, 64, 64, "#efe3c6", "#3b2a1a", "44px serif"), 0, 0.1, 0.066);
  g.add(body, neck, cork, lbl);
  return g;
}

/** 금속 덩어리 (기호 찍힘) */
function ingotMesh(sym: string) {
  const g = new THREE.Group();
  g.add(box(0.11, 0.035, 0.06, mat("#9a958a", { metalness: 0.8, roughness: 0.35 }), 0, 0.0175, 0));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), mat("#ffffff", { map: labelTex(sym, 64, 64, "#8e897e", "#2a2a24", "48px serif") }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.036;
  g.add(top);
  return g;
}

/** 저울추 다섯 개 (바닥 중심) */
function weightRow() {
  const g = new THREE.Group();
  [0.03, 0.04, 0.05, 0.06, 0.07].forEach((h, i) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.012 + i * 0.003, 0.014 + i * 0.003, h, 12), brass());
    w.position.set(-0.08 + i * 0.04, h / 2, 0);
    g.add(w);
  });
  return g;
}

export function createAlchemy3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#070b07");
  scene.fog = new THREE.Fog("#0c140c", 6, 14);

  scene.add(new THREE.HemisphereLight("#8fae8a", "#141a12", 0.9));
  const lamp = new THREE.PointLight("#ffd9a0", 9, 0, 1.6);
  lamp.position.set(0, 2.8, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp);
  // 천장 철 고리 등
  const lampG = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 28), iron());
  ring.rotation.x = Math.PI / 2;
  lampG.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    lampG.add(candle(Math.cos(a) * 0.32, 0.02, Math.sin(a) * 0.32, "#ffcf7a"));
  }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), iron());
  chain.position.y = 0.25;
  lampG.add(chain);
  lampG.position.set(0, 2.7, 0);
  lampG.traverse((o) => (o.userData.noPick = true));
  scene.add(lampG);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#141a12"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 바닥의 분필 연금술 원
  const circleTex = canvasTexture(512, 512, (g) => {
    g.strokeStyle = "rgba(220,240,210,0.55)";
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
    g.fillStyle = "rgba(220,240,210,0.6)";
    g.font = "40px serif";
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
    g.add(box(HALF * 2, 0.14, 0.1, darkWood(), 0, HEIGHT - 0.07, 0.05));
    walls[name] = g;
    scene.add(g);
  }

  /* ───────── 북쪽: 작업대 ───────── */
  const north = walls.north;
  const bench = new THREE.Group();
  bench.add(box(3.0, 0.08, 0.85, wood(), 0, 0.9, 0.45)); // 상판
  bench.add(box(2.9, 0.82, 0.7, darkWood(), 0, 0.43, 0.38)); // 몸통
  [-1.0, 1.0].forEach((x) => bench.add(box(0.7, 0.5, 0.02, wood(), x, 0.45, 0.74)));
  north.add(bench);

  // 색 구슬 서랍 (앞으로 미끄러져 나온다)
  const drawer = hotspot(new THREE.Group(), "drawer");
  drawer.add(box(0.7, 0.24, 0.6, wood(), 0, 0, 0)); // 서랍 상자
  drawer.add(box(0.74, 0.28, 0.03, mat("#6b3f28"), 0, 0, 0.31)); // 앞판
  drawer.add(box(0.26, 0.1, 0.02, brass(), 0, 0, 0.335));
  const beads = [0, 1, 2].map((i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), mat("#dddddd", { roughness: 0.2 }));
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
  retort.position.set(0, 0.06, 0);
  alembic.add(retort, box(0.24, 0.06, 0.24, iron(), 0, 0.03, 0));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 0.48, 0), v(0.12, 0.6, 0), v(0.35, 0.5, 0), v(0.5, 0.25, 0)]), 20, 0.018, 8), brass());
  const receiver = roundFlask(0.09, "#7dff9a");
  receiver.position.set(0.52, 0, 0);
  alembic.add(tube, receiver, hitBox(0.75, 0.6, 0.35, 0.25, 0.3, 0));
  alembic.position.set(-1.15, 0.94, 0.4);
  north.add(alembic);

  // 끓는 유리병 셋
  const flasks = hotspot(new THREE.Group(), "flasks");
  flasks.add(box(0.6, 0.08, 0.22, iron(), 0, 0.04, 0));
  const burnerFlames: THREE.Mesh[] = [];
  const bubbles: THREE.Mesh[] = [];
  [["#3f9e5a", 0.08], ["#6fe08a", 0.1], ["#2f7e4a", 0.08]].forEach(([c, r], i) => {
    const x = -0.18 + i * 0.18;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 8), new THREE.MeshBasicMaterial({ color: "#7fb4ff" }));
    fl.position.set(x, 0.11, 0);
    fl.userData.noPick = true;
    burnerFlames.push(fl);
    const fk = roundFlask(r as number, c as string);
    fk.position.set(x, 0.14, 0);
    flasks.add(fl, fk);
    for (let k = 0; k < 2; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), mat("#9dff8a", { emissive: "#9dff8a", emissiveIntensity: 0.6, transparent: true, opacity: 0.7 }));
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
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat("#26282a", { metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide }));
  pot.position.y = 0.26;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), iron());
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.26;
  const brew = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), liquid("#5a9a5a", 0.5));
  brew.rotation.x = -Math.PI / 2;
  brew.position.y = 0.22;
  cauldron.add(pot, rim, brew, hitBox(0.52, 0.32, 0.52, 0, 0.16, 0));
  cauldron.position.set(0.55, 0.94, 0.42);
  north.add(cauldron);

  // 막자사발
  const mortar = hotspot(new THREE.Group(), "mortar");
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.09, 16), mat("#8a8a80"));
  bowl.position.y = 0.045;
  const pestle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.2, 8), mat("#6a6a60"));
  pestle.position.set(0.04, 0.12, 0);
  pestle.rotation.z = -0.5;
  mortar.add(bowl, pestle, hitBox(0.22, 0.24, 0.22, 0, 0.1, 0));
  mortar.position.set(1.2, 0.94, 0.45);
  north.add(mortar);

  // 연기 후드
  const hood = hotspot(new THREE.Group(), "hood");
  const hoodCone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.7, 0.6, 4, 1, true), mat("#3a3d36", { metalness: 0.4, side: THREE.DoubleSide }));
  hoodCone.rotation.y = Math.PI / 4;
  hoodCone.position.y = 0;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 12), mat("#2e302a", { metalness: 0.4 }));
  pipe.position.y = 0.6;
  hood.add(hoodCone, pipe);
  hood.position.set(-0.3, 2.35, 0.5);
  north.add(hood);
  north.add(candle(1.35, 0.94, 0.25), candle(-1.4, 0.94, 0.2));

  /* ───────── 동쪽: 약병 선반·약 찬장·금속 표 ───────── */
  const east = walls.east;
  const chart = hotspot(new THREE.Group(), "chart");
  const chartTex = canvasTexture(420, 380, (g) => {
    g.fillStyle = "#efe3c6";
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
  chart.add(box(1.36, 1.24, 0.03, mat("#6b4a14"), 0, 0, 0.015));
  chart.add(plane(1.28, 1.16, chartTex, 0, 0, 0.032));
  chart.position.set(-1.7, 1.65, 0);
  east.add(chart);

  // 약병 선반 (위) + 약 찬장 (아래)
  const SX = 0.75;
  const shelfG = new THREE.Group();
  shelfG.add(box(1.5, 1.0, 0.04, darkWood(), 0, 1.45, 0.02)); // 뒤판
  shelfG.add(box(1.5, 0.04, 0.32, wood(), 0, 1.0, 0.16));
  shelfG.add(box(1.5, 0.04, 0.32, wood(), 0, 1.45, 0.16));
  shelfG.add(box(1.5, 0.04, 0.32, wood(), 0, 1.95, 0.16));
  [-0.75, 0.75].forEach((x) => shelfG.add(box(0.04, 1.0, 0.32, wood(), x, 1.45, 0.16)));
  // 윗칸엔 먼지 쌓인 단지들 (조사 X)
  for (let i = 0; i < 5; i++) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18 + (i % 2) * 0.06, 12), mat("#3a4a3a", { roughness: 0.4 }));
    jar.position.set(-0.55 + i * 0.27, 1.56 + (i % 2) * 0.03, 0.16);
    shelfG.add(jar);
  }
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
  cabinet.add(box(1.5, 0.9, 0.03, mat("#160e08"), 0, 0.45, 0.015));
  [-0.735, 0.735].forEach((x) => cabinet.add(box(0.03, 0.9, 0.45, wood(), x, 0.45, 0.225)));
  cabinet.add(box(1.5, 0.04, 0.45, wood(), 0, 0.88, 0.225), box(1.5, 0.06, 0.45, wood(), 0, 0.03, 0.225));
  const leftDoor = new THREE.Group();
  leftDoor.position.set(-0.73, 0.46, 0.46);
  leftDoor.add(box(0.72, 0.82, 0.03, mat("#5a3422"), 0.36, 0, 0.015));
  const rightDoor = new THREE.Group();
  rightDoor.position.set(0.73, 0.46, 0.46);
  rightDoor.add(box(0.72, 0.82, 0.03, mat("#5a3422"), -0.36, 0, 0.015));
  const lockPlate = plane(0.3, 0.13, labelTex("? ? ? ?", 192, 84, "#b8893a", "#1e0f0b", "38px serif"), 0, 0.05, 0.034);
  rightDoor.add(lockPlate);
  lockPlate.position.x = -0.62;
  cabinet.add(leftDoor, rightDoor);
  // 약 찬장 속 은빛 물약
  const reagent = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 14), mat("#c8d0d8", { metalness: 0.9, roughness: 0.15 }));
  rBody.position.y = 0.1;
  reagent.add(rBody);
  reagent.position.set(0, 0.06, 0.25);
  const reagentGlow = new THREE.PointLight("#cfe8ff", 0, 1.4, 1.5);
  reagentGlow.position.set(0, 0.5, 0.7);
  cabinet.add(reagent, reagentGlow);
  cabinet.add(hitBox(1.5, 0.9, 0.1, 0, 0.45, 0.5));
  cabinet.position.set(SX, 0, 0);
  east.add(cabinet);

  // 모래시계
  const hourglass = hotspot(new THREE.Group(), "hourglass");
  hourglass.add(box(0.5, 0.75, 0.45, darkWood(), 0, 0.375, 0));
  const hg = new THREE.Group();
  hg.add(box(0.22, 0.03, 0.22, brass(), 0, 0, 0), box(0.22, 0.03, 0.22, brass(), 0, 0.4, 0));
  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 14, 1, true), glass());
  cone1.position.y = 0.29;
  cone1.rotation.x = Math.PI;
  const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 14, 1, true), glass());
  cone2.position.y = 0.11;
  const sand = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.06, 12), mat("#e9c845"));
  sand.position.y = 0.045;
  hg.add(cone1, cone2, sand);
  hg.position.y = 0.765;
  hourglass.add(hg, hitBox(0.3, 0.45, 0.3, 0, 0.98, 0));
  hourglass.position.set(2.5, 0, 0.4);
  east.add(hourglass);

  // 천장 악어 인형 (방 안쪽으로 조금 떨어져 매달림)
  const croc = hotspot(new THREE.Group(), "crocodile");
  const skin = mat("#4a5a3a", { roughness: 0.9 });
  croc.add(box(1.0, 0.12, 0.22, skin, 0, 0, 0));
  const snout = box(0.4, 0.08, 0.14, skin, 0.66, -0.01, 0);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 8), skin);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-0.9, 0, 0);
  croc.add(snout, tail);
  [[0.3, 0.12], [0.3, -0.12], [-0.3, 0.12], [-0.3, -0.12]].forEach(([x, z]) => croc.add(box(0.06, 0.04, 0.14, skin, x, -0.05, z * 1.4)));
  [-0.3, 0.3].forEach((x) => {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.4, 4), mat("#888"));
    rope.position.set(x, 0.26, 0);
    croc.add(rope);
  });
  croc.add(hitBox(2.0, 0.3, 0.35, -0.1, 0, 0));
  croc.position.set(-1.6, 2.7, 0.9);
  east.add(croc);

  /* ───────── 서쪽: 달력·저울·저울추 상자·금고 ───────── */
  const west = walls.west;
  const calendar = hotspot(new THREE.Group(), "calendar");
  const calTex = canvasTexture(420, 300, (g) => {
    g.fillStyle = "#efe3c6";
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
  calendar.add(box(0.9, 0.66, 0.02, mat("#6b4a14"), 0, 0, 0.01));
  calendar.add(plane(0.86, 0.62, calTex, 0, 0, 0.022));
  calendar.position.set(2.1, 1.75, 0);
  west.add(calendar);

  const table = new THREE.Group();
  table.add(box(1.6, 0.06, 0.8, wood(), 0, 0.85, 0.45));
  [[-0.72, 0.12], [0.72, 0.12], [-0.72, 0.78], [0.72, 0.78]].forEach(([x, z]) => table.add(box(0.06, 0.82, 0.06, darkWood(), x, 0.41, z)));
  table.position.set(0.5, 0, 0);
  west.add(table);

  // 양팔저울
  const scale = hotspot(new THREE.Group(), "scale");
  scale.add(box(0.3, 0.04, 0.2, wood(), 0, 0.02, 0));
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.5, 10), brass());
  post.position.y = 0.27;
  scale.add(post);
  const beam = new THREE.Group();
  beam.position.y = 0.52;
  beam.add(box(0.7, 0.02, 0.02, brass(), 0, 0, 0));
  const pans: THREE.Group[] = [-0.33, 0.33].map((x) => {
    const p = new THREE.Group();
    p.position.set(x, 0, 0);
    const hang = new THREE.Group(); // 기울어도 접시는 수평으로
    [-1, 1].forEach((s) => {
      const c = box(0.004, 0.26, 0.004, brass(), s * 0.05, -0.13, 0);
      c.rotation.z = s * 0.18;
      hang.add(c);
    });
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.02, 20), brass());
    dish.position.y = -0.27;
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
  panIngots.position.y = -0.26;
  pans[0].add(panIngots);
  const panWeights = weightRow();
  panWeights.scale.setScalar(0.7);
  panWeights.position.y = -0.26;
  pans[1].add(panWeights);
  scale.add(hitBox(0.85, 0.6, 0.3, 0, 0.3, 0));
  scale.position.set(0.25, 0.88, 0.45);
  west.add(scale);

  // 저울추 상자 (번호판)
  const weightBox = hotspot(new THREE.Group(), "weightBox");
  weightBox.add(box(0.3, 0.1, 0.2, mat("#5a3422"), 0, 0.05, 0));
  const keypadTex = canvasTexture(96, 96, (g) => {
    g.fillStyle = "#222";
    g.fillRect(0, 0, 96, 96);
    g.fillStyle = "#9a9a9a";
    for (let i = 0; i < 12; i++) g.fillRect(12 + (i % 3) * 26, 10 + Math.floor(i / 3) * 21, 20, 15);
  });
  weightBox.add(plane(0.08, 0.08, keypadTex, 0, 0.05, 0.101));
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.1, -0.1);
  boxLid.add(box(0.31, 0.03, 0.21, mat("#6b3f28"), 0, 0.015, 0.1));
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
  safe.add(box(SW, SH, 0.05, iron(), 0, SH / 2 + 0.08, 0.025)); // 뒤
  safe.add(box(0.05, SH, SD, iron(), -SW / 2 + 0.025, SH / 2 + 0.08, SD / 2));
  safe.add(box(0.05, SH, SD, iron(), SW / 2 - 0.025, SH / 2 + 0.08, SD / 2));
  safe.add(box(SW, 0.05, SD, iron(), 0, SH + 0.055, SD / 2));
  safe.add(box(SW, 0.05, SD, iron(), 0, 0.105, SD / 2));
  safe.add(box(SW - 0.1, 0.03, SD - 0.1, iron(), 0, 0.7, SD / 2)); // 선반
  [-0.4, 0.4].forEach((x) => safe.add(box(0.12, 0.08, 0.12, mat("#16181b"), x, 0.04, 0.4)));
  const safeDoor = new THREE.Group();
  safeDoor.position.set(SW / 2, SH / 2 + 0.08, SD);
  safeDoor.add(box(SW, SH, 0.08, mat("#4a4e56", { metalness: 0.7, roughness: 0.4 }), -SW / 2, 0, 0.04));
  const dialTex = canvasTexture(128, 128, (g) => {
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
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 32), [iron(), mat("#ffffff", { map: dialTex }), iron()]);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(-SW / 2, 0.1, 0.1);
  const handle = box(0.2, 0.03, 0.04, mat("#8a8f99", { metalness: 0.8 }), -SW / 2 + 0.28, -0.25, 0.1);
  safeDoor.add(dial, handle);
  safe.add(safeDoor);
  const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), mat("#d0443c", { emissive: "#ff3a2a", emissiveIntensity: 0.7, roughness: 0.2 }));
  stone.position.set(0, 0.82, 0.4);
  const stoneGlow = new THREE.PointLight("#ff6a5a", 0, 1.8, 1.5);
  stoneGlow.position.set(0, 0.9, 0.7);
  safe.add(stone, stoneGlow);
  safe.add(hitBox(SW + 0.05, SH, 0.2, 0, SH / 2 + 0.08, SD + 0.05));
  safe.position.set(-1.6, 0, 0);
  west.add(safe);

  // 금고 위 부엉이 박제
  const owl = hotspot(new THREE.Group(), "owl");
  const owlBody = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), mat("#7a5a3a"));
  owlBody.scale.y = 1.3;
  owlBody.position.y = 0.2;
  owl.add(owlBody);
  [-0.055, 0.055].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), mat("#f1e6d2"));
    eye.position.set(x, 0.28, 0.135);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), mat("#e9c845", { emissive: "#e9c845", emissiveIntensity: 0.4 }));
    pupil.position.set(x, 0.28, 0.137);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), mat("#7a5a3a"));
    ear.position.set(x * 1.4, 0.42, 0);
    owl.add(eye, pupil, ear);
  });
  owl.add(box(0.3, 0.04, 0.12, mat("#4a2e1a"), 0, 0.02, 0.05));
  owl.position.set(-1.6, SH + 0.08, 0.4);
  owl.rotation.y = -0.4; // 저울 쪽을 본다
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
  south.add(box(0.14, DH + 0.1, 0.16, mat("#596455"), -DW / 2 - 0.07, (DH + 0.1) / 2, 0.05));
  south.add(box(0.14, DH + 0.1, 0.16, mat("#596455"), DW / 2 + 0.07, (DH + 0.1) / 2, 0.05));
  south.add(box(DW + 0.42, 0.16, 0.16, mat("#596455"), 0, DH + 0.08, 0.05));
  // 문 너머: 물에 비친 푸른 통로
  const beyond = new THREE.Group();
  beyond.add(box(DW, 0.02, 3, mat("#163a48", { emissive: "#0e2a36", roughness: 0.1 }), 0, 0.01, -1.5));
  const beyondLight = new THREE.PointLight("#6ac8e0", 0, 4, 1.5);
  beyondLight.position.set(0, 1.6, -1.4);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  doorHinge.add(box(DW, DH, 0.08, mat("#3a2a1c", { roughness: 0.7 }), DW / 2, DH / 2, 0));
  [0.5, 1.3, 2.05].forEach((y) => doorHinge.add(box(DW, 0.08, 0.02, iron(), DW / 2, y, 0.045)));
  const recessTex = labelTex("☉", 128, 128, "#1a1a1a", "#c99a48", "80px serif");
  const recess = new THREE.Mesh(new THREE.CircleGeometry(0.14, 32), mat("#ffffff", { map: recessTex, metalness: 0.5 }));
  recess.position.set(DW / 2, 1.6, 0.045);
  const recessRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 32), brass());
  recessRing.position.set(DW / 2, 1.6, 0.05);
  const doorStone = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), mat("#d0443c", { emissive: "#ff3a2a", emissiveIntensity: 0.9 }));
  doorStone.position.set(DW / 2, 1.6, 0.09);
  const knob = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 16), brass());
  knob.position.set(DW - 0.15, 1.05, 0.06);
  doorHinge.add(recess, recessRing, doorStone, knob);
  door.add(doorHinge);
  south.add(door);

  // 책 받침대와 마법책
  const grimoire = hotspot(new THREE.Group(), "grimoire");
  grimoire.add(box(0.12, 1.0, 0.12, wood(), 0, 0.5, 0));
  grimoire.add(box(0.5, 0.04, 0.4, wood(), 0, 0.02, 0));
  const lectTop = new THREE.Group();
  lectTop.position.set(0, 1.05, 0);
  lectTop.rotation.x = 0.45;
  lectTop.add(box(0.6, 0.03, 0.42, wood(), 0, 0, 0));
  const pageTex = canvasTexture(256, 160, (g) => {
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = "#c9b98f";
    g.fillRect(126, 0, 4, 160);
    g.fillStyle = "#3b6b3a";
    g.font = "26px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    RECIPE.forEach(([a, b], i) => g.fillText(`${a} + ${b}`, i < 2 ? 64 : 192, i < 2 ? 50 + i * 50 : 60));
    g.fillStyle = "#6b4a14";
    g.font = "14px sans-serif";
    g.fillText("세 가지 마법 약", 192, 110);
  });
  const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.34), mat("#ffffff", { map: pageTex }));
  pages.rotation.x = -Math.PI / 2;
  pages.position.y = 0.025;
  const cover = box(0.56, 0.03, 0.37, mat("#5a1f1f"), 0, 0.005, 0);
  const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.14), mat("#f6eed6"));
  slip.rotation.set(-Math.PI / 2, 0, 0.3);
  slip.position.set(0.26, 0.03, -0.05);
  lectTop.add(cover, pages, slip);
  grimoire.add(lectTop, hitBox(0.65, 0.4, 0.5, 0, 1.05, 0));
  grimoire.position.set(-1.8, 0, 0.6);
  south.add(grimoire);
  const readLight = new THREE.PointLight("#ffe0a0", 1.4, 2.4, 1.5);
  readLight.position.set(-1.8, 1.8, 1.0);
  south.add(readLight);

  // 해골 (작은 선반 위)
  const skull = hotspot(new THREE.Group(), "skull");
  skull.add(box(0.5, 0.04, 0.35, wood(), 0, 0.9, 0));
  [[-0.2, -0.12], [0.2, -0.12], [-0.2, 0.12], [0.2, 0.12]].forEach(([x, z]) => skull.add(box(0.04, 0.88, 0.04, darkWood(), x, 0.44, z)));
  const bone = mat("#e6dcc2", { roughness: 0.6 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), bone);
  head.scale.set(1, 1, 1.15);
  head.position.set(0, 1.1, 0);
  skull.add(head);
  [-0.045, 0.045].forEach((x) => {
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mat("#141410"));
    sock.position.set(x, 1.11, 0.12);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshBasicMaterial({ color: "#7dff9a" }));
    gl.position.set(x, 1.11, 0.145);
    skull.add(sock, gl);
  });
  const jaw = new THREE.Group();
  jaw.position.set(0, 1.0, -0.04);
  jaw.add(box(0.15, 0.04, 0.14, bone, 0, 0, 0.08));
  const jawNote = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), mat("#f6eed6"));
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
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, 1.4, 12, 1, true, Math.PI * 0.05, Math.PI * 0.9), mat("#2d3e5a", { side: THREE.DoubleSide, roughness: 1 }));
  cloth.rotation.y = -Math.PI / 2 - Math.PI * 0.5;
  cloth.position.y = -0.75;
  const peg = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), brass());
  robe.add(cloth, peg, hitBox(0.6, 1.4, 0.3, 0, -0.75, 0.1));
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
    walk: { half: HALF, solids: [bench, shelfG, cabinet, hourglass, table, safe, grimoire, skull] },
    closeups: {
      bench: { scene: "north", eye: v(0, 1.75, -1.5), look: v(0, 0.95, -3.1), hotspots: ["drawer", "flasks", "cauldron", "alembic", "mortar"] },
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
      stone.visible = !!f.safeOpen && !f.stoneTaken;
      stoneGlow.intensity = stone.visible ? 1.6 : 0;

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
