// The beginner course: units -> lessons -> short steps (Duolingo style).
// Step types:
//  {t:'text', h, p, fen?, arrows?, hl?}                      teach card (optional board)
//  {t:'quiz', q, o:[...], a:index, why, fen?, arrows?}       multiple choice
//  {t:'tap', q, ans:[squares], fen?}                          tap the named square(s)
//  {t:'moves', q, fen, from, any?}                            tap every square the piece on `from` can move to (or `any` valid ones)
//  {t:'move', q, fen, line:[uci,...], accept?, hint, why}     play the move(s) (opponent replies are automatic)
//  {t:'bank', theme, n, max}                                  real puzzles from the puzzle bank (skipped if too few)

/** fenOf({e4:'N', a1:'K', h8:'k'}) -> FEN string. Uppercase = white, lowercase = black. */
export function fenOf(map, turn = 'w', castle = '-', ep = '-') {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '', e = 0;
    for (const f of 'abcdefgh') { const c = map[f + r]; if (c) { if (e) row += e; e = 0; row += c; } else e++; }
    if (e) row += e;
    rows.push(row);
  }
  return `${rows.join('/')} ${turn} ${castle} ${ep} 0 1`;
}
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';
const T = (h, p, extra = {}) => ({ t: 'text', h, p, ...extra });
const Q = (q, o, a, why, extra = {}) => ({ t: 'quiz', q, o, a, why, ...extra });
const TAP = (q, ans, fen = EMPTY) => ({ t: 'tap', q, ans, fen });
const MV = (q, fen, from, any = 0) => ({ t: 'moves', q, fen, from, any });
const GO = (q, fen, line, hint, why, accept) => ({ t: 'move', q, fen, line, hint, why, accept });
const BANK = (theme, n = 3, max = 1100) => ({ t: 'bank', theme, n, max });
const A = (...a) => a.map(x => [x.slice(0, 2), x.slice(2, 4)]);   // arrows from 'e2e4' strings

