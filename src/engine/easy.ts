/**
 * 쉬움에서 자물쇠가 아닌 퍼즐(피아노·관·기차…)도 앞쪽 반을 미리 맞춰 준다.
 * 자물쇠(locks.ts)와 같은 규칙: 미리 맞춘 것은 초록으로 보이고, 틀려도 맞은 것은 그대로 남는다.
 */
import { settings } from "./settings";
import type { Ctx } from "./types";

/** n개 가운데 미리 맞춰 줄 개수. 보통이면 0 */
export function gift(ctx: Ctx, n: number): number {
  if (!settings().easy) return 0;
  if (!ctx.flag("_easy")) ctx.set("_easy"); // 기록에 쉬움이었다고 남긴다
  return Math.floor(n / 2);
}

/** 미리 맞춘 것이 있을 때 창 위에 붙이는 말 */
export const giftNote = (k: number, text = "초록색은 이미 맞아요. 나머지만 맞춰 보세요!") => (k ? `<p class="lk-easy">🌱 ${text}</p>` : "");

/** 자리 바꾸기 퍼즐: 앞 k개를 제자리에 앉힌다. 그러다 다 맞아 버리면 끝 둘을 바꿔 아이가 마무리하게 둔다 */
export function seat(now: string[], answer: string[], k: number): string[] {
  const out = [...now];
  for (let i = 0; i < k; i++) {
    const j = out.indexOf(answer[i]);
    [out[i], out[j]] = [out[j], out[i]];
  }
  const n = out.length;
  if (k && out.every((v, i) => v === answer[i])) [out[n - 1], out[n - 2]] = [out[n - 2], out[n - 1]];
  return out;
}
