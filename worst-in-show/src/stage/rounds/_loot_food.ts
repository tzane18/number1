import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';

/** Everything on the royal buffet that fits into a pair of trousers. The stage and the phones draw the same food. No other imports: a phone reads this too. */
export interface Dish { id: string; /** on the sign */ sign: string; one: string; many: string; /** what a bite weighs */ kilo: number; /** what falls out of a trouser leg */ d: Doodle; /** crumbs */ crumbs: string[]; double?: boolean }

/** a filled shape with an ink edge */
const fill = (p: Pen, f: number, w: number, ...pts: number[]) => { p.s.push({ c: 0, w, p: pts, f }); return p; };
/** an eye that is only painted: food does not look back, it stares */
const eye = (p: Pen, x: number, y: number, r: number) => { p.dot(0, r * 2.4, x, y).dot(16, r * 1.7, x, y).dot(0, r * 0.9, x + r * 0.2, y + r * 0.15); return p; };
const pen = (seed: number, shake = 5) => new Pen(shake, seed);

const SAUSAGE = (() => { const p = fill(pen(501), 18, 30, 110, 430, 150, 300, 260, 320, 400, 420, 520, 440, 660, 400, 780, 290, 880, 300, 900, 420, 800, 580, 660, 660, 500, 680, 330, 640, 190, 550); p.line(17, 34, 230, 400, 400, 500, 560, 510).line(20, 26, 330, 560, 390, 620).line(20, 26, 480, 580, 500, 650).line(20, 26, 630, 560, 660, 630).line(0, 26, 130, 330, 60, 270).line(0, 26, 880, 320, 950, 260); return p.done(); })();
const TRIFLE = (() => { const p = pen(502); fill(p, 11, 26, 260, 330, 250, 230, 330, 150, 430, 170, 500, 90, 590, 160, 700, 150, 760, 240, 740, 330); fill(p, 25, 26, 180, 330, 180, 330, 820, 330, 820, 330, 770, 480, 230, 480); fill(p, 1, 24, 215, 470, 785, 470, 730, 600, 270, 600); fill(p, 3, 24, 260, 590, 740, 590, 660, 720, 340, 720); p.line(0, 40, 500, 720, 500, 880).line(0, 46, 330, 900, 670, 900); fill(p, 1, 22, 440, 100, 440, 30, 560, 30, 560, 110, 500, 150); p.line(11, 24, 290, 390, 330, 600); return p.done(); })();
const JELLY = (() => { const p = pen(503); fill(p, 8, 30, 150, 830, 200, 500, 280, 330, 390, 300, 440, 200, 560, 200, 610, 300, 720, 330, 800, 500, 850, 830, 850, 830, 150, 830); p.line(0, 18, 370, 400, 330, 780).line(0, 18, 500, 360, 500, 790).line(0, 18, 630, 400, 670, 780).line(11, 40, 270, 520, 240, 700).line(0, 44, 90, 870, 910, 870); fill(p, 1, 22, 440, 190, 450, 110, 550, 110, 560, 190, 500, 230); return p.done(); })();
const LOBSTER = (() => {
  const p = pen(504); for (const s of [-1, 1]) { p.line(0, 62, 500 + s * 100, 470, 500 + s * 260, 430, 500 + s * 290, 300).line(1, 34, 500 + s * 100, 470, 500 + s * 260, 430, 500 + s * 290, 300); fill(p, 1, 26, 500 + s * 230, 300, 500 + s * 170, 140, 500 + s * 250, 30, 500 + s * 290, 150, 500 + s * 360, 40, 500 + s * 420, 170, 500 + s * 350, 310); for (const y of [560, 640, 720]) p.line(0, 22, 500 + s * 110, y, 500 + s * 250, y + 60); p.line(0, 14, 500 + s * 50, 330, 500 + s * 110, 160, 500 + s * 60, 40); }
  fill(p, 1, 28, 380, 420, 420, 300, 580, 300, 620, 420, 630, 600, 590, 780, 500, 830, 410, 780, 370, 600); fill(p, 1, 26, 500, 780, 640, 860, 640, 960, 500, 930, 360, 960, 360, 860); p.line(24, 24, 400, 540, 600, 540).line(24, 24, 405, 640, 595, 640).line(24, 24, 430, 730, 570, 730); eye(p, 440, 385, 50); return eye(p, 562, 385, 50).done();
})();
const CHEESE = (() => { const p = pen(505); fill(p, 3, 30, 110, 560, 110, 560, 560, 220, 880, 480, 890, 480, 890, 800, 890, 800, 110, 820, 110, 820); p.line(0, 22, 110, 570, 880, 490); for (const [x, y, r] of [[300, 700, 50], [520, 640, 38], [690, 710, 58], [560, 410, 40]] as const) p.oval(18, 40, x, y, r * 0.5, r * 0.5).oval(0, 14, x, y, r, r); return p.done(); })();
/** a helping of butter swan: neck, beak and an opinion */
const CYGNET = (() => { const p = pen(506); fill(p, 25, 28, 160, 650, 260, 560, 420, 590, 520, 640, 700, 540, 890, 500, 850, 690, 720, 850, 420, 880, 230, 800); p.line(0, 122, 270, 640, 210, 440, 330, 330, 400, 240, 340, 160, 260, 180).line(25, 76, 270, 660, 210, 440, 330, 330, 400, 240, 340, 160, 260, 180); fill(p, 2, 22, 250, 150, 130, 200, 250, 240); p.line(18, 22, 480, 720, 620, 730, 740, 650); return eye(p, 325, 185, 42).done(); })();

