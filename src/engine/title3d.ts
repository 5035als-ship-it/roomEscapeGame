import * as THREE from "three";

/**
 * 타이틀 화면 뒤의 3D 풍경.
 * 비 오는 밤, 언덕 위 H의 저택. 창문 불빛이 깜빡이고, 이따금 번개가 치고,
 * 시계탑 주위로 박쥐가 난다. 마우스(터치)를 움직이면 시점이 살짝 따라온다.
 */

export interface Title3D {
  /** 타이틀이 보일 때만 그린다 */
  setActive(on: boolean): void;
  dispose(): void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function glowTexture(inner: string, outer = "rgba(0,0,0,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 40; i++) {
    const x = rand(80, 432);
    const y = rand(90, 170);
    const r = rand(30, 80);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(70,80,104,0.35)");
    grad.addColorStop(1, "rgba(70,80,104,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function batTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#05060a";
  g.beginPath();
  g.moveTo(64, 26);
  g.quadraticCurveTo(40, 6, 4, 18);
  g.quadraticCurveTo(22, 26, 16, 40);
  g.quadraticCurveTo(30, 30, 40, 42);
  g.quadraticCurveTo(50, 32, 64, 44);
  g.quadraticCurveTo(78, 32, 88, 42);
  g.quadraticCurveTo(98, 30, 112, 40);
  g.quadraticCurveTo(106, 26, 124, 18);
  g.quadraticCurveTo(88, 6, 64, 26);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 박공지붕 (x 방향으로 긴 삼각 기둥) */
function gableRoof(w: number, d: number, h: number, material: THREE.Material) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(0, h);
  s.lineTo(d / 2, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, material);
}

export function mountTitle3D(container: HTMLElement): Title3D {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: !coarse, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = "title-canvas";
  container.prepend(canvas);

  const scene = new THREE.Scene();
  const SKY = new THREE.Color("#0e1320");
  scene.background = SKY;
  scene.fog = new THREE.FogExp2("#111827", 0.022);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);

  /* ── 빛 ── */
  const hemi = new THREE.HemisphereLight("#5a6f99", "#0a0c10", 0.55);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight("#b9c8ff", 0.9);
  moonLight.position.set(30, 30, -20);
  scene.add(moonLight);
  const rim = new THREE.DirectionalLight("#6f86c4", 0.5);
  rim.position.set(-20, 10, 20);
  scene.add(rim);

  /* ── 하늘: 달·구름·먼 언덕 ── */
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 16), new THREE.MeshBasicMaterial({ color: "#f3e9c6", fog: false }));
  moon.position.set(26, 26, -70);
  scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(243,233,198,0.55)"), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(26, 26, 1);
  halo.position.copy(moon.position).add(new THREE.Vector3(0, 0, 1));
  scene.add(halo);

  const cloudTex = cloudTexture();
  const clouds: THREE.Sprite[] = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: rand(0.5, 0.95), depthWrite: false, fog: false }));
    s.scale.set(rand(40, 70), rand(14, 22), 1);
    s.position.set(rand(-70, 70), rand(18, 34), rand(-80, -55));
    s.userData.speed = rand(0.4, 1.1);
    scene.add(s);
    clouds.push(s);
  }

  const hillMat = new THREE.MeshStandardMaterial({ color: "#121a26", roughness: 1 });
  for (const [x, z, r, h] of [[-50, -70, 40, 12], [10, -90, 55, 16], [60, -75, 38, 11]] as const) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    hill.scale.y = h / r;
    hill.position.set(x, -1, z);
    scene.add(hill);
  }

  /* ── 땅: 저택이 앉은 언덕 ── */
  const groundGeo = new THREE.PlaneGeometry(220, 220, 80, 80);
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const d = Math.hypot(x, y + 2);
    // 저택 자리는 평평한 둔덕, 바깥은 완만하게 내려가는 언덕
    const mound = 1.6 * Math.exp(-(d * d) / 260);
    pos.setZ(i, mound - 0.04 * Math.max(0, d - 20) + Math.sin(x * 0.3) * Math.cos(y * 0.25) * 0.25);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: "#16201a", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const BASE = 1.6; // 둔덕 꼭대기 높이

  /* ── 저택 ── */
  const mansion = new THREE.Group();
  mansion.position.y = BASE;
  scene.add(mansion);
  const wallMat = new THREE.MeshStandardMaterial({ color: "#2a2b33", roughness: 0.95 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#3a3640", roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: "#191b24", roughness: 0.7, metalness: 0.2 });
  const litMat = new THREE.MeshBasicMaterial({ color: "#ffcb6b" });
  const dimMat = new THREE.MeshBasicMaterial({ color: "#6a5a3a" });
  const darkMat = new THREE.MeshBasicMaterial({ color: "#0d1018" });
  const glowTex = glowTexture("rgba(255,190,90,0.75)");
  const flickers: { mesh: THREE.Mesh; glow: THREE.Sprite; phase: number; speed: number }[] = [];

  const block = (w: number, h: number, d: number, x: number, z: number, y = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, y + h / 2, z);
    mansion.add(m);
    // 처마 띠
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3), trimMat);
    band.position.set(x, y + h, z);
    mansion.add(band);
    return m;
  };

  /** 정면(z+) 창문들 */
  const windows = (x0: number, z: number, y0: number, cols: number, rows: number, gapX: number, gapY: number, w = 0.7, h = 1.1) => {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = x0 + c * gapX;
        const y = y0 + r * gapY;
        const roll = Math.random();
        const mat = roll < 0.45 ? litMat : roll < 0.65 ? dimMat : darkMat;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08), trimMat);
        frame.position.set(x, y, z + 0.02);
        mansion.add(frame);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        pane.position.set(x, y, z + 0.07);
        mansion.add(pane);
        // 창살
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.04), trimMat);
        bar.position.set(x, y, z + 0.09);
        mansion.add(bar);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.04), trimMat);
        bar2.position.set(x, y + 0.1, z + 0.09);
        mansion.add(bar2);
        if (mat !== darkMat) {
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: mat === litMat ? 0.55 : 0.25 }));
          glow.scale.set(w * 3.2, h * 2.6, 1);
          glow.position.set(x, y, z + 0.3);
          mansion.add(glow);
          if (Math.random() < 0.35) flickers.push({ mesh: pane, glow, phase: rand(0, 10), speed: rand(0.6, 1.8) });
        }
      }
  };

  // 본관
  block(11, 5.4, 5.5, 0, 0);
  const mainRoof = gableRoof(11.4, 6.2, 2.8, roofMat);
  mainRoof.position.set(0, 5.5, 0);
  mansion.add(mainRoof);
  windows(-4.2, 2.75, 1.5, 3, 2, 1.25, 2.4);
  windows(1.7, 2.75, 1.5, 3, 2, 1.25, 2.4);
  // 날개 두 채
  for (const side of [-1, 1]) {
    const x = side * 8.3;
    block(5.6, 4.4, 4.6, x, -0.4);
    const roof = gableRoof(6, 5.2, 2.2, roofMat);
    roof.position.set(x, 4.5, -0.4);
    mansion.add(roof);
    windows(x - 1.4, 1.9, 1.3, 3, 2, 1.4, 2.1, 0.6, 1);
    // 굴뚝
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), trimMat);
    ch.position.set(x + side * 1.6, 6, -1);
    mansion.add(ch);
  }
  // 가운데 시계탑
  block(2.8, 9.4, 2.8, 0, 2.4);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4, 4), roofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 9.6 + 2, 2.4);
  mansion.add(spire);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshStandardMaterial({ color: "#c9a04a", metalness: 0.9, roughness: 0.3 }));
  finial.position.set(0, 13.7, 2.4);
  mansion.add(finial);
  // 시계 숫자판
  const clockTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f6e3b0";
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#3b2a1a";
    g.lineWidth = 10;
    g.stroke();
    g.fillStyle = "#3b2a1a";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 96 - 5, 128 - Math.cos(a) * 96 - 5, 10, 10);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshBasicMaterial({ map: clockTex }));
  clock.position.set(0, 7.9, 3.82);
  mansion.add(clock);
  const clockGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,214,140,0.6)"), blending: THREE.AdditiveBlending, depthWrite: false }));
  clockGlow.scale.set(4.5, 4.5, 1);
  clockGlow.position.set(0, 7.9, 4.1);
  mansion.add(clockGlow);
  const handMat = new THREE.MeshBasicMaterial({ color: "#20150c" });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.02), handMat);
  hourHand.geometry.translate(0, 0.25, 0);
  hourHand.position.set(0, 7.9, 3.85);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.02), handMat);
  minHand.geometry.translate(0, 0.37, 0);
  minHand.position.set(0, 7.9, 3.86);
  mansion.add(hourHand, minHand);
  windows(0, 3.82, 5.4, 1, 1, 0, 0, 0.6, 1.1);
  // 현관: 아치 문과 계단, 등불
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-0.75, 0);
  doorShape.lineTo(-0.75, 1.6);
  doorShape.absarc(0, 1.6, 0.75, Math.PI, 0, true);
  doorShape.lineTo(0.75, 0);
  doorShape.closePath();
  const door = new THREE.Mesh(new THREE.ShapeGeometry(doorShape), new THREE.MeshBasicMaterial({ color: "#ffb757" }));
  door.position.set(0, 0.5, 3.83);
  mansion.add(door);
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8, transparent: true }));
  doorGlow.scale.set(5, 5, 1);
  doorGlow.position.set(0, 1.6, 4.2);
  mansion.add(doorGlow);
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3 - i * 0.4, 0.18, 0.6), trimMat);
    step.position.set(0, 0.09 + i * 0.18, 4.6 - i * 0.4);
    mansion.add(step);
  }
  const doorLight = new THREE.PointLight("#ffb257", 18, 14, 1.6);
  doorLight.position.set(0, 2, 5.5);
  mansion.add(doorLight);
  const lanterns: THREE.PointLight[] = [];
  for (const x of [-2.6, 2.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), trimMat);
    post.position.set(x, 1.1, 6.5);
    mansion.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffd27a" }));
    lamp.position.set(x, 2.3, 6.5);
    mansion.add(lamp);
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.scale.set(2.2, 2.2, 1);
    g.position.copy(lamp.position);
    mansion.add(g);
    const l = new THREE.PointLight("#ffbf66", 6, 8, 1.8);
    l.position.copy(lamp.position);
    mansion.add(l);
    lanterns.push(l);
  }
  // 현관까지 이어진 길
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 18), new THREE.MeshStandardMaterial({ color: "#2b2a28", roughness: 1 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, BASE + 0.03, 13);
  scene.add(path);
  // 철 울타리
  const fenceMat = new THREE.MeshStandardMaterial({ color: "#0b0c10", metalness: 0.6, roughness: 0.5 });
  for (let x = -15; x <= 15; x += 0.7) {
    if (Math.abs(x) < 1.6) continue;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.4, 5), fenceMat);
    bar.position.set(x, BASE + 0.4, 9);
    scene.add(bar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), fenceMat);
    tip.position.set(x, BASE + 1.2, 9);
    scene.add(tip);
  }
  for (const y of [0.1, 0.95]) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.06, 0.06), fenceMat);
      rail.position.set(side * 8.3, BASE - 0.1 + y, 9);
      scene.add(rail);
    }
  }

  /* ── 앙상한 나무 (앞쪽 양옆에서 화면을 감싼다) ── */
  const barkMat = new THREE.MeshStandardMaterial({ color: "#07080b", roughness: 1 });
  function branch(parent: THREE.Object3D, len: number, rad: number, depth: number) {
    const geo = new THREE.CylinderGeometry(rad * 0.65, rad, len, 6);
    geo.translate(0, len / 2, 0);
    const m = new THREE.Mesh(geo, barkMat);
    parent.add(m);
    if (depth <= 0) return m;
    const n = depth > 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const child = new THREE.Group();
      child.position.y = len * rand(0.55, 0.95);
      child.rotation.set(rand(-0.9, 0.9), rand(0, Math.PI * 2), rand(-0.9, 0.9));
      m.add(child);
      branch(child, len * rand(0.5, 0.75), rad * 0.6, depth - 1);
    }
    return m;
  }
  for (const [x, z, s, tilt] of [[-13, 12, 1.3, 0.15], [14, 10, 1.15, -0.12], [-22, 2, 1.6, 0.05], [21, -2, 1.4, -0.08]] as const) {
    const tree = new THREE.Group();
    tree.position.set(x, 0.2, z);
    tree.rotation.z = tilt;
    tree.scale.setScalar(s);
    branch(tree, 4.5, 0.38, 4);
    scene.add(tree);
  }

  /* ── 박쥐 ── */
  const batMat = new THREE.SpriteMaterial({ map: batTexture(), transparent: true, depthWrite: false });
  const bats = Array.from({ length: 5 }, () => {
    const b = new THREE.Sprite(batMat);
    b.userData = { r: rand(3, 6), h: rand(11, 15), speed: rand(0.35, 0.7) * (Math.random() < 0.5 ? -1 : 1), phase: rand(0, Math.PI * 2), size: rand(0.6, 0.9) };
    scene.add(b);
    return b;
  });

  /* ── 비 ── */
  const DROPS = coarse ? 900 : 1800;
  const rainPos = new Float32Array(DROPS * 6);
  const rainBox = { x: 34, y: 26, z0: -14, z1: 22 };
  const resetDrop = (i: number, top = false) => {
    const x = rand(-rainBox.x, rainBox.x);
    const y = top ? rainBox.y + rand(0, 4) : rand(0, rainBox.y);
    const z = rand(rainBox.z0, rainBox.z1);
    rainPos.set([x, y, z, x + 0.06, y - 0.7, z], i * 6);
  };
  for (let i = 0; i < DROPS; i++) resetDrop(i);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: "#9fb3d1", transparent: true, opacity: 0.35, fog: false }));
  scene.add(rain);

  /* ── 번개 ── */
  const boltMat = new THREE.LineBasicMaterial({ color: "#e8eeff", transparent: true, opacity: 0, fog: false });
  const bolt = new THREE.Line(new THREE.BufferGeometry(), boltMat);
  scene.add(bolt);
  let nextFlash = performance.now() + rand(3000, 6000);
  let flashT = -1;
  const flashEl = document.createElement("div");
  flashEl.className = "title-flash";
  container.prepend(flashEl);
  function makeBolt() {
    const pts: THREE.Vector3[] = [];
    let x = rand(-40, 40);
    let y = 40;
    const z = rand(-60, -40);
    while (y > 0) {
      pts.push(new THREE.Vector3(x, y, z));
      x += rand(-3, 3);
      y -= rand(2, 5);
    }
    pts.push(new THREE.Vector3(x, -1, z));
    bolt.geometry.dispose();
    bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  }

  /* ── 시점: 천천히 흔들리고, 마우스를 따라 살짝 움직인다 ── */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e: PointerEvent) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    container.style.setProperty("--tilt-x", pointer.tx.toFixed(3));
    container.style.setProperty("--tilt-y", pointer.ty.toFixed(3));
  };
  window.addEventListener("pointermove", onMove);

  let dist = 30;
  let portrait = false;
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 저택(폭 ~24)이 화면 가로에 들어오도록 거리를 맞춘다
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    // 세로로 긴 휴대폰에선 양옆 날개가 조금 잘려도 가까이 본다 (멀면 안개에 묻힌다)
    dist = THREE.MathUtils.clamp(15 / Math.tan(hfov / 2), 26, 33);
    (scene.fog as THREE.FogExp2).density = 0.022 * (26 / dist);
    portrait = camera.aspect < 0.9;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let active = false;
  let frame = 0;
  let last = performance.now();
  const start = last;
  const look = new THREE.Vector3();

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - start) / 1000;

    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
    // 비스듬히(3/4 각도) 바라보며 천천히 좌우로 흔들린다
    const sway = Math.sin(t * 0.07) * 0.12;
    const ang = 0.38 + sway + pointer.x * 0.15;
    camera.position.set(Math.sin(ang) * dist, 4.2 - pointer.y * 1.2 + Math.sin(t * 0.13) * 0.2, Math.cos(ang) * dist);
    // 제목이 위쪽을 차지하니 저택은 화면 아래쪽에 오도록 위를 바라본다
    look.set(0, 9.5 + dist * 0.06 + (portrait ? 1.2 : 0), 0);
    camera.lookAt(look);

    // 창문 깜빡임
    for (const f of flickers) {
      const v = 0.75 + 0.25 * Math.sin(t * f.speed + f.phase) * Math.sin(t * f.speed * 2.3 + f.phase);
      (f.glow.material as THREE.SpriteMaterial).opacity = 0.55 * v;
    }
    for (const [i, l] of lanterns.entries()) l.intensity = 6 + Math.sin(t * 7 + i * 2) * 0.8 + Math.sin(t * 13 + i) * 0.5;

    // 시계 바늘 (지금 시간)
    const d = new Date();
    minHand.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2;
    hourHand.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;

    // 구름·박쥐
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 90) c.position.x = -90;
    }
    for (const b of bats) {
      const u = b.userData;
      const a = t * u.speed + u.phase;
      b.position.set(Math.cos(a) * u.r, BASE + u.h + Math.sin(t * 1.7 + u.phase) * 0.6, 2.4 + Math.sin(a) * u.r);
      const flap = 0.55 + 0.45 * Math.abs(Math.sin(t * 14 + u.phase));
      b.scale.set(u.size * flap, u.size * 0.5, 1);
    }

    // 비
    const fall = 26 * dt;
    for (let i = 0; i < DROPS; i++) {
      const o = i * 6;
      rainPos[o + 1] -= fall;
      rainPos[o + 4] -= fall;
      rainPos[o] -= fall * 0.08;
      rainPos[o + 3] -= fall * 0.08;
      if (rainPos[o + 4] < 0) resetDrop(i, true);
    }
    rainGeo.attributes.position.needsUpdate = true;

    // 번개: 번쩍, 잠깐 어둡다 한 번 더 번쩍
    if (now > nextFlash && flashT < 0) {
      flashT = 0;
      makeBolt();
      nextFlash = now + rand(7000, 15000);
    }
    let flash = 0;
    if (flashT >= 0) {
      flashT += dt;
      flash = flashT < 0.08 ? 1 : flashT < 0.16 ? 0.15 : flashT < 0.26 ? 0.8 : Math.max(0, 0.8 - (flashT - 0.26) * 3);
      if (flashT > 0.6) flashT = -1;
    }
    if (document.body.classList.contains("reduce-motion")) flash *= 0.25;
    hemi.intensity = 0.55 + flash * 3;
    boltMat.opacity = flash;
    scene.background = SKY.clone().lerp(new THREE.Color("#5b6a8c"), flash * 0.6);
    flashEl.style.opacity = String(flash * 0.25);

    renderer.render(scene, camera);
  }

  function setActive(on: boolean) {
    if (on === active) return;
    active = on;
    cancelAnimationFrame(frame);
    if (on) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }
  const onVis = () => setActive(!document.hidden && !container.classList.contains("hidden"));
  document.addEventListener("visibilitychange", onVis);

  return {
    setActive,
    dispose() {
      setActive(false);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((x) => x.dispose());
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      flashEl.remove();
    },
  };
}
