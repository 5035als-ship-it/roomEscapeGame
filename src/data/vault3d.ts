import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { dayView } from "../engine/outdoor";
import { arrowPad, bush, bustFigure, chain as makeChain, chest as makeChest, cornice, hinge, Kit, moulding, mouldingGeometry, pipe, place, PROFILE, rivets, rod, rug as makeRug, strip, turned, turnedLeg, wainscot as panelling } from "../engine/props";
import { bevelBox, bricks, printed, seeded } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, textTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { GOLD_BARS, MEDALS, PHOTOS, PHOTO_WALLS, PORTS, SWITCH_LABELS, SWITCH_ON, WATCH } from "./vault";

/**
 * 「H의 금고」 3D 버전.
 * 짙은 초록 벽에 금색 몰딩, 체크무늬 대리석 바닥.
 * 북쪽엔 H 무늬가 새겨진 비밀 벽과 책상·지구본, 동쪽엔 유리장과 금덩이 더미,
 * 남쪽엔 거대한 원형 금고문과 벽금고, 서쪽엔 경보 스위치 판과 레이저 받침대.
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

const gold = () => mat("#eac269", { metalness: 0.85, roughness: 0.24 });
const darkGold = () => mat("#c79a42", { metalness: 0.8, roughness: 0.34 });
const steel = () => mat("#a9b2bc", { metalness: 0.75, roughness: 0.3 });
const darkSteel = () => mat("#6b737e", { metalness: 0.65, roughness: 0.38 });
const wood = () => mat("#8f5233", { surface: "wood", roughness: 0.38 });
const marble = () => mat("#f3eee2", { surface: "marble", roughness: 0.22 });
const clearGlass = (opacity = 0.16) => new THREE.MeshStandardMaterial({ color: "#dcedf4", transparent: true, opacity, roughness: 0.04, metalness: 0.1, depthWrite: false });

/** 작은 열쇠 무늬 벽지 (두 줄씩 엇갈려 이어진다) */
const paperArt = () =>
  canvasTexture(768, 768, (g) => {
    g.fillStyle = "#35755d";
    g.fillRect(0, 0, 768, 768);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "rgba(255,255,255,0.028)" : "rgba(0,30,20,0.05)";
      g.fillRect(i * 96, 0, 96, 768);
    }
    const key = (x: number, y: number, s: number) => {
      g.save();
      g.translate(x, y);
      g.scale(s, s);
      g.strokeStyle = g.fillStyle = "#6fae8c";
      g.lineWidth = 9;
      for (const [dx, dy] of [[-15, -52], [15, -52], [0, -76]]) {
        g.beginPath();
        g.arc(dx, dy, 14, 0, 7);
        g.stroke();
      }
      g.fillRect(-5, -40, 10, 104);
      g.fillRect(-13, -30, 26, 8);
      g.fillRect(5, 32, 22, 9);
      g.fillRect(5, 50, 16, 9);
      g.restore();
    };
    const gem = (x: number, y: number, r: number) => {
      g.fillStyle = "#d9b45c";
      g.beginPath();
      g.moveTo(x, y - r);
      g.lineTo(x + r * 0.62, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r * 0.62, y);
      g.fill();
    };
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        const [x, y] = [96 + c * 192, 96 + r * 192];
        if ((c + r) % 2) gem(x, y, 13);
        else key(x, y + 6, 0.62);
      }
    // 가는 금줄
    g.fillStyle = "rgba(217,180,92,0.55)";
    for (let i = 0; i < 4; i++) g.fillRect(i * 192 - 1.5, 0, 3, 768);
    g.fillRect(766.5, 0, 1.5, 768);
  });
let paper: THREE.Material;

const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, paper);

/** 벽 아래쪽 나무 판넬 + 금색 몰딩 */
function wainscot(x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0;
  const n = Math.max(1, Math.round(w / 1.02));
  g.add(panelling(w, 0.98, n, wood()));
  const trim = new Kit();
  for (let i = 0; i < n; i++) trim.add(mouldingGeometry(w / n - 0.28, 0.5, PROFILE.bead, false, 0.5), place(-w / 2 + (w / n) * (i + 0.5), 0.54, 0.031));
  g.add(trim.mesh(gold()), strip(w, [[0.044, 0.985], [0.06, 0.99], [0.066, 1.005], [0.06, 1.02], [0.044, 1.03], [0.03, 1.045], [0, 1.05]], gold()));
  g.position.x = (x0 + x1) / 2;
  return g;
}

/** 사진 액자 (벽 그룹 안에 놓는다). 보랏빛으로 본 뒤엔 보라색 숫자 배지가 붙는다 */
function photoFrame(id: string, w = 0.8, h = 0.66) {
  const p = PHOTOS.find((q) => q.id === id)!;
  const g = hotspot(new THREE.Group(), "photo", { room: id });
  g.add(box(w - 0.06, h - 0.06, 0.016, wood(), 0, 0, 0.012), moulding(w - 0.1, h - 0.1, PROFILE.gilt, gold(), false, 0.72).translateZ(0.01));
  const tex = canvasTexture(768, 630, (c) => {
    c.scale(3, 3);
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 256, 210);
    // 가운데가 환한 배경과 퍼지는 빛살
    const f = c.createRadialGradient(128, 84, 6, 128, 84, 150);
    f.addColorStop(0, "rgba(255,246,220,0.62)");
    f.addColorStop(0.55, "rgba(255,246,220,0.2)");
    f.addColorStop(1, "rgba(0,0,0,0.12)");
    c.fillStyle = f;
    c.fillRect(0, 0, 256, 210);
    c.fillStyle = "rgba(255,250,230,0.09)";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath();
      c.moveTo(128, 84);
      c.lineTo(128 + Math.cos(a - 0.13) * 220, 84 + Math.sin(a - 0.13) * 220);
      c.lineTo(128 + Math.cos(a + 0.13) * 220, 84 + Math.sin(a + 0.13) * 220);
      c.fill();
    }
    c.font = "104px serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.save();
    c.shadowColor = "rgba(20,10,0,0.45)";
    c.shadowBlur = 18;
    c.shadowOffsetY = 8;
    c.fillStyle = "#ffffff"; // 색이 투명하면 그림 글자도 같이 흐려진다
    c.fillText(p.emoji, 128, 86);
    c.restore();
    c.fillStyle = "#f3dfa6";
    c.beginPath();
    c.roundRect(48, 164, 160, 38, 5);
    c.fill();
    c.strokeStyle = "#a67c2c";
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = "#33230c";
    c.font = "bold 25px sans-serif";
    c.fillText(p.name, 128, 184.5, 148);
  });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), mat("#ffffff", { map: tex, roughness: 0.45 }));
  pic.position.z = 0.0215;
  g.add(pic);
  const badgeTex = canvasTexture(256, 256, (c) => {
    c.scale(4, 4);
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
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.1, 36), new THREE.MeshBasicMaterial({ map: badgeTex, toneMapped: false }));
  badge.position.set(w / 2 - 0.06, h / 2 - 0.06, 0.055);
  badge.visible = false;
  g.add(badge);
  g.add(hitBox(w + 0.06, h + 0.06, 0.12, 0, 0, 0.05));
  return { group: g, badge, id };
}

/** 금덩이 하나 (사다리꼴 기둥). 앞에 번호가 찍혀 있다 */
function goldBarMesh(n: string, fake: boolean) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.136, 0);
  shape.lineTo(0.136, 0);
  shape.lineTo(0.108, 0.068);
  shape.lineTo(-0.108, 0.068);
  shape.lineTo(-0.136, 0);
  const g = new THREE.Group();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.108, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 });
  geo.translate(0, 0.002, -0.054);
  const m = new THREE.Mesh(geo, mat("#ffd668", { surface: false, metalness: 0.55, roughness: 0.3 }));
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.082, 0.052), mat("#ffffff", {
    map: canvasTexture(256, 160, (c) => {
      c.fillStyle = "#e2b248";
      c.fillRect(0, 0, 256, 160);
      c.strokeStyle = "#9a7322";
      c.lineWidth = 10;
      c.strokeRect(12, 12, 232, 136);
      c.fillStyle = "#4a3208";
      c.font = "bold 124px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(n, 128, 86);
    }), roughness: 0.4 }));
  label.position.set(-0.02, 0.036, 0.0608);
  g.add(label);
  if (fake) {
    // 긁힌 자리로 회색 납이 보인다
    const lead = new Kit();
    lead.box(0.1, 0.004, 0.014, 0.03, 0.0735, 0.012, undefined, [0, 0.5, 0]).box(0.07, 0.004, 0.011, 0.045, 0.0735, -0.012, undefined, [0, 0.42, 0]).box(0.045, 0.004, 0.009, 0.0, 0.0735, 0.03, undefined, [0, 0.6, 0]);
    lead.box(0.042, 0.011, 0.004, 0.062, 0.043, 0.0608, undefined, [0, 0, 0.6]).box(0.03, 0.009, 0.004, 0.066, 0.026, 0.0608, undefined, [0, 0, 0.45]);
    g.add(lead.mesh(mat("#8b929a", { surface: false, roughness: 0.75 })));
  }
  return g;
}

/** 지구본에 그릴 땅 모양 (경도, 위도 순서로 이은 간단한 해안선) */
const LANDS: [string, number[]][] = [
  ["#ecd08a", [-168, 66, -156, 71, -130, 70, -110, 69, -95, 70, -84, 68, -82, 64, -93, 60, -90, 56, -81, 53, -78, 58, -72, 62, -64, 59, -56, 52, -65, 47, -70, 43, -76, 36, -81, 31, -80, 26, -85, 30, -92, 29, -97, 26, -96, 19, -90, 21, -87, 20, -88, 15, -83, 14, -81, 9, -84, 10, -93, 15, -105, 20, -112, 28, -118, 33, -124, 41, -124, 48, -133, 56, -147, 60, -160, 58, -166, 62]],
  ["#a9c77e", [-79, 9, -72, 12, -61, 10, -51, 4, -43, -3, -35, -7, -39, -15, -42, -23, -49, -27, -56, -35, -63, -40, -66, -47, -69, -53, -73, -52, -74, -42, -71, -30, -70, -18, -77, -13, -81, -5, -79, 2]],
  ["#eebc7d", [-6, 35, 10, 37, 20, 32, 32, 31, 36, 22, 43, 12, 51, 12, 42, -1, 39, -8, 40, -16, 35, -23, 31, -30, 24, -34, 18, -33, 13, -20, 12, -6, 9, 4, -5, 5, -13, 9, -17, 15, -15, 23, -10, 30]],
  ["#dcd592", [-9, 37, -9, 43, -2, 44, -4, 48, 2, 51, 8, 54, 10, 57, 13, 54, 21, 55, 24, 59, 29, 60, 23, 64, 18, 61, 16, 57, 12, 57, 6, 59, 6, 62, 14, 68, 25, 71, 41, 67, 60, 69, 72, 73, 86, 74, 105, 77, 130, 72, 158, 70, 178, 68, 176, 64, 164, 60, 160, 53, 156, 52, 157, 59, 142, 59, 135, 54, 140, 51, 135, 44, 128, 40, 129, 35, 126, 35, 125, 39, 121, 40, 119, 36, 122, 31, 117, 24, 108, 21, 109, 12, 105, 9, 101, 13, 104, 2, 99, 8, 97, 16, 90, 22, 86, 20, 80, 14, 77, 8, 73, 17, 69, 22, 62, 25, 57, 26, 59, 22, 52, 16, 43, 13, 36, 28, 35, 36, 27, 37, 26, 41, 23, 37, 19, 42, 13, 45, 18, 40, 15, 38, 10, 44, 3, 43, 0, 39, -5, 36]],
  ["#e9a579", [114, -22, 122, -18, 130, -12, 136, -12, 140, -17, 142, -11, 146, -19, 153, -27, 150, -37, 143, -39, 137, -34, 130, -32, 116, -35]],
  ["#f6f4ea", [-44, 60, -53, 66, -55, 71, -68, 76, -58, 82, -32, 83, -20, 76, -24, 70, -39, 65]],
  ["#dcd592", [-5, 50, 1, 52, -2, 56, -4, 59, -6, 56, -4, 54]],
  ["#f0c890", [130, 32, 136, 34, 141, 36, 142, 40, 145, 43, 141, 45, 139, 40, 136, 36]],
  ["#a9c77e", [109, 1, 117, 7, 118, 1, 115, -4, 110, -3]],
  ["#a9c77e", [95, 5, 104, -2, 106, -6, 101, -3]],
  ["#a9c77e", [131, -1, 141, -3, 150, -10, 141, -9, 133, -4]],
  ["#eebc7d", [44, -16, 50, -15, 47, -25, 44, -24]],
  ["#e9a579", [173, -35, 178, -38, 174, -41, 168, -46, 170, -42]],
  ["#f6f4ea", [-24, 65, -14, 66, -18, 63]],
];
/** 핀을 꽂은 도시 자리: 경도, 위도, 이름을 쓰는 쪽 (PORTS 와 같은 순서) */
const PINS: [number, number, 1 | -1][] = [[13.5, 43, 1], [3, 54.5, -1], [-68, -54, 1], [-77, -12, -1], [139, 36, 1]];