export const UNITS = [
  // ─────────────────────────────────────────────── 1
  {
    id: 'u1', title: 'Meet the board', sub: 'Squares, pieces, and how each one moves', hue: 22,
    lessons: [
      { id: 'board', title: 'The board', steps: [
        T('Welcome to chess', 'The board has 64 squares: <b>8 columns</b> (called files, a to h) and <b>8 rows</b> (called ranks, 1 to 8). Every square has a name: its file letter plus its rank number.', { fen: START }),
        T('Naming squares', 'The square where the white king starts is <b>e1</b>: file e, rank 1. The black king starts on <b>e8</b>.', { fen: START, hl: ['e1', 'e8'] }),
        TAP('Tap the square <b>e4</b>.', ['e4']),
        TAP('Tap the square <b>g7</b>.', ['g7']),
        TAP('Tap the square <b>a1</b>.', ['a1']),
        TAP('Tap the square <b>d5</b>.', ['d5']),
        T('A handy trick', 'The bottom-right square (<b>h1</b>) is always <b>light</b>. If your board looks wrong, turn it around. White always starts at the bottom.', { fen: EMPTY, hl: ['h1'] }),
        Q('Is the square <b>h1</b> light or dark?', ['Light', 'Dark'], 0, 'h1 is the bottom-right corner, and that corner is always light.', { fen: EMPTY }),
        Q('Which piece starts on <b>d1</b>?', ['The king', 'The queen', 'A rook'], 1, 'The queen starts on her own color: the white queen on a light square (d1), the black queen on a dark one (d8).', { fen: START }),
      ] },
      { id: 'pawn', title: 'Pawns', steps: [
        T('Pawns march forward', 'A pawn moves <b>one square forward</b>. From its starting square it may move <b>two squares</b>. Pawns never move backward.', { fen: fenOf({ e2: 'P', a1: 'K', h8: 'k' }), arrows: A('e2e3', 'e2e4') }),
        MV('Tap every square this pawn can move to.', fenOf({ e2: 'P', a1: 'K', h8: 'k' }), 'e2'),
        T('Pawns capture diagonally', 'Here is the twist: a pawn <b>captures one square diagonally forward</b>, not straight ahead. Straight ahead it is blocked by any piece.', { fen: fenOf({ e4: 'P', d5: 'n', f5: 'n', a1: 'K', h8: 'k' }), arrows: A('e4d5', 'e4f5') }),
        MV('Tap every square this pawn can move to (moves and captures).', fenOf({ e4: 'P', d5: 'n', f5: 'n', a1: 'K', h8: 'k' }), 'e4'),
        GO('Capture the knight with your pawn.', fenOf({ c4: 'P', d5: 'n', a1: 'K', h8: 'k' }), ['c4d5'], 'Pawns capture diagonally forward.', 'The pawn takes the knight diagonally: c4 to d5.'),
        Q('Can a pawn move backward?', ['Yes, one square', 'No, never', 'Only when capturing'], 1, 'Pawns only go forward, which makes every pawn move a commitment.'),
      ] },
      { id: 'rook', title: 'Rooks', steps: [
        T('The rook', 'The rook moves in <b>straight lines</b>: any number of squares along a rank or file. It cannot jump over pieces.', { fen: fenOf({ d4: 'R', a1: 'K', h8: 'k' }), arrows: A('d4d8', 'd4d1', 'd4a4', 'd4h4') }),
        MV('Tap 5 squares this rook can move to.', fenOf({ d4: 'R', a1: 'K', h8: 'k' }), 'd4', 5),
        MV('Pieces block the rook. Tap 5 squares it can move to or capture.', fenOf({ d4: 'R', d7: 'p', f4: 'P', a1: 'K', h8: 'k', a4: 'n' }), 'd4', 5),
        GO('Capture the undefended bishop with your rook.', fenOf({ a1: 'R', a6: 'b', g1: 'K', g8: 'k' }), ['a1a6'], 'Rooks capture along their line.', 'Rxa6 wins a free bishop.'),
        Q('A rook on the 5th rank can move to…', ['Any square on the same rank or file, until blocked', 'Only diagonal squares', 'Two squares in any direction'], 0, 'Straight lines only, as far as nothing blocks the way.'),
      ] },
      { id: 'bishop', title: 'Bishops', steps: [
        T('The bishop', 'The bishop moves <b>diagonally</b>, any number of squares. Because of that, each bishop stays on one color for the whole game. You start with one light-squared and one dark-squared bishop.', { fen: fenOf({ c1: 'B', a2: 'K', h8: 'k' }), arrows: A('c1h6', 'c1a3') }),
        MV('Tap 5 squares this bishop can move to.', fenOf({ d4: 'B', a1: 'K', h5: 'k' }), 'd4', 5),
        MV('The bishop can capture, but not jump. Tap 5 squares it can reach.', fenOf({ d4: 'B', f6: 'p', b2: 'P', a1: 'K', h8: 'k' }), 'd4', 5),
        GO('Win the knight with your bishop.', fenOf({ c1: 'B', h6: 'n', g1: 'K', g8: 'k' }), ['c1h6'], 'Follow the diagonal.', 'Bxh6 takes the knight for free.'),
        Q('Can a bishop that started on a light square ever land on a dark square?', ['Yes, after a few moves', 'No, never'], 1, 'A bishop stays on its color forever. That is why two bishops together cover the whole board.'),
      ] },
      { id: 'queen', title: 'The queen', steps: [
        T('The strongest piece', 'The queen moves like a <b>rook and a bishop combined</b>: straight lines and diagonals, any distance. She is worth about nine pawns, so protect her.', { fen: fenOf({ d4: 'Q', a1: 'K', h6: 'k' }), arrows: A('d4d8', 'd4h8', 'd4a7', 'd4g1') }),
        MV('Tap 5 squares this queen can move to.', fenOf({ d4: 'Q', a1: 'K', h6: 'k' }), 'd4', 5),
        MV('Pieces still block her. Tap 5 squares she can reach.', fenOf({ d4: 'Q', d6: 'P', f4: 'p', b6: 'n', a1: 'K', h6: 'k' }), 'd4', 5),
        GO('Capture the loose rook with your queen.', fenOf({ d1: 'Q', h5: 'r', a1: 'K', a8: 'k' }), ['d1h5'], 'The queen moves diagonally too.', 'Qxh5 wins the rook along the diagonal d1–h5.'),
        Q('Which piece moves like a rook AND a bishop?', ['King', 'Queen', 'Knight'], 1, 'That is what makes the queen so strong.'),
      ] },
      { id: 'knight', title: 'Knights', steps: [
        T('The knight', 'The knight moves in an <b>L-shape</b>: two squares one way, then one square to the side. It is the only piece that can <b>jump over</b> others.', { fen: fenOf({ e4: 'N', a1: 'K', h8: 'k' }), arrows: A('e4d6', 'e4f6', 'e4g5', 'e4g3', 'e4f2', 'e4d2', 'e4c3', 'e4c5') }),
        MV('Tap every square this knight can move to.', fenOf({ e4: 'N', a1: 'K', h8: 'k' }), 'e4'),
        MV('Knights jump over pieces. Tap all its squares.', fenOf({ e4: 'N', e5: 'P', e3: 'p', d4: 'P', f4: 'p', a1: 'K', h8: 'k' }), 'e4'),
        MV('A knight in the corner has few squares. Tap them.', fenOf({ a1: 'N', e1: 'K', e8: 'k' }), 'a1'),
        GO('Capture the bishop with your knight.', fenOf({ b1: 'N', c3: 'b', e1: 'K', e8: 'k' }), ['b1c3'], 'An L-shape: one right, two up.', 'Nxc3. From b1 the knight reaches a3, c3 and d2.'),
        Q('Knights are worth about…', ['1 point', '3 points', '5 points'], 1, 'A knight (and a bishop) is worth about three pawns.'),
      ] },
      { id: 'king', title: 'The king', steps: [
        T('The king', 'The king moves <b>one square in any direction</b>. He is the most important piece: lose him and the game is over. And he can never step onto a square that is attacked.', { fen: fenOf({ e4: 'K', a8: 'k' }), arrows: A('e4e5', 'e4f5', 'e4f4', 'e4f3', 'e4e3', 'e4d3', 'e4d4', 'e4d5') }),
        MV('Tap every square this king can move to.', fenOf({ e4: 'K', a8: 'k' }), 'e4'),
        T('Squares under attack', 'This black rook controls the whole d-file. The white king cannot step onto any square the rook attacks.', { fen: fenOf({ e4: 'K', d8: 'r', h1: 'k' }), hl: ['d3', 'd4', 'd5'] }),
        MV('Tap the squares this king can safely move to.', fenOf({ e4: 'K', d8: 'r', h1: 'k' }), 'e4'),
        Q('How far can the king move in one turn?', ['As far as he likes', 'One square', 'Two squares'], 1, 'One square, in any direction. (Castling is the one special exception, coming up.)'),
      ] },
      { id: 'values', title: 'What pieces are worth', steps: [
        T('Piece values', 'Players count material in points: <b>pawn 1 · knight 3 · bishop 3 · rook 5 · queen 9</b>. The king has no value because he can never be traded.', { fen: START }),
        Q('Which is worth more?', ['A rook', 'A bishop and a knight together'], 1, 'Bishop (3) + knight (3) = 6, one more than a rook (5).'),
        Q('Which trade is good for you?', ['Your knight for their rook', 'Your rook for their knight'], 0, 'Giving up 3 points to win 5 gains you 2. Winning a rook for a minor piece is called “winning the exchange”.'),
        GO('Three of Black’s pieces are loose. Capture the most valuable one.', fenOf({ d4: 'Q', a7: 'p', d7: 'b', g4: 'r', a1: 'K', h8: 'k' }), ['d4g4'], 'Compare what each piece is worth.', 'The rook (5) is worth more than the bishop (3) or the pawn (1), and nothing protects it. Always compare before you take.'),
        Q('Your queen (9) can capture a defended pawn (1). Usually…', ['Great, take it', 'Bad idea: you lose 9 for 1'], 1, 'If the pawn is defended, the queen is captured for a pawn. Always check what is protected.'),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 2
  {
    id: 'u2', title: 'The rules', sub: 'Check, checkmate, and the special moves', hue: 200,
    lessons: [
      { id: 'check', title: 'Check', steps: [
        T('Check', 'When a king is attacked, it is in <b>check</b>, and you must deal with it on your move. There are three ways: <b>move the king</b>, <b>block</b> the attack, or <b>capture</b> the attacker.', { fen: fenOf({ e1: 'K', e8: 'r', a8: 'k' }), arrows: A('e8e1') }),
        GO('Your king is in check from the rook. Move the king to safety.', fenOf({ e1: 'K', e8: 'r', h8: 'k' }), ['e1d1'], 'Step off the e-file.', 'Any square off the e-file works: Kd1, Kf1, Kd2 or Kf2.', ['e1d1', 'e1f1', 'e1d2', 'e1f2']),
        GO('Block the check with your rook (do not move the king).', fenOf({ a3: 'R', e1: 'K', e8: 'r', h8: 'k' }), ['a3e3'], 'Put a piece between the rook and your king.', 'Re3 blocks the file. The black rook is now staring at your rook instead.'),
        GO('Capture the piece that is giving check.', fenOf({ f6: 'N', e1: 'K', e8: 'r', a7: 'k' }), ['f6e8'], 'Which of your pieces can reach e8?', 'The knight jumps to e8 and takes the rook. No more check, and you won a rook.'),
        Q('Which of these is NOT a legal way to answer a check?', ['Move the king', 'Block the attack', 'Capture the attacker', 'Ignore it and move another piece'], 3, 'You must always get out of check. You are never allowed to leave your king in check.'),
      ] },
      { id: 'mate', title: 'Checkmate', steps: [
        T('Checkmate', 'If a king is in check and <b>none of the three escapes works</b>, it is <b>checkmate</b>. The game ends immediately and the side giving mate wins.', { fen: fenOf({ g1: 'K', f2: 'P', g2: 'P', h2: 'P', e1: 'r', a8: 'k' }), arrows: A('e1g1') }),
        Q('The white king can’t move, block or capture. What is this?', ['Check', 'Checkmate', 'Stalemate'], 1, 'The king is attacked and has no escape: checkmate.', { fen: fenOf({ g1: 'K', f2: 'P', g2: 'P', h2: 'P', e1: 'r', a8: 'k' }) }),
        GO('Checkmate in one move. The black king is trapped behind its own pawns.', fenOf({ a1: 'R', g1: 'K', g8: 'k', f7: 'p', g7: 'p', h7: 'p' }), ['a1a8'], 'Check on the back rank.', 'Ra8#. The king’s own pawns block f7, g7 and h7, and the rook covers f8 and h8.'),
        GO('Mate in one with queen and king working together.', fenOf({ h8: 'k', f6: 'K', d7: 'Q' }), ['d7g7'], 'Put the queen next to the king, protected by your king.', 'Qg7#. The queen is protected by the king, so Black cannot capture her, and every escape square is covered.'),
        GO('Mate in one with two rooks.', fenOf({ h8: 'k', a7: 'R', b1: 'R', c3: 'K' }), ['b1b8'], 'One rook covers the 7th rank. Use the other on the 8th.', 'Rb8#. One rook cuts off the 7th rank, the other gives check on the 8th.'),
        GO('The famous Scholar’s Mate finish. Find the mate!', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', ['h5f7'], 'Look at the f7 pawn: who protects it?', 'Qxf7#. Only the king guards f7, and the bishop on c4 protects the queen.'),
      ] },
      { id: 'stalemate', title: 'Stalemate', steps: [
        T('Stalemate', 'If you have <b>no legal move</b> but you are <b>not in check</b>, it is a <b>stalemate</b>, and the game is a <b>draw</b>. It is the classic way to throw away a winning position.', { fen: fenOf({ a8: 'k', b6: 'K', c7: 'Q' }, 'b'), hl: ['a8'] }),
        Q('Black to move, not in check, and every square is covered. What is this?', ['Checkmate: White wins', 'Stalemate: a draw'], 1, 'The black king isn’t attacked, but has nowhere to go. Stalemate is a draw.', { fen: fenOf({ a8: 'k', b6: 'K', c7: 'Q' }, 'b') }),
        GO('Be careful! Find the move that gives checkmate (some moves cause stalemate).', fenOf({ h8: 'k', f7: 'K', a6: 'Q' }), ['a6h6'], 'You need to give check.', 'Qh6#. Qg6 would stalemate: the king would have no moves and no check. Always make sure the king has a move, or that you give check.', ['a6h6']),
        Q('You are way ahead in material. What should you always check before your move?', ['Does my move leave the enemy king with no moves and no check?', 'Can I trade queens?'], 0, 'A careless queen move can turn a won game into a draw.'),
      ] },
      { id: 'castle', title: 'Castling', steps: [
        T('Castling', 'Castling is a special move that <b>tucks your king to safety</b> and brings a rook into play. The king moves <b>two squares</b> toward a rook, and the rook jumps to the other side of the king.', { fen: fenOf({ e1: 'K', h1: 'R', a1: 'R', e8: 'k' }, 'w', 'KQ'), arrows: A('e1g1', 'h1f1') }),
        GO('Castle kingside (short): move the king two squares toward the h1 rook.', fenOf({ e1: 'K', h1: 'R', a1: 'R', e8: 'k' }, 'w', 'KQ'), ['e1g1'], 'Drag the king to g1.', 'The king goes to g1 and the rook hops to f1 in one move.'),
        GO('Castle queenside (long): move the king two squares toward a1.', fenOf({ e1: 'K', h1: 'R', a1: 'R', e8: 'k' }, 'w', 'KQ'), ['e1c1'], 'Drag the king to c1.', 'The king goes to c1 and the rook lands on d1.'),
        T('When you can’t castle', 'You <b>cannot castle</b> if: the king or that rook has <b>already moved</b>; there are <b>pieces between</b> them; the king is <b>in check</b>; or the king would <b>pass through or land on an attacked square</b>.', { fen: fenOf({ e1: 'K', h1: 'R', f8: 'r', e8: 'k' }, 'w', 'K'), hl: ['f1'] }),
        Q('Here a black rook attacks f1. Can White castle kingside?', ['Yes', 'No: the king would pass through an attacked square'], 1, 'The king travels over f1, which is attacked, so castling is illegal.', { fen: fenOf({ e1: 'K', h1: 'R', f8: 'r', e8: 'k' }, 'w', 'K') }),
        GO('Castle now: your king is stuck in the center.', 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 2 5', ['e1g1'], 'The king and the h1 rook have not moved, and f1/g1 are empty.', 'Castling early is one of the most important opening habits.'),
      ] },
      { id: 'enpassant', title: 'En passant', steps: [
        T('A strange rule', 'When a pawn jumps <b>two squares</b> and lands <b>right next to an enemy pawn</b>, that pawn may capture it as if it had only moved one square. This is <b>en passant</b> (“in passing”). You must do it <b>right away</b> or lose the chance.', { fen: fenOf({ e5: 'P', d5: 'p', a1: 'K', h8: 'k' }, 'w', '-', 'd6'), arrows: A('e5d6') }),
        GO('Black just played d7–d5. Capture en passant!', fenOf({ e5: 'P', d5: 'p', a1: 'K', h8: 'k' }, 'w', '-', 'd6'), ['e5d6'], 'Capture diagonally onto the square the pawn jumped over.', 'The pawn moves to d6 and the black pawn on d5 is removed.'),
        Q('When can you capture en passant?', ['Any time later', 'Only on the very next move', 'Only with a queen'], 1, 'It’s now or never: only immediately after the two-square jump.'),
      ] },
      { id: 'promotion', title: 'Promotion', steps: [
        T('Promotion', 'When a pawn reaches the <b>last rank</b>, it must <b>promote</b> into a queen, rook, bishop or knight (your choice). Almost always you pick the queen.', { fen: fenOf({ e7: 'P', h1: 'K', a3: 'k' }), arrows: A('e7e8') }),
        GO('Push the pawn and promote to a queen.', fenOf({ e7: 'P', h1: 'K', a3: 'k' }), ['e7e8q'], 'Move to e8, then pick the queen.', 'A brand-new queen! That is why pawns near promotion are so valuable.'),
        Q('A pawn reaches the 8th rank. What happens?', ['Nothing, it just stops', 'It becomes a queen, rook, bishop or knight', 'It becomes a king'], 1, 'Promotion turns it into a new piece, usually a queen.'),
      ] },
      { id: 'endings', title: 'How games end', steps: [
        T('Winning', 'You win by <b>checkmate</b>, when your opponent <b>resigns</b>, or when their <b>clock runs out</b>.'),
        T('Drawing', 'A game is drawn by <b>stalemate</b>, by <b>agreement</b>, when the same position appears <b>three times</b>, after <b>50 moves</b> with no pawn move or capture, or when neither side has <b>enough pieces</b> to checkmate.'),
        Q('The same position appears for the third time. Result?', ['Draw', 'White wins', 'Black wins'], 0, 'Threefold repetition is a draw. It is a useful escape when you are worse!'),
        Q('King and bishop vs king: can anyone win?', ['Yes, with correct play', 'No: not enough material, it’s a draw'], 1, 'With just one minor piece nobody can force checkmate.'),
        Q('Your opponent’s time runs out. You win, right?', ['Yes (as long as you still have material to mate with)', 'No, it is always a draw'], 0, 'A flag fall is a win for the other side unless they could never possibly checkmate.'),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 3
  {
    id: 'u3', title: 'Win material', sub: 'Free pieces, forks, pins and other tricks', hue: 145,
    lessons: [
      { id: 'hanging', title: 'Free pieces', steps: [
        T('Loose pieces drop off', 'A piece is <b>hanging</b> when it is attacked and <b>not protected</b>. Capturing it costs you nothing. Most games below 1500 are decided by hanging pieces, so look for them every move, yours and theirs.', { fen: fenOf({ d1: 'Q', d6: 'r', g1: 'K', g8: 'k' }), arrows: A('d1d6') }),
        GO('Find the undefended piece and take it.', fenOf({ d1: 'Q', d6: 'r', g1: 'K', g8: 'k' }), ['d1d6'], 'Which black piece has no protector?', 'Qxd6. Nothing defends the rook, so it is a free rook.'),
        GO('A pawn can take a bigger piece, even if it is defended!', fenOf({ e4: 'P', d5: 'b', d8: 'q', a1: 'K', h8: 'k' }), ['e4d5'], 'A pawn is worth less than a bishop.', 'exd5 wins a bishop for a pawn. If Qxd5, you have still won 3 points for 1.'),
        Q('Can the rook safely capture the knight?', ['Yes', 'No: a pawn recaptures'], 1, 'The d6 pawn protects e5. You would lose a rook (5) for a knight (3).', { fen: fenOf({ e1: 'R', e5: 'n', d6: 'p', g1: 'K', g8: 'k' }), arrows: A('e1e5', 'd6e5') }),
        GO('Bishop takes the loose knight, but check it’s not protected first.', fenOf({ c1: 'B', g5: 'n', g1: 'K', g8: 'k' }), ['c1g5'], 'The knight sits on the long diagonal.', 'Bxg5. Nothing protects the knight, so you win it for free.'),
      ] },
      { id: 'trades', title: 'Counting trades', steps: [
        T('Count before you capture', 'Before a capture, count <b>attackers vs. defenders</b> and compare values. If you lose more than you win, don’t do it. Trades are only good when you come out ahead, or when they help your plan.'),
        Q('Nxe5? The e5 pawn is protected by a pawn. Good idea?', ['Yes, you win a pawn', 'No: you lose a knight for a pawn'], 1, 'After …dxe5 you have given up 3 points for 1.', { fen: fenOf({ f3: 'N', e5: 'p', d6: 'p', e1: 'K', e8: 'k' }), arrows: A('f3e5', 'd6e5') }),
        Q('Rxd5. Is it a good trade?', ['Yes, I win a pawn', 'No: Qxd5 wins my rook for a pawn'], 1, 'A defended pawn is poisoned for a rook. Don’t trade big pieces for small ones.', { fen: fenOf({ d1: 'R', d5: 'p', d8: 'q', g1: 'K', g8: 'k' }), arrows: A('d1d5', 'd8d5') }),
        Q('Bxf6 gxf6 (trading your bishop for their knight) is…', ['An equal trade: 3 for 3', 'A loss of 3 points'], 0, 'Equal trades are fine when they help you, for example by damaging their pawn structure.', { fen: fenOf({ c3: 'B', f6: 'n', g7: 'p', e1: 'K', e8: 'k' }), arrows: A('c3f6') }),
      ] },
      { id: 'blundercheck', title: 'Look before you move', steps: [
        T('The 3-question check', 'Before you move, ask: <b>1. What did their last move do?</b> <b>2. Is anything of mine loose?</b> <b>3. After my move, what can they capture or check?</b> It takes five seconds and prevents most blunders.'),
        GO('Your queen is attacked by a pawn! Save her (or better).', fenOf({ d4: 'Q', e5: 'p', e1: 'K', e8: 'k', a7: 'p' }), ['d4e5'], 'Which squares are not attacked by pawns? Or can you take the attacker?', 'Qxe5+ wins the pawn with check, but any safe queen move is fine. Never leave the queen where a pawn can take her.', ['d4e5', 'd4d2', 'd4d1', 'd4c3', 'd4d3', 'd4e3', 'd4f2', 'd4g1', 'd4c4', 'd4b4', 'd4e4']),
        Q('You move a bishop that was shielding your queen from a rook. What happened?', ['Nothing, bishops are free to move', 'You may have hung your queen: always ask what a piece was protecting'], 1, 'Moving a defender can hang something else.'),
        Q('The opponent’s last move attacked your knight. What’s the best first reaction?', ['Move or defend the knight, then recheck the whole board', 'Ignore it and attack something'], 0, 'Deal with threats first, then look for your own plans.'),
        T('Threats go both ways', 'The same questions find <b>their</b> mistakes too: if they left a piece loose, take it. Making this a habit is the quickest way to gain rating.'),
      ] },
      { id: 'forks', title: 'Forks', steps: [
        T('One move, two targets', 'A <b>fork</b> is when one piece attacks <b>two or more enemy pieces at once</b>. The opponent can only save one. Knights are famous for it, because they jump, but every piece can fork.', { fen: fenOf({ f6: 'N', g8: 'k', d7: 'q', g1: 'K' }), arrows: A('f6g8', 'f6d7') }),
        GO('Find the fork: attack the king and the queen together.', fenOf({ e4: 'N', g8: 'k', d7: 'q', g1: 'K' }), ['e4f6'], 'Which square attacks both g8 and d7?', 'Nf6+ checks the king and attacks the queen. The king must move, and you take the queen.'),
        GO('Fork the king and the rook with a check.', fenOf({ b5: 'N', e8: 'k', a8: 'r', e1: 'K' }), ['b5c7'], 'Find the square that attacks both e8 and a8.', 'Nc7+ attacks the king and the rook on a8.'),
        BANK('fork', 3, 1000),
      ] },
      { id: 'pins', title: 'Pins', steps: [
        T('Pins', 'A <b>pin</b> attacks a piece that can’t move without exposing something more valuable behind it. A piece pinned to the <b>king</b> cannot move at all (it’s illegal!).', { fen: fenOf({ b5: 'B', c6: 'n', e8: 'k', e1: 'K' }), arrows: A('b5c6', 'c6e8') }),
        GO('Pin the knight to the king with your bishop.', 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', ['f1b5'], 'Which diagonal runs through c6 to the king?', 'Bb5 pins the knight to the king (the “Ruy Lopez”). The knight can’t move without exposing the king.'),
        Q('The black knight on c6 is pinned to the king. Can it move?', ['Yes, anywhere', 'No: that would be illegal'], 1, 'An absolute pin: moving the piece would expose the king to check.', { fen: fenOf({ b5: 'B', c6: 'n', e8: 'k', e1: 'K' }) }),
        BANK('pin', 3, 1100),
      ] },
      { id: 'skewers', title: 'Skewers', steps: [
        T('Skewers', 'A <b>skewer</b> is a pin in reverse: you attack a <b>valuable piece</b> that must move, and the piece <b>behind it</b> falls.', { fen: fenOf({ a1: 'R', d8: 'k', h8: 'q', e1: 'K' }), arrows: A('a1a8', 'a8d8', 'd8h8') }),
        GO('Skewer the king and the queen behind it.', fenOf({ a1: 'R', d8: 'k', h8: 'q', e1: 'K' }), ['a1a8'], 'A check along the 8th rank.', 'Ra8+ forces the king off the rank, then Rxh8 wins the queen.'),
        BANK('skewer', 2, 1100),
      ] },
      { id: 'discovered', title: 'Discovered attacks', steps: [
        T('Discovered attacks', 'Move one piece out of the way and <b>another piece behind it</b> suddenly attacks. The moving piece can do something nasty at the same time. A <b>discovered check</b> is the strongest version.', { fen: fenOf({ e1: 'R', e5: 'N', e8: 'k', c6: 'q', g1: 'K' }), arrows: A('e5c6', 'e1e8') }),
        GO('Capture the queen with the knight: it also discovers a check from the rook!', fenOf({ e1: 'R', e5: 'N', e8: 'k', c6: 'q', g1: 'K' }), ['e5c6'], 'The knight can capture on c6 and unblock the e-file at the same time.', 'Nxc6+ takes the queen and discovers check. Black has to respond to the check, so the queen is simply lost.'),
        BANK('discoveredAttack', 2, 1200),
      ] },
      { id: 'backrank', title: 'Back-rank mates', steps: [
        T('The back-rank mate', 'A king stuck behind its own pawns is easy prey: one rook or queen check on the back rank and it’s mate. It decides games at every level, so use it, and prevent it.', { fen: fenOf({ a1: 'R', g1: 'K', g8: 'k', f7: 'p', g7: 'p', h7: 'p' }), arrows: A('a1a8') }),
        GO('Deliver the back-rank mate.', fenOf({ a1: 'R', g1: 'K', g8: 'k', f7: 'p', g7: 'p', h7: 'p' }), ['a1a8'], 'Check on the 8th rank.', 'Ra8#.'),
        T('Defending it', 'Give your king an escape square: push a pawn like <b>h3</b> or <b>g3</b> (called “making luft”) as soon as things are stable.'),
        GO('Black threatens ...Re1#. Give your king a flight square!', fenOf({ g1: 'K', f2: 'P', g2: 'P', h2: 'P', e8: 'r', g8: 'k' }), ['h2h3'], 'Move a pawn in front of the king.', 'h3 creates luft: the king can step to h2 and the mate threat is gone.', ['h2h3', 'g2g3', 'h2h4', 'g2g4']),
        BANK('backRankMate', 3, 1100),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 4
  {
    id: 'u4', title: 'Checkmate patterns', sub: 'Finish games instead of letting them drag on', hue: 330,
    lessons: [
      { id: 'queenmate', title: 'Mate with queen and king', steps: [
        T('The queen does the work', 'With a queen and king against a lone king, you drive the enemy king to the edge, then finish with a mate. The simplest method: use the queen to <b>take away squares</b> (a “box”), then bring your king up to help.'),
        GO('The black king is boxed in. Find the mate.', fenOf({ h8: 'k', f6: 'K', d7: 'Q' }), ['d7g7'], 'The queen must be protected by your king.', 'Qg7#.'),
        GO('Mate in one: queen next to the king, supported by the king.', fenOf({ a8: 'k', c6: 'K', h7: 'Q' }), ['h7b7'], 'Put the queen next to the king, protected by your king.', 'Qb7#. The queen is protected by Kc6.'),
        BANK('mateIn1', 3, 900),
      ] },
      { id: 'rookmate', title: 'The ladder mate', steps: [
        T('Two rooks climb the board', 'Two rooks can force mate by <b>alternating checks</b> that push the king to the edge, like climbing a ladder. One rook cuts off a rank, the other checks on the next one.', { fen: fenOf({ a7: 'R', b1: 'R', h8: 'k', c3: 'K' }), arrows: A('a7h7', 'b1b8') }),
        GO('Finish the ladder: deliver mate.', fenOf({ a7: 'R', b1: 'R', h8: 'k', c3: 'K' }), ['b1b8'], 'The 7th rank is cut off. Check on the 8th.', 'Rb8#.'),
        Q('Two rooks vs king: what is the key idea?', ['Keep the rooks protecting each other and push the king with alternating checks', 'Use one rook and the king'], 0, 'The rooks protect each other while they ladder the king to the edge.'),
      ] },
      { id: 'smothered', title: 'Smothered mate', steps: [
        T('Smothered mate', 'A knight can give mate when the king is <b>surrounded by its own pieces</b>. Knights jump, so nothing can block them.', { fen: fenOf({ h8: 'k', g8: 'r', g7: 'p', h7: 'p', g5: 'N', a1: 'K' }), arrows: A('g5f7') }),
        GO('Smother the king with the knight.', fenOf({ h8: 'k', g8: 'r', g7: 'p', h7: 'p', g5: 'N', a1: 'K' }), ['g5f7'], 'Jump to the square that attacks h8.', 'Nf7#. The king’s own rook and pawns smother him.'),
      ] },
      { id: 'scholar', title: 'Don’t fall for Scholar’s Mate', steps: [
        T('The 4-move trap', 'Beginners try <b>1.e4 e5 2.Bc4 Nc6 3.Qh5</b> aiming at the weak f7 pawn for <b>Qxf7#</b>. It beats many beginners, so learn how to stop it.', { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', arrows: A('h5f7', 'c4f7') }),
        GO('Defend against Qxf7#! Find a move that stops it (hit the queen!).', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', ['g7g6'], 'Attack the queen, or protect f7.', 'g6 attacks the queen. Nh6, Qe7 or Qf6 also defend.', ['g7g6', 'd8e7', 'd8f6', 'g8h6']),
        Q('Why was 3…Nf6?? a blunder?', ['It blocks the bishop', 'It leaves f7 protected only by the king, and Qxf7# is mate', 'It loses a pawn'], 1, 'Nf6 doesn’t protect f7, and the queen takes it with mate.', { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4' }),
        GO('And the reverse: Fool’s Mate! White played 1.f3 e5 2.g4. Mate in one.', 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', ['d8h4'], 'The diagonal to the king is open.', 'Qh4#: the quickest checkmate in chess.'),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 5
  {
    id: 'u5', title: 'Opening basics', sub: 'Start every game with a plan', hue: 40,
    lessons: [
      { id: 'center', title: 'Fight for the center', steps: [
        T('The center matters', 'The four middle squares (<b>d4, e4, d5, e5</b>) are the most important. Pieces there control more of the board. So start by moving a <b>center pawn</b>: <b>1.e4</b> or <b>1.d4</b>.', { fen: START, hl: ['d4', 'e4', 'd5', 'e5'] }),
        GO('Play a classic first move: grab the center.', START, ['e2e4'], 'A center pawn two squares forward.', '1.e4 opens lines for your queen and bishop. 1.d4 is just as good.', ['e2e4', 'd2d4']),
        Q('Which first move is best for a beginner?', ['1.a4', '1.e4', '1.Nh3'], 1, 'Control the center and open lines for your pieces.'),
        Q('Why not move edge pawns early?', ['They don’t help control the center or develop pieces', 'It is against the rules'], 0, 'Moves that don’t build the center or develop are usually wasteful.'),
      ] },
      { id: 'develop', title: 'Develop your pieces', steps: [
        T('Get everyone into the game', '<b>Development</b> means moving your knights and bishops off the back rank to active squares. Develop <b>knights before bishops</b>, and don’t move the same piece twice without a good reason.'),
        GO('Play a simple, strong opening: e4, Nf3 and Bc4. (Black replies automatically.)', START, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], 'First the e-pawn, then develop knight, then bishop.', 'That is the Italian Game: center pawn, knight attacks e5, bishop eyes f7. Simple and powerful.'),
        Q('After 1.e4 e5, which move develops a piece toward the center?', ['2.Nf3', '2.a3', '2.Qh5'], 0, 'Nf3 develops a knight, controls e5, and prepares castling.', { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' }),
        Q('Which piece should you NOT bring out early?', ['Knights', 'Bishops', 'The queen'], 2, 'An early queen gets chased around by smaller pieces, which costs you time.'),
      ] },
      { id: 'castleearly', title: 'Castle early', steps: [
        T('Safety first', 'Castle <b>within the first 10 moves</b>. Your king gets shelter behind pawns and your rook is activated in one move.'),
        GO('Castle now.', 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 2 5', ['e1g1'], 'King two squares toward the h-rook.', 'The king is tucked away and the rook on f1 is ready.'),
        Q('A king in the center with open files is…', ['Perfectly fine', 'In danger'], 1, 'Open lines let rooks and queens attack an uncastled king.'),
      ] },
      { id: 'opendont', title: 'Opening mistakes', steps: [
        T('Common opening mistakes', '<b>1.</b> Moving the same piece twice. <b>2.</b> Bringing the queen out early. <b>3.</b> Grabbing pawns while behind in development. <b>4.</b> Forgetting to castle. <b>5.</b> Ignoring your opponent’s threats.'),
        Q('Your opponent hasn’t developed, and a free pawn is on offer with your queen. What should you do?', ['Grab it: free material is always good', 'Develop instead, if the pawn grab loses time or exposes the queen'], 1, 'Many “free” pawns are bait. Development usually matters more.'),
        Q('1.e4 e5 2.Qh5? What is wrong with this?', ['It can be attacked with tempo (…Nc6, …g6)', 'Nothing, it’s the best move'], 0, 'Early queen moves lose time to attacks.', { fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2' }),
      ] },
      { id: 'names', title: 'Know your openings', steps: [
        T('Openings have names', 'Openings are named lines. A few popular ones: <b>Italian Game</b> (1.e4 e5 2.Nf3 Nc6 3.Bc4), <b>Ruy Lopez</b> (…3.Bb5), <b>Sicilian Defense</b> (1.e4 c5), <b>Queen’s Gambit</b> (1.d4 d5 2.c4), <b>London System</b> (d4 with Bf4). In the review screen, Spark tells you when you are in <b>book</b> and when you leave it.'),
        Q('1.e4 c5 is known as the…', ['Sicilian Defense', 'Italian Game', 'French Defense'], 0, 'Black fights the center from the side with …c5.', { fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' }),
        Q('1.d4 d5 2.c4 is the…', ['Queen’s Gambit', 'King’s Gambit', 'Sicilian'], 0, 'White offers a pawn to deflect Black’s center pawn.', { fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2' }),
        Q('1.e4 e5 2.Nf3 Nc6 3.Bb5 is the…', ['Ruy Lopez', 'Scotch Game', 'London System'], 0, 'Named after a 16th-century Spanish priest.', { fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' }),
        T('How much to memorise?', 'Less than you think. Pick <b>one</b> setup as White (e.g. the Italian) and <b>one</b> answer to 1.e4 and 1.d4 as Black. Understand the ideas first; Spark’s book detection will show you where you stray from theory.'),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 6
  {
    id: 'u6', title: 'Endgames', sub: 'Turn small advantages into wins', hue: 265,
    lessons: [
      { id: 'kingactive', title: 'Use your king', steps: [
        T('The king becomes a fighter', 'In the endgame there are few pieces left, so the king is safe in the center and becomes a <b>strong piece</b>. March it toward the action and toward the pawns.'),
        Q('With queens off the board, where should your king go?', ['Hide in the corner', 'Toward the center and the pawns'], 1, 'An active king can win pawns and escort your own.'),
        T('Race to promote', 'When both sides have a passed pawn, count the moves each needs to promote. If you are first <b>and</b> your queen gives check or stops theirs, you win the race.'),
      ] },
      { id: 'opposition', title: 'Key squares & opposition', steps: [
        T('Key squares', 'To win a king-and-pawn ending, get your king to a <b>key square</b>: the squares directly in front of the pawn (or the row after it). From there the pawn promotes by force.', { fen: '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1', arrows: A('d6c6', 'd6e6') }),
        GO('Take the key square in front of the pawn.', '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1', ['d6c6'], 'Do not go backward!', 'Kc6 (or Ke6). The king keeps in front of the pawn, and then d6 pushes through.', ['d6c6', 'd6e6']),
        T('Opposition', 'Two kings facing each other with <b>one square between</b> are in <b>opposition</b>. The side that does <i>not</i> have to move has the opposition, and the other king must step aside. That is what lets the pawn go through.'),
        Q('A king in front of the pawn on the 6th rank… ', ['Usually wins the game', 'Always draws'], 0, 'Get in front of the pawn: that’s the golden rule of king and pawn endings.'),
      ] },
      { id: 'extrapawn', title: 'Convert an advantage', steps: [
        T('Being ahead isn’t winning yet', 'When you’re ahead: <b>trade pieces, not pawns</b>. Stop your opponent’s counterplay first. Push passed pawns. Keep your king safe. Take the simple, safe route.'),
        Q('You’re up a rook. What is a good plan?', ['Trade pieces and simplify', 'Attack the king with everything and avoid trades'], 0, 'Fewer pieces = fewer tricks. Trade, then promote.'),
        Q('You’re winning. Your opponent offers a draw. You should…', ['Take it, a draw is safe', 'Decline and keep going'], 1, 'If the position is clearly winning, keep playing with care.'),
      ] },
    ],
  },
  // ─────────────────────────────────────────────── 7
  {
    id: 'u7', title: 'Think like a player', sub: 'Habits that make you better every game', hue: 185,
    lessons: [
      { id: 'candidates', title: 'Candidate moves', steps: [
        T('Don’t play the first move you see', 'Before moving, list <b>2–3 candidate moves</b>: look at <b>checks</b>, <b>captures</b> and <b>threats</b> first. Then pick the one that survives the “what can they do back?” test.'),
        Q('Which should you consider first?', ['Quiet pawn moves', 'Checks, captures and threats'], 1, 'Forcing moves limit your opponent’s options, so they are easiest to calculate.'),
        Q('You found a move that wins a pawn. What next?', ['Play it immediately', 'Check what the opponent can do in reply'], 1, 'Always look for the opponent’s best answer before you commit.'),
      ] },
      { id: 'plans', title: 'Having a plan', steps: [
        T('What do I want?', 'After the opening, ask: <b>what is my worst piece?</b> and <b>what does my opponent want?</b> Improve your worst piece, aim at weaknesses, and stop their plan first.'),
        Q('Your knight is stuck in a corner while the rest is active. What should you do?', ['Ignore it', 'Bring it to a better square'], 1, 'Improving your worst piece is a reliable plan in any quiet position.'),
        Q('Their rook can invade your open file. What should you do?', ['Contest the file with your own rook', 'Don’t worry about it'], 0, 'Controlling open files is a classic strategic goal.'),
      ] },
      { id: 'structure', title: 'Pawn structure', steps: [
        T('Pawns are the skeleton', 'Pawns can’t go backward, so every pawn move changes the position permanently. Bad structures: <b>doubled</b> pawns (two on a file), <b>isolated</b> pawns (no neighbors), and <b>backward</b> pawns. A <b>passed</b> pawn (no enemy pawns in front) is a strength.', { fen: fenOf({ c3: 'P', c4: 'P', a2: 'P', e4: 'P', g5: 'P', g6: 'p', e1: 'K', e8: 'k' }), hl: ['c3', 'c4'] }),
        Q('The pawns on c3 and c4 are…', ['Doubled', 'Passed', 'Isolated'], 0, 'Two pawns on the same file are doubled and are harder to defend.', { fen: fenOf({ c3: 'P', c4: 'P', a2: 'P', e4: 'P', g5: 'P', g6: 'p', e1: 'K', e8: 'k' }) }),
        Q('A pawn with no enemy pawns in front of it or on neighboring files is called…', ['Passed', 'Isolated', 'Doubled'], 0, 'A passed pawn is a long-term trump: it can run to promotion.'),
      ] },
      { id: 'review', title: 'Learn from your games', steps: [
        T('The fastest way to improve', 'Play, then <b>analyze every game</b>. Find the 1–3 moves that decided the game and ask: <i>why</i> was the better move better? Spark’s review screen does the heavy lifting; you do the thinking. Mistakes you make get added to your puzzle queue automatically.'),
        Q('What is the best use of a game review?', ['Look at the final score only', 'Study the moments where the evaluation swung and understand why'], 1, 'The swings are the lessons.'),
        Q('A good training week looks like…', ['Many games, no review', 'A few games, a review of each, and daily puzzles'], 1, 'Puzzles build pattern recognition, and game reviews fix your personal habits.'),
      ] },
    ],
  },
];

export const ALL_LESSONS = UNITS.flatMap((u, ui) => u.lessons.map((l, li) => ({ ...l, unit: u, ui, li })));
export const LESSON_INDEX = Object.fromEntries(ALL_LESSONS.map((l, i) => [l.id, i]));
