/**
 * 하나의 그림일기: 방마다 한 장씩, 풀이와 상관없는 물건 속에 숨어 있다.
 * 처음 그 물건을 누르면 찾는다. 열다섯 장을 모두 모으면 마지막 장면이 하나 더 나온다.
 * art 는 160×110 크기의 크레파스 그림.
 */
import type { DiaryPage } from "../engine/types";

const SKY = `<rect width="160" height="110" fill="#fff8e6"/>`;
/** 크레파스 선 */
const L = (d: string, c: string, w = 4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string, c: string) => `<path d="${d}" fill="${c}" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
const O = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
/** 아이 하나 (발이 y). c = 옷 색, tail 이면 양 갈래 머리 */
const kid = (x: number, y: number, c: string, tail = false, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${tail ? O(-10, -32, 4, "#5a3a22") + O(10, -32, 4, "#5a3a22") : ""}${O(0, -31, 9, "#5a3a22")}${O(0, -28, 8, "#ffd9b0")}${O(-3, -28, 1.2, "#3a2414")}${O(3, -28, 1.2, "#3a2414")}${L("M-3 -24Q0 -21.5 3 -24", "#c0504a", 1.4)}${F("M-6 -19H6L9 -5H-9Z", c)}${L("M-4 -4V0M4 -4V0", "#5a3a22", 3)}${L("M-7 -16L-13 -9M7 -16L13 -9", "#ffd9b0", 3)}</g>`;
const HARU = "#f0b429"; // 하루는 노란 옷
const HANA = "#3f5fa8"; // 하나는 남색 옷
/** 하늘에 골고루 흩어진 별. 셋에 하나는 크게 */
const stars = (n: number, seed = 3) =>
  Array.from({ length: n }, (_, i) => {
    const x = ((i * 0.618034 + seed * 0.137) % 1) * 150 + 5;
    const y = ((i * 0.754878 + seed * 0.291) % 1) * 52 + 6;
    return i % 3 ? O(x, y, 1.5, "#ffe27a") : L(`M${x - 3} ${y}h6M${x} ${y - 3}v6M${x - 2} ${y - 2}l4 4M${x + 2} ${y - 2}l-4 4`, "#ffe27a", 1.2);
  }).join("");
