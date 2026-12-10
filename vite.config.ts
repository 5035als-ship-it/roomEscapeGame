import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  // three.js 는 3D 방에 들어갈 때만 따로 불러오는 큰 덩어리라 경고 기준을 조금 올린다
  build: { chunkSizeWarningLimit: 600 },
});
