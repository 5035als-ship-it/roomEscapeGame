import * as THREE from "three";
import type { View3D } from "../engine/types";
import { halo } from "../engine/atmosphere";
import { paintClouds } from "../engine/outdoor";
import { cornice, dialWheels, drape, flame, Kit, moulding, picture, pipe, place, PROFILE, rod, rug, strip, swag, turned, wainscot } from "../engine/props";
import { planks, printed, seeded } from "../engine/surfaces";
import { settings } from "../engine/settings";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, type Room3D, svgTexture, textTexture, wallPiece } from "../engine/view3d";
import { arrivalArt, brakeReady, chartArt, cushionCloth, HANA_BAG, HANA_SEAT, menuArt, photoArt, postcardArt, routeArt, sheetSvg, SIGNALS } from "./train";

/**
 * 「밤하늘 기차」 3D 버전.
 * 객실은 폭 4.4m × 길이 8.8m, 옆벽 높이 2.34m 위로 둥근 천장(가운데 2.85m). 기차는 북쪽(-z)으로 달린다.
 * 벽마다 그룹을 하나씩 두고 "벽 = z 0, 방 안쪽 = +z, 오른쪽 = +x" 로 놓는다.
 * 옆벽 그룹의 가운데(x 0)는 그 벽을 볼 때 카메라가 서는 자리에 맞춘다 (EZ, WZ).
 */

const W = 2.2; // 가운데에서 옆벽까지
const L = 4.4; // 가운데에서 앞뒤 벽까지
const SIDE = 2.34;
const TOP = 2.85;
const EZ = 1.0;
const WZ = -1.2;
const ARC = (W * W + (TOP - SIDE) ** 2) / (2 * (TOP - SIDE)); // 천장 곡선의 반지름

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
type V3 = [number, number, number];

/** 폭신한 상자: 모서리가 둥글고, puff 만큼 윗면이 볼록하다. 무늬 좌표는 m 단위 */
function soft(w: number, h: number, d: number, r: number, puff = 0) {
  const n = 9;
  const k = 3;
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const nr = g.getAttribute("normal") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const half = [w / 2, h / 2, d / 2];
  const rr = Math.min(r, ...half.map((x) => x * 0.96));
  const at = (t: number, a: number) => {
    const i = Math.round(((t + 1) / 2) * n);
    const flat = half[a] - rr;
    if (i <= k) return -flat - rr * (1 - i / k);
    if (i >= n - k) return flat + rr * (1 - (n - i) / k);
    return -flat + (2 * flat * (i - k)) / (n - 2 * k);
  };
  const q = new THREE.Vector3();
  const c = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    o.fromBufferAttribute(nr, i);
    q.set(at(p.getX(i), 0), at(p.getY(i), 1), at(p.getZ(i), 2));
    c.set(...(q.toArray().map((x, a) => Math.max(rr - half[a], Math.min(half[a] - rr, x))) as V3));
    const dir = q.clone().sub(c).normalize();
    q.copy(c).addScaledVector(dir, rr);
    if (puff && dir.y > 0.01) {
      const [cx, cz] = [Math.cos((Math.PI * q.x) / w), Math.cos((Math.PI * q.z) / d)];
      const lift = Math.max(0, cx) * Math.max(0, cz);
      q.y += puff * lift * dir.y;
      dir.x += ((puff * Math.PI) / w) * Math.sin((Math.PI * q.x) / w) * cz * dir.y;
      dir.z += ((puff * Math.PI) / d) * Math.sin((Math.PI * q.z) / d) * cx * dir.y;
      dir.normalize();
    }
    p.setXYZ(i, q.x, q.y, q.z);
    nr.setXYZ(i, dir.x, dir.y, dir.z);
    const [ax, ay, az] = [Math.abs(o.x), Math.abs(o.y), Math.abs(o.z)];
    if (ay > ax && ay > az) uv.setXY(i, q.x, -q.z);
    else if (ax > az) uv.setXY(i, q.z, q.y);
    else uv.setXY(i, q.x, q.y);
  }
  g.userData.worldUv = true; // 무늬 좌표를 다시 매기지 않게
  return g;
}

/** 다섯 뿔 별 판. 앞이 +z, 뒤가 z 0 */
function starGeo(R: number, depth: number, r = R * 0.46) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i + Math.PI / 2;
    const q = i % 2 ? r : R;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  const b = Math.min(depth * 0.4, R * 0.1);
  return new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - b * 2), bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, b);
}

/** 별이 뜬 밤하늘. 가로로 이어 붙일 수 있다 */
const nightSky = (w: number, h: number, seed: number, clouds = false) =>
  canvasTexture(w, h, (g) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [[0, "#101a56"], [0.42, "#2a3f98"], [0.72, "#5f6fc4"], [1, "#b59fd6"]] as [number, string][]) s.addColorStop(t, c);
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    const r = seeded(seed);
    const n = Math.round((w * h) / 2100);
    for (let i = 0; i < n; i++) {
      const [x, y] = [r() * w, r() * h * 0.82];
      const big = i % 13 === 0;
      g.fillStyle = `rgba(255,${big ? 246 : 252},${big ? 205 : 240},${0.45 + r() * 0.55})`;
      g.beginPath();
      if (big) for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos((k * Math.PI) / 4) * (k % 2 ? 2 : 6.5), y + Math.sin((k * Math.PI) / 4) * (k % 2 ? 2 : 6.5));
      else g.arc(x, y, 0.8 + r() * 1.5, 0, 6.3);
      g.fill();
    }
    if (clouds) {
      g.globalAlpha = 0.75;
      paintClouds(g, w, h * 0.7, h * 0.9, 5, seed, h / 420);
      paintClouds(g, w, h * 0.92, h * 1.02, 6, seed + 3, h / 300);
    }
  });

/** 투명한 바탕의 구름 띠. dense 면 아래쪽을 가득 메우는 구름 바다 */
const cloudBand = (seed: number, dense: boolean) =>
  canvasTexture(2048, 512, (g) => {
    if (dense) {
      paintClouds(g, 2048, 330, 370, 8, seed, 1.7);
      paintClouds(g, 2048, 410, 450, 11, seed + 5, 2);
      const s = g.createLinearGradient(0, 400, 0, 512);
      s.addColorStop(0, "rgba(238,242,255,0)");
      s.addColorStop(1, "rgba(238,242,255,1)");
      g.fillStyle = s;
      g.fillRect(0, 400, 2048, 112);
    } else paintClouds(g, 2048, 130, 290, 6, seed, 1.3);
  });

/** 마름모로 누빈 벨벳. 가운데가 볼록하고 이음매가 패인다 */
const quiltCloth = () =>
  canvasTexture(256, 256, (g) => {
    g.fillStyle = "#2f489e";
    g.fillRect(0, 0, 256, 256);
    for (const [cx, cy] of [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]]) {
      g.save();
      g.translate(cx, cy);
      g.beginPath();
      for (const [x, y] of [[0, -128], [128, 0], [0, 128], [-128, 0]]) g.lineTo(x, y);
      g.clip();
      const s = g.createRadialGradient(0, -10, 4, 0, 0, 112);
      s.addColorStop(0, "#4a68cc");
      s.addColorStop(0.55, "#3a57b4");
      s.addColorStop(0.9, "#2a4292");
      s.addColorStop(1, "#1f3378");
      g.fillStyle = s;
      g.fillRect(-128, -128, 256, 256);
      g.restore();
    }
  });

