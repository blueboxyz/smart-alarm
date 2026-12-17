// Validates every step of the course data against chess.js.
import { Chess } from '../vendor/chess.js';
import { UNITS } from '../js/course-data.js';
let bad = 0, n = 0;
const fail = (l, i, m) => { bad++; console.log(`✗ ${l.id}#${i + 1}: ${m}`); };
for (const u of UNITS) for (const l of u.lessons) l.steps.forEach((s, i) => {
  n++;
  const rows = f => f && f.split(' ')[0].split('/').length === 8;
  if (s.fen && !rows(s.fen)) fail(l, i, 'bad fen');
  if (s.t === 'quiz' && (s.a == null || s.a >= s.o.length)) fail(l, i, 'quiz index');
  if (s.t === 'move') {
    let g; try { g = new Chess(s.fen); } catch (e) { return fail(l, i, 'load ' + e.message); }
    for (const a of (s.accept || [s.line[0]])) { try { new Chess(s.fen).move({ from: a.slice(0, 2), to: a.slice(2, 4), promotion: a[4] }); } catch { fail(l, i, 'illegal accept ' + a); } }
    s.line.forEach((u, k) => { try { g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { fail(l, i, 'illegal line move ' + u); } });
    if (/mate/i.test(s.q + s.why) && /#/.test(s.why || '') && !g.isCheckmate()) fail(l, i, 'expected mate: ' + g.fen());
    if (/mate|#/.test(s.q) && !/Defend|Fool/.test(s.q) && s.line.length === 1) { /* informational */ }
  }
  if (s.t === 'moves') {
    let g; try { g = new Chess(s.fen); } catch (e) { return fail(l, i, 'load ' + e.message); }
    const p = g.get(s.from); if (!p) return fail(l, i, 'no piece on ' + s.from);
    const t = g.moves({ square: s.from, verbose: true }).map(m => m.to);
    console.log(`  ${l.id}#${i + 1} ${s.from}: ${t.length} targets ${t.join(',')}`);
  }
  if (s.t === 'tap') for (const a of s.ans) if (!/^[a-h][1-8]$/.test(a)) fail(l, i, 'bad square');
});
console.log(n, 'steps,', bad, 'problems');
