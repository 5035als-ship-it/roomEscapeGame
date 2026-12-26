import * as THREE from "three";
import type { View3D } from "../engine/types";
import { halo } from "../engine/atmosphere";
import { nightView } from "../engine/outdoor";
import { bookPile, books, broadleaf, cornice, doorKnob, doorLeaf, drape, flame, hinge, Kit, moulding, orientalRug, picture, pipe, place, pot, PROFILE, rod as stick, rug as makeRug, stoneArch, strip, turned, turnedLeg, wainscot } from "../engine/props";
import { bricks, parquet, printed } from "../engine/surfaces";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, wallPiece } from "../engine/view3d";
import { awardArt, chalkArt, cloverArt, clockFace, COLORS, inviteArt, mansionArt, mapArt, painting, photoArt, SHELF_BOOKS, trainArt } from "./library";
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

/**
 * 색깔 책의 표지. 따뜻한 등불 아래서는 빨강이 주황으로, 보라가 분홍으로 떠 보여서
 * 화면에 비친 색이 새 그림(COLORS)과 같아지도록 미리 진하고 차갑게 맞춘 색이다
 */
const BOOK_COVER: Record<string, string> = { red: "#951317", green: "#087155", purple: "#4d19ac", blue: "#0955d5", yellow: "#d09b15" };

/** 새 그림과 그 아래 난로의 가운데 (서쪽 벽) */
const PAINTING_X = -0.85;

/* ───────────── 재질 ───────────── */

const PAPER = ["#5a9fbd", "#4f94b3", "#d2c48e"];
/** 다마스크 벽지: 물빛 세로 줄 위에 금빛 꽃 모양이 엇갈려 놓인다. 갈색 가구가 도드라지게 밝고 시원한 색 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = PAPER[0];
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = PAPER[1];
    for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 64, 512);
    const flower = (x: number, y: number, k: number) => {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.fillStyle = PAPER[2];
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
      g.fillStyle = PAPER[1];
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

/** 벽판·천장 띠: 밝은 크림색 칠 */
const cream = () => mat("#e4d3b0", { surface: "paint", roughness: 0.55 });
/* 조각마다 색이 다른 것 (Kit 에 색을 주고 하나로 합친다) */
const paintV = () => mat("#ffffff", { surface: "paint", vertexColors: true, roughness: 0.5 });
const clothV = () => mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.95 });
const shinyV = () => mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.22 });
const woodV = () => mat("#ffffff", { surface: "wood", vertexColors: true, roughness: 0.55 });
const glowV = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/* ───────────── 작은 도형 ───────────── */

