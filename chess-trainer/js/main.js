// App shell: router + home / play / rated / lessons / progress screens.
import { load, save, exportData, importData, reset } from './store.js';
import { $, h, esc, ready, modal, toast } from './ui-util.js';
import { mascot, avatar } from './mascot.js';
import { ROSTER, makeRatedOpponent, DEFAULT_CALIB } from './bots.js';
import { mountGame } from './game.js';
import { mountReview } from './review.js';
import { mountPuzzles, mountMiniPuzzle } from './puzzles.js';
import { LESSONS, LESSON_BY_ID } from './lessons.js';
import { profile, dailyPlan, AREAS, PHASES, dueReviewCount, skillStats, openingStats } from './training.js';
import { isProvisional, PLACEMENT_GAMES, titleFor } from './rating.js';
import { Board, setPieceSet } from './board.js';
import { sfx } from './sound.js';
import { CLASSES } from './analysis.js';
import { Chess } from '../vendor/chess.js';
import { loadBook } from './openings.js';
import { viewCourse, mountLesson, nextLessonIndex, courseStats, streakInfo } from './course.js';
import { ALL_LESSONS } from './course-data.js';

export const BUILD = '2026-12-17a';
const app = $('#app');
let cleanup = null, pendingSetup = null;
const TCS = { '0': null, '5+0': { base: 300, inc: 0 }, '10+0': { base: 600, inc: 0 }, '15+10': { base: 900, inc: 10 }, '5+3': { base: 300, inc: 3 } };
const prefs = { color: 'random', tc: '10+0', assist: true };

// ---------- routing ----------
async function route() {
  if (cleanup) { try { cleanup(); } catch (e) { console.warn(e); } cleanup = null; }
  window.scrollTo(0, 0);
  document.querySelectorAll('.modal-back').forEach(m => m.remove());
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + (parts[0] || '')));
  app.className = 'page';
  const r = parts[0] || 'home';
  try {
    if (r === 'home') return viewHome();
    if (r === 'play') return viewPlay();
    if (r === 'rated') return viewRated(params);
    if (r === 'game') { if (!pendingSetup) { location.hash = '#/'; return; } app.className = 'page wide'; const s = pendingSetup; cleanup = await mountGame(app, s); return; }
    if (r === 'review') { app.className = 'page wide'; cleanup = await mountReview(app, parts[1]); return; }
    if (r === 'puzzles') { app.className = 'page wide'; cleanup = await mountPuzzles(app, params); return; }
    if (r === 'learn') return viewCourse(app);
    if (r === 'course') { cleanup = await mountLesson(app, parts[1]); return; }
    if (r === 'lessons') return viewLessons();
    if (r === 'lesson') return viewLesson(parts[1]);
    if (r === 'games') return viewGames();
    location.hash = '#/';
  } catch (e) { console.error(e); app.innerHTML = `<div class="empty">Something went wrong: ${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);
window.addEventListener('spark:start', e => { const d = e.detail; if (d.findRated) { location.hash = '#/rated?go=' + Date.now(); } else { pendingSetup = d; if (location.hash === '#/game') route(); else location.hash = '#/game'; } });

function startGame(setup) { pendingSetup = setup; if (location.hash === '#/game') route(); else location.hash = '#/game'; }

// ---------- helpers ----------
function sparkline(vals, w = 220, hh = 48) {
  if (vals.length < 2) return `<svg width="${w}" height="${hh}"></svg>`;
  const mn = Math.min(...vals), mx = Math.max(...vals), span = Math.max(40, mx - mn);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * (w - 6) + 3).toFixed(1)},${(hh - 4 - ((v - mn) / span) * (hh - 8)).toFixed(1)}`).join(' ');
  return `<svg width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><polyline points="${pts}" fill="none" stroke="#d97757" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${pts.split(' ').pop().split(',')[0]}" cy="${pts.split(' ').pop().split(',')[1]}" r="3.5" fill="#d97757"/></svg>`;
}
const when = t => { const d = (Date.now() - t) / 60000; return d < 1 ? 'just now' : d < 60 ? `${Math.round(d)}m ago` : d < 1440 ? `${Math.round(d / 60)}h ago` : `${Math.round(d / 1440)}d ago`; };

