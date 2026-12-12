import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { KEYS, MELODY, PROGRAM } from "./musicroom";

/**
 * 「달빛 음악실」 3D 버전.
 * 붉은 벽지와 나무 징두리 판자, 북쪽엔 피아노와 둥근 달 창, 동쪽엔 오르골과 축음기,
 * 서쪽엔 첼로 케이스와 메트로놈, 남쪽엔 음표 자물쇠 문과 연주회 포스터.
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#c99a48", { metalness: 0.8, roughness: 0.3 });
const ebony = () => mat("#140806", { roughness: 0.25, metalness: 0.1 });
const wood = () => mat("#5a3422", { roughness: 0.7 });
const darkWood = () => mat("#2e160d", { roughness: 0.8 });

const wallpaper = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#5a222a";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(0,0,0,0.12)";
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 256);
  g.strokeStyle = "rgba(224,179,84,0.16)";
  g.lineWidth = 2;
  for (let y = 32; y < 256; y += 64)
    for (let x = 48; x < 256; x += 64) {
      g.beginPath();
      g.moveTo(x, y - 10);
      g.quadraticCurveTo(x + 9, y, x, y + 10);
      g.quadraticCurveTo(x - 9, y, x, y - 10);
      g.stroke();
    }
});
wallpaper.wrapS = wallpaper.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  // 헤링본 마루
  const tones = ["#4a301d", "#3f2817", "#553722", "#3a2414"];
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) {
      g.fillStyle = tones[(i * 3 + j) % tones.length];
      g.save();
      g.translate(i * 32, j * 32);
      if ((i + j) % 2) g.fillRect(0, 0, 32, 16), g.fillRect(0, 16, 32, 16);
      else g.fillRect(0, 0, 16, 32), g.fillRect(16, 0, 16, 32);
      g.strokeStyle = "rgba(0,0,0,0.35)";
      g.strokeRect(0, 0, 32, 32);
      g.restore();
    }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(4, 4);

const noteTex = canvasTexture(64, 64, (g) => {
  g.fillStyle = "#ffd76a";
  g.font = "52px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("♪", 32, 34);
});

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = wallpaper.clone();
  tex.repeat.set(w / 1.2, h / 1.2);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

/** 징두리 판자 (벽 아래 1m) */
function wainscot(x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0;
  g.add(box(w, 1.0, 0.04, mat("#3a1a12", { roughness: 0.7 }), (x0 + x1) / 2, 0.5, 0.02));
  g.add(box(w, 0.05, 0.07, brass(), (x0 + x1) / 2, 1.0, 0.035));
  const n = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i < n; i++) {
    const cx = x0 + (w / n) * (i + 0.5);
    g.add(box(w / n - 0.2, 0.6, 0.02, mat("#2e140d"), cx, 0.52, 0.045));
  }
  return g;
}

function candle(x: number, y: number, z: number) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 10), mat("#efe6d2"));
  stick.position.y = 0.08;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffb347" }));
  flame.scale.y = 1.8;
  flame.position.y = 0.19;
  flame.userData.noPick = true;
  g.add(stick, flame);
  g.position.set(x, y, z);
  return g;
}

/** 위가 둥근 첼로 케이스 모양 */
function celloShape(scale = 1) {
  const s = new THREE.Shape();
  const pts: [number, number][] = [
    [0, 0], [0.3, 0.02], [0.4, 0.2], [0.36, 0.45], [0.27, 0.62], [0.33, 0.85], [0.3, 1.05],
    [0.15, 1.2], [0.1, 1.6], [0.12, 1.75], [0, 1.8],
  ];
  s.moveTo(0, 0);
  pts.forEach(([x, y]) => s.lineTo(x * scale, y * scale));
  [...pts].reverse().forEach(([x, y]) => s.lineTo(-x * scale, y * scale));
  return s;
}

