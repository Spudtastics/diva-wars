import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { attachSpudServer } from '../server/spud-server.ts';

// The browser engine, loaded the same way the server loads it, for its computer player.
const sandbox: { Spud?: { chooseAction(s: unknown, p: number): Record<string, unknown> } } = {};
runInNewContext(readFileSync(new URL('../public/spudtastics/game/engine.js', import.meta.url), 'utf8'), sandbox);
const Spud = sandbox.Spud!;

type Msg = { t: string; [k: string]: any };
let http: Server;
let spud: ReturnType<typeof attachSpudServer>;
let url: string;
const GRACE = 150;

beforeEach(async () => {
  http = createServer();
  spud = attachSpudServer(http, { graceMs: GRACE, maxMsgsPerSec: 10_000 });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws/spudtastics`;
});
afterEach(async () => {
  spud.close();
  await new Promise((r) => http.close(r));
});

class Client {
  ws: WebSocket;
  msgs: Msg[] = [];
  private waiters: { pred: (m: Msg) => boolean; resolve: (m: Msg) => void }[] = [];
  constructor() {
    this.ws = new WebSocket(url);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as Msg;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => (w.pred(m) ? (w.resolve(m), false) : true));
    });
  }
  open() { return new Promise((r) => this.ws.once('open', r)); }
  send(m: unknown) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  next(t: string, pred: (m: Msg) => boolean = () => true) {
    return new Promise<Msg>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${t}`)), 2000);
      this.waiters.push({ pred: (m) => m.t === t && pred(m), resolve: (m) => { clearTimeout(timer); resolve(m); } });
    });
  }
  last() { return this.msgs.filter((m) => m.t === 'state').at(-1)!; }
  close() { this.ws.close(); }
}

/** Ann creates a room playing Spud Defenders (team 1); Ben joins. */
async function pair() {
  const a = new Client(), b = new Client();
  await Promise.all([a.open(), b.open()]);
  const joinedA = a.next('joined');
  a.send({ t: 'create', name: 'Ann', team: 1, arena: 2 });
  const { code, token } = await joinedA;
  const [sa, sb, jb] = [a.next('state'), b.next('state'), b.next('joined')];
  b.send({ t: 'join', code: code.toLowerCase(), name: 'Ben' });
  const [va, , joinedB] = await Promise.all([sa, sb, jb]);
  return { a, b, code, tokenA: token, seatB: joinedB.seat, state: va.state };
}

const controller = (s: any): number =>
  s.phase === 'setup' ? (s.players[s.first].active === null ? s.first : 1 - s.first)
    : s.pending ? s.pending.player : s.drawOffer !== null ? 1 - s.drawOffer : s.turn;

async function playOut(a: Client, b: Client, seatOfA: number) {
  for (let i = 0; i < 400; i++) {
    const { state, rev } = a.last();
    if (state.phase === 'over') return state;
    const p = controller(state);
    const who = p === seatOfA ? a : b;
    const updates = [a, b].map((c) => c.next('state', (m) => m.rev > rev));
    who.send({ t: 'act', intent: Spud.chooseAction(state, p), rev });
    await Promise.all(updates);
  }
  throw new Error('match did not finish');
}

