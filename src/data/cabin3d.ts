import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { arrowPad, books, chain as makeChain, chest as makeChest, flame, hinge, Kit, moulding, mouldingGeometry, pipe, place, PROFILE, rivets, rod, rug, turned, turnedLeg, turnUv, wainscot } from "../engine/props";
import { planks, printed, seeded, worldUv } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { defs } from "../engine/paint";
import { BOW, chartSvg, codebookSvg, coordCode, knotBoardSvg, PIECE, PIECE_ISLE } from "./cabin";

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

const brass = () => mat("#dcae55", { metalness: 0.82, roughness: 0.28 });
const iron = () => mat("#6a6f78", { surface: "iron", metalness: 0.65, roughness: 0.42 });
const silver = () => mat("#d3dae0", { metalness: 0.8, roughness: 0.26 });
const wood = () => mat("#a76f45", { surface: "wood", roughness: 0.42 });
const darkWood = () => mat("#70492d", { surface: "wood", roughness: 0.52 });
const ropeMat = () => mat("#e0c08a", { surface: "rope", roughness: 1 });

const svgDoc = (inner: string, w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}${defs()}</svg>`;

/** 둥근 창 밖 하늘과 먼 등대 (고정) */
const skyTex = canvasTexture(512, 512, (g) => {
  g.scale(2, 2);
  const grd = g.createLinearGradient(0, 0, 0, 150);
  for (const [t, c] of [[0, "#43527d"], [0.45, "#7b90b6"], [0.8, "#cbc3c0"], [1, "#f5dcb0"]] as [number, string][]) grd.addColorStop(t, c);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  // 비구름
  const rnd = seeded(8);
  for (let i = 0; i < 46; i++) {
    const [x, y, r] = [rnd() * 270 - 7, 12 + rnd() * 52 + (i % 3) * 6, 14 + rnd() * 20];
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, i % 3 ? "rgba(70,84,122,0.5)" : "rgba(190,200,220,0.42)");
    f.addColorStop(1, "rgba(120,132,164,0)");
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 등대 불빛
  for (const s of [-1, 1]) {
    const b = g.createLinearGradient(191, 0, 191 + s * 74, 0);
    b.addColorStop(0, "rgba(255,240,180,0.75)");
    b.addColorStop(1, "rgba(255,240,180,0)");
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(191, 93);
    g.lineTo(191 + s * 74, 80);
    g.lineTo(191 + s * 74, 106);
    g.fill();
  }
  // 바위섬과 등대, 깃대
  g.fillStyle = "#4b4a55";
  g.beginPath();
  g.moveTo(164, 146);
  g.quadraticCurveTo(178, 128, 194, 131);
  g.quadraticCurveTo(212, 130, 224, 146);
  g.fill();
  const tower = (y0: number, y1: number, c: string) => {
    const half = (y: number) => 4 + ((y - 98) / 38) * 2.6;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(191 - half(y0), y0);
    g.lineTo(191 + half(y0), y0);
    g.lineTo(191 + half(y1), y1);
    g.lineTo(191 - half(y1), y1);
    g.fill();
  };
  tower(98, 136, "#fbf5e6");
  tower(105, 112, "#d6574a");
  tower(120, 127, "#d6574a");
  g.fillStyle = "#39415a";
  g.fillRect(185, 96, 12, 2.4);
  g.fillStyle = "#ffedaa";
  g.fillRect(187.4, 90, 7.2, 6);
  g.fillStyle = "#d6574a";
  g.beginPath();
  g.moveTo(186, 90);
  g.lineTo(191, 84.5);
  g.lineTo(196, 90);
  g.fill();
  g.fillStyle = "#3a2a1a";
  g.fillRect(204.4, 80, 1.6, 56);
});
/** 둥근 창 밖 파도 (위쪽은 투명, 옆으로 흘러간다) */
const waveTex = canvasTexture(1024, 512, (g) => {
  g.scale(2, 2);
  g.clearRect(0, 0, 512, 256);
  const rows: [string, string, string, number, number, number][] = [
    ["#4f87a3", "#3a6d8b", "#c4dfe8", 134, 6, 4],
    ["#3a7394", "#2a5876", "#d5ebf1", 160, 9, 3],
    ["#2c6283", "#1f4a68", "#e2f3f7", 190, 11, 2],
    ["#22536f", "#173b56", "#f0fafb", 224, 12, 2],
  ];
  rows.forEach(([top, low, cap, base, amp, n], r) => {
    const at = (x: number) => base + Math.sin((x / 512) * Math.PI * 2 * n + r * 1.7) * amp + Math.sin((x / 512) * Math.PI * 2 * n * 2 + r) * amp * 0.3;
    const f = g.createLinearGradient(0, base - amp, 0, base + 46);
    f.addColorStop(0, top);
    f.addColorStop(1, low);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(0, 256);
    for (let x = 0; x <= 512; x += 4) g.lineTo(x, at(x));
    g.lineTo(512, 256);
    g.fill();
    g.strokeStyle = cap;
    for (const [dy, w, a] of [[1, 3.2, 0.9]]) {
      g.globalAlpha = a;
      g.lineWidth = w;
      g.beginPath();
      for (let x = -4; x <= 516; x += 4) g.lineTo(x, at(x) + dy);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
});
waveTex.wrapS = THREE.RepeatWrapping;

/** 나침반 방향판 (위쪽 = 북) */
const cardTex = canvasTexture(512, 512, (g) => {
  g.scale(2, 2);
  g.fillStyle = "#f7edd2";
  g.beginPath();
  g.arc(128, 128, 126, 0, Math.PI * 2);
  g.fill();
  // 바탕의 옅은 별
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 ? 34 : 52;
    for (const s of [-1, 1]) {
      g.fillStyle = s > 0 ? "#dcc99a" : "#eadcb8";
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.sin(a) * r, 128 - Math.cos(a) * r);
      g.lineTo(128 + Math.sin(a + s * 0.39) * 14, 128 - Math.cos(a + s * 0.39) * 14);
      g.fill();
    }
  }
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

let board: THREE.Material;
/** 벽 조각. 판자 무늬가 이어지도록 자리는 도형에 바로 담는다 */
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, board);

function texPlane(tex: THREE.Texture, w: number, h: number) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.8 }));
}

/** 찢긴 지도: 없어진 귀퉁이는 까맣게 칠하지 않고 비워 둔다 */
function tornChart() {
  const full = chartSvg(false, 0, 0, 520, 340);
  const tear = full.match(/<path d="(M[^"]*?) L\d+ \d+ L\d+ \d+ Z" fill="#2a1a10"\/>/);
  if (!tear) return full;
  return `<defs><clipPath id="torn"><path d="${tear[1]} L0 340 L0 0 Z"/></clipPath></defs><g clip-path="url(#torn)">${full.replace(tear[0], "")}<path d="${tear[1]}" fill="none" stroke="#fff6dc" stroke-width="5"/></g>`;
}

/** 쇠문에 끼우는 십자 손잡이. 앞이 +z */
function crossMesh(r: number) {
  const k = new Kit();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    k.add(rod([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], r * 0.12, r * 0.095, 14)).add(new THREE.SphereGeometry(r * 0.17, 16, 12), place(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  k.add(new THREE.CylinderGeometry(r * 0.27, r * 0.3, r * 0.4, 24), place(0, 0, -r * 0.05, [Math.PI / 2, 0, 0]));
  return k.mesh(silver());
}

export function createCabin3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0806");
  scene.fog = new THREE.Fog("#0a0806", 6, 13);

  board = planks({ tones: ["#a9c1c0", "#a0b9b8", "#b3cac8", "#9bb4b4"], gap: "#6f8888", width: 0.165, length: 2.6, grain: 0.3, nails: true, wear: 0.5, roughness: 0.55 });
  scene.add(new THREE.HemisphereLight("#e6e4dc", "#7d6348", 1));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#b8875a", "#aa7a4f", "#c59467", "#9d6e46"], gap: "#4c3423", width: 0.15, length: 1.9, nails: true, wear: 1, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const mapRug = rug(1.9, 1.9, (g, W) => {
    const c = W / 2;
    const disc = (r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(c, c, c * r, 0, 7);
      g.fill();
    };
    [[1, "#e9d9b4"], [0.93, "#2f4f80"], [0.84, "#e9d9b4"], [0.81, "#c4544a"], [0.76, "#e9d9b4"], [0.73, "#2f4f80"]].forEach(([r, col]) => disc(r as number, col as string));
    // 닻
    g.strokeStyle = g.fillStyle = "#f3e6c6";
    g.lineWidth = W * 0.032;
    g.lineCap = "round";
    g.beginPath();
    g.arc(c, c * 0.56, W * 0.042, 0, 7);
    g.moveTo(c, c * 0.66);
    g.lineTo(c, c * 1.42);
    g.moveTo(c * 0.78, c * 0.8);
    g.lineTo(c * 1.22, c * 0.8);
    g.moveTo(c * 0.6, c * 1.08);
    g.quadraticCurveTo(c * 0.66, c * 1.42, c, c * 1.43);
    g.quadraticCurveTo(c * 1.34, c * 1.42, c * 1.4, c * 1.08);
    g.stroke();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(c + s * c * 0.42, c * 0.98);
      g.lineTo(c + s * c * 0.52, c * 1.17);
      g.lineTo(c + s * c * 0.3, c * 1.14);
      g.fill();
    }
  }, { fringe: "#e0c08a", round: true });
  mapRug.traverse((o) => (o.userData.noPick = true));
  scene.add(mapRug);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), planks({ tones: ["#a57a54", "#98704c", "#b1865e"], width: 0.2, roughness: 0.6 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 천장 가로 나무 기둥과, 벽에서 받쳐 주는 굽은 버팀목
  const ribs = new Kit();
  const knee = new THREE.Shape();
  knee.moveTo(0, 0);
  knee.lineTo(0, -0.4);
  knee.lineTo(0.05, -0.4);
  knee.quadraticCurveTo(0.09, -0.09, 0.4, -0.05);
  knee.lineTo(0.4, 0);
  for (let i = -2; i <= 2; i++) {
    ribs.box(HALF * 2, 0.14, 0.16, 0, HEIGHT - 0.07, i * 1.2);
    const g = new THREE.ExtrudeGeometry(knee, { depth: 0.1, bevelEnabled: false, curveSegments: 10 });
    ribs.add(g, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(HALF, HEIGHT - 0.14, i * 1.2 + 0.05));
  }
  const ribMesh = ribs.mesh(darkWood());
  ribMesh.userData.noPick = true;
  ribMesh.castShadow = false;
  scene.add(ribMesh);

  const panel = mat("#8d5434", { surface: "wood", roughness: 0.4 }); // 벽 아래쪽은 가구보다 한 톤 짙게
  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2), wainscot(HALF * 2, 0.86, 8, panel));
    else for (const s of [-1, 1]) g.add(wainscot(HALF - 0.61, 0.86, 3, panel).translateX((s * (HALF + 0.61)) / 2));
    // 세로 기둥과 굵은 밧줄 띠
    const posts = new Kit();
    for (const x of [-HALF + 0.3, HALF - 0.3]) posts.box(0.2, HEIGHT, 0.1, x, HEIGHT / 2, 0.05);
    g.add(posts.mesh(darkWood()), rivets([-HALF + 0.3, HALF - 0.3].flatMap((x) => [0.3, 1.2, 2.1].map((y) => [x, y, 0.1] as [number, number, number])), 0.018, brass()));
    const runs: [number, number][] = name === "south" ? [[-HALF, -0.62], [0.62, HALF]] : [[-HALF, HALF]];
    const lineKit = new Kit();
    for (const [a, b] of runs) lineKit.add(rod([a, 0.925, 0.032], [b, 0.925, 0.032], 0.021, 0.021, 12));
    g.add(lineKit.mesh(ropeMat()));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 배 앞쪽 (북): 둥근 창·망원경·배 운전대·나침반·종 ── */
  const north = walls.north;
  const porthole = hotspot(new THREE.Group(), "porthole");
  const ring = turned([[0.48, 0], [0.478, 0.018], [0.47, 0.025], [0.405, 0.028], [0.396, 0.042], [0.386, 0.062], [0.366, 0.07], [0.348, 0.064], [0.337, 0.05], [0.332, -0.01]], brass(), 72);
  ring.rotation.x = Math.PI / 2;
  const sky = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  sky.position.z = -0.01;
  const waves = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ map: waveTex, transparent: true, toneMapped: false }));
  waves.position.z = 0.0;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ color: "#a0c0d0", transparent: true, opacity: 0.12, metalness: 0.2, roughness: 0.05 }));
  glass.position.z = 0.02;
  // 멀리서 깜빡이는 등대
  const beacon = halo("#ffe9a8", 0.17, 0.9);
  beacon.position.set(0.167, 0.095, 0.012);
  porthole.add(ring, sky, waves, beacon, glass);
  porthole.add(rivets(Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 0.438, Math.sin((i / 8) * Math.PI * 2) * 0.438, 0.024] as [number, number, number]), 0.019, brass()));
  // 창을 잠그는 나사와 경첩
  const latchKit = new Kit();
  latchKit.add(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 16), place(-0.4, 0, 0.055)).box(0.09, 0.06, 0.03, -0.42, 0.055, 0.04).box(0.09, 0.06, 0.03, -0.42, -0.055, 0.04);
  latchKit.box(0.1, 0.05, 0.03, 0.42, 0, 0.045).add(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 12), place(0.42, 0, 0.08, [Math.PI / 2, 0, 0])).add(new THREE.CapsuleGeometry(0.013, 0.07, 4, 10), place(0.42, 0, 0.125));
  porthole.add(latchKit.mesh(brass()));
  porthole.position.set(-1.7, 1.6, 0.03);
  north.add(porthole);
  const seaLight = new THREE.PointLight("#8fb0d0", 1.2, 3, 1.5);
  seaLight.position.set(-1.7, 1.6, 0.6);
  north.add(seaLight);

  // 벽에 건 구명 튜브
  const buoy = new Kit();
  buoy.add(new THREE.TorusGeometry(0.19, 0.056, 16, 56), null, "#fbf6ea");
  for (let i = 0; i < 4; i++) buoy.add(new THREE.TorusGeometry(0.19, 0.0585, 16, 14, 0.62), place(0, 0, 0, [0, 0, (i * Math.PI) / 2 + 0.785 - 0.31]), "#d9584b");
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.785;
    const p = (t: number, r: number): [number, number, number] => [Math.cos(a + t) * r, Math.sin(a + t) * r, 0.03];
    buoy.add(pipe([p(0, 0.255), p(0.35, 0.268), p(0.785, 0.262), p(1.22, 0.268), p(1.57, 0.255)], 0.0075, 20, 7), null, "#e0c08a");
  }
  const buoyMesh = buoy.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.6 }));
  buoyMesh.position.set(-0.44, 1.93, 0.062);
  buoyMesh.userData.noPick = true;
  north.add(buoyMesh);

  const telescope = hotspot(new THREE.Group(), "telescope");
  // 세 다리는 위에서 모이고 아래로 벌어진다
  const legKit = new Kit();
  const legBrass = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const at = (t: number): [number, number, number] => [Math.cos(a) * (0.04 + 0.28 * t), 1.14 - 1.12 * t, Math.sin(a) * (0.04 + 0.28 * t)];
    legKit.add(rod(at(0), at(0.55), 0.021, 0.019, 12)).add(rod(at(0.5), at(0.97), 0.0145, 0.0125, 12));
    legBrass.add(rod(at(0.5), at(0.555), 0.024, 0.024, 14)).add(rod(at(0.95), at(1), 0.016, 0.005, 12)).add(rod(at(0.6), [0, 0.52, 0], 0.0055, 0.0055, 8));
  }
  legBrass.add(new THREE.SphereGeometry(0.018, 14, 10), place(0, 0.52, 0));
  telescope.add(legKit.mesh(wood()), legBrass.mesh(brass()), turned([[0, 1.1], [0.05, 1.1], [0.062, 1.115], [0.062, 1.15], [0.045, 1.165], [0.022, 1.18], [0.02, 1.24], [0, 1.25]], brass(), 28));
  const scope = new THREE.Group();
  scope.add(
    turned([[0.0465, -0.2], [0.0465, 0.2]], mat("#8f4f36", { surface: "leather", roughness: 0.5 }), 32),
    turned([[0, -0.55], [0.024, -0.55], [0.031, -0.544], [0.031, -0.505], [0.022, -0.498], [0.022, -0.47], [0.029, -0.465], [0.029, -0.36], [0.034, -0.355], [0.034, -0.345], [0.0375, -0.34], [0.0375, -0.225], [0.05, -0.215], [0.052, -0.2], [0.05, -0.185], [0.046, -0.18]], brass(), 32),
    turned([[0.046, 0.18], [0.05, 0.185], [0.052, 0.2], [0.05, 0.215], [0.047, 0.22], [0.047, 0.27], [0.06, 0.285], [0.063, 0.3], [0.063, 0.345], [0.057, 0.35], [0.055, 0.31]], brass(), 32),
    turned([[0.046, -0.022], [0.05, -0.02], [0.05, 0.02], [0.046, 0.022]], brass(), 32)
  );
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 32), mat("#3b6f9a", { surface: false, metalness: 0.3, roughness: 0.05 }));
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.325;
  scope.add(lens);
  scope.position.set(0, 1.3, 0);
  // 둥근 창(왼쪽 앞, 조금 위)을 겨눈다
  scope.rotation.set(-1.3, 0.85, 0, "YXZ");
  telescope.add(scope, hitBox(0.45, 1.5, 0.45, 0, 0.8, 0));
  telescope.position.set(-0.7, 0, 0.8);
  north.add(telescope);

  const wheel = hotspot(new THREE.Group(), "wheel");
  wheel.add(turned([[0, 0], [0.19, 0], [0.198, 0.02], [0.198, 0.05], [0.17, 0.075], [0.11, 0.12], [0.092, 0.2], [0.112, 0.36], [0.115, 0.45], [0.09, 0.6], [0.082, 0.86], [0.11, 0.95], [0.118, 0.98], [0.118, 1.01], [0, 1.01]], wood(), 44));
  const stand1 = new Kit();
  stand1.box(0.13, 0.32, 0.13, 0, 1.15, 0).add(new THREE.CylinderGeometry(0.085, 0.085, 0.19, 32), place(0, 1.25, 0, [Math.PI / 2, 0, 0]));
  wheel.add(stand1.mesh(darkWood()));
  const bands = new Kit();
  for (const [r, y] of [[0.2, 0.035], [0.12, 0.995], [0.094, 0.6]]) bands.add(new THREE.TorusGeometry(r, 0.007, 8, 44), place(0, y, 0, [Math.PI / 2, 0, 0]));
  bands.add(new THREE.TorusGeometry(0.086, 0.007, 8, 36), place(0, 1.25, 0.09)).add(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 20), place(0, 1.25, 0.06, [Math.PI / 2, 0, 0]));
  wheel.add(bands.mesh(brass()));
  const wheelRot = new THREE.Group();
  wheelRot.position.set(0, 1.25, 0.16);
  const rimKit = new Kit();
  // 쪽을 이어 붙인 둥근 테 (결이 테를 따라 돈다)
  const rimProfile = [[0.455, -0.028], [0.463, -0.016], [0.463, 0.016], [0.455, 0.028], [0.388, 0.028], [0.38, 0.016], [0.38, -0.016], [0.388, -0.028], [0.455, -0.028]].map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 8; i++) rimKit.add(new THREE.LatheGeometry(rimProfile, 9, (i / 8) * Math.PI * 2 + 0.004, Math.PI / 4 - 0.008), new THREE.Matrix4().makeRotationX(Math.PI / 2), new THREE.Color().setScalar(i % 2 ? 1.06 : 0.92));
  const spokeProfile = [[0.013, 0.05], [0.021, 0.1], [0.016, 0.13], [0.023, 0.21], [0.015, 0.31], [0.021, 0.37], [0.021, 0.465], [0.013, 0.48], [0.0115, 0.5], [0.0195, 0.54], [0.0225, 0.59], [0.0185, 0.635], [0.01, 0.658], [0, 0.661]].map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 8; i++) {
    const g = new THREE.LatheGeometry(spokeProfile, 16);
    worldUv(g);
    rimKit.add(turnUv(g, i * 0.3, i * 0.17), new THREE.Matrix4().makeRotationZ((i / 8) * Math.PI * 2), new THREE.Color().setScalar(1));
  }
  wheelRot.add(rimKit.mesh(mat("#a76f45", { surface: "wood", vertexColors: true, roughness: 0.36 })));
  const wheelBrass = new Kit();
  for (const z of [-0.029, 0.029]) wheelBrass.add(new THREE.TorusGeometry(0.421, 0.0065, 8, 64), place(0, 0, z));
  wheelBrass.add(new THREE.LatheGeometry([[0, -0.036], [0.084, -0.036], [0.09, -0.028], [0.09, 0.028], [0.078, 0.04], [0.048, 0.046], [0.042, 0.06], [0.022, 0.07], [0, 0.072]].map(([r, y]) => new THREE.Vector2(r, y)), 36), new THREE.Matrix4().makeRotationX(Math.PI / 2));
  wheelRot.add(wheelBrass.mesh(brass()));
  // 맨 위 손잡이에 감은 밧줄 (똑바로 갈 때의 표시)
  const knotKit = new Kit();
  for (let i = 0; i < 4; i++) knotKit.add(new THREE.TorusGeometry(0.0225, 0.006, 8, 20), place(0, 0.482 + i * 0.0105, 0, [Math.PI / 2, 0, 0]));
  wheelRot.add(knotKit.mesh(ropeMat()));
  wheel.add(wheelRot, hitBox(1.2, 1.9, 0.4, 0, 0.95, 0.1));
  wheel.position.set(0.6, 0, 1.0);
  north.add(wheel);

  // 나침반 받침 (binnacle)
  const compass = hotspot(new THREE.Group(), "compass");
  const stand = turned([[0, 0], [0.225, 0], [0.235, 0.02], [0.235, 0.05], [0.2, 0.075], [0.168, 0.11], [0.16, 0.16], [0.152, 0.5], [0.142, 0.78], [0.158, 0.85], [0.185, 0.9], [0.185, 0.95], [0, 0.95]], wood(), 48);
  const bowl = turned([[0, 0.94], [0.1, 0.948], [0.17, 0.972], [0.205, 1.005], [0.217, 1.04], [0.215, 1.058], [0.203, 1.062], [0.198, 1.05], [0, 1.05]], brass(), 52);
  const standBands = new Kit();
  for (const [r, y] of [[0.237, 0.035], [0.145, 0.79], [0.188, 0.928]]) standBands.add(new THREE.TorusGeometry(r, 0.0075, 8, 52), place(0, y, 0, [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) standBands.add(rod([s * 0.17, 0.975, 0], [s * 0.285, 0.975, 0], 0.012, 0.012, 12)).add(new THREE.CylinderGeometry(0.034, 0.02, 0.03, 20), place(s * 0.285, 0.965, 0));
  compass.add(standBands.mesh(brass()));
  const cardG = new THREE.Group();
  cardG.position.y = 1.056;
  const card = new THREE.Mesh(new THREE.CircleGeometry(0.165, 48), mat("#ffffff", { map: cardTex, roughness: 0.6 }));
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
    new THREE.SphereGeometry(0.2, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#e3f2f8", transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0.1, depthWrite: false })
  );
  dome.position.y = 1.05;
  dome.userData.noPick = true;
  const ballR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 28, 20), mat("#3f9a58", { surface: false, metalness: 0.2, roughness: 0.22 }));
  ballR.position.set(-0.285, 1.03, 0);
  const ballG = new THREE.Mesh(new THREE.SphereGeometry(0.06, 28, 20), mat("#cc4a3d", { surface: false, metalness: 0.2, roughness: 0.22 }));
  ballG.position.set(0.285, 1.03, 0);
  ballR.castShadow = ballG.castShadow = true;
  const compassGlow = new THREE.PointLight("#ffe0a0", 0.6, 1.4, 1.5);
  compassGlow.position.set(0, 1.5, 0.3);
  compass.add(stand, bowl, cardG, lubber, dome, ballR, ballG, compassGlow, hitBox(0.7, 1.3, 0.5, 0, 0.65, 0));
  compass.position.set(1.8, 0, 0.7);
  north.add(compass);

  const shipBell = hotspot(new THREE.Group(), "shipBell");
  shipBell.add(box(0.16, 0.3, 0.025, darkWood(), 0, 0.16, 0.013, 0.008));
  const arm = new Kit();
  arm.add(pipe([[0, 0.08, 0.02], [0, 0.17, 0.05], [0, 0.245, 0.1], [0, 0.252, 0.15], [0, 0.225, 0.172], [0, 0.205, 0.15]], 0.0105, 28)).add(rod([0, 0.24, 0.02], [0, 0.246, 0.11], 0.0085, 0.0085, 10));
  shipBell.add(arm.mesh(iron()), rivets([[0, 0.28, 0.026], [0, 0.04, 0.026]], 0.012, brass()));
  const bellBody = new THREE.Group();
  bellBody.position.set(0, 0.205, 0.14);
  const bellMesh = turned([[0, -0.02], [0.058, -0.045], [0.067, -0.1], [0.094, -0.185], [0.124, -0.23], [0.134, -0.228], [0.133, -0.217], [0.108, -0.19], [0.088, -0.15], [0.078, -0.1], [0.071, -0.045], [0.057, -0.015], [0.03, -0.002], [0, 0]], mat("#e8b84a", { metalness: 0.85, roughness: 0.2, side: THREE.DoubleSide }), 44);
  const clapper = new Kit();
  clapper.add(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 8), place(0, -0.13, 0)).add(new THREE.SphereGeometry(0.021, 16, 12), place(0, -0.23, 0));
  const clapperRope = new Kit();
  clapperRope.add(rod([0, -0.245, 0], [0, -0.5, 0], 0.0085, 0.0085, 8)).add(new THREE.SphereGeometry(0.018, 14, 10), place(0, -0.5, 0)).add(new THREE.ConeGeometry(0.018, 0.06, 12), place(0, -0.535, 0));
  bellBody.add(bellMesh, clapper.mesh(iron()), clapperRope.mesh(ropeMat()));
  shipBell.add(bellBody, hitBox(0.36, 0.72, 0.3, 0, -0.05, 0.14));
  shipBell.position.set(2.25, 1.75, 0);
  north.add(shipBell);

  /* ── 배 오른쪽 (동): 지도 탁자·서랍·일기·랜턴·병 속 배·럼주 통 ── */
  const east = walls.east;
  const TW = 1.8, TD = 0.85, TH = 0.9;
  const table = new THREE.Group();
  const topKit = new Kit();
  for (let i = 0; i < 4; i++) topKit.box(TW, 0.045, TD / 4 - 0.002, 0, TH - 0.0225, -TD / 2 + (TD / 4) * (i + 0.5));
  table.add(topKit.mesh(mat("#c48c5c", { surface: "wood", roughness: 0.4 })));
  const apron = new Kit();
  apron.box(TW - 0.12, 0.18, TD - 0.09, 0, TH - 0.135, -0.02).box(TW - 0.06, 0.02, TD - 0.05, 0, TH - 0.055, 0);
  apron.add(mouldingGeometry(0.44, 0.09, PROFILE.bead, false, 0.7), place(0.52, TH - 0.14, TD / 2 - 0.065));
  apron.box(TW - 0.3, 0.035, 0.05, 0, 0.16, -0.28);
  table.add(apron.mesh(wood()));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) table.add(turnedLeg(TH - 0.04, 0.05, wood()).translateX(sx * (TW / 2 - 0.08)).translateZ(sz * (TD / 2 - 0.08)));
  table.position.set(-0.3, 0, TD / 2 + 0.05);
  east.add(table);

  // 지도 (상태에 따라 찢긴 / 다 붙은 그림)
  const chartTorn = svgTexture(svgDoc(tornChart(), 520, 340), 1040, 680);
  const chartFull = svgTexture(svgDoc(chartSvg(true, 0, 0, 520, 340), 520, 340), 1040, 680);
  const chartMat = mat("#ffffff", { map: chartTorn, roughness: 0.95, alphaTest: 0.5 });
  const chart = hotspot(new THREE.Group(), "chart");
  const chartMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.59), chartMat);
  chartMesh.rotation.x = -Math.PI / 2;
  chart.add(chartMesh, hitBox(0.95, 0.05, 0.62, 0, 0, 0));
  chart.position.set(-0.43, TH + 0.003, 0.0); // 탁자 왼쪽 끝(-0.9) 안쪽
  table.add(chart);
  // 지도에 쓰는 컴퍼스, 잉크병과 깃털 펜
  const divider = new Kit();
  divider.add(rod([0, 0, -0.1], [-0.034, 0, 0.085], 0.0062, 0.003, 10)).add(rod([0, 0, -0.1], [0.034, 0, 0.085], 0.0062, 0.003, 10)).add(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 18), place(0, 0, -0.1)).add(new THREE.CapsuleGeometry(0.0055, 0.022, 4, 8), place(0, 0, -0.128, [Math.PI / 2, 0, 0]));
  const dividerMesh = divider.mesh(brass());
  dividerMesh.rotation.y = 0.5;
  dividerMesh.position.set(0.15, TH + 0.009, 0.24);
  dividerMesh.userData.noPick = true;
  table.add(dividerMesh);
  const ink = new THREE.Group();
  ink.add(turned([[0, 0], [0.034, 0], [0.038, 0.006], [0.036, 0.034], [0.018, 0.046], [0.016, 0.056], [0.021, 0.06], [0.021, 0.066], [0.014, 0.066], [0.013, 0.05]], mat("#33538c", { roughness: 0.1, metalness: 0.1 }), 28));
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.bezierCurveTo(0.03, 0.05, 0.032, 0.15, 0.004, 0.23);
  featherShape.bezierCurveTo(-0.022, 0.16, -0.022, 0.06, 0, 0);
  const plumeGeo = new THREE.ShapeGeometry(featherShape, 12);
  const plume = new THREE.Mesh(plumeGeo, mat("#fdf8ec", { surface: "paper", side: THREE.DoubleSide, roughness: 0.9 }));
  plume.position.set(0.012, 0.1, 0);
  plume.rotation.set(0.1, 0.5, -0.32);
  const quillStem = new Kit();
  quillStem.add(rod([-0.012, 0.03, 0], [0.012, 0.1, 0], 0.0026, 0.003, 7)).add(rod([0.012, 0.1, 0.0012], [0.08, 0.31, 0.0012], 0.003, 0.0012, 7));
  ink.add(plume, quillStem.mesh(mat("#e9d8b0", { roughness: 0.6 })));
  ink.position.set(0.76, TH, -0.2);
  ink.traverse((o) => (o.userData.noPick = true));
  table.add(ink);

  const logbook = hotspot(new THREE.Group(), "logbook");
  const cover = new Kit();
  cover.box(0.3, 0.008, 0.22, 0, 0.004, 0).box(0.3, 0.008, 0.22, 0, 0.052, 0).add(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 18, 1, false, Math.PI, Math.PI), place(-0.146, 0.028, 0, [Math.PI / 2, 0, 0]));
  logbook.add(cover.mesh(mat("#a8423a", { surface: "leather", roughness: 0.45 })));
  logbook.add(box(0.286, 0.042, 0.206, mat("#f3e8cc", { surface: "paper", roughness: 0.9 }), 0.004, 0.028, 0, 0.004));
  const clasp = new Kit();
  for (const z of [-0.06, 0.06]) clasp.box(0.06, 0.003, 0.02, 0.123, 0.057, z).box(0.003, 0.056, 0.02, 0.1515, 0.029, z);
  for (const x of [-0.128, 0.136]) for (const z of [-0.096, 0.096]) clasp.box(0.03, 0.004, 0.03, x, 0.0565, z);
  logbook.add(clasp.mesh(brass()));
  const logTitle = texPlane(canvasTexture(384, 192, (g) => {
    g.fillStyle = "#f2dfb0";
    g.fillRect(0, 0, 384, 192);
    g.strokeStyle = "#b8863a";
    g.lineWidth = 9;
    g.strokeRect(14, 14, 356, 164);
    g.fillStyle = "#4a2418";
    g.font = "bold 84px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("선장 일기", 192, 100, 320);
  }), 0.15, 0.075);
  logTitle.rotation.x = -Math.PI / 2;
  logTitle.position.set(-0.005, 0.0568, 0);
  logbook.add(logTitle);
  logbook.add(hitBox(0.36, 0.12, 0.28, 0, 0.05, 0));
  logbook.rotation.y = -0.2;
  logbook.position.set(0.45, TH, 0.05);
  table.add(logbook);

  // 서랍: 앞쪽(방 안쪽)으로 미끄러져 나온다
  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerSlide = new THREE.Group();
  const DWW = 0.8;
  drawerSlide.add(box(DWW, 0.15, 0.034, mat("#b57a4c", { surface: "wood", roughness: 0.4 }), 0, 0, 0.018, 0.007)); // 앞판
  const tray = new Kit();
  tray.box(DWW - 0.04, 0.02, 0.6, 0, -0.065, -0.28).box(0.02, 0.12, 0.6, -DWW / 2 + 0.03, 0, -0.28).box(0.02, 0.12, 0.6, DWW / 2 - 0.03, 0, -0.28).box(DWW - 0.04, 0.12, 0.02, 0, 0, -0.57);
  drawerSlide.add(tray.mesh(mat("#c69a6c", { surface: "wood", roughness: 0.6 })));
  drawerSlide.add(moulding(DWW - 0.1, 0.075, PROFILE.bead, wood(), false, 0.55).translateZ(0.033));
  const dial = turned([[0, 0], [0.058, 0], [0.06, 0.006], [0.056, 0.012], [0.05, 0.014], [0.049, 0.024], [0, 0.024]], brass(), 40);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0, 0, 0.035);
  // 위·오른쪽·아래·왼쪽 화살표
  const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.048, 36), mat("#ffffff", { map: arrowPad(), roughness: 0.45 }));
  dialFace.position.set(0, 0, 0.0605);
  const codebookTex = svgTexture(codebookSvg(), 1120, 600);
  const codebook = texPlane(codebookTex, 0.5, 0.27);
  codebook.rotation.x = -Math.PI / 2;
  codebook.position.set(0, -0.05, -0.28);
  // 클릭 영역도 서랍과 함께 움직인다
  drawerSlide.add(dial, dialFace, codebook, hitBox(DWW + 0.05, 0.2, 0.12, 0, 0, 0.03));
  drawer.add(drawerSlide);
  drawer.position.set(-0.3, TH - 0.15, TD / 2 - 0.02);
  table.add(drawer);

  // 선반과 병 속 배
  const shelf = new Kit();
  shelf.box(1.6, 0.04, 0.24, -0.3, 1.75, 0.12).box(1.6, 0.05, 0.02, -0.3, 1.71, 0.012);
  for (const x of [-0.95, 0.35]) shelf.box(0.04, 0.24, 0.035, x, 1.61, 0.018).add(pipe([[x, 1.5, 0.03], [x, 1.56, 0.09], [x, 1.65, 0.15], [x, 1.73, 0.19]], 0.014, 22));
  // 배가 흔들려도 물건이 떨어지지 않게 막는 난간
  shelf.add(rod([-1.09, 1.815, 0.232], [0.49, 1.815, 0.232], 0.0075, 0.0075, 10));
  for (let i = 0; i < 6; i++) shelf.add(rod([-1.085 + i * 0.314, 1.77, 0.232], [-1.085 + i * 0.314, 1.815, 0.232], 0.006, 0.006, 8));
  east.add(shelf.mesh(wood()));
  const shelfBooks = books(0.02, 0.46, 1.77, 0.015, { seed: 6, max: 0.27, depth: 0.16, tones: ["#7a4038", "#37597e", "#4c6b52", "#9a7a48", "#5b4a78"] });
  shelfBooks.userData.noPick = true;
  east.add(shelfBooks);
  const bottleShip = hotspot(new THREE.Group(), "bottleShip");
  const bottle = turned([[0, -0.27], [0.055, -0.27], [0.085, -0.255], [0.092, -0.22], [0.092, 0.09], [0.078, 0.15], [0.042, 0.195], [0.032, 0.215], [0.031, 0.27], [0.037, 0.274], [0.037, 0.286], [0.03, 0.288]], new THREE.MeshStandardMaterial({ color: "#cdeee6", transparent: true, opacity: 0.34, roughness: 0.04, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }), 36);
  bottle.castShadow = false;
  bottle.rotation.z = -Math.PI / 2;
  const cork = turned([[0, 0.262], [0.029, 0.262], [0.032, 0.32], [0, 0.322]], mat("#d2a56c", { surface: "stone", roughness: 0.95 }), 18);
  cork.rotation.z = -Math.PI / 2;
  const glint = new THREE.Mesh(new THREE.CylinderGeometry(0.0928, 0.0928, 0.24, 8, 1, true, -0.2, 0.22), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false }));
  glint.rotation.set(-0.75, 0, -Math.PI / 2, "XYZ");
  glint.position.x = -0.07;
  // 작은 돛단배와 파란 바다
  const boat = new Kit();
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.095, 0.004);
  hullShape.lineTo(0.12, 0.012);
  hullShape.quadraticCurveTo(0.095, -0.028, 0.07, -0.032);
  hullShape.lineTo(-0.07, -0.032);
  hullShape.quadraticCurveTo(-0.092, -0.026, -0.095, 0.004);
  boat.add(new THREE.ExtrudeGeometry(hullShape, { depth: 0.028, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 }), place(0, -0.028, -0.014), "#9a5a34");
  boat.box(0.2, 0.004, 0.036, 0.005, -0.021, 0, "#f0dcb0");
  for (const [x, h] of [[-0.045, 0.085], [0.025, 0.1], [0.075, 0.07]]) boat.add(rod([x, -0.024, 0], [x, -0.024 + h, 0], 0.0019, 0.0013, 6), null, "#6b4428");
  boat.add(new THREE.CylinderGeometry(0.09, 0.09, 0.47, 28, 1, false, -0.92, 1.84), new THREE.Matrix4().makeRotationZ(-Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 + Math.PI / 2 - Math.PI / 2)).setPosition(-0.018, 0, 0), "#4f9fc0");
  bottleShip.add(bottle, cork, glint, boat.mesh(mat("#ffffff", { surface: false, vertexColors: true, roughness: 0.6 })));
  const sails = new Kit();
  for (const [x, y, w, h] of [[-0.045, 0.012, 0.05, 0.03], [-0.045, 0.043, 0.038, 0.022], [0.025, 0.014, 0.058, 0.034], [0.025, 0.05, 0.044, 0.026], [0.078, 0.008, 0.034, 0.03]]) {
    const s = new THREE.PlaneGeometry(w, h, 6, 4);
    const sp = s.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) sp.setZ(i, 0.014 * (1 - (sp.getX(i) / (w / 2)) ** 2 * 0.6 - (sp.getY(i) / (h / 2)) ** 2 * 0.4));
    s.computeVertexNormals();
    sails.add(s, place(x, y, 0.002, [0, 0.5, 0]));
  }
  bottleShip.add(sails.mesh(mat("#fffaf0", { surface: "cloth", side: THREE.DoubleSide, roughness: 0.9 })));
  const cradle = new Kit();
  for (const x of [-0.17, 0.07]) cradle.box(0.022, 0.035, 0.13, x, -0.095, 0).box(0.022, 0.04, 0.022, x, -0.07, 0.056).box(0.022, 0.04, 0.022, x, -0.07, -0.056);
  bottleShip.add(cradle.mesh(darkWood()));
  bottleShip.add(hitBox(0.62, 0.24, 0.22, 0.02, 0, 0));
  bottleShip.position.set(-0.55, 1.883, 0.12);
  east.add(bottleShip);

  // 천장에 매달린 랜턴 (흔들린다)
  const lantern = hotspot(new THREE.Group(), "lantern");
  const lanternSwing = new THREE.Group();
  lanternSwing.position.set(0, HEIGHT - 0.14, 0);
  const lampBody = new THREE.Group();
  lampBody.position.y = -0.62;
  const cage = turned([[0, -0.165], [0.08, -0.165], [0.092, -0.155], [0.092, -0.135], [0.075, -0.12], [0.07, -0.1], [0, -0.1]], brass(), 36);
  const cap = turned([[0, 0.095], [0.088, 0.095], [0.096, 0.104], [0.09, 0.118], [0.062, 0.14], [0.044, 0.165], [0.05, 0.172], [0.05, 0.184], [0.03, 0.196], [0.016, 0.202], [0, 0.204]], brass(), 36);
  const bars = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    bars.add(rod([Math.cos(a) * 0.081, -0.13, Math.sin(a) * 0.081], [Math.cos(a) * 0.081, 0.1, Math.sin(a) * 0.081], 0.0042, 0.0042, 8));
  }
  for (const y of [-0.045, 0.04]) bars.add(new THREE.TorusGeometry(0.081, 0.0045, 8, 40), place(0, y, 0, [Math.PI / 2, 0, 0]));
  bars.add(new THREE.TorusGeometry(0.034, 0.0055, 8, 26), place(0, 0.236, 0));
  const lampGlass = turned([[0.052, -0.1], [0.062, -0.07], [0.066, 0], [0.062, 0.06], [0.05, 0.095]], new THREE.MeshStandardMaterial({ color: "#ffe0a0", emissive: "#ffb650", emissiveIntensity: 0.9, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }), 32);
  const lampFlame = flame(2.1);
  lampFlame.position.y = -0.085;
  const lampGlow = halo("#ffc777", 1.15, 0.55);
  lampBody.add(cage, cap, bars.mesh(brass()), lampFlame, lampGlow);
  const lanternLight = new THREE.PointLight("#ffc070", 7, 0, 1.6);
  lanternLight.castShadow = true;
  lanternLight.shadow.mapSize.set(1024, 1024);
  lanternLight.shadow.bias = -0.002;
  lampBody.add(lampGlass, lanternLight, hitBox(0.28, 0.46, 0.28, 0, 0.02, 0));
  lanternSwing.add(makeChain(0.36, iron(), 0.014), lampBody);
  lanternSwing.traverse((o) => (o.castShadow = o === lanternLight)); // 불빛이 안에 있으니 살이 벽에 그림자를 드리우지 않게
  lantern.add(lanternSwing);
  lantern.position.set(1.2, 0, 1.3);
  east.add(lantern);

  const barrel = hotspot(new THREE.Group(), "barrel");
  const swell = (y: number) => 0.255 + Math.sin((y / 0.8) * Math.PI) * 0.06;
  const staves = new Kit();
  const STAVES = 16;
  const br = seeded(21);
  for (let i = 0; i < STAVES; i++) {
    const pts = [...Array.from({ length: 11 }, (_, k) => new THREE.Vector2(swell(k * 0.08), k * 0.08)), new THREE.Vector2(0.232, 0.8), new THREE.Vector2(0.23, 0.74)];
    const g = new THREE.LatheGeometry(pts, 3, (i / STAVES) * Math.PI * 2 + 0.006, (Math.PI * 2) / STAVES - 0.012);
    worldUv(g);
    staves.add(turnUv(g, br() * 3, br()), null, new THREE.Color().setScalar(0.84 + br() * 0.32));
  }
  for (let i = 0; i < 5; i++) staves.box(0.094, 0.02, Math.sqrt(Math.max(0.01, 0.232 ** 2 - ((i - 2) * 0.096) ** 2)) * 2, (i - 2) * 0.096, 0.745, 0, new THREE.Color().setScalar(0.9 + br() * 0.24));
  staves.add(new THREE.CylinderGeometry(0.235, 0.24, 0.7, 24), place(0, 0.37, 0), "#3a2618");
  barrel.add(staves.mesh(mat("#b07a4c", { surface: "wood", vertexColors: true, roughness: 0.5 })));
  const hoops = new Kit();
  for (const [y, h] of [[0.035, 0.05], [0.21, 0.04], [0.59, 0.04], [0.765, 0.05]]) hoops.add(new THREE.LatheGeometry([[swell(y - h / 2) + 0.001, y - h / 2], [swell(y - h / 2) + 0.007, y - h / 2 + 0.003], [swell(y + h / 2) + 0.007, y + h / 2 - 0.003], [swell(y + h / 2) + 0.001, y + h / 2]].map(([r, yy]) => new THREE.Vector2(r, yy)), 44));
  barrel.add(hoops.mesh(iron()));
  // 물을 따르는 꼭지
  const tap = new Kit();
  tap.add(new THREE.CylinderGeometry(0.014, 0.017, 0.1, 16), place(0, 0.13, 0.335, [Math.PI / 2, 0, 0])).add(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 16), place(0, 0.135, 0.36)).add(new THREE.CylinderGeometry(0.0095, 0.012, 0.05, 14), place(0, 0.105, 0.38)).add(new THREE.CapsuleGeometry(0.0075, 0.05, 4, 10), place(0, 0.168, 0.36, [0, 0, Math.PI / 2])).add(new THREE.TorusGeometry(0.026, 0.006, 8, 24), place(0, 0.13, 0.292));
  barrel.add(tap.mesh(brass()));
  barrel.rotation.y = -0.66;
  barrel.position.set(2.0, 0, 0.45);
  east.add(barrel);

  /* ── 배 뒤쪽 (남): 쇠문·매듭판·시험 상자·밧줄 더미·초상화 ── */
  const south = walls.south;
  const DW = 1.0, DH = 2.0;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  south.add(moulding(DW, DH, PROFILE.casing, wood(), true).translateY(DH / 2));
  // 문 너머: 배 타는 곳으로 오르는 사다리
  const beyond = new THREE.Group();
  const shaft = mat("#a9c1c0", { surface: "wood", roughness: 0.6 });
  beyond.add(box(DW, 0.02, 1.7, wood(), 0, 0.01, -0.85), box(DW + 0.2, 3.2, 0.05, shaft, 0, 1.6, -1.65), box(0.05, 3.2, 1.7, shaft, -DW / 2 - 0.03, 1.6, -0.88), box(0.05, 3.2, 1.7, shaft, DW / 2 + 0.03, 1.6, -0.88));
  const ladder = new Kit();
  for (const x of [-0.3, 0.3]) ladder.add(rod([x, 0, -0.62], [x, 3, -1.0], 0.032, 0.032, 14));
  for (let i = 0; i < 9; i++) ladder.add(rod([-0.3, 0.3 + i * 0.3, -0.658 - i * 0.038], [0.3, 0.3 + i * 0.3, -0.658 - i * 0.038], 0.021, 0.021, 12));
  beyond.add(ladder.mesh(wood()));
  const sunHole = new THREE.Mesh(new THREE.PlaneGeometry(DW, 1.6), new THREE.MeshBasicMaterial({ color: "#dff1ff", toneMapped: false }));
  sunHole.rotation.x = Math.PI / 2;
  sunHole.position.set(0, 3.1, -0.85);
  beyond.add(sunHole);
  const beyondLight = new THREE.PointLight("#ffe0a0", 0, 4, 1.5);
  beyondLight.position.set(0, 2.2, -0.8);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);

  const hatch = hotspot(new THREE.Group(), "hatch");
  const hatchHinge = new THREE.Group();
  hatchHinge.position.set(-DW / 2, 0, 0);
  // 못을 촘촘히 박은 쇠문
  const doorSteel = mat("#7f9aa6", { metalness: 0.35, roughness: 0.42 });
  hatchHinge.add(box(DW - 0.006, DH - 0.006, 0.06, doorSteel, DW / 2, DH / 2, 0, 0.012));
  const ribsKit = new Kit();
  for (const y of [0.42, 1.1, 1.72]) ribsKit.box(DW - 0.1, 0.075, 0.022, DW / 2, y, 0.038);
  for (const x of [0.045, DW - 0.045]) ribsKit.box(0.06, DH - 0.04, 0.018, x, DH / 2, 0.036);
  for (const y of [0.045, DH - 0.045]) ribsKit.box(DW - 0.04, 0.06, 0.018, DW / 2, y, 0.036);
  hatchHinge.add(ribsKit.mesh(mat("#92adb8", { metalness: 0.4, roughness: 0.38 })));
  const nails: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) for (const y of [0.045, DH - 0.045]) nails.push([0.045 + ((DW - 0.09) * i) / 8, y, 0.046]);
  for (let i = 1; i < 16; i++) for (const x of [0.045, DW - 0.045]) nails.push([x, 0.045 + ((DH - 0.09) * i) / 16, 0.046]);
  hatchHinge.add(rivets(nails, 0.0125, silver()));
  for (const y of [0.42, 1.72]) hatchHinge.add(hinge(iron(), 0.2).translateX(0.006).translateY(y).translateZ(0.045));
  // 좌표 다이얼 8칸
  const plate = new Kit();
  plate.box(0.68, 0.17, 0.02, DW / 2, 1.32, 0.04).add(mouldingGeometry(0.62, 0.11, PROFILE.bead, false, 0.9), place(DW / 2, 1.32, 0.048));
  hatchHinge.add(plate.mesh(brass()));
  hatchHinge.add(box(0.6, 0.09, 0.012, mat("#23272b", { surface: false, roughness: 0.6 }), DW / 2, 1.32, 0.047));
  const dialMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 8; i++) {
    const m = mat("#c9b98a", { surface: false, metalness: 0.2, roughness: 0.4 });
    dialMats.push(m);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.056, 32), m);
    w.rotation.z = Math.PI / 2;
    w.position.set(DW / 2 - 0.245 + i * 0.07, 1.32, 0.046);
    hatchHinge.add(w);
  }
  // 바퀴 앞면에 보이는 숫자
  const digits = document.createElement("canvas");
  digits.width = 1120;
  digits.height = 160;
  const digitTex = new THREE.CanvasTexture(digits);
  digitTex.colorSpace = THREE.SRGBColorSpace;
  let shown = "";
  const drawDigits = (code: string, bg: string) => {
    if (shown === code + bg) return;
    shown = code + bg;
    const g = digits.getContext("2d")!;
    g.clearRect(0, 0, 1120, 160);
    for (let i = 0; i < 8; i++) {
      const f = g.createLinearGradient(0, 0, 0, 160);
      f.addColorStop(0, "rgba(40,28,14,0.55)");
      f.addColorStop(0.3, "rgba(40,28,14,0)");
      f.addColorStop(0.7, "rgba(40,28,14,0)");
      f.addColorStop(1, "rgba(40,28,14,0.55)");
      g.fillStyle = bg;
      g.fillRect(i * 140 + 14, 0, 112, 160);
      g.fillStyle = f;
      g.fillRect(i * 140 + 14, 0, 112, 160);
      g.fillStyle = "#2b1c10";
      g.font = "bold 112px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(code[i], i * 140 + 70, 86);
    }
    digitTex.needsUpdate = true;
  };
  drawDigits("00000000", "#efe0b4");
  const digitFace = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.08), mat("#ffffff", { map: digitTex, alphaTest: 0.5, roughness: 0.5 }));
  digitFace.position.set(DW / 2, 1.32, 0.0895);
  hatchHinge.add(digitFace);
  const coordLabel = texPlane(
    canvasTexture(1280, 208, (g) => {
      g.fillStyle = "#f3deA6";
      g.fillRect(0, 0, 1280, 208);
      g.fillStyle = "#3a2414";
      let size = 104;
      do g.font = `bold ${(size -= 2)}px sans-serif`;
      while (g.measureText("위도 ○○°○○′ · 경도 ○○°○○′").width > 1190);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("위도 ○○°○○′ · 경도 ○○°○○′", 640, 108);
    }),
    0.64,
    0.104
  );
  coordLabel.position.set(DW / 2, 1.505, 0.0515);
  hatchHinge.add(box(0.67, 0.13, 0.018, brass(), DW / 2, 1.505, 0.041), coordLabel);
  // 손잡이 구멍과 (끼운 뒤의) 십자 손잡이
  const socket = turned([[0, 0], [0.062, 0], [0.064, 0.006], [0.056, 0.014], [0.036, 0.016], [0.032, 0.004], [0, 0.004]], brass(), 36);
  socket.rotation.x = Math.PI / 2;
  socket.position.set(DW - 0.17, 0.92, 0.031);
  const socketHole = new THREE.Mesh(new THREE.CircleGeometry(0.031, 24), new THREE.MeshBasicMaterial({ color: "#15110d" }));
  socketHole.position.set(DW - 0.17, 0.92, 0.0365);
  const crossHandle = new THREE.Group();
  crossHandle.add(crossMesh(0.115));
  crossHandle.position.set(DW - 0.17, 0.92, 0.085);
  hatchHinge.add(socket, socketHole, crossHandle);
  hatch.add(hatchHinge);
  south.add(hatch);

  const knotBoardTex = svgTexture(svgDoc(knotBoardSvg(0, 0, 600, 300, true), 600, 300), 1200, 600);
  const knotBoard = hotspot(new THREE.Group(), "knotBoard");
  knotBoard.add(box(1.12, 0.58, 0.02, darkWood(), 0, 0, 0.012), moulding(1.06, 0.52, PROFILE.plain, wood(), false, 1.05).translateZ(0.018));
  const kbFace = texPlane(knotBoardTex, 1.08, 0.54);
  kbFace.position.z = 0.0235;
  knotBoard.add(kbFace);
  knotBoard.position.set(-1.75, 1.65, 0);
  south.add(knotBoard);

  // 매듭 시험 상자 (벽에 걸린 철 상자, 스위치 6개, 뚜껑은 위 경첩)
  const knotBox = hotspot(new THREE.Group(), "knotBox");
  const caseKit = new Kit();
  caseKit.box(0.52, 0.32, 0.02, 0, 0, 0.01);
  for (const s of [-1, 1]) caseKit.box(0.52, 0.02, 0.12, 0, s * 0.15, 0.06).box(0.02, 0.32, 0.12, s * 0.25, 0, 0.06);
  knotBox.add(caseKit.mesh(mat("#6f8792", { metalness: 0.45, roughness: 0.4 })));
  knotBox.add(box(0.48, 0.28, 0.01, mat("#b04a42", { surface: "velvet", roughness: 1 }), 0, 0, 0.026));
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.155, 0.122);
  boxLid.add(box(0.52, 0.31, 0.022, mat("#86a0ab", { metalness: 0.4, roughness: 0.36 }), 0, -0.155, 0.011, 0.007));
  boxLid.add(rivets([-0.235, 0.235].flatMap((x) => [-0.025, -0.285].map((y) => [x, y, 0.022] as [number, number, number])), 0.0095, brass()));
  const bases = new Kit();
  const levers = new Kit();
  for (let i = 0; i < 6; i++) {
    const x = -0.18 + i * 0.072;
    const up = i % 2 ? -1 : 1;
    bases.add(new THREE.CylinderGeometry(0.021, 0.023, 0.012, 24), place(x, -0.125, 0.027, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.0145, 0.0035, 8, 22), place(x, -0.125, 0.033));
    levers.add(rod([x, -0.125, 0.03], [x, -0.125 + up * 0.034, 0.07], 0.0065, 0.0085, 12)).add(new THREE.SphereGeometry(0.0125, 14, 10), place(x, -0.125 + up * 0.036, 0.0725));
  }
  boxLid.add(bases.mesh(brass()), levers.mesh(silver()));
  const boxTag = texPlane(
    canvasTexture(768, 160, (g) => {
      g.fillStyle = "#f3dea6";
      g.fillRect(0, 0, 768, 160);
      g.fillStyle = "#33230f";
      g.font = "bold 92px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("매듭 시험 상자", 384, 84, 700);
    }),
    0.3,
    0.0625
  );
  boxTag.position.set(0, -0.235, 0.0275);
  boxLid.add(box(0.316, 0.078, 0.01, brass(), 0, -0.235, 0.0215), boxTag);
  knotBox.add(boxLid);
  const needleItem = new THREE.Group();
  const nk = new Kit();
  nk.add(new THREE.ConeGeometry(0.026, 0.13, 4), place(0.065, 0, 0, [0, 0, -Math.PI / 2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.4)), "#e0463a");
  nk.add(new THREE.ConeGeometry(0.026, 0.13, 4), place(-0.065, 0, 0, [0, 0, Math.PI / 2]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.4)), "#2f333a");
  nk.add(new THREE.SphereGeometry(0.0125, 14, 10), place(0, 0, 0.004), "#f0cc6a");
  needleItem.add(nk.mesh(mat("#ffffff", { surface: false, vertexColors: true, metalness: 0.3, roughness: 0.3 })));
  needleItem.position.set(0, 0, 0.05);
  const knotGlow = new THREE.PointLight("#ffd27a", 0, 1.2, 1.5);
  knotGlow.position.set(0, 0, 0.5);
  knotBox.add(needleItem, knotGlow, hitBox(0.55, 0.36, 0.2, 0, 0, 0.08));
  knotBox.position.set(-1.75, 0.98, 0);
  south.add(knotBox);

  const ropeCoil = hotspot(new THREE.Group(), "ropeCoil");
  // 가운데가 빈 똬리: 한 줄이 여섯 바퀴 돌아 올라간다
  const loops: [number, number, number][] = [];
  for (let i = 0; i <= 5 * 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 0.33 - (i / 16) * 0.012 + Math.sin(a * 0.7) * 0.008;
    loops.push([Math.cos(a) * r, 0.036 + (i / 16) * 0.058, Math.sin(a) * r]);
  }
  const coilKit = new Kit();
  coilKit.add(pipe(loops, 0.034, 320, 12));
  for (let i = 0; i < 4; i++) coilKit.add(new THREE.TorusGeometry(0.262 - i * 0.006, 0.032, 12, 48), place(0.008 * i, 0.036 + i * 0.062, 0, [Math.PI / 2 + 0.04 * (i - 1), 0, 0]));
  ropeCoil.add(coilKit.mesh(ropeMat()));
  // 위에 느슨하게 얹혀 바닥까지 내려온 끝자락
  const ropeEnd = new THREE.Group();
  const loose: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = 0.9 + (i / 14) * Math.PI * 1.55;
    loose.push([Math.cos(a) * 0.285, 0.368 + Math.sin(i * 0.8) * 0.01, Math.sin(a) * 0.285]);
  }
  loose.push([0.26, 0.375, -0.12], [0.34, 0.36, 0.04], [0.41, 0.22, 0.17], [0.43, 0.07, 0.28], [0.36, 0.035, 0.42], [0.16, 0.035, 0.5]);
  const endKit = new Kit();
  endKit.add(pipe(loose, 0.029, 170, 12));
  ropeEnd.add(endKit.mesh(ropeMat()));
  const whip = new Kit();
  whip.add(rod([0.19, 0.035, 0.492], [0.148, 0.035, 0.503], 0.031, 0.031, 14));
  ropeEnd.add(whip.mesh(mat("#c4544a", { surface: "rope", roughness: 1 })));
  ropeCoil.add(ropeEnd, hitBox(0.9, 0.5, 0.9, 0, 0.25, 0.05));
  ropeCoil.position.set(1.6, 0, 0.55);
  south.add(ropeCoil);

  const portraitTex = canvasTexture(640, 812, (g) => {
    g.scale(4, 4);
    const bg = g.createRadialGradient(80, 84, 12, 80, 100, 130);
    bg.addColorStop(0, "#9fb9c9");
    bg.addColorStop(1, "#41586e");
    g.fillStyle = bg;
    g.fillRect(0, 0, 160, 203);
    const shape = (color: string, path: () => void) => {
      g.fillStyle = color;
      g.beginPath();
      path();
      g.fill();
    };
    // 어깨와 단추 달린 웃옷
    shape("#2b4272", () => {
      g.moveTo(8, 203);
      g.bezierCurveTo(12, 158, 38, 146, 62, 140);
      g.lineTo(98, 140);
      g.bezierCurveTo(122, 146, 148, 158, 152, 203);
    });
    shape("#f7f2e4", () => {
      g.moveTo(66, 138);
      g.lineTo(94, 138);
      g.lineTo(80, 172);
    });
    shape("#1f3158", () => {
      g.moveTo(60, 139);
      g.lineTo(78, 176);
      g.lineTo(70, 203);
      g.lineTo(46, 158);
      g.moveTo(100, 139);
      g.lineTo(82, 176);
      g.lineTo(90, 203);
      g.lineTo(114, 158);
    });
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) shape("#f0c65a", () => g.arc(80 + s * 20, 178 + i * 15, 3.2, 0, 7));
    for (const s of [-1, 1]) {
      shape("#f0c65a", () => g.ellipse(80 + s * 56, 160, 15, 5, s * 0.35, 0, 7));
      for (let i = 0; i < 6; i++) shape("#d9a93e", () => g.rect(80 + s * 56 - 13 + i * 4.6, 162 + (s > 0 ? i : 5 - i) * 1.3, 2.4, 9));
    }
    // 얼굴
    shape("#eab98f", () => g.rect(69, 122, 22, 24));
    for (const s of [-1, 1]) shape("#eab98f", () => g.ellipse(80 + s * 31, 92, 6, 9, 0, 0, 7));
    shape("#f4c9a0", () => g.ellipse(80, 90, 30, 37, 0, 0, 7));
    // 까만 수염
    shape("#2a2320", () => {
      g.moveTo(50, 90);
      g.bezierCurveTo(50, 132, 66, 146, 80, 148);
      g.bezierCurveTo(94, 146, 110, 132, 110, 90);
      g.bezierCurveTo(106, 104, 98, 106, 92, 104);
      g.quadraticCurveTo(80, 98, 68, 104);
      g.bezierCurveTo(62, 106, 54, 104, 50, 90);
    });
    shape("#c96a5a", () => g.ellipse(80, 113.5, 9, 3.4, 0, 0, 7));
    shape("#2a2320", () => {
      g.moveTo(80, 104);
      g.bezierCurveTo(72, 100, 62, 104, 57, 112);
      g.bezierCurveTo(68, 111, 75, 111, 80, 108);
      g.bezierCurveTo(85, 111, 92, 111, 103, 112);
      g.bezierCurveTo(98, 104, 88, 100, 80, 104);
    });
    shape("#e3a881", () => g.ellipse(80, 97, 4.6, 6.5, 0, 0, 7));
    for (const s of [-1, 1]) {
      shape("#ffffff", () => g.ellipse(80 + s * 12.5, 83, 5.4, 4.2, 0, 0, 7));
      shape("#4a6f8f", () => g.arc(80 + s * 12.2, 83.4, 3, 0, 7));
      shape("#1a1512", () => g.arc(80 + s * 12.2, 83.4, 1.5, 0, 7));
      shape("#ffffff", () => g.arc(80 + s * 12.2 + 1, 82.3, 0.8, 0, 7));
      g.strokeStyle = "#2a2320";
      g.lineWidth = 2.6;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(80 + s * 6, 75.5);
      g.quadraticCurveTo(80 + s * 13, 72, 80 + s * 20, 76.5);
      g.stroke();
      shape("rgba(228,130,100,0.35)", () => g.arc(80 + s * 19, 94, 6, 0, 7));
    }
    // 선장 모자
    shape("#f8f5ec", () => {
      g.moveTo(38, 48);
      g.bezierCurveTo(30, 22, 58, 12, 80, 12);
      g.bezierCurveTo(102, 12, 130, 22, 122, 48);
      g.quadraticCurveTo(80, 36, 38, 48);
    });
    shape("#22335c", () => {
      g.moveTo(44, 47);
      g.quadraticCurveTo(80, 35, 116, 47);
      g.lineTo(114, 63);
      g.quadraticCurveTo(80, 52, 46, 63);
    });
    shape("#17223f", () => {
      g.moveTo(44, 62);
      g.quadraticCurveTo(80, 50, 116, 62);
      g.quadraticCurveTo(110, 76, 80, 71);
      g.quadraticCurveTo(50, 76, 44, 62);
    });
    g.strokeStyle = "#f0c65a";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(45, 61);
    g.quadraticCurveTo(80, 50, 115, 61);
    g.stroke();
    // 모자의 금빛 닻
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(80, 34.5, 2.2, 0, 7);
    g.moveTo(80, 37);
    g.lineTo(80, 51);
    g.moveTo(75, 40);
    g.lineTo(85, 40);
    g.moveTo(72.5, 45);
    g.quadraticCurveTo(74, 51, 80, 51);
    g.quadraticCurveTo(86, 51, 87.5, 45);
    g.stroke();
  });
  const portrait = hotspot(new THREE.Group(), "portrait");
  portrait.add(box(0.58, 0.72, 0.014, darkWood(), 0, 0, 0.009), moulding(0.52, 0.66, PROFILE.gilt, mat("#e0b25a", { metalness: 0.75, roughness: 0.34 }), false, 0.85).translateZ(0.008));
  const pFace = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.66), printed(portraitTex, [0.52, 0.66], { relief: 0.5, grain: 0.35, roughness: 0.6 }));
  pFace.position.z = 0.0175;
  portrait.add(pFace);
  portrait.position.set(1.6, 1.65, 0);
  south.add(portrait);
  const southFill = new THREE.PointLight("#ffcf8a", 1.6, 3.5, 1.5);
  southFill.position.set(0, 2.1, 1.3);
  south.add(southFill);

  /* ── 배 왼쪽 (서): 천장 나무 기둥·그물 침대·보물 상자·기름 램프 ── */
  const west = walls.west;
  const beam = hotspot(new THREE.Group(), "beam");
  beam.add(box(HALF * 2 - 0.6, 0.17, 0.2, darkWood(), 0, HEIGHT - 0.2, 0.35, 0.012));
  const beamIron = new Kit();
  for (const x of [-2.35, -0.05, 2.35]) beamIron.box(0.07, 0.185, 0.215, x, HEIGHT - 0.2, 0.35);
  beam.add(beamIron.mesh(iron()));
  const piece = new THREE.Group();
  const paperTex = canvasTexture(768, 560, (g) => {
    g.scale(6, 6);
    g.clearRect(0, 0, 128, 94);
    // 가장자리가 찢긴 종이
    g.beginPath();
    const rp = seeded(5);
    for (let i = 0; i <= 14; i++) g.lineTo(7 + rp() * 4, 3 + (i / 14) * 88);
    g.lineTo(125, 91);
    g.lineTo(125, 3);
    g.closePath();
    g.fillStyle = "#f3e4bd";
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = "rgba(122,106,74,0.7)";
    g.lineWidth = 0.8;
    g.setLineDash([3, 2]);
    for (const x of [44, 82, 118]) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 94);
      g.stroke();
    }
    for (const y of [26, 56, 82]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = "#a0281e";
    g.lineWidth = 4.6;
    g.lineJoin = "round";
    g.beginPath();
    PIECE.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
    g.fillStyle = "#c9a66a";
    g.strokeStyle = "#5a3a1a";
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(...PIECE_ISLE, 19, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  });
  const paperGeo = new THREE.PlaneGeometry(0.32, 0.235, 14, 8);
  const pq = paperGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pq.count; i++) pq.setZ(i, Math.sin(pq.getX(i) * 13) * 0.008 + Math.max(0, -pq.getY(i)) ** 2 * 1.4);
  paperGeo.computeVertexNormals();
  const paper = new THREE.Mesh(paperGeo, mat("#ffffff", { map: paperTex, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.85 }));
  paper.castShadow = true;
  paper.rotation.set(-0.06, 0, 0.12);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 14, 10), mat("#d9483c", { surface: false, roughness: 0.25 }));
  pin.position.set(-0.012, 0.09, 0.012);
  piece.add(pin);
  piece.add(paper);
  piece.position.set(0.8, HEIGHT - 0.31, 0.466);
  beam.add(piece, hitBox(HALF * 2 - 0.6, 0.4, 0.4, 0, HEIGHT - 0.22, 0.35));
  west.add(beam);

  const hammock = hotspot(new THREE.Group(), "hammock");
  const hammockSwing = new THREE.Group();
  hammockSwing.position.set(0, HEIGHT - 0.2, 0.55);
  // 가운데가 처지고 양옆이 살짝 올라온 그물 (u = 길이 -1~1, w = 폭 -1~1)
  const sag = (u: number, w: number): [number, number, number] => [0.68 * u, -0.84 - 0.3 * (1 - u * u) + 0.15 * w * w * (0.45 + 0.55 * (1 - u * u)), 0.34 * w * (0.62 + 0.38 * (1 - u * u))];
  const sheetGeo = (u0: number, u1: number, w0: number, w1: number, lift: number, nu = 28, nw = 12) => {
    const g = new THREE.PlaneGeometry(1, 1, nu, nw);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [a, b] = [uv.getX(i), uv.getY(i)];
      const q = sag(u0 + (u1 - u0) * a, w0 + (w1 - w0) * b);
      p.setXYZ(i, q[0], q[1] + lift, q[2]);
      uv.setXY(i, a * (u1 - u0) * 0.72, b * (w1 - w0) * 0.38);
    }
    g.computeVertexNormals();
    g.userData.worldUv = true;
    return g;
  };
  const netTex = canvasTexture(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.lineCap = "round";
    for (const [c, w] of [["#a8874f", 30], ["#e6c892", 22]] as [string, number][]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      for (let k = -2; k <= 2; k++) {
        g.moveTo(k * 128 - 20, -20);
        g.lineTo(k * 128 + 276, 276);
        g.moveTo(k * 128 + 276, -20);
        g.lineTo(k * 128 - 20, 276);
      }
      g.stroke();
    }
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  netTex.repeat.set(7.5, 7.5);
  const net = new THREE.Mesh(sheetGeo(-1, 1, -1, 1, 0), mat("#ffffff", { map: netTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }));
  net.castShadow = true;
  hammockSwing.add(net);
  // 폭신한 이불과 베개
  const blanketTex = canvasTexture(256, 256, (g) => {
    [["#2f5a86", 0, 256], ["#f1e4c4", 40, 22], ["#c9574a", 104, 48], ["#f1e4c4", 194, 22]].forEach(([c, y, h]) => {
      g.fillStyle = c as string;
      g.fillRect(y as number, 0, h as number, 256);
    });
  });
  blanketTex.wrapS = blanketTex.wrapT = THREE.RepeatWrapping;
  const quilt = printed(blanketTex, [0.34, 0.34], { weave: 0.008, relief: 0.2, roughness: 1 });
  quilt.side = THREE.DoubleSide;
  const blanket = new THREE.Mesh(sheetGeo(-0.3, 0.86, -0.92, 1.1, 0.035), quilt);
  blanket.castShadow = blanket.receiveShadow = true;
  hammockSwing.add(blanket);
  const pillow = new Kit();
  pillow.add(new THREE.SphereGeometry(0.17, 28, 18), place(-0.4, -0.985, 0, [0, 0, -0.42]).multiply(new THREE.Matrix4().makeScale(0.8, 0.42, 1.35)));
  hammockSwing.add(pillow.mesh(mat("#fbf4e4", { surface: "cloth", roughness: 0.95 })));
  // 양끝에서 부챗살처럼 모여 고리에 묶이는 줄
  const cords = new Kit();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) cords.add(rod(sag(s, -1 + i * 0.25), [s * 0.93, -0.5, 0], 0.0055, 0.0055, 6));
    cords.add(pipe(Array.from({ length: 13 }, (_, i) => sag(s, -1 + i / 6)), 0.0125, 24, 8));
    cords.add(rod([s * 0.93, -0.5, 0], [s * 1.08, -0.02, 0], 0.0145, 0.0145, 10));
    for (let i = 0; i < 4; i++) cords.add(new THREE.TorusGeometry(0.02, 0.0075, 8, 20), place(s * (0.945 + i * 0.006), -0.45 + i * 0.02, 0, [Math.PI / 2, 0, 0]));
  }
  for (const w of [-1, 1]) cords.add(pipe(Array.from({ length: 21 }, (_, i) => sag(-1 + i * 0.1, w)), 0.0125, 60, 8));
  hammockSwing.add(cords.mesh(ropeMat()));
  const hooks = new Kit();
  for (const s of [-1, 1]) hooks.add(new THREE.TorusGeometry(0.03, 0.0075, 8, 24), place(s * 0.93, -0.505, 0)).add(new THREE.TorusGeometry(0.034, 0.0085, 8, 24), place(s * 1.085, 0.0, 0));
  hammockSwing.add(hooks.mesh(iron()));
  // 그물 앞자락에 끼어 있는 쇠 갈고리
  const hookItem = new THREE.Group();
  const hk = new Kit();
  hk.add(pipe([[0, 0.09, 0], [0, 0.0, 0], [0.004, -0.05, 0], [0.032, -0.082, 0], [0.066, -0.066, 0], [0.076, -0.03, 0]], 0.0095, 40, 10)).add(new THREE.ConeGeometry(0.0125, 0.034, 12), place(0.0775, -0.014, 0)).add(new THREE.TorusGeometry(0.0225, 0.0075, 8, 24), place(0, 0.113, 0));
  hookItem.add(hk.mesh(silver()));
  hookItem.scale.setScalar(1.25);
  hookItem.position.set(-0.2, -0.99, 0.36);
  hookItem.rotation.set(-0.12, 0, 0.2);
  hammockSwing.add(hookItem, hitBox(1.9, 0.62, 0.8, 0, -0.98, 0.02));
  hammock.add(hammockSwing);
  hammock.position.set(-0.9, 0, 0);
  west.add(hammock);

  const chest = hotspot(new THREE.Group(), "chest");
  const CW = 0.9, CH = 0.45, CD = 0.5;
  const coffer = makeChest(CW, CH, CD, mat("#a5663c", { surface: "wood", roughness: 0.48 }), mat("#e2b558", { metalness: 0.8, roughness: 0.3 }), { straps: [-0.27, 0.27], arch: 0.8, lining: "#9c3f42" });
  chest.add(coffer.group);
  // 금화 더미
  const gold = new THREE.Group();
  const coins = new Kit();
  const cr = seeded(17);
  const heap = (x: number, z: number) => CH - 0.12 + 0.085 * Math.max(0, 1 - (x / 0.42) ** 2) * Math.max(0, 1 - (z / 0.24) ** 2);
  const spread = (c: number, r: number) => Math.sign(c) * Math.abs(c) ** 0.7 * r;
  for (let i = 0; i < 130; i++) {
    // 해바라기 씨처럼 돌려 가며 놓아 한 줄로 늘어서지 않게 한다
    const [a, r] = [i * 2.39996, Math.sqrt((i + 0.5) / 130)];
    const [x, z] = [spread(Math.cos(a), r) * 0.4, spread(Math.sin(a), r) * 0.2];
    coins.add(new THREE.CylinderGeometry(0.03, 0.03, 0.007, 18), place(x, heap(x, z) + cr() * 0.012, z, [(cr() - 0.5) * 0.9, 0, (cr() - 0.5) * 0.9]));
  }
  gold.add(coins.mesh(mat("#f4cb52", { surface: false, metalness: 0.72, roughness: 0.28 })));
  gold.add(box(CW - 0.08, 0.04, CD - 0.08, mat("#d9a83a", { metalness: 0.5, roughness: 0.5 }), 0, CH - 0.13, 0));
  const handleItem = new THREE.Group();
  handleItem.add(crossMesh(0.095));
  handleItem.rotation.set(-1.15, 0, 0.35);
  handleItem.position.set(0.05, CH + 0.01, 0.03);
  const chestGlow = new THREE.PointLight("#ffd27a", 0, 1.6, 1.5);
  chestGlow.position.set(0, CH + 0.4, 0.2);
  chest.add(gold, handleItem, chestGlow);
  // 뚜껑 (뒤 경첩, 둥근 지붕)
  const chestLid = coffer.lid;
  const lock = box(0.19, 0.13, 0.022, brass(), 0, -0.005, CD + 0.016, 0.008);
  const lockTex = canvasTexture(512, 256, (g) => {
    g.fillStyle = "#f0d083";
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = "#33200f";
      g.beginPath();
      g.roundRect(38 + i * 112, 48, 100, 160, 14);
      g.fill();
      g.fillStyle = "#fbeec8";
      g.font = "bold 100px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("?", 88 + i * 112, 134);
    }
  });
  const lockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.0825), mat("#ffffff", { map: lockTex, roughness: 0.45 }));
  lockFace.position.set(0, -0.005, CD + 0.0275);
  chestLid.add(lock, lockFace);
  chest.add(hitBox(CW + 0.1, CH + 0.3, CD + 0.1, 0, (CH + 0.3) / 2, 0));
  chest.position.set(1.5, 0, 0.56); // 열린 뚜껑이 벽을 뚫지 않을 만큼 띄운다
  west.add(chest);

  const oilLamp = hotspot(new THREE.Group(), "oilLamp");
  const sconce = new THREE.Group();
  sconce.add(turned([[0, 0], [0.075, 0], [0.078, 0.006], [0.066, 0.014], [0.03, 0.018], [0, 0.02]], brass(), 36).rotateX(Math.PI / 2));
  const sk = new Kit();
  sk.add(pipe([[0, 0, 0.01], [0, -0.05, 0.06], [0, -0.055, 0.115], [0, -0.01, 0.14]], 0.0085, 28)).add(new THREE.LatheGeometry([[0, -0.012], [0.03, -0.008], [0.05, 0.012], [0.05, 0.03], [0.034, 0.046], [0.024, 0.05], [0.024, 0.062], [0.032, 0.066], [0.032, 0.072], [0, 0.072]].map(([r, y]) => new THREE.Vector2(r, y)), 32), place(0, 0, 0.14));
  sconce.add(sk.mesh(brass()));
  const chimney = turned([[0.028, 0.07], [0.042, 0.095], [0.045, 0.125], [0.03, 0.17], [0.024, 0.215], [0.027, 0.235]], new THREE.MeshStandardMaterial({ color: "#fff1d0", emissive: "#ffb650", emissiveIntensity: 0.35, transparent: true, opacity: 0.32, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), 30);
  chimney.position.z = 0.14;
  chimney.castShadow = false;
  const oilFlame = flame(1.5);
  oilFlame.position.set(0, 0.078, 0.14);
  sconce.add(chimney, oilFlame);
  const oilLight = new THREE.PointLight("#ffb860", 2.2, 3.5, 1.5);
  oilLight.position.set(0, 0.15, 0.4);
  oilLamp.add(sconce, oilLight, hitBox(0.22, 0.4, 0.27, 0, 0.08, 0.13));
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
    light: { fill: 0.7, exposure: 1.06 },
    shade: [{ half: HALF, height: HEIGHT }],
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
      if (f.hatchUnlocked) drawDigits(coordCode(), "#a4f7b6");
      else drawDigits("00000000", "#efe0b4");
      crossHandle.visible = !!f.hatchOpen;
      animate(hatchHinge, { rotation: e(0, f.hatchOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.hatchOpen ? 4 : 0;
      // 서쪽
      hookItem.visible = !f.hookTaken;
      piece.visible = !f.pieceTaken;
      animate(chestLid, { rotation: e(f.chestOpen ? -1.45 : 0, 0, 0) });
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
      lampFlame.userData.tick(t);
      oilFlame.userData.tick(t + 7);
      beacon.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.5)) ** 2;
      bellBody.rotation.z = Math.sin(t * 0.7 + 0.4) * 0.06;
      if (!needleIn) cardG.rotation.y = t * 0.6; // 바늘이 없으면 방향판이 제멋대로 돈다
      wheelRot.rotation.z = Math.sin(t * 0.35) * 0.08;
    },
  };
}
