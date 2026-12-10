import type { GameState, Room } from "../engine/types";
import { toClockTower } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 톱니 세 개. 크기(반지름)는 2D 화면 기준 */
export const GEARS = {
  gearL: { name: "큰 톱니", r: 52 },
  gearS: { name: "작은 톱니", r: 26 },
  gearM: { name: "중간 톱니", r: 38 },
} as const;
export type GearId = keyof typeof GEARS;
/** 시계 장치의 빈 축 (왼쪽부터). 각 축에 맞는 톱니 */
export const PEGS: GearId[] = ["gearL", "gearS", "gearM"];

/** 시계가 멈춘 시각 = 공구함 비밀번호 */
export const STOPPED = { h: 3, m: 40 };
const TOOLBOX_CODE = `${String(STOPPED.h).padStart(2, "0")}${String(STOPPED.m).padStart(2, "0")}`; // "0340"

/** 기억의 장: 지나온 방 순서 */
export const MEMORY_SYMBOLS = ["📖", "🌱", "⭐", "🎵", "⚙️"];
const MEMORY_CODE = ["📖", "🌱", "⭐", "🎵"].join("");

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/** 톱니 모양 (중심, 반지름) */
export function gearPath(cx: number, cy: number, r: number) {
  const teeth = Math.max(8, Math.round(r / 4));
  const pts: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (Math.PI * 2 * i) / (teeth * 4);
    const rr = i % 4 < 2 ? r : r * 0.8;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}"/>`;
}
function gear(cx: number, cy: number, r: number, fill = "#b8893a", spin = "") {
  return `<g fill="${fill}" stroke="#4a3010" stroke-width="2" ${spin}>${gearPath(cx, cy, r)}<circle cx="${cx}" cy="${cy}" r="${r * 0.35}" fill="#3a2a14"/><circle cx="${cx}" cy="${cy}" r="${r * 0.12}" fill="#c99a48"/></g>`;
}

function wall(label: string, inner: string) {
  const bricks = Array.from({ length: 13 }, (_, row) =>
    Array.from({ length: 11 }, (_, c) => `<rect x="${c * 80 - (row % 2) * 40}" y="${row * 30}" width="78" height="28" fill="#5b5048" opacity="${0.55 + ((row * 7 + c * 3) % 5) * 0.08}"/>`).join("")
  ).join("");
  const boards = Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${410 + i * 16}" x2="800" y2="${410 + i * 16}" stroke="#1e160f" stroke-width="2"/>`).join("");
  return svg(`
    <rect width="800" height="400" fill="#2e2824"/>${bricks}
    <rect y="400" width="800" height="100" fill="#3a2b1e"/>${boards}
    <rect y="394" width="800" height="10" fill="#17110c"/>
    <rect x="0" y="20" width="800" height="24" fill="#3a2b1e"/>
    ${inner}
    <text x="16" y="70" fill="#f1e6d2" opacity="0.6" font-size="16">${label}</text>`);
}

function clockHands(cx: number, cy: number, h: number, m: number, color = "#1a1410", k = 1) {
  const ma = (m / 60) * Math.PI * 2 - Math.PI / 2;
  const ha = ((h % 12) / 12 + m / 720) * Math.PI * 2 - Math.PI / 2;
  return `<line x1="${cx}" y1="${cy}" x2="${(cx + 60 * k * Math.cos(ha)).toFixed(1)}" y2="${(cy + 60 * k * Math.sin(ha)).toFixed(1)}" stroke="${color}" stroke-width="${9 * k}" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${(cx + 92 * k * Math.cos(ma)).toFixed(1)}" y2="${(cy + 92 * k * Math.sin(ma)).toFixed(1)}" stroke="${color}" stroke-width="${Math.max(2, 5 * k)}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="${9 * k}" fill="${color}"/>`;
}

