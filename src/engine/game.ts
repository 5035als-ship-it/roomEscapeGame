import type { Ctx, EffectName, GameConfig, GameState, Room, View3D } from "./types";
import { playStory } from "./story";
import { store } from "./storage";
import { isMuted, play, toggleMute, type SoundName } from "./sound";
import { supportsWebGL } from "./webgl";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function freshState(room: Room): GameState {
  return {
    scene: room.startScene,
    inventory: [],
    selected: null,
    flags: {},
    inputs: {},
    startedAt: Date.now(),
    finishedAt: null,
  };
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** CSS 애니메이션 클래스를 다시 재생한다 */
function replay(el: Element, cls: string) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth; // reflow
  el.classList.add(cls);
  const done = (e: Event) => {
    if (e.target !== el) return;
    el.classList.remove(cls);
    el.removeEventListener("animationend", done);
  };
  el.addEventListener("animationend", done);
}

const CURRENT_KEY = "roomEscape:current";
const VIEW_KEY = "roomEscape:view";
const storageKey = (room: Room) => `roomEscape:${room.id}`;

function loadState(room: Room): GameState | null {
  try {
    const raw = store.get(storageKey(room));
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

/** 여러 방을 순서대로 플레이한다. 앞 방을 탈출해야 다음 방이 열린다. */
export function startGame(rooms: Room[], config: GameConfig) {
  const isCleared = (i: number) => !!loadState(rooms[i])?.finishedAt;
  const isUnlocked = (i: number) => i === 0 || isCleared(i - 1);

  let roomIndex = Number(store.get(CURRENT_KEY)) || 0;
  if (!rooms[roomIndex] || !isUnlocked(roomIndex)) roomIndex = 0;
  let room = rooms[roomIndex];
  let state: GameState = loadState(room) ?? freshState(room);
  let renderedScene: string | null = null;
  let newItem: string | null = null;

  const sceneEl = $("scene");
  const flashEl = $("flash");
  const messageEl = $("message");
  const inventoryEl = $("inventory");
  const modalEl = $("modal");
  const modalBox = modalEl.querySelector<HTMLElement>(".modal-box")!;
  const modalBody = $("modal-body");
  const timerEl = $("timer");
  const muteBtn = $("mute-btn");
  const confettiEl = $("confetti");
  const roomSelect = $<HTMLSelectElement>("room-select");
  const titleEl = $("title-screen");
  const continueBtn = $("btn-continue");
  const viewSelect = $<HTMLSelectElement>("view-mode");
  const backBtn = $("focus-back");
  let busy = false; // 컷신이 진행 중이면 true

  // ── 3D 화면 ─────────────────────────────
  let view3d: View3D | null = null;
  let viewToken = 0; // 불러오는 사이 방이 바뀌면 늦게 온 결과는 버린다
  // 화면 방식: 2D 그림 / 3D 고정 시점 / 3D 자유 시점
  type ViewMode = "2d" | "3d" | "free";
  const savedView = store.get(VIEW_KEY);
  let viewMode: ViewMode = savedView === "2d" || savedView === "free" ? savedView : "3d";
  const webgl = supportsWebGL();

  async function setupView() {
    const token = ++viewToken;
    view3d?.dispose();
    view3d = null;
    backBtn.hidden = true;
    sceneEl.classList.remove("is-3d");
    viewSelect.hidden = !room.view3d || !webgl;
    viewSelect.value = viewMode;
    setNavVisible(true);
    renderedScene = null;
    render();
    if (!room.view3d || viewMode === "2d" || !webgl) return;
    sceneEl.classList.add("is-loading");
    try {
      const v = await room.view3d();
      if (token !== viewToken) return v.dispose();
      sceneEl.innerHTML = "";
      sceneEl.classList.add("is-3d");
      v.mount(sceneEl);
      v.setMode(viewMode === "free" ? "free" : "fixed", { canControl });
      v.sync(state, true);
      view3d = v;
      setNavVisible(viewMode !== "free"); // 자유 시점은 ◀ ▶ 대신 마우스로 돈다
    } catch (err) {
      console.error("3D 화면을 불러오지 못했습니다", err);
    } finally {
      if (token === viewToken) sceneEl.classList.remove("is-loading");
    }
  }

  /** 자유 시점에서 키보드·마우스로 움직여도 되는 때 */
  function canControl() {
    return !busy && titleEl.classList.contains("hidden") && modalEl.classList.contains("hidden");
  }

  function isFree() {
    return !!view3d && viewMode === "free";
  }

  function setNavVisible(show: boolean) {
    for (const id of ["nav-left", "nav-right"]) $(id).style.visibility = show ? "" : "hidden";
  }

  /** 모달·타이틀이 뜨면 마우스 잠금을 풀어 버튼을 누를 수 있게 한다 */
  function releasePointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function save() {
    store.set(storageKey(room), JSON.stringify(state));
  }

  function renderRoomSelect() {
    roomSelect.innerHTML = rooms
      .map((r, i) => {
        const mark = isCleared(i) ? "✅ " : isUnlocked(i) ? "" : "🔒 ";
        return `<option value="${i}" ${isUnlocked(i) ? "" : "disabled"} ${i === roomIndex ? "selected" : ""}>${mark}${i + 1}. ${r.title}</option>`;
      })
      .join("");
  }

  /** 방에 들어간다. 처음 들어가는 방이면 이야기부터 보여준다. */
  async function enterRoom(i: number) {
    if (busy) return;
    roomIndex = i;
    room = rooms[i];
    store.set(CURRENT_KEY, String(i));
    closeModal();
    renderRoomSelect();
    const saved = loadState(room);
    if (!saved && room.story?.length) {
      busy = true;
      await playStory(room.story);
      busy = false;
    }
    state = saved ?? freshState(room); // 타이머는 이야기가 끝난 뒤부터
    renderedScene = null;
    confettiEl.innerHTML = "";
    document.title = `${room.title} · H의 저택`;
    void setupView();
    update();
    replay(sceneEl, "fx-enter");
    say(state.finishedAt ? "이미 탈출한 방입니다! ↺ 버튼으로 다시 할 수 있어요." : room.intro);
  }

  function say(message: string) {
    messageEl.textContent = message;
    replay(messageEl, "fx-message");
  }

  function render() {
    if (view3d) {
      view3d.sync(state, false); // 3D는 카메라가 돌아가는 것 자체가 전환 연출
    } else {
      const scene = room.scenes[state.scene];
      sceneEl.innerHTML = scene.render(state);
      if (renderedScene !== null && renderedScene !== state.scene) replay(sceneEl, "fx-enter");
    }
    renderedScene = state.scene;

    inventoryEl.innerHTML = state.inventory
      .map((id) => {
        const item = room.items[id];
        const cls = [state.selected === id && "selected", newItem === id && "fx-new"].filter(Boolean).join(" ");
        return `<li><button type="button" class="${cls}" data-item="${id}" title="${item.description}">
          <span class="icon">${item.icon}</span><span>${item.name}</span></button></li>`;
      })
      .join("");
    newItem = null;
  }

  function update() {
    render();
    save();
  }

  function effect(name: EffectName, target: "scene" | "modal" = "scene") {
    if (name === "flash") return replay(flashEl, "fx-flash");
    replay(target === "modal" ? modalBox : sceneEl, `fx-${name}`);
  }

  function openModal(html: string, onMount?: (root: HTMLElement) => void) {
    releasePointer();
    modalBody.innerHTML = html;
    modalEl.classList.remove("hidden");
    replay(modalBox, "fx-pop");
    onMount?.(modalBody);
  }

  /** 브라우저 confirm() 대신 쓰는 게임 안 확인창 (공유 페이지에선 confirm 이 막힘) */
  function ask(message: string): Promise<boolean> {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v: boolean) => {
        if (answered) return;
        answered = true;
        modalEl.removeEventListener("modal-closed", onClose);
        closeModal();
        resolve(v);
      };
      const onClose = () => done(false);
      openModal(
        `<h3>확인</h3><p>${message}</p>
         <div class="confirm-buttons">
           <button type="button" data-answer="no">취소</button>
           <button type="button" data-answer="yes" class="primary">확인</button>
         </div>`,
        (root) => {
          root.querySelector('[data-answer="yes"]')!.addEventListener("click", () => done(true));
          root.querySelector('[data-answer="no"]')!.addEventListener("click", () => done(false));
        }
      );
      modalEl.addEventListener("modal-closed", onClose);
    });
  }

  function closeModal() {
    modalEl.dispatchEvent(new Event("modal-closed"));
    modalEl.classList.add("hidden");
    modalBody.innerHTML = "";
  }

  function confetti() {
    const colors = ["#e0b354", "#c0392b", "#2f6fb5", "#2e8b57", "#e3b23c", "#f1e6d2"];
    confettiEl.innerHTML = Array.from({ length: 80 }, () => {
      const left = Math.random() * 100;
      const delay = Math.random() * 0.8;
      const dur = 2.2 + Math.random() * 1.6;
      const rot = Math.floor(Math.random() * 360);
      const color = colors[Math.floor(Math.random() * colors.length)];
      return `<span style="left:${left}%;background:${color};animation-delay:${delay}s;animation-duration:${dur}s;transform:rotate(${rot}deg)"></span>`;
    }).join("");
    setTimeout(() => (confettiEl.innerHTML = ""), 5000);
  }

  function win() {
    const firstTime = !state.finishedAt;
    if (firstTime) state.finishedAt = Date.now();
    update();
    play("win");
    effect("flash");
    if (firstTime) confetti();
    renderRoomSelect();
    const time = formatTime(state.finishedAt! - state.startedAt);
    const next = rooms[roomIndex + 1];
    // 문 열리는 연출을 잠깐 보여준 뒤 결과창
    setTimeout(() => {
      openModal(`<div class="win">
        <h3>🎉 탈출 성공!</h3>
        <p>${room.winMessage}</p>
        <p>기록: <strong>${time}</strong></p>
        <button type="button" id="play-again">다시 하기</button>
        ${next
          ? `<button type="button" id="next-room">다음 방으로 →</button>`
          : `<button type="button" id="epilogue" class="primary">에필로그 보기 📜</button>`}
      </div>`, (root) => {
        root.querySelector("#play-again")!.addEventListener("click", reset);
        root.querySelector("#next-room")?.addEventListener("click", () => enterRoom(roomIndex + 1));
        root.querySelector("#epilogue")?.addEventListener("click", showEpilogue);
      });
    }, 900);
  }

  async function showEpilogue() {
    closeModal();
    const total = rooms.reduce((sum, r) => {
      const s = loadState(r);
      return s?.finishedAt ? sum + (s.finishedAt - s.startedAt) : sum;
    }, 0);
    busy = true;
    await playStory([...config.epilogue, `— THE END —\n\n총 탈출 기록 ${formatTime(total)}`]);
    busy = false;
    showTitle();
  }

  // ── 타이틀 화면 ─────────────────────────────
  function hasProgress() {
    return rooms.some((r) => loadState(r));
  }

  function showTitle() {
    releasePointer();
    closeModal();
    const cleared = rooms.filter((_, i) => isCleared(i)).length;
    continueBtn.hidden = !hasProgress();
    $("title-progress").textContent = hasProgress() ? `탈출한 방 ${cleared} / ${rooms.length}` : "";
    titleEl.classList.remove("hidden");
  }

  function hideTitle() {
    titleEl.classList.add("hidden");
  }

  continueBtn.addEventListener("click", () => {
    play("select");
    hideTitle();
    void enterRoom(roomIndex);
  });
  $("btn-new").addEventListener("click", async () => {
    if (hasProgress() && !(await ask("모든 진행 상황을 지우고 처음부터 시작할까요?"))) return;
    play("select");
    rooms.forEach((r) => store.remove(storageKey(r)));
    hideTitle();
    void enterRoom(0);
  });
  $("home-btn").addEventListener("click", () => {
    play("select");
    showTitle();
  });

  function makeCtx(el: Element, onPlay: () => void): Ctx {
    return {
      state,
      el,
      say,
      has: (id) => state.inventory.includes(id),
      selected: () => state.selected,
      give(id) {
        if (!state.inventory.includes(id)) state.inventory.push(id);
        newItem = id;
        onPlay();
        play("pickup");
      },
      consume(id) {
        state.inventory = state.inventory.filter((i) => i !== id);
        if (state.selected === id) state.selected = null;
      },
      flag: (name) => !!state.flags[name],
      set(name, value = true) {
        state.flags[name] = value;
      },
      play(name: SoundName) {
        onPlay();
        play(name);
      },
      effect,
      openModal,
      closeModal,
      win() {
        onPlay();
        win();
      },
      update,
    };
  }

  function reset() {
    view3d?.focus(null);
    backBtn.hidden = true;
    store.remove(storageKey(room));
    state = freshState(room);
    confettiEl.innerHTML = "";
    closeModal();
    update();
    say(room.intro);
  }

  function renderMute() {
    muteBtn.textContent = isMuted() ? "🔇" : "🔊";
  }

  // ── 이벤트 연결 ─────────────────────────────
  /** 클로즈업으로 다가가거나(name) 물러난다(null) */
  function focus(name: string | null) {
    if (!view3d) return;
    if (name === view3d.focused()) return;
    view3d.focus(name);
    backBtn.hidden = !name;
    play("step");
  }

  /**
   * 3D 에서 고른 물체를 SVG 요소처럼 다룰 수 있게 data-* 를 가진 가짜 요소로 바꾼다.
   * 클로즈업 대상이면 먼저 다가가기만 하고 null 을 돌려준다.
   */
  function pick3d(x: number, y: number): Element | null {
    const hit = view3d?.pick(x, y);
    if (!hit) {
      // 클로즈업 중 빈 곳을 누르면 물러난다
      if (view3d?.focused()) focus(null);
      return null;
    }
    if (hit.tooFar) {
      say("손이 닿지 않는다. 좀 더 가까이 가보자.");
      return null;
    }
    if (hit.closeup) {
      focus(hit.closeup);
      return null;
    }
    const el = document.createElement("div");
    el.setAttribute("data-hotspot", hit.hotspot);
    for (const [k, v] of Object.entries(hit.data)) el.setAttribute(`data-${k}`, v);
    return el;
  }

  // 손가락으로 좌우로 밀면 방향을 돈다 (2D·3D 고정 시점). 민 뒤의 클릭은 무시한다
  let swipe: { x: number; y: number } | null = null;
  let swallowClick = false;
  sceneEl.addEventListener("pointerdown", (e) => {
    swipe = isFree() ? null : { x: e.clientX, y: e.clientY };
  });
  sceneEl.addEventListener("pointerup", (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && canControl()) {
      swallowClick = true; // 터치 기기는 민 뒤에 click 이 안 올 수도 있어서 잠시 뒤 풀어준다
      setTimeout(() => (swallowClick = false), 350);
      if (view3d?.focused()) focus(null);
      turn(dx < 0 ? "right" : "left");
    }
  });
  sceneEl.addEventListener("pointercancel", () => (swipe = null));

  sceneEl.addEventListener("click", (e) => {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    const target = view3d ? pick3d(e.clientX, e.clientY) : (e.target as Element).closest("[data-hotspot]");
    if (!target) return;
    const handler = room.hotspots[target.getAttribute("data-hotspot")!];
    if (!handler) return;
    let played = false;
    handler(makeCtx(target, () => (played = true)));
    if (!played) play("tap");
    update();
  });

  sceneEl.addEventListener("pointermove", (e) => {
    if (!view3d) return;
    sceneEl.style.cursor = view3d.hover(e.clientX, e.clientY) ? "pointer" : "";
  });
  sceneEl.addEventListener("pointerleave", () => view3d?.hover(-1e5, -1e5));

  backBtn.addEventListener("click", () => focus(null));
  // 오른쪽 클릭으로도 물러난다
  sceneEl.addEventListener("contextmenu", (e) => {
    if (!view3d?.focused()) return;
    e.preventDefault();
    focus(null);
  });

  viewSelect.addEventListener("change", () => {
    viewMode = viewSelect.value as ViewMode;
    store.set(VIEW_KEY, viewMode);
    play("select");
    viewSelect.blur(); // 방향키가 선택 상자를 바꾸지 않게
    void setupView();
  });

  inventoryEl.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLElement>("[data-item]");
    if (!btn) return;
    const id = btn.dataset.item!;
    // 다른 아이템을 든 채로 누르면 조합 시도
    const recipe = state.selected && state.selected !== id
      ? room.combine?.[[state.selected, id].sort().join("+")]
      : undefined;
    if (recipe) {
      let played = false;
      recipe(makeCtx(btn, () => (played = true)));
      if (!played) play("pickup");
      state.selected = null;
      update();
      return;
    }
    state.selected = state.selected === id ? null : id;
    const item = room.items[id];
    play("select");
    say(state.selected ? `${item.icon} ${item.name}을(를) 손에 들었다. ${item.description}` : `${item.name}을(를) 내려놓았다.`);
    update();
  });

  function turn(dir: "left" | "right") {
    if (view3d?.focused()) {
      backBtn.hidden = true; // 다른 벽으로 돌면 sync 에서 클로즈업이 풀린다
    }
    state.scene = room.scenes[state.scene][dir];
    play("step");
    update();
  }
  $("nav-left").addEventListener("click", () => turn("left"));
  $("nav-right").addEventListener("click", () => turn("right"));
  document.addEventListener("keydown", (e) => {
    if (busy || !titleEl.classList.contains("hidden")) return;
    if (e.key === "Escape") {
      if (!modalEl.classList.contains("hidden")) return closeModal();
      if (view3d?.focused()) return focus(null);
    }
    if (!modalEl.classList.contains("hidden")) return;
    // 숫자키로 인벤토리 선택 (자유 시점에서 마우스가 잠겨 있을 때 유용)
    if (/^[1-9]$/.test(e.key)) {
      inventoryEl.querySelectorAll<HTMLElement>("[data-item]")[Number(e.key) - 1]?.click();
      return;
    }
    if (isFree()) return; // 자유 시점에서 방향키는 걷기
    if (e.key === "ArrowLeft") turn("left");
    if (e.key === "ArrowRight") turn("right");
  });

  $("hint-btn").addEventListener("click", () => {
    play("select");
    say(`💡 ${room.hint(state)}`);
  });
  $("reset-btn").addEventListener("click", () => {
    void ask("이 방을 처음부터 다시 시작할까요? 진행 상황이 지워집니다.").then((ok) => ok && reset());
  });
  muteBtn.addEventListener("click", () => {
    toggleMute();
    renderMute();
    play("select");
  });

  $("modal-close").addEventListener("click", closeModal);
  modalEl.addEventListener("click", (e) => {
    if (e.target === modalEl) closeModal();
  });

  setInterval(() => {
    const end = state.finishedAt ?? Date.now();
    timerEl.textContent = formatTime(end - state.startedAt);
  }, 250);

  roomSelect.addEventListener("change", () => void enterRoom(Number(roomSelect.value)));

  // 처음엔 타이틀 화면. 뒤에는 현재 방을 미리 그려두되 저장은 하지 않는다.
  renderMute();
  renderRoomSelect();
  void setupView();
  showTitle();
}
