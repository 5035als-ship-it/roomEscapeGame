import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { archLeaf, bookPile, books, chest as makeChest, flame as makeFlame, Kit, moulding, pipe, place, PROFILE, rivets, rod, stoneArch, turned, turnedLeg } from "../engine/props";
import { planks, printed } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import {
  box,
  canvasTexture,
  createView3D,
  hitBox,
  hotspot,
  mat,
  textTexture,
  wallGroup,
  type Room3D,
  type WallName,
} from "../engine/view3d";
import { CONST, LANTERN_START, moonLit } from "./observatory";

/**
 * 「별의 천문대」 3D 버전.
 * 둥근 방 위에 돔 지붕. 북쪽 돔이 갈라진 틈으로 밤하늘이 보이고, 망원경이 그 틈을 겨눈다.
 */

const R = 3.6; // 방 반지름
const WALL_H = 2.6; // 벽 높이 (그 위는 돔)
const DOOR_HALF = 0.72;
const DOOR_H = 1.7; // 문에서 곧은 부분의 높이 (그 위는 반원)

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#d8a850", { metalness: 0.85, roughness: 0.28 });
const darkWood = () => mat("#5a4030", { surface: "wood", roughness: 0.62 });
const wood = () => mat("#84603f", { surface: "wood", roughness: 0.52 });
const navy = () => mat("#4a5590", { roughness: 0.55 });

/** 매번 같은 배치가 나오는 의사 난수 */
function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** 둥근 벽에 붙인다: 벽 그룹 기준 x 위치에서 곡면까지 거리만큼 띄우고 방 가운데를 보게 돌린다 */
function onWall(obj: THREE.Object3D, x: number, y: number, inset = 0.02) {
  const z = R - Math.sqrt(R * R - x * x) + inset;
  obj.position.set(x, y, z);
  obj.rotation.y = Math.atan2(-x, R - z);
  return obj;
}

function starShape(outer: number, inner: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i + Math.PI / 2;
    const r = i % 2 ? inner : outer;
    shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  return shape;
}
/** 별 모양 판 (열쇠·자물쇠 장식) */
const starGeometry = (outer: number, inner: number, depth: number) =>
  new THREE.ExtrudeGeometry(starShape(outer, inner), { depth, bevelEnabled: depth > 0.012, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 });

/** 금별이 총총한 남색 벽지 */
const starPaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#3a4778";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "rgba(120,140,220,0.13)";
    for (let i = 0; i < 4; i++) g.fillRect(i * 128, 0, 64, 512);
    const star = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const q = i % 2 ? r * 0.42 : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
    };
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        star(x * 128 + (y % 2 ? 96 : 32), y * 128 + 64, 17, "#c9a55c");
        g.fillStyle = "#8a96cc";
        g.beginPath();
        g.arc(x * 128 + (y % 2 ? 32 : 96), y * 128 + 64, 5, 0, 6.3);
        g.fill();
      }
  });

