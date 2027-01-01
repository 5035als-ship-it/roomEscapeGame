import type { Ctx, EffectName, GameConfig, GameState, Room, StoryPage, View3D } from "./types";
import { askStory, playStory } from "./story";
import { store } from "./storage";
import { isMuted, play, toggleMute, type SoundName } from "./sound";
import { canRead, greet, read, stopReading } from "./voice";
import { isMusicOn, moodForRoom, setMood, toggleMusic } from "./music";
import { slowNetwork, supportsWebGL } from "./webgl";
import { tameRect } from "./rects";
import { applySettings, settings, updateSettings } from "./settings";
import { ACHIEVEMENTS, bestRecords, grant, recordClear, unlockedAchievements, type Achievement } from "./progress";
import { shareResult } from "./share";
import { runTutorial, tutorialDone } from "./tutorial";
import { josa } from "./josa";
import { closeZoom, offerZoom } from "./zoom";
import { applyPatch, copyState, diffState, sanitizePatch, sanitizeState, versionOf } from "./sync";
import { cleanName, cleanText, hostSession, joinSession, makeCode, MAX_PLAYERS, normalizeCode, type GameMsg, type NetHandlers, type NetSession, type Player } from "./net";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function freshState(room: Room, version = 0): GameState {
  return {
    scene: room.startScene,
    inventory: [...(room.startItems ?? [])],
    selected: null,
    flags: {},
    inputs: {},
    startedAt: Date.now(),
    finishedAt: null,
    version,
  };
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
/** 찾은 그림일기(방 id 목록)와 본 결말. 혼자 하든 함께 하든 이 기기에 같이 모인다 */
const DIARY_KEY = "roomEscape:diary";
const ENDINGS_KEY = "roomEscape:endings";
const NS_SOLO = "roomEscape:";
const NS_HOST = "roomEscape:coop:";
const NS_GUEST = "roomEscape:guest:";
let ns = NS_SOLO;
const storageKey = (room: Room) => `${ns}${room.id}`;
const currentKey = () => `${ns}current`;
const SCENE_NAME: Record<string, string> = { north: "북쪽", east: "동쪽", south: "남쪽", west: "서쪽" };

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
  /** 한 번이라도 탈출한 방 (↺ 로 다시 해도 기록은 남아 다음 방이 잠기지 않는다) */
  const clearedKey = () => `${ns}cleared`;
  const clearedIds = (): string[] => {
    try {
      const v = JSON.parse(store.get(clearedKey()) ?? "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  };
  const markCleared = (id: string) => {
    const ids = clearedIds();
    if (!ids.includes(id)) store.set(clearedKey(), JSON.stringify([...ids, id]));
  };
  const isCleared = (i: number) => !!loadState(rooms[i])?.finishedAt || clearedIds().includes(rooms[i].id);
  // 이 기록이 생기기 전에 깬 방들도 옮겨 둔다 (↺ 로 다시 해도 다음 방이 잠기지 않게)
  rooms.forEach((r) => {
    if (loadState(r)?.finishedAt) markCleared(r.id);
  });
  /** 본편 방은 앞 방을 탈출해야 열리고, 특별 스테이지는 함께하기 중에만 열린다 */
  /** 갈아엎은 방: 옛 방을 탈출했던 손님은 다음 방이 계속 열려 있게 */
  const clearedBefore = (i: number) =>
    (rooms[i].replaces ?? []).some((old) => {
      try {
        return !!JSON.parse(store.get(`${ns}${old}`) ?? "null")?.finishedAt;
      } catch {
        return false;
      }
    });
  const isUnlocked = (i: number) => (rooms[i].coop ? !!net : i === 0 || isCleared(i - 1) || clearedBefore(i - 1));
  const mainRooms = rooms.filter((r) => !r.coop);

  let roomIndex = Number(store.get(currentKey())) || 0;
  // 함께하기 전용 방에 있다가 새로 열면 친구 연결이 없으니 첫 방부터 (net 은 아래에서 만든다)
  if (!rooms[roomIndex] || rooms[roomIndex].coop || !isUnlocked(roomIndex)) roomIndex = 0;
  let room = rooms[roomIndex];
  let state: GameState = loadState(room) ?? freshState(room);
  /** 방의 답과 단서를 지금 진행 상황의 답 묶음에 맞춘다. state 를 새로 넣을 때마다 부른다 */
  const useVersion = () => room.vary?.(versionOf(room, state.version));
  useVersion();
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
  const wallEl = $("wall-name");
  const nextBtn = $("next-door");
  const hintBtn = $("hint-btn");
  const bubbleEl = $("modal-say");
  let bubbleTimer = 0;
  let modalFresh = false; // 방금(같은 누름에서) 연 창. 창 소개말은 창을 보면 되니 말풍선을 띄우지 않는다
  let busy = false; // 컷신이 진행 중이면 true

  // ── 3D 화면 ─────────────────────────────
  let view3d: View3D | null = null;
  let viewToken = 0; // 불러오는 사이 방이 바뀌면 늦게 온 결과는 버린다
  let viewFor: Room | null = null; // 지금 화면이 어느 방의 것인지 (만드는 중이어도)
  let viewVersion = 0; // 그 화면이 어느 답 묶음으로 그려졌는지
  const viewFits = () => viewFor === room && viewVersion === versionOf(room, state.version);
  // 화면 방식: 2D 그림 / 3D 고정 시점 / 3D 자유 시점
  type ViewMode = "2d" | "3d" | "free";
  const savedView = store.get(VIEW_KEY);
  // 처음 온 손님이 느린 인터넷이면 2D 부터 (3D 부품 약 500KB 를 받지 않는다). 화면 방식 메뉴에서 언제든 3D 로 바꿀 수 있다
  const slow = slowNetwork();
  // 타이머를 멈춘 시각 (아래 setInterval 참고). enterRoom 이 먼저 쓰므로 여기서 만든다
  let pausedFrom: number | null = null;
  let lastActiveSave = 0;
  /** 첫 안내. 3D 자유 시점에는 ◀ ▶ 버튼이 없으니 움직이는 방법을 바꿔 말한다 */
  function introText(): string {
    if (viewMode !== "free" || !room.view3d) return room.intro;
    const how = matchMedia("(pointer: coarse)").matches ? "화면을 끌고 아래 화살표로" : "마우스와 방향키로";
    return room.intro.replace(/◀ ▶ (?:로|를 눌러) (방을 )?둘러보/, `${how} $1둘러보`);
  }
  let viewMode: ViewMode = savedView === "2d" || savedView === "free" || savedView === "3d" ? savedView : slow ? "2d" : "3d";
  const webgl = supportsWebGL();

  async function setupView() {
    const token = ++viewToken;
    viewFor = room;
    viewVersion = versionOf(room, state.version);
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
      if (token === viewToken) await v.prepare(state);
      if (token !== viewToken) return v.dispose(); // 준비하는 사이 다른 방으로 갔으면
      sceneEl.innerHTML = "";
      sceneEl.classList.add("is-3d");
      v.mount(sceneEl);
      v.setMode(viewMode === "free" ? "free" : "fixed", { canControl });
      v.sync(state, true);
      view3d = v;
      v.onLost(() => rebuildView(token));
      v.setPaused(!titleEl.classList.contains("hidden"));
      setNavVisible(viewMode !== "free"); // 자유 시점은 ◀ ▶ 대신 마우스로 돈다
      renderWall();
    } catch (err) {
      console.error("3D 화면을 불러오지 못했습니다", err);
      if (token === viewToken) {
        viewFor = null; // 방에 다시 들어오면 3D 를 다시 불러 본다
        sceneEl.classList.remove("is-3d");
        render();
        say("3D 화면을 불러오지 못해서 그림으로 보여 줄게요. 새로고침하면 다시 3D로 볼 수 있어요.");
      }
    } finally {
      if (token === viewToken) sceneEl.classList.remove("is-loading");
    }
  }

  /** 브라우저가 그래픽 메모리를 비워 3D 화면이 사라졌을 때, 손님이 화면을 보고 있으면 바로 새로 만든다 */
  function rebuildView(token: number) {
    const again = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", again);
      if (token === viewToken) void setupView();
    };
    document.addEventListener("visibilitychange", again);
    setTimeout(again, 300);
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

  let lastSaved = "";
  function save() {
    lastSaved = JSON.stringify(state);
    store.set(storageKey(room), lastSaved);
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
    if (!loadState(room) && room.story?.length) {
      busy = true;
      await playStory(room.story);
      busy = false;
    }
    // 이야기를 보는 사이 친구가 먼저 시작했을 수 있어 다시 읽는다. 타이머는 이야기가 끝난 뒤부터
    const saved = loadState(room);
    state = saved ?? freshState(room);
    useVersion();
    shared = saved && copyState(saved); // 저장돼 있던 진행은 친구들도 이미 가지고 있다
    // 창을 닫았다가 며칠 뒤 돌아와도 그 사이 시간은 기록에 넣지 않는다
    if (!net && !state.finishedAt && state.activeAt && Date.now() - state.activeAt > 15_000) state.startedAt += Date.now() - state.activeAt;
    state.activeAt = Date.now();
    pausedFrom = null;
    renderedScene = null;
    confettiEl.innerHTML = "";
    document.title = `${room.title} · H의 저택`;
    // 타이틀 뒤에서 미리 만들어 둔 방이면 다시 만들지 않는다
    if (!viewFits()) void setupView();
    else view3d?.sync(state, true);
    render();
    save();
    sendState();
    sendPresence();
    replay(sceneEl, "fx-enter");
    say(state.finishedAt ? "이미 탈출한 방입니다! ↺ 버튼으로 다시 할 수 있어요." : introText());
    // 첫 방에 처음 들어오면 조작 안내
    if (i === 0 && !net && !tutorialDone() && !state.finishedAt) {
      busy = true;
      await new Promise((r) => setTimeout(r, 400));
      await runTutorial();
      busy = false;
    }
    // 이야기를 보는 사이 다른 방으로 옮겨 갔다면 따라간다
    if (pendingRoom !== null && pendingRoom !== roomIndex) {
      const next = pendingRoom;
      pendingRoom = null;
      void enterRoom(next);
    }
    pendingRoom = null;
  }

  function say(message: string) {
    messageEl.textContent = message.replace(/◀ ▶ (?=[로를])/g, "◀\u00a0▶\u00a0"); // 화살표 둘이 두 줄로 갈라지지 않게
    lastSay = Date.now();
    replay(messageEl, "fx-message");
    journalAdd(message);
    read(message);
    bubble(message);
  }

  /** 창이 떠 있으면 아래쪽 글이 그 뒤에 가려진다. 창 바로 위에 말풍선으로도 보여 준다 */
  function bubble(message: string) {
    if (modalFresh || modalEl.classList.contains("hidden")) return;
    // 답이 틀렸다는 글이 창 안에도 적혀 있으면 두 번 보여 주지 않는다
    const flat = (t: string) => t.replace(/\s+/g, "");
    if (flat(modalBody.textContent ?? "").includes(flat(message))) return;
    clearTimeout(bubbleTimer);
    bubbleEl.textContent = message;
    bubbleEl.hidden = false;
    replay(bubbleEl, "fx-message");
    // 창 안의 그림이 바뀐 뒤에 자리를 잰다. 위에 자리가 없으면 창의 제목 위에 겹친다
    requestAnimationFrame(() => {
      const box = modalBox.getBoundingClientRect();
      bubbleEl.style.top = `${Math.max(8, box.top - bubbleEl.offsetHeight - 10)}px`;
    });
    bubbleTimer = window.setTimeout(hideBubble, 2600 + message.length * 70);
  }
  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubbleEl.hidden = true;
  }

  function render() {
    if (view3d) {
      view3d.sync(state, false); // 3D는 카메라가 돌아가는 것 자체가 전환 연출
      backBtn.hidden = !view3d.focused(); // 다른 벽·다른 칸으로 가면 가까이 보기가 풀린다
    } else {
      const scene = room.scenes[state.scene];
      sceneEl.innerHTML = scene.render(state);
      if (renderedScene !== null && renderedScene !== state.scene) replay(sceneEl, "fx-enter");
    }
    renderedScene = state.scene;
    renderWall();
    nextBtn.hidden = !state.finishedAt;
    nextBtn.textContent = room.coop ? "🏠 타이틀로" : isLast() ? "📜 에필로그 보기" : "다음 방으로 →";

    inventoryEl.innerHTML = state.inventory
      .map((id) => {
        const item = room.items[id];
        const cls = [state.selected === id && "selected", newItem === id && "fx-new"].filter(Boolean).join(" ");
        return `<li><button type="button" class="${cls}" data-item="${id}" title="${esc(item.description)}">
          <span class="icon">${item.icon}</span><span class="name">${item.name}</span></button></li>`;
      })
      .join("");
    newItem = null;
  }

  /** 본편의 마지막 방인지 */
  function isLast() {
    const next = rooms[roomIndex + 1];
    return !next || !!next.coop;
  }
  nextBtn.addEventListener("click", () => {
    if (busy) return;
    play("select");
    if (room.coop) showTitle();
    else if (isLast()) void showEpilogue();
    else void enterRoom(roomIndex + 1);
  });

  /** 3D 화면 구석에 지금 보고 있는 벽 이름 (2D 그림에는 이미 적혀 있다). 힌트가 "북쪽 책상"처럼 말해서 필요하다 */
  function renderWall() {
    wallEl.hidden = !view3d;
    const name = room.sceneLabels?.[state.scene] ?? SCENE_NAME[state.scene] ?? "";
    if (wallEl.textContent !== name) wallEl.textContent = name;
  }

  // ── 오래 막혀 있으면 💡 를 반짝여 준다 ─────────────────────────────
  const stuckAfter = () => (settings().easy ? 60_000 : 150_000);
  let stuckFor = 0; // 새로 알아낸 것 없이 흐른 시간 (방을 하고 있을 때만 잰다)
  let progressKey = "";
  let nudged = false;
  let lastSay = 0;
  /** 물건을 얻거나 무언가 풀렸으면 처음부터 다시 잰다 */
  function watchProgress() {
    const key = `${room.id}|${state.startedAt}|${Object.keys(state.flags).filter((k) => state.flags[k]).length}|${state.inventory.join()}`;
    if (key === progressKey) return;
    progressKey = key;
    calm();
  }
  function calm() {
    stuckFor = 0;
    nudged = false;
    hintBtn.classList.remove("nudge");
  }
  function tickStuck(ms: number) {
    if (state.finishedAt || ms > 2000) return;
    stuckFor += ms;
    // 읽고 있는 글이나 열어 둔 창을 덮지 않게 조금 기다렸다가 말한다
    if (nudged || stuckFor < stuckAfter() || !modalEl.classList.contains("hidden") || Date.now() - lastSay < 9000) return;
    nudged = true;
    hintBtn.classList.add("nudge");
    say("💡 막혔나요? 반짝이는 💡 단추를 누르면 다음에 할 일을 살짝 알려 줄게요.");
  }

  function update() {
    render();
    save();
    watchProgress();
    sendState(messageEl.textContent ?? "");
    // 창구·문으로 다른 칸에 건너가면 친구들 목록의 내 위치도 바꾼다
    if (net && players.find((p) => p.id === net!.selfId)?.scene !== state.scene) sendPresence();
  }

  function effect(name: EffectName, target: "scene" | "modal" = "scene") {
    if (settings().reduceMotion) return;
    if (name === "flash") return replay(flashEl, "fx-flash");
    replay(target === "modal" ? modalBox : sceneEl, `fx-${name}`);
  }

  let modalText = "";
  let modalReadAt = 0;
  function openModal(html: string, onMount?: (root: HTMLElement) => void) {
    releasePointer();
    // 방금 한 말이면 남겨 둔다 (틀렸다고 말하고 창을 다시 그리는 자물쇠가 있다)
    if (Date.now() - lastSay > 60) hideBubble();
    if (modalEl.classList.contains("hidden")) {
      modalFresh = true;
      setTimeout(() => (modalFresh = false));
    }
    closeZoom();
    modalBody.innerHTML = html;
    modalEl.classList.remove("hidden");
    replay(modalBox, "fx-pop");
    onMount?.(modalBody);
    offerZoom(modalBody);
    // 새로 뜬 글만 읽는다 (자물쇠는 누를 때마다 창을 다시 그린다)
    const text = [...modalBody.querySelectorAll<HTMLElement>("h3, p:not(.small-note)")].filter((el) => el.offsetParent && !el.closest("button")).map((el) => el.innerText.trim()).filter(Boolean).join(". ").slice(0, 600);
    if (text && text !== modalText) {
      read(text);
      modalReadAt = Date.now();
    }
    modalText = text;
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
    closeZoom();
    modalEl.classList.add("hidden");
    modalBody.innerHTML = "";
    modalText = "";
    if (lastSay < modalReadAt) stopReading(); // 창을 연 뒤에 한 말(「철컥, 열렸다!」)은 끝까지 읽는다
    hideBubble();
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
    markCleared(room.id);
    update();
    play("win");
    setMood("ending");
    effect("flash");
    if (firstTime) confetti();
    renderRoomSelect();
    const ms = state.finishedAt! - state.startedAt;
    const time = formatTime(ms);
    const hints = state.hints ?? 0;
    let newBest = false;
    let earned: Achievement[] = [];
    if (firstTime) {
      ({ newBest, earned } = recordClear({
        roomId: room.id,
        roomIndex,
        ms,
        hints,
        sawAnswer: !!state.flags._hintAnswer,
        easy: !!state.flags._easy,
        coop: !!net && players.length > 1,
        coopRoom: !!room.coop,
        freeView: isFree(),
        mainTotal: mainRooms.length,
        mainCleared: mainRooms.filter((r) => isCleared(rooms.indexOf(r))).length,
      }));
      earned.forEach((a, k) => setTimeout(() => toast(`<b>${a.icon} 업적 달성!</b> ${esc(a.name)}`), 1600 + k * 700));
    }
    const roomNo = room.coop ? "특별 스테이지" : `${roomIndex + 1}번 방`;
    const next = room.coop ? undefined : rooms[roomIndex + 1];
    const nextIsCoop = !!next?.coop;
    // 이 방에 숨은 그림일기를 찾았는지 알려 준다 (나중에 다시 들어와 찾아도 된다)
    const page = config.diary.find((d) => d.room === room.id);
    const gotPage = !!page && readList(DIARY_KEY).includes(page.room);
    // 문 열리는 연출을 잠깐 보여준 뒤 결과창 (그 사이 타이틀로 갔거나 다른 방에 들어갔으면 띄우지 않는다)
    const won = room;
    setTimeout(() => {
      if (room !== won || !state.finishedAt || !titleEl.classList.contains("hidden")) return;
      openModal(`<div class="win">
        <h3>🎉 탈출 성공!</h3>
        <p>${room.winMessage}</p>
        <p class="win-record">⏱ <strong>${time}</strong> · 💡 힌트 ${hints}개${state.flags._easy ? " · 🌱 쉬움" : ""}${newBest ? ` <span class="badge">🏅 최고 기록!</span>` : ""}</p>
        ${page ? `<div class="win-diary ${gotPage ? "got" : ""}"><span>📖</span>${gotPage ? `<p>이 방의 그림일기를 찾았어요! <b>${diaryFound()} / ${config.diary.length}</b></p>` : `<p>이 방의 그림일기는 아직 숨어 있어요.<br/><small>숨은 곳: ${esc(page.clue)}</small></p><button type="button" id="find-diary">찾아보기</button>`}</div>` : ""}
        ${earned.length ? `<ul class="win-ach">${earned.map((a) => `<li>${a.icon} <b>${esc(a.name)}</b> <small>${esc(a.desc)}</small></li>`).join("")}</ul>` : ""}
        <div class="win-go">${room.coop
          ? `<button type="button" id="to-title" class="primary">타이틀로</button>`
          : next && !nextIsCoop
          ? `<button type="button" id="next-room" class="primary">다음 방으로 →</button>`
          : `<button type="button" id="epilogue" class="primary">에필로그 보기 📜</button>`}</div>
        <div class="win-more"><button type="button" id="share-result">📤 기록 공유</button>
        <button type="button" id="play-again">다시 하기${(room.versions ?? 1) > 1 ? " <small>🎲 답이 바뀌어요</small>" : ""}</button></div>
      </div>`, (root) => {
        root.querySelector("#play-again")!.addEventListener("click", reset);
        root.querySelector("#find-diary")?.addEventListener("click", () => {
          play("select");
          closeModal();
          say(`📖 그림일기가 숨은 곳: 「${page!.clue}」. 그런 물건을 찾아 눌러 보자.`);
        });
        const shareBtn = root.querySelector<HTMLButtonElement>("#share-result")!;
        shareBtn.addEventListener("click", async () => {
          shareBtn.disabled = true;
          const r = await shareResult({ roomNo, roomTitle: room.title, time, hints, coop: !!net && players.length > 1, difficulty: room.meta?.difficulty, url: `${location.origin}${location.pathname}` });
          shareBtn.disabled = false;
          shareBtn.textContent = r === "copied" ? "글을 복사하고 그림을 저장했어요 ✓" : r === "shared" ? "공유했어요 ✓" : "📤 기록 공유";
        });
        root.querySelector("#next-room")?.addEventListener("click", () => enterRoom(roomIndex + 1));
        root.querySelector("#epilogue")?.addEventListener("click", showEpilogue);
        root.querySelector("#to-title")?.addEventListener("click", showTitle);
      });
    }, 900);
  }

  async function showEpilogue() {
    if (busy) return;
    closeModal();
    const total = mainRooms.reduce((sum, r) => {
      const s = loadState(r);
      return s?.finishedAt ? sum + (s.finishedAt - s.startedAt) : sum;
    }, 0);
    busy = true;
    setMood("ending");
    await playStory(config.epilogue);
    await playEnding(total);
    busy = false;
    showTitle();
  }

  /** 결말 고르기 → 고른 결말 → (그림일기를 다 모았으면) 숨은 장면 → THE END */
  async function playEnding(total?: number) {
    const seen = readList(ENDINGS_KEY);
    const k = await askStory(config.endingQuestion, config.endings.map((e, i) => ({ label: e.label, seen: seen.includes(String(i)) })));
    if (!seen.includes(String(k))) store.set(ENDINGS_KEY, JSON.stringify([...seen, String(k)]));
    const whole = diaryFound() >= config.diary.length;
    const left = config.diary.length - diaryFound();
    await playStory([
      ...config.endings[k].pages,
      ...(whole ? config.secretEnding : []),
      `— THE END —\n\n${total ? `총 탈출 기록 ${formatTime(total)}\n` : ""}${
        whole ? "하나의 그림일기를 모두 모았다." : `아직 못 찾은 그림일기 ${left}장. 모두 모으면 마지막 장면이 하나 더 있다.`
      }`,
    ]);
    if (readList(ENDINGS_KEY).length >= config.endings.length) earn("endings");
    if (whole) earn("diary");
  }

  // ── 하나의 그림일기 (방마다 숨은 한 장) ─────────────────────────────
  function readList(key: string): string[] {
    try {
      const v = JSON.parse(store.get(key) ?? "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }
  const diaryFound = () => config.diary.filter((d) => readList(DIARY_KEY).includes(d.room)).length;
  /** 크레파스로 그린 것처럼 선이 살짝 삐뚤고 종이 결이 비치게 */
  const CRAYON = `<filter id="crayon" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="w"/><feTurbulence type="fractalNoise" baseFrequency=".5 .8" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 .97 0 0 0 0 .9 0 0 0 -4 1.75" result="g"/><feMerge><feMergeNode in="w"/><feMergeNode in="g"/></feMerge></filter>`;
  const drawing = (d: GameConfig["diary"][number]) =>
    `<svg class="diary-art" viewBox="0 0 160 110" role="img" aria-label="${esc(d.title)}">${CRAYON}<rect width="160" height="110" fill="#fff8e6"/><g filter="url(#crayon)">${d.art}</g></svg>`;
  const diaryHtml = (d: GameConfig["diary"][number]) =>
    `<div class="diary-page">${drawing(d)}<p>${esc(d.text)}</p><p class="diary-sign">— 하나</p></div>`;

  /** 이 방의 그림일기를 앨범에 넣는다. 새로 넣었으면 true */
  function keepDiary(roomId: string): boolean {
    const have = readList(DIARY_KEY);
    if (have.includes(roomId)) return false;
    store.set(DIARY_KEY, JSON.stringify([...have, roomId]));
    if (diaryFound() >= config.diary.length) setTimeout(() => earn("diary"), 1200);
    return true;
  }

  /** 누른 물건에 그림일기가 숨어 있었으면 꺼내 보여 준다 */
  function findDiary(hotspot: string): boolean {
    const d = config.diary.find((x) => x.room === room.id && x.hotspot === hotspot);
    if (!d || !keepDiary(d.room)) return false;
    state.flags._diary = true; // 함께하는 친구들의 앨범에도 들어간다
    say(`📖 ${d.found}`);
    play("paper");
    openModal(`<h3>📖 하나의 그림일기 <small>${diaryFound()} / ${config.diary.length}</small></h3><h4 class="diary-title">${esc(d.title)}</h4>${diaryHtml(d)}
      <p class="small-note">첫 화면의 「📖 이야기」에서 다시 볼 수 있어요.</p>`);
    return true;
  }

  function earn(id: string) {
    const a = grant(id);
    if (a) toast(`<b>${a.icon} 업적 달성!</b> ${esc(a.name)}`);
  }

  /** 이야기 앨범: 지나온 이야기 다시 보기 + 모은 그림일기 */
  function showAlbum(tab: "story" | "diary" = "diary") {
    const have = readList(DIARY_KEY);
    const chapters: { title: string; open: boolean; run: () => Promise<void> }[] = mainRooms.map((r, i) => ({
      title: `${i + 1}. ${r.title}`,
      open: i === 0 ? hasProgress() : !!loadState(r) || isCleared(i),
      run: () => playStory(r.story as StoryPage[]),
    }));
    const done = isCleared(rooms.indexOf(mainRooms[mainRooms.length - 1]));
    chapters.push({ title: "에필로그", open: done, run: async () => (await playStory(config.epilogue), await playEnding()) });
    openModal(
      `<h3>📖 이야기</h3>
       <div class="seg album-tabs"><button type="button" data-tab="diary" class="${tab === "diary" ? "on" : ""}">하나의 그림일기 ${diaryFound()} / ${config.diary.length}</button>
         <button type="button" data-tab="story" class="${tab === "story" ? "on" : ""}">지나온 이야기</button></div>
       ${
         tab === "diary"
           ? `<ul class="diary-grid">${config.diary
               .map((d, i) => {
                 const got = have.includes(d.room);
                 return got
                   ? `<li><button type="button" data-diary="${i}">${drawing(d)}<b>${i + 1}. ${esc(d.title)}</b></button></li>`
                   : `<li class="none"><span class="diary-blank">?</span><b>${i + 1}번 방</b><small>${esc(d.clue)}</small></li>`;
               })
               .join("")}</ul><p class="small-note">방마다 한 장씩 숨어 있어요. 이미 나온 방에 다시 들어가서 찾아도 돼요.</p>`
           : `<ul class="album-list">${chapters
               .map((c, i) => `<li><button type="button" data-chapter="${i}" ${c.open ? "" : "disabled"}>${c.open ? `▶ ${esc(c.title)}` : "🔒 아직 못 본 이야기"}</button></li>`)
               .join("")}</ul>`
       }`,
      (root) => {
        root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
          b.addEventListener("click", () => {
            play("select");
            showAlbum(b.dataset.tab as "story" | "diary");
          })
        );
        root.querySelectorAll<HTMLElement>("[data-diary]").forEach((b) =>
          b.addEventListener("click", () => {
            const d = config.diary[Number(b.dataset.diary)];
            play("paper");
            openModal(`<h3>📖 ${esc(d.title)}</h3>${diaryHtml(d)}<div class="confirm-buttons"><button type="button" id="diary-back">← 앨범으로</button></div>`, (r) =>
              r.querySelector("#diary-back")!.addEventListener("click", () => showAlbum("diary"))
            );
          })
        );
        root.querySelectorAll<HTMLElement>("[data-chapter]").forEach((b) =>
          b.addEventListener("click", async () => {
            if (busy) return;
            play("select");
            closeModal();
            busy = true;
            await chapters[Number(b.dataset.chapter)].run();
            busy = false;
            showAlbum("story");
          })
        );
      }
    );
  }
  $("btn-album").addEventListener("click", () => {
    play("select");
    showAlbum();
  });

  // ── 타이틀 화면 ─────────────────────────────
  function hasProgress() {
    return rooms.some((r) => loadState(r));
  }

  // 타이틀 뒤의 3D 저택 풍경 (WebGL 이 되면). 처음 보일 때 불러온다
  let title3d: import("./title3d").Title3D | null = null;
  let title3dLoading = false;
  function startTitle3D() {
    if (title3d) return title3d.setActive(true);
    if (title3dLoading || !webgl || slow) return; // 느린 인터넷이면 타이틀은 그림만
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
    const cleared = mainRooms.filter((r) => isCleared(rooms.indexOf(r))).length;
    continueBtn.hidden = !hasProgress() && !net;
    continueBtn.textContent = net ? "함께하기로 돌아가기" : "이어하기";
    $("btn-new").hidden = !!net;
    // 처음 온 손님에게는 「시작하기」 하나만 크게
    const first = !hasProgress() && !net;
    $("btn-new").textContent = first ? "▶ 시작하기" : "처음부터";
    $("btn-new").classList.toggle("primary", first);
    titleEl.classList.toggle("first-visit", first);
    $("btn-coop").textContent = net ? "👥 함께하기 정보" : "👥 친구와 함께";
    $("title-progress").textContent = hasProgress() ? `탈출한 방 ${cleared} / ${mainRooms.length}` : "";
    titleEl.classList.remove("hidden");
    view3d?.setPaused(true); // 가려져 안 보이는 방은 그리지 않는다
  }

  function hideTitle() {
    titleEl.classList.add("hidden");
    title3d?.setActive(false);
    view3d?.setPaused(false);
  }

  continueBtn.addEventListener("click", () => {
    play("select");
    hideTitle();
    void enterRoom(roomIndex);
  });
  $("btn-new").addEventListener("click", async () => {
    if (hasProgress() && !(await ask("모든 진행 상황을 지우고 처음부터 시작할까요?"))) return;
    play("select");
    rooms.forEach((r) => {
      store.remove(storageKey(r));
      store.remove(`${ns}journal:${r.id}`);
      store.remove(`${ns}memo:${r.id}`);
    });
    store.remove(`${ns}hintseen`);
    store.remove(clearedKey());
    store.remove(DIARY_KEY);
    store.remove(ENDINGS_KEY);
    hideTitle();
    void enterRoom(0);
  });
  $("home-btn").addEventListener("click", () => {
    play("select");
    showTitle();
  });

  function makeCtx(el: Element, onPlay: () => void): Ctx {
    const here = room;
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
        if (room !== here) return; // 문 열리는 소리를 기다리는 사이 다른 방으로 갔으면
        onPlay();
        win();
      },
      update,
    };
  }

  const nextVersion = () => (versionOf(room, state.version) + 1) % (room.versions ?? 1);
  const NEW_ANSWERS = "<b>🎲 답이 바뀌었어요!</b> 단서를 다시 찾아보세요";

  function reset() {
    view3d?.focus(null);
    backBtn.hidden = true;
    store.remove(storageKey(room));
    store.remove(journalKey());
    clearHintSeen(room.id);
    // 탈출한 방을 다시 하면 답이 다음 묶음으로 바뀐다. 풀다 만 방은 같은 답으로 처음부터
    const changed = !!state.finishedAt && nextVersion() !== versionOf(room, state.version);
    state = freshState(room, changed ? nextVersion() : versionOf(room, state.version));
    useVersion();
    confettiEl.innerHTML = "";
    closeModal();
    setMood(moodForRoom(room.id)); // 탈출 음악이 흐르고 있었을 수 있다
    shareAll(changed ? "이 방을 다시 시작했어요. 이번에는 답이 달라요" : "이 방을 처음부터 다시 시작했어요");
    if (!viewFits()) void setupView();
    update();
    say(introText());
    if (changed) toast(NEW_ANSWERS);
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
  let zoomTips = 0;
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
      // 처음 몇 번만 알려 준다
      if (zoomTips < 3) {
        zoomTips++;
        say("🔍 가까이 다가왔다. 살펴볼 물건을 한 번 더 눌러 보자.");
      }
      return null;
    }
    const el = document.createElement("div");
    el.setAttribute("data-hotspot", hit.hotspot);
    for (const [k, v] of Object.entries(hit.data)) el.setAttribute(`data-${k}`, v);
    return el;
  }

  /**
   * 2D 그림에서 누른 물건. 바로 그 자리에 없으면 둘레를 조금씩 넓혀 가며 찾는다.
   * 휴대폰에서는 책상 위 시계·편지 같은 물건이 손끝보다 작고, 새장처럼 선으로만 그린 물건은 빈칸이 많다.
   */
  function pick2d(x: number, y: number): Element | null {
    const at = (px: number, py: number) => {
      const el = document.elementFromPoint(px, py);
      return el && sceneEl.contains(el) ? el.closest("[data-hotspot]") : null;
    };
    const direct = at(x, y);
    if (direct) return direct;
    for (const r of matchMedia("(pointer: coarse)").matches ? [8, 15, 23] : [6, 12]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const el = at(x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (el) return el;
      }
    }
    return null;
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
    // 키보드 등으로 물건을 직접 누른 것이면(자리 없음) 그 물건, 아니면 누른 자리에서 찾는다
    const own = (e.target as Element).closest("[data-hotspot]");
    const target = view3d ? pick3d(e.clientX, e.clientY) : own ?? pick2d(e.clientX, e.clientY);
    if (!target) return;
    const handler = room.hotspots[target.getAttribute("data-hotspot")!];
    if (!handler) return;
    if (findDiary(target.getAttribute("data-hotspot")!)) return update();
    let played = false;
    handler(makeCtx(target, () => (played = true)));
    if (!played) play("tap");
    update();
  });

  // 개발 중 테스트용: 콘솔에서 __rx.hit("핫스팟", {data}) 로 클릭을 흉내 낸다 (배포판엔 없음)
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __rx: {
        diary: () => config.diary.map((d) => [d.room, d.hotspot]),
        story: (pages: StoryPage[]) => playStory(pages),
        epilogue: () => showEpilogue(),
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
        win: () => win(),
        view: () => view3d,
        rooms: () => rooms.map((r) => r.id),
        async enter(i: number, version = 0) {
          store.set(storageKey(rooms[i]), JSON.stringify(freshState(rooms[i], version)));
          await enterRoom(i);
          for (let n = 0; n < 100 && !view3d && viewMode !== "2d"; n++) await new Promise((r) => setTimeout(r, 100));
          return room.id;
        },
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
    // 함께하기 중엔 물건 위 오른쪽 클릭 = 친구에게 표시
    if (net && !isFree()) {
      const id = hotspotAt(e.clientX, e.clientY);
      if (id) {
        e.preventDefault();
        return openPingMenu(id, e.clientX, e.clientY);
      }
    }
    if (e.pointerType === "touch") return e.preventDefault(); // 길게 누르기는 아래에서 처리
    if (!view3d?.focused()) return;
    e.preventDefault();
    focus(null);
  });
  // 손가락으로 길게 누르기 = 친구에게 표시
  let pressTimer = 0;
  sceneEl.addEventListener("pointerdown", (e) => {
    clearTimeout(pressTimer);
    if (!net || e.pointerType !== "touch" || isFree()) return;
    const { clientX: x, clientY: y } = e;
    pressTimer = window.setTimeout(() => {
      const id = hotspotAt(x, y);
      if (!id) return;
      swallowClick = true;
      setTimeout(() => (swallowClick = false), 600);
      swipe = null;
      openPingMenu(id, x, y);
    }, 550);
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) sceneEl.addEventListener(ev, () => clearTimeout(pressTimer));
  sceneEl.addEventListener("pointermove", (e) => {
    if (swipe && Math.hypot(e.clientX - swipe.x, e.clientY - swipe.y) > 12) clearTimeout(pressTimer);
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
    say(state.selected ? `${item.icon} ${josa(item.name, "을/를")} 손에 들었다. ${item.description}` : `${josa(item.name, "을/를")} 내려놓았다.`);
    update();
  });

  function turn(dir: "left" | "right") {
    state.scene = room.scenes[state.scene][dir];
    play("step");
    update();
    sendPresence();
  }
  $("nav-left").addEventListener("click", () => turn("left"));
  $("nav-right").addEventListener("click", () => turn("right"));
  document.addEventListener("keydown", (e) => {
    if (busy || !titleEl.classList.contains("hidden") || isTyping()) return;
    if (e.key === "Escape" && closeZoom()) return;
    if (e.key === "Escape") {
      if (!modalEl.classList.contains("hidden")) return closeModal();
      if (view3d?.focused()) return focus(null);
    }
    if (!modalEl.classList.contains("hidden")) return;
    // 숫자키로 가방 선택 (자유 시점에서 마우스가 잠겨 있을 때 유용)
    if (/^[1-9]$/.test(e.key)) {
      inventoryEl.querySelectorAll<HTMLElement>("[data-item]")[Number(e.key) - 1]?.click();
      return;
    }
    if (e.key === "f" || e.key === "F" || e.key === "ㄹ") return lookAround();
    if (isFree()) return; // 자유 시점에서 방향키는 걷기
    if (e.key === "ArrowLeft") turn("left");
    if (e.key === "ArrowRight") turn("right");
  });

  $("hint-btn").addEventListener("click", () => {
    play("select");
    calm();
    showHint();
  });
  $("reset-btn").addEventListener("click", () => {
    const msg = net
      ? "이 방을 처음부터 다시 시작할까요? 함께하는 친구들의 진행 상황도 함께 지워집니다."
      : "이 방을 처음부터 다시 시작할까요? 진행 상황이 지워집니다.";
    const dice = state.finishedAt && (room.versions ?? 1) > 1 ? " 🎲 이번에는 답이 바뀌어요!" : "";
    void ask(msg + dice).then((ok) => ok && reset());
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

  /** 마지막으로 하고 있던 때를 10초마다 적어 둔다 */
  function keepActive(now: number) {
    if (now - lastActiveSave < 10_000) return;
    lastActiveSave = now;
    // 다른 탭에서 같은 방을 더 진행했으면 옛 진행으로 덮어쓰지 않는다
    if (store.get(storageKey(room)) !== lastSaved) return;
    state.activeAt = now;
    save();
  }

  // 타이머는 실제로 방을 하고 있을 때만 간다. 타이틀 화면·이야기·다른 탭에 가 있는 동안은 멈춘다 (함께하기는 모두 같은 시계라 그대로)
  let lastTick = Date.now();
  const tickTimer = () => {
    const now = Date.now();
    const playing = !document.hidden && titleEl.classList.contains("hidden") && !busy;
    if (!net && !state.finishedAt) {
      // 휴대폰이 잠들면 이 시계도 같이 멈춘다. 5초 넘게 비었으면 그동안은 쉰 것으로 본다
      if (playing && pausedFrom === null && now - lastTick > 5000) pausedFrom = lastTick;
      if (!playing) pausedFrom ??= now;
      else if (pausedFrom !== null) {
        state.startedAt += now - pausedFrom;
        state.activeAt = now;
        pausedFrom = null;
        save();
      } else {
        keepActive(now);
        tickStuck(now - lastTick);
      }
    } else if (net && !state.finishedAt && !busy) {
      keepActive(now);
      if (playing) tickStuck(now - lastTick);
    }
    // 자유 시점: 걸어 다니며 바라보는 벽이 곧 지금 있는 벽 (벽 이름·친구 목록·다른 화면 방식으로 바꿀 때 쓴다)
    if (isFree() && !busy) {
      const at = view3d!.facing();
      if (at && at !== state.scene) {
        state.scene = at;
        renderWall();
        if (net) sendPresence();
      }
    }
    lastTick = now;
    const end = state.finishedAt ?? pausedFrom ?? now;
    const text = formatTime(end - state.startedAt);
    if (timerEl.textContent !== text) timerEl.textContent = text;
  };
  setInterval(tickTimer, 250);
  document.addEventListener("visibilitychange", tickTimer);

  roomSelect.addEventListener("change", () => {
    roomSelect.blur(); // 방향키가 선택 상자의 방을 바꾸지 않게
    void enterRoom(Number(roomSelect.value));
  });

  // ── 함께하기 (멀티플레이) ─────────────────────────────
  let net: NetSession | null = null;
  let players: Player[] = [];
  /** 친구들과 마지막으로 나눈 이 방의 진행 상황. 여기서 달라진 것만 보낸다. 아직 나눈 적이 없으면 null */
  let shared: GameState | null = null;
  let pendingRoom: number | null = null;
  const coopPanel = $("coop-panel");
  const coopPlayers = $("coop-players");
  const coopFeed = $("coop-feed");
  const coopBtn = $("coop-btn");

  /** 벽(scene)과 손에 든 아이템은 각자 따로. 나머지(아이템·장치·타이머)는 함께 쓴다. 달라진 것만 보낸다 (sync.ts) */
  function sendState(note?: string) {
    if (!net || busy) return;
    const patch = shared ? diffState(shared, state) : { startedAt: state.startedAt };
    if (!patch) return;
    shared = copyState(state);
    net.send({ t: "state", from: "", roomId: room.id, state, patch, note: note ? cleanText(note, 160) : undefined });
  }

  /** ↺ 처음부터: 친구들 진행도 통째로 바꾼다 */
  function shareAll(note: string) {
    if (!net) return;
    shared = copyState(state);
    net.send({ t: "state", from: "", roomId: room.id, state, reset: true, note });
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
    const all = sanitizeState(r, msg.state);
    if (!all) return;
    // 예전 판을 쓰는 친구가 보낸 것이나 ↺ 는 통째로, 나머지는 달라진 것만 고쳐 넣는다
    const patch = msg.reset ? null : sanitizePatch(r, msg.patch);
    if (msg.note) {
      feed(msg.from, cleanText(msg.note, 160));
      if (r === room && !msg.reset) journalAdd(cleanText(msg.note, 160), playerOf(msg.from)?.name);
    }
    // 친구가 찾은 그림일기는 내 앨범에도 넣는다
    if (all.flags._diary && config.diary.some((d) => d.room === r.id) && keepDiary(r.id)) toast(`<b>📖 그림일기!</b> 친구 덕분에 한 장 찾았어요 (${diaryFound()} / ${config.diary.length})`);
    if (r === room && !busy) {
      const wasFinished = !!state.finishedAt;
      const before = state;
      const next = patch ? applyPatch(state, patch) : all;
      shared = patch ? applyPatch(shared ?? state, patch) : copyState(all);
      const keep = state.selected && next.inventory.includes(state.selected) ? state.selected : null;
      state = { ...next, scene: state.scene, selected: keep, activeAt: state.activeAt };
      useVersion();
      if (!viewFits()) void setupView();
      render();
      save();
      renderRoomSelect();
      if (msg.reset) {
        closeModal();
        confettiEl.innerHTML = "";
        setMood(moodForRoom(room.id));
        if (versionOf(room, before.version) !== versionOf(room, state.version)) toast(NEW_ANSWERS);
        return say(introText());
      }
      closeSolvedLock(playerOf(msg.from)?.name);
      if (!wasFinished && state.finishedAt) return win(true);
      play(state.inventory.some((i) => !before.inventory.includes(i)) ? "pickup" : "tap");
    } else {
      const prev = loadState(r);
      const next = prev && patch ? applyPatch(prev, patch) : all;
      store.set(storageKey(r), JSON.stringify({ ...next, scene: prev?.scene ?? all.scene }));
      renderRoomSelect();
    }
  }

  /** 풀고 있던 자물쇠를 친구가 먼저 열었으면 창을 닫고 알려 준다 */
  function closeSolvedLock(who?: string) {
    const lk = modalBody.querySelector<HTMLElement>(".lk[data-lock]");
    if (!lk || lk.classList.contains("lk-unlocked") || !state.flags[lk.dataset.lock!]) return;
    closeModal();
    say(`${who ? `${who}님이` : "친구가"} 이 자물쇠를 먼저 열었어요!`);
  }

  const handlers: NetHandlers = {
    onMessage(msg) {
      if (msg.t === "state") return applyRemoteState(msg);
      if (msg.t === "presence") return renderPlayers();
      if (msg.t === "chat") {
        play("select");
        return feed(msg.from, cleanText(msg.text));
      }
      if (msg.t === "ping") return onPing(msg);
      if (msg.t === "memo") {
        const r = rooms.find((x) => x.id === msg.roomId);
        if (!r) return;
        store.set(`${ns}memo:${r.id}`, cleanMemo(msg.text));
        const ta = document.querySelector<HTMLTextAreaElement>("#journal-memo");
        if (ta && r === room && document.activeElement !== ta) ta.value = cleanMemo(msg.text);
        return;
      }
      if (msg.t === "room") {
        const i = Number(msg.index);
        if (!rooms[i] || i === roomIndex) return;
        feed(msg.from, `${josa(rooms[i].title, "으로/로")} 이동했어요`, "sys");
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
    useVersion();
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
    // 처음 방을 여는 거면 혼자 하던 진행 상황을 가져와 이어서 한다 (쉬던 시간은 아래에서 뺀다)
    if (!rooms.some((r) => loadState(r))) {
      for (const r of rooms) {
        const solo = store.get(`${NS_SOLO}${r.id}`);
        if (solo) store.set(storageKey(r), solo);
      }
      store.set(currentKey(), store.get(`${NS_SOLO}current`) ?? "0");
    }
    // 어제 하던 방을 오늘 이어서 열어도 그 사이 시간은 기록에 넣지 않는다
    for (const r of rooms) {
      const s = loadState(r);
      if (!s || s.finishedAt || !s.activeAt || Date.now() - s.activeAt < 15_000) continue;
      s.startedAt += Date.now() - s.activeAt;
      s.activeAt = Date.now();
      store.set(storageKey(r), JSON.stringify(s));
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

  // ── 단계형 힌트 (H의 쪽지) ─────────────────────────────
  const hintSeenKey = () => `${ns}hintseen`;
  function hintSeen(): Record<string, number> {
    try {
      const v = JSON.parse(store.get(hintSeenKey()) ?? "{}");
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }
  function clearHintSeen(roomId: string) {
    const m = hintSeen();
    for (const k of Object.keys(m)) if (k.startsWith(`${roomId}|`)) delete m[k];
    store.set(hintSeenKey(), JSON.stringify(m));
  }
  const STEP_LABEL = ["살짝", "자세히", "정답"];

  function showHint() {
    const h = room.hint(state);
    const steps = Array.isArray(h) ? [...h] : [h];
    const key = `${room.id}|${steps[0].slice(0, 80)}`;
    const reveal = (n: number) => {
      const m = hintSeen();
      const before = m[key] ?? 0;
      if (n <= before) return before;
      m[key] = n;
      store.set(hintSeenKey(), JSON.stringify(m));
      state.hints = (state.hints ?? 0) + (settings().easy && !before ? 1 : n - before); // 쉬움에서 한꺼번에 열린 두 줄은 하나로 센다
      if (n >= 3 && steps.length >= 3) state.flags._hintAnswer = true;
      update();
      return n;
    };
    /** 쉬움에서는 처음부터 「자세히」까지 보여 준다 */
    const first = () => Math.min(steps.length, settings().easy ? 2 : 1);
    let shown = reveal(Math.max(first(), hintSeen()[key] ?? 0));
    let confirmAnswer = false;
    const draw = (root: HTMLElement) => {
      const next = shown < steps.length ? shown + 1 : 0;
      const isAnswer = next === 3 && steps.length === 3;
      root.innerHTML = `<h3>💡 H의 쪽지</h3>
        <ol class="hint-steps">${steps
          .slice(0, shown)
          .map((t, k) => `<li class="hint-${k}"><span class="hint-tag">${steps.length > 1 ? STEP_LABEL[k] : "힌트"}</span>${esc(t)}</li>`)
          .join("")}</ol>
        ${next ? `<button type="button" id="hint-more" class="${isAnswer ? "danger" : ""}">${
          isAnswer ? (confirmAnswer ? "정말 정답을 볼까요? 한 번 더 누르세요" : "🔑 정답 보기") : "🔍 더 자세히 (힌트 +1)"}</button>` : ""}
        <p class="small-note">이 방에서 본 힌트 <b>${state.hints ?? 0}</b>개 · 탈출 기록에 함께 남아요</p>
        ${settings().easy ? "" : `<button type="button" id="hint-easy" class="go-easy">🌱 어려우면 쉬움으로 바꾸기</button>`}`;
      root.querySelector("#hint-easy")?.addEventListener("click", () => {
        setLevel(true);
        shown = reveal(Math.max(shown, first()));
        draw(root);
        read(steps[shown - 1]);
      });
      root.querySelector("#hint-more")?.addEventListener("click", () => {
        if (isAnswer && !confirmAnswer) {
          confirmAnswer = true;
          return draw(root);
        }
        play("paper");
        shown = reveal(next);
        draw(root);
        read(steps[shown - 1]);
      });
    };
    openModal("", draw);
    read(steps[shown - 1]);
    modalReadAt = Date.now();
    modalEl.addEventListener("modal-closed", () => {
      messageEl.textContent = `💡 ${steps[shown - 1]}`;
      replay(messageEl, "fx-message");
    }, { once: true });
  }

  // ── 주변 살피기 ─────────────────────────────
  const revealLayer = $("reveal-layer");
  let lookReady = 0;

  function hotspotRects(): { id: string; rect: DOMRect }[] {
    if (view3d) return view3d.hotspotRects();
    const area = sceneEl.getBoundingClientRect();
    const seen = new Set<string>();
    return [...sceneEl.querySelectorAll("[data-hotspot]")]
      .map((el) => ({ id: el.getAttribute("data-hotspot")!, rect: el.getBoundingClientRect() }))
      .filter(({ id, rect }) => {
        const k = `${id}:${Math.round(rect.x)}:${Math.round(rect.y)}`;
        if (seen.has(k) || rect.width < 3 || rect.height < 3) return false;
        seen.add(k);
        return true;
      })
      .map(({ id, rect }) => ({ id, rect: tameRect(rect, area) }));
  }

  function ring(rect: DOMRect, opts: { color?: string; label?: string; ms?: number; cls?: string } = {}) {
    const d = document.createElement("div");
    d.className = `ring ${opts.cls ?? ""}`;
    const pad = 4;
    Object.assign(d.style, { left: `${rect.left - pad}px`, top: `${rect.top - pad}px`, width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px` });
    if (opts.color) d.style.setProperty("--c", opts.color);
    if (opts.label) {
      const tag = document.createElement("span");
      tag.textContent = opts.label;
      d.append(tag);
    }
    revealLayer.append(d);
    setTimeout(() => d.remove(), opts.ms ?? 2600);
  }

  function lookAround() {
    if (busy || !titleEl.classList.contains("hidden") || !modalEl.classList.contains("hidden")) return;
    const wait = lookReady - Date.now();
    if (wait > 0) return say(`🔍 눈이 아직 어둠에 익숙하지 않다… ${Math.ceil(wait / 1000)}초 뒤에 다시 살펴보자.`);
    lookReady = Date.now() + 6000;
    const rects = hotspotRects();
    play("select");
    rects.forEach((r) => ring(r.rect, { cls: "ring-look" }));
    say(rects.length ? `🔍 주위를 둘러봤다. 살펴볼 만한 곳이 ${rects.length}군데 보인다.` : "🔍 이쪽엔 눈에 띄는 게 없다. 다른 쪽을 둘러보자.");
  }
  $("look-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    lookAround();
  });

  // ── 단서 수첩 ─────────────────────────────
  const journalKey = () => `${ns}journal:${room.id}`;
  const memoKey = () => `${ns}memo:${room.id}`;
  const cleanMemo = (t: unknown) => String(t ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").slice(0, 1000);
  type Note = { t: string; at: string; who?: string };
  function journal(): Note[] {
    try {
      const v = JSON.parse(store.get(journalKey()) ?? "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  /** 화면에 뜬 글귀를 수첩에 적는다. 조작 안내 같은 건 뺀다 */
  function journalAdd(text: string, who?: string) {
    if (!text || busy || text === room.intro || text === introText()) return;
    if (/^[💡🔍]|손에 들었다|내려놓았다|손이 닿지|이미 탈출한 방/u.test(text)) return;
    const list = journal().filter((n) => n.t !== text);
    const at = room.sceneLabels?.[state.scene] ?? SCENE_NAME[state.scene] ?? "";
    list.push({ t: text.slice(0, 300), at, who });
    store.set(journalKey(), JSON.stringify(list.slice(-80)));
  }
  let memoTimer = 0;
  function showJournal() {
    const notes = journal().reverse();
    openModal(
      `<h3>📒 단서 수첩 <small>${esc(room.title)}</small></h3>
       <button type="button" id="journal-album" class="journal-album">📖 하나의 그림일기 ${diaryFound()} / ${config.diary.length}</button>
       <label class="journal-memo-label">${net ? "👥 함께 쓰는 메모" : "✏️ 내 메모"}
         <textarea id="journal-memo" rows="3" maxlength="1000" placeholder="숫자, 순서, 수상한 점을 적어 두세요"></textarea></label>
       <ul class="journal-list">${
         notes.length
           ? notes.map((n) => `<li>${n.at ? `<span class="j-at">${esc(n.at)}</span>` : ""}${n.who ? `<b>${esc(n.who)}</b> ` : ""}${esc(n.t)}</li>`).join("")
           : `<li class="j-empty">아직 적힌 단서가 없어요. 방 안의 물건을 살펴보면 여기에 자동으로 적혀요.</li>`
       }</ul>`,
      (root) => {
        root.querySelector("#journal-album")!.addEventListener("click", () => showAlbum("diary"));
        const ta = root.querySelector<HTMLTextAreaElement>("#journal-memo")!;
        ta.value = store.get(memoKey()) ?? "";
        ta.addEventListener("input", () => {
          const text = cleanMemo(ta.value);
          store.set(memoKey(), text);
          clearTimeout(memoTimer);
          memoTimer = window.setTimeout(() => net?.send({ t: "memo", from: "", roomId: room.id, text }), 500);
        });
      }
    );
  }
  $("journal-btn").addEventListener("click", () => {
    play("paper");
    showJournal();
  });

  // ── 쉬움·보통 ─────────────────────────────
  const LEVEL_NOTE = ["단서를 모아 자물쇠를 처음부터 다 풀어요", "자물쇠와 퍼즐이 반쯤 미리 맞춰져 있고, 힌트가 더 빨리 자세히 나와요"];
  const levelHtml = () => {
    const e = settings().easy;
    return `<div class="level"><div class="seg" role="group" aria-label="어려운 정도">
      <button type="button" data-level="easy" class="${e ? "on" : ""}" aria-pressed="${e}">🌱 쉬움</button>
      <button type="button" data-level="normal" class="${e ? "" : "on"}" aria-pressed="${!e}">🌳 보통</button></div>
      <small>${LEVEL_NOTE[Number(e)]}</small></div>`;
  };
  function setLevel(easy: boolean) {
    if (settings().easy === easy) return;
    updateSettings({ easy });
    play("select");
    calm();
    document.querySelectorAll(".level").forEach((el) => (el.outerHTML = levelHtml()));
    toast(easy ? "<b>🌱 쉬움</b>모드로 바꿨어요" : "<b>🌳 보통</b>모드로 바꿨어요");
  }
  $("title-level").innerHTML = levelHtml();
  document.addEventListener("click", (e) => {
    const b = (e.target as Element).closest?.<HTMLElement>("[data-level]");
    if (b) setLevel(b.dataset.level === "easy");
  });

  // ── 설정 (접근성) ─────────────────────────────
  function showSettings() {
    const s = settings();
    const check = (k: string, label: string, note: string, on: boolean) =>
      `<label class="set-row"><input type="checkbox" data-k="${k}" ${on ? "checked" : ""}/><span><b>${label}</b><small>${note}</small></span></label>`;
    openModal(
      `<h3>⚙️ 설정</h3>
       <div class="set-row set-size"><b>어려운 정도</b>${levelHtml()}</div>
       <div class="set-row set-size"><b>글자 크기</b>
         <div class="seg">${[[1, "보통"], [1.15, "크게"], [1.3, "아주 크게"]]
           .map(([v, l]) => `<button type="button" data-size="${v}" class="${s.textScale === v ? "on" : ""}">${l}</button>`)
           .join("")}</div></div>
       ${check("colorLabels", "색 이름 같이 보기", "색 자물쇠에 빨강·파랑 같은 이름을 함께 적어요 (색약 배려)", s.colorLabels)}
       ${check("highContrast", "또렷한 글자", "글자와 테두리를 더 진하고 또렷하게", s.highContrast)}
       ${check("reduceMotion", "흔들림·번쩍임 줄이기", "화면 흔들림, 번개, 기울어짐을 줄여요", s.reduceMotion)}
       ${check("instantText", "이야기 글자 바로 보기", "타자 치듯 나오는 글을 한 번에 보여줘요", s.instantText)}
       ${canRead() ? check("readAloud", "🔊 글 읽어 주기", "나온 글을 소리 내어 읽어 줘요 (소리를 꺼 두면 읽지 않아요)", s.readAloud) : ""}
       ${check("vibrate", "진동", "휴대폰에서 자물쇠·버튼을 누를 때 살짝 떨려요", s.vibrate)}
       <div class="set-actions"><button type="button" id="set-tutorial">📖 조작 안내 다시 보기</button></div>`,
      (root) => {
        root.querySelectorAll<HTMLInputElement>("input[data-k]").forEach((el) =>
          el.addEventListener("change", () => {
            updateSettings({ [el.dataset.k!]: el.checked });
            play("select");
            if (el.dataset.k === "readAloud") el.checked ? greet() : stopReading();
          })
        );
        root.querySelectorAll<HTMLButtonElement>("[data-size]").forEach((b) =>
          b.addEventListener("click", () => {
            updateSettings({ textScale: Number(b.dataset.size) as 1 | 1.15 | 1.3 });
            root.querySelectorAll("[data-size]").forEach((x) => x.classList.toggle("on", x === b));
            play("select");
          })
        );
        root.querySelector("#set-tutorial")!.addEventListener("click", async () => {
          closeModal();
          if (!titleEl.classList.contains("hidden")) {
            hideTitle();
            await enterRoom(roomIndex);
          }
          busy = true;
          await runTutorial();
          busy = false;
        });
      }
    );
  }
  for (const id of ["settings-btn", "title-settings"])
    $(id).addEventListener("click", () => {
      play("select");
      showSettings();
    });

  // ── 알림 ─────────────────────────────
  function toast(html: string) {
    const d = document.createElement("div");
    d.className = "toast";
    d.innerHTML = html;
    $("toast-layer").append(d);
    play("pickup");
    setTimeout(() => d.classList.add("out"), 3800);
    setTimeout(() => d.remove(), 4400);
  }

  // ── 방 고르기 (방탈출 카페처럼 방 정보) ─────────────────────────────
  const dots = (n: number, on: string, off = "·") => on.repeat(n) + off.repeat(Math.max(0, 5 - n));
  function showRooms() {
    const best = bestRecords();
    openModal(
      `<h3>🗝 방 고르기</h3>
       ${levelHtml()}
       <ul class="room-cards">${rooms
         .map((r, i) => {
           const open = isUnlocked(i);
           const cleared = isCleared(i);
           const b = best[r.id];
           const m = r.meta;
           return `${r.part ? `<li class="rc-part">${esc(r.part)}</li>` : ""}<li><button type="button" data-room="${i}" class="room-card ${open ? "" : "locked"} ${cleared ? "cleared" : ""}" ${open ? "" : "disabled"}>
             <span class="rc-no">${r.coop ? "👥 특별" : `${i + 1}`}</span>
             <span class="rc-main"><b>${open || i === 0 ? esc(r.title) : "???"}</b>
               ${m ? `<small class="rc-tag">${open ? esc(m.tagline) : "앞 방을 탈출하면 열려요"}</small>
               <span class="rc-meta"><span title="난이도">난이도 <i>${dots(m.difficulty, "★", "☆")}</i></span>
                 <span title="무서움">무서움 <i>${dots(m.fear, "👻", "")}</i></span>
                 <span>⏱ 약 ${m.minutes}분</span>
                 <span title="자물쇠 문제 비중">🔒 ${m.lockRatio}%</span>
                 <span>${r.coop ? "👥 2~4명 (함께하기 전용)" : "🙋 1명 · 👥 최대 4명"}</span></span>` : ""}
               ${b ? `<span class="rc-best">🏅 최고 ${formatTime(b.ms)} · 💡 ${b.hints}${b.easy ? " · 🌱" : ""}</span>` : ""}
             </span>
             <span class="rc-state">${cleared ? "✅" : open ? "▶" : "🔒"}</span>
           </button></li>`;
         })
         .join("")}</ul>
       ${net ? "" : `<p class="small-note">👥 특별 스테이지는 친구와 함께하기에서 열려요.</p>`}`,
      (root) =>
        root.querySelectorAll<HTMLButtonElement>("[data-room]").forEach((b) =>
          b.addEventListener("click", () => {
            play("select");
            hideTitle();
            void enterRoom(Number(b.dataset.room));
          })
        )
    );
  }
  $("btn-rooms").addEventListener("click", () => {
    play("select");
    showRooms();
  });

  function showAchievements() {
    const have = unlockedAchievements();
    const n = ACHIEVEMENTS.filter((a) => have[a.id]).length;
    openModal(
      `<h3>🏆 업적 <small>${n} / ${ACHIEVEMENTS.length}</small></h3>
       <ul class="ach-list">${ACHIEVEMENTS.map(
         (a) => `<li class="${have[a.id] ? "got" : ""}"><span class="ach-icon">${have[a.id] ? a.icon : "🔒"}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></li>`
       ).join("")}</ul>
       <p class="small-note">기록과 업적은 이 기기에 저장돼요.</p>`
    );
  }
  $("btn-achievements").addEventListener("click", () => {
    play("select");
    showAchievements();
  });

  // ── 함께하기: 핑·빠른 표현 ─────────────────────────────
  const PING: Record<string, [string, string]> = { look: ["👀", "여기 봐!"], need: ["🔑", "이거 필요해!"], done: ["✅", "여긴 해결했어"] };
  function hotspotAt(x: number, y: number): string | null {
    if (view3d) return view3d.pick(x, y)?.hotspot ?? null;
    return pick2d(x, y)?.getAttribute("data-hotspot") ?? null;
  }
  function rectOf(id: string): DOMRect | null {
    return hotspotRects().find((r) => r.id === id)?.rect ?? null;
  }
  function openPingMenu(id: string, x: number, y: number) {
    document.querySelector(".ping-menu")?.remove();
    const menu = document.createElement("div");
    menu.className = "ping-menu";
    menu.innerHTML = Object.entries(PING).map(([k, [i, t]]) => `<button type="button" data-ping="${k}">${i} ${t}</button>`).join("");
    Object.assign(menu.style, { left: `${Math.min(x, window.innerWidth - 170)}px`, top: `${Math.min(y, window.innerHeight - 140)}px` });
    document.body.append(menu);
    const close = () => {
      menu.remove();
      document.removeEventListener("pointerdown", outside, true);
    };
    const outside = (e: Event) => !menu.contains(e.target as Node) && close();
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
    menu.querySelectorAll<HTMLButtonElement>("[data-ping]").forEach((b) =>
      b.addEventListener("click", () => {
        close();
        sendPing(id, b.dataset.ping!);
      })
    );
  }
  let lastPing = 0;
  function sendPing(id: string, kind: string) {
    if (!net) return;
    if (Date.now() - lastPing < 1500) return say("표시는 잠깐 쉬었다가 보낼 수 있어요.");
    lastPing = Date.now();
    net.send({ t: "ping", from: "", room: roomIndex, scene: state.scene, hotspot: id, kind });
    const me = playerOf(net.selfId);
    const r = rectOf(id);
    const [icon, text] = PING[kind];
    if (r) ring(r, { color: me?.color, label: `${icon} ${text}`, ms: 3000, cls: "ring-ping" });
    feed(net.selfId, `${icon} ${text}`);
    play("select");
  }
  function onPing(msg: Extract<GameMsg, { t: "ping" }>) {
    const kind = PING[msg.kind] ? msg.kind : "look";
    const [icon, text] = PING[kind];
    const p = playerOf(msg.from);
    const sameRoom = Number(msg.room) === roomIndex;
    const where = sameRoom ? room.sceneLabels?.[msg.scene] ?? SCENE_NAME[msg.scene] ?? "" : rooms[Number(msg.room)]?.title ?? "";
    feed(msg.from, `${icon} ${text}${where ? ` (${where})` : ""}`);
    play("beep");
    if (sameRoom && msg.scene === state.scene && /^[\w-]{1,40}$/.test(String(msg.hotspot))) {
      const r = rectOf(String(msg.hotspot));
      if (r) ring(r, { color: p?.color, label: `${p?.name ?? ""} ${icon} ${text}`, ms: 4500, cls: "ring-ping" });
    }
  }
  $("coop-quick").addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-quick]");
    if (!b || !net) return;
    const text = b.dataset.quick!;
    net.send({ t: "chat", from: "", text });
    feed(net.selfId, text, "chat");
    play("select");
  });

  // ── 앱으로 설치 (PWA) ─────────────────────────────
  let installEvent: (Event & { prompt(): Promise<void> }) | null = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e as typeof installEvent;
    $("btn-install").hidden = false;
  });
  $("btn-install").addEventListener("click", async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    installEvent = null;
    $("btn-install").hidden = true;
  });

  // 처음엔 타이틀 화면. 뒤에는 현재 방을 미리 그려두되 저장은 하지 않는다.
  applySettings();
  renderMute();
  renderRoomSelect();
  void setupView();
  showTitle();
  // 초대 링크로 들어왔으면 바로 참가 창을 띄운다
  const invited = normalizeCode(new URLSearchParams(location.search).get("join") ?? "");
  if (invited.length === 6) showCoopMenu(invited);
}
