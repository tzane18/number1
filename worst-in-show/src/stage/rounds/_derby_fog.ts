import { damp } from '../../shared/rng';
import { h } from '../ui/hud';
import type { Game } from '../game';
import type { Puppet } from '../world/puppet';

/** Fog you could spread on toast. A small soft picture laid over the stage, with a round hole for everybody who is trying to find the way. */
export class Fog {
  /** how thick it should become, 0 to 1 */
  want = 0;
  private now = 0; private t = 0; private c: CanvasRenderingContext2D; private el: HTMLCanvasElement;
  private static W = 384; private static H = 216;
  constructor(private g: Game) {
    this.el = h('canvas', { style: 'position:absolute;inset:0;width:100%;height:100%' }) as HTMLCanvasElement; this.el.width = Fog.W; this.el.height = Fog.H;
    this.c = this.el.getContext('2d')!; g.hud.layer.prepend(this.el);
  }
  draw(dt: number, who: Puppet[], snail: Puppet, goose: Puppet, cheese: { visible: boolean; position: { x: number; y: number; z: number } } | null) {
    const { c } = this, W = Fog.W, H = Fog.H, w = this.g.world; this.now = damp(this.now, this.want, 1.8, dt); this.t += dt;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); if (this.now < 0.01) return;
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, `rgba(222,226,226,${0.8 * this.now})`); sky.addColorStop(0.45, `rgba(233,234,230,${0.95 * this.now})`); sky.addColorStop(1, `rgba(240,238,230,${0.9 * this.now})`); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    // slow banks of it, so that it never looks like a broken television
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 9; i++) { const x = ((i * 71 + this.t * (9 + (i % 4) * 6) - w.shot.lx * 5) % (W + 160) + W + 160) % (W + 160) - 80, y = 40 + ((i * 53) % 150), r = 46 + (i % 3) * 22, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(196,203,208,.5)'); q.addColorStop(1, 'rgba(230,232,230,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, z: number, size: number, clear = 1) => { const a = w.screen(x, y, z), b = w.screen(x, y + size, z), px = (a.x / innerWidth) * W, py = (a.y / innerHeight) * H, r = Math.abs(((a.y - b.y) / innerHeight) * H); if (px < -r || px > W + r || r < 1 || r > 400) return; const q = c.createRadialGradient(px, py, r * 0.55, px, py, r); q.addColorStop(0, `rgba(0,0,0,${clear})`); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(px - r, py - r, r * 2, r * 2); };
    for (const u of who) hole(u.x, u.y + u.tall * 0.62, u.z, u.tall * 0.95);
    hole(snail.x, 0.9, snail.z, 1.5, 0.8); if (goose.visible) hole(goose.x + 0.4, goose.y + goose.tall * 0.6, goose.z, goose.tall * 0.75, 0.75); if (cheese?.visible) hole(cheese.position.x, cheese.position.y, cheese.position.z, 2.6, 0.8);
  }
  remove() { this.el.remove(); }
}
