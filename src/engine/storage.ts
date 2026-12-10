/**
 * localStorage 안전 래퍼: 저장소가 막힌 환경(시크릿 모드, 일부 임베드)에서도
 * 게임이 멈추지 않도록 메모리에 대신 보관한다.
 */
const memory = new Map<string, string>();

export const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {
      /* 메모리에만 저장 */
    }
  },
  remove(key: string) {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      /* 무시 */
    }
  },
};
