import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { dayView } from "../engine/outdoor";
import { broadleaf, bustFigure, cornice, doorKnob, hinge, Kit, moulding, mouldingGeometry, pipe, place, pot, PROFILE, rivets, rod, rug as makeRug, strip, turned, turnedLeg } from "../engine/props";
import { planks, seeded } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { CABINET_TUBES, FRAMES, MIRROR_WORD, MIXES, PAINT, SWITCH_ANSWER, guestPortrait, miniPainting, selfPortrait, stillLife } from "./atelier";

/**
 * 「화가의 작업실」 3D 버전.
 * 크림색 회벽과 물감 튄 마루, 북쪽 위로 커다란 지붕 창.
 * 북쪽엔 그림 받침대(그리다 만 얼굴 그림)과 작업대(팔레트·붓통·그림 도구 상자), 동쪽엔 액자 여섯 점과 액자 전등 스위치,
 * 색 섞기 표와 조각상, 서쪽엔 천 덮인 그림·물감 보관함·조명 스탠드, 남쪽엔 문이 숨은 H의 그림과 전신 거울.
 */

const HALF = 3.5;
const HEIGHT = 3.4;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
const svg = (inner: string, viewBox: string) => `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const brass = () => mat("#dcb050", { metalness: 0.82, roughness: 0.28 });
const wood = () => mat("#a87a4e", { surface: "wood", roughness: 0.5 });
const darkWood = () => mat("#6f4a30", { surface: "wood", roughness: 0.55 });
const gilt = () => mat("#d6a44b", { metalness: 0.72, roughness: 0.34 });
const linen = () => mat("#efe6d2", { surface: "cloth", roughness: 0.95 });
const steel = () => mat("#c8ced4", { metalness: 0.85, roughness: 0.25 });

let plaster: THREE.Material;
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, plaster);

/** 마룻바닥에 튄 물감 */
const splashes = () =>
  canvasTexture(1024, 1024, (g) => {
    const rnd = seeded(77);
    const c = ["#d0443c", "#3b6fd1", "#e9c845", "#3f9e5a", "#e8893a", "#f4f1e8"];
    for (let i = 0; i < 60; i++) {
      const [x, y, r] = [rnd() * 1024, rnd() * 1024, 3 + rnd() ** 2 * 14];
      g.fillStyle = c[i % c.length];
      g.globalAlpha = 0.82;
      g.beginPath();
      for (let k = 0; k <= 18; k++) {
        const a = (k / 18) * Math.PI * 2;
        const q = r * (0.8 + 0.34 * Math.sin(a * 3 + i) * Math.sin(a * 5 + i * 2));
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9);
      }
      g.fill();
      for (let k = 0; k < 4; k++) {
        const a = rnd() * 6.28;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * (1.4 + rnd()), y + Math.sin(a) * r * (1.4 + rnd()), 0.8 + rnd() * r * 0.16, 0, 6.3);
        g.fill();
      }
    }
  });

/** 그림 한 장 (평면). svg 안쪽 그림을 텍스처로 */
function picture(inner: string, vb: [number, number], w: number, h: number) {
  const k = Math.min(5, 1000 / Math.max(...vb));
  const tex = svgTexture(svg(inner, `0 0 ${vb[0]} ${vb[1]}`), Math.round(vb[0] * k), Math.round(vb[1] * k));
  tex.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.62 }));
}

/** 나무틀에 팽팽하게 맨 그림천 (앞면 가운데가 원점, 두께는 뒤로) */
function stretched(w: number, h: number) {
  const g = new THREE.Group();
  g.add(box(w, h, 0.028, linen(), 0, 0, -0.0155, 0.006));
  const bars = new Kit();
  for (const s of [-1, 1]) bars.box(w - 0.02, 0.05, 0.016, 0, s * (h / 2 - 0.035), -0.036).box(0.05, h - 0.02, 0.016, s * (w / 2 - 0.035), 0, -0.036);
  g.add(bars.mesh(wood()));
  return g;
}

/** 그림 받침대 (세 다리 + 가운데 기둥 + 받침) */
function easelFrame(height = 1.9) {
  const k = new Kit();
  for (const s of [-1, 1]) k.box(0.05, height, 0.032, 0, 0, 0).last(place(s * 0.32, height / 2, 0, [0, 0, s * 0.16]));
  k.box(0.045, height, 0.03, 0, 0, 0).last(place(0, height / 2 - 0.05, -0.32, [0.3, 0, 0]));
  k.box(0.055, height * 0.72, 0.03, 0, height * 0.66, -0.012);
  k.box(0.74, 0.05, 0.026, 0, 0.52, 0).box(0.42, 0.05, 0.026, 0, height - 0.24, -0.004);
  // 받침과 턱
  k.box(0.86, 0.035, 0.13, 0, 0.955, 0.05).box(0.86, 0.034, 0.018, 0, 0.984, 0.108);
  const b = new Kit();
  for (const [x, y] of [[0, 0.52], [0, height - 0.24], [-0.33, 0.52], [0.33, 0.52]]) b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 14), place(x, y, 0.02, [Math.PI / 2, 0, 0]));
  // 나비 나사
  b.add(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 14), place(0, 0.9, 0.036, [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.02, 12, 8), place(s * 0.026, 0.9, 0.048).multiply(new THREE.Matrix4().makeScale(1, 0.7, 0.35)));
  const g = new THREE.Group();
  g.add(k.mesh(wood()), b.mesh(brass()));
  return g;
}

/** 물감 튜브. 가운데가 원점, 뚜껑이 위 */
function tubeMesh(color: string) {
  const k = new Kit();
  // 아래는 납작하게 접히고 위로 갈수록 둥글어진다
  const squeeze = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = THREE.MathUtils.clamp((p.getY(i) + 0.05) / 0.1, 0, 1);
      p.setXYZ(i, p.getX(i) * (1.22 - 0.22 * t), p.getY(i), p.getZ(i) * (0.2 + 0.8 * t ** 0.6));
    }
    g.computeVertexNormals();
    return g;
  };
  k.add(squeeze(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 22, 6)), null, "#f0ece4");
  k.add(squeeze(new THREE.CylinderGeometry(0.0186, 0.0186, 0.052, 22, 4, true)), null, color);
  k.box(0.046, 0.012, 0.007, 0, -0.05, 0, "#c9c4ba");
  k.add(new THREE.CylinderGeometry(0.008, 0.018, 0.012, 18), place(0, 0.056, 0), "#f0ece4");
  k.add(new THREE.CylinderGeometry(0.0105, 0.0115, 0.02, 12), place(0, 0.071, 0), "#38343a");
  const g = new THREE.Group();
  g.add(k.mesh(mat("#ffffff", { surface: false, vertexColors: true, metalness: 0.1, roughness: 0.34 })));
  return g;
}

/** 물건을 덮어씌운 천. 위 가운데가 원점, 폭 w · 두께 d · 아래로 h. 아래로 갈수록 물결친다 */
function sheath(w: number, d: number, h: number, material: THREE.Material) {
  const [cols, caps, rows] = [84, 5, 14];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rnd = seeded(31);
  const phase = Array.from({ length: 6 }, () => rnd() * 6.28);
  const pw = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n;
  for (let j = 0; j <= caps + rows; j++) {
    const cap = j <= caps;
    const t = cap ? 0 : (j - caps) / rows;
    const s = cap ? j / caps : 1;
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const [c, q] = [pw(Math.cos(a), 0.34), pw(Math.sin(a), 0.5)];
      const rip = t ** 1.1 * (Math.sin(a * 13 + phase[0]) * 0.5 + Math.sin(a * 7 + phase[1]) * 0.35 + Math.sin(a * 21 + phase[2]) * 0.2);
      const long = 1 + 0.035 * Math.sin(a * 3 + phase[3]); // 아랫단은 고르지 않다
      pos.push((w / 2 + 0.012 + 0.05 * t + rip * 0.02) * c * s, cap ? 0.012 * (1 - s * s) + (s === 1 ? 0 : 0.002) : -t * h * long, (d / 2 + 0.012 + 0.03 * t + rip * 0.032) * q * s);
      uv.push((i / cols) * 2 * (w + d), cap ? s * 0.2 : 0.2 + t * h);
    }
  }
  for (let j = 0; j < caps + rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.worldUv = true;
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createAtelier3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  plaster = mat("#faf0dd", { surface: "plaster", roughness: 0.92 });
  scene.background = new THREE.Color("#1a1612");
  scene.fog = new THREE.Fog("#1a1612", 8, 16);

  scene.add(new THREE.HemisphereLight("#fff4e0", "#4a3a2a", 1.4));
  // 지붕 창으로 쏟아지는 빛
  const sun = new THREE.DirectionalLight("#fff6e0", 2.2);
  sun.position.set(-1, 6, -2.5);
  sun.target.position.set(0.5, 0, 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
  sun.shadow.camera.right = sun.shadow.camera.top = 4;
  sun.shadow.bias = -0.002;
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight("#ffe2b0", 5, 0, 1.6);
  fill.position.set(0, 2.9, 0.8);
  scene.add(fill);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#b98a5e", "#a97b52", "#c69a6d", "#9d7049"], width: 0.19, length: 1.7, nails: true, wear: 1.2, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const paintDrops = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 - 0.1, HALF * 2 - 0.1), mat("#ffffff", { map: splashes(), transparent: true, roughness: 0.28, depthWrite: false }));
  paintDrops.rotation.x = -Math.PI / 2;
  paintDrops.position.y = 0.0025;
  paintDrops.receiveShadow = true;
  paintDrops.userData.noPick = true;
  scene.add(paintDrops);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#efe6d4", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 천장 유리 (지붕 창 이어짐)
  const roofGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), new THREE.MeshBasicMaterial({ map: dayView(1024, 720, { seed: 12, land: false }), toneMapped: false }));
  roofGlass.rotation.x = Math.PI / 2;
  roofGlass.position.set(0, HEIGHT - 0.01, -2.2);
  roofGlass.userData.noPick = true;
  scene.add(roofGlass);
  const beams = new Kit();
  for (let i = -2; i <= 2; i++) beams.box(0.06, 0.06, 2.46, i * 0.85, HEIGHT - 0.035, -2.2);
  beams.box(3.52, 0.07, 0.07, 0, HEIGHT - 0.035, -0.98).box(3.46, 0.045, 0.05, 0, HEIGHT - 0.03, -2.2);
  // 들보
  for (const z of [-0.6, 1.2, 2.9]) beams.box(HALF * 2, 0.17, 0.17, 0, HEIGHT - 0.085, z);
  const beamMesh = beams.mesh(darkWood());
  beamMesh.userData.noPick = true;
  beamMesh.castShadow = false; // 벽에 긴 그림자 띠가 생기지 않게
  scene.add(beamMesh);
  // 빛줄기: 가장자리가 부드러운 얇은 막 몇 장을 비스듬히
  const rayTex = canvasTexture(128, 256, (g) => {
    const x = g.createLinearGradient(0, 0, 128, 0);
    x.addColorStop(0, "rgba(255,255,255,0)");
    x.addColorStop(0.5, "rgba(255,255,255,1)");
    x.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = x;
    g.fillRect(0, 0, 128, 256);
    const y = g.createLinearGradient(0, 0, 0, 256);
    y.addColorStop(0, "rgba(0,0,0,0)");
    y.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = y;
    g.fillRect(0, 0, 128, 256);
  });
  for (let i = 0; i < 5; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + (i % 2) * 0.25, 3.5), new THREE.MeshBasicMaterial({ map: rayTex, color: "#fff3cf", transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    ray.position.set(-1.15 + i * 0.62, HEIGHT / 2 + 0.1, -2.5 + (i % 3) * 0.12);
    ray.rotation.z = 0.2;
    ray.userData.noPick = true;
    scene.add(ray);
  }
  // 떠다니는 먼지
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i++) {
    dustPos[i * 3] = ((i * 0.37) % 1) * 2.4 - 1.2;
    dustPos[i * 3 + 1] = ((i * 0.61) % 1) * 2.8 + 0.3;
    dustPos[i * 3 + 2] = ((i * 0.73) % 1) * 2.4 - 2.8;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: "#fff8e0", size: 0.02, transparent: true, opacity: 0.6 }));
  dust.userData.noPick = true;
  scene.add(dust);

  // 벽 아래쪽은 옅은 청록 널빤지
  const dadoMat = planks({ tones: ["#8fb0a8", "#88a9a1", "#97b7af", "#8bada5"], gap: "#5d7a74", width: 0.118, length: 3, grain: 0.35, wear: 0.5, roughness: 0.45 });
  const dado = (w: number, x: number) => {
    const g = new THREE.PlaneGeometry(w, 0.98);
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.98, uv.getX(i) * w + x);
    g.userData.worldUv = true;
    const m = new THREE.Mesh(g, dadoMat);
    m.position.set(x, 0.49, 0.008);
    m.receiveShadow = true;
    return m;
  };
  const rail: [number, number][] = [[0.008, 0.95], [0.024, 0.955], [0.03, 0.975], [0.026, 0.985], [0.034, 0.992], [0.034, 1.012], [0, 1.014]];
  const base: [number, number][] = [[0.034, 0], [0.034, 0.12], [0.026, 0.135], [0.024, 0.155], [0.008, 0.165]];
  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
    const runs: [number, number][] = name === "south" ? [[HALF - 0.5, -(HALF + 0.5) / 2], [HALF - 0.5, (HALF + 0.5) / 2]] : [[HALF * 2, 0]];
    for (const [w, x] of runs) g.add(dado(w, x), strip(w, rail, wood()).translateX(x), strip(w, base, wood()).translateX(x));
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.12), wood()));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 지붕 창·그림 받침대·작업대 ── */
  const north = walls.north;
  const skylight = hotspot(new THREE.Group(), "skylight");
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), new THREE.MeshBasicMaterial({ map: dayView(1360, 400, { sun: [0.8, 0.22, 0.13], seed: 6, land: false }), toneMapped: false }));
  glass.position.set(0, 2.8, 0.012);
  const sash = new Kit();
  for (let i = -1; i <= 1; i++) sash.box(0.055, 1.0, 0.05, i * 0.85, 2.8, 0.03);
  sash.box(3.4, 0.045, 0.045, 0, 2.8, 0.03);
  sash.add(mouldingGeometry(3.4, 1.0, PROFILE.casing, false, 0.72), place(0, 2.8, 0.004));
  sash.box(3.68, 0.045, 0.13, 0, 2.21, 0.06);
  skylight.add(glass, sash.mesh(darkWood()));
  north.add(skylight);

  // 창가 화초와 물감 병 선반
  const plant = new THREE.Group();
  const leaves = broadleaf({ count: 15, height: 0.86, size: 0.3, seed: 4 });
  leaves.position.y = 0.3;
  plant.add(pot(0.19, 0.34, "#c9714a"), leaves);
  plant.position.set(-2.95, 0, 0.5);
  plant.traverse((o) => (o.userData.noPick = true));
  north.add(plant);
  const ledge = new Kit();
  ledge.box(1.0, 0.035, 0.2, -2.55, 1.62, 0.1);
  for (const x of [-2.92, -2.18]) ledge.box(0.03, 0.16, 0.03, x, 1.53, 0.02).box(0.03, 0.03, 0.15, x, 1.59, 0.08);
  const bottles = new Kit();
  ["#e8893a", "#8a55c9", "#3b6fd1", "#f0a0b8", "#3f9e5a"].forEach((c, i) => {
    const x = -2.93 + i * 0.19;
    bottles.add(new THREE.CylinderGeometry(0.048, 0.048, 0.1, 22), place(x, 1.69, 0.1), c);
    bottles.add(new THREE.CylinderGeometry(0.0485, 0.0485, 0.03, 22), place(x, 1.752, 0.1), "#eef3f4");
    bottles.add(new THREE.CylinderGeometry(0.044, 0.044, 0.026, 22), place(x, 1.78, 0.1), "#b98a5a");
  });
  const shelfG = new THREE.Group();
  shelfG.add(ledge.mesh(wood()), bottles.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.22 })));
  shelfG.traverse((o) => (o.userData.noPick = true));
  north.add(shelfG);
  // 그림 받침대 앞의 둥근 깔개
  const mat_ = makeRug(1.9, 1.9, (g, W) => {
    const c = W / 2;
    [["#6f93a8", 1.5], ["#f0e4c8", 0.95], ["#6f93a8", 0.86], ["#e3a35c", 0.68], ["#f0e4c8", 0.62], ["#87a99c", 0.42], ["#f0e4c8", 0.2]].forEach(([color, r]) => {
      g.fillStyle = color as string;
      g.beginPath();
      g.arc(c, c, (r as number) * c, 0, 6.3);
      g.fill();
    });
  }, { round: true, fringe: "#6f93a8" });
  mat_.position.set(-0.35, 0, 1.45);
  mat_.traverse((o) => (o.userData.noPick = true));
  north.add(mat_);

  // 그림 받침대와 그리다 만 얼굴 그림
  const easel = hotspot(new THREE.Group(), "easel");
  easel.add(easelFrame());
  const portraitNormal = picture(guestPortrait(0, 0, 200, 200, false), [200, 200], 0.8, 0.8);
  const portraitUV = picture(guestPortrait(0, 0, 200, 200, true), [200, 200], 0.8, 0.8);
  const canvasBack = stretched(0.84, 0.84);
  const portraitG = new THREE.Group();
  portraitG.add(canvasBack, portraitNormal, portraitUV);
  portraitG.position.set(0, 1.4, 0.1);
  portraitG.rotation.x = -0.1;
  (portraitUV.material as THREE.MeshStandardMaterial).emissive = new THREE.Color("#ffffff");
  (portraitUV.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.35;
  (portraitUV.material as THREE.MeshStandardMaterial).emissiveMap = (portraitUV.material as THREE.MeshStandardMaterial).map;
  easel.add(portraitG);
  const uvGlow = new THREE.PointLight("#9a7aff", 0, 1.6, 1.5);
  uvGlow.position.set(0, 1.3, 0.6);
  easel.add(uvGlow);
  easel.add(hitBox(0.9, 1.9, 0.6, 0, 0.95, 0));
  easel.position.set(-0.5, 0, 1.1);
  north.add(easel);

  const stool = hotspot(new THREE.Group(), "stool");
  stool.add(turned([[0, 0.55], [0.19, 0.55], [0.205, 0.56], [0.208, 0.585], [0.2, 0.6], [0, 0.6]], wood(), 36));
  const cushionMat = mat("#c9503f", { surface: "velvet", roughness: 1 });
  stool.add(turned([[0.186, 0.6], [0.196, 0.615], [0.19, 0.64], [0.15, 0.662], [0.08, 0.668], [0.02, 0.66], [0, 0.655]], cushionMat, 36));
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), brass());
  button.position.y = 0.66;
  stool.add(button);
  const legs3 = new Kit();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    legs3.add(rod([Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [Math.cos(a) * 0.13, 0.56, Math.sin(a) * 0.13], 0.015, 0.02, 12));
  }
  legs3.add(new THREE.TorusGeometry(0.165, 0.011, 10, 36), place(0, 0.2, 0, [Math.PI / 2, 0, 0]));
  stool.add(legs3.mesh(darkWood()));
  stool.position.set(0.55, 0, 1.75);
  north.add(stool);

  // 작업대
  const table = new THREE.Group();
  table.add(box(1.4, 0.04, 0.7, wood(), 0, 0.885, 0, 0.01));
  const apronKit = new Kit();
  apronKit.box(1.28, 0.13, 0.025, 0, 0.8, 0.31).box(1.28, 0.13, 0.025, 0, 0.8, -0.31).box(0.025, 0.13, 0.6, -0.64, 0.8, 0).box(0.025, 0.13, 0.6, 0.64, 0.8, 0).box(1.26, 0.025, 0.56, 0, 0.24, 0);
  for (const x of [-0.31, 0.31]) apronKit.add(mouldingGeometry(0.46, 0.065, PROFILE.bead, false, 0.6), place(x, 0.8, 0.322));
  table.add(apronKit.mesh(darkWood()));
  for (const x of [-0.62, 0.62]) for (const z of [-0.29, 0.29]) table.add(turnedLeg(0.86, 0.036, darkWood()).translateX(x).translateZ(z));
  for (const x of [-0.31, 0.31]) table.add(turned([[0.008, 0], [0.008, 0.012], [0.017, 0.02], [0.015, 0.03], [0, 0.034]], brass(), 16).translateX(x).translateY(0.8).translateZ(0.325).rotateX(Math.PI / 2));
  // 아래 칸: 말아 둔 그림천과 깡통
  const rolls = new Kit();
  for (const [x, y, z] of [[-0.3, 0.3, 0.05], [-0.18, 0.3, 0.05], [-0.24, 0.395, 0.05]]) rolls.add(new THREE.CylinderGeometry(0.052, 0.052, 0.5, 20), place(x, y, z, [Math.PI / 2, 0, 0.06]));
  table.add(rolls.mesh(linen()), turned([[0, 0], [0.085, 0], [0.085, 0.16], [0.09, 0.165], [0.085, 0.172], [0.076, 0.168], [0.076, 0.15], [0, 0.15]], mat("#9fb4bc", { metalness: 0.55, roughness: 0.4 }), 26).translateX(0.32).translateY(0.253).translateZ(0.05));
  table.position.set(1.75, 0, 0.45);
  north.add(table);
  const TOP = 0.905;

  const palette = hotspot(new THREE.Group(), "palette");
  const palShape = new THREE.Shape();
  palShape.moveTo(-0.2, 0.02);
  palShape.bezierCurveTo(-0.23, 0.14, -0.06, 0.17, 0.05, 0.155);
  palShape.bezierCurveTo(0.2, 0.14, 0.25, 0.04, 0.215, -0.05);
  palShape.bezierCurveTo(0.18, -0.15, 0.02, -0.165, -0.07, -0.12);
  palShape.bezierCurveTo(-0.12, -0.09, -0.09, -0.05, -0.13, -0.035);
  palShape.bezierCurveTo(-0.17, -0.02, -0.195, -0.02, -0.2, 0.02);
  const hole = new THREE.Path();
  hole.absellipse(-0.125, 0.04, 0.03, 0.022, 0, Math.PI * 2, false, 0.4);
  palShape.holes.push(hole);
  const palMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(palShape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 20 }), mat("#d6aa76", { surface: "wood", roughness: 0.4 }));
  palMesh.rotation.x = -Math.PI / 2;
  palMesh.position.y = 0.003;
  palMesh.castShadow = true;
  palette.add(palMesh);
  const dabs = new Kit();
  ["#d0443c", "#e9c845", "#3b6fd1", "#f4f1e8", "#e8893a", "#3f9e5a"].forEach((c, i) => {
    const a = -0.75 + i * 0.44;
    const [x, z] = [0.02 + Math.cos(a) * 0.15, -Math.sin(a) * 0.105];
    for (let j = 0; j < 5; j++) {
      const b = j * 1.9 + i;
      const r = j ? 0.011 : 0.02;
      dabs.add(new THREE.SphereGeometry(r, 14, 10), place(x + (j ? Math.cos(b) * 0.015 : 0), 0.016 + (j ? 0 : 0.002), z + (j ? Math.sin(b) * 0.012 : 0)).multiply(new THREE.Matrix4().makeScale(1, j ? 0.45 : 0.6, 1)), c);
    }
  });
  palette.add(dabs.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.2 })));
  palette.add(hitBox(0.46, 0.08, 0.32, 0, 0.03, 0));
  palette.position.set(1.3, TOP, 0.5);
  palette.rotation.y = 0.2;
  north.add(palette);

  const brushJar = hotspot(new THREE.Group(), "brushJar");
  brushJar.add(turned([[0, 0], [0.052, 0], [0.057, 0.008], [0.062, 0.05], [0.058, 0.12], [0.06, 0.15], [0.065, 0.158], [0.06, 0.163], [0.053, 0.15], [0.05, 0.02], [0, 0.02]], mat("#6fa0b4", { roughness: 0.22 }), 30));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0615, 0.004, 8, 36), mat("#f4ecd8", { roughness: 0.3 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.075;
  brushJar.add(band);
  const brushKit = new Kit();
  const ferrules = new Kit();
  ["#d0443c", "#e9c845", "#3b6fd1", "#3f9e5a"].forEach((c, i) => {
    const m = place(-0.03 + i * 0.02, 0.02, (i % 2) * 0.02 - 0.01, [0, 0, 0.25 - i * 0.15]);
    brushKit.add(new THREE.CylinderGeometry(0.0062, 0.0036, 0.25, 12), m.clone().multiply(place(0, 0.125, 0)), ["#8a4a2a", "#3a5a7a", "#7a5a3a", "#a04038"][i]);
    ferrules.add(new THREE.CylinderGeometry(0.0072, 0.0062, 0.034, 14), m.clone().multiply(place(0, 0.264, 0)));
    brushKit.add(new THREE.LatheGeometry([[0.0066, 0], [0.0095, 0.012], [0.008, 0.03], [0.0015, 0.05], [0, 0.051]].map(([r, y]) => new THREE.Vector2(r, y)), 14), m.clone().multiply(place(0, 0.28, 0)), c);
  });
  brushJar.add(brushKit.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.4 })), ferrules.mesh(steel()));
  const knife = new THREE.Group();
  knife.add(turned([[0, 0.02], [0.008, 0.024], [0.0105, 0.07], [0.008, 0.13], [0.0055, 0.15], [0, 0.152]], mat("#8a5a36", { surface: "wood", roughness: 0.4 }), 14));
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.004, 0.15);
  bladeShape.lineTo(-0.004, 0.18);
  bladeShape.bezierCurveTo(-0.022, 0.2, -0.018, 0.27, 0, 0.31);
  bladeShape.bezierCurveTo(0.018, 0.27, 0.022, 0.2, 0.004, 0.18);
  bladeShape.lineTo(0.004, 0.15);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.002, bevelEnabled: false }), steel());
  blade.castShadow = true;
  knife.add(blade);
  knife.position.set(0.035, 0.02, 0.02);
  knife.rotation.z = -0.35;
  brushJar.add(knife);
  brushJar.add(hitBox(0.2, 0.45, 0.2, 0, 0.2, 0));
  brushJar.position.set(1.8, TOP, 0.3);
  north.add(brushJar);

  // 그림 도구 상자 (알파벳 자물쇠)
  const paintBox = hotspot(new THREE.Group(), "paintBox");
  const PBW = 0.4, PBD = 0.26;
  const boxWood = mat("#a8703f", { surface: "wood", roughness: 0.42 });
  paintBox.add(box(PBW, 0.02, PBD, boxWood, 0, 0.01, 0));
  paintBox.add(box(PBW, 0.12, 0.02, boxWood, 0, 0.06, -PBD / 2 + 0.01));
  paintBox.add(box(PBW, 0.12, 0.02, boxWood, 0, 0.06, PBD / 2 - 0.01));
  paintBox.add(box(0.02, 0.12, PBD, boxWood, -PBW / 2 + 0.01, 0.06, 0));
  paintBox.add(box(0.02, 0.12, PBD, boxWood, PBW / 2 - 0.01, 0.06, 0));
  const boxNote = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), mat("#f8f0dc", { surface: "paper" }));
  boxNote.rotation.x = -Math.PI / 2;
  boxNote.position.set(0.05, 0.025, 0);
  const boxTubes = new THREE.Group();
  ["빨강", "노랑", "파랑"].forEach((c, i) => {
    const t = tubeMesh(PAINT[c]);
    t.rotation.z = Math.PI / 2;
    t.position.set(-0.1, 0.04, -0.07 + i * 0.05);
    boxTubes.add(t);
  });
  paintBox.add(boxNote, boxTubes);
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.12, -PBD / 2);
  boxLid.add(box(PBW + 0.02, 0.035, PBD + 0.02, mat("#b67c48", { surface: "wood", roughness: 0.4 }), 0, 0.0175, PBD / 2, 0.008));
  const corners = new Kit();
  corners.add(pipe([[-0.07, 0.033, PBD / 2], [-0.065, 0.06, PBD / 2], [0, 0.068, PBD / 2], [0.065, 0.06, PBD / 2], [0.07, 0.033, PBD / 2]], 0.0065, 24));
  for (const x of [-1, 1]) for (const z of [0, 1]) corners.box(0.034, 0.038, 0.034, x * (PBW / 2 - 0.004), 0.0175, z ? PBD - 0.004 : 0.004);
  boxLid.add(corners.mesh(brass()));
  paintBox.add(boxLid);
  // 알파벳 다이얼 자물쇠
  const dialTex = canvasTexture(640, 192, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#ecc766";
    g.fillRect(0, 0, 160, 48);
    g.fillStyle = "#2a2018";
    for (let i = 0; i < 5; i++) g.fillRect(8 + i * 30, 8, 26, 32);
    g.fillStyle = "#e8dcc0";
    g.font = "bold 22px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < 5; i++) g.fillText("A", 21 + i * 30, 25);
  });
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.06), mat("#ffffff", { map: dialTex, metalness: 0.15, roughness: 0.36 }));
  dial.position.set(0, 0.066, PBD / 2 + 0.008);
  dial.add(box(0.212, 0.072, 0.008, brass(), 0, 0, -0.0045));
  paintBox.add(dial);
  paintBox.add(hitBox(PBW + 0.06, 0.25, PBD + 0.06, 0, 0.1, 0));
  paintBox.position.set(2.2, TOP, 0.52);
  north.add(paintBox);

  /* ── 동쪽: 액자·스위치·색 섞기 표·조각상 ── */
  const east = walls.east;
  const frameLights: { light: THREE.PointLight; lamp: THREE.Mesh; night: boolean }[] = [];
  FRAMES.forEach((fr, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const g = hotspot(new THREE.Group(), "frame", { n: fr.n });
    g.add(box(0.46, 0.36, 0.02, darkWood(), 0, 0, 0.012), moulding(0.42, 0.32, PROFILE.gilt, gilt(), false, 0.62).translateZ(0.012));
    const pic = picture(miniPainting(fr, 0, 0, 120, 90), [120, 90], 0.42, 0.32);
    pic.position.z = 0.0235;
    g.add(pic);
    const plateTex = canvasTexture(384, 192, (c) => {
      c.scale(4, 4);
      c.fillStyle = "#f0cf7c";
      c.fillRect(0, 0, 96, 48);
      c.fillStyle = "#1e1206";
      c.font = "bold 36px serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(fr.n, 48, 26);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085), mat("#ffffff", { map: plateTex, metalness: 0.15, roughness: 0.4 }));
    plate.position.set(0, -0.262, 0.0135);
    g.add(plate, box(0.185, 0.098, 0.012, brass(), 0, -0.262, 0.007));
    // 액자 전등
    const lamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.17, 6, 18), mat("#c79f56", { metalness: 0.6, roughness: 0.32 }));
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(0, 0.262, 0.105);
    lamp.castShadow = true;
    const arm = new Kit();
    arm.add(pipe([[0, 0.225, 0.02], [0, 0.262, 0.03], [0, 0.285, 0.07], [0, 0.264, 0.105]], 0.0055, 20));
    g.add(lamp, arm.mesh(brass()));
    const light = new THREE.PointLight("#fff0b0", 0, 0.9, 1.5);
    light.position.set(0, 0.18, 0.2);
    g.add(light);
    frameLights.push({ light, lamp, night: fr.night });
    g.add(hitBox(0.52, 0.6, 0.1, 0, -0.03, 0.04));
    g.position.set(-1.05 + col * 0.65, 2.1 - row * 0.68, 0);
    east.add(g);
  });

  const switchPanel = hotspot(new THREE.Group(), "switchPanel");
  switchPanel.add(box(0.42, 0.42, 0.04, mat("#f1ebdd", { roughness: 0.3 }), 0, 0, 0.02, 0.01));
  switchPanel.add(box(0.38, 0.12, 0.01, mat("#5d6a70", { metalness: 0.5, roughness: 0.4 }), 0, 0.1, 0.042), rivets([-0.19, 0.19].flatMap((x) => [-0.19, 0.19].map((y) => [x, y, 0.04] as [number, number, number])), 0.0095, brass()));
  const toggles = FRAMES.map((fr, i) => {
    const t = new THREE.Group();
    const lever = new Kit();
    lever.add(new THREE.CylinderGeometry(0.0105, 0.0065, 0.058, 16), place(0, 0.022, 0.012)).add(new THREE.SphereGeometry(0.0125, 14, 10), place(0, 0.05, 0.012));
    t.add(lever.mesh(mat("#f6f3ec", { surface: false, roughness: 0.22 })));
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.008, 6), brass());
    nut.rotation.x = Math.PI / 2;
    nut.position.set(-0.15 + i * 0.06, 0.1, 0.05);
    switchPanel.add(nut);
    t.position.set(-0.15 + i * 0.06, 0.1, 0.05);
    t.userData.on = SWITCH_ANSWER.includes(fr.n);
    switchPanel.add(t);
    return t;
  });
  // 아래 칸 (덮개가 앞으로 열린다)
  switchPanel.add(box(0.34, 0.16, 0.02, mat("#2a2018"), 0, -0.1, 0.03));
  const film = box(0.16, 0.1, 0.006, mat("#8a55c9", { transparent: true, opacity: 0.85, roughness: 0.2 }), 0, -0.1, 0.045);
  switchPanel.add(film);
  const hatch = new THREE.Group();
  hatch.position.set(0, -0.18, 0.05);
  hatch.add(box(0.34, 0.16, 0.012, mat("#ddd2bb", { roughness: 0.35 }), 0, 0.08, 0), box(0.06, 0.014, 0.014, brass(), 0, 0.14, 0.01));
  switchPanel.add(hatch);
  switchPanel.add(hitBox(0.46, 0.46, 0.12, 0, 0, 0.05));
  switchPanel.position.set(0.95, 1.3, 0);
  east.add(switchPanel);

  const chartTex = canvasTexture(840, 1080, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f6f2e8";
    g.fillRect(0, 0, 280, 360);
    g.strokeStyle = "#6a5a4a";
    g.lineWidth = 6;
    g.strokeRect(3, 3, 274, 354);
    g.fillStyle = "#3a2a1a";
    g.font = "bold 26px serif";
    g.textAlign = "center";
    g.fillText("색 섞기", 140, 40);
    const dot = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#888";
      g.lineWidth = 1.5;
      g.stroke();
    };
    MIXES.forEach(([a, b, c], i) => {
      const y = 85 + i * 58;
      dot(45, y, 17, PAINT[a]);
      dot(115, y, 17, PAINT[b]);
      dot(210, y, 22, PAINT[c]);
      g.fillStyle = "#333";
      g.font = "bold 24px sans-serif";
      g.fillText("+", 80, y + 8);
      g.fillText("=", 160, y + 8);
    });
  });
  const colorChart = hotspot(new THREE.Group(), "colorChart");
  colorChart.add(box(0.72, 0.92, 0.012, darkWood(), 0, 0, 0.006), moulding(0.69, 0.89, PROFILE.plain, wood(), false, 1).translateZ(0.004));
  const chartFace = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), mat("#ffffff", { map: chartTex }));
  chartFace.position.z = 0.0135;
  colorChart.add(chartFace);
  colorChart.position.set(2.0, 1.75, 0);
  east.add(colorChart);

  const bust = hotspot(new THREE.Group(), "bust");
  const stoneWhite = mat("#f6f3ec", { surface: "marble", roughness: 0.5 });
  const col = new Kit();
  col.box(0.44, 0.07, 0.44, 0, 0.035, 0).box(0.38, 0.05, 0.38, 0, 0.095, 0).box(0.38, 0.045, 0.38, 0, 0.93, 0).box(0.44, 0.05, 0.44, 0, 0.975, 0);
  // 세로 골이 진 기둥
  const shaftShape = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = 0.168 - 0.012 * Math.abs(Math.sin(a * 8)) ** 0.6 * 1.2 + 0.006;
    shaftShape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  col.add(new THREE.ExtrudeGeometry(shaftShape, { depth: 0.8, bevelEnabled: false }), place(0, 0.115, 0, [-Math.PI / 2, 0, 0]));
  bust.add(col.mesh(mat("#d9d3c7", { surface: "stone", roughness: 0.75 })));
  bust.add(bustFigure(stoneWhite).translateY(1));
  bust.position.set(-2.4, 0, 0.45);
  bust.rotation.y = 0.3;
  east.add(bust);

  /* ── 서쪽: 그림 더미·천 덮인 그림·물감 보관함·조명 스탠드 ── */
  const west = walls.west;
  const canvasStack = hotspot(new THREE.Group(), "canvasStack");
  for (let i = 0; i < 3; i++) {
    const [w, h] = [0.7 + i * 0.1, 0.9 + i * 0.12];
    const cv = stretched(w, h);
    cv.position.set((2 - i) * 0.09 - 0.08, h / 2, 0.36 - i * 0.075);
    cv.rotation.x = -0.18;
    canvasStack.add(cv);
  }
  canvasStack.position.set(-2.6, 0, 0.05);
  west.add(canvasStack);

  const covered = hotspot(new THREE.Group(), "coveredCanvas");
  covered.add(easelFrame(1.8));
  const still = picture(stillLife(0, 0, 200, 240), [200, 240], 0.7, 0.84);
  const stillG = new THREE.Group();
  stillG.add(stretched(0.74, 0.88), still);
  stillG.position.set(0, 1.42, 0.1);
  stillG.rotation.x = -0.1;
  covered.add(stillG);
  const clothMat = mat("#f3ecdc", { surface: "cloth", roughness: 1, side: THREE.DoubleSide });
  const cloth = new THREE.Group();
  const drape = sheath(0.8, 0.13, 1.03, clothMat); // 그림을 앞뒤로 완전히 덮는다
  drape.position.set(0, 0.47, -0.01);
  const cordKit = new Kit();
  const loop: [number, number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n;
    loop.push([p(Math.cos(a), 0.34) * 0.452, -0.12 + Math.sin(a * 2) * 0.006, p(Math.sin(a), 0.5) * 0.124 - 0.01]);
  }
  cordKit.add(pipe(loop, 0.0095, 160, 8));
  // 앞에 묶은 매듭
  for (const s of [-1, 1]) cordKit.add(pipe([[0, -0.12, 0.122], [s * 0.05, -0.085, 0.14], [s * 0.085, -0.115, 0.142], [s * 0.05, -0.145, 0.14], [0, -0.122, 0.124]], 0.0075, 30, 8)).add(pipe([[0, -0.12, 0.124], [s * 0.025, -0.18, 0.146], [s * 0.05, -0.26, 0.142]], 0.0075, 14, 8));
  cordKit.add(new THREE.SphereGeometry(0.018, 14, 10), place(0, -0.12, 0.126));
  cloth.add(drape, cordKit.mesh(mat("#c08a4c", { surface: "rope", roughness: 0.95 })));
  cloth.position.copy(stillG.position);
  cloth.rotation.copy(stillG.rotation);
  covered.add(cloth);
  const heap = new THREE.SphereGeometry(0.35, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const hp = heap.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
    const a = Math.atan2(z, x);
    const d = Math.hypot(x, z) / 0.35;
    const k = 1 + 0.16 * d * Math.sin(a * 5 + 1) + 0.07 * d * Math.sin(a * 11 + 2);
    hp.setXYZ(i, x * k, y * (0.75 + 0.3 * Math.sin(a * 4 + d * 5)) + 0.05 * (1 - d) * Math.sin(d * 9), z * k);
  }
  heap.computeVertexNormals();
  const clothPile = new THREE.Mesh(heap, clothMat);
  clothPile.castShadow = true;
  clothPile.receiveShadow = true;
  clothPile.scale.set(1.2, 0.42, 0.8);
  clothPile.position.set(0.2, 0, 0.5);
  covered.add(clothPile);
  covered.add(hitBox(0.9, 1.9, 0.6, 0, 0.95, 0.05));
  covered.position.set(-1.3, 0, 0.7);
  covered.rotation.y = 0.15;
  west.add(covered);

  // 물감 보관함 (버튼 자물쇠)
  const cabinet = hotspot(new THREE.Group(), "paintCabinet");
  const CW = 1.0, CH = 1.7, CD = 0.45;
  const cabWood = mat("#8b6040", { surface: "wood", roughness: 0.48 });
  cabinet.add(box(CW, CH, 0.03, cabWood, 0, CH / 2, 0.015));
  cabinet.add(box(0.03, CH, CD, cabWood, -CW / 2 + 0.015, CH / 2, CD / 2));
  cabinet.add(box(0.03, CH, CD, cabWood, CW / 2 - 0.015, CH / 2, CD / 2));
  cabinet.add(box(CW, 0.03, CD, cabWood, 0, CH - 0.015, CD / 2), box(CW, 0.06, CD, cabWood, 0, 0.03, CD / 2));
  const crown = new Kit();
  crown.box(CW + 0.1, 0.04, CD + 0.1, 0, CH + 0.05, CD / 2 + 0.02).box(CW + 0.05, 0.035, CD + 0.06, 0, CH + 0.0125, CD / 2 + 0.012).box(CW + 0.05, 0.09, CD + 0.05, 0, 0.045, CD / 2 + 0.01);
  cabinet.add(crown.mesh(cabWood));
  cabinet.add(box(CW - 0.06, 1.62, 0.01, mat("#e4d6b8", { surface: "paper", roughness: 0.9 }), 0, CH / 2, 0.035));
  [0.55, 1.1].forEach((y) => cabinet.add(box(CW - 0.06, 0.025, CD - 0.05, cabWood, 0, y, CD / 2)));
  CABINET_TUBES.forEach((t, i) => {
    const m = tubeMesh(PAINT[t]);
    m.position.set(-0.36 + i * 0.14, 1.17, 0.25);
    cabinet.add(m);
  });
  const cabNote = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), mat("#fbf4e2", { surface: "paper" })), "cabinetNote");
  cabNote.rotation.x = -Math.PI / 2 + 0.25;
  cabNote.position.set(0, 0.6, 0.25);
  cabinet.add(cabNote);
  const cabDoor = new THREE.Group();
  cabDoor.position.set(-CW / 2, 0, CD + 0.01);
  const doorWood = mat("#9b6c47", { surface: "wood", roughness: 0.42 });
  cabDoor.add(box(CW, CH - 0.13, 0.03, doorWood, CW / 2, CH / 2 + 0.03, 0, 0.005));
  const panels = new Kit();
  panels.add(mouldingGeometry(CW - 0.24, 0.5, PROFILE.bead, false, 1.2), place(CW / 2, 0.46, 0.014)).add(mouldingGeometry(CW - 0.24, 0.66, PROFILE.bead, false, 1.2), place(CW / 2, 1.2, 0.014));
  cabDoor.add(panels.mesh(doorWood));
  // 색 버튼 판
  cabDoor.add(box(0.42, 0.3, 0.02, brass(), CW / 2, 1.15, 0.025, 0.008), rivets([-0.185, 0.185].flatMap((x) => [-0.125, 0.125].map((y) => [CW / 2 + x, 1.15 + y, 0.035] as [number, number, number])), 0.008, steel()));
  CABINET_TUBES.forEach((t, i) => {
    const [x, y] = [CW / 2 - 0.13 + (i % 3) * 0.13, 1.21 - Math.floor(i / 3) * 0.12];
    const b = turned([[0.04, 0], [0.04, 0.012], [0.034, 0.02], [0.018, 0.025], [0, 0.026]], mat(PAINT[t], { surface: false, roughness: 0.25 }), 28);
    b.rotation.x = Math.PI / 2;
    b.position.set(x, y, 0.034);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0435, 0.004, 8, 32), steel());
    ring.position.set(x, y, 0.036);
    cabDoor.add(b, ring);
  });
  const handle = doorKnob(brass());
  handle.scale.setScalar(0.72);
  handle.position.set(CW - 0.07, 0.85, 0.016);
  cabDoor.add(handle);
  for (const y of [0.35, 1.45]) cabDoor.add(hinge(brass(), 0.11).translateY(y).translateZ(0.014));
  cabinet.add(cabDoor);
  // 닫혀 있을 때만 장 전체를 감싸는 클릭 영역 (열리면 안쪽 쪽지를 누를 수 있게 치운다)
  const cabHit = hitBox(CW + 0.04, CH, CD + 0.1, 0, CH / 2, CD / 2);
  cabinet.add(cabHit);
  cabinet.position.set(0.6, 0, 0);
  west.add(cabinet);

  const lampStand = hotspot(new THREE.Group(), "lampStand");
  const pole = turned([[0, 0], [0.165, 0], [0.17, 0.012], [0.155, 0.024], [0.09, 0.034], [0.035, 0.05], [0.02, 0.08], [0.03, 0.11], [0.016, 0.14], [0.013, 0.8], [0.022, 0.83], [0.022, 0.86], [0.013, 0.89], [0.011, 1.62], [0.02, 1.64], [0.018, 1.67], [0, 1.67]], brass(), 30);
  const shadeMat = mat("#f0dda8", { surface: "cloth", side: THREE.DoubleSide, roughness: 0.9 });
  const shade = turned([[0.215, 1.6], [0.218, 1.605], [0.105, 1.86], [0.102, 1.862]], shadeMat, 44);
  const shadeTrim = new Kit();
  shadeTrim.add(new THREE.TorusGeometry(0.217, 0.006, 8, 48), place(0, 1.602, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.105, 0.005, 8, 36), place(0, 1.86, 0, [Math.PI / 2, 0, 0]));
  shadeTrim.add(rod([0.1, 1.59, 0.1], [0.1, 1.44, 0.1], 0.0018, 0.0018, 5)).add(new THREE.SphereGeometry(0.008, 10, 8), place(0.1, 1.435, 0.1));
  const lampGlow = halo("#ffdf9a", 1.1, 0.5);
  lampGlow.position.y = 1.72;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 18, 12), new THREE.MeshBasicMaterial({ color: "#8a8270" }));
  bulb.position.y = 1.7;
  const lampLight = new THREE.SpotLight("#ffe2a0", 0, 5, 0.8, 0.6, 1.4);
  lampLight.position.set(0, 1.7, 0);
  lampLight.target.position.set(-0.8, 0, 0.2);
  lampStand.add(pole, shade, shadeTrim.mesh(brass()), lampGlow, bulb, lampLight, lampLight.target);
  lampStand.add(hitBox(0.4, 1.9, 0.4, 0, 0.95, 0));
  lampStand.position.set(2.1, 0, 0.6);
  west.add(lampStand);

  /* ── 남쪽: H 그림(숨은 문)·거울·앞치마 ── */
  const south = walls.south;
  const DW = 1.0, DH = 2.2;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  // 문 너머: 초록 연기 감도는 통로
  const beyond = new THREE.Group();
  beyond.add(box(DW, 0.02, 2.5, mat("#2a3a2e"), 0, 0.01, -1.25));
  beyond.add(box(0.05, DH, 2.5, mat("#1e2a22"), -DW / 2, DH / 2, -1.262), box(0.05, DH, 2.5, mat("#1e2a22"), DW / 2, DH / 2, -1.262)); // 벽보다 살짝 뒤 (같은 면이면 깜빡인다)
  beyond.add(box(DW, DH, 0.05, mat("#14201a"), 0, DH / 2, -2.5));
  const beyondLight = new THREE.PointLight("#6aff9a", 0, 4, 1.5);
  beyondLight.position.set(0, 1.6, -1.5);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const door = hotspot(new THREE.Group(), "door");
  door.add(hitBox(DW, DH, 0.1, 0, DH / 2, -0.06));
  south.add(door);

  // H 그림: 왼쪽 경첩으로 문처럼 열린다
  const PW = 1.4, PH = 2.4;
  const portraitHinge = new THREE.Group();
  portraitHinge.position.set(-PW / 2, 0, 0.06);
  const selfG = hotspot(new THREE.Group(), "selfPortrait");
  selfG.add(box(PW - 0.02, PH - 0.02, 0.05, darkWood(), PW / 2, 0.06 + PH / 2, -0.01));
  selfG.add(moulding(PW - 0.2, PH - 0.2, PROFILE.gilt, gilt(), false, 1.19).translateX(PW / 2).translateY(0.06 + PH / 2).translateZ(0.014));
  // 귀퉁이 꽃 장식
  const rosettes = new Kit();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const [x, y] = [PW / 2 + sx * (PW / 2 - 0.05), 0.06 + PH / 2 + sy * (PH / 2 - 0.05)];
    for (let i = 0; i < 6; i++) rosettes.add(new THREE.SphereGeometry(0.02, 14, 10), place(x + Math.cos((i * Math.PI) / 3) * 0.027, y + Math.sin((i * Math.PI) / 3) * 0.027, 0.07).multiply(new THREE.Matrix4().makeScale(1, 1, 0.6)));
    rosettes.add(new THREE.SphereGeometry(0.018, 14, 10), place(x, y, 0.076));
  }
  selfG.add(rosettes.mesh(brass()));
  const selfPic = picture(selfPortrait(0, 0, 140, 240), [140, 240], PW - 0.2, PH - 0.2);
  selfPic.position.set(PW / 2, 0.06 + PH / 2, 0.0165);
  selfG.add(selfPic);
  const titleTex = canvasTexture(512, 128, (g) => {
    g.scale(4, 4);
    g.fillStyle = "#f0cf7c";
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = "#2a1a0a";
    g.font = "bold 16px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("H 그림", 64, 17);
  });
  const titlePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), mat("#ffffff", { map: titleTex, metalness: 0.15, roughness: 0.4 }));
  titlePlate.position.set(PW / 2, 0.115, 0.0755);
  selfG.add(titlePlate, box(0.26, 0.075, 0.012, brass(), PW / 2, 0.115, 0.069));
  portraitHinge.add(selfG);
  // 자물쇠 (3자리 다이얼)
  const latch = hotspot(new THREE.Group(), "latch");
  latch.add(box(0.125, 0.225, 0.06, brass(), 0, 0, 0, 0.012));
  const latchTex = canvasTexture(240, 480, (g) => {
    g.scale(5, 5);
    g.fillStyle = "#ecc766";
    g.fillRect(0, 0, 48, 96);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = "#2a2018";
      g.fillRect(8, 8 + i * 28, 32, 24);
      g.fillStyle = "#e8dcc0";
      g.font = "bold 18px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("0", 24, 21 + i * 28);
    }
  });
  const latchFace = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.2), mat("#ffffff", { map: latchTex, metalness: 0.15, roughness: 0.36 }));
  latchFace.position.z = 0.031;
  latch.add(latchFace);
  latch.add(hitBox(0.18, 0.3, 0.12, 0, 0, 0));
  latch.position.set(PW + 0.08, 1.15, 0.02);
  portraitHinge.add(latch);
  south.add(portraitHinge);

  const mirror = hotspot(new THREE.Group(), "mirror");
  const mFrame = new THREE.Group();
  const mRing = turned([[0.43, 0.0], [0.435, 0.018], [0.45, 0.026], [0.475, 0.04], [0.497, 0.034], [0.505, 0.012], [0.5, -0.014], [0.43, -0.014]], wood(), 80);
  mRing.rotation.x = Math.PI / 2;
  mFrame.add(mRing);
  mFrame.scale.set(1, 1.7, 1);
  const mGlass = new THREE.Mesh(new THREE.CircleGeometry(0.44, 64), mat("#eaf1f4", { surface: false, metalness: 1, roughness: 0.03 }));
  (mGlass.material as THREE.MeshStandardMaterial).color.multiplyScalar(2.3); // 밝은 방이라 거울 속도 환하게
  mGlass.scale.set(1, 1.72, 1);
  mGlass.position.z = 0.01;
  const reflTex = canvasTexture(768, 288, (g) => {
    g.scale(3, 3);
    g.fillStyle = "rgba(26,18,56,0.9)";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = "#9fffd0";
    g.font = "bold 56px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(MIRROR_WORD, 128, 52);
  });
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshBasicMaterial({ map: reflTex, transparent: true, opacity: 0.85 }));
  reflection.position.set(0, -0.12, 0.022);
  // 맞은편 그림 받침대와 얼굴 그림이 좌우가 바뀌어 비친다
  const reflEasel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.6),
    new THREE.MeshBasicMaterial({
      map: svgTexture(svg(`<path d="M78 30L46 236M122 30L154 236" stroke="#7d4d2a" stroke-width="9" stroke-linecap="round"/><rect x="38" y="58" width="124" height="126" fill="#efe4cc" stroke="#6a4a2a" stroke-width="4"/><g transform="translate(200 0) scale(-1 1)">${guestPortrait(43, 63, 114, 116, false)}</g>`, "0 0 200 240"), 800, 960),
      transparent: true,
      opacity: 0.88,
    })
  );
  reflEasel.position.set(0, 0.06, 0.017);
  const mirrorFace = new THREE.Group();
  mirrorFace.add(mFrame, mGlass, reflEasel, reflection);
  mirrorFace.position.set(0, 1.25, 0);
  mirrorFace.rotation.x = -0.08;
  mirror.add(mirrorFace);
  const stand = new Kit();
  for (const s of [-1, 1]) {
    stand.add(rod([s * 0.545, 0.1, 0.02], [s * 0.545, 1.42, 0.02], 0.024, 0.019, 16)).add(new THREE.SphereGeometry(0.032, 18, 12), place(s * 0.545, 1.45, 0.02));
    stand.add(pipe([[s * 0.545, 0.02, 0.27], [s * 0.545, 0.05, 0.2], [s * 0.545, 0.13, 0.06], [s * 0.545, 0.13, -0.02], [s * 0.545, 0.05, -0.16], [s * 0.545, 0.02, -0.22]], 0.02, 32));
  }
  stand.add(rod([-0.545, 0.16, 0.02], [0.545, 0.16, 0.02], 0.018, 0.018, 14));
  mirror.add(stand.mesh(darkWood()));
  const pins = new Kit();
  for (const s of [-1, 1]) pins.add(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 16), place(s * 0.535, 1.25, 0.015, [0, 0, Math.PI / 2])).add(new THREE.SphereGeometry(0.026, 16, 12), place(s * 0.585, 1.25, 0.015));
  mirror.add(pins.mesh(brass()));
  mirror.add(hitBox(1.0, 2.0, 0.3, 0, 1.0, 0.05));
  mirror.position.set(-2.1, 0, 0.3);
  south.add(mirror);

  const apron = hotspot(new THREE.Group(), "apron");
  const apronTex = canvasTexture(480, 760, (g) => {
    g.fillStyle = "#d9cdb2";
    g.beginPath();
    g.moveTo(160, 20);
    g.lineTo(320, 20);
    g.quadraticCurveTo(330, 180, 460, 250);
    g.lineTo(470, 720);
    g.quadraticCurveTo(240, 770, 10, 720);
    g.lineTo(20, 250);
    g.quadraticCurveTo(150, 180, 160, 20);
    g.fill();
    g.globalCompositeOperation = "source-atop";
    const rnd = seeded(19);
    ["#d0443c", "#3b6fd1", "#e9c845", "#3f9e5a", "#e8893a", "#d0443c", "#3b6fd1", "#e9c845", "#3f9e5a"].forEach((c, i) => {
      g.fillStyle = c;
      const [x, y, r] = [70 + rnd() * 340, 270 + rnd() * 420, 14 + rnd() * 24];
      g.beginPath();
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * 6.283;
        const q = r * (0.8 + 0.3 * Math.sin(a * 3 + i) * Math.cos(a * 2 + i));
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
    });
    g.fillStyle = "#cdbf9f";
    g.fillRect(120, 430, 240, 170);
    g.strokeStyle = "#a8956c";
    g.lineWidth = 5;
    g.setLineDash([14, 9]);
    g.strokeRect(128, 438, 224, 154);
    g.beginPath();
    g.moveTo(240, 438);
    g.lineTo(240, 592);
    g.stroke();
  });
  const apronGeo = new THREE.PlaneGeometry(0.52, 0.82, 26, 14);
  const ap = apronGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < ap.count; i++) {
    const t = 0.5 - ap.getY(i) / 0.82;
    ap.setZ(i, 0.05 + Math.sin(ap.getX(i) * 34 + 1) * 0.02 * t);
  }
  apronGeo.computeVertexNormals();
  const apronMesh = new THREE.Mesh(apronGeo, new THREE.MeshStandardMaterial({ map: apronTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
  apronMesh.castShadow = true;
  apronMesh.position.set(0, -0.5, 0);
  const straps = new Kit();
  straps.add(pipe([[-0.085, -0.1, 0.05], [-0.06, 0.0, 0.05], [0, 0.045, 0.05], [0.06, 0.0, 0.05], [0.085, -0.1, 0.05]], 0.007, 30, 8));
  const pegs = new Kit();
  pegs.box(0.86, 0.09, 0.022, 0.2, 0.05, 0.011);
  for (const x of [0, 0.42]) pegs.add(rod([x, 0.035, 0.02], [x, 0.055, 0.09], 0.011, 0.011, 14)).add(new THREE.SphereGeometry(0.018, 14, 10), place(x, 0.057, 0.094));
  // 화가 모자 (베레)
  const beret = turned([[0, -0.028], [0.1, -0.03], [0.128, -0.012], [0.12, 0.016], [0.07, 0.036], [0.012, 0.042], [0.008, 0.058], [0, 0.06]], mat("#a8434d", { surface: "cloth", roughness: 1 }), 34);
  beret.rotation.set(1.18, 0, 0.12);
  beret.position.set(0.42, 0.0, 0.08);
  apron.add(apronMesh, straps.mesh(mat("#c9b98f", { surface: "cloth" })), pegs.mesh(wood()), beret);
  apron.position.set(2.1, 1.75, 0);
  south.add(apron);

  /* ── 상태 반영 ── */
  let lampOn = false;
  let uvOn = false;
  return {
    scene,
    light: { fill: 0, env: 0.42, exposure: 1.06 }, // 이미 밝은 방
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [easel, table, stool, bust, covered, cabinet, lampStand, mirror, canvasStack] },
    closeups: {
      easel: { scene: "north", eye: v(-0.5, 1.5, -1.0), look: v(-0.5, 1.4, -2.4), hotspots: ["easel"] },
      table: { scene: "north", eye: v(1.75, 1.7, -1.85), look: v(1.75, 0.9, -3.05), hotspots: ["paintBox", "brushJar", "palette"] },
      gallery: { scene: "east", eye: v(1.75, 1.65, 0.0), look: v(3.5, 1.6, 0.0), hotspots: ["frame", "switchPanel"] },
      cabinet: { scene: "west", eye: v(-1.7, 1.35, -0.6), look: v(-3.3, 1.05, -0.6), hotspots: ["paintCabinet", "cabinetNote"] },
      mirror: { scene: "south", eye: v(2.1, 1.45, 1.8), look: v(2.1, 1.3, 3.2), hotspots: ["mirror"] },
      latch: { scene: "south", eye: v(-0.4, 1.4, 2.1), look: v(-0.4, 1.15, 3.5), hotspots: ["latch", "selfPortrait"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 북쪽
      knife.visible = !f.knifeTaken;
      uvOn = !!f.uvRevealed;
      portraitNormal.visible = !uvOn;
      portraitUV.visible = uvOn;
      uvGlow.intensity = uvOn ? 1.2 : 0;
      animate(boxLid, { rotation: e(f.boxOpen ? -1.9 : 0, 0, 0) });
      dial.visible = !f.boxOpen;
      boxTubes.visible = !!f.boxOpen && !f.tubesTaken;
      boxNote.visible = !!f.boxOpen;

      // 동쪽
      const lit = !!f.lightsOn;
      frameLights.forEach(({ light, lamp, night }) => {
        const on = lit && night;
        light.intensity = on ? 1.6 : 0;
        const m = lamp.material as THREE.MeshStandardMaterial;
        m.emissive.set(on ? "#ffe680" : "#000000");
        m.emissiveIntensity = on ? 1 : 0;
        lamp.userData.baseEmissive = m.emissive.getHex();
      });
      toggles.forEach((t) => animate(t, { rotation: e(lit && t.userData.on ? -0.6 : 0.6, 0, 0) }));
      animate(hatch, { rotation: e(lit ? 1.4 : 0, 0, 0) });
      film.visible = lit && !f.filmTaken;

      // 서쪽
      cloth.visible = !f.clothOff;
      clothPile.visible = !!f.clothOff;
      animate(cabDoor, { rotation: e(0, f.cabinetOpen ? -1.9 : 0, 0) });
      cabNote.visible = !!f.cabinetOpen;
      cabHit.visible = !f.cabinetOpen;
      lampOn = !!f.lampOn;
      lampLight.intensity = lampOn ? 6 : 0;
      lampGlow.visible = lampOn;
      (bulb.material as THREE.MeshBasicMaterial).color.set(lampOn ? "#fff6c8" : "#8a8270");

      // 남쪽
      animate(portraitHinge, { rotation: e(0, f.portraitOpen ? -1.5 : 0, 0) });
      latch.visible = !f.portraitOpen;
      door.visible = !!f.portraitOpen;
      beyondLight.intensity = f.portraitOpen ? 3 : 0;
      reflection.visible = uvOn;
    },
    tick(t) {
      dust.rotation.y = Math.sin(t * 0.05) * 0.3;
      dust.position.y = Math.sin(t * 0.3) * 0.05;
      if (uvOn) uvGlow.intensity = 1.1 + Math.sin(t * 2) * 0.2;
      if (lampOn) lampLight.intensity = 6 + Math.sin(t * 17) * 0.05;
    },
  };
}
