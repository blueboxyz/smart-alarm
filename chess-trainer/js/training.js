// Turns your analyzed games into a weakness profile and a daily plan.
import { load } from './store.js';
import { isFlawed, accuracyOf } from './analysis.js';
import { AREA_LESSONS } from './lessons.js';
import { nextLessonIndex, streakInfo, courseStats } from './course.js';
import { ALL_LESSONS } from './course-data.js';

export const AREAS = {
  hanging:    { label: 'Blunder checking', desc: 'Leaving pieces en prise', theme: 'hangingPiece' },
  tactic:     { label: 'Tactical vision', desc: 'Missing forks, shots and forcing moves', theme: 'fork' },
  mate:       { label: 'Mates & king safety', desc: 'Missed mates, allowed mates', theme: 'backRank' },
  conversion: { label: 'Converting advantages', desc: 'Letting winning positions slip', theme: 'winMaterial' },
  defense:    { label: 'Defense', desc: 'Worsening bad positions', theme: 'defense' },
  positional: { label: 'Positional judgment', desc: 'Quiet-move inaccuracies', theme: 'middlegame' },
};
export const PHASES = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

export function analyzedGames() { return load().games.filter(g => g.analysis && g.analysis.moves); }

export function profile(maxGames = 15) {
  const games = analyzedGames().slice(-maxGames);
  const area = Object.fromEntries(Object.keys(AREAS).map(k => [k, 0]));
  const phase = { opening: { n: 0, acc: 0, flaw: 0 }, middlegame: { n: 0, acc: 0, flaw: 0 }, endgame: { n: 0, acc: 0, flaw: 0 } };
  let moves = 0, flawed = 0, blunders = 0, accSum = 0;
  for (const g of games) {
    const me = g.color === 'white' ? 'w' : 'b';
    for (const m of g.analysis.moves) {
      if (m.mover !== me || m.cls === 'book' || m.cls === 'forced') continue;
      moves++; const a = accuracyOf(m.loss); accSum += a;
      const ph = phase[m.phase]; ph.n++; ph.acc += a;
      if (isFlawed(m.cls)) {
        flawed++; ph.flaw++;
        if (m.cls === 'blunder') blunders++;
        const t = m.tags[0] || 'positional'; area[t] = (area[t] || 0) + 1;
      }
    }
  }
  const rows = Object.entries(AREAS).map(([key, meta]) => {
    const count = area[key] || 0;
    const rate = moves ? (count / moves) * 100 : 0;
    return { key, ...meta, count, rate, score: Math.max(0, Math.round(100 - rate * 14)) };
  }).sort((a, b) => b.rate - a.rate);
  return {
    games: games.length, moves, flawed, blunders,
    accuracy: moves ? accSum / moves : null,
    areas: rows,
    phases: Object.fromEntries(Object.entries(phase).map(([k, v]) => [k, { n: v.n, acc: v.n ? v.acc / v.n : null, flaw: v.flaw }])),
    weakest: moves >= 20 ? rows.filter(r => r.count > 0).slice(0, 3) : [],
  };
}

export function dueReviewCount() {
  const now = Date.now();
  return Object.values(load().puzzle.srs).filter(s => s.due <= now).length;
}

