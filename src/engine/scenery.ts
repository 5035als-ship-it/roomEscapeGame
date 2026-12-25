/**
 * 2D 장면을 꾸미는 공통 도구.
 * 방마다 벽·바닥 그림은 paint.ts 의 붓으로 그리고, 그 위에 빛·그림자·이름표를 똑같은 방식으로 얹어
 * 모든 방의 그림 수준을 고르게 맞춘다.
 *
 *   svg(`${sceneDefs("lib", look)} …벽·바닥… ${objects("lib", inner)} ${finish("lib", label, look)}`)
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
  </defs>`;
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
    <rect width="800" height="500" fill="url(#${id}Lt)" style="mix-blend-mode:soft-light"/>
    <rect width="800" height="500" fill="url(#${id}Vg)"/>
    <rect x="10" y="${y}" width="${w}" height="28" rx="14" fill="${look.tagBg}" opacity=".72"/>
    <text x="22" y="${y + 20}" fill="${look.tagFg}" font-size="15">${label}</text></g>`;
}