type V3 = [number, number, number];
const TAU = Math.PI * 2;
const scaled = (m: THREE.Matrix4, k: V3) => m.multiply(new THREE.Matrix4().makeScale(...k));
const blob = (k: Kit, r: number, p: V3, c: string, q: V3 = [1, 1, 1], rot?: V3, seg = 20, base?: THREE.Matrix4) => {
  const m = scaled(place(...p, rot), q);
  return k.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), base ? base.clone().multiply(m) : m, c);
};
const lathe = (k: Kit, pts: [number, number][], c: string | undefined, m: THREE.Matrix4 | null = null, seg = 24) => k.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m, c);
const starShape = (R: number) => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2;
    const q = i % 2 ? R * 0.46 : R;
    sh[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  sh.closePath();
  return sh;
};
const cut = (sh: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: d * 0.3, bevelThickness: d * 0.3, bevelSegments: 1 });
/** 푹신하게 부푼 쿠션 덩어리. p 가 클수록 네모에 가깝다 */
function puff(w: number, h: number, d: number, p = 4, seg = 30) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  const [pos, nrm, uv] = ["position", "normal", "uv"].map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const [a, b, c] = [w / 2, h / 2, d / 2];
  const n = new THREE.Vector3();
  const pow = (x: number, e2: number) => Math.sign(x) * Math.abs(x) ** e2;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = (Math.abs(x) ** p + Math.abs(y) ** p + Math.abs(z) ** p) ** (-1 / p);
    n.set(pow(x * k, p - 1) / a, pow(y * k, p - 1) / b, pow(z * k, p - 1) / c).normalize();
    pos.setXYZ(i, x * k * a, y * k * b, z * k * c);
    nrm.setXYZ(i, n.x, n.y, n.z);
    uv.setXY(i, x * k * a + z * k * c * 0.7, y * k * b + z * k * c * 0.7);
  }
  g.userData.worldUv = true;
  return g;
}
const noPick = <T extends THREE.Object3D>(o: T) => {
  o.traverse((x) => (x.userData.noPick = true));
  return o;
};
/** 벽에 붙은 작은 장식은 그림자를 따로 그리지 않는다 (벽 그늘은 엔진이 구워 준다) */
const flat = <T extends THREE.Object3D>(o: T) => {
  o.traverse((x) => (x.castShadow = false));
  return o;
};
const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0) => {
  o.position.set(x, y, z);
  o.rotation.y = ry;
  return o;
};
/** 2D 그림 조각을 텍스처로 */
const art = (inner: string, vw: number, vh: number, w: number) => svgTexture(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" font-family="sans-serif">${inner}${defs()}</svg>`, w, Math.round((w * vh) / vw));
/** 벽에 거는 그림. 폭 w (높이는 그림 비율대로) */
function hung(id: string, inner: string, vw: number, vh: number, w: number, frame: THREE.Material, profile = PROFILE.plain, k = 1) {
  const g = hotspot(new THREE.Group(), id);
  g.add(flat(picture(w, (w * vh) / vw, mat("#ffffff", { map: art(inner, vw, vh, 512), roughness: 0.6 }), frame, profile, k)));
  return g;
}

const blobMesh = (r: number, p: V3, m: THREE.Material) => {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
  b.position.set(...p);
  return b;
};

/* ───────────── 새 가구 ───────────── */

/** 난로. 바닥 가운데가 원점, 벽이 z 0 */
function makeFireplace() {
  const g = hotspot(new THREE.Group(), "fireplace");
  const FW = 1.46, FH = 0.9, FD = 0.34, OW = 0.36, OH = 0.3;
  const sh = new THREE.Shape();
  sh.moveTo(-FW / 2, 0);
  sh.lineTo(-OW, 0);
  sh.lineTo(-OW, OH);
  sh.absarc(0, OH, OW, Math.PI, 0, true);
  sh.lineTo(OW, 0);
  sh.lineTo(FW / 2, 0);
  sh.lineTo(FW / 2, FH);
  sh.lineTo(-FW / 2, FH);
  sh.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: FD, bevelEnabled: false, curveSegments: 18 }), bricks({ tones: ["#b5543c", "#a84a34", "#c26045", "#9e4430"], gap: "#d9bf9c", brick: [0.17, 0.066], rough: 0.3, joint: 0.008 }));
  body.castShadow = body.receiveShadow = true;
  const inside = new Kit();
  inside.box(OW * 2 + 0.04, OH + OW + 0.04, 0.02, 0, (OH + OW) / 2, 0.066, "#5a2c18").box(OW * 2, 0.02, FD, 0, 0.01, FD / 2, "#4a2414");
  const arch = stoneArch(OW, OH, 0.075, 0.05, "#e6d5b4", 9);
  arch.position.z = FD + 0.012;
  const mantel = new Kit();
  for (const k of [-1, 1]) {
    mantel.box(0.15, 0.86, FD + 0.06, k * 0.7, 0.45, (FD + 0.06) / 2).box(0.19, 0.1, FD + 0.1, k * 0.7, 0.05, (FD + 0.1) / 2).box(0.19, 0.05, FD + 0.1, k * 0.7, 0.87, (FD + 0.1) / 2);
    mantel.box(0.026, 0.6, 0.012, k * 0.7 - 0.034, 0.46, FD + 0.062).box(0.026, 0.6, 0.012, k * 0.7 + 0.034, 0.46, FD + 0.062);
  }
  mantel.box(FW + 0.2, 0.04, FD + 0.13, 0, 0.912, (FD + 0.13) / 2).box(FW + 0.34, 0.05, FD + 0.2, 0, 0.955, (FD + 0.2) / 2);
  const hearth = box(FW + 0.24, 0.035, 0.32, mat("#d8c6a6", { surface: "stone", roughness: 0.8 }), 0, 0.0175, FD + 0.16);
  const logs = new Kit();
  ([[-0.24, 0.075, 0.25, 0.24, 0.085, 0.22, 0.047], [-0.22, 0.075, 0.13, 0.2, 0.07, 0.15, 0.045], [-0.13, 0.15, 0.2, 0.17, 0.16, 0.18, 0.04]] as number[][]).forEach(([a, b, c, d, f2, h, r]) => {
    logs.add(stick([a, b, c], [d, f2, h], r, r * 0.92, 14), null, "#7a4a2a");
    for (const p of [[a, b, c], [d, f2, h]] as V3[]) blob(logs, r * 0.94, p, "#dca870", [0.14, 1, 1], undefined, 12);
  });
  // 불꽃 세 겹
  const fires = ([
    ["#ff7a2a", 1, 0.17, [[-0.19, 0.6], [-0.07, 0.92], [0.07, 1.05], [0.19, 0.7]]],
    ["#ffb23a", 0.74, 0.2, [[-0.13, 0.8], [0, 1.05], [0.13, 0.9]]],
    ["#fff0a8", 0.46, 0.225, [[-0.06, 1], [0.07, 1.15]]],
  ] as [string, number, number, [number, number][]][]).map(([c, k, z, tongues]) => {
    const m = new Kit();
    for (const [x, h] of tongues) lathe(m, [[0, 0], [0.07, 0.012], [0.094, 0.066], [0.08, 0.14], [0.047, 0.22], [0.018, 0.285], [0, 0.31]], c, scaled(place(x, 0, 0, [0, 0, -x * 0.5]), [k, k * h * 1.2, k * 0.6]), 18);
    const f = noPick(m.mesh(glowV()));
    f.castShadow = f.receiveShadow = false;
    f.position.set(0, 0.12, z);
    g.add(f);
    return f;
  });
  const shine = halo("#ff9a3a", 1.35, 0.5);
  shine.position.set(0, 0.3, 0.3);
  const light = new THREE.PointLight("#ff9a4c", 2.4, 3.6, 1.5);
  light.position.set(0, 0.5, 0.62);
  const holders = new Kit();
  const candles = [-0.7, 0.7].map((x) => {
    lathe(holders, [[0, 0], [0.046, 0], [0.048, 0.01], [0.018, 0.022], [0.016, 0.036], [0.03, 0.046], [0, 0.048]], "#dda83e", place(x, 0.98, 0.3), 20);
    holders.add(new THREE.CylinderGeometry(0.019, 0.02, 0.1, 16), place(x, 1.076, 0.3), "#fff6e2");
    const f = flame(0.85);
    f.position.set(x, 1.128, 0.3);
    g.add(f);
    return f;
  });
  const wax = holders.mesh(shinyV());
  wax.castShadow = false;
  const top = mantel.mesh(mat("#7d4f2b", { surface: "wood", roughness: 0.48 }));
  g.add(body, inside.mesh(paintV()), arch, top, hearth, logs.mesh(woodV()), shine, light, wax, hitBox(FW + 0.3, 0.96, 0.5, 0, 0.48, 0.27));
  const tick = (t: number) => {
    fires.forEach((f, i) => {
      const k = Math.sin(t * (6.1 + i * 1.7) + i * 2) * 0.6 + Math.sin(t * (11.3 + i * 2.3)) * 0.4;
      f.scale.set(1 - k * 0.03, 1 + k * 0.09, 1);
      f.position.x = Math.sin(t * (3.1 + i)) * 0.006;
    });
    light.intensity = 2.4 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 12.1) * 0.13;
    candles.forEach((f) => f.userData.tick(t));
  };
  return { g, solids: [top, hearth], tick };
}

