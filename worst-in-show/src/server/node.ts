import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { Room, type Meta, type Port } from './room';
import type { Role } from '../shared/wire';

/**
 * Local server: the same game with no internet. Run it on a laptop, everyone joins over the house Wi-Fi.
 *   node dist/server.mjs [port]
 */
const root = resolve(process.env.WIS_ROOT || join(import.meta.dirname, 'web'));
const port = Number(process.argv[2] || process.env.PORT || 8080);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

const rooms = new Map<string, Room>();
const DELAY = Number(process.env.WIS_LAG || 0); // artificial one-way lag for testing, in ms

class NodePort implements Port {
  meta: Meta = { role: 'phone', slot: -1, pid: '' };
  constructor(private ws: WebSocket) {}
  send(text: string) { if (DELAY) setTimeout(() => this.ws.readyState === 1 && this.ws.send(text), DELAY); else this.ws.send(text); }
  close(code: number, reason: string) { this.ws.close(code, reason); }
}

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end('ok'); return; }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (!path || path.endsWith('/')) path += 'index.html';
    let file = resolve(root, path);
    if (file !== root && !file.startsWith(root + '/') && !file.startsWith(root + '\\')) { res.writeHead(403).end(); return; }
    let ok = await stat(file).then(s => s.isFile(), () => false);
    if (!ok && !extname(file)) { const page = file + '.html'; file = (await stat(page).then(s => s.isFile(), () => false)) ? page : join(root, 'index.html'); ok = true; }
    if (!ok) { res.writeHead(404).end('not found'); return; }
    const body = await readFile(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const head: Record<string, string> = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' };
    if (range) {
      const a = Number(range[1]), b = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': String(b - a + 1) }).end(body.subarray(a, b + 1));
    } else res.writeHead(200, { ...head, 'content-length': String(body.length) }).end(body);
  } catch { res.writeHead(500).end(); }
});

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4_000_000 });
http.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', 'http://x');
  const m = /^\/ws\/([A-Za-z]{4})$/.exec(url.pathname);
  if (!m) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    const code = m[1]!.toUpperCase();
    let room = rooms.get(code);
    if (!room) { room = new Room(Room.blank(code), { save() {} }); rooms.set(code, room); }
    const p = new NodePort(ws);
    const role = url.searchParams.get('role');
    if (!room.join(p, { role: (role === 'stage' || role === 'mirror' ? role : 'phone') as Role, key: url.searchParams.get('key') || '', pid: url.searchParams.get('pid') || '' })) return;
    const r = room;
    ws.on('message', d => { const text = d.toString(); if (DELAY) setTimeout(() => r.message(p, text), DELAY); else r.message(p, text); });
    ws.on('close', () => r.leave(p));
    ws.on('error', () => r.leave(p));
  });
});

http.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node server.mjs ${port + 1}` : e);
  process.exit(1);
});
http.listen(port, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address);
  console.log(`\n  Ready. On THIS computer open:   http://localhost:${port}/tv${ips[0] ? `?host=${ips[0]}:${port}` : ''}`);
  for (const ip of ips) console.log(`  Phones on the same Wi-Fi:       http://${ip}:${port}`);
  console.log('');
});
