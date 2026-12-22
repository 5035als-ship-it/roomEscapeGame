import * as THREE from "three";
import type { GameState, View3D } from "../engine/types";
import { LOCK_COLORS } from "../engine/locks";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, textTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { CAST, CUTOUTS, SHELF, SIL, STAGE_ANSWER, castOf, drawSil, shadowRot, type CastId } from "./theater";

/**
 * 「지하 인형극장」 3D 버전.
 * 북쪽엔 빨간 커튼이 걸린 인형극 무대, 동쪽엔 줄 인형 유리장과 분장 거울,
 * 서쪽엔 그림자극 스크린과 램프, 남쪽엔 내려온 계단·공연 포스터·표 파는 곳. 가운데엔 관객석 한 줄.
 */

const HALF = 3.5;
const CEIL = 3.4;
const STAGE_H = 0.7;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

const gold = () => mat("#b08a3e", { metalness: 0.6, roughness: 0.35 });
const wood = () => mat("#5a3a22", { roughness: 0.75 });
const darkWood = () => mat("#3a2414", { roughness: 0.85 });
const velvet = () => mat("#8a1a24", { roughness: 0.95 });
const iron = () => mat("#3a3a3c", { metalness: 0.7, roughness: 0.45 });

const wallpaper = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#3a1722";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#4a1f2c";
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 30, 256);
  g.fillStyle = "rgba(176,138,62,0.35)";
  for (let y = 32; y < 256; y += 64)
    for (let x = 47; x < 256; x += 64) {
      g.beginPath();
      g.moveTo(x, y - 8);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 8);
      g.lineTo(x - 6, y);
      g.closePath();
      g.fill();
    }
});
wallpaper.wrapS = wallpaper.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  g.fillStyle = "#4a2e1a";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    const s = 70 + ((i * 37) % 4) * 8;
    g.fillStyle = `rgb(${s + 20},${s - 8},${s - 30})`;
    g.fillRect(0, i * 64 + 2, 512, 60);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(((i * 173) % 400) + 40, i * 64, 3, 64);
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);

function wallpaperMat(rx: number, ry: number) {
  const t = wallpaper.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return mat("#ffffff", { map: t, roughness: 0.9 });
}

function label(text: string, w: number, h: number, opts: { bg?: string; color?: string; font?: string; px?: number } = {}) {
  const px = opts.px ?? 256;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: textTexture(text, px, Math.round((px * h) / w), {
        bg: opts.bg ?? "rgba(0,0,0,0)",
        color: opts.color ?? "#f3e2c8",
        font: opts.font ?? `bold ${Math.round((px * h) / w * 0.62)}px sans-serif`,
      }),
      transparent: true,
      depthWrite: false,
    })
  );
  m.userData.noPick = true;
  return m;
}

/* ───────────── 줄 인형 ───────────── */

/** 발 밑이 원점인 줄 인형. 앞(얼굴)이 +z */
function makePuppet(id: CastId, k = 1, strings = true) {
  const c = castOf(id);
  const g = new THREE.Group();
  const fur = mat(c.fur, { roughness: 0.9 });
  const wear = mat(LOCK_COLORS[c.wear][1], { roughness: 0.7 });
  const black = mat("#111", { roughness: 0.4 });
  const add = (m: THREE.Object3D, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  // 다리 · 몸 · 팔
  [-0.035, 0.035].forEach((x) => add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.12, 8), fur), x, 0.06, 0));
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.2, 14), wear), 0, 0.22, 0);
  if (c.outfit === "망토") {
    const cape = add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 18, 1, true), mat(LOCK_COLORS[c.wear][1], { roughness: 0.7, side: THREE.DoubleSide })), 0, 0.2, -0.01);
    cape.scale.z = 0.8;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), gold()), 0, 0.31, 0.06);
  } else {
    [-1, 1].forEach((s) => add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), gold()), 0.0, 0.2 + s * 0.04, 0.075));
  }
  [-1, 1].forEach((s) => {
    const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.14, 8), fur), s * 0.09, 0.22, 0.01);
    arm.rotation.z = s * 0.5;
  });
  // 머리
  const headY = id === "owl" ? 0.36 : 0.38;
  const head = add(new THREE.Mesh(new THREE.SphereGeometry(id === "owl" ? 0.085 : 0.07, 16, 12), fur), 0, headY, 0);
  if (id === "owl") head.scale.set(1, 0.95, 0.9);
  const eyes = (y: number, z: number, dx: number, r = 0.012) =>
    [-dx, dx].forEach((x) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), black), x, y, z));
  if (id === "rabbit") {
    [-0.028, 0.028].forEach((x, i) => {
      const ear = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.11, 4, 8), fur), x, headY + 0.12, -0.005);
      ear.rotation.z = i ? -0.15 : 0.15;
    });
    eyes(headY + 0.01, 0.062, 0.026);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat("#e89aa8")), 0, headY - 0.015, 0.068);
  } else if (id === "fox") {
    [-0.04, 0.04].forEach((x) => add(new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 8), fur), x, headY + 0.07, 0));
    const snout = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 10), fur), 0, headY - 0.015, 0.08);
    snout.rotation.x = Math.PI / 2;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), black), 0, headY - 0.015, 0.12);
    eyes(headY + 0.015, 0.058, 0.03);
    const tail = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 10), fur), 0.06, 0.1, -0.08);
    tail.rotation.set(-0.9, 0, -0.5);
  } else if (id === "owl") {
    [-0.045, 0.045].forEach((x) => add(new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 6), fur), x, headY + 0.085, 0));
    [-0.032, 0.032].forEach((x) => {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 14), mat("#f4e08a")), x, headY + 0.01, 0.07).rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), black), x, headY + 0.01, 0.077);
    });
    const beak = add(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 6), mat("#e0a030")), 0, headY - 0.03, 0.075);
    beak.rotation.x = Math.PI;
  } else {
    [-0.05, 0.05].forEach((x) => add(new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), fur), x, headY + 0.06, 0));
    add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mat("#8a6a4a")), 0, headY - 0.02, 0.06);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), black), 0, headY - 0.01, 0.088);
    eyes(headY + 0.02, 0.058, 0.028);
  }
  if (strings) {
    const barY = 0.72;
    add(box(0.22, 0.016, 0.016, darkWood(), 0, barY, 0), 0, barY, 0);
    add(box(0.016, 0.016, 0.16, darkWood(), 0, barY, 0), 0, barY, 0);
    const pts = [
      [0, barY, 0, 0, headY + 0.06, 0],
      [-0.11, barY, 0, -0.13, 0.19, 0.01],
      [0.11, barY, 0, 0.13, 0.19, 0.01],
    ].flat();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#e8e0d0", transparent: true, opacity: 0.6 })));
  }
  g.scale.setScalar(k);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return g;
}

