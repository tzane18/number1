import type { Doodle } from '../../shared/doodle';
import type { Game, Trap } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { GOOSE, PIANO, trapJelly } from './_climb-set';

/**
 * What all the grand finals have in common. None of them looks like another one, and none of them ends like another one, but some things are the
 * same everywhere: a trap carries the name of whoever sent it, the leaders of the evening begin with a small advantage that everybody can see,
 * and no creature of the house takes the throne away from real people.
 */
export { GOOSE, PIANO, trapJelly };

/** Something that goes wrong on purpose. */
export interface Nasty {
  what: Trap;
  /** whoever chose it, or nobody: then the house has had an idea of its own */ by: Player | null;
  /** "Goose, by Ruth" */ label: string;
  /** when it comes, on the clock you gave to `nasties` */ at: number;
  /** the commentators mention this one */ aloud: boolean;
}
const NAME: Record<Trap, string> = { goose: 'Goose', jelly: 'Jelly', piano: 'Piano' }, SELF: Record<Trap, string> = { goose: 'Goose, by itself', jelly: 'Jelly, by mistake', piano: 'Piano, by accident' }, KINDS: Trap[] = ['goose', 'jelly', 'piano'];

/**
 * Tonight's traps, spread over the time between `from` and `to`. The people who were Worst in Show have sent between none and six, in any mixture: five
 * pianos are possible. The house adds what nobody has thought of, so there are always about three. These are the surprises of a final, so each needs a moment of its own:
 * they come at least `gap` seconds apart, and only when there is no more room do two of them come together.
 */
export function nasties(g: Game, from: number, to: number, gap = 6): Nasty[] {
  const room = Math.max(1, Math.floor((to - from) / gap) + 1), list: { what: Trap; by: Player | null }[] = g.traps.map(t => ({ what: t.what, by: t.p })), want = Math.min(room, Math.max(3, list.length));
  const spare = g.rng.shuffle(KINDS.filter(k => !list.some(t => t.what === k))); while (list.length < want) list.push({ what: spare.pop() ?? g.rng.pick(KINDS), by: null });
  // two of a kind do not follow each other as long as there is something else
  const heaps = new Map(KINDS.map(k => [k, g.rng.shuffle(list.filter(t => t.what === k))])), out: typeof list = []; let last: Trap | '' = '';
  while (out.length < list.length) { const l = KINDS.filter(k => heaps.get(k)!.length), some = l.filter(k => k !== last), from_ = some.length ? some : l, most = Math.max(...from_.map(k => heaps.get(k)!.length)), k = g.rng.pick(from_.filter(q => heaps.get(q)!.length === most)); out.push(heaps.get(k)!.pop()!); last = k; }
  const slots = Math.min(out.length, room), step = slots > 1 ? (to - from) / (slots - 1) : 0; let said = 0;
  return out.map((t, i) => ({ ...t, label: t.by ? `${NAME[t.what]}, by ${t.by.name}` : SELF[t.what], at: from + step * (i < slots ? i : slots - 1 - ((i - slots) % slots)), aloud: !!t.by && said++ % 2 === 0 })).sort((a, b) => a.at - b.at);
}
/**
 * Says whose fault this is: on the television, and to whoever sent it. Call it when the thing appears, at least a second before it can hurt anybody.
 * `u` is the thing itself if it is a puppet, and then it carries the label.
 */
export function blame(g: Game, n: Nasty, u?: Puppet, secs = 4) {
  const c = n.by?.c ?? '#24305e'; if (u) g.world.tag(u, n.label, { c, secs, size: 1.15 }); else g.hud.toast(n.label, c, Math.min(secs, 2.6));
  if (!n.by) return; g.fx(n.by, { m: `YOUR ${NAME[n.what].toUpperCase()}!`, sub: 'Enjoy', v: [60, 40, 60], s: 'chime', ms: 1300 }); if (n.aloud) void g.say('final.trap', { p: n.by }).catch(() => {});
}
/** Whoever sent something rides on it, waving. A small puppet of their own contestant: move it along with the thing. */
export function rider(g: Game, by: Player, scale = 0.6): Puppet { const u = g.world.extra((by.look ?? by.d ?? GOOSE) as Doodle, by.c); u.scale = scale; u.mood = 'cheer'; return u; }

/** The leaders of the evening, best first: two of a small family, three otherwise. Nobody when there are no points yet (a final can be played on its own), and nobody from the house. */
export function leaders(g: Game): Player[] { return g.players.filter(p => p.score > 0 && !g.extra(p)).sort((a, b) => b.score - a.score).slice(0, g.players.length <= 4 ? 2 : 3); }
/** Everybody who may win: whoever belongs to the house does not, as long as two real people play. Get the house out of the way before the end, and make it funny. */
export function rivals(g: Game): Player[] { return g.players.filter(p => !g.extra(p)); }
/** `world.slow` slows the picture down and nothing else: `g.loop` runs on at full speed, and time stamps are real milliseconds. Everything that moves by itself has to use this instead of dt. */
export function slowed(g: Game, dt: number) { return dt * g.world.slow; }