export const DISHES: Dish[] = [
  { id: 'sausage', sign: 'Sausages', one: 'sausage', many: 'sausages', kilo: 2, d: SAUSAGE, crumbs: ['#cf9355', '#a8662f'] },
  { id: 'trifle', sign: 'Trifle', one: 'trifle', many: 'trifles', kilo: 3, d: TRIFLE, crumbs: ['#ffe58c', '#e5342b', '#ffffff'] },
  { id: 'jelly', sign: 'Jellies', one: 'jelly', many: 'jellies', kilo: 3, d: JELLY, crumbs: ['#f062a6', '#ffd3df'] },
  { id: 'lobster', sign: 'Live Lobsters', one: 'lobster', many: 'lobsters', kilo: 4, d: LOBSTER, crumbs: ['#e8372c', '#ff8a1f'] },
  { id: 'cheese', sign: 'Whole Cheeses', one: 'cheese', many: 'cheeses', kilo: 5, d: CHEESE, crumbs: ['#ffc91f', '#ffe58c'] },
  { id: 'swan', sign: 'The Butter Swan', one: 'bit of swan', many: 'bits of swan', kilo: 8, d: CYGNET, crumbs: ['#ffe58c', '#fffdf0'], double: true },
];
export const dish = (id: string) => DISHES.find(d => d.id === id)!;

/** The whole swan, made of butter by somebody who has seen a goose once. */
export const SWAN = (() => { const p = pen(507, 6); fill(p, 25, 24, 150, 640, 230, 560, 400, 600, 540, 620, 640, 470, 780, 400, 940, 420, 900, 600, 930, 660, 860, 800, 660, 900, 380, 900, 220, 820); p.line(0, 112, 260, 680, 170, 480, 280, 340, 350, 230, 300, 120, 200, 130).line(25, 78, 260, 700, 170, 480, 280, 340, 350, 230, 300, 120, 200, 130); fill(p, 2, 20, 190, 95, 50, 165, 190, 190); p.line(18, 20, 460, 700, 640, 720, 790, 560).line(18, 20, 500, 780, 690, 780, 840, 660).line(18, 20, 560, 640, 690, 600, 760, 500); fill(p, 3, 18, 230, 70, 210, 0, 260, 30, 300, -20, 330, 30, 380, 5, 360, 85); return eye(p, 275, 140, 36).done(); })();

/** The butler. Seven feet of flamingo, and all of them disapprove. */
export const BUTLER = (() => {
  const p = pen(508, 4);
  p.line(0, 108, 480, 540, 560, 440, 470, 340, 440, 230, 500, 130).line(8, 76, 480, 560, 560, 440, 470, 340, 440, 230, 500, 130); fill(p, 8, 20, 430, 130, 440, 50, 540, 40, 600, 100, 580, 170, 490, 190);
  fill(p, 16, 18, 570, 95, 680, 120, 700, 200, 650, 180, 570, 160); fill(p, 0, 12, 650, 130, 700, 160, 715, 240, 670, 215);
  fill(p, 14, 22, 380, 540, 460, 500, 560, 500, 640, 560, 660, 700, 640, 850, 690, 985, 560, 900, 500, 880, 440, 900, 320, 985, 370, 850, 350, 700); fill(p, 11, 14, 455, 520, 560, 520, 560, 700, 505, 800, 450, 700); fill(p, 1, 14, 505, 545, 430, 505, 430, 590, 505, 552, 580, 590, 580, 505); p.dot(0, 24, 505, 640).dot(0, 24, 505, 710);
  fill(p, 0, 12, 420, 60, 470, 0, 560, 0, 600, 50, 510, 35);
  return p.eyes([530, 100, 42]).done();
})();
