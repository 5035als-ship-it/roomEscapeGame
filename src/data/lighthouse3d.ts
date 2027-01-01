import * as THREE from "three";
import { halo } from "../engine/atmosphere";
import { chain as makeChain, drape, flame as makeFlame, Kit, moulding, picture, pipe, place, PROFILE, rivets, rod, rug, stoneArch, turned, turnedLeg } from "../engine/props";
import { bricks, planks } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, tint, wallGroup, type WallName } from "../engine/view3d";
import { FLAGS, flagSvg, LIGHTHOUSE_WORD } from "./cabin";
import { calendarArt, letterOf, liftOf, paintingArt, paintOf, panelOf, RING_ANSWER, ringsOf, seaView, stampArt, svg, wheelsOf } from "./lighthouse";

/**
 * 「바다별섬 등대」 3D 버전.
 * 등대 맨 아래층의 둥근 방. 동쪽 천장에는 등불을 끌어올리는 구멍이 뚫려 있다.
 */

const R = 3.6; // 방 반지름
const H = 2.75; // 천장 높이
const DOOR = { half: 0.5, base: 0.26, straight: 1.12 }; // 철문: 반폭, 문턱 높이, 곧은 부분
const GAP_HALF = 0.68; // 둥근 벽에서 문 자리로 비워 두는 반폭
const HOLE = { x: 2.85, z: 0.85, r: 0.4 }; // 천장 구멍 (방 좌표)

type V3 = [number, number, number];
type P2 = [number, number];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/** 둥근 벽에 붙인다: 벽에서 inset 만큼 띄우고 방 가운데를 보게 돌린다 */
function onWall<T extends THREE.Object3D>(obj: T, x: number, y: number, inset = 0.02) {
  const z = R - Math.sqrt(R * R - x * x);
  const a = Math.atan2(-x, R - z);
  obj.position.set(x + Math.sin(a) * inset, y, z + Math.cos(a) * inset);
  obj.rotation.y = a;
  return obj;
}

const starShape = (r: number) => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i + Math.PI / 2;
    const q = i % 2 ? r * 0.44 : r;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return s;
};
const starGeo = (r: number, depth: number) => new THREE.ExtrudeGeometry(starShape(r), { depth, bevelEnabled: false });

