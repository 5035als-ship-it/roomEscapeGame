# 「H의 저택」 벤치마킹 조사 (2026-12-11)

다른 방탈출 게임·협동 게임·한국 방탈출 카페·접근성 가이드를 살펴보고 정리했다. 다른 게임의 이야기·그림·퍼즐 자체가 아니라 **일반적인 기능·UX 방식**만 참고한다.

## 핵심 포인트 10가지

| # | 포인트 | 다른 곳은 | 우리 게임에 |
|---|---|---|---|
| 1 | 단계형 힌트 | 막히면 힌트가 점점 구체적으로, 마지막엔 정답까지 (The Room 등) [R1][R2] | 지금 힌트를 퍼즐별 3단계(방향 → 구체 → 정답)로 |
| 2 | 힌트 마찰 줄이기 | 메뉴 깊숙이·글 없는 힌트는 비판받음 [R3] | 1탭, 글로, 본 힌트 다시 보기 |
| 3 | 픽셀 헌팅 없애기 | 누르면 잠깐 클릭 가능한 곳을 밝혀 주는 기능이 표준 [R4][R5][R6] | 「주변 살피기」 버튼(쿨다운), 모바일 터치 영역 확대 |
| 4 | 손맛 있는 조작 | 다이얼·레버 움직임 + 진동이 호평 [R2] | 자물쇠 딸깍 소리, `navigator.vibrate`, 열리는 애니메이션 통일 |
| 5 | 정보 비대칭 → 소통 | 퍼즐마다 "어떤 대화를 만드나"로 설계 [C1][C2][C3] | 쌍둥이 방이 이미 이 방식. 일반 방에도 협동 변형 퍼즐 |
| 6 | 비대칭의 피로 관리 | 힘의 불균형·소통 피로 [C4][C5][C6] | 역할 교대, 채팅 말고 빠른 표현 수단 |
| 7 | 컨텍스트 핑 | 가리키는 대상에 따라 뜻이 바뀌는 핑, 남발 제한 [C7][C8] | 물건 길게 눌러 "여기 봐 / 이거 필요해 / 풀었어" |
| 8 | 테마 정보 | 한국 카페: 난이도·공포도·활동성·권장 인원·제한시간 [K1][K2][K3] | 방 선택에 난이도·예상 시간·자물쇠 비중·권장 인원 |
| 9 | 스포일러 없는 공유 | Wordle 이모지 결과 [S1][S2] | "3번 방 ⏱12:34 💡1" 공유 카드 |
| 10 | 접근성 기본 | 색만으로 정보 전달 금지, 대비 4.5:1 [A1][A2][A3] | **색 자물쇠에 색 이름·무늬 같이**, 색약 모드, 글자 크기 |

## 영역별 메모
- **힌트**: 단계형이 정석 [R1][R8]. 쿨다운 방식 [R9]. 이야기 속 인물이 힌트를 주면 "실패한 느낌"이 줄어든다 [R10] → H가 힌트를 주는 연출. 자동 힌트 알림은 끌 수 있게 [R2].
- **협동**: 공유 상태·위치 표시·행동 피드·채팅은 이미 업계 수준. 부족한 것은 핑·공유 메모·역할 교대·재접속 복구. 음성이 없으면 외부 앱에 의존한다 [R7].
- **한국 방탈출**: 공포·스릴러 장르가 압도적 [K5]. 최근 테마일수록 자물쇠보다 장치 비중이 높다 [K3]. 태블릿 무제한 힌트·정답까지 보여 주는 매장도 있다 [K1][K3]. 힌트코드·기록 보드·인증샷은 흔하다고 알려졌지만 출처는 확보하지 못함.
- **접근성**: 색약 모드, 글자 크기, 고대비, 타이머 끄기, 흔들림 효과 끄기, 컷신 즉시 표시, FPS 시야각·감도 [A3][A4].
- **리텐션**: 데일리 문제와 결과 공유 [S2]. PWA 로 설치 가능하게(매니페스트 + 서비스워커) [P1][P2]. 전역 랭킹만 서버가 필요하다.

## 개선 우선순위

