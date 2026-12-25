/**
 * 주변 살피기·친구 표시에 쓰는 네모. 화면을 많이 차지하는 물건(가까이 본 책상·칠판 등)은
 * 테두리가 화면 끝에 걸려 안 보이므로 가운데 부분만 표시한다.
 */
export function tameRect(r: DOMRect, area: DOMRect): DOMRect {
  // 화면 밖으로 넘치는 부분은 잘라낸다
  const l = Math.max(r.left, area.left);
  const t = Math.max(r.top, area.top);
  const w = Math.min(r.right, area.right) - l;
  const h = Math.min(r.bottom, area.bottom) - t;
  if (w * h < area.width * area.height * 0.5) return new DOMRect(l, t, w, h);
  const kw = Math.min(w, area.width * 0.45);
  const kh = Math.min(h, area.height * 0.45);
  return new DOMRect(l + (w - kw) / 2, t + (h - kh) / 2, kw, kh);
}
