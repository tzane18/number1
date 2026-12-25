// An independent look at a finished program: is there anything left in it that the engine of Safari could believe, although it is only true for
// the moment? (See twice.mjs for the flaw.) This one does not go by names, it works out what every single word stands for. Every build ends with it.
//   node tools/doubts.mjs <files>
// It leaves out the parameters of a function, and `this` in them: they are made by a part of the function that never waits, and the engine is right
// about those.
import { parse } from 'acorn';

const isNode = v => v && typeof v === 'object' && typeof v.type === 'string', isFn = n => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
const kids = n => { const l = []; for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const q of v) if (isNode(q)) l.push(q); } else if (isNode(v)) l.push(v); } return l; };

/** every place of a waiting function that the engine could still be wrong about, in words */
export function doubts(js) {
  const scopes = [], words = [], open = (up, fn, node, kind) => { const s = { up, fn, node, kind, made: new Map() }; scopes.push(s); return s; };
  const make = (s, name, at) => { if (!s.made.has(name)) s.made.set(name, { name, at, writes: [], lent: false }); }, home = s => { while (s.kind !== 'body' && s.kind !== 'program') s = s.up; return s; };
  /** a pattern: makes names, or writes to names that exist */
  const pattern = (p, s, into, fn) => {
    if (!p) return; if (p.type === 'Identifier') { if (into) make(into, p.name, p.start); else words.push({ name: p.name, s, fn, at: p.start, write: true }); }
    else if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') pattern(q.argument, s, into, fn); else { if (q.computed) walk(q.key, s, fn); pattern(q.value, s, into, fn); } }
    else if (p.type === 'ArrayPattern') p.elements.forEach(q => pattern(q, s, into, fn)); else if (p.type === 'AssignmentPattern') { pattern(p.left, s, into, fn); walk(p.right, s, fn); } else if (p.type === 'RestElement') pattern(p.argument, s, into, fn); else walk(p, s, fn);
  };
  const body = (n, s, fn) => { for (const q of n) walk(q, s, fn); };
  function walk(n, s, fn) {
    if (!n) return; const t = n.type;
    if (isFn(n)) {
      if (t === 'FunctionDeclaration' && n.id) make(s, n.id.name, n.id.start); let o = s; if (t === 'FunctionExpression' && n.id) { o = open(s, n, n, 'name'); make(o, n.id.name, n.id.start); }
      const p = open(o, n, n, 'params'); n.params.forEach(q => pattern(q, p, p, n)); if (n.body.type === 'BlockStatement') { const b = open(p, n, n.body, 'body'); body(n.body.body, b, n); } else walk(n.body, open(p, n, n.body, 'body'), n); return;
    }
    if (t === 'ClassDeclaration' || t === 'ClassExpression') {
      if (t === 'ClassDeclaration' && n.id) make(s, n.id.name, n.id.start); const c = open(s, fn, n, 'class'); if (n.id) make(c, n.id.name, n.id.start); walk(n.superClass, c, fn); for (const m of n.body.body) if (m.key?.type === 'PrivateIdentifier') make(c, '#' + m.key.name, m.key.start);
      for (const m of n.body.body) { if (m.computed) walk(m.key, c, fn); if (m.type === 'StaticBlock') body(m.body, open(c, m, m, 'body'), m); else walk(m.value, open(c, m, m, 'body'), m); } return; // what a class holds is worked out later, by itself
    }
    if (t === 'Identifier' || t === 'PrivateIdentifier') { words.push({ name: (t === 'Identifier' ? '' : '#') + n.name, s, fn, at: n.start }); return; }
    if (t === 'VariableDeclaration') { for (const d of n.declarations) { pattern(d.id, s, n.kind === 'var' ? home(s) : s, fn); walk(d.init, s, fn); } return; }
    if (t === 'BlockStatement') { body(n.body, open(s, fn, n, 'block'), fn); return; }
    if (t === 'ForStatement') { const h = open(s, fn, n, 'head'); walk(n.init, h, fn); walk(n.test, h, fn); walk(n.update, h, fn); walk(n.body, h, fn); return; }
    if (t === 'ForOfStatement' || t === 'ForInStatement') { walk(n.right, s, fn); const h = open(s, fn, n, 'head'); if (n.left.type === 'VariableDeclaration') walk(n.left, h, fn); else pattern(n.left, h, null, fn); walk(n.body, h, fn); return; }
    if (t === 'SwitchStatement') { walk(n.discriminant, s, fn); const b = open(s, fn, n, 'switch'); for (const c of n.cases) { walk(c.test, b, fn); body(c.consequent, b, fn); } return; }
    if (t === 'CatchClause') { const c = open(s, fn, n, 'catch'); pattern(n.param, c, c, fn); walk(n.body, c, fn); return; }
    if (t === 'AssignmentExpression') { pattern(n.left, s, null, fn); walk(n.right, s, fn); return; }
    if (t === 'UpdateExpression') { pattern(n.argument, s, null, fn); return; }
    if (t === 'MemberExpression') { walk(n.object, s, fn); if (n.computed || n.property.type === 'PrivateIdentifier') walk(n.property, s, fn); return; }
    if (t === 'Property') { if (n.computed) walk(n.key, s, fn); walk(n.value, s, fn); return; }
    if (t === 'LabeledStatement') return walk(n.body, s, fn); if (t === 'BreakStatement' || t === 'ContinueStatement' || t === 'MetaProperty' || t === 'ExportAllDeclaration') return;
    if (t === 'ImportDeclaration') { n.specifiers.forEach(q => make(s, q.local.name, q.start)); return; } if (t === 'ExportNamedDeclaration') { walk(n.declaration, s, fn); if (!n.source) n.specifiers.forEach(q => walk(q.local, s, fn)); return; }
    for (const k of kids(n)) walk(k, s, fn);
  }
  const tree = parse(js, { ecmaVersion: 'latest', sourceType: 'module' }); body(tree.body, open(null, null, tree, 'program'), null);
  for (const w of words) { let s = w.s; while (s && !s.made.has(w.name)) s = s.up; if (!s) continue; const m = s.made.get(w.name); if (w.fn !== s.fn) m.lent = true; if (w.write) m.writes.push(w); }

  // where does it wait, where does it call something: not counting the functions inside. (Of a class only the head belongs to the function around it)
  const first = (n, is) => { let at = Infinity; (function look(q) { if (q !== n && isFn(q)) return; if (is(q)) at = Math.min(at, q.start); (q.type === 'ClassBody' ? q.body.filter(m => m.computed).map(m => m.key) : kids(q)).forEach(look); })(n); return at; };
  const waits = q => q.type === 'AwaitExpression' || q.type === 'YieldExpression' || (q.type === 'ForOfStatement' && q.await), calls = q => q.type === 'CallExpression' || q.type === 'NewExpression' || q.type === 'TaggedTemplateExpression';
  // the blocks that are entered twice:  l: for (let t = 0; ; t = 1) { if (t === 0) continue l; … }   (functions of the block may already stand before the `if`)
  const twice = new Set(); (function look(n) {
    if (n.type === 'LabeledStatement' && n.body.type === 'ForStatement') {
      const f = n.body, d = f.init?.type === 'VariableDeclaration' && f.init.declarations[0], u = f.update, b = f.body.type === 'BlockStatement' ? f.body.body : [], i = b.findIndex(q => q.type === 'IfStatement'), j = b[i];
      if (d && d.init?.raw === '0' && !f.test && u?.type === 'AssignmentExpression' && u.left.name === d.id.name && u.right.raw === '1' && j && b.slice(0, i).every(q => q.type === 'FunctionDeclaration' || (q.type === 'VariableDeclaration' && q.declarations.every(w => w.init && isFn(w.init))))
        && j.consequent.type === 'ContinueStatement' && j.consequent.label?.name === n.label.name && !j.alternate && j.test.type === 'BinaryExpression' && j.test.operator === '===' && [j.test.left, j.test.right].some(q => q.name === d.id.name) && [j.test.left, j.test.right].some(q => q.raw === '0')) twice.add(f.body);
    }
    kids(n).forEach(look);
  })(tree);

  // what a block writes to in any case, whatever happens: only along parts that are always worked out
  const always = { ExpressionStatement: ['expression'], SequenceExpression: ['expressions'], AssignmentExpression: ['left', 'right'], UpdateExpression: ['argument'], VariableDeclaration: ['declarations'], VariableDeclarator: ['init'], IfStatement: ['test'], ForStatement: ['init'], ReturnStatement: ['argument'], ThrowStatement: ['argument'], SwitchStatement: ['discriminant'], LogicalExpression: ['left'], ConditionalExpression: ['test'], BinaryExpression: ['left', 'right'], UnaryExpression: ['argument'], AwaitExpression: ['argument'] };
  const surely = b => { const at = new Set(), look = q => { if (!q || (q.type === 'AssignmentExpression' && /^(&&|\|\||\?\?)=$/.test(q.operator))) return; if (q.type === 'Identifier') at.add(q.start); for (const k of always[q.type] ?? []) [q[k]].flat().forEach(look); }; b.body.forEach(look); return at; };

  const out = [], seen = { waiting: 0, scopes: 0, words: 0, twice: twice.size }, line = at => 'line ' + js.slice(0, at).split('\n').length + ': ' + js.slice(at, at + 90).split('\n')[0];
  for (const s of scopes) {
    if (!s.fn || !(s.fn.async || s.fn.generator) || s.kind === 'params' || s.kind === 'name') continue; if (s.kind === 'body') seen.waiting++; const lent = [...s.made.values()].filter(m => m.lent); if (!lent.length) continue; const at = first(s.node, waits); if (at === Infinity) continue;
    seen.scopes++; if (!twice.has(s.node)) { out.push(`${s.kind} with ${lent.map(m => m.name).slice(0, 6).join(', ')} is entered once, ${line(s.node.start)}`); continue; } const call = Math.min(at, first(s.node, calls)), sure = surely(s.node);
    for (const m of lent) if (m.writes.length) { seen.words++; if (!m.writes.some(w => w.fn === s.fn && w.at < call && sure.has(w.at))) out.push(`${m.name} is written once at the beginning, ${line(m.at)}`); }
  }
  const top = first(tree, waits); if (top < Infinity) out.push('the program itself waits, outside of any function, ' + line(top));
  // `this` of a waiting method, lent to a little function
  (function look(n) {
    if (isFn(n) && n.type !== 'ArrowFunctionExpression' && (n.async || n.generator) && first(n.body, waits) < Infinity) (function mine(q, lent) { if (q.type === 'ThisExpression' || q.type === 'Super') { if (lent) out.push('`this` is lent to a little function, ' + line(q.start)); return; } if ((isFn(q) && q.type !== 'ArrowFunctionExpression') || q.type === 'ClassBody') return; kids(q).forEach(k => mine(k, lent || q.type === 'ArrowFunctionExpression')); })(n.body, false);
    kids(n).forEach(look);
  })(tree);
  return Object.assign(out, { seen });
}
if (process.argv[1]?.endsWith('doubts.mjs')) { const { readFile } = await import('node:fs/promises'); for (const f of process.argv.slice(2)) { const d = doubts(await readFile(f, 'utf8')); console.log(f.split('/').slice(-4).join('/'), JSON.stringify(d.seen), 'doubts', d.length); d.slice(0, 14).forEach(q => console.log('   ', q.slice(0, 260))); } }
