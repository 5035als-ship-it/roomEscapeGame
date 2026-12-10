/**
 * 첫 방에 처음 들어왔을 때 화면 요소를 하나씩 비추며 조작법을 알려준다.
 */
import { store } from "./storage";

const DONE_KEY = "roomEscape:tutorialDone";

interface Step {
  /** 비출 요소 (CSS 선택자). 없으면 가운데 말풍선만 */
  target?: string;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  { title: "H의 저택에 오신 걸 환영해요", text: "방 안의 물건을 살펴 단서를 모으고, 자물쇠를 풀어 탈출하는 게임이에요. 조작법을 짧게 알려드릴게요." },
  { target: ".scene-wrap", title: "살펴보기", text: "그림 속 물건을 누르면 자세히 보거나 집어요. 3D 화면에서는 가까이 다가가요." },
  { target: "#nav-right", title: "돌아보기", text: "◀ ▶ 버튼(또는 화면을 옆으로 밀기)으로 동서남북 벽을 돌아봐요." },
  { target: ".inventory", title: "아이템", text: "주운 아이템은 여기에 모여요. 아이템을 눌러 손에 든 채로 물건을 누르면 사용하고, 다른 아이템을 누르면 조합해요." },
  { target: "#look-btn", title: "주변 살피기", text: "뭘 눌러야 할지 모르겠으면 🔍 를 눌러요. 누를 수 있는 곳이 잠깐 반짝여요." },
  { target: "#hint-btn", title: "H의 쪽지 (힌트)", text: "막히면 힌트! 처음엔 살짝, 더 누르면 자세히, 마지막엔 정답까지 알려줘요. 본 힌트 수는 기록에 남아요." },
  { target: "#journal-btn", title: "단서 수첩", text: "본 단서와 글귀가 자동으로 적혀요. 메모도 남길 수 있어요." },
  { target: "#settings-btn", title: "설정", text: "글자 크기, 색 이름 표시, 고대비, 흔들림 줄이기, 진동을 바꿀 수 있어요. 이 안내도 다시 볼 수 있어요." },
];

export function tutorialDone() {
  return store.get(DONE_KEY) === "1";
}

export function runTutorial(): Promise<void> {
  return new Promise((resolve) => {
    let i = 0;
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

    function show() {
      const s = STEPS[i];
      root.querySelector(".tut-title")!.textContent = s.title;
      root.querySelector(".tut-text")!.textContent = s.text;
      root.querySelector(".tut-count")!.textContent = `${i + 1} / ${STEPS.length}`;
      root.querySelector(".tut-next")!.textContent = i === STEPS.length - 1 ? "시작하기" : "다음";
      const el = s.target ? document.querySelector<HTMLElement>(s.target) : null;
      const r = el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
      if (r) {
        const pad = 6;
        Object.assign(spot.style, { display: "block", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
        // 말풍선은 비춘 곳 아래(공간이 없으면 위)에
        const bw = Math.min(360, window.innerWidth - 24);
        const left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), window.innerWidth - bw - 12);
        const below = r.bottom + 16 + 170 < window.innerHeight;
        Object.assign(bubble.style, { width: `${bw}px`, left: `${left}px`, top: below ? `${Math.min(r.bottom + 16, window.innerHeight - 190)}px` : "", bottom: below ? "" : `${Math.max(12, window.innerHeight - r.top + 16)}px`, transform: "" });
        root.classList.remove("tut-center");
      } else {
        spot.style.display = "none";
        Object.assign(bubble.style, { width: "", left: "", top: "", bottom: "" });
        root.classList.add("tut-center");
      }
    }

    function finish() {
      store.set(DONE_KEY, "1");
      window.removeEventListener("resize", show);
      root.remove();
      resolve();
    }

    root.querySelector(".tut-next")!.addEventListener("click", () => {
      i++;
      if (i >= STEPS.length) finish();
      else show();
    });
    root.querySelector(".tut-skip")!.addEventListener("click", finish);
    window.addEventListener("resize", show);
    show();
  });
}
