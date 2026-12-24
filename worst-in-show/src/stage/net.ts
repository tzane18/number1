import { Link, wsBase } from '../net/link';
import { ALONE, NEAR, stageWords } from '../shared/near';
import type { FromPhone, ToPhone } from '../shared/proto';
import { chance } from '../shared/steady';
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

/** a phone can have a room of its own and one that it opened as the big screen */
const ROOM = NEAR?.many ? 'wis.phones' : 'wis.room';
/** how long messages to phones may wait for company, in ms */
const GATHER = ALONE ? 0 : 50;
interface Letter { all: boolean; to: Set<number>; body: string }

/** The TV's end of the relay. */
export class Net {
  code = ''; private key = ''; private link: Link | null = null; private mute = false;
  /** bytes and messages, for the load tests */
  sent = 0; got = 0;
  constructor(private ev: NetEvents, want?: string) {
    // this phone only watches: another one does the talking
    if (NEAR?.many === 'follow') { this.mute = true; return; }
    if (ALONE) { this.code = 'SOLO'; this.key = 'solo'; this.open(); return; }
    let old: { code: string; key: string; at: number } | null = null;
    try { old = JSON.parse(localStorage.getItem(ROOM) || 'null'); } catch { /* private window */ }
    const forced = cleanCode(want ?? '');
    if (old && Date.now() - old.at < KEEP_MS && (!forced || forced === old.code)) { this.code = old.code; this.key = old.key; }
    else { this.code = forced.length === 4 ? forced : randomCode(chance); this.key = randomId(); }
    this.remember(); this.open();
  }
  private remember() { try { localStorage.setItem(ROOM, JSON.stringify({ code: this.code, key: this.key, at: Date.now() })); } catch { /* private window */ } }
  /** Forget the room so the next page load starts a new one. */
  static forget() { try { localStorage.removeItem(ROOM); } catch { /* private window */ } }

  private open() {
    this.link?.stop();
    this.link = new Link(() => `${wsBase()}/ws/${this.code}?role=stage&key=${this.key}`, {
      open() { /* the relay speaks first */ },
      status: up => this.ev.status(up),
      refused: c => {
        if (c === CLOSE.REPLACED) { this.ev.replaced(); return; }
        // somebody else is using this code: take another
        this.code = randomCode(chance); this.key = randomId(); this.remember(); setTimeout(() => this.open(), 50);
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
   * Identical messages are posted once, addressed to everybody who needs them, and everything that happens within a twentieth of a
   * second travels in one envelope. The free hosting plan counts envelopes, and thirty phones that all get a new pad should cost
   * one, not thirty. Order is kept for every single phone, and the first message after a pause leaves at once.
   */
  send(to: number | number[] | '*', m: ToPhone) {
    if (this.mute) return; const body = stageWords(JSON.stringify(m)); if (m.t === 'clk') { this.post('T' + String(to) + '|' + body); return; }
    const all = to === '*', list = all ? [] : Array.isArray(to) ? to : [to]; if (!all && !list.length) return;
    let same: Letter | null = null;
    for (let i = this.box.length - 1; i >= 0 && !same && !all; i--) { const b = this.box[i]!; if (b.all) break; if (b.body === body) same = b; else if (list.some(s => b.to.has(s))) break; }
    if (same) { for (const s of list) same.to.add(s); return; }
    this.box.push({ all, to: new Set(list), body });
    if (this.waiting) return; this.waiting = true;
    const since = performance.now() - this.last; if (since > GATHER) queueMicrotask(() => this.flush()); else setTimeout(() => this.flush(), GATHER - since);
  }
  private box: Letter[] = []; private waiting = false; private last = 0;
  private flush() {
    const l = this.box; this.box = []; this.waiting = false; this.last = performance.now(); let lines: string[] = [], size = 0;
    const go = () => { if (lines.length === 1) this.post('T' + lines[0]!); else if (lines.length) this.post('B|' + lines.join('\n')); lines = []; size = 0; };
    for (const b of l) { const line = (b.all ? '*' : [...b.to].join(',')) + '|' + b.body; if (size + line.length > 400_000) go(); lines.push(line); size += line.length; }
    go();
  }
  private post(text: string) { this.sent++; this.link?.send(text); }
  /** a line for the picture on certain phones, and not for their buttons */
  tell(to: number[], line: string) { this.post('T' + to.join(',') + '|' + line); }
  save(s: string) { if (this.mute) return; this.sent++; this.link?.send('S|' + s); }
  forgetPhone(slot: number) { this.link?.send('F|' + slot); }
  get rtt() { return this.link?.rtt ?? 0; }
}
