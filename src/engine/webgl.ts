/** WebGL 을 쓸 수 있는지 (three.js 를 불러오지 않고 확인) */
export function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
