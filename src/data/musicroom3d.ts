import * as THREE from "three";
import { nightView } from "../engine/outdoor";
import { cornice, doorKnob, doorLeaf, drape, flame as makeFlame, hinge, Kit, moulding, mouldingGeometry, picture, pipe, place, PROFILE, rod, rug as makeRug, strip, turned, turnedLeg, wainscot } from "../engine/props";
import { parquet, printed } from "../engine/surfaces";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, wallGroup, type WallName, wallPiece } from "../engine/view3d";
import { KEYS, MELODY, PROGRAM } from "./musicroom";

/**
 * 「달빛 음악실」 3D 버전.
 * 붉은 벽지와 나무 징두리 판자, 북쪽엔 피아노와 둥근 달 창, 동쪽엔 오르골과 축음기,
 * 서쪽엔 첼로 케이스와 메트로놈, 남쪽엔 음표 자물쇠 문과 연주회 포스터.
 */

const HALF = 3.5;
const HEIGHT = 3.2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const brass = () => mat("#d8a850", { metalness: 0.85, roughness: 0.28 });
const ebony = () => mat("#1d1210", { roughness: 0.14 });
const wood = () => mat("#7a482c", { surface: "wood", roughness: 0.5 });
const darkWood = () => mat("#532e1c", { surface: "wood", roughness: 0.55 });

/** 붉은 벽지: 금빛 물결 격자 사이에 둥근 꽃 */
const wallpaper = () =>
  canvasTexture(512, 512, (g) => {
    g.fillStyle = "#86323a";
    g.fillRect(0, 0, 512, 512);
    // 이웃한 물결 줄이 128 마다 맞닿아 위아래가 뾰족한 칸을 만든다. 칸 가운데는 (i*64+32, 짝수 줄 128 · 홀수 줄 0)
    const cells: [number, number, boolean][] = [];
    for (let i = -1; i < 9; i++) for (let j = -1; j < 5; j++) cells.push([i * 64 + 32, j * 128, (i + j) % 2 !== 0]);
    g.fillStyle = "#7a2a33";
    for (const [x, y, center] of cells) {
      if (!center) continue;
      g.beginPath();
      g.ellipse(x, y, 46, 96, 0, 0, 6.3);
      g.fill();
    }
    g.strokeStyle = "#a9724a";
    g.lineWidth = 4;
    for (let i = -1; i < 10; i++) {
      g.beginPath();
      for (let y = 0; y <= 512; y += 8) g.lineTo(i * 64 + (i % 2 ? -32 : 32) * Math.cos((y / 128) * Math.PI), y);
      g.stroke();
    }
    for (const [x, y, center] of cells) {
      const r = center ? 27 : 13;
      g.fillStyle = "#c08a55";
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.33, 0, 6.3);
        g.fill();
      }
      g.fillStyle = "#86323a";
      g.beginPath();
      g.arc(x, y, r * 0.36, 0, 6.3);
      g.fill();
    }
  });

const noteTex = canvasTexture(64, 64, (g) => {
  g.fillStyle = "#ffd76a";
  g.font = "52px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("♪", 32, 34);
});

let paper: THREE.Material;
const wallPlane = (w: number, h: number, x: number, y: number) => wallPiece(w, h, x, y, paper);

/** 허리 높이 나무 판 (금빛 띠를 두른다) */
function panelling(x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0;
  g.add(wainscot(w, 0.96, Math.max(1, Math.round(w / 0.8)), mat("#6e3e28", { surface: "wood", roughness: 0.46 })));
  g.add(box(w, 0.018, 0.052, brass(), 0, 1.005, 0.026));
  g.position.x = (x0 + x1) / 2;
  return g;
}

const flames: THREE.Group[] = [];
function candle(x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.add(turned([[0, 0], [0.019, 0], [0.019, 0.146], [0.022, 0.152], [0.019, 0.161], [0.012, 0.158], [0, 0.154]], mat("#f6eedb", { roughness: 0.5 }), 16));
  g.add(turned([[0.012, -0.03], [0.018, -0.014], [0.034, -0.006], [0.036, 0.004], [0.022, 0.006], [0.021, 0.022]], brass(), 18));
  const flame = makeFlame(1.25);
  flame.position.y = 0.156;
  flames.push(flame);
  g.add(flame);
  g.position.set(x, y, z);
  return g;
}

/** 오른쪽 반의 점들을 부드럽게 이은 좌우 대칭 모양 */
function mirrored(pts: [number, number][], scale = 1) {
  const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x * scale, y * scale)));
  const half = curve.getPoints(pts.length * 5);
  const s = new THREE.Shape();
  half.forEach((q, i) => (i ? s.lineTo(q.x, q.y) : s.moveTo(q.x, q.y)));
  [...half].reverse().forEach((q) => s.lineTo(-q.x, q.y));
  return s;
}
/** 위가 둥근 첼로 케이스 모양 */
const celloShape = (scale = 1) =>
  mirrored([[0, 0], [0.2, 0.0], [0.34, 0.06], [0.4, 0.22], [0.37, 0.42], [0.285, 0.6], [0.29, 0.74], [0.325, 0.88], [0.29, 1.06], [0.17, 1.2], [0.115, 1.38], [0.115, 1.62], [0.09, 1.75], [0, 1.8]], scale);
/** 바이올린 몸통 모양 */
const violinShape = (scale = 1) =>
  mirrored([[0, 0], [0.06, 0.002], [0.1, 0.03], [0.108, 0.075], [0.09, 0.118], [0.077, 0.136], [0.058, 0.165], [0.056, 0.195], [0.072, 0.222], [0.082, 0.24], [0.088, 0.275], [0.075, 0.32], [0.04, 0.35], [0, 0.356]], scale);

