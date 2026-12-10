import type { GameState, Room } from "../engine/types";
import { toObservatory } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

/** 등불 4개: 누르면 자기와 양옆이 함께 바뀐다. 모두 켜면 성공 */
export const LANTERN_START = ["1", "0", "0", "1"];

/** 별자리 (좌표는 각자 왼쪽 위 기준) */
interface Constellation { name: string; pts: number[][]; edges: number[][] }
const CONST: Record<string, Constellation> = {
  triangle: { name: "삼각 별자리", pts: [[0, 50], [30, 0], [55, 45]], edges: [[0, 1], [1, 2], [2, 0]] },
  dipper: {
    name: "국자 별자리",
    pts: [[0, 0], [20, 5], [38, 15], [55, 28], [60, 55], [85, 60], [88, 32]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
  cross: { name: "십자 별자리", pts: [[25, 30], [25, 0], [25, 70], [0, 25], [50, 25]], edges: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  w: { name: "W 별자리", pts: [[0, 0], [18, 30], [36, 8], [54, 32], [72, 4]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
};
/** 망원경으로 보이는 순서 (왼쪽→오른쪽). 별 개수를 이으면 상자 비밀번호 */
const SKY = [
  { id: "triangle", x: 30, y: 120 },
  { id: "dipper", x: 92, y: 66 },
  { id: "cross", x: 215, y: 162 },
];
const CHEST_CODE = SKY.map((s) => CONST[s.id].pts.length).join(""); // "375"

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

/** 매번 같은 배치가 나오는 의사 난수 */
function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function starfield(x: number, y: number, w: number, h: number, n: number, seed: number) {
  const r = rand(seed);
  return Array.from({ length: n }, () =>
    `<circle cx="${(x + r() * w).toFixed(1)}" cy="${(y + r() * h).toFixed(1)}" r="${(0.6 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`
  ).join("");
}

function starShape(cx: number, cy: number, R: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return pts;
}

function drawConst(id: string, x: number, y: number, s = 1, color = "#fff6c8") {
  const c = CONST[id];
  const p = c.pts.map(([px, py]) => [x + px * s, y + py * s]);
  const lines = c.edges
    .map(([a, b]) => `<line x1="${p[a][0]}" y1="${p[a][1]}" x2="${p[b][0]}" y2="${p[b][1]}" stroke="${color}" stroke-width="1" opacity="0.35"/>`)
    .join("");
  const stars = p.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="${3.2 * Math.sqrt(s)}" fill="${color}"/>`).join("");
  return lines + stars;
}

function wall(label: string, inner: string) {
  const ribs = [80, 240, 400, 560, 720]
    .map((x) => `<path d="M${x} 400 Q ${x + (400 - x) * 0.15} 150 400 -40" stroke="#38406a" stroke-width="10" fill="none"/>`)
    .join("");
  const boards = Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${410 + i * 16}" x2="800" y2="${410 + i * 16}" stroke="#2a1f18" stroke-width="2"/>`).join("");
  return svg(`
    <rect width="800" height="400" fill="#232a45"/>
    ${ribs}
    <rect y="400" width="800" height="100" fill="#3b2c22"/>${boards}
    <rect y="394" width="800" height="10" fill="#1a1426"/>
    ${inner}
    <text x="16" y="28" fill="#d9dcf2" opacity="0.6" font-size="16">${label}</text>`);
}

const lanterns = (s: GameState) => (s.inputs.lanterns ??= [...LANTERN_START]);

/* ───────────────────────── 장면 ───────────────────────── */

function northScene(s: GameState) {
  return wall("북쪽 · 망원경", `
    <rect x="330" y="0" width="140" height="250" fill="#0b1026"/>
    ${starfield(330, 0, 140, 250, 40, 7)}
    <rect x="322" y="0" width="8" height="250" fill="#4a5280"/>
    <rect x="470" y="0" width="8" height="250" fill="#4a5280"/>
    <g data-hotspot="telescope">
      <line x1="400" y1="300" x2="340" y2="396" stroke="#8a7350" stroke-width="7"/>
      <line x1="400" y1="300" x2="460" y2="396" stroke="#8a7350" stroke-width="7"/>
      <line x1="400" y1="300" x2="400" y2="396" stroke="#8a7350" stroke-width="7"/>
      <g transform="translate(400 300) rotate(-62)">
        <rect x="-50" y="-18" width="220" height="36" rx="6" fill="#b8893a" stroke="#6b4a14" stroke-width="3"/>
        <rect x="150" y="-22" width="26" height="44" rx="4" fill="#c99a48" stroke="#6b4a14" stroke-width="3"/>
        <rect x="-70" y="-9" width="22" height="18" fill="${s.flags.lensOn ? "#c99a48" : "#2a2a35"}" stroke="#6b4a14" stroke-width="2"/>
        ${s.flags.lensOn ? `<circle cx="-72" cy="0" r="7" fill="#9fd6ff" opacity="0.9"/>` : ""}
      </g>
      <circle cx="400" cy="300" r="12" fill="#6b4a14"/>
    </g>
    <g data-hotspot="globeLamp">
      <rect x="610" y="330" width="80" height="66" fill="#4a3528"/>
      <circle cx="650" cy="310" r="22" fill="#e8d7a8" opacity="0.85"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const lit = lanterns(s);
  const on = !!s.flags.lightsOn;
  const lamps = lit.map((v, i) => {
    const x = 190 + i * 140;
    const isOn = v === "1";
    return `<g data-hotspot="lantern" data-i="${i}">
      <line x1="${x}" y1="0" x2="${x}" y2="58" stroke="#8a8fae" stroke-width="2"/>
      ${isOn ? `<circle cx="${x}" cy="92" r="46" fill="#ffd76a" opacity="0.18"/>` : ""}
      <rect x="${x - 20}" y="58" width="40" height="10" rx="3" fill="#6b4a14"/>
      <rect x="${x - 17}" y="68" width="34" height="48" rx="6" fill="${isOn ? "#ffd76a" : "#3a3f55"}" stroke="#6b4a14" stroke-width="3"/>
      <rect x="${x - 20}" y="114" width="40" height="8" rx="3" fill="#6b4a14"/>
    </g>`;
  }).join("");

  const planets = [
    { rx: 60, ry: 12, a: 0.6, r: 5, c: "#c0a080" },
    { rx: 92, ry: 18, a: 2.4, r: 7, c: "#d9a85a" },
    { rx: 124, ry: 24, a: 4.0, r: 8, c: "#4f8ad1" },
    { rx: 156, ry: 30, a: 5.3, r: 6, c: "#c0533a" },
  ];
  const orbits = planets.map((p) => `<ellipse cx="400" cy="260" rx="${p.rx}" ry="${p.ry}" fill="none" stroke="#b8893a" stroke-width="1.5" opacity="0.7"/>`).join("");
  const dots = planets.map((p) => `<circle cx="${(400 + p.rx * Math.cos(p.a)).toFixed(1)}" cy="${(260 + p.ry * Math.sin(p.a)).toFixed(1)}" r="${p.r}" fill="${p.c}"/>`).join("");
  const drawer = on
    ? `<rect x="372" y="340" width="56" height="26" fill="#1a1426"/>
       ${s.flags.lensTaken ? "" : `<circle cx="400" cy="353" r="9" fill="#9fd6ff" stroke="#fff" stroke-width="2"/>`}`
    : `<rect x="372" y="340" width="56" height="26" fill="#5a4030" stroke="#2a1f18" stroke-width="2"/>`;

  return wall("서쪽 · 등불과 태양계 모형", `
    ${lamps}
    <g data-hotspot="orrery">
      ${on ? `<circle cx="400" cy="260" r="60" fill="#ffd76a" opacity="0.15"/>` : ""}
      ${orbits}
      <circle cx="400" cy="260" r="18" fill="${on ? "#ffd23f" : "#8a7a40"}"/>
      ${dots}
      <rect x="396" y="278" width="8" height="50" fill="#6b4a14"/>
      <rect x="360" y="326" width="80" height="70" fill="#4a3528" stroke="#2a1f18" stroke-width="2"/>
      ${drawer}
    </g>
  `);
}

function eastScene(s: GameState) {
  const chest = s.flags.chestOpen
    ? `<rect x="590" y="340" width="140" height="58" fill="#5a3e2b" stroke="#2a1f18" stroke-width="3"/>
       <rect x="600" y="346" width="120" height="40" fill="#1a1426"/>
       ${s.flags.keyTaken ? "" : `<polygon points="${starShape(660, 366, 14, 6)}" fill="#ffd23f" stroke="#b8893a" stroke-width="2"/>`}
       <polygon points="590,340 730,340 720,290 600,290" fill="#6b4a33" stroke="#2a1f18" stroke-width="3"/>`
    : `<rect x="590" y="330" width="140" height="68" fill="#5a3e2b" stroke="#2a1f18" stroke-width="3"/>
       <path d="M590 330 Q 660 300 730 330" fill="#6b4a33" stroke="#2a1f18" stroke-width="3"/>
       <rect x="605" y="322" width="8" height="76" fill="#b8893a"/>
       <rect x="707" y="322" width="8" height="76" fill="#b8893a"/>
       <rect x="642" y="345" width="36" height="24" rx="3" fill="#1f2a22"/>
       <text x="660" y="362" fill="#7cf29a" font-size="11" text-anchor="middle">---</text>`;
  const drawer = s.flags.drawerOpen
    ? `<rect x="300" y="302" width="130" height="38" fill="#1a1426"/>
       <rect x="294" y="332" width="142" height="14" fill="#6b4a33"/>
       ${s.flags.tubeTaken ? "" : `<rect x="335" y="318" width="60" height="12" rx="4" fill="#c99a48" stroke="#6b4a14"/>`}`
    : `<rect x="300" y="304" width="130" height="34" fill="#6b4a33" stroke="#2a1f18" stroke-width="2"/>
       <circle cx="365" cy="321" r="5" fill="#c99a48"/>`;
  return wall("동쪽 · 책상과 상자", `
    <rect x="140" y="280" width="420" height="22" fill="#6b4a33"/>
    <rect x="152" y="302" width="16" height="96" fill="#4a3528"/>
    <rect x="532" y="302" width="16" height="96" fill="#4a3528"/>
    <g data-hotspot="drawer">${drawer}</g>
    <g data-hotspot="chart" transform="rotate(-5 240 262)">
      <rect x="185" y="240" width="110" height="42" fill="#e9e1c8" stroke="#b8a68a"/>
      <circle cx="205" cy="255" r="2" fill="#333"/><circle cx="215" cy="250" r="2" fill="#333"/>
      <circle cx="240" cy="265" r="2" fill="#333"/><circle cx="262" cy="252" r="2" fill="#333"/>
      <circle cx="278" cy="268" r="2" fill="#333"/>
    </g>
    <g data-hotspot="candle">
      <rect x="470" y="250" width="14" height="30" fill="#efe6d2"/>
      <ellipse cx="477" cy="244" rx="4" ry="8" fill="#ffb347"/>
      <circle cx="477" cy="250" r="26" fill="#ffd76a" opacity="0.12"/>
    </g>
    <g data-hotspot="chest">${chest}</g>
  `);
}

function southScene(s: GameState) {
  const door = s.flags.doorOpen
    ? `<path d="M330 400 L330 210 A70 70 0 0 1 470 210 L470 400 Z" fill="#0b1026"/>
       ${starfield(335, 145, 130, 180, 25, 3)}
       <rect x="330" y="340" width="140" height="60" fill="#2f5a3a"/>`
    : `<path d="M330 400 L330 210 A70 70 0 0 1 470 210 L470 400 Z" fill="#5a3e2b" stroke="#2a1f18" stroke-width="4"/>
       <line x1="400" y1="140" x2="400" y2="400" stroke="#2a1f18" stroke-width="3"/>
       <circle cx="400" cy="285" r="24" fill="#b8893a"/>
       <polygon points="${starShape(400, 285, 14, 6)}" fill="#1a1426"/>`;
  return wall("남쪽 · 별 문", `
    <path d="M318 400 L318 210 A82 82 0 0 1 482 210 L482 400" fill="none" stroke="#4a5280" stroke-width="12"/>
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="poster">
      <rect x="110" y="120" width="140" height="180" fill="#e9e1c8" stroke="#8a7350" stroke-width="4"/>
      ${[0, 1, 2, 3].map((i) => `<circle cx="${140 + (i % 2) * 80}" cy="${170 + Math.floor(i / 2) * 80}" r="22" fill="#2b2f4a"/>
        <circle cx="${140 + (i % 2) * 80 + (i - 1.5) * 8}" cy="${170 + Math.floor(i / 2) * 80}" r="22" fill="#e9e1c8"/>`).join("")}
    </g>
    <g data-hotspot="stool">
      <ellipse cx="620" cy="340" rx="40" ry="10" fill="#6b4a33"/>
      <line x1="590" y1="340" x2="585" y2="396" stroke="#4a3528" stroke-width="6"/>
      <line x1="650" y1="340" x2="655" y2="396" stroke="#4a3528" stroke-width="6"/>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const observatory: Room = {
  id: "observatory",
  title: "별의 천문대",
  intro: "천문대에 갇혔다! ◀ ▶ 로 둘러보며 별들이 알려주는 길을 찾아보자.",
  story: toObservatory,
  startScene: "south",
  view3d: () => import("./observatory3d").then((m) => m.createObservatory3D()),
  winMessage: "별 열쇠가 딸깍 돌아가고, 문 너머로 저택의 정원과 밤하늘이 펼쳐진다. 천문대를 빠져나왔다!",

  items: {
    lens: { name: "렌즈", icon: "🔘", description: "맑은 유리 렌즈. 이것만으론 쓸 데가 없다. 무언가와 합쳐볼까?" },
    tube: { name: "황동 경통", icon: "🔩", description: "짧은 황동 통. 한쪽에 렌즈를 끼울 홈이 있다." },
    eyepiece: { name: "접안렌즈", icon: "🔭", description: "렌즈를 끼운 경통. 망원경에 달 수 있을 것 같다." },
    starKey: { name: "별 열쇠", icon: "⭐", description: "별 모양으로 생긴 금빛 열쇠." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 서쪽: 등불 스위치 퍼즐 */
    lantern(ctx) {
      if (ctx.flag("lightsOn")) return ctx.say("등불이 모두 환하게 켜져 있다.");
      const i = Number(ctx.el.getAttribute("data-i"));
      const lit = lanterns(ctx.state);
      for (const j of [i - 1, i, i + 1]) if (lit[j] !== undefined) lit[j] = lit[j] === "1" ? "0" : "1";
      if (lit.every((v) => v === "1")) {
        ctx.set("lightsOn");
        ctx.play("unlock");
        ctx.effect("flash");
        return ctx.say("등불 네 개가 모두 켜지자 태양계 모형이 윙 돌기 시작했다! 받침대 서랍이 열렸다.");
      }
      ctx.play("press");
      ctx.say("딸깍. 누른 등불과 그 양옆 등불이 함께 바뀌었다.");
    },
    orrery(ctx) {
      if (!ctx.flag("lightsOn")) return ctx.say("태양계 모형. 받침대 서랍이 닫혀 있고, 위쪽 등불과 전선으로 이어져 있다.");
      if (ctx.flag("lensTaken")) return ctx.say("태양계 모형이 천천히 돌고 있다.");
      ctx.set("lensTaken");
      ctx.give("lens");
      ctx.say("🔘 받침대 서랍에서 렌즈를 찾았다!");
    },

    /* 동쪽: 책상 */
    drawer(ctx) {
      if (!ctx.flag("drawerOpen")) {
        ctx.set("drawerOpen");
        ctx.play("unlock");
        return ctx.say("서랍이 스르륵 열렸다. 안에 무언가 있다.");
      }
      if (ctx.flag("tubeTaken")) return ctx.say("서랍은 비어 있다.");
      ctx.set("tubeTaken");
      ctx.give("tube");
      ctx.say("🔩 황동 경통을 얻었다!");
    },
    chart(ctx) {
      const cells = ["triangle", "dipper", "w", "cross"]
        .map((id, i) => {
          const x = 20 + (i % 2) * 170;
          const y = 30 + Math.floor(i / 2) * 120;
          const c = CONST[id];
          return `${drawConst(id, x + 10, y, 0.9, "#2b2f4a")}
            <text x="${x + 50}" y="${y + 92}" font-size="13" text-anchor="middle" fill="#3b2a1a">${c.name} · 별 ${c.pts.length}개</text>`;
        })
        .join("");
      ctx.play("paper");
      ctx.openModal(`<h3>별자리 수첩</h3>
        <div class="letter">${svg(cells, "0 0 340 260")}
        <p>"하늘의 순서대로 별을 세어라." — H</p></div>`);
      ctx.say("별자리가 그려진 수첩이다. 별의 개수가 적혀 있다.");
    },
    candle(ctx) {
      ctx.say("촛불이 조용히 흔들린다.");
    },
    chest(ctx) {
      if (ctx.flag("chestOpen")) {
        if (ctx.flag("keyTaken")) return ctx.say("상자는 비어 있다.");
        ctx.set("keyTaken");
        ctx.give("starKey");
        return ctx.say("⭐ 상자 안에서 별 열쇠를 얻었다!");
      }
      let code = "";
      ctx.openModal(
        `<h3>별 상자</h3>
         <p>뚜껑에 새겨진 글: <i>"망원경이 보여주는 하늘"</i></p>
         <div class="keypad-display" id="chest-display">___</div>
         <div class="keypad">
           ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-key="${n}">${n}</button>`).join("")}
           <button type="button" data-key="C">C</button>
           <button type="button" data-key="0">0</button>
           <button type="button" data-key="OK">OK</button>
         </div>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#chest-display")!;
          root.querySelector(".keypad")!.addEventListener("click", (e) => {
            const key = (e.target as HTMLElement).dataset.key;
            if (!key) return;
            ctx.play("beep");
            if (key === "C") code = "";
            else if (key === "OK") {
              if (code === CHEST_CODE) {
                ctx.set("chestOpen");
                ctx.play("unlock");
                ctx.effect("flash");
                ctx.closeModal();
                ctx.say("철컥! 상자 뚜껑이 열렸다.");
                ctx.update();
                return;
              }
              code = "";
              display.textContent = "ERR";
              ctx.play("wrong");
              ctx.effect("shake", "modal");
              ctx.say("삐빅! 숫자가 틀렸다.");
              return;
            } else if (code.length < 3) code += key;
            display.textContent = code.padEnd(3, "_");
          });
        }
      );
      ctx.say("3자리 숫자 자물쇠가 달린 상자다.");
    },

    /* 북쪽: 망원경 */
    telescope(ctx) {
      if (!ctx.flag("lensOn")) {
        if (ctx.selected() === "eyepiece") {
          ctx.consume("eyepiece");
          ctx.set("lensOn");
          ctx.play("unlock");
          ctx.effect("flash");
          return ctx.say("접안렌즈를 망원경에 끼웠다! 이제 들여다볼 수 있다.");
        }
        ctx.play("locked");
        if (ctx.has("eyepiece")) return ctx.say("인벤토리에서 접안렌즈를 선택하고 망원경을 눌러보자.");
        if (ctx.has("lens") || ctx.has("tube")) return ctx.say("눈을 대는 부분이 비어 있다. 렌즈만으로는 고정이 안 될 것 같다.");
        return ctx.say("커다란 망원경. 눈을 대는 부분(접안렌즈)이 빠져 있다.");
      }
      const sky = SKY.map((s) => drawConst(s.id, s.x, s.y)).join("");
      ctx.openModal(`<h3>망원경 속 하늘</h3>
        ${svg(`<defs><clipPath id="scope"><circle cx="150" cy="150" r="140"/></clipPath></defs>
          <circle cx="150" cy="150" r="146" fill="#000"/>
          <g clip-path="url(#scope)">
            <rect width="300" height="300" fill="#0b1026"/>
            ${starfield(0, 0, 300, 300, 70, 11)}
            ${sky}
          </g>`, "0 0 300 300")}
        <p>밤하늘에 별자리 세 개가 나란히 떠 있다.</p>`);
      ctx.say("망원경 너머로 왼쪽부터 별자리 세 개가 보인다.");
    },
    globeLamp(ctx) {
      ctx.say("달 모양 램프. 은은하게 빛난다.");
    },

    /* 남쪽: 문 */
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      if (ctx.selected() === "starKey") {
        ctx.consume("starKey");
        ctx.set("doorOpen");
        ctx.play("door");
        return ctx.win();
      }
      ctx.play("locked");
      if (ctx.has("starKey")) return ctx.say("인벤토리에서 별 열쇠를 선택한 뒤 문을 눌러보자.");
      ctx.say("문 한가운데 별 모양 열쇠 구멍이 있다.");
    },
    poster(ctx) {
      ctx.say("달의 모양 변화를 그린 그림. 아름답지만 단서는 아닌 것 같다.");
    },
    stool(ctx) {
      ctx.say("관측할 때 쓰는 작은 의자다.");
    },
  },

  combine: {
    "lens+tube"(ctx) {
      ctx.consume("lens");
      ctx.consume("tube");
      ctx.give("eyepiece");
      ctx.say("🔭 렌즈를 경통에 끼웠다! 접안렌즈가 완성됐다.");
    },
  },

  hint(s) {
    const f = s.flags;
    const has = (id: string) => s.inventory.includes(id);
    if (!f.lightsOn)
      return [
        "서쪽 등불 네 개가 태양계 모형과 이어져 있어. 등불을 모두 밝혀야 할 것 같지?",
        "등불 하나를 누르면 그 등불과 양옆 등불이 함께 바뀌어. 처음엔 양 끝 두 개만 켜져 있으니, 가운데 두 개만 바꿀 방법을 찾아봐.",
        "서쪽 등불 네 개를 하나씩 한 번씩 모두 눌러 (순서는 상관없어). 그러면 네 개가 다 켜져.",
      ];
    if (!f.lensTaken)
      return [
        "등불이 켜지자 무언가 움직였지?",
        "태양계 모형 받침대의 서랍이 열렸어.",
        "서쪽 태양계 모형을 눌러 렌즈를 챙겨.",
      ];
    if (!f.tubeTaken)
      return [
        "렌즈만으론 쓸 데가 없어. 짝이 될 부품을 찾아봐.",
        "동쪽 책상 서랍은 잠겨 있지 않아.",
        "동쪽 책상 서랍을 눌러 열고, 한 번 더 눌러 황동 경통을 챙겨.",
      ];
    if (!f.lensOn && !has("eyepiece"))
      return [
        "가진 물건 두 개가 서로 딱 맞을 것 같지 않아?",
        "황동 경통에 렌즈를 끼울 홈이 있어. 아이템 하나를 든 채 다른 아이템을 누르면 합쳐져.",
        "인벤토리에서 렌즈를 선택하고 황동 경통을 눌러 접안렌즈를 만들어.",
      ];
    if (!f.lensOn)
      return [
        "접안렌즈가 빠진 물건이 이 방에 있어.",
        "북쪽의 커다란 망원경에 눈 대는 부분이 비어 있어.",
        "접안렌즈를 선택하고 북쪽 망원경을 눌러.",
      ];
    if (!f.chestOpen)
      return [
        "상자에는 '망원경이 보여주는 하늘'이라고 적혀 있어. 망원경을 들여다봐.",
        "망원경 속 별자리 세 개를 왼쪽부터 보고, 각 별자리의 별 개수를 세어 이어 붙여. 동쪽 책상 위 별자리 수첩에 별 개수가 적혀 있어.",
        "삼각(3) · 국자(7) · 십자(5). 동쪽 상자에 375를 누르고 OK.",
      ];
    if (!f.keyTaken)
      return ["열린 상자 안을 확인해봐.", "상자 안에 별 모양 물건이 있어.", "동쪽의 열린 상자를 눌러 별 열쇠를 챙겨."];
    return [
      "별 모양 열쇠 구멍을 어디서 봤더라?",
      "남쪽 문 한가운데 별 모양 열쇠 구멍이 있어.",
      "별 열쇠를 선택하고 남쪽 문을 눌러!",
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 12,
    lockRatio: 20,
    tagline: "망원경 너머 별들이 길을 알려준다",
  },
};
