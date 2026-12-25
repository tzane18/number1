import { thin, wob, type Doodle, type Stroke } from '../shared/doodle';

/**
 * A tiny pen for writing drawings in code. Lines come out shaky on purpose:
 * the house characters have to look as badly drawn as everybody else's.
 */
export class Pen {
  s: Stroke[] = []; e: [number, number, number][] = [];
  private n: number;
  constructor(private shake = 9, seed = 1) { this.n = seed * 1000; }
  private j() { return wob(this.n++, 3.3) * this.shake; }
  line(c: number, w: number, ...pts: number[]) {
    const p: number[] = [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [x0, y0, x1, y1] = [pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!];
      const k = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 45));
      for (let q = i === 0 ? 0 : 1; q <= k; q++) p.push(x0 + ((x1 - x0) * q) / k + this.j(), y0 + ((y1 - y0) * q) / k + this.j());
    }
    this.s.push({ c, w, p: thin(p) });
    return this;
  }
  oval(c: number, w: number, x: number, y: number, rx: number, ry: number, a0 = -0.4, turns = 1.06) {
    const p: number[] = [], k = Math.max(10, Math.round((rx + ry) / 14));
    for (let i = 0; i <= k; i++) { const a = a0 + (i / k) * Math.PI * 2 * turns; p.push(x + Math.cos(a) * rx + this.j(), y + Math.sin(a) * ry + this.j()); }
    this.s.push({ c, w, p: thin(p) });
    return this;
  }
  /** back and forth scribble, the way a child colours in */
  scrub(c: number, w: number, x0: number, y0: number, x1: number, y1: number, rows = 7) {
    const p: number[] = [];
    for (let i = 0; i <= rows; i++) { const y = y0 + ((y1 - y0) * i) / rows; const l = i % 2 === 0; p.push((l ? x0 : x1) + this.j() * 2, y + this.j(), (l ? x1 : x0) + this.j() * 2, y + this.j() + (y1 - y0) / rows / 2); }
    this.s.push({ c, w, p });
    return this;
  }
  dot(c: number, w: number, x: number, y: number) { this.s.push({ c, w, p: [x, y, x + 1, y + 1] }); return this; }
  eyes(...e: [number, number, number][]) { this.e.push(...e); return this; }
  done(): Doodle { return { s: this.s, e: this.e }; }
}

/** Test drawings, roughly what a rushed family produces in twenty seconds. */
export const SAMPLES: Doodle[] = [
  // horse, allegedly
  new Pen(10, 1).scrub(9, 60, 300, 420, 660, 560, 5).oval(0, 20, 480, 490, 210, 110).line(0, 20, 330, 580, 320, 760).line(0, 20, 420, 600, 430, 770).line(0, 20, 560, 600, 550, 780).line(0, 20, 640, 570, 660, 750).line(0, 20, 640, 420, 760, 260, 860, 290, 880, 350, 760, 390, 690, 470).line(0, 16, 740, 270, 740, 200, 780, 250).line(0, 22, 270, 450, 190, 520, 200, 620).eyes([790, 305, 40]).done(),
  // potato with a hat
  new Pen(8, 2).scrub(3, 70, 330, 430, 690, 700, 6).oval(0, 22, 510, 560, 230, 200).line(0, 22, 300, 370, 720, 350).line(6, 60, 400, 330, 400, 190, 620, 190, 620, 320).line(0, 18, 420, 680, 520, 720, 610, 670).eyes([430, 510, 62], [590, 505, 50]).done(),
  // stick man
  new Pen(8, 3).oval(0, 22, 500, 250, 110, 110).line(0, 22, 500, 360, 500, 660).line(0, 22, 500, 440, 340, 560).line(0, 22, 500, 440, 660, 400).line(0, 22, 500, 660, 400, 850).line(0, 22, 500, 660, 610, 850).line(1, 16, 450, 290, 500, 320, 560, 285).done(),
  // cat
  new Pen(8, 4).scrub(2, 60, 350, 480, 640, 720, 7).oval(0, 20, 500, 600, 190, 170).line(0, 20, 340, 500, 320, 330, 440, 440).line(0, 20, 560, 440, 690, 330, 660, 510).line(0, 12, 400, 640, 250, 620).line(0, 12, 400, 660, 250, 690).line(0, 12, 600, 640, 760, 610).line(0, 12, 600, 660, 760, 700).line(8, 24, 490, 610, 520, 610, 505, 632, 490, 610).eyes([430, 545, 52], [580, 545, 52]).done(),
  // fish
  new Pen(9, 5).scrub(5, 60, 330, 420, 640, 590, 6).oval(0, 20, 470, 510, 220, 130).line(0, 20, 670, 500, 850, 380, 830, 640, 670, 520).line(3, 22, 420, 420, 480, 330, 560, 410).eyes([350, 480, 56]).done(),
  // house
  new Pen(7, 6).scrub(1, 60, 350, 560, 650, 780, 6).line(0, 22, 320, 520, 320, 820, 690, 810, 680, 510).line(0, 22, 270, 540, 500, 290, 740, 530, 270, 540).line(9, 40, 470, 800, 470, 660, 550, 660, 550, 800).eyes([420, 600, 50], [590, 600, 50]).done(),
  // angry scribble
  new Pen(26, 7).oval(7, 34, 500, 500, 240, 200, 0, 1).oval(7, 34, 510, 480, 180, 230, 1, 2).oval(8, 30, 480, 520, 220, 150, 2, 2).done(),
  // snake
  new Pen(8, 8).line(4, 74, 200, 620, 300, 480, 420, 620, 540, 480, 660, 610, 790, 450).line(1, 12, 820, 430, 900, 400, 930, 430).eyes([740, 440, 40], [810, 400, 40]).done(),
  // triangle person
  new Pen(7, 9).line(0, 24, 500, 240, 270, 760, 750, 750, 500, 240).scrub(8, 60, 420, 560, 600, 720, 4).line(1, 20, 420, 640, 500, 690, 590, 640).done(),
  // car
  new Pen(8, 10).scrub(6, 70, 260, 520, 760, 650, 4).line(0, 22, 220, 690, 210, 520, 350, 500, 420, 370, 640, 370, 710, 500, 830, 520, 840, 690, 220, 690).oval(0, 26, 340, 710, 75, 75).oval(0, 26, 700, 710, 75, 75).eyes([470, 445, 44], [590, 445, 44]).done(),
];
