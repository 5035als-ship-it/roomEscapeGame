import type { GameState, Room } from "../engine/types";
import { toGreenhouse } from "./story";

/* ───────────────────────── 퍼즐 정답 ───────────────────────── */

export type Dir = "up" | "down" | "left" | "right";
/** 선반 위 새싹들이 고개 숙인 방향 (왼쪽 화분부터) = 서랍 방향 자물쇠 */
export const SPROUTS: Dir[] = ["left", "up", "right", "up"];
const ARROW: Record<Dir, string> = { up: "↑", down: "↓", left: "←", right: "→" };

/** 꽃잎 색 (바깥 → 안쪽) = 문의 세 겹 원 장치 */
export const PETALS = ["blue", "white", "yellow"];
export const RING_COLORS = ["red", "yellow", "blue", "white"];
export const HEX: Record<string, string> = {
  red: "#c0392b",
  yellow: "#e3b23c",
  blue: "#2f6fb5",
  white: "#f4f4f0",
};

/* ───────────────────────── SVG 도우미 ───────────────────────── */

const svg = (inner: string, viewBox = "0 0 800 500") =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

function wall(label: string, inner: string) {
  const vbars = Array.from({ length: 9 }, (_, i) =>
    `<rect x="${i * 100 - 4}" y="0" width="8" height="400" fill="#e9efe9" stroke="#9aa59c"/>`
  ).join("");
  const tiles = Array.from({ length: 9 }, (_, i) =>
    `<line x1="${i * 100}" y1="400" x2="${i * 100 - 40}" y2="500" stroke="#7d7364" stroke-width="2"/>`
  ).join("");
  return svg(`
    <defs>
      <linearGradient id="gh-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#bfe3f0"/><stop offset="1" stop-color="#e4f2df"/>
      </linearGradient>
    </defs>
    <rect width="800" height="400" fill="url(#gh-sky)"/>
    <ellipse cx="150" cy="390" rx="220" ry="70" fill="#9cc59a" opacity="0.6"/>
    <ellipse cx="620" cy="395" rx="260" ry="60" fill="#8cbb8a" opacity="0.6"/>
    ${vbars}
    <rect x="0" y="196" width="800" height="8" fill="#e9efe9" stroke="#9aa59c"/>
    <rect y="400" width="800" height="100" fill="#a49884"/>
    ${tiles}
    <line x1="0" y1="450" x2="800" y2="450" stroke="#7d7364" stroke-width="2"/>
    <rect y="394" width="800" height="10" fill="#6d6455"/>
    ${inner}
    <text x="16" y="28" fill="#2f4f3f" opacity="0.7" font-size="16">${label}</text>`);
}

function sprout(cx: number, dir: Dir) {
  const y0 = 262;
  const tip = { up: [cx, y0 - 60], left: [cx - 36, y0 - 48], right: [cx + 36, y0 - 48], down: [cx + 30, y0 - 10] }[dir];
  const ctrl = dir === "up" ? [cx, y0 - 30] : [cx, y0 - 45];
  const angle = { up: -90, left: 180, right: 0, down: 60 }[dir];
  return `<path d="M${cx} ${y0} Q ${ctrl[0]} ${ctrl[1]} ${tip[0]} ${tip[1]}" stroke="#4f8a3c" stroke-width="4" fill="none"/>
    <g transform="translate(${tip[0]} ${tip[1]}) rotate(${angle})">
      <ellipse cx="8" cy="-5" rx="11" ry="5" fill="#6fb24f" transform="rotate(-25)"/>
      <ellipse cx="8" cy="5" rx="11" ry="5" fill="#5fa043" transform="rotate(25)"/>
    </g>`;
}

function pots(hotspot = "") {
  const attr = hotspot ? `data-hotspot="${hotspot}"` : "";
  const items = SPROUTS.map((d, i) => {
    const cx = 250 + i * 100;
    return `${sprout(cx, d)}
      <polygon points="${cx - 24},262 ${cx + 24},262 ${cx + 17},300 ${cx - 17},300" fill="#b5603a"/>
      <rect x="${cx - 27}" y="257" width="54" height="9" rx="2" fill="#c9714a"/>`;
  }).join("");
  return `<g ${attr}>${items}</g>`;
}

