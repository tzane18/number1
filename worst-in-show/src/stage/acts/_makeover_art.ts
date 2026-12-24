import { Pen, SAMPLES } from '../../content/sketch';
import type { Lines } from '../../content/lines';
import { sheet, thingOf } from '../../content/wardrobe';
import { crownAt } from '../../shared/body';
import { inkBox, summit, type Doodle, type Stroke } from '../../shared/doodle';
import type { Rng } from '../../shared/rng';

/** Everything that is drawn or said during The Makeover. */

export const GLOVE = new Pen(4, 101).line(6, 70, 270, 500, 270, 760).line(0, 22, 225, 460, 325, 450, 330, 800, 225, 810, 225, 460).oval(0, 24, 520, 640, 200, 165).line(0, 24, 385, 520, 370, 330, 405, 190, 480, 170, 525, 250, 515, 470).line(0, 18, 600, 560, 715, 560).line(0, 18, 610, 640, 725, 640).line(0, 18, 600, 720, 700, 720).done();

const SOCK = new Pen(6, 111).line(8, 130, 400, 200, 410, 560, 520, 700, 700, 740).line(11, 30, 330, 300, 480, 300).line(1, 34, 340, 330, 475, 330).line(1, 34, 345, 450, 480, 450).line(0, 20, 325, 130, 330, 600, 480, 800, 740, 820, 780, 700, 560, 640, 480, 520, 475, 130, 325, 130).done();
const FISH = new Pen(7, 112).scrub(5, 60, 300, 420, 620, 590, 6).oval(0, 20, 460, 510, 230, 130).line(5, 60, 700, 500, 820, 420, 810, 610, 700, 520).line(0, 20, 680, 500, 860, 360, 840, 660, 680, 520).line(2, 26, 420, 420, 490, 320, 570, 410).dot(0, 60, 340, 480).line(0, 14, 250, 560, 320, 570).done();
const CHAIR = new Pen(5, 113).line(9, 56, 330, 140, 340, 520, 700, 520).line(9, 50, 345, 520, 340, 860).line(9, 44, 330, 200, 460, 210).line(9, 44, 335, 330, 470, 330).line(9, 50, 620, 520, 640, 690, 590, 730).line(0, 16, 300, 110, 305, 890).line(0, 16, 365, 120, 372, 480, 740, 480, 735, 555, 375, 560, 372, 880).line(0, 16, 600, 560, 612, 680, 580, 730, 625, 745, 650, 790, 680, 720, 655, 560).done();
const BOOT = new Pen(5, 114).scrub(7, 60, 380, 180, 520, 680, 7).line(7, 100, 420, 740, 720, 760).line(0, 22, 340, 130, 345, 830, 800, 830, 790, 700, 560, 640, 555, 130, 340, 130).line(3, 26, 350, 240, 545, 240).done();
const PANTS = new Pen(6, 115).scrub(8, 80, 270, 330, 730, 520, 4).line(8, 90, 320, 520, 330, 640).line(8, 90, 670, 520, 670, 640).line(0, 22, 220, 280, 780, 280, 790, 700, 560, 710, 505, 560, 440, 710, 210, 700, 220, 280).dot(11, 60, 360, 420).dot(1, 50, 360, 420).dot(1, 50, 520, 390).dot(1, 50, 660, 460).dot(1, 50, 300, 600).dot(1, 50, 690, 610).done();
const TEAPOT = new Pen(5, 116).scrub(4, 80, 360, 430, 640, 680, 5).oval(0, 22, 500, 560, 190, 160).line(0, 22, 680, 560, 790, 470, 830, 390).line(0, 22, 315, 480, 200, 470, 200, 620, 325, 640).line(0, 22, 380, 400, 620, 395).dot(1, 70, 500, 350).done();
const UMBRELLA = new Pen(5, 117).line(1, 130, 300, 380, 500, 270, 700, 380).line(3, 80, 420, 330, 500, 260, 590, 330).line(0, 20, 190, 470, 300, 250, 500, 170, 700, 250, 810, 470, 650, 420, 500, 470, 350, 420, 190, 470).line(9, 34, 500, 470, 500, 830).line(9, 34, 500, 830, 570, 880, 620, 820).done();
const WIG = new Pen(8, 118).scrub(3, 100, 300, 260, 700, 520, 5).oval(0, 24, 330, 340, 110, 100).oval(0, 24, 500, 270, 130, 110).oval(0, 24, 680, 340, 110, 100).oval(0, 24, 290, 520, 100, 110).oval(0, 24, 720, 520, 100, 110).done();
const DUCK = new Pen(5, 119).scrub(3, 80, 340, 520, 690, 700, 5).dot(3, 190, 640, 390).oval(0, 22, 510, 620, 230, 140).oval(0, 22, 650, 390, 110, 105).line(2, 50, 760, 400, 850, 410).dot(0, 44, 680, 360).done();
/** what comes flying out of a changing booth. The number is its height in the world */
export const JUNK: [Doodle, number][] = [[SOCK, 0.85], [FISH, 0.85], [CHAIR, 1.5], [BOOT, 1], [PANTS, 0.9], [TEAPOT, 0.85], [UMBRELLA, 1.25], [WIG, 0.85], [DUCK, 0.8]];

