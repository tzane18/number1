import { chance } from '../../shared/steady';
import type { Game } from '../game';

/**
 * The gramophone. It plays the most polite minuet ever written, and it can stop dead, skip, get stuck, run down
 * and go backwards. If the recording is missing, a tiny wind up oompah band is played note by note instead.
 */
export const TRACK = 'waltz';
export interface Band {
  on: boolean; tempo: number; beat: number; start(tempo: number, back?: boolean): void; cut(): void; gap(secs: number): void; bend(to: number): void; /** the needle jumps back to the same three notes */ stuck(times: number): number;
  tick(dt: number): boolean; parp(size?: number): void; scratch(vol?: number): void; flush(size?: number): void; /** give back everything borrowed from the sound desk */ close(): void;
}

// eighth notes, semitones above C, a dot is a rest
const TUNE = '7 . 7 9 7 . 4 . 7 . 7 9 7 . 4 . 12 . 11 9 11 . 7 . 9 11 9 7 5 . . . 5 . 5 7 5 . 2 . 5 . 5 7 5 . 2 . 11 . 9 7 9 . 5 . 7 9 11 14 12 . . .'.split(' ').map(s => (s === '.' ? null : Number(s)));
const BASS = [0, 7, 0, 7, 0, 7, 0, 7, 0, 7, 0, 4, 5, 9, 7, 2, 2, 7, 2, 7, 2, 7, 2, 7, 7, 11, 7, 2, 7, 11, 0, 7];

