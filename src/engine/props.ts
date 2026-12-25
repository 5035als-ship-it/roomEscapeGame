/**
 * 방마다 같이 쓰는 소품: 액자·문·몰딩·책·화분·커튼·깔개·등불.
 * 조각이 많은 것은 하나로 합쳐서(Kit) 그리는 횟수를 늘리지 않는다.
 */
import * as THREE from "three";
import { halo } from "./atmosphere";
import { bevelBox, printed, seeded, worldUv } from "./surfaces";
import { box, canvasTexture, mat } from "./view3d";

type P2 = [number, number];
type Mat = THREE.Material;

/* ───────────── 여러 조각을 하나로 ───────────── */

/** 도형 여러 개를 모아 메시 하나로 만든다. 조각마다 색을 다르게 줄 수 있다 (재질에 vertexColors 를 켠다) */
export class Kit {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private tinted = false;
  private from = 0;
  private p = new THREE.Vector3();
  private n3 = new THREE.Matrix3();

  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null = null, color?: THREE.ColorRepresentation) {
    if (g.type !== "BufferGeometry") worldUv(g); // 기본 도형은 무늬를 실제 크기로
    const base = this.pos.length / 3;
    this.from = this.pos.length;
    const pos = g.getAttribute("position");
    const nrm = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    const c = new THREE.Color(color ?? "#ffffff");
    if (color !== undefined) this.tinted = true;
    if (m) this.n3.getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      this.p.fromBufferAttribute(pos, i);
      if (m) this.p.applyMatrix4(m);
      this.pos.push(this.p.x, this.p.y, this.p.z);
      this.p.fromBufferAttribute(nrm, i);
      if (m) this.p.applyMatrix3(this.n3).normalize();
      this.nrm.push(this.p.x, this.p.y, this.p.z);
      this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      this.col.push(c.r, c.g, c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < pos.count; i++) this.idx.push(base + i);
    g.dispose();
    return this;
  }

  /** 모서리를 살짝 둥글린 상자 */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, color?: THREE.ColorRepresentation, rot?: [number, number, number]) {
    return this.add(bevelBox(w, h, d, true), place(x, y, z, rot), color);
  }

  /** 방금 넣은 조각 하나를 통째로 옮긴다 */
  last(m: THREE.Matrix4) {
    this.n3.getNormalMatrix(m);
    for (let i = this.from; i < this.pos.length; i += 3) {
      this.p.set(this.pos[i], this.pos[i + 1], this.pos[i + 2]).applyMatrix4(m);
      [this.pos[i], this.pos[i + 1], this.pos[i + 2]] = this.p.toArray();
      this.p.set(this.nrm[i], this.nrm[i + 1], this.nrm[i + 2]).applyMatrix3(this.n3).normalize();
      [this.nrm[i], this.nrm[i + 1], this.nrm[i + 2]] = this.p.toArray();
    }
    return this;
  }

  mesh(material: Mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.tinted) g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.userData.worldUv = true;
    const m = new THREE.Mesh(g, material);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}

const place = (x: number, y: number, z: number, rot?: [number, number, number], s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), new THREE.Vector3(s, s, s));
export { place };

/** 무늬 방향을 90도 돌린다 (나뭇결이 세로로 가게) */
export function turnUv<T extends THREE.BufferGeometry>(g: T, du = 0, dv = 0): T {
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) + du, uv.getX(i) + dv);
  return g;
}

type V3 = [number, number, number];
/** 두 점을 잇는 막대 도형. r = 시작 굵기, r2 = 끝 굵기. 결은 길이를 따라간다 */
export function rod(a: V3, b: V3, r: number, r2 = r, seg = 10) {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const len = p.distanceTo(q);
  const g = new THREE.CylinderGeometry(r2, r, len, seg);
  worldUv(g);
  return g.applyMatrix4(new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1)));
}
/** 점들을 부드럽게 잇는 대롱 도형 */
export function pipe(points: V3[], r: number, seg = points.length * 6, round = 10) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, r, round);
  worldUv(g);
  return g;
}

/* ───────────── 몰딩 (액자·문틀·판넬 테두리) ───────────── */

/** 단면 모양. [안쪽 가장자리에서 바깥으로, 벽에서 앞으로] (m) */
export const PROFILE = {
  /** 화려한 액자 */
  gilt: [[0, 0], [0, 0.016], [0.01, 0.024], [0.018, 0.018], [0.03, 0.022], [0.052, 0.042], [0.066, 0.046], [0.078, 0.038], [0.084, 0.024], [0.084, 0]] as P2[],
  /** 수수한 액자 */
  plain: [[0, 0], [0, 0.02], [0.006, 0.024], [0.04, 0.03], [0.048, 0.024], [0.05, 0]] as P2[],
  /** 문틀 */
  casing: [[0, 0], [0, 0.028], [0.012, 0.034], [0.05, 0.036], [0.066, 0.05], [0.1, 0.056], [0.112, 0.048], [0.114, 0]] as P2[],
  /** 문·벽 판넬의 가는 테두리 */
  bead: [[0, 0], [0.002, 0.007], [0.009, 0.013], [0.017, 0.012], [0.023, 0.005], [0.028, 0]] as P2[],
};

/**
 * 네모 둘레를 따라 도는 몰딩 도형. w×h 는 안쪽 크기, 가운데가 원점. 귀퉁이는 비스듬히 맞물린다.
 * open 이면 아래쪽은 비운다 (문틀)
 */
