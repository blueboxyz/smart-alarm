// Everything is saved in the browser (localStorage). Export/import lets you move it between devices.
const KEY = 'sparkchess:v1';
const fresh = () => ({
  v: 1,
  rating: 800, ratedGames: 0, peak: 800, startRating: 800, onboarded: false,
  ratingHistory: [],            // {t, rating, opp, result, delta}
  games: [],                    // saved games (see game.js)
  puzzle: { rating: 900, solved: 0, failed: 0, streak: 0, best: 0, history: [], srs: {}, seen: {} },
  lessonsDone: {},
  settings: { sound: true, board: 'sand', pieces: 'classic' },
});
let state;
export function load() {
  if (state) return state;
  try { state = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { state = fresh(); }
  state.puzzle = Object.assign(fresh().puzzle, state.puzzle);
  state.settings = Object.assign(fresh().settings, state.settings);
  return state;
}
export function save() {
  const s = load();
  try { localStorage.setItem(KEY, JSON.stringify(s)); }
  catch { // storage full: drop analysis blobs of the oldest games and retry
    for (const g of s.games) if (g.analysis && !g.keepAnalysis) { delete g.analysis.positions; }
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* give up */ }
  }
}
export function exportData() { return JSON.stringify(load()); }
export function importData(text) {
  const d = JSON.parse(text);
  if (!d || d.v !== 1) throw new Error('Not a Spark Chess backup');
  state = Object.assign(fresh(), d); save();
}
export function reset() { state = fresh(); save(); }
