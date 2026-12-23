import { Pen } from '../../content/sketch';
import { inkBox, thin, type Doodle } from '../../shared/doodle';
import type { Rng } from '../../shared/rng';

/**
 * The paper side of "You Do the Rest": the drawer of scribbles everybody starts from,
 * what robots make of them, and what Sir Reginald thinks they are called.
 */
const W = 32;
const curve = (n: number, f: (t: number) => [number, number]): Doodle => { const p: number[] = []; for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); p.push(Math.round(x), Math.round(y)); } return { s: [{ c: 0, w: W, p }], e: [] }; };
const TAU = Math.PI * 2;

/** Nothing in here should look like anything. That is the whole job. */
export const SCRIBBLES: Doodle[] = [
  // a loop the loop that lost its nerve
  curve(40, t => [250 + t * 480 - Math.sin(t * TAU) * 150, 560 - Math.sin(t * Math.PI) * 60 - (1 - Math.cos(t * TAU)) * 120]),
  // a crooked zigzag with a curl on the end
  { s: [{ c: 0, w: W, p: [260, 420, 400, 300, 440, 560, 590, 380, 640, 640, 760, 600, 770, 510, 700, 500, 690, 560] }], e: [] },
  // two unequal loops
  curve(44, t => { const a = t * TAU; return [500 + Math.sin(a) * (t < 0.5 ? 210 : 130), 520 - Math.sin(a * 2) * (t < 0.5 ? 150 : 90) + t * 40]; }),
  // a spiral with a long tail
  curve(48, t => { const a = t * TAU * 1.7, r = 30 + t * 150; return t < 0.85 ? [440 + Math.cos(a) * r, 470 + Math.sin(a) * r] : [440 + Math.cos(0.85 * TAU * 1.7) * 158 + (t - 0.85) * 1900, 470 + Math.sin(0.85 * TAU * 1.7) * 158 + (t - 0.85) * 500]; }),
  // three humps, each less sure of itself
  curve(42, t => [220 + t * 560, 600 - Math.abs(Math.sin(t * Math.PI * 3)) * (240 - t * 130)]),
  // most of a box, with a bump
  { s: [{ c: 0, w: W, p: [380, 340, 350, 480, 370, 640, 500, 660, 640, 650, 655, 560, 740, 530, 730, 440, 650, 430, 640, 350] }], e: [] },
  // cursive nonsense
  curve(60, t => [240 + t * 500 - Math.sin(t * TAU * 3) * 75, 520 + Math.cos(t * TAU * 3) * (70 + t * 70)]),
  // a wobbly staircase
  { s: [{ c: 0, w: W, p: [270, 660, 280, 540, 420, 545, 415, 430, 560, 440, 565, 320, 720, 330, 735, 420] }], e: [] },
  // an open bean and its whisker
  { s: [curve(30, t => { const a = 0.6 + t * 5.1; return [480 + Math.cos(a) * 190 + Math.cos(a * 2) * 40, 500 + Math.sin(a) * 130]; }).s[0]!, { c: 0, w: W, p: [690, 350, 760, 300, 800, 330] }], e: [] },
  // a knot
  curve(56, t => { const a = t * TAU; return [500 + Math.sin(a * 2) * 190 + Math.sin(a) * 50, 500 + Math.sin(a * 3 + 0.5) * 140]; }),
  // a hook and a dash that do not know each other
  { s: [curve(26, t => { const a = -2.4 + t * 4.2; return [430 + Math.cos(a) * 130, 430 + Math.sin(a) * 130 + t * 90]; }).s[0]!, { c: 0, w: W, p: [600, 640, 690, 600, 780, 610] }], e: [] },
  // a slope that changes its mind
  curve(34, t => [230 + t * 540, 640 - t * 260 + Math.sin(t * 9) * 95]),
  // a spring that has been sat on
  curve(60, t => [270 + t * 440 + Math.cos(t * TAU * 4) * 60, 500 + Math.sin(t * TAU * 4) * (170 - t * 100) + t * 60]),
  // two arches that are not speaking
  { s: [curve(18, t => [250 + t * 210, 560 - Math.sin(t * Math.PI) * 230]).s[0]!, curve(18, t => [560 + t * 200, 420 + Math.sin(t * Math.PI) * 190]).s[0]!], e: [] },
  // a dropped stitch and what it left behind
  { s: [{ c: 0, w: W, p: [610, 270, 420, 350, 590, 470, 450, 560, 500, 700, 400, 690] }, { c: 0, w: W, p: [670, 640, 760, 590] }], e: [] },
  // a question that forgot what it was asking
  curve(40, t => { const a = -2.7 + t * 5.2; return t < 0.75 ? [500 + Math.cos(a) * (150 - t * 30), 420 + Math.sin(a) * 140] : [500 + Math.cos(-2.7 + 0.75 * 5.2) * 127 - (t - 0.75) * 420, 420 + Math.sin(-2.7 + 0.75 * 5.2) * 140 + (t - 0.75) * 620]; }),
  // a lopsided triangle with the door left open
  { s: [{ c: 0, w: W, p: [350, 610, 480, 330, 540, 350, 740, 640, 520, 660, 500, 590] }], e: [] },
  // a wave, waving
  curve(44, t => [230 + t * 540 + Math.sin(t * TAU * 2) * 70, 520 + Math.sin(t * TAU * 1.5 + 0.6) * 150]),
  // three dashes in no particular order
  { s: [{ c: 0, w: W, p: [290, 380, 400, 460] }, { c: 0, w: W, p: [470, 640, 620, 610, 640, 540] }, { c: 0, w: W, p: [610, 330, 740, 380, 700, 440] }], e: [] },
  // a lasso that missed
  curve(48, t => (t < 0.7 ? [420 + Math.cos(t * 9 - 1) * 150, 420 + Math.sin(t * 9 - 1) * 105] : [420 + Math.cos(5.3) * 150 + (t - 0.7) * 900, 420 + Math.sin(5.3) * 105 + Math.sin((t - 0.7) * 10) * 300])),
  // a comb with ideas of its own
  { s: [{ c: 0, w: W, p: [260, 400, 740, 430] }, { c: 0, w: W, p: [360, 410, 340, 610] }, { c: 0, w: W, p: [540, 420, 580, 560, 530, 600] }], e: [] },
  // half an eight and a full stop
  { s: [curve(30, t => { const a = t * 4.6 - 0.4; return [470 - Math.sin(a) * 130 + t * 70, 440 - Math.cos(a) * 110 + t * 180]; }).s[0]!, { c: 0, w: 46, p: [330, 650, 334, 654] }], e: [] },
  // a bracket hugging a wiggle
  { s: [curve(18, t => { const a = 2.1 + t * 2.1; return [470 + Math.cos(a) * 200, 500 + Math.sin(a) * 230]; }).s[0]!, curve(24, t => [450 + t * 320, 500 + Math.sin(t * TAU * 1.5) * 90]).s[0]!], e: [] },
];
/** what the return visits do to a robot's best intentions */
export function spoil(d: Doodle, rule: string, r: Rng): Doodle {
  if (rule === 'one') return { s: [{ c: d.s[0]?.c ?? 0, w: 26, p: d.s.flatMap(k => k.p) }], e: [] };
  const turn = (p: number[], a: number, x: number, y: number) => { const q: number[] = [], c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < p.length; i += 2) { const u = p[i]! - 500, v = p[i + 1]! - 500; q.push(500 + u * c - v * s + x, 500 + u * s + v * c + y); } return q; };
  return { s: d.s.map((k, i) => ({ ...k, p: rule === 'turn' ? turn(k.p, i * 0.22 + r.range(-0.2, 0.2), 0, 0) : turn(k.p, r.range(-0.25, 0.25), r.range(-85, 85), r.range(-85, 85)) })), e: [] };
}

