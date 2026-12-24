// Everything that goes wrong in a living room, with real pages: phones that lock during a pause, a laptop that restarts, a host who goes home,
// a cousin who scans the code while the TV is away, a thumb that rests on the paper, a show that is ended early.
//   node tools/trouble.mjs [--out=/some/dir]      (about four minutes; the TV draws nothing, so it is light)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot } from './slot.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/trouble', port = await freePort(); mkdirSync(out, { recursive: true });
let bad = 0, good = 0; const ok = (name, v, more = '') => { if (v) good++; else bad++; console.log(`${v ? '  ok  ' : ' FAIL '} ${name}${v ? '' : ' ' + (typeof more === 'string' ? more : JSON.stringify(more))}`); };
const free = await slot({ light: true });
const srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' }), base = `http://localhost:${port}`; await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const watch = (p, who) => { p.on('pageerror', e => { bad++; console.log(`[${who} CRASH] ${String(e.stack || e).slice(0, 500)}`); }); };
const until = async (fn, ms = 9000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) return null; await new Promise(r => setTimeout(r, 120)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  const tvc = await browser.newContext({ viewport: { width: 960, height: 540 } }), tv = await tvc.newPage(); watch(tv, 'tv');
  const openTv = async () => { await tv.goto(`${base}/tv?draft&blind`); await tv.waitForSelector('.gate .go'); await tv.waitForFunction(() => window.wis?.show?.joinInfo?.code); };
  await openTv(); await tv.click('.gate .go'); const code = await tv.evaluate(() => window.wis.show.joinInfo.code);
  const people = () => tv.evaluate(() => window.wis.show.players.map(p => ({ name: p.name, on: p.on, slot: p.slot, strokes: p.d?.s.length ?? -1, look: p.look?.s.length ?? -1, extra: p.extra ?? '', bot: !!p.bot })));
  const one = async n => (await people()).find(p => p.name === n);
  const ph = {}, cx = {}, KIND = ['iPhone 13', 'Pixel 7', 'iPhone SE', 'Galaxy S9+', 'iPad Mini', 'Pixel 5', 'iPhone 12'];
  const phone = async (n, i) => { cx[n] = await browser.newContext({ ...devices[KIND[i]], deviceScaleFactor: 1 }); ph[n] = await cx[n].newPage(); watch(ph[n], n); await ph[n].goto(`${base}/${code}`); return ph[n]; };
  const line = async (p, y = .4) => { const b = await p.locator('.sheet').boundingBox(); await p.mouse.move(b.x + b.width * .3, b.y + b.height * y); await p.mouse.down(); for (let k = 0; k <= 10; k++) await p.mouse.move(b.x + b.width * (.3 + k * .04), b.y + b.height * (y + Math.sin(k) * .05)); await p.mouse.up(); };
  const name = async n => { await ph[n].waitForSelector('input'); await ph[n].fill('input', n); await ph[n].keyboard.press('Enter'); await ph[n].locator('.drawme').click(); await ph[n].waitForSelector('.sheet canvas'); await sleep(300); };
  const has = (n, t) => ph[n].evaluate(x => document.body.innerText.includes(x), t);

  // ---- drawing yourself
  for (const [i, n] of ['Ann', 'Ben', 'Cat', 'Dan'].entries()) { await phone(n, i); await name(n); await line(ph[n]); await line(ph[n], .6); }
  ok('the address on a phone carries nobody', !ph.Ann.url().includes('#'), ph.Ann.url());
  await ph.Cat.getByText('ask me something else').click(); await sleep(200); await ph.Cat.locator('.btn.go').click();
  ok('another question keeps the drawing', await until(async () => (await one('Cat'))?.strokes === 2), await one('Cat'));
  await sleep(4200); await ph.Dan.reload(); ok('a portrait survives a page that was thrown away', await until(() => ph.Dan.locator('.sheet canvas').first().isVisible())); await sleep(400); await ph.Dan.locator('.btn.go').click();
  ok('and it can be finished', await until(async () => (await one('Dan'))?.strokes === 2), await one('Dan'));
  await ph.Ben.locator('.btn.go').click(); await ph.Ben.getByText('Fiddle with it').click(); await sleep(3600); ok('Fiddle with it gives the paper back for good', await ph.Ben.locator('.sheet').isVisible()); await line(ph.Ben, .75); await ph.Ben.locator('.btn.go').click();
  ok('with one more line', await until(async () => (await one('Ben'))?.strokes === 3), await one('Ben'));
  await ph.Ann.locator('.btn.go').click(); await until(async () => (await one('Ann'))?.strokes === 2);
  await sleep(3400);

  // ---- phones that come back
  // a phone that locks itself closes its connection, and so does a page that is left
  const drop = async (n, f) => { await ph[n].goto('about:blank'); await until(async () => (await one(n))?.on === false); if (f) await f(); await ph[n].goBack().catch(() => ph[n].goto(`${base}/${code}`)); if (!ph[n].url().includes(code)) await ph[n].goto(`${base}/${code}`); await until(async () => (await one(n))?.on === true); await sleep(500); };
  await tv.evaluate(() => { const s = window.wis.show, [a, b, ...r] = s.players; s.points({ order: [[a], r, [b]], worst: { p: b, why: 'Test' } }, false); s.points({ order: [[a], r, [b]], worst: { p: b, why: 'Test' } }, false); });
  const before = await people(); for (let i = 0; i < 2; i++) { await drop('Ann'); await drop('Ben'); } const after = await people();
  ok('plasters and crowns are never glued into a drawing', before.every((p, i) => p.strokes === after[i].strokes && p.look === after[i].look), { before, after });
  await tv.evaluate(() => { const p = window.wis.show.players[2]; p.d = { s: [...p.d.s, { c: 3, w: 40, p: [100, 100, 300, 100] }, { c: 4, w: 40, p: [100, 200, 300, 200] }], e: p.d.e }; });
  await drop('Cat'); ok('a makeover survives a phone that reconnects', (await one('Cat')).strokes === 4, await one('Cat'));

  // ---- a pause, and what happens during it
  await tv.evaluate(() => window.wis.show.pause(true)); ok('all phones say Paused', await until(async () => (await Promise.all(Object.keys(ph).map(n => has(n, 'Paused')))).every(Boolean)));
  await tvc.setOffline(false); await openTv(); ok('a laptop that restarts during a pause sets every phone free', await until(async () => (await Promise.all(Object.keys(ph).map(n => ph[n].locator('.paused').count()))).every(c => c === 0)));
  ok('and remembers everybody', (await people()).length === 4, await people()); await tv.click('.gate .go'); await sleep(600);
  await tv.evaluate(() => { const { show, clock } = window.wis; show.game.pads({ k: 'draw', ask: 'Quick, a hat!', end: clock.ms + 25000 }, show.players); }); await sleep(1600);
  ok('after a restart the phones know the new time', (await Promise.all(Object.keys(ph).map(n => ph[n].locator('.sheet').isVisible()))).every(Boolean)); await ph.Ann.screenshot({ path: join(out, 'after-restart.png') });

  // ---- somebody new while the TV is away
  await tv.goto('about:blank'); await phone('Eve', 4); await sleep(1200); ok('a cousin waits politely', await has('Eve', 'Finding the room'));
  await openTv(); ok('and is let in when the TV returns', await until(() => ph.Eve.locator('input').isVisible())); await tv.click('.gate .go');
  await tv.goto('about:blank'); await ph.Eve.fill('input', 'Eve'); await ph.Eve.keyboard.press('Enter'); await sleep(900); await openTv(); ok('a name typed while the TV was away arrives', await until(async () => !!(await one('Eve')))); await tv.click('.gate .go');
  await ph.Eve.locator('.drawme').click(); await ph.Eve.waitForSelector('.sheet canvas'); await sleep(400); await line(ph.Eve); await ph.Eve.locator('.btn.go').click(); await until(async () => (await one('Eve'))?.strokes === 1); await sleep(3300);

  // ---- a locked button that opens while the phone is away
  await tv.evaluate(() => { const g = window.wis.show.game; g.pads({ k: 'btn', mode: 'tap', label: 'RUN!', lock: true }, window.wis.show.players); }); await sleep(500);
  ok('the button is locked', await ph.Ben.locator('.press.lock').count() === 1);
  await ph.Ben.evaluate(() => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u) { super(u); window.last = this; } }; });
  await tv.evaluate(() => { const s = window.wis.show, p = s.players.find(q => q.name === 'Ben'), up = { lock: false }; for (const q of s.players) if (q !== p) s.game.up(q, up); Object.assign(p.pad, up); s.greet(p); }); await sleep(500);
  ok('a phone that missed the start hears about it', await ph.Ben.locator('.press.lock').count() === 0);

  // ---- a thumb that is busy when the question changes
  const pads = (pad, n) => tv.evaluate(([pad, n]) => { const s = window.wis.show, p = s.players.find(q => q.name === n); window.got = []; s.game.onInput = (q, i) => { if (q === p) window.got.push(i); }; s.game.pads(pad, [p]); }, [pad, n]), got = () => tv.evaluate(() => window.got.length);
  const middle = async n => { const b = await ph[n].locator('.pad').boundingBox(); return [b.x + b.width / 2, b.y + b.height * .55]; }, red = { k: 'btn', mode: 'once', label: 'THAT DID NOT COUNT!', calm: true };
  await pads({ k: 'throw', ask: 'Your opinion, please', things: ['rose', 'tomato'] }, 'Ben'); await sleep(400); const [bx, by] = await middle('Ben'); await ph.Ben.mouse.click(bx * .5, by); await until(async () => await got() > 0); ok('a tomato flies', await got() > 0);
  await pads(red, 'Ben'); for (let i = 0; i < 4; i++) { await ph.Ben.mouse.click(bx, by); await sleep(60); } ok('a flying tomato does not become an objection', await got() === 0, await got()); await sleep(1000); await ph.Ben.mouse.click(bx, by); ok('but a real one counts', await until(async () => await got() === 1, 1500), await got());
  await pads({ k: 'throw', ask: 'Your opinion, please', things: ['rose', 'tomato'] }, 'Ben'); await sleep(400); await ph.Ben.mouse.move(bx, by); await ph.Ben.mouse.down(); await pads({ k: 'pick', ask: 'Which one?', cols: 1, opts: [{ t: 'One' }, { t: 'Two' }, { t: 'Three' }] }, 'Ben'); await sleep(400); await ph.Ben.mouse.up(); await sleep(300); ok('a finger that only comes up on a new button has not pressed it', await got() === 0, await got());
  await ph.Ben.mouse.click(bx, by); ok('and the next tap does', await until(async () => await got() === 1, 1500), await got()); await tv.evaluate(() => { window.wis.show.game.onInput = null; });

  // ---- the final score is a secret until the winner stands on the podium
  await until(async () => (await ph.Ann.locator('.top .pts').innerText()).length > 0); const secret = await ph.Ann.locator('.top .pts').innerText();
  await tv.evaluate(() => { const s = window.wis.show, p = s.players.find(q => q.name === 'Ann'), r = s.players.filter(q => q !== p); s.points({ order: [[p], r] }, true); s.told = false; }); await drop('Ann'); await sleep(400);
  ok('a phone that comes back before the podium gives nothing away', await ph.Ann.locator('.top .pts').innerText() === secret, [secret, await ph.Ann.locator('.top .pts').innerText()]);
  await tv.evaluate(() => window.wis.show.tell()); ok('and hears it when the TV has said it', await until(async () => await ph.Ann.locator('.top .pts').innerText() !== secret));

  // ---- the job of the host
  const menu = async n => { await ph[n].locator('.top .menu').click(); await sleep(250); };
  await menu('Ann'); await ph.Ann.screenshot({ path: join(out, 'host-menu.png') }); await ph.Ann.getByText('Change the host').click(); await sleep(250); await ph.Ann.screenshot({ path: join(out, 'host-heirs.png') }); await ph.Ann.locator('.host .btn', { hasText: 'Cat' }).click();
  ok('the job of the host can be passed on', await until(async () => await ph.Cat.locator('.top .menu').isVisible() && await ph.Ann.locator('.top .menu').count() === 0));
  await tv.evaluate(() => { window.wis.show.patience.pause = 6; window.wis.show.pause(true); }); await sleep(500); await ph.Cat.close(); const t0 = Date.now();
  ok('somebody else can carry on when the host goes home during a pause', await until(async () => { for (const n of ['Ann', 'Ben', 'Dan', 'Eve']) if (await ph[n].locator('.paused .btn').count()) { await ph[n].locator('.paused .btn').click(); return true; } return false; }, 34000)); console.log(`        after ${((Date.now() - t0) / 1000).toFixed(0)} seconds`);
  ok('and the show goes on', await until(() => tv.evaluate(() => !window.wis.clock.paused)));

  // ---- back on another phone
  await tv.evaluate(() => { const s = window.wis.show, p = s.players.find(q => q.name === 'Cat'); p.offAt = -100; for (const q of s.players) if (q.name === 'Eve') { q.on = false; q.offAt = -100; } s.fillStage(); }); await sleep(200);
  ok('the house keeps a seat warm', (await one('Cat')).extra === 'walk', await one('Cat')); delete ph.Cat; await phone('Cat2', 5); ok('and asks who is back', await until(() => has('Cat2', 'Are you one of these')));
  await ph.Cat2.locator('.seat', { hasText: 'Cat' }).click(); ok('a sleepwalker wakes up on another phone', await until(async () => { const c = await one('Cat'); return c && c.on && !c.bot; }), await one('Cat')); ok('the phone knows it', await until(() => ph.Cat2.locator('.top .who', { hasText: 'Cat' }).isVisible()));
  await tv.evaluate(() => { for (const q of window.wis.show.players) if (q.name === 'Eve') q.on = true; });

  // ---- one event, somebody walks in, and the host has an opinion
  await tv.evaluate(() => { window.wis.clock.speed = 3; window.wis.show.command('one:blow'); }); await until(() => tv.evaluate(() => window.wis.show.now === 'blow'), 20000); await sleep(1500);
  await phone('Fay', 6); await name('Fay'); await line(ph.Fay); await ph.Fay.locator('.btn.go').click(); await phone('Gus', 0); await name('Gus'); await line(ph.Gus);
  await until(() => tv.evaluate(() => window.wis.show.now === 'blow verdict'), 60000); await tv.evaluate(() => window.wis.show.command('ban')); ok('an event can be banned while the prizes are out', await tv.evaluate(() => window.wis.show.banned.includes('blow') && window.wis.show.now === 'blow verdict'));
  ok('and the TV says so', await until(() => tv.locator('.toast').first().isVisible(), 2500)); ok('everybody has roses and tomatoes', await until(() => ph.Ben.locator('.throw').isVisible(), 4000)); ok('and somebody who is still drawing keeps the paper', await ph.Gus.locator('.sheet').isVisible());
  await until(() => tv.evaluate(() => window.wis.show.phase === 'end'), 40000);
  ok('nothing breaks when somebody arrives during an event', (await tv.evaluate(() => window.wis.show.errors)).length === 0, await tv.evaluate(() => window.wis.show.errors));
  await tv.evaluate(() => window.wis.show.command('pause')); ok('a pause between two shows only takes a corner of the phone', await until(async () => await ph.Fay.locator('.corner').isVisible() && await ph.Fay.locator('.flash.paused').count() === 0)); await ph.Fay.screenshot({ path: join(out, 'pause-between.png') });
  const boss = await tv.evaluate(() => window.wis.show.host?.name), bp = boss === 'Cat' ? 'Cat2' : boss; await ph[bp].screenshot({ path: join(out, 'pause-host.png') }); await ph[bp].locator('.corner .btn').click(); ok('and the host carries on from there', await until(() => tv.evaluate(() => !window.wis.clock.paused)) && await until(async () => await ph.Fay.locator('.corner').count() === 0));
  await tv.evaluate(() => { window.wis.show.command('lobby'); }); await until(() => tv.evaluate(() => window.wis.show.phase === 'lobby'), 15000); await sleep(400);
  await tv.evaluate(() => { window.wis.clock.speed = 1; window.wis.show.command('start'); }); await until(() => tv.evaluate(() => window.wis.show.phase === 'show'), 15000); await sleep(3000);
  // the laptop, and only the laptop, loses the internet
  await tvc.route('**/icon.svg*', x => x.abort());
  await tv.evaluate(() => { window.__WS = window.WebSocket; window.WebSocket = class { constructor() { throw new Error('no internet'); } }; window.wis.show.net.link.ws.close(); }); await sleep(2200); ok('a short wobble does not stop the show', await tv.evaluate(() => !window.wis.clock.paused));
  ok('without a line the show waits', await until(() => tv.evaluate(() => window.wis.clock.paused && document.body.innerText.includes('The show waits, and carries on by itself')), 6000)); ok('and the phones know who to blame', await has('Ben', 'nodded off')); await tv.screenshot({ path: join(out, 'no-line.png') });
  const stood = await tv.evaluate(() => window.wis.clock.now); await sleep(1000); ok('its clock stands still', await tv.evaluate(t => Math.abs(window.wis.clock.now - t) < 0.01, stood));
  await tv.evaluate(() => { window.WebSocket = window.__WS; dispatchEvent(new Event('online')); }); ok('and it carries on by itself when the line is back', await until(() => tv.evaluate(() => !window.wis.clock.paused && !document.querySelector('.pause')), 9000));
  ok('on the phones as well', await until(async () => (await Promise.all(['Ben', 'Fay'].map(n => ph[n].locator('.paused, .lost').count()))).every(c => c === 0)));
  await tv.evaluate(() => window.wis.show.command('skip')); await sleep(250); ok('a skip is announced', await tv.locator('.toast').count() > 0);
  await sleep(1500); await tv.evaluate(() => window.wis.show.command('end')); ok('ending the show ends the evening', await until(() => tv.evaluate(() => window.wis.show.phase === 'end' && document.body.innerText.includes('Back to the start in')), 15000)); await sleep(1200); await tv.screenshot({ path: join(out, 'ended.png') });
  await tv.evaluate(() => { window.wis.clock.speed = 6; }); ok('and leads back to the green, not into another show', await until(() => tv.evaluate(() => window.wis.show.phase === 'lobby'), 15000), await tv.evaluate(() => window.wis.show.phase + ' ' + window.wis.show.now));
  ok('without a single error', (await tv.evaluate(() => window.wis.show.errors)).length === 0, await tv.evaluate(() => window.wis.show.errors));

  // ---- an evening on which the server never answers, while the page itself loads
  const lone = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(); await lone.addInitScript(() => { window.__WS = window.WebSocket; window.WebSocket = class { constructor() { throw new Error('no server'); } }; });
  await lone.goto(`${base}/tv?blind=1`); await lone.click('.gate .go'); ok('a TV that never gets a line says what is wrong', await until(() => lone.evaluate(() => document.body.innerText.includes('server does not answer')), 12000)); await lone.screenshot({ path: join(out, 'no-server.png') });
  await lone.evaluate(() => { window.WebSocket = window.__WS; dispatchEvent(new Event('online')); }); ok('and opens the doors as soon as it has one', await until(() => lone.evaluate(() => !document.querySelector('.pause') && !window.wis.clock.paused && /^[A-Z]{4}$/.test(document.querySelector('.lobby .code').textContent)), 12000)); await lone.close();
} catch (e) { bad++; console.log('TOOL ERROR ' + String(e.stack || e).slice(0, 900)); } finally { await browser.close(); srv.kill(); free(); }
console.log(bad ? `${bad} of ${bad + good} FAILED` : `all ${good} fine`); process.exit(bad ? 1 : 0);