export function makeBand(g: Game): Band {
  const c = g.sound.ctx, recorded = g.sound.hasMusic(TRACK);
  // (noises never throw the show's dice: a phone that keeps quiet does not mix them, and still has to show the same)
  // the recording itself, for the two tricks a gramophone can do and the sound desk can not
  let disc: AudioBuffer | null = null, wrong: AudioBuffer | null = null, rev: { s: AudioBufferSourceNode; v: GainNode } | null = null;
  const slice = (from: number, secs: number, back: boolean, soft = 0): AudioBuffer | null => {
    if (!c || !disc) return null; const r = disc.sampleRate, a = Math.floor(from * r), n = Math.min(Math.floor(secs * r), disc.length - a), out = c.createBuffer(disc.numberOfChannels, n, r), f = Math.max(1, soft * r);
    for (let ch = 0; ch < disc.numberOfChannels; ch++) { const x = disc.getChannelData(ch), y = out.getChannelData(ch); for (let i = 0; i < n; i++) y[i] = x[a + (back ? n - 1 - i : i)]! * (soft ? Math.min(1, i / f, (n - i) / f) : 1); }
    return out;
  };
  if (recorded && c) void g.sound.load('/audio/music/waltz.mp3').then(b => { disc = b; if (b) wrong = slice(8 + chance() * 14, 16, true); }).catch(() => {});
  const desk = (g.sound as unknown as { musicBus?: AudioNode }).musicBus;
  const unwind = () => { if (!rev) return; try { rev.v.gain.value = 0; rev.s.stop(); } catch { /* never started */ } rev = null; g.sound.music(TRACK, 0.05); };
  const make = (secs: number, fn: (t: number, k: number) => number): AudioBuffer | null => { if (!c) return null; const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = fn(i / c.sampleRate, i / n); return b; };
  const sq = (x: number) => Math.tanh(Math.sin(x) * 2.4), env = (t: number, k: number, at = 0.008) => Math.min(1, t / at) * (1 - k) ** 1.3;
  const F = 261.63 * Math.PI * 2;
  const lead = make(0.24, (t, k) => (sq(F * 2 * t + Math.sin(t * 38) * 0.25) * 0.5 + Math.sin(F * 4 * t) * 0.2) * env(t, k));
  const tuba = make(0.26, (t, k) => (Math.sin((F / 2) * t) + 0.45 * Math.sin(F * t) + 0.25 * Math.sin(F * 1.5 * t)) * 0.7 * env(t, k, 0.014));
  const pah = make(0.13, (t, k) => (sq(F * t) + sq(F * 1.26 * t) + sq(F * 1.498 * t)) * 0.2 * env(t, k));
  let ph = 0, y = 0; const raspberry = make(1.15, (t, k) => { const f = 92 - 46 * k + Math.sin(t * 47) * 9; ph += f / (c?.sampleRate ?? 48000); const s = (ph % 1) * 2 - 1, gate = Math.sin(t * (128 - 60 * k)) > -0.35 ? 1 : 0.12; y += ((s + (chance() - 0.5) * 0.7) * gate - y) * 0.3; return y * 0.95 * Math.min(1, t / 0.012) * (1 - k ** 5); });
  let z = 0; const needle = make(0.26, (t, k) => { z += ((chance() * 2 - 1) - z) * (0.1 + 0.75 * Math.abs(Math.sin(k * 5.2))); return z * 0.9 * (1 - k) ** 0.7 * Math.min(1, t / 0.003); });
  let u1 = 0, u2 = 0; const water = make(1.7, (t, k) => { u1 += ((chance() * 2 - 1) - u1) * (0.05 + 0.3 * Math.sin(Math.min(1, k * 1.15) * Math.PI)); u2 += (u1 - u2) * 0.6; return u2 * 2.6 * Math.min(1, t / 0.05) * (1 - k) ** 0.8 * (1 + 0.45 * Math.sin(t * (30 + 50 * k)) * k); });
  /** seconds in a note. The dancers hop to it, so it is the same with and without the recording */
  const NOTE = 0.168; let step = 0, acc = 0, hush = 0, look = 0;
  const B: Band = {
    on: false, tempo: 1, beat: 0,
    start(tempo, back = false) {
      B.on = true; B.tempo = tempo; acc = 0; hush = 0; unwind(); g.sound.hurry(tempo); g.sound.dip(1, 0.03);
      if (back && c && wrong && desk) { g.sound.music(null, 0.03); const s = c.createBufferSource(), v = c.createGain(); s.buffer = wrong; s.loop = true; s.playbackRate.value = tempo; s.connect(v).connect(desk); s.start(); rev = { s, v }; }
    },
    // a line being spoken would turn the music back up by itself when it ends, so the commentators are silenced too
    cut() { B.on = false; g.talk.hush(); g.sound.dip(0, 0.012); if (rev) { rev.v.gain.value = 0; } B.scratch(); },
    gap(secs) { hush = secs; g.talk.hush(); g.sound.dip(0, 0.012); },
    bend(to) { B.tempo = to; g.sound.hurry(to); if (rev && c) rev.s.playbackRate.setTargetAtTime(to, c.currentTime, 0.1); },
    stuck(times) { const len = 0.31, b = slice(6 + g.rng.range(0, 30), len, false, 0.006), all = times * len; B.gap(all); if (b) for (let i = 0; i < times; i++) g.later(i * len, () => { g.sound.noise(b, { vol: 0.62 }); }); else for (let i = 0; i < times; i++) g.later(i * len, () => B.scratch(0.4)); return all; },
    flush(size = 1) { g.sound.noise(water, { rate: 1.25 / size, vol: 0.5 }); g.play('bubble', { rate: 0.6, vol: 0.5, delay: 0.5 }); },
    close() { unwind(); },
    parp(size = 1) { if (!g.sound.noise(raspberry, { rate: 1.15 / size, vol: 1 })) g.play('deflate', { rate: 0.5 }); g.play('buzz', { rate: 0.45 / size, vol: 0.5 }); },
    scratch(vol = 0.8) { g.sound.noise(needle, { vol }); },
    /** true on every beat */
    tick(dt) {
      if (!B.on) return false;
      if (hush > 0) { hush -= dt; if (hush <= 0) g.sound.dip(1, 0.02); return false; }
      look += dt; if (look > 0.4) { look = 0; if (!g.talk.busy) g.sound.dip(1, 0.05); }
      acc += dt * B.tempo; let hit = false;
      while (acc >= NOTE) {
        acc -= NOTE; const s = step++; if (s % 2 === 0) hit = true; B.beat = s;
        if (recorded) continue;
        const r = B.tempo ** 0.55, q = (n: number) => 2 ** (n / 12) * r, m = TUNE[s % TUNE.length];
        if (m !== null && m !== undefined) g.sound.noise(lead, { rate: q(m), vol: 0.3 });
        if (s % 2 === 0) { const b = BASS[(s >> 1) % BASS.length]!; if (s % 4 === 0) g.sound.noise(tuba, { rate: q(b > 6 ? b - 12 : b), vol: 0.5 }); else g.sound.noise(pah, { rate: q([5, 2].includes(b) ? 5 : b === 11 ? 7 : 0), vol: 0.34 }); }
      }
      return hit;
    },
  };
  return B;
}
