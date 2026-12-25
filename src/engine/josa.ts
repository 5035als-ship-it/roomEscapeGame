/**
 * 낱말 끝소리에 맞는 조사 붙이기. josa("열쇠", "을/를") → "열쇠를", josa("쇠문", "을/를") → "쇠문을"
 * "으로/로"는 ㄹ 받침도 받침이 없는 것처럼 "로"를 쓴다 (서울로, 교실로).
 */
export function josa(word: string, pair: "을/를" | "이/가" | "은/는" | "과/와" | "으로/로"): string {
  const [withEnd, without] = pair.split("/");
  // 괄호·따옴표·이모지는 건너뛰고 마지막 글자를 본다
  const last = [...word.replace(/\([^)]*\)/g, "")].reverse().find((c) => /[가-힣A-Za-z0-9]/.test(c)) ?? "";
  let end = 0; // 0 = 받침 없음, 8 = ㄹ 받침
  if (/[가-힣]/.test(last)) end = (last.charCodeAt(0) - 0xac00) % 28;
  else if (/[0-9]/.test(last)) end = "013678".includes(last) ? ("178".includes(last) ? 8 : 1) : 0; // 영·일·삼·육·칠·팔
  else if (/[LlMmNnRr]/.test(last)) end = /[LlRr]/.test(last) ? 8 : 1; // 엘·엠·엔·알
  const closed = pair === "으로/로" ? end !== 0 && end !== 8 : end !== 0;
  return word + (closed ? withEnd : without);
}