export function mouldingGeometry(w: number, h: number, profile: P2[], open = false, scale = 1) {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const pts = profile.map(([a, b]) => [a * scale, b * scale] as P2);
  // 변마다 [가로 방향, 바깥 방향, 길이의 반, 바깥까지 거리]
  const sides: [P2, P2, number, number][] = [
    [[1, 0], [0, 1], w / 2, h / 2],
    [[0, -1], [1, 0], h / 2, w / 2],
    [[-1, 0], [0, -1], w / 2, h / 2],
    [[0, 1], [-1, 0], h / 2, w / 2],
  ];
  sides.forEach(([t, o, half, dist], side) => {
    if (open && side === 2) return;
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: P2 = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const base = pos.length / 3;
      for (const [q, r] of [[a, run], [b, run + len]] as [P2, number][])
        for (const s of [-1, 1]) {
          // 문틀의 아래 끝은 비스듬히 자르지 않고 바닥까지 곧게 내린다
          const cut = open && ((side === 1 && s === 1) || (side === 3 && s === -1)) ? 0 : q[0];
          const along = (half + cut) * s;
          pos.push(t[0] * along + o[0] * (dist + q[0]), t[1] * along + o[1] * (dist + q[0]), q[1]);
          nrm.push(o[0] * n[0], o[1] * n[0], n[1]);
          uv.push(along + side * 0.7, r);
        }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      run += len;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.worldUv = true;
  // 삼각형이 앞을 보도록 뒤집혔으면 고친다
  const [i0, i1, i2] = idx;
  const v = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const n = v(i1).sub(v(i0)).cross(v(i2).sub(v(i0)));
  if (n.dot(new THREE.Vector3(nrm[i0 * 3], nrm[i0 * 3 + 1], nrm[i0 * 3 + 2])) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx);
  return g;
}

export function moulding(w: number, h: number, profile: P2[], material: Mat, open = false, scale = 1) {
  const m = new THREE.Mesh(mouldingGeometry(w, h, profile, open, scale), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 길게 이어지는 띠 (걸레받이·천장 몰딩). 단면은 [벽에서 앞으로, 높이] 점들, 길이는 x 방향 */
export function strip(len: number, profile: P2[], material: Mat) {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const [a, b] = [profile[i], profile[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // 단면은 벽 아래에서 시작해 위로 그린다고 보고, 바깥(방 안쪽)을 향하는 방향
    const n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    const base = pos.length / 3;
    for (const [q, r] of [[a, run], [b, run + l]] as [P2, number][])
      for (const s of [-1, 1]) {
        pos.push((len / 2) * s, q[1], q[0]);
        nrm.push(0, n[1], n[0]);
        uv.push((len / 2) * s, r);
      }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    run += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.worldUv = true;
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}
/** 걸레받이 단면 (h = 높이) */
export const skirting = (h = 0.16): P2[] => [[0.026, 0], [0.026, h * 0.72], [0.02, h * 0.8], [0.02, h * 0.88], [0.01, h * 0.95], [0.008, h], [0, h]];
/** 천장 몰딩 단면. top = 천장 높이 */
export const cornice = (top: number, h = 0.14): P2[] => [[0, top - h], [0.016, top - h], [0.016, top - h * 0.86], [0.03, top - h * 0.8], [0.05, top - h * 0.55], [0.085, top - h * 0.32], [0.1, top - h * 0.24], [0.1, top - h * 0.1], [0.112, top - h * 0.08], [0.112, top]];

/** 벽 아래쪽을 두르는 나무 판넬. 폭 w, 높이 h 를 n 칸으로 나눈다. 벽(z 0)에 붙는다 */
export function wainscot(w: number, h: number, n: number, material: Mat) {
  const k = new Kit();
  k.box(w, h, 0.02, 0, h / 2, 0.01);
  k.box(w, 0.05, 0.045, 0, h + 0.012, 0.0225);
  k.box(w, 0.16, 0.036, 0, 0.08, 0.018);
  const cell = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cell * (i + 0.5);
    const pw = cell - 0.16;
    const ph = h - 0.36;
    k.add(mouldingGeometry(pw, ph, PROFILE.bead), place(x, h / 2 + 0.05, 0.02));
    k.add(bevelBox(pw - 0.03, ph - 0.03, 0.02, true, 0.009), place(x, h / 2 + 0.05, 0.018));
  }
  return k.mesh(material);
}

/** 액자. 그림(또는 거울) 메시까지 붙여서 돌려준다. 가운데가 원점, 뒤가 벽(z 0) */
export function picture(w: number, h: number, art: Mat, frame: Mat, profile: P2[] = PROFILE.gilt, scale = 1) {
  const g = new THREE.Group();
  const back = box(w + 0.04, h + 0.04, 0.012, mat("#2a1d12"), 0, 0, 0.008);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), art);
  canvas.position.z = 0.015;
  canvas.receiveShadow = true;
  g.add(back, canvas, moulding(w, h, profile, frame, false, scale));
  return g;
}

/* ───────────── 문 ───────────── */

/**
 * 판넬이 들어간 나무 문짝. 왼쪽 아래(경첩 쪽 바닥)가 원점, 앞이 +z.
 * panels 는 [가운데 x, 가운데 y, 폭, 높이] (문 폭·높이에 대한 비율). 앞뒤 모두 같은 모양이다
 */
export function doorLeaf(w: number, h: number, d: number, wood: Mat, inset: Mat, panels: [number, number, number, number][] = DOOR_PANELS) {
  const g = new THREE.Group();
  g.add(box(w, h, d, wood, w / 2, h / 2, 0, 0.004));
  const edge = new Kit();
  const field = new Kit();
  for (const [cx, cy, pw, ph] of panels) {
    const x = cx * w;
    const y = cy * h;
    const a = pw * w;
    const b = ph * h;
    for (const s of [1, -1]) {
      const m = place(x, y, (d / 2 - 0.001) * s, s > 0 ? undefined : [0, Math.PI, 0]);
      edge.add(mouldingGeometry(a, b, PROFILE.bead), m);
      field.add(bevelBox(a - 0.05, b - 0.05, 0.016, true, 0.007), m);
    }
  }
  g.add(edge.mesh(wood), field.mesh(inset));
  return g;
}
export const DOOR_PANELS: [number, number, number, number][] = [
  [0.29, 0.72, 0.3, 0.4], [0.71, 0.72, 0.3, 0.4],
  [0.29, 0.27, 0.3, 0.3], [0.71, 0.27, 0.3, 0.3],
];

/**
 * 위가 둥근 두 짝 문의 한 짝 (세로 널빤지). side -1 = 왼쪽 문, 1 = 오른쪽 문.
 * 경첩 쪽 바닥이 원점이고 문 가운데는 x = ∓side·w 쪽이다. 곧은 부분 높이 h 위로 반지름 w 인 아치
 */
export function archLeaf(side: -1 | 1, w: number, h: number, depth: number, material: Mat, boards = 5) {
  const k = new Kit();
  const top = (x: number) => h + Math.sqrt(Math.max(0, w * w - (w - x) ** 2));
  const bw = w / boards;
  for (let i = 0; i < boards; i++) {
    const [x0, x1] = [i * bw + 0.0035, (i + 1) * bw - 0.0035];
    const s = new THREE.Shape();
    s.moveTo(-side * x0, 0);
    s.lineTo(-side * x1, 0);
    for (let j = 0; j <= 6; j++) {
      const x = x1 + ((x0 - x1) * j) / 6;
      s.lineTo(-side * x, top(x) - 0.004);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2 + 0.004);
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    const p = g.getAttribute("position");
    for (let j = 0; j < uv.count; j++) uv.setXY(j, p.getY(j) + i * 0.53, p.getX(j) + p.getZ(j) + i * 0.31);
    k.add(g);
  }
  k.box(w - 0.02, h * 0.98, depth * 0.5, -side * w * 0.5, h * 0.49, 0); // 널 사이가 비치지 않게
  return k.mesh(material);
}

/** 돌을 맞물려 쌓은 아치 문틀. 안쪽 반폭 w, 곧은 부분 높이 h */
export function stoneArch(w: number, h: number, wide: number, deep: number, color: string, n = 9) {
  const k = new Kit();
  const rnd = seeded(23);
  const tone = () => new THREE.Color().setScalar(0.84 + rnd() * 0.3);
  const rows = Math.max(1, Math.round(h / 0.26));
  for (const s of [-1, 1])
    for (let i = 0; i < rows; i++) {
      const bw = wide * (i % 2 ? 1 : 1.22);
      k.add(bevelBox(bw, h / rows - 0.007, deep, true, 0.012), place(s * (w + bw / 2), (h / rows) * (i + 0.5), 0), tone());
    }
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [(Math.PI * i) / n + 0.005, (Math.PI * (i + 1)) / n - 0.005];
    const key = i === (n - 1) / 2;
    const s = new THREE.Shape();
    const out = w + wide * (key ? 1.2 : 1);
    for (let j = 0; j <= 5; j++) s[j ? "lineTo" : "moveTo"](Math.cos(a0 + ((a1 - a0) * j) / 5) * (w + 0.008), h + Math.sin(a0 + ((a1 - a0) * j) / 5) * (w + 0.008));
    for (let j = 5; j >= 0; j--) s.lineTo(Math.cos(a0 + ((a1 - a0) * j) / 5) * out, h + Math.sin(a0 + ((a1 - a0) * j) / 5) * out);
    s.closePath();
    const d = deep * (key ? 1.15 : 1);
    k.add(new THREE.ExtrudeGeometry(s, { depth: d - 0.016, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 2 }).translate(0, 0, -deep / 2 + 0.008), null, tone());
  }
  return k.mesh(mat(color, { surface: "stone", vertexColors: true, roughness: 0.85 }));
}

/** 고리가 엇갈려 이어진 사슬. 원점에서 아래로 len 만큼 늘어진다 */
export function chain(len: number, metal: Mat, size = 0.014) {
  const k = new Kit();
  const step = size * 2.35;
  const n = Math.max(1, Math.floor(len / step));
  for (let i = 0; i < n; i++) k.add(new THREE.TorusGeometry(size, size * 0.26, 5, 10), new THREE.Matrix4().makeRotationY(i % 2 ? Math.PI / 2 : 0).premultiply(new THREE.Matrix4().makeScale(1, 1.45, 1)).setPosition(0, -step * (i + 0.5), 0));
  return k.mesh(metal);
}

/** 문·상자에 박는 둥근 못 머리들 */
export function rivets(points: V3[], r: number, metal: Mat) {
  const k = new Kit();
  for (const p of points) k.add(new THREE.SphereGeometry(r, 10, 6), place(...p));
  return k.mesh(metal);
}

/**
 * 뚜껑이 둥근 나무 궤짝. 바닥 가운데가 원점, 앞이 +z. lid 를 x 축으로 돌리면 뒤로 열린다.
 * straps 는 쇠띠를 두르는 x 자리들
 */
export function chest(w: number, h: number, d: number, wood: Mat, metal: Mat, o: { straps?: number[]; lining?: string; arch?: number } = {}) {
  const group = new THREE.Group();
  const t = 0.032;
  const foot = 0.022;
  const mid = foot + (h - foot) / 2;
  const body = new Kit();
  const rows = Math.max(2, Math.round(h / 0.14));
  const bh = (h - foot) / rows;
  for (let i = 0; i < rows; i++)
    for (const s of [-1, 1]) {
      const y = foot + bh * (i + 0.5);
      body.box(w, bh - 0.003, t, 0, y, s * (d / 2 - t / 2)).box(t, bh - 0.003, d - t * 2, s * (w / 2 - t / 2), y, 0);
    }
  body.box(w - t, 0.02, d - t, 0, foot + 0.01, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) body.box(0.07, 0.03, 0.07, x * (w / 2 - 0.045), 0.015, z * (d / 2 - 0.045));
  const straps = o.straps ?? [-w * 0.32, w * 0.32];
  const sw = Math.min(0.06, w * 0.065);
  const iron = new Kit();
  const nails: V3[] = [];
  for (const s of [-1, 1]) {
    for (const x of straps) {
      iron.box(sw, h - foot, 0.008, x, mid, s * (d / 2 + 0.003));
      if (s > 0) for (const y of [foot + 0.035, mid, h - 0.045]) nails.push([x, y, d / 2 + 0.008]);
    }
    for (const x of [-1, 1]) iron.box(0.042, h - foot, 0.008, x * (w / 2 - 0.019), mid, s * (d / 2 + 0.003)).box(0.008, h - foot, 0.042, x * (w / 2 + 0.003), mid, s * (d / 2 - 0.019));
    iron.box(w + 0.012, 0.024, 0.01, 0, h - 0.012, s * (d / 2 + 0.004)).box(0.01, 0.024, d, s * (w / 2 + 0.004), h - 0.012, 0);
    iron.add(new THREE.TorusGeometry(0.05, 0.0075, 8, 18, Math.PI), place(s * (w / 2 + 0.014), h * 0.62, 0, [Math.PI, Math.PI / 2, 0]));
    for (const z of [-0.05, 0.05]) iron.add(new THREE.SphereGeometry(0.013, 10, 8), place(s * (w / 2 + 0.01), h * 0.62, z));
  }
  group.add(body.mesh(wood), iron.mesh(metal), rivets(nails, 0.0085, metal));
  // 뚜껑
  const lid = new THREE.Group();
  lid.position.set(0, h, -d / 2);
  const squash = o.arch ?? 0.85;
  const arch = (r: number, len: number, x = 0) => {
    const c = new THREE.CylinderGeometry(r, r, len, 26, 1, true, 0, Math.PI);
    worldUv(c);
    return c.rotateZ(Math.PI / 2).scale(1, squash, 1).translate(x, 0, d / 2);
  };
  const shell = new Kit();
  shell.add(arch(d / 2, w));
  const band = new Kit();
  for (const s of [-1, 1]) {
    const end = new THREE.CircleGeometry(d / 2, 26, 0, Math.PI);
    worldUv(end);
    shell.add(end.rotateY((s * Math.PI) / 2).scale(1, squash, 1).translate((s * w) / 2, 0, d / 2));
    band.add(arch(d / 2 + 0.0055, 0.042, s * (w / 2 - 0.019)));
    band.box(w + 0.012, 0.024, 0.01, 0, 0.012, d / 2 + s * (d / 2 + 0.004)).box(0.01, 0.024, d, s * (w / 2 + 0.004), 0.012, d / 2);
  }
  const lidNails: V3[] = [];
  for (const x of straps) {
    band.add(arch(d / 2 + 0.0055, sw, x));
    for (const a of [0.5, 1.05, 1.6]) lidNails.push([x, Math.sin(a) * (d / 2 + 0.006) * squash, d / 2 + Math.cos(a) * (d / 2 + 0.006)]);
  }
  const inner = new THREE.Mesh(arch(d / 2 - 0.014, w - 0.02), mat(o.lining ?? "#6b2f35", { surface: "velvet", side: THREE.BackSide, roughness: 1 }));
  lid.add(shell.mesh(wood), band.mesh(metal), rivets(lidNails, 0.0085, metal), inner);
  group.add(lid);
  return { group, lid };
}

/** 문손잡이: 받침판 + 둥근 손잡이 + 열쇠 구멍. 문 앞면(z 0)에 붙인다 */
export function doorKnob(metal: Mat, keyhole = true) {
  const g = new THREE.Group();
  const plate = box(0.07, 0.2, 0.008, metal, 0, -0.03, 0.004, 0.0035);
  const neck = turned([[0.026, 0], [0.022, 0.006], [0.012, 0.012], [0.011, 0.034], [0.02, 0.04], [0.033, 0.052], [0.036, 0.064], [0.03, 0.077], [0.016, 0.084], [0, 0.086]], metal, 20);
  neck.rotation.x = Math.PI / 2;
  g.add(plate, neck);
  if (keyhole) {
    const dark = new THREE.MeshBasicMaterial({ color: "#0c0806" });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.009, 14), dark);
    hole.position.set(0, -0.075, 0.0085);
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.007, 0.022), dark);
    slot.position.set(0, -0.088, 0.0085);
    g.add(hole, slot);
  }
  return g;
}

