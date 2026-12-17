// The guided course: a Duolingo-style path of short lessons, plus the lesson player.
import { Chess } from '../vendor/chess.js';
import { Board } from './board.js';
import { Runner, bank, whyBlock } from './puzzles.js';
import { load, save } from './store.js';
import { $, h, esc, ready, confetti, toast } from './ui-util.js';
import { mascot } from './mascot.js';
import { sfx } from './sound.js';
import { UNITS, ALL_LESSONS, LESSON_INDEX } from './course-data.js';

// ---------- progress ----------
export function course() {
  const st = load();
  if (!st.course) st.course = { done: {}, xp: 0, streak: { n: 0, last: '' }, startUnit: 0 };
  return st.course;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function streakInfo() {
  const c = course(), s = c.streak;
  const y = new Date(Date.now() - 86400000); const ys = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
  const alive = s.last === today() || s.last === ys;
  return { n: alive ? s.n : 0, doneToday: s.last === today() };
}
export function isUnlocked(i) {
  const c = course(), L = ALL_LESSONS[i];
  if (c.done[L.id] || L.ui < (c.startUnit || 0)) return true;
  const firstOfStart = ALL_LESSONS.findIndex(x => x.ui === (c.startUnit || 0));
  if (i <= firstOfStart) return true;
  return !!c.done[ALL_LESSONS[i - 1].id] || ALL_LESSONS[i - 1].ui < (c.startUnit || 0) && L.ui === (c.startUnit || 0) && L.li === 0;
}
export function nextLessonIndex() {
  const c = course();
  const first = ALL_LESSONS.findIndex(x => x.ui >= (c.startUnit || 0));
  for (let i = Math.max(0, first); i < ALL_LESSONS.length; i++) if (!c.done[ALL_LESSONS[i].id]) return i;
  return -1;
}
export const courseStats = () => { const c = course(); const total = ALL_LESSONS.length; const done = ALL_LESSONS.filter(l => c.done[l.id]).length; return { done, total, xp: c.xp }; };

// ---------- the path ----------
export function viewCourse(app) {
  const c = course(), nx = nextLessonIndex(), sk = streakInfo(), cs = courseStats();
  const nextL = nx >= 0 ? ALL_LESSONS[nx] : null;
  app.innerHTML = `
  <div class="course-head card">
    <div class="ch-main">
      <div class="muted small">Your course</div>
      <h1>${nextL ? `Next: ${esc(nextL.title)}` : 'Course complete!'}</h1>
      <div class="muted small">${nextL ? `Unit ${nextL.ui + 1} · ${esc(nextL.unit.title)}` : 'Review any lesson, or keep training with puzzles.'}</div>
      ${nextL ? `<a class="btn primary lg" href="#/course/${nextL.id}" style="margin-top:12px">${cs.done ? 'Continue' : 'Start learning'}</a>` : ''}
    </div>
    <div class="ch-stats"><div><b>${sk.n}</b><span class="muted small">day streak${sk.n && !sk.doneToday ? ' · practice today!' : ''}</span></div><div><b>${c.xp}</b><span class="muted small">XP</span></div><div><b>${cs.done}/${cs.total}</b><span class="muted small">lessons</span></div></div>
  </div>
  ${(c.startUnit || 0) > 0 ? `<div class="muted small" style="margin:6px 4px">You skipped ahead to unit ${c.startUnit + 1}. Earlier lessons are open if you want a refresher.</div>` : ''}
  ${UNITS.map((u, ui) => `
    <section class="unit" style="--hue:${u.hue}">
      <div class="unit-h"><div><div class="unit-n">Unit ${ui + 1}</div><b>${esc(u.title)}</b><div class="muted small">${esc(u.sub)}</div></div><div class="unit-p muted small">${u.lessons.filter(l => c.done[l.id]).length}/${u.lessons.length}</div></div>
      <div class="path">${u.lessons.map((l, li) => {
        const idx = LESSON_INDEX[l.id], done = c.done[l.id], open = isUnlocked(idx), cur = idx === nx;
        const stars = done ? '★'.repeat(done.stars) + '<span class="off">' + '★'.repeat(3 - done.stars) + '</span>' : '';
        return `<a class="node ${done ? 'done' : cur ? 'cur' : open ? 'open' : 'lock'}" ${open ? `href="#/course/${l.id}"` : ''} style="--off:${[0, 34, 52, 34][li % 4]}px">
          <span class="dot">${done ? '✓' : open ? li + 1 : '🔒'}</span><span class="nl"><b>${esc(l.title)}</b><span class="stars">${stars}</span></span></a>`;
      }).join('')}</div>
    </section>`).join('')}
  <div class="row gap" style="margin:18px 0"><a class="btn" href="#/lessons">Deep-dive reads</a>${(c.startUnit || 0) > 0 || cs.done ? '<button class="btn ghost" id="cReset">Reset course progress</button>' : ''}</div>`;
  const r = $('#cReset', app); if (r) r.onclick = () => { if (confirm('Reset all course progress (lessons, XP, streak)?')) { delete load().course; save(); viewCourse(app); } };
}

// ---------- the lesson player ----------
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const GOOD = ['Nice!', 'Correct!', 'Exactly!', 'You got it!', 'Well done!', 'Sharp!'];
const OOPS = ['Not quite.', 'Close, try again.', 'Hmm, not that one.'];
const pick = a => a[Math.floor(Math.random() * a.length)];

async function expandSteps(raw) {
  const out = [];
  for (const s of raw) {
    if (s.t !== 'bank') { out.push(s); continue; }
    let data = [];
    try { data = await bank(); } catch { /* offline */ }
    const pool = data.filter(p => p.themes.includes(s.theme) && p.rating <= (s.max || 1200) && p.moves.length <= 4).sort((a, b) => a.rating - b.rating);
    const take = pool.slice(0, Math.max(s.n * 4, 8));
    const chosen = [];
    while (chosen.length < Math.min(s.n, take.length)) { const p = take.splice(Math.floor(Math.random() * take.length), 1)[0]; chosen.push(p); }
    chosen.forEach((p, i) => out.push({ t: 'move', real: p, q: `Real puzzle ${i + 1} of ${chosen.length}: find the best move for ${p.fen.split(' ')[1] === 'w' ? 'White' : 'Black'}.`, fen: p.fen, line: p.moves, accept: null, hint: '', why: '' }));
  }
  return out;
}

export async function mountLesson(app, id) {
  const idx = LESSON_INDEX[id];
  if (idx == null) { location.hash = '#/learn'; return null; }
  await ready();
  const L = ALL_LESSONS[idx];
  const steps = await expandSteps(L.steps);
  let i = 0, mistakes = 0, board = null, runner = null, picks = new Set(), hintN = 0, locked = false;
  const c = course();

  app.innerHTML = `<div class="lr">
    <div class="lr-top"><button class="lr-x" id="lrX" title="Exit lesson">✕</button><div class="lr-bar"><i id="lrBar"></i></div><span class="lr-m muted small" id="lrM"></span></div>
    <div class="lr-main"><div class="lr-title" id="lrT"></div><div class="lr-q" id="lrQ"></div><div class="lr-board-wrap"><div class="lr-board" id="lrB"></div></div><div class="lr-opts" id="lrO"></div></div>
    <div class="lr-foot" id="lrF"><div class="lr-feed" id="lrFeed"></div><div class="row gap"><button class="btn ghost" id="lrHint" hidden>Hint</button><button class="btn primary lg" id="lrBtn">Continue</button></div></div>
  </div>`;
  $('#lrX', app).onclick = () => { if (confirm('Leave this lesson? Progress in it will be lost.')) location.hash = '#/learn'; };
  const feed = $('#lrFeed', app), btn = $('#lrBtn', app), hintBtn = $('#lrHint', app), boardEl = $('#lrB', app), optsEl = $('#lrO', app);

  const clearBoard = () => { runner?.destroy(); runner = null; board?.destroy?.(); board = null; boardEl.innerHTML = ''; boardEl.className = 'lr-board'; boardEl.parentElement.hidden = true; };
  const setFeed = (kind, html) => { feed.className = 'lr-feed ' + (kind || ''); feed.innerHTML = html || ''; };
  const bar = () => { $('#lrBar', app).style.width = `${(i / steps.length) * 100}%`; $('#lrM', app).textContent = mistakes ? `${mistakes} slip${mistakes > 1 ? 's' : ''}` : ''; };
  const staticBoard = (fen, s = {}) => {
    boardEl.parentElement.hidden = false;
    board = new Board(boardEl, {}); board.setFen(fen, false);
    if (s.fen && s.fen.split(' ')[1] === 'b' && s.flip !== false && s.t === 'move') board.setFlipped(true);
    if (s.arrows) board.setArrows(s.arrows.map(([a, b]) => ({ from: a, to: b, color: '#d97757' })));
    if (s.hl) board.setMark('hint', s.hl);
    return board;
  };
  const ok = (msg) => { sfx.good(); setFeed('ok', `<b>${pick(GOOD)}</b> ${msg || ''}`); };
  const bad = (msg) => { mistakes++; sfx.bad(); setFeed('no', `<b>${pick(OOPS)}</b> ${msg || ''}`); bar(); };
  const cont = (label = 'Continue') => { btn.hidden = false; btn.disabled = false; btn.textContent = label; btn.onclick = () => next(); locked = false; };

  async function next() { i++; if (i >= steps.length) return finish(); show(); }

  function show() {
    clearBoard(); optsEl.innerHTML = ''; setFeed(''); picks = new Set(); hintN = 0; hintBtn.hidden = true; btn.hidden = false; btn.disabled = false; locked = false;
    app.querySelector('.lr-main').scrollTop = 0;
    bar();
    const s = steps[i];
    $('#lrT', app).innerHTML = s.h ? esc(s.h) : '';
    $('#lrQ', app).innerHTML = s.t === 'text' ? s.p : (s.q || '');
    if (s.t === 'text') {
      if (s.fen) staticBoard(s.fen, s);
      cont();
    } else if (s.t === 'quiz') {
      if (s.fen) staticBoard(s.fen, s);
      btn.hidden = true;
      s.o.forEach((o, k) => {
        const b = h(`<button class="opt">${o}</button>`);
        b.onclick = () => {
          if (b.classList.contains('dead')) return;
          if (k === s.a) { b.classList.add('right'); optsEl.querySelectorAll('.opt').forEach(x => x.disabled = true); ok(esc(s.why || '')); cont(); }
          else { b.classList.add('wrong', 'dead'); bad(''); }
        };
        optsEl.appendChild(b);
      });
    } else if (s.t === 'tap') {
      const b = staticBoard(s.fen, s); btn.hidden = true;
      boardEl.onpointerdown = e => {
        if (locked) return; const sq = b.sqFromEvent(e); if (!sq) return;
        if (s.ans.includes(sq)) { locked = true; b.setMark('ok', [sq]); ok(`That’s <b>${sq}</b>.`); cont(); }
        else { b.setMark('no', [sq]); setTimeout(() => b.setMark('no', null), 600); bad(`That was ${sq}.`); }
      };
    } else if (s.t === 'moves') {
      const b = staticBoard(s.fen, s);
      const g = new Chess(s.fen); const targets = new Set(g.moves({ square: s.from, verbose: true }).map(m => m.to));
      b.setMark('sel', [s.from]);
      btn.textContent = 'Check'; btn.onclick = check; btn.hidden = false;
      boardEl.onpointerdown = e => {
        if (locked) return; const sq = b.sqFromEvent(e); if (!sq || sq === s.from) return;
        if (picks.has(sq)) picks.delete(sq); else picks.add(sq);
        b.setMark('pick', [...picks]); b.setMark('no', null);
        setFeed('', picks.size ? `${picks.size} selected` : '');
      };
      function check() {
        if (locked) return;
        const sel = [...picks];
        const extra = sel.filter(x => !targets.has(x));
        const missing = [...targets].filter(x => !picks.has(x));
        const good = s.any ? (!extra.length && sel.length >= s.any) : (!extra.length && !missing.length);
        if (good) { locked = true; b.setMark('pick', null); b.setMark('ok', sel); ok(s.any ? 'All of those are legal moves.' : 'You found every square.'); cont(); return; }
        b.setMark('no', extra);
        const why = extra.length ? `${extra.map(x => `<b>${x}</b>`).join(', ')} ${extra.length > 1 ? 'are' : 'is'} not reachable. Remember blocking pieces and the piece’s movement.` : (s.any ? `Pick at least ${s.any} squares.` : `You missed ${missing.length} square${missing.length > 1 ? 's' : ''}.`);
        bad(why); setTimeout(() => b.setMark('no', null), 900);
      }
    } else if (s.t === 'move') {
      btn.hidden = true; boardEl.parentElement.hidden = false;
      hintBtn.hidden = false;
      let attempts = 0;
      runner = new Runner(boardEl, {
        onProgress: ev => {
          if (ev.type === 'wrong') { attempts++; bad(attempts >= 2 ? 'Tap <b>Hint</b> if you are stuck.' : ''); }
          if (ev.type === 'good') setFeed('ok', '<b>Good.</b> Keep going…');
          if (ev.type === 'solved') {
            const why = s.real ? whyBlock(s.real) : esc(s.why || '');
            ok(why); hintBtn.hidden = true; cont();
          }
        },
      });
      runner.load({ fen: s.fen, moves: s.line, accept: s.accept || undefined, themes: [], id: 'lesson', kind: 'lesson' });
      hintBtn.onclick = () => {
        hintN++;
        if (hintN === 1) { setFeed('hint', `<b>Hint:</b> ${esc(s.hint || 'Look at checks, captures and threats first.')}`); }
        else { runner.hinted = Math.max(runner.hinted || 0, hintN === 2 ? 1 : 2); runner.hint(); }
        if (hintN >= 3) { mistakes++; bar(); }
      };
    }
  }

  async function finish() {
    clearBoard();
    const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
    const first = !c.done[L.id];
    const gain = (first ? 10 : 4) + stars * (first ? 5 : 2);
    const prev = c.done[L.id];
    c.done[L.id] = { stars: Math.max(stars, prev?.stars || 0), t: Date.now() };
    c.xp += gain;
    const s = c.streak, t = today();
    if (s.last !== t) { const y = new Date(Date.now() - 86400000); const ys = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`; s.n = s.last === ys ? s.n + 1 : 1; s.last = t; }
    save();
    sfx.win(); if (stars >= 2) confetti(stars === 3 ? 1.2 : 0.7);
    const nx = nextLessonIndex();
    app.innerHTML = `<div class="lr lr-done">
      ${mascot(stars === 3 ? 'fire' : 'happy', 110, 'bounce')}
      <h1>Lesson complete!</h1>
      <div class="big-stars">${'★'.repeat(stars)}<span class="off">${'★'.repeat(3 - stars)}</span></div>
      <p class="muted">${esc(L.title)} · ${mistakes} slip${mistakes === 1 ? '' : 's'} · <b>+${gain} XP</b> · ${s.n} day streak</p>
      <div class="row gap center wrap" style="margin-top:16px">
        ${nx >= 0 ? `<a class="btn primary lg" href="#/course/${ALL_LESSONS[nx].id}">Next: ${esc(ALL_LESSONS[nx].title)}</a>` : ''}
        <a class="btn lg" href="#/learn">Back to path</a>
        ${stars < 3 ? `<button class="btn ghost" id="again">Try for 3 stars</button>` : ''}
      </div></div>`;
    const ag = $('#again', app); if (ag) ag.onclick = () => mountLesson(app, id);
  }

  show();
  return () => { clearBoard(); };
}
