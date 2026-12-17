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
    out.push({ san, reason: ex.generic ? 'A quiet move: no capture or check yet, but it prepares what follows (see “The idea”).' : ex.reasons.slice(0, 2).join(' '), more: ex.reasons.slice(2), reply });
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
  pin: 'A piece is pinned: it cannot move without exposing something more valuable. Attack it.',
  skewer: 'A valuable piece is lined up in front of another. Attack along that line.',
  discoveredAttack: 'Move one piece to unleash the attack of the piece behind it.',
  deflection: 'A defender is overloaded. Can you lure it away?',
  attraction: 'Can you drag a piece (often the king) onto a bad square?',
  defensiveMove: 'You are under threat. Find the move that holds everything together.',
  kingsideAttack: 'Their king is exposed. Bring pieces to the attack with checks.',
  quietMove: 'The key move is not a check or capture. Look for the quiet killer.',
  trappedPiece: 'An enemy piece has no safe squares. Can you win it?',
  smotheredMate: 'A knight check with the king boxed in by its own pieces.',
  doubleCheck: 'Two pieces give check at once: the king must move.',
  advancedPawn: 'A pawn is close to promotion. Push it with tempo.',
  pawnEndgame: 'King and pawns: opposition and key squares decide.',
  rookEndgame: 'Rook endgame: activity and cutting off the king matter most.',
};
export function hintFor(themes = []) {
  for (const t of ['mateIn1', 'smotheredMate', 'doubleCheck', 'pin', 'skewer', 'discoveredAttack', 'deflection', 'attraction', 'trappedPiece', 'quietMove', 'kingsideAttack', 'defensiveMove', 'pawnEndgame', 'rookEndgame', 'advancedPawn', 'mateIn2', 'mateIn3', 'backRank', 'mate', 'fork', 'hangingPiece', 'sacrifice', 'defense', 'promotion', 'capture', 'winMaterial', 'check', 'endgame', 'opening']) if (themes.includes(t)) return THEME_HINT[t];
  return 'Look at checks, captures and threats, in that order.';
}

// ───────────────────────── line comparison: "why is X better than Y?" ─────────────────────────
// Plays the engine's best line and the line that follows your move to the same depth, then compares concrete features
// of the two resulting positions (material, loose pieces, king cover, development, activity, structure).
const HOME = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };
const pts = n => `${n} point${n === 1 ? '' : 's'}`;
function matOf(g, c) { let t = 0; for (const p of piecesOf(g, c)) t += p.type === 'k' ? 0 : VAL[p.type]; return t; }
function looseOf(g, c) {
  const them = other(c);
  return piecesOf(g, c).filter(p => p.type !== 'k' && p.type !== 'p' && g.isAttacked(p.square, them) &&
    (!g.isAttacked(p.square, c) || Math.min(...g.attackers(p.square, them).map(a => VAL[g.get(a).type])) < VAL[p.type]));
}
function shieldOf(g, c) {
  const k = piecesOf(g, c).find(p => p.type === 'k'); if (!k) return 0;
  const f = fileOf(k.square), r = rankOf(k.square), dir = c === 'w' ? 1 : -1;
  let n = 0;
  for (let df = -1; df <= 1; df++) for (let dr = 1; dr <= 2; dr++) { const s = sq(f + df, r + dr * dir); const p = s && g.get(s); if (p && p.type === 'p' && p.color === c) n++; }
  return n;
}
function devOf(g, c) {
  let n = 0;
  for (const p of piecesOf(g, c)) if ((p.type === 'n' && !HOME[c].n.includes(p.square)) || (p.type === 'b' && !HOME[c].b.includes(p.square))) n++;
  return n;
}
function mobOf(g, c) {
  try { const f = g.fen().split(' '); f[1] = c; f[3] = '-'; return new Chess(f.join(' ')).moves().length; } catch { return null; }
}
function structOf(g, c) {
  const pawns = piecesOf(g, c).filter(p => p.type === 'p'); const files = {};
  for (const p of pawns) files[fileOf(p.square)] = (files[fileOf(p.square)] || 0) + 1;
  let doubled = 0, isolated = 0;
  for (const [f, n] of Object.entries(files)) { if (n > 1) doubled += n - 1; if (!files[+f - 1] && !files[+f + 1]) isolated += n; }
  return { doubled, isolated };
}
const pairOf = (g, c) => piecesOf(g, c).filter(p => p.type === 'b').length >= 2;
function feat(g, c) { return { mat: matOf(g, c) - matOf(g, other(c)), loose: looseOf(g, c), looseOpp: looseOf(g, other(c)), shield: shieldOf(g, c), shieldOpp: shieldOf(g, other(c)), dev: devOf(g, c), mob: mobOf(g, c), mobOpp: mobOf(g, other(c)), st: structOf(g, c), stOpp: structOf(g, other(c)), pair: pairOf(g, c), pairOpp: pairOf(g, other(c)), check: g.inCheck() }; }

