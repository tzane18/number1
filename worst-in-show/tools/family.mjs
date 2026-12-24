// Real phones, real touches: opens the TV and a few phone sized browsers, types names, draws creatures, starts the show and plays with thumbs.
//   node tools/family.mjs --phones=3 --only=sumo --for=95 --draft --out=/some/dir [--bots=2] [--every=2]     (the show takes about 25 seconds to get to the event)
// Writes diary.txt as well: everything the TV said and showed, second by second, and how long each person had nothing to press.
// A whole evening for the critics:  --phones=4 --for=700 --every=3
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot } from './slot.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/family', N = +(a.phones || 3), port = +(a.port || await freePort()), secs = +(a.for || 60), every = +(a.every || 2.5);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = [], say = s => { log.push(s); console.log(s); }; let bad = 0;
const free = await slot();
const srv = a.url ? null : spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore', env: { ...process.env, WIS_LAG: String(a.lag || 0) } });
const base = a.url || `http://localhost:${port}`; await new Promise(ok => setTimeout(ok, 500));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const watch = (page, who) => { page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t) || /\/audio\//.test(m.location().url)) return; if (m.type() === 'error') { bad++; say(`[${who} error] ${t.slice(0, 500)}`); } }); page.on('pageerror', e => { bad++; say(`[${who} CRASH] ${String(e.stack || e).slice(0, 700)}`); }); };
const NAMES = ['Grandma', 'Dad', 'Mia', 'Uncle Rob', 'Theo', 'Mum', 'Zoe', 'Grandpa'];
try {
  const tv = await browser.newPage({ viewport: { width: 960, height: 540 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?${new URLSearchParams({ bots: String(a.bots ?? 0), ...(a.draft ? { draft: '1' } : {}), ...(a.only ? { only: String(a.only) } : {}), ...(a.events ? { events: String(a.events) } : {}), ...(a.seed ? { seed: String(a.seed) } : {}), ...Object.fromEntries(['edition', 'venue', 'traps', 'played', 'level', 'length', 'help'].filter(k => a[k] !== undefined).map(k => [k, String(a[k])])) })}`);
  await tv.waitForSelector('.gate .go'); await tv.waitForTimeout(500); await tv.screenshot({ path: join(out, 'tv-gate.png') }); await tv.click('.gate .go');
  await tv.waitForFunction(() => window.wis?.show?.joinInfo?.code); const code = await tv.evaluate(() => window.wis.show.joinInfo.code); await tv.waitForTimeout(1500); await tv.screenshot({ path: join(out, 'tv-empty.png') });
  const kinds = ['iPhone 13', 'Pixel 7', 'iPhone SE', 'Galaxy S9+', 'iPad Mini'], ph = [];
  for (let i = 0; i < N; i++) { const cx = await browser.newContext({ ...devices[kinds[i % kinds.length]], deviceScaleFactor: 1 }); const p = await cx.newPage(); watch(p, NAMES[i]); await p.goto(`${base}/${code}`); ph.push(p); }
  const shots = async name => { for (let i = 0; i < N; i++) await ph[i].screenshot({ path: join(out, `${name}-p${i}.png`) }); };
  await ph[0].waitForSelector('input', { timeout: 8000 }); await shots('1-name');
  for (let i = 0; i < N; i++) { await ph[i].fill('input', NAMES[i]); await ph[i].keyboard.press('Enter'); }
  await ph[0].locator('.duo').waitFor(); await ph[0].waitForTimeout(500); await shots('1-choice'); for (const p of ph) await p.locator('.drawme').click();
  await ph[0].waitForSelector('.sheet canvas', { timeout: 8000 }); await ph[0].waitForTimeout(700); await shots('2-draw-empty');
  for (let i = 0; i < N; i++) { const b = await ph[i].locator('.sheet').boundingBox(), m = ph[i].mouse, X = x => b.x + b.width * x, Y = y => b.y + b.height * y; await m.move(X(.3), Y(.3)); await m.down(); for (let k = 0; k <= 24; k++) { const t = k / 24 * 6.4 - 2.4; await m.move(X(.5 + Math.cos(t) * (.22 + .04 * i)), Y(.52 + Math.sin(t) * .27)); } await m.up(); await ph[i].locator('.ink').nth(1 + i).click(); await m.move(X(.42), Y(.62)); await m.down(); for (let k = 0; k <= 8; k++) await m.move(X(.42 + k * .02), Y(.62 + Math.sin(k / 8 * 3.1) * .06)); await m.up(); }
  await shots('3-drawn'); for (const p of ph) await p.locator('.btn.go').click(); await ph[0].waitForTimeout(1200); await shots('4-ready'); await tv.screenshot({ path: join(out, 'tv-lobby.png') });
  await tv.evaluate(() => {
    const { hud, show, clock } = window.wis, D = window.diary = [], put = (k, t) => D.push([+clock.now.toFixed(1), k, String(t)]), idle = window.idle = {};
    const wrap = (k, f) => { const was = hud[k]; hud[k] = function (...x) { try { f(...x); } catch { /* only a diary */ } return was.apply(this, x); }; };
    wrap('caption', (w, t) => put(w === 'R' ? 'Reginald' : 'Dot', t)); wrap('prompt', (t, sub) => t && put('card', t + (sub ? ' / ' + sub : ''))); wrap('big', (t, o) => put('BIG', t + (o?.sub ? ' / ' + o.sub : ''))); wrap('toast', t => put('note', t));
    wrap('title', (n, how, no, o) => put('TITLE', [n, how, no, o?.twist, o?.record].filter(Boolean).join(' / '))); wrap('replay', n => n && put('replay', n)); wrap('board', (all, o) => put('board', (o?.title ?? 'Standings') + ': ' + [...all].sort((x, y) => y.score - x.score).map(p => `${p.name} ${p.score}`).join(', ')));
    let was = ''; setInterval(() => {
      if (show.now !== was) put('>>>', was = show.now); if (clock.paused) return;
      for (const p of show.players) if (!p.bot) { const m = idle[p.name] ??= { from: clock.now, long: [] }, busy = p.pad && p.pad.k !== 'wait'; if (busy) { if (clock.now - m.from > 6) m.long.push(`${m.from.toFixed(0)}s for ${(clock.now - m.from).toFixed(0)}s (until ${show.now})`); m.from = clock.now; } }
    }, 200);
  });
  // the first phone is the host
  await ph[0].locator('.top .menu').click(); await ph[0].waitForTimeout(400); await ph[0].screenshot({ path: join(out, '5-host.png') }); await ph[0].locator('.host .btn', { hasText: 'Close' }).click(); await ph[0].waitForTimeout(400); await ph[0].screenshot({ path: join(out, '6-doors.png') }); await ph[0].locator('.doors .btn', { hasText: /^Start/ }).click();
  const t0 = Date.now(); let n = 0, last = '', over = false;
  // everybody's thumbs are busy at the same time, doing something sensible on whatever is showing
  for (let i = 0; i < N; i++) void (async () => { while (!over) { await thumb(ph[i], i).catch(() => {}); await new Promise(ok => setTimeout(ok, 120)); } })();
  for (;;) {
    const s = await tv.evaluate(() => ({ now: window.wis.show.now, errors: window.wis.show.errors.slice(), hist: window.wis.show.history.slice() })); if (s.now !== last) { say(`${((Date.now() - t0) / 1000).toFixed(0)}s > ${s.now}`); last = s.now; }
    n++; const nm = String(n).padStart(3, '0'); await tv.screenshot({ path: join(out, nm + '-tv.png') }); await shots(nm);
    const tiles = [nm + '-tv.png', ...ph.map((_, i) => `${nm}-p${i}.png`)].map(f => join(out, f)); execFileSync('convert', [...tiles, '-resize', 'x420', '-background', '#222', '-splice', '6x0', '+append', join(out, nm + '.png')]);
    if (s.errors.length) { bad += s.errors.length; say('SHOW ERRORS ' + s.errors.join('\n')); }
    if ((Date.now() - t0) / 1000 > secs || s.now === 'done') { say('results ' + JSON.stringify(s.hist)); over = true; break; }
    await tv.waitForTimeout(Math.max(30, n * every * 1000 - (Date.now() - t0)));
  }
  const diary = await tv.evaluate(() => ({ d: window.diary, idle: window.idle, p: window.wis.show.players.map(p => ({ name: p.name, house: !!p.bot, score: p.score, prizes: p.prizes })) }));
  writeFileSync(join(out, 'diary.txt'), [...diary.d.map(([t, k, x]) => `${String(t).padStart(6)}  ${k.padEnd(9)} ${x}`), '', 'NOTHING TO PRESS (stretches longer than six seconds)', ...Object.entries(diary.idle).map(([n, m]) => `${n}: ${m.long.join('; ') || 'never'}`), '', 'AT THE END', ...diary.p.map(p => JSON.stringify(p))].join('\n'));
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 700)); } finally { await browser.close(); srv?.kill(); }
async function thumb(p, i) {
  const k = await p.evaluate(() => { const e = document.querySelector('.pad'); return e ? e.className : ''; }); const v = p.viewportSize(), m = p.mouse, pause = ms => p.waitForTimeout(ms);
  if (/sling/.test(k)) { await m.move(v.width / 2, v.height * .55); await m.down(); for (let q = 1; q <= 6; q++) await m.move(v.width / 2 + q * (i % 2 ? 12 : -12), v.height * .55 + q * 16); await m.up(); }
  else if (/pick/.test(k)) { const o = p.locator('.opt:not([disabled])'), c = await o.count(); if (c) await o.nth((i + Math.floor(Math.random() * c)) % c).click({ timeout: 800 }); await pause(900); }
  else if (/puff/.test(k)) { await m.move(v.width / 2, v.height * .55); await m.down(); await pause(1100 + 250 * i); await m.up(); await pause(900); }
  else if (/press/.test(k)) { await m.move(v.width / 2, v.height * .55); await m.down(); await pause([120, 700, 1900, 3400][Math.floor(Math.random() * 4)]); await m.up(); await pause(150); }
  else if (/draw/.test(k) && await p.locator('.dress').isVisible()) { const t = p.locator('.tile'), n = await t.count(); for (let i = 0, m = 1 + Math.floor(Math.random() * 3); i < m && n; i++) { await t.nth(Math.floor(Math.random() * n)).click({ timeout: 900 }).catch(() => {}); await pause(260); } await pause(1500); }
  else if (/draw/.test(k)) { const b = await p.locator('.sheet').boundingBox(); if (b) { await m.move(b.x + b.width * .3, b.y + b.height * .2); await m.down(); for (let q = 0; q < 12; q++) await m.move(b.x + b.width * (.3 + q * .035), b.y + b.height * (.2 + Math.abs(Math.sin(q)) * .1)); await m.up(); } await pause(1500); }
  else if (/hop|wait/.test(k)) { await p.locator('.hop').click({ timeout: 500 }); await pause(500); }
  else if (/keep/.test(k)) await pause(2000);
  // a pad of its own: a swipe right across, then a tap on something that looks like a button
  else if (k) { await m.move(v.width * .5, v.height * .22); await m.down(); for (let q = 1; q <= 8; q++) await m.move(v.width * (.5 + (i - 1) * .02 * q), v.height * (.22 + q * .07)); await m.up(); await pause(300); const o = p.locator('.pad button:not([disabled]), .pad .card'), c = await o.count(); if (c) await o.nth(Math.floor(Math.random() * c)).click({ timeout: 500 }); else await p.mouse.click(v.width / 2, v.height * .55); await pause(250); }
}
writeFileSync(join(out, 'log.txt'), log.join('\n')); console.log(bad ? `PROBLEMS: ${bad}` : 'clean', out); process.exit(bad ? 1 : 0);
