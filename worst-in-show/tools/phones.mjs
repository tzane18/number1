// No television: several phones, each with the show on it and its buttons underneath. One of them runs it, and the others have to show exactly the same.
//   node tools/phones.mjs --phones=3 [--only=blow,tug] [--events=3] [--for=90] [--out=DIR] [--draft] [--blind] [--every=6]
//        [--late=20] one more phone comes in after so many seconds     [--reload=30] the second phone is reloaded     [--cut=40] the third one loses its line for five seconds
//        [--boss=50] the phone that runs the show is reloaded          [--away=50] it looks at something else for four seconds
//        [--heir=50] it loses its line and does not come back, so the second phone carries on     [--heir=50:asleep] the same, but it has only been put away     [--heir=50:both] everybody wants to carry on at the same moment
//        [--home=140] and later it is there again, as a guest
//        [--first=one:blow] what the host asks for instead of a whole show     [--do=20:set:lvl:1,45:next:tug] and what they ask for later, after so many seconds
//        [--stars] everybody picks a ready made character instead of drawing
//        [--pasts] every phone remembers other grand finals from earlier evenings: they still have to agree on the same one
//        [--lag=60] ms on every way through the relay                  [--engine=webkit|firefox]   [--speed=2]   [--url=https://…]
// Every phone takes a fingerprint of its show twice a second (src/stage/beat.ts), and at the end they are compared step by step.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot, up } from './slot.mjs';
const pw = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/phones', N = +(a.phones || 3), port = +(a.port || await freePort()), secs = +(a.for || 60), every = +(a.every || 8);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = [], say = s => { log.push(s); console.log(s); }, wait = ms => new Promise(ok => setTimeout(ok, ms)); let bad = 0;
await slot();
const srv = a.url ? null : spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore', env: { ...process.env, WIS_LAG: String(a.lag || 0) } });
const base = a.url || `http://localhost:${port}`; if (srv) await up(port);
const browser = await pw[a.engine || 'chromium'].launch(!a.engine || a.engine === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] } : {});
const NAMES = ['Mum', 'Theo', 'Grandma', 'Uncle Rob', 'Mia', 'Dad', 'Zoe', 'Grandpa'], KINDS = ['iPhone 13', 'Pixel 7', 'iPhone SE', 'Galaxy S9+', 'iPad Mini'], ph = [];
const rounds = join(root, 'src/stage/rounds'), FINALS = readdirSync(rounds).filter(f => !f.startsWith('_') && /\bfinal: true/.test(readFileSync(join(rounds, f), 'utf8'))).map(f => f.slice(0, -3));
const more = ['only', 'edition', 'events', 'seed', 'speed', 'level', 'length', 'help', 'draft', 'blind', 'rules'].filter(k => a[k] !== undefined).map(k => `${k}=${a[k] === true ? 1 : a[k]}`).concat('trail=30').join('&');

