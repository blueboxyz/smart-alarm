// Plain-English reasons for why a move is good. Uses rules of chess only (no engine): captures, forks, pins, threats, defence, development...
import { Chess } from '../vendor/chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const an = t => (t === 'n' || t === 'q' && false ? 'a ' : 'a ') + NAME[t];
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const other = c => (c === 'w' ? 'b' : 'w');
const piecesOf = (g, color) => g.board().flat().filter(p => p && p.color === color);
const fileOf = sq => sq.charCodeAt(0) - 97, rankOf = sq => +sq[1];
const sq = (f, r) => (f < 0 || f > 7 || r < 1 || r > 8) ? null : String.fromCharCode(97 + f) + r;

function rayTargets(g, from, type, us) {
  // sliders: find first and second piece along each ray
  const dirs = [];
  if (type === 'r' || type === 'q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  if (type === 'b' || type === 'q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  const out = [];
  for (const [df, dr] of dirs) {
    let f = fileOf(from) + df, r = rankOf(from) + dr, first = null;
    while (sq(f, r)) {
      const p = g.get(sq(f, r));
      if (p) {
        if (p.color === us) break;
        if (!first) first = { ...p, sq: sq(f, r) };
        else { out.push([first, { ...p, sq: sq(f, r) }]); break; }
      }
      f += df; r += dr;
    }
  }
  return out;
}

/** Why is `uci` a good move in `fen`? Returns { reasons: [...] } (best first). opts.mate = forced mate length (moves) if known. */
export function explainMove(fen, uci, opts = {}) {
  const before = new Chess(fen), g = new Chess(fen);
  const us = g.turn(), them = other(us);
  let mv;
  try { mv = g.move(uciObj(uci)); } catch { return { reasons: [] }; }
  const reasons = [];
  const push = (t, w = 5) => reasons.push({ t, w });
  const fullmove = +fen.split(' ')[5] || 1;
  const nonPawn = [...piecesOf(before, 'w'), ...piecesOf(before, 'b')].filter(p => p.type !== 'p' && p.type !== 'k').reduce((a, p) => a + VAL[p.type], 0);

  if (g.isCheckmate()) { push('It delivers checkmate. The king is attacked and has no escape.', 100); return finish(reasons); }
  if (opts.mate) push(`It starts a forced checkmate in ${opts.mate}. Every reply loses to mate.`, 95);

  // captures
  if (mv.captured) {
    const defended = before.isAttacked(mv.to, them);
    if (mv.flags.includes('e')) push('Captures en passant.', 30);
    else if (!defended) push(`Wins ${an(mv.captured)} for free. It was undefended.`, 90);
    else if (VAL[mv.captured] > VAL[mv.piece]) push(`Captures ${an(mv.captured)} with ${an(mv.piece)}, which is a good trade for you (${VAL[mv.captured]} points for ${VAL[mv.piece]}).`, 80);
    else if (VAL[mv.captured] === VAL[mv.piece]) push(`Trades ${an(mv.piece)} for ${an(mv.captured)}. Trading when it helps your plan simplifies the position.`, 35);
    else push(`Captures ${an(mv.captured)}.`, 25);
  }
  if (mv.promotion) push(`Promotes the pawn to ${an(mv.promotion)}. This is usually decisive.`, 85);
  if (mv.flags.includes('k') || mv.flags.includes('q')) push('Castles: the king gets safe and the rook joins the game.', 45);

  // attacks created by this move
  const pairs = pos => {
    const s = new Set();
    for (const p of piecesOf(pos, them)) for (const a of pos.attackers(p.square, us)) s.add(a + '>' + p.square);
    return s;
  };
  const prev = pairs(before), now = pairs(g);
  const fresh = [...now].filter(x => !prev.has(x)).map(x => x.split('>')).filter(([f, t]) => g.get(t) && g.get(t).type !== 'k');
  const worthIt = ([f, t]) => { const tp = g.get(t), ap = g.get(f); return !g.isAttacked(t, them) || VAL[tp.type] > VAL[ap.type]; };
  const mine = fresh.filter(([f]) => f === mv.to).filter(worthIt).filter(([, t]) => VAL[g.get(t).type] >= 3);
  const minePawn = fresh.filter(([f]) => f === mv.to).filter(worthIt).filter(([, t]) => VAL[g.get(t).type] < 3);
  const kingChecked = g.inCheck();
  if (mine.length >= 2 || (mine.length === 1 && kingChecked)) {
    const names = mine.map(([, t]) => `${NAME[g.get(t).type]} on ${t}`);
    push(`${kingChecked ? 'A fork: it checks the king and also attacks' : 'A fork: the ' + NAME[mv.piece] + ' attacks both'} the ${names.join(' and the ')}. They can only save one.`, 88);
  } else if (mine.length === 1 || (!mine.length && minePawn.length === 1 && !kingChecked)) {
    if (!mine.length) mine.push(minePawn[0]);
    const [, t] = mine[0]; const tp = g.get(t);
    push(`Threatens to win the ${NAME[tp.type]} on ${t}${g.isAttacked(t, them) ? '' : ', which is undefended'}.`, 60);
  }
  const disc = fresh.filter(([f]) => f !== mv.to).filter(worthIt);
  if (disc.length) { const [f, t] = disc[0]; push(`Uncovers an attack: the ${NAME[g.get(f).type]} on ${f} now hits the ${NAME[g.get(t).type]} on ${t}.`, 58); }

  // pins and skewers by the moved slider
  if ('brq'.includes(mv.piece)) {
    for (const [a, b] of rayTargets(g, mv.to, mv.piece, us)) {
      if (b.type === 'k' && a.type !== 'k' && VAL[a.type] <= VAL[mv.piece] + 8) { push(`Pins the ${NAME[a.type]} on ${a.sq} against the king. It cannot move without exposing the king.`, 70); break; }
      if (VAL[b.type] > VAL[a.type] && VAL[a.type] >= 1 && b.type !== 'k') { push(`Pins the ${NAME[a.type]} on ${a.sq} to the more valuable ${NAME[b.type]} behind it.`, 62); break; }
      if (a.type === 'k') { /* skewer through the king */ }
      if (VAL[a.type] > VAL[b.type] && VAL[b.type] >= 3 && a.type !== 'p' && (a.type === 'k' ? true : VAL[a.type] >= 5)) { push(`A skewer: once the ${NAME[a.type]} on ${a.sq} moves away, the ${NAME[b.type]} on ${b.sq} is lost.`, 72); break; }
    }
  }

  if (kingChecked && !reasons.some(r => r.w >= 85)) {
    const direct = g.attackers(piecesOf(g, them).find(p => p.type === 'k').square, us).includes(mv.to);
    push(direct ? 'Gives check, forcing a reply.' : `A discovered check: moving the ${NAME[mv.piece]} unleashes the piece behind it.`, direct ? 40 : 75);
  }

  // defence: did this move solve a problem?
  const hanging = pos => piecesOf(pos, us).filter(p => p.type !== 'k' && pos.isAttacked(p.square, them) && (!pos.isAttacked(p.square, us) || Math.min(...pos.attackers(p.square, them).map(a => VAL[pos.get(a).type])) < VAL[p.type]));
  const hb = hanging(before), ha = hanging(g);
  if (hb.length > ha.length) {
    const saved = hb.find(p => !ha.some(q => q.square === p.square) || p.square === mv.from);
    if (saved) {
      if (saved.square === mv.from) push(`Moves the ${NAME[saved.type]} out of danger. It was under attack.`, 66);
      else if (mv.captured) push('Removes the piece that was threatening you.', 50);
      else push(`Defends the ${NAME[saved.type]} on ${saved.square}, which was under attack.`, 64);
    }
  }
  if (before.inCheck()) push('Gets out of check.', 20);

  // plans
  const backRank = us === 'w' ? 1 : 8;
  if (fullmove <= 12 && (mv.piece === 'n' || mv.piece === 'b') && rankOf(mv.from) === backRank && !mv.captured) push(`Develops the ${NAME[mv.piece]}: it moves off the back rank toward the action. Developing quickly is a key opening principle.`, 40);
  if (fullmove <= 8 && mv.piece === 'p' && ['e4', 'd4', 'e5', 'd5', 'c4', 'c5'].includes(mv.to)) push('Claims space in the center, which gives your pieces room.', 38);
  if (mv.piece === 'r') {
    const f = mv.to[0];
    const pawns = [...piecesOf(g, 'w'), ...piecesOf(g, 'b')].filter(p => p.type === 'p' && p.square[0] === f);
    const mineP = pawns.filter(p => p.color === us);
    if (!pawns.length) push('Puts the rook on an open file (no pawns), where it controls the whole column.', 42);
    else if (!mineP.length) push('Puts the rook on a half-open file, pressuring their pawns.', 36);
    else if (rankOf(mv.to) === (us === 'w' ? 7 : 2)) push('Rook on the seventh rank: it attacks pawns and traps the king.', 44);
  }
  if (mv.piece === 'k' && nonPawn <= 14 && !mv.flags.includes('k') && !mv.flags.includes('q')) push('Activates the king. In the endgame the king is a strong fighting piece.', 40);
  if (mv.piece === 'p' && nonPawn <= 20) {
    const f = fileOf(mv.to), r = rankOf(mv.to), dir = us === 'w' ? 1 : -1;
    const passed = !piecesOf(g, them).some(p => p.type === 'p' && Math.abs(fileOf(p.square) - f) <= 1 && (rankOf(p.square) - r) * dir > 0);
    if (passed) push('Pushes a passed pawn (nothing can block or capture it by pawns), closer to promotion.', 46);
  }
  if (mv.piece === 'q' && fullmove <= 5 && !mv.captured) { /* early queen: not praised */ }

  if (!reasons.length) {
    const mob = (pos, sqr) => pos.moves({ square: sqr, verbose: true }).length;
    const before2 = mob(before, mv.from);
    const flipped = g.fen().split(' '); flipped[1] = us; flipped[3] = '-';
    let after2 = before2;
    try { after2 = mob(new Chess(flipped.join(' ')), mv.to); } catch { /* ignore */ }
    if (after2 >= before2 + 3) push(`Activates the ${NAME[mv.piece]}: it controls more squares from ${mv.to}.`, 20);
    else push('A quiet, solid move: it improves your position without creating weaknesses.', 5);
  }
  return finish(reasons);
}
function finish(reasons) {
  reasons.sort((a, b) => b.w - a.w);
  return { reasons: reasons.slice(0, 3).map(r => r.t), generic: !reasons.length || reasons[0].w <= 20, top: reasons[0]?.w || 0 };
}
export function explainSan(fen, san, opts) {
  try { const g = new Chess(fen); const m = g.move(san); return explainMove(fen, m.from + m.to + (m.promotion || ''), opts); } catch { return { reasons: [], generic: true, top: 0 }; }
}

/** Explain a whole puzzle solution: the solver's moves with reasons. */
export function explainLine(fen, moves, themes = [], maxSolverMoves = 3) {
  const mt = themes.find(t => /^mateIn\d$/.test(t)); const mateN = mt ? +mt.slice(6) : 0;
  const g = new Chess(fen), out = [];
  const total = Math.ceil(moves.length / 2);
  for (let i = 0; i < moves.length; i += 2) {
    const mateIn = total - i / 2;
    const fenNow = g.fen();
    const isLast = i >= moves.length - 1;
    const left = mateN ? mateN - i / 2 : 0;
    const ex = explainMove(fenNow, moves[i], { mate: left >= 2 ? left : 0 });
    let san;
    try { san = g.move(uciObj(moves[i])).san; } catch { break; }
    let reply = '';
    if (i + 1 < moves.length) { try { const r = g.move(uciObj(moves[i + 1])); reply = r.san; } catch { /* end */ } }
    out.push({ san, reason: ex.reasons.slice(0, 2).join(' '), more: ex.reasons.slice(2), reply });
    if (out.length >= maxSolverMoves) break;
  }
  return out;
}

export const THEME_HINT = {
  fork: 'Look for one piece that can attack two things at once.',
  hangingPiece: 'One of their pieces is undefended. Can you take it safely?',
  capture: 'There is a capture that wins something. Check what each capture leaves behind.',
  winMaterial: 'There is a way to win material by force. Check captures and threats first.',
  sacrifice: 'Giving something up now pays off a few moves later. Look at forcing moves.',
  mate: 'Can you force checkmate? Start with every check.',
  backRank: 'Their king has no escape squares. Look for a check on the back rank.',
  mateIn1: 'There is a checkmate in one move. Check every check.',
  mateIn2: 'Checkmate in two. Look for a forcing first move.',
  mateIn3: 'Checkmate in three. Forcing moves only: checks first.',
  defense: 'Your opponent is threatening something. What is it, and how do you stop it?',
  check: 'A check may be the key: it limits their replies.',
  promotion: 'A pawn is close to promoting. Can you help it through?',
  endgame: 'Endgame: activate your king and think about which pawn matters.',
  opening: 'Look for a tactic that punishes an opening slip.',
};
export function hintFor(themes = []) {
  for (const t of ['mateIn1', 'mateIn2', 'mateIn3', 'backRank', 'mate', 'fork', 'hangingPiece', 'sacrifice', 'defense', 'promotion', 'capture', 'winMaterial', 'check', 'endgame', 'opening']) if (themes.includes(t)) return THEME_HINT[t];
  return 'Look at checks, captures and threats, in that order.';
}
