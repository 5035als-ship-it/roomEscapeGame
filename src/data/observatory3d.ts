import * as THREE from "three";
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
import { LANTERN_START } from "./observatory";

/**
 * 「별의 천문대」 3D 버전.
 * 둥근 방 위에 돔 지붕. 북쪽 돔이 갈라진 틈으로 밤하늘이 보이고, 망원경이 그 틈을 겨눈다.
 */

const R = 3.6; // 방 반지름
const WALL_H = 2.6; // 벽 높이 (그 위는 돔)
const DOOR_HALF = 0.72;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#c99a48", { metalness: 0.8, roughness: 0.3 });
const darkWood = () => mat("#4a3528", { roughness: 0.8 });
const wood = () => mat("#6b4a33", { roughness: 0.75 });
const navy = () => mat("#38406a", { roughness: 0.7 });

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

/** 별 모양 판 (열쇠·자물쇠 장식) */
function starGeometry(outer: number, inner: number, depth: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i + Math.PI / 2;
    const r = i % 2 ? inner : outer;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}

/** 아치형 문짝 하나. side=-1 이면 왼쪽 문(경첩이 왼쪽), 1 이면 오른쪽 */
function doorLeaf(side: -1 | 1) {
  const w = DOOR_HALF, h = 1.9;
  const shape = new THREE.Shape();
  if (side === -1) {
    // 경첩(x=0)에서 문 가운데(x=w)까지
    shape.moveTo(0, 0);
    shape.lineTo(w, 0);
    shape.lineTo(w, h + w);
    shape.absarc(w, h, w, Math.PI / 2, Math.PI, false);
    shape.lineTo(0, 0);
  } else {
    shape.moveTo(0, 0);
    shape.lineTo(-w, 0);
    shape.lineTo(-w, h + w);
    shape.absarc(-w, h, w, Math.PI / 2, 0, true);
    shape.lineTo(0, 0);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
  geo.translate(0, 0, -0.035);
  const m = new THREE.Mesh(geo, mat("#5a3e2b", { roughness: 0.7 }));
  m.castShadow = true;
  return m;
}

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
    grad.addColorStop(0, "#050816");
    grad.addColorStop(0.5, "#0b1026");
    grad.addColorStop(1, "#1a2140");
    g.fillStyle = grad;
    g.fillRect(0, 0, 2048, 1024);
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
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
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
  const planks = canvasTexture(512, 512, (g) => {
    for (let row = 0; row < 8; row++) {
      g.fillStyle = row % 2 ? "#3b2c22" : "#35271e";
      g.fillRect(0, row * 64, 512, 64);
      g.fillStyle = "#2a1f18";
      g.fillRect(0, row * 64, 512, 3);
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), mat("#ffffff", { map: planks, roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* 둥근 벽 (남쪽 문 자리는 비운다) + 돔 (북쪽에 관측 틈) */
  const doorGap = 2 * Math.asin((DOOR_HALF + 0.08) / R);
  const wallMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, WALL_H, 72, 1, true, doorGap / 2, Math.PI * 2 - doorGap),
    mat("#232a45", { side: THREE.BackSide, roughness: 0.9 })
  );
  wallMesh.position.y = WALL_H / 2;
  wallMesh.receiveShadow = true;
  scene.add(wallMesh);
  // 걸레받이
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.02, R - 0.02, 0.14, 72, 1, true, doorGap / 2, Math.PI * 2 - doorGap),
    mat("#1a1426", { side: THREE.BackSide })
  );
  base.position.y = 0.07;
  scene.add(base);

  // 돔: 북쪽(-z, phi=3π/2)에 틈을 남긴다
  const slit = 0.55;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, 72, 24, (Math.PI * 3) / 2 + slit / 2, Math.PI * 2 - slit, 0, Math.PI / 2),
    mat("#1d2340", { side: THREE.BackSide, roughness: 0.9 })
  );
  dome.position.y = WALL_H;
  scene.add(dome);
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
  arc(Math.PI / 2 - slit / 2, mat("#4a5280"), 0.06);
  arc(Math.PI / 2 + slit / 2, mat("#4a5280"), 0.06);
  // 벽 위 테두리
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.06, 8, 96), navy());
  ring.rotation.x = Math.PI / 2;
  ring.position.y = WALL_H;
  scene.add(ring);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, R);
    scene.add(g);
    walls[name] = g;
  }

  /* ── 북쪽: 망원경 ── */
  const north = walls.north;
  const telescope = hotspot(new THREE.Group(), "telescope");
  const legMat = () => mat("#8a7350", { roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.3, 8), legMat());
    leg.position.set(Math.sin(a) * 0.25, 0.6, Math.cos(a) * 0.25);
    leg.rotation.set(-Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38); // 아래쪽이 바깥으로 벌어지게
    leg.castShadow = true;
    telescope.add(leg);
  }
  const mount = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), mat("#6b4a14", { metalness: 0.5, roughness: 0.4 }));
  mount.position.y = 1.25;
  telescope.add(mount);
  const tube = new THREE.Group();
  tube.position.y = 1.25;
  tube.rotation.set(-0.62, 0, 0.35); // 돔 틈 쪽 하늘을 비스듬히 겨눈다
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.5, 24), brass());
  body.position.y = 0.4;
  body.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.18, 24), mat("#b8893a", { metalness: 0.8, roughness: 0.3 }));
  cap.position.y = 1.12;
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12), mat("#2a2a35"));
  socket.position.y = -0.41;
  const eyepiece = new THREE.Group();
  const eyeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 12), brass());
  const eyeLens = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), new THREE.MeshBasicMaterial({ color: "#9fd6ff" }));
  eyeLens.rotation.x = Math.PI / 2;
  eyeLens.position.y = -0.081;
  eyepiece.add(eyeTube, eyeLens);
  eyepiece.position.y = -0.43;
  tube.add(body, cap, socket, eyepiece);
  telescope.add(tube);
  telescope.add(hitBox(0.7, 2.2, 0.9, 0, 1.1, -0.1));
  telescope.position.set(0, 0, 1.4);
  north.add(telescope);

  // 달 램프
  const globeLamp = hotspot(new THREE.Group(), "globeLamp");
  globeLamp.add(box(0.55, 0.7, 0.45, darkWood(), 0, 0.35, 0));
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshBasicMaterial({ color: "#e8d7a8" }));
  moonBall.position.y = 0.88;
  const moonGlow = new THREE.PointLight("#e8d7a8", 0.8, 3, 1.5);
  moonGlow.position.y = 0.88;
  globeLamp.add(moonBall, moonGlow);
  onWall(globeLamp, 1.9, 0, 0.35);
  north.add(globeLamp);

  /* ── 서쪽: 등불과 태양계 모형 ── */
  const west = walls.west;
  const lanternParts = [-1.5, -0.5, 0.5, 1.5].map((x, i) => {
    const g = hotspot(new THREE.Group(), "lantern", { i: String(i) });
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.2, 4), mat("#8a8fae"));
    chain.position.y = 0.75;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.13, 0.08, 6), brass());
    top.position.y = 0.18;
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 6), brass());
    bottom.position.y = -0.17;
    const glassMat = new THREE.MeshStandardMaterial({ color: "#6a7090", transparent: true, opacity: 0.6, roughness: 0.2 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 6), glassMat);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffd76a" }));
    flame.scale.y = 1.5;
    const light = new THREE.PointLight("#ffc861", 0, 3.5, 1.6);
    g.add(chain, top, bottom, glass, flame, light, hitBox(0.3, 0.45, 0.3));
    g.position.set(x, 2.0, 1.0);
    west.add(g);
    return { glassMat, flame, light, group: g };
  });

  const orrery = hotspot(new THREE.Group(), "orrery");
  orrery.add(box(0.7, 0.62, 0.55, darkWood(), 0, 0.31, 0)); // 받침대
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), brass());
  pole.position.y = 0.87;
  orrery.add(pole);
  const solar = new THREE.Group();
  solar.position.y = 1.15;
  const sunMat = new THREE.MeshBasicMaterial({ color: "#8a7a40" });
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), sunMat);
  solar.add(sunBall);
  const planets = [
    { r: 0.2, size: 0.025, c: "#c0a080", a: 0.6, speed: 1.6 },
    { r: 0.3, size: 0.035, c: "#d9a85a", a: 2.4, speed: 1.1 },
    { r: 0.4, size: 0.04, c: "#4f8ad1", a: 4.0, speed: 0.8 },
    { r: 0.5, size: 0.032, c: "#c0533a", a: 5.3, speed: 0.6 },
  ].map((p) => {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.004, 4, 64), brass());
    orbit.rotation.x = Math.PI / 2;
    const arm = new THREE.Group();
    const planet = new THREE.Mesh(new THREE.SphereGeometry(p.size, 14, 10), mat(p.c, { roughness: 0.6 }));
    planet.position.x = p.r;
    arm.add(planet);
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
  ordrawer.add(box(0.36, 0.14, 0.04, wood(), 0, 0, 0.27));
  ordrawer.add(box(0.32, 0.02, 0.4, mat("#1a1426"), 0, -0.06, 0.06));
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
  const deskTop = box(2.0, 0.06, 0.7, wood(), 0, 0.8, 0);
  desk.add(deskTop);
  [[-0.92, -0.28], [0.92, -0.28], [-0.92, 0.28], [0.92, 0.28]].forEach(([x, z]) => desk.add(box(0.07, 0.77, 0.07, darkWood(), x, 0.385, z)));
  desk.add(box(0.8, 0.14, 0.62, darkWood(), 0.1, 0.7, -0.02));
  desk.position.set(-0.6, 0, 0.75);
  east.add(desk);

  const drawer = hotspot(new THREE.Group(), "drawer");
  drawer.add(box(0.72, 0.12, 0.03, wood(), 0, 0, 0.31));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brass());
  knob.position.set(0, 0, 0.335);
  drawer.add(knob);
  drawer.add(box(0.66, 0.02, 0.6, mat("#1a1426"), 0, -0.05, 0));
  drawer.add(box(0.02, 0.09, 0.6, mat("#1a1426"), -0.33, -0.01, 0));
  drawer.add(box(0.02, 0.09, 0.6, mat("#1a1426"), 0.33, -0.01, 0));
  const tubeItem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 16), brass());
  tubeItem.rotation.z = Math.PI / 2;
  tubeItem.position.set(0, -0.01, 0.05);
  drawer.add(tubeItem, hitBox(0.72, 0.18, 0.7, 0, 0, 0.05));
  east.add(drawer);
  const drawerClosed = v(-0.5, 0.7, 0.75);
  const drawerOpen = v(-0.5, 0.7, 1.25);

  // 별자리 수첩
  const chartTex = canvasTexture(256, 160, (g) => {
    g.fillStyle = "#e9e1c8";
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = "#2b2f4a";
    g.strokeStyle = "rgba(43,47,74,0.4)";
    const groups = [[[30, 90], [50, 50], [70, 85]], [[110, 40], [125, 45], [140, 55], [150, 70], [155, 95], [175, 100], [180, 75]], [[215, 60], [215, 30], [215, 100], [195, 60], [235, 60]]];
    for (const pts of groups) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      pts.forEach(([x, y]) => {
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI * 2);
        g.fill();
      });
    }
  });
  const chart = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.23), mat("#ffffff", { map: chartTex, roughness: 0.9 })), "chart");
  chart.rotation.set(-Math.PI / 2, 0, 0.1);
  chart.position.set(-1.15, 0.832, 0.75);
  chart.receiveShadow = true;
  east.add(chart);

  // 촛불
  const candle = hotspot(new THREE.Group(), "candle");
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 16), mat("#efe6d2", { roughness: 0.6 }));
  wax.position.y = 0.09;
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.02, 20), brass());
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffb347" }));
  flame.scale.y = 1.8;
  flame.position.y = 0.22;
  const candleLight = new THREE.PointLight("#ffb347", 1.6, 4, 1.6);
  candleLight.position.y = 0.3;
  candle.add(wax, holder, flame, candleLight, hitBox(0.18, 0.35, 0.18, 0, 0.15, 0));
  candle.position.set(0.05, 0.83, 0.6);
  east.add(candle);

  // 별 상자
  const chest = hotspot(new THREE.Group(), "chest");
  const CW = 0.75, CH = 0.4, CD = 0.45;
  chest.add(box(CW, 0.04, CD, mat("#1a1426"), 0, 0.02, 0));
  chest.add(box(CW, CH, 0.04, wood(), 0, CH / 2, -CD / 2 + 0.02));
  chest.add(box(CW, CH, 0.04, wood(), 0, CH / 2, CD / 2 - 0.02));
  chest.add(box(0.04, CH, CD, wood(), -CW / 2 + 0.02, CH / 2, 0));
  chest.add(box(0.04, CH, CD, wood(), CW / 2 - 0.02, CH / 2, 0));
  [-0.26, 0.26].forEach((x) => chest.add(box(0.05, CH + 0.01, CD + 0.01, brass(), x, CH / 2, 0)));
  const codeTex = textTexture("---", 128, 64, { bg: "#1f2a22", color: "#7cf29a", font: "bold 40px monospace" });
  const codePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), mat("#ffffff", { map: codeTex, emissive: "#7cf29a", emissiveIntensity: 0.2, emissiveMap: codeTex }));
  codePanel.position.set(0, CH * 0.55, CD / 2 + 0.002);
  chest.add(codePanel);
  const lid = new THREE.Group();
  lid.position.set(0, CH, -CD / 2);
  const lidBody = new THREE.Mesh(new THREE.CylinderGeometry(CD / 2, CD / 2, CW, 20, 1, false, 0, Math.PI), mat("#6b4a33", { roughness: 0.7 }));
  lidBody.rotation.z = Math.PI / 2;
  lidBody.position.z = CD / 2;
  lidBody.castShadow = true;
  lid.add(lidBody);
  chest.add(lid);
  const starKey = new THREE.Mesh(starGeometry(0.07, 0.03, 0.02), mat("#ffd23f", { metalness: 0.8, roughness: 0.25, emissive: "#6a4a00" }));
  starKey.rotation.x = -Math.PI / 2;
  starKey.position.set(0, 0.27, 0.02);
  // 열쇠가 밖에서도 보이도록 높은 받침 위에 올려 둔다
  chest.add(box(CW - 0.1, 0.24, CD - 0.1, mat("#5a1f2a", { roughness: 1 }), 0, 0.14, 0));
  chest.add(starKey);
  chest.add(hitBox(CW + 0.05, CH + 0.25, CD + 0.05, 0, (CH + 0.25) / 2, 0));
  onWall(chest, 1.7, 0, 0.45);
  east.add(chest);

  /* ── 남쪽: 아치형 별 문 ── */
  const south = walls.south;
  // 문틀
  const frameMat = () => mat("#4a5280", { roughness: 0.6 });
  south.add(box(0.12, 1.9, 0.16, frameMat(), -DOOR_HALF - 0.06, 0.95, 0));
  south.add(box(0.12, 1.9, 0.16, frameMat(), DOOR_HALF + 0.06, 0.95, 0));
  const arch = new THREE.Mesh(new THREE.TorusGeometry(DOOR_HALF + 0.06, 0.07, 8, 32, Math.PI), frameMat());
  arch.position.set(0, 1.9, 0);
  south.add(arch);
  // 문 위·옆을 메우는 벽 조각 (원통 벽의 문 자리 틈)
  const fillerShape = new THREE.Shape();
  fillerShape.moveTo(-DOOR_HALF - 0.12, 0);
  fillerShape.lineTo(-DOOR_HALF - 0.12, WALL_H);
  fillerShape.lineTo(DOOR_HALF + 0.12, WALL_H);
  fillerShape.lineTo(DOOR_HALF + 0.12, 0);
  fillerShape.lineTo(DOOR_HALF, 0);
  fillerShape.lineTo(DOOR_HALF, 1.9);
  fillerShape.absarc(0, 1.9, DOOR_HALF, 0, Math.PI, false);
  fillerShape.lineTo(-DOOR_HALF, 0);
  fillerShape.closePath();
  const filler = new THREE.Mesh(new THREE.ShapeGeometry(fillerShape), mat("#232a45", { side: THREE.DoubleSide, roughness: 0.9 }));
  filler.position.z = -0.01;
  south.add(filler);

  const door = hotspot(new THREE.Group(), "door");
  const leftHinge = new THREE.Group();
  leftHinge.position.set(-DOOR_HALF, 0, 0);
  leftHinge.add(doorLeaf(-1));
  const rightHinge = new THREE.Group();
  rightHinge.position.set(DOOR_HALF, 0, 0);
  rightHinge.add(doorLeaf(1));
  // 별 자물쇠 (오른쪽 문짝 가장자리에 걸쳐 있다)
  const lockPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 32), brass());
  lockPlate.rotation.x = Math.PI / 2;
  lockPlate.position.set(-DOOR_HALF, 1.05, 0.05);
  const lockStar = new THREE.Mesh(starGeometry(0.1, 0.042, 0.01), mat("#1a1426"));
  lockStar.position.set(-DOOR_HALF, 1.05, 0.06);
  rightHinge.add(lockPlate, lockStar);
  door.add(leftHinge, rightHinge, hitBox(DOOR_HALF * 2, 2.5, 0.2, 0, 1.25, 0.05));
  south.add(door);
  // 문 양옆 벽등
  for (const x of [-1.15, 1.15]) {
    const sconce = new THREE.Group();
    sconce.add(box(0.08, 0.16, 0.06, brass(), 0, 0, 0.03));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffd9a0" }));
    bulb.position.set(0, 0.1, 0.1);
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
  const posterTex = canvasTexture(256, 330, (g) => {
    g.fillStyle = "#e9e1c8";
    g.fillRect(0, 0, 256, 330);
    g.strokeStyle = "#8a7350";
    g.lineWidth = 8;
    g.strokeRect(4, 4, 248, 322);
    for (let i = 0; i < 4; i++) {
      const cx = 70 + (i % 2) * 116;
      const cy = 95 + Math.floor(i / 2) * 140;
      g.fillStyle = "#2b2f4a";
      g.beginPath();
      g.arc(cx, cy, 42, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e9e1c8";
      g.beginPath();
      g.arc(cx + (i - 1.5) * 18, cy, 42, 0, Math.PI * 2);
      g.fill();
    }
  });
  const poster = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.97), mat("#ffffff", { map: posterTex })), "poster");
  onWall(poster, -1.9, 1.45, 0.03);
  south.add(poster);

  // 관측용 의자
  const stool = hotspot(new THREE.Group(), "stool");
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), wood());
  seat.position.y = 0.55;
  seat.castShadow = true;
  stool.add(seat);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 8), darkWood());
    leg.position.set(Math.sin(a) * 0.14, 0.27, Math.cos(a) * 0.14);
    leg.rotation.set(-Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    stool.add(leg);
  }
  stool.position.set(1.7, 0, 1.0);
  south.add(stool);

  /* ── 상태 반영 ── */
  let spinning = false;

  return {
    scene,
    walk: { half: R, round: true, solids: [telescope, globeLamp, orrery, desk, chest, stool] },
    closeups: {
      telescope: { scene: "north", eye: v(0, 1.55, -0.5), look: v(0, 1.15, -2.3), hotspots: ["telescope"] },
      orrery: { scene: "west", eye: v(-1.3, 1.6, 0), look: v(-3.2, 1.2, 0), hotspots: ["orrery"] },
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
      sunMat.color.set(f.lightsOn ? "#ffd23f" : "#8a7a40");
      sunLight.intensity = f.lightsOn ? 2 : 0;
      animate(ordrawer, { position: f.lightsOn ? ordrawerOpen : ordrawerClosed });
      lens.visible = !!f.lightsOn && !f.lensTaken;

      animate(drawer, { position: f.drawerOpen ? drawerOpen : drawerClosed });
      tubeItem.visible = !!f.drawerOpen && !f.tubeTaken;

      eyepiece.visible = !!f.lensOn;
      socket.visible = !f.lensOn;

      animate(lid, { rotation: e(f.chestOpen ? -1.9 : 0, 0, 0) });
      starKey.visible = !!f.chestOpen && !f.keyTaken;
      codePanel.visible = !f.chestOpen;

      animate(leftHinge, { rotation: e(0, f.doorOpen ? -1.6 : 0, 0) });
      animate(rightHinge, { rotation: e(0, f.doorOpen ? 1.6 : 0, 0) });
      doorLight.intensity = f.doorOpen ? 5 : 0;
    },
    tick(t) {
      // 촛불·등불이 살짝 일렁인다
      candleLight.intensity = 1.6 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 13.1) * 0.12;
      flame.scale.y = 1.8 + Math.sin(t * 9) * 0.15;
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