export function createTrain3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1a2560");

  /* ───────────── 재질 (방 전체가 같이 쓴다) ───────────── */
  const wood = mat("#8f5230", { surface: "wood", roughness: 0.42 });
  const wallWood = planks({ tones: ["#a8683c", "#9f6138", "#b07042", "#985b34"], width: 0.2, length: 3, roughness: 0.48, wear: 0.3 });
  const dark = mat("#6d3b22", { surface: "wood", roughness: 0.48 });
  const gold = mat("#ecc264", { metalness: 0.62, roughness: 0.3 });
  const steel = mat("#c3cbdb", { metalness: 0.75, roughness: 0.3 });
  const navy = mat("#3752b0", { surface: "velvet", roughness: 0.9 });
  const cream = mat("#fbf4e4", { surface: "cloth", roughness: 0.95 });
  const wine = mat("#b8364a", { surface: "velvet", roughness: 0.92, side: THREE.DoubleSide });
  const red = mat("#e03a30", { surface: false, roughness: 0.25 });
  const black = mat("#15172a", { roughness: 0.35 });
  const ivory = mat("#f3e6c6", { surface: "paint", roughness: 0.7 });
  const quilt = printed(quiltCloth(), [0.17, 0.17], { relief: 2.2, roughness: 0.88 });
  const art = (inner: string, w: number, h: number, px: number, rough = 0.55) => mat("#ffffff", { map: svgTexture(sheetSvg(w, h, inner), px, Math.round((px * h) / w)), roughness: rough });
  const panel = (w: number, h: number, m: THREE.Material) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.receiveShadow = true;
    return p;
  };
  const ghost = <T extends THREE.Object3D>(o: T) => {
    o.traverse((c) => (c.userData.noPick = true));
    return o;
  };

  /* ───────────── 조명 ───────────── */
  scene.add(new THREE.HemisphereLight("#fff0d2", "#6a4a3a", 0.35));
  const MAIN = 6.5;
  const mainLight = new THREE.PointLight("#ffe2ae", MAIN, 0, 1.6);
  mainLight.position.set(0, 2.32, 0.1);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(1024, 1024);
  mainLight.shadow.bias = -0.002;
  mainLight.shadow.radius = 4;
  const frontLight = new THREE.PointLight("#ffe2ae", 3.2, 0, 1.6);
  frontLight.position.set(0, 2.2, -2.35);
  const backLight = new THREE.PointLight("#ffe2ae", 3.2, 0, 1.6);
  backLight.position.set(0, 2.2, 2.55);
  scene.add(mainLight, frontLight, backLight);

  /* ───────────── 창밖: 하늘 · 달 · 구름 · 지나가는 신호등 ───────────── */
  const outside = ghost(new THREE.Group());
  const scroll: { tex: THREE.Texture; speed: number }[] = [];
  const skyTex = nightSky(2048, 640, 7);
  for (const s of [-1, 1]) {
    const layer = (tex: THREE.Texture, x: number, y: number, h: number, len: number, repeat: number, speed: number, clear: boolean, tone = "#ffffff") => {
      const t = tex.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(repeat, 1);
      t.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshBasicMaterial({ map: t, color: tone, transparent: clear, depthWrite: !clear, toneMapped: false, fog: false }));
      m.position.set(s * x, y, 0);
      m.rotation.y = -s * Math.PI * 0.5;
      scroll.push({ tex: t, speed: -s * speed });
      outside.add(m);
      return m;
    };
    layer(skyTex, 6.4, 1.6, 9.2, 36, 2, 0.0025, false);
    layer(cloudBand(11 + s, false), 5.2, 1.85, 2.5, 30, 3, 0.012, true, "#a9b4ee").renderOrder = 1;
    layer(cloudBand(31 + s, true), 4.2, 1.42, 2.25, 27, 3, 0.03, true, "#c3cbf8").renderOrder = 2;
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(27, 3), new THREE.MeshBasicMaterial({ color: "#b6bff0", toneMapped: false }));
    deep.position.set(s * 4.22, -1.19, 0);
    deep.rotation.y = -s * Math.PI * 0.5;
    outside.add(deep);
  }
  // 달은 멀리 있어서 기차를 따라온다 (오른쪽 창)
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(0.27, 40),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: canvasTexture(256, 256, (g) => {
        g.fillStyle = "#fff0b8";
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = "rgba(214,190,128,.55)";
        for (const [x, y, r] of [[86, 90, 24], [160, 140, 32], [110, 180, 17], [176, 72, 15], [70, 146, 12]]) {
          g.beginPath();
          g.arc(x, y, r, 0, 7);
          g.fill();
        }
      }),
    })
  );
  moon.position.set(6.1, 2.06, -1.95);
  moon.rotation.y = -Math.PI / 2;
  const moonGlow = halo("#fff0b8", 2.4, 0.55);
  moonGlow.position.set(6.0, 2.06, -1.95);
  outside.add(moon, moonGlow);
  // 신호등 네 개가 줄지어 지나간다. 첫째가 먼저 온다
  const signalPosts = SIGNALS.map((c, i) => {
    const g = new THREE.Group();
    const k = new Kit().add(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 10), place(0, 0.1, 0)).box(0.16, 0.42, 0.34, 0, 1.5, 0).add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 24), place(0.1, 1.52, 0, [0, 0, Math.PI / 2]));
    const m = k.mesh(mat("#2a2f48", { roughness: 0.7 }));
    m.castShadow = false;
    const col = new THREE.Color(LOCK_COLORS[c][1]).offsetHSL(0, 0.3, 0.05);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    bulb.position.set(0.15, 1.52, 0);
    const glow = halo(col, 1.2, 0.6);
    glow.position.set(0.3, 1.52, 0);
    g.add(m, bulb, glow);
    g.position.set(-3.3, 0, -20 - i * 3.6);
    outside.add(g);
    return g;
  });
  scene.add(outside);

  /* ───────────── 바닥 · 천장 ───────────── */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L * 2, W * 2), planks({ tones: ["#8f5c36", "#83522f", "#9a663d", "#7a4b2a"], width: 0.12, length: 1.4, roughness: 0.42 }));
  floor.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const runner = rug(8.1, 1.5, (g, WW, H) => {
    const u = H / 100;
    g.fillStyle = "#c99a3e";
    g.fillRect(0, 0, WW, H);
    g.fillStyle = "#22357f";
    g.fillRect(4 * u, 4 * u, WW - 8 * u, H - 8 * u);
    g.strokeStyle = "#e8bd5a";
    g.lineWidth = 2 * u;
    g.strokeRect(11 * u, 11 * u, WW - 22 * u, H - 22 * u);
    g.fillStyle = "#2f489e";
    g.fillRect(14 * u, 14 * u, WW - 28 * u, H - 28 * u);
    g.fillStyle = "#f2c95c";
    const n = 19;
    for (let i = 0; i < n; i++)
      for (const [dy, r] of i % 2 ? [[50, 10]] : [[31, 5.5], [69, 5.5]]) {
        const x = 30 * u + ((WW - 60 * u) * i) / (n - 1);
        g.beginPath();
        for (let k = 0; k < 10; k++) g.lineTo(x + Math.sin((k * Math.PI) / 5) * (k % 2 ? r * 0.45 : r) * u, dy * u - Math.cos((k * Math.PI) / 5) * (k % 2 ? r * 0.45 : r) * u);
        g.fill();
      }
  }, { fringe: "#d9b25e" });
  runner.rotation.y = Math.PI / 2;
  scene.add(runner);

  const half = Math.asin(W / ARC);
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(ARC, ARC, L * 2, 32, 1, true, Math.PI / 2 - half, half * 2), mat("#fff3da", { surface: "paint", roughness: 0.85, side: THREE.BackSide, emissive: "#ffe6b8", emissiveIntensity: 0.16 }));
  // 원기둥의 축을 z 로 눕히고, 둥근 쪽이 위로 오게
  vault.geometry.rotateX(Math.PI / 2);
  vault.geometry.computeBoundingBox();
  {
    const b = vault.geometry.boundingBox!;
    // 눕힌 뒤 부채꼴이 +x 를 보므로 위(+y)로 돌린다
    if (b.max.x > b.max.y + 0.5) vault.geometry.rotateZ(Math.PI / 2);
    else if (b.min.y < -ARC * 0.9) vault.geometry.rotateZ(Math.PI);
  }
  vault.position.y = TOP - ARC;
  scene.add(vault);
  const ribs = new Kit();
  for (let i = 0; i <= 6; i++) {
    const z = -L + 0.02 + (i * (L * 2 - 0.04)) / 6;
    const pts = Array.from({ length: 13 }, (_, k) => {
      const a = -half + (half * 2 * k) / 12;
      return [Math.sin(a) * (ARC - 0.012), TOP - ARC + Math.cos(a) * (ARC - 0.012), z] as V3;
    });
    ribs.add(pipe(pts, 0.02, 28, 6));
  }
  ribs.add(rod([0, TOP - 0.02, -L], [0, TOP - 0.02, L], 0.02, 0.02, 8));
  scene.add(ribs.mesh(gold));

  // 둥근 천장 등 세 개. 기차를 따라 살짝 흔들린다
  const lampSwing: THREE.Group[] = [];
  const opal = new THREE.MeshStandardMaterial({ color: "#fff6dc", emissive: "#ffe2a0", emissiveIntensity: 1.15, roughness: 0.4 });
  for (const z of [-2.35, 0.1, 2.55]) {
    const g = new THREE.Group();
    g.position.set(0, TOP - 0.02, z);
    const k = new Kit().add(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), place(0, -0.07, 0)).add(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.085, -0.018], [0.03, -0.03], [0, -0.03]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 24)).add(new THREE.LatheGeometry([[0.075, -0.205], [0.085, -0.19], [0.06, -0.155], [0.02, -0.13], [0, -0.13]].map(([r, y]) => new THREE.Vector2(r, y)), 24));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), opal);
    ball.position.y = -0.27;
    const h = halo("#ffdf9a", 1.05, 0.42);
    h.position.y = -0.27;
    g.add(k.mesh(gold), ball, h);
    scene.add(ghost(g));
    lampSwing.push(g);
  }

  /* ───────────── 벽 ───────────── */
  const wallAt = (name: "north" | "east" | "south" | "west") => {
    const g = new THREE.Group();
    const yaw = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 }[name];
    g.rotation.y = yaw;
    g.position.set(name === "east" ? W : name === "west" ? -W : 0, 0, name === "north" ? -L : name === "south" ? L : name === "east" ? EZ : WZ);
    scene.add(g);
    return g;
  };
  const [north, east, south, west] = [wallAt("north"), wallAt("east"), wallAt("south"), wallAt("west")];

  interface Win { x: number; w: number; y0: number; y1: number; id: string; bare?: boolean }
  /** 창이 뚫린 옆벽. x0..x1 은 그룹 안에서 벽의 양 끝 */
  /** 벽 널: 결이 위아래로 흐르게 무늬 좌표를 눕힌다 */
  const wallBoard = (w: number, h: number, x: number, y: number) => {
    const m = wallPiece(w, h, x, y, wallWood);
    const uv = m.geometry.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    return m;
  };
  function sideWall(g: THREE.Group, x0: number, x1: number, wins: Win[]) {
    const len = x1 - x0;
    const mid = (x0 + x1) / 2;
    const list = [...wins].sort((a, b) => a.x - b.x);
    let x = x0;
    for (const n of list) {
      const [a, b] = [n.x - n.w / 2, n.x + n.w / 2];
      g.add(wallBoard(a - x, SIDE, (a + x) / 2, SIDE / 2), wallBoard(n.w, n.y0, n.x, n.y0 / 2), wallBoard(n.w, SIDE - n.y1, n.x, (SIDE + n.y1) / 2));
      x = b;
    }
    g.add(wallBoard(x1 - x, SIDE, (x + x1) / 2, SIDE / 2));
    const low = wainscot(len, 0.86, Math.round(len / 0.8), dark);
    low.position.x = mid;
    const crown = strip(len, cornice(SIDE + 0.02, 0.13), wood);
    crown.position.x = mid;
    g.add(low, crown);
    const inlay = new Kit();
    const posts = new Kit();
    inlay.box(len, 0.012, 0.008, mid, 0.985, 0.004).box(len, 0.012, 0.012, mid, SIDE - 0.13, 0.006);
    // 창 사이마다 기둥 장식
    const gaps = [x0, ...list.flatMap((n) => [n.x - n.w / 2, n.x + n.w / 2]), x1];
    for (let i = 0; i < gaps.length; i += 2) {
      const [a, b] = [gaps[i] + (i ? 0.13 : 0.02), gaps[i + 1] - (i + 2 < gaps.length ? 0.13 : 0.02)];
      if (b - a < 0.24) continue;
      for (const px of b - a > 1 ? [a + 0.1, b - 0.1] : [(a + b) / 2]) {
        posts.box(0.13, SIDE - 1.12, 0.035, px, (SIDE + 0.86) / 2, 0.017);
        inlay.box(0.15, 0.035, 0.05, px, 1.02, 0.025).box(0.15, 0.035, 0.05, px, SIDE - 0.17, 0.025).add(starGeo(0.035, 0.012), place(px, 1.62, 0.034));
      }
    }
    g.add(posts.mesh(wood), inlay.mesh(gold));

    // 창틀 · 유리 · 커튼 · 가방 선반
    const frames = new Kit();
    const trim = new Kit();
    for (const n of list) {
      const h = n.y1 - n.y0;
      const y = (n.y0 + n.y1) / 2;
      const win = hotspot(new THREE.Group(), n.id);
      win.position.set(n.x, y, 0);
      win.add(moulding(n.w, h, PROFILE.casing, wood, false, 0.85), moulding(n.w - 0.004, h - 0.004, PROFILE.bead, gold, false, 1).translateZ(0.026));
      for (const [w, hh, px, py] of [[n.w, 0.03, 0, h / 2 - 0.01], [n.w, 0.03, 0, -h / 2 + 0.01], [0.03, h, -n.w / 2 + 0.01, 0], [0.03, h, n.w / 2 - 0.01, 0]]) frames.box(w, hh, 0.12, n.x + px, y + py, -0.055);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(n.w, h), new THREE.MeshStandardMaterial({ color: "#dfe8ff", transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0.1, depthWrite: false }));
      glass.position.z = -0.05;
      win.add(glass, hitBox(n.w, h, 0.03, 0, 0, -0.06));
      frames.box(n.w + 0.24, 0.035, 0.13, n.x, n.y0 - 0.075, 0.06);
      if (!n.bare) {
        for (const s of [-1, 1]) {
          const cur = drape(0.24, h + 0.12, wine, { folds: 3, depth: 0.028, seed: s + 3 + n.x, gather: 0.3 });
          cur.position.set(s * (n.w / 2 - 0.02), h / 2 + 0.07, 0.1);
          win.add(cur);
          trim.add(new THREE.TorusGeometry(0.082, 0.011, 8, 20), place(n.x + s * (n.w / 2 - 0.02), y - h * 0.16, 0.1, [Math.PI / 2, 0, 0]).multiply(new THREE.Matrix4().makeScale(1.05, 0.6, 1)));
        }
        const parts = Math.max(2, Math.round(n.w / 0.6));
        const sw = (n.w + 0.2) / parts;
        for (let i = 0; i < parts; i++) {
          const f = swag(sw, 0.15, wine, gold);
          f.position.set(-(n.w + 0.2) / 2 + sw * (i + 0.5), h / 2 + 0.085, 0.115);
          win.add(f);
        }
        trim.add(rod([n.x - n.w / 2 - 0.15, n.y1 + 0.085, 0.115], [n.x + n.w / 2 + 0.15, n.y1 + 0.085, 0.115], 0.013, 0.013, 10));
        for (const s of [-1, 1]) trim.add(new THREE.SphereGeometry(0.026, 14, 10), place(n.x + s * (n.w / 2 + 0.16), n.y1 + 0.085, 0.115));
      }
      g.add(win);
    }
    g.add(frames.mesh(wood), trim.mesh(gold));
  }
  const EAST_WINS: Win[] = [
    { x: -3.85, w: 1.2, y0: 1.2, y1: 2.04, id: "window" },
    { x: -1.3, w: 1.42, y0: 1.24, y1: 2.04, id: "window" },
    { x: 1.3, w: 1.42, y0: 1.24, y1: 2.04, id: "window" },
  ];
  const WEST_WINS: Win[] = [
    { x: 0, w: 1.9, y0: 1.14, y1: 2.04, id: "signals" },
    { x: -3.0, w: 1.3, y0: 1.2, y1: 2.04, id: "signals" },
    { x: -4.75, w: 0.95, y0: 1.2, y1: 2.04, id: "signals" },
  ];
  sideWall(east, -L - EZ, L - EZ, EAST_WINS);
  sideWall(west, WZ - L, L + WZ, WEST_WINS);

  // 앞뒤 벽: 둥근 천장까지 채운다
  const DW = 0.92, DH = 2.0;
  north.add(wallBoard(W - DW / 2, TOP, -(W + DW / 2) / 2, TOP / 2), wallBoard(W - DW / 2, TOP, (W + DW / 2) / 2, TOP / 2), wallBoard(DW, TOP - DH, 0, (TOP + DH) / 2));
  south.add(wallBoard(W * 2, TOP, 0, TOP / 2));
  for (const s of [-1, 1]) {
    const w = wainscot(W - DW / 2 - 0.1, 0.86, 2, dark);
    w.position.x = s * (W + DW / 2 + 0.1) * 0.5;
    north.add(w);
  }
  south.add(wainscot(W * 2, 0.86, 5, dark));
  for (const g of [north, south]) {
    const k = new Kit().add(pipe(Array.from({ length: 13 }, (_, i) => {
      const a = -half + (half * 2 * i) / 12;
      return [Math.sin(a) * (ARC - 0.05), TOP - ARC + Math.cos(a) * (ARC - 0.05), 0.02] as V3;
    }), 0.03, 30, 8));
    for (const s of [-1, 1]) k.box(0.1, SIDE, 0.06, s * (W - 0.05), SIDE / 2, 0.03);
    g.add(k.mesh(wood));
    const line = new Kit();
    if (g === south) line.box(W * 2, 0.012, 0.008, 0, 0.985, 0.004);
    else for (const s of [-1, 1]) line.box(W - DW / 2 - 0.12, 0.012, 0.008, s * (W + DW / 2 + 0.12) * 0.5, 0.985, 0.004);
    g.add(line.mesh(gold));
  }

  /* ───────────── 앞쪽: 문 · 도착 시계 · 로봇 차장 · 역 지도 · 멈춤 장치 ───────────── */
  // 문 너머 풍경: 달리는 동안은 밤하늘, 멈추면 구름 역
  const nightBehind = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: nightSky(512, 600, 23, true), toneMapped: false }));
  nightBehind.position.set(0, 1.3, -0.75);
  const cloudStation = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.57),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: canvasTexture(1024, 1142, (g) => {
        const s = g.createLinearGradient(0, 0, 0, 1142);
        for (const [t, c] of [[0, "#6fb4ee"], [0.5, "#bfe2fa"], [0.78, "#fff1d8"], [1, "#ffffff"]] as [number, string][]) s.addColorStop(t, c);
        g.fillStyle = s;
        g.fillRect(0, 0, 1024, 1142);
        paintClouds(g, 1024, 160, 380, 3, 4, 1);
        // 멀리 보이는 작은 우체국
        g.fillStyle = "#fff4de";
        g.fillRect(424, 520, 176, 130);
        g.fillStyle = "#e0584a";
        g.beginPath();
        g.moveTo(390, 528);
        g.lineTo(512, 428);
        g.lineTo(634, 528);
        g.fill();
        g.fillStyle = "#4a78c0";
        g.beginPath();
        g.roundRect(486, 566, 52, 90, 24);
        g.fill();
        g.fillStyle = "#bfe4fa";
        for (const x of [442, 554]) g.fillRect(x, 560, 30, 34);
        paintClouds(g, 1024, 660, 700, 5, 9, 1.4);
        paintClouds(g, 1024, 780, 900, 5, 15, 2);
        paintClouds(g, 1024, 980, 1120, 6, 21, 2.6);
      }),
    })
  );
  cloudStation.position.set(0, 1.02, -0.72);
  north.add(ghost(nightBehind), ghost(cloudStation));

  const door = hotspot(new THREE.Group(), "door");
  const casing = moulding(DW, DH, PROFILE.casing, dark, true, 1);
  casing.position.y = DH / 2;
  const jamb = new Kit().box(0.03, DH, 0.12, -DW / 2 - 0.013, DH / 2, -0.055).box(0.03, DH, 0.12, DW / 2 + 0.013, DH / 2, -0.055).box(DW + 0.06, 0.03, 0.12, 0, DH + 0.013, -0.055).box(DW, 0.014, 0.16, 0, 0.0, -0.075);
  door.add(casing, jamb.mesh(gold));
  const leaf = new THREE.Group();
  const VW = 0.5, VY0 = 1.08, VY1 = 1.8; // 문에 난 창
  const leafWood = mat("#874a2a", { surface: "wood", roughness: 0.4 });
  const slab = new Kit().box((DW - VW) / 2, DH, 0.045, -(DW + VW) / 4, DH / 2, 0).box((DW - VW) / 2, DH, 0.045, (DW + VW) / 4, DH / 2, 0).box(VW + 0.01, VY0, 0.045, 0, VY0 / 2, 0).box(VW + 0.01, DH - VY1, 0.045, 0, (DH + VY1) / 2, 0);
  const leafTrim = new Kit().add(starGeo(0.15, 0.022), place(0, 0.52, 0.022)).box(0.035, 0.26, 0.03, DW / 2 - 0.075, 1.0, 0.034);
  const leafBead = moulding(0.62, 0.72, PROFILE.bead, gold);
  leafBead.position.set(0, 0.52, 0.022);
  const viewBead = moulding(VW, VY1 - VY0, PROFILE.plain, gold, false, 0.8);
  viewBead.position.set(0, (VY0 + VY1) / 2, 0.02);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(VW, VY1 - VY0), new THREE.MeshStandardMaterial({ color: "#dfe8ff", transparent: true, opacity: 0.08, roughness: 0.05, depthWrite: false }));
  doorGlass.position.set(0, (VY0 + VY1) / 2, 0);
  leaf.add(slab.mesh(leafWood), leafTrim.mesh(gold), leafBead, viewBead, doorGlass);
  leaf.position.set(0, 0, -0.06);
  door.add(leaf, hitBox(DW, DH, 0.04, 0, DH / 2, -0.05));
  north.add(door);
  const doorLight = new THREE.PointLight("#fff4d6", 0, 6, 1.2);
  doorLight.position.set(0, 1.5, 0.7);
  north.add(doorLight);

  // 도착 시계
  const arrival = hotspot(new THREE.Group(), "arrival");
  const arrOff = panel(1.04, 0.333, art(arrivalArt(false), 200, 64, 1000, 0.4));
  const arrOn = panel(1.04, 0.333, art(arrivalArt(true), 200, 64, 1000, 0.4));
  for (const m of [arrOff, arrOn]) {
    const k = m.material as THREE.MeshStandardMaterial;
    k.emissive.set("#ffffff");
    k.emissiveMap = k.map;
    k.emissiveIntensity = 0.35;
    m.position.z = 0.062;
  }
  arrival.add(box(1.1, 0.39, 0.06, dark, 0, 0, 0.03), moulding(1.04, 0.333, PROFILE.plain, gold, false, 0.8).translateZ(0.045), arrOff, arrOn);
  arrival.position.set(0, 2.39, 0);
  north.add(arrival);

  // 역 지도와 그 아래에 꽂는 엽서
  const cardMats = [0, 1, 2, 3].map((i) => art(postcardArt(i), 160, 100, 480, 0.8));
  const route = hotspot(new THREE.Group(), "route");
  const RW = 1.26, RH = (RW * 210) / 320;
  const mapOff = panel(RW, RH, art(routeArt(false), 320, 210, 1440, 0.5));
  const mapOn = panel(RW, RH, art(routeArt(true), 320, 210, 1440, 0.5));
  route.add(picture(RW, RH, mat("#22347e"), gold, PROFILE.gilt, 0.75));
  for (const m of [mapOff, mapOn]) {
    m.position.z = 0.02;
    route.add(m);
  }
  const pinned = new THREE.Group();
  cardMats.forEach((m, i) => {
    const c = panel(0.29, 0.181, m);
    c.position.set(-0.465 + i * 0.31, -RH / 2 - 0.19, 0.03);
    c.rotation.z = [0.06, -0.05, 0.04, -0.07][i];
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8), red);
    pin.position.set(c.position.x, c.position.y + 0.075, 0.038);
    pinned.add(c, pin);
  });
  route.add(pinned, hitBox(RW + 0.1, RH + 0.1, 0.05, 0, 0, 0.02));
  route.position.set(1.38, 1.76, 0);
  north.add(route);

  // 멈춤 장치
  const brake = hotspot(new THREE.Group(), "brake");
  const redEnamel = mat("#a82433", { surface: "paint", roughness: 0.3 });
  const sh = new THREE.Shape();
  for (const [x, y] of [[-0.24, 0], [0.24, 0], [0.19, 0.62], [0.16, 0.66], [-0.16, 0.66], [-0.19, 0.62]]) sh[x === -0.24 ? "moveTo" : "lineTo"](x, y);
  sh.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3 }).translate(0, 0.07, -0.13);
  brake.add(new Kit().add(bodyGeo).mesh(redEnamel), box(0.62, 0.07, 0.42, dark, 0, 0.035, 0));
  const plate = panel(0.34, 0.133, mat("#ffffff", { map: textTexture("멈춤", 384, 150, { bg: "#edc566", color: "#33200c", font: "bold 104px sans-serif" }), roughness: 0.4 }));
  plate.position.set(0, 0.23, 0.1465);
  const fit = new Kit().add(new THREE.TorusGeometry(0.056, 0.012, 10, 28), place(-0.085, 0.53, 0.147)).add(new THREE.CylinderGeometry(0.058, 0.064, 0.02, 28), place(0.085, 0.53, 0.153, [Math.PI / 2, 0, 0])).box(0.366, 0.158, 0.008, 0, 0.23, 0.141);
  const slot = box(0.05, 0.05, 0.004, new THREE.MeshBasicMaterial({ color: "#0b0710" }), 0.085, 0.53, 0.164);
  const lampOf = (c: string) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 22, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.4, roughness: 0.25 }));
    b.scale.z = 0.6;
    const h = halo(c, 0.42, 0.4);
    h.position.z = 0.04;
    g.add(b, h);
    g.position.set(-0.085, 0.53, 0.15);
    brake.add(g);
    return g;
  };
  const lampRed = lampOf("#e3141a");
  const lampGreen = lampOf("#1fcf55");
  const makeHandle = () => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 22, 16), red);
    ball.position.set(0, 0.36, 0);
    ball.castShadow = true;
    g.add(new Kit().add(rod([0, 0, 0], [0, 0.33, 0], 0.017, 0.013, 14)).box(0.042, 0.05, 0.042, 0, 0, 0).mesh(steel), ball);
    return g;
  };
  const lever = makeHandle();
  lever.position.set(0.085, 0.53, 0.175);
  brake.add(plate, fit.mesh(gold), slot, lever, hitBox(0.6, 0.95, 0.5, 0, 0.45, 0.06));
  brake.position.set(0.98, 0, 0.36);
  brake.rotation.y = -0.22;
  north.add(brake);

  // 차장의 등
  const lantern = hotspot(new THREE.Group(), "lantern");
  const stool = new Kit().box(0.36, 0.03, 0.32, 0, 0.4, 0);
  for (const x of [-0.13, 0.13]) for (const z of [-0.11, 0.11]) stool.add(rod([x * 1.15, 0, z * 1.15], [x, 0.39, z], 0.016, 0.018, 10));
  const cage = new Kit().add(new THREE.CylinderGeometry(0.085, 0.092, 0.025, 24), place(0, 0.428, 0)).add(new THREE.CylinderGeometry(0.03, 0.095, 0.06, 24), place(0, 0.645, 0)).add(new THREE.TorusGeometry(0.075, 0.007, 8, 28, Math.PI), place(0, 0.66, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    cage.add(rod([Math.cos(a) * 0.082, 0.43, Math.sin(a) * 0.082], [Math.cos(a) * 0.082, 0.62, Math.sin(a) * 0.082], 0.005, 0.005, 6));
  }
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.18, 24, 1, true), new THREE.MeshStandardMaterial({ color: "#ffe2a0", emissive: "#ffb84a", emissiveIntensity: 0.4, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  lanternGlass.position.y = 0.53;
  const fire = flame(1.7);
  fire.position.y = 0.46;
  lantern.add(stool.mesh(wood), cage.mesh(gold), lanternGlass, fire, hitBox(0.36, 0.75, 0.34, 0, 0.38, 0));
  lantern.position.set(1.78, 0, 0.32);
  north.add(lantern);

  // 로봇 차장
  const robot = hotspot(new THREE.Group(), "robot");
  const coat = mat("#3350b4", { surface: "cloth", roughness: 0.75 });
  const shell = mat("#e9eef8", { surface: "paint", roughness: 0.28, metalness: 0.15 });
  const coatKit = new Kit().add(new THREE.LatheGeometry([[0, 0.16], [0.19, 0.16], [0.265, 0.21], [0.305, 0.34], [0.312, 0.5], [0.285, 0.68], [0.23, 0.83], [0.16, 0.92], [0.09, 0.95], [0, 0.95]].map(([r, y]) => new THREE.Vector2(r, y)), 40));
  const armPts = (s: number): V3[] => [[0, 0, 0], [s * 0.085, -0.1, 0.02], [s * 0.095, -0.24, 0.05], [s * 0.06, -0.36, 0.1]];
  coatKit.add(pipe(armPts(-1), 0.062, 18, 12), place(-0.245, 0.8, 0)).add(new THREE.SphereGeometry(0.075, 18, 12), place(-0.245, 0.8, 0));
  const robotGold = new Kit();
  for (const s of [-1, 1]) {
    robotGold.add(new THREE.SphereGeometry(0.1, 20, 12), place(s * 0.245, 0.855, 0).multiply(new THREE.Matrix4().makeScale(1, 0.34, 0.9)));
    for (const [y, r] of [[0.76, 0.258], [0.34, 0.305]] as [number, number][]) robotGold.add(new THREE.SphereGeometry(0.019, 12, 8), place(s * 0.075, y, Math.sqrt(r * r - 0.0056)));
  }
  robotGold.add(new THREE.TorusGeometry(0.082, 0.007, 8, 32), place(0, 0.571, 0.317, [-0.06, 0, 0])).box(0.1, 0.075, 0.02, 0, 0.43, 0.318);
  const keyPlate = new Kit().add(new THREE.CylinderGeometry(0.098, 0.105, 0.03, 36), place(0, 0.57, 0.3, [Math.PI / 2 - 0.06, 0, 0])).mesh(mat("#8f6426", { metalness: 0.5, roughness: 0.4 }));
  const holeMat = new THREE.MeshBasicMaterial({ color: "#120a16" });
  const keyHole = new THREE.Group();
  keyHole.add(new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), holeMat).translateY(0.018), new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.06), holeMat).translateY(-0.02));
  keyHole.position.set(0, 0.57, 0.3175);
  keyHole.rotation.x = -0.06;
  const belt = new Kit().add(new THREE.TorusGeometry(0.31, 0.026, 10, 44), place(0, 0.43, 0, [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) belt.add(new THREE.ConeGeometry(0.042, 0.1, 16), place(s * 0.052, 0.905, 0.165, [0, 0, s * 1.571]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.5)));
  belt.add(new THREE.SphereGeometry(0.022, 12, 8), place(0, 0.905, 0.172));
  const shoes = new Kit();
  const legs = new Kit().add(new THREE.CylinderGeometry(0.07, 0.085, 0.13, 20), place(0, 0.99, 0));
  for (const s of [-1, 1]) {
    shoes.add(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), place(s * 0.115, 0, 0.04).multiply(new THREE.Matrix4().makeScale(0.92, 0.9, 1.35)));
    legs.add(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 16), place(s * 0.115, 0.13, 0));
  }
  robot.add(coatKit.mesh(coat), robotGold.mesh(gold), keyPlate, keyHole, belt.mesh(mat("#c93a48", { surface: "leather", roughness: 0.6 })), shoes.mesh(black), legs.mesh(steel));
  const glove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), shell);
  glove.position.set(-0.305, 0.42, 0.11);
  glove.castShadow = true;
  robot.add(glove);
  const armR = new THREE.Group();
  armR.position.set(0.245, 0.8, 0);
  const gloveR = glove.clone();
  gloveR.position.set(0.06, -0.38, 0.11);
  armR.add(new Kit().add(pipe(armPts(1), 0.062, 18, 12)).add(new THREE.SphereGeometry(0.075, 18, 12)).mesh(coat), gloveR);
  robot.add(armR);
  const head = new THREE.Group();
  head.position.set(0, 1.03, 0);
  const skull = new THREE.Mesh(soft(0.46, 0.38, 0.4, 0.15), shell);
  skull.position.y = 0.19;
  skull.castShadow = true;
  const headGold = new Kit();
  for (const s of [-1, 1]) headGold.add(new THREE.CylinderGeometry(0.06, 0.066, 0.05, 24), place(s * 0.24, 0.19, 0, [0, 0, Math.PI / 2])).add(new THREE.SphereGeometry(0.026, 14, 10), place(s * 0.27, 0.19, 0));
  headGold.add(new THREE.CylinderGeometry(0.243, 0.243, 0.055, 44, 1, true), place(0, 0.37, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.94))).add(starGeo(0.052, 0.018), place(0, 0.452, 0.243, [-0.18, 0, 0]));
  const capCoat = new Kit().add(new THREE.LatheGeometry([[0.236, 0.34], [0.238, 0.4], [0.275, 0.485], [0.272, 0.505], [0.2, 0.535], [0.09, 0.548], [0, 0.55]].map(([r, y]) => new THREE.Vector2(r, y)), 44), new THREE.Matrix4().makeScale(1, 1, 0.94));
  const visor = new Kit().add(new THREE.CylinderGeometry(0.236, 0.262, 0.022, 36, 1, false, -Math.PI / 2, Math.PI), place(0, 0.352, 0.05, [0.2, 0, 0]).multiply(new THREE.Matrix4().makeScale(0.96, 1, 1.02)));
  const eyesOn = new THREE.Group();
  const eyesOff = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.2, emissive: "#ffffff", emissiveIntensity: 0.25 });
  const lens = (r: number, x: number, y: number, z: number, flat = 0.32) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(1, 1, flat)).multiply(new THREE.Matrix4().makeScale(r, r, r));
  const [rims, whites, iris, pupils, shine, lids, lines] = Array.from({ length: 7 }, () => new Kit());
  for (const s of [-1, 1]) {
    const x = s * 0.092;
    rims.add(new THREE.TorusGeometry(0.063, 0.008, 10, 32), place(x, 0.19, 0.2));
    whites.add(new THREE.SphereGeometry(1, 24, 16), lens(0.061, x, 0.19, 0.194));
    iris.add(new THREE.SphereGeometry(1, 20, 14), lens(0.04, x, 0.188, 0.207));
    pupils.add(new THREE.SphereGeometry(1, 18, 12), lens(0.022, x, 0.188, 0.2165));
    shine.add(new THREE.SphereGeometry(1, 12, 8), lens(0.012, x - 0.016, 0.206, 0.219));
    lids.add(new THREE.SphereGeometry(1, 24, 16), lens(0.061, x, 0.19, 0.194));
    lines.add(pipe([[x - 0.042, 0.19, 0.21], [x, 0.172, 0.218], [x + 0.042, 0.19, 0.21]], 0.0052, 14, 8));
  }
  lines.add(pipe([[-0.035, 0.072, 0.203], [0, 0.07, 0.205], [0.035, 0.072, 0.203]], 0.005, 10, 8));
  const smile = new THREE.Shape();
  smile.moveTo(-0.058, 0);
  smile.quadraticCurveTo(0, 0.012, 0.058, 0);
  smile.quadraticCurveTo(0, -0.085, -0.058, 0);
  const mouth = new THREE.Mesh(new THREE.ExtrudeGeometry(smile, { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), mat("#c2404e", { roughness: 0.5 }));
  mouth.position.set(0, 0.095, 0.196);
  const cheekMat = mat("#ff9aa6", { roughness: 0.8, surface: false });
  const cheeks = new Kit();
  for (const s of [-1, 1]) cheeks.add(new THREE.SphereGeometry(1, 16, 10), lens(0.03, s * 0.158, 0.115, 0.188, 0.3));
  eyesOn.add(whites.mesh(white), iris.mesh(mat("#2f93e0", { roughness: 0.2, surface: false })), pupils.mesh(black), shine.mesh(white), mouth, cheeks.mesh(cheekMat));
  eyesOff.add(lids.mesh(mat("#b7c0d6", { roughness: 0.4 })), lines.mesh(black));
  head.add(skull, headGold.mesh(gold), capCoat.mesh(coat), visor.mesh(black), rims.mesh(mat("#3a4668", { roughness: 0.4 })), eyesOn, eyesOff);
  robot.add(head);
  /** 나비 모양 태엽 열쇠. 자루 끝이 원점, 손잡이가 +z */
  const makeWindKey = () => {
    const k = new Kit().add(rod([0, 0, 0], [0, 0, 0.1], 0.011, 0.011, 12)).add(new THREE.SphereGeometry(0.02, 14, 10), place(0, 0, 0.1)).box(0.02, 0.034, 0.03, 0, 0.012, 0.012);
    for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.036, 0.013, 10, 26), place(s * 0.05, 0, 0.105).multiply(new THREE.Matrix4().makeScale(1, 0.86, 0.8)));
    const m = new THREE.Group();
    m.add(k.mesh(gold));
    return m;
  };
  const woundKey = makeWindKey();
  woundKey.position.set(0, 0.57, 0.315);
  robot.add(woundKey, hitBox(0.9, 1.55, 0.6, 0, 0.78, 0.05));
  // 잠든 표시
  const zz = new THREE.Group();
  for (const [t, x, y, s] of [["z", 0.34, 1.42, 0.11], ["Z", 0.45, 1.58, 0.15]] as [string, number, number, number][]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(128, 128, (g) => {
      g.font = "bold 112px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 16;
      g.lineJoin = "round";
      g.strokeStyle = "#4a2c10";
      g.strokeText(t, 64, 68);
      g.fillStyle = "#fff6d0";
      g.fillText(t, 64, 68);
    }) }));
    m.position.set(x, y, 0.12);
    m.userData.y = y;
    zz.add(m);
  }
  robot.add(ghost(zz));
  robot.position.set(-1.22, 0, 0.62);
  robot.rotation.y = 0.2;
  robot.scale.setScalar(1.04);
  north.add(robot);

  /* ───────────── 의자 ───────────── */
  const clothTex = [0, 1, 2, 3].map((i) => {
    const t = svgTexture(sheetSvg(100, 100, cushionCloth(i)), 512, 512);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3.4, 3.4);
    t.anisotropy = 4;
    return mat("#ffffff", { map: t, roughness: 0.95 });
  });
  const amber = mat("#e0a23c", { surface: "velvet", roughness: 0.92 });
  /** 벨벳 의자 한 자리. 등이 벽(z 0) 쪽, 앞이 +z. 폭 0.8 */
  const chairBody = (g: THREE.Object3D) => {
    const base = new Kit().add(soft(0.76, 0.17, 0.62, 0.055), place(0, 0.375, 0.42));
    const back = new THREE.Mesh(soft(0.76, 0.74, 0.17, 0.075), quilt);
    back.position.set(0, 0.78, 0.13);
    back.rotation.x = -0.1;
    back.castShadow = back.receiveShadow = true;
    const cloth = new Kit().add(soft(0.42, 0.24, 0.19, 0.08), place(0, 1.05, 0.1, [-0.1, 0, 0]));
    const woodK = new Kit().box(0.76, 0.09, 0.03, 0, 0.255, 0.72).box(0.76, 0.05, 0.62, 0, 0.27, 0.42);
    const feet = new Kit();
    for (const x of [-0.31, 0.31]) for (const z of [0.16, 0.67]) feet.add(new THREE.CylinderGeometry(0.03, 0.018, 0.23, 14), place(x, 0.115, z));
    g.add(base.mesh(navy), back, cloth.mesh(cream), woodK.mesh(wood), feet.mesh(gold));
  };
  const armKit = (xs: number[]) => {
    const w = new Kit(), n = new Kit(), t = new Kit();
    for (const x of xs) {
      w.box(0.055, 0.42, 0.05, x, 0.42, 0.68).box(0.055, 0.05, 0.56, x, 0.6, 0.42).box(0.05, 0.3, 0.05, x, 0.45, 0.2);
      n.add(soft(0.095, 0.07, 0.46, 0.034), place(x, 0.65, 0.45));
      t.add(new THREE.SphereGeometry(0.018, 12, 8), place(x, 0.6, 0.708));
    }
    const g = new THREE.Group();
    g.add(w.mesh(wood), n.mesh(navy), t.mesh(gold));
    return g;
  };

  /* ───────────── 오른쪽 창가 ───────────── */
  const solids: THREE.Object3D[] = [];
  let cushion!: THREE.Group;
  let bulge!: THREE.Mesh;
  let flat!: THREE.Mesh;
  const seatKey = makeWindKey();
  for (const [p, cx] of [-1.3, 1.3].entries()) {
    const pair = new THREE.Group();
    pair.position.x = cx;
    for (const j of [0, 1]) {
      const i = p * 2 + j;
      const g = hotspot(new THREE.Group(), "seat", { i: String(i) });
      g.position.x = j ? 0.43 : -0.43;
      chairBody(g);
      const pad = new THREE.Group();
      pad.position.set(0, 0.5, 0.46);
      const m = new THREE.Mesh(soft(0.6, 0.085, 0.5, 0.04, 0.02), clothTex[i]);
      m.castShadow = m.receiveShadow = true;
      pad.add(m);
      if (i === HANA_SEAT) {
        cushion = pad;
        flat = m;
        bulge = new THREE.Mesh(soft(0.6, 0.085, 0.5, 0.04, 0.15), clothTex[i]);
        bulge.castShadow = bulge.receiveShadow = true;
        pad.add(bulge);
        seatKey.position.set(0.17, 0.485, 0.5);
        seatKey.rotation.set(-0.12, 0.7, 0);
        seatKey.scale.setScalar(1.35);
        g.add(seatKey);
      }
      g.add(pad, hitBox(0.78, 0.75, 0.72, 0, 0.72, 0.38));
      pair.add(g);
    }
    pair.add(armKit([-0.86, 0, 0.86]));
    east.add(pair);
    solids.push(pair);
  }
  // 이름표와 유리창 글씨
  const tag = hotspot(new THREE.Group(), "nametag");
  const tagFace = panel(0.21, 0.085, mat("#ffffff", { map: textTexture("하나", 336, 136, { bg: "#f0cf7a", color: "#25367e", font: "bold 100px sans-serif" }), roughness: 0.35 }));
  tagFace.position.z = 0.009;
  tag.add(box(0.235, 0.11, 0.014, gold, 0, 0, 0), tagFace, hitBox(0.28, 0.16, 0.05));
  tag.position.set(1.3 - 0.43, 1.245, 0.125);
  tag.rotation.x = -0.12;
  east.add(tag);
  const writing = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.46), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: canvasTexture(860, 460, (g) => {
    const s = g.createRadialGradient(430, 230, 60, 430, 230, 420);
    s.addColorStop(0, "rgba(226,234,255,.42)");
    s.addColorStop(0.7, "rgba(226,234,255,.3)");
    s.addColorStop(1, "rgba(226,234,255,0)");
    g.fillStyle = s;
    g.beginPath();
    g.ellipse(430, 230, 425, 225, 0, 0, 7);
    g.fill();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = "bold 128px 'Nanum Pen Script', 'Apple SD Gothic Neo', sans-serif";
    g.translate(430, 230);
    g.rotate(-0.05);
    g.fillText("오빠,", 0, -28);
    g.fillText("편지할게!", 0, 118);
  }) })), "writing");
  writing.position.set(1.3, 1.68, -0.03);
  writing.renderOrder = 4;
  east.add(writing);

  // 우산 통
  const umbrella = hotspot(new THREE.Group(), "umbrella");
  umbrella.add(turned([[0, 0.012], [0.13, 0.012], [0.135, 0], [0.145, 0], [0.15, 0.03], [0.14, 0.05], [0.165, 0.42], [0.178, 0.44], [0.18, 0.46], [0.17, 0.47], [0.155, 0.46], [0.13, 0.06], [0, 0.05]], mat("#c8954a", { metalness: 0.8, roughness: 0.34 }), 36));
  const tones: [string, number, number, number][] = [["#d8465a", -0.05, 0.03, 0.09], ["#e8b23a", 0.055, 0.02, -0.1], ["#3f8fd0", 0, -0.05, 0.02]];
  const canes = new Kit();
  const tips = new Kit();
  const cloths = new Kit();
  tones.forEach(([c, x, z, lean], i) => {
    const m = place(x, 0.06, z, [0.05 * (i - 1), i, lean]);
    cloths.add(new THREE.LatheGeometry([[0.012, 0], [0.03, 0.06], [0.046, 0.3], [0.05, 0.42], [0.034, 0.56], [0.018, 0.62], [0.012, 0.64]].map(([r, y]) => new THREE.Vector2(r, y)), 8), m, c);
    canes.add(pipe([[0, 0.6, 0], [0, 0.76, 0], [0.012, 0.815, 0], [0.045, 0.835, 0], [0.078, 0.81, 0], [0.08, 0.77, 0]], 0.0125, 26, 10), m);
    tips.add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 14), m.clone().multiply(place(0, 0.63, 0)));
  });
  tips.add(new THREE.TorusGeometry(0.153, 0.009, 8, 36), place(0, 0.2, 0, [Math.PI / 2, 0, 0])).add(starGeo(0.05, 0.014), place(0, 0.32, 0.155, [-0.07, 0, 0]));
  umbrella.add(cloths.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.9 })), canes.mesh(dark), tips.mesh(gold), hitBox(0.38, 0.95, 0.38, 0, 0.48, 0));
  umbrella.position.set(0, 0, 0.3);
  east.add(umbrella);
  solids.push(umbrella);

  /* ───────────── 왼쪽 창가: 식탁 ───────────── */
  const TY = 0.76; // 식탁 윗면
  const table = new THREE.Group();
  const frameK = new Kit().box(1.2, 0.035, 0.9, 0, TY - 0.0175, 0.48);
  const under = new Kit().box(1.06, 0.13, 0.03, 0, TY - 0.1, 0.09);
  for (const s of [-1, 1]) under.box(0.03, 0.15, 0.78, s * 0.52, TY - 0.11, 0.48).box(0.2, 0.15, 0.03, s * 0.43, TY - 0.11, 0.86);
  under.box(0.66, 0.02, 0.03, 0, TY - 0.178, 0.86);
  for (const x of [-0.52, 0.52]) for (const z of [0.12, 0.84]) frameK.add(new THREE.LatheGeometry([[0.022, 0], [0.03, 0.02], [0.02, 0.05], [0.032, 0.2], [0.038, 0.4], [0.028, 0.5], [0.036, 0.52], [0.036, 0.58]].map(([r, y]) => new THREE.Vector2(r, y)), 16), place(x, 0, z));
  // 물결 끝단이 있는 식탁보
  const lace = new Kit().add(soft(1.1, 0.008, 0.84, 0.0038), place(0, TY + 0.004, 0.48));
  for (let i = 0; i < 14; i++) lace.add(new THREE.CylinderGeometry(0.039, 0.039, 0.006, 14, 1, false, -Math.PI / 2, Math.PI), place(-0.507 + i * 0.078, TY + 0.0045, 0.9));
  table.add(frameK.mesh(wood), under.mesh(dark), lace.mesh(cream));
  west.add(table);
  // 서랍
  const drawer = hotspot(new THREE.Group(), "drawer");
  const dk = new Kit().box(0.64, 0.135, 0.028, 0, 0, 0.385);
  const inside = new Kit().box(0.58, 0.012, 0.7, 0, -0.055, 0.03).box(0.012, 0.09, 0.7, -0.285, -0.015, 0.03).box(0.012, 0.09, 0.7, 0.285, -0.015, 0.03).box(0.58, 0.09, 0.012, 0, -0.015, -0.32);
  const lockPlate = new THREE.Group();
  lockPlate.add(box(0.36, 0.1, 0.022, gold, 0, 0, 0.408));
  const wheel = canvasTexture(128, 160, (g) => {
    g.fillStyle = LOCK_COLORS.R[1];
    g.fillRect(0, 0, 128, 160);
    const s = g.createLinearGradient(0, 0, 0, 160);
    for (const [t, a] of [[0, 0.55], [0.3, 0], [0.7, 0], [1, 0.55]]) s.addColorStop(t, `rgba(30,10,10,${a})`);
    g.fillStyle = s;
    g.fillRect(0, 0, 128, 160);
  });
  const wheelMat = mat("#ffffff", { map: wheel, roughness: 0.35 });
  for (let i = 0; i < SIGNALS.length; i++) {
    const w = panel(0.06, 0.072, wheelMat);
    w.position.set(-0.117 + i * 0.078, 0, 0.4202);
    lockPlate.add(w);
  }
  const pulls = new Kit();
  for (const s of [-1, 1]) pulls.add(new THREE.SphereGeometry(0.017, 14, 10), place(s * 0.25, 0, 0.415));
  const drawerHandle = makeHandle();
  drawerHandle.rotation.set(0, 0.25, -Math.PI / 2 + 0.02);
  drawerHandle.position.set(-0.17, -0.025, 0.2);
  drawer.add(dk.mesh(wood), inside.mesh(dark), lockPlate, pulls.mesh(gold), drawerHandle, hitBox(0.64, 0.15, 0.5, 0, 0, 0.2));
  west.add(drawer);
  const drawerShut = v(0, TY - 0.105, 0.48);
  const drawerPull = v(0, TY - 0.105, 0.86);
  // 식탁 의자 둘 (마주 본다)
  const diner = hotspot(new THREE.Group(), "diner");
  for (const s of [-1, 1]) {
    const c = new THREE.Group();
    chairBody(c);
    const pad = new THREE.Mesh(soft(0.58, 0.07, 0.48, 0.034, 0.02), amber);
    pad.position.set(0, 0.49, 0.46);
    pad.castShadow = pad.receiveShadow = true;
    c.add(pad, armKit([-0.41, 0.41]));
    c.scale.setScalar(0.94);
    c.position.set(s * 1.5, 0, 0.47);
    c.rotation.y = -s * Math.PI * 0.5;
    diner.add(c);
    solids.push(c);
  }
  west.add(diner);
  solids.push(table);

  // 식탁 등
  const tableLamp = hotspot(new THREE.Group(), "tableLamp");
  const lampTop = new THREE.Group();
  const pink = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 0.13, 32, 1, true), mat("#ffc9a0", { emissive: "#ff9a5a", emissiveIntensity: 0.55, side: THREE.DoubleSide, surface: "cloth" }));
  pink.position.y = 0.285;
  const lampK = new Kit().add(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.073, 0.01], [0.05, 0.02], [0.018, 0.035], [0.012, 0.07], [0.022, 0.1], [0.01, 0.13], [0.009, 0.28], [0, 0.28]].map(([r, y]) => new THREE.Vector2(r, y)), 24)).add(new THREE.TorusGeometry(0.111, 0.005, 8, 36), place(0, 0.22, 0, [Math.PI / 2, 0, 0])).add(new THREE.TorusGeometry(0.056, 0.005, 8, 28), place(0, 0.35, 0, [Math.PI / 2, 0, 0]));
  const lampGlow = halo("#ffc07a", 0.8, 0.36);
  lampGlow.position.y = 0.27;
  lampTop.add(lampK.mesh(gold), pink, lampGlow);
  const tableLight = new THREE.PointLight("#ffcf94", 1.5, 3.4, 1.5);
  tableLight.position.y = 0.34;
  tableLamp.add(lampTop, tableLight, hitBox(0.24, 0.38, 0.24, 0, 0.19, 0));
  tableLamp.position.set(0, TY + 0.008, 0.3);
  west.add(tableLamp);
  // 찻주전자와 컵
  const china = mat("#e8eefb", { surface: false, roughness: 0.18 });
  const tea = hotspot(new THREE.Group(), "tea");
  const potK = new Kit()
    .add(new THREE.LatheGeometry([[0, 0], [0.045, 0], [0.05, 0.008], [0.078, 0.045], [0.08, 0.075], [0.06, 0.11], [0.04, 0.12], [0.042, 0.128], [0.03, 0.14], [0.012, 0.148], [0, 0.149]].map(([r, y]) => new THREE.Vector2(r, y)), 28))
    .add(pipe([[0.07, 0.05, 0], [0.105, 0.065, 0], [0.12, 0.1, 0], [0.135, 0.118, 0]], 0.0125, 16, 10))
    .add(pipe([[-0.07, 0.1, 0], [-0.11, 0.1, 0], [-0.118, 0.065, 0], [-0.075, 0.045, 0]], 0.0085, 18, 8))
    .add(new THREE.LatheGeometry([[0.02, 0], [0.03, 0.02], [0.042, 0.06], [0.039, 0.06], [0.026, 0.02], [0, 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 24), place(0.21, 0.008, 0.06))
    .add(new THREE.CylinderGeometry(0.062, 0.045, 0.008, 28), place(0.21, 0.004, 0.06));
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.037, 20), mat("#6a3a1e", { roughness: 0.3, surface: false }));
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.set(0.21, 0.054, 0.06);
  const teaGold = new Kit().add(new THREE.SphereGeometry(0.012, 12, 8), place(0, 0.158, 0)).add(new THREE.TorusGeometry(0.08, 0.003, 6, 32), place(0, 0.066, 0, [Math.PI / 2, 0, 0]));
  const steam = [0, 1].map((i) => {
    const h = halo("#ffffff", 0.09, 0.3);
    h.position.set(0.21 + i * 0.01, 0.1, 0.06);
    tea.add(h);
    return h;
  });
  tea.add(potK.mesh(china), cocoa, teaGold.mesh(gold), hitBox(0.44, 0.2, 0.24, 0.07, 0.1, 0.03));
  tea.position.set(0.25, TY + 0.008, 0.6);
  west.add(tea);
  // 별 과자
  const cookie = hotspot(new THREE.Group(), "cookie");
  const cookies = new Kit();
  for (const [x, y, z, r] of [[-0.05, 0.02, 0.02, 0.2], [0.05, 0.02, -0.025, 1.1], [0.03, 0.02, 0.06, 0.6], [0, 0.036, 0.015, 1.7]]) cookies.add(starGeo(0.054, 0.018, 0.03), place(x, y, z, [-Math.PI / 2, 0, r]));
  cookie.add(turned([[0, 0], [0.07, 0], [0.12, 0.012], [0.122, 0.016], [0.07, 0.007], [0, 0.007]], china, 32), cookies.mesh(mat("#e2a24c", { surface: "clay", roughness: 0.85 })), hitBox(0.28, 0.1, 0.24, 0, 0.05, 0));
  cookie.position.set(-0.33, TY + 0.008, 0.58);
  west.add(cookie);

  // 차림표 · 사진
  const menu = hotspot(new THREE.Group(), "menu");
  const paperFace = panel(0.42, 0.49, art(`<rect width="108" height="126" fill="#fff6de"/>${menuArt()}`, 108, 126, 820, 0.9));
  paperFace.position.z = 0.017;
  menu.add(box(0.46, 0.53, 0.012, dark, 0, 0, 0.006), moulding(0.42, 0.49, PROFILE.plain, gold, false, 0.5).translateZ(0.004), paperFace);
  menu.position.set(-1.5, 1.68, 0.0);
  west.add(menu);
  const photo = hotspot(picture(0.46, 0.5, art(photoArt(), 112, 122, 820, 0.7), gold, PROFILE.gilt, 0.6), "photo");
  photo.position.set(1.5, 1.68, 0);
  west.add(photo);

  /* ───────────── 뒤쪽 짐칸 ───────────── */
  const chart = hotspot(picture(1.26, 1.084, art(chartArt(), 300, 258, 1400, 0.5), gold, PROFILE.gilt, 0.8), "seatChart");
  chart.position.set(-1.24, 1.62, 0);
  south.add(chart);

  const lost = hotspot(new THREE.Group(), "lostBox");
  const crate = mat("#c08a50", { surface: "wood", roughness: 0.7 });
  const lk = new Kit();
  for (const z of [-0.2, 0.2]) for (const y of [0.09, 0.235, 0.38]) lk.box(0.86, 0.13, 0.022, 0, y, z);
  for (const x of [-0.42, 0.42]) for (const y of [0.09, 0.235, 0.38]) lk.box(0.022, 0.13, 0.38, x, y, 0);
  lk.box(0.84, 0.02, 0.38, 0, 0.03, 0);
  const lkPost = new Kit();
  for (const x of [-0.41, 0.41]) for (const z of [-0.2, 0.2]) lkPost.box(0.06, 0.47, 0.034, x, 0.235, z * 1.09);
  const sign = panel(0.44, 0.235, mat("#ffffff", { map: canvasTexture(660, 352, (g) => {
    g.fillStyle = "#fff6de";
    g.fillRect(0, 0, 660, 352);
    g.strokeStyle = "#a8803c";
    g.lineWidth = 12;
    g.strokeRect(12, 12, 636, 328);
    g.fillStyle = "#33240e";
    g.font = "bold 108px sans-serif";
    g.textAlign = "center";
    g.fillText("주인을", 330, 152);
    g.fillText("찾습니다", 330, 282);
  }), roughness: 0.85 }));
  sign.position.set(0, 0.235, 0.2135);
  const junk = new Kit();
  junk.add(new THREE.SphereGeometry(0.095, 24, 16), place(0.24, 0.44, 0.02), "#e8604e").add(new THREE.TorusGeometry(0.0955, 0.012, 8, 30), place(0.24, 0.44, 0.02, [1.2, 0.3, 0]), "#fff6e0");
  junk.add(soft(0.13, 0.2, 0.06, 0.028), place(-0.06, 0.5, 0.04, [0, 0, 0.16]), "#e8b23a").add(soft(0.05, 0.1, 0.05, 0.022), place(-0.145, 0.49, 0.04, [0, 0, 0.7]), "#e8b23a").add(soft(0.14, 0.05, 0.07, 0.022), place(-0.045, 0.415, 0.04, [0, 0, 0.16]), "#fff6e0");
  junk.add(new THREE.LatheGeometry([[0, 0.24], [0.06, 0.23], [0.12, 0.17], [0.14, 0.1], [0.22, 0.09], [0.22, 0.082], [0.13, 0.085]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 28), place(-0.27, 0.33, -0.02, [0.1, 0, 0.5]), "#8a5cc4");
  const spoons = new Kit();
  for (let i = 0; i < 6; i++) {
    const m = place(0.07 + (i % 3) * 0.03, 0.42, -0.08 + Math.floor(i / 3) * 0.05, [0.1 * (i - 2), i, 0.12 * (i - 3)]);
    spoons.add(rod([0, 0, 0], [0, 0.15, 0], 0.004, 0.005, 6), m).add(new THREE.SphereGeometry(0.019, 12, 8), m.clone().multiply(place(0, 0.17, 0)).multiply(new THREE.Matrix4().makeScale(1, 1.5, 0.35)));
  }
  lost.add(lk.mesh(crate), lkPost.mesh(dark), sign, junk.mesh(mat("#ffffff", { surface: "cloth", vertexColors: true, roughness: 0.85 })), spoons.mesh(steel), hitBox(0.9, 0.62, 0.46, 0, 0.32, 0));
  lost.position.set(-1.24, 0, 0.34);
  south.add(lost);
  solids.push(lost, robot, brake, lantern);

  // 짐 선반
  const rack = new THREE.Group();
  const RX = 0.86, R2 = 1.13;
  const rackGold = new Kit();
  const shelves = [0.3, 1.16];
  for (const x of [RX - R2, RX + R2]) for (const z of [0.05, 0.5]) rackGold.add(new THREE.CylinderGeometry(0.02, 0.02, 1.98, 14), place(x, 0.99, z)).add(new THREE.SphereGeometry(0.034, 16, 12), place(x, 2.0, z)).add(new THREE.CylinderGeometry(0.032, 0.036, 0.04, 16), place(x, 0.02, z));
  for (const y of [1.94]) for (const z of [0.05, 0.5]) rackGold.add(rod([RX - R2, y, z], [RX + R2, y, z], 0.013, 0.013, 10));
  for (const y of shelves) {
    rackGold.add(rod([RX - R2, y + 0.36, 0.05], [RX + R2, y + 0.36, 0.05], 0.01, 0.01, 8));
    for (const x of [RX - R2, RX + R2]) rackGold.add(rod([x, y + 0.36, 0.05], [x, y + 0.36, 0.5], 0.01, 0.01, 8));
    rackGold.box(R2 * 2, 0.012, 0.012, RX, y - 0.012, 0.527);
  }
  const planksK = new Kit();
  for (const y of shelves) planksK.box(R2 * 2 + 0.03, 0.036, 0.47, RX, y - 0.018, 0.285);
  rack.add(rackGold.mesh(gold), planksK.mesh(dark));
  south.add(rack);
  solids.push(rack);

  /** 가방 손잡이 도형 */
  const grip = (x: number, y: number, z: number, w = 0.2) => pipe([[x - w / 2, y - 0.01, z], [x - w / 2, y + 0.04, z], [x - w / 3, y + 0.062, z], [x + w / 3, y + 0.062, z], [x + w / 2, y + 0.04, z], [x + w / 2, y - 0.01, z]], 0.014, 28, 10);
  const bagAt = (i: number, x: number, y: number) => {
    const g = hotspot(new THREE.Group(), "bag", { i: String(i) });
    g.position.set(x, y, 0.28);
    south.add(g);
    return g;
  };
  const strapsMat = mat("#6a3a1c", { surface: "leather", roughness: 0.55 });
  // 0 고양이 가방
  const b0 = bagAt(0, 0.33, shelves[1]);
  const b0K = new Kit().add(soft(0.86, 0.5, 0.3, 0.045), place(0, 0.25, 0));
  const b0S = new Kit().add(grip(0, 0.5, 0));
  for (const x of [-0.27, 0.27]) b0S.box(0.07, 0.508, 0.308, x, 0.25, 0);
  for (const x of [-0.4, 0.4]) for (const y of [0.035, 0.465]) b0S.add(soft(0.09, 0.09, 0.31, 0.035), place(x, y, 0));
  const b0G = new Kit();
  for (const x of [-0.27, 0.27]) b0G.add(new THREE.TorusGeometry(0.032, 0.007, 8, 4), place(x, 0.29, 0.158, [0, 0, Math.PI / 4]));
  const round = (inner: string, r: number) => new THREE.Mesh(new THREE.CircleGeometry(r, 36), art(inner, 60, 60, 420, 0.8));
  const cat = round(`<rect width="60" height="60" fill="#fff6e0"/><circle cx="30" cy="30" r="28" fill="none" stroke="#7a4522" stroke-width="2.4"/><g transform="translate(30 31) scale(1.15)"><path d="M-14 -4L-13 -18L-5 -11H5L13 -18L14 -4Q15 13 0 14Q-15 13 -14 -4Z" fill="#f0a04a" stroke="#7a4a14" stroke-width="1.8" stroke-linejoin="round"/><circle cx="-5.5" cy="-1" r="2.2" fill="#2a1a0c"/><circle cx="5.5" cy="-1" r="2.2" fill="#2a1a0c"/><path d="M0 3V5M-5 7Q0 10 5 7M-20 2L-9 4M-20 8L-9 7M20 2L9 4M20 8L9 7" fill="none" stroke="#2a1a0c" stroke-width="1.5" stroke-linecap="round"/></g>`, 0.125);
  cat.position.set(0, 0.25, 0.1535);
  b0.add(b0K.mesh(mat("#bd7a42", { surface: "leather", roughness: 0.5 })), b0S.mesh(strapsMat), b0G.mesh(gold), cat, hitBox(0.86, 0.56, 0.32, 0, 0.28, 0));

  // 1 하나의 남색 가방: 뚜껑이 뒤로 열린다
  const b1 = bagAt(HANA_BAG, 1.38, shelves[1]);
  const blue = mat("#3652b6", { surface: "leather", roughness: 0.45 });
  const lining = mat("#e6b98c", { surface: "cloth", roughness: 0.95 });
  const [BW, BH, BD, LH] = [0.88, 0.36, 0.32, 0.17];
  const b1K = new Kit().box(BW, BH, 0.022, 0, BH / 2, BD / 2 - 0.011).box(BW, BH, 0.022, 0, BH / 2, -BD / 2 + 0.011).box(0.022, BH, BD - 0.03, -BW / 2 + 0.011, BH / 2, 0).box(0.022, BH, BD - 0.03, BW / 2 - 0.011, BH / 2, 0).box(BW, 0.022, BD, 0, 0.011, 0);
  const b1In = new Kit().box(BW - 0.05, 0.01, BD - 0.05, 0, 0.12, 0);
  const b1G = new Kit();
  for (const x of [-BW / 2 + 0.03, BW / 2 - 0.03]) b1G.add(soft(0.075, 0.075, BD + 0.008, 0.028), place(x, 0.03, 0));
  b1G.box(BW + 0.002, 0.012, BD + 0.004, 0, BH - 0.007, 0);
  const badge = new Kit().add(starGeo(0.135, 0.024, 0.066), place(-0.24, 0.2, BD / 2)).add(starGeo(0.026, 0.008), place(-0.38, 0.31, BD / 2)).add(starGeo(0.022, 0.008), place(-0.06, 0.07, BD / 2)).add(starGeo(0.026, 0.008), place(0.37, 0.08, BD / 2));
  const letterH = panel(0.105, 0.105, new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, map: canvasTexture(256, 256, (g) => {
    g.fillStyle = "#1c2a70";
    g.font = "bold 220px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("H", 128, 138);
  }) }));
  letterH.position.set(-0.24, 0.196, BD / 2 + 0.0255);
  const lock1 = dialWheels(["0", "0", "0"], 0.13, gold);
  lock1.position.set(0.16, 0.215, BD / 2 + 0.012);
  const lid = new THREE.Group();
  lid.position.set(0, BH, -BD / 2);
  const lidK = new Kit().box(BW, 0.022, BD, 0, LH - 0.011, BD / 2).box(BW, LH, 0.022, 0, LH / 2, BD - 0.011).box(BW, LH, 0.022, 0, LH / 2, 0.011).box(0.022, LH, BD - 0.03, -BW / 2 + 0.011, LH / 2, BD / 2).box(0.022, LH, BD - 0.03, BW / 2 - 0.011, LH / 2, BD / 2).add(grip(0, LH, BD / 2));
  const lidG = new Kit();
  for (const x of [-BW / 2 + 0.03, BW / 2 - 0.03]) lidG.add(soft(0.075, 0.075, BD + 0.008, 0.028), place(x, LH - 0.03, BD / 2));
  for (const x of [-0.3, 0.3]) lidG.box(0.06, 0.06, 0.014, x, 0.012, BD + 0.004);
  const lidIn = new Kit().box(BW - 0.05, 0.006, BD - 0.05, 0, LH - 0.026, BD / 2);
  lid.add(lidK.mesh(blue), lidG.mesh(gold), lidIn.mesh(lining));
  const cards = new THREE.Group();
  cardMats.forEach((m, i) => {
    const c = panel(0.25, 0.156, m);
    c.position.set(-0.26 + i * 0.175, 0.4 + (i % 2) * 0.018, 0.02 + i * 0.016);
    c.rotation.set(-0.12, 0, [0.14, 0.04, -0.06, -0.15][i]);
    cards.add(c);
  });
  b1.add(b1K.mesh(blue), b1In.mesh(lining), b1G.mesh(gold), badge.mesh(gold), letterH, lock1, lid, cards, hitBox(BW, 0.58, BD + 0.03, 0, 0.29, 0));

  // 2 모자 상자
  const b2 = bagAt(2, 0.3, shelves[0]);
  const stripes = canvasTexture(512, 64, (g) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? "#fff6f2" : "#f08fa9";
      g.fillRect(i * 32, 0, 32, 64);
    }
  });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.225, 0.3, 48, 1, true), mat("#ffffff", { map: stripes, roughness: 0.85 }));
  drum.position.y = 0.15;
  drum.castShadow = true;
  drum.receiveShadow = true;
  const hatLid = turned([[0.23, 0.27], [0.252, 0.27], [0.255, 0.28], [0.255, 0.355], [0.245, 0.366], [0.1, 0.374], [0, 0.375]], mat("#f7bccb", { surface: "paper", roughness: 0.8 }), 48);
  const bow = new Kit().add(new THREE.TorusGeometry(0.2555, 0.011, 8, 52), place(0, 0.312, 0, [Math.PI / 2, 0, 0]).multiply(new THREE.Matrix4().makeScale(1, 1, 2.2)));
  for (const s of [-1, 1]) bow.add(soft(0.15, 0.05, 0.09, 0.024), place(s * 0.085, 0.4, 0.03, [0, s * 0.3, s * 0.35])).add(soft(0.12, 0.012, 0.05, 0.005), place(s * 0.09, 0.38, 0.11, [0.1, -s * 0.8, 0]));
  bow.add(new THREE.SphereGeometry(0.032, 16, 12), place(0, 0.4, 0.035));
  b2.add(drum, hatLid, bow.mesh(mat("#3f6ed0", { surface: "cloth", roughness: 0.7 })), hitBox(0.52, 0.44, 0.44, 0, 0.22, 0));

  // 3 도시락 가방
  const b3 = bagAt(3, 1.38, shelves[0]);
  const b3K = new Kit().add(soft(0.88, 0.5, 0.32, 0.09), place(0, 0.25, 0)).add(grip(0, 0.5, 0));
  const label = panel(0.52, 0.26, mat("#ffffff", { map: canvasTexture(1040, 520, (g) => {
    g.fillStyle = "#fffaea";
    g.fillRect(0, 0, 1040, 520);
    g.strokeStyle = "#7a5a20";
    g.lineWidth = 14;
    g.strokeRect(16, 16, 1008, 488);
    g.textAlign = "center";
    g.fillStyle = "#33240e";
    g.font = "bold 158px sans-serif";
    g.fillText("열지 마시오", 520, 224);
    g.fillStyle = "#b0303c";
    g.font = "bold 118px sans-serif";
    g.fillText("도시락 냄새 심함", 520, 404);
  }), roughness: 0.9 }));
  label.position.set(0, 0.26, 0.1625);
  label.rotation.z = 0.05;
  const b3G = new Kit();
  for (const x of [-0.34, 0.34]) b3G.box(0.05, 0.035, 0.012, x, 0.44, 0.158);
  b3.add(b3K.mesh(mat("#4f9f60", { surface: "cloth", roughness: 0.85 })), b3G.mesh(gold), label, hitBox(0.88, 0.56, 0.34, 0, 0.28, 0));

  /* ───────────── 상태 반영 ───────────── */
  let running = true; // 달리는 중인가 (멈추면 창밖도 천천히 선다)
  let speed = 1;
  let run = 0;
  let last = 0;
  const drift = !settings().reduceMotion;
  return {
    scene,
    light: { fill: 1.1, exposure: 1.12 },
    shade: [
      { half: L, height: TOP, skip: ["ceiling", "north", "east", "south", "west"] }, // 바닥은 한 장으로
      { z: -W, half: W, height: TOP, skip: ["floor", "ceiling", "south"] },
      { z: W, half: W, height: TOP, skip: ["floor", "ceiling", "north"] },
    ],
    views: {
      north: { x: 0, z: -0.95, yaw: 0 },
      east: { x: -1.45, z: EZ, yaw: -Math.PI / 2 },
      south: { x: 0, z: 0.95, yaw: Math.PI },
      west: { x: 1.0, z: WZ, yaw: Math.PI / 2 },
    },
    walk: { half: L, areas: [{ minX: -W, maxX: W, minZ: -L, maxZ: L }], solids },
    // 월드 좌표: 앞벽 z=-4.4, 뒷벽 z=+4.4, 오른쪽 창가 x=+2.2, 왼쪽 창가 x=-2.2
    closeups: {
      robot: { scene: "north", eye: v(-0.75, 1.3, -2.15), look: v(-1.2, 0.92, -3.8), hotspots: ["robot"] },
      map: { scene: "north", eye: v(1.2, 1.6, -3.0), look: v(1.38, 1.62, -4.4), hotspots: ["route"] },
      brake: { scene: "north", eye: v(0.75, 1.15, -2.75), look: v(1.2, 0.5, -4.05), hotspots: ["brake", "lantern"] },
      hana: { scene: "east", eye: v(0.55, 1.62, 2.1), look: v(2.2, 1.5, 2.1), hotspots: ["nametag", "writing"] },
      chart: { scene: "south", eye: v(1.1, 1.62, 2.9), look: v(1.24, 1.6, 4.4), hotspots: ["seatChart"] },
      rack: { scene: "south", eye: v(-0.6, 1.5, 2.2), look: v(-0.86, 1.02, 4.1), hotspots: ["bag"] },
      table: { scene: "west", eye: v(-0.15, 1.5, -1.2), look: v(-1.75, 0.68, -1.2), hotspots: ["drawer", "tea", "cookie", "tableLamp"] },
      menu: { scene: "west", eye: v(-1.05, 1.66, 0.3), look: v(-2.2, 1.68, 0.3), hotspots: ["menu"] },
      photo: { scene: "west", eye: v(-1.05, 1.66, -2.7), look: v(-2.2, 1.68, -2.7), hotspots: ["photo"] },
    },
    sync(s, animate) {
      const f = s.flags;
      const awake = !!f.robotOn;
      eyesOn.visible = awake;
      eyesOff.visible = !awake;
      zz.visible = !awake;
      keyHole.visible = !awake;
      woundKey.visible = awake;
      animate(head, { rotation: awake ? e(0, 0, 0) : e(0.2, 0, -0.12) });
      animate(armR, { rotation: awake ? e(-1.25, 0, 0.25) : e(0, 0, 0) });

      const up = !!f.cushionUp;
      bulge.visible = !up;
      flat.visible = up;
      seatKey.visible = up && !f.windKeyTaken;
      animate(cushion, up && !f.windKeyTaken ? { position: v(-0.06, 0.74, 0.34), rotation: e(-1.25 + Math.PI, 0, 0.12) } : { position: v(0, 0.5, 0.46), rotation: e(0, 0, 0) });

      mapOn.visible = !!f.routeDone;
      mapOff.visible = !f.routeDone;
      pinned.visible = !!f.cardsPinned;
      arrOn.visible = !!f.arrivalDone;
      arrOff.visible = !f.arrivalDone;

      animate(lid, { rotation: e(f.bagOpen ? -1.75 : 0, 0, 0) });
      cards.visible = !!f.bagOpen && !f.cardsTaken;

      animate(drawer, { position: f.drawerOpen ? drawerPull : drawerShut });
      lockPlate.visible = !f.drawerOpen;
      drawerHandle.visible = !!f.drawerOpen && !f.handleTaken;

      const green = brakeReady(s);
      lampGreen.visible = green;
      lampRed.visible = !green;
      lever.visible = !!f.handleOn;
      animate(lever, { rotation: e(f.stopped ? 1.75 : 0.45, 0, 0) });

      const open = !!f.stopped;
      running = !open;
      animate(leaf, { position: v(open ? -0.86 : 0, 0, -0.06) });
      cloudStation.visible = open;
      nightBehind.visible = !open;
      doorLight.intensity = open ? 7 : 0;
    },
    tick(t) {
      const dt = Math.min(0.4, Math.max(0, t - last));
      last = t;
      speed += ((running ? 1 : 0) - speed) * Math.min(1, dt * 1.4);
      const go = drift ? speed : speed * 0.15;
      run += dt * go;
      for (const s of scroll) s.tex.offset.x = (run * s.speed) % 1;
      // 신호등 행렬: 앞(-z)에서 와서 뒤로 지나간다. 다 지나가면 잠깐 쉬었다가 다시 온다
      const lead = -11 + ((run * 2.6) % 44);
      signalPosts.forEach((g, i) => {
        g.position.z = lead - i * 3.4;
        g.visible = drift && g.position.z > -11 && g.position.z < 11;
      });
      // 객실의 작은 흔들림
      lampSwing.forEach((g, i) => (g.rotation.x = Math.sin(t * 1.7 + i * 0.7) * 0.035 * speed));
      lampTop.rotation.z = Math.sin(t * 2.1) * 0.02 * speed;
      moonGlow.material.opacity = 0.5 + Math.sin(t * 0.9) * 0.06;
      (fire.userData.tick as (t: number) => void)(t);
      steam.forEach((h, i) => {
        const k = (t * 0.35 + i * 0.5) % 1;
        h.position.y = 0.07 + k * 0.12;
        h.material.opacity = 0.32 * Math.sin(k * Math.PI);
      });
      if (woundKey.visible) {
        woundKey.rotation.z = -t * 1.1;
        head.position.y = 1.03 + Math.abs(Math.sin(t * 2.2)) * 0.012;
      }
      zz.children.forEach((m, i) => (m.position.y = (m.userData.y as number) + Math.sin(t * 1.5 + i) * 0.018));
      mainLight.intensity = MAIN + Math.sin(t * 2.7) * 0.1;
    },
  };
}