/** Lighter copy for phones: people draw enormous scribbles and every voter gets six of them. */
export function light(d: Doodle): Doodle {
  let eps = 3.2, s = d.s, n = Infinity;
  for (let i = 0; i < 6 && n > 1500; i++, eps *= 1.7) { s = d.s.map(k => ({ c: k.c, w: k.w, p: thin(k.p, eps) })); n = s.reduce((a, k) => a + k.p.length, 0); }
  // cut-outs invent a pair of eyes for anything that has none: a tiny one keeps paintings honest
  const b = inkBox(d); return { s, e: d.e.length ? d.e : [[Math.round(b ? b.x + b.w / 2 : 500), Math.round(b ? b.y + b.h / 2 : 500), 1]] };
}

/** how many different things a robot can think of, not counting pure feeling */
export const IDEAS = 11;
/** What a computer player adds. Some are gifted. Some have found the brown. */
export function continueIt(start: Doodle, r: Rng, skill: number, idea: number): Doodle {
  const b = inkBox(start)!, x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = b.w / 2, ry = b.h / 2;
  const k = r.int(1, 9), k2 = r.int(1, 8), n = new Pen(6 + (1 - skill) * 14, r.int(1, 900));
  const ideas: (() => void)[] = [
    // hair on somebody very surprised
    () => { const hy = Math.min(700, y1 + 130); n.oval(0, 22, cx, hy, 190, 200).dot(1, 60, cx - 130, hy + 60).dot(1, 60, cx + 130, hy + 60).oval(1, 22, cx, hy + 100, 45, 55).eyes([cx - 75, hy - 30, 62], [cx + 75, hy - 30, 54]); },
    // a beast with a leg at each end and two spare
    () => { for (let i = 0; i < 4; i++) { const x = x0 + b.w * (0.1 + i * 0.27); n.line(0, 24, x, cy + ry * 0.6, x - 10, y1 + 190).line(k, 34, x - 10, y1 + 195, x + 45, y1 + 200); } n.oval(k, 40, Math.max(130, x0 - 60), y0 + 20, 95, 85).line(k2, 26, x1 - 10, cy, Math.min(960, x1 + 120), cy - 150).eyes([Math.max(105, x0 - 90), y0, 40], [Math.max(170, x0 - 25), y0, 46]); },
    // a car with a passenger who did not agree to this
    () => { n.scrub(k, 60, x0 - 30, y1 + 20, x1 + 30, y1 + 110, 4).line(0, 24, x0 - 60, y1 + 130, x0 - 60, y1 + 10, x1 + 60, y1 + 10, x1 + 60, y1 + 130, x0 - 60, y1 + 130).oval(0, 30, x0 + 40, y1 + 150, 65, 65).oval(0, 30, x1 - 40, y1 + 150, 65, 65).oval(k2, 28, cx, y0 - 90, 75, 80).eyes([cx - 30, y0 - 105, 34], [cx + 35, y0 - 105, 34]); },
    // a snail, late for something
    () => { n.oval(k, 34, cx, cy, rx + 60, ry + 70).line(9, 60, x0 - 170, y1 + 95, cx, y1 + 110, x1 + 130, y1 + 100).line(9, 40, x0 - 150, y1 + 80, x0 - 170, cy - 20).line(9, 26, x0 - 170, cy - 20, x0 - 200, cy - 110).line(9, 26, x0 - 165, cy - 20, x0 - 120, cy - 120).eyes([Math.max(60, x0 - 200), cy - 130, 40], [Math.max(140, x0 - 118), cy - 140, 40]); },
    // a fish that has seen the bill
    () => { n.oval(k, 32, cx, cy, rx + 90, ry + 90).line(k, 32, x1 + 85, cy, Math.min(980, x1 + 200), cy - 120, Math.min(980, x1 + 190), cy + 120, x1 + 85, cy).oval(5, 14, x0 - 150, y0 - 60, 28, 28).oval(5, 14, x0 - 120, y0 - 150, 40, 40).line(1, 20, x0 - 70, cy + 40, x0 - 10, cy + 60).eyes([x0 - 10, cy - 40, 56]); },
    // somebody wearing it as a hat, with confidence
    () => { const hy = y1 + 100; n.oval(0, 22, cx, hy, 105, 110).line(0, 24, cx, hy + 110, cx, 930).line(k, 30, cx - 170, hy + 230, cx, hy + 170, cx + 170, hy + 120).line(1, 18, cx - 45, hy + 45, cx, hy + 70, cx + 50, hy + 40).eyes([cx - 40, hy - 15, 36], [cx + 42, hy - 15, 36]); },
    // a flower that has been told off
    () => { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; n.oval(k, 40, cx + Math.cos(a) * (rx + 70), cy + Math.sin(a) * (ry + 70), 60, 60); } n.line(4, 34, cx, y1 + 110, cx + 20, 940).line(4, 44, cx + 10, 860, cx + 150, 790).eyes([cx - 60, cy, 56], [cx + 60, cy, 56]); },
    // spaghetti, served
    () => { n.line(k, 34, x0 - 90, cy + 20, x0 - 20, y1 + 190, x1 + 20, y1 + 190, x1 + 90, cy + 20, x0 - 90, cy + 20).scrub(k, 60, x0, cy + 90, x1, y1 + 140, 4).line(10, 18, cx - 80, y0 - 40, cx - 110, y0 - 110, cx - 70, y0 - 180).line(10, 18, cx + 60, y0 - 40, cx + 30, y0 - 110, cx + 70, y0 - 190).oval(1, 50, cx + 40, cy, 25, 25); },
    // a kite and its regrets
    () => { n.line(k, 26, cx, y0 - 130, x1 + 110, cy, cx, y1 + 120, x0 - 110, cy, cx, y0 - 130).line(0, 12, cx, y1 + 120, cx - 60, y1 + 180, cx + 30, y1 + 240, 220, 900).line(0, 18, 200, 960, 200, 880, 150, 910).oval(0, 16, 200, 845, 36, 36).eyes([cx - 60, cy, 48], [cx + 60, cy, 48]); },
    // weather, with opinions
    () => { n.scrub(4, 90, 40, 900, 960, 960, 3).line(9, 40, 180, 880, 180, 700).oval(4, 90, 180, 640, 70, 60).oval(3, 60, 840, 170, 70, 70).line(3, 26, 840, 40, 840, 10).line(3, 26, 710, 170, 670, 170).line(3, 26, 745, 265, 715, 300); for (let i = 0; i < 5; i++) n.line(5, 22, x0 + (b.w * i) / 4, y1 + 40, x0 + (b.w * i) / 4 - 20, y1 + 110); n.eyes([cx - 60, cy, 50], [cx + 60, cy + 10, 50]); },
    // a committee
    () => { n.oval(k, 36, cx, cy, rx + 80, ry + 100).line(1, 30, cx - 120, cy + ry + 20, cx, cy + ry + 60, cx + 130, cy + ry + 10).line(0, 22, x0, y1 + 80, x0 - 60, 920).line(0, 22, x1, y1 + 80, x1 + 50, 920).eyes([cx - 150, cy - 60, 50], [cx - 40, cy - 90, 66], [cx + 80, cy - 50, 44], [cx + 170, cy - 80, 58], [cx, cy + 20, 36]); },
    // pure feeling
    () => { n.oval(k, 60, cx, cy, rx + 90, ry + 60, 1, 2).oval(k2, 44, cx + 30, cy - 20, rx * 0.8, ry + 130, 2, 1.7).scrub(k, 40, x0, y0 - 60, x1, y0 + 30, 5); },
  ];
  ideas[skill < 0.36 && r.chance(0.6) ? IDEAS : idea % IDEAS]!();
  return n.done();
}

