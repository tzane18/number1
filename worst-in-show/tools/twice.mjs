// A flaw in the engine of Safari, which every browser on an iPhone has to use, and the way around it.
//
// A long scene is one function that waits again and again:
//
//   for (const p of players) {                     // everybody has a turn
//     let over = false; await wait(5);             // while it waits, the engine throws the code of the scene away. It is made again when the scene goes on
//     loop(() => { if (!over) dance(p); });        // a little function that runs in every step, so it soon gets a fast version of its own
//     await wait(20); over = true;
//   }
//
// The fast version is built on what the engine has noticed: "there has only ever been one `p`", "nobody has ever changed `over`". Should
// that change, the fast version is thrown away. But the notes belong to the code of the scene, and when that is made again there is a
// new, empty set of them, while the turn that is going on still has the old one. What happens afterwards is written down in the new
// one, and nobody tells the fast version. So now and then a phone goes on dancing, and in the next turn it still dances with the
// player of the first. (Seen in WebKitGTK 2.52.6, in a whole show and in programs of ten lines. It takes code that is five seconds old,
// no matter how short the single pauses are, and a clean up of the memory while the scene waits.)
//
// The engine only believes in "only one" as long as it is true. So the build lets it see a second one, right at the beginning, while the
// notes are still the right ones: every block that waits, and whose variables are used by a little function, is entered twice, the first
// time only to leave at once, and what is changed later is written twice where the block begins. Nobody else notices anything. (With one
// exception: a little function that reads a variable before its line was reached finds `undefined`, where it used to end with an error.)
//
// What it can not do it refuses, and then the build stops. And when everything is built, tools/doubts.mjs looks at the finished program,
// without knowing anything about this file.
import { readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { dirname, sep } from 'node:path';
import { transform } from 'esbuild';
import { parse } from 'acorn';

const isNode = v => v && typeof v === 'object' && typeof v.type === 'string';
const isFn = n => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
const isLoop = n => n.type === 'ForStatement' || n.type === 'ForOfStatement' || n.type === 'ForInStatement' || n.type === 'WhileStatement' || n.type === 'DoWhileStatement';
/** what a node is made of, in the order of the text. `{ a }` is one word for two things, and counts once */
const parts = n => { if (n.parts) return n.parts; const l = []; for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const q of v) if (isNode(q)) l.push(q); } else if (isNode(v)) l.push(v); } l.sort((a, b) => a.start - b.start || b.end - a.end); let at = -1; return (n.parts = l.filter(q => q.start >= at && (at = q.end))); };
/** the names that a pattern on the left side makes or writes to */
const names = (p, out = []) => {
  if (!p) return out; if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => names(q.value ?? q.argument, out)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => names(q, out));
  else if (p.type === 'AssignmentPattern') names(p.left, out); else if (p.type === 'RestElement') names(p.argument, out); return out;
};
const kept = (key, f) => n => { const m = (n.kept ??= {}); return m[key] ?? (m[key] = f(n)); };
const union = (n, f) => { const s = new Set(); for (const k of parts(n)) for (const q of f(k)) s.add(q); return s; };
/** every name that is mentioned in it (names of properties are none) */
const all = kept('all', n => { if (n.type === 'Identifier') return new Set([n.name]); const s = union(n, all); if ((n.type === 'MemberExpression' && !n.computed) || ((n.type === 'Property' || n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && !n.computed && !n.shorthand)) { const own = n.type === 'MemberExpression' ? n.object : n.value; return own ? all(own) : new Set(); } return s; });
/** every name that a function inside of it mentions */
const shared = kept('shared', n => (isFn(n) || n.type === 'ClassBody' ? all(n) : union(n, shared)));
/** every name that is written to in it, apart from where it is made */
const written = kept('written', n => { const s = union(n, written); if (n.type === 'AssignmentExpression') names(n.left).forEach(q => s.add(q)); else if (n.type === 'UpdateExpression') names(n.argument).forEach(q => s.add(q)); else if ((n.type === 'ForOfStatement' || n.type === 'ForInStatement') && n.left.type !== 'VariableDeclaration') names(n.left).forEach(q => s.add(q)); return s; });
/** does it wait, itself and not in a function of its own? */
const waits = kept('waits', n => n.type === 'AwaitExpression' || n.type === 'YieldExpression' || (n.type === 'ForOfStatement' && n.await) || parts(n).some(k => !isFn(k) && waits(k)));
/** every name that is made in it with `var`, by itself and not by a function inside */
const vars = kept('vars', n => { const s = new Set(n.type === 'VariableDeclaration' && n.kind === 'var' ? n.declarations.flatMap(d => names(d.id)) : []); for (const k of parts(n)) if (!isFn(k)) for (const q of vars(k)) s.add(q); return s; });
/** the parts in which `this` is still the same: not in functions of its own, and of a class only in the names that are worked out */
const around = n => parts(n).flatMap(k => (isFn(k) && k.type !== 'ArrowFunctionExpression' ? [] : k.type === 'ClassBody' ? k.body.filter(m => m.computed).map(m => m.key) : [k]));
/** does it use `this`? */
const mine = kept('mine', n => n.type === 'ThisExpression' || n.type === 'Super' || around(n).some(k => mine(k)));
/** does an arrow function inside of it use it? */
const lent = kept('lent', n => (n.type === 'ArrowFunctionExpression' ? mine(n) : around(n).some(k => lent(k))));

/** what is known outside of any function */
const bare = { wait: false, brk: null, con: null, me: false, lends: false };

/** The same program, in which the engine can not believe anything of a waiting function that is only true for the moment. */
export function twice(js) {
  let labels = 0; const where = n => 'line ' + js.slice(0, n.start).split('\n').length + ': ' + js.slice(n.start, n.start + 80).split('\n')[0], no = (why, n) => { throw new Error(`twice: ${why}, ${where(n)}`); };
  const text = (n, c) => { let out = '', at = n.start; for (const k of parts(n)) { out += js.slice(at, k.start) + show(k, c); at = k.end; } return out + js.slice(at, n.end); };

  /** The statements of a block that has to be entered twice. `copies` are the names of the head of the loop around it: each turn gets its own */
  function doubled(list, inside, c, copies, last, me) {
    const own = list.flatMap(s => (s.type === 'VariableDeclaration' && s.kind === 'let' ? [s] : [])), hoist = own.filter(s => s.declarations.some(d => names(d.id).some(q => shared(inside).has(q) && written(inside).has(q)))), up = hoist.flatMap(s => s.declarations.flatMap(d => names(d.id)));
    for (const s of list) if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && shared(inside).has(s.id.name) && written(inside).has(s.id.name)) no('a function or a class that is given another value later, make it with let', s);
    const d = { ...c, brk: c.brk && { ...c.brk, crossed: true }, con: c.con && { ...c.con, crossed: true }, hoist: new Set(hoist) }; const l = '__l' + ++labels;
    let body = '', at = list.length ? list[0].start : 0; for (const s of list) { body += js.slice(at, s.start) + show(s, d); at = s.end; }
    return `${l}: for (let __turn = 0${copies.length ? `, __kept = [${copies.join(', ')}]` : ''}; ; __turn = 1) { if (__turn === 0) continue ${l};${me ? ' const __me = this;' : ''}${copies.map((q, i) => ` let ${q} = __kept[${i}];`).join('')}${up.length ? ` let ${up.join(', ')}; ${up.map(q => q + ' = ').join('')}void 0;` : ''}\n${body}\n${last} }`;
  }
  /** what a list of statements makes by itself */
  const makes = list => list.flatMap(s => (s.type === 'VariableDeclaration' && s.kind !== 'var' ? s.declarations.flatMap(d => names(d.id)) : (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id ? [s.id.name] : []));

  function show(n, c) {
    if (isFn(n)) {
      const arrow = n.type === 'ArrowFunctionExpression', in0 = { wait: !!(n.async || n.generator), brk: null, con: null, me: arrow ? c.me || !!c.lends : false, lends: false };
      if (!in0.wait || n.body.type !== 'BlockStatement' || !waits(n.body)) return text(n, in0);
      for (const q of vars(n.body)) if (shared(n.body).has(q)) no('a function uses `' + q + '`, which is made with var, make it with let', n);
      const me = !arrow && lent(n.body), ours = makes(n.body.body).filter(q => shared(n.body).has(q)); if (!me && !ours.length) return text(n, in0);
      // (an async generator that says `return` takes a step longer than one that just ends)
      let out = '', at = n.start; for (const k of parts(n)) { out += js.slice(at, k.start) + (k === n.body ? `{ ${doubled(n.body.body, n.body, { ...in0, lends: me }, [], n.async && n.generator ? 'break;' : 'return;', me)} }` : show(k, in0)); at = k.end; } return out + js.slice(at, n.end);
    }
    if (n.type === 'ClassBody') { let out = '', at = n.start; for (const m of n.body) for (const k of parts(m)) { out += js.slice(at, k.start) + show(k, m.computed && k === m.key ? c : bare); at = k.end; } return out + js.slice(at, n.end); }
    if (n.type === 'ThisExpression') return c.me ? '__me' : js.slice(n.start, n.end);
    if (n.type === 'Super' && c.me) no('super in an arrow function of a method that waits', n);
    if ((n.type === 'ClassDeclaration' || n.type === 'ClassExpression') && waits(n)) no('the head of a class waits, wait first and make the class then', n);
    if (!c.wait) return text(n, c);
    if (n.type === 'BreakStatement' && !n.label && c.brk?.crossed) return `break ${(c.brk.node.label1 ??= '__l' + ++labels)};`;
    if (n.type === 'ContinueStatement' && !n.label && c.con?.crossed) return `continue ${(c.con.node.label1 ??= '__l' + ++labels)};`;
    // made at the beginning of the block already: here it only gets its value
    if (n.type === 'VariableDeclaration' && c.hoist?.has(n)) return `;(${n.declarations.map(d => show(d.id, c) + ' = ' + (d.init ? '(' + show(d.init, c) + ')' : 'void 0')).join(', ')});`;
    if (n.type === 'SwitchStatement') {
      const l = n.cases.flatMap(q => q.consequent); if (waits(n) && makes(l).some(q => shared(n).has(q))) no('a case of a switch needs braces of its own', n);
      const out = text(n, { ...c, brk: { node: n, crossed: false } }); return (n.label1 ? n.label1 + ': ' : '') + out;
    }
    if (n.type === 'CatchClause' && n.param && waits(n.body) && names(n.param).some(q => shared(n.body).has(q))) no('what was caught is used by a function', n);
    if (n.type === 'LabeledStatement' && isLoop(n.body)) { n.body.label1 = n.label.name; n.body.named = true; } // it has a name already: esbuild does not like two
    if (isLoop(n)) {
      const head = n.type === 'ForStatement' ? n.init : n.left, made = head?.type === 'VariableDeclaration' && head.kind !== 'var' ? head.declarations.flatMap(d => names(d.id)) : [], list = n.body.type === 'BlockStatement' ? n.body.body : [n.body];
      const held = waits(n) ? made.filter(q => shared(n).has(q)) : [], copies = held.filter(q => !makes(list).includes(q)), own = waits(n.body) && makes(list).some(q => shared(n.body).has(q)), t = { ...c, brk: { node: n, crossed: false }, con: { node: n, crossed: false }, hoist: null };
      if (copies.some(q => written(n.body).has(q))) no('the head of a loop makes something that its body changes and a function uses, make it before the loop', n);
      if (parts(n).some(k => k !== n.body && held.some(q => shared(k).has(q)))) no('a function in the head of a loop', n);
      let out = '', at = n.start; for (const k of parts(n)) { out += js.slice(at, k.start) + (k === n.body ? (copies.length || own ? `{ ${doubled(list, n.body, t, copies, 'break;')} }` : show(k, t)) : show(k, { ...c, hoist: null })); at = k.end; }
      return (n.label1 && !n.named ? n.label1 + ': ' : '') + out + js.slice(at, n.end);
    }
    if (n.type === 'BlockStatement') { const b = { ...c, hoist: null }; return waits(n) && makes(n.body).some(q => shared(n).has(q)) ? `{ ${doubled(n.body, n, b, [], 'break;')} }` : text(n, b); }
    return text(n, c);
  }
  const tree = parse(js, { ecmaVersion: 'latest', sourceType: 'module' }), taken = /\b__(?:turn|kept|me|l\d+)\b/.exec(js);
  if (taken) throw new Error(`twice: ${taken[0]} is a name that only it may use`); if (waits(tree)) no('a file that waits outside of any function', tree.body.find(waits));
  return show(tree, bare);
}

/** Nobody can wait without one of these words. (The star takes a few files too many along, which does no harm.) */
export const WAITS = /\b(?:async|await|yield)\b|\*\s*\w+\s*\(/;
/** For the build of the pages: every file of ours in which somebody waits goes through it, the libraries do not. (Should one of them ever need it: it is plain JavaScript already, so `twice` is enough.) */
export const twiceIn = (dir, tsconfigRaw, dev) => ({
  name: 'twice', setup(b) {
    const home = realpathSync(dir) + sep; // esbuild says where a file really is, even if the folder is only a link
    b.onLoad({ filter: /\.ts$/ }, async f => {
      if (!f.path.startsWith(home) || f.path.endsWith('.d.ts')) return; const ts = await readFile(f.path, 'utf8'); if (!WAITS.test(ts)) return;
      const { code } = await transform(ts, { loader: 'ts', target: 'esnext', tsconfigRaw, sourcefile: f.path, sourcemap: dev ? 'inline' : false });
      try { return { contents: twice(code), loader: 'js', resolveDir: dirname(f.path) }; } catch (e) { e.message += ` in ${f.path} (look for the text, the line is the one of the translated file)`; throw e; }
    });
  },
});
