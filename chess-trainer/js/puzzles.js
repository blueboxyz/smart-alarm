// Puzzle trainer: adaptive rating, theme filters, spaced repetition (Leitner boxes) and puzzles from your own mistakes.
import { Chess } from '../vendor/chess.js';
import { load, save } from './store.js';
import { interactiveBoard, $, h, esc, ready, toast } from './ui-util.js';
import { mascot } from './mascot.js';
import { sfx, moveSound } from './sound.js';
import { applyResult } from './rating.js';
import { AREAS } from './training.js';
import { isFlawed } from './analysis.js';
import { explainLine, hintFor, explainWrongMove, lineOutcome, explainMove, lineText } from './explain.js';
import { getAnalysisEngine, toCp } from './engine.js';

let BANK = null;
export async function bank() { if (!BANK) BANK = await (await fetch('data/puzzles.json')).json(); return BANK; }

const DAYS = [0.01, 1, 3, 7, 16, 35];            // Leitner intervals in days (box 0 = ~15 min)
const dayMs = 86400000;
const applyUci = (fen, u) => { const g = new Chess(fen); g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return g.fen(); };
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const THEME_LABEL = {
  all: 'All themes', fork: 'Forks', hangingPiece: 'Hanging pieces', capture: 'Captures', winMaterial: 'Win material', sacrifice: 'Sacrifices',
  mate: 'Checkmate', backRank: 'Back-rank mates', mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', defense: 'Defense',
  check: 'Checks', opening: 'Opening tactics', endgame: 'Endgame', middlegame: 'Middlegame', promotion: 'Promotion',
  pin: 'Pins', skewer: 'Skewers', discoveredAttack: 'Discovered attacks', deflection: 'Deflection', attraction: 'Attraction', defensiveMove: 'Defensive moves',
  kingsideAttack: 'Kingside attack', quietMove: 'Quiet moves', trappedPiece: 'Trapped pieces', advancedPawn: 'Advanced pawns', pawnEndgame: 'Pawn endgames', rookEndgame: 'Rook endgames',
  smotheredMate: 'Smothered mate', doubleCheck: 'Double check', clearance: 'Clearance', exposedKing: 'Exposed king', interference: 'Interference', zugzwang: 'Zugzwang',
};

/** Add your own flawed moves from an analyzed game as spaced-repetition puzzles. */
export function addMistakePuzzles(game) {
  const st = load(), a = game.analysis; if (!a?.moves) return 0;
  const me = game.color === 'white' ? 'w' : 'b';
  const fens = [];
  { const c = new Chess(game.startFen); fens.push(c.fen()); for (const m of game.moves) { c.move(m.san); fens.push(c.fen()); } }
  let added = 0;
  a.moves.forEach((m, i) => {
    if (m.mover !== me || !['mistake', 'blunder', 'miss'].includes(m.cls) || m.cpBest > 9000 && false) return;
    const id = `own-${game.id}-${i}`;
    if (st.puzzle.srs[id]) return;
    const accept = [m.best];
    if (m.second && Math.abs(m.second.w - m.wBest) <= 3) accept.push(m.second.u);
    st.puzzle.srs[id] = { id, kind: 'own', fen: fens[i], moves: [m.best], accept, themes: m.tags, side: me, rating: 0, due: Date.now(), box: 0, note: `From your game vs ${game.opponent?.name || 'a bot'}, move ${Math.floor(i / 2) + 1}.`, san: m.bestSan };
    added++;
  });
  save();
  return added;
}

