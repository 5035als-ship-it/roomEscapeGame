import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, textTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { MEDALS, PHOTOS, PHOTO_WALLS, PORTS, SWITCH_LABELS, SWITCH_ON } from "./vault";

/**
 * 「H의 금고」 3D 버전.
 * 짙은 초록 벽에 금색 몰딩, 체크무늬 대리석 바닥.
 * 북쪽엔 H 문장이 새겨진 비밀 벽과 책상·지구본, 동쪽엔 진열장과 금괴 더미,
 * 남쪽엔 거대한 원형 금고문과 벽금고, 서쪽엔 경보 패널과 레이저 받침대.
 * 동·남·서쪽 벽에는 지나온 아홉 방의 사진이 걸려 있다.
 */

const HALF = 4;
const HEIGHT = 3.4;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
/** 벽 그룹 안 좌표 → 월드 좌표 (클로즈업용) */
const N = (x: number, y: number, z: number) => v(x, y, -HALF + z);
const E = (x: number, y: number, z: number) => v(HALF - z, y, x);
const S = (x: number, y: number, z: number) => v(-x, y, HALF - z);
const W = (x: number, y: number, z: number) => v(-HALF + z, y, -x);

const gold = () => mat("#d8b35a", { metalness: 0.9, roughness: 0.25 });
const darkGold = () => mat("#a8822e", { metalness: 0.85, roughness: 0.35 });
const steel = () => mat("#6a6f78", { metalness: 0.8, roughness: 0.35 });
const darkSteel = () => mat("#3a3d44", { metalness: 0.7, roughness: 0.4 });
const wood = () => mat("#4a2a18", { roughness: 0.6 });
const marble = () => mat("#e8e1d0", { roughness: 0.3 });

const wallTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#1d3029";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(216,179,90,0.13)";
  for (let y = 32; y < 256; y += 64)
    for (let x = 32; x < 256; x += 64) {
      g.beginPath();
      g.moveTo(x, y - 14);
      g.quadraticCurveTo(x + 12, y, x, y + 14);
      g.quadraticCurveTo(x - 12, y, x, y - 14);
      g.fill();
    }
  g.fillStyle = "rgba(201,162,74,0.35)";
  g.fillRect(0, 0, 3, 256);
});
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      g.fillStyle = (i + j) % 2 ? "#e8e1d0" : "#2a2622";
      g.fillRect(i * 64, j * 64, 64, 64);
    }
  g.strokeStyle = "rgba(201,162,74,0.5)";
  g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    g.beginPath();
    g.moveTo(i * 64, 0);
    g.lineTo(i * 64, 512);
    g.moveTo(0, i * 64);
    g.lineTo(512, i * 64);
    g.stroke();
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(2, 2);

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = wallTex.clone();
  tex.repeat.set(w / 1.2, h / 1.2);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

/** 징두리 판자 + 금색 몰딩 */
function wainscot(x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0;
  g.add(box(w, 1.0, 0.04, mat("#2a1a12", { roughness: 0.6 }), (x0 + x1) / 2, 0.5, 0.02));
  g.add(box(w, 0.06, 0.07, gold(), (x0 + x1) / 2, 1.0, 0.035));
  const n = Math.max(1, Math.round(w / 1.3));
  for (let i = 0; i < n; i++) {
    const cx = x0 + (w / n) * (i + 0.5);
    g.add(box(w / n - 0.24, 0.6, 0.01, darkGold(), cx, 0.52, 0.045));
    g.add(box(w / n - 0.3, 0.54, 0.012, mat("#2a1a12"), cx, 0.52, 0.048));
  }
  return g;
}

/** 사진 액자 (벽 그룹 안에 놓는다). 자외선으로 본 뒤엔 보라색 숫자 배지가 붙는다 */
function photoFrame(id: string, w = 0.8, h = 0.66) {
  const p = PHOTOS.find((q) => q.id === id)!;
  const g = hotspot(new THREE.Group(), "photo", { room: id });
  g.add(box(w, h, 0.04, gold(), 0, 0, 0.02));
  const tex = canvasTexture(256, 210, (c) => {
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 256, 210);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.fillRect(0, 150, 256, 60);
    c.font = "96px serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(p.emoji, 128, 90);
    c.fillStyle = "#e8d6a0";
    c.fillRect(68, 172, 120, 30);
    c.fillStyle = "#3a2a10";
    c.font = "bold 20px sans-serif";
    c.fillText(p.name, 128, 188);
  });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), mat("#ffffff", { map: tex, roughness: 0.4 }));
  pic.position.z = 0.042;
  g.add(pic);
  const badgeTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = "#7a3fd0";
    c.beginPath();
    c.arc(32, 32, 30, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#e8d6ff";
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = "#fff";
    c.font = "bold 26px serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(p.num, 32, 34);
  });
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), new THREE.MeshBasicMaterial({ map: badgeTex }));
  badge.position.set(w / 2 - 0.06, h / 2 - 0.06, 0.05);
  badge.visible = false;
  g.add(badge);
  g.add(hitBox(w + 0.06, h + 0.06, 0.12, 0, 0, 0.05));
  return { group: g, badge, id };
}

