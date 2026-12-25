import { Room, type Meta, type Port, type RoomState } from './room';
import { CODE_RE, type Role } from '../shared/wire';

/**
 * Cloudflare entry point. Static files are served by the assets binding and never reach this code.
 * Each room is one Durable Object. Sockets use the hibernation API, so an idle room costs nothing.
 * Two ways to run it: one Worker with everything in it (wrangler.jsonc), or a Pages site in front (front.ts)
 * with this Worker behind it as a relay, which is how the live game gets its short address.
 */
interface Env { ROOMS: DurableObjectNamespace; ASSETS?: { fetch(r: Request): Promise<Response> } }

/** drawings, scars and records are still there on Boxing Day, and a fortnight later they are gone */
const KEEP = 14 * 24 * 60 * 60 * 1000;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const m = /^\/ws\/([A-Za-z]{4})$/.exec(url.pathname);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
      const code = m[1]!.toUpperCase();
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (url.pathname === '/health') return new Response('ok', { headers: { 'cache-control': 'no-store' } });
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('This is only the relay.', { status: 404 });
  },
};

class CfPort implements Port {
  constructor(public ws: WebSocket, public meta: Meta) {}
  send(text: string) { this.ws.send(text); }
  close(code: number, reason: string) { try { this.ws.close(code, reason); } catch { /* already closed */ } }
}

export class ShowRoom {
  private room!: Room;
  private ports = new Map<WebSocket, CfPort>();
  constructor(private ctx: DurableObjectState) {
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void this.ctx.blockConcurrencyWhile(async () => {
      const [head, save] = await Promise.all([this.ctx.storage.get<RoomState>('room'), this.ctx.storage.get<string>('save')]);
      const state = head ? { ...head, save: save ?? null } : Room.blank('');
      let lastSave = state.save;
      this.room = new Room(state, {
        save: s => {
          const { save: snap, ...rest } = s;
          void this.ctx.storage.put('room', rest);
          if (snap !== lastSave) { lastSave = snap; if (snap === null) void this.ctx.storage.delete('save'); else void this.ctx.storage.put('save', snap); }
        },
      });
      for (const ws of this.ctx.getWebSockets()) {
        const meta = ws.deserializeAttachment() as Meta | null;
        if (!meta) continue;
        const port = new CfPort(ws, meta);
        this.ports.set(ws, port);
        this.room.ports.add(port);
      }
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const code = url.pathname.slice(4).toUpperCase();
    if (!CODE_RE.test(code)) return new Response('bad code', { status: 400 });
    this.room.state.code = code;
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    const role = url.searchParams.get('role');
    const port = new CfPort(server, { role: 'phone', slot: -1, pid: '' });
    const ok = this.room.join(port, {
      role: (role === 'stage' || role === 'mirror' ? role : 'phone') as Role,
      key: (url.searchParams.get('key') || '').slice(0, 64),
      pid: (url.searchParams.get('pid') || '').slice(0, 40),
    });
    if (ok) { this.ports.set(server, port); server.serializeAttachment(port.meta); }
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + KEEP);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const port = this.ports.get(ws);
    if (port && typeof data === 'string') this.room.message(port, data);
  }
  webSocketClose(ws: WebSocket) { this.drop(ws); }
  webSocketError(ws: WebSocket) { this.drop(ws); }
  private drop(ws: WebSocket) {
    const port = this.ports.get(ws);
    this.ports.delete(ws);
    if (port) this.room.leave(port);
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
  }

  /** Rooms clean up after themselves a fortnight after they fall silent. */
  async alarm() {
    const left = this.room.state.touched + KEEP - Date.now();
    if (this.ports.size > 0 || left > 0) { await this.ctx.storage.setAlarm(Date.now() + Math.max(left, 60 * 60 * 1000)); return; }
    await this.ctx.storage.deleteAll();
    this.room.state = Room.blank(this.room.state.code);
  }
}
