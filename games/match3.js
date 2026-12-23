(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  var GEMS = [
    { s: '●', c: '#ff5d73' }, { s: '▲', c: '#ffb340' }, { s: '■', c: '#3ecf8e' },
    { s: '◆', c: '#38b6ff' }, { s: '★', c: '#c792ff' }, { s: '♥', c: '#ff7ac6' }
  ];
  var N = 8;

  window.GL_GAMES['match3'] = function (el, api) {
    var diff = api.difficulty || 'normal';
    var types = diff === 'easy' ? 5 : 6;
    var startMoves = diff === 'easy' ? 32 : diff === 'hard' ? 20 : 26;
    var target = diff === 'easy' ? 1400 : diff === 'hard' ? 3400 : 2300;
    var board, score, moves, selected, cursor, busy, paused, over, destroyed, timers = [], gen = 0;

    el.innerHTML =
      '<style>' +
      '.gl-m3{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.gl-m3 .bd{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;width:min(94vw,500px);aspect-ratio:1;margin:0 auto;background:#171233;padding:9px;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);touch-action:none}' +
      '.gl-m3 .gem{border:0;border-radius:24%;background:#26205c;cursor:pointer;padding:0;font-size:clamp(20px,6vw,34px);line-height:1;display:flex;align-items:center;justify-content:center;transition:transform .15s,opacity .15s,box-shadow .15s;text-shadow:0 2px 0 rgba(0,0,0,.35)}' +
      '.gl-m3 .gem:hover{transform:scale(1.07)}' +
      '.gl-m3 .gem.sel{box-shadow:0 0 0 3px #fff,0 0 18px #ffd166;transform:scale(1.13)}' +
      '.gl-m3 .gem.cur{box-shadow:inset 0 0 0 3px rgba(255,255,255,.75)}' +
      '.gl-m3 .gem.pop{transform:scale(1.45) rotate(18deg);opacity:0}' +
      '.gl-m3 .gem.hint{animation:glm3pulse .55s ease-in-out 3}' +
      '@keyframes glm3pulse{50%{transform:scale(1.22);box-shadow:0 0 0 3px #ffd166}}' +
      '.gl-m3 .bar{width:min(94vw,500px);height:14px;background:#26205c;border-radius:99px;margin:12px auto 4px;overflow:hidden}' +
      '.gl-m3 .fill{height:100%;background:linear-gradient(90deg,#3ecf8e,#ffd166);border-radius:99px;transition:width .3s}' +
      '.gl-m3 .hint{opacity:.85;font-size:14px;margin:7px 4px}.gl-m3 .btn{background:#ffd166;color:#231a00;border:0;border-radius:999px;padding:8px 16px;font-weight:700;cursor:pointer}' +
      '</style>' +
      '<div class="gl-m3"><div class="bd" role="grid" aria-label="Match 3 board"></div>' +
      '<div class="bar"><div class="fill"></div></div>' +
      '<button class="btn" type="button">💡 Hint</button>' +
      '<p class="hint">Tap a gem, then a neighbour — or swipe. Match 3+ to score. Reach the target before moves run out!</p></div>';

    var boardEl = el.querySelector('.bd'), fillEl = el.querySelector('.fill');
    var cellEls = [];
    for (var i = 0; i < N * N; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'gem'; b.dataset.i = i;
      boardEl.appendChild(b); cellEls.push(b);
    }
    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function wait(ms) {
      return new Promise(function (resolve) {
        var step = function () {
          if (destroyed) return resolve();
          if (paused) return later(step, 120);
          later(resolve, ms);
        };
        step();
      });
    }
    function rndType() { return Math.floor(api.rand(0, types)) % types; }
    function idx(r, c) { return r * N + c; }
    function findMatches(bd) {
      var hit = {}, r, c, run, v;
      for (r = 0; r < N; r++) {
        run = 1;
        for (c = 1; c <= N; c++) {
          if (c < N && bd[idx(r, c)] === bd[idx(r, c - 1)] && bd[idx(r, c)] >= 0) run++;
          else { if (run >= 3) for (v = 1; v <= run; v++) hit[idx(r, c - v)] = true; run = 1; }
        }
      }
      for (c = 0; c < N; c++) {
        run = 1;
        for (r = 1; r <= N; r++) {
          if (r < N && bd[idx(r, c)] === bd[idx(r - 1, c)] && bd[idx(r, c)] >= 0) run++;
          else { if (run >= 3) for (v = 1; v <= run; v++) hit[idx(r - v, c)] = true; run = 1; }
        }
      }
      return Object.keys(hit).map(Number);
    }
    function possibleMove(bd) {
      var dirs = [[0, 1], [1, 0]];
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        for (var d = 0; d < 2; d++) {
          var r2 = r + dirs[d][0], c2 = c + dirs[d][1];
          if (r2 >= N || c2 >= N) continue;
          var copy = bd.slice(), a = idx(r, c), bb = idx(r2, c2), tmp = copy[a];
          copy[a] = copy[bb]; copy[bb] = tmp;
          if (findMatches(copy).length) return [a, bb];
        }
      }
      return null;
    }
    function freshBoard() {
      var bd;
      do {
        bd = new Array(N * N);
        for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
          var t;
          do { t = rndType(); } while (
            (c >= 2 && bd[idx(r, c - 1)] === t && bd[idx(r, c - 2)] === t) ||
            (r >= 2 && bd[idx(r - 1, c)] === t && bd[idx(r - 2, c)] === t));
          bd[idx(r, c)] = t;
        }
      } while (!possibleMove(bd));
      return bd;
    }
    function info(extra) {
      api.setInfo('Moves: ' + moves + ' · Target: ' + target +
        (extra ? ' · ' + extra : '') + (paused ? ' · Paused' : ''));
      fillEl.style.width = Math.min(100, score / target * 100) + '%';
    }
    function render(popSet) {
      cellEls.forEach(function (cell, i) {
        var v = board[i];
        cell.textContent = v >= 0 ? GEMS[v].s : '';
        cell.style.color = v >= 0 ? GEMS[v].c : 'transparent';
        cell.className = 'gem' + (i === selected ? ' sel' : '') +
          (i === cursor ? ' cur' : '') + (popSet && popSet[i] ? ' pop' : '');
      });
      info();
    }
    function swapCells(a, b) { var t = board[a]; board[a] = board[b]; board[b] = t; }
    function adjacent(a, b) {
      var ar = Math.floor(a / N), ac = a % N, br = Math.floor(b / N), bc = b % N;
      return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
    }
    function collapse() {
      for (var c = 0; c < N; c++) {
        var write = N - 1;
        for (var r = N - 1; r >= 0; r--) {
          if (board[idx(r, c)] >= 0) {
            board[idx(write, c)] = board[idx(r, c)];
            if (write !== r) board[idx(r, c)] = -1;
            write--;
          }
        }
        for (; write >= 0; write--) board[idx(write, c)] = rndType();
      }
    }
    function finish(win, msg) {
      if (over) return;
      over = true;
      api.beep(win ? 1046 : 196, 0.35);
      if (win) later(function () { api.beep(1318, 0.3); }, 160);
      render();
      api.end(score, msg);
    }
    function afterTurn() {
      if (score >= target) {
        var bonus = moves * 25;
        score += bonus; api.setScore(score);
        return finish(true, 'Target smashed! +' + bonus + ' bonus for ' + moves + ' spare moves. Final score ' + score + '.');
      }
      if (moves <= 0) return finish(false, 'Out of moves at ' + score + ' / ' + target + '. So close — try again!');
      if (!possibleMove(board)) {
        board = freshBoard();
        api.beep(740, 0.15);
        render(); info('No moves left — board shuffled!');
      }
    }
    async function trySwap(a, b) {
      if (busy || paused || over || destroyed || !adjacent(a, b)) return;
      busy = true; selected = -1; cursor = b;
      var myGen = gen;
      swapCells(a, b); render(); api.beep(500, 0.05);
      await wait(170);
      if (destroyed || myGen !== gen) return;
      if (!findMatches(board).length) {
        swapCells(a, b); render(); api.beep(160, 0.12);
        busy = false; return;
      }
      moves--;
      var cascade = 0;
      while (true) {
        var hits = findMatches(board);
        if (!hits.length) break;
        cascade++;
        var gained = hits.length * 20 * cascade + (hits.length > 3 ? (hits.length - 3) * 40 : 0);
        score += gained; api.setScore(score);
        api.beep(620 + cascade * 140, 0.12);
        var popSet = {};
        hits.forEach(function (i) { popSet[i] = true; });
        render(popSet);
        if (cascade > 1) info('Cascade x' + cascade + '! +' + gained);
        await wait(260);
        if (destroyed || myGen !== gen) return;
        hits.forEach(function (i) { board[i] = -1; });
        collapse(); render();
        await wait(200);
        if (destroyed || myGen !== gen) return;
      }
      busy = false;
      render();
      afterTurn();
    }
    function pick(i) {
      if (busy || paused || over) return;
      cursor = i;
      if (selected < 0) { selected = i; api.beep(560, 0.04); render(); }
      else if (selected === i) { selected = -1; render(); }
      else if (adjacent(selected, i)) trySwap(selected, i);
      else { selected = i; render(); }
    }
    var downAt = null;
    function onDown(e) {
      var i = +e.currentTarget.dataset.i;
      downAt = { i: i, x: e.clientX, y: e.clientY };
    }
    function onUp(e) {
      if (!downAt) return;
      var dx = e.clientX - downAt.x, dy = e.clientY - downAt.y, i = downAt.i;
      downAt = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
        var r = Math.floor(i / N), c = i % N;
        if (Math.abs(dx) > Math.abs(dy)) c += dx > 0 ? 1 : -1; else r += dy > 0 ? 1 : -1;
        if (r >= 0 && r < N && c >= 0 && c < N) { selected = -1; trySwap(i, idx(r, c)); }
      } else pick(i);
    }
    function onKey(e) {
      if (busy || paused || over) return;
      var r = Math.floor(cursor / N), c = cursor % N, k = e.key;
      var dr = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      var dc = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
      if (dr || dc) {
        e.preventDefault();
        var r2 = Math.min(N - 1, Math.max(0, r + dr)), c2 = Math.min(N - 1, Math.max(0, c + dc));
        if (selected >= 0 && selected === cursor && (r2 !== r || c2 !== c)) trySwap(cursor, idx(r2, c2));
        else { cursor = idx(r2, c2); render(); }
      } else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(cursor); }
    }
    function onHint() {
      if (busy || paused || over) return;
      var mv = possibleMove(board);
      if (!mv) return;
      score = Math.max(0, score - 30); api.setScore(score);
      api.beep(980, 0.1);
      mv.forEach(function (i) { cellEls[i].classList.add('hint'); });
      info('Hint used (-30)');
      later(function () { if (!destroyed) render(); }, 1700);
    }
    cellEls.forEach(function (cell) {
      cell.addEventListener('pointerdown', onDown);
      cell.addEventListener('pointerup', onUp);
    });
    el.querySelector('.btn').addEventListener('click', onHint);
    document.addEventListener('keydown', onKey);

    function reset() {
      gen++;
      board = freshBoard(); score = 0; moves = startMoves;
      selected = -1; cursor = 0; busy = false; paused = false; over = false;
      api.setScore(0); render();
    }
    destroyed = false;
    if (api.onPause) api.onPause(function () { paused = true; info(); });
    if (api.onResume) api.onResume(function () { paused = false; info(); });
    if (api.onRestart) api.onRestart(reset);
    reset();

    return function cleanup() {
      destroyed = true;
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onKey);
      cellEls.forEach(function (cell) {
        cell.removeEventListener('pointerdown', onDown);
        cell.removeEventListener('pointerup', onUp);
      });
      el.innerHTML = '';
    };
  };
})();
