import { test } from 'node:test'; import assert from 'node:assert/strict';
import { twice } from '../tools/twice.mjs';

test('a switch that a waiting scene shares with a helper is written twice where it is made', () => {
  const js = 'async function scene() { let over = false, n = 0, own = 1; loop(() => { if (!over) dance(n); }); own = 2; n++; await wait(20); over = true; }';
  assert.equal(twice(js), 'async function scene() { let over = false, n = 0, own = 1; over = over; n = n; loop(() => { if (!over) dance(n); }); own = 2; n++; await wait(20); over = true; }');
});
test('patterns, blocks, arrows, methods and a missing semicolon', () => {
  assert.equal(twice('const f = async () => { for (const q of l) { let [a, { b: c = 1 }] = q\n go(() => a + c); await 0; [a] = [2]; ({ c } = x); } };'), 'const f = async () => { for (const q of l) { let [a, { b: c = 1 }] = q; a = a; c = c;\n go(() => a + c); await 0; [a] = [2]; ({ c } = x); } };');
  assert.equal(twice('const o = { async run(g) { let k; on(() => k); await g; k = 1; } };'), 'const o = { async run(g) { let k; k = k; on(() => k); await g; k = 1; } };');
});
test('everything else is left alone', () => {
  for (const js of ['function f() { let a = 1; g(() => a); a = 2; }', 'async function f() { const a = 1; let b = 2; g(() => a + b); await 0; }', 'async function f() { let b = 2; b = 3; await 0; return b; }', 'async function f() { for (let i = 0; i < 3; i++) { g(() => i); await 0; } }', 'let a = 1; a = 2; const f = async () => a;']) assert.equal(twice(js), js);
});
test('the helper inside a scene that waits itself is looked at once', () => {
  assert.equal(twice('async function f() { const h = async () => { let a = 0; g(() => a); await 0; a = 1; }; await h(); }'), 'async function f() { const h = async () => { let a = 0; a = a; g(() => a); await 0; a = 1; }; await h(); }');
});
