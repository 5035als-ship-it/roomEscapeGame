import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, svgTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { BOW, chartSvg, codebookSvg, knotBoardSvg } from "./cabin";

/**
 * 「폭풍의 선장실」 3D 버전.
 * 나무 판자로 짠 낮은 선실. 배 앞쪽(북)엔 둥근 창·망원경·배 운전대·나침반·배 종,
 * 배 오른쪽(동)엔 지도 탁자와 흔들리는 랜턴, 배 뒤쪽(남)엔 쇠문과 매듭판,
 * 배 왼쪽(서)엔 그물 침대·천장 나무 기둥·보물 상자. 배가 파도에 맞춰 아주 살짝 기우뚱거린다.
 */

const HALF = 3.0;
const HEIGHT = 2.6;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#c99a48", { metalness: 0.8, roughness: 0.3 });
const iron = () => mat("#4a4a50", { metalness: 0.7, roughness: 0.5 });
const wood = () => mat("#6b4422", { roughness: 0.75 });
const darkWood = () => mat("#3a2414", { roughness: 0.85 });
const ropeMat = () => mat("#c9a66a", { roughness: 1 });

const svgDoc = (inner: string, w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`;

const plankTex = canvasTexture(256, 256, (g) => {
  const tones = ["#5a3b24", "#4f331f", "#63422a", "#553620"];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % tones.length];
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(0, i * 32 + 30, 256, 2);
    g.fillStyle = "#24160c";
    g.beginPath();
    g.arc(((i * 83) % 220) + 18, i * 32 + 16, 2, 0, Math.PI * 2);
    g.fill();
  }
});
plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(256, 256, (g) => {
  const tones = ["#4a301d", "#3f2817", "#553722", "#3a2414"];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[(i * 3) % tones.length];
    g.fillRect(i * 32, 0, 32, 256);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(i * 32 + 30, 0, 2, 256);
    g.fillRect(i * 32, (i * 71) % 256, 32, 2);
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);

/** 둥근 창 밖 하늘과 먼 등대 (고정) */
const skyTex = canvasTexture(256, 256, (g) => {
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#2a3346");
  grd.addColorStop(1, "#5a6a80");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#efe6d2";
  g.fillRect(186, 96, 10, 40);
  g.fillStyle = "#ffe9a0";
  g.fillRect(184, 90, 14, 8);
  g.fillStyle = "#3a2a1a";
  g.fillRect(204, 80, 2, 56);
});
/** 둥근 창 밖 파도 (위쪽은 투명, 옆으로 흘러간다) */
const waveTex = canvasTexture(512, 256, (g) => {
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = "#1d3a52";
  g.beginPath();
  g.moveTo(0, 256);
  for (let x = 0; x <= 512; x += 8) g.lineTo(x, 132 + Math.sin((x / 512) * Math.PI * 6) * 12 + Math.sin((x / 512) * Math.PI * 14) * 4);
  g.lineTo(512, 256);
  g.closePath();
  g.fill();
  g.strokeStyle = "#9fc3d8";
  g.lineWidth = 4;
  for (let row = 0; row < 3; row++) {
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const y = 140 + row * 34 + Math.sin((x / 512) * Math.PI * (6 + row * 2) + row) * 8;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
});
waveTex.wrapS = THREE.RepeatWrapping;

/** 나침반 방향판 (위쪽 = 북) */
const cardTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#f1e6c8";
  g.beginPath();
  g.arc(128, 128, 126, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#2a1d10";
  g.lineWidth = 3;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const r1 = i % 4 ? 112 : 100;
    g.beginPath();
    g.moveTo(128 + Math.sin(a) * r1, 128 - Math.cos(a) * r1);
    g.lineTo(128 + Math.sin(a) * 122, 128 - Math.cos(a) * 122);
    g.stroke();
  }
  g.fillStyle = "#2a1d10";
  g.font = "bold 34px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  ["북", "동", "남", "서"].forEach((d, i) => {
    const a = (i * Math.PI) / 2;
    g.save();
    g.translate(128 + Math.sin(a) * 76, 128 - Math.cos(a) * 76);
    g.rotate(a);
    g.fillText(d, 0, 0);
    g.restore();
  });
});

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = plankTex.clone();
  tex.repeat.set(w / 1.6, h / 1.6);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

function texPlane(tex: THREE.Texture, w: number, h: number) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.9 }));
}

export function createCabin3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0806");
  scene.fog = new THREE.Fog("#0a0806", 6, 13);

  scene.add(new THREE.HemisphereLight("#8a7a6a", "#1a120a", 0.9));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#2a1a0e"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 천장 가로 천장 나무 기둥 (배 앞쪽 ↔ 배 뒤쪽 방향으로 늘어선 늑골)
  for (let i = -2; i <= 2; i++) {
    const rib = box(HALF * 2, 0.14, 0.16, darkWood(), 0, HEIGHT - 0.07, i * 1.2);
    rib.userData.noPick = true;
    scene.add(rib);
  }

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
    g.add(box(HALF * 2, 0.16, 0.08, darkWood(), 0, 0.08, 0.04)); // 걸레받이
    // 세로 늑골
    for (const x of [-HALF + 0.3, HALF - 0.3]) g.add(box(0.2, HEIGHT, 0.1, darkWood(), x, HEIGHT / 2, 0.05));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 배 앞쪽 (북): 둥근 창·망원경·배 운전대·나침반·종 ── */
  const north = walls.north;
  const porthole = hotspot(new THREE.Group(), "porthole");
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 12, 40), brass());
  const sky = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ map: skyTex }));
  sky.position.z = -0.01;
  const waves = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ map: waveTex, transparent: true }));
  waves.position.z = 0.0;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ color: "#a0c0d0", transparent: true, opacity: 0.12, metalness: 0.2, roughness: 0.05 }));
  glass.position.z = 0.02;
  porthole.add(ring, sky, waves, glass);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), brass());
    bolt.position.set(Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0.02);
    porthole.add(bolt);
  }
  porthole.position.set(-1.7, 1.6, 0.03);
  north.add(porthole);
  const seaLight = new THREE.PointLight("#8fb0d0", 1.2, 3, 1.5);
  seaLight.position.set(-1.7, 1.6, 0.6);
  north.add(seaLight);

  const telescope = hotspot(new THREE.Group(), "telescope");
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6), darkWood());
    leg.position.set(Math.cos(a) * 0.17, 0.62, Math.sin(a) * 0.17);
    leg.rotation.set(Math.sin(a) * 0.26, 0, -Math.cos(a) * 0.26);
    telescope.add(leg);
  }
  const scope = new THREE.Group();
  const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 16), brass());
  const tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 16), brass());
  tube2.position.y = -0.36;
  const tube3 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.06, 16), mat("#a07a30", { metalness: 0.8, roughness: 0.3 }));
  tube3.position.y = 0.26;
  scope.add(tube1, tube2, tube3);
  scope.position.set(0, 1.3, 0);
  // 둥근 창(왼쪽 앞, 조금 위)을 겨눈다
  scope.rotation.set(-1.3, 0.85, 0, "YXZ");
  telescope.add(scope, hitBox(0.45, 1.5, 0.45, 0, 0.8, 0));
  telescope.position.set(-0.7, 0, 0.8);
  north.add(telescope);

  const wheel = hotspot(new THREE.Group(), "wheel");
  wheel.add(box(0.22, 0.95, 0.22, wood(), 0, 0.475, 0));
  const wheelRot = new THREE.Group();
  wheelRot.position.set(0, 1.25, 0.14);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 10, 40), wood());
  wheelRot.add(rim);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.62, 8), wood());
    spoke.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheelRot.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16), brass());
  hub.rotation.x = Math.PI / 2;
  wheelRot.add(hub);
  wheel.add(wheelRot, hitBox(1.1, 1.8, 0.4, 0, 0.9, 0.1));
  wheel.position.set(0.6, 0, 1.0);
  north.add(wheel);

  // 나침반 받침 (binnacle)
  const compass = hotspot(new THREE.Group(), "compass");
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.95, 16), wood());
  stand.position.y = 0.475;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.1, 24), brass());
  bowl.position.y = 1.0;
  const cardG = new THREE.Group();
  cardG.position.y = 1.056;
  const card = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), mat("#ffffff", { map: cardTex, roughness: 0.6 }));
  card.rotation.x = -Math.PI / 2;
  const needleMesh = new THREE.Group();
  const nRed = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.12, 4), mat("#c8372d", { metalness: 0.4 }));
  nRed.rotation.x = -Math.PI / 2;
  nRed.position.set(0, 0.008, -0.06);
  const nBlack = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.12, 4), mat("#222"));
  nBlack.rotation.x = Math.PI / 2;
  nBlack.position.set(0, 0.008, 0.06);
  needleMesh.add(nRed, nBlack);
  cardG.add(card, needleMesh);
  // 배 앞쪽 표시선 (방향판 너머, 고정)
  const lubber = box(0.012, 0.03, 0.05, new THREE.MeshBasicMaterial({ color: "#e01010" }), 0, 1.07, -0.175);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#cfe4ee", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1 })
  );
  dome.position.y = 1.05;
  dome.userData.noPick = true;
  const ballR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat("#2a5a2a", { metalness: 0.5 }));
  ballR.position.set(-0.28, 1.0, 0);
  const ballG = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat("#8a2020", { metalness: 0.5 }));
  ballG.position.set(0.28, 1.0, 0);
  const compassGlow = new THREE.PointLight("#ffe0a0", 0.6, 1.4, 1.5);
  compassGlow.position.set(0, 1.5, 0.3);
  compass.add(stand, bowl, cardG, lubber, dome, ballR, ballG, compassGlow, hitBox(0.7, 1.3, 0.5, 0, 0.65, 0));
  compass.position.set(1.8, 0, 0.7);
  north.add(compass);

  const shipBell = hotspot(new THREE.Group(), "shipBell");
  shipBell.add(box(0.36, 0.05, 0.2, darkWood(), 0, 0.22, 0.1));
  const bellBody = new THREE.Group();
  bellBody.position.set(0, 0.2, 0.14);
  const bellMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.22, 20, 1, true), mat("#d9a838", { metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide }));
  bellMesh.position.y = -0.13;
  const bellTop = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#d9a838", { metalness: 0.85, roughness: 0.25 }));
  bellTop.position.y = -0.02;
  const clapperRope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), ropeMat());
  clapperRope.position.y = -0.38;
  bellBody.add(bellMesh, bellTop, clapperRope);
  shipBell.add(bellBody, hitBox(0.36, 0.6, 0.3, 0, 0.0, 0.14));
  shipBell.position.set(2.25, 1.75, 0);
  north.add(shipBell);

  /* ── 배 오른쪽 (동): 지도 탁자·서랍·일기·랜턴·병 속 배·럼주 통 ── */
  const east = walls.east;
  const TW = 1.8, TD = 0.85, TH = 0.9;
  const table = new THREE.Group();
  table.add(box(TW, 0.06, TD, wood(), 0, TH - 0.03, 0));
  table.add(box(TW - 0.06, 0.18, TD - 0.06, darkWood(), 0, TH - 0.15, -0.02));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => table.add(box(0.08, TH - 0.06, 0.08, darkWood(), sx * (TW / 2 - 0.06), (TH - 0.06) / 2, sz * (TD / 2 - 0.06))));
  table.position.set(-0.3, 0, TD / 2 + 0.05);
  east.add(table);

  // 지도 (상태에 따라 찢긴 / 다 붙은 그림)
  const chartTorn = svgTexture(svgDoc(chartSvg(false, 0, 0, 520, 340), 520, 340), 780, 510);
  const chartFull = svgTexture(svgDoc(chartSvg(true, 0, 0, 520, 340), 520, 340), 780, 510);
  const chartMat = mat("#ffffff", { map: chartTorn, roughness: 0.95 });
  const chart = hotspot(new THREE.Group(), "chart");
  const chartMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.59), chartMat);
  chartMesh.rotation.x = -Math.PI / 2;
  chart.add(chartMesh, hitBox(0.95, 0.05, 0.62, 0, 0, 0));
  chart.position.set(-0.55, TH + 0.003, 0.0);
  table.add(chart);
  // 지도 누름돌 (놋쇠 디바이더)
  const divider = box(0.02, 0.01, 0.22, brass(), 0.2, TH + 0.012, 0.22);
  divider.rotation.y = 0.5;
  table.add(divider);

  const logbook = hotspot(new THREE.Group(), "logbook");
  logbook.add(box(0.3, 0.05, 0.22, mat("#6b1f1f", { roughness: 0.6 }), 0, 0.025, 0));
  logbook.add(box(0.28, 0.035, 0.2, mat("#efe3c6"), 0.01, 0.025, 0));
  logbook.add(box(0.012, 0.052, 0.222, brass(), -0.05, 0.026, 0));
  logbook.add(hitBox(0.36, 0.12, 0.28, 0, 0.05, 0));
  logbook.rotation.y = -0.2;
  logbook.position.set(0.45, TH, 0.05);
  table.add(logbook);

  // 서랍: 앞쪽(방 안쪽)으로 미끄러져 나온다
  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerSlide = new THREE.Group();
  const DWW = 0.8;
  drawerSlide.add(box(DWW, 0.15, 0.04, wood(), 0, 0, 0.02)); // 앞판
  drawerSlide.add(box(DWW - 0.04, 0.02, 0.6, darkWood(), 0, -0.065, -0.28)); // 바닥
  drawerSlide.add(box(0.02, 0.12, 0.6, darkWood(), -DWW / 2 + 0.03, 0, -0.28));
  drawerSlide.add(box(0.02, 0.12, 0.6, darkWood(), DWW / 2 - 0.03, 0, -0.28));
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 20), brass());
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0, 0, 0.05);
  const arrowTex = canvasTexture(64, 64, (g) => {
    g.fillStyle = "#c99a48";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#3a2414";
    g.font = "bold 40px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("✥", 32, 34);
  });
  const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.043, 20), mat("#ffffff", { map: arrowTex, metalness: 0.5, roughness: 0.4 }));
  dialFace.position.set(0, 0, 0.061);
  const codebookTex = svgTexture(codebookSvg(), 560, 300);
  const codebook = texPlane(codebookTex, 0.5, 0.27);
  codebook.rotation.x = -Math.PI / 2;
  codebook.position.set(0, -0.05, -0.28);
  // 클릭 영역도 서랍과 함께 움직인다
  drawerSlide.add(dial, dialFace, codebook, hitBox(DWW + 0.05, 0.2, 0.12, 0, 0, 0.03));
  drawer.add(drawerSlide);
  drawer.position.set(-0.3, TH - 0.15, TD / 2 - 0.02);
  table.add(drawer);

  // 선반과 병 속 배
  east.add(box(1.1, 0.04, 0.22, darkWood(), -0.5, 1.75, 0.11));
  const bottleShip = hotspot(new THREE.Group(), "bottleShip");
  const bottle = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.3, 6, 16), new THREE.MeshStandardMaterial({ color: "#9fd6c8", transparent: true, opacity: 0.3, roughness: 0.05 }));
  bottle.rotation.z = Math.PI / 2;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), mat("#8a5a2a"));
  cork.rotation.z = Math.PI / 2;
  cork.position.x = 0.26;
  const hull = box(0.18, 0.04, 0.05, mat("#6b3a1a"), 0, -0.04, 0);
  const sail1 = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.08), mat("#f2efe6", { side: THREE.DoubleSide }));
  sail1.position.set(0.03, 0.02, 0);
  const sail2 = sail1.clone();
  sail2.position.set(-0.04, 0.015, 0);
  bottleShip.add(bottle, cork, hull, sail1, sail2, hitBox(0.55, 0.2, 0.2, 0.02, 0, 0));
  bottleShip.position.set(-0.5, 1.85, 0.11);
  east.add(bottleShip);

  // 천장에 매달린 랜턴 (흔들린다)
  const lantern = hotspot(new THREE.Group(), "lantern");
  const lanternSwing = new THREE.Group();
  lanternSwing.position.set(0, HEIGHT - 0.14, 0);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), iron());
  chain.position.y = -0.25;
  const lampBody = new THREE.Group();
  lampBody.position.y = -0.62;
  lampBody.add(box(0.16, 0.02, 0.16, iron(), 0, 0.12, 0), box(0.16, 0.02, 0.16, iron(), 0, -0.12, 0));
  const lampGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), new THREE.MeshStandardMaterial({ color: "#ffd27a", emissive: "#ffb347", emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }));
  const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.08, 4), iron());
  lampCap.position.y = 0.17;
  lampCap.rotation.y = Math.PI / 4;
  const lanternLight = new THREE.PointLight("#ffc070", 7, 0, 1.6);
  lanternLight.castShadow = true;
  lanternLight.shadow.mapSize.set(1024, 1024);
  lanternLight.shadow.bias = -0.002;
  lampBody.add(lampGlass, lampCap, lanternLight, hitBox(0.25, 0.4, 0.25, 0, 0, 0));
  lanternSwing.add(chain, lampBody);
  lantern.add(lanternSwing);
  lantern.position.set(1.2, 0, 1.3);
  east.add(lantern);

  const barrel = hotspot(new THREE.Group(), "barrel");
  const barrelPts = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(0.26 + Math.sin((i / 8) * Math.PI) * 0.05, (i / 8) * 0.8));
  const barrelBody = new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 20), mat("#7a4a24", { roughness: 0.8 }));
  const barrelTop = new THREE.Mesh(new THREE.CircleGeometry(0.26, 20), mat("#8a5a2a"));
  barrelTop.rotation.x = -Math.PI / 2;
  barrelTop.position.y = 0.8;
  barrel.add(barrelBody, barrelTop);
  [0.15, 0.65].forEach((y) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.012, 6, 24), iron());
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    barrel.add(hoop);
  });
  barrel.position.set(2.0, 0, 0.45);
  east.add(barrel);

  /* ── 배 뒤쪽 (남): 쇠문·매듭판·시험 상자·밧줄 더미·초상화 ── */
  const south = walls.south;
  const DW = 1.0, DH = 2.0;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  south.add(box(0.1, DH + 0.1, 0.12, wood(), -DW / 2 - 0.05, (DH + 0.1) / 2, 0.04));
  south.add(box(0.1, DH + 0.1, 0.12, wood(), DW / 2 + 0.05, (DH + 0.1) / 2, 0.04));
  south.add(box(DW + 0.2, 0.1, 0.12, wood(), 0, DH + 0.05, 0.04));
  // 문 너머: 배 타는 곳으로 오르는 사다리
  const beyond = new THREE.Group();
  beyond.add(box(DW, 0.02, 1.6, mat("#1a1a20"), 0, 0.01, -0.8));
  [-0.3, 0.3].forEach((x) => beyond.add(box(0.06, 2.6, 0.06, wood(), x, 1.3, -0.7)));
  for (let i = 0; i < 7; i++) beyond.add(box(0.6, 0.04, 0.05, wood(), 0, 0.3 + i * 0.32, -0.7));
  const beyondLight = new THREE.PointLight("#ffe0a0", 0, 4, 1.5);
  beyondLight.position.set(0, 2.2, -0.8);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);

  const hatch = hotspot(new THREE.Group(), "hatch");
  const hatchHinge = new THREE.Group();
  hatchHinge.position.set(-DW / 2, 0, 0);
  hatchHinge.add(box(DW, DH, 0.07, mat("#4a3220", { roughness: 0.7 }), DW / 2, DH / 2, 0));
  [0.45, 1.05, 1.65].forEach((y) => {
    hatchHinge.add(box(DW, 0.08, 0.02, iron(), DW / 2, y, 0.045));
    [0.08, DW - 0.08].forEach((x) => {
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), brass());
      rivet.position.set(x, y, 0.06);
      hatchHinge.add(rivet);
    });
  });
  // 좌표 다이얼 8칸
  hatchHinge.add(box(0.62, 0.17, 0.03, mat("#2a2a2a", { metalness: 0.5 }), DW / 2, 1.32, 0.05));
  const dialMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 8; i++) {
    const m = mat("#c9b98a", { metalness: 0.4, roughness: 0.4 });
    dialMats.push(m);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), m);
    w.rotation.z = Math.PI / 2;
    w.position.set(DW / 2 - 0.245 + i * 0.07, 1.32, 0.075);
    hatchHinge.add(w);
  }
  const coordLabel = texPlane(
    canvasTexture(256, 48, (g) => {
      g.fillStyle = "#2a2a2a";
      g.fillRect(0, 0, 256, 48);
      g.fillStyle = "#e8d9a8";
      g.font = "20px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("위도 ○○°○○′ · 경도 ○○°○○′", 128, 24);
    }),
    0.6,
    0.11
  );
  coordLabel.position.set(DW / 2, 1.49, 0.04);
  hatchHinge.add(coordLabel);
  // 손잡이 구멍과 (끼운 뒤의) 십자 손잡이
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 16), mat("#111"));
  socket.rotation.x = Math.PI / 2;
  socket.position.set(DW - 0.15, 1.0, 0.045);
  const crossHandle = new THREE.Group();
  crossHandle.add(box(0.2, 0.03, 0.03, brass(), 0, 0, 0), box(0.03, 0.2, 0.03, brass(), 0, 0, 0));
  crossHandle.position.set(DW - 0.15, 1.0, 0.09);
  hatchHinge.add(socket, crossHandle);
  hatch.add(hatchHinge);
  south.add(hatch);

  const knotBoardTex = svgTexture(svgDoc(knotBoardSvg(0, 0, 600, 300, true), 600, 300), 900, 450);
  const knotBoard = hotspot(new THREE.Group(), "knotBoard");
  knotBoard.add(box(1.14, 0.6, 0.04, mat("#6b4a14"), 0, 0, 0.02));
  const kbFace = texPlane(knotBoardTex, 1.08, 0.54);
  kbFace.position.z = 0.042;
  knotBoard.add(kbFace);
  knotBoard.position.set(-1.75, 1.65, 0);
  south.add(knotBoard);

  // 매듭 시험 상자 (벽에 걸린 철 상자, 스위치 6개, 뚜껑은 위 경첩)
  const knotBox = hotspot(new THREE.Group(), "knotBox");
  knotBox.add(box(0.5, 0.3, 0.12, iron(), 0, 0, 0.06));
  const kbInside = box(0.44, 0.24, 0.01, mat("#15151a"), 0, 0, 0.121);
  knotBox.add(kbInside);
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.15, 0.125);
  boxLid.add(box(0.5, 0.3, 0.02, mat("#3a3a40", { metalness: 0.6, roughness: 0.45 }), 0, -0.15, 0.01));
  for (let i = 0; i < 6; i++) {
    const sw = box(0.025, 0.06, 0.03, mat("#d0d0d6", { metalness: 0.7, roughness: 0.3 }), -0.175 + i * 0.07, -0.15, 0.035);
    sw.rotation.x = i % 2 ? 0.4 : -0.4;
    boxLid.add(sw);
  }
  const boxTag = texPlane(
    canvasTexture(128, 24, (g) => {
      g.fillStyle = "#3a3a40";
      g.fillRect(0, 0, 128, 24);
      g.fillStyle = "#f1e6d2";
      g.font = "16px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("매듭 시험 상자", 64, 12);
    }),
    0.3,
    0.055
  );
  boxTag.position.set(0, -0.26, 0.021);
  boxLid.add(boxTag);
  knotBox.add(boxLid);
  const needleItem = new THREE.Group();
  const ni1 = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.1, 4), mat("#c8372d", { metalness: 0.4 }));
  ni1.rotation.z = -Math.PI / 2;
  ni1.position.x = 0.05;
  const ni2 = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.1, 4), mat("#222"));
  ni2.rotation.z = Math.PI / 2;
  ni2.position.x = -0.05;
  needleItem.add(ni1, ni2);
  needleItem.position.set(0, 0, 0.14);
  const knotGlow = new THREE.PointLight("#ffd27a", 0, 1.2, 1.5);
  knotGlow.position.set(0, 0, 0.5);
  knotBox.add(needleItem, knotGlow, hitBox(0.55, 0.36, 0.2, 0, 0, 0.08));
  knotBox.position.set(-1.75, 0.98, 0);
  south.add(knotBox);

  const ropeCoil = hotspot(new THREE.Group(), "ropeCoil");
  for (let i = 0; i < 4; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32 - i * 0.03, 0.035, 8, 28), ropeMat());
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.04 + i * 0.065;
    ropeCoil.add(coil);
  }
  const ropeEnd = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.3, 0.25, 0), v(0.45, 0.45, 0.05), v(0.4, 0.75, 0.02), v(0.3, 0.95, 0)]), 16, 0.03, 6, false),
    ropeMat()
  );
  ropeCoil.add(ropeEnd, hitBox(0.8, 0.5, 0.8, 0, 0.25, 0));
  ropeCoil.position.set(1.6, 0, 0.55);
  south.add(ropeCoil);

  const portraitTex = canvasTexture(160, 200, (g) => {
    g.fillStyle = "#3a4a5a";
    g.fillRect(0, 0, 160, 200);
    g.fillStyle = "#1a2a4a";
    g.beginPath();
    g.moveTo(30, 200);
    g.quadraticCurveTo(80, 90, 130, 200);
    g.fill();
    g.fillStyle = "#d9b48a";
    g.beginPath();
    g.arc(80, 80, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1a1a2a";
    g.fillRect(40, 44, 80, 14);
    g.fillRect(52, 26, 56, 22);
    g.fillStyle = "#c99a48";
    g.fillRect(74, 32, 12, 10);
  });
  const portrait = hotspot(new THREE.Group(), "portrait");
  portrait.add(box(0.62, 0.76, 0.04, mat("#6b4a14"), 0, 0, 0.02));
  const pFace = texPlane(portraitTex, 0.52, 0.66);
  pFace.position.z = 0.042;
  portrait.add(pFace);
  portrait.position.set(1.6, 1.65, 0);
  south.add(portrait);
  const southFill = new THREE.PointLight("#ffcf8a", 1.6, 3.5, 1.5);
  southFill.position.set(0, 2.1, 1.3);
  south.add(southFill);

  /* ── 배 왼쪽 (서): 천장 나무 기둥·그물 침대·보물 상자·기름 램프 ── */
  const west = walls.west;
  const beam = hotspot(new THREE.Group(), "beam");
  beam.add(box(HALF * 2 - 0.6, 0.16, 0.2, darkWood(), 0, HEIGHT - 0.2, 0.35));
  const piece = new THREE.Group();
  const paperTex = canvasTexture(128, 96, (g) => {
    g.fillStyle = "#e9d9b0";
    g.fillRect(0, 0, 128, 96);
    g.strokeStyle = "#a0281e";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(10, 60);
    g.lineTo(60, 60);
    g.lineTo(60, 30);
    g.stroke();
    g.fillStyle = "#c9a66a";
    g.beginPath();
    g.ellipse(80, 24, 22, 12, 0, 0, Math.PI * 2);
    g.fill();
  });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), mat("#ffffff", { map: paperTex, side: THREE.DoubleSide }));
  paper.rotation.set(-0.2, 0, 0.15);
  piece.add(paper);
  piece.position.set(0.8, HEIGHT - 0.3, 0.47);
  beam.add(piece, hitBox(HALF * 2 - 0.6, 0.4, 0.4, 0, HEIGHT - 0.22, 0.35));
  west.add(beam);

  const hammock = hotspot(new THREE.Group(), "hammock");
  const hammockSwing = new THREE.Group();
  hammockSwing.position.set(0, HEIGHT - 0.2, 0.55);
  const net = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 1.6, 16, 1, true, Math.PI, Math.PI),
    mat("#c8b48a", { roughness: 1, side: THREE.DoubleSide })
  );
  net.rotation.z = Math.PI / 2;
  net.scale.set(1, 1, 0.8);
  net.position.y = -1.1;
  hammockSwing.add(net);
  [-1, 1].forEach((sx) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 6), ropeMat());
    cord.position.set(sx * 1.0, -0.6, 0);
    cord.rotation.z = sx * 0.35;
    hammockSwing.add(cord);
  });
  const hookItem = new THREE.Group();
  const hookShaft = box(0.02, 0.12, 0.02, iron(), 0, 0.06, 0);
  const hookCurve = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 12, Math.PI), iron());
  hookCurve.rotation.z = Math.PI;
  hookCurve.position.set(0.04, 0, 0);
  hookItem.add(hookShaft, hookCurve);
  hookItem.position.set(0.1, -1.36, 0.1);
  hookItem.rotation.x = -0.6;
  hammockSwing.add(hookItem, hitBox(1.8, 0.5, 0.6, 0, -1.2, 0));
  hammock.add(hammockSwing);
  hammock.position.set(-0.9, 0, 0);
  west.add(hammock);

  const chest = hotspot(new THREE.Group(), "chest");
  const CW = 0.9, CH = 0.45, CD = 0.5;
  const chestWood = mat("#6b3a1a", { roughness: 0.7 });
  chest.add(box(CW, 0.04, CD, chestWood, 0, 0.02, 0));
  chest.add(box(CW, CH, 0.04, chestWood, 0, CH / 2, -CD / 2 + 0.02));
  chest.add(box(CW, CH, 0.04, chestWood, 0, CH / 2, CD / 2 - 0.02));
  chest.add(box(0.04, CH, CD, chestWood, -CW / 2 + 0.02, CH / 2, 0));
  chest.add(box(0.04, CH, CD, chestWood, CW / 2 - 0.02, CH / 2, 0));
  [-0.3, 0.3].forEach((x) => chest.add(box(0.05, CH + 0.01, CD + 0.01, brass(), x, CH / 2, 0)));
  // 금화 더미
  const gold = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 12), mat("#e8c440", { metalness: 0.9, roughness: 0.25 }));
    coin.position.set(((i * 37) % 70) / 100 - 0.35, CH - 0.08 + (i % 3) * 0.01, ((i * 53) % 36) / 100 - 0.18);
    coin.rotation.set(i * 0.3, 0, i * 0.2);
    gold.add(coin);
  }
  gold.add(box(CW - 0.1, 0.04, CD - 0.1, mat("#3a1a0a"), 0, CH - 0.12, 0));
  const handleItem = new THREE.Group();
  handleItem.add(box(0.18, 0.025, 0.025, brass(), 0, 0, 0), box(0.025, 0.025, 0.18, brass(), 0, 0, 0));
  handleItem.position.set(0.05, CH - 0.04, 0.02);
  const chestGlow = new THREE.PointLight("#ffd27a", 0, 1.6, 1.5);
  chestGlow.position.set(0, CH + 0.4, 0.2);
  chest.add(gold, handleItem, chestGlow);
  // 뚜껑 (뒤 경첩, 둥근 지붕)
  const chestLid = new THREE.Group();
  chestLid.position.set(0, CH, -CD / 2);
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(CD / 2, CD / 2, CW, 20, 1, false, 0, Math.PI), chestWood);
  lidTop.rotation.z = Math.PI / 2;
  lidTop.rotation.y = 0;
  lidTop.position.set(0, 0, CD / 2);
  lidTop.scale.set(0.5, 1, 1);
  lidTop.castShadow = true;
  const lock = box(0.16, 0.12, 0.03, brass(), 0, -0.02, CD + 0.01);
  const lockTex = canvasTexture(128, 64, (g) => {
    g.fillStyle = "#c99a48";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#3a2414";
    for (let i = 0; i < 4; i++) g.fillRect(14 + i * 26, 14, 20, 36);
    g.fillStyle = "#e8d9a8";
    g.font = "bold 20px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    ["?", "?", "?", "?"].forEach((c, i) => g.fillText(c, 24 + i * 26, 33));
  });
  const lockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.075), mat("#ffffff", { map: lockTex, metalness: 0.4, roughness: 0.4 }));
  lockFace.position.set(0, -0.02, CD + 0.027);
  chestLid.add(lidTop, lock, lockFace);
  chest.add(chestLid, hitBox(CW + 0.1, CH + 0.3, CD + 0.1, 0, (CH + 0.3) / 2, 0));
  chest.position.set(1.5, 0, 0.45);
  west.add(chest);

  const oilLamp = hotspot(new THREE.Group(), "oilLamp");
  oilLamp.add(box(0.06, 0.2, 0.12, iron(), 0, 0, 0.06));
  const oilGlass = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshStandardMaterial({ color: "#ffd27a", emissive: "#ffa040", emissiveIntensity: 1, transparent: true, opacity: 0.8 }));
  oilGlass.position.set(0, 0.1, 0.14);
  const oilLight = new THREE.PointLight("#ffb860", 2.2, 3.5, 1.5);
  oilLight.position.set(0, 0.15, 0.4);
  oilLamp.add(oilGlass, oilLight, hitBox(0.2, 0.35, 0.25, 0, 0.05, 0.12));
  oilLamp.position.set(2.45, 1.65, 0);
  west.add(oilLamp);

  /* ── 배의 흔들림: 그릴 때만 카메라를 살짝 기울였다가 되돌린다 (클릭 판정엔 영향 없음) ── */
  let roll = 0;
  let heave = 0;
  scene.onBeforeRender = (_r, _s, cam) => {
    cam.rotation.z += roll;
    cam.position.y += heave;
    cam.updateMatrixWorld();
  };
  scene.onAfterRender = (_r, _s, cam) => {
    cam.rotation.z -= roll;
    cam.position.y -= heave;
    cam.updateMatrixWorld();
  };

  /* ── 상태 반영 ── */
  let needleIn = false;
  const bowAngle = (["북", "동", "남", "서"].indexOf(BOW) * Math.PI) / 2; // 동 → π/2

  return {
    scene,
    walk: { half: HALF, solids: [wheel, compass, telescope, table, barrel, ropeCoil, chest] },
    closeups: {
      telescope: { scene: "north", eye: v(-0.85, 1.55, -1.3), look: v(-1.5, 1.35, -3.0), hotspots: ["telescope", "porthole"] },
      compass: { scene: "north", eye: v(1.8, 1.8, -1.45), look: v(1.8, 1.0, -2.3), hotspots: ["compass", "wheel", "shipBell"] },
      chart: { scene: "east", eye: v(1.35, 1.95, -0.25), look: v(2.6, 0.85, -0.25), hotspots: ["chart", "logbook", "drawer"] },
      knots: { scene: "south", eye: v(1.75, 1.35, 1.45), look: v(1.75, 1.3, 3.0), hotspots: ["knotBoard", "knotBox"] },
      hatch: { scene: "south", eye: v(0, 1.4, 1.7), look: v(0, 1.25, 3.0), hotspots: ["hatch"] },
      chest: { scene: "west", eye: v(-1.35, 1.4, -1.5), look: v(-2.6, 0.45, -1.5), hotspots: ["chest"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 남쪽
      animate(boxLid, { rotation: e(f.knotsOpen ? -1.9 : 0, 0, 0) });
      needleItem.visible = !!f.knotsOpen && !f.needleTaken;
      knotGlow.intensity = needleItem.visible ? 1.2 : 0;
      ropeEnd.visible = !f.ropeTaken;
      dialMats.forEach((m) => m.color.set(f.hatchUnlocked ? "#7cf29a" : "#c9b98a"));
      crossHandle.visible = !!f.hatchOpen;
      animate(hatchHinge, { rotation: e(0, f.hatchOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.hatchOpen ? 4 : 0;
      // 서쪽
      hookItem.visible = !f.hookTaken;
      piece.visible = !f.pieceTaken;
      animate(chestLid, { rotation: e(f.chestOpen ? -1.9 : 0, 0, 0) });
      handleItem.visible = !!f.chestOpen && !f.handleTaken;
      gold.visible = !!f.chestOpen;
      chestGlow.intensity = f.chestOpen ? (handleItem.visible ? 1.6 : 0.8) : 0;
      // 북쪽
      needleIn = !!f.needleIn;
      needleMesh.visible = needleIn;
      if (needleIn) {
        cardG.rotation.y %= Math.PI * 2; // 빙글빙글 돌던 만큼 되감지 않게
        animate(cardG, { rotation: e(0, bowAngle, 0) });
      }
      // 동쪽
      chartMat.map = f.chartFixed ? chartFull : chartTorn;
      chartMat.needsUpdate = true;
      animate(drawerSlide, { position: v(0, 0, f.drawerOpen ? 0.42 : 0) });
    },
    tick(t) {
      // 파도 (느리고 작게)
      roll = Math.sin(t * 0.7) * 0.006 + Math.sin(t * 1.3) * 0.002;
      heave = Math.sin(t * 0.55) * 0.012;
      waveTex.offset.x = (t * 0.03) % 1;
      waveTex.offset.y = Math.sin(t * 0.7) * 0.03;
      // 매달린 것들은 배와 반대로 흔들린다
      lanternSwing.rotation.z = Math.sin(t * 0.7 + 0.4) * 0.1;
      lanternSwing.rotation.x = Math.sin(t * 0.5) * 0.04;
      hammockSwing.rotation.x = Math.sin(t * 0.7 + 0.6) * 0.05;
      lanternLight.intensity = 7 + Math.sin(t * 8) * 0.3 + Math.sin(t * 21) * 0.15;
      oilLight.intensity = 2.2 + Math.sin(t * 9) * 0.15;
      bellBody.rotation.z = Math.sin(t * 0.7 + 0.4) * 0.06;
      if (!needleIn) cardG.rotation.y = t * 0.6; // 바늘이 없으면 방향판이 제멋대로 돈다
      wheelRot.rotation.z = Math.sin(t * 0.35) * 0.08;
    },
  };
}
