import { Board, loadSprite } from './board.js';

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
