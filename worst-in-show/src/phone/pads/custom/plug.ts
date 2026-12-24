import { h } from '../../dom';
import { inkOn, type CustomPad } from '../../../shared/proto';
import { frames, type Make } from '../types';

/**
 * The lungs from the Derby, for people in a teacup. The same button and the same ring of air as `puff`, with three more things that the stage may change:
 * how much air there is (`air`: somebody has bumped into you, or a wave has lifted you), whether holding costs any (`free`: not inside a pipe),
 * and the colour of the button (`tone`), which says how close the hole is.
 */
interface PlugPad extends CustomPad { label: string; rest: string; drain: number; fill: number; faint: number; lock?: boolean; air?: number; free?: boolean; tone?: string; note?: string; /** counts up whenever something wakes a fainted person before their time */ wake?: number }

const plug: Make<PlugPad> = (pad, ctx) => {
  const label = h('b', null, pad.label), sub = h('small', null, pad.rest), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'lung');
  const back = document.createElementNS(NS, 'circle'), arc = document.createElementNS(NS, 'circle'), LEN = Math.PI * 90; for (const c of [back, arc]) { c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '45'); svg.append(c); } back.style.stroke = 'rgba(0,0,0,.25)'; arc.style.strokeDasharray = String(LEN);
  const knob = h('div.knob', null, h('div', { style: 'position:relative;display:flex;flex-direction:column;align-items:center;width:100%;min-width:0' }, label, sub)), note = h('div.mid.note', { style: 'margin-top:36px' }, pad.note ?? ''); label.style.cssText = 'white-space:nowrap;font-size:clamp(26px, 10.5vmin, 64px)'; knob.prepend(svg); knob.style.transition = 'background .3s'; const el = h('div.pad.press.puff', null, knob, note);
  const tone = (c?: string) => { const k = c || '#1d1a26'; knob.style.setProperty('--k', k); knob.style.setProperty('--kon', inkOn(k)); }; tone(pad.tone);
  let lock = !!pad.lock, free = !!pad.free, down = false, id = -1, air = pad.air ?? 1, out = 0, words = pad.label, woke = pad.wake ?? 0; el.classList.toggle('lock', lock);
  const live = () => !lock && out <= 0;
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } if (down) return; down = true; id = e.pointerId; el.classList.add('dn'); if (live()) { ctx.play('down'); ctx.buzz(12); ctx.send({ v: 1, t: ctx.now() }); } });
  const up = (e?: Event) => { const q = (e as PointerEvent | undefined)?.pointerId; if (!down || (q !== undefined && q !== id)) return; down = false; el.classList.remove('dn'); if (live()) { ctx.play('up'); ctx.send({ v: 0, t: ctx.now() }); } };
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(e, up); addEventListener('blur', up);
  const wake = () => { el.classList.remove('out'); label.textContent = words; sub.textContent = pad.rest; };
  frames(el, dt => {
    if (lock) dt = 0;
    if (out > 0) { out -= dt; air = Math.min(1, 1 - out / pad.faint); if (out <= 0) { wake(); ctx.play('chime'); if (down) ctx.send({ v: 1, t: ctx.now() }); } }
    else if (down && !lock && !free) { air -= dt / pad.drain; if (air <= 0) { air = 0; out = pad.faint; el.classList.add('out'); label.textContent = 'Fainted!'; sub.textContent = 'too much puff'; ctx.send({ v: 2, t: ctx.now() }); ctx.play('hurt'); ctx.buzz([60, 40, 120]); } }
    else air = Math.min(1, air + dt / pad.fill);
    arc.style.strokeDashoffset = String(LEN * (1 - air)); arc.style.stroke = out > 0 ? '#999' : air > 0.5 ? '#6ff09a' : air > 0.24 ? '#ffd23e' : '#ff5a4d';
    const low = down && live() && !free && air < 0.24; el.classList.toggle('low', low); if (live()) label.textContent = low ? 'LET GO!' : words;
  });
  return {
    el,
    update(u) {
      if ('free' in u) { free = !!u.free; if (free && out > 0) { out = 0; wake(); if (down) ctx.send({ v: 1, t: ctx.now() }); } }
      if (typeof u.wake === 'number' && u.wake !== woke) { woke = u.wake; if (out > 0) { out = 0; air = 1; wake(); ctx.play('chime'); if (down && !lock) ctx.send({ v: 1, t: ctx.now() }); } }
      if (typeof u.air === 'number' && out <= 0) air = Math.max(0.05, Math.min(1, u.air));
      if ('lock' in u) { const was = lock; lock = !!u.lock; el.classList.toggle('lock', lock); if (was && !lock) { ctx.play('chime'); ctx.buzz(30); if (down) ctx.send({ v: 1, t: ctx.now() }); } }
      if ('label' in u) { words = String(u.label); if (out <= 0) label.textContent = words; } if ('rest' in u) { pad.rest = String(u.rest); if (out <= 0) sub.textContent = pad.rest; }
      if ('note' in u) note.textContent = String(u.note ?? ''); if ('tone' in u) tone(u.tone as string);
    },
    close() { removeEventListener('blur', up); if (down) ctx.send({ v: 0, t: ctx.now() }); },
  };
};
export default plug;
