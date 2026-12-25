// The way around the flaw in the engine of Safari (tools/twice.mjs): it must change nothing that anybody can see, and it must leave nothing out.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'; import { existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { twice, twiceIn, WAITS } from '../tools/twice.mjs'; import { doubts } from '../tools/doubts.mjs'; import { scenes } from './scenes.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), shrunk = async js => (await transform(js, { minify: true, target: ['es2022', 'safari15.4', 'chrome100'], format: 'esm' })).code;
/** plays a program on a tiny stage, step by step, and says what its little functions have seen */
async function play(js) {
  let loops = [], count = 0, h = 0x811c9dc5, calls = 0, over = false, oops = '', n = 0; const loop = fn => new Promise(ok => loops.push({ fn, ok })), during = fn => { loops.push({ fn, ok() {} }); }, steps = n => { let i = 0; return loop(() => ++i > n); };
  const mk = i => ++count * 100 + (i % 100), see = (id, ...v) => { calls++; h = Math.imul(h ^ id, 0x01000193); for (const q of v) h = Math.imul(h ^ (typeof q === 'number' ? q : 77), 0x01000193) ^ (h >>> 13); };
  new Function('mk', 'see', 'loop', 'during', 'steps', 'start', js)(mk, see, loop, during, steps, main => main().then(() => { over = true; }, e => { over = true; oops = String(e); }));
  for (; n < 5000 && !(over && !loops.length); n++) { for (const l of [...loops]) if (l.fn() === true) { loops.splice(loops.indexOf(l), 1); l.ok(); } await new Promise(setImmediate); } return { seen: h >>> 0, calls, steps: n, over, oops };
}

