// Plays one part of the evening that is not an event, with robots, and takes pictures of it.
//   node tools/act.mjs --run=choice|trial|duel|opening|previously|record|traps|makeover|ceremony|encore|vote|standings|verdict|team|plain|house|again [--bots=10] [--for=20] [--every=0.8] [--out=DIR] [--yes] [--seed=1] [--stars=0 (ready made characters, beginning with this one)] [--draft] [--speed=0.4 to catch more pictures on a busy computer]
// It honours WIS_OUT like the other tools, and waits in the same queue for a browser.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot } from './slot.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/act', secs = +(a.for || 20), every = +(a.every || 0.8), port = await freePort();
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const free = await slot();
const srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' }); await new Promise(ok => setTimeout(ok, 500));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: +(a.w || 960), height: +(a.h || 540) }, deviceScaleFactor: +(a.dpr || 1) });
  page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t) || /\/audio\//.test(m.location().url)) return; if (m.type() === 'error') { bad++; console.log('[error]', t.slice(0, 600)); } }); page.on('pageerror', e => { bad++; console.log('[crash]', String(e.stack || e).slice(0, 900)); });
  await page.goto(`http://localhost:${port}/tv?bots=${a.bots ?? 10}&seed=${a.seed ?? 1}&speed=${a.speed ?? 1}${a.draft ? '&draft=1' : ''}${a.stars === undefined ? '' : '&stars=' + +a.stars}`); await page.waitForSelector('.gate .go'); await page.waitForTimeout(300); await page.click('.gate .go'); await page.waitForTimeout(1600);
  await page.evaluate(({ run, yes }) => {
    const { show, clock, hud, acts, ROUNDS } = window.wis, g = show.game, P = show.players; g.players = P; window.actDone = false;
    P.forEach((p, i) => { p.score = 900 * ((i * 7) % P.length) + 300; p.gain = 100 * ((i * 5) % 9); if (i % 3 === 0) p.prizes.push({ title: 'Best in Show', why: 'Flew eleven metres. Backwards' }); if (i % 4 === 1) { p.prizes.push({ title: 'Worst in Show', why: 'Arrived first, at the wrong place' }); p.wear.plasters = 1 + i % 3; } });
    show.lobbyEl?.remove(); show.footEl?.remove(); hud.root.classList.remove('green'); show.phase = 'show'; show.onNew = show.onDrawn = show.onBoop = null; show.prog = ROUNDS.slice(0, 4); show.at = 0;
    const by = [...P].sort((x, y) => y.score - x.score), f = { order: by.map(p => [p]), best: 'Stayed on the cheese longest', worst: { p: by[by.length - 1], why: 'Sank without a sound. Twice' } };
    const jobs = {
      choice: async () => { await hud.close(); await acts.choose(g, by[by.length - 1], ROUNDS.slice(0, 3)); }, trial: async () => { await hud.close(); if (yes !== undefined) g.botPlay = (p, dt, send) => { if (p.pad?.k === 'pick' && p.choice < 0 && Math.random() < 0.01) send({ i: yes ? 1 : 0, t: g.ms }); return true; }; await acts.trial(g, by[by.length - 1], `${by[0].name} won Slingshot Sumo`); },
      duel: async () => { await hud.close(); await acts.duel(g, by[by.length - 1], by[0]); }, opening: () => show.opening(), previously: () => { show.shows = 1; show.champ = by[0].slot; show.recap = show.remember(by[0], show.flop()); return show.opening(); },
      record: async () => { await hud.close(); const R = ROUNDS[0]; show.records[R.id] = { name: 'Ruth', n: 9.1, say: '9.1 metres' }; for (const p of P) p.marks[R.id] = 3; const m = { ...f, marks: { of: new Map(P.map((p, i) => [p, 12.4 - i])), say: n => n.toFixed(1) + ' metres' } }; await show.verdict(m, [], null, show.measure(R, m)); },
      traps: async () => { await hud.close(); show.at = 3; await show.standings(new Map(P.map(p => [p, p.score - p.gain * 6]))); },
      makeover: () => show.makeover(), ceremony: () => show.ceremony(), standings: async () => { await hud.close(); await show.standings(new Map(P.map(p => [p, p.score - p.gain * 6]))); }, verdict: async () => { await hud.close(); await show.verdict(f, by.slice(-2)); }, team: async () => { await hud.close(); await show.verdict({ ...f, order: [by.slice(0, Math.ceil(P.length / 2)), by.slice(Math.ceil(P.length / 2))], team: 'The Turnips', best: 'Pulled as one, more or less' }, []); }, plain: async () => { await hud.close(); await show.verdict(f, []); }, house: async () => { await hud.close(); await show.verdict({ ...f, order: f.order.slice(1) }, [], by[0]); }, again: async () => { await hud.close(); await show.verdict({ ...f, best: 'Won it on appeal' }, [], null, {}, true); }, encore: async () => { await show.ceremony(); await show.encore(); }, vote: async () => { show.tonight = ['blow', 'cake', 'tug', 'whose']; await show.encore(); },
    };
    if (!jobs[run]) console.error('no such act: ' + run);
    clock.wait(0.1).then(jobs[run]).then(() => { window.actDone = true; }, e => { console.error('act failed ' + (e?.stack ?? e)); window.actDone = true; });
  }, { run: a.run || 'choice', yes: a.yes === undefined ? undefined : a.yes === true || a.yes === '1' });
  const t0 = Date.now(); let n = 0; for (;;) { n++; await page.screenshot({ path: join(out, String(n).padStart(3, '0') + '.png') }); const t = (Date.now() - t0) / 1000, done = await page.evaluate(() => window.actDone); if (t > secs || (done && !a.stay)) { console.log('ended after', t.toFixed(1), 's', done ? '(finished)' : '(cut off)'); break; } await page.waitForTimeout(Math.max(20, n * every * 1000 - (Date.now() - t0))); }
  for (let i = 0, k = 1; i < n; i += 16, k++) execFileSync('montage', [...Array.from({ length: Math.min(16, n - i) }, (_, j) => join(out, String(i + j + 1).padStart(3, '0') + '.png')), '-tile', '4x', '-geometry', '480x+3+3', '-background', '#222', join(out, `sheet-${k}.png`)]);
} finally { await browser.close(); srv.kill(); free(); }
console.log(bad ? `PROBLEMS: ${bad}` : 'clean', out); process.exit(bad ? 1 : 0);
