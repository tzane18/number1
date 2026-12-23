// Does anything pile up over a long evening? Plays shows quickly in a small window and writes down, at the start of every part,
// how many shapes, pictures, page elements and megabytes are in use. Numbers that only ever climb are leaks.
//   node tools/memory.mjs --for=60 --speed=6 --bots=10 [--only=blow,ten] [--events=4]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slot } from './slot.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const dist = process.env.WIS_OUT || join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'), port = 9950 + Math.floor(Math.random() * 40), free = await slot({});
const srv = spawn(process.execPath, [join(dist, 'server.mjs'), String(port)], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 500));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('CRASH ' + String(e.stack || e).slice(0, 400)); });
const q = new URLSearchParams({ auto: '1', draft: '1', bots: String(a.bots || 10), speed: String(a.speed || 6), ...(a.only ? { only: a.only } : {}), ...(a.events ? { events: a.events } : {}), seed: String(a.seed || 4) });
await p.goto(`http://localhost:${port}/tv?${q}`); await p.waitForFunction(() => window.wis?.show, null, { timeout: 45000 });
const t0 = Date.now(); let was = ''; console.log('  secs  part                      shapes pictures programs elements  heap MB');
while (Date.now() - t0 < (+a.for || 60) * 1000) {
  const s = await p.evaluate(() => { const w = window.wis, i = w.world.renderer.info; return { now: w.show.now, g: i.memory.geometries, t: i.memory.textures, p: i.programs.length, n: document.getElementsByTagName('*').length }; });
  if (s.now !== was) { was = s.now; const heap = await p.evaluate(() => { window.gc?.(); return performance.memory.usedJSHeapSize / 1048576; }); console.log(`${String(((Date.now() - t0) / 1000).toFixed(0)).padStart(6)}  ${s.now.padEnd(24)} ${String(s.g).padStart(7)} ${String(s.t).padStart(8)} ${String(s.p).padStart(8)} ${String(s.n).padStart(8)} ${heap.toFixed(1).padStart(8)}`); }
  await p.waitForTimeout(60);
}
const err = await p.evaluate(() => window.wis.show.errors); if (err.length) { bad++; console.log(err.join('\n')); }
await b.close(); srv.kill(); free(); console.log(bad ? 'PROBLEMS' : 'clean'); process.exit(bad ? 1 : 0);