/* ───────────── 그림자 · 종이 인형 텍스처 ───────────── */

const SCREEN_LIGHT = "#f6e7bf";

function drawScreen(g: CanvasRenderingContext2D, s: GameState | null, w: number, h: number) {
  const on = !!s?.flags.lampOn;
  g.clearRect(0, 0, w, h);
  if (!on) {
    g.fillStyle = "#4a423a";
    g.fillRect(0, 0, w, h);
    return;
  }
  g.fillStyle = SCREEN_LIGHT;
  g.fillRect(0, 0, w, h);
  const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.55);
  grad.addColorStop(0, "#fff8e0");
  grad.addColorStop(1, "rgba(246,231,191,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const rot = shadowRot(s!);
  const slot = Math.min(w / 3.4, h * 0.8);
  CUTOUTS.forEach((c, i) => drawSil(g, c.id, w * (0.18 + i * 0.32) - slot / 2, (h - slot) / 2, slot, "#2a2018", rot[i], { text: c.digit, color: SCREEN_LIGHT }));
}

/** 판지 종이 인형. 숫자 자리는 진짜 구멍(투명)이다 */
function cutoutTexture(id: string, digit: string) {
  return canvasTexture(256, 256, (g) => {
    const s = SIL[id];
    g.translate(18, 18);
    g.scale(2.2, 2.2);
    g.fillStyle = "#a8804e";
    s.parts.forEach((d) => g.fill(new Path2D(d)));
    g.strokeStyle = "#6a4a26";
    g.lineWidth = 1.2;
    s.parts.forEach((d) => g.stroke(new Path2D(d)));
    g.globalCompositeOperation = "destination-out";
    g.font = "900 24px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(digit, s.hole[0], s.hole[1] + 1);
  });
}

/* ───────────── 방 만들기 ───────────── */