/** 경첩 */
export function hinge(metal: Mat, size = 0.12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.09, size * 0.09, size, 10), metal);
  m.castShadow = true;
  return m;
}

/** 물레로 깎은 듯 둥근 물건 (다리·촛대·꽃병·손잡이). 점은 [반지름, 높이] 를 아래에서 위로 */
export function turned(points: P2[], material: Mat, seg = 24) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg);
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 물레로 깎은 다리 (높이 h, 굵기 r) */
export function turnedLeg(h: number, r: number, material: Mat) {
  const p: P2[] = [[0.5, 0], [0.62, 0.02], [0.62, 0.05], [0.45, 0.07], [0.5, 0.1], [0.82, 0.3], [0.95, 0.5], [0.78, 0.66], [0.5, 0.72], [0.7, 0.75], [0.7, 0.78], [0.52, 0.8], [0.9, 0.84], [1, 0.86], [1, 1]];
  return turned(p.map(([a, b]) => [a * r, b * h]), material, 18);
}

/** 위·오른쪽·아래·왼쪽 화살표가 새겨진 판 그림 (방향 자물쇠) */
export const arrowPad = (bg = "#f0d58e", ink = "#3a2414") =>
  canvasTexture(256, 256, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = ink;
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(128, 128);
      g.rotate((i * Math.PI) / 2);
      g.beginPath();
      for (const [x, y] of [[0, -104], [34, -58], [12, -58], [12, -22], [-12, -22], [-12, -58], [-34, -58]]) g.lineTo(x, y);
      g.fill();
      g.restore();
    }
    g.beginPath();
    g.arc(128, 128, 15, 0, 7);
    g.fill();
  });

