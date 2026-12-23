import type { Doodle } from '../../../shared/doodle';
import type { CustomPad } from '../../../shared/proto';
import { h, press } from '../../dom';
import { still } from '../../mini';
import type { Make } from '../types';

/** The gallery wall on a phone: every work on offer fits on the screen at once, whatever the phone. */
interface Wall extends CustomPad { ask: string; opts: { t: string; d: Doodle }[] }

const make: Make<Wall> = (pad, ctx) => {
  const n = pad.opts.length, cols = n <= 2 ? 1 : 2; let on = -1;
  const cards = pad.opts.map((o, i) => {
    const c = still(o.d, 340); c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain';
    const b = h<HTMLButtonElement>('button.card.opt', { style: 'min-height:0;height:100%;padding:8px 8px 7px;gap:3px;border:5px solid #e0a52e;justify-content:stretch' }, h('div', { style: 'position:relative;flex:1;min-height:0;width:100%' }, c), h('span', { style: 'flex:none;font-size:clamp(15px,4.2vw,24px);line-height:1.05;text-wrap:balance' }, o.t));
    return press(b, () => { if (on === i) return; on = i; ctx.play('pop'); ctx.buzz(15); cards.forEach((x, k) => x.classList.toggle('on', k === i)); grid.classList.add('set'); ctx.send({ i, t: ctx.now() }); });
  });
  const grid = h('div.grid', { style: `flex:1;min-height:0;grid-template-columns:repeat(${cols},minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:9px` }, ...cards);
  const fit = () => { if (!el.isConnected) return; const wide = el.clientWidth > el.clientHeight * 1.15; grid.style.gridTemplateColumns = `repeat(${wide ? Math.ceil(n / (n > 3 ? 2 : 1)) : cols},minmax(0,1fr))`; };
  const el = h('div.pad.pick', { style: 'overflow:hidden;gap:9px;justify-content:stretch' }, h('div.mid', null, pad.ask), grid);
  requestAnimationFrame(fit); addEventListener('resize', fit);
  return { el, close() { removeEventListener('resize', fit); } };
};
export default make as unknown as Make;
