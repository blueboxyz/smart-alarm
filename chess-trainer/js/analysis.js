// Full-game analysis in the style of chess.com / lichess: per-move win-chance loss, classification, accuracy, themes.
import { Chess } from '../vendor/chess.js';
import { toCp, winPct, MATE_CP } from './engine.js';
import { matchOpening, loadBook } from './openings.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const mat = (g, c) => { let t = 0; for (const row of g.board()) for (const s of row) if (s && s.color === c) t += VAL[s.type]; return t; };
const nonPawn = g => { let t = 0; for (const row of g.board()) for (const s of row) if (s && s.type !== 'p' && s.type !== 'k') t += VAL[s.type]; return t; };

export const CLASSES = {
  brilliant:  { label: 'Brilliant',  sym: '!!', color: '#26c2a3', rank: 9 },
  great:      { label: 'Great',      sym: '!',  color: '#5b8bb9', rank: 8 },
  best:       { label: 'Best',       sym: '★',  color: '#7fb069', rank: 7 },
  excellent:  { label: 'Excellent',  sym: '✓',  color: '#8fbf6a', rank: 6 },
  good:       { label: 'Good',       sym: '●',  color: '#a3b18a', rank: 5 },
  book:       { label: 'Book',       sym: '📖', color: '#a88b6a', rank: 5 },
  inaccuracy: { label: 'Inaccuracy', sym: '?!', color: '#e6b84c', rank: 3 },
  mistake:    { label: 'Mistake',    sym: '?',  color: '#e6873c', rank: 2 },
  miss:       { label: 'Miss',       sym: '✗',  color: '#e0674f', rank: 2 },
  blunder:    { label: 'Blunder',    sym: '??', color: '#d1403a', rank: 1 },
  forced:     { label: 'Forced',     sym: '□',  color: '#8a8a8a', rank: 6 },
};
const BAD = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);
export const isFlawed = c => BAD.has(c);

export const accuracyOf = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
const PERF = [[30, 300], [45, 450], [55, 650], [65, 850], [72, 1050], [78, 1250], [84, 1500], [88, 1750], [92, 2000], [95, 2300], [98, 2650], [100, 2900]];
export function perfRating(acc) {
  if (acc <= PERF[0][0]) return PERF[0][1];
  for (let i = 1; i < PERF.length; i++) if (acc <= PERF[i][0]) { const [a, r] = PERF[i - 1], [b, s] = PERF[i]; return Math.round((r + (s - r) * (acc - a) / (b - a)) / 10) * 10; }
  return 2900;
}

export function fmtEval(cp, mate) {
  if (mate != null) return (mate > 0 ? '+M' : '-M') + Math.abs(mate);
  const v = cp / 100; return (v > 0 ? '+' : '') + v.toFixed(1);
}
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const sanOf = (fen, u) => { try { return new Chess(fen).move(uciObj(u)).san; } catch { return u; } };

export function replay(game) {
  const g = new Chess(game.startFen);
  const fens = [g.fen()], sans = [], ucis = [];
  for (const m of game.moves) {
    const r = g.move(m.uci ? uciObj(m.uci) : m.san);
    sans.push(r.san); ucis.push(r.from + r.to + (r.promotion || ''));
    fens.push(g.fen());
  }
  return { fens, sans, ucis, finalGame: g };
}

function normLine(l) {
  return { u: l.pv[0], c: toCp(l.score), m: l.score.kind === 'mate' ? l.score.val : null, pv: l.pv.slice(0, 5) };
}

export async function analyzeGame(engine, game, { depth = 12, onProgress, shouldCancel } = {}) {
  await loadBook();
  const { fens, sans, ucis } = replay(game);
  const n = ucis.length;
  const positions = [];
  for (let i = 0; i <= n; i++) {
    if (shouldCancel?.()) return null;
    const g = new Chess(fens[i]);
    if (g.isCheckmate()) positions.push({ lines: [], mated: true });
    else if (g.isGameOver()) positions.push({ lines: [], drawn: true });
    else {
      const r = await engine.go(fens[i], { depth, multipv: 2, keep: true });
      positions.push({ lines: r.lines.map(normLine) });
    }
    onProgress?.((i + 1) / (n + 1));
  }
  return buildAnalysis(game, positions, depth);
}

const topCp = p => p.mated ? -MATE_CP : p.drawn ? 0 : p.lines[0].c;   // side-to-move POV