function playLine(fen, pv, maxPly) {
  const g = new Chess(fen), sans = [];
  for (const u of pv.slice(0, maxPly)) { try { sans.push(g.move(uciObj(u)).san); } catch { break; } }
  return { g, sans };
}
export function lineText(fen, sans) {
  const parts = fen.split(' '); let n = +parts[5] || 1, white = parts[1] === 'w', out = [];
  sans.forEach((s, i) => { if (white) out.push(`${n}.${s}`); else out.push(i === 0 ? `${n}…${s}` : s); if (!white) n++; white = !white; });
  return out.join(' ');
}

/** bestPv / playedPv: UCI arrays starting with the move in question. Returns { bestText, playedText, points: [strings] }. */
export function compareLines(fen, bestPv, playedPv) {
  const me = fen.split(' ')[1];
  let n = Math.min(bestPv.length, playedPv.length, 5);
  if (n >= 2 && n % 2) n--;
  const A = playLine(fen, bestPv, n), B = playLine(fen, playedPv, n);
  const bestText = lineText(fen, playLine(fen, bestPv, 5).sans), playedText = lineText(fen, playLine(fen, playedPv, 5).sans);
  const fa = feat(A.g, me), fb = feat(B.g, me);
  const out = [];
  const add = (t, w) => out.push({ t, w });
  const mf = m => m === 0 ? 'material is level' : m > 0 ? `you are ${pts(m)} up` : `you are ${pts(-m)} down`;
  if (fa.mat - fb.mat >= 1) add(`Counting the captures along these lines, ${mf(fa.mat)} in the best line, but only ${fb.mat === 0 ? 'level' : fb.mat > 0 ? pts(fb.mat) + ' up' : pts(-fb.mat) + ' down'} after your move.`, 90 + (fa.mat - fb.mat));
  const newLoose = fb.loose.filter(p => !fa.loose.some(q => q.square === p.square));
  if (newLoose.length && fa.mat - fb.mat < 3) add(`After your move your ${NAME[newLoose[0].type]} on ${newLoose[0].square} ends up attacked without enough protection.`, 70);
  const oppLoose = fa.looseOpp.filter(p => !fb.looseOpp.some(q => q.square === p.square));
  if (oppLoose.length) add(`The best line leaves their ${NAME[oppLoose[0].type]} on ${oppLoose[0].square} in trouble.`, 62);
  if (fa.shield - fb.shield >= 2) add('Your king stays safer in the best line: more pawns stay in front of it.', 55);
  if (fb.shieldOpp - fa.shieldOpp >= 2) add('The best line exposes the enemy king by removing the pawns around it.', 52);
  if (fa.dev - fb.dev >= 1) add('The best line brings more of your pieces into the game.', 38);
  if (fa.mob != null && fb.mob != null && fa.mob - fb.mob >= 6) add(`Your pieces have more room in the best line (${fa.mob} possible moves vs ${fb.mob}).`, 34);
  if (fa.mob != null && fb.mob != null && fa.mobOpp != null && fb.mobOpp - fa.mobOpp >= 7) add('The best line cramps your opponent: they have far fewer useful moves.', 33);
  if (fb.st.doubled > fa.st.doubled) add('Your move leads to doubled pawns, a long-term weakness.', 30);
  if (fb.st.isolated > fa.st.isolated) add('Your move leaves an isolated pawn that is hard to defend.', 28);
  if (fa.pair && !fb.pair) add('The best line keeps your bishop pair, which is a lasting advantage.', 26);
  if (fa.pairOpp === false && fb.pairOpp) add('The best line takes away their bishop pair.', 24);
  out.sort((x, y) => y.w - x.w);
  return { bestText, playedText, points: out.slice(0, 3).map(o => o.t) };
}

