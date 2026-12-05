// Authoritative room server. Holds the real GameState; clients only send intents and only
// ever receive their own projectState view. Runs on plain Node (type stripping) and inside Vite dev.
import type { IncomingMessage, Server } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import cardsJson from '../CARDS.json' with { type: 'json' };
import {
  applyAction, createGame, expandDeck, loadCatalog, projectState,
  type GameState, type PlayerId,
} from '../src/engine/index.ts';
import type { ClientMsg, RoomInfo, ServerMsg } from '../src/net/protocol.ts';

const catalog = loadCatalog(cardsJson);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const MAX_MSGS_PER_SEC = 30;

interface Seat {
  name: string;
  deckId: string;
  token: string;
  socket: WebSocket | null;
  forfeitTimer?: ReturnType<typeof setTimeout>;
}

interface Room {
  code: string;
  seats: Seat[];
  state: GameState | null;
  rematch: Set<PlayerId>;
  games: number;
  cleanupTimer?: ReturnType<typeof setTimeout>;
}

export interface GameServerOptions {
  /** How long a disconnected player may take to come back before forfeiting (proposal: 60 s). */
  graceMs?: number;
  path?: string;
  /** Optional check on the upgrade request (e.g. the site password cookie). Refused sockets get 401. */
  authorize?: (req: IncomingMessage) => boolean;
}

