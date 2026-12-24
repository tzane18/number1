import { Names } from '../../shared/names';
import { NEAR } from '../../shared/near';
import { clamp, Rng } from '../../shared/rng';
import { chance } from '../../shared/steady';

/** Every effect the show can ask for. Files live in public/audio/sfx/<name>-<n>.mp3; missing ones are synthesised. */
export type Sfx =
  | 'pop' | 'boing' | 'splat' | 'thud' | 'whoosh' | 'slide' | 'squeak' | 'ding' | 'buzz' | 'tick' | 'tock' | 'go' | 'join' | 'step' | 'jump' | 'land' | 'crash' | 'crack' | 'bang' | 'splash'
  | 'coin' | 'fanfare' | 'win' | 'lose' | 'drum' | 'cymbal' | 'roll' | 'stamp' | 'paper' | 'pencil' | 'curtain' | 'whistle' | 'horn' | 'bell' | 'gasp' | 'cheer' | 'laugh' | 'boo' | 'aww' | 'ooh' | 'clap'
  | 'chime' | 'zap' | 'creak' | 'stretch' | 'inflate' | 'deflate' | 'snore' | 'growl' | 'munch' | 'gallop' | 'rattle' | 'wind' | 'bubble' | 'sting';

/** sounds made by the audience in the hall */
const AUDIENCE = new Set<Sfx>(['gasp', 'cheer', 'laugh', 'boo', 'aww', 'ooh', 'clap']);
declare const __BUILD__: string;
/** audio files keep their names, so every build asks for them under a new address and no browser can mix old with new */
/** seconds the band needs to settle into a new speed */
const GLIDE = 0.25;
const V = '?v=' + (typeof __BUILD__ === 'string' ? __BUILD__ : 'dev');

type Clip = [pack: string, offset: number, bytes: number, secs: number];
interface Track { f: string; gain?: number; bpm?: number; beat0?: number; from?: number; to?: number }
interface Manifest {
  sfx: Record<string, string[]>; music: Record<string, Track>; voices: string[];
  /** where every recording is: [pack, offset, bytes, seconds] inside voice/<pack>.bin */ lines: Record<string, Clip>; names: Record<string, Clip>;
  /** thousands more names, written short: one text for every pack in names/, "tristan=tristen=trystan 3420 84|…" is who shares a recording, its bytes, its length in hundredths */ more?: string[];
  /** other spellings of names that were recorded first: "jayden=jaden=jaiden|…" */ same?: string;
  /** the same for effects, all in one file */ pack?: { f: string; at: Record<string, [offset: number, bytes: number]> };
}
type Say = { line?: string; name?: string };

/**
 * All sound comes out of the TV. Music ducks under speech, effects never pile up into mush,
 * and everything still works (just quieter) if a file fails to load.
 */