const sea = (y: number, c = "#4f9ad0") => F(`M0 ${y}Q20 ${y - 7} 40 ${y}T80 ${y}T120 ${y}T160 ${y}V110H0Z`, c);
const letter = (x: number, y: number, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-12" y="-8" width="24" height="16" fill="#fff" stroke="#b07a4a" stroke-width="1.6"/><path d="M-12 -8L0 2L12 -8" fill="none" stroke="#b07a4a" stroke-width="1.6"/></g>`;

export const DIARY: DiaryPage[] = [
  {
    room: "library", hotspot: "coatRack", title: "첫 번째 수수께끼", clue: "빨간 것의 주머니 속",
    found: "코트 안주머니에 접힌 종이가 한 장 들어 있다!",
    text: "오늘은 비가 와서 오빠랑 서재에서 놀았다. 내가 수수께끼를 내고 오빠가 맞혔다. 오빠는 하나도 못 맞혔다. 내일은 더 어려운 걸 내야지.",
    art: `${SKY}<rect x="12" y="14" width="46" height="70" fill="#b0743c"/>${[0, 1, 2].map((i) => ["#d0443c", "#3f86d0", "#eeb93a", "#4a9a5a"].map((c, k) => `<rect x="${17 + k * 9}" y="${18 + i * 22}" width="7" height="16" fill="${c}"/>`).join("")).join("")}${L("M0 92H160", "#8a5a34", 5)}${kid(88, 90, HARU)}${kid(122, 90, HANA, true)}<text x="100" y="34" font-size="22" font-weight="bold" fill="#d0443c">?</text><text x="126" y="28" font-size="16" font-weight="bold" fill="#3f86d0">?</text>`,
  },
  {
    room: "greenhouse", hotspot: "fern", title: "셋이서 꽃", clue: "초록 잎이 우거진 나무 상자",
    found: "고사리 잎 사이에 그림 한 장이 끼워져 있다!",
    text: "씨앗을 심었다. 바깥은 파랑, 안은 하양, 가운데는 노랑. 오빠는 두 가지 색이 좋다는데 나는 세 가지가 좋다. 셋이면 더 재미있으니까!",
    art: `${SKY}${O(136, 20, 12, "#ffcf3f")}${L("M0 96H160", "#7ab84a", 8)}${L("M80 92V52", "#4a9a3a", 4)}${Array.from({ length: 8 }, (_, i) => `<ellipse cx="80" cy="28" rx="6" ry="12" fill="#3f86d0" transform="rotate(${i * 45} 80 44)"/>`).join("")}${O(80, 44, 11, "#fff")}${O(80, 44, 5, "#f0b429")}${kid(36, 92, HARU)}${kid(124, 92, HANA, true)}`,
  },
  {
    room: "observatory", hotspot: "stool", title: "별 이름 짓기", clue: "별을 볼 때 앉는 것",
    found: "의자 밑에 종이가 붙어 있다!",
    text: "별마다 이름을 지어 주었다. 제일 밝은 별은 '하루별', 그 옆은 '하나별'. 두 별은 백 년이 지나도 붙어 있을 거라고 오빠가 말했다.",
    art: `<rect width="160" height="110" fill="#24305e"/>${stars(16)}${O(70, 30, 7, "#fff2a0")}${O(92, 26, 5, "#bfe0ff")}${L("M70 30L92 26", "#fff2a0", 1.5)}${F("M0 110V92Q80 74 160 92V110Z", "#3f6a4a")}${kid(66, 92, HARU)}${kid(98, 92, HANA, true)}`,
  },
  {
    room: "musicroom", hotspot: "gramophone", title: "하나의 자장가", clue: "바늘이 부러진 기계",
    found: "나팔 속에 돌돌 말린 종이가 들어 있다!",
    text: "내가 만든 자장가를 오르골에 넣었다. 오빠가 무서운 꿈을 꾸면 틀어 줘야지. 오빠는 겁쟁이라서 매일 틀어야 할 것 같다.",
    art: `${SKY}<rect x="92" y="56" width="46" height="30" rx="3" fill="#c0603a"/>${L("M138 66H148V58", "#7a4a22", 4)}${[[40, 30], [66, 20], [96, 32], [122, 22]].map(([x, y], i) => `${O(x, y, 5, ["#d0443c", "#3f86d0", "#4a9a5a", "#8a55c9"][i])}${L(`M${x + 4} ${y}V${y - 15}`, "#3a2414", 2)}`).join("")}${L("M0 92H160", "#8a5a34", 5)}${kid(48, 90, HANA, true)}`,
  },
  {
    room: "clocktower", hotspot: "weights", title: "세계 여행 약속", clue: "무거운 쇠사슬이 매달린 곳",
    found: "쇠사슬 고리에 작게 접은 종이가 묶여 있다!",
    text: "시계탑에서 보니까 세상이 엄청 넓다. 나는 크면 세상 끝까지 가 볼 거다. 오빠한테는 가는 곳마다 편지를 쓰기로 약속했다. 손가락도 걸었다.",
    art: `${SKY}<rect x="16" y="26" width="34" height="70" fill="#a58a6a"/>${F("M12 28L33 6L54 28Z", "#c0503a")}${O(33, 42, 10, "#fff")}${L("M33 42V35M33 42H38", "#3a2414", 2)}${F("M60 110Q100 72 160 84V110Z", "#8cc46a")}${L("M70 104Q100 84 118 92T158 78", "#d9b27a", 5)}${kid(96, 96, HANA, true)}${O(140, 22, 10, "#ffcf3f")}`,
  },
  {
    room: "theater", hotspot: "trunk", title: "여우와 부엉이", clue: "작은 망토와 조끼가 든 가방",
    found: "인형 옷 사이에 그림이 한 장 끼어 있다!",
    text: "생일 인형극을 연습했다. 나는 여우, 오빠는 부엉이. 관객은 곰 인형이랑 토끼 인형이다. 생일날에는 끝까지 해야지!",
    art: `${SKY}${F("M0 0H160V16H0Z", "#c22a3b")}${F("M0 0H26Q20 50 4 96H0Z", "#c22a3b")}${F("M160 0H134Q140 50 156 96H160Z", "#c22a3b")}${L("M0 98H160", "#8a5a34", 8)}${F("M52 90L48 60L58 50L68 60L64 90Z", "#e07a2a")}${F("M48 60L46 48L54 54ZM68 60L70 48L62 54Z", "#e07a2a")}${O(54, 62, 1.6, "#222")}${O(62, 62, 1.6, "#222")}${F("M92 90Q86 56 104 50Q122 56 116 90Z", "#8a6a3a")}${O(98, 62, 6, "#fff")}${O(110, 62, 6, "#fff")}${O(98, 62, 2.5, "#222")}${O(110, 62, 2.5, "#222")}`,
  },
  {
    room: "atelier", hotspot: "canvasStack", title: "오빠 얼굴", clue: "벽에 기대 둔 빈 그림판들",
    found: "빈 그림판 사이에서 크레파스 그림이 나왔다!",
    text: "오빠 얼굴을 그렸다. 웃는 얼굴이 제일 좋은데 오빠는 자꾸 안 웃는다. 그래서 내가 간지럼을 태웠다. 성공!",
    art: `${SKY}<rect x="40" y="10" width="80" height="90" fill="#fff" stroke="#c9983e" stroke-width="6"/>${O(80, 50, 26, "#5a3a22")}${O(80, 56, 23, "#ffd9b0")}${L("M68 52q4 -5 8 0M84 52q4 -5 8 0", "#3a2414", 2.5)}${F("M68 64Q80 80 92 64Z", "#d0443c")}${O(63, 62, 4, "#ffb0a0")}${O(97, 62, 4, "#ffb0a0")}`,
  },
  {
    room: "alchemy", hotspot: "crocodile", title: "딸기맛 마법 약", clue: "천장에 사는 이빨 많은 친구의 입속",
    found: "악어 입속에 종이가 물려 있다!",
    text: "오빠랑 마법 약을 만들었다. 딸기랑 설탕이랑 비누를 넣었다. 마시지는 않았다. 천장 악어한테 비밀을 지켜 달라고 했다.",
    art: `${SKY}${F("M60 86Q52 60 70 52V34H92V52Q110 60 102 86Z", "#f08aa8")}${O(74, 28, 4, "#f7b8ca")}${O(86, 18, 5, "#f7b8ca")}${O(98, 26, 3, "#f7b8ca")}${F("M66 90L74 100H88L96 90Z", "#ff9a3a")}${kid(30, 98, HARU)}${kid(132, 98, HANA, true)}`,
  },
  {
    room: "cabin", hotspot: "bottleShip", title: "종이배", clue: "병 속에 든 작은 배",
    found: "병 밑에 돌돌 말린 종이가 깔려 있다!",
    text: "종이배를 띄웠다. 배는 멀리멀리 갔다. 오빠가 '돌아올까?' 하고 물었다. 나는 '가고 싶은 데 다 가 보면 돌아오지!' 하고 대답했다.",
    art: `${SKY}${sea(66)}${F("M58 66H104L94 80H68Z", "#fff")}${F("M81 34L60 64H102Z", "#ffe9a0")}${L("M58 66H104L94 80H68ZM81 34L60 64H102Z", "#b07a4a", 2)}${O(134, 20, 10, "#ffcf3f")}${L("M20 28q5 -6 10 0q5 -6 10 0", "#7a8a9a", 2.5)}`,
  },
  {
    room: "vault", hotspot: "armchair", title: "비밀 벽", clue: "아직 따뜻한 빨간 의자",
    found: "의자 방석 밑에서 바스락 소리가 난다. 그림이다!",
    text: "비밀 벽에 자물쇠를 달았다. 답은 우리가 놀던 방들이 알고 있다. 오빠 혼자서는 어려울지도 모른다. 그럼 누구랑 같이 풀면 되지!",
    art: `${SKY}<rect x="30" y="14" width="100" height="80" fill="#d9b25a" stroke="#8a5a1c" stroke-width="4"/>${L("M80 14V94", "#8a5a1c", 3)}<text x="54" y="66" font-size="34" font-weight="bold" fill="#8a5a1c">H</text><text x="92" y="66" font-size="34" font-weight="bold" fill="#8a5a1c">H</text>${kid(146, 104, HANA, true, 0.9)}`,
  },
  {
    room: "treehouse", hotspot: "hammock", title: "비밀 기지", clue: "나무 사이에서 흔들흔들 낮잠 자는 곳",
    found: "그물 침대 베개 밑에 그림일기가 있다!",
    text: "나무 위에 비밀 기지를 만들었다. 들어오는 규칙 하나. '혼자서는 못 연다. 꼭 둘이 같이!' 내가 정했다.",
    art: `${SKY}${L("M80 108V60", "#8a5a34", 14)}${O(80, 38, 34, "#6ab04a")}${O(48, 48, 18, "#7cc25a")}${O(112, 48, 18, "#7cc25a")}<rect x="58" y="30" width="44" height="32" fill="#d9a466" stroke="#8a5a34" stroke-width="3"/>${F("M52 32L80 12L108 32Z", "#c0503a")}${O(70, 46, 5, "#ffd9b0")}${O(90, 46, 5, "#ffd9b0")}${L("M112 104V62M122 104V62M112 74H122M112 86H122", "#8a5a34", 2.5)}`,
  },
  {
    room: "train", hotspot: "umbrella", title: "출발하는 날", clue: "비 오는 날 쓰는 것이 꽂힌 통",
    found: "우산 속에 그림일기가 끼워져 있다!",
    text: "새벽 기차를 탔다. 오빠 표도 나무집에 숨겨 두었는데, 오빠가 안 나왔다. 화가 났나 보다. 창문에 대고 '오빠, 편지할게!' 하고 소리쳤다. 들렸을까?",
    art: `<rect width="160" height="110" fill="#2a3466"/>${stars(12, 5)}${L("M0 96H160", "#8a8f9a", 4)}<rect x="20" y="48" width="104" height="38" rx="6" fill="#3f6ac0"/><rect x="120" y="56" width="26" height="30" rx="4" fill="#d0443c"/>${[34, 62, 90].map((x) => `<rect x="${x}" y="56" width="18" height="15" fill="#ffe9a0"/>`).join("")}${O(71, 64, 5, "#ffd9b0")}${[38, 66, 100, 134].map((x) => O(x, 90, 7, "#222")).join("")}${O(140, 40, 6, "#e6e9f2")}${O(150, 28, 8, "#e6e9f2")}`,
  },
  {
    room: "postoffice", hotspot: "clouds", title: "오늘도 편지", clue: "창문 밖에 둥둥 떠 있는 것",
    found: "구름 한 조각에 그림일기가 폭 박혀 있다!",
    text: "오늘은 눈 덮인 산에서 편지를 썼다. 어제는 사막에서 썼다. 답장은 아직 없다. 우체부 아저씨가 바쁜가 보다. 그래도 내일 또 써야지.",
    art: `${SKY}${F("M10 92L48 34L70 66L92 28L150 92Z", "#9ab4d0")}${F("M48 34L38 50L48 46L58 50ZM92 28L80 46L92 42L106 46Z", "#fff")}${letter(34, 22, -12)}${letter(126, 24, 10)}${letter(72, 16, 4)}${L("M0 96H160", "#dfe8f2", 8)}${kid(80, 96, HANA, true)}`,
  },
  {
    room: "lighthouse", hotspot: "stove", title: "등대지기가 되었다", clue: "추운 밤에 몸을 녹이는 것",
    found: "난로 옆 장작 사이에 그림일기가 있다!",
    text: "세상 끝까지 왔다. 여기 등대에서는 맑은 날 오빠네 집이 콩알만 하게 보인다. 그래서 여기 살기로 했다. 밤마다 불을 깜빡이면 오빠가 볼까?",
    art: `<rect width="160" height="110" fill="#2a3466"/>${stars(10, 7)}${F("M74 26L160 6V46Z", "#ffe9a0")}${sea(84, "#2f6aa0")}${F("M40 88L48 34H72L80 88Z", "#fff")}${F("M43 68L46 52H75L77 68Z", "#d0443c")}<rect x="48" y="18" width="24" height="17" fill="#ffe27a" stroke="#5a3a22" stroke-width="2"/>${F("M44 18L60 6L76 18Z", "#d0443c")}${F("M20 96Q60 78 100 96V110H20Z", "#8a7a5a")}`,
  },
  {
    room: "party", hotspot: "cushion", title: "초대장", clue: "난로 앞의 푹신한 것",
    found: "방석 밑에 마지막 그림일기가 있다!",
    text: "머리가 하얘졌다. 다리도 아프다. 그래도 수수께끼는 아직 제일 잘 낸다. 그래서 초대장을 썼다. 이 집의 문을 열어 줄, 아직 이름을 모르는 친구에게.",
    art: `${SKY}<rect x="26" y="30" width="108" height="62" fill="#fff" stroke="#b07a4a" stroke-width="4"/>${L("M26 30L80 68L134 30", "#b07a4a", 3)}${O(80, 66, 12, "#c0392b")}<text x="80" y="72" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffe9c0">H</text><rect x="108" y="36" width="20" height="22" fill="#bfe0ff" stroke="#3f86d0" stroke-width="2"/>${F("M115 54L116.5 42H119.5L121 54Z", "#d0443c")}`,
  },
];