test('a turn is entered twice, and what changes later is written twice where the turn begins', () => {
  assert.equal(twice('async function scene(all) { for (const p of all) { let over = false; const n = 1; loop(() => { if (!over) dance(p, n); }); await wait(20); over = true; } }'),
    'async function scene(all) { for (const p of all) { __l1: for (let __turn = 0, __kept = [p]; ; __turn = 1) { if (__turn === 0) continue __l1; let p = __kept[0]; let over; over = void 0;\n;(over = (false)); const n = 1; loop(() => { if (!over) dance(p, n); }); await wait(20); over = true;\nbreak; } } }');
});
test('what nobody could be wrong about is left alone', () => {
  for (const js of ['function f() { let a = 1; g(() => a); a = 2; }', 'async function f() { let b = 2; b = 3; await 0; return b; }', 'async function f() { await 0; { let a = 1; g(() => a); a = 2; } }', 'async function f(a) { g(() => a); await 0; a = 2; }', 'let a = 1; a = 2; const f = async () => a;', 'async function f() { for (let i = 0; i < 3; i++) { g(i); await 0; } }', 'class A { b = 1; c() { return () => this.b; } }']) { assert.equal(twice(js), js); assert.equal(doubts(js).length, 0, js); }
});
test('jumps, results and `this` still mean the same', async () => {
  const js = `class Q { constructor() { this.n = 7; } async go() { const l = []; loop(() => { see(1, this.n); return true; }); await steps(2); l.push(this.n); return l[0]; } }
    async function a(q) { for (let i = 0; i < 5; i++) { const k = i * q; await loop(() => { see(2, k, i); return true; }); if (i === 1) continue; if (i === 3) break; { const z = k; loop(() => { see(3, z); return true; }); await steps(1); if (z === 4) return z; } } return 9; }
    async function b() { out: for (const x of [1, 2, 3]) { const y = x; loop(() => { see(4, y); return true; }); for (const { w } of [{ w: 1 }, { w: 2 }]) { await steps(1); loop(() => { see(5, w, y); return true; }); if (w === 1 && y === 2) continue out; if (y === 3) break out; } } }
    start(async () => { see(6, await a(1)); see(7, await a(2)); await b(); see(8, await new Q().go()); let d = 2; do { const e = d; await loop(() => { see(9, e); return true; }); if (e === 1) continue; } while (d-- > 0); });`;
  const out = twice(js); assert.equal(out.split('__turn = 0').length - 1, 6); assert.deepEqual([...doubts(out)], []); assert.ok(doubts(js).length >= 6); const a = await play(js); assert.equal(a.over, true); assert.equal(a.oops, ''); assert.ok(a.calls > 20, a.calls + " looks"); assert.deepEqual(await play(out), a); assert.deepEqual(await play(await shrunk(out)), a);
});
/** what a small program comes to. It ends with `done(...)` */
const comesTo = async js => { let v; new Function('done', js)(q => { v = q; }); try { return JSON.stringify(await v); } catch (e) { return String(e); } };
/** one for every rule: each of them comes to something else, or leaves something to be wrong about, when its rule is missing */
const small = {
  'a loop that writes to what was there before': 'async function f(all) { const l = []; for (const q of [1, 2]) { let p = 0; const g = () => p; await 0; l.push(g() + q); for (p of all) { await 0; l.push(g()); } } return l; } done(f([5, 6]));',
  '`this` of a class inside': 'class A { constructor() { this.a = 100; } async go() { const f = () => { class B { a = 1; b = this.a + 1; static c = 5; static d = this.c + 1; } return [new B().b, B.d, this.a]; }; await 0; return f(); } } done(new A().go());',
  '`this` of an ordinary function inside': 'class A { constructor() { this.n = 100; } async go() { const f = () => this.n, o = { n: 3, get() { return this.n; }, of: function () { return (() => this.n)(); } }; await 0; return [f(), o.get(), o.of()]; } } done(new A().go());',
  '`this` in the value of an argument that was left out': 'class A { constructor() { this.n = 7; } async go(cb = () => this.n) { await 0; const l = [() => this.n]; return [cb(), l[0]()]; } } done(new A().go());',
  'the next turn, out of a switch': 'async function f() { const l = []; let turns = 0; for (const x of [1, 2, 3]) { if (++turns > 9) return "in circles"; const g = () => x; await 0; switch (g()) { case 2: continue; case 3: break; default: l.push(x); } l.push("e" + x); } return l; } done(f());',
  'a loop that waits by itself': 'async function f() { const l = []; for await (const x of [1, 2, 3]) l.push(() => x); return l.map(q => q()); } done(f());',
  'a generator': 'function* f() { for (const x of [1, 2]) { let y = x; const g = () => y; yield g(); y = 9; yield g(); } } done([...f()]);',
  'a generator that waits, and ends just as fast as before': 'const tired = q => q > 0; async function* g(q) { let n = 0; const up = () => { n++; }; yield 1; await null; up(); if (tired(q)) return; } async function f() { let at = 0, over = false; (async () => { while (!over) { await null; at++; } })(); for await (const v of g(1)); over = true; return at; } done(f());',
  'the name of a property that is worked out': 'async function f() { let k = "a"; const g = () => { const o = { [k]: 1 }; return Object.keys(o)[0]; }; await 0; k = "b"; return g(); } done(f());',
  'the rest of a list': 'async function f() { let [a, ...r] = [1, 2, 3]; const g = () => r; await 0; r = 3; return g(); } done(f());',
  'the fields of a class': 'async function f() { let a = 1; class K { b = a; static #c = 2; } await 0; a = 2; return new K().b; } done(f());',
  '`this` in the name of a method that is worked out': 'class Q { constructor(n) { this.n = n; } async go() { await 0; return (() => { class K { static [this.n]() {} } return Object.getOwnPropertyNames(K).includes("a"); })(); } } done(new Q("a").go());',
  'a loop over names': 'async function f() { const l = []; for (const q of [1, 2]) { for (const k in { a: 1, b: 2 }) { const g = () => k + q; await 0; if (k === "a") continue; l.push(g()); } l.push("end"); } return l; } done(f());',
  'a loop over names that writes to what was there before': 'async function f() { let p = ""; const g = () => p, l = []; await 0; for (p in { a: 1 }) { await 0; l.push(g()); } return l; } done(f());',
  'a class that belongs to a block': 'async function f() { { class K { static n = 1; } const l = [() => K.n]; await 0; return l[0](); } } done(f());',
  'lines without a semicolon': 'async function f() {\n const l = [], say = a => { l.push(a); return b => l.push("called " + b) }\n const up = () => { x++ }\n say(1)\n let x = 1\n await 0\n up()\n return [l, x]\n}\ndone(f())',
};
test('every rule has a small program that needs it', async () => {
  for (const [name, js] of Object.entries(small)) {
    const out = twice(js), right = await comesTo(js); assert.ok(right && !/Error/.test(right), name + ': ' + right); assert.ok(doubts(js).length > 0, name); assert.ok(out.includes('__turn'), name);
    for (const q of [out, await shrunk(out)]) { assert.equal(await comesTo(q), right, name); assert.deepEqual([...doubts(q)], [], name); }
  }
});
test('the independent look is not easily fooled', () => {
  const loop = body => `async function f(all) { out: for (const q of all) l: for (let t = 0, k = [q]; ; t = 1) { ${body} let p = k[0]; await 0; during(() => p); break; } }`, turn = body => `async function f(all) { for (const q of all) l: for (let t = 0, k = [q]; ; t = 1) { if (t === 0) continue l; let p = k[0]; ${body} break; } }`; // a block that somebody enters twice by hand
  assert.deepEqual([...doubts(loop('if (t === 0) continue l;'))], []);
  assert.deepEqual([...doubts(turn('let over = false; over = false; await steps(9); during(() => over ? 0 : p); over = true;'))], []);
  for (const js of [
    turn('let over = false; if (p > 90) over = true; await steps(9); during(() => over ? 0 : p); over = true;'), turn('let best = 0; for (const s of []) best = s; await steps(9); during(() => best + p); best = 9;'), turn('let over = false; p > 90 && (over = true); await steps(9); during(() => over ? 0 : p); over = true;'), turn('let over = false; over ||= p > 90; await steps(9); during(() => over ? 0 : p); over = true;'),
    turn('let over = false; p > 90 ? (over = true) : 0; await steps(9); during(() => over ? 0 : p); over = true;'), turn('let over = false; try { p.x.y; over = false; } catch {} await steps(9); during(() => over ? 0 : p); over = true;'), turn('let n = 0; await steps(9); during(() => n + p); n++;'), turn('let n = 0; const up = () => { n++; }; await steps(9); during(() => n + p);'),
    turn('let a = 1; await steps(9); during(() => a + p); [a] = [2];'), turn('let a = 1; await steps(9); during(() => a + p); for (a of [2]);'), loop('if (t === 0) {}'), loop('if (t === 0) continue out;'), loop('await steps(9); if (t === 0) continue l;'),
    'async function f(x) { switch (x) { case 1: let a = 1; during(() => a); await steps(9); a = 2; } }', 'async function f() { try { h(); } catch (e) { await steps(9); during(() => e); } }', 'class Q { async go() { await steps(9); loop(() => { class K { static [this.n]() {} } }); } }',
    turn('let over = false; await steps(9); over = false; during(() => over ? 0 : p); over = true;'), 'async function f(p) { const a = p * 10; class K { [(await steps(9), "k")]() {} } during(() => a); }', 'async function f() { let a = 1; g(() => a); class K extends (await steps(9), Object) {} }',
    'async function f() { const K = class Me extends (await steps(9), Object) { static who() { return Me.n; } }; }', 'async function f() { class K { #a = 1; [(await steps(9), "k")]() { return this.#a; } } }', 'for (const p of [1, 2]) { let over = false; await steps(9); during(() => over ? 0 : p); over = true; } export {};',
    'async function f() { var over = false; await steps(9); during(() => over); over = true; }', 'async function f() { if (g()) { var over = false; } await steps(9); during(() => over); over = true; }', 'class Q extends P { async go() { await steps(9); loop(() => super.who()); } }', 'async function f() { function g() {} during(() => g()); await steps(9); g = null; }',
  ]) assert.ok(doubts(js).length > 0, js);
});
test('what it can not do it refuses, loudly', () => {
  assert.throws(() => twice('async function f() { for (let i = 0; i < 9; i++) { g(() => i); await 0; i++; } }'), /head of a loop makes something that its body changes/);
  assert.throws(() => twice('async function f() { for (let i = 0; g(() => i); i++) { await 0; } }'), /function in the head of a loop/);
  assert.throws(() => twice('async function f(x) { switch (x) { case 1: let a = 1; g(() => a); await 0; } }'), /braces of its own/);
  assert.throws(() => twice('async function f() { try { await 0; } catch (e) { await 1; g(() => e); } }'), /what was caught/);
  assert.throws(() => twice('async function f() { var a = 1; g(() => a); await 0; a = 2; }'), /made with var/);
  assert.throws(() => twice('async function f() { if (g()) { for (var i = 0; i < 3; i++) g(() => i); } await 0; }'), /made with var/);
  assert.throws(() => twice('async function f() { function a() {} g(() => a()); await 0; a = null; }'), /given another value later/);
  assert.throws(() => twice('async function f() { class K {} g(() => K); await 0; K = null; }'), /given another value later/);
  assert.throws(() => twice('async function f() { __l2: for (const q of [1, 2]) { g(() => q); await 0; } }'), /__l2 is a name that only it may use/);
  assert.throws(() => twice('class A extends B { async f() { g(() => super.h()); await 0; } }'), /super in an arrow function/);
  assert.throws(() => twice('async function f() { const K = class Me extends (await 0, Object) { static who() { return Me; } }; }'), /head of a class/);
  assert.throws(() => twice('async function f() { class K { static [(await 0, "a")]() { return K; } } }'), /head of a class/);
  assert.throws(() => twice('for (const p of [1, 2]) { g(() => p); await 0; } export {};'), /waits outside of any function/);
  assert.throws(() => twice('let __turn = 7; async function f() { let n = 1; g(() => n); await 0; n = __turn; }'), /__turn is a name that only it may use/);
  assert.equal(twice('async function f() { var a = 1; await 0; a = 2; return a; } class A extends B { async f() { await 0; return super.h(); } }').includes('__turn'), false);
});
test('the build really does it, even through a link, and stops when something is refused', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'twice-')), src = join(dir, 'src'), link = join(dir, 'link'); const go = async (from, plugins) => (await build({ entryPoints: [join(from, 'a.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent', target: ['es2022', 'safari15.4', 'chrome100'], plugins })).outputFiles[0].text;
  try {
    await mkdir(src); await symlink(src, link); const scene = 'export async function scene(all: { n: number }[]): Promise<number> { let sum = 0; for (const p of all) { let over = false; loop(() => { if (!over) sum += p.n; }); await wait(20); over = true; } return sum; }\ndeclare const loop: (f: () => void) => void, wait: (n: number) => Promise<void>;';
    await writeFile(join(src, 'a.ts'), "export * from './b';\nexport const quick = (n: number): number => n + 1;"); await writeFile(join(src, 'b.ts'), scene); assert.ok(doubts(await go(src, [])).length > 0);
    for (const from of [src, link]) for (const dev of [false, true]) { const js = await go(from, [twiceIn(from, '{}', dev)]); assert.equal(js.match(/__turn\d* = 0/g).length, 2, from); assert.deepEqual([...doubts(js)], [], from); }
    await writeFile(join(src, 'b.ts'), 'export class Scene { async go(x: number): Promise<void> { switch (x) { case 1: let a = 1; g(() => a); await 0; a = 2; } } }\ndeclare const g: (f: () => number) => void;'); await assert.rejects(go(src, [twiceIn(src, '{}', false)]), /braces of its own[^]*b\.ts/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('who waits is never left out', () => {
  for (const js of ['async f() { await 0; }', '*f() { yield 1; }', '*[Symbol.iterator]() { yield 1; }', "*'go'() { yield* g(); }", '*#go() { yield 1; }', '*go<T>() { yield 1; }', 'await 0;', 'for await (const x of y);']) assert.ok(WAITS.test(js), js);
});
test('hundreds of random scenes do exactly the same as before', async () => {
  let entered = 0, calls = 0, played = 0; for (let i = 1; i <= 400; i++) {
    const js = scenes(i, true); let out; try { out = twice(js); } catch (e) { assert.match(e.message, /head of a loop makes something/); continue; } const small = await shrunk(out), a = await play(js); assert.equal(a.oops, '', 'scene ' + i); assert.deepEqual(await play(out), a, 'scene ' + i); assert.deepEqual(await play(small), a, 'scene ' + i + ', shrunk'); assert.deepEqual([...doubts(small)], [], 'scene ' + i); entered += out.split('__turn = 0').length - 1; calls += a.calls; played++;
  }
  assert.ok(played > 390 && entered > 3000 && calls > 5e5, [played, entered, calls].join(' '));
});
test('no file of the game leaves anything to be wrong about', async () => {
  const files = [], go = async d => { for (const e of await readdir(d, { withFileTypes: true })) if (e.isDirectory()) await go(join(d, e.name)); else if (/\.ts$/.test(e.name) && !/\.d\.ts$/.test(e.name)) files.push(join(d, e.name)); }; await go(join(root, 'src')); let scopes = 0;
  await Promise.all(files.map(async f => { const ts = await readFile(f, 'utf8'); if (!WAITS.test(ts)) return; const d = doubts(await shrunk(twice((await transform(ts, { loader: 'ts', target: 'esnext' })).code))); assert.deepEqual([...d], [], f); scopes += d.seen.scopes; })); assert.ok(scopes > 150, scopes + ' blocks looked at');
});
const built = join(process.env.WIS_OUT || join(root, 'dist'), 'web/a');
test('neither does the finished program', { skip: !existsSync(built) && 'nothing has been built yet' }, async () => {
  const old = await kept(built); let twices = 0; for (const f of await readdir(built)) if (f.endsWith('.js') && !old.has(f)) { const d = doubts(await readFile(join(built, f), 'utf8')); assert.deepEqual([...d], [], f); twices += d.seen.twice; } assert.ok(twices > 150, twices + ' blocks are entered twice');
});
/** files of the version before, that are only there for pages which are still open */
const kept = async a => { const f = join(a, '../../kept.json'); return new Set(existsSync(f) ? JSON.parse(await readFile(f, 'utf8')).map(q => (typeof q === 'string' ? q : q[0]).split('/').at(-1)) : []); };
