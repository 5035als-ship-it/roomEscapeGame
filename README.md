# H의 저택 — 방탈출 게임

브라우저에서 즐기는 포인트 앤 클릭 방탈출 게임입니다. 비 오는 밤, 수수께끼 저택의 다섯 방(잠긴 서재 · 유리 온실 · 별의 천문대 · 달빛 음악실 · 시계탑 꼭대기)을 탈출하세요.

- 화면 방식 3가지: 🖼 2D 그림 / 🧊 3D 고정 시점 / 🎮 3D 자유 시점(WASD·마우스)
- 효과음은 Web Audio 로 합성, 그림은 모두 코드(SVG·three.js)로 그렸습니다.

## 실행

```bash
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 에 빌드
```

`main` 브랜치에 push 하면 GitHub Actions 가 자동으로 GitHub Pages 에 배포합니다.

## 구조

- `src/engine/` — 게임 엔진 (상태·저장·사운드·이야기·3D 틀)
- `src/data/` — 방 데이터. 방마다 퍼즐 로직(`*.ts`)과 3D 모델(`*3d.ts`)