/** 바다·땅·눈금줄과 번호 핀이 있는 지구본 그림 */
const globeArt = () =>
  canvasTexture(2048, 1024, (c) => {
    const X = (lon: number) => ((lon + 180) / 360) * 2048;
    const Y = (lat: number) => ((90 - lat) / 180) * 1024;
    const sea = c.createLinearGradient(0, 0, 0, 1024);
    for (const [t, col] of [[0, "#e4f0ee"], [0.13, "#79b7c4"], [0.35, "#3f8fab"], [0.65, "#3a89a6"], [0.87, "#79b7c4"], [1, "#e4f0ee"]] as [number, string][]) sea.addColorStop(t, col);
    c.fillStyle = sea;
    c.fillRect(0, 0, 2048, 1024);
    c.strokeStyle = "rgba(255,255,255,0.24)";
    c.lineWidth = 2;
    for (let d = -180; d <= 180; d += 15) {
      c.beginPath();
      c.moveTo(X(d), 0);
      c.lineTo(X(d), 1024);
      if (Math.abs(d) <= 75) {
        c.moveTo(0, Y(d));
        c.lineTo(2048, Y(d));
      }
      c.stroke();
    }
    // 모서리를 둥글려 이은 해안선
    const coast = (p: number[]) => {
      const n = p.length / 2;
      const at = (i: number) => [X(p[(i % n) * 2]), Y(p[(i % n) * 2 + 1])];
      const half = (i: number) => at(i).map((q, k) => (q + at(i + 1)[k]) / 2) as [number, number];
      c.beginPath();
      c.moveTo(...half(0));
      for (let i = 1; i <= n; i++) c.quadraticCurveTo(at(i)[0], at(i)[1], ...half(i));
      c.closePath();
    };
    c.lineJoin = "round";
    for (const [w, a] of [[34, 0.16], [18, 0.26], [8, 0.4]])
      for (const [, p] of LANDS) {
        coast(p);
        c.strokeStyle = `rgba(214,244,240,${a})`;
        c.lineWidth = w;
        c.stroke();
      }
    const rnd = seeded(41);
    for (const [col, p] of LANDS) {
      c.save();
      coast(p);
      c.fillStyle = col;
      c.fill();
      c.clip();
      // 숲과 들 얼룩
      const xs = p.filter((_, i) => i % 2 === 0).map(X);
      const ys = p.filter((_, i) => i % 2).map(Y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      for (let i = 0; i < ((x1 - x0) * (y1 - y0)) / 900; i++) {
        c.fillStyle = rnd() < 0.55 ? "rgba(92,140,70,0.13)" : "rgba(150,96,40,0.12)";
        c.beginPath();
        c.ellipse(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), 12 + rnd() * 30, 8 + rnd() * 16, rnd() * 3, 0, 7);
        c.fill();
      }
      c.restore();
      coast(p);
      c.strokeStyle = "#7c6534";
      c.lineWidth = 3;
      c.stroke();
    }
    // 남쪽 끝 얼음 땅
    c.fillStyle = "#f6f4ea";
    c.beginPath();
    c.moveTo(0, 1024);
    for (let x = 0; x <= 2048; x += 32) c.lineTo(x, Y(-72) + Math.sin(x * 0.0123) * 22 + Math.sin(x * 0.0307) * 12);
    c.lineTo(2048, 1024);
    c.fill();
    // 번호 핀과 도시 이름. 둥근 지구본에 감기면 좁아지는 만큼 옆으로 늘려 쓴다
    PINS.forEach(([lon, lat, side], i) => {
      c.save();
      c.translate(X(lon), Y(lat));
      c.scale(1 / Math.cos((lat * Math.PI) / 180), 1);
      c.textBaseline = "middle";
      c.textAlign = side > 0 ? "left" : "right";
      c.font = "bold 46px sans-serif";
      c.lineWidth = 11;
      c.strokeStyle = "#143a49";
      c.strokeText(PORTS[i], side * 36, 3);
      c.fillStyle = "#ffffff";
      c.fillText(PORTS[i], side * 36, 3);
      c.fillStyle = "#ffd65c";
      c.strokeStyle = "#5e3f0c";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(0, 0, 27, 0, 7);
      c.fill();
      c.stroke();
      c.fillStyle = "#33220a";
      c.textAlign = "center";
      c.font = "bold 40px sans-serif";
      c.fillText(String(i + 1), 0, 3);
      c.restore();
    });
  });

/** 숫자 눈금이 둘린 금고 다이얼 손잡이. 앞이 +z */
function dialKnob(r: number) {
  const g = new THREE.Group();
  const body = turned([[0, 0], [r, 0], [r * 1.04, r * 0.06], [r * 1.0, r * 0.2], [0, r * 0.2]], mat("#3b4048", { surface: false, metalness: 0.5, roughness: 0.3 }), 48);
  body.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.985, 48), mat("#ffffff", { roughness: 0.35, map: canvasTexture(512, 512, (c) => {
    c.fillStyle = "#23262c";
    c.fillRect(0, 0, 512, 512);
    c.translate(256, 256);
    c.fillStyle = c.strokeStyle = "#f6f1e2";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 46px sans-serif";
    for (let i = 0; i < 40; i++) {
      c.save();
      c.rotate((i / 40) * Math.PI * 2);
      c.lineWidth = i % 5 ? 4 : 9;
      c.beginPath();
      c.moveTo(0, -248);
      c.lineTo(0, i % 5 ? -226 : -212);
      c.stroke();
      if (i % 5 === 0) c.fillText(String(i), 0, -180);
      c.restore();
    }
  }) }));
  face.position.z = r * 0.203;
  const grip = turned([[0, 0], [r * 0.56, 0], [r * 0.58, r * 0.05], [r * 0.5, r * 0.36], [r * 0.44, r * 0.42], [0, r * 0.43]], steel(), 36);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = r * 0.2;
  const ribs = new Kit();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ribs.add(rod([Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.24], [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.55], r * 0.035, r * 0.03, 6));
  }
  const mark = box(r * 0.07, r * 0.3, r * 0.02, mat("#e2483c", { surface: false, roughness: 0.4 }), 0, r * 0.25, r * 0.632, 0.001);
  g.add(body, face, grip, ribs.mesh(steel()), mark);
  return g;
}

/** 금테를 두른 대리석 받침기둥. 발치가 원점 */
function plinth(w: number, h: number) {
  const g = new THREE.Group();
  const k = new Kit();
  k.box(w + 0.1, 0.07, w + 0.1, 0, 0.035, 0).box(w + 0.05, 0.05, w + 0.05, 0, 0.095, 0);
  k.box(w - 0.02, h - 0.2, w - 0.02, 0, h / 2 + 0.02, 0);
  k.box(w + 0.05, 0.04, w + 0.05, 0, h - 0.065, 0).box(w + 0.1, 0.045, w + 0.1, 0, h - 0.0225, 0);
  const trim = new Kit();
  for (const y of [0.125, h - 0.09]) trim.box(w + 0.012, 0.014, w + 0.012, 0, y, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    trim.add(mouldingGeometry(w - 0.16, h - 0.36, PROFILE.bead, false, 0.7), place(Math.sin(a) * (w / 2 - 0.011), h / 2 + 0.02, Math.cos(a) * (w / 2 - 0.011), [0, a, 0]));
  }
  g.add(k.mesh(marble()), trim.mesh(gold()));
  return g;
}

