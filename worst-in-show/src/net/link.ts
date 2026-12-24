import { NEAR } from '../shared/near';
import { chance } from '../shared/steady';
import { CLOSE } from '../shared/wire';

/**
 * A WebSocket that refuses to stay dead. Phones lock, switch app and wander out of Wi-Fi range all
 * evening, so reconnecting fast and quietly matters more than anything else on this page.
 */
export interface LinkEvents {
  open(): void;
  text(data: string): void;
  /** connected or trying again */
  status(up: boolean): void;
  /** the room said no for good, see CLOSE */
  refused(code: number): void;
  /** sockets are stuck but the network is fine: reload the page */
  wedged?(): void;
  /** this end matters to everybody, so check on it every few seconds. Phones only check when it has gone quiet */
  busy?: boolean;
}

const FINAL = new Set<number>([CLOSE.NO_ROOM, CLOSE.TAKEN, CLOSE.REPLACED, CLOSE.FULL, CLOSE.BAD]);

export class Link {
  private ws: WebSocket | null = null;
  private tries = 0;
  private timer = 0;
  private beat = 0;
  private lastHeard = 0;
  private stopped = false;
  up = false;
  /** round trip in ms, smoothed */
  rtt = 0;
  private pingAt = 0;
  private hung = 0;
  /** lines given up soon after they were made. Then the network is slow rather than dead, and every new line gets more time */
  private hasty = 0;

  constructor(private url: () => string, private ev: LinkEvents) {
    addEventListener('online', this.nudge);
    addEventListener('pageshow', this.nudge);
    document.addEventListener('visibilitychange', this.nudge);
    this.connect();
  }

  /** The page came back to life: check the socket right now instead of waiting for a timeout. */
  private nudge = () => {
    if (this.stopped || document.visibilityState === 'hidden') return;
    if (!this.ws || this.ws.readyState > 1) { this.tries = 0; clearTimeout(this.timer); this.connect(); return; }
    if (this.ws.readyState === 1) {
      const asked = performance.now();
      this.ping();
      setTimeout(() => { if (!this.stopped && this.lastHeard < asked && this.ws?.readyState === 1) this.restart(); }, 1500);
    }
  };

  private ping() { if (this.ws?.readyState === 1) { if (!this.pingAt) this.pingAt = performance.now(); this.ws.send('ping'); } }

  private restart() { const w = this.ws; this.ws = null; if (w) { w.onopen = w.onclose = w.onmessage = w.onerror = null; try { w.close(); } catch { /* gone */ } } this.setUp(false); this.tries = 0; this.connect(); }

  private setUp(v: boolean) { if (v !== this.up) { this.up = v; this.ev.status(v); } }

  private connect() {
    if (this.stopped) return;
    clearTimeout(this.timer);
    let ws: WebSocket;
    try { ws = NEAR ? NEAR.line(this.url()) : new WebSocket(this.url()); } catch { this.retry(); return; }
    this.ws = ws;
    const guard = setTimeout(() => {
      if (ws.readyState !== 0) return;
      ws.onopen = ws.onclose = ws.onmessage = null;
      try { ws.close(); } catch { /* gone */ }
      if (this.ws !== ws) return;
      this.ws = null;
      this.hung++;
      if (this.hung >= 2) void this.unwedge();
      this.retry();
    }, 3500);
    ws.onopen = () => {
      clearTimeout(guard);
      this.lastHeard = performance.now(); this.pingAt = 0;
      this.tries = this.hung = 0;
      this.setUp(true);
      clearInterval(this.beat);
      // without a television a dead line means buttons that do nothing, or a room that waits, so there it takes half the time to find out
      const quick = !!this.ev.busy && !!NEAR, born = performance.now(), limit = (quick ? 3500 : 7000) * (1 + this.hasty);
      const dead = () => this.ws === ws && this.pingAt > 0 && Math.min(performance.now() - this.pingAt, performance.now() - this.lastHeard) > limit;
      this.beat = window.setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        // a page that has been busy itself may have the answer waiting already, so it looks twice
        if (dead()) { setTimeout(() => { if (dead()) { this.hasty = performance.now() - born < 30000 ? Math.min(3, this.hasty + 1) : 0; this.restart(); } }, 200); return; }
        if (this.ev.busy || performance.now() - this.lastHeard > 21000) this.ping();
      }, quick ? 2000 : 4000);
      this.ping();
      this.ev.open();
    };
    ws.onmessage = e => {
      this.lastHeard = performance.now();
      if (e.data === 'pong') { if (this.pingAt) { const r = performance.now() - this.pingAt; this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; this.pingAt = 0; } return; }
      this.ev.text(e.data as string);
    };
    ws.onclose = e => {
      clearTimeout(guard);
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.beat);
      this.setUp(false);
      if (FINAL.has(e.code)) { this.stopped = true; this.ev.refused(e.code); return; }
      this.retry();
    };
    ws.onerror = () => { /* onclose follows */ };
  }

  /**
   * iPhones can reach a state where every new socket hangs while ordinary requests work (WebKit bug 308073).
   * Only a page reload clears it, and our seat survives a reload, so do that.
   */
  private async unwedge() {
    try {
      const r = await fetch('/health', { cache: 'no-store' });
      // after a silence the network answers this first, so give the socket a moment before throwing the page away
      if (r.ok && !this.up && this.hung >= 2) setTimeout(() => { if (!this.up && !this.stopped && this.hung >= 2 && document.visibilityState === 'visible') { this.hung = 0; this.ev.wedged?.(); } }, 8000);
    } catch { /* really offline: keep trying */ }
  }

  private retry() {
    if (this.stopped) return;
    const wait = [80, 300, 700, 1300, 2200][Math.min(this.tries++, 4)]! + chance() * 300;
    this.timer = window.setTimeout(() => this.connect(), wait);
  }

  send(text: string): boolean {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(text);
    // a thumb is busy but the TV has said nothing for a while: make sure somebody is still listening
    if (!this.pingAt && performance.now() - this.lastHeard > 6000) this.ping();
    return true;
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    clearInterval(this.beat);
    removeEventListener('online', this.nudge);
    removeEventListener('pageshow', this.nudge);
    document.removeEventListener('visibilitychange', this.nudge);
    try { this.ws?.close(); } catch { /* gone */ }
  }
}

export function wsBase(): string { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host; }
