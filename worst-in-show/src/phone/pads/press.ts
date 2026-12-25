import { CALM, gather, inkOn, type BtnPad, type PuffPad } from '../../shared/proto';
import { h } from '../dom';
import { frames, type Make } from './types';

/** The whole screen is the button. Nobody should ever have to look down to find it. */
export const btn: Make<BtnPad> = (pad, ctx) => {
  const label = h('b', null, pad.label), sub = h('small', null, pad.sub ?? ''), lvl = h('div.lvl');
  const words = h('div', { style: 'position:relative' }, label, sub);
  const knob = h('div.knob', null, lvl, words), note = h('div.mid.note', null, pad.note ?? '');
  const el = h('div.pad.press', null, knob, note);
  let lock = !!pad.lock, down = false, /** the finger that holds. A child's other hand on the screen is not letting go */ id = -1, taps = 0, lastSend = 0, burst = 0, committed = false;
  const tone = (c?: string) => { const k = c || '#1d1a26'; knob.style.setProperty('--k', k); knob.style.setProperty('--kon', inkOn(k)); };
  const show = () => { el.classList.toggle('lock', lock || committed); };
  tone(pad.tone); show();
  if (pad.meter !== undefined) lvl.style.height = pad.meter * 100 + '%';
  const flush = () => { if (taps) { ctx.send({ n: taps, t: ctx.now() }); taps = 0; burst++; lastSend = performance.now(); } };
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (lock || committed) { ctx.play('no'); return; }
    if (down && pad.mode === 'hold') return;
    down = true; id = e.pointerId; el.classList.add('dn'); ctx.play('down'); ctx.buzz(12);
    if (pad.mode === 'hold') ctx.send({ v: 1, t: ctx.now() });
    else if (pad.mode === 'once') { committed = true; ctx.send({ v: 1, t: ctx.now() }); show(); }
    else { taps++; const q = performance.now() - lastSend; if (q > CALM) burst = 0; if (q > gather(burst)) flush(); }
  });
  const up = (e?: Event) => { const q = (e as PointerEvent | undefined)?.pointerId; if (!down || (q !== undefined && q !== id)) return; down = false; el.classList.remove('dn'); if (pad.mode === 'hold') { ctx.play('up'); ctx.send({ v: 0, t: ctx.now() }); } };
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(e, up);
  addEventListener('blur', up);
  if (pad.mode === 'tap') frames(el, () => { if (taps && performance.now() - lastSend > gather(burst)) flush(); });
  return {
    el,
    update(u) {
      if ('label' in u) label.textContent = String(u.label);
      if ('sub' in u) sub.textContent = String(u.sub ?? '');
      if ('note' in u) note.textContent = String(u.note ?? '');
      if ('tone' in u) tone(u.tone as string);
      if ('meter' in u) lvl.style.height = Math.max(0, Math.min(1, Number(u.meter))) * 100 + '%';
      if ('lock' in u) { lock = !!u.lock; if (!lock) committed = false; if (lock) up(); show(); if (!lock) { ctx.play('chime'); ctx.buzz(20); } }
    },
    close() { removeEventListener('blur', up); if (down && pad.mode === 'hold') ctx.send({ v: 0, t: ctx.now() }); flush(); },
  };
};

/** Hold to run. Let go before your puff runs out, or lie down for a bit. */
export const puff: Make<PuffPad> = (pad, ctx) => {
  const label = h('b', null, pad.label), sub = h('small', null, pad.rest);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'lung');
  const back = document.createElementNS(NS, 'circle'), arc = document.createElementNS(NS, 'circle');
  for (const c of [back, arc]) { c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '45'); svg.append(c); }
  back.style.stroke = 'rgba(0,0,0,.25)'; const LEN = Math.PI * 90; arc.style.strokeDasharray = String(LEN);
  const knob = h('div.knob', { style: '--k:#1d1a26' }, h('div', { style: 'position:relative' }, label, sub)); knob.prepend(svg);
  const el = h('div.pad.press.puff', null, knob, h('div.mid.note', null, ''));
  let lock = !!pad.lock, down = false, id = -1, air = 1, out = 0;
  el.classList.toggle('lock', lock);
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } if (down) return; down = true; id = e.pointerId; el.classList.add('dn'); if (!lock && out <= 0) { ctx.play('down'); ctx.buzz(12); ctx.send({ v: 1, t: ctx.now() }); } });
  const up = (e?: Event) => { const q = (e as PointerEvent | undefined)?.pointerId; if (!down || (q !== undefined && q !== id)) return; down = false; el.classList.remove('dn'); if (!lock && out <= 0) { ctx.play('up'); ctx.send({ v: 0, t: ctx.now() }); } };
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(e, up);
  addEventListener('blur', up);
  frames(el, dt => {
    if (lock) dt = 0;
    if (out > 0) { out -= dt; air = Math.min(1, 1 - out / pad.faint); if (out <= 0) { el.classList.remove('out'); label.textContent = pad.label; sub.textContent = pad.rest; ctx.play('chime'); if (down) ctx.send({ v: 1, t: ctx.now() }); } }
    else if (down && !lock) { air -= dt / pad.drain; if (air <= 0) { air = 0; out = pad.faint; el.classList.add('out'); label.textContent = 'Fainted!'; sub.textContent = 'too much puff'; ctx.send({ v: 2, t: ctx.now() }); ctx.play('hurt'); ctx.buzz([60, 40, 120]); } }
    else air = Math.min(1, air + dt / pad.fill);
    arc.style.strokeDashoffset = String(LEN * (1 - air));
    arc.style.stroke = out > 0 ? '#999' : air > 0.5 ? '#6ff09a' : air > 0.24 ? '#ffd23e' : '#ff5a4d';
    el.classList.toggle('low', down && !lock && out <= 0 && air < 0.24);
    if (out <= 0 && !lock) label.textContent = down && air < 0.24 ? 'LET GO!' : pad.label;
  });
  return { el, update(u) { if ('lock' in u) { lock = !!u.lock; el.classList.toggle('lock', lock); if (!lock) { air = 1; ctx.play('chime'); ctx.buzz(30); if (down) ctx.send({ v: 1, t: ctx.now() }); } } if ('label' in u) { pad.label = String(u.label); label.textContent = pad.label; } if ('rest' in u || 'sub' in u) { pad.rest = String(u.rest ?? u.sub ?? ''); if (out <= 0) sub.textContent = pad.rest; } }, close() { removeEventListener('blur', up); if (down) ctx.send({ v: 0, t: ctx.now() }); } };
};