export function createObservatory3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#060914");

  /* 밤하늘: 큰 구 안쪽에 별을 그린다 (돔 틈·문 너머로 보인다) */
  const r = rand(11);
  const skyTex = canvasTexture(2048, 1024, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, "#0b1233");
    grad.addColorStop(0.5, "#1a2554");
    grad.addColorStop(1, "#34457c");
    g.fillStyle = grad;
    g.fillRect(0, 0, 2048, 1024);
    // 은하수
    for (let i = 0; i < 260; i++) {
      const x = r() * 2048;
      const y = 300 + Math.sin((x / 2048) * Math.PI * 2 + 1) * 190 + (r() - 0.5) * 190;
      const s = 40 + r() * 90;
      const f = g.createRadialGradient(x, y, 0, x, y, s);
      f.addColorStop(0, i % 4 ? "rgba(150,170,255,0.055)" : "rgba(255,190,230,0.06)");
      f.addColorStop(1, "rgba(150,170,255,0)");
      g.fillStyle = f;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    for (let i = 0; i < 1400; i++) {
      const s = r() * 1.8 + 0.3;
      g.globalAlpha = 0.3 + r() * 0.7;
      g.fillStyle = r() > 0.9 ? "#ffe9b0" : "#ffffff";
      g.beginPath();
      g.arc(r() * 2048, r() * 560, s, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }));
  sky.userData.noPick = true;
  scene.add(sky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(39, 48), mat("#1f3524", { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  scene.add(ground);

  /* 빛 */
  scene.add(new THREE.HemisphereLight("#6a76b8", "#2a1f26", 1.4));
  const fill = new THREE.PointLight("#9aa6e8", 5, 0, 1.6);
  fill.position.set(0, 2.5, 0);
  scene.add(fill);
  const moonLight = new THREE.DirectionalLight("#b8c8ff", 0.9);
  moonLight.position.set(0.5, 9, -6);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  Object.assign(moonLight.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  moonLight.shadow.bias = -0.001;
  scene.add(moonLight);

  /* 바닥 */
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), planks({ tones: ["#8a6446", "#7a573c", "#96704f", "#6d4d35"], width: 0.17, roughness: 0.48 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // 바닥에 박아 넣은 금빛 별 고리
  const inlay = new Kit();
  for (const [a, b] of [[2.13, 2.155], [2.45, 2.475]]) inlay.add(new THREE.RingGeometry(a, b, 96, 1), place(0, 0.004, 0, [-Math.PI / 2, 0, 0]));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    inlay.add(new THREE.ShapeGeometry(starShape(i % 2 ? 0.045 : 0.1, i % 2 ? 0.02 : 0.042)), place(Math.sin(a) * 2.303, 0.004, Math.cos(a) * 2.303, [-Math.PI / 2, 0, a]));
  }
  const inlayMesh = inlay.mesh(mat("#d9ab55", { metalness: 0.8, roughness: 0.34 }));
  inlayMesh.castShadow = false;
  scene.add(inlayMesh);

  /* 둥근 벽 (남쪽 문 자리는 비운다) + 돔 (북쪽에 관측 틈) */
  const doorGap = 2 * Math.asin((DOOR_HALF + 0.08) / R);
  const paper = printed(starPaper(), [1.3, 1.3], { relief: 0.6, gloss: 0.9, roughness: 0.8 });
  paper.side = THREE.BackSide;
  const wallGeo = new THREE.CylinderGeometry(R, R, WALL_H, 72, 1, true, doorGap / 2, Math.PI * 2 - doorGap);
  const wuv = wallGeo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wuv.getX(i) * R * (Math.PI * 2 - doorGap), wuv.getY(i) * WALL_H);
  wallGeo.userData.worldUv = true;
  const wallMesh = new THREE.Mesh(wallGeo, paper);
  wallMesh.position.y = WALL_H / 2;
  wallMesh.receiveShadow = true;
  scene.add(wallMesh);
  // 허리 높이 나무 판: 둥근 벽을 따라 한 바퀴 (문 자리는 비운다)
  const wrap = (profile: [number, number][], material: THREE.Material, whole = false) => {
    const gap = whole ? 0 : doorGap;
    const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([d, y]) => new THREE.Vector2(R - d, y)), 72, gap / 2, Math.PI * 2 - gap), material);
    m.receiveShadow = true;
    scene.add(m);
  };
  const panelWood = mat("#7a583c", { surface: "wood", roughness: 0.55, side: THREE.DoubleSide });
  wrap([[0.045, 0], [0.045, 0.13], [0.03, 0.155], [0.014, 0.17], [0.014, 0.8], [0.03, 0.815], [0.055, 0.835], [0.055, 0.862], [0.03, 0.875], [0, 0.88]], panelWood);
  const raised = new Kit();
  const cells = 30;
  for (let i = 0; i < cells; i++) {
    const a = doorGap / 2 + 0.03 + ((i + 0.5) / cells) * (Math.PI * 2 - doorGap - 0.06);
    const m = place(Math.sin(a) * (R - 0.02), 0.485, Math.cos(a) * (R - 0.02), [0, a + Math.PI, 0]);
    raised.box(0.52, 0.45, 0.022, 0, 0, 0);
    raised.last(m);
    raised.box(0.075, 0.64, 0.03, 0, 0, 0);
    const b = a + (Math.PI * 2 - doorGap - 0.06) / cells / 2;
    raised.last(place(Math.sin(b) * (R - 0.02), 0.485, Math.cos(b) * (R - 0.02), [0, b + Math.PI, 0]));
  }
  scene.add(raised.mesh(mat("#86623f", { surface: "wood", roughness: 0.5 })));

  // 돔: 북쪽(-z, phi=3π/2)에 틈을 남긴다
  const slit = 0.55;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, 72, 24, (Math.PI * 3) / 2 + slit / 2, Math.PI * 2 - slit, 0, Math.PI / 2),
    mat("#2f3a72", { side: THREE.BackSide, roughness: 0.85 })
  );
  dome.position.y = WALL_H;
  scene.add(dome);
  // 돔 안쪽에 그려 넣은 금빛 별
  const painted = new Kit();
  const zAxis = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 150; i++) {
    const [a, h] = [r() * Math.PI * 2, 0.05 + r() * 0.85];
    if (Math.abs(Math.atan2(Math.sin(a), -Math.cos(a))) < slit / 2 + 0.05) continue; // 북쪽 틈
    const dir = v(Math.sin(a) * Math.sqrt(1 - h * h), h, Math.cos(a) * Math.sqrt(1 - h * h));
    const size = 0.02 + r() * 0.045;
    painted.add(new THREE.ShapeGeometry(starShape(size, size * 0.42)), new THREE.Matrix4().compose(dir.clone().multiplyScalar(R - 0.025).add(v(0, WALL_H, 0)), new THREE.Quaternion().setFromUnitVectors(zAxis, dir.clone().negate()), v(1, 1, 1)));
  }
  const paintedStars = painted.mesh(new THREE.MeshBasicMaterial({ color: "#e2c27e" }));
  paintedStars.castShadow = paintedStars.receiveShadow = false;
  scene.add(paintedStars);
  // 돔 갈빗대: 벽 위(반지름 R)에서 꼭대기까지 잇는 1/4 원호를 방향만 바꿔 세운다.
  // 토러스 호는 +x 쪽에서 시작하므로 yaw 를 a 만큼 돌리면 (cos a, 0, -sin a) 쪽 갈빗대가 된다 (북쪽 = π/2).
  const arc = (a: number, material: THREE.Material, thick: number) => {
    const holder = new THREE.Group();
    holder.add(new THREE.Mesh(new THREE.TorusGeometry(R - 0.04, thick, 6, 40, Math.PI / 2), material));
    holder.position.y = WALL_H;
    holder.rotation.y = a;
    scene.add(holder);
  };
  for (let i = 0; i < 8; i++) arc((i / 8) * Math.PI * 2 + Math.PI / 8, navy(), 0.045);
  // 관측 틈 양옆 테
  arc(Math.PI / 2 - slit / 2, brass(), 0.05);
  arc(Math.PI / 2 + slit / 2, brass(), 0.05);
  // 벽 위 테두리
  wrap([[0, WALL_H - 0.14], [0.02, WALL_H - 0.14], [0.026, WALL_H - 0.11], [0.05, WALL_H - 0.08], [0.085, WALL_H - 0.045], [0.1, WALL_H - 0.02], [0.1, WALL_H + 0.03], [0.07, WALL_H + 0.05], [0, WALL_H + 0.06]], mat("#c79a52", { metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide }), true);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, R);
    scene.add(g);
    walls[name] = g;
  }

  /* ── 북쪽: 망원경 ── */
  const north = walls.north;
  const telescope = hotspot(new THREE.Group(), "telescope");
  const legs = new Kit();
  const fittings = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const at = (d: number, y: number): [number, number, number] => [Math.sin(a) * d, y, Math.cos(a) * d];
    // 아래쪽이 바깥으로 벌어지는 세 다리
    legs.add(rod(at(0.03, 1.17), at(0.3, 0.48), 0.03, 0.024));
    legs.add(rod(at(0.27, 0.56), at(0.47, 0.05), 0.019, 0.016));
    fittings.add(rod(at(0.255, 0.6), at(0.31, 0.46), 0.034));
    fittings.add(rod(at(0.455, 0.09), at(0.49, 0), 0.021, 0.012));
    fittings.add(rod([0, 0.52, 0], at(0.285, 0.52), 0.008));
  }
  fittings.add(new THREE.SphereGeometry(0.035, 14, 10), place(0, 0.52, 0));
  fittings.add(new THREE.CylinderGeometry(0.075, 0.09, 0.09, 24), place(0, 1.13, 0));
  fittings.add(new THREE.TorusGeometry(0.145, 0.018, 10, 28, Math.PI), place(0, 1.27, 0, [0, 0, Math.PI]));
  for (const s of [-1, 1]) fittings.add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), place(s * 0.145, 1.27, 0, [0, 0, Math.PI / 2]));
  telescope.add(legs.mesh(mat("#a87d4f", { surface: "wood", roughness: 0.5 })), fittings.mesh(brass()));
  const tube = new THREE.Group();
  tube.position.y = 1.25;
  tube.rotation.set(-0.62, 0, 0.35); // 돔 틈 쪽 하늘을 비스듬히 겨눈다
  const body = turned([[0.04, -0.4], [0.06, -0.395], [0.066, -0.36], [0.066, -0.3], [0.09, -0.27], [0.098, -0.24], [0.098, -0.2], [0.091, -0.19], [0.094, 0.3], [0.104, 0.31], [0.107, 0.34], [0.104, 0.37], [0.097, 0.38], [0.106, 0.94], [0.12, 0.96], [0.137, 1.0], [0.141, 1.02], [0.141, 1.19], [0.136, 1.21], [0.126, 1.205], [0.124, 1.06]], brass(), 36);
  const glassTop = new THREE.Mesh(new THREE.CircleGeometry(0.125, 32), new THREE.MeshStandardMaterial({ color: "#8fb8ff", metalness: 0.4, roughness: 0.05 }));
  glassTop.rotation.x = -Math.PI / 2;
  glassTop.position.y = 1.13;
  const trim = new Kit();
  for (const y of [-0.05, 0.16, 0.62, 0.86]) trim.add(new THREE.CylinderGeometry(0.103 + y * 0.008, 0.103 + y * 0.008, 0.03, 32, 1, true), place(0, y, 0));
  const finder = new Kit();
  finder.add(rod([0, -0.02, 0.165], [0, 0.46, 0.168], 0.022, 0.026, 16)).add(rod([0, 0.44, 0.168], [0, 0.5, 0.168], 0.034, 0.034, 16)).add(rod([0, -0.06, 0.165], [0, -0.01, 0.165], 0.027, 0.027, 16));
  for (const y of [0.08, 0.36]) finder.box(0.018, 0.02, 0.08, 0, y, 0.125);
  finder.add(new THREE.CylinderGeometry(0.03, 0.03, 0.045, 18), place(0.1, -0.3, 0, [0, 0, Math.PI / 2]));
  tube.add(body, glassTop, trim.mesh(mat("#4d5890", { roughness: 0.4 })), finder.mesh(brass()));
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 20), mat("#23232c", { roughness: 0.5 }));
  socket.position.y = -0.42;
  const eyepiece = new THREE.Group();
  const eyeTube = turned([[0.052, -0.08], [0.055, -0.07], [0.05, -0.045], [0.043, -0.03], [0.043, 0.05], [0.05, 0.06], [0.05, 0.08]], brass(), 24);
  const eyeLens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshBasicMaterial({ color: "#b4e2ff" }));
  eyeLens.rotation.x = Math.PI / 2;
  eyeLens.position.y = -0.081;
  eyepiece.add(eyeTube, eyeLens);
  eyepiece.position.y = -0.43;
  tube.add(socket, eyepiece);
  telescope.add(tube);
  telescope.add(hitBox(0.7, 2.2, 0.9, 0, 1.1, -0.1));
  telescope.position.set(0, 0, 1.4);
  north.add(telescope);

  // 달 램프
  const globeLamp = hotspot(new THREE.Group(), "globeLamp");
  globeLamp.add(turned([[0, 0], [0.25, 0], [0.26, 0.02], [0.24, 0.045], [0.16, 0.065], [0.09, 0.11], [0.06, 0.18], [0.055, 0.3], [0.075, 0.36], [0.055, 0.42], [0.06, 0.52], [0.11, 0.6], [0.2, 0.645], [0.28, 0.66], [0.285, 0.685], [0.27, 0.7], [0, 0.7]], wood(), 36));
  globeLamp.add(turned([[0, 0.7], [0.13, 0.7], [0.135, 0.71], [0.12, 0.725], [0.1, 0.735], [0.1, 0.76]], brass(), 28));
  const moonTex = canvasTexture(1024, 512, (g) => {
    g.fillStyle = "#f3e8c6";
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 130; i++) {
      const [x, y, s] = [r() * 1024, 40 + r() * 430, i < 14 ? 30 + r() * 50 : 4 + r() * 16];
      g.fillStyle = i < 14 ? "rgba(196,178,132,0.33)" : "rgba(190,170,122,0.4)";
      g.beginPath();
      g.ellipse(x, y, s * (i < 14 ? 1.3 : 1), s, r() * 3, 0, 6.3);
      g.fill();
      if (i < 14) continue;
      g.strokeStyle = "rgba(255,252,236,0.8)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, s, 2.4, 5.4);
      g.stroke();
    }
  });
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 40, 24), new THREE.MeshBasicMaterial({ map: moonTex, toneMapped: false }));
  moonBall.position.y = 0.88;
  const moonHalo = halo("#ffe9b8", 1.15, 0.42);
  moonHalo.position.y = 0.88;
  globeLamp.add(moonHalo);
  const moonGlow = new THREE.PointLight("#e8d7a8", 0.8, 3, 1.5);
  moonGlow.position.y = 0.88;
  globeLamp.add(moonBall, moonGlow);
  onWall(globeLamp, 1.9, 0, 0.35);
  north.add(globeLamp);

  /* ── 서쪽: 등불과 태양계 모형 ── */
  const west = walls.west;
  const links = new Kit();
  for (let i = 0; i < 34; i++) links.add(new THREE.TorusGeometry(0.014, 0.0035, 5, 10), new THREE.Matrix4().makeRotationY(i % 2 ? Math.PI / 2 : 0).premultiply(new THREE.Matrix4().makeScale(1, 1.45, 1)).setPosition(0, 0.29 + i * 0.032, 0));
  const chainMat = mat("#b9a06a", { metalness: 0.8, roughness: 0.4 });
  const chainGeo = links.mesh(chainMat).geometry;
  // 여섯 모난 등: 지붕·바닥·모서리 살
  const lf = new Kit();
  lf.add(new THREE.CylinderGeometry(0.055, 0.145, 0.075, 6), place(0, 0.2, 0));
  lf.add(new THREE.CylinderGeometry(0.03, 0.05, 0.03, 6), place(0, 0.25, 0));
  lf.add(new THREE.TorusGeometry(0.02, 0.005, 6, 14), place(0, 0.28, 0));
  lf.add(new THREE.CylinderGeometry(0.132, 0.12, 0.022, 6), place(0, 0.155, 0));
  lf.add(new THREE.CylinderGeometry(0.12, 0.132, 0.03, 6), place(0, -0.165, 0));
  lf.add(new THREE.CylinderGeometry(0.09, 0.05, 0.03, 6), place(0, -0.195, 0));
  for (let i = 0; i < 6; i++) lf.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.32, 6), place(Math.sin((i * Math.PI) / 3) * 0.108, 0, Math.cos((i * Math.PI) / 3) * 0.108));
  const lanternGeo = lf.mesh(chainMat).geometry;
  const lanternParts = [-1.5, -0.5, 0.5, 1.5].map((x, i) => {
    const g = hotspot(new THREE.Group(), "lantern", { i: String(i) });
    const chain = new THREE.Mesh(chainGeo, chainMat);
    const frame = new THREE.Mesh(lanternGeo, brass());
    frame.castShadow = true;
    const glassMat = new THREE.MeshStandardMaterial({ color: "#6a7090", transparent: true, opacity: 0.42, roughness: 0.12 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 6), glassMat);
    const flame = new THREE.Group();
    const fire = makeFlame(2.4, "#ffc04d");
    fire.position.y = -0.06;
    const big = halo("#ffc861", 0.95, 0.55);
    flame.add(fire, big);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.09, 16), mat("#f2e8d2", { roughness: 0.6 }));
    wick.position.y = -0.105;
    const light = new THREE.PointLight("#ffc861", 0, 3.5, 1.6);
    g.add(chain, frame, glass, wick, flame, light, hitBox(0.3, 0.45, 0.3));
    g.position.set(x, 2.0, 1.0);
    west.add(g);
    return { glassMat, flame, fire, light, group: g };
  });

  const orrery = hotspot(new THREE.Group(), "orrery");
  // 받침대: 테를 두른 장
  orrery.add(box(0.64, 0.5, 0.5, darkWood(), 0, 0.34, 0), box(0.74, 0.09, 0.58, wood(), 0, 0.045, 0), box(0.76, 0.035, 0.6, wood(), 0, 0.6025, 0));
  orrery.add(moulding(0.42, 0.13, PROFILE.bead, wood(), false, 1).translateY(0.21).translateZ(0.25));
  for (const s of [-1, 1]) {
    const m = moulding(0.32, 0.32, PROFILE.bead, wood(), false, 1.1);
    m.position.set(s * 0.32, 0.34, 0);
    m.rotation.y = (s * Math.PI) / 2;
    orrery.add(m);
  }
  orrery.add(turned([[0, 0.62], [0.13, 0.62], [0.135, 0.635], [0.1, 0.65], [0.045, 0.67], [0.024, 0.71], [0.02, 0.8], [0.035, 0.83], [0.02, 0.86], [0.016, 1.12], [0, 1.12]], brass(), 28));
  const solar = new THREE.Group();
  solar.position.y = 1.15;
  const sunMat = new THREE.MeshBasicMaterial({ color: "#8a7a40" });
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 28, 20), sunMat);
  const sunHalo = halo("#ffd257", 0.9, 0.75);
  solar.add(sunBall, sunHalo);
  const planets = [
    { r: 0.2, size: 0.025, c: "#c0a080", a: 0.6, speed: 1.6 },
    { r: 0.3, size: 0.035, c: "#d9a85a", a: 2.4, speed: 1.1 },
    { r: 0.4, size: 0.04, c: "#4f8ad1", a: 4.0, speed: 0.8 },
    { r: 0.5, size: 0.032, c: "#c0533a", a: 5.3, speed: 0.6 },
  ].map((p) => {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.0055, 8, 72), brass());
    orbit.rotation.x = Math.PI / 2;
    const arm = new THREE.Group();
    const planet = new THREE.Mesh(new THREE.SphereGeometry(p.size * 1.15, 24, 16), mat(p.c, { surface: "marble", roughness: 0.4 }));
    planet.position.set(p.r, p.size + 0.012, 0);
    planet.castShadow = true;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, p.size + 0.012, 6), brass());
    pin.position.set(p.r, (p.size + 0.012) / 2, 0);
    arm.add(planet, pin);
    arm.rotation.y = p.a;
    solar.add(orbit, arm);
    return { arm, speed: p.speed };
  });
  solar.rotation.x = 0.25; // 살짝 기울여 궤도가 잘 보이게
  orrery.add(solar);
  const sunLight = new THREE.PointLight("#ffd23f", 0, 3, 1.5);
  sunLight.position.y = 1.15;
  orrery.add(sunLight);
  // 받침대 서랍 (등불을 모두 켜면 열린다)
  const ordrawer = new THREE.Group();
  const orKnob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), brass());
  orKnob.position.set(0, 0, 0.3);
  ordrawer.add(box(0.36, 0.14, 0.04, wood(), 0, 0, 0.27), orKnob);
  ordrawer.add(box(0.32, 0.02, 0.4, mat("#3d3560", { surface: "velvet" }), 0, -0.06, 0.06));
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.012, 24),
    new THREE.MeshStandardMaterial({ color: "#9fd6ff", emissive: "#2a5a7a", transparent: true, opacity: 0.85, roughness: 0.05 })
  );
  lens.position.set(0, -0.04, 0.12);
  ordrawer.add(lens);
  orrery.add(ordrawer);
  orrery.add(hitBox(0.8, 1.5, 0.8, 0, 0.75, 0.1));
  onWall(orrery, 0, 0, 0.75);
  west.add(orrery);
  const ordrawerClosed = v(0, 0.42, 0);
  const ordrawerOpen = v(0, 0.42, 0.3);

  /* ── 동쪽: 책상과 별 상자 ── */
  const east = walls.east;
  const desk = new THREE.Group();
  desk.add(box(2.0, 0.055, 0.7, wood(), 0, 0.8025, 0), box(1.8, 0.004, 0.54, mat("#3f6a78", { surface: "leather", roughness: 0.6 }), 0, 0.8305, 0));
  desk.add(box(1.86, 0.08, 0.03, wood(), 0, 0.735, 0.28), box(1.86, 0.08, 0.03, wood(), 0, 0.735, -0.28));
  for (const [x, z] of [[-0.92, -0.28], [0.92, -0.28], [-0.92, 0.28], [0.92, 0.28]]) {
    const leg = turnedLeg(0.775, 0.045, wood());
    leg.position.set(x, 0, z);
    desk.add(leg);
  }
  desk.add(box(0.8, 0.14, 0.62, darkWood(), 0.1, 0.7, -0.02));
  const pile = bookPile(3, 8);
  pile.position.set(0.28, 0.832, -0.16);
  pile.rotation.y = -0.25;
  // 깃펜 꽂힌 잉크병
  const ink = turned([[0, 0], [0.036, 0], [0.04, 0.01], [0.038, 0.035], [0.02, 0.045], [0.018, 0.058], [0.022, 0.062], [0, 0.062]], mat("#27407a", { roughness: 0.15 }), 20);
  ink.position.set(-0.12, 0.832, -0.16);
  const quill = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.24), mat("#f4f0e4", { surface: "leaf", side: THREE.DoubleSide, roughness: 0.9 }));
  quill.position.set(-0.09, 0.985, -0.17);
  quill.rotation.set(-0.15, 0.4, -0.3);
  desk.add(pile, ink, quill);
  desk.position.set(-0.6, 0, 0.75);
  east.add(desk);

  const drawer = hotspot(new THREE.Group(), "drawer");
  drawer.add(box(0.72, 0.12, 0.03, wood(), 0, 0, 0.31));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brass());
  knob.position.set(0, 0, 0.335);
  drawer.add(knob);
  const tray = new Kit();
  tray.box(0.66, 0.02, 0.6, 0, -0.05, 0).box(0.02, 0.09, 0.6, -0.33, -0.01, 0).box(0.02, 0.09, 0.6, 0.33, -0.01, 0);
  drawer.add(tray.mesh(darkWood()));
  const tubeItem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 24), brass());
  tubeItem.rotation.z = Math.PI / 2;
  tubeItem.position.set(0, -0.01, 0.05);
  drawer.add(tubeItem, hitBox(0.72, 0.18, 0.7, 0, 0, 0.05));
  east.add(drawer);
  const drawerClosed = v(-0.5, 0.7, 0.75);
  const drawerOpen = v(-0.5, 0.7, 1.25);

  // 별자리 수첩
  const chartTex = canvasTexture(768, 480, (g) => {
    g.fillStyle = "#efe6cc";
    g.fillRect(0, 0, 768, 480);
    g.strokeStyle = "rgba(138,115,80,0.6)";
    g.lineWidth = 4;
    g.strokeRect(18, 18, 732, 444);
    g.scale(3, 3);
    // 수첩 속 네 별자리 (누르면 크게 보이는 그림과 같은 별)
    g.textAlign = "center";
    ["triangle", "dipper", "w", "cross"].forEach((id, k) => {
      const c = CONST[id];
      const [w, h] = [Math.max(...c.pts.map((p) => p[0])), Math.max(...c.pts.map((p) => p[1]))];
      const at = (p: number[]) => [70 + (k % 2) * 116 + (p[0] - w / 2) * 0.72, 42 + Math.floor(k / 2) * 70 + (p[1] - h / 2) * 0.62] as const;
      g.strokeStyle = "rgba(43,47,74,0.5)";
      g.lineWidth = 1.2;
      for (const [a, b] of c.edges) {
        g.beginPath();
        g.moveTo(...at(c.pts[a]));
        g.lineTo(...at(c.pts[b]));
        g.stroke();
      }
      g.fillStyle = "#2b2f4a";
      for (const p of c.pts) {
        g.beginPath();
        g.arc(...at(p), 3.4, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#7a5a24";
      g.font = "bold 9px sans-serif";
      g.fillText(`별 ${c.pts.length}개`, 70 + (k % 2) * 116, 77 + Math.floor(k / 2) * 70);
    });
  });
  const chart = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.23), mat("#ffffff", { map: chartTex, roughness: 0.9 })), "chart");
  chart.rotation.set(-Math.PI / 2, 0, 0.1);
  chart.position.set(-1.15, 0.836, 0.75);
  chart.receiveShadow = true;
  east.add(chart);

  // 촛불
  const candle = hotspot(new THREE.Group(), "candle");
  const wax = turned([[0, 0.02], [0.034, 0.02], [0.034, 0.165], [0.037, 0.172], [0.034, 0.182], [0.022, 0.178], [0, 0.174]], mat("#f6eedb", { roughness: 0.5 }), 20);
  const holder = turned([[0, 0], [0.085, 0], [0.095, 0.012], [0.09, 0.02], [0.05, 0.012], [0.042, 0.02], [0.044, 0.045], [0.038, 0.047]], brass(), 28);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 18), brass());
  grip.position.set(0.112, 0.022, 0);
  const flame = makeFlame(1.35, "#ffb347");
  flame.position.y = 0.176;
  candle.add(grip);
  const candleLight = new THREE.PointLight("#ffb347", 1.6, 4, 1.6);
  candleLight.position.y = 0.3;
  candle.add(wax, holder, flame, candleLight, hitBox(0.18, 0.35, 0.18, 0, 0.15, 0));
  candle.position.set(0.05, 0.831, 0.6);
  east.add(candle);

  // 별 상자
  const CW = 0.75, CH = 0.4, CD = 0.45;
  const made = makeChest(CW, CH, CD, wood(), brass(), { straps: [-0.24, 0.24], lining: "#7a2f3c" });
  const chest = hotspot(made.group, "chest");
  const lid = made.lid;
  const codeTex = textTexture("---", 256, 128, { bg: "#16301f", color: "#8dffb0", font: "bold 90px monospace" });
  const codePanel = new THREE.Group();
  const codeFace = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: codeTex, toneMapped: false }));
  codeFace.position.z = 0.0125;
  codePanel.add(box(0.2, 0.115, 0.02, brass(), 0, 0, 0), codeFace);
  codePanel.position.set(0, CH * 0.55, CD / 2 + 0.008);
  chest.add(codePanel);
  const starKey = new THREE.Mesh(starGeometry(0.07, 0.03, 0.02), mat("#ffd23f", { metalness: 0.8, roughness: 0.25, emissive: "#8a6200" }));
  starKey.rotation.x = -Math.PI / 2;
  starKey.position.set(0, 0.27, 0.02);
  // 열쇠가 밖에서도 보이도록 높은 받침 위에 올려 둔다
  chest.add(box(CW - 0.08, 0.22, CD - 0.08, mat("#8a2f40", { surface: "velvet", roughness: 1 }), 0, 0.15, 0, 0.03));
  chest.add(starKey);
  chest.add(hitBox(CW + 0.05, CH + 0.25, CD + 0.05, 0, (CH + 0.25) / 2, 0));
  onWall(chest, 1.7, 0, 0.62); // 열린 뚜껑이 둥근 벽의 나무 판에 파묻히지 않게 띄운다
  east.add(chest);

  /* ── 남쪽: 아치형 별 문 ── */
  const south = walls.south;
  // 돌을 쌓아 만든 문틀
  const stones = stoneArch(DOOR_HALF, DOOR_H, 0.16, 0.24, "#8f99c4");
  stones.position.z = 0.04;
  south.add(stones);
  // 문 위·옆을 메우는 벽 조각 (원통 벽의 문 자리 틈)
  const fillerShape = new THREE.Shape();
  fillerShape.moveTo(-DOOR_HALF - 0.12, 0);
  fillerShape.lineTo(-DOOR_HALF - 0.12, WALL_H);
  fillerShape.lineTo(DOOR_HALF + 0.12, WALL_H);
  fillerShape.lineTo(DOOR_HALF + 0.12, 0);
  fillerShape.lineTo(DOOR_HALF, 0);
  fillerShape.lineTo(DOOR_HALF, DOOR_H);
  fillerShape.absarc(0, DOOR_H, DOOR_HALF, 0, Math.PI, false);
  fillerShape.lineTo(-DOOR_HALF, 0);
  fillerShape.closePath();
  const fillerPaper = paper.clone();
  fillerPaper.userData = { worldUv: true };
  fillerPaper.side = THREE.DoubleSide;
  const filler = new THREE.Mesh(new THREE.ShapeGeometry(fillerShape, 24), fillerPaper);
  filler.position.z = -0.01;
  south.add(filler);

  const door = hotspot(new THREE.Group(), "door");
  const leftHinge = new THREE.Group();
  leftHinge.position.set(-DOOR_HALF, 0, 0);
  const doorWood = mat("#8a5f3c", { surface: "wood", roughness: 0.5 });
  const bands = (side: -1 | 1) => {
    const g = new THREE.Group();
    const k = new Kit();
    const nails: [number, number, number][] = [];
    for (const y of [0.42, 1.72]) {
      k.box(DOOR_HALF - 0.1, 0.055, 0.01, -side * (DOOR_HALF / 2 - 0.03), y, 0.038);
      k.add(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 18), place(-side * (DOOR_HALF - 0.08), y, 0.038, [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 4; i++) nails.push([-side * (0.08 + i * 0.17), y, 0.043]);
    }
    g.add(k.mesh(brass()), rivets(nails, 0.011, brass()));
    return g;
  };
  leftHinge.add(archLeaf(-1, DOOR_HALF, DOOR_H, 0.07, doorWood), bands(-1));
  const rightHinge = new THREE.Group();
  rightHinge.position.set(DOOR_HALF, 0, 0);
  rightHinge.add(archLeaf(1, DOOR_HALF, DOOR_H, 0.07, doorWood), bands(1));
  // 별 자물쇠 (오른쪽 문짝 가장자리에 걸쳐 있다)
  const lockPlate = turned([[0, 0], [0.17, 0], [0.18, 0.006], [0.178, 0.018], [0.165, 0.024], [0.15, 0.016], [0, 0.016]], brass(), 40);
  lockPlate.rotation.x = Math.PI / 2;
  lockPlate.position.set(-DOOR_HALF, 1.05, 0.036);
  const lockStar = new THREE.Mesh(starGeometry(0.1, 0.042, 0.004), mat("#1a1426", { surface: false, roughness: 0.6 }));
  lockStar.position.set(-DOOR_HALF, 1.05, 0.0525);
  rightHinge.add(lockPlate, lockStar);
  door.add(leftHinge, rightHinge, hitBox(DOOR_HALF * 2, 2.5, 0.2, 0, 1.25, 0.05));
  south.add(door);
  const flames: THREE.Group[] = [flame, ...lanternParts.map((p) => p.fire)];
  // 문 양옆 벽등
  for (const x of [-1.15, 1.15]) {
    const sconce = new THREE.Group();
    const plate = turned([[0, 0], [0.062, 0], [0.066, 0.008], [0.05, 0.016], [0.02, 0.022], [0, 0.03]], brass(), 24);
    plate.rotation.x = Math.PI / 2;
    const metal = new Kit();
    metal.add(pipe([[0, 0, 0.02], [0, -0.05, 0.06], [0, -0.045, 0.11], [0, 0.0, 0.125]], 0.009));
    metal.add(new THREE.CylinderGeometry(0.036, 0.018, 0.03, 18), place(0, 0.012, 0.125));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.021, 0.12, 16), mat("#f6eedb", { roughness: 0.5 }));
    stick.position.set(0, 0.085, 0.125);
    const bulb = makeFlame(1.5, "#ffcf8a");
    bulb.position.set(0, 0.145, 0.125);
    flames.push(bulb);
    sconce.add(plate, metal.mesh(brass()), stick);
    const glow = new THREE.PointLight("#ffcf8a", 1.2, 3, 1.5);
    glow.position.set(0, 0.1, 0.25);
    sconce.add(bulb, glow);
    onWall(sconce, x, 1.85, 0.02);
    south.add(sconce);
  }
  const doorLight = new THREE.PointLight("#c8d4ff", 0, 6, 1.3);
  doorLight.position.set(0, 1.5, 0.8);
  south.add(doorLight);

  // 달 모양 변화 포스터
  const posterTex = canvasTexture(512, 660, (g) => {
    g.scale(2, 2);
    g.fillStyle = "#e9e1c8";
    g.fillRect(0, 0, 256, 330);
    g.strokeStyle = "#8a7350";
    g.lineWidth = 8;
    g.strokeRect(4, 4, 248, 322);
    g.strokeStyle = "rgba(43,47,74,0.35)";
    g.lineWidth = 1.5;
    g.strokeRect(16, 16, 224, 298);
    // 초승달 → 반달 → 볼록달 → 보름달
    for (let i = 0; i < 4; i++) {
      const cx = 74 + (i % 2) * 108;
      const cy = 95 + Math.floor(i / 2) * 140;
      g.fillStyle = "#26306a";
      g.beginPath();
      g.arc(cx, cy, 40, 0, Math.PI * 2);
      g.fill();
      // 밝은 쪽이 종이에 묻히지 않게 진한 노랑으로 칠하고 달마다 테를 두른다
      g.fillStyle = "#ffcf3f";
      g.fill(new Path2D(moonLit(i, cx, cy, 40)));
      g.strokeStyle = "#8a5a14";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, 41, 0, Math.PI * 2);
      g.stroke();
    }
  });
  const poster = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.97), mat("#ffffff", { map: posterTex, roughness: 0.75 })), "poster");
  poster.add(moulding(0.75, 0.97, PROFILE.plain, wood()));
  onWall(poster, -1.9, 1.45, 0.03);
  south.add(poster);

  // 관측용 의자
  const stool = hotspot(new THREE.Group(), "stool");
  stool.add(turned([[0, 0.5], [0.2, 0.5], [0.225, 0.515], [0.23, 0.53], [0.22, 0.548], [0.2, 0.552], [0, 0.552]], wood(), 36));
  stool.add(turned([[0, 0.55], [0.19, 0.55], [0.205, 0.565], [0.2, 0.583], [0.16, 0.597], [0, 0.602]], mat("#4d6aa8", { surface: "velvet", roughness: 0.95 }), 36));
  const stoolLegs = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    stoolLegs.add(rod([Math.sin(a) * 0.19, 0, Math.cos(a) * 0.19], [Math.sin(a) * 0.12, 0.51, Math.cos(a) * 0.12], 0.018, 0.024));
  }
  stoolLegs.add(new THREE.TorusGeometry(0.158, 0.011, 8, 30), place(0, 0.22, 0, [Math.PI / 2, 0, 0]));
  stool.add(stoolLegs.mesh(darkWood()));
  stool.position.set(1.7, 0, 1.0);
  south.add(stool);

  /* ── 꾸밈: 둥근 벽에 붙인 책장, 말아 둔 지도 통 ── */
  const shelf = new THREE.Group();
  const sk = new Kit();
  sk.box(0.035, 1.5, 0.3, -0.45, 0.75, 0).box(0.035, 1.5, 0.3, 0.45, 0.75, 0).box(0.87, 1.46, 0.02, 0, 0.76, -0.14);
  for (const y of [0.06, 0.5, 0.94, 1.4]) sk.box(0.87, 0.03, 0.29, 0, y, 0);
  sk.box(0.98, 0.04, 0.34, 0, 1.52, 0.01).box(0.96, 0.05, 0.325, 0, 0.025, 0.005);
  shelf.add(sk.mesh(wood()));
  const tones = ["#4a5590", "#7a4a3a", "#8a6b48", "#3f5a6a", "#6a3f5a", "#5b6a45"];
  shelf.add(books(-0.42, 0.42, 0.075, -0.12, { seed: 3, max: 0.36, depth: 0.22, tones }), books(-0.42, 0.18, 0.515, -0.12, { seed: 8, max: 0.36, depth: 0.22, tones }), books(-0.1, 0.42, 0.955, -0.12, { seed: 5, max: 0.38, depth: 0.22, tones }));
  const vase = turned([[0, 0], [0.05, 0], [0.075, 0.04], [0.08, 0.1], [0.05, 0.16], [0.032, 0.19], [0.045, 0.21]], mat("#c9834f", { surface: "clay", roughness: 0.5 }), 24);
  vase.position.set(0.3, 0.515, 0.02);
  const smallGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), mat("#4f86b8", { surface: "marble", roughness: 0.35 }));
  smallGlobe.position.set(-0.28, 1.09, 0.02);
  shelf.add(vase, smallGlobe, turned([[0, 0.955], [0.06, 0.955], [0.05, 0.97], [0.012, 0.98], [0.012, 1.01]], brass(), 18).translateX(-0.28).translateZ(0.02));
  onWall(shelf, -1.85, 0, 0.2);
  north.add(shelf);

  const maps = new THREE.Group();
  maps.add(turned([[0, 0], [0.13, 0], [0.14, 0.02], [0.13, 0.2], [0.15, 0.4], [0.158, 0.41], [0.15, 0.42], [0.14, 0.41], [0.12, 0.2]], mat("#b98a55", { surface: "rope", roughness: 0.95 }), 28));
  const rolls = new Kit();
  [[0.05, 0.02, 0.72], [-0.05, 0.05, 0.8], [0.01, -0.06, 0.66], [-0.06, -0.03, 0.74], [0.07, -0.05, 0.84]].forEach(([x, z, h], i) => {
    rolls.add(rod([x * 0.6, 0.03, z * 0.6], [x * 1.9, h, z * 1.9], 0.024, 0.024, 14), null, i % 2 ? "#efe2c0" : "#e2d0a4");
    rolls.add(rod([x * 1.42, h * 0.62, z * 1.42], [x * 1.47, h * 0.65, z * 1.47], 0.0252, 0.0252, 14), null, i % 2 ? "#b8443a" : "#3f5aa0");
  });
  maps.add(rolls.mesh(mat("#ffffff", { surface: "paper", vertexColors: true, roughness: 0.9 })));
  onWall(maps, -2.05, 0, 0.32);
  east.add(maps);

  /* ── 상태 반영 ── */
  let spinning = false;

  return {
    scene,
    shade: [{ half: R, height: WALL_H, round: true }],
    walk: { half: R, round: true, solids: [telescope, globeLamp, orrery, desk, chest, stool, shelf, maps] },
    closeups: {
      telescope: { scene: "north", eye: v(0, 1.55, -0.5), look: v(0, 1.15, -2.3), hotspots: ["telescope"] },
      orrery: { scene: "west", eye: v(-1.15, 1.7, 0), look: v(-3.2, 0.85, 0), hotspots: ["orrery"] },
      desk: { scene: "east", eye: v(1.2, 1.55, -0.6), look: v(3.0, 0.7, -0.6), hotspots: ["drawer", "chart", "candle"] },
      chest: { scene: "east", eye: v(1.35, 1.35, 1.4), look: v(2.72, 0.3, 1.7), hotspots: ["chest"] },
      door: { scene: "south", eye: v(0, 1.45, 1.4), look: v(0, 1.3, 3.6), hotspots: ["door"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const lit = s.inputs.lanterns ?? LANTERN_START;
      lanternParts.forEach((p, i) => {
        const on = !!f.lightsOn || lit[i] === "1";
        p.flame.visible = on;
        p.light.intensity = on ? 1.4 : 0;
        p.glassMat.color.set(on ? "#ffd76a" : "#6a7090");
      });
      spinning = !!f.lightsOn;
      sunMat.color.set(f.lightsOn ? "#ffe07a" : "#8a7a40");
      sunHalo.visible = !!f.lightsOn;
      sunLight.intensity = f.lightsOn ? 2 : 0;
      animate(ordrawer, { position: f.lightsOn ? ordrawerOpen : ordrawerClosed });
      lens.visible = !!f.lightsOn && !f.lensTaken;

      animate(drawer, { position: f.drawerOpen ? drawerOpen : drawerClosed });
      tubeItem.visible = !!f.drawerOpen && !f.tubeTaken;

      eyepiece.visible = !!f.lensOn;
      socket.visible = !f.lensOn;

      animate(lid, { rotation: e(f.chestOpen ? -1.55 : 0, 0, 0) }); // 더 젖히면 벽을 뚫는다
      starKey.visible = !!f.chestOpen && !f.keyTaken;
      codePanel.visible = !f.chestOpen;

      animate(leftHinge, { rotation: e(0, f.doorOpen ? -1.6 : 0, 0) });
      animate(rightHinge, { rotation: e(0, f.doorOpen ? 1.6 : 0, 0) });
      doorLight.intensity = f.doorOpen ? 5 : 0;
    },
    tick(t) {
      // 촛불·등불이 살짝 일렁인다
      candleLight.intensity = 1.6 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 13.1) * 0.12;
      flames.forEach((f) => f.userData.tick(t));
      lanternParts.forEach((p, i) => {
        if (p.light.intensity > 0) p.light.intensity = 1.4 + Math.sin(t * 5 + i) * 0.12;
        p.group.rotation.z = Math.sin(t * 0.8 + i) * 0.03;
      });
      if (spinning) planets.forEach((p) => (p.arm.rotation.y += p.speed * 0.01));
      moonBall.rotation.y = t * 0.2;
      sky.rotation.y = t * 0.004; // 하늘이 아주 천천히 돈다
    },
  };
}
