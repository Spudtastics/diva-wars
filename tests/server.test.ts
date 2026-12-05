import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { attachGameServer } from '../server/game-server.ts';
import { chooseAction, HIDDEN, type GameState, type PlayerId } from '../src/engine';
import type { ClientMsg, ServerMsg } from '../src/net/protocol';

let http: Server;
let game: ReturnType<typeof attachGameServer>;
let url: string;
const GRACE = 150;

beforeEach(async () => {
  http = createServer();
  game = attachGameServer(http, { graceMs: GRACE });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`;
});
afterEach(async () => {
  game.close();
  await new Promise((r) => http.close(r));
});

/** Test client that records every message and lets tests await specific ones. */
class Client {
  ws: WebSocket;
  msgs: ServerMsg[] = [];
  raw: string[] = [];
  private waiters: { pred: (m: ServerMsg) => boolean; resolve: (m: ServerMsg) => void; from: number }[] = [];
  constructor() {
    this.ws = new WebSocket(url);
    this.ws.on('message', (d) => {
      this.raw.push(String(d));
      const m = JSON.parse(String(d)) as ServerMsg;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => (w.pred(m) ? (w.resolve(m), false) : true));
    });
  }
  open() { return new Promise((r) => this.ws.once('open', r)); }
  send(m: ClientMsg | Record<string, unknown>) { this.ws.send(JSON.stringify(m)); }
  /** Resolves with the next message (after this call) matching pred. */
  next<T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true) {
    return new Promise<Extract<ServerMsg, { t: T }>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${t}`)), 2000);
      this.waiters.push({ pred: (m) => m.t === t && pred(m as never), resolve: (m) => { clearTimeout(timer); resolve(m as never); }, from: this.msgs.length });
    });
  }
  lastView(): GameState {
    return (this.msgs.filter((m) => m.t === 'state').at(-1) as Extract<ServerMsg, { t: 'state' }>).view;
  }
  close() { this.ws.close(); }
}

async function pair() {
  const a = new Client(), b = new Client();
  await Promise.all([a.open(), b.open()]);
  const joinedA = a.next('joined');
  a.send({ t: 'create', name: 'Ann', deckId: 'SBX-DECK-A' });
  const { code, token: tokenA } = await joinedA;
  const [sa, sb, jb] = [a.next('state'), b.next('state'), b.next('joined')];
  b.send({ t: 'join', code: code.toLowerCase(), name: 'Ben', deckId: 'SBX-DECK-B' });
  const [va, vb, joinedB] = await Promise.all([sa, sb, jb]);
  return { a, b, code, tokenA, tokenB: joinedB.token, va: va.view, vb: vb.view };
}

const actorOf = (v: GameState): PlayerId => (v.pending ? v.pending.player : v.activePlayer);

