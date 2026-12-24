import type { Edition, Game, Round } from '../game';
import type { Player } from '../players';
import { SIGN } from '../signs';
import { h, pic } from '../ui/hud';

const COLOURS = ['#d8392f', '#2563d9', '#23994a'];

/**
 * The person who needs it most picks the next event from three posters, while everybody else shouts advice.
 * Poster colours match the buttons on the phone, so "the red one!" works as a shout. An event that has been on
 * before shows its new twist, so they also choose what goes wrong.
 */
export async function choose(g: Game, who: Player, from: Round[], o: { twist?: (r: Round) => Edition | null; /** the room voted to see this one again */ again?: string; /** nobody has fewer points */ low?: boolean; /** everybody votes */ room?: Player[] } = {}): Promise<{ r: Round; /** they chose, rather than running out of time */ said: boolean }> {
  const stars = g.rng.shuffle((g.people.length > 1 ? g.people : g.players).filter(p => p.look)), name = (r: Round) => o.twist?.(r)?.name ?? r.name, cards = from.map((r, i) => {
    const s = stars[i % Math.max(1, stars.length)], t = name(r);
    return h('div.card.poster.show' + (t.length > 14 ? '.long' : ''), { style: `--c:${COLOURS[i]};--i:${i}` }, h('b', null, t), h('div.pic', null, pic(s?.look, 320)), h('i', null, s ? `starring ${s.name}` : ''), h('p', null, o.twist?.(r)?.note ?? r.how), r.id === o.again ? h('span.again', null, 'Back by demand!') : null);
  });
  const wrap = h('div.board.choose', null, h('h3.show', null, o.room ? 'Everybody chooses' : `${who.name} chooses`, h('small', null, o.room ? 'Most votes win' : o.low ? 'The underdog decides what happens next' : 'Their turn to decide what happens next')), h('div.posters', null, ...cards));
  g.hud.root.append(wrap);
  if (o.room) try {
    const room = o.room; g.rest('Everybody is choosing', g.all.filter(p => !room.includes(p)), 'Shout your advice!');
    g.pads({ k: 'pick', ask: 'What happens next?', cols: 1, opts: from.map((r, i) => ({ t: name(r), c: COLOURS[i], e: SIGN[r.id] })), end: g.ms + 9000, calm: true, change: true }, room); g.play('drum');
    from.forEach((_, i) => g.play('paper', { delay: 0.15 + i * 0.12, rate: 0.9 + i * 0.1 })); await g.gather({ secs: 9, who: room, done: p => p.choice >= 0 });
    const n = from.map((_, i) => room.filter(p => p.choice === i).length), top = Math.max(...n), k = g.rng.pick(from.map((_, i) => i).filter(i => n[i] === top)), said = top > 0;
    cards.forEach((c, i) => { c.classList.add(i === k ? 'yes' : 'no'); if (n[i]) c.append(h('span.again', null, `${n[i]} ${n[i] === 1 ? 'vote' : 'votes'}`)); });
    g.play('stamp'); g.play('ooh', { delay: 0.1 }); await g.wait(1.9); return { r: from[k]!, said };
  } finally { wrap.remove(); g.hud.timer(null); }
  try {
    g.rest(`${who.name} is choosing`, g.all.filter(p => p !== who), 'Shout your advice!');
    g.pad(who, { k: 'pick', ask: 'What happens next?', cols: 1, opts: from.map((r, i) => ({ t: name(r), c: COLOURS[i], e: SIGN[r.id] })), end: g.ms + 9000, calm: true });
    g.fx(who, { m: 'YOU CHOOSE!', v: [80, 40, 80], s: 'chime', ms: 900 }); g.play('drum');
    from.forEach((_, i) => g.play('paper', { delay: 0.15 + i * 0.12, rate: 0.9 + i * 0.1 }));
    void g.say('choose', { p: who, now: true }).catch(() => {});
    await g.gather({ secs: 9, who: [who], done: p => p.choice >= 0 });
    const said = who.choice >= 0, k = said ? who.choice : g.rng.int(0, from.length - 1), r = from[k]!;
    cards.forEach((c, i) => c.classList.add(i === k ? 'yes' : 'no'));
    g.play('stamp'); g.play('ooh', { delay: 0.1 }); if (said) g.fx(who, { m: 'So be it!', s: 'win', ms: 900 });
    void g.say(said ? 'choose.done' : 'choose.none', { now: true }).catch(() => {});
    await g.wait(1.9); return { r, said };
  } finally { wrap.remove(); g.hud.timer(null); }
}