export class Runner {
  constructor(el, { onResult, onProgress } = {}) {
    this.game = new Chess();
    this.ctl = interactiveBoard(el, this.game, { side: null, onMove: (f, t, p) => this.attempt(f, t, p) });
    this.onResult = onResult; this.onProgress = onProgress;
    this.puz = null;
  }
  load(p) {
    this.puz = p; this.step = 0; this.failed = false; this.hinted = 0; this.done = false;
    this.game.load(p.fen);
    const side = this.game.turn();
    this.ctl.board.setFlipped(side === 'b');
    this.ctl.board.setArrows([]); this.ctl.board.setMark('hint', null); this.ctl.board.setBadges({});
    this.ctl.sync(false);
    this.ctl.setSide(side);
    this.onProgress?.({ type: 'start', side });
  }
  attempt(from, to, promo) {
    if (this.done) return;
    const uci = from + to + (promo || '');
    const p = this.puz, expected = p.moves[this.step];
    const probe = new Chess(this.game.fen());
    let r; try { r = probe.move({ from, to, promotion: promo }); } catch { return; }
    const last = this.step === p.moves.length - 1;
    const ok = uci === expected || (this.step === 0 && p.accept?.includes(uci)) || (last && probe.isCheckmate());
    if (!ok) {
      this.failed = true; sfx.bad();
      this.ctl.board.setBadges({ [to]: { text: '✗', color: '#d1403a' } });
      setTimeout(() => this.ctl.board.setBadges({}), 900);
      this.onProgress?.({ type: 'wrong', san: r.san, uci, fen: this.game.fen() });
      if (this.onResult && !this.reported) { this.reported = true; this.onResult({ kind: 'fail', puzzle: p }); }
      return;
    }
    this.game.move({ from, to, promotion: promo });
    this.ctl.board.setArrows([]); this.ctl.board.setMark('hint', null);
    moveSound(r.san);
    this.step++; this.ctl.sync();
    if (this.step >= p.moves.length || this.game.isGameOver()) return this.finish();
    this.ctl.setSide(null);
    this.onProgress?.({ type: 'good' });
    setTimeout(() => {
      const m = this.game.move(uciObj(p.moves[this.step]));
      moveSound(m.san);
      this.step++; this.ctl.sync();
      if (this.step >= p.moves.length) return this.finish();
      this.ctl.setSide(this.game.turn());
      this.onProgress?.({ type: 'continue' });
    }, 450);
  }
  finish() {
    this.done = true; this.ctl.setSide(null); sfx.good();
    const clean = !this.failed && !this.hinted;
    this.onProgress?.({ type: 'solved', clean });
    this.onResult?.({ kind: 'solved', clean, puzzle: this.puz, failed: this.failed });
  }
  hint() {
    if (this.done) return;
    this.hinted++;
    const u = this.puz.moves[this.step];
    if (this.hinted === 1) { this.onProgress?.({ type: 'hint', text: hintFor(this.puz.themes) }); return; }
    if (this.hinted === 2) this.ctl.board.setMark('hint', [u.slice(0, 2)]);
    else this.ctl.board.setArrows([{ from: u.slice(0, 2), to: u.slice(2, 4), color: '#7fb069' }]);
  }
  reveal() {
    this.failed = true; this.done = true; this.reported = true;
    const u = this.puz.moves[this.step];
    this.ctl.board.setArrows([{ from: u.slice(0, 2), to: u.slice(2, 4), color: '#7fb069' }]);
    this.ctl.setSide(null);
    return u;
  }
  destroy() { this.ctl.board.destroy(); }
}

