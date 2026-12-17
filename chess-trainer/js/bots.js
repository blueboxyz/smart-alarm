// Bot personalities, dialogue, move selection and rated-opponent generation.
import { toCp } from './engine.js';
import { load } from './store.js';

// ---- dialogue by archetype. events: start good blunder oops capture lost check winning losing win lose draw resign
export const LINES = {
  friendly: {
    start: ["Hi! Good luck, have fun!", "Ooh, a new game! Let's go!"],
    good: ["Nice move! I didn't see that coming.", "Ooh, that's clever."],
    blunder: ["Hmm, are you sure about that one?", "Oh! I think I can take advantage of that, sorry!"],
    oops: ["Oops... did I just mess up?", "Whoops! That wasn't my plan."],
    capture: ["Sorry, I'll take that!", "Yoink! Thank you."],
    lost: ["Aw, you got me.", "Okay okay, fair trade."],
    check: ["Check! Hope that's okay!", "Knock knock, your king!"],
    winning: ["I think I'm doing well... is this real?", "This is going great for me!"],
    losing: ["Uh oh. This is getting tough.", "You're really good at this!"],
    win: ["Good game! That was fun. We should play again!", "I won?! Great game, thanks!"],
    lose: ["Wow, well played! You deserved that.", "Good game! You were great."],
    draw: ["A draw! Fair enough, good game!"],
    resign: ["Aw, you gave up! Rematch?"],
  },
  trash: {
    start: ["Let's see what you got. Spoiler: nothing.", "Another victim. Let's go."],
    good: ["Lucky move. Won't happen twice.", "Even a broken clock, huh."],
    blunder: ["LOL. Did you even look at the board?", "That's a gift. Thanks."],
    oops: ["Okay, that was on purpose. Obviously.", "Shut up, I meant that."],
    capture: ["Mine now.", "Thanks for the free piece."],
    lost: ["Whatever, I have plenty more.", "Enjoy it while it lasts."],
    check: ["Check. Sweat a little.", "Your king looks nervous."],
    winning: ["This is over and you know it.", "GG already, honestly."],
    losing: ["...this doesn't count. I'm distracted.", "Okay you're not totally terrible."],
    win: ["Easy. Come back when you've practiced.", "GG, no re. Kidding. Rematch, I'll do it again."],
    lose: ["I was lagging. Obviously. Rematch.", "...fine. Good game. Don't get cocky."],
    draw: ["A draw? I let you have that."],
    resign: ["Rage quit? Classic."],
  },
  grandpa: {
    start: ["Ah, a game. Let me put my glasses on.", "Back in my day we played by candlelight. Your move, son."],
    good: ["Well I'll be. That's a fine move.", "Hm, you've been studying, haven't you?"],
    blunder: ["Oh dear, I think you've left something hanging.", "Careful now, careful."],
    oops: ["Oh, my hand slipped. Old age.", "Hmm. I meant to do something else."],
    capture: ["Thank you kindly.", "I'll just take this, if you don't mind."],
    lost: ["Ah, you got me there.", "Well, that's chess for you."],
    check: ["Check, young one.", "Mind your king."],
    winning: ["I might just pull this off at my age.", "Things are looking rosy."],
    losing: ["You're giving me a run for my pension.", "Hm, tricky. Let me think a bit."],
    win: ["Ha! Still got it. Good game, friend.", "Another one for the old timer."],
    lose: ["Beaten by the youth again! Well played.", "You've earned it. Good game."],
    draw: ["A draw. A gentleman's result."],
    resign: ["Giving up already? Patience, patience."],
  },
  scholar: {
    start: ["Let us begin. May the better calculation prevail.", "Interesting. I shall play according to principle."],
    good: ["Accurate. That was the critical move.", "A sound choice. I had underestimated it."],
    blunder: ["That is inaccurate. It concedes material.", "Objectively, that loses ground."],
    oops: ["Hm. That was imprecise on my part.", "I overlooked a resource. Noted."],
    capture: ["Material gained. As expected.", "That piece was insufficiently defended."],
    lost: ["A fair exchange, though not ideal.", "Noted. I'll recalibrate."],
    check: ["Check. Forcing moves first, as they say.", "Check."],
    winning: ["The evaluation is in my favour now.", "My position is clearly better."],
    losing: ["Your position is now preferable. Impressive.", "I appear to be worse. Hmm."],
    win: ["Thank you for the game. Study your endgames.", "A logical result. Well fought."],
    lose: ["Excellent play. I'll analyse this later.", "You outplayed me. Congratulations."],
    draw: ["A draw is a fair assessment."],
    resign: ["Resignation accepted. Review the game, it's instructive."],
  },
  aggro: {
    start: ["I'm coming for your king. Right now.", "Attack, attack, attack!"],
    good: ["Ha! You can hit back, I like it!", "Fine, you wanna fight? Let's fight."],
    blunder: ["BLOOD IN THE WATER!", "You just opened the gates!"],
    oops: ["Aggression has a price. Worth it!", "A tiny setback. I'm still charging."],
    capture: ["Crunch!", "Feed me more pieces!"],
    lost: ["Trade me, fine. I've got more.", "Pfft. A scratch."],
    check: ["CHECK! Run, little king!", "Boom. Check!"],
    winning: ["Your king is dead, you just don't know it.", "Here comes the finish!"],
    losing: ["Okay, defence mode. I hate this.", "Hold on, I'm regrouping the attack."],
    win: ["DESTROYED. Good fight though!", "That's how you play chess, full send."],
    lose: ["You survived the storm. Respect.", "Argh! Next time I'll crush you."],
    draw: ["A draw?! Boring. Rematch!"],
    resign: ["Scared? Haha. See you next round."],
  },
  nervous: {
    start: ["Oh no, we're starting? Okay okay okay.", "Um, hi. Please be gentle."],
    good: ["Oh no, that's a good move, isn't it?", "I feel like that was bad for me."],
    blunder: ["Wait... is that a mistake? Or a trap?!", "Huh? Why would you do that? Is it a trap?"],
    oops: ["AAH I hung something, didn't I?", "I'm so sorry, I blundered, didn't I?"],
    capture: ["Wait, I can take that?! Okay!", "Taking it! Is it free?! It's free!"],
    lost: ["Noooo, my piece!", "Oh. Ow."],
    check: ["Um, check? Sorry?", "Check! I think! Yes!"],
    winning: ["Am I... winning? That never happens.", "Don't jinx it, don't jinx it."],
    losing: ["This is fine. It's fine. I'm fine.", "I think I'm in trouble..."],
    win: ["I WON?! Wow! Thank you!!", "Wait, I really won? Good game!"],
    lose: ["I knew it. Great game though!", "Yeah, that makes sense. Well played!"],
    draw: ["A draw? That's like a win for me!"],
    resign: ["Oh... okay. Sorry if I was too aggressive?"],
  },
  robot: {
    start: ["INITIALIZING. GAME START. HUMAN DETECTED.", "Calculating. Calculating. Ready."],
    good: ["Evaluation updated. Move: acceptable.", "Unexpected input. Adapting."],
    blunder: ["Error detected in your move. Exploiting.", "Your move reduces win probability. Thank you."],
    oops: ["Error. Recalculating.", "Suboptimal output generated."],
    capture: ["Piece acquired.", "Material +1. Efficiency maintained."],
    lost: ["Piece lost. Within tolerance.", "Loss registered."],
    check: ["Check. King safety: critical.", "Alert. Your king is attacked."],
    winning: ["Win probability: increasing.", "Outcome predicted. Confidence high."],
    losing: ["Warning: evaluation unfavourable.", "Running contingency algorithms."],
    win: ["Result: victory. Thank you for playing.", "Win recorded. Good game, human."],
    lose: ["Defeat acknowledged. Learning.", "Evaluation: you were better. Updating weights."],
    draw: ["Result: draw. Both outputs equal."],
    resign: ["Resignation logged. Efficient."],
  },
  poet: {
    start: ["Sixty-four squares, a quiet stage. Let us dance.", "The board is a sea. Shall we sail?"],
    good: ["A move like a whispered line of verse.", "Beautiful. You see the music in it."],
    blunder: ["Alas, a note out of tune.", "A single wrong step can unmake a verse."],
    oops: ["Even poets misplace a word.", "A clumsy rhyme, I admit."],
    capture: ["A pawn falls like autumn leaves.", "I gather what the board lets fall."],
    lost: ["A sacrifice, to the river of time.", "Goodbye, sweet piece."],
    check: ["Your king hears thunder. Check.", "Check, like a bell tolling."],
    winning: ["The tide turns in my favour.", "The final stanza approaches."],
    losing: ["The tide is against me. Still, I sail.", "Dusk falls upon my position."],
    win: ["A game well-written, though the ending was mine.", "Thank you for the verse. Victory is mine."],
    lose: ["You wrote the better ending. Bravo.", "A masterpiece of yours. I bow."],
    draw: ["A draw, like an unfinished poem."],
    resign: ["You close the book too soon."],
  },
  streamer: {
    start: ["Chat, we're live! Don't forget to subscribe! Let's go!", "Alright chat, easy win incoming. Or maybe not!"],
    good: ["CHAT DID YOU SEE THAT?! Clean move.", "Okay okay, that was actually sick."],
    blunder: ["Chat, he blundered. Clip it. CLIP IT!", "Bro. BRO. What was that? Chat?!"],
    oops: ["Chat don't look. Don't look at that move.", "That was my 'content' move. Totally planned."],
    capture: ["Free real estate!", "Pog. Taking that, thanks chat."],
    lost: ["Chat is spamming F in the chat.", "Okay that hurt, chat."],
    check: ["CHECK! Let's gooo!", "Spicy check incoming."],
    winning: ["We're so back. Drop a like if you believe!", "This is the highlight of the stream."],
    losing: ["Chat, I think I'm cooked.", "Alright chat, we need a miracle. Spam W."],
    win: ["GG! Don't forget to like and subscribe!", "W for the streamer! Thanks for the game!"],
    lose: ["GG. Chat says you're the real deal.", "Wow, I got cooked on stream. Well played."],
    draw: ["A draw. Chat wants a rematch."],
    resign: ["Rage quit! Chat is loving it."],
  },
  spark: {
    start: ["Hello. I'll try to be gentle. I won't, but I'll try.", "Let's play. Don't worry, I'm very good at this."],
    good: ["Oh? That's... actually decent.", "Interesting. I'll allow it."],
    blunder: ["Thank you. That one changes everything.", "That was the losing move. Not that I'm counting."],
    oops: ["I'm... a spark of chaos. This is fine.", "A deliberate inaccuracy. Keeping it interesting."],
    capture: ["Mine.", "I'll take that, thanks."],
    lost: ["Fine. Take it. It doesn't help you.", "A sacrifice. You'll see why."],
    check: ["Check.", "Check. Let's speed this up."],
    winning: ["It's over. I'm just formalizing it.", "I can see the end of this game from here."],
    losing: ["...impossible. Well played.", "Hm. You're better than I calculated."],
    win: ["Good game. Review it, then come back stronger.", "Thanks for playing. There's plenty to learn from this one."],
    lose: ["You actually did it. Remarkable.", "Okay. That was special. Well played."],
    draw: ["A draw against me. That's quite an achievement."],
    resign: ["A wise choice. Want to analyse it together?"],
  },
};

