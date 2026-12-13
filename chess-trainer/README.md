# Spark Chess

A static, no-backend chess trainer. Everything runs in the browser; progress is stored in `localStorage` (export/import from the home page footer).

- **Rated** – random hidden-strength opponents, 5-game placement, Elo that moves with results; opponent rating revealed after the game.
- **Play** – 13 bots with personalities and dialogue, plus **Spark** at full Stockfish strength. Live coach, hints, takebacks.
- **Review** – Stockfish depth-12 analysis of every move: Brilliant / Great / Best / Excellent / Good / Book / Inaccuracy / Mistake / Miss / Blunder, accuracy, eval graph, opening name, "try it again".
- **Puzzles** – 500+ engine-verified puzzles, adaptive puzzle rating, theme filter, spaced repetition; your own mistakes become puzzles.
- **Learn** – short lessons with interactive positions, and a daily plan built from your weakness profile.

## Run locally
    python3 -m http.server 8080     # then open http://localhost:8080

## Deploy to a VPS
    ./deploy/deploy.sh root@YOUR_IP

(installs nginx, copies the site to `/var/www/spark-chess`, serves it on port 80).

## Regenerate puzzles
    node tools/gen-puzzles.mjs out.json 100 <seed> <minStableDepth>

Third-party: Stockfish 18 (GPL-3, `vendor/`), chess.js (BSD-2), piece art by Cburnett (CC BY-SA 3.0) and Staunty by sadsnake1 (CC BY-NC-SA 4.0, non-commercial use).