/** 방석에 몸을 말고 자는 고양이. 바닥 가운데가 원점, 얼굴이 +z 를 본다 */
function makeCat() {
  const g = hotspot(new THREE.Group(), "cat");
  const bed = new Kit();
  bed.add(puff(0.74, 0.13, 0.6, 2.6, 32), place(0, 0.07, 0), "#7fb0ae");
  const F = "#e08a38", DARK = "#a9591c", WHITE = "#fff4e2";
  const k = new Kit();
  // 몸: 어깨(왼쪽)에서 등을 돌아 엉덩이(오른쪽 앞)까지 동그랗게
  const at = (u: number) => {
    const a = Math.PI * (1.02 + 1.2 * u);
    const r = 0.082 + 0.028 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12));
    return { p: new THREE.Vector3(Math.cos(a) * 0.145, r * 0.86, Math.sin(a) * 0.105), r, a };
  };
  for (let i = 0; i <= 11; i++) {
    const { p, r } = at(i / 11);
    blob(k, r, p.toArray() as V3, F, [1, 0.96, 1], undefined, 22);
  }
  blob(k, 0.1, [0.01, 0.075, 0.01], F, [1.1, 0.8, 0.9]);
  // 등의 줄무늬
  for (const u of [0.3, 0.42, 0.54, 0.66, 0.78]) {
    const { p, r, a } = at(u);
    const along = new THREE.Vector3(-Math.sin(a) * 0.145, 0, Math.cos(a) * 0.105).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(along).normalize();
    const m = new THREE.Matrix4().makeBasis(side, new THREE.Vector3(0, 1, 0), along).setPosition(p.x, p.y, p.z).multiply(place(0, 0, 0, [0, 0, Math.PI * 0.14]));
    k.add(new THREE.TorusGeometry(r * 0.965, 0.0085, 6, 18, Math.PI * 0.72), m, DARK);
  }
  // 앞을 감싼 꼬리와 앞발
  k.add(pipe([[0.15, 0.05, 0.06], [0.13, 0.036, 0.15], [0.05, 0.034, 0.2], [-0.04, 0.034, 0.2]], 0.028, 26, 12), null, F);
  blob(k, 0.0285, [-0.045, 0.034, 0.2], WHITE, [1.5, 1, 1]);
  for (const x of [-0.13, -0.075]) blob(k, 0.028, [x, 0.028, 0.165], WHITE, [0.95, 0.8, 1.3]);
  // 머리
  const head = place(-0.13, 0.108, 0.112, [0.1, -0.1, 0.1]);
  const on = (r: number, p: V3, c: string, q: V3 = [1, 1, 1], rot?: V3, seg = 16) => blob(k, r, p, c, q, rot, seg, head);
  on(0.082, [0, 0, 0], F, [1.12, 0.93, 0.95], undefined, 26);
  for (const x of [-1, 1]) {
    k.add(new THREE.ConeGeometry(0.034, 0.062, 4), head.clone().multiply(scaled(place(x * 0.058, 0.082, -0.006, [0, Math.PI / 4, -x * 0.32]), [1, 1, 0.7])), F);
    k.add(new THREE.ConeGeometry(0.02, 0.042, 4), head.clone().multiply(scaled(place(x * 0.057, 0.078, 0.009, [0, Math.PI / 4, -x * 0.32]), [1, 1, 0.5])), "#f6b8a2");
    on(0.027, [x * 0.019, -0.026, 0.066], WHITE, [1.1, 0.85, 0.8]);
    k.add(pipe([[x * 0.052, 0.01, 0.0665], [x * 0.036, 0, 0.0765], [x * 0.02, 0.01, 0.0775]], 0.0042, 14, 6), head, "#4a2410");
    on(0.013, [x * 0.056, -0.018, 0.061], "#f4a98e", [1, 0.7, 0.4]);
    for (const y of [-0.022, -0.034]) k.add(stick([x * 0.03, y, 0.083], [x * 0.105, y + (y + 0.026) * 1.4, 0.066], 0.0011, 0.0008, 4), head, "#fffaf0");
    k.add(stick([x * 0.024, 0.071, 0.03], [x * 0.02, 0.05, 0.063], 0.0048, 0.004, 6), head, DARK);
  }
  k.add(stick([0, 0.074, 0.03], [0, 0.048, 0.066], 0.005, 0.004, 6), head, DARK);
  on(0.0095, [0, -0.012, 0.0865], "#e0665a", [1.3, 0.85, 0.8]);
  const cat = k.mesh(clothV());
  cat.position.y = 0.105;
  const pillow = bed.mesh(clothV());
  g.add(pillow, cat, hitBox(0.76, 0.34, 0.62, 0, 0.17, 0.02));
  return { g, cat, pillow };
}

/** 장작 바구니 */
function makeLogs() {
  const g = hotspot(new THREE.Group(), "logs");
  const basket = turned([[0, 0.012], [0.2, 0.012], [0.21, 0], [0.225, 0.012], [0.255, 0.23], [0.272, 0.236], [0.276, 0.256], [0.266, 0.272], [0.246, 0.268], [0.236, 0.24], [0.21, 0.05], [0, 0.04]], mat("#c99a5c", { surface: "rope", roughness: 0.95, bump: 1.6 }), 36);
  const bark = new Kit();
  const ends = new Kit();
  for (const [x, y, r, tilt] of [[-0.125, 0.27, 0.066, 0.05], [0.02, 0.262, 0.07, -0.02], [0.15, 0.28, 0.058, -0.06], [-0.055, 0.385, 0.06, 0.03], [0.08, 0.392, 0.064, -0.03]]) {
    const m = place(x, y, 0.02, [Math.PI / 2, 0, tilt]);
    bark.add(new THREE.CylinderGeometry(r, r, 0.42, 18, 1, true), m);
    for (const e2 of [0.21, -0.21]) {
      const q = m.clone().multiply(place(0, e2, 0, [e2 > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0]));
      ends.add(new THREE.CircleGeometry(r, 20), q, "#ecc48c");
      for (const [a, b] of [[0.44, 0.53], [0.74, 0.8]]) ends.add(new THREE.RingGeometry(r * a, r * b, 20), q.clone().multiply(place(0, 0, 0.0012)), "#b07c44");
    }
  }
  g.add(basket, bark.mesh(mat("#6b4326", { surface: "wood", roughness: 0.85 })), ends.mesh(woodV()), hitBox(0.6, 0.5, 0.56, 0, 0.25, 0));
  return g;
}

