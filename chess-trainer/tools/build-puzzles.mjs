// Builds data/puzzles.json from the Lichess puzzle database (CC0). usage: zstd -dc lichess_db_puzzle.csv.zst | node tools/build-puzzles.mjs out.json
import { createReadStream, writeFileSync } from 'fs';
import { createInterface } from 'readline';
import { Chess } from '../vendor/chess.js';
const PER = 140, MAXPLY = 6;
const buckets = new Map();
const rl = createInterface({ input: process.stdin });
let n = 0;
for await (const line of rl) {
  if (n++ === 0) continue;
  const [id, fen, moves, rating, , pop, plays, themes] = line.split(',');
  const r = +rating; if (+pop < 90 || +plays < 800 || r < 400 || r > 2500) continue;
  const mv = moves.split(' '); if (mv.length < 2 || mv.length - 1 > MAXPLY) continue;
  const b = Math.floor(r / 100);
  let arr = buckets.get(b); if (!arr) buckets.set(b, arr = []);
  // reservoir sample
  const e = [id, fen, mv, r, themes];
  arr.seen = (arr.seen || 0) + 1;
  if (arr.length < PER) arr.push(e); else { const j = Math.floor(Math.random() * arr.seen); if (j < PER) arr[j] = e; }
}
const out = [];
for (const arr of buckets.values()) for (const [id, fen, mv, r, themes] of arr) {
  const g = new Chess(fen);
  try { g.move({ from: mv[0].slice(0, 2), to: mv[0].slice(2, 4), promotion: mv[0][4] }); } catch { continue; }
  const th = themes.split(' ');
  if (th.includes('backRankMate')) th.push('backRank');
  if (th.some(t => /^mateIn/.test(t))) th.push('mate');
  out.push({ id: 'l' + id, fen: g.fen(), moves: mv.slice(1), themes: th, rating: r, side: g.turn() });
}
out.sort((a, b) => a.rating - b.rating);
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length, 'puzzles');
