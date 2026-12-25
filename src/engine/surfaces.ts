/**
 * 재질 공방: 나무·벽돌·돌·금속·천·종이 같은 겉면을 그림 파일 없이 그 자리에서 만든다.
 *
 * 겉면 하나는 두세 장의 그림으로 이루어진다.
 *   - 색(map)       : 재질 색에 곱해지는 무늬. 평균 밝기는 1 이라 원래 색 밝기가 그대로다
 *   - 결(normalMap) : 나뭇결·올·벽돌 틈처럼 빛을 받아 도드라지는 굴곡
 *   - 윤기(roughnessMap): 반들반들한 곳과 거친 곳 (윤이 나는 재질만)
 *
 * 그림은 그래픽 칩이 직접 그린다 (작은 셰이더 하나로 한 번에 한 장). 그래서 내려받을 것도 없고
 * 휴대폰에서도 눈 깜짝할 사이에 끝난다. 3D 화면마다 자기 그림을 갖고, 화면을 닫을 때 함께 버린다.
 * 무늬 좌표(uv)는 1 = 1m 로 맞춰 쓰므로 큰 책상이든 작은 상자든 무늬 크기가 같다 (worldUv 참고).
 */
import * as THREE from "three";

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** 늘 같은 무늬가 나오도록 씨앗이 정해진 난수 */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────── 셰이더: 잡음과 겉면 ───────────── */

const LIB = /* glsl */ `
precision highp float;
precision highp int;
uniform int uPass;     // 0 색, 1 결, 2 윤기
uniform vec2 uSize;    // 그림 한 장이 덮는 크기(m)
uniform vec2 uTexel;   // 한 칸의 크기(uv)
in vec2 vUv;
out vec4 outColor;
#define PI 3.14159265

/** 색(빛의 양), 높낮이(mm), 거칠기 배율 */
struct Skin { vec3 c; float h; float r; };

uint mixBits(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.x;
}
float rnd(vec2 p, int s) { return float(mixBits(uvec3(uint(int(p.x) + 4096), uint(int(p.y) + 4096), uint(s))) >> 8u) / 16777215.0; }

/** 이음매 없이 이어지는 부드러운 잡음 (0~1). n = 가로·세로 칸 수 */
float vn(vec2 uv, vec2 n, int s) {
  vec2 p = uv * n;
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, n);
  vec2 b = mod(i + 1.0, n);
  return mix(mix(rnd(a, s), rnd(vec2(b.x, a.y), s), f.x), mix(rnd(vec2(a.x, b.y), s), rnd(b, s), f.x), f.y);
}
/** 여러 겹을 겹친 구름 같은 잡음 */
float cloud(vec2 uv, vec2 n, int oct, int s) {
  float v = 0.0, a = 1.0, sum = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    v += a * vn(uv, n, s + i * 31);
    sum += a;
    a *= 0.5;
    n *= 2.0;
  }
  return v / sum;
}
/** 화면에서 보이는 밝기 배율을 빛의 양으로 */
vec3 lin(vec3 v) { return pow(max(v, 0.0), vec3(2.2)); }
/** 어두운 곳일수록 붉고 짙게 (나무·가죽·밧줄) */
vec3 warm(float t) { t = max(t, 0.15); return lin(vec3(pow(t, 0.85), t, pow(t, 1.2))); }

/** 나뭇결. p 는 m 단위, 결은 p.x 방향. x = 밝기, y = 높낮이(mm) */
vec2 grain(vec2 p) {
  vec2 uv = p / vec2(1.6, 0.8);
  float bend = cloud(uv, vec2(2.0, 3.0), 2, 1);
  float band = cloud(uv, vec2(2.0, 12.0), 2, 5);
  float ring = 1.0 - abs(sin(PI * (uv.y * 9.0 + (bend - 0.5) * 5.0)));
  float line = ring * ring * ring;
  float fib = vn(uv, vec2(9.0, 230.0), 11);
  float fib2 = vn(uv, vec2(24.0, 110.0), 12);
  float pore = smoothstep(0.74, 0.95, vn(uv, vec2(60.0, 250.0), 13)) * (0.35 + 0.65 * line);
  float tone = 1.0 + (band - 0.5) * 0.42 - line * 0.24 + (fib - 0.5) * 0.2 + (fib2 - 0.5) * 0.12 - pore * 0.3;
  float h = (fib - 0.5) * 0.35 + (fib2 - 0.5) * 0.3 - line * 0.22 - pore * 0.5;
  return vec2(tone, h);
}
`;

const MAIN = /* glsl */ `
void main() {
  if (uPass == 1) {
    vec2 e = uTexel;
    float dx = skin(vUv + vec2(e.x, 0.0)).h - skin(vUv - vec2(e.x, 0.0)).h;
    float dy = skin(vUv + vec2(0.0, e.y)).h - skin(vUv - vec2(0.0, e.y)).h;
    vec2 d = vec2(dx, dy) * 0.0005 / (e * uSize);
    outColor = vec4(normalize(vec3(-d, 1.0)) * 0.5 + 0.5, 1.0);
    return;
  }
  Skin s = skin(vUv);
  outColor = uPass == 0 ? vec4(s.c, 1.0) : vec4(vec3(clamp(s.r * 0.5, 0.0, 1.0)), 1.0);
}
`;

/**
 * 색에 곱하는 겉면들. c 의 평균이 GAIN 의 역수가 되도록 재 둔 값을 함께 적는다 (아래 KINDS).
 * 무늬가 밝은 쪽으로 튀어도 잘리지 않게 모두 0.62 를 곱해 담는다.
 */
