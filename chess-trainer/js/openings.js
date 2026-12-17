// Opening book: ~3,600 named positions from the ECO table (data/book.json, built by tools/gen-book.mjs).
// Positions are matched by board (not by move order), so transpositions are recognised.
import { Chess } from '../vendor/chess.js';

let BOOK = null, loading = null;
export function loadBook() {
  if (BOOK) return Promise.resolve(BOOK);
  return loading || (loading = fetch('data/book.json').then(r => r.json()).then(b => (BOOK = b)).catch(() => (BOOK = {})));
}
const key = fen => fen.split(' ').slice(0, 3).join(' ');
const clean = s => s.replace(/[+#!?]/g, '');

export function bookEntry(fen) {
  const e = BOOK?.[key(fen)];
  return e ? { name: e[0], eco: e[1], next: e[2] ? e[2].split(' ') : [] } : null;
}

/**
 * For a list of SAN moves from the start position:
 *  - bookPlies: how many plies stay in known theory
 *  - names[i]: opening name at ply i (or null)
 *  - opening: the deepest named position reached
 *  - exit: { ply, alts[], name } describing where the game left theory (null if it never did)
 */
export function matchOpening(sans) {
  const out = { bookPlies: 0, names: new Array(sans.length).fill(null), opening: null, eco: null, exit: null };
  if (!BOOK) return out;
  const g = new Chess();
  let current = null, eco = null, inBook = true;
  for (let i = 0; i < sans.length; i++) {
    const before = bookEntry(g.fen());
    let ok = false;
    try { g.move(clean(sans[i])); ok = true; } catch { break; }
    const e = bookEntry(g.fen());
    if (inBook && e) {
      out.bookPlies = i + 1;
      if (e.name) { current = e.name; eco = e.eco; }
      out.names[i] = current;
    } else if (inBook) {
      inBook = false;
      // left theory: which book moves existed here?
      out.exit = { ply: i, alts: (before?.next || []).slice(0, 4), name: current };
    }
    if (!inBook && !e) continue;
  }
  out.opening = current; out.eco = eco;
  return out;
}

/** Name of the position reached (for the live game), or null. */
export function nameAt(fen) { return bookEntry(fen)?.name || null; }