function flower(cx: number, cy: number) {
  const ring = (n: number, rx: number, ry: number, dist: number, color: string, offset = 0) =>
    Array.from({ length: n }, (_, i) =>
      `<ellipse cx="0" cy="${-dist}" rx="${rx}" ry="${ry}" fill="${HEX[color]}" stroke="#00000022"
        transform="rotate(${(360 / n) * i + offset})"/>`
    ).join("");
  return `<g transform="translate(${cx} ${cy})">
    ${ring(8, 11, 22, 26, PETALS[0])}
    ${ring(8, 8, 14, 15, PETALS[1], 22.5)}
    <circle r="10" fill="${HEX[PETALS[2]]}"/>
  </g>`;
}

function rings(colors: string[], cx: number, cy: number, radii: number[], clickable: boolean) {
  return radii
    .map((r, i) => {
      const attr = clickable ? `data-ring="${i}" style="cursor:pointer"` : "";
      return `<circle ${attr} cx="${cx}" cy="${cy}" r="${r}" fill="${HEX[colors[i]]}" stroke="#2f4f3f" stroke-width="${clickable ? 4 : 2}"/>`;
    })
    .join("");
}

const ringState = (s: GameState) => (s.inputs.rings ??= ["red", "red", "red"]);

/* ───────────────────────── 장면 ───────────────────────── */

function southScene(s: GameState) {
  const door = s.flags.doorOpen
    ? `<rect x="320" y="110" width="160" height="290" fill="#2f4f3f"/>
       <rect x="334" y="124" width="132" height="262" fill="#fffbe0"/>
       <rect x="334" y="320" width="132" height="66" fill="#8fd16f"/>
       <polygon points="334,124 290,140 290,372 334,386" fill="#cfe8e0" stroke="#2f4f3f" stroke-width="4"/>`
    : `<rect x="320" y="110" width="160" height="290" fill="#2f4f3f"/>
       <rect x="334" y="124" width="132" height="262" fill="#cfe8e0" opacity="0.75"/>
       <line x1="350" y1="140" x2="380" y2="200" stroke="#fff" stroke-width="3" opacity="0.6"/>
       <circle cx="400" cy="250" r="44" fill="#2f4f3f"/>
       ${rings(ringState(s), 400, 250, [36, 24, 12], false)}`;

  const plant = s.flags.bloomed
    ? `<path d="M630 330 Q 628 280 630 215" stroke="#4f8a3c" stroke-width="6" fill="none"/>
       <ellipse cx="612" cy="290" rx="16" ry="7" fill="#5fa043" transform="rotate(-30 612 290)"/>
       ${flower(630, 205)}`
    : `<path d="M630 330 Q 645 270 612 250" stroke="#5b7a3c" stroke-width="6" fill="none"/>
       <ellipse cx="606" cy="252" rx="11" ry="18" fill="#7a944f" transform="rotate(35 606 252)"/>
       <ellipse cx="648" cy="300" rx="14" ry="6" fill="#7a944f" transform="rotate(30 648 300)"/>`;

  return wall("남쪽 · 유리문", `
    <g data-hotspot="door">${door}</g>
    <g data-hotspot="flower">
      ${plant}
      <polygon points="586,328 674,328 660,398 600,398" fill="#b5603a"/>
      <rect x="580" y="320" width="100" height="14" rx="3" fill="#c9714a"/>
    </g>
    <g data-hotspot="bench">
      <rect x="110" y="330" width="140" height="14" fill="#8a6b48"/>
      <rect x="120" y="344" width="10" height="52" fill="#6b4f33"/>
      <rect x="230" y="344" width="10" height="52" fill="#6b4f33"/>
    </g>
  `);
}

