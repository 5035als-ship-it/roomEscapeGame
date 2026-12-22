import * as THREE from "three";
import type { View3D } from "../engine/types";
import { box, canvasTexture, createView3D, hitBox, hotspot, mat, svgTexture, wallGroup, type Room3D, type WallName } from "../engine/view3d";
import { CABINET_TUBES, FRAMES, MIRROR_WORD, MIXES, PAINT, SWITCH_ANSWER, guestPortrait, miniPainting, selfPortrait, stillLife } from "./atelier";

/**
 * 「화가의 작업실」 3D 버전.
 * 크림색 회벽과 물감 튄 마루, 북쪽 위로 커다란 지붕 창.
 * 북쪽엔 그림 받침대(그리다 만 얼굴 그림)과 작업대(팔레트·붓통·그림 도구 상자), 동쪽엔 액자 여섯 점과 액자 전등 스위치,
 * 색 섞기 표와 조각상, 서쪽엔 천 덮인 그림·물감 보관함·조명 스탠드, 남쪽엔 문이 숨은 H의 그림과 전신 거울.
 */

const HALF = 3.5;
const HEIGHT = 3.4;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const e = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
const svg = (inner: string, viewBox: string) => `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

const brass = () => mat("#c9a13a", { metalness: 0.8, roughness: 0.3 });
const wood = () => mat("#7a5432", { roughness: 0.7 });
const darkWood = () => mat("#5a3a22", { roughness: 0.8 });
const gilt = () => mat("#b8893a", { metalness: 0.6, roughness: 0.35 });

const plaster = canvasTexture(256, 256, (g) => {
  g.fillStyle = "#e6dccb";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${120 + ((i * 37) % 60)},${100 + ((i * 17) % 50)},80,0.05)`;
    g.fillRect((i * 97) % 256, (i * 61) % 256, 3, 3);
  }
});
plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;

const floorTex = canvasTexture(512, 512, (g) => {
  const tones = ["#6a4a30", "#5e4129", "#664630", "#5a3e26"];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % tones.length];
    g.fillRect(i * 64, 0, 64, 512);
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillRect(i * 64, 0, 2, 512);
    g.fillRect(i * 64, ((i * 173) % 400) + 40, 64, 2);
  }
  // 물감 튄 자국
  const c = ["#d0443c", "#3b6fd1", "#e9c845", "#3f9e5a", "#e8893a", "#f4f1e8"];
  for (let i = 0; i < 26; i++) {
    g.fillStyle = c[i % c.length];
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse((i * 151) % 512, (i * 89) % 512, 4 + (i % 4) * 3, 3 + (i % 3) * 2, i, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(2, 2);

function wallPlane(w: number, h: number, x: number, y: number) {
  const tex = plaster.clone();
  tex.repeat.set(w / 1.5, h / 1.5);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.95 }));
  m.position.set(x, y, 0);
  m.receiveShadow = true;
  return m;
}

/** 그림 한 장 (평면). svg 안쪽 그림을 텍스처로 */
function picture(inner: string, vb: [number, number], w: number, h: number) {
  const tex = svgTexture(svg(inner, `0 0 ${vb[0]} ${vb[1]}`), vb[0] * 2, vb[1] * 2);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.9 }));
}

/** 그림 받침대 (세 다리 + 받침대) */
function easelFrame(height = 1.9) {
  const g = new THREE.Group();
  const legL = box(0.05, height, 0.05, wood(), -0.32, height / 2, 0);
  legL.rotation.z = -0.16;
  const legR = box(0.05, height, 0.05, wood(), 0.32, height / 2, 0);
  legR.rotation.z = 0.16;
  const legB = box(0.05, height, 0.05, wood(), 0, height / 2 - 0.05, -0.32);
  legB.rotation.x = -0.3;
  g.add(legL, legR, legB);
  g.add(box(0.8, 0.05, 0.12, wood(), 0, 0.95, 0.05)); // 받침
  return g;
}

function tubeMesh(color: string) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10), mat("#e8e4dc", { metalness: 0.3, roughness: 0.4 }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.05, 10), mat(color));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 8), mat("#333"));
  cap.position.y = 0.06;
  g.add(body, band, cap);
  return g;
}

export function createAtelier3D(): Promise<View3D> {
  return Promise.resolve(createView3D(buildRoom));
}

