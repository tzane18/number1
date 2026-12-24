import type { GameCard } from '../shared/rules';
import { settings, toggle, type PanelInfo } from '../shared/panel';
import { inkOn } from '../shared/proto';
import { h, press } from './dom';
import { buzz, hush, play, setHush } from './sound';

export interface GamesInfo { all: GameCard[]; /** a game can start at once, otherwise it is the next one */ now: boolean; /** a show is on and its grand final is still to come */ end?: boolean; next?: string }
type Tell = (what: string) => void;
/** A page over everything, with its way out always in sight. */
export interface Sheet { el: HTMLElement; close(): void; /** the line was cut and is back: ask the stage again */ again(): void }

function sheet(title: string, asks: string, tell: Tell) {
  const body = h('div.sheetbody.scroll'), close = () => { if (!el.isConnected) return; el.remove(); tell(asks + '-'); };
  const el = h('div.veil.whole', { onclick: (e: Event) => { if (e.target === el) close(); } }, h('div.card.page.tall', null, h('div.head', null, h('div.mid', null, title), press(h('button.btn', null, 'Close'), close)), body));
  return { el, body, close, again: () => tell(asks) };
}
/** Nothing is thrown away under a finger: whatever is new waits until it is up. */
function gently(el: HTMLElement, draw: () => void) {
  let down = false, due = false; el.addEventListener('pointerdown', () => { down = true; });
  const up = () => { down = false; if (due) { due = false; setTimeout(draw, 0); } }; for (const e of ['pointerup', 'pointercancel']) el.addEventListener(e, up);
  return () => { if (down) due = true; else draw(); };
}

/** Every game there is: which ones this family has played, who won them, and every one of them can be played right now. */
export function gamesSheet(tell: Tell): Sheet & { take(i: GamesInfo): void } {
  const s = sheet('Pick a game', 'menu', tell); let info: GamesInfo | null = null, open = '';
  const go = (what: string) => { tell(what); play('chime'); buzz(30); s.close(); };
  const more = (c: GameCard) => {
    const verb = info!.now ? 'one' : 'next', /** a final can wait until the end of the show */ keep = c.last && info!.end, plain = c.n - c.eds.reduce((n, e) => n + e[3], 0), next = c.eds.find(e => e[0] === c.next);
    const key = (id: string, says: string, note: string | undefined, tone: string, n = 0) => press(h('button.btn.' + tone, null, h('span', null, says, note ? h('small', null, note) : null), n ? h('i.tick', null, '✓') : null), () => go(`${verb}:${c.id}:${id || 'plain'}`));
    return h('div.more', null,
      c.rec ? h('div.fact', null, 'Record: ', h('b', null, c.rec)) : null, c.by ? h('div.fact', null, 'Won last by ', h('b', null, c.by[0])) : null, c.fans ? h('div.fact', null, h('b', null, c.fans.join(', ')), c.fans.length > 1 ? ' want this one' : ' wants this one') : null,
      keep && !c.due ? press(h('button.btn.go', null, h('span', null, 'Save it for last', h('small', null, info!.now ? 'The next show ends with this one' : 'The show ends with this one'))), () => go('last:' + c.id)) : null,
      key(c.next, info!.now ? 'Play it!' : 'Play it next!', next ? `${next[1]}: ${next[2]}` : keep ? (info!.now ? 'Right now, on its own' : 'Straight to the grand final') : undefined, keep ? 'pale' : 'go'),
      c.eds.length ? h('div.fact', null, 'Or choose how:') : null,
      ...([['', c.name, 'The plain game', plain], ...c.eds] as GameCard['eds']).filter(([id]) => c.eds.length && id !== c.next).map(([id, name, note, n]) => key(id, name, note, 'pale', n)),
      h('div.panel', null, toggle(c.last ? 'Comes up as a final' : 'Comes up in shows', undefined, !c.out, (el, fn) => press(el, fn), () => tell('bin:' + c.id)).el));
  };
  const row = (c: GameCard) => {
    const on = open === c.id;
    return h('div.game' + (on ? '.on' : '') + (c.out ? '.out' : ''), { 'data-id': c.id }, press(h('button.rowhead', { 'aria-expanded': String(on) }, h('span.sign', null, c.sign), h('span.what', null, h('b', null, c.name), h('small', null, c.how)), c.due ? h('span.fan', null, 'For last') : null, c.fans ? h('span.fan', null, '♥ ' + c.fans.length) : null, c.by ? h('span.by', { style: `background:${c.by[1]};color:${inkOn(c.by[1])}` }, c.by[0].replace(/ and (\d+) others?$/, ' +$1')) : c.n ? h('span.by', null, '✓') : null), () => { open = on ? '' : c.id; play('pop'); draw(); if (open) s.body.querySelector('.game.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }), on ? more(c) : null);
  };
  const draw = () => {
    if (!info) { s.body.replaceChildren(h('div.fact', null, 'One moment…')); return; }
    const y = s.body.scrollTop, all = info.all, done = all.filter(c => c.n), games = all.filter(c => !c.last), ends = all.filter(c => c.last), left = games.filter(c => !c.n), part = (t: string, l: GameCard[], note?: string) => (l.length ? [h('div.part', null, t, note ? h('small', null, note) : null), ...l.map(row)] : []);
    s.body.replaceChildren(...[
      h('div.count', null, h('span', null, done.length < all.length ? `${done.length} of ${all.length} played` : `All ${all.length} played!`), h('span.bar', null, h('i', { style: `width:${((done.length / all.length) * 100).toFixed(1)}%` }))),
      info.next ? h('div.fact.next', null, 'Next: ', h('b', null, info.next), press(h('button', null, 'Never mind'), () => tell('next:'))) : null,
      press(h('button.btn.go.any', null, 'Surprise us!'), () => go(info!.now ? 'one:?' : 'next:?')),
      // what is new comes first; the finals stay together, because any of them can end the evening
      ...part('Still to play', left), ...part('Grand finals', [...ends.filter(c => !c.n), ...ends.filter(c => c.n)], ends.length > 1 ? 'Another one ends every show' : undefined), ...part(left.length ? 'Played' : 'Play any of them again', games.filter(c => c.n))].filter((n): n is HTMLElement => !!n));
    s.body.scrollTop = y;
  };
  const soon = gently(s.el, draw); draw(); tell('menu');
  return { ...s, take(i) { info = i; soon(); } };
}

/** What only concerns this phone. */
export function ownToggles(): HTMLElement[] {
  const tap = (el: HTMLElement, fn: () => void) => press(el, fn);
  return [toggle('Sounds from this phone', undefined, !hush.sound, tap, on => { setHush('sound', !on); play('pop'); }).el, ...('vibrate' in navigator ? [toggle('Vibration', undefined, !hush.buzz, tap, on => { setHush('buzz', !on); buzz(40); }).el] : [])];
}

/** Everything the host can choose. */
export function rulesSheet(tell: Tell): Sheet & { take(i: PanelInfo): void } {
  const s = sheet('Settings', 'rules', tell); let p: ReturnType<typeof settings> | null = null; s.body.append(h('div.fact', null, 'One moment…')); tell('rules');
  return { ...s, take(i) {
    if (p) { p.take(i); return; }
    const own = document.createElement('section'), t = document.createElement('h4'); t.textContent = 'This phone'; own.append(t, ...ownToggles());
    p = settings({ info: i, tap: (el, fn) => press(el, () => { fn(); play('pop'); buzz(12); }), tell, own: [own] }); s.body.replaceChildren(p.el);
  } };
}
