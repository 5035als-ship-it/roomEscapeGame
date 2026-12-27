import { storyArt } from "../data/storyart";
import { settings, updateSettings } from "./settings";
import { isMuted, play } from "./sound";
import type { StoryPage } from "./types";
import { canRead, isReading, read, stopReading } from "./voice";

/**
 * 컷신: 한 장씩 타자 치듯 글을 보여준다. 그림이 딸린 장은 글 위에 그림이 뜬다.
 * 그림이 없는 장에서는 앞 장의 그림을 그대로 둔다.
 * 클릭·Space·Enter → 글이 다 안 나왔으면 바로 다 보여주고, 다 나왔으면 다음 장.
 * Esc 나 "건너뛰기" → 컷신 끝.
 */
export function playStory(pages: StoryPage[]): Promise<void> {
  const root = document.getElementById("story")!;
  const artEl = document.getElementById("story-art")!;
  const textEl = document.getElementById("story-text")!;
  const pageEl = document.getElementById("story-page")!;
  const skipBtn = document.getElementById("story-skip")!;
  const readBtn = document.getElementById("story-read") as HTMLButtonElement;

  return new Promise((resolve) => {
    if (!pages.length) return resolve();
    let page = 0;
    let full = "";
    let typing: number | undefined;

    (document.activeElement as HTMLElement | null)?.blur();
    root.classList.remove("hidden");
    readBtn.hidden = !canRead() || isMuted();
    paintRead(readBtn);

    function stopTyping() {
      clearInterval(typing);
      typing = undefined;
      textEl.textContent = full;
      root.classList.add("ready");
    }

    function show() {
      const p = pages[page];
      full = typeof p === "string" ? p : p[1];
      stopReading();
      read(full);
      if (typeof p !== "string") {
        artEl.innerHTML = storyArt(p[0]);
        artEl.hidden = !artEl.innerHTML;
        artEl.classList.remove("fx-story");
        void artEl.offsetWidth;
        artEl.classList.add("fx-story");
      }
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
        if (n % 3 === 0 && full[n - 1].trim() && !isReading()) play("type");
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
      stopReading();
      root.removeEventListener("click", onClick);
      readBtn.removeEventListener("click", onRead);
      skipBtn.removeEventListener("click", onSkip);
      document.removeEventListener("keydown", onKey, true);
      root.classList.add("hidden");
      artEl.innerHTML = "";
      artEl.hidden = true;
      resolve();
    }

    const onClick = (e: Event) => {
      if (e.target === skipBtn) return;
      next();
    };
    const onSkip = () => finish();
    const onRead = (e: Event) => {
      e.stopPropagation();
      updateSettings({ readAloud: !settings().readAloud });
      paintRead(readBtn);
      if (settings().readAloud) read(full);
      else stopReading();
    };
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
    readBtn.addEventListener("click", onRead);
    document.addEventListener("keydown", onKey, true);
    show();
  });
}

function paintRead(b: HTMLButtonElement) {
  const on = settings().readAloud;
  b.textContent = on ? "🔊 읽어 주는 중" : "🔈 읽어 주기";
  b.setAttribute("aria-pressed", String(on));
}

/** 이야기 속 고르기. 고른 답의 번호를 돌려준다 (꼭 하나를 골라야 한다) */
export function askStory(question: StoryPage, options: { label: string; seen?: boolean }[]): Promise<number> {
  const root = document.getElementById("story")!;
  const artEl = document.getElementById("story-art")!;
  const textEl = document.getElementById("story-text")!;
  const pageEl = document.getElementById("story-page")!;
  const pickEl = document.getElementById("story-pick")!;
  return new Promise((resolve) => {
    root.classList.remove("hidden", "ready");
    root.classList.add("asking");
    pageEl.textContent = "";
    textEl.textContent = typeof question === "string" ? question : question[1];
    read([textEl.textContent, ...options.map((o) => o.label)].join(". "));
    artEl.innerHTML = typeof question === "string" ? "" : storyArt(question[0]);
    artEl.hidden = !artEl.innerHTML;
    pickEl.hidden = false;
    pickEl.replaceChildren(
      ...options.map((o, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = o.label + (o.seen ? "  ✓ 본 결말" : "");
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          play("select");
          stopReading();
          document.removeEventListener("keydown", onKey, true);
          pickEl.hidden = true;
          pickEl.replaceChildren();
          artEl.hidden = true;
          root.classList.remove("asking");
          root.classList.add("hidden");
          resolve(i);
        });
        return b;
      })
    );
    // 고르는 동안 게임 단축키가 뒤에서 동작하지 않게 (Tab·Enter 로 버튼은 누를 수 있다)
    const onKey = (e: KeyboardEvent) => e.stopPropagation();
    document.addEventListener("keydown", onKey, true);
    pickEl.querySelector("button")?.focus();
  });
}