/** 책을 쌓아 둔 발판. 오를수록 뒤로 물러난다 */
function makeSteps() {
  const g = hotspot(new THREE.Group(), "steps");
  const k = new Kit();
  const oak = "#8a5a31";
  for (const s of [-1, 1]) {
    k.box(0.045, 0.8, 0.07, s * 0.235, 0.36, 0.1, undefined, [-0.42, 0, s * 0.05]);
    k.box(0.036, 0.74, 0.05, s * 0.205, 0.35, -0.2, undefined, [0.3, 0, s * 0.04]);
  }
  const treads = [[0.235, 0.19, 0.5], [0.47, 0.09, 0.47], [0.7, -0.03, 0.46]];
  for (const [y, z, w] of treads) k.box(w, 0.03, 0.24, 0, y, z);
  k.box(0.4, 0.03, 0.025, 0, 0.3, -0.255);
  g.add(k.mesh(mat(oak, { surface: "wood", roughness: 0.5 })));
  const p1 = put(bookPile(2, 4), 0.03, 0.716, -0.02, 0.12);
  const p2 = put(bookPile(2, 11), -0.06, 0.486, 0.11, -0.2);
  const p3 = put(bookPile(3, 7), 0.05, 0.251, 0.22, 0.25);
  g.add(p1, p2, p3);
  // 맨 위에 펼쳐진 책. 틀린 답에 빨간 가위표
  const open = new Kit();
  open.box(0.34, 0.012, 0.22, 0, 0, 0, "#8a3a34");
  for (const s of [-1, 1]) {
    open.box(0.158, 0.022, 0.2, s * 0.08, 0.018, 0, "#fff8e6", [0, 0, s * 0.1]);
    for (let i = 0; i < 4; i++) open.box(0.1, 0.002, 0.006, s * 0.082, 0.0305, -0.06 + i * 0.034, "#b9a888", [0, 0, s * 0.1]);
  }
  for (const r of [-0.8, 0.8]) open.box(0.11, 0.003, 0.012, 0.085, 0.033, -0.005, "#d8403a", [0, r, 0.1]);
  const book = open.mesh(paintV());
  book.position.set(0.02, 0.812, 0.0);
  book.rotation.set(0.36, -0.1, 0);
  g.add(book, hitBox(0.56, 0.95, 0.6, 0, 0.47, 0));
  return g;
}

/** 키다리 등 */
function makeTallLamp() {
  const g = hotspot(new THREE.Group(), "floorLamp");
  const pole = turned([[0, 0], [0.15, 0], [0.155, 0.014], [0.13, 0.03], [0.05, 0.05], [0.024, 0.08], [0.016, 0.12], [0.014, 0.76], [0.028, 0.79], [0.014, 0.82], [0.013, 1.5], [0, 1.5]], brass(), 24);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.215, 0.27, 36, 1, true), mat("#f3d08a", { emissive: "#e2a24a", emissiveIntensity: 0.62, side: THREE.DoubleSide, surface: "cloth" }));
  shade.position.y = 1.56;
  const trim = new Kit();
  for (const [y, r] of [[1.425, 0.216], [1.695, 0.116]]) trim.add(new THREE.TorusGeometry(r, 0.006, 8, 40), place(0, y, 0, [Math.PI / 2, 0, 0]));
  trim.add(stick([0.09, 1.44, 0.06], [0.09, 1.3, 0.06], 0.002, 0.002, 5)).add(new THREE.SphereGeometry(0.013, 12, 8), place(0.09, 1.295, 0.06));
  const shine = halo("#ffcf80", 1.25, 0.36);
  shine.position.y = 1.52;
  g.add(pole, shade, trim.mesh(brass()), shine, hitBox(0.44, 1.75, 0.44, 0, 0.88, 0));
  return { g, pole };
}

