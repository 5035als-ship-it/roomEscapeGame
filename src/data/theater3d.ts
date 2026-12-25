import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { paintClouds, paintHills, paintTrees } from "../engine/outdoor";
import { chest, cornice, doorKnob, doorLeaf, drape, Kit, moulding, mouldingGeometry, pipe, place, PROFILE, rivets, rod, rug as makeRug, strip, swag, turned, wainscot } from "../engine/props";
import { planks, printed, seeded } from "../engine/surfaces";
import type { GameState, View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, textTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { CAST, CUTOUTS, SHELF, SIL, STAGE_ANSWER, castOf, drawSil, shadowRot, type CastId } from "./theater";

/**
 * 「지하 인형극장」 3D 버전.
 * 북쪽엔 빨간 커튼이 걸린 인형극 무대, 동쪽엔 줄 인형 유리장과 분장 거울,
 * 서쪽엔 그림자극 스크린과 램프, 남쪽엔 내려온 계단·공연 포스터·표 파는 곳. 가운데엔 관객석 한 줄.
 */

const HALF = 3.5;
const CEIL = 3.4;
const STAGE_H = 0.7;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const gold = () => mat("#e0b259", { metalness: 0.78, roughness: 0.32 });
const wood = () => mat("#84553a", { surface: "wood", roughness: 0.5 });
const darkWood = () => mat("#5a3826", { surface: "wood", roughness: 0.58 });
const velvet = () => mat("#b8262f", { surface: "velvet", roughness: 0.95 });
const iron = () => mat("#666a72", { surface: "iron", metalness: 0.65, roughness: 0.42 });
const cloth = (o = {}) => mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.9, ...o });

/** 포도주색 줄무늬 벽지. 넓은 줄마다 금빛 별과 가면 모양 꽃무늬가 번갈아 놓인다 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#6f3444";
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 128) {
      g.fillStyle = "#7c3e4f";
      g.fillRect(x, 0, 64, 512);
      g.fillStyle = "#a9784e";
      g.fillRect(x - 2, 0, 3, 512);
      g.fillRect(x + 63, 0, 3, 512);
    }
    const star = (x: number, y: number, r: number, n: number, k: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        const q = i % 2 ? r * k : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.closePath();
      g.fill();
    };
    for (let i = 0; i < 4; i++)
      for (let j = 0; j <= 4; j++) {
        const [x, y] = [i * 128 + 32, j * 128 + (i % 2 ? 64 : 0)];
        star(x, y, 22, 8, 0.42, "#b98652");
        star(x, y, 9, 8, 0.6, "#7c3e4f");
        star(i * 128 + 96, y + 64, 9, 4, 0.36, "#a9784e");
      }
  });

let paper: THREE.Material;
/** 벽 조각. 무늬가 이어지도록 자리는 도형에 바로 담는다 */
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, paper);

function label(text: string, w: number, h: number, opts: { bg?: string; color?: string; font?: string; px?: number } = {}) {
  const px = opts.px ?? 512;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: textTexture(text, px, Math.round((px * h) / w), {
        bg: opts.bg ?? "rgba(0,0,0,0)",
        color: opts.color ?? "#f3e2c8",
        font: opts.font ?? `bold ${Math.round((px * h) / w * 0.62)}px sans-serif`,
      }),
      transparent: true,
      depthWrite: false,
    })
  );
  m.userData.noPick = true;
  return m;
}

/* ───────────── 줄 인형 ───────────── */

/** 발 밑이 원점인 줄 인형. 앞(얼굴)이 +z */
function makePuppet(id: CastId, k = 1, strings = true) {
  const c = castOf(id);
  const g = new THREE.Group();
  const soft = new Kit(); // 털 · 옷
  const shiny = new Kit(); // 눈 · 코 · 단추
  const metal = new Kit();
  const furTone = new THREE.Color(c.fur).multiplyScalar(id === "rabbit" ? 1 : 1.28);
  const furLight = furTone.clone().lerp(new THREE.Color("#fff2dc"), 0.62);
  const furDark = furTone.clone().multiplyScalar(0.62);
  const wear = new THREE.Color(LOCK_COLORS[c.wear][1]);
  type T3 = [number, number, number];
  const ball = (kit: Kit, r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, s: T3 = [1, 1, 1], rot?: T3) =>
    kit.add(new THREE.SphereGeometry(r, 20, 14), place(x, y, z, rot).multiply(new THREE.Matrix4().makeScale(...s)), color);
  const lathe = (kit: Kit, pts: [number, number][], color: THREE.ColorRepresentation, m: THREE.Matrix4 | null = null, seg = 26, from = 0, len = Math.PI * 2) =>
    kit.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len), m, color);
  // 다리와 나무 신발
  for (const x of [-0.036, 0.036]) {
    soft.add(rod([x, 0.025, 0], [x, 0.14, 0], 0.019, 0.021, 12), null, furTone);
    ball(shiny, 0.026, x, 0.018, 0.012, "#5b3622", [0.95, 0.7, 1.4]);
  }
  // 몸
  if (c.outfit === "망토") {
    lathe(soft, [[0, 0.115], [0.06, 0.118], [0.07, 0.16], [0.062, 0.26], [0.042, 0.33], [0, 0.335]], wear.clone().multiplyScalar(0.72));
    // 앞이 살짝 벌어진 망토. 아래로 갈수록 물결친다
    const cape = new THREE.CylinderGeometry(0.047, 0.125, 0.27, 56, 6, true, 0.3, Math.PI * 2 - 0.6);
    const p = cape.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i) / 0.27;
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const f = 1 + Math.sin(a * 11) * 0.085 * t;
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f * 0.86);
    }
    cape.computeVertexNormals();
    soft.add(cape, place(0, 0.195, 0), wear);
    soft.add(new THREE.TorusGeometry(0.049, 0.014, 10, 28), place(0, 0.325, 0, [Math.PI / 2, 0, 0]), wear.clone().multiplyScalar(1.12));
    ball(metal, 0.015, 0, 0.312, 0.054, "#ffffff", [1, 1, 0.6]);
  } else {
    lathe(soft, [[0, 0.112], [0.066, 0.114], [0.082, 0.15], [0.08, 0.2], [0.064, 0.28], [0.044, 0.33], [0, 0.335]], furTone);
    // 앞이 트인 조끼
    lathe(soft, [[0.07, 0.125], [0.088, 0.15], [0.087, 0.2], [0.071, 0.28], [0.054, 0.32], [0.049, 0.322]], wear, null, 34, 0.2, Math.PI * 2 - 0.4);
    lathe(soft, [[0.069, 0.126], [0.0835, 0.15], [0.082, 0.2], [0.0665, 0.28], [0.05, 0.318]], furLight, null, 6, -0.22, 0.44);
    for (const y of [0.165, 0.21, 0.255]) ball(metal, 0.0085, 0.026, y, 0.086 - Math.max(0, y - 0.18) * 0.16, "#ffffff", [1, 1, 0.6]);
    // 나비넥타이
    for (const s of [-1, 1]) soft.add(new THREE.ConeGeometry(0.014, 0.034, 10), place(s * 0.017, 0.322, 0.056, [0, 0, s * 1.571]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.6)), wear.clone().multiplyScalar(0.78));
  }
  // 팔과 손
  for (const s of [-1, 1]) {
    soft.add(rod([s * 0.056, 0.29, 0.005], [s * 0.118, 0.17, 0.02], 0.019, 0.015, 12), null, c.outfit === "망토" ? wear.clone().multiplyScalar(0.72) : furTone);
    ball(soft, 0.02, s * 0.124, 0.158, 0.022, furLight, [0.9, 1.1, 0.8]);
  }
  // 머리
  const headY = id === "owl" ? 0.385 : 0.395;
  const eye = (x: number, y: number, z: number, r = 0.012) => {
    ball(shiny, r, x, y, z, "#15100e", [1, 1.12, 0.6]);
    ball(shiny, r * 0.34, x + r * 0.32, y + r * 0.42, z + r * 0.52, "#ffffff");
  };
  const blush = (x: number, y: number, z: number) => ball(soft, 0.013, x, y, z, "#f0a2a0", [1, 0.7, 0.35]);
  if (id === "rabbit") {
    ball(soft, 0.07, 0, headY, 0, furTone, [1, 0.96, 0.95]);
    for (const s of [-1, 1]) {
      ball(soft, 0.02, s * 0.032, headY + 0.125, -0.006, furTone, [1, 3.7, 0.55], [0, 0, -s * 0.14]);
      ball(soft, 0.012, s * 0.033, headY + 0.125, 0.004, "#f2aab2", [1, 4.6, 0.4], [0, 0, -s * 0.14]);
      ball(soft, 0.021, s * 0.015, headY - 0.022, 0.058, "#ffffff", [1, 0.85, 0.7]);
      eye(s * 0.028, headY + 0.012, 0.06);
      blush(s * 0.045, headY - 0.016, 0.05);
    }
    ball(shiny, 0.0085, 0, headY - 0.008, 0.074, "#e2808e", [1.25, 0.85, 0.7]);
  } else if (id === "fox") {
    ball(soft, 0.071, 0, headY, 0, furTone, [1.04, 0.94, 0.94]);
    for (const s of [-1, 1]) {
      soft.add(new THREE.ConeGeometry(0.03, 0.075, 18), place(s * 0.042, headY + 0.074, -0.004, [0, 0, -s * 0.2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.55)), furTone);
      soft.add(new THREE.ConeGeometry(0.018, 0.05, 14), place(s * 0.042, headY + 0.07, 0.008, [0, 0, -s * 0.2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.5)), "#4a2a20");
      ball(soft, 0.034, s * 0.03, headY - 0.02, 0.036, furLight, [1, 0.8, 0.85]);
      eye(s * 0.03, headY + 0.016, 0.059);
    }
    soft.add(new THREE.ConeGeometry(0.032, 0.085, 20), place(0, headY - 0.016, 0.082, [Math.PI / 2 + 0.06, 0, 0]), furTone);
    ball(shiny, 0.0115, 0, headY - 0.016, 0.125, "#15100e", [1.15, 0.9, 0.9]);
    // 꼬리
    soft.add(new THREE.SphereGeometry(0.036, 18, 14), place(0.1, 0.12, -0.075, [0.5, 0, -0.75]).multiply(new THREE.Matrix4().makeScale(1, 2.5, 1)), furTone);
    ball(soft, 0.026, 0.152, 0.168, -0.044, "#fff4e2", [1, 1.5, 1], [0.5, 0, -0.75]);
  } else if (id === "owl") {
    ball(soft, 0.083, 0, headY, 0, furTone, [1, 0.94, 0.9]);
    for (const s of [-1, 1]) {
      soft.add(new THREE.ConeGeometry(0.02, 0.055, 12), place(s * 0.052, headY + 0.078, 0.004, [0, 0, -s * 0.45]), furDark);
      soft.add(new THREE.CylinderGeometry(0.036, 0.034, 0.012, 26), place(s * 0.033, headY + 0.008, 0.066, [Math.PI / 2, 0, s * -0.14]), furLight);
      ball(shiny, 0.0235, s * 0.033, headY + 0.008, 0.069, "#ffd95c", [1, 1, 0.4]);
      ball(shiny, 0.0125, s * 0.032, headY + 0.008, 0.0775, "#15100e", [1, 1, 0.45]);
      ball(shiny, 0.0042, s * 0.032 + 0.005, headY + 0.014, 0.0825, "#ffffff");
    }
    shiny.add(new THREE.ConeGeometry(0.012, 0.034, 12), place(0, headY - 0.024, 0.08, [Math.PI - 0.25, 0, 0]), "#f0a63a");
    for (let i = 0; i < 5; i++) ball(soft, 0.011, (i - 2) * 0.019, headY + 0.058 - Math.abs(i - 2) * 0.006, 0.05, furDark, [0.8, 1.3, 0.5]);
  } else {
    ball(soft, 0.073, 0, headY, 0, furTone, [1.04, 0.96, 0.95]);
    for (const s of [-1, 1]) {
      ball(soft, 0.027, s * 0.053, headY + 0.056, -0.004, furTone, [1, 1, 0.6]);
      ball(soft, 0.017, s * 0.053, headY + 0.056, 0.007, furLight, [1, 1, 0.5]);
      eye(s * 0.029, headY + 0.018, 0.06);
      blush(s * 0.05, headY - 0.012, 0.048);
    }
    ball(soft, 0.034, 0, headY - 0.018, 0.05, furLight, [1.05, 0.85, 0.85]);
    ball(shiny, 0.0125, 0, headY - 0.004, 0.079, "#15100e", [1.25, 0.85, 0.7]);
    shiny.add(new THREE.TorusGeometry(0.011, 0.0018, 6, 14, Math.PI), place(0, headY - 0.02, 0.0785, [0, 0, Math.PI]), "#3a2218");
  }
  g.add(soft.mesh(cloth({ side: THREE.DoubleSide })), shiny.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.18 })), metal.mesh(gold()));
  if (strings) {
    const barY = 0.72;
    const cross = new Kit();
    cross.box(0.24, 0.016, 0.018, 0, barY, 0).box(0.018, 0.016, 0.17, 0, barY + 0.012, 0);
    g.add(cross.mesh(wood()));
    const top = id === "rabbit" ? 0.2 : 0.062;
    const pts = [
      [0, barY, 0, 0, headY + (id === "rabbit" ? 0.066 : top), 0],
      [-0.115, barY, 0, -0.124, 0.17, 0.022],
      [0.115, barY, 0, 0.124, 0.17, 0.022],
    ].flat();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#6f5a44", transparent: true, opacity: 0.7 })));
  }
  g.scale.setScalar(k);
  return g;
}

