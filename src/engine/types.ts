import type { SoundName } from "./sound";

export type EffectName = "shake" | "flash";

/** 저장되는 게임 진행 상태 */
export interface GameState {
  scene: string;
  inventory: string[];
  selected: string | null;
  flags: Record<string, boolean>;
  /** 퍼즐별 임시 입력값 (예: 책 누른 순서) */
  inputs: Record<string, string[]>;
  startedAt: number;
  finishedAt: number | null;
  /** 마지막으로 이 방을 하고 있던 시각. 다음에 돌아왔을 때 쉬던 시간은 기록에서 뺀다 */
  activeAt?: number;
  /** 이 방에서 본 힌트 수 (단계마다 1) */
  hints?: number;
  /** 몇 번째 답 묶음인지 (없으면 0 = 처음 답). 탈출한 방을 다시 하면 하나씩 넘어간다 */
  version?: number;
}

/**
 * 단계형 힌트: [방향만 살짝, 구체적으로, 정답]. 앞 단계부터 하나씩 열린다.
 * 문자열 하나면 그것만 보여준다.
 */
export type Hint = string | [string, string, string];

/** 방탈출 카페처럼 방 고르기 화면에 보여줄 정보 */
export interface RoomMeta {
  /** 난이도 1~5 */
  difficulty: number;
  /** 무서움 1~5 */
  fear: number;
  /** 처음 하는 사람 기준 예상 시간(분) */
  minutes: number;
  /** 자물쇠 문제 비중 0~100 (나머지는 장치·관찰) */
  lockRatio: number;
  /** 한 줄 소개 (스포일러 없이) */
  tagline: string;
}

export interface Item {
  name: string;
  icon: string;
  description: string;
}

export interface Scene {
  /** 왼쪽/오른쪽 화살표로 이동할 장면 id */
  left: string;
  right: string;
  /** 장면 SVG. 클릭 가능한 요소에는 data-hotspot="id" 를 붙인다 */
  render(state: GameState): string;
}

/** 핫스팟 핸들러가 쓰는 게임 API */
export interface Ctx {
  state: GameState;
  /** 클릭된 SVG 요소 (data-* 속성 읽기용) */
  el: Element;
  say(message: string): void;
  has(itemId: string): boolean;
  selected(): string | null;
  give(itemId: string): void;
  consume(itemId: string): void;
  flag(name: string): boolean;
  set(name: string, value?: boolean): void;
  openModal(html: string, onMount?: (root: HTMLElement) => void): void;
  closeModal(): void;
  win(): void;
  /** 효과음 재생. 핸들러가 아무 소리도 안 내면 기본 "tap" 이 난다 */
  play(sound: SoundName): void;
  /** 화면 연출. target 기본값은 장면, "modal" 이면 모달 */
  effect(name: EffectName, target?: "scene" | "modal"): void;
  /** 상태를 바꾼 뒤 다시 그리고 저장 */
  update(): void;
}

/** 이야기 한 장. 글만 있거나 [그림 이름, 글] (그림은 data/storyart.ts) */
export type StoryPage = string | [art: string, text: string];

export type HotspotHandler = (ctx: Ctx) => void;

export interface Room {
  id: string;
  title: string;
  intro: string;
  /** 이 방에 처음 들어올 때 보여줄 이야기 (한 줄 = 한 장) */
  story?: StoryPage[];
  startScene: string;
  /** 앞 방에서 가지고 온 물건. 들어오자마자 가방에 있다 (items 에도 적을 것) */
  startItems?: string[];
  items: Record<string, Item>;
  scenes: Record<string, Scene>;
  hotspots: Record<string, HotspotHandler>;
  /**
   * 아이템 조합: 아이템 하나를 든 채로 다른 아이템을 누르면 실행된다.
   * 키는 두 아이템 id 를 가나다(사전)순으로 정렬해 "+" 로 이은 것. 예: "lens+tube"
   */
  combine?: Record<string, HotspotHandler>;
  /**
   * 3D 화면 (선택). 있으면 SVG 장면 대신 3D로 그린다.
   * 무거운 3D 코드는 이 방에 들어갈 때만 불러오도록 동적 import 로 넘긴다.
   */
  view3d?: () => Promise<View3D>;
  /** 답 묶음이 몇 개인지. 탈출한 뒤 다시 하면 다음 묶음으로 바뀌고, 다 돌면 처음 답으로 돌아온다 */
  versions?: number;
  /** n 번째 답 묶음(0 = 처음 답)으로 이 방의 답과 단서를 바꾼다. 장면·3D 는 이 다음에 그려지므로 답은 그릴 때 읽을 것 */
  vary?(n: number): void;
  /** 현재 진행 상황에 맞는 힌트 */
  hint(state: GameState): Hint;
  meta?: RoomMeta;
  /** 이 방부터 새 부(이야기 묶음)가 시작되면 그 제목. 방 고르기에 나온다 */
  part?: string;
  winMessage: string;
  /** 이 방이 대신한 옛 방 id. 옛 방을 탈출한 기록이 있으면 다음 방을 열어 둔다 */
  replaces?: string[];
  /** 친구와 함께하기에서만 열리는 특별 스테이지 (방 목록 맨 뒤에 둔다) */
  coop?: boolean;
  /** 함께하기 참가자 목록에 보일 장면 이름 (기본: 북쪽·동쪽…) */
  sceneLabels?: Record<string, string>;
}