/** 글자 바퀴가 나란히 든 자물쇠 판. 글자 칸 높이가 h, 가운데가 원점, 앞이 +z */
export function dialWheels(chars: string[], h: number, metal: Mat, o: { paper?: string; ink?: string; gap?: string } = {}) {
  const [H, C, G] = [192, 140, 12];
  const [W, T] = [chars.length * C + (chars.length + 1) * G, H + G * 2];
  const tex = canvasTexture(W, T, (c) => {
    c.fillStyle = o.gap ?? "#3a2a14";
    c.fillRect(0, 0, W, T);
    chars.forEach((ch, i) => {
      const x = G + i * (C + G);
      c.fillStyle = o.paper ?? "#fbf4e0";
      c.fillRect(x, G, C, H);
      // 둥근 바퀴처럼 위아래가 어둡다
      const f = c.createLinearGradient(0, G, 0, G + H);
      for (const [t, a] of [[0, 0.5], [0.28, 0], [0.72, 0], [1, 0.5]]) f.addColorStop(t, `rgba(30,20,20,${a})`);
      c.fillStyle = f;
      c.fillRect(x, G, C, H);
      c.fillStyle = o.ink ?? "#2a1c0c";
      c.font = "bold 124px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(ch, x + C / 2, G + H / 2 + 8);
    });
  });
  const w = (h * W) / T;
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: tex, roughness: 0.4 }));
  face.position.z = h * 0.2 + 0.0012;
  g.add(box(w + h * 0.24, h * 1.24, h * 0.4, metal, 0, 0, 0, h * 0.07), face);
  return g;
}

