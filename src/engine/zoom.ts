/**
 * 창 속 그림 크게 보기.
 * 휴대폰에서는 그림 속 글씨(단서일 때가 많다)가 너무 작아진다. 글씨가 작게 보이는 그림에만
 * 「누르면 크게」 를 붙이고, 누르면 화면 가득 펼쳐 손가락으로 밀어 가며 보게 한다.
 */

/** 이보다 작게 보이는 글씨가 있으면 (px) */
const SMALL = 11;
/** 펼쳤을 때 가장 작은 글씨의 크기 */
const READABLE = 17;

/** 화면에 보이는 크기로 그림 속 가장 작은 글씨. 글씨가 없으면 Infinity */
function smallestText(svg: SVGSVGElement): number {
  let min = Infinity;
  for (const t of svg.querySelectorAll("text")) {
    const m = t.getScreenCTM();
    if (!m || !t.textContent?.trim() || getComputedStyle(t).fillOpacity === "0") continue;
    min = Math.min(min, parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b));
  }
  return min;
}

/** 눌러서 움직이는 그림(퍼즐 판)은 건드리지 않는다. 자꾸 새로 그리는 그림은 감싼 칸에 data-live 를 단다 */
const plays = (svg: SVGSVGElement, root: HTMLElement) =>
  !!svg.parentElement?.closest("button, a, summary, [role=button], [data-hotspot], [data-live], svg") ||
  !!svg.querySelector("[role=button], [tabindex], [data-hotspot]") ||
  [...svg.querySelectorAll("*"), svg].some((e) => [...e.attributes].some((a) => a.name.startsWith("data-"))) ||
  !!svg.closest(".lk-body") ||
  getComputedStyle(svg).cursor === "pointer" ||
  !root.contains(svg);

let close: (() => void) | null = null;

/** 펼친 그림이 있으면 접는다. 접었으면 true */
export function closeZoom(): boolean {
  if (!close) return false;
  close();
  return true;
}

function open(svg: SVGSVGElement, from: MouseEvent, small: number) {
  closeZoom();
  const box = svg.getBoundingClientRect();
  const k = Math.min(4, Math.max(1.6, READABLE / small));
  const layer = document.createElement("div");
  layer.className = "zoom";
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-label", "크게 본 그림");
  const big = svg.cloneNode(true) as SVGSVGElement;
  big.removeAttribute("class");
  big.style.cssText = `width:${Math.round(box.width * k)}px;height:${Math.round(box.height * k)}px;max-width:none;max-height:none`;
  const x = document.createElement("button");
  x.type = "button";
  x.className = "zoom-close";
  x.textContent = "✕ 접기";
  const pan = document.createElement("div");
  pan.className = "zoom-pan";
  pan.append(big);
  layer.append(pan, x);
  document.getElementById("modal")!.append(layer);
  // 누른 자리가 가운데 오게
  pan.scrollLeft = (from.clientX - box.left) * k - pan.clientWidth / 2;
  pan.scrollTop = (from.clientY - box.top) * k - pan.clientHeight / 2;
  close = () => {
    layer.remove();
    close = null;
  };
  layer.addEventListener("click", (e) => {
    e.stopPropagation();
    close?.();
  });
  x.focus({ preventScroll: true });
}

/** 창을 열 때마다 부른다 */
export function offerZoom(root: HTMLElement) {
  for (const svg of root.querySelectorAll<SVGSVGElement>("svg")) {
    if (svg.getBoundingClientRect().width < 120 || plays(svg, root)) continue;
    const small = smallestText(svg);
    if (small >= SMALL) continue;
    svg.classList.add("can-zoom");
    svg.addEventListener("click", (e) => open(svg, e, small));
    if (!root.querySelector(".zoom-note")) {
      const note = document.createElement("p");
      note.className = "small-note zoom-note";
      note.textContent = "🔍 그림을 누르면 크게 보여요";
      svg.after(note);
    }
  }
}
