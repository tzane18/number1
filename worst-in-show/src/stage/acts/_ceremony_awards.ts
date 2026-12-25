import { STARS } from '../../content/stars';
import { inkBox, measure } from '../../shared/doodle';
import { ordinal, type Rng } from '../../shared/rng';
import type { Player } from '../players';

/** What somebody gets, and the honest reason for it. */
export interface Award { title: string; why: string }
interface Idea { t: string; why: string | ((p: Player) => string); /** 0 is impossible, 1 is anybody, more is made for them */ fit?: (p: Player, place: number, of: number) => number }

/** A prize from earlier tonight that mentions something: the best reasons are the ones that really happened. */
const heard = (p: Player, re: RegExp) => p.prizes.find(q => re.test(q.why))?.why.replace(/[.\s]+$/, '') ?? '';
const after = (t: string, re: RegExp): Idea => ({ t, why: p => heard(p, re), fit: p => (heard(p, re) ? 7 : 0) });
const times = (n: number) => (['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const worsts = (p: Player) => p.prizes.filter(q => q.title === 'Worst in Show').length;
const bests = (p: Player) => p.prizes.filter(q => q.title === 'Best in Show').length;
const seen = (p: Player) => (p.d && !p.d.n && inkBox(p.d) ? measure(p.d) : null);
/** what somebody came as, if they picked a character: "fox", but "T-Rex" */
const came = (p: Player) => { const n = STARS.find(s => s.id === p.d?.n)?.name ?? ''; return /[^A-Za-z ]|[a-z][A-Z]/.test(n) ? n : n.toLowerCase(); };

const IDEAS: Idea[] = [
  // ---- things that happened tonight
  after('Services to Custard', /custard/i), after('Distinguished Conduct on a Cheese', /cheese/i), after('Best Use of a Cabbage', /cabbage/i), after('Good Relations with Cattle', /\b(cow|bull|cattle)/i),
  after('Friend of the Goose', /goose|geese|chicken/i), after('Loudest Exit', /\b(burst|bang|popped|exploded|balloon|pin)\b/i), after('Most Scenic Route', /snail|slow|overtaken|faint|puff/i), after('Bravest Night Visitor', /grandma|slipper|woke|biscuit|snore/i),
  after('Own Personal Time Zone', /second|early|too late|o'clock|clock/i), after('Creative Mathematics with Cake', /cake|percent|slice|crumb/i), after('Deepest First Impression', /parachute|ground|hole|crater|splat/i), after('Finest Mud Bath', /mud|rope|tug/i),
  after('Most Dramatic Sit Down', /chair|cushion|sat |seat/i), after('Slowest to Let Go', /parcel|pocket|soot|held on|hung on/i), after('Close Friend of a Hedge', /hedge|jump|sofa|washing/i), after('A Place in Art History', /museum|toilet|drew|drawing|gallery|paint/i),
  after('A Dance Nobody Taught', /danc|beat|kick|rhythm|wiggle/i), after('Longest Unplanned Flight', /metre|flew|flight|sky|launched/i), after('Head for Heights', /throne|climb|tower|ledge/i), after('Most Talked About', /guess|vote|thought/i),
  { t: 'Moment of the Evening', why: p => p.prizes[p.prizes.length - 1]?.why.replace(/[.\s]+$/, '') ?? '', fit: p => (p.prizes.some(q => q.why) ? 4 : 0) },
  { t: 'Lifetime Achievement in One Night', why: p => `${cap(times(worsts(p)))} separate disasters, each better than the last`, fit: p => (worsts(p) > 1 ? 8 : 0) },
  { t: 'The Full Range', why: () => 'Was both the best and the worst, on the same evening', fit: p => (worsts(p) && bests(p) ? 8.5 : 0) },
  { t: 'Friend of the First Aid Box', why: p => `Wearing ${times(p.wear.plasters)} sticking plasters, and wearing them well`, fit: p => (p.wear.plasters > 1 ? 6 : 0) },
  // ---- how they are built
  { t: 'Immovable Object', why: () => 'Extremely hard to push over. We tried', fit: p => (p.body.heft > 1.1 ? 3.2 : 0) }, { t: 'Smoothest Roller', why: () => 'Rolls where others merely fall', fit: p => (p.body.round > 0.72 ? 3.2 : 0) },
  { t: 'Longest Stride in the County', why: () => 'Two steps where others need three', fit: p => (p.body.stride > 1.09 ? 3.2 : 0) }, { t: 'Firmest Footing', why: () => 'Stood its ground, mostly on purpose', fit: p => (p.body.grip > 1.1 ? 3.1 : 0) },
  { t: 'Most Air Resistance', why: () => 'Falls more slowly than physics recommends', fit: p => (p.body.drag > 1.1 ? 3.1 : 0) }, { t: 'Lightest on Its Feet', why: () => 'One good sneeze and it was away', fit: p => (p.body.heft < 0.9 ? 3 : 0) },
  { t: 'Best Lookout', why: p => `Kept all ${times(p.d!.e.length)} eyes on everything`, fit: p => ((p.d?.e.length ?? 0) > 2 ? 3.6 : 0) }, { t: 'Most Colours at Once', why: p => `${cap(times(seen(p)!.colours))} colours and no regrets`, fit: p => ((seen(p)?.colours ?? 0) > 3 ? 3.4 : 0) },
  { t: 'Attention to Detail', why: p => `Made of ${seen(p)!.strokes} separate lines. Somebody cared`, fit: p => ((seen(p)?.strokes ?? 0) > 16 ? 3.2 : 0) }, { t: 'Elegant Economy', why: p => `Made of just ${times(seen(p)!.strokes)} lines. None were wasted`, fit: p => { const n = seen(p)?.strokes ?? 0; return n > 1 && n < 6 ? 3 : 0; } },
  { t: 'Most Convincing Costume', why: p => `Nobody noticed that this was not a real ${came(p)}`, fit: p => (came(p) ? 3.5 : 0) }, { t: 'Professional Good Looks', why: () => 'Arrived like that. Left like that. Respect', fit: p => (came(p) ? 3.3 : 0) },
  { t: 'Deepest Into the Role', why: p => `Will probably still be a ${came(p)} tomorrow`.replace(/ a (?=[aeio])/i, ' an '), fit: p => (came(p) ? 3.3 : 0) },
  { t: 'Exactly in the Middle', why: () => 'As many above as below. Perfect balance', fit: (_, i, n) => (n > 4 && n % 2 === 1 && i === (n - 1) / 2 ? 5 : 0) }, { t: 'Holding Everybody Else Up', why: () => 'Every great tower needs foundations', fit: (_, i, n) => (i === n - 1 ? 4.4 : 0) },
  // ---- anybody could win these, which is what makes them special
  { t: 'Smartest Shoes', why: p => `The ${p.cn.toLowerCase()} ones. Very well chosen` }, { t: 'Best Supporting Vegetable', why: 'Stood near greatness and improved it' }, { t: 'Most Convincing Nod', why: 'Looked exactly as if they knew the rules' }, { t: 'Bravest Trousers', why: 'They held. Only just, but they held' },
  { t: 'Quiet Menace', why: 'The judges did not dare look away' }, { t: 'Excellent Queueing', why: 'Waited beautifully. Pushed only once' }, { t: 'Best Entrance Through a Floor', why: 'Very few contestants bounce that well' }, { t: 'Least Surprised', why: 'Saw it all coming and told nobody' },
  { t: 'Most Improved Since Tea', why: 'Before tea it was touch and go' }, { t: 'Outstanding Use of Elbows', why: 'Both of them, at the same time' }, { t: 'Keeping a Straight Face', why: 'For very nearly four seconds' }, { t: 'Best Speech, Unfinished', why: 'Sadly we had to open the floor' },
  { t: 'Unexpected Dignity', why: 'It came from nowhere and left quickly' }, { t: 'Most Reliable Wobble', why: 'You could set your watch by it' }, { t: 'Loyalty to a Bad Plan', why: 'Never changed it. Not once' }, { t: 'Best Friend of the Band', why: 'Clapped in nearly all the right places' },
  { t: 'Most Graceful Panic', why: 'Arms everywhere, face perfectly calm' }, { t: 'Suspiciously Good Manners', why: 'Said sorry to the furniture' }, { t: 'Best Wave', why: 'Firm, friendly, slightly too long' }, { t: 'Heart of a Lion', why: 'Knees of a flamingo' },
  { t: 'Respect for Biscuits', why: 'Not one was left behind' }, { t: 'Advanced Standing About', why: 'Many try it. Few have the calves' }, { t: 'Making It Look Difficult', why: 'It was not that difficult' }, { t: 'Most Mysterious Smile', why: 'What do they know?' },
  { t: 'Emotional Support', why: 'We all felt very supported' }, { t: 'Loudest Silent Protest', why: 'Said nothing. Everybody heard it' }, { t: 'Good Behaviour Near Jelly', why: 'The jelly has asked to say thank you' }, { t: 'Most Likely to Be Asked Back', why: 'The goose insists on it' },
  { t: 'Best Excuse', why: 'It involved the sun, the wind and a duck' }, { t: 'Courage in a Cardigan', why: 'There was no cardigan. There was courage' }, { t: 'Finest Dramatic Pause', why: 'We are still not sure it has ended' }, { t: 'Perfect Attendance', why: 'Turned up, and then stayed' },
];

/** One award each, never the same one twice, not even in the next show, and the ones with a true story behind them go first. `had` knows what everybody has from earlier shows. */
export function shareOut(order: Player[], rng: Rng, had: Record<string, string[]>): Map<Player, Award> {
  const out = new Map<Player, Award>(), used = new Set<Idea>(), all: { p: Player; a: Idea; v: number }[] = [];
  order.forEach((p, i) => { for (const a of IDEAS) { const f = a.fit ? a.fit(p, i, order.length) : 1; if (f > 0 && !had[p.pid]?.includes(a.t)) all.push({ p, a, v: f + rng.next() * 0.9 }); } });
  all.sort((x, y) => y.v - x.v);
  for (const { p, a } of all) { if (out.has(p) || used.has(a)) continue; used.add(a); out.set(p, { title: a.t, why: typeof a.why === 'function' ? a.why(p) : a.why }); }
  for (const [p, a] of out) (had[p.pid] ??= []).push(a.title);
  order.forEach((p, i) => { if (!out.has(p)) out.set(p, { title: `Special Prize Number ${i + 1}`, why: 'We ran out of names, never of admiration' }); });
  return out;
}

const UNITS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
const CARD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const inWords = (n: number): string => (n < 20 ? CARD[n]! : n < 100 ? TENS[Math.floor(n / 10)]! + (n % 10 ? ' ' + CARD[n % 10]! : '') : String(n));
export const nth = (n: number): string => (n <= 20 ? UNITS[n]! : n === 30 ? 'thirtieth' : n < 40 ? TENS[Math.floor(n / 10)]! + ' ' + UNITS[n % 10]! : ordinal(n));
/** "Wednesday the twenty third of December, twenty twenty six" */
export function dateInWords(d = new Date()): string {
  const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]!, month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getMonth()]!, y = d.getFullYear() % 100;
  return `${day} the ${nth(d.getDate())} of ${month}, twenty ${y < 10 ? 'oh ' : ''}${inWords(y)}`;
}
export const placeWords = (i: number, n: number) => `${cap(nth(i))} place out of ${inWords(n)}`;
