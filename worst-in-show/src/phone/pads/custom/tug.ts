import { h } from '../../dom';
import type { CustomPad } from '../../../shared/proto';
import { frames, type Make } from '../types';

interface TugPad extends CustomPad { /** when to shout, TV ms */ beats: number[]; tone: string; team: string; /** tonight the captain may only mouth it */ quiet?: boolean; /** how many ms off is still good */ near?: number }

/** Only the captain sees this: a drum that swells and then goes BANG. The captain shouts, the family pulls. */
const tug: Make<TugPad> = (pad, ctx) => {
  const top = h('div.big', { style: 'position:relative;pointer-events:none' }, pad.quiet ? 'CAPTAIN! NOT A SOUND!' : 'YOU ARE THE CAPTAIN!');
  const foot = h('div.mid', { style: 'position:relative;pointer-events:none;min-height:2.4em' }, pad.quiet ? 'Mouth it. No noise. Hit the drum when it goes BANG' : 'Shout PULL! and hit the drum when it goes BANG');
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const el = h('div.pad', { style: `touch-action:none;justify-content:space-between;background:${pad.tone};color:#fff` }, cv, top, foot);
  const c = cv.getContext('2d')!;
  const near = pad.near ?? 260;
  let beats = pad.beats, hit = 0, bang = 0, done = -1, word = '';
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const t = ctx.now(); hit = 1; ctx.play('down'); ctx.buzz(14);
    ctx.send({ n: 1, t });
    const d = beats.reduce((m, b) => (Math.abs(t - b) < Math.abs(m) ? t - b : m), 9999);
    word = Math.abs(d) < near / 2 ? 'PERFECT!' : Math.abs(d) < near ? 'Good!' : '';
  });
  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight;
    if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); }
    c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H);
    const t = ctx.now(), x = w / 2, y = H * 0.52, R = Math.min(w * 0.37, H * 0.25);
    hit = Math.max(0, hit - dt * 5); bang = Math.max(0, bang - dt * 2.6);
    let next = -1; for (let i = 0; i < beats.length; i++) if (beats[i]! > t) { next = i; break; }
    const passed = next < 0 ? beats.length - 1 : next - 1;
    if (passed > done) { done = passed; if (beats.length && t - beats[passed]! < 300) { bang = 1; word = ''; ctx.buzz([70]); } }
    const left = next < 0 ? 1e9 : beats[next]! - t, k = Math.max(0, 1 - left / 950), over = beats.length > 0 && next < 0 && bang <= 0;
    // rays when it goes off, so the corner of an eye is enough
    if (bang > 0) { c.save(); c.translate(x, y); c.rotate(done * 0.4); c.fillStyle = `rgba(255,240,150,${bang * 0.85})`; for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-w * 0.13, -H); c.lineTo(w * 0.13, -H); c.fill(); } c.restore(); }
    // a ring closes in on the rim
    if (k > 0 && bang < 0.4) { c.strokeStyle = `rgba(255,255,255,${0.3 + k * 0.7})`; c.lineWidth = 6 + k * 12; c.beginPath(); c.arc(x, y, R * (2.3 - k * 1.2), 0, 7); c.stroke(); }
    const s = R * (0.78 + k * k * 0.3 + bang * 0.42 - hit * 0.1);
    c.save(); c.translate(x + (k > 0.6 ? Math.sin(t / 14) * k * 4 : 0), y);
    c.lineWidth = 9; c.strokeStyle = '#1d1a26'; c.fillStyle = '#d8392f'; c.beginPath(); c.arc(0, s * 0.16, s * 1.08, 0, 7); c.fill(); c.stroke();
    c.fillStyle = bang > 0.05 ? '#ffd34d' : '#fff3d9'; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#1d1a26'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const say = bang > 0 ? 'PULL!' : over ? 'Phew!' : !beats.length || next === 0 && left > 950 ? 'Ready' : k > 0.45 ? 'steady' : 'wait';
    c.font = `800 ${Math.round(s * (say === 'PULL!' ? 0.62 : 0.42))}px Shantell, sans-serif`; c.fillText(say, 0, 4); c.restore();
    // the word borrows the place of the small print for a moment
    foot.style.opacity = word && hit > 0 ? '0' : '1';
    if (word && hit > 0) { c.globalAlpha = Math.min(1, hit * 2); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `800 ${Math.round(R * 0.4)}px Shantell, sans-serif`; c.fillText(word, x, y + R * 1.55); c.globalAlpha = 1; }
  });
  return {
    el,
    update(u) {
      if (Array.isArray(u.beats)) { beats = u.beats as number[]; done = -1; }
      if ('label' in u) top.textContent = String(u.label);
      if ('note' in u) foot.textContent = String(u.note);
    },
  };
};
export default tug;
