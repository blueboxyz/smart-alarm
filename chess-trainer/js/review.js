// Game review (analysis page): eval graph, classified moves, coach explanations, retry mistakes.
import { Chess } from '../vendor/chess.js';
import { getAnalysisEngine, winPct } from './engine.js';
import { bookEntry } from './openings.js';
import { compareLines } from './explain.js';
import { analyzeGame, replay, CLASSES, isFlawed, fmtEval, criticalMoments, perfRating } from './analysis.js';
import { interactiveBoard, $, h, esc, ready, toast, copyText, gamePGN } from './ui-util.js';
import { mascot, avatar } from './mascot.js';
import { load, save } from './store.js';
import { addMistakePuzzles } from './puzzles.js';
import { sfx, moveSound } from './sound.js';
import { explainMove, explainSan } from './explain.js';
import { MATE_CP } from './engine.js';

const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

export async function mountReview(root, id) {
  await ready();
  const st = load();
  const game = st.games.find(g => g.id === id);
  if (!game) { root.innerHTML = '<div class="empty">Game not found.</div>'; return; }
  let cancelled = false;
  if (!game.analysis) {
    root.innerHTML = `<div class="analyzing"><div class="mascot-wrap">${mascot('think', 120, 'bob')}</div><h2>Spark is analyzing your game</h2><p class="muted">Checking every position with Stockfish. This takes about ${Math.max(10, Math.round(game.moves.length * 0.35))} seconds.</p><div class="progress"><div id="pbar"></div></div><div class="muted small" id="ptxt">0%</div></div>`;
    const eng = getAnalysisEngine();
    const res = await analyzeGame(eng, game, { depth: 12, onProgress: p => { const b = $('#pbar', root); if (b) { b.style.width = `${Math.round(p * 100)}%`; $('#ptxt', root).textContent = `${Math.round(p * 100)}%`; } }, shouldCancel: () => cancelled });
    if (!res) return () => { cancelled = true; };
    game.analysis = res;
    const added = addMistakePuzzles(game);
    // keep storage small: only the last 12 analyses keep per-position data
    const withPos = st.games.filter(g => g.analysis?.positions);
    for (const g of withPos.slice(0, Math.max(0, withPos.length - 12))) delete g.analysis.positions;
    save();
    if (added) toast(`${added} of your mistakes were added to Puzzle Review.`);
  }
  const A = game.analysis;
  const { fens, sans, ucis } = replay(game);
  const n = ucis.length;
  const me = game.color === 'white' ? 'w' : 'b';
  let idx = n, retry = null, showBest = false;
  const view = new Chess(game.startFen);

  const side = (c) => c === me ? 'You' : game.opponent.name;
  root.innerHTML = `
  <div class="review-layout">
    <div class="board-col">
      <div class="strip" id="rTop"></div>
      <div class="board-row"><div class="evalbar" id="ebar"><div class="eb-w" id="ebw"></div><span id="ebl"></span></div><div class="board-wrap"><div id="rboard"></div></div></div>
      <div class="strip" id="rBot"></div>
      <div class="nav row gap center"><button class="btn" id="nFirst">⏮</button><button class="btn" id="nPrev">◀</button><button class="btn" id="nNext">▶</button><button class="btn" id="nLast">⏭</button><button class="btn ghost" id="nFlip">⇅</button></div>
      <div class="row gap center" style="margin-top:6px"><button class="btn sm" id="cPgn">Copy PGN</button><button class="btn sm" id="cFen">Copy position (FEN)</button></div>
    </div>
    <aside class="side panel review-side">
      <div class="sum">
        <div class="sum-head"><h3>Game review</h3><span class="muted small">${esc(A.opening || 'Game')} · ${esc(game.result)}</span></div>
        <div class="acc-row">
          <div class="acc"><div class="muted small">${esc(side('w') === 'You' ? 'You (White)' : game.color === 'white' ? 'You' : esc(game.opponent.name))}</div><div class="acc-n" id="accW">${A.acc.w}</div><div class="muted small">Est. ${A.perf.w}</div></div>
          <div class="acc"><div class="muted small">${game.color === 'black' ? 'You (Black)' : esc(game.opponent.name)}</div><div class="acc-n" id="accB">${A.acc.b}</div><div class="muted small">Est. ${A.perf.b}</div></div>
        </div>
        <div class="counts" id="counts"></div>
      </div>
      <svg class="graph" id="graph" viewBox="0 0 300 70" preserveAspectRatio="none"></svg>
      <div class="coach big"><div class="coach-face" id="rface"></div><div class="bubble" id="rmsg"></div></div>
      <div class="row gap wrap" id="rbtns"></div>
      <div class="moves review-moves" id="rmoves"></div>
      <div class="crit" id="crit"></div>
    </aside>
  </div>`;
  const opp = game.opponent;
  const mkStrip = (c) => c === me ? `<div class="who"><b>You</b></div>` : `<div class="who">${opp.special ? '' : ''}<b>${esc(opp.name)}</b><span class="muted small">${game.rated && game.ratingBefore != null ? ' rating ' + opp.elo : opp.elo < 3000 ? ' ' + opp.elo : ''}</span></div>`;
  const oppColor = me === 'w' ? 'b' : 'w';
  $('#rTop', root).innerHTML = mkStrip(oppColor); $('#rBot', root).innerHTML = mkStrip(me);

  const ctl = interactiveBoard($('#rboard', root), view, { side: null, flipped: me === 'b', onMove: (f, t, p) => onRetryMove(f, t, p) });
  // counts table
  const mine = A.counts[me], theirs = A.counts[me === 'w' ? 'b' : 'w'];
  $('#counts', root).innerHTML = `<table><tbody>${ORDER.filter(k => mine[k] || theirs[k]).map(k => `<tr><td><span class="dot" style="background:${CLASSES[k].color}"></span>${CLASSES[k].label}</td><td>${mine[k]}</td><td class="muted">${theirs[k]}</td></tr>`).join('')}</tbody><thead><tr><th></th><th>You</th><th>${esc(opp.name.split(' ')[0])}</th></tr></thead></table>`;
  // graph
  const wp = A.evalsWhite.map(c => winPct(c));
  const gw = 300, gh = 70, X = i => (n ? (i / n) * gw : 0), Y = w => gh - (w / 100) * gh;
  let area = `M0,${gh} ` + wp.map((w, i) => `L${X(i).toFixed(1)},${Y(w).toFixed(1)}`).join(' ') + ` L${gw},${gh} Z`;
  const dots = A.moves.map((m, i) => isFlawed(m.cls) || m.cls === 'brilliant' || m.cls === 'great' ? `<circle cx="${X(i + 1).toFixed(1)}" cy="${Y(wp[i + 1]).toFixed(1)}" r="2.2" fill="${CLASSES[m.cls].color}"/>` : '').join('');
  $('#graph', root).innerHTML = `<rect width="300" height="70" fill="#2a2724"/><path d="${area}" fill="#ece3d3" opacity=".92"/><line x1="0" y1="35" x2="300" y2="35" stroke="#d97757" stroke-opacity=".5" stroke-dasharray="3 3"/>${dots}<line id="gcur" x1="0" y1="0" x2="0" y2="70" stroke="#d97757" stroke-width="1.5"/>`;
  $('#graph', root).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * n)); };
  // move list
  let mh = '';
  for (let i = 0; i < n; i += 2) {
    mh += `<span class="mn">${i / 2 + 1}.</span>`;
    for (const j of [i, i + 1]) if (j < n) { const c = CLASSES[A.moves[j].cls]; mh += `<button class="mv rv" data-i="${j + 1}"><i class="dot" style="background:${c.color}" title="${c.label}"></i>${esc(sans[j])}</button>`; } else mh += '<span></span>';
  }
  $('#rmoves', root).innerHTML = mh;
  root.querySelectorAll('.rv').forEach(b => b.onclick = () => go(+b.dataset.i));
  const crit = criticalMoments(A, 6).filter(m => m.mover === me);
  $('#crit', root).innerHTML = crit.length ? `<h4>Your critical moments</h4>` + crit.map(m => `<button class="crit-item" data-i="${m.i + 1}"><span class="dot" style="background:${CLASSES[m.cls].color}"></span>Move ${Math.floor(m.i / 2) + 1}${m.mover === 'w' ? '' : '…'} ${esc(sans[m.i])} <span class="muted">${CLASSES[m.cls].label}${m.tags[0] ? ' · ' + m.tags[0] : ''}</span></button>`).join('') : `<h4>Clean game</h4><p class="muted small">No major mistakes by you. Nicely played.</p>`;
  root.querySelectorAll('.crit-item').forEach(b => b.onclick = () => go(+b.dataset.i));

  function go(i) {
    idx = Math.max(0, Math.min(n, i)); retry = null; ctl.setSide(null);
    view.load(fens[idx]);
    ctl.sync(true);
    const last = idx ? A.moves[idx - 1] : null;
    ctl.board.setArrows([]); ctl.board.setBadges({});
    if (last) {
      const c = CLASSES[last.cls];
      ctl.board.setBadges({ [ucis[idx - 1].slice(2, 4)]: { text: c.sym === '📖' ? '●' : c.sym, color: c.color, title: c.label } });
      if (showBest && isFlawed(last.cls)) ctl.board.setArrows([{ from: last.best.slice(0, 2), to: last.best.slice(2, 4), color: '#7fb069' }]);
    }
    // eval bar
    const w = wp[idx];
    $('#ebw', root).style.height = `${w}%`;
    $('#ebl', root).textContent = fmtEval(A.evalsWhite[idx] , A.positions?.[idx]?.lines?.[0]?.m != null ? (fens[idx].split(' ')[1] === 'w' ? A.positions[idx].lines[0].m : -A.positions[idx].lines[0].m) : null);
    $('#gcur', root).setAttribute('x1', X(idx)); $('#gcur', root).setAttribute('x2', X(idx));
    root.querySelectorAll('.rv').forEach(b => b.classList.toggle('on', +b.dataset.i === idx));
    const onEl = root.querySelector('.rv.on'), box = $('#rmoves', root);
    if (onEl && box) { const t = onEl.offsetTop - box.offsetTop; if (t < box.scrollTop || t + onEl.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = t - box.clientHeight / 2; }
    // coach message
    const face = $('#rface', root), msg = $('#rmsg', root), btns = $('#rbtns', root);
    btns.innerHTML = '';
    if (!last) {
      face.innerHTML = mascot('happy', 64);
      const ex = A.exit;
      const bookLine = A.bookPlies ? `You and your opponent followed opening theory for <b>${Math.ceil(A.bookPlies / 2)}</b> move${A.bookPlies > 2 ? 's' : ''}${ex ? `; the book ended at move ${Math.floor(ex.ply / 2) + 1}${ex.ply % 2 ? '…' : ''} (${esc(sans[ex.ply])}${ex.alts?.length ? ', theory continues with ' + esc(ex.alts.filter(a => a !== sans[ex.ply]).slice(0, 3).join(', ')) : ''})` : ''}. ` : '';
      msg.innerHTML = `${A.opening ? `Opening: <b>${esc(A.opening)}</b>${A.eco ? ' (' + esc(A.eco) + ')' : ''}. ` : ''}${bookLine}Use ◀ ▶ or the arrow keys to step through. Your accuracy: <b>${A.acc[me]}</b>.`;
    } else {
      const mine = last.mover === me;
      const mood = last.cls === 'brilliant' ? 'cool' : isFlawed(last.cls) ? (last.cls === 'blunder' ? 'shock' : 'think') : 'happy';
      face.innerHTML = mascot(mood, 64);
      const who = mine ? '' : `<span class="muted small">${esc(opp.name)} played. </span>`;
      msg.innerHTML = `${who}<span class="tag" style="background:${CLASSES[last.cls].color}">${CLASSES[last.cls].label}</span> ${esc(last.text)}${whyHTML(idx - 1, last)}`;
      if (isFlawed(last.cls)) {
        btns.innerHTML = `<button class="btn" id="bBest">${showBest ? 'Hide' : 'Show'} best move</button>${mine ? '<button class="btn primary" id="bRetry">Try it again</button>' : ''}`;
        $('#bBest', root).onclick = () => { showBest = !showBest; go(idx); };
        $('#bRetry', root)?.addEventListener('click', startRetry);
      }
    }
    if (last && last.cls === 'brilliant') sfx.brilliant(); else if (last && last.cls === 'great') sfx.great(); else if (last && last.cls === 'blunder') sfx.blunder(); else if (last && ['mistake', 'miss'].includes(last.cls)) sfx.bad(); else if (last) moveSound(sans[idx - 1]);
  }
  const evalTxt = cp => Math.abs(cp) >= MATE_CP - 30 ? (cp > 0 ? 'a forced win' : 'a forced loss') : (cp / 100 > 0 ? '+' : '') + (cp / 100).toFixed(1);
  function mateLen(m) { return m.cpBest >= MATE_CP - 30 ? MATE_CP - m.cpBest : 0; }
  function whyHTML(i, m, forceBest = false) {
    try {
      if (m.cls === 'book') {
        const be = bookEntry(fens[i]); const alts = (be?.next || []).filter(a => a !== sans[i]).slice(0, 4);
        return alts.length ? `<div class="why"><b>Other book moves here:</b> ${alts.map(esc).join(', ')}. Opening theory has several good options. Pick one setup and learn its ideas.</div>` : '';
      }
      if (m.cls === 'forced') return '';
      const flawed = isFlawed(m.cls);
      if (flawed || forceBest) {
        const ex = explainMove(fens[i], m.best, { mate: mateLen(m) });
        let html = '';
        if (flawed && m.replySan) {
          const r = explainSan(fens[i + 1], m.replySan);
          if (r.top >= 40 && r.reasons[0]) html += `<div class="why bad"><b>What goes wrong:</b> ${esc(m.replySan)} is now strong. ${esc(r.reasons[0])}</div>`;
        }
        let cmp = null;
        try {
          const bp = A.positions?.[i]?.lines?.[0]?.pv, np = A.positions?.[i + 1]?.lines?.[0]?.pv;
          if (bp?.length) cmp = compareLines(fens[i], bp, [ucis[i], ...(np || [])]);
        } catch (e) { cmp = null; }
        const specific = ex.reasons.length && !ex.generic;
        if (specific) html += `<div class="why bad"><b>Why ${esc(m.bestSan)} is better:</b> ${ex.reasons.map(esc).join(' ')}</div>`;
        if (cmp && cmp.points.length) html += `<div class="why bad"><b>${specific ? 'Also' : 'Why ' + esc(m.bestSan) + ' is better'}:</b> ${cmp.points.map(esc).join(' ')}</div>`;
        else if (!specific) html += `<div class="why bad"><b>Why ${esc(m.bestSan)} is better:</b> it keeps a better position (${evalTxt(m.cpBest)} instead of ${evalTxt(m.cpAfter)}). The difference is subtle: piece activity, king safety or pawn structure. Try the idea on the board and compare.</div>`;
        if (cmp) html += `<div class="why lines"><div><b>Best line</b> <span class="mono">${esc(cmp.bestText)}</span></div>${flawed ? `<div><b>After your move</b> <span class="mono">${esc(cmp.playedText)}</span></div>` : ''}</div>`;
        return html;
      }
      const ex = explainMove(fens[i], ucis[i], { mate: mateLen(m) });
      return ex.reasons.length && !ex.generic ? `<div class="why"><b>Why it works:</b> ${ex.reasons.map(esc).join(' ')}</div>` : '';
    } catch (e) { return ''; }
  }
  function startRetry() {
    const last = A.moves[idx - 1];
    view.load(fens[idx - 1]); ctl.sync(true); ctl.board.setBadges({}); ctl.board.setArrows([]);
    ctl.setSide(last.mover); retry = { i: idx - 1, last };
    $('#rface', root).innerHTML = mascot('think', 64);
    $('#rmsg', root).innerHTML = `Find a better move than <b>${esc(sans[idx - 1])}</b>.`;
    $('#rbtns', root).innerHTML = `<button class="btn" id="bShow">Show answer</button><button class="btn ghost" id="bCancel">Back</button>`;
    $('#bShow', root).onclick = () => { ctl.board.setArrows([{ from: last.best.slice(0, 2), to: last.best.slice(2, 4), color: '#7fb069' }]); $('#rmsg', root).innerHTML = `Best was <b>${esc(last.bestSan)}</b>.${whyHTML(retry.i, last, true)}`; };
    $('#bCancel', root).onclick = () => go(idx);
  }
  function onRetryMove(f, t, p) {
    if (!retry) return;
    const u = f + t + (p || '');
    const { last } = retry;
    const ok = u === last.best || (last.second && u === last.second.u && Math.abs(last.second.w - last.wBest) <= 3);
    if (ok) {
      const m = view.move({ from: f, to: t, promotion: p }); ctl.sync(); sfx.good();
      $('#rface', root).innerHTML = mascot('cool', 64);
      $('#rmsg', root).innerHTML = `<b>${esc(m.san)}</b> is right. That is the move to remember.${whyHTML(retry.i, last, true)}`;
      ctl.setSide(null); retry = null;
    } else {
      sfx.bad(); ctl.board.setBadges({ [t]: { text: '✗', color: '#d1403a' } }); setTimeout(() => ctl.board.setBadges({}), 900);
      $('#rmsg', root).innerHTML = u === ucis[retry.i] ? 'That is the move you played. Try something different.' : 'Not the best yet. Look for checks, captures, and threats.';
    }
  }
  const key = e => { if (e.key === 'ArrowLeft') go(idx - 1); else if (e.key === 'ArrowRight') go(idx + 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(n); };
  window.addEventListener('keydown', key);
  $('#nFirst', root).onclick = () => go(0); $('#nPrev', root).onclick = () => go(idx - 1); $('#nNext', root).onclick = () => go(idx + 1); $('#nLast', root).onclick = () => go(n);
  $('#nFlip', root).onclick = () => ctl.board.flip();
  $('#cPgn', root).onclick = () => copyText(gamePGN(game), 'Game copied (PGN)');
  $('#cFen', root).onclick = () => copyText(fens[idx], 'Position copied (FEN)');
  // start at the first critical mistake of the user, if any, else the start
  const firstBad = A.moves.findIndex(m => m.mover === me && ['mistake', 'blunder', 'miss'].includes(m.cls));
  ctl.sync(false);
  go(firstBad >= 0 ? firstBad + 1 : 0);
  return () => { window.removeEventListener('keydown', key); ctl.board.destroy(); cancelled = true; };
}
