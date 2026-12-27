/**
 * 글 읽어 주기. 아직 글이 서툰 아이도 혼자 할 수 있게, 나온 글을 기기의 한국말 목소리로 읽는다.
 * 설정에서 켠다. 소리를 모두 꺼 두면 읽지 않는다.
 */
import { settings } from "./settings";
import { isMuted, onMuteChange } from "./sound";

const synth: SpeechSynthesis | undefined = typeof SpeechSynthesisUtterance === "function" ? window.speechSynthesis : undefined;

const korean = () => synth?.getVoices().filter((v) => /^ko/i.test(v.lang)) ?? [];

/** 읽어 줄 수 있는 기기인지. 목소리 목록은 늦게 오기도 하므로, 목록이 있는데 한국말만 없을 때만 못 한다고 본다 */
export function canRead() {
  return !!synth && (synth.getVoices().length === 0 || korean().length > 0);
}
export function isReading() {
  return canRead() && settings().readAloud && !isMuted();
}

/** 그림 글자는 빼고, 화살표처럼 뜻이 있는 것은 말로 바꾼다 */
export function speakable(text: string) {
  return text
    .replace(/([^.!?,\s])\s*\n+/g, "$1, ")
    .replace(/◀\s*▶\s*(?=[를로])/g, "왼쪽 오른쪽 화살표")
    .replace(/▲\s*▼\s*(?=[를로])/g, "위아래 화살표")
    .replace(/▶\s*(?=[를로])/g, "오른쪽 화살표")
    .replace(/◀\s*(?=[를로])/g, "왼쪽 화살표")
    .replace(/[←◀]/g, " 왼쪽 ")
    .replace(/[→▶]/g, " 오른쪽 ")
    .replace(/[↑▲]/g, " 위 ")
    .replace(/[↓▼]/g, " 아래 ")
    .replace(/(^|[^A-Za-z])H(?![A-Za-z])/g, "$1에이치")
    .replace(/[…—–·]+/g, ", ")
    .replace(/[「」『』"“”‘’'()]/g, " ")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}♩♪♫♬✓✕↺↩]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/ ([,.!?])/g, "$1")
    .replace(/([.!?,]),/g, "$1")
    .replace(/^[\s,.]+/, "")
    .trim();
}

let waiting: string[] = [];
let timer = 0;
let now: SpeechSynthesisUtterance | null = null; // 읽는 동안 붙잡아 둔다 (놓으면 중간에 끊기는 브라우저가 있다)

/** 읽던 것을 멈추고 이 글을 읽는다. 한 번 눌러 함께 나온 글(창과 아래쪽 글)은 이어서 읽는다 */
export function read(text: string) {
  if (!isReading()) return;
  const t = speakable(text);
  if (!t || waiting.includes(t)) return;
  waiting.push(t);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const all = waiting.join(". ").replace(/([.!?,])\. /g, "$1 ");
    waiting = [];
    speak(all);
  }, 30);
}

function speak(text: string) {
  if (!synth) return;
  synth.cancel();
  now = new SpeechSynthesisUtterance(text);
  now.lang = "ko-KR";
  now.rate = 0.95;
  const voices = korean();
  const voice = voices.find((v) => v.localService) ?? voices[0];
  if (voice) now.voice = voice;
  synth.speak(now);
}

export function stopReading() {
  clearTimeout(timer);
  waiting = [];
  now = null;
  synth?.cancel();
}

/** 켜자마자 들려준다. 아이폰은 손으로 누른 바로 그때 한 번 말해야 다음부터 소리가 난다 */
export function greet() {
  if (isReading()) speak("이제 글을 읽어 줄게요.");
}

if (synth) {
  synth.getVoices(); // 목소리 목록을 미리 불러 둔다
  onMuteChange(() => isMuted() && stopReading());
  document.addEventListener("visibilitychange", () => document.hidden && stopReading());
  window.addEventListener("pagehide", stopReading);
  document.addEventListener("click", () => {
    if (!isReading() || synth.speaking) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    synth.speak(u);
  }, { once: true, capture: true });
}
