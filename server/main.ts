// Production entry: serves the built client (dist/) and the game WebSocket on one port.
// Usage: npm run build && npm start   (PORT env var, default 8787)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachGameServer } from './game-server.ts';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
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
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    try {
      res.writeHead(200, { 'content-type': TYPES['.html'] }).end(await readFile(join(dist, 'index.html')));
    } catch {
      res.writeHead(404).end('Client not built. Run: npm run build');
    }
  }
});

attachGameServer(server);
server.on('upgrade', (req, socket) => {
  if (!req.url?.startsWith('/ws')) socket.destroy(); // only the game socket is served here
});

const port = Number(process.env.PORT ?? 8787);
server.listen(port, '0.0.0.0', () => {
  console.log(`DIVA WARS server on http://localhost:${port}`);
  for (const nets of Object.values(networkInterfaces()))
    for (const n of nets ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`  on your network: http://${n.address}:${port}`);
});