/** 방마다 한 장씩 숨은 그림일기 (data/diary.ts) */
export interface DiaryPage {
  /** 방 id */
  room: string;
  /** 이 물건을 누르면 나온다 */
  hotspot: string;
  /** 찾은 순간의 말 */
  found: string;
  /** 아직 못 찾았을 때 앨범에 보이는 귀띔 */
  clue: string;
  title: string;
  text: string;
  /** 160×110 크기 그림 (SVG 안쪽) */
  art: string;
}

export interface GameConfig {
  /** 마지막 방까지 탈출하면 보여줄 이야기 */
  epilogue: StoryPage[];
  /** 에필로그 끝에서 고르는 결말 */
  endings: { label: string; pages: StoryPage[] }[];
  /** 결말을 고를 때 묻는 말 */
  endingQuestion: StoryPage;
  diary: DiaryPage[];
  /** 그림일기를 다 모았을 때만 나오는 장면 */
  secretEnding: StoryPage[];
}

/** 3D 화면에서 클릭한 물체 */
export interface PickResult {
  hotspot: string;
  /** SVG 의 data-* 속성과 같은 역할 (예: { color: "red" }) */
  data: Record<string, string>;
  /** 이 물체를 누르면 다가갈 클로즈업 (이미 다가가 있으면 없음) */
  closeup?: string;
  /** 자유 시점에서 너무 멀리 있는 물건 */
  tooFar?: boolean;
}

/** 방 하나의 3D 화면. 퍼즐 로직은 SVG 와 똑같이 room.hotspots 를 쓴다. */
export interface View3D {
  /** 방을 지금 진행 상황대로 차리고, 첫 화면이 바로 뜨도록 그래픽 칩을 준비시킨다 (그동안 다른 화면은 멈추지 않는다). mount 전에 한 번 */
  prepare(state: GameState): Promise<void>;
  /** "fixed": 동서남북 고정 시점, "free": FPS 처럼 걸어 다니는 자유 시점. mount 뒤에 호출 */
  setMode(mode: "fixed" | "free", opts: { canControl: () => boolean }): void;
  mount(container: HTMLElement): void;
  /** 상태에 맞게 시점·물체를 옮긴다. instant 면 애니메이션 없이 바로 */
  sync(state: GameState, instant: boolean): void;
  /** 화면 좌표(clientX/Y)에 있는 핫스팟 */
  pick(x: number, y: number): PickResult | null;
  /** 마우스를 올린 핫스팟을 강조하고, 핫스팟 위면 true */
  hover(x: number, y: number): boolean;
  /** 클로즈업으로 다가가기. null 이면 방 가운데로 돌아온다 */
  focus(name: string | null): void;
  focused(): string | null;
  /** 지금 바라보는 벽(장면 id). 자유 시점에서는 걸어 다니며 돌아보는 대로 바뀐다 */
  facing(): string | null;
  /** 타이틀에 가려져 안 보이는 동안 그리기를 멈춘다 */
  setPaused(on: boolean): void;
  /** 브라우저가 그래픽 메모리를 비워 화면이 사라졌을 때 부를 함수 */
  onLost(fn: () => void): void;
  /** 화면에 보이는 핫스팟들의 화면 좌표 사각형 (주변 살피기·핑 표시용) */
  hotspotRects(): { id: string; rect: DOMRect }[];
  dispose(): void;
}
