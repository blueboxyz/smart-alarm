import { Board, loadSprite } from './board.js';
import { Chess } from '../vendor/chess.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

/** Board wired to a chess.js instance. `side` = 'w' | 'b' | 'both' | null (who the user may move). */
export function interactiveBoard(el, game, { side = 'w', flipped = false, onMove } = {}) {
  let allowed = side;
  const ctl = {
    game,
    get side() { return allowed; },
    setSide(s) { allowed = s; },
    board: null,
    sync(animate = true) {
      const b = ctl.board;
      b.setFen(game.fen(), animate);
      const hist = game.history({ verbose: true });
      const last = hist[hist.length - 1];
      b.setLastMove(last?.from, last?.to);
      let ksq = null;
      if (game.inCheck()) {
        const t = game.turn();
        for (const row of game.board()) for (const p of row) if (p && p.type === 'k' && p.color === t) ksq = p.square;
      }
      b.setCheck(ksq);
    },
  };
  ctl.board = new Board(el, {
    flipped,
    legalTargets: sq => game.moves({ square: sq, verbose: true }).map(m => m.to),
    canSelect: sq => {
      if (!allowed) return false;
      const p = game.get(sq);
      return !!p && p.color === game.turn() && (allowed === 'both' || allowed === p.color);
    },
    isPromotion: (from, to) => game.moves({ square: from, verbose: true }).some(m => m.to === to && m.promotion),
    onMove: (from, to, promo, dropped) => onMove?.(from, to, promo, dropped),
  });
  return ctl;
}

export async function ready() { await loadSprite(); }

export function toast(msg) {
  const t = h(`<div class="toast">${esc(msg)}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

export function modal(html, { closable = true } = {}) {
  const m = h(`<div class="modal-back"><div class="modal">${html}</div></div>`);
  if (closable) m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  return m;
}
export const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function confetti(power = 1) {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70';
  c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
  const ctx = c.getContext('2d'), cols = ['#d97757', '#f6a27f', '#ece6dc', '#7fb069', '#e6b84c', '#5b8bb9'];
  const ps = Array.from({ length: Math.round(110 * power) }, () => ({ x: c.width / 2 + (Math.random() - .5) * 120, y: c.height * 0.45, vx: (Math.random() - .5) * 15, vy: -Math.random() * 15 - 4, s: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: cols[Math.floor(Math.random() * cols.length)] }));
  let t = 0;
  (function frame() {
    ctx.clearRect(0, 0, c.width, c.height); t++;
    for (const p of ps) { p.vy += 0.38; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.globalAlpha = Math.max(0, 1 - t / 150); ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); ctx.restore(); }
    if (t < 150) requestAnimationFrame(frame); else c.remove();
  })();
}

/** Copy text to the clipboard. Works on plain-http pages too (falls back to a selectable box). */
export async function copyText(text, label = 'Copied') {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); toast(label); return true; } } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); ta.remove();
    if (ok) { toast(label); return true; }
  } catch { /* fall through */ }
  const m = modal(`<h3>Copy this</h3><textarea class="copybox" readonly>${esc(text)}</textarea><p class="muted small">Select all and copy.</p>`);
  const ta = m.querySelector('textarea'); ta.focus(); ta.select();
  return false;
}

/** PGN of a saved game (import it into chess.com / lichess). */
export function gamePGN(game) {
  const c = new Chess();
  const you = 'You', opp = game.opponent?.name || 'Opponent';
  const d = new Date(game.date || Date.now());
  const white = game.color === 'white' ? you : opp, black = game.color === 'white' ? opp : you;
  c.setHeader('Event', game.rated ? 'Spark Chess rated game' : 'Spark Chess practice game');
  c.setHeader('Site', 'Spark Chess');
  c.setHeader('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
  c.setHeader('White', white); c.setHeader('Black', black); c.setHeader('Result', game.result || '*');
  if (game.opponent?.elo) c.setHeader(game.color === 'white' ? 'BlackElo' : 'WhiteElo', String(game.opponent.elo));
  if (game.analysis?.opening) c.setHeader('Opening', game.analysis.opening);
  for (const m of game.moves) { try { c.move(m.san); } catch { break; } }
  return c.pgn();
}