/* ───────────── 그림자 · 종이 인형 텍스처 ───────────── */

const SCREEN_LIGHT = "#f6e7bf";

function drawScreen(g: CanvasRenderingContext2D, s: GameState | null, w: number, h: number) {
  const on = !!s?.flags.lampOn;
  g.clearRect(0, 0, w, h);
  if (!on) {
    // 불 꺼진 천 스크린: 가장자리가 살짝 어둡다
    const off = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
    off.addColorStop(0, "#7d7263");
    off.addColorStop(1, "#5a5046");
    g.fillStyle = off;
    g.fillRect(0, 0, w, h);
    return;
  }
  g.fillStyle = SCREEN_LIGHT;
  g.fillRect(0, 0, w, h);
  const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.55);
  grad.addColorStop(0, "#fff8e0");
  grad.addColorStop(1, "rgba(246,231,191,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const rot = shadowRot(s!);
  const slot = Math.min(w / 3.4, h * 0.8);
  CUTOUTS.forEach((c, i) => drawSil(g, c.id, w * (0.18 + i * 0.32) - slot / 2, (h - slot) / 2, slot, "#2a2018", rot[i], { text: c.digit, color: SCREEN_LIGHT }));
}

/** 판지 종이 인형. 숫자 자리는 진짜 구멍(투명)이다 */
function cutoutTexture(id: string, digit: string) {
  return canvasTexture(768, 768, (g) => {
    const s = SIL[id];
    g.scale(3, 3);
    g.translate(18, 18);
    g.scale(2.2, 2.2);
    g.fillStyle = "#c99a62";
    s.parts.forEach((d) => g.fill(new Path2D(d)));
    // 판지의 골과 얼룩
    g.save();
    g.globalCompositeOperation = "source-atop";
    const rnd = seeded(id.length * 7 + 3);
    for (let i = 0; i < 50; i++) {
      g.fillStyle = i % 2 ? "rgba(255,236,200,0.16)" : "rgba(120,80,40,0.12)";
      g.fillRect(-10, i * 2.4 - 6, 130, 0.7 + rnd() * 0.7);
    }
    g.restore();
    g.strokeStyle = "#7a5429";
    g.lineWidth = 1.2;
    s.parts.forEach((d) => g.stroke(new Path2D(d)));
    g.globalCompositeOperation = "destination-out";
    g.font = "900 24px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(digit, s.hole[0], s.hole[1] + 1);
  });
}

/* ───────────── 방 만들기 ───────────── */

