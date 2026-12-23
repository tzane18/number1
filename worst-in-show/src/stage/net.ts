import { Link, wsBase } from '../net/link';
import type { FromPhone, ToPhone } from '../shared/proto';
import { CLOSE, cleanCode, randomCode, randomId, type JoinInfo, type StageWelcome } from '../shared/wire';

export interface NetEvents {
  /** connected to the room. `save` is whatever this TV stored before it was reloaded */
  ready(code: string, here: { slot: number; pid: string }[], save: string | null): void;
  join(j: JoinInfo): void;
  leave(slot: number): void;
  msg(slot: number, m: FromPhone): void;
  status(up: boolean): void;
  /** this room was opened on another screen */
  replaced(): void;
}
/** the relay forgets a room after a fortnight, so there is no point in remembering it for longer */
const KEEP_MS = 13 * 24 * 60 * 60 * 1000;

/** The TV's end of the relay. */
export class Net {
  code = ''; private key = ''; private link: Link | null = null;
  /** bytes and messages, for the load tests */
  sent = 0; got = 0;
  constructor(private ev: NetEvents, want?: string) {
    let old: { code: string; key: string; at: number } | null = null;
    try { old = JSON.parse(localStorage.getItem('wis.room') || 'null'); } catch { /* private window */ }
    const forced = cleanCode(want ?? '');
    if (old && Date.now() - old.at < KEEP_MS && (!forced || forced === old.code)) { this.code = old.code; this.key = old.key; }
    else { this.code = forced.length === 4 ? forced : randomCode(); this.key = randomId(); }
    this.remember(); this.open();
  }
  private remember() { try { localStorage.setItem('wis.room', JSON.stringify({ code: this.code, key: this.key, at: Date.now() })); } catch { /* private window */ } }
  /** Forget the room so the next page load starts a new one. */
  static forget() { try { localStorage.removeItem('wis.room'); } catch { /* private window */ } }

  private open() {
    this.link?.stop();
    this.link = new Link(() => `${wsBase()}/ws/${this.code}?role=stage&key=${this.key}`, {
      open() { /* the relay speaks first */ },
      status: up => this.ev.status(up),
      wedged() { location.reload(); },
      refused: c => {
        if (c === CLOSE.REPLACED) { this.ev.replaced(); return; }
        // somebody else is using this code: take another
        this.code = randomCode(); this.key = randomId(); this.remember(); setTimeout(() => this.open(), 50);
      },
      busy: true,
      text: raw => {
        this.got++;
        const bar = raw.indexOf('|');
        switch (raw[0]) {
          case 'W': { const w = JSON.parse(raw.slice(1)) as StageWelcome; this.ev.ready(w.code || this.code, w.phones, w.save); break; }
          case 'J': this.ev.join(JSON.parse(raw.slice(1)) as JoinInfo); break;
          case 'L': this.ev.leave(Number(raw.slice(1))); break;
          case 'P': { let m: FromPhone; try { m = JSON.parse(raw.slice(bar + 1)) as FromPhone; } catch { return; } if (m && typeof m === 'object') this.ev.msg(Number(raw.slice(1, bar)), m); break; }
          default: break;
        }
      },
    });
  }
  /**
   * Identical messages sent in one go are posted once, addressed to everybody who needs them. The free hosting plan counts
   * messages, and thirty phones that all get the same pad should cost one, not thirty. Order is kept for every single phone.
   */
  send(to: number | number[] | '*', m: ToPhone) {
    const body = JSON.stringify(m); if (to === '*') { this.flush(); this.post('*', body); return; }
    const list = Array.isArray(to) ? to : [to]; if (!list.length) return;
    let same: { to: Set<number>; body: string } | null = null;
    for (let i = this.box.length - 1; i >= 0 && !same; i--) { const b = this.box[i]!; if (b.body === body) same = b; else if (list.some(s => b.to.has(s))) break; }
    if (same) for (const s of list) same.to.add(s); else this.box.push({ to: new Set(list), body });
    if (this.box.length === 1 && !same) queueMicrotask(() => this.flush());
  }
  private box: { to: Set<number>; body: string }[] = [];
  private flush() { const l = this.box; this.box = []; for (const b of l) this.post([...b.to].join(','), b.body); }
  private post(to: string, body: string) { this.sent++; this.link?.send('T' + to + '|' + body); }
  save(s: string) { this.sent++; this.link?.send('S|' + s); }
  forgetPhone(slot: number) { this.link?.send('F|' + slot); }
  get rtt() { return this.link?.rtt ?? 0; }
}
