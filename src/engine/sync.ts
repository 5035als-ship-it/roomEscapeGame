/**
 * 함께하기의 진행 상황 나누기.
 *
 * 여러 사람이 거의 같은 순간에 서로 다른 물건을 만져도 한쪽 행동이 지워지지 않도록,
 * 진행 상황을 통째로 덮어쓰지 않고 "지난번에 나눈 뒤로 달라진 것"만 골라 보내고 합친다.
 * (통째로 바꾸는 건 새 손님이 들어올 때와 ↺ 로 처음부터 다시 할 때뿐)
 */
import type { GameState, Room } from "./types";

export interface StatePatch {
  /** 새로 얻은 물건 / 써서 없어진 물건 */
  add?: string[];
  del?: string[];
  flags?: Record<string, boolean>;
  /** null 이면 지운다 */
  inputs?: Record<string, string[] | null>;
  startedAt?: number;
  finishedAt?: number;
  hints?: number;
}

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 저장해 둘 따로 뗀 사본 */
export const copyState = (s: GameState): GameState => JSON.parse(JSON.stringify(s)) as GameState;

/** base 뒤로 달라진 것. 하나도 없으면 null (보고 있는 벽·손에 든 물건은 각자 것이라 치지 않는다) */
export function diffState(base: GameState, now: GameState): StatePatch | null {
  const p: StatePatch = {};
  const add = now.inventory.filter((i) => !base.inventory.includes(i));
  const del = base.inventory.filter((i) => !now.inventory.includes(i));
  if (add.length) p.add = add;
  if (del.length) p.del = del;
  for (const k of new Set([...Object.keys(base.flags), ...Object.keys(now.flags)]))
    if (!!base.flags[k] !== !!now.flags[k]) (p.flags ??= {})[k] = !!now.flags[k];
  for (const k of new Set([...Object.keys(base.inputs), ...Object.keys(now.inputs)]))
    if (!same(base.inputs[k], now.inputs[k])) (p.inputs ??= {})[k] = now.inputs[k] ?? null;
  if (base.startedAt !== now.startedAt) p.startedAt = now.startedAt;
  if (now.finishedAt && base.finishedAt !== now.finishedAt) p.finishedAt = now.finishedAt;
  if ((base.hints ?? 0) !== (now.hints ?? 0)) p.hints = now.hints ?? 0;
  return Object.keys(p).length ? p : null;
}

/** 달라진 것만 고쳐 넣은 새 진행 상황 */
export function applyPatch(s: GameState, p: StatePatch): GameState {
  const del = new Set(p.del ?? []);
  const inventory = s.inventory.filter((i) => !del.has(i));
  for (const i of p.add ?? []) if (!inventory.includes(i)) inventory.push(i);
  const inputs = { ...s.inputs };
  for (const [k, v] of Object.entries(p.inputs ?? {})) {
    if (v) inputs[k] = v;
    else delete inputs[k];
  }
  return {
    ...s,
    inventory,
    flags: { ...s.flags, ...p.flags },
    inputs,
    // 거의 같이 들어왔으면 먼저 시작한 쪽, 거의 같이 나갔으면 먼저 나간 쪽 시각으로 맞춘다
    startedAt: Math.min(s.startedAt, p.startedAt ?? s.startedAt),
    finishedAt: p.finishedAt ? Math.min(p.finishedAt, s.finishedAt ?? p.finishedAt) : s.finishedAt,
    hints: Math.max(s.hints ?? 0, p.hints ?? 0),
  };
}

/* ───────── 친구에게서 받은 값 거르기 (받은 데이터는 믿지 않는다) ───────── */

const word = (v: unknown): v is string => typeof v === "string" && v !== "__proto__" && /^[\w-]{0,24}$/.test(v);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const list = (v: unknown[]) => v.filter(word).slice(0, 20);
const hintCount = (v: unknown) => Math.max(0, Math.min(999, Math.floor(num(v) ?? 0)));
/** 이 방에 있는 답 묶음 번호만 받는다 */
export const versionOf = (room: Room, v: unknown) => {
  const n = num(v) ?? 0;
  return Number.isInteger(n) && n > 0 && n < (room.versions ?? 1) ? n : 0;
};
const items = (room: Room, v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((i): i is string => typeof i === "string" && own(room.items, i)))] : [];

/** 받은 진행 상황 전체를 이 방에 맞는 값만 남겨 정리한다 */
export function sanitizeState(room: Room, raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const flags: Record<string, boolean> = {};
  if (s.flags && typeof s.flags === "object") for (const [k, v] of Object.entries(s.flags)) if (word(k)) flags[k] = !!v;
  const inputs: Record<string, string[]> = {};
  if (s.inputs && typeof s.inputs === "object")
    for (const [k, v] of Object.entries(s.inputs)) if (word(k) && Array.isArray(v)) inputs[k] = list(v);
  return {
    scene: typeof s.scene === "string" && own(room.scenes, s.scene) ? s.scene : room.startScene,
    inventory: items(room, s.inventory),
    selected: null,
    flags,
    inputs,
    startedAt: num(s.startedAt) ?? Date.now(),
    finishedAt: num(s.finishedAt),
    hints: hintCount(s.hints),
    version: versionOf(room, s.version),
  };
}

/** 받은 "달라진 것"을 정리한다. 예전 판을 쓰는 친구는 이걸 보내지 않으므로 null (그때는 통째로 바꾼다) */
export function sanitizePatch(room: Room, raw: unknown): StatePatch | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const p: StatePatch = { add: items(room, r.add), del: items(room, r.del), flags: {}, inputs: {} };
  if (r.flags && typeof r.flags === "object") for (const [k, v] of Object.entries(r.flags)) if (word(k)) p.flags![k] = !!v;
  if (r.inputs && typeof r.inputs === "object")
    for (const [k, v] of Object.entries(r.inputs)) if (word(k)) p.inputs![k] = Array.isArray(v) ? list(v) : null;
  p.startedAt = num(r.startedAt) ?? undefined;
  p.finishedAt = num(r.finishedAt) ?? undefined;
  p.hints = r.hints === undefined ? undefined : hintCount(r.hints);
  return p;
}