/** What a puzzle solution achieves in the end (mate or net material), as a sentence. */
export function lineOutcome(fen, moves) {
  const me = fen.split(' ')[1];
  const g = new Chess(fen); const before = matOf(g, me) - matOf(g, other(me));
  for (const u of moves) { try { g.move(uciObj(u)); } catch { break; } }
  if (g.isCheckmate()) return 'The line ends in checkmate.';
  const d = (matOf(g, me) - matOf(g, other(me))) - before;
  if (d >= 1) return `By the end of the line you have won ${pts(d)} of material.`;
  return 'The line leaves you with a winning position even though material is level, because of the threats you keep.';
}

/** Why a wrong puzzle move fails. replyPv = engine's best reply line after the wrong move (UCI), replyScore = {kind,val} for the side that replies. */
export function explainWrongMove(fenBefore, wrongUci, replyPv, replyScore, themes = []) {
  const me = fenBefore.split(' ')[1];
  const g = new Chess(fenBefore);
  let wrong;
  try { wrong = g.move(uciObj(wrongUci)); } catch { return ''; }
  const base = matOf(new Chess(fenBefore), me) - matOf(new Chess(fenBefore), other(me));
  const fenAfter = g.fen();
  const parts = [];
  if (!replyPv?.length) return `${wrong.san} doesn't work here. Look for a forcing move: a check, a capture, or a threat.`;
  const line = playLine(fenBefore, [wrongUci, ...replyPv], 4);
  const reply = line.sans[1];
  const lost = base - (matOf(line.g, me) - matOf(line.g, other(me)));
  const mated = replyScore && replyScore.kind === 'mate' && replyScore.val > 0;
  // describe the opponent's reply from your point of view
  let desc = '';
  if (reply) {
    try {
      const h = new Chess(fenAfter); const mv = h.move(reply);
      const was = new Chess(fenAfter);
      if (mv.captured) {
        const prot = was.isAttacked(mv.to, me);
        desc = `taking your ${NAME[mv.captured]}${prot ? '' : ', which was left unprotected'}`;
        if (h.isCheck?.() || h.inCheck()) desc += ' with check';
      } else if (h.isCheckmate()) desc = 'delivering checkmate';
      else if (h.inCheck()) desc = 'with check';
      else {
        const rex = explainSan(fenAfter, reply);
        if (rex.top >= 55 && rex.reasons[0]) desc = '— ' + rex.reasons[0].charAt(0).toLowerCase() + rex.reasons[0].slice(1).replace(/\.$/, '');
      }
    } catch { /* ignore */ }
  }
  if (mated) parts.push(`<b>${wrong.san}</b> allows <b>${reply}</b> and a forced checkmate against you.`);
  else if (lost >= 1) parts.push(`<b>${wrong.san}</b> loses material. Your opponent replies <b>${reply}</b>${desc ? ', ' + desc : ''}, and along the line you end up ${pts(lost)} worse off.`);
  else {
    const cp = replyScore?.kind === 'cp' ? replyScore.val : 0;
    if (cp >= 150) parts.push(`<b>${wrong.san}</b> gives your opponent a strong reply: <b>${reply}</b>${desc ? ', ' + desc : ''}. You end up in a clearly worse position.`);
    else parts.push(`<b>${wrong.san}</b> doesn't lose anything by force, but it misses the point of the puzzle: the winning idea needs a more forcing move. ${hintFor(themes)}`);
  }
  const lt = lineText(fenBefore, line.sans);
  parts.push(`<span class="muted">Likely continuation: <span class="mono">${lt}</span></span>`);
  return parts.join(' ');
}