/** 저택을 닮은 인형의 집과 받침 탁자 */
function makeDollhouse() {
  const g = hotspot(new THREE.Group(), "dollhouse");
  const TY = 0.5;
  const table = box(0.82, 0.035, 0.5, mat("#8a5a31", { surface: "wood", roughness: 0.48 }), 0, TY - 0.0175, 0);
  g.add(table);
  const legs = new Kit();
  for (const x of [-0.35, 0.35]) for (const z of [-0.19, 0.19]) lathe(legs, [[0.018, 0], [0.026, 0.03], [0.018, 0.06], [0.03, 0.2], [0.032, 0.32], [0.02, 0.37], [0.03, 0.4], [0.03, TY - 0.03]], undefined, place(x, 0, z), 14);
  legs.box(0.72, 0.07, 0.4, 0, TY - 0.065, 0);
  g.add(legs.mesh(mat("#74481f", { surface: "wood", roughness: 0.5 })));
  const k = new Kit();
  const lit = new Kit();
  const WALL = "#a58cc0", TRIM = "#f4e7ce", ROOF = "#a94a66", DARK = "#5a4070";
  const Z = 0.15; // 앞벽
  k.box(0.66, 0.02, 0.42, 0, TY + 0.01, 0.01, TRIM).box(0.56, 0.27, 0.3, 0, TY + 0.155, 0, WALL);
  const roof = (w0: number, w1: number, h: number, d: number, y: number, c: string) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w0 / 2, 0);
    sh.lineTo(w0 / 2, 0);
    sh.lineTo(w1 / 2, h);
    sh.lineTo(-w1 / 2, h);
    sh.closePath();
    k.add(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), place(0, y, -d / 2), c);
  };
  roof(0.66, 0.38, 0.13, 0.36, TY + 0.29, ROOF);
  for (const [y, h] of [[0.032, 0], [0.064, 0.33], [0.096, 0.66]]) k.box(0.6 - h * 0.2, 0.004, 0.375, 0, TY + 0.29 + y, 0, "#8d3a55");
  k.box(0.18, 0.46, 0.2, 0, TY + 0.25, 0.07, "#b7a0d0").add(new THREE.ConeGeometry(0.165, 0.17, 4), place(0, TY + 0.565, 0.07, [0, Math.PI / 4, 0]), "#b85470");
  blob(k, 0.014, [0, TY + 0.66, 0.07], "#e6b84a");
  const window = (x: number, y: number, z: number, w: number, h: number) => {
    k.box(w + 0.018, h + 0.018, 0.012, x, TY + y, z, TRIM);
    lit.box(w, h, 0.006, x, TY + y, z + 0.005, "#ffdf80");
    k.box(0.005, h, 0.006, x, TY + y, z + 0.008, DARK).box(w, 0.005, 0.006, x, TY + y, z + 0.008, DARK);
  };
  for (const x of [-0.19, 0.19]) for (const y of [0.088, 0.21]) window(x, y, Z, 0.06, 0.07);
  window(0, 0.42, 0.17, 0.06, 0.07);
  // 두 꼬마가 앉은 창가
  k.box(0.158, 0.118, 0.012, 0, TY + 0.235, 0.17, TRIM);
  lit.box(0.14, 0.1, 0.006, 0, TY + 0.235, 0.175, "#ffe9a0");
  k.box(0.18, 0.012, 0.05, 0, TY + 0.176, 0.195, TRIM);
  for (const [x, c, girl] of [[-0.035, "#f0b63a", false], [0.035, "#3f62b4", true]] as [number, string, boolean][]) {
    k.add(new THREE.ConeGeometry(0.025, 0.05, 14), place(x, TY + 0.204, 0.198), c);
    blob(k, 0.021, [x, TY + 0.243, 0.196], "#4a2f20", undefined, undefined, 14);
    blob(k, 0.019, [x, TY + 0.24, 0.201], "#ffdcb8", undefined, undefined, 14);
    if (girl) for (const q of [-1, 1]) blob(k, 0.009, [x + q * 0.024, TY + 0.245, 0.196], "#4a2f20", undefined, undefined, 10);
    for (const q of [-1, 1]) blob(k, 0.0028, [x + q * 0.007, TY + 0.242, 0.2195], "#2a1a10", undefined, undefined, 8);
  }
  // 문과 계단
  k.box(0.09, 0.13, 0.012, 0, TY + 0.085, 0.17, TRIM).box(0.07, 0.115, 0.012, 0, TY + 0.078, 0.173, "#8a5230");
  blob(k, 0.005, [0.022, TY + 0.075, 0.181], "#f0c040", undefined, undefined, 8);
  k.box(0.13, 0.014, 0.035, 0, TY + 0.027, 0.195, "#e6d6b8");
  for (const x of [-0.26, 0.26]) k.add(new THREE.ConeGeometry(0.034, 0.1, 12), place(x, TY + 0.075, 0.185), "#4f8f48").add(new THREE.CylinderGeometry(0.02, 0.016, 0.02, 12), place(x, TY + 0.03, 0.185), "#b0603a");
  const glow = noPick(lit.mesh(glowV()));
  glow.castShadow = glow.receiveShadow = false;
  g.add(k.mesh(paintV()), glow, hitBox(0.84, 1.2, 0.52, 0, 0.6, 0));
  return { g, table };
}

/** 아이 키만 한 칠판 */
function makeChalkboard() {
  const g = hotspot(new THREE.Group(), "chalkboard");
  const W = 0.74, H = (W * 100) / 140;
  const oak = mat("#a06c3a", { surface: "wood", roughness: 0.5 });
  const lean = new THREE.Group();
  lean.rotation.x = -0.14;
  const k = new Kit();
  for (const s of [-1, 1]) k.box(0.042, 1.22, 0.03, s * 0.25, 0.6, -0.022, undefined, [0, 0, s * 0.1]);
  k.box(0.84, 0.022, 0.085, 0, 0.545, 0.03).box(0.84, 0.03, 0.012, 0, 0.556, 0.072).box(0.4, 0.04, 0.026, 0, 0.26, -0.02);
  const legs = k.mesh(oak);
  const board = picture(W, H, mat("#ffffff", { map: art(chalkArt(), 140, 100, 768), roughness: 0.85 }), oak, PROFILE.plain, 0.8);
  board.position.set(0, 0.62 + H / 2, 0);
  const chalk = new Kit();
  ([[-0.26, 0.09, "#fffdf6"], [-0.13, 0.06, "#fffdf6"], [0.0, 0.07, "#ffe07a"]] as [number, number, string][]).forEach(([x, l, c], i) => chalk.add(new THREE.CylinderGeometry(0.008, 0.008, l, 10), place(x, 0.565, 0.045, [0, 0.2 * (i - 1), Math.PI / 2]), c));
  chalk.box(0.12, 0.02, 0.045, 0.24, 0.576, 0.035, "#8a5a34").box(0.12, 0.018, 0.045, 0.24, 0.5605, 0.035, "#e6dcc8");
  lean.add(legs, board, chalk.mesh(paintV()));
  const back = box(0.036, 1.16, 0.028, oak, 0, 0.55, -0.24);
  back.rotation.x = 0.16;
  g.add(lean, back, hitBox(0.86, 1.2, 0.3, 0, 0.62, -0.03));
  return g;
}

