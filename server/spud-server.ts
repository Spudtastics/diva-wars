// Spudtastics online rooms (separate from Diva Wars). The server runs the same rules file the
// browser game uses (public/spudtastics/game/engine.js), holds the real match, flips the coin
// and checks every move. Clients only send intents. Spudtastics has no hidden information, so
// both players receive the full match state.
import type { IncomingMessage, Server } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { WebSocketServer, type WebSocket } from 'ws';

const GAME_DIR = new URL('../public/spudtastics/', import.meta.url);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const ARENAS = 5;
const INTENTS = new Set(['SELECT_ACTIVE', 'SWITCH', 'ABILITY', 'ATTACK', 'REACT', 'REPLACE', 'END_TURN',
  'CONCEDE', 'OFFER_DRAW', 'ACCEPT_DRAW', 'DECLINE_DRAW']);

type Seat = 0 | 1;
type Intent = { type: string; slot?: number; target?: number; boost?: boolean; use?: boolean };
interface Match { phase: string; result: unknown }
interface SpudEngine {
  newGame(data: unknown, teams: { name: string; ids: string[] }[], names: string[], first: Seat): Match;
  act(s: Match, p: Seat, intent: Intent): { ok: boolean; error?: string };
}

// engine.js is a plain browser script; run it in a sandbox, where it defines `Spud`.
function loadEngine(): SpudEngine {
  const sandbox: { Spud?: SpudEngine } = {};
  runInNewContext(readFileSync(new URL('game/engine.js', GAME_DIR), 'utf8'), sandbox);
  if (!sandbox.Spud) throw new Error('Spudtastics engine did not load');
  return sandbox.Spud;
}

interface Player { name: string; deck: string[] | null; token: string; socket: WebSocket | null; forfeitTimer?: ReturnType<typeof setTimeout> }
interface Room {
  code: string;
  arena: number;
  seats: [Player | null, Player | null]; // index = team: 0 Mash Attack, 1 Spud Defenders
  state: Match | null;
  rev: number;
  rematch: Set<Seat>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
}

export interface SpudServerOptions {
  graceMs?: number;
  /** Flood limit per connection (default 20 messages a second). */
  maxMsgsPerSec?: number;
  path?: string;
  authorize?: (req: IncomingMessage) => boolean;
}

/** Keeps only the fields an intent may carry, with the right types; anything else becomes undefined. */
function cleanIntent(raw: unknown): Intent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.type !== 'string' || !INTENTS.has(r.type)) return null;
  const int = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 8 ? (v as number) : undefined);
  return { type: r.type, slot: int(r.slot), target: int(r.target), boost: r.boost === true, use: r.use === true };
}

