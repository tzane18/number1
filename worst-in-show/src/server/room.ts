import { CLOSE, MAX_PHONE_FRAME, MAX_SLOTS, MAX_STAGE_FRAME, type JoinInfo, type PhoneWelcome, type Role, type StageWelcome } from '../shared/wire';

/**
 * Transport independent relay room. The Cloudflare Durable Object and the local Node server
 * both wrap this class, so what is tested locally is what runs live.
 *
 * Nothing here depends on in-memory state surviving: every fact about a socket is in its `meta`
 * and every fact about the room is in `state`, so a room can be rebuilt after hibernation.
 */
export interface Meta { role: Role; slot: number; pid: string }

export interface Port {
  meta: Meta;
  send(text: string): void;
  close(code: number, reason: string): void;
}

export interface RoomState {
  code: string;
  hostKey: string;
  /** phone id -> slot number, kept for the life of the room so people can always come back */
  slots: Record<string, number>;
  save: string | null;
  touched: number;
}

export interface Persist { save(state: RoomState): void }

const STALE_MS = 6 * 60 * 60 * 1000;

export class Room {
  ports = new Set<Port>();
  constructor(public state: RoomState, private persist: Persist, private now: () => number = Date.now) {}

  static blank(code: string): RoomState {
    return { code, hostKey: '', slots: {}, save: null, touched: 0 };
  }

  private stages() { return [...this.ports].filter(p => p.meta.role === 'stage'); }
  private phones() { return [...this.ports].filter(p => p.meta.role === 'phone'); }
  private mirrors() { return [...this.ports].filter(p => p.meta.role === 'mirror'); }

  private toStage(text: string) { for (const s of this.stages()) safeSend(s, text); }

  /** Returns true when the port was accepted into the room. */
  join(port: Port, q: { role: Role; key: string; pid: string }): boolean {
    const st = this.state;
    if (q.role === 'stage') {
      if (!q.key) { port.close(CLOSE.BAD, 'missing key'); return false; }
      const fresh = this.now() - st.touched < STALE_MS;
      if (st.hostKey && st.hostKey !== q.key && (this.stages().length > 0 || fresh)) {
        port.close(CLOSE.TAKEN, 'room code in use');
        return false;
      }
      if (st.hostKey !== q.key) { st.hostKey = q.key; st.slots = {}; st.save = null; for (const p of [...this.phones(), ...this.mirrors()]) this.kick(p, CLOSE.NO_ROOM, 'new show'); }
      for (const old of this.stages()) this.kick(old, CLOSE.REPLACED, 'opened elsewhere');
      port.meta = { role: 'stage', slot: -1, pid: '' };
      this.ports.add(port);
      this.touch();
      const w: StageWelcome = { code: st.code, phones: this.phones().map(p => ({ slot: p.meta.slot, pid: p.meta.pid })), save: st.save };
      safeSend(port, 'W' + JSON.stringify(w));
      for (const p of [...this.phones(), ...this.mirrors()]) safeSend(p, 'H1');
      return true;
    }
    if (!st.hostKey) { port.close(CLOSE.NO_ROOM, 'no such room'); return false; }
    if (q.role === 'mirror') {
      port.meta = { role: 'mirror', slot: -1, pid: q.pid };
      this.ports.add(port);
      safeSend(port, 'W' + JSON.stringify({ code: st.code, slot: -1, stage: this.stages().length > 0 } satisfies PhoneWelcome));
      this.toStage('V' + this.mirrors().length);
      return true;
    }
    if (!/^[a-z0-9]{6,40}$/.test(q.pid)) { port.close(CLOSE.BAD, 'bad id'); return false; }
    const known = Object.prototype.hasOwnProperty.call(st.slots, q.pid);
    let slot = known ? st.slots[q.pid]! : -1;
    if (!known) {
      const used = new Set(Object.values(st.slots));
      for (let i = 0; i < MAX_SLOTS; i++) if (!used.has(i)) { slot = i; break; }
      if (slot < 0) { port.close(CLOSE.FULL, 'room is full'); return false; }
      st.slots[q.pid] = slot;
    }
    for (const old of this.phones()) if (old.meta.pid === q.pid) this.kick(old, CLOSE.REPLACED, 'opened elsewhere');
    port.meta = { role: 'phone', slot, pid: q.pid };
    this.ports.add(port);
    this.touch();
    safeSend(port, 'W' + JSON.stringify({ code: st.code, slot, stage: this.stages().length > 0 } satisfies PhoneWelcome));
    this.toStage('J' + JSON.stringify({ slot, pid: q.pid, back: known } satisfies JoinInfo));
    return true;
  }

  message(port: Port, text: string) {
    if (text === 'ping') { safeSend(port, 'pong'); return; }
    if (port.meta.role === 'phone') {
      if (text.length > MAX_PHONE_FRAME) return;
      this.toStage('P' + port.meta.slot + '|' + text);
      return;
    }
    if (port.meta.role !== 'stage' || text.length > MAX_STAGE_FRAME) return;
    const kind = text[0];
    const bar = text.indexOf('|');
    if (bar < 0) return;
    const body = text.slice(bar + 1);
    if (kind === 'T') this.deliver(text.slice(1, bar), body);
    else if (kind === 'B') {
      // several letters in one envelope, a line each, because the free plan counts envelopes
      for (const line of body.split('\n')) { const at = line.indexOf('|'); if (at > 0) this.deliver(line.slice(0, at), line.slice(at + 1)); }
    } else if (kind === 'M') {
      for (const p of this.mirrors()) safeSend(p, body);
    } else if (kind === 'S') {
      this.state.save = body;
      this.touch(true);
    } else if (kind === 'F') {
      // forget a phone, so the slot can be reused
      const slot = Number(body);
      for (const [pid, s] of Object.entries(this.state.slots)) if (s === slot) delete this.state.slots[pid];
      for (const p of this.phones()) if (p.meta.slot === slot) this.kick(p, CLOSE.NO_ROOM, 'removed');
      this.touch(true);
    }
  }

  leave(port: Port) {
    if (!this.ports.delete(port)) return;
    if (port.meta.role === 'phone') {
      if (!this.phones().some(p => p.meta.slot === port.meta.slot)) this.toStage('L' + port.meta.slot);
    } else if (port.meta.role === 'stage') {
      if (!this.stages().length) for (const p of [...this.phones(), ...this.mirrors()]) safeSend(p, 'H0');
    } else {
      this.toStage('V' + this.mirrors().length);
    }
  }

  private deliver(to: string, body: string) {
    if (to === '*') { for (const p of this.phones()) safeSend(p, body); return; }
    const want = new Set(to.split(',').map(Number));
    for (const p of this.phones()) if (want.has(p.meta.slot)) safeSend(p, body);
  }

  private kick(p: Port, code: number, reason: string) { this.ports.delete(p); p.close(code, reason); }

  private touch(force = false) {
    const t = this.now();
    this.state.touched = t;
    void force;
    this.persist.save(this.state);
  }
}

function safeSend(p: Port, text: string) { try { p.send(text); } catch { /* socket is closing, its close event will tidy up */ } }
