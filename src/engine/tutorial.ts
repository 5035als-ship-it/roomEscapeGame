/**
 * 첫 방에 처음 들어왔을 때 화면 요소를 하나씩 비추며 조작법을 알려준다.
 */
import { read } from "./voice";
import { store } from "./storage";

const DONE_KEY = "roomEscape:tutorialDone";

interface Step {
  /** 비출 요소 (CSS 선택자). 없으면 가운데 말풍선만 */
  target?: string;
  title: string;
  text: string;
  /** 비춘 단추를 직접 눌러 보게 한다 */
  tryIt?: boolean;
  /** 이런 화면에서만 */
  only?: string;
}

const STEPS: Step[] = [
  { target: ".scene-wrap", title: "문이 잠겼어요!", text: "그림 속 물건을 눌러 살펴보세요. 단서를 찾아 문을 열면 탈출이에요." },
  { target: "#nav-right", title: "옆쪽도 볼까요?", text: "▶ 를 직접 눌러 보세요. 화면을 옆으로 밀어도 돼요.", tryIt: true },
  { target: ".inventory", title: "주운 물건은 가방에", text: "가방 속 물건을 누르면 손에 들어요. 손에 들고 문이나 상자를 누르면 써 볼 수 있어요." },
  { target: "#hint-btn", title: "막히면 💡", text: "다음에 할 일을 살짝 알려 줘요. 그림 구석의 🔍 는 누를 수 있는 곳을 반짝여 줘요." },
  { title: "📱 옆으로 눕혀 보세요", text: "휴대폰을 옆으로 눕히면 그림이 훨씬 크게 보여요.", only: "(orientation: portrait) and (max-width: 640px) and (pointer: coarse)" },
];

export function tutorialDone() {
  return store.get(DONE_KEY) === "1";
}

export function runTutorial(): Promise<void> {
  return new Promise((resolve) => {
    let i = 0;
    const steps = STEPS.filter((s) => !s.only || matchMedia(s.only).matches);
    let moving = 0;
    let shownStep = -1;
    const root = document.createElement("div");
    root.className = "tutorial";
    root.innerHTML = `<div class="tut-spot"></div>
      <div class="tut-bubble" role="dialog" aria-live="polite">
        <b class="tut-title"></b><p class="tut-text"></p>
        <div class="tut-foot"><span class="tut-count"></span>
          <button type="button" class="tut-skip">건너뛰기</button>
          <button type="button" class="tut-next primary">다음</button></div>
      </div>`;
    document.body.append(root);
    const spot = root.querySelector<HTMLElement>(".tut-spot")!;
    const bubble = root.querySelector<HTMLElement>(".tut-bubble")!;

    /** 비출 요소. 지금 화면에 없으면(자유 시점의 ▶ 등) null */
    const target = (s: Step) => {
      const el = s.target ? document.querySelector<HTMLElement>(s.target) : null;
      return el && el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden" ? el : null;
    };

    function show() {
      const s = steps[i];
      root.querySelector(".tut-title")!.textContent = s.title;
      root.querySelector(".tut-text")!.textContent = s.text;
      if (shownStep !== i) read(`${s.title}. ${s.text}`); // 화면을 돌려 다시 그릴 때는 또 읽지 않는다
      shownStep = i;
      root.querySelector(".tut-count")!.textContent = `${i + 1} / ${steps.length}`;
      root.querySelector(".tut-next")!.textContent = i === steps.length - 1 ? "시작하기" : "다음";
      root.querySelector<HTMLElement>(".tut-skip")!.hidden = i === steps.length - 1;
      const el = target(s);
      const r = el?.getBoundingClientRect() ?? null;
      root.classList.toggle("tut-try", !!s.tryIt && !!r);
      if (r) {
        const pad = 6;
        Object.assign(spot.style, { display: "block", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
        // 말풍선은 비춘 곳 아래, 자리가 없으면 위, 둘 다 없으면(눕힌 휴대폰의 큰 그림) 화면 아래쪽에 겹쳐서
        const bw = Math.min(360, window.innerWidth - 24);
        const left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), window.innerWidth - bw - 12);
        Object.assign(bubble.style, { width: `${bw}px`, left: `${left}px`, bottom: "", transform: "" });
        const h = bubble.offsetHeight;
        const top = r.bottom + 16 + h < window.innerHeight ? r.bottom + 16 : r.top - 16 - h > 0 ? r.top - 16 - h : window.innerHeight - h - 12;
        bubble.style.top = `${top}px`;
        root.classList.remove("tut-center");
      } else {
        spot.style.display = "none";
        Object.assign(bubble.style, { width: "", left: "", top: "", bottom: "" });
        root.classList.add("tut-center");
      }
    }

    function finish() {
      store.set(DONE_KEY, "1");
      clearTimeout(moving);
      window.removeEventListener("resize", show);
      root.remove();
      resolve();
    }

    const next = () => {
      i++;
      if (i >= steps.length) finish();
      else show();
    };
    root.querySelector(".tut-next")!.addEventListener("click", next);
    // 비춘 단추를 직접 누르면 진짜로 눌러 주고, 돌아가는 모습을 잠깐 본 뒤 다음으로
    root.addEventListener("click", (e) => {
      const s = steps[i];
      const el = s?.tryIt ? target(s) : null; // 마지막 장에서 끝낸 누름이 여기까지 올라오면 s 가 없다
      if (!el || moving || bubble.contains(e.target as Node)) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
      el.click();
      root.querySelector(".tut-title")!.textContent = "잘했어요! 👏";
      root.classList.remove("tut-try");
      moving = window.setTimeout(() => {
        moving = 0;
        next();
      }, 900);
    });
    root.querySelector(".tut-skip")!.addEventListener("click", finish);
    window.addEventListener("resize", show);
    show();
  });
}
