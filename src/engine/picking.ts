/**
 * 누른 물건 찾기.
 *
 * three.js 는 화면을 누를 때마다 물건의 세모를 하나하나 다 맞춰 본다. 모양이 자세한 방에서는 세모가 십만 개를 넘어서
 * 휴대폰이 굼떠지므로, 세모를 상자로 묶고 그 상자를 또 큰 상자로 묶어 둔다 (BVH).
 * 눈길이 지나가지 않는 상자는 안에 든 세모를 통째로 건너뛴다.
 */
import * as THREE from "three";

/** 맨 안쪽 상자 하나에 넣는 세모 수 */
const LEAF = 6;

interface Tree {
  /** 이 나무를 만들 때의 모양. 모양이 바뀌면 다시 만든다 */
  version: number;
  pos: ArrayLike<number>;
  idx: ArrayLike<number> | null;
  /** 상자마다 여섯 값: 가장 작은 x y z, 가장 큰 x y z */
  box: Float32Array;
  /** 세모가 든 상자면 첫 세모 자리, 아니면 오른쪽 상자 번호 (왼쪽 상자는 바로 다음 번호) */
  link: Int32Array;
  /** 든 세모 수 (0 이면 상자만 들었다) */
  size: Uint8Array;
  tri: Uint32Array;
}

const trees = new WeakMap<THREE.BufferGeometry, Tree>();

function treeOf(geo: THREE.BufferGeometry): Tree | null {
  const at = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!at?.isBufferAttribute || at.itemSize !== 3 || at.normalized) return null;
  const version = at.version + (geo.index?.version ?? 0);
  const old = trees.get(geo);
  if (old && old.version === version && old.pos === at.array) return old;

  const pos = at.array;
  const idx = geo.index?.array ?? null;
  const n = Math.floor((idx ? idx.length : at.count) / 3);
  const lo = new Float32Array(n * 3);
  const hi = new Float32Array(n * 3);
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const a = pos[(idx ? idx[t * 3] : t * 3) * 3 + k];
      const b = pos[(idx ? idx[t * 3 + 1] : t * 3 + 1) * 3 + k];
      const c = pos[(idx ? idx[t * 3 + 2] : t * 3 + 2) * 3 + k];
      lo[t * 3 + k] = Math.min(a, b, c);
      hi[t * 3 + k] = Math.max(a, b, c);
    }
  const tri = Uint32Array.from({ length: n }, (_, i) => i);
  const box: number[] = [];
  const link: number[] = [];
  const size: number[] = [];
  const grow = (from: number, to: number): number => {
    const me = link.length;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const mid = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; // 세모 가운데들이 퍼진 넓이 (두 배 값)
    for (let i = from; i < to; i++)
      for (let k = 0, t = tri[i] * 3; k < 3; k++) {
        const l = lo[t + k];
        const h = hi[t + k];
        if (l < b[k]) b[k] = l;
        if (h > b[k + 3]) b[k + 3] = h;
        if (l + h < mid[k]) mid[k] = l + h;
        if (l + h > mid[k + 3]) mid[k + 3] = l + h;
      }
    // 종이처럼 납작한 상자도 놓치지 않게 아주 조금 부풀린다
    box.push(b[0] - 1e-4, b[1] - 1e-4, b[2] - 1e-4, b[3] + 1e-4, b[4] + 1e-4, b[5] + 1e-4);
    link.push(from);
    size.push(to - from);
    if (to - from <= LEAF) return me;
    let k = 0;
    for (const a of [1, 2]) if (mid[a + 3] - mid[a] > mid[k + 3] - mid[k]) k = a;
    const cut = (mid[k] + mid[k + 3]) / 2;
    let a = from;
    for (let z = to - 1; a <= z; ) {
      const t = tri[a];
      if (lo[t * 3 + k] + hi[t * 3 + k] < cut) a++;
      else {
        tri[a] = tri[z];
        tri[z--] = t;
      }
    }
    if (a === from || a === to) a = (from + to) >> 1; // 가운데가 모두 같은 자리면 그냥 반으로
    size[me] = 0;
    grow(from, a);
    link[me] = grow(a, to);
    return me;
  };
  if (n) grow(0, n);
  const made: Tree = { version, pos, idx, box: new Float32Array(box), link: new Int32Array(link), size: new Uint8Array(size), tri };
  trees.set(geo, made);
  return made;
}

const inv = new THREE.Matrix4();
const at = new THREE.Matrix4();
const o = new THREE.Vector3();
const d = new THREE.Vector3();
const ball = new THREE.Sphere();
const stack: number[] = [];

