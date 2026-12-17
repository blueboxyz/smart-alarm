// Playing a game against a bot (practice or rated), with clocks, dialogue and live coaching.
import { Chess } from '../vendor/chess.js';
import { getPlayEngine, getAnalysisEngine, toCp, winPct } from './engine.js';
import { chooseBotMove, pickLine, botSearchParams } from './bots.js';
import { interactiveBoard, $, h, esc, ready, modal, fmtTime, toast, confetti, copyText, gamePGN } from './ui-util.js';
import { mascot, avatar } from './mascot.js';
import { sfx, moveSound } from './sound.js';
import { load, save } from './store.js';
import { bookEntry } from './openings.js';
import { rateGame, isProvisional, titleFor } from './rating.js';
import { CLASSES, isFlawed } from './analysis.js';
import { explainMove } from './explain.js';

const PIECE_ORDER = ['q', 'r', 'b', 'n', 'p'];
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };

function captured(game) {
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const row of game.board()) for (const s of row) if (s && s.type !== 'k') have[s.color][s.type]++;
  const lost = { w: [], b: [] }; let diff = 0;
  for (const c of ['w', 'b']) for (const t of PIECE_ORDER) {
    const n = Math.max(0, START_COUNT[t] - have[c][t]);
    for (let i = 0; i < n; i++) lost[c].push(t);
    diff += (c === 'w' ? -1 : 1) * n * VAL[t];
  }
  return { lost, diff };   // diff > 0: white ahead
}

let activeCleanup = null;