/** SVG 그림 한 장을 붙인 판 */
function sheet(art: string, w: number, h: number, viewBox: [number, number], px = 512, extra: THREE.MeshStandardMaterialParameters = {}) {
  const tex = svgTexture(svg(art, `0 0 ${viewBox[0]} ${viewBox[1]}`), px, Math.round((px * viewBox[1]) / viewBox[0]));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.8, ...extra }));
  m.receiveShadow = true;
  return m;
}
/** 글자 팻말 */
const label = (t: string, w: number, h: number, o: { bg?: string; ink?: string; size?: number } = {}) => {
  const [W, T] = [Math.round(w * 900), Math.round(h * 900)];
  const tex = canvasTexture(W, T, (g) => {
    g.fillStyle = o.bg ?? "#fffaf0";
    g.fillRect(0, 0, W, T);
    g.fillStyle = o.ink ?? "#33220a";
    g.font = `800 ${Math.round(T * (o.size ?? 0.62))}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(t, W / 2, T * 0.54);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.6 }));
};

export function createLighthouse3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#142a4c");

  /* 여러 곳에서 같이 쓰는 재질 */
  const brass = mat("#e0b050", { metalness: 0.85, roughness: 0.28 });
  const steel = mat("#aeb9c0", { metalness: 0.85, roughness: 0.35 });
  const iron = mat("#5f6c78", { metalness: 0.55, roughness: 0.5 });
  const darkIron = mat("#39434d", { metalness: 0.5, roughness: 0.55 });
  const oak = mat("#a46d3e", { surface: "wood", roughness: 0.5 });
  const darkOak = mat("#7d5434", { surface: "wood", roughness: 0.55 });
  const pine = mat("#dcae72", { surface: "wood", roughness: 0.5 });
  const blue = mat("#2f6f9e", { surface: "wood", roughness: 0.45 });
  const blueDeep = mat("#285c86", { surface: "wood", roughness: 0.5 });
  const cream = mat("#fbf4e2", { roughness: 0.7 });
  const glowMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });

  /* ── 빛 ── */
  scene.add(new THREE.HemisphereLight("#cfdcff", "#7a5a40", 1.15));
  const fill = new THREE.PointLight("#ffdca6", 5, 0, 1.6);
  fill.position.set(0, 2.35, 0);
  scene.add(fill);
  const sun = new THREE.DirectionalLight("#fff0d4", 0.9);
  sun.position.set(1.2, 7, 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 12 });
  sun.shadow.bias = -0.001;
  scene.add(sun);

  /* ── 바닥·깔개 ── */
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), planks({ tones: ["#a5744a", "#94643e", "#b28256", "#875936"], width: 0.18, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const mat3 = rug(2.7, 2.7, (g, W) => {
    const c = W / 2;
    const disc = (r: number, col: string) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(c, c, r * c, 0, 7);
      g.fill();
    };
    disc(1, "#24406e");
    disc(0.96, "#efe0b8");
    disc(0.92, "#2f6f9e");
    // 물결 두 줄
    for (const [r, col] of [[0.84, "#cfe8f0"], [0.76, "#7fb9cc"]] as [number, string][]) {
      g.strokeStyle = col;
      g.lineWidth = W * 0.014;
      g.beginPath();
      for (let i = 0; i <= 360; i++) {
        const a = (i / 360) * Math.PI * 2;
        const q = (r + Math.sin(a * 28) * 0.02) * c;
        g[i ? "lineTo" : "moveTo"](c + Math.cos(a) * q, c + Math.sin(a) * q);
      }
      g.stroke();
    }
    disc(0.67, "#efe0b8");
    disc(0.63, "#24406e");
    // 나침반 별
    for (const [n, off, R1, col, col2] of [[4, Math.PI / 4, 0.42, "#7fb9cc", "#4f93ac"], [4, 0, 0.6, "#ffe9b0", "#e0b050"]] as [number, number, number, string, string][])
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2;
        for (const s of [-1, 1]) {
          g.fillStyle = s > 0 ? col : col2;
          g.beginPath();
          g.moveTo(c, c);
          g.lineTo(c + Math.cos(a) * R1 * c, c + Math.sin(a) * R1 * c);
          g.lineTo(c + Math.cos(a + (s * Math.PI) / 4) * 0.13 * c, c + Math.sin(a + (s * Math.PI) / 4) * 0.13 * c);
          g.fill();
        }
      }
    disc(0.07, "#d8483c");
  }, { fringe: "#d9bd86", round: true });
  mat3.traverse((o) => (o.userData.noPick = true));
  scene.add(mat3);

  /* ── 둥근 벽 (남쪽 문 자리는 비운다) ── */
  const doorGap = 2 * Math.asin(GAP_HALF / R);
  const stone = () => bricks({ tones: ["#d3dddf", "#c2d0d5", "#dfe0da", "#b4c5cc"], gap: "#8399a3", brick: [0.42, 0.2], rough: 0.35, joint: 0.014, roughness: 0.8, seed: 7 });
  const wallMat = stone();
  wallMat.side = THREE.BackSide;
  const wallGeo = new THREE.CylinderGeometry(R, R, H, 72, 1, true, doorGap / 2, Math.PI * 2 - doorGap);
  const wuv = wallGeo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wuv.getX(i) * R * (Math.PI * 2 - doorGap), wuv.getY(i) * H);
  wallGeo.userData.worldUv = true;
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = H / 2;
  wall.receiveShadow = true;
  scene.add(wall);
  const wrap = (profile: P2[], material: THREE.Material, whole = false) => {
    const g = whole ? 0 : doorGap;
    const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([d, y]) => new THREE.Vector2(R - d, y)), 72, g / 2, Math.PI * 2 - g), material);
    m.receiveShadow = true;
    scene.add(m);
  };
  wrap([[0.045, 0], [0.045, 0.13], [0.03, 0.155], [0.014, 0.17], [0.014, 0.78], [0.03, 0.795], [0.055, 0.815], [0.055, 0.84], [0.03, 0.85], [0, 0.855]], mat("#3a828c", { surface: "wood", bump: 0.6, roughness: 0.5, side: THREE.DoubleSide }));
  const raised = new Kit();
  const cells = 30;
  const span = Math.PI * 2 - doorGap - 0.06;
  for (let i = 0; i < cells; i++) {
    const a = doorGap / 2 + 0.03 + ((i + 0.5) / cells) * span;
    raised.box(0.52, 0.44, 0.022, 0, 0, 0);
    raised.last(place(Math.sin(a) * (R - 0.02), 0.475, Math.cos(a) * (R - 0.02), [0, a + Math.PI, 0]));
    const b = a + span / cells / 2;
    raised.box(0.075, 0.62, 0.03, 0, 0, 0);
    raised.last(place(Math.sin(b) * (R - 0.02), 0.475, Math.cos(b) * (R - 0.02), [0, b + Math.PI, 0]));
  }
  scene.add(raised.mesh(mat("#4793a0", { surface: "wood", bump: 0.6, roughness: 0.45 })));
  // 허리판 위를 도는 굵은 밧줄
  const ropeMat = mat("#dcc08a", { surface: "rope", roughness: 1 });
  const ropeRing = new THREE.Mesh(pipe(Array.from({ length: 61 }, (_, i) => {
    const a = doorGap / 2 + (i / 60) * (Math.PI * 2 - doorGap);
    return [Math.sin(a) * (R - 0.035), 0.885, Math.cos(a) * (R - 0.035)] as V3;
  }), 0.026, 180, 10), ropeMat);
  scene.add(ropeRing);
  wrap([[0, H - 0.15], [0.02, H - 0.15], [0.026, H - 0.12], [0.05, H - 0.09], [0.085, H - 0.05], [0.1, H - 0.02], [0.1, H]], mat("#8a5c36", { surface: "wood", roughness: 0.55, side: THREE.DoubleSide }), true);

  /* ── 천장: 판자와 부챗살 들보, 등불이 오르내리는 구멍 ── */
  const top = new THREE.Shape();
  top.absarc(0, 0, R, 0, Math.PI * 2, false);
  const cut = new THREE.Path();
  cut.absarc(HOLE.x, HOLE.z, HOLE.r, 0, Math.PI * 2, true);
  top.holes.push(cut);
  const ceiling = new THREE.Mesh(new THREE.ShapeGeometry(top, 64), planks({ tones: ["#a97e56", "#9a7049", "#b58a60"], width: 0.2, roughness: 0.6 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  scene.add(ceiling);
  const beams = new Kit();
  for (let i = 0; i < 8; i++) {
    const a = ((39 + i * 45) * Math.PI) / 180;
    beams.box(R - 0.3, 0.13, 0.12, 0, 0, 0);
    beams.last(place((Math.cos(a) * R) / 2, H - 0.065, (Math.sin(a) * R) / 2, [0, -a, 0]));
  }
  beams.add(new THREE.CylinderGeometry(0.3, 0.24, 0.17, 32), place(0, H - 0.085, 0));
  const beamMesh = beams.mesh(mat("#7d5534", { surface: "wood", roughness: 0.55 }));
  beamMesh.castShadow = false;
  scene.add(beamMesh);
  // 구멍 테와 위층으로 이어지는 통
  const hole = new THREE.Group();
  hole.position.set(HOLE.x, H, HOLE.z);
  const holeRing = turned([[0.385, 0.03], [0.385, -0.03], [0.4, -0.045], [0.46, -0.045], [0.475, -0.03], [0.475, 0]], brass, 56);
  holeRing.castShadow = false;
  const shaftMat = mat("#46587c", { side: THREE.BackSide, surface: "stone", roughness: 0.9 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.5, 40, 1, true), shaftMat);
  shaft.position.y = 0.75;
  const skyLid = new THREE.Mesh(new THREE.CircleGeometry(0.4, 40), glowMat("#16294f"));
  skyLid.rotation.x = Math.PI / 2;
  skyLid.position.y = 1.5;
  hole.add(holeRing, shaft, skyLid, rivets(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * 6.283) * 0.43, -0.046, Math.sin((i / 12) * 6.283) * 0.43] as V3), 0.012, brass));
  scene.add(hole);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) scene.add((walls[name] = wallGroup(name, R)));
  const { north, east, south, west } = walls;

  /* ═════════════ 북쪽: 탁자와 장난감 등대 ═════════════ */
  const TABLE = 0.62;
  const desk = new THREE.Group();
  const deskKit = new Kit();
  deskKit.box(2.2, 0.05, 0.8, 0, TABLE - 0.025, 0).box(2.0, 0.11, 0.62, 0, TABLE - 0.105, 0);
  desk.add(deskKit.mesh(oak));
  for (const x of [-0.98, 0.98]) for (const z of [-0.3, 0.3]) desk.add(turnedLeg(TABLE - 0.05, 0.05, oak).translateX(x).translateZ(z));
  const cloth = box(1.25, 0.012, 0.814, mat("#b9d3e2", { surface: "cloth", roughness: 0.95 }), 0, TABLE + 0.003, 0, 0.004);
  const hem = box(1.25, 0.2, 0.008, mat("#b9d3e2", { surface: "cloth", roughness: 0.95 }), 0, TABLE - 0.095, 0.406, 0.003);
  const hemLine = box(1.25, 0.022, 0.004, mat("#3a7cae", { surface: "cloth", roughness: 0.95 }), 0, TABLE - 0.165, 0.411, 0.001);
  desk.add(cloth, hem, hemLine);
  desk.position.set(0, 0, 0.86);
  north.add(desk);

  /* 장난감 등대 (키 0.62 로 만들고 1.9배로 키운다) */
  const toy = hotspot(new THREE.Group(), "model");
  toy.position.set(0, TABLE + 0.009, 0.9);
  toy.scale.setScalar(1.9);
  north.add(toy);
  // 받침 상자 (앞이 뚫린 틀)와 서랍
  const [BW, BH, BD] = [0.37, 0.18, 0.3];
  const chestBox = new Kit();
  chestBox.box(BW, 0.016, BD, 0, 0.008, 0).box(BW, 0.016, BD, 0, BH - 0.008, 0).box(0.016, BH, BD, -BW / 2 + 0.008, BH / 2, 0).box(0.016, BH, BD, BW / 2 - 0.008, BH / 2, 0).box(BW, BH, 0.014, 0, BH / 2, -BD / 2 + 0.007);
  chestBox.box(BW + 0.02, 0.012, BD + 0.02, 0, 0.004, 0).box(BW + 0.02, 0.012, BD + 0.02, 0, BH, 0);
  toy.add(chestBox.mesh(blue));
  const drawer = new THREE.Group();
  const dk = new Kit();
  dk.box(BW - 0.04, 0.012, BD - 0.03, 0, 0.024, -0.005).box(0.01, 0.1, BD - 0.03, -BW / 2 + 0.024, 0.07, -0.005).box(0.01, 0.1, BD - 0.03, BW / 2 - 0.024, 0.07, -0.005).box(BW - 0.036, BH - 0.036, 0.018, 0, BH / 2, BD / 2 - 0.006);
  drawer.add(dk.mesh(blueDeep), box(BW - 0.06, 0.006, BD - 0.05, mat("#a83c4c", { surface: "velvet", roughness: 1 }), 0, 0.033, -0.008, 0.002));
  const plate = box(BW - 0.054, 0.128, 0.01, brass, 0, BH / 2, BD / 2 + 0.006, 0.004);
  const wheelCanvas = document.createElement("canvas");
  wheelCanvas.width = 1024;
  wheelCanvas.height = 400;
  const wheelTex = new THREE.CanvasTexture(wheelCanvas);
  wheelTex.colorSpace = THREE.SRGBColorSpace;
  let wheelKey = "";
  /** 서랍 앞면의 글자 바퀴 네 칸과 위아래 화살표를 다시 그린다 */
  const drawWheels = (chars: string[]) => {
    if (wheelKey === chars.join()) return;
    wheelKey = chars.join();
    const g = wheelCanvas.getContext("2d")!;
    g.fillStyle = "#d9ae58";
    g.fillRect(0, 0, 1024, 400);
    g.textAlign = "center";
    g.textBaseline = "middle";
    chars.forEach((c, i) => {
      const x = 32 + i * 244;
      g.fillStyle = "#3a2408";
      g.fillRect(x - 6, 92, 240, 216);
      const f = g.createLinearGradient(0, 98, 0, 302);
      for (const [t, k] of [[0, "#b9a578"], [0.25, "#fffaf0"], [0.75, "#fffaf0"], [1, "#b9a578"]] as [number, string][]) f.addColorStop(t, k);
      g.fillStyle = f;
      g.fillRect(x, 98, 228, 204);
      g.fillStyle = "#2a1c0c";
      g.font = "800 158px sans-serif";
      g.fillText(c, x + 114, 210);
      g.fillStyle = "#5a3a10";
      for (const [y, d] of [[74, -1], [326, 1]]) {
        g.beginPath();
        g.moveTo(x + 114, y + d * 48);
        g.lineTo(x + 164, y);
        g.lineTo(x + 64, y);
        g.fill();
      }
    });
    wheelTex.needsUpdate = true;
  };
  const wheelFace = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.066, 0.118), mat("#ffffff", { map: wheelTex, roughness: 0.45 }));
  wheelFace.position.set(0, BH / 2, BD / 2 + 0.0122);
  drawer.add(plate, wheelFace);
  // 서랍 속: 쇠 손잡이 → 쪽지
  const crankGeo = () => {
    const g = new THREE.Group();
    const k = new Kit();
    k.add(rod([0, 0, 0], [0, 0, 0.11], 0.011, 0.011, 14)).add(new THREE.SphereGeometry(0.016, 14, 10), place(0, 0, 0.11)).add(rod([0, 0, 0.11], [0, -0.13, 0.11], 0.011, 0.011, 14)).add(new THREE.SphereGeometry(0.014, 14, 10), place(0, -0.13, 0.11)).add(rod([0, -0.13, 0.11], [0, -0.13, 0.135], 0.008, 0.008, 12)).box(0.024, 0.024, 0.024, 0, 0, 0.004);
    const grip = turned([[0, 0], [0.014, 0], [0.018, 0.012], [0.019, 0.04], [0.016, 0.062], [0.01, 0.07], [0, 0.071]], mat("#d8483c", { surface: "wood", roughness: 0.4 }), 20);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, -0.13, 0.125);
    g.add(k.mesh(steel), grip);
    return g;
  };
  const crankItem = crankGeo();
  crankItem.scale.setScalar(0.9);
  crankItem.rotation.set(-Math.PI / 2, 0, 1.35);
  crankItem.position.set(-0.05, 0.05, 0.03);
  const note = sheet(`<rect width="240" height="150" fill="#fff6dc"/><rect x="4" y="4" width="232" height="142" fill="none" stroke="#c9b48a" stroke-width="3"/><text x="120" y="64" font-size="33" font-weight="800" fill="#2c3f78" text-anchor="middle">진짜 등대처럼.</text><text x="120" y="112" font-size="33" font-weight="800" fill="#2c3f78" text-anchor="middle">우표를 봐!</text>`, 0.24, 0.15, [240, 150]);
  note.rotation.set(-0.4, 0, 0);
  note.position.set(0, 0.145, 0.0);
  drawer.add(crankItem, note);
  toy.add(drawer);

  // 섬 바위
  const rockGeo = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const rp = rockGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const [x, y, z] = [rp.getX(i), rp.getY(i), rp.getZ(i)];
    const q = 1 + Math.sin(x * 7 + z * 3) * 0.05 + Math.sin(z * 9 - x * 4) * 0.05;
    rp.setXYZ(i, x * 0.158 * q, Math.min(0.034, y * 0.05 * q), z * 0.135 * q);
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, mat("#8f8778", { surface: "stone", roughness: 0.9 }));
  rock.position.y = BH + 0.005;
  rock.receiveShadow = true;
  toy.add(rock);

  // 색 고리 다섯 개. 위에서부터 지붕·불빛·몸통·띠·몸통
  const FOOT = BH + 0.036;
  const BODY = 0.074; // 몸통 고리 하나의 높이
  const bodyR = (y: number) => 0.088 - (y / (BODY * 3)) * 0.026;
  const ringMats = [0, 1, 2, 3, 4].map((i) => (i === 1 ? new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.62, roughness: 0.15, metalness: 0.1, emissive: "#ffffff", emissiveIntensity: 0.12 }) : mat("#ffffff", { surface: "wood", roughness: 0.35 })));
  const rings: THREE.Group[] = [];
  const windowBlue = mat("#2c5686", { roughness: 0.3 });
  for (let i = 2; i < 5; i++) {
    const y0 = (4 - i) * BODY;
    const [a, b] = [bodyR(y0), bodyR(y0 + BODY)];
    const g = new THREE.Group();
    g.position.y = FOOT + y0;
    g.add(turned([[a - 0.012, 0.001], [a - 0.002, 0.001], [a, 0.004], [b + 0.001, BODY - 0.004], [b - 0.002, BODY - 0.001], [b - 0.014, BODY - 0.001]], ringMats[i], 48));
    // 고리마다 창(맨 아래는 문)이 다섯 쪽에 있어서 어느 색이든 앞에 하나가 온다
    const trim = new Kit();
    const pane = new Kit();
    const door = i === 4;
    for (let k = 0; k < 5; k++) {
      const t = (k / 5) * Math.PI * 2;
      const m = (a + b) / 2;
      const [w, h, y] = door ? [0.028, 0.048, 0.026] : [0.02, 0.032, BODY / 2];
      const s = new THREE.Shape();
      s.moveTo(-w / 2, -h / 2);
      s.lineTo(w / 2, -h / 2);
      s.lineTo(w / 2, h / 2 - w / 2);
      s.absarc(0, h / 2 - w / 2, w / 2, 0, Math.PI, false);
      s.closePath();
      const at = place(Math.sin(t) * (m - 0.004), y, Math.cos(t) * (m - 0.004), [-0.11, t, 0]);
      at.multiply(new THREE.Matrix4().makeScale(1.32, 1.22, 1));
      trim.add(new THREE.ExtrudeGeometry(s, { depth: 0.0065, bevelEnabled: false }), at);
      pane.add(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }), place(Math.sin(t) * (m - 0.004), y, Math.cos(t) * (m - 0.004), [-0.11, t, 0]));
    }
    g.add(trim.mesh(brass), pane.mesh(windowBlue));
    rings[i] = g;
    toy.add(g);
  }
  const DECK = FOOT + BODY * 3;
  const lampRing = new THREE.Group();
  lampRing.position.y = DECK;
  const lampGlass = turned([[0.044, 0.012], [0.044, 0.07]], ringMats[1], 40);
  lampGlass.castShadow = false;
  const gallery = new Kit();
  gallery.add(new THREE.CylinderGeometry(0.078, 0.066, 0.012, 48), place(0, 0.006, 0)).add(new THREE.CylinderGeometry(0.047, 0.047, 0.005, 40), place(0, 0.014, 0)).add(new THREE.TorusGeometry(0.044, 0.003, 8, 40), place(0, 0.07, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.073, 0.0024, 8, 48), place(0, 0.036, 0, [Math.PI / 2, 0, 0]));
  for (let k = 0; k < 10; k++) {
    const t = (k / 10) * Math.PI * 2;
    gallery.add(rod([Math.sin(t) * 0.073, 0.01, Math.cos(t) * 0.073], [Math.sin(t) * 0.073, 0.037, Math.cos(t) * 0.073], 0.0018, 0.0018, 6));
    if (k % 2) gallery.add(rod([Math.sin(t) * 0.045, 0.012, Math.cos(t) * 0.045], [Math.sin(t) * 0.045, 0.071, Math.cos(t) * 0.045], 0.0026, 0.0026, 6));
  }
  lampRing.add(lampGlass, gallery.mesh(brass));
  rings[1] = lampRing;
  toy.add(lampRing);
  const toyGlow = halo("#ffd76a", 0.34, 0.6);
  toyGlow.position.y = DECK + 0.045;
  toy.add(toyGlow);
  // 안에서 손잡고 선 두 인형
  const dolls = new Kit();
  for (const s of [-1, 1]) {
    dolls.add(new THREE.ConeGeometry(0.0115, 0.03, 14), place(s * 0.0155, 0.031, 0), s < 0 ? "#8a5cba" : "#33508e");
    dolls.add(new THREE.SphereGeometry(0.0085, 14, 10), place(s * 0.0155, 0.051, 0), "#f6d3b0");
    dolls.add(new THREE.SphereGeometry(0.009, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), place(s * 0.0155, 0.0525, -0.0008), s < 0 ? "#3f9e62" : "#5a3a20");
  }
  dolls.add(rod([-0.009, 0.036, 0.004], [0.009, 0.036, 0.004], 0.0022, 0.0022, 8), null, "#f1c9a4");
  const dollMesh = dolls.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.6, surface: "paint" }));
  dollMesh.scale.setScalar(1.05);
  dollMesh.position.y = DECK;
  toy.add(dollMesh);
  // 지붕: 오른쪽 테두리를 축으로 젖혀진다
  const ROOF = DECK + 0.072;
  const roof = new THREE.Group();
  roof.position.set(0.06, ROOF, 0);
  const roofSpin = new THREE.Group();
  roofSpin.position.x = -0.06;
  roofSpin.add(turned([[0.045, 0.002], [0.063, 0.002], [0.064, 0.008], [0.056, 0.026], [0.038, 0.048], [0.016, 0.064], [0.006, 0.07]], ringMats[0], 48));
  const roofGold = new Kit();
  roofGold.add(new THREE.TorusGeometry(0.063, 0.0032, 8, 48), place(0, 0.004, 0, [Math.PI / 2, 0, 0])).add(new THREE.SphereGeometry(0.0095, 16, 12), place(0, 0.082, 0)).add(rod([0, 0.066, 0], [0, 0.076, 0], 0.004, 0.003, 10));
  for (let k = 0; k < 10; k++) {
    const t = (k / 10) * Math.PI * 2;
    const at = (r: number, y: number): V3 => [Math.sin(t) * r, y, Math.cos(t) * r];
    roofGold.add(pipe([at(0.064, 0.008), at(0.0565, 0.0265), at(0.0385, 0.0485), at(0.0165, 0.0645)], 0.0011, 12, 5));
  }
  roofSpin.add(roofGold.mesh(brass));
  roof.add(roofSpin);
  rings[0] = roofSpin;
  toy.add(roof);
  // 지붕 밑에서 나오는 성냥갑
  const matchbox = new THREE.Group();
  const matchFront = label("성냥", 0.05, 0.027, { bg: "#ffd66a", ink: "#8a1f16", size: 0.74 });
  matchFront.position.set(0, 0.014, 0.0145);
  const sticks = new Kit();
  for (let k = 0; k < 5; k++) sticks.add(rod([-0.018 + k * 0.009, 0.02, 0], [-0.018 + k * 0.009, 0.038, 0], 0.0016, 0.0016, 6), null, "#dcb070").add(new THREE.SphereGeometry(0.0032, 8, 6), place(-0.018 + k * 0.009, 0.0395, 0), "#d0342a");
  matchbox.add(box(0.052, 0.029, 0.028, mat("#e8a52e", { surface: "paper", roughness: 0.8 }), 0, 0.0145, 0, 0.002), matchFront, sticks.mesh(mat("#ffffff", { vertexColors: true, surface: "paint" })));
  matchbox.position.set(-0.004, ROOF, 0);
  toy.add(matchbox);

  // 겉껍질: 나무 등대 두 짝. 뒤쪽 경첩으로 양옆으로 열린다
  const outer: P2[] = [[0.106, 0], [0.108, 0.006], [0.082, BODY * 3 - 0.006], [0.094, BODY * 3], [0.094, BODY * 3 + 0.018], [0.09, BODY * 3 + 0.022], [0.062, BODY * 3 + 0.024], [0.06, 0.29], [0.078, 0.292], [0.079, 0.299], [0.069, 0.322], [0.048, 0.347], [0.02, 0.366], [0.002, 0.372]];
  const inner: P2[] = [[0.002, 0.36], [0.044, 0.336], [0.068, 0.3], [0.053, 0.288], [0.054, BODY * 3 + 0.026], [0.084, BODY * 3 + 0.014], [0.084, BODY * 3 + 0.002], [0.074, BODY * 3 - 0.008], [0.098, 0]];
  const shells: THREE.Group[] = [];
  const paintBlue = mat("#2c4f8c", { roughness: 0.5 });
  const velvet = mat("#33539c", { surface: "velvet", roughness: 1, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const hingeAt = new THREE.Group();
    hingeAt.position.set(0, FOOT, -0.1);
    const half = new THREE.Group();
    half.position.z = 0.1;
    const from = s > 0 ? 0.004 : Math.PI + 0.004;
    const lathe = (p: P2[]) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 28, from, Math.PI - 0.008);
    half.add(new Kit().add(lathe(outer)).mesh(pine));
    const lining = new THREE.Mesh(lathe(inner), velvet);
    half.add(lining);
    // 갈라진 단면
    const edge = new THREE.Shape([...outer, ...inner].map(([r, y]) => new THREE.Vector2(r, y)));
    const rim = new Kit();
    rim.add(new THREE.ShapeGeometry(edge), place(s * 0.0004, 0, 0, [0, -Math.PI / 2, 0]));
    rim.add(new THREE.ShapeGeometry(edge), place(s * 0.0004, 0, 0, [0, Math.PI / 2, 0]));
    const rimMat = mat("#c8955c", { surface: "wood", roughness: 0.55, side: THREE.DoubleSide });
    half.add(rim.mesh(rimMat));
    // 바깥 꾸밈: 창·별·물결, 금 경첩
    const art = new Kit();
    const gold = new Kit();
    const surf = (y: number) => 0.108 - ((y - 0.006) / (BODY * 3 - 0.012)) * 0.026;
    const stick = (geo: THREE.BufferGeometry, t: number, y: number, r: number, lean: number, kit = art) => kit.add(geo, place(Math.sin(t) * r, y, Math.cos(t) * r, [lean, t, 0]));
    for (const t of [0.55, 1.25]) {
      stick(starGeo(0.012, 0.002), s * t, 0.165, surf(0.165) - 0.0005, -0.12);
      stick(starGeo(0.008, 0.002), s * (t - 0.28), 0.085, surf(0.085) - 0.0005, -0.12);
    }
    for (const t of [0.27, 0.8, 1.33, 1.86, 2.4]) stick(new THREE.BoxGeometry(0.022, 0.034, 0.003), s * t, BODY * 3 + 0.046, 0.0605, 0);
    stick(new THREE.BoxGeometry(0.02, 0.05, 0.003), s * 0.1, 0.03, surf(0.03), -0.12);
    const wavy = (y: number) => pipe(Array.from({ length: 25 }, (_, k) => {
      const t = s * (0.3 + (k / 24) * 2.6);
      const yy = y + Math.sin(k * 1.57) * 0.004;
      return [Math.sin(t) * surf(yy), yy, Math.cos(t) * surf(yy)] as V3;
    }), 0.0022, 90, 6);
    art.add(wavy(0.016)).add(wavy(0.029));
    for (let k = 0; k < 6; k++) {
      const t = s * (0.12 + k * 0.56);
      gold.add(rod([Math.sin(t) * 0.091, BODY * 3 + 0.02, Math.cos(t) * 0.091], [Math.sin(t) * 0.091, BODY * 3 + 0.045, Math.cos(t) * 0.091], 0.0018, 0.0018, 6));
    }
    gold.add(pipe(Array.from({ length: 13 }, (_, k) => [Math.sin(s * (0.03 + (k / 12) * 3.05)) * 0.091, BODY * 3 + 0.046, Math.cos(s * (0.03 + (k / 12) * 3.05)) * 0.091] as V3), 0.0025, 40, 6));
    for (const y of [0.06, 0.18]) gold.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 10), place(s * 0.007, y, -surf(y) - 0.002));
    half.add(art.mesh(paintBlue), gold.mesh(brass));
    // 안쪽 그림: 왼쪽 해, 오른쪽 달
    const charm = new Kit();
    if (s < 0) {
      charm.add(new THREE.SphereGeometry(0.016, 20, 12), place(0, 0, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.35)));
      for (let k = 0; k < 8; k++) charm.box(0.004, 0.011, 0.003, Math.sin((k / 8) * 6.283) * 0.025, Math.cos((k / 8) * 6.283) * 0.025, 0, undefined, [0, 0, -(k / 8) * 6.283]);
    } else {
      const m = new THREE.Shape();
      m.absarc(0, 0, 0.02, 0.9, Math.PI * 2 - 0.9, false);
      m.quadraticCurveTo(-0.008, 0, Math.cos(0.9) * 0.02, Math.sin(0.9) * 0.02);
      charm.add(new THREE.ExtrudeGeometry(m, { depth: 0.003, bevelEnabled: false })).add(starGeo(0.008, 0.003), place(0.014, 0.004, 0));
    }
    const charmMesh = charm.mesh(mat("#ffd86a", { metalness: 0.3, roughness: 0.35, surface: "paint" }));
    charmMesh.position.set(s * 0.078, 0.13, 0);
    charmMesh.rotation.y = -s * (Math.PI / 2);
    half.add(charmMesh);
    if (s < 0) {
      // 별 걸쇠 (왼쪽 짝에 붙어 있다)
      const latch = turned([[0, 0], [0.026, 0], [0.027, 0.005], [0.023, 0.009], [0.021, 0.007], [0, 0.007]], brass, 32);
      latch.rotation.x = Math.PI / 2 - 0.12;
      latch.position.set(0, 0.125, surf(0.125) - 0.003);
      const star = new THREE.Mesh(starGeo(0.0155, 0.003), paintBlue);
      star.rotation.x = -0.12;
      star.position.set(0, 0.126, surf(0.125) + 0.0035);
      half.add(latch, star);
    }
    hingeAt.add(half);
    toy.add(hingeAt);
    shells.push(hingeAt);
  }
  toy.add(hitBox(0.44, 0.62, 0.32, 0, 0.31, 0));

  /* 편지꽂이 */
  const stand = hotspot(new THREE.Group(), "letterstand");
  const wave = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    for (let i = 1; i <= 24; i++) s.lineTo(w / 2 - (w * i) / 24, h + Math.sin((i / 24) * Math.PI * 4) * 0.012);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 });
  };
  const standKit = new Kit();
  standKit.box(0.36, 0.022, 0.15, 0, 0.011, 0).add(wave(0.34, 0.1), place(0, 0.02, 0.045)).add(wave(0.34, 0.15), place(0, 0.02, -0.055));
  stand.add(standKit.mesh(darkOak));
  const heart = new THREE.Mesh(starGeo(0.026, 0.004), brass);
  heart.position.set(0, 0.07, 0.059);
  const letter = sheet(`<rect width="180" height="120" fill="#fff4da"/><rect x="2" y="2" width="176" height="116" fill="none" stroke="#a98a55" stroke-width="3"/><path d="M3 3L62 60L3 117" fill="none" stroke="#c9a96a" stroke-width="3"/>${stampArt(116, 10, 54, RING_ANSWER)}<path d="M66 92H108M66 104H100" stroke="#2c3f78" stroke-width="4"/>`, 0.3, 0.2, [180, 120], 512, { side: THREE.DoubleSide });
  letter.position.set(0, 0.165, 0.005);
  letter.rotation.set(-0.06, 0, 0.05);
  stand.add(heart, letter, hitBox(0.38, 0.3, 0.2, 0, 0.15, 0));
  stand.position.set(-0.82, TABLE, 0.92);
  stand.rotation.y = 0.22;
  north.add(stand);

  /* 조개 등 */
  const shellLamp = hotspot(new THREE.Group(), "shellLamp");
  const fan = new THREE.SphereGeometry(1, 60, 24, 0, Math.PI);
  const fp = fan.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const [x, y, z] = [fp.getX(i), fp.getY(i), fp.getZ(i)];
    const a = Math.atan2(x, y + 1.02);
    const q = 1 + Math.cos(a * 26) * 0.045;
    fp.setXYZ(i, x * 0.15 * q, (y + 1) * 0.14 * q, z * 0.05 * (1 + Math.cos(a * 26) * 0.22));
  }
  fan.computeVertexNormals();
  const fanMesh = new THREE.Mesh(fan, new THREE.MeshStandardMaterial({ color: "#ffe2b0", emissive: "#ff9a3a", emissiveIntensity: 0.28, roughness: 0.6, side: THREE.DoubleSide }));
  fanMesh.position.y = 0.035;
  fanMesh.castShadow = true;
  const fanHalo = halo("#ffc46a", 0.75, 0.32);
  fanHalo.position.set(0, 0.17, 0.04);
  shellLamp.add(turned([[0, 0], [0.085, 0], [0.09, 0.012], [0.07, 0.022], [0.04, 0.03], [0.034, 0.05], [0, 0.052]], brass, 32), fanMesh, fanHalo, hitBox(0.32, 0.34, 0.16, 0, 0.17, 0));
  const shellLight = new THREE.PointLight("#ffc880", 0.6, 2.6, 1.6);
  shellLight.position.set(0, 0.25, 0.2);
  shellLamp.add(shellLight);
  shellLamp.position.set(0.82, TABLE, 0.88);
  shellLamp.rotation.y = -0.2;
  north.add(shellLamp);

  /* 조개 선반과 병 속 편지 */
  const shelf = new THREE.Group();
  const bracket = (x: number) => new THREE.TorusGeometry(0.11, 0.011, 8, 18, Math.PI / 2).applyMatrix4(place(x, -0.13, 0.02, [0, -Math.PI / 2, 0]));
  shelf.add(new Kit().box(0.92, 0.028, 0.2, 0, 0, 0.12).add(bracket(-0.32)).add(bracket(0.32)).box(0.03, 0.17, 0.014, -0.32, -0.09, 0.02).box(0.03, 0.17, 0.014, 0.32, -0.09, 0.02).mesh(blue));
  const shells2 = hotspot(new THREE.Group(), "shells");
  const scallop = (c: string, x: number, s: number) => {
    const m = new THREE.Mesh(fanMesh.geometry, mat(c, { roughness: 0.45, side: THREE.DoubleSide }));
    m.scale.setScalar(s);
    m.position.set(x, 0.012, 0.11);
    m.rotation.x = -0.12;
    return m;
  };
  shells2.add(scallop("#f4b09c", -0.36, 0.55));
  const conch = new Kit();
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    conch.add(new THREE.SphereGeometry(0.052 * (1 - t * 0.86), 18, 12), place(-0.05 + t * 0.12, 0.05 - t * 0.012, 0), new THREE.Color(i % 2 ? "#eebb90" : "#fbe3c6"));
  }
  conch.add(new THREE.SphereGeometry(0.04, 18, 12), place(-0.082, 0.036, 0.018), "#f7a994");
  const conchMesh = conch.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.4, surface: "marble" }));
  conchMesh.position.set(-0.17, 0.01, 0.12);
  const starfish = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.072), { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 }), mat("#f08a42", { surface: "clay", roughness: 0.8 }));
  starfish.position.set(0.0, 0.08, 0.05);
  starfish.rotation.x = -0.25;
  shells2.add(conchMesh, starfish, hitBox(0.56, 0.2, 0.2, -0.18, 0.1, 0.11));
  const bottle = hotspot(new THREE.Group(), "bottle");
  const glass = new THREE.MeshStandardMaterial({ color: "#9fdcd2", transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.15, side: THREE.DoubleSide });
  const bottleBody = turned([[0, 0], [0.045, 0], [0.05, 0.008], [0.05, 0.15], [0.042, 0.172], [0.018, 0.195], [0.016, 0.24], [0.021, 0.243], [0.021, 0.252]], glass, 28);
  bottleBody.castShadow = false;
  const scroll = new Kit();
  scroll.add(rod([0, 0.02, 0], [0, 0.155, 0], 0.022, 0.022, 18), null, "#fbeec8").add(rod([0, 0.08, 0], [0, 0.095, 0], 0.0228, 0.0228, 18), null, "#d8483c");
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.04, 16), mat("#c08a50", { surface: "clay", roughness: 1 }));
  cork.position.y = 0.262;
  bottle.add(bottleBody, scroll.mesh(mat("#ffffff", { vertexColors: true, surface: "paper" })), cork, hitBox(0.13, 0.3, 0.13, 0, 0.14, 0));
  bottle.rotation.z = -Math.PI / 2 + 0.04;
  bottle.position.set(0.14, 0.066, 0.12);
  shelf.add(shells2, bottle);
  onWall(shelf, -1.62, 1.42, 0.03);
  north.add(shelf);

  /* 그림 「등대가 지키는 바다」 */
  const painting = hotspot(new THREE.Group(), "painting");
  const seaArt = svgTexture(svg(paintingArt(), "0 0 200 150"), 1024, 768);
  painting.add(picture(0.86, 0.645, mat("#ffffff", { map: seaArt, roughness: 0.7 }), mat("#dcae58", { metalness: 0.6, roughness: 0.4 })));
  const caption = label("등대가 지키는 바다", 0.46, 0.07, { bg: "#e0b354" });
  caption.position.set(0, -0.455, 0.014);
  painting.add(caption, box(0.475, 0.082, 0.01, brass, 0, -0.455, 0.007));
  onWall(painting, 1.62, 1.66, 0.035);
  north.add(painting);

  /* ═════════════ 동쪽: 바다 창·망원경·등불·줄 감는 바퀴 ═════════════ */
  const sea = hotspot(new THREE.Group(), "sea");
  const seaTex = [false, true].map((on) => svgTexture(svg(seaView(0, 0, 400, 400, on), "0 0 400 400"), 1024, 1024));
  const seaMat = new THREE.MeshBasicMaterial({ map: seaTex[0], toneMapped: false });
  const seaDisc = new THREE.Mesh(new THREE.CircleGeometry(0.47, 56), seaMat);
  const portRing = turned([[0.62, 0], [0.618, 0.022], [0.605, 0.032], [0.53, 0.036], [0.518, 0.055], [0.505, 0.075], [0.485, 0.082], [0.468, 0.074], [0.458, 0.055], [0.455, -0.005]], brass, 80);
  portRing.rotation.x = Math.PI / 2;
  seaDisc.position.z = 0.004;
  const pane = new THREE.Mesh(new THREE.CircleGeometry(0.46, 48), new THREE.MeshStandardMaterial({ color: "#bfe0f0", transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0.2 }));
  pane.position.z = 0.04;
  sea.add(seaDisc, portRing, pane, rivets(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * 6.283) * 0.565, Math.sin((i / 12) * 6.283) * 0.565, 0.036] as V3), 0.017, brass));
  onWall(sea, -1.25, 1.66, 0.045);
  east.add(sea);

  const telescope = hotspot(new THREE.Group(), "telescope");
  const legs = new Kit();
  const fit = new Kit();
  const PIVOT = 1.12;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const at = (d: number, y: number): V3 => [Math.sin(a) * d, y, Math.cos(a) * d];
    legs.add(rod(at(0.03, PIVOT - 0.08), at(0.25, 0.46), 0.027, 0.022)).add(rod(at(0.23, 0.52), at(0.4, 0.03), 0.017, 0.014));
    fit.add(rod(at(0.215, 0.56), at(0.265, 0.43), 0.031)).add(rod(at(0.39, 0.06), at(0.412, 0), 0.019, 0.011)).add(rod([0, 0.48, 0], at(0.24, 0.48), 0.007));
  }
  fit.add(new THREE.SphereGeometry(0.03, 14, 10), place(0, 0.48, 0)).add(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 24), place(0, PIVOT - 0.1, 0));
  telescope.add(legs.mesh(oak), fit.mesh(brass));
  const tube = new THREE.Group();
  tube.position.y = PIVOT;
  tube.add(turned([[0.066, -0.28], [0.072, -0.27], [0.074, 0.34], [0.084, 0.36], [0.086, 0.6]], mat("#3a7cae", { metalness: 0.35, roughness: 0.35, surface: "paint" }), 36));
  tube.add(turned([[0.03, -0.55], [0.04, -0.55], [0.044, -0.54], [0.04, -0.5], [0.032, -0.49], [0.032, -0.42], [0.044, -0.41], [0.046, -0.3], [0.07, -0.29], [0.078, -0.28], [0.078, -0.23], [0.074, -0.225]], brass, 32));
  tube.add(turned([[0.074, -0.04], [0.082, -0.035], [0.082, 0.035], [0.074, 0.04]], brass, 32), turned([[0.076, 0.33], [0.09, 0.335], [0.09, 0.375], [0.085, 0.38]], brass, 32), turned([[0.086, 0.59], [0.1, 0.595], [0.11, 0.62], [0.112, 0.72], [0.106, 0.74], [0.098, 0.735], [0.096, 0.67]], brass, 36));
  const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(0.097, 32), new THREE.MeshStandardMaterial({ color: "#8fc4ee", metalness: 0.5, roughness: 0.05 }));
  lensDisc.rotation.x = -Math.PI / 2;
  lensDisc.position.y = 0.69;
  tube.add(lensDisc);
  tube.quaternion.setFromUnitVectors(v(0, 1, 0), v(-0.5, 0.42, -0.95).normalize());
  telescope.add(tube, hitBox(0.75, 1.5, 0.9, -0.05, 0.75, 0));
  telescope.position.set(-0.66, 0, 1.25);
  east.add(telescope);

  /* 천장 구멍에 매달린 큰 등불. 벽 기준 자리는 (HOLE.z, R − HOLE.x) */
  const lampBase = 1.84; // 매단 고리의 처음 높이
  const LIFT = 0.48; // 한 번 돌릴 때 올라가는 높이
  const lamp = hotspot(new THREE.Group(), "lamp");
  lamp.position.set(HOLE.z, lampBase, R - HOLE.x);
  const swing = new THREE.Group();
  swing.scale.setScalar(1.45);
  lamp.add(swing);
  swing.add(turned([[0.02, -0.03], [0.03, -0.035], [0.035, -0.06], [0.075, -0.075], [0.13, -0.095], [0.155, -0.12], [0.158, -0.135], [0.12, -0.14]], brass, 40));
  swing.add(turned([[0.12, -0.415], [0.155, -0.42], [0.158, -0.435], [0.145, -0.445], [0.14, -0.49], [0.115, -0.53], [0.06, -0.55], [0.02, -0.556], [0, -0.557]].reverse() as P2[], brass, 40));
  const lampGlassMat = new THREE.MeshStandardMaterial({ color: "#a9d6ea", transparent: true, opacity: 0.5, roughness: 0.06, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false });
  const lampGlass2 = turned([[0.128, -0.42], [0.142, -0.39], [0.146, -0.36], [0.14, -0.35], [0.149, -0.33], [0.143, -0.32], [0.15, -0.28], [0.143, -0.24], [0.149, -0.23], [0.14, -0.21], [0.146, -0.2], [0.14, -0.165], [0.128, -0.14]], lampGlassMat, 44);
  lampGlass2.castShadow = false;
  const cage = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    cage.add(pipe([at(0.14, -0.135), at(0.158, -0.21), at(0.16, -0.28), at(0.158, -0.35), at(0.14, -0.425)], 0.0055, 20, 8));
  }
  cage.add(new THREE.TorusGeometry(0.03, 0.007, 8, 24), place(0, 0, 0)).add(new THREE.CylinderGeometry(0.05, 0.065, 0.045, 24), place(0, -0.395, 0)).add(new THREE.CylinderGeometry(0.02, 0.026, 0.03, 18), place(0, -0.36, 0));
  swing.add(lampGlass2, cage.mesh(brass));
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.028, 10), cream);
  wick.position.y = -0.335;
  const fire = makeFlame(2.7, "#ffc04a", "#ffc14e");
  fire.position.y = -0.33;
  const lampHalo = halo("#ffdc7a", 1.7, 0.75);
  lampHalo.position.y = -0.27;
  const lampLight = new THREE.PointLight("#ffd884", 0, 5, 1.4);
  lampLight.position.y = -0.27;
  // 기름 눈금: 비어 있으면 빨강, 차면 노랑
  const gaugeTex = [false, true].map((full) => svgTexture(svg(`<rect width="120" height="56" rx="6" fill="#fffaf0"/><rect x="5" y="5" width="${full ? 110 : 14}" height="46" rx="4" fill="${full ? "#f0a82e" : "#d8483c"}"/><text x="62" y="42" font-size="38" font-weight="800" fill="#2a1a0c" text-anchor="middle">기름</text>`, "0 0 120 56"), 240, 112));
  const gaugeMat = mat("#ffffff", { map: gaugeTex[0], roughness: 0.5 });
  const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.054), gaugeMat);
  // 등불은 방 가운데를 비스듬히 본다
  const face = new THREE.Group();
  face.rotation.y = Math.atan2(-HOLE.z, HOLE.x);
  gauge.position.set(0, -0.468, 0.147);
  gauge.rotation.x = 0.06;
  face.add(gauge, box(0.125, 0.064, 0.012, darkIron, 0, -0.468, 0.139, 0.003));
  swing.add(wick, fire, lampHalo, lampLight, face, hitBox(0.36, 0.6, 0.36, 0, -0.28, 0));
  const lampChain = makeChain(0.95, steel, 0.0125);
  lampChain.position.y = 0.97;
  swing.add(lampChain);
  east.add(lamp);
  // 등불이 꼭대기로 올라가면 구멍에서 쏟아지는 빛
  const beamMat = new THREE.MeshBasicMaterial({ color: "#ffe9a0", transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.62, H, 40, 1, true), beamMat);
  beam.position.set(HOLE.x, H / 2, HOLE.z);
  beam.userData.noPick = true;
  const pool = halo("#ffe9a0", 1.5, 0.4);
  pool.position.set(HOLE.x, H - 0.02, HOLE.z);
  scene.add(beam, pool);
  const lampHit = hotspot(new THREE.Group(), "lamp"); // 올라간 뒤에는 구멍을 누른다
  lampHit.add(hitBox(0.9, 0.14, 0.9, HOLE.x, H + 0.05, HOLE.z));
  scene.add(lampHit);

  /* 줄 감는 바퀴: 벽의 나무판, 쇠줄 감는 통, 톱니바퀴 */
  const winch = hotspot(new THREE.Group(), "winch");
  winch.add(box(0.46, 0.62, 0.045, oak, 0, 0, 0.022), rivets([[-0.19, -0.27, 0.046], [0.19, -0.27, 0.046], [-0.19, 0.27, 0.046], [0.19, 0.27, 0.046]], 0.018, steel));
  const drum = new Kit();
  for (const x of [-0.16, 0.16]) drum.box(0.03, 0.27, 0.16, x, 0, 0.11);
  winch.add(drum.mesh(iron));
  const coil = new Kit();
  coil.add(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 28), place(0, 0, 0.13, [0, 0, Math.PI / 2]));
  for (let i = 0; i < 11; i++) coil.add(new THREE.TorusGeometry(0.083, 0.011, 8, 28), place(-0.125 + i * 0.025, 0, 0.13, [0, Math.PI / 2, 0]));
  winch.add(coil.mesh(steel));
  const gear = new THREE.Group();
  gear.position.z = 0.235;
  const gearShape = new THREE.Shape();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = i % 4 < 2 ? 0.125 : 0.102;
    gearShape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  gearShape.closePath();
  const sq = new THREE.Path([[-0.02, -0.02], [-0.02, 0.02], [0.02, 0.02], [0.02, -0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  gearShape.holes.push(sq);
  const gearKit = new Kit();
  gearKit.add(new THREE.ExtrudeGeometry(gearShape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }));
  gearKit.add(new THREE.TorusGeometry(0.055, 0.009, 8, 32), place(0, 0, 0.026));
  gear.add(gearKit.mesh(brass), box(0.05, 0.05, 0.01, mat("#171210"), 0, 0, 0.002, 0.001));
  const crankOn = crankGeo();
  crankOn.scale.setScalar(1.35);
  crankOn.position.z = 0.012;
  gear.add(crankOn);
  winch.add(gear, hitBox(0.5, 0.66, 0.42, 0, 0, 0.2));
  onWall(winch, 1.86, 1.4, 0.0);
  east.add(winch);
  // 천장 도르래를 지나 줄 감는 바퀴로 내려오는 쇠줄
  const pulleyAt = v(0, 0, 0);
  winch.updateMatrix();
  pulleyAt.set(0, 0, 0.2).applyMatrix4(winch.matrix);
  const down = makeChain(H - 1.4 - 0.2, steel, 0.0125);
  down.position.set(pulleyAt.x, H - 0.13, pulleyAt.z);
  const pulley = new Kit();
  pulley.add(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 28), place(0, 0, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.085, 0.012, 8, 28), place(0, 0, 0.015)).add(new THREE.TorusGeometry(0.085, 0.012, 8, 28), place(0, 0, -0.015)).box(0.03, 0.15, 0.06, 0, 0.05, 0);
  const pulleyMesh = pulley.mesh(iron);
  pulleyMesh.position.set(pulleyAt.x - 0.08, H - 0.12, pulleyAt.z);
  const across = makeChain(Math.hypot(pulleyAt.x - 0.08 - HOLE.z - HOLE.r, 0) + 0.02, steel, 0.0125);
  across.rotation.z = Math.PI / 2;
  across.position.set(HOLE.z + HOLE.r - 0.02, H - 0.045, (pulleyAt.z + R - HOLE.x) / 2);
  east.add(down, pulleyMesh, across);

  /* 빈 기름 상자 */
  const crate = hotspot(new THREE.Group(), "crate");
  const crateKit = new Kit();
  for (let i = 0; i < 3; i++) {
    const y = 0.075 + i * 0.13;
    for (const s of [-1, 1]) crateKit.box(0.52, 0.115, 0.02, 0, y, s * 0.18).box(0.02, 0.115, 0.36, s * 0.25, y, 0);
  }
  for (const x of [-0.255, 0.255]) for (const z of [-0.185, 0.185]) crateKit.box(0.045, 0.42, 0.045, x, 0.21, z);
  crateKit.box(0.5, 0.02, 0.35, 0, 0.02, 0);
  crate.add(crateKit.mesh(mat("#c99560", { surface: "wood", roughness: 0.7 })));
  const straw = new Kit();
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const r = 0.03 + ((i * 37) % 17) * 0.009;
    straw.add(pipe([[Math.cos(a) * r * 1.3 - 0.05, 0.05, Math.sin(a) * r], [Math.cos(a) * r * 1.35, 0.11 + (i % 5) * 0.012, Math.sin(a) * r], [Math.cos(a) * r * 1.3 + 0.06, 0.07, Math.sin(a) * r + 0.02]], 0.0035, 6, 4));
  }
  crate.add(straw.mesh(mat("#e6c878", { surface: "rope", roughness: 1 })));
  const crateLabel = label("기름", 0.24, 0.12, { ink: "#a8321f" });
  crateLabel.position.set(0, 0.205, 0.192);
  crate.add(crateLabel, hitBox(0.58, 0.44, 0.44, 0, 0.22, 0));
  onWall(crate, 1.95, 0, 0.42);
  east.add(crate);

  /* ═════════════ 남쪽: 철문 ═════════════ */
  const archPath = (p: THREE.Shape | THREE.Path, w: number, y0: number, y1: number) => {
    p.moveTo(-w, y0);
    p.lineTo(w, y0);
    p.lineTo(w, y1);
    p.absarc(0, y1, w, 0, Math.PI, false);
    p.lineTo(-w, y0);
  };
  const sill = DOOR.base;
  const spring = DOOR.base + DOOR.straight;
  const filler = new THREE.Shape([[-GAP_HALF - 0.04, 0], [GAP_HALF + 0.04, 0], [GAP_HALF + 0.04, H - 0.142], [-GAP_HALF - 0.04, H - 0.142]].map(([x, y]) => new THREE.Vector2(x, y)));
  const doorHole = new THREE.Path();
  archPath(doorHole, DOOR.half, sill, spring);
  filler.holes.push(doorHole);
  const fillMat = stone();
  const fillMesh = new THREE.Mesh(new THREE.ShapeGeometry(filler, 24), fillMat);
  fillMesh.position.z = 0.03;
  fillMesh.receiveShadow = true;
  south.add(fillMesh);
  const arch = stoneArch(DOOR.half, DOOR.straight, 0.17, 0.2, "#9fb0b6", 11);
  arch.position.set(0, sill, 0.1);
  south.add(arch);
  const steps = new Kit();
  steps.box(1.9, sill / 2, 0.75, 0, sill / 4, 0.44).box(1.55, sill / 2, 0.46, 0, sill * 0.75, 0.3);
  const stepMesh = steps.mesh(mat("#a9b8bd", { surface: "stone", roughness: 0.85 }));
  south.add(stepMesh);
  // 문 너머: 따뜻한 불빛의 나선 계단
  const beyond = new THREE.Group();
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.9, 40, 1, true), mat("#ffe6bc", { surface: "stone", side: THREE.BackSide, roughness: 0.9 }));
  well.position.set(0, 1.45, -0.9);
  const treads = new Kit();
  for (let i = 0; i < 10; i++) {
    const a = -0.15 + i * 0.36;
    treads.box(0.9, 0.05, 0.36, 0, 0, 0);
    treads.last(place(Math.cos(a) * 0.48, sill + 0.1 + i * 0.2, -0.9 - Math.sin(a) * 0.48, [0, a, 0]));
  }
  treads.add(new THREE.CylinderGeometry(0.055, 0.055, 2.9, 20), place(0, 1.45, -0.9));
  const wellFloor = box(1.7, 0.02, 1.7, oak, 0, sill - 0.012, -0.85);
  beyond.add(well, treads.mesh(oak), wellFloor);
  const doorLight = new THREE.PointLight("#ffd89a", 0, 4.5, 1.3);
  doorLight.position.set(0.1, 1.75, -0.45);
  const doorHalo = halo("#ffe2a8", 1.6, 0.5);
  doorHalo.position.set(0, 1.5, -0.5);
  beyond.add(doorLight, doorHalo);
  south.add(beyond);

  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DOOR.half, sill, 0.1);
  door.add(doorHinge);
  const leaf = new THREE.Group();
  leaf.position.x = DOOR.half;
  doorHinge.add(leaf);
  const W = DOOR.half - 0.006;
  const leafShape = new THREE.Shape();
  archPath(leafShape, W, 0.004, DOOR.straight);
  const portY = DOOR.straight + 0.17;
  const port = new THREE.Path();
  port.absarc(0, portY, 0.13, 0, Math.PI * 2, true);
  leafShape.holes.push(port);
  leaf.add(new Kit().add(new THREE.ExtrudeGeometry(leafShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 28 }), place(0, 0, -0.025)).mesh(iron));
  // 테두리 띠와 못
  const band = new THREE.Shape();
  archPath(band, W - 0.012, 0.016, DOOR.straight);
  const bandIn = new THREE.Path();
  archPath(bandIn, W - 0.075, 0.08, DOOR.straight);
  band.holes.push(bandIn);
  leaf.add(new Kit().add(new THREE.ExtrudeGeometry(band, { depth: 0.012, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 28 }), place(0, 0, 0.028)).mesh(darkIron));
  const nails: V3[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) nails.push([s * (W - 0.044), 0.1 + i * 0.2, 0.045]);
  for (let i = 0; i <= 8; i++) nails.push([Math.cos((i / 8) * Math.PI) * (W - 0.044), DOOR.straight + Math.sin((i / 8) * Math.PI) * (W - 0.044), 0.045]);
  leaf.add(rivets(nails, 0.013, steel));
  const portGlass = new THREE.Mesh(new THREE.CircleGeometry(0.132, 36), glowMat("#ffdc94"));
  portGlass.position.set(0, portY, 0.01);
  const portFrame = turned([[0.17, 0], [0.168, 0.02], [0.155, 0.028], [0.135, 0.026], [0.124, 0.012], [0.122, -0.03]], brass, 44);
  portFrame.rotation.x = Math.PI / 2;
  portFrame.position.set(0, portY, 0.028);
  const cross = new Kit().box(0.26, 0.014, 0.014, 0, 0, 0).box(0.014, 0.26, 0.014, 0, 0, 0).mesh(brass);
  cross.position.set(0, portY, 0.03);
  leaf.add(portGlass, portFrame, cross);
  // 3×3 빛 단추판
  const PAD_Y = 0.76;
  leaf.add(box(0.5, 0.5, 0.03, darkIron, 0, PAD_Y, 0.045, 0.012), moulding(0.45, 0.45, PROFILE.bead, brass).translateY(PAD_Y).translateZ(0.06));
  const bulbOff = mat("#4c5964", { roughness: 0.35 });
  const bulbReady = mat("#8fa8c2", { roughness: 0.25 });
  const bulbOn = new THREE.MeshStandardMaterial({ color: "#ffd63e", emissive: "#ffc62a", emissiveIntensity: 0.95, roughness: 0.3 });
  const bulbs = Array.from({ length: 9 }, (_, i) => {
    const [x, y] = [-0.145 + (i % 3) * 0.145, PAD_Y + 0.145 - Math.floor(i / 3) * 0.145];
    const m = turned([[0.054, 0], [0.054, 0.008], [0.048, 0.02], [0.034, 0.03], [0.016, 0.035], [0, 0.036]], bulbOff, 28);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, 0.06);
    const h = halo("#ffdc6a", 0.32, 0.75);
    h.position.set(x, y, 0.1);
    leaf.add(m, h);
    return { m, h };
  });
  const plateText = label("창문에 켜진 불처럼", 0.46, 0.085, { bg: "#e0b354", size: 0.56 });
  plateText.position.set(0, 0.445, 0.057);
  leaf.add(plateText, box(0.48, 0.1, 0.014, brass, 0, 0.445, 0.049));
  // 배 문처럼 돌리는 둥근 손잡이
  const handle = new THREE.Group();
  const hk = new Kit();
  hk.add(new THREE.TorusGeometry(0.075, 0.011, 10, 32), place(0, 0, 0.05)).add(rod([0, 0, -0.01], [0, 0, 0.06], 0.017, 0.017, 16));
  for (let i = 0; i < 3; i++) hk.add(rod([Math.cos(i * 1.047) * -0.075, Math.sin(i * 1.047) * -0.075, 0.05], [Math.cos(i * 1.047) * 0.075, Math.sin(i * 1.047) * 0.075, 0.05], 0.007, 0.007, 8));
  handle.add(hk.mesh(steel));
  handle.position.set(0.29, 0.24, 0.04);
  leaf.add(handle, hitBox(1.0, 1.62, 0.1, 0, 0.81, 0));
  south.add(door);

  const sign = new THREE.Group();
  const signFace = label("↑ 등대지기의 방", 0.86, 0.15, { bg: "#a87546", ink: "#fff6dc", size: 0.62 });
  signFace.position.z = 0.028;
  sign.add(box(0.92, 0.2, 0.04, darkOak, 0, 0, 0.004), signFace);
  sign.position.set(0, 2.32, 0.1);
  south.add(sign);

  /* 인사 깃발 넉 장 (바·다·별·섬) */
  const flags = hotspot(new THREE.Group(), "flags");
  flags.add(new Kit().add(rod([-0.26, 0, 0.07], [0.26, 0, 0.07], 0.016, 0.016, 12)).add(new THREE.SphereGeometry(0.024, 14, 10), place(-0.27, 0, 0.07)).add(new THREE.SphereGeometry(0.024, 14, 10), place(0.27, 0, 0.07)).box(0.04, 0.08, 0.08, 0.12, 0, 0.035).mesh(darkOak));
  flags.add(new Kit().add(rod([-0.2, 0, 0.07], [-0.2, -1.22, 0.06], 0.007, 0.007, 8)).mesh(ropeMat));
  const cloths: THREE.Mesh[] = [];
  LIGHTHOUSE_WORD.forEach((c, i) => {
    const g = new THREE.PlaneGeometry(0.4, 0.26, 14, 1);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) + 0.2) * 13 + i) * 0.012 * ((p.getX(k) + 0.2) / 0.4));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat("#ffffff", { map: svgTexture(svg(flagSvg(FLAGS[c], 0, 0, 140, 92), "0 0 140 92"), 280, 184), roughness: 0.9, side: THREE.DoubleSide }));
    m.position.set(0.005, -0.18 - i * 0.29, 0.065);
    m.castShadow = true;
    cloths.push(m);
    flags.add(m);
  });
  const slip = sheet(`<rect width="120" height="140" fill="#fff6dc"/><path d="M16 34H104M16 52H98M16 70H104M16 88H80" stroke="#4a6aa8" stroke-width="5" stroke-linecap="round"/><path d="M40 118H82L74 130H48Z" fill="#c8743a"/><path d="M60 116V98L76 114Z" fill="#7fa6d0"/><circle cx="60" cy="12" r="7" fill="#d0443c"/>`, 0.2, 0.233, [120, 140], 256);
  slip.position.set(0.36, -0.6, 0.012);
  slip.rotation.z = -0.07;
  flags.add(slip, hitBox(0.8, 1.35, 0.12, 0.08, -0.62, 0.05));
  onWall(flags, -1.62, 2.26, 0.03);
  south.add(flags);

  /* 노란 장화 두 켤레 */
  const boots = hotspot(new THREE.Group(), "boots");
  const bootMat = mat("#f5b81e", { roughness: 0.3 });
  const soleMat = mat("#7a5420", { roughness: 0.7 });
  const bootKit = new Kit();
  const sole = new Kit();
  const boot = (x: number, z: number, k: number, turn: number) => {
    const at = place(x, 0, z, [0, turn, 0], k);
    const put = (kit: Kit, g: THREE.BufferGeometry) => kit.add(g, at);
    put(bootKit, new THREE.LatheGeometry([[0.052, 0.05], [0.055, 0.1], [0.058, 0.22], [0.064, 0.29], [0.069, 0.292], [0.07, 0.315], [0.064, 0.318], [0.058, 0.3]].map(([r, y]) => new THREE.Vector2(r, y)), 24));
    const foot = new THREE.CapsuleGeometry(0.058, 0.13, 8, 18);
    foot.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(0, 0.06, 0.066);
    put(bootKit, foot);
    const s = new THREE.CapsuleGeometry(0.063, 0.13, 6, 18);
    s.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).scale(1, 0.32, 1).translate(0, 0.018, 0.066);
    put(sole, s);
  };
  boot(-0.4, -0.02, 0.95, 0.75);
  boot(-0.23, 0.05, 0.95, 0.6);
  boot(0.05, -0.03, 1.25, 0.75);
  boot(0.25, 0.05, 1.25, 0.6);
  const tag = label("오빠 것", 0.15, 0.07, { ink: "#2c3f78", size: 0.58 });
  tag.position.set(0.07, 0.28, 0.075);
  tag.rotation.z = -0.12;
  boots.add(bootKit.mesh(bootMat), sole.mesh(soleMat), tag, hitBox(0.82, 0.4, 0.26, -0.02, 0.2, 0.04));
  onWall(boots, -1.55, 0, 0.36);
  south.add(boots);

  /* 옷걸이: 모자·남색 목도리·밧줄 */
  const scarf = hotspot(new THREE.Group(), "scarf");
  scarf.add(box(1.0, 0.1, 0.03, oak, 0, 0, 0.015));
  const pegs = new Kit();
  for (const x of [-0.34, 0.02, 0.36]) pegs.add(rod([x, -0.005, 0.03], [x, 0.012, 0.12], 0.011, 0.011, 10)).add(new THREE.SphereGeometry(0.018, 14, 10), place(x, 0.013, 0.122));
  scarf.add(pegs.mesh(brass));
  const hat = turned([[0.2, -0.03], [0.205, -0.024], [0.13, 0.008], [0.118, 0.02], [0.11, 0.07], [0.08, 0.112], [0.04, 0.13], [0, 0.134]], mat("#f5b81e", { roughness: 0.35, side: THREE.DoubleSide }), 36);
  hat.position.set(-0.34, -0.03, 0.1);
  hat.rotation.set(0.75, 0, 0.06);
  scarf.add(hat);
  const knit = canvasTexture(128, 512, (g) => {
    g.fillStyle = "#2f4c8e";
    g.fillRect(0, 0, 128, 512);
    g.fillStyle = "#ffe08a";
    for (const y of [70, 170, 270, 370, 460]) g.fillRect(0, y, 128, 26);
    g.strokeStyle = "rgba(255,255,255,.14)";
    g.lineWidth = 3;
    for (let y = 0; y < 512; y += 12) for (let x = 0; x < 128; x += 16) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 8, y + 8);
      g.lineTo(x + 16, y);
      g.stroke();
    }
  });
  const knitMat = mat("#ffffff", { map: knit, roughness: 1, side: THREE.DoubleSide });
  for (const [x, len, z, r] of [[-0.035, 0.62, 0.1, 0.06], [0.06, 0.78, 0.075, -0.05]]) {
    const s = drape(0.15, len, knitMat, { folds: 2, depth: 0.014, seed: len * 10 });
    const uv = s.geometry.getAttribute("uv") as THREE.BufferAttribute;
    const p = s.geometry.getAttribute("position");
    for (let k = 0; k < uv.count; k++) uv.setXY(k, p.getX(k) / 0.15 + 0.5, 1 + p.getY(k) / 0.8);
    s.position.set(0.02 + x, 0.025, z);
    s.rotation.z = r;
    scarf.add(s);
  }
  const ropeCoil = new Kit();
  for (let i = 0; i < 4; i++) ropeCoil.add(new THREE.TorusGeometry(0.115 + (i % 2) * 0.012, 0.012, 8, 36), place(0.36, -0.12 - i * 0.006, 0.06 + i * 0.016, [0, 0, i]));
  scarf.add(ropeCoil.mesh(ropeMat), hitBox(1.0, 0.9, 0.22, 0, -0.35, 0.09));
  onWall(scarf, 1.62, 1.95, 0.03);
  south.add(scarf);

  /* 통 위의 갈매기 */
  const gull = hotspot(new THREE.Group(), "gull");
  gull.add(turned([[0, 0], [0.19, 0], [0.225, 0.13], [0.236, 0.27], [0.225, 0.41], [0.195, 0.54], [0.18, 0.54], [0.178, 0.52], [0, 0.52]], mat("#a8703f", { surface: "wood", roughness: 0.6 }), 32));
  gull.add(turned([[0.206, 0.06], [0.212, 0.06], [0.222, 0.1], [0.216, 0.1]], iron, 32), turned([[0.23, 0.36], [0.237, 0.36], [0.233, 0.4], [0.226, 0.4]], iron, 32));
  const bird = new THREE.Group();
  const white = new Kit();
  const ell = (x: number, y: number, z: number, a: number, b: number, c: number, rot: V3 = [0, 0, 0]) => place(x, y, z, rot).multiply(new THREE.Matrix4().makeScale(a, b, c));
  const ballG = () => new THREE.SphereGeometry(1, 24, 16);
  white.add(ballG(), ell(0, 0.145, 0, 0.068, 0.064, 0.115, [-0.28, 0, 0])).add(ballG(), ell(0, 0.215, 0.085, 0.043, 0.06, 0.043)).add(ballG(), ell(0, 0.265, 0.098, 0.044, 0.043, 0.048)).add(ballG(), ell(0, 0.115, -0.13, 0.034, 0.012, 0.07, [0.15, 0, 0]));
  const grey = new Kit();
  for (const s of [-1, 1]) grey.add(ballG(), ell(s * 0.058, 0.155, -0.035, 0.018, 0.05, 0.125, [0.05, s * 0.1, 0]));
  const orange = new Kit();
  orange.add(new THREE.ConeGeometry(0.014, 0.065, 12), place(0, 0.256, 0.17, [Math.PI / 2 + 0.12, 0, 0]));
  for (const s of [-1, 1]) orange.add(rod([s * 0.028, 0.0, 0.0], [s * 0.026, 0.09, 0.0], 0.006, 0.006, 8)).box(0.03, 0.006, 0.05, s * 0.028, 0.003, 0.015);
  const black = new Kit();
  for (const s of [-1, 1]) black.add(ballG(), ell(s * 0.036, 0.275, 0.122, 0.0065, 0.0075, 0.0065)).add(ballG(), ell(s * 0.046, 0.145, -0.15, 0.009, 0.014, 0.05, [0.05, s * 0.1, 0]));
  bird.add(white.mesh(mat("#ffffff", { surface: "cloth", roughness: 0.9 })), grey.mesh(mat("#9fb0bd", { surface: "cloth", roughness: 0.9 })), orange.mesh(mat("#f29a2e", { roughness: 0.5 })), black.mesh(mat("#20242a", { roughness: 0.25 })));
  bird.scale.setScalar(1.25);
  bird.position.y = 0.52;
  bird.rotation.y = -0.7;
  gull.add(bird, hitBox(0.48, 0.95, 0.48, 0, 0.47, 0));
  onWall(gull, 1.72, 0, 0.5);
  south.add(gull);

  /* ═════════════ 서쪽: 난로·흔들의자·달력·찬장 ═════════════ */
  const stove = hotspot(new THREE.Group(), "stove");
  stove.add(box(0.98, 0.035, 0.8, mat("#93a4aa", { surface: "stone", roughness: 0.85 }), 0, 0.0175, 0));
  const body = new Kit();
  body.box(0.58, 0.56, 0.46, 0, 0.46, 0).box(0.66, 0.045, 0.53, 0, 0.765, 0).box(0.64, 0.035, 0.51, 0, 0.18, 0);
  for (const x of [-0.25, 0.25]) for (const z of [-0.18, 0.18]) body.add(rod([x * 0.95, 0.18, z], [x * 1.18, 0.035, z * 1.15], 0.028, 0.02, 10));
  body.add(new THREE.CylinderGeometry(0.085, 0.085, H - 0.76, 28), place(-0.1, (H + 0.77) / 2, -0.08)).add(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 28), place(-0.1, 0.81, -0.08));
  for (const y of [1.3, 1.95]) body.add(new THREE.CylinderGeometry(0.098, 0.098, 0.045, 28), place(-0.1, y, -0.08));
  body.add(new THREE.CylinderGeometry(0.15, 0.12, 0.04, 28), place(-0.1, H - 0.02, -0.08));
  stove.add(body.mesh(iron));
  const fireDoor = new Kit();
  fireDoor.add(new THREE.ExtrudeGeometry((() => {
    const s = new THREE.Shape([[-0.2, -0.17], [0.2, -0.17], [0.2, 0.17], [-0.2, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(new THREE.Path([[-0.15, -0.12], [-0.15, 0.12], [0.15, 0.12], [0.15, -0.12]].map(([x, y]) => new THREE.Vector2(x, y))));
    return s;
  })(), { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2 }), place(0, 0.5, 0.233));
  for (const x of [-0.05, 0.05]) fireDoor.add(rod([x, 0.38, 0.25], [x, 0.62, 0.25], 0.006, 0.006, 8));
  fireDoor.box(0.22, 0.02, 0.012, 0, 0.255, 0.234);
  stove.add(fireDoor.mesh(darkIron));
  const fireArt = (big: boolean) => `<rect width="150" height="120" fill="${big ? "#5a1a08" : "#4e1606"}"/><ellipse cx="75" cy="112" rx="80" ry="54" fill="#c23a0c"/>
    <path d="${big ? "M24 116Q12 72 42 44Q42 70 56 62Q52 28 80 10Q78 48 96 58Q104 46 100 32Q130 66 122 116Z" : "M20 116Q14 80 36 56Q40 78 52 70Q56 36 70 22Q76 54 90 64Q108 50 112 36Q132 74 126 116Z"}" fill="#ff8a2a"/>
    <path d="${big ? "M42 116Q36 88 58 70Q60 88 72 80Q74 56 86 46Q88 78 100 86Q106 102 102 116Z" : "M38 116Q36 92 50 78Q58 92 68 84Q76 62 82 54Q90 82 104 82Q112 100 106 116Z"}" fill="#ffd24e"/><path d="M60 116Q60 98 75 88Q90 98 90 116Z" fill="#fff6c8"/><path d="M14 114H136M24 106L126 118" stroke="#4a2410" stroke-width="11" stroke-linecap="round"/>`;
  const fireTex = [true, false].map((b) => svgTexture(svg(fireArt(b), "0 0 150 120"), 300, 240));
  const fireMat = new THREE.MeshBasicMaterial({ map: fireTex[0], toneMapped: false });
  const firePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.25), fireMat);
  firePlane.position.set(0, 0.5, 0.236);
  const fireHalo = halo("#ff9a3a", 0.95, 0.42);
  fireHalo.position.set(0, 0.48, 0.32);
  const fireLight = new THREE.PointLight("#ff9a4a", 1.4, 3, 1.5);
  fireLight.position.set(0, 0.5, 0.55);
  const knobs = rivets([[0.165, 0.5, 0.262]], 0.018, brass);
  stove.add(firePlane, fireHalo, fireLight, knobs);
  // 주전자
  const kettle = new THREE.Group();
  kettle.add(turned([[0, 0], [0.09, 0], [0.105, 0.02], [0.108, 0.05], [0.09, 0.09], [0.055, 0.112], [0.05, 0.12], [0.03, 0.13], [0, 0.133]], blue, 32));
  kettle.add(new Kit().add(pipe([[0.085, 0.045, 0], [0.13, 0.07, 0], [0.15, 0.115, 0]], 0.014, 14, 10)).mesh(blue), new Kit().add(pipe([[-0.075, 0.1, 0], [-0.06, 0.18, 0], [0, 0.21, 0], [0.06, 0.18, 0], [0.075, 0.1, 0]], 0.008, 24, 8)).add(new THREE.SphereGeometry(0.014, 12, 10), place(0, 0.143, 0)).mesh(brass));
  kettle.position.set(0.17, 0.79, 0.05);
  kettle.rotation.y = 0.5;
  stove.add(kettle);
  const steam = [0, 1, 2].map(() => {
    const s = halo("#ffffff", 0.12, 0.3);
    stove.add(s);
    return s;
  });
  // 장작
  const bark = new Kit();
  const cuts = new Kit();
  for (const [x, y] of [[0.43, 0.09], [0.55, 0.09], [0.49, 0.19]]) {
    bark.add(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 18, 1, true), place(x, y, 0.12, [Math.PI / 2, 0, 0]));
    for (const z of [0.29, -0.05]) cuts.add(new THREE.CircleGeometry(0.055, 18), place(x, y, z, [0, z > 0 ? 0 : Math.PI, 0]), "#e8c08a").add(new THREE.RingGeometry(0.026, 0.032, 18), place(x, y, z + (z > 0 ? 0.001 : -0.001), [0, z > 0 ? 0 : Math.PI, 0]), "#b07c44");
  }
  stove.add(bark.mesh(darkOak), cuts.mesh(mat("#ffffff", { vertexColors: true, surface: "wood", roughness: 0.8 })), hitBox(0.7, 1.05, 0.56, 0, 0.52, 0), hitBox(0.26, 0.28, 0.4, 0.49, 0.14, 0.12));
  onWall(stove, -1.62, 0, 0.6);
  west.add(stove);

  /* 달력 */
  const calendar = hotspot(new THREE.Group(), "calendar");
  const calFace = sheet(calendarArt(), 0.68, 0.771, [300, 340], 1024);
  calFace.position.z = 0.012;
  calendar.add(calFace, box(0.68, 0.771, 0.012, cream, 0, 0, 0.004, 0.002), new Kit().add(rod([-0.37, 0.395, 0.018], [0.37, 0.395, 0.018], 0.02, 0.02, 14)).mesh(darkOak), rivets([[0, 0.43, 0.02]], 0.022, mat("#d0443c", { roughness: 0.4 })), hitBox(0.72, 0.85, 0.05, 0, 0, 0));
  onWall(calendar, 0.02, 1.72, 0.02);
  west.add(calendar);

  /* 흔들의자 */
  const chair = hotspot(new THREE.Group(), "chair");
  const chairRock = new THREE.Group();
  const ck = new Kit();
  const cushion = new Kit();
  for (const s of [-1, 1]) {
    const x = s * 0.23;
    ck.add(pipe([[x, 0.13, 0.42], [x, 0.045, 0.24], [x, 0.018, 0], [x, 0.05, -0.28], [x, 0.14, -0.48]], 0.017, 30, 10));
    ck.add(rod([x, 0.04, 0.2], [x, 0.62, 0.2], 0.017, 0.015)).add(rod([x, 0.035, -0.16], [x, 0.4, -0.19], 0.017)).add(rod([x, 0.4, -0.19], [x * 0.96, 1.1, -0.36], 0.018, 0.015)).add(rod([x, 0.62, 0.24], [x, 0.63, -0.23], 0.019, 0.017)).add(new THREE.SphereGeometry(0.022, 12, 10), place(x * 0.96, 1.115, -0.364)).add(rod([x, 0.22, 0.2], [x, 0.22, -0.17], 0.01));
  }
  ck.box(0.5, 0.03, 0.46, 0, 0.4, 0.01).add(rod([-0.23, 0.2, 0.2], [0.23, 0.2, 0.2], 0.01));
  for (const y of [0.62, 1.02]) ck.box(0.45, 0.06, 0.018, 0, y, -0.243 - (y - 0.62) * 0.24, undefined, [-0.236, 0, 0]);
  for (let i = 0; i < 5; i++) ck.add(rod([-0.16 + i * 0.08, 0.41, -0.195], [-0.16 + i * 0.08, 1.02, -0.34], 0.009));
  chairRock.add(ck.mesh(mat("#b06f3e", { surface: "wood", roughness: 0.45 })));
  cushion.box(0.43, 0.065, 0.4, 0, 0.445, 0.01);
  chairRock.add(cushion.mesh(mat("#f0cf7a", { surface: "cloth", roughness: 1 })));
  const throwCloth = drape(0.36, 0.5, knitMat, { folds: 3, depth: 0.01, seed: 4 });
  throwCloth.position.set(-0.03, 1.085, -0.325);
  throwCloth.rotation.x = -0.23;
  const tuv = throwCloth.geometry.getAttribute("uv") as THREE.BufferAttribute;
  for (let k = 0; k < tuv.count; k++) tuv.setXY(k, tuv.getX(k) * 2, tuv.getY(k) * 1.3);
  chairRock.add(throwCloth, hitBox(0.56, 1.1, 0.8, 0, 0.58, 0));
  chair.add(chairRock);
  chair.position.set(0.02, 0, 0.98);
  chair.rotation.y = 0.32;
  west.add(chair);

  /* 찬장 */
  const cabinet = hotspot(new THREE.Group(), "cabinet");
  const [CW, CH, CD] = [1.08, 1.02, 0.42];
  const ck2 = new Kit();
  ck2.box(0.03, CH, CD, -CW / 2 + 0.015, CH / 2, 0).box(0.03, CH, CD, CW / 2 - 0.015, CH / 2, 0).box(CW, CH, 0.02, 0, CH / 2, -CD / 2 + 0.01).box(CW + 0.06, 0.09, CD + 0.04, 0, 0.045, 0).box(CW + 0.1, 0.045, CD + 0.08, 0, CH + 0.01, 0).box(CW + 0.04, 0.025, CD + 0.04, 0, CH - 0.025, 0).box(CW - 0.05, 0.022, CD - 0.05, 0, 0.54, -0.01);
  cabinet.add(ck2.mesh(blue));
  const goods = new Kit();
  const jar = (x: number, y: number, z: number, c: string, h: number) => {
    goods.add(new THREE.CylinderGeometry(0.045, 0.045, h, 20), place(x, y + h / 2, z), c).add(new THREE.CylinderGeometry(0.047, 0.047, 0.022, 20), place(x, y + h + 0.012, z), "#fbf4e2");
  };
  const can = (x: number, y: number, z: number, c: string) => goods.add(new THREE.CylinderGeometry(0.06, 0.06, 0.055, 24), place(x, y + 0.0275, z), "#cdd8de").add(new THREE.CylinderGeometry(0.0608, 0.0608, 0.032, 24), place(x, y + 0.0275, z), c);
  jar(-0.4, 0.552, 0, "#e8873a", 0.13);
  jar(-0.28, 0.552, 0.04, "#7fb35a", 0.1);
  jar(0.4, 0.552, 0.02, "#f2d06a", 0.12);
  can(-0.05, 0.552, 0.04, "#3f86d0");
  can(-0.05, 0.609, 0.04, "#d8483c");
  can(0.1, 0.552, 0.0, "#3fa066");
  can(0.24, 0.552, 0.05, "#d8483c");
  can(0.24, 0.609, 0.05, "#3f86d0");
  jar(-0.38, 0.092, 0.0, "#b48ad0", 0.15);
  cabinet.add(goods.mesh(mat("#ffffff", { vertexColors: true, roughness: 0.35, surface: "paint" })));
  const coil2 = new Kit();
  for (let i = 0; i < 4; i++) coil2.add(new THREE.TorusGeometry(0.095, 0.016, 8, 28), place(0.34, 0.11 + i * 0.027, 0, [Math.PI / 2, 0, i]));
  cabinet.add(coil2.mesh(ropeMat));
  // 빨간 기름통
  const oil = new THREE.Group();
  const red = mat("#d8483c", { roughness: 0.3, metalness: 0.2, surface: "paint" });
  oil.add(turned([[0, 0], [0.095, 0], [0.1, 0.01], [0.1, 0.15], [0.085, 0.185], [0.045, 0.205], [0.03, 0.215], [0.03, 0.245], [0.036, 0.248], [0.036, 0.265], [0, 0.268]], red, 32));
  oil.add(new Kit().add(pipe([[0.085, 0.1, 0], [0.15, 0.15, 0], [0.21, 0.25, 0]], 0.012, 16, 10)).add(pipe([[-0.03, 0.235, 0], [-0.1, 0.255, 0], [-0.135, 0.19, 0], [-0.098, 0.1, 0]], 0.009, 20, 8)).mesh(red));
  const oilLabel = label("기름", 0.11, 0.07, { ink: "#8a1f16", size: 0.72 });
  oilLabel.position.set(0, 0.085, 0.102);
  oil.add(oilLabel);
  oil.position.set(-0.04, 0.09, 0.04);
  oil.rotation.y = -0.1;
  oil.scale.setScalar(1.15);
  cabinet.add(oil);
  const fishShape = new THREE.Shape();
  fishShape.moveTo(-0.075, 0);
  fishShape.quadraticCurveTo(-0.01, 0.062, 0.045, 0.008);
  fishShape.lineTo(0.08, 0.034);
  fishShape.lineTo(0.08, -0.034);
  fishShape.lineTo(0.045, -0.008);
  fishShape.quadraticCurveTo(-0.01, -0.062, -0.075, 0);
  const eye = new THREE.Path();
  eye.absarc(-0.036, 0.008, 0.007, 0, Math.PI * 2, true);
  fishShape.holes.push(eye);
  const cabDoors = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    const w = CW / 2 - 0.032;
    const h = CH - 0.15;
    hinge.position.set(s * (CW / 2 - 0.03), 0.1 + h / 2, CD / 2 + 0.002);
    const k = new Kit();
    const cx = (-s * w) / 2;
    k.box(w, h, 0.022, cx, 0, 0).box(w, 0.07, 0.03, cx, h / 2 - 0.035, 0.002).box(w, 0.07, 0.03, cx, -h / 2 + 0.035, 0.002).box(0.065, h, 0.03, -s * 0.0325, 0, 0.002).box(0.065, h, 0.03, -s * (w - 0.0325), 0, 0.002);
    hinge.add(k.mesh(blue));
    const fish = new THREE.Mesh(new THREE.ExtrudeGeometry(fishShape, { depth: 0.008, bevelEnabled: false }), cream);
    fish.scale.set(s < 0 ? 1.25 : -1.25, 1.25, 1);
    (fish.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    fish.position.set(cx, h / 2 - 0.19, 0.01);
    hinge.add(fish);
    cabinet.add(hinge);
    return hinge;
  });
  const lock = new THREE.Group();
  const digits = canvasTexture(1024, 320, (g) => {
    g.fillStyle = "#3a2408";
    g.fillRect(0, 0, 1024, 320);
    for (let i = 0; i < 4; i++) {
      const f = g.createLinearGradient(0, 16, 0, 304);
      for (const [t, c] of [[0, "#b9a578"], [0.28, "#fffaf0"], [0.72, "#fffaf0"], [1, "#b9a578"]] as [number, string][]) f.addColorStop(t, c);
      g.fillStyle = f;
      g.fillRect(18 + i * 250, 16, 234, 288);
      g.fillStyle = "#2a1c0c";
      g.font = "800 210px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("0", 135 + i * 250, 174);
    }
  });
  const digitFace = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.125), mat("#ffffff", { map: digits, roughness: 0.45 }));
  digitFace.position.z = 0.0215;
  lock.add(box(0.48, 0.2, 0.04, brass, 0, 0, 0, 0.014), digitFace, rivets([[-0.22, 0.078, 0.02], [0.22, 0.078, 0.02], [-0.22, -0.078, 0.02], [0.22, -0.078, 0.02]], 0.009, steel));
  lock.position.set(0, 0.47, CD / 2 + 0.034);
  cabinet.add(lock, hitBox(CW, CH, CD + 0.06, 0, CH / 2, 0));
  onWall(cabinet, 1.62, 0, 0.29);
  west.add(cabinet);

  /* 찬장 위 장난감 배 */
  const boat = hotspot(new THREE.Group(), "boat");
  const hull = new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const hullMesh = new THREE.Mesh(hull, mat("#d8603a", { surface: "wood", roughness: 0.35, side: THREE.DoubleSide }));
  hullMesh.scale.set(0.21, 0.09, 0.075);
  hullMesh.position.y = 0.115;
  hullMesh.castShadow = true;
  const deck = new THREE.Mesh(new THREE.CircleGeometry(1, 30), pine);
  deck.scale.set(0.2, 0.07, 1);
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = 0.108;
  const rigging = new Kit();
  rigging.add(rod([0, 0.1, 0], [0, 0.52, 0], 0.007, 0.005)).add(rod([-0.17, 0.155, 0], [0.17, 0.155, 0], 0.0045)).box(0.24, 0.014, 0.09, 0, 0.007, 0).box(0.014, 0.05, 0.08, -0.08, 0.03, 0).box(0.014, 0.05, 0.08, 0.08, 0.03, 0);
  boat.add(hullMesh, deck, rigging.mesh(darkOak));
  const sail = (pts: P2[], art?: boolean) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
    const m = new THREE.Mesh(g, mat("#fffaf0", { surface: "cloth", roughness: 0.95, side: THREE.DoubleSide }));
    m.castShadow = true;
    if (art) m.position.z = 0.002;
    return m;
  };
  boat.add(sail([[0.012, 0.165], [0.165, 0.165], [0.012, 0.5]]), sail([[-0.012, 0.165], [-0.15, 0.165], [-0.012, 0.44]]));
  const h = new Kit().box(0.011, 0.075, 0.003, 0.036, 0.235, 0.004).box(0.011, 0.075, 0.003, 0.082, 0.235, 0.004).box(0.046, 0.011, 0.003, 0.059, 0.236, 0.004);
  boat.add(h.mesh(mat("#2c3f78", { roughness: 0.7 })), hitBox(0.44, 0.54, 0.18, 0, 0.27, 0));
  const pennant = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[0, 0.525], [0.07, 0.505], [0, 0.485]].map(([x, y]) => new THREE.Vector2(x, y)))), mat("#d8483c", { surface: "cloth", side: THREE.DoubleSide }));
  boat.add(pennant);
  boat.position.set(0.02, CH + 0.033, 0);
  boat.rotation.y = 0.15;
  cabinet.add(boat);

  /* ── 상태 반영 ── */
  const shut = v(0, 0, 0);
  const SHELL_Y = FOOT;
  let lit = false;
  let up = false;

  return {
    scene,
    light: { fill: 1.5, exposure: 1.08 },
    shade: [{ half: R, height: H, round: true }],
    walk: { half: R, round: true, solids: [desk, telescope, crate, stepMesh, boots, gull, stove, chair, cabinet] },
    closeups: {
      toy: { scene: "north", eye: v(0, 1.62, -0.98), look: v(0, 1.13, -2.68), hotspots: ["model"] },
      shelf: { scene: "north", eye: v(-1.12, 1.62, -2.3), look: v(-1.6, 1.46, -3.12), hotspots: ["shells", "bottle"] },
      cabinet: { scene: "west", eye: v(-1.6, 1.35, -0.95), look: v(-2.95, 0.72, -1.5), hotspots: ["cabinet"] },
      door: { scene: "south", eye: v(0, 1.5, 1.75), look: v(0, 1.12, 3.5), hotspots: ["door"] },
    },
    sync(s, animate) {
      const f = s.flags;
      /* 장난감 등대 */
      drawWheels(wheelsOf(s).map(letterOf));
      const open = !!f.drawerOpen;
      animate(drawer, { position: open ? v(0, 0, 0.19) : shut });
      crankItem.visible = open && !f.crankTaken;
      note.visible = open && !!f.crankTaken;
      shells.forEach((g, i) => {
        const side = i ? 1 : -1;
        animate(g, { position: v(open ? side * 0.062 : 0, SHELL_Y, open ? -0.115 : -0.1), rotation: e(0, open ? side * 1.62 : 0, 0) });
      });
      ringsOf(s).forEach((c, i) => {
        tint(ringMats[i], paintOf(c).c);
        if (i === 1) ringMats[1].emissive.set(paintOf(c).c);
        animate(rings[i], { rotation: e(0, (Number(c) * Math.PI * 2) / 5, 0) });
      });
      animate(roof, { rotation: e(0, 0, f.roofOpen ? -1.05 : 0) });
      matchbox.visible = !!f.roofOpen && !f.matchesTaken;
      dollMesh.visible = !!f.roofOpen;
      toyGlow.visible = !!f.roofOpen;
      ringMats[1].opacity = f.roofOpen ? 0.3 : 0.62;
      letter.visible = !!f.letterPlaced;

      /* 큰 등불 */
      lit = !!f.lit;
      up = !!f.lampUp;
      gaugeMat.map = gaugeTex[f.oilIn ? 1 : 0];
      fire.visible = lampHalo.visible = lit;
      lampLight.intensity = lit ? 2.6 : 0;
      lampGlassMat.color.set(lit ? "#ffe08a" : "#a9d6ea");
      lampGlassMat.emissive.set(lit ? "#ffb83a" : "#000000");
      lampGlassMat.emissiveIntensity = 0.5;
      const n = liftOf(s);
      animate(lamp, { position: v(HOLE.z, lampBase + n * LIFT, R - HOLE.x) });
      animate(gear, { rotation: e(0, 0, (-n * Math.PI) / 2) });
      crankOn.visible = !!f.crankOn;
      beam.visible = pool.visible = up;
      lampHit.visible = up;
      tint(shaftMat, up ? "#fff3cc" : "#46587c");
      skyLid.material.color.set(up ? "#fff0b8" : "#16294f");
      seaMat.map = seaTex[up ? 1 : 0];

      /* 철문 */
      const at = panelOf(s);
      bulbs.forEach((b, i) => {
        const on = up && at[i] === "1";
        b.m.material = on ? bulbOn : up ? bulbReady : bulbOff;
        b.h.visible = on;
      });
      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.85 : 0, 0) });
      beyond.visible = !!f.doorOpen;
      doorLight.intensity = f.doorOpen ? 5 : 0;

      /* 찬장 */
      cabDoors.forEach((d, i) => animate(d, { rotation: e(0, f.cabinetOpen ? (i ? 1 : -1) * 1.95 : 0, 0) }));
      lock.visible = !f.cabinetOpen;
      oil.visible = !!f.cabinetOpen && !f.oilTaken;
    },
    tick(t) {
      const k = Math.sin(t * 7.1) * 0.5 + Math.sin(t * 12.7) * 0.3;
      fireLight.intensity = 1.4 + k * 0.25;
      fireMat.map = fireTex[Math.floor(t * 5) % 2];
      if (lit) {
        fire.userData.tick(t);
        lampLight.intensity = 2.6 + k * 0.15;
      }
      if (up) beamMat.opacity = 0.07 + Math.sin(t * 1.6) * 0.012;
      swing.rotation.z = Math.sin(t * 0.9) * 0.012;
      chairRock.rotation.x = Math.sin(t * 1.5) * 0.035;
      bird.rotation.y = -0.7 + Math.sin(t * 0.7) * 0.12 + (Math.sin(t * 0.31) > 0.8 ? 0.35 : 0);
      cloths.forEach((c, i) => (c.rotation.y = Math.sin(t * 1.1 + i * 0.8) * 0.06));
      steam.forEach((s, i) => {
        const q = (t * 0.28 + i / 3) % 1;
        s.position.set(0.3 + Math.sin(t * 1.3 + i * 2) * 0.012, 0.92 + q * 0.3, 0.0);
        s.scale.setScalar(0.07 + q * 0.13);
        s.material.opacity = 0.34 * (1 - q) * Math.min(1, q * 5);
      });
    },
  };
}
