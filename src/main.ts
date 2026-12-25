import "./style.css";
import { startGame } from "./engine/game";
import { library } from "./data/library";
import { greenhouse } from "./data/greenhouse";
import { observatory } from "./data/observatory";
import { musicroom } from "./data/musicroom";
import { clocktower } from "./data/clocktower";
import { atelier } from "./data/atelier";
import { alchemy } from "./data/alchemy";
import { theater } from "./data/theater";
import { cabin } from "./data/cabin";
import { vault } from "./data/vault";
import { twins } from "./data/twins";
import { treehouse } from "./data/treehouse";
import { train } from "./data/train";
import { postoffice } from "./data/postoffice";
import { lighthouse } from "./data/lighthouse";
import { party } from "./data/party";
import { DIARY } from "./data/diary";
import { endingQuestion, endings, epilogue, secretEnding } from "./data/story";

/** 방은 이 순서대로 열린다. 새 방은 data/ 에 파일을 만들고 여기에 추가. 함께하기 전용(coop) 방은 맨 뒤에 */
startGame(
  [library, greenhouse, observatory, musicroom, clocktower, theater, atelier, alchemy, cabin, vault, treehouse, train, postoffice, lighthouse, party, twins],
  { epilogue, endingQuestion, endings, diary: DIARY, secretEnding }
);

// 홈 화면에 설치·오프라인 플레이 (배포판에서만)
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
