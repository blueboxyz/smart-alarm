// Rating = maximum-likelihood estimate of your strength from all your rated results (not a running Elo sum).
// That makes placement fast and order-independent: 5 games already pin you down to roughly +-150.
export const PLACEMENT_GAMES = 5;
export const expected = (r, opp) => 1 / (1 + 10 ** ((opp - r) / 400));
export const isProvisional = games => games < PLACEMENT_GAMES;

/** Puzzle ratings still use a plain Elo step. */
export const kFactor = n => n < PLACEMENT_GAMES ? [80, 64, 52, 42, 34][n] : n < 20 ? 32 : n < 50 ? 24 : 18;
export function applyResult(rating, games, oppElo, score) {
  const delta = Math.round(kFactor(games) * (score - expected(rating, oppElo)));
  return { rating: Math.max(100, rating + delta), delta };
}

const Q = Math.LN10 / 400;
/** results: [{opp, score}], prior: {r, w} = w virtual drawn games against an opponent rated r. */
export function estimate(results, prior = { r: 800, w: 1.2 }) {
  const rs = results.slice(-40);
  const f = r => rs.reduce((a, x) => a + (x.score - expected(r, x.opp)), 0) + prior.w * (0.5 - expected(r, prior.r));
  let lo = 100, hi = 3000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
  const r = (lo + hi) / 2;
  const info = rs.reduce((a, x) => { const e = expected(r, x.opp); return a + e * (1 - e); }, 0) + prior.w * expected(r, prior.r) * (1 - expected(r, prior.r));
  return { rating: Math.round(r), sd: Math.round(1 / (Q * Math.sqrt(Math.max(info, 0.05)))) };
}

/** Record a rated game result on the profile. Returns {before, after, delta, sd}. */
export function rateGame(st, oppElo, score) {
  const before = st.rating;
  const hist = st.ratingHistory.filter(h => h.opp != null && h.result != null).map(h => ({ opp: h.opp, score: h.result }));
  hist.push({ opp: oppElo, score });
  const est = estimate(hist, { r: st.startRating || 800, w: 1.2 });
  const cap = st.ratedGames < PLACEMENT_GAMES ? 220 : 120;      // one game cannot move you more than this
  let after = Math.max(100, Math.min(before + cap, Math.max(before - cap, est.rating)));
  after = Math.round(after);
  const delta = after - before;
  st.rating = after; st.ratedGames++; st.peak = Math.max(st.peak, after); st.sd = est.sd;
  st.ratingHistory.push({ t: Date.now(), rating: after, opp: oppElo, result: score, delta });
  return { before, after, delta, sd: est.sd };
}

export function titleFor(r) {
  if (r < 600) return 'Beginner'; if (r < 900) return 'Novice'; if (r < 1200) return 'Improver';
  if (r < 1500) return 'Club player'; if (r < 1800) return 'Strong club player'; if (r < 2100) return 'Expert';
  if (r < 2400) return 'Candidate master'; if (r < 2700) return 'Master'; return 'Grandmaster';
}