/** The idea behind a quiet-looking best move: what it prepares two plies later (uses the stored line or a quick engine search). */
export async function ideaBlock(p) {
  try {
    const first = explainMove(p.fen, p.moves[0]);
    if (!first.generic && p.moves.length < 3) return '';
    let line = p.moves.length >= 3 ? p.moves : null;
    if (!line) { const r = await getAnalysisEngine().go(p.fen, { depth: 12, multipv: 1, keep: true }); line = r.lines[0]?.pv?.slice(0, 5) || [p.moves[0]]; }
    if (line.length < 3) return '';
    const g = new Chess(p.fen); const m1 = g.move(uciObj(line[0])); const fenAfter1 = g.fen();
    const r1 = g.move(uciObj(line[1])); const fenBefore2 = g.fen();
    const ex2 = explainMove(fenBefore2, line[2]);
    const m2 = new Chess(fenBefore2).move(uciObj(line[2]));
    const lineTxt = lineText(p.fen, playSans(p.fen, line.slice(0, 5)));
    let why = ex2.generic ? '' : (ex2.reasons[0] || '');
    // what does the first move defend / unblock?
    const hint = first.generic ? ' It looks quiet, but it prepares the follow-up.' : '';
    return `<div class="why"><b>The idea</b><div class="why-step"><b>${esc(m1.san)}</b> is played to set up <b>${esc(m2.san)}</b> after ${esc(r1.san)}.${hint} ${esc(why)}</div><div class="why-step muted">Line: <span class="mono">${esc(lineTxt)}</span></div></div>`;
  } catch (e) { return ''; }
}
const playSans = (fen, ucis) => { const g = new Chess(fen), out = []; for (const u of ucis) { try { out.push(g.move(uciObj(u)).san); } catch { break; } } return out; };

/** "Why it works" explanation block for a puzzle (HTML). */
export const whyBlock = p => {
  try {
    const steps = explainLine(p.fen, p.moves, p.themes || []);
    if (!steps.length) return '';
    let out = ''; try { out = lineOutcome(p.fen, p.moves); } catch { /* ignore */ }
    return `<div class="why"><b>Why it works</b>${steps.map(st => `<div class="why-step"><b>${esc(st.san)}</b> ${esc(st.reason)}${st.reply ? ` <span class="muted">Then ${esc(st.reply)}.</span>` : ''}</div>`).join('')}${out ? `<div class="why-step muted">${esc(out)}</div>` : ''}</div>`;
  } catch (e) { return ''; }
};

