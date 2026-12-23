window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['memory'] = function (el, api) {
  'use strict';
  var diff = api.difficulty || 'normal';
  var twoP = api.mode === '2p';
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); };
  var names = [ (api.names && api.names[0]) || 'Player 1', (api.names && api.names[1]) || 'Player 2' ];
  var FACES = ['🦊','🐼','🦁','🐸','🦉','🐙','🦋','🐢','🦄','🐳','🦜','🐨','🦩','🐝','🦖','🐰','🦔','🐬'];
  // levels: pairs, seconds (single-player clock), columns
  var LEVELS = diff === 'easy' ? [{ p: 6, t: 90, c: 4 }, { p: 8, t: 110, c: 4 }, { p: 10, t: 140, c: 5 }]
             : diff === 'hard' ? [{ p: 10, t: 90, c: 5 }, { p: 12, t: 110, c: 6 }, { p: 15, t: 140, c: 6 }]
             :                   [{ p: 8, t: 90, c: 4 }, { p: 10, t: 110, c: 5 }, { p: 12, t: 130, c: 6 }];
  el.innerHTML =
    '<div style="font-family:system-ui,sans-serif;color:#f3e5f5;max-width:720px;margin:0 auto">' +
    '<div id="mm-hud" style="font-weight:800;font-size:16px;margin-bottom:6px;text-align:center;line-height:1.5"></div>' +
    '<div style="height:10px;background:rgba(255,255,255,.18);border-radius:6px;overflow:hidden;margin-bottom:12px">' +
    '<div id="mm-bar" style="height:100%;width:100%;background:linear-gradient(90deg,#ab47bc,#ec407a);transition:width .3s linear"></div></div>' +
    '<div id="mm-grid" style="display:grid;gap:10px;justify-content:center"></div>' +
    '<div id="mm-msg" style="text-align:center;min-height:24px;margin-top:12px;font-size:15px"></div></div>' +
    '<style>.mm-card{aspect-ratio:3/4;border:0;border-radius:14px;cursor:pointer;font-size:clamp(28px,7vw,46px);' +
    'display:flex;align-items:center;justify-content:center;transition:transform .25s,background .25s;padding:0;' +
    'background:linear-gradient(145deg,#6a1b9a,#8e24aa);color:#fff;box-shadow:0 4px 10px rgba(0,0,0,.35)}' +
    '.mm-card:active{transform:scale(.94)}.mm-card.up{background:#fff;transform:rotateY(180deg)}' +
    '.mm-card.done{background:#c8e6c9;opacity:.75;cursor:default;transform:none}' +
    '.mm-card.miss{background:#ffcdd2}</style>';
  var hud = el.querySelector('#mm-hud'), bar = el.querySelector('#mm-bar');
  var grid = el.querySelector('#mm-grid'), msg = el.querySelector('#mm-msg');
  var level, cards, open, lock, matched, moves, score, timeLeft, turn, pairsWon, paused, over, timer, flipTimer;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function reset() {
    level = 0; score = 0; turn = 0; pairsWon = [0, 0]; paused = false; over = false;
    api.setScore(0); startLevel();
  }
  function startLevel() {
    var L = LEVELS[level];
    var faces = shuffle(FACES.slice()).slice(0, L.p);
    var deck = shuffle(faces.concat(faces).map(function (f, i) { return { face: f, id: i, up: false, done: false }; }));
    cards = deck; open = []; lock = false; matched = 0; moves = 0;
    timeLeft = L.t;
    grid.style.gridTemplateColumns = 'repeat(' + L.c + ', minmax(52px, 92px))';
    grid.innerHTML = '';
    cards.forEach(function (card, idx) {
      var b = document.createElement('button');
      b.className = 'mm-card'; b.textContent = '✦'; b.setAttribute('aria-label', 'Hidden card');
      b.addEventListener('click', function () { flip(idx, b); });
      card.btn = b; grid.appendChild(b);
    });
    msg.textContent = twoP ? '🎴 ' + names[turn] + ' starts — find a pair to keep your turn!'
                           : '🎴 Level ' + (level + 1) + ' — find all ' + L.p + ' pairs before time runs out!';
    updateHud();
  }
  function updateHud() {
    var L = LEVELS[level];
    if (twoP) {
      hud.innerHTML = '🎴 Level ' + (level + 1) + '/' + LEVELS.length + ' · Pairs ' + matched + '/' + L.p + '<br>' +
        '<span style="' + (turn === 0 ? 'color:#ffd54f' : 'opacity:.7') + '">🔵 ' + esc(names[0]) + ': ' + pairsWon[0] + '</span> &nbsp;·&nbsp; ' +
        '<span style="' + (turn === 1 ? 'color:#ffd54f' : 'opacity:.7') + '">🔴 ' + esc(names[1]) + ': ' + pairsWon[1] + '</span>';
      api.setInfo('Memory Match 2P · ' + names[0] + ' ' + pairsWon[0] + ' — ' + pairsWon[1] + ' ' + names[1]);
      bar.style.width = (matched / L.p * 100) + '%';
    } else {
      var m = Math.floor(timeLeft / 60), s = Math.ceil(timeLeft % 60);
      hud.textContent = '🎴 Level ' + (level + 1) + '/' + LEVELS.length + ' · Pairs ' + matched + '/' + L.p +
        ' · Moves ' + moves + ' · ⏱️ ' + m + ':' + (s < 10 ? '0' : '') + s + ' · ⭐ ' + score;
      api.setInfo('Memory Match · Level ' + (level + 1) + ' · Pairs ' + matched + '/' + L.p);
      bar.style.width = Math.max(0, timeLeft / L.t * 100) + '%';
      bar.style.background = timeLeft < 15 ? '#ef5350' : 'linear-gradient(90deg,#ab47bc,#ec407a)';
    }
  }
  function flip(idx, btn) {
    if (paused || over || lock) return;
    var card = cards[idx];
    if (card.up || card.done) return;
    card.up = true; btn.classList.add('up'); btn.textContent = card.face;
    btn.setAttribute('aria-label', card.face);
    api.beep(700, 0.05);
    open.push(card);
    if (open.length < 2) return;
    moves++; lock = true;
    var a = open[0], b = open[1];
    if (a.face === b.face) {
      flipTimer = setTimeout(function () {
        a.done = b.done = true;
        a.btn.classList.add('done'); b.btn.classList.add('done');
        matched++; open = []; lock = false;
        if (twoP) {
          pairsWon[turn]++; score = Math.max(pairsWon[0], pairsWon[1]) * 100;
          msg.textContent = '🎉 Pair for ' + names[turn] + '! Go again.';
        } else {
          score += 100; msg.textContent = '🎉 Match! ' + matched + '/' + LEVELS[level].p + ' pairs.';
        }
        api.setScore(score); api.beep(1046, 0.12); updateHud();
        if (matched >= LEVELS[level].p) levelDone();
      }, 420);
    } else {
      a.btn.classList.add('miss'); b.btn.classList.add('miss');
      api.beep(240, 0.1);
      flipTimer = setTimeout(function () {
        [a, b].forEach(function (c) {
          c.up = false; c.btn.classList.remove('up', 'miss'); c.btn.textContent = '✦';
          c.btn.setAttribute('aria-label', 'Hidden card');
        });
        open = []; lock = false;
        if (twoP) { turn = 1 - turn; msg.textContent = '🙈 No match — ' + names[turn] + '’s turn!'; }
        else msg.textContent = '🙈 Not a pair — remember those spots!';
        updateHud();
      }, 780);
    }
    updateHud();
  }
  function levelDone() {
    if (!twoP) {
      var bonus = Math.round(timeLeft) * 5 + Math.max(0, (LEVELS[level].p * 2 - moves) * 15);
      score += bonus; api.setScore(score);
      msg.textContent = '🏅 Level ' + (level + 1) + ' cleared! Time/move bonus +' + bonus + '.';
    }
    api.beep(880, 0.15);
    if (level >= LEVELS.length - 1) { finish(); return; }
    lock = true;
    flipTimer = setTimeout(function () { level++; lock = false; startLevel(); }, 1600);
  }
  function finish() {
    over = true;
    if (twoP) {
      var winner = pairsWon[0] === pairsWon[1] ? null : (pairsWon[0] > pairsWon[1] ? 0 : 1);
      score = Math.max(pairsWon[0], pairsWon[1]) * 100; api.setScore(score);
      api.end(score, winner === null
        ? '🤝 It’s a draw! ' + names[0] + ' ' + pairsWon[0] + ' — ' + pairsWon[1] + ' ' + names[1] + '. Rematch?'
        : '🏆 ' + names[winner] + ' wins ' + pairsWon[winner] + ' pairs to ' + pairsWon[1 - winner] + '! Great memory!');
    } else {
      api.end(score, '🧠 Memory master! All ' + LEVELS.length + ' levels cleared. Final score ' + score + '.');
    }
  }
  function tick() {
    if (paused || over || twoP) return;
    timeLeft -= 0.25;
    if (timeLeft <= 10 && timeLeft > 0 && Math.abs(timeLeft % 1) < 0.25) api.beep(990, 0.05);
    if (timeLeft <= 0) {
      timeLeft = 0; over = true; updateHud();
      api.beep(160, 0.35);
      api.end(score, '⏰ Time’s up on level ' + (level + 1) + '! You found ' + matched + '/' + LEVELS[level].p + ' pairs. Score ' + score + '.');
      return;
    }
    updateHud();
  }
  reset();
  timer = setInterval(tick, 250);
  if (api.onPause) api.onPause(function () { paused = true; });
  if (api.onResume) api.onResume(function () { paused = false; });
  if (api.onRestart) api.onRestart(function () { clearTimeout(flipTimer); reset(); });
  return function cleanup() {
    clearInterval(timer); clearTimeout(flipTimer);
    el.innerHTML = '';
  };
};