/** 눈길(ray)이 이 모양에 처음 닿는 거리. best 보다 멀거나 안 닿으면 best 를 그대로 돌려준다 */
function reach(tree: Tree, world: THREE.Matrix4, side: THREE.Side, ray: THREE.Ray, best: number): number {
  const { pos, idx, box, link, size, tri } = tree;
  if (!link.length) return best;
  inv.copy(world).invert();
  o.copy(ray.origin).applyMatrix4(inv);
  // 길이를 1 로 맞추지 않으면 물건 안에서 잰 거리가 그대로 방에서의 거리가 된다
  const e = inv.elements;
  const { x, y, z } = ray.direction;
  d.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z);
  const ix = 1 / (d.x || 1e-30);
  const iy = 1 / (d.y || 1e-30);
  const iz = 1 / (d.z || 1e-30);
  stack.length = 0;
  stack.push(0);
  while (stack.length) {
    const me = stack.pop()!;
    const b = me * 6;
    const x1 = (box[b] - o.x) * ix;
    const x2 = (box[b + 3] - o.x) * ix;
    const y1 = (box[b + 1] - o.y) * iy;
    const y2 = (box[b + 4] - o.y) * iy;
    const z1 = (box[b + 2] - o.z) * iz;
    const z2 = (box[b + 5] - o.z) * iz;
    const enter = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2), 0);
    const leave = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
    if (enter > leave || enter >= best) continue;
    if (!size[me]) {
      stack.push(link[me], me + 1);
      continue;
    }
    for (let q = link[me], end = q + size[me]; q < end; q++) {
      const t = tri[q] * 3;
      let a = (idx ? idx[t] : t) * 3;
      const m = (idx ? idx[t + 1] : t + 1) * 3;
      let c = (idx ? idx[t + 2] : t + 2) * 3;
      if (side === THREE.BackSide) [a, c] = [c, a];
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2]; // prettier-ignore
      const ux = pos[m] - ax, uy = pos[m + 1] - ay, uz = pos[m + 2] - az; // prettier-ignore
      const vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az; // prettier-ignore
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // prettier-ignore
      let dn = d.x * nx + d.y * ny + d.z * nz;
      if (dn === 0 || (dn > 0 && side !== THREE.DoubleSide)) continue; // 옆으로 스치거나 뒷면
      const s = dn > 0 ? 1 : -1;
      dn *= s;
      const px = o.x - ax, py = o.y - ay, pz = o.z - az; // prettier-ignore
      const u = s * (d.x * (py * vz - pz * vy) + d.y * (pz * vx - px * vz) + d.z * (px * vy - py * vx));
      if (u < 0) continue;
      const w = s * (d.x * (uy * pz - uz * py) + d.y * (uz * px - ux * pz) + d.z * (ux * py - uy * px));
      if (w < 0 || u + w > dn) continue;
      const far = (-s * (px * nx + py * ny + pz * nz)) / dn;
      if (far >= 0 && far < best) best = far;
    }
  }
  return best;
}

const others: THREE.Intersection[] = [];

function distanceTo(obj: THREE.Object3D, caster: THREE.Raycaster, best: number): number {
  const m = obj as THREE.Mesh;
  const many = (obj as THREE.InstancedMesh).isInstancedMesh ? (obj as THREE.InstancedMesh) : null;
  const own = m.isMesh && m.raycast === (many ? THREE.InstancedMesh.prototype.raycast : THREE.Mesh.prototype.raycast);
  const geo = own && !Array.isArray(m.material) ? m.geometry : null;
  if (geo && !geo.boundingSphere) geo.computeBoundingSphere();
  const near = (world: THREE.Matrix4) => caster.ray.intersectsSphere(ball.copy(geo!.boundingSphere!).applyMatrix4(world));
  if (geo && !many && !near(m.matrixWorld)) return best;
  const tree = geo && treeOf(geo);
  if (tree) {
    const side = (m.material as THREE.Material).side;
    if (!many) return reach(tree, m.matrixWorld, side, caster.ray, best);
    for (let i = 0; i < many.count; i++) {
      many.getMatrixAt(i, at);
      at.premultiply(many.matrixWorld);
      if (near(at)) best = reach(tree, at, side, caster.ray, best);
    }
    return best;
  }
  // 선·점·그림판처럼 다른 모양은 three.js 방식 그대로
  others.length = 0;
  obj.raycast(caster, others);
  for (const h of others) best = Math.min(best, h.distance);
  return best;
}

/** 눈길에 가장 먼저 걸리는 물건. 숨긴 것과 noPick 은 없는 셈 친다 */
export function firstHit(root: THREE.Object3D, caster: THREE.Raycaster): { object: THREE.Object3D; distance: number } | null {
  let object: THREE.Object3D | null = null;
  let distance = caster.far;
  const walk = (obj: THREE.Object3D) => {
    if (!obj.visible) return;
    if (!obj.userData.noPick && obj.layers.test(caster.layers)) {
      const far = distanceTo(obj, caster, distance);
      if (far < distance) {
        distance = far;
        object = obj;
      }
    }
    for (const c of obj.children) walk(c);
  };
  walk(root);
  return object && { object, distance };
}
