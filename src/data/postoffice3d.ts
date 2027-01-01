import * as THREE from "three";
import type { View3D } from "../engine/types";
import { CLEAR_LAYER, halo } from "../engine/atmosphere";
import { paintClouds, panorama } from "../engine/outdoor";
import { archLeaf, dialWheels, doorKnob, Kit, moulding, picture, pipe, place, PROFILE, rod, rug as makeRug, stoneArch, turned, turnedLeg, wainscot } from "../engine/props";
import { bricks, planks, printed, seeded } from "../engine/surfaces";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, textTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { dial, envelope, flow, HANA_CELL, loaded, mark, MARKS, onScale, openCells, PIPES, pipeTurns, SACKS, sheet, stamp, STAMPS, view, weighed, wheelAt, WHEELS, WORD } from "./postoffice";
import { tone, vg } from "../engine/paint";

/**
 * 「구름 우체국」 3D 버전. 7m × 7m, 천장 3.2m.
 * 동쪽 창과 남쪽 구름 문은 정말로 뚫려 있고, 밖에는 구름 바다가 흘러간다.
 * 벽마다 그룹 하나 (벽 = z 0, 방 안쪽 = +z, 오른쪽 = +x).
 */
const HALF = 3.5;
const HEIGHT = 3.2;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
/** 벽 안 자리 → 방 전체 자리 */
const at = (wall: WallName, x: number, y: number, z: number) =>
  ({ north: v(x, y, z - HALF), south: v(-x, y, HALF - z), east: v(HALF - z, y, x), west: v(z - HALF, y, -x) })[wall];

const PAPERS = ["#ffffff", "#ffe6de", "#dfeeff", "#fff1c2", "#e4f7da"];

/** 무늬 좌표를 0~1 그대로 두는 도형 (봉투·그림판) */
function keepUv<T extends THREE.BufferGeometry>(g: T): T {
  g.userData.worldUv = true;
  return g;
}
const plane = (w: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const p = new THREE.Mesh(keepUv(new THREE.PlaneGeometry(w, h)), m);
  p.position.set(x, y, z);
  p.receiveShadow = true;
  return p;
};
const lump = (k: Kit, r: number, p: [number, number, number], s: [number, number, number], c?: string, rot?: [number, number, number], seg = 26) =>
  k.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), place(...p, rot).multiply(new THREE.Matrix4().makeScale(...s)), c);

/** 하늘색 벽지: 넓은 줄무늬 위에 구름과 봉투 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#8accf2";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#a6dbf8";
    for (const x of [0, 256]) g.fillRect(x, 0, 128, 512);
    g.fillStyle = "#d2effd";
    for (const x of [0, 128, 256, 384]) g.fillRect(x - 2, 0, 4, 512);
    const puff = (x: number, y: number) => {
      g.fillStyle = "#f3fbff";
      for (const [dx, dy, r] of [[-26, 0, 13], [-9, -9, 18], [12, -7, 16], [28, 1, 11], [0, 3, 15]]) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, 7);
        g.fill();
      }
      g.fillRect(x - 27, y + 2, 56, 11);
    };
    const mail = (x: number, y: number) => {
      g.fillStyle = "#fffaf0";
      g.strokeStyle = "#7fb4d2";
      g.lineWidth = 3;
      g.fillRect(x - 20, y - 13, 40, 26);
      g.strokeRect(x - 20, y - 13, 40, 26);
      g.beginPath();
      g.moveTo(x - 20, y - 13);
      g.lineTo(x, y + 3);
      g.lineTo(x + 20, y - 13);
      g.stroke();
    };
    for (const [x, y] of [[64, 70], [320, 70], [192, 326], [448, 326]]) puff(x, y);
    for (const [x, y] of [[192, 70], [448, 70], [64, 326], [320, 326]]) mail(x, y);
    for (const [x, y] of [[64, 198], [320, 198], [192, 454], [448, 454]]) mail(x, y);
    for (const [x, y] of [[192, 198], [448, 198], [64, 454], [320, 454]]) puff(x, y);
  });

/** 구름 바다가 끝없이 펼쳐진 하늘 */
const skyView = () =>
  canvasTexture(2048, 768, (g) => {
    const [W, H] = [2048, 768];
    const s = g.createLinearGradient(0, 0, 0, H);
    for (const [t, c] of [[0, "#4fa4e4"], [0.4, "#8fcdf3"], [0.62, "#d3ecf8"], [0.7, "#fff1d2"], [0.78, "#f2f6fa"], [1, "#ffffff"]] as [number, string][]) s.addColorStop(t, c);
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
    paintClouds(g, W, 190, 400, 9, 5, 1.2);
    paintClouds(g, W, 470, 520, 22, 12, 1.1);
    paintClouds(g, W, 540, 610, 20, 8, 1.5);
    paintClouds(g, W, 640, 760, 18, 21, 2.2);
  });