function westScene(s: GameState) {
  const handle = s.flags.handleOn
    ? `<rect x="384" y="218" width="32" height="8" rx="3" fill="#c0392b"/>
       <rect x="396" y="206" width="8" height="32" rx="3" fill="#c0392b"/>`
    : `<rect x="397" y="214" width="6" height="14" fill="#8a9399"/>`;
  return wall("서쪽 · 수도", `
    <g data-hotspot="faucet">
      <rect x="395" y="120" width="10" height="110" fill="#8a9399"/>
      <path d="M400 238 L436 238 L436 262" stroke="#8a9399" stroke-width="10" fill="none" stroke-linejoin="round"/>
      <circle cx="400" cy="236" r="9" fill="#9aa3a9"/>
      ${handle}
    </g>
    <g data-hotspot="basin">
      <rect x="300" y="280" width="200" height="44" rx="12" fill="#b9b4aa" stroke="#8f897d" stroke-width="3"/>
      <ellipse cx="400" cy="288" rx="86" ry="8" fill="#8f897d"/>
      <rect x="378" y="324" width="44" height="72" fill="#a8a296"/>
    </g>
    <g data-hotspot="hose">
      <circle cx="150" cy="250" r="44" fill="none" stroke="#3f8a4a" stroke-width="9"/>
      <circle cx="150" cy="250" r="32" fill="none" stroke="#3f8a4a" stroke-width="9"/>
      <circle cx="150" cy="250" r="20" fill="none" stroke="#3f8a4a" stroke-width="9"/>
      <rect x="146" y="200" width="8" height="12" fill="#6d6455"/>
    </g>
    <g data-hotspot="fern">
      <rect x="620" y="340" width="70" height="56" fill="#8a7a66"/>
      ${Array.from({ length: 7 }, (_, i) => `<ellipse cx="655" cy="300" rx="10" ry="46" fill="#4f8a3c" transform="rotate(${-60 + i * 20} 655 340)"/>`).join("")}
    </g>
  `);
}

function northScene(_s: GameState) {
  return wall("북쪽 · 화분 선반", `
    <g data-hotspot="sun">
      <circle cx="680" cy="80" r="34" fill="#fff3b0"/>
      <circle cx="680" cy="80" r="50" fill="#fff3b0" opacity="0.3"/>
    </g>
    <g data-hotspot="sign">
      <line x1="350" y1="40" x2="340" y2="90" stroke="#6b4f33" stroke-width="2"/>
      <line x1="450" y1="40" x2="460" y2="90" stroke="#6b4f33" stroke-width="2"/>
      <rect x="310" y="90" width="180" height="46" rx="6" fill="#8a6b48" stroke="#6b4f33" stroke-width="3"/>
      <text x="400" y="119" fill="#f5ecd8" font-size="16" text-anchor="middle">새싹은 길을 기억한다</text>
    </g>
    ${pots("pots")}
    <rect x="190" y="300" width="420" height="12" fill="#8a6b48"/>
    <rect x="215" y="312" width="10" height="30" fill="#6b4f33"/>
    <rect x="575" y="312" width="10" height="30" fill="#6b4f33"/>
  `);
}

function eastScene(s: GameState) {
  const can = s.flags.canTaken
    ? ""
    : `<g data-hotspot="can">
        <rect x="210" y="245" width="50" height="35" rx="6" fill="#6f9c8a"/>
        <path d="M258 255 L290 236" stroke="#6f9c8a" stroke-width="7" stroke-linecap="round"/>
        <ellipse cx="292" cy="235" rx="7" ry="4" fill="#5a8273"/>
        <path d="M215 248 Q 235 218 255 248" stroke="#5a8273" stroke-width="5" fill="none"/>
      </g>`;
  const drawer = s.flags.drawerOpen
    ? `<g data-hotspot="drawer">
        <rect x="380" y="303" width="180" height="50" fill="#3b2a1a"/>
        <rect x="372" y="342" width="196" height="16" fill="#8a6b48"/>
        ${s.flags.handleTaken ? "" : `<text x="470" y="340" font-size="26" text-anchor="middle">🔧</text>`}
      </g>`
    : `<g data-hotspot="drawer">
        <rect x="380" y="305" width="180" height="46" fill="#8a6b48" stroke="#6b4f33" stroke-width="2"/>
        <g fill="#3b2a1a">
          <polygon points="470,314 464,322 476,322"/>
          <polygon points="470,342 464,334 476,334"/>
          <polygon points="456,328 464,322 464,334"/>
          <polygon points="484,328 476,322 476,334"/>
        </g>
      </g>`;
  return wall("동쪽 · 작업대", `
    <rect x="170" y="280" width="460" height="22" fill="#9a7a52"/>
    <rect x="182" y="302" width="16" height="96" fill="#7a5c3a"/>
    <rect x="602" y="302" width="16" height="96" fill="#7a5c3a"/>
    ${drawer}
    ${can}
    <g data-hotspot="seeds">
      <rect x="500" y="246" width="26" height="34" fill="#e3b23c" transform="rotate(-8 513 263)"/>
      <rect x="530" y="244" width="26" height="36" fill="#c0392b"/>
      <rect x="560" y="248" width="26" height="32" fill="#2f6fb5" transform="rotate(6 573 264)"/>
    </g>
    <g data-hotspot="sack">
      <path d="M660 398 Q 650 330 680 310 L 720 310 Q 750 330 740 398 Z" fill="#c9b48a" stroke="#9a8560" stroke-width="2"/>
      <text x="700" y="365" font-size="14" fill="#6b5a3a" text-anchor="middle">흙</text>
    </g>
  `);
}

