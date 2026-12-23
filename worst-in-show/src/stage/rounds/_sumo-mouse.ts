import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { damp } from '../../shared/rng';
import type { Game } from '../game';
import { makeCutout, type Cutout } from '../world/cutout';
import type { Puppet } from '../world/puppet';

/** The parts of the mouse that stay the same whatever its jaw is doing. Looks to the right. */
function head(p: Pen): Pen {
  return p
    // far ear, body, near ear
    .oval(10, 100, 560, 190, 60, 70).oval(0, 20, 560, 190, 115, 125)
    .scrub(10, 120, 210, 760, 520, 950, 4).line(0, 22, 200, 600, 130, 780, 150, 975, 560, 975, 590, 860)
    .scrub(10, 120, 280, 380, 640, 560, 4);
}
function face(p: Pen): Pen {
  return p
    .scrub(10, 70, 640, 400, 820, 470, 3)
    .oval(10, 90, 320, 215, 95, 105).oval(8, 80, 325, 220, 55, 62).oval(0, 22, 320, 215, 150, 160)
    .line(0, 22, 215, 340, 190, 480, 215, 620).line(0, 22, 460, 300, 600, 330, 740, 390, 900, 455)
    .oval(8, 60, 925, 480, 26, 24).oval(0, 16, 925, 480, 52, 48)
    .eyes([500, 385, 88], [650, 400, 72]);
}
const napkin = (p: Pen) => p.scrub(11, 80, 230, 700, 480, 860, 4).line(1, 26, 200, 690, 350, 740, 540, 700).line(1, 22, 210, 700, 330, 900, 540, 710).dot(1, 30, 330, 790).dot(1, 30, 420, 780).dot(1, 30, 280, 755);

const OPEN: Doodle = napkin(face(head(new Pen(7, 51))
  .line(1, 130, 560, 640, 700, 660).line(1, 120, 620, 600, 760, 600).line(1, 90, 600, 740, 740, 770).line(8, 74, 610, 745, 740, 790)
  .line(10, 74, 500, 800, 620, 880, 770, 890).line(0, 22, 880, 530, 700, 545, 560, 590, 520, 660, 570, 760, 700, 820, 850, 830).line(0, 22, 850, 830, 830, 920, 680, 945, 540, 890)
  .line(11, 60, 800, 570, 802, 650).line(11, 52, 868, 560, 866, 630).line(0, 14, 768, 545, 770, 690, 836, 690, 836, 545).line(0, 14, 838, 550, 840, 665, 896, 660, 898, 535))).done();
const SHUT: Doodle = napkin(face(head(new Pen(7, 52))
  .scrub(10, 90, 520, 560, 800, 700, 4).oval(10, 90, 600, 660, 90, 70).line(0, 22, 880, 535, 860, 640, 800, 740, 660, 790, 540, 750)
  .line(3, 60, 800, 610, 850, 640).line(3, 44, 740, 640, 770, 668)
  .line(0, 18, 880, 530, 760, 600, 640, 610, 570, 570).oval(8, 60, 610, 680, 36, 28)
  .line(11, 40, 838, 575, 840, 600).line(0, 12, 812, 560, 815, 622, 866, 618, 866, 556))).done();

/** where the middle of the open mouth is, in puppet units from the feet */
const MOUTH = { x: 0.27, y: 1.04 };

/** An enormous mouse that lives behind the table and has been promised cheese. */
export class Mouse {
  readonly u: Puppet; private open: Cutout; private shut: Cutout; private now: Cutout;
  /** where the mouth wants to be */
  mx = 0; my = -30; mz = 0; tilt = 0; k = 5; private nod = 0;
  /** gently bob and drool while waiting */
  constructor(private g: Game, readonly size: number) {
    this.u = g.world.extra(OPEN, '#d8392f', 512); this.open = this.u.cut; this.shut = makeCutout(SHUT, 512); this.now = this.open; this.u.scale = size; this.u.visible = false; this.u.mood = 'idle';
  }
  jaw(open: boolean) { const c = open ? this.open : this.shut; if (c !== this.now) { this.now = c; this.u.redraw(c); } }
  /** appear behind the table, out of sight, ready to rise on this side */
  hide(side: number, z: number, R: number) { this.u.face = -side; this.mx = side * R * 0.5; this.mz = z; this.my = -this.size * 0.9; this.snap(); }
  private snap() { const p = this.feet(); this.u.place(p.x, p.y, p.z); }
  private feet() { const s = this.size, f = this.u.face; return { x: this.mx - f * MOUTH.x * s, y: this.my - MOUTH.y * s, z: this.mz }; }
  aim(x: number, y: number, z: number, k: number, tilt = 0) { this.mx = x; this.my = y; this.mz = z; this.k = k; this.tilt = tilt; }
  /** Drive it from the round's own loop so that the replay can take over */
  update(dt: number) {
    const u = this.u; if (!u.visible) return; this.nod += dt; const p = this.feet(), y = p.y + Math.sin(this.nod * 2.1) * 0.05 * this.size * 0.4;
    const nx = damp(u.x, p.x, this.k, dt), ny = damp(u.y, y, this.k, dt); u.vx = (nx - u.x) / Math.max(dt, 1e-3); u.vy = (ny - u.y) / Math.max(dt, 1e-3); u.x = nx; u.y = ny; u.z = damp(u.z, p.z, this.k, dt); u.spin = damp(u.spin, this.tilt * -u.face, this.k * 1.2, dt);
    u.vx *= 0.15; if (this.my < -this.size * 0.85 && u.y < p.y + 0.3) u.visible = false;
  }
}