/** 옛날 전화기 다이얼 원판 그림 */
const phoneDialArt = () =>
  canvasTexture(512, 512, (c) => {
    c.scale(4, 4);
    c.fillStyle = "#24262b";
    c.beginPath();
    c.arc(64, 64, 63, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#e6bd62";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(64, 64, 61, 0, Math.PI * 2);
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    [..."1234567890"].forEach((d, i) => {
      const a = (-60 - i * 28) * (Math.PI / 180);
      const [x, y] = [64 + Math.cos(a) * 44, 64 - Math.sin(a) * 44];
      c.fillStyle = "#fbf5e6";
      c.beginPath();
      c.arc(x, y, 10.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#23201c";
      c.font = "bold 14px sans-serif";
      c.fillText(d, x, y + 0.8);
    });
    c.fillStyle = "#e6bd62";
    c.beginPath();
    c.arc(64, 64, 20, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#4a3208";
    c.font = "bold 26px serif";
    c.fillText("H", 64, 65.5);
  });

export function createVault3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0f0c");
  scene.fog = new THREE.Fog("#0a0f0c", 8, 17);

  paper = printed(paperArt(), [0.96, 0.96], { relief: 0.35, grain: 0.5, roughness: 0.75 });
  scene.add(new THREE.HemisphereLight("#fff2da", "#8d7a5a", 1.0));
  const mainLight = new THREE.PointLight("#ffe0b0", 12, 0, 1.5);
  mainLight.position.set(0, 3.0, 0);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(1024, 1024);
  mainLight.shadow.bias = -0.002;
  scene.add(mainLight);

  // 황금 샹들리에
  const chand = new THREE.Group();
  chand.add(turned([[0, -0.2], [0.018, -0.19], [0.032, -0.16], [0.016, -0.13], [0.06, -0.07], [0.075, -0.03], [0.04, 0.02], [0.02, 0.07], [0.042, 0.13], [0.036, 0.17], [0.014, 0.21], [0.012, 0.32], [0, 0.32]], gold(), 30));
  const arms = new Kit();
  const bulbs = new Kit();
  const drops = new Kit();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const at = (d: number, y: number): [number, number, number] => [Math.cos(a) * d, y, Math.sin(a) * d];
    arms.add(pipe([at(0.05, -0.03), at(0.18, -0.12), at(0.36, -0.1), at(0.47, -0.03), at(0.48, 0.0)], 0.0105)).add(new THREE.CylinderGeometry(0.04, 0.016, 0.022, 20), place(...at(0.48, 0.008))).add(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 14), place(...at(0.48, 0.04)));
    arms.add(pipe([at(0.03, 0.14), at(0.14, 0.2), at(0.23, 0.15), at(0.24, 0.12)], 0.0065));
    bulbs.add(new THREE.LatheGeometry([[0, 0], [0.022, 0.012], [0.03, 0.034], [0.018, 0.062], [0.005, 0.086], [0, 0.088]].map(([r, y]) => new THREE.Vector2(r, y)), 16), place(...at(0.48, 0.064)));
    // 매달린 유리 방울
    for (const [d, y, s] of [[0.48, -0.045, 1], [0.24, 0.085, 0.9], [0.36, -0.145, 0.8], [0.13, -0.145, 0.8]]) drops.add(new THREE.OctahedronGeometry(0.021 * s, 0), place(...at(d, y)).multiply(new THREE.Matrix4().makeScale(0.8, 1.7, 0.8)));
    if (i % 2 === 0) {
      const glow = halo("#ffd896", 0.7, 0.34);
      glow.position.set(...at(0.48, 0.1));
      chand.add(glow);
    }
  }
  chand.add(arms.mesh(gold()), bulbs.mesh(new THREE.MeshBasicMaterial({ color: "#fff3d2", toneMapped: false })), drops.mesh(mat("#eef8ff", { surface: false, flatShading: true, metalness: 0.35, roughness: 0.05 })));
  chand.add(makeChain(0.26, gold(), 0.018).translateY(0.56), turned([[0.0, 0.52], [0.05, 0.54], [0.09, 0.56], [0.09, 0.565], [0, 0.565]], gold(), 28));
  chand.position.set(0, HEIGHT - 0.56, 0);
  chand.traverse((o) => {
    o.userData.noPick = true;
    o.castShadow = false; // 불빛 바로 옆이라 벽마다 커다란 그림자가 진다
  });
  scene.add(chand);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), bricks({ tones: ["#efe8d8", "#5d5852"], gap: "#b89a5c", brick: [0.5, 0.5], bond: false, checker: true, rough: 0, polish: 0.75, joint: 0.006, roughness: 0.24 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // 네모 칸으로 나뉜 천장
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#efe6cf", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  const grid = new Kit();
  const bead = new Kit();
  for (let i = -2; i <= 2; i++) {
    grid.box(HALF * 2, 0.1, 0.16, 0, HEIGHT - 0.05, i * 1.6).box(0.16, 0.1, HALF * 2, i * 1.6, HEIGHT - 0.05, 0);
    for (let j = -2; j <= 2; j++) bead.add(new THREE.CylinderGeometry(0.05, 0.02, 0.022, 22), place(i * 1.6, HEIGHT - 0.11, j * 1.6));
  }
  for (const m of [grid.mesh(wood()), bead.mesh(gold())]) {
    m.userData.noPick = true;
    m.castShadow = false;
    scene.add(m);
  }
  // 가운데 둥근 카펫 (금고문 모양)
  const roundRug = makeRug(3, 3, (g, W) => {
    const c = W / 2;
    const disc = (r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(c, c, c * r, 0, 7);
      g.fill();
    };
    for (const [r, col] of [[1, "#e2bb62"], [0.955, "#9c2f3b"], [0.8, "#e2bb62"], [0.785, "#86222f"], [0.5, "#e2bb62"], [0.482, "#b03a46"]] as [number, string][]) disc(r, col);
    g.fillStyle = "#e2bb62";
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.beginPath();
      g.arc(c + Math.cos(a) * c * 0.878, c + Math.sin(a) * c * 0.878, c * 0.032, 0, 7);
      g.fill();
    }
    g.strokeStyle = "#c9954a";
    g.lineWidth = W * 0.012;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * c * 0.53, c + Math.sin(a) * c * 0.53);
      g.lineTo(c + Math.cos(a) * c * 0.75, c + Math.sin(a) * c * 0.75);
      g.stroke();
    }
    g.fillStyle = "#f0d089";
    g.font = `bold ${W * 0.3}px serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("H", c, c * 1.03);
  }, { fringe: "#c79a42", round: true });
  roundRug.traverse((o) => (o.userData.noPick = true));
  scene.add(roundRug);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "north") {
      g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
      g.add(wainscot(-HALF, HALF));
    }
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.17), gold()));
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
  north.add(moulding(OW, OH, PROFILE.casing, gold(), true, 1.35).translateY(OH / 2));

  // 벽 너머: 아침 햇살이 드는 정원
  const garden = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.4), new THREE.MeshBasicMaterial({ map: dayView(1120, 864, { sun: [0.55, 0.27, 0.075], seed: 9 }), toneMapped: false }));
  sky.position.set(0, 2.5, -4.6);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.8), mat("#8fd06a", { surface: "leaf", roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, 0.004, -2.3);
  garden.add(sky, grass);
  // 구불구불한 돌길과 덤불, 꽃
  const stones = new Kit();
  const gr = seeded(12);
  for (let i = 0; i < 11; i++) stones.add(new THREE.CylinderGeometry(0.2 + gr() * 0.05, 0.22 + gr() * 0.05, 0.03, 9), place(Math.sin(i * 0.55) * 0.28 + (i % 2 ? 0.12 : -0.12), 0.014, -0.35 - i * 0.36, [0, gr() * 3, 0]).multiply(new THREE.Matrix4().makeScale(1.15, 1, 0.85)));
  garden.add(stones.mesh(mat("#e6dcc6", { surface: "stone", roughness: 0.9 })));
  for (const [x, z, r, s] of [[-1.25, -1.5, 0.42, 3], [1.3, -1.7, 0.46, 5], [-1.6, -2.9, 0.5, 7], [1.75, -3.1, 0.52, 9]]) {
    const b = bush(r, { seed: s, leaves: 70, tones: ["#5a9a48", "#74b557", "#8ccc66"] });
    b.position.set(x, 0, z);
    garden.add(b);
  }
  const flowers = new Kit();
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? -1 : 1;
    const [x, z] = [s * (0.55 + gr() * 0.9), -0.5 - gr() * 2.6];
    const h = 0.12 + gr() * 0.12;
    flowers.add(rod([x, 0, z], [x, h, z], 0.006, 0.005, 5), null, "#5a9a48");
    const tone = ["#ff7f9e", "#ffd24f", "#ffffff", "#c58af0"][i % 4];
    for (let k = 0; k < 5; k++) flowers.add(new THREE.SphereGeometry(0.022, 8, 6), place(x + Math.cos(k * 1.257) * 0.027, h, z + Math.sin(k * 1.257) * 0.027).multiply(new THREE.Matrix4().makeScale(1, 0.5, 1)), tone);
    flowers.add(new THREE.SphereGeometry(0.016, 8, 6), place(x, h + 0.008, z), "#ffb52e");
  }
  garden.add(flowers.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.8 })));
  const sunGlow = halo("#fff2c0", 3.4, 0.55);
  sunGlow.position.set(0.35, 3.72, -4.4);
  garden.add(sunGlow);
  const sunLight = new THREE.PointLight("#fff0c0", 0, 9, 1.2);
  sunLight.position.set(0, 2, -0.8);
  garden.add(sunLight);
  garden.traverse((o) => (o.userData.noPick = true));
  north.add(garden);

  const secretWall = hotspot(new THREE.Group(), "secretWall");
  // 금빛 문 두 짝. 가운데 둥근 문장은 반씩 나뉘어 붙어 있다
  const enamel = mat("#1f6a52", { surface: false, metalness: 0.2, roughness: 0.25 });
  const half = (sign: -1 | 1) => {
    const g = new THREE.Group();
    const cx = (sign * OW) / 4;
    g.add(box(OW / 2 - 0.004, OH, 0.08, darkGold(), cx, OH / 2, 0.04, 0.006));
    const k = new Kit();
    for (const [y, h] of [[0.44, 0.62], [2.52, 0.16]]) k.add(mouldingGeometry(OW / 2 - 0.24, h, PROFILE.bead, false, 1.4), place(cx, y, 0.078)).box(OW / 2 - 0.27, h - 0.03, 0.02, cx, y, 0.08);
    k.add(mouldingGeometry(OW / 2 - 0.1, OH - 0.1, PROFILE.bead, false, 0.9), place(cx, OH / 2, 0.079));
    // 무늬를 새긴 띠와 둥근 못
    for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.016, 14, 10), place(cx + (i - 2) * 0.14, 0.86, 0.08)).add(new THREE.SphereGeometry(0.016, 14, 10), place(cx + (i - 2) * 0.14, 2.38, 0.08));
    g.add(k.mesh(gold()));
    // 반원 문장: 초록 바탕과 금테, 둘레의 햇살
    const from = sign < 0 ? Math.PI / 2 : -Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 40, from, Math.PI), enamel);
    disc.position.set(0, 1.85, 0.096);
    const crest = new Kit();
    crest.add(new THREE.TorusGeometry(0.4, 0.024, 12, 44, Math.PI), place(0, 1.85, 0.094, [0, 0, from])).add(new THREE.TorusGeometry(0.33, 0.007, 8, 44, Math.PI), place(0, 1.85, 0.098, [0, 0, from]));
    for (let i = 0; i < 9; i++) {
      const a = from + ((i + 0.5) / 9) * Math.PI;
      const r = i % 2 ? 0.46 : 0.475;
      crest.add(new THREE.ConeGeometry(0.03, i % 2 ? 0.07 : 0.1, 4), place(Math.cos(a) * r, 1.85 + Math.sin(a) * r, 0.09, [0, 0, a - Math.PI / 2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.45)));
    }
    g.add(disc, crest.mesh(gold()));
    return g;
  };
  const leftHalf = half(-1);
  const rightHalf = half(1);
  const crestTex = textTexture("H", 512, 512, { bg: "rgba(0,0,0,0)", color: "#ffe29a", font: "bold 430px serif" });
  const crestH = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: crestTex, transparent: true, toneMapped: false }));
  crestH.position.set(0, 1.86, 0.105);
  // 덮개 + 열쇠 구멍 (열쇠를 꽂으면 내려간다)
  const cover = new THREE.Group();
  cover.add(box(0.86, 0.27, 0.026, gold(), 0, 1.2, 0.103, 0.01), moulding(0.76, 0.17, PROFILE.bead, darkGold(), false, 0.8).translateY(1.2).translateZ(0.115));
  cover.add(rivets([-0.4, 0.4].flatMap((x) => [1.1, 1.3].map((y) => [x, y, 0.116] as [number, number, number])), 0.012, darkGold()));
  const keyPlate = turned([[0, 0], [0.075, 0], [0.08, 0.008], [0.066, 0.016], [0, 0.018]], gold(), 32);
  keyPlate.rotation.x = Math.PI / 2;
  keyPlate.position.set(0, 0.93, 0.09);
  const slotKit = new Kit();
  slotKit.add(new THREE.CircleGeometry(0.017, 20), place(0, 0.942, 0.1092)).add(new THREE.PlaneGeometry(0.0145, 0.05), place(0, 0.912, 0.1092));
  const slot = slotKit.mesh(new THREE.MeshBasicMaterial({ color: "#1a1008" }));
  const lockBits = new THREE.Group();
  lockBits.add(keyPlate, slot);
  // 꽂힌 열쇠
  const keyRing = new THREE.Group();
  const keyKit = new Kit();
  keyKit.add(new THREE.TorusGeometry(0.042, 0.0115, 10, 32), place(0, 0.93, 0.205, [0, Math.PI / 2, 0])).add(rod([0, 0.93, 0.105], [0, 0.93, 0.165], 0.0095, 0.0095, 12)).add(new THREE.SphereGeometry(0.0145, 12, 10), place(0, 0.93, 0.158));
  keyRing.add(keyKit.mesh(gold()));
  // 숫자 다이얼 판
  const dialPlate = new THREE.Group();
  dialPlate.add(box(0.86, 0.27, 0.022, mat("#3a2616", { surface: "wood", roughness: 0.4 }), 0, 1.2, 0.099, 0.008), moulding(0.76, 0.17, PROFILE.bead, gold(), false, 0.9).translateY(1.2).translateZ(0.109));
  const dialFaceTex = canvasTexture(1216, 272, (c) => {
    c.fillStyle = "#2a1a0a";
    c.fillRect(0, 0, 1216, 272);
    for (let i = 0; i < 8; i++) {
      const x = 14 + i * 149;
      c.fillStyle = "#fbf4e0";
      c.fillRect(x, 12, 138, 248);
      const f = c.createLinearGradient(0, 12, 0, 260);
      f.addColorStop(0, "rgba(40,26,10,0.5)");
      f.addColorStop(0.28, "rgba(40,26,10,0)");
      f.addColorStop(0.72, "rgba(40,26,10,0)");
      f.addColorStop(1, "rgba(40,26,10,0.5)");
      c.fillStyle = f;
      c.fillRect(x, 12, 138, 248);
      c.fillStyle = "#221a12";
      c.font = "bold 150px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("0", x + 69, 144);
    }
  });
  const dialFace = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.17), new THREE.MeshBasicMaterial({ map: dialFaceTex, toneMapped: false }));
  dialFace.position.set(0, 1.2, 0.1115);
  dialPlate.add(dialFace);
  secretWall.add(leftHalf, rightHalf, crestH, cover, lockBits, keyRing, dialPlate);
  secretWall.add(hitBox(OW, OH, 0.2, 0, OH / 2, 0.1));
  north.add(secretWall);

  // 책상
  const desk = new THREE.Group();
  const dk = new Kit();
  dk.box(2.24, 0.04, 0.9, 0, 0.7905, 0).box(2.16, 0.03, 0.84, 0, 0.757, 0);
  for (const s of [-1, 1]) {
    dk.box(0.5, 0.62, 0.78, s * 0.82, 0.43, 0).box(0.54, 0.07, 0.82, s * 0.82, 0.085, 0);
    for (const [y, h] of [[0.6, 0.15], [0.4, 0.15], [0.2, 0.15]]) dk.add(mouldingGeometry(0.36, h - 0.035, PROFILE.bead, false, 0.8), place(s * 0.82, y, 0.389)).box(0.35, h - 0.045, 0.012, s * 0.82, y, 0.389);
    for (const x of [-0.2, 0.2]) for (const z of [-0.33, 0.33]) dk.add(new THREE.SphereGeometry(0.035, 16, 12), place(s * 0.82 + x, 0.03, z));
  }
  dk.box(1.2, 0.5, 0.035, 0, 0.5, -0.37);
  desk.add(dk.mesh(wood()));
  // 초록 가죽과 금줄을 두른 책상 위판
  const deskPad = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 0.66), printed(canvasTexture(1164, 396, (c) => {
    c.fillStyle = "#2f7359";
    c.fillRect(0, 0, 1164, 396);
    c.strokeStyle = "#e0b95f";
    c.lineWidth = 6;
    c.strokeRect(20, 20, 1124, 356);
    c.lineWidth = 2.5;
    c.strokeRect(34, 34, 1096, 328);
  }), [1.94, 0.66], { relief: 0.2, grain: 0.6, roughness: 0.5 }));
  deskPad.rotation.x = -Math.PI / 2;
  deskPad.position.y = 0.8125;
  deskPad.receiveShadow = true;
  desk.add(deskPad);
  const deskTrim = new Kit();
  for (const s of [-1, 1]) deskTrim.box(2.25, 0.012, 0.012, 0, 0.79, s * 0.449).box(0.012, 0.012, 0.9, s * 1.119, 0.79, 0);
  desk.add(deskTrim.mesh(gold()));
  desk.position.set(-2.55, 0, 0.5);
  north.add(desk);
  const DX = -2.55, DZ = 0.5;

  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerBox = new THREE.Group();
  drawerBox.add(box(1.08, 0.18, 0.034, mat("#a5643f", { surface: "wood", roughness: 0.36 }), 0, 0, 0.42, 0.007), moulding(0.98, 0.1, PROFILE.bead, gold(), false, 0.5).translateZ(0.4355));
  const tray = new Kit();
  tray.box(1.0, 0.016, 0.7, 0, -0.07, 0.06).box(0.016, 0.13, 0.7, -0.492, -0.012, 0.06).box(0.016, 0.13, 0.7, 0.492, -0.012, 0.06).box(1.0, 0.13, 0.016, 0, -0.012, -0.282);
  drawerBox.add(tray.mesh(mat("#c08a5c", { surface: "wood", roughness: 0.6 })));
  // 숫자 단추 판
  drawerBox.add(box(0.135, 0.135, 0.014, mat("#2f333a", { surface: false, metalness: 0.4, roughness: 0.4 }), 0, 0, 0.441, 0.005));
  const keys = new Kit();
  for (let i = 0; i < 9; i++) keys.box(0.03, 0.03, 0.01, (i % 3) * 0.039 - 0.039, 0.039 - Math.floor(i / 3) * 0.039, 0.451);
  drawerBox.add(keys.mesh(gold()));
  // 서랍 속 손전등과 점검표
  const flashlight = new THREE.Group();
  flashlight.add(turned([[0, -0.14], [0.022, -0.14], [0.026, -0.132], [0.026, 0.05], [0.024, 0.06]], mat("#4d5b70", { metalness: 0.5, roughness: 0.35 }), 26).rotateZ(-Math.PI / 2));
  flashlight.add(turned([[0.024, 0.055], [0.03, 0.062], [0.043, 0.1], [0.045, 0.13], [0.04, 0.134], [0.038, 0.12]], gold(), 28).rotateZ(-Math.PI / 2));
  const fLens = new THREE.Mesh(new THREE.CircleGeometry(0.0385, 26), mat("#fff6d2", { emissive: "#ffeeb0", emissiveIntensity: 0.4 }));
  fLens.rotation.y = Math.PI / 2;
  fLens.position.x = 0.125;
  flashlight.add(fLens, box(0.03, 0.008, 0.014, mat("#d9483c", { surface: false, roughness: 0.4 }), -0.02, 0.028, 0));
  flashlight.rotation.y = 0.35;
  flashlight.position.set(-0.22, 0.0, 0.16);
  const checklist = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.26), mat("#ffffff", { roughness: 0.85, map: canvasTexture(400, 520, (c) => {
    c.fillStyle = "#f8efd8";
    c.fillRect(0, 0, 400, 520);
    c.fillStyle = "#5b4630";
    c.fillRect(60, 44, 280, 22);
    for (let i = 0; i < 6; i++) {
      c.strokeStyle = "#8a7558";
      c.lineWidth = 5;
      c.strokeRect(44, 112 + i * 62, 30, 30);
      c.fillStyle = "#b7a586";
      c.fillRect(94, 120 + i * 62, 210 + ((i * 37) % 60), 12);
    }
  }) }));
  checklist.rotation.x = -Math.PI / 2;
  checklist.position.set(0.2, -0.045, 0.16);
  drawerBox.add(flashlight, checklist);
  drawerBox.position.set(0, 0, 0);
  drawer.add(drawerBox);
  drawer.add(hitBox(1.0, 0.22, 0.2, 0, 0, 0.42));
  drawer.position.set(DX, 0.64, DZ - 0.02);
  north.add(drawer);

  const lamp = hotspot(new THREE.Group(), "lamp");
  lamp.add(turned([[0, 0], [0.09, 0], [0.096, 0.008], [0.09, 0.02], [0.04, 0.03], [0.018, 0.042], [0.012, 0.06], [0.0115, 0.3], [0.017, 0.31], [0.012, 0.325], [0.0, 0.33]], gold(), 34));
  const armKit = new Kit();
  armKit.add(pipe([[-0.11, 0.35, 0], [-0.1, 0.31, 0], [0, 0.29, 0], [0.1, 0.31, 0], [0.11, 0.35, 0]], 0.0062, 30, 8));
  for (const s of [-1, 1]) armKit.add(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 18), place(s * 0.162, 0.368, 0, [0, 0, Math.PI / 2]));
  armKit.add(new THREE.CylinderGeometry(0.0014, 0.0014, 0.1, 5), place(0.075, 0.275, 0.035)).add(new THREE.SphereGeometry(0.0085, 12, 8), place(0.075, 0.222, 0.035));
  lamp.add(armKit.mesh(gold()));
  // 초록 유리 갓 (아래가 트인 반원통)
  const shadeGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.31, 30, 1, true, -Math.PI * 0.56, Math.PI * 1.12);
  shadeGeo.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  const shade = new THREE.Mesh(shadeGeo, mat("#2f9a68", { emissive: "#2aa86c", emissiveIntensity: 0.38, side: THREE.DoubleSide, roughness: 0.12 }));
  shade.position.y = 0.362;
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.2, 6, 14), new THREE.MeshBasicMaterial({ color: "#fff4d0", toneMapped: false }));
  tube.rotation.z = Math.PI / 2;
  tube.position.y = 0.352;
  const lampHalo = halo("#ffe9a8", 0.75, 0.4);
  lampHalo.position.set(0, 0.31, 0.05);
  lamp.add(shade, tube, lampHalo);
  const lampLight = new THREE.PointLight("#ffe6a0", 2.2, 3, 1.5);
  lampLight.position.y = 0.3;
  lamp.add(lampLight);
  lamp.add(hitBox(0.34, 0.5, 0.3, 0, 0.25, 0));
  lamp.position.set(DX - 0.85, 0.82, DZ - 0.2);
  north.add(lamp);

  const watch = hotspot(new THREE.Group(), "watch");
  const watchCase = turned([[0, 0], [0.06, 0], [0.072, 0.008], [0.074, 0.016], [0.068, 0.024], [0.062, 0.022], [0.061, 0.016], [0, 0.016]], gold(), 44);
  const watchFaceTex = canvasTexture(512, 512, (c) => {
    c.translate(256, 256);
    c.fillStyle = "#fbf6e6";
    c.beginPath();
    c.arc(0, 0, 254, 0, Math.PI * 2);
    c.fill();
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      c.strokeStyle = "#2a2018";
      c.lineWidth = i % 5 ? 3 : 9;
      c.beginPath();
      c.moveTo(Math.sin(a) * 238, -Math.cos(a) * 238);
      c.lineTo(Math.sin(a) * (i % 5 ? 226 : 214), -Math.cos(a) * (i % 5 ? 226 : 214));
      c.stroke();
    }
    c.fillStyle = "#2a2018";
    c.font = "bold 56px serif";
    for (let i = 1; i <= 12; i++) c.fillText(String(i), Math.sin((i / 12) * Math.PI * 2) * 176, -Math.cos((i / 12) * Math.PI * 2) * 176 + 3);
    const hand = (turn: number, len: number, w: number) => {
      const a = turn * Math.PI * 2;
      c.lineWidth = w;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-Math.sin(a) * 26, Math.cos(a) * 26);
      c.lineTo(Math.sin(a) * len, -Math.cos(a) * len);
      c.stroke();
    };
    hand((WATCH.h + WATCH.m / 60) / 12, 112, 22);
    hand(WATCH.m / 60, 184, 13);
    c.beginPath();
    c.arc(0, 0, 19, 0, 7);
    c.fill();
  });
  const watchFace = new THREE.Mesh(new THREE.CircleGeometry(0.061, 40), mat("#ffffff", { map: watchFaceTex, roughness: 0.35 }));
  watchFace.rotation.x = -Math.PI / 2;
  watchFace.position.y = 0.0172;
  const watchBits = new Kit();
  watchBits.add(new THREE.TorusGeometry(0.02, 0.0045, 8, 26), place(0, 0.01, -0.098, [Math.PI / 2, 0, 0])).add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 14), place(0, 0.012, -0.08, [Math.PI / 2, 0, 0]));
  // 구불구불 놓인 줄
  const trail = new THREE.CatmullRomCurve3([v(0.02, 0.004, -0.1), v(0.09, 0.004, -0.12), v(0.13, 0.004, -0.05), v(0.1, 0.004, 0.03), v(0.14, 0.004, 0.09), v(0.2, 0.004, 0.06)]);
  for (let i = 0; i <= 34; i++) {
    const p = trail.getPointAt(i / 34);
    const q = trail.getTangentAt(i / 34);
    watchBits.add(new THREE.TorusGeometry(0.0062, 0.0019, 6, 12), place(p.x, p.y, p.z, [i % 2 ? Math.PI / 2 : 0.35, -Math.atan2(q.z, q.x), 0]));
  }
  watch.add(watchCase, watchFace, watchBits.mesh(gold()));
  watch.add(hitBox(0.2, 0.08, 0.22, 0, 0.03, -0.02));
  watch.position.set(DX - 0.4, 0.82, DZ + 0.15);
  north.add(watch);

  const phone = hotspot(new THREE.Group(), "phone");
  const lacquer = () => mat("#3a3d45", { surface: false, metalness: 0.15, roughness: 0.16 });
  const pk = new Kit();
  pk.add(bevelBox(0.27, 0.03, 0.23, true, 0.013), place(0, 0.018, 0));
  pk.add(new THREE.LatheGeometry([[0, 0.028], [0.128, 0.028], [0.132, 0.036], [0.118, 0.05], [0.09, 0.085], [0.066, 0.12], [0.056, 0.13], [0, 0.132]].map(([r, y]) => new THREE.Vector2(r, y)), 40), new THREE.Matrix4().makeScale(1, 1, 0.82).setPosition(0, 0, -0.012));
  phone.add(pk.mesh(lacquer()));
  const handset = new THREE.Group();
  const hsk = new Kit();
  hsk.add(pipe([[-0.14, 0, 0], [-0.09, 0.026, 0], [0, 0.034, 0], [0.09, 0.026, 0], [0.14, 0, 0]], 0.0165, 30, 14));
  for (const s of [-1, 1]) hsk.add(new THREE.LatheGeometry([[0, -0.03], [0.034, -0.03], [0.038, -0.024], [0.034, -0.012], [0.022, 0.004], [0.018, 0.016], [0, 0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 26), place(s * 0.142, -0.002, 0, [0, 0, s * 0.18]));
  handset.add(hsk.mesh(lacquer()));
  handset.position.set(0, 0.168, -0.03);
  phone.add(handset);
  const cradle = new Kit();
  for (const s of [-1, 1]) cradle.add(pipe([[s * 0.045, 0.125, -0.03], [s * 0.052, 0.15, -0.03], [s * 0.052, 0.172, -0.054], [s * 0.052, 0.19, -0.06]], 0.005, 16, 8)).add(pipe([[s * 0.052, 0.15, -0.03], [s * 0.052, 0.172, -0.006], [s * 0.052, 0.19, 0.0]], 0.005, 12, 8));
  phone.add(cradle.mesh(gold()));
  // 꼬불꼬불한 전화선
  const cord: [number, number, number][] = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const [cx, cy, cz] = [-0.15 - Math.sin(t * Math.PI) * 0.05, 0.142 * (1 - t) + 0.012, -0.03 + t * 0.07];
    cord.push([cx + Math.cos(i * 1.1) * 0.0075, cy + Math.sin(i * 1.1) * 0.0075, cz]);
  }
  const cordKit = new Kit();
  cordKit.add(pipe(cord, 0.0022, 240, 5));
  phone.add(cordKit.mesh(lacquer()));
  const phoneDialTex = phoneDialArt();
  const dialMount = new THREE.Group(); // 비스듬한 앞면
  dialMount.position.set(0, 0.083, 0.062);
  dialMount.rotation.x = -0.72;
  const dialHole = turned([[0, 0.0], [0.076, 0.0], [0.082, 0.004], [0.082, 0.012], [0.076, 0.016], [0.071, 0.012], [0.07, 0.004], [0, 0.004]], gold(), 40);
  dialHole.rotation.x = Math.PI / 2;
  const holeDark = new THREE.Mesh(new THREE.CircleGeometry(0.07, 32), new THREE.MeshBasicMaterial({ color: "#0d0c0e" }));
  holeDark.position.z = 0.0062;
  const phoneDialMesh = new THREE.Mesh(new THREE.CircleGeometry(0.0715, 40), mat("#ffffff", { map: phoneDialTex, roughness: 0.35 }));
  phoneDialMesh.position.z = 0.0155;
  dialMount.add(dialHole, holeDark, phoneDialMesh);
  phone.add(dialMount);
  phone.add(hitBox(0.34, 0.24, 0.3, 0, 0.1, 0));
  phone.position.set(DX + 0.25, 0.82, DZ - 0.05);
  north.add(phone);

  const letter = hotspot(new THREE.Group(), "letter");
  const letterMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), mat("#ffffff", { roughness: 0.85, map: canvasTexture(480, 320, (c) => {
    c.fillStyle = "#f8edd2";
    c.fillRect(0, 0, 480, 320);
    c.fillStyle = "rgba(150,110,60,0.14)";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(240, 186);
    c.lineTo(480, 0);
    c.fill();
    c.strokeStyle = "rgba(120,86,44,0.55)";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(240, 186);
    c.lineTo(480, 0);
    c.moveTo(0, 320);
    c.lineTo(190, 150);
    c.moveTo(480, 320);
    c.lineTo(290, 150);
    c.stroke();
    c.strokeRect(2, 2, 476, 316);
  }) }));
  letterMesh.rotation.set(-Math.PI / 2, 0, 0.12);
  const seal = turned([[0, 0], [0.02, 0], [0.0215, 0.003], [0.0175, 0.005], [0.016, 0.004], [0, 0.004]], mat("#c43a34", { surface: false, roughness: 0.3 }), 22);
  seal.position.set(-0.002, 0.001, 0.012);
  letter.add(letterMesh, seal, hitBox(0.28, 0.05, 0.2, 0, 0.02, 0));
  letter.position.set(DX + 0.75, 0.822, DZ + 0.15);
  north.add(letter);

  // 지구본 (받침 서랍 = 방향 자물쇠)
  const GX = 2.3, GZ = 0.6;
  const globeDrawer = hotspot(new THREE.Group(), "globeDrawer");
  const gk = new Kit();
  gk.box(0.74, 0.7, 0.64, 0, 0.48, 0).box(0.8, 0.055, 0.7, 0, 0.13, 0).box(0.79, 0.03, 0.69, 0, 0.82, 0).box(0.85, 0.045, 0.75, 0, 0.8575, 0);
  for (const s of [-1, 1]) {
    gk.add(mouldingGeometry(0.29, 0.28, PROFILE.bead, false, 0.9), place(s * 0.172, 0.34, 0.319)).box(0.27, 0.26, 0.012, s * 0.172, 0.34, 0.32);
    gk.add(mouldingGeometry(0.48, 0.5, PROFILE.bead, false, 0.9), place(s * 0.369, 0.48, 0, [0, (s * Math.PI) / 2, 0]));
  }
  globeDrawer.add(gk.mesh(wood()));
  const gTrim = new Kit();
  for (const x of [-0.31, 0.31]) for (const z of [-0.26, 0.26]) gTrim.add(new THREE.SphereGeometry(0.055, 20, 14), place(x, 0.052, z));
  for (const s of [-1, 1]) gTrim.box(0.855, 0.012, 0.012, 0, 0.857, s * 0.374).box(0.012, 0.012, 0.755, s * 0.424, 0.857, 0).add(new THREE.SphereGeometry(0.014, 14, 10), place(s * 0.035, 0.34, 0.34));
  globeDrawer.add(gTrim.mesh(gold()));
  const gHole = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), new THREE.MeshBasicMaterial({ color: "#2a170d" }));
  gHole.position.set(0, 0.62, 0.3205);
  globeDrawer.add(gHole);
  const gDrawer = new THREE.Group();
  gDrawer.add(box(0.62, 0.18, 0.034, mat("#a5643f", { surface: "wood", roughness: 0.36 }), 0, 0, 0.339, 0.007), moulding(0.54, 0.1, PROFILE.bead, gold(), false, 0.5).translateZ(0.354));
  const gTray = new Kit();
  gTray.box(0.54, 0.014, 0.54, 0, -0.066, 0.055).box(0.014, 0.12, 0.54, -0.263, -0.012, 0.055).box(0.014, 0.12, 0.54, 0.263, -0.012, 0.055).box(0.54, 0.12, 0.014, 0, -0.012, -0.21);
  gDrawer.add(gTray.mesh(mat("#c08a5c", { surface: "wood", roughness: 0.6 })));
  gDrawer.add(box(0.5, 0.012, 0.5, mat("#a8323f", { surface: "velvet", roughness: 1 }), 0, -0.054, 0.055, 0.004));
  // 네 방향 화살표가 새겨진 자물쇠
  gDrawer.add(box(0.15, 0.15, 0.016, darkGold(), 0, 0, 0.361, 0.005));
  const compass = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), mat("#ffffff", { map: arrowPad(), roughness: 0.45 }));
  compass.position.set(0, 0, 0.3696);
  gDrawer.add(compass);
  const goldKey = new THREE.Group();
  const kk = new Kit();
  kk.add(new THREE.TorusGeometry(0.042, 0.0105, 10, 30), place(-0.1, 0, 0, [Math.PI / 2, 0, 0])).add(rod([-0.058, 0, 0], [0.11, 0, 0], 0.0085, 0.0085, 12));
  kk.add(new THREE.SphereGeometry(0.0145, 12, 10), place(-0.052, 0, 0)).add(new THREE.SphereGeometry(0.0125, 12, 10), place(0.112, 0, 0)).add(new THREE.TorusGeometry(0.0125, 0.0035, 8, 18), place(-0.03, 0, 0, [0, Math.PI / 2, 0]));
  kk.box(0.016, 0.011, 0.045, 0.09, 0, 0.026).box(0.016, 0.011, 0.034, 0.062, 0, 0.021).box(0.011, 0.009, 0.05, -0.114, 0, 0).box(0.011, 0.009, 0.05, -0.088, 0, 0).box(0.024, 0.009, 0.011, -0.101, 0, 0);
  goldKey.add(kk.mesh(gold()));
  goldKey.rotation.set(0, 0.3, 0);
  goldKey.position.set(0, -0.034, 0.1);
  const keyGlow = new THREE.PointLight("#ffe7a0", 0, 1.2, 1.5);
  keyGlow.position.set(0, 0.4, 0.3);
  gDrawer.add(goldKey, keyGlow);
  gDrawer.position.set(0, 0.62, 0);
  globeDrawer.add(gDrawer);
  globeDrawer.add(hitBox(0.84, 0.94, 0.8, 0, 0.47, 0.05));
  globeDrawer.position.set(GX, 0, GZ);
  north.add(globeDrawer);

  const globe = hotspot(new THREE.Group(), "globe");
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 72, 44), mat("#ffffff", { map: globeArt(), roughness: 0.32 }));
  ball.castShadow = true;
  // 기울어진 축. 공만 돌고 금테와 받침은 가만히 있다
  const axis = new THREE.Group();
  axis.rotation.z = -0.41;
  const ringKit = new Kit();
  ringKit.add(new THREE.TorusGeometry(0.39, 0.0145, 12, 60, Math.PI), new THREE.Matrix4().makeRotationZ(-Math.PI / 2));
  for (const s of [-1, 1]) ringKit.add(rod([0, s * 0.33, 0], [0, s * 0.42, 0], 0.0085, 0.0085, 12)).add(new THREE.SphereGeometry(0.02, 16, 12), place(0, s * 0.425, 0));
  axis.add(ball, ringKit.mesh(gold()));
  globe.add(axis, turned([[0, -0.5], [0.15, -0.5], [0.156, -0.49], [0.14, -0.474], [0.07, -0.46], [0.036, -0.444], [0.024, -0.43], [0.034, -0.414], [0.03, -0.4], [0, -0.395]], gold(), 40));
  globe.add(hitBox(0.8, 0.85, 0.8, 0, 0, 0));
  globe.position.set(GX, 1.38, GZ);
  north.add(globe);

  const cctv = hotspot(new THREE.Group(), "cctv");
  const camWhite = mat("#eef0ee", { surface: false, roughness: 0.35 });
  const camMount = new Kit();
  camMount.box(0.13, 0.13, 0.024, 0, 0.09, 0.012).add(pipe([[0, 0.09, 0.02], [0, 0.09, 0.11], [0, 0.07, 0.16], [0, 0.03, 0.17]], 0.017, 24, 12)).add(new THREE.SphereGeometry(0.03, 16, 12), place(0, 0.03, 0.17));
  cctv.add(camMount.mesh(camWhite));
  const cam = new THREE.Group();
  const camKit = new Kit();
  camKit.add(bevelBox(0.14, 0.12, 0.28, true, 0.02), place(0, 0, 0.02)).add(bevelBox(0.17, 0.014, 0.36, true, 0.005), place(0, 0.07, 0.045));
  const camEye = turned([[0.05, 0], [0.052, 0.03], [0.044, 0.036], [0.04, 0.02], [0, 0.012]], darkSteel(), 28);
  camEye.rotation.x = Math.PI / 2;
  camEye.position.z = 0.158;
  const camLens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), mat("#15202e", { surface: false, metalness: 0.4, roughness: 0.06 }));
  camLens.position.z = 0.158;
  camLens.scale.z = 0.7;
  const ledMat = new THREE.MeshBasicMaterial({ color: "#ff2020", toneMapped: false });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 12, 8), ledMat);
  led.position.set(0.05, 0.042, 0.163);
  cam.add(camKit.mesh(camWhite), camEye, camLens, led);
  cam.rotation.order = "YXZ";
  cam.rotation.set(0.42, -0.72, 0);
  cam.position.set(0, -0.045, 0.2);
  cctv.add(cam);
  cctv.add(hitBox(0.4, 0.3, 0.4, 0, 0, 0.15));
  cctv.position.set(3.5, 2.95, 0.05);
  north.add(cctv);

  /* ── 동쪽: 유리장·금덩이·금화 ── */
  const east = walls.east;
  placePhotos("east", [[-3.15, 2.35], [-2.05, 2.35], [-2.6, 1.5]], [0.82, 0.68]);

  const coins = hotspot(new THREE.Group(), "coins");
  const trunk = makeChest(1.1, 0.5, 0.6, mat("#a2643c", { surface: "wood", roughness: 0.42 }), gold(), { arch: 0.5, lining: "#a8323f" });
  trunk.lid.rotation.x = -1.3;
  coins.add(trunk.group);
  // 가득 쌓여 넘쳐흐르는 금화와 보석
  const heap = new Kit();
  const cr = seeded(23);
  const moundGeo = new THREE.SphereGeometry(1, 34, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  heap.add(moundGeo, place(0, 0.42, 0).multiply(new THREE.Matrix4().makeScale(0.51, 0.17, 0.26)));
  const coin = (x: number, y: number, z: number, rot: [number, number, number]) => heap.add(new THREE.CylinderGeometry(0.043, 0.043, 0.0095, 16), place(x, y, z, rot));
  for (let i = 0; i < 130; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / 130) * 0.97;
    coin(Math.cos(a) * d * 0.48, 0.425 + Math.sqrt(1 - d * d) * 0.172 + cr() * 0.012, Math.sin(a) * d * 0.25, [Math.sin(a) * d * 0.7 + (cr() - 0.5) * 0.7, 0, -Math.cos(a) * d * 0.5 + (cr() - 0.5) * 0.7]);
  }
  for (const [x, z] of [[-0.42, 0.42], [-0.33, 0.47], [-0.36, 0.38], [0.12, 0.44], [0.2, 0.5], [0.31, 0.42], [0.45, 0.46], [-0.08, 0.52], [0.36, 0.54]]) coin(x, 0.0055 + cr() * 0.004, z, [(cr() - 0.5) * 0.12, 0, (cr() - 0.5) * 0.12]);
  for (let i = 0; i < 6; i++) coin(-0.36 + cr() * 0.008, 0.0145 + i * 0.0098, 0.39 + cr() * 0.008, [0, 0, 0]);
  coins.add(heap.mesh(mat("#f2c65c", { surface: false, metalness: 0.72, roughness: 0.27 })));
  const gems = new Kit();
  ["#e8455a", "#3fa7e0", "#4cc47a", "#b46be0", "#e8455a", "#3fa7e0"].forEach((col, i) => {
    const [x, y, z] = [[-0.24, 0.585, 0.1], [0.05, 0.6, 0.12], [0.27, 0.57, 0.09], [-0.05, 0.57, 0.19], [0.05, 0.026, 0.55], [-0.2, 0.026, 0.44]][i];
    gems.add(new THREE.OctahedronGeometry(0.036, 0), place(x, y, z, [0.3 * i, i, 0.4]).multiply(new THREE.Matrix4().makeScale(1, 0.72, 1)), col);
  });
  coins.add(gems.mesh(mat("#ffffff", { surface: false, vertexColors: true, flatShading: true, metalness: 0.15, roughness: 0.08 })));
  // 앞으로 흘러내린 진주 목걸이
  const pearls = new Kit();
  const string = new THREE.CatmullRomCurve3([v(0.1, 0.57, 0.18), v(0.2, 0.545, 0.26), v(0.27, 0.5, 0.325), v(0.29, 0.35, 0.335), v(0.36, 0.27, 0.338), v(0.42, 0.36, 0.336), v(0.42, 0.5, 0.322), v(0.36, 0.54, 0.24), v(0.28, 0.57, 0.16)]);
  for (let i = 0; i < 52; i++) pearls.add(new THREE.SphereGeometry(0.0115, 10, 8), place(...(string.getPointAt(i / 51).toArray() as [number, number, number])));
  coins.add(pearls.mesh(mat("#fbf4ea", { surface: false, metalness: 0.15, roughness: 0.18 })));
  coins.add(hitBox(1.2, 0.8, 0.7, 0, 0.4, 0));
  coins.position.set(-2.6, 0, 0.5);
  east.add(coins);

  const cabinet = hotspot(new THREE.Group(), "cabinet");
  const CW = 1.7, CH = 2.6, CD = 0.55;
  const cw = new Kit();
  cw.box(CW, CH - 0.06, 0.03, 0, CH / 2, 0.015);
  for (const s of [-1, 1]) {
    cw.box(0.07, CH - 0.1, CD - 0.02, s * (CW / 2 - 0.035), CH / 2, CD / 2 - 0.01);
    cw.add(mouldingGeometry(0.66, 0.42, PROFILE.bead, false, 1.1), place(s * 0.385, 0.42, CD - 0.034)).box(0.62, 0.38, 0.014, s * 0.385, 0.42, CD - 0.033);
  }
  cw.box(CW - 0.1, 0.64, CD - 0.06, 0, 0.42, CD / 2 - 0.004).box(CW + 0.07, 0.1, CD + 0.05, 0, 0.05, CD / 2 + 0.012).box(CW + 0.03, 0.045, CD + 0.03, 0, 0.752, CD / 2);
  cw.box(CW + 0.03, 0.1, CD + 0.01, 0, CH - 0.05, CD / 2).box(CW + 0.12, 0.05, CD + 0.06, 0, CH + 0.02, CD / 2);
  cabinet.add(cw.mesh(wood()));
  const ct = new Kit();
  ct.box(CW + 0.13, 0.014, CD + 0.07, 0, CH + 0.002, CD / 2).box(CW + 0.04, 0.012, CD + 0.04, 0, 0.78, CD / 2).box(CW + 0.04, 0.012, CD + 0.02, 0, CH - 0.106, CD / 2);
  for (const s of [-1, 1]) ct.add(new THREE.SphereGeometry(0.017, 16, 12), place(s * 0.045, 0.5, CD - 0.012));
  // 꼭대기 장식: 둥근 문장과 양쪽 구슬
  ct.add(new THREE.LatheGeometry([[0.0, 0], [0.13, 0], [0.135, 0.014], [0.115, 0.03], [0.1, 0.022], [0, 0.026]].map(([r, y]) => new THREE.Vector2(r, y)), 40), place(0, CH + 0.16, CD / 2, [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) {
    ct.add(pipe([[s * 0.13, CH + 0.12, CD / 2 + 0.01], [s * 0.27, CH + 0.15, CD / 2 + 0.01], [s * 0.4, CH + 0.09, CD / 2 + 0.01], [s * 0.62, CH + 0.055, CD / 2 + 0.01]], 0.014, 30, 8));
    ct.add(new THREE.LatheGeometry([[0, 0], [0.035, 0], [0.02, 0.014], [0.042, 0.05], [0.036, 0.08], [0.012, 0.1], [0, 0.118]].map(([r, y]) => new THREE.Vector2(r, y)), 24), place(s * (CW / 2 - 0.03), CH + 0.045, CD / 2));
  }
  cabinet.add(ct.mesh(gold()));
  const crestPlate = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), mat("#1f6a52", { surface: false, roughness: 0.3 }));
  crestPlate.position.set(0, CH + 0.16, CD / 2 + 0.028);
  const crestLetter = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: crestTex, transparent: true, toneMapped: false }));
  crestLetter.position.set(0, CH + 0.16, CD / 2 + 0.0295);
  cabinet.add(crestPlate, crestLetter);
  // 크림색 비단 안벽, 유리 선반, 위쪽 등
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.14, CH - 0.88), mat("#f3e8cf", { surface: "cloth", roughness: 0.9 }));
  silk.position.set(0, (CH + 0.68) / 2, 0.032);
  silk.receiveShadow = true;
  cabinet.add(silk);
  const shelfGlass = new Kit();
  const shelfEdge = new Kit();
  for (const y of [1.05, 1.75]) {
    shelfGlass.box(CW - 0.15, 0.014, CD - 0.1, 0, y, CD / 2 - 0.02);
    shelfEdge.box(CW - 0.15, 0.018, 0.012, 0, y, CD - 0.066);
  }
  const shelfMesh = shelfGlass.mesh(new THREE.MeshStandardMaterial({ color: "#d3ece6", transparent: true, opacity: 0.42, roughness: 0.05, metalness: 0.1 }));
  shelfMesh.castShadow = false;
  cabinet.add(shelfMesh, shelfEdge.mesh(gold()));
  const cabLamp = new THREE.Mesh(new THREE.BoxGeometry(CW - 0.4, 0.014, 0.04), new THREE.MeshBasicMaterial({ color: "#fff3d0", toneMapped: false }));
  cabLamp.position.set(0, CH - 0.112, CD - 0.12);
  cabinet.add(cabLamp);
  const cabLight = new THREE.PointLight("#fff0c8", 1.4, 2.2, 1.5);
  cabLight.position.set(0, 2.3, 0.3);
  cabinet.add(cabLight);
  // 메달 세 개 (윗칸): 금색 걸이에 리본으로 매달려 있다
  const rackKit = new Kit();
  rackKit.add(rod([-0.68, 2.31, 0.17], [0.68, 2.31, 0.17], 0.0085, 0.0085, 12));
  for (const s of [-1, 1]) rackKit.add(rod([s * 0.66, 1.757, 0.17], [s * 0.66, 2.31, 0.17], 0.0085, 0.0085, 12)).add(new THREE.CylinderGeometry(0.04, 0.045, 0.012, 24), place(s * 0.66, 1.763, 0.17)).add(new THREE.SphereGeometry(0.018, 14, 10), place(s * 0.68, 2.31, 0.17));
  cabinet.add(rackKit.mesh(gold()));
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const [a, r] = [(i / 10) * Math.PI * 2 + Math.PI / 2, i % 2 ? 0.03 : 0.07];
    star[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  const ribbons = new Kit();
  MEDALS.forEach((m, i) => {
    const x = -0.45 + i * 0.45;
    const k = new Kit();
    k.add(new THREE.LatheGeometry([[0, -0.012], [0.112, -0.012], [0.12, -0.006], [0.12, 0.006], [0.112, 0.013], [0.101, 0.012], [0.097, 0.006], [0, 0.006]].map(([r, y]) => new THREE.Vector2(r, y)), 48), place(0, 0, 0, [Math.PI / 2, 0, 0]));
    k.add(new THREE.ExtrudeGeometry(star, { depth: 0.005, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), place(0, 0, 0.006)).add(new THREE.TorusGeometry(0.014, 0.004, 8, 20), place(0, 0.13, 0));
    const medal = k.mesh(mat(m.color, { surface: false, metalness: 0.68, roughness: 0.27 }));
    medal.position.set(x, 2.0, 0.185);
    cabinet.add(medal);
    for (const s of [-1, 1]) for (const [dx, w, col] of [[0, 0.046, "#c93a45"], [0.0, 0.012, "#fff2d8"]] as [number, number, string][]) ribbons.box(w, 0.2, 0.004, x + s * 0.026 + dx, 2.215, 0.178 + (w < 0.02 ? 0.003 : 0) + (s > 0 ? 0.004 : 0), col, [0, 0, -s * 0.24]);
  });
  cabinet.add(ribbons.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.8 })));
  // 보라색 렌즈 (가운데 칸)
  const lens = new THREE.Group();
  const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.1, 36, 20), new THREE.MeshStandardMaterial({ color: "#9a55ec", transparent: true, opacity: 0.88, roughness: 0.06, emissive: "#5a20b0", emissiveIntensity: 0.55 }));
  lensGlass.scale.z = 0.16;
  const rimKit = new Kit();
  rimKit.add(new THREE.TorusGeometry(0.103, 0.0125, 12, 44)).add(new THREE.TorusGeometry(0.103, 0.0165, 10, 44), new THREE.Matrix4().makeScale(1, 1, 0.5));
  lens.add(lensGlass, rimKit.mesh(gold()));
  lens.position.set(0, 1.25, 0.25);
  cabinet.add(lens);
  cabinet.add(turned([[0, 1.058], [0.07, 1.058], [0.074, 1.066], [0.05, 1.078], [0.018, 1.09], [0.014, 1.115], [0.03, 1.13], [0.028, 1.136], [0, 1.134]], gold(), 30).translateZ(0.25));
  // 방석 위의 왕관
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat("#b83348", { surface: "velvet", roughness: 1 }));
  pillow.scale.set(0.175, 0.05, 0.145);
  pillow.position.set(0.45, 1.1, 0.25);
  const crownKit = new Kit();
  const wall2 = (r0: number, r1: number, h: number, y: number) => {
    for (const side of [1, -1]) crownKit.add(new THREE.CylinderGeometry(r1, r0, h, 44, 1, true).scale(side, 1, 1), place(0, y, 0));
  };
  wall2(0.103, 0.107, 0.05, 0.025);
  for (const y of [0.004, 0.046]) crownKit.add(new THREE.TorusGeometry(0.106, 0.0055, 8, 44), place(0, y, 0, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    crownKit.add(new THREE.ConeGeometry(0.043, 0.085, 4).rotateY(Math.PI / 4), place(Math.sin(a) * 0.111, 0.09, Math.cos(a) * 0.111, [0.13, a, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.16)));
    crownKit.add(new THREE.SphereGeometry(0.0115, 12, 10), place(Math.sin(a) * 0.117, 0.137, Math.cos(a) * 0.117));
  }
  const crown = new THREE.Group();
  const crownGems = new Kit();
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    crownGems.add(new THREE.SphereGeometry(0.012, 12, 8), place(Math.sin(a) * 0.107, 0.025, Math.cos(a) * 0.107), ["#e8455a", "#3fa7e0", "#4cc47a"][i % 3]);
  }
  crown.add(crownKit.mesh(gold()), crownGems.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.1 })));
  const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.096, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), pillow.material);
  crownCap.scale.y = 0.75;
  crownCap.position.y = 0.03;
  crown.add(crownCap);
  crown.position.set(0.45, 1.14, 0.25);
  cabinet.add(pillow, crown);
  // 빈자리를 채우는 보물: 금잔과 옥 꽃병, 보석 알
  cabinet.add(turned([[0, 0], [0.06, 0], [0.064, 0.008], [0.03, 0.02], [0.013, 0.04], [0.011, 0.075], [0.02, 0.085], [0.012, 0.095], [0.035, 0.115], [0.06, 0.15], [0.066, 0.2], [0.061, 0.2], [0.054, 0.155], [0.03, 0.125], [0, 0.12]], gold(), 34).translateX(-0.45).translateY(1.058).translateZ(0.25));
  cabinet.add(turned([[0, 0], [0.04, 0], [0.044, 0.006], [0.05, 0.03], [0.086, 0.085], [0.084, 0.13], [0.04, 0.175], [0.03, 0.2], [0.042, 0.22], [0.036, 0.22], [0.024, 0.2], [0, 0.19]], mat("#62b59a", { surface: false, roughness: 0.14 }), 34).translateX(0.42).translateY(0.787).translateZ(0.27));
  const egg = turned([[0, 0.05], [0.036, 0.06], [0.06, 0.09], [0.064, 0.12], [0.052, 0.16], [0.028, 0.19], [0, 0.2]], mat("#4f7fd0", { surface: false, roughness: 0.12 }), 34);
  const eggGold = new Kit();
  eggGold.add(new THREE.LatheGeometry([[0, 0], [0.045, 0], [0.048, 0.008], [0.02, 0.02], [0.014, 0.036], [0.034, 0.056], [0.03, 0.06], [0, 0.056]].map(([r, y]) => new THREE.Vector2(r, y)), 28)).add(new THREE.TorusGeometry(0.0645, 0.004, 8, 40), place(0, 0.115, 0, [Math.PI / 2, 0, 0])).add(new THREE.SphereGeometry(0.01, 12, 8), place(0, 0.204, 0));
  for (let i = 0; i < 8; i++) eggGold.add(new THREE.SphereGeometry(0.0055, 8, 6), place(Math.sin(i * 0.785) * 0.0595, 0.14, Math.cos(i * 0.785) * 0.0595));
  const eggGroup = new THREE.Group();
  eggGroup.add(egg, eggGold.mesh(gold()));
  eggGroup.position.set(0, 0.787, 0.28);
  cabinet.add(eggGroup, turned([[0, 0], [0.05, 0], [0.056, 0.01], [0.056, 0.06], [0.05, 0.07], [0.048, 0.07], [0.044, 0.018], [0, 0.014]], gold(), 30).translateX(-0.42).translateY(0.787).translateZ(0.27));
  // 유리문 (왼쪽 경첩)
  const glassDoor = new THREE.Group();
  {
    const g = glassDoor;
    const [LW, LH, cy] = [CW - 0.006, 1.69, 1.638];
    const cx = LW / 2;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.06, LH - 0.06), clearGlass(0.13));
    pane.position.set(cx, cy, 0);
    const glare = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.11, depthWrite: false }));
    const [gx, gy] = [LW / 2 - 0.05, LH / 2 - 0.05];
    glare.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-gx, gy * 0.3, 0, -gx, gy * 0.72, 0, gx * 0.35, gy, 0, gx * 0.02, gy, 0, -gx, -gy * 0.05, 0, -gx, gy * 0.12, 0, gx * 0.62, gy, 0, gx * 0.48, gy, 0], 3));
    glare.geometry.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
    glare.position.set(cx, cy, 0.004);
    const frame = new Kit();
    for (const k of [-1, 1]) frame.box(0.045, LH, 0.03, cx + k * (LW / 2 - 0.0225), cy, 0).box(LW - 0.09, 0.045, 0.028, cx, cy + k * (LH / 2 - 0.0225), 0);
    const line = new Kit();
    line.add(mouldingGeometry(LW - 0.075, LH - 0.075, PROFILE.bead, false, 0.5), place(cx, cy, 0.012));
    line.add(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 12), place(LW - 0.022, 1.2, 0.03));
    for (const y of [0.95, 1.64, 2.33]) line.add(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 12), place(0.004, y, 0.016));
    g.add(pane, glare, frame.mesh(wood()), line.mesh(gold()));
    g.position.set(-CW / 2 + 0.003, 0, CD);
  }
  cabinet.add(glassDoor);
  // 다섯 칸 알파벳 자물쇠
  const wordLock = new THREE.Group();
  const lockTex = canvasTexture(640, 192, (c) => {
    c.fillStyle = "#5c3f12";
    c.fillRect(0, 0, 640, 192);
    [..."ABCDE"].forEach((ch, i) => {
      const x = 12 + i * 124.8;
      c.fillStyle = "#fbf4e0";
      c.fillRect(x, 12, 116, 168);
      const f = c.createLinearGradient(0, 12, 0, 180);
      f.addColorStop(0, "rgba(40,26,10,0.45)");
      f.addColorStop(0.3, "rgba(40,26,10,0)");
      f.addColorStop(0.7, "rgba(40,26,10,0)");
      f.addColorStop(1, "rgba(40,26,10,0.45)");
      c.fillStyle = f;
      c.fillRect(x, 12, 116, 168);
      c.fillStyle = "#2a1c0c";
      c.font = "bold 112px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(ch, x + 58, 102);
    });
  });
  const lockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.087), mat("#ffffff", { map: lockTex, roughness: 0.4 }));
  lockFace.position.z = 0.0235;
  const shackle = new Kit();
  shackle.add(new THREE.TorusGeometry(0.05, 0.0095, 10, 24, Math.PI), place(0, 0.062, -0.002)).add(rod([-0.05, 0.03, -0.002], [-0.05, 0.063, -0.002], 0.0095, 0.0095, 10)).add(rod([0.05, 0.03, -0.002], [0.05, 0.063, -0.002], 0.0095, 0.0095, 10));
  wordLock.add(box(0.33, 0.125, 0.045, gold(), 0, 0, 0, 0.012), lockFace, shackle.mesh(steel()));
  wordLock.position.set(CW / 2 - 0.19, 1.5, CD + 0.05);
  cabinet.add(wordLock);
  cabinet.add(hitBox(CW, CH, CD + 0.1, 0, CH / 2, CD / 2));
  cabinet.position.set(0, 0, 0.01);
  east.add(cabinet);

  const goldBars = hotspot(new THREE.Group(), "goldBars");
  const layout: [number, number, number, boolean][] = ([[-0.29, 0, 0], [0, 0, 0], [0.29, 0, 0], [-0.145, 0.073, 0], [0.145, 0.073, 0], [0, 0.146, 0]] as [number, number, number][]).map((p, i) => [...p, !GOLD_BARS[i].real]);
  // 붉은 천을 덮은 낮은 대리석 단
  const dais = new Kit();
  dais.box(1.5, 0.1, 0.74, 0, 0.05, 0).box(1.42, 0.05, 0.66, 0, 0.125, 0);
  goldBars.add(dais.mesh(marble()));
  const cloth = box(1.34, 0.02, 0.58, mat("#b83348", { surface: "velvet", roughness: 1 }), 0, 0.158, 0, 0.006);
  goldBars.add(cloth, moulding(1.35, 0.59, PROFILE.bead, gold(), false, 0.5).rotateX(-Math.PI / 2).translateZ(0.15));
  const stack = new THREE.Group();
  layout.forEach(([x, y, z, fake], i) => {
    const bar = goldBarMesh(GOLD_BARS[i].n, fake);
    bar.position.set(x, y, z);
    stack.add(bar);
  });
  stack.scale.setScalar(1.3);
  stack.position.set(0, 0.168, 0.04);
  goldBars.add(stack);
  goldBars.add(hitBox(1.5, 0.5, 0.74, 0, 0.25, 0));
  goldBars.position.set(2.5, 0, 0.7);
  east.add(goldBars);
  const goldLight = new THREE.SpotLight("#fff0c0", 4, 4, 0.5, 0.6, 1.2);
  goldLight.position.set(2.5, 2.8, 1.2);
  goldLight.target.position.set(2.5, 0, 0.7);
  east.add(goldLight, goldLight.target);

  /* ── 남쪽: 원형 금고문·벽금고·조각상 ── */
  const south = walls.south;
  placePhotos("south", [[2.42, 2.35], [3.32, 2.35], [2.87, 1.5]], [0.76, 0.64]);

  const vaultDoor = hotspot(new THREE.Group(), "vaultDoor");
  const R = 1.42;
  const disc = (pts: [number, number][], m: THREE.Material, seg = 80) => turned(pts, m, seg).rotateX(Math.PI / 2) as THREE.Mesh;
  vaultDoor.add(disc([[R + 0.16, 0], [R + 0.165, 0.03], [R + 0.13, 0.062], [R + 0.05, 0.08], [R - 0.01, 0.075], [R - 0.02, 0.06], [R - 0.02, 0]], gold()));
  vaultDoor.add(disc([[R - 0.03, 0], [R - 0.03, 0.09], [R - 0.06, 0.12], [R - 0.27, 0.12], [R - 0.29, 0.105], [R - 0.31, 0.12], [0.94, 0.12], [0.92, 0.165], [0.88, 0.18], [0.6, 0.18], [0.58, 0.168], [0.56, 0.18], [0.34, 0.18], [0.32, 0.215], [0.28, 0.23], [0, 0.23]], steel()));
  const doorGold = new Kit();
  for (const [r, z, t] of [[0.94, 0.135, 0.014], [0.58, 0.176, 0.0085], [R - 0.29, 0.114, 0.01]]) doorGold.add(new THREE.TorusGeometry(r, t, 10, 80), place(0, 0, z));
  const bars = new Kit();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    doorGold.add(new THREE.CylinderGeometry(0.044, 0.052, 0.03, 6), place(Math.cos(a) * (R - 0.16), Math.sin(a) * (R - 0.16), 0.133, [Math.PI / 2, 0, 0])).add(new THREE.SphereGeometry(0.026, 14, 10), place(Math.cos(a) * (R - 0.16), Math.sin(a) * (R - 0.16), 0.15));
    if (i % 2) continue;
    // 문을 잠그는 굵은 막대 여덟
    const b = a + Math.PI / 8;
    const at = (r: number): [number, number, number] => [Math.cos(b) * r, Math.sin(b) * r, 0.19];
    bars.add(rod(at(0.62), at(R - 0.04), 0.036, 0.036, 20));
    for (const r of [0.9, 1.08]) doorGold.add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 24), place(at(r)[0], at(r)[1], 0.19, [0, 0, b - Math.PI / 2]));
  }
  vaultDoor.add(doorGold.mesh(gold()), bars.mesh(mat("#d5dce2", { metalness: 0.75, roughness: 0.2 })));
  // 돌림 바퀴와 가운데 H
  const wheel = new THREE.Group();
  const wk = new Kit();
  wk.add(new THREE.TorusGeometry(0.4, 0.024, 14, 64));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const at = (r: number): [number, number, number] => [Math.cos(a) * r, Math.sin(a) * r, 0];
    wk.add(rod(at(0.1), at(0.5), 0.024, 0.018, 16)).add(new THREE.SphereGeometry(0.034, 18, 12), place(...at(0.4)));
    wk.add(new THREE.LatheGeometry([[0, 0], [0.02, 0], [0.033, 0.02], [0.037, 0.07], [0.03, 0.12], [0.036, 0.135], [0.026, 0.155], [0, 0.16]].map(([r, y]) => new THREE.Vector2(r, y)), 22), place(...at(0.49), [0, 0, a - Math.PI / 2]));
  }
  wk.add(new THREE.LatheGeometry([[0, -0.12], [0.06, -0.12], [0.06, -0.03], [0.155, -0.02], [0.165, 0], [0.155, 0.035], [0.125, 0.05], [0.118, 0.043], [0, 0.043]].map(([r, y]) => new THREE.Vector2(r, y)), 44), place(0, 0, 0, [Math.PI / 2, 0, 0]));
  const hubPlate = new THREE.Mesh(new THREE.CircleGeometry(0.115, 40), enamel);
  hubPlate.position.z = 0.0445;
  const hubLetter = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({ map: crestTex, transparent: true, toneMapped: false }));
  hubLetter.position.z = 0.0465;
  wheel.add(wk.mesh(gold()), hubPlate, hubLetter);
  wheel.position.z = 0.34;
  vaultDoor.add(wheel);
  // 왼쪽 큰 경첩
  const hk = new Kit();
  for (const y of [-0.66, 0.66]) hk.add(bevelBox(0.5, 0.2, 0.09, true, 0.02), place(-R + 0.03, y, 0.13)).add(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 28), place(-R - 0.2, y, 0.11)).add(new THREE.SphereGeometry(0.06, 18, 12), place(-R - 0.2, y + 0.22, 0.11)).add(new THREE.SphereGeometry(0.06, 18, 12), place(-R - 0.2, y - 0.22, 0.11));
  vaultDoor.add(hk.mesh(darkSteel()));
  vaultDoor.position.set(0, 1.65, 0.02);
  south.add(vaultDoor);

  const wallSafe = hotspot(new THREE.Group(), "wallSafe");
  const SD = 0.24;
  const sk = new Kit();
  for (const s of [-1, 1]) sk.box(0.92, 0.07, SD, 0, s * 0.425, SD / 2).box(0.07, 0.79, SD, s * 0.425, 0, SD / 2);
  wallSafe.add(sk.mesh(darkSteel()), moulding(0.94, 0.94, PROFILE.casing, gold(), false, 0.6));
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(0.79, 0.79), mat("#a8323f", { surface: "velvet", roughness: 1 }));
  inside.position.z = 0.012;
  inside.receiveShadow = true;
  wallSafe.add(inside);
  const safeDoor = new THREE.Group();
  safeDoor.position.set(-0.385, 0, SD - 0.012);
  safeDoor.add(box(0.77, 0.77, 0.05, steel(), 0.385, 0, 0.025, 0.01), moulding(0.62, 0.62, PROFILE.bead, darkGold(), false, 1).translateX(0.385).translateZ(0.047));
  safeDoor.add(rivets([0.045, 0.725].flatMap((x) => [-0.34, -0.12, 0.12, 0.34].map((y) => [x, y, 0.05] as [number, number, number])), 0.012, gold()));
  const handle = new Kit();
  handle.add(new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.036, 0.008], [0.018, 0.02], [0.016, 0.034], [0, 0.036]].map(([r, y]) => new THREE.Vector2(r, y)), 26), place(0.625, 0, 0.05, [Math.PI / 2, 0, 0])).add(rod([0.625, 0.03, 0.08], [0.625, -0.13, 0.08], 0.0125, 0.0105, 14)).add(new THREE.SphereGeometry(0.0175, 14, 10), place(0.625, -0.13, 0.08));
  for (const y of [-0.26, 0.26]) handle.add(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 16), place(-0.006, y, 0.04));
  safeDoor.add(handle.mesh(gold()));
  // 다이얼 자리: 금테 + 네모 심
  const seat = turned([[0.17, 0], [0.172, 0.01], [0.155, 0.018], [0.145, 0.012], [0.143, 0], [0, 0]], gold(), 48);
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0.32, 0, 0.0505);
  const seatFace = new THREE.Mesh(new THREE.CircleGeometry(0.144, 44), mat("#454c56", { surface: false, metalness: 0.4, roughness: 0.45 }));
  seatFace.position.set(0.32, 0, 0.052);
  const seatMark = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.024, 3), mat("#e2483c", { surface: false, roughness: 0.4 }));
  seatMark.rotation.z = Math.PI;
  seatMark.position.set(0.32, 0.188, 0.056);
  safeDoor.add(seat, seatFace, seatMark);
  const knobOnSafe = dialKnob(0.13);
  knobOnSafe.position.set(0.32, 0, 0.055);
  const spindle = new THREE.Group();
  const spindleHole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 28), new THREE.MeshBasicMaterial({ color: "#12141a" }));
  spindleHole.position.z = 0.0005;
  spindle.add(spindleHole, box(0.026, 0.026, 0.05, mat("#d5dce2", { metalness: 0.7, roughness: 0.25 }), 0, 0, 0.022, 0.003));
  spindle.position.set(0.32, 0, 0.053);
  safeDoor.add(knobOnSafe, spindle);
  wallSafe.add(safeDoor);
  // 안에 든 전화 다이얼 원판
  const dialInSafe = new THREE.Group();
  const dialRim = turned([[0, -0.006], [0.168, -0.006], [0.172, 0], [0.168, 0.007], [0.158, 0.004], [0, 0.004]], gold(), 48);
  dialRim.rotation.x = Math.PI / 2;
  const dialArt = new THREE.Mesh(new THREE.CircleGeometry(0.159, 48), mat("#ffffff", { map: phoneDialTex, roughness: 0.35 }));
  dialArt.position.z = 0.0048;
  dialInSafe.add(dialRim, dialArt);
  dialInSafe.rotation.x = -0.24;
  dialInSafe.position.set(0, -0.22, 0.11);
  const safeGlow = new THREE.PointLight("#ffe7a0", 0, 1.4, 1.5);
  safeGlow.position.set(0, 0, 0.6);
  wallSafe.add(dialInSafe, safeGlow);
  wallSafe.add(hitBox(0.95, 0.95, 0.3, 0, 0, 0.12));
  wallSafe.position.set(-2.8, 1.75, 0);
  south.add(wallSafe);

  const bust = hotspot(new THREE.Group(), "bust");
  const BH = 0.74;
  bust.add(plinth(0.42, BH));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), mat("#ffffff", { map: textTexture("H", 256, 256, { bg: "#eccb78", color: "#4a3208", font: "bold 210px serif" }), roughness: 0.4 }));
  plate.position.set(0, BH / 2 + 0.02, 0.2045);
  bust.add(plate, moulding(0.13, 0.13, PROFILE.bead, gold(), false, 0.5).translateY(BH / 2 + 0.02).translateZ(0.202));
  bust.add(bustFigure(mat("#f0c45a", { surface: false, metalness: 0.7, roughness: 0.25 }), { hat: true }).translateY(BH));
  bust.add(hitBox(0.5, BH + 0.62, 0.5, 0, (BH + 0.62) / 2, 0));
  bust.position.set(-2.8, 0, 0.5);
  south.add(bust);

  /* ── 서쪽: 경보 스위치 판·레이저 받침대·푹신한 의자 ── */
  const west = walls.west;
  placePhotos("west", [[2.05, 2.4], [3.05, 2.4], [2.55, 1.6]], [0.8, 0.66]);

  const alarm = hotspot(new THREE.Group(), "alarm");
  alarm.add(box(1.32, 1.66, 0.05, steel(), 0, 0, 0.025, 0.012), box(1.2, 1.54, 0.05, mat("#434b57", { surface: false, metalness: 0.35, roughness: 0.45 }), 0, 0, 0.055, 0.012));
  alarm.add(rivets([-0.63, 0.63].flatMap((x) => [-0.8, -0.27, 0.27, 0.8].map((y) => [x, y, 0.05] as [number, number, number])), 0.014, gold()));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTexture(1024, 256, (c) => {
    c.fillStyle = "#f4c542";
    c.fillRect(0, 0, 1024, 256);
    // 위아래 빗금 띠
    c.fillStyle = "#262a31";
    for (const y of [0, 216]) for (let x = -40; x < 1024; x += 80) {
      c.beginPath();
      c.moveTo(x, y + 40);
      c.lineTo(x + 40, y + 40);
      c.lineTo(x + 80, y);
      c.lineTo(x + 40, y);
      c.fill();
    }
    c.font = "bold 138px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("경보 장치", 512, 133);
  }) }));
  sign.position.set(-0.17, 0.6, 0.0815);
  alarm.add(sign);
  const alarmLedMat = new THREE.MeshBasicMaterial({ color: "#ff2a2a", toneMapped: false });
  const alarmLed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 14), alarmLedMat);
  alarmLed.position.set(0.41, 0.6, 0.09);
  const ledRing = turned([[0.075, 0], [0.078, 0.014], [0.062, 0.026], [0.054, 0.016], [0.052, 0]], steel(), 34);
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.set(0.41, 0.6, 0.079);
  const alarmHalo = halo("#ff4a3a", 0.5, 0.6);
  alarmHalo.position.set(0.41, 0.6, 0.16);
  alarm.add(alarmLed, ledRing, alarmHalo);
  const toggles: THREE.Mesh[] = [];
  const seats = new Kit();
  const seatRims = new Kit();
  for (let i = 0; i < 8; i++) {
    const x = -0.405 + (i % 4) * 0.27, y = 0.2 - Math.floor(i / 4) * 0.55;
    seats.box(0.135, 0.27, 0.02, x, y, 0.086);
    seatRims.add(mouldingGeometry(0.145, 0.28, PROFILE.bead, false, 0.55), place(x, y, 0.08));
    const t = box(0.085, 0.115, 0.06, mat("#d7dbe0", { surface: false, metalness: 0.2, roughness: 0.35 }), x, y - 0.05, 0.12, 0.014);
    toggles.push(t);
    alarm.add(t);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ toneMapped: false, map: textTexture(SWITCH_LABELS[i], 192, 192, { bg: "#434b57", color: "#fff6dc", font: "bold 160px sans-serif" }) }));
    label.position.set(x, y - 0.215, 0.0812);
    alarm.add(label);
  }
  alarm.add(seats.mesh(mat("#1d2026", { surface: false, roughness: 0.5 })), seatRims.mesh(steel()));
  alarm.position.set(-2.8, 1.75, 0);
  west.add(alarm);

  const pedestal = hotspot(new THREE.Group(), "pedestal");
  pedestal.add(plinth(0.46, 1.06));
  const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), mat("#a8323f", { surface: "velvet", roughness: 1 }));
  pad.scale.set(0.16, 0.035, 0.16);
  pad.position.y = 1.085;
  pedestal.add(pad);
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), clearGlass(0.15));
  glassCase.position.y = 1.27;
  pedestal.add(glassCase);
  const caseEdge = new Kit();
  for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) caseEdge.box(0.014, 0.41, 0.014, x, 1.27, z);
  for (const y of [1.07, 1.47]) for (const s of [-0.2, 0.2]) caseEdge.box(0.414, 0.014, 0.014, 0, y, s).box(0.014, 0.014, 0.414, s, y, 0);
  caseEdge.add(new THREE.SphereGeometry(0.02, 16, 12), place(0, 1.492, 0));
  pedestal.add(caseEdge.mesh(gold()));
  const knobItem = dialKnob(0.1);
  knobItem.position.set(0, 1.24, 0);
  pedestal.add(knobItem);
  // 레이저 기둥과 빔: 빔은 기둥에서 기둥까지 딱 맞게 이어진다
  const posts: [number, number][] = [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]];
  const postKit = new Kit();
  const postCaps = new Kit();
  for (const [x, z] of posts) {
    postKit.add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 24), place(x, 0.78, z));
    postCaps.add(new THREE.LatheGeometry([[0, 0], [0.085, 0], [0.09, 0.012], [0.07, 0.03], [0.036, 0.045], [0.034, 0.05], [0, 0.05]].map(([r, y]) => new THREE.Vector2(r, y)), 28), place(x, 0, z)).add(new THREE.SphereGeometry(0.042, 20, 14), place(x, 1.55, z));
  }
  pedestal.add(postKit.mesh(darkSteel()), postCaps.mesh(gold()));
  const laserMat = new THREE.MeshBasicMaterial({ color: "#ff3a3a", transparent: true, opacity: 0.95, toneMapped: false });
  const laserSoft = new THREE.MeshBasicMaterial({ color: "#ff5040", transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  const lasers = new THREE.Group();
  const core = new Kit();
  const soft = new Kit();
  const beam = (a: [number, number, number], b: [number, number, number]) => {
    core.add(rod(a, b, 0.0055, 0.0055, 6));
    soft.add(rod(a, b, 0.019, 0.019, 10));
    for (const p of [a, b]) core.add(new THREE.SphereGeometry(0.018, 12, 8), place(...p));
  };
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = posts[k];
    const [x1, z1] = posts[(k + 1) % 4];
    [0.35, 0.8, 1.3].forEach((y, j) => {
      const h = y + (k % 2) * 0.1 + j * 0.02;
      beam([x0, h, z0], [x1, h, z1]);
    });
  }
  beam([-0.6, 0.55, 0.6], [0.6, 1.12, 0.6]); // 앞쪽 비스듬한 빔
  for (const m of [core.mesh(laserMat), soft.mesh(laserSoft)]) {
    m.castShadow = m.receiveShadow = false;
    lasers.add(m);
  }
  lasers.traverse((o) => (o.userData.noPick = true));
  pedestal.add(lasers);
  const laserGlow = new THREE.PointLight("#ff3030", 1.2, 2.5, 1.5);
  laserGlow.position.set(0, 1.0, 0.8);
  pedestal.add(laserGlow);
  pedestal.add(hitBox(1.3, 1.7, 1.3, 0, 0.85, 0));
  pedestal.position.set(0, 0, 1.3);
  west.add(pedestal);

  const armchair = hotspot(new THREE.Group(), "armchair");
  const velvet = mat("#b03545", { surface: "velvet", roughness: 0.95 });
  const ck = new Kit();
  ck.add(bevelBox(0.96, 0.22, 0.8, true, 0.035), place(0, 0.27, 0.08)).add(bevelBox(0.7, 0.17, 0.72, true, 0.055), place(0, 0.45, 0.13));
  for (const s of [-1, 1]) {
    ck.add(bevelBox(0.16, 0.36, 0.78, true, 0.03), place(s * 0.42, 0.44, 0.09)).add(new THREE.CylinderGeometry(0.095, 0.095, 0.8, 30), place(s * 0.435, 0.63, 0.09, [Math.PI / 2, 0, 0]));
    ck.add(new THREE.SphereGeometry(0.095, 26, 14), place(s * 0.435, 0.63, 0.49).multiply(new THREE.Matrix4().makeScale(1, 1, 0.28)));
  }
  // 단추로 눌러 마름모 주름이 잡힌 등받이
  const back = new THREE.PlaneGeometry(0.78, 0.72, 60, 54);
  const bp = back.getAttribute("position") as THREE.BufferAttribute;
  const bu = back.getAttribute("uv") as THREE.BufferAttribute;
  const buttons: [number, number, number][] = [];
  const bow = (x: number) => 0.1 * (x / 0.39) ** 4; // 양 끝이 앞으로 살짝 감싼다
  for (let i = 0; i < bp.count; i++) {
    const [x, y] = [bp.getX(i), bp.getY(i)];
    const [p, q] = [(x / 0.26 + y / 0.24) * 1, x / 0.26 - y / 0.24];
    const puff = Math.min(Math.abs(Math.sin(p * Math.PI)), Math.abs(Math.sin(q * Math.PI))) ** 0.5;
    bp.setZ(i, puff * 0.034 + bow(x));
    bu.setXY(i, x, y);
  }
  back.computeVertexNormals();
  for (let c = -3; c <= 3; c++) for (let r = -5; r <= 5; r++) {
    const [x, y] = [c * 0.13, r * 0.12];
    if ((c + r) % 2 === 0 && Math.abs(x) < 0.36 && Math.abs(y) < 0.33) buttons.push([x, 0.87 + y - 0.02 * 0, bow(x)]);
  }
  ck.add(back, place(0, 0.87, -0.145)).add(bevelBox(0.92, 1.0, 0.13, true, 0.05), place(0, 0.76, -0.245)).add(new THREE.CylinderGeometry(0.08, 0.08, 0.92, 28), place(0, 1.25, -0.215, [0, 0, Math.PI / 2]));
  for (const s of [-1, 1]) ck.add(new THREE.SphereGeometry(0.08, 24, 14), place(s * 0.46, 1.25, -0.215).multiply(new THREE.Matrix4().makeScale(0.35, 1, 1))).add(bevelBox(0.09, 0.66, 0.2, true, 0.035), place(s * 0.425, 0.94, -0.145));
  armchair.add(ck.mesh(velvet), rivets(buttons.map(([x, y, z]) => [x, y, z - 0.143] as [number, number, number]), 0.0125, gold()));
  const nails: [number, number, number][] = [];
  for (let i = 0; i <= 26; i++) nails.push([-0.455 + i * 0.035, 0.18, 0.482]);
  armchair.add(rivets(nails, 0.0085, gold()));
  for (const x of [-0.4, 0.4]) for (const z of [-0.22, 0.4]) {
    const l = turnedLeg(0.17, 0.045, wood());
    l.position.set(x, 0, z);
    armchair.add(l);
  }
  armchair.add(hitBox(1.05, 1.32, 0.9, 0, 0.66, 0.08));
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
      gold: { scene: "east", eye: E(2.5, 1.12, 1.95), look: E(2.5, 0.32, 0.72), hotspots: ["goldBars"] },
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
      glassDoor.traverse((o) => (o.userData.noPick = !!f.cabinetOpen)); // 젖혀진 유리문이 뒤쪽 사진을 막지 않게
      wordLock.visible = !f.cabinetOpen;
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
      alarmLedMat.color.set(alarmOn ? "#ff3a30" : "#4fe06a");
      (alarmHalo.material as THREE.SpriteMaterial).color.set(alarmOn ? "#ff4a3a" : "#4fe06a");
      toggles.forEach((t, i) => {
        const on = !alarmOn && SWITCH_ON.includes(SWITCH_LABELS[i]);
        t.position.y = (0.2 - Math.floor(i / 4) * 0.55) + (on ? 0.05 : -0.05);
        (t.material as THREE.MeshStandardMaterial).color.set(on ? "#63d873" : "#d7dbe0");
      });
      knobItem.visible = !f.knobTaken;
      // 사진 배지
      photos.forEach((p) => (p.badge.visible = !!f[`uv_${p.id}`]));
    },
    tick(t) {
      ledMat.color.set(Math.sin(t * 4) > 0 ? "#ff2020" : "#400000");
      if (alarmOn) laserSoft.opacity = 0.24 + Math.sin(t * 9) * 0.1;
      ball.rotation.y = t * 0.15;
      knobItem.rotation.y = t * 0.8;
      lens.rotation.y = Math.sin(t) * 0.3;
      lampLight.intensity = 2.2 + Math.sin(t * 7) * 0.05;
      if (wallOpened) sunGlow.scale.setScalar(3.4 + Math.sin(t * 2) * 0.12);
    },
  };
}
