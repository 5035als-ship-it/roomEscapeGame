import type { GameState, Room } from "../engine/types";
import { prologue } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 그림 속 새 순서 = 책 누르는 순서 */
export const BOOK_ORDER = ["blue", "yellow", "red", "green"];
/** 시계가 멈춘 시각 10:35 = 금고 비밀번호 */
export const CLOCK = { hour: 10, minute: 35 };
const SAFE_CODE = "1035";

export const COLORS: Record<string, { fill: string; name: string }> = {
  red: { fill: "#c0392b", name: "빨간" },
  green: { fill: "#2e8b57", name: "초록" },
  purple: { fill: "#7d3c98", name: "보라" },
  blue: { fill: "#2f6fb5", name: "파란" },
  yellow: { fill: "#e3b23c", name: "노란" },
};
/** 책장에 꽂힌 순서 (정답 순서와 다르게 섞여 있음, 보라는 함정) */
export const SHELF_BOOKS = ["red", "green", "purple", "blue", "yellow"];

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string) =>
  `<svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

function wall(label: string, inner: string) {
  const stripes = Array.from({ length: 20 }, (_, i) =>
    `<rect x="${i * 40}" y="0" width="20" height="400" fill="#000" opacity="0.06"/>`
  ).join("");
  return svg(`
    <rect width="800" height="400" fill="#5e4733"/>${stripes}
    <rect y="400" width="800" height="100" fill="#3a291b"/>
    <rect y="392" width="800" height="12" fill="#2a1d12"/>
    ${inner}
    <text x="16" y="28" fill="#f1e6d2" opacity="0.55" font-size="16">${label}</text>`);
}

/** 장식용 책 여러 권 (클릭하면 일반 대사) */
function plainBooks(x0: number, x1: number, bottom: number, seed: number) {
  const palette = ["#6b4a2f", "#7a5a3a", "#4e3b2a", "#8a6b48", "#5a3e2b", "#3f4a3a"];
  let out = "";
  let x = x0;
  let i = seed;
  while (x < x1 - 14) {
    const w = 14 + ((i * 7) % 12);
    const h = 52 + ((i * 13) % 20);
    if (x + w > x1) break;
    out += `<rect x="${x}" y="${bottom - h}" width="${w}" height="${h}" fill="${palette[i % palette.length]}" stroke="#1d130b" stroke-width="1"/>`;
    x += w + 2;
    i++;
  }
  return `<g data-hotspot="plainBooks">${out}</g>`;
}

export function clockFace(cx: number, cy: number, r: number, hotspot = "") {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const len = i % 3 === 0 ? 12 : 6;
    return `<line x1="${cx + (r - 6) * Math.sin(a)}" y1="${cy - (r - 6) * Math.cos(a)}"
      x2="${cx + (r - 6 - len) * Math.sin(a)}" y2="${cy - (r - 6 - len) * Math.cos(a)}"
      stroke="#3b2a1a" stroke-width="${i % 3 === 0 ? 3 : 1.5}"/>`;
  }).join("");
  const hand = (deg: number, len: number, w: number) => {
    const a = (deg * Math.PI) / 180;
    return `<line x1="${cx}" y1="${cy}" x2="${cx + len * Math.sin(a)}" y2="${cy - len * Math.cos(a)}"
      stroke="#1d130b" stroke-width="${w}" stroke-linecap="round"/>`;
  };
  const hourDeg = (CLOCK.hour % 12) * 30 + CLOCK.minute * 0.5;
  const minDeg = CLOCK.minute * 6;
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  return `<g ${attr}>
    <circle cx="${cx}" cy="${cy}" r="${r + 8}" fill="#8a5a2b" stroke="#3b2a1a" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#f4ead2"/>
    ${ticks}
    ${hand(hourDeg, r * 0.5, 6)}
    ${hand(minDeg, r * 0.78, 3.5)}
    <circle cx="${cx}" cy="${cy}" r="5" fill="#1d130b"/>
  </g>`;
}

export function painting(x: number, y: number, w: number, h: number, hotspot = "") {
  const order = BOOK_ORDER;
  const birds = order
    .map((c, i) => {
      const bx = x + w * (0.2 + i * 0.2);
      const by = y + h * 0.55;
      const s = w / 280;
      return `<g transform="translate(${bx} ${by}) scale(${s})">
        <ellipse cx="0" cy="0" rx="16" ry="12" fill="${COLORS[c].fill}"/>
        <circle cx="12" cy="-10" r="8" fill="${COLORS[c].fill}"/>
        <circle cx="15" cy="-12" r="1.8" fill="#111"/>
        <polygon points="20,-10 28,-8 20,-6" fill="#e8a33a"/>
        <polygon points="-14,-2 -28,-8 -24,4" fill="${COLORS[c].fill}"/>
      </g>`;
    })
    .join("");
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  return `<g ${attr}>
    <rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="${h + 24}" fill="#b8892f" stroke="#6b4a14" stroke-width="3"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#bcd8e6"/>
    <rect x="${x}" y="${y + h * 0.72}" width="${w}" height="${h * 0.28}" fill="#8fb37a"/>
    <path d="M${x + 4} ${y + h * 0.62} Q ${x + w / 2} ${y + h * 0.58} ${x + w - 4} ${y + h * 0.64}"
      stroke="#5a3e2b" stroke-width="${w / 50}" fill="none"/>
    ${birds}
  </g>`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const pressed = s.inputs.books ?? [];
  const open = !!s.flags.compartmentOpen;
  const books = SHELF_BOOKS.map((c, i) => {
    const x = 262 + i * 40;
    const isPressed = open || pressed.includes(c);
    const dy = isPressed ? 6 : 0;
    return `<g data-hotspot="book" data-color="${c}" transform="translate(0 ${dy})" opacity="${isPressed ? 0.6 : 1}">
      <rect x="${x}" y="168" width="34" height="72" fill="${COLORS[c].fill}" stroke="#1d130b" stroke-width="1.5"/>
      <rect x="${x}" y="180" width="34" height="5" fill="#f4d58d" opacity="0.7"/>
      <rect x="${x}" y="222" width="34" height="5" fill="#f4d58d" opacity="0.7"/>
    </g>`;
  }).join("");

  const compartment = open
    ? `<g data-hotspot="compartment">
        <rect x="340" y="342" width="120" height="46" fill="#120b06"/>
        ${s.flags.keyTaken ? "" : `<text x="400" y="376" font-size="28" text-anchor="middle">🗝️</text>`}
      </g>`
    : `<g data-hotspot="compartment">
        <rect x="235" y="340" width="330" height="50" fill="#3d2715"/>
        <rect x="340" y="342" width="120" height="46" fill="none" stroke="#2a1a0e" stroke-width="2"/>
      </g>`;

  return wall("북쪽 · 책장", `
    <rect x="220" y="60" width="360" height="335" fill="#4a2f1a"/>
    <rect x="235" y="75" width="330" height="315" fill="#24170c"/>
    ${plainBooks(240, 560, 150, 1)}
    <rect x="235" y="150" width="330" height="10" fill="#4a2f1a"/>
    ${plainBooks(240, 258, 240, 3)}
    ${books}
    ${plainBooks(464, 560, 240, 5)}
    <rect x="235" y="240" width="330" height="10" fill="#4a2f1a"/>
    ${plainBooks(240, 560, 330, 9)}
    <rect x="235" y="330" width="330" height="10" fill="#4a2f1a"/>
    ${compartment}
    <g data-hotspot="plant">
      <rect x="90" y="340" width="60" height="55" fill="#8a4b2a"/>
      <ellipse cx="120" cy="310" rx="45" ry="40" fill="#3f6b3a"/>
      <ellipse cx="100" cy="290" rx="20" ry="30" fill="#4f8048"/>
    </g>
  `);
}

function eastScene(s: GameState) {
  const drawer = s.flags.drawerOpen
    ? `<g data-hotspot="drawer">
        <rect x="430" y="300" width="170" height="52" fill="#2a1a0e"/>
        <rect x="420" y="340" width="190" height="18" fill="#6b4524"/>
        ${s.flags.magnifierTaken ? "" : `<text x="515" y="338" font-size="26" text-anchor="middle">🔍</text>`}
      </g>`
    : `<g data-hotspot="drawer">
        <rect x="430" y="302" width="170" height="44" fill="#6b4524" stroke="#3b2414" stroke-width="2"/>
        <circle cx="515" cy="320" r="5" fill="#d6b25e"/>
        <rect x="513" y="322" width="4" height="9" fill="#1d130b"/>
      </g>`;

  const safe = s.flags.safeOpen
    ? `<g data-hotspot="safe">
        <rect x="190" y="320" width="140" height="80" fill="#3d4247" stroke="#22262a" stroke-width="3"/>
        <rect x="200" y="330" width="120" height="60" fill="#15181b"/>
        ${s.flags.brassKeyTaken ? "" : `<text x="260" y="370" font-size="28" text-anchor="middle">🔑</text>`}
        <rect x="120" y="322" width="70" height="76" fill="#585e64" stroke="#22262a" stroke-width="3"/>
      </g>`
    : `<g data-hotspot="safe">
        <rect x="190" y="320" width="140" height="80" fill="#585e64" stroke="#22262a" stroke-width="3"/>
        <rect x="205" y="333" width="50" height="40" fill="#1f2a22"/>
        <text x="230" y="359" fill="#7cf29a" font-size="13" text-anchor="middle">----</text>
        <circle cx="295" cy="360" r="16" fill="#8e959b" stroke="#22262a" stroke-width="2"/>
        <rect x="292" y="345" width="6" height="12" fill="#22262a"/>
      </g>`;

  return wall("동쪽 · 책상", `
    <g data-hotspot="window">
      <rect x="290" y="50" width="220" height="170" fill="#4a2f1a"/>
      <rect x="302" y="62" width="196" height="146" fill="#16233d"/>
      <circle cx="450" cy="100" r="18" fill="#f1e6b0"/>
      <circle cx="458" cy="94" r="16" fill="#16233d"/>
      <rect x="397" y="62" width="6" height="146" fill="#4a2f1a"/>
      <rect x="302" y="132" width="196" height="6" fill="#4a2f1a"/>
    </g>
    <rect x="140" y="280" width="520" height="22" fill="#7a4f2a"/>
    <rect x="150" y="302" width="18" height="98" fill="#5a3a1f"/>
    <rect x="632" y="302" width="18" height="98" fill="#5a3a1f"/>
    ${drawer}
    ${safe}
    <g data-hotspot="letter" transform="rotate(-8 250 265)">
      <rect x="215" y="248" width="70" height="40" fill="#efe3c6" stroke="#b8a68a"/>
      <line x1="224" y1="260" x2="276" y2="260" stroke="#8a7a60" stroke-width="1"/>
      <line x1="224" y1="268" x2="270" y2="268" stroke="#8a7a60" stroke-width="1"/>
      <line x1="224" y1="276" x2="262" y2="276" stroke="#8a7a60" stroke-width="1"/>
    </g>
    <g data-hotspot="lamp">
      <rect x="560" y="268" width="50" height="12" fill="#3b2a1a"/>
      <rect x="582" y="200" width="6" height="70" fill="#3b2a1a"/>
      <polygon points="555,205 615,205 600,165 570,165" fill="#d9a441"/>
      <ellipse cx="585" cy="230" rx="60" ry="30" fill="#f6d27a" opacity="0.12"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const door = s.flags.doorOpen
    ? `<ellipse class="door-glow" cx="400" cy="420" rx="170" ry="40" fill="#fff1c2"/>
       <rect x="320" y="110" width="160" height="290" fill="#fff6d8"/>
       <polygon points="320,110 370,130 370,380 320,400" fill="#6b4524"/>`
    : `<rect x="320" y="110" width="160" height="290" fill="#6b4524" stroke="#3b2414" stroke-width="4"/>
       <rect x="340" y="130" width="120" height="110" fill="none" stroke="#3b2414" stroke-width="3"/>
       <rect x="340" y="260" width="120" height="120" fill="none" stroke="#3b2414" stroke-width="3"/>
       <circle cx="455" cy="260" r="9" fill="#d6b25e"/>
       <rect x="452" y="274" width="6" height="12" rx="2" fill="#1d130b"/>`;
  return wall("남쪽 · 출입문", `
    <rect x="305" y="95" width="190" height="305" fill="#4a2f1a"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="coatRack">
      <rect x="150" y="150" width="8" height="245" fill="#3b2414"/>
      <rect x="125" y="390" width="58" height="8" fill="#3b2414"/>
      <path d="M154 165 L130 185 M154 165 L178 185" stroke="#3b2414" stroke-width="6"/>
      <path d="M128 185 Q 110 260 140 300 L 170 300 Q 190 250 180 185 Z" fill="#6a2b2b"/>
    </g>
    <ellipse data-hotspot="rug" cx="400" cy="450" rx="200" ry="32" fill="#7a2e2e" stroke="#c9a04a" stroke-width="4"/>
  `);
}