// ---- practice roster (ratings are shown here, hidden in rated games)
export const ROSTER = [
  { id: 'pip',    name: 'Pip',          elo: 400,  arch: 'nervous',  hue: 200, blurb: 'Learning the pieces. Panics a lot.' },
  { id: 'mabel',  name: 'Mabel',        elo: 600,  arch: 'friendly', hue: 130, blurb: 'Kind and chatty. Forgets her bishops.' },
  { id: 'brick',  name: 'Brick',        elo: 800,  arch: 'trash',    hue: 10,  blurb: 'Loud, confident, hangs queens.' },
  { id: 'quill',  name: 'Prof. Quill',  elo: 1000, arch: 'scholar',  hue: 260, blurb: 'Plays by the book. Literally.' },
  { id: 'joe',    name: 'Grandpa Joe',  elo: 1200, arch: 'grandpa',  hue: 35,  blurb: '40 years at the park tables.' },
  { id: 'vex',    name: 'Vex',          elo: 1400, arch: 'aggro',    hue: 350, blurb: 'Sacrifices first, asks later.' },
  { id: 'luna',   name: 'Luna',         elo: 1600, arch: 'poet',     hue: 285, blurb: 'Positional and patient.' },
  { id: 'kayla',  name: 'Kayla Live',   elo: 1800, arch: 'streamer', hue: 170, blurb: 'Streams blitz. Dangerous in tactics.' },
  { id: 'null',   name: 'Dr. Null',     elo: 2000, arch: 'robot',    hue: 190, blurb: 'Cold, precise, never tilts.' },
  { id: 'ingrid', name: 'Ingrid',       elo: 2200, arch: 'scholar',  hue: 215, blurb: 'Titled player. Converts any edge.' },
  { id: 'viktor', name: 'Viktor',       elo: 2450, arch: 'trash',    hue: 0,   blurb: 'Grandmaster swagger.' },
  { id: 'zeno',   name: 'Zeno',         elo: 2700, arch: 'robot',    hue: 150, blurb: 'Near-perfect calculation.' },
  { id: 'spark',  name: 'Spark',        elo: 3200, arch: 'spark',    hue: 22,  blurb: 'The trainer, at full power. Insane.', special: true },
];

