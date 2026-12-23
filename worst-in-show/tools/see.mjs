// Watch the show without a TV: runs the built game in a headless browser, takes pictures, reports errors.
//   node tools/see.mjs --only=sumo --bots=10 --for=60 --every=2 --out=/some/dir [--phones=2] [--w=960] [--h=540] [--speed=1] [--seed=1] [--q='extra=1']
// Writes 001.png..., sheet-N.png (contact sheets), log.txt and prints a summary: errors, results, how long each part took.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = a.out || '/tmp/see', W = +(a.w || 800), H = +(a.h || 450), secs = +(a.for || 40), every = +(a.every || 2), speed = +(a.speed || 1), port = +(a.port || 9000 + Math.floor(Math.random() * 900));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = []; const say = s => { log.push(s); if (!a.quiet) console.log(s); };

// at most three of these run at once on one machine; the others queue here
const SLOTS = +(process.env.WIS_SLOTS || 3); let slot = '';
for (let t = 0; !slot; t++) { for (let i = 0; i < SLOTS && !slot; i++) { const d = `/tmp/wis-slot-${i}`; try { mkdirSync(d); slot = d; } catch { try { if (Date.now() - statSync(d).mtimeMs > 200000) rmSync(d, { recursive: true, force: true }); } catch { /* gone already */ } } } if (!slot) { if (t === 0) say('(waiting for a free browser slot)'); await new Promise(ok => setTimeout(ok, 1000)); } }
const free = () => { if (slot) rmSync(slot, { recursive: true, force: true }); slot = ''; }; process.on('exit', free); for (const e of ['SIGINT', 'SIGTERM']) process.on(e, () => { free(); process.exit(2); });
const srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' });
await new Promise(ok => setTimeout(ok, 500));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let bad = 0;
const watch = (page, who) => {
  page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t) || /\/audio\//.test(m.location().url)) return; if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') bad++; say(`[${who} ${m.type()}] ${t.slice(0, 700)}`); } else if (a.verbose) say(`[${who}] ${t.slice(0, 300)}`); });
  page.on('pageerror', e => { bad++; say(`[${who} CRASH] ${String(e.stack || e).slice(0, 900)}`); });
};
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(a.dpr || 1) }); watch(page, 'tv');
  const q = new URLSearchParams({ bots: String(a.bots ?? 6), speed: String(speed), ...(a.lobby ? {} : { auto: '1' }), ...(a.nopics ? { blind: '1' } : {}), ...(a.only ? { only: String(a.only) } : {}), ...(a.seed ? { seed: String(a.seed) } : {}), ...(a.events ? { events: String(a.events) } : {}) });
  await page.goto(`http://localhost:${port}/tv?${q}${a.q ? '&' + a.q : ''}`);
  if (a.lobby) { await page.waitForSelector('.gate .go'); await page.waitForTimeout(400); await page.screenshot({ path: join(out, 'gate.png') }); await page.click('.gate .go'); }
  await page.waitForFunction(() => window.wis?.show?.joinInfo?.code, null, { timeout: 20000 });
  const code = await page.evaluate(() => window.wis.show.joinInfo.code);
  const phones = [];
  for (let i = 0; i < +(a.phones || 0); i++) { const cx = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const p = await cx.newPage(); watch(p, 'phone' + i); await p.goto(`http://localhost:${port}/${code}`); phones.push(p); }
  const t0 = Date.now(); let n = 0, last = '', part = 0; const parts = []; const peak = { calls: 0, tris: 0 }, heap = [];
  for (;;) {
    const s = await page.evaluate(() => { const w = window.wis; return { now: w.show.now, phase: w.show.phase, t: w.clock.now, errors: w.show.errors.slice(), hist: w.show.history.slice(), calls: w.world.renderer.info.render.calls, tris: w.world.renderer.info.render.triangles, geo: w.world.renderer.info.memory.geometries, tex: w.world.renderer.info.memory.textures }; });
    if (s.calls > peak.calls) peak.calls = s.calls; if (s.tris > peak.tris) peak.tris = s.tris;
    if (s.now !== last) { heap.push(`${s.now} ${s.geo}/${s.tex}`); if (last) parts.push([last, +(s.t - part).toFixed(1)]); part = s.t; last = s.now; say(`${((Date.now() - t0) / 1000).toFixed(0)}s  > ${s.now}`); }
    n++; const name = String(n).padStart(3, '0');
    if (!a.nopics) { await page.screenshot({ path: join(out, name + '.png') }); for (let i = 0; i < phones.length; i++) await phones[i].screenshot({ path: join(out, `${name}-phone${i}.png`) }); }
    if (s.now === 'done' || (Date.now() - t0) / 1000 > secs) { say('results: ' + JSON.stringify(s.hist)); if (s.errors.length) { bad += s.errors.length; say('SHOW ERRORS: ' + s.errors.join('\n')); } break; }
    await page.waitForTimeout(Math.max(30, n * every * 1000 - (Date.now() - t0)));
  }
  say('parts: ' + parts.map(p => p.join(' ')).join(', '));
  if (!a.nopics) { say(`heaviest picture: ${peak.calls} draw calls, ${Math.round(peak.tris / 1000)}k triangles (keep under 450 and 500k)`); say('geometries/textures at each change: ' + heap.join(', ')); }
  if (!a.nopics) { const cols = +(a.cols || 4), rows = +(a.rows || 4), tw = +(a.tile || 480); for (let i = 0, k = 1; i < n; i += cols * rows, k++) { const fs = []; for (let j = i; j < Math.min(n, i + cols * rows); j++) fs.push(join(out, String(j + 1).padStart(3, '0') + '.png')); execFileSync('montage', [...fs, '-tile', `${cols}x`, '-geometry', `${tw}x+3+3`, '-background', '#222', join(out, `sheet-${k}.png`)]); } }
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 600)); } finally { await browser.close(); srv.kill(); free(); }
writeFileSync(join(out, 'log.txt'), log.join('\n'));
console.log(bad ? `PROBLEMS: ${bad}` : 'clean', 'pictures in', out); process.exit(bad ? 1 : 0);
