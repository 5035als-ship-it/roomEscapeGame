import "./style.css";
import { startGame } from "./engine/game";
import { library } from "./data/library";
import { greenhouse } from "./data/greenhouse";
import { observatory } from "./data/observatory";
import { musicroom } from "./data/musicroom";
import { clocktower } from "./data/clocktower";
import { atelier } from "./data/atelier";
import { alchemy } from "./data/alchemy";
import { cellar } from "./data/cellar";
import { cabin } from "./data/cabin";
import { vault } from "./data/vault";
import { twins } from "./data/twins";
import { epilogue } from "./data/story";

/** 방은 이 순서대로 열린다. 새 방은 data/ 에 파일을 만들고 여기에 추가. 함께하기 전용(coop) 방은 맨 뒤에 */
startGame([library, greenhouse, observatory, musicroom, clocktower, cellar, atelier, alchemy, cabin, vault, twins], { epilogue });
