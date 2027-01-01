import * as THREE from "three";
import type { GameState, View3D } from "../engine/types";
import { halo } from "../engine/atmosphere";
import { LOCK_COLORS } from "../engine/locks";
import { dayView } from "../engine/outdoor";
import {
  arrowPad, bookPile, books, chain as makeChain, cornice, dialWheels, doorKnob, doorLeaf, drape, flame, Kit, leafGeometry, moulding, mouldingGeometry,
  picture, pipe, place, pot, PROFILE, rivets, rod, rug as makeRug, strip, turned, turnedLeg, wainscot,
} from "../engine/props";
import { bevelBox, planks, printed, seeded } from "../engine/surfaces";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import {
  ANIMALS,
  CANDLE_COLORS,
  GLOWING,
  MOON_PHASES,
  OWL_TIME,
  PLANETS,
  RAINBOW_CODE,
  ROMAN_PLAQUE,
  SUNFLOWER_TAGS,
  constellationPoints,
  shadowPaths,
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
type Side = "sun" | "moon";
type V3 = [number, number, number];
type C2D = CanvasRenderingContext2D;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/** 가운데 벽의 구멍 (벽 local x 기준. 낮의 동쪽 벽은 local x = world z, 밤의 서쪽 벽은 local x = -world z) */
const DOOR = { w: 1.3, h: 2.3 };
const HATCH = { w: 0.8, y0: 0.12, y1: 0.92 };
const HATCH_Z = -2.0;
const LEVER_Z = 1.8;

const brass = () => mat("#ecc164", { metalness: 0.8, roughness: 0.26 });
const silver = () => mat("#dfe5f4", { metalness: 0.72, roughness: 0.25 });
const oak = () => mat("#c98a48", { surface: "wood", roughness: 0.42 });
const darkOak = () => mat("#a5683a", { surface: "wood", roughness: 0.45 });
const plum = () => mat("#7f74cc", { surface: "wood", roughness: 0.42 });
const plumDark = () => mat("#6359b0", { surface: "wood", roughness: 0.46 });
const cream = () => mat("#fdf3dc", { surface: "paint", roughness: 0.45 });
const glow = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false });
const lathe = (pts: [number, number][], seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/* ───────────── 캔버스 그림 도우미 ───────────── */

function drawStar(g: C2D, cx: number, cy: number, r: number, fill: string) {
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

const oval = (g: C2D, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
};

/** 웃는 해. r 은 햇살 끝까지 */
function sunArt(g: C2D, x: number, y: number, r: number, o: { body?: string; ray?: string; line?: string; face?: boolean } = {}) {
  const line = o.line ?? "#9a5410";
  g.save();
  g.translate(x, y);
  g.fillStyle = o.ray ?? "#f5a62e";
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const far = r * (i % 2 ? 0.82 : 1);
    g.beginPath();
    g.moveTo(Math.cos(a - 0.16) * r * 0.58, Math.sin(a - 0.16) * r * 0.58);
    g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    g.lineTo(Math.cos(a + 0.16) * r * 0.58, Math.sin(a + 0.16) * r * 0.58);
    g.fill();
  }
  oval(g, 0, 0, r * 0.6, r * 0.6, o.body ?? "#ffd84f");
  g.strokeStyle = line;
  g.lineWidth = r * 0.04;
  g.stroke();
  if (o.face !== false) {
    for (const s of [-1, 1]) {
      oval(g, s * r * 0.2, -r * 0.1, r * 0.05, r * 0.08, line);
      oval(g, s * r * 0.35, r * 0.09, r * 0.085, r * 0.07, "rgba(240,105,70,0.5)");
    }
    g.strokeStyle = line;
    g.lineCap = "round";
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.arc(0, r * 0.04, r * 0.21, 0.35, Math.PI - 0.35);
    g.stroke();
  }
  g.restore();
}

/** 잠든 초승달 (왼쪽이 둥글다) */
function moonArt(g: C2D, x: number, y: number, r: number, o: { body?: string; line?: string; face?: boolean } = {}) {
  const line = o.line ?? "#6a70ac";
  g.save();
  g.translate(x + r * 0.18, y);
  g.beginPath();
  g.arc(0, 0, r, 0.28 * Math.PI, 1.72 * Math.PI);
  g.arc(r * 0.55, 0, r * 0.773, -1.4486, 1.4486, true);
  g.closePath();
  g.fillStyle = o.body ?? "#fbf1c4";
  g.fill();
  g.strokeStyle = line;
  g.lineJoin = "round";
  g.lineWidth = r * 0.045;
  g.stroke();
  if (o.face !== false) {
    g.lineCap = "round";
    g.beginPath();
    g.arc(-r * 0.52, -r * 0.16, r * 0.11, 0.25, Math.PI - 0.25);
    g.stroke();
    g.beginPath();
    g.arc(-r * 0.36, r * 0.2, r * 0.12, 0.5, 2.3);
    g.stroke();
    oval(g, -r * 0.62, r * 0.1, r * 0.08, r * 0.065, "rgba(240,130,120,0.5)");
  }
  g.restore();
}

function drawMoon(g: C2D, cx: number, cy: number, r: number, lit: "R" | "L", kind: "crescent" | "gibbous") {
  const light = "#fff3bd";
  const dark = "#26305e";
  g.save();
  if (lit === "L") {
    g.translate(2 * cx, 0);
    g.scale(-1, 1);
  }
  oval(g, cx, cy, r, r, dark);
  g.fillStyle = light;
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  oval(g, cx, cy, r * 0.5, r, kind === "gibbous" ? light : dark);
  g.strokeStyle = "#5e69a8";
  g.lineWidth = r * 0.07;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

function drawClock(g: C2D, cx: number, cy: number, r: number, h: number, m: number, mirror: boolean) {
  g.save();
  if (mirror) {
    g.translate(2 * cx, 0);
    g.scale(-1, 1);
  }
  oval(g, cx, cy, r, r, "#fdf6e2");
  g.strokeStyle = "#8a5f1c";
  g.lineWidth = r * 0.08;
  g.stroke();
  g.fillStyle = "#33240f";
  g.font = `bold ${r * 0.25}px serif`;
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
  for (const [a, len, w] of [[ha, 0.42, 0.085], [ma, 0.62, 0.05]]) {
    g.lineWidth = r * w;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + r * len * Math.cos(a), cy + r * len * Math.sin(a));
    g.stroke();
  }
  oval(g, cx, cy, r * 0.07, r * 0.07, "#8a5f1c");
  g.restore();
}

/** 동물 그림자 셋 (2D 장면과 같은 모양) */
function drawShadows(g: C2D, x: number, y: number, k: number) {
  g.save();
  g.fillStyle = "rgba(12,10,28,0.86)";
  g.translate(x, y);
  g.scale(k, k);
  for (const [dx, dy, d] of shadowPaths()) {
    g.save();
    g.translate(dx, dy);
    g.fill(new Path2D(d));
    g.restore();
  }
  g.restore();
}

/** 나뭇가지에 앉은 부엉이 (그림 속) */
function owlArt(g: C2D, x: number, y: number, k: number) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = "#6b4630";
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(s * 40, -42);
    g.lineTo(s * 45, -78);
    g.lineTo(s * 12, -58);
  }
  g.fill();
  oval(g, 0, 0, 50, 64, "#8d6142");
  oval(g, 0, 18, 32, 42, "#e8cfa2");
  g.strokeStyle = "#b98d5e";
  g.lineWidth = 3;
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4 - (r % 2); c++) {
      g.beginPath();
      g.arc(-19 + c * 13 + (r % 2) * 6.5, 0 + r * 13, 5.5, 0.2, Math.PI - 0.2);
      g.stroke();
    }
  for (const s of [-1, 1]) {
    oval(g, s * 46, 8, 13, 40, "#6b4630", s * 0.22);
    oval(g, s * 19, -28, 22, 22, "#fbf3dc");
    oval(g, s * 19, -28, 14, 14, "#f2b92e");
    oval(g, s * 19, -28, 8, 8, "#1c1410");
    oval(g, s * 19 + 3, -32, 2.6, 2.6, "#ffffff");
  }
  g.fillStyle = "#ef9a2c";
  g.beginPath();
  g.moveTo(-6, -18);
  g.lineTo(6, -18);
  g.lineTo(0, -4);
  g.fill();
  g.restore();
}

/** 웃는 아이 (사진 속). y = 발밑 */
function childArt(g: C2D, x: number, y: number, k: number, shirt: string, hair: string, badge: Side) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.lineCap = "round";
  g.strokeStyle = "#5a4436";
  g.lineWidth = 13;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 11, -40);
    g.lineTo(s * 12, -6);
    g.stroke();
  }
  g.strokeStyle = "#f6cfae";
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(-24, -80);
  g.quadraticCurveTo(-46, -84, -44, -112);
  g.moveTo(24, -80);
  g.quadraticCurveTo(40, -66, 38, -48);
  g.stroke();
  g.fillStyle = shirt;
  g.beginPath();
  g.moveTo(-22, -98);
  g.lineTo(22, -98);
  g.lineTo(32, -34);
  g.lineTo(-32, -34);
  g.fill();
  if (badge === "sun") sunArt(g, 0, -64, 15, { face: false });
  else moonArt(g, 0, -64, 11, { face: false });
  oval(g, 0, -128, 33, 34, hair);
  oval(g, 0, -122, 27, 27, "#f9d6b6");
  g.fillStyle = hair;
  g.beginPath();
  g.ellipse(0, -140, 30, 17, 0, Math.PI, 0);
  g.quadraticCurveTo(14, -134, 0, -140);
  g.quadraticCurveTo(-16, -132, -30, -138);
  g.fill();
  for (const s of [-1, 1]) {
    oval(g, s * 10, -121, 2.8, 4, "#38261c");
    oval(g, s * 16, -112, 4.6, 3.4, "rgba(240,110,90,0.45)");
  }
  g.strokeStyle = "#a04a38";
  g.lineWidth = 2.6;
  g.beginPath();
  g.arc(0, -114, 8, 0.25, Math.PI - 0.25);
  g.stroke();
  g.restore();
}

/* ───────────── 벽지 ───────────── */

const sunPaperArt = () =>
  canvasTexture(768, 768, (g) => {
    g.fillStyle = "#f9cf5e";
    g.fillRect(0, 0, 768, 768);
    g.fillStyle = "rgba(255,236,170,0.55)";
    for (let i = 0; i < 4; i++) g.fillRect(i * 192, 0, 96, 768);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const [x, y] = [c * 192 + 48 + (r % 2) * 96, r * 192 + 96];
        if ((r + c) % 2) sunArt(g, x, y, 46, { body: "#ffb52a", ray: "#ee8f2a", line: "#b3621a" });
        else {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            oval(g, x + Math.cos(a) * 17, y + Math.sin(a) * 17, 12, 7.5, "#fffaf0", a);
          }
          oval(g, x, y, 10, 10, "#ea8a2a");
        }
        g.strokeStyle = "rgba(196,150,60,0.4)";
        for (const s of [-1, 1]) oval(g, x + s * 12, y + 96, 12, 5, "rgba(110,150,60,0.75)", s * 0.6);
      }
  });

const moonPaperArt = () =>
  canvasTexture(768, 768, (g) => {
    g.fillStyle = "#4557a3";
    g.fillRect(0, 0, 768, 768);
    g.fillStyle = "rgba(120,140,220,0.16)";
    for (let i = 0; i < 4; i++) g.fillRect(i * 192, 0, 96, 768);
    const rnd = seeded(9);
    for (let i = 0; i < 90; i++) oval(g, rnd() * 768, rnd() * 768, 2.2, 2.2, `rgba(226,234,255,${0.35 + rnd() * 0.5})`);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const [x, y] = [c * 192 + 48 + (r % 2) * 96, r * 192 + 96];
        if ((r + c) % 2) moonArt(g, x, y, 30, { body: "#f5ecc0", line: "#c9bd84", face: false });
        else drawStar(g, x, y, 25, "#dbe4ff");
        drawStar(g, x + 58, y + 78, 10, "#a9b9f0");
        drawStar(g, x - 52, y + 104, 8, "#c4d0fa");
      }
  });

/* ───────────── 벽 ───────────── */

interface Hole {
  x: number;
  w: number;
  y0: number;
  y1: number;
}

/** 구멍 뚫린 벽 (구멍이 없으면 통짜). 무늬는 벽 좌표 기준으로 이어진다 */
function holedWall(paper: THREE.Material, holes: Hole[], dado: THREE.Material, rail: THREE.Material) {
  const g = new THREE.Group();
  const k = new Kit();
  const plane = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return;
    const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    const p = geo.getAttribute("position");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
    geo.userData.worldUv = true;
    k.add(geo);
  };
  const segment = (a: number, b: number) => {
    plane(a, b, 0, HEIGHT);
    // 문틀 옆에서는 문틀 밑으로 숨을 만큼만 (끝이 문틀 위로 삐져나오지 않게)
    const [x0, x1] = [a > -HALF ? a + 0.085 : a, b < HALF ? b - 0.085 : b];
    const w = x1 - x0;
    if (w < 0.1) return;
    g.add(wainscot(w, 0.86, Math.max(1, Math.round(w / 0.88)), dado).translateX((x0 + x1) / 2));
    g.add(strip(w, [[0, 0.894], [0.03, 0.897], [0.037, 0.908], [0.03, 0.92], [0, 0.924]], rail).translateX((x0 + x1) / 2));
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
  const wall = k.mesh(paper);
  wall.castShadow = false;
  g.add(wall, strip(HALF * 2, cornice(HEIGHT), dado), strip(HALF * 2, [[0, HEIGHT - 0.162], [0.02, HEIGHT - 0.158], [0.024, HEIGHT - 0.15], [0.018, HEIGHT - 0.142], [0, HEIGHT - 0.14]], rail));
  return g;
}

/* ───────────── 물건 도우미 ───────────── */

/** 해나 달 그림이 든 둥근 판. 앞이 +z */
function medallion(kind: Side, r: number, rim: THREE.Material, bg: string, lit = false) {
  const g = new THREE.Group();
  const ring = turned([[0, 0], [r * 1.07, 0], [r * 1.12, r * 0.05], [r * 1.06, r * 0.15], [r * 0.99, r * 0.12], [r * 0.97, r * 0.07], [0, r * 0.07]], rim, 44);
  ring.rotation.x = Math.PI / 2;
  const tex = canvasTexture(384, 384, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 384, 384);
    if (kind === "sun") sunArt(c, 192, 192, 176);
    else {
      moonArt(c, 170, 192, 118);
      drawStar(c, 268, 128, 26, "#fff3bd");
      drawStar(c, 292, 222, 17, "#dfe6ff");
    }
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 44), lit ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : mat("#ffffff", { map: tex, roughness: 0.4 }));
  face.position.z = r * 0.075;
  g.add(ring, face);
  return g;
}

/** 촛대에 꽂는 초. 심지 끝에 색이 다른 불꽃이 붙는다 */
function candle(color: string, h: number) {
  const g = new THREE.Group();
  const wax = new Kit();
  wax.add(lathe([[0, 0], [0.021, 0], [0.0215, h * 0.9], [0.019, h * 0.97], [0.012, h * 0.98], [0, h * 0.955]], 22));
  for (const [a, len] of [[0.4, 0.05], [2.2, 0.032], [4.3, 0.062]]) wax.add(rod([Math.cos(a) * 0.0205, h * 0.955, Math.sin(a) * 0.0205], [Math.cos(a) * 0.0225, h * 0.955 - len, Math.sin(a) * 0.0225], 0.0035, 0.0055, 8)).add(new THREE.SphereGeometry(0.006, 10, 8), place(Math.cos(a) * 0.0222, h * 0.955 - len, Math.sin(a) * 0.0222));
  g.add(wax.mesh(mat("#fbf6ea", { surface: false, roughness: 0.55 })), box(0.003, 0.016, 0.003, mat("#2a2020", { surface: false }), 0, h * 0.97, 0, 0.001));
  const fire = flame(1.75, color, color);
  fire.position.y = h * 0.98;
  g.add(fire);
  return { g, fire };
}