/** 푹신한 의자. 바닥 가운데가 원점, 앞이 +z */
function makeArmchair() {
  const g = hotspot(new THREE.Group(), "armchair");
  const RED = "#c4564c", LIGHT = "#d56a5e", DEEP = "#a13f38";
  const k = new Kit();
  k.add(puff(0.8, 0.25, 0.7, 7), place(0, 0.25, 0), RED);
  k.add(puff(0.52, 0.17, 0.6, 4.5), place(0, 0.43, 0.06), LIGHT);
  k.add(puff(0.72, 0.86, 0.2, 5, 36), place(0, 0.74, -0.25, [-0.14, 0, 0]), RED);
  k.add(puff(0.54, 0.66, 0.12, 4), place(0, 0.75, -0.165, [-0.14, 0, 0]), LIGHT);
  for (const s of [-1, 1]) {
    k.add(puff(0.17, 0.36, 0.68, 5), place(s * 0.365, 0.42, 0.01), RED);
    k.add(new THREE.CylinderGeometry(0.098, 0.098, 0.6, 24), scaled(place(s * 0.37, 0.585, 0.03, [Math.PI / 2, 0, 0]), [1, 1, 0.86]), RED);
    blob(k, 0.098, [s * 0.37, 0.585, 0.33], LIGHT, [1, 0.86, 0.22], undefined, 22);
    blob(k, 0.026, [s * 0.37, 0.585, 0.352], DEEP, [1, 1, 0.4], undefined, 12);
    k.add(puff(0.12, 0.5, 0.26, 4), place(s * 0.335, 0.86, -0.17, [-0.1, 0, 0]), RED);
  }
  for (const [x, y] of [[-0.13, 0.92], [0.13, 0.92], [0, 0.82], [-0.13, 0.72], [0.13, 0.72]]) blob(k, 0.018, [x, y, -0.118 - (y - 0.75) * 0.14], DEEP, [1, 1, 0.5], undefined, 12);
  const velvet = k.mesh(mat("#ffffff", { surface: "velvet", vertexColors: true, roughness: 0.92 }));
  const feet = new Kit();
  for (const x of [-0.31, 0.31]) for (const z of [-0.26, 0.28]) lathe(feet, [[0.018, 0], [0.03, 0.03], [0.034, 0.08], [0.036, 0.15]], undefined, place(x, 0, z), 14);
  const cushion = new Kit();
  cushion.add(puff(0.34, 0.32, 0.13, 3), place(0.09, 0.63, 0.0, [-0.36, -0.18, -0.16]), "#efc25a");
  const front = place(0.09, 0.63, 0.0, [-0.36, -0.18, -0.16]);
  for (const x of [-0.085, 0, 0.085]) cushion.add(puff(0.028, 0.29 - Math.abs(x) * 0.35, 0.02, 3), front.clone().multiply(place(x, 0, 0.0575 - Math.abs(x) * 0.055)), "#fff6dc");
  g.add(velvet, feet.mesh(darkWood()), cushion.mesh(clothV()), hitBox(0.9, 1.15, 0.8, 0, 0.58, 0));
  return g;
}

/** 찻잔과 초대장이 놓인 둥근 탁자 */
function makeTeaTable() {
  const TY = 0.6;
  const tea = hotspot(new THREE.Group(), "tea");
  const table = turned([[0, 0.05], [0.03, 0.06], [0.036, 0.12], [0.022, 0.2], [0.034, 0.34], [0.024, 0.46], [0.05, 0.54], [0.12, 0.566], [0.25, 0.572], [0.262, 0.58], [0.262, 0.592], [0.252, TY], [0, TY]], mat("#8a5a31", { surface: "wood", roughness: 0.42 }), 40);
  const feet = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    const q = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    feet.add(pipe([q(0.01, 0.15), q(0.08, 0.13), q(0.14, 0.06), q(0.2, 0.02)], 0.018, 18, 10));
  }
  const cup = new Kit();
  const m = place(-0.1, TY, 0.07);
  lathe(cup, [[0, 0.004], [0.05, 0.004], [0.052, 0], [0.056, 0.004], [0.088, 0.018], [0.09, 0.022], [0.056, 0.012], [0, 0.012]], "#fffdf8", m, 32);
  lathe(cup, [[0, 0.012], [0.026, 0.012], [0.028, 0.02], [0.042, 0.04], [0.05, 0.068], [0.053, 0.086], [0.05, 0.086], [0.046, 0.066], [0.03, 0.03], [0, 0.028]], "#fffdf8", m, 32);
  lathe(cup, [[0.0465, 0.052], [0.0515, 0.066], [0.0505, 0.068]], "#d86a5e", m, 32);
  lathe(cup, [[0.0835, 0.0168], [0.0885, 0.0202], [0.086, 0.021]], "#d86a5e", m, 32);
  cup.add(new THREE.CircleGeometry(0.0485, 28), m.clone().multiply(place(0, 0.076, 0, [-Math.PI / 2, 0, 0])), "#a8622c");
  cup.add(new THREE.TorusGeometry(0.022, 0.0055, 8, 20), m.clone().multiply(place(-0.063, 0.052, 0)), "#fffdf8");
  const china = cup.mesh(shinyV());
  const steam = [0, 1, 2].map(() => {
    const q = halo("#ffffff", 0.1, 0.55);
    q.material.blending = THREE.NormalBlending; // 밝은 벽 앞이라 빛이 아니라 하얀 김으로
    tea.add(q);
    return q;
  });
  tea.add(table, feet.mesh(darkWood()), china, hitBox(0.22, 0.24, 0.22, -0.1, TY + 0.1, 0.07), hitBox(0.5, 0.56, 0.5, 0, 0.28, 0));
  const invite = hotspot(new THREE.Group(), "invite");
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.15), mat("#ffffff", { map: art(inviteArt(), 240, 150, 512), roughness: 0.8, transparent: true, alphaTest: 0.4 }));
  const stand = box(0.15, 0.02, 0.09, wood(), 0, 0.01, -0.035);
  const rest = box(0.13, 0.11, 0.012, wood(), 0, 0.06, -0.045);
  rest.rotation.x = paper.rotation.x = -0.36;
  paper.position.set(0, 0.086, -0.018);
  invite.add(paper, stand, rest, hitBox(0.27, 0.2, 0.14, 0, 0.09, -0.02));
  put(invite, 0.09, TY, -0.02, -0.12);
  const g = new THREE.Group();
  g.add(tea, invite);
  const tick = (t: number) =>
    steam.forEach((q, i) => {
      const u = (t * 0.26 + i / 3) % 1;
      q.position.set(-0.1 + Math.sin(t * 1.3 + i * 2) * 0.01, TY + 0.1 + u * 0.22, 0.07);
      q.scale.setScalar(0.12 + u * 0.16);
      q.material.opacity = 0.7 * (1 - u) * Math.min(1, u * 5);
    });
  return { g, table, tick };
}

