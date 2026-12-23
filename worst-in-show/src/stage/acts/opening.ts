import type { Lines } from '../../content/lines';
import type { Game } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import { pic } from '../ui/hud';

export interface Venue { /** 0 village, 1 county, 2 city, 3 the Nationals, 4 the moon */ i: number; name: string; from: string }
export const openingLines: Lines = {};

/** The first ten seconds of a show: where we are, what happened last time, and who has a title to defend. `shows` is how many have been played before this one. */
export async function opening(g: Game, v: Venue, shows: number, champ: Player | undefined, recap: { p: Player; title: string; why: string }[]): Promise<void> {
  g.sound.music('overture', 0.2); g.sound.play('fanfare'); await g.hud.close();
  g.hud.title(v.name, v.from, shows ? `Show number ${shows + 1} tonight` : 'Worst in Show presents'); g.rest('The show is starting!', g.all);
  await g.wait(1.4); await g.talk.say(`venue.${v.i}`, { now: true });
  if (recap.length > 1) {
    // everybody loves a story they were in
    g.hud.untitle(); const wrap = h('div.board', { style: 'z-index:40;background:none' }, h('h3.show', null, 'Previously, on Worst in Show'), h('div.recap', null, ...recap.map((q, i) => h('div.card', { style: `--c:${q.title.startsWith('Best') ? '#f5b52e' : '#8a3fd1'};--i:${i}` }, h('div.pic', null, pic(q.p.look ?? q.p.d, 320)), h('b', null, q.p.name), h('span', null, q.why)))));
    g.hud.root.append(wrap); recap.forEach((_, i) => g.sound.play('stamp', { delay: i * 0.55 }));
    try { await g.talk.say('previously', { now: true }); await g.wait(3.2); } finally { wrap.remove(); }
  }
  if (champ && shows) await g.talk.say('champion.back', { p: champ, now: true }); else await g.talk.say('show.open2', { now: true });
}
