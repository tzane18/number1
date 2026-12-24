// Two phones that know nothing of each other have to work out the very same show. This plays every game twice, in different
// windows, at different speeds, one of them with the sound on, and if you like in different browsers, and compares the fingerprints step by step.
//   node tools/twins.mjs [--only=blow,tug:cliff] [--b=webkit|firefox|chromium] [--edition=] [--bots=6] [--secs=60] [--every=30]
// Needs a build with all the games (WIS_OUT=<dir> node tools/build.mjs --dev).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot, up } from './slot.mjs';
const pw = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), port = await freePort(), secs = +(a.secs || 60), every = +(a.every || 30);
const all = readdirSync(join(root, 'src/stage/rounds')).filter(f => f.endsWith('.ts') && !f.startsWith('_')).map(f => f.slice(0, -3)), list = a.only ? a.only.split(',') : all;
const free = await slot(), srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' }), sleep = ms => new Promise(r => setTimeout(r, ms)); await up(port);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], A = await pw.chromium.launch({ args }), B = !a.b || a.b === 'chromium' ? A : await pw[a.b].launch();
let bad = 0;
for (const game of list) {
  const [id, ed = a.edition || ''] = game.split(':');
  const url = v => `http://localhost:${port}/tv?steady=77&auto&blind&bots=${a.bots || 6}&events=1&only=${id}${ed ? '&edition=' + ed : ''}&trail=${every}${a.more || ''}${v}`;
  const run = async (b, size, v) => {
    const cx = await b.newContext({ viewport: size }), p = await cx.newPage(), errs = []; p.setDefaultTimeout(90000); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto(url(v)); await p.waitForFunction(() => window.wis?.show?.part); const noise = v.includes('=8') && await p.evaluate(() => { void window.wis.sound.unlock(); return new Promise(ok => setTimeout(() => ok(window.wis.sound.ctx?.state), 300)); }); const end = Date.now() + 100000;
    while (Date.now() < end) { const d = await p.evaluate(n => ({ n: window.wis.clock.n, done: window.wis.show.now === 'done' }), 0); if (d.done || d.n > secs * 60) break; await sleep(400); }
    const r = await p.evaluate(() => ({ trail: window.wis.beat.trail, parts: window.wis.beat.parts, n: window.wis.clock.n, now: window.wis.show.now, order: window.wis.show.history.at(-1), errors: window.wis.show.errors })); await cx.close(); return { ...r, errs, noise };
  };
  try {
    const [x, y] = await Promise.all([run(A, { width: 900, height: 600 }, '&speed=8'), run(B, { width: 390, height: 293 }, '&speed=5')]);
    const n = Math.min(x.trail.length, y.trail.length); let k = 0; while (k < n && x.trail[k] === y.trail[k]) k++;
    const same = k === n && n > 10; if (!same) bad++; const what = Object.keys(x.parts[k] ?? {}).filter(q => x.parts[k][q] !== y.parts[k]?.[q]);
    console.log(`${same ? 'same  ' : 'OTHER '} ${game.padEnd(16)} ${n} prints of ${every} steps${same ? '' : `, first difference at step ${(k + 1) * every} (${((k + 1) * every / 60).toFixed(1)} s) in ${what.join(', ')}`}  ${x.n}/${y.n} steps  sound ${x.noise}  ${x.now}/${y.now}  ${JSON.stringify(x.order?.order) === JSON.stringify(y.order?.order) ? '' : 'another result'} ${[...x.errors, ...y.errors, ...x.errs, ...y.errs].slice(0, 3).join(' | ')}`);
  } catch (e) { bad++; console.log('TOOL ERROR', game, String(e).slice(0, 300)); }
}
await A.close(); if (B !== A) await B.close(); srv.kill(); void free; console.log(bad ? `PROBLEMS: ${bad}` : 'all the same'); process.exit(bad ? 1 : 0);
