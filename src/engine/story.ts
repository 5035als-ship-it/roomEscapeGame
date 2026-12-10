import { settings } from "./settings";
import { play } from "./sound";

/**
 * 컷신: 한 장씩 타자 치듯 글을 보여준다.
 * 클릭·Space·Enter → 글이 다 안 나왔으면 바로 다 보여주고, 다 나왔으면 다음 장.
 * Esc 나 "건너뛰기" → 컷신 끝.
 */
export function playStory(pages: string[]): Promise<void> {
  const root = document.getElementById("story")!;
  const textEl = document.getElementById("story-text")!;
  const pageEl = document.getElementById("story-page")!;
  const skipBtn = document.getElementById("story-skip")!;

  return new Promise((resolve) => {
    if (!pages.length) return resolve();
    let page = 0;
    let full = "";
    let typing: number | undefined;

    (document.activeElement as HTMLElement | null)?.blur();
    root.classList.remove("hidden");

    function stopTyping() {
      clearInterval(typing);
      typing = undefined;
      textEl.textContent = full;
      root.classList.add("ready");
    }

    function show() {
      full = pages[page];
      pageEl.textContent = `${page + 1} / ${pages.length}`;
      root.classList.remove("ready");
      textEl.textContent = "";
      textEl.classList.remove("fx-story");
      void textEl.offsetWidth;
      textEl.classList.add("fx-story");
      let n = 0;
      clearInterval(typing);
      if (settings().instantText) {
        textEl.textContent = full;
        root.classList.add("ready");
        typing = undefined;
        return;
      }
      typing = window.setInterval(() => {
        n++;
        textEl.textContent = full.slice(0, n);
        if (n % 3 === 0 && full[n - 1].trim()) play("type");
        if (n >= full.length) stopTyping();
      }, 38);
    }

    function next() {
      if (typing !== undefined) return stopTyping();
      page++;
      if (page >= pages.length) finish();
      else {
        play("tap");
        show();
      }
    }

    function finish() {
      clearInterval(typing);
      root.removeEventListener("click", onClick);
      skipBtn.removeEventListener("click", onSkip);
      document.removeEventListener("keydown", onKey, true);
      root.classList.add("hidden");
      resolve();
    }

    const onClick = (e: Event) => {
      if (e.target === skipBtn) return;
      next();
    };
    const onSkip = () => finish();
    const onKey = (e: KeyboardEvent) => {
      // 게임 단축키(←/→ 등)가 컷신 뒤에서 동작하지 않도록 가로챈다
      e.stopPropagation();
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        next();
      } else if (e.key === "Escape") finish();
    };

    root.addEventListener("click", onClick);
    skipBtn.addEventListener("click", onSkip);
    document.addEventListener("keydown", onKey, true);
    show();
  });
}