export function createPostoffice3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#a6d8f4");

  /* ───────── 재질 (같은 것은 하나만 만들어 나눠 쓴다) ───────── */
  const cream = mat("#ffeec9", { surface: "paint", roughness: 0.5 });
  const white = mat("#fffaf0", { surface: "paint", roughness: 0.5 });
  const oak = mat("#d6954f", { surface: "wood", roughness: 0.5, bump: 0.6 });
  const darkOak = mat("#a5672f", { surface: "wood", roughness: 0.6 });
  const brass = mat("#e2b450", { metalness: 0.85, roughness: 0.28 });
  const steel = mat("#c2d0da", { metalness: 0.75, roughness: 0.34 });
  const enamel = mat("#3f94dc", { surface: "paint", roughness: 0.32, metalness: 0.1 });
  const red = mat("#e2442f", { surface: "paint", roughness: 0.42 });
  const navy = mat("#2f4f8c", { surface: "cloth", roughness: 0.85 });
  const dark = mat("#22394e", { roughness: 0.6 });
  const glass = mat("#d8f1fb", { transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const art = (inner: string, box2: string, w: number, h: number, more: THREE.MeshStandardMaterialParameters = {}) => mat("#ffffff", { map: svgTexture(sheet(inner, box2), w, h), roughness: 0.7, ...more });

  /* ───────── 빛: 환한 하늘 + 남쪽 문 위에서 드는 해 ───────── */
  scene.add(new THREE.HemisphereLight("#f6fbff", "#f0e0c4", 1.65));
  const sun = new THREE.DirectionalLight("#ffe9bd", 3.2);
  sun.position.set(3.2, 9.4, 13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -5.2, right: 5.2, top: 5.2, bottom: -5.2, near: 4, far: 26 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun);

  /* ───────── 바깥: 하늘과 폭신한 구름 ───────── */
  scene.add(panorama(skyView(), { radius: 30, bottom: -13.5, height: 34, repeat: 2, turn: 1.2 }));
  const cloudMat = mat("#ffffff", { surface: false, roughness: 1, emissive: "#a9c4de", emissiveIntensity: 0.42 });
  const cloudShapes = [1, 2, 3].map((seed) => {
    const rnd = seeded(seed * 97);
    const k = new Kit();
    for (let i = 0; i < 11; i++) {
      const u = (i + 0.5) / 11 - 0.5;
      const r = 0.42 * (1 - Math.abs(u) * 1.1) + 0.14 + rnd() * 0.1;
      lump(k, r, [u * 2.5, r * 0.55 + rnd() * 0.12, (rnd() - 0.5) * 0.7], [1, 0.86, 1], undefined, undefined, 18);
    }
    const m = k.mesh(cloudMat);
    m.castShadow = m.receiveShadow = false;
    return m;
  });
  const drift: THREE.Mesh[] = [];
  const outside = new THREE.Group();
  scene.add(outside);
  {
    const rnd = seeded(41);
    const puff = (x: number, y: number, z: number, s: number) => {
      const c = new THREE.Mesh(cloudShapes[drift.length % 3].geometry, cloudMat);
      c.position.set(x, y, z);
      c.rotation.y = rnd() * 6;
      c.scale.setScalar(s);
      c.userData = { noPick: true, home: c.position.clone(), way: rnd() * 6 };
      outside.add(c);
      drift.push(c);
    };
    // 문 밖(남쪽 +z)과 창 밖(동쪽 +x)에만 둔다
    for (let i = 0; i < 9; i++) puff(-7 + i * 1.8 + rnd(), -1.35 - rnd() * 0.3, 7.6 + rnd() * 1.6, 1.25 + rnd() * 0.5);
    for (let i = 0; i < 7; i++) puff(-11 + i * 3.7 + rnd(), -0.9 + rnd() * 0.5, 12.5 + rnd() * 3, 1.9 + rnd() * 0.8);
    for (let i = 0; i < 5; i++) puff(7.2 + rnd() * 1.4, -0.6 - rnd() * 0.3, -5.4 + i * 2.5 + rnd(), 1.2 + rnd() * 0.5);
    for (let i = 0; i < 5; i++) puff(12.5 + rnd() * 3, -0.6 + rnd() * 0.8, -9 + i * 4.4 + rnd(), 1.8 + rnd() * 0.8);
    puff(9.2, 2.9, -2.6, 0.75);
    puff(-3.2, 4.4, 13, 0.95);
    puff(3.6, 3.3, 14.5, 0.8);
  }

  /* ───────── 바닥·천장·벽 ───────── */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), bricks({ tones: ["#fbeccb", "#9fd0ec"], gap: "#cdbf9f", brick: [0.5, 0.5], bond: false, checker: true, rough: 0.08, polish: 0.6, joint: 0.008, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#fff6e4", { surface: "plaster", roughness: 0.95, emissive: "#fff0d8", emissiveIntensity: 0.28 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 해를 막는 지붕 (보이지는 않고 그림자만 만든다)
  const roofShade = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.4, 0.1, HALF * 2 + 0.4), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  roofShade.position.y = HEIGHT + 0.12;
  roofShade.castShadow = true;
  roofShade.userData.noPick = true;
  scene.add(roofShade);
  const beams = new Kit();
  for (const x of [-2.1, -0.7, 0.7, 2.1]) beams.box(0.12, 0.1, HALF * 2, x, HEIGHT - 0.05, 0);
  scene.add(beams.mesh(cream));

  const paper = printed(wallpaper(), [1.5, 1.5], { relief: 0.25, roughness: 0.85, gloss: 0.2 });
  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    walls[name] = wallGroup(name, HALF);
    scene.add(walls[name]);
  }
  const { north, east, south, west } = walls;

  /** 빨강·하양 차양이 네 벽 위를 두른다 */
  const awnings = new Kit();
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const m = walls[name];
    m.updateMatrixWorld(true);
    const n = 20;
    const w = (HALF * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = -HALF + w * (i + 0.5);
      const c = i % 2 ? "#fff3df" : "#dc5545";
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0);
      s.lineTo(w / 2, 0);
      s.lineTo(w / 2, -0.1);
      s.absarc(0, -0.1, w / 2, 0, -Math.PI, true);
      awnings.add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 10 }), m.matrixWorld.clone().multiply(place(x, 2.98, 0.32)), c);
      awnings.add(new THREE.BoxGeometry(w, 0.012, 0.39), m.matrixWorld.clone().multiply(place(x, 3.085, 0.155, [0.58, 0, 0])), c);
    }
    awnings.add(new THREE.CylinderGeometry(0.022, 0.022, HALF * 2, 12), m.matrixWorld.clone().multiply(place(0, 2.985, 0.332, [0, 0, Math.PI / 2])), "#e8c878");
  }
  const awn = awnings.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.9 }));
  awn.userData.noPick = true;
  awn.castShadow = false;
  scene.add(awn);

  north.add(wallPiece(HALF * 2, HEIGHT, 0, HEIGHT / 2, paper), wainscot(HALF * 2, 0.9, 10, cream));
  west.add(wallPiece(HALF * 2, HEIGHT, 0, HEIGHT / 2, paper), wainscot(HALF * 2, 0.9, 10, cream));

  /* ───────── 유리관: 서·북·동 벽을 두르고, 속에서 편지가 날아다닌다 ───────── */
  const mailTex = svgTexture(sheet(envelope(50, 32, 98, 0, "#fff8e8", "#d9503f"), "0 0 100 64"), 256, 164);
  const mailMat = mat("#ffffff", { map: mailTex, vertexColors: true, roughness: 0.75 });
  const mailGeo = (w: number) => keepUv(new THREE.BoxGeometry(w, w * 0.64, 0.006));
  const tubeG = hotspot(new THREE.Group(), "tube");
  const Y = 2.62, B = 3.2;
  const path = new THREE.CatmullRomCurve3([v(-B, Y, 3.5), v(-B, Y, 1.5), v(-B, Y, -1.5), v(-B, Y, -2.72), v(-B + 0.14, Y, -B + 0.14), v(-2.72, Y, -B), v(-1, Y, -B), v(1, Y, -B), v(2.72, Y, -B), v(B - 0.14, Y, -B + 0.14), v(B, Y, -2.72), v(B, Y, -1.5), v(B, Y, 1.5), v(B, Y, 3.5)], false, "centripetal");
  const R = 0.095;
  tubeG.add(new THREE.Mesh(new THREE.TubeGeometry(path, 120, R, 18), glass));
  // 유리에 맺힌 밝은 줄 두 개. 관의 둥근 모양이 또렷해진다
  const gleam = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false });
  for (const [dy, inward, r0] of [[0.062, 0.066, 0.008], [-0.082, 0.04, 0.004]]) {
    const line = new THREE.CatmullRomCurve3(path.points.map((q) => v(q.x - Math.sign(q.x) * (Math.abs(q.x) > 3 ? inward : 0), Y + dy, q.z + (q.z < -3 ? inward : 0))), false, "centripetal");
    const m = new THREE.Mesh(new THREE.TubeGeometry(line, 110, r0, 6), gleam);
    m.userData.noPick = true;
    tubeG.add(m);
  }
  const rings = new Kit();
  for (let i = 0; i <= 14; i++) {
    const t = 0.006 + (i / 14) * 0.988;
    const p = path.getPointAt(t), d = path.getTangentAt(t);
    rings.add(new THREE.CylinderGeometry(R + 0.013, R + 0.013, 0.05, 22, 1, true), new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d), v(1, 1, 1)));
    if (i && i < 14) rings.add(rod([p.x, p.y + R, p.z], [p.x, 3.0, p.z], 0.009));
  }
  // 분류 기계로 내려가는 관
  const DROP = -0.27;
  tubeG.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.54, 20, 1, true).translate(DROP, 2.26, -B + 0.1), glass));
  for (const y of [2.52, 2.02]) rings.add(new THREE.CylinderGeometry(0.095, 0.095, 0.045, 22, 1, true), place(DROP, y, -B + 0.1));
  const ringMat = mat("#e2b450", { metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide });
  tubeG.add(rings.mesh(ringMat));
  scene.add(tubeG);
  const flyers = new THREE.InstancedMesh(keepUv(new THREE.BoxGeometry(0.17, 0.109, 0.005)), mat("#ffffff", { map: mailTex, roughness: 0.75 }), 17);
  flyers.frustumCulled = false;
  flyers.userData.noPick = true;
  flyers.layers.set(CLEAR_LAYER); // 움직이는 것이라 벽 그늘을 만들지 않는다
  for (let i = 0; i < 17; i++) flyers.setColorAt(i, new THREE.Color(PAPERS[i % 5]));
  scene.add(flyers);
  const [flyM, flyQ, flyQ2, flyS, side, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), v(1, 1, 1), v(1, 0, 0), v(0, 1, 0)];
  const [flyP, flyD] = [v(0, 0, 0), v(0, 0, 0)];
  const flyAll = (t: number) => {
    for (let i = 0; i < 17; i++) {
      if (i < 15) {
        const u = (i / 15 + t * 0.016) % 1;
        path.getPointAt(u, flyP);
        path.getTangentAt(u, flyD);
        flyQ.setFromUnitVectors(side, flyD);
        flyQ2.setFromAxisAngle(side, Math.sin(t * 1.3 + i * 2.1) * 0.5);
        flyP.y += Math.sin(t * 2 + i) * 0.012;
      } else {
        const u = ((i - 15) / 2 + t * 0.3) % 1;
        flyP.set(DROP, 2.5 - u * 0.5, -B + 0.1);
        flyQ.setFromAxisAngle(up, 0.4);
        flyQ2.setFromAxisAngle(v(0, 0, 1), Math.PI / 2 + Math.sin(t * 3 + i) * 0.2);
      }
      flyers.setMatrixAt(i, flyM.compose(flyP, flyQ.multiply(flyQ2), flyS));
    }
    flyers.instanceMatrix.needsUpdate = true;
  };
  flyAll(0);

  /* ═════════ 북쪽: 창구 ═════════ */
  const counter = new THREE.Group();
  const CX = -1.85;
  const cBody = new Kit();
  cBody.box(1.5, 0.86, 0.56, 0, 0.45, 0).box(1.56, 0.07, 0.6, 0, 0.035, 0);
  for (const x of [-0.5, 0, 0.5]) cBody.add(new THREE.BoxGeometry(0.36, 0.5, 0.02), place(x, 0.46, 0.284));
  counter.add(cBody.mesh(white));
  const cTrim = new Kit();
  for (const x of [-0.5, 0, 0.5]) cTrim.add(moulding(0.36, 0.5, PROFILE.bead, brass).geometry, place(x, 0.46, 0.291));
  counter.add(cTrim.mesh(oak), box(1.66, 0.055, 0.7, oak, 0, 0.9075, 0.01, 0.014));
  const badge = turned([[0.125, 0], [0.125, 0.012], [0.115, 0.02], [0, 0.02]], red, 32);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 0.46, 0.294);
  counter.add(badge, plane(0.15, 0.096, mat("#ffffff", { map: mailTex, roughness: 0.75 }), 0, 0.46, 0.316));
  counter.position.set(CX, 0, 0.44);
  north.add(counter);
  const TOP = 0.935;

  /* 펠리컨 우체국장 (앞 = +z, 발끝이 원점) */
  const bird = hotspot(new THREE.Group(), "pelican");
  const perch = new Kit();
  perch.add(rod([-0.36, 0.1, 0], [0.36, 0.1, 0], 0.02, 0.02, 14));
  for (const s of [-1, 1]) {
    perch.add(rod([s * 0.27, 0, 0], [s * 0.27, 0.1, 0], 0.013));
    perch.add(new THREE.CylinderGeometry(0.05, 0.055, 0.014, 20), place(s * 0.27, 0.007, 0));
    perch.add(new THREE.SphereGeometry(0.032, 16, 12), place(s * 0.37, 0.1, 0));
  }
  bird.add(perch.mesh(brass));
  const body = new THREE.Group();
  body.position.y = 0.115;
  const plume = new Kit();
  const W = "#ffffff", S1 = "#e6eef6", S2 = "#c3d0de";
  lump(plume, 0.2, [0, 0.27, -0.03], [0.98, 1.08, 1.22], W, [-0.28, 0, 0], 34);
  lump(plume, 0.15, [0, 0.31, 0.11], [1.02, 1.12, 0.86], W, undefined, 28);
  plume.add(pipe([[0, 0.37, 0.12], [0, 0.48, 0.19], [0, 0.6, 0.17], [0, 0.72, 0.11]], 0.074, 24, 18), null, W);
  lump(plume, 0.076, [0, 0.725, 0.11], [1, 1, 1], W);
  for (const s of [-1, 1]) {
    lump(plume, 0.17, [s * 0.18, 0.29, -0.05], [0.36, 0.86, 1.2], S1, [-0.42, s * 0.12, s * 0.14], 26);
    for (const [y, z, l] of [[0.23, -0.19, 0.15], [0.175, -0.2, 0.14], [0.285, -0.2, 0.13]]) lump(plume, l, [s * 0.185, y, z], [0.17, 0.24, 0.92], S2, [-0.42, s * 0.18, 0], 18);
    lump(plume, 0.075, [s * 0.09, 0.115, -0.01], [0.9, 1, 1], W, undefined, 18);
  }
  for (const a of [-0.36, 0, 0.36]) lump(plume, 0.13, [a * 0.16, 0.185, -0.3], [0.32, 0.16, 1], a ? S2 : S1, [-0.18, a, 0], 18);
  body.add(plume.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.82 })));
  const feet = new Kit();
  for (const s of [-1, 1]) {
    feet.add(rod([s * 0.085, 0.09, 0], [s * 0.085, 0.01, 0.01], 0.014));
    for (const a of [-0.45, 0, 0.45]) feet.add(new THREE.ConeGeometry(0.02, 0.1, 10), place(s * 0.085 + Math.sin(a) * 0.05, 0.005, 0.035 + Math.cos(a) * 0.03, [Math.PI / 2, 0, -a]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.55)));
  }
  body.add(feet.mesh(mat("#f39a34", { roughness: 0.55 })));
  const bow = new Kit();
  for (const s of [-1, 1]) bow.add(new THREE.ConeGeometry(0.043, 0.085, 18), place(s * 0.045, 0.545, 0.262, [0, 0, s * Math.PI * 0.5]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.5)));
  bow.add(new THREE.SphereGeometry(0.02, 14, 10), place(0, 0.545, 0.27));
  body.add(bow.mesh(red));
  const head = new THREE.Group();
  head.position.set(0, 0.725, 0.11);
  const skull = new Kit();
  lump(skull, 0.1, [0, 0.045, 0.015], [0.94, 0.98, 1.05], W, undefined, 30);
  for (const s of [-1, 1]) lump(skull, 0.022, [s * 0.075, 0.012, 0.072], [0.6, 0.8, 0.9], "#ffc9ba", undefined, 14);
  head.add(skull.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.8 })));
  const bill = new Kit();
  // 위 부리: 길고 납작하며 끝이 살짝 굽는다. 아래는 축 늘어진 주머니
  bill.add(new THREE.CylinderGeometry(0.02, 0.066, 0.36, 24), place(0, 0.026, 0.262, [Math.PI / 2 + 0.03, 0, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.52)), "#f27a1a");
  lump(bill, 0.023, [0, 0.013, 0.442], [0.86, 0.8, 1], "#dd6210", undefined, 16);
  lump(bill, 0.1, [0, -0.026, 0.215], [0.56, 0.7, 1.72], "#ffab2e", [0.1, 0, 0], 28);
  head.add(bill.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.42 })));
  // 모자
  const capG = (scale: number) => {
    const g = new THREE.Group();
    const cap = turned([[0.098, 0], [0.104, 0.012], [0.1, 0.04], [0.122, 0.075], [0.126, 0.09], [0.1, 0.108], [0, 0.116]], navy, 32);
    const band = turned([[0.1055, 0.006], [0.107, 0.012], [0.105, 0.034], [0.1, 0.036]], mat("#1c3264", { roughness: 0.6 }), 32);
    const visor = new Kit();
    visor.add(new THREE.CylinderGeometry(0.1, 0.112, 0.012, 28, 1, false, -1.05, 2.1), place(0, 0.004, 0.034, [0.24, 0, 0]));
    const pin = turned([[0.022, 0], [0.022, 0.006], [0.018, 0.012], [0, 0.012]], brass, 20);
    pin.rotation.x = Math.PI / 2 - 0.12;
    pin.position.set(0, 0.058, 0.106);
    g.add(cap, band, visor.mesh(mat("#1a2c54", { roughness: 0.35 })), pin);
    g.scale.setScalar(scale);
    return g;
  };
  const cap = capG(1);
  cap.position.set(0.004, 0.098, 0.004);
  cap.rotation.set(-0.1, 0, -0.08);
  head.add(cap);
  const eyesOpen = new THREE.Group();
  const eyeW = new Kit(), eyeB = new Kit(), eyeS = new Kit(), lid = new Kit();
  for (const s of [-1, 1]) {
    eyeW.add(new THREE.SphereGeometry(0.029, 20, 14), place(s * 0.058, 0.062, 0.078));
    eyeB.add(new THREE.SphereGeometry(0.0165, 16, 12), place(s * 0.0625, 0.063, 0.0945));
    eyeS.add(new THREE.SphereGeometry(0.0055, 10, 8), place(s * 0.0605 + 0.004, 0.071, 0.109));
    lid.add(new THREE.TorusGeometry(0.024, 0.0055, 8, 16, Math.PI), place(s * 0.068, 0.062, 0.086, [0, s * 0.55, Math.PI]));
  }
  eyesOpen.add(eyeW.mesh(mat("#ffffff", { roughness: 0.25, surface: false })), eyeB.mesh(mat("#1c2a40", { roughness: 0.15, surface: false })), eyeS.mesh(new THREE.MeshBasicMaterial({ color: "#ffffff" })));
  const eyesShut = lid.mesh(mat("#35465e", { roughness: 0.6, surface: false }));
  head.add(eyesOpen, eyesShut);
  body.add(head);
  bird.add(body, hitBox(0.62, 1.05, 0.5, 0.06, 0.52, 0.06));
  bird.position.set(CX + 0.02, TOP, 0.36);
  bird.scale.setScalar(1.08);
  body.rotation.y = 0.95;
  north.add(bird);
  // 잠꼬대 Z
  const zTex = canvasTexture(96, 96, (g) => {
    g.font = "bold 84px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 14;
    g.strokeStyle = "#ffffff";
    g.fillStyle = "#3a62ae";
    g.lineJoin = "round";
    g.strokeText("Z", 48, 52);
    g.fillText("Z", 48, 52);
  });
  const zs = [0, 1, 2].map((i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false }));
    s.raycast = () => {};
    s.position.set(CX + 0.3 + i * 0.13, 2.02 + i * 0.13, 0.55);
    s.scale.setScalar(0.12 + i * 0.045);
    north.add(s);
    return s;
  });

  /* 종 */
  const bell = hotspot(new THREE.Group(), "bell");
  const bellDome = turned([[0.088, 0.03], [0.094, 0.03], [0.09, 0.052], [0.078, 0.09], [0.05, 0.118], [0.022, 0.128], [0.018, 0.142], [0, 0.142]], brass, 32);
  const bellKnob = turned([[0.007, 0.138], [0.007, 0.146], [0.013, 0.152], [0.018, 0.165], [0.013, 0.177], [0, 0.182]], brass, 18);
  bell.add(turned([[0.108, 0], [0.108, 0.016], [0.1, 0.024], [0, 0.024]], darkOak, 32), bellDome, bellKnob, hitBox(0.26, 0.24, 0.26, 0, 0.1, 0));
  bell.position.set(CX + 0.62, TOP, 0.56);
  bell.scale.setScalar(1.25);
  north.add(bell);

  /* 장부 */
  const ledger = hotspot(new THREE.Group(), "ledger");
  const rest = new Kit();
  rest.box(0.36, 0.02, 0.27, 0, 0.09, 0, undefined, [0.62, 0, 0]).box(0.36, 0.03, 0.02, 0, 0.025, 0.125).box(0.03, 0.15, 0.14, -0.12, 0.07, -0.06).box(0.03, 0.15, 0.14, 0.12, 0.07, -0.06);
  ledger.add(rest.mesh(darkOak));
  const shut = new THREE.Group();
  shut.add(box(0.3, 0.05, 0.22, mat("#b04a3e", { surface: "leather", roughness: 0.55 }), 0, 0, 0, 0.006), box(0.288, 0.036, 0.222, mat("#fbf0d6", { surface: "paper" }), 0.008, 0, 0.002));
  const label = plane(0.18, 0.08, mat("#ffffff", { map: textTexture("장부", 256, 114, { bg: "#fff4d8", color: "#4a3018", font: "bold 76px sans-serif" }), roughness: 0.8 }), 0, 0.0265, 0.01);
  label.rotation.x = -Math.PI / 2;
  shut.add(label);
  const wide = new THREE.Group();
  const lines = art(`<rect width="200" height="140" fill="#fffaf0"/><path d="M100 0V140" stroke="#cbb98f" stroke-width="3"/><g stroke="#8a98ba" stroke-width="3">${Array.from({ length: 7 }, (_, i) => `<path d="M14 ${20 + i * 16}H${i === 6 ? 60 : 88}M114 ${20 + i * 16}H${i === 4 ? 160 : 188}"/>`).join("")}</g><rect x="112" y="108" width="78" height="20" fill="#ffe28a"/>`, "0 0 200 140", 512, 358);
  wide.add(box(0.44, 0.016, 0.24, mat("#b04a3e", { surface: "leather", roughness: 0.55 }), 0, -0.012, 0, 0.005), box(0.42, 0.024, 0.226, mat("#fbf0d6", { surface: "paper" }), 0, 0.004, 0, 0.005));
  const spread = plane(0.41, 0.22, lines, 0, 0.0168, 0);
  spread.rotation.x = -Math.PI / 2;
  const lastMail = new THREE.Group();
  const lastEnv = plane(0.17, 0.109, art(envelope(50, 32, 98, 0, "#e2eefb", "#2f4f86"), "0 0 100 64", 256, 164), 0.1, 0.03, -0.03);
  lastEnv.rotation.set(-Math.PI / 2, 0, 0.2);
  const lastGlow = halo("#ffe08a", 0.42, 0.55);
  lastGlow.position.set(0.1, 0.05, -0.03);
  lastMail.add(lastEnv, lastGlow);
  wide.add(spread, lastMail);
  for (const g of [shut, wide]) {
    g.position.set(0, 0.127, 0.005);
    g.rotation.x = 0.62;
    ledger.add(g);
  }
  ledger.add(hitBox(0.46, 0.3, 0.32, 0, 0.14, 0));
  ledger.position.set(CX - 0.56, TOP, 0.56);
  ledger.rotation.y = 0.22;
  north.add(ledger);

  /* ═════════ 북쪽: 분류 기계 ═════════ */
  const MX = 0.2, MZ = 0.42, MD = 0.62, FRONT = MZ + MD / 2;
  const machine = hotspot(new THREE.Group(), "machine");
  machine.position.set(MX, 0, 0);
  const shell = box(1.9, 1.66, MD, enamel, 0, 0.95, MZ, 0.07);
  machine.add(shell);
  const feetK = new Kit();
  for (const x of [-0.78, 0.78]) for (const z of [MZ - 0.2, MZ + 0.2]) feetK.box(0.16, 0.13, 0.14, x, 0.065, z);
  machine.add(feetK.mesh(dark));
  const gilt = new Kit();
  // 테 두른 쇠띠와 나사
  gilt.box(1.916, 0.035, MD + 0.016, 0, 0.27, MZ).box(1.916, 0.02, MD + 0.012, 0, 0.8, MZ);
  gilt.add(new THREE.LatheGeometry([[0.2, 0], [0.2, 0.02], [0.17, 0.05], [0.105, 0.14], [0.1, 0.22], [0.095, 0.24]].map(([r, y]) => new THREE.Vector2(r, y)), 32), place(DROP - MX, 1.775, 0.4));
  for (const x of [-0.88, 0.88]) for (const y of [0.35, 0.72, 0.88, 1.68]) gilt.add(new THREE.SphereGeometry(0.018, 12, 8), place(x, y, FRONT));
  machine.add(gilt.mesh(brass));
  const nameplate = art(`<rect x="3" y="3" width="394" height="62" rx="31" fill="#fff6e0" stroke="#b98a34" stroke-width="6"/><text x="200" y="47" font-size="37" font-weight="bold" text-anchor="middle" fill="#33426a">편지 분류 기계</text>`, "0 0 400 68", 800, 136, { transparent: true });
  machine.add(plane(0.86, 0.146, nameplate, 0, 1.655, FRONT + 0.004));
  // 유리 속 관들
  const CELL = 0.205, PX = -0.46, PY = 1.225;
  machine.add(box(CELL * 4 + 0.02, CELL * 3 + 0.02, 0.012, dark, PX, PY, FRONT), moulding(CELL * 4, CELL * 3, PROFILE.plain, brass, false, 1.15).translateX(PX).translateY(PY).translateZ(FRONT));
  const pipeOff = mat("#bfe4f8", { surface: false, vertexColors: true, roughness: 0.2, metalness: 0.1 });
  const pipeOn = mat("#ffbe1f", { surface: false, vertexColors: true, roughness: 0.3, emissive: "#ff8400", emissiveIntensity: 0.32 });
  const pipeGeo = (type: "I" | "L") => {
    const k = new Kit();
    const h = CELL / 2;
    if (type === "I") k.add(new THREE.CylinderGeometry(0.037, 0.037, CELL, 18, 1, true), place(0, 0, 0, [0, 0, Math.PI / 2]));
    else k.add(new THREE.TorusGeometry(h, 0.037, 14, 18, Math.PI / 2), place(h, h, 0, [0, 0, Math.PI]));
    for (const [x, y, r] of type === "I" ? [[-h + 0.01, 0, Math.PI / 2], [h - 0.01, 0, Math.PI / 2]] : [[0, h - 0.01, 0], [h - 0.01, 0, Math.PI / 2]]) k.add(new THREE.CylinderGeometry(0.044, 0.044, 0.02, 18), place(x, y, 0, [0, 0, r]), "#d9a03a");
    return k.mesh(pipeOff).geometry;
  };
  const shapes = { I: pipeGeo("I"), L: pipeGeo("L") };
  const pipes = PIPES.map((t, i) => {
    const m = new THREE.Mesh(shapes[t], pipeOff);
    m.position.set(PX + ((i % 4) - 1.5) * CELL, PY + (1 - Math.floor(i / 4)) * CELL, FRONT + 0.045);
    machine.add(m);
    return m;
  });
  const pane = plane(CELL * 4, CELL * 3, mat("#e8f7ff", { transparent: true, opacity: 0.12, roughness: 0.05 }), PX, PY, FRONT + 0.092);
  pane.userData.noPick = true;
  machine.add(pane);
  // 손잡이 구멍과 파란 손잡이
  const socket = turned([[0.112, 0], [0.112, 0.018], [0.1, 0.03], [0.055, 0.03], [0.05, 0.012], [0, 0.012]], dark, 32);
  socket.rotation.x = Math.PI / 2;
  socket.position.set(PX, 0.535, FRONT);
  const bolt = box(0.05, 0.05, 0.05, steel, PX, 0.535, FRONT + 0.025, 0.005);
  const chip = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.008, 8, 20, 1.3), mat("#3f7be0", { roughness: 0.5 }));
  chip.rotation.z = 1.9;
  chip.position.set(PX, 0.535, FRONT + 0.024);
  machine.add(socket, bolt, chip);
  const valve = new THREE.Group();
  const wheel = new Kit();
  wheel.add(new THREE.TorusGeometry(0.105, 0.019, 14, 40));
  for (const a of [0, Math.PI / 3, (Math.PI * 2) / 3]) wheel.add(rod([Math.cos(a) * -0.1, Math.sin(a) * -0.1, 0], [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0], 0.0115));
  wheel.add(new THREE.SphereGeometry(0.032, 20, 14), place(0, 0, 0.008));
  valve.add(wheel.mesh(mat("#3a7ce6", { surface: "paint", roughness: 0.28 })));
  valve.position.set(PX, 0.535, FRONT + 0.075);
  machine.add(valve);
  // 바람 구멍·바늘 시계·등
  const vents = new Kit();
  for (let i = 0; i < 5; i++) vents.box(0.24, 0.022, 0.012, -0.08, 0.43 + i * 0.052, FRONT + 0.002);
  machine.add(vents.mesh(dark));
  const gauge = new THREE.Group();
  const gaugeRim = turned([[0.118, 0], [0.122, 0.02], [0.112, 0.034], [0.1, 0.026]], brass, 36);
  gaugeRim.rotation.x = Math.PI / 2;
  const gaugeFace = new THREE.Mesh(keepUv(new THREE.CircleGeometry(0.106, 36)), art(`<rect width="100" height="100" fill="#fffaf0"/><path d="M22 66A32 32 0 1 1 78 66" fill="none" stroke="#7cc47e" stroke-width="7"/><path d="M22 66A32 32 0 0 1 24 32" fill="none" stroke="#e0705e" stroke-width="7"/>`, "0 0 100 100", 256, 256));
  gaugeFace.position.z = 0.016;
  const needle = new THREE.Group();
  needle.add(box(0.012, 0.085, 0.006, red, 0, 0.03, 0.024));
  gauge.add(gaugeRim, gaugeFace, needle);
  gauge.position.set(0.29, 0.535, FRONT);
  machine.add(gauge);
  const lampRim = turned([[0.075, 0], [0.075, 0.018], [0.058, 0.026]], brass, 28);
  lampRim.rotation.x = Math.PI / 2;
  lampRim.position.set(0.66, 0.535, FRONT);
  const lampMats = [["#a56a62", "#3a1410", 0.2], ["#ffb51f", "#ff9000", 0.6], ["#2fc64c", "#0fae34", 0.6]].map(([c, em, k]) => mat(c as string, { emissive: em as string, emissiveIntensity: k as number, roughness: 0.25 }));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 16), lampMats[0]);
  lamp.position.set(0.66, 0.535, FRONT + 0.014);
  const lampGlow = halo("#fff0b0", 0.42, 0.28);
  lampGlow.position.set(0.66, 0.535, FRONT + 0.05);
  machine.add(lampRim, lamp, lampGlow);
  // 편지가 미끄러져 나오는 길
  const chute = new Kit();
  chute.box(0.42, 0.016, 0.34, 1.1, 0.74, MZ, undefined, [0, 0, -0.62]).box(0.42, 0.09, 0.014, 1.1, 0.78, MZ - 0.17, undefined, [0, 0, -0.62]).box(0.42, 0.09, 0.014, 1.1, 0.78, MZ + 0.17, undefined, [0, 0, -0.62]);
  machine.add(chute.mesh(steel));
  north.add(machine);

  // 화면
  const screen = hotspot(new THREE.Group(), "screen");
  screen.position.set(MX + 0.5, 0, 0);
  screen.add(box(0.72, 0.46, 0.05, white, 0, 1.32, FRONT + 0.012, 0.02));
  const lcd = (inner: string, glow: number) => {
    const map = svgTexture(sheet(inner, "0 0 300 180"), 600, 360);
    return plane(0.62, 0.372, mat("#ffffff", { map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow, roughness: 0.3 }), 0, 1.32, FRONT + 0.039);
  };
  const green = () => `<rect width="300" height="180" fill="${vg("#1c6a5a", "#2a8c76")}"/><g stroke="#4ab09a" stroke-width="1" opacity=".5">${Array.from({ length: 11 }, (_, i) => `<path d="M0 ${i * 18}H300"/>`).join("")}</g>`;
  const lcds = [
    lcd(`<rect width="300" height="180" fill="${vg("#1a2833", "#2b3d4c")}"/><path d="M60 180L150 0H200L110 180Z" fill="#fff" opacity=".07"/>`, 0.1),
    lcd(`${green()}<text x="150" y="88" font-size="66" font-weight="bold" text-anchor="middle" fill="#8affc0">H → H</text><text x="150" y="146" font-size="36" font-weight="bold" text-anchor="middle" fill="#ffd27a">누구…?</text>`, 0.75),
    lcd(`${green()}<text x="150" y="86" font-size="50" font-weight="bold" text-anchor="middle" fill="#ffe9a0">하나 → 하루</text>${mark("heart", 150, 132, 25, "#ff9aa8")}`, 0.75),
  ];
  screen.add(...lcds);
  const drums = [["", "", "", ""], ["?", "?", "?", "?"], ["하", "나", "하", "루"]].map((c) => {
    const d = dialWheels(c, 0.15, brass, { ink: "#33426a" });
    d.position.set(0, 0.955, FRONT + 0.012);
    screen.add(d);
    return d;
  });
  screen.add(hitBox(0.74, 0.76, 0.12, 0, 1.2, FRONT + 0.03));
  north.add(screen);

  /* 편지 통과 편지 산 */
  const BX = 1.86, BZ = 0.52;
  const bin = hotspot(new THREE.Group(), "letters");
  bin.position.set(BX, 0, BZ);
  const slats = new Kit();
  for (let i = 0; i < 3; i++) {
    const y = 0.09 + i * 0.15;
    const w = 0.86 + i * 0.03;
    for (const s of [-1, 1]) slats.box(w, 0.135, 0.022, 0, y, s * (0.27 + i * 0.008)).box(0.022, 0.135, 0.54, s * (w / 2 - 0.01), y, 0);
  }
  slats.box(0.84, 0.02, 0.52, 0, 0.03, 0);
  bin.add(slats.mesh(oak));
  const rim = new Kit();
  for (const s of [-1, 1]) rim.box(1.0, 0.045, 0.05, 0, 0.475, s * 0.292).box(0.05, 0.045, 0.6, s * 0.475, 0.475, 0);
  bin.add(rim.mesh(darkOak));
  const tags = ["편지 통", "하루에게"].map((t) => {
    const p = plane(0.42, 0.15, mat("#ffffff", { map: textTexture(t, 420, 150, { bg: "#fff6e0", color: "#33426a", font: "bold 84px sans-serif" }), roughness: 0.8 }), 0, 0.25, 0.296);
    bin.add(p);
    return p;
  });
  /** 봉투로 덮인 언덕. 겉면을 따라 비스듬히 눕힌다 */
  const heap = (n: number, rx: number, ry: number, rz: number, y0: number, seed: number) => {
    const rnd = seeded(seed);
    const k = new Kit();
    for (let i = 0; i < n; i++) {
      const h = 1 - ((i + 0.5) / n) * 0.98;
      const a = i * 2.39996 + rnd() * 0.4;
      const s = Math.sqrt(1 - h * h);
      const nrm = v((Math.cos(a) * s) / rx, h / ry, (Math.sin(a) * s) / rz).normalize();
      nrm.x += (rnd() - 0.5) * 0.7;
      nrm.z += (rnd() - 0.5) * 0.7;
      const q = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), nrm.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), (rnd() - 0.5) * 1.6));
      k.add(mailGeo(0.19 + rnd() * 0.04), new THREE.Matrix4().compose(v(Math.cos(a) * s * rx, y0 + h * ry, Math.sin(a) * s * rz), q, v(1, 1, 1)), PAPERS[Math.floor(rnd() * 5)]);
    }
    return k.mesh(mailMat);
  };
  const core = (rx: number, ry: number, rz: number, y0: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat("#d8c8a4", { surface: "paper", roughness: 1 }));
    m.scale.set(rx, ry, rz);
    m.position.y = y0;
    return m;
  };
  const jumble = new THREE.Group();
  jumble.add(heap(30, 0.4, 0.13, 0.22, 0.43, 5), core(0.38, 0.09, 0.2, 0.43));
  const mountain = new THREE.Group();
  mountain.add(heap(120, 0.42, 0.86, 0.26, 0.44, 11), core(0.38, 0.78, 0.22, 0.44));
  const spill = new Kit();
  for (const [x, z, r, c] of [[-0.42, 0.44, 0.3, 1], [0.18, 0.5, -0.5, 2], [0.5, 0.4, 0.9, 3], [-0.12, 0.62, 1.2, 0]]) spill.add(mailGeo(0.2), place(x, 0.012, z, [-Math.PI / 2, 0, r]), PAPERS[c]);
  mountain.add(spill.mesh(mailMat));
  const mountGlow = halo("#fff0b8", 1.9, 0.32);
  mountGlow.position.set(0, 0.9, 0.1);
  mountain.add(mountGlow);
  bin.add(jumble, mountain, hitBox(1.0, 0.62, 0.66, 0, 0.31, 0));
  north.add(bin);

  /* ═════════ 서쪽: 편지 선반 ═════════ */
  const shelf = hotspot(new THREE.Group(), "boxes");
  const SW = 2.34, SD = 0.36, X0 = -SW / 2 + 0.4, CW = 0.47, CH = 0.56, Y0 = 0.13;
  shelf.position.set(0.28, 0, 0);
  const frameK = new Kit();
  frameK.box(SW, 2.18, 0.03, 0, 1.1, 0.02);
  for (const x of [-SW / 2 + 0.02, SW / 2 - 0.02]) frameK.box(0.04, 2.18, SD, x, 1.09, SD / 2);
  frameK.box(SW, 0.12, SD, 0, 0.06, SD / 2);
  for (let r = 0; r <= 3; r++) frameK.box(r === 3 ? SW : CW * 4 + 0.03, 0.03, SD - 0.01, r === 3 ? 0 : X0 + CW * 2, Y0 + r * CH, SD / 2);
  for (let c = 0; c <= 4; c++) frameK.box(0.028, CH * 3, SD - 0.012, X0 + c * CW, Y0 + CH * 1.5, SD / 2);
  frameK.box(0.36, CH * 3, 0.02, -SW / 2 + 0.2, Y0 + CH * 1.5, SD - 0.03).box(SW - 0.04, 0.36, 0.02, 0, 2.0, SD - 0.03);
  shelf.add(frameK.mesh(oak));
  const crown = new Kit();
  crown.box(SW + 0.14, 0.05, SD + 0.09, 0, 2.21, SD / 2 + 0.03).box(SW + 0.07, 0.035, SD + 0.05, 0, 2.17, SD / 2 + 0.015).box(SW + 0.05, 0.05, SD + 0.03, 0, 0.025, SD / 2 + 0.01);
  shelf.add(crown.mesh(darkOak));
  // 위: 도장 모양 / 왼쪽: 우표 그림 (글자도 함께)
  shelf.add(plane(CW * 4, 0.3, art(`<rect width="640" height="102" fill="#e2b57c"/>${MARKS.map((m, i) => `<circle cx="${52 + i * 160}" cy="51" r="39" fill="#fff8e6" stroke="#7a5424" stroke-width="4"/>${mark(m, 52 + i * 160, 51, 25, "#3f5490")}<text x="${119 + i * 160}" y="62" font-size="${WORD[m].length > 1 ? 27 : 32}" font-weight="bold" text-anchor="middle" fill="#4a3018">${WORD[m]}</text>`).join("")}`, "0 0 640 102", 1280, 204), X0 + CW * 2, 2.0, SD - 0.018));
  shelf.add(plane(0.34, CH * 3, art(`<rect width="68" height="336" fill="#e2b57c"/>${STAMPS.map((p, i) => `${stamp(p, 8, 12 + i * 112, 52, 62)}<text x="34" y="${98 + i * 112}" font-size="${WORD[p].length > 1 ? 19 : 21}" font-weight="bold" text-anchor="middle" fill="#4a3018">${WORD[p]}</text>`).join("")}`, "0 0 68 336", 256, 1264), -SW / 2 + 0.2, Y0 + CH * 1.5, SD - 0.018));
  const cellAt = (i: number) => [X0 + (i % 4) * CW, Y0 + (2 - Math.floor(i / 4)) * CH] as const;
  const doorMat = mat("#ffffff", { surface: "paint", vertexColors: true, roughness: 0.42 });
  const doors = Array.from({ length: 12 }, (_, i) => {
    const k = new Kit();
    const [w, h] = [CW - 0.035, CH - 0.035];
    k.box(w, h, 0.02, w / 2, h / 2, 0, "#4fa2e0").box(w - 0.1, h - 0.1, 0.014, w / 2, h / 2, 0.01, "#74bbee");
    k.box(0.2, 0.075, 0.008, w / 2, h * 0.7, 0.018, "#fff8e6").box(0.13, 0.008, 0.004, w / 2, h * 0.7, 0.0225, "#a8b4c0");
    k.add(new THREE.SphereGeometry(0.02, 14, 10), place(w / 2, h * 0.32, 0.034), "#e2b04a").add(new THREE.CylinderGeometry(0.012, 0.016, 0.02, 12), place(w / 2, h * 0.32, 0.022, [Math.PI / 2, 0, 0]), "#c08a30");
    const d = k.mesh(doorMat);
    const [x, y] = cellAt(i);
    d.position.set(x + 0.018, y + 0.018, SD + 0.002);
    shelf.add(d);
    return d;
  });
  // 칸 속: 남의 편지 몇 통과 하나의 편지 묶음
  const inside = new Kit();
  for (const i of [0, 2, 4, 5, 7, 8, 10, 11].filter((i) => i !== HANA_CELL)) {
    const [x, y] = cellAt(i);
    inside.add(mailGeo(0.24), place(x + CW / 2, y + 0.1, 0.22, [-0.35, 0, ((i * 37) % 7) * 0.05 - 0.15]), i % 2 ? "#f0dcc0" : "#fff6e4");
  }
  const bundle = new Kit();
  const [hx, hy] = cellAt(HANA_CELL);
  for (let i = 0; i < 9; i++) bundle.add(mailGeo(0.31), place(hx + CW / 2, hy + 0.13, 0.13 + i * 0.017, [-0.1, 0, ((i * 53) % 9) * 0.012 - 0.05]), PAPERS[i % 5]);
  shelf.add(inside.mesh(mailMat), bundle.mesh(mailMat));
  const ribbon = new Kit();
  ribbon.box(0.022, 0.215, 0.172, hx + CW / 2, hy + 0.13, 0.2, undefined, [-0.1, 0, 0]);
  for (const s of [-1, 1]) ribbon.add(new THREE.TorusGeometry(0.026, 0.008, 8, 18), place(hx + CW / 2 + s * 0.028, hy + 0.15, 0.288, [0, 0, s * 0.5]).multiply(new THREE.Matrix4().makeScale(1.2, 0.8, 1)));
  shelf.add(ribbon.mesh(red));
  const cellGlow = halo("#ffe49a", 0.62, 0.55);
  cellGlow.position.set(hx + CW / 2, hy + 0.2, 0.36);
  shelf.add(cellGlow, hitBox(SW, 2.2, SD, 0, 1.1, SD / 2));
  west.add(shelf);

  /* 돋보기 탁자 */
  const TX = -1.98;
  const deskG = new THREE.Group();
  deskG.position.set(TX, 0, 0.42);
  deskG.add(box(1.28, 0.045, 0.56, oak, 0, 0.8, 0, 0.012), box(1.12, 0.1, 0.42, cream, 0, 0.73, 0));
  for (const x of [-0.54, 0.54]) for (const z of [-0.2, 0.2]) {
    const leg = turnedLeg(0.7, 0.036, oak);
    leg.position.set(x, 0, z);
    deskG.add(leg);
  }
  west.add(deskG);
  const DY = 0.823;
  const lens = hotspot(new THREE.Group(), "lens");
  lens.add(turned([[0, 0], [0.15, 0], [0.155, 0.014], [0.13, 0.03], [0.04, 0.045], [0.022, 0.07], [0.02, 0.17], [0.03, 0.185], [0, 0.19]], brass, 32));
  const loupe = new THREE.Group();
  loupe.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 16, 48), brass));
  const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, 0.374), mat("#d4f0fc", { transparent: true, opacity: 0.42, roughness: 0.03, metalness: 0.2 }));
  lensGlass.rotation.x = Math.PI / 2;
  lensGlass.position.z = -0.46;
  const shine = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 24, 0.9), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }));
  shine.rotation.z = 1.9;
  shine.position.z = 0.032;
  shine.userData.noPick = true;
  loupe.add(lensGlass, shine);
  loupe.position.y = 0.375;
  loupe.rotation.x = -0.12;
  lens.add(loupe, hitBox(0.42, 0.6, 0.2, 0, 0.3, 0));
  lens.position.set(TX - 0.3, DY, 0.4);
  lens.rotation.y = 0.24;
  west.add(lens);
  const album = hotspot(new THREE.Group(), "stampBook");
  const cover = new THREE.Group();
  cover.add(box(0.34, 0.42, 0.05, mat("#4a7cc4", { surface: "leather", roughness: 0.5 }), 0, 0.21, 0, 0.008), box(0.325, 0.4, 0.052, mat("#fbf0d6", { surface: "paper" }), 0.01, 0.21, 0));
  cover.add(plane(0.3, 0.37, art(`<rect width="150" height="185" fill="#4a7cc4"/><rect x="6" y="6" width="138" height="173" fill="none" stroke="#e8c060" stroke-width="3"/><rect x="24" y="20" width="102" height="36" rx="5" fill="#fff6e0"/><text x="75" y="47" font-size="25" font-weight="bold" text-anchor="middle" fill="#33426a">우표 책</text>${stamp("forest", 22, 76, 46, 56)}${stamp("mountain", 82, 98, 46, 56)}`, "0 0 150 185", 450, 555), 0, 0.21, 0.0265));
  cover.rotation.x = -0.24;
  album.add(cover, box(0.2, 0.02, 0.2, darkOak, 0, 0.01, -0.04), box(0.03, 0.3, 0.02, darkOak, 0, 0.15, -0.13), hitBox(0.38, 0.46, 0.24, 0, 0.23, -0.03));
  album.position.set(TX + 0.32, DY, 0.42);
  album.rotation.y = 0.16;
  west.add(album);
  const poster = hotspot(new THREE.Group(), "poster");
  poster.add(picture(1.02, 0.42, art(`<rect width="400" height="165" fill="${vg("#fffaf0", "#f6e8cc")}"/><text x="200" y="76" font-size="39" font-weight="bold" text-anchor="middle" fill="#d2483a">편지는 꼭 도착합니다</text><text x="200" y="124" font-size="29" font-weight="bold" text-anchor="middle" fill="#33426a">(조금 늦더라도)</text>`, "0 0 400 165", 1000, 412), oak, PROFILE.plain));
  poster.position.set(TX, 1.98, 0);
  west.add(poster);

  /* 모자와 편지 가방 */
  const hats = hotspot(new THREE.Group(), "hats");
  const pegs = new Kit();
  hats.add(box(1.0, 0.13, 0.03, oak, 0, 1.9, 0.015, 0.008));
  for (const x of [-0.28, 0.26]) pegs.add(pipe([[x, 1.9, 0.03], [x, 1.885, 0.1], [x, 1.91, 0.145], [x, 1.95, 0.15]], 0.011, 16, 8)).add(new THREE.SphereGeometry(0.02, 12, 10), place(x, 1.955, 0.15));
  hats.add(pegs.mesh(brass));
  const cap2 = capG(1.55);
  cap2.position.set(-0.28, 1.72, 0.14);
  cap2.rotation.set(0.55, 0, 0.06);
  hats.add(cap2);
  const plumeBit = new Kit();
  lump(plumeBit, 0.06, [-0.16, 1.9, 0.17], [0.32, 1, 0.12], "#ffffff", [0.1, 0, -0.5], 14);
  hats.add(plumeBit.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.9 })));
  const bagMat = mat("#b9763c", { surface: "leather", roughness: 0.5 });
  const bag = new Kit();
  bag.box(0.46, 0.36, 0.13, 0.26, 1.16, 0.09).add(pipe([[0.07, 1.3, 0.09], [0.12, 1.6, 0.11], [0.25, 1.925, 0.13], [0.39, 1.6, 0.11], [0.45, 1.3, 0.09]], 0.014, 40, 8));
  hats.add(bag.mesh(bagMat));
  const flap = new THREE.Shape();
  flap.moveTo(-0.235, 0.02);
  flap.lineTo(0.235, 0.02);
  flap.lineTo(0.235, -0.12);
  flap.quadraticCurveTo(0, -0.28, -0.235, -0.12);
  const flapM = new THREE.Mesh(new THREE.ExtrudeGeometry(flap, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), mat("#cf8b4c", { surface: "leather", roughness: 0.5 }));
  flapM.position.set(0.26, 1.33, 0.158);
  flapM.castShadow = true;
  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), brass);
  clasp.position.set(0.26, 1.16, 0.182);
  const poke = new Kit();
  poke.add(mailGeo(0.2), place(0.17, 1.37, 0.08, [0, 0, 0.2]), PAPERS[2]).add(mailGeo(0.2), place(0.33, 1.36, 0.1, [0, 0, -0.16]), PAPERS[3]);
  hats.add(flapM, clasp, poke.mesh(mailMat), hitBox(1.0, 1.05, 0.24, 0, 1.47, 0.12));
  hats.position.set(2.28, 0, 0);
  west.add(hats);

  /* ═════════ 동쪽: 창과 저울 ═════════ */
  const WX = 0.5, WY = 1.86, WW = 2.2, WH = 0.98;
  east.add(
    wallPiece(HALF + WX - WW / 2, HEIGHT, (-HALF + WX - WW / 2) / 2, HEIGHT / 2, paper),
    wallPiece(HALF - WX - WW / 2, HEIGHT, (HALF + WX + WW / 2) / 2, HEIGHT / 2, paper),
    wallPiece(WW, WY - WH / 2, WX, (WY - WH / 2) / 2, paper),
    wallPiece(WW, HEIGHT - WY - WH / 2, WX, (HEIGHT + WY + WH / 2) / 2, paper),
    wainscot(HALF * 2, 0.9, 10, cream)
  );
  const win = hotspot(new THREE.Group(), "clouds");
  win.position.set(WX, WY, 0);
  const jamb = new Kit();
  for (const s of [-1, 1]) jamb.box(0.03, WH + 0.06, 0.2, s * (WW / 2 + 0.012), 0, -0.09).box(WW + 0.06, 0.03, 0.2, 0, s * (WH / 2 + 0.012), -0.09);
  jamb.box(0.045, WH, 0.05, 0, 0, -0.05).box(WW, 0.045, 0.05, 0, 0.02, -0.05);
  jamb.box(WW + 0.4, 0.05, 0.24, 0, -WH / 2 - 0.1, 0.1);
  win.add(jamb.mesh(white), moulding(WW, WH, PROFILE.casing, white, false, 1.0));
  const winGlass = plane(WW, WH, glass, 0, 0, -0.06);
  winGlass.userData.noPick = true;
  win.add(winGlass, hitBox(WW, WH, 0.06, 0, 0, -0.1));
  east.add(win);

  /* 저울 */
  const scale = hotspot(new THREE.Group(), "scale");
  const SX = -1.86, SZ = 0.62;
  scale.position.set(SX, 0, SZ);
  scale.add(box(0.98, 0.09, 0.74, steel, 0, 0.045, 0, 0.02), box(0.9, 0.03, 0.66, mat("#e6eef3", { metalness: 0.55, roughness: 0.3 }), 0, 0.107, 0.0, 0.01));
  scale.add(box(0.28, 1.16, 0.15, enamel, 0, 0.68, -0.27, 0.03));
  const clock = turned([[0, 0], [0.33, 0], [0.345, 0.02], [0.345, 0.12], [0.335, 0.14], [0.305, 0.145], [0.3, 0.13]], brass, 56);
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, 1.5, -0.32);
  const face = new THREE.Mesh(keepUv(new THREE.CircleGeometry(0.303, 48)), art(`<rect width="200" height="200" fill="#f8ecd0"/>${dial(100, 100, 97, -1)}`, "0 0 200 200", 768, 768));
  face.position.set(0, 1.5, -0.189);
  const hand = new THREE.Group();
  hand.position.set(0, 1.5, -0.18);
  hand.add(box(0.016, 0.17, 0.008, red, 0, 0.07, 0), new THREE.Mesh(new THREE.SphereGeometry(0.026, 18, 12), brass));
  scale.add(clock, face, hand);
  scale.add(box(0.3, 0.14, 0.03, dark, 0, 1.02, -0.19, 0.012));
  const digits = [0, ...SACKS.map((k) => k.weight)].map((n) => {
    const tex = textTexture(String(n), 256, 112, { bg: "#14303a", color: "#9affc8", font: "bold 100px sans-serif" });
    const p = plane(0.26, 0.11, mat("#ffffff", { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.4 }), 0, 1.02, -0.174);
    p.visible = false;
    scale.add(p);
    return p;
  });
  scale.add(hitBox(0.7, 0.75, 0.2, 0, 1.45, -0.24));
  east.add(scale);

  /* 자루 다섯 (저울·기구로 옮겨 다니므로 방에 바로 붙인다) */
  const benchG = new THREE.Group();
  const benchTop = new Kit();
  for (let i = 0; i < 3; i++) benchTop.box(3.42, 0.045, 0.17, 0, 0.36, i * 0.18 - 0.18);
  benchG.add(benchTop.mesh(oak));
  const benchLegs = new Kit();
  for (const x of [-1.55, 0, 1.55]) benchLegs.box(0.07, 0.34, 0.44, x, 0.17, 0);
  benchLegs.box(3.1, 0.07, 0.03, 0, 0.29, 0.2);
  benchG.add(benchLegs.mesh(darkOak));
  const BENCH_X = 0.84, BENCH_Z = 0.5;
  benchG.position.set(BENCH_X, 0, BENCH_Z);
  east.add(benchG);
  const slotX = (i: number) => BENCH_X + (i - 2) * 0.66;
  const cloths: ((g: CanvasRenderingContext2D, c: string) => void)[] = [
    (g, c) => { g.fillStyle = tone(c, 0.45); for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 28, 256); },
    (g) => { g.fillStyle = "#fff6d6"; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 64 + (y % 2 ? 48 : 16), y * 64 + 32, 14, 0, 7); g.fill(); } },
    (g, c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if ((x + y) % 2) continue; g.fillStyle = tone(c, y % 2 ? -0.28 : 0.42); g.fillRect(x * 32, y * 32, 32, 32); } },
    (g) => { g.strokeStyle = "#e6f4ff"; g.lineWidth = 11; for (let y = 16; y < 256; y += 43) { g.beginPath(); for (let x = -8; x <= 264; x += 4) g.lineTo(x, y + Math.sin((x / 64) * Math.PI * 2) * 9); g.stroke(); } },
    (g) => { g.fillStyle = "#f4e6ff"; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const [a, b] = [x * 64 + (y % 2 ? 48 : 16), y * 64 + 34]; g.beginPath(); g.moveTo(a, b - 17); g.lineTo(a + 17, b + 13); g.lineTo(a - 17, b + 13); g.fill(); } },
  ];
  const sackProfile: [number, number][] = [[0, 0], [0.16, 0], [0.215, 0.03], [0.245, 0.1], [0.25, 0.18], [0.228, 0.28], [0.17, 0.37], [0.1, 0.42], [0.078, 0.44], [0.1, 0.475], [0.142, 0.53], [0.12, 0.535], [0.06, 0.47], [0, 0.46]];
  const sackGeo = () => {
    const g = keepUv(new THREE.LatheGeometry(sackProfile.map(([r, y]) => new THREE.Vector2(r, y)), 40));
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      const fold = 1 + Math.sin(a * 9) * (y > 0.4 ? 0.13 : 0.03 * (y / 0.4)) + Math.sin(a * 2 + 1) * 0.02;
      p.setXYZ(i, x * fold, y + (y > 0.5 ? Math.sin(a * 6) * 0.014 : 0), z * fold);
      uv.setXY(i, uv.getX(i) * 5, y / 0.3);
    }
    g.computeVertexNormals();
    return g;
  };
  const bag3 = sackGeo();
  const cord = new THREE.TorusGeometry(0.084, 0.015, 10, 28);
  const cordMat = mat("#e6cb96", { surface: "rope", roughness: 1 });
  const sackHome = SACKS.map((_, i) => at("east", slotX(i), 0.383, BENCH_Z));
  const sackScale = at("east", SX, 0.122, SZ + 0.08);
  const sacks = SACKS.map((k, i) => {
    const g = hotspot(new THREE.Group(), "sack", { i: String(i) });
    const tex = canvasTexture(256, 256, (c) => {
      c.fillStyle = k.color;
      c.fillRect(0, 0, 256, 256);
      cloths[i](c, k.color);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const m = new THREE.Mesh(bag3, mat("#ffffff", { map: tex, roughness: 0.92 }));
    m.castShadow = m.receiveShadow = true;
    const tie = new THREE.Mesh(cord, cordMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.44;
    const tag = new THREE.Group();
    const num = plane(0.17, 0.2, art(`<rect width="85" height="100" fill="#fff9e6"/><rect x="3" y="3" width="79" height="94" fill="none" stroke="#7a5424" stroke-width="5"/><circle cx="42.5" cy="15" r="5" fill="#7a5424"/><text x="42.5" y="80" font-size="66" font-weight="bold" text-anchor="middle" fill="#33241a">${k.weight}</text>`, "0 0 85 100", 256, 300), 0, 0, 0.004);
    tag.add(num, box(0.176, 0.206, 0.006, white, 0, 0, 0));
    tag.position.set(0.1, 0.24, 0.26);
    tag.rotation.set(-0.12, 0.3, -0.12);
    const string = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.05, 0.43, 0.07), v(0.1, 0.39, 0.17), v(0.11, 0.325, 0.258)]), 10, 0.004, 5), cordMat);
    const tagG = new THREE.Group();
    tagG.add(tag, string);
    g.add(m, tie, tagG);
    g.rotation.y = -Math.PI / 2;
    g.position.copy(sackHome[i]);
    g.userData.tag = tagG;
    scene.add(g);
    // 자루가 놓이던 동그란 받침. 자루가 없을 때도 눌러 볼 수 있다
    const pad = hotspot(new THREE.Group(), "sack", { i: String(i) });
    pad.add(turned([[0.235, 0], [0.235, 0.006], [0.225, 0.012], [0, 0.012]], mat(k.color, { surface: "cloth", roughness: 0.95 }), 32));
    pad.position.set(slotX(i), 0.383, BENCH_Z);
    pad.add(hitBox(0.5, 0.3, 0.46, 0, 0.16, 0));
    east.add(pad);
    return g;
  });

  /* 종이비행기 */
  const jet = hotspot(new THREE.Group(), "plane");
  const wings = new THREE.BufferGeometry();
  {
    const [nose, tl, tr, keel, ml, mr] = [[0.42, 0.02, 0], [-0.36, 0.05, -0.3], [-0.36, 0.05, 0.3], [-0.34, -0.13, 0], [-0.36, 0.03, -0.045], [-0.36, 0.03, 0.045]];
    const tri = [nose, tl, ml, nose, mr, tr, nose, ml, keel, nose, keel, mr];
    wings.setAttribute("position", new THREE.Float32BufferAttribute(tri.flat(), 3));
    wings.setAttribute("uv", new THREE.Float32BufferAttribute(tri.flatMap(([x, , z]) => [x, z]), 2));
    wings.computeVertexNormals();
    keepUv(wings);
  }
  const jetBody = new THREE.Mesh(wings, mat("#ffffff", { surface: "paper", side: THREE.DoubleSide, roughness: 0.85 }));
  jetBody.castShadow = true;
  const jetStrings = new Kit();
  jetStrings.add(rod([0.2, 0.02, 0], [0.16, 1.05, 0], 0.003)).add(rod([-0.3, 0.05, 0], [-0.22, 1.05, 0], 0.003));
  jet.add(jetBody, jetStrings.mesh(cordMat), hitBox(0.85, 0.3, 0.6, 0.02, 0, 0));
  jet.position.set(2.2, 2.08, 0.5);
  jet.scale.setScalar(0.92);
  jet.rotation.set(-0.62, Math.PI - 0.3, 0.12);
  east.add(jet);

  /* ═════════ 남쪽: 구름 문과 편지 기구 ═════════ */
  const AW = 1.25, AH = 1.42;
  const hole = new THREE.Shape();
  hole.moveTo(-HALF, 0);
  hole.lineTo(-AW, 0);
  hole.lineTo(-AW, AH);
  hole.absarc(0, AH, AW, Math.PI, 0, true);
  hole.lineTo(AW, 0);
  hole.lineTo(HALF, 0);
  hole.lineTo(HALF, HEIGHT);
  hole.lineTo(-HALF, HEIGHT);
  hole.closePath();
  const southWall = new THREE.Mesh(keepUv(new THREE.ShapeGeometry(hole, 32)), paper);
  southWall.receiveShadow = southWall.castShadow = true;
  (southWall.material as THREE.Material).shadowSide = THREE.DoubleSide;
  south.add(southWall);
  for (const s of [-1, 1]) {
    const w = wainscot(HALF - AW - 0.18, 0.9, 3, cream);
    w.position.x = s * (HALF + AW + 0.18) * 0.5;
    south.add(w);
  }
  const arch = stoneArch(AW, AH, 0.2, 0.3, "#f1e2c2", 13);
  arch.position.z = -0.06;
  south.add(arch);
  // 바깥으로 활짝 열린 하얀 문
  for (const s of [-1, 1] as const) {
    const leaf = new THREE.Group();
    const wood = archLeaf(s, AW - 0.02, AH, 0.05, mat("#eaf4fb", { surface: "wood", roughness: 0.5, bump: 0.5 }), 4);
    const k = doorKnob(brass, false);
    k.position.set(-s * (AW - 0.16), 0.95, 0.026);
    leaf.add(wood, k);
    leaf.position.set(s * (AW + 0.02), 0, -0.24);
    leaf.rotation.y = -s * 1.72;
    south.add(leaf);
  }
  // 문밖 나루
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.1), planks({ tones: ["#d9ab6e", "#cf9f62", "#e2b87c", "#c8965a"], width: 0.17, roughness: 0.6 }));
  deck.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  deck.scale.set(3.1 / 3.3, 3.3 / 3.1, 1);
  deck.position.set(0, -0.012, -1.66);
  deck.receiveShadow = true;
  south.add(deck, box(3.3, 0.14, 0.08, darkOak, 0, -0.085, -3.2));
  const rail = new Kit();
  for (const s of [-1, 1]) {
    for (const z of [-0.55, -1.8, -3.05]) rail.add(new THREE.CylinderGeometry(0.032, 0.038, 0.72, 14), place(s * 1.56, 0.36, z)).add(new THREE.SphereGeometry(0.05, 16, 12), place(s * 1.56, 0.75, z));
  }
  south.add(rail.mesh(white));
  const ropes = new Kit();
  for (const s of [-1, 1]) for (const [a, b] of [[-0.55, -1.8], [-1.8, -3.05]]) ropes.add(pipe([[s * 1.56, 0.62, a], [s * 1.56, 0.47, (a + b) / 2], [s * 1.56, 0.62, b]], 0.014, 18, 8));
  south.add(ropes.mesh(cordMat));

  /* 기구 */
  const balloonG = hotspot(new THREE.Group(), "balloon");
  const swing = new THREE.Group();
  balloonG.add(swing);
  const BR = 0.84, BY = 2.2;
  const bulb: [number, number][] = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const a = t * 2.62; // 꼭대기에서 아래로
    return [i === 0 ? 0.0001 : i === 18 ? 0.2 : Math.sin(a) * BR * (1 - Math.max(0, t - 0.55) * 0.3), BY + Math.cos(a) * BR * 1.02 - Math.max(0, t - 0.6) * 0.3];
  });
  const skin = new Kit();
  const pts = [...bulb].reverse().map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 12; i++) skin.add(new THREE.LatheGeometry(pts, 5, (i / 12) * Math.PI * 2 - Math.PI / 12, Math.PI / 6), null, i % 2 ? "#fff3df" : "#e0584a");
  swing.add(skin.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, bump: 0.5 })));
  const patch = 0.36;
  const emblem = new THREE.Mesh(keepUv(new THREE.SphereGeometry(BR * 1.012, 24, 20, Math.PI / 2 - patch, patch * 2, Math.PI / 2 - patch, patch * 2)), art(`<circle cx="100" cy="100" r="96" fill="#fffaf0" stroke="#e0b354" stroke-width="8"/>${envelope(100, 100, 128, 0, "#fff8e8", "#d9503f")}`, "0 0 200 200", 512, 512, { transparent: true }));
  emblem.position.y = BY;
  swing.add(emblem);
  const collar = turned([[0.205, 0], [0.215, 0.015], [0.215, 0.045], [0.2, 0.06]], ringMat, 32);
  collar.position.y = bulb[18][1] - 0.04;
  swing.add(collar);
  const lines3 = new Kit();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lines3.add(rod([x * 0.14, bulb[18][1], z * 0.14], [x * 0.3, 0.6, z * 0.22], 0.0085));
  swing.add(lines3.mesh(cordMat));
  const weave = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#c98d4e";
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const ox = x * 64 + (y % 2 ? 32 : 0);
      const f = g.createLinearGradient(0, y * 32, 0, y * 32 + 32);
      f.addColorStop(0, "#f2c98c");
      f.addColorStop(0.6, "#d79c5a");
      f.addColorStop(1, "#8f5e2c");
      g.fillStyle = f;
      for (const s of [0, -256]) g.fillRect(ox + s + 3, y * 32 + 2, 58, 28);
    }
  });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  const basketMat = mat("#ffffff", { map: weave, roughness: 0.9 });
  const basket = new Kit();
  const wallK = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    const long = Math.max(w, d);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * long * 3, uv.getY(i) * h * 3.2);
    basket.add(keepUv(g), place(x, y, z));
  };
  for (const s of [-1, 1]) {
    wallK(0.74, 0.5, 0.035, 0, 0.3, s * 0.25);
    wallK(0.035, 0.5, 0.5, s * 0.355, 0.3, 0);
  }
  wallK(0.72, 0.03, 0.5, 0, 0.07, 0);
  swing.add(basket.mesh(basketMat));
  const lip = new Kit();
  for (const s of [-1, 1]) lip.add(rod([-0.38, 0.56, s * 0.25], [0.38, 0.56, s * 0.25], 0.032, 0.032, 12)).add(rod([s * 0.36, 0.56, -0.26], [s * 0.36, 0.56, 0.26], 0.032, 0.032, 12));
  swing.add(lip.mesh(mat("#d99c58", { surface: "rope", roughness: 0.95 })));
  balloonG.add(hitBox(0.86, 1.3, 0.6, 0, 0.65, 0));
  const BZ3 = -1.55;
  const balloonHome = v(0, 0, BZ3);
  balloonG.position.copy(balloonHome);
  south.add(balloonG);
  // 밧줄과 말뚝
  const mooring = hotspot(new THREE.Group(), "balloon");
  mooring.add(turned([[0.075, 0], [0.075, 0.03], [0.05, 0.05], [0.045, 0.24], [0.075, 0.27], [0.08, 0.31], [0.05, 0.335], [0, 0.34]], darkOak, 22));
  const coil = new Kit();
  for (let i = 0; i < 3; i++) coil.add(new THREE.TorusGeometry(0.06, 0.014, 8, 22), place(0, 0.12 + i * 0.028, 0, [Math.PI / 2, 0, 0]));
  mooring.add(coil.mesh(mat("#b8703a", { surface: "rope", roughness: 1 })));
  mooring.position.set(-0.86, 0, -0.95);
  const mooringMat = mat("#b8703a", { surface: "rope", roughness: 1 });
  const slack = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.05, 0.16, 0), v(0.24, 0.03, -0.16), v(0.42, 0.08, -0.32), v(0.52, 0.3, -0.42)]), 24, 0.017, 8), mooringMat);
  const taut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.05, 0.16, 0), v(0.28, 0.27, -0.21), v(0.52, 0.45, -0.42)]), 16, 0.017, 8), mooringMat);
  mooring.add(slack, taut);
  south.add(mooring);

  /* 팻말 */
  const sign = hotspot(new THREE.Group(), "sign");
  const easel = new Kit();
  easel.add(rod([-0.3, 0, 0.14], [-0.2, 1.72, -0.02], 0.024, 0.02)).add(rod([0.3, 0, 0.14], [0.2, 1.72, -0.02], 0.024, 0.02)).add(rod([0, 0, -0.34], [0, 1.66, -0.06], 0.022, 0.018)).box(0.76, 0.04, 0.07, 0, 0.86, 0.07);
  sign.add(easel.mesh(darkOak));
  const boardG = new THREE.Group();
  boardG.add(picture(0.92, 0.66, art(`<rect width="280" height="201" fill="#fff5dc"/><text x="140" y="42" font-size="22" font-weight="bold" text-anchor="middle" fill="#33426a">편지 기구 타는 법</text><path d="M24 56H256" stroke="#d9b98a" stroke-width="3"/><text x="140" y="102" font-size="42" font-weight="bold" text-anchor="middle" fill="#d2483a">딱 세 자루!</text><text x="140" y="146" font-size="34" font-weight="bold" text-anchor="middle" fill="#2f4f86">무게는 딱 10!</text><text x="140" y="182" font-size="24" font-weight="bold" text-anchor="middle" fill="#33426a">그래야 떠요</text>`, "0 0 280 201", 1120, 804), oak, PROFILE.plain));
  boardG.position.set(0, 1.26, 0.055);
  boardG.rotation.x = -0.09;
  sign.add(boardG, hitBox(0.95, 1.6, 0.2, 0, 0.85, 0.05));
  sign.position.set(-2.16, 0, 0.45);
  sign.rotation.y = 0.16;
  south.add(sign);

  /* 목적지 판 */
  const dest = hotspot(new THREE.Group(), "destination");
  const posts = new Kit();
  for (const x of [-0.44, 0.44]) posts.box(0.08, 1.0, 0.08, x, 0.5, 0).box(0.16, 0.05, 0.36, x, 0.025, 0);
  dest.add(posts.mesh(darkOak));
  const caseK = new Kit();
  const [DW, DH, DD] = [1.24, 0.96, 0.3];
  caseK.box(DW, 0.05, DD, 0, 0.845, 0).box(DW, 0.05, DD, 0, 0.845 + DH, 0).box(DW, DH, 0.03, 0, 0.845 + DH / 2, -DD / 2 + 0.015);
  for (const s of [-1, 1]) caseK.box(0.06, DH, DD, s * (DW / 2 - 0.03), 0.845 + DH / 2, 0);
  caseK.box(DW - 0.08, 0.24, 0.03, 0, 1.665, DD / 2 - 0.02).box(DW - 0.08, 0.07, 0.03, 0, 0.9, DD / 2 - 0.02);
  for (const x of [-0.19, 0.19]) caseK.box(0.03, 0.62, 0.03, x, 1.24, DD / 2 - 0.02);
  dest.add(caseK.mesh(oak));
  const roof = new Kit();
  for (const s of [-1, 1]) roof.box(0.78, 0.04, 0.48, s * 0.335, 1.985, 0, undefined, [0, 0, -s * 0.36]);
  dest.add(roof.mesh(red));
  const gable = new THREE.Shape();
  gable.moveTo(-0.62, 0);
  gable.lineTo(0.62, 0);
  gable.lineTo(0, 0.225);
  gable.closePath();
  const gableM = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: DD - 0.04, bevelEnabled: false }), cream);
  gableM.position.set(0, 1.83, -DD / 2 + 0.02);
  dest.add(gableM);
  const heads = ["어디로 갈까?", "바다별섬 행"].map((t, i) => {
    const p = plane(0.86, 0.17, art(`<rect x="3" y="3" width="374" height="68" rx="34" fill="${i ? "#dff6d4" : "#fff6e0"}" stroke="#b98a34" stroke-width="6"/><text x="190" y="51" font-size="40" font-weight="bold" text-anchor="middle" fill="#33426a">${t}</text>`, "0 0 380 74", 760, 148, { transparent: true }), 0, 1.665, DD / 2 - 0.003);
    dest.add(p);
    return p;
  });
  // 세모 기둥 세 개가 돌면서 그림 셋을 번갈아 보여 준다
  const FW = 0.335, FH = 0.6;
  const prisms = WHEELS.map((w, i) => {
    const tex = art(w.map((p, k) => `<g transform="translate(${k * 100} 0)"><rect width="100" height="180" fill="#fffaf0"/>${view(p, 5, 6, 90, 118)}<rect x="5" y="6" width="90" height="118" fill="none" stroke="#7a5424" stroke-width="3"/><text x="50" y="164" font-size="38" font-weight="bold" text-anchor="middle" fill="#33426a">${WORD[p]}</text></g>`).join(""), "0 0 300 180", 1024, 614);
    const k = new Kit();
    for (let f = 0; f < 3; f++) {
      const g = new THREE.PlaneGeometry(FW, FH);
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + f) / 3);
      k.add(keepUv(g), new THREE.Matrix4().makeRotationY((f * Math.PI * 2) / 3).multiply(place(0, 0, FW / (2 * Math.sqrt(3)))));
    }
    const m = k.mesh(tex);
    m.position.set((i - 1) * 0.38, 1.24, 0.03);
    dest.add(m);
    return m;
  });
  dest.add(hitBox(1.26, 1.2, 0.34, 0, 1.4, 0));
  dest.position.set(2.14, 0, 0.36);
  dest.rotation.y = -0.16;
  dest.scale.setScalar(0.92);
  south.add(dest);

  /* ═════════ 가운데·구석 ═════════ */
  scene.add(makeRug(2.2, 2.2, (g, W2, H2) => {
    const ring = (r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(W2 / 2, H2 / 2, (r * W2) / 2, 0, 7);
      g.fill();
    };
    ring(1.45, "#4a86c4");
    ring(0.93, "#fff3dc");
    ring(0.88, "#6fb0e0");
    ring(0.52, "#fff3dc");
    ring(0.48, "#e2604f");
    g.fillStyle = "#ffffff";
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const [x, y] = [W2 / 2 + Math.cos(a) * W2 * 0.35, H2 / 2 + Math.sin(a) * H2 * 0.35];
      for (const [dx, dy, r] of [[-16, 4, 11], [0, -4, 16], [16, 4, 11], [0, 6, 12]]) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, 7);
        g.fill();
      }
    }
    g.fillStyle = "#fff6e2";
    g.fillRect(W2 / 2 - 62, H2 / 2 - 41, 124, 82);
    g.strokeStyle = "#b8442f";
    g.lineWidth = 7;
    g.strokeRect(W2 / 2 - 62, H2 / 2 - 41, 124, 82);
    g.beginPath();
    g.moveTo(W2 / 2 - 62, H2 / 2 - 41);
    g.lineTo(W2 / 2, H2 / 2 + 10);
    g.lineTo(W2 / 2 + 62, H2 / 2 - 41);
    g.stroke();
  }, { round: true, fringe: "#3a6ea8" }));
  // 구름 등
  const cloudLamp = new THREE.Mesh(cloudShapes[0].geometry, mat("#ffffff", { surface: false, emissive: "#fff0cc", emissiveIntensity: 0.55, roughness: 1 }));
  cloudLamp.scale.setScalar(0.32);
  cloudLamp.position.set(0, 2.68, 0);
  cloudLamp.userData.noPick = true;
  scene.add(cloudLamp, new Kit().add(rod([0, 2.86, 0], [0, 3.2, 0], 0.008)).mesh(brass));
  const warm = new THREE.PointLight("#ffe9c0", 2.4, 0, 1.6);
  warm.position.set(0, 2.45, 0);
  scene.add(warm);
  // 구석에 쌓인 소포들
  const parcels = new THREE.Group();
  const wraps = new Kit(), strings = new Kit();
  const parcel = (x: number, y: number, z: number, w: number, h: number, d: number, r: number, c: string) => {
    const m = place(x, y + h / 2, z, [0, r, 0]);
    wraps.box(w, h, d, 0, 0, 0, c).last(m);
    strings.box(0.018, h + 0.006, d + 0.006, w * 0.12, 0, 0).last(m);
    strings.box(w + 0.006, h + 0.006, 0.018, 0, 0, -d * 0.08).last(m);
  };
  parcel(3.05, 0, -3.02, 0.52, 0.42, 0.46, 0.12, "#d9ab74");
  parcel(3.02, 0.42, -3.05, 0.38, 0.26, 0.34, -0.2, "#e6c08a");
  parcel(3.06, 0.68, -3.04, 0.24, 0.17, 0.22, 0.4, "#cf9a62");
  parcel(-3.08, 0, 3.02, 0.5, 0.36, 0.48, -0.1, "#e0b680");
  parcel(-3.04, 0.36, 3.05, 0.34, 0.3, 0.32, 0.3, "#cf9a62");
  parcels.add(wraps.mesh(mat("#ffffff", { surface: "paper", vertexColors: true, roughness: 0.9 })), strings.mesh(mat("#c2503f", { surface: "cloth", roughness: 0.9 })));
  scene.add(parcels);

  /* ───────── 상태 반영 ───────── */
  let awake = false;
  return {
    scene,
    light: { fill: 0.55, env: 0.55, exposure: 1.06 },
    shade: [{ half: HALF, height: HEIGHT, skip: ["ceiling"] }],
    walk: { half: HALF, solids: [counter, machine, bin, shelf, deskG, scale, benchG, sign, dest] },
    closeups: {
      counter: { scene: "north", eye: at("north", -1.55, 1.62, 2.15), look: at("north", -1.85, 1.33, 0.4), hotspots: ["pelican", "bell", "ledger"] },
      machine: { scene: "north", eye: at("north", 0.24, 1.32, 2.35), look: at("north", 0.24, 1.08, 0.7), hotspots: ["machine", "screen"] },
      desk: { scene: "west", eye: at("west", -1.8, 1.5, 1.95), look: at("west", -1.98, 1.22, 0.3), hotspots: ["lens", "stampBook", "poster"] },
      scale: { scene: "east", eye: at("east", -1.7, 1.45, 2.3), look: at("east", -1.86, 1.0, 0.5), hotspots: ["scale"] },
    },
    sync(s, animate) {
      const f = s.flags;
      /* 펠리컨 */
      awake = !!f.awake;
      eyesOpen.visible = awake;
      eyesShut.visible = !awake;
      zs.forEach((z) => (z.visible = !awake));
      animate(head, { rotation: e(awake ? -0.04 : 0.82, 0, 0) });
      /* 기계 */
      const [on, ok] = [!!f.pipesOk, !!f.namesOk];
      valve.visible = !!f.valveOn;
      bolt.visible = !f.valveOn;
      const turns = pipeTurns(s);
      const { lit } = flow(turns);
      pipes.forEach((p, i) => {
        p.material = f.valveOn && lit.includes(i) ? pipeOn : pipeOff;
        animate(p, { rotation: e(0, 0, -turns[i] * (Math.PI / 2)) });
      });
      const stage = ok ? 2 : on ? 1 : 0;
      lcds.forEach((m, i) => (m.visible = i === stage));
      drums.forEach((m, i) => (m.visible = i === stage));
      lamp.material = lampMats[stage];
      lampGlow.visible = stage > 0;
      animate(needle, { rotation: e(0, 0, on ? -0.8 : 0.95) });
      /* 편지 */
      jumble.visible = on && !ok;
      mountain.visible = ok;
      tags[0].visible = !ok;
      tags[1].visible = ok;
      shut.visible = !ok;
      wide.visible = ok;
      lastMail.visible = !f.letterTaken;
      /* 선반 */
      const open = openCells(s);
      doors.forEach((d, i) => animate(d, { rotation: e(0, open.includes(i) ? -1.5 : 0, 0) }));
      cellGlow.visible = open.includes(HANA_CELL) && !f.namesOk;
      /* 자루와 저울 */
      const [load, top, seen] = [loaded(s), onScale(s), weighed(s)];
      const lift = f.flying ? 1.25 : f.loadOk ? 0.2 : 0;
      const far = f.flying ? -5.6 : 0; // 구름 위로 멀어진다
      sacks.forEach((g, i) => {
        const n = load.indexOf(i);
        g.userData.tag.visible = seen.includes(i);
        animate(g, n >= 0 ? { position: at("south", (n - 1) * 0.2, 0.32 + lift, BZ3 + far + (n % 2 ? -0.05 : 0.05)), scale: 0.68, rotation: e(0, -Math.PI, 0) } : { position: i === top ? sackScale : sackHome[i], scale: 1, rotation: e(0, -Math.PI / 2, 0) });
      });
      animate(hand, { rotation: e(0, 0, ((135 - (top < 0 ? 0 : SACKS[top].weight) * 27) * Math.PI) / 180) });
      digits.forEach((d, i) => (d.visible = i === top + 1));
      /* 기구 */
      animate(balloonG, { position: v(0, lift, BZ3 + far) });
      slack.visible = !f.loadOk && !f.flying;
      taut.visible = !!f.loadOk && !f.flying;
      wheelAt(s).forEach((k, i) => animate(prisms[i], { rotation: e(0, (-k * Math.PI * 2) / 3, 0) }));
      heads[0].visible = !f.destOk;
      heads[1].visible = !!f.destOk;
    },
    tick(t) {
      flyAll(t);
      // 숨쉬기와 잠꼬대
      const breath = Math.sin(t * (awake ? 2.2 : 1.3));
      body.scale.set(1 + breath * 0.008, 1 + breath * 0.012, 1 + breath * 0.008);
      if (!awake)
        zs.forEach((z, i) => {
          const u = (t * 0.35 + i / 3) % 1;
          z.position.set(CX + 0.26 + u * 0.36, 1.92 + u * 0.44, 0.55);
          z.scale.setScalar(0.1 + u * 0.13);
          z.material.opacity = Math.min(1, u * 5) * Math.min(1, (1 - u) * 3);
        });
      else head.rotation.y = Math.sin(t * 0.6) * 0.16;
      swing.rotation.set(Math.sin(t * 0.8) * 0.008, 0, Math.sin(t * 0.6) * 0.014);
      jetBody.rotation.x = Math.sin(t * 0.9) * 0.09;
      for (const c of drift) c.position.x = c.userData.home.x + Math.sin(t * 0.05 + c.userData.way) * 0.7;
    },
  };
}