// ---------- home ----------
function greeting(st, prof) {
  const cs = courseStats();
  if (!cs.done && !st.games.length) return ['wink', 'Hey! I’m Spark, your chess coach. I built you a path: short interactive lessons, then puzzles, then games I help you review. Tap <b>Start learning</b>.'];
  const due = dueReviewCount();
  const last = st.games[st.games.length - 1];
  if (last && !last.analysis) return ['think', 'Your last game has not been analyzed yet. That is where the learning happens. Want to look at it together?'];
  if (due) return ['happy', `You have ${due} puzzle${due > 1 ? 's' : ''} due for review. A few minutes now saves relearning later.`];
  if (prof.weakest[0]) return ['think', `Your biggest leak right now: <b>${esc(prof.weakest[0].label.toLowerCase())}</b>. I put a plan for it below.`];
  if (!streakInfo().doneToday) return ['cool', 'Ready for today’s training? One lesson and a few puzzles keeps your streak alive.'];
  return ['cool', 'You’re all caught up. Play another game, or sharpen up with some puzzles.'];
}

function viewHome() {
  const st = load(), prof = profile(), plan = dailyPlan();
  const prov = isProvisional(st.ratedGames);
  const [mood, text] = greeting(st, prof);
  const recent = st.games.slice(-5).reverse();
  const nx = nextLessonIndex(), cs = courseStats(), sk = streakInfo(), skills = skillStats(), opens = openingStats().slice(0, 4);
  const L = nx >= 0 ? ALL_LESSONS[nx] : null;
  app.innerHTML = `
  <section class="hero">
    <div class="hero-mascot">${mascot(mood, 110, 'bob')}</div>
    <div class="hero-text"><div class="bubble big">${text}</div>
      <div class="row gap wrap" style="margin-top:14px">
        ${L ? `<a class="btn primary lg" href="#/course/${L.id}">${cs.done ? 'Continue' : 'Start learning'}: ${esc(L.title)}</a>` : ''}
        <a class="btn ${L ? '' : 'primary'} lg" href="#/rated">Rated game</a>
        <a class="btn lg" href="#/puzzles">Puzzles</a>
        <a class="btn lg" href="#/play">Bots</a>
      </div></div>
  </section>
  <section class="grid2">
    <div class="card"><div class="card-h row between"><span>Today’s training</span><span class="streak">${sk.n ? '🔥 ' + sk.n + ' day' + (sk.n > 1 ? 's' : '') : ''}</span></div>
      <ol class="plan">${plan.map(p => `<li><a href="${p.href}"><b>${esc(p.title)}</b><span class="muted small">${esc(p.why)}</span></a><span class="min">${Math.round(p.minutes)}m</span></li>`).join('')}</ol></div>
    <div class="card"><div class="card-h">Your level</div>
      <div class="lvl-row">
        <div><div class="muted small">Rating${prov ? ' (placement)' : ''}</div><div class="rating-n">${st.ratedGames ? st.rating + (prov ? '<span class="q">?</span>' : '') : '—'}</div><div class="muted small">${st.ratedGames ? `${titleFor(st.rating)}${st.sd ? ` · ±${Math.round(st.sd / 10) * 10}` : ''}` : 'Not rated yet'}</div></div>
        <div><div class="muted small">Puzzles</div><div class="rating-n">${Math.round(st.puzzle.rating)}</div><div class="muted small">${st.puzzle.solved} solved</div></div>
        <div><div class="muted small">Accuracy</div><div class="rating-n">${prof.accuracy != null ? prof.accuracy.toFixed(0) + '<span class="unit">%</span>' : '—'}</div><div class="muted small">${prof.games ? `${prof.games} game${prof.games > 1 ? 's' : ''}` : 'analyze a game'}</div></div>
      </div>
      <div style="margin-top:8px">${sparkline([st.startRating || 800, ...st.ratingHistory.map(r => r.rating)], 280, 44)}</div>
      <div class="muted small">${st.ratedGames ? (prov ? `Placement ${st.ratedGames}/${PLACEMENT_GAMES}: your rating settles after ${PLACEMENT_GAMES} games.` : `Peak ${st.peak}.`) : 'Play a rated game and Spark will estimate your strength, honestly and quickly.'}</div>
    </div>
  </section>
  <section class="card"><div class="card-h row between"><span>Skills</span><a class="small" href="#/puzzles">All puzzles</a></div>
    <div class="skills">${skills.map(k => `<a class="skill" href="#/puzzles?theme=${k.practice}"><div class="row between"><b>${esc(k.label)}</b><span class="lv">Lv ${k.lvl}</span></div><div class="bar"><i style="width:${Math.round(k.prog * 100)}%;background:hsl(${20 + k.lvl * 25} 60% 55%)"></i></div><div class="muted small">${k.ok} solved${k.acc != null ? ` · ${Math.round(k.acc * 100)}% clean` : ''}</div></a>`).join('')}</div>
    <div class="muted small" style="margin-top:8px">Levels grow as you solve puzzles of that type cleanly (no hints, no mistakes).</div></section>
  <section class="grid2">
    <div class="card"><div class="card-h">What to improve</div>
      ${prof.moves >= 20 ? prof.areas.map(a => `<div class="bar-row"><div class="bar-l">${esc(a.label)}<span class="muted small">${a.count} in ${prof.moves} moves</span></div><div class="bar"><i style="width:${a.score}%;background:${a.score > 80 ? '#7fb069' : a.score > 60 ? '#e6b84c' : '#d1403a'}"></i></div></div>`).join('')
        : `<p class="muted">Your weakness profile appears after about 20 analyzed moves. Play a game, press <b>Analyze</b>, and Spark will track where you lose points.</p>`}
      ${prof.weakest[0] ? `<div class="row gap" style="margin-top:10px"><a class="btn sm" href="#/puzzles?theme=${prof.weakest[0].theme}">Puzzles for this</a><a class="btn sm" href="#/learn">Course</a></div>` : ''}</div>
    <div class="card"><div class="card-h">Your openings</div>
      ${opens.length ? opens.map(o => `<div class="op-row"><div><b>${esc(o.name)}</b> <span class="muted small">as ${o.color}</span><div class="muted small">${o.n} game${o.n > 1 ? 's' : ''} · book for ~${o.avgBook.toFixed(1)} moves${o.acc != null ? ` · ${Math.round(o.acc)}% accuracy after book` : ''}</div></div><div class="op-sc ${o.score / o.n >= .55 ? 'up' : o.score / o.n < .4 ? 'down' : ''}">${Math.round(o.score / o.n * 100)}%</div></div>`).join('')
        : `<p class="muted">Analyze a game and Spark tells you which openings you play, how long you stay in book, and where you leave it.</p>`}</div>
  </section>
  <section class="card"><div class="card-h row between"><span>Recent games</span><a class="small" href="#/games">All games</a></div>
    ${recent.length ? recent.map(gameRow).join('') : '<p class="muted">No games yet.</p>'}</section>
  <footer class="foot"><button class="lnk" id="fSound">Sound: ${st.settings.sound ? 'on' : 'off'}</button> · <button class="lnk" id="fExp">Export data</button> · <button class="lnk" id="fImp">Import data</button> · <button class="lnk" id="fReset">Reset</button>
    <div class="muted small">Build ${BUILD} · Stockfish 18 (GPL) runs in your browser. Piece art: Cburnett (CC BY-SA). Opening names: Lichess chess-openings (CC0) via chess-openings-graph. Progress is saved on this device.</div></footer>`;
  wireFooter();
}
function gameRow(g) {
  const res = g.score === 1 ? ['Win', 'win'] : g.score === 0.5 ? ['Draw', 'draw'] : ['Loss', 'loss'];
  const acc = g.analysis ? g.analysis.acc[g.color === 'white' ? 'w' : 'b'] : null;
  return `<a class="grow" href="#/review/${g.id}"><span class="res ${res[1]}">${res[0]}</span><span class="g-opp"><b>${esc(g.opponent.name)}</b> <span class="muted small">${g.rated ? (g.delta != null ? (g.delta >= 0 ? '+' : '') + g.delta + ' · opp ' + g.opponent.elo : 'rated') : g.opponent.elo >= 3000 ? 'engine' : g.opponent.elo}</span></span><span class="muted small">${esc(g.analysis?.opening || '')}</span><span class="muted small">${acc != null ? acc + '% acc' : 'not analyzed'}</span><span class="muted small">${when(g.date)}</span></a>`;
}
function wireFooter() {
  const st = load();
  $('#fSound').onclick = () => { st.settings.sound = !st.settings.sound; save(); viewHome(); };
  $('#fExp').onclick = () => { const blob = new Blob([exportData()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'spark-chess-backup.json'; a.click(); };
  $('#fImp').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json'; i.onchange = async () => { try { importData(await i.files[0].text()); toast('Imported.'); viewHome(); } catch (e) { toast('Import failed: ' + e.message); } }; i.click(); };
  $('#fReset').onclick = () => { if (confirm('Delete all games, ratings and puzzle progress on this device?')) { reset(); viewHome(); } };
}

function viewGames() {
  const st = load();
  app.innerHTML = `<h1>All games</h1><div class="card">${st.games.length ? st.games.slice().reverse().map(gameRow).join('') : '<p class="muted">No games yet.</p>'}</div>`;
}

// ---------- play vs bots ----------
function optionsBar() {
  return `<div class="options">
    <div><div class="muted small">Play as</div><div class="seg" data-k="color">${[['w', 'White'], ['random', 'Random'], ['b', 'Black']].map(([v, l]) => `<button data-v="${v}" class="${prefs.color === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div><div class="muted small">Time</div><div class="seg" data-k="tc">${[['0', '∞'], ['5+0', '5+0'], ['10+0', '10+0'], ['15+10', '15+10']].map(([v, l]) => `<button data-v="${v}" class="${prefs.tc === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div><div class="muted small">Spark coach</div><div class="seg" data-k="assist">${[['true', 'On'], ['false', 'Off']].map(([v, l]) => `<button data-v="${v}" class="${String(prefs.assist) === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
  </div>`;
}
function wireOptions(root) {
  root.querySelectorAll('.seg[data-k]').forEach(seg => seg.querySelectorAll('button').forEach(b => b.onclick = () => {
    const k = seg.dataset.k; prefs[k] = k === 'assist' ? b.dataset.v === 'true' : b.dataset.v;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  }));
}
function viewPlay() {
  app.innerHTML = `<h1>Play a bot</h1><p class="muted">Practice mode: ratings are visible, Spark can give hints and live feedback, and takebacks are allowed.</p>
    ${optionsBar()}
    <div class="bots">${ROSTER.map(b => `<button class="bot-card ${b.special ? 'special' : ''}" data-id="${b.id}">
      <div class="av">${b.special ? mascot('smug', 64) : avatar(b, 64)}</div>
      <div class="bot-info"><div class="name">${esc(b.name)} <span class="elo">${b.special ? '∞' : b.elo}</span></div><div class="muted small">${esc(b.blurb)}</div></div></button>`).join('')}</div>`;
  wireOptions(app);
  app.querySelectorAll('.bot-card').forEach(c => c.onclick = () => {
    const bot = ROSTER.find(b => b.id === c.dataset.id);
    startGame({ bot, rated: false, color: prefs.color, tc: TCS[prefs.tc], assist: prefs.assist });
  });
}

// ---------- rated matchmaking ----------
function viewRated(params) {
  const st = load(), prov = isProvisional(st.ratedGames);
  app.innerHTML = `<div class="rated">
    <div id="rface">${mascot('wink', 120, 'bob')}</div>
    <h1>Rated game</h1>
    <p class="muted">${prov ? `Placement: ${st.ratedGames}/${PLACEMENT_GAMES} games played. Spark finds your level quickly, so your rating moves a lot at first.` : 'You’ll face a random opponent near your level. Their rating stays hidden until the game ends. Sometimes they are much stronger.'}</p>
    <div class="rating-n big">${st.ratedGames ? st.rating + (prov ? '<span class="q">?</span>' : '') : '?'}</div>
    <div class="options center"><div><div class="muted small">Time</div><div class="seg" data-k="tc">${[['5+3', '5+3'], ['10+0', '10+0'], ['15+10', '15+10'], ['0', '∞']].map(([v, l]) => `<button data-v="${v}" class="${prefs.rtc === v || (!prefs.rtc && v === '10+0') ? 'on' : ''}">${l}</button>`).join('')}</div></div></div>
    <button class="btn primary lg" id="find">Find opponent</button>
    <div class="muted small" id="status" style="margin-top:12px;min-height:20px"></div>
    <p class="muted small">No hints, no takebacks. Leaving a game counts as a loss.</p>
  </div>`;
  app.querySelector('.seg').querySelectorAll('button').forEach(b => b.onclick = () => { prefs.rtc = b.dataset.v; app.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); });
  let timers = [];
  cleanup = () => timers.forEach(clearTimeout);
  const find = () => {
    $('#find').disabled = true;
    const status = $('#status'), face = $('#rface');
    const msgs = ['Searching for an opponent…', 'Checking the lobby…', 'Pairing by skill…'];
    face.innerHTML = mascot('think', 120, 'bob');
    msgs.forEach((m, i) => timers.push(setTimeout(() => { status.textContent = m; sfx.tick(); }, i * 650)));
    timers.push(setTimeout(() => {
      const bot = makeRatedOpponent(st.rating, st.ratedGames);
      status.innerHTML = `Opponent found: <b>${esc(bot.name)}</b>`;
      face.innerHTML = avatar(bot, 120);
      sfx.start();
      const tcKey = prefs.rtc || '10+0';
      timers.push(setTimeout(() => startGame({ bot, rated: true, color: 'random', tc: TCS[tcKey], assist: false }), 1000));
    }, 2000));
  };
  $('#find').onclick = find;
  if (params.get('go')) find();
}

// ---------- lessons ----------
function viewLessons() {
  const st = load(), prof = profile();
  const rec = new Set((prof.weakest || []).flatMap(w => ({ hanging: ['blunder-check'], tactic: ['forks', 'skewers'], mate: ['back-rank'], conversion: ['converting'], defense: ['calculation'], positional: ['calculation'] }[w.key] || [])));
  app.innerHTML = `<h1>Lessons</h1><p class="muted">Short and practical. Each has a position to solve. Lessons matching your weak spots are marked.</p>
    <div class="lessons">${LESSONS.map(l => `<a class="lesson-card" href="#/lesson/${l.id}"><div class="row between"><b>${esc(l.title)}</b>${st.lessonsDone[l.id] ? '<span class="pill ok">done</span>' : rec.has(l.id) ? '<span class="pill">for you</span>' : ''}</div><div class="muted small">${esc(l.blurb)}</div><div class="muted small">${l.minutes} min</div></a>`).join('')}</div>`;
}
async function viewLesson(id) {
  const L = LESSON_BY_ID[id]; if (!L) { location.hash = '#/lessons'; return; }
  await ready();
  const st = load();
  app.innerHTML = `<a class="small" href="#/lessons">← Reads</a><article class="lesson"><h1>${esc(L.title)}</h1><p class="lead">${esc(L.blurb)}</p><div id="lbody"></div>
    <div style="margin-top:24px"><button class="btn primary" id="done">${st.lessonsDone[id] ? 'Completed ✓' : 'Mark as done'}</button> <a class="btn" href="#/puzzles${{ forks: '?theme=fork', skewers: '?theme=winMaterial', 'back-rank': '?theme=backRank', 'blunder-check': '?theme=hangingPiece' }[id] || ''}">Practice puzzles</a></div></article>`;
  const body = $('#lbody'), boards = [];
  for (const b of L.body) {
    if (b.h) body.appendChild(h(`<h3>${esc(b.h)}</h3>`));
    else if (b.p) body.appendChild(h(`<p>${b.p}</p>`));
    else if (b.list) body.appendChild(h(`<ul>${b.list.map(x => `<li>${x}</li>`).join('')}</ul>`));
    else if (b.board) {
      const fig = h(`<figure class="diagram"><div class="mini-board"></div><figcaption>${esc(b.board.caption || '')}</figcaption></figure>`);
      body.appendChild(fig);
      const bd = new Board($('.mini-board', fig), { flipped: b.board.fen.split(' ')[1] === 'b' && false });
      bd.setFen(b.board.fen, false); bd.setArrows((b.board.arrows || []).map(([from, to]) => ({ from, to, color: '#d97757' })));
      boards.push(bd);
    } else if (b.tryit) {
      const box = h('<div class="tryit"></div>'); body.appendChild(box);
      boards.push(await mountMiniPuzzle(box, b.tryit));
    }
  }
  $('#done').onclick = () => { st.lessonsDone[id] = true; save(); $('#done').textContent = 'Completed ✓'; toast('Lesson marked as done.'); };
  cleanup = () => boards.forEach(b => (b.destroy ? b.destroy() : b.ctl?.board?.destroy?.()));
}

// ---------- settings ----------
const BOARDS = { sand: ['#ead9bd', '#b48a64'], green: ['#eeeed2', '#769656'], blue: ['#dee3e6', '#8ca2ad'], slate: ['#c9ced6', '#5f6b7a'], walnut: ['#e0c9a6', '#8b5a3c'], rose: ['#f1dede', '#b97a82'] };
function applySettings() {
  const s = load().settings;
  document.body.dataset.board = s.board || 'sand';
  setPieceSet(s.pieces || 'classic');
}
function openSettings() {
  const st = load(), s = st.settings;
  const m = modal(`<h2>Settings</h2>
    <div class="set-row"><div class="muted small">Board</div><div class="swatches">${Object.entries(BOARDS).map(([k, [l, d]]) => `<button class="sw ${s.board === k ? 'on' : ''}" data-board="${k}" title="${k}"><i style="background:linear-gradient(135deg,${l} 50%,${d} 50%)"></i></button>`).join('')}</div></div>
    <div class="set-row"><div class="muted small">Pieces</div><div class="seg" id="pset">${[['classic', 'Classic'], ['staunty', 'Staunty']].map(([k, l]) => `<button data-p="${k}" class="${(s.pieces || 'classic') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="set-row"><div class="muted small">Sound</div><div class="seg" id="sset">${[['1', 'On'], ['0', 'Off']].map(([k, l]) => `<button data-s="${k}" class="${(s.sound ? '1' : '0') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="set-row"><div class="muted small">Volume</div><input type="range" id="vol" min="0" max="100" value="${Math.round((s.volume ?? 0.9) * 100)}"></div>
    <div class="set-row"><div class="muted small">Bot difficulty: <b id="calv">${(s.calib ?? DEFAULT_CALIB) > 0 ? '+' : ''}${s.calib ?? DEFAULT_CALIB}</b> <span class="muted">(left = easier bots, right = harder)</span></div><input type="range" id="calib" min="-700" max="100" step="50" value="${s.calib ?? DEFAULT_CALIB}"></div>
    <div class="set-row"><button class="btn sm" id="resetRating">Reset rating &amp; redo placement</button><div class="muted small">Keeps your games and puzzle progress.</div></div>
    <p class="muted small">Staunty pieces by sadsnake1 (CC BY-NC-SA).</p>`);
  m.querySelectorAll('[data-board]').forEach(b => b.onclick = () => { s.board = b.dataset.board; save(); applySettings(); m.querySelectorAll('[data-board]').forEach(x => x.classList.toggle('on', x === b)); });
  m.querySelectorAll('#pset button').forEach(b => b.onclick = () => { s.pieces = b.dataset.p; save(); applySettings(); m.querySelectorAll('#pset button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#calib', m).oninput = e => { s.calib = +e.target.value; $('#calv', m).textContent = (s.calib > 0 ? '+' : '') + s.calib; save(); };
  $('#resetRating', m).onclick = () => { if (confirm('Reset your rating and redo placement?')) { st.rating = 800; st.startRating = 800; st.peak = 800; st.ratedGames = 0; st.ratingHistory = []; st.sd = null; st.onboarded = false; save(); m.remove(); route(); maybeOnboard(); } };
  $('#vol', m).oninput = e => { s.volume = e.target.value / 100; save(); }; $('#vol', m).onchange = () => sfx.capture();
  m.querySelectorAll('#sset button').forEach(b => b.onclick = () => { s.sound = b.dataset.s === '1'; save(); m.querySelectorAll('#sset button').forEach(x => x.classList.toggle('on', x === b)); if (s.sound) sfx.good(); });
}

// ---------- first-run: where are you starting? ----------
const LEVELS = [
  ['I’m brand new', 'Teach me from the very start.', 400, 0],
  ['I know how the pieces move', 'But the rules and tactics are shaky.', 500, 1],
  ['I play casually', 'I know the rules and play some games.', 700, 2],
  ['I play regularly', 'I know some openings and tactics. I want to improve.', 1000, 3],
];
function maybeOnboard() {
  const st = load();
  if (st.onboarded) return;
  if (st.games.length || courseStats().done) { st.onboarded = true; save(); return; }
  const m = modal(`<div class="onb"><div style="text-align:center">${mascot('wink', 84, 'bob')}</div><h2 style="text-align:center">Where are you starting?</h2>
    <p class="muted small" style="text-align:center">This sets your starting rating and where the course begins. It adjusts quickly as you play.</p>
    ${LEVELS.map((l, i) => `<button class="opt" data-i="${i}"><b>${esc(l[0])}</b><div class="muted small">${esc(l[1])}</div></button>`).join('')}</div>`, { closable: false });
  m.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const [, , r, u] = LEVELS[+b.dataset.i];
    st.rating = st.startRating = st.peak = r; st.puzzle.rating = r + 100; st.onboarded = true;
    st.course = { done: {}, xp: 0, streak: { n: 0, last: '' }, startUnit: u };
    save(); m.remove(); route();
  });
}

// ---------- auto-update: reload when the server has a newer version ----------
let seenVersion = null;
async function checkVersion() {
  try {
    const r = await fetch('version.json?_=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.json()).v;
    if (seenVersion && v !== seenVersion) {
      const playing = location.hash.startsWith('#/game');
      if (playing) return;                         // never interrupt a game; check again later
      toast('Updating Spark Chess…'); setTimeout(() => location.reload(), 900);
    }
    seenVersion = seenVersion || v;
  } catch { /* offline or no version file */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
setInterval(checkVersion, 5 * 60 * 1000);

// ---------- boot ----------
(async function boot() {
  await ready();
  $('#logo').innerHTML = mascot('happy', 34);
  applySettings(); loadBook();
  $('#gear').onclick = openSettings;
  route(); maybeOnboard(); checkVersion();
})();
