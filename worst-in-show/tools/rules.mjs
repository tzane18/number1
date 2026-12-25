// Do the settings do what they say? Whole shows played by robots, fast and without a picture, each with other rules.
//   node tools/rules.mjs [--only=all,vote,few,crowd] [--speed=16]
// Needs a build with all the games (WIS_OUT=<dir> node tools/build.mjs --dev).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, slot, up } from './slot.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), port = await freePort(), speed = +(a.speed || 16), sleep = ms => new Promise(r => setTimeout(r, ms)); const place = await slot();
const srv = spawn(process.execPath, [join(process.env.WIS_OUT || join(root, 'dist'), 'server.mjs'), String(port)], { stdio: 'ignore' }); await up(port);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const uniq = l => new Set(l).size === l.length;
/** name: [address, what to look at after the show] */
const RUNS = {
  all: ['bots=6&rules=n:MOST,twist:2,len:-1,lvl:1', s => [['every game there is, and one final', s.all === s.most && s.ids.length === s.all + 1 && uniq(s.ids) && s.finals.includes(s.ids[s.all]) && s.ids.filter(id => s.finals.includes(id)).length === 1], ['always a special edition', Object.keys(s.forms).filter(k => !s.plain.includes(k.split('.')[0])).every(k => !k.endsWith('.'))], ['the final is worth more', s.pot === Math.round(s.all * 0.6) * 1000], ['the table of points comes every now and then', s.parts.filter(p => p.endsWith('standings')).length >= 3], ['quick games', s.len === -1 && s.lvl === 1]]],
  vote: ['bots=4&rules=n:6,twist:0,pick:2,half:0,moan:0', s => [['six games and the final', s.ids.length === 7 && uniq(s.ids)], ['only plain games', Object.keys(s.forms).every(k => k.endsWith('.'))], ['no makeover', !s.parts.includes('makeover')], ['no objection', !s.parts.includes('objection')], ['somebody chooses', s.parts.includes('choice')]]],
  few: ['bots=1&fill&rules=n:3,house:0,pick:3', s => [['three on the stage', s.players === 3], ['nobody chooses', !s.parts.includes('choice')], ['three games and the final', s.ids.length === 4], ['a makeover', s.parts.includes('makeover')]]],
  crowd: ['bots=2&fill&rules=n:4,house:2,again:0,chat:0,caps:0,calm:1,music:0', s => [['ten on the stage', s.players === 10], ['four games and the final', s.ids.length === 5], ['nobody speaks', s.chat === 0 && !s.caps], ['a calm picture', s.calm], ['no music', s.music === 0]]],
};
/** the longest show the settings offer has to be all the games there are */
const MOST = Math.max(...[...(await readFile(join(root, 'src/shared/rules.ts'), 'utf8')).match(/id: 'n'.*?opts: \[(.*)\]/)[1].matchAll(/\[(\d+),/g)].map(m => +m[1]));
let bad = 0; const want = a.only ? a.only.split(',') : Object.keys(RUNS);
await Promise.all(want.map(async name => {
  const [query, look] = [RUNS[name][0].replace('MOST', MOST), RUNS[name][1]], page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400))); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|GL Driver|swiftshader/i.test(m.text()) && !/\/audio\//.test(m.location().url)) errs.push(m.text().slice(0, 300)); });
  page.setDefaultTimeout(90000); await page.goto(`http://localhost:${port}/tv?auto&draft&blind&speed=${speed}&${query}`); await page.waitForFunction(() => window.wis?.show?.part);
  await page.evaluate(() => { const s = window.wis.show, part = s.part.bind(s); window.parts = []; window.top_ = 0; s.part = (n, fn) => { window.parts.push(n); if (s.games.some(r => r.final && r.id === n)) window.pot = s.pot; window.top_ = Math.max(window.top_, s.players.length); return part(n, fn); }; });
  const t = Date.now(); let done = false; while (!done && Date.now() - t < 280000) { await sleep(700); done = await page.evaluate(() => window.wis.show.shows > 0 && (window.wis.show.phase === 'end' || window.wis.show.now === 'done' || window.parts.filter(p => p === 'opening').length > 1)); }
  const s = await page.evaluate(() => { const s = window.wis.show, g = s.game, finals = s.games.filter(r => r.final).map(r => r.id), k = s.history.findIndex(q => finals.includes(q.id)); return { finals, all: s.games.length - finals.length, plain: s.games.filter(r => !r.editions?.length).map(r => r.id), ids: s.history.slice(0, k + 1).map(q => q.id), secs: s.history.map(q => q.secs), forms: s.forms, parts: window.parts, pot: window.pot, players: window.top_, len: g.length, lvl: g.level, chat: s.talk.chat, caps: s.talk.caps, calm: s.world.calm, music: s.rules.music, errors: s.errors, time: Math.round(s.clock.now) }; });
  s.most = MOST; const out = [['the show ends', done], ...look(s), ['without a single error', !errs.length && !s.errors.length]];
  console.log(`== ${name}: ${Math.round((Date.now() - t) / 1000)} s, ${(s.time / 60).toFixed(1)} minutes of show, games ${s.ids.map((id, i) => id + ' ' + s.secs[i]).join(', ')}`);
  for (const [w, good] of out) { if (!good) bad++; console.log(`${good ? 'fine ' : 'WRONG'} ${name}: ${w}`); } if (out.some(q => !q[1])) console.log(JSON.stringify({ ...s, errs }).slice(0, 1800)); await page.context().close();
}));
await browser.close(); srv.kill(); void place; console.log(bad ? `PROBLEMS: ${bad}` : 'all fine'); process.exit(bad ? 1 : 0);