export function createMusicRoom3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  flames.length = 0;
  paper = printed(wallpaper(), [1.25, 1.25], { relief: 0.7, gloss: 0.7, roughness: 0.75 });
  scene.background = new THREE.Color("#0c0607");
  scene.fog = new THREE.Fog("#0c0607", 7, 15);

  scene.add(new THREE.HemisphereLight("#b89488", "#4a2a20", 1.0));
  const chandelier = new THREE.PointLight("#ffcf8a", 12, 0, 1.6);
  chandelier.position.set(0, 2.8, 0);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  scene.add(chandelier);
  // 샹들리에 모양
  const chand = new THREE.Group();
  chand.add(turned([[0, -0.2], [0.018, -0.19], [0.03, -0.165], [0.014, -0.14], [0.03, -0.1], [0.07, -0.05], [0.075, -0.02], [0.04, 0.02], [0.02, 0.06], [0.034, 0.11], [0.016, 0.15], [0.012, 0.5], [0, 0.5]], brass(), 24));
  const arms6 = new Kit();
  const drops = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at = (d: number, y: number): [number, number, number] => [Math.cos(a) * d, y, Math.sin(a) * d];
    arms6.add(pipe([at(0.05, -0.03), at(0.16, -0.09), at(0.3, -0.1), at(0.39, -0.05), at(0.4, 0.0)], 0.009));
    chand.add(candle(Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4));
    for (const [d, y] of [[0.4, -0.05], [0.3, -0.13], [0.2, -0.12]]) drops.add(new THREE.OctahedronGeometry(0.018), new THREE.Matrix4().makeScale(0.8, 1.7, 0.8).setPosition(...at(d, y - 0.03)));
  }
  chand.add(arms6.mesh(brass()), drops.mesh(mat("#f4f8ff", { surface: false, metalness: 0.3, roughness: 0.05 })));
  chand.position.set(0, 2.7, 0);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), parquet({ tones: ["#80533a", "#714731", "#8d5e42", "#653f2a"], width: 0.095, roughness: 0.38 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#8a6656", { surface: "plaster", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 가운데 둥근 카펫
  scene.add(
    makeRug(2.8, 2.8, (g, W) => {
      const c = W / 2;
      const disc = (r: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(c, c, r * c, 0, 6.3);
        g.fill();
      };
      disc(1.5, "#2b3f6b");
      for (const [r, color] of [[0.985, "#d9ae5a"], [0.95, "#31487a"], [0.76, "#d9ae5a"], [0.735, "#8a333c"], [0.6, "#d9ae5a"], [0.58, "#31487a"]] as [number, string][]) disc(r, color);
      const petals = (n: number, d: number, l: number, w: number, color: string, off = 0) => {
        g.fillStyle = color;
        for (let i = 0; i < n; i++) {
          const a = ((i + off) / n) * Math.PI * 2;
          g.beginPath();
          g.ellipse(c + Math.cos(a) * d * c, c + Math.sin(a) * d * c, l * c, w * c, a, 0, 6.3);
          g.fill();
        }
      };
      petals(24, 0.855, 0.06, 0.026, "#d9ae5a");
      petals(24, 0.855, 0.024, 0.024, "#b8505a", 0.5);
      petals(16, 0.665, 0.035, 0.035, "#e2c27e");
      petals(12, 0.36, 0.17, 0.05, "#d9ae5a");
      petals(12, 0.34, 0.12, 0.03, "#8a333c");
      petals(12, 0.5, 0.03, 0.03, "#7f9ad0", 0.5);
      disc(0.17, "#d9ae5a");
      disc(0.145, "#8a333c");
      petals(8, 0.075, 0.055, 0.022, "#e2c27e");
    }, { round: true, fringe: "#d9ae5a" })
  );

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") {
      g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
      g.add(panelling(-HALF, HALF));
    }
    g.add(strip(HALF * 2, cornice(HEIGHT, 0.17), mat("#9a6a44", { surface: "wood", roughness: 0.5 })));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 피아노 ── */
  const north = walls.north;
  // 둥근 달 창
  const windowG = hotspot(new THREE.Group(), "window");
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.45, -0.7);
  archShape.lineTo(0.45, -0.7);
  archShape.lineTo(0.45, 0.25);
  archShape.absarc(0, 0.25, 0.45, 0, Math.PI, false);
  archShape.lineTo(-0.45, -0.7);
  const skyGeo = new THREE.ShapeGeometry(archShape, 24);
  const suv = skyGeo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < suv.count; i++) suv.setXY(i, (suv.getX(i) + 0.45) / 0.9, (suv.getY(i) + 0.7) / 1.4);
  const nightTex = nightView(450, 700, { moon: [0.62, 0.27, 0.115], seed: 9 });
  const sky = new THREE.Mesh(skyGeo, mat("#ffffff", { map: nightTex, emissive: "#ffffff", emissiveMap: nightTex, emissiveIntensity: 0.7, roughness: 0.5 }));
  sky.position.z = 0.012;
  // 둥근 창틀
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-0.54, -0.78);
  frameShape.lineTo(0.54, -0.78);
  frameShape.lineTo(0.54, 0.25);
  frameShape.absarc(0, 0.25, 0.54, 0, Math.PI, false);
  frameShape.lineTo(-0.54, -0.78);
  frameShape.holes.push(new THREE.Path(archShape.getPoints(24)));
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 24 }), wood());
  frame.castShadow = true;
  windowG.add(frame, sky);
  windowG.add(box(0.032, 1.38, 0.035, wood(), 0, -0.01, 0.03), box(0.9, 0.032, 0.035, wood(), 0, 0.05, 0.03), box(1.2, 0.04, 0.16, wood(), 0, -0.8, 0.07));
  const gold = mat("#c79a4e", { surface: "velvet", roughness: 0.95, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const cur = drape(0.34, 1.72, gold, { folds: 4, depth: 0.03, seed: s + 5, gather: 0.4 });
    cur.position.set(s * 0.69, 0.92, 0.13);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.011, 8, 20), brass());
    tie.scale.set(1.05, 1, 0.55);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(s * 0.69, -0.18, 0.13);
    const end = turned([[0, 0], [0.022, 0.006], [0.03, 0.03], [0.022, 0.05], [0.01, 0.062], [0, 0.066]], brass(), 14);
    end.position.set(s * 0.94, 0.94, 0.13);
    end.rotation.z = -s * Math.PI * 0.5;
    windowG.add(cur, tie, end);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.9, 12), brass());
  pole.rotation.z = Math.PI / 2;
  pole.position.set(0, 0.94, 0.13);
  windowG.add(pole);
  windowG.position.set(-2.2, 1.95, 0.01);
  north.add(windowG);
  const moonLight = new THREE.SpotLight("#9fb4ff", 6, 7, 0.5, 0.6, 1.2);
  moonLight.position.set(-2.2, 2.2, 0.3);
  moonLight.target.position.set(-1.2, 0, 2.5);
  north.add(moonLight, moonLight.target);

  const piano = hotspot(new THREE.Group(), "piano");
  const PW = 1.6;
  piano.add(box(PW, 1.25, 0.6, ebony(), 0, 0.68, 0.3, 0.008)); // 몸통
  piano.add(box(PW + 0.06, 0.07, 0.72, ebony(), 0, 0.035, 0.36, 0.01)); // 받침
  piano.add(box(PW + 0.02, 0.1, 0.34, ebony(), 0, 0.72, 0.77, 0.012)); // 건반 받침
  const trim = new Kit();
  trim.add(mouldingGeometry(0.34, 0.32, PROFILE.bead), place(-0.58, 1.1, 0.6));
  trim.add(mouldingGeometry(0.34, 0.32, PROFILE.bead), place(0.58, 1.1, 0.6));
  trim.add(mouldingGeometry(1.3, 0.4, PROFILE.bead, false, 1.3), place(0, 0.36, 0.6));
  for (const x of [-1, 1]) {
    trim.box(0.055, 0.17, 0.34, x * (PW / 2 - 0.018), 0.815, 0.77); // 건반 양옆
    trim.box(0.07, 0.1, 0.16, x * (PW / 2 - 0.045), 0.1, 0.84);
  }
  piano.add(trim.mesh(ebony()));
  for (const x of [-1, 1]) {
    const leg = turnedLeg(0.52, 0.042, ebony());
    leg.position.set(x * (PW / 2 - 0.045), 0.15, 0.85);
    piano.add(leg);
  }
  // 발판과 금빛 장식
  const gilt = new Kit();
  for (const x of [-0.11, 0, 0.11]) gilt.box(0.045, 0.014, 0.13, x, 0.085, 0.66).add(new THREE.CylinderGeometry(0.0225, 0.0225, 0.014, 16), place(x, 0.085, 0.725));
  gilt.box(PW - 0.06, 0.006, 0.006, 0, 0.93, 0.603);
  for (const x of [-0.66, 0.66]) gilt.add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), place(x, 1.3, 0.05, [0, 0, Math.PI / 2]));
  piano.add(gilt.mesh(brass()));
  // 건반
  const whites = 28;
  const KW = (PW - 0.1) / whites;
  const ivory = new Kit();
  const blacks = new Kit();
  for (let i = 0; i < whites; i++) {
    const x = -(PW - 0.1) / 2 + (i + 0.5) * KW;
    ivory.box(KW - 0.003, 0.025, 0.24, x, 0.785, 0.78);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < whites - 1) blacks.box(KW * 0.55, 0.034, 0.145, x + KW / 2, 0.807, 0.735);
  }
  const ivoryMesh = ivory.mesh(mat("#fbf7ec", { roughness: 0.22 }));
  const blackMesh = blacks.mesh(ebony());
  ivoryMesh.castShadow = blackMesh.castShadow = false;
  piano.add(ivoryMesh, blackMesh);
  piano.add(box(PW - 0.09, 0.12, 0.04, ebony(), 0, 0.86, 0.62)); // 건반 뚜껑 뒤판
  piano.add(box(PW - 0.1, 0.012, 0.012, mat("#a8323a", { surface: "velvet", roughness: 1 }), 0, 0.801, 0.655));
  // 악보대와 악보
  const music = box(0.7, 0.32, 0.02, ebony(), 0, 1.12, 0.625);
  music.rotation.x = -0.12;
  const ledge = box(0.72, 0.02, 0.06, ebony(), 0, 0.96, 0.655);
  piano.add(music, ledge);
  const sheetTex = canvasTexture(768, 384, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f7edd2";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "rgba(120,90,50,0.25)";
    g.fillRect(127, 0, 2, 128);
    g.strokeStyle = "#666";
    g.lineWidth = 0.8;
    for (let r = 0; r < 2; r++) for (let l = 0; l < 5; l++) {
      g.beginPath();
      g.moveTo(12, 24 + r * 56 + l * 7);
      g.lineTo(244, 24 + r * 56 + l * 7);
      g.stroke();
    }
    g.fillStyle = "#8a2a2a";
    g.font = "bold 16px sans-serif";
    g.textAlign = "center";
    g.fillText("?   ?   ?   ?   ?", 128, 70);
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), mat("#ffffff", { map: sheetTex }));
  sheet.position.set(0, 1.135, 0.639);
  sheet.rotation.x = -0.12;
  piano.add(sheet);
  // 윗뚜껑: 뒤쪽 경첩으로 열린다
  const lid = new THREE.Group();
  lid.position.set(0, 1.31, 0.02);
  lid.add(box(PW + 0.04, 0.04, 0.62, ebony(), 0, 0.02, 0.31, 0.012));
  piano.add(lid);
  // 뚜껑 안 음표 열쇠
  const noteKey = new THREE.Group();
  const keyHead = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 12, 28), mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }));
  const keyShaft = box(0.012, 0.16, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0, -0.12, 0);
  const flag = box(0.06, 0.014, 0.012, mat("#dfe6f0", { metalness: 0.9, roughness: 0.2 }), 0.03, -0.19, 0);
  noteKey.add(keyHead, keyShaft, flag);
  noteKey.position.set(0, 1.545, 0.3); // 윗판(1.31) 위에 세워져 보이게
  const keyGlow = new THREE.PointLight("#ffe7a0", 0, 1.2, 1.5);
  keyGlow.position.set(0, 1.6, 0.4);
  piano.add(noteKey, keyGlow);
  piano.add(hitBox(PW + 0.1, 1.5, 1.0, 0, 0.75, 0.5));
  piano.position.set(0.2, 0, 0);
  north.add(piano);

  const bench = hotspot(new THREE.Group(), "bench");
  bench.add(box(0.9, 0.08, 0.36, darkWood(), 0, 0.48, 0));
  bench.add(box(0.88, 0.075, 0.34, mat("#b23a44", { surface: "velvet", roughness: 0.95 }), 0, 0.553, 0, 0.034));
  const buttons = new Kit();
  for (let i = 0; i < 5; i++) for (const z of [-0.08, 0.08]) buttons.add(new THREE.SphereGeometry(0.011, 10, 6), new THREE.Matrix4().makeScale(1, 0.5, 1).setPosition(-0.32 + i * 0.16, 0.591, z));
  bench.add(buttons.mesh(brass()));
  for (const [x, z] of [[-0.4, -0.14], [0.4, -0.14], [-0.4, 0.14], [0.4, 0.14]]) {
    const leg = turnedLeg(0.45, 0.032, darkWood());
    leg.position.set(x, 0, z);
    bench.add(leg);
  }
  bench.position.set(0.2, 0, 1.3);
  north.add(bench);

  const candelabra = hotspot(new THREE.Group(), "candelabra");
  candelabra.add(turned([[0, 0], [0.17, 0], [0.175, 0.015], [0.15, 0.03], [0.08, 0.05], [0.04, 0.09], [0.025, 0.16], [0.02, 0.4], [0.034, 0.44], [0.02, 0.48], [0.018, 0.9], [0.032, 0.94], [0.018, 0.98], [0.016, 1.28], [0.036, 1.33], [0.02, 1.38], [0.014, 1.45], [0, 1.45]], brass(), 28));
  const arms = new Kit();
  for (const s of [-1, 1]) arms.add(pipe([[0, 1.32, 0], [s * 0.07, 1.27, 0], [s * 0.15, 1.31, 0], [s * 0.165, 1.4, 0], [s * 0.16, 1.47, 0]], 0.0095));
  candelabra.add(arms.mesh(brass()), candle(-0.16, 1.49, 0), candle(0, 1.49, 0), candle(0.16, 1.49, 0));
  const candleLight = new THREE.PointLight("#ffb860", 1.6, 3.5, 1.5);
  candleLight.position.set(0, 1.8, 0.1);
  candelabra.add(candleLight);
  candelabra.position.set(1.9, 0, 0.45);
  north.add(candelabra);

  /* ── 동쪽: 오르골·축음기 ── */
  const east = walls.east;
  const gram = hotspot(new THREE.Group(), "gramophone");
  const cabinet = (w: number, h: number, d: number, doors: number) => {
    const g = new THREE.Group();
    const k = new Kit();
    k.box(w, h - 0.13, d, 0, 0.1 + (h - 0.13) / 2, d / 2 + 0.03).box(w + 0.05, 0.06, d + 0.04, 0, 0.09, d / 2 + 0.03).box(w + 0.07, 0.035, d + 0.06, 0, h - 0.0175, d / 2 + 0.03);
    for (const x of [-1, 1]) for (const z of [0, 1]) k.add(new THREE.SphereGeometry(0.036, 14, 10), new THREE.Matrix4().makeScale(1, 0.85, 1).setPosition(x * (w / 2 - 0.04), 0.03, 0.06 + z * (d - 0.06)));
    g.add(k.mesh(wood()));
    const cw = (w - 0.08) / doors;
    const panels = new Kit();
    const knobs = new Kit();
    for (let i = 0; i < doors; i++) {
      const x = -w / 2 + 0.04 + cw * (i + 0.5);
      panels.box(cw - 0.02, h - 0.27, 0.02, x, 0.12 + (h - 0.24) / 2, d + 0.034);
      panels.add(mouldingGeometry(cw - 0.13, h - 0.4, PROFILE.bead), place(x, 0.12 + (h - 0.24) / 2, d + 0.044));
      knobs.add(new THREE.SphereGeometry(0.014, 14, 10), place(x + (doors > 1 ? (i ? -1 : 1) * (cw / 2 - 0.035) : cw / 2 - 0.045), h * 0.55, d + 0.055));
    }
    g.add(panels.mesh(mat("#8a5534", { surface: "wood", roughness: 0.45 })), knobs.mesh(brass()));
    return g;
  };
  gram.add(cabinet(0.68, 0.8, 0.52, 1));
  const gramBox = new Kit();
  gramBox.box(0.56, 0.1, 0.44, 0, 0.87, 0.3).box(0.62, 0.03, 0.5, 0, 0.815, 0.3).box(0.6, 0.02, 0.48, 0, 0.922, 0.3);
  gram.add(gramBox.mesh(mat("#8f5632", { surface: "wood", roughness: 0.4 })));
  const recordTex = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#17161a";
    g.fillRect(0, 0, 512, 512);
    for (let r = 84; r < 250; r += 3) {
      g.strokeStyle = r % 2 ? "#26252b" : "#0f0f12";
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(256, 256, r, 0, 6.3);
      g.stroke();
    }
    g.fillStyle = "#b23a3a";
    g.beginPath();
    g.arc(256, 256, 76, 0, 6.3);
    g.fill();
    g.fillStyle = "#e8c06a";
    g.fillRect(212, 214, 88, 8);
    g.fillRect(226, 230, 60, 5);
    g.beginPath();
    g.arc(256, 256, 8, 0, 6.3);
    g.fill();
  });
  const record = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.008, 48), [mat("#17161a", { surface: false }), mat("#ffffff", { map: recordTex, roughness: 0.28 }), mat("#17161a", { surface: false })]);
  record.position.set(-0.03, 0.94, 0.32);
  record.castShadow = true;
  // 나팔: 꽃처럼 벌어지고 가장자리가 물결친다
  const bell = new THREE.LatheGeometry(Array.from({ length: 22 }, (_, i) => new THREE.Vector2(0.016 + 0.3 * Math.pow(i / 21, 2.6) + (i / 21) * 0.03, (i / 21) * 0.56)), 64);
  const bp = bell.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const t = bp.getY(i) / 0.56;
    const k = 1 + 0.05 * t * t * Math.cos(Math.atan2(bp.getZ(i), bp.getX(i)) * 8);
    bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) - (k - 1) * 0.2 * t, bp.getZ(i) * k);
  }
  bell.computeVertexNormals();
  const horn = new THREE.Mesh(bell, mat("#dcab4e", { metalness: 0.85, roughness: 0.26, side: THREE.DoubleSide }));
  horn.castShadow = true;
  horn.position.set(0.17, 1.08, 0.14);
  horn.quaternion.setFromUnitVectors(v(0, 1, 0), v(-0.42, 0.5, 0.75).normalize());
  const gramMetal = new Kit();
  gramMetal.add(pipe([[0.2, 0.92, 0.1], [0.2, 1.0, 0.09], [0.185, 1.06, 0.115], [0.165, 1.09, 0.15]], 0.016));
  gramMetal.add(pipe([[0.2, 0.99, 0.1], [0.19, 1.01, 0.2], [0.13, 0.985, 0.3], [0.08, 0.955, 0.34]], 0.009));
  gramMetal.add(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 16), place(0.075, 0.955, 0.345));
  gramMetal.add(pipe([[0.28, 0.87, 0.3], [0.34, 0.87, 0.3], [0.345, 0.865, 0.34], [0.345, 0.82, 0.38]], 0.007)).add(new THREE.SphereGeometry(0.014, 10, 8), place(0.345, 0.815, 0.385));
  gramMetal.add(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), place(-0.03, 0.95, 0.32));
  gram.add(record, horn, gramMetal.mesh(brass()));
  gram.position.set(-1.8, 0, 0);
  east.add(gram);

  // 오르골 받침 장
  east.add(cabinet(1.04, 0.9, 0.48, 2).translateX(0.6));
  const musicBox = hotspot(new THREE.Group(), "musicBox");
  const BW = 0.44, BD = 0.3;
  const boxWood = mat("#b0683c", { surface: "wood", roughness: 0.35 });
  musicBox.add(box(BW, 0.02, BD, boxWood, 0, 0.01, 0));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, -BD / 2 + 0.01));
  musicBox.add(box(BW, 0.16, 0.02, boxWood, 0, 0.08, BD / 2 - 0.01));
  musicBox.add(box(0.02, 0.16, BD, boxWood, -BW / 2 + 0.01, 0.08, 0));
  musicBox.add(box(0.02, 0.16, BD, boxWood, BW / 2 - 0.01, 0.08, 0));
  // 금빛 귀퉁이와 테두리
  const boxGilt = new Kit();
  for (const x of [-1, 1]) for (const z of [-1, 1]) boxGilt.box(0.028, 0.162, 0.028, (x * (BW - 0.024)) / 2, 0.081, (z * (BD - 0.024)) / 2).add(new THREE.SphereGeometry(0.017, 12, 8), place((x * (BW - 0.03)) / 2, 0.006, (z * (BD - 0.03)) / 2));
  boxGilt.box(BW - 0.03, 0.01, 0.006, 0, 0.022, BD / 2 + 0.001).box(BW - 0.03, 0.01, 0.006, 0, 0.142, BD / 2 + 0.001);
  boxGilt.add(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 18), place(0, 0.085, BD / 2 + 0.002, [Math.PI / 2, 0, 0]));
  musicBox.add(boxGilt.mesh(brass()));
  // 핀이 박힌 원통 + 빗살
  const cylinder = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 32), brass());
  drum.rotation.z = Math.PI / 2;
  cylinder.add(drum);
  MELODY.forEach((n, i) => {
    const row = KEYS.findIndex((k) => k.id === n);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), mat("#fff"));
    const a = i * 0.9;
    pin.position.set(-0.13 + row * 0.04, Math.cos(a) * 0.048, Math.sin(a) * 0.048);
    cylinder.add(pin);
  });
  cylinder.position.set(0, 0.08, -0.04);
  musicBox.add(cylinder);
  for (let i = 0; i < 7; i++) musicBox.add(box(0.03, 0.006, 0.09, mat("#d0d4d8", { metalness: 0.9, roughness: 0.2 }), -0.12 + i * 0.04, 0.09, 0.06));
  // 뚜껑 (뒤 경첩)
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.16, -BD / 2);
  boxLid.add(box(BW + 0.02, 0.03, BD + 0.02, boxWood, 0, 0.015, BD / 2, 0.01));
  boxLid.add(moulding(BW - 0.1, BD - 0.1, PROFILE.bead, brass(), false, 0.45).rotateX(-Math.PI / 2).translateZ(0.03).translateY(-BD / 2));
  const lidInner = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.04, BD - 0.04), mat("#a8323f", { surface: "velvet", roughness: 1 }));
  lidInner.rotation.x = Math.PI / 2;
  lidInner.position.set(0, -0.001, BD / 2);
  boxLid.add(lidInner);
  musicBox.add(boxLid);
  // 돌리는 손잡이 (감은 뒤에만)
  const crank = new THREE.Group();
  crank.add(box(0.08, 0.012, 0.012, brass(), 0.04, 0, 0));
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8), brass());
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0.08, 0, 0.02);
  crank.add(knob);
  crank.position.set(BW / 2 + 0.01, 0.08, 0);
  musicBox.add(crank);
  musicBox.add(hitBox(BW + 0.1, 0.4, BD + 0.1, 0, 0.15, 0));
  musicBox.position.set(0.6, 0.9, 0.3);
  east.add(musicBox);
  const boxLight = new THREE.PointLight("#ffd9a0", 1.5, 2.2, 1.5);
  boxLight.position.set(0.6, 1.8, 0.9);
  east.add(boxLight);
  // 떠오르는 음표
  const notes = Array.from({ length: 5 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false }));
    sp.scale.set(0.12, 0.12, 1);
    sp.userData.noPick = true;
    sp.userData.phase = i / 5;
    sp.visible = false;
    musicBox.add(sp);
    return sp;
  });

  const frameG = hotspot(new THREE.Group(), "frame");
  const portrait = canvasTexture(544, 704, (g) => {
    const bg = g.createRadialGradient(272, 260, 40, 272, 320, 460);
    bg.addColorStop(0, "#c9ac7c");
    bg.addColorStop(1, "#6d5136");
    g.fillStyle = bg;
    g.fillRect(0, 0, 544, 704);
    const blob = (c: string, pts: number[], close = true) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 6) g.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]);
      if (close) g.closePath();
      g.fill();
    };
    const line = (c: string, w: number, ...p: number[]) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.stroke();
    };
    // 남색 옷
    blob("#34466f", [120, 704, 110, 560, 130, 420, 200, 372, 240, 346, 300, 346, 340, 372, 412, 420, 440, 560, 436, 704]);
    blob("#2a3a5e", [120, 704, 118, 600, 128, 500, 168, 430, 176, 520, 170, 620, 176, 704]);
    // 목·얼굴·머리
    g.fillStyle = "#e6b48f";
    g.fillRect(244, 306, 54, 66);
    g.beginPath();
    g.ellipse(270, 236, 66, 82, 0, 0, 6.3);
    g.fill();
    blob("#4a2e20", [200, 250, 178, 120, 250, 118, 282, 130, 350, 132, 356, 200, 342, 256, 336, 206, 316, 190, 286, 186, 240, 186, 214, 204, 200, 250]);
    g.fillStyle = "#4a2e20";
    g.beginPath();
    g.ellipse(276, 122, 40, 30, 0, 0, 6.3);
    g.fill();
    line("#5a3826", 5, 234, 244, 254, 246);
    line("#5a3826", 5, 288, 246, 308, 244);
    line("#c98a68", 4, 270, 252, 266, 272, 274, 274);
    line("#b8574a", 5, 252, 294, 270, 299, 288, 294);
    g.fillStyle = "rgba(220,120,100,0.35)";
    for (const x of [228, 312]) {
      g.beginPath();
      g.arc(x, 270, 15, 0, 6.3);
      g.fill();
    }
    // 첼로
    g.save();
    g.translate(318, 548);
    g.rotate(0.16);
    blob("#a8592a", [0, -150, 60, -150, 92, -110, 74, -62, 62, -34, 66, -20, 78, 0, 108, 50, 84, 128, 0, 130, -84, 128, -108, 50, -78, 0, -66, -20, -62, -34, -74, -62, -92, -110, -60, -150, 0, -150]);
    blob("#c97a3e", [0, -136, 48, -136, 74, -104, 60, -62, 48, -30, 54, -16, 64, 4, 90, 50, 70, 114, 0, 116, -70, 114, -90, 50, -64, 4, -54, -16, -48, -30, -60, -62, -74, -104, -48, -136, 0, -136]);
    g.fillStyle = "#2a1a14";
    g.fillRect(-9, -330, 18, 330);
    g.fillRect(-14, -350, 28, 26);
    line("#3a2218", 5, -34, -30, -28, 6, -36, 30);
    line("#3a2218", 5, 34, -30, 28, 6, 36, 30);
    for (const x of [-5, -1.7, 1.7, 5]) line("#e9dcc0", 1.4, x, -320, x, 60);
    g.fillStyle = "#e2c08a";
    g.fillRect(-20, 20, 40, 7);
    g.restore();
    // 팔과 활
    blob("#3b4f7c", [150, 430, 120, 520, 150, 590, 232, 592, 246, 572, 240, 556, 224, 552, 190, 540, 186, 500, 200, 430]);
    g.fillStyle = "#e6b48f";
    g.beginPath();
    g.arc(244, 572, 17, 0, 6.3);
    g.fill();
    blob("#3b4f7c", [372, 410, 440, 430, 430, 380, 372, 330, 356, 330, 346, 346, 352, 360, 372, 380, 380, 384, 340, 400]);
    g.beginPath();
    g.fillStyle = "#e6b48f";
    g.arc(356, 344, 15, 0, 6.3);
    g.fill();
    line("#6b3f22", 6, 226, 586, 480, 520);
    line("#f3ead6", 2.5, 230, 594, 482, 528);
  });
  frameG.add(picture(0.68, 0.88, mat("#ffffff", { map: portrait, roughness: 0.6 }), mat("#cf9f49", { metalness: 0.72, roughness: 0.36 }), PROFILE.gilt, 1));
  frameG.position.set(0.6, 2.05, 0);
  east.add(frameG);

  /* ── 서쪽: 첼로 케이스·메트로놈 ── */
  const west = walls.west;
  const cello = hotspot(new THREE.Group(), "cello");
  const caseBack = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelOffset: -0.02, bevelSegments: 4 }), mat("#3f6549", { roughness: 0.36 }));
  caseBack.castShadow = true;
  cello.add(caseBack);
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(celloShape(0.9)), mat("#9a3345", { surface: "velvet", roughness: 1 }));
  inner.position.set(0, 0.08, 0.185);
  cello.add(inner);
  // 뚜껑: 왼쪽 경첩
  const caseLid = new THREE.Group();
  caseLid.position.set(-0.4, 0, 0.18);
  const lidMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(celloShape(), { depth: 0.035, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.03, bevelOffset: -0.035, bevelSegments: 6 }), mat("#477353", { roughness: 0.34 }));
  lidMesh.castShadow = true;
  lidMesh.position.z = 0.012;
  lidMesh.position.x = 0.4;
  const latch = box(0.17, 0.11, 0.022, brass(), 0.4, 0.85, 0.078);
  const clasps = new Kit();
  for (const [x, y] of [[0.8, 0.24], [0.71, 0.9], [0.52, 1.5]]) clasps.box(0.05, 0.04, 0.05, x - 0.012, y, 0.02).add(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 10), place(x + 0.012, y, 0.045));
  clasps.add(pipe([[0.735, 0.6, 0.03], [0.79, 0.63, 0.04], [0.79, 0.77, 0.04], [0.735, 0.8, 0.03]], 0.012));
  caseLid.add(clasps.mesh(brass()));
  const latchTex = canvasTexture(384, 192, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f0cf86";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#1e0f0b";
    g.font = "40px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♩♪♫", 64, 34);
  });
  const latchFace = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), mat("#ffffff", { map: latchTex, roughness: 0.45 }));
  latchFace.position.set(0.4, 0.85, 0.0905);
  caseLid.add(lidMesh, latch, latchFace);
  cello.add(caseLid);
  const crankItem = new THREE.Group();
  crankItem.add(box(0.12, 0.018, 0.018, brass(), 0, 0, 0));
  const ck = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 14), brass());
  ck.position.x = 0.08;
  crankItem.add(ck);
  crankItem.position.set(0, 0.7, 0.2);
  const caseGlow = new THREE.PointLight("#ffd27a", 0, 1.5, 1.5);
  caseGlow.position.set(0, 0.9, 0.6);
  cello.add(crankItem, caseGlow);
  cello.add(hitBox(0.9, 1.85, 0.4, 0, 0.9, 0.15));
  cello.rotation.x = -0.12; // 벽에 기대 있다
  cello.position.set(0.9, 0, 0.28);
  west.add(cello);

  const metronome = hotspot(new THREE.Group(), "metronome");
  metronome.add(cabinet(0.56, 0.85, 0.42, 1));
  const pyramid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.13, 0.36, 4), mat("#9a5530", { surface: "wood", roughness: 0.38 }));
  pyramid.castShadow = true;
  pyramid.rotation.y = Math.PI / 4;
  pyramid.position.set(0, 1.055, 0.28);
  const arm = new THREE.Group();
  // 앞면의 눈금판과 추
  const tilt = new THREE.Group();
  tilt.position.set(0, 0.89, 0.372);
  tilt.rotation.x = -0.17;
  const scaleTex = canvasTexture(128, 384, (g) => {
    g.fillStyle = "#f2e4bf";
    g.fillRect(0, 0, 128, 384);
    g.fillStyle = "#5a3a22";
    for (let i = 0; i < 13; i++) g.fillRect(i % 2 ? 44 : 30, 24 + i * 27, i % 2 ? 40 : 68, 4);
  });
  const scalePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.25), mat("#ffffff", { map: scaleTex, roughness: 0.6 }));
  scalePlate.position.set(0, 0.145, -0.004);
  arm.position.z = 0.012;
  arm.add(box(0.007, 0.31, 0.004, brass(), 0, 0.155, 0), box(0.042, 0.034, 0.016, brass(), 0, 0.2, 0, 0.006));
  tilt.add(scalePlate, arm);
  const plinth = new Kit();
  plinth.box(0.23, 0.03, 0.23, 0, 0.865, 0.28).box(0.08, 0.02, 0.08, 0, 1.235, 0.28);
  metronome.add(pyramid, tilt, plinth.mesh(mat("#7a3f25", { surface: "wood", roughness: 0.4 })));
  metronome.add(hitBox(0.3, 0.45, 0.3, 0, 1.05, 0.32));
  metronome.position.set(-1.4, 0, 0);
  west.add(metronome);

  const violin = hotspot(new THREE.Group(), "violin");
  const varnish = mat("#c06a34", { surface: "wood", roughness: 0.22 });
  const VS = 1.15;
  const vBody = new THREE.Mesh(new THREE.ExtrudeGeometry(violinShape(VS), { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelOffset: -0.004, bevelSegments: 4 }), varnish);
  vBody.castShadow = true;
  const black = new Kit();
  black.box(0.028, 0.29, 0.012, 0, 0.45, 0.062); // 지판
  black.add(new THREE.BoxGeometry(0.03, 0.12, 0.01), place(0, 0.085, 0.052));
  black.add(new THREE.SphereGeometry(0.03, 16, 8), new THREE.Matrix4().makeScale(1, 1.2, 0.35).setPosition(-0.052, 0.045, 0.048));
  for (const s of [-1, 1]) black.add(pipe([[s * 0.045, 0.235, 0.0435], [s * 0.034, 0.215, 0.0435], [s * 0.044, 0.18, 0.0435], [s * 0.054, 0.15, 0.0435], [s * 0.043, 0.13, 0.0435]], 0.0032, 20, 6));
  for (const [s, y] of [[-1, 0.62], [1, 0.635], [-1, 0.65], [1, 0.665]]) black.add(new THREE.CylinderGeometry(0.0045, 0.007, 0.06, 8), place(s * 0.022, y, 0.05, [0, 0, (s * Math.PI) / 2]));
  const neck = new Kit();
  neck.add(pipe([[0, 0.39, 0.04], [0, 0.6, 0.045], [0, 0.68, 0.045]], 0.013, 12));
  neck.add(new THREE.TorusGeometry(0.014, 0.011, 10, 20), place(0, 0.695, 0.04, [0, Math.PI / 2, 0]));
  neck.box(0.05, 0.028, 0.006, 0, 0.19, 0.058); // 줄 받침
  const strings = new Kit();
  [-0.009, -0.003, 0.003].forEach((x) => strings.add(rod([x * 1.4, 0.13, 0.062], [x, 0.66, 0.071], 0.0009, 0.0009, 5)));
  strings.add(pipe([[0.0126, 0.13, 0.062], [0.014, 0.2, 0.074], [0.03, 0.26, 0.07], [0.022, 0.3, 0.09]], 0.0009, 16, 5)); // 끊어진 줄
  violin.add(vBody, black.mesh(mat("#1c1414", { roughness: 0.3 })), neck.mesh(varnish), strings.mesh(mat("#f0ead8", { surface: false, roughness: 0.3 })));
  const peg = turned([[0.02, 0], [0.008, 0.02], [0.007, 0.07], [0.016, 0.08], [0, 0.088]], brass(), 14);
  peg.rotation.x = Math.PI / 2;
  peg.position.set(0.028, 0.6, -0.01);
  violin.add(peg);
  violin.rotation.z = 0.5;
  violin.position.set(-0.36, 1.5, 0.02);
  west.add(violin);
  const westFill = new THREE.PointLight("#ffcf8a", 2, 4, 1.5);
  westFill.position.set(0, 2.2, 1.6);
  west.add(westFill);

  /* ── 남쪽: 문 ── */
  const south = walls.south;
  const DW = 1.1, DH = 2.3;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  south.add(panelling(-HALF, -DW / 2 - 0.12), panelling(DW / 2 + 0.12, HALF));
  // 문 너머: 위로 오르는 계단
  const beyond = new THREE.Group();
  for (let i = 0; i < 8; i++) beyond.add(box(DW, 0.18, 0.3, mat("#8a5a3a", { surface: "wood" }), 0, 0.09 + i * 0.18, -0.3 - i * 0.3));
  const beyondLight = new THREE.PointLight("#ffe0a0", 0, 4, 1.5);
  beyondLight.position.set(0, 2, -1.5);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const casing = moulding(DW, DH, PROFILE.casing, wood(), true, 1.1);
  casing.position.y = DH / 2;
  south.add(casing);
  for (const s of [-1, 1]) south.add(box(0.03, DH, 0.14, wood(), s * (DW / 2 + 0.012), DH / 2, -0.06));
  south.add(box(DW + 0.05, 0.03, 0.14, wood(), 0, DH + 0.012, -0.06), box(DW + 0.34, 0.05, 0.1, wood(), 0, DH + 0.14, 0.05));
  const door = hotspot(new THREE.Group(), "door");
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-DW / 2, 0, 0);
  doorHinge.add(
    doorLeaf(DW, DH, 0.06, mat("#8c5232", { surface: "wood", roughness: 0.44 }), mat("#7e482b", { surface: "wood", roughness: 0.44 }), [
      [0.5, 0.885, 0.7, 0.11],
      [0.29, 0.25, 0.3, 0.34],
      [0.71, 0.25, 0.3, 0.34],
      [0.5, 0.63, 0.7, 0.26],
    ])
  );
  for (const y of [0.3, DH - 0.3]) {
    const h = hinge(brass(), 0.13);
    h.position.set(0.006, y, 0.034);
    doorHinge.add(h);
  }
  const lockTex = canvasTexture(384, 384, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f0cf86";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#1e0f0b";
    g.font = "96px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("♪", 64, 70);
  });
  const lockPlate = new THREE.Group();
  const lockFace = new THREE.Mesh(new THREE.CircleGeometry(0.115, 40), mat("#ffffff", { map: lockTex, metalness: 0.2, roughness: 0.4 }));
  lockFace.position.z = 0.0215;
  const lockRim = turned([[0, 0], [0.145, 0], [0.15, 0.008], [0.146, 0.022], [0.13, 0.03], [0.115, 0.022], [0, 0.02]], brass(), 44);
  lockRim.rotation.x = Math.PI / 2;
  lockPlate.add(lockRim, lockFace);
  lockPlate.position.set(DW / 2, 1.45, 0.034);
  const knobD = doorKnob(brass(), false);
  knobD.position.set(DW - 0.09, 1.05, 0.03);
  doorHinge.add(lockPlate, knobD);
  door.add(doorHinge);
  south.add(door);

  const posterTex = canvasTexture(900, 1200, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f5ead0";
    g.fillRect(0, 0, 300, 400);
    g.strokeStyle = "#8a2a2a";
    g.lineWidth = 6;
    g.strokeRect(12, 12, 276, 376);
    g.fillStyle = "#4a1f24";
    g.textAlign = "center";
    g.font = "bold 30px serif";
    g.fillText("H의 연주회", 150, 70);
    g.font = "16px sans-serif";
    g.fillText("단 한 명의 관객을 위하여", 150, 100);
    PROGRAM.forEach((p, i) => {
      g.font = "48px serif";
      g.textAlign = "left";
      g.fillText(p.sym, 34, 175 + i * 75);
      g.font = "17px sans-serif";
      g.fillText(`${i + 1}부  ${p.title.split(" — ")[0]}`, 90, 165 + i * 75);
      g.font = "13px sans-serif";
      g.fillText(p.title.split(" — ")[1], 90, 186 + i * 75);
    });
  });
  const poster = hotspot(new THREE.Group(), "poster");
  poster.add(picture(0.74, 0.99, mat("#ffffff", { map: posterTex, roughness: 0.8 }), mat("#cf9f49", { metalness: 0.72, roughness: 0.36 }), PROFILE.plain, 1.1));
  poster.position.set(-1.9, 1.7, 0);
  south.add(poster);

  const stand = hotspot(new THREE.Group(), "stand");
  const iron = mat("#3a3a40", { metalness: 0.6, roughness: 0.38 });
  const standBody = new Kit();
  standBody.add(rod([0, 0.18, 0], [0, 0.72, 0], 0.014)).add(rod([0, 0.7, 0], [0, 1.16, 0], 0.0095)).add(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), place(0, 0.7, 0));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    standBody.add(pipe([[0, 0.36, 0], [Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.08], [Math.cos(a) * 0.2, 0.09, Math.sin(a) * 0.2], [Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25]], 0.009));
    standBody.add(new THREE.SphereGeometry(0.014, 10, 8), place(Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25));
  }
  const desk = box(0.5, 0.34, 0.012, iron, 0, 1.2, 0);
  desk.rotation.x = -0.35;
  const lip = box(0.5, 0.014, 0.05, iron, 0, 1.045, 0.078);
  lip.rotation.x = -0.35;
  const paperTex = canvasTexture(300, 240, (g) => {
    g.fillStyle = "#f7edd2";
    g.fillRect(0, 0, 300, 240);
    g.fillStyle = "#8b7350";
    for (let i = 0; i < 4; i++) g.fillRect(40, 60 + i * 32, i === 3 ? 90 : 220 - (i % 2) * 30, 6);
  });
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.24), mat("#ffffff", { map: paperTex, roughness: 0.85 }));
  note.position.set(0, 1.203, 0.009);
  note.rotation.x = -0.35;
  stand.add(standBody.mesh(iron), desk, lip, note);
  stand.position.set(1.7, 0, 0.8);
  south.add(stand);

  /* ── 상태 반영 ── */
  let wound = false;
  return {
    scene,
    shade: [{ half: HALF, height: HEIGHT }],
    walk: { half: HALF, solids: [piano, bench, candelabra, gram, musicBox, cello, metronome, stand] },
    closeups: {
      piano: { scene: "north", eye: v(0.2, 1.7, -1.4), look: v(0.2, 1.05, -3.2), hotspots: ["piano"] },
      musicBox: { scene: "east", eye: v(2.5, 1.45, 0.6), look: v(3.25, 1.0, 0.6), hotspots: ["musicBox"] },
      cello: { scene: "west", eye: v(-1.6, 1.25, -0.9), look: v(-3.3, 0.9, -0.9), hotspots: ["cello", "violin"] },
      poster: { scene: "south", eye: v(1.9, 1.65, 1.8), look: v(1.9, 1.65, 3.5), hotspots: ["poster"] },
    },
    sync(s, animate) {
      const f = s.flags;
      animate(lid, { rotation: e(f.pianoOpen ? -1.2 : 0, 0, 0) });
      noteKey.visible = !!f.pianoOpen && !f.keyTaken;
      keyGlow.intensity = noteKey.visible ? 1.5 : 0;

      animate(caseLid, { rotation: e(0, f.caseOpen ? -2.5 : 0, 0) });
      crankItem.visible = !!f.caseOpen && !f.crankTaken;
      caseGlow.intensity = crankItem.visible ? 1.2 : 0;

      wound = !!f.boxWound;
      crank.visible = wound;
      animate(boxLid, { rotation: e(wound ? -1.9 : 0, 0, 0) });
      notes.forEach((n) => (n.visible = wound));

      animate(doorHinge, { rotation: e(0, f.doorOpen ? -1.7 : 0, 0) });
      beyondLight.intensity = f.doorOpen ? 4 : 0;
    },
    tick(t) {
      flames.forEach((f) => f.userData.tick(t));
      candleLight.intensity = 1.6 + Math.sin(t * 9) * 0.15 + Math.sin(t * 23) * 0.1;
      chandelier.intensity = 12 + Math.sin(t * 2.1) * 0.3;
      arm.rotation.z = Math.sin(t * Math.PI) * 0.35;
      if (wound) {
        cylinder.rotation.x = t * 0.8;
        crank.rotation.x = t * 1.5;
        notes.forEach((n) => {
          const p = (t * 0.25 + n.userData.phase) % 1;
          n.position.set(Math.sin(p * 6 + n.userData.phase * 9) * 0.15, 0.25 + p * 0.7, 0);
          (n.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI);
        });
      }
      record.rotation.y = t * 0.5;
    },
  };
}
