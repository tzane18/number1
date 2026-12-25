// Watch the show without a TV: runs the built game in a headless browser, takes pictures, reports errors.
//   node tools/see.mjs --only=sumo --bots=10 --for=60 --every=2 --draft --out=/some/dir [--edition=<id>] [--venue=0..4] [--traps=goose,jelly,piano] [--played=derby,cake] [--own (the picture stays with the first contestant, as on a phone of one's own: use it with --w=780 --h=440)] [--phones=2] [--stars=0 (the robots come as ready made characters, beginning with this one)] [--from=45 (hurry to second 45 of the event without pictures: ten times as quick, and the way to look at an ending)] [--w=960] [--h=540] [--speed=1] [--seed=1] [--q='extra=1']
// --draft leaves out shadows and smoothing and is almost three times as fast. Use it for everything except judging the beauty.
// Writes 001.png..., sheet-N.png (contact sheets), log.txt and prints a summary: errors, results, how long each part took.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot, up } from './slot.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = a.out || '/tmp/see', W = +(a.w || 800), H = +(a.h || 450), secs = +(a.for || 40), every = +(a.every || 2), speed = +(a.speed || 1), port = +(a.port || await freePort());
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = []; const say = s => { log.push(s); if (!a.quiet) console.log(s); };

const from = +(a.from || 0); let free = await slot({ light: !!a.nopics || from > 0, say });
const srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' }); await up(port);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let bad = 0;
const watch = (page, who) => {
  page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t) || /\/audio\//.test(m.location().url)) return; if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') bad++; say(`[${who} ${m.type()}] ${t.slice(0, 700)}`); } else if (a.verbose) say(`[${who}] ${t.slice(0, 300)}`); });
  page.on('pageerror', e => { bad++; say(`[${who} CRASH] ${String(e.stack || e).slice(0, 900)}`); });
};
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(a.dpr || 1) }); watch(page, 'tv');
  const q = new URLSearchParams({ bots: String(a.bots ?? 6), speed: String(from ? 8 : speed), ...(a.lobby ? {} : { auto: '1' }), ...(a.nopics || from ? { blind: '1' } : {}), ...(a.draft ? { draft: '1' } : {}), ...(a.only ? { only: String(a.only) } : {}), ...(a.seed ? { seed: String(a.seed) } : {}), ...(a.stars === undefined ? {} : { stars: String(+a.stars) }), ...Object.fromEntries(['edition', 'venue', 'traps', 'played', 'level', 'length', 'help', 'final', 'own'].filter(k => a[k] !== undefined).map(k => [k, String(a[k])])), ...(a.events ? { events: String(a.events) } : {}) });
  await page.goto(`http://localhost:${port}/tv?${q}${a.q ? '&' + a.q : ''}`);
  if (a.lobby) { await page.waitForSelector('.gate .go'); await page.waitForTimeout(400); await page.screenshot({ path: join(out, 'gate.png') }); await page.click('.gate .go'); }
  await page.waitForFunction(() => window.wis?.show?.joinInfo?.code, null, { timeout: 45000 });
  const code = await page.evaluate(() => window.wis.show.joinInfo.code);
  if (a.edition && a.only) { const has = await page.evaluate(id => (window.wis.show.games.find(r => r.id === id)?.editions || []).map(e => e.id), String(a.only).split(',')[0]); if (has.length && !['', '-', 'plain', ...has].includes(String(a.edition))) throw new Error(`there is no edition "${a.edition}", only ${has.join(', ')}`); }
  const phones = [];
  for (let i = 0; i < +(a.phones || 0); i++) { const cx = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const p = await cx.newPage(); watch(p, 'phone' + i); await p.goto(`http://localhost:${port}/${code}`); phones.push(p); }
  if (from) {
    // nobody looks at the first part, so it does not have to be drawn. Then wait with the clock stopped until it is our turn to use a real browser
    await page.evaluate(at => new Promise(ok => { const w = window.wis; let t = -1; const i = setInterval(() => { const on = !/^(lobby|gate|)$/.test(w.show.now || ''); if (on && t < 0) t = w.clock.now; if ((t >= 0 && w.clock.now - t >= at) || w.show.now === 'done') { clearInterval(i); w.clock.paused = w.show.now !== 'done'; ok(); } }, 4); }), from);
    if (!a.nopics) { free(); free = await slot({ say }); }
    await page.evaluate(v => { const w = window.wis; w.clock.speed = v; w.world.blind = false; w.clock.paused = false; }, speed); say(`second ${from}: from here on with pictures`);
  }
  const t0 = Date.now(); let n = 0, last = '', part = 0; const parts = []; const peak = { calls: 0, tris: 0 }, heap = [];
  for (;;) {
    const s = await page.evaluate(() => { const w = window.wis; return { now: w.show.now, phase: w.show.phase, t: w.clock.now, errors: w.show.errors.slice(), hist: w.show.history.slice(), calls: w.world.renderer.info.render.calls, tris: w.world.renderer.info.render.triangles, geo: w.world.renderer.info.memory.geometries, tex: w.world.renderer.info.memory.textures }; });
    if (s.calls > peak.calls) peak.calls = s.calls; if (s.tris > peak.tris) peak.tris = s.tris;
    if (s.now !== last) { heap.push(`${s.now} ${s.geo}/${s.tex}`); if (last) parts.push([last, +(s.t - part).toFixed(1)]); part = s.t; last = s.now; say(`${((Date.now() - t0) / 1000).toFixed(0)}s  > ${s.now}`); }
    n++; const name = String(n).padStart(3, '0');
    if (!a.nopics) { await page.screenshot({ path: join(out, name + '.png') }); for (let i = 0; i < phones.length; i++) await phones[i].screenshot({ path: join(out, `${name}-phone${i}.png`) }); }
    if (s.now === 'done' || (Date.now() - t0) / 1000 > secs) { say('results: ' + JSON.stringify(s.hist)); if (s.now === 'done' && !s.hist.length) { bad++; say('NOTHING WAS PLAYED: too few or too many players for this event?'); } if (s.errors.length) { bad += s.errors.length; say('SHOW ERRORS: ' + s.errors.join('\n')); } break; }
    await page.waitForTimeout(Math.max(30, n * every * 1000 - (Date.now() - t0)));
  }
  say('parts: ' + parts.map(p => p.join(' ')).join(', '));
  if (!a.nopics) { say(`heaviest picture: ${peak.calls} draw calls, ${Math.round(peak.tris / 1000)}k triangles (keep under 450 and 500k)`); say('geometries/textures at each change: ' + heap.join(', ')); }
  if (!a.nopics) { const cols = +(a.cols || 4), rows = +(a.rows || 4), tw = +(a.tile || 480); for (let i = 0, k = 1; i < n; i += cols * rows, k++) { const fs = []; for (let j = i; j < Math.min(n, i + cols * rows); j++) fs.push(join(out, String(j + 1).padStart(3, '0') + '.png')); execFileSync('montage', [...fs, '-tile', `${cols}x`, '-geometry', `${tw}x+3+3`, '-background', '#222', join(out, `sheet-${k}.png`)]); } }
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 600)); } finally { await browser.close(); srv.kill(); free(); }
writeFileSync(join(out, 'log.txt'), log.join('\n'));
console.log(bad ? `PROBLEMS: ${bad}` : 'clean', 'pictures in', out); process.exit(bad ? 1 : 0);
