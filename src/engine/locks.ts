/**
 * 방탈출 카페에서 볼 수 있는 여러 자물쇠를 한곳에 모았다.
 * 모든 방에서 openLock(ctx, {...}) 한 줄로 자물쇠 창을 띄운다.
 *
 *  - dial      : 바퀴를 돌리는 다이얼 자물쇠. 숫자(3~8자리)·알파벳 단어·한글 단어·색·기호 모두 이것
 *  - direction : 방향 자물쇠 (↑↓←→ 순서)
 *  - keypad    : 번호판 (도어락)
 *  - buttons   : 버튼식 자물쇠 (정해진 버튼들을 누르고 열기, 순서 상관 없음)
 *  - rotary    : 금고 다이얼 (오른쪽·왼쪽으로 돌려 숫자에 멈추기)
 *  - switches  : 스위치 자물쇠 (켜고 끈 모양)
 *
 * 다이얼 위치처럼 돌려 둔 상태는 state.inputs 에 남아서, 닫았다 열어도 그대로이고
 * 함께하기 중이면 친구와도 공유된다.
 *
 * 쉬움(설정)에서는 자물쇠의 앞쪽 반이 맞는 답으로 미리 맞춰져 있고(초록), 틀려도 맞은 칸은 그대로 남는다.
 */
import { settings } from "./settings";
import type { Ctx } from "./types";

export const DIGITS = "0123456789".split("");
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
/** 색 자물쇠 기본 색: 기호 → [이름, 색] */
export const LOCK_COLORS: Record<string, [string, string]> = {
  R: ["빨강", "#d0443c"],
  O: ["주황", "#e8893a"],
  Y: ["노랑", "#e9c845"],
  G: ["초록", "#3f9e5a"],
  B: ["파랑", "#3b6fd1"],
  P: ["보라", "#8a55c9"],
  W: ["하양", "#f2efe6"],
  K: ["검정", "#2a2626"],
};

interface Common {
  /** 이 자물쇠의 이름. 다이얼 위치를 저장하는 열쇠말로도 쓴다 (영문·숫자) */
  id: string;
  title: string;
  /** 자물쇠 위·옆에 적힌 글 (HTML 가능, 방 파일에서 직접 쓴 글만 넣을 것) */
  desc?: string;
  /** 성공하면 실행. 깃발 세우기 등. 소리·닫기·저장은 openLock 이 한다 */
  onOpen: () => void;
  success?: string;
  fail?: string;
  /** 자물쇠 몸체 색 */
  tone?: "brass" | "steel" | "black" | "red";
}

export type LockSpec = Common &
  (
    | {
        kind: "dial";
        /** 정답. 바퀴 하나당 글자 하나 (예: "0731", "MOON", ["별","빛"]) */
        answer: string | string[];
        /** 바퀴에 새겨진 글자들. 기본 숫자 0~9 */
        alphabet?: string[];
        /** 색 자물쇠: alphabet 이 LOCK_COLORS 기호일 때 색칠해서 보여준다 */
        colors?: boolean;
        /** 이 번째 바퀴 앞에 → 를 그려 앞뒤를 나눈다 (예: 보내는 사람 → 받는 사람) */
        arrowAt?: number;
      }
    | { kind: "direction"; /** U D L R 로 쓴 정답 (예: "UURDL") */ answer: string }
    | { kind: "keypad"; answer: string; /** 입력칸 모양 (예: "__:__"). _ 자리에 숫자가 들어간다 */ mask?: string; keys?: string[] }
    | { kind: "buttons"; /** 버튼에 적힌 글자 */ labels: string[]; /** 눌러야 하는 버튼 글자들 */ answer: string[] }
    | {
        kind: "rotary";
        /** 다이얼 눈금 수 (0 ~ max-1) */
        max: number;
        /** 정답: [방향, 숫자] 들. 방향 R=오른쪽(시계), L=왼쪽 */
        answer: [("R" | "L"), number][];
      }
    | { kind: "switches"; labels: string[]; /** 켜져 있어야 하는 스위치 (나머지는 꺼짐) */ answer: string[] }
  );

