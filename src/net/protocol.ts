// Wire protocol between browser and game server (JSON over WebSocket at /ws). Shared by both sides.
import type { Action, GameState, PlayerId } from '../engine/index.ts';

export type ClientMsg =
  | { t: 'create'; name: string; deckId: string }
  | { t: 'join'; code: string; name: string; deckId: string }
  | { t: 'resume'; code: string; token: string }
  | { t: 'action'; action: Action; expectedRevision: number }
  | { t: 'rematch' }
  | { t: 'leave' };

export interface RoomInfo {
  code: string;
  players: { name: string; connected: boolean }[];
  started: boolean;
  rematch: PlayerId[];
  graceMs: number;
}

export type ServerMsg =
  | { t: 'joined'; code: string; seat: PlayerId; token: string }
  /** Always the receiving player's own projection, never the full state. */
  | { t: 'state'; view: GameState }
  | { t: 'room'; room: RoomInfo }
  /** fatal: the session is gone (room not found / expired); the client returns to the lobby. */
  | { t: 'error'; message: string; fatal?: boolean };