export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode; private musicBus!: GainNode; private duck!: GainNode; private level!: GainNode; private sfxBus!: GainNode; private voiceBus!: GainNode; private bedBus!: GainNode; /** effects take a step back while somebody speaks */ private aside!: GainNode;
  private man: Manifest = { sfx: {}, music: {}, voices: [], lines: {}, names: {} };
  private bufs = new Map<string, Promise<AudioBuffer | null>>();
  /** the track that is on. At second `at` the band was `pos` seconds into the recording and played `was` times as fast as written */
  private cur: { name: string; src: AudioBufferSourceNode; gain: GainNode; at: number; pos: number; was: number } | null = null;
  private wantMusic: string | null = null; private recent: string[] = [];
  private live: { at: number; name: string }[] = [];
  private rng = new Rng();
  private volume = 0.9;
  ready: Promise<void>;

  constructor() {
    try { const v = Number(localStorage.getItem('wis.vol')); if (v > 0) this.volume = v; } catch { /* private window */ }
    const get = (f: string) => fetch('/audio/' + f + V).then(r => (r.ok ? r.json() : null)).then(m => { if (m) Object.assign(this.man, m as Partial<Manifest>); }).catch(() => {});
    this.ready = Promise.all([get('bank.json'), get('voice/voice.json')]).then(() => {});
    this.again = () => get('voice/voice.json').then(() => this.spread());
    this.ready = this.ready.then(() => this.spread());
  }
  private names = new Names({});
  private spread() {
    const { names, more, same } = this.man; this.names = new Names(names); const put = (who: string, c: Clip | undefined) => { if (c) for (const n of who.split('=')) names[n.replace(/_/g, ' ')] = c; };
    more?.forEach((t, i) => { let at = 0; for (const e of t.split('|')) { const [who, bytes, secs] = e.split(' '); put(who!, ['names/m-' + i, at, Number(bytes), Number(secs) / 100]); at += Number(bytes); } });
    for (const g of same?.split('|') ?? []) put(g, names[g.slice(0, g.indexOf('=')).replace(/_/g, ' ')]);
  }
  private again: () => Promise<void>;
  /** How long every sentence takes is part of the show, so several phones that work out the same one all have to know it. */
  async sure() { await this.ready; for (let i = 0; i < 8 && !Object.keys(this.man.lines).length; i++) { await new Promise(ok => setTimeout(ok, 700)); await this.again(); } }
  /** The picture runs to catch up with the others, and nobody wants to hear that. */
  rush(on: boolean) { this.rushing = on; if (on) this.shush(); if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : this.volume, this.ctx.currentTime, 0.05); }
  private rushing = false;

  /** Can the commentator say this name? True until we know better. */
  knows(name: string) { return !Object.keys(this.man.names).length || this.nameKeys(name).length > 0; }
  /** how many people are here: a small room needs a louder audience, a big one brings its own */ room = 8;

  /** Must be called from a click: browsers keep pages silent until then. */
  unlock(): Promise<void> {
    if (this.off) return Promise.resolve();
    if (this.ctx) return this.ctx.resume().catch(() => {});
    // an iPhone whose little switch at the side says silent keeps web pages silent too, unless they say that they are here for the sound.
    // A guest who is far away may be in a call with the others on this very phone, and that call must not lose its sound
    const s = NEAR?.many === 'follow' ? undefined : (navigator as unknown as { audioSession?: { type: string } }).audioSession, ask = (type: string) => { if (s) try { s.type = type; } catch { /* then the switch decides */ } }; ask('playback');
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -5; limit.knee.value = 4; limit.ratio.value = 14; limit.attack.value = 0.003; limit.release.value = 0.16; limit.connect(c.destination);
    this.master = g(this.volume, limit); this.level = g(1, this.master); this.duck = g(1, this.level); this.musicBus = g(0.58 * this.mix.music, this.duck); this.bedBus = g(0.4 * this.mix.fx, this.duck); this.aside = g(1, this.master); this.sfxBus = g(0.85 * this.mix.fx, this.aside);
    // the two announcers have to be heard over thirty relatives: even them out, which also makes them about twice as loud
    const press = c.createDynamicsCompressor(); press.threshold.value = -28; press.knee.value = 12; press.ratio.value = 3; press.attack.value = 0.004; press.release.value = 0.16; press.connect(this.master); this.voiceBus = g(1, press);
    const up = c.resume().catch(() => {});
    // a cable was pulled, or a speaker fell asleep: the browser stops the sound and never starts it again by itself
    let ran = false, deaf = 0; // if not a single sound comes through, somebody is in a call here, and the show has to share
    setInterval(() => { if (c.state === 'running') ran = true; else if (!this.held && !this.off && c.state !== 'closed') { if (!ran && ++deaf === 2) ask('auto'); void c.resume().catch(() => {}); } }, 2000);
    void this.ready.then(() => { for (const n of ['pop', 'boing', 'ding', 'tick', 'go', 'join', 'whoosh', 'curtain', 'cheer', 'thud', 'splat'] as Sfx[]) for (const f of this.man.sfx[n] ?? []) void this.load('/audio/sfx/' + f); if (this.wantMusic) this.music(this.wantMusic); });
    return up;
  }
  /** the show is on hold, so silence is right */ private held = false;
  setVolume(v: number) { this.volume = clamp(v, 0.05, 1.4); try { localStorage.setItem('wis.vol', String(this.volume)); } catch { /* private window */ } if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05); return this.volume; }
  get vol() { return this.volume; }
  /** The host may want less band and more bang: 0 off, 1 quiet, 2 as it was made, 3 loud. */
  setMix(music: number, fx: number) {
    const k = [0, 0.45, 1, 1.5]; this.mix = { music: k[music] ?? 1, fx: k[fx] ?? 1 }; const c = this.ctx; if (!c) return;
    this.musicBus.gain.setTargetAtTime(0.58 * this.mix.music, c.currentTime, 0.08); this.bedBus.gain.setTargetAtTime(0.4 * this.mix.fx, c.currentTime, 0.08); this.sfxBus.gain.setTargetAtTime(0.85 * this.mix.fx, c.currentTime, 0.08);
  }
  private mix = { music: 1, fx: 1 };

  load(url: string): Promise<AudioBuffer | null> {
    let p = this.bufs.get(url); const inPack = !p && url.startsWith('/audio/sfx/') ? this.man.pack?.at[url.slice(11)] : undefined;
    if (inPack) { p = this.slice('/audio/' + this.man.pack!.f, inPack[0], inPack[1]); this.bufs.set(url, p); void p.then(b => { if (!b) this.bufs.delete(url); }); }
    if (!p) { p = fetch(url + V).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then(b => this.ctx!.decodeAudioData(b)).catch(() => { this.bufs.delete(url); return null; }); this.bufs.set(url, p); }
    return p;
  }

  // ---------------------------------------------------------------- effects
  /** Play an effect. `rate` changes pitch, `pan` -1..1, `delay` in seconds. */
  play(name: Sfx, o: { vol?: number; rate?: number; pan?: number; delay?: number; vary?: number } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.rushing) return;
    const n = c.currentTime + (o.delay ?? 0);
    // the same sound many times at once is just noise: thin it out
    this.live = this.live.filter(l => n - l.at < 0.09);
    if (this.live.filter(l => l.name === name).length >= 3 || this.live.length > 12) return;
    this.live.push({ at: n, name });
    const files = this.man.sfx[name], rate = (o.rate ?? 1) * (1 + (this.rng.next() - 0.5) * (o.vary ?? 0.12));
    const vol = (o.vol ?? 1) * (AUDIENCE.has(name) ? (this.room <= 6 ? 1.3 : this.room >= 12 ? 0.72 : 1) : 1);
    if (!files?.length) { synth(c, this.out(vol, o.pan), name, rate, n); return; }
    void this.load('/audio/sfx/' + this.rng.pick(files)).then(b => { if (!b) { synth(c, this.out(vol, o.pan), name, rate, c.currentTime); return; } const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(this.out(vol, o.pan)); s.start(Math.max(c.currentTime, n)); });
  }
  private out(vol: number, pan = 0): AudioNode { const c = this.ctx!, g = c.createGain(); g.gain.value = vol; if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(this.sfxBus); } else g.connect(this.sfxBus); return g; }
  /** One rung of a rising scale, for points and arrivals. */
  ladder(i: number, vol = 0.5) { const scale = [0, 2, 4, 7, 9], st = scale[i % 5]! + 12 * Math.floor(Math.min(i, 14) / 5); this.play('chime', { rate: 2 ** (st / 12), vol, vary: 0.01 }); }

  /** Play a player's own noise, recorded on their phone or picked from the drawer. */
  noise(b: AudioBuffer | null, o: { rate?: number; vol?: number; pan?: number } = {}) { const c = this.ctx; if (!c || !b || c.state !== 'running') return false; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; s.connect(this.out(o.vol ?? 1, o.pan)); s.start(); return true; }

  // ---------------------------------------------------------------- music
  /** Cross-fade to a track, or fade out with null. */
  music(name: string | null, fade = 0.9) {
    this.wantMusic = name;
    const c = this.ctx; if (!c) return;
    if (this.cur?.name === name) return;
    const old = this.cur; this.cur = null;
    if (old) { old.gain.gain.setTargetAtTime(0, c.currentTime, fade / 3); old.src.stop(c.currentTime + fade * 2); }
    const t = name ? this.man.music[name] : undefined; if (!name || !t) return;
    // a minute of music takes twenty megabytes once it is unpacked, so only the last few stay
    const url = '/audio/music/' + t.f; this.recent = [...this.recent.filter(u => u !== url), url]; while (this.recent.length > (NEAR ? 2 : 4)) this.bufs.delete(this.recent.shift()!);
    void this.load(url).then(b => {
      if (!b || this.wantMusic !== name || this.cur) return;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true;
      if (t.to) { s.loopStart = t.from ?? 0; s.loopEnd = t.to; }
      g.gain.value = 0; g.gain.setTargetAtTime(t.gain ?? 1, c.currentTime, fade / 4); s.connect(g).connect(this.musicBus); s.start(0, 0); this.cur = { name, src: s, gain: g, at: c.currentTime, pos: 0, was: this.tempo };
      s.playbackRate.value = this.tempo;
    });
  }
  /**
   * Where the beat is, for anything that has to happen on it: milliseconds from now until the next beat is heard,
   * and milliseconds per beat. Null until a track with a known tempo is playing.
   */
  beat(): { next: number; gap: number } | null {
    const c = this.ctx, m = this.cur; if (!c || !m) return null; const t = this.man.music[m.name]; if (!t?.bpm) return null;
    // counted in seconds of the recording, because the band may have changed its speed on the way
    const gap = 60 / t.bpm, late = (c.outputLatency || c.baseLatency || 0) * 1000, a = t.from ?? 0; let x = this.played(c.currentTime); if (t.to && x > t.to) x = a + (x - a) % (t.to - a);
    const at = (((x - (t.beat0 ?? 0)) % gap) + gap) % gap;
    return { next: ((gap - at) % gap) * 1000 / this.tempo + late, gap: gap * 1000 / this.tempo };
  }
  private tempo = 1;
  /** how far into the recording the band is. Its speed glides from one value to the next, and so does this */
  private played(now: number) { const m = this.cur!, d = Math.max(0, now - m.at); return m.pos + this.tempo * d + (m.was - this.tempo) * GLIDE * (1 - Math.exp(-d / GLIDE)); }
  /** Speed the band up for the last stretch. 1 is normal. */
  hurry(rate: number) {
    const m = this.cur, c = this.ctx;
    if (m && c) { const t = c.currentTime, d = Math.max(0, t - m.at), v = this.tempo + (m.was - this.tempo) * Math.exp(-d / GLIDE); m.pos = this.played(t); m.at = t; m.was = v; m.src.playbackRate.setTargetAtTime(rate, t, GLIDE); }
    this.tempo = rate;
  }
  /** Pull the music right down for a hush, or let it back up. */
  dip(level: number, secs = 0.25) { if (this.ctx) { this.level.gain.cancelScheduledValues(this.ctx.currentTime); this.level.gain.setTargetAtTime(level, this.ctx.currentTime, secs / 2); } }
  /** is there a recording of this track? */
  hasMusic(name: string) { return !!this.man.music[name]; }

  // ---------------------------------------------------------------- speech
  /** Seconds a recording lasts, or null when there is none. */
  duration(k: Say): number | null { return this.clip(k)?.[3] ?? null; }
  private clip(k: Say): Clip | undefined { return k.line ? this.man.lines[k.line] : k.name ? this.man.names[k.name] : undefined; }
  hasLine(key: string) { return Object.hasOwn(this.man.lines, key); }
  /** Looks up a recorded first name: "Uncle Rob" if we have it, else "Rob", else nothing. */
  /** which recordings say this name */
  nameKeys(name: string): string[] { return this.names.keys(name); }
  private spoken = new Map<string, Promise<AudioBuffer | null>>();
  private recording(k: Say): Promise<AudioBuffer | null> {
    const c = this.clip(k), id = (k.line ? 'l/' : 'n/') + (k.line ?? k.name); if (!c || !this.ctx) return Promise.resolve(null);
    let p = this.spoken.get(id);
    if (p) this.spoken.delete(id); /* and in again at the end, so that the oldest come first */ else { p = this.slice(`/audio/${c[0].includes('/') ? '' : 'voice/'}${c[0]}.bin`, c[1], c[2]); void p.then(b => { if (!b) this.spoken.delete(id); }); }
    this.spoken.set(id, p);
    // one line takes about 0.4 MB once it is unpacked, and a phone has no room for a whole evening of them. An event has fewer than 50
    while (this.spoken.size > (NEAR ? 90 : 400)) this.spoken.delete(this.spoken.keys().next().value!);
    return p;
  }
  private packs = new Map<string, Promise<ArrayBuffer | null>>();
  /** One recording out of a pack. The pack is fetched once and kept. */
  private slice(url: string, at: number, bytes: number): Promise<AudioBuffer | null> {
    let pack = this.packs.get(url);
    if (!pack) { pack = fetch(url + V).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null); this.packs.set(url, pack); void pack.then(b => { if (!b) this.packs.delete(url); }); }
    return pack.then(b => (b && this.ctx ? this.ctx.decodeAudioData(b.slice(at, at + bytes)) : null)).catch(() => null);
  }
  private talking: AudioBufferSourceNode[] = [];
  /** Fetch recordings ahead of time so they start on cue. */
  prime(keys: Say[]) { if (this.ctx) for (const k of keys) void this.recording(k); }
  /** Speak recordings back to back. Resolves with the total length in seconds, or 0 when nothing could be played. */
  async speak(parts: Say[]): Promise<number> {
    const c = this.ctx; if (!c || c.state !== 'running' || this.rushing) return 0;
    const id = ++this.speech, bufs = await Promise.all(parts.map(p => this.recording(p)));
    if (bufs.some(b => !b) || id !== this.speech) return 0;
    this.quiet();
    let t = c.currentTime + 0.02; const t0 = t;
    for (const b of bufs) { const s = c.createBufferSource(); s.buffer = b; s.connect(this.voiceBus); s.start(t); this.talking.push(s); t += b!.duration - 0.03; }
    const len = t - t0; this.lower(this.duck, 0.26, len); this.lower(this.aside, 0.7, len);
    return len;
  }
  private lower(g: GainNode, to: number, secs: number) { const n = this.ctx!.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(to, n, 0.05); g.gain.setTargetAtTime(1, n + secs, 0.2); }
  private speech = 0;
  private quiet() { for (const s of this.talking) { try { s.stop(); } catch { /* finished */ } } this.talking = []; }
  shush() { this.speech++; this.quiet(); if (this.ctx) for (const g of [this.duck, this.aside]) { g.gain.cancelScheduledValues(this.ctx.currentTime); g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.15); } }
  pause(on: boolean) { this.held = on; if (!this.ctx || this.off) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }
  /** This phone keeps quiet, because another one in the same room makes the noise. Switching it on only works inside a press. */
  mute(on: boolean) { this.off = on; if (!on) { void this.unlock().then(() => { if (this.held) void this.ctx?.suspend(); }); return; } void this.ctx?.suspend(); }
  private off = false;
}

