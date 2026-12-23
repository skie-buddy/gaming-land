# 🎮 GAMING LAND — The Ultimate Online Gaming Universe

59 free, original, playable browser games. No download, no account, no ads, no gambling.
Progress (favourites, high scores, recently played, achievements) is saved in your
browser's localStorage only.

**Live (after publish):** https://skie-buddy.github.io/gaming-land/

## 🌍 3D Open Worlds — five unique games (separate category)

Exactly five 3D open-world games, in their own homepage section, nav link
(🌍 3D Open Worlds) and category filter. Difficulty select = graphics quality
(Easy=low … Hard=high). Built on Three.js 0.149.0, lazy-loaded from the
jsDelivr CDN (cdnjs fallback) only when a 3D game opens — so these games need
internet on first load and are not available offline; every other game is.
Stylised procedural low-poly worlds, not AAA titles.

1. **Open-World Car Exploration** (Driving and Exploration) — peaceful
   free-roam driving, no racing/timers/opponents. City-selection screen with
   procedural destinations labelled inspired-by (Tokyo, Shizuoka, Kyoto,
   Osaka, New York, London, Paris — original procedural themes, NOT real
   imagery), garage (sports/SUV/off-road/classic/electric), ambient traffic,
   named discovery locations, cameras third/first/front/free, screenshot
   button, beach/bridge/tunnel elements, day/night, seasons, weather grip.
2. **Lost World Explorer** (Adventure) — jungle island, temples, cave,
   waterfall, swimming, 3 golden statues → temple treasure.
3. **Wilderness Survival** (Survival) — gather wood/stone/food, hunger/
   health/energy, craft campfire/axe/shelter, wolves at night, save progress.
4. **Superhero City** (Action) — original hero, climb/glide/fly, energy
   blasts, robot enemies, citizen rescues, upgrades.
5. **Farming and Village Life** (Simulation) — plant/water/harvest, animals,
   tractor driving, delivery missions, expand your farm.

Character controls: WASD move, mouse-drag camera, Shift run, Space jump,
E interact, touch joystick + buttons. Driving: WASD/arrows, Space handbrake,
C camera, R reset, P photo.

### Google 3D Tiles / Cesium / OpenStreetMap (future, optional)
Real Google Photorealistic 3D Tiles would require the site owner's own
Google Maps Platform API key (restricted key, secure config — never hardcode
a key in this repo) plus a coverage check for each city, via CesiumJS.
No key is available and no paid APIs are used, so nothing is faked: the
procedural worlds above are fully playable without any key. The car game has
a marked `loadCesiumMode()` placeholder ready for that future integration.
OpenStreetMap data is an optional future investigation only; the games do
not depend on tile servers or keys.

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
Filters by players / category / mode (local, single, vs AI) / difficulty / duration.

## Expansion (2026-12-23): LOCAL MULTIPLAYER – PLAY TOGETHER
39 new games, all labelled **LOCAL 2 PLAYER – ONE KEYBOARD** where applicable:
- **2P Racing (7):** Split Screen Racing, Mini Car Championship (3 tracks),
  Formula Battle, Motorcycle Duel, Traffic Challenge, Drift Battle, Crazy Kart.
- **2P Fighting (7 new + Shadow Fighter):** Street Battle, Martial Arts Duel,
  Robot Arena, Boxing Championship, Sword Duel, Stickman Battle, Elemental Fighters.
  Health/meter, block/dodge, specials, best-of-3, vs AI or 2P.
- **Card Battles (4):** Monster, Elemental, Fantasy Hero, Magic Spell — deck
  archetypes, HP, energy, abilities/combos, strategic AI, 2P hotseat (hidden hands).
- **Board Games (10 new + Chess):** Checkers, Reversi, Connect Four, Tic-Tac-Toe,
  Ludo (simplified, stated in-game), Snakes & Ladders, Gomoku, Dots & Boxes,
  Mancala, Nine Men's Morris. Minimax/heuristic AI, undo in single mode.
- **Strategy (4 new + Tower Guardian):** Kingdom Conquest, City Builder,
  Naval Warfare, Turn-Based War.
- **Casual 2P Sports (7):** Air Hockey, Table Tennis, Basketball Shootout,
  Penalty Shootout, Sumo Duel, Reaction Battle, Tug of War.

**Controls (same PC):** Player 1 WASD + F/G/R · Player 2 Arrow keys +
Numpad 1/2/3, with `,` `.` `/` always working as P2 actions for laptops without a
numpad. Both players can hold keys simultaneously. Controls are shown before
starting and can be **remapped** on each 2-player game page (click a key button,
press a new key; saved in localStorage). Keyboard 2P games are desktop-first;
single-player modes include touch controls where practical.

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
- `games/<id>.js` — one self-contained file per original game, loaded only when opened.
- Shared engines register several catalogue variants via the entry's `src` field:
  `race2p.js` (7 racing), `fight2p.js` (7 fighting), `cards.js` (4),
  `board.js` (10), `strategy2.js` (4), `casual2p.js` (7). Each variant has its
  own track/characters/deck/rules/stats — no placeholder cards.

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
**Working now: local multiplayer** — 42 games support two players on the same
device: shared-keyboard realtime games (racing, fighting, casual sports) and
hotseat turn-based games (cards, board, strategy) with hidden-hand/board
pass-device screens where needed.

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

## Testing report — expansion (2026-12-23)
- `node --check`: all platform + game/engine files pass.
- Catalogue: 59 unique entries; every entry's game file exists and registers
  `GL_GAMES[id]` (script-verified, 0 missing).
- Engines: board logic 71 tests (minimax, flips, captures, mills, AI-vs-AI
  termination), card logic (energy, synergy, taunt/shield, AI lethal),
  strategy/casual 25 assertions, race/fight logic + AI completes every race
  variant and fight matches resolve; DOM-stub smoke tests mount/pause/restart/
  cleanup every new game in single + 2P, incl. simultaneous keys and
  Comma/Period fallback.
- HTTP serve check: index/assets/games return 200.
- Not done: real-keyboard rollover test and visual click-through in a real
  browser — some cheap keyboards drop simultaneous keys (hardware limit);
  recommended check after deploy.

## Testing report (original 15, 2026-12-23)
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
- Ludo is a simplified 2-token version (stated in-game); City Builder 2P is a
  shared-city building contest, not two separate cities.
- Chess AI is a simple depth-2 minimax (easy = depth 1 + blunders): good for casual
  play, not a strong engine.
- Trending/popular sections use editor flags + your local play counts (no server,
  so no global stats). Daily challenge rotates by date.
- Sound is simple WebAudio bleeps. Art is original canvas/CSS/emoji — no copyrighted assets.

## Mobile (Chrome / iOS)
Dedicated mobile shell: compact ☰ pause menu (sound/fullscreen/restart/exit/controls), immersive 100dvh stage with safe-area insets, multi-touch Pointer Events controls (driving: steer left, gas/brake right, small handbrake; action: virtual joystick + A/B/jump; tap games use direct taps), rotate suggestion for landscape games, control preference Auto/Touch/Keyboard, auto-pause + key release on tab switch. 3D defaults to low graphics on touch devices. Physical-device testing still recommended.
