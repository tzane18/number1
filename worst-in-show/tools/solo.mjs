// Everything on one phone: opens /solo the way a person would, types a name, draws, presses the big button and plays with one thumb.
//   node tools/solo.mjs --phone="iPhone 13" [--side] [--only=sumo] [--edition=…] [--speed=1.5] [--for=60] [--every=3] [--out=DIR] [--url=https://…] [--engine=webkit|firefox] [--star=Lion]
// Writes sheet-*.png (six pictures on each, in order), diary.txt (everything the stage said and showed, and when there was nothing to press) and log.txt.
// Without --for the run ends with the show. --reload throws the page away in the middle, like a phone that needs its memory for a call.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot } from './slot.mjs';
const pw = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = a.out || '/tmp/solo', port = +(a.port || await freePort()), secs = +(a.for || 900), every = +(a.every || 3);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const log = [], say = s => { log.push(s); console.log(s); }; let bad = 0, bytes = 0;
const free = await slot();
const srv = a.url ? null : spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' });
const base = a.url || `http://localhost:${port}`; await new Promise(ok => setTimeout(ok, 500));
const engine = a.engine || 'chromium', browser = await pw[engine].launch(engine === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] } : {});
const wait = ms => new Promise(ok => setTimeout(ok, ms)), dev = { ...pw.devices[String(a.phone || 'iPhone 13') + (a.side ? ' landscape' : '')] }; if (engine === 'firefox') delete dev.isMobile;
if (a.size) { const [width, height] = String(a.size).split('x').map(Number); dev.viewport = { width, height }; }
const cx = await browser.newContext(dev), page = await cx.newPage(), m = page.mouse;
page.on('console', x => { const t = x.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t)) return; if (x.type() === 'error') { bad++; say('[error] ' + t.slice(0, 500)); } });
page.on('pageerror', e => { bad++; say('[CRASH] ' + String(e.stack || e).slice(0, 700)); });
page.on('response', r => { const n = Number(r.headers()['content-length']); if (n) bytes += n; });
const half = s => page.frames().find(f => f.url().includes(s)), pad = () => half('/?solo'), tv = () => half('/tv?solo');
const shots = []; let n = 0; const snap = async name => { const f = join(out, `${String(++n).padStart(3, '0')}${name ? '-' + name : ''}.png`); await page.screenshot({ path: f, scale: a.sharp ? 'device' : 'css' }); shots.push(f); };
const at = async (sel, x = 0.5, y = 0.5) => { const b = await pad().locator(sel).first().boundingBox({ timeout: 900 }); return b && [b.x + b.width * x, b.y + b.height * y]; };
const swipe = async (pts, ms = 0) => { await m.move(...pts[0]); await m.down(); for (const q of pts.slice(1)) { await m.move(...q); if (ms) await wait(ms); } await m.up(); };
async function draw() {
  const b = await pad().locator('.sheet').boundingBox(), P = (x, y) => [b.x + b.width * x, b.y + b.height * y];
  await swipe(Array.from({ length: 25 }, (_, k) => { const t = (k / 24) * 6.4 - 2.4; return P(0.5 + Math.cos(t) * 0.24, 0.52 + Math.sin(t) * 0.28); }));
  await pad().locator('.ink').nth(2).click(); await swipe(Array.from({ length: 9 }, (_, k) => P(0.42 + k * 0.02, 0.64 + Math.sin((k / 8) * 3.1) * 0.06)));
}
async function thumb() {
  const f = pad(); if (!f) return wait(300); const k = await f.evaluate(() => (document.querySelector('.veil') ? 'veil' : document.querySelector('.pad')?.className ?? ''));
  const box = await page.locator('#bottom').boundingBox(), P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  if (/veil/.test(k)) { await f.locator('.host .btn.go').first().click({ timeout: 700 }); await wait(300); }
  else if (/sling/.test(k)) { const g = Math.random() * 6.3; await swipe([P(0.5, 0.55), ...Array.from({ length: 6 }, (_, q) => { const [x, y] = P(0.5, 0.55); return [x + Math.cos(g) * q * 14, y + Math.sin(g) * q * 14]; })]); await wait(400); }
  else if (/pick/.test(k)) { const o = f.locator('.opt:not([disabled])'), c = await o.count(); if (c) { const i = Math.floor(Math.random() * c); await o.nth(i).click({ timeout: 2500 }); await wait(200); say(`tapped option ${i + 1} of ${c}, the stage heard ${1 + await tv().evaluate(() => window.wis.show.players.find(q => !q.bot)?.choice ?? -2)}`); } await wait(900); }
  else if (/puff/.test(k)) { await m.move(...P(0.5, 0.55)); await m.down(); await wait(1300); await m.up(); await wait(900); }
  else if (/press/.test(k)) { await m.move(...P(0.5, 0.55)); await m.down(); await wait([120, 700, 1900, 3400][Math.floor(Math.random() * 4)]); await m.up(); await wait(150); }
  else if (/draw/.test(k)) { if (await f.locator('.dress').isVisible()) { const t = f.locator('.tile'), n = await t.count(); for (let i = 0, m = 1 + Math.floor(Math.random() * 3); i < m && n; i++) { await t.nth(Math.floor(Math.random() * n)).click({ timeout: 900 }).catch(() => {}); await wait(260); } } else await draw(); await wait(1500); if (await f.locator('.acts .btn.go').isVisible()) await f.locator('.acts .btn.go').click({ timeout: 500 }); await wait(500); }
  else if (/hop|wait/.test(k)) { await f.locator('.hop').click({ timeout: 500 }); await wait(500); }
  else if (/keep/.test(k)) await wait(1500);
  else if (k) { await swipe([P(0.5, 0.2), ...Array.from({ length: 8 }, (_, q) => P(0.5, 0.2 + q * 0.09))]); await wait(300); const o = f.locator('.pad button:not([disabled]), .pad .card'), c = await o.count(); if (c) await o.nth(Math.floor(Math.random() * c)).click({ timeout: 500 }); else await m.click(...P(0.5, 0.55)); await wait(250); }
}
/** a diary that also notices when the only person here has nothing to do */
const listen = () => tv().evaluate(() => {
  const { hud, show, clock } = window.wis, D = window.diary = [], put = (k, t) => D.push([+clock.now.toFixed(1), k, String(t)]), I = window.idle = { from: clock.now, long: [] };
  const wrap = (k, f) => { const was = hud[k]; hud[k] = function (...x) { try { f(...x); } catch { /* only a diary */ } return was.apply(this, x); }; };
  wrap('caption', (w, t) => put(w === 'R' ? 'Reginald' : 'Dot', t)); wrap('prompt', (t, sub) => t && put('card', t + (sub ? ' / ' + sub : ''))); wrap('big', (t, o) => put('BIG', t + (o?.sub ? ' / ' + o.sub : ''))); wrap('toast', t => put('note', t));
  wrap('title', (x, how, no, o) => put('TITLE', [x, how, no, o?.twist, o?.record].filter(Boolean).join(' / '))); wrap('replay', x => x && put('replay', x)); wrap('board', (all, o) => put('board', (o?.title ?? 'Standings') + ': ' + [...all].sort((x, y) => y.score - x.score).map(p => `${p.name} ${p.score}`).join(', ')));
  let was = ''; setInterval(() => { if (show.now !== was) put('>>>', (was = show.now)); if (clock.paused) return; const p = show.players.find(q => !q.bot); if (p?.pad && p.pad.k !== 'wait') { if (clock.now - I.from > 6) I.long.push(`${I.from.toFixed(0)}s for ${(clock.now - I.from).toFixed(0)}s (until ${show.now})`); I.from = clock.now; } }, 200);
});
const diary = async () => { const d = await tv().evaluate(() => ({ d: window.diary ?? [], idle: window.idle?.long ?? [], p: window.wis.show.players.map(p => ({ name: p.name, house: !!p.bot, skill: p.bot?.skill?.toFixed(2), score: p.score, prizes: p.prizes })) })).catch(() => null); if (!d) return; writeFileSync(join(out, 'diary.txt'), [...d.d.map(([t, k, x]) => `${String(t).padStart(6)}  ${k.padEnd(9)} ${x}`), '', 'NOTHING TO PRESS (longer than six seconds)', ...d.idle, '', 'AT THE END', ...d.p.map(p => JSON.stringify(p))].join('\n')); };
try {
  const t9 = Date.now(), keys = ['only', 'edition', 'seed', 'speed', 'events', 'venue', 'traps', 'played', 'level', 'length', 'help', 'draft', 'blind'].filter(k => a[k] !== undefined);
  await page.goto(`${base}/solo${keys.length ? '?' + new URLSearchParams(Object.fromEntries(keys.map(k => [k, a[k] === true ? '1' : String(a[k])]))) : ''}`); await wait(350); await snap('cover');
  await page.locator('#go:not([disabled])').waitFor({ timeout: 40000 }); say(`ready after ${((Date.now() - t9) / 1000).toFixed(1)} s, ${(bytes / 1e6).toFixed(1)} MB`); await page.locator('#go').click();
  await pad().waitForSelector('input', { timeout: 8000 }); await wait(700); await snap('name'); await pad().fill('input', a.name || 'Theo'); await pad().press('input', 'Enter'); await pad().locator('.duo').waitFor(); await wait(500); await snap('choice');
  if (a.star) { await pad().locator('.pickme').click(); await pad().locator('.star').first().waitFor(); await wait(900); await snap('gallery'); await pad().locator('.star', { hasText: a.star === true ? 'Lion' : a.star }).first().click(); await wait(400); await snap('marked'); await pad().locator('.stars .btn.go').click(); }
  else { await pad().locator('.drawme').click(); await pad().waitForSelector('.sheet canvas', { timeout: 8000 }); await wait(600); await snap('paper'); await draw(); await snap('drawn'); await pad().locator('.acts .btn.go').click(); await wait(1000); await snap('done'); }
  await pad().waitForSelector('.doors .btn.go', { timeout: 9000 }); await wait(2600); await snap('green'); await listen(); await wait(1500); await pad().locator('.hop').click({ timeout: 900 }).catch(() => {}); await wait(300); await snap('green2');
  if (a.lobby) { await pad().locator('.top .menu').click(); await wait(400); await snap('more'); await pad().locator('.host .btn', { hasText: 'Close' }).click(); await pad().locator('.doors .btn.pale').click(); await wait(400); await snap('list'); await pad().locator('.host .btn', { hasText: 'Close' }).click(); await pad().locator('.top .face').click(); await wait(400); await snap('face'); await pad().locator('.host .btn', { hasText: 'Close' }).click(); await wait(300); }
  await pad().locator('.doors .btn.go').click();
  const t0 = Date.now(); let last = '', over = false, tested = false, again = 0, k = 0, rest = false, busy = false;
  void (async () => { while (!over) { if (!rest) { busy = true; await thumb().catch(() => {}); busy = false; } await wait(120); } })();
  for (;;) {
    const s = await tv()?.evaluate(() => ({ now: window.wis?.show?.now ?? '', phase: window.wis?.show?.phase, errors: window.wis?.show?.errors.slice() ?? [], hist: window.wis?.show?.history.slice() })).catch(() => null);
    if (s && s.now !== last) { say(`${((Date.now() - t0) / 1000).toFixed(0)}s > ${s.now}`); last = s.now; }
    k++; await snap(s?.now.replace(/ /g, '-'));
    if (s?.errors.length) { bad += s.errors.length; say('SHOW ERRORS ' + s.errors.join('\n')); break; }
    if (a.pause && !tested && (Date.now() - t0) / 1000 > +a.pause) { tested = rest = true; while (busy) await wait(50); await pad().locator('.top .menu').click({ timeout: 5000 }); await wait(700); await snap('paused'); rest = false; }
    if (a.reload && !tested && (Date.now() - t0) / 1000 > +a.reload) { tested = true; await diary(); await page.reload(); await wait(500); await snap('back'); await page.locator('#go:not([disabled])').waitFor({ timeout: 40000 }); await page.locator('#go').click(); await pad().waitForSelector('.doors .btn.go', { timeout: 9000 }); await wait(2500); await snap('back-green'); await listen(); await pad().locator('.doors .btn.go').click(); }
    if (s?.phase === 'end' && !(a.again && again < +a.again)) { await wait(2500); await snap('end'); await wait(1500); await snap('end2'); say('results ' + JSON.stringify(s.hist)); break; }
    if (s?.phase === 'end') { again++; await wait(3000); await snap('end'); await pad().locator('.doors .btn.go').click(); await wait(800); }
    if ((Date.now() - t0) / 1000 > secs) { say('results ' + JSON.stringify(s?.hist)); break; }
    await wait(Math.max(30, k * every * 1000 - (Date.now() - t0)));
  }
  over = true; await diary(); say(`${(bytes / 1e6).toFixed(1)} MB fetched`);
} catch (e) { bad++; say('TOOL ERROR ' + String(e.stack || e).slice(0, 700)); await snap('trouble').catch(() => {}); } finally { await browser.close(); srv?.kill(); }
const per = a.side ? 4 : 6; for (let i = 0; i < shots.length; i += per) execFileSync('montage', [...shots.slice(i, i + per), '-tile', a.side ? '2x' : '6x', '-geometry', (a.side ? '900x' : 'x780') + '+5+5', '-background', '#222', join(out, `sheet-${String(i / per + 1).padStart(2, '0')}.png`)]);
void free; writeFileSync(join(out, 'log.txt'), log.join('\n')); console.log(bad ? `PROBLEMS: ${bad}` : 'clean', out); process.exit(bad ? 1 : 0);
