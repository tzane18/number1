// The relay is the one part that must never fail on the night. Real sockets, real server process.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const PORT = 18200 + Math.floor(Math.random() * 800);
const base = `ws://127.0.0.1:${PORT}/ws/`;
let srv;
before(async () => {
  srv = spawn(process.execPath, [process.env.WIS_OUT ? process.env.WIS_OUT + '/server.mjs' : fileURLToPath(new URL('../dist/server.mjs', import.meta.url)), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.once('data', r));
});
after(() => srv.kill());

class C {
  constructor(code, q) { this.got = []; this.waiters = []; this.ws = new WebSocket(base + code + '?' + new URLSearchParams(q)); this.closed = new Promise(r => this.ws.on('close', c => { this.code = c; r(c); })); this.ws.on('message', d => { this.got.push(d.toString()); this.waiters = this.waiters.filter(w => !w()); }); }
  open() { return new Promise((r, j) => { this.ws.once('open', r); this.ws.once('error', j); }); }
  until(fn, ms = 2000) { return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout, got ' + this.got.map(x => x.slice(0, 60)).join(' ; '))), ms); const chk = () => { const m = this.got.find(fn); if (m !== undefined) { clearTimeout(t); res(m); return true; } return false; }; if (!chk()) this.waiters.push(chk); }); }
  send(t) { this.ws.send(t); }
}
const id = n => 'phone' + String(n).padStart(6, '0');

test('phones are refused before a TV opens the room', async () => {
  const p = new C('ZZZZ', { role: 'phone', pid: id(1) });
  assert.equal(await p.closed, 4004);
});

test('thirty phones join, talk to the TV, and hear back', async () => {
  const tv = new C('BBBB', { role: 'stage', key: 'k1' });
  await tv.until(m => m[0] === 'W');
  const phones = Array.from({ length: 30 }, (_, i) => new C('BBBB', { role: 'phone', pid: id(i) }));
  const slots = await Promise.all(phones.map(async p => JSON.parse((await p.until(m => m[0] === 'W')).slice(1)).slot));
  assert.equal(new Set(slots).size, 30);
  phones.forEach((p, i) => p.send('hello' + i));
  await Promise.all(phones.map((_, i) => tv.until(m => m === `P${slots[i]}|hello${i}`)));
  tv.send('T*|everyone');
  await Promise.all(phones.map(p => p.until(m => m === 'everyone')));
  tv.send(`B|*|all of you\n${slots[5]}|only|you\n${slots[5]},${slots[6]}|both`);
  await Promise.all(phones.map(p => p.until(m => m === 'all of you')));
  await phones[5].until(m => m === 'only|you'); await phones[6].until(m => m === 'both');
  assert.ok(!phones[6].got.includes('only|you')); assert.deepEqual(phones[5].got.slice(-3), ['all of you', 'only|you', 'both']);
  tv.send(`T${slots[3]},${slots[7]}|pair|with|bars`);
  await phones[3].until(m => m === 'pair|with|bars'); await phones[7].until(m => m === 'pair|with|bars');
  await new Promise(r => setTimeout(r, 60));
  assert.ok(!phones[4].got.includes('pair|with|bars'));
  for (const p of phones) p.ws.close(); tv.ws.close();
});

test('a phone that drops comes back to the same seat', async () => {
  const tv = new C('CCCC', { role: 'stage', key: 'k' }); await tv.until(m => m[0] === 'W');
  const a = new C('CCCC', { role: 'phone', pid: id(1) }); const s = JSON.parse((await a.until(m => m[0] === 'W')).slice(1)).slot;
  a.ws.terminate(); await tv.until(m => m === 'L' + s);
  const b = new C('CCCC', { role: 'phone', pid: id(1) }); assert.equal(JSON.parse((await b.until(m => m[0] === 'W')).slice(1)).slot, s);
  await tv.until(m => m[0] === 'J' && JSON.parse(m.slice(1)).back === true);
  // the same phone opening a second tab replaces the first without the TV thinking it left
  const n = tv.got.filter(m => m === 'L' + s).length;
  const c = new C('CCCC', { role: 'phone', pid: id(1) }); await c.until(m => m[0] === 'W'); assert.equal(await b.closed, 4010);
  await new Promise(r => setTimeout(r, 60)); assert.equal(tv.got.filter(m => m === 'L' + s).length, n);
  c.ws.close(); tv.ws.close();
});

test('the TV can reload and gets its saved show and its phones back', async () => {
  const tv = new C('DDDD', { role: 'stage', key: 'secret' }); await tv.until(m => m[0] === 'W');
  const p = new C('DDDD', { role: 'phone', pid: id(5) }); await p.until(m => m[0] === 'W');
  tv.send('S|{"round":3,"note":"a|b"}'); await new Promise(r => setTimeout(r, 40));
  tv.ws.terminate(); await p.until(m => m === 'H0');
  const thief = new C('DDDD', { role: 'stage', key: 'other' }); assert.equal(await thief.closed, 4009);
  const tv2 = new C('DDDD', { role: 'stage', key: 'secret' }); const w = JSON.parse((await tv2.until(m => m[0] === 'W')).slice(1));
  assert.equal(w.save, '{"round":3,"note":"a|b"}'); assert.equal(w.phones.length, 1); await p.until(m => m === 'H1');
  tv2.send('F|' + w.phones[0].slot); assert.equal(await p.closed, 4004);
  tv2.ws.close();
});

test('heartbeats and oversized or hostile frames are harmless', async () => {
  const tv = new C('FFFF', { role: 'stage', key: 'k' }); await tv.until(m => m[0] === 'W');
  const p = new C('FFFF', { role: 'phone', pid: id(9) }); await p.until(m => m[0] === 'W');
  p.send('ping'); await p.until(m => m === 'pong');
  p.send('T*|spoof'); p.send('x'.repeat(500000)); p.send('after'); await tv.until(m => m.endsWith('|after'));
  assert.ok(!tv.got.some(m => m.length > 400100)); assert.ok(!p.got.includes('spoof'));
  const bad = new C('FFFF', { role: 'phone', pid: '../../x' }); assert.equal(await bad.closed, 4000);
  p.ws.close(); tv.ws.close();
});

test('a show on several phones can change hands', async () => {
  const old = new C('HHHH', { role: 'stage', key: 'k9' }); await old.until(m => m[0] === 'W');
  const guest = new C('HHHH', { role: 'phone', pid: id(1) }); await guest.until(m => m[0] === 'W'); old.send('S|the evening so far'); await old.until(m => m[0] === 'J');
  // the guest has been given the key, and carries on on their own phone
  const heir = new C('HHHH', { role: 'stage', key: 'k9' }), w = JSON.parse((await heir.until(m => m[0] === 'W')).slice(1));
  assert.equal(await old.closed, 4010); assert.equal(w.save, 'the evening so far'); assert.deepEqual(w.phones.map(p => p.pid), [id(1)]); await guest.until(m => m === 'H1');
  heir.send('S|{"v":3,"gen":1.02}'); heir.send('T*|here I am'); await guest.until(m => m === 'here I am');
  // whoever ran it before wakes up, pushes the heir out without meaning to, and learns from the save that it is over
  const back = new C('HHHH', { role: 'stage', key: 'k9' }), v = JSON.parse((await back.until(m => m[0] === 'W')).slice(1));
  assert.equal(await heir.closed, 4010); assert.equal(v.save, '{"v":3,"gen":1.02}'); back.ws.close(); await guest.until(m => m === 'H0');
  const again = new C('HHHH', { role: 'stage', key: 'k9' }); assert.equal(JSON.parse((await again.until(m => m[0] === 'W')).slice(1)).save, '{"v":3,"gen":1.02}'); again.send('T*|here I am again'); await guest.until(m => m === 'here I am again');
  again.ws.close(); guest.ws.close();
});
