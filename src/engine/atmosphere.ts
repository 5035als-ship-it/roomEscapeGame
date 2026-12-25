/**
 * 방의 공기를 만드는 것들: 물건이 바닥·벽에 닿는 곳의 부드러운 그늘, 금속·유리에 비치는 방의 모습, 등불 둘레의 빛 번짐.
 *
 * 그늘은 매번 계산하지 않고 바닥·천장·벽마다 그림 한 장으로 구워 둔다. 물건이 옮겨졌을 때만 다시 굽는다.
 * 그래서 휴대폰에서도 PC 와 똑같이 보이고, 가만히 있을 때는 거의 공짜다.
 */
import * as THREE from "three";

/** 그늘을 구울 방 한 칸 (네모난 방은 바닥·천장·네 벽, 둥근 방은 바닥만) */
export interface ShadeCell {
  /** 칸 가운데 자리 (기본 0, 0) */
  x?: number;
  z?: number;
  /** 가운데에서 벽까지 */
  half: number;
  height: number;
  round?: boolean;
  /** 빼고 싶은 면 */
  skip?: (WallSide | "floor" | "ceiling")[];
}
type WallSide = "north" | "east" | "south" | "west";
const SIDE_YAW: Record<WallSide, number> = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 };

/** 이 층에 있는 것은 그늘을 드리우지 않는다 (유리·빛·연기·그늘 그림 자신) */
export const CLEAR_LAYER = 1;

const REACH = 0.5; // 면에서 이 거리(m) 안에 있는 물건만 그늘을 드리운다
const GAP = 0.005; // 벽·천장에서 띄우는 거리
const FLOOR_GAP = 0.022; // 바닥은 깔개 위까지 띄워서 깔개에도 그늘이 지게
const PX = 256;

const FULL = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

interface Panel {
  mesh: THREE.Mesh;
  near: THREE.OrthographicCamera;
  self: THREE.OrthographicCamera;
  out: THREE.WebGLRenderTarget;
}

export function createShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cells: ShadeCell[]) {
  const target = () => new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: true });
  const a = target();
  const b = target();
  const panels: Panel[] = [];
  const queue: Panel[] = [];
  // 가까울수록 1 (정사영이라 깊이가 곧 거리다)
  const probe = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}",
    fragmentShader: "void main() { gl_FragColor = vec4(vec3(1.0 - gl_FragCoord.z), 1.0); }",
  });
  const blur = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, self: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: FULL,
    // 가까운 물건은 짙고 좁게, 먼 물건은 옅고 넓게
    fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform sampler2D self; uniform vec2 dir;
      void main() {
        float wide = 0.0, tight = 0.0, w1 = 0.0, w2 = 0.0;
        for (int i = -9; i <= 9; i++) {
          float x = float(i);
          vec2 v = texture2D(t, vUv + dir * x).rg;
          float g = exp(-x * x / 34.0), h = exp(-x * x / 3.5);
          wide += v.r * g; w1 += g;
          tight += v.g * h; w2 += h;
        }
        gl_FragColor = vec4(wide / w1, tight / w2, texture2D(self, vUv).r, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const split = new THREE.ShaderMaterial({
    uniforms: { t: { value: null } },
    vertexShader: FULL,
    fragmentShader: "varying vec2 vUv; uniform sampler2D t; void main() { float v = texture2D(t, vUv).r; gl_FragColor = vec4(v, smoothstep(0.8, 0.98, v), 0.0, 1.0); }",
    depthTest: false,
    depthWrite: false,
  });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(quadGeo, blur);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

  function panel(w: number, h: number, pos: THREE.Vector3, rot: THREE.Euler, round: boolean) {
    const out = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false });
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: out.texture }, size: { value: new THREE.Vector2(w, h) }, round: { value: round ? 1 : 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 size; uniform float round;
        void main() {
          vec3 s = texture2D(t, vUv).rgb;
          vec2 m = min(vUv, 1.0 - vUv) * size;
          float corner = (exp(-m.x / 0.2) + exp(-m.y / 0.2)) * 0.26 + (exp(-m.x / 0.9) + exp(-m.y / 0.9)) * 0.1;
          if (round > 0.5) { float d = size.x * 0.5 - length((vUv - 0.5) * size); corner = exp(-max(d, 0.0) / 0.2) * 0.26 + exp(-max(d, 0.0) / 0.9) * 0.1; }
          float a = 1.0 - (1.0 - s.r * 0.62) * (1.0 - s.g * 0.4) * (1.0 - corner);
          gl_FragColor = vec4(0.05, 0.025, 0.01, a * smoothstep(0.1, 0.6, s.b));
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.copy(pos);
    mesh.rotation.copy(rot);
    mesh.renderOrder = -1;
    mesh.layers.set(CLEAR_LAYER);
    mesh.raycast = () => {};
    scene.add(mesh);
    // 방 안쪽을 보는 눈은 좌우가 뒤집히므로 화면도 뒤집어 맞춘다
    const near = new THREE.OrthographicCamera(w / 2, -w / 2, h / 2, -h / 2, 0, REACH);
    const self = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0, 0.06);
    near.position.copy(pos);
    self.position.copy(pos);
    self.quaternion.copy(mesh.quaternion);
    near.quaternion.copy(mesh.quaternion).multiply(flip);
    panels.push({ mesh, near, self, out });
  }

  for (const c of cells) {
    const x = c.x ?? 0;
    const z = c.z ?? 0;
    const s = c.half * 2;
    const skip = c.skip ?? [];
    if (!skip.includes("floor")) panel(s, s, new THREE.Vector3(x, FLOOR_GAP, z), new THREE.Euler(-Math.PI / 2, 0, 0), !!c.round);
    if (c.round) continue;
    if (!skip.includes("ceiling")) panel(s, s, new THREE.Vector3(x, c.height - GAP, z), new THREE.Euler(Math.PI / 2, 0, 0), false);
    for (const side of Object.keys(SIDE_YAW) as WallSide[]) {
      if (skip.includes(side)) continue;
      const yaw = SIDE_YAW[side];
      const r = c.half - GAP;
      panel(s, c.height, new THREE.Vector3(x - Math.sin(yaw) * r, c.height / 2, z - Math.cos(yaw) * r), new THREE.Euler(0, yaw, 0), false);
    }
  }

  const clear = new THREE.Color();
  function bake(p: Panel) {
    const before = renderer.getRenderTarget();
    const bg = scene.background;
    const fog = scene.fog;
    const alpha = renderer.getClearAlpha();
    const shadow = renderer.shadowMap.needsUpdate;
    renderer.getClearColor(clear);
    renderer.setClearColor(0x000000, 1);
    renderer.shadowMap.needsUpdate = false;
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = probe;
    renderer.setRenderTarget(a);
    renderer.render(scene, p.near);
    const selfT = b;
    renderer.setRenderTarget(selfT);
    renderer.render(scene, p.self);
    scene.overrideMaterial = null;
    scene.background = bg;
    scene.fog = fog;
    // 넓은 그늘과 좁은 그늘로 나눈 뒤 가로·세로로 번지게 한다
    const c = tmp();
    const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => {
      quad.material = m;
      renderer.setRenderTarget(to);
      renderer.render(quadScene, quadCam);
    };
    split.uniforms.t.value = a.texture;
    pass(split, c);
    const px = p.mesh.material as THREE.ShaderMaterial;
    const size = px.uniforms.size.value as THREE.Vector2;
    blur.uniforms.self.value = selfT.texture;
    blur.uniforms.t.value = c.texture;
    blur.uniforms.dir.value.set(0.026 / size.x, 0);
    pass(blur, a);
    blur.uniforms.t.value = a.texture;
    blur.uniforms.dir.value.set(0, 0.026 / size.y);
    pass(blur, p.out);
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    renderer.shadowMap.needsUpdate = shadow;
  }
  let extra: THREE.WebGLRenderTarget | null = null;
  const tmp = () => (extra ??= new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false }));

  return {
    /** 그늘 굽는 셰이더를 미리 맡겨 둔다 */
    warmUp() {
      const flat = new THREE.Scene();
      flat.add(new THREE.Mesh(quadGeo, blur), new THREE.Mesh(quadGeo, split));
      renderer.compile(flat, quadCam);
      flat.clear();
      flat.add(new THREE.Mesh(quadGeo, probe), new THREE.InstancedMesh(quadGeo, probe, 1));
      const fog = scene.fog;
      scene.fog = null;
      renderer.compile(flat, quadCam, scene);
      scene.fog = fog;
    },
    /** 물건이 옮겨졌다: 모든 면을 차례로 다시 굽는다 */
    refresh() {
      queue.length = 0;
      queue.push(...panels);
    },
    /** 한 번에 한 면씩 굽는다 (한꺼번에 하면 휴대폰에서 화면이 멈칫한다). 할 일이 남았으면 true */
    step(all = false) {
      while (queue.length) {
        bake(queue.shift()!);
        if (!all) break;
      }
      return queue.length > 0;
    },
    dispose() {
      panels.forEach((p) => p.out.dispose());
      [a, b, extra].forEach((t) => t?.dispose());
      [probe, blur, split].forEach((m) => m.dispose());
      quadGeo.dispose();
    },
  };
}

