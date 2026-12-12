import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { MEMORY_SYMBOLS, PEGS, STOPPED, type GearId } from "./clocktower";

/**
 * 「시계탑 꼭대기」 3D 버전.
 * 벽돌 벽과 나무 들보. 북쪽 벽 전체를 차지하는 커다란 시계 숫자판을 뒤에서 본다(달빛이 비쳐 든다).
 * 그 아래 모터와 바늘 사이에 톱니 세 개가 빠진 막대가 있다.
 */

const HALF = 3.5;
const HEIGHT = 4.2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#c99a48", { metalness: 0.85, roughness: 0.3 });
const iron = () => mat("#4a4a52", { metalness: 0.7, roughness: 0.45 });
const wood = () => mat("#5a3e2b", { roughness: 0.75 });
const darkWood = () => mat("#2e2016", { roughness: 0.85 });

const brick = canvasTexture(512, 512, (g) => {
  g.fillStyle = "#2a221d";
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++)
    for (let c = -1; c < 9; c++) {
      const x = c * 64 + (row % 2) * 32;
      const t = (row * 7 + c * 13) % 6;
      g.fillStyle = ["#6a5446", "#5e4a3e", "#735c4c", "#56443a", "#685044", "#5a4840"][t];
      g.fillRect(x + 2, row * 32 + 2, 60, 28);
    }
});
brick.wrapS = brick.wrapT = THREE.RepeatWrapping;

const planks = canvasTexture(256, 256, (g) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = ["#3f2c1e", "#463222", "#3a281b", "#4b3524"][i % 4];
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(0, i * 32, 256, 2);
  }
});
planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
planks.repeat.set(3, 3);

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = brick.clone();
  tex.repeat.set(w / 2, h / 2);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.95 }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