const HEAD = "const float K = 0.62;\n";
const BODY = {
  wood: `Skin skin(vec2 uv) {
    vec2 g = grain(uv * uSize);
    return Skin(warm(g.x) * K, g.y, 1.0 + (1.0 - g.x) * 0.6);
  }`,
  plaster: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(3.0), 4, 1), fine = cloud(uv, vec2(40.0), 3, 50);
    float drag = cloud(uv, vec2(14.0, 5.0), 3, 90);
    float t = 1.0 + (big - 0.5) * 0.14 + (fine - 0.5) * 0.05 + (drag - 0.5) * 0.06;
    return Skin(lin(vec3(t)) * K, big * 3.0 + drag * 1.6 + fine * 0.9, 1.0);
  }`,
  paint: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(3.0), 3, 1), brush = cloud(uv, vec2(5.0, 60.0), 2, 9), speck = vn(uv, vec2(150.0), 20);
    float t = 1.0 + (big - 0.5) * 0.2 + (brush - 0.5) * 0.05;
    return Skin(lin(vec3(t)) * K, big * 0.7 + brush * 0.2 + speck * 0.06, 1.0 + (big - 0.5) * 0.7 + (brush - 0.5) * 0.25);
  }`,
  paper: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(4.0), 4, 1), fib = cloud(uv, vec2(40.0), 3, 9);
    float t = 1.0 + (big - 0.5) * 0.14 + (fib - 0.5) * 0.1;
    return Skin(lin(vec3(t, 1.0 + (t - 1.0) * 1.15, 1.0 + (t - 1.0) * 1.5)) * K, fib * 0.4 + big * 0.6, 1.0);
  }`,
  stone: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(3.0), 5, 1), mid = cloud(uv, vec2(14.0), 4, 9), pit = smoothstep(0.64, 0.84, cloud(uv, vec2(48.0), 3, 20));
    float t = 1.0 + (big - 0.5) * 0.55 + (mid - 0.5) * 0.3 - pit * 0.2;
    vec3 c = vec3(t, t * (1.0 + (mid - 0.5) * 0.05), t * (1.0 - (big - 0.5) * 0.1));
    return Skin(lin(c) * K, big * 5.0 + mid * 2.8 - pit * 1.0, 1.0 + (mid - 0.5) * 0.3);
  }`,
  marble: `Skin skin(vec2 uv) {
    float a = cloud(uv, vec2(3.0), 5, 1), b = cloud(uv, vec2(5.0), 4, 9), d = cloud(uv, vec2(2.0), 3, 20);
    float v = pow(1.0 - abs(sin(PI * (uv.x + uv.y * 2.0 + (a - 0.5) * 2.6))), 11.0) * smoothstep(0.35, 0.7, d);
    float w = pow(1.0 - abs(sin(PI * (uv.x * 3.0 - uv.y + (b - 0.5) * 3.0))), 20.0) * smoothstep(0.6, 0.35, d);
    float t = 1.0 + (a - 0.5) * 0.22 - v * 0.34 - w * 0.2;
    return Skin(lin(vec3(t, t * 0.995, t * (0.99 + v * 0.03))) * K, -v * 0.02, 1.0 + v * 0.35 + (b - 0.5) * 0.5);
  }`,
  soil: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(8.0), 3, 1), grit = cloud(uv, vec2(40.0), 3, 9);
    float t = 0.72 + big * 0.35 + (grit - 0.5) * 0.9;
    return Skin(lin(vec3(max(t, 0.3))) * K, big * 5.0 + grit * 6.0, 1.0);
  }`,
  metal: `float scratch(vec2 uv, vec2 dir, float n, int s) {
    vec2 q = vec2(dot(uv, dir), dot(uv, vec2(-dir.y, dir.x)));
    return smoothstep(0.93, 1.0, vn(q, vec2(3.0, n), s));
  }
  Skin skin(vec2 uv) {
    float smudge = cloud(uv, vec2(4.0), 4, 1), fine = cloud(uv, vec2(4.0, 120.0), 2, 9), dots = cloud(uv, vec2(36.0), 2, 20);
    float s = scratch(uv, vec2(2.0, 1.0), 46.0, 31) + scratch(uv, vec2(1.0, -3.0), 38.0, 32) + scratch(uv, vec2(1.0, 2.0), 52.0, 33);
    float t = 1.0 + (smudge - 0.5) * 0.24 + (fine - 0.5) * 0.06 + s * 0.05;
    return Skin(lin(vec3(t)) * K, fine * 0.03 + dots * 0.12 + smudge * 0.5 - s * 0.03, 1.0 + (smudge - 0.5) * 1.1 + (fine - 0.5) * 0.3 + s * 0.2);
  }`,
  iron: `Skin skin(vec2 uv) {
    float dent = cloud(uv, vec2(13.0), 2, 1), rust = cloud(uv, vec2(5.0), 5, 9), grit = vn(uv, vec2(130.0), 20);
    float r = smoothstep(0.6, 0.8, rust) * 0.7;
    float t = 1.0 + (dent - 0.5) * 0.3 + (grit - 0.5) * 0.12;
    return Skin(lin(vec3(t * (1.0 + r * 0.4), t * (1.0 + r * 0.08), t * (1.0 - r * 0.12))) * K, dent * 1.8 + grit * (0.06 + r * 0.3), 1.0 + r * 0.7 + (dent - 0.5) * 0.4);
  }`,
  cloth: `Skin skin(vec2 uv) {
    vec2 q = uv * 44.0;
    float over = mod(floor(q.x) + floor(q.y), 2.0);
    float a = sin(fract(q.x) * PI), b = sin(fract(q.y) * PI);
    float th = mix(b * (0.55 + 0.45 * a), a * (0.55 + 0.45 * b), over);
    float big = cloud(uv, vec2(4.0), 3, 1), fuzz = vn(uv, vec2(150.0), 9);
    float t = 0.88 + th * 0.17 + (big - 0.5) * 0.08 + (fuzz - 0.5) * 0.1;
    return Skin(lin(vec3(t)) * K, th * 0.9 + fuzz * 0.25, 1.0);
  }`,
  velvet: `Skin skin(vec2 uv) {
    float nap = cloud(uv, vec2(5.0, 3.0), 4, 1), fuzz = cloud(uv, vec2(120.0), 2, 9);
    float t = 1.0 + (nap - 0.5) * 0.5 + (fuzz - 0.5) * 0.18;
    return Skin(lin(vec3(t)) * K, nap * 3.0 + fuzz * 0.7, 1.0);
  }`,
  leather: `Skin skin(vec2 uv) {
    vec2 n = vec2(34.0), q = uv * n, i = floor(q);
    float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(x, y), m = mod(c, n);
      float d = length(c + vec2(rnd(m, 3), rnd(m, 4)) - q);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    float edge = smoothstep(0.0, 0.24, d2 - d1), big = cloud(uv, vec2(4.0), 4, 1);
    return Skin(warm(0.9 + edge * 0.1 + (big - 0.5) * 0.4) * K, edge * 0.7 + big * 2.0, 1.12 - edge * 0.2 + (big - 0.5) * 0.6);
  }`,
  rope: `Skin skin(vec2 uv) {
    float s = abs(sin(PI * (uv.x * 4.0 + uv.y * 2.0))), fuzz = cloud(uv, vec2(12.0, 48.0), 2, 1);
    return Skin(warm(0.62 + s * 0.4 + (fuzz - 0.5) * 0.3) * K, s * 2.2 + fuzz * 0.6, 1.0);
  }`,
  clay: `Skin skin(vec2 uv) {
    float big = cloud(uv, vec2(4.0, 5.0), 4, 1), turn = cloud(uv, vec2(3.0, 44.0), 2, 9), lime = cloud(uv, vec2(9.0), 4, 20);
    float w = smoothstep(0.58, 0.8, lime) * 0.3;
    float t = 1.0 + (big - 0.5) * 0.4 + (turn - 0.5) * 0.12;
    return Skin(lin(vec3(t + w * 0.2, t + w * 0.7, t + w)) * K, turn * 1.1 + big * 1.4 + lime * 0.6, 1.0);
  }`,
  leaf: `Skin skin(vec2 uv) {
    float mid = abs(uv.x - 0.5) * 2.0;
    float side = abs(fract(uv.y * 9.0 + mid * 1.3) - 0.5) * 2.0;
    float vein = max(smoothstep(0.09, 0.0, mid), smoothstep(0.86, 1.0, side) * 0.6 * (1.0 - mid));
    float big = cloud(uv, vec2(3.0), 4, 1);
    float t = 0.96 + (big - 0.5) * 0.4 + vein * 0.22 - (1.0 - mid) * 0.04;
    return Skin(lin(vec3(t * (1.0 + vein * 0.12), t, t * 0.94)) * K, -vein * 1.2 + side * 0.9 + big, 1.0 + (big - 0.5) * 0.5);
  }`,
};
export type SurfaceName = keyof typeof BODY;

/**
 * 겉면마다 [그림 한 장이 덮는 크기(m), 결 세기, 평균 밝기(재 둔 값), 윤기 그림을 쓰는지].
 * 평균 밝기로 나누어 주기 때문에 무늬를 입혀도 원래 색보다 어두워지지 않는다.
 */
const KINDS: Record<SurfaceName, { size: [number, number]; bump: number; mean: number; gloss: boolean }> = {
  wood: { size: [1.6, 0.8], bump: 0.8, mean: 0.565, gloss: true },
  plaster: { size: [1.6, 1.6], bump: 0.7, mean: 0.616, gloss: false },
  paint: { size: [0.9, 0.9], bump: 0.7, mean: 0.616, gloss: true },
  paper: { size: [0.35, 0.35], bump: 0.6, mean: 0.625, gloss: false },
  stone: { size: [0.9, 0.9], bump: 0.7, mean: 0.594, gloss: false },
  marble: { size: [1.2, 1.2], bump: 1, mean: 0.595, gloss: true },
  soil: { size: [0.4, 0.4], bump: 0.7, mean: 0.505, gloss: false },
  metal: { size: [0.6, 0.6], bump: 0.6, mean: 0.629, gloss: true },
  iron: { size: [0.5, 0.5], bump: 0.7, mean: 0.636, gloss: true },
  cloth: { size: [0.2, 0.2], bump: 0.7, mean: 0.589, gloss: false },
  velvet: { size: [0.7, 0.7], bump: 0.6, mean: 0.615, gloss: false },
  leather: { size: [0.34, 0.34], bump: 0.6, mean: 0.594, gloss: true },
  rope: { size: [0.12, 0.12], bump: 0.8, mean: 0.473, gloss: false },
  clay: { size: [0.6, 0.6], bump: 0.7, mean: 0.645, gloss: false },
  leaf: { size: [1, 1], bump: 1, mean: 0.533, gloss: true },
};

const PLANKS = /* glsl */ `
uniform vec3 uTones[4];
uniform int uToneCount;
uniform vec3 uGap;
uniform vec2 uGrid;   // 가로로 이어지는 판자 수, 세로 줄 수
uniform float uGrain;
uniform float uNails;
uniform float uWear;
uniform int uSeed;
float jut(float k, float row) { return (rnd(vec2(mod(k, uGrid.x), row), uSeed + 7) - 0.5) * 0.4; }
Skin skin(vec2 uv) {
  vec2 cell = uSize / uGrid;                 // 판자 하나의 길이·폭(m)
  float row = mod(floor(uv.y * uGrid.y), uGrid.y);
  float y = fract(uv.y * uGrid.y) * cell.y;
  float x = uv.x * uGrid.x + rnd(vec2(row, 1.0), uSeed) * uGrid.x;
  float k = floor(x);
  if (x < k + jut(k, row)) k -= 1.0;
  else if (x > k + 1.0 + jut(k + 1.0, row)) k += 1.0;
  float left = k + jut(k, row), right = k + 1.0 + jut(k + 1.0, row);
  float lx = (x - left) * cell.x, rx = (right - x) * cell.x;
  vec2 id = vec2(mod(k, uGrid.x), row);
  float edge = min(min(lx, rx), min(y, cell.y - y));   // 판자 가장자리까지 거리(m)
  float a = rnd(id, uSeed + 1), b = rnd(id, uSeed + 2), c = rnd(id, uSeed + 3);
  float gx = c > 0.5 ? lx : -lx;
  vec2 g = grain(vec2(gx + a * 5.0, y + floor(b * 40.0) * 0.137));
  float t = (1.0 + (g.x - 1.0) * uGrain) * (0.92 + a * 0.16);
  int ti = min(int(b * float(uToneCount)), uToneCount - 1);
  float lip = smoothstep(0.0006, 0.0045, edge);
  float scuff = (cloud(uv, vec2(5.0), 4, uSeed + 40) - 0.5) * uWear;
  Skin s;
  s.c = uTones[ti] * warm(t + scuff * 0.12) * mix(0.55, 1.0, lip);
  s.h = g.y * 0.8 * uGrain + lip * 1.1 + (y / cell.y - 0.5) * (c - 0.5) * 0.7;
  s.r = 1.0 + (1.0 - t) * 0.6 + scuff * 0.7;
  float open = 1.0 - smoothstep(0.0004, 0.0011, edge);
  s.c = mix(s.c, uGap, open);
  s.h -= open * 1.6;
  s.r = mix(s.r, 1.4, open);
  if (uNails > 0.0) {
    vec2 q = vec2(min(lx, rx) - 0.035, abs(y - cell.y * 0.5) - cell.y * 0.27);
    float nail = 1.0 - smoothstep(0.0035, 0.0055, length(q));
    s.c = mix(s.c, uGap * 1.5, nail * uNails);
    s.h -= nail * 0.8 * uNails;
  }
  return s;
}
`;

const PARQUET = /* glsl */ `
uniform vec3 uTones[4];
uniform int uToneCount;
uniform vec3 uGap;
uniform vec2 uGrid;   // 긴 쪽이 짧은 쪽의 몇 배인지, 한 장에 들어가는 칸 수
uniform float uGrain;
uniform int uSeed;
Skin skin(vec2 uv) {
  float n = uGrid.x, per = uGrid.y;
  vec2 q = uv * per;
  vec2 i = floor(q), f = q - i;
  float w = uSize.x / per;                    // 쪽널 폭(m)
  float d = mod(i.x - i.y, n * 2.0);
  bool flat_ = d < n;
  vec2 lo = flat_ ? vec2(d + f.x, f.y) : vec2(2.0 * n - 1.0 - d + f.y, f.x);  // 쪽널 안 좌표 (길이, 폭)
  vec2 id = flat_ ? vec2(i.x - d, i.y) : vec2(i.x, i.y - (2.0 * n - 1.0 - d));
  id = mod(id, per) + (flat_ ? 0.0 : 200.0);
  vec2 m = lo * w;
  float edge = min(min(m.x, n * w - m.x), min(m.y, w - m.y));
  float a = rnd(id, uSeed + 1), b = rnd(id, uSeed + 2);
  vec2 g = grain(vec2(m.x + a * 5.0, m.y + floor(b * 60.0) * 0.093));
  float t = (1.0 + (g.x - 1.0) * uGrain) * (0.9 + a * 0.2) * (flat_ ? 1.0 : 0.95);
  int ti = min(int(b * float(uToneCount)), uToneCount - 1);
  float lip = smoothstep(0.0004, 0.003, edge), open = 1.0 - smoothstep(0.0003, 0.0009, edge);
  Skin s;
  s.c = mix(uTones[ti] * warm(t) * mix(0.62, 1.0, lip), uGap, open);
  s.h = g.y * 0.6 * uGrain + lip * 0.7 - open * 1.0 + (m.y / w - 0.5) * (a - 0.5) * 0.4;
  s.r = mix(1.0 + (1.0 - t) * 0.6 + (cloud(uv, vec2(4.0), 4, 60) - 0.5) * 0.7, 1.4, open);
  return s;
}
`;

const BRICKS = /* glsl */ `
uniform vec3 uTones[4];
uniform int uToneCount;
uniform vec3 uGap;
uniform vec2 uGrid;   // 가로·세로 벽돌 수
uniform float uBond;
uniform float uWild;
uniform float uJoint;
uniform float uChecker;
uniform float uPolish;
uniform int uSeed;
Skin skin(vec2 uv) {
  vec2 cell = uSize / uGrid;
  vec2 wob = vec2(cloud(uv, uGrid * 2.0, 3, uSeed + 11), cloud(uv, uGrid * 2.0, 3, uSeed + 12)) - 0.5;
  vec2 q = uv * uGrid + wob * uWild * 0.02 / cell;
  float row = floor(q.y);
  if (uBond > 0.0) q.x += mod(row, 2.0) * 0.5;
  vec2 i = floor(q);
  vec2 id = mod(i, uGrid);
  vec2 m = (q - i - 0.5) * cell;               // 벽돌 가운데에서 잰 거리(m)
  float mid = cloud(uv, vec2(26.0), 4, uSeed + 13), big = cloud(uv, vec2(4.0), 4, uSeed + 14), grit = vn(uv, vec2(210.0), uSeed + 15);
  float rad = 0.006 + 0.012 * uWild;
  vec2 k = abs(m) - cell * 0.5 + uJoint * 0.5 + rad;
  float d = rad - length(max(k, 0.0)) - min(max(k.x, k.y), 0.0) + (mid - 0.5) * 0.008 * uWild;  // 가장자리까지 거리(m)
  float inside = smoothstep(0.0, 0.0025, d);
  float a = rnd(id, uSeed + 1), b = rnd(id, uSeed + 2), c = rnd(id, uSeed + 3), e = rnd(id, uSeed + 4);
  int ti = min(int(b * float(uToneCount)), uToneCount - 1);
  if (uChecker > 0.0) ti = int(mod(id.x + id.y, 2.0));
  float rough = 1.0 - uPolish;
  float t = (0.9 + a * 0.2) * (1.0 + (big - 0.5) * 0.34 + (mid - 0.5) * 0.34 * rough + (grit - 0.5) * 0.12 * rough) * mix(0.84, 1.0, smoothstep(0.0, 0.014, d));
  float pit = smoothstep(0.66, 0.86, cloud(uv, vec2(64.0), 3, uSeed + 16)) * rough;
  float mt = 0.92 + (mid - 0.5) * 0.4 + (grit - 0.5) * 0.24;
  Skin s;
  s.c = mix(uGap * lin(vec3(mt)), uTones[ti] * lin(vec3(t - pit * 0.12)), inside);
  float face = smoothstep(0.0, 0.004 + 0.008 * uWild, d) * (1.6 + uWild * 1.4) + (mid - 0.5) * (0.4 + 3.6 * uWild) * rough + (grit - 0.5) * 0.35 * rough - pit * 0.6
    + a * 1.2 * uWild + (m.x / cell.x) * (c - 0.5) * (0.5 + uWild) + (m.y / cell.y) * (e - 0.5) * (0.5 + uWild);
  s.h = mix(grit * 0.4 - 0.6, face, inside);
  s.r = mix(1.3, 1.0 + (mid - 0.5) * 0.4 + (big - 0.5) * 0.4, inside);
  return s;
}
`;

const PRINTED = /* glsl */ `
uniform sampler2D uPrint;
uniform float uRelief;
uniform float uGrain;
uniform float uGloss;
uniform float uWeave;
Skin skin(vec2 uv) {
  vec3 p = texture(uPrint, uv).rgb;
  float lum = pow(dot(p, vec3(0.25, 0.6, 0.15)), 0.4545);
  float big = cloud(uv, vec2(3.0), 4, 1), fine = cloud(uv, max(vec2(4.0), floor(uSize * 60.0)), 3, 9);
  float t = 1.0 + ((fine - 0.5) * 0.12 + (big - 0.5) * 0.16) * uGrain;
  float h = lum * 1.6 * uRelief + (fine * 0.5 + big * 1.2) * uGrain;
  if (uWeave > 0.0) {
    vec2 q = uv * floor(uSize / uWeave);
    float a = sin(fract(q.x) * PI), b = sin(fract(q.y) * PI), over = mod(floor(q.x) + floor(q.y), 2.0);
    float th = mix(b * (0.55 + 0.45 * a), a * (0.55 + 0.45 * b), over);
    h += th * 0.9;
    t *= 0.9 + th * 0.16;
  }
  return Skin(p * lin(vec3(t)), h, 1.0 - (lum - 0.4) * uGloss + (fine - 0.5) * 0.2);
}
`;

/* ───────────── 그리는 기계 ───────────── */

const SMALL = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

let renderer: THREE.WebGLRenderer | null = null;
let targets: THREE.WebGLRenderTarget[] = [];
let ready = new Map<string, Skin>();
let quad: THREE.PlaneGeometry | null = null;

/** 그려야 할 겉면 한 벌 (색·결·윤기) */
interface Job {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.RawShaderMaterial>;
  passes: { n: number; to: THREE.WebGLRenderTarget }[];
}
/** 방을 만드는 동안 주문받은 겉면. null 이면 주문받는 대로 바로 그린다 */
let jobs: Job[] | null = null;

interface Skin {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture | null;
}

/** 지금부터 만드는 겉면은 이 화면(renderer) 것이다. 방을 만들기 바로 전에 부른다 */
export function openWorkshop(r: THREE.WebGLRenderer) {
  renderer = r;
  targets = [];
  ready = new Map();
  boxCount = 0;
  const mine = targets;
  const todo: Job[] = (jobs = []);
  const sheetGeo = (quad = new THREE.PlaneGeometry(2, 2));
  return {
    /**
     * 방을 만들며 주문받은 겉면을 모두 그린다. 그리는 방법(셰이더)은 그래픽 칩이 준비하는데, 하나 맡기고 기다리기를
     * 되풀이하면 그동안 화면이 멈춘다. 그래서 한꺼번에 맡겨 놓고 다 되기를(wait) 한 번만 기다린다.
     */
    async finish(wait: () => Promise<void>) {
      if (jobs === todo) jobs = null;
      const all = new THREE.Scene();
      for (const j of todo) all.add(j.mesh);
      r.compile(all, flatCam);
      await wait();
      for (const j of todo) {
        paint(r, j);
        await new Promise((ok) => setTimeout(ok)); // 그리는 사이사이 화면이 숨 쉴 틈
      }
    },
    /** 그동안 만든 그림을 모두 버린다 */
    close() {
      mine.forEach((t) => t.dispose());
      mine.length = 0;
      sheetGeo.dispose();
      if (renderer === r) renderer = null;
    },
  };
}

const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function draw(body: string, size: [number, number], w: number, h: number, gloss: boolean, uniforms: Record<string, THREE.IUniform> = {}): Skin | null {
  if (!renderer || !quad) return null;
  const r = renderer;
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: "in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: LIB + HEAD + body + MAIN,
    uniforms: { uPass: { value: 0 }, uSize: { value: new THREE.Vector2(...size) }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, ...uniforms },
    depthTest: false,
    depthWrite: false,
  });
  const job: Job = { mesh: new THREE.Mesh(quad, material), passes: [] };
  const pass = (n: number, srgb: boolean, k = 1) => {
    const t = new THREE.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      anisotropy: SMALL ? 4 : 8,
      colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
      depthBuffer: false,
    });
    t.texture.repeat.set(1 / size[0], 1 / size[1]);
    targets.push(t);
    job.passes.push({ n, to: t });
    return t.texture;
  };
  const skin = { map: pass(0, true), normalMap: pass(1, false), roughnessMap: gloss ? pass(2, false, 0.5) : null };
  if (jobs) jobs.push(job);
  else paint(r, job);
  return skin;
}

function paint(r: THREE.WebGLRenderer, { mesh, passes }: Job) {
  const stage = new THREE.Scene();
  stage.add(mesh);
  const before = r.getRenderTarget();
  const tone = r.toneMapping;
  r.toneMapping = THREE.NoToneMapping;
  for (const { n, to } of passes) {
    mesh.material.uniforms.uPass.value = n;
    r.setRenderTarget(to);
    r.render(stage, flatCam);
  }
  r.setRenderTarget(before);
  r.toneMapping = tone;
  // 바탕이 된 그림(벽지 등)은 다 옮겨 그렸으니 버린다
  (mesh.material.uniforms.uPrint?.value as THREE.Texture | undefined)?.dispose();
  mesh.material.dispose();
}

/** 겉면마다 결이 도드라지는 정도까지 합쳐 재질에 입힌다. 색·거칠기는 원래 값의 밝기를 그대로 지킨다 */
export function applySurface(m: THREE.MeshStandardMaterial, name: SurfaceName, bump = 1) {
  const k = KINDS[name];
  let s = ready.get(name) ?? null;
  if (!s) {
    const px = SMALL ? 256 : 512;
    const wide = name === "wood" ? 2 : 1;
    s = draw(BODY[name], k.size, px * wide, px, k.gloss);
    if (s) ready.set(name, s);
  }
  if (!s) return m;
  m.map = s.map;
  m.normalMap = s.normalMap;
  m.normalScale.setScalar(k.bump * bump);
  if (s.roughnessMap) {
    m.roughnessMap = s.roughnessMap;
    m.roughness = Math.min(2, m.roughness * 2); // 그림에는 반으로 줄여 담았다
  }
  m.color.multiplyScalar(1 / k.mean);
  m.userData.mean = k.mean;
  m.userData.worldUv = true;
  return m;
}

/* ───────────── 바닥·벽 (방마다 색만 바꿔 쓴다) ───────────── */

interface SheetOptions {
  /** 색 몇 가지 (최대 4). 판자·벽돌마다 하나씩 골라 쓴다 */
  tones: string[];
  /** 틈·줄눈 색 */
  gap?: string;
  roughness?: number;
  bump?: number;
  seed?: number;
}

function sheet(body: string, size: [number, number], o: { roughness?: number; bump?: number; tint?: string; metalness?: number }, uniforms: Record<string, THREE.IUniform>, fallback: string, px = SMALL ? 512 : 1024) {
  const tall = clamp(size[1] / size[0], 0.5, 2);
  const w = tall > 1 ? Math.round(px / tall / 4) * 4 : px;
  const h = tall > 1 ? px : Math.round((px * tall) / 4) * 4;
  const s = draw(body, size, w, h, true, uniforms);
  const m = new THREE.MeshStandardMaterial({ color: s ? (o.tint ?? "#ffffff") : fallback, roughness: Math.min(2, (o.roughness ?? 0.7) * 2), metalness: o.metalness ?? 0 });
  if (!s) {
    m.roughness = o.roughness ?? 0.7;
    return m;
  }
  m.map = s.map;
  m.normalMap = s.normalMap;
  m.roughnessMap = s.roughnessMap;
  m.normalScale.setScalar(o.bump ?? 1);
  m.userData.worldUv = true;
  return m;
}

const tones = (o: SheetOptions, gap: string) => ({
  uTones: { value: [0, 1, 2, 3].map((i) => new THREE.Color(o.tones[i % o.tones.length])) },
  uToneCount: { value: Math.min(4, o.tones.length) },
  uGap: { value: new THREE.Color(o.gap ?? gap) },
  uSeed: { value: o.seed ?? 11 },
});

/** 판자를 이어 붙인 마룻바닥·판자벽. 가로(u)가 판자 방향 */
export function planks(o: SheetOptions & { width?: number; length?: number; grain?: number; nails?: boolean; wear?: number }) {
  const width = o.width ?? 0.16;
  const rows = Math.max(4, Math.round(2.6 / width));
  const cols = Math.max(1, Math.round(3 / (o.length ?? 1.5)));
  return sheet(PLANKS, [cols * (o.length ?? 1.5), rows * width], { roughness: 0.62, ...o }, {
    ...tones(o, "#140c07"),
    uGrid: { value: new THREE.Vector2(cols, rows) },
    uGrain: { value: o.grain ?? 1 },
    uNails: { value: o.nails ? 1 : 0 },
    uWear: { value: o.wear ?? 1 },
  }, o.tones[0]);
}

/** 쪽널을 엇갈려 깐 마루 (헤링본) */
export function parquet(o: SheetOptions & { width?: number; ratio?: number; grain?: number }) {
  const width = o.width ?? 0.085;
  const n = o.ratio ?? 5;
  const per = n * 2 * Math.max(1, Math.round(2.4 / (n * 2 * width)));
  return sheet(PARQUET, [per * width, per * width], { roughness: 0.5, ...o }, {
    ...tones(o, "#120b06"),
    uGrid: { value: new THREE.Vector2(n, per) },
    uGrain: { value: o.grain ?? 1 },
  }, o.tones[0]);
}

/** 벽돌·돌벽·돌바닥·타일. rough = 들쭉날쭉한 정도 0~1, polish = 매끈한 정도 0~1, checker = 앞의 두 색을 바둑판처럼 번갈아 */
export function bricks(o: SheetOptions & { brick?: [number, number]; rough?: number; polish?: number; bond?: boolean; joint?: number; checker?: boolean }) {
  const [bw, bh] = o.brick ?? [0.32, 0.12];
  let cols = Math.max(2, Math.round(2.4 / bw));
  let rows = Math.max(2, Math.round(2.4 / bh));
  if ((o.bond !== false || o.checker) && rows % 2) rows++;
  if (o.checker && cols % 2) cols++;
  return sheet(BRICKS, [cols * bw, rows * bh], { roughness: 0.85, ...o }, {
    ...tones(o, "#4a3f34"),
    uGrid: { value: new THREE.Vector2(cols, rows) },
    uBond: { value: o.bond === false ? 0 : 1 },
    uWild: { value: o.rough ?? 0.5 },
    uJoint: { value: o.joint ?? 0.012 },
    uChecker: { value: o.checker ? 1 : 0 },
    uPolish: { value: o.polish ?? 0 },
  }, o.tones[0]);
}

/**
 * 방 파일이 캔버스에 직접 그린 무늬(벽지·깔개)에 굴곡과 종이결·실결을 더한다.
 * 밝은 무늬는 살짝 도드라지고 어두운 줄은 패인다. size 는 그림 한 장이 덮는 크기(m), weave 는 올 굵기(m)
 */
export function printed(tex: THREE.Texture, size: [number, number], o: { relief?: number; grain?: number; gloss?: number; weave?: number; roughness?: number; bump?: number; tint?: string } = {}) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const img = tex.image as HTMLCanvasElement;
  const px = Math.max(256, Math.min(SMALL ? 512 : 1024, Math.max(img.width, img.height) * 2));
  const m = sheet(PRINTED, size, { roughness: 0.85, ...o }, {
    uPrint: { value: tex },
    uRelief: { value: o.relief ?? 1 },
    uGrain: { value: o.grain ?? 1 },
    uGloss: { value: o.gloss ?? 0 },
    uWeave: { value: o.weave ?? 0 },
  }, "#ffffff", px);
  if (!m.map) m.map = tex;
  return m;
}

/* ───────────── 좌표를 1 = 1m 로 ───────────── */

/**
 * 도형의 무늬 좌표를 실제 크기(m)로 바꾼다. 상자는 box() 가 직접 맞추고,
 * 원기둥·공·판처럼 방 파일이 바로 만든 도형은 방을 다 만든 뒤 한꺼번에 이 함수를 거친다.
 */
export function worldUv(g: THREE.BufferGeometry) {
  if (g.userData.worldUv) return;
  g.userData.worldUv = true;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const p = (g as THREE.BufferGeometry & { parameters?: Record<string, number> }).parameters;
  const scale = (u: number, v: number) => {
    if (!uv) return;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    uv.needsUpdate = true;
  };
  switch (g.type) {
    case "PlaneGeometry":
      return scale(p!.width, p!.height);
    case "CylinderGeometry":
    case "ConeGeometry": {
      // 결이 기둥을 따라 흐르게 u 와 v 를 바꾼다 (u = 길이 방향)
      if (!uv) return;
      const r = Math.max(p!.radiusTop ?? 0, p!.radiusBottom ?? p!.radius ?? 0);
      const round = r * (p!.thetaLength ?? TAU);
      const nrm = g.getAttribute("normal");
      const pos = g.getAttribute("position");
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(nrm.getY(i)) > 0.999) uv.setXY(i, pos.getX(i), pos.getZ(i));
        else uv.setXY(i, uv.getY(i) * p!.height, uv.getX(i) * round);
      }
      uv.needsUpdate = true;
      return;
    }
    case "LatheGeometry": {
      // 물레로 깎은 모양: 결이 축을 따라 흐르게 (u = 길이 방향)
      if (!uv) return;
      const pts = (p as unknown as { points: THREE.Vector2[] }).points;
      const len = pts.slice(1).reduce((sum, q, i) => sum + q.distanceTo(pts[i]), 0);
      const round = Math.max(...pts.map((q) => q.x)) * TAU;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len, uv.getX(i) * round);
      uv.needsUpdate = true;
      return;
    }
    case "SphereGeometry":
      return scale(p!.radius * (p!.phiLength ?? TAU), p!.radius * (p!.thetaLength ?? Math.PI));
    case "TorusGeometry":
      return scale(p!.radius * (p!.arc ?? TAU), p!.tube * TAU);
    case "CircleGeometry":
      return scale(p!.radius * 2, p!.radius * 2);
    case "RingGeometry":
      return scale(p!.outerRadius * 2, p!.outerRadius * 2);
    case "ExtrudeGeometry":
    case "ShapeGeometry":
      return; // 처음부터 m 단위
    case "TubeGeometry": {
      const t = g as unknown as { parameters: { path: THREE.Curve<THREE.Vector3>; radius: number } };
      return scale(t.parameters.path.getLength(), t.parameters.radius * TAU);
    }
    default:
      return boxProject(g);
  }
}

/** 정해진 규칙이 없는 도형: 면이 향한 쪽에서 비춘 것처럼 좌표를 매긴다 */
function boxProject(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position");
  const nrm = g.getAttribute("normal");
  if (!pos || !nrm) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ay >= ax && ay >= az) uv.set([x, z], i * 2);
    else if (ax >= az) uv.set([z, y], i * 2);
    else uv.set([x, y], i * 2);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/* ───────────── 모서리를 살짝 깎은 상자 ───────────── */

let boxCount = 0;

/** 면: [바깥 축, 부호, 가로 축, 가로 부호, 세로 축, 세로 부호] — three 의 BoxGeometry 와 같은 차례·같은 방향 */
const FACES: [number, number, number, number, number, number][] = [
  [0, 1, 2, -1, 1, 1],
  [0, -1, 2, 1, 1, 1],
  [1, 1, 0, 1, 2, -1],
  [1, -1, 0, 1, 2, 1],
  [2, 1, 0, 1, 1, 1],
  [2, -1, 0, -1, 1, 1],
];

/** 꼭짓점 24개의 이어진 순서는 상자 크기와 상관없이 늘 같으므로 한 번만 구한다 */
let bevelIndex: number[] | null = null;
function buildBevelIndex() {
  const s: number[][] = []; // 꼭짓점마다 [x부호, y부호, z부호]
  const idx: number[] = [];
  const at = new Map<string, number>();
  FACES.forEach(([na, ns, ua, us, va, vs], f) => {
    const base = s.length;
    for (const [cu, cv] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const p = [0, 0, 0];
      p[na] = ns;
      p[ua] = cu * us;
      p[va] = cv * vs;
      at.set(`${f}:${p}`, s.length);
      s.push(p);
    }
    idx.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
  });
  const vert = (axis: number, p: number[]) => at.get(`${FACES.findIndex((q) => q[0] === axis && q[1] === p[axis])}:${p}`)!;
  const place = (i: number) => {
    const n = FACES[Math.floor(i / 4)];
    return s[i].map((v, a) => (a === n[0] ? v * 2 : v)); // 면은 바깥으로 튀어나와 있다
  };
  const tri = (a: number, b: number, c: number) => {
    const [p, q, r] = [place(a), place(b), place(c)].map((v) => new THREE.Vector3(...(v as [number, number, number])));
    const n = q.clone().sub(p).cross(r.clone().sub(p));
    if (n.dot(p.clone().add(q).add(r)) >= 0) idx.push(a, b, c);
    else idx.push(a, c, b);
  };
  for (let axis = 0; axis < 3; axis++) {
    const p = (axis + 1) % 3;
    const q = (axis + 2) % 3;
    for (const sp of [-1, 1])
      for (const sq of [-1, 1]) {
        const lo = [0, 0, 0];
        lo[axis] = -1;
        lo[p] = sp;
        lo[q] = sq;
        const hi = [...lo];
        hi[axis] = 1;
        tri(vert(p, lo), vert(p, hi), vert(q, lo));
        tri(vert(p, hi), vert(q, hi), vert(q, lo));
      }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert(0, [x, y, z]), vert(1, [x, y, z]), vert(2, [x, y, z]));
  return idx;
}

/**
 * 모서리를 살짝 둥글린 상자. 날 선 상자와 달리 모서리에 빛이 맺혀 진짜 가구처럼 보인다.
 * 꼭짓점은 상자와 똑같이 24개뿐이라 가볍다.
 * world 면 무늬 좌표를 m 로 매기고, 나뭇결은 가장 긴 변을 따라 흐르게 한다.
 */
export function bevelBox(w: number, h: number, d: number, world: boolean, r?: number) {
  const size = [w, h, d];
  const least = Math.min(w, h, d);
  const b = Math.min(r ?? clamp(least * 0.14, 0.0008, 0.012), least * 0.45);
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const rnd = seeded(++boxCount * 977 + 3);
  const [ou, ov] = [rnd() * 3, rnd() * 3];
  const inner = size.map((s) => s / 2 - b);
  const pos = new Float32Array(72);
  const nrm = new Float32Array(72);
  const uv = new Float32Array(48);
  let i = 0;
  FACES.forEach(([na, ns, ua, us, va, vs], f) => {
    for (const [cu, cv] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      pos[i * 3 + na] = (size[na] / 2) * ns;
      pos[i * 3 + ua] = inner[ua] * cu * us;
      pos[i * 3 + va] = inner[va] * cv * vs;
      nrm[i * 3 + na] = ns;
      if (world) {
        const pu = inner[ua] * cu;
        const pv = inner[va] * cv;
        // 결(가로)이 긴 변을 따라가게. 긴 변이 이 면에 없으면(마구리) 이 면에서 긴 쪽으로
        const alongU = ua === long || (va !== long && size[ua] >= size[va]);
        uv[i * 2] = (alongU ? pu : pv) + ou + f * 0.37;
        uv[i * 2 + 1] = (alongU ? pv : pu) + ov + f * 0.53;
      } else {
        uv[i * 2] = (cu + 1) / 2;
        uv[i * 2 + 1] = (cv + 1) / 2;
      }
      i++;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex((bevelIndex ??= buildBevelIndex()));
  g.userData.worldUv = true;
  return g;
}
