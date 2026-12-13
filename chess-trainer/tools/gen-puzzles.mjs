// Generates verified tactical puzzles by self-play with a deliberately noisy Stockfish,
// then keeping positions where one move is clearly best. Usage:
//   node tools/gen-puzzles.mjs <outfile> <targetCount> <seed>
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const SF = path.join(here, '../vendor/stockfish-18-lite-single.js');
const [outFile = 'puzzles-part.json', target = '60', seedArg = '1', minStableArg = '1'] = process.argv.slice(2);
const MIN_STABLE = Number(minStableArg);
let seed = Number(seedArg) * 7919 + 13;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

class Engine {
  constructor() {
    this.p = spawn('node', [SF]);
    this.buf = '';
    this.waiters = [];
    this.p.stdout.on('data', d => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        this.waiters = this.waiters.filter(w => !w(line));
      }
    });
    this.send('uci'); this.send('setoption name Hash value 32');
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  wait(pred) { return new Promise(res => { const lines = []; this.waiters.push(l => { lines.push(l); if (pred(l)) { res(lines); return true; } return false; }); }); }
  async ready() { this.send('isready'); await this.wait(l => l === 'readyok'); }
  async search(fen, { depth = 10, multipv = 2, perDepth = false } = {}) {
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    const w = this.wait(l => l.startsWith('bestmove'));
    this.send(`go depth ${depth}`);
    const lines = await w;
    const byDepth = {}; // depth -> multipv -> {score, pv}
    for (const l of lines) {
      if (!l.startsWith('info') || !l.includes(' pv ')) continue;
      const d = +/ depth (\d+)/.exec(l)[1];
      const mpv = +(/ multipv (\d+)/.exec(l)?.[1] ?? 1);
      const sm = / score (cp|mate) (-?\d+)/.exec(l);
      if (!sm) continue;
      const pv = l.split(' pv ')[1].split(' ');
      (byDepth[d] ??= {})[mpv] = { kind: sm[1], val: +sm[2], pv };
    }
    const maxD = Math.max(...Object.keys(byDepth).map(Number));
    return { final: byDepth[maxD], byDepth, maxD };
  }
  quit() { this.p.kill(); }
}

// score -> centipawns from side-to-move view (mate → large)
const cp = s => s.kind === 'mate' ? (s.val > 0 ? 10000 - s.val : -10000 - s.val) : s.val;
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const material = (game, color) => { let t = 0; for (const row of game.board()) for (const c of row) if (c && c.color === color) t += VAL[c.type]; return t; };
const nonPawn = g => { let t = 0; for (const row of g.board()) for (const c of row) if (c && c.type !== 'p' && c.type !== 'k') t += VAL[c.type]; return t; };

function applyUci(game, u) {
  return game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
}

function detectThemes(fen, pv, mateIn) {
  const themes = new Set();
  const g = new Chess(fen);
  const us = g.turn();
  const before = material(g, us) - material(g, us === 'w' ? 'b' : 'w');
  const first = applyUci(g, pv[0]);
  if (first.captured) themes.add('capture');
  if (first.promotion) themes.add('promotion');
  if (first.san.includes('+') && !mateIn) themes.add('check');
  if (mateIn) {
    themes.add('mate'); themes.add('mateIn' + mateIn);
    // back-rank: mating move gives check along rank 1/8 with enemy king on its back rank
    const gg = new Chess(fen); let last;
    for (const u of pv) last = applyUci(gg, u);
    if (gg.isCheckmate()) {
      const them = gg.turn();
      const kingSq = gg.board().flat().find(c => c && c.type === 'k' && c.color === them)?.square;
      if (kingSq && (kingSq[1] === '1' || kingSq[1] === '8') && /Q|R/.test(last.san.replace(/[a-h]/, ''))) themes.add('backRank');
      if (last.piece === 'n') themes.add('smothered?');
    }
  } else {
    themes.add('winMaterial');
    // fork: after first move, moved piece attacks >=2 enemy pieces that are worth more or undefended
    const sq = first.to;
    const attacked = [];
    const probe = new Chess(g.fen());
    // flip turn to enumerate moves of the moved piece
    const parts = g.fen().split(' '); parts[1] = us; parts[3] = '-';
    try {
      const pg = new Chess(parts.join(' '));
      for (const m of pg.moves({ verbose: true })) if (m.from === sq && m.captured && (VAL[m.captured] > VAL[m.piece] || m.captured === 'k' ? true : false)) attacked.push(m.to);
      const hits = pg.moves({ verbose: true }).filter(m => m.from === sq && m.captured && m.captured !== 'k');
      const valuable = hits.filter(m => VAL[m.captured] >= VAL[m.piece] || !g.isAttacked(m.to, us === 'w' ? 'b' : 'w'));
      if (valuable.length >= 2) themes.add('fork');
    } catch { /* illegal flipped position (king in check) */ }
    // hanging piece: the capture takes an undefended piece
    if (first.captured && VAL[first.captured] >= 3) {
      const gg = new Chess(fen);
      const defended = gg.isAttacked(first.to, us === 'w' ? 'b' : 'w');
      if (!defended) themes.add('hangingPiece');
    }
    // sacrifice: opponent can capture our moved piece and we still win
    const reply = pv[1] && (() => { try { return applyUci(g, pv[1]); } catch { return null; } })();
    if (reply && reply.captured && reply.to === first.to && VAL[first.piece] > VAL[first.captured || 'p'] ) themes.add('sacrifice');
  }
  if (nonPawn(new Chess(fen)) <= 14) themes.add('endgame');
  else if (Number(fen.split(' ')[5]) <= 10) themes.add('opening');
  else themes.add('middlegame');
  return [...themes].filter(t => !t.endsWith('?'));
}