const NAMES = ['Aiden','Mira','Tomas','Noor','Felix','Sana','Leo','Ines','Kofi','Yuki','Rafa','Elsa','Omar','Zoe','Bruno','Hana','Dmitri','Lena','Marco','Tess','Ravi','Clara','Jonas','Nia','Oskar','Pia','Idris','Mei','Hugo','Amara'];
const TAGS = ['_plays','_checkmate','xx','_gambit','the_rook','_knight','Pawn','_blitz','♟','_endgame','_fork','_pin'];
const ARCHS = Object.keys(LINES).filter(a => a !== 'spark');

function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 0.5; }

/** Rated-match opponent: roughly your level, sometimes a lot stronger (hidden) or weaker. */
export function makeRatedOpponent(rating, gamesPlayed) {
  let delta = Math.round(gauss() * 70);
  let tier = 'even';
  const r = Math.random();
  if (gamesPlayed === 0) { delta = Math.round(gauss() * 50); }
  else if (gamesPlayed < 5) { delta = Math.round(gauss() * 40); }
  else if (r < 0.08) { delta = 100 + Math.round(Math.random() * 180); tier = 'giant'; }
  else if (r < 0.23) { delta = -(80 + Math.round(Math.random() * 170)); tier = 'weaker'; }
  const elo = Math.max(400, Math.min(2900, Math.round((rating + delta) / 10) * 10));
  const arch = ARCHS[Math.floor(Math.random() * ARCHS.length)];
  const base = NAMES[Math.floor(Math.random() * NAMES.length)];
  const name = Math.random() < 0.4 ? base + TAGS[Math.floor(Math.random() * TAGS.length)] : base + Math.floor(Math.random() * 90 + 10);
  return { id: 'rated-' + Date.now(), name, elo, arch, hue: Math.floor(Math.random() * 360), tier, rated: true, blurb: '' };
}