// ---------- the Puzzles page ----------
export async function mountPuzzles(root, params) {
  await ready();
  const data = await bank();
  const st = load();
  let mode = params.get('mode') || 'train';       // train | review
  let theme = params.get('theme') || 'all';
  root.innerHTML = `
  <div class="game-layout">
    <div class="board-col"><div class="board-wrap"><div id="pboard"></div></div></div>
    <aside class="side panel">
      <div class="puz-top">
        <div><div class="muted small">Puzzle rating</div><div class="big" id="prate">${Math.round(st.puzzle.rating)}</div></div>
        <div><div class="muted small">Streak</div><div class="big" id="pstreak">${st.puzzle.streak}</div></div>
        <div><div class="muted small">Solved</div><div class="big" id="psolved">${st.puzzle.solved}</div></div>
      </div>
      <div class="seg" id="pmode"><button data-m="train">Train</button><button data-m="review">Review <span class="pill" id="duec"></span></button></div>
      <select id="ptheme" class="sel"></select>
      <div class="coach"><div class="coach-face" id="pface"></div><div class="bubble" id="pmsg"></div></div>
      <div class="puz-meta muted small" id="pmeta"></div>
      <div class="row gap"><button class="btn" id="phint">Hint</button><button class="btn ghost" id="pskip">Show solution</button><button class="btn primary" id="pnext" hidden>Next puzzle</button></div>
    </aside>
  </div>`;
  const say = (mood, text) => { $('#pface', root).innerHTML = mascot(mood, 64); $('#pmsg', root).innerHTML = text; };
  const sel = $('#ptheme', root);
  const themes = ['all', ...Object.keys(THEME_LABEL).filter(t => t !== 'all' && data.some(p => p.themes.includes(t)))];
  sel.innerHTML = themes.map(t => `<option value="${t}" ${t === theme ? 'selected' : ''}>${THEME_LABEL[t] || t}</option>`).join('');
  const dueItems = () => Object.values(st.puzzle.srs).filter(s => s.due <= Date.now()).sort((a, b) => a.due - b.due);
  const refresh = () => {
    $('#prate', root).textContent = Math.round(st.puzzle.rating); $('#pstreak', root).textContent = st.puzzle.streak; $('#psolved', root).textContent = st.puzzle.solved;
    const d = dueItems().length; $('#duec', root).textContent = d || ''; $('#duec', root).hidden = !d;
    root.querySelectorAll('#pmode button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    sel.disabled = mode === 'review';
  };
  let current = null, resolved = false;
  const runner = new Runner($('#pboard', root), {
    onProgress: ev => {
      if (ev.type === 'start') say('think', `${ev.side === 'w' ? 'White' : 'Black'} to move. Find the best move.`);
      if (ev.type === 'wrong') {
        say('sad', `${esc(ev.san)} is not it. Let me see why…`);
        const p = current;
        getAnalysisEngine().go(applyUci(ev.fen, ev.uci), { depth: 11, multipv: 1, keep: true }).then(r => {
          if (current !== p) return;
          const l = r.lines[0];
          const txt = explainWrongMove(ev.fen, ev.uci, l?.pv, l?.score, p.themes || []);
          say('think', txt + ' <span class="muted small">Try again, or tap Hint.</span>');
        }).catch(() => say('sad', `${esc(ev.san)} is not it. Look for a check, capture or threat, then try again.`));
      }
      if (ev.type === 'good') say('happy', 'Yes! Keep going…');
      if (ev.type === 'hint') say('wink', 'Hint: ' + esc(ev.text) + ' <span class="muted small">(tap Hint again to see the piece)</span>');
      if (ev.type === 'continue') say('think', 'Your move again.');
      if (ev.type === 'solved') {
        const p = current;
        const tags = (p.themes || []).filter(t => THEME_LABEL[t]).map(t => `<span class="chip">${THEME_LABEL[t]}</span>`).join('');
        say(ev.clean ? 'cool' : 'happy', ev.clean ? 'Solved! Clean.' : 'Solved. This one will come back for review.');
        $('#pmeta', root).innerHTML = (p.note ? esc(p.note) + ' ' : '') + tags + whyBlock(p);
        ideaBlock(p).then(h => { if (h && current === p) $('#pmeta', root).insertAdjacentHTML('beforeend', h); });
        $('#pnext', root).hidden = false;
      }
    },
    onResult: res => {
      if (resolved) return; // only the first resolution counts
      const p = res.puzzle;
      if (p.kind !== 'own' && p.kind !== 'mini' && p.kind !== 'lesson') {                 // per-theme skill record
        const TT = st.puzzle.themes || (st.puzzle.themes = {});
        for (const t of p.themes || []) { const e = TT[t] || (TT[t] = { n: 0, ok: 0 }); e.n++; if (res.kind === 'solved' && res.clean) e.ok++; }
      }
      const isSrs = !!st.puzzle.srs[p.id];
      if (res.kind === 'fail') {
        resolved = true;
        st.puzzle.streak = 0; st.puzzle.failed++;
        if (p.kind !== 'own' && mode === 'train') { const r = applyResult(st.puzzle.rating, 99, p.rating, 0); st.puzzle.rating = Math.max(400, st.puzzle.rating + Math.round(r.delta * 0.8)); }
        st.puzzle.srs[p.id] = Object.assign(st.puzzle.srs[p.id] || { id: p.id, kind: p.kind || 'bank' }, { box: 0, due: Date.now() + DAYS[0] * dayMs, ...(p.kind === 'own' ? p : {}) });
      } else if (res.kind === 'solved') {
        resolved = true;
        if (res.clean) {
          st.puzzle.streak++; st.puzzle.best = Math.max(st.puzzle.best, st.puzzle.streak); st.puzzle.solved++;
          if (p.kind !== 'own' && !isSrs) { const r = applyResult(st.puzzle.rating, 99, p.rating, 1); st.puzzle.rating += Math.round(r.delta * 0.8); }
          if (isSrs) { const s = st.puzzle.srs[p.id]; s.box++; if (s.box >= DAYS.length) delete st.puzzle.srs[p.id]; else s.due = Date.now() + DAYS[s.box] * dayMs; }
        }
      }
      st.puzzle.seen[p.id] = Date.now(); save(); refresh();
    },
  });
  const pickBank = () => {
    const pool = data.filter(p => (theme === 'all' || p.themes.includes(theme)) && !st.puzzle.srs[p.id]);
    const recent = p => (Date.now() - (st.puzzle.seen[p.id] || 0)) < 3 * dayMs;
    const fresh = pool.filter(p => !recent(p));
    const list = (fresh.length > 5 ? fresh : pool).slice().sort((a, b) => Math.abs(a.rating - st.puzzle.rating) - Math.abs(b.rating - st.puzzle.rating));
    const top = list.slice(0, 6);
    return top[Math.floor(Math.random() * top.length)] || data[Math.floor(Math.random() * data.length)];
  };
  const next = () => {
    resolved = false; $('#pnext', root).hidden = true; $('#pmeta', root).innerHTML = '';
    let p;
    if (mode === 'review') {
      const due = dueItems();
      if (!due.length) {
        say('happy', 'Nothing due right now. Nice. Switching to training.'); mode = 'train'; refresh(); return setTimeout(next, 900);
      }
      const s = due[0];
      p = s.kind === 'own' ? s : Object.assign({ kind: 'bank' }, data.find(x => x.id === s.id) || pickBank());
      $('#pmeta', root).innerHTML = s.kind === 'own' ? esc(s.note || '') : '';
    } else p = Object.assign({ kind: 'bank' }, pickBank());
    current = p; runner.load(p); refresh();
    $('#pboard', root).dataset.puz = p.moves.join(' ');
  };
  root.querySelectorAll('#pmode button').forEach(b => b.onclick = () => { mode = b.dataset.m; next(); });
  sel.onchange = () => { theme = sel.value; next(); };
  $('#phint', root).onclick = () => runner.hint();
  $('#pskip', root).onclick = () => {
    if (!current || runner.done) { return next(); }
    const u = runner.reveal();
    const san = (() => { try { return new Chess(runner.game.fen()).move(uciObj(u)).san; } catch { return u; } })();
    say('think', `The move was <b>${esc(san)}</b>. It will come back later so it sticks.`);
    $('#pmeta', root).innerHTML = whyBlock(current);
    { const cp = current; ideaBlock(cp).then(h => { if (h && current === cp) $('#pmeta', root).insertAdjacentHTML('beforeend', h); }); }
    $('#pnext', root).hidden = false;
    if (!resolved) { resolved = true; st.puzzle.streak = 0; st.puzzle.failed++; st.puzzle.srs[current.id] = Object.assign(st.puzzle.srs[current.id] || { id: current.id, kind: current.kind || 'bank' }, { box: 0, due: Date.now() + DAYS[0] * dayMs, ...(current.kind === 'own' ? current : {}) }); save(); refresh(); }
  };
  $('#pnext', root).onclick = next;
  refresh(); next();
  return () => runner.destroy();
}

/** A small embedded puzzle (used in lessons). */
export async function mountMiniPuzzle(el, t) {
  await ready();
  el.innerHTML = `<div class="mini-board"></div><div class="mini-side"><div class="bubble sm" data-msg>Your move.</div><div class="row gap"><button class="btn sm" data-hint>Hint</button><button class="btn sm ghost" data-show>Show</button></div></div>`;
  const msg = $('[data-msg]', el);
  const runner = new Runner($('.mini-board', el), {
    onProgress: ev => {
      if (ev.type === 'wrong') msg.textContent = 'Not that one. Try again.';
      if (ev.type === 'solved') msg.innerHTML = '<b>Correct.</b> ' + esc(t.explain);
    },
  });
  // lessons allow several first moves
  runner.load({ fen: t.fen, moves: [t.solutions[0]], accept: t.solutions, kind: 'mini', id: 'mini' });
  $('[data-hint]', el).onclick = () => { msg.textContent = t.hint; runner.hint(); };
  $('[data-show]', el).onclick = () => { runner.reveal(); msg.innerHTML = esc(t.explain); };
  return runner;
}
