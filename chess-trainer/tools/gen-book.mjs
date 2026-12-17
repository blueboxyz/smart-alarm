// Builds data/book.json: every position that lies on a named opening line (all prefixes of ECO/Lichess lines).
// Source: npm `chess-openings-graph` (MIT) -> its rawGraph data literal { pgn, name, eco }, parsed as text (never executed).
// usage: node tools/gen-book.mjs /path/to/chess-openings-graph/dist/index.mjs data/book.json
import { readFileSync, writeFileSync } from 'fs';
import { Chess } from '../vendor/chess.js';

const src = readFileSync(process.argv[2], 'utf8');
const out = process.argv[3] || 'data/book.json';
const a = src.indexOf('const rawGraph = ') + 'const rawGraph = '.length;
const b = src.indexOf('\n};', a) + 2;
const json = src.slice(a, b).replace(/^(\s*)(eco|name|pgn|children|fen|parent):/gm, '$1"$2":');
const rawGraph = JSON.parse(json);

const key = fen => fen.split(' ').slice(0, 3).join(' ');
const pos = new Map();    // key -> { name, eco, kids: Map<san, count>, nameLen }
const get = k => { let p = pos.get(k); if (!p) pos.set(k, p = { name: '', eco: '', kids: new Map(), nameLen: 1e9 }); return p; };
for (const e of Object.values(rawGraph)) {
  const sans = e.pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
  const g = new Chess();
  let prev = get(key(g.fen()));
  sans.forEach((san, i) => {
    let m; try { m = g.move(san); } catch { return; }
    prev.kids.set(m.san, (prev.kids.get(m.san) || 0) + 1);
    const cur = get(key(g.fen()));
    if (i === sans.length - 1 && e.name.length < cur.nameLen) { cur.name = e.name; cur.eco = e.eco; cur.nameLen = e.name.length; }
    prev = cur;
  });
}
const res = {};
for (const [k, p] of pos) res[k] = [p.name, p.eco, [...p.kids].sort((x, y) => y[1] - x[1]).map(x => x[0]).join(' ')];
writeFileSync(out, JSON.stringify(res));
console.log('entries', Object.keys(rawGraph).length, 'positions', Object.keys(res).length);
