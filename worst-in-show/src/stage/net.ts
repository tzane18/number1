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
const KEEP_MS = 10 * 60 * 60 * 1000;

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
  send(to: number | number[] | '*', m: ToPhone) { if (Array.isArray(to) && !to.length) return; this.sent++; this.link?.send('T' + (Array.isArray(to) ? to.join(',') : to) + '|' + JSON.stringify(m)); }
  save(s: string) { this.link?.send('S|' + s); }
  forgetPhone(slot: number) { this.link?.send('F|' + slot); }
  get rtt() { return this.link?.rtt ?? 0; }
}