export function createTheater3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  paper = printed(wallpaper(), [1.15, 1.15], { relief: 0.7, gloss: 0.6, roughness: 0.78 });
  scene.background = new THREE.Color("#0c0608");
  scene.fog = new THREE.Fog("#0c0608", 8, 16);

  scene.add(new THREE.HemisphereLight("#f4dcc6", "#6a4434", 1.2));
  const chandelier = new THREE.PointLight("#ffd8a0", 9, 0, 1.5);
  chandelier.position.set(0, 3.0, 0.4);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  scene.add(chandelier);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#8a5b3d", "#7b4f35", "#976649", "#704631"], width: 0.17, length: 1.4, wear: 0.8, roughness: 0.46 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#7c5150", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEIL;
  ceiling.userData.noPick = true;
  scene.add(ceiling);
  // 가운데 통로 카펫
  const runner = makeRug(1.05, 4.7, (g, W, H) => {
    g.fillStyle = "#8f2530";
    g.fillRect(0, 0, W, H);
    for (const [m, c] of [[14, "#e0b560"], [22, "#7a1d28"], [52, "#e0b560"], [57, "#a32c37"]] as [number, string][]) {
      g.fillStyle = c;
      g.fillRect(m, m, W - m * 2, H - m * 2);
    }
    g.fillStyle = "#e0b560";
    for (let y = 37; y < H - 20; y += 34) for (const x of [37, W - 37]) {
      g.beginPath();
      g.arc(x, y, 6, 0, 6.3);
      g.fill();
    }
    for (let y = 150; y < H - 80; y += 210) {
      g.fillStyle = "#d09a4e";
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 26 : 62;
        g.lineTo(W / 2 + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.fill();
      g.fillStyle = "#a32c37";
      g.beginPath();
      g.arc(W / 2, y, 17, 0, 6.3);
      g.fill();
    }
  });
  runner.position.set(0, 0, 0.35);
  runner.traverse((o) => (o.userData.noPick = true));
  scene.add(runner);
  // 작은 샹들리에
  const chand = new THREE.Group();
  chand.add(turned([[0, -0.16], [0.016, -0.15], [0.028, -0.125], [0.014, -0.1], [0.05, -0.05], [0.062, -0.02], [0.034, 0.02], [0.016, 0.06], [0.026, 0.1], [0.012, 0.14], [0.011, 0.42], [0.06, 0.42], [0, 0.42]], gold(), 24));
  const arms = new Kit();
  const bulbKit = new Kit();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const at = (d: number, y: number): [number, number, number] => [Math.cos(a) * d, y, Math.sin(a) * d];
    arms.add(pipe([at(0.04, -0.02), at(0.14, -0.085), at(0.26, -0.075), at(0.32, -0.02), at(0.32, 0.0)], 0.0085));
    arms.add(new THREE.CylinderGeometry(0.03, 0.014, 0.018, 18), place(...at(0.32, 0.004)));
    arms.add(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 14), place(...at(0.32, 0.02)));
    bulbKit.add(new THREE.SphereGeometry(0.036, 18, 14), place(...at(0.32, 0.062)));
    const glow = halo("#ffcf86", 0.55, 0.34);
    glow.position.set(...at(0.32, 0.06));
    chand.add(glow);
  }
  chand.add(arms.mesh(gold()), bulbKit.mesh(new THREE.MeshBasicMaterial({ color: "#fff0cc", toneMapped: false })));
  chand.position.set(0, CEIL - 0.42, 0.4);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    g.add(wallPlane(HALF * 2, CEIL, 0, CEIL / 2));
    // 나무 판넬 · 금색 띠 · 천장 몰딩
    g.add(wainscot(HALF * 2, 0.9, 9, wood()));
    g.add(box(HALF * 2, 0.022, 0.03, gold(), 0, 0.95, 0.02));
    g.add(strip(HALF * 2, cornice(CEIL, 0.16), gold()));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 인형극 무대 ── */
  const north = walls.north;
  const stage = hotspot(new THREE.Group(), "stage");
  const OPEN_W = 3.0; // 무대 입구 너비
  const OPEN_TOP = 2.85;
  const deck = planks({ tones: ["#a87a50", "#9a6d46", "#b5875b", "#8e6340"], width: 0.12, length: 1.2, roughness: 0.42 });
  stage.add(box(3.8, STAGE_H, 1.25, wood(), 0, STAGE_H / 2, 0.62), box(3.86, 0.045, 1.3, deck, 0, STAGE_H + 0.018, 0.63, 0.012));
  // 무대 앞면: 판넬 다섯 칸에 금빛 별
  const front = new Kit();
  const stars = new Kit();
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.74;
    front.add(mouldingGeometry(0.58, 0.42, PROFILE.bead, false, 1.25), place(x, 0.35, 1.245));
    const s = new THREE.Shape();
    for (let j = 0; j < 10; j++) {
      const a = (j / 10) * Math.PI * 2 + Math.PI / 2;
      const r = j % 2 ? 0.042 : 0.1;
      s[j ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    stars.add(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 2 }), place(x, 0.35, 1.247));
  }
  front.box(3.8, 0.05, 0.03, 0, 0.655, 1.255).box(3.82, 0.07, 0.03, 0, 0.035, 1.255);
  stage.add(front.mesh(gold()), stars.mesh(gold()));
  // 금빛 무대 틀 (기둥 둘 + 윗머리)
  const gilt = mat("#d9a94f", { metalness: 0.72, roughness: 0.36 });
  const frameKit = new Kit();
  const colH = OPEN_TOP - 0.06 - STAGE_H;
  for (const s of [-1, 1]) {
    const x = s * (OPEN_W / 2 + 0.18);
    frameKit.box(0.36, colH, 0.2, x, STAGE_H + colH / 2, 1.18);
    frameKit.box(0.4, 0.14, 0.25, x, STAGE_H + 0.11, 1.18).box(0.38, 0.03, 0.235, x, STAGE_H + 0.195, 1.18);
    frameKit.box(0.38, 0.03, 0.235, x, OPEN_TOP - 0.17, 1.18).box(0.42, 0.07, 0.26, x, OPEN_TOP - 0.1, 1.18);
    // 세로 골
    if (s < 0) for (let i = 0; i < 5; i++) frameKit.add(new THREE.CylinderGeometry(0.017, 0.017, colH - 0.5, 10), place(x + (i - 2) * 0.052, STAGE_H + 0.22 + (colH - 0.46) / 2, 1.279));
    else frameKit.add(mouldingGeometry(0.2, 0.62, PROFILE.bead, false, 1.1), place(x, 2.12, 1.278));
  }
  frameKit.box(OPEN_W + 0.76, 0.36, 0.22, 0, OPEN_TOP + 0.13, 1.18);
  frameKit.box(OPEN_W + 0.84, 0.05, 0.29, 0, OPEN_TOP + 0.33, 1.19).box(OPEN_W + 0.8, 0.03, 0.26, 0, OPEN_TOP - 0.045, 1.18);
  for (const s of [-1, 1]) frameKit.add(mouldingGeometry(0.86, 0.17, PROFILE.bead, false, 0.9), place(s * 1.25, OPEN_TOP + 0.14, 1.288));
  stage.add(frameKit.mesh(gilt));
  // 틀을 두르는 작은 전구들
  const marquee = new Kit();
  for (let i = 0; i <= 22; i++) marquee.add(new THREE.SphereGeometry(0.0175, 12, 8), place(-1.74 + (i * 3.48) / 22, OPEN_TOP + 0.285, 1.296));
  stage.add(marquee.mesh(new THREE.MeshBasicMaterial({ color: "#ffe9b4", toneMapped: false })));
  stage.add(box(1.34, 0.235, 0.03, mat("#f3dfae", { surface: "paint", roughness: 0.5 }), 0, OPEN_TOP + 0.135, 1.292, 0.012), moulding(1.3, 0.2, PROFILE.bead, gold(), false, 0.9).translateY(OPEN_TOP + 0.135).translateZ(1.302));
  const sign = label("H 인형극장", 1.2, 0.2, { color: "#6a1a24", font: "bold 68px serif" });
  sign.position.set(0, OPEN_TOP + 0.135, 1.3085);
  stage.add(sign);
  // 무대 배경: 달밤 그림 + 숨은 문
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(OPEN_W, OPEN_TOP - STAGE_H),
    mat("#ffffff", {
      map: canvasTexture(1536, 1100, (g) => {
        const [W, H] = [1536, 1100];
        const sky = g.createLinearGradient(0, 0, 0, H);
        for (const [t, c] of [[0, "#18245e"], [0.5, "#2f4a94"], [0.8, "#6f8fc4"], [1, "#a8bfdc"]] as [number, string][]) sky.addColorStop(t, c);
        g.fillStyle = sky;
        g.fillRect(0, 0, W, H);
        const rnd = seeded(41);
        for (let k = 0; k < 190; k++) {
          g.fillStyle = `rgba(255,250,224,${0.35 + rnd() * 0.6})`;
          g.beginPath();
          g.arc(rnd() * W, rnd() * H * 0.62, 1.2 + rnd() * 2.8, 0, 6.3);
          g.fill();
        }
        // 종이로 오린 듯한 큰 달
        const glow = g.createRadialGradient(1180, 250, 60, 1180, 250, 360);
        glow.addColorStop(0, "rgba(255,240,180,0.75)");
        glow.addColorStop(1, "rgba(255,240,180,0)");
        g.fillStyle = glow;
        g.fillRect(0, 0, W, H);
        g.fillStyle = "#fbe9a2";
        g.beginPath();
        g.arc(1180, 250, 128, 0, 6.3);
        g.fill();
        g.fillStyle = "#efd684";
        for (const [x, y, r] of [[1140, 220, 26], [1218, 270, 34], [1164, 312, 17], [1226, 190, 14]]) {
          g.beginPath();
          g.arc(x, y, r, 0, 6.3);
          g.fill();
        }
        paintClouds(g, W, 330, 560, 5, 8, 1.5);
        paintHills(g, W, H, 700, 70, 3, "#4f6fa6", "#5f83ad");
        paintHills(g, W, H, 800, 60, 7, "#3d6f6d", "#4a8372");
        paintTrees(g, W, 890, 120, 22, 12, ["#2c5a4a", "#356a50", "#3f7a55"]);
        paintHills(g, W, H, 900, 46, 11, "#4d8a4e", "#2f6a3e");
        // 별 모양 장식을 매단 줄
        g.strokeStyle = "rgba(255,255,255,0.35)";
        g.lineWidth = 2;
        for (const [x, y, r] of [[180, 190, 34], [430, 300, 24], [760, 160, 30], [960, 360, 20], [1420, 420, 26]]) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, y - r);
          g.stroke();
          g.fillStyle = "#ffe08a";
          g.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            const q = i % 2 ? r * 0.42 : r;
            g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
          }
          g.fill();
        }
      }),
      roughness: 0.9,
    })
  );
  backdrop.position.set(0, (OPEN_TOP + STAGE_H) / 2, 0.08); // 벽의 금색 띠보다 앞
  stage.add(backdrop);
  const DOOR_W = 0.62;
  const DOOR_H = 1.25;
  const doorBeyond = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), new THREE.MeshBasicMaterial({ color: "#ffd9a0" }));
  doorBeyond.position.set(-0.6, STAGE_H + DOOR_H / 2, 0.085);
  doorBeyond.visible = false;
  stage.add(doorBeyond);
  const door = new THREE.Group();
  door.position.set(-0.6 - DOOR_W / 2, STAGE_H, 0.1);
  // 숨은 문: 배경 그림의 같은 부분을 칠해 두어 공연 전엔 티가 나지 않는다
  const doorTex = (backdrop.material as THREE.MeshStandardMaterial).map!.clone();
  doorTex.repeat.set(DOOR_W / OPEN_W, DOOR_H / (OPEN_TOP - STAGE_H));
  doorTex.offset.set((-0.6 - DOOR_W / 2 + OPEN_W / 2) / OPEN_W, 0);
  doorTex.needsUpdate = true;
  const doorPanel = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), mat("#ffffff", { map: doorTex, roughness: 0.9 }));
  doorPanel.position.set(DOOR_W / 2, DOOR_H / 2, 0.012);
  door.add(box(DOOR_W, DOOR_H, 0.02, mat("#2a1a10"), DOOR_W / 2, DOOR_H / 2, 0), doorPanel);
  door.add(box(0.03, 0.03, 0.03, gold(), DOOR_W - 0.07, DOOR_H / 2, 0.02));
  stage.add(door);
  const beyondLight = new THREE.PointLight("#ffd9a0", 0, 3, 1.5);
  beyondLight.position.set(-0.6, 1.4, 0.5);
  stage.add(beyondLight);
  // 양옆에 세운 나무 그림판
  const flatTex = canvasTexture(384, 1024, (g) => {
    g.fillStyle = "#7a5236";
    g.beginPath();
    g.moveTo(160, 1024);
    g.quadraticCurveTo(182, 760, 172, 520);
    g.lineTo(212, 520);
    g.quadraticCurveTo(204, 760, 232, 1024);
    g.fill();
    const rnd = seeded(9);
    for (let i = 0; i < 260; i++) {
      const a = rnd() * 6.28;
      const d = Math.sqrt(rnd());
      const [x, y] = [192 + Math.cos(a) * d * 160, 360 + Math.sin(a) * d * 300];
      g.fillStyle = ["#2f6a45", "#3f8250", "#56985a", "#6bab62"][Math.min(3, Math.floor((1 - (y - 60) / 640) * 3 + rnd() * 1.4))] ?? "#3f8250";
      g.beginPath();
      g.arc(x, y, 20 + rnd() * 14, 0, 6.3);
      g.fill();
    }
  });
  const flatMat = new THREE.MeshStandardMaterial({ map: flatTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const tree = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.68), flatMat);
    tree.position.set(s * 1.25, STAGE_H + 0.87, 0.34 + s * 0.02);
    tree.scale.x = s;
    tree.castShadow = true;
    stage.add(tree);
  }
  // 막: 왼쪽·오른쪽 두 폭. 열면 양옆으로 주름지며 걷힌다
  const curtainMat = velvet();
  curtainMat.side = THREE.DoubleSide;
  const fringe = mat("#e8bf66", { surface: "rope", roughness: 0.6, side: THREE.DoubleSide });
  const CURTAIN_H = OPEN_TOP - STAGE_H - 0.02;
  const curtains = [-1, 1].map((s) => {
    const g = new THREE.Group();
    const w = OPEN_W / 2 + 0.05;
    const cloth = drape(w, CURTAIN_H - 0.05, curtainMat, { folds: 13, depth: 0.05, seed: 5 + s });
    cloth.position.set((-s * w) / 2, CURTAIN_H + 0.02, 0);
    // 아랫단의 금빛 띠
    const hem = drape(w, 0.05, fringe, { folds: 13, depth: 0.052, seed: 5 + s });
    const p = hem.geometry.getAttribute("position") as THREE.BufferAttribute;
    const q = cloth.geometry.getAttribute("position") as THREE.BufferAttribute;
    const cols = 13 * 8 + 1;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, q.getX(q.count - cols + (i % cols)), p.getY(i), q.getZ(q.count - cols + (i % cols)) * 1.03);
    hem.geometry.computeVertexNormals();
    hem.position.set((-s * w) / 2, 0.075, 0);
    g.add(cloth, hem);
    g.position.set(s * (OPEN_W / 2), STAGE_H + 0.02, 1.0);
    stage.add(g);
    return g;
  });
  // 위쪽 장식 막
  for (let i = 0; i < 5; i++) {
    const m = swag(0.66, 0.34, curtainMat, fringe);
    m.position.set((i - 2) * 0.6, OPEN_TOP - 0.05, 1.075 + (i % 2) * 0.014);
    stage.add(m);
  }
  // 무대 바닥 표시 · 프롬프터 상자
  const marks = ["왼쪽", "가운데", "오른쪽"].map((t, i) => {
    const m = label(t, 0.5, 0.14, { color: "#ffe9b8" });
    m.add(box(0.5, 0.15, 0.016, darkWood(), 0, 0, -0.011), moulding(0.49, 0.14, PROFILE.bead, gold(), false, 0.5).translateZ(-0.003));
    m.rotation.x = -0.45; // 무대 가운데쯤 세운 작은 팻말 (관객석 쪽으로 기울임)
    m.position.set((i - 1) * 0.85, STAGE_H + 0.1, 0.24); // 배우 바퀴 상자에 가려지지 않게 뒤쪽에
    stage.add(m);
    return m;
  });
  const prompter = new THREE.Group();
  prompter.add(box(0.42, 0.155, 0.2, darkWood(), 0, 0.0875, 0, 0.01), box(0.45, 0.018, 0.23, wood(), 0, 0.01, 0), box(0.44, 0.014, 0.22, wood(), 0, 0.17, 0));
  prompter.add(moulding(0.36, 0.1, PROFILE.bead, gold(), false, 0.42).translateY(0.09).translateZ(0.099));
  const wheelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.09),
    mat("#ffffff", {
      map: canvasTexture(1024, 272, (g) => {
        g.scale(4, 4);
        g.fillStyle = "#3a2414";
        g.fillRect(0, 0, 256, 68);
        for (let k = 0; k < 3; k++) {
          const f = g.createLinearGradient(0, 8, 0, 60);
          for (const [t, c] of [[0, "#a89a7c"], [0.3, "#f4ead0"], [0.7, "#f4ead0"], [1, "#a89a7c"]] as [number, string][]) f.addColorStop(t, c);
          g.fillStyle = f;
          g.fillRect(14 + k * 80, 8, 68, 52);
        }
      }),
    })
  );
  wheelFace.position.set(0, 0.09, 0.101);
  prompter.add(wheelFace);
  prompter.scale.setScalar(1.5);
  prompter.position.set(0, STAGE_H, 1.08);
  stage.add(prompter);
  // 발치 조명
  const footBulbs: THREE.Mesh[] = [];
  const shells = new Kit();
  for (let k = 0; k < 9; k++) {
    if (k === 4) continue; // 가운데는 상자 자리
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 10), new THREE.MeshBasicMaterial({ color: "#7a6a4a" }));
    b.position.set(-1.6 + k * 0.4, STAGE_H + 0.068, 1.19);
    b.userData.noPick = true;
    footBulbs.push(b);
    stage.add(b);
    // 관객 쪽을 가리는 조개 모양 갓
    const shell = new THREE.SphereGeometry(0.05, 20, 10, Math.PI, Math.PI, 0, Math.PI / 2);
    shell.rotateY(Math.PI);
    shells.add(shell, place(b.position.x, STAGE_H + 0.04, 1.196).multiply(new THREE.Matrix4().makeScale(1, 1.1, 0.75)));
    shells.add(new THREE.CylinderGeometry(0.05, 0.054, 0.012, 20), place(b.position.x, STAGE_H + 0.046, 1.19));
  }
  const shellMat = gold();
  shellMat.side = THREE.DoubleSide;
  stage.add(shells.mesh(shellMat));
  const stageLight = new THREE.PointLight("#ffe2a8", 1.2, 4, 1.4);
  stageLight.position.set(0, STAGE_H + 0.5, 1.6);
  stage.add(stageLight);
  // 공연이 끝나면 내려오는 배우 셋
  const actors = STAGE_ANSWER.map((name, i) => {
    const p = makePuppet(CAST.find((c) => c.name === name)!.id, 1.7);
    p.position.set((i - 1) * 0.85, 3.4, 0.6);
    p.visible = false;
    stage.add(p);
    return p;
  });
  stage.add(hitBox(OPEN_W + 0.6, OPEN_TOP + 0.3, 1.3, 0, (OPEN_TOP + 0.3) / 2, 0.62));
  north.add(stage);

  // 커튼 열기 장치
  const crankSocket = hotspot(new THREE.Group(), "crankSocket");
  crankSocket.add(box(0.24, 0.32, 0.06, mat("#c9ced6", { surface: "metal", metalness: 0.45, roughness: 0.34, emissive: "#4a4e56", emissiveIntensity: 0.35 }), 0, 0, 0.03, 0.012));
  crankSocket.add(rivets([-0.095, 0.095].flatMap((x) => [-0.135, 0.135].map((y) => [x, y, 0.06] as [number, number, number])), 0.011, iron()));
  const collar = turned([[0.052, 0.01], [0.056, 0.022], [0.072, 0.024], [0.08, 0.014], [0.08, 0]], gold(), 32);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.058;
  crankSocket.add(collar);
  const sockHole = new THREE.Mesh(new THREE.CircleGeometry(0.056, 28), mat("#3a3d44", { metalness: 0.6, roughness: 0.4 }));
  sockHole.position.z = 0.0635;
  const square = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.052), new THREE.MeshBasicMaterial({ color: "#070707" }));
  square.position.z = 0.0645;
  crankSocket.add(sockHole, square);
  const crankLbl = label("커튼 열기", 0.34, 0.1, { bg: "#f5e6c4", color: "#4a1420" });
  crankLbl.position.set(0, -0.24, 0.02);
  crankSocket.add(crankLbl);
  const handle = new THREE.Group();
  const steel = mat("#c3c9d1", { metalness: 0.8, roughness: 0.28 });
  const crankKit = new Kit();
  crankKit.box(0.036, 0.036, 0.12, 0, 0, 0.05).add(rod([0, 0, 0.1], [0, 0.2, 0.1], 0.016, 0.014)).add(new THREE.SphereGeometry(0.024, 16, 12), place(0, 0, 0.1)).add(new THREE.SphereGeometry(0.02, 16, 12), place(0, 0.2, 0.1));
  handle.add(crankKit.mesh(steel));
  const grip = turned([[0, 0], [0.018, 0.002], [0.022, 0.02], [0.019, 0.05], [0.023, 0.085], [0.016, 0.1], [0, 0.102]], mat("#c8643c", { roughness: 0.35 }), 20);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0.2, 0.11);
  handle.add(grip);
  handle.position.z = 0.06;
  crankSocket.add(handle);
  crankSocket.add(hitBox(0.36, 0.6, 0.25, 0, -0.05, 0.1));
  crankSocket.position.set(OPEN_W / 2 + 0.18, 1.2, 1.29); // 오른쪽 금빛 기둥 앞면
  crankSocket.scale.setScalar(1.25);
  north.add(crankSocket);

  /* ── 동쪽: 인형 유리장 · 분장 거울 ── */
  const east = walls.east;
  const CAB_X = -0.6;
  const cabinet = hotspot(new THREE.Group(), "puppets");
  const CW = 2.1;
  const CH = 1.9;
  const CD = 0.5;
  const case_ = new Kit();
  case_.box(CW, 0.1, CD, 0, 0.09, CD / 2).box(CW + 0.06, 0.05, CD + 0.04, 0, 0.045, CD / 2 + 0.01);
  case_.box(CW, 0.07, CD, 0, CH - 0.005, CD / 2).box(CW + 0.08, 0.035, CD + 0.05, 0, CH + 0.045, CD / 2 + 0.015).box(CW + 0.04, 0.05, CD + 0.02, 0, CH + 0.085, CD / 2 + 0.005);
  for (const s of [-1, 1]) case_.box(0.06, CH, CD, s * (CW / 2 - 0.03), CH / 2, CD / 2);
  cabinet.add(case_.mesh(mat("#6d4430", { surface: "wood", roughness: 0.42 })));
  // 안쪽은 밝은 천: 인형 옷 색이 또렷하게 보인다
  cabinet.add(box(CW - 0.1, CH - 0.1, 0.02, mat("#dcc9a2", { surface: "cloth", roughness: 1 }), 0, CH / 2, 0.012));
  cabinet.add(box(CW - 0.12, 0.035, CD - 0.04, wood(), 0, 0.5, CD / 2));
  cabinet.add(box(CW - 0.12, 0.035, CD - 0.04, wood(), 0, CH - 0.18, CD / 2)); // 인형 매다는 선반
  cabinet.add(box(CW - 0.12, 0.07, 0.02, gold(), 0, CH - 0.2, CD - 0.03));
  SHELF.forEach((id, i) => {
    const x = -0.72 + i * 0.48;
    const p = makePuppet(id, 1.45);
    p.position.set(x, 0.62, 0.26);
    cabinet.add(p);
    const tag = label(castOf(id).name, 0.42, 0.11, { bg: "#efe2bc", color: "#2a1a0c" });
    tag.position.set(x, 0.58, CD - 0.01);
    cabinet.add(tag);
  });
  const cabLight = new THREE.PointLight("#ffe8c0", 0.25, 2.2, 1.5);
  cabLight.position.set(0, CH - 0.3, 0.35);
  cabinet.add(cabLight);
  const glassDoor = new THREE.Group();
  // 경첩은 오른쪽, 자물쇠는 왼쪽. 열면 오른쪽(남쪽)으로 젖혀진다
  glassDoor.position.set(CW / 2, 0, CD);
  glassDoor.add(new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.04, CH - 0.12), mat("#cfe6f0", { transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0.1 })));
  glassDoor.children[0].position.set(-CW / 2, CH / 2, 0);
  const sash = new Kit();
  for (const x of [-0.02, -CW + 0.02]) sash.box(0.04, CH - 0.13, 0.026, x, CH / 2 + 0.02, 0);
  for (const y of [0.15, CH - 0.06]) sash.box(CW, 0.04, 0.026, -CW / 2, y, 0);
  glassDoor.add(sash.mesh(gold()));
  cabinet.add(glassDoor);
  const crankItem = new THREE.Group();
  const loose = new Kit();
  loose.add(rod([-0.11, 0, 0], [0.12, 0, 0], 0.0135, 0.0125)).box(0.03, 0.03, 0.09, -0.11, 0, -0.035).add(new THREE.SphereGeometry(0.02, 16, 12), place(-0.11, 0, 0)).add(new THREE.SphereGeometry(0.017, 16, 12), place(0.12, 0, 0));
  crankItem.add(loose.mesh(mat("#dfe4ea", { surface: "metal", metalness: 0.5, roughness: 0.28, emissive: "#6a7078", emissiveIntensity: 0.35 })));
  const looseGrip = turned([[0, 0], [0.018, 0.002], [0.022, 0.02], [0.019, 0.05], [0.023, 0.085], [0.016, 0.1], [0, 0.102]], mat("#d8703f", { surface: "wood", roughness: 0.35, emissive: "#5a2410", emissiveIntensity: 0.4 }), 20);
  looseGrip.rotation.x = Math.PI / 2;
  looseGrip.position.set(0.12, 0, 0.005);
  crankItem.add(looseGrip);
  crankItem.scale.setScalar(1.8);
  crankItem.position.set(-0.45, 0.24, 0.3);
  const crankGlow = new THREE.PointLight("#ffe0a0", 0.5, 0.9, 1.4);
  crankGlow.position.set(0, 0.09, 0.02);
  crankItem.add(crankGlow);
  crankItem.visible = false;
  cabinet.add(crankItem);
  cabinet.add(hitBox(CW, CH, CD + 0.05, 0, CH / 2, CD / 2));
  cabinet.position.set(CAB_X, 0, 0);
  east.add(cabinet);

  const cabLock = hotspot(new THREE.Group(), "cabinetLock");
  // 유리문 왼쪽 가장자리에 걸린 큼직한 자물쇠. 어두운 방에서도 보이게 스스로 조금 빛난다
  const lockGold = mat("#e8b84a", { surface: "metal", metalness: 0.45, roughness: 0.34, emissive: "#8a5a10", emissiveIntensity: 0.55 });
  cabLock.add(box(0.32, 0.46, 0.1, lockGold, 0, 0, 0, 0.026));
  cabLock.add(box(0.19, 0.4, 0.012, mat("#20130a", { surface: false, roughness: 0.4 }), 0, 0, 0.052, 0.005));
  cabLock.add(moulding(0.19, 0.4, PROFILE.bead, gold(), false, 0.5).translateZ(0.05));
  cabLock.add(rivets([-0.135, 0.135].flatMap((x) => [-0.2, 0.2].map((y) => [x, y, 0.05] as [number, number, number])), 0.01, iron()));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 14, 32, Math.PI), mat("#e4e8ee", { surface: "metal", metalness: 0.5, roughness: 0.3, emissive: "#6a7078", emissiveIntensity: 0.6 }));
  shackle.position.y = 0.24;
  cabLock.add(shackle);
  ["R", "Y", "B", "W"].forEach((c, k) => {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.041, 32), new THREE.MeshBasicMaterial({ color: LOCK_COLORS[c]?.[1] ?? "#f4f1e8", toneMapped: false }));
    dot.position.set(0, 0.144 - k * 0.096, 0.06);
    cabLock.add(dot);
  });
  const lockLbl = label("색 자물쇠", 0.4, 0.11, { bg: "#f5e6c4", color: "#4a1420" });
  lockLbl.position.set(0, -0.31, 0.055);
  cabLock.add(lockLbl);
  cabLock.add(hitBox(0.46, 0.84, 0.2, 0, 0, 0.06));
  const lockLight = new THREE.PointLight("#ffe0a0", 0.4, 1.6, 1.4);
  lockLight.position.set(0, 0.1, 0.5);
  cabLock.add(lockLight);
  cabLock.position.set(CAB_X - CW / 2 - 0.06, 1.1, CD + 0.08);
  east.add(cabLock);

  const mirror = hotspot(new THREE.Group(), "mirror");
  const frame = turned([[0.435, 0.02], [0.44, 0.034], [0.452, 0.028], [0.47, 0.05], [0.49, 0.054], [0.505, 0.04], [0.51, 0.0], [0.4, 0.0]], gold(), 72);
  frame.rotation.x = Math.PI / 2;
  const oval = new THREE.Group();
  oval.add(frame);
  oval.scale.set(0.75, 1, 1);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.445, 56), mat("#e6eef2", { surface: false, metalness: 1, roughness: 0.04 }));
  glass.scale.set(0.75, 1, 1);
  glass.position.z = 0.022;
  mirror.add(oval, glass);
  const mirrorBulbs: THREE.Mesh[] = [];
  const sockets = new Kit();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.027, 18, 12), new THREE.MeshBasicMaterial({ color: "#ffe9a8" }));
    b.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.56, 0.055);
    sockets.add(new THREE.CylinderGeometry(0.018, 0.024, 0.04, 16), place(b.position.x, b.position.y, 0.022, [Math.PI / 2, 0, 0]));
    mirrorBulbs.push(b);
    mirror.add(b);
  }
  mirror.add(sockets.mesh(gold()));
  // 화장대 선반과 분장 도구
  const vanity = new Kit();
  vanity.box(0.96, 0.035, 0.32, 0, -0.672, 0.16).box(0.88, 0.09, 0.26, 0, -0.73, 0.14);
  for (const x of [-0.36, 0.36]) vanity.box(0.05, 0.2, 0.05, x, -0.86, 0.06);
  mirror.add(vanity.mesh(wood()));
  mirror.add(turned([[0, 0], [0.034, 0], [0.038, 0.01], [0.036, 0.075], [0.033, 0.08], [0.031, 0.07], [0, 0.07]], mat("#8fc0c4", { roughness: 0.25 }), 22).translateX(-0.33).translateY(-0.654).translateZ(0.17));
  const brushes = new Kit();
  for (const [dx, dz, lean, c] of [[-0.012, 0, 0.16, "#f0b0b8"], [0.012, 0.006, -0.14, "#7a4a3a"], [0.0, -0.012, 0.03, "#e8d2a8"]] as [number, number, number, string][]) {
    const m = place(-0.33 + dx, -0.6, 0.17 + dz, [0, 0, lean]);
    brushes.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 8), m.clone().multiply(place(0, 0.055, 0)), "#c9974e");
    brushes.add(new THREE.SphereGeometry(0.0125, 12, 10), m.clone().multiply(place(0, 0.135, 0)).multiply(new THREE.Matrix4().makeScale(1, 1.7, 1)), c);
  }
  // 분첩 · 향수병 · 입술연지
  brushes.add(new THREE.CylinderGeometry(0.058, 0.058, 0.032, 28), place(-0.15, -0.638, 0.19), "#f1dfc4");
  brushes.add(new THREE.SphereGeometry(0.043, 18, 10), place(-0.15, -0.618, 0.19).multiply(new THREE.Matrix4().makeScale(1, 0.5, 1)), "#f6b8c0");
  brushes.add(new THREE.SphereGeometry(0.038, 18, 12), place(0.18, -0.618, 0.17), "#b78ad2").add(new THREE.CylinderGeometry(0.01, 0.012, 0.03, 12), place(0.18, -0.573, 0.17), "#e2b65c").add(new THREE.SphereGeometry(0.016, 14, 10), place(0.18, -0.55, 0.17), "#e2b65c");
  brushes.add(new THREE.CylinderGeometry(0.011, 0.011, 0.045, 14), place(0.31, -0.632, 0.2), "#e2b65c").add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.024, 14), place(0.31, -0.6, 0.2), "#c92f3c");
  mirror.add(brushes.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.4 })));
  mirror.add(hitBox(0.9, 1.3, 0.2, 0, -0.05, 0.1));
  mirror.position.set(2.0, 1.55, 0);
  east.add(mirror);
  const mirrorLight = new THREE.PointLight("#ffe9a8", 0.8, 2, 1.5);
  mirrorLight.position.set(2.0, 1.55, 0.5);
  east.add(mirrorLight);

  // 계단 위의 잠긴 문 (남쪽 계단이 이 벽으로 올라온다)
  const upDoor = hotspot(new THREE.Group(), "stairs");
  const leaf = doorLeaf(0.72, 1.42, 0.05, wood(), mat("#8f5e41", { surface: "wood", roughness: 0.48 }));
  leaf.position.set(-0.36, 0, 0.012);
  const upKnob = doorKnob(gold());
  upKnob.position.set(-0.28, 0.66, 0.037);
  upDoor.add(leaf, upKnob, moulding(0.72, 1.42, PROFILE.casing, darkWood(), true, 0.78).translateY(0.71));
  upDoor.position.set(3.05, 1.5, 0);
  east.add(upDoor);

  /* ── 서쪽: 그림자극 ── */
  const west = walls.west;
  const screenG = hotspot(new THREE.Group(), "screen");
  const SW = 2.6;
  const SCY = 2.1; // 스크린 가운데 높이
  const SH = 1.2;
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1024;
  screenCanvas.height = 472;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenMat);
  screenMesh.position.set(0, SCY, 0.06);
  screenG.add(screenMesh);
  screenG.add(moulding(SW, SH, PROFILE.gilt, gold(), false, 1.15).translateY(SCY).translateZ(0.035), box(SW + 0.1, SH + 0.1, 0.03, darkWood(), 0, SCY, 0.03));
  screenG.add(box(2.78, 0.235, 0.03, mat("#7a2430", { roughness: 0.5 }), 0, SCY + SH / 2 + 0.24, 0.02), moulding(2.74, 0.2, PROFILE.bead, gold(), false, 0.9).translateY(SCY + SH / 2 + 0.24).translateZ(0.032));
  const motto = label("그림자 인형은 언제나 똑바로 서야 한다", 2.7, 0.19, { px: 1536, color: "#fdeecb" });
  motto.position.set(0, SCY + SH / 2 + 0.24, 0.0365);
  screenG.add(motto);
  screenG.add(hitBox(SW, SH, 0.1, 0, SCY, 0.08));
  west.add(screenG);

  // 종이 인형 셋 (막대에 매달림)
  const RAIL_Z = 0.85;
  const railKit = new Kit();
  railKit.add(rod([-1.22, 1.5, RAIL_Z], [1.22, 1.5, RAIL_Z], 0.021, 0.021, 14));
  const knobs = new Kit();
  for (const s of [-1, 1]) {
    railKit.add(rod([s * 1.15, 0.05, RAIL_Z], [s * 1.15, 1.56, RAIL_Z], 0.024, 0.019, 14)).box(0.06, 0.05, 0.42, s * 1.15, 0.025, RAIL_Z);
    railKit.add(rod([s * 1.15, 0.05, RAIL_Z + 0.17], [s * 1.15, 0.34, RAIL_Z], 0.011, 0.011, 8)).add(rod([s * 1.15, 0.05, RAIL_Z - 0.17], [s * 1.15, 0.34, RAIL_Z], 0.011, 0.011, 8));
    knobs.add(new THREE.SphereGeometry(0.034, 18, 14), place(s * 1.24, 1.5, RAIL_Z)).add(new THREE.SphereGeometry(0.03, 18, 14), place(s * 1.15, 1.58, RAIL_Z));
  }
  const rail = railKit.mesh(wood());
  rail.userData.noPick = true;
  const railKnobs = knobs.mesh(gold());
  railKnobs.userData.noPick = true;
  west.add(rail, railKnobs);
  const cutouts = CUTOUTS.map((c, i) => {
    const g = hotspot(new THREE.Group(), "cutout", { i: String(i) });
    const hook = new Kit();
    hook.add(new THREE.TorusGeometry(0.028, 0.005, 8, 20), place(0, 1.499, 0, [0, Math.PI / 2, 0])).add(rod([0, 1.472, 0], [0, 1.4, 0], 0.0045, 0.0045, 6));
    const stick = hook.mesh(gold());
    const piece = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshStandardMaterial({ map: cutoutTexture(c.id, c.digit), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })
    );
    piece.position.y = 1.12;
    g.add(stick, piece, hitBox(0.64, 0.64, 0.1, 0, 1.12, 0));
    g.position.set((i - 1) * 0.72, 0, RAIL_Z);
    west.add(g);
    return piece;
  });

  const lamp = hotspot(new THREE.Group(), "lamp");
  // 나무 상자 위에 올린 무대 등
  const crate = new Kit();
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) crate.box(0.36, 0.108, 0.02, 0, 0.07 + i * 0.116, s * 0.17).box(0.02, 0.108, 0.32, s * 0.17, 0.07 + i * 0.116, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) crate.box(0.045, 0.48, 0.045, x * 0.165, 0.24, z * 0.165);
  crate.box(0.38, 0.025, 0.38, 0, 0.4875, 0);
  lamp.add(crate.mesh(wood()));
  const lampBody = new THREE.Group();
  const lampShell = turned([[0.076, -0.12], [0.07, -0.1], [0.082, -0.09], [0.09, 0.0], [0.12, 0.05], [0.137, 0.12], [0.146, 0.125], [0.142, 0.135], [0.13, 0.128]], mat("#54575f", { surface: "iron", metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }), 32);
  const lampTrim = new Kit();
  lampTrim.add(new THREE.TorusGeometry(0.139, 0.009, 8, 36), place(0, 0.13, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.076, 0.007, 8, 28), place(0, -0.118, 0, [Math.PI / 2, 0, 0]));
  lampBody.add(lampShell, lampTrim.mesh(gold()));
  lampBody.rotation.x = -Math.PI / 2 + 0.3; // 넓은 쪽이 스크린을 본다
  lampBody.position.set(0, 0.69, 0);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 12), new THREE.MeshBasicMaterial({ color: "#6a6a6a" }));
  lampBulb.position.set(0, 0.665, 0.075);
  const yoke = new Kit();
  yoke.add(pipe([[-0.125, 0.7, 0], [-0.13, 0.6, 0], [-0.06, 0.53, 0], [0.06, 0.53, 0], [0.13, 0.6, 0], [0.125, 0.7, 0]], 0.0095, 30)).add(new THREE.CylinderGeometry(0.055, 0.07, 0.03, 22), place(0, 0.515, 0));
  for (const s of [-1, 1]) yoke.add(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 14), place(s * 0.135, 0.695, 0, [0, 0, Math.PI / 2]));
  lamp.add(lampBody, lampBulb, yoke.mesh(iron()));
  lamp.add(hitBox(0.4, 0.85, 0.4, 0, 0.42, 0));
  lamp.position.set(0, 0, 1.4);
  west.add(lamp);
  const spot = new THREE.SpotLight("#ffe9b8", 0, 6, 0.55, 0.5, 1.2);
  spot.position.set(0, 0.7, 1.35);
  spot.target.position.set(0, SCY, 0);
  west.add(spot, spot.target);

  const trunk = hotspot(new THREE.Group(), "trunk");
  const box_ = chest(0.8, 0.36, 0.48, mat("#9a5a36", { surface: "leather", roughness: 0.55 }), gold(), { straps: [-0.24, 0.24], arch: 0.42 });
  trunk.add(box_.group);
  const latch = new Kit();
  latch.box(0.1, 0.1, 0.02, 0, 0.35, 0.252).box(0.05, 0.05, 0.02, 0, 0.35, 0.264);
  trunk.add(latch.mesh(gold()));
  // 뚜껑 위로 걸쳐 놓은 빨간 목도리
  const scarfGeo = new THREE.PlaneGeometry(0.17, 1, 10, 26);
  const sp = scarfGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const [u, t] = [sp.getX(i), 0.5 - sp.getY(i)];
    const a = 2.1 - t * 2.45; // 뒤쪽 비탈에서 앞으로 넘어온다
    const fall = Math.max(0, t - 0.86) * 1.5;
    const wob = Math.sin(u * 70) * 0.004 + 0.012;
    sp.setXYZ(i, u + 0.05 + Math.sin(t * 5) * 0.02, 0.36 + Math.max(0, Math.sin(Math.max(a, 0))) * (0.24 + wob) * 0.42 + (a < 0 ? 0 : 0) - fall + 0.012, Math.cos(Math.max(a, 0)) * (0.24 + wob) + fall * 0.05 + (a < 0.2 ? 0.012 : 0));
  }
  scarfGeo.computeVertexNormals();
  const scarf = new THREE.Mesh(scarfGeo, mat(LOCK_COLORS.R[1], { surface: "cloth", side: THREE.DoubleSide, roughness: 0.95 }));
  scarf.castShadow = true;
  trunk.add(scarf, hitBox(0.85, 0.55, 0.55, 0, 0.27, 0));
  trunk.position.set(-2.5, 0, 0.35);
  west.add(trunk);

  /* ── 남쪽: 계단 · 포스터 · 표 파는 곳 ── */
  const south = walls.south;
  const stairs = hotspot(new THREE.Group(), "stairs");
  const steps = new Kit();
  const treads = new Kit();
  const carpet = new Kit();
  const rails = new Kit();
  for (let k = 0; k < 5; k++) {
    const h = (k + 1) * 0.3;
    const x = -k * 0.32;
    steps.box(0.32, h - 0.03, 0.86, x, (h - 0.03) / 2, 0.45);
    treads.box(0.36, 0.035, 0.94, x + 0.02, h - 0.0175, 0.45);
    carpet.box(0.33, 0.014, 0.5, x + 0.022, h + 0.004, 0.43).box(0.014, 0.27, 0.5, x + 0.165, h - 0.17, 0.43);
    // 난간살
    if (k < 4) rails.add(rod([x - 0.02, h, 0.86], [x - 0.02, h + 0.8, 0.86], 0.014, 0.012, 10));
    if (k > 0 && k < 4) rails.add(rod([x + 0.13, h, 0.86], [x + 0.13, h + 0.66, 0.86], 0.014, 0.012, 10));
  }
  stairs.add(steps.mesh(wood()), treads.mesh(mat("#9c6846", { surface: "wood", roughness: 0.42 })), carpet.mesh(mat("#a52c37", { surface: "velvet", roughness: 1 })));
  rails.add(rod([0.16, 1.04, 0.86], [-1.36, 2.46, 0.86], 0.026, 0.026, 14));
  stairs.add(rails.mesh(darkWood()));
  stairs.add(turned([[0.045, 0], [0.05, 0.02], [0.05, 0.14], [0.034, 0.17], [0.042, 0.5], [0.032, 0.9], [0.05, 0.94], [0.05, 1.04], [0.02, 1.06], [0.045, 1.1], [0.05, 1.14], [0.03, 1.19], [0, 1.2]], darkWood(), 20).translateX(0.17).translateZ(0.86));
  stairs.position.set(-2.1, 0, 0);
  south.add(stairs);

  const poster = hotspot(new THREE.Group(), "poster");
  const posterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 1.0),
    mat("#ffffff", {
      map: canvasTexture(1080, 1500, (g) => {
        g.scale(3, 3);
        g.fillStyle = "#efe0bd";
        g.fillRect(0, 0, 360, 500);
        g.strokeStyle = "#8a2430";
        g.lineWidth = 5;
        g.strokeRect(10, 10, 340, 480);
        g.lineWidth = 1.5;
        g.strokeRect(17, 17, 326, 466);
        g.fillStyle = "#f4d46a";
        g.beginPath();
        g.arc(290, 70, 30, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#efe0bd";
        g.beginPath();
        g.arc(276, 62, 28, 0, Math.PI * 2);
        g.fill();
        g.textAlign = "center";
        g.fillStyle = "#6a1a24";
        g.font = "bold 38px serif";
        g.fillText("달을 훔친 여우", 180, 150);
        g.fillStyle = "#3a2a1a";
        g.font = "20px sans-serif";
        g.fillText("나오는 순서", 180, 190);
        CAST.forEach((c, i) => {
          const x = 14 + i * 84;
          g.fillStyle = "#6a1a24";
          g.font = "bold 22px sans-serif";
          g.fillText(String(i + 1), x + 38, 228);
          drawSil(g, c.id, x, 236, 76, "#2a2018");
          g.fillStyle = "#3a2a1a";
          g.font = "bold 20px sans-serif";
          g.fillText(c.name, x + 38, 340);
        });
        g.fillStyle = "#6a1a24";
        g.font = "20px sans-serif";
        g.fillText("H 인형 극단", 180, 420);
        g.fillText("표가 모두 팔렸어요", 180, 455);
      }),
      roughness: 0.9,
    })
  );
  posterMesh.position.z = 0.016;
  poster.add(posterMesh, box(0.76, 1.04, 0.012, darkWood(), 0, 0, 0.008), moulding(0.72, 1.0, PROFILE.gilt, gold(), false, 0.85), hitBox(0.8, 1.1, 0.1, 0, 0, 0.05));
  poster.position.set(-0.45, 1.6, 0);
  south.add(poster);

  const booth = hotspot(new THREE.Group(), "booth");
  const BW = 1.7;
  const BH = 2.3;
  const BD = 0.8;
  const boothWood = mat("#a33d34", { surface: "paint", roughness: 0.42 });
  const boothKit = new Kit();
  boothKit.box(BW, 0.95, BD, 0, 0.475, BD / 2);
  for (const s of [-1, 1]) boothKit.box(0.2, BH - 0.95, BD, s * (BW / 2 - 0.1), 0.95 + (BH - 0.95) / 2, BD / 2);
  boothKit.box(BW, 0.4, BD, 0, BH - 0.2, BD / 2);
  booth.add(boothKit.mesh(boothWood));
  const boothGold = new Kit();
  for (const s of [-1, 1]) {
    boothGold.add(mouldingGeometry(0.24, 0.52, PROFILE.bead, false, 1.1), place(s * 0.62, 0.42, BD - 0.002));
    boothGold.add(mouldingGeometry(0.075, 0.78, PROFILE.bead, false, 0.7), place(s * (BW / 2 - 0.1), 1.42, BD - 0.002));
    boothGold.box(0.03, BH, 0.03, s * (BW / 2 - 0.006), BH / 2, BD - 0.006);
  }
  boothGold.box(BW + 0.06, 0.05, BD + 0.04, 0, 0.025, BD / 2 + 0.01).box(BW + 0.08, 0.05, BD + 0.06, 0, BH + 0.01, BD / 2 + 0.01);
  // 창살과 아치
  for (let k = 0; k < 5; k++) boothGold.add(rod([-0.5 + k * 0.25, 0.97, BD - 0.05], [-0.5 + k * 0.25, BH - 0.4, BD - 0.05], 0.0115, 0.0115, 12));
  boothGold.add(rod([-0.65, 1.62, BD - 0.05], [0.65, 1.62, BD - 0.05], 0.009, 0.009, 10));
  booth.add(boothGold.mesh(gold()));
  // 안쪽: 표 두루마리가 걸린 따뜻한 벽
  const innerTex = canvasTexture(1024, 720, (g) => {
    const f = g.createRadialGradient(512, 200, 40, 512, 260, 620);
    f.addColorStop(0, "#f7dfae");
    f.addColorStop(1, "#a2714a");
    g.fillStyle = f;
    g.fillRect(0, 0, 1024, 720);
    for (let i = 0; i < 3; i++) {
      const y = 150 + i * 190;
      g.fillStyle = "#7a4c30";
      g.fillRect(90, y + 96, 844, 16);
      for (let j = 0; j < 7; j++) {
        const x = 130 + j * 118;
        g.fillStyle = ["#d85a4c", "#5b8fc0", "#e4b84e", "#6aa86a", "#f0e2c4"][(i * 3 + j) % 5];
        g.beginPath();
        g.arc(x + 40, y + 56, 40, 0, 6.3);
        g.fill();
        g.fillStyle = "#f8eed6";
        g.beginPath();
        g.arc(x + 40, y + 56, 24, 0, 6.3);
        g.fill();
        g.fillStyle = "#7a4c30";
        g.beginPath();
        g.arc(x + 40, y + 56, 9, 0, 6.3);
        g.fill();
      }
    }
  });
  const boothBack = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.4, BH - 1.35), new THREE.MeshStandardMaterial({ map: innerTex, emissive: "#ffffff", emissiveMap: innerTex, emissiveIntensity: 0.28, roughness: 0.9 }));
  boothBack.position.set(0, 0.95 + (BH - 1.35) / 2, 0.11);
  booth.add(boothBack);
  // 카운터 · 종 · 줄무늬 차양
  booth.add(box(BW + 0.12, 0.05, 0.36, mat("#9c6846", { surface: "wood", roughness: 0.36 }), 0, 0.97, BD - 0.05, 0.014));
  booth.add(turned([[0.046, 0], [0.05, 0.008], [0.042, 0.014], [0.04, 0.024], [0.034, 0.042], [0.016, 0.054], [0.006, 0.056], [0.007, 0.066], [0, 0.07]], gold(), 26).translateX(0.44).translateY(0.995).translateZ(BD + 0.02));
  const awning = new Kit();
  for (let i = 0; i < 12; i++) {
    const [aw, x] = [(BW + 0.24) / 12, -(BW + 0.24) / 2 + ((BW + 0.24) / 12) * (i + 0.5)];
    const c = i % 2 ? "#f6ead2" : "#c93a3f";
    awning.box(aw, 0.012, 0.36, x, BH + 0.1, BD + 0.13, c, [0.5, 0, 0]);
    awning.add(new THREE.CylinderGeometry(aw / 2, aw / 2, 0.012, 18, 1, false, -Math.PI / 2, Math.PI), place(x, BH + 0.018, BD + 0.286, [Math.PI / 2, 0, 0]), c);
  }
  booth.add(awning.mesh(cloth({ side: THREE.DoubleSide })));
  const boothSign = label("표 파는 곳", 0.9, 0.2, { bg: "#f1d38c", color: "#5a1a1a", font: "bold 74px serif" });
  boothSign.position.set(0, BH - 0.22, BD + 0.012);
  booth.add(moulding(0.9, 0.2, PROFILE.bead, gold(), false, 0.9).translateY(BH - 0.22).translateZ(BD + 0.004));
  booth.add(boothSign);
  const boothNote = label("서랍 번호는 그림자에게 물어보시오", 1.5, 0.126, { px: 1536, bg: "#3a1a18", color: "#ffeecb" });
  boothNote.position.set(0, 0.83, BD + 0.013);
  booth.add(moulding(1.5, 0.126, PROFILE.bead, gold(), false, 0.6).translateY(0.83).translateZ(BD + 0.003));
  booth.add(boothNote);
  const drawer = new THREE.Group();
  drawer.add(box(0.8, 0.34, 0.03, mat("#a8683f", { surface: "wood", roughness: 0.42 }), 0, 0.02, 0.015, 0.008), moulding(0.7, 0.26, PROFILE.bead, gold(), false, 0.7).translateY(0.02).translateZ(0.028));
  drawer.add(box(0.56, 0.02, 0.5, darkWood(), 0, -0.08, -0.25));
  [-0.27, 0.27].forEach((x) => drawer.add(box(0.02, 0.14, 0.5, darkWood(), x, -0.02, -0.25)));
  const pad = box(0.52, 0.22, 0.02, mat("#c8ced6", { surface: "metal", metalness: 0.4, roughness: 0.34, emissive: "#5a6068", emissiveIntensity: 0.35 }), 0, 0.02, 0.038, 0.008);
  drawer.add(rivets([-0.24, 0.24].flatMap((x) => [-0.07, 0.11].map((y) => [x, y, 0.048] as [number, number, number])), 0.008, iron()));
  drawer.add(pad);
  const padDigits = label("_ _ _", 0.44, 0.15, { bg: "#1a1a1a", color: "#8affb0" });
  padDigits.position.set(0, 0.02, 0.052);
  drawer.add(padDigits);
  const scriptPaper = new THREE.Group();
  const sheets = box(0.26, 0.03, 0.34, mat("#f3e8cd", { surface: "paper", roughness: 0.9 }), 0, 0, 0);
  const ribbon = box(0.27, 0.035, 0.03, mat(LOCK_COLORS.R[1]), 0, 0, 0);
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.33),
    mat("#ffffff", {
      roughness: 0.9,
      map: canvasTexture(500, 660, (g) => {
        g.fillStyle = "#f1e3c0";
        g.fillRect(0, 0, 500, 660);
        g.strokeStyle = "#8a2430";
        g.lineWidth = 10;
        g.strokeRect(26, 26, 448, 608);
        g.fillStyle = "#6a1a24";
        g.textAlign = "center";
        g.font = "bold 84px serif";
        g.fillText("공연 대본", 250, 190);
        g.fillStyle = "#3a2a1a";
        g.font = "bold 44px serif";
        g.fillText("달을 훔친 여우", 250, 560);
      }),
    })
  );
  cover.rotation.x = -Math.PI / 2;
  cover.position.y = 0.0185;
  scriptPaper.add(sheets, ribbon, cover);
  scriptPaper.position.set(0, -0.055, -0.22);
  drawer.add(scriptPaper);
  const drawerGlow = new THREE.PointLight("#ffe0a0", 0, 1, 1.5);
  drawerGlow.position.set(0, 0.25, 0.1);
  drawer.add(drawerGlow);
  drawer.position.set(0, 0.55, BD);
  booth.add(drawer);
  booth.add(hitBox(BW, BH, BD + 0.1, 0, BH / 2, BD / 2));
  booth.position.set(1.4, 0, 0);
  south.add(booth);

  /* ── 가운데: 관객석 한 줄 (무대를 바라본다) ── */
  const seats = hotspot(new THREE.Group(), "seats");
  const seatSides = [new THREE.Group(), new THREE.Group()];
  seats.add(...seatSides);
  for (let k = 0; k < 4; k++) {
    const seat = new THREE.Group();
    seat.add(box(0.5, 0.13, 0.47, velvet(), 0, 0.45, 0, 0.045));
    // 세로 골이 진 폭신한 등받이
    const plush = new Kit();
    for (let i = 0; i < 5; i++) plush.add(new THREE.CapsuleGeometry(0.052, 0.3, 6, 14), place((i - 2) * 0.094, 0.72, 0.205).multiply(new THREE.Matrix4().makeScale(1, 1, 0.62)));
    seat.add(plush.mesh(velvet()));
    const back = new Kit();
    // 위가 둥근 나무 등판
    const s = new THREE.Shape();
    s.moveTo(-0.265, 0.4);
    s.lineTo(0.265, 0.4);
    s.lineTo(0.265, 0.86);
    s.quadraticCurveTo(0.25, 0.945, 0, 0.975);
    s.quadraticCurveTo(-0.25, 0.945, -0.265, 0.86);
    s.closePath();
    back.add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), place(0, 0, 0.235));
    for (const x of [-0.29, 0.29]) {
      back.box(0.05, 0.05, 0.46, x, 0.655, 0.01).add(new THREE.CylinderGeometry(0.036, 0.036, 0.052, 20), place(x, 0.655, -0.21, [0, 0, Math.PI / 2]));
      back.box(0.042, 0.62, 0.1, x, 0.33, 0.16).box(0.042, 0.62, 0.07, x, 0.33, -0.15).box(0.05, 0.04, 0.5, x, 0.02, 0.01).box(0.03, 0.4, 0.26, x, 0.32, 0.01);
    }
    seat.add(back.mesh(wood()));
    // 뒤판의 금테와 자리 번호판
    const plate = new Kit();
    plate.add(pipe([[-0.235, 0.43, 0.272], [-0.235, 0.66, 0.272], [-0.232, 0.85, 0.272], [-0.12, 0.918, 0.272], [0, 0.93, 0.272], [0.12, 0.918, 0.272], [0.232, 0.85, 0.272], [0.235, 0.66, 0.272], [0.235, 0.43, 0.272]], 0.007, 60, 8));
    plate.add(new THREE.CylinderGeometry(0.034, 0.034, 0.008, 24), place(0, 0.8, 0.267, [Math.PI / 2, 0, 0]));
    seat.add(plate.mesh(gold()));
    seat.position.set([-1.45, -0.8, 0.8, 1.45][k], 0, 0); // 가운데는 통로
    seatSides[k < 2 ? 0 : 1].add(seat);
  }
  [-1, 1].forEach((sd, i) => seatSides[i].add(hitBox(1.25, 1.0, 0.6, sd * 1.12, 0.5, 0.05)));
  seats.position.set(0, 0, -1.45);
  scene.add(seats);

  /* ── 상태 반영 ── */
  const screenCtx = screenCanvas.getContext("2d")!;
  let lastScreen = "";
  let lastT = 0;
  let synced = false;
  const spun = [0, 0, 0]; // 종이 인형이 지금까지 돈 각도
  let curtainTarget = 1; // 막 폭 (1 = 닫힘). animate 는 크기를 고르게만 바꾸므로 폭은 tick 에서 직접 옮긴다
  const paintScreen = (s: GameState) => {
    const key = `${s.flags.lampOn ? 1 : 0}:${shadowRot(s).join("")}`;
    if (key === lastScreen) return;
    lastScreen = key;
    drawScreen(screenCtx, s, screenCanvas.width, screenCanvas.height);
    screenTex.needsUpdate = true;
  };
  drawScreen(screenCtx, null, screenCanvas.width, screenCanvas.height);

  return {
    scene,
    light: { fill: 1.2, exposure: 1.1 }, // 인형 옷 색(힌트)이 하얗게 뜨지 않을 만큼만
    shade: [{ half: HALF, height: CEIL }],
    walk: { half: HALF, solids: [stage, cabinet, booth, ...seatSides, stairs, trunk, lamp] },
    closeups: {
      stage: { scene: "north", eye: v(0, 1.55, -0.7), look: v(0, 1.35, -3.4), hotspots: ["stage"] },
      crank: { scene: "north", eye: v(1.3, 1.35, -1.0), look: v(1.68, 1.15, -2.3), hotspots: ["crankSocket"] },
      cabinet: { scene: "east", eye: v(0.95, 1.35, -0.7), look: v(3.4, 1.15, -0.8), hotspots: ["puppets", "cabinetLock"] },
      mirror: { scene: "east", eye: v(1.7, 1.5, 2.0), look: v(3.4, 1.5, 2.0), hotspots: ["mirror"] },
      shadow: { scene: "west", eye: v(-0.2, 1.65, 0), look: v(-3.4, 1.4, 0), hotspots: ["screen", "cutout", "lamp"] },
      booth: { scene: "south", eye: v(-1.4, 1.4, 1.2), look: v(-1.4, 1.0, 3.4), hotspots: ["booth"] },
      poster: { scene: "south", eye: v(0.45, 1.6, 2.0), look: v(0.45, 1.6, 3.4), hotspots: ["poster"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 그림자극
      const on = !!f.lampOn;
      paintScreen(s);
      spot.intensity = on ? 4.5 : 0;
      (lampBulb.material as THREE.MeshBasicMaterial).color.set(on ? "#fff2c0" : "#6a6a6a");
      const rot = shadowRot(s);
      cutouts.forEach((p, i) => {
        const want = (-rot[i] * Math.PI) / 2;
        spun[i] = want + Math.round((spun[i] - want) / (Math.PI * 2)) * Math.PI * 2;
        animate(p, { rotation: e(0, 0, spun[i]) });
      });

      // 표 파는 곳
      animate(drawer, { position: v(0, 0.55, f.boothOpen ? BD + 0.32 : BD) });
      scriptPaper.visible = !!f.boothOpen && !f.scriptTaken;
      // 서랍이 나오면 대본도 앞판 위로 비스듬히 올라온다 (눕혀 두면 앞판에 가려 안 보인다)
      animate(scriptPaper, f.boothOpen ? { position: v(0, 0.13, -0.1), rotation: e(1.05, 0, 0.12) } : { position: v(0, -0.055, -0.22), rotation: e(0, 0, 0) });
      drawerGlow.intensity = scriptPaper.visible ? 0.3 : 0;
      (padDigits.material as THREE.MeshBasicMaterial).color.set(f.boothOpen ? "#8affb0" : "#ffffff");

      // 유리장
      animate(glassDoor, { rotation: e(0, f.cabinetOpen ? 1.25 : 0, 0) });
      // 열리면 고리가 왼쪽 다리를 축으로 돌아 나온다
      const turn = f.cabinetOpen ? -1 : 0;
      shackle.rotation.y = turn;
      shackle.position.set(-0.1 + 0.1 * Math.cos(turn), 0.24, -0.1 * Math.sin(turn));
      lockLight.intensity = f.cabinetOpen ? 0.2 : 0.4;
      crankItem.visible = !!f.cabinetOpen && !f.crankTaken;

      // 무대
      const up = !!f.curtainUp;
      curtainTarget = up ? 0.16 : 1;
      if (!synced) curtains.forEach((c) => (c.scale.x = curtainTarget)); // 이어하기: 처음엔 애니메이션 없이
      synced = true;
      handle.visible = up;
      prompter.visible = up; // 막이 닫혀 있을 때는 배우 바퀴 상자도 막 뒤에 있다
      marks.forEach((m) => (m.visible = up));
      footBulbs.forEach((b) => (b.material as THREE.MeshBasicMaterial).color.set(up ? "#ffe9a8" : "#7a6a4a"));
      stageLight.intensity = up ? 3 : 1.2;
      const done = !!f.playDone;
      actors.forEach((a) => {
        a.visible = done;
        animate(a, { position: v(a.position.x, done ? STAGE_H + 0.02 : 3.4, 0.6) });
      });
      animate(door, { rotation: e(0, done ? 1.5 : 0, 0) });
      doorBeyond.visible = done;
      beyondLight.intensity = done ? 3 : 0;
      (wheelFace.material as THREE.MeshStandardMaterial).emissive.set(done ? "#806020" : "#4a4234");
    },
    tick(t) {
      const dt = Math.min(0.2, Math.max(0, t - lastT));
      lastT = t;
      curtains.forEach((c) => (c.scale.x += (curtainTarget - c.scale.x) * (1 - Math.exp(-dt * 3))));
      chandelier.intensity = 9 + Math.sin(t * 7) * 0.15;
      mirrorBulbs.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).color.setHSL(0.13, 1, 0.78 + Math.sin(t * 3 + i) * 0.08)));
      actors.forEach((a, i) => {
        if (a.visible) a.rotation.z = Math.sin(t * 3 + i * 1.3) * 0.12;
      });
    },
  };
}