/** and what comes flying out of the wardrobe */
export const LOST: [Doodle, number][] = ([['propeller', 0.8], ['tutu', 0.95], ['snorkel', 0.7], ['locks', 1], ['floatie', 0.95], ['boa', 1], ['cone', 0.95], ['bowtie', 0.55]] as const).map(([id, tall]) => [{ s: sheet(thingOf(id)!).map(({ a: _, ...q }) => q), e: [] }, tall]);

export const CHICKEN = new Pen(6, 121).scrub(11, 60, 330, 480, 620, 700, 4).oval(0, 24, 470, 600, 220, 165).line(0, 24, 600, 500, 640, 380, 650, 280).line(0, 24, 690, 560, 760, 440, 775, 320).oval(0, 24, 705, 270, 85, 80).line(1, 50, 650, 190, 690, 140, 710, 190, 760, 140, 770, 200).line(2, 50, 790, 290, 880, 310, 795, 330).line(1, 40, 770, 370, 775, 410).line(0, 22, 270, 560, 170, 440, 230, 640, 140, 600, 260, 690).line(9, 26, 380, 580, 470, 660, 570, 580).eyes([715, 260, 34]).done();
export const ROSE = new Pen(4, 131).oval(1, 90, 500, 500, 90, 90).oval(0, 24, 500, 500, 160, 150).done();

// ------------------------------------------------------------------ the audience, who came for the canapes
const topHat = (x: number, y: number, k: number): Stroke[] => new Pen(4, 141).line(0, 130 * k, x, y - 50 * k, x, y - 190 * k).line(0, 34 * k, x - 170 * k, y, x + 170 * k, y).line(1, 34 * k, x - 65 * k, y - 45 * k, x + 65 * k, y - 45 * k).done().s;
const bigHat = (x: number, y: number, k: number, c: number): Stroke[] => new Pen(5, 142).line(c, 80 * k, x - 260 * k, y, x + 260 * k, y - 10 * k).line(c, 140 * k, x - 70 * k, y - 70 * k, x + 70 * k, y - 70 * k).dot(3, 100 * k, x + 130 * k, y - 80 * k).line(0, 16 * k, x - 300 * k, y + 40 * k, x + 300 * k, y + 30 * k).done().s;
const pearls = (x: number, y: number, w: number): Stroke[] => { const p = new Pen(2, 143); for (let i = 0; i < 6; i++) { const t = i / 5 - 0.5, X = x + t * w, Y = y + (0.25 - t * t) * w * 0.7; p.dot(0, 52, X, Y).dot(12, 34, X, Y); } return p.done().s; };
export function posh(i: number): Doodle {
  const d = SAMPLES[[1, 3, 7, 5, 8, 0, 4, 2, 9, 6][i % 10]!]!, b = inkBox(d)!, x = headX(d), k = Math.min(1, b.w / 420), e = d.e[0];
  const s = [...d.s, ...(i % 2 ? bigHat(x, b.y + 20, k, [8, 7, 4, 2, 5][i % 5]!) : topHat(x, b.y + 20, k)), ...(i % 3 === 0 ? pearls(b.x + b.w / 2, b.y + b.h * 0.78, b.w * 0.5) : [])];
  if (e && i % 3 === 1) s.push(...new Pen(2, 144).oval(3, 18, e[0], e[1], e[2] + 14, e[2] + 14).line(3, 12, e[0] + e[2], e[1] + 20, e[0] + e[2] + 30, e[1] + 170).done().s);
  return { s, e: d.e };
}
/** where the top of the head is, more or less */
const headX = (d: Doodle) => summit(d)?.x ?? 500;