/** 우산꽂이: 어른 우산 하나, 아이 우산 둘 */
function makeUmbrellas() {
  const g = hotspot(new THREE.Group(), "umbrella");
  g.add(turned([[0, 0.012], [0.14, 0.012], [0.15, 0], [0.16, 0.012], [0.178, 0.36], [0.192, 0.366], [0.196, 0.386], [0.188, 0.4], [0.17, 0.396], [0.162, 0.37], [0.145, 0.05], [0, 0.04]], mat("#d9b078", { surface: "rope", roughness: 0.95, bump: 1.6 }), 32));
  const cloth = new Kit();
  const cane = new Kit();
  const deco = new Kit();
  ([["#4d5d6e", 0, -0.05, 0.02, 1.32], ["#eeb23a", -0.07, 0.04, 0.13, 0.98], ["#3f62b4", 0.07, 0.04, -0.13, 0.98]] as [string, number, number, number, number][]).forEach(([c, x, z, tilt, k], i) => {
    const m = place(x, 0.05, z, [0.04, 0, tilt], k);
    lathe(cloth, [[0.012, 0], [0.03, 0.06], [0.044, 0.3], [0.05, 0.44], [0.03, 0.55], [0.014, 0.6]], c, m, 9);
    cane.add(pipe([[0, 0.56, 0], [0, 0.7, 0], [0.012, 0.752, 0], [0.042, 0.772, 0], [0.073, 0.75, 0], [0.076, 0.71, 0]], 0.0115, 24, 10), m);
    if (i === 1) deco.add(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 24), m.clone().multiply(place(0, 0.44, 0.052, [Math.PI / 2, 0, 0])), "#fff6c8");
    if (i === 2) deco.add(cut(starShape(0.032), 0.006), m.clone().multiply(place(0, 0.44, 0.048)), "#ffe79a");
  });
  g.add(cloth.mesh(clothV()), cane.mesh(wood()), deco.mesh(paintV()), hitBox(0.42, 1.0, 0.42, 0, 0.5, 0));
  return g;
}