/** 가슴 위쪽만 있는 조각상. 발치가 원점이고 높이는 약 0.5 (모자를 쓰면 0.62) */
export function bustFigure(material: Mat, o: { hat?: boolean } = {}) {
  const k = new Kit();
  const lump = (r: number, x: number, y: number, z: number, s: V3 = [1, 1, 1], rot?: V3) => k.add(new THREE.SphereGeometry(r, 26, 18), place(x, y, z, rot).multiply(new THREE.Matrix4().makeScale(...s)));
  const lathe = (p: P2[], m: THREE.Matrix4 | null = null, seg = 30) => k.add(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);
  lathe([[0, 0], [0.1, 0], [0.105, 0.012], [0.085, 0.03], [0.075, 0.045], [0.1, 0.065]]);
  // 어깨 · 목
  lump(0.17, 0, 0.135, 0, [1.18, 0.58, 0.74]);
  for (const s of [-1, 1]) lump(0.1, s * 0.12, 0.13, 0, [0.9, 0.72, 0.85]);
  k.add(new THREE.CylinderGeometry(0.052, 0.075, 0.15, 26), place(0, 0.225, 0, [0.08, 0, 0]));
  // 머리: 얼굴 · 턱 · 코 · 눈두덩 · 입술
  lump(0.1, 0, 0.375, 0.004, [0.88, 1.1, 1]);
  lump(0.06, 0, 0.305, 0.034, [0.88, 0.86, 0.86]);
  k.add(new THREE.ConeGeometry(0.017, 0.06, 14), place(0, 0.356, 0.108, [-0.26, 0, 0]).multiply(new THREE.Matrix4().makeScale(0.85, 1, 0.9)));
  lump(0.0135, 0, 0.333, 0.113, [1.1, 0.75, 0.8]);
  for (const s of [-1, 1]) {
    lump(0.02, s * 0.037, 0.373, 0.083, [1.15, 0.62, 0.6]);
    lump(0.026, s * 0.036, 0.4, 0.084, [1.25, 0.3, 0.55], [0, 0, -s * 0.12]);
    lump(0.02, s * 0.089, 0.362, 0, [0.5, 1.25, 0.85]);
    lump(0.03, s * 0.045, 0.33, 0.062, [1, 0.95, 0.8]);
  }
  if (o.hat) {
    // 씩 웃는 입과 콧수염, 옷깃과 나비넥타이, 높은 모자
    k.add(pipe([[-0.036, 0.317, 0.08], [-0.018, 0.303, 0.096], [0, 0.299, 0.1], [0.018, 0.303, 0.096], [0.036, 0.317, 0.08]], 0.0055, 20, 8));
    for (const s of [-1, 1]) {
      k.add(pipe([[0, 0.322, 0.114], [s * 0.022, 0.32, 0.108], [s * 0.046, 0.327, 0.09], [s * 0.056, 0.341, 0.08]], 0.0065, 18, 8));
      k.add(new THREE.ConeGeometry(0.032, 0.06, 16), place(s * 0.03, 0.19, 0.118, [0, 0, s * 1.571]).multiply(new THREE.Matrix4().makeScale(1, 1, 0.5)));
      lump(0.05, s * 0.05, 0.205, 0.07, [0.7, 0.9, 0.5], [0, 0, s * 0.5]);
    }
    lump(0.0135, 0, 0.19, 0.126);
    for (const y of [0.15, 0.115]) lump(0.0085, 0, y, 0.128 + (0.15 - y) * 0.12);
    lathe([[0.092, 0.452], [0.152, 0.446], [0.158, 0.452], [0.152, 0.458], [0.1, 0.462], [0.098, 0.48], [0.101, 0.486], [0.101, 0.5], [0.096, 0.506], [0.1, 0.59], [0.106, 0.604], [0.1, 0.61], [0, 0.61]], new THREE.Matrix4().makeRotationZ(-0.07).setPosition(0.03, -0.002, 0), 40);
  } else {
    lump(0.015, 0, 0.309, 0.09, [1.5, 0.36, 0.6]);
    lump(0.014, 0, 0.3, 0.088, [1.25, 0.42, 0.6]);
    // 곱슬머리
    const curl = seeded(8);
    for (let i = 0; i < 74; i++) {
      const y = 1 - (i / 74) * 1.35;
      const a = i * 2.39996;
      const s = Math.sqrt(Math.max(0, 1 - y * y));
      const [cx, cz] = [Math.cos(a) * s, Math.sin(a) * s];
      if (cz > 0.42 && y < 0.62) continue; // 얼굴 자리
      lump(0.02 + curl() * 0.009, cx * 0.094, 0.385 + y * 0.108, cz * 0.1 - 0.006, [1, 0.85, 1]);
    }
  }
  return k.mesh(material);
}

/* ───────────── 책 ───────────── */

const BOOK_TONES = ["#6b4a2f", "#7a5a3a", "#4e3b2a", "#8a6b48", "#5a3e2b", "#3f4a3a", "#5b2f2f", "#34435a", "#6e5a33"];
/**
 * 책을 한 줄로 꽂는다. 등이 +z 를 보고, 뒤쪽이 z 에 닿는다. 책등은 둥글고 금줄과 이름표가 있다.
 * 모두 한 덩어리라 백 권을 꽂아도 한 번에 그려진다
 */
export function books(x0: number, x1: number, y: number, z: number, o: { seed?: number; tones?: string[]; max?: number; depth?: number } = {}) {
  const rnd = seeded((o.seed ?? 1) * 7919);
  const tones = o.tones ?? BOOK_TONES;
  const max = o.max ?? 0.46;
  const k = new Kit();
  let x = x0;
  let last = -1;
  while (x < x1 - 0.03) {
    const w = 0.028 + rnd() * 0.05;
    if (x + w > x1) break;
    const h = max * (0.68 + rnd() * 0.32);
    const d = (o.depth ?? 0.24) * (0.82 + rnd() * 0.18);
    let t = Math.floor(rnd() * tones.length);
    if (t === last) t = (t + 1) % tones.length;
    last = t;
    const tone = new THREE.Color(tones[t]).multiplyScalar(0.85 + rnd() * 0.4);
    const lean = rnd() < 0.08 && x + w + h * 0.16 < x1 ? 0.14 : 0;
    const m = place(x + w / 2 + (lean ? h * 0.08 : 0), y + h / 2, z, lean ? [0, 0, -lean] : undefined);
    book(k, w, h, d, tone, rnd, m);
    x += w + 0.002 + (lean ? h * 0.15 : 0) + (rnd() < 0.05 ? 0.03 : 0);
  }
  return k.mesh(mat("#ffffff", { surface: "leather", vertexColors: true, roughness: 0.62 }));
}

function book(k: Kit, w: number, h: number, d: number, tone: THREE.Color, rnd: () => number, m: THREE.Matrix4) {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, c: THREE.ColorRepresentation) => k.add(g, m.clone().multiply(place(x, y, z)), c);
  const spine = d / 2;
  at(bevelBox(w, h, d - 0.012, true, 0.0025), 0, 0, d / 2 - 0.006, tone);
  // 둥근 책등
  const g = new THREE.CylinderGeometry(w / 2, w / 2, h, 8, 1, true, -Math.PI / 2, Math.PI);
  g.scale(1, 1, 0.42);
  g.computeVertexNormals();
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  at(g, 0, 0, d - 0.012, tone);
  // 종이 부분 (위에서 보이는 밝은 면)
  at(bevelBox(w - 0.008, 0.004, d - 0.026, true), 0, h / 2 + 0.0005, spine - 0.004, "#d8c8a2");
  // 금줄
  const gold = rnd() < 0.75 ? "#c89b45" : "#2a1b10";
  const bands = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < bands; i++) {
    const y = -h / 2 + h * (0.1 + (0.8 * i) / Math.max(1, bands - 1));
    const b = new THREE.CylinderGeometry(w / 2 + 0.0012, w / 2 + 0.0012, 0.005 + rnd() * 0.004, 8, 1, true, -Math.PI / 2, Math.PI);
    b.scale(1, 1, 0.44);
    at(b, 0, y, d - 0.0118, gold);
  }
  if (w > 0.045 && rnd() < 0.6) {
    const c = new THREE.CylinderGeometry(w / 2 + 0.0008, w / 2 + 0.0008, h * 0.13, 8, 1, true, -0.95, 1.9);
    c.scale(1, 1, 0.43);
    at(c, 0, h * 0.24, d - 0.0118, rnd() < 0.5 ? "#7a1f1a" : "#d8c08a");
  }
}

