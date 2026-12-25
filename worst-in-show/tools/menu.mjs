// The games menu and the settings, pressed the way people press them: on the host's phone, at the laptop, and on one phone alone.
//   node tools/menu.mjs --out=DIR [--part=menu|show|solo] [--phones=3] [--url=https://…]
// The three parts do not need each other, so they can run at the same time.
// Needs a build with all the games (WIS_OUT=<dir> node tools/build.mjs --dev). Writes pictures and a list of checks.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot, up } from './slot.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/menu', N = +(a.phones || 3), port = +(a.port || await freePort());
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = [], say = s => { log.push(s); console.log(s); }; let bad = 0;
const ok = (what, good, extra) => { if (!good) bad++; say(`${good ? 'fine ' : 'WRONG'} ${what}${good || extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); };
const free = await slot();
const srv = a.url ? null : spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' });
const base = a.url || `http://localhost:${port}`, sleep = ms => new Promise(r => setTimeout(r, ms)); if (srv) await up(port);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const watch = (page, who) => { page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t) || /\/audio\//.test(m.location().url)) return; if (m.type() === 'error') { bad++; say(`[${who} error] ${t.slice(0, 500)}`); } }); page.on('pageerror', e => { bad++; say(`[${who} CRASH] ${String(e.stack || e).slice(0, 700)}`); }); };
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch { /* not yet */ } await sleep(80); } return false; };
async function draw(f, m, box) { const X = x => box.x + box.width * x, Y = y => box.y + box.height * y; await m.move(X(.3), Y(.3)); await m.down(); for (let k = 0; k <= 20; k++) { const t = k / 20 * 6.4 - 2.4; await m.move(X(.5 + Math.cos(t) * .24), Y(.52 + Math.sin(t) * .27)); } await m.up(); }
/** a game that nobody touches does not count, and the show waits for people: so somebody presses the big button now and then. The events go to it directly, because a machine with much to do misses its turn otherwise */
const thumb = f => setInterval(() => { f.evaluate(() => { const e = document.querySelector('.pad.press, .cakepad'); if (!e) return; const at = (t, y) => e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: innerWidth / 2, clientY: innerHeight * y })); at('pointerdown', 0.15); at('pointermove', 0.9); at('pointerup', 0.9); }).catch(() => {}); }, 400);
/** every check for a phone in charge. `f` is the page or frame with the buttons, `pg` the page to photograph, `tv` where the show runs */
async function menu(f, pg, tv, name, solo) {
  const shot = n => pg.screenshot({ path: join(out, `${name}-${n}.png`) }), S = fn => tv.evaluate(fn);
  await f.locator('.doors .btn', { hasText: 'Pick a game' }).click(); await f.locator('.page .game').first().waitFor({ timeout: 5000 }); await sleep(500); await shot('games');
  const N = await S(() => window.wis.show.games.length), F = await S(() => window.wis.show.games.filter(r => r.final).length), plain = N - F;
  ok(`all ${N} games are there`, await f.locator('.page .game').count() === N, await f.locator('.page .game').count());
  ok('none has been played', (await f.locator('.count').innerText()).includes(`0 of ${N}`));
  ok('the finals have a part of their own', await f.locator('.page .part', { hasText: 'Grand finals' }).count() === 1);
  await f.locator('.game[data-id=derby] .rowhead').click(); await sleep(450); await shot('open'); ok('a tap opens one', await f.locator('.game.on .more .btn.go').isVisible());
  ok('with all its editions', await f.locator('.game.on .more .btn.pale').count() === 3, await f.locator('.game.on .more').innerText());
  await f.locator('.game.on .flip').click(); ok('a game can stay out of the shows', await until(() => S(() => window.wis.show.banned?.includes('derby')))); await f.locator('.game.on .flip').click(); ok('and come back', await until(() => S(() => !window.wis.show.banned.includes('derby'))));
  await f.locator('.page .head .btn').click(); await sleep(250); ok('the page closes', await f.locator('.page').count() === 0);
  // ---- settings
  await f.locator('.top .menu').click(); await sleep(300); await shot('gear'); await f.locator('.host .btn', { hasText: 'Settings' }).click(); await f.locator('.panel').waitFor({ timeout: 5000 }); await sleep(350); await shot('settings');
  const knob = (n, o) => f.locator('.page .kn', { hasText: n }).locator('.seg button', { hasText: o }).first();
  await knob('Games in a show', `All ${plain}`).click(); ok(`all ${plain} games`, await until(async () => await S(() => window.wis.show.rules.n) === plain)); ok('and how long that takes', /about \d+ minutes/.test(await f.locator('.page .kn', { hasText: 'Games in a show' }).innerText()));
  await knob('Length of each game', 'Quick').click(); await knob('Difficulty', 'Hard').click(); ok('length and difficulty', await until(() => S(() => window.wis.show.rules.len === -1 && window.wis.show.rules.lvl === 1)));
  await f.locator('.page .flip', { hasText: 'Objections' }).click(); ok('a switch', await until(() => S(() => window.wis.show.rules.moan === 0)));
  await f.locator('.page .chips button').first().click(); ok('a helping hand', await until(() => S(() => window.wis.show.players.some(p => p.help))));
  await f.locator('.sheetbody').evaluate(e => { e.scrollTop = 560; }); await sleep(250); await shot('settings2'); await f.locator('.sheetbody').evaluate(e => { e.scrollTop = 5000; }); await sleep(250); await shot('settings3');
  await f.locator('.page .flip', { hasText: 'Calm picture' }).click(); ok('a calm picture', await until(() => S(() => window.wis.world.calm)));
  await f.locator('.page .usual').click(); ok('everything back to normal', await until(() => S(() => window.wis.show.rules.lvl === 0 && window.wis.show.rules.moan === 1 && !window.wis.world.calm)));
  await knob('Length of each game', 'Quick').click(); await f.locator('.page .head .btn').click(); await sleep(250);
  // ---- one certain game in a certain edition
  await f.locator('.doors .btn', { hasText: 'Pick a game' }).click(); await f.locator('.game[data-id=derby] .rowhead').click(); await f.locator('.game.on .btn.pale', { hasText: 'Foggy' }).click();
  ok('it starts at once', await until(() => S(() => window.wis.show.phase === 'show' && window.wis.show.now === 'derby'), 9000), await S(() => window.wis.show.now)); ok('in the edition they asked for', await until(() => S(() => window.wis.show.game.edition === 'fog'))); ok('and as quick as they asked for', await S(() => window.wis.show.game.length === -1));
  await S(() => { window.wis.clock.speed = 5; }); await sleep(1500); await shot('derby');
  // ---- during a game: what comes next
  if (solo) { await f.locator('.top .menu').click(); await f.locator('.paused .btn', { hasText: 'Choose the next' }).click(); } else { await f.locator('.top .menu').click(); await sleep(250); await shot('gear-show'); await f.locator('.host .btn', { hasText: 'Choose the next' }).click(); }
  await f.locator('.game[data-id=ten] .rowhead').click(); await sleep(350); await shot('next'); await f.locator('.game.on .btn.go').click(); ok('the next game waits', await until(() => S(() => window.wis.show.wish?.r.id === 'ten')));
  if (solo) await f.locator('.paused .btn.go').click();
  ok('and starts by itself', await until(() => S(() => window.wis.show.now === 'ten'), 60000), await S(() => window.wis.show.now));
  const busy = thumb(f);
  ok('then the board asks what is next', await until(() => S(() => window.wis.show.now === 'what next'), 90000)); clearInterval(busy); await S(() => { window.wis.clock.speed = 1; }); await sleep(2500); await shot('what-next');
  ok('two games have been played', await S(() => Object.keys(window.wis.show.won).length === 2), await S(() => window.wis.show.won)); ok('no countdown', await until(() => f.locator('.doors .btn', { hasText: 'Same again!' }).isVisible()));
  await f.locator('.doors .btn', { hasText: 'Pick a game' }).click(); await f.locator('.page .game').first().waitFor(); await sleep(400); await shot('games2'); ok(`two of ${N}`, (await f.locator('.count').innerText()).includes(`2 of ${N}`)); await f.locator('.page .head .btn').click();
  await f.locator('.doors .btn', { hasText: 'Same again!' }).click(); ok('the same again', await until(() => S(() => window.wis.show.now === 'ten' && window.wis.show.phase === 'show'), 9000)); await sleep(800);
  await S(() => { window.wis.clock.speed = 6; }); ok('and the board again', await until(() => S(() => window.wis.show.now === 'what next'), 90000)); await S(() => { window.wis.clock.speed = 1; });
  await f.locator('.doors .btn', { hasText: 'Pick a game' }).click(); await f.locator('.btn.any').click(); await sleep(1100); await shot('surprise'); ok('a surprise', await until(() => S(() => window.wis.show.phase === 'show' && !['ten', 'derby', 'what next'].includes(window.wis.show.now)), 12000), await S(() => window.wis.show.now));
  await S(() => { window.wis.show.command('skip'); }); ok('skipping leads back to the board', await until(() => S(() => window.wis.show.now === 'what next'), 20000)); await f.locator('.doors .btn', { hasText: 'Back to the start' }).click(); ok('and the green', await until(() => S(() => window.wis.show.phase === 'lobby'), 9000));
}
try {
  if (a.part !== 'solo') {
    const one = a.part !== 'show', two = a.part !== 'menu';
    const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(tv, 'tv'); await tv.goto(`${base}/tv?draft=1`); await tv.waitForSelector('.gate .go'); await sleep(400); await tv.click('.gate .go'); await tv.waitForFunction(() => window.wis?.show?.joinInfo?.code);
    const code = await tv.evaluate(() => window.wis.show.joinInfo.code), ph = [], names = ['Grandma', 'Theo', 'Mia', 'Dad'];
    for (let i = 0; i < N; i++) { const p = await (await browser.newContext({ ...devices[['iPhone 13', 'Pixel 7', 'iPhone SE', 'Galaxy S9+'][i % 4]], deviceScaleFactor: 1 })).newPage(); watch(p, names[i]); await p.goto(`${base}/${code}`); await p.waitForSelector('input'); await p.fill('input', names[i]); await p.keyboard.press('Enter'); await p.locator('.drawme').click(); await p.waitForSelector('.sheet canvas'); await sleep(500); await draw(p, p.mouse, await p.locator('.sheet').boundingBox()); await p.locator('.btn.go').click(); ph.push(p); }
    await sleep(3600); const host = ph[0]; await tv.screenshot({ path: join(out, 'tv-green.png') }); await host.screenshot({ path: join(out, 'tv-host-green.png') });
    ok('the host can start without a gear', await host.locator('.doors .btn.go', { hasText: `Start with ${N} players!` }).isVisible(), await host.locator('.doors').innerText());
    // ---- the laptop
    if (one) {
    await tv.locator('.foot .gear').click(); await sleep(400); await tv.screenshot({ path: join(out, 'tv-settings.png') }); await tv.locator('.setup .seg button', { hasText: 'A crowd' }).click(); ok('the laptop has settings too', await tv.evaluate(() => window.wis.show.rules.house === 2)); await tv.locator('.setup .seg button', { hasText: 'Just enough' }).click(); await tv.locator('.setup .go').click();
    await tv.locator('.foot .btn, .foot .go', { hasText: 'Pick a game' }).click(); await sleep(700); ok('the board opens from the laptop', await tv.locator('.wall .stub').count() === await tv.evaluate(() => window.wis.show.games.length));
    if (ph[1]) { await ph[1].locator('.opt', { hasText: 'Slingshot' }).click(); await ph[2]?.locator('.opt', { hasText: 'Slingshot' }).click(); await sleep(700); await ph[1].screenshot({ path: join(out, 'tv-wish.png') }); ok('everybody can point at one', await tv.locator('.fans span').count() >= 1); }
    await tv.screenshot({ path: join(out, 'tv-board.png') }); await tv.locator('.keys .go', { hasText: 'Close' }).click(); await sleep(300); ok('and closes', await tv.locator('.album').count() === 0);
    const every = setInterval(() => {}, 1e6); await menu(host, host, tv, 'host', false); clearInterval(every);
    ok('without a single error', (await tv.evaluate(() => window.wis.show.errors)).length === 0, await tv.evaluate(() => window.wis.show.errors));
    }
    if (two) {
    const busy = ph.map(thumb);
    // ---- a show in which the host chooses, and which gets longer on the way
    await tv.evaluate(q => { const s = window.wis.show; window.wis.clock.speed = q; s.command('set:n:3'); s.command('set:half:0'); s.command('set:pick:1'); s.command('start'); }, +(a.speed ?? 8)); await until(() => tv.evaluate(() => window.wis.show.phase === 'show' && window.wis.show.prog.length === 3), 9000);
    const plan = await tv.evaluate(() => window.wis.show.prog.map(r => r.id)); await tv.evaluate(() => window.wis.show.command('set:n:6')); ok('a show gets longer while it is on', await tv.evaluate(() => window.wis.show.prog.length === 6), await tv.evaluate(() => window.wis.show.prog.map(r => r.id))); say('first ' + plan + ', then ' + await tv.evaluate(() => window.wis.show.prog.map(r => r.id)));
    await tv.evaluate(() => window.wis.show.command('next:cake')); ok('a wish comes next', await until(() => tv.evaluate(() => window.wis.show.now === 'cake'), 120000), await tv.evaluate(() => window.wis.show.now)); ok('and takes a place that was planned', await tv.evaluate(() => window.wis.show.prog.length === 6), await tv.evaluate(() => window.wis.show.prog.map(r => r.id)));
    await tv.evaluate(() => window.wis.show.command('next:climb')); ok('straight to the final', await until(() => tv.evaluate(() => window.wis.show.now === 'climb'), 120000), await tv.evaluate(() => window.wis.show.now + ' ' + window.wis.show.prog.map(r => r.id))); ok('and the ceremony', await until(() => tv.evaluate(() => window.wis.show.phase === 'end'), 200000), await tv.evaluate(() => [window.wis.show.now, window.wis.clock.paused, window.wis.show.players.filter(p => !p.bot).map(p => [p.name, p.on, p.asleep, p.missed, p.quiet])]));
    await tv.evaluate(() => { window.wis.clock.speed = 1; }); await sleep(1500); await tv.screenshot({ path: join(out, 'tv-end.png') }); await host.screenshot({ path: join(out, 'host-end.png') }); await tv.evaluate(() => window.wis.show.command('menu')); await sleep(700); await tv.screenshot({ path: join(out, 'tv-end-board.png') }); await tv.evaluate(() => window.wis.show.command('one:blow:plain')); ok('a single game after a show', await until(() => tv.evaluate(() => window.wis.show.now === 'blow'), 9000));
    ok('still without an error', (await tv.evaluate(() => window.wis.show.errors)).length === 0, await tv.evaluate(() => window.wis.show.errors));
    // ---- what is remembered
    busy.forEach(clearInterval);
    await tv.evaluate(() => window.wis.show.command('skip')); await until(() => tv.evaluate(() => window.wis.show.now === 'what next'), 9000); await tv.evaluate(() => window.wis.show.command('set:lvl:-1')); await until(() => tv.evaluate(() => Object.values(localStorage).some(v => v.includes('"lvl":-1'))), 5000); await tv.reload(); await tv.waitForSelector('.gate .go'); await sleep(900); await tv.click('.gate .go'); await sleep(1200);
    ok('a restarted laptop remembers it all', await tv.evaluate(() => { const s = window.wis.show; return s.rules.lvl === -1 && s.rules.n === 6 && Object.keys(s.won).length >= 2; }), await tv.evaluate(() => [window.wis.show.rules, window.wis.show.won]));
    }
  }
  if (!a.part || a.part === 'solo') {
    const cx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 }), pg = await cx.newPage(); watch(pg, 'solo'); await pg.goto(`${base}/solo?draft=1`); await pg.locator('#go:not([disabled])').waitFor({ timeout: 40000 }); await pg.locator('#go').click();
    const f = pg.frames().find(q => q.url().includes('/?solo')), tv = pg.frames().find(q => q.url().includes('/tv?solo')); await f.waitForSelector('input', { timeout: 8000 }); await sleep(700); await f.fill('input', 'Theo'); await f.press('input', 'Enter'); await f.locator('.drawme').click(); await f.waitForSelector('.sheet canvas'); await sleep(600);
    await draw(f, pg.mouse, await f.locator('.sheet').boundingBox()); await f.locator('.acts .btn.go').click(); await f.waitForSelector('.doors .btn.go', { timeout: 9000 }); await sleep(2600); await pg.screenshot({ path: join(out, 'solo-green.png') });
    await f.locator('.top .face').click(); await sleep(350); await pg.screenshot({ path: join(out, 'solo-me.png') }); await f.locator('.host .flip', { hasText: 'easier' }).click(); ok('I may ask for a helping hand myself', await until(() => tv.evaluate(() => window.wis.show.players.find(p => !p.bot).help === true))); await f.locator('.host .flip', { hasText: 'easier' }).click(); await f.locator('.host .btn', { hasText: 'Close' }).click(); await sleep(200);
    await menu(f, pg, tv, 'solo', true); ok('without a single error', (await tv.evaluate(() => window.wis.show.errors)).length === 0, await tv.evaluate(() => window.wis.show.errors));
  }
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 900)); for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: join(out, `trouble-${i}.png`) }).catch(() => {}); } finally { await browser.close(); srv?.kill(); }
void free; writeFileSync(join(out, 'log.txt'), log.join('\n')); console.log(bad ? `PROBLEMS: ${bad}` : 'all fine', out); process.exit(bad ? 1 : 0);
