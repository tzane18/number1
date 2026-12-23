import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h, pic } from '../ui/hud';

const COLOURS = ['#d8392f', '#2563d9', '#23994a'];

/**
 * The person who needs it most picks the next event from three posters, while everybody else shouts advice.
 * Poster colours match the buttons on the phone, so "the red one!" works as a shout.
 */
export async function choose(g: Game, who: Player, from: Round[]): Promise<Round> {
  const stars = g.rng.shuffle(g.all.filter(p => p.look)), cards = from.map((r, i) => {
    const s = stars[i % Math.max(1, stars.length)];
    return h('div.card.poster.show' + (r.name.length > 14 ? '.long' : ''), { style: `--c:${COLOURS[i]};--i:${i}` }, h('b', null, r.name), h('div.pic', null, pic(s?.look, 320)), h('i', null, s ? `starring ${s.name}` : ''), h('p', null, r.how));
  });
  const wrap = h('div.board.choose', null, h('h3.show', null, `${who.name} chooses`, h('small', null, 'The underdog decides what happens next')), h('div.posters', null, ...cards));
  g.hud.root.append(wrap);
  try {
    g.rest(`${who.name} is choosing`, g.all.filter(p => p !== who), 'Shout your advice!');
    g.pad(who, { k: 'pick', ask: 'What happens next?', cols: 1, opts: from.map((r, i) => ({ t: r.name, c: COLOURS[i] })), end: g.ms + 9000 });
    g.fx(who, { m: 'YOU CHOOSE!', v: [80, 40, 80], s: 'chime', ms: 900 }); g.play('drum');
    from.forEach((_, i) => g.play('paper', { delay: 0.15 + i * 0.12, rate: 0.9 + i * 0.1 }));
    void g.say('choose', { p: who, now: true }).catch(() => {});
    await g.gather({ secs: 9, who: [who], done: p => p.choice >= 0 });
    const said = who.choice >= 0, k = said ? who.choice : g.rng.int(0, from.length - 1), r = from[k]!;
    cards.forEach((c, i) => c.classList.add(i === k ? 'yes' : 'no'));
    g.play('stamp'); g.play('ooh', { delay: 0.1 }); if (said) g.fx(who, { m: 'So be it!', s: 'win', ms: 900 });
    void g.say(said ? 'choose.done' : 'choose.none', { now: true }).catch(() => {});
    await g.wait(1.9); return r;
  } finally { wrap.remove(); g.hud.timer(null); }
}