/** Somebody who has gone to bed walks in what they were wearing. */
export function nightcap(d: Doodle | null): Doodle | null {
  const b = d && inkBox(d); if (!d || !b) return d; const at = d.n ? crownAt(d) : null, x = at ? at.x : headX(d), y = (at ? at.y : b.y) + 24, k = Math.max(b.w, b.h) / 620;
  return { ...d, s: [...d.s, ...new Pen(4, 151).line(6, 90 * k, x - 50 * k, y - 30 * k, x + 50 * k, y - 34 * k).line(6, 60 * k, x, y - 70 * k, x + 80 * k, y - 120 * k, x + 170 * k, y - 60 * k).line(0, 46 * k, x - 100 * k, y, x + 100 * k, y - 6 * k).line(12, 30 * k, x - 100 * k, y, x + 100 * k, y - 6 * k).dot(0, 84 * k, x + 185 * k, y - 20 * k).dot(3, 62 * k, x + 185 * k, y - 20 * k).done().s] };
}

/** One thing to add, for computer players: put where such a thing belongs on whatever they drew. */
export function addOne(d: Doodle | null, r: Rng): Doodle {
  const b = (d && inkBox(d)) ?? { x: 300, y: 300, w: 400, h: 400 }, x = d ? headX(d) : 500, y = b.y + 20, k = Math.max(b.w, b.h) / 560, p = new Pen(6, r.int(1, 900)), c = r.int(1, 8), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  let s: Stroke[];
  switch (r.int(0, 8)) {
    case 0: s = topHat(x, y, k); break;
    case 1: s = bigHat(x, y, k * 0.9, c); break;
    case 2: s = p.line(c, 60 * k, b.x + 30, cy, b.x - 110 * k, cy - 150 * k, b.x - 60 * k, cy + 60 * k, b.x + 30, cy + 30).line(c, 60 * k, b.x + b.w - 30, cy, b.x + b.w + 110 * k, cy - 150 * k, b.x + b.w + 60 * k, cy + 60 * k, b.x + b.w - 30, cy + 30).line(0, 18, b.x + 30, cy, b.x - 150 * k, cy - 190 * k, b.x - 90 * k, cy + 90 * k, b.x + 30, cy + 40).line(0, 18, b.x + b.w - 30, cy, b.x + b.w + 150 * k, cy - 190 * k, b.x + b.w + 90 * k, cy + 90 * k, b.x + b.w - 30, cy + 40).done().s; break;
    case 3: s = p.line(0, 50 * k, cx, b.y + b.h * 0.62, cx - 120 * k, b.y + b.h * 0.66, cx - 190 * k, b.y + b.h * 0.56).line(0, 50 * k, cx, b.y + b.h * 0.62, cx + 120 * k, b.y + b.h * 0.66, cx + 190 * k, b.y + b.h * 0.56).done().s; break;
    case 4: s = p.line(9, 40 * k, x - 40 * k, y, x - 110 * k, y - 170 * k, x - 200 * k, y - 210 * k).line(9, 40 * k, x - 100 * k, y - 140 * k, x - 60 * k, y - 240 * k).line(9, 40 * k, x + 40 * k, y, x + 110 * k, y - 170 * k, x + 200 * k, y - 210 * k).line(9, 40 * k, x + 100 * k, y - 140 * k, x + 60 * k, y - 240 * k).done().s; break;
    case 5: s = p.line(1, 80 * k, cx, b.y + b.h * 0.76, cx - 120 * k, b.y + b.h * 0.68, cx - 120 * k, b.y + b.h * 0.86, cx, b.y + b.h * 0.76, cx + 120 * k, b.y + b.h * 0.68, cx + 120 * k, b.y + b.h * 0.86, cx, b.y + b.h * 0.76).line(0, 16, cx, b.y + b.h * 0.76, cx - 150 * k, b.y + b.h * 0.64, cx - 150 * k, b.y + b.h * 0.9, cx, b.y + b.h * 0.76, cx + 150 * k, b.y + b.h * 0.64, cx + 150 * k, b.y + b.h * 0.9, cx, b.y + b.h * 0.76).done().s; break;
    case 6: s = p.scrub(8, 60 * k, b.x - 50 * k, b.y + b.h * 0.84, b.x + b.w + 50 * k, b.y + b.h * 0.98, 3).line(0, 18, b.x - 90 * k, b.y + b.h, b.x + b.w * 0.2, b.y + b.h * 0.8, b.x + b.w * 0.8, b.y + b.h * 0.8, b.x + b.w + 90 * k, b.y + b.h).done().s; break;
    case 7: s = p.line(4, 26 * k, x, y, x + 10 * k, y - 150 * k).oval(c, 60 * k, x + 10 * k, y - 210 * k, 55 * k, 55 * k).dot(3, 60 * k, x + 10 * k, y - 210 * k).done().s; break;
    default: s = p.scrub(c, 90 * k, b.x + b.w * 0.55, b.y + b.h * 0.66, b.x + b.w + 100 * k, b.y + b.h, 4).oval(0, 20, b.x + b.w * 0.86, b.y + b.h * 0.83, 150 * k, 120 * k).done().s;
  }
  return { s, e: [] };
}