/** 금괴 하나 (사다리꼴 기둥) */
function goldBarMesh(fake: boolean) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0);
  shape.lineTo(0.14, 0);
  shape.lineTo(0.11, 0.07);
  shape.lineTo(-0.11, 0.07);
  shape.lineTo(-0.14, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  geo.translate(0, 0, -0.06);
  const m = new THREE.Mesh(geo, gold());
  m.castShadow = true;
  if (fake) {
    // 긁힌 자리로 회색 납이 보인다
    const scratch = box(0.08, 0.01, 0.03, mat("#7d8288", { roughness: 0.8 }), 0.03, 0.071, 0.02);
    scratch.rotation.y = 0.5;
    m.add(scratch);
  }
  return m;
}

export function createVault3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0f0c");
  scene.fog = new THREE.Fog("#0a0f0c", 8, 17);

  scene.add(new THREE.HemisphereLight("#c8b890", "#18120a", 1.0));
  const mainLight = new THREE.PointLight("#ffd9a0", 14, 0, 1.5);
  mainLight.position.set(0, 3.0, 0);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(1024, 1024);
  mainLight.shadow.bias = -0.002;
  scene.add(mainLight);

  // 황금 샹들리에
  const chand = new THREE.Group();
  for (const [r, y] of [[0.5, 0], [0.32, 0.18]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 36), gold());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    chand.add(ring);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: "#fff0c0" }));
    bulb.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5);
    chand.add(bulb);
  }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), gold());
  chain.position.y = 0.38;
  chand.add(chain);
  chand.position.set(0, 2.85, 0);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.25, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#141f1b"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 가운데 둥근 카펫 (금고문 모양)
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), mat("#5a1a22", { roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.004;
  rug.receiveShadow = true;
  const rugEdge = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.5, 48), mat("#d8b35a", { roughness: 1 }));
  rugEdge.rotation.x = -Math.PI / 2;
  rugEdge.position.y = 0.005;
  scene.add(rug, rugEdge);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "north") {
      g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
      g.add(wainscot(-HALF, HALF));
    }
    g.add(box(HALF * 2, 0.14, 0.1, gold(), 0, HEIGHT - 0.07, 0.05));
    walls[name] = g;
    scene.add(g);
  }

  const photos: ReturnType<typeof photoFrame>[] = [];
  const placePhotos = (wallName: "east" | "south" | "west", spots: [number, number][], size: [number, number]) => {
    PHOTO_WALLS[wallName].forEach((id, i) => {
      const ph = photoFrame(id, size[0], size[1]);
      ph.group.position.set(spots[i][0], spots[i][1], 0.01);
      walls[wallName].add(ph.group);
      photos.push(ph);
    });
  };

  /* ── 북쪽: 비밀 벽·책상·지구본 ── */
  const north = walls.north;
  const OW = 1.7, OH = 2.7; // 비밀 벽 구멍
  north.add(wallPlane(HALF - OW / 2, HEIGHT, -(HALF + OW / 2) / 2, HEIGHT / 2));
  north.add(wallPlane(HALF - OW / 2, HEIGHT, (HALF + OW / 2) / 2, HEIGHT / 2));
  north.add(wallPlane(OW, HEIGHT - OH, 0, OH + (HEIGHT - OH) / 2));
  north.add(wainscot(-HALF, -OW / 2 - 0.14), wainscot(OW / 2 + 0.14, HALF));
  // 금빛 틀
  north.add(box(0.14, OH + 0.14, 0.16, gold(), -OW / 2 - 0.07, (OH + 0.14) / 2, 0.05));
  north.add(box(0.14, OH + 0.14, 0.16, gold(), OW / 2 + 0.07, (OH + 0.14) / 2, 0.05));
  north.add(box(OW + 0.42, 0.16, 0.16, gold(), 0, OH + 0.08, 0.05));

  // 벽 너머: 아침 햇살이 드는 정원
  const garden = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: "#fff3c4" }));
  sky.position.set(0, 2.2, -3.5);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: "#fffbe8" }));
  sun.position.set(0.3, 2.4, -3.45);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), mat("#6fbf5a", { roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, 0.01, -1.8);
  garden.add(sky, sun, grass);
  for (let i = 0; i < 6; i++) {
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? "#f06a8a" : "#f0d24a" }));
    flower.position.set(-1.2 + i * 0.5, 0.08, -1 - (i % 3) * 0.6);
    garden.add(flower);
  }
  const sunLight = new THREE.PointLight("#fff0c0", 0, 9, 1.2);
  sunLight.position.set(0, 2, -0.8);
  garden.add(sunLight);
  garden.traverse((o) => (o.userData.noPick = true));
  north.add(garden);

  const secretWall = hotspot(new THREE.Group(), "secretWall");
  const half = (sign: -1 | 1) => {
    const g = new THREE.Group();
    g.add(box(OW / 2, OH, 0.08, darkGold(), (sign * OW) / 4, OH / 2, 0.04));
    g.add(box(OW / 2 - 0.16, OH - 0.2, 0.02, gold(), (sign * OW) / 4, OH / 2, 0.09));
    // 반원 문장
    const crestHalf = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32, sign < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), darkGold());
    crestHalf.position.set(0, 1.95, 0.105);
    g.add(crestHalf);
    return g;
  };
  const leftHalf = half(-1);
  const rightHalf = half(1);
  const crestTex = textTexture("H", 128, 128, { bg: "rgba(0,0,0,0)", color: "#4a3010", font: "bold 100px serif" });
  const crestH = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: crestTex, transparent: true }));
  crestH.position.set(0, 1.95, 0.11);
  // 덮개 + 열쇠 구멍 (열쇠를 꽂으면 내려간다)
  const cover = new THREE.Group();
  cover.add(box(0.8, 0.28, 0.03, gold(), 0, 1.2, 0.12));
  cover.add(box(0.05, 0.1, 0.02, mat("#1a1008"), 0, 0.92, 0.12));
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 8, 20), gold());
  keyRing.position.set(0, 0.92, 0.14);
  // 숫자 다이얼 판
  const dialPlate = new THREE.Group();
  dialPlate.add(box(0.8, 0.24, 0.03, mat("#2a1a0a"), 0, 1.2, 0.11));
  const dialFaceTex = canvasTexture(256, 64, (c) => {
    c.fillStyle = "#2a1a0a";
    c.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "#f2ecdc";
      c.fillRect(8 + i * 31, 8, 26, 48);
      c.fillStyle = "#222";
      c.font = "bold 26px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("0", 21 + i * 31, 33);
    }
  });
  const dialFace = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.19), new THREE.MeshBasicMaterial({ map: dialFaceTex }));
  dialFace.position.set(0, 1.2, 0.128);
  dialPlate.add(dialFace);
  secretWall.add(leftHalf, rightHalf, crestH, cover, keyRing, dialPlate);
  secretWall.add(hitBox(OW, OH, 0.2, 0, OH / 2, 0.1));
  north.add(secretWall);

  // 책상
  const desk = new THREE.Group();
  desk.add(box(2.2, 0.06, 0.85, mat("#5a3422", { roughness: 0.45 }), 0, 0.78, 0));
  desk.add(box(0.5, 0.72, 0.8, wood(), -0.82, 0.38, 0));
  desk.add(box(0.5, 0.72, 0.8, wood(), 0.82, 0.38, 0));
  desk.add(box(2.1, 0.5, 0.04, wood(), 0, 0.5, -0.38));
  desk.add(box(2.24, 0.02, 0.89, gold(), 0, 0.81, 0));
  desk.position.set(-2.55, 0, 0.5);
  north.add(desk);
  const DX = -2.55, DZ = 0.5;

  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerBox = new THREE.Group();
  drawerBox.add(box(1.0, 0.18, 0.04, wood(), 0, 0, 0.42));
  drawerBox.add(box(0.96, 0.14, 0.7, mat("#3a2214"), 0, -0.01, 0.06));
  const padTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = "#222";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#c9a24a";
    for (let i = 0; i < 9; i++) c.fillRect(10 + (i % 3) * 16, 10 + Math.floor(i / 3) * 16, 10, 10);
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), mat("#ffffff", { map: padTex }));
  pad.position.set(0, 0, 0.445);
  drawerBox.add(pad);
  // 서랍 속 손전등과 점검표
  const flashlight = new THREE.Group();
  const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 12), mat("#555", { metalness: 0.6 }));
  fBody.rotation.z = Math.PI / 2;
  const fHead = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.06, 12), gold());
  fHead.rotation.z = Math.PI / 2;
  fHead.position.x = 0.12;
  flashlight.add(fBody, fHead);
  flashlight.position.set(-0.2, 0.08, 0.1);
  const checklist = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.26), mat("#efe3c6"));
  checklist.rotation.x = -Math.PI / 2;
  checklist.position.set(0.2, 0.065, 0.1);
  drawerBox.add(flashlight, checklist);
  drawerBox.position.set(0, 0, 0);
  drawer.add(drawerBox);
  drawer.add(hitBox(1.0, 0.22, 0.2, 0, 0, 0.42));
  drawer.position.set(DX, 0.64, DZ - 0.02);
  north.add(drawer);

  const lamp = hotspot(new THREE.Group(), "lamp");
  lamp.add(box(0.22, 0.03, 0.14, gold(), 0, 0.015, 0));
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), gold());
  lampPole.position.y = 0.18;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 0.12, 20, 1, true), mat("#2f6a3a", { side: THREE.DoubleSide, roughness: 0.3 }));
  shade.position.y = 0.38;
  lamp.add(lampPole, shade);
  const lampLight = new THREE.PointLight("#ffe6a0", 2.2, 3, 1.5);
  lampLight.position.y = 0.3;
  lamp.add(lampLight);
  lamp.add(hitBox(0.34, 0.5, 0.3, 0, 0.25, 0));
  lamp.position.set(DX - 0.85, 0.82, DZ - 0.2);
  north.add(lamp);

  const watch = hotspot(new THREE.Group(), "watch");
  const watchCase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), gold());
  const watchFaceTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = "#f6efdc";
    c.beginPath();
    c.arc(32, 32, 30, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#1a1410";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(32, 32);
    c.lineTo(10, 32); // 분침 45분
    c.moveTo(32, 32);
    c.lineTo(22, 44); // 시침 7시 반쯤
    c.stroke();
  });
  const watchFace = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), mat("#ffffff", { map: watchFaceTex }));
  watchFace.rotation.x = -Math.PI / 2;
  watchFace.position.y = 0.011;
  const watchBow = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 12), gold());
  watchBow.rotation.x = -Math.PI / 2;
  watchBow.position.set(0, 0.005, -0.075);
  watch.add(watchCase, watchFace, watchBow);
  watch.add(hitBox(0.2, 0.08, 0.22, 0, 0.03, -0.02));
  watch.position.set(DX - 0.4, 0.82, DZ + 0.15);
  north.add(watch);

  const phone = hotspot(new THREE.Group(), "phone");
  phone.add(box(0.26, 0.1, 0.22, mat("#1a1a1a", { roughness: 0.3 }), 0, 0.05, 0));
  const handset = new THREE.Group();
  handset.add(box(0.3, 0.04, 0.06, mat("#1a1a1a", { roughness: 0.3 }), 0, 0, 0));
  handset.add(box(0.06, 0.06, 0.07, mat("#1a1a1a"), -0.13, -0.03, 0), box(0.06, 0.06, 0.07, mat("#1a1a1a"), 0.13, -0.03, 0));
  handset.position.set(0, 0.16, -0.04);
  phone.add(handset);
  const holeTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = "#0a0a0a";
    c.beginPath();
    c.arc(32, 32, 30, 0, Math.PI * 2);
    c.fill();
  });
  const dialHole = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), mat("#ffffff", { map: holeTex }));
  dialHole.rotation.x = -1.0;
  dialHole.position.set(0, 0.09, 0.08);
  const phoneDialTex = canvasTexture(128, 128, (c) => {
    c.fillStyle = "#1a1a1a";
    c.beginPath();
    c.arc(64, 64, 62, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 10; i++) {
      const a = (-60 - i * 28) * (Math.PI / 180);
      c.fillStyle = "#f2ecdc";
      c.beginPath();
      c.arc(64 + Math.cos(a) * 44, 64 - Math.sin(a) * 44, 10, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#c9a24a";
    c.beginPath();
    c.arc(64, 64, 18, 0, Math.PI * 2);
    c.fill();
  });
  const phoneDialMesh = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), mat("#ffffff", { map: phoneDialTex }));
  phoneDialMesh.rotation.x = -1.0;
  phoneDialMesh.position.set(0, 0.092, 0.082);
  phone.add(dialHole, phoneDialMesh);
  phone.add(hitBox(0.34, 0.24, 0.3, 0, 0.1, 0));
  phone.position.set(DX + 0.25, 0.82, DZ - 0.05);
  north.add(phone);

  const letter = hotspot(new THREE.Group(), "letter");
  const letterMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), mat("#efe3c6"));
  letterMesh.rotation.set(-Math.PI / 2, 0, 0.12);
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), mat("#a02020"));
  seal.rotation.x = -Math.PI / 2;
  seal.position.set(0.04, 0.002, 0.02);
  letter.add(letterMesh, seal, hitBox(0.26, 0.05, 0.2, 0, 0.02, 0));
  letter.position.set(DX + 0.75, 0.822, DZ + 0.15);
  north.add(letter);

  // 지구본 (받침 서랍 = 방향 자물쇠)
  const GX = 2.3, GZ = 0.6;
  const globeDrawer = hotspot(new THREE.Group(), "globeDrawer");
  globeDrawer.add(box(0.8, 0.9, 0.7, wood(), 0, 0.45, 0));
  globeDrawer.add(box(0.84, 0.04, 0.74, gold(), 0, 0.9, 0));
  const gDrawer = new THREE.Group();
  gDrawer.add(box(0.6, 0.18, 0.04, wood(), 0, 0, 0.36));
  gDrawer.add(box(0.56, 0.14, 0.5, mat("#3a2214"), 0, -0.01, 0.1));
  const compassTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = "#c9a24a";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#3a2a10";
    c.font = "bold 46px serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("✥", 32, 34);
  });
  const compass = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), mat("#ffffff", { map: compassTex, metalness: 0.4 }));
  compass.position.set(0, 0, 0.385);
  gDrawer.add(compass);
  const goldKey = new THREE.Group();
  const gkRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 16), gold());
  gkRing.rotation.x = -Math.PI / 2;
  const gkShaft = box(0.12, 0.012, 0.012, gold(), 0.09, 0, 0);
  goldKey.add(gkRing, gkShaft);
  goldKey.position.set(0, 0.07, 0.12);
  const keyGlow = new THREE.PointLight("#ffe7a0", 0, 1.2, 1.5);
  keyGlow.position.set(0, 0.4, 0.3);
  gDrawer.add(goldKey, keyGlow);
  gDrawer.position.set(0, 0.62, 0);
  globeDrawer.add(gDrawer);
  globeDrawer.add(hitBox(0.84, 0.94, 0.8, 0, 0.47, 0.05));
  globeDrawer.position.set(GX, 0, GZ);
  north.add(globeDrawer);

  const globe = hotspot(new THREE.Group(), "globe");
  const globeTex = canvasTexture(512, 256, (c) => {
    c.fillStyle = "#2b5c8a";
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = "#6a9a5a";
    [[90, 70, 60, 40], [130, 170, 30, 60], [260, 70, 40, 30], [270, 150, 35, 55], [380, 80, 80, 40], [430, 190, 35, 20]].forEach(([x, y, rx, ry]) => {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2);
      c.fill();
    });
    // 금색 핀 자리
    const pins: [number, number][] = [[268, 78], [252, 62], [150, 232], [120, 160], [440, 92]];
    pins.forEach(([x, y], i) => {
      c.fillStyle = "#ffd76a";
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#3a2a10";
      c.font = "bold 12px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(i + 1), x, y + 1);
      c.fillStyle = "#fff";
      c.font = "11px sans-serif";
      c.textAlign = "left";
      c.fillText(PORTS[i], x + 11, y + 12);
    });
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 20), mat("#ffffff", { map: globeTex, roughness: 0.4 }));
  sphere.rotation.z = 0.4;
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.015, 8, 40, Math.PI * 1.3), gold());
  meridian.rotation.z = -0.6;
  const gStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.12, 10), gold());
  gStem.position.y = -0.4;
  globe.add(sphere, meridian, gStem);
  globe.add(hitBox(0.8, 0.85, 0.8, 0, 0, 0));
  globe.position.set(GX, 1.38, GZ);
  north.add(globe);

  const cctv = hotspot(new THREE.Group(), "cctv");
  cctv.add(box(0.06, 0.2, 0.06, mat("#888"), 0, 0.1, 0.03));
  const cam = box(0.32, 0.12, 0.14, mat("#d8d8d8", { roughness: 0.4 }), 0, 0, 0.16);
  cam.rotation.set(0.4, -0.5, 0);
  cctv.add(cam);
  const ledMat = new THREE.MeshBasicMaterial({ color: "#ff2020" });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), ledMat);
  led.position.set(-0.08, -0.02, 0.28);
  cctv.add(led);
  cctv.add(hitBox(0.4, 0.3, 0.4, 0, 0, 0.15));
  cctv.position.set(3.5, 2.95, 0.05);
  north.add(cctv);

  /* ── 동쪽: 진열장·금괴·금화 ── */
  const east = walls.east;
  placePhotos("east", [[-3.15, 2.35], [-2.05, 2.35], [-2.6, 1.5]], [0.82, 0.68]);

  const coins = hotspot(new THREE.Group(), "coins");
  coins.add(box(1.1, 0.5, 0.6, mat("#5a3422"), 0, 0.25, 0));
  coins.add(box(1.14, 0.06, 0.64, gold(), 0, 0.5, 0));
  for (let i = 0; i < 26; i++) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14), gold());
    coin.position.set(-0.45 + (i % 9) * 0.11, 0.54 + Math.floor(i / 9) * 0.03, -0.2 + ((i * 7) % 5) * 0.1);
    coin.rotation.set((i % 3) * 0.3, 0, (i % 4) * 0.2);
    coins.add(coin);
  }
  // 뚜껑 (열려서 뒤로 젖혀짐)
  const chestLid = box(1.1, 0.04, 0.6, mat("#6b3f28"), 0, 0.75, -0.3);
  chestLid.rotation.x = -1.3;
  coins.add(chestLid);
  coins.add(hitBox(1.2, 0.8, 0.7, 0, 0.4, 0));
  coins.position.set(-2.6, 0, 0.5);
  east.add(coins);

  const cabinet = hotspot(new THREE.Group(), "cabinet");
  const CW = 1.7, CH = 2.6, CD = 0.55;
  cabinet.add(box(CW, CH, 0.04, wood(), 0, CH / 2, 0.02)); // 뒤판
  cabinet.add(box(0.08, CH, CD, wood(), -CW / 2 + 0.04, CH / 2, CD / 2), box(0.08, CH, CD, wood(), CW / 2 - 0.04, CH / 2, CD / 2));
  cabinet.add(box(CW, 0.1, CD, wood(), 0, 0.05, CD / 2), box(CW + 0.1, 0.12, CD + 0.06, gold(), 0, CH, CD / 2));
  cabinet.add(box(CW - 0.16, 0.6, CD - 0.04, mat("#3a2214"), 0, 0.4, CD / 2));
  [1.05, 1.75].forEach((y) => cabinet.add(box(CW - 0.16, 0.03, CD - 0.06, gold(), 0, y, CD / 2)));
  const cabLight = new THREE.PointLight("#fff0c8", 1.4, 2.2, 1.5);
  cabLight.position.set(0, 2.3, 0.3);
  cabinet.add(cabLight);
  // 메달 세 개 (윗칸)
  MEDALS.forEach((m, i) => {
    const medal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24), mat(m.color, { metalness: 0.9, roughness: 0.25 }));
    medal.rotation.x = Math.PI / 2;
    medal.position.set(-0.45 + i * 0.45, 2.0, 0.18);
    const ribbon = box(0.07, 0.18, 0.01, mat("#8a2a2a"), -0.45 + i * 0.45, 2.2, 0.17);
    cabinet.add(medal, ribbon);
  });
  // 보라색 렌즈 (가운데 칸)
  const lens = new THREE.Group();
  const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 24), new THREE.MeshStandardMaterial({ color: "#8a4ad8", transparent: true, opacity: 0.85, roughness: 0.1, emissive: "#3a1070" }));
  lensGlass.rotation.x = Math.PI / 2;
  const lensRim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 24), gold());
  lens.add(lensGlass, lensRim);
  lens.position.set(0, 1.25, 0.25);
  cabinet.add(lens);
  // 왕관 (아랫칸 위)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.12, 8, 1, true), mat("#e3b544", { metalness: 0.9, roughness: 0.2, side: THREE.DoubleSide }));
  crown.position.set(0.4, 1.14, 0.25);
  cabinet.add(crown);
  // 유리문 (왼쪽 경첩)
  const glassDoor = new THREE.Group();
  glassDoor.position.set(-CW / 2, 0, CD);
  glassDoor.add(new THREE.Mesh(new THREE.BoxGeometry(CW, CH - 0.2, 0.02), new THREE.MeshStandardMaterial({ color: "#bcd8e8", transparent: true, opacity: 0.2, roughness: 0.05 })));
  glassDoor.children[0].position.set(CW / 2, CH / 2 + 0.05, 0);
  glassDoor.add(box(CW, 0.05, 0.03, gold(), CW / 2, 0.17, 0), box(CW, 0.05, 0.03, gold(), CW / 2, CH - 0.07, 0));
  glassDoor.add(box(0.05, CH - 0.2, 0.03, gold(), 0.025, CH / 2 + 0.05, 0), box(0.05, CH - 0.2, 0.03, gold(), CW - 0.025, CH / 2 + 0.05, 0));
  const lockTex = canvasTexture(128, 64, (c) => {
    c.fillStyle = "#c9a24a";
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = "#3a2a10";
    c.font = "bold 26px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("A·B·C", 64, 34);
  });
  const lockPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), mat("#ffffff", { map: lockTex, metalness: 0.4 }));
  lockPlate.position.set(CW - 0.18, 1.2, 0.02);
  glassDoor.add(lockPlate);
  cabinet.add(glassDoor);
  cabinet.add(hitBox(CW, CH, CD + 0.1, 0, CH / 2, CD / 2));
  cabinet.position.set(0, 0, 0.01);
  east.add(cabinet);

  const goldBars = hotspot(new THREE.Group(), "goldBars");
  const layout: [number, number, number, boolean][] = [
    [-0.32, 0, 0, false], [0, 0, 0, true], [0.32, 0, 0, false],
    [-0.16, 0.07, 0, false], [0.16, 0.07, 0, true],
    [0, 0.14, 0, false],
  ];
  layout.forEach(([x, y, z, fake]) => {
    const bar = goldBarMesh(fake);
    bar.position.set(x, y, z);
    goldBars.add(bar);
  });
  // 뒤쪽 한 줄 더
  [-0.32, 0, 0.32].forEach((x) => {
    const bar = goldBarMesh(false);
    bar.position.set(x, 0, -0.16);
    goldBars.add(bar);
  });
  goldBars.add(hitBox(1.1, 0.4, 0.5, 0, 0.15, -0.05));
  goldBars.position.set(2.5, 0, 0.7);
  east.add(goldBars);
  const goldLight = new THREE.SpotLight("#fff0c0", 4, 4, 0.5, 0.6, 1.2);
  goldLight.position.set(2.5, 2.8, 1.2);
  goldLight.target.position.set(2.5, 0, 0.7);
  east.add(goldLight, goldLight.target);

  /* ── 남쪽: 원형 금고문·벽금고·흉상 ── */
  const south = walls.south;
  placePhotos("south", [[2.42, 2.35], [3.32, 2.35], [2.87, 1.5]], [0.76, 0.64]);

  const vaultDoor = hotspot(new THREE.Group(), "vaultDoor");
  const R = 1.5;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.12, 12, 48), gold());
  const doorDisc = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.05, R - 0.05, 0.2, 48), darkSteel());
  doorDisc.rotation.x = Math.PI / 2;
  doorDisc.position.z = 0.1;
  const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.6, R * 0.6, 0.06, 40), steel());
  innerDisc.rotation.x = Math.PI / 2;
  innerDisc.position.z = 0.22;
  vaultDoor.add(rim, doorDisc, innerDisc);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), gold());
    bolt.position.set(Math.cos(a) * (R - 0.2), Math.sin(a) * (R - 0.2), 0.2);
    vaultDoor.add(bolt);
  }
  const wheel = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = box(0.07, 0.65, 0.07, gold(), Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0);
    spoke.rotation.z = a - Math.PI / 2;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), gold());
    knob.position.set(Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0);
    wheel.add(spoke, knob);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 24), gold());
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.position.z = 0.32;
  vaultDoor.add(wheel);
  const hingeL = box(0.2, 0.5, 0.3, darkSteel(), -R - 0.05, 0.6, 0.15);
  const hingeL2 = box(0.2, 0.5, 0.3, darkSteel(), -R - 0.05, -0.6, 0.15);
  vaultDoor.add(hingeL, hingeL2);
  vaultDoor.position.set(0, 1.65, 0.02);
  south.add(vaultDoor);

  const wallSafe = hotspot(new THREE.Group(), "wallSafe");
  wallSafe.add(box(0.9, 0.9, 0.1, darkSteel(), 0, 0, 0.05));
  wallSafe.add(box(0.76, 0.76, 0.02, mat("#121418"), 0, 0, 0.1));
  const safeDoor = new THREE.Group();
  safeDoor.position.set(-0.38, 0, 0.11);
  safeDoor.add(box(0.76, 0.76, 0.06, steel(), 0.38, 0, 0.03));
  safeDoor.add(box(0.04, 0.16, 0.04, gold(), 0.66, 0, 0.08));
  const knobOnSafe = new THREE.Group();
  const knobDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 32), mat("#2b2d31", { metalness: 0.6 }));
  knobDisc.rotation.x = Math.PI / 2;
  const knobGrip = box(0.04, 0.16, 0.06, mat("#55595f"), 0, 0, 0.04);
  knobOnSafe.add(knobDisc, knobGrip);
  knobOnSafe.position.set(0.38, 0, 0.08);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), mat("#555"));
  spindle.rotation.x = Math.PI / 2;
  spindle.position.set(0.38, 0, 0.08);
  safeDoor.add(knobOnSafe, spindle);
  wallSafe.add(safeDoor);
  // 안에 든 전화 다이얼 원판
  const dialInSafe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 24), mat("#ffffff", { map: phoneDialTex }));
  dialInSafe.rotation.x = Math.PI / 2;
  dialInSafe.position.set(0, -0.1, 0.12);
  const safeGlow = new THREE.PointLight("#ffe7a0", 0, 1.4, 1.5);
  safeGlow.position.set(0, 0, 0.6);
  wallSafe.add(dialInSafe, safeGlow);
  wallSafe.add(hitBox(0.95, 0.95, 0.3, 0, 0, 0.12));
  wallSafe.position.set(-2.8, 1.75, 0);
  south.add(wallSafe);

  const bust = hotspot(new THREE.Group(), "bust");
  bust.add(box(0.45, 0.95, 0.45, marble(), 0, 0.475, 0));
  bust.add(box(0.55, 0.06, 0.55, gold(), 0, 0.98, 0));
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold());
  shoulders.scale.set(1.2, 0.7, 0.8);
  shoulders.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), gold());
  head.position.y = 1.3;
  head.scale.y = 1.15;
  bust.add(shoulders, head);
  bust.add(hitBox(0.5, 1.5, 0.5, 0, 0.75, 0));
  bust.position.set(-2.8, 0, 0.5);
  south.add(bust);

  /* ── 서쪽: 경보 패널·레이저 받침대·안락의자 ── */
  const west = walls.west;
  placePhotos("west", [[2.05, 2.4], [3.05, 2.4], [2.55, 1.6]], [0.8, 0.66]);

  const alarm = hotspot(new THREE.Group(), "alarm");
  alarm.add(box(1.25, 1.6, 0.08, mat("#1a1c20", { metalness: 0.5 }), 0, 0, 0.04));
  alarm.add(box(1.31, 1.66, 0.04, steel(), 0, 0, 0.01));
  alarm.add(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.12), new THREE.MeshBasicMaterial({ map: textTexture("SECURITY", 256, 52, { bg: "#1a1c20", color: "#dddddd", font: "bold 32px sans-serif" }) })));
  alarm.children[alarm.children.length - 1].position.set(-0.15, 0.65, 0.085);
  const alarmLedMat = new THREE.MeshBasicMaterial({ color: "#ff2a2a" });
  const alarmLed = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), alarmLedMat);
  alarmLed.position.set(0.42, 0.65, 0.09);
  alarm.add(alarmLed);
  const toggles: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const x = -0.39 + (i % 4) * 0.26, y = 0.2 - Math.floor(i / 4) * 0.55;
    alarm.add(box(0.12, 0.26, 0.03, mat("#222"), x, y, 0.09));
    const t = box(0.07, 0.1, 0.06, mat("#bbbbbb"), x, y - 0.05, 0.12);
    toggles.push(t);
    alarm.add(t);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ map: textTexture(String(i + 1), 64, 64, { bg: "#1a1c20", color: "#dddddd", font: "bold 44px sans-serif" }) }));
    label.position.set(x, y - 0.2, 0.085);
    alarm.add(label);
  }
  alarm.position.set(-2.8, 1.75, 0);
  west.add(alarm);

  const pedestal = hotspot(new THREE.Group(), "pedestal");
  pedestal.add(box(0.5, 1.0, 0.5, marble(), 0, 0.5, 0));
  pedestal.add(box(0.6, 0.06, 0.6, gold(), 0, 1.03, 0));
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: "#bcd8e8", transparent: true, opacity: 0.2, roughness: 0.05 }));
  glassCase.position.y = 1.26;
  pedestal.add(glassCase);
  const knobItem = new THREE.Group();
  const kiDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 28), mat("#2b2d31", { metalness: 0.6 }));
  kiDisc.rotation.x = Math.PI / 2;
  knobItem.add(kiDisc, box(0.03, 0.13, 0.05, mat("#55595f"), 0, 0, 0.04));
  knobItem.position.set(0, 1.2, 0);
  pedestal.add(knobItem);
  // 레이저 기둥과 빔
  const posts: [number, number][] = [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]];
  posts.forEach(([x, z]) => pedestal.add(box(0.06, 1.6, 0.06, mat("#333", { metalness: 0.6 }), x, 0.8, z)));
  const laserMat = new THREE.MeshBasicMaterial({ color: "#ff2a2a", transparent: true, opacity: 0.85 });
  const lasers = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = posts[k];
    const [x1, z1] = posts[(k + 1) % 4];
    [0.35, 0.8, 1.3].forEach((y, j) => {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.2, 4), laserMat);
      beam.position.set((x0 + x1) / 2, y + (k % 2) * 0.1 + j * 0.02, (z0 + z1) / 2);
      beam.rotation.set(z0 === z1 ? 0 : Math.PI / 2, 0, z0 === z1 ? Math.PI / 2 : 0);
      lasers.add(beam);
    });
  }
  // 대각선 빔
  const diag = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.7, 4), laserMat);
  diag.position.set(0, 1.0, 0.6);
  diag.rotation.z = 1.1;
  lasers.add(diag);
  lasers.traverse((o) => (o.userData.noPick = true));
  pedestal.add(lasers);
  const laserGlow = new THREE.PointLight("#ff3030", 1.2, 2.5, 1.5);
  laserGlow.position.set(0, 1.0, 0.8);
  pedestal.add(laserGlow);
  pedestal.add(hitBox(1.3, 1.7, 1.3, 0, 0.85, 0));
  pedestal.position.set(0, 0, 1.3);
  west.add(pedestal);

  const armchair = hotspot(new THREE.Group(), "armchair");
  const velvet = mat("#6a1f2a", { roughness: 1 });
  armchair.add(box(1.0, 0.42, 0.8, velvet, 0, 0.35, 0.1));
  armchair.add(box(1.0, 0.9, 0.2, velvet, 0, 0.85, -0.25));
  armchair.add(box(0.16, 0.3, 0.8, velvet, -0.5, 0.65, 0.1), box(0.16, 0.3, 0.8, velvet, 0.5, 0.65, 0.1));
  [[-0.42, 0.42], [0.42, 0.42], [-0.42, -0.25], [0.42, -0.25]].forEach(([x, z]) => armchair.add(box(0.06, 0.14, 0.06, gold(), x, 0.07, z)));
  armchair.position.set(2.55, 0, 0.6);
  west.add(armchair);

  /* ── 상태 반영 ── */
  let alarmOn = true;
  let wallOpened = false;
  return {
    scene,
    walk: { half: HALF, solids: [desk, globeDrawer, coins, cabinet, goldBars, bust, pedestal, armchair] },
    closeups: {
      desk: { scene: "north", eye: N(DX, 1.65, 2.1), look: N(DX, 0.78, DZ), hotspots: ["drawer", "watch", "phone", "letter", "lamp"] },
      globe: { scene: "north", eye: N(GX, 1.65, 2.2), look: N(GX, 0.95, GZ), hotspots: ["globe", "globeDrawer"] },
      secretWall: { scene: "north", eye: N(0, 1.6, 2.4), look: N(0, 1.45, 0), hotspots: ["secretWall"] },
      cabinet: { scene: "east", eye: E(0, 1.6, 2.5), look: E(0, 1.4, 0.3), hotspots: ["cabinet"] },
      gold: { scene: "east", eye: E(2.5, 1.3, 2.0), look: E(2.5, 0.2, 0.7), hotspots: ["goldBars"] },
      eastPhotos: { scene: "east", eye: E(-2.6, 1.95, 2.2), look: E(-2.6, 1.95, 0), hotspots: ["photo"] },
      safe: { scene: "south", eye: S(-2.8, 1.6, 1.9), look: S(-2.8, 1.4, 0), hotspots: ["wallSafe", "bust"] },
      southPhotos: { scene: "south", eye: S(2.87, 1.95, 2.1), look: S(2.87, 1.95, 0), hotspots: ["photo"] },
      alarm: { scene: "west", eye: W(-2.8, 1.75, 1.8), look: W(-2.8, 1.75, 0), hotspots: ["alarm"] },
      pedestal: { scene: "west", eye: W(0, 1.75, 3.0), look: W(0, 1.1, 1.3), hotspots: ["pedestal"] },
      westPhotos: { scene: "west", eye: W(2.55, 2.0, 2.2), look: W(2.55, 2.0, 0), hotspots: ["photo"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 북쪽
      animate(drawerBox, { position: v(0, 0, f.drawerOpen ? 0.4 : 0) });
      flashlight.visible = !!f.drawerOpen && !f.flashTaken;
      checklist.visible = !!f.drawerOpen;
      phoneDialMesh.visible = !!f.phoneFixed;
      animate(gDrawer, { position: v(0, 0.62, f.globeOpen ? 0.38 : 0) });
      goldKey.visible = !!f.globeOpen && !f.keyTaken;
      keyGlow.intensity = goldKey.visible ? 1.4 : 0;
      cover.visible = !f.wallKeyed;
      keyRing.visible = !!f.wallKeyed && !f.wallOpen;
      dialPlate.visible = !!f.wallKeyed && !f.wallOpen;
      wallOpened = !!f.wallOpen;
      animate(leftHalf, { position: v(f.wallOpen ? -OW / 2 - 0.02 : 0, 0, f.wallOpen ? -0.14 : 0) });
      animate(rightHalf, { position: v(f.wallOpen ? OW / 2 + 0.02 : 0, 0, f.wallOpen ? -0.14 : 0) });
      crestH.visible = !f.wallOpen;
      garden.visible = !!f.wallOpen;
      sunLight.intensity = f.wallOpen ? 8 : 0;
      // 동쪽
      animate(glassDoor, { rotation: e(0, f.cabinetOpen ? -1.9 : 0, 0) });
      lens.visible = !f.filterTaken;
      // 남쪽
      knobOnSafe.visible = !!f.knobOn;
      spindle.visible = !f.knobOn;
      animate(safeDoor, { rotation: e(0, f.safeOpen ? -1.9 : 0, 0) });
      dialInSafe.visible = !!f.safeOpen && !f.phoneDialTaken;
      safeGlow.intensity = dialInSafe.visible ? 1.2 : 0;
      // 서쪽
      alarmOn = !f.alarmOff;
      lasers.visible = alarmOn;
      laserGlow.intensity = alarmOn ? 1.2 : 0;
      alarmLedMat.color.set(alarmOn ? "#ff2a2a" : "#3ad04a");
      toggles.forEach((t, i) => {
        const on = !alarmOn && SWITCH_ON.includes(SWITCH_LABELS[i]);
        t.position.y = (0.2 - Math.floor(i / 4) * 0.55) + (on ? 0.05 : -0.05);
        (t.material as THREE.MeshStandardMaterial).color.set(on ? "#7ad07a" : "#bbbbbb");
      });
      knobItem.visible = !f.knobTaken;
      // 사진 배지
      photos.forEach((p) => (p.badge.visible = !!f[`uv_${p.id}`]));
    },
    tick(t) {
      ledMat.color.set(Math.sin(t * 4) > 0 ? "#ff2020" : "#400000");
      if (alarmOn) laserMat.opacity = 0.65 + Math.sin(t * 12) * 0.2;
      globe.rotation.y = t * 0.15;
      knobItem.rotation.y = t * 0.8;
      lens.rotation.y = Math.sin(t) * 0.3;
      lampLight.intensity = 2.2 + Math.sin(t * 7) * 0.05;
      if (wallOpened) sun.scale.setScalar(1 + Math.sin(t * 2) * 0.04);
    },
  };
}
