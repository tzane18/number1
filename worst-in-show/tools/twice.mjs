// A flaw in the engine of Safari, which every browser on an iPhone has to use, and the way around it.
//
// A long scene is one function that waits again and again:   let over = false; loop(() => { if (!over) dance(); }); await wait(20); over = true;
// While it waits, the engine throws its compiled form away. When the scene goes on, it runs in a new one, and what that writes is not
// announced to the fast version of the little function in the loop, which was built on the belief that `over` never changes. So now and
// then a phone goes on dancing. (WebKitGTK 2.52.6: the camera of Plughole ignored the elephant in about two of five shows.)
// The engine only believes that of a variable that has been written once. So the build writes each of them once more, right
// where it is made. That changes nothing for anybody else.
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { transform } from 'esbuild';
import { parse } from 'acorn';

const isNode = v => v && typeof v === 'object' && typeof v.type === 'string';
const kids = function* (n) { for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const q of v) if (isNode(q)) yield q; } else if (isNode(v)) yield v; } };
const isFn = n => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
/** the names that a pattern on the left side writes to */
const names = (p, out = []) => {
  if (!p) return out; if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => names(q.value ?? q.argument, out)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => names(q, out));
  else if (p.type === 'AssignmentPattern') names(p.left, out); else if (p.type === 'RestElement') names(p.argument, out); return out;
};

/** The same program, in which every variable that a waiting function shares with its little helpers, and changes later, is written twice where it is made. */
export function twice(js) {
  const add = [];
  (function walk(n) { if (isFn(n) && (n.async || n.generator)) look(n); for (const k of kids(n)) walk(k); })(parse(js, { ecmaVersion: 'latest', sourceType: 'module' }));
  function look(fn) {
    const made = [], written = new Set(), shared = new Set();
    (function walk(n, inner, list) {
      if (n.type === 'AssignmentExpression') names(n.left).forEach(q => written.add(q)); else if (n.type === 'UpdateExpression') names(n.argument).forEach(q => written.add(q)); else if ((n.type === 'ForOfStatement' || n.type === 'ForInStatement') && n.left.type !== 'VariableDeclaration') names(n.left).forEach(q => written.add(q));
      if (inner && n.type === 'Identifier') shared.add(n.name);
      if (!inner && list && n.type === 'VariableDeclaration' && n.kind === 'let') made.push([n.end, js[n.end - 1] === ';', n.declarations.flatMap(d => names(d.id))]);
      const lists = n.type === 'BlockStatement' || n.type === 'SwitchCase'; for (const k of kids(n)) walk(k, inner || isFn(k), lists);
    })(fn.body, false, false);
    for (const [at, closed, l] of made) { const q = l.filter(x => written.has(x) && shared.has(x)); if (q.length) add.push([at, (closed ? ' ' : '; ') + q.map(x => `${x} = ${x};`).join(' ')]); }
  }
  // a function inside another one is looked at twice, but its variables belong to it alone
  let out = js; for (const [at, text] of add.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + text + out.slice(at); return out;
}

/** for the build: every file of ours goes through it, the libraries do not */
export const twiceIn = (dir, tsconfigRaw, dev) => ({
  name: 'twice', setup(b) {
    b.onLoad({ filter: /\.ts$/ }, async f => {
      if (!f.path.startsWith(dir) || f.path.endsWith('.d.ts')) return; const ts = await readFile(f.path, 'utf8'); if (!/\basync\b|\bfunction\s*\*|\*\s*\w+\s*\(/.test(ts)) return;
      const { code } = await transform(ts, { loader: 'ts', target: 'esnext', tsconfigRaw, sourcefile: f.path, sourcemap: dev ? 'inline' : false });
      return { contents: twice(code), loader: 'js', resolveDir: dirname(f.path) };
    });
  },
});