export function pickLine(bot, ev) {
  const a = LINES[bot.arch] || LINES.friendly;
  const list = a[ev] || [];
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

// ---- strength model
// Below ~2200 a bot is a shallow search with noise PLUS "careless" moves: with some probability per move it plays a
// plausible-looking but inferior move (the kind that hangs a piece), like a real club player. Above that it uses Stockfish's
// UCI_Elo limiter. `calib` shifts every bot's strength (slider in settings).
export const DEFAULT_CALIB = -100;
export const effElo = bot => bot.special ? 3200 : Math.max(300, bot.elo + (load().settings.calib ?? DEFAULT_CALIB));
export const carelessP = e => Math.max(0, Math.min(0.45, 0.45 * Math.exp(-(e - 300) / 520)));
function sampleParams(e) {
  const depth = e < 700 ? 1 : e < 1000 ? 2 : e < 1250 ? 3 : e < 1500 ? 4 : e < 1750 ? 5 : e < 1950 ? 6 : e < 2100 ? 7 : Math.min(16, 8 + Math.round((e - 2100) / 110));
  const temp = e < 600 ? 300 : e < 1100 ? 170 - (e - 600) * 0.1 : e < 1500 ? 100 - (e - 1100) * 0.125 : Math.max(18, 45 - (e - 1500) * 0.045);
  return { depth, temp, careless: carelessP(e) };
}
export function botSearchParams(bot) {
  if (bot.special) return { mode: 'full', movetime: 1100 };
  const e = effElo(bot);
  return { mode: 'sample', e };
}

export async function chooseBotMove(engine, fen, bot) {
  const p = botSearchParams(bot);
  if (p.mode === 'full') { const r = await engine.go(fen, { movetime: p.movetime }); return { move: r.best, cp: toCp(r.lines[0].score) }; }
  if (p.mode === 'elo') { const r = await engine.go(fen, { movetime: p.movetime, elo: p.elo }); return { move: r.best, cp: r.lines[0] ? toCp(r.lines[0].score) : 0 }; }
  const { depth, temp, careless } = sampleParams(p.e);
  const r = await engine.go(fen, { depth, multipv: p.e < 1500 ? 8 : 4, keep: true });
  const lines = r.lines.filter(l => l.pv && l.pv[0]);
  if (!lines.length) return { move: r.best, cp: 0 };
  const best = toCp(lines[0].score);
  const fullmove = +fen.split(' ')[5] || 1;
  // careless move: skip the two best candidates (not during the first few opening moves)
  if (lines.length > 2 && fullmove > 3 && Math.random() < careless) {
    const l = lines[2 + Math.floor(Math.random() * (lines.length - 2))];
    return { move: l.pv[0], cp: toCp(l.score), bestCp: best };
  }
  const top = lines.slice(0, 4);
  const w = top.map(l => {
    let cp = toCp(l.score) - best;
    if (bot.arch === 'aggro' || bot.arch === 'streamer') cp += /x|\+/.test(l.pv[0]) ? 15 : 0;
    return Math.exp(Math.max(-3000, cp) / temp);
  });
  let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
  for (; i < w.length - 1; i++) { x -= w[i]; if (x <= 0) break; }
  return { move: top[i].pv[0], cp: toCp(top[i].score), bestCp: best };
}

export function opponentSummary(bot) { return `${bot.name}${bot.rated ? '' : ' · ' + bot.elo}`; }