const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/** 시계 숫자판 (뒤에서 비치는 빛) */
export function clockFaceSvg(cx: number, cy: number, r: number, running: boolean) {
  const nums = ROMAN.map((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return `<text x="${(cx + r * 0.78 * Math.cos(a)).toFixed(1)}" y="${(cy + r * 0.78 * Math.sin(a) + 8).toFixed(1)}" font-size="${r * 0.15}" text-anchor="middle" fill="#2a1d10" font-family="serif">${n}</text>`;
  }).join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${running ? "#fff2c4" : "#d9cfb4"}" stroke="#3a2a14" stroke-width="10"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.62}" fill="none" stroke="#3a2a14" stroke-width="2" opacity="0.5"/>
    ${nums}
    ${running ? clockHands(cx, cy, 12, 0) : clockHands(cx, cy, STOPPED.h, STOPPED.m)}`;
}

/** 모터 톱니(x 170, r 20)부터 서로 맞물리도록 늘어선 축 위치 */
export const PEG_POS = [{ x: 234, y: 330 }, { x: 304, y: 330 }, { x: 360, y: 330 }];

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const running = !!s.flags.clockRunning;
  const placed = s.inputs.pegs ?? [];
  const spin = (inner: string, dir: number, dur: number, x: number, y: number) =>
    running ? `<g>${inner}<animateTransform attributeName="transform" type="rotate" from="0 ${x} ${y}" to="${360 * dir} ${x} ${y}" dur="${dur}s" repeatCount="indefinite"/></g>` : inner;
  const pegs = PEGS.map((id, i) => {
    const { x, y } = PEG_POS[i];
    const r = GEARS[id].r;
    if (placed[i]) return spin(gear(x, y, r), i % 2 ? 1 : -1, r / 12, x, y);
    return `<g data-hotspot="peg" data-i="${i}">
      <circle cx="${x}" cy="${y}" r="${r}" fill="#000" opacity="0.25" stroke="#e0b354" stroke-width="2" stroke-dasharray="6 5"/>
      <circle cx="${x}" cy="${y}" r="7" fill="#777"/>
    </g>`;
  }).join("");
  return wall("북쪽 · 시계 장치", `
    <g data-hotspot="clockFace">
      <circle cx="400" cy="170" r="140" fill="#ffd76a" opacity="${running ? 0.3 : 0.08}"/>
      ${clockFaceSvg(400, 170, 120, running)}
    </g>
    <g data-hotspot="motor">
      <rect x="80" y="290" width="90" height="100" fill="#3a3a40" stroke="#15151a" stroke-width="3"/>
      ${spin(gear(170, 330, 20, "#8a8a92"), 1, 1.6, 170, 330)}
      <circle cx="125" cy="320" r="10" fill="${running ? "#7cf29a" : "#c0533a"}"/>
    </g>
    ${pegs}
    <g data-hotspot="output">
      <rect x="415" y="250" width="10" height="80" fill="#6b6b72"/>
      ${spin(gear(420, 330, 30, "#8a8a92"), 1, 2.5, 420, 330)}
    </g>
  `);
}

function eastScene(s: GameState) {
  const open = !!s.flags.toolboxOpen;
  return wall("동쪽 · 작업대", `
    <rect x="120" y="270" width="520" height="22" fill="#5a3e2b"/>
    <rect x="135" y="292" width="18" height="104" fill="#3a2a1a"/><rect x="607" y="292" width="18" height="104" fill="#3a2a1a"/>
    <rect x="120" y="120" width="300" height="12" fill="#5a3e2b"/>
    <g data-hotspot="oilCan">
      ${s.flags.oilTaken ? "" : `<rect x="330" y="80" width="40" height="40" rx="6" fill="#c0533a" stroke="#4a1a10" stroke-width="2"/><path d="M370 92 L 400 72" stroke="#888" stroke-width="5"/><rect x="342" y="72" width="16" height="10" fill="#888"/>`}
    </g>
    <g data-hotspot="blueprint" transform="rotate(-4 250 250)">
      <rect x="170" y="222" width="150" height="48" fill="#2b5a8a" stroke="#9fd6ff"/>
      <circle cx="205" cy="246" r="14" fill="none" stroke="#9fd6ff"/><circle cx="232" cy="246" r="7" fill="none" stroke="#9fd6ff"/><circle cx="254" cy="246" r="10" fill="none" stroke="#9fd6ff"/>
    </g>
    <g data-hotspot="toolbox">
      ${open
        ? `<rect x="430" y="210" width="150" height="60" fill="#8a2a2a" stroke="#3a0a0a" stroke-width="3"/>
           <polygon points="430,210 580,210 570,170 440,170" fill="#a33a3a" stroke="#3a0a0a" stroke-width="3"/>
           <rect x="440" y="214" width="130" height="20" fill="#2a0a0a"/>
           ${s.flags.smallTaken ? "" : gear(505, 222, 13)}`
        : `<rect x="430" y="210" width="150" height="60" fill="#8a2a2a" stroke="#3a0a0a" stroke-width="3"/>
           <rect x="430" y="200" width="150" height="14" fill="#a33a3a" stroke="#3a0a0a" stroke-width="2"/>
           <rect x="485" y="228" width="40" height="22" rx="3" fill="#1f2a22"/>
           <text x="505" y="244" font-size="11" fill="#7cf29a" text-anchor="middle">--:--</text>`}
    </g>
    <g data-hotspot="lamp">
      <line x1="680" y1="44" x2="680" y2="130" stroke="#222" stroke-width="2"/>
      <path d="M655 150 L 705 150 L 690 128 L 670 128 Z" fill="#3a3a40"/>
      <circle cx="680" cy="152" r="8" fill="#fff1c2"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const freed = !!s.flags.rustFreed;
  return wall("서쪽 · 녹슨 톱니와 추", `
    <g data-hotspot="weights">
      <line x1="160" y1="44" x2="160" y2="300" stroke="#777" stroke-width="3" stroke-dasharray="4 3"/>
      <line x1="220" y1="44" x2="220" y2="220" stroke="#777" stroke-width="3" stroke-dasharray="4 3"/>
      <rect x="140" y="300" width="40" height="70" rx="6" fill="#4a4a52"/>
      <rect x="200" y="220" width="40" height="70" rx="6" fill="#4a4a52"/>
    </g>
    <g data-hotspot="rustyGear">
      <rect x="430" y="140" width="200" height="200" fill="#2a221c" stroke="#15100c" stroke-width="4"/>
      ${s.flags.bigTaken ? `<circle cx="530" cy="240" r="8" fill="#777"/>` : gear(530, 240, 70, freed ? "#c99a48" : "#8a4a2a")}
      ${!freed && !s.flags.bigTaken ? `<circle cx="500" cy="210" r="14" fill="#6a3018" opacity="0.8"/><circle cx="560" cy="270" r="10" fill="#6a3018" opacity="0.8"/>` : ""}
    </g>
    <g data-hotspot="note">
      <rect x="270" y="150" width="90" height="70" fill="#efe3c6" transform="rotate(4 315 185)"/>
      <line x1="282" y1="170" x2="345" y2="172" stroke="#555"/><line x1="282" y1="185" x2="340" y2="187" stroke="#555"/><line x1="282" y1="200" x2="330" y2="202" stroke="#555"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const running = !!s.flags.clockRunning;
  const door = s.flags.doorOpen
    ? `<path d="M320 400 L320 190 A80 80 0 0 1 480 190 L480 400 Z" fill="#a9c7e8"/>
       <rect x="320" y="330" width="160" height="70" fill="#4d7a3e"/>
       <circle cx="440" cy="200" r="18" fill="#fff6d8"/>`
    : `<path d="M320 400 L320 190 A80 80 0 0 1 480 190 L480 400 Z" fill="#3a3a40" stroke="#15151a" stroke-width="5"/>
       ${[220, 290, 360].map((y) => `<rect x="320" y="${y}" width="160" height="8" fill="#22222a"/>`).join("")}
       <circle cx="400" cy="270" r="30" fill="#d9cfb4" stroke="#3a2a14" stroke-width="4"/>
       ${clockHands(400, 270, running ? 12 : STOPPED.h, running ? 0 : STOPPED.m, "#1a1410", 0.28)}
       <circle cx="460" cy="300" r="7" fill="${running ? "#7cf29a" : "#c0533a"}"/>`;
  const cab = s.flags.cabinetOpen
    ? `<rect x="580" y="200" width="140" height="196" fill="#2a1a10" stroke="#120a05" stroke-width="3"/>
       <rect x="590" y="212" width="120" height="170" fill="#120a05"/>
       ${s.flags.midTaken ? "" : gear(650, 300, 20)}`
    : `<rect x="580" y="200" width="140" height="196" fill="#5a3e2b" stroke="#120a05" stroke-width="3"/>
       <rect x="596" y="230" width="108" height="40" rx="4" fill="#2a1a10"/>
       ${[0, 1, 2, 3].map((i) => `<rect x="${601 + i * 26}" y="236" width="22" height="28" rx="3" fill="#efe3c6"/>`).join("")}
       <text x="650" y="300" font-size="12" text-anchor="middle" fill="#efe3c6">지나온 길</text>`;
  return wall("남쪽 · 철문과 기억의 장", `
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="cabinet">${cab}</g>
    <g data-hotspot="bellRope">
      <line x1="150" y1="44" x2="150" y2="330" stroke="#a37a4a" stroke-width="6"/>
      <ellipse cx="150" cy="340" rx="10" ry="16" fill="#c0533a"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const clocktower: Room = {
  id: "clocktower",
  title: "시계탑 꼭대기",
  intro: "멈춰 버린 거대한 시계 뒤편, 시계탑 꼭대기다. 시계를 다시 움직여야 문이 열릴 것 같다. ◀ ▶ 로 둘러보자.",
  story: toClockTower,
  startScene: "south",
  view3d: () => import("./clocktower3d").then((m) => m.createClockTower3D()),
  winMessage: "덜컹, 철문의 빗장이 풀렸다. 문 밖으로 새벽빛이 쏟아진다… 그런데 계단은 아래로 이어져 있다. 시계탑을 빠져나왔다!",

  items: {
    gearS: { name: "작은 톱니", icon: "⚙️", description: "손바닥만 한 작은 톱니바퀴." },
    gearM: { name: "중간 톱니", icon: "⚙️", description: "중간 크기 톱니바퀴." },
    gearL: { name: "큰 톱니", icon: "⚙️", description: "묵직한 큰 톱니바퀴." },
    oilCan: { name: "기름통", icon: "🛢️", description: "기계용 기름. 녹슨 곳에 쓰면 좋겠다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 북쪽: 시계 장치 */
    clockFace(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("시계가 힘차게 째깍거린다. 바늘은 정각 12시를 가리킨다.");
      ctx.say(`거대한 시계 숫자판을 뒤에서 보고 있다. 바늘은 ${STOPPED.h}시 ${STOPPED.m}분에 멈춰 있다.`);
    },
    motor(ctx) {
      if (ctx.flag("clockRunning")) return ctx.say("태엽 모터가 힘차게 돌고 있다.");
      ctx.say("태엽 모터. 힘은 남아 있지만, 시계까지 이어줄 톱니가 빠져 있다.");
    },
    output(ctx) {
      ctx.say("시계 바늘로 이어지는 톱니. 왼쪽 모터와는 빈 축 세 개로 떨어져 있다.");
    },
    peg(ctx) {
      const i = Number(ctx.el.getAttribute("data-i"));
      const sel = ctx.selected() as GearId | null;
      if (!sel || !(sel in GEARS)) {
        ctx.play("locked");
        return ctx.say("톱니가 빠진 축이다. 바닥에 그려진 점선 원의 크기를 잘 보자.");
      }
      if (PEGS[i] !== sel) {
        ctx.play("wrong");
        ctx.effect("shake");
        return ctx.say(`${GEARS[sel].name}는 이 축에 맞지 않는다. 옆 톱니와 맞물리지 않아.`);
      }
      const placed = (ctx.state.inputs.pegs ??= ["", "", ""]);
      placed[i] = sel;
      ctx.consume(sel);
      ctx.play("gear");
      if (placed.every(Boolean)) {
        ctx.set("clockRunning");
        ctx.play("bell");
        ctx.effect("flash");
        return ctx.say("마지막 톱니가 맞물리자 시계가 움직이기 시작했다! 뎅— 뎅— 종소리와 함께 어딘가에서 빗장 풀리는 소리가 들린다.");
      }
      ctx.say(`${GEARS[sel].name}를 축에 끼웠다. 딱 맞는다!`);
    },

    /* 동쪽: 작업대 */
    oilCan(ctx) {
      if (ctx.flag("oilTaken")) return ctx.say("선반은 비어 있다.");
      ctx.set("oilTaken");
      ctx.give("oilCan");
      ctx.say("🛢️ 선반에서 기름통을 얻었다!");
    },
    blueprint(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>시계 장치 설계도</h3>
        ${svg(`<rect width="380" height="200" fill="#2b5a8a"/>
          <g fill="none" stroke="#9fd6ff" stroke-width="2">
            <rect x="12" y="70" width="50" height="60"/>
            ${gearPath(110, 100, 46)}${gearPath(175, 100, 22)}${gearPath(228, 100, 34)}${gearPath(305, 100, 28)}
          </g>
          <text x="37" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">모터</text>
          <text x="305" y="150" fill="#9fd6ff" font-size="12" text-anchor="middle">바늘</text>
          <text x="190" y="185" fill="#9fd6ff" font-size="12" text-anchor="middle">큰 것 · 작은 것 · 중간 것</text>`, "0 0 380 200")}
        <p>톱니 세 개가 모터와 바늘 사이를 잇는다.</p>`);
      ctx.say("시계 장치 설계도다.");
    },
    lamp(ctx) {
      ctx.say("작업등이 작업대를 비춘다.");
    },
    toolbox(ctx) {
      if (ctx.flag("toolboxOpen")) {
        if (ctx.flag("smallTaken")) return ctx.say("공구함엔 녹슨 나사뿐이다.");
        ctx.set("smallTaken");
        ctx.give("gearS");
        return ctx.say("⚙️ 공구함에서 작은 톱니를 찾았다!");
      }
      let code = "";
      const show = () => (code.padEnd(4, "_").slice(0, 2) + ":" + code.padEnd(4, "_").slice(2));
      ctx.openModal(
        `<h3>공구함</h3>
         <p>뚜껑에 새겨진 글: <i>"시간이 멈춘 그때"</i></p>
         <div class="keypad-display" id="tb-display">__:__</div>
         <div class="keypad">
           ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-key="${n}">${n}</button>`).join("")}
           <button type="button" data-key="C">C</button>
           <button type="button" data-key="0">0</button>
           <button type="button" data-key="OK">OK</button>
         </div>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#tb-display")!;
          root.querySelector(".keypad")!.addEventListener("click", (e) => {
            const key = (e.target as HTMLElement).dataset.key;
            if (!key) return;
            ctx.play("beep");
            if (key === "C") code = "";
            else if (key === "OK") {
              if (code === TOOLBOX_CODE) {
                ctx.set("toolboxOpen");
                ctx.play("unlock");
                ctx.effect("flash");
                ctx.closeModal();
                ctx.say("철컥! 공구함이 열렸다.");
                ctx.update();
                return;
              }
              code = "";
              display.textContent = "ERR";
              ctx.play("wrong");
              ctx.effect("shake", "modal");
              ctx.say("삐빅! 시각이 틀렸다.");
              return;
            } else if (code.length < 4) code += key;
            display.textContent = show();
          });
        }
      );
      ctx.say("시각을 입력하는 자물쇠가 달린 공구함이다.");
    },

    /* 서쪽 */
    weights(ctx) {
      ctx.say("시계를 움직이는 무거운 추가 쇠사슬에 매달려 있다.");
    },
    note(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>벽의 쪽지</h3>
        <div class="letter"><p>이 시계는 내 저택의 심장이오.<br/>심장이 다시 뛰면, 마지막 문이 열릴 것이오.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("벽에 쪽지가 붙어 있다.");
    },
    rustyGear(ctx) {
      if (ctx.flag("bigTaken")) return ctx.say("톱니를 뺀 빈 축만 남았다.");
      if (ctx.flag("rustFreed")) {
        ctx.set("bigTaken");
        ctx.give("gearL");
        return ctx.say("⚙️ 큰 톱니를 축에서 빼냈다!");
      }
      if (ctx.selected() === "oilCan") {
        ctx.consume("oilCan");
        ctx.set("rustFreed");
        ctx.play("water");
        return ctx.say("녹슨 톱니에 기름을 듬뿍 발랐다. 끼익… 이제 움직인다!");
      }
      ctx.play("locked");
      if (ctx.has("oilCan")) return ctx.say("인벤토리에서 기름통을 선택하고 톱니를 눌러보자.");
      ctx.say("커다란 톱니가 녹슬어 꿈쩍도 하지 않는다.");
    },

    /* 남쪽 */
    bellRope(ctx) {
      ctx.play("bell");
      ctx.say("밧줄을 당기자 머리 위 어딘가에서 종이 울렸다. 뎅—");
    },
    cabinet(ctx) {
      if (ctx.flag("cabinetOpen")) {
        if (ctx.flag("midTaken")) return ctx.say("장 안은 비어 있다.");
        ctx.set("midTaken");
        ctx.give("gearM");
        return ctx.say("⚙️ 기억의 장 안에서 중간 톱니를 찾았다!");
      }
      const slots = [0, 0, 0, 0];
      ctx.openModal(
        `<h3>기억의 장</h3>
         <p>판에 새겨진 글: <i>"손님, 당신이 지나온 길을 기억하시오?"</i></p>
         <div class="sym-lock">${slots.map((_, i) => `<button type="button" data-slot="${i}">${MEMORY_SYMBOLS[0]}</button>`).join("")}</div>
         <button type="button" class="primary" id="mem-ok">열어보기</button>`,
        (root) => {
          root.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((b) =>
            b.addEventListener("click", () => {
              const i = Number(b.dataset.slot);
              slots[i] = (slots[i] + 1) % MEMORY_SYMBOLS.length;
              b.textContent = MEMORY_SYMBOLS[slots[i]];
              ctx.play("press");
            })
          );
          root.querySelector("#mem-ok")!.addEventListener("click", () => {
            if (slots.map((i) => MEMORY_SYMBOLS[i]).join("") === MEMORY_CODE) {
              ctx.set("cabinetOpen");
              ctx.play("unlock");
              ctx.effect("flash");
              ctx.closeModal();
              ctx.say("딸깍! 기억의 장이 열렸다.");
              ctx.update();
              return;
            }
            ctx.play("wrong");
            ctx.effect("shake", "modal");
            ctx.say("아니다. 지나온 길을 차근차근 떠올려보자.");
          });
        }
      );
      ctx.say("그림 네 칸을 맞추는 자물쇠가 달린 장이다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.flag("clockRunning")) {
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      ctx.say("무거운 철문. 가운데 작은 시계가 북쪽 큰 시계와 같은 시각에 멈춰 있다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const placed = (s.inputs.pegs ?? []).filter(Boolean).length;
    if (!f.toolboxOpen)
      return [
        "동쪽 공구함 뚜껑에 '시간이 멈춘 그때'라고 적혀 있지. 이 탑에서 멈춘 건 뭘까?",
        "북쪽 큰 시계(남쪽 철문의 작은 시계도 같아)가 멈춘 시각을 시·분 두 자리씩, 4자리로 공구함에 넣어.",
        `시계는 ${STOPPED.h}시 ${STOPPED.m}분에 멈춰 있어. 동쪽 공구함에 ${TOOLBOX_CODE}을 누르고 OK.`,
      ];
    if (!f.smallTaken)
      return ["열린 공구함 안을 확인해봐.", "공구함 안에 톱니 하나가 있어.", "동쪽의 열린 공구함을 눌러 작은 톱니를 챙겨."];
    if (!f.oilTaken && !f.rustFreed)
      return [
        "서쪽에 녹슬어 꿈쩍 않는 게 있었지. 녹엔 뭐가 좋을까?",
        "동쪽 작업대 위쪽 선반을 봐.",
        "동쪽 작업대 위 선반의 기름통을 눌러 챙겨.",
      ];
    if (!f.rustFreed)
      return [
        "기름은 녹슨 곳에 쓰는 거지.",
        "서쪽 벽의 커다란 녹슨 톱니에 기름을 발라봐.",
        "기름통을 선택하고 서쪽 녹슨 톱니를 눌러.",
      ];
    if (!f.bigTaken)
      return ["녹이 풀렸어. 이제 움직일 수 있겠지?", "녹을 푼 톱니는 축에서 뺄 수 있어.", "서쪽 톱니를 한 번 더 눌러 큰 톱니를 챙겨."];
    if (!f.cabinetOpen)
      return [
        "남쪽 기억의 장은 '당신이 지나온 길'을 묻고 있어. 이 저택에서 거쳐온 곳들을 떠올려봐.",
        "그림 하나하나가 지금까지 탈출한 방을 뜻해. 지나온 방 네 곳을 순서대로 맞추면 돼. 톱니(⚙️)는 지금 이 방이라 안 들어가.",
        "기억의 장 네 칸을 📖 · 🌱 · ⭐ · 🎵 (서재 → 온실 → 천문대 → 음악실)로 맞추고 '열어보기'.",
      ];
    if (!f.midTaken)
      return ["열린 기억의 장 안을 확인해봐.", "장 안에 마지막 톱니가 있어.", "남쪽의 열린 기억의 장을 눌러 중간 톱니를 챙겨."];
    if (placed < 3)
      return [
        "톱니 세 개가 다 모였어. 북쪽 시계 장치의 빈 축을 봐.",
        "빈 축마다 점선 원이 그려져 있고, 그 크기가 맞는 톱니야. 동쪽 작업대 설계도에도 '큰 것 · 작은 것 · 중간 것'이라고 적혀 있어.",
        "북쪽 빈 축에 왼쪽부터 큰 톱니 · 작은 톱니 · 중간 톱니를 하나씩 선택해서 끼워.",
      ];
    return [
      "시계가 다시 뛰기 시작했어! 빗장 풀리는 소리 들었지?",
      "남쪽 철문이 이제 열려 있어.",
      "남쪽 철문을 눌러 나가!",
    ];
  },
  meta: {
    difficulty: 3,
    fear: 2,
    minutes: 14,
    lockRatio: 45,
    tagline: "멈춘 시계탑, 저택의 심장을 다시 뛰게 하라",
  },
};
