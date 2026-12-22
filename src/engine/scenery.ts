/**
 * 2D 장면을 꾸미는 공통 도구.
 * 방마다 벽·바닥 그림은 따로 그리고, 그 위에 빛·그림자·원근 바닥·이름표를 똑같은 방식으로 얹어
 * 열 개 방의 그림 수준을 고르게 맞춘다.
 *
 *   svg(`${sceneDefs("lib", look)} …벽… ${floorBoards(…)} ${shade("lib")} ${objects("lib", inner)} ${finish("lib", label, look)}`)
 */

export interface Look {
  /** 벽 위쪽을 비추는 빛 색 (등불·햇빛·달빛) */
  light: string;
  /** 빛 세기 0~1 */
  lightPower?: number;
  /** 빛 가운데 x (기본 400) */
  lightX?: number;
  /** 화면 가장자리를 어둡게 하는 색 */
  edge: string;
  edgePower?: number;
  /** 이름표 바탕·글자 색 */
  tagBg: string;
  tagFg: string;
  /** 이름표 높이 (천장 장식에 가리면 내린다) */
  tagY?: number;
}

/** 장면 하나에 한 번 넣는 그라데이션·필터 */
export function sceneDefs(id: string, look: Look) {
  const p = look.lightPower ?? 0.5;
  return `<defs>
    <filter id="${id}Sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000" flood-opacity=".38"/></filter>
    <radialGradient id="${id}Lt" cx="${(look.lightX ?? 400) / 800}" cy="0.12" r="0.62"><stop offset="0" stop-color="${look.light}" stop-opacity="${p}"/><stop offset="1" stop-color="${look.light}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}Vg" cx=".5" cy=".42" r=".78"><stop offset=".55" stop-color="${look.edge}" stop-opacity="0"/><stop offset="1" stop-color="${look.edge}" stop-opacity="${look.edgePower ?? 0.5}"/></radialGradient>
    <linearGradient id="${id}Wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
    <linearGradient id="${id}Fd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset=".35" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>
  </defs>`;
}

/** 벽 아래쪽이 조금 어둡고, 바닥은 벽 쪽이 어둡고 앞쪽이 밝다 (깊이감). 벽 높이 wallH */
export function shade(id: string, wallH = 400) {
  return `<g pointer-events="none"><rect width="800" height="${wallH}" fill="url(#${id}Wd)"/><rect y="${wallH}" width="800" height="${500 - wallH}" fill="url(#${id}Fd)"/></g>`;
}

/** 소실점으로 모이는 마룻바닥 줄 (판자 경계 + 이음매) */
export function floorBoards(top: number, color: string, opacity = 0.6) {
  const h = 500 - top;
  const rays = Array.from({ length: 23 }, (_, k) => k - 11)
    .map((i) => `<line x1="${400 + i * 42}" y1="${top}" x2="${400 + i * 86}" y2="500" stroke="${color}" stroke-width="2" opacity="${opacity}"/>`)
    .join("");
  const joints = Array.from({ length: 16 }, (_, k) => {
    const i = ((k * 7) % 22) - 11;
    const t = [0.2, 0.55, 0.82][k % 3];
    const w = 42 + 44 * t;
    return `<line x1="${400 + i * w}" x2="${400 + (i + 1) * w}" y1="${top + h * t}" y2="${top + h * t}" stroke="${color}" stroke-width="2" opacity="${opacity * 0.8}"/>`;
  }).join("");
  return `<g pointer-events="none">${rays}${joints}</g>`;
}

/** 물건들에 그림자를 드리운다 */
export function objects(id: string, inner: string) {
  return `<g filter="url(#${id}Sh)">${inner}</g>`;
}

/** 빛·가장자리 어둠·이름표 (맨 위에 얹는다) */
export function finish(id: string, label: string, look: Look) {
  const y = look.tagY ?? 20;
  const w = [...label].length * 13 + 24;
  return `<g pointer-events="none">
    <rect width="800" height="500" fill="url(#${id}Lt)"/>
    <rect width="800" height="500" fill="url(#${id}Vg)"/>
    <rect x="10" y="${y}" width="${w}" height="28" rx="14" fill="${look.tagBg}" opacity=".72"/>
    <text x="22" y="${y + 20}" fill="${look.tagFg}" font-size="15">${label}</text></g>`;
}

/** 벽에 붙은 판자 장식(징두리 판). y 부터 h 높이, 판 색 두 가지 */
export function wainscot(y: number, h: number, frame: string, panel: string, line: string) {
  const n = 8;
  const panels = Array.from({ length: n }, (_, i) => {
    const x = 8 + i * 100;
    return `<rect x="${x}" y="${y + 10}" width="84" height="${h - 20}" rx="3" fill="${frame}"/><rect x="${x + 5}" y="${y + 15}" width="74" height="${h - 30}" rx="2" fill="${panel}"/><path d="M${x + 5} ${y + h - 15}V${y + 15}H${x + 79}" fill="none" stroke="${line}" stroke-width="2" opacity=".6"/>`;
  }).join("");
  return `<g pointer-events="none"><rect y="${y}" width="800" height="${h}" fill="${frame}"/>${panels}</g>`;
}
