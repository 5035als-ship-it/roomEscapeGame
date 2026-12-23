import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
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
   * fill = 고르게 비추는 빛, env = 금속·유리에 비치는 주변 빛, exposure = 사진기 밝기
   */
  light?: { fill?: number; env?: number; exposure?: number };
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

export function createView3D(build: () => Room3D, opts: { eyeHeight?: number } = {}): View3D {
  // 휴대폰은 화면이 작고 픽셀이 촘촘해서 1.5배면 충분하다 (배터리·발열을 크게 줄인다)
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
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

  const room = build();
  const fill = room.light?.fill ?? 1.8;
  if (fill > 0) room.scene.add(new THREE.HemisphereLight("#fff1dc", "#b8a48c", fill));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envMap = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  room.scene.environment = envMap.texture;
  room.scene.environmentIntensity = room.light?.env ?? 0.35;
  renderer.toneMappingExposure = room.light?.exposure ?? 1.35;
  if (import.meta.env.DEV) Object.assign(window, { __scene3d: room.scene, __camera3d: () => camera });
  const raycaster = new THREE.Raycaster();
  // 선·점의 기본 판정 폭은 1m 라서, 인형 줄 같은 가는 선이 옆 물건의 클릭을 가로챈다
  raycaster.params.Line = { threshold: 0.01 };
  raycaster.params.Points = { threshold: 0.01 };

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
    if (disposed) return;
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
    lastDraw = now;
    room.tick?.(now / 1000);
    // 물건이 옮겨지는 중이면 매번, 아니면 (톱니·종처럼 조금씩 움직이는 것만 있으니) 세 번에 한 번 그림자를 새로 그린다
    if (tweens.size > 0 || ++drawCount % 3 === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(room.scene, camera);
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
    const hits = raycaster.intersectObject(room.scene, true);
    const first = hits.find((h) => h.object.visible && !h.object.userData.noPick);
    let obj: THREE.Object3D | null = first?.object ?? null;
    while (obj && !obj.userData.hotspot) obj = obj.parent;
    return obj && first && isShown(obj) ? { obj, distance: first.distance } : null;
  }

  function isShown(obj: THREE.Object3D) {
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  function highlight(obj: THREE.Object3D | null, on: boolean) {
    obj?.traverse((m) => {
      const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!mat || !("emissive" in mat)) return;
      if (on) {
        m.userData.baseEmissive ??= mat.emissive.getHex();
        mat.emissive.setHex(m.userData.baseEmissive).add(new THREE.Color(0x2a2010));
      } else if (m.userData.baseEmissive !== undefined) {
        mat.emissive.setHex(m.userData.baseEmissive);
      }
    });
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
  let drag: { x: number; y: number; dist: number } | null = null;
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
      if (locked) setHovered(centerHit && centerHit.distance <= FREE.reach ? centerHit.obj : null);
      crosshair?.classList.toggle("active", !!centerHit && centerHit.distance <= FREE.reach);
    }
  }

  function look(dx: number, dy: number, k: number) {
    yaw -= dx * k;
    pitch = THREE.MathUtils.clamp(pitch - dy * k, -1.35, 1.35);
  }

  function requestLock() {
    const fail = () => {
      lockSupported = false;
      renderHelp();
    };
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
      helpEl.innerHTML = "WASD 이동 · Shift 달리기 · 클릭 조사 · 1~9 아이템 · <b>Esc</b> 마우스 풀기";
    } else if (lockSupported) {
      helpEl.innerHTML = "<b>화면을 클릭하면 시작</b> · 마우스로 둘러보기 · WASD 이동 · 가운데 점으로 조사";
    } else if (coarse) {
      helpEl.innerHTML = "밀어서 둘러보기 · 버튼으로 걷기 · 물건을 탭해서 조사";
    } else {
      helpEl.innerHTML = "드래그로 둘러보기 · WASD 이동 · 물건을 클릭해서 조사 · 1~9 아이템";
    }
  }

  function enterFree(opts: { canControl: () => boolean }) {
    mode = "free";
    canControl = opts.canControl;
    pos.set(0, 0, 0);
    pitch = 0;
    room.scene.updateMatrixWorld(true);
    solids = (room.walk?.solids ?? []).map((o) => new THREE.Box3().setFromObject(o));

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
      if (!locked) setHovered(null);
      renderHelp();
    });
    on(document, "pointerlockerror", () => {
      lockSupported = false;
      renderHelp();
    });
    on(document, "mousemove", (e: MouseEvent) => {
      if (locked) look(e.movementX, e.movementY, FREE.mouse);
    });

    // 잠금 없이: 끌어서 둘러보기
    on(canvas, "pointerdown", (e: PointerEvent) => {
      if (locked || !canControl()) return;
      drag = { x: e.clientX, y: e.clientY, dist: 0 };
      canvas.setPointerCapture(e.pointerId);
    });
    on(canvas, "pointermove", (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.dist += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      look(dx, dy, FREE.drag);
    });
    on(canvas, "pointerup", () => {
      if (drag && drag.dist > 6) suppressClick = true; // 끌기였으면 클릭으로 치지 않는다
      drag = null;
    });
  }

  function setHovered(obj: THREE.Object3D | null) {
    if (obj === hovered) return;
    highlight(hovered, false);
    highlight(obj, true);
    hovered = obj;
  }

  function toResult(hit: { obj: THREE.Object3D; distance: number }): PickResult {
    const hotspotId: string = hit.obj.userData.hotspot;
    if (mode === "free") {
      return { hotspot: hotspotId, data: hit.obj.userData.data ?? {}, tooFar: hit.distance > FREE.reach };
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
      container = el;
      el.appendChild(canvas);
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(el);
      resize();
      lastTime = performance.now();
      frame = requestAnimationFrame(loop);
    },

    sync(state, instant) {
      if (mode === "free") {
        // 자유 시점은 처음 한 번만 그 장면 방향을 바라보고 시작한다
        if (currentScene === null) {
          const v = room.views?.[state.scene];
          yaw = v?.yaw ?? YAW[state.scene] ?? 0;
          if (v) pos.set(v.x, 0, v.z);
        }
      } else if (state.scene !== currentScene || instant) {
        // 시점: 가까운 쪽으로 돈다 (서→북은 -90°, 북→서는 +90°)
        focused = null; // 다른 벽으로 돌면 클로즈업은 풀린다
        aimDefault(state.scene);
        if (instant || currentScene === null) snapCamera();
      }
      currentScene = state.scene;

      room.sync(state, (obj, target) => {
        if (instant) {
          tweens.delete(obj);
          apply(obj, target);
        } else tweens.set(obj, target);
      });
    },

    pick(x, y): PickResult | null {
      if (mode === "free") {
        if (suppressClick) {
          suppressClick = false;
          return null;
        }
        // 첫 클릭은 마우스 잠금 (FPS 조작 시작)
        if (!locked && lockSupported) {
          requestLock();
          return null;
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
        if (mode === "free" && center.distanceTo(camPos) > FREE.reach * 2.5) return;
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
        if (!probes.some(([px, py]) => hitAt(new THREE.Vector2(px, py))?.obj === o)) return;
        const l = rect.left + ((x0 + 1) / 2) * rect.width;
        const r = rect.left + ((x1 + 1) / 2) * rect.width;
        const t = rect.top + ((1 - y1) / 2) * rect.height;
        const b = rect.top + ((1 - y0) / 2) * rect.height;
        if (r - l < 4 || b - t < 4 || (r - l) * (b - t) > rect.width * rect.height * 0.5) return;
        out.push({ id: o.userData.hotspot, rect: new DOMRect(l, t, r - l, b - t) });
      });
      return out;
    },

    hover(x, y) {
      if (mode === "free") {
        if (locked) return false; // 잠금 중에는 조준점이 강조를 맡는다
        if (lockSupported) return false; // 첫 클릭은 잠금이라 손가락 커서를 띄우지 않는다
        const hit = hitNear(x, y);
        const obj = hit && hit.distance <= FREE.reach ? hit.obj : null;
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
          (mat as THREE.MeshStandardMaterial).map?.dispose();
          mat.dispose();
        });
      });
      envMap.dispose();
      renderer.dispose();
      // 방을 여러 번 오가도 WebGL 연결이 쌓이지 않게 바로 돌려준다 (브라우저마다 개수 제한이 있다)
      renderer.forceContextLoss();
    },
  };
}

/* ───────────── 만들기 도우미 ───────────── */

export function mat(color: THREE.ColorRepresentation, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });
}

/** 상자. 위치는 바닥 중심이 아니라 상자 중심 기준 */
export function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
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
export function svgTexture(svg: string, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    tex.needsUpdate = true;
  };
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