/** Quick cartoon noises made from nothing, used when a recording is missing. */
function synth(c: AudioContext, to: AudioNode, name: Sfx, rate: number, t: number) {
  const tone = (f0: number, f1: number, d: number, type: OscillatorType = 'triangle', v = 0.3, at = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0 * rate, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * rate), t + at + d); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v, t + at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + at + d); o.connect(g).connect(to); o.start(t + at); o.stop(t + at + d + 0.03); };
  const hiss = (d: number, f: number, v = 0.25, at = 0, q = 0.8) => { const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (chance() * 2 - 1) * (1 - i / n) ** 2; const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = 'bandpass'; fl.frequency.value = f * rate; fl.Q.value = q; g.gain.value = v; s.buffer = b; s.connect(fl).connect(g).connect(to); s.start(t + at); };
  switch (name) {
    case 'pop': case 'join': case 'bubble': tone(260, 900, 0.08, 'sine', 0.4); break;
    case 'boing': case 'jump': tone(170, 460, 0.2, 'triangle', 0.35); tone(460, 240, 0.22, 'triangle', 0.2, 0.18); break;
    case 'tick': case 'tock': tone(name === 'tick' ? 1300 : 900, 700, 0.05, 'square', 0.12); break;
    case 'go': case 'horn': case 'whistle': tone(523, 523, 0.5, 'sawtooth', 0.18); tone(784, 784, 0.5, 'sawtooth', 0.14); break;
    case 'ding': case 'chime': case 'coin': case 'bell': tone(880, 880, 0.5, 'sine', 0.3); tone(1760, 1760, 0.3, 'sine', 0.1); break;
    case 'thud': case 'land': case 'drum': case 'stamp': case 'step': tone(170, 55, 0.18, 'sine', 0.6); hiss(0.06, 500, 0.2); break;
    case 'whoosh': case 'slide': case 'curtain': case 'wind': hiss(0.4, 900, 0.35); break;
    case 'splat': case 'splash': case 'munch': hiss(0.18, 700, 0.6); tone(300, 80, 0.16, 'sine', 0.4); break;
    case 'crash': case 'bang': case 'crack': case 'cymbal': case 'zap': hiss(0.5, 1800, 0.6); tone(140, 40, 0.3, 'sine', 0.5); break;
    case 'squeak': case 'creak': case 'stretch': case 'inflate': tone(700, 1500, 0.14, 'square', 0.08); break;
    case 'lose': case 'deflate': case 'aww': tone(420, 130, 0.6, 'sawtooth', 0.16); break;
    case 'win': case 'fanfare': case 'sting': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.32, 'triangle', 0.3, i * 0.1)); break;
    case 'buzz': case 'boo': tone(150, 130, 0.45, 'square', 0.16); break;
    case 'roll': for (let i = 0; i < 16; i++) hiss(0.05, 350, 0.3, i * 0.06); break;
    case 'cheer': case 'clap': case 'ooh': case 'gasp': case 'laugh': for (let i = 0; i < 14; i++) hiss(0.07, 1500, 0.16, chance() * 0.8); break;
    default: tone(400, 300, 0.1, 'triangle', 0.2);
  }
}