/** the small print under a name on a magazine cover */
export const PRICE = ['Winter collection', 'Price on request', 'Dry clean only', 'One size fits one', 'Now with pockets', 'By appointment only', 'Do not tumble dry', 'As seen indoors', 'Model keeps the lot', 'Spring, probably', 'Batteries not included', 'Handmade, clearly', 'The new black', 'Limited edition of one', 'Keep away from fire'];

/**
 * What the commentary box says about it. Sir Reginald takes fashion exactly as seriously as everything else.
 * Never about how a drawing looks: only about clothes, courage and the building.
 */
export const makeoverLines: Lines = {
  'mk.back': [{ w: 'R', t: 'Nobody look behind the curtains. Professionals are at work.' }, { w: 'D', t: 'Was that a fish? Who brought a fish?' }, { w: 'R', t: 'Great art is noisy. So is this.' }],
  'mk.hurry': [{ w: 'D', t: 'Ten seconds! Glue something! Glue anything!' }, { w: 'R', t: 'Fashion waits for nobody. Neither do I.' }],
  'mk.last': [{ w: 'R', t: 'We are now waiting for {p}.' }, { w: 'R', t: '{p}. The whole of Paris is waiting.' }, { w: 'R', t: 'One curtain remains. Good evening, {p}.' }],
  'mk.open': [{ w: 'R', t: 'Lights. Music. Trousers.' }, { w: 'R', t: 'This is fashion. Try to look bored.' }, { w: 'D', t: 'Front row! I am in the front row!' }],
  'mk.walk': [{ w: 'R', t: 'Fearless. {p}.' }, { w: 'R', t: 'And this is {p}.' }, { w: 'R', t: 'Paris fainted. {p}!' }, { w: 'R', t: 'Bold. Expensive. {p}.' }],
  // what somebody has put on, one key for every drawer of the wardrobe
  'mk.x.hats': [{ w: 'R', t: 'The hat arrives first. Then {p}.' }, { w: 'D', t: 'What a hat! I would live in that hat!' }],
  'mk.x.fun': [{ w: 'R', t: 'There is something on your head, {p}.' }, { w: 'D', t: 'It is on the head! Why is it on the head?' }],
  'mk.x.hair': [{ w: 'R', t: 'The hair has its own dressing room.' }, { w: 'D', t: 'That hair deserves a prize of its own!' }],
  'mk.x.eyes': [{ w: 'R', t: 'Stylish. And completely blind.' }, { w: 'D', t: 'Too cool! Somebody open a window!' }],
  'mk.x.face': [{ w: 'R', t: 'Is that real? Nobody pull it.' }, { w: 'D', t: 'A new face! I love the new face!' }],
  'mk.x.neck': [{ w: 'R', t: 'A touch of elegance, just below the chin.' }, { w: 'D', t: 'Ooh, fancy! Is somebody getting married?' }],
  'mk.x.back': [{ w: 'R', t: 'Purely for decoration. Please do not jump, {p}.' }, { w: 'D', t: 'Fasten your seat belts! We are taking off!' }],
  'mk.x.extras': [{ w: 'R', t: 'Practical? No. Necessary? Certainly.' }, { w: 'D', t: 'I need one of those! I need two of those!' }],
  'mk.x.drawn': [{ w: 'R', t: 'Handmade. The hands were in a hurry.' }, { w: 'R', t: 'An original. There is no second one.' }],
  'mk.x.none': [{ w: 'R', t: 'Nothing new at all. How daring, {p}.' }],
  'mk.squad': [{ w: 'R', t: 'Straight from Milan, by bus.' }, { w: 'D', t: 'Yes! Give me shoulders!' }, { w: 'R', t: 'Everyone will be wearing this by Tuesday.' }],
  'mk.oops': [{ w: 'R', t: 'That was deliberate. That is fashion.' }, { w: 'D', t: 'Keep smiling! Nobody noticed! Everybody noticed!' }, { w: 'R', t: 'Do not clap. It only encourages gravity.' }],
  'mk.bow': [{ w: 'R', t: 'I am not crying. It is the glitter.' }, { w: 'D', t: 'And the chicken! Give it up for the chicken!' }],
};
