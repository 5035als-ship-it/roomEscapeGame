/**
 * 보기·접근성 설정. 이 기기에 저장되고, <body> 클래스와 CSS 변수로 화면에 반영된다.
 */
import { store } from "./storage";

export interface Settings {
  /** 쉬움: 자물쇠 반쯤을 미리 맞춰 두고, 힌트를 더 빨리·자세히 준다 */
  easy: boolean;
  /** 글자 크기 배율 */
  textScale: 1 | 1.15 | 1.3;
  /** 글자·테두리를 더 또렷하게 */
  highContrast: boolean;
  /** 색 자물쇠·색 단서에 색 이름을 같이 적는다 (색약 배려) */
  colorLabels: boolean;
  /** 흔들림·번쩍임·기울어짐 줄이기 */
  reduceMotion: boolean;
  /** 이야기 글자를 한 번에 보여주기 */
  instantText: boolean;
  /** 나온 글을 소리 내어 읽어 주기 */
  readAloud: boolean;
  /** 휴대폰 진동 */
  vibrate: boolean;
}

const KEY = "roomEscape:settings";
const DEFAULTS: Settings = {
  easy: false,
  textScale: 1,
  highContrast: false,
  colorLabels: true,
  reduceMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  instantText: false,
  readAloud: false,
  vibrate: true,
};

let current: Settings = (() => {
  try {
    const raw = JSON.parse(store.get(KEY) ?? "{}") as Partial<Settings>;
    const s = { ...DEFAULTS };
    if ([1, 1.15, 1.3].includes(Number(raw.textScale))) s.textScale = Number(raw.textScale) as Settings["textScale"];
    for (const k of ["easy", "highContrast", "colorLabels", "reduceMotion", "instantText", "readAloud", "vibrate"] as const)
      if (typeof raw[k] === "boolean") s[k] = raw[k]!;
    return s;
  } catch {
    return { ...DEFAULTS };
  }
})();

export function settings(): Readonly<Settings> {
  return current;
}

export function applySettings() {
  const b = document.body;
  b.style.setProperty("--fs", String(current.textScale));
  b.classList.toggle("hc", current.highContrast);
  b.classList.toggle("color-labels", current.colorLabels);
  b.classList.toggle("reduce-motion", current.reduceMotion);
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  store.set(KEY, JSON.stringify(current));
  applySettings();
}

/** 진동 (지원하는 휴대폰에서만) */
export function buzz(pattern: number | number[]) {
  if (!current.vibrate || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* 무시 */
  }
}