/** Daily plan: what to do right now, ordered. */
export function dailyPlan() {
  const st = load(), prof = profile();
  const plan = [];
  const nx = nextLessonIndex(); const sk = streakInfo();
  if (nx >= 0 && !sk.doneToday) plan.push({ kind: 'course', title: `Lesson: ${ALL_LESSONS[nx].title}`, why: `Unit ${ALL_LESSONS[nx].ui + 1} · ${ALL_LESSONS[nx].unit.title}. Short, interactive, about 3 minutes.`, href: `#/course/${ALL_LESSONS[nx].id}`, minutes: 3 });
  const due = dueReviewCount();
  if (due) plan.push({ kind: 'review', title: `Review ${due} puzzle${due > 1 ? 's' : ''} that are due`, why: 'Spaced repetition: failed puzzles and your own game mistakes come back right before you would forget them.', href: '#/puzzles?mode=review', minutes: Math.min(10, due * 1.5) });
  if (st.ratedGames + st.games.length === 0) {
    plan.push({ kind: 'play', title: 'Play your placement game', why: 'One rated game gives Spark a first read of your level. Opponent strength stays hidden.', href: '#/rated', minutes: 15 });
  }
  const unanalyzed = st.games.filter(g => !g.analysis).slice(-1)[0];
  if (unanalyzed) plan.push({ kind: 'review-game', title: 'Analyze your last game', why: 'Reviewing games is the highest-value habit. It also feeds your weakness profile.', href: `#/review/${unanalyzed.id}`, minutes: 8 });
  if (prof.weakest.length) {
    const w = prof.weakest[0];
    plan.push({ kind: 'puzzle', title: `10 puzzles: ${w.label.toLowerCase()}`, why: `${w.desc} showed up in ${w.count} of your recent moves (${w.rate.toFixed(1)} per 100).`, href: `#/puzzles?theme=${w.theme}`, minutes: 10 });
    const lesson = (AREA_LESSONS[w.key] || [])[0];
    if (lesson && !st.lessonsDone[lesson]) plan.push({ kind: 'lesson', title: 'Lesson to read', lessonId: lesson, why: `Targets your weakest area.`, href: `#/lesson/${lesson}`, minutes: 5 });
  } else {
    plan.push({ kind: 'puzzle', title: '10 rated puzzles', why: 'Tactics volume is the biggest lever for most players below 2000.', href: '#/puzzles', minutes: 10 });
  }
  plan.push({ kind: 'play', title: 'Play one rated game, then analyze it', why: 'Slow games (10+ min) let you practice the thinking process. Review every game.', href: '#/rated', minutes: 15 });
  return plan.slice(0, 5);
}

// ---- skills (like a skill tree): levels come from puzzles you solved cleanly, per theme
export const SKILLS = [
  { key: 'mate', label: 'Checkmates', themes: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'backRank', 'backRankMate', 'smotheredMate'], practice: 'mateIn2' },
  { key: 'fork', label: 'Forks', themes: ['fork'], practice: 'fork' },
  { key: 'pin', label: 'Pins & skewers', themes: ['pin', 'skewer'], practice: 'pin' },
  { key: 'hang', label: 'Free material', themes: ['hangingPiece', 'capture', 'winMaterial', 'advantage', 'trappedPiece'], practice: 'hangingPiece' },
  { key: 'combo', label: 'Combinations', themes: ['sacrifice', 'discoveredAttack', 'deflection', 'attraction', 'quietMove', 'doubleCheck'], practice: 'sacrifice' },
  { key: 'end', label: 'Endgames', themes: ['endgame', 'pawnEndgame', 'rookEndgame', 'promotion'], practice: 'endgame' },
  { key: 'def', label: 'Defense', themes: ['defense', 'defensiveMove'], practice: 'defensiveMove' },
];
const LV = [0, 4, 12, 25, 45, 75, 120];
export function skillStats() {
  const T = load().puzzle.themes || {};
  return SKILLS.map(sk => {
    let n = 0, ok = 0;
    for (const t of sk.themes) { n += T[t]?.n || 0; ok += T[t]?.ok || 0; }
    let lvl = 0; while (lvl < LV.length - 1 && ok >= LV[lvl + 1]) lvl++;
    const next = lvl < LV.length - 1 ? LV[lvl + 1] : null;
    return { ...sk, n, ok, lvl, next, prog: next ? (ok - LV[lvl]) / (next - LV[lvl]) : 1, acc: n >= 5 ? ok / n : null };
  });
}

// ---- your openings (from analyzed games)
export function openingStats() {
  const by = {};
  for (const g of analyzedGames()) {
    const a = g.analysis; const fam = (a.opening || 'Unknown opening').split(':')[0];
    const key = fam + '|' + g.color;
    const o = by[key] || (by[key] = { name: fam, color: g.color, n: 0, score: 0, book: 0, offAcc: [], eco: a.eco });
    const me = g.color === 'white' ? 'w' : 'b';
    o.n++; o.score += g.score; o.book += (a.bookPlies || 0) / 2;
    const mine = a.moves.filter(m => m.mover === me && m.phase === 'opening' && m.cls !== 'book');
    if (mine.length) o.offAcc.push(mine.reduce((t, m) => t + accuracyOf(m.loss), 0) / mine.length);
  }
  return Object.values(by).map(o => ({ ...o, avgBook: o.book / o.n, acc: o.offAcc.length ? o.offAcc.reduce((a, b) => a + b, 0) / o.offAcc.length : null })).sort((a, b) => b.n - a.n);
}
