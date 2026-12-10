import type { Ctx, EffectName, GameConfig, GameState, Room, View3D } from "./types";
import { playStory } from "./story";
import { store } from "./storage";
import { isMuted, play, toggleMute, type SoundName } from "./sound";
import { isMusicOn, moodForRoom, setMood, toggleMusic } from "./music";
import { supportsWebGL } from "./webgl";
import { cleanName, cleanText, hostSession, joinSession, makeCode, MAX_PLAYERS, normalizeCode, type GameMsg, type NetHandlers, type NetSession, type Player } from "./net";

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

const VIEW_KEY = "roomEscape:view";
const NAME_KEY = "roomEscape:name";
const COOP_CODE_KEY = "roomEscape:coopCode";
/** 저장 이름 앞부분. 혼자 할 때 / 함께하기 방장 / 함께하기 손님 의 진행 상황을 따로 보관한다 */
const NS_SOLO = "roomEscape:";
const NS_HOST = "roomEscape:coop:";
const NS_GUEST = "roomEscape:guest:";
let ns = NS_SOLO;
const storageKey = (room: Room) => `${ns}${room.id}`;
const currentKey = () => `${ns}current`;
const SCENE_NAME: Record<string, string> = { north: "북쪽", east: "동쪽", south: "남쪽", west: "서쪽" };

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** 친구에게서 받은 진행 상황을 이 방에 맞는 값만 남겨 정리한다 (받은 데이터는 믿지 않는다) */
function sanitizeState(room: Room, raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const word = (v: unknown): v is string => typeof v === "string" && /^[\w-]{0,24}$/.test(v);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const inventory = Array.isArray(s.inventory) ? s.inventory.filter((i): i is string => typeof i === "string" && own(room.items, i)) : [];
  const flags: Record<string, boolean> = {};
  if (s.flags && typeof s.flags === "object") for (const [k, v] of Object.entries(s.flags)) if (word(k)) flags[k] = !!v;
  const inputs: Record<string, string[]> = {};
  if (s.inputs && typeof s.inputs === "object")
    for (const [k, v] of Object.entries(s.inputs)) if (word(k) && Array.isArray(v)) inputs[k] = v.filter(word).slice(0, 20);
  return {
    scene: typeof s.scene === "string" && own(room.scenes, s.scene) ? s.scene : room.startScene,
    inventory: [...new Set(inventory)],
    selected: null,
    flags,
    inputs,
    startedAt: num(s.startedAt) ?? Date.now(),
    finishedAt: num(s.finishedAt),
  };
}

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
  /** 본편 방은 앞 방을 탈출해야 열리고, 특별 스테이지는 함께하기 중에만 열린다 */
  const isUnlocked = (i: number) => (rooms[i].coop ? !!net : i === 0 || isCleared(i - 1));
  const mainRooms = rooms.filter((r) => !r.coop);

  let roomIndex = Number(store.get(currentKey())) || 0;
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
    return !busy && titleEl.classList.contains("hidden") && modalEl.classList.contains("hidden") && !isTyping();
  }

  /** 채팅 입력칸 등에 글을 쓰는 중이면 게임 단축키를 쓰지 않는다 */
  function isTyping() {
    const a = document.activeElement;
    return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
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
        if (r.coop && !net) return "";
        const mark = isCleared(i) ? "✅ " : isUnlocked(i) ? "" : "🔒 ";
        const num = r.coop ? "👥 특별" : `${i + 1}.`;
        return `<option value="${i}" ${isUnlocked(i) ? "" : "disabled"} ${i === roomIndex ? "selected" : ""}>${mark}${num} ${r.title}</option>`;
      })
      .join("");
  }

  /** 방에 들어간다. 처음 들어가는 방이면 이야기부터 보여준다. */
  async function enterRoom(i: number) {
    if (busy) return;
    const moved = i !== roomIndex;
    roomIndex = i;
    room = rooms[i];
    setMood(moodForRoom(room.id));
    store.set(currentKey(), String(i));
    closeModal();
    renderRoomSelect();
    if (net && moved) net.send({ t: "room", from: "", index: i }); // 함께하는 친구들도 같은 방으로
    lastShared = "";
    if (!loadState(room) && room.story?.length) {
      busy = true;
      await playStory(room.story);
      busy = false;
    }
    // 이야기를 보는 사이 친구가 먼저 시작했을 수 있어 다시 읽는다. 타이머는 이야기가 끝난 뒤부터
    state = loadState(room) ?? freshState(room);
    renderedScene = null;
    confettiEl.innerHTML = "";
    document.title = `${room.title} · H의 저택`;
    void setupView();
    render();
    save();
    sendState();
    sendPresence();
    replay(sceneEl, "fx-enter");
    say(state.finishedAt ? "이미 탈출한 방입니다! ↺ 버튼으로 다시 할 수 있어요." : room.intro);
    // 이야기를 보는 사이 다른 방으로 옮겨 갔다면 따라간다
    if (pendingRoom !== null && pendingRoom !== roomIndex) {
      const next = pendingRoom;
      pendingRoom = null;
      void enterRoom(next);
    }
    pendingRoom = null;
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
    sendState(messageEl.textContent ?? "");
    // 창구·문으로 다른 칸에 건너가면 친구들 목록의 내 위치도 바꾼다
    if (net && players.find((p) => p.id === net!.selfId)?.scene !== state.scene) sendPresence();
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

  function win(byFriend = false) {
    const firstTime = !state.finishedAt || byFriend;
    if (!state.finishedAt) state.finishedAt = Date.now();
    update();
    play("win");
    setMood("ending");
    effect("flash");
    if (firstTime) confetti();
    renderRoomSelect();
    const time = formatTime(state.finishedAt! - state.startedAt);
    const next = room.coop ? undefined : rooms[roomIndex + 1];
    const nextIsCoop = !!next?.coop;
    // 문 열리는 연출을 잠깐 보여준 뒤 결과창
    setTimeout(() => {
      openModal(`<div class="win">
        <h3>🎉 탈출 성공!</h3>
        <p>${room.winMessage}</p>
        <p>기록: <strong>${time}</strong></p>
        <button type="button" id="play-again">다시 하기</button>
        ${room.coop
          ? `<button type="button" id="to-title" class="primary">타이틀로</button>`
          : next && !nextIsCoop
          ? `<button type="button" id="next-room">다음 방으로 →</button>`
          : `<button type="button" id="epilogue" class="primary">에필로그 보기 📜</button>`}
      </div>`, (root) => {
        root.querySelector("#play-again")!.addEventListener("click", reset);
        root.querySelector("#next-room")?.addEventListener("click", () => enterRoom(roomIndex + 1));
        root.querySelector("#epilogue")?.addEventListener("click", showEpilogue);
        root.querySelector("#to-title")?.addEventListener("click", showTitle);
      });
    }, 900);
  }

  async function showEpilogue() {
    closeModal();
    const total = mainRooms.reduce((sum, r) => {
      const s = loadState(r);
      return s?.finishedAt ? sum + (s.finishedAt - s.startedAt) : sum;
    }, 0);
    busy = true;
    setMood("ending");
    await playStory([...config.epilogue, `— THE END —\n\n총 탈출 기록 ${formatTime(total)}`]);
    busy = false;
    showTitle();
  }

  // ── 타이틀 화면 ─────────────────────────────
  function hasProgress() {
    return rooms.some((r) => loadState(r));
  }

  // 타이틀 뒤의 3D 저택 풍경 (WebGL 이 되면). 처음 보일 때 불러온다
  let title3d: import("./title3d").Title3D | null = null;
  let title3dLoading = false;
  function startTitle3D() {
    if (title3d) return title3d.setActive(true);
    if (title3dLoading || !webgl) return;
    title3dLoading = true;
    void import("./title3d")
      .then(({ mountTitle3D }) => {
        title3d = mountTitle3D(titleEl);
        title3d.setActive(!titleEl.classList.contains("hidden"));
        requestAnimationFrame(() => titleEl.classList.add("has-3d"));
      })
      .catch((err) => console.warn("타이틀 3D 를 불러오지 못했습니다", err));
  }

  function showTitle() {
    releasePointer();
    closeModal();
    startTitle3D();
    setMood("title");
    const cleared = mainRooms.filter((r) => loadState(r)?.finishedAt).length;
    continueBtn.hidden = !hasProgress() && !net;
    continueBtn.textContent = net ? "함께하기로 돌아가기" : "이어하기";
    $("btn-new").hidden = !!net;
    $("btn-coop").textContent = net ? "👥 함께하기 정보" : "👥 친구와 함께";
    $("title-progress").textContent = hasProgress() ? `탈출한 방 ${cleared} / ${mainRooms.length}` : "";
    titleEl.classList.remove("hidden");
  }

  function hideTitle() {
    titleEl.classList.add("hidden");
    title3d?.setActive(false);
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
      get state() {
        return state; // 친구 진행이 들어와 state 가 바뀌어도 늘 지금 것을 가리키게
      },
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

  function renderMusic() {
    for (const b of [$("music-btn"), $("title-music")]) {
      b.textContent = "🎵";
      b.classList.toggle("off", !isMusicOn());
      b.title = isMusicOn() ? "배경음악 끄기" : "배경음악 켜기";
    }
  }
  for (const id of ["music-btn", "title-music"])
    $(id).addEventListener("click", () => {
      toggleMusic();
      renderMusic();
    });
  renderMusic();

  $("title-mute").addEventListener("click", () => {
    toggleMute();
    renderMute();
  });

  function renderMute() {
    $("title-mute").textContent = isMuted() ? "🔇" : "🔊";
    $("title-mute").title = isMuted() ? "모든 소리 켜기" : "모든 소리 끄기";
    muteBtn.title = isMuted() ? "모든 소리 켜기" : "모든 소리 끄기";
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

  // 개발 중 테스트용: 콘솔에서 __rx.hit("핫스팟", {data}) 로 클릭을 흉내 낸다 (배포판엔 없음)
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __rx: {
        hit(id: string, data: Record<string, string> = {}) {
          const el = document.createElement("div");
          el.setAttribute("data-hotspot", id);
          for (const [k, v] of Object.entries(data)) el.setAttribute(`data-${k}`, v);
          const h = room.hotspots[id];
          if (!h) return `없는 핫스팟: ${id}`;
          h(makeCtx(el, () => {}));
          update();
          return messageEl.textContent;
        },
        select(id: string | null) {
          state.selected = id;
          update();
        },
        go(scene: string) {
          state.scene = scene;
          update();
        },
        state: () => state,
        hotspots: () => Object.keys(room.hotspots),
      },
    });
  }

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
    sendPresence();
  }
  $("nav-left").addEventListener("click", () => turn("left"));
  $("nav-right").addEventListener("click", () => turn("right"));
  document.addEventListener("keydown", (e) => {
    if (busy || !titleEl.classList.contains("hidden") || isTyping()) return;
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
    const msg = net
      ? "이 방을 처음부터 다시 시작할까요? 함께하는 친구들의 진행 상황도 함께 지워집니다."
      : "이 방을 처음부터 다시 시작할까요? 진행 상황이 지워집니다.";
    void ask(msg).then((ok) => ok && reset());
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

  // ── 함께하기 (멀티플레이) ─────────────────────────────
  let net: NetSession | null = null;
  let players: Player[] = [];
  let lastShared = ""; // 마지막으로 보내거나 받은 공유 상태 (같은 걸 되돌려 보내지 않게)
  let pendingRoom: number | null = null;
  const coopPanel = $("coop-panel");
  const coopPlayers = $("coop-players");
  const coopFeed = $("coop-feed");
  const coopBtn = $("coop-btn");

  /** 벽(scene)과 손에 든 아이템은 각자 따로. 나머지(아이템·장치·타이머)는 함께 쓴다 */
  const sharedKey = (s: GameState) => room.id + JSON.stringify({ ...s, scene: 0, selected: 0 });

  function sendState(note?: string) {
    if (!net || busy) return;
    const key = sharedKey(state);
    if (key === lastShared) return;
    lastShared = key;
    net.send({ t: "state", from: "", roomId: room.id, state, note: note ? cleanText(note, 160) : undefined });
  }

  function sendPresence() {
    if (!net) return;
    net.send({ t: "presence", from: "", room: roomIndex, scene: state.scene });
    const me = players.find((p) => p.id === net!.selfId);
    if (me) Object.assign(me, { room: roomIndex, scene: state.scene });
    renderPlayers();
  }

  const playerOf = (id: string) => players.find((p) => p.id === id);

  function renderPlayers() {
    coopBtn.querySelector("span")!.textContent = String(players.length || 1);
    coopPlayers.replaceChildren(
      ...players.map((p) => {
        const li = document.createElement("li");
        li.style.setProperty("--c", p.color);
        const where = p.room !== roomIndex ? rooms[p.room]?.title ?? "" : room.sceneLabels?.[p.scene] ?? SCENE_NAME[p.scene] ?? "";
        li.textContent = `${p.host ? "👑 " : ""}${p.name}${net && p.id === net.selfId ? " (나)" : ""}`;
        if (where) {
          const small = document.createElement("small");
          small.textContent = ` · ${where}`;
          li.append(small);
        }
        return li;
      })
    );
  }

  /** 친구 행동·채팅을 아래 알림 줄에 띄운다 (글자는 textContent 로만 넣는다) */
  function feed(fromId: string | null, text: string, kind: "act" | "chat" | "sys" = "act") {
    const p = fromId ? playerOf(fromId) : undefined;
    const li = document.createElement("li");
    li.className = `feed-${kind}`;
    if (p) {
      const who = document.createElement("b");
      who.style.color = p.color;
      who.textContent = p.name;
      li.append(who, kind === "chat" ? " 💬 " : " · ");
    }
    li.append(text);
    coopFeed.append(li);
    while (coopFeed.children.length > 5) coopFeed.firstElementChild!.remove();
  }

  function applyRemoteState(msg: Extract<GameMsg, { t: "state" }>) {
    const r = rooms.find((x) => x.id === msg.roomId);
    if (!r) return;
    const incoming = sanitizeState(r, msg.state);
    if (!incoming) return;
    if (msg.note) feed(msg.from, cleanText(msg.note, 160));
    if (r === room && !busy) {
      const wasFinished = !!state.finishedAt;
      const gained = incoming.inventory.some((i) => !state.inventory.includes(i));
      const keep = state.selected && incoming.inventory.includes(state.selected) ? state.selected : null;
      state = { ...incoming, scene: state.scene, selected: keep };
      lastShared = sharedKey(state);
      render();
      save();
      renderRoomSelect();
      if (!wasFinished && state.finishedAt) return win(true);
      play(gained ? "pickup" : "tap");
    } else {
      const prev = loadState(r);
      store.set(storageKey(r), JSON.stringify({ ...incoming, scene: prev?.scene ?? incoming.scene }));
      renderRoomSelect();
    }
  }

  const handlers: NetHandlers = {
    onMessage(msg) {
      if (msg.t === "state") return applyRemoteState(msg);
      if (msg.t === "presence") return renderPlayers();
      if (msg.t === "chat") {
        play("select");
        return feed(msg.from, cleanText(msg.text));
      }
      if (msg.t === "room") {
        const i = Number(msg.index);
        if (!rooms[i] || i === roomIndex) return;
        feed(msg.from, `${rooms[i].title}(으)로 이동했어요`, "sys");
        if (busy) pendingRoom = i;
        else {
          closeModal();
          void enterRoom(i);
        }
      }
    },
    onPlayers(list) {
      const before = new Set(players.map((p) => p.id));
      const after = new Set(list.map((p) => p.id));
      for (const p of list) if (before.size && !before.has(p.id)) feed(null, `👋 ${p.name}님이 들어왔어요`, "sys");
      for (const p of players) if (!after.has(p.id)) feed(null, `🚪 ${p.name}님이 나갔어요`, "sys");
      players = list;
      renderPlayers();
    },
    onClosed(reason) {
      leaveCoop();
      openModal(`<h3>함께하기가 끝났어요</h3><p>${reason}</p><p class="small-note">혼자 하던 진행 상황으로 돌아왔어요.</p>`);
    },
    snapshot() {
      save();
      const saves: Record<string, GameState> = {};
      for (const r of rooms) {
        const s = loadState(r);
        if (s) saves[r.id] = s;
      }
      return { room: roomIndex, saves };
    },
  };

  function inviteLink(code: string) {
    return `${location.origin}${location.pathname}?join=${code}`;
  }

  function startCoopUI(session: NetSession) {
    net = session;
    players = [...session.players];
    coopPanel.hidden = false;
    coopBtn.hidden = false;
    coopFeed.replaceChildren();
    const url = new URL(location.href);
    url.searchParams.set("join", session.code);
    history.replaceState(null, "", url);
    renderPlayers();
  }

  function leaveCoop() {
    net?.leave();
    net = null;
    players = [];
    pendingRoom = null;
    coopPanel.hidden = true;
    coopBtn.hidden = true;
    const url = new URL(location.href);
    url.searchParams.delete("join");
    history.replaceState(null, "", url);
    ns = NS_SOLO;
    roomIndex = Number(store.get(currentKey())) || 0;
    if (!rooms[roomIndex] || !isUnlocked(roomIndex)) roomIndex = 0;
    room = rooms[roomIndex];
    state = loadState(room) ?? freshState(room);
    renderRoomSelect();
    void setupView();
    showTitle();
  }

  function coopError(err: unknown) {
    const e = err as { type?: string; message?: string };
    if (e?.type === "browser-incompatible") return "이 브라우저는 함께하기를 지원하지 않아요.";
    if (e?.type === "network" || e?.type === "server-error" || e?.type === "socket-error" || e?.message === "timeout")
      return "연결 서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
    return e?.message || "연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  }

  async function hostCoop(name: string, status: HTMLElement) {
    status.textContent = "방을 여는 중…";
    let code = normalizeCode(store.get(COOP_CODE_KEY) ?? "");
    if (code.length !== 6) code = makeCode();
    let session: NetSession;
    try {
      session = await hostSession(name, code, handlers);
    } catch (err) {
      // 같은 코드가 아직 쓰이는 중이면(다른 탭 등) 새 코드로
      if ((err as { type?: string }).type !== "unavailable-id") return void (status.textContent = coopError(err));
      try {
        code = makeCode();
        session = await hostSession(name, code, handlers);
      } catch (err2) {
        return void (status.textContent = coopError(err2));
      }
    }
    store.set(COOP_CODE_KEY, code);
    ns = NS_HOST;
    // 처음 방을 여는 거면 혼자 하던 진행 상황을 가져와 이어서 한다
    if (!rooms.some((r) => loadState(r))) {
      for (const r of rooms) {
        const solo = store.get(`${NS_SOLO}${r.id}`);
        if (solo) store.set(storageKey(r), solo);
      }
      store.set(currentKey(), store.get(`${NS_SOLO}current`) ?? "0");
    }
    startCoopUI(session);
    closeModal();
    hideTitle();
    roomIndex = Number(store.get(currentKey())) || 0;
    if (!rooms[roomIndex] || !isUnlocked(roomIndex)) roomIndex = 0;
    await enterRoom(roomIndex);
    showInvite();
  }

  async function joinCoop(name: string, rawCode: string, status: HTMLElement) {
    const code = normalizeCode(rawCode);
    if (code.length !== 6) return void (status.textContent = "초대 코드 6자리를 입력해 주세요.");
    status.textContent = "친구 방에 연결하는 중…";
    try {
      const session = await joinSession(name, code, handlers);
      ns = NS_GUEST;
      for (const r of rooms) store.remove(storageKey(r));
      for (const [id, s] of Object.entries(session.welcome.saves ?? {})) {
        const r = rooms.find((x) => x.id === id);
        const clean = r && sanitizeState(r, s);
        if (clean) store.set(storageKey(r), JSON.stringify(clean));
      }
      startCoopUI(session);
      closeModal();
      hideTitle();
      const i = Number(session.welcome.room);
      roomIndex = -1; // 같은 방 번호라도 새로 들어가게
      await enterRoom(rooms[i] ? i : 0);
      feed(null, "🎉 친구 방에 들어왔어요! 아이템과 장치는 함께 쓰고, 보는 벽은 각자 골라요.", "sys");
    } catch (err) {
      status.textContent = coopError(err);
    }
  }

  function showCoopMenu(prefillCode = "") {
    const name = store.get(NAME_KEY) ?? "";
    openModal(
      `<h3>👥 친구와 함께</h3>
       <p>최대 ${MAX_PLAYERS}명이 같은 방에서 함께 퍼즐을 풀어요.<br/>아이템과 장치는 함께 쓰고, 보는 벽은 각자 골라요.</p>
       <label class="coop-field">내 이름 <input id="coop-name" maxlength="12" autocomplete="nickname" placeholder="이름" /></label>
       <div class="coop-choice">
         <div class="coop-card">
           <b>방 만들기</b>
           <p class="small-note">초대 링크를 친구에게 보내요</p>
           <button type="button" class="primary" id="coop-host">방 만들기</button>
         </div>
         <div class="coop-card">
           <b>친구 방 참가</b>
           <input id="coop-code" maxlength="7" placeholder="초대 코드" autocapitalize="characters" autocomplete="off" />
           <button type="button" id="coop-join">참가하기</button>
         </div>
       </div>
       <p id="coop-status" class="coop-status" aria-live="polite"></p>`,
      (root) => {
        const nameEl = root.querySelector<HTMLInputElement>("#coop-name")!;
        const codeEl = root.querySelector<HTMLInputElement>("#coop-code")!;
        const status = root.querySelector<HTMLElement>("#coop-status")!;
        nameEl.value = name;
        codeEl.value = prefillCode;
        const go = (fn: () => Promise<void>) => {
          const n = cleanName(nameEl.value);
          store.set(NAME_KEY, n);
          root.querySelectorAll("button").forEach((b) => (b.disabled = true));
          void fn().finally(() => root.querySelectorAll("button").forEach((b) => (b.disabled = false)));
        };
        root.querySelector("#coop-host")!.addEventListener("click", () => go(() => hostCoop(nameEl.value, status)));
        root.querySelector("#coop-join")!.addEventListener("click", () => go(() => joinCoop(nameEl.value, codeEl.value, status)));
        codeEl.addEventListener("keydown", (e) => e.key === "Enter" && root.querySelector<HTMLButtonElement>("#coop-join")!.click());
        (prefillCode ? (name ? root.querySelector<HTMLElement>("#coop-join")! : nameEl) : nameEl).focus();
      }
    );
  }

  function showInvite() {
    if (!net) return showCoopMenu();
    const link = inviteLink(net.code);
    const canShare = typeof navigator.share === "function";
    openModal(
      `<h3>👥 함께하기</h3>
       <p class="small-note">초대 코드</p>
       <div class="coop-code">${net.code}</div>
       <div class="coop-link"><input id="coop-link" readonly /><button type="button" id="coop-copy" class="primary">링크 복사</button>
         ${canShare ? `<button type="button" id="coop-share">공유</button>` : ""}</div>
       <ul class="coop-list" id="coop-list"></ul>
       <p class="small-note">${net.isHost
         ? "이 창을 닫으면 방이 끝나요. 진행 상황은 이 기기에 저장돼서, 나중에 다시 방을 만들면 같은 코드로 이어서 할 수 있어요."
         : "방을 만든 친구가 창을 닫으면 함께하기가 끝나요."}</p>
       <button type="button" id="coop-leave">함께하기 나가기</button>`,
      (root) => {
        root.querySelector<HTMLInputElement>("#coop-link")!.value = link;
        root.querySelector("#coop-list")!.replaceChildren(...[...coopPlayers.children].map((li) => li.cloneNode(true)));
        const copyBtn = root.querySelector<HTMLButtonElement>("#coop-copy")!;
        copyBtn.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(link);
          } catch {
            root.querySelector<HTMLInputElement>("#coop-link")!.select();
            document.execCommand("copy");
          }
          copyBtn.textContent = "복사했어요 ✓";
        });
        root.querySelector("#coop-share")?.addEventListener("click", () => {
          void navigator.share({ title: "H의 저택 — 같이 탈출하자!", text: `초대 코드 ${net?.code}`, url: link }).catch(() => {});
        });
        root.querySelector("#coop-leave")!.addEventListener("click", async () => {
          if (await ask(net?.isHost ? "방을 닫을까요? 친구들도 함께하기가 끝나요." : "함께하기에서 나갈까요?")) leaveCoop();
        });
      }
    );
  }

  $("btn-coop").addEventListener("click", () => {
    play("select");
    if (net) showInvite();
    else showCoopMenu();
  });
  coopBtn.addEventListener("click", () => {
    play("select");
    showInvite();
  });
  $("coop-chat").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>("coop-chat-input");
    const text = cleanText(input.value);
    if (!text || !net) return;
    net.send({ t: "chat", from: "", text });
    feed(net.selfId, text, "chat");
    input.value = "";
  });
  window.addEventListener("beforeunload", () => net?.leave());

  // 처음엔 타이틀 화면. 뒤에는 현재 방을 미리 그려두되 저장은 하지 않는다.
  renderMute();
  renderRoomSelect();
  void setupView();
  showTitle();
  // 초대 링크로 들어왔으면 바로 참가 창을 띄운다
  const invited = normalizeCode(new URLSearchParams(location.search).get("join") ?? "");
  if (invited.length === 6) showCoopMenu(invited);
}