/** 문 옆 벽등 */
function makeWallLight() {
  const g = hotspot(new THREE.Group(), "wallLight");
  const k = new Kit();
  k.add(puff(0.1, 0.2, 0.03, 2.4, 18), place(0, -0.04, 0.012));
  k.add(pipe([[0, -0.08, 0.02], [0, -0.1, 0.07], [0, -0.06, 0.12], [0, 0, 0.125]], 0.011, 20, 10));
  lathe(k, [[0, 0], [0.036, 0.004], [0.05, 0.02], [0.046, 0.03], [0, 0.03]], undefined, place(0, -0.004, 0.125), 24);
  const metal = k.mesh(brass());
  const globe = turned([[0.034, 0.02], [0.06, 0.05], [0.074, 0.1], [0.066, 0.16], [0.05, 0.2], [0.054, 0.208]], mat("#fff0c4", { emissive: "#ffcf78", emissiveIntensity: 0.85, side: THREE.DoubleSide, roughness: 0.4 }), 28);
  globe.position.z = 0.125;
  const shine = halo("#ffcf80", 0.95, 0.42);
  shine.position.set(0, 0.11, 0.16);
  g.add(flat(metal), flat(globe), shine, hitBox(0.22, 0.44, 0.24, 0, 0.03, 0.1));
  return g;
}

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
  scene.background = new THREE.Color("#16262a");
  scene.fog = new THREE.Fog("#16262a", 7, 16);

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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), parquet({ tones: ["#7c4f2b", "#6e4526", "#885932", "#623d20"], width: 0.09, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#cfc3a8", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 걸레받이·천장 몰딩
  for (const name of Object.keys(WALLS) as (keyof typeof WALLS)[]) {
    const g = wallGroup(name);
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.17), cream()));
    if (name === "south") {
      // 문 양옆만
      for (const s of [-1, 1]) {
        const w = wainscot(HALF - 0.72, 0.92, 4, cream());
        w.position.x = s * (HALF + 0.72) * 0.5;
        g.add(w);
      }
    } else if (name !== "north") g.add(wainscot(HALF * 2, 0.92, 9, cream()));
    else for (const s of [-1, 1]) g.add(put(wainscot(HALF - 1.49, 0.92, 3, cream()), s * (HALF + 1.49) * 0.5, 0, 0)); // 책장 양옆만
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
    const cover = mat(BOOK_COVER[c] ?? COLORS[c].fill, { surface: "paint", roughness: 0.45 });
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
  // 열리면 안쪽에서 번지는 작은 불빛
  const compLight = halo("#ffe6a0", 0.8, 0.7);
  compLight.position.set(0, 0.16, 0.24);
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

  // 책장 오른쪽: 지도, 책 발판, 키다리 등
  const oakFrame = () => mat("#8f5c30", { surface: "wood", roughness: 0.45 });
  north.add(put(hung("map", mapArt(), 200, 132, 0.94, oakFrame()), 2.42, 2.17, 0));
  const steps = put(makeSteps(), 1.94, 0, 0.56, -0.32);
  const tall = makeTallLamp();
  put(tall.g, 2.56, 0, 0.38);
  north.add(steps, tall.g);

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

  // 책상 양옆: 인형의 집과 기차 그림, 칠판과 네잎클로버
  const dolls = makeDollhouse();
  put(dolls.g, -2.16, 0, 0.36, 0.22);
  const chalkboard = put(makeChalkboard(), 2.2, 0, 0.5, -0.3);
  east.add(dolls.g, chalkboard);
  east.add(put(hung("trainPic", trainArt(), 160, 120, 0.72, oakFrame()), -2.12, 2.02, 0));
  east.add(put(hung("cloverPic", cloverArt(), 100, 124, 0.38, mat("#c99a45", { metalness: 0.72, roughness: 0.36 }), PROFILE.gilt, 0.6), 2.3, 1.98, 0));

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

  // 문 오른쪽: 차를 마시다 잠든 의자. 문 양옆 벽등, 왼쪽 구석의 거울과 우산꽂이
  const teaTable = makeTeaTable();
  put(teaTable.g, 1.22, 0, 0.62);
  const armchair = put(makeArmchair(), 2.02, 0, 0.7, -0.42);
  const umbrella = put(makeUmbrellas(), -2.48, 0, 0.44);
  south.add(teaTable.g, armchair, umbrella, put(makeWallLight(), -1.02, 1.84, 0), put(makeWallLight(), 1.02, 1.84, 0));
  south.add(put(hung("mansionPic", mansionArt(), 160, 112, 0.88, mat("#c99a45", { metalness: 0.72, roughness: 0.36 }), PROFILE.gilt, 0.8), 2.14, 2.06, 0));
  const mirror = hotspot(new THREE.Group(), "mirror");
  const oval = (o: THREE.Object3D) => (o.scale.set(0.74, 1, 1), o);
  const mirrorRim = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.03, 14, 56), brass());
  const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.25, 48), mat("#e9f6f6", { metalness: 0.92, roughness: 0.08, surface: false }));
  mirrorRim.position.z = 0.02;
  mirrorGlass.position.z = 0.014;
  mirror.add(oval(mirrorRim), oval(mirrorGlass), blobMesh(0.032, [0, 0.29, 0.022], brass()));
  south.add(put(mirror, -2.72, 1.84, 0));

  /* ── 서쪽: 그림과 시계 ── */
  const west = wallGroup("west");
  west.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
  scene.add(west);

  const paintingSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 304 214">${painting(12, 12, 280, 190)}${defs()}</svg>`;
  const paintingG = hotspot(new THREE.Group(), "painting");
  const gilt = mat("#c99a45", { metalness: 0.72, roughness: 0.36 });
  // 살짝 눌러 칠해 따뜻한 빛에도 새 색이 뜨지 않게
  paintingG.add(picture(1.72, 1.21, mat("#bcc4dc", { map: svgTexture(paintingSvg, 1024, 720), roughness: 0.55 }), gilt));
  paintingG.position.set(PAINTING_X, 1.88, 0);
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

  // 그림 아래 난로, 선반 위 사진, 방석의 고양이, 장작과 상장
  const hearth = makeFireplace();
  put(hearth.g, PAINTING_X, 0, 0);
  const photo = hotspot(new THREE.Group(), "photo");
  const photoFrame = picture(0.2, 0.15, mat("#ffffff", { map: art(photoArt(), 120, 90, 384), roughness: 0.6 }), mat("#e8c069", { surface: "paint", roughness: 0.4 }), PROFILE.plain, 0.55);
  photoFrame.children[2].position.z = 0.012; // 작은 틀이 뒤판에 묻히지 않게 앞으로
  photoFrame.rotation.x = -0.16;
  photoFrame.position.y = 0.097;
  photo.add(flat(photoFrame), hitBox(0.3, 0.24, 0.12, 0, 0.11, 0.02));
  put(photo, PAINTING_X, 0.98, 0.27);
  const kitty = makeCat();
  put(kitty.g, 0.42, 0, 0.92, 0.1);
  const logs = put(makeLogs(), -2.3, 0, 0.4);
  west.add(hearth.g, photo, kitty.g, logs, put(hung("award", awardArt(), 120, 92, 0.6, oakFrame()), -2.42, 1.8, 0));

  /* ── 상태 반영 ── */
  return {
    scene,
    light: { fill: 1.7, env: 0.85, exposure: 1.2 }, // 벽이 밝아서 이만하면 환하다. 더 올리면 책 색이 날아간다
    shade: [{ half: HALF, height: HEIGHT }],
    // 월드 좌표: 북쪽 벽 z=-3.5, 동쪽 x=+3.5, 서쪽 x=-3.5
    // 자유 시점에서 통과할 수 없는 가구
    walk: { half: HALF, solids: [shelf, plant, deskTop, safe, coatRack, globe, steps, tall.pole, dolls.table, chalkboard, teaTable.table, armchair, umbrella, kitty.pillow, logs, ...hearth.solids] },
    closeups: {
      shelf: { scene: "north", eye: v(0, 1.05, -1.5), look: v(0, 0.85, -3.3), hotspots: ["book", "compartment", "plainBooks"] },
      desk: { scene: "east", eye: v(1.15, 1.5, -0.2), look: v(3.3, 0.45, -0.2), hotspots: ["drawer", "safe", "letter", "lamp"] },
      painting: { scene: "west", eye: v(-1.75, 1.86, -PAINTING_X), look: v(-3.5, 1.84, -PAINTING_X), hotspots: ["painting"] },
      clock: { scene: "west", eye: v(-2.2, 2.0, -1.6), look: v(-3.5, 2.1, -1.6), hotspots: ["clock"] },
      teaTable: { scene: "south", eye: v(-1.18, 1.08, 2.16), look: v(-1.25, 0.66, 2.9), hotspots: ["tea", "invite"] },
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
      compLight.visible = !!f.compartmentOpen && !f.keyTaken;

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
      hearth.tick(t);
      teaTable.tick(t);
      kitty.cat.scale.set(1, 1 + Math.sin(t * 1.7) * 0.022, 1); // 새근새근
    },
  };
}