| # | 개선안 | 영향 | 공수 | 서버 |
|---|---|---|---|---|
| 1 | 퍼즐별 3단계 힌트 + 힌트 수를 기록에 반영 | 높음 | 중간 | 불필요 |
| 2 | 색 자물쇠 이중 표시 + 색약 모드·글자 크기·고대비 | 높음 | 작음 | 불필요 |
| 3 | 「주변 살피기」 핫스팟 표시 + 모바일 터치 영역 확대 | 높음 | 작음 | 불필요 |
| 4 | 협동 핑 (길게 누르기, 3종, 속도 제한) | 높음 | 중간 | 불필요 |
| 5 | 단서 수첩 (찾은 단서 자동 기록, 협동 시 공유 메모) | 높음 | 중간 | 불필요 |
| 6 | 스포일러 없는 결과 공유 카드 | 중간 | 작음 | 불필요 |
| 7 | 방별 난이도·예상 시간·자물쇠 비중·권장 인원 | 중간 | 작음 | 불필요 |
| 8 | 첫 방 튜토리얼 + 컷신 스킵 | 중간 | 작음 | 불필요 |
| 9 | 자물쇠 피드백 통일(소리·진동), FPS 감도·시야각 설정 | 중간 | 중간 | 불필요 |
| 10 | 업적·내 최고기록 (힌트 0개, 시간 내 탈출 등) | 중간 | 작음 | 불필요 |
| 11 | PWA (홈 화면에 설치, 오프라인) | 중간 | 작음 | 불필요 |
| 12 | 데일리 챌린지 (날짜마다 정답이 바뀌는 미니 방) | 중간 | 큼 | 불필요 |
| 13 | 함께하기 재접속 복구·역할 교대 | 중간 | 중간 | 불필요 |
| 14 | 선택형 음성 채팅 (WebRTC 오디오) | 낮음 | 중간 | 불필요 |
| 15 | 전역 리더보드·익명 통계 | 중간 | 중간 | 필요 |

## 출처
- R1 https://www.pocketgamer.com/the-room-three/review/ · https://www.gameskinny.com/reviews/review-the-room-its-really-about-a-box/
- R2 https://www.macworld.com/article/2014016/review-the-room-is-an-ios-game-so-good-its-scary.html · https://www.gameinformer.com/games/the_room_old_sins/b/ios/archive/2018/01/23/the-room-old-sins-game-informer-review.aspx
- R3 https://adventuregamehotspot.com/review/6083/escape-simulator-2 · https://www.thesixthaxis.com/2025/10/27/escape-simulator-2-review/
- R4 https://tvtropes.org/pmwiki/pmwiki.php/Main/PixelHunt
- R5 https://mobygames.com/group/17620/game-feature-hotspot-highlighting
- R6 https://www.adventuregamestudio.co.uk/forums/adventure-related-talk-chat/highlighting-easy-to-miss-items-thoughts
- R7 https://screenrant.com/escape-simulator-game-review/ · https://store.steampowered.com/app/1435790/Escape_Simulator/
- R8 https://roomescapeartist.com/2019/10/24/escape-room-hint-systems/
- R9 https://theescapeeffect.com/blog/reinventing-the-escape-room-hints-system
- R10 https://roomescapeartist.com/2021/09/17/my-favorite-escape-room-hinting-styles/
- C1 https://www.pcgamer.com/au/two-players-co-operate-to-solve-linked-escape-rooms-in-we-were-here-too
- C2 https://store.epicgames.com/news/we-were-here-forever-turns-brave-adventurers-into-voices-in-the-dark
- C3 https://roomescapeartist.com/2021/03/11/enchambered-together-at-heart-hivemind-review/ · https://roomescapeartist.com/2021/03/30/other-tales-interactive-tick-tock-a-tale-for-2-hivemind-review/
- C4 https://arxiv.org/pdf/2101.05703
- C5 https://arxiv.org/pdf/2503.06345v1
- C6 https://www.thesixthaxis.com/2023/02/08/we-were-here-forever-review/
- C7 https://news.blizzard.com/en-us/article/23785337/2
- C8 https://www.fab.com/listings/339bb415-148a-435a-9cfe-b2b564ce8b44
- C9 https://news.xbox.com/en-us/2025/06/24/tips-for-how-2-escape-lost-submarine/
- K1 https://www.elle.co.kr/article/1886673
- K2 https://apps.apple.com/ye/app/%EC%A0%84%EA%B5%AD%EB%B0%A9%ED%83%88%EC%B6%9C/id1441281712
- K3 https://m.cafe.daum.net/ok1221/9fQk/148778
- K4 https://www.koreatimes.co.kr/southkorea/society/20260216/playing-sherlock-holmes-rise-of-escape-rooms-in-south-korea
- K5 https://heypop.kr/n/132432/
- A1 https://gameaccessibilityguidelines.com/?p=21
- A2 https://learn.microsoft.com/en-us/gaming/accessibility/guidelines
- A3 https://unity.com/blog/video-game-accessibility-basics
- A4 https://www.positioniseverything.net/best-accessibility-settings-for-hidden-object-adventure-games-a-practical-setup-guide/
- S1 https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success
- S2 https://dinogame.gg/blog/why-wordle-blew-up/
- S3 https://opensource.com/article/22/1/open-source-accessibility-wordle
- P1 https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_Installable
- P2 https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Tutorials/js13kGames/Installable_PWAs
- P3 https://dev.to/paulcrinigan/your-web-game-should-keep-running-when-the-network-drops-4obh
