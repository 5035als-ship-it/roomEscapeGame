/**
 * 함께하기(멀티플레이) 통신.
 * 따로 게임 서버를 두지 않고 브라우저끼리 WebRTC 로 직접 잇는다 (PeerJS).
 * 서로를 찾는 데만 PeerJS 의 공개 연결 중개 서버를 쓰고, 게임 데이터는 브라우저 사이로만 오간다.
 *
 * 방을 만든 사람(호스트)이 중심이 되어 손님들의 메시지를 받아 나머지에게 전해준다.
 * 호스트가 창을 닫으면 그 방은 끝난다.
 */
import type { DataConnection, Peer as PeerType } from "peerjs";
import type { StatePatch } from "./sync";
import type { GameState } from "./types";

export interface Player {
  id: string;
  name: string;
  color: string;
  host: boolean;
  /** 보고 있는 방 번호와 벽 */
  room: number;
  scene: string;
}

export type Saves = Record<string, GameState>;

export type NetMsg =
  | { t: "hello"; name: string }
  | { t: "welcome"; you: string; players: Player[]; room: number; saves: Saves }
  | { t: "full" }
  | { t: "players"; players: Player[] }
  /** 진행 상황. patch 가 있으면 달라진 것만 고쳐 넣고, 없거나 reset(↺ 처음부터)이면 state 로 통째로 바꾼다 */
  | { t: "state"; from: string; roomId: string; state: GameState; patch?: StatePatch; reset?: boolean; note?: string }
  | { t: "room"; from: string; index: number }
  | { t: "presence"; from: string; room: number; scene: string }
  | { t: "chat"; from: string; text: string }
  /** 핑: 이 물건 좀 봐! (kind: look 여기 봐 / need 이거 필요해 / done 해결했어) */
  | { t: "ping"; from: string; room: number; scene: string; hotspot: string; kind: string }
  /** 함께 쓰는 단서 수첩 메모 (전체 글) */
  | { t: "memo"; from: string; roomId: string; text: string };

/** 호스트가 보내는 것 말고, 게임 화면이 다루는 메시지 */
export type GameMsg = Extract<NetMsg, { from: string }>;

export interface NetHandlers {
  onMessage(msg: GameMsg): void;
  onPlayers(players: Player[]): void;
  onClosed(reason: string): void;
  /** (호스트) 새 손님에게 보낼 현재 진행 상황 */
  snapshot(): { room: number; saves: Saves };
}

export interface NetSession {
  code: string;
  isHost: boolean;
  selfId: string;
  players: Player[];
  send(msg: GameMsg): void;
  leave(): void;
}

/** 방 순서나 주고받는 내용이 바뀌면 숫자를 올린다 (옛 화면을 열어 둔 친구와 엇갈리지 않게) */
const PREFIX = "h-mansion-escape-v2-";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0/O, 1/I 제외
export const MAX_PLAYERS = 4;
const COLORS = ["#e0b354", "#5fb4e8", "#7cd17c", "#e87f9c"];

