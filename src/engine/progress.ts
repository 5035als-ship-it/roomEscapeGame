/**
 * 최고 기록과 업적. 이 기기에만 저장된다 (서버 없음).
 * 함께하기 기록도 같이 모은다.
 */
import { store } from "./storage";

const BEST_KEY = "roomEscape:best";
const ACH_KEY = "roomEscape:achievements";

export interface Best {
  ms: number;
  hints: number;
  /** 쉬움으로 세운 기록. 보통으로 깨면 느려도 그 기록으로 바뀐다 */
  easy?: boolean;
}

export interface Clear {
  roomId: string;
  roomIndex: number;
  ms: number;
  hints: number;
  /** 정답 힌트까지 봤는지 */
  sawAnswer: boolean;
  easy: boolean;
  coop: boolean;
  coopRoom: boolean;
  freeView: boolean;
  /** 본편 방 개수와 지금까지 탈출한 본편 방 */
  mainTotal: number;
  mainCleared: number;
  /** 지금까지 힌트 없이 탈출한 본편 방 수 (이번 것 포함) */
  noHintRooms: number;
  previous?: Best;
}

export interface Achievement {
  id: string;
  icon: string;
  name: string;
  desc: string;
  test(c: Clear): boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", icon: "🗝️", name: "첫 번째 문", desc: "처음으로 방을 탈출하기", test: () => true },
  { id: "nohint", icon: "🧠", name: "혼자 힘으로", desc: "힌트 없이 방 하나 탈출하기", test: (c) => c.hints === 0 },
  { id: "noanswer", icon: "🕵️", name: "정답은 안 봤어", desc: "정답 힌트를 보지 않고 탈출하기", test: (c) => !c.sawAnswer && c.hints > 0 },
  { id: "fast", icon: "⚡", name: "번개 탈출", desc: "방 하나를 5분 안에 탈출하기", test: (c) => c.ms < 5 * 60_000 },
  { id: "ten", icon: "⏱️", name: "10분의 기적", desc: "6번째 방 이후를 10분 안에 탈출하기", test: (c) => c.roomIndex >= 5 && !c.coopRoom && c.ms < 10 * 60_000 },
  { id: "half", icon: "🏚️", name: "저택의 절반", desc: "본편 방 5개 탈출하기", test: (c) => c.mainCleared >= 5 },
  { id: "all", icon: "🏰", name: "저택의 끝", desc: "H의 금고까지 방 10개 탈출하기", test: (c) => c.mainCleared >= 10 },
  { id: "third", icon: "👑", name: "세 번째 H", desc: "본편 방 15개 모두 탈출하기", test: (c) => c.mainCleared >= c.mainTotal },
  { id: "diary", icon: "📖", name: "셋이 쓴 일기", desc: "하나의 그림일기 15장 모두 모으기", test: () => false },
  { id: "endings", icon: "💌", name: "두 갈래 길", desc: "마지막 이야기의 두 결말 모두 보기", test: () => false },
  { id: "genius", icon: "💎", name: "수수께끼 박사", desc: "힌트 없이 방 5개 탈출하기", test: (c) => c.noHintRooms >= 5 },
  { id: "friends", icon: "🤝", name: "함께라면", desc: "친구와 함께 방 탈출하기", test: (c) => c.coop },
  { id: "twins", icon: "🪞", name: "거울 너머의 짝", desc: "함께하기 특별 스테이지 탈출하기", test: (c) => c.coopRoom },
  { id: "walker", icon: "🚶", name: "발로 뛰는 탐정", desc: "3D 자유 시점으로 방 탈출하기", test: (c) => c.freeView },
  { id: "better", icon: "📈", name: "다시, 더 빠르게", desc: "이미 탈출한 방을 더 빠른 기록으로 다시 탈출하기", test: (c) => !!c.previous && c.ms < c.previous.ms && (!c.easy || !!c.previous.easy) },
  { id: "night", icon: "🌙", name: "자정의 손님", desc: "밤 12시~새벽 4시 사이에 탈출하기", test: () => new Date().getHours() < 4 },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(store.get(key) ?? "null");
    return v && typeof v === "object" ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

export function bestRecords(): Record<string, Best> {
  return readJson<Record<string, Best>>(BEST_KEY, {});
}

export function unlockedAchievements(): Record<string, number> {
  return readJson<Record<string, number>>(ACH_KEY, {});
}

/** 탈출과 상관없는 업적을 준다 (그림일기·결말). 새로 얻었을 때만 돌려준다 */
export function grant(id: string): Achievement | null {
  const have = unlockedAchievements();
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a || have[id]) return null;
  have[id] = Date.now();
  store.set(ACH_KEY, JSON.stringify(have));
  return a;
}

/** 탈출 기록을 남기고, 새로 얻은 업적을 돌려준다 */
export function recordClear(c: Omit<Clear, "previous" | "noHintRooms">): { newBest: boolean; earned: Achievement[] } {
  const best = bestRecords();
  const previous = best[c.roomId];
  const level = !!previous?.easy === c.easy; // 쉬움은 쉬움끼리, 보통은 보통끼리 견준다
  const newBest = !previous || (level ? c.ms < previous.ms || (c.ms === previous.ms && c.hints < previous.hints) : !c.easy);
  if (newBest) best[c.roomId] = { ms: c.ms, hints: c.hints, ...(c.easy ? { easy: true } : {}) };
  else if (level && c.hints < previous.hints) best[c.roomId] = { ...previous, hints: c.hints };
  store.set(BEST_KEY, JSON.stringify(best));
  const noHintRooms = Object.values(best).filter((b) => b.hints === 0).length;
  const have = unlockedAchievements();
  const full: Clear = { ...c, previous, noHintRooms };
  const earned = ACHIEVEMENTS.filter((a) => !have[a.id] && a.test(full));
  for (const a of earned) have[a.id] = Date.now();
  store.set(ACH_KEY, JSON.stringify(have));
  return { newBest, earned };
}
