import { NEAR } from '../../shared/near';
import { chance } from '../../shared/steady';
import './style.css';
import type { Clock } from '../clock';
import type { Player } from '../players';
import { papercut } from '../../shared/papercut';
import { qrSvg } from '../../shared/qr';
import type { Doodle } from '../../shared/doodle';
import { ROSE, SPLAT, TOMATO } from '../../shared/art';

type Kid = Node | string | number | null | undefined | false;
/** h('div.card', { style: '...' }, child, 'text') */
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Record<string, unknown> | null, ...kids: Kid[]): T {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div') as T;
  if (cls.length) el.className = cls.join(' ');
  if (props) for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null) continue; if (k === 'style') el.style.cssText = String(v); else if (k === 'html') el.innerHTML = String(v); else if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener); else el.setAttribute(k, String(v)); }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const pics = new WeakMap<Doodle, HTMLCanvasElement>();
/** A finished still of a drawing with its googly eyes on. Returns a fresh canvas each time so it can be placed in the page. */
export function pic(d: Doodle | null | undefined, res = 200): HTMLCanvasElement {
  const out = document.createElement('canvas');
  if (!d) { out.width = out.height = 4; return out; }
  let src = pics.get(d);
  if (!src || Math.max(src.width, src.height) < res * 0.9) {
    const k = papercut(d, res, 1); src = k.still; const g = src.getContext('2d')!;
    for (const e of k.eyes) { const x = e.x * src.width, y = (1 - e.y) * src.height, r = e.r * src.height; if (r < 2) continue; g.fillStyle = '#fff'; g.strokeStyle = '#1d1a26'; g.lineWidth = Math.max(1.5, r * 0.13); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#0d0b12'; g.beginPath(); g.arc(x + r * 0.08, y + r * 0.2, r * 0.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.08, y + r * 0.02, r * 0.13, 0, 7); g.fill(); }
    pics.set(d, src);
  }
  out.width = src.width; out.height = src.height; out.getContext('2d')!.drawImage(src, 0, 0); return out;
}

/** Everything flat that sits in front of the toy theatre. */
export class Hud {
  readonly root = document.getElementById('hud')!;
  /** a round's own bits of page; emptied when the round ends */
  layer = h('div.layer');
  private toasts = h('div.toasts');
  private curtain = h('div.curtain', null, h('i'), h('i'));
  private joinCard: HTMLElement | null = null;
  private clockEl: HTMLElement | null = null; private clockEnd = 0; private clockSpan = 1; private lastSec = -1;
  private promptEl: HTMLElement | null = null;
  private capEl: HTMLElement | null = null; private capUntil = 0;
  /** called once per second in the last five seconds, for the ticking sound */
  onTick: (left: number) => void = () => {};
  /** faces for the commentary box, by speaker id */
  mugs: Record<string, { name: string; d: Doodle; c: string }> = {};

  constructor(private clock: Clock) {
    this.root.append(this.layer, this.toasts, this.curtain);
    // on one phone the picture is a hand's breadth away but also a hand's breadth wide: a squarer page makes every word a third bigger
    const wide = this.wide; if (NEAR) document.documentElement.classList.add('near');
    const fit = () => document.documentElement.style.setProperty('--u', Math.min(innerWidth / wide, innerHeight / 1080) + 'px');
    fit(); addEventListener('resize', fit);
  }
  /** how many design pixels go next to each other. There are always 1080 from top to bottom */
  readonly wide = NEAR ? 1440 : 1920;
  /** sizes in this many design pixels, for elements built in code */
  px(n: number) { return `calc(${n} * var(--u))`; }

  join(code: string, host: string, url: string) { this.joinCard?.remove(); this.joinCard = h('div.card.join.away', null, h('div', null, 'Join in:', h('b', null, code), h('span', null, host)), h('div', { html: qrSvg(url) })); this.root.append(this.joinCard); }
  showJoin(on: boolean) { this.joinCard?.classList.toggle('away', !on); this.shy(); }
  /** the join card steps aside for a card that is wide enough to touch it */
  private shy() { const j = this.joinCard, p = this.promptEl; j?.classList.toggle('shy', !!p && this.root.clientWidth / 2 + p.offsetWidth / 2 > j.offsetLeft - 8); }

  prompt(text: string | null, sub?: string, slim = false) { this.promptEl?.remove(); this.promptEl = null; if (text === null) { this.shy(); return; } this.promptEl = h('div.card.prompt' + (slim ? '.slim' : ''), null, text, sub ? h('small', null, sub) : null); this.root.append(this.promptEl); this.shy(); }
  /** Countdown disc. `end` is show time in seconds; null hides it. */
  timer(end: number | null) { this.clockEl?.remove(); this.clockEl = null; this.lastSec = -1; if (end === null) return; this.clockEnd = end; this.clockSpan = Math.max(1, end - this.clock.now); this.clockEl = h('div.clock', null, h('b')); this.root.append(this.clockEl); this.frame(); }

  /** One huge word in the middle of the screen. */
  async big(text: string, o: { sub?: string; secs?: number; c?: string } = {}) {
    const el = h('div.big' + (text.length > 9 ? '.long' : ''), null, h('b', { style: o.c ? `color:${o.c}` : '' }, text), o.sub ? h('span', null, o.sub) : null);
    this.root.append(el);
    try { await this.clock.wait(o.secs ?? 1); } finally { el.classList.add('bye'); setTimeout(() => el.remove(), 260); }
  }
  toast(text: string, c = '#d8392f', secs = 3.2) { const el = h('div.card.toast', { style: `--c:${c}` }, text); this.toasts.append(el); while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove(); void this.clock.wait(secs).catch(() => {}).then(() => { el.classList.add('bye'); setTimeout(() => el.remove(), 320); }); }

  /** What a commentator is saying. Stays until `secs` have passed. */
  caption(who: string, text: string, secs: number) {
    const m = this.mugs[who];
    this.capEl?.remove();
    // with the curtain down there is room for the whole judge
    const grand = this.shut && !!m && !this.root.querySelector('.board');
    this.capEl = h('div.cap.talk' + (grand ? '.grand.' + who : '.card'), { style: m ? `--c:${m.c}` : '' }, m ? h('div.mug', null, pic(m.d, grand ? 460 : 120)) : null, h('span', null, text));
    if (this.root.querySelector('.replay')) this.capEl.classList.add('lifted'); // above the black bar with the name in it
    this.root.append(this.capEl); this.capUntil = this.clock.now + secs;
  }
  hush() { this.capUntil = 0; }

  /** Black bars and a blinking badge while something is shown again. */
  replay(name: string | null) { this.root.querySelector('.replay')?.remove(); if (name === null) return; this.hush(); this.capEl?.remove(); this.toasts.replaceChildren(); this.root.append(h('div.replay', null, h('i'), h('i'), h('b', null, 'Replay'), h('span.show', null, name))); }

  // ---------------------------------------------------------------- curtain
  shut = false;
  async close() { if (this.shut) return; this.shut = true; this.curtain.classList.add('moving'); void this.curtain.offsetWidth; this.curtain.classList.add('shut'); await this.clock.wait(0.64); }
  /** the curtain is down at once: something else goes on behind it */
  drop() { this.shut = true; this.curtain.classList.add('shut', 'moving'); }
  async open() { if (!this.shut) return; this.shut = false; this.curtain.querySelector('.titlecard')?.remove(); this.curtain.classList.remove('shut'); await this.clock.wait(0.62); if (!this.shut) this.curtain.classList.remove('moving'); }
  /** Paint a title on the closed curtain. */
  title(name: string, how: string, no = '', o: { /** what is different this time */ twist?: string; /** tonight's record */ record?: string } = {}) { this.curtain.querySelector('.titlecard')?.remove(); this.curtain.append(h('div.titlecard', null, no ? h('div.no', null, no) : null, h('h2.show' + (name.length > 14 ? '.long' : ''), null, name), how ? h('p.card', null, how) : null, o.twist ? h('div.twist', null, h('b', null, 'This time: '), o.twist) : null, o.record ? h('div.rec', null, o.record) : null));
    // with a third line underneath there is no room for a name in two lines
    const big = this.curtain.querySelector<HTMLElement>('.titlecard h2'); if (big && o.twist) for (let s = name.length > 14 ? (NEAR ? 142 : 165) : NEAR ? 190 : 230; s > 90 && big.offsetHeight > parseFloat(getComputedStyle(big).fontSize) * 1.3; s -= 9) big.style.fontSize = `calc(${s}*var(--u))`;
  }
  /** A rose or a tomato from the sofa, onto one of the cards in this box. `x` from -1 to 1 aims at the left or the right. Tomatoes land beside the face, never on it, and nothing covers the name or the reason underneath. */
  toss(box: HTMLElement, what: 'rose' | 'tomato', x: number, hit: () => void) {
    const l = [...box.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains('fired')); if (!l.length || box.querySelectorAll('.toss').length > 14) return;
    const c = l[l.length > 1 ? (Math.abs(x) < 0.2 ? Math.floor(chance() * l.length) : x < 0 ? 0 : l.length - 1) : 0]!, red = what === 'tomato', turn = (chance() - 0.5) * 70;
    const el = h('div.toss', { html: red ? TOMATO : ROSE, style: `left:${(chance() < 0.5 ? 5 : 81) + chance() * 14}%;top:${(red ? 8 : 14) + chance() * 30}%;--x:${((chance() - 0.5) * 46).toFixed(0)}vw;--r:${turn.toFixed(0)}deg` }); c.append(el);
    setTimeout(() => { if (!el.isConnected) return; hit(); el.classList.add('hit'); if (red) el.innerHTML = SPLAT; c.animate([{ transform: 'none' }, { transform: `rotate(${(chance() - 0.5) * 3}deg) translateY(1%)` }, { transform: 'none' }], { duration: 160 }); setTimeout(() => el.remove(), 2600); }, 430);
  }
  untitle() { this.curtain.querySelector('.titlecard')?.remove(); }
  /** One picture of the fruit machine on the closed curtain. */
  reel(says: string, sign: string, name: string, stop = false) {
    let d = this.curtain.querySelector<HTMLElement>('.titlecard.which'); if (!d) { this.untitle(); d = h('div.titlecard.which', null, h('div.no', null, says), h('div.reel')); this.curtain.append(d); }
    d.classList.toggle('stop', stop); d.querySelector('.reel')!.replaceChildren(h('div', null, h('span', null, sign), h('b.show', null, name)));
  }

  // ---------------------------------------------------------------- standings
  /** Scores climb while the rows swap places. Shows everyone up to 12, otherwise the top ten and the best climber. */
  async board(all: Player[], o: { title?: string; sub?: string; secs?: number; before?: Map<Player, number>; onStep?: (i: number, n: number) => void } = {}) {
    const list = [...all].sort((a, b) => b.score - a.score || a.slot - b.slot), old = o.before ?? new Map(list.map(p => [p, p.score - p.gain]));
    const was = [...all].sort((a, b) => old.get(b)! - old.get(a)! || a.slot - b.slot);
    const many = list.length > 12, shown = many ? list.slice(0, 10) : list, cols = shown.length > 6 ? 2 : 1, per = Math.ceil(shown.length / cols);
    const H = Math.min(NEAR ? 128 : 116, Math.floor((NEAR ? 800 : 720) / per) - 12), box = h('div.rows', { style: `grid-template-rows:repeat(${per}, ${this.px(H)});--h:${this.px(H)};--w:${this.px(NEAR ? (cols === 2 ? 680 : 1280) : cols === 2 ? 905 : 1040)};--f:${this.px(Math.min(NEAR ? 74 : 58, H * 0.6))}` });
    const row = (p: Player) => { const el = h('div.card.row', { style: `--c:${p.c}` }, h('span.r', null, ''), h('span.pic', null, pic(p.look ?? p.d, 140)), h('span.n', null, p.name, ...Array.from({ length: Math.min(4, p.medals.best) }, () => h('i.medal')), ...Array.from({ length: Math.min(4, p.medals.worst) }, () => h('i.medal.w'))), h('span.g', null, p.gain > 0 ? '+' + p.gain.toLocaleString('en') : ''), h('span.s', null, old.get(p)!.toLocaleString('en'))); return el; };
    const rows = new Map(shown.map(p => [p, row(p)]));
    const place = (order: Player[], rank: Player[]) => { order.forEach(p => box.append(rows.get(p)!)); for (const p of order) { const el = rows.get(p)!, r = rank.indexOf(p) + 1; el.firstElementChild!.textContent = String(r); el.classList.toggle('first', r === 1); } };
    place(shown.slice().sort((a, b) => was.indexOf(a) - was.indexOf(b)), was);
    const wrap = h('div.board', null, h('h3.show', null, o.title ?? 'The Standings', o.sub ? h('small', null, o.sub) : null), box);
    if (many) { const up = [...all].sort((a, b) => (was.indexOf(b) - list.indexOf(b)) - (was.indexOf(a) - list.indexOf(a)))[0]!, n = was.indexOf(up) - list.indexOf(up); wrap.append(h('div.card.toast', { style: `--c:${up.c};animation:none` }, n > 0 ? `Biggest climber: ${up.name}, up ${n} to ${list.indexOf(up) + 1}` : 'Your own place is on your phone')); }
    this.root.append(wrap);
    // the end of a name is often what tells two people apart, so a long one gets smaller instead of losing its tail
    for (const el of rows.values()) { const n = el.children[2] as HTMLElement; for (let k = 0.95; n.scrollWidth > n.clientWidth && k > 0.55; k -= 0.05) n.style.fontSize = k.toFixed(2) + 'em'; }
    try {
      await this.clock.wait(0.7);
      let steps = 0;
      await this.clock.loop((_, t) => { const k = Math.min(1, t / 0.9); for (const p of shown) rows.get(p)!.lastElementChild!.textContent = Math.round(old.get(p)! + (p.score - old.get(p)!) * k).toLocaleString('en'); const s = Math.floor(t / 0.09); if (s > steps && k < 1) { steps = s; o.onStep?.(s, 10); } return k >= 1; });
      // slide rows to their new places
      const from = new Map(shown.map(p => [p, rows.get(p)!.getBoundingClientRect()])); place(shown, list);
      for (const p of shown) { const el = rows.get(p)!, a = from.get(p)!, b = el.getBoundingClientRect(); if (a.top !== b.top || a.left !== b.left) el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 650 / this.clock.speed, easing: 'cubic-bezier(.3,.9,.3,1)' }); }
      await this.clock.wait(o.secs ?? 3.2);
    } finally { wrap.remove(); }
  }

  /** Throw away anything a round left behind. */
  clear() { this.layer.replaceChildren(); this.prompt(null); this.timer(null); for (const e of this.root.querySelectorAll('.big,.board,.replay')) e.remove(); }

  frame() {
    if (this.clockEl) { const left = Math.max(0, this.clockEnd - this.clock.now), s = Math.ceil(left); this.clockEl.style.setProperty('--k', String(left / this.clockSpan)); if (s !== this.lastSec) { this.lastSec = s; this.clockEl.firstElementChild!.textContent = String(s); const hot = s <= 5; this.clockEl.classList.toggle('hot', hot); if (hot) { this.clockEl.classList.remove('tick'); void this.clockEl.offsetWidth; this.clockEl.classList.add('tick'); if (s > 0) this.onTick(s); } } }
    if (this.capEl && this.clock.now > this.capUntil) { const e = this.capEl; this.capEl = null; e.classList.add('bye'); setTimeout(() => e.remove(), 260); }
  }
}