/* ───────────────────────── 방 정의 ───────────────────────── */

export const greenhouse: Room = {
  id: "greenhouse",
  title: "유리 온실",
  intro:
    "온실에 갇혔다! ◀ ▶ 로 둘러보며 출구를 찾아보자.",
  story: toGreenhouse,
  startScene: "south",
  view3d: () => import("./greenhouse3d").then((m) => m.createGreenhouse3D()),
  winMessage: "유리문이 열리고 시원한 바람이 불어온다. 온실을 무사히 빠져나왔다!",

  items: {
    handle: { name: "손잡이", icon: "🔧", description: "십자 모양 손잡이. 어딘가에 끼울 수 있을 것 같다." },
    canEmpty: { name: "빈 물통", icon: "🪣", description: "텅 빈 물통이다. 물을 담을 수 있다." },
    canFull: { name: "물 담긴 물통", icon: "💧", description: "물이 찰랑찰랑 가득 담겨 있다." },
  },

  scenes: {
    south: { left: "east", right: "west", render: southScene },
    west: { left: "south", right: "north", render: westScene },
    north: { left: "west", right: "east", render: northScene },
    east: { left: "north", right: "south", render: eastScene },
  },

  hotspots: {
    /* 북쪽: 단서 */
    pots(ctx) {
      ctx.openModal(`<h3>화분 선반</h3>${svg(pots(), "190 170 420 140")}
        <p>새싹들이 저마다 다른 쪽으로 고개를 숙이고 있다.</p>`);
      ctx.say("작은 화분 네 개. 새싹의 방향이 제각각이다.");
    },
    sign(ctx) {
      ctx.say("나무 팻말: \"새싹은 길을 기억한다\"");
    },
    sun(ctx) {
      ctx.say("유리 지붕 너머로 햇살이 따스하다.");
    },

    /* 동쪽: 작업대 */
    can(ctx) {
      ctx.set("canTaken");
      ctx.give("canEmpty");
      ctx.say("🪣 빈 물통을 챙겼다.");
    },
    drawer(ctx) {
      if (ctx.flag("drawerOpen")) {
        if (ctx.flag("handleTaken")) return ctx.say("서랍은 비어 있다.");
        ctx.set("handleTaken");
        ctx.give("handle");
        return ctx.say("🔧 서랍 안에서 십자 손잡이를 찾았다!");
      }
      let code: Dir[] = [];
      const btn = (d: Dir) => `<button type="button" data-dir="${d}">${ARROW[d]}</button>`;
      ctx.openModal(
        `<h3>방향 자물쇠</h3>
         <p>서랍에 화살표 버튼이 달려 있다. 아래에 무언가 새겨져 있다: <i>"길을 따라가라"</i></p>
         <div class="keypad-display" id="dir-display">____</div>
         <div class="keypad">
           <span></span>${btn("up")}<span></span>
           ${btn("left")}<button type="button" data-dir="OK">OK</button>${btn("right")}
           <button type="button" data-dir="C">C</button>${btn("down")}<span></span>
         </div>`,
        (root) => {
          const display = root.querySelector<HTMLElement>("#dir-display")!;
          const show = () => (display.textContent = code.map((d) => ARROW[d]).join("").padEnd(4, "_"));
          root.querySelector(".keypad")!.addEventListener("click", (e) => {
            const key = (e.target as HTMLElement).dataset.dir;
            if (!key) return;
            ctx.play("beep");
            if (key === "C") code = [];
            else if (key === "OK") {
              if (code.join() === SPROUTS.join()) {
                ctx.set("drawerOpen");
                ctx.play("unlock");
                ctx.effect("flash");
                ctx.closeModal();
                ctx.say("딸깍! 서랍이 열렸다.");
                ctx.update();
                return;
              }
              code = [];
              display.textContent = "✗";
              ctx.play("wrong");
              ctx.effect("shake", "modal");
              ctx.say("덜컹! 열리지 않는다. 순서가 틀린 것 같다.");
              return;
            } else if (code.length < 4) code.push(key as Dir);
            show();
          });
        }
      );
      ctx.say("화살표 4개를 입력하는 자물쇠다.");
    },
    seeds(ctx) {
      ctx.say("노랑, 빨강, 파랑 씨앗 봉투. 아직 심을 때는 아닌 것 같다.");
    },
    sack(ctx) {
      ctx.say("흙 포대. 손을 넣어봤지만 흙뿐이다.");
    },

    /* 서쪽: 수도 */
    faucet(ctx) {
      if (!ctx.flag("handleOn")) {
        if (ctx.selected() === "handle") {
          ctx.consume("handle");
          ctx.set("handleOn");
          ctx.play("unlock");
          return ctx.say("손잡이를 끼웠다! 이제 물을 틀 수 있을 것 같다.");
        }
        ctx.play("locked");
        if (ctx.has("handle")) return ctx.say("인벤토리에서 손잡이를 선택한 뒤 수도꼭지를 눌러보자.");
        return ctx.say("수도꼭지에 손잡이가 빠져 있어 돌릴 수가 없다.");
      }
      ctx.play("water");
      if (ctx.selected() === "canEmpty") {
        ctx.consume("canEmpty");
        ctx.give("canFull");
        return ctx.say("💧 물통에 물을 가득 받았다!");
      }
      if (ctx.has("canFull")) return ctx.say("물이 콸콸 나온다. 물통은 이미 가득 찼다.");
      if (ctx.has("canEmpty")) return ctx.say("물이 콸콸 나온다. 빈 물통을 선택하고 다시 눌러보자.");
      ctx.say("물이 콸콸 나온다. 물을 담을 무언가가 필요하다.");
    },
    basin(ctx) {
      ctx.say("돌로 만든 세면대. 물때가 조금 끼어 있다.");
    },
    hose(ctx) {
      ctx.say("둘둘 말린 호스. 끝이 막혀 있어 쓸 수 없다.");
    },
    fern(ctx) {
      ctx.say("싱그러운 고사리. 잎 사이엔 아무것도 없다.");
    },

    /* 남쪽: 꽃과 유리문 */
    flower(ctx) {
      if (ctx.flag("bloomed")) {
        ctx.openModal(`<h3>활짝 핀 꽃</h3>${svg(flower(120, 120), "40 40 160 160")}
          <p>바깥쪽부터 안쪽까지, 세 겹의 꽃잎 색이 선명하다.</p>`);
        return ctx.say("세 겹으로 겹쳐진 아름다운 꽃이다.");
      }
      if (ctx.selected() === "canFull") {
        ctx.consume("canFull");
        ctx.set("bloomed");
        ctx.play("water");
        ctx.effect("flash");
        return ctx.say("물을 주자 꽃봉오리가 천천히 피어났다! 세 겹의 꽃잎이 보인다.");
      }
      if (ctx.has("canFull")) return ctx.say("목이 말라 보인다. 물 담긴 물통을 선택하고 눌러보자.");
      ctx.say("커다란 꽃봉오리가 축 처져 있다. 목이 말라 보인다.");
    },
    door(ctx) {
      if (ctx.flag("doorOpen")) return ctx.win();
      const draw = () => svg(rings(ringState(ctx.state), 120, 120, [100, 66, 32], true), "0 0 240 240");
      ctx.openModal(
        `<h3>세 겹 원 장치</h3>
         <div id="ring-box">${draw()}</div>
         <p>원을 누르면 색이 바뀐다.</p>`,
        (root) => {
          const box = root.querySelector<HTMLElement>("#ring-box")!;
          box.addEventListener("click", (e) => {
            const idx = (e.target as Element).getAttribute("data-ring");
            if (idx === null) return;
            const colors = ringState(ctx.state);
            const i = Number(idx);
            colors[i] = RING_COLORS[(RING_COLORS.indexOf(colors[i]) + 1) % RING_COLORS.length];
            box.innerHTML = draw();
            if (colors.join() === PETALS.join()) {
              ctx.set("doorOpen");
              ctx.play("unlock");
              ctx.closeModal();
              ctx.play("door");
              ctx.win();
              return;
            }
            ctx.play("press");
            ctx.update();
          });
        }
      );
      ctx.say("문 한가운데 세 겹의 원이 새겨진 장치가 있다.");
    },
    bench(ctx) {
      ctx.say("나무 벤치. 잠깐 쉬어가고 싶지만 지금은 탈출이 먼저다.");
    },
  },

  hint(s) {
    const f = s.flags;
    if (!f.drawerOpen)
      return [
        "북쪽 선반의 팻말이 \"새싹은 길을 기억한다\"고 했지. 새싹들을 자세히 봐.",
        "화분 네 개의 새싹이 고개 숙인 방향을 왼쪽 화분부터 차례로, 동쪽 작업대 서랍의 화살표 자물쇠에 입력하면 돼.",
        "동쪽 작업대 서랍에 ← ↑ → ↑ 를 입력하고 OK.",
      ];
    if (!f.handleTaken)
      return ["열린 서랍 안을 살펴봐.", "서랍 안에 어딘가 끼울 수 있는 부품이 있어.", "동쪽 작업대의 열린 서랍을 눌러 십자 손잡이를 챙겨."];
    if (!f.handleOn)
      return [
        "손잡이가 빠져서 못 쓰는 물건이 있었지?",
        "서쪽 수도꼭지에 손잡이가 없어. 손잡이를 인벤토리에서 선택하고 끼워봐.",
        "손잡이를 선택하고 서쪽 수도꼭지를 눌러.",
      ];
    if (!f.canTaken)
      return ["물을 틀 수 있게 됐어. 이제 물을 담을 게 필요해.", "동쪽 작업대 위를 다시 봐.", "동쪽 작업대 위 물통을 눌러 챙겨."];
    if (!f.bloomed && !s.inventory.includes("canFull"))
      return [
        "빈 물통은 채워야 쓸모가 있지.",
        "손잡이를 끼운 서쪽 수도에서 물을 받을 수 있어.",
        "빈 물통을 선택한 채로 서쪽 수도꼭지를 눌러.",
      ];
    if (!f.bloomed)
      return [
        "이 온실에 목말라 보이는 게 있었어.",
        "남쪽 문 옆 화분의 꽃봉오리가 축 처져 있어. 물을 줘봐.",
        "물 담긴 물통을 선택하고 남쪽 문 옆 꽃봉오리를 눌러.",
      ];
    return [
      "꽃이 피었네. 문 장치의 모양과 꽃의 모양이 닮지 않았어?",
      "꽃잎 색을 바깥쪽부터 안쪽까지 보고, 남쪽 문의 세 겹 원을 바깥부터 똑같은 색으로 맞춰. 원을 누를 때마다 빨강 → 노랑 → 파랑 → 하양 순으로 바뀌어.",
      "남쪽 문의 원을 바깥 파랑, 가운데 하양, 안쪽 노랑으로 맞춰. (처음 빨강에서 바깥 2번, 가운데 3번, 안쪽 1번 누르면 돼.)",
    ];
  },
  meta: {
    difficulty: 2,
    fear: 1,
    minutes: 10,
    lockRatio: 25,
    tagline: "햇살 가득한 유리 온실에 갇혔다",
  },
};