export function attachGameServer(http: Server, opts: GameServerOptions = {}) {
  const graceMs = opts.graceMs ?? 60_000;
  const path = opts.path ?? '/ws';
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

  http.on('upgrade', (req, socket, head) => {
    // Other upgrade requests (e.g. Vite's HMR socket) are left to their own handlers.
    if (new URL(req.url ?? '/', 'http://x').pathname !== path) return;
    if (opts.authorize && !opts.authorize(req)) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const send = (ws: WebSocket | null, m: ServerMsg) => {
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
  };

  const roomInfo = (r: Room): RoomInfo => ({
    code: r.code,
    players: r.seats.map((s) => ({ name: s.name, connected: s.socket !== null })),
    started: r.state !== null,
    rematch: [...r.rematch],
    graceMs,
  });
  const broadcastRoom = (r: Room) => r.seats.forEach((s) => send(s.socket, { t: 'room', room: roomInfo(r) }));
  const sendState = (r: Room, seat: PlayerId) =>
    r.state && send(r.seats[seat].socket, { t: 'state', view: projectState(r.state, seat) });
  const broadcastState = (r: Room) => r.seats.forEach((_, i) => sendState(r, i as PlayerId));

  function newCode(): string {
    for (;;) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!rooms.has(code)) return code;
    }
  }

  function startGame(r: Room) {
    const [a, b] = r.seats;
    const deck = (s: Seat) => expandDeck(catalog.decks.find((d) => d.id === s.deckId)!);
    r.state = createGame({
      seed: randomInt(2 ** 32), // stays on the server; projections zero the RNG state
      matchId: `${r.code}-${++r.games}`,
      decks: [deck(a), deck(b)],
      names: [a.name, b.name],
      catalog: catalog.cards,
    });
    r.rematch.clear();
    broadcastState(r);
    broadcastRoom(r);
  }

  function concedeFor(r: Room, seat: PlayerId) {
    if (!r.state || r.state.outcome) return;
    r.state = applyAction(r.state, { actor: seat, action: { type: 'concede' } }).state;
    broadcastState(r);
  }

  function deleteRoom(r: Room) {
    r.seats.forEach((s) => clearTimeout(s.forfeitTimer));
    clearTimeout(r.cleanupTimer);
    rooms.delete(r.code);
  }

  /** Called whenever a seat loses its socket. */
  function onSeatGone(r: Room, seat: PlayerId) {
    const s = r.seats[seat];
    if (r.state && !r.state.outcome) {
      clearTimeout(s.forfeitTimer);
      s.forfeitTimer = setTimeout(() => s.socket === null && concedeFor(r, seat), graceMs);
    }
    if (r.seats.every((x) => x.socket === null)) {
      clearTimeout(r.cleanupTimer);
      r.cleanupTimer = setTimeout(() => deleteRoom(r), graceMs);
    }
    broadcastRoom(r);
  }

  const cleanName = (raw: unknown) =>
    (typeof raw === 'string' ? raw : '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) || 'Player';
  const validDeck = (id: unknown) => typeof id === 'string' && catalog.decks.some((d) => d.id === id);

  wss.on('connection', (ws) => {
    let room: Room | null = null;
    let seat: PlayerId | null = null;
    let windowStart = Date.now();
    let count = 0;
    const error = (message: string, fatal = false) => send(ws, { t: 'error', message, fatal });

    const bind = (r: Room, s: PlayerId) => {
      room = r;
      seat = s;
      const st = r.seats[s];
      if (st.socket && st.socket !== ws) st.socket.close(4000, 'Replaced by a newer connection');
      st.socket = ws;
      clearTimeout(st.forfeitTimer);
      clearTimeout(r.cleanupTimer);
      send(ws, { t: 'joined', code: r.code, seat: s, token: st.token });
    };

    const unbind = () => {
      if (!room || seat === null) return;
      const r = room, s = seat;
      room = null;
      seat = null;
      if (r.seats[s].socket === ws) {
        r.seats[s].socket = null;
        onSeatGone(r, s);
      }
    };

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > 1000) [windowStart, count] = [now, 0];
      if (++count > MAX_MSGS_PER_SEC) return error('Too many messages — slow down.');
      let msg: ClientMsg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return error('Malformed message.');
      }
      if (!msg || typeof msg !== 'object') return error('Malformed message.');

      switch (msg.t) {
        case 'create': {
          if (room) return error('You are already in a room.');
          if (!validDeck(msg.deckId)) return error('Unknown deck.');
          const r: Room = { code: newCode(), seats: [], state: null, rematch: new Set(), games: 0 };
          r.seats.push({ name: cleanName(msg.name), deckId: msg.deckId, token: randomUUID(), socket: null });
          rooms.set(r.code, r);
          bind(r, 0);
          return broadcastRoom(r);
        }
        case 'join': {
          if (room) return error('You are already in a room.');
          const r = rooms.get(String(msg.code ?? '').trim().toUpperCase());
          if (!r) return error('No room with that code. Check it and try again.');
          if (r.seats.length >= 2) return error('That room is already full.');
          if (!validDeck(msg.deckId)) return error('Unknown deck.');
          let name = cleanName(msg.name);
          if (name === r.seats[0].name) name = `${name.slice(0, 16)} (2)`;
          r.seats.push({ name, deckId: msg.deckId, token: randomUUID(), socket: null });
          bind(r, 1);
          return startGame(r);
        }
        case 'resume': {
          const r = rooms.get(String(msg.code ?? ''));
          const s = r ? r.seats.findIndex((x) => x.token !== '' && x.token === msg.token) : -1;
          if (!r || s < 0) return error('That duel has ended or expired.', true);
          if (room && room !== r) unbind();
          bind(r, s as PlayerId);
          broadcastRoom(r);
          return sendState(r, s as PlayerId);
        }
        case 'action': {
          if (!room || seat === null || !room.state) return error('No duel in progress.');
          const res = applyAction(room.state, { actor: seat, action: msg.action, expectedRevision: msg.expectedRevision });
          if (!res.ok) {
            error(res.error);
            return sendState(room, seat); // resync the client
          }
          room.state = res.state;
          return broadcastState(room);
        }
        case 'rematch': {
          if (!room || seat === null || !room.state?.outcome) return error('No finished duel to rematch.');
          room.rematch.add(seat);
          if (room.rematch.size === 2) return startGame(room);
          return broadcastRoom(room);
        }
        case 'leave': {
          if (!room || seat === null) return;
          const r = room, s = seat;
          concedeFor(r, s);
          r.seats[s].token = ''; // a seat that left cannot be resumed
          unbind();
          if (!r.state || r.seats.every((x) => x.token === '')) deleteRoom(r);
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
