(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  var COLORS = ['#ff5d73', '#ffb340', '#3ecf8e', '#38b6ff', '#9b7bff', '#ff7ac6', '#2dd4bf'];
  // Polyomino shapes as [row,col] cells.
  var SMALL = [[[0,0]], [[0,0],[0,1]], [[0,0],[1,0]], [[0,0],[0,1],[0,2]],
    [[0,0],[1,0],[2,0]], [[0,0],[0,1],[1,0]], [[0,0],[0,1],[1,1]],
    [[0,0],[1,0],[1,1]], [[0,1],[1,0],[1,1]]];
  var MEDIUM = [[[0,0],[0,1],[1,0],[1,1]], [[0,0],[0,1],[0,2],[0,3]],
    [[0,0],[1,0],[2,0],[3,0]], [[0,0],[0,1],[0,2],[1,1]],
    [[0,1],[1,0],[1,1],[1,2]], [[0,0],[1,0],[2,0],[2,1]],
    [[0,1],[1,1],[2,0],[2,1]], [[0,0],[0,1],[1,1],[1,2]],
    [[0,1],[0,2],[1,0],[1,1]], [[0,0],[0,1],[0,2],[1,0]],
    [[0,0],[0,1],[0,2],[1,2]]];
  var LARGE = [[[0,0],[0,1],[0,2],[0,3],[0,4]], [[0,0],[1,0],[2,0],[3,0],[4,0]],
    [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]], [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]],
    [[0,0],[0,1],[0,2],[1,0],[2,0]], [[0,0],[0,1],[0,2],[1,2],[2,2]],
    [[0,0],[1,0],[2,0],[2,1],[2,2]], [[0,2],[1,2],[2,0],[2,1],[2,2]],
    [[0,0],[0,1],[0,2],[1,1],[2,1]], [[0,1],[1,0],[1,1],[1,2],[2,1]],
    [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1],[0,2],[1,2],[2,2]]];

  function normalize(shape) {
    var minR = 99, minC = 99;
    shape.forEach(function (p) { minR = Math.min(minR, p[0]); minC = Math.min(minC, p[1]); });
    return shape.map(function (p) { return [p[0] - minR, p[1] - minC]; });
  }
  function rotated(shape) { return normalize(shape.map(function (p) { return [p[1], -p[0]]; })); }
  function dims(shape) {
    var h = 0, w = 0;
    shape.forEach(function (p) { h = Math.max(h, p[0] + 1); w = Math.max(w, p[1] + 1); });
    return { h: h, w: w };
  }

  window.GL_GAMES['block'] = function (el, api) {
    var diff = api.difficulty || 'normal';
    var pool = diff === 'easy' ? SMALL.concat(MEDIUM.slice(0, 4))
      : diff === 'hard' ? MEDIUM.concat(LARGE) : SMALL.slice(3).concat(MEDIUM);
    var board, tray, selected, score, lines, hover, paused, over, destroyed;

    el.innerHTML =
      '<style>' +
      '.gl-block{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.gl-block .bd{display:grid;grid-template-columns:repeat(8,1fr);gap:3px;width:min(92vw,470px);aspect-ratio:1;margin:0 auto;background:#141a33;padding:8px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.35)}' +
      '.gl-block .cell{border:0;border-radius:7px;background:#232b4d;cursor:pointer;padding:0;transition:transform .08s,background .08s}' +
      '.gl-block .cell.filled{box-shadow:inset 0 -4px 0 rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.35)}' +
      '.gl-block .cell.ok{outline:3px solid #fff;outline-offset:-3px;filter:brightness(1.35)}' +
      '.gl-block .cell.bad{outline:3px solid #ff4757;outline-offset:-3px;opacity:.55}' +
      '.gl-block .tray{display:flex;gap:12px;justify-content:center;align-items:stretch;margin:14px auto 4px;flex-wrap:wrap}' +
      '.gl-block .piece{background:#1a2142;border:3px solid transparent;border-radius:14px;padding:10px;cursor:pointer;min-width:86px;min-height:86px;display:flex;align-items:center;justify-content:center}' +
      '.gl-block .piece.sel{border-color:#ffd166;transform:translateY(-3px)}' +
      '.gl-block .piece.used{opacity:.18;pointer-events:none}' +
      '.gl-block .mini{display:grid;gap:2px}.gl-block .mc{width:17px;height:17px;border-radius:4px}' +
      '.gl-block .mc.on{box-shadow:inset 0 -3px 0 rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.35)}' +
      '.gl-block .btn{background:#ffd166;color:#231a00;border:0;border-radius:999px;padding:9px 18px;font-weight:700;cursor:pointer;font-size:15px}' +
      '.gl-block .hint{opacity:.85;font-size:14px;margin:8px 4px 2px}' +
      '</style>' +
      '<div class="gl-block"><div class="bd" role="grid" aria-label="Block puzzle board"></div>' +
      '<div class="tray"></div>' +
      '<button class="btn" type="button">⟳ Rotate piece (R)</button>' +
      '<p class="hint">Pick a piece, then tap the board cell for its top-left corner. Fill a full row or column to clear it!</p></div>';

    var boardEl = el.querySelector('.bd'), trayEl = el.querySelector('.tray');
    var cellEls = [];
    for (var i = 0; i < 64; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.dataset.i = i;
      b.setAttribute('aria-label', 'cell ' + (Math.floor(i / 8) + 1) + ',' + (i % 8 + 1));
      boardEl.appendChild(b); cellEls.push(b);
    }

    function randPiece() {
      var shape = pool[Math.floor(api.rand(0, pool.length)) % pool.length].map(function (p) { return p.slice(); });
      var turns = Math.floor(api.rand(0, 4));
      for (var t = 0; t < turns; t++) shape = rotated(shape);
      return { shape: shape, color: COLORS[Math.floor(api.rand(0, COLORS.length)) % COLORS.length], used: false };
    }
    function fitsAt(shape, r, c) {
      return shape.every(function (p) {
        var rr = r + p[0], cc = c + p[1];
        return rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && !board[rr][cc];
      });
    }
    function fitsAnywhere(shape) {
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) if (fitsAt(shape, r, c)) return true;
      return false;
    }
    function anyPoolFits() {
      return pool.some(function (s) {
        var sh = s;
        for (var t = 0; t < 4; t++) { if (fitsAnywhere(sh)) return true; sh = rotated(sh); }
        return false;
      });
    }
    function newTray() {
      for (var attempt = 0; attempt < 25; attempt++) {
        tray = [randPiece(), randPiece(), randPiece()];
        if (tray.some(function (p) { return fitsAnywhere(p.shape); })) break;
      }
      selected = 0;
      while (selected < 3 && tray[selected].used) selected++;
    }
    function info() {
      api.setInfo('Lines cleared: ' + lines + ' · Pieces left: ' +
        tray.filter(function (p) { return !p.used; }).length +
        (paused ? ' · Paused' : ''));
    }
    function render() {
      var preview = {};
      if (hover && tray[selected] && !tray[selected].used && !over) {
        var ok = fitsAt(tray[selected].shape, hover.r, hover.c);
        tray[selected].shape.forEach(function (p) {
          var rr = hover.r + p[0], cc = hover.c + p[1];
          if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) preview[rr * 8 + cc] = ok ? 'ok' : 'bad';
        });
      }
      cellEls.forEach(function (cell, idx) {
        var r = Math.floor(idx / 8), c = idx % 8, v = board[r][c];
        cell.className = 'cell' + (v ? ' filled' : '') + (preview[idx] ? ' ' + preview[idx] : '');
        cell.style.background = v || '#232b4d';
      });
      trayEl.innerHTML = '';
      tray.forEach(function (piece, idx) {
        var d = dims(piece.shape), btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'piece' + (idx === selected ? ' sel' : '') + (piece.used ? ' used' : '');
        btn.setAttribute('aria-label', 'piece ' + (idx + 1));
        var mini = document.createElement('span');
        mini.className = 'mini';
        mini.style.gridTemplateColumns = 'repeat(' + d.w + ',17px)';
        var set = {};
        piece.shape.forEach(function (p) { set[p[0] * 10 + p[1]] = true; });
        for (var r = 0; r < d.h; r++) for (var c = 0; c < d.w; c++) {
          var m = document.createElement('span');
          m.className = 'mc' + (set[r * 10 + c] ? ' on' : '');
          if (set[r * 10 + c]) m.style.background = piece.color;
          mini.appendChild(m);
        }
        btn.appendChild(mini);
        btn.addEventListener('click', function () {
          if (paused || over) return;
          selected = idx; api.beep(520, 0.05); render();
        });
        trayEl.appendChild(btn);
      });
      info();
    }
    function checkEnd() {
      var remaining = tray.filter(function (p) { return !p.used; });
      if (!remaining.length) {
        if (!anyPoolFits()) return gameOver();
        newTray(); remaining = tray;
      }
      if (!remaining.some(function (p) { return fitsAnywhere(p.shape); })) gameOver();
    }
    function gameOver() {
      over = true; render();
      api.beep(180, 0.35);
      api.end(score, 'No piece fits! You cleared ' + lines + ' line' + (lines === 1 ? '' : 's') + ' for ' + score + ' points.');
    }
    function place(r, c) {
      if (paused || over || destroyed) return;
      var piece = tray[selected];
      if (!piece || piece.used) return;
      if (!fitsAt(piece.shape, r, c)) { api.beep(150, 0.12); return; }
      piece.shape.forEach(function (p) { board[r + p[0]][c + p[1]] = piece.color; });
      piece.used = true;
      score += piece.shape.length;
      api.beep(440, 0.07);
      var fullRows = [], fullCols = [], i, j;
      for (i = 0; i < 8; i++) {
        if (board[i].every(Boolean)) fullRows.push(i);
        var colFull = true;
        for (j = 0; j < 8; j++) if (!board[j][i]) colFull = false;
        if (colFull) fullCols.push(i);
      }
      var cleared = fullRows.length + fullCols.length;
      if (cleared) {
        fullRows.forEach(function (rr) { for (var cc = 0; cc < 8; cc++) board[rr][cc] = null; });
        fullCols.forEach(function (cc) { for (var rr = 0; rr < 8; rr++) board[rr][cc] = null; });
        lines += cleared;
        score += cleared * 80 + (cleared > 1 ? (cleared - 1) * 120 : 0);
        api.beep(880, 0.16);
        setTimeout(function () { if (!destroyed) api.beep(1174, 0.14); }, 90);
      }
      api.setScore(score);
      var next = tray.findIndex(function (p) { return !p.used; });
      if (next >= 0) selected = next;
      hover = null;
      render();
      checkEnd();
      if (!over) render();
    }
    function rotateSelected() {
      if (paused || over) return;
      var piece = tray[selected];
      if (!piece || piece.used) return;
      piece.shape = rotated(piece.shape);
      api.beep(660, 0.05); render();
    }
    function onCellClick(e) {
      var idx = +e.currentTarget.dataset.i;
      place(Math.floor(idx / 8), idx % 8);
    }
    function onCellHover(e) {
      var idx = +e.currentTarget.dataset.i;
      hover = { r: Math.floor(idx / 8), c: idx % 8 }; render();
    }
    function onLeave() { hover = null; render(); }
    function onKey(e) {
      if (e.key === 'r' || e.key === 'R') rotateSelected();
      if (e.key >= '1' && e.key <= '3') {
        var idx = +e.key - 1;
        if (tray[idx] && !tray[idx].used) { selected = idx; render(); }
      }
    }
    cellEls.forEach(function (cell) {
      cell.addEventListener('click', onCellClick);
      cell.addEventListener('pointerenter', onCellHover);
    });
    boardEl.addEventListener('pointerleave', onLeave);
    el.querySelector('.btn').addEventListener('click', rotateSelected);
    document.addEventListener('keydown', onKey);

    function reset() {
      board = Array.from({ length: 8 }, function () { return Array(8).fill(null); });
      score = 0; lines = 0; hover = null; paused = false; over = false;
      newTray(); api.setScore(0); render();
    }
    destroyed = false;
    if (api.onPause) api.onPause(function () { paused = true; info(); });
    if (api.onResume) api.onResume(function () { paused = false; info(); });
    if (api.onRestart) api.onRestart(reset);
    reset();

    return function cleanup() {
      destroyed = true;
      document.removeEventListener('keydown', onKey);
      boardEl.removeEventListener('pointerleave', onLeave);
      cellEls.forEach(function (cell) {
        cell.removeEventListener('click', onCellClick);
        cell.removeEventListener('pointerenter', onCellHover);
      });
      el.innerHTML = '';
    };
  };
})();
