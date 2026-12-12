import * as THREE from "three";
import type { GameState, View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import {
  CANDLE_COLORS,
  GLOWING,
  MOON_PHASES,
  OWL_TIME,
  PLANETS,
  RAINBOW_CODE,
  ROMAN_PLAQUE,
  SUNFLOWER_TAGS,
  constellationPoints,
  leverDown,
} from "./twins";

/**
 * 「쌍둥이 방 — 낮과 밤」 3D 버전.
 * 두 방을 x축으로 나란히 놓았다: 낮의 방 중심 (-3.6, 0, 0), 밤의 방 중심 (+3.6, 0, 0).
 * 가운데 벽(두께 0.2)에는 기어서 건너는 통로(z -2)와 큰 쌍둥이 문(z 0)이 뚫려 있다.
 * 방마다 부모 Group 을 중심에 두고, 그 안에서 wallGroup 으로 벽 물건을 붙인다.
 */

const HALF = 3.5;
const HEIGHT = 3.0;
const SUN_X = -3.6;
const MOON_X = 3.6;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/** 가운데 벽의 구멍 (벽 local x 기준. 낮의 동쪽 벽은 local x = world z, 밤의 서쪽 벽은 local x = -world z) */
const DOOR = { w: 1.3, h: 2.3 };
const HATCH = { w: 0.8, y0: 0.12, y1: 0.92 };
const HATCH_Z = -2.0;
const LEVER_Z = 1.8;

const brass = () => mat("#c99a48", { metalness: 0.8, roughness: 0.3 });
const silver = () => mat("#c9d0e0", { metalness: 0.85, roughness: 0.25 });
const oak = () => mat("#a8743a", { roughness: 0.6 });
const darkOak = () => mat("#6b4520", { roughness: 0.7 });
const plum = () => mat("#3a2a4a", { roughness: 0.6 });
const plumDark = () => mat("#2a1f3a", { roughness: 0.7 });
const glow = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

/* ───────────── 캔버스 그림 도우미 ───────────── */

function drawStar(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  g.closePath();
  g.fill();
}

function drawMoon(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, lit: "R" | "L", kind: "crescent" | "gibbous") {
  const light = "#f4ecc4";
  const dark = "#1b2240";
  g.save();
  if (lit === "L") {
    g.translate(2 * cx, 0);
    g.scale(-1, 1);
  }
  g.fillStyle = dark;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = light;
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  g.fillStyle = kind === "gibbous" ? light : dark;
  g.beginPath();
  g.ellipse(cx, cy, r * 0.5, r, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#8a93c8";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

function drawClock(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, h: number, m: number, mirror: boolean) {
  g.save();
  if (mirror) {
    g.translate(2 * cx, 0);
    g.scale(-1, 1);
  }
  g.fillStyle = "#fbf3dc";
  g.strokeStyle = "#6b4a14";
  g.lineWidth = r * 0.08;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#3a2a14";
  g.font = `${Math.round(r * 0.24)}px serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.fillText(String(i), cx + r * 0.76 * Math.cos(a), cy + r * 0.76 * Math.sin(a));
  }
  const ma = (m / 60) * Math.PI * 2 - Math.PI / 2;
  const ha = ((h % 12) / 12 + m / 720) * Math.PI * 2 - Math.PI / 2;
  g.strokeStyle = "#2a1d10";
  g.lineCap = "round";
  g.lineWidth = r * 0.08;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + r * 0.45 * Math.cos(ha), cy + r * 0.45 * Math.sin(ha));
  g.stroke();
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + r * 0.68 * Math.cos(ma), cy + r * 0.68 * Math.sin(ma));
  g.stroke();
  g.restore();
}

/** 박쥐 · 토끼 · 여우 그림자 (2D 장면과 같은 모양) */
function drawShadows(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  g.save();
  g.fillStyle = "rgba(5,7,15,0.78)";
  g.translate(x, y);
  g.scale(k, k);
  g.fill(new Path2D("M0 0 Q 15 -18 30 -6 Q 36 -14 40 -4 Q 44 -14 50 -6 Q 65 -18 80 0 Q 65 -4 58 6 Q 50 2 40 10 Q 30 2 22 6 Q 15 -4 0 0 Z"));
  g.translate(110, -10);
  const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0) => {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  };
  ell(20, 30, 20, 15);
  ell(38, 18, 10, 10);
  ell(36, -4, 4, 16);
  ell(44, -2, 4, 15, 0.25);
  ell(2, 32, 5, 5);
  g.translate(80, 4);
  g.fill(new Path2D("M0 20 L22 6 L28 -10 L34 4 L40 -10 L44 8 L58 14 L44 24 L20 30 Z"));
  g.fill(new Path2D("M20 28 Q 6 40 -18 30 Q -6 26 4 22 Z"));
  g.restore();
}

/* ───────────── 텍스처 ───────────── */

function tiled(draw: (g: CanvasRenderingContext2D) => void) {
  const t = canvasTexture(256, 256, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const sunPaper = tiled((g) => {
  g.fillStyle = "#f3d77a";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(224,169,58,0.5)";
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      const x = c * 64 + (r % 2) * 32 + 16;
      const y = r * 64 + 32;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 3, a, 0, Math.PI * 2);
        g.fill();
      }
    }
});

const moonPaper = tiled((g) => {
  g.fillStyle = "#1d2550";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) drawStar(g, (i * 97) % 256, (i * 57) % 256, i % 4 ? 3 : 6, `rgba(223,230,255,${0.25 + (i % 3) * 0.15})`);
});

const sunFloorTex = tiled((g) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = ["#d8a96a", "#cf9e5e", "#e0b476", "#c99556"][i % 4];
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(0, i * 32, 256, 2);
    g.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32);
  }
});
sunFloorTex.repeat.set(5, 5);

const moonFloorTex = tiled((g) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = ["#2a2e44", "#262a3e", "#30344c", "#23273a"][i % 4];
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(0, i * 32, 256, 2);
    g.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32);
  }
});
moonFloorTex.repeat.set(5, 5);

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

function picture(w: number, h: number, tex: THREE.Texture, frameColor: string, border = 0.06) {
  const g = new THREE.Group();
  g.add(box(w + border * 2, h + border * 2, 0.04, mat(frameColor, { roughness: 0.5 }), 0, 0, 0.02));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.9 }));
  face.position.z = 0.042;
  g.add(face);
  return g;
}

/* ───────────── 벽 ───────────── */

interface Hole {
  x: number;
  w: number;
  y0: number;
  y1: number;
}

/** 구멍 뚫린 벽 (구멍이 없으면 통짜). 무늬는 벽 좌표 기준으로 이어지게 UV 를 맞춘다 */
function holedWall(paper: THREE.Texture, holes: Hole[], dado: THREE.Material, rail: THREE.Material) {
  const g = new THREE.Group();
  const material = mat("#ffffff", { map: paper });
  const tile = 1.1;
  const plane = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return;
    const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cx) / tile, (pos.getY(i) + cy) / tile);
    const m = new THREE.Mesh(geo, material);
    m.position.set(cx, cy, 0);
    m.receiveShadow = true;
    g.add(m);
  };
  const segment = (x0: number, x1: number) => {
    plane(x0, x1, 0, HEIGHT);
    if (x1 - x0 < 0.05) return;
    g.add(box(x1 - x0, 0.9, 0.03, dado, (x0 + x1) / 2, 0.45, 0.015));
    g.add(box(x1 - x0, 0.05, 0.05, rail, (x0 + x1) / 2, 0.9, 0.025));
  };
  let cur = -HALF;
  for (const h of [...holes].sort((a, b) => a.x - b.x)) {
    const a = h.x - h.w / 2;
    const b = h.x + h.w / 2;
    segment(cur, a);
    plane(a, b, 0, h.y0);
    plane(a, b, h.y1, HEIGHT);
    cur = b;
  }
  segment(cur, HALF);
  g.add(box(HALF * 2, 0.1, 0.06, rail, 0, HEIGHT - 0.05, 0.03));
  return g;
}

/* ───────────── 물건 도우미 ───────────── */

function candle(color: string) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 10), mat("#f4f0e4"));
  stick.position.y = 0.1;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), glow(color));
  flame.scale.y = 1.9;
  flame.position.y = 0.245;
  flame.userData.noPick = true;
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), glow(color, 0.25));
  halo.position.y = 0.245;
  halo.userData.noPick = true;
  g.add(stick, flame, halo);
  return { g, flame, halo };
}

/** 벽에 붙은 레버. 받침에 원반을 끼워야 움직인다 */
function makeLever(side: "sun" | "moon") {
  const g = hotspot(new THREE.Group(), "lever", { side });
  const plateMat = side === "sun" ? mat("#5a4a3a", { roughness: 0.6 }) : mat("#2a2f4a", { roughness: 0.6 });
  g.add(box(0.36, 0.95, 0.04, plateMat, 0, 1.15, 0.02));
  g.add(box(0.07, 0.7, 0.02, mat("#111"), 0, 1.2, 0.045));
  // 원반 구멍
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 24), mat("#1a1410"));
  socket.rotation.x = Math.PI / 2;
  socket.position.set(0, 0.78, 0.05);
  const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 24), side === "sun" ? brass() : silver());
  disk.rotation.x = Math.PI / 2;
  disk.position.set(0, 0.78, 0.06);
  const symTex = labelTex(side === "sun" ? "☀" : "☾", 64, 64, side === "sun" ? "#c99a48" : "#c9d0e0", "#2a1f14", "44px serif");
  const sym = new THREE.Mesh(new THREE.CircleGeometry(0.08, 24), mat("#ffffff", { map: symTex }));
  sym.position.set(0, 0.78, 0.077);
  const diskG = new THREE.Group();
  diskG.add(disk, sym);
  g.add(socket, diskG);
  // 손잡이 (x축으로 돈다: 0.5 = 위, 2.5 = 아래)
  const arm = new THREE.Group();
  arm.position.set(0, 1.2, 0.06);
  arm.add(box(0.04, 0.42, 0.04, mat("#888", { metalness: 0.7, roughness: 0.3 }), 0, 0.21, 0));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), mat("#c0533a", { roughness: 0.4 }));
  knob.position.y = 0.44;
  arm.add(knob);
  arm.rotation.x = 0.5;
  g.add(arm);
  // 나무 조각
  const wedge = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 3), oak());
  wedge.rotation.z = Math.PI;
  wedge.position.set(0, 1.0, 0.1);
  g.add(wedge);
  g.add(hitBox(0.5, 1.1, 0.45, 0, 1.15, 0.2));
  return { g, arm, diskG, wedge };
}

/** 가운데 큰 문의 한쪽 문짝 (벽 local 좌표). 경첩은 왼쪽 끝 */
function makeDoorLeaf(side: "sun" | "moon") {
  const g = hotspot(new THREE.Group(), "midDoor", { side });
  const pivot = new THREE.Group();
  pivot.position.set(-DOOR.w / 2, 0, -0.04);
  const leafMat = side === "sun" ? mat("#e8c46a", { roughness: 0.5 }) : mat("#3a4478", { roughness: 0.5 });
  pivot.add(box(DOOR.w, DOOR.h, 0.04, leafMat, DOOR.w / 2, DOOR.h / 2, 0));
  const emblem = canvasTexture(256, 128, (c) => {
    c.fillStyle = side === "sun" ? "#e8c46a" : "#3a4478";
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = side === "sun" ? "#8a6a24" : "#9aa4d8";
    c.fillStyle = c.strokeStyle;
    c.lineWidth = 5;
    for (const [x, s] of [[78, "☀"], [178, "☾"]] as [number, string][]) {
      c.beginPath();
      c.arc(x, 64, 42, 0, Math.PI * 2);
      c.stroke();
      c.font = "54px serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(s, x, 68);
    }
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), mat("#ffffff", { map: emblem }));
  face.position.set(DOOR.w / 2, 1.85, 0.021);
  pivot.add(face);
  pivot.add(box(0.02, DOOR.h - 0.1, 0.01, mat(side === "sun" ? "#8a6a24" : "#1a1f3a"), DOOR.w / 2, DOOR.h / 2, 0.022));
  g.add(pivot);
  // 문이 열린 뒤에도 문틀 안을 눌러 건너갈 수 있게
  g.add(hitBox(DOOR.w, DOOR.h, 0.02, 0, DOOR.h / 2, 0.0));
  return { g, pivot };
}

export function createTwins3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0b0d18");
  scene.fog = new THREE.Fog("#0b0d18", 9, 20);
  scene.add(new THREE.HemisphereLight("#fff4dc", "#30304a", 0.75));

  const sunRoom = new THREE.Group();
  sunRoom.position.x = SUN_X;
  const moonRoom = new THREE.Group();
  moonRoom.position.x = MOON_X;
  scene.add(sunRoom, moonRoom);

  // 조명: 낮은 따뜻하고 밝게, 밤은 푸르고 어둡게
  const sunLight = new THREE.PointLight("#fff0c8", 16, 7.5, 1.2);
  sunLight.position.set(0, 2.75, 0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.002;
  sunRoom.add(sunLight);
  const moonLight = new THREE.PointLight("#8fa4ff", 6, 7.5, 1.4);
  moonLight.position.set(0, 2.75, 0);
  moonRoom.add(moonLight);

  // 바닥·천장
  for (const [room, tex, ceil] of [[sunRoom, sunFloorTex, "#fbf3dc"], [moonRoom, moonFloorTex, "#141a38"]] as [THREE.Group, THREE.Texture, string][]) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: tex, roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat(ceil));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = HEIGHT;
    room.add(floor, ceiling);
  }
  // 문턱 (두 방 사이 벽 두께만큼)
  scene.add(box(0.2, 0.02, DOOR.w, mat("#8a6a34"), 0, 0.01, 0));
  scene.add(box(0.2, 0.02, HATCH.w, mat("#8a6a34"), 0, HATCH.y0 - 0.01, HATCH_Z));
  // 둥근 러그
  const sunRug = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), mat("#e8893a", { roughness: 1 }));
  sunRug.rotation.x = -Math.PI / 2;
  sunRug.position.y = 0.004;
  sunRoom.add(sunRug);
  const moonRug = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), mat("#2c3672", { roughness: 1 }));
  moonRug.rotation.x = -Math.PI / 2;
  moonRug.position.y = 0.004;
  moonRoom.add(moonRug);

  /* ── 벽 ── */
  const sunDado = mat("#fbf3dc", { roughness: 0.7 });
  const sunRail = mat("#d9b55a", { roughness: 0.5 });
  const moonDado = mat("#151b3a", { roughness: 0.7 });
  const moonRail = mat("#8a93c8", { roughness: 0.5 });
  const midHolesSun: Hole[] = [
    { x: HATCH_Z, w: HATCH.w, y0: HATCH.y0, y1: HATCH.y1 },
    { x: 0, w: DOOR.w, y0: 0, y1: DOOR.h },
  ];
  const midHolesMoon: Hole[] = midHolesSun.map((h) => ({ ...h, x: -h.x }));
  const EXIT = { x: 0.2, w: 1.2, h: 2.4 };

  const sunWalls = {} as Record<WallName, THREE.Group>;
  const moonWalls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const sg = wallGroup(name, HALF);
    const sunHoles = name === "east" ? midHolesSun : name === "north" ? [{ x: EXIT.x, w: EXIT.w, y0: 0, y1: EXIT.h }] : [];
    sg.add(holedWall(sunPaper, sunHoles, sunDado, sunRail));
    sunRoom.add(sg);
    sunWalls[name] = sg;
    const mg = wallGroup(name, HALF);
    mg.add(holedWall(moonPaper, name === "west" ? midHolesMoon : [], moonDado, moonRail));
    moonRoom.add(mg);
    moonWalls[name] = mg;
  }

  /* ── 가운데 벽: 문틀 두께, 통로, 큰 문, 레버 ── */
  const jamb = mat("#8a6a34", { roughness: 0.6 });
  // 벽 사이 틈(world x -0.1 ~ 0.1)을 막는 문틀 (월드 좌표)
  scene.add(box(0.2, DOOR.h, 0.05, jamb, 0, DOOR.h / 2, -DOOR.w / 2 - 0.025));
  scene.add(box(0.2, DOOR.h, 0.05, jamb, 0, DOOR.h / 2, DOOR.w / 2 + 0.025));
  scene.add(box(0.2, 0.05, DOOR.w + 0.1, jamb, 0, DOOR.h + 0.025, 0));
  scene.add(box(0.2, HATCH.y1 - HATCH.y0, 0.05, jamb, 0, (HATCH.y0 + HATCH.y1) / 2, HATCH_Z - HATCH.w / 2 - 0.025));
  scene.add(box(0.2, HATCH.y1 - HATCH.y0, 0.05, jamb, 0, (HATCH.y0 + HATCH.y1) / 2, HATCH_Z + HATCH.w / 2 + 0.025));
  scene.add(box(0.2, 0.05, HATCH.w + 0.1, jamb, 0, HATCH.y1 + 0.025, HATCH_Z));

  const sunEast = sunWalls.east;
  const moonWest = moonWalls.west;
  // 통로 테두리 + 누르는 영역 (각자 자기 방 쪽)
  for (const [wall, x, side, frameMat] of [
    [sunEast, HATCH_Z, "sun", mat("#5a3a14")],
    [moonWest, -HATCH_Z, "moon", mat("#2a2f4a")],
  ] as [THREE.Group, number, "sun" | "moon", THREE.Material][]) {
    const h = hotspot(new THREE.Group(), "hatch", { side });
    h.add(box(HATCH.w + 0.16, 0.08, 0.05, frameMat, 0, HATCH.y1 + 0.04, 0.025));
    h.add(box(HATCH.w + 0.16, 0.06, 0.05, frameMat, 0, HATCH.y0 - 0.03, 0.025));
    h.add(box(0.08, HATCH.y1 - HATCH.y0, 0.05, frameMat, -HATCH.w / 2 - 0.04, (HATCH.y0 + HATCH.y1) / 2, 0.025));
    h.add(box(0.08, HATCH.y1 - HATCH.y0, 0.05, frameMat, HATCH.w / 2 + 0.04, (HATCH.y0 + HATCH.y1) / 2, 0.025));
    h.add(hitBox(HATCH.w, HATCH.y1 - HATCH.y0, 0.04, 0, (HATCH.y0 + HATCH.y1) / 2, 0));
    h.position.x = x;
    wall.add(h);
  }
  const sunLeaf = makeDoorLeaf("sun");
  sunEast.add(sunLeaf.g);
  const moonLeaf = makeDoorLeaf("moon");
  moonWest.add(moonLeaf.g);

  const sunLever = makeLever("sun");
  sunLever.g.position.x = LEVER_Z; // 낮의 동쪽 벽: local x = world z
  sunEast.add(sunLever.g);
  const moonLever = makeLever("moon");
  moonLever.g.position.x = -LEVER_Z; // 밤의 서쪽 벽: local x = -world z
  moonWest.add(moonLever.g);

  const photoTex = (flip: boolean) =>
    canvasTexture(200, 150, (g) => {
      g.save();
      if (flip) {
        g.translate(200, 0);
        g.scale(-1, 1);
      }
      g.fillStyle = "#e8dcc0";
      g.fillRect(0, 0, 200, 150);
      g.fillStyle = "#8a6a34";
      g.fillRect(94, 10, 12, 130);
      for (const [x, c] of [[50, "#f6c21a"], [150, "#3a4478"]] as [number, string][]) {
        g.fillStyle = "#a0785a";
        g.beginPath();
        g.arc(x, 50, 18, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = c;
        g.fillRect(x - 18, 72, 36, 60);
      }
      g.restore();
    });
  const sunPhoto = hotspot(picture(0.5, 0.38, photoTex(false), "#8a6a34"), "sunPhoto");
  sunPhoto.position.set(HATCH_Z, 1.75, 0);
  sunEast.add(sunPhoto);
  const moonPhoto = hotspot(picture(0.5, 0.38, photoTex(true), "#3a4478"), "moonPhoto");
  moonPhoto.position.set(-HATCH_Z, 1.75, 0);
  moonWest.add(moonPhoto);

  /* ══════════════ 낮의 방 ══════════════ */

  /* ── 낮 · 북쪽: 책상, 해 램프, 쌍둥이 문, 해바라기 ── */
  const sunNorth = sunWalls.north;
  const desk = hotspot(new THREE.Group(), "desk");
  desk.add(box(1.3, 0.05, 0.6, oak(), 0, 0.78, 0.32));
  for (const [x, z] of [[-0.6, 0.06], [0.6, 0.06], [-0.6, 0.58], [0.6, 0.58]]) desk.add(box(0.05, 0.76, 0.05, darkOak(), x, 0.38, z));
  const drawer = new THREE.Group();
  drawer.add(box(0.56, 0.12, 0.5, darkOak(), 0, 0.68, 0.33));
  drawer.add(box(0.6, 0.14, 0.03, oak(), 0, 0.68, 0.6));
  const compassTex = canvasTexture(64, 64, (g) => {
    g.fillStyle = "#e8d6a8";
    g.beginPath();
    g.arc(32, 32, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c0533a";
    g.beginPath();
    g.moveTo(32, 6);
    g.lineTo(40, 32);
    g.lineTo(32, 58);
    g.lineTo(24, 32);
    g.fill();
  });
  const compass = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), mat("#ffffff", { map: compassTex }));
  compass.position.set(0, 0.68, 0.617);
  drawer.add(compass);
  desk.add(drawer);
  desk.add(box(0.22, 0.01, 0.3, mat("#efe3c6"), -0.35, 0.81, 0.3));
  desk.add(hitBox(1.35, 0.85, 0.7, 0, 0.42, 0.33));
  desk.position.set(-1.9, 0, 0);
  sunNorth.add(desk);

  const sunLamp = hotspot(new THREE.Group(), "sunLamp");
  const sunDiscOff = new THREE.Mesh(new THREE.CircleGeometry(0.11, 28), mat("#c9b27a", { roughness: 0.5 }));
  const sunDiscOn = new THREE.Mesh(new THREE.CircleGeometry(0.115, 28), glow("#ffe680"));
  sunDiscOff.position.z = 0.06;
  sunDiscOn.position.z = 0.062;
  sunLamp.add(sunDiscOff, sunDiscOn);
  const rays: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = box(0.03, 0.08, 0.02, brass(), Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.055);
    r.rotation.z = a - Math.PI / 2;
    rays.push(r);
    sunLamp.add(r);
  }
  sunLamp.add(box(0.03, 0.2, 0.04, brass(), 0, -0.2, 0.03));
  const dialTex = labelTex("A B C D", 128, 48, "#6b4a14", "#f3e3b0", "bold 24px monospace");
  const dialBox = box(0.2, 0.08, 0.06, mat("#ffffff", { map: dialTex }), 0, -0.34, 0.04);
  sunLamp.add(dialBox);
  const sunLampLight = new THREE.PointLight("#ffd27a", 0, 3, 1.5);
  sunLampLight.position.set(0, 0, 0.3);
  sunLamp.add(sunLampLight);
  sunLamp.add(hitBox(0.45, 0.7, 0.15, 0, -0.1, 0.06));
  sunLamp.position.set(-1.05, 1.75, 0);
  sunNorth.add(sunLamp);

  // 쌍둥이 탈출문
  const exitDoor = hotspot(new THREE.Group(), "exitDoor");
  exitDoor.add(box(0.1, EXIT.h + 0.1, 0.12, darkOak(), -EXIT.w / 2 - 0.05, (EXIT.h + 0.1) / 2, 0.04));
  exitDoor.add(box(0.1, EXIT.h + 0.1, 0.12, darkOak(), EXIT.w / 2 + 0.05, (EXIT.h + 0.1) / 2, 0.04));
  exitDoor.add(box(EXIT.w + 0.3, 0.12, 0.12, darkOak(), 0, EXIT.h + 0.06, 0.04));
  const exitPivot = new THREE.Group();
  exitPivot.position.set(-EXIT.w / 2, 0, 0.02);
  exitPivot.add(box(EXIT.w, EXIT.h, 0.05, mat("#c9a26a", { roughness: 0.55 }), EXIT.w / 2, EXIT.h / 2, 0));
  exitPivot.add(box(0.03, EXIT.h - 0.2, 0.01, darkOak(), EXIT.w / 2, EXIT.h / 2, 0.03));
  for (const x of [0.3, 0.9]) exitPivot.add(box(0.4, 1.2, 0.01, mat("#b8915a"), x, 0.9, 0.03));
  exitDoor.add(exitPivot);
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(EXIT.w, EXIT.h), glow("#fff2c0"));
  beyond.position.set(0, EXIT.h / 2, -0.3);
  beyond.userData.noPick = true;
  exitDoor.add(beyond);
  const emblemOff = (sym: string, bg: string) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 28), mat("#ffffff", { map: labelTex(sym, 64, 64, bg, "#2a1f14", "44px serif") }));
    return m;
  };
  const sunEmblem = emblemOff("☀", "#6a5a3a");
  sunEmblem.position.set(-0.3, 2.72, 0.06);
  const moonEmblem = emblemOff("☾", "#3a3f5a");
  moonEmblem.position.set(0.3, 2.72, 0.06);
  const sunEmblemOn = new THREE.Mesh(new THREE.CircleGeometry(0.135, 28), new THREE.MeshBasicMaterial({ map: labelTex("☀", 64, 64, "#ffd23a", "#6a3a00", "44px serif") }));
  sunEmblemOn.position.set(-0.3, 2.72, 0.065);
  const moonEmblemOn = new THREE.Mesh(new THREE.CircleGeometry(0.135, 28), new THREE.MeshBasicMaterial({ map: labelTex("☾", 64, 64, "#cfe0ff", "#1d2550", "44px serif") }));
  moonEmblemOn.position.set(0.3, 2.72, 0.065);
  exitDoor.add(sunEmblem, moonEmblem, sunEmblemOn, moonEmblemOn);
  const exitLight = new THREE.PointLight("#fff2c0", 0, 5, 1.2);
  exitLight.position.set(0, 1.4, 0.6);
  exitDoor.add(exitLight);
  exitDoor.position.x = EXIT.x;
  sunNorth.add(exitDoor);

  // 해바라기 화분
  const sunflowers = hotspot(new THREE.Group(), "sunflowers");
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 20), mat("#c0533a", { roughness: 0.7 }));
  pot.position.y = 0.25;
  sunflowers.add(pot);
  const petalTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = "#f6c21a";
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      g.beginPath();
      g.ellipse(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38, 22, 10, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#6a3a14";
    g.beginPath();
    g.arc(64, 64, 28, 0, Math.PI * 2);
    g.fill();
  });
  SUNFLOWER_TAGS.forEach((t, i) => {
    const x = -0.22 + i * 0.22;
    const y = 1.25 + (i % 2) * 0.18;
    const stem = box(0.025, y - 0.45, 0.025, mat("#3f7a2a"), x, (y + 0.45) / 2, 0);
    const head = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), mat("#ffffff", { map: petalTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
    head.position.set(x, y, 0.03);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat("#4f9a3a"));
    leaf.scale.set(1.6, 0.4, 0.8);
    leaf.position.set(x + 0.06, y - 0.4, 0);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.08), mat("#ffffff", { map: labelTex(String(t.n), 64, 56, "#fbf3dc", "#3a2a14", "bold 38px sans-serif") }));
    tag.position.set(x, y - 0.24, 0.03);
    sunflowers.add(stem, head, leaf, tag);
  });
  sunflowers.add(hitBox(0.8, 1.7, 0.6, 0, 0.85, 0));
  sunflowers.position.set(2.0, 0, 0.45);
  sunNorth.add(sunflowers);

  /* ── 낮 · 남쪽: 거울 속 부엉이 그림, 흔들의자, 해시계, 책장 ── */
  const sunSouth = sunWalls.south;
  const owlPaintTex = canvasTexture(320, 300, (g) => {
    g.fillStyle = "#2a3060";
    g.fillRect(0, 0, 320, 300);
    g.fillStyle = "#8a6a4a";
    g.beginPath();
    g.ellipse(85, 190, 48, 64, 0, 0, Math.PI * 2);
    g.fill();
    for (const x of [65, 105]) {
      g.fillStyle = "#fbf3dc";
      g.beginPath();
      g.arc(x, 160, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#111";
      g.beginPath();
      g.arc(x, 160, 6, 0, Math.PI * 2);
      g.fill();
    }
    drawClock(g, 220, 110, 72, OWL_TIME.h, OWL_TIME.m, true);
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(0, 262, 320, 38);
    g.fillStyle = "#efe3c6";
    g.font = "20px sans-serif";
    g.textAlign = "center";
    g.fillText("거울 속 부엉이", 160, 288);
  });
  const owlPainting = hotspot(picture(0.8, 0.75, owlPaintTex, "#8a6a34"), "owlPainting");
  owlPainting.position.set(-2.0, 1.75, 0);
  sunSouth.add(owlPainting);

  const rockingChair = hotspot(new THREE.Group(), "rockingChair");
  const rocker = new THREE.Group();
  for (const x of [-0.25, 0.25]) {
    const runner = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.02, 6, 20, 0.9), darkOak());
    runner.rotation.set(0, Math.PI / 2, Math.PI / 2 + Math.PI - 0.45);
    runner.position.set(x, 0.92, 0);
    rocker.add(runner);
  }
  rocker.add(box(0.56, 0.05, 0.5, oak(), 0, 0.45, 0));
  for (const [x, z] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) rocker.add(box(0.04, 0.4, 0.04, darkOak(), x, 0.25, z));
  const back = box(0.56, 0.7, 0.04, oak(), 0, 0.82, -0.24);
  back.rotation.x = -0.15;
  rocker.add(back, box(0.4, 0.3, 0.1, mat("#f3e3b0", { roughness: 1 }), 0, 0.55, -0.12));
  rocker.rotation.y = Math.PI;
  rockingChair.add(rocker);
  rockingChair.position.set(-2.0, 0, 0.7);
  sunSouth.add(rockingChair);

  // 해시계 (돌 받침 + 기울어진 판)
  const sundial = hotspot(new THREE.Group(), "sundial");
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.9, 16), mat("#d8cdb4", { roughness: 0.9 }));
  pedestal.position.y = 0.45;
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.08, 20), mat("#b8ad94", { roughness: 0.9 }));
  pedBase.position.y = 0.04;
  sundial.add(pedestal, pedBase);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), mat("#3a3020"));
  hole.position.y = 0.91;
  sundial.add(hole);
  const dialFaceTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#e8dfc8";
    g.beginPath();
    g.arc(128, 128, 126, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#7a6a4a";
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = "#5a4a2a";
    g.font = "22px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const roman = ["Ⅻ", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ"];
    roman.forEach((r, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(r, 128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    });
    g.fillStyle = "rgba(90,74,42,0.35)";
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(40, 170);
    g.lineTo(46, 182);
    g.fill();
  });
  const dialPlate = new THREE.Group();
  const plateTop = new THREE.Mesh(new THREE.CircleGeometry(0.34, 36), mat("#ffffff", { map: dialFaceTex, roughness: 0.8 }));
  plateTop.rotation.x = -Math.PI / 2;
  plateTop.position.y = 0.026;
  dialPlate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 36), mat("#d8cdb4", { roughness: 0.9 })), plateTop);
  const gnomonShape = new THREE.Shape();
  gnomonShape.moveTo(0, 0);
  gnomonShape.lineTo(0.22, 0);
  gnomonShape.lineTo(0, 0.18);
  gnomonShape.lineTo(0, 0);
  const gnomon = new THREE.Mesh(new THREE.ExtrudeGeometry(gnomonShape, { depth: 0.012, bevelEnabled: false }), brass());
  gnomon.rotation.y = Math.PI / 2;
  gnomon.position.set(-0.006, 0.025, 0.11);
  dialPlate.add(gnomon);
  dialPlate.rotation.x = 0.25; // 방 쪽으로 기울여 숫자가 보이게
  sundial.add(dialPlate);
  sundial.add(hitBox(0.75, 1.1, 0.75, 0, 0.55, 0));
  sundial.position.set(0, 0, 1.2);
  sunSouth.add(sundial);
  const PLATE_CLOSED = { p: v(0, 0.95, 0), r: e(0.25, 0, 0) };
  const PLATE_OPEN = { p: v(0.42, 0.92, 0.1), r: e(0.25, 0, 0.35) };
  dialPlate.position.copy(PLATE_CLOSED.p);

  // 책장 + 가운데 행성 스위치 판
  const bookshelf = hotspot(new THREE.Group(), "bookshelf");
  const SW = 1.3, SH = 2.1, SD = 0.4;
  bookshelf.add(box(SW, SH, 0.03, darkOak(), 0, SH / 2, 0.015));
  bookshelf.add(box(0.05, SH, SD, oak(), -SW / 2, SH / 2, SD / 2), box(0.05, SH, SD, oak(), SW / 2, SH / 2, SD / 2));
  for (const y of [0.05, 0.7, 1.05, 1.4, SH]) bookshelf.add(box(SW, 0.04, SD, oak(), 0, y, SD / 2));
  const bookColors = ["#c0533a", "#3b6fd1", "#3f9e5a", "#e8893a", "#8a55c9", "#e9c845"];
  for (const [y0, count] of [[0.07, 14], [1.42, 13]] as [number, number][]) {
    let x = -SW / 2 + 0.06;
    for (let i = 0; i < count && x < SW / 2 - 0.08; i++) {
      const w = 0.06 + ((i * 7) % 3) * 0.015;
      const h = 0.42 + ((i * 5) % 4) * 0.05;
      bookshelf.add(box(w, h, 0.26, mat(bookColors[(i + count) % bookColors.length]), x + w / 2, y0 + h / 2, 0.2));
      x += w + 0.008;
    }
  }
  const plaqueTex = canvasTexture(320, 128, (g) => {
    g.fillStyle = "#efe3c6";
    g.fillRect(0, 0, 320, 128);
    g.strokeStyle = "#b8893a";
    g.lineWidth = 6;
    g.strokeRect(4, 4, 312, 120);
    g.fillStyle = "#3a2a14";
    g.font = "18px sans-serif";
    g.textAlign = "center";
    g.fillText("달의 램프에게", 160, 32);
    g.fillStyle = "#1d2550";
    g.font = "52px serif";
    g.fillText(ROMAN_PLAQUE.join(" "), 160, 98);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.4), mat("#ffffff", { map: plaqueTex }));
  plaque.position.set(0, 0.875, 0.05);
  bookshelf.add(plaque);
  const swPanel = new THREE.Group();
  swPanel.add(box(SW - 0.1, 0.3, 0.03, mat("#8a6234"), 0, 0, 0));
  const knobs: THREE.Mesh[] = [];
  PLANETS.forEach((p, i) => {
    const x = -0.5 + i * 0.2;
    swPanel.add(box(0.06, 0.12, 0.02, mat("#2a1f14"), x, 0.03, 0.02));
    const k = box(0.045, 0.045, 0.04, mat("#e8d6a8"), x, 0, 0.04);
    knobs.push(k);
    swPanel.add(k);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.06), mat("#ffffff", { map: labelTex(p, 128, 44, "#8a6234", "#fbf3dc", "24px sans-serif") }));
    lab.position.set(x, -0.1, 0.017);
    swPanel.add(lab);
  });
  swPanel.position.set(0, 0.875, 0.32);
  bookshelf.add(swPanel);
  bookshelf.add(hitBox(SW + 0.1, SH, SD + 0.1, 0, SH / 2, SD / 2));
  bookshelf.position.set(2.0, 0, 0.02);
  sunSouth.add(bookshelf);

  /* ── 낮 · 서쪽: 햇살 창, 새장, 서랍장, 물뿌리개 ── */
  const sunWest = sunWalls.west;
  const skyTex = canvasTexture(256, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#7cc4ff");
    grad.addColorStop(1, "#d8f0ff");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "rgba(255,242,160,0.5)";
    g.beginPath();
    g.arc(180, 70, 52, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff2a0";
    g.beginPath();
    g.arc(180, 70, 34, 0, Math.PI * 2);
    g.fill();
  });
  const sunWindow = hotspot(new THREE.Group(), "sunWindow");
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: skyTex }));
  sky.position.z = 0.01;
  sunWindow.add(sky);
  const frameMat = mat("#fbf3dc", { roughness: 0.5 });
  sunWindow.add(box(1.56, 0.08, 0.08, frameMat, 0, 0.74, 0.04), box(1.56, 0.08, 0.08, frameMat, 0, -0.74, 0.04));
  sunWindow.add(box(0.08, 1.56, 0.08, frameMat, -0.74, 0, 0.04), box(0.08, 1.56, 0.08, frameMat, 0.74, 0, 0.04));
  sunWindow.add(box(0.05, 1.4, 0.05, frameMat, 0, 0, 0.03), box(1.4, 0.05, 0.05, frameMat, 0, 0, 0.03));
  sunWindow.add(box(1.7, 0.05, 0.24, mat("#e8dcc0"), 0, -0.79, 0.12)); // 창틀 선반
  const prism = new THREE.Group();
  const prismGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 3), mat("#cfefff", { transparent: true, opacity: 0.7, metalness: 0.2, roughness: 0.05 }));
  prismGlass.position.y = 0.1;
  prism.add(prismGlass, box(0.14, 0.02, 0.14, brass(), 0, 0.01, 0));
  prism.position.set(0, -0.765, 0.12);
  sunWindow.add(prism);
  sunWindow.add(hitBox(1.6, 1.7, 0.3, 0, -0.05, 0.1));
  sunWindow.position.set(0, 1.75, 0);
  sunWest.add(sunWindow);
  const sunbeam = new THREE.SpotLight("#fff2c8", 14, 8, 0.55, 0.5, 1.2);
  sunbeam.position.set(0, 2.2, 0.3);
  sunbeam.target.position.set(0, 0, 3.0);
  sunWest.add(sunbeam, sunbeam.target);
  // 바닥 무지개 (창에서 봤을 때 왼쪽부터 기호) — 벽 local x = 오른쪽
  const rainbowTex = canvasTexture(512, 192, (g) => {
    const grad = g.createLinearGradient(0, 0, 512, 0);
    ["#d0443c", "#e8893a", "#e9c845", "#3f9e5a", "#3b6fd1", "#8a55c9"].forEach((c, i) => grad.addColorStop(i / 5, c));
    g.globalAlpha = 0.55;
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 192);
    g.globalAlpha = 1;
    g.fillStyle = "#fffbe0";
    g.strokeStyle = "#6a4a10";
    g.lineWidth = 3;
    g.font = "bold 92px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    RAINBOW_CODE.forEach((s, i) => {
      g.strokeText(s, 64 + i * 128, 100);
      g.fillText(s, 64 + i * 128, 100);
    });
  });
  const rainbow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ map: rainbowTex, transparent: true, depthWrite: false }));
  rainbow.rotation.x = -Math.PI / 2;
  rainbow.position.set(0, 0.006, 1.0);
  rainbow.userData.noPick = true;
  sunWest.add(rainbow);

  // 새장
  const birdcage = hotspot(new THREE.Group(), "birdcage");
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.85, 8), brass());
  pole.position.y = 0.925;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.04, 16), brass());
  foot.position.y = 0.02;
  birdcage.add(pole, foot, box(0.4, 0.03, 0.03, brass(), 0.2, 1.85, 0));
  const cage = new THREE.Group();
  const bars = 16;
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2;
    if (i === 4) continue; // 문 자리
    cage.add(box(0.008, 0.42, 0.008, brass(), Math.cos(a) * 0.2, 0.21, Math.sin(a) * 0.2));
  }
  const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 6, 28), brass());
  ringTop.rotation.x = Math.PI / 2;
  ringTop.position.y = 0.42;
  const ringBot = ringTop.clone();
  ringBot.position.y = 0;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#c99a48", { metalness: 0.6, roughness: 0.4, wireframe: true }));
  dome.position.y = 0.42;
  const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24), brass());
  cage.add(ringTop, ringBot, dome, floorDisc);
  // 문 (앞쪽, 경첩이 왼쪽)
  const cageDoor = new THREE.Group();
  const doorAngle = (4 / bars) * Math.PI * 2;
  cageDoor.position.set(Math.cos(doorAngle) * 0.2 - 0.06, 0, Math.sin(doorAngle) * 0.2);
  for (let i = 0; i < 4; i++) cageDoor.add(box(0.006, 0.3, 0.006, brass(), 0.02 + i * 0.03, 0.17, 0));
  cageDoor.add(box(0.12, 0.01, 0.01, brass(), 0.06, 0.32, 0), box(0.12, 0.01, 0.01, brass(), 0.06, 0.02, 0));
  const cageLock = new THREE.Group();
  cageLock.add(box(0.07, 0.05, 0.03, mat("#5a4a3a"), 0, 0, 0));
  CANDLE_COLORS.forEach((_, i) => cageLock.add(box(0.012, 0.03, 0.01, mat("#cccccc"), -0.024 + i * 0.016, 0, 0.018)));
  cageLock.position.set(0.12, 0.17, 0.01);
  cageDoor.add(cageLock);
  cage.add(cageDoor);
  const canary = new THREE.Group();
  const birdBody = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat("#f6d23a", { roughness: 0.5 }));
  birdBody.scale.set(1.3, 1, 1);
  const birdHead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mat("#f6d23a", { roughness: 0.5 }));
  birdHead.position.set(0.05, 0.04, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.03, 6), mat("#e8893a"));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.09, 0.04, 0);
  canary.add(birdBody, birdHead, beak);
  canary.position.set(0, 0.15, 0);
  cage.add(canary);
  cage.position.set(0.4, 1.3, 0);
  birdcage.add(cage);
  birdcage.add(hitBox(0.6, 1.9, 0.6, 0.25, 0.95, 0));
  birdcage.position.set(-2.2, 0, 0.45);
  birdcage.rotation.y = -0.3;
  sunWest.add(birdcage);

  const wateringCan = hotspot(new THREE.Group(), "wateringCan");
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 16), mat("#3f9e5a", { metalness: 0.4, roughness: 0.4 }));
  can.position.y = 0.12;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.3, 8), mat("#3f9e5a", { metalness: 0.4, roughness: 0.4 }));
  spout.rotation.z = -0.9;
  spout.position.set(0.2, 0.2, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16, Math.PI), mat("#1f5a2a"));
  handle.position.y = 0.24;
  wateringCan.add(can, spout, handle);
  wateringCan.position.set(-1.0, 0, 0.5);
  sunWest.add(wateringCan);

  const chest = hotspot(new THREE.Group(), "chest");
  const chestMat = mat("#e8dcc0", { roughness: 0.6 });
  chest.add(box(1.1, 1.0, 0.04, chestMat, 0, 0.5, 0.02));
  chest.add(box(0.04, 1.0, 0.5, chestMat, -0.53, 0.5, 0.25), box(0.04, 1.0, 0.5, chestMat, 0.53, 0.5, 0.25));
  chest.add(box(1.1, 0.04, 0.5, chestMat, 0, 1.0, 0.25), box(1.1, 0.06, 0.5, chestMat, 0, 0.03, 0.25));
  for (const y of [0.22, 0.52]) {
    chest.add(box(1.0, 0.26, 0.04, mat("#f3e9d2"), 0, y, 0.49));
    const kn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mat("#8a6a34"));
    kn.position.set(0, y, 0.52);
    chest.add(kn);
  }
  const topDrawer = new THREE.Group();
  topDrawer.add(box(0.96, 0.18, 0.44, mat("#d8ccb0"), 0, 0.82, 0.25));
  topDrawer.add(box(1.0, 0.24, 0.04, mat("#f3e9d2"), 0, 0.82, 0.49));
  const btnTex = canvasTexture(256, 48, (g) => {
    g.fillStyle = "#f3e9d2";
    g.fillRect(0, 0, 256, 48);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "#c99a48";
      g.beginPath();
      g.arc(16 + i * 32, 24, 12, 0, Math.PI * 2);
      g.fill();
    }
  });
  const btnFace = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.15), mat("#ffffff", { map: btnTex }));
  btnFace.position.set(0, 0.82, 0.512);
  topDrawer.add(btnFace);
  chest.add(topDrawer);
  chest.add(hitBox(1.15, 1.05, 0.6, 0, 0.52, 0.28));
  chest.position.set(2.0, 0, 0);
  sunWest.add(chest);

  /* ══════════════ 밤의 방 ══════════════ */

  /* ── 밤 · 북쪽: 별 커튼, 모빌, 달 램프, 침대 ── */
  const moonNorth = moonWalls.north;
  const curtainTex = canvasTexture(300, 320, (g) => {
    g.fillStyle = "#2c3672";
    g.fillRect(0, 0, 300, 320);
    g.strokeStyle = "rgba(10,14,40,0.5)";
    g.lineWidth = 3;
    for (let x = 20; x < 300; x += 40) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 320);
      g.stroke();
    }
    const pts = constellationPoints();
    const gx = (x: number) => 70 + x * 80;
    const gy = (y: number) => 60 + y * 80;
    g.strokeStyle = "#cfe0ff";
    g.setLineDash([8, 8]);
    g.lineWidth = 3;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(gx(x), gy(y)) : g.moveTo(gx(x), gy(y))));
    g.stroke();
    g.setLineDash([]);
    pts.forEach(([x, y], i) => {
      if (i === 0) {
        g.fillStyle = "rgba(255,246,192,0.3)";
        g.beginPath();
        g.arc(gx(x), gy(y), 26, 0, Math.PI * 2);
        g.fill();
        drawStar(g, gx(x), gy(y), 22, "#fff6c0");
      } else drawStar(g, gx(x), gy(y), 12, "#cfe0ff");
    });
    g.fillStyle = "#cfe0ff";
    g.font = "18px sans-serif";
    g.textAlign = "center";
    g.fillText("가장 밝은 별에서 출발", 150, 300);
  });
  const starCurtain = hotspot(new THREE.Group(), "starCurtain");
  starCurtain.add(box(1.8, 0.05, 0.05, moonRail, 0, 0.88, 0.08));
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6, 12, 1), mat("#ffffff", { map: curtainTex, side: THREE.DoubleSide, roughness: 1 }));
  // 주름
  const cp = curtain.geometry.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 14) * 0.02);
  curtain.geometry.computeVertexNormals();
  curtain.position.z = 0.06;
  starCurtain.add(curtain);
  starCurtain.add(hitBox(1.6, 1.7, 0.15, 0, 0, 0.06));
  starCurtain.position.set(-1.6, 1.75, 0);
  moonNorth.add(starCurtain);

  const mobile = hotspot(new THREE.Group(), "mobile");
  mobile.add(box(0.01, 0.6, 0.01, moonRail, 0, 0.3, 0));
  const mobileArm = new THREE.Group();
  mobileArm.add(box(1.0, 0.015, 0.015, moonRail, 0, 0, 0));
  PLANETS.forEach((p, i) => {
    const x = -0.5 + i * 0.2;
    const len = 0.2 + (i % 3) * 0.14;
    mobileArm.add(box(0.004, len, 0.004, moonRail, x, -len / 2, 0));
    const on = GLOWING.includes(p);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05 + (i % 2) * 0.015, 14, 10), on ? glow("#d8ffb8") : mat("#4a5280", { roughness: 0.6 }));
    ball.position.set(x, -len - 0.05, 0);
    mobileArm.add(ball);
    if (on) {
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), glow("#b8ff9a", 0.25));
      halo.position.copy(ball.position);
      halo.userData.noPick = true;
      mobileArm.add(halo);
    }
  });
  mobile.add(mobileArm);
  mobile.add(hitBox(1.1, 0.7, 0.3, 0, -0.3, 0));
  mobile.position.set(0.1, 2.4, 0.9);
  moonNorth.add(mobile);

  const moonLamp = hotspot(new THREE.Group(), "moonLamp");
  const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 10, 24, Math.PI * 1.2), silver());
  crescent.rotation.z = -Math.PI * 0.6;
  crescent.position.z = 0.06;
  const crescentOn = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 10, 24, Math.PI * 1.2), glow("#e8f0ff"));
  crescentOn.rotation.z = -Math.PI * 0.6;
  crescentOn.position.z = 0.062;
  moonLamp.add(crescent, crescentOn, box(0.03, 0.2, 0.04, silver(), 0, -0.2, 0.03));
  const numTex = labelTex("0 0 0 0", 128, 48, "#3a4478", "#cfd6f0", "bold 24px monospace");
  moonLamp.add(box(0.2, 0.08, 0.06, mat("#ffffff", { map: numTex }), 0, -0.34, 0.04));
  const moonLampLight = new THREE.PointLight("#cfe0ff", 0, 3, 1.5);
  moonLampLight.position.set(0, 0, 0.3);
  moonLamp.add(moonLampLight);
  moonLamp.add(hitBox(0.4, 0.7, 0.15, 0, -0.1, 0.06));
  moonLamp.position.set(0.9, 1.75, 0);
  moonNorth.add(moonLamp);

  const moonBed = hotspot(new THREE.Group(), "moonBed");
  const quiltTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#3a4478";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 12; i++) drawStar(g, 30 + (i % 4) * 64, 40 + Math.floor(i / 4) * 80, 12, "#f4ecc4");
  });
  moonBed.add(box(1.2, 0.9, 0.06, plum(), 0, 0.45, 0.03)); // 머리판
  moonBed.add(box(1.2, 0.3, 2.0, plumDark(), 0, 0.2, 1.05));
  moonBed.add(box(1.14, 0.14, 1.94, mat("#e8e0f0"), 0, 0.42, 1.05));
  moonBed.add(box(1.18, 0.05, 1.4, mat("#ffffff", { map: quiltTex }), 0, 0.5, 1.35));
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), mat("#f4f0ff"));
  pillow.scale.set(1.3, 0.35, 0.7);
  pillow.position.set(-0.25, 0.55, 0.3);
  const pillow2 = pillow.clone();
  pillow2.position.x = 0.25;
  moonBed.add(pillow, pillow2);
  moonBed.position.set(2.3, 0, 0);
  moonNorth.add(moonBed);

  /* ── 밤 · 남쪽: 달 시계, 별 상자, 망원경 ── */
  const moonSouth = moonWalls.south;
  const moonClock = hotspot(new THREE.Group(), "moonClock");
  moonClock.add(box(0.95, 0.9, 0.06, mat("#3a3f6a", { roughness: 0.5 }), 0, 0, 0.03));
  const clockLitTex = canvasTexture(400, 360, (g) => {
    g.fillStyle = "#e8e4d0";
    g.fillRect(0, 0, 400, 360);
    g.fillStyle = "#5a5a7a";
    g.font = "22px sans-serif";
    g.textAlign = "center";
    g.fillText("달 시계", 200, 40);
    MOON_PHASES.forEach((p, i) => {
      drawMoon(g, 80 + i * 120, 150, 46, p.lit, p.kind);
      g.fillStyle = "#1d2550";
      g.font = "48px serif";
      g.fillText(String(p.n), 80 + i * 120, 260);
      g.fillStyle = "#5a5a7a";
      g.font = "18px sans-serif";
      g.fillText(String(i + 1), 80 + i * 120, 320);
    });
  });
  const clockLit = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.76), mat("#ffffff", { map: clockLitTex }));
  clockLit.position.z = 0.065;
  const clockDark = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.76), mat("#10142a"));
  clockDark.position.z = 0.066;
  moonClock.add(clockLit, clockDark);
  moonClock.position.set(-1.6, 1.75, 0);
  moonSouth.add(moonClock);
  const clockSpot = new THREE.SpotLight("#fff2c8", 0, 4, 0.4, 0.5, 1);
  clockSpot.position.set(-1.6, 2.6, 2.0);
  clockSpot.target.position.set(-1.6, 1.75, 0);
  moonSouth.add(clockSpot, clockSpot.target);

  const starBox = hotspot(new THREE.Group(), "starBox");
  starBox.add(box(0.7, 0.04, 0.5, plum(), 0, 0.72, 0));
  for (const [x, z] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) starBox.add(box(0.04, 0.7, 0.04, plumDark(), x, 0.35, z));
  const boxMat = mat("#2c3672", { roughness: 0.4 });
  starBox.add(box(0.36, 0.16, 0.26, boxMat, 0, 0.82, 0));
  const sbLid = new THREE.Group();
  sbLid.position.set(0, 0.9, -0.13);
  sbLid.add(box(0.38, 0.04, 0.28, mat("#3a4478", { roughness: 0.4 }), 0, 0.02, 0.14));
  const lidStar = new THREE.Mesh(new THREE.CircleGeometry(0.06, 5), glow("#f4ecc4"));
  lidStar.rotation.x = -Math.PI / 2;
  lidStar.position.set(0, 0.041, 0.14);
  sbLid.add(lidStar);
  starBox.add(sbLid);
  const symTex = labelTex("☀ ☾ ★ ☁", 160, 40, "#c9c2e8", "#1d2550", "24px serif");
  const symDial = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), mat("#ffffff", { map: symTex }));
  symDial.position.set(0, 0.82, 0.131);
  starBox.add(symDial);
  starBox.add(hitBox(0.75, 1.0, 0.55, 0, 0.5, 0));
  starBox.position.set(0.4, 0, 0.4);
  moonSouth.add(starBox);

  const telescope = hotspot(new THREE.Group(), "telescope");
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = box(0.025, 1.2, 0.025, mat("#6a6a7a", { metalness: 0.5 }), Math.cos(a) * 0.16, 0.58, Math.sin(a) * 0.16);
    leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    telescope.add(leg);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 16), brass());
  tube.rotation.set(0, 0, Math.PI / 2 - 0.5);
  tube.position.set(0, 1.25, 0);
  telescope.add(tube);
  telescope.add(hitBox(0.6, 1.5, 0.5, 0, 0.75, 0));
  telescope.position.set(2.1, 0, 0.7);
  moonSouth.add(telescope);

  /* ── 밤 · 동쪽: 부엉이 시계, 촛대·그림자, 화장대·거울 ── */
  const moonEast = moonWalls.east;
  const owlClock = hotspot(new THREE.Group(), "owlClock");
  const owlBody = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), mat("#6a4a3a", { roughness: 0.7 }));
  owlBody.scale.set(1, 1.35, 0.35);
  owlBody.position.z = 0.1;
  owlClock.add(owlBody);
  for (const x of [-0.15, 0.15]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), mat("#6a4a3a"));
    ear.position.set(x * 1.3, 0.42, 0.1);
    owlClock.add(ear);
  }
  const eyesOpen = new THREE.Group();
  const eyesClosed = new THREE.Group();
  for (const x of [-0.12, 0.12]) {
    const white = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), mat("#f4ecc4"));
    white.position.set(x, 0.13, 0.215);
    owlClock.add(white);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), mat("#111"));
    pupil.position.set(x, 0.13, 0.22);
    eyesOpen.add(pupil);
    const lid = box(0.14, 0.02, 0.01, mat("#2a1a10"), x, 0.12, 0.222);
    eyesClosed.add(lid);
  }
  owlClock.add(eyesOpen, eyesClosed);
  const owlBeak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 4), mat("#e8893a"));
  owlBeak.rotation.x = Math.PI;
  owlBeak.position.set(0, 0.03, 0.22);
  owlClock.add(owlBeak);
  owlClock.add(box(0.26, 0.2, 0.02, mat("#1a1008"), 0, -0.2, 0.2));
  const bellyDoor = new THREE.Group();
  bellyDoor.position.set(-0.13, -0.2, 0.215);
  const padTex = canvasTexture(128, 100, (g) => {
    g.fillStyle = "#8a6a4a";
    g.fillRect(0, 0, 128, 100);
    g.fillStyle = "#efe3c6";
    for (let i = 0; i < 12; i++) g.fillRect(14 + (i % 3) * 36, 8 + Math.floor(i / 3) * 23, 28, 17);
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.2), mat("#ffffff", { map: padTex }));
  pad.position.set(0.13, 0, 0.012);
  bellyDoor.add(box(0.26, 0.2, 0.02, mat("#8a6a4a"), 0.13, 0, 0), pad);
  owlClock.add(bellyDoor);
  owlClock.add(hitBox(0.65, 0.95, 0.3, 0, 0, 0.12));
  owlClock.position.set(-2.0, 1.75, 0);
  moonEast.add(owlClock);

  const candelabra = hotspot(new THREE.Group(), "candelabra");
  candelabra.add(box(0.7, 0.04, 0.45, plum(), 0, 0.82, 0));
  for (const [x, z] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]]) candelabra.add(box(0.04, 0.8, 0.04, plumDark(), x, 0.4, z));
  const cStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 0.28, 10), silver());
  cStem.position.y = 0.98;
  candelabra.add(cStem, box(0.5, 0.025, 0.04, silver(), 0, 1.12, 0));
  const flames: { flame: THREE.Mesh; halo: THREE.Mesh }[] = [];
  CANDLE_COLORS.forEach((c, i) => {
    const cd = candle(LOCK_COLORS[c][1]);
    cd.g.position.set(-0.21 + i * 0.14, 1.13, 0);
    cd.g.scale.setScalar(0.9 + (i % 2) * 0.25);
    flames.push(cd);
    candelabra.add(cd.g);
  });
  const candleLight = new THREE.PointLight("#ffb860", 0, 4.5, 1.4);
  candleLight.position.set(0, 1.5, 0.2);
  candelabra.add(candleLight);
  candelabra.add(hitBox(0.75, 1.5, 0.5, 0, 0.75, 0));
  candelabra.position.set(0, 0, 0.4);
  moonEast.add(candelabra);
  const shadowTex = canvasTexture(512, 200, (g) => {
    g.clearRect(0, 0, 512, 200);
    drawShadows(g, 40, 110, 1.6);
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.78), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadowPlane.position.set(0, 2.05, 0.012);
  shadowPlane.userData.noPick = true;
  moonEast.add(shadowPlane);

  const vanity = hotspot(new THREE.Group(), "vanity");
  vanity.add(box(1.1, 0.04, 0.45, plum(), 0, 0.76, 0.23));
  for (const x of [-0.5, 0.5]) vanity.add(box(0.06, 0.74, 0.42, plumDark(), x, 0.37, 0.23));
  const vDrawer = new THREE.Group();
  vDrawer.add(box(0.8, 0.12, 0.4, plumDark(), 0, 0.66, 0.22));
  vDrawer.add(box(0.84, 0.15, 0.03, mat("#4a3a5a", { roughness: 0.5 }), 0, 0.66, 0.44));
  const hangulTex = labelTex("그 림 자", 128, 48, "#c9c2e8", "#2a1f3a", "bold 22px sans-serif");
  const hDial = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), mat("#ffffff", { map: hangulTex, color: "#9a94b0" }));
  hDial.position.set(0, 0.66, 0.457);
  vDrawer.add(hDial);
  vanity.add(vDrawer);
  vanity.add(hitBox(1.15, 0.8, 0.5, 0, 0.4, 0.25));
  vanity.position.set(2.0, 0, 0);
  moonEast.add(vanity);
  const vanityMirror = hotspot(new THREE.Group(), "vanityMirror");
  const mFrame = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 10, 40), silver());
  mFrame.scale.set(0.8, 1.1, 1);
  const glassMesh = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), mat("#b8c4e8", { metalness: 0.9, roughness: 0.08 }));
  glassMesh.scale.set(0.8, 1.1, 1);
  const glassGlow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), glow("#e8f0ff", 0.55));
  glassGlow.scale.set(0.8, 1.1, 1);
  glassGlow.position.z = 0.003;
  vanityMirror.add(mFrame, glassMesh, glassGlow);
  vanityMirror.add(hitBox(0.6, 0.8, 0.1, 0, 0, 0));
  vanityMirror.position.set(2.0, 1.55, 0.04);
  moonEast.add(vanityMirror);

  /* ── 상태 반영 ── */
  let last: GameState | null = null;
  const LEVER_UP = 0.5;
  const LEVER_DOWN = 2.5;
  const w = (x: number, z: number) => v(x, 0, z);
  return {
    scene,
    light: { fill: 1.2, exposure: 1.1 }, // 해 방이 하얗게 날아가지 않게
    views: {
      sun_north: { x: SUN_X, z: 0, yaw: 0 },
      sun_east: { x: SUN_X, z: 0, yaw: -Math.PI / 2 },
      sun_south: { x: SUN_X, z: 0, yaw: Math.PI },
      sun_west: { x: SUN_X, z: 0, yaw: Math.PI / 2 },
      moon_north: { x: MOON_X, z: 0, yaw: 0 },
      moon_east: { x: MOON_X, z: 0, yaw: -Math.PI / 2 },
      moon_south: { x: MOON_X, z: 0, yaw: Math.PI },
      moon_west: { x: MOON_X, z: 0, yaw: Math.PI / 2 },
    },
    walk: {
      half: HALF,
      areas: [
        { minX: SUN_X - HALF, maxX: -0.1, minZ: -HALF, maxZ: HALF },
        { minX: 0.1, maxX: MOON_X + HALF, minZ: -HALF, maxZ: HALF },
        // 큰 문 통로 (몸 반지름만큼 줄어드니 두 방 쪽으로 넉넉히 걸친다)
        { minX: -1.0, maxX: 1.0, minZ: -DOOR.w / 2, maxZ: DOOR.w / 2 },
      ],
      solids: [desk, sunflowers, rockingChair, sundial, bookshelf, birdcage, chest, moonBed, starBox, telescope, candelabra, vanity],
    },
    closeups: {
      sunDesk: { scene: "sun_north", eye: v(-5.5, 1.55, -1.75), look: w(-5.5, -3.4).setY(0.75), hotspots: ["desk"] },
      sunLamp: { scene: "sun_north", eye: v(-4.65, 1.6, -2.1), look: v(-4.65, 1.6, -3.5), hotspots: ["sunLamp"] },
      sunflowers: { scene: "sun_north", eye: v(-1.6, 1.45, -1.75), look: v(-1.6, 1.25, -3.1), hotspots: ["sunflowers"] },
      sunLever: { scene: "sun_east", eye: v(-1.5, 1.45, LEVER_Z), look: v(-0.1, 1.1, LEVER_Z), hotspots: ["lever"] },
      sunPhoto: { scene: "sun_east", eye: v(-1.3, 1.6, HATCH_Z), look: v(-0.1, 1.45, HATCH_Z), hotspots: ["sunPhoto"] },
      owlPainting: { scene: "sun_south", eye: v(-1.6, 1.75, 1.9), look: v(-1.6, 1.75, 3.5), hotspots: ["owlPainting", "rockingChair"] },
      sundial: { scene: "sun_south", eye: v(-3.6, 1.8, 1.05), look: v(-3.6, 0.95, 2.3), hotspots: ["sundial"] },
      bookshelf: { scene: "sun_south", eye: v(-5.6, 1.4, 1.4), look: v(-5.6, 1.1, 3.3), hotspots: ["bookshelf"] },
      sunWindow: { scene: "sun_west", eye: v(-4.6, 1.7, 0), look: v(-7.1, 0.9, 0), hotspots: ["sunWindow", "wateringCan"] },
      birdcage: { scene: "sun_west", eye: v(-5.3, 1.55, 2.0), look: v(-7.0, 1.4, 2.2), hotspots: ["birdcage"] },
      chest: { scene: "sun_west", eye: v(-5.3, 1.55, -2.0), look: v(-6.9, 0.8, -2.0), hotspots: ["chest"] },
      starCurtain: { scene: "moon_north", eye: v(2.0, 1.75, -1.4), look: v(2.0, 1.75, -3.5), hotspots: ["starCurtain"] },
      mobileLamp: { scene: "moon_north", eye: v(4.2, 1.75, -0.7), look: v(4.2, 1.9, -3.2), hotspots: ["mobile", "moonLamp"] },
      moonLever: { scene: "moon_west", eye: v(1.5, 1.45, LEVER_Z), look: v(0.1, 1.1, LEVER_Z), hotspots: ["lever"] },
      moonPhoto: { scene: "moon_west", eye: v(1.3, 1.6, HATCH_Z), look: v(0.1, 1.45, HATCH_Z), hotspots: ["moonPhoto"] },
      moonClock: { scene: "moon_south", eye: v(5.2, 1.75, 1.85), look: v(5.2, 1.75, 3.5), hotspots: ["moonClock"] },
      starBox: { scene: "moon_south", eye: v(3.2, 1.55, 2.2), look: v(3.2, 0.85, 3.2), hotspots: ["starBox"] },
      owlClock: { scene: "moon_east", eye: v(5.5, 1.75, -2.0), look: v(7.1, 1.75, -2.0), hotspots: ["owlClock"] },
      candelabra: { scene: "moon_east", eye: v(5.0, 1.6, 0), look: v(7.1, 1.6, 0), hotspots: ["candelabra"] },
      vanity: { scene: "moon_east", eye: v(5.3, 1.45, 2.0), look: v(7.1, 1.2, 2.0), hotspots: ["vanity", "vanityMirror"] },
    },
    sync(s, animate) {
      last = s;
      const f = s.flags;
      // 낮 · 북
      animate(drawer, { position: v(0, 0, f.deskOpen ? 0.32 : 0) });
      sunDiscOn.visible = !!f.sunFinal;
      sunLampLight.intensity = f.sunFinal ? 2.5 : 0;
      rays.forEach((r) => ((r.material as THREE.MeshStandardMaterial).color.set(f.sunFinal ? "#ffb020" : "#c99a48")));
      sunEmblemOn.visible = !!f.sunFinal;
      moonEmblemOn.visible = !!f.moonFinal;
      animate(exitPivot, { rotation: e(0, f.exitOpen ? -1.5 : 0, 0) });
      exitLight.intensity = f.exitOpen ? 5 : 0;
      // 가운데 벽
      sunLever.diskG.visible = !!f.sunLeverReady;
      moonLever.diskG.visible = !!f.moonLeverReady;
      sunLever.wedge.visible = !!f.wedgeSun;
      moonLever.wedge.visible = !!f.wedgeMoon;
      animate(sunLeaf.pivot, { rotation: e(0, f.midDoorOpen ? -1.45 : 0, 0) });
      animate(moonLeaf.pivot, { rotation: e(0, f.midDoorOpen ? -1.45 : 0, 0) });
      // 낮 · 남
      const pl = f.sundialOpen ? PLATE_OPEN : PLATE_CLOSED;
      animate(dialPlate, { position: pl.p, rotation: pl.r });
      swPanel.visible = !f.shelfOpen;
      plaque.visible = !!f.shelfOpen;
      const on = s.inputs.lk_twShelf ?? [];
      knobs.forEach((k, i) => (k.position.y = on.includes(String(i)) ? 0.045 : -0.005));
      // 낮 · 서
      prism.visible = !!f.prismSet;
      rainbow.visible = !!f.prismSet;
      animate(cageDoor, { rotation: e(0, f.cageOpen ? 1.6 : 0, 0) });
      cageLock.visible = !f.cageOpen;
      animate(topDrawer, { position: v(0, 0, f.chestOpen ? 0.3 : 0) });
      // 밤 · 북
      crescentOn.visible = !!f.moonFinal;
      moonLampLight.intensity = f.moonFinal ? 2.5 : 0;
      // 밤 · 남
      clockLit.visible = !!f.midDoorOpen;
      clockDark.visible = !f.midDoorOpen;
      clockSpot.intensity = f.midDoorOpen ? 6 : 0;
      animate(sbLid, { rotation: e(f.starBoxOpen ? -1.9 : 0, 0, 0) });
      // 밤 · 동
      eyesOpen.visible = !!f.owlOpen;
      eyesClosed.visible = !f.owlOpen;
      animate(bellyDoor, { rotation: e(0, f.owlOpen ? -1.9 : 0, 0) });
      flames.forEach((c) => (c.flame.visible = c.halo.visible = !!f.candlesLit));
      candleLight.intensity = f.candlesLit ? 2.2 : 0;
      shadowPlane.visible = !!f.candlesLit;
      animate(vDrawer, { position: v(0, 0, f.vanityOpen ? 0.3 : 0) });
      glassGlow.visible = !!f.noteRead;
    },
    tick(t) {
      // 레버는 당긴 지 4초가 지나면 스스로 올라가므로 매 프레임 확인한다
      if (last) {
        for (const [lv, side] of [[sunLever, "sun"], [moonLever, "moon"]] as const) {
          const want = leverDown(last, side) ? LEVER_DOWN : LEVER_UP;
          lv.arm.rotation.x += (want - lv.arm.rotation.x) * 0.18;
        }
        if (last.flags.candlesLit) {
          candleLight.intensity = 2.2 + Math.sin(t * 9) * 0.2 + Math.sin(t * 23) * 0.12;
          flames.forEach((c, i) => (c.flame.scale.y = 1.9 + Math.sin(t * 11 + i * 2) * 0.25));
          shadowPlane.position.x = Math.sin(t * 2.3) * 0.02;
        }
      }
      mobileArm.rotation.y = Math.sin(t * 0.4) * 0.5;
      canary.position.y = 0.15 + Math.abs(Math.sin(t * 3)) * 0.02;
      canary.rotation.y = Math.sin(t * 0.7) * 0.6;
      sunLight.intensity = 7 + Math.sin(t * 0.8) * 0.4;
    },
  };
}