describe('Spudtastics online rooms', () => {
  it('creates a code, seats the creator on the chosen team and starts when the second player joins', async () => {
    const { code, state, seatB, a, b } = await pair();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(seatB).toBe(0);
    expect(state.players.map((p: any) => `${p.name}/${p.team}`)).toEqual(['Ben/Mash Attack', 'Ann/Spud Defenders']);
    expect(state.phase).toBe('setup');
    expect((a.msgs.find((m) => m.t === 'room') as Msg).room.arena).toBe(2);
    a.close(); b.close();
  });

  it('plays a whole match through the server, then a rematch starts fresh', async () => {
    const { a, b } = await pair();
    const end = await playOut(a, b, 1);
    expect(end.result).toBeTruthy();
    expect(b.last().state.result).toEqual(end.result);
    const fresh = [a.next('state', (m) => m.rev === 0), b.next('state', (m) => m.rev === 0)];
    a.send({ t: 'rematch' }); b.send({ t: 'rematch' });
    const [ra] = await Promise.all(fresh);
    expect(ra.state.phase).toBe('setup');
    expect(ra.state.players.every((p: any) => p.hearts === 10 && p.spuds.every((s: any) => !s.used && s.hp === s.max))).toBe(true);
    a.close(); b.close();
  });

  it('rejects moves out of turn, stale or duplicate moves, junk and malformed messages', async () => {
    const { a, b, state } = await pair();
    const [mover, idle] = state.first === 1 ? [a, b] : [b, a]; // Ben is seat 0, Ann seat 1
    let err: Promise<Msg>;

    err = mover.next('error');
    mover.send({ t: 'act', intent: { type: 'SELECT_ACTIVE', slot: '__proto__' }, rev: 0 });
    expect((await err).message).toMatch(/No such Spud/);

    err = mover.next('error');
    mover.send({ t: 'act', intent: { type: 'DROP_TABLE' }, rev: 0 });
    expect((await err).message).toMatch(/Unknown move/);

    err = mover.next('error');
    mover.send('not json');
    expect((await err).message).toMatch(/Malformed/);

    let ok = idle.next('state', (m) => m.rev === 1);
    mover.send({ t: 'act', intent: { type: 'SELECT_ACTIVE', slot: 0 }, rev: 0 });
    await ok;
    err = mover.next('error');
    mover.send({ t: 'act', intent: { type: 'SELECT_ACTIVE', slot: 0 }, rev: 0 }); // duplicate of the same move
    expect((await err).message).toMatch(/out of date/);

    ok = mover.next('state', (m) => m.rev === 2);
    idle.send({ t: 'act', intent: { type: 'SELECT_ACTIVE', slot: 0 }, rev: 1 });
    await ok;
    err = idle.next('error');
    idle.send({ t: 'act', intent: { type: 'END_TURN' }, rev: 2 }); // the first player is on turn
    expect((await err).message).toMatch(/Not your turn/);
    a.close(); b.close();
  });

  it('uses a valid custom deck and ignores a bad one', async () => {
    const a = new Client(), b = new Client();
    await Promise.all([a.open(), b.open()]);
    const joined = a.next('joined');
    a.send({ t: 'create', name: 'Ann', team: 1, arena: 0, deck: ['SP01-024', 'SP01-023', 'SP01-022', 'SP01-021'] });
    const { code } = await joined;
    const st = b.next('state');
    b.send({ t: 'join', code, name: 'Ben', deck: ['SP01-001', 'SP01-001', 'SP01-002', 'NOPE'] });
    const { state } = await st;
    expect(state.players[1].spuds.map((s: any) => s.id)).toEqual(['SP01-024', 'SP01-023', 'SP01-022', 'SP01-021']);
    expect(state.players[0].spuds.map((s: any) => s.id)).toEqual(['SP01-001', 'SP01-003', 'SP01-012', 'SP01-016']);
    a.close(); b.close();
  });

  it('refuses unknown and full rooms', async () => {
    const { a, b, code } = await pair();
    const c = new Client();
    await c.open();
    let err = c.next('error');
    c.send({ t: 'join', code: 'ZZZZZZ', name: 'X' });
    expect((await err).message).toMatch(/No room/);
    err = c.next('error');
    c.send({ t: 'join', code, name: 'X' });
    expect((await err).message).toMatch(/full/);
    a.close(); b.close(); c.close();
  });

  it('a reconnecting player gets the same match back; one who stays away forfeits', async () => {
    const { a, b, code, tokenA } = await pair();
    const before = a.last();
    a.close();
    const a2 = new Client();
    await a2.open();
    const back = a2.next('state');
    a2.send({ t: 'resume', code, token: tokenA });
    expect((await back).state).toEqual(before.state);

    const over = b.next('state', (m) => m.state.phase === 'over');
    a2.close();
    const end = (await over).state;
    expect(end.result).toEqual({ winner: 0, reason: 'concession' });
    b.close();
  });
});