export function createMusicRoom3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0c0607");
  scene.fog = new THREE.Fog("#0c0607", 7, 15);

  scene.add(new THREE.HemisphereLight("#a07a70", "#1c0c0a", 1.0));
  const chandelier = new THREE.PointLight("#ffcf8a", 12, 0, 1.6);
  chandelier.position.set(0, 2.8, 0);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  scene.add(chandelier);
  // 샹들리에 모양
  const chand = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.02, 8, 32), brass());
  ring.rotation.x = Math.PI / 2;
  chand.add(ring);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    chand.add(candle(Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4));
  }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), brass());
  chain.position.y = 0.25;
  chand.add(chain);
  chand.position.set(0, 2.7, 0);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#24100c"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 가운데 둥근 카펫
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.4, 48), mat("#2a3a5a", { roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.004;
  rug.receiveShadow = true;
  const rugEdge = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.4, 48), mat("#c99a48", { roughness: 1 }));
  rugEdge.rotation.x = -Math.PI / 2;
  rugEdge.position.y = 0.005;
  scene.add(rug, rugEdge);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") {
      g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
      g.add(wainscot(-HALF, HALF));
    }
    g.add(box(HALF * 2, 0.12, 0.08, wood(), 0, HEIGHT - 0.06, 0.04));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 피아노 ── */
  const north = walls.north;
  // 둥근 달 창
  const windowG = hotspot(new THREE.Group(), "window");
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.45, -0.7);
  archShape.lineTo(0.45, -0.7);
  archShape.lineTo(0.45, 0.25);
  archShape.absarc(0, 0.25, 0.45, 0, Math.PI, false);
  archShape.lineTo(-0.45, -0.7);
  const sky = new THREE.Mesh(new THREE.ShapeGeometry(archShape), new THREE.MeshBasicMaterial({ color: "#16264a" }));
  sky.position.z = 0.01;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ color: "#f8f0c8" }));
  moon.position.set(0.1, 0.32, 0.02);
  const frame = new THREE.Mesh(new THREE.ShapeGeometry(archShape), wood());
  frame.scale.set(1.12, 1.08, 1);
  windowG.add(frame, sky, moon);
  windowG.add(box(0.04, 1.4, 0.04, wood(), 0, -0.05, 0.03), box(0.9, 0.04, 0.04, wood(), 0, 0.05, 0.03));
  windowG.position.set(-2.2, 1.95, 0.01);
  north.add(windowG);
  const moonLight = new THREE.SpotLight("#9fb4ff", 6, 7, 0.5, 0.6, 1.2);
  moonLight.position.set(-2.2, 2.2, 0.3);
  moonLight.target.position.set(-1.2, 0, 2.5);
  north.add(moonLight, moonLight.target);

  const piano = hotspot(new THREE.Group(), "piano");
  const PW = 1.6;
  piano.add(box(PW, 1.25, 0.6, ebony(), 0, 0.68, 0.3)); // 몸통
  piano.add(box(PW + 0.06, 0.06, 0.72, ebony(), 0, 0.03, 0.36)); // 받침
  piano.add(box(PW, 0.1, 0.32, ebony(), 0, 0.72, 0.76)); // 건반 받침
  // 건반
  const whites = 28;
  for (let i = 0; i < whites; i++) {
    const k = box(PW / whites - 0.004, 0.025, 0.24, mat("#f6f1e4", { roughness: 0.3 }), -PW / 2 + (i + 0.5) * (PW / whites), 0.785, 0.78);
    k.castShadow = false;
    piano.add(k);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < whites - 1) {
      const b = box(PW / whites * 0.55, 0.03, 0.14, ebony(), -PW / 2 + (i + 1) * (PW / whites), 0.81, 0.73);
      b.castShadow = false;
      piano.add(b);
    }
  }
  piano.add(box(PW, 0.12, 0.04, ebony(), 0, 0.86, 0.62)); // 건반 뚜껑 뒤판
  // 악보대와 악보
  piano.add(box(0.7, 0.32, 0.02, ebony(), 0, 1.12, 0.62));
  const sheetTex = canvasTexture(256, 128, (g) => {
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = "#555";
    for (let r = 0; r < 2; r++) for (let l = 0; l < 5; l++) {
      g.beginPath();
      g.moveTo(12, 24 + r * 56 + l * 7);
      g.lineTo(244, 24 + r * 56 + l * 7);
      g.stroke();
    }
    g.fillStyle = "#8a2a2a";
    g.font = "bold 16px sans-serif";
    g.textAlign = "center";
    g.fillText("??? ? ? ?", 128, 70);
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), mat("#ffffff", { map: sheetTex }));
  sheet.position.set(0, 1.14, 0.635);
  sheet.rotation.x = -0.12;
  piano.add(sheet);
  // 윗뚜껑: 뒤쪽 경첩으로 열린다
  const lid = new THREE.Group();
  lid.position.set(0, 1.31, 0.02);
  lid.add(box(PW + 0.04, 0.04, 0.62, ebony(), 0, 0.02, 0.31));
  piano.add(lid);
  // 뚜껑 안 음표 열쇠
  const noteKey = new THREE.Group();
  const keyHead = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }));
  const keyShaft = box(0.012, 0.16, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0, -0.12, 0);
  const flag = box(0.06, 0.014, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0.03, -0.19, 0);
  noteKey.add(keyHead, keyShaft, flag);
  noteKey.position.set(0, 1.42, 0.3);
  const keyGlow = new THREE.PointLight("#ffe7a0", 0, 1.2, 1.5);
  keyGlow.position.set(0, 1.6, 0.4);
  piano.add(noteKey, keyGlow);
  piano.add(hitBox(PW + 0.1, 1.5, 1.0, 0, 0.75, 0.5));
  piano.position.set(0.2, 0, 0);
  north.add(piano);

  const bench = hotspot(new THREE.Group(), "bench");
  bench.add(box(0.9, 0.08, 0.36, mat("#3a1a10"), 0, 0.5, 0));
  bench.add(box(0.86, 0.04, 0.32, mat("#6a2a2a", { roughness: 1 }), 0, 0.56, 0));
  [[-0.4, -0.14], [0.4, -0.14], [-0.4, 0.14], [0.4, 0.14]].forEach(([x, z]) => bench.add(box(0.05, 0.48, 0.05, darkWood(), x, 0.24, z)));
  bench.position.set(0.2, 0, 1.3);
  north.add(bench);

  const candelabra = hotspot(new THREE.Group(), "candelabra");
  const cPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.5, 10), brass());
  cPole.position.y = 0.75;
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.05, 16), brass());
  cBase.position.y = 0.025;
  const arms = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 20, Math.PI), brass());
  arms.position.y = 1.5;
  arms.rotation.z = Math.PI;
  candelabra.add(cPole, cBase, arms, candle(-0.16, 1.5, 0), candle(0, 1.5, 0), candle(0.16, 1.5, 0));
  const candleLight = new THREE.PointLight("#ffb860", 1.6, 3.5, 1.5);
  candleLight.position.set(0, 1.8, 0.1);
  candelabra.add(candleLight);
  candelabra.position.set(1.9, 0, 0.45);
  north.add(candelabra);

  /* ── 동쪽: 오르골·축음기 ── */
  const east = walls.east;
  const gram = hotspot(new THREE.Group(), "gramophone");
  gram.add(box(0.7, 0.8, 0.55, wood(), 0, 0.4, 0.3));
  gram.add(box(0.6, 0.12, 0.45, mat("#6b3f28"), 0, 0.86, 0.3));
  const record = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 32), mat("#111", { roughness: 0.3 }));
  record.position.set(0, 0.925, 0.3);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 20), mat("#8a2a2a"));
  label.position.copy(record.position);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 24, 1, true), mat("#c99a48", { metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
  horn.position.set(0.15, 1.3, 0.25);
  horn.rotation.set(0.3, 0, 0.9);
  gram.add(record, label, horn);
  gram.position.set(-1.8, 0, 0);
  east.add(gram);

  // 오르골 받침 장
  east.add(box(1.1, 0.9, 0.5, wood(), 0.6, 0.45, 0.28));
  const musicBox = hotspot(new THREE.Group(), "musicBox");
  const BW = 0.44, BD = 0.3;
  const boxWood = mat("#8a4b2a", { roughness: 0.5 });
  musicBox.add(box(BW, 0.02, BD, boxWood, 0, 0.01, 0));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, -BD / 2 + 0.01));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, BD / 2 - 0.01));
  musicBox.add(box(0.02, 0.16, BD, boxWood, -BW / 2 + 0.01, 0.08, 0));
  musicBox.add(box(0.02, 0.16, BD, boxWood, BW / 2 - 0.01, 0.08, 0));
  // 핀이 박힌 원통 + 빗살
  const cylinder = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 20), brass());
  drum.rotation.z = Math.PI / 2;
  cylinder.add(drum);
  MELODY.forEach((n, i) => {
    const row = KEYS.findIndex((k) => k.id === n);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), mat("#fff"));
    const a = i * 0.9;
    pin.position.set(-0.13 + row * 0.04, Math.cos(a) * 0.048, Math.sin(a) * 0.048);
    cylinder.add(pin);
  });
  cylinder.position.set(0, 0.08, -0.04);
  musicBox.add(cylinder);
  for (let i = 0; i < 7; i++) musicBox.add(box(0.03, 0.006, 0.09, mat("#d0d4d8", { metalness: 0.9, roughness: 0.2 }), -0.12 + i * 0.04, 0.09, 0.06));
  // 뚜껑 (뒤 경첩)
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.16, -BD / 2);
  boxLid.add(box(BW + 0.02, 0.03, BD + 0.02, mat("#a35d34", { roughness: 0.45 }), 0, 0.015, BD / 2));
  const lidInner = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.04, BD - 0.04), mat("#7a1f2a", { roughness: 1 }));
  lidInner.rotation.x = Math.PI / 2;
  lidInner.position.set(0, -0.001, BD / 2);
  boxLid.add(lidInner);
  musicBox.add(boxLid);
  // 돌리는 손잡이 (감은 뒤에만)
  const crank = new THREE.Group();
  crank.add(box(0.08, 0.012, 0.012, brass(), 0.04, 0, 0));
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8), brass());
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0.08, 0, 0.02);
  crank.add(knob);
  crank.position.set(BW / 2 + 0.01, 0.08, 0);
  musicBox.add(crank);
  musicBox.add(hitBox(BW + 0.1, 0.4, BD + 0.1, 0, 0.15, 0));
  musicBox.position.set(0.6, 0.9, 0.3);
  east.add(musicBox);
  const boxLight = new THREE.PointLight("#ffd9a0", 1.5, 2.2, 1.5);
  boxLight.position.set(0.6, 1.8, 0.9);
  east.add(boxLight);
  // 떠오르는 음표
  const notes = Array.from({ length: 5 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false }));
    sp.scale.set(0.12, 0.12, 1);
    sp.userData.noPick = true;
    sp.userData.phase = i / 5;
    sp.visible = false;
    musicBox.add(sp);
    return sp;
  });

  const frameG = hotspot(new THREE.Group(), "frame");
  frameG.add(box(0.8, 1.0, 0.04, mat("#6b4a14"), 0, 0, 0.02));
  const portrait = canvasTexture(160, 200, (g) => {
    g.fillStyle = "#d9c9a3";
    g.fillRect(0, 0, 160, 200);
    g.fillStyle = "#7a5a3a";
    g.beginPath();
    g.arc(80, 60, 22, 0, Math.PI * 2);
    g.fill();
    g.fillRect(55, 85, 50, 70);
    g.fillStyle = "#a35d34";
    g.beginPath();
    g.ellipse(110, 150, 22, 40, -0.2, 0, Math.PI * 2);
    g.fill();
  });
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.88), mat("#ffffff", { map: portrait }));
  canvasMesh.position.z = 0.045;
  frameG.add(canvasMesh);
  frameG.position.set(0.6, 2.05, 0);
  east.add(frameG);

  /* ── 서쪽: 첼로 케이스·메트로놈 ── */
  const west = walls.west;
  const cello = hotspot(new THREE.Group(), "cello");
  const caseBack = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.18, bevelEnabled: false }), mat("#2c3a2a", { roughness: 0.6 }));
  cello.add(caseBack);
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(celloShape(0.9)), mat("#5a1f2a", { roughness: 1 }));
  inner.position.set(0, 0.08, 0.185);
  cello.add(inner);
  // 뚜껑: 왼쪽 경첩
  const caseLid = new THREE.Group();
  caseLid.position.set(-0.4, 0, 0.18);
  const lidMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.04, bevelEnabled: false }), mat("#34452f", { roughness: 0.55 }));
  lidMesh.position.x = 0.4;
  const latch = box(0.14, 0.09, 0.02, brass(), 0.4, 0.85, 0.05);
  const latchTex = canvasTexture(128, 64, (g) => {
    g.fillStyle = "#b8893a";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#1e0f0b";
    g.font = "40px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♩♪♫", 64, 34);
  });
  const latchFace = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), mat("#ffffff", { map: latchTex }));
  latchFace.position.set(0.4, 0.85, 0.062);
  caseLid.add(lidMesh, latch, latchFace);
  cello.add(caseLid);
  const crankItem = new THREE.Group();
  crankItem.add(box(0.12, 0.018, 0.018, brass(), 0, 0, 0));
  const ck = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 14), brass());
  ck.position.x = 0.08;
  crankItem.add(ck);
  crankItem.position.set(0, 0.7, 0.2);
  const caseGlow = new THREE.PointLight("#ffd27a", 0, 1.5, 1.5);
  caseGlow.position.set(0, 0.9, 0.6);
  cello.add(crankItem, caseGlow);
  cello.add(hitBox(0.9, 1.85, 0.4, 0, 0.9, 0.15));
  cello.rotation.x = -0.12; // 벽에 기대 있다
  cello.position.set(0.9, 0, 0.28);
  west.add(cello);

  const metronome = hotspot(new THREE.Group(), "metronome");
  metronome.add(box(0.6, 0.85, 0.45, wood(), 0, 0.425, 0.28));
  const pyramid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.13, 0.38, 4), mat("#7a3f25", { roughness: 0.5 }));
  pyramid.rotation.y = Math.PI / 4;
  pyramid.position.set(0, 1.04, 0.28);
  const arm = new THREE.Group();
  arm.position.set(0, 0.9, 0.38);
  arm.add(box(0.01, 0.3, 0.01, brass(), 0, 0.15, 0));
  arm.add(box(0.04, 0.03, 0.02, brass(), 0, 0.2, 0));
  metronome.add(pyramid, arm);
  metronome.add(hitBox(0.3, 0.45, 0.3, 0, 1.05, 0.32));
  metronome.position.set(-1.4, 0, 0);
  west.add(metronome);

  const violin = hotspot(new THREE.Group(), "violin");
  const vBody = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(0.3), { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 }), mat("#a35d34", { roughness: 0.35 }));
  violin.add(vBody);
  violin.rotation.z = 0.5;
  violin.position.set(-0.4, 1.6, 0.02);
  west.add(violin);
  const westFill = new THREE.PointLight("#ffcf8a", 2, 4, 1.5);
  westFill.position.set(0, 2.2, 1.6);
  west.add(westFill);

  /* ── 남쪽: 문 ── */
  const south = walls.south;
  const DW = 1.1, DH = 2.3;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  south.add(wainscot(-HALF, -DW / 2 - 0.12), wainscot(DW / 2 + 0.12, HALF));
  // 문 너머: 위로 오르는 계단
  const beyond = new THREE.Group();
  for (let i = 0; i < 8; i++) beyond.add(box(DW, 0.18, 0.3, mat("#4a3020"), 0, 0.09 + i * 0.18, -0.3 - i * 0.3));
  const beyondLight = new THREE.PointLight("#ffe0a0", 0, 4, 1.5);
  beyondLight.position.set(0, 2, -1.5);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  south.add(box(0.12, DH + 0.1, 0.14, wood(), -DW / 2 - 0.06, (DH + 0.1) / 2, 0.04));
  south.add(box(0.12, DH + 0.1, 0.14, wood(), DW / 2 + 0.06, (DH + 0.1) / 2, 0.04));
  south.add(box(DW + 0.36, 0.14, 0.14, wood(), 0, DH + 0.07, 0.04));
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  doorHinge.add(box(DW, DH, 0.06, mat("#5a2f1c", { roughness: 0.6 }), DW / 2, DH / 2, 0));
  [[DH * 0.72, 0.7], [DH * 0.3, 0.9]].forEach(([y, h]) => doorHinge.add(box(DW - 0.3, h * 0.6, 0.02, mat("#4a2414"), DW / 2, y, 0.035)));
  const lockTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = "#b8893a";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#1e0f0b";
    g.font = "96px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♪", 64, 70);
  });
  const lockPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), mat("#ffffff", { map: lockTex, metalness: 0.4, roughness: 0.4 }));
  lockPlate.position.set(DW / 2, 1.55, 0.035);
  const knobD = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), brass());
  knobD.position.set(DW - 0.12, 1.05, 0.07);
  doorHinge.add(lockPlate, knobD);
  door.add(doorHinge);
  south.add(door);

  const posterTex = canvasTexture(300, 400, (g) => {
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 300, 400);
    g.strokeStyle = "#8a2a2a";
    g.lineWidth = 6;
    g.strokeRect(12, 12, 276, 376);
    g.fillStyle = "#4a1f24";
    g.textAlign = "center";
    g.font = "bold 30px serif";
    g.fillText("H의 연주회", 150, 70);
    g.font = "16px sans-serif";
    g.fillText("단 한 명의 관객을 위하여", 150, 100);
    PROGRAM.forEach((p, i) => {
      g.font = "48px serif";
      g.textAlign = "left";
      g.fillText(p.sym, 34, 175 + i * 75);
      g.font = "17px sans-serif";
      g.fillText(`${i + 1}부  ${p.title.split(" — ")[0]}`, 90, 165 + i * 75);
      g.font = "13px sans-serif";
      g.fillText(p.title.split(" — ")[1], 90, 186 + i * 75);
    });
  });
  const poster = hotspot(new THREE.Group(), "poster");
  poster.add(box(0.8, 1.06, 0.03, mat("#6b4a14"), 0, 0, 0.015));
  const posterFace = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.99), mat("#ffffff", { map: posterTex }));
  posterFace.position.z = 0.032;
  poster.add(posterFace);
  poster.position.set(-1.9, 1.7, 0);
  south.add(poster);

  const stand = hotspot(new THREE.Group(), "stand");
  const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 8), mat("#222", { metalness: 0.6 }));
  sPole.position.y = 0.55;
  stand.add(sPole);
  for (let i = 0; i < 3; i++) {
    const leg = box(0.012, 0.35, 0.012, mat("#222"), Math.cos(i * 2.1) * 0.12, 0.15, Math.sin(i * 2.1) * 0.12);
    leg.rotation.set(Math.sin(i * 2.1) * 0.6, 0, -Math.cos(i * 2.1) * 0.6);
    stand.add(leg);
  }
  const desk = box(0.5, 0.34, 0.015, mat("#2a2a2a", { metalness: 0.5 }), 0, 1.2, 0);
  desk.rotation.x = -0.35;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), mat("#efe3c6"));
  paper.position.set(0, 1.21, 0.012);
  paper.rotation.x = -0.35;
  stand.add(desk, paper);
  stand.position.set(1.7, 0, 0.8);
  south.add(stand);

  /* ── 상태 반영 ── */
  let wound = false;
  return {
    scene,
    walk: { half: HALF, solids: [piano, bench, candelabra, gram, musicBox, cello, metronome, stand] },
    closeups: {
      piano: { scene: "north", eye: v(0.2, 1.7, -1.4), look: v(0.2, 1.05, -3.2), hotspots: ["piano", "bench"] },
      musicBox: { scene: "east", eye: v(2.5, 1.45, 0.6), look: v(3.25, 1.0, 0.6), hotspots: ["musicBox", "gramophone"] },
      cello: { scene: "west", eye: v(-1.6, 1.25, -0.9), look: v(-3.3, 0.9, -0.9), hotspots: ["cello", "metronome", "violin"] },
      poster: { scene: "south", eye: v(1.9, 1.65, 1.8), look: v(1.9, 1.65, 3.5), hotspots: ["poster"] },
    },
    sync(s, animate) {
      const f = s.flags;
      animate(lid, { rotation: e(f.pianoOpen ? -1.2 : 0, 0, 0) });
      noteKey.visible = !!f.pianoOpen && !f.keyTaken;
      keyGlow.intensity = noteKey.visible ? 1.5 : 0;

      animate(caseLid, { rotation: e(0, f.caseOpen ? -2.5 : 0, 0) });
      crankItem.visible = !!f.caseOpen && !f.crankTaken;
      caseGlow.intensity = crankItem.visible ? 1.2 : 0;

      wound = !!f.boxWound;
      crank.visible = wound;
      animate(boxLid, { rotation: e(wound ? -1.9 : 0, 0, 0) });
      notes.forEach((n) => (n.visible = wound));

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.doorOpen ? 4 : 0;
    },
    tick(t) {
      candleLight.intensity = 1.6 + Math.sin(t * 9) * 0.15 + Math.sin(t * 23) * 0.1;
      chandelier.intensity = 12 + Math.sin(t * 2.1) * 0.3;
      arm.rotation.z = Math.sin(t * Math.PI) * 0.35;
      if (wound) {
        cylinder.rotation.x = t * 0.8;
        crank.rotation.x = t * 1.5;
        notes.forEach((n) => {
          const p = (t * 0.25 + n.userData.phase) % 1;
          n.position.set(Math.sin(p * 6 + n.userData.phase * 9) * 0.15, 0.25 + p * 0.7, 0);
          (n.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI);
        });
      }
      record.rotation.y = t * 0.5;
    },
  };
}
