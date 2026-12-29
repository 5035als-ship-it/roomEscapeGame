import * as THREE from "three";
import { captureRoom, CLEAR_LAYER, createShade, sortLayers, type ShadeCell } from "./atmosphere";
import { applySurface, bevelBox, openWorkshop, worldUv, type SurfaceName } from "./surfaces";
import { firstHit } from "./picking";
import { tameRect } from "./rects";
import type { GameState, PickResult, View3D } from "./types";

/**
 * 고정 시점 3D 방의 공통 틀.
 * - 카메라는 방 가운데에 서서 동서남북 벽을 바라본다 (◀ ▶ 로 회전)
 * - 핫스팟은 물체의 userData.hotspot 으로 표시하고, 클릭은 레이캐스트로 찾는다
 * - 서랍·문처럼 움직이는 물체는 animate() 로 목표 위치를 주면 부드럽게 따라간다
 * - 클로즈업: 핫스팟을 누르면 카메라가 정해진 지점으로 다가간다 (Room3D.closeups)
 * - 자유 시점: FPS 처럼 걸어 다니며 화면 가운데 조준점으로 조사한다 (setMode("free"))
 */

/** 장면 id → 카메라가 바라보는 방향(라디안) */
const YAW: Record<string, number> = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 };

export interface Target {
  position?: THREE.Vector3;
  rotation?: THREE.Euler;
  scale?: number;
}

export interface Room3D {
  scene: THREE.Scene;
  /**
   * 방 전체에 깔리는 채움빛. 방마다 켜 둔 등불만으로는 휴대폰에서 물건이 안 보여서 엔진이 더해 준다.
   * fill = 고르게 비추는 빛, env = 금속·유리에 비치는 방의 모습(과 되비친 빛), exposure = 사진기 밝기
   */
  light?: { fill?: number; env?: number; exposure?: number };
  /** 물건이 바닥·벽에 닿는 곳의 그늘을 구울 칸 (atmosphere.ts). 없으면 그늘을 만들지 않는다 */
  shade?: ShadeCell[];
  /** 상태가 바뀔 때마다 호출. 보이기/숨기기는 바로, 움직임은 animate() 로 */
  sync(state: GameState, animate: (obj: THREE.Object3D, target: Target) => void): void;
  /** 매 프레임 (깜빡이는 불빛 등) */
  tick?(t: number): void;
  /** 클로즈업 지점. 처음 누르면 다가가고, 다가간 뒤에 누르면 그때 조사한다 */
  closeups?: Record<string, Closeup>;
  /**
   * 방이 여러 칸인 스테이지(예: 방 두 개가 이어진 곳)는 장면마다 카메라 자리와 방향을 따로 준다.
   * 없으면 방 가운데에서 장면 이름(north 등)의 방향을 본다.
   */
  views?: Record<string, { x: number; z: number; yaw: number }>;
  /** 자유 시점에서 걸어 다닐 수 있는 범위와 부딪히는 가구 */
  walk?: {
    /** 직사각형 바닥 여러 개 (방 여러 칸 + 통로). 주면 half 대신 이것으로 본다 */
    areas?: { minX: number; maxX: number; minZ: number; maxZ: number }[];
    /** 방 중심에서 벽까지 거리 */
    half: number;
    /** 둥근 방이면 true (기본은 정사각형) */
    round?: boolean;
    /** 통과할 수 없는 물체들. 바닥 위 차지하는 영역(x·z)만 본다 */
    solids: THREE.Object3D[];
  };
}

export type ViewMode3D = "fixed" | "free";

/** 자유 시점 설정값 */
const FREE = {
  eye: 1.6, // 눈높이
  radius: 0.3, // 몸 반지름 (벽·가구에 이만큼 못 다가간다)
  reach: 2.4, // 이 거리 안의 물건만 조사할 수 있다
  walk: 1.9, // m/s
  run: 3.2,
  mouse: 0.0022, // 마우스 잠금 상태 감도
  drag: 0.005, // 드래그 감도
};

export interface Closeup {
  /** 이 장면(벽)을 보고 있을 때만 */
  scene: string;
  /** 카메라 위치와 바라볼 점 (월드 좌표) */
  eye: THREE.Vector3;
  look: THREE.Vector3;
  /** 이 클로즈업으로 다가가게 하는 핫스팟들 */
  hotspots: string[];
}

/** 물체를 핫스팟으로 만든다. data 는 SVG 의 data-* 와 같다 */
export function hotspot<T extends THREE.Object3D>(obj: T, id: string, data: Record<string, string> = {}): T {
  obj.userData.hotspot = id;
  obj.userData.data = data;
  return obj;
}

/** 마우스를 올린 물건에 더하는 빛 */
const GLOW = new THREE.Color(0x2a2010);

