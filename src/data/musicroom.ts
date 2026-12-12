import type { GameState, Room } from "../engine/types";
import { playNote } from "../engine/sound";
import { toMusicRoom } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 피아노 건반 (왼쪽부터) */
export const KEYS = [
  { id: "do", name: "도" },
  { id: "re", name: "레" },
  { id: "mi", name: "미" },
  { id: "fa", name: "파" },
  { id: "sol", name: "솔" },
  { id: "la", name: "라" },
  { id: "si", name: "시" },
  { id: "do2", name: "도" },
];
/** 오르골이 기억하는 노래 = 피아노로 쳐야 할 멜로디 */
export const MELODY = ["sol", "mi", "mi", "fa", "re"];
/** 박자 (초) */
const BEATS = [0, 0.42, 0.84, 1.5, 1.92];

/** 첼로 케이스 자물쇠: 연주회 순서대로 */
export const CASE_SYMBOLS = ["♩", "♪", "♫", "♬"];
export const PROGRAM = [
  { sym: "♫", title: "밤의 노래 — 달빛 아래서" },
  { sym: "♩", title: "왈츠 — 회전목마" },
  { sym: "♬", title: "자장가 — 오르골의 꿈" },
];
const CASE_CODE = PROGRAM.map((p) => p.sym).join("");

export function playMelody() {
  MELODY.forEach((n, i) => playNote(n, BEATS[i], "box"));
}

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

function wall(label: string, inner: string) {
  const stripes = Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" y="0" width="20" height="300" fill="#000" opacity="0.07"/>`).join("");
  const panels = Array.from({ length: 6 }, (_, i) => `<rect x="${18 + i * 132}" y="318" width="112" height="66" rx="4" fill="none" stroke="#2a120f" stroke-width="3" opacity="0.7"/>`).join("");
  const boards = Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${410 + i * 16}" x2="800" y2="${410 + i * 16}" stroke="#24150c" stroke-width="2"/>`).join("");
  return svg(`
    <rect width="800" height="300" fill="#4a1f24"/>${stripes}
    <rect y="300" width="800" height="100" fill="#3a1a14"/>${panels}
    <rect y="296" width="800" height="8" fill="#b8893a"/>
    <rect y="400" width="800" height="100" fill="#3b2a1d"/>${boards}
    <rect y="394" width="800" height="10" fill="#1e0f0b"/>
    ${inner}
    <text x="16" y="28" fill="#f1e6d2" opacity="0.6" font-size="16">${label}</text>`);
}