export function createTheater3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0c0608");
  scene.fog = new THREE.Fog("#0c0608", 8, 16);

  scene.add(new THREE.HemisphereLight("#f0d4bc", "#4a2a20", 1.2));
  const chandelier = new THREE.PointLight("#ffd8a0", 9, 0, 1.5);
  chandelier.position.set(0, 3.0, 0.4);
  chandelier.castShadow = true;
  chandelier.shadow.mapSize.set(1024, 1024);
  chandelier.shadow.bias = -0.002;
  scene.add(chandelier);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#24100e", { roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEIL;
  ceiling.userData.noPick = true;
  scene.add(ceiling);
  // 작은 샹들리에
  const chand = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24), gold());
  ring.rotation.x = Math.PI / 2;
  chand.add(ring);
  const bulbs: THREE.Mesh[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffe2a8" }));
    b.position.set(Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.32);
    bulbs.push(b);
    chand.add(b);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), gold());
  rod.position.y = 0.2;
  chand.add(rod);
  chand.position.set(0, CEIL - 0.42, 0.4);
  chand.traverse((o) => (o.userData.noPick = true));
  scene.add(chand);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, CEIL), wallpaperMat(6, 3));
    p.position.y = CEIL / 2;
    p.receiveShadow = true;
    g.add(p);
    // 나무 징두리 · 금색 띠
    g.add(box(HALF * 2, 0.9, 0.04, wood(), 0, 0.45, 0.02));
    g.add(box(HALF * 2, 0.05, 0.06, gold(), 0, 0.92, 0.03));
    g.add(box(HALF * 2, 0.08, 0.06, gold(), 0, CEIL - 0.04, 0.03));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 인형극 무대 ── */
  const north = walls.north;
  const stage = hotspot(new THREE.Group(), "stage");
  const OPEN_W = 3.0; // 무대 입구 너비
  const OPEN_TOP = 2.85;
  stage.add(box(3.8, STAGE_H, 1.25, wood(), 0, STAGE_H / 2, 0.62));
  stage.add(box(3.8, 0.04, 1.27, mat("#3a2414", { roughness: 0.6 }), 0, STAGE_H + 0.02, 0.62));
  // 금빛 프로시니엄 (기둥 둘 + 윗머리)
  [-1, 1].forEach((s) => {
    stage.add(box(0.36, OPEN_TOP + 0.3 - STAGE_H, 0.22, gold(), s * (OPEN_W / 2 + 0.18), STAGE_H + (OPEN_TOP + 0.3 - STAGE_H) / 2, 1.18));
  });
  stage.add(box(OPEN_W + 0.72, 0.42, 0.24, gold(), 0, OPEN_TOP + 0.15, 1.18));
  const sign = label("H 인형극장", 1.2, 0.2, { color: "#3a1a0a", font: "bold 34px serif" });
  sign.position.set(0, OPEN_TOP + 0.15, 1.305);
  stage.add(sign);
  // 무대 배경: 달밤 그림 + 숨은 문
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(OPEN_W, OPEN_TOP - STAGE_H),
    mat("#ffffff", {
      map: canvasTexture(512, 384, (g) => {
        g.fillStyle = "#16204a";
        g.fillRect(0, 0, 512, 384);
        for (let k = 0; k < 60; k++) {
          g.fillStyle = `rgba(255,255,255,${0.4 + (k % 5) * 0.12})`;
          g.beginPath();
          g.arc((k * 97) % 512, (k * 53) % 240, 1 + (k % 3), 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#f4e08a";
        g.beginPath();
        g.arc(400, 80, 40, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#1d3a22";
        g.beginPath();
        g.moveTo(0, 300);
        g.quadraticCurveTo(120, 230, 240, 290);
        g.quadraticCurveTo(380, 340, 512, 260);
        g.lineTo(512, 384);
        g.lineTo(0, 384);
        g.fill();
      }),
      roughness: 0.9,
    })
  );
  backdrop.position.set(0, (OPEN_TOP + STAGE_H) / 2, 0.08); // 벽의 금색 띠보다 앞
  stage.add(backdrop);
  const DOOR_W = 0.62;
  const DOOR_H = 1.25;
  const doorBeyond = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), new THREE.MeshBasicMaterial({ color: "#ffd9a0" }));
  doorBeyond.position.set(-0.6, STAGE_H + DOOR_H / 2, 0.085);
  doorBeyond.visible = false;
  stage.add(doorBeyond);
  const door = new THREE.Group();
  door.position.set(-0.6 - DOOR_W / 2, STAGE_H, 0.1);
  // 숨은 문: 배경 그림의 같은 부분을 칠해 두어 공연 전엔 티가 나지 않는다
  const doorTex = (backdrop.material as THREE.MeshStandardMaterial).map!.clone();
  doorTex.repeat.set(DOOR_W / OPEN_W, DOOR_H / (OPEN_TOP - STAGE_H));
  doorTex.offset.set((-0.6 - DOOR_W / 2 + OPEN_W / 2) / OPEN_W, 0);
  doorTex.needsUpdate = true;
  const doorPanel = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, DOOR_H), mat("#ffffff", { map: doorTex, roughness: 0.9 }));
  doorPanel.position.set(DOOR_W / 2, DOOR_H / 2, 0.012);
  door.add(box(DOOR_W, DOOR_H, 0.02, mat("#2a1a10"), DOOR_W / 2, DOOR_H / 2, 0), doorPanel);
  door.add(box(0.03, 0.03, 0.03, gold(), DOOR_W - 0.07, DOOR_H / 2, 0.02));
  stage.add(door);
  const beyondLight = new THREE.PointLight("#ffd9a0", 0, 3, 1.5);
  beyondLight.position.set(-0.6, 1.4, 0.5);
  stage.add(beyondLight);
  // 막: 왼쪽·오른쪽 두 폭. 열면 양옆으로 주름지며 걷힌다
  const pleated = (w: number, h: number) => {
    const geo = new THREE.PlaneGeometry(w, h, 40, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 14) * 0.035);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, velvet());
    (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    m.castShadow = true;
    return m;
  };
  const CURTAIN_H = OPEN_TOP - STAGE_H + 0.05;
  const curtains = [-1, 1].map((s) => {
    const g = new THREE.Group();
    const m = pleated(OPEN_W / 2 + 0.05, CURTAIN_H);
    m.position.set((-s * (OPEN_W / 2 + 0.05)) / 2, CURTAIN_H / 2, 0);
    g.add(m);
    g.position.set(s * (OPEN_W / 2), STAGE_H, 1.02);
    stage.add(g);
    return g;
  });
  const valance = pleated(OPEN_W + 0.1, 0.28);
  valance.position.set(0, OPEN_TOP - 0.08, 1.06);
  stage.add(valance);
  // 무대 바닥 표시 · 프롬프터 상자
  const marks = ["왼쪽", "가운데", "오른쪽"].map((t, i) => {
    const m = label(t, 0.5, 0.14, { color: "#ffe9b8" });
    m.rotation.x = -0.45; // 무대 가운데쯤 세운 작은 팻말 (관객석 쪽으로 기울임)
    m.position.set((i - 1) * 0.85, STAGE_H + 0.1, 0.42);
    stage.add(m);
    return m;
  });
  const prompter = new THREE.Group();
  prompter.add(box(0.42, 0.16, 0.2, darkWood(), 0, 0.08, 0));
  const wheelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.09),
    mat("#ffffff", {
      map: canvasTexture(256, 68, (g) => {
        g.fillStyle = "#3a2414";
        g.fillRect(0, 0, 256, 68);
        for (let k = 0; k < 3; k++) {
          g.fillStyle = "#e8dcc0";
          g.fillRect(14 + k * 80, 8, 68, 52);
        }
      }),
    })
  );
  wheelFace.position.set(0, 0.09, 0.101);
  prompter.add(wheelFace);
  prompter.scale.setScalar(1.5);
  prompter.position.set(0, STAGE_H, 1.08);
  stage.add(prompter);
  // 발치 조명
  const footBulbs: THREE.Mesh[] = [];
  for (let k = 0; k < 9; k++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#7a6a4a" }));
    b.position.set(-1.6 + k * 0.4, STAGE_H + 0.04, 1.2);
    b.userData.noPick = true;
    footBulbs.push(b);
    stage.add(b);
  }
  const stageLight = new THREE.PointLight("#ffe2a8", 1.2, 4, 1.4);
  stageLight.position.set(0, STAGE_H + 0.5, 1.6);
  stage.add(stageLight);
  // 공연이 끝나면 내려오는 배우 셋
  const actors = STAGE_ANSWER.map((name, i) => {
    const p = makePuppet(CAST.find((c) => c.name === name)!.id, 1.7);
    p.position.set((i - 1) * 0.85, 3.4, 0.6);
    p.visible = false;
    stage.add(p);
    return p;
  });
  stage.add(hitBox(OPEN_W + 0.6, OPEN_TOP + 0.3, 1.3, 0, (OPEN_TOP + 0.3) / 2, 0.62));
  north.add(stage);

  // 커튼 열기 장치
  const crankSocket = hotspot(new THREE.Group(), "crankSocket");
  crankSocket.add(box(0.24, 0.32, 0.06, mat("#b4bac4", { metalness: 0.3, roughness: 0.4, emissive: "#4a4e56", emissiveIntensity: 0.6 }), 0, 0, 0.03));
  const sockHole = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: "#0a0a0a" }));
  sockHole.position.z = 0.062;
  crankSocket.add(sockHole);
  const crankLbl = label("커튼 열기", 0.34, 0.1, { bg: "#f5e6c4", color: "#4a1420" });
  crankLbl.position.set(0, -0.24, 0.02);
  crankSocket.add(crankLbl);
  const handle = new THREE.Group();
  handle.add(box(0.03, 0.03, 0.1, mat("#8a8f99", { metalness: 0.8, roughness: 0.3 }), 0, 0, 0.05));
  handle.add(box(0.03, 0.22, 0.03, mat("#8a8f99", { metalness: 0.8, roughness: 0.3 }), 0, 0.1, 0.1));
  handle.add(box(0.04, 0.04, 0.12, mat("#6a4a2a"), 0, 0.2, 0.16));
  handle.position.z = 0.06;
  crankSocket.add(handle);
  crankSocket.add(hitBox(0.36, 0.6, 0.25, 0, -0.05, 0.1));
  crankSocket.position.set(OPEN_W / 2 + 0.18, 1.2, 1.29); // 오른쪽 금빛 기둥 앞면
  crankSocket.scale.setScalar(1.25);
  north.add(crankSocket);

  /* ── 동쪽: 인형 유리장 · 분장 거울 ── */
  const east = walls.east;
  const CAB_X = -0.6;
  const cabinet = hotspot(new THREE.Group(), "puppets");
  const CW = 2.1;
  const CH = 1.9;
  const CD = 0.5;
  cabinet.add(box(CW, 0.12, CD, darkWood(), 0, 0.06, CD / 2));
  cabinet.add(box(CW, 0.08, CD, darkWood(), 0, CH, CD / 2));
  [-1, 1].forEach((s) => cabinet.add(box(0.06, CH, CD, darkWood(), s * (CW / 2 - 0.03), CH / 2, CD / 2)));
  cabinet.add(box(CW, CH, 0.02, mat("#1e120a"), 0, CH / 2, 0.01));
  cabinet.add(box(CW - 0.12, 0.04, CD - 0.04, wood(), 0, 0.5, CD / 2));
  cabinet.add(box(CW - 0.12, 0.04, CD - 0.04, wood(), 0, CH - 0.18, CD / 2)); // 인형 매다는 선반
  SHELF.forEach((id, i) => {
    const x = -0.72 + i * 0.48;
    const p = makePuppet(id, 1.45);
    p.position.set(x, 0.62, 0.26);
    cabinet.add(p);
    const tag = label(castOf(id).name, 0.42, 0.11, { bg: "#efe2bc", color: "#2a1a0c" });
    tag.position.set(x, 0.58, CD - 0.01);
    cabinet.add(tag);
  });
  const cabLight = new THREE.PointLight("#ffe8c0", 0.25, 2.2, 1.5);
  cabLight.position.set(0, CH - 0.3, 0.35);
  cabinet.add(cabLight);
  const glassDoor = new THREE.Group();
  // 경첩은 오른쪽, 자물쇠는 왼쪽. 열면 오른쪽(남쪽)으로 젖혀진다
  glassDoor.position.set(CW / 2, 0, CD);
  glassDoor.add(new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.04, CH - 0.12), mat("#a8c8d8", { transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.2 })));
  glassDoor.children[0].position.set(-CW / 2, CH / 2, 0);
  [-0.02, -CW + 0.02].forEach((x) => glassDoor.add(box(0.03, CH - 0.12, 0.02, gold(), x, CH / 2, 0)));
  [0.1, CH - 0.06].forEach((y) => glassDoor.add(box(CW, 0.03, 0.02, gold(), -CW / 2, y, 0)));
  cabinet.add(glassDoor);
  const crankItem = new THREE.Group();
  crankItem.add(box(0.25, 0.03, 0.03, mat("#dfe4ea", { metalness: 0.3, roughness: 0.3, emissive: "#6a7078", emissiveIntensity: 0.6 }), 0, 0, 0), box(0.04, 0.04, 0.1, mat("#c8643c", { emissive: "#5a2410", emissiveIntensity: 0.6 }), 0.12, 0, 0.04));
  crankItem.scale.setScalar(1.8);
  crankItem.position.set(-0.45, 0.24, 0.3);
  const crankGlow = new THREE.PointLight("#ffe0a0", 0.5, 0.9, 1.4);
  crankGlow.position.set(0, 0.09, 0.02);
  crankItem.add(crankGlow);
  crankItem.visible = false;
  cabinet.add(crankItem);
  cabinet.add(hitBox(CW, CH, CD + 0.05, 0, CH / 2, CD / 2));
  cabinet.position.set(CAB_X, 0, 0);
  east.add(cabinet);

  const cabLock = hotspot(new THREE.Group(), "cabinetLock");
  // 유리문 왼쪽 가장자리에 걸린 큼직한 자물쇠. 어두운 방에서도 보이게 스스로 조금 빛난다
  const lockGold = mat("#e8b84a", { metalness: 0.35, roughness: 0.4, emissive: "#8a5a10", emissiveIntensity: 0.7 });
  cabLock.add(box(0.32, 0.46, 0.1, lockGold, 0, 0, 0));
  cabLock.add(box(0.19, 0.4, 0.012, mat("#20130a"), 0, 0, 0.052));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 10, 24, Math.PI), mat("#e4e8ee", { metalness: 0.4, roughness: 0.3, emissive: "#6a7078", emissiveIntensity: 0.6 }));
  shackle.position.y = 0.24;
  cabLock.add(shackle);
  ["R", "Y", "B", "W"].forEach((c, k) => {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.041, 24), new THREE.MeshBasicMaterial({ color: LOCK_COLORS[c]?.[1] ?? "#f4f1e8" }));
    dot.position.set(0, 0.144 - k * 0.096, 0.06);
    cabLock.add(dot);
  });
  const lockLbl = label("색 자물쇠", 0.4, 0.11, { bg: "#f5e6c4", color: "#4a1420" });
  lockLbl.position.set(0, -0.31, 0.055);
  cabLock.add(lockLbl);
  cabLock.add(hitBox(0.46, 0.84, 0.2, 0, 0, 0.06));
  const lockLight = new THREE.PointLight("#ffe0a0", 0.4, 1.6, 1.4);
  lockLight.position.set(0, 0.1, 0.5);
  cabLock.add(lockLight);
  cabLock.position.set(CAB_X - CW / 2 - 0.06, 1.1, CD + 0.08);
  east.add(cabLock);

  const mirror = hotspot(new THREE.Group(), "mirror");
  const frame = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), gold());
  frame.scale.set(0.75, 1, 1);
  frame.position.z = 0.02;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.43, 32), mat("#9ab0b8", { metalness: 0.9, roughness: 0.1 }));
  glass.scale.set(0.75, 1, 1);
  glass.position.z = 0.03;
  mirror.add(frame, glass);
  const mirrorBulbs: THREE.Mesh[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffe9a8" }));
    b.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.55, 0.05);
    mirrorBulbs.push(b);
    mirror.add(b);
  }
  mirror.add(box(0.9, 0.05, 0.3, wood(), 0, -0.68, 0.15));
  mirror.add(hitBox(0.9, 1.3, 0.2, 0, -0.05, 0.1));
  mirror.position.set(2.0, 1.55, 0);
  east.add(mirror);
  const mirrorLight = new THREE.PointLight("#ffe9a8", 0.8, 2, 1.5);
  mirrorLight.position.set(2.0, 1.55, 0.5);
  east.add(mirrorLight);

  /* ── 서쪽: 그림자극 ── */
  const west = walls.west;
  const screenG = hotspot(new THREE.Group(), "screen");
  const SW = 2.6;
  const SCY = 2.1; // 스크린 가운데 높이
  const SH = 1.2;
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1024;
  screenCanvas.height = 472;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenMat);
  screenMesh.position.set(0, SCY, 0.06);
  screenG.add(screenMesh);
  [-1, 1].forEach((s) => screenG.add(box(0.08, SH + 0.16, 0.08, gold(), s * (SW / 2 + 0.04), SCY, 0.06)));
  [-1, 1].forEach((s) => screenG.add(box(SW + 0.16, 0.08, 0.08, gold(), 0, SCY + s * (SH / 2 + 0.04), 0.06)));
  const motto = label("그림자 인형은 언제나 두 발로 서야 한다", 2.7, 0.19, { px: 512 });
  motto.position.set(0, SCY + SH / 2 + 0.2, 0.05);
  screenG.add(motto);
  screenG.add(hitBox(SW, SH, 0.1, 0, SCY, 0.08));
  west.add(screenG);

  // 종이 인형 셋 (막대에 매달림)
  const RAIL_Z = 0.85;
  const rail = box(2.3, 0.04, 0.04, darkWood(), 0, 1.5, RAIL_Z);
  rail.userData.noPick = true;
  west.add(rail);
  [-1, 1].forEach((s) => {
    const post = box(0.04, 1.5, 0.04, darkWood(), s * 1.15, 0.75, RAIL_Z);
    post.userData.noPick = true;
    west.add(post);
  });
  const cutouts = CUTOUTS.map((c, i) => {
    const g = hotspot(new THREE.Group(), "cutout", { i: String(i) });
    const stick = box(0.012, 0.1, 0.012, darkWood(), 0, 1.45, 0);
    const piece = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshStandardMaterial({ map: cutoutTexture(c.id, c.digit), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })
    );
    piece.position.y = 1.12;
    g.add(stick, piece, hitBox(0.64, 0.64, 0.1, 0, 1.12, 0));
    g.position.set((i - 1) * 0.72, 0, RAIL_Z);
    west.add(g);
    return piece;
  });

  const lamp = hotspot(new THREE.Group(), "lamp");
  lamp.add(box(0.36, 0.5, 0.36, darkWood(), 0, 0.25, 0));
  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.22, 16, 1, true), mat("#4a4a4a", { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
  lampBody.rotation.x = Math.PI / 2 - 0.25;
  lampBody.position.set(0, 0.66, 0);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: "#6a6a6a" }));
  lampBulb.position.set(0, 0.68, -0.07);
  lamp.add(lampBody, lampBulb, box(0.04, 0.12, 0.04, iron(), 0, 0.55, 0));
  lamp.add(hitBox(0.4, 0.85, 0.4, 0, 0.42, 0));
  lamp.position.set(0, 0, 1.4);
  west.add(lamp);
  const spot = new THREE.SpotLight("#ffe9b8", 0, 6, 0.55, 0.5, 1.2);
  spot.position.set(0, 0.7, 1.35);
  spot.target.position.set(0, SCY, 0);
  west.add(spot, spot.target);

  const trunk = hotspot(new THREE.Group(), "trunk");
  trunk.add(box(0.8, 0.45, 0.5, mat("#6a3a22", { roughness: 0.8 }), 0, 0.225, 0));
  trunk.add(box(0.82, 0.04, 0.52, gold(), 0, 0.36, 0));
  trunk.add(box(0.12, 0.1, 0.02, gold(), 0, 0.3, 0.26));
  const scarf = box(0.5, 0.04, 0.12, mat(LOCK_COLORS.R[1]), 0.05, 0.47, 0.1);
  scarf.rotation.y = 0.3;
  trunk.add(scarf, hitBox(0.85, 0.55, 0.55, 0, 0.27, 0));
  trunk.position.set(-2.5, 0, 0.35);
  west.add(trunk);

  /* ── 남쪽: 계단 · 포스터 · 표 파는 곳 ── */
  const south = walls.south;
  const stairs = hotspot(new THREE.Group(), "stairs");
  for (let k = 0; k < 6; k++) {
    const h = (k + 1) * 0.3;
    stairs.add(box(0.34, h, 0.9, mat(k % 2 ? "#5a3a24" : "#6a4630", { roughness: 0.8 }), -k * 0.32, h / 2, 0.45));
  }
  stairs.add(box(0.05, 1.0, 0.05, gold(), 0.15, 0.8, 0.92));
  stairs.position.set(-2.1, 0, 0);
  south.add(stairs);

  const poster = hotspot(new THREE.Group(), "poster");
  const posterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 1.0),
    mat("#ffffff", {
      map: canvasTexture(360, 500, (g) => {
        g.fillStyle = "#efe0bd";
        g.fillRect(0, 0, 360, 500);
        g.strokeStyle = "#b08a3e";
        g.lineWidth = 12;
        g.strokeRect(6, 6, 348, 488);
        g.fillStyle = "#f4d46a";
        g.beginPath();
        g.arc(290, 70, 30, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#efe0bd";
        g.beginPath();
        g.arc(276, 62, 28, 0, Math.PI * 2);
        g.fill();
        g.textAlign = "center";
        g.fillStyle = "#6a1a24";
        g.font = "bold 38px serif";
        g.fillText("달을 훔친 여우", 180, 150);
        g.fillStyle = "#3a2a1a";
        g.font = "20px sans-serif";
        g.fillText("나오는 순서", 180, 190);
        CAST.forEach((c, i) => {
          const x = 14 + i * 84;
          g.fillStyle = "#6a1a24";
          g.font = "bold 22px sans-serif";
          g.fillText(String(i + 1), x + 38, 228);
          drawSil(g, c.id, x, 236, 76, "#2a2018");
          g.fillStyle = "#3a2a1a";
          g.font = "bold 20px sans-serif";
          g.fillText(c.name, x + 38, 340);
        });
        g.fillStyle = "#6a1a24";
        g.font = "20px sans-serif";
        g.fillText("H 인형 극단", 180, 420);
        g.fillText("표가 모두 팔렸어요", 180, 455);
      }),
      roughness: 0.9,
    })
  );
  posterMesh.position.z = 0.03;
  poster.add(posterMesh, box(0.78, 1.06, 0.03, gold(), 0, 0, 0.01), hitBox(0.8, 1.1, 0.1, 0, 0, 0.05));
  poster.position.set(-0.45, 1.6, 0);
  south.add(poster);

  const booth = hotspot(new THREE.Group(), "booth");
  const BW = 1.7;
  const BH = 2.3;
  const BD = 0.8;
  const boothWood = mat("#6a2a1e", { roughness: 0.7 });
  booth.add(box(BW, 0.95, BD, boothWood, 0, 0.475, BD / 2));
  [-1, 1].forEach((s) => booth.add(box(0.2, BH - 0.95, BD, boothWood, s * (BW / 2 - 0.1), 0.95 + (BH - 0.95) / 2, BD / 2)));
  booth.add(box(BW, 0.4, BD, boothWood, 0, BH - 0.2, BD / 2));
  booth.add(box(BW - 0.4, BH - 1.35, 0.02, mat("#20140c"), 0, 0.95 + (BH - 1.35) / 2, 0.1));
  for (let k = 0; k < 5; k++) booth.add(box(0.02, BH - 1.35, 0.02, gold(), -0.5 + k * 0.25, 0.95 + (BH - 1.35) / 2, BD - 0.05));
  booth.add(box(BW + 0.1, 0.05, 0.3, gold(), 0, 0.97, BD - 0.05));
  const boothSign = label("표 파는 곳", 0.9, 0.2, { bg: "#b08a3e", color: "#3a1a0a", font: "bold 36px serif" });
  boothSign.position.set(0, BH - 0.2, BD + 0.012);
  booth.add(boothSign);
  const boothNote = label("서랍 번호는 그림자에게 물어보시오", 1.55, 0.13, { px: 512, bg: "rgba(20,10,6,0.55)" });
  boothNote.position.set(0, 0.83, BD + 0.012);
  booth.add(boothNote);
  const drawer = new THREE.Group();
  drawer.add(box(0.8, 0.34, 0.03, mat("#8a4a2c"), 0, 0.02, 0.015));
  drawer.add(box(0.56, 0.02, 0.5, darkWood(), 0, -0.08, -0.25));
  [-0.27, 0.27].forEach((x) => drawer.add(box(0.02, 0.14, 0.5, darkWood(), x, -0.02, -0.25)));
  const pad = box(0.52, 0.22, 0.02, mat("#c8ced6", { metalness: 0.3, roughness: 0.4, emissive: "#5a6068", emissiveIntensity: 0.5 }), 0, 0.02, 0.038);
  drawer.add(pad);
  const padDigits = label("_ _ _", 0.44, 0.15, { bg: "#1a1a1a", color: "#8affb0" });
  padDigits.position.set(0, 0.02, 0.052);
  drawer.add(padDigits);
  const scriptPaper = new THREE.Group();
  const paper = box(0.26, 0.03, 0.34, mat("#efe3c6"), 0, 0, 0);
  const ribbon = box(0.27, 0.035, 0.03, mat(LOCK_COLORS.R[1]), 0, 0, 0);
  scriptPaper.add(paper, ribbon);
  scriptPaper.rotation.y = 0.15;
  scriptPaper.position.set(0, -0.055, -0.22);
  drawer.add(scriptPaper);
  const drawerGlow = new THREE.PointLight("#ffe0a0", 0, 1, 1.5);
  drawerGlow.position.set(0, 0.25, 0.1);
  drawer.add(drawerGlow);
  drawer.position.set(0, 0.55, BD);
  booth.add(drawer);
  booth.add(hitBox(BW, BH, BD + 0.1, 0, BH / 2, BD / 2));
  booth.position.set(1.4, 0, 0);
  south.add(booth);

  /* ── 가운데: 관객석 한 줄 (무대를 바라본다) ── */
  const seats = hotspot(new THREE.Group(), "seats");
  for (let k = 0; k < 4; k++) {
    const seat = new THREE.Group();
    seat.add(box(0.5, 0.1, 0.48, velvet(), 0, 0.45, 0));
    seat.add(box(0.5, 0.4, 0.08, velvet(), 0, 0.68, 0.24));
    [-0.27, 0.27].forEach((x) => seat.add(box(0.05, 0.6, 0.5, darkWood(), x, 0.3, 0)));
    seat.position.set([-1.45, -0.8, 0.8, 1.45][k], 0, 0); // 가운데는 통로
    seats.add(seat);
  }
  [-1, 1].forEach((sd) => seats.add(hitBox(1.25, 1.0, 0.6, sd * 1.12, 0.5, 0.05)));
  seats.position.set(0, 0, -1.45);
  scene.add(seats);

  /* ── 상태 반영 ── */
  const screenCtx = screenCanvas.getContext("2d")!;
  let lastScreen = "";
  let lastT = 0;
  let synced = false;
  let curtainTarget = 1; // 막 폭 (1 = 닫힘). animate 는 크기를 고르게만 바꾸므로 폭은 tick 에서 직접 옮긴다
  const paintScreen = (s: GameState) => {
    const key = `${s.flags.lampOn ? 1 : 0}:${shadowRot(s).join("")}`;
    if (key === lastScreen) return;
    lastScreen = key;
    drawScreen(screenCtx, s, screenCanvas.width, screenCanvas.height);
    screenTex.needsUpdate = true;
  };
  drawScreen(screenCtx, null, screenCanvas.width, screenCanvas.height);

  return {
    scene,
    light: { fill: 1.2, exposure: 1.1 }, // 인형 옷 색(힌트)이 하얗게 뜨지 않을 만큼만
    walk: { half: HALF, solids: [stage, cabinet, booth, seats, stairs, trunk, lamp] },
    closeups: {
      stage: { scene: "north", eye: v(0, 1.55, -0.7), look: v(0, 1.35, -3.4), hotspots: ["stage"] },
      crank: { scene: "north", eye: v(1.3, 1.35, -1.0), look: v(1.68, 1.15, -2.3), hotspots: ["crankSocket"] },
      cabinet: { scene: "east", eye: v(0.95, 1.35, -0.7), look: v(3.4, 1.15, -0.8), hotspots: ["puppets", "cabinetLock"] },
      mirror: { scene: "east", eye: v(1.7, 1.5, 2.0), look: v(3.4, 1.5, 2.0), hotspots: ["mirror"] },
      shadow: { scene: "west", eye: v(-0.6, 1.65, 0), look: v(-3.4, 1.3, 0), hotspots: ["screen", "cutout", "lamp"] },
      booth: { scene: "south", eye: v(-1.4, 1.4, 1.2), look: v(-1.4, 1.0, 3.4), hotspots: ["booth"] },
      poster: { scene: "south", eye: v(0.45, 1.6, 2.0), look: v(0.45, 1.6, 3.4), hotspots: ["poster"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 그림자극
      const on = !!f.lampOn;
      paintScreen(s);
      spot.intensity = on ? 4.5 : 0;
      (lampBulb.material as THREE.MeshBasicMaterial).color.set(on ? "#fff2c0" : "#6a6a6a");
      const rot = shadowRot(s);
      cutouts.forEach((p, i) => animate(p, { rotation: e(0, 0, (-rot[i] * Math.PI) / 2) }));

      // 표 파는 곳
      animate(drawer, { position: v(0, 0.55, f.boothOpen ? BD + 0.32 : BD) });
      scriptPaper.visible = !!f.boothOpen && !f.scriptTaken;
      drawerGlow.intensity = scriptPaper.visible ? 1 : 0;
      (padDigits.material as THREE.MeshBasicMaterial).color.set(f.boothOpen ? "#8affb0" : "#ffffff");

      // 유리장
      animate(glassDoor, { rotation: e(0, f.cabinetOpen ? 1.25 : 0, 0) });
      // 열리면 고리가 왼쪽 다리를 축으로 돌아 나온다
      const turn = f.cabinetOpen ? -1 : 0;
      shackle.rotation.y = turn;
      shackle.position.set(-0.1 + 0.1 * Math.cos(turn), 0.24, -0.1 * Math.sin(turn));
      lockLight.intensity = f.cabinetOpen ? 0.2 : 0.4;
      crankItem.visible = !!f.cabinetOpen && !f.crankTaken;

      // 무대
      const up = !!f.curtainUp;
      curtainTarget = up ? 0.16 : 1;
      if (!synced) curtains.forEach((c) => (c.scale.x = curtainTarget)); // 이어하기: 처음엔 애니메이션 없이
      synced = true;
      handle.visible = up;
      marks.forEach((m) => (m.visible = up));
      footBulbs.forEach((b) => (b.material as THREE.MeshBasicMaterial).color.set(up ? "#ffe9a8" : "#7a6a4a"));
      stageLight.intensity = up ? 3 : 1.2;
      const done = !!f.playDone;
      actors.forEach((a) => {
        a.visible = done;
        animate(a, { position: v(a.position.x, done ? STAGE_H + 0.02 : 3.4, 0.6) });
      });
      animate(door, { rotation: e(0, done ? 1.5 : 0, 0) });
      doorBeyond.visible = done;
      beyondLight.intensity = done ? 3 : 0;
      (wheelFace.material as THREE.MeshStandardMaterial).emissive.set(done ? "#806020" : "#4a4234");
    },
    tick(t) {
      const dt = Math.min(0.2, Math.max(0, t - lastT));
      lastT = t;
      curtains.forEach((c) => (c.scale.x += (curtainTarget - c.scale.x) * (1 - Math.exp(-dt * 3))));
      chandelier.intensity = 9 + Math.sin(t * 7) * 0.15;
      mirrorBulbs.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).color.setHSL(0.13, 1, 0.78 + Math.sin(t * 3 + i) * 0.08)));
      actors.forEach((a, i) => {
        if (a.visible) a.rotation.z = Math.sin(t * 3 + i * 1.3) * 0.12;
      });
    },
  };
}