/** 그늘을 만들지 않을 것(비치는 것·선·빛)을 다른 층으로 옮긴다 */
export function sortLayers(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    const list = Array.isArray(m) ? m : [m];
    if ((o as THREE.Sprite).isSprite || (o as THREE.Line).isLine || (o as THREE.Points).isPoints || list.some((k) => k.transparent || k.alphaTest > 0)) o.layers.set(CLEAR_LAYER);
  });
}

/**
 * 방을 여섯 방향으로 찍어 금속·유리에 비치는 그림으로 만든다.
 * 등불 자리에는 밝은 공을 잠깐 두어 비친 모습에도 반짝이는 점이 생기게 한다.
 */
export function captureRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Vector3): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const lamps = new THREE.Group();
  const ball = new THREE.SphereGeometry(0.11, 10, 8);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const l = o as THREE.PointLight;
    if (!l.isPointLight || !l.visible || l.intensity <= 0) return;
    const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: l.color.clone().multiplyScalar(Math.min(60, 6 + l.intensity * 5)) }));
    l.getWorldPosition(m.position);
    lamps.add(m);
  });
  scene.add(lamps);
  const env = scene.environment;
  scene.environment = null;
  scene.position.set(-eye.x, -eye.y, -eye.z); // 찍는 자리는 늘 원점이라 방을 옮긴다
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;
  const out = pmrem.fromScene(scene, 0.02, 0.05, 40);
  scene.position.set(0, 0, 0);
  scene.environment = env;
  scene.remove(lamps);
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;
  lamps.children.forEach((m) => ((m as THREE.Mesh).material as THREE.Material).dispose());
  ball.dispose();
  pmrem.dispose();
  return out;
}

let haloTex: THREE.CanvasTexture | null = null;
/** 등불 둘레에 번지는 빛 */
export function halo(color: THREE.ColorRepresentation, size = 0.9, strength = 0.5) {
  if (!haloTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      r.addColorStop(t, `rgba(255,255,255,${(Math.pow(1 - t, 2.6) * 0.9).toFixed(3)})`);
    }
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  s.raycast = () => {};
  return s;
}