/** 벽에 붙은 레버. 받침에 원반을 끼워야 움직인다 */
function makeLever(side: Side) {
  const sun = side === "sun";
  const g = hotspot(new THREE.Group(), "lever", { side });
  const metal = sun ? brass() : silver();
  g.add(box(0.4, 1.0, 0.04, sun ? darkOak() : plumDark(), 0, 1.15, 0.02, 0.012), moulding(0.3, 0.9, PROFILE.bead, metal, false, 0.9).translateY(1.15).translateZ(0.038));
  g.add(rivets([-0.172, 0.172].flatMap((x) => [0.685, 1.615].map((y) => [x, y, 0.04] as V3)), 0.012, metal));
  // 레버가 오르내리는 홈
  g.add(box(0.11, 0.6, 0.014, metal, 0, 1.2, 0.042, 0.005), box(0.046, 0.53, 0.014, mat("#241c22", { surface: false, roughness: 0.7 }), 0, 1.2, 0.0445, 0.002));
  // 원반 구멍
  const socket = turned([[0.118, 0], [0.12, 0.012], [0.108, 0.02], [0.1, 0.014], [0.098, 0]], metal, 40);
  socket.rotation.x = Math.PI / 2;
  socket.position.set(0, 0.775, 0.039);
  const well = new THREE.Mesh(new THREE.CircleGeometry(0.1, 36), mat("#241c22", { surface: false, roughness: 0.7 }));
  well.position.set(0, 0.775, 0.0415);
  // 구멍 바닥에 어떤 원반이 맞는지 흐릿하게 새겨져 있다
  const mark = new THREE.Mesh(new THREE.CircleGeometry(0.08, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, map: canvasTexture(192, 192, (c) => (sun ? sunArt(c, 96, 96, 88, { body: "#8d7450", ray: "#8d7450", line: "#c9ab74", face: false }) : moonArt(c, 96, 96, 72, { body: "#6f78a8", line: "#aab4e4", face: false }))) }));
  mark.position.set(0, 0.775, 0.0422);
  const diskG = new THREE.Group();
  const disk = medallion(side, 0.086, sun ? brass() : silver(), sun ? "#fff1c9" : "#3f4f98");
  disk.position.set(0, 0.775, 0.042);
  diskG.add(disk);
  g.add(socket, well, mark, diskG);
  // 손잡이 (x축으로 돈다: 0.5 = 위, 2.5 = 아래)
  const arm = new THREE.Group();
  arm.position.set(0, 1.2, 0.06);
  const ak = new Kit();
  ak.add(rod([0, 0, 0], [0, 0.34, 0], 0.0165, 0.0135, 18)).add(new THREE.CylinderGeometry(0.036, 0.036, 0.075, 26), place(0, 0, 0, [0, 0, Math.PI / 2])).add(new THREE.SphereGeometry(0.02, 16, 12), place(0, 0.345, 0));
  arm.add(ak.mesh(silver()));
  arm.add(turned([[0, 0.34], [0.02, 0.342], [0.026, 0.355], [0.022, 0.375], [0.03, 0.4], [0.042, 0.43], [0.046, 0.455], [0.038, 0.485], [0.02, 0.5], [0, 0.503]], mat(sun ? "#e0583c" : "#e58fb0", { surface: false, roughness: 0.25 }), 30));
  arm.rotation.x = 0.5;
  g.add(arm);
  // 레버를 눌러 두는 나무 조각
  const cut = new THREE.Shape();
  cut.moveTo(-0.045, 0.06);
  cut.lineTo(0.045, 0.06);
  cut.lineTo(0.014, -0.08);
  cut.lineTo(-0.014, -0.08);
  const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(cut, { depth: 0.06, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), oak());
  wedge.position.set(0, 1.02, 0.05);
  wedge.castShadow = true;
  g.add(wedge);
  g.add(hitBox(0.5, 1.1, 0.45, 0, 1.15, 0.2));
  return { g, arm, diskG, wedge };
}

/** 가운데 큰 쌍여닫이 문 (벽 local 좌표). 왼쪽 문짝엔 해, 오른쪽 문짝엔 달 */
function makeDoor(side: Side) {
  const sun = side === "sun";
  const g = hotspot(new THREE.Group(), "midDoor", { side });
  const metal = sun ? brass() : silver();
  const [frame, inset] = sun
    ? [mat("#f0a23a", { surface: "wood", roughness: 0.4 }), mat("#ffc75c", { surface: "wood", roughness: 0.4 })]
    : [mat("#5468c8", { surface: "wood", roughness: 0.4 }), mat("#7488e4", { surface: "wood", roughness: 0.4 })];
  const leaves = ([-1, 1] as const).map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set((s * DOOR.w) / 2, 0, -0.012);
    const w = DOOR.w / 2 - 0.003;
    const leaf = doorLeaf(w, DOOR.h - 0.008, 0.04, frame, inset, [[0.5, 0.235, 0.7, 0.32], [0.5, 0.885, 0.7, 0.13]]);
    if (s > 0) leaf.position.x = -w;
    const badge = medallion(s < 0 ? "sun" : "moon", 0.205, metal, s < 0 ? "#fff1c9" : "#3f4f98");
    badge.position.set((-s * w) / 2, 1.42, 0.02);
    const trim = new Kit();
    for (const y of [1.12, 1.72]) trim.box(w - 0.12, 0.016, 0.01, (-s * w) / 2, y, 0.022);
    for (const y of [0.28, 1.15, 2.02]) trim.add(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 14), place(-s * 0.004, y, 0.024));
    pivot.add(leaf, badge, trim.mesh(metal));
    g.add(pivot);
    return pivot;
  });
  // 문이 열린 뒤에도 문틀 안을 눌러 건너갈 수 있게
  g.add(hitBox(DOOR.w, DOOR.h, 0.02, 0, DOOR.h / 2, 0.0));
  return { g, leaves };
}

/** 벽을 따라 늘어뜨린 줄. 매달 자리마다 hang(k, 자리, 순서) 를 부른다 */
function garland(x0: number, x1: number, y: number, drop: number, spans: number, per: number, wire: THREE.Material, hang: (at: V3, i: number) => void) {
  const k = new Kit();
  const span = (x1 - x0) / spans;
  let n = 0;
  for (let s = 0; s < spans; s++) {
    const at = (t: number): V3 => [x0 + span * (s + t), y - drop * (1 - (2 * t - 1) ** 2), 0.05];
    k.add(pipe(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.004, 28, 6));
    for (let i = 0; i < per; i++) hang(at((i + 0.5) / per), n++);
  }
  for (let s = 0; s <= spans; s++) k.add(new THREE.SphereGeometry(0.011, 10, 8), place(x0 + span * s, y, 0.045));
  const m = k.mesh(wire);
  m.userData.noPick = true;
  return m;
}