describe('online room server', () => {
  it('creates a room code and starts the duel when the second player joins', async () => {
    const { code, va, vb, a, b } = await pair();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(va.players.map((p) => p.name)).toEqual(['Ann', 'Ben']);
    expect(va.revision).toBe(0);
    expect(vb.matchId).toBe(`${code}-1`);
    a.close(); b.close();
  });

  it('never sends a player the opponent hand, any deck contents or the RNG seed', async () => {
    const { a, b } = await pair();
    expect(b.lastView().revision).toBe(0);
    // Play a few turns through the server with the AI on both sides.
    for (let i = 0; i < 25; i++) {
      const v = a.lastView();
      if (v.outcome) break;
      const who = actorOf(v) === 0 ? a : b;
      const myView = who.lastView();
      const action = chooseAction(myView, actorOf(v))!;
      const updates = [a, b].map((c) => c.next('state', (m) => m.view.revision > v.revision));
      who.send({ t: 'action', action, expectedRevision: myView.revision });
      await Promise.all(updates);
    }
    for (const [c, seat] of [[a, 0], [b, 1]] as const) {
      for (const m of c.msgs.filter((x): x is Extract<ServerMsg, { t: 'state' }> => x.t === 'state')) {
        const v = m.view;
        expect(v.rng).toBe(0);
        for (const iid of v.players[1 - seat].hand) expect(v.cards[iid].defId).toBe(HIDDEN);
        expect(v.players.every((p) => p.deck.every((x) => x === HIDDEN))).toBe(true);
        expect(JSON.stringify(v)).not.toContain('"private"');
      }
    }
    a.close(); b.close();
  });

  it('rejects actions from the wrong seat, stale revisions and junk, and resyncs', async () => {
    const { a, b, va } = await pair();
    const [idle, active] = va.activePlayer === 0 ? [b, a] : [a, b];
    let err = idle.next('error');
    idle.send({ t: 'action', action: { type: 'endTurn' }, expectedRevision: 0 });
    expect((await err).message).toMatch(/Illegal/);

    err = active.next('error');
    active.send({ t: 'action', action: { type: 'endTurn' }, expectedRevision: 99 });
    expect((await err).message).toMatch(/Stale/);

    err = active.next('error');
    active.send({ t: 'action', action: 'drop table', expectedRevision: 0 });
    expect((await err).message).toMatch(/Illegal|Malformed/);

    err = active.next('error');
    active.ws.send('not json');
    expect((await err).message).toMatch(/Malformed/);

    const ok = idle.next('state', (m) => m.view.revision === 1);
    active.send({ t: 'action', action: { type: 'endTurn' }, expectedRevision: 0 });
    expect((await ok).view.activePlayer).toBe(va.activePlayer === 0 ? 1 : 0);
    a.close(); b.close();
  });

  it('refuses unknown or full rooms', async () => {
    const { a, b, code } = await pair();
    const c = new Client();
    await c.open();
    let err = c.next('error');
    c.send({ t: 'join', code: 'ZZZZZZ', name: 'X', deckId: 'SBX-DECK-A' });
    expect((await err).message).toMatch(/No room/);
    err = c.next('error');
    c.send({ t: 'join', code, name: 'X', deckId: 'SBX-DECK-A' });
    expect((await err).message).toMatch(/full/);
    a.close(); b.close(); c.close();
  });

  it('lets a disconnected player resume with their token', async () => {
    const { a, b, code, tokenA } = await pair();
    const notice = b.next('room', (m) => !m.room.players[0].connected);
    a.close();
    await notice;
    const a2 = new Client();
    await a2.open();
    const [st, back] = [a2.next('state'), b.next('room', (m) => m.room.players[0].connected)];
    a2.send({ t: 'resume', code, token: tokenA });
    expect((await st).view.players[0].name).toBe('Ann');
    await back;
    let err = a2.next('error');
    a2.send({ t: 'resume', code, token: 'forged' });
    expect((await err).fatal).toBe(true);
    a2.close(); b.close();
  });

  it('forfeits a player who does not return within the grace period', async () => {
    const { a, b } = await pair();
    const over = b.next('state', (m) => m.view.outcome !== null);
    a.close();
    expect((await over).view.outcome).toEqual({ winner: 1, reason: 'concede' });
    b.close();
  });

  it('leaving concedes, and a finished duel can be rematched by both players', async () => {
    const { a, b } = await pair();
    const over = a.next('state', (m) => m.view.outcome !== null);
    b.send({ t: 'action', action: { type: 'concede' }, expectedRevision: b.lastView().revision });
    expect((await over).view.outcome?.winner).toBe(0);
    const asked = b.next('room', (m) => m.room.rematch.length === 1);
    a.send({ t: 'rematch' });
    await asked;
    const fresh = a.next('state', (m) => m.view.outcome === null);
    b.send({ t: 'rematch' });
    expect((await fresh).view.matchId).toMatch(/-2$/);

    const done = a.next('state', (m) => m.view.outcome !== null);
    b.send({ t: 'leave' });
    expect((await done).view.outcome).toEqual({ winner: 0, reason: 'concede' });
    a.close(); b.close();
  });
});
