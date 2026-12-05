import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createGate } from '../server/auth.ts';
import { attachGameServer } from '../server/game-server.ts';

let server: Server | null = null;
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

async function start(password: string, required: boolean) {
  const gate = createGate(password, required);
  server = createServer((req, res) => (gate.allowed(req) ? res.end('GAME') : gate.handle(req, res)));
  attachGameServer(server, { authorize: (req) => gate.allowed(req) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return `127.0.0.1:${(server!.address() as AddressInfo).port}`;
}

const login = (host: string, password: string) =>
  fetch(`http://${host}/login`, { method: 'POST', body: new URLSearchParams({ password }), redirect: 'manual' });

const wsOpens = (host: string, cookie?: string) =>
  new Promise<boolean>((resolve) => {
    const ws = new WebSocket(`ws://${host}/ws`, { headers: cookie ? { cookie } : {} });
    ws.on('open', () => (ws.close(), resolve(true)));
    ws.on('error', () => resolve(false));
  });

describe('site password gate', () => {
  it('is open when no password is set and none is required (local play)', async () => {
    const host = await start('', false);
    expect(await (await fetch(`http://${host}/`)).text()).toBe('GAME');
    expect(await wsOpens(host)).toBe(true);
  });

  it('fails closed when required but no password is configured', async () => {
    const host = await start('', true);
    const res = await fetch(`http://${host}/`);
    expect(res.status).toBe(503);
    expect(await wsOpens(host)).toBe(false);
  });

  it('blocks the page and the game socket until the right password is given', async () => {
    const host = await start('crown', true);
    const page = await fetch(`http://${host}/`);
    expect(page.status).toBe(401);
    expect(await page.text()).not.toContain('GAME');
    expect(await wsOpens(host)).toBe(false);

    expect((await login(host, 'nope')).status).toBe(401);
    const ok = await login(host, 'crown');
    expect(ok.status).toBe(303);
    const cookie = ok.headers.get('set-cookie')!.split(';')[0];
    expect(cookie).not.toContain('crown');
    expect(await (await fetch(`http://${host}/`, { headers: { cookie } })).text()).toBe('GAME');
    expect(await wsOpens(host, cookie)).toBe(true);
    expect(await wsOpens(host, 'dw_auth=forged')).toBe(false);
  });

  it('limits password guesses', async () => {
    const host = await start('crown', true);
    for (let i = 0; i < 10; i++) await login(host, 'guess');
    expect((await login(host, 'crown')).status).toBe(429);
  });
});
