// A whole living room over the real relay: the TV page (drawing nothing) and up to 40 network phones that think for themselves.
//   node tools/crowd.mjs --phones=30 --for=100 --speed=3 [--only=sumo] [--events=4] [--lag=80] [--url=https://...]
//   --chaos       phones vanish and come back, one goes home for good, one never presses anything, one is new half way through
//   --reload=40   the TV page is reloaded after so many seconds, as if the laptop had been restarted; --reload=climb waits for that event, --reload=final for whatever ends the show
//   --stars       everybody comes as a ready made character
//   --bed=5       so many people go to bed for good when the second event begins
// Prints how the show went, every error, and how many messages the relay had to carry.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import WebSocket from 'ws';
import { freePort, slot } from './slot.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = process.env.WIS_OUT || join(root, 'dist'), N = +(a.phones || 30), speed = +(a.speed || 1), secs = +(a.for || 100), port = await freePort();
// the phones borrow the brain of the robots
mkdirSync(join(dist, 'tmp'), { recursive: true }); const brainFile = join(dist, 'tmp', `brain-${process.pid}.mjs`);
await build({ stdin: { contents: `export { botThink, newBot, botDoodle, testerName } from './src/stage/bots.ts'; export { Rng } from './src/shared/rng.ts'; export { CALM, gather, PROTO } from './src/shared/proto.ts'; export { STARS, starOf } from './src/content/stars'; export { outfit, wearAll } from './src/content/wardrobe';`, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: brainFile, logLevel: 'error' });
const { botThink, newBot, botDoodle, testerName, Rng, CALM, gather, PROTO, STARS, starOf, outfit, wearAll } = await import(pathToFileURL(brainFile).href);

const free = await slot({ light: true }), log = [], say = s => { log.push(s); console.log(s); }; let bad = 0;
const srv = a.url ? null : spawn(process.execPath, [join(dist, 'server.mjs'), String(port)], { stdio: 'ignore', env: { ...process.env, WIS_LAG: String(a.lag || 0) } });
const base = a.url || `http://localhost:${port}`, ws = base.replace(/^http/, 'ws'); await new Promise(ok => setTimeout(ok, 500));
const count = { phones: 0, bytes: 0, joins: 0, lost: 0, kinds: {} };

class Phone {
  constructor(i) { this.i = i; this.pid = 'crowd' + String(i).padStart(4, '0') + Math.random().toString(36).slice(2, 8); this.r = new Rng(i * 77 + 5); this.p = { slot: i, name: testerName(i), pad: null, padId: -1, bot: newBot(this.r, false) }; this.doodle = a.stars ? starOf(STARS[i % STARS.length].id) : botDoodle(this.r); this.off = 0; this.tv = 0; this.at = 0; this.back = 250; this.fresh = 0; this.want = true; this.host = false; this.sleepy = false; this.pads = 0; this.sent = 0; }
  now() { return this.tv + (performance.now() - this.at) * speed; }
  connect() {
    if (!this.want) return; count.joins++;
    const w = (this.ws = new WebSocket(`${ws}/ws/${code}?role=phone&pid=${this.pid}`));
    w.on('open', () => { this.back = 250; }); w.on('error', () => {});
    w.on('close', c => { if (this.ws !== w) return; this.closed = c; this.ws = null; if (this.want) { setTimeout(() => this.connect(), this.back); this.back = Math.min(4000, this.back * 1.7); } });
    w.on('message', d => this.hear(d.toString()));
  }
  tell(m) { if (this.ws?.readyState !== 1) return; const s = JSON.stringify(m); count.phones++; this.sent++; count.bytes += s.length; const k = m.t === 'in' ? this.p.pad?.kind ?? this.p.pad?.k : m.t; count.kinds[k] = (count.kinds[k] || 0) + 1; this.ws.send(s); }
  hear(s) {
    if (s[0] === 'W') { this.p.slot = JSON.parse(s.slice(1)).slot; this.tell({ t: 'hi', n: this.p.name, d: this.known ? undefined : this.doodle, v: PROTO }); this.known = true; for (let i = 0; i < 3; i++) setTimeout(() => this.tell({ t: 'clk', a: performance.now() }), 100 + i * 150); return; }
    if (s[0] === 'H') { if (s === 'H1' && this.known) this.tell({ t: 'hi', n: this.p.name, d: this.doodle, v: PROTO }); return; } if (s === 'pong') return;
    const m = JSON.parse(s), p = this.p;
    if (m.t === 'clk') { const n = performance.now(); this.tv = m.b + ((n - m.a) / 2) * speed; this.at = n; }
    else if (m.t === 'slip') this.tv -= m.ms;
    else if (m.t === 'me') this.host = m.me.host;
    else if (m.t === 'pad') { if (m.id === p.padId) return; Object.assign(p, { pad: m.pad, padId: m.id, held: false, touched: false, done: false, last: null, fainted: false }); this.pads++; this.fresh = 0.4; }
    else if (m.t === 'up' && m.id === p.padId && p.pad) Object.assign(p.pad, m.up);
  }
  /** what its owner does */
  live(dt) {
    const p = this.p; if (!p.pad || !this.at || this.sleepy || this.ws?.readyState !== 1) return;
    const send = (_, i) => { p.touched = true; p.last = i; if (i.done) p.done = true; if (i.v === 1) p.held = true; if (i.v === 0) p.held = false; if (i.v === 2) { p.held = false; p.fainted = true; setTimeout(() => (p.fainted = false), (p.pad?.faint ?? 1) * 1000 / speed); } 
      // a real phone gathers taps, and more patiently while somebody hammers
      if (i.n && p.pad?.k === 'btn') { this.taps = (this.taps || 0) + 1; const q = (performance.now() - (this.tapped || 0)) * speed; if (q > CALM) this.burst = 0; if (q < gather(this.burst || 0)) return; this.burst = (this.burst || 0) + 1; this.tapped = performance.now(); i = { ...i, n: this.taps }; this.taps = 0; }
      this.tell({ t: 'in', id: p.padId, i }); };
    if (p.pad.k === 'custom') { this.fresh -= dt; if (this.fresh > 0) return; const r = this.r, t = this.now(), q = p.pad; this.fresh = r.range(0.5, 1.8);
      if (q.kind === 'cake') { if (!p.done) { const an = r.range(0, 3), o = r.range(-150, 150); send(p, { c: [500 + o - Math.cos(an) * 700, 500 + o - Math.sin(an) * 700, 500 + o + Math.cos(an) * 700, 500 + o + Math.sin(an) * 700].map(Math.round), t, done: 1 }); } else send(p, { w: 'fling', t }); }
      else if (q.kind === 'parcel') { const to = q.to?.length ? r.pick(q.to) : null; if (q.box && to != null) send(p, { to: typeof to === 'object' ? to.s ?? to.slot : to, b: q.box.id, t }); else send(p, { g: q.from?.s ?? -1, t }); }
      else if (q.kind === 'tug') send(p, { n: 1, t });
      else if (q.kind === 'scribble') { if (q.step && !p.loo) { p.loo = true; send(p, { x: r.int(0, q.opts.length - 1), t }); } else if (!q.step && !p.touched) { p.loo = false; send(p, { i: r.int(0, q.opts.length - 1), t }); } }
      else if (q.kind !== 'keepsake') send(p, { v: 1, n: 1, t });
      return; }
    botThink(p, dt, this.now(), this.r, send, () => (p.pad.dress ? { ...wearAll(p.pad.under, outfit(1 + this.r.int(3), n => this.r.int(n))), e: [] } : this.doodle));
  }
}
let code = '', page, browser; const phones = [];
const q = new URLSearchParams({ blind: '1', speed: String(speed), ...(a.only ? { only: String(a.only) } : {}), ...(a.events ? { events: String(a.events) } : {}), ...(a.seed ? { seed: String(a.seed) } : {}) });
const errors = () => page.evaluate(() => ({ now: window.wis?.show?.now ?? 'gate', last: !!window.wis?.show?.games.some(r => r.final && r.id === window.wis.show.now), at: window.wis?.show?.at, errors: window.wis?.show?.errors.slice() ?? [], hist: window.wis?.show?.history.slice() ?? [], sent: window.__sent, big: window.__big, who: window.wis?.show?.players.length ?? 0, on: window.wis?.show?.players.filter(p => p.on).length ?? 0 }));
const enter = async () => { await page.goto(`${base}/tv?${q}`); await page.waitForSelector('.gate .go', { timeout: 25000 }); await page.waitForTimeout(700); const t = await page.locator('.gate').innerText(); await page.click('.gate .go.on, .gate .go'); await page.waitForFunction(() => window.wis?.show?.joinInfo?.code, null, { timeout: 25000 }); return t.replace(/\s+/g, ' '); };
try {
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const cx = await browser.newContext({ viewport: { width: 640, height: 360 } }); page = await cx.newPage();
  await page.addInitScript(() => { window.__sent = 0; window.__big = 0; const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { window.__sent++; window.__big += d.length ?? 0; return s.call(this, d); }; });
  page.on('console', m => { if (m.type() === 'error' && !/audio/.test(m.location().url + m.text())) { bad++; say('[tv error] ' + m.text().slice(0, 500)); } }); page.on('pageerror', e => { bad++; say('[tv CRASH] ' + String(e.stack || e).slice(0, 700)); });
  await enter(); code = await page.evaluate(() => window.wis.show.joinInfo.code);
  for (let i = 0; i < N; i++) { const p = new Phone(i); phones.push(p); p.connect(); await new Promise(ok => setTimeout(ok, 25)); }
  await page.waitForFunction(n => window.wis.show.players.filter(p => p.d).length >= n, N, { timeout: 15000 }).catch(() => {}); let s = await errors(); say(`${s.who} players on the green, ${s.on} connected`); if (s.who < N) { bad++; say(`ONLY ${s.who} OF ${N} GOT IN`); }
  const before = { ...count }; let last = performance.now(); const beat = setInterval(() => { const n = performance.now(), dt = ((n - last) / 1000) * speed; last = n; for (const p of phones) p.live(Math.min(dt, 0.5)); }, 40);
  (phones.find(p => p.host) ?? phones[0]).tell({ t: 'host', do: 'start' });
  const t0 = Date.now(); let was = '', mark = [0, 0, 0], reloaded = !a.reload, nextDrop = 6000, beds = +(a.bed || 0); const parts = []; const el = () => (Date.now() - t0) / 1000;
  if (a.chaos) { phones[1].sleepy = true; setTimeout(() => { const p = phones[2]; p.want = false; p.ws?.close(); say(`   (${p.p.name} goes home for good)`); }, 15000); setTimeout(() => { const p = new Phone(N); phones.push(p); p.connect(); say(`   (${p.p.name} arrives late)`); }, 30000); }
  for (;;) {
    s = await errors(); if (s.now !== was) { if (was) parts.push([was, Math.round((el() - mark[0]) * speed), count.phones - mark[1], s.sent - mark[2]]); mark = [el(), count.phones, s.sent]; say(`${el().toFixed(0)}s > ${s.now}`); was = s.now; }
    if (a.chaos && Date.now() - t0 > nextDrop) { nextDrop += 1500 + Math.random() * 3500; const p = phones[3 + Math.floor(Math.random() * (N - 3))]; if (p?.ws && p.want) { count.lost++; const w = p.ws; if (Math.random() < 0.5) w.terminate(); else { p.want = false; w.close(); setTimeout(() => { p.want = true; p.back = 250; p.ws = null; p.connect(); }, 1500 + Math.random() * 12000); } } }
    if (beds && s.at >= 2) { const l = phones.slice(-beds); beds = 0; for (const p of l) { p.want = false; p.ws?.close(); } say(`   (${l.map(p => p.p.name).join(', ')} go to bed)`); }
    if (!reloaded && (Number.isFinite(+a.reload) ? el() > +a.reload : (a.reload === 'final' ? s.last : s.now === a.reload) && el() - mark[0] > 24 / speed)) { reloaded = true; const at = s.at; const t = await enter(); say(`   (the TV was reloaded during "${was}", event number ${at}; the page says: ${t.slice(0, 150)})`); await page.waitForTimeout(1500); s = await errors(); say(`   after the reload: ${s.who} players, ${s.on} connected, event number ${s.at}`); if (s.who < N) { bad++; say('PEOPLE WERE LOST IN THE RELOAD'); } (phones.find(p => p.host) ?? phones[0]).tell({ t: 'host', do: 'start' }); }
    if (el() > secs) break; await page.waitForTimeout(250);
  }
  clearInterval(beat); s = await errors(); if (s.errors.length) { bad += s.errors.length; say('SHOW ERRORS ' + s.errors.join('\n')); }
  const min = el() * speed / 60, fromPhones = count.phones - before.phones; say('events: ' + s.hist.map(h => `${h.id} ${h.secs}s`).join(', ')); say(`${phones.filter(p => p.ws?.readyState === 1).length} of ${phones.length} phones connected at the end, ${count.lost} drops, pads per phone ${(phones.reduce((x, p) => x + p.pads, 0) / phones.length).toFixed(0)}, slowest thumb sent ${Math.min(...phones.filter(p => !p.sleepy && p.want).map(p => p.sent))}`);
  say(`relay: ${fromPhones} messages from phones (${(fromPhones / min).toFixed(0)} a minute of show, ${(fromPhones / min / N).toFixed(1)} each), ${s.sent} from the TV${a.reload ? ' since the reload' : ''} (${(s.sent / min).toFixed(0)} a minute, ${Math.round(s.big / 1024)} KB); a show of ten minutes needs about ${Math.round((fromPhones + s.sent) / min * 10)}`);
  say('messages per part (seconds, from phones, from the TV):\n' + parts.sort((x, y) => y[2] + y[3] - x[2] - x[3]).slice(0, 24).map(p => `  ${p[0].padEnd(20)} ${String(p[1]).padStart(4)}s ${String(p[2]).padStart(6)} ${String(p[3]).padStart(6)}`).join('\n'));
  say('by kind: ' + Object.entries(count.kinds).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', '));
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 700)); } finally { await browser?.close(); srv?.kill(); free(); for (const p of phones) { p.want = false; p.ws?.terminate(); } }
if (a.out) { mkdirSync(a.out, { recursive: true }); writeFileSync(join(a.out, 'log.txt'), log.join('\n')); }
console.log(bad ? `PROBLEMS: ${bad}` : 'clean'); process.exit(bad ? 1 : 0);