function stableOf(deep, pv) { let st = 15; for (let d = 15; d >= 1; d--) { const e = deep.byDepth[d]?.[1]; if (e && e.pv[0] === pv[0]) st = d; else break; } return st; }
async function main() {
  const E = new Engine(); await E.ready();
  const out = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : [];
  const seen = new Set(out.map(p => p.fen));
  const want = Number(target);
  let games = 0;
  while (out.length < want && games < 900) {
    games++;
    const game = new Chess();
    // random opening of 4–10 plies, mildly sane (weighted by depth-3 eval)
    const plies = 80;
    for (let ply = 0; ply < plies && !game.isGameOver(); ply++) {
      const fen = game.fen();
      // puzzle probe
      if (ply >= 12 && ply % 1 === 0) {
        const r = await E.search(fen, { depth: 9, multipv: 2 });
        const top = r.final[1], sec = r.final[2];
        if (top && sec) {
          const b = cp(top), c = cp(sec);
          const mate = top.kind === 'mate' && top.val > 0 && top.val <= 5;
          const material = b >= 220 && c <= b - 200 && c <= 120 && b < 3000;
          const defense = b >= -60 && c <= b - 350 && b <= 80;
          if ((mate && c < 400) || material || defense) {
            const deep = await E.search(fen, { depth: 15, multipv: 2 });
            const dt = deep.final[1], ds = deep.final[2];
            if (dt && ds) {
              const db = cp(dt), dc = cp(ds);
              const dMate = dt.kind === 'mate' && dt.val > 0 && dt.val <= 5;
              const ok = (dMate && dc < 400) || (db >= 220 && dc <= db - 200 && dc <= 120 && db < 3000) || (db >= -60 && dc <= db - 350 && db <= 80);
              const key = fen.split(' ').slice(0, 4).join(' ');
              if (ok && !seen.has(key)) {
                let pv = dt.pv;
                const mateIn = dMate ? dt.val : 0;
                if (mateIn) pv = pv.slice(0, mateIn * 2 - 1);
                else pv = pv.slice(0, Math.min(pv.length, 4) | 1); // odd length: solver moves last
                if (pv.length % 2 === 0) pv = pv.slice(0, -1);
                // legality check of whole line
                const t = new Chess(fen); let legal = true;
                for (const u of pv) { try { applyUci(t, u); } catch { legal = false; break; } }
                if (legal && pv.length >= 1 && stableOf(deep, pv) >= MIN_STABLE) {
                  // difficulty: depth at which solution move becomes (and stays) the top move
                  let stable = 15;
                  for (let d = 15; d >= 1; d--) { const e = deep.byDepth[d]?.[1]; if (e && e.pv[0] === pv[0]) stable = d; else break; }
                  const solverMoves = (pv.length + 1) / 2;
                  const themes = detectThemes(fen, pv, mateIn);
                  const kind = !dMate && db < 220 ? 'defense' : null;
                  if (kind) { themes.push('defense'); themes.splice(themes.indexOf('winMaterial'), 1); }
                  let rating = 600 + 115 * stable + 90 * (solverMoves - 1) + (themes.includes('sacrifice') ? 120 : 0) - (themes.includes('hangingPiece') ? 100 : 0);
                  rating = Math.max(600, Math.min(2600, Math.round(rating / 10) * 10));
                  seen.add(key);
                  out.push({ id: `${seedArg}-${out.length}`, fen, moves: pv, themes: [...new Set(themes)], rating, side: new Chess(fen).turn() });
                  writeFileSync(outFile, JSON.stringify(out));
                  process.stderr.write(`\r${outFile}: ${out.length}/${want} (game ${games})   `);
                  if (out.length >= want) break;
                  // after finding one in this game, skip a bit to diversify
                  ply += 6;
                }
              }
            }
          }
        }
      }
      // choose next move with noise (human-ish errors) so tactics arise
      const mpv = ply < 8 ? 6 : 4;
      const r = await E.search(fen, { depth: ply < 8 ? 3 : 5, multipv: mpv });
      const cands = Object.values(r.final).filter(Boolean);
      const temp = ply < 8 ? 120 : 60 + rnd() * 120;
      const best = cp(cands[0]);
      const weights = cands.map(c => Math.exp((cp(c) - best) / temp));
      let x = rnd() * weights.reduce((a, b) => a + b, 0), idx = 0;
      for (; idx < weights.length - 1; idx++) { x -= weights[idx]; if (x <= 0) break; }
      applyUci(game, cands[idx].pv[0]);
    }
  }
  E.quit();
  writeFileSync(outFile, JSON.stringify(out));
  process.stderr.write(`\ndone ${out.length}\n`);
}
main();
