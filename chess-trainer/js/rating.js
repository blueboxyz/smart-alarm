// Elo with a placement period (first 5 rated games move fast, "?" shown).
export const PLACEMENT_GAMES = 5;
export const kFactor = n => n < PLACEMENT_GAMES ? [110, 90, 70, 56, 44][n] : n < 20 ? 32 : n < 50 ? 24 : 18;
export const expected = (r, opp) => 1 / (1 + 10 ** ((opp - r) / 400));
export function applyResult(rating, games, oppElo, score) {
  const delta = Math.round(kFactor(games) * (score - expected(rating, oppElo)));
  return { rating: Math.max(100, rating + delta), delta };
}
export const isProvisional = games => games < PLACEMENT_GAMES;
export function titleFor(r) {
  if (r < 600) return 'Beginner'; if (r < 900) return 'Novice'; if (r < 1200) return 'Improver';
  if (r < 1500) return 'Club player'; if (r < 1800) return 'Strong club player'; if (r < 2100) return 'Expert';
  if (r < 2400) return 'Candidate master'; if (r < 2700) return 'Master'; return 'Grandmaster';
}