function westScene(_s: GameState) {
  return wall("서쪽 · 그림과 시계", `
    ${painting(110, 90, 280, 190, "painting")}
    ${clockFace(610, 160, 70, "clock")}
    <g data-hotspot="globe">
      <rect x="560" y="330" width="100" height="65" fill="#5a3a1f"/>
      <rect x="605" y="300" width="10" height="32" fill="#3b2414"/>
      <circle cx="610" cy="280" r="32" fill="#3d7ab8"/>
      <path d="M592 268 q10 -8 18 0 q6 10 -4 16 q-12 4 -14 -16 z M612 288 q8 -4 12 4 q-2 8 -10 6 z" fill="#5f9b4f"/>
      <path d="M574 280 A 36 36 0 0 0 646 280" stroke="#c9a04a" stroke-width="3" fill="none"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const library: Room = {
  id: "library",
  title: "잠긴 서재",
  intro:
    "눈을 떠보니 낯선 서재다. 문은 굳게 잠겨 있다… ◀ ▶ 로 방을 둘러보고, 수상한 물건을 클릭해 조사해보자.",
  story: prologue,
  startScene: "south",
  view3d: () => import("./library3d").then((m) => m.createLibrary3D()),
  winMessage: "황동 열쇠가 딸깍 돌아가고, 문 너머로 따뜻한 빛이 쏟아진다. 서재에서 무사히 빠져나왔다!",

  items: {
    smallKey: { name: "작은 열쇠", icon: "🗝️", description: "아주 작은 열쇠. 서랍 같은 데 맞을 것 같다." },
    magnifier: { name: "돋보기", icon: "🔍", description: "작은 글씨도 크게 보인다." },
    brassKey: { name: "황동 열쇠", icon: "🔑", description: "묵직한 황동 열쇠. 문 열쇠일까?" },
  },

  scenes: {
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
  },

  hotspots: {
    /* 북쪽: 책장 퍼즐 */
    book(ctx) {
      if (ctx.flag("compartmentOpen")) return ctx.say("책들은 모두 안쪽으로 눌려 있다.");
      const color = ctx.el.getAttribute("data-color")!;
      const input = (ctx.state.inputs.books ??= []);
      if (input.includes(color)) return ctx.say("이미 눌린 책이다.");
      input.push(color);
      const correct = input.every((c, i) => c === BOOK_ORDER[i]);
      if (!correct) {
        ctx.state.inputs.books = [];
        ctx.play("wrong");
        ctx.effect("shake");
        return ctx.say("덜컥… 눌렀던 책들이 전부 튀어나왔다. 순서가 틀린 것 같다.");
      }
      if (input.length === BOOK_ORDER.length) {
        ctx.set("compartmentOpen");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("철컥! 책장 맨 아래 칸에서 무언가 열리는 소리가 났다.");
      }
      ctx.play("press");
      ctx.say(`${COLORS[color].name} 책이 안쪽으로 쑥 들어갔다.`);
    },
    compartment(ctx) {
      if (!ctx.flag("compartmentOpen")) return ctx.say("책장 아래쪽 나무판. 이음새가 살짝 보인다.");
      if (ctx.flag("keyTaken")) return ctx.say("비밀 칸은 이제 비어 있다.");
      ctx.set("keyTaken");
      ctx.give("smallKey");
      ctx.say("🗝️ 작은 열쇠를 얻었다!");
    },
    plainBooks(ctx) {
      ctx.say("낡은 책들이다. 『새들의 언어』, 『시간의 철학』… 딱히 특별한 건 없어 보인다.");
    },
    plant(ctx) {
      ctx.say("잘 자란 화분이다. 흙 속엔 아무것도 없다.");
    },

    /* 동쪽: 책상 */
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("magnifierTaken")) return ctx.say("서랍은 비어 있다.");
        ctx.set("magnifierTaken");
        ctx.give("magnifier");
        return ctx.say("🔍 서랍 안에서 돋보기를 찾았다!");
      }
      if (ctx.selected() === "smallKey") {
        ctx.consume("smallKey");
        ctx.set("drawerOpen");
        ctx.play("unlock");
        return ctx.say("작은 열쇠가 딱 맞는다! 서랍이 스르륵 열렸다.");
      }
      ctx.play("locked");
      if (ctx.has("smallKey")) return ctx.say("잠겨 있다. 인벤토리에서 열쇠를 선택한 뒤 다시 눌러보자.");
      ctx.say("서랍이 잠겨 있다. 아주 작은 열쇠 구멍이 있다.");
    },
    letter(ctx) {
      const readable = ctx.selected() === "magnifier" || ctx.flag("letterRead");
      if (readable) ctx.set("letterRead");
      const body = readable
        ? `<p>이 서재에 들어온 손님에게.</p>
           <p>내 보물은 책상 아래 금고에 넣어두었다네.<br/>
           비밀번호는 <b>이 방의 시간이 멈춘 그 순간</b>이지.</p>
           <p>(시와 분, 네 자리)</p>
           <p style="text-align:right">— H</p>`
        : `<p>이 서재에 들어온 손님에게.</p>
           <p class="tiny">내 보물은 책상 아래 금고에 넣어두었다네. 비밀번호는 이 방의 시간이 멈춘 그 순간이지.</p>`;
      ctx.play("paper");
      ctx.openModal(`<h3>편지</h3><div class="letter">${body}</div>`);
      ctx.say(readable ? "돋보기로 보니 작은 글씨가 또렷하게 읽힌다." : "첫 줄 아래는 글씨가 너무 작아서 읽을 수 없다…");
    },
    safe(ctx) {
      if (ctx.flag("safeOpen")) {
        if (ctx.flag("brassKeyTaken")) return ctx.say("금고는 비어 있다.");
        ctx.set("brassKeyTaken");
        ctx.give("brassKey");
        return ctx.say("🔑 금고 안에서 황동 열쇠를 얻었다!");
      }
      let code = "";
      ctx.openModal(
        `<h3>금고</h3>
         <div class="keypad-display" id="kp-display">____</div>
         <div class="keypad">
           ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-key="${n}">${n}</button>`).join("")}
           <button type="button" data-key="C">C</button>
           <button type="button" data-key="0">0</button>
           <button type="button" data-key="OK">OK</button>
         </div>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#kp-display")!;
          const show = () => (display.textContent = code.padEnd(4, "_"));
          root.querySelector(".keypad")!.addEventListener("click", (e) => {
            const key = (e.target as HTMLElement).dataset.key;
            if (!key) return;
            ctx.play("beep");
            if (key === "C") code = "";
            else if (key === "OK") {
              if (code === SAFE_CODE) {
                ctx.set("safeOpen");
                ctx.play("unlock");
                ctx.effect("flash");
                ctx.closeModal();
                ctx.say("삐리릭♪ 금고 문이 열렸다!");
                ctx.update();
                return;
              }
              code = "";
              display.textContent = "ERR";
              ctx.play("wrong");
              ctx.effect("shake", "modal");
              ctx.say("삐빅! 비밀번호가 틀렸다.");
              return;
            } else if (code.length < 4) code += key;
            show();
          });
        }
      );
      ctx.say("4자리 숫자 금고다.");
    },
    window(ctx) {
      ctx.say("창밖은 깜깜한 밤이다. 창문은 단단히 고정되어 있다.");
    },
    lamp(ctx) {
      ctx.say("따뜻한 빛의 스탠드. 이 불빛 덕분에 방이 보인다.");
    },

    /* 남쪽: 출입문 */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "brassKey") {
        ctx.consume("brassKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("brassKey")) return ctx.say("인벤토리에서 황동 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("문이 굳게 잠겨 있다. 황동색 열쇠 구멍이 보인다.");
    },
    coatRack(ctx) {
      ctx.say("빨간 코트가 걸려 있다. 주머니는 비어 있다.");
    },
    rug(ctx) {
      ctx.say("푹신한 카펫. 들춰봐도 아무것도 없다.");
    },

    /* 서쪽: 그림과 시계 */
    painting(ctx) {
      ctx.openModal(
        `<h3>그림</h3><svg viewBox="80 60 340 250">${painting(110, 90, 280, 190)}</svg>
         <p>새 네 마리가 나뭇가지에 나란히 앉아 있다.</p>`
      );
      ctx.say("새들이 왼쪽부터 차례대로 앉아 있는 그림이다. 색깔이 제각각이다.");
    },
    clock(ctx) {
      ctx.openModal(`<h3>벽시계</h3><svg viewBox="0 0 240 240">${clockFace(120, 120, 100)}</svg>`);
      ctx.say("초침 소리가 들리지 않는다. 시계가 멈춰 있다.");
    },
    globe(ctx) {
      ctx.say("오래된 지구본. 빙글 돌려봤지만 아무 일도 일어나지 않았다.");
    },
  },

  hint(s) {
    const f = s.flags;
    if (!f.compartmentOpen)
      return [
        "서쪽 벽 그림을 다시 살펴봐. 색깔들이 어떤 순서로 늘어서 있지 않아?",
        "그림 속 새 네 마리의 색 순서(왼쪽부터)대로 북쪽 책장 가운데 칸의 같은 색 책을 눌러. 보라 책은 그림에 없으니 함정이야.",
        "북쪽 책장의 책을 파랑 → 노랑 → 빨강 → 초록 순서로 눌러.",
      ];
    if (!f.keyTaken)
      return [
        "책장에서 뭔가 열리는 소리가 났지?",
        "책장 맨 아래 칸 나무판이 열렸어. 그 안을 확인해봐.",
        "북쪽 책장 맨 아래 열린 칸을 눌러 작은 열쇠를 챙겨.",
      ];
    if (!f.drawerOpen)
      return [
        "작은 열쇠가 맞을 만한 작은 열쇠 구멍이 어딘가 있었어.",
        "동쪽 책상에 잠긴 서랍이 있어. 열쇠는 인벤토리에서 선택한 다음 써야 해.",
        "인벤토리에서 작은 열쇠를 선택하고 동쪽 책상 서랍을 눌러.",
      ];
    if (!f.magnifierTaken)
      return ["열린 서랍 안을 살펴봐.", "서랍 안에 쓸 만한 도구가 들어 있어.", "동쪽 책상의 열린 서랍을 눌러 돋보기를 챙겨."];
    if (!f.letterRead)
      return [
        "책상 위에 글씨가 너무 작아 못 읽은 게 있지 않았어?",
        "돋보기를 들고 편지를 보면 작은 글씨가 읽혀.",
        "인벤토리에서 돋보기를 선택하고 동쪽 책상 위 편지를 눌러.",
      ];
    if (!f.safeOpen)
      return [
        "편지는 '이 방의 시간이 멈춘 그 순간'이라고 했지. 이 방에서 멈춰 있는 건 뭘까?",
        "서쪽 벽 시계가 멈춰 있어. 시와 분을 이어서 4자리 숫자로 만들어 금고에 넣어봐.",
        "시계는 10시 35분에 멈춰 있어. 동쪽 책상 아래 금고에 1035를 누르고 OK.",
      ];
    if (!f.brassKeyTaken)
      return ["열린 금고 안을 확인해봐.", "금고 안에 묵직한 열쇠가 있어.", "동쪽의 열린 금고를 눌러 황동 열쇠를 챙겨."];
    return [
      "황동 열쇠가 맞을 만한 곳은 하나뿐이지.",
      "남쪽 출입문에 황동색 열쇠 구멍이 있어.",
      "인벤토리에서 황동 열쇠를 선택하고 남쪽 문을 눌러!",
    ];
  },
  meta: {
    difficulty: 1,
    fear: 1,
    minutes: 8,
    lockRatio: 30,
    tagline: "눈을 뜨니 낯선 서재, 첫 번째 방",
  },
};