/** 눕혀 쌓은 책 몇 권 */
export function bookPile(n: number, seed = 1, tones = BOOK_TONES) {
  const rnd = seeded(seed * 311);
  const k = new Kit();
  let y = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.03 + rnd() * 0.022;
    const m = place(0, y + w / 2, 0, [Math.PI / 2 - Math.PI / 2, (rnd() - 0.5) * 0.5, 0]).multiply(place(0, 0, -0.1, [0, 0, Math.PI / 2]));
    book(k, w, 0.24 + rnd() * 0.05, 0.18, new THREE.Color(tones[Math.floor(rnd() * tones.length)]), rnd, m);
    y += w;
  }
  return k.mesh(mat("#ffffff", { surface: "leather", vertexColors: true, roughness: 0.62 }));
}

/* ───────────── 식물 ───────────── */

/** 잎 한 장. 밑동이 원점, +y 로 자라며 끝이 +z 쪽으로 휜다 */
export function leafGeometry(len: number, wide: number, bend: number, fold = 0.25, shape: "oval" | "long" | "heart" = "oval") {
  const n = shape === "long" ? 6 : 5;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = wide * (shape === "long" ? Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.7 : shape === "heart" ? Math.sin(Math.PI * Math.pow(t, 0.55)) ** 0.8 : Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.85);
    const a = bend * t;
    const y = (bend ? Math.sin(a) / bend : t) * len;
    const z = (bend ? (1 - Math.cos(a)) / bend : 0) * len;
    for (const s of [-1, 0, 1]) {
      const lift = Math.abs(s) * w * fold;
      pos.push((s * w) / 2, y - Math.sin(a) * lift * 0, z - Math.cos(a) * -lift);
      uv.push(0.5 + s * 0.5, t);
    }
  }
  for (let i = 0; i < n; i++)
    for (const s of [0, 1]) {
      const a = i * 3 + s;
      idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const leafMat = () => mat("#ffffff", { surface: "leaf", vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 });
const vary = (tones: string[], rnd: () => number) => new THREE.Color(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(0.8 + rnd() * 0.45);
export const GREENS = ["#3d7a3a", "#4f8f42", "#2f6a38", "#5c9a48"];

/** 잎이 무성한 떨기. 반지름 r 인 둥근 덩어리를 잎으로 채운다. 밑동이 원점 */
export function bush(r: number, o: { leaves?: number; size?: number; tones?: string[]; seed?: number; squash?: number; shape?: "oval" | "long" | "heart" } = {}) {
  const rnd = seeded((o.seed ?? 1) * 131);
  const k = new Kit();
  const n = o.leaves ?? 90;
  const size = o.size ?? r * 0.42;
  const tones = o.tones ?? GREENS;
  const up = new THREE.Vector3(0, 1, 0);
  // 잎 사이로 뒤가 비치지 않게 속을 어두운 덩어리로 채운다
  const core = new THREE.IcosahedronGeometry(r * 0.74, 2);
  const cp = core.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    const lump = 1 + 0.12 * Math.sin(x * 9 / r + 1) * Math.sin(y * 8 / r) + 0.08 * Math.sin(z * 13 / r);
    cp.setXYZ(i, x * lump, y * lump * (o.squash ?? 1) + r * (o.squash ?? 1), z * lump);
    // 면마다 각져 보이지 않게 가운데에서 바깥을 보는 결로 (아래쪽일수록 그늘진다)
    const len = Math.hypot(x, y, z) || 1;
    core.getAttribute("normal").setXYZ(i, x / len, y / len, z / len);
  }
  k.add(core, null, new THREE.Color(tones[0]).multiplyScalar(0.58));
  for (let i = 0; i < n; i++) {
    // 공 겉면에 고르게 (황금각), 안쪽에도 조금
    const y = 1 - ((i + 0.5) / n) * 1.7;
    const a = i * 2.39996 + rnd() * 0.5;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    const depth = 0.55 + 0.45 * Math.sqrt(rnd());
    const dir = new THREE.Vector3(Math.cos(a) * s, y * 0.9 + 0.25, Math.sin(a) * s).normalize();
    const p = new THREE.Vector3(Math.cos(a) * s, y * (o.squash ?? 1), Math.sin(a) * s).multiplyScalar(r * depth);
    p.y += r * (o.squash ?? 1);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.28));
    const len = size * (0.75 + rnd() * 0.5);
    const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
    k.add(leafGeometry(len, len * (o.shape === "long" ? 0.24 : 0.52), 0.5 + rnd() * 0.7, 0.2, o.shape), m, vary(tones, rnd).multiplyScalar(0.62 + 0.38 * depth));
  }
  return k.mesh(leafMat());
}

/** 가운데에서 부채처럼 펼쳐지는 긴 잎 (고사리·난초·야자). 밑동이 원점 */
export function fronds(o: { count?: number; len?: number; width?: number; tones?: string[]; seed?: number; spread?: number; feather?: boolean } = {}) {
  const rnd = seeded((o.seed ?? 1) * 577);
  const k = new Kit();
  const n = o.count ?? 16;
  const tones = o.tones ?? GREENS;
  for (let i = 0; i < n; i++) {
    const a = (i * 2.39996) % 6.283;
    const ring = i / n;
    const tilt = (o.spread ?? 1) * (0.15 + ring * 0.85) + (rnd() - 0.5) * 0.15;
    const len = (o.len ?? 0.6) * (0.75 + rnd() * 0.35);
    const root = place(0, 0, 0, [0, a, 0]).multiply(place(0, 0, 0.01, [tilt, 0, 0]));
    const bend = 0.7 + rnd() * 0.6;
    const c = vary(tones, rnd);
    if (!o.feather) {
      k.add(leafGeometry(len, o.width ?? 0.07, bend, 0.3, "long"), root, c);
      continue;
    }
    // 고사리: 휘어진 줄기 양쪽으로 작은 잎
    const steps = 11;
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const ang = bend * t;
      const y = (Math.sin(ang) / bend) * len;
      const z = ((1 - Math.cos(ang)) / bend) * len;
      const l = len * 0.27 * Math.sin(Math.PI * (0.18 + t * 0.8)) + 0.012;
      for (const s of [-1, 1]) k.add(leafGeometry(l, l * 0.36, 0.5, 0.15, "long"), root.clone().multiply(place(0, y, z, [ang, 0, 0])).multiply(place(0, 0, 0, [0.25, 0, -s * 1.15])), c);
    }
  }
  return k.mesh(leafMat());
}