export function attachSpudServer(http: Server, opts: SpudServerOptions = {}) {
  const graceMs = opts.graceMs ?? 60_000;
  const path = opts.path ?? '/ws/spudtastics';
  const maxMsgs = opts.maxMsgsPerSec ?? 20;
  const Spud = loadEngine();
  const data = JSON.parse(readFileSync(new URL('data/characters.json', GAME_DIR), 'utf8'));
  const TEAMS = ['Mash Attack', 'Spud Defenders'].map((name) => ({ name, ids: data.starterTeams[name] as string[] }));
  const IDS = new Set<string>(data.characters.map((c: { id: string }) => c.id));
  /** A custom deck: exactly 4 different known Spuds, else null (play the starter team). */
  const cleanDeck = (raw: unknown): string[] | null =>
    Array.isArray(raw) && raw.length === 4 && raw.every((id) => typeof id === 'string' && IDS.has(id)) && new Set(raw).size === 4
      ? [...raw] : null;
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });

  http.on('upgrade', (req, socket, head) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== path) return;
    if (opts.authorize && !opts.authorize(req)) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const send = (ws: WebSocket | null, m: object) => {
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
  };
  const each = (r: Room, fn: (p: Player, seat: Seat) => void) =>
    r.seats.forEach((p, i) => p && fn(p, i as Seat));
  const roomInfo = (r: Room) => ({
    code: r.code, arena: r.arena, started: r.state !== null, rematch: [...r.rematch],
    players: r.seats.map((p) => p && { name: p.name, connected: p.socket !== null }),
  });
  const broadcastRoom = (r: Room) => each(r, (p) => send(p.socket, { t: 'room', room: roomInfo(r) }));
  const sendState = (r: Room, p: Player) => r.state && send(p.socket, { t: 'state', state: r.state, rev: r.rev });
  const broadcastState = (r: Room) => each(r, (p) => sendState(r, p));

  function newCode(): string {
    for (;;) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!rooms.has(code)) return code;
    }
  }

  function startGame(r: Room) {
    const teams = TEAMS.map((t, i) => ({ name: t.name, ids: r.seats[i]!.deck ?? t.ids }));
    r.state = Spud.newGame(data, teams, r.seats.map((p) => p!.name), randomInt(2) as Seat); // server coin flip
    r.rev = 0;
    r.rematch.clear();
    broadcastRoom(r); // room first, so clients know the arena before the board opens
    broadcastState(r);
  }

  function concedeFor(r: Room, seat: Seat) {
    if (!r.state || r.state.phase === 'over') return;
    Spud.act(r.state, seat, { type: 'CONCEDE' });
    r.rev++;
    broadcastState(r);
  }

  function deleteRoom(r: Room) {
    each(r, (p) => clearTimeout(p.forfeitTimer));
    clearTimeout(r.cleanupTimer);
    rooms.delete(r.code);
  }

  function onSeatGone(r: Room, seat: Seat) {
    const p = r.seats[seat]!;
    if (r.state && r.state.phase !== 'over') {
      clearTimeout(p.forfeitTimer);
      p.forfeitTimer = setTimeout(() => p.socket === null && concedeFor(r, seat), graceMs);
    }
    if (r.seats.every((x) => !x || x.socket === null)) {
      clearTimeout(r.cleanupTimer);
      r.cleanupTimer = setTimeout(() => deleteRoom(r), graceMs);
    }
    broadcastRoom(r);
  }

  const cleanName = (raw: unknown) =>
    (typeof raw === 'string' ? raw : '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) || 'Player';

  wss.on('connection', (ws) => {
    let room: Room | null = null;
    let seat: Seat | null = null;
    let windowStart = Date.now();
    let count = 0;
    const error = (message: string, fatal = false) => send(ws, { t: 'error', message, fatal });

    const bind = (r: Room, s: Seat) => {
      room = r;
      seat = s;
      const p = r.seats[s]!;
      if (p.socket && p.socket !== ws) p.socket.close(4000, 'Replaced by a newer connection');
      p.socket = ws;
      clearTimeout(p.forfeitTimer);
      clearTimeout(r.cleanupTimer);
      send(ws, { t: 'joined', code: r.code, seat: s, token: p.token });
    };

    const unbind = () => {
      if (!room || seat === null) return;
      const r = room, s = seat;
      room = null;
      seat = null;
      if (r.seats[s]?.socket === ws) {
        r.seats[s]!.socket = null;
        onSeatGone(r, s);
      }
    };

    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - windowStart > 1000) [windowStart, count] = [now, 0];
      if (++count > maxMsgs) return error('Too many messages — slow down.');
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return error('Malformed message.');
      }
      if (!msg || typeof msg !== 'object') return error('Malformed message.');

      switch (msg.t) {
        case 'create': {
          if (room) return error('You are already in a room.');
          const team: Seat = msg.team === 1 ? 1 : 0;
          const arena = Number.isInteger(msg.arena) && (msg.arena as number) >= 0 && (msg.arena as number) < ARENAS ? (msg.arena as number) : 0;
          const r: Room = { code: newCode(), arena, seats: [null, null], state: null, rev: 0, rematch: new Set() };
          r.seats[team] = { name: cleanName(msg.name), deck: cleanDeck(msg.deck), token: randomUUID(), socket: null };
          rooms.set(r.code, r);
          bind(r, team);
          return broadcastRoom(r);
        }
        case 'join': {
          if (room) return error('You are already in a room.');
          const r = rooms.get(String(msg.code ?? '').trim().toUpperCase());
          if (!r) return error('No room with that code. Check it and try again.');
          const free = r.seats.findIndex((p) => p === null);
          if (free < 0) return error('That room is already full.');
          const other = r.seats[1 - free]!;
          let name = cleanName(msg.name);
          if (name === other.name) name = `${name.slice(0, 16)} (2)`;
          r.seats[free] = { name, deck: cleanDeck(msg.deck), token: randomUUID(), socket: null };
          bind(r, free as Seat);
          return startGame(r);
        }
        case 'resume': {
          const r = rooms.get(String(msg.code ?? ''));
          const s = r ? r.seats.findIndex((p) => p !== null && p.token !== '' && p.token === msg.token) : -1;
          if (!r || s < 0) return error('That match has ended or expired.', true);
          if (room && room !== r) unbind();
          bind(r, s as Seat);
          broadcastRoom(r);
          return sendState(r, r.seats[s]!);
        }
        case 'act': {
          if (!room || seat === null || !room.state) return error('No match in progress.');
          const p = room.seats[seat]!;
          if (msg.rev !== room.rev) {
            error('That move was out of date — the board has been refreshed.');
            return sendState(room, p);
          }
          const intent = cleanIntent(msg.intent);
          if (!intent) return error('Unknown move.');
          const res = Spud.act(room.state, seat, intent);
          if (!res.ok) {
            error(res.error ?? 'That move is not allowed.');
            return sendState(room, p);
          }
          room.rev++;
          return broadcastState(room);
        }
        case 'rematch': {
          if (!room || seat === null || room.state?.phase !== 'over') return error('No finished match to rematch.');
          room.rematch.add(seat);
          if (room.rematch.size === 2) return startGame(room);
          return broadcastRoom(room);
        }
        case 'leave': {
          if (!room || seat === null) return;
          const r = room, s = seat;
          concedeFor(r, s);
          r.seats[s]!.token = ''; // a player who left cannot resume
          unbind();
          if (!r.state || r.seats.every((p) => !p || p.token === '')) deleteRoom(r);
          return;
        }
        default:
          return error('Unknown message.');
      }
    });

    ws.on('close', unbind);
  });

  return {
    rooms,
    close() {
      for (const r of rooms.values()) deleteRoom(r);
      for (const c of wss.clients) c.terminate();
      wss.close();
    },
  };
}
