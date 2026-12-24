import { NEAR } from '../shared/near';

/** Tiny blips made on the spot. The phone is only ever a garnish: everything important is heard from the TV. */
let ac: AudioContext | null = null;
/** what this phone's owner does not want. It stays on this phone */
export const hush = { sound: false, buzz: false };
const has = (k: string) => { try { return localStorage.getItem('wis.no.' + k) === '1'; } catch { return false; } };
hush.sound = has('sound'); hush.buzz = has('buzz');
export function setHush(k: 'sound' | 'buzz', on: boolean) { hush[k] = on; try { if (on) localStorage.setItem('wis.no.' + k, '1'); else localStorage.removeItem('wis.no.' + k); } catch { /* private window */ } }
export function unlockSound() {
  try {
    ac ??= new AudioContext({ latencyHint: 'interactive' });
    // iPhones can come back from a call "running" but silent; a suspend and resume clears it
    if (ac.state !== 'running') void ac.resume(); 
  } catch { /* no sound on this phone, and that is fine */ }
}
export function rewakeSound() { if (ac) void ac.suspend().then(() => ac!.resume()).catch(() => {}); }

function blip(f0: number, f1: number, ms: number, type: OscillatorType, vol: number, at = 0) {
  if (!ac || ac.state !== 'running' || hush.sound) return;
  if (NEAR && NEAR.loud !== false) vol *= 0.45; // the whole orchestra sits in the same phone
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + ms / 1000);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
}
export function play(name: string) {
  if (name === 'tick') blip(900, 500, 45, 'triangle', 0.12);
  else if (name === 'down') blip(240, 130, 90, 'triangle', 0.25);
  else if (name === 'up') blip(170, 340, 80, 'triangle', 0.18);
  else if (name === 'chime') { blip(660, 660, 140, 'sine', 0.2); blip(990, 990, 260, 'sine', 0.2, 0.12); }
  else if (name === 'squeak') blip(700 + Math.random() * 500, 1500 + Math.random() * 700, 130, 'square', 0.07);
  else if (name === 'hurt') { blip(900, 180, 260, 'square', 0.1); }
  else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => blip(f, f, 200, 'triangle', 0.2, i * 0.09));
  else if (name === 'pop') blip(300, 1200, 70, 'sine', 0.25);
  else if (name === 'thud') blip(160, 50, 160, 'sine', 0.35);
  else if (name === 'no') { blip(220, 180, 120, 'square', 0.08); blip(180, 140, 160, 'square', 0.08, 0.12); }
}
export function buzz(p: number | number[]) { if (hush.buzz) return; try { navigator.vibrate?.(p); } catch { /* iPhone */ } }