function buildRoom(): Room3D {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1a1612");
  scene.fog = new THREE.Fog("#1a1612", 8, 16);

  scene.add(new THREE.HemisphereLight("#fff4e0", "#4a3a2a", 1.4));
  // 지붕 창으로 쏟아지는 빛
  const sun = new THREE.DirectionalLight("#fff6e0", 2.2);
  sun.position.set(-1, 6, -2.5);
  sun.target.position.set(0.5, 0, 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
  sun.shadow.camera.right = sun.shadow.camera.top = 4;
  sun.shadow.bias = -0.002;
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight("#ffe2b0", 5, 0, 1.6);
  fill.position.set(0, 2.9, 0.8);
  scene.add(fill);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#ffffff", { map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat("#d8ccb6"));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  scene.add(ceiling);
  // 천장 유리 (지붕 창 이어짐)
  const roofGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), new THREE.MeshBasicMaterial({ color: "#cfe6f6" }));
  roofGlass.rotation.x = Math.PI / 2;
  roofGlass.position.set(0, HEIGHT - 0.01, -2.2);
  roofGlass.userData.noPick = true;
  scene.add(roofGlass);
  for (let i = -1; i <= 1; i++) {
    const bar = box(0.06, 0.06, 2.4, darkWood(), i * 0.85, HEIGHT - 0.04, -2.2);
    bar.userData.noPick = true;
    scene.add(bar);
  }
  // 빛줄기
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.9, HEIGHT, 4, 1, true),
    new THREE.MeshBasicMaterial({ color: "#fff6d8", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide })
  );
  shaft.rotation.y = Math.PI / 4;
  shaft.position.set(0, HEIGHT / 2, -1.6);
  shaft.userData.noPick = true;
  scene.add(shaft);
  // 떠다니는 먼지
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i++) {
    dustPos[i * 3] = ((i * 0.37) % 1) * 2.4 - 1.2;
    dustPos[i * 3 + 1] = ((i * 0.61) % 1) * 2.8 + 0.3;
    dustPos[i * 3 + 2] = ((i * 0.73) % 1) * 2.4 - 2.8;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: "#fff8e0", size: 0.02, transparent: true, opacity: 0.6 }));
  dust.userData.noPick = true;
  scene.add(dust);

  const walls = {} as Record<WallName, THREE.Group>;
  for (const name of ["north", "east", "south", "west"] as WallName[]) {
    const g = wallGroup(name, HALF);
    if (name !== "south") g.add(wallPlane(HALF * 2, HEIGHT, 0, HEIGHT / 2));
    g.add(box(HALF * 2, 0.14, 0.04, darkWood(), 0, 0.07, 0.02)); // 걸레받이
    g.add(box(HALF * 2, 0.1, 0.06, wood(), 0, HEIGHT - 0.05, 0.03));
    walls[name] = g;
    scene.add(g);
  }

  /* ── 북쪽: 지붕 창·그림 받침대·작업대 ── */
  const north = walls.north;
  const skylight = hotspot(new THREE.Group(), "skylight");
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), new THREE.MeshBasicMaterial({ color: "#bfe0f4" }));
  glass.position.set(0, 2.8, 0.02);
  const cloud = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  cloud.scale.set(2.2, 0.6, 1);
  cloud.position.set(-0.8, 2.95, 0.03);
  skylight.add(glass, cloud);
  for (let i = -2; i <= 2; i++) skylight.add(box(0.06, 1.06, 0.06, darkWood(), i * 0.85, 2.8, 0.04));
  skylight.add(box(3.5, 0.06, 0.06, darkWood(), 0, 2.28, 0.04), box(3.5, 0.05, 0.05, darkWood(), 0, 2.8, 0.05));
  north.add(skylight);

  // 그림 받침대와 그리다 만 얼굴 그림
  const easel = hotspot(new THREE.Group(), "easel");
  easel.add(easelFrame());
  const portraitNormal = picture(guestPortrait(0, 0, 200, 200, false), [200, 200], 0.8, 0.8);
  const portraitUV = picture(guestPortrait(0, 0, 200, 200, true), [200, 200], 0.8, 0.8);
  const canvasBack = box(0.84, 0.84, 0.03, mat("#c8b898"), 0, 0, -0.018);
  const portraitG = new THREE.Group();
  portraitG.add(canvasBack, portraitNormal, portraitUV);
  portraitG.position.set(0, 1.4, 0.1);
  portraitG.rotation.x = -0.1;
  (portraitUV.material as THREE.MeshStandardMaterial).emissive = new THREE.Color("#ffffff");
  (portraitUV.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.35;
  (portraitUV.material as THREE.MeshStandardMaterial).emissiveMap = (portraitUV.material as THREE.MeshStandardMaterial).map;
  easel.add(portraitG);
  const uvGlow = new THREE.PointLight("#9a7aff", 0, 1.6, 1.5);
  uvGlow.position.set(0, 1.3, 0.6);
  easel.add(uvGlow);
  easel.add(hitBox(0.9, 1.9, 0.6, 0, 0.95, 0));
  easel.position.set(-0.5, 0, 1.1);
  north.add(easel);

  const stool = hotspot(new THREE.Group(), "stool");
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), wood());
  seat.position.y = 0.6;
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.04, 20), mat("#b44a3a", { roughness: 1 }));
  cushion.position.y = 0.64;
  stool.add(seat, cushion);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = box(0.035, 0.62, 0.035, darkWood(), Math.cos(a) * 0.14, 0.3, Math.sin(a) * 0.14);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    stool.add(leg);
  }
  stool.position.set(0.55, 0, 1.75);
  north.add(stool);

  // 작업대
  const table = new THREE.Group();
  table.add(box(1.4, 0.05, 0.7, wood(), 0, 0.88, 0));
  [[-0.64, -0.3], [0.64, -0.3], [-0.64, 0.3], [0.64, 0.3]].forEach(([x, z]) => table.add(box(0.05, 0.86, 0.05, darkWood(), x, 0.43, z)));
  table.position.set(1.75, 0, 0.45);
  north.add(table);
  const TOP = 0.905;

  const palette = hotspot(new THREE.Group(), "palette");
  const palShape = new THREE.Shape();
  palShape.absellipse(0, 0, 0.22, 0.15, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(-0.13, 0.02, 0.03, 0.025, 0, Math.PI * 2, false, 0);
  palShape.holes.push(hole);
  const palMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(palShape, { depth: 0.012, bevelEnabled: false }), mat("#c8a070", { roughness: 0.6 }));
  palMesh.rotation.x = -Math.PI / 2;
  palette.add(palMesh);
  ["#d0443c", "#e9c845", "#3b6fd1", "#f4f1e8", "#e8893a", "#3f9e5a"].forEach((c, i) => {
    const dab = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(c, { roughness: 0.3 }));
    dab.scale.y = 0.4;
    const a = -0.6 + i * 0.4;
    dab.position.set(Math.cos(a) * 0.15, 0.016, -Math.sin(a) * 0.09);
    palette.add(dab);
  });
  palette.add(hitBox(0.46, 0.08, 0.32, 0, 0.03, 0));
  palette.position.set(1.3, TOP, 0.5);
  palette.rotation.y = 0.2;
  north.add(palette);

  const brushJar = hotspot(new THREE.Group(), "brushJar");
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.16, 16), mat("#5a7a8a", { roughness: 0.4 }));
  jar.position.y = 0.08;
  brushJar.add(jar);
  ["#d0443c", "#e9c845", "#3b6fd1", "#3f9e5a"].forEach((c, i) => {
    const b = new THREE.Group();
    b.add(box(0.012, 0.3, 0.012, mat("#8a5a2a"), 0, 0.15, 0));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 6), mat(c));
    tip.position.y = 0.32;
    b.add(tip);
    b.position.set(-0.03 + i * 0.02, 0.02, (i % 2) * 0.02 - 0.01);
    b.rotation.z = -0.25 + i * 0.15;
    brushJar.add(b);
  });
  const knife = new THREE.Group();
  knife.add(box(0.016, 0.1, 0.016, mat("#6a4428"), 0, 0.1, 0));
  const blade = box(0.03, 0.14, 0.004, mat("#d0d4d8", { metalness: 0.9, roughness: 0.2 }), 0, 0.22, 0);
  knife.add(blade);
  knife.position.set(0.035, 0.02, 0.02);
  knife.rotation.z = -0.35;
  brushJar.add(knife);
  brushJar.add(hitBox(0.2, 0.45, 0.2, 0, 0.2, 0));
  brushJar.position.set(1.8, TOP, 0.3);
  north.add(brushJar);

  // 그림 도구 상자 (알파벳 자물쇠)
  const paintBox = hotspot(new THREE.Group(), "paintBox");
  const PBW = 0.4, PBD = 0.26;
  const boxWood = mat("#8a5a32", { roughness: 0.55 });
  paintBox.add(box(PBW, 0.02, PBD, boxWood, 0, 0.01, 0));
  paintBox.add(box(PBW, 0.12, 0.02, boxWood, 0, 0.06, -PBD / 2 + 0.01));
  paintBox.add(box(PBW, 0.12, 0.02, boxWood, 0, 0.06, PBD / 2 - 0.01));
  paintBox.add(box(0.02, 0.12, PBD, boxWood, -PBW / 2 + 0.01, 0.06, 0));
  paintBox.add(box(0.02, 0.12, PBD, boxWood, PBW / 2 - 0.01, 0.06, 0));
  const boxNote = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), mat("#f4ecd8"));
  boxNote.rotation.x = -Math.PI / 2;
  boxNote.position.set(0.05, 0.025, 0);
  const boxTubes = new THREE.Group();
  ["빨강", "노랑", "파랑"].forEach((c, i) => {
    const t = tubeMesh(PAINT[c]);
    t.rotation.z = Math.PI / 2;
    t.position.set(-0.1, 0.04, -0.07 + i * 0.05);
    boxTubes.add(t);
  });
  paintBox.add(boxNote, boxTubes);
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.12, -PBD / 2);
  boxLid.add(box(PBW + 0.02, 0.03, PBD + 0.02, mat("#a06a3a", { roughness: 0.5 }), 0, 0.015, PBD / 2));
  paintBox.add(boxLid);
  // 알파벳 다이얼 자물쇠
  const dialTex = canvasTexture(160, 48, (g) => {
    g.fillStyle = "#c9a13a";
    g.fillRect(0, 0, 160, 48);
    g.fillStyle = "#2a2018";
    for (let i = 0; i < 5; i++) g.fillRect(8 + i * 30, 8, 26, 32);
    g.fillStyle = "#e8dcc0";
    g.font = "bold 22px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < 5; i++) g.fillText("A", 21 + i * 30, 25);
  });
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.06), mat("#ffffff", { map: dialTex, metalness: 0.4, roughness: 0.4 }));
  dial.position.set(0, 0.07, PBD / 2 + 0.002);
  paintBox.add(dial);
  paintBox.add(hitBox(PBW + 0.06, 0.25, PBD + 0.06, 0, 0.1, 0));
  paintBox.position.set(2.2, TOP, 0.52);
  north.add(paintBox);

  /* ── 동쪽: 액자·스위치·색 섞기 표·조각상 ── */
  const east = walls.east;
  const frameLights: { light: THREE.PointLight; lamp: THREE.Mesh; night: boolean }[] = [];
  FRAMES.forEach((fr, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const g = hotspot(new THREE.Group(), "frame", { n: fr.n });
    g.add(box(0.5, 0.4, 0.04, gilt(), 0, 0, 0.02));
    const pic = picture(miniPainting(fr, 0, 0, 120, 90), [120, 90], 0.42, 0.32);
    pic.position.z = 0.042;
    g.add(pic);
    const plateTex = canvasTexture(96, 48, (c) => {
      c.fillStyle = "#e0b94a";
      c.fillRect(0, 0, 96, 48);
      c.fillStyle = "#1e1206";
      c.font = "bold 36px serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(fr.n, 48, 26);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085), mat("#ffffff", { map: plateTex, metalness: 0.5, roughness: 0.4 }));
    plate.position.set(0, -0.255, 0.01);
    g.add(plate);
    // 액자 전등
    const lamp = box(0.18, 0.03, 0.05, mat("#8a7a5a", { metalness: 0.5 }), 0, 0.25, 0.07);
    g.add(lamp, box(0.015, 0.015, 0.06, brass(), 0, 0.25, 0.03));
    const light = new THREE.PointLight("#fff0b0", 0, 0.9, 1.5);
    light.position.set(0, 0.18, 0.2);
    g.add(light);
    frameLights.push({ light, lamp, night: fr.night });
    g.add(hitBox(0.52, 0.6, 0.1, 0, -0.03, 0.04));
    g.position.set(-1.05 + col * 0.65, 2.1 - row * 0.68, 0);
    east.add(g);
  });

  const switchPanel = hotspot(new THREE.Group(), "switchPanel");
  switchPanel.add(box(0.42, 0.42, 0.04, mat("#d8d0c0", { roughness: 0.5 }), 0, 0, 0.02));
  switchPanel.add(box(0.38, 0.12, 0.01, mat("#8a7a6a"), 0, 0.1, 0.045));
  const toggles = FRAMES.map((fr, i) => {
    const t = new THREE.Group();
    t.add(box(0.025, 0.06, 0.025, mat("#eeeeee", { roughness: 0.3 }), 0, 0.02, 0.015));
    t.position.set(-0.15 + i * 0.06, 0.1, 0.05);
    t.userData.on = SWITCH_ANSWER.includes(fr.n);
    switchPanel.add(t);
    return t;
  });
  // 아래 칸 (덮개가 앞으로 열린다)
  switchPanel.add(box(0.34, 0.16, 0.02, mat("#2a2018"), 0, -0.1, 0.03));
  const film = box(0.16, 0.1, 0.006, mat("#8a55c9", { transparent: true, opacity: 0.85, roughness: 0.2 }), 0, -0.1, 0.045);
  switchPanel.add(film);
  const hatch = new THREE.Group();
  hatch.position.set(0, -0.18, 0.05);
  hatch.add(box(0.34, 0.16, 0.012, mat("#c8bca6"), 0, 0.08, 0));
  switchPanel.add(hatch);
  switchPanel.add(hitBox(0.46, 0.46, 0.12, 0, 0, 0.05));
  switchPanel.position.set(0.95, 1.3, 0);
  east.add(switchPanel);

  const chartTex = canvasTexture(280, 360, (g) => {
    g.fillStyle = "#f6f2e8";
    g.fillRect(0, 0, 280, 360);
    g.strokeStyle = "#6a5a4a";
    g.lineWidth = 6;
    g.strokeRect(3, 3, 274, 354);
    g.fillStyle = "#3a2a1a";
    g.font = "bold 26px serif";
    g.textAlign = "center";
    g.fillText("색 섞기", 140, 40);
    const dot = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#888";
      g.lineWidth = 1.5;
      g.stroke();
    };
    MIXES.forEach(([a, b, c], i) => {
      const y = 85 + i * 58;
      dot(45, y, 17, PAINT[a]);
      dot(115, y, 17, PAINT[b]);
      dot(210, y, 22, PAINT[c]);
      g.fillStyle = "#333";
      g.font = "bold 24px sans-serif";
      g.fillText("+", 80, y + 8);
      g.fillText("=", 160, y + 8);
    });
  });
  const colorChart = hotspot(new THREE.Group(), "colorChart");
  colorChart.add(box(0.74, 0.94, 0.02, darkWood(), 0, 0, 0.01));
  const chartFace = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), mat("#ffffff", { map: chartTex }));
  chartFace.position.z = 0.022;
  colorChart.add(chartFace);
  colorChart.position.set(2.0, 1.75, 0);
  east.add(colorChart);

  const bust = hotspot(new THREE.Group(), "bust");
  const plasterMat = mat("#f0efea", { roughness: 0.9 });
  bust.add(box(0.45, 1.0, 0.45, mat("#d8d4cc", { roughness: 0.9 }), 0, 0.5, 0));
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), plasterMat);
  shoulders.scale.set(1.2, 0.6, 0.7);
  shoulders.position.y = 1.0;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 12), plasterMat);
  neck.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), plasterMat);
  head.scale.set(0.9, 1.15, 1);
  head.position.set(0, 1.32, 0.01);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), plasterMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.31, 0.12);
  bust.add(shoulders, neck, head, nose);
  bust.position.set(-2.4, 0, 0.45);
  bust.rotation.y = 0.3;
  east.add(bust);

  /* ── 서쪽: 그림 더미·천 덮인 그림·물감 보관함·조명 스탠드 ── */
  const west = walls.west;
  const canvasStack = hotspot(new THREE.Group(), "canvasStack");
  ["#c8b898", "#d8cbb0", "#bfae8e"].forEach((c, i) => {
    const cv = box(0.7 + i * 0.1, 0.9 + i * 0.12, 0.03, mat(c), 0, (0.9 + i * 0.12) / 2, 0.12 + i * 0.06);
    cv.rotation.x = -0.18;
    cv.position.x = i * 0.05;
    canvasStack.add(cv);
  });
  canvasStack.position.set(-2.6, 0, 0.05);
  west.add(canvasStack);

  const covered = hotspot(new THREE.Group(), "coveredCanvas");
  covered.add(easelFrame(1.8));
  const still = picture(stillLife(0, 0, 200, 240), [200, 240], 0.7, 0.84);
  const stillG = new THREE.Group();
  stillG.add(box(0.74, 0.88, 0.03, mat("#c8b898"), 0, 0, -0.018), still);
  stillG.position.set(0, 1.42, 0.1);
  stillG.rotation.x = -0.1;
  covered.add(stillG);
  const clothMat = mat("#e8e2d4", { roughness: 1, side: THREE.DoubleSide });
  const cloth = new THREE.Group();
  const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 12, 1, true, -Math.PI / 2, Math.PI), clothMat);
  drape.rotation.y = Math.PI;
  drape.scale.z = 0.25;
  drape.position.set(0, 1.38, 0.12);
  const drapeTop = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), clothMat);
  drapeTop.scale.set(1, 0.15, 0.3);
  drapeTop.position.set(0, 1.88, 0.1);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.012, 6, 24), mat("#8a5a2a"));
  cord.rotation.x = Math.PI / 2;
  cord.scale.y = 0.3;
  cord.position.set(0, 1.3, 0.12);
  cloth.add(drape, drapeTop, cord);
  covered.add(cloth);
  const clothPile = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), clothMat);
  clothPile.scale.set(1.2, 0.25, 0.8);
  clothPile.position.set(0.2, 0, 0.5);
  covered.add(clothPile);
  covered.add(hitBox(0.9, 1.9, 0.6, 0, 0.95, 0.05));
  covered.position.set(-1.3, 0, 0.7);
  covered.rotation.y = 0.15;
  west.add(covered);

  // 물감 보관함 (버튼 자물쇠)
  const cabinet = hotspot(new THREE.Group(), "paintCabinet");
  const CW = 1.0, CH = 1.7, CD = 0.45;
  const cabWood = mat("#6a4a32", { roughness: 0.7 });
  cabinet.add(box(CW, CH, 0.03, cabWood, 0, CH / 2, 0.015));
  cabinet.add(box(0.03, CH, CD, cabWood, -CW / 2 + 0.015, CH / 2, CD / 2));
  cabinet.add(box(0.03, CH, CD, cabWood, CW / 2 - 0.015, CH / 2, CD / 2));
  cabinet.add(box(CW, 0.03, CD, cabWood, 0, CH - 0.015, CD / 2), box(CW, 0.06, CD, cabWood, 0, 0.03, CD / 2));
  cabinet.add(box(CW, 0.04, CD + 0.06, cabWood, 0, CH + 0.02, CD / 2));
  cabinet.add(box(CW - 0.06, 1.62, 0.01, mat("#2a1a10"), 0, CH / 2, 0.035));
  [0.55, 1.1].forEach((y) => cabinet.add(box(CW - 0.06, 0.025, CD - 0.05, cabWood, 0, y, CD / 2)));
  CABINET_TUBES.forEach((t, i) => {
    const m = tubeMesh(PAINT[t]);
    m.position.set(-0.36 + i * 0.14, 1.17, 0.25);
    cabinet.add(m);
  });
  const cabNote = hotspot(new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), mat("#f4ecd8")), "cabinetNote");
  cabNote.rotation.x = -Math.PI / 2 + 0.25;
  cabNote.position.set(0, 0.6, 0.25);
  cabinet.add(cabNote);
  const cabDoor = new THREE.Group();
  cabDoor.position.set(-CW / 2, 0, CD + 0.01);
  cabDoor.add(box(CW, CH - 0.06, 0.03, mat("#7a5a3a", { roughness: 0.6 }), CW / 2, CH / 2, 0));
  cabDoor.add(box(CW - 0.2, 0.5, 0.01, mat("#6a4a2a"), CW / 2, 0.45, 0.02));
  // 색 버튼 판
  cabDoor.add(box(0.42, 0.3, 0.02, brass(), CW / 2, 1.15, 0.025));
  CABINET_TUBES.forEach((t, i) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 16), mat(PAINT[t], { roughness: 0.4 }));
    b.rotation.x = Math.PI / 2;
    b.position.set(CW / 2 - 0.13 + (i % 3) * 0.13, 1.21 - Math.floor(i / 3) * 0.12, 0.04);
    cabDoor.add(b);
  });
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), brass());
  handle.position.set(CW - 0.07, 0.85, 0.04);
  cabDoor.add(handle);
  cabinet.add(cabDoor);
  // 닫혀 있을 때만 장 전체를 감싸는 클릭 영역 (열리면 안쪽 쪽지를 누를 수 있게 치운다)
  const cabHit = hitBox(CW + 0.04, CH, CD + 0.1, 0, CH / 2, CD / 2);
  cabinet.add(cabHit);
  cabinet.position.set(0.6, 0, 0);
  west.add(cabinet);

  const lampStand = hotspot(new THREE.Group(), "lampStand");
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.7, 8), mat("#2a2a2a", { metalness: 0.6 }));
  pole.position.y = 0.85;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), mat("#2a2a2a", { metalness: 0.6 }));
  base.position.y = 0.02;
  const shadeMat = mat("#d8c890", { side: THREE.DoubleSide, roughness: 0.9 });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.22, 20, 1, true), shadeMat);
  shade.position.y = 1.75;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: "#8a8270" }));
  bulb.position.y = 1.7;
  const lampLight = new THREE.SpotLight("#ffe2a0", 0, 5, 0.8, 0.6, 1.4);
  lampLight.position.set(0, 1.7, 0);
  lampLight.target.position.set(-0.8, 0, 0.2);
  lampStand.add(pole, base, shade, bulb, lampLight, lampLight.target);
  lampStand.add(hitBox(0.4, 1.9, 0.4, 0, 0.95, 0));
  lampStand.position.set(2.1, 0, 0.6);
  west.add(lampStand);

  /* ── 남쪽: H 그림(숨은 문)·거울·앞치마 ── */
  const south = walls.south;
  const DW = 1.0, DH = 2.2;
  south.add(wallPlane(HALF - DW / 2, HEIGHT, -(HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(HALF - DW / 2, HEIGHT, (HALF + DW / 2) / 2, HEIGHT / 2));
  south.add(wallPlane(DW, HEIGHT - DH, 0, DH + (HEIGHT - DH) / 2));
  // 문 너머: 초록 연기 감도는 통로
  const beyond = new THREE.Group();
  beyond.add(box(DW, 0.02, 2.5, mat("#2a3a2e"), 0, 0.01, -1.25));
  beyond.add(box(0.05, DH, 2.5, mat("#1e2a22"), -DW / 2, DH / 2, -1.25), box(0.05, DH, 2.5, mat("#1e2a22"), DW / 2, DH / 2, -1.25));
  beyond.add(box(DW, DH, 0.05, mat("#14201a"), 0, DH / 2, -2.5));
  const beyondLight = new THREE.PointLight("#6aff9a", 0, 4, 1.5);
  beyondLight.position.set(0, 1.6, -1.5);
  beyond.add(beyondLight);
  beyond.traverse((o) => (o.userData.noPick = true));
  south.add(beyond);
  const door = hotspot(new THREE.Group(), "door");
  door.add(hitBox(DW, DH, 0.1, 0, DH / 2, -0.06));
  south.add(door);

  // H 그림: 왼쪽 경첩으로 문처럼 열린다
  const PW = 1.4, PH = 2.4;
  const portraitHinge = new THREE.Group();
  portraitHinge.position.set(-PW / 2, 0, 0.06);
  const selfG = hotspot(new THREE.Group(), "selfPortrait");
  selfG.add(box(PW, PH, 0.08, gilt(), PW / 2, 0.06 + PH / 2, 0));
  const selfPic = picture(selfPortrait(0, 0, 140, 240), [140, 240], PW - 0.2, PH - 0.2);
  selfPic.position.set(PW / 2, 0.06 + PH / 2, 0.042);
  selfG.add(selfPic);
  const titleTex = canvasTexture(128, 32, (g) => {
    g.fillStyle = "#c9a13a";
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = "#2a1a0a";
    g.font = "bold 16px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("H 그림", 64, 17);
  });
  const titlePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), mat("#ffffff", { map: titleTex, metalness: 0.5, roughness: 0.4 }));
  titlePlate.position.set(PW / 2, 0.14, 0.045);
  selfG.add(titlePlate);
  portraitHinge.add(selfG);
  // 자물쇠 (3자리 다이얼)
  const latch = hotspot(new THREE.Group(), "latch");
  latch.add(box(0.12, 0.22, 0.06, brass(), 0, 0, 0));
  const latchTex = canvasTexture(48, 96, (g) => {
    g.fillStyle = "#c9a13a";
    g.fillRect(0, 0, 48, 96);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = "#2a2018";
      g.fillRect(8, 8 + i * 28, 32, 24);
      g.fillStyle = "#e8dcc0";
      g.font = "bold 18px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("0", 24, 21 + i * 28);
    }
  });
  const latchFace = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.2), mat("#ffffff", { map: latchTex, metalness: 0.4, roughness: 0.4 }));
  latchFace.position.z = 0.031;
  latch.add(latchFace);
  latch.add(hitBox(0.18, 0.3, 0.12, 0, 0, 0));
  latch.position.set(PW + 0.08, 1.15, 0.02);
  portraitHinge.add(latch);
  south.add(portraitHinge);

  const mirror = hotspot(new THREE.Group(), "mirror");
  const mFrame = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), mat("#7a5a32", { roughness: 0.5 }));
  mFrame.scale.set(1, 1.7, 1);
  const mGlass = new THREE.Mesh(new THREE.CircleGeometry(0.44, 40), mat("#c8d6e2", { metalness: 0.95, roughness: 0.06 }));
  mGlass.scale.set(1, 1.72, 1);
  mGlass.position.z = 0.01;
  const reflTex = canvasTexture(256, 96, (g) => {
    g.fillStyle = "rgba(26,18,56,0.9)";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = "#9fffd0";
    g.font = "bold 56px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(MIRROR_WORD, 128, 52);
  });
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshBasicMaterial({ map: reflTex, transparent: true, opacity: 0.85 }));
  reflection.position.set(0, -0.1, 0.02);
  const mirrorFace = new THREE.Group();
  mirrorFace.add(mFrame, mGlass, reflection);
  mirrorFace.position.set(0, 1.25, 0);
  mirrorFace.rotation.x = -0.08;
  mirror.add(mirrorFace);
  mirror.add(box(0.05, 0.6, 0.05, darkWood(), -0.35, 0.3, 0.1), box(0.05, 0.6, 0.05, darkWood(), 0.35, 0.3, 0.1));
  mirror.add(box(0.9, 0.04, 0.3, darkWood(), 0, 0.02, 0.1));
  mirror.add(hitBox(1.0, 2.0, 0.3, 0, 1.0, 0.05));
  mirror.position.set(-2.1, 0, 0.3);
  south.add(mirror);

  const apron = hotspot(new THREE.Group(), "apron");
  const apronTex = canvasTexture(128, 200, (g) => {
    g.fillStyle = "#cfc4ae";
    g.fillRect(0, 0, 128, 200);
    ["#d0443c", "#3b6fd1", "#e9c845", "#3f9e5a", "#e8893a"].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(20 + ((i * 47) % 90), 40 + i * 30, 8 + (i % 3) * 3, 0, Math.PI * 2);
      g.fill();
    });
    g.strokeStyle = "#8a7a5a";
    g.lineWidth = 3;
    g.strokeRect(30, 120, 68, 40);
  });
  const apronMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.8), mat("#ffffff", { map: apronTex, side: THREE.DoubleSide }));
  apronMesh.position.set(0, -0.4, 0.03);
  apron.add(apronMesh, box(0.06, 0.06, 0.06, brass(), 0, 0.02, 0.02));
  apron.position.set(2.1, 1.75, 0);
  south.add(apron);

  /* ── 상태 반영 ── */
  let lampOn = false;
  let uvOn = false;
  return {
    scene,
    light: { fill: 0, env: 0.15, exposure: 1.1 }, // 이미 밝은 방
    walk: { half: HALF, solids: [easel, table, stool, bust, covered, cabinet, lampStand, mirror, canvasStack] },
    closeups: {
      easel: { scene: "north", eye: v(-0.5, 1.5, -1.0), look: v(-0.5, 1.4, -2.4), hotspots: ["easel"] },
      table: { scene: "north", eye: v(1.75, 1.7, -1.85), look: v(1.75, 0.9, -3.05), hotspots: ["paintBox", "brushJar", "palette"] },
      gallery: { scene: "east", eye: v(1.75, 1.65, 0.0), look: v(3.5, 1.6, 0.0), hotspots: ["frame", "switchPanel"] },
      cabinet: { scene: "west", eye: v(-1.7, 1.35, -0.6), look: v(-3.3, 1.05, -0.6), hotspots: ["paintCabinet", "cabinetNote"] },
      mirror: { scene: "south", eye: v(2.1, 1.45, 1.8), look: v(2.1, 1.3, 3.2), hotspots: ["mirror"] },
      latch: { scene: "south", eye: v(-0.4, 1.4, 2.1), look: v(-0.4, 1.15, 3.5), hotspots: ["latch", "selfPortrait"] },
    },
    sync(s, animate) {
      const f = s.flags;
      // 북쪽
      knife.visible = !f.knifeTaken;
      uvOn = !!f.uvRevealed;
      portraitNormal.visible = !uvOn;
      portraitUV.visible = uvOn;
      uvGlow.intensity = uvOn ? 1.2 : 0;
      animate(boxLid, { rotation: e(f.boxOpen ? -1.9 : 0, 0, 0) });
      dial.visible = !f.boxOpen;
      boxTubes.visible = !!f.boxOpen && !f.tubesTaken;
      boxNote.visible = !!f.boxOpen;

      // 동쪽
      const lit = !!f.lightsOn;
      frameLights.forEach(({ light, lamp, night }) => {
        const on = lit && night;
        light.intensity = on ? 1.6 : 0;
        const m = lamp.material as THREE.MeshStandardMaterial;
        m.emissive.set(on ? "#ffe680" : "#000000");
        m.emissiveIntensity = on ? 1 : 0;
        lamp.userData.baseEmissive = m.emissive.getHex();
      });
      toggles.forEach((t) => animate(t, { rotation: e(lit && t.userData.on ? -0.6 : 0.6, 0, 0) }));
      animate(hatch, { rotation: e(lit ? 1.4 : 0, 0, 0) });
      film.visible = lit && !f.filmTaken;

      // 서쪽
      cloth.visible = !f.clothOff;
      clothPile.visible = !!f.clothOff;
      animate(cabDoor, { rotation: e(0, f.cabinetOpen ? -1.9 : 0, 0) });
      cabNote.visible = !!f.cabinetOpen;
      cabHit.visible = !f.cabinetOpen;
      lampOn = !!f.lampOn;
      lampLight.intensity = lampOn ? 6 : 0;
      (bulb.material as THREE.MeshBasicMaterial).color.set(lampOn ? "#fff6c8" : "#8a8270");

      // 남쪽
      animate(portraitHinge, { rotation: e(0, f.portraitOpen ? -1.5 : 0, 0) });
      latch.visible = !f.portraitOpen;
      door.visible = !!f.portraitOpen;
      beyondLight.intensity = f.portraitOpen ? 3 : 0;
      reflection.visible = uvOn;
    },
    tick(t) {
      dust.rotation.y = Math.sin(t * 0.05) * 0.3;
      dust.position.y = Math.sin(t * 0.3) * 0.05;
      if (uvOn) uvGlow.intensity = 1.1 + Math.sin(t * 2) * 0.2;
      if (lampOn) lampLight.intensity = 6 + Math.sin(t * 17) * 0.05;
    },
  };
}