/** 가운데 구멍이 난 톱니 */
function gearGeometry(r: number, depth: number) {
  const teeth = Math.max(8, Math.round(r * 30));
  const shape = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const rr = i % 4 < 2 ? r : r * 0.84;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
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
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 });
}
function gearMesh(r: number, material: THREE.Material, depth = 0.05) {
  const m = new THREE.Mesh(gearGeometry(r, depth), material);
  m.castShadow = true;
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
  scene.background = new THREE.Color("#0a0a10");
  scene.fog = new THREE.Fog("#0a0a10", 7, 16);

  const hemi = new THREE.HemisphereLight("#8c8aa0", "#1a120c", 1.0);
  scene.add(hemi);
  const lamp = new THREE.PointLight("#ffcf8a", 8, 0, 1.6);
  lamp.position.set(0, 3.2, 0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: planks, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#1e1610"));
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
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 0.5, 24, 1, true), mat("#b8893a", { metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }));
  bellBody.position.y = -0.35;
  const bellTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#b8893a", { metalness: 0.9, roughness: 0.3 }));
  bellTop.position.y = -0.1;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), iron());
  clapper.position.y = -0.62;
  bell.add(bellBody, bellTop, clapper);
  bell.position.set(0, HEIGHT - 0.26, 0.6);
  bell.traverse((o) => (o.userData.noPick = true));
  scene.add(bell);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name === "east" || name === "west") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 커다란 시계 숫자판 ── */
  const north = walls.north;
  const CY = 2.27, CR = 1.1;
  // 숫자판 둘레 벽 (가운데 둥근 구멍)
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-HALF, 0);
  wallShape.lineTo(HALF, 0);
  wallShape.lineTo(HALF, HEIGHT);
  wallShape.lineTo(-HALF, HEIGHT);
  wallShape.lineTo(-HALF, 0);
  const hole = new THREE.Path();
  hole.absarc(0, CY, CR, 0, Math.PI * 2, true);
  wallShape.holes.push(hole);
  const nTex = brick.clone();
  nTex.repeat.set(0.5, 0.5);
  nTex.needsUpdate = true;
  const northWall = new THREE.Mesh(new THREE.ShapeGeometry(wallShape), mat("#ffffff", { map: nTex, roughness: 0.95 }));
  northWall.receiveShadow = true;
  north.add(northWall);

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
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CR, 0.07, 12, 64), iron());
  rim.position.set(0, CY, 0);
  clockFace.add(face, rim);
  // 바늘 (가운데 축)
  const handMat = mat("#1a1410", { metalness: 0.5, roughness: 0.5 });
  const hourHand = new THREE.Group();
  hourHand.add(box(0.07, 0.75, 0.025, handMat, 0, 0.3, 0));
  const minuteHand = new THREE.Group();
  minuteHand.add(box(0.045, 1.12, 0.025, handMat, 0, 0.48, 0));
  hourHand.position.set(0, CY, 0.06);
  minuteHand.position.set(0, CY, 0.09);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 20), brass());
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, CY, 0.08);
  clockFace.add(hourHand, minuteHand, hub);
  clockFace.add(hitBox(CR * 2, CR * 2, 0.2, 0, CY, 0.05));
  north.add(clockFace);
  // 숫자판 너머 달빛
  const behind = new THREE.PointLight("#c8d4ff", 3, 6, 1.5);
  behind.position.set(0, CY, -1.2);
  north.add(behind);
  const faceLight = new THREE.PointLight("#ffd98a", 0, 5, 1.5);
  faceLight.position.set(0, CY, 0.8);
  north.add(faceLight);

  // 톱니 장치 판
  const GY = 0.72;
  const GZ = 0.1; // 톱니가 놓이는 앞면 깊이
  north.add(box(4.2, 0.8, 0.06, darkWood(), -0.2, GY, 0.03));
  const motor = hotspot(new THREE.Group(), "motor");
  motor.add(box(0.6, 0.9, 0.5, iron(), 0, 0.45, 0.3));
  const motorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: "#c0533a" }));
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
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 10), iron());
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

  /* ── 동쪽: 작업대 ── */
  const east = walls.east;
  const benchTop = box(2.6, 0.08, 0.8, wood(), 0, 0.9, 0.4);
  east.add(benchTop);
  [[-1.2, 0.1], [1.2, 0.1], [-1.2, 0.7], [1.2, 0.7]].forEach(([x, z]) => east.add(box(0.08, 0.86, 0.08, darkWood(), x, 0.43, z)));
  east.add(box(1.6, 0.05, 0.3, wood(), -0.5, 1.75, 0.15)); // 선반
  // 공구 걸이판
  const pegboard = box(1.0, 0.6, 0.02, mat("#8a6a4a"), 0.7, 1.55, 0.01);
  east.add(pegboard);
  [[0.4, 1.6], [0.6, 1.5], [0.85, 1.62], [1.05, 1.48]].forEach(([x, y], i) => east.add(box(0.04, 0.25 - i * 0.03, 0.02, iron(), x, y, 0.03)));

  const oilCan = hotspot(new THREE.Group(), "oilCan");
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 16), mat("#c0533a", { metalness: 0.4, roughness: 0.4 }));
  can.position.y = 0.1;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.22, 8), iron());
  spout.position.set(0.08, 0.24, 0);
  spout.rotation.z = -0.9;
  oilCan.add(can, spout, hitBox(0.3, 0.35, 0.25, 0, 0.15, 0));
  oilCan.position.set(-0.9, 1.775, 0.15);
  east.add(oilCan);

  const blueTex = canvasTexture(256, 160, (g) => {
    g.fillStyle = "#2b5a8a";
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "#9fd6ff";
    g.lineWidth = 2;
    g.strokeRect(10, 60, 30, 40);
    [[80, 80, 34], [128, 80, 17], [168, 80, 25], [218, 80, 20]].forEach(([x, y, r]) => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
    });
    g.fillStyle = "#9fd6ff";
    g.font = "14px sans-serif";
    g.fillText("모터            큰  작은 중간    바늘", 12, 140);
  });
  const blueprint = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.31), mat("#ffffff", { map: blueTex })), "blueprint");
  blueprint.rotation.set(-Math.PI / 2, 0, 0.08);
  blueprint.position.set(-0.6, 0.942, 0.45);
  east.add(blueprint);

  const toolbox = hotspot(new THREE.Group(), "toolbox");
  const TW = 0.55, TD = 0.3, TH = 0.22;
  const red = mat("#8a2a2a", { metalness: 0.4, roughness: 0.45 });
  toolbox.add(box(TW, 0.02, TD, red, 0, 0.01, 0));
  toolbox.add(box(TW, TH, 0.02, red, 0, TH / 2, -TD / 2 + 0.01));
  toolbox.add(box(TW, TH, 0.02, red, 0, TH / 2, TD / 2 - 0.01));
  toolbox.add(box(0.02, TH, TD, red, -TW / 2 + 0.01, TH / 2, 0));
  toolbox.add(box(0.02, TH, TD, red, TW / 2 - 0.01, TH / 2, 0));
  const codeTex = canvasTexture(128, 48, (g) => {
    g.fillStyle = "#1f2a22";
    g.fillRect(0, 0, 128, 48);
    g.fillStyle = "#7cf29a";
    g.font = "bold 30px monospace";
    g.textAlign = "center";
    g.fillText("--:--", 64, 35);
  });
  const codePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.055), mat("#ffffff", { map: codeTex, emissive: "#7cf29a", emissiveMap: codeTex, emissiveIntensity: 0.3 }));
  codePanel.position.set(0, TH / 2, TD / 2 + 0.002);
  toolbox.add(codePanel);
  const tbLid = new THREE.Group();
  tbLid.position.set(0, TH, -TD / 2);
  tbLid.add(box(TW + 0.02, 0.04, TD + 0.02, mat("#a33a3a", { metalness: 0.4, roughness: 0.45 }), 0, 0.02, TD / 2));
  tbLid.add(box(0.2, 0.03, 0.03, iron(), 0, 0.06, TD / 2));
  toolbox.add(tbLid);
  const smallGear = gearMesh(0.09, brass(), 0.03);
  smallGear.rotation.x = -Math.PI / 2;
  smallGear.position.set(0, 0.15, 0); // 공구 위에 얹혀 있어 위에서 보인다
  toolbox.add(box(TW - 0.06, 0.12, TD - 0.06, mat("#555", { metalness: 0.6 }), 0, 0.07, 0));
  toolbox.add(smallGear, hitBox(TW + 0.06, 0.4, TD + 0.06, 0, 0.17, 0));
  toolbox.position.set(0.55, 0.94, 0.42);
  east.add(toolbox);

  const workLamp = hotspot(new THREE.Group(), "lamp");
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.5, 6), mat("#222"));
  cord.position.y = 0.75;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 20, 1, true), mat("#3a3a40", { side: THREE.DoubleSide, metalness: 0.5 }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: "#fff1c2" }));
  bulb.position.y = -0.05;
  workLamp.add(cord, shade, bulb);
  const benchLight = new THREE.PointLight("#ffe0a8", 4, 3.2, 1.5);
  benchLight.position.y = -0.15;
  workLamp.add(benchLight);
  workLamp.position.set(0, HEIGHT - 1.6, 0.7);
  east.add(workLamp);

  /* ── 서쪽: 녹슨 톱니·추 ── */
  const west = walls.west;
  const weights = hotspot(new THREE.Group(), "weights");
  const weightObjs = [-1.9, -1.4].map((x, i) => {
    const g = new THREE.Group();
    const chainLen = 1.6 + i * 0.7;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, chainLen, 6), iron());
    chain.position.y = -chainLen / 2;
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 16), iron());
    w.position.y = -chainLen - 0.25;
    w.castShadow = true;
    g.add(chain, w);
    g.position.set(x, HEIGHT - 0.3, 0.3);
    weights.add(g);
    return g;
  });
  weights.add(hitBox(0.9, 2.6, 0.4, -1.65, 1.8, 0.3));
  west.add(weights);

  const rusty = hotspot(new THREE.Group(), "rustyGear");
  rusty.add(box(1.4, 1.4, 0.06, darkWood(), 0, 0, 0.03));
  const axleW = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 10), iron());
  axleW.rotation.x = Math.PI / 2;
  axleW.position.z = 0.1;
  const rustMat = mat("#8a4a2a", { metalness: 0.3, roughness: 0.95 });
  const bigGear = gearMesh(0.55, rustMat, 0.07);
  bigGear.position.z = 0.07;
  rusty.add(axleW, bigGear, hitBox(1.4, 1.4, 0.3, 0, 0, 0.1));
  rusty.position.set(0.9, 1.8, 0);
  west.add(rusty);
  const rustLight = new THREE.PointLight("#ffcf8a", 1.2, 3, 1.5);
  rustLight.position.set(0.9, 2.2, 1.2);
  west.add(rustLight);

  const noteTex = canvasTexture(200, 160, (g) => {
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
  const note = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.29), mat("#ffffff", { map: noteTex })), "note");
  note.rotation.z = 0.06;
  note.position.set(-0.4, 1.6, 0.012);
  west.add(note);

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
  const sTex = brick.clone();
  sTex.repeat.set(0.5, 0.5);
  sTex.needsUpdate = true;
  const southWall = new THREE.Mesh(new THREE.ShapeGeometry(sShape), mat("#ffffff", { map: sTex, roughness: 0.95 }));
  southWall.receiveShadow = true;
  south.add(southWall);
  // 문 밖: 새벽 하늘과 정원
  const dawn = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: "#f2c9a0" }));
  dawn.position.set(0, 1.5, -3);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: "#4d7a3e" }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.6, -1.6);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshBasicMaterial({ color: "#fff6d8" }));
  sun.position.set(0.6, 1.2, -2.95);
  const outside = new THREE.Group();
  outside.add(dawn, lawn, sun);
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
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape, { depth: 0.08, bevelEnabled: false }), iron());
  slab.castShadow = true;
  doorHinge.add(slab);
  [0.5, 1.2, 1.9].forEach((y) => doorHinge.add(box(DW, 0.07, 0.03, mat("#2a2a30", { metalness: 0.7 }), DW / 2, y, 0.095)));
  for (let i = 0; i < 12; i++) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), iron());
    rivet.position.set(0.1 + (i % 6) * 0.24, i < 6 ? 0.5 : 1.9, 0.115);
    doorHinge.add(rivet);
  }
  // 문의 작은 시계
  const mini = new THREE.Group();
  const miniFace = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), mat("#d9cfb4"));
  const miniRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 32), brass());
  const miniHour = new THREE.Group();
  miniHour.add(box(0.025, 0.09, 0.01, handMat, 0, 0.04, 0.005));
  const miniMin = new THREE.Group();
  miniMin.add(box(0.016, 0.13, 0.01, handMat, 0, 0.06, 0.01));
  mini.add(miniFace, miniRim, miniHour, miniMin);
  mini.position.set(DW / 2, 1.55, 0.1);
  const statusLamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: "#c0533a" }));
  statusLamp.position.set(DW - 0.2, 1.1, 0.1);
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
  midGear.rotation.x = -Math.PI / 2;
  midGear.position.set(0, 0.79, CD / 2);
  cabinet.add(midGear);
  const cabDoor = new THREE.Group();
  cabDoor.position.set(-CW / 2, 0, CD);
  cabDoor.add(box(CW, CH, 0.03, wood(), CW / 2, CH / 2, 0));
  // 그림 네 칸 자물쇠
  MEMORY_SYMBOLS.slice(0, 4).forEach((_, i) => {
    const tileTex = canvasTexture(64, 80, (g) => {
      g.fillStyle = "#efe3c6";
      g.fillRect(0, 0, 64, 80);
      g.fillStyle = "#3b2a1a";
      g.font = "44px serif";
      g.textAlign = "center";
      g.fillText("?", 32, 56);
    });
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.17), mat("#ffffff", { map: tileTex }));
    tile.position.set(CW / 2 - 0.255 + i * 0.17, 1.05, 0.017);
    cabDoor.add(tile);
  });
  const plaqueTex = canvasTexture(256, 64, (g) => {
    g.fillStyle = "#b8893a";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#2a1a10";
    g.font = "bold 30px sans-serif";
    g.textAlign = "center";
    g.fillText("지나온 길", 128, 43);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), mat("#ffffff", { map: plaqueTex, metalness: 0.5, roughness: 0.4 }));
  plaque.position.set(CW / 2, 0.8, 0.017);
  cabDoor.add(plaque);
  cabinet.add(cabDoor);
  const cabLight = new THREE.PointLight("#ffd27a", 0, 1.6, 1.5);
  cabLight.position.set(0, 1.2, CD + 0.3);
  cabinet.add(cabLight, hitBox(CW + 0.05, CH, CD + 0.1, 0, CH / 2, CD / 2));
  cabinet.position.set(-2.0, 0, 0);
  south.add(cabinet);
  const southFill = new THREE.PointLight("#ffcf8a", 1.4, 3.5, 1.5);
  southFill.position.set(-1.6, 2.0, 1.4);
  south.add(southFill);

  const rope = hotspot(new THREE.Group(), "bellRope");
  const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, HEIGHT - 1.1, 8), mat("#a37a4a", { roughness: 1 }));
  ropeMesh.position.y = (HEIGHT + 1.1) / 2;
  const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat("#c0533a"));
  tassel.scale.y = 1.6;
  tassel.position.y = 1.05;
  rope.add(ropeMesh, tassel, hitBox(0.2, HEIGHT - 0.9, 0.2, 0, (HEIGHT + 0.9) / 2, 0));
  rope.position.set(1.8, 0, 0.6);
  south.add(rope);

  /* ── 상태 반영 ── */
  let running = false;
  let runSince = 0;
  let now = 0;
  const handAngles = (h: number, m: number) => ({ hour: -((h % 12) / 12 + m / 720) * Math.PI * 2, min: -(m / 60) * Math.PI * 2 });
  const stopped = handAngles(STOPPED.h, STOPPED.m);

  return {
    scene,
    light: { fill: 1.3, exposure: 1.25 }, // 벽돌 무늬가 너무 튀지 않게
    walk: { half: HALF, solids: [motor, benchTop, cabinet, weightObjs[0], weightObjs[1]] },
    closeups: {
      gears: { scene: "north", eye: v(-0.9, 1.25, -1.9), look: v(-0.9, 0.75, -3.5), hotspots: ["peg", "motor", "output"] },
      clock: { scene: "north", eye: v(0, 2.2, -0.9), look: v(0, 2.3, -3.5), hotspots: ["clockFace"] },
      bench: { scene: "east", eye: v(1.75, 2.0, 0.15), look: v(3.3, 1.05, 0.15), hotspots: ["toolbox", "blueprint", "oilCan", "lamp"] },
      rusty: { scene: "west", eye: v(-1.4, 1.8, -0.9), look: v(-3.5, 1.8, -0.9), hotspots: ["rustyGear", "note"] },
      cabinet: { scene: "south", eye: v(2.0, 1.35, 1.4), look: v(2.0, 0.95, 3.5), hotspots: ["cabinet"] },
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
      rustMat.color.set(f.rustFreed ? "#c99a48" : "#8a4a2a");
      rustMat.metalness = f.rustFreed ? 0.8 : 0.3;
      rustMat.roughness = f.rustFreed ? 0.35 : 0.95;
      bigGear.visible = !f.bigTaken;

      animate(cabDoor, { rotation: e(0, f.cabinetOpen ? -1.9 : 0, 0) });
      midGear.visible = !!f.cabinetOpen && !f.midTaken;
      cabLight.intensity = midGear.visible ? 1.2 : 0;

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.6 : 0, 0) });
      dawnLight.intensity = f.doorOpen ? 6 : 0;
    },
    tick(t) {
      now = t;
      if (running) {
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
