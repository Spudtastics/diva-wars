// Shared-password gate for the hosted site. The starter kit uses real artist names, so the
// hosted copy must stay private (see README > Rights). The password comes from the
// SITE_PASSWORD environment variable and is never stored in the repository.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const COOKIE = 'dw_auth';
const MAX_ATTEMPTS = 10; // per IP per minute

export interface Gate {
  /** True when the request may see the site (or no gate is configured). */
  allowed(req: IncomingMessage): boolean;
  /** Serves the login page / handles POST /login. Call only when allowed() is false. */
  handle(req: IncomingMessage, res: ServerResponse): void;
}

/**
 * password: the shared password, or '' for none.
 * required: when true and no password is set, the site stays locked (fail closed).
 */
export function createGate(password: string, required: boolean): Gate {
  const token = password ? createHmac('sha256', password).update('divawars-session-v1').digest('hex') : '';
  const attempts = new Map<string, { n: number; reset: number }>();

  const same = (a: string, b: string) => {
    const ha = createHash('sha256').update(a).digest();
    const hb = createHash('sha256').update(b).digest();
    return timingSafeEqual(ha, hb);
  };

  const cookieValue = (req: IncomingMessage) => {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === COOKIE) return v.join('=');
    }
    return '';
  };

  const page = (res: ServerResponse, status: number, message: string) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DIVA WARS — private playtest</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 50% 20%,#3a1466,#12051f 70%);color:#f6ecff;font:16px/1.5 system-ui,sans-serif}
form{background:rgba(20,6,40,.85);border:1px solid #f2c75c;border-radius:16px;padding:2rem;width:min(90vw,340px);box-shadow:0 0 30px rgba(57,182,255,.25)}
h1{margin:0 0 .25rem;font:700 1.6rem Georgia,serif;color:#f2c75c}p{margin:.25rem 0 1rem;color:#cdb8ec}
input{width:100%;box-sizing:border-box;padding:.7rem;border-radius:10px;border:1px solid #8fd6ff;background:#1b0b33;color:#fff;font-size:1rem}
button{margin-top:1rem;width:100%;padding:.7rem;border:0;border-radius:10px;background:linear-gradient(180deg,#ffe08a,#c8901f);color:#2a1400;font-weight:700;font-size:1rem;cursor:pointer}
.msg{color:#ffb3b3;min-height:1.5em}
</style></head><body>
<form method="post" action="/login">
<h1>DIVA WARS</h1><p>Private playtest. Enter the password you were given.</p>
<label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" autofocus required>
<div class="msg" role="alert">${message}</div>
<button type="submit">Enter</button>
</form></body></html>`);
  };

  return {
    allowed(req) {
      if (!password) return !required;
      const v = cookieValue(req);
      return v !== '' && same(v, token);
    },
    handle(req, res) {
      if (!password) {
        page(res, 503, 'This site is locked: the owner has not set SITE_PASSWORD yet.');
        return;
      }
      const url = new URL(req.url ?? '/', 'http://x');
      if (req.method !== 'POST' || url.pathname !== '/login') {
        page(res, 401, '');
        return;
      }
      const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
      const now = Date.now();
      const a = attempts.get(ip);
      if (!a || a.reset < now) attempts.set(ip, { n: 1, reset: now + 60_000 });
      else if (++a.n > MAX_ATTEMPTS) {
        page(res, 429, 'Too many attempts. Wait a minute and try again.');
        return;
      }
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        body += chunk;
        if (body.length > 2048) req.destroy();
      });
      req.on('end', () => {
        const given = new URLSearchParams(body).get('password') ?? '';
        if (!same(given, password)) {
          page(res, 401, 'Wrong password.');
          return;
        }
        const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        res.writeHead(303, {
          location: '/',
          'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`,
        }).end();
      });
    },
  };
}