export async function createView3D(build: () => Room3D, opts: { eyeHeight?: number } = {}): Promise<View3D> {
  // 휴대폰은 화면이 작고 픽셀이 촘촘해서 1.5배면 충분하다 (배터리·발열을 크게 줄인다)
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(window.devicePixelRatio, touch ? 1.5 : 2);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  // 그림자는 물건이 움직일 때만 새로 그린다 (점 조명 그림자는 한 번에 여섯 번을 더 그려야 해서 무겁다)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";

  const camera = new THREE.PerspectiveCamera(62, 8 / 5, 0.05, 50);
  camera.rotation.order = "YXZ";
  camera.position.set(0, opts.eyeHeight ?? 1.5, 0);
  camera.rotation.x = -0.06;
  camera.layers.enable(CLEAR_LAYER);

  renderer.debug.checkShaderErrors = import.meta.env.DEV; // 확인하느라 그래픽 칩을 기다리지 않게
  const workshop = openWorkshop(renderer); // 이제부터 만드는 재질 그림은 이 화면 것
  const room = build();
  await workshop.finish(() => shadersReady(renderer));
  // 방 파일이 직접 만든 원기둥·공·판에도 무늬가 실제 크기로 들어가게 좌표를 맞춘다
  room.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.userData.worldUv) worldUv(m.geometry);
  });
  sortLayers(room.scene);
  const fill = room.light?.fill ?? 1.8;
  if (fill > 0) room.scene.add(new THREE.HemisphereLight("#fff1dc", "#b8a48c", fill));
  const shade = createShade(renderer, room.scene, room.shade ?? []);
  let envMap: THREE.WebGLRenderTarget | null = null;
  let captureEnv: (() => void) | null = null;
  room.scene.environmentIntensity = room.light?.env ?? 1;
  renderer.toneMappingExposure = room.light?.exposure ?? 1.35;
  const raycaster = new THREE.Raycaster();
  // 선·점의 기본 판정 폭은 1m 라서, 인형 줄 같은 가는 선이 옆 물건의 클릭을 가로챈다
  raycaster.params.Line = { threshold: 0.01 };
  raycaster.params.Points = { threshold: 0.01 };
  raycaster.layers.enable(CLEAR_LAYER);

  const eyeHeight = opts.eyeHeight ?? 1.5;
  const BASE_PITCH = -0.06;
  let yaw = 0;
  let pitch = BASE_PITCH;
  // 카메라가 따라갈 목표
  let targetYaw = 0;
  let targetPitch = BASE_PITCH;
  const targetPos = new THREE.Vector3(0, eyeHeight, 0);
  let currentScene: string | null = null;
  let focused: string | null = null;
  let facingId = "";

  /** 지금 보는 방향에서 가까운 쪽으로 돌도록 각도를 맞춘다 */
  const nearAngle = (want: number, from: number) => from + Math.atan2(Math.sin(want - from), Math.cos(want - from));

  function aim(eye: THREE.Vector3, look: THREE.Vector3) {
    const d = look.clone().sub(eye);
    targetPos.copy(eye);
    targetYaw = nearAngle(Math.atan2(-d.x, -d.z), yaw);
    targetPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }

  function aimDefault(scene: string) {
    const v = room.views?.[scene];
    targetPos.set(v?.x ?? 0, eyeHeight, v?.z ?? 0);
    targetYaw = nearAngle(v?.yaw ?? YAW[scene] ?? 0, yaw);
    targetPitch = BASE_PITCH;
  }

  function snapCamera() {
    yaw = targetYaw;
    pitch = targetPitch;
    camera.position.copy(targetPos);
    camera.rotation.set(pitch, yaw, 0);
  }

  function closeupFor(hotspotId: string): string | null {
    for (const [name, c] of Object.entries(room.closeups ?? {})) {
      if (c.scene === currentScene && c.hotspots.includes(hotspotId)) return name;
    }
    return null;
  }
  const tweens = new Map<THREE.Object3D, Target>();
  let hovered: THREE.Object3D | null = null;
  let frame = 0;
  let container: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let lastTime = performance.now();
  let lastDraw = 0;
  let drawCount = 0;
  const lastCam = new THREE.Matrix4();
  let shadeDue = false; // 물건이 옮겨져서 그늘을 다시 구워야 한다
  let paused = false;
  let slowFrames = 0;
  let onLost: (() => void) | null = null;

  function apply(obj: THREE.Object3D, t: Target) {
    if (t.position) obj.position.copy(t.position);
    if (t.rotation) obj.rotation.copy(t.rotation);
    if (t.scale !== undefined) obj.scale.setScalar(t.scale);
  }

  function resize() {
    if (!container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 세로로 긴 화면(휴대폰)에서도 좌우가 너무 잘리지 않게, 8:5 화면과 같은 가로 시야를 유지한다 (최대 80°)
    const baseH = Math.tan(THREE.MathUtils.degToRad(31)) * 1.6;
    camera.fov = camera.aspect >= 1.6 ? 62 : Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(baseH / camera.aspect)));
    camera.updateProjectionMatrix();
  }

  let disposed = false;
  function loop(now: number) {
    if (disposed || paused) return;
    frame = requestAnimationFrame(loop);
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    const k = 1 - Math.exp(-dt * 9); // 프레임 속도와 상관없이 일정하게 따라가기

    if (mode === "free") {
      freeStep(dt);
    } else {
      const kc = 1 - Math.exp(-dt * 6); // 카메라는 조금 더 느긋하게
      yaw += (targetYaw - yaw) * kc;
      pitch += (targetPitch - pitch) * kc;
      camera.position.lerp(targetPos, kc);
      camera.rotation.set(pitch, yaw, 0);
    }
    for (const [obj, t] of tweens) {
      let done = true;
      if (t.position) {
        obj.position.lerp(t.position, k);
        if (obj.position.distanceTo(t.position) > 0.0005) done = false;
      }
      if (t.rotation) {
        obj.rotation.x += (t.rotation.x - obj.rotation.x) * k;
        obj.rotation.y += (t.rotation.y - obj.rotation.y) * k;
        obj.rotation.z += (t.rotation.z - obj.rotation.z) * k;
        if (Math.abs(t.rotation.y - obj.rotation.y) + Math.abs(t.rotation.x - obj.rotation.x) + Math.abs(t.rotation.z - obj.rotation.z) > 0.001) done = false;
      }
      if (t.scale !== undefined) {
        const s = obj.scale.x + (t.scale - obj.scale.x) * k;
        obj.scale.setScalar(s);
        if (Math.abs(t.scale - s) > 0.0005) done = false;
      }
      if (done) {
        apply(obj, t);
        tweens.delete(obj);
      }
    }
    // 가만히 보고 있을 때는 초당 30번만 그린다. 촛불 깜빡임 정도는 그걸로 충분하다
    camera.updateMatrixWorld();
    const camMoved = !lastCam.equals(camera.matrixWorld);
    const busy = camMoved || tweens.size > 0;
    if (!busy && now - lastDraw < 31) return;
    lastCam.copy(camera.matrixWorld);
    if (busy) watchSpeed(now - lastDraw);
    lastDraw = now;
    // 물건이 다 옮겨진 뒤 바닥·벽 그늘을 한 면씩 다시 굽는다
    if (shadeDue && tweens.size === 0) {
      shade.refresh();
      shadeDue = false;
    }
    shade.step();
    room.tick?.(now / 1000);
    // 물건이 옮겨지는 중이면 매번, 아니면 (톱니·종처럼 조금씩 움직이는 것만 있으니) 세 번에 한 번 그림자를 새로 그린다
    if (tweens.size > 0 || ++drawCount % 3 === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(room.scene, camera);
  }

  /** 움직이는 동안 화면이 계속 버벅이면 해상도를 조금씩 낮춘다 (느린 휴대폰·오래된 노트북) */
  function watchSpeed(ms: number) {
    if (ms > 400) return; // 막 움직이기 시작했거나 다른 창에 갔다 온 것
    slowFrames = ms > 36 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames < 24 || ratio <= 1) return;
    slowFrames = 0;
    ratio = Math.max(1, ratio * 0.8);
    renderer.setPixelRatio(ratio);
    resize();
  }

  /** 클릭 위치에서 가장 가까운 물체를 찾고, 부모를 따라 올라가 핫스팟을 찾는다 */
  function hitHotspot(x: number, y: number): THREE.Object3D | null {
    return hitNear(x, y)?.obj ?? null;
  }

  /**
   * 손가락·마우스가 물건을 살짝 빗나가도 잡히게, 바로 그 자리에 없으면 둘레를 조금씩 넓혀 가며 찾는다.
   * 가는 다리·얇은 종이·막대처럼 화면에서 가늘게 보이는 물건을 누르기 쉽게 하려는 것.
   */
  function hitNear(x: number, y: number): { obj: THREE.Object3D; distance: number } | null {
    const direct = hitAt(toNdc(x, y));
    if (direct) return direct;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(1, Math.min(rect.width, rect.height) / 500);
    for (const r of [10, 20, 30]) {
      const rr = r * scale;
      const found = new Map<THREE.Object3D, { obj: THREE.Object3D; distance: number }>();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const h = hitAt(toNdc(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
        if (h && !found.has(h.obj)) found.set(h.obj, h);
      }
      // 둘레에서 한 가지 물건만 걸리면 그것. 여러 개면 헷갈리니 더 넓히지 않고 가장 가까운 것
      if (found.size) return [...found.values()].sort((p, q) => p.distance - q.distance)[0];
    }
    return null;
  }

  function toNdc(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  }

  function hitAt(ndc: THREE.Vector2): { obj: THREE.Object3D; distance: number } | null {
    // 아직 한 번도 그려지지 않았거나 탭이 백그라운드라 프레임이 멈춰 있어도 맞게 판정하도록
    camera.updateMatrixWorld();
    room.scene.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    const first = firstHit(room.scene, raycaster);
    let obj: THREE.Object3D | null = first?.object ?? null;
    while (obj && !obj.userData.hotspot) obj = obj.parent;
    return obj && first ? { obj, distance: first.distance } : null;
  }

  function isShown(obj: THREE.Object3D) {
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  /** 밝혀 둔 재질과 원래 빛. 한 물건의 여러 조각이 재질을 같이 쓰기도 해서 재질마다 한 번만 적는다 */
  const lit = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  function lightUp(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || !("emissive" in m) || lit.has(m)) return;
      lit.set(m, m.emissive.clone());
      m.emissive.add(GLOW);
    });
  }
  function lightDown() {
    for (const [m, c] of lit) m.emissive.copy(c);
    lit.clear();
  }

  /* ───────────── 자유 시점 ───────────── */

  let mode: ViewMode3D = "fixed";
  let canControl = () => true;
  const keys = new Set<string>();
  let touchMove = 0; // 터치 화면의 ▲▼ 버튼 (앞뒤)
  let touchStrafe = 0; // ◀▶ 버튼 (옆걸음)
  const pos = new THREE.Vector3(0, 0, 0);
  let solids: THREE.Box3[] = [];
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  let lockSupported = !coarse && "requestPointerLock" in canvas;
  let locked = false;
  let everLocked = false;
  let relock: ReturnType<typeof setTimeout> | undefined;
  let refusals = 0;
  let refusedAt = -1e9;
  let drag: { x: number; y: number; x0: number; y0: number; slop: number } | null = null;
  let suppressClick = false;
  let walkT = 0;
  let centerHit: { obj: THREE.Object3D; distance: number } | null = null;
  let overlay: HTMLElement | null = null;
  let crosshair: HTMLElement | null = null;
  let helpEl: HTMLElement | null = null;
  const cleanups: (() => void)[] = [];

  function on<K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K | string, fn: (e: any) => void, opts?: AddEventListenerOptions) {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"];

  function blocked(x: number, z: number) {
    const r = FREE.radius;
    if (room.walk?.areas) {
      if (!room.walk.areas.some((a) => x > a.minX + r && x < a.maxX - r && z > a.minZ + r && z < a.maxZ - r)) return true;
    } else {
      const lim = (room.walk?.half ?? 3.5) - r;
      if (room.walk?.round ? Math.hypot(x, z) > lim : Math.abs(x) > lim || Math.abs(z) > lim) return true;
    }
    return solids.some((b) => x > b.min.x - FREE.radius && x < b.max.x + FREE.radius && z > b.min.z - FREE.radius && z < b.max.z + FREE.radius);
  }

  function freeStep(dt: number) {
    if (!canControl()) {
      keys.clear();
      touchMove = 0;
      touchStrafe = 0;
    }
    const k = (code: string) => (keys.has(code) ? 1 : 0);
    const f = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") + touchMove;
    const r = k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft") + touchStrafe;
    let moving = false;
    if (f || r) {
      const speed = (keys.has("ShiftLeft") || keys.has("ShiftRight") ? FREE.run : FREE.walk) * dt;
      const len = Math.hypot(f, r);
      // 앞 = (-sin yaw, -cos yaw), 오른쪽 = (cos yaw, -sin yaw)
      const mx = ((-Math.sin(yaw) * f + Math.cos(yaw) * r) / len) * speed;
      const mz = ((-Math.cos(yaw) * f - Math.sin(yaw) * r) / len) * speed;
      // 축마다 따로 움직여서 벽을 따라 미끄러지게
      if (!blocked(pos.x + mx, pos.z)) pos.x += mx;
      if (!blocked(pos.x, pos.z + mz)) pos.z += mz;
      walkT += speed * 4.2;
      moving = true;
    }
    const bob = moving ? Math.sin(walkT) * 0.025 : 0;
    camera.position.set(pos.x, FREE.eye + bob, pos.z);
    camera.rotation.set(pitch, yaw, 0);

    // 조준점이 가리키는 물건을 강조
    if (locked || coarse || !lockSupported) {
      camera.updateMatrixWorld();
      centerHit = locked ? hitAt(new THREE.Vector2(0, 0)) : null;
      if (locked) setHovered(centerHit && inReach(centerHit) ? centerHit.obj : null);
      crosshair?.classList.toggle("active", !!centerHit && inReach(centerHit));
    }
  }

  // ── 시험용 (배포판에서는 빠진다): 걸어서 갈 수 있는 자리만 써서, 그 물건을 가운데 점으로 누를 수 있는 곳을 찾는다
  function stand(x: number, z: number, y: number, p = 0) {
    pos.set(x, 0, z);
    yaw = y;
    pitch = p;
    camera.position.set(x, FREE.eye, z);
    camera.rotation.set(p, y, 0);
    camera.updateMatrixWorld();
  }
  function freeFloor() {
    const step = 0.15;
    const seen = new Set<string>();
    const out: [number, number][] = [];
    const queue: [number, number][] = [[pos.x, pos.z]];
    while (queue.length) {
      const [x, z] = queue.pop()!;
      const key = `${Math.round(x / step)},${Math.round(z / step)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (out.length && blocked(x, z)) continue;
      out.push([x, z]);
      queue.push([x + step, z], [x - step, z], [x, z + step], [x, z - step]);
    }
    return out;
  }
  function freeSpot(id: string, want: Record<string, unknown> = {}) {
    const same = (d: Record<string, string> = {}) => Object.entries(want).every(([k, v]) => String(d[k]) === String(v));
    const floor = freeFloor();
    const keep = [pos.x, pos.z, yaw, pitch] as const;
    let far = 0;
    let found: { x: number; z: number; yaw: number; pitch: number; distance: number } | null = null;
    room.scene.updateMatrixWorld(true);
    room.scene.traverse((o) => {
      if (found || o.userData.hotspot !== id || !same(o.userData.data) || !isShown(o)) return;
      const b = new THREE.Box3().setFromObject(o, true);
      if (b.isEmpty()) return;
      const aims = [0.5, 0.25, 0.75, 0.06, 0.94].flatMap((fy) => [0.5, 0.2, 0.8].flatMap((fx) => [0.5, 0.05, 0.95].map((fz) => new THREE.Vector3(THREE.MathUtils.lerp(b.min.x, b.max.x, fx), THREE.MathUtils.lerp(b.min.y, b.max.y, fy), THREE.MathUtils.lerp(b.min.z, b.max.z, fz)))));
      const c = aims[0];
      const near = floor.map(([x, z]) => ({ x, z, d: Math.hypot(x - c.x, z - c.z) })).sort((p, q) => Math.abs(p.d - 1.2) - Math.abs(q.d - 1.2));
      for (const n of near.slice(0, 220))
        for (const a of aims) {
          const dx = a.x - n.x, dy = a.y - FREE.eye, dz = a.z - n.z;
          const py = Math.atan2(dy, Math.hypot(dx, dz));
          if (Math.abs(py) > 1.35) continue;
          stand(n.x, n.z, Math.atan2(-dx, -dz), py);
          const h = hitAt(new THREE.Vector2(0, 0));
          if (!h || h.obj.userData.hotspot !== id || !same(h.obj.userData.data)) continue;
          if (!inReach(h)) { far++; continue; }
          found = { x: n.x, z: n.z, yaw, pitch, distance: h.distance };
          return;
        }
    });
    stand(...keep);
    return found ?? { far };
  }

  function look(dx: number, dy: number, k: number) {
    yaw -= dx * k;
    pitch = THREE.MathUtils.clamp(pitch - dy * k, -1.35, 1.35);
  }

  /**
   * Esc 로 마우스를 푼 직후에는 브라우저가 잠금을 잠깐(1초 남짓) 받아 주지 않는다.
   * 한 번 거절됐다고 포기하지 않고 조금 뒤 다시 해 보고, 한 번도 된 적이 없을 때만 끌어서 둘러보기로 바꾼다.
   */
  function lockRefused() {
    // 거절 한 번이 두 갈래(이벤트와 약속)로 들어오므로 바로 뒤에 온 것은 같은 것으로 친다
    if (locked || relock || disposed || !lockSupported || performance.now() - refusedAt < 100) return;
    refusedAt = performance.now();
    if (refusals++) {
      refusals = 0;
      if (!everLocked) lockSupported = false;
      return renderHelp();
    }
    relock = setTimeout(() => {
      relock = undefined;
      if (!disposed && !locked && canControl()) requestLock();
    }, 1300);
  }

  function requestLock() {
    if (relock) return; // 곧 다시 해 본다
    const fail = lockRefused;
    try {
      const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(fail);
    } catch {
      fail();
    }
  }

  function renderHelp() {
    if (!helpEl) return;
    overlay?.classList.toggle("locked", locked);
    if (locked) {
      helpEl.innerHTML = "방향키(또는 WASD)로 걷기 · 눌러서 살피기 · 숫자키로 물건 들기 · <b>Esc</b> 마우스 풀기";
    } else if (lockSupported) {
      helpEl.innerHTML = "<b>화면을 누르면 시작</b> · 마우스로 둘러보기 · 방향키로 걷기 · 가운데 점으로 살피기";
    } else if (coarse) {
      helpEl.innerHTML = "화면을 밀어 둘러보기 · 화살표로 걷기 · 물건을 눌러 조사";
    } else {
      helpEl.innerHTML = "화면을 끌어 둘러보기 · 방향키로 걷기 · 물건을 눌러서 살피기";
    }
  }

  function enterFree(opts: { canControl: () => boolean }) {
    mode = "free";
    currentScene = null; // 다음 sync 에서 지금 벽 쪽을 보고 서게
    canControl = opts.canControl;
    pos.set(0, 0, 0);
    pitch = 0;
    room.scene.updateMatrixWorld(true);
    solids = (room.walk?.solids ?? []).map((o) => new THREE.Box3().setFromObject(o));

    if (import.meta.env.DEV) Object.assign(window, { __free3d: { spot: freeSpot, stand, floor: freeFloor } });

    // 조준점·도움말·터치 버튼
    overlay = document.createElement("div");
    overlay.className = "free-overlay";
    overlay.innerHTML = `
      <div class="free-crosshair"></div>
      <p class="free-help"></p>
      ${coarse ? `<div class="free-pad">
        <div class="row"><span class="spacer"></span><button type="button" data-move="1" aria-label="앞으로">▲</button></div>
        <div class="row"><button type="button" data-strafe="-1" aria-label="왼쪽으로">◀</button><button type="button" data-move="-1" aria-label="뒤로">▼</button><button type="button" data-strafe="1" aria-label="오른쪽으로">▶</button></div>
      </div>` : ""}`;
    crosshair = overlay.querySelector(".free-crosshair");
    helpEl = overlay.querySelector(".free-help");
    // 누르고 있는 동안 걷는다. 버튼 위에서의 터치는 화면 돌리기·조사로 넘기지 않는다
    overlay.querySelectorAll<HTMLElement>("[data-move], [data-strafe]").forEach((b) => {
      const move = Number(b.dataset.move ?? 0);
      const strafe = Number(b.dataset.strafe ?? 0);
      on(b, "pointerdown", (e: PointerEvent) => {
        e.stopPropagation();
        e.preventDefault();
        if (move) touchMove = move;
        if (strafe) touchStrafe = strafe;
      });
      const stop = () => {
        if (move) touchMove = 0;
        if (strafe) touchStrafe = 0;
      };
      for (const t of ["pointerup", "pointerleave", "pointercancel"]) on(b, t, stop);
      on(b, "click", (e: Event) => e.stopPropagation());
      on(b, "contextmenu", (e: Event) => e.preventDefault());
    });
    container?.appendChild(overlay);
    canvas.style.cursor = "crosshair";
    renderHelp();

    on(window, "keydown", (e: KeyboardEvent) => {
      if (!canControl() || !MOVE_KEYS.includes(e.code)) return;
      keys.add(e.code);
      e.preventDefault(); // 방향키로 페이지가 스크롤되지 않게
    });
    on(window, "keyup", (e: KeyboardEvent) => keys.delete(e.code));
    on(window, "blur", () => keys.clear());

    on(document, "pointerlockchange", () => {
      locked = document.pointerLockElement === canvas;
      if (locked) {
        everLocked = true;
        refusals = 0;
      } else setHovered(null);
      renderHelp();
    });
    on(document, "pointerlockerror", lockRefused);
    cleanups.push(() => clearTimeout(relock));
    on(document, "mousemove", (e: MouseEvent) => {
      if (locked) look(e.movementX, e.movementY, FREE.mouse);
    });

    // 잠금 없이: 끌어서 둘러보기
    on(canvas, "pointerdown", (e: PointerEvent) => {
      suppressClick = false; // 끌고 난 뒤 click 이 오지 않는 기기에서 다음 누르기가 무시되지 않게
      if (locked || !canControl()) return;
      // 손가락은 가만히 눌러도 조금 흔들리므로 더 너그럽게 본다
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, slop: e.pointerType === "mouse" ? 6 : 12 };
      canvas.setPointerCapture(e.pointerId);
    });
    on(canvas, "pointermove", (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > drag.slop) suppressClick = true; // 끌기였으면 클릭으로 치지 않는다
      drag.x = e.clientX;
      drag.y = e.clientY;
      look(dx, dy, FREE.drag);
    });
    for (const t of ["pointerup", "pointercancel"]) on(canvas, t, () => (drag = null));
  }

  function setHovered(obj: THREE.Object3D | null) {
    if (obj === hovered) return;
    lightDown();
    if (obj) lightUp(obj);
    hovered = obj;
  }

  /** 자유 시점에서 손이 닿는 물건인지. 하늘의 해처럼 다가갈 수 없는 것(userData.far)은 멀리서도 된다 */
  const inReach = (hit: { obj: THREE.Object3D; distance: number }) => hit.distance <= FREE.reach || !!hit.obj.userData.far;

  let looks = ""; // 지금 차려 놓은 방의 진행 상황
  /** 시점과 물건을 진행 상황에 맞춘다 */
  function place(state: GameState, instant: boolean) {
    if (mode === "free") {
      // 자유 시점은 처음 한 번, 그리고 작은 통로로 다른 칸에 건너갔을 때만 그 자리에 세운다.
      // 걸어 다니며 보는 벽이 바뀌는 건 facing() 이 currentScene 도 같이 바꾸므로 여기에 안 걸린다
      if (currentScene !== state.scene) {
        const v = room.views?.[state.scene];
        yaw = v?.yaw ?? YAW[state.scene] ?? 0;
        pitch = 0;
        if (v) pos.set(v.x, 0, v.z);
      }
    } else if (state.scene !== currentScene || instant) {
      // 시점: 가까운 쪽으로 돈다 (서→북은 -90°, 북→서는 +90°)
      focused = null; // 다른 벽으로 돌면 클로즈업은 풀린다
      aimDefault(state.scene);
      if (instant || currentScene === null) snapCamera();
    }
    currentScene = state.scene;

    // 밝혀 둔 채로 등불 색 등이 바뀌면 옛 색으로 되돌아가므로, 잠깐 껐다가 다시 켠다
    const was = hovered;
    setHovered(null);
    room.sync(state, (obj, target) => {
      if (instant) {
        tweens.delete(obj);
        apply(obj, target);
      } else tweens.set(obj, target);
    });
    if (was && isShown(was)) setHovered(was);
    looks = JSON.stringify([state.flags, state.inventory, state.inputs, state.finishedAt]);
  }

  /**
   * 첫 장면을 그리기 전에 셰이더와 그림을 미리 준비한다. 셰이더 수십 개를 그리면서 하나씩 기다리면
   * 휴대폰에서 몇 초씩 화면이 멈추므로, 한꺼번에 맡겨 두고 그동안 화면은 그대로 움직이게 둔다.
   */
  async function warmUp() {
    const spare = new THREE.WebGLRenderTarget(4, 4);
    const env = new THREE.Texture(); // 비치는 그림이 "있을 때"의 셰이더를 맡기기 위한 빈 그림 (크기는 captureRoom 이 만드는 것과 같게)
    env.mapping = THREE.CubeUVReflectionMapping;
    env.image = { width: 768, height: 1024 };
    renderer.setRenderTarget(spare); // 비치는 그림을 찍을 때 쓸 것 (색 보정이 없다)
    renderer.compile(room.scene, camera);
    shade.warmUp();
    renderer.setRenderTarget(null); // 화면에 그릴 때 쓸 것
    room.scene.environment = env;
    renderer.compile(room.scene, camera);
    room.scene.environment = null;
    await shadersReady(renderer);
    spare.dispose();
    const pictures = new Set<THREE.Texture>();
    room.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const one of Array.isArray(m) ? m : m ? [m] : [])
        for (const t of Object.values(one)) if ((t as THREE.Texture | null)?.isTexture && !(t as THREE.Texture).isRenderTargetTexture) pictures.add(t as THREE.Texture);
    });
    let since = performance.now();
    for (const t of pictures) {
      if (disposed) return;
      renderer.initTexture(t);
      if (performance.now() - since < 8) continue;
      await pause(); // 그림도 조금씩 나눠 올린다
      since = performance.now();
    }
  }

  /** 물건을 이룬 조각들의 가운데가 화면 어디에 보이는지 (화면 안에 드는 것만, 많으면 골고루 열둘까지) */
  function partsOf(o: THREE.Object3D) {
    const meshes: THREE.Object3D[] = [];
    o.traverse((m) => (m as THREE.Mesh).isMesh && isShown(m) && meshes.push(m));
    const step = Math.max(1, meshes.length / 12);
    const at: THREE.Vector3[] = [];
    const b = new THREE.Box3();
    for (let i = 0; i < meshes.length; i += step) {
      b.setFromObject(meshes[Math.floor(i)], true);
      for (const [fx, fy, fz] of [[0.5, 0.5, 0.5], [0.05, 0.5, 0.5], [0.95, 0.5, 0.5], [0.5, 0.5, 0.05], [0.5, 0.5, 0.95], [0.5, 0.94, 0.5], [0.5, 0.06, 0.5]]) {
        const q = new THREE.Vector3(THREE.MathUtils.lerp(b.min.x, b.max.x, fx), THREE.MathUtils.lerp(b.min.y, b.max.y, fy), THREE.MathUtils.lerp(b.min.z, b.max.z, fz)).project(camera);
        if (Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && Math.abs(q.z) < 1) at.push(q);
      }
    }
    return at;
  }

  function toResult(hit: { obj: THREE.Object3D; distance: number }): PickResult {
    const hotspotId: string = hit.obj.userData.hotspot;
    if (mode === "free") {
      return { hotspot: hotspotId, data: hit.obj.userData.data ?? {}, tooFar: !inReach(hit) };
    }
    const closeup = closeupFor(hotspotId);
    return {
      hotspot: hotspotId,
      data: hit.obj.userData.data ?? {},
      closeup: closeup && closeup !== focused ? closeup : undefined,
    };
  }

  return {
    setMode(m, opts) {
      if (m === "free") enterFree(opts);
    },

    mount(el) {
      // 개발 중 점검용. 만들자마자 버려지는 화면이 아니라 실제로 붙는 화면만 내놓는다
      if (import.meta.env.DEV) Object.assign(window, { __scene3d: room.scene, __camera3d: () => camera, __render3d: renderer, __closeups3d: Object.entries(room.closeups ?? {}).map(([name, c]) => ({ name, scene: c.scene })) });
      container = el;
      el.appendChild(canvas);
      // 휴대폰이 오래 쉬다 오면 그래픽 메모리가 비워지기도 한다. 그러면 화면을 새로 만든다
      on(canvas, "webglcontextlost", () => !disposed && onLost?.());
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(el);
      resize();
      lastTime = performance.now();
      frame = requestAnimationFrame(loop);
    },

    async prepare(state) {
      place(state, true);
      await warmUp();
      if (disposed) return;
      // 방이 다 차려진 모습으로 그늘과 비치는 그림을 만든다
      shade.refresh();
      while (shade.step()) await pause();
      const at = room.views?.[state.scene];
      captureEnv = () => {
        const next = captureRoom(renderer, room.scene, new THREE.Vector3(at?.x ?? 0, 1.4, at?.z ?? 0));
        room.scene.environment = next.texture;
        envMap?.dispose();
        envMap = next;
      };
      captureEnv();
      // 그림(SVG)은 조금 늦게 채워진다. 그 전에 찍은 거울에는 까만 네모로 남으므로 다 채워지면 한 번 더 찍는다
      if (svgLeft) svgReady.add(captureEnv);
    },

    sync(state, instant) {
      const before = looks;
      place(state, instant);
      if (looks !== before) shadeDue = true; // 벽만 돌아본 거면 그늘은 그대로다
    },

    setPaused(on) {
      if (on === paused) return;
      paused = on;
      if (on) return cancelAnimationFrame(frame);
      lastTime = performance.now();
      frame = requestAnimationFrame(loop);
    },

    onLost(fn) {
      onLost = fn;
    },

    pick(x, y): PickResult | null {
      if (mode === "free") {
        if (suppressClick) {
          suppressClick = false;
          return null;
        }
        // 첫 클릭은 마우스 잠금 (FPS 조작 시작)
        // 거절돼서 다시 해 보려고 기다리는 동안에는 누른 자리의 물건을 바로 고른다 (누른 게 헛되지 않게)
        if (!locked && lockSupported && !relock) {
          const again = refusals > 0; // 이미 한 번 거절됐으면 누른 것도 함께 받는다
          requestLock();
          if (!again) return null;
        }
        camera.updateMatrixWorld();
        const hit = locked ? hitAt(new THREE.Vector2(0, 0)) : hitNear(x, y);
        return hit ? toResult(hit) : null;
      }
      const hit = hitNear(x, y);
      return hit ? toResult(hit) : null;
    },

    focus(name) {
      const c = name ? room.closeups?.[name] : undefined;
      if (c) {
        focused = name;
        aim(c.eye, c.look);
      } else {
        focused = null;
        if (currentScene) aimDefault(currentScene);
      }
    },

    focused: () => focused,

    facing() {
      if (mode !== "free" || currentScene === null) return currentScene;
      const list = room.views ? Object.entries(room.views) : Object.entries(YAW).map(([id, y]) => [id, { x: 0, z: 0, yaw: y }] as const);
      let best = Infinity;
      for (const [id, p] of list) {
        const turn = Math.abs(Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)));
        const far = room.views ? Math.hypot(pos.x - p.x, pos.z - p.z) : 0;
        // 가까운 칸이 먼저, 그 안에서 바라보는 쪽. 지금 벽에 조금 더 점수를 줘서 모서리에서 왔다 갔다 하지 않게
        const score = far + turn - (id === currentScene ? 0.12 : 0);
        if (score < best) {
          best = score;
          facingId = id;
        }
      }
      currentScene = facingId;
      return facingId;
    },

    hotspotRects() {
      camera.updateMatrixWorld();
      room.scene.updateMatrixWorld();
      const rect = canvas.getBoundingClientRect();
      const out: { id: string; rect: DOMRect }[] = [];
      const seen = new Set<THREE.Object3D>();
      const box3 = new THREE.Box3();
      const v = new THREE.Vector3();
      const camPos = camera.getWorldPosition(new THREE.Vector3());
      room.scene.traverse((o) => {
        if (!o.userData.hotspot || seen.has(o) || !isShown(o)) return;
        seen.add(o);
        box3.setFromObject(o, true);
        if (box3.isEmpty()) return;
        const center = box3.getCenter(new THREE.Vector3());
        if (mode === "free" && center.distanceTo(camPos) > FREE.reach * 2.5 && !o.userData.far) return;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        let front = false;
        for (let i = 0; i < 8; i++) {
          v.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z).project(camera);
          if (v.z < 1 && v.z > -1) front = true;
          x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
        }
        if (!front || x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return;
        // 화면 밖으로 넘치는 부분은 잘라낸다
        x0 = Math.max(x0, -1); x1 = Math.min(x1, 1); y0 = Math.max(y0, -1); y1 = Math.min(y1, 1);
        // 실제로 눌리는 곳이 하나도 없으면 뺀다 (벽·문 뒤에 가려진 물건 등)
        const ndc = center.clone().project(camera);
        const probes = [[ndc.x, ndc.y], [x0 * 0.7 + x1 * 0.3, y0 * 0.7 + y1 * 0.3], [x0 * 0.3 + x1 * 0.7, y0 * 0.3 + y1 * 0.7], [x0 * 0.3 + x1 * 0.7, y0 * 0.7 + y1 * 0.3], [x0 * 0.7 + x1 * 0.3, y0 * 0.3 + y1 * 0.7]];
        const seen5 = probes.some(([px, py]) => hitAt(new THREE.Vector2(px, py))?.obj === o);
        // 커튼·악보대·유리관처럼 가운데가 빈 물건은 조각마다 한 번 더 본다
        if (!seen5 && !partsOf(o).some((q) => hitAt(new THREE.Vector2(q.x, q.y))?.obj === o)) return;
        const l = rect.left + ((x0 + 1) / 2) * rect.width;
        const r = rect.left + ((x1 + 1) / 2) * rect.width;
        const t = rect.top + ((1 - y1) / 2) * rect.height;
        const b = rect.top + ((1 - y0) / 2) * rect.height;
        if (r - l < 4 || b - t < 4) return;
        out.push({ id: o.userData.hotspot, rect: tameRect(new DOMRect(l, t, r - l, b - t), rect) });
      });
      return out;
    },

    hover(x, y) {
      if (mode === "free") {
        if (locked) return false; // 잠금 중에는 조준점이 강조를 맡는다
        if (lockSupported) return false; // 첫 클릭은 잠금이라 손가락 커서를 띄우지 않는다
        const hit = hitNear(x, y);
        const obj = hit && inReach(hit) ? hit.obj : null;
        setHovered(obj);
        return !!obj;
      }
      setHovered(hitHotspot(x, y));
      return !!hovered;
    },

    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      cleanups.forEach((fn) => fn());
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      overlay?.remove();
      resizeObserver?.disconnect();
      canvas.remove();
      room.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mat) => {
          for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose();
          mat.dispose();
        });
      });
      shade.dispose();
      workshop.close();
      if (captureEnv) svgReady.delete(captureEnv);
      envMap?.dispose();
      renderer.dispose();
      // 방을 여러 번 오가도 WebGL 연결이 쌓이지 않게 바로 돌려준다 (브라우저마다 개수 제한이 있다)
      renderer.forceContextLoss();
    },
  };
}

const pause = (ms = 0) => new Promise<void>((ok) => setTimeout(ok, ms));

/** 그래픽 칩에 맡긴 셰이더가 다 될 때까지 기다린다. 8초가 넘으면 그만 기다리고 그리면서 마저 준비한다 */
async function shadersReady(renderer: THREE.WebGLRenderer) {
  const end = performance.now() + 8000;
  const waiting = () => (renderer.info.programs as unknown as { isReady(): boolean }[] | null)?.some((p) => !p.isReady());
  while (performance.now() < end && waiting()) await pause(12);
}

/* ───────────── 만들기 도우미 ───────────── */

export interface MatOptions extends THREE.MeshStandardMaterialParameters {
  /**
   * 겉면 (surfaces.ts). 안 적으면 금속은 metal, 나머지는 은은한 paint.
   * 그림(map)을 붙였거나 비치거나 스스로 빛나는 재질에는 넣지 않는다. false 면 아예 안 쓴다 (색을 나중에 바꾸는 물건)
   */
  surface?: SurfaceName | false;
  /** 결이 도드라지는 정도 (1 = 보통) */
  bump?: number;
}

export function mat(color: THREE.ColorRepresentation, opts: MatOptions = {}) {
  const { surface, bump, ...rest } = opts;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...rest });
  const plain = rest.map || rest.transparent || rest.emissive || rest.flatShading || rest.wireframe;
  const kind = surface ?? (plain ? false : (rest.metalness ?? 0) >= 0.5 ? "metal" : "paint");
  return kind ? applySurface(m, kind, bump) : m;
}

/** 놀이 중에 재질 색을 바꾼다. 무늬가 입혀진 재질도 고른 색 그대로 보인다 */
export const tint = (m: THREE.MeshStandardMaterial, color: THREE.ColorRepresentation) => m.color.set(color).multiplyScalar(1 / (m.userData.mean ?? 1));

/** 상자. 위치는 바닥 중심이 아니라 상자 중심 기준. 모서리는 살짝 둥글린다 (r 로 정할 수 있다) */
export function box(w: number, h: number, d: number, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, r?: number) {
  const many = Array.isArray(material);
  const m = new THREE.Mesh(many ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, !!material.userData.worldUv, r), material as THREE.Material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 캔버스에 그려서 텍스처로 쓴다 (그림, 시계, 벽지 무늬 등) */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  // 글자가 화면에서 얼마나 작게 보이는지 점검할 수 있게, 그린 글자 중 가장 작은 크기를 적어 둔다
  const texts: { text: string; px: number }[] = [];
  const fillText = g.fillText.bind(g);
  g.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    const px = Number(/(\d+(?:\.\d+)?)px/.exec(g.font)?.[1] ?? 10);
    if (text.trim()) texts.push({ text, px: px * Math.abs(g.getTransform().d) });
    fillText(text, x, y, maxWidth);
  };
  draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.userData.texts = texts;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** SVG 문자열을 텍스처로 (2D 버전 그림을 그대로 재사용할 때) */
/** 아직 그려지지 않은 SVG 그림 수. 0 이 되면 svgReady 에 적어 둔 일을 한 번 한다 */
let svgLeft = 0;
const svgReady = new Set<() => void>();
function svgDone() {
  if (--svgLeft > 0) return;
  const jobs = [...svgReady];
  svgReady.clear();
  jobs.forEach((f) => f());
}

export function svgTexture(svg: string, w: number, h: number) {
  // 크기가 안 적힌 SVG 는 파이어폭스가 빈 그림으로 그린다
  const tag = /<svg[^>]*>/.exec(svg)?.[0] ?? "";
  if (tag && !/\swidth=/.test(tag)) svg = svg.replace("<svg", `<svg width="${w}" height="${h}"`);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    tex.needsUpdate = true;
    svgDone();
  };
  img.onerror = svgDone;
  svgLeft++;
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  return tex;
}

/** 보이지 않는 클릭 영역. 작은 물건도 쉽게 누를 수 있게 핫스팟 그룹에 넣는다 */
export function hitBox(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(x, y, z);
  return m;
}

/** 벽 이름 → 그 벽을 바라보는 방향 (카메라 yaw 와 같다) */
export const WALL_YAW = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 } as const;
export type WallName = keyof typeof WALL_YAW;

/**
 * 벽 하나에 붙일 물건을 담는 그룹.
 * 그룹 안에서는 "벽 = z 0, 방 안쪽 = +z, 오른쪽 = +x, 바닥 = y 0" 으로 배치하면 된다.
 */
export function wallGroup(name: WallName, half: number) {
  const g = new THREE.Group();
  const yaw = WALL_YAW[name];
  g.rotation.y = yaw;
  g.position.set(-Math.sin(yaw) * half, 0, -Math.cos(yaw) * half);
  return g;
}

/** 벽 조각 (가운데 x, y). 문 둘레처럼 여러 조각으로 나눠도 벽지·벽돌 무늬가 끊기지 않고 이어진다 */
export function wallPiece(w: number, h: number, x: number, y: number, material: THREE.Material) {
  const g = new THREE.PlaneGeometry(w, h).translate(x, y, 0);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const p = g.getAttribute("position");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
  g.userData.worldUv = true;
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

/** 글자를 그린 텍스처 (팻말·라벨용) */
export function textTexture(text: string, w: number, h: number, opts: { bg: string; color: string; font: string }) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = opts.bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = opts.color;
    g.font = opts.font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2);
  });
}
