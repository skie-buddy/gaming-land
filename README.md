# 🎮 GAMING LAND — The Ultimate Online Gaming Universe

15 free, original, playable browser games. No download, no account, no ads, no gambling.
Progress (favourites, high scores, recently played, achievements) is saved in your
browser's localStorage only.

**Live (after publish):** https://skie-buddy.github.io/gaming-land/

## Games
| Game | Category | Mode | Controls |
|---|---|---|---|
| Endless Highway | Racing | Single | ←/→ steer, ↑ boost, touch buttons |
| Space Defender | Action | Single | Arrows move, Space shoot, touch drag |
| Shadow Fighter | Fighting | Single / Local 2P | P1 WASD+F/G · P2 Arrows+K/L |
| Treasure Quest | Adventure | Single | Arrows/WASD, touch D-pad |
| Zombie Escape | Action | Single | WASD + mouse aim/shoot, touch |
| Block Puzzle | Puzzle | Single | Tap piece → tap board, R rotate |
| Match Master | Puzzle | Single | Tap-tap or swipe gems |
| Bubble Pop | Puzzle | Single | Aim + click/tap to shoot |
| Chess Arena | Strategy | Single / Local 2P | Tap piece → highlighted square |
| Speed Runner | Action | Single | Space jump, ↓ duck, tap |
| Tower Guardian | Strategy | Single | Tap tile to build towers |
| Mini Golf | Sports | Single | Drag back, release to putt |
| Stack Tower | Relaxing | Single | Space / tap to drop |
| Memory Match | Puzzle | Single / Local 2P | Tap cards |
| Farm Builder | Relaxing | Single | Tap plots to plant/water/harvest |

Platform: search, categories, favourites (My Games), continue playing, recommended,
daily challenge, achievements, difficulty select, sound on/off, fullscreen, pause/restart.

## Run locally
Any static server, e.g. `python3 -m http.server` in this folder, then open
http://localhost:8000 — or just open `index.html` (service worker needs http/https).

## Deploy (GitHub Pages)
1. Create a public repo `gaming-land`.
2. Upload all files preserving structure (`index.html`, `assets/`, `games/`, `sw.js`, `manifest.webmanifest`).
3. Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.

## Architecture
- `assets/catalogue.js` — central game catalogue (title, description, category, type,
  emoji thumbnail + hue, mode, difficulty, controls, flags). Add a game = add an entry.
- `assets/app.js` — platform shell: routing, home sections, search, favourites,
  scores/achievements (localStorage), game player (lazy-loads each game file on open).
- `games/<id>.js` — one self-contained file per game, loaded only when opened.

### Add a new game (template)
```js
window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['mygame'] = function (el, api) {
  // api: {difficulty, mode:'single'|'2p', names:[p1,p2],
  //       setScore(n), setInfo(text), end(score,message), beep(freq,dur), rand(a,b),
  //       onPause(fn), onResume(fn), onRestart(fn)}
  el.innerHTML = '<canvas width="720" height="480"></canvas>';
  let raf, paused = false;
  api.onPause(() => { paused = true; cancelAnimationFrame(raf); });
  api.onResume(() => { paused = false; loop(); });
  api.onRestart(() => { /* reset state */ });
  function loop(){ /* draw/update */ if(!paused) raf = requestAnimationFrame(loop); }
  loop();
  return function cleanup(){ cancelAnimationFrame(raf); el.innerHTML=''; };
};
```
Then add a catalogue entry with `id:'mygame'` — it appears everywhere automatically.
The catalogue scales to 50–100+ games without redesign.

## Multiplayer
**Working now: local multiplayer** — Shadow Fighter, Chess Arena and Memory Match
support two players on the same device (pass-and-play / shared keyboard).

**Online multiplayer is NOT deployed** (GitHub Pages is static — no server).
To add genuine online rooms later:
1. Deploy a small WebSocket server (Node `ws` / Socket.IO, or a hosted realtime
   service) separate from this static site.
2. Server responsibilities: room creation with invite codes, matchmaking queue,
   authoritative state sync (or move relay for turn-based games like Chess/Memory),
   score/leaderboard storage, disconnect/reconnect handling.
3. Client: add a `net.js` module connecting to `wss://your-server`, with the same
   game interface — games send moves (`{type:'move', ...}`) and apply remote moves.
   Turn-based games (Chess, Memory, Match) are the easiest first step; real-time
   games (Fighter, Highway) need tick-based state sync + client prediction.
4. Never fake it: only label a game "online" once the server is live.

## Testing report (2026-12-23)
- JS syntax (`node --check`): all platform + 15 game files pass.
- Catalogue completeness: 15 entries, every `games/<id>.js` exists and registers
  `GL_GAMES['<id>']` — verified by script.
- Chess engine: perft start 20/400/8902, Kiwipete 48/2039, castling (incl.
  through-check rejection), en passant (incl. pin), promotion, checkmate,
  stalemate, pinned piece, AI legal over 80-ply self-play at all difficulties,
  hard AI finds mate-in-1 — all passed.
- Action games (highway/space/fighter/treasure/zombie): headless smoke test
  mount → frames → pause/resume/restart → cleanup, RAF stops correctly.
- HTTP serve check: index, assets and game files return 200 (see publish checklist).
- Not yet done: visual click-through of every game in a real browser at mobile
  width — recommended after deploy.

## Honest limits
- Chess AI is a simple depth-2 minimax (easy = depth 1 + blunders): good for casual
  play, not a strong engine.
- Trending/popular sections use editor flags + your local play counts (no server,
  so no global stats). Daily challenge rotates by date.
- Sound is simple WebAudio bleeps. Art is original canvas/CSS/emoji — no copyrighted assets.