/** 오르골 원통의 핀 배열 (가로 = 시간, 세로 = 음) */
export function pinGrid(x: number, y: number, w: number, h: number, ink = "#3b2a1a") {
  const rows = KEYS.slice(0, 7); // 도~시
  const rh = h / rows.length;
  const cw = (w - 40) / MELODY.length;
  const lines = rows
    .map((k, r) => {
      const ry = y + h - (r + 0.5) * rh;
      return `<text x="${x + 14}" y="${ry + 5}" font-size="14" text-anchor="middle" fill="${ink}">${k.name}</text>
        <line x1="${x + 30}" y1="${ry}" x2="${x + w}" y2="${ry}" stroke="${ink}" stroke-width="1" opacity="0.3"/>`;
    })
    .join("");
  const pins = MELODY.map((n, c) => {
    const r = rows.findIndex((k) => k.id === n);
    const cx = x + 40 + (c + 0.5) * cw;
    const cy = y + h - (r + 0.5) * rh;
    return `<circle cx="${cx}" cy="${cy}" r="7" fill="#c99a48" stroke="${ink}" stroke-width="2"/>
      <text x="${cx}" y="${y + h + 18}" font-size="12" text-anchor="middle" fill="${ink}" opacity="0.7">${c + 1}</text>`;
  }).join("");
  return `<rect x="${x + 30}" y="${y}" width="${w - 30}" height="${h}" rx="8" fill="none" stroke="${ink}" stroke-width="2" opacity="0.5"/>${lines}${pins}`;
}

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  const open = !!s.flags.pianoOpen;
  const keys = Array.from({ length: 22 }, (_, i) => `<rect x="${252 + i * 13.5}" y="292" width="12.5" height="40" fill="#f4efe2" stroke="#999" stroke-width="0.6"/>`).join("");
  const blacks = Array.from({ length: 22 }, (_, i) => ([0, 1, 3, 4, 5].includes(i % 7) && i < 21 ? `<rect x="${261 + i * 13.5}" y="292" width="8" height="24" fill="#111"/>` : "")).join("");
  const lid = open
    ? `<polygon points="240,150 560,150 590,110 270,110" fill="#20100c" stroke="#000" stroke-width="2"/>
       <rect x="250" y="150" width="300" height="22" fill="#120806"/>
       ${s.flags.keyTaken ? "" : `<g transform="translate(400 160)"><circle r="16" fill="#ffd76a" opacity="0.35"/><text y="8" font-size="24" text-anchor="middle">🎵</text></g>`}`
    : `<rect x="236" y="144" width="328" height="14" rx="3" fill="#2a120c" stroke="#000" stroke-width="2"/>`;
  return wall("북쪽 · 피아노", `
    <g data-hotspot="window">
      <rect x="60" y="60" width="130" height="190" rx="65" fill="#14203a" stroke="#6b4a14" stroke-width="8"/>
      <circle cx="140" cy="115" r="22" fill="#f4ecc4"/>
      <line x1="125" y1="60" x2="125" y2="250" stroke="#6b4a14" stroke-width="4"/>
      <line x1="60" y1="160" x2="190" y2="160" stroke="#6b4a14" stroke-width="4"/>
    </g>
    <g data-hotspot="piano">
      <rect x="240" y="158" width="320" height="130" fill="#1a0b08" stroke="#000" stroke-width="3"/>
      <rect x="262" y="178" width="276" height="70" rx="4" fill="#24110c"/>
      <rect x="350" y="190" width="100" height="46" fill="#efe3c6" opacity="0.85"/>
      <line x1="360" y1="202" x2="440" y2="202" stroke="#555"/><line x1="360" y1="212" x2="440" y2="212" stroke="#555"/><line x1="360" y1="222" x2="440" y2="222" stroke="#555"/>
      ${lid}
      <rect x="240" y="288" width="320" height="50" fill="#1a0b08"/>
      ${keys}${blacks}
      <rect x="240" y="332" width="320" height="64" fill="#1a0b08" stroke="#000" stroke-width="2"/>
      <rect x="250" y="390" width="16" height="8" fill="#c99a48"/><rect x="534" y="390" width="16" height="8" fill="#c99a48"/>
    </g>
    <g data-hotspot="bench">
      <rect x="320" y="360" width="160" height="16" rx="3" fill="#3a1a10"/>
      <rect x="330" y="376" width="10" height="22" fill="#24110c"/><rect x="460" y="376" width="10" height="22" fill="#24110c"/>
    </g>
    <g data-hotspot="candelabra">
      <rect x="650" y="230" width="10" height="160" fill="#b8893a"/>
      <rect x="620" y="384" width="70" height="12" rx="4" fill="#b8893a"/>
      <path d="M625 230 Q 655 260 685 230" stroke="#b8893a" stroke-width="6" fill="none"/>
      ${[625, 655, 685].map((x) => `<rect x="${x - 4}" y="205" width="8" height="25" fill="#efe6d2"/><ellipse cx="${x}" cy="199" rx="4" ry="8" fill="#ffb347"/><circle cx="${x}" cy="205" r="18" fill="#ffd76a" opacity="0.12"/>`).join("")}
    </g>
  `);
}