/** 덩굴. 점들을 잇는 줄기를 따라 잎이 어긋나게 달린다 */
export function vine(points: [number, number, number][], o: { leaves?: number; size?: number; tones?: string[]; seed?: number; thick?: number } = {}) {
  const rnd = seeded((o.seed ?? 1) * 401);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const k = new Kit();
  const n = o.leaves ?? Math.round(curve.getLength() * 22);
  const tones = o.tones ?? GREENS;
  k.add(new THREE.TubeGeometry(curve, Math.max(6, points.length * 5), o.thick ?? 0.005, 5), null, "#5a7a3c");
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + rnd() * 0.8) / n);
    const a = i * 2.39996 + rnd();
    const dir = new THREE.Vector3(Math.cos(a), -0.35 + rnd() * 0.5, Math.sin(a)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.28));
    const len = (o.size ?? 0.09) * (0.7 + rnd() * 0.6);
    k.add(leafGeometry(len, len * 0.72, 0.6, 0.15, "heart"), new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)), vary(tones, rnd));
  }
  return k.mesh(leafMat());
}

/** 줄에 매단 걸이 화분. 매단 자리가 원점, 줄 길이 drop */
export function hangingBasket(r: number, drop: number, o: { seed?: number; trail?: number; tones?: string[] } = {}) {
  const g = new THREE.Group();
  const seed = o.seed ?? 1;
  const rnd = seeded(seed * 53);
  const bowl = turned([[0, 0], [r * 0.45, r * 0.06], [r * 0.8, r * 0.34], [r, r * 0.8], [r * 1.05, r * 0.86], [r * 1.02, r * 0.94], [r * 0.9, r * 0.92]], mat("#a9814f", { surface: "rope", roughness: 0.95 }), 24);
  bowl.position.y = -drop;
  const ropes = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed;
    const foot = new THREE.Vector3(Math.cos(a) * r, -drop + r * 0.9, Math.sin(a) * r);
    ropes.add(new THREE.TubeGeometry(new THREE.LineCurve3(foot, new THREE.Vector3(0, 0, 0)), 1, 0.004, 5));
  }
  const top = bush(r * 0.95, { leaves: 60, size: r * 0.62, seed, squash: 0.62, tones: o.tones });
  top.position.y = -drop + r * 0.6;
  g.add(bowl, ropes.mesh(mat("#8a6f4a", { surface: "rope", roughness: 1 })), top);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd();
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const l = (o.trail ?? 0.5) * (0.5 + rnd() * 0.7);
    const y = -drop + r;
    g.add(vine([[c * r * 0.7, y, s * r * 0.7], [c * r * 1.12, y + 0.01, s * r * 1.12], [c * r * 1.3, y - l * 0.45, s * r * 1.3], [c * r * 1.22, y - l, s * r * 1.22]], { seed: seed * 10 + i, size: r * 0.4, tones: o.tones, thick: 0.003 }));
  }
  return g;
}

/** 큰 잎이 줄기 끝에 달린 화초. 밑동이 원점 */
export function broadleaf(o: { count?: number; height?: number; size?: number; tones?: string[]; seed?: number } = {}) {
  const rnd = seeded((o.seed ?? 1) * 211);
  const g = new THREE.Group();
  const leaves = new Kit();
  const stems = new Kit();
  const n = o.count ?? 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.4;
    const h = (o.height ?? 0.7) * (0.45 + 0.55 * rnd());
    const out = 0.1 + (1 - h / (o.height ?? 0.7)) * 0.3 + rnd() * 0.08;
    const tip = new THREE.Vector3(Math.cos(a) * out, h, Math.sin(a) * out);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02), new THREE.Vector3(tip.x * 0.25, h * 0.65, tip.z * 0.25), tip);
    stems.add(new THREE.TubeGeometry(curve, 6, 0.006, 5));
    const len = (o.size ?? 0.26) * (0.75 + rnd() * 0.45);
    const m = new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(tip).multiply(place(0, 0, 0, [0.95 + rnd() * 0.4, 0, (rnd() - 0.5) * 0.4]));
    leaves.add(leafGeometry(len, len * 0.62, 0.7, 0.16, "heart"), m, vary(o.tones ?? GREENS, rnd));
  }
  g.add(stems.mesh(mat("#4d7a3a", { roughness: 0.7 })), leaves.mesh(leafMat()));
  return g;
}

/** 흙이 담긴 화분. r = 입구 반지름, h = 높이. 흙 높이는 h * 0.9 */
export function pot(r: number, h: number, color = "#b0603a") {
  const g = new THREE.Group();
  const b = r * 0.72;
  g.add(turned([[0, 0], [b * 0.96, 0], [b, h * 0.02], [r * 0.95, h * 0.8], [r * 0.96, h * 0.81], [r * 1.05, h * 0.83], [r * 1.07, h * 0.97], [r * 1.04, h], [r * 0.93, h], [r * 0.9, h * 0.88]], mat(color, { surface: "clay", roughness: 0.85 }), 28));
  const soil = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 24), mat("#4a3524", { surface: "soil", roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = h * 0.9;
  soil.receiveShadow = true;
  g.add(soil);
  return g;
}

/* ───────────── 천 ───────────── */

/** 주름 잡힌 커튼. 위 가운데가 원점, 아래로 h 만큼. 앞이 +z. gather 는 아래로 갈수록 모이는 정도 */
export function drape(w: number, h: number, material: Mat, o: { folds?: number; depth?: number; seed?: number; gather?: number } = {}) {
  const folds = o.folds ?? Math.max(3, Math.round(w / 0.13));
  const cols = folds * 8;
  const rows = 8;
  const rnd = seeded((o.seed ?? 1) * 97);
  const wob = Array.from({ length: folds + 1 }, () => [rnd(), rnd()]);
  const g = new THREE.PlaneGeometry(w, h, cols, rows);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i);
    const t = 1 - uv.getY(i); // 위 0 → 아래 1
    const f = u * folds;
    const a = wob[Math.min(folds, Math.floor(f))];
    const depth = (o.depth ?? 0.045) * (0.55 + 0.45 * t) * (0.7 + 0.6 * a[0]);
    const x = (u - 0.5) * w * (1 - (o.gather ?? 0) * Math.sin(Math.PI * Math.min(1, t * 1.25)) * 0.5) + Math.sin(t * 5 + a[1] * 6) * 0.006;
    p.setXYZ(i, x, -t * h, Math.sin(f * Math.PI * 2 + a[1] * 0.8) * depth);
    uv.setXY(i, u * w * 1.6, uv.getY(i) * h);
  }
  g.computeVertexNormals();
  g.userData.worldUv = true;
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 두 끝을 매달아 가운데가 둥글게 처지는 막(장식 커튼). 위 가운데가 원점, 앞이 +z. trim 은 아랫단 술 */
export function swag(w: number, drop: number, material: Mat, trim?: Mat) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, 1, 24, 14);
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const low = (u: number) => 0.24 + 0.76 * Math.sin(Math.PI * u) ** 0.85;
  const at = (u: number, t: number): V3 => {
    const s = low(u);
    // 위아래로 모인 주름이 가운데에서 가장 깊다
    const fold = Math.abs(Math.sin(t * Math.PI * 4.5)) ** 0.7;
    return [(u - 0.5) * w * (1 - 0.06 * t * (1 - s)), -t * drop * s, 0.012 + (0.02 + fold * 0.03) * s];
  };
  for (let i = 0; i < p.count; i++) {
    const [u, t] = [uv.getX(i), 1 - uv.getY(i)];
    p.setXYZ(i, ...at(u, t));
    uv.setXY(i, u * w, t * drop);
  }
  geo.computeVertexNormals();
  geo.userData.worldUv = true;
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  if (trim) {
    const k = new Kit();
    k.add(pipe(Array.from({ length: 13 }, (_, i) => at(i / 12, 1)), 0.0075, 36, 7));
    const n = Math.round(w / 0.021);
    for (let i = 0; i <= n; i++) {
      const [x, y, z] = at(i / n, 1);
      k.add(rod([x, y, z], [x, y - 0.036, z + 0.003], 0.0042, 0.0052, 5));
    }
    g.add(k.mesh(trim));
  }
  return g;
}

