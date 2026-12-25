// Random scenes on the bare engine of Safari: as they are, and with the way around its flaw (see twice.mjs).
//   node tools/engine.mjs <jsc> [first] [last] [--jobs=3]        <jsc> is the engine's own little command line program (WebKitGTK and every WebKit build bring one)
// Every scene is played slowly first, without the fast versions of its little functions: that is how it ought to be. Then twice more: with
// code that is thrown away at every clean-up of the memory, and with code that only grows old quickly, with short breaks to grow old in.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { transform } from 'esbuild';
import { twice } from './twice.mjs'; import { scenes } from '../test/scenes.mjs';

const [jsc, first = '1', last = '100'] = process.argv.slice(2).filter(a => !a.startsWith('--')), jobs = +(process.argv.find(a => a.startsWith('--jobs='))?.slice(7) ?? 3), run = promisify(execFile);
if (!jsc || !(+last >= +first)) { console.log('node tools/engine.mjs <jsc> [first] [last] [--jobs=3]'); process.exit(1); }
const dir = await mkdtemp(join(tmpdir(), 'wis-engine-')), stage = `
let loops = [], count = 0, h = 0x811c9dc5, calls = 0, over = false, oops = '', n = 0; const [file, seed, nap] = arguments;
const loop = fn => new Promise(ok => loops.push({ fn, ok })), during = fn => { loops.push({ fn, ok() {} }); }, steps = n => { let i = 0; return loop(() => ++i > n); };
const mk = i => ++count * 100 + (i % 100), see = (id, ...v) => { calls++; h = Math.imul(h ^ id, 0x01000193); for (const q of v) h = Math.imul(h ^ (typeof q === 'number' ? q : 77), 0x01000193) ^ (h >>> 13); };
let a = +seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function start(main) { main().then(() => { over = true; }, e => { over = true; oops = String(e); }); }
load(file); const every = 40 + rnd() * 400;
for (; n < 14000 && !(over && !loops.length); n++) {
  for (const l of [...loops]) if (l.fn() === true) { loops.splice(loops.indexOf(l), 1); l.ok(); } drainMicrotasks();
  if (rnd() < 1 / every) { if (nap === 'nap' && rnd() < 0.7) sleepSeconds(rnd() < 0.5 ? 0.013 : 0.045); if (rnd() < 0.6) fullGC(); else edenGC(); }
}
print([h >>> 0, calls, n, over, oops].join(' '));`;
await writeFile(join(dir, 'stage.js'), stage);
const play = async (file, seed, nap, ...options) => { try { return (await run(jsc, ['--useConcurrentJIT=0', ...options, join(dir, 'stage.js'), '--', join(dir, file), String(seed), nap], { timeout: 90000 })).stdout.trim(); } catch (e) { return 'FAILED ' + (e.stdout + e.stderr).slice(0, 300); } };
const sum = { scenes: 0, looks: 0, refused: 0, 'as it is, wrong when thrown away': 0, 'as it is, wrong when old': 0, 'with the way around, wrong when slow': 0, 'with the way around, wrong when thrown away': 0, 'with the way around, wrong when old': 0 }, bad = []; let next = +first;
await Promise.all(Array.from({ length: jobs }, async () => { while (next <= +last) {
  const s = next++, js = scenes(s); let out; try { out = (await transform(twice(js), { minify: true, target: ['es2022', 'safari15.4', 'chrome100'], format: 'esm' })).code; } catch (e) { if (!/^twice/.test(e.message)) throw e; sum.refused++; continue; }
  const A = s + '.a.js', B = s + '.b.js'; await writeFile(join(dir, A), `(() => {\n${js}\n})();`); await writeFile(join(dir, B), `(() => {\n${out}\n})();`);
  const slow = ['--useDFGJIT=0'], thrown = ['--forceCodeBlockToJettisonDueToOldAge=1'], old = ['--useEagerCodeBlockJettisonTiming=1'], right = await play(A, s, '', ...slow); sum.scenes++; sum.looks += +right.split(' ')[1] || 0; if (/^FAILED|Error/.test(right)) bad.push([s, right]);
  const r = { 'as it is, wrong when thrown away': await play(A, s, '', ...thrown), 'as it is, wrong when old': await play(A, s, 'nap', ...old), 'with the way around, wrong when slow': await play(B, s, '', ...slow), 'with the way around, wrong when thrown away': await play(B, s, '', ...thrown), 'with the way around, wrong when old': await play(B, s, 'nap', ...old) };
  for (const k in r) if (r[k] !== right) { sum[k]++; if (k.startsWith('with')) bad.push([s, k, right, r[k]]); } await rm(join(dir, A)); await rm(join(dir, B));
} })); await rm(dir, { recursive: true, force: true }); for (const k in sum) console.log(String(sum[k]).padStart(10), k); for (const b of bad.slice(0, 20)) console.log(b.join(' | ')); process.exit(bad.length ? 1 : 0);