export function buildAnalysis(game, positions, depth) {
  const { fens, sans, ucis } = replay(game);
  const n = ucis.length;
  const book = matchOpening(sans);
  const moves = [];
  const evalsWhite = fens.map((f, i) => { const c = topCp(positions[i]); return f.split(' ')[1] === 'w' ? c : -c; });
  for (let i = 0; i < n; i++) {
    const pos = positions[i], g = new Chess(fens[i]);
    const mover = g.turn(), opp = mover === 'w' ? 'b' : 'w';
    const played = ucis[i];
    const legalCount = g.moves().length;
    const best = pos.lines[0];
    const second = pos.lines[1];
    const cpBest = best.c;
    let cpAfter;
    if (played === best.u) cpAfter = cpBest;
    else if (second && played === second.u) cpAfter = second.c;
    else cpAfter = -topCp(positions[i + 1]);
    cpAfter = Math.min(cpAfter, cpBest);
    const wBest = winPct(cpBest), wAfter = winPct(cpAfter);
    const loss = Math.max(0, wBest - wAfter);
    const wSecond = second ? winPct(second.c) : null;

    // material bookkeeping: after the move and the opponent's best reply
    const m1 = new Chess(fens[i]); const mv = m1.move(uciObj(played));
    const before = mat(g, mover) - mat(g, opp);
    let afterReply = before, replySan = null, replyCaptured = null, replyUci = null;
    const nextLine = positions[i + 1]?.lines?.[0];
    if (nextLine) {
      replyUci = nextLine.u;
      try { const r = m1.move(uciObj(nextLine.u)); replySan = r.san; replyCaptured = r.captured || null; afterReply = mat(m1, mover) - mat(m1, opp); } catch { /* ignore */ }
    }
    const afterMove = (() => { const t = new Chess(fens[i + 1]); return mat(t, mover) - mat(t, opp); })();

    let cls;
    if (i < book.bookPlies && loss < 8) cls = 'book';
    else if (legalCount === 1) cls = 'forced';
    else if (loss >= 20) cls = 'blunder';
    else if (loss >= 10) cls = 'mistake';
    else if (loss >= 5) cls = 'inaccuracy';
    else if (loss >= 2) cls = 'good';
    else if (played === best.u || loss < 0.6) cls = 'best';
    else cls = 'excellent';
    if (cls === 'excellent' && loss < 1) cls = 'excellent';

    const prev = moves[i - 1];
    // --- Brilliant: a sound move that gives up real material (judged along the engine line, 5 plies) ---
    const lineForPlayed = played === best.u ? best.pv : (second && played === second.u ? second.pv : [played, ...(positions[i + 1]?.lines?.[0]?.pv || [])]);
    const sacNet = (() => {
      const k = lineForPlayed.length >= 5 ? 5 : lineForPlayed.length >= 3 ? 3 : 0;
      if (!k) return 0;
      const t = new Chess(fens[i]);
      try { for (let j = 0; j < k; j++) t.move(uciObj(lineForPlayed[j])); } catch { return 0; }
      return before - (mat(t, mover) - mat(t, opp));
    })();
    const isRecapture = !!(mv.captured && i > 0 && ucis[i - 1].slice(2, 4) === played.slice(2, 4));
    const mateSoon = best.m != null && Math.abs(best.m) <= 1;
    if ((cls === 'best' || cls === 'excellent') && legalCount > 1) {
      if (sacNet >= 2 && loss <= 2 && wAfter >= 45 && wBest <= (sacNet >= 8 ? 100 : 90) && !isRecapture && !mateSoon) cls = 'brilliant';
      else if (played === best.u && wSecond != null && wBest - wSecond >= 16 && wBest <= 88 && wBest >= 10 && !isRecapture && !mateSoon) cls = 'great';
    }
    if ((cls === 'mistake' || cls === 'blunder' || cls === 'inaccuracy') && prev && BAD.has(prev.cls) && prev.loss >= 10 && cpBest >= 150 && loss >= 8) cls = 'miss';

    const offBook = book.exit && book.exit.ply === i ? { alts: book.exit.alts, name: book.exit.name } : null;
    const phase = i < 20 ? 'opening' : nonPawn(g) <= 14 ? 'endgame' : 'middlegame';
    const bestSan = sanOf(fens[i], best.u);
    const bestMove = (() => { try { return new Chess(fens[i]).move(uciObj(best.u)); } catch { return {}; } })();

    // ---- tags & explanation
    const tags = [];
    let why = '';
    const lost = before - afterReply;
    const oppMates = cpAfter <= -MATE_CP + 20;
    const hadMate = cpBest >= MATE_CP - 20;
    if (isFlawed(cls)) {
      if (hadMate) { tags.push('mate'); why = `You had a forced mate (${fmtEval(cpBest, best.m)}) with ${bestSan}.`; }
      else if (oppMates) { tags.push('mate'); why = `This allows a forced mate${replySan ? ' starting with ' + replySan : ''}.`; }
      else if (lost >= 2 && replyCaptured) { tags.push('hanging'); why = `${replySan} wins your ${NAME[replyCaptured]}${lost >= 3 ? '' : ' for free'}. Check what your move leaves undefended.`; }
      else if ((bestMove.captured || bestMove.san?.includes('+')) && cpBest - cpAfter >= 150) { tags.push('tactic'); why = `${bestSan} was a strong ${bestMove.captured ? 'capture' : 'check'} that you missed.`; }
      else if (wBest >= 75 && wAfter < 65) { tags.push('conversion'); why = `You were clearly better, and this lets the advantage slip. ${bestSan} kept control.`; }
      else if (wBest <= 38) { tags.push('defense'); why = `In a tough position, ${bestSan} was the most resilient defense.`; }
      else { tags.push('positional'); why = `${bestSan} was more accurate.`; }
    }
    const lossTxt = `${Math.round(loss)}% win chance`;
    let text;
    switch (cls) {
      case 'brilliant': text = `Brilliant! ${sans[i]} gives up material, but the position justifies it.`; break;
      case 'great': text = `Great move. ${sans[i]} was the only move that held everything together.`; break;
      case 'best': text = `${sans[i]} is the best move.`; break;
      case 'excellent': text = `${sans[i]} is excellent. Practically as good as the best.`; break;
      case 'good': text = `${sans[i]} is fine. ${bestSan} was slightly stronger.`; break;
      case 'book': text = `${sans[i]} is a known opening move${book.names[i] ? ' (' + book.names[i] + ')' : ''}.`; break;
      case 'forced': text = `${sans[i]} was the only legal move.`; break;
      case 'miss': text = `A missed chance. ${why}`; break;
      default: text = `${sans[i]} ${cls === 'blunder' ? 'is a blunder' : cls === 'mistake' ? 'is a mistake' : 'is an inaccuracy'} (-${lossTxt}). ${why}`;
    }
    if (offBook) {
      const alts = offBook.alts.filter(a => a !== sans[i]);
      text += alts.length ? ` You left the opening book here${offBook.name ? ' (' + offBook.name + ')' : ''}. Theory continues with ${alts.slice(0, 3).join(', ')}.` : ` You left the opening book here${offBook.name ? ' (' + offBook.name + ')' : ''}; theory runs out at this point.`;
    }
    moves.push({ offBook, cls, loss: +loss.toFixed(1), best: best.u, bestSan, cpBest, cpAfter, wBest: +wBest.toFixed(1), wAfter: +wAfter.toFixed(1), mover, phase, tags, text, replySan, book: cls === 'book' ? (book.names[i] || '') : '', second: second ? { u: second.u, c: second.c, w: +wSecond.toFixed(1) } : null });
  }
  // accuracy and counts per side
  const acc = {}, counts = { w: {}, b: {} }, perf = {};
  for (const side of ['w', 'b']) {
    const mine = moves.filter(m => m.mover === side);
    const accs = mine.map(m => accuracyOf(m.loss));
    acc[side] = mine.length ? +(accs.reduce((a, b) => a + b, 0) / mine.length).toFixed(1) : 100;
    perf[side] = perfRating(acc[side]);
    for (const k of Object.keys(CLASSES)) counts[side][k] = mine.filter(m => m.cls === k).length;
  }
  return {
    v: 1, depth, positions, moves, acc, perf, counts, evalsWhite, opening: book.opening || null, eco: book.eco || null, bookPlies: book.bookPlies, exit: book.exit || null,
    summary: summarize(moves),
  };
}

function summarize(moves) { // per side: flawed moves
  return moves.filter(m => isFlawed(m.cls)).length;
}

/** Key moments: the biggest swings, for the "critical moments" list. */
export function criticalMoments(analysis, max = 6) {
  return analysis.moves.map((m, i) => ({ i, ...m })).filter(m => isFlawed(m.cls)).sort((a, b) => b.loss - a.loss).slice(0, max).sort((a, b) => a.i - b.i);
}
