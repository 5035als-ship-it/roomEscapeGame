import * as THREE from "three";
import type { View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, textTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { ARROW_GRID, ARROW_START, BOTTLES, DUSTY } from "./cellar";

/**
 * 「지하 와인 저장고」 3D 버전.
 * 축축한 돌벽과 둥근 아치(볼트) 천장. 북쪽엔 통 선반과 큰 오크통, 동쪽엔 와인 랙과 상자·압착기,
 * 서쪽엔 시음 탁자, 남쪽엔 내려온 돌계단과 쇠창살 문.
 */

const HALF = 3.5;
const WALL_H = 2.2; // 옆벽 높이. 그 위로 아치 천장
const RISE = 1.2; // 아치가 솟는 높이
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const iron = () => mat("#2c2c2e", { metalness: 0.7, roughness: 0.5 });
const oak = () => mat("#6b4526", { roughness: 0.85 });
const darkOak = () => mat("#3a2414", { roughness: 0.9 });

const stoneTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#2a2521";
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++)
    for (let c = 0; c < 5; c++) {
      const x = c * 56 - (row % 2) * 28 + ((row * 7) % 3) * 4;
      const shade = 70 + ((row * 3 + c * 7) % 5) * 9;
      g.fillStyle = `rgb(${shade},${shade - 6},${shade - 12})`;
      g.beginPath();
      g.roundRect(x + 2, row * 32 + 2, 52, 28, 5);
      g.fill();
    }
  // 축축한 얼룩
  g.fillStyle = "rgba(40,70,40,0.18)";
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.ellipse((i * 97) % 256, (i * 61) % 256, 30, 14, 0, 0, Math.PI * 2);
    g.fill();
  }
});
stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  g.fillStyle = "#1a1612";
  g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      const s = 52 + ((r * 5 + c * 3) % 4) * 6;
      g.fillStyle = `rgb(${s},${s - 5},${s - 10})`;
      g.fillRect(c * 128 + 4 + (r % 2) * 10, r * 128 + 4, 118, 118);
    }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);

const endGrain = canvasTexture(128, 128, (g) => {
  g.fillStyle = "#6b4526";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "rgba(40,22,10,0.55)";
  g.lineWidth = 2;
  for (let y = 10; y < 128; y += 22) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  for (let r = 12; r < 64; r += 10) {
    g.beginPath();
    g.arc(64, 64, r, 0, Math.PI * 2);
    g.strokeStyle = "rgba(40,22,10,0.15)";
    g.stroke();
  }
});

/** 분필 화살표 (투명 바탕) */
function chalkTex(a: string, start: boolean) {
  return canvasTexture(128, 128, (g) => {
    g.strokeStyle = "#f4f0e4";
    g.fillStyle = "#f4f0e4";
    g.lineWidth = 11;
    g.lineCap = "round";
    g.translate(64, 64);
    if (a === "X") {
      g.beginPath();
      g.moveTo(-30, -30);
      g.lineTo(30, 30);
      g.moveTo(30, -30);
      g.lineTo(-30, 30);
      g.stroke();
      return;
    }
    const rot = { U: 0, R: Math.PI / 2, D: Math.PI, L: -Math.PI / 2 }[a as "U"];
    g.save();
    g.rotate(rot);
    g.beginPath();
    g.moveTo(0, 36);
    g.lineTo(0, -24);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -40);
    g.lineTo(-22, -14);
    g.lineTo(22, -14);
    g.closePath();
    g.fill();
    g.restore();
    if (start) {
      g.fillStyle = "#d9c8ee";
      [[-40, -40], [-30, -40], [-35, -31], [-45, -31], [-40, -22]].forEach(([x, y]) => {
        g.beginPath();
        g.arc(x, y, 6, 0, Math.PI * 2);
        g.fill();
      });
    }
  });
}

function candle(x: number, y: number, z: number, h = 0.16) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, h, 10), mat("#efe6d2"));
  stick.position.y = h / 2;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffb347" }));
  flame.scale.y = 1.8;
  flame.position.y = h + 0.03;
  flame.userData.noPick = true;
  g.add(stick, flame);
  g.position.set(x, y, z);
  return g;
}

/** 누운 통 (축이 z 방향). 마구리는 +z 쪽 */
function barrel(r: number, len: number, bodyMat: THREE.Material) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  [-len / 2 + 0.06, len / 2 - 0.06, -len / 6, len / 6].forEach((z) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.004, Math.max(0.01, r * 0.04), 6, 28), iron());
    hoop.position.z = z;
    g.add(hoop);
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 28), mat("#ffffff", { map: endGrain }));
  face.position.z = len / 2 + 0.002;
  g.add(face);
  return g;
}

/** 아치 꼭대기가 있는 끝벽 모양 (북·남). hole 이 있으면 구멍을 뚫는다 */
function endWallShape(hole?: THREE.Path) {
  const s = new THREE.Shape();
  s.moveTo(-HALF, 0);
  s.lineTo(HALF, 0);
  s.lineTo(HALF, WALL_H);
  s.absellipse(0, WALL_H, HALF, RISE, 0, Math.PI, false, 0);
  s.lineTo(-HALF, 0);
  if (hole) s.holes.push(hole);
  return s;
}

