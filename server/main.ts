// Production entry: serves the built client (dist/) and the game WebSocket on one port.
// Usage: npm run build && npm start   (PORT env var, default 8787)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGate } from './auth.ts';
import { attachGameServer } from './game-server.ts';
import { attachSpudServer } from './spud-server.ts';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

// Optional: the site is open unless SITE_PASSWORD is set.
const gate = createGate(process.env.SITE_PASSWORD ?? '', false);

const server = createServer(async (req, res) => {
  if (!gate.allowed(req)) {
    gate.handle(req, res);
    return;
  }
  let file: string;
  try {
    const rel = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/^[/\\]+/, '');
    file = join(dist, rel || 'index.html');
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!file.startsWith(dist.endsWith(sep) ? dist : dist + sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    // Safari only plays audio from servers that answer byte-range requests.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      if (start > end || start >= body.length) {
        res.writeHead(416, { 'content-range': `bytes */${body.length}` }).end();
        return;
      }
      res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 })
        .end(body.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes' }).end(body);
  } catch {
    try {
      res.writeHead(200, { 'content-type': TYPES['.html'] }).end(await readFile(join(dist, 'index.html')));
    } catch {
      res.writeHead(404).end('Client not built. Run: npm run build');
    }
  }
});

attachGameServer(server, { authorize: (req) => gate.allowed(req) });
attachSpudServer(server, { authorize: (req) => gate.allowed(req) });
server.on('upgrade', (req, socket) => {
  if (!req.url?.startsWith('/ws')) socket.destroy(); // only the game sockets (/ws, /ws/spudtastics) are served here
});

const port = Number(process.env.PORT ?? 8787);
server.listen(port, '0.0.0.0', () => {
  console.log(`DIVA WARS server on http://localhost:${port}`);
  for (const nets of Object.values(networkInterfaces()))
    for (const n of nets ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`  on your network: http://${n.address}:${port}`);
});