/** 무늬 깔개. 가운데가 원점, 바닥에 눕혀져 있다. draw 는 512×(512·d/w) 캔버스에 무늬를 그린다 */
export function rug(w: number, d: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { fringe?: string; round?: boolean } = {}) {
  const g = new THREE.Group();
  const W = 512;
  const H = Math.round((512 * d) / w);
  const top = printed(canvasTexture(W, H, (c) => draw(c, W, H)), [w, d], { weave: 0.011, relief: 0.4, roughness: 0.95, bump: 0.8 });
  const m = new THREE.Mesh(o.round ? new THREE.CircleGeometry(w / 2, 56) : new THREE.PlaneGeometry(w, d), top);
  if (o.round) m.scale.y = d / w;
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.receiveShadow = true;
  const side = o.round
    ? new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.012, 56, 1, true), mat(o.fringe ?? "#8a6a3a", { surface: "cloth", roughness: 1 }))
    : box(w, 0.012, d, mat(o.fringe ?? "#8a6a3a", { surface: "cloth", roughness: 1 }), 0, 0.0055, 0, 0.003);
  if (o.round) {
    side.scale.z = d / w;
    side.position.y = 0.006;
  }
  g.add(side, m);
  if (o.fringe && !o.round) {
    const k = new Kit();
    const n = Math.round(d / 0.028);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) k.box(0.055, 0.004, 0.009, s * (w / 2 + 0.024), 0.004, -d / 2 + (d * (i + 0.5)) / n, undefined, [0, Math.sin(i * 12.9) * 0.16, 0]);
    g.add(k.mesh(mat(o.fringe, { surface: "rope", roughness: 1 })));
  }
  return g;
}

/** 고풍스러운 깔개 무늬 (rug 의 draw 로 쓴다) */
export function orientalRug(base: string, accent: string, gold: string, dark: string) {
  return (g: CanvasRenderingContext2D, W: number, H: number) => {
    const u = Math.min(W, H) / 100;
    g.fillStyle = dark;
    g.fillRect(0, 0, W, H);
    const frame = (m: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(m * u, m * u, W - 2 * m * u, H - 2 * m * u);
    };
    frame(2, gold);
    frame(3.4, base);
    frame(13, gold);
    frame(14.2, accent);
    frame(18, gold);
    frame(19.2, base);
    const diamond = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x, y - r);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r, y);
      g.fill();
    };
    const flower = (x: number, y: number, r: number) => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.fillStyle = k % 2 ? accent : gold;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, r * 0.2, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = dark;
      g.beginPath();
      g.arc(x, y, r * 0.22, 0, Math.PI * 2);
      g.fill();
    };
    const nx = Math.round(W / (11 * u));
    for (let i = 0; i <= nx; i++) for (const y of [8.3 * u, H - 8.3 * u]) (i % 2 ? flower : (x: number, yy: number) => diamond(x, yy, 3.2 * u, gold))(8.3 * u + ((W - 16.6 * u) * i) / nx, y, 3.8 * u);
    const ny = Math.round(H / (11 * u));
    for (let i = 1; i < ny; i++) for (const x of [8.3 * u, W - 8.3 * u]) (i % 2 ? flower : (xx: number, yy: number) => diamond(xx, yy, 3.2 * u, gold))(x, 8.3 * u + ((H - 16.6 * u) * i) / ny, 3.8 * u);
    // 가운데 무늬
    const step = 13 * u;
    for (let y = 30 * u, r = 0; y < H - 26 * u; y += step, r++) for (let x = 30 * u + (r % 2) * step * 0.5; x < W - 26 * u; x += step) diamond(x, y, 2 * u, r % 2 ? gold : accent);
    const cx = W / 2;
    const cy = H / 2;
    for (const [r, c] of [[24, dark], [22.5, gold], [21, accent], [15, gold], [13.8, base]] as [number, string][]) {
      g.fillStyle = c;
      g.beginPath();
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const q = r * u * (1 + 0.09 * Math.cos(a * 8));
        const [x, y] = [cx + Math.cos(a) * q * (W > H ? 1.35 : 1), cy + Math.sin(a) * q];
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.fill();
    }
    flower(cx, cy, 11 * u);
  };
}

/* ───────────── 불빛 ───────────── */

/** 촛불 불꽃. 심지 밑이 원점. 돌려준 그룹의 tick(t) 을 부르면 하늘거린다. color = 둘레 빛, body = 불꽃 */
export function flame(size = 1, color = "#ffb347", body = "#ffd27a") {
  const g = new THREE.Group();
  const shape: P2[] = [[0, 0], [0.006, 0.004], [0.0095, 0.014], [0.008, 0.027], [0.004, 0.041], [0, 0.052]];
  const outer = new THREE.Mesh(new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r, y)), 12), new THREE.MeshBasicMaterial({ color: body, transparent: true, opacity: 0.92 }));
  const core = new THREE.Mesh(new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r * 0.5, y * 0.6 + 0.004)), 10), new THREE.MeshBasicMaterial({ color: "#fffbe6" }));
  const glow = halo(color, 0.42, 0.5);
  glow.position.y = 0.024;
  g.add(outer, core, glow);
  g.scale.setScalar(size);
  for (const m of [outer, core]) m.userData.noPick = true;
  const seed = Math.random() * 50;
  g.userData.tick = (t: number) => {
    const k = Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 17.3 + seed * 2) * 0.3;
    outer.scale.set(1 - k * 0.07, 1 + k * 0.13, 1 - k * 0.07);
    outer.rotation.z = Math.sin(t * 3.1 + seed) * 0.07;
    glow.material.opacity = 0.46 + k * 0.05;
  };
  return g;
}
