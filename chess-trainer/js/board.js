// Interactive chess board: click + drag, animated pieces, arrows, badges, promotion chooser.
const FILES = 'abcdefgh';
export const sqName = (f, r) => FILES[f] + (r + 1);
const sqXY = sq => [FILES.indexOf(sq[0]), +sq[1] - 1];

let spriteReady = null;
let pieceSet = 'classic';
const SETS = { classic: 'assets/pieces.svg', staunty: 'assets/pieces-staunty.svg' };
export function loadSprite() {
  if (!spriteReady) {
    spriteReady = Promise.all(Object.entries(SETS).map(([name, url]) => fetch(url).then(r => r.text()).then(t => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      d.innerHTML = t.replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<g id="([wb][kqbnrp])"/g, `<g id="${name}-$1"`);
      document.body.appendChild(d);
    })));
  }
  return spriteReady;
}
export const pieceSVG = code => `<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#${pieceSet}-${code}"/></svg>`;
export function setPieceSet(name) {
  if (!SETS[name]) return;
  pieceSet = name;
  document.querySelectorAll('svg use').forEach(u => { const h = u.getAttribute('href') || ''; const m = /^#[a-z]+-([wb][kqbnrp])$/.exec(h); if (m) u.setAttribute('href', `#${name}-${m[1]}`); });
}

export class Board {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = Object.assign({ legalTargets: () => [], isPromotion: () => false, onMove: () => {}, canSelect: () => false }, opts);
    this.flipped = !!opts.flipped;
    this.pieces = []; // {el, sq, code}
    this.selected = null;
    this.drag = null;
    this.arrowsData = [];
    this.badges = {};
    this.marks = {};
    this.userArrows = []; this.rcSquares = [];
    this.build();
  }

  build() {
    this.el.classList.add('board');
    this.el.innerHTML = `<div class="sq-layer"></div><div class="piece-layer"></div>
      <svg class="arrow-layer" viewBox="0 0 8 8"><defs></defs></svg><div class="badge-layer"></div><div class="promo" hidden></div>`;
    this.sqLayer = this.el.querySelector('.sq-layer');
    this.pieceLayer = this.el.querySelector('.piece-layer');
    this.arrowLayer = this.el.querySelector('.arrow-layer');
    this.badgeLayer = this.el.querySelector('.badge-layer');
    this.promoEl = this.el.querySelector('.promo');
    this.sqEls = {};
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const d = document.createElement('div');
      const name = sqName(f, r);
      d.className = 'sq ' + ((f + r) % 2 === 0 ? 'dark' : 'light');
      d.dataset.sq = name;
      this.sqLayer.appendChild(d);
      this.sqEls[name] = d;
    }
    this.layoutSquares();
    this.el.addEventListener('contextmenu', e => e.preventDefault());           // no browser menu on the board
    this.el.addEventListener('pointerdown', e => { if (e.button === 2) { e.preventDefault(); this.rc = this.sqFromEvent(e); } else this.clearUser(); });
    window.addEventListener('pointerup', this._rcup = e => {
      if (e.button !== 2 || !this.rc) return;
      const from = this.rc, to = this.sqFromEvent(e); this.rc = null;
      if (!to) return;
      if (from === to) { const i = this.rcSquares.indexOf(to); if (i >= 0) this.rcSquares.splice(i, 1); else this.rcSquares.push(to); this.setMark('rc', this.rcSquares); return; }
      const i = this.userArrows.findIndex(a => a.from === from && a.to === to);
      if (i >= 0) this.userArrows.splice(i, 1); else this.userArrows.push({ from, to, color: '#e6b84c', opacity: 0.8 });
      this.renderArrows();
    });
    this.el.addEventListener('pointerdown', e => { if (e.button === 0) this.onDown(e); });
    window.addEventListener('pointermove', this._mv = e => this.onMove(e));
    window.addEventListener('pointerup', this._up = e => this.onUp(e));
  }

  clearUser() { if (this.userArrows.length || this.rcSquares.length) { this.userArrows = []; this.rcSquares = []; this.setMark('rc', null); this.renderArrows(); } }
  destroy() { window.removeEventListener('pointerup', this._rcup); window.removeEventListener('pointermove', this._mv); window.removeEventListener('pointerup', this._up); }

  pos(sq) { const [f, r] = sqXY(sq); return this.flipped ? [7 - f, r] : [f, 7 - r]; }

  layoutSquares() {
    for (const [name, d] of Object.entries(this.sqEls)) {
      const [x, y] = this.pos(name);
      d.style.transform = `translate(${x * 100}%,${y * 100}%)`;
      d.innerHTML = '';
      if (x === 0) d.insertAdjacentHTML('beforeend', `<i class="co rk">${name[1]}</i>`);
      if (y === 7) d.insertAdjacentHTML('beforeend', `<i class="co fl">${name[0]}</i>`);
    }
    for (const p of this.pieces) this.place(p.el, p.sq);
    this.renderBadges(); this.renderArrows();
  }

  place(el, sq) { const [x, y] = this.pos(sq); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }

  flip() { this.flipped = !this.flipped; this.layoutSquares(); }
  setFlipped(v) { if (this.flipped !== !!v) this.flip(); }

  // fen: only the placement field is used
  setFen(fen, animate = true) {
    this.clearUser();
    const rows = fen.split(' ')[0].split('/');
    const target = {};
    rows.forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else { target[sqName(f, 7 - i)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; }
      }
    });
    // keep pieces that are unchanged
    const rest = [];
    for (const p of this.pieces) {
      if (target[p.sq] === p.code) { delete target[p.sq]; p.keep = true; } else rest.push(p);
    }
    // move leftover pieces to nearest unmatched squares of same code
    const leftoverTargets = Object.entries(target);
    const used = new Set();
    const newPieces = this.pieces.filter(p => p.keep);
    for (const p of rest) {
      let best = null, bd = 99;
      leftoverTargets.forEach(([sq, code], i) => {
        if (used.has(i) || code !== p.code) return;
        const [a, b] = sqXY(sq), [c, d] = sqXY(p.sq);
        const dist = Math.abs(a - c) + Math.abs(b - d);
        if (dist < bd) { bd = dist; best = i; }
      });
      if (best !== null && animate) {
        used.add(best);
        p.sq = leftoverTargets[best][0];
        p.el.style.transition = '';
        this.place(p.el, p.sq);
        p.el.classList.remove('landed'); void p.el.offsetWidth; p.el.classList.add('landed');
        newPieces.push(p);
      } else {
        p.el.classList.add('gone');
        if (animate) this.burst(p.sq);
        const el = p.el; setTimeout(() => el.remove(), animate ? 180 : 0);
      }
    }
    leftoverTargets.forEach(([sq, code], i) => {
      if (used.has(i)) return;
      const el = document.createElement('div');
      el.className = 'piece';
      el.innerHTML = pieceSVG(code);
      this.place(el, sq);
      this.pieceLayer.appendChild(el);
      newPieces.push({ el, sq, code });
    });
    newPieces.forEach(p => delete p.keep);
    this.pieces = newPieces;
    this.clearSelection();
  }

  // ----- highlights ------
  setLastMove(from, to) { this.setMark('last', from && [from, to]); }
  setCheck(sq) { this.setMark('check', sq && [sq]); }
  setMark(kind, squares) {
    for (const d of Object.values(this.sqEls)) d.classList.remove(kind);
    (squares || []).forEach(s => this.sqEls[s]?.classList.add(kind));
  }
  clearSelection() {
    this.pieces.forEach(p => p.el.classList.remove('lifted'));
    this.selected = null;
    this.setMark('sel', null);
    for (const d of Object.values(this.sqEls)) { d.classList.remove('tgt', 'tgtcap'); }
  }
  select(sq) {
    this.clearSelection();
    const targets = this.opts.legalTargets(sq);
    if (!targets.length) return;
    this.selected = sq;
    this.setMark('sel', [sq]);
    this.pieceAt(sq)?.el.classList.add('lifted');
    for (const t of targets) this.sqEls[t].classList.add(this.pieceAt(t) ? 'tgtcap' : 'tgt');
  }
  burst(sq) {
    const [x, y] = this.pos(sq);
    const d = document.createElement('div');
    d.className = 'burst';
    d.style.left = `${x * 12.5}%`; d.style.top = `${y * 12.5}%`;
    this.badgeLayer.appendChild(d);
    setTimeout(() => d.remove(), 520);
  }
  pieceAt(sq) { return this.pieces.find(p => p.sq === sq); }

  // ----- arrows & badges -----
  setArrows(list) { this.arrowsData = list || []; this.renderArrows(); }
  renderArrows() {
    const defs = new Map();
    let body = '';
    for (const a of [...this.arrowsData, ...this.userArrows]) {
      const [x1, y1] = this.pos(a.from), [x2, y2] = this.pos(a.to);
      const c = a.color || '#d97757';
      const id = 'ah' + c.replace(/[^a-z0-9]/gi, '');
      defs.set(id, `<marker id="${id}" markerWidth="4" markerHeight="4" refX="2.4" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${c}"/></marker>`);
      let dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const sx = x1 + 0.5 + dx / len * 0.18, sy = y1 + 0.5 + dy / len * 0.18;
      const ex = x2 + 0.5 - dx / len * 0.3, ey = y2 + 0.5 - dy / len * 0.3;
      body += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${c}" stroke-width="${a.width || 0.17}" stroke-linecap="round" opacity="${a.opacity ?? 0.85}" marker-end="url(#${id})"/>`;
    }
    this.arrowLayer.innerHTML = `<defs>${[...defs.values()].join('')}</defs>${body}`;
  }
  setBadges(map) { this.badges = map || {}; this.renderBadges(); }
  renderBadges() {
    this.badgeLayer.innerHTML = '';
    for (const [sq, b] of Object.entries(this.badges)) {
      const [x, y] = this.pos(sq);
      const d = document.createElement('div');
      d.className = 'badge';
      d.style.left = `${x * 12.5 + 12.5}%`; d.style.top = `${y * 12.5}%`;
      d.style.background = b.color; d.textContent = b.text; d.title = b.title || '';
      this.badgeLayer.appendChild(d);
    }
  }

  // ----- input -----
  sqFromEvent(e) {
    const r = this.el.getBoundingClientRect();
    let x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return this.flipped ? sqName(7 - x, y) : sqName(x, 7 - y);
  }
  onDown(e) {
    if (e.button > 0 || !this.promoEl.hidden) return;
    const sq = this.sqFromEvent(e);
    if (!sq) return;
    if (this.selected && this.opts.legalTargets(this.selected).includes(sq)) { this.attempt(this.selected, sq); return; }
    const p = this.pieceAt(sq);
    if (p && this.opts.canSelect(sq)) {
      this.select(sq);
      if (this.selected) {
        this.drag = { sq, p, startX: e.clientX, startY: e.clientY, moved: false };
      }
    } else this.clearSelection();
  }
  onMove(e) {
    const d = this.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return;
    if (!d.moved) { d.moved = true; d.p.el.classList.add('dragging'); }
    const r = this.el.getBoundingClientRect(), s = r.width / 8;
    d.p.el.style.transform = `translate(${e.clientX - r.left - s / 2}px,${e.clientY - r.top - s / 2}px)`;
  }
  onUp(e) {
    const d = this.drag; if (!d) return;
    this.drag = null;
    d.p.el.classList.remove('dragging');
    if (!d.moved) return;
    const to = this.sqFromEvent(e);
    this.place(d.p.el, d.sq);
    if (to && to !== d.sq && this.opts.legalTargets(d.sq).includes(to)) this.attempt(d.sq, to, true);
    else this.clearSelection();
  }
  attempt(from, to, dropped) {
    if (this.opts.isPromotion(from, to)) {
      const color = this.pieceAt(from).code[0];
      this.showPromo(from, to, color);
      return;
    }
    this.clearSelection();
    this.opts.onMove(from, to, undefined, dropped);
  }
  showPromo(from, to, color) {
    const [x] = this.pos(to);
    const down = this.pos(to)[1] === 0;
    this.promoEl.hidden = false;
    this.promoEl.style.left = `${x * 12.5}%`;
    this.promoEl.style.top = down ? '0' : '50%';
    const order = down ? ['q', 'n', 'r', 'b'] : ['b', 'r', 'n', 'q'];
    this.promoEl.innerHTML = order.map(p => `<button data-p="${p}">${pieceSVG(color + p)}</button>`).join('');
    const close = () => { this.promoEl.hidden = true; this.promoEl.innerHTML = ''; };
    this.promoEl.onclick = e => {
      const b = e.target.closest('button');
      if (!b) { close(); this.clearSelection(); return; }
      close(); this.clearSelection();
      this.opts.onMove(from, to, b.dataset.p);
    };
  }
}