export function makeCode() {
  let s = "";
  const r = crypto.getRandomValues(new Uint32Array(6));
  for (const n of r) s += CODE_CHARS[n % CODE_CHARS.length];
  return s;
}

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function cleanName(raw: unknown) {
  const s = String(raw ?? "").replace(/[\u0000-\u001f<>&"']/g, "").trim().slice(0, 12);
  return s || "손님";
}

export function cleanText(raw: unknown, max = 120) {
  return String(raw ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

/** 네트워크에서 받은 메시지 모양 확인 (믿을 수 없는 데이터) */
function isMsg(x: unknown): x is NetMsg {
  if (!x || typeof x !== "object") return false;
  const t = (x as { t?: unknown }).t;
  return typeof t === "string" && ["hello", "welcome", "full", "players", "state", "room", "presence", "chat", "ping", "memo"].includes(t);
}

async function openPeer(id?: string): Promise<PeerType> {
  const { Peer } = await import("peerjs");
  const peer = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 12000);
    peer.once("open", () => {
      clearTimeout(timer);
      resolve();
    });
    peer.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  // 중개 서버와 끊겨도 이미 이어진 친구들과는 계속 놀 수 있다. 새 손님을 받으려면 다시 붙는다
  peer.on("disconnected", () => {
    if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500);
  });
  return peer;
}

/** 방 만들기. 같은 코드가 이미 쓰이는 중이면 에러 (type "unavailable-id") */
export async function hostSession(name: string, code: string, h: NetHandlers): Promise<NetSession> {
  const peer = await openPeer(PREFIX + code);
  const conns = new Map<string, DataConnection>();
  const used = new Set<string>([COLORS[0]]);
  const players: Player[] = [{ id: peer.id, name: cleanName(name), color: COLORS[0], host: true, room: 0, scene: "" }];
  let closed = false;

  const broadcast = (msg: NetMsg, except?: string) => {
    for (const [id, c] of conns) if (id !== except && c.open) c.send(msg);
  };
  const syncPlayers = () => {
    broadcast({ t: "players", players });
    h.onPlayers([...players]);
  };

  peer.on("connection", (conn) => {
    conn.on("data", (raw) => {
      if (!isMsg(raw)) return;
      if (raw.t === "hello") {
        if (conns.has(conn.peer)) return;
        if (players.length >= MAX_PLAYERS) {
          conn.send({ t: "full" });
          setTimeout(() => conn.close(), 500);
          return;
        }
        const color = COLORS.find((c) => !used.has(c)) ?? COLORS[players.length % COLORS.length];
        used.add(color);
        conns.set(conn.peer, conn);
        const snap = h.snapshot();
        players.push({ id: conn.peer, name: cleanName(raw.name), color, host: false, room: snap.room, scene: "" });
        conn.send({ t: "welcome", you: conn.peer, players, ...snap });
        syncPlayers();
        return;
      }
      if (!conns.has(conn.peer) || !("from" in raw)) return;
      const msg = { ...raw, from: conn.peer } as GameMsg; // 보낸 사람은 연결로 확인한다
      if (msg.t === "presence") {
        const p = players.find((x) => x.id === msg.from);
        if (p) Object.assign(p, { room: Number(msg.room) || 0, scene: String(msg.scene).slice(0, 12) });
      }
      broadcast(msg, conn.peer);
      h.onMessage(msg);
    });
    conn.on("close", () => {
      if (!conns.delete(conn.peer)) return;
      const i = players.findIndex((p) => p.id === conn.peer);
      if (i >= 0) {
        used.delete(players[i].color);
        players.splice(i, 1);
      }
      if (!closed) syncPlayers();
    });
  });
  peer.on("error", (err) => console.warn("[함께하기]", err.type, err.message));

  return {
    code,
    isHost: true,
    selfId: peer.id,
    players,
    send(msg) {
      if (msg.t === "presence") Object.assign(players[0], { room: msg.room, scene: msg.scene });
      broadcast({ ...msg, from: peer.id });
    },
    leave() {
      closed = true;
      for (const c of conns.values()) c.close();
      peer.destroy();
    },
  };
}

/** 친구 방에 참가하기 */
export async function joinSession(name: string, code: string, h: NetHandlers): Promise<JoinedSession> {
  const peer = await openPeer();
  let closed = false;
  const fail = (e: unknown) => {
    closed = true;
    peer.destroy();
    throw e;
  };

  const conn = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
  const welcome = await new Promise<Extract<NetMsg, { t: "welcome" }>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("방에 연결하지 못했어요. 코드를 확인하거나 잠시 뒤 다시 시도해 주세요.")), 15000);
    peer.on("error", (err) => {
      if (err.type === "peer-unavailable") {
        clearTimeout(timer);
        reject(new Error("그 코드의 방을 찾을 수 없어요. 방을 만든 친구가 게임을 켜 두었는지 확인하고, 둘 다 화면을 새로고침한 뒤 다시 해 보세요."));
      }
    });
    conn.on("open", () => conn.send({ t: "hello", name: cleanName(name) }));
    conn.on("data", (raw) => {
      if (!isMsg(raw)) return;
      if (raw.t === "full") {
        clearTimeout(timer);
        reject(new Error(`방이 가득 찼어요 (최대 ${MAX_PLAYERS}명).`));
      }
      if (raw.t === "welcome") {
        clearTimeout(timer);
        resolve(raw);
      }
    });
  }).catch(fail);

  const players = welcome.players;
  conn.on("data", (raw) => {
    if (!isMsg(raw) || closed) return;
    if (raw.t === "players") {
      players.splice(0, players.length, ...raw.players);
      h.onPlayers([...players]);
      return;
    }
    if ("from" in raw) {
      if (raw.t === "presence") {
        const p = players.find((x) => x.id === raw.from);
        if (p) Object.assign(p, { room: raw.room, scene: raw.scene });
      }
      h.onMessage(raw);
    }
  });
  conn.on("close", () => {
    if (closed) return;
    closed = true;
    peer.destroy();
    h.onClosed("방을 만든 친구와 연결이 끊겼어요.");
  });

  return Object.assign(
    {
      code,
      isHost: false,
      selfId: welcome.you,
      players,
      send(msg: GameMsg) {
        if (conn.open) conn.send({ ...msg, from: welcome.you });
      },
      leave() {
        closed = true;
        conn.close();
        peer.destroy();
      },
    },
    { welcome }
  );
}

export type JoinedSession = NetSession & { welcome: Extract<NetMsg, { t: "welcome" }> };
