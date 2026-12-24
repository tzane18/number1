import { STARS, starOf, type Star } from '../content/stars';
import type { Doodle } from '../shared/doodle';
import { h, press, SVG } from './dom';
import { Mini, still } from './mini';
import type { Widget } from './pads/types';
import { buzz, play } from './sound';

/** The pictures are the same every time, and cutting out fifty of them takes a moment. */
const pics = new Map<string, HTMLCanvasElement>();
const pic = (s: Star) => { let c = pics.get(s.id); if (!c) { c = still(starOf(s.id), 168); pics.set(s.id, c); } return c; };
/** a brave attempt, so that nobody thinks they have to be good at this */
const OWN: Doodle = { e: [[430, 470, 62], [588, 462, 50]], s: [{ c: 3, w: 84, p: [345, 430, 655, 425, 360, 520, 672, 540, 365, 620, 650, 640, 420, 700, 610, 705] }, { c: 0, w: 22, p: [300, 520, 330, 400, 440, 350, 560, 345, 690, 400, 735, 530, 700, 660, 590, 752, 440, 760, 330, 690, 296, 590, 302, 500] }, { c: 6, w: 56, p: [400, 316, 408, 190, 600, 180, 612, 312] }, { c: 0, w: 24, p: [292, 352, 520, 322, 742, 330] }, { c: 1, w: 20, p: [420, 640, 480, 684, 560, 682, 624, 622] }] };

/** Somebody ready made, or somebody nobody has ever seen before. Both are fine. */
export function choice(o: { pick(): void; draw(): void; stay?: () => void; /** a drawing of theirs that is waiting on the paper */ own?: Doodle | null }): HTMLElement {
  const three = ['lion', 'fox', 'queen'].map(id => STARS.find(s => s.id === id)).concat(STARS).filter((s, i, l): s is Star => !!s && l.indexOf(s) === i).slice(0, 3), art = (...c: HTMLCanvasElement[]) => h('span.fan3', null, ...c);
  return h('div.pad.duo.tall.scroll', null, h('div.big', null, 'Who are you tonight?'), h('div.both', null,
    press(h('button.card.pickme', null, art(...three.map(s => { const c = still(starOf(s.id), 200); return c; })), h('span', null, h('b', null, 'Pick a character'), h('small', null, `${STARS.length} to choose from`))), o.pick),
    press(h('button.card.drawme', null, art(still(o.own ?? OWN, 200)), h('span', null, h('b', null, o.own ? 'My own drawing' : 'Draw my own'), h('small', null, o.own ? 'Take it back, or draw a new one.' : 'With your finger. Results vary.'))), o.draw)),
    o.stay ? press(h('button.link', null, 'No, I stay as I am'), o.stay) : null);
}

export interface Gallery extends Widget { /** somebody else has just taken one */ news(): void }
/** Everybody who can be picked. Whoever is gone stays in sight with the name of the owner, so that nobody looks for them in vain. */
export function gallery(o: { shoe: string; gone: Map<string, string>; sorry?: string; /** whoever has just been picked. When the show begins, whoever is marked, or nobody in particular */ take(s: Star | null): void; draw(): void; stay?: () => void; /** they do not want to be who they are, so whoever is marked will do */ keen?: boolean }): Gallery {
  let on: Star | null = null, mini: Mini | null = null, over = false; const tiles = new Map<string, HTMLElement>();
  const bar = h('div.pickbar'), wall = h('div.wall.scroll'), free = () => STARS.filter(s => !o.gone.has(s.id));
  const el = h('div.pad.stars.tall', null, h('div.over', null, h('div.mid', null, 'Pick somebody!'), press(h('button.link', null, 'Draw my own'), () => { over = true; o.draw(); })), wall, bar);
  /** whoever already is somebody finds the way back at any time, always in the same place */
  const back = () => (o.stay ? [press(h('button.link', null, 'Never mind'), () => { if (over) return; over = true; o.stay!(); })] : []);
  const lucky = () => { const l = free().filter(s => s !== on), s = l[Math.floor(Math.random() * l.length)]; if (s) { mark(s, true); tiles.get(s.id)!.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
  const say = (t: string, warn = false) => { mini?.stop(); mini = null; bar.replaceChildren(h('div.hint' + (warn ? '.warn' : ''), null, t), press(h('button.btn.chance', null, h('i', { html: SVG.dice }), 'Surprise me'), lucky), ...back()); };
  const mark = (s: Star, blind = false) => {
    if (o.gone.has(s.id)) { play('no'); on = null; paint(); say(`${o.gone.get(s.id)} is the ${s.name} tonight.`, true); return; }
    on = s; paint(); play('pop'); buzz(15); mini?.stop(); mini = new Mini(starOf(s.id), o.shoe, 260);
    const yes = press(h('button.btn.go', null, 'That’s me!'), () => { if (over) return; over = true; o.take(s); });
    bar.replaceChildren(h('div.who3', null, mini.el), h('div.what3', null, h('b', null, s.name), h('small', null, s.says)), h('div.yes', null, press(h('button.btn.dice', { html: SVG.dice, 'aria-label': 'another surprise' }), lucky), yes), ...back()); mini.hop();
    // whoever taps twice wants another surprise, and has not said yes to this one
    if (blind) { yes.classList.add('deaf'); setTimeout(() => yes.classList.remove('deaf'), 600); }
  };
  /** a long name gets smaller letters, all of them measured in one go */
  const fit = () => { if (!el.isConnected) return; const l = [...tiles.values()].map(t => t.lastElementChild as HTMLElement); for (const e of l) e.style.fontSize = ''; const k = l.map(e => ((e.previousElementSibling as HTMLElement).clientWidth - 3) / e.scrollWidth); l.forEach((e, i) => { if (k[i]! < 1) e.style.fontSize = Math.max(9, Math.floor(150 * k[i]!) / 10) + 'px'; }); };
  const paint = () => { for (const s of STARS) { const t = tiles.get(s.id)!, who = o.gone.get(s.id); t.className = 'star' + (on === s ? ' on' : '') + (who ? ' gone' : ''); t.lastElementChild!.textContent = who ?? s.name; } fit(); };
  for (const s of STARS) { const t = press(h('button.star', { 'aria-label': s.name }, h('span.frame'), h('span.tag', null, s.name)), () => mark(s)); tiles.set(s.id, t); wall.append(t); }
  // the pictures come a few at a time: on one phone the whole show runs behind this page
  const due = [...STARS], step = () => { const t0 = performance.now(); do { const s = due.shift(); if (!s) return; tiles.get(s.id)!.firstElementChild!.replaceChildren(pic(s)); } while (performance.now() - t0 < 7); requestAnimationFrame(step); }; requestAnimationFrame(() => { fit(); step(); }); document.fonts?.ready.then(fit, () => {});
  addEventListener('resize', fit); paint(); say(o.sorry ?? 'Tap anybody. You can still change your mind later.', !!o.sorry);
  return { el, news() { if (on && o.gone.has(on.id)) { const s = on; on = null; say(`Too late: ${o.gone.get(s.id)} is the ${s.name} now.`, true); play('no'); } paint(); }, close() { mini?.stop(); removeEventListener('resize', fit); /* only looking is not a decision */ if (!over) { over = true; o.take(o.stay && !o.keen ? null : on); } } };
}