function eastScene(s: GameState) {
  const wound = !!s.flags.boxWound;
  return wall("동쪽 · 오르골", `
    <g data-hotspot="gramophone">
      <rect x="90" y="310" width="150" height="86" fill="#4a2a1a" stroke="#1e0f0b" stroke-width="3"/>
      <rect x="100" y="290" width="130" height="22" fill="#5a3422"/>
      <ellipse cx="160" cy="292" rx="52" ry="10" fill="#111"/>
      <path d="M200 285 L 230 200 Q 260 120 330 140 Q 300 190 245 215 Z" fill="#c99a48" stroke="#6b4a14" stroke-width="3"/>
    </g>
    <g data-hotspot="musicBox">
      <rect x="370" y="300" width="200" height="96" fill="#5a3422" stroke="#1e0f0b" stroke-width="3"/>
      <rect x="380" y="310" width="180" height="40" fill="#4a2a1a"/>
      <rect x="400" y="250" width="140" height="50" rx="4" fill="#8a4b2a" stroke="#3b1f10" stroke-width="3"/>
      <polygon points="400,250 540,250 520,${wound ? 196 : 238} 420,${wound ? 196 : 238}" fill="#a35d34" stroke="#3b1f10" stroke-width="3"/>
      ${wound ? `<rect x="430" y="256" width="80" height="20" rx="8" fill="#c99a48"/>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${436 + i * 11}" cy="${262 + (i % 3) * 4}" r="2" fill="#6b4a14"/>`).join("")}
        <text x="470" y="190" font-size="22" text-anchor="middle" fill="#ffd76a">♪ ♫</text>` : ""}
      <rect x="540" y="${wound ? 266 : 268}" width="${wound ? 26 : 8}" height="8" fill="${wound ? "#c99a48" : "#3b1f10"}"/>
      ${wound ? `<circle cx="568" cy="262" r="8" fill="none" stroke="#c99a48" stroke-width="4"/>` : ""}
    </g>
    <g data-hotspot="frame">
      <rect x="620" y="90" width="120" height="150" fill="#6b4a14"/>
      <rect x="632" y="102" width="96" height="126" fill="#d9c9a3"/>
      <path d="M660 210 Q 680 130 700 150 Q 690 180 670 210 Z" fill="#7a5a3a"/>
      <circle cx="684" cy="138" r="12" fill="#7a5a3a"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const open = !!s.flags.caseOpen;
  const caseBody = `M520 400 C 470 400 470 330 500 300 C 470 260 480 200 520 180 L 530 90 L 560 90 L 570 180 C 610 200 620 260 590 300 C 620 330 620 400 570 400 Z`;
  return wall("서쪽 · 첼로 케이스", `
    <g data-hotspot="metronome">
      <rect x="150" y="300" width="120" height="96" fill="#4a2a1a"/>
      <polygon points="180,300 240,300 222,190 198,190" fill="#7a3f25" stroke="#2a120c" stroke-width="3"/>
      <line x1="210" y1="290" x2="226" y2="205" stroke="#c99a48" stroke-width="4"/>
      <rect x="216" y="236" width="12" height="10" fill="#c99a48"/>
    </g>
    <g data-hotspot="cello">
      ${open
        ? `<path d="${caseBody}" fill="#1a0b08" stroke="#000" stroke-width="3"/>
           <path d="M520 400 C 470 400 470 330 500 300 C 470 260 480 200 520 180 L 520 400 Z" fill="#3a2418" transform="translate(-60 0) rotate(-8 520 400)" stroke="#000" stroke-width="3"/>
           ${s.flags.crankTaken ? "" : `<g><rect x="530" y="330" width="34" height="8" fill="#c99a48"/><circle cx="566" cy="334" r="8" fill="none" stroke="#c99a48" stroke-width="4"/></g>`}`
        : `<path d="${caseBody}" fill="#2c3a2a" stroke="#101810" stroke-width="3"/>
           <rect x="525" y="262" width="40" height="26" rx="4" fill="#b8893a"/>
           <text x="545" y="280" font-size="12" text-anchor="middle" fill="#1e0f0b">♩♪♫</text>`}
    </g>
    <g data-hotspot="violin">
      <ellipse cx="380" cy="190" rx="26" ry="36" fill="#a35d34"/>
      <ellipse cx="380" cy="150" rx="20" ry="26" fill="#a35d34"/>
      <rect x="376" y="80" width="8" height="70" fill="#2a120c"/>
      <line x1="300" y1="90" x2="450" y2="240" stroke="#7a5a3a" stroke-width="3"/>
    </g>
  `);
}

function southScene(s: GameState) {
  const door = s.flags.doorOpen
    ? `<rect x="330" y="150" width="140" height="250" fill="#1a1a22"/>
       <path d="M340 400 L 360 330 L 440 330 L 460 400 Z" fill="#2a2a33"/>
       <path d="M360 330 L 375 260 L 425 260 L 440 330 Z" fill="#33333d"/>`
    : `<rect x="330" y="150" width="140" height="250" fill="#5a2f1c" stroke="#1e0f0b" stroke-width="4"/>
       <rect x="350" y="170" width="100" height="90" fill="none" stroke="#3b1f10" stroke-width="3"/>
       <rect x="350" y="280" width="100" height="100" fill="none" stroke="#3b1f10" stroke-width="3"/>
       <circle cx="450" cy="280" r="7" fill="#c99a48"/>
       <rect x="380" y="196" width="40" height="40" rx="6" fill="#b8893a"/>
       <text x="400" y="225" font-size="22" text-anchor="middle" fill="#1e0f0b">♪</text>`;
  return wall("남쪽 · 문", `
    <rect x="320" y="140" width="160" height="10" fill="#6b4a14"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="poster">
      <rect x="100" y="100" width="150" height="200" fill="#efe3c6" stroke="#6b4a14" stroke-width="5"/>
      <text x="175" y="135" font-size="15" text-anchor="middle" fill="#4a1f24" font-weight="bold">H의 연주회</text>
      ${PROGRAM.map((p, i) => `<text x="120" y="${175 + i * 36}" font-size="20" fill="#4a1f24">${p.sym}</text><rect x="145" y="${163 + i * 36}" width="85" height="6" fill="#4a1f24" opacity="0.3"/>`).join("")}
    </g>
    <g data-hotspot="stand">
      <line x1="620" y1="250" x2="620" y2="396" stroke="#222" stroke-width="5"/>
      <line x1="620" y1="396" x2="590" y2="400" stroke="#222" stroke-width="4"/><line x1="620" y1="396" x2="650" y2="400" stroke="#222" stroke-width="4"/>
      <polygon points="570,250 670,250 660,190 580,190" fill="#2a2a2a"/>
      <rect x="588" y="196" width="64" height="48" fill="#efe3c6" transform="rotate(-3 620 220)"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const musicroom: Room = {
  id: "musicroom",
  title: "달빛 음악실",
  intro: "붉은 벽지의 음악실에 갇혔다. 어딘가에서 오르골 소리가 들릴 것만 같다. ◀ ▶ 로 둘러보자.",
  story: toMusicRoom,
  startScene: "south",
  view3d: () => import("./musicroom3d").then((m) => m.createMusicRoom3D()),
  winMessage: "음표 열쇠를 돌리자 문이 열리고, 위로 이어지는 나무 계단에서 째깍째깍 소리가 들려온다. 음악실을 빠져나왔다!",

  items: {
    crank: { name: "돌리는 손잡이", icon: "🗝️", description: "작은 금색 손잡이. 무언가를 돌려서 감을 때 쓸 것 같다." },
    noteKey: { name: "음표 열쇠", icon: "🎵", description: "머리가 음표 모양인 은빛 열쇠." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 남쪽 */
    poster(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>H의 연주회 프로그램</h3>
        <div class="letter">
          ${PROGRAM.map((p, i) => `<p><b>${i + 1}부</b> &nbsp;<span style="font-size:1.4em">${p.sym}</span> &nbsp;${p.title}</p>`).join("")}
          <p style="text-align:right">— 오늘 밤, 단 한 명의 관객을 위하여</p>
        </div>`);
      ctx.say("연주회 순서가 적힌 포스터다. 곡마다 음표 기호가 붙어 있다.");
    },
    stand(ctx) {
      ctx.play("paper");
      ctx.openModal(`<h3>악보 받침대 위의 쪽지</h3>
        <div class="letter"><p>피아노는 그 노래를 잊어버렸다.<br/>오르골은 아직 기억하고 있지.</p><p style="text-align:right">— H</p></div>`);
      ctx.say("악보 받침대에 쪽지가 꽂혀 있다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "noteKey") {
        ctx.consume("noteKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("noteKey")) return ctx.say("가방에서 음표 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("문에 음표(♪) 모양 열쇠 구멍이 있다.");
    },

    /* 서쪽 */
    metronome(ctx) {
      ctx.play("beep");
      ctx.say("똑, 딱, 똑, 딱… 메트로놈이 일정한 박자를 새긴다.");
    },
    violin(ctx) {
      ctx.say("벽에 걸린 바이올린. 줄이 하나 끊어져 있다.");
    },
    cello(ctx) {
      if (ctx.flag("caseOpen")) {
        if (ctx.flag("crankTaken")) return ctx.say("케이스 안은 비어 있다. 첼로는 어디 간 걸까?");
        ctx.set("crankTaken");
        ctx.give("crank");
        return ctx.say("🗝️ 케이스 안에서 돌리는 손잡이를 찾았다!");
      }
      const slots = [0, 0, 0];
      const label = () => slots.map((i) => CASE_SYMBOLS[i]).join("");
      ctx.openModal(
        `<h3>첼로 케이스</h3>
         <p>자물쇠에 음표 기호 세 칸이 있다. 칸을 누르면 기호가 바뀐다.</p>
         <div class="sym-lock">${slots.map((_, i) => `<button type="button" data-slot="${i}">${CASE_SYMBOLS[0]}</button>`).join("")}</div>
         <button type="button" class="primary" id="case-ok">열어보기</button>`,
        (root) => {
          root.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((b) =>
            b.addEventListener("click", () => {
              const i = Number(b.dataset.slot);
              slots[i] = (slots[i] + 1) % CASE_SYMBOLS.length;
              b.textContent = CASE_SYMBOLS[slots[i]];
              ctx.play("press");
            })
          );
          root.querySelector("#case-ok")!.addEventListener("click", () => {
            if (label() === CASE_CODE) {
              ctx.set("caseOpen");
              ctx.play("unlock");
              ctx.effect("flash");
              ctx.closeModal();
              ctx.say("찰칵! 첼로 케이스가 열렸다.");
              ctx.update();
              return;
            }
            ctx.play("wrong");
            ctx.effect("shake", "modal");
            ctx.say("자물쇠가 꿈쩍도 하지 않는다.");
          });
        }
      );
      ctx.say("음표 기호 자물쇠로 잠긴 첼로 케이스다.");
    },

    /* 북쪽 */
    window(ctx) {
      ctx.say("둥근 창 밖으로 커다란 보름달이 떠 있다.");
    },
    bench(ctx) {
      ctx.say("피아노 의자. 앉으면 삐걱 소리가 난다.");
    },
    candelabra(ctx) {
      ctx.say("세 갈래 촛대에 촛불이 흔들린다.");
    },
    piano(ctx) {
      if (ctx.flag("pianoOpen")) {
        if (ctx.flag("keyTaken")) return ctx.say("피아노 뚜껑 안은 비어 있다.");
        ctx.set("keyTaken");
        ctx.give("noteKey");
        return ctx.say("🎵 피아노 뚜껑 안에서 음표 열쇠를 찾았다!");
      }
      const played: string[] = [];
      const name = (id: string) => KEYS.find((k) => k.id === id)!.name;
      ctx.openModal(
        `<h3>피아노</h3>
         <div class="keypad-display" id="piano-display">♪</div>
         <div class="piano">${KEYS.map((k) => `<button type="button" data-note="${k.id}"><span>${k.name}</span></button>`).join("")}</div>
         <p class="small-note">건반을 눌러 연주해보자.</p>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#piano-display")!;
          root.querySelectorAll<HTMLButtonElement>("[data-note]").forEach((b) =>
            b.addEventListener("click", () => {
              const n = b.dataset.note!;
              playNote(n);
              played.push(n);
              if (played.length > MELODY.length) played.shift();
              display.textContent = played.map(name).join(" ");
              if (played.join() === MELODY.join()) {
                ctx.set("pianoOpen");
                setTimeout(() => {
                  ctx.play("unlock");
                  ctx.effect("flash");
                  ctx.closeModal();
                  ctx.say("마지막 음이 울리자 피아노 윗뚜껑이 스르륵 열렸다!");
                  ctx.update();
                }, 600);
              }
            })
          );
        }
      );
      ctx.say("낡은 피아노. 건반 위에 음 이름이 적힌 스티커가 붙어 있다.");
    },

    /* 동쪽 */
    gramophone(ctx) {
      ctx.say("옛날 레코드 기계. 바늘이 부러져 소리를 낼 수 없다.");
    },
    frame(ctx) {
      ctx.say("첼로를 켜는 사람의 그림. 'H, 첫 연주회에서' 라고 적혀 있다.");
    },
    musicBox(ctx) {
      if (!ctx.flag("boxWound")) {
        if (ctx.selected() === "crank") {
          ctx.consume("crank");
          ctx.set("boxWound");
        } else {
          ctx.play("locked");
          if (ctx.has("crank")) return ctx.say("가방에서 돌리는 손잡이를 선택하고 오르골을 눌러보자.");
          return ctx.say("예쁜 오르골. 옆구리에 손잡이를 끼우는 구멍이 비어 있다.");
        }
      }
      playMelody();
      ctx.openModal(`<h3>오르골</h3>
        ${svg(pinGrid(10, 10, 360, 200, "#f1e6d2"), "0 0 380 240")}
        <p>뚜껑이 열리며 맑은 노래가 흘러나온다. 돌아가는 원통에 핀 다섯 개가 박혀 있다.</p>
        <button type="button" id="box-again">🎶 다시 듣기</button>`,
        (root) => root.querySelector("#box-again")!.addEventListener("click", playMelody));
      ctx.update();
      ctx.say("오르골이 노래한다. 원통의 핀이 어떤 음을 치는지 잘 봐두자.");
    },
  },

  hint(s) {
    const f = s.flags;
    if (!f.caseOpen)
      return [
        "서쪽 첼로 케이스 자물쇠엔 음표 기호가 들어가. 이 방 어딘가에 음표 기호가 줄지어 적힌 곳이 있어.",
        "남쪽 벽 'H의 연주회' 포스터에 1부·2부·3부 곡마다 음표 기호가 붙어 있어. 그 순서대로 케이스 칸을 맞춰.",
        "첼로 케이스 세 칸을 ♫ · ♩ · ♬ 로 맞추고 '열어보기'.",
      ];
    if (!f.crankTaken)
      return ["열린 첼로 케이스 안을 확인해봐.", "케이스 안에 작은 금색 손잡이가 있어.", "서쪽의 열린 첼로 케이스를 눌러 돌리는 손잡이를 챙겨."];
    if (!f.boxWound)
      return [
        "돌려서 감아야 하는 물건이 이 방에 있어.",
        "동쪽 오르골 옆구리에 손잡이 끼우는 구멍이 비어 있어.",
        "돌리는 손잡이를 선택하고 동쪽 오르골을 눌러.",
      ];
    if (!f.pianoOpen)
      return [
        "악보 받침대 쪽지에 '피아노는 그 노래를 잊었고, 오르골은 기억한다'고 했지.",
        "오르골 원통의 핀 다섯 개를 1번부터 읽어. 핀의 높이가 왼쪽에 적힌 음 이름이야. 그 음들을 북쪽 피아노로 똑같이 쳐.",
        "북쪽 피아노에서 솔 · 미 · 미 · 파 · 레 를 차례로 쳐.",
      ];
    if (!f.keyTaken)
      return ["피아노에서 뭔가 열렸지?", "피아노 윗뚜껑 안에 열쇠가 있어.", "북쪽 피아노를 눌러 음표 열쇠를 챙겨."];
    return [
      "음표 모양 열쇠 구멍을 어디서 봤더라?",
      "남쪽 문에 ♪ 모양 열쇠 구멍이 있어.",
      "음표 열쇠를 선택하고 남쪽 문을 눌러!",
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 40,
    tagline: "달빛 아래, 잊힌 노래를 되살려라",
  },
};