export function createTwins3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#2a3158");
  scene.add(new THREE.HemisphereLight("#fbfaff", "#a09cb8", 0.7));

  const sunRoom = new THREE.Group();
  sunRoom.position.x = SUN_X;
  const moonRoom = new THREE.Group();
  moonRoom.position.x = MOON_X;
  scene.add(sunRoom, moonRoom);

  // 조명: 낮은 따뜻하고 밝게, 밤은 푸르지만 물건은 잘 보이게
  const sunLight = new THREE.PointLight("#fff0cc", 7, 7.5, 1.2);
  sunLight.position.set(0, 2.75, 0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.002;
  sunRoom.add(sunLight);
  const moonLight = new THREE.PointLight("#c9d4ff", 6.5, 7.5, 1.3);
  moonLight.position.set(0, 2.75, 0);
  moonRoom.add(moonLight);

  // 바닥·천장
  const sunFloor = planks({ tones: ["#dba25c", "#cf9450", "#e4b06e", "#c68a46"], width: 0.17, length: 1.75, wear: 0.6, roughness: 0.42, seed: 3 });
  const moonFloor = planks({ tones: ["#6474bc", "#5969ae", "#7081c8", "#505fa2"], width: 0.17, length: 1.75, wear: 0.6, roughness: 0.42, seed: 8 });
  const sunCeil = mat("#fff6e2", { surface: "plaster", roughness: 0.95 });
  const moonCeil = printed(canvasTexture(1024, 1024, (g) => {
    g.fillStyle = "#5a70cc";
    g.fillRect(0, 0, 1024, 1024);
    const rnd = seeded(4);
    for (let i = 0; i < 260; i++) oval(g, rnd() * 1024, rnd() * 1024, 1.6, 1.6, "rgba(230,236,255,0.8)");
    for (let i = 0; i < 60; i++) drawStar(g, rnd() * 1024, rnd() * 1024, 6 + rnd() * 10, i % 3 ? "#dbe4ff" : "#fff1b8");
    moonArt(g, 512, 512, 90);
  }), [HALF * 2, HALF * 2], { relief: 0.2, grain: 0.4 });
  for (const [room, floorMat, ceil] of [[sunRoom, sunFloor, sunCeil], [moonRoom, moonFloor, moonCeil]] as [THREE.Group, THREE.Material, THREE.Material][]) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), ceil);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = HEIGHT;
    room.add(floor, ceiling);
  }
  // 문턱 (두 방 사이 벽 두께만큼)
  scene.add(box(0.2, 0.02, DOOR.w, darkOak(), 0, 0.01, 0));
  scene.add(box(0.2, 0.02, HATCH.w, darkOak(), 0, HATCH.y0 - 0.01, HATCH_Z));
  // 둥근 깔개: 해바라기 무늬와 달밤 무늬
  const disc = (g: C2D, W: number, r: number, color: string) => oval(g, W / 2, W / 2, (W / 2) * r, (W / 2) * r, color);
  const sunRug = makeRug(2.6, 2.6, (g, W) => {
    disc(g, W, 1, "#fff0c8");
    disc(g, W, 0.95, "#ef8d43");
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      oval(g, W / 2 + Math.cos(a) * W * 0.335, W / 2 + Math.sin(a) * W * 0.335, W * 0.1, W * 0.036, i % 2 ? "#ffd257" : "#ffe08a", a);
    }
    disc(g, W, 0.44, "#fff0c8");
    sunArt(g, W / 2, W / 2, W * 0.2);
  }, { fringe: "#d97a35", round: true });
  const moonRug = makeRug(2.6, 2.6, (g, W) => {
    disc(g, W, 1, "#cfd9ff");
    disc(g, W, 0.95, "#3d4d9c");
    disc(g, W, 0.62, "#cfd9ff");
    disc(g, W, 0.6, "#5568bf");
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      drawStar(g, W / 2 + Math.cos(a) * W * 0.39, W / 2 + Math.sin(a) * W * 0.39, W * (i % 2 ? 0.03 : 0.045), i % 2 ? "#dfe6ff" : "#ffeeb0");
    }
    moonArt(g, W / 2, W / 2, W * 0.17);
  }, { fringe: "#33418a", round: true });
  for (const [room, r] of [[sunRoom, sunRug], [moonRoom, moonRug]]) {
    r.traverse((o) => (o.userData.noPick = true));
    room.add(r);
  }

  /* ── 벽 ── */
  const sunPaper = printed(sunPaperArt(), [0.96, 0.96], { relief: 0.3, grain: 0.5, roughness: 0.8 });
  const moonPaper = printed(moonPaperArt(), [0.96, 0.96], { relief: 0.3, grain: 0.5, roughness: 0.8 });
  const sunDado = cream();
  const sunRail = brass();
  const moonDado = mat("#7383c9", { surface: "paint", roughness: 0.45 });
  const moonRail = silver();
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
  // 낮의 방엔 알록달록한 깃발, 밤의 방엔 꼬마전구
  for (const name of ["east", "south"] as WallName[]) {
    const flags = new Kit();
    const tones = ["#ff8f63", "#ffce4d", "#86cc7c", "#6dbdea", "#f79abb"];
    const string = garland(-3.36, 3.36, 2.79, 0.13, 4, 8, mat("#d9a85a", { surface: false }), ([x, y, z], i) => flags.add(new THREE.CircleGeometry(0.092, 3, -Math.PI / 2), place(x, y - 0.045, z), tones[i % 5]));
    const m = flags.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }));
    m.userData.noPick = true;
    sunWalls[name].add(string, m);
  }
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, toneMapped: false });
  const bulbSoft = new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const name of ["east", "south", "west"] as WallName[]) {
    const bulbs = new Kit();
    const soft = new Kit();
    const caps = new Kit();
    const string = garland(-3.36, 3.36, 2.79, 0.13, 4, 6, mat("#8791c4", { surface: false }), ([x, y, z], i) => {
      const tone = ["#fff0ae", "#ffd6ea", "#cfe6ff"][i % 3];
      caps.add(new THREE.CylinderGeometry(0.008, 0.01, 0.018, 10), place(x, y - 0.009, z));
      bulbs.add(new THREE.SphereGeometry(0.019, 12, 10), place(x, y - 0.034, z).multiply(new THREE.Matrix4().makeScale(1, 1.25, 1)), tone);
      soft.add(new THREE.SphereGeometry(0.05, 12, 10), place(x, y - 0.034, z), tone);
    });
    for (const m of [bulbs.mesh(bulbMat), soft.mesh(bulbSoft), caps.mesh(moonRail)]) {
      m.castShadow = m.receiveShadow = false;
      m.userData.noPick = true;
      moonWalls[name].add(m);
    }
    moonWalls[name].add(string);
  }

  /* ── 가운데 벽: 문틀 두께, 통로, 큰 문, 레버 ── */
  // 벽 사이 틈(world x -0.1 ~ 0.1)을 막는 문틀 (월드 좌표)
  const jambs = new Kit();
  for (const s of [-1, 1]) {
    jambs.box(0.2, DOOR.h, 0.05, 0, DOOR.h / 2, s * (DOOR.w / 2 + 0.025));
    jambs.box(0.2, HATCH.y1 - HATCH.y0, 0.05, 0, (HATCH.y0 + HATCH.y1) / 2, HATCH_Z + s * (HATCH.w / 2 + 0.025));
  }
  jambs.box(0.2, 0.05, DOOR.w + 0.1, 0, DOOR.h + 0.025, 0).box(0.2, 0.05, HATCH.w + 0.1, 0, HATCH.y1 + 0.025, HATCH_Z);
  scene.add(jambs.mesh(darkOak()));

  const sunEast = sunWalls.east;
  const moonWest = moonWalls.west;
  sunEast.add(moulding(DOOR.w, DOOR.h, PROFILE.casing, oak(), true).translateY(DOOR.h / 2));
  moonWest.add(moulding(DOOR.w, DOOR.h, PROFILE.casing, plum(), true).translateY(DOOR.h / 2));
  // 통로 테두리 + 누르는 영역 (각자 자기 방 쪽)
  for (const [wall, x, side, frameMat] of [
    [sunEast, HATCH_Z, "sun", darkOak()],
    [moonWest, -HATCH_Z, "moon", plumDark()],
  ] as [THREE.Group, number, Side, THREE.Material][]) {
    const h = hotspot(new THREE.Group(), "hatch", { side });
    const cy = (HATCH.y0 + HATCH.y1) / 2;
    h.add(moulding(HATCH.w, HATCH.y1 - HATCH.y0, PROFILE.casing, frameMat, false, 0.8).translateY(cy).translateZ(0.018));
    // 위로 젖혀 둔 작은 문짝
    const flap = new Kit();
    flap.box(HATCH.w - 0.04, 0.03, 0.2, 0, HATCH.y1 - 0.02, -0.1);
    h.add(flap.mesh(frameMat));
    h.add(hitBox(HATCH.w, HATCH.y1 - HATCH.y0, 0.04, 0, cy, 0));
    h.position.x = x;
    wall.add(h);
  }
  const sunDoor = makeDoor("sun");
  sunEast.add(sunDoor.g);
  const moonDoor = makeDoor("moon");
  moonWest.add(moonDoor.g);

  const sunLever = makeLever("sun");
  sunLever.g.position.set(LEVER_Z, 0, 0.03); // 낮의 동쪽 벽: local x = world z
  sunEast.add(sunLever.g);
  const moonLever = makeLever("moon");
  moonLever.g.position.set(-LEVER_Z, 0, 0.03); // 밤의 서쪽 벽: local x = -world z
  moonWest.add(moonLever.g);

  const photoTex = (flip: boolean) =>
    canvasTexture(1000, 760, (g) => {
      if (flip) {
        g.translate(1000, 0);
        g.scale(-1, 1);
      }
      g.scale(2, 2);
      const day = g.createLinearGradient(0, 0, 0, 380);
      day.addColorStop(0, "#8fd0f5");
      day.addColorStop(1, "#e6f5e6");
      g.fillStyle = day;
      g.fillRect(0, 0, 250, 380);
      sunArt(g, 58, 62, 46);
      g.fillStyle = "#8cc76c";
      g.fillRect(0, 322, 250, 58);
      const night = g.createLinearGradient(0, 0, 0, 380);
      night.addColorStop(0, "#2f3e86");
      night.addColorStop(1, "#7583c8");
      g.fillStyle = night;
      g.fillRect(250, 0, 250, 380);
      moonArt(g, 440, 62, 32);
      for (const [x, y, r] of [[300, 44, 9], [360, 90, 7], [396, 34, 6], [470, 150, 8], [330, 160, 6]]) drawStar(g, x, y, r, "#fff1b8");
      g.fillStyle = "#5b6cb4";
      g.fillRect(250, 322, 250, 58);
      // 두 방 사이의 문
      g.fillStyle = "#a5683a";
      g.fillRect(226, 14, 48, 366);
      g.fillStyle = "#cf9556";
      g.fillRect(233, 14, 14, 366);
      g.fillRect(253, 14, 14, 366);
      childArt(g, 150, 366, 1.72, "#ffcf3d", "#6b3f24", "sun");
      childArt(g, 352, 366, 1.72, "#3a4a9a", "#6b3f24", "moon");
    });
  const sunPhoto = hotspot(picture(0.5, 0.38, mat("#ffffff", { map: photoTex(false), roughness: 0.6 }), brass(), PROFILE.gilt, 0.6), "sunPhoto");
  sunPhoto.position.set(HATCH_Z, 1.75, 0);
  sunEast.add(sunPhoto);
  const moonPhoto = hotspot(picture(0.5, 0.38, mat("#ffffff", { map: photoTex(true), roughness: 0.6 }), silver(), PROFILE.gilt, 0.6), "moonPhoto");
  moonPhoto.position.set(-HATCH_Z, 1.75, 0);
  moonWest.add(moonPhoto);

  /* ══════════════ 낮의 방 ══════════════ */

  /* ── 낮 · 북쪽: 책상, 해 램프, 쌍둥이 문, 해바라기 ── */
  const sunNorth = sunWalls.north;
  const desk = hotspot(new THREE.Group(), "desk");
  const dk = new Kit();
  dk.box(1.4, 0.042, 0.66, 0, 0.784, 0.33).box(1.24, 0.17, 0.02, 0, 0.675, 0.06).box(0.66, 0.018, 0.02, 0, 0.754, 0.592).box(0.66, 0.016, 0.02, 0, 0.594, 0.592);
  for (const s of [-1, 1]) dk.box(0.02, 0.17, 0.52, s * 0.61, 0.675, 0.325).box(0.3, 0.17, 0.02, s * 0.475, 0.675, 0.592).add(mouldingGeometry(0.2, 0.08, PROFILE.bead, false, 0.6), place(s * 0.475, 0.675, 0.601));
  desk.add(dk.mesh(oak()));
  for (const [x, z] of [[-0.61, 0.07], [0.61, 0.07], [-0.61, 0.59], [0.61, 0.59]]) desk.add(turnedLeg(0.765, 0.042, oak()).translateX(x).translateZ(z));
  const drawer = new THREE.Group();
  drawer.add(box(0.63, 0.142, 0.026, mat("#e2ab68", { surface: "wood", roughness: 0.4 }), 0, 0.675, 0.603, 0.006));
  const tray = new Kit();
  tray.box(0.6, 0.012, 0.5, 0, 0.615, 0.34).box(0.012, 0.1, 0.5, -0.294, 0.665, 0.34).box(0.012, 0.1, 0.5, 0.294, 0.665, 0.34).box(0.6, 0.1, 0.012, 0, 0.665, 0.096);
  drawer.add(tray.mesh(mat("#eac795", { surface: "wood", roughness: 0.6 })));
  drawer.add(box(0.122, 0.122, 0.014, brass(), 0, 0.675, 0.6205, 0.004));
  const compass = new THREE.Mesh(new THREE.PlaneGeometry(0.106, 0.106), mat("#ffffff", { map: arrowPad("#fff1cc"), roughness: 0.45 }));
  compass.position.set(0, 0.675, 0.6282);
  const knobKit = new Kit();
  for (const s of [-1, 1]) knobKit.add(lathe([[0, 0], [0.009, 0], [0.008, 0.012], [0.017, 0.02], [0.018, 0.028], [0.01, 0.035], [0, 0.036]], 18), place(s * 0.2, 0.675, 0.615, [Math.PI / 2, 0, 0]));
  drawer.add(compass, knobKit.mesh(brass()));
  desk.add(drawer);
  // 그리다 만 해 그림과 크레용, 연필꽂이
  const sketch = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.26), mat("#ffffff", { roughness: 0.9, map: canvasTexture(720, 520, (g) => {
    g.fillStyle = "#fffaf0";
    g.fillRect(0, 0, 720, 520);
    g.save();
    g.beginPath();
    g.rect(0, 0, 372, 520);
    g.clip();
    sunArt(g, 372, 262, 200, { line: "#c9762a" });
    g.restore();
    // 나머지 반은 연필 선만
    g.strokeStyle = "#b9a88e";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(372, 262, 120, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    for (let i = -3; i <= 3; i++) {
      const a = (i / 8) * Math.PI;
      g.beginPath();
      g.moveTo(372 + Math.cos(a) * 140, 262 + Math.sin(a) * 140);
      g.lineTo(372 + Math.cos(a) * 192, 262 + Math.sin(a) * 192);
      g.stroke();
    }
  }) }));
  sketch.rotation.set(-Math.PI / 2, 0, 0.14);
  sketch.position.set(-0.28, 0.8075, 0.36);
  sketch.receiveShadow = true;
  const crayons = new Kit();
  [["#ff8a3d", -0.03, 0.44, 0.5], ["#ffd23f", 0.02, 0.36, -0.7], ["#e8504a", 0.05, 0.48, 1.1], ["#5bb0e8", -0.5, 0.52, 0.2]].forEach(([c, x, z, a]) => {
    const [cx, cz, t] = [x as number, z as number, a as number];
    crayons.add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.07, 12), place(cx, 0.8145, cz, [Math.PI / 2, 0, t]), c as string).add(new THREE.ConeGeometry(0.0075, 0.016, 12), place(cx - Math.sin(t) * 0.043, 0.8145, cz + Math.cos(t) * 0.043, [Math.PI / 2, 0, t]), c as string);
  });
  ["#e8504a", "#5bb0e8", "#58b368", "#f4a63a"].forEach((c, i) => {
    const [x, z] = [0.47 + Math.cos(i * 1.7) * 0.02, 0.24 + Math.sin(i * 1.7) * 0.02];
    crayons.add(rod([x, 0.82, z], [x + Math.cos(i * 1.7) * 0.03, 1.0 - i * 0.012, z + Math.sin(i * 1.7) * 0.03], 0.0052, 0.0052, 8), null, c);
  });
  desk.add(sketch, crayons.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.55 })));
  desk.add(turned([[0, 0.805], [0.04, 0.805], [0.043, 0.81], [0.045, 0.9], [0.042, 0.902], [0.039, 0.89], [0.038, 0.82], [0, 0.818]], mat("#7cc0e6", { surface: false, roughness: 0.25 }), 28).translateX(0.47).translateZ(0.24));
  desk.add(hitBox(1.42, 0.95, 0.72, 0, 0.47, 0.34));
  desk.position.set(-1.9, 0, 0);
  sunNorth.add(desk);

  // 해 모양 벽 램프
  const sunLamp = hotspot(new THREE.Group(), "sunLamp");
  const rayKit = new Kit();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const long = i % 2 === 0;
    rayKit.add(new THREE.ConeGeometry(0.026, long ? 0.105 : 0.07, 4), place(Math.cos(a) * (long ? 0.182 : 0.168), Math.sin(a) * (long ? 0.182 : 0.168), 0.045, [0, 0, a - Math.PI / 2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.45)));
  }
  const rayMat = mat("#e9b450", { surface: false, metalness: 0.45, roughness: 0.32 });
  const lampOff = medallion("sun", 0.122, brass(), "#f3d592");
  const lampOn = medallion("sun", 0.122, brass(), "#fff3b0", true);
  for (const m of [lampOff, lampOn]) {
    m.position.z = 0.04;
    m.scale.setScalar(1.02);
  }
  const lampHalo = halo("#ffd873", 1.1, 0.6);
  lampHalo.position.z = 0.12;
  lampOn.add(lampHalo);
  sunLamp.add(rayKit.mesh(rayMat), lampOff, lampOn);
  const lampArm = new Kit();
  lampArm.add(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 36), place(0, 0, 0.018, [Math.PI / 2, 0, 0])).add(rod([0, -0.12, 0.03], [0, -0.29, 0.03], 0.013, 0.013, 14)).add(new THREE.SphereGeometry(0.02, 16, 12), place(0, -0.27, 0.032));
  sunLamp.add(lampArm.mesh(brass()), dialWheels([..."ABCD"], 0.075, brass()).translateY(-0.345).translateZ(0.035));
  const sunLampLight = new THREE.PointLight("#ffd27a", 0, 3, 1.5);
  sunLampLight.position.set(0, 0, 0.3);
  sunLamp.add(sunLampLight);
  sunLamp.add(hitBox(0.5, 0.75, 0.15, 0, -0.1, 0.06));
  sunLamp.position.set(-1.05, 1.75, 0);
  sunNorth.add(sunLamp);

  // 쌍둥이 탈출문
  const exitDoor = hotspot(new THREE.Group(), "exitDoor");
  exitDoor.add(moulding(EXIT.w, EXIT.h, PROFILE.casing, oak(), true, 1.05).translateY(EXIT.h / 2));
  const exitFrame = new Kit();
  for (const s of [-1, 1]) exitFrame.box(0.05, EXIT.h, 0.24, s * (EXIT.w / 2 + 0.025), EXIT.h / 2, -0.12);
  exitFrame.box(EXIT.w + 0.1, 0.05, 0.24, 0, EXIT.h + 0.025, -0.12).box(EXIT.w, 0.02, 0.3, 0, 0.01, -0.13).box(1.02, 0.3, 0.05, 0, 2.69, 0.025);
  exitDoor.add(exitFrame.mesh(oak()), moulding(0.95, 0.23, PROFILE.bead, brass(), false, 0.8).translateY(2.69).translateZ(0.049));
  const exitWood = mat("#e98a4a", { surface: "wood", roughness: 0.4 });
  const exitInset = mat("#ffb273", { surface: "wood", roughness: 0.4 });
  const exitLeaves = ([-1, 1] as const).map((s) => {
    const p = new THREE.Group();
    p.position.set((s * EXIT.w) / 2, 0, -0.01);
    const w = EXIT.w / 2 - 0.003;
    const leaf = doorLeaf(w, EXIT.h - 0.01, 0.05, exitWood, exitInset, [[0.5, 0.235, 0.68, 0.34], [0.5, 0.7, 0.68, 0.46]]);
    if (s > 0) leaf.position.x = -w;
    p.add(leaf, doorKnob(brass(), false).translateX(-s * (w - 0.055)).translateY(1.08).translateZ(0.025));
    const pins = new Kit();
    for (const y of [0.3, 1.2, 2.1]) pins.add(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 14), place(-s * 0.003, y, 0.03));
    p.add(pins.mesh(brass()));
    exitDoor.add(p);
    return p;
  });
  // 문 너머: 햇살 가득한 언덕
  const beyond = new THREE.Group();
  const hills = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), new THREE.MeshBasicMaterial({ map: dayView(1150, 900, { sun: [0.5, 0.25, 0.085], seed: 14 }), toneMapped: false }));
  hills.position.set(0, 1.62, -2.3);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.1), mat("#9ad873", { surface: "leaf", roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.004, -1.27);
  const blooms = new Kit();
  const br = seeded(6);
  for (let i = 0; i < 26; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (0.32 + br() * 0.7), -0.45 - br() * 1.5];
    const h = 0.08 + br() * 0.1;
    blooms.add(rod([x, 0, z], [x, h, z], 0.005, 0.005, 5), null, "#5a9a48");
    for (let k = 0; k < 5; k++) blooms.add(new THREE.SphereGeometry(0.02, 8, 6), place(x + Math.cos(k * 1.257) * 0.024, h, z + Math.sin(k * 1.257) * 0.024).multiply(new THREE.Matrix4().makeScale(1, 0.5, 1)), ["#ff8fa8", "#ffffff", "#c89af2"][i % 3]);
    blooms.add(new THREE.SphereGeometry(0.014, 8, 6), place(x, h + 0.007, z), "#ffc23a");
  }
  beyond.add(hills, grass, blooms.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.8 })));
  beyond.traverse((o) => (o.userData.noPick = true));
  exitDoor.add(beyond);
  // 문 위의 두 등
  const emblems = (["sun", "moon"] as const).map((kind, i) => {
    const off = medallion(kind, 0.105, brass(), kind === "sun" ? "#c9b48a" : "#8b91b5");
    const on = medallion(kind, 0.105, brass(), kind === "sun" ? "#fff0a0" : "#5468c8", true);
    const shine = halo(kind === "sun" ? "#ffd45e" : "#cfe0ff", 0.62, 0.65);
    shine.position.z = 0.06;
    on.add(shine);
    for (const m of [off, on]) {
      m.position.set(i ? 0.3 : -0.3, 2.69, 0.05);
      exitDoor.add(m);
    }
    return { off, on };
  });
  const exitLight = new THREE.PointLight("#fff2c0", 0, 5, 1.2);
  exitLight.position.set(0, 1.4, 0.6);
  exitDoor.add(exitLight);
  exitDoor.position.x = EXIT.x;
  sunNorth.add(exitDoor);

  // 해바라기 화분
  const sunflowers = hotspot(new THREE.Group(), "sunflowers");
  sunflowers.add(pot(0.3, 0.46, "#d96b45"));
  const green = new Kit();
  const petals = new Kit();
  const seeds = new Kit();
  const fr = seeded(31);
  SUNFLOWER_TAGS.forEach((t, i) => {
    const x = -0.27 + i * 0.27;
    const y = 1.18 + (i % 2) * 0.24;
    green.add(pipe([[x * 0.3, 0.4, 0], [x * 0.62, 0.7, 0], [x, y - 0.14, -0.03], [x, y, -0.005]], 0.0125, 24, 8), null, "#6aa844");
    for (const [h, s] of [[0.36, 1], [0.52, -1], [0.74, 1]]) {
      const at = 0.4 + (y - 0.4) * h;
      const px = x * (0.3 + 0.7 * h);
      green.add(leafGeometry(0.21, 0.17, 0.8, 0.22, "heart"), place(px, at, 0, [0.35, s * 1.1, s * -1.05]), ["#5f9e3e", "#74b64e", "#83c45a"][(i + (s > 0 ? 1 : 0)) % 3]);
    }
    const head = place(x, y, 0.015, [-0.1, (i - 1) * 0.16, 0]);
    const out = (a: number, d: number, tilt: number) => head.clone().multiply(place(0, 0, 0, [0, 0, a])).multiply(place(0, d, 0, [tilt, 0, 0]));
    for (let k = 0; k < 17; k++) petals.add(leafGeometry(0.105, 0.047, 0.35, 0.18), out((k / 17) * Math.PI * 2, 0.052, 0.02), ["#ffc21f", "#ffb312"][k % 2]);
    for (let k = 0; k < 15; k++) petals.add(leafGeometry(0.088, 0.042, 0.4, 0.18), out((k / 15) * Math.PI * 2 + 0.12, 0.05, 0.3).multiply(place(0, 0, 0.006)), ["#ffd84d", "#ffcb33"][k % 2]);
    for (let k = 0; k < 9; k++) green.add(leafGeometry(0.075, 0.035, 0.3, 0.1), out((k / 9) * Math.PI * 2, 0.045, -0.2).multiply(place(0, 0, -0.012)), "#5f9e3e");
    seeds.add(new THREE.SphereGeometry(0.07, 26, 14), head.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 0.42)), "#6b3d18");
    for (let k = 0; k < 44; k++) {
      const [a, d] = [k * 2.39996, Math.sqrt((k + 0.5) / 44)];
      seeds.add(new THREE.SphereGeometry(0.0062, 6, 5), head.clone().multiply(place(Math.cos(a) * d * 0.063, Math.sin(a) * d * 0.063, Math.sqrt(Math.max(0.05, 1 - d * d * 0.85)) * 0.0295)), d < 0.45 ? "#a8733a" : fr() < 0.5 ? "#4c2a10" : "#7c4a20");
    }
    // 줄기에 매단 번호 꼬리표
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.12), mat("#ffffff", { roughness: 0.85, map: canvasTexture(260, 240, (g) => {
      g.fillStyle = "#fffbef";
      g.fillRect(0, 0, 260, 240);
      g.strokeStyle = "#d98a3a";
      g.lineWidth = 12;
      g.strokeRect(12, 12, 236, 216);
      g.fillStyle = "#3a2814";
      g.font = "bold 178px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(t.n), 130, 130);
    }) }));
    tag.position.set(x, y - 0.29, 0.045);
    tag.rotation.z = (i - 1) * 0.07;
    seeds.add(rod([x, y - 0.16, 0], [x - 0.03, y - 0.232, 0.044], 0.0025, 0.0025, 5), null, "#c9a26a").add(rod([x, y - 0.16, 0], [x + 0.03, y - 0.232, 0.044], 0.0025, 0.0025, 5), null, "#c9a26a");
    sunflowers.add(tag);
  });
  sunflowers.add(green.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 })), petals.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 })), seeds.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.75 })));
  sunflowers.add(hitBox(0.85, 1.75, 0.6, 0, 0.87, 0));
  sunflowers.position.set(2.0, 0, 0.45);
  sunNorth.add(sunflowers);

  /* ── 낮 · 남쪽: 거울 속 부엉이 그림, 흔들의자, 해시계, 책장 ── */
  const sunSouth = sunWalls.south;
  const owlPaintTex = canvasTexture(1120, 1050, (g) => {
    g.scale(3.5, 3.5);
    const sky = g.createLinearGradient(0, 0, 0, 262);
    sky.addColorStop(0, "#26346f");
    sky.addColorStop(1, "#5b6fb8");
    g.fillStyle = sky;
    g.fillRect(0, 0, 320, 300);
    for (const [x, y, r] of [[24, 30, 5], [60, 18, 4], [128, 26, 5], [146, 66, 3], [20, 92, 4], [306, 204, 4], [284, 24, 4], [168, 226, 4]]) drawStar(g, x, y, r, "#ffeeb4");
    g.strokeStyle = "#5e3d26";
    g.lineCap = "round";
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(-6, 236);
    g.quadraticCurveTo(80, 222, 172, 240);
    g.stroke();
    owlArt(g, 82, 166, 1);
    g.strokeStyle = "#ef9a2c";
    g.lineWidth = 4;
    for (const x of [62, 70, 94, 102]) {
      g.beginPath();
      g.moveTo(x, 226);
      g.lineTo(x, 235);
      g.stroke();
    }
    drawClock(g, 224, 118, 76, OWL_TIME.h, OWL_TIME.m, true);
    g.fillStyle = "#fdf3d8";
    g.fillRect(0, 262, 320, 38);
    g.fillStyle = "#4a3214";
    g.font = "bold 24px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("거울 속 부엉이", 160, 282);
  });
  const owlPainting = hotspot(picture(0.8, 0.75, mat("#ffffff", { map: owlPaintTex, roughness: 0.6 }), brass(), PROFILE.gilt, 0.85), "owlPainting");
  owlPainting.position.set(-2.0, 1.75, 0);
  sunSouth.add(owlPainting);

  const rockingChair = hotspot(new THREE.Group(), "rockingChair");
  const rocker = new THREE.Group();
  const ck = new Kit();
  for (const s of [-1, 1]) {
    ck.add(pipe(Array.from({ length: 11 }, (_, i): V3 => {
      const a = -0.56 + i * 0.112;
      return [s * 0.25, 0.935 - Math.cos(a) * 0.91, Math.sin(a) * 0.91];
    }), 0.0185, 44, 12));
    for (const [z, lean] of [[-0.2, -0.05], [0.2, 0.05]]) ck.add(lathe([[0.015, 0], [0.019, 0.04], [0.026, 0.2], [0.018, 0.3], [0.024, 0.33], [0.017, 0.39]], 16), place(s * 0.25, 0.05, z + lean, [-lean * 2.4, 0, 0]));
    ck.add(rod([s * 0.25, 0.22, -0.23], [s * 0.25, 0.22, 0.23], 0.011, 0.011, 12));
    // 등받이 기둥과 팔걸이
    ck.add(rod([s * 0.245, 0.45, -0.21], [s * 0.245, 1.12, -0.36], 0.02, 0.016, 16)).add(new THREE.SphereGeometry(0.027, 16, 12), place(s * 0.245, 1.14, -0.365));
    ck.add(lathe([[0.014, 0], [0.022, 0.06], [0.013, 0.12], [0.02, 0.17], [0.014, 0.22]], 16), place(s * 0.265, 0.46, 0.17)).add(bevelBox(0.065, 0.028, 0.52, true, 0.012), place(s * 0.265, 0.695, -0.02, [0.02, 0, 0]));
  }
  ck.add(rod([-0.25, 0.2, 0.22], [0.25, 0.2, 0.22], 0.011, 0.011, 12)).add(bevelBox(0.58, 0.042, 0.52, true, 0.018), place(0, 0.45, 0));
  ck.add(bevelBox(0.5, 0.13, 0.03, true, 0.014), place(0, 1.05, -0.345, [-0.22, 0, 0])).add(bevelBox(0.48, 0.045, 0.026, true, 0.01), place(0, 0.57, -0.238, [-0.22, 0, 0]));
  for (let i = 0; i < 6; i++) {
    const x = -0.175 + i * 0.07;
    ck.add(rod([x, 0.58, -0.241], [x, 1.0, -0.335], 0.0085, 0.0085, 10));
  }
  rocker.add(ck.mesh(oak()));
  const cushionTex = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#ffe9b8";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9; i++) sunArt(g, 86 + (i % 3) * 170, 86 + Math.floor(i / 3) * 170, 58, { face: false });
  });
  const cushion = printed(cushionTex, [0.5, 0.5], { weave: 0.008, relief: 0.2, roughness: 0.95 });
  const pads = new Kit();
  pads.add(bevelBox(0.48, 0.075, 0.45, true, 0.036), place(0, 0.505, 0.01)).add(bevelBox(0.42, 0.34, 0.075, true, 0.036), place(0, 0.77, -0.235, [-0.22, 0, 0]));
  rocker.add(pads.mesh(cushion));
  rocker.rotation.y = 0.42;
  rockingChair.add(rocker, hitBox(0.75, 1.2, 0.85, 0, 0.6, 0));
  rockingChair.position.set(-2.0, 0, 0.75);
  sunSouth.add(rockingChair);

  // 해시계 (돌 받침 + 기울어진 판)
  const sundial = hotspot(new THREE.Group(), "sundial");
  const stone = mat("#f0e6d0", { surface: "marble", roughness: 0.5 });
  sundial.add(turned([[0, 0], [0.33, 0], [0.34, 0.02], [0.33, 0.06], [0.25, 0.08], [0.23, 0.12], [0.16, 0.17], [0.125, 0.28], [0.13, 0.4], [0.17, 0.54], [0.18, 0.62], [0.15, 0.7], [0.13, 0.735], [0.19, 0.78], [0.2, 0.8], [0, 0.8]], stone, 44));
  const TILT = 0.25; // 방 쪽으로 기울여 숫자가 보이게
  const dialHead = new THREE.Group();
  dialHead.position.set(0, 0.89, 0);
  dialHead.rotation.x = TILT;
  dialHead.add(turned([[0, -0.13], [0.15, -0.13], [0.2, -0.1], [0.29, -0.03], [0.315, 0], [0.315, 0.03], [0.3, 0.04], [0.27, 0.036], [0.262, 0.02], [0.262, -0.02], [0, -0.02]], stone, 48));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.262, 40), mat("#5a4632", { surface: "velvet", roughness: 1 }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = -0.018;
  dialHead.add(hole);
  sundial.add(dialHead);
  const dialFaceTex = canvasTexture(1024, 1024, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#f8efda";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#a5834a";
    for (const [r, w] of [[121, 5], [113, 1.6], [79, 1.6]]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(128, 128, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.lineWidth = 1.2;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 79, 128 + Math.sin(a) * 79);
      g.lineTo(128 + Math.cos(a) * (i % 4 ? 75 : 68), 128 + Math.sin(a) * (i % 4 ? 75 : 68));
      g.stroke();
    }
    sunArt(g, 128, 128, 52, { body: "#ffe08a", ray: "#f0bf62", line: "#b07c34" });
    g.fillStyle = "#4a3718";
    g.font = "bold 27px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    ["Ⅻ", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ"].forEach((r, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(r, 128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96 + 1);
    });
    // 바늘 그림자
    g.fillStyle = "rgba(90,70,40,0.3)";
    g.beginPath();
    g.moveTo(128, 122);
    g.lineTo(52, 164);
    g.lineTo(58, 176);
    g.lineTo(128, 136);
    g.fill();
  });
  const dialPlate = new THREE.Group();
  const plateTop = new THREE.Mesh(new THREE.CircleGeometry(0.333, 56), mat("#ffffff", { map: dialFaceTex, roughness: 0.55 }));
  plateTop.rotation.x = -Math.PI / 2;
  plateTop.position.y = 0.0262;
  plateTop.receiveShadow = true;
  dialPlate.add(turned([[0, -0.02], [0.33, -0.02], [0.345, -0.01], [0.345, 0.012], [0.333, 0.025], [0, 0.0255]], stone, 56), plateTop);
  const gnomonShape = new THREE.Shape();
  gnomonShape.moveTo(0, 0);
  gnomonShape.lineTo(0.2, 0);
  gnomonShape.quadraticCurveTo(0.08, 0.05, 0, 0.17);
  gnomonShape.lineTo(0, 0);
  const gnomon = new THREE.Mesh(new THREE.ExtrudeGeometry(gnomonShape, { depth: 0.01, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), brass());
  gnomon.rotation.y = Math.PI / 2;
  gnomon.position.set(-0.005, 0.026, 0.1);
  gnomon.castShadow = true;
  dialPlate.add(gnomon);
  sundial.add(dialPlate);
  sundial.add(hitBox(0.75, 1.15, 0.75, 0, 0.57, 0));
  sundial.position.set(0, 0, 1.2);
  sunSouth.add(sundial);
  const PLATE_CLOSED = { p: v(0, 0.95, 0.016), r: e(TILT, 0, 0) };
  const PLATE_OPEN = { p: v(0.5, 0.9, 0.05), r: e(TILT, 0, -0.42) };
  dialPlate.position.copy(PLATE_CLOSED.p);
  dialPlate.rotation.copy(PLATE_CLOSED.r);

  // 책장 + 가운데 행성 스위치 판
  const bookshelf = hotspot(new THREE.Group(), "bookshelf");
  const SW = 1.3, SH = 2.1, SD = 0.4;
  const bk = new Kit();
  bk.box(SW, SH - 0.02, 0.025, 0, SH / 2, 0.013);
  for (const s of [-1, 1]) bk.box(0.045, SH, SD, s * (SW / 2 - 0.0225), SH / 2, SD / 2).add(mouldingGeometry(0.22, SH - 0.5, PROFILE.bead, false, 0.8), place(s * (SW / 2 - 0.001), SH / 2, SD / 2, [0, (s * Math.PI) / 2, 0]));
  for (const y of [0.1, 0.7, 1.05, 1.4]) bk.box(SW - 0.05, 0.035, SD - 0.02, 0, y, SD / 2 - 0.005);
  bk.box(SW + 0.03, 0.1, SD + 0.015, 0, 0.05, SD / 2).box(SW + 0.02, 0.06, SD + 0.01, 0, SH - 0.03, SD / 2).box(SW + 0.1, 0.035, SD + 0.05, 0, SH + 0.015, SD / 2);
  bookshelf.add(bk.mesh(oak()));
  const cheer = ["#e8604c", "#4b8fe0", "#4fb071", "#f29a45", "#9a6fd8", "#f2c94c", "#e883a8", "#4fb8c4"];
  bookshelf.add(books(-SW / 2 + 0.06, SW / 2 - 0.06, 0.118, 0.07, { seed: 4, tones: cheer, max: 0.5, depth: 0.27 }));
  bookshelf.add(books(-SW / 2 + 0.06, SW / 2 - 0.36, 1.418, 0.07, { seed: 9, tones: cheer, max: 0.55, depth: 0.27 }));
  bookshelf.add(books(-SW / 2 + 0.06, -0.06, 1.068, 0.09, { seed: 12, tones: cheer, max: 0.27, depth: 0.22 }));
  bookshelf.add(bookPile(3, 5, cheer).translateX(0.2).translateY(1.068).translateZ(0.24));
  // 빈 칸의 장난감: 나무 블록과 오뚝이
  const toys = new Kit();
  [["#e8604c", 0.42, 1.103, 0.24, 0.1], ["#4b8fe0", 0.52, 1.103, 0.25, -0.2], ["#f2c94c", 0.47, 1.172, 0.24, 0.4]].forEach(([c, x, y, z, a]) => toys.box(0.07, 0.07, 0.07, x as number, y as number, z as number, c as string, [0, a as number, 0]));
  toys.add(new THREE.SphereGeometry(0.11, 28, 20), place(0.44, 1.522, 0.22), "#e8604c").add(new THREE.SphereGeometry(0.075, 28, 20), place(0.44, 1.675, 0.22), "#ffe0c2").add(lathe([[0.078, 0], [0.074, 0.03], [0.05, 0.06], [0, 0.074]], 28), place(0.44, 1.682, 0.22), "#f2c94c").add(new THREE.SphereGeometry(0.017, 14, 10), place(0.44, 1.765, 0.22), "#4b8fe0");
  for (const s of [-1, 1]) toys.add(new THREE.SphereGeometry(0.0075, 10, 8), place(0.44 + s * 0.024, 1.674, 0.292), "#38261c");
  for (const y of [1.5, 1.545]) toys.add(new THREE.SphereGeometry(0.0095, 10, 8), place(0.44, y, 0.327), "#fff3d8");
  bookshelf.add(toys.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.35 })));
  const plaqueTex = canvasTexture(1280, 420, (g) => {
    g.fillStyle = "#fbf0d2";
    g.fillRect(0, 0, 1280, 420);
    g.strokeStyle = "#c8953a";
    g.lineWidth = 18;
    g.strokeRect(16, 16, 1248, 388);
    g.fillStyle = "#4a3214";
    g.font = "bold 74px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("달의 램프에게", 640, 106);
    g.fillStyle = "#2a3a86";
    g.font = "bold 190px serif";
    ROMAN_PLAQUE.forEach((r, i) => g.fillText(r, 250 + i * 260, 274));
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.3), mat("#ffffff", { map: plaqueTex, roughness: 0.6 }));
  plaque.position.set(0, 0.872, 0.3);
  plaque.add(box(0.96, 0.31, 0.02, darkOak(), 0, 0, -0.0125, 0.004));
  bookshelf.add(plaque);
  const swPanel = new THREE.Group();
  swPanel.add(box(SW - 0.1, 0.305, 0.028, darkOak(), 0, 0, 0, 0.005), moulding(SW - 0.18, 0.235, PROFILE.bead, brass(), false, 0.55).translateZ(0.013));
  const slots = new Kit();
  const knobs: THREE.Mesh[] = [];
  PLANETS.forEach((p, i) => {
    const x = -0.475 + i * 0.19;
    slots.box(0.052, 0.112, 0.014, x, 0.047, 0.0145);
    const k = box(0.044, 0.046, 0.036, mat("#fff3d8", { surface: false, roughness: 0.3 }), x, 0, 0.034, 0.008);
    knobs.push(k);
    swPanel.add(k);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.172, 0.068), mat("#ffffff", { roughness: 0.6, map: canvasTexture(430, 170, (g) => {
      g.fillStyle = "#fff6e0";
      g.fillRect(0, 0, 430, 170);
      g.fillStyle = "#3a2814";
      g.font = `bold ${p.length > 2 ? 118 : 128}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(p, 215, 92);
    }) }));
    lab.position.set(x, -0.068, 0.0155);
    swPanel.add(lab);
  });
  swPanel.add(slots.mesh(mat("#3a2418", { surface: false, roughness: 0.6 })));
  swPanel.position.set(0, 0.876, 0.33);
  bookshelf.add(swPanel);
  bookshelf.add(hitBox(SW + 0.1, SH, SD + 0.1, 0, SH / 2, SD / 2));
  bookshelf.position.set(2.0, 0, 0.02);
  sunSouth.add(bookshelf);

  /* ── 낮 · 서쪽: 햇살 창, 새장, 서랍장, 물뿌리개 ── */
  const sunWest = sunWalls.west;
  const sunWindow = hotspot(new THREE.Group(), "sunWindow");
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: dayView(1000, 1000, { sun: [0.72, 0.24, 0.085], seed: 5 }), toneMapped: false }));
  sky.position.z = 0.008;
  sunWindow.add(sky, moulding(1.4, 1.4, PROFILE.casing, cream(), false, 0.9));
  const bars2 = new Kit();
  bars2.box(0.045, 1.4, 0.04, 0, 0, 0.026).box(1.4, 0.045, 0.036, 0, 0, 0.026);
  for (const s of [-1, 1]) bars2.box(0.03, 1.4, 0.036, s * 0.685, 0, 0.026).box(1.4, 0.03, 0.036, 0, s * 0.685, 0.026);
  bars2.box(1.72, 0.045, 0.25, 0, -0.79, 0.125).box(1.6, 0.05, 0.05, 0, -0.835, 0.03);
  sunWindow.add(bars2.mesh(cream()));
  // 커튼과 봉
  const curtainCloth = printed(canvasTexture(512, 512, (g) => {
    g.fillStyle = "#ff9d5c";
    g.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) oval(g, c * 128 + 32 + (r % 2) * 64, r * 128 + 64, 17, 17, "#ffe7a6");
  }), [0.42, 0.42], { weave: 0.007, relief: 0.15, roughness: 0.95 });
  (curtainCloth as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  const rodKit = new Kit();
  rodKit.add(rod([-1.02, 0.9, 0.11], [1.02, 0.9, 0.11], 0.014, 0.014, 18));
  for (const s of [-1, 1]) {
    rodKit.add(new THREE.SphereGeometry(0.032, 20, 16), place(s * 1.045, 0.9, 0.11)).add(rod([s * 0.95, 0.9, 0], [s * 0.95, 0.9, 0.11], 0.01, 0.01, 12));
    const cloth = drape(0.32, 1.72, curtainCloth, { folds: 4, depth: 0.028, seed: s + 4, gather: 0.35 });
    cloth.position.set(s * 0.845, 0.9, 0.11);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.016, 12, 32), mat("#ffd45e", { surface: "rope", roughness: 0.8 }));
    tie.rotation.x = Math.PI / 2;
    tie.scale.set(1.15, 0.5, 1.6);
    tie.position.set(s * 0.845, -0.26, 0.11);
    sunWindow.add(cloth, tie);
    for (let i = 0; i < 5; i++) rodKit.add(new THREE.TorusGeometry(0.019, 0.004, 8, 18), place(s * 0.845 - 0.14 + i * 0.07, 0.9, 0.11, [0, Math.PI / 2, 0]));
  }
  sunWindow.add(rodKit.mesh(brass()));
  // 창틀의 받침 자국과 프리즘
  const mark2 = new THREE.Mesh(new THREE.RingGeometry(0.062, 0.07, 36), mat("#c9a86a", { surface: false, roughness: 0.8 }));
  mark2.rotation.x = -Math.PI / 2;
  mark2.position.set(0, -0.7665, 0.14);
  sunWindow.add(mark2);
  const prism = new THREE.Group();
  const prismGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.17, 3), mat("#d9f3ff", { surface: false, transparent: true, opacity: 0.55, metalness: 0.1, roughness: 0.03 }));
  prismGlass.position.y = 0.115;
  const edges = new Kit();
  for (let i = 0; i < 3; i++) {
    const p = (k: number, y: number): V3 => [Math.sin((k * Math.PI * 2) / 3) * 0.075, y, Math.cos((k * Math.PI * 2) / 3) * 0.075];
    edges.add(rod(p(i, 0.03), p(i, 0.2), 0.0028, 0.0028, 6)).add(rod(p(i, 0.2), p(i + 1, 0.2), 0.0028, 0.0028, 6));
  }
  prism.add(prismGlass, edges.mesh(new THREE.MeshBasicMaterial({ color: "#ffffff" })), turned([[0, 0], [0.088, 0], [0.092, 0.006], [0.086, 0.014], [0.07, 0.018], [0.066, 0.03], [0, 0.03]], brass(), 30));
  prism.position.set(0, -0.767, 0.14);
  sunWindow.add(prism);
  sunWindow.add(hitBox(1.6, 1.75, 0.3, 0, -0.03, 0.1));
  sunWindow.position.set(0, 1.75, 0);
  sunWest.add(sunWindow);
  const sunbeam = new THREE.SpotLight("#fff2c8", 7, 8, 0.55, 0.5, 1.2);
  sunbeam.position.set(0, 2.2, 0.3);
  sunbeam.target.position.set(0, 0, 3.0);
  sunWest.add(sunbeam, sunbeam.target);
  // 바닥 무지개 (창 쪽을 볼 때 왼쪽부터) — 벽 local x = 오른쪽
  const rainbowTex = canvasTexture(1536, 576, (g) => {
    const grad = g.createLinearGradient(0, 0, 1536, 0);
    ["#ff5a50", "#ff9a3c", "#ffe04a", "#5fd06a", "#4d92ff", "#a56bf0"].forEach((c, i) => grad.addColorStop(0.04 + i * 0.184, c));
    g.fillStyle = grad;
    g.fillRect(0, 0, 1536, 576);
    // 가장자리는 햇살처럼 부드럽게 사라진다
    g.globalCompositeOperation = "destination-in";
    const soft = g.createLinearGradient(0, 0, 0, 576);
    for (const [t, a] of [[0, 0], [0.2, 0.86], [0.8, 0.86], [1, 0]]) soft.addColorStop(t, `rgba(0,0,0,${a})`);
    g.fillStyle = soft;
    g.fillRect(0, 0, 1536, 576);
    const sides = g.createLinearGradient(0, 0, 1536, 0);
    for (const [t, a] of [[0, 0], [0.04, 1], [0.96, 1], [1, 0]]) sides.addColorStop(t, `rgba(0,0,0,${a})`);
    g.fillStyle = sides;
    g.fillRect(0, 0, 1536, 576);
    g.globalCompositeOperation = "source-over";
    g.lineJoin = "round";
    g.lineWidth = 26;
    g.strokeStyle = "#4a3210";
    g.fillStyle = "#fffdf0";
    g.font = "bold 280px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    RAINBOW_CODE.forEach((s, i) => {
      g.strokeText(s, 208 + i * 373, 300);
      g.fillText(s, 208 + i * 373, 300);
    });
  });
  const rainbow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.6375), new THREE.MeshBasicMaterial({ map: rainbowTex, transparent: true, depthWrite: false, toneMapped: false }));
  rainbow.rotation.x = -Math.PI / 2;
  rainbow.position.set(0, 0.008, 1.0);
  rainbow.userData.noPick = true;
  sunWest.add(rainbow);

  // 새장
  const birdcage = hotspot(new THREE.Group(), "birdcage");
  birdcage.add(turned([[0, 0], [0.25, 0], [0.255, 0.012], [0.24, 0.026], [0.12, 0.045], [0.05, 0.07], [0.034, 0.1], [0.022, 0.13], [0.02, 0.9], [0.032, 0.92], [0.032, 0.95], [0.02, 0.97], [0.018, 1.9], [0, 1.9]], brass(), 32));
  const neck = new Kit();
  neck.add(pipe([[0, 1.88, 0], [0.02, 2.02, 0], [0.12, 2.13, 0], [0.28, 2.13, 0], [0.38, 2.04, 0], [0.4, 1.985, 0]], 0.0165, 40, 12)).add(new THREE.SphereGeometry(0.027, 16, 12), place(0.4, 1.972, 0)).add(new THREE.TorusGeometry(0.02, 0.005, 8, 20), place(0.4, 1.94, 0));
  birdcage.add(neck.mesh(brass()));
  const cage = new THREE.Group();
  const CR = 0.2;
  const cb = new Kit();
  for (let i = 0; i < 16; i++) {
    if (i === 4) continue; // 문 자리
    const a = (i / 16) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    cb.add(rod([cx * CR, 0.02, cz * CR], [cx * CR, 0.36, cz * CR], 0.0042, 0.0042, 8));
    cb.add(pipe(Array.from({ length: 8 }, (_, k): V3 => {
      const t = (k / 7) * (Math.PI / 2);
      return [cx * CR * Math.cos(t) ** 0.8, 0.36 + Math.sin(t) * 0.235, cz * CR * Math.cos(t) ** 0.8];
    }), 0.0042, 16, 7));
  }
  for (const [r, y, t] of [[CR, 0.36, 0.0065], [CR, 0.02, 0.0085], [CR * 0.79, 0.52, 0.005]]) cb.add(new THREE.TorusGeometry(r, t, 10, 48), place(0, y, 0, [Math.PI / 2, 0, 0]));
  // 문틀과 가로대
  for (const s of [-1, 1]) cb.add(rod([s * 0.0765, 0.02, 0.185], [s * 0.0765, 0.36, 0.185], 0.0052, 0.0052, 8));
  cb.add(new THREE.SphereGeometry(0.02, 16, 12), place(0, 0.6, 0)).add(rod([0, 0.6, 0], [0, 0.63, 0], 0.005, 0.005, 8));
  cb.add(rod([-0.185, 0.115, 0.02], [0.185, 0.115, 0.02], 0.0055, 0.0055, 10));
  cage.add(cb.mesh(brass()), turned([[0, -0.03], [0.19, -0.03], [0.215, -0.02], [0.218, 0.012], [0.205, 0.022], [0, 0.02]], mat("#5fb7c9", { surface: false, metalness: 0.2, roughness: 0.35 }), 44));
  const cups = new Kit();
  for (const s of [-1, 1]) cups.add(lathe([[0, 0], [0.02, 0], [0.026, 0.03], [0.024, 0.03], [0.019, 0.006], [0, 0.005]], 18), place(s * 0.15, 0.125, -0.06));
  cage.add(cups.mesh(mat("#ffffff", { surface: false, roughness: 0.25, side: THREE.DoubleSide })));
  // 문 (앞쪽, 경첩이 왼쪽)
  const cageDoor = new THREE.Group();
  cageDoor.position.set(-0.0765, 0, 0.189);
  const dw = 0.153;
  const cd = new Kit();
  cd.add(pipe([[0.006, 0.045, 0], [0.006, 0.3, 0], [0.05, 0.335, 0], [dw - 0.05, 0.335, 0], [dw - 0.006, 0.3, 0], [dw - 0.006, 0.045, 0]], 0.0048, 60, 8)).add(rod([0.006, 0.045, 0], [dw - 0.006, 0.045, 0], 0.0048, 0.0048, 8)).add(rod([0.006, 0.215, 0], [dw - 0.006, 0.215, 0], 0.004, 0.004, 8));
  for (let i = 1; i < 4; i++) cd.add(rod([(dw * i) / 4, 0.045, 0], [(dw * i) / 4, 0.33, 0], 0.0036, 0.0036, 7));
  cageDoor.add(cd.mesh(brass()));
  // 색 바퀴 네 개짜리 자물쇠 (바퀴는 아직 흰색)
  const cageLock = new THREE.Group();
  const lockKit = new Kit();
  lockKit.add(new THREE.TorusGeometry(0.018, 0.005, 10, 24, Math.PI), place(0, 0.028, 0)).box(0.108, 0.056, 0.03, 0, 0, 0);
  const wheelKit = new Kit();
  CANDLE_COLORS.forEach((_, i) => wheelKit.add(new THREE.CylinderGeometry(0.0185, 0.0185, 0.019, 20), place(-0.036 + i * 0.024, 0, 0.0065, [0, 0, Math.PI / 2])));
  cageLock.add(lockKit.mesh(mat("#b07a3c", { surface: false, metalness: 0.4, roughness: 0.35 })), wheelKit.mesh(mat("#f4f1ea", { surface: false, roughness: 0.35 })));
  cageLock.position.set(0.112, 0.17, 0.022);
  cageDoor.add(cageLock);
  cage.add(cageDoor);
  const canary = new THREE.Group();
  const yellow = mat("#ffd83a", { surface: "cloth", roughness: 0.75 });
  const bird = new Kit();
  bird.add(new THREE.SphereGeometry(0.046, 24, 18), new THREE.Matrix4().makeRotationZ(0.5).multiply(new THREE.Matrix4().makeScale(1.35, 1, 1)));
  bird.add(new THREE.SphereGeometry(0.034, 22, 16), place(0.046, 0.05, 0));
  bird.add(bevelBox(0.075, 0.012, 0.03, true, 0.005), place(-0.085, -0.037, 0, [0, 0, 0.45]));
  canary.add(bird.mesh(yellow));
  const wings = new Kit();
  for (const s of [-1, 1]) wings.add(new THREE.SphereGeometry(0.03, 18, 14), place(-0.012, 0.004, s * 0.04, [0, s * -0.12, 0.42]).multiply(new THREE.Matrix4().makeScale(1.55, 0.85, 0.32)));
  canary.add(wings.mesh(mat("#ffb92a", { surface: "cloth", roughness: 0.75 })));
  const bits = new Kit();
  bits.add(new THREE.ConeGeometry(0.0105, 0.028, 12), place(0.088, 0.047, 0, [0, 0, -Math.PI / 2 - 0.1]), "#f0813a");
  for (const s of [-1, 1]) bits.add(new THREE.SphereGeometry(0.0062, 12, 10), place(0.063, 0.06, s * 0.0255), "#231812").add(rod([0.008, -0.036, s * 0.014], [0.012, -0.062, s * 0.014], 0.0028, 0.0028, 6), null, "#f0813a");
  canary.add(bits.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.35 })));
  canary.position.set(0, 0.182, 0.02);
  cage.add(canary);
  cage.position.set(0.4, 1.3, 0);
  birdcage.add(cage);
  birdcage.add(hitBox(0.6, 1.9, 0.6, 0.25, 0.95, 0));
  birdcage.position.set(-2.2, 0, 0.45);
  birdcage.rotation.y = -0.3;
  sunWest.add(birdcage);

  const wateringCan = hotspot(new THREE.Group(), "wateringCan");
  const canKit = new Kit();
  canKit.add(lathe([[0, 0], [0.128, 0], [0.135, 0.008], [0.132, 0.02], [0.122, 0.19], [0.126, 0.2], [0.122, 0.212], [0.1, 0.216], [0.1, 0.2], [0, 0.19]], 36));
  canKit.add(rod([0.1, 0.055, 0], [0.335, 0.262, 0], 0.024, 0.014, 18)).add(rod([0.09, 0.185, 0], [0.235, 0.18, 0], 0.006, 0.006, 8));
  canKit.add(pipe([[-0.12, 0.055, 0], [-0.21, 0.09, 0], [-0.225, 0.2, 0], [-0.15, 0.3, 0], [0.0, 0.325, 0], [0.085, 0.25, 0], [0.1, 0.205, 0]], 0.0115, 50, 12));
  canKit.add(lathe([[0, 0], [0.014, 0], [0.045, 0.045], [0.046, 0.052], [0, 0.058]], 26), place(0.33, 0.257, 0, [0, 0, -0.85]));
  wateringCan.add(canKit.mesh(mat("#46b069", { surface: "paint", metalness: 0.15, roughness: 0.3, side: THREE.DoubleSide })));
  const waterTop = new THREE.Mesh(new THREE.CircleGeometry(0.1, 28), mat("#7fd0ee", { surface: false, roughness: 0.06, metalness: 0.1 }));
  waterTop.rotation.x = -Math.PI / 2;
  waterTop.position.y = 0.197;
  wateringCan.add(waterTop, hitBox(0.55, 0.36, 0.3, 0.05, 0.18, 0));
  wateringCan.position.set(-1.0, 0, 0.5);
  sunWest.add(wateringCan);

  // 동물 버튼이 달린 하얀 서랍장
  const chest = hotspot(new THREE.Group(), "chest");
  const white = mat("#fffaf0", { surface: "paint", roughness: 0.4 });
  const wk = new Kit();
  for (const s of [-1, 1]) wk.box(0.045, 0.9, 0.48, s * 0.5275, 0.53, 0.25);
  wk.box(1.1, 0.9, 0.02, 0, 0.53, 0.014).box(1.02, 0.03, 0.46, 0, 0.1, 0.25);
  for (const y of [0.095, 0.385, 0.675, 0.965]) wk.box(1.02, 0.032, 0.44, 0, y, 0.26);
  wk.box(1.18, 0.035, 0.56, 0, 0.9985, 0.27).add(mouldingGeometry(0.34, 0.66, PROFILE.bead, false, 0.8), place(-0.5505, 0.53, 0.25, [0, -Math.PI / 2, 0])).add(mouldingGeometry(0.34, 0.66, PROFILE.bead, false, 0.8), place(0.5505, 0.53, 0.25, [0, Math.PI / 2, 0]));
  chest.add(wk.mesh(white));
  for (const [x, z] of [[-0.49, 0.07], [0.49, 0.07], [-0.49, 0.44], [0.49, 0.44]]) chest.add(turned([[0, 0], [0.018, 0], [0.034, 0.03], [0.036, 0.055], [0.026, 0.08], [0, 0.085]], brass(), 22).translateX(x).translateZ(z));
  const fronts = new Kit();
  const pulls = new Kit();
  for (const y of [0.24, 0.53]) {
    fronts.box(1.0, 0.25, 0.024, 0, y, 0.484).add(mouldingGeometry(0.88, 0.14, PROFILE.bead, false, 0.75), place(0, y, 0.495));
    for (const s of [-1, 1]) pulls.add(pipe([[s * 0.24 - 0.05, y + 0.012, 0.497], [s * 0.24 - 0.046, y - 0.012, 0.52], [s * 0.24, y - 0.024, 0.527], [s * 0.24 + 0.046, y - 0.012, 0.52], [s * 0.24 + 0.05, y + 0.012, 0.497]], 0.0055, 24, 9)).add(new THREE.SphereGeometry(0.011, 14, 10), place(s * 0.24 - 0.05, y + 0.012, 0.499)).add(new THREE.SphereGeometry(0.011, 14, 10), place(s * 0.24 + 0.05, y + 0.012, 0.499));
  }
  chest.add(fronts.mesh(mat("#fff3da", { surface: "paint", roughness: 0.4 })), pulls.mesh(brass()));
  const topDrawer = new THREE.Group();
  const td = new Kit();
  td.box(1.0, 0.25, 0.024, 0, 0.82, 0.484).box(0.95, 0.012, 0.42, 0, 0.71, 0.26);
  for (const s of [-1, 1]) td.box(0.012, 0.17, 0.42, s * 0.47, 0.79, 0.26);
  td.box(0.95, 0.17, 0.012, 0, 0.79, 0.056);
  topDrawer.add(td.mesh(mat("#ffe3a8", { surface: "paint", roughness: 0.4 })));
  const rims = new Kit();
  ANIMALS.forEach((_, i) => rims.add(lathe([[0, 0], [0.052, 0], [0.054, 0.006], [0.049, 0.013], [0.045, 0.01], [0, 0.0095]], 30), place(-0.4025 + i * 0.115, 0.82, 0.496, [Math.PI / 2, 0, 0])));
  topDrawer.add(rims.mesh(brass()));
  const faces = canvasTexture(1840, 230, (g) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    ["🦉", "🐤", "🦇", "🐰", "🐱", "🦊", "🦋", "🐿️"].forEach((a, i) => {
      oval(g, 115 + i * 230, 115, 89, 89, "#fffdf6");
      g.fillStyle = "#1a1208";
      g.font = "122px sans-serif";
      g.fillText(a, 115 + i * 230, 124);
    });
  });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.115), mat("#ffffff", { map: faces, transparent: true, roughness: 0.35 }));
  faceMesh.position.set(0, 0.82, 0.5075);
  topDrawer.add(faceMesh);
  chest.add(topDrawer);
  // 서랍장 위: 꽃병과 뜨개 받침
  const doily = new THREE.Mesh(new THREE.CircleGeometry(0.15, 40), mat("#ffffff", { surface: "cloth", roughness: 1 }));
  doily.rotation.x = -Math.PI / 2;
  doily.position.set(-0.22, 1.0175, 0.26);
  doily.receiveShadow = true;
  chest.add(doily, turned([[0, 0], [0.045, 0], [0.068, 0.04], [0.07, 0.08], [0.045, 0.14], [0.032, 0.17], [0.042, 0.2], [0.038, 0.2], [0.027, 0.17], [0, 0.16]], mat("#6dbdea", { surface: false, roughness: 0.18 }), 32).translateX(-0.22).translateY(1.018).translateZ(0.26));
  const tulips = new Kit();
  [["#ff7d8f", -0.09, 0.27, 0.02], ["#ffd23f", 0.0, 0.33, 0.0], ["#ff9d5c", 0.085, 0.28, 0.03], ["#ff7d8f", 0.03, 0.25, 0.08], ["#ffd23f", -0.05, 0.24, 0.085]].forEach(([c, dx, h, dz]) => {
    const [x, y, z] = [-0.22 + (dx as number), 1.2 + (h as number) * 0.62, 0.26 + (dz as number)];
    tulips.add(pipe([[-0.22, 1.17, 0.26], [-0.22 + (dx as number) * 0.4, 1.26, 0.26 + (dz as number) * 0.4], [x, y, z]], 0.0042, 12, 6), null, "#6aa844");
    for (let k = 0; k < 6; k++) tulips.add(leafGeometry(0.066, 0.042, -0.2, 0.3), place(x, y - 0.012, z, [0, (k / 6) * Math.PI * 2, 0]).multiply(place(0, 0, 0.013, [0.12, 0, 0])), c as string);
    tulips.add(leafGeometry(0.15, 0.028, 0.6, 0.3, "long"), place(-0.22 + (dx as number) * 0.5, 1.2, 0.26 + (dz as number) * 0.5, [0.25, Math.atan2(dx as number, (dz as number) + 0.01), 0]), "#7dbb55");
  });
  chest.add(tulips.mesh(mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 })));
  chest.add(hitBox(1.15, 1.05, 0.6, 0, 0.52, 0.28));
  chest.position.set(2.0, 0, 0);
  sunWest.add(chest);

  /* ══════════════ 밤의 방 ══════════════ */

  /** 초승달 판 (오른쪽이 둥글다). r = 바깥 반지름 */
  const crescentGeo = (r: number, depth: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r, -0.72 * Math.PI, 0.72 * Math.PI, false);
    s.absarc(-r * 0.55, 0, r * 0.773, 1.6930, -1.6930, true);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.05, bevelThickness: r * 0.07, bevelSegments: 4, curveSegments: 40 });
    return geo.translate(-r * 0.1, 0, 0);
  };
  const starGeo = (r: number, depth: number) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const rr = i % 2 ? r * 0.47 : r;
      if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.06, bevelThickness: r * 0.08, bevelSegments: 2 });
  };
  const gold = () => mat("#ffdf8a", { surface: false, metalness: 0.35, roughness: 0.3 });

  /* ── 밤 · 북쪽: 별 커튼, 모빌, 달 램프, 침대 ── */
  const moonNorth = moonWalls.north;
  const curtainTex = canvasTexture(1500, 1600, (g) => {
    const base = g.createLinearGradient(0, 0, 0, 1600);
    base.addColorStop(0, "#33449a");
    base.addColorStop(1, "#4458b4");
    g.fillStyle = base;
    g.fillRect(0, 0, 1500, 1600);
    // 천이 접힌 자리의 부드러운 그늘
    for (let i = 0; i < 10; i++) {
      const f = g.createLinearGradient(i * 150, 0, i * 150 + 150, 0);
      for (const [t, c] of [[0, "rgba(14,20,70,0.3)"], [0.35, "rgba(14,20,70,0)"], [0.6, "rgba(190,205,255,0.1)"], [1, "rgba(14,20,70,0.3)"]] as [number, string][]) f.addColorStop(t, c);
      g.fillStyle = f;
      g.fillRect(i * 150, 0, 150, 1600);
    }
    const pts = constellationPoints();
    const gx = (x: number) => 350 + x * 400;
    const gy = (y: number) => 300 + y * 400;
    g.strokeStyle = "#e4ecff";
    g.setLineDash([36, 34]);
    g.lineCap = "round";
    g.lineWidth = 13;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(gx(x), gy(y)) : g.moveTo(gx(x), gy(y))));
    g.stroke();
    g.setLineDash([]);
    pts.forEach(([x, y], i) => {
      if (i === 0) {
        const s = g.createRadialGradient(gx(x), gy(y), 20, gx(x), gy(y), 170);
        s.addColorStop(0, "rgba(255,244,170,0.75)");
        s.addColorStop(1, "rgba(255,244,170,0)");
        g.fillStyle = s;
        g.fillRect(gx(x) - 170, gy(y) - 170, 340, 340);
        drawStar(g, gx(x), gy(y), 112, "#fff3a6");
      } else drawStar(g, gx(x), gy(y), 58, "#dfe8ff");
    });
    g.fillStyle = "#f2f5ff";
    g.font = "bold 82px sans-serif";
    g.textAlign = "center";
    g.fillText("가장 밝은 별에서 출발", 750, 1452);
    g.strokeStyle = "#ffe39a";
    g.lineWidth = 12;
    for (const y of [1530, 1562]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(1500, y);
      g.stroke();
    }
  });
  const starCurtain = hotspot(new THREE.Group(), "starCurtain");
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6, 80, 6), mat("#ffffff", { map: curtainTex, side: THREE.DoubleSide, roughness: 0.95 }));
  const cp = curtain.geometry.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin((cp.getX(i) + 0.75) * ((Math.PI * 2) / 0.15) - 0.6) * (0.007 + 0.009 * (0.8 - cp.getY(i)) / 1.6));
  curtain.geometry.computeVertexNormals();
  curtain.position.z = 0.075;
  curtain.castShadow = curtain.receiveShadow = true;
  const poleKit = new Kit();
  poleKit.add(rod([-0.86, 0.845, 0.075], [0.86, 0.845, 0.075], 0.0145, 0.0145, 18));
  for (const s of [-1, 1]) poleKit.add(rod([s * 0.81, 0.845, 0], [s * 0.81, 0.845, 0.075], 0.01, 0.01, 12)).add(starGeo(0.05, 0.02), place(s * 0.9, 0.845, 0.065));
  for (let i = 0; i < 11; i++) poleKit.add(new THREE.TorusGeometry(0.021, 0.0042, 8, 20), place(-0.75 + i * 0.15, 0.84, 0.075, [0, Math.PI / 2, 0]));
  const curtainTrim = new Kit();
  for (let i = 0; i < 62; i++) curtainTrim.add(rod([-0.744 + i * 0.0244, -0.8, 0.078], [-0.744 + i * 0.0244, -0.842, 0.08], 0.0042, 0.0056, 6));
  starCurtain.add(curtain, poleKit.mesh(silver()), curtainTrim.mesh(gold()));
  starCurtain.add(hitBox(1.6, 1.75, 0.15, 0, 0, 0.06));
  starCurtain.position.set(-1.6, 1.75, 0);
  moonNorth.add(starCurtain);

  // 행성 모빌
  const mobile = hotspot(new THREE.Group(), "mobile");
  mobile.add(turned([[0, 0.6], [0.06, 0.6], [0.058, 0.585], [0.02, 0.57], [0.006, 0.56], [0.006, 0.02], [0, 0.02]], silver(), 24));
  const mobileArm = new THREE.Group();
  const armKit = new Kit();
  armKit.add(pipe([[-0.58, 0.045, 0], [-0.55, 0.0, 0], [-0.3, -0.006, 0], [0, 0.012, 0], [0.3, -0.006, 0], [0.55, 0.0, 0], [0.58, 0.045, 0]], 0.0085, 60, 10)).add(new THREE.SphereGeometry(0.026, 20, 14), place(0, 0.014, 0));
  for (const s of [-1, 1]) armKit.add(new THREE.SphereGeometry(0.014, 14, 10), place(s * 0.58, 0.052, 0));
  const planetKit = new Kit();
  const ringKit = new Kit();
  const TONE: Record<string, string> = { 수성: "#7c80a4", 금성: "#8a7f98", 화성: "#8c6a80", 목성: "#86708a", 토성: "#7f7a9c", 해왕성: "#4f68b4" };
  PLANETS.forEach((p, i) => {
    const x = -0.5 + i * 0.2;
    const len = 0.2 + (i % 3) * 0.14;
    const on = GLOWING.includes(p);
    const r = { 수성: 0.042, 금성: 0.055, 화성: 0.05, 목성: 0.072, 토성: 0.052, 해왕성: 0.056 }[p] ?? 0.05;
    const y = -len - 0.05;
    armKit.add(rod([x, 0, 0], [x, y + r, 0], 0.0022, 0.0022, 6));
    if (on) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), glow(p === "화성" ? "#d2f58c" : "#e2ffb0"));
      ball.position.set(x, y, 0);
      const shine = halo("#b4ff7a", 0.42, 0.75);
      shine.position.set(x, y, 0.02);
      mobileArm.add(ball, shine);
      if (p === "토성") ringKit.add(new THREE.RingGeometry(r * 1.35, r * 1.95, 44), place(x, y, 0, [-1.2, 0.25, 0]));
    } else {
      planetKit.add(new THREE.SphereGeometry(r, 28, 20), place(x, y, 0), TONE[p]);
      if (p === "토성") planetKit.add(new THREE.TorusGeometry(r * 1.6, r * 0.2, 8, 44), place(x, y, 0, [-1.2, 0.25, 0]), "#a7a3c8");
      if (p === "목성") for (const [dy, c] of [[0.022, "#a58ba0"], [-0.012, "#6d5a78"], [-0.034, "#a58ba0"]] as [number, string][]) planetKit.add(new THREE.CylinderGeometry(Math.sqrt(r * r - dy * dy) + 0.0008, Math.sqrt(r * r - dy * dy) + 0.0008, 0.011, 28, 1, true), place(x, y + dy, 0), c);
    }
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.056), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvasTexture(350, 140, (g) => {
      g.fillStyle = "#eef1ff";
      g.fillRect(0, 0, 350, 140);
      g.strokeStyle = "#8b98d4";
      g.lineWidth = 8;
      g.strokeRect(6, 6, 338, 128);
      g.fillStyle = "#27305e";
      g.font = `bold ${p.length > 2 ? 88 : 96}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(p, 175, 76);
    }) }));
    tag.position.set(x, y - r - 0.055, 0);
    armKit.add(rod([x, y - r, 0], [x, y - r - 0.028, 0], 0.0016, 0.0016, 5));
    mobileArm.add(tag);
  });
  mobileArm.add(armKit.mesh(silver()), planetKit.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.55 })), ringKit.mesh(new THREE.MeshBasicMaterial({ color: "#d9ffa0", side: THREE.DoubleSide, transparent: true, opacity: 0.8, toneMapped: false })));
  mobile.add(mobileArm);
  mobile.add(hitBox(1.15, 0.75, 0.3, 0, -0.33, 0));
  mobile.position.set(-0.05, 2.4, 0.9);
  moonNorth.add(mobile);

  // 초승달 벽 램프
  const moonLamp = hotspot(new THREE.Group(), "moonLamp");
  const crescent = new THREE.Mesh(crescentGeo(0.15, 0.03), mat("#e9edfb", { surface: false, metalness: 0.3, roughness: 0.3 }));
  const crescentOn = new THREE.Mesh(crescentGeo(0.153, 0.032), glow("#fff6cf"));
  crescent.position.z = crescentOn.position.z = 0.045;
  crescent.rotation.z = crescentOn.rotation.z = 0.3;
  crescent.castShadow = true;
  const moonHalo = halo("#dfe8ff", 1.1, 0.65);
  moonHalo.position.z = 0.12;
  crescentOn.add(moonHalo);
  const lampStem = new Kit();
  lampStem.add(new THREE.CylinderGeometry(0.075, 0.075, 0.026, 32), place(0.02, -0.02, 0.016, [Math.PI / 2, 0, 0])).add(rod([0.03, -0.1, 0.03], [0, -0.3, 0.03], 0.012, 0.012, 14)).add(starGeo(0.045, 0.014), place(-0.052, 0.014, 0.05, [0, 0, 0.2]));
  moonLamp.add(crescent, crescentOn, lampStem.mesh(silver()), dialWheels([..."0000"], 0.075, silver(), { paper: "#f1f4ff", ink: "#26305e", gap: "#26305e" }).translateY(-0.345).translateZ(0.035));
  const moonLampLight = new THREE.PointLight("#dfe8ff", 0, 3, 1.5);
  moonLampLight.position.set(0, 0, 0.3);
  moonLamp.add(moonLampLight);
  moonLamp.add(hitBox(0.42, 0.72, 0.15, 0, -0.12, 0.06));
  moonLamp.position.set(0.9, 1.75, 0);
  moonNorth.add(moonLamp);

  // 별무늬 이불을 덮은 침대
  const moonBed = hotspot(new THREE.Group(), "moonBed");
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.62, 0);
  headShape.lineTo(-0.62, 0.86);
  headShape.bezierCurveTo(-0.6, 1.0, -0.36, 0.98, -0.3, 1.08);
  headShape.bezierCurveTo(-0.22, 1.24, 0.22, 1.24, 0.3, 1.08);
  headShape.bezierCurveTo(0.36, 0.98, 0.6, 1.0, 0.62, 0.86);
  headShape.lineTo(0.62, 0);
  const headBoard = new THREE.Mesh(new THREE.ExtrudeGeometry(headShape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 }), plum());
  headBoard.position.z = 0.014;
  headBoard.castShadow = headBoard.receiveShadow = true;
  const crest = new Kit();
  crest.add(crescentGeo(0.075, 0.012), place(0, 1.05, 0.07)).add(starGeo(0.03, 0.008), place(-0.022, 1.05, 0.074)).add(starGeo(0.026, 0.008), place(-0.42, 0.86, 0.072, [0, 0, 0.2])).add(starGeo(0.026, 0.008), place(0.42, 0.86, 0.072, [0, 0, -0.2]));
  const bedKit = new Kit();
  bedKit.box(0.045, 0.2, 1.98, -0.585, 0.26, 1.06).box(0.045, 0.2, 1.98, 0.585, 0.26, 1.06).box(1.22, 0.46, 0.05, 0, 0.3, 2.07).box(1.26, 0.035, 0.075, 0, 0.545, 2.07);
  for (const s of [-1, 1]) bedKit.add(lathe([[0, 0], [0.028, 0], [0.036, 0.03], [0.032, 0.06], [0.036, 0.09], [0.036, 0.56], [0.045, 0.58], [0.03, 0.61], [0.045, 0.65], [0.036, 0.69], [0, 0.705]], 22), place(s * 0.605, 0, 2.07));
  bedKit.add(mouldingGeometry(1.0, 0.26, PROFILE.bead, false, 0.9), place(0, 0.32, 2.0955));
  moonBed.add(headBoard, crest.mesh(gold()), bedKit.mesh(plumDark()), box(1.12, 0.2, 1.96, mat("#f6f3ff", { surface: "cloth", roughness: 0.95 }), 0, 0.42, 1.06, 0.05));
  const quilt = printed(canvasTexture(900, 900, (g) => {
    const tones = ["#5b70cc", "#8496ea", "#6f5fb8", "#7288de", "#9a86d8", "#4f63bb"];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        g.fillStyle = tones[(r * 2 + c * 5) % 6];
        g.fillRect(c * 300, r * 300, 300, 300);
        if ((r + c) % 2) drawStar(g, c * 300 + 150, r * 300 + 156, 92, "#fff0b4");
        else moonArt(g, c * 300 + 138, r * 300 + 150, 74, { body: "#fff0b4", line: "#fff0b4", face: false });
        g.strokeStyle = "rgba(255,255,255,0.6)";
        g.lineWidth = 5;
        g.setLineDash([18, 14]);
        g.strokeRect(c * 300 + 17, r * 300 + 17, 266, 266);
        g.setLineDash([]);
      }
  }), [0.72, 0.72], { weave: 0.006, relief: 0.25, roughness: 0.95 });
  const cover = new Kit();
  cover.add(bevelBox(1.27, 0.3, 1.34, true, 0.07), place(0, 0.415, 1.36));
  moonBed.add(cover.mesh(quilt), box(1.285, 0.075, 0.2, mat("#fff6e4", { surface: "cloth", roughness: 0.95 }), 0, 0.54, 0.7, 0.034));
  /** 네 귀가 뾰족한 폭신한 베개 */
  const pillowGeo = (w: number, h: number, d: number) => {
    const geo = new THREE.BoxGeometry(w, h, d, 18, 2, 12);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const [u, t] = [(p.getX(i) * 2) / w, (p.getZ(i) * 2) / d];
      const puff = Math.sqrt(Math.max(0, 1 - u ** 4)) * Math.sqrt(Math.max(0, 1 - t ** 4));
      p.setXYZ(i, p.getX(i) * (1 - 0.07 * (1 - t * t)), p.getY(i) * (0.1 + 0.9 * puff), p.getZ(i) * (1 - 0.09 * (1 - u * u)));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const pillows = new Kit();
  pillows.add(pillowGeo(0.5, 0.17, 0.34), place(0.29, 0.6, 0.3, [0.22, 0, 0]));
  pillows.add(pillowGeo(0.5, 0.17, 0.34), place(-0.27, 0.605, 0.36, [0.12, 1.12, 0.1])); // 낮의 방 쪽을 보고 놓인 베개
  moonBed.add(pillows.mesh(mat("#ffffff", { surface: "cloth", roughness: 0.95 })));
  moonBed.position.set(2.3, 0, 0);
  moonNorth.add(moonBed);

  /* ── 밤 · 남쪽: 달 시계, 별 상자, 망원경 ── */
  const moonSouth = moonWalls.south;
  const clockLitTex = canvasTexture(1640, 1520, (g) => {
    g.fillStyle = "#fbf6e4";
    g.fillRect(0, 0, 1640, 1520);
    g.strokeStyle = "#b9b1dc";
    g.lineWidth = 14;
    g.strokeRect(38, 38, 1564, 1444);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#4a4f86";
    g.font = "bold 124px sans-serif";
    g.fillText("달 시계", 820, 190);
    for (const x of [470, 1170]) drawStar(g, x, 186, 46, "#e9b94e");
    MOON_PHASES.forEach((p, i) => {
      const x = 330 + i * 490;
      drawMoon(g, x, 590, 196, p.lit, p.kind);
      g.fillStyle = "#1d2550";
      g.font = "bold 290px serif";
      g.fillText(String(p.n), x, 1030);
      g.fillStyle = "#e4def8";
      g.beginPath();
      g.roundRect(x - 135, 1230, 270, 126, 63);
      g.fill();
      g.fillStyle = "#4a4f86";
      g.font = "bold 82px sans-serif";
      g.fillText(["첫째", "둘째", "셋째"][i], x, 1297);
    });
  });
  const moonClock = hotspot(picture(0.82, 0.76, mat("#ffffff", { map: clockLitTex, roughness: 0.6 }), silver(), PROFILE.gilt, 0.9), "moonClock");
  const clockLit = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.76), new THREE.MeshBasicMaterial({ map: clockLitTex, toneMapped: false, color: "#f2efe6" }));
  clockLit.position.z = 0.0162;
  const clockDark = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.76), mat("#ffffff", { roughness: 0.35, map: canvasTexture(820, 760, (g) => {
    const d = g.createRadialGradient(410, 380, 40, 410, 380, 560);
    d.addColorStop(0, "#1c2350");
    d.addColorStop(1, "#0f1433");
    g.fillStyle = d;
    g.fillRect(0, 0, 820, 760);
    g.strokeStyle = "rgba(130,145,215,0.28)";
    g.lineWidth = 6;
    g.strokeRect(20, 20, 780, 720);
    for (const x of [165, 410, 655]) {
      g.beginPath();
      g.arc(x, 295, 98, 0, Math.PI * 2);
      g.stroke();
    }
  }) }));
  clockDark.position.z = 0.0166;
  const crown = new Kit();
  crown.add(crescentGeo(0.085, 0.02), place(0, 0.505, 0.02)).add(starGeo(0.034, 0.012), place(-0.026, 0.505, 0.026));
  moonClock.add(clockLit, clockDark, crown.mesh(silver()));
  moonClock.position.set(-1.6, 1.75, 0);
  moonSouth.add(moonClock);
  const clockSpot = new THREE.SpotLight("#fff2c8", 0, 4, 0.4, 0.5, 1);
  clockSpot.position.set(-1.6, 2.6, 2.0);
  clockSpot.target.position.set(-1.6, 1.75, 0);
  moonSouth.add(clockSpot, clockSpot.target);

  // 작은 탁자 위의 별 상자
  const starBox = hotspot(new THREE.Group(), "starBox");
  const tk = new Kit();
  tk.box(0.72, 0.034, 0.52, 0, 0.723, 0).box(0.62, 0.075, 0.42, 0, 0.67, 0);
  starBox.add(tk.mesh(plum()));
  for (const [x, z] of [[-0.29, -0.19], [0.29, -0.19], [-0.29, 0.19], [0.29, 0.19]]) starBox.add(turnedLeg(0.7, 0.032, plumDark()).translateX(x).translateZ(z));
  const navy = mat("#4a5fc0", { surface: "wood", roughness: 0.3 });
  const sb = new Kit();
  sb.box(0.36, 0.014, 0.26, 0, 0.7475, 0);
  for (const s of [-1, 1]) sb.box(0.016, 0.15, 0.26, s * 0.172, 0.822, 0).box(0.33, 0.15, 0.016, 0, 0.822, s * 0.122);
  starBox.add(sb.mesh(navy));
  const lining = new Kit();
  lining.box(0.326, 0.012, 0.226, 0, 0.768, 0);
  for (const s of [-1, 1]) lining.box(0.006, 0.12, 0.226, s * 0.161, 0.826, 0).box(0.326, 0.12, 0.006, 0, 0.826, s * 0.111);
  starBox.add(lining.mesh(mat("#c9a4ea", { surface: "velvet", roughness: 1 })));
  const corners = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.752, 0.89]) corners.box(0.04, 0.02, 0.04, x * 0.165, y, z * 0.115);
  starBox.add(corners.mesh(silver()));
  const sbLid = new THREE.Group();
  sbLid.position.set(0, 0.9, -0.13);
  sbLid.add(box(0.38, 0.036, 0.28, navy, 0, 0.019, 0.13, 0.012), box(0.3, 0.02, 0.2, navy, 0, 0.044, 0.13, 0.009));
  const lidStar = new Kit();
  lidStar.add(starGeo(0.066, 0.008), place(0, 0.055, 0.13, [-Math.PI / 2, 0, 0]));
  for (const [x, z] of [[-0.11, 0.07], [0.11, 0.07], [-0.11, 0.19], [0.11, 0.19]]) lidStar.add(starGeo(0.017, 0.005), place(x, 0.0545, z, [-Math.PI / 2, 0, 0]));
  sbLid.add(lidStar.mesh(gold()));
  starBox.add(sbLid);
  // 별가루
  const dust = new Kit();
  const dr = seeded(12);
  for (let i = 0; i < 26; i++) dust.add(starGeo(0.004 + dr() * 0.004, 0.0008), place((dr() - 0.5) * 0.28, 0.7755, (dr() - 0.5) * 0.18, [-Math.PI / 2, 0, dr() * 3]));
  starBox.add(dust.mesh(gold()), dialWheels(["♥", "♥", "♥", "♥"], 0.072, silver(), { paper: "#f1f4ff", ink: "#26305e", gap: "#26305e" }).translateY(0.822).translateZ(0.138));
  starBox.add(hitBox(0.75, 1.0, 0.55, 0, 0.5, 0));
  starBox.position.set(0.4, 0, 0.4);
  moonSouth.add(starBox);

  // 망원경 (벽에 그려진 별을 겨눈다)
  const telescope = hotspot(new THREE.Group(), "telescope");
  const legs = new Kit();
  const legMetal = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const at = (t: number): V3 => [Math.cos(a) * (0.04 + 0.26 * t), 1.1 - 1.08 * t, Math.sin(a) * (0.04 + 0.26 * t)];
    legs.add(rod(at(0), at(0.55), 0.02, 0.018, 12)).add(rod(at(0.5), at(0.97), 0.014, 0.012, 12));
    legMetal.add(rod(at(0.5), at(0.555), 0.023, 0.023, 14)).add(rod(at(0.95), at(1), 0.0155, 0.005, 12)).add(rod(at(0.6), [0, 0.5, 0], 0.0055, 0.0055, 8));
  }
  legMetal.add(new THREE.SphereGeometry(0.018, 14, 10), place(0, 0.5, 0));
  telescope.add(legs.mesh(plum()), legMetal.mesh(silver()), turned([[0, 1.06], [0.05, 1.06], [0.062, 1.075], [0.062, 1.11], [0.045, 1.125], [0.022, 1.14], [0.02, 1.2], [0, 1.21]], silver(), 28));
  const scope = new THREE.Group();
  scope.add(
    turned([[0.0465, -0.2], [0.0465, 0.2]], mat("#4a5fc0", { surface: "leather", roughness: 0.45 }), 32),
    turned([[0, -0.5], [0.024, -0.5], [0.031, -0.494], [0.031, -0.455], [0.022, -0.448], [0.022, -0.42], [0.029, -0.415], [0.029, -0.33], [0.034, -0.325], [0.034, -0.315], [0.0375, -0.31], [0.0375, -0.225], [0.05, -0.215], [0.052, -0.2], [0.05, -0.185], [0.046, -0.18]], silver(), 32),
    turned([[0.046, 0.18], [0.05, 0.185], [0.052, 0.2], [0.05, 0.215], [0.047, 0.22], [0.047, 0.27], [0.06, 0.285], [0.063, 0.3], [0.063, 0.345], [0.057, 0.35], [0.055, 0.31]], silver(), 32),
    turned([[0.046, -0.022], [0.05, -0.02], [0.05, 0.02], [0.046, 0.022]], silver(), 32)
  );
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 32), mat("#7fa8e8", { surface: false, metalness: 0.3, roughness: 0.05 }));
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.325;
  scope.add(lens);
  scope.position.set(0, 1.26, 0);
  scope.rotation.set(-1.0, 0.55, 0, "YXZ");
  telescope.add(scope, hitBox(0.6, 1.5, 0.5, 0, 0.75, 0));
  telescope.position.set(2.1, 0, 0.7);
  moonSouth.add(telescope);

  /* ── 밤 · 동쪽: 부엉이 시계, 촛대·그림자, 화장대·거울 ── */
  const moonEast = moonWalls.east;
  const owlClock = hotspot(new THREE.Group(), "owlClock");
  const owlOnBody = (x: number, y: number) => 0.09 + 0.12 * Math.sqrt(Math.max(0.02, 1 - (x / 0.3) ** 2 - (y / 0.42) ** 2));
  const feathers = new Kit();
  feathers.add(new THREE.SphereGeometry(1, 36, 28), place(0, 0, 0.09).multiply(new THREE.Matrix4().makeScale(0.3, 0.42, 0.12)), "#8f6549");
  // 깃털은 아래에서 위로 겹쳐 쌓는다
  const ft = seeded(21);
  for (let r = 0; r < 15; r++) {
    const y = -0.37 + r * 0.052;
    const half = 0.3 * Math.sqrt(Math.max(0, 1 - (y / 0.42) ** 2));
    const n = Math.max(2, Math.round((half * 2) / 0.062));
    for (let c = 0; c < n; c++) {
      const x = -half + ((c + (r % 2 ? 0.5 : 0.2) + 0.15) / n) * half * 2;
      if (Math.abs(x) > half * 0.97) continue;
      if (Math.abs(x) < 0.16 && y > -0.33 && y < -0.02) continue; // 배의 문 자리
      if (Math.abs(x) < 0.225 && y > 0.02 && y < 0.27) continue; // 얼굴 자리
      const belly = Math.abs(x) < half * 0.62 && y < 0.02;
      const tone = belly ? ["#e3bd92", "#d8ae80", "#ecc9a2"][Math.floor(ft() * 3)] : ["#a87a58", "#98694a", "#8a5c40"][Math.floor(ft() * 3)];
      feathers.add(leafGeometry(0.092, 0.07, -0.25, 0.12), place(x, y + 0.045, owlOnBody(x, y) - 0.004, [0.16, (x / 0.3) * 0.75, Math.PI + x * 0.5]), tone);
    }
  }
  for (const s of [-1, 1]) {
    // 귀깃과 날개
    for (let k = 0; k < 3; k++) feathers.add(leafGeometry(0.2 - k * 0.035, 0.07, 0.2, 0.2), place(s * (0.115 + k * 0.032), 0.295 - k * 0.02, 0.145 - k * 0.01, [0.1, 0, s * (-0.34 - k * 0.16)]), ["#6f4a34", "#8f6549", "#a87a58"][k]);
    for (let k = 0; k < 6; k++) feathers.add(leafGeometry(0.3 - k * 0.02, 0.085, 0.12, 0.15), place(s * (0.3 - k * 0.014), 0.1 - k * 0.018, 0.07 + k * 0.012, [0.1, s * 0.7, Math.PI + s * (0.24 - k * 0.075)]), ["#6f4a34", "#7e553c", "#6f4a34", "#8f6549", "#7e553c", "#98694a"][k]);
  }
  owlClock.add(feathers.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })));
  const faceKit = new Kit();
  const eyeRing = new Kit();
  const irisKit = new Kit();
  const shut = new Kit();
  for (const s of [-1, 1]) {
    const [x, y, z] = [s * 0.107, 0.14, 0.212];
    for (let k = 0; k < 16; k++) faceKit.add(leafGeometry(0.052, 0.04, 0.2, 0.15), place(x, y, z - 0.008, [0, 0, (k / 16) * Math.PI * 2]).multiply(place(0, 0.082, 0, [-0.25, 0, 0])), k % 2 ? "#fff1d6" : "#f3d9b0");
    faceKit.add(new THREE.CircleGeometry(0.094, 40), place(x, y, z), "#fffaf0");
    eyeRing.add(lathe([[0.086, 0], [0.096, 0], [0.1, 0.007], [0.096, 0.014], [0.088, 0.014]], 44), place(x, y, z, [Math.PI / 2, 0, 0]));
    irisKit.add(new THREE.CircleGeometry(0.072, 36), place(x, y, z + 0.002), "#ffb92e").add(new THREE.CircleGeometry(0.044, 32), place(x, y, z + 0.004), "#1c1410").add(new THREE.CircleGeometry(0.014, 20), place(x + 0.018, y + 0.022, z + 0.006), "#ffffff");
    shut.add(new THREE.SphereGeometry(0.086, 30, 18), place(x, y, z).multiply(new THREE.Matrix4().makeScale(1, 1, 0.22)), "#c1906a");
    shut.add(pipe(Array.from({ length: 9 }, (_, k): V3 => {
      const a = Math.PI + 0.32 + (k / 8) * (Math.PI - 0.64);
      return [x + Math.cos(a) * 0.062, y + 0.008 + Math.sin(a) * 0.044, z + 0.0165];
    }), 0.0055, 26, 8), null, "#3f2718");
    for (const a of [-2.35, -1.571, -0.79]) shut.add(rod([x + Math.cos(a) * 0.05, y - 0.036 - Math.abs(Math.cos(a)) * -0.01, z + 0.016], [x + Math.cos(a) * 0.066, y - 0.062 - Math.abs(Math.cos(a)) * -0.018, z + 0.015], 0.0035, 0.002, 6), null, "#3f2718");
  }
  const eyesOpen = irisKit.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.18 }));
  const eyesClosed = shut.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.6 }));
  owlClock.add(faceKit.mesh(mat("#ffffff", { surface: false, vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })), eyeRing.mesh(brass()), eyesOpen, eyesClosed);
  const owlBeak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.085, 5), mat("#f2a03a", { surface: false, roughness: 0.4 }));
  owlBeak.rotation.set(Math.PI - 0.25, 0, 0);
  owlBeak.position.set(0, 0.075, 0.225);
  owlClock.add(owlBeak);
  // 배의 문: 안쪽은 작은 빈칸
  const BZ = 0.222;
  owlClock.add(box(0.29, 0.23, 0.06, mat("#7a523a", { surface: "wood", roughness: 0.5 }), 0, -0.2, BZ - 0.036, 0.006), moulding(0.26, 0.2, PROFILE.bead, brass(), false, 0.7).translateY(-0.2).translateZ(BZ - 0.008), new THREE.Mesh(new THREE.PlaneGeometry(0.262, 0.202), mat("#6a3f86", { surface: "velvet", roughness: 1 })).translateY(-0.2).translateZ(BZ - 0.0045));
  const bellyDoor = new THREE.Group();
  bellyDoor.position.set(-0.13, -0.2, BZ + 0.004);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.19), mat("#ffffff", { roughness: 0.45, map: canvasTexture(1000, 760, (g) => {
    g.fillStyle = "#c99a68";
    g.fillRect(0, 0, 1000, 760);
    g.fillStyle = "#20344a";
    g.beginPath();
    g.roundRect(60, 40, 880, 150, 26);
    g.fill();
    g.fillStyle = "#9fe6c8";
    g.font = "bold 112px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("– – : – –", 500, 118);
    [..."1234567890"].forEach((n, i) => {
      const [c, r] = i < 9 ? [i % 5, Math.floor(i / 5)] : [4, 1];
      const [x, y] = [60 + c * 180, 232 + r * 250];
      g.fillStyle = "#8a5a34";
      g.beginPath();
      g.roundRect(x, y + 12, 160, 220, 28);
      g.fill();
      g.fillStyle = "#fff4dc";
      g.beginPath();
      g.roundRect(x, y, 160, 214, 28);
      g.fill();
      g.fillStyle = "#3a2414";
      g.font = "bold 142px sans-serif";
      g.fillText(n, x + 80, y + 114);
    });
  }) }));
  pad.position.set(0.13, 0, 0.0095);
  bellyDoor.add(box(0.262, 0.202, 0.016, mat("#c99a68", { surface: "wood", roughness: 0.45 }), 0.13, 0, 0, 0.004), pad);
  owlClock.add(bellyDoor);
  // 앉은 가지와 흔들이
  const twig = new Kit();
  twig.add(pipe([[-0.4, -0.425, 0.05], [-0.2, -0.4, 0.09], [0.05, -0.415, 0.1], [0.28, -0.395, 0.08], [0.42, -0.36, 0.05]], 0.024, 40, 12), null, "#7b5a40").add(rod([0.28, -0.395, 0.08], [0.37, -0.45, 0.08], 0.013, 0.007, 8), null, "#7b5a40");
  for (const [x, y, a] of [[-0.37, -0.41, 0.9], [-0.28, -0.42, 2.4], [0.36, -0.44, -2.2], [0.4, -0.36, -0.6]]) twig.add(leafGeometry(0.1, 0.05, 0.4, 0.2), place(x, y, 0.09, [0.4, 0, a]), "#7fae6e");
  for (const s of [-1, 1]) for (let k = -1; k < 2; k++) twig.add(rod([s * 0.09 + k * 0.022, -0.382, 0.115], [s * 0.09 + k * 0.026, -0.42, 0.135], 0.0095, 0.006, 8), null, "#f2a03a");
  owlClock.add(twig.mesh(mat("#ffffff", { surface: false, vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 })));
  owlClock.add(hitBox(0.65, 0.95, 0.3, 0, 0, 0.12));
  owlClock.position.set(-2.0, 1.75, 0);
  moonEast.add(owlClock);

  // 은 촛대가 놓인 탁자
  const candelabra = hotspot(new THREE.Group(), "candelabra");
  const ct = new Kit();
  ct.box(0.74, 0.034, 0.48, 0, 0.823, 0).box(0.63, 0.085, 0.38, 0, 0.765, 0).add(mouldingGeometry(0.44, 0.035, PROFILE.bead, false, 0.6), place(0, 0.765, 0.191));
  candelabra.add(ct.mesh(plum()));
  for (const [x, z] of [[-0.3, -0.175], [0.3, -0.175], [-0.3, 0.175], [0.3, 0.175]]) candelabra.add(turnedLeg(0.8, 0.034, plumDark()).translateX(x).translateZ(z));
  const runner = printed(canvasTexture(512, 512, (g) => {
    g.fillStyle = "#dfe4ff";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9; i++) drawStar(g, 86 + (i % 3) * 170, 86 + Math.floor(i / 3) * 170, 46, "#8b9be6");
  }), [0.3, 0.3], { weave: 0.006, relief: 0.1, roughness: 1 });
  const cloth2 = new Kit();
  cloth2.add(bevelBox(0.76, 0.004, 0.3, true, 0.0015), place(0, 0.8425, 0)).add(bevelBox(0.004, 0.17, 0.3, true, 0.0015), place(-0.378, 0.759, 0)).add(bevelBox(0.004, 0.17, 0.3, true, 0.0015), place(0.378, 0.759, 0));
  candelabra.add(cloth2.mesh(runner));
  candelabra.add(turned([[0, 0.844], [0.105, 0.844], [0.108, 0.852], [0.09, 0.866], [0.05, 0.876], [0.026, 0.9], [0.018, 0.93], [0.03, 0.95], [0.018, 0.97], [0.014, 1.02], [0.024, 1.04], [0.03, 1.055], [0.016, 1.075], [0.012, 1.1], [0.02, 1.12], [0.012, 1.14], [0, 1.15]], silver(), 36));
  const cArms = new Kit();
  const flames: THREE.Group[] = [];
  CANDLE_COLORS.forEach((c, i) => {
    const x = -0.225 + i * 0.15;
    const s = Math.sign(x);
    if (Math.abs(x) > 0.1) cArms.add(pipe([[0, 1.0, 0], [s * 0.09, 0.965, 0], [s * 0.19, 0.99, 0], [x, 1.06, 0], [x, 1.1, 0]], 0.0085, 36, 10));
    else cArms.add(pipe([[0, 1.05, 0], [s * 0.04, 1.03, 0], [x, 1.055, 0], [x, 1.1, 0]], 0.0085, 26, 10));
    cArms.add(lathe([[0, 0], [0.012, 0], [0.04, 0.012], [0.046, 0.018], [0.044, 0.02], [0.024, 0.017], [0.0255, 0.045], [0.0225, 0.045], [0.021, 0.02], [0, 0.018]], 28), place(x, 1.095, 0));
    const cdl = candle(LOCK_COLORS[c][1], i % 2 ? 0.215 : 0.165);
    cdl.g.position.set(x, 1.11, 0);
    flames.push(cdl.fire);
    candelabra.add(cdl.g);
  });
  candelabra.add(cArms.mesh(silver()));
  const candleLight = new THREE.PointLight("#ffcf8a", 0, 4.5, 1.4);
  candleLight.position.set(0, 1.5, 0.2);
  candelabra.add(candleLight);
  candelabra.add(hitBox(0.75, 1.5, 0.5, 0, 0.75, 0));
  candelabra.position.set(0, 0, 0.4);
  moonEast.add(candelabra);
  // 벽에 어른거리는 불빛과 동물 그림자
  const shadowTex = canvasTexture(1536, 640, (g) => {
    g.save();
    g.translate(768, 340);
    g.scale(1, 0.4);
    const s = g.createRadialGradient(0, 0, 120, 0, 0, 768);
    s.addColorStop(0, "rgba(255,222,150,0.92)");
    s.addColorStop(0.55, "rgba(255,214,140,0.72)");
    s.addColorStop(1, "rgba(255,206,130,0)");
    g.fillStyle = s;
    g.fillRect(-768, -850, 1536, 1700);
    g.restore();
    drawShadows(g, 230, 330, 3.9);
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.875), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }));
  shadowPlane.position.set(0, 2.05, 0.012);
  shadowPlane.userData.noPick = true;
  moonEast.add(shadowPlane);

  // 화장대
  const vanity = hotspot(new THREE.Group(), "vanity");
  const vk = new Kit();
  vk.box(1.16, 0.036, 0.5, 0, 0.766, 0.255).box(1.02, 0.17, 0.02, 0, 0.664, 0.05);
  for (const s of [-1, 1]) vk.box(0.02, 0.17, 0.4, s * 0.5, 0.664, 0.25).box(0.09, 0.17, 0.022, s * 0.466, 0.664, 0.455);
  vk.box(0.86, 0.016, 0.022, 0, 0.742, 0.455).box(0.86, 0.014, 0.022, 0, 0.586, 0.455);
  vanity.add(vk.mesh(plum()));
  for (const [x, z] of [[-0.5, 0.06], [0.5, 0.06], [-0.5, 0.445], [0.5, 0.445]]) vanity.add(turnedLeg(0.75, 0.036, plumDark()).translateX(x).translateZ(z));
  const vDrawer = new THREE.Group();
  const vt = new Kit();
  vt.box(0.8, 0.012, 0.38, 0, 0.6, 0.26).box(0.8, 0.1, 0.012, 0, 0.65, 0.075);
  for (const s of [-1, 1]) vt.box(0.012, 0.1, 0.38, s * 0.394, 0.65, 0.26);
  vDrawer.add(vt.mesh(mat("#b9a4dc", { surface: "wood", roughness: 0.6 })), box(0.85, 0.138, 0.024, mat("#9a90e2", { surface: "wood", roughness: 0.4 }), 0, 0.664, 0.4585, 0.005));
  const vKnobs = new Kit();
  for (const s of [-1, 1]) vKnobs.add(lathe([[0, 0], [0.009, 0], [0.008, 0.012], [0.017, 0.02], [0.018, 0.028], [0.01, 0.035], [0, 0.036]], 18), place(s * 0.27, 0.664, 0.47, [Math.PI / 2, 0, 0]));
  // 은빗
  vKnobs.box(0.13, 0.004, 0.018, 0.12, 0.608, 0.3, undefined, [0, 0.35, 0]);
  for (let i = 0; i < 14; i++) vKnobs.box(0.004, 0.0035, 0.03, 0.12 + Math.cos(0.35) * (-0.058 + i * 0.009) + Math.sin(0.35) * 0.022, 0.608, 0.3 - Math.sin(0.35) * (-0.058 + i * 0.009) + Math.cos(0.35) * 0.022, undefined, [0, 0.35, 0]);
  vDrawer.add(vKnobs.mesh(silver()), dialWheels(["해", "달", "별"], 0.085, silver(), { paper: "#f7f2ff", ink: "#3a2a5e", gap: "#3a2a5e" }).translateY(0.664).translateZ(0.478));
  vanity.add(vDrawer);
  // 화장대 위: 향수병, 분통, 손거울
  const glassA = turned([[0, 0], [0.036, 0], [0.042, 0.012], [0.04, 0.07], [0.02, 0.085], [0.012, 0.09], [0.012, 0.105], [0, 0.106]], mat("#ff9ecb", { surface: false, transparent: true, opacity: 0.72, roughness: 0.05 }), 28);
  glassA.position.set(-0.4, 0.785, 0.2);
  const glassB = turned([[0, 0], [0.03, 0], [0.05, 0.03], [0.05, 0.045], [0.018, 0.075], [0.011, 0.08], [0.011, 0.11], [0, 0.111]], mat("#8fd3ff", { surface: false, transparent: true, opacity: 0.72, roughness: 0.05 }), 28);
  glassB.position.set(-0.28, 0.785, 0.15);
  const topKit = new Kit();
  topKit.add(new THREE.SphereGeometry(0.017, 18, 14), place(-0.4, 0.9, 0.2)).add(starGeo(0.022, 0.008), place(-0.28, 0.912, 0.146)).add(lathe([[0, 0], [0.05, 0], [0.054, 0.006], [0.054, 0.036], [0, 0.036]], 32), place(0.36, 0.785, 0.2));
  const puff = turned([[0, 0], [0.053, 0], [0.056, 0.008], [0.04, 0.026], [0.014, 0.034], [0.014, 0.044], [0.02, 0.054], [0, 0.064]], mat("#ffd3e6", { surface: false, roughness: 0.35 }), 32);
  puff.position.set(0.36, 0.8215, 0.2);
  vanity.add(glassA, glassB, topKit.mesh(silver()), puff);
  vanity.add(hitBox(1.15, 0.8, 0.5, 0, 0.4, 0.25));
  vanity.position.set(2.0, 0, 0);
  moonEast.add(vanity);
  const vanityMirror = hotspot(new THREE.Group(), "vanityMirror");
  const [OX, OY] = [0.272, 0.374];
  const mirrorKit = new Kit();
  // 타원 테두리 + 구슬
  mirrorKit.add(pipe(Array.from({ length: 49 }, (_, i): V3 => [Math.cos((i / 48) * Math.PI * 2) * (OX + 0.022), Math.sin((i / 48) * Math.PI * 2) * (OY + 0.022), 0.012]), 0.023, 120, 14));
  for (let i = 0; i < 40; i++) mirrorKit.add(new THREE.SphereGeometry(0.0085, 12, 10), place(Math.cos((i / 40) * Math.PI * 2) * (OX - 0.004), Math.sin((i / 40) * Math.PI * 2) * (OY - 0.004), 0.018));
  mirrorKit.add(crescentGeo(0.055, 0.014), place(0, OY + 0.085, 0.004)).add(starGeo(0.026, 0.008), place(-0.018, OY + 0.085, 0.01));
  for (const s of [-1, 1]) mirrorKit.add(pipe([[s * 0.03, OY + 0.035, 0.012], [s * 0.1, OY + 0.05, 0.012], [s * 0.17, OY + 0.012, 0.012], [s * 0.2, OY - 0.03, 0.012]], 0.0085, 24, 9)).add(starGeo(0.02, 0.006), place(s * 0.13, OY + 0.055, 0.012));
  const glassMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 60), mat("#dfe7fb", { surface: false, metalness: 0.95, roughness: 0.04 }));
  glassMesh.scale.set(OX, OY, 1);
  glassMesh.position.z = 0.008;
  const glassGlow = new THREE.Mesh(new THREE.CircleGeometry(1, 60), glow("#eef4ff", 0.5));
  glassGlow.scale.set(OX, OY, 1);
  glassGlow.position.z = 0.0105;
  vanityMirror.add(mirrorKit.mesh(silver()), glassMesh, glassGlow);
  vanityMirror.add(hitBox(0.62, 0.9, 0.1, 0, 0.02, 0));
  vanityMirror.position.set(2.0, 1.5, 0.012);
  moonEast.add(vanityMirror);

  /* ── 상태 반영 ── */
  let last: GameState | null = null;
  const LEVER_UP = 0.5;
  const LEVER_DOWN = 2.5;
  const at = (x: number, z: number) => v(x, 0, z);
  // 큰 문 통로 (몸 반지름만큼 줄어드니 두 방 쪽으로 넉넉히 걸친다)
  const doorway = { minX: -1.0, maxX: 1.0, minZ: -DOOR.w / 2, maxZ: DOOR.w / 2 };

  return {
    scene,
    light: { fill: 1.05, exposure: 1.0 },
    shade: [
      { x: SUN_X, half: HALF, height: HEIGHT },
      { x: MOON_X, half: HALF, height: HEIGHT },
    ],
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
        doorway,
      ],
      solids: [desk, sunflowers, rockingChair, sundial, bookshelf, birdcage, chest, moonBed, starBox, telescope, candelabra, vanity],
    },
    closeups: {
      sunDesk: { scene: "sun_north", eye: v(-5.5, 1.55, -1.75), look: at(-5.5, -3.4).setY(0.75), hotspots: ["desk"] },
      sunLamp: { scene: "sun_north", eye: v(-4.65, 1.6, -2.1), look: v(-4.65, 1.6, -3.5), hotspots: ["sunLamp"] },
      sunflowers: { scene: "sun_north", eye: v(-1.6, 1.45, -1.75), look: v(-1.6, 1.25, -3.1), hotspots: ["sunflowers"] },
      sunLever: { scene: "sun_east", eye: v(-1.5, 1.45, LEVER_Z), look: v(-0.1, 1.1, LEVER_Z), hotspots: ["lever"] },
      sunPhoto: { scene: "sun_east", eye: v(-1.3, 1.6, HATCH_Z), look: v(-0.1, 1.45, HATCH_Z), hotspots: ["sunPhoto"] },
      owlPainting: { scene: "sun_south", eye: v(-1.6, 1.75, 1.9), look: v(-1.6, 1.75, 3.5), hotspots: ["owlPainting"] },
      sundial: { scene: "sun_south", eye: v(-3.6, 1.8, 1.05), look: v(-3.6, 0.95, 2.3), hotspots: ["sundial"] },
      bookshelf: { scene: "sun_south", eye: v(-5.6, 1.4, 1.4), look: v(-5.6, 1.1, 3.3), hotspots: ["bookshelf"] },
      sunWindow: { scene: "sun_west", eye: v(-3.95, 1.7, 0), look: v(-7.1, 0.84, 0), hotspots: ["sunWindow", "wateringCan"] },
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
      // 큰 문이 닫혀 있으면 걸어서 지나갈 수 없다
      doorway.maxZ = f.midDoorOpen ? DOOR.w / 2 : doorway.minZ;
      // 낮 · 북
      animate(drawer, { position: v(0, 0, f.deskOpen ? 0.32 : 0) });
      lampOn.visible = !!f.sunFinal;
      lampOff.visible = !f.sunFinal;
      sunLampLight.intensity = f.sunFinal ? 2.5 : 0;
      rayMat.color.set(f.sunFinal ? "#ffc53a" : "#e9b450");
      rayMat.emissive.set(f.sunFinal ? "#c77a10" : "#000000");
      (["sunFinal", "moonFinal"] as const).forEach((k, i) => {
        emblems[i].on.visible = !!f[k];
        emblems[i].off.visible = !f[k];
      });
      exitLeaves.forEach((p, i) => animate(p, { rotation: e(0, f.exitOpen ? (i ? 1.5 : -1.5) : 0, 0) }));
      exitLight.intensity = f.exitOpen ? 4 : 0;
      // 가운데 벽
      sunLever.diskG.visible = !!f.sunLeverReady;
      moonLever.diskG.visible = !!f.moonLeverReady;
      sunLever.wedge.visible = !!f.wedgeSun;
      moonLever.wedge.visible = !!f.wedgeMoon;
      for (const d of [sunDoor, moonDoor]) d.leaves.forEach((p, i) => animate(p, { rotation: e(0, f.midDoorOpen ? (i ? 1.45 : -1.45) : 0, 0) }));
      // 낮 · 남
      const pl = f.sundialOpen ? PLATE_OPEN : PLATE_CLOSED;
      animate(dialPlate, { position: pl.p, rotation: pl.r });
      swPanel.visible = !f.shelfOpen;
      plaque.visible = !!f.shelfOpen;
      const on = s.inputs.lk_twShelf ?? [];
      knobs.forEach((k, i) => (k.position.y = on.includes(String(i)) ? 0.077 : 0.017));
      // 낮 · 서
      prism.visible = !!f.prismSet;
      rainbow.visible = !!f.prismSet;
      animate(cageDoor, { rotation: e(0, f.cageOpen ? -1.9 : 0, 0) });
      cageLock.visible = !f.cageOpen;
      animate(topDrawer, { position: v(0, 0, f.chestOpen ? 0.3 : 0) });
      // 밤 · 북
      crescentOn.visible = !!f.moonFinal;
      crescent.visible = !f.moonFinal;
      moonLampLight.intensity = f.moonFinal ? 2.5 : 0;
      // 밤 · 남
      clockLit.visible = !!f.midDoorOpen;
      clockDark.visible = !f.midDoorOpen;
      clockSpot.intensity = f.midDoorOpen ? 4 : 0;
      animate(sbLid, { rotation: e(f.starBoxOpen ? -1.9 : 0, 0, 0) });
      // 밤 · 동
      eyesOpen.visible = !!f.owlOpen;
      eyesClosed.visible = !f.owlOpen;
      animate(bellyDoor, { rotation: e(0, f.owlOpen ? -1.9 : 0, 0) });
      flames.forEach((c) => (c.visible = !!f.candlesLit));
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
          flames.forEach((c) => c.userData.tick(t));
          shadowPlane.position.x = Math.sin(t * 2.3) * 0.02;
        }
      }
      mobileArm.rotation.y = Math.sin(t * 0.4) * 0.5;
      canary.position.y = 0.182 + Math.abs(Math.sin(t * 3)) * 0.012;
      canary.rotation.y = Math.sin(t * 0.7) * 0.6;
    },
  };
}