async function open(i, code) {
  const p = { i, name: NAMES[i], far: i % 2 === 0, prints: new Map(), busy: false, rest: false };
  p.cx = await browser.newContext({ ...pw.devices[KINDS[i % KINDS.length]], ...(a.engine === 'firefox' ? { isMobile: undefined } : {}), deviceScaleFactor: 1 }); p.page = await p.cx.newPage();
  if (a.pasts) await p.cx.addInitScript(l => { try { localStorage.getItem('wis.finals') || localStorage.setItem('wis.finals', l); } catch { /* a page that has no memory */ } }, FINALS.filter((_, k) => k % (N + 1) !== i % (N + 1)).join(','));
  p.page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader|navigator\.vibrate/i.test(t) || /\/audio\//.test(m.location().url) || (/WebSocket|ERR_INTERNET/.test(t) && p.cut)) return; if (m.type() === 'error') { bad++; say(`[${p.name} error] ${t.slice(0, 500)}`); } });
  p.page.on('pageerror', e => { bad++; say(`[${p.name} CRASH] ${String(e.stack || e).slice(0, 900)}`); });
  p.pad = () => p.page.frames().find(f => f.url().includes('/?phones')); p.tv = () => p.page.frames().find(f => f.url().includes('/tv?phones'));
  await p.page.goto(`${base}/phones?${code ? code + '&' : ''}${more}`); ph.push(p); return p;
}
/** the cover, a name and a portrait */
async function enter(p, i) {
  await p.page.locator('#go:not([disabled])').waitFor({ timeout: 40000 }); await p.page.screenshot({ path: join(out, `0-cover-${i}.png`) }); await p.page.locator(i && p.far ? '#far' : '#go').click();
  if (!i) { await p.page.locator('#invite button.pale').waitFor({ timeout: 5000 }); await wait(300); await p.page.screenshot({ path: join(out, '0-invite.png') }); await p.page.locator('#invite button.pale').click(); }
  await wait(700); await p.pad().waitForSelector('input', { timeout: 12000 }); await p.pad().fill('input', p.name); await p.pad().press('input', 'Enter'); if (a.stars) return pick(p, i); await p.pad().locator('.drawme').click(); await p.pad().waitForSelector('.sheet canvas', { timeout: 8000 }); await wait(400); await draw(p); await p.pad().locator('.acts .btn.go').click();
}
/** somebody ready made: the first two phones want the same one, and whoever is slower takes another */
async function pick(p, i) {
  const f = p.pad(), l = f.locator('.star:not(.gone)'); await f.locator('.pickme').click(); await l.first().waitFor(); await wait(400); await p.page.screenshot({ path: join(out, `0-gallery-${i}.png`) });
  for (let k = i < 2 ? 0 : i * 3; k < 40; k += 5) { await l.nth(k).scrollIntoViewIfNeeded(); await l.nth(k).click(); await wait(200); await f.getByText('That’s me!').click(); await wait(1200); if (!await f.locator('.stars').count()) return; say(`${p.name} hears: ${(await f.locator('.pickbar').innerText()).split('\n')[0]}`); }
}
const swipe = async (p, pts) => { const m = p.page.mouse; await m.move(...pts[0]); await m.down(); for (const q of pts.slice(1)) await m.move(...q); await m.up(); };
async function draw(p) {
  const b = await p.pad().locator('.sheet').boundingBox(), P = (x, y) => [b.x + b.width * x, b.y + b.height * y];
  await swipe(p, Array.from({ length: 25 }, (_, k) => { const t = (k / 24) * 6.4 - 2.4; return P(0.5 + Math.cos(t) * (0.2 + 0.03 * p.i), 0.52 + Math.sin(t) * 0.28); }));
  await p.pad().locator('.ink').nth(1 + p.i).click(); await swipe(p, Array.from({ length: 9 }, (_, k) => P(0.42 + k * 0.02, 0.64 + Math.sin((k / 8) * 3.1) * 0.06)));
}
/** something sensible on whatever is showing */
async function thumb(p) {
  const f = p.pad(); if (!f) return wait(300); const k = await f.evaluate(() => (document.querySelector('.veil') ? 'veil' : document.querySelector('.pad')?.className ?? '')), m = p.page.mouse;
  const box = await p.page.locator('#bottom').boundingBox(), P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  if (/veil/.test(k)) await wait(300);
  else if (/sling/.test(k)) { const g = Math.random() * 6.3, [x, y] = P(0.5, 0.55); await swipe(p, Array.from({ length: 7 }, (_, q) => [x + Math.cos(g) * q * 14, y + Math.sin(g) * q * 14])); await wait(400); }
  else if (/pick/.test(k)) { const o = f.locator('.opt:not([disabled])'), c = await o.count(); if (c) await o.nth(Math.floor(Math.random() * c)).click({ timeout: 1500 }); await wait(900); }
  else if (/puff/.test(k)) { await m.move(...P(0.5, 0.55)); await m.down(); await wait(1000 + 250 * p.i); await m.up(); await wait(900); }
  else if (/press/.test(k)) { await m.move(...P(0.5, 0.55)); await m.down(); await wait([120, 700, 1900, 3400][Math.floor(Math.random() * 4)]); await m.up(); await wait(150); }
  else if (/draw/.test(k)) { if (await f.locator('.dress').isVisible()) { const t = f.locator('.tile'), n = await t.count(); for (let i = 0, m = 1 + Math.floor(Math.random() * 3); i < m && n; i++) { await t.nth(Math.floor(Math.random() * n)).click({ timeout: 900 }).catch(() => {}); await wait(260); } } else await draw(p); await wait(1500); const g = f.locator('.acts .btn.go'); if (await g.isVisible()) await g.click({ timeout: 500 }); await wait(500); }
  else if (/hop|wait/.test(k)) { await f.locator('.hop').click({ timeout: 500 }); await wait(500); }
  else if (/keep/.test(k)) await wait(1500);
  else if (k) { await swipe(p, [P(0.5, 0.2), ...Array.from({ length: 8 }, (_, q) => P(0.5 + (p.i - 1) * 0.02 * q, 0.2 + q * 0.09))]); await wait(300); const o = f.locator('.pad button:not([disabled]), .pad .card'), c = await o.count(); if (c) await o.nth(Math.floor(Math.random() * c)).click({ timeout: 500 }); else await m.click(...P(0.5, 0.55)); await wait(250); }
}
/** what this phone has printed since the last time */
async function gather(p) {
  const l = await p.tv()?.evaluate(() => { const b = window.wis?.beat; if (!b?.trail) return []; const out = b.steps.map((n, i) => [n, b.trail[i], b.parts[i]]); b.steps.length = b.trail.length = b.parts.length = 0; return out; }).catch(() => []);
  for (const [n, v, parts] of l ?? []) if (parts.scene && parts.scene !== 'lobby' && parts.scene !== 'end') p.prints.set(n, [v, parts]);
}
/** step by step: did everybody show the same? */
async function compare() {
  const boss = ph[0]; for (const p of ph) await gather(p);
  for (const p of ph.slice(1)) {
    const both = [...p.prints.keys()].filter(n => boss.prints.has(n)).sort((x, y) => x - y), wrong = both.filter(n => p.prints.get(n)[0] !== boss.prints.get(n)[0]), odd = wrong[0], s = await state(p);
    const diff = odd === undefined ? '' : Object.keys(p.prints.get(odd)[1]).filter(q => p.prints.get(odd)[1][q] !== boss.prints.get(odd)[1][q]).join(', ');
    if (wrong.length || !both.length) bad++; say(`${wrong.length ? 'DIFFERENT' : both.length ? 'the same' : 'NOTHING TO COMPARE'}  ${p.name}: ${both.length} of ${boss.prints.size} prints, put right ${s?.odd} times${wrong.length ? `, first at step ${odd} (${p.prints.get(odd)[1].on}) in ${diff}; wrong ${wrong.length} of them` : ''}`);
  }
}
/** a phone that is put away, or taken out again: a hidden page draws nothing */
const hide = (p, on) => Promise.all([p.tv(), p.pad()].map(f => f.evaluate(on => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
  if (on) { window.rafs = window.requestAnimationFrame; window.requestAnimationFrame = fn => { window.late = fn; return 0; }; } else if (window.rafs) { window.requestAnimationFrame = window.rafs; if (window.late) window.requestAnimationFrame(window.late); }
  document.dispatchEvent(new Event('visibilitychange'));
}, on)));
const state = p => p.tv()?.evaluate(() => { const { show, clock, follow, lead } = window.wis ?? {}; return show ? { now: show.now, scene: show.scene, phase: show.phase, n: clock.n, fps: window.fps, behind: follow?.behind, spare: follow?.spare, odd: follow?.odd, final: show.finale?.id, errors: show.errors.splice(0), hist: show.history.slice(), kb: lead ? Math.round(lead.text.length / 1000) : undefined } : null; }).catch(() => null);
try {
  const boss = await open(0); await boss.page.locator('#go:not([disabled])').waitFor({ timeout: 60000 }); const code = new URL(boss.page.url()).search.slice(1, 5); say('room ' + code);
  const others = await Promise.all(Array.from({ length: N - 1 }, (_, i) => open(i + 1, code))); ph.sort((x, y) => x.i - y.i);
  await enter(boss, 0); for (const p of others) await enter(p, p.i); await wait(3500); for (const p of ph) await p.page.screenshot({ path: join(out, `1-green-${p.i}.png`) });
  const order = what => ph[0].tv().evaluate(what => { const { beat, show } = window.wis; beat.hear(['msg', show.host.slot, { t: 'host', do: what }]); }, what), orders = String(a.do || '').split(',').filter(Boolean).map(q => { const i = q.indexOf(':'); return { at: +q.slice(0, i), what: q.slice(i + 1) }; });
  if (a.first) await order(a.first); else await boss.pad().locator('.doors .btn', { hasText: /^Start/ }).click(); say(a.first ? 'first ' + a.first : 'started');
  const t0 = Date.now(), passed = () => (Date.now() - t0) / 1000; let last = '', over = false, k = 0; const done = new Set(), when = (key, fn) => { if (a[key] && !done.has(key) && passed() > parseFloat(a[key])) { done.add(key); return fn(); } };
  for (const p of ph) p.play = (async () => { while (!over) { if (!p.rest) { p.busy = true; await thumb(p).catch(() => {}); p.busy = false; } await wait(120); } })();
  for (;;) {
    for (const p of ph) await gather(p); const all = await Promise.all(ph.map(state)), s = all[0];
    if (s && s.now !== last) { say(`${passed().toFixed(0)}s > ${s.now} (${s.kb} kB)   ${all.slice(1).map((q, i) => (q ? `${ph[i + 1].name} ${q.behind} behind (${q.spare}), odd ${q.odd}` : 'away')).join(' | ')}`); last = s.now; }
    all.forEach((q, i) => { if (q?.errors.length) { bad += q.errors.length; say(`[${ph[i].name} SHOW] ` + q.errors.join('\n')); } });
    if (!a.blind) { k++; const nm = String(k).padStart(3, '0'), tiles = await Promise.all(ph.map(async p => { const f = join(out, `${nm}-${p.i}.png`); await p.page.screenshot({ path: f }).catch(() => {}); return f; })); try { execFileSync('convert', [...tiles, '-resize', 'x760', '-background', '#222', '-splice', '6x0', '+append', join(out, nm + '.png')]); } catch { /* a page was on its way */ } }
    while (orders.length && passed() > orders[0].at) { const { what } = orders.shift(); say(`${passed().toFixed(0)}s: the host asks for ${what}`); await order(what); }
    await when('late', async () => { say(`${passed().toFixed(0)}s: one more comes in`); const p = await open(ph.length, code); await enter(p, p.i); p.play = (async () => { while (!over) { await thumb(p).catch(() => {}); await wait(120); } })(); });
    await when('reload', async () => { const p = ph[1]; say(`${passed().toFixed(0)}s: ${p.name} reloads`); await gather(p); await p.page.reload(); await p.page.locator('#go:not([disabled])').click(); });
    await when('cut', async () => { const p = ph[2] ?? ph[1]; say(`${passed().toFixed(0)}s: ${p.name} loses the line`); p.cut = true; await p.cx.setOffline(true); await p.tv().evaluate(() => 0); await p.pad().evaluate(() => 0); void wait(5000).then(async () => { await p.cx.setOffline(false); await wait(4000); p.cut = false; }); });
    await when('boss', async () => { say(`${passed().toFixed(0)}s: the show itself reloads`); boss.rest = true; await compare(); await boss.page.reload(); await boss.page.locator('#go:not([disabled])').waitFor({ timeout: 60000 }); await boss.page.screenshot({ path: join(out, '2-boss-back.png') }); await boss.page.locator('#go').click(); await boss.pad().locator('.doors .btn.go').waitFor({ timeout: 15000 }); await wait(4000); for (const p of ph) { await gather(p); p.prints.clear(); } /* the steps count from the beginning again */ for (const p of ph) await p.page.screenshot({ path: join(out, `2-back-${p.i}.png`) }); await boss.pad().locator('.doors .btn.go').click(); boss.rest = false; });
    await when('heir', async () => {
      say(`${passed().toFixed(0)}s: ${boss.name} disappears`); boss.rest = true; await compare(); let next = ph[1]; next.rest = true;
      if (/asleep/.test(a.heir)) await hide(boss, true); else { boss.cut = true; await boss.cx.setOffline(true); }
      const b = next.tv().locator('.pause .go'); await wait(9000); await next.page.screenshot({ path: join(out, '4-waiting.png') }); const t = Date.now(); await b.waitFor({ timeout: 110000 }); say(`   after ${Math.round((Date.now() - t) / 1000 + 9)} s: ${await next.tv().locator('.pause.gone').innerText()}`.replace(/\s+/g, ' ')); ph.shift(); for (const p of ph) await p.page.screenshot({ path: join(out, `4-gone-${p.i}.png`) });
      if (/both/.test(a.heir)) {
        // everybody presses it at the same moment, and in the end there is one phone that runs the show
        for (const p of ph) p.rest = true; await Promise.all(ph.map(p => p.tv().locator('.pause .go').click())); await wait(14000); const roles = await Promise.all(ph.map(p => p.page.evaluate(() => window.wisNear.many)));
        say('   everybody pressed: ' + ph.map((p, i) => `${p.name} ${roles[i]}`).join(', ')); if (roles.filter(r => r === 'lead').length !== 1) { bad++; say('   THAT IS NOT ONE'); } next = ph[roles.indexOf('lead')]; ph.sort((x, y) => (y === next) - (x === next));
      } else await b.click();
      await wait(1500); await next.page.locator('#go:not([disabled])').waitFor({ timeout: 60000 }); await next.page.screenshot({ path: join(out, '5-heir.png') }); say(`   ${next.name}: ${(await next.page.locator('#cover').innerText()).replace(/\s+/g, ' ')}`); await next.page.locator('#go').click(); if (/both/.test(a.heir)) for (const p of ph.slice(1)) { await p.page.screenshot({ path: join(out, `5-guest-${p.i}.png`) }); await p.page.locator('#go').click(); p.rest = false; }
      await next.pad().locator('.doors .btn.go').waitFor({ timeout: 15000 }); await wait(4000);
      for (const p of ph) { await gather(p); p.prints.clear(); } for (const p of ph) await p.page.screenshot({ path: join(out, `5-back-${p.i}.png`) }); const [x, y] = await Promise.all([state(next), state(boss)]); say(`   ${next.name} is in the ${x?.scene}; ${boss.name}: ${y?.scene ?? 'has started again'}`); await next.pad().locator('.doors .btn.go').click(); next.rest = false;
    });
    await when('home', async () => {
      say(`${passed().toFixed(0)}s: ${boss.name} is there again`); if (/asleep/.test(a.heir)) await hide(boss, false).catch(() => {}); else await boss.cx.setOffline(false);
      await boss.page.locator('#far:not([hidden])').waitFor({ timeout: 40000 }); await wait(1500); await boss.page.screenshot({ path: join(out, '6-home.png') }); say(`   ${(await boss.page.locator('#cover').innerText()).replace(/\s+/g, ' ')}`); await boss.page.locator('#go').click(); boss.cut = false; boss.prints.clear(); ph.push(boss); await wait(6000); for (const p of ph) await p.page.screenshot({ path: join(out, `6-all-${p.i}.png`) }); boss.rest = false;
    });
    await when('away', async () => {
      say(`${passed().toFixed(0)}s: ${boss.name} looks at something else`); await hide(boss, true); await wait(2500); for (const p of ph) await p.page.screenshot({ path: join(out, `3-away-${p.i}.png`) }); const still = await Promise.all(ph.map(state)); await wait(1500); await hide(boss, false); await wait(3500); const go = await Promise.all(ph.map(state));
      say(`   everybody waits: ${still.map(q => q.n).join(', ')}; and goes on: ${go.map(q => q.n).join(', ')}`); if (go.some((q, i) => q.n <= still[i].n)) { bad++; say('   SOMEBODY IS STUCK'); }
    });
    if (passed() > secs || (a.only && !orders.length && s?.scene === 'end') || (s?.now === 'done' && !orders.length)) { say('results ' + JSON.stringify(s?.hist)); say('the grand final: ' + all.map((q, i) => `${ph[i].name} ${q?.final}`).join(', ')); if (new Set(all.map(q => q?.final)).size > 1) { bad++; say('THEY DO NOT AGREE ON THE FINAL'); } break; }
    await wait(Math.max(100, k * every * 1000 - passed() * 1000));
  }
  over = true; await wait(300); await compare();
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 900)); for (const p of ph) await p.page.screenshot({ path: join(out, `9-trouble-${p.i}.png`) }).catch(() => {}); } finally { await browser.close().catch(() => {}); srv?.kill(); }
writeFileSync(join(out, 'log.txt'), log.join('\n')); console.log(bad ? `PROBLEMS: ${bad}` : 'clean', out); process.exit(bad ? 1 : 0);
