// Short, practical lessons. Each block: {h}, {p}, {board:{fen,caption,arrows}}, {tryit:{fen,solutions,hint,explain}}, {list:[...]}
export const LESSONS = [
  {
    id: 'blunder-check', title: 'The 3-question blunder check', area: 'hanging', minutes: 4,
    blurb: 'Most games below 1500 are decided by one-move blunders. A tiny routine fixes most of them.',
    body: [
      { p: 'At every level below master, the player who blunders last loses. Strong players do not calculate more, they check more. Before you press a move, ask three questions:' },
      { list: ['<b>What did their last move do?</b> What does it attack, open, or threaten?', '<b>Is anything of mine loose?</b> Undefended pieces, or pieces defended by something worth more.', '<b>After my move, what can they capture or check?</b> Look at every capture and check, even the silly looking ones.'] },
      { p: 'It costs about five seconds per move. In studies of club games, the large majority of decisive mistakes were “hung” pieces or missed one-move threats, not deep strategic errors.' },
      { h: 'Try it' },
      { p: 'White to move. Black just played ...Nf6, which looks natural. Which of the three questions answers this position?' },
      { tryit: { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solutions: ['h5f7'], hint: 'Look at the f7 pawn. Who defends it?', explain: 'f7 is defended only by the king, and your queen and bishop both attack it. Qxf7# is mate. Black skipped question 3: “what can they capture or check?”' } },
    ],
  },
  {
    id: 'forks', title: 'Forks: one move, two targets', area: 'tactic', minutes: 4,
    blurb: 'The most common winning tactic. Learn what to look for and you will start seeing them.',
    body: [
      { p: 'A fork is one piece attacking two things at once. Knights are the classic forkers because pieces on the board cannot block them, but every piece can fork, and pawns forking two pieces are underrated.' },
      { h: 'How to spot them' },
      { list: ['Look for two enemy pieces that are <b>undefended</b>, or worth more than your forker.', 'Checks make forks work: the king must respond, so the other target falls.', 'Count squares a knight’s jump away from both targets. “Royal forks” hit king and queen.'] },
      { board: { fen: 'r3k3/8/8/1N6/8/8/6PP/4K3 w - - 0 1', caption: 'Nc7+ hits the king and the rook on a8.', arrows: [['b5', 'c7'], ['c7', 'e8'], ['c7', 'a8']] } },
      { tryit: { fen: 'r3k3/8/8/1N6/8/8/6PP/4K3 w - - 0 1', solutions: ['b5c7'], hint: 'Which square attacks both the king and the rook?', explain: 'Nc7+ checks the king and attacks the rook. The king moves, the rook falls.' } },
      { p: 'Training tip: do fork puzzles in the <i>Puzzles</i> tab with the theme filter on “Fork”. Repetition builds the pattern memory that makes these jump out at you in games.' },
    ],
  },
  {
    id: 'skewers', title: 'Pins and skewers', area: 'tactic', minutes: 4,
    blurb: 'Attack along a line. The piece in front must move, and the one behind is lost.',
    body: [
      { p: 'A <b>pin</b> attacks a piece that cannot (or should not) move because something more valuable stands behind it. A <b>skewer</b> is the reverse: the valuable piece is in front, it must move, and the piece behind falls.' },
      { p: 'Rooks, bishops and queens do this because they move along lines. Whenever your opponent’s king and queen share a rank, file or diagonal, look for a check from that line.' },
      { board: { fen: '3k3q/8/8/8/8/8/8/R3K3 w - - 0 1', caption: 'Ra8+ skewers the king; after it moves the queen on h8 falls.', arrows: [['a1', 'a8'], ['a8', 'd8'], ['a8', 'h8']] } },
      { tryit: { fen: '3k3q/8/8/8/8/8/8/R3K3 w - - 0 1', solutions: ['a1a8'], hint: 'A check on the eighth rank.', explain: 'Ra8+ forces the king off the rank. Then Rxh8 wins the queen for nothing.' } },
    ],
  },
  {
    id: 'back-rank', title: 'Back-rank mates', area: 'mate', minutes: 3,
    blurb: 'The pawns that shield your king can also trap it. Spot it for you and against you.',
    body: [
      { p: 'If the king is stuck behind its own pawns on the back rank, a single rook or queen check can be mate. It decides games at every level, including masters.' },
      { list: ['<b>Defending:</b> give your king “luft” (a flight square) with h3/h6 or g3/g6 once your position is stable. Keep a rook guarding the back rank.', '<b>Attacking:</b> pull defenders away. Capture or deflect the piece guarding the rank.'] },
      { tryit: { fen: '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', solutions: ['a1a8'], hint: 'Is there anything that can block or capture?', explain: 'Ra8# . The king’s own pawns block f8, g7 and h7. Nothing can interpose.' } },
    ],
  },
  {
    id: 'opening', title: 'Opening principles that actually work', area: 'opening', minutes: 5,
    blurb: 'You do not need 20 moves of theory. You need a plan for the first 10.',
    body: [
      { list: ['<b>Fight for the center</b> with pawns on e4/d4 (or e5/d5), then support them with pieces.', '<b>Develop knights and bishops</b> before moving the same piece twice. Do not bring the queen out early.', '<b>Castle by move 8-10.</b> Your king is safer and your rook joins the game.', '<b>Connect the rooks</b>, then put them on open or semi-open files.', '<b>Do not grab pawns</b> while behind in development.'] },
      { board: { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 5', caption: 'A healthy Italian setup: center, both knights, both bishops out, ready to castle.' } },
      { p: 'Research on improving players shows a pattern: knowing <i>one</i> setup with each color and understanding why it works beats memorising many lines. Pick one system (for example the Italian with e4 as White, and a solid reply to e4 and d4 as Black) and keep it for 100 games.' },
    ],
  },
  {
    id: 'opposition', title: 'King and pawn endings: key squares', area: 'endgame', minutes: 5,
    blurb: 'The simplest endgame decides many games. One tempo is the difference between win and draw.',
    body: [
      { p: 'In king and pawn endings the king is a fighting piece. Your goal is to reach a <b>key square</b> in front of the pawn. From there the pawn promotes by force.' },
      { p: 'For a pawn on the 5th rank, the key squares are the three squares directly in front of it. Here White’s pawn is on d5. If the king reaches c6, d6 or e6 (with the pawn behind), White wins whoever is to move.' },
      { board: { fen: '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1', caption: 'White to move wins with Kc6 or Ke6. Kc5? lets Black draw.', arrows: [['d6', 'c6'], ['d6', 'e6']] } },
      { tryit: { fen: '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1', solutions: ['d6c6', 'd6e6'], hint: 'Do not go backwards. Keep the king in front of the pawn.', explain: 'Kc6 (or Ke6) forces Black’s king aside, and then d6 pushes through. Moving the king back, like Kc5, gives the draw.' } },
      { p: '<b>Opposition:</b> kings face each other with one square between. The side that does <i>not</i> have to move holds the opposition, and the other king must give way. Keeping the opposition is what makes the pawn run.' },
    ],
  },
  {
    id: 'converting', title: 'Converting a winning position', area: 'conversion', minutes: 4,
    blurb: 'Being ahead is not winning. Here is a checklist for finishing the job.',
    body: [
      { list: ['<b>Trade pieces, not pawns.</b> When ahead in material, every trade reduces counterplay.', '<b>Stop their plan first.</b> Ask: what does my opponent want to do? Prevent it, then proceed.', '<b>Do the safe thing.</b> A boring winning move beats a flashy one that creates complications.', '<b>Keep your king safe.</b> Most blown wins come from a sudden perpetual check or mate.', '<b>Use your extra material:</b> a passed pawn or extra piece creates a second front.'] },
      { p: 'After a game, the Spark review labels moves “Inaccuracy” or “Mistake” when you let a winning advantage slip. If your report shows many of those, this is the skill to train.' },
    ],
  },
  {
    id: 'calculation', title: 'Calculation: a method', area: 'defense', minutes: 5,
    blurb: 'Candidate moves, forcing lines first, and a clear stop rule.',
    body: [
      { list: ['<b>List candidate moves</b> in order: checks, captures, threats. Then quiet moves.', '<b>Follow forcing lines to the end.</b> A line is forcing when each reply is almost compelled.', '<b>Evaluate the final position</b>, not the middle of the line. Ask: whose pieces are better? Is anyone hanging?', '<b>Do not rely on hope.</b> If your plan only works when they play badly, look again.', '<b>Stop rule:</b> if you cannot find a clear improvement after reasonable effort, play the safe candidate and move on.'] },
      { p: 'This is the thinking process taught in most coaching systems. The skill improves with deliberate practice: solve puzzles slowly, visualise the whole line <i>before</i> moving a piece, then check.' },
    ],
  },
  {
    id: 'train-smart', title: 'How to improve fast (what the evidence says)', area: 'meta', minutes: 5,
    blurb: 'The research on skill-building, translated into a weekly routine.',
    body: [
      { p: 'Studies of chess players (and expertise in general) point to a few ideas that matter more than anything else. This app is built around them.' },
      { list: ['<b>Deliberate practice:</b> work on your <i>weaknesses</i> with immediate feedback. Playing endless blitz mostly repeats your habits. The training plan on the home page targets what your own games show.', '<b>Tactics volume:</b> pattern recognition is the largest lever below 2000. Aim for 15-20 min of puzzles most days. Short, frequent sessions beat one long one.', '<b>Spaced repetition:</b> puzzles you fail return later at growing intervals. Your own mistakes from game reviews are also turned into puzzles.', '<b>Analyse your games:</b> play, then review. A slow game you analyse is worth several you do not.', '<b>Slower games help:</b> they let you practise the thinking method. Use 10+0 or longer for rated games when learning.', '<b>Sleep, breaks and not tilting:</b> do not play on after two losses in a row. Performance drops sharply when tired or frustrated.'] },
      { p: 'A realistic weekly plan: 4-5 days of 15-20 min of puzzles, 3-4 slow games with a review of each, one lesson, and one endgame or opening topic. Progress is not linear. The rating chart will wiggle even when you are improving.' },
    ],
  },
];

export const LESSON_BY_ID = Object.fromEntries(LESSONS.map(l => [l.id, l]));
export const AREA_LESSONS = {
  hanging: ['blunder-check'], tactic: ['forks', 'skewers'], mate: ['back-rank'], conversion: ['converting'],
  defense: ['calculation'], positional: ['calculation', 'blunder-check'], opening: ['opening'], endgame: ['opposition'],
};
