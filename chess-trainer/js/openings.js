// Small opening book: SAN lines -> names. A move is "Book" while the game follows a known line.
const RAW = `
e4|King's Pawn Game
e4 e5|Open Game
e4 e5 Nf3 Nc6|King's Knight Opening
e4 e5 Nf3 Nc6 Bb5|Ruy Lopez
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O|Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 Nf6|Ruy Lopez: Berlin Defense
e4 e5 Nf3 Nc6 Bc4|Italian Game
e4 e5 Nf3 Nc6 Bc4 Bc5|Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4|Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Nf6|Italian Game: Two Knights Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5|Two Knights: Fried Liver Prep
e4 e5 Nf3 Nc6 d4 exd4 Nxd4|Scotch Game
e4 e5 Nf3 Nc6 Nc3 Nf6|Four Knights Game
e4 e5 Nf3 Nf6|Petrov's Defense
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4|Petrov's Defense: Classical
e4 e5 f4|King's Gambit
e4 e5 f4 exf4|King's Gambit Accepted
e4 e5 Bc4|Bishop's Opening
e4 e5 Nc3|Vienna Game
e4 e5 d4 exd4 Qxd4|Center Game
e4 c5|Sicilian Defense
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Sicilian: Najdorf
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Sicilian: Dragon
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4|Sicilian: Open
e4 c5 Nf3 e6|Sicilian: French Variation
e4 c5 Nf3 Nc6 Bb5|Sicilian: Rossolimo
e4 c5 c3|Sicilian: Alapin
e4 c5 Nc3|Sicilian: Closed
e4 e6|French Defense
e4 e6 d4 d5 Nc3|French: Classical
e4 e6 d4 d5 e5|French: Advance
e4 e6 d4 d5 exd5 exd5|French: Exchange
e4 c6|Caro-Kann Defense
e4 c6 d4 d5 Nc3 dxe4 Nxe4|Caro-Kann: Classical
e4 c6 d4 d5 e5|Caro-Kann: Advance
e4 d5|Scandinavian Defense
e4 d5 exd5 Qxd5 Nc3 Qa5|Scandinavian: Main Line
e4 d6|Pirc/Modern Defense
e4 g6|Modern Defense
e4 Nf6|Alekhine's Defense
d4|Queen's Pawn Game
d4 d5|Closed Game
d4 d5 c4|Queen's Gambit
d4 d5 c4 e6|Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Bg5|QGD: Orthodox
d4 d5 c4 dxc4|Queen's Gambit Accepted
d4 d5 c4 c6|Slav Defense
d4 d5 Nf3 Nf6 Bf4|London System
d4 d5 Bf4|London System
d4 Nf6 Bf4|London System
d4 d5 Nc3|Veresov-ish
d4 Nf6|Indian Defense
d4 Nf6 c4 e6|Indian: Queen's Indian setup
d4 Nf6 c4 e6 Nc3 Bb4|Nimzo-Indian Defense
d4 Nf6 c4 g6|King's Indian setup
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6|King's Indian Defense
d4 Nf6 c4 g6 Nc3 d5|Grünfeld Defense
d4 f5|Dutch Defense
d4 Nf6 c4 c5|Benoni
Nf3|Réti Opening
Nf3 d5 g3|Réti: King's Indian Attack
Nf3 d5 c4|Réti Opening
c4|English Opening
c4 e5|English: Reversed Sicilian
c4 c5|English: Symmetrical
g3|King's Fianchetto
b3|Nimzo-Larsen Attack
f4|Bird's Opening
b4|Polish Opening
e4 e5 Nf3 d6|Philidor Defense
e4 e5 Nf3 Nc6 Bb5 a6|Ruy Lopez: Morphy Defense
`;
const BOOK = RAW.trim().split('\n').map(l => { const [m, n] = l.split('|'); return { moves: m.trim().split(/\s+/), name: n.trim() }; });
const strip = s => s.replace(/[+#!?]/g, '');

/** For a list of SAN moves: returns {bookPlies: n, names: [name at each ply or null]} */
export function matchOpening(sans) {
  const clean = sans.map(strip);
  const names = new Array(clean.length).fill(null);
  let bookPlies = 0;
  for (let i = 1; i <= clean.length; i++) {
    const prefix = clean.slice(0, i);
    const inBook = BOOK.some(b => b.moves.length >= i && prefix.every((m, k) => b.moves[k] === m));
    if (!inBook) break;
    bookPlies = i;
  }
  let current = null;
  for (let i = 1; i <= bookPlies; i++) {
    const prefix = clean.slice(0, i);
    const exact = BOOK.filter(b => b.moves.length <= i && b.moves.every((m, k) => prefix[k] === m)).sort((a, b) => b.moves.length - a.moves.length)[0];
    if (exact) current = exact.name;
    names[i - 1] = current;
  }
  // overall name: longest entry that is a prefix of the played moves (even beyond book plies)
  const full = BOOK.filter(b => b.moves.length <= clean.length && b.moves.every((m, k) => clean[k] === m)).sort((a, b) => b.moves.length - a.moves.length)[0];
  return { bookPlies, names, opening: full ? full.name : current };
}
