// node tools/probe.mjs "<fen>" [depth] [multipv]  -> prints engine lines (for validating lesson positions)
import { spawn } from 'node:child_process';
import { Chess } from '../vendor/chess.js';
const [fen, depth = '18', mpv = '3'] = process.argv.slice(2);
new Chess(fen);
const p = spawn('node', ['vendor/stockfish-18-lite-single.js']);
let last = {};
p.stdout.on('data', d => { for (const l of String(d).split('\n')) { if (l.includes(' pv ') && l.startsWith('info')) { const m = / multipv (\d+)/.exec(l)?.[1] ?? 1; const d2 = / depth (\d+)/.exec(l)[1]; if (+d2 === +depth) last[m] = l.replace(/ nodes.* pv/, ' pv'); } if (l.startsWith('bestmove')) { console.log(Object.values(last).join('\n')); p.kill(); } } });
p.stdin.write(`setoption name MultiPV value ${mpv}\nposition fen ${fen}\ngo depth ${depth}\n`);
