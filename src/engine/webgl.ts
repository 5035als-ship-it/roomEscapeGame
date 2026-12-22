/** WebGL 을 쓸 수 있는지 (three.js 를 불러오지 않고 확인) */
export function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** 데이터 절약 모드이거나 느린 인터넷(2G·3G)이면 true. 처음 오는 손님에게 무거운 3D 대신 2D 그림부터 보여준다 */
export function slowNetwork() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType ?? ""));
}