function stoneMat(rx: number, ry: number) {
  const t = stoneTex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return mat("#ffffff", { map: t, roughness: 0.95 });
}

function lathe(points: [number, number][], material: THREE.Material) {
  return new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 20), material);
}

export function createCellar3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#070504");
  scene.fog = new THREE.Fog("#070504", 6, 14);

  scene.add(new THREE.HemisphereLight("#7a6a5c", "#140e0a", 0.75));
  const lantern = new THREE.PointLight("#ffc880", 6, 0, 1.7);
  lantern.position.set(0, 2.9, 0);
  lantern.castShadow = true;
  lantern.shadow.mapSize.set(1024, 1024);
  lantern.shadow.bias = -0.002;
  scene.add(lantern);
  // 천장에 매달린 쇠 등잔
  const lamp = new THREE.Group();
  lamp.add(box(0.2, 0.22, 0.2, mat("#2a2a2a", { metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.6 }), 0, 0, 0));
  lamp.add(candle(0, -0.1, 0, 0.1));
  const lampChain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), iron());
  lampChain.position.y = 0.35;
  lamp.add(lampChain);
  lamp.position.set(0, 2.95, 0);
  lamp.traverse((o) => (o.userData.noPick = true));
  scene.add(lamp);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 아치 천장 (남북으로 길게 누운 반원통을 납작하게)
  const vault = new THREE.Group();
  const vaultMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(HALF, HALF, HALF * 2, 32, 1, true, Math.PI / 2, Math.PI),
    stoneMat(5, 3)
  );
  (vaultMesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  vaultMesh.rotation.x = Math.PI / 2;
  vault.add(vaultMesh);
  [-2.4, -0.8, 0.8, 2.4].forEach((z) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(HALF - 0.03, 0.1, 6, 40, Math.PI), mat("#5c534a", { roughness: 0.95 }));
    rib.position.z = z;
    vault.add(rib);
  });
  vault.scale.set(1, RISE / HALF, 1);
  vault.position.y = WALL_H;
  vault.traverse((o) => (o.userData.noPick = true));
  scene.add(vault);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name === "east" || name === "west") {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, WALL_H), stoneMat(5, 1.6));
      p.position.y = WALL_H / 2;
      p.receiveShadow = true;
      g.add(p);
      g.add(box(HALF * 2, 0.14, 0.12, mat("#5c534a"), 0, WALL_H, 0.06)); // 아치가 시작되는 돌띠
    }
    walls[name] = g;
    scene.add(g);
  }
  // 북쪽 끝벽 (ShapeGeometry 의 UV 는 미터 단위라 반복 비율만 맞춘다)
  {
    const m = stoneMat(0.7, 0.7);
    walls.north.add(new THREE.Mesh(new THREE.ShapeGeometry(endWallShape(), 24), m));
  }

  /* ── 북쪽: 통 선반 · 벽 촛대 · 큰 오크통 · 물방울 ── */
  const north = walls.north;
  const rack = hotspot(new THREE.Group(), "barrelRack");
  const chalks: THREE.Mesh[] = [];
  const RX = [-0.96, -0.32, 0.32, 0.96];
  const RY = [1.56, 0.94, 0.32];
  ARROW_GRID.forEach((row, r) =>
    [...row].forEach((a, c) => {
      const b = barrel(0.29, 0.85, oak());
      b.position.set(RX[c], RY[r], 0.48);
      rack.add(b);
      const ch = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.46),
        new THREE.MeshBasicMaterial({ map: chalkTex(a, c === ARROW_START.c && r === ARROW_START.r), transparent: true, depthWrite: false })
      );
      ch.position.set(RX[c], RY[r], 0.91);
      chalks.push(ch);
      rack.add(ch);
    })
  );
  RY.forEach((y) => rack.add(box(2.7, 0.05, 0.9, darkOak(), 0, y - 0.31, 0.48)));
  [-1.33, 1.33].forEach((x) => rack.add(box(0.08, 1.95, 0.9, darkOak(), x, 0.97, 0.48)));
  const caption = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.22),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(512, 64, (g) => {
        g.fillStyle = "#f4f0e4";
        g.font = "bold 30px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("포도에서 출발 → ✕ 에서 멈출 것", 256, 34);
      }),
      transparent: true,
      depthWrite: false,
    })
  );
  caption.position.set(0, 2.03, 0.02);
  rack.add(caption);
  rack.add(hitBox(2.7, 1.95, 0.95, 0, 0.97, 0.48));
  rack.position.set(-1.65, 0, 0);
  north.add(rack);

  const sconce = hotspot(new THREE.Group(), "sconce");
  sconce.add(box(0.06, 0.16, 0.03, iron(), 0, 0, 0.015));
  sconce.add(box(0.03, 0.03, 0.18, iron(), 0, -0.04, 0.1));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.04, 12), iron());
  cup.position.set(0, -0.01, 0.19);
  sconce.add(cup);
  const sconceCandle = candle(0, 0.01, 0.19, 0.14);
  sconce.add(sconceCandle);
  const sconceLight = new THREE.PointLight("#ffb860", 0, 4.5, 1.4);
  sconceLight.position.set(0, 0.3, 0.4);
  sconce.add(sconceLight);
  sconce.add(hitBox(0.3, 0.45, 0.35, 0, 0.05, 0.15));
  sconce.position.set(0.15, 1.7, 0);
  north.add(sconce);

  const cask = hotspot(new THREE.Group(), "bigCask");
  const bigBarrel = barrel(0.72, 1.3, mat("#7a4a28", { roughness: 0.8 }));
  bigBarrel.position.set(0, 0.84, 0.8);
  cask.add(bigBarrel);
  [-0.5, 0.5].forEach((x) => cask.add(box(0.14, 0.28, 1.2, darkOak(), x, 0.14, 0.8)));
  const brand = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.14),
    new THREE.MeshBasicMaterial({ map: textTexture("H · 1881", 256, 72, { bg: "rgba(0,0,0,0)", color: "#e8d8b8", font: "bold 40px serif" }), transparent: true, depthWrite: false })
  );
  brand.position.set(0, 1.3, 1.456);
  cask.add(brand);
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({ color: "#0b0705" }));
  hole.position.set(0, 0.84, 1.455);
  cask.add(hole);
  const hatch = new THREE.Group();
  hatch.position.set(-0.17, 0.84, 1.47);
  hatch.add(box(0.34, 0.34, 0.025, mat("#3a3a3a", { metalness: 0.6, roughness: 0.5 }), 0.17, 0, 0));
  const dirFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.16),
    mat("#ffffff", {
      map: canvasTexture(128, 128, (g) => {
        g.fillStyle = "#8a8f99";
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = "#1a1a1a";
        g.font = "bold 40px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("↑", 64, 24);
        g.fillText("↓", 64, 104);
        g.fillText("←", 24, 64);
        g.fillText("→", 104, 64);
        g.beginPath();
        g.arc(64, 64, 12, 0, Math.PI * 2);
        g.fill();
      }),
      metalness: 0.4,
      roughness: 0.4,
    })
  );
  dirFace.position.set(0.17, 0, 0.014);
  hatch.add(dirFace);
  cask.add(hatch);
  const corkscrew = new THREE.Group();
  corkscrew.add(box(0.14, 0.02, 0.02, mat("#8a6a40"), 0, 0.05, 0));
  const spiral = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => v(Math.cos(i * 0.8) * 0.012, 0.04 - i * 0.005, Math.sin(i * 0.8) * 0.012))),
      48,
      0.004,
      6
    ),
    mat("#c9ccd2", { metalness: 0.9, roughness: 0.2 })
  );
  corkscrew.add(spiral);
  corkscrew.position.set(0, 0.84, 1.48);
  const caskGlow = new THREE.PointLight("#ffe0a0", 0, 1.2, 1.5);
  caskGlow.position.set(0, 0.95, 1.8);
  cask.add(corkscrew, caskGlow);
  cask.add(hitBox(1.5, 1.6, 1.4, 0, 0.8, 0.8));
  cask.position.set(1.9, 0, 0);
  north.add(cask);

  const drip = hotspot(new THREE.Group(), "drip");
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), mat("#2c3a40", { roughness: 0.1, metalness: 0.3 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0, 0.006, 0.75);
  puddle.scale.set(1.3, 0.8, 1);
  const stain = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.4), new THREE.MeshBasicMaterial({ color: "#1d2a22", transparent: true, opacity: 0.5 }));
  stain.position.set(0, 1.6, 0.01);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), mat("#9ec4d4", { roughness: 0.1, metalness: 0.2 }));
  drop.scale.y = 1.6;
  drop.position.set(0, 3, 0.75);
  drip.add(puddle, stain, drop, hitBox(0.6, 0.8, 0.6, 0, 0.4, 0.75));
  drip.position.set(0.75, 0, 0);
  north.add(drip);

  /* ── 동쪽: 와인 랙 · 상자 · 압착기 ── */
  const east = walls.east;
  const wineRack = hotspot(new THREE.Group(), "wineRack");
  const RACK_X = -0.9;
  wineRack.add(box(2.5, 1.55, 0.04, darkOak(), RACK_X, 1.2, 0.03));
  [0.58, 1.18, 1.78].forEach((y) => wineRack.add(box(2.5, 0.05, 0.56, oak(), RACK_X, y, 0.3)));
  for (let i = 0; i <= 4; i++) wineRack.add(box(0.05, 1.25, 0.56, oak(), RACK_X - 1.2 + i * 0.6, 1.18, 0.3));
  [-1.2, 1.2].forEach((x) => wineRack.add(box(0.06, 0.6, 0.06, darkOak(), RACK_X + x, 0.3, 0.5)));
  const bottleAt = (i: number) => ({ x: RACK_X - 0.9 + (i % 4) * 0.6, y: i < 4 ? 1.29 : 0.69 });
  const makeBottle = (i: number, dusty = false) => {
    const b = BOTTLES[i];
    const g = new THREE.Group();
    const glass = mat(dusty ? "#4a5a46" : "#1d2a1c", { roughness: dusty ? 0.9 : 0.25, metalness: 0.1 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.32, 16), glass);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.2;
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    shoulder.rotation.x = Math.PI / 2;
    shoulder.position.z = 0.36;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), glass);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 0.48;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.06, 14), mat(LOCK_COLORS[b.wax][1], { roughness: 0.5 }));
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.55;
    g.add(body, shoulder, neck, cap);
    if (b.broken) {
      const crack = box(0.07, 0.01, 0.006, mat("#0a0a0a"), 0, 0, 0.582);
      crack.rotation.z = 0.7;
      const chip = box(0.02, 0.02, 0.01, mat("#1d2a1c"), 0.02, 0.02, 0.58);
      g.add(crack, chip);
    }
    const p = bottleAt(i);
    g.position.set(p.x, p.y, dusty ? 0.1 : 0);
    if (dusty) g.rotation.z = 0.08;
    return g;
  };
  BOTTLES.forEach((b, i) => {
    if (i !== DUSTY) wineRack.add(makeBottle(i));
    const p = bottleAt(i);
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.08),
      mat("#ffffff", { map: textTexture(b.name, 192, 44, { bg: "#d8c9a0", color: "#3a2414", font: "bold 28px sans-serif" }) })
    );
    tag.position.set(p.x, p.y - 0.165, 0.585);
    wineRack.add(tag);
  });
  wineRack.add(hitBox(2.5, 1.4, 0.6, RACK_X, 1.15, 0.3));
  east.add(wineRack);
  const dustyBottle = hotspot(new THREE.Group(), "dustyBottle");
  dustyBottle.add(makeBottle(DUSTY, true));
  const dp = bottleAt(DUSTY);
  dustyBottle.add(hitBox(0.3, 0.3, 0.3, dp.x, dp.y, 0.6));
  east.add(dustyBottle);
  const rackLight = new THREE.PointLight("#ffcf8a", 2.2, 4, 1.5);
  rackLight.position.set(RACK_X, 2.1, 1.4);
  east.add(rackLight);
  east.add(candle(RACK_X + 1.0, 1.805, 0.3, 0.12));

  const crate = hotspot(new THREE.Group(), "crate");
  const crateWood = mat("#7a5530", { roughness: 0.9 });
  crate.add(box(0.8, 0.04, 0.5, crateWood, 0, 0.02, 0));
  crate.add(box(0.8, 0.46, 0.03, crateWood, 0, 0.25, 0.235));
  crate.add(box(0.8, 0.46, 0.03, crateWood, 0, 0.25, -0.235));
  crate.add(box(0.03, 0.46, 0.5, crateWood, -0.385, 0.25, 0));
  crate.add(box(0.03, 0.46, 0.5, crateWood, 0.385, 0.25, 0));
  crate.add(box(0.7, 0.1, 0.4, mat("#c9a860", { roughness: 1 }), 0, 0.38, 0)); // 짚
  const crateH = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.2),
    new THREE.MeshBasicMaterial({ map: textTexture("H", 64, 64, { bg: "rgba(0,0,0,0)", color: "#2a1608", font: "bold 50px serif" }), transparent: true, depthWrite: false })
  );
  crateH.position.set(-0.2, 0.22, 0.252);
  const dialPlate = box(0.2, 0.09, 0.02, mat("#b8893a", { metalness: 0.7, roughness: 0.35 }), 0.12, 0.38, 0.26);
  const digits = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.06),
    mat("#ffffff", { map: textTexture("0 0 0 0", 128, 48, { bg: "#2a1d10", color: "#e8dcc0", font: "bold 30px monospace" }) })
  );
  digits.position.set(0.12, 0.38, 0.271);
  crate.add(crateH, dialPlate, digits);
  const crateLid = new THREE.Group();
  crateLid.position.set(0, 0.48, -0.25);
  crateLid.add(box(0.84, 0.04, 0.52, mat("#6a4828", { roughness: 0.9 }), 0, 0.02, 0.26));
  crate.add(crateLid);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13), mat("#efe3c6"));
  card.rotation.set(-Math.PI / 2 + 0.2, 0, 0.15);
  card.position.set(0, 0.45, 0.05);
  const crateGlow = new THREE.PointLight("#ffe0a0", 0, 1.2, 1.5);
  crateGlow.position.set(0, 0.9, 0.3);
  crate.add(card, crateGlow, hitBox(0.9, 0.6, 0.6, 0, 0.3, 0));
  crate.position.set(1.2, 0, 0.35);
  east.add(crate);

  const press = hotspot(new THREE.Group(), "winePress");
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.5, 20), oak());
  tub.position.y = 0.25;
  tub.castShadow = true;
  press.add(tub);
  [0.12, 0.38].forEach((y) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.352, 0.015, 6, 24), iron());
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    press.add(hoop);
  });
  [-0.42, 0.42].forEach((x) => press.add(box(0.08, 1.4, 0.08, darkOak(), x, 0.7, 0)));
  press.add(box(0.95, 0.1, 0.12, darkOak(), 0, 1.4, 0));
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), mat("#6a6a6a", { metalness: 0.7 }));
  screw.position.y = 0.95;
  press.add(screw);
  const pressBar = box(0.6, 0.04, 0.04, darkOak(), 0, 1.15, 0);
  press.add(pressBar);
  press.add(box(0.6, 0.06, 0.6, darkOak(), 0, 0.53, 0));
  press.position.set(2.5, 0, 0.5);
  east.add(press);

  /* ── 서쪽: 시음 탁자 ── */
  const west = walls.west;
  const table = new THREE.Group();
  table.add(box(1.9, 0.06, 0.8, mat("#5a3a22", { roughness: 0.6 }), 0, 0.78, 0.65));
  table.add(box(1.8, 0.14, 0.7, mat("#4a2e18"), 0, 0.68, 0.65));
  [[-0.85, 0.32], [0.85, 0.32], [-0.85, 0.98], [0.85, 0.98]].forEach(([x, z]) => table.add(box(0.08, 0.62, 0.08, darkOak(), x, 0.31, z)));
  table.traverse((o) => (o.userData.noPick = true));
  west.add(table);

  const drawer = hotspot(new THREE.Group(), "drawer");
  const drawerG = new THREE.Group();
  drawerG.add(box(0.52, 0.12, 0.025, mat("#6b4528"), 0, 0, 0.3));
  drawerG.add(box(0.48, 0.02, 0.58, mat("#3a2414"), 0, -0.05, 0));
  [-0.235, 0.235].forEach((x) => drawerG.add(box(0.02, 0.09, 0.58, mat("#3a2414"), x, -0.01, 0)));
  const lockPlate = box(0.22, 0.07, 0.015, mat("#8a8f99", { metalness: 0.7, roughness: 0.35 }), 0, 0, 0.318);
  drawerG.add(lockPlate);
  for (let k = 0; k < 4; k++) {
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), mat("#cfc8bc"));
    dot.rotation.x = Math.PI / 2;
    dot.position.set(-0.075 + k * 0.05, 0, 0.328);
    drawerG.add(dot);
  }
  const parchment = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), mat("#d8c9a0"));
  parchment.rotation.set(-Math.PI / 2, 0, 0.1);
  parchment.position.set(-0.08, -0.035, 0.02);
  const gateKey = new THREE.Group();
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 16), iron());
  keyRing.rotation.x = -Math.PI / 2;
  gateKey.add(keyRing, box(0.12, 0.012, 0.012, iron(), 0.09, 0, 0), box(0.012, 0.012, 0.03, iron(), 0.14, 0, 0.015));
  gateKey.position.set(0.1, -0.025, 0.05);
  const drawerGlow = new THREE.PointLight("#ffe0a0", 0, 1, 1.5);
  drawerGlow.position.set(0, 0.25, 0.3);
  drawerG.add(parchment, gateKey, drawerGlow);
  drawerG.position.set(0, 0.67, 0.7);
  drawer.add(drawerG);
  drawer.add(hitBox(0.56, 0.16, 0.12, 0, 0.67, 1.02));
  west.add(drawer);

  const candleStub = hotspot(new THREE.Group(), "candleStub");
  const waxPool = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mat("#efe6d2"));
  waxPool.rotation.x = -Math.PI / 2;
  waxPool.position.y = 0.002;
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.1, 12), mat("#efe6d2"));
  stub.position.y = 0.05;
  const wick = box(0.004, 0.02, 0.004, mat("#111"), 0, 0.11, 0);
  const stubG = new THREE.Group();
  stubG.add(stub, wick);
  candleStub.add(waxPool, stubG, hitBox(0.16, 0.2, 0.16, 0, 0.08, 0));
  candleStub.position.set(-0.6, 0.81, 0.6);
  west.add(candleStub);

  const decanter = hotspot(new THREE.Group(), "decanter");
  const glassMat = () => mat("#c8d8e0", { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide });
  decanter.add(lathe([[0.001, 0], [0.12, 0.01], [0.14, 0.06], [0.1, 0.13], [0.03, 0.2], [0.028, 0.32], [0.04, 0.34]], glassMat()));
  const wineIn = lathe([[0.001, 0.005], [0.115, 0.012], [0.13, 0.05], [0.001, 0.05]], mat("#5a1020", { roughness: 0.2 }));
  decanter.add(wineIn, hitBox(0.3, 0.36, 0.3, 0, 0.18, 0));
  decanter.position.set(0.2, 0.81, 0.55);
  west.add(decanter);

  const glasses = hotspot(new THREE.Group(), "glasses");
  [0, 0.16].forEach((x, k) => {
    const gl = lathe([[0.001, 0], [0.04, 0.002], [0.004, 0.01], [0.004, 0.09], [0.03, 0.1], [0.045, 0.15], [0.04, 0.19]], glassMat());
    gl.position.x = x;
    glasses.add(gl);
    if (k === 0) {
      const w = lathe([[0.001, 0.1], [0.03, 0.105], [0.04, 0.13], [0.001, 0.13]], mat("#5a1020"));
      w.position.x = x;
      glasses.add(w);
    }
  });
  glasses.add(hitBox(0.32, 0.22, 0.16, 0.08, 0.1, 0));
  glasses.position.set(0.55, 0.81, 0.75);
  west.add(glasses);

  // 벽의 포도 그림과 양쪽 벽 촛불
  const vinePic = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.5),
    mat("#ffffff", {
      map: canvasTexture(256, 128, (g) => {
        g.fillStyle = "#3a2a1e";
        g.fillRect(0, 0, 256, 128);
        g.strokeStyle = "#6b4a2a";
        g.lineWidth = 10;
        g.strokeRect(0, 0, 256, 128);
        g.strokeStyle = "#3f6a32";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(20, 40);
        g.quadraticCurveTo(128, 0, 236, 40);
        g.stroke();
        g.fillStyle = "#5a2a5e";
        for (let k = 0; k < 5; k++)
          for (const [dx, dy] of [[0, 0], [-7, 0], [7, 0], [-4, 8], [4, 8], [0, 16]]) {
            g.beginPath();
            g.arc(48 + k * 40 + dx, 52 + (k % 2) * 10 + dy, 5, 0, Math.PI * 2);
            g.fill();
          }
      }),
    })
  );
  vinePic.position.set(0, 1.65, 0.02);
  vinePic.userData.noPick = true;
  west.add(vinePic);
  const wallCandles: THREE.PointLight[] = [];
  [-1.4, 1.4].forEach((x) => {
    west.add(box(0.04, 0.12, 0.12, iron(), x, 1.45, 0.06));
    west.add(candle(x, 1.51, 0.1, 0.14));
    const l = new THREE.PointLight("#ffb860", 1.3, 3.2, 1.5);
    l.position.set(x, 1.8, 0.35);
    west.add(l);
    wallCandles.push(l);
  });
  // 구석에 쌓인 통 (장식)
  const pile = new THREE.Group();
  [[-0.32, 0.3], [0.32, 0.3], [0, 0.82]].forEach(([x, y]) => {
    const b = barrel(0.28, 0.8, oak());
    b.position.set(x, y, 0.45);
    pile.add(b);
  });
  pile.traverse((o) => (o.userData.noPick = true));
  pile.position.set(-2.55, 0, 0);
  west.add(pile);

  /* ── 남쪽: 돌계단 · 쇠창살 문 · 감실 ── */
  const south = walls.south;
  const GW = 0.65; // 문 반쪽 너비
  const GH = 1.9; // 아치가 시작되는 높이
  const gateHole = new THREE.Path();
  gateHole.moveTo(-GW, 0);
  gateHole.lineTo(-GW, GH);
  gateHole.absarc(0, GH, GW, Math.PI, 0, true);
  gateHole.lineTo(GW, 0);
  gateHole.lineTo(-GW, 0);
  south.add(new THREE.Mesh(new THREE.ShapeGeometry(endWallShape(gateHole), 24), stoneMat(0.7, 0.7)));
  // 문틀 돌
  const frameStone = mat("#5c534a", { roughness: 0.95 });
  [-GW - 0.07, GW + 0.07].forEach((x) => south.add(box(0.14, GH, 0.2, frameStone, x, GH / 2, 0.05)));
  const archStone = new THREE.Mesh(new THREE.TorusGeometry(GW + 0.07, 0.08, 6, 24, Math.PI), frameStone);
  archStone.position.set(0, GH, 0.05);
  south.add(archStone);
  // 문 너머 통로
  const beyond = new THREE.Group();
  beyond.add(box(GW * 2, 0.04, 3, mat("#2a2520"), 0, -0.02, -1.5));
  [-GW - 0.05, GW + 0.05].forEach((x) => beyond.add(box(0.1, 2.6, 3, stoneMat(1, 1), x, 1.3, -1.5)));
  beyond.add(box(GW * 2 + 0.2, 0.1, 3, mat("#1a1612"), 0, 2.6, -1.5));
  beyond.add(box(GW * 2, 2.6, 0.1, mat("#3a2c1a"), 0, 1.3, -3));
  const beyondLight = new THREE.PointLight("#ffd9a0", 0, 4, 1.5);
  beyondLight.position.set(0, 1.6, -2.2);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);

  const gate = hotspot(new THREE.Group(), "gate");
  // 아치 부분 고정 창살
  const archBars = new THREE.Mesh(new THREE.TorusGeometry(GW - 0.03, 0.018, 6, 24, Math.PI), iron());
  archBars.position.set(0, GH, 0.02);
  gate.add(archBars);
  for (let k = 1; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    const bar = box(0.025, GW - 0.04, 0.025, iron(), Math.cos(a) * (GW - 0.04) / 2, GH + Math.sin(a) * (GW - 0.04) / 2, 0.02);
    bar.rotation.z = a - Math.PI / 2;
    gate.add(bar);
  }
  gate.add(box(GW * 2, 0.04, 0.04, iron(), 0, GH, 0.02));
  // 여닫히는 창살 (왼쪽 경첩)
  const gateHinge = new THREE.Group();
  gateHinge.position.set(-GW, 0, 0.02);
  for (let k = 0; k < 8; k++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, GH - 0.04, 8), iron());
    bar.position.set(0.08 + k * 0.163, GH / 2, 0);
    bar.castShadow = true;
    gateHinge.add(bar);
  }
  [0.3, 1.0, 1.7].forEach((y) => gateHinge.add(box(GW * 2 - 0.04, 0.05, 0.03, iron(), GW, y, 0)));
  gateHinge.add(box(0.12, 0.18, 0.05, mat("#4a4a4a", { metalness: 0.6 }), GW * 2 - 0.12, 1.05, 0.03));
  gateHinge.add(box(0.025, 0.06, 0.01, mat("#050505"), GW * 2 - 0.12, 1.05, 0.058));
  gate.add(gateHinge);
  // 쇠사슬과 버튼 자물쇠
  const chain = new THREE.Group();
  for (let k = 0; k < 13; k++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 12), mat("#6a6a6a", { metalness: 0.8, roughness: 0.4 }));
    link.scale.set(1.4, 1, 1);
    const x = -GW + 0.05 + k * 0.1;
    link.position.set(x, 1.0 - Math.sin((k / 12) * Math.PI) * 0.12, 0.06);
    link.rotation.y = k % 2 ? Math.PI / 2 : 0;
    chain.add(link);
  }
  const padlock = box(0.14, 0.16, 0.05, mat("#8a8f99", { metalness: 0.7, roughness: 0.35 }), 0, 0.8, 0.08);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 16, Math.PI), mat("#6a6a6a", { metalness: 0.8 }));
  shackle.position.set(0, 0.88, 0.08);
  chain.add(padlock, shackle);
  for (let k = 0; k < 4; k++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10), mat("#3a3a3a"));
    btn.rotation.x = Math.PI / 2;
    btn.position.set(-0.03 + (k % 2) * 0.06, 0.83 - Math.floor(k / 2) * 0.06, 0.108);
    chain.add(btn);
  }
  gate.add(chain);
  gate.add(hitBox(GW * 2, GH + GW, 0.2, 0, (GH + GW) / 2, 0.05));
  south.add(gate);

  const stairs = hotspot(new THREE.Group(), "stairs");
  for (let k = 0; k < 6; k++) {
    const h = (k + 1) * 0.3;
    stairs.add(box(0.36, h, 0.9, mat(k % 2 ? "#4a433c" : "#544c44", { roughness: 0.95 }), -k * 0.34, h / 2, 0.45));
  }
  stairs.add(box(0.06, 1.0, 0.06, darkOak(), 0.15, 0.8, 0.92)); // 난간 기둥
  stairs.position.set(-1.45, 0, 0);
  south.add(stairs);

  const niche = hotspot(new THREE.Group(), "niche");
  const nicheShape = new THREE.Shape();
  nicheShape.moveTo(-0.24, 0);
  nicheShape.lineTo(0.24, 0);
  nicheShape.lineTo(0.24, 0.35);
  nicheShape.absarc(0, 0.35, 0.24, 0, Math.PI, false);
  nicheShape.lineTo(-0.24, 0);
  const nicheDark = new THREE.Mesh(new THREE.ShapeGeometry(nicheShape), new THREE.MeshBasicMaterial({ color: "#0d0a08" }));
  nicheDark.position.z = 0.012;
  const nicheRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 20, Math.PI), frameStone);
  nicheRim.position.set(0, 0.35, 0.03);
  niche.add(nicheDark, nicheRim, box(0.58, 0.05, 0.16, frameStone, 0, -0.02, 0.06));
  const matchbox = new THREE.Group();
  matchbox.add(box(0.1, 0.035, 0.06, mat("#c0392b"), 0, 0, 0), box(0.1, 0.012, 0.062, mat("#e9c845"), 0, 0.005, 0));
  matchbox.position.set(0.02, 0.025, 0.08);
  niche.add(matchbox, hitBox(0.6, 0.65, 0.25, 0, 0.3, 0.08));
  niche.position.set(2.0, 1.3, 0);
  south.add(niche);
  const nicheLight = new THREE.PointLight("#ffcf8a", 1.2, 2.6, 1.5);
  nicheLight.position.set(1.4, 2.0, 0.8);
  south.add(nicheLight);

  const cobweb = hotspot(new THREE.Group(), "cobweb");
  const webTex = canvasTexture(256, 256, (g) => {
    g.strokeStyle = "rgba(230,226,218,0.75)";
    g.lineWidth = 1.5;
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * (Math.PI / 2);
      g.beginPath();
      g.moveTo(256, 0);
      g.lineTo(256 - Math.cos(a) * 250, Math.sin(a) * 250);
      g.stroke();
    }
    for (let r = 40; r < 250; r += 40) {
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * (Math.PI / 2);
        const rr = r * (k % 2 ? 0.9 : 1);
        const x = 256 - Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = "#111";
    g.beginPath();
    g.arc(190, 70, 8, 0, Math.PI * 2);
    g.fill();
  });
  const web = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: webTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  web.position.set(-0.45, -0.45, 0.03);
  cobweb.add(web, hitBox(0.8, 0.8, 0.1, -0.4, -0.4, 0.05));
  cobweb.position.set(HALF - 0.02, 2.2, 0);
  south.add(cobweb);

  const ratHole = hotspot(new THREE.Group(), "ratHole");
  const holeMesh = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: "#030202" }));
  holeMesh.position.z = 0.01;
  const eyes = [-0.025, 0.025].map((x) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: "#e0c060" }));
    m.position.set(x, 0.05, 0.015);
    return m;
  });
  ratHole.add(holeMesh, ...eyes, hitBox(0.3, 0.2, 0.15, 0, 0.08, 0.05));
  ratHole.position.set(2.9, 0, 0);
  south.add(ratHole);

  /* ── 상태 반영 ── */
  return {
    scene,
    walk: { half: HALF, solids: [rack, cask, wineRack, crate, press, table, pile, stairs] },
    closeups: {
      rack: { scene: "north", eye: v(-1.65, 1.05, -0.9), look: v(-1.65, 0.97, -3.2), hotspots: ["barrelRack", "sconce"] },
      cask: { scene: "north", eye: v(1.75, 1.15, -0.4), look: v(1.9, 0.85, -2.05), hotspots: ["bigCask", "drip"] },
      wineRack: { scene: "east", eye: v(1.35, 1.2, -0.9), look: v(3.3, 1.15, -0.9), hotspots: ["wineRack", "dustyBottle"] },
      crate: { scene: "east", eye: v(2.0, 1.25, 1.5), look: v(3.2, 0.4, 1.5), hotspots: ["crate", "winePress"] },
      table: { scene: "west", eye: v(-1.35, 1.5, 0), look: v(-3.0, 0.72, 0), hotspots: ["drawer", "candleStub", "decanter", "glasses"] },
      gate: { scene: "south", eye: v(0, 1.35, 1.4), look: v(0, 1.15, 3.5), hotspots: ["gate"] },
      niche: { scene: "south", eye: v(-2.1, 1.55, 1.9), look: v(-2.3, 1.6, 3.5), hotspots: ["niche", "cobweb"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const lit = !!f.sconceLit;
      chalks.forEach((c) => (c.visible = lit));
      caption.visible = lit;
      sconceCandle.visible = lit;
      sconceLight.intensity = lit ? 3 : 0;

      animate(hatch, { rotation: e(0, f.caskOpen ? -1.9 : 0, 0) });
      corkscrew.visible = !!f.caskOpen && !f.corkscrewTaken;
      caskGlow.intensity = corkscrew.visible ? 1.2 : 0;

      dustyBottle.visible = !f.bottleTaken;

      animate(crateLid, { rotation: e(f.crateOpen ? -1.75 : 0, 0, 0) });
      card.visible = !!f.crateOpen && !f.cardTaken;
      crateGlow.intensity = card.visible ? 1.2 : 0;

      animate(drawerG, { position: v(0, 0.67, f.drawerOpen ? 1.05 : 0.7) });
      parchment.visible = !!f.drawerOpen;
      gateKey.visible = !!f.drawerOpen && !f.keyTaken;
      drawerGlow.intensity = gateKey.visible ? 1 : 0;

      stubG.visible = !f.candleTaken;
      matchbox.visible = !f.matchesTaken;

      chain.visible = !f.chainOff;
      animate(gateHinge, { rotation: e(0, f.gateOpen ? 1.6 : 0, 0) });
      beyondLight.intensity = f.gateOpen ? 4 : 0;
    },
    tick(t) {
      const flick = Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08;
      lantern.intensity = 6 + flick * 2;
      if (sconceLight.intensity > 0) sconceLight.intensity = 3 + flick * 2;
      wallCandles.forEach((l, i) => (l.intensity = 1.3 + Math.sin(t * 11 + i * 2) * 0.12));
      // 천장에서 떨어지는 물방울
      const p = (t * 0.6) % 1;
      drop.position.y = 3.2 - p * p * 3.2;
      drop.visible = p < 0.97;
      puddle.scale.set(1.3 + (p > 0.95 ? 0.05 : 0), 0.8, 1);
      pressBar.rotation.y = Math.sin(t * 0.3) * 0.05;
    },
  };
}
