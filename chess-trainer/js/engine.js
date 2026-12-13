// Thin UCI wrapper around Stockfish (WASM, single-thread, runs in a Web Worker).
export class Engine {
  constructor() {
    this.w = new Worker('vendor/stockfish-18-lite-single.js');
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.w.onmessage = e => { const l = String(e.data); for (const f of [...this.listeners]) if (f(l)) this.listeners.delete(f); };
    this.ready = this._init();
    this.current = null;
  }
  send(c) { this.w.postMessage(c); }
  wait(pred) { return new Promise(res => { const f = l => { if (pred(l)) { res(l); return true; } return false; }; this.listeners.add(f); }); }
  async _init() {
    this.send('uci'); await this.wait(l => l === 'uciok');
    this.send('setoption name Hash value 32');
    this.send('isready'); await this.wait(l => l === 'readyok');
  }
  /** Search a position. Returns { best, lines:[{multipv, depth, score:{kind,val}, pv:[uci]}] } (scores from side to move) */
  go(fen, { depth, movetime, multipv = 1, elo = null, keep = false } = {}) {
    const job = this.queue.then(async () => {
      await this.ready;
      if (!keep) this.send('ucinewgame');
      this.send(`setoption name MultiPV value ${multipv}`);
      if (elo) { this.send('setoption name UCI_LimitStrength value true'); this.send(`setoption name UCI_Elo value ${elo}`); }
      else this.send('setoption name UCI_LimitStrength value false');
      this.send(`position fen ${fen}`);
      const lines = {};
      const off = (l) => {
        if (l.startsWith('info') && l.includes(' pv ') && l.includes(' score ')) {
          const m = / multipv (\d+)/.exec(l); const mp = m ? +m[1] : 1;
          const sc = / score (cp|mate) (-?\d+)/.exec(l);
          const d = +/ depth (\d+)/.exec(l)[1];
          lines[mp] = { multipv: mp, depth: d, score: { kind: sc[1], val: +sc[2] }, pv: l.split(' pv ')[1].trim().split(' ') };
        }
        return false;
      };
      this.listeners.add(off);
      const done = this.wait(l => l.startsWith('bestmove'));
      this.send(`go ${movetime ? 'movetime ' + movetime : 'depth ' + (depth || 12)}`);
      this.current = done;
      const bm = await done;
      this.listeners.delete(off);
      this.current = null;
      const best = bm.split(' ')[1];
      return { best: best === '(none)' ? null : best, lines: Object.values(lines).sort((a, b) => a.multipv - b.multipv) };
    });
    this.queue = job.catch(() => {});
    return job;
  }
  stop() { if (this.current) this.send('stop'); }
  terminate() { this.w.terminate(); }
}

export const MATE_CP = 10000;
/** score (side-to-move) -> centipawns, mate mapped to large values */
export const toCp = s => s.kind === 'mate' ? (s.val > 0 ? MATE_CP - s.val : -MATE_CP - s.val) : s.val;
export const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

let playEng = null, anaEng = null;
export const getPlayEngine = () => (playEng ||= new Engine());
export const getAnalysisEngine = () => (anaEng ||= new Engine());