/** Printed on the little plates. Under 24 letters, so they can be read from the sofa. */
export const TITLES = [
  'Monday', 'Two Geese, One Secret', 'The Wrong Trousers', 'My Accountant, Dancing', 'Hope, Slightly Damp', 'Before the Sandwich', 'After the Sandwich', 'Nobody Told Kevin', 'Soup, a Love Story', 'The Third Cousin',
  'Still Life, Barely', 'A Very Long Weekend', 'It Followed Me Home', 'Ambition, with Knees', 'The Ghost of Lunch', 'Weather, Personally', 'Please Hold', 'Lost Property', 'The Duke in the Bath', 'Joy, from Behind',
  'Not a Hedgehog', 'The Interview', 'Fear of Trampolines', 'We Need to Talk', 'Gravy at Midnight', 'The Lonely Elbow', 'Someone Ate the Map', 'Yes, but Louder', 'The Last Warm Day', 'Doris Knows',
  'A Cough in Church', 'The Moon Owes Me Money', 'Untitled, on Purpose', 'Escape from Tuesday', 'Truth, Wearing a Hat', 'The Big Decision', 'Half a Plan', 'Cousin of the Sea', 'The Quiet Trombone', 'Sorry About the Sofa',
  'A Polite Explosion', 'Goodbye, Biscuit', 'The Neighbour Returns', 'Seven Minutes Late', 'Courage, in Socks', 'The Unopened Letter', 'Wind, Mostly', 'What the Cat Saw',
  'Dave, Eventually', 'The Last Crisp', 'A Shy Volcano', 'Tea with the Enemy', 'I Can Explain', 'Knees of Destiny', 'The Wet Philosopher', 'Do Not Open', 'Auntie in Orbit', 'The Other Sock',
  'Mild Panic', 'Almost a Horse', 'The Sausage Decides', 'Forgive Me, Linda', 'Big Feelings, Small Hat', 'The Ladder Knew', 'Ghost with a Permit', 'Lunch Is Cancelled',
];
/** For people who handed in the scribble exactly as it came. */
export const BLANKS = ['Less Is Less', 'The Artist Was Out', 'Silence, in Ink', 'I Was Told to Finish'];