const ARROW: Record<string, string> = { U: "↑", D: "↓", L: "←", R: "→" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 저장용 열쇠말 (state.inputs 는 영문·숫자·_ 만 받는다) */
const keyOf = (id: string) => `lk_${id}`.replace(/[^\w-]/g, "").slice(0, 24);

export function openLock(ctx: Ctx, spec: LockSpec) {
  const saveKey = keyOf(spec.id);
  const saved = ctx.state.inputs[saveKey] ?? [];
  const tone = spec.tone ?? "brass";
  let body = "";
  let mount: (root: HTMLElement) => () => boolean = () => () => false;
  /** PC 키보드 입력. 처리했으면 true */
  let onKey: (key: string) => boolean = () => false;
  /** 답이 틀린 뒤에 할 일 */
  let onFail = () => {};
  const easy = settings().easy;
  /** 쉬움에서 미리 맞춰 둘 칸 수 */
  const gift = (n: number) => (easy ? Math.floor(n / 2) : 0);
  /** 미리 맞춰 둔 칸이 있는지, 이번에 틀리면서 맞은 칸이 더 생겼는지 */
  let gifted = false;
  let grew = false;
  /** 차례로 누르는 자물쇠: 앞에서부터 몇 칸이 맞았는지 */
  const rightUntil = (n: number, same: (i: number) => boolean) => {
    let k = 0;
    while (k < n && same(k)) k++;
    return k;
  };

  /* ── 다이얼 ── */
  if (spec.kind === "dial") {
    const alphabet = spec.alphabet ?? DIGITS;
    const answer = Array.isArray(spec.answer) ? spec.answer : [...spec.answer];
    const n = answer.length;
    const pos = Array.from({ length: n }, (_, i) => Math.min(Number(saved[i]) || 0, alphabet.length - 1));
    // 아직 열 수 없는 자물쇠(바퀴에 없는 답)는 미리 맞춰 주지 않는다
    const real = answer.every((a) => alphabet.includes(a));
    const fixed = pos.map((_, i) => real && i < gift(n));
    fixed.forEach((f, i) => f && (pos[i] = alphabet.indexOf(answer[i])));
    gifted = fixed.some(Boolean);
    const face = (sym: string) =>
      spec.colors && LOCK_COLORS[sym]
        ? `<span class="swatch" style="background:${LOCK_COLORS[sym][1]}" title="${LOCK_COLORS[sym][0]}"></span><small class="sw-name">${LOCK_COLORS[sym][0]}</small>`
        : esc(sym);
    // 글자 크기는 바퀴 폭 ÷ 가장 긴 낱말 길이로 정해서 어떤 화면에서도 넘치지 않게 (style.css .lk-face)
    const len = spec.colors ? 1 : Math.max(...alphabet.map((a) => [...a].length));
    body = `<div class="lk-dial ${n >= 7 ? "lk-many" : ""} ${len > 1 ? "lk-words" : ""}" style="--n:${n};--len:${len}${spec.arrowAt ? `;grid-template-columns:repeat(${spec.arrowAt},minmax(0,var(--wheel))) 1.3em repeat(${n - spec.arrowAt},minmax(0,var(--wheel)))` : ""}">${pos
      .map(
        (p, i) => `${spec.arrowAt && i === spec.arrowAt ? `<b class="lk-arrow" aria-hidden="true">→</b>` : ""}<div class="lk-wheel ${fixed[i] ? "lk-kept" : ""}" data-w="${i}">
          <button type="button" data-d="-1" ${fixed[i] ? "disabled" : ""} aria-label="${i + 1}번째 칸 위로">▲</button>
          <div class="lk-face">${face(alphabet[p])}</div>
          <button type="button" data-d="1" ${fixed[i] ? "disabled" : ""} aria-label="${i + 1}번째 칸 아래로">▼</button></div>`
      )
      .join("")}</div>`;
    mount = (root) => {
      const turns: ((d: number) => void)[] = [];
      root.querySelectorAll<HTMLElement>(".lk-wheel").forEach((w) => {
        const i = Number(w.dataset.w);
        const faceEl = w.querySelector<HTMLElement>(".lk-face")!;
        const turn = (d: number) => {
          if (fixed[i]) return;
          pos[i] = (pos[i] + d + alphabet.length) % alphabet.length;
          faceEl.innerHTML = face(alphabet[pos[i]]);
          faceEl.classList.remove("lk-roll");
          void faceEl.offsetWidth;
          faceEl.classList.add("lk-roll");
          ctx.state.inputs[saveKey] = pos.map(String);
          ctx.play("tap");
        };
        w.querySelectorAll<HTMLElement>("[data-d]").forEach((b) => b.addEventListener("click", () => turn(Number(b.dataset.d))));
        // 바퀴 위에서 휠을 굴려도 돈다
        let rolled = 0;
        faceEl.addEventListener("wheel", (e) => {
          e.preventDefault();
          rolled += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40; // 트랙패드는 조금씩 여러 번 온다. 모아서 한 칸씩
          if (Math.abs(rolled) < 40) return;
          turn(rolled > 0 ? 1 : -1);
          rolled = 0;
        });
        faceEl.addEventListener("click", () => turn(1));
        turns.push(turn);
      });
      // 키보드: ←→ 칸 옮기기, ↑↓ 돌리기, 글자·숫자는 바로 맞추고 다음 칸으로
      let cur = -1;
      const wheels = [...root.querySelectorAll<HTMLElement>(".lk-wheel")];
      const pick = (i: number, step = 1) => {
        cur = (i + n) % n;
        for (let k = 0; k < n && fixed[cur]; k++) cur = (cur + step + n) % n; // 이미 맞은 칸은 건너뛴다
        wheels.forEach((w, k) => w.classList.toggle("lk-cur", k === cur));
      };
      onKey = (k) => {
        if (k === "ArrowLeft") pick(cur < 0 ? n - 1 : cur - 1, -1);
        else if (k === "ArrowRight") pick(cur + 1);
        else if (k === "ArrowUp" || k === "ArrowDown") {
          if (cur < 0) pick(0);
          turns[cur](k === "ArrowUp" ? -1 : 1);
        } else {
          let at = spec.colors ? -1 : alphabet.indexOf(k.toUpperCase());
          // 기호 바퀴(♪·📖 등)는 키보드로 칠 수 없으니 숫자 1,2,3… 을 기호 순서로 받는다
          if (at < 0 && !alphabet.includes("1") && /^[1-9]$/.test(k) && Number(k) <= alphabet.length) at = Number(k) - 1;
          if (at < 0) return false;
          if (cur < 0) pick(0);
          turns[cur](at - pos[cur]);
          pick(cur + 1); // 마지막 칸 다음은 다시 첫 칸
        }
        return true;
      };
      onFail = () => {
        if (easy && real)
          wheels.forEach((w, i) => {
            if (fixed[i] || alphabet[pos[i]] !== answer[i]) return;
            fixed[i] = grew = true;
            w.classList.add("lk-kept");
            w.querySelectorAll("button").forEach((b) => (b.disabled = true));
          });
        if (cur >= 0) pick(0);
      };
      return () => pos.every((p, i) => alphabet[p] === answer[i]);
    };
  }

  /* ── 방향 ── */
  if (spec.kind === "direction") {
    let kept = gift(spec.answer.length);
    let seq = spec.answer.slice(0, kept);
    gifted = kept > 0;
    body = `<div class="lk-seq" id="lk-seq">&nbsp;</div>
      <div class="lk-dir">
        <span></span><button type="button" data-a="U">↑</button><span></span>
        <button type="button" data-a="L">←</button><div class="lk-knob"></div><button type="button" data-a="R">→</button>
        <span></span><button type="button" data-a="D">↓</button><span></span>
      </div>
      <div class="lk-row"><button type="button" class="lk-small" id="lk-back">하나 지우기</button>
      <button type="button" class="lk-small" id="lk-clear">처음부터 다시</button></div>`;
    mount = (root) => {
      const seqEl = root.querySelector<HTMLElement>("#lk-seq")!;
      const knob = root.querySelector<HTMLElement>(".lk-knob")!;
      const show = () => (seqEl.innerHTML = seq ? [...seq].map((c, i) => (i < kept ? `<b class="lk-ok">${ARROW[c]}</b>` : ARROW[c])).join(" ") : "&nbsp;");
      show();
      root.querySelectorAll<HTMLElement>("[data-a]").forEach((b) =>
        b.addEventListener("click", () => {
          if (seq.length >= 16) return;
          const a = b.dataset.a!;
          seq += a;
          const off = { U: [0, -14], D: [0, 14], L: [-14, 0], R: [14, 0] }[a as "U"]!;
          knob.style.transform = `translate(${off[0]}px, ${off[1]}px)`;
          setTimeout(() => (knob.style.transform = ""), 160);
          ctx.play("tap");
          show();
        })
      );
      const back = root.querySelector<HTMLElement>("#lk-back")!;
      back.addEventListener("click", () => {
        if (seq.length > kept) seq = seq.slice(0, -1);
        ctx.play("select");
        show();
      });
      onKey = (k) => {
        const a = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" }[k];
        if (a) root.querySelector<HTMLElement>(`[data-a="${a}"]`)!.click();
        else if (k === "Backspace") back.click();
        else return false;
        return true;
      };
      root.querySelector("#lk-clear")!.addEventListener("click", () => {
        seq = seq.slice(0, kept);
        ctx.play("select");
        show();
      });
      return () => {
        const ok = seq === spec.answer;
        if (!ok) {
          const right = easy ? rightUntil(spec.answer.length, (i) => seq[i] === spec.answer[i]) : 0;
          grew = right > kept;
          kept = Math.max(kept, right);
          seq = seq.slice(0, kept);
          show();
        }
        return ok;
      };
    };
  }

  /* ── 번호판 ── */
  if (spec.kind === "keypad") {
    let kept = gift(spec.answer.length);
    let code = spec.answer.slice(0, kept);
    gifted = kept > 0;
    const mask = spec.mask ?? "_".repeat(spec.answer.length);
    const slots = [...mask].filter((c) => c === "_").length;
    const keys = spec.keys ?? ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "←"];
    const show = () => {
      let k = 0;
      return [...mask].map((c) => (c !== "_" ? esc(c) : k < kept ? `<b class="lk-ok">${esc(code[k++])}</b>` : esc(code[k++] ?? "_"))).join("");
    };
    body = `<div class="keypad-display" id="lk-display">${show()}</div>
      <div class="keypad">${keys.map((k) => `<button type="button" data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>`;
    mount = (root) => {
      const d = root.querySelector<HTMLElement>("#lk-display")!;
      root.querySelector(".keypad")!.addEventListener("click", (e) => {
        const k = (e.target as HTMLElement).closest<HTMLElement>("[data-k]")?.dataset.k;
        if (!k) return;
        ctx.play("beep");
        if (k === "C") code = code.slice(0, kept);
        else if (k === "←") code = code.slice(0, Math.max(kept, code.length - 1));
        else if (code.length < slots) code += k;
        d.innerHTML = show();
      });
      onKey = (k) => {
        const b = [...root.querySelectorAll<HTMLElement>("[data-k]")].find((x) => x.dataset.k === (k === "Backspace" ? "←" : k === "Delete" ? "C" : k));
        if (!b) return false;
        b.click();
        b.classList.remove("lk-hit");
        void b.offsetWidth;
        b.classList.add("lk-hit");
        return true;
      };
      return () => {
        const ok = code === spec.answer;
        if (!ok) {
          const right = easy ? rightUntil(spec.answer.length, (i) => code[i] === spec.answer[i]) : 0;
          grew = right > kept;
          kept = Math.max(kept, right);
          code = code.slice(0, kept);
          d.textContent = "땡!";
          setTimeout(() => (d.innerHTML = show()), 700);
        }
        return ok;
      };
    };
  }

  /* ── 버튼식 ── */
  if (spec.kind === "buttons") {
    const on = new Set(saved.map(Number).filter((i) => i >= 0 && i < spec.labels.length));
    const want = new Set(spec.answer.map((a) => spec.labels.indexOf(a)));
    const kept = new Set([...want].slice(0, gift(want.size)));
    kept.forEach((i) => on.add(i));
    gifted = kept.size > 0;
    body = `<div class="lk-buttons ${spec.labels.some((l) => [...l].length > 2) ? "lk-words" : ""}">${spec.labels
      .map((l, i) => `<button type="button" data-b="${i}" class="${on.has(i) ? "on" : ""} ${kept.has(i) ? "lk-kept" : ""}" ${kept.has(i) ? "disabled" : ""}>${esc(l)}</button>`)
      .join("")}</div>
      <button type="button" class="lk-small" id="lk-clear">버튼 모두 풀기</button>`;
    mount = (root) => {
      const btns = [...root.querySelectorAll<HTMLElement>("[data-b]")];
      const store = () => (ctx.state.inputs[saveKey] = [...on].map(String));
      btns.forEach((b) =>
        b.addEventListener("click", () => {
          const i = Number(b.dataset.b);
          if (on.has(i)) on.delete(i);
          else on.add(i);
          b.classList.toggle("on", on.has(i));
          store();
          ctx.play("press");
        })
      );
      root.querySelector("#lk-clear")!.addEventListener("click", () => {
        on.forEach((i) => kept.has(i) || on.delete(i));
        btns.forEach((b, i) => b.classList.toggle("on", on.has(i)));
        store();
        ctx.play("select");
      });
      // 키보드: 버튼에 적힌 숫자, 숫자가 없는 버튼이면 1,2,3… 을 차례로
      onKey = (k) => {
        const named = spec.labels.indexOf(k);
        const i = named >= 0 ? named : !spec.labels.includes("1") && /^[1-9]$/.test(k) ? Number(k) - 1 : -1;
        btns[i]?.click();
        return !!btns[i];
      };
      onFail = () => {
        if (!easy) return;
        // 맞게 누른 것만 남기고 잘못 누른 것은 도로 올린다
        btns.forEach((b, i) => {
          if (!on.has(i) || kept.has(i)) return;
          if (want.has(i)) {
            kept.add(i);
            grew = true;
            b.classList.add("lk-kept");
            (b as HTMLButtonElement).disabled = true;
          } else {
            on.delete(i);
            b.classList.remove("on");
          }
        });
        store();
      };
      return () => {
        return want.size === on.size && [...want].every((i) => on.has(i));
      };
    };
  }

  /* ── 금고 다이얼 ── */
  if (spec.kind === "rotary") {
    const max = spec.max;
    let kept = gift(spec.answer.length);
    let num = kept ? spec.answer[kept - 1][1] : 0;
    gifted = kept > 0;
    /** 지난 멈춤 뒤로 돌린 양. 멈출 때 이 부호로 방향을 정한다 (지나쳤다가 한두 칸 되돌려도 처음 돌린 방향으로 친다) */
    let travel = 0;
    let stops: [("R" | "L"), number][] = spec.answer.slice(0, kept);
    const ticks = Array.from({ length: max }, (_, i) => {
      const a = (i / max) * Math.PI * 2;
      const long = max <= 12 || i % 5 === 0;
      const r1 = long ? 70 : 76;
      const line = `<line x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * 84}" y2="${100 - Math.cos(a) * 84}" stroke="#e8dcc0" stroke-width="${long ? 2.5 : 1.2}"/>`;
      const label = long
        ? `<text x="${100 + Math.sin(a) * 58}" y="${100 - Math.cos(a) * 58 + 5}" fill="#e8dcc0" font-size="13" text-anchor="middle">${i}</text>`
        : "";
      return line + label;
    }).join("");
    body = `<div class="lk-rotary">
        <svg viewBox="0 0 200 200" class="lk-rot-svg">
          <circle cx="100" cy="100" r="96" fill="#2b2d31" stroke="#8a8f99" stroke-width="4"/>
          <circle cx="100" cy="100" r="88" fill="#3a3d44"/>${ticks}
          <g id="lk-disc"><polygon points="100,48 108,66 108,100 92,100 92,66" fill="#ffd77a" stroke="#6b4a14" stroke-width="1.5" stroke-linejoin="round"/>
            <circle cx="100" cy="100" r="30" fill="#55595f" stroke="#22252a" stroke-width="3"/>
            ${Array.from({ length: 12 }, (_, i) => `<line x1="100" y1="72" x2="100" y2="77" stroke="#22252a" stroke-width="3" transform="rotate(${i * 30} 100 100)"/>`).join("")}</g>
        </svg>
        <div class="lk-rot-now"><span id="lk-num">0</span></div>
      </div>
      <div class="lk-rot-btns">
        <button type="button" data-r="-5">⟲ −5</button><button type="button" data-r="-1">⟲ −1</button>
        <button type="button" data-r="1">+1 ⟳</button><button type="button" data-r="5">+5 ⟳</button>
      </div>
      <div class="lk-stop-row"><button type="button" id="lk-stop" class="lk-small">여기서 멈추기</button>
      <div class="lk-seq" id="lk-seq">&nbsp;</div></div>
      <p class="small-note">⟳ 오른쪽은 숫자가 커지고, ⟲ 왼쪽은 작아져요. 숫자마다 「멈추기」!</p>`;
    mount = (root) => {
      const disc = root.querySelector<SVGGElement>("#lk-disc")!;
      const numEl = root.querySelector<HTMLElement>("#lk-num")!;
      const seqEl = root.querySelector<HTMLElement>("#lk-seq")!;
      let angle = (num * 360) / max;
      const show = () => {
        numEl.textContent = String(num);
        disc.style.transform = `rotate(${angle}deg)`;
        seqEl.innerHTML = stops.length ? stops.map(([d, n], i) => `<span class="${i < kept ? "lk-ok" : ""}">${d === "R" ? "⟳" : "⟲"}${n}</span>`).join(" · ") : "&nbsp;";
      };
      root.querySelectorAll<HTMLElement>("[data-r]").forEach((b) =>
        b.addEventListener("click", () => {
          const d = Number(b.dataset.r);
          // 오른쪽(⟳)으로 돌리면 숫자가 커지고, 왼쪽(⟲)이면 작아진다
          num = (num + d + max * 10) % max;
          angle += (d * 360) / max; // 바늘이 누른 화살표 쪽으로 돈다
          travel += d;
          ctx.play("tap");
          show();
        })
      );
      root.querySelector("#lk-stop")!.addEventListener("click", () => {
        if (!travel) return ctx.say("먼저 다이얼을 돌려야 한다.");
        if (stops.length >= 6) stops = stops.slice(0, kept);
        stops.push([travel > 0 ? "R" : "L", num]);
        travel = 0;
        ctx.play("press");
        show();
      });
      // 키보드: ← → 한 칸, ↑ ↓ 다섯 칸, 스페이스로 멈추기
      onKey = (k) => {
        const d = { ArrowRight: "1", ArrowLeft: "-1", ArrowUp: "5", ArrowDown: "-5" }[k];
        const b = d ? root.querySelector<HTMLElement>(`[data-r="${d}"]`) : k === " " ? root.querySelector<HTMLElement>("#lk-stop") : null;
        b?.click();
        return !!b;
      };
      show();
      return () => {
        const ok = stops.length === spec.answer.length && stops.every(([d, n], i) => d === spec.answer[i][0] && n === spec.answer[i][1]);
        if (!ok) {
          const right = easy ? rightUntil(spec.answer.length, (i) => stops[i]?.[0] === spec.answer[i][0] && stops[i][1] === spec.answer[i][1]) : 0;
          grew = right > kept;
          kept = Math.max(kept, right);
          stops = stops.slice(0, kept);
          show();
        }
        return ok;
      };
    };
  }

  /* ── 스위치 ── */
  if (spec.kind === "switches") {
    const on = new Set(saved.map(Number).filter((i) => i >= 0 && i < spec.labels.length));
    const kept = gift(spec.labels.length);
    spec.labels.slice(0, kept).forEach((l, i) => (spec.answer.includes(l) ? on.add(i) : on.delete(i)));
    gifted = kept > 0;
    body = `<div class="lk-switches">${spec.labels
      .map(
        (l, i) => `<button type="button" data-s="${i}" class="${on.has(i) ? "on" : ""} ${i < kept ? "lk-kept" : ""}" ${i < kept ? "disabled" : ""} aria-pressed="${on.has(i)}">
          <span class="lk-toggle"><i></i></span><span class="lk-sw-label">${esc(l)}</span></button>`
      )
      .join("")}</div>`;
    mount = (root) => {
      const sws = [...root.querySelectorAll<HTMLElement>("[data-s]")];
      onKey = (k) => {
        const b = /^[1-9]$/.test(k) ? sws[Number(k) - 1] : undefined;
        b?.click();
        return !!b;
      };
      sws.forEach((b) =>
        b.addEventListener("click", () => {
          const i = Number(b.dataset.s);
          if (on.has(i)) on.delete(i);
          else on.add(i);
          b.classList.toggle("on", on.has(i));
          b.setAttribute("aria-pressed", String(on.has(i)));
          ctx.state.inputs[saveKey] = [...on].map(String);
          ctx.play("press");
        })
      );
      return () => spec.labels.every((l, i) => spec.answer.includes(l) === on.has(i));
    };
  }

  const icon = { dial: "🔒", direction: "🧭", keypad: "🔢", buttons: "🔘", rotary: "🛡️", switches: "🎚️" }[spec.kind];
  if (gifted && !ctx.flag("_easy")) ctx.set("_easy"); // 기록에 쉬움이었다고 남긴다
  ctx.openModal(
    `<div class="lk lk-kind-${spec.kind} lk-tone-${tone}" data-lock="${saveKey}">
       <h3>${icon} ${esc(spec.title)}</h3>
       ${spec.desc ? `<div class="lk-desc">${spec.desc}</div>` : ""}
       ${gifted ? `<p class="lk-easy">🌱 초록색은 이미 맞아요. 나머지만 맞춰 보세요!</p>` : ""}
       <div class="lk-body">${body}</div>
       <button type="button" class="primary lk-open" id="lk-open">${spec.kind === "keypad" ? "확인" : "열기"}</button>
     </div>`,
    (root) => {
      const check = mount(root);
      const lk = root.querySelector<HTMLElement>(".lk")!;
      const keydown = (e: KeyboardEvent) => {
        // 창이 닫혔으면(내용이 지워졌으면) 스스로 떨어진다
        if (!lk.isConnected) return document.removeEventListener("keydown", keydown);
        if (lk.classList.contains("lk-unlocked") || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select")) return;
        if (e.key === "Enter") {
          // Tab 으로 고른 버튼 위에서는 그 버튼이 눌리게 둔다
          if (document.activeElement?.matches(".modal-box button:focus-visible")) return;
          if (!e.repeat) root.querySelector<HTMLElement>("#lk-open")!.click();
          e.preventDefault();
        } else if (onKey(e.key)) e.preventDefault();
      };
      document.addEventListener("keydown", keydown);
      root.querySelector("#lk-open")!.addEventListener("click", () => {
        if (check()) {
          delete ctx.state.inputs[saveKey];
          // 같은 창을 띄워 둔 친구가 조금 먼저 열었으면 안에 든 물건을 또 받지 않는다
          if (!ctx.flag(saveKey)) {
            ctx.set(saveKey);
            spec.onOpen();
          }
          ctx.play("unlock");
          // 걸쇠가 튀어 오르는 모습을 잠깐 보여주고 닫는다
          root.querySelector(".lk")?.classList.add("lk-unlocked");
          root.querySelectorAll("button").forEach((b) => (b.disabled = true));
          setTimeout(() => {
            ctx.effect("flash");
            if (lk.isConnected) ctx.closeModal(); // 그 사이 다른 창을 열었으면 그 창은 닫지 않는다
            ctx.say(spec.success ?? "철컥! 자물쇠가 열렸다.");
            ctx.update();
          }, 550);
          return;
        }
        ctx.play("wrong");
        ctx.effect("shake", "modal");
        onFail();
        ctx.say(`${spec.fail ?? "덜컥… 열리지 않는다."}${grew ? " 🌱 맞은 것은 초록으로 남겨 뒀어요." : ""}`);
        grew = false;
        ctx.update(); // 다이얼 위치 저장·공유
      });
    }
  );
}