export async function mountGame(root, setup) {
  await ready();
  const { bot, rated, tc, assist } = setup;
  const userColor = setup.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.color;
  const botColor = userColor === 'w' ? 'b' : 'w';
  const game = new Chess();
  const eng = getPlayEngine();
  const coachEng = getAnalysisEngine();
  const st = load();
  const clocks = { w: tc ? tc.base : null, b: tc ? tc.base : null };
  let lastLow = 99; let over = false, thinking = false, lastTick = null, lastSpeakPly = -10, cpPrev = null, startedAt = Date.now();
  const flags = { winning: false, losing: false };
  const takebackAllowed = !rated && assist;

  root.innerHTML = `
  <div class="game-layout">
    <div class="board-col">
      <div class="strip" id="topStrip"></div>
      <div class="board-wrap"><div id="gboard"></div></div>
      <div class="strip" id="botStrip"></div>
    </div>
    <aside class="side panel">
      <div class="opp-head"></div>
      <div class="coach"><div class="coach-face" id="oface"></div><div class="bubble" id="omsg"></div></div>
      ${assist ? `<div class="coach live" id="coachbox"><div class="coach-face">${mascot('think', 44)}</div><div class="bubble sm" id="cmsg">Spark is watching. I'll comment on your moves.</div></div>` : ''}
      <div class="moves" id="moves"></div>
      <div class="row gap wrap">
        ${assist ? '<button class="btn" id="bHint">Hint</button>' : ''}
        ${takebackAllowed ? '<button class="btn" id="bBack">Take back</button>' : ''}
        <button class="btn" id="bDraw">Offer draw</button>
        <button class="btn danger" id="bResign">Resign</button>
        <button class="btn ghost" id="bFlip" title="Flip board">⇅</button>
      </div>
    </aside>
  </div>`;
  const oppHead = $('.opp-head', root);
  oppHead.innerHTML = `<div class="av">${bot.special ? mascot('smug', 52) : avatar(bot, 52)}</div><div><div class="name">${esc(bot.name)}</div><div class="muted small">${rated ? 'Rated opponent · rating hidden' : `${bot.elo >= 3000 ? 'Engine' : bot.elo} · ${esc(bot.blurb || '')}`}</div></div>`;
  const say = (text, mood) => { $('#oface', root).innerHTML = bot.special ? mascot(mood || 'smug', 56) : avatar(bot, 56); const m = $('#omsg', root); m.textContent = text; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); };
  const speak = (ev, prio = false, mood) => {
    if (!prio && game.history().length - lastSpeakPly < 4) return;
    const l = pickLine(bot, ev); if (!l) return;
    lastSpeakPly = game.history().length; say(l, mood); sfx.pop();
  };

  const ctl = interactiveBoard($('#gboard', root), game, { side: userColor, flipped: userColor === 'b', onMove: (f, t, p) => userMove(f, t, p) });
  ctl.sync(false);

  // ---- strips (names, clocks, captured)
  const strip = (color, top) => {
    const isBot = color === botColor;
    const name = isBot ? bot.name : 'You';
    return `<div class="who">${isBot ? `<span class="stav">${bot.special ? mascot('smug', 30) : avatar(bot, 30)}</span>` : ''}<b>${esc(name)}</b><span class="cap" data-cap="${color}"></span></div><div class="clock" data-clock="${color}" ${tc ? '' : 'hidden'}>${tc ? fmtTime(clocks[color]) : ''}</div>`;
  };
  $('#topStrip', root).innerHTML = strip(botColor);
  $('#botStrip', root).innerHTML = strip(userColor);
  const updateInfo = () => {
    const c = captured(game);
    for (const color of ['w', 'b']) {
      const el = root.querySelector(`[data-cap="${color}"]`);
      const taken = c.lost[color === 'w' ? 'b' : 'w'];           // pieces this color has captured
      const adv = color === 'w' ? c.diff : -c.diff;
      el.innerHTML = taken.map(t => `<i class="cp ${color === 'w' ? 'cb' : 'cw'}">${GLYPH[t]}</i>`).join('') + (adv > 0 ? `<em>+${adv}</em>` : '');
    }
    if (tc) for (const color of ['w', 'b']) { const e = root.querySelector(`[data-clock="${color}"]`); e.textContent = fmtTime(clocks[color]); e.classList.toggle('low', clocks[color] < 20); e.classList.toggle('active', !over && game.turn() === color); }
    else for (const color of ['w', 'b']) root.querySelector(`[data-clock="${color}"]`).classList.toggle('active', !over && game.turn() === color);
    const hist = game.history();
    const mv = $('#moves', root);
    let html = '';
    for (let i = 0; i < hist.length; i += 2) html += `<span class="mn">${i / 2 + 1}.</span><span class="mv">${hist[i]}</span><span class="mv">${hist[i + 1] || ''}</span>`;
    mv.innerHTML = html; mv.scrollTop = mv.scrollHeight;
  };
  updateInfo();

  // ---- clocks
  const timer = tc ? setInterval(() => {
    if (over) return;
    const now = performance.now(); const dt = (now - lastTick) / 1000; lastTick = now;
    const side = game.turn();
    if (!thinking || side === userColor || true) {
      if (!(side === botColor)) clocks[side] -= dt; // bot clock is simulated on move
    }
    if (clocks[userColor] < 10 && clocks[userColor] > 0 && Math.ceil(clocks[userColor]) !== lastLow && game.turn() === userColor) { lastLow = Math.ceil(clocks[userColor]); sfx.lowtime(); }
    if (clocks[userColor] <= 0) { clocks[userColor] = 0; finish(botColor === 'w' ? '1-0' : '0-1', 'timeout'); }
    updateClocksOnly();
  }, 200) : null;
  lastTick = performance.now();
  const updateClocksOnly = () => { if (!tc) return; for (const color of ['w', 'b']) { const e = root.querySelector(`[data-clock="${color}"]`); if (e) { e.textContent = fmtTime(clocks[color]); e.classList.toggle('low', clocks[color] < 20); } } };

  // ---- moves
  function playSound(m) { moveSound(m.san); }
  function afterMove(m) {
    ctl.sync(); playSound(m); updateInfo();
    if (tc && m.color === userColor) clocks[userColor] += tc.inc;
    if (game.isGameOver()) return endByPosition();
  }
  function endByPosition() {
    if (game.isCheckmate()) return finish(game.turn() === 'w' ? '0-1' : '1-0', 'checkmate');
    if (game.isStalemate()) return finish('1/2-1/2', 'stalemate');
    if (game.isInsufficientMaterial()) return finish('1/2-1/2', 'insufficient material');
    if (game.isThreefoldRepetition()) return finish('1/2-1/2', 'repetition');
    return finish('1/2-1/2', '50-move rule');
  }
  let pendingCoach = null;
  async function userMove(from, to, promo) {
    if (over || thinking || game.turn() !== userColor) return;
    const fenBefore = game.fen();
    let m; try { m = game.move({ from, to, promotion: promo }); } catch { return; }
    const uci = from + to + (promo || '');
    afterMove(m);
    if (assist) coachComment(fenBefore, uci, m, game.fen());
    if (over) return;
    botTurn();
  }
  async function botTurn() {
    if (over) return;
    thinking = true; ctl.setSide(null);
    $('#omsg', root).classList.add('thinking');
    const t0 = performance.now();
    const fen = game.fen();
    let res;
    try { res = await chooseBotMove(eng, fen, bot); } catch (e) { console.error(e); thinking = false; return; }
    const elapsed = performance.now() - t0;
    const wait = bot.special ? 350 : Math.max(0, 500 + Math.random() * 1100 - elapsed);
    await new Promise(r => setTimeout(r, wait));
    $('#omsg', root).classList.remove('thinking');
    if (over) return;
    if (!res.move) { thinking = false; return endByPosition(); }
    // Dialogue triggers based on the evaluation swing (bot's POV centipawns)
    const best = res.bestCp ?? res.cp;
    const swing = cpPrev == null ? 0 : best - cpPrev;       // + = user made a mistake, - = user played well
    const botBlunder = res.bestCp != null && res.bestCp - res.cp >= 220;
    const m = game.move({ from: res.move.slice(0, 2), to: res.move.slice(2, 4), promotion: res.move[4] });
    if (tc) clocks[botColor] = Math.max(1, clocks[botColor] - (elapsed + 600 + Math.random() * 2800) / 1000 + tc.inc);
    thinking = false;
    afterMove(m);
    cpPrev = res.cp;
    if (over) return;
    ctl.setSide(userColor);
    const ply = game.history().length;
    if (botBlunder) speak('oops', true);
    else if (swing >= 250 && ply > 6) speak('blunder', true);
    else if (swing <= -250 && ply > 6) speak('good', true);
    else if (!flags.winning && res.cp >= 450 && ply > 14) { flags.winning = true; speak('winning', true, 'smug'); }
    else if (!flags.losing && res.cp <= -450 && ply > 14) { flags.losing = true; speak('losing', true, 'shock'); }
    else if (game.inCheck()) speak('check');
    else if (m.captured) speak('capture');
    else if (ply === 2 && Math.random() < 1) { /* greeting already said */ }
  }

  // ---- live coach (practice mode)
  async function coachComment(fenBefore, uci, m, fenAfter) {
    const box = $('#cmsg', root); if (!box) return;
    const ticket = pendingCoach = Symbol();
    const bb = bookEntry(fenBefore), be = bookEntry(fenAfter);
    if (bb && be) {
      ctl.board.setBadges({ [m.to]: { text: '📖', color: '#a88b6a', title: 'Book' } });
      $('#coachbox .coach-face', root).innerHTML = mascot('happy', 44);
      box.innerHTML = `<b>${esc(m.san)}</b> is a book move${be.name ? ': ' + esc(be.name) : ''}.`;
      return;
    }
    const offNote = bb && !be ? ` <span class="muted">You're out of the opening book${bb.name ? ' (' + esc(bb.name) + ')' : ''}${bb.next.length ? '. Theory continues with ' + esc(bb.next.slice(0, 3).join(', ')) : ''}.</span>` : '';
    try {
      const a = await coachEng.go(fenBefore, { depth: 10, multipv: 2, keep: true });
      if (ticket !== pendingCoach) return;
      const best = a.lines[0], bestCp = toCp(best.score);
      let cpAfter = bestCp;
      if (uci !== best.pv[0]) {
        const sec = a.lines[1] && a.lines[1].pv[0] === uci ? toCp(a.lines[1].score) : null;
        if (sec != null) cpAfter = sec; else { const b = await coachEng.go(fenAfter, { depth: 10, keep: true }); cpAfter = b.lines[0] ? -toCp(b.lines[0].score) : (new Chess(fenAfter).isCheckmate() ? 10000 : 0); }
      }
      if (ticket !== pendingCoach) return;
      cpAfter = Math.min(cpAfter, bestCp);
      const loss = Math.max(0, winPct(bestCp) - winPct(cpAfter));
      const bestSan = (() => { try { return new Chess(fenBefore).move({ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), promotion: best.pv[0][4] }).san; } catch { return best.pv[0]; } })();
      const cls = uci === best.pv[0] ? 'best' : loss >= 20 ? 'blunder' : loss >= 10 ? 'mistake' : loss >= 5 ? 'inaccuracy' : loss >= 2 ? 'good' : 'excellent';
      const info = CLASSES[cls];
      ctl.board.setBadges({ [m.to]: { text: info.sym === '📖' ? '●' : info.sym, color: info.color, title: info.label } });
      const face = isFlawed(cls) ? (cls === 'blunder' ? 'shock' : 'think') : 'happy';
      let text; let bestWhy = '';
      if (isFlawed(cls)) { try { const r = explainMove(fenBefore, best.pv[0]).reasons[0]; if (r) bestWhy = ` <span class="muted">${esc(r)}</span>`; } catch { /* ignore */ } }
      if (cls === 'best') text = `<b>${esc(m.san)}</b> is the best move.`;
      else if (cls === 'excellent' || cls === 'good') text = `<b>${esc(m.san)}</b> is ${cls === 'good' ? 'fine' : 'excellent'}.`;
      else text = `<b>${esc(m.san)}</b> is ${cls === 'blunder' ? 'a blunder' : cls === 'mistake' ? 'a mistake' : 'an inaccuracy'}. <b>${esc(bestSan)}</b> was better.${bestWhy}` + (takebackAllowed && !over && cls !== 'inaccuracy' ? ' <a href="#" id="tb">Take it back?</a>' : '');
      $('#coachbox .coach-face', root).innerHTML = mascot(face, 44);
      box.innerHTML = text + offNote;
      const tb = $('#tb', root); if (tb) tb.onclick = e => { e.preventDefault(); takeBack(); };
    } catch (e) { console.warn('coach', e); }
  }
  function takeBack() {
    if (over) return;
    eng.stop(); thinking = false;
    // undo until it's the user's turn again
    if (game.turn() === botColor) game.undo(); else { game.undo(); game.undo(); }
    ctl.setSide(userColor); ctl.sync(); ctl.board.setBadges({}); updateInfo(); cpPrev = null;
    $('#cmsg', root).textContent = 'Take back done. Try another move.';
  }
  $('#bBack', root)?.addEventListener('click', () => { if (game.history().length && !over) { eng.stop(); setTimeout(() => takeBack(), 0); } });
  $('#bHint', root)?.addEventListener('click', async () => {
    if (over || game.turn() !== userColor) return;
    const box = $('#cmsg', root); box.textContent = 'Let me look…';
    const a = await coachEng.go(game.fen(), { depth: 12, keep: true });
    const u = a.lines[0].pv[0];
    ctl.board.setArrows([{ from: u.slice(0, 2), to: u.slice(2, 4), color: '#7fb069' }]);
    const san = new Chess(game.fen()).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
    let why = ''; try { const r = explainMove(game.fen(), u).reasons[0]; if (r) why = ' ' + esc(r); } catch { /* ignore */ }
    box.innerHTML = `I like <b>${esc(san)}</b> here.${why}`;
    $('#coachbox .coach-face', root).innerHTML = mascot('wink', 44);
    setTimeout(() => ctl.board.setArrows([]), 4000);
  });
  $('#bFlip', root).onclick = () => ctl.board.flip();
  $('#bResign', root).onclick = () => { if (over) return; if (confirm('Resign this game?')) finish(userColor === 'w' ? '0-1' : '1-0', 'resignation'); };
  $('#bDraw', root).onclick = () => {
    if (over) return;
    if (game.history().length < 20) { say('Too early for a draw. Let’s play!', 'smug'); return; }
    const ok = cpPrev != null && cpPrev <= 30 && !bot.special;
    if (ok) finish('1/2-1/2', 'agreement'); else say(bot.special ? 'No. I see a win here.' : 'I think I still have chances. No draw.', 'smug');
  };

  // ---- ending
  async function finish(result, reason) {
    if (over) return; over = true; clearInterval(timer); eng.stop(); ctl.setSide(null); updateInfo();
    ctl.board.setArrows([]);
    const userWon = (result === '1-0' && userColor === 'w') || (result === '0-1' && userColor === 'b');
    const drew = result === '1/2-1/2';
    const score = userWon ? 1 : drew ? 0.5 : 0;
    (userWon ? sfx.win : drew ? sfx.draw : sfx.lose)();
    say(pickLine(bot, userWon ? 'lose' : drew ? 'draw' : (reason === 'resignation' && result === (userColor === 'w' ? '0-1' : '1-0') ? 'win' : 'win')) || '', userWon ? 'sad' : 'happy');
    const rec = {
      id: 'g' + Date.now(), date: Date.now(), startFen: new Chess().fen(),
      moves: game.history({ verbose: true }).map(m => ({ san: m.san, uci: m.from + m.to + (m.promotion || '') })),
      color: userColor === 'w' ? 'white' : 'black', result, reason, rated, tc: tc ? `${tc.base / 60}+${tc.inc}` : 'untimed',
      opponent: { name: bot.name, elo: bot.elo, arch: bot.arch, hue: bot.hue, special: !!bot.special, tier: bot.tier || null },
      score,
    };
    let ratingInfo = null;
    if (rated) {
      const prov = isProvisional(st.ratedGames);
      const r = rateGame(st, bot.elo, score);
      rec.ratingBefore = r.before; rec.ratingAfter = r.after; rec.delta = r.delta;
      ratingInfo = { before: r.before, after: r.after, delta: r.delta, sd: r.sd, prov, provAfter: isProvisional(st.ratedGames) };
    }
    st.games.push(rec);
    if (st.games.length > 60) st.games.splice(0, st.games.length - 60);
    save();
    setTimeout(() => showEnd(rec, ratingInfo, userWon, drew), 700);
  }

  function showEnd(rec, ri, userWon, drew) {
    const giant = ri && bot.elo - ri.before >= 150;
    const title = userWon ? (giant ? 'Giant slayed!' : 'You won!') : drew ? 'Draw' : 'You lost';
    const reasonTxt = { checkmate: 'by checkmate', resignation: 'by resignation', timeout: 'on time', stalemate: 'by stalemate', agreement: 'by agreement', repetition: 'by repetition', 'insufficient material': 'insufficient material', '50-move rule': '50-move rule' }[rec.reason] || rec.reason;
    const mood = userWon ? (giant ? 'fire' : 'happy') : drew ? 'neutral' : 'think';
    const reveal = ri ? `
      <div class="reveal">
        <div class="rv-row"><span class="muted">Opponent's hidden rating</span><b class="rv-opp" id="rvOpp">…</b></div>
        <div class="rv-row"><span class="muted">Your rating</span><b>${ri.before}${ri.prov ? '?' : ''} → <span class="rv-me">${ri.after}${ri.provAfter ? '?' : ''}</span> <span class="delta ${ri.delta >= 0 ? 'up' : 'down'}">${ri.delta >= 0 ? '+' : ''}${ri.delta}</span></b></div>
        ${ri.provAfter ? `<div class="muted small">Placement: ${st.ratedGames}/5 games. Your rating settles after 5.</div>` : ''}
        ${giant && userWon ? `<div class="banner">They were rated ${bot.elo - ri.before} points above you.</div>` : ''}
      </div>` : '';
    const m = modal(`
      <div class="end ${userWon ? 'win' : ''}">
        ${mascot(mood, 88, 'bounce')}
        <h2>${title}</h2>
        <p class="muted">${esc(rec.result)} · ${reasonTxt}</p>
        ${reveal}
        <div class="row gap center wrap" style="margin-top:14px">
          <a class="btn primary" href="#/review/${rec.id}">Analyze game</a>
          <button class="btn" id="eRe">${rated ? 'Find another opponent' : 'Rematch'}</button>
          <button class="btn ghost" id="ePgn">Copy moves</button>
          <a class="btn ghost" href="#/">Home</a>
        </div>
      </div>`);
    if (userWon) confetti(giant ? 2 : 1);
    // animated reveal of hidden opponent rating
    const el = $('#rvOpp', m);
    if (el) {
      let n = Math.max(200, bot.elo - 400), target = bot.elo;
      const iv = setInterval(() => { n += Math.ceil((target - n) / 6) || 1; el.textContent = n; if (n >= target) { el.textContent = target; clearInterval(iv); if (giant) el.classList.add('glow'); } }, 40);
    }
    $('#ePgn', m).onclick = () => copyText(gamePGN(rec), 'Game copied (PGN)');
    $('#eRe', m).onclick = () => { m.remove(); window.dispatchEvent(new CustomEvent('spark:start', { detail: rated ? { findRated: true } : setup })); };
  }

  // ---- start
  window.onbeforeunload = rated ? () => (over ? undefined : 'A rated game is in progress.') : null;
  ctl.board.setLastMove(null);
  sfx.start();
  say(pickLine(bot, 'start') || 'Good luck!', bot.special ? 'smug' : undefined);
  lastSpeakPly = 0;
  if (botColor === 'w') botTurn();

  const cleanup = () => {
    clearInterval(timer); window.onbeforeunload = null; eng.stop(); ctl.board.destroy();
    if (!over && rated && game.history().length >= 2) { // leaving a rated game counts as a resignation
      over = true;
      const score = 0; const r = rateGame(st, bot.elo, score);
      st.games.push({ id: 'g' + Date.now(), date: Date.now(), startFen: new Chess().fen(), moves: game.history({ verbose: true }).map(m => ({ san: m.san, uci: m.from + m.to + (m.promotion || '') })), color: userColor === 'w' ? 'white' : 'black', result: userColor === 'w' ? '0-1' : '1-0', reason: 'abandoned', rated: true, tc: tc ? `${tc.base / 60}+${tc.inc}` : 'untimed', opponent: { name: bot.name, elo: bot.elo, arch: bot.arch, hue: bot.hue }, score: 0, delta: r.delta, ratingBefore: r.before, ratingAfter: r.after });
      save();
    }
  };
  return cleanup;
}
