/* Gaming Land — strategy pack: kingdom-conquest, city-builder, naval-warfare, turn-war.
   Interface: window.GL_GAMES[id] = function(el, api) -> cleanup.
   Pure logic is exposed on window.GL_LOGIC.strategy (loadable in Node with a window stub). */
(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  window.GL_LOGIC = window.GL_LOGIC || {};

  /* ---------------- pure logic ---------------- */
  function territoryIncome(cells, owner) {
    var sum = 0;
    for (var i = 0; i < cells.length; i++) if (cells[i].owner === owner) sum += (cells[i].income || 1) + (cells[i].capital ? 4 : 0);
    return sum;
  }
  function countTerritory(cells, owner) { return cells.filter(function (c) { return c.owner === owner; }).length; }
  /* Battle: sent attackers vs defenders. rnd() in [0,1). Returns outcome, does not mutate. */
  function resolveBattle(sent, defenders, isCapital, rnd) {
    rnd = rnd || Math.random;
    var atk = sent * (0.8 + rnd() * 0.45);
    var def = defenders * (isCapital ? 1.5 : 1) * (0.85 + rnd() * 0.3);
    if (atk > def) return { win: true, survivors: Math.max(1, Math.round(sent - def * 0.7)), defendersLeft: 0 };
    return { win: false, survivors: 0, defendersLeft: Math.max(1, Math.round(defenders - atk * 0.6)) };
  }
  var BUILDINGS = {
    house:   { name: 'House',   icon: '🏠', cost: 20, pop: 12, food: 0,  jobs: 0,  happy: 0,  upkeep: 1, points: 10 },
    farm:    { name: 'Farm',    icon: '🌾', cost: 15, pop: 0,  food: 18, jobs: 4,  happy: 0,  upkeep: 1, points: 8 },
    factory: { name: 'Factory', icon: '🏭', cost: 40, pop: 0,  food: 0,  jobs: 16, happy: -5, upkeep: 3, points: 14 },
    park:    { name: 'Park',    icon: '🌳', cost: 15, pop: 0,  food: 0,  jobs: 1,  happy: 9,  upkeep: 1, points: 8 }
  };
  function cityStats(grid) {
    var s = { houses: 0, farms: 0, factories: 0, parks: 0, capacity: 0, food: 0, jobs: 0, upkeep: 0, happiness: 55, population: 0, income: 0 };
    grid.forEach(function (b) {
      if (!b || !BUILDINGS[b]) return;
      var d = BUILDINGS[b];
      s.capacity += d.pop; s.food += d.food; s.jobs += d.jobs; s.upkeep += d.upkeep; s.happiness += d.happy;
      if (b === 'house') s.houses++; else if (b === 'farm') s.farms++;
      else if (b === 'factory') s.factories++; else if (b === 'park') s.parks++;
    });
    // People only stay if fed; jobs and parks pull them in.
    s.population = Math.min(s.capacity, s.food);
    if (s.jobs < s.population * 0.4) s.happiness -= 12;
    if (s.food < s.capacity) s.happiness -= 10;
    if (s.parks === 0 && s.population > 30) s.happiness -= 8;
    s.happiness = Math.max(0, Math.min(100, s.happiness));
    if (s.happiness < 35) s.population = Math.round(s.population * 0.7);
    s.income = Math.round(s.factories * 14 + s.population * 0.6 - s.upkeep);
    return s;
  }
  function shipCells(r, c, len, horiz) {
    var out = [];
    for (var i = 0; i < len; i++) out.push([horiz ? r : r + i, horiz ? c + i : c]);
    return out;
  }
  function canPlaceShip(board, size, r, c, len, horiz) {
    return shipCells(r, c, len, horiz).every(function (p) {
      return p[0] >= 0 && p[0] < size && p[1] >= 0 && p[1] < size && board[p[0]][p[1]].ship === null;
    });
  }
  function placeShip(board, id, r, c, len, horiz) {
    shipCells(r, c, len, horiz).forEach(function (p) { board[p[0]][p[1]].ship = id; });
  }
  function emptyNavalBoard(size) {
    var b = [];
    for (var r = 0; r < size; r++) { var row = []; for (var c = 0; c < size; c++) row.push({ ship: null, shot: false }); b.push(row); }
    return b;
  }
  /* Fire at board[r][c]. Mutates only the shot flag; returns result. */
  function navalShot(board, r, c) {
    var cell = board[r] && board[r][c];
    if (!cell || cell.shot) return { ok: false, hit: false, sunk: false, allSunk: false, repeat: !!(cell && cell.shot) };
    cell.shot = true;
    if (cell.ship === null) return { ok: true, hit: false, sunk: false, allSunk: false };
    var id = cell.ship, sunk = true, allSunk = true;
    board.forEach(function (row) { row.forEach(function (x) {
      if (x.ship === id && !x.shot) sunk = false;
      if (x.ship !== null && !x.shot) allSunk = false;
    }); });
    return { ok: true, hit: true, sunk: sunk, allSunk: allSunk, ship: id };
  }
  var UNIT_TYPES = {
    infantry:  { name: 'Infantry',  icon: '🪖', hp: 10, move: 2, range: 1, dmg: 3 },
    tank:      { name: 'Tank',      icon: '🛡️', hp: 15, move: 3, range: 1, dmg: 5 },
    artillery: { name: 'Artillery', icon: '💥', hp: 8,  move: 1, range: 3, dmg: 6 },
    hq:        { name: 'HQ',        icon: '🏰', hp: 20, move: 0, range: 0, dmg: 0 }
  };
  function terrainDefence(terrain) { return terrain === 'forest' ? 2 : terrain === 'hill' ? 1 : 0; }
  function unitDamage(type, defenderTerrain, rnd) {
    rnd = rnd || Math.random;
    var base = (UNIT_TYPES[type] || {}).dmg || 0;
    return Math.max(1, Math.round(base * (0.8 + rnd() * 0.5)) - terrainDefence(defenderTerrain));
  }
  function manhattan(a, b) { return Math.abs(a.r - b.r) + Math.abs(a.c - b.c); }
  /* BFS reachable cells. cost(r,c) -> move cost or Infinity if blocked. */
  function reachable(rows, cols, start, movePts, cost) {
    var dist = {}, key = function (r, c) { return r + ',' + c; }, q = [[start.r, start.c, 0]];
    dist[key(start.r, start.c)] = 0;
    while (q.length) {
      var cur = q.shift();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var r = cur[0] + d[0], c = cur[1] + d[1];
        if (r < 0 || c < 0 || r >= rows || c >= cols) return;
        var step = cost(r, c);
        if (!isFinite(step)) return;
        var nd = cur[2] + step;
        if (nd > movePts) return;
        if (dist[key(r, c)] === undefined || nd < dist[key(r, c)]) { dist[key(r, c)] = nd; q.push([r, c, nd]); }
      });
    }
    return dist;
  }

  window.GL_LOGIC.strategy = {
    territoryIncome: territoryIncome, countTerritory: countTerritory, resolveBattle: resolveBattle,
    BUILDINGS: BUILDINGS, cityStats: cityStats,
    shipCells: shipCells, canPlaceShip: canPlaceShip, placeShip: placeShip,
    emptyNavalBoard: emptyNavalBoard, navalShot: navalShot,
    UNIT_TYPES: UNIT_TYPES, terrainDefence: terrainDefence, unitDamage: unitDamage,
    manhattan: manhattan, reachable: reachable
  };

  /* ---------------- shared DOM helpers ---------------- */
  var DEFAULT_KEYS = {
    p1: { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', a: 'KeyF', b: 'KeyG', c: 'KeyR' },
    p2: { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', a: 'Numpad1', b: 'Numpad2', c: 'Numpad3' }
  };
  var P2_FALLBACK = { a: 'Comma', b: 'Period', c: 'Slash' };
  function normApi(api) {
    api = api || {};
    var keys = { p1: {}, p2: {} };
    ['p1', 'p2'].forEach(function (p) {
      ['up', 'left', 'down', 'right', 'a', 'b', 'c'].forEach(function (k) {
        keys[p][k] = (api.keys && api.keys[p] && api.keys[p][k]) || DEFAULT_KEYS[p][k];
      });
    });
    return {
      id: api.id || '', difficulty: api.difficulty || 'normal', mode: api.mode || 'single',
      names: [(api.names && api.names[0]) || 'Player 1', (api.names && api.names[1]) || 'Player 2'],
      keys: keys,
      setScore: api.setScore || function () {}, setInfo: api.setInfo || function () {},
      beep: api.beep || function () {}, rand: api.rand || function (a, b) { return a + Math.random() * (b - a); },
      onPause: api.onPause || function () {}, onResume: api.onResume || function () {},
      onRestart: api.onRestart || function () {}, end: api.end || function () {}
    };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  var CSS = '<style>' +
    '.gls{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none;max-width:760px;margin:0 auto}' +
    '.gls .bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;margin:8px 0}' +
    '.gls .btn{background:#ffd166;color:#231a00;border:0;border-radius:999px;padding:9px 16px;font-weight:700;cursor:pointer;font-size:14px}' +
    '.gls .btn.alt{background:#2a3565;color:#eef2ff}.gls .btn.sel{outline:3px solid #fff}' +
    '.gls .btn:disabled{opacity:.4;cursor:default}' +
    '.gls .grid{display:grid;gap:3px;margin:0 auto;background:#141a33;padding:8px;border-radius:14px}' +
    '.gls .cell{border:0;border-radius:6px;cursor:pointer;padding:2px 0;font-size:15px;line-height:1.15;color:#fff;min-height:38px}' +
    '.gls .cell small{display:block;font-size:11px;font-weight:700}' +
    '.gls .cell.sel{outline:3px solid #ffd166;outline-offset:-3px}' +
    '.gls .cell.hl{outline:3px dashed #7CFC9B;outline-offset:-3px}' +
    '.gls .cell.atk{outline:3px dashed #ff5d73;outline-offset:-3px}' +
    '.gls .hint{opacity:.88;font-size:13.5px;margin:8px 4px;line-height:1.45}' +
    '.gls .big{font-size:20px;font-weight:800;margin:6px 0}' +
    '.gls .boards{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}' +
    '.gls .boards h4{margin:4px 0}' +
    '</style>';
  /* Keyboard: simultaneous key set, arrows/space prevented, full cleanup.
     handler(code, heldSet) fires on fresh keydown. Returns {held, destroy}. */
  function normCode(e) {
    if (e.code) return e.code;
    if (e.key === ' ') return 'Space';
    if (e.key === ',') return 'Comma';
    if (e.key === '.') return 'Period';
    if (e.key === '/') return 'Slash';
    if (e.key && e.key.length === 1) return 'Key' + e.key.toUpperCase();
    return e.key || '';
  }
  function keyboard(handler) {
    var held = {};
    function down(e) {
      var code = normCode(e);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(code) >= 0) e.preventDefault();
      if (e.repeat) return;
      held[code] = true;
      if (handler) handler(code, held);
    }
    function up(e) { delete held[normCode(e)]; }
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    return { held: held, destroy: function () {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
    } };
  }
  function keyName(code) {
    return String(code).replace(/^Key/, '').replace(/^Arrow/, '').replace(/^Numpad/, 'Num');
  }
  function controlsText(api) {
    var k = api.keys;
    return esc(api.names[0]) + ': ' + keyName(k.p1.up) + keyName(k.p1.left) + keyName(k.p1.down) + keyName(k.p1.right) +
      ' move cursor, ' + keyName(k.p1.a) + ' select' +
      (api.mode === '2p' ? ' · ' + esc(api.names[1]) + ': arrows move cursor, ' + keyName(k.p2.a) + '/, select' : '') +
      ' · or tap/click.';
  }
  /* Cursor movement shared by grid games. Returns true if code was a cursor key for `player`. */
  function cursorKey(api, code, player, cur, rows, cols) {
    var k = player === 2 ? api.keys.p2 : api.keys.p1;
    var moved = true;
    if (code === k.up) cur.r = Math.max(0, cur.r - 1);
    else if (code === k.down) cur.r = Math.min(rows - 1, cur.r + 1);
    else if (code === k.left) cur.c = Math.max(0, cur.c - 1);
    else if (code === k.right) cur.c = Math.min(cols - 1, cur.c + 1);
    else moved = false;
    return moved;
  }
  function isAction(api, code, player, which) {
    var k = player === 2 ? api.keys.p2 : api.keys.p1;
    if (code === k[which]) return true;
    if (player === 2 && code === P2_FALLBACK[which]) return true;
    return false;
  }
  function diffMul(api) { return api.difficulty === 'easy' ? 0.7 : api.difficulty === 'hard' ? 1.35 : 1; }

  /* ================= KINGDOM CONQUEST ================= */
  window.GL_GAMES['kingdom-conquest'] = function (el, rawApi) {
    var api = normApi(rawApi), twoP = api.mode === '2p';
    var ROWS = 6, COLS = 8, cells, gold, turn, round, selected, paused, over, destroyed = false;
    var cur = { r: 2, c: 0 };
    el.innerHTML = CSS + '<div class="gls"><div class="big status"></div><div class="grid"></div>' +
      '<div class="bar"><button class="btn recruit" type="button">⚔️ Recruit +5 (10 gold)</button>' +
      '<button class="btn alt endturn" type="button">End turn ▶</button></div>' +
      '<p class="hint"></p></div>';
    var gridEl = el.querySelector('.grid'), statusEl = el.querySelector('.status'), hintEl = el.querySelector('.hint');
    gridEl.style.gridTemplateColumns = 'repeat(' + COLS + ',1fr)';
    gridEl.style.width = 'min(94vw,560px)';
    var cellEls = [];
    for (var i = 0; i < ROWS * COLS; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.dataset.i = i;
      b.addEventListener('click', function () { clickCell(+this.dataset.i); });
      gridEl.appendChild(b); cellEls.push(b);
    }
    function idx(r, c) { return r * COLS + c; }
    function neighbours(r, c) {
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(function (d) { return [r + d[0], c + d[1]]; })
        .filter(function (p) { return p[0] >= 0 && p[0] < ROWS && p[1] >= 0 && p[1] < COLS; });
    }
    function init() {
      cells = [];
      var icons = ['🌾', '🌲', '⛰️', '🏘️'];
      for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
        var income = 1 + Math.floor(api.rand(0, 3));
        cells.push({ r: r, c: c, owner: 0, troops: 2 + Math.floor(api.rand(0, 5)), income: income,
          icon: icons[income - 1] || '🌾', capital: false, acted: false });
      }
      var cap1 = cells[idx(2, 0)], cap2 = cells[idx(3, COLS - 1)];
      cap1.owner = 1; cap1.capital = true; cap1.troops = 14; cap1.icon = '👑';
      cap2.owner = 2; cap2.capital = true; cap2.troops = Math.round(14 * diffMul(api)); cap2.icon = '👑';
      [[2, 1], [1, 0], [3, 0]].forEach(function (p) { var x = cells[idx(p[0], p[1])]; x.owner = 1; x.troops = 7; });
      [[3, COLS - 2], [2, COLS - 1], [4, COLS - 1]].forEach(function (p) {
        var x = cells[idx(p[0], p[1])]; x.owner = 2; x.troops = Math.round(7 * diffMul(api));
      });
      gold = [20, Math.round(20 * diffMul(api))];
      turn = 1; round = 1; selected = null; paused = false; over = false;
      cur = { r: 2, c: 0 };
      render();
    }
    function score() { return countTerritory(cells, 1) * 100 + gold[0] + cells.reduce(function (s, x) { return s + (x.owner === 1 ? x.troops : 0); }, 0); }
    function render(msg) {
      cells.forEach(function (cell, i) {
        var e = cellEls[i];
        e.style.background = cell.owner === 1 ? '#2563eb' : cell.owner === 2 ? '#dc2626' : '#3a4066';
        e.innerHTML = cell.icon + '<small>' + cell.troops + '⚔ · ' + cell.income + '🪙</small>';
        e.className = 'cell' + (selected === i ? ' sel' : '') +
          (cur.r === cell.r && cur.c === cell.c ? ' hl' : '');
        e.setAttribute('aria-label', 'row ' + (cell.r + 1) + ' col ' + (cell.c + 1) +
          (cell.owner ? ' player ' + cell.owner : ' neutral') + ' troops ' + cell.troops);
      });
      var name = turn === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI');
      statusEl.textContent = 'Round ' + round + ' · ' + name + "'s turn · 🪙 " + gold[turn - 1] +
        ' · Land ' + countTerritory(cells, 1) + ' vs ' + countTerritory(cells, 2);
      hintEl.textContent = (msg || 'Select your land, recruit, then click a neighbouring tile to march/attack with ¾ of its troops. Capture the enemy 👑 capital (or all land) to win. Each tile acts once per turn; income arrives at turn start.') +
        ' ' + controlsText(api);
      api.setScore(score());
      api.setInfo('Kingdom Conquest — ' + name + ' to move · Gold ' + gold[0] + ' · Land ' +
        countTerritory(cells, 1) + '/' + (ROWS * COLS) + (paused ? ' · Paused' : ''));
    }
    function checkWin() {
      var cap1 = cells.some(function (x) { return x.capital && x.owner === 1 && x.c === 0; });
      var cap2 = cells.some(function (x) { return x.capital && x.owner === 2 && x.c === COLS - 1; });
      var winner = 0;
      if (!cap2 || countTerritory(cells, 2) === 0) winner = 1;
      else if (!cap1 || countTerritory(cells, 1) === 0) winner = 2;
      if (!winner) return false;
      over = true;
      var wname = winner === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI');
      render('🏆 ' + wname + ' conquers the kingdom in round ' + round + '!');
      api.beep(winner === 1 ? 880 : 220, 0.3);
      api.end(winner === 1 ? score() : Math.round(score() / 2),
        wname + ' wins Kingdom Conquest in round ' + round + '! Land ' +
        countTerritory(cells, 1) + ' vs ' + countTerritory(cells, 2) + '.');
      return true;
    }
    function attack(fromI, toI) {
      var from = cells[fromI], to = cells[toI];
      if (from.troops < 2) { render('That tile needs at least 2 troops to march. Recruit first!'); return; }
      var sent = Math.max(1, Math.floor(from.troops * 0.75));
      from.troops -= sent; from.acted = true;
      if (to.owner === turn) { to.troops += sent; api.beep(520, 0.08); render('Troops moved.'); return; }
      var res = resolveBattle(sent, to.troops, to.capital, function () { return api.rand(0, 1); });
      if (res.win) {
        to.owner = turn; to.troops = res.survivors; to.acted = true;
        api.beep(760, 0.15);
        render('⚔️ Victory! ' + sent + ' marched, ' + res.survivors + ' hold the tile' + (to.capital ? ' — the capital falls!' : '.'));
      } else {
        to.troops = res.defendersLeft;
        api.beep(200, 0.18);
        render('🛡️ Attack repelled! Defenders left: ' + res.defendersLeft + '.');
      }
      selected = null;
      checkWin();
    }
    function clickCell(i) {
      if (paused || over || destroyed) return;
      if (!twoP && turn === 2) return;
      var cell = cells[i];
      cur = { r: cell.r, c: cell.c };
      if (selected !== null && selected !== i) {
        var s = cells[selected];
        if (Math.abs(s.r - cell.r) + Math.abs(s.c - cell.c) === 1 && !s.acted) { attack(selected, i); return; }
      }
      if (cell.owner === turn) { selected = i; api.beep(600, 0.05); render(cell.acted ? 'That tile already acted this turn.' : 'Selected — click a neighbour to march/attack, or Recruit.'); }
      else { selected = null; render('Select one of your own tiles first (' + (turn === 1 ? 'blue' : 'red') + ').'); }
    }
    function recruit(player) {
      // AI recruits on its weakest border tile / capital.
      var target = null;
      if (player === turn && selected !== null && cells[selected].owner === player) target = cells[selected];
      else {
        var mine = cells.filter(function (x) { return x.owner === player; })
          .sort(function (a, b) { return (a.troops - (a.capital ? 6 : 0)) - (b.troops - (b.capital ? 6 : 0)); });
        target = mine[0];
      }
      if (!target || gold[player - 1] < 10) return false;
      gold[player - 1] -= 10; target.troops += 5;
      return true;
    }
    function endTurn() {
      if (paused || over) return;
      turn = turn === 1 ? 2 : 1;
      if (turn === 1) round++;
      gold[turn - 1] += territoryIncome(cells, turn);
      cells.forEach(function (x) { if (x.owner === turn) x.acted = false; });
      selected = null;
      api.beep(440, 0.08);
      render();
      if (!twoP && turn === 2 && !over) setTimeout(aiTurn, 550);
    }
    function aiTurn() {
      if (destroyed || over || paused) { if (!destroyed && !over && paused) setTimeout(aiTurn, 400); return; }
      var guard = 0;
      while (gold[1] >= 10 && guard++ < 4) { if (!recruit(2)) break; }
      var threshold = api.difficulty === 'easy' ? 1.5 : api.difficulty === 'hard' ? 0.85 : 1.1;
      var actedAny = true; guard = 0;
      while (actedAny && guard++ < 30 && !over) {
        actedAny = false;
        var best = null;
        cells.forEach(function (cell) {
          if (cell.owner !== 2 || cell.acted || cell.troops < 3) return;
          neighbours(cell.r, cell.c).forEach(function (p) {
            var t = cells[idx(p[0], p[1])];
            if (t.owner === 2) return;
            var sent = Math.floor(cell.troops * 0.75);
            var odds = sent / Math.max(1, t.troops * (t.capital ? 1.5 : 1));
            if (odds >= threshold && (!best || odds > best.odds)) best = { from: idx(cell.r, cell.c), to: idx(t.r, t.c), odds: odds };
          });
        });
        if (best) { attack(best.from, best.to); actedAny = true; }
      }
      // Reinforce capital with a spare stack if idle.
      if (!over) render('Enemy has moved. Your turn — income collected!');
      if (!over) setTimeout(function retry() { if (destroyed || over || turn !== 2) return; if (paused) { setTimeout(retry, 400); return; } endTurn(); }, 500);
    }
    el.querySelector('.recruit').addEventListener('click', function () {
      if (paused || over || (!twoP && turn === 2)) return;
      if (selected === null) { render('Select one of your tiles first, then Recruit.'); return; }
      if (recruit(turn)) { api.beep(660, 0.08); render('Recruited +5 troops.'); }
      else render('Not enough gold (need 10). End the turn to collect income.');
    });
    el.querySelector('.endturn').addEventListener('click', function () {
      if (!twoP && turn === 2) return;
      endTurn();
    });
    var kb = keyboard(function (code) {
      if (paused || over) return;
      var player = twoP ? turn : 1;
      if (!twoP && turn === 2) return;
      if (cursorKey(api, code, player, cur, ROWS, COLS)) render();
      else if (isAction(api, code, player, 'a')) clickCell(idx(cur.r, cur.c));
      else if (isAction(api, code, player, 'b')) el.querySelector('.recruit').click();
      else if (isAction(api, code, player, 'c')) endTurn();
    });
    api.onPause(function () { paused = true; render(); });
    api.onResume(function () { paused = false; render(); });
    api.onRestart(function () { init(); });
    init();
    return function () { destroyed = true; kb.destroy(); };
  };

  /* ================= CITY BUILDER ================= */
  window.GL_GAMES['city-builder'] = function (el, rawApi) {
    var api = normApi(rawApi), twoP = api.mode === '2p';
    var ROWS = 6, COLS = 8, YEARS = 10;
    var grid, money, year, tool, turn, points, paused, over, destroyed = false;
    var goalPop = api.difficulty === 'easy' ? 96 : api.difficulty === 'hard' ? 168 : 132;
    var goalHappy = api.difficulty === 'hard' ? 70 : 62;
    var cur = { r: 0, c: 0 };
    var tools = ['house', 'farm', 'factory', 'park', 'bulldoze'];
    el.innerHTML = CSS + '<div class="gls"><div class="big status"></div><div class="bar tools"></div>' +
      '<div class="grid"></div><div class="bar"><button class="btn next" type="button">▶ Next year</button></div>' +
      '<p class="hint"></p></div>';
    var gridEl = el.querySelector('.grid'), statusEl = el.querySelector('.status'),
        hintEl = el.querySelector('.hint'), toolsEl = el.querySelector('.tools');
    gridEl.style.gridTemplateColumns = 'repeat(' + COLS + ',1fr)';
    gridEl.style.width = 'min(94vw,560px)';
    var cellEls = [];
    for (var i = 0; i < ROWS * COLS; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.dataset.i = i;
      b.addEventListener('click', function () { build(+this.dataset.i); });
      gridEl.appendChild(b); cellEls.push(b);
    }
    var toolBtns = {};
    tools.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn alt';
      btn.textContent = t === 'bulldoze' ? '🧨 Clear (5)' :
        BUILDINGS[t].icon + ' ' + BUILDINGS[t].name + ' (' + BUILDINGS[t].cost + ')';
      btn.addEventListener('click', function () { tool = t; api.beep(560, 0.05); render(); });
      toolsEl.appendChild(btn); toolBtns[t] = btn;
    });
    function init() {
      grid = new Array(ROWS * COLS).fill(null);
      money = api.difficulty === 'easy' ? 220 : api.difficulty === 'hard' ? 130 : 170;
      year = 1; tool = 'house'; turn = 1; points = [0, 0]; paused = false; over = false;
      cur = { r: 0, c: 0 };
      render();
    }
    function stats() { return cityStats(grid); }
    function score() { var s = stats(); return s.population * 2 + s.happiness + Math.max(0, money); }
    function render(msg) {
      var s = stats();
      grid.forEach(function (b, i) {
        var e = cellEls[i], r = Math.floor(i / COLS), c = i % COLS;
        e.style.background = b ? '#2f4a2f' : ((r + c) % 2 ? '#27305a' : '#232b4d');
        e.innerHTML = b ? BUILDINGS[b].icon : '·';
        e.className = 'cell' + (cur.r === r && cur.c === c ? ' hl' : '');
      });
      tools.forEach(function (t) { toolBtns[t].className = 'btn ' + (tool === t ? 'sel' : 'alt'); });
      statusEl.textContent = 'Year ' + year + '/' + YEARS + ' · 💰 ' + money + ' · 👥 ' + s.population +
        '/' + goalPop + ' · 😊 ' + s.happiness + '/' + goalHappy + ' · 🌾 food ' + s.food + ' · 💼 jobs ' + s.jobs +
        ' · income/yr ' + (s.income >= 0 ? '+' : '') + s.income;
      var base = twoP
        ? '2P shared-city contest: players alternate placing one building in the SAME city; each building earns its builder points (' +
          api.names[0] + ' ' + points[0] + ' vs ' + api.names[1] + ' ' + points[1] + '). Now building: ' +
          (turn === 1 ? api.names[0] : api.names[1]) + '. Either player may press Next year.'
        : 'Goal by end of year ' + YEARS + ': population ' + goalPop + '+, happiness ' + goalHappy + '+, money not below 0. ' +
          'Houses need farm food; factories pay but lower happiness; parks raise it.';
      hintEl.textContent = (msg ? msg + ' ' : '') + base + ' ' + controlsText(api);
      api.setScore(twoP ? points[0] : score());
      api.setInfo('City Builder — Year ' + year + ' · Money ' + money + ' · Pop ' + s.population +
        ' · Happiness ' + s.happiness + (twoP ? ' · Points ' + points[0] + '-' + points[1] : '') + (paused ? ' · Paused' : ''));
    }
    function finish(win, msg) {
      over = true; render(msg);
      api.beep(win ? 880 : 200, 0.3);
      api.end(twoP ? points[0] : score(), msg);
    }
    function build(i) {
      if (paused || over || destroyed) return;
      cur = { r: Math.floor(i / COLS), c: i % COLS };
      if (tool === 'bulldoze') {
        if (!grid[i]) { render('Nothing to clear there.'); return; }
        if (money < 5) { render('Not enough money to clear.'); return; }
        money -= 5; grid[i] = null; api.beep(300, 0.1); render('Cleared.');
        return;
      }
      var d = BUILDINGS[tool];
      if (grid[i]) { render('That plot is occupied — clear it first.'); return; }
      if (money < d.cost) { render('Not enough money for a ' + d.name + ' (' + d.cost + '). Press Next year to collect income.'); return; }
      money -= d.cost; grid[i] = tool;
      api.beep(620, 0.08);
      if (twoP) { points[turn - 1] += d.points; turn = turn === 1 ? 2 : 1; }
      render(d.icon + ' ' + d.name + ' built.');
    }
    function nextYear() {
      if (paused || over) return;
      var s = stats();
      money += s.income;
      api.beep(500, 0.1);
      if (money < -50) {
        finish(false, '💸 Bankrupt! The city ran out of money in year ' + year + '.');
        return;
      }
      if (year >= YEARS) {
        var s2 = stats();
        var cityWin = s2.population >= goalPop && s2.happiness >= goalHappy && money >= 0;
        if (twoP) {
          var w = points[0] === points[1] ? 'It is a tie!' :
            (points[0] > points[1] ? api.names[0] : api.names[1]) + ' wins the building contest';
          finish(cityWin, (cityWin ? '🏙️ Thriving city! ' : '🏙️ The city fell short of its goals. ') + w +
            ' ' + points[0] + '-' + points[1] + ' points. Pop ' + s2.population + ', happiness ' + s2.happiness + ', money ' + money + '.');
        } else {
          finish(cityWin, cityWin
            ? '🏆 Thriving city! Pop ' + s2.population + ', happiness ' + s2.happiness + ', money ' + money + '.'
            : '🌆 Year ' + YEARS + ' reached: pop ' + s2.population + '/' + goalPop + ', happiness ' +
              s2.happiness + '/' + goalHappy + ', money ' + money + '. Try more farms + parks!');
        }
        return;
      }
      year++;
      render('Year ' + year + ' begins. Income collected: ' + (s.income >= 0 ? '+' : '') + s.income + '.');
    }
    el.querySelector('.next').addEventListener('click', nextYear);
    var kb = keyboard(function (code) {
      if (paused || over) return;
      var player = twoP ? turn : 1;
      if (cursorKey(api, code, player, cur, ROWS, COLS)) render();
      else if (isAction(api, code, player, 'a')) build(cur.r * COLS + cur.c);
      else if (isAction(api, code, player, 'b')) {
        tool = tools[(tools.indexOf(tool) + 1) % tools.length]; render();
      } else if (isAction(api, code, player, 'c')) nextYear();
    });
    api.onPause(function () { paused = true; render(); });
    api.onResume(function () { paused = false; render(); });
    api.onRestart(function () { init(); });
    init();
    return function () { destroyed = true; kb.destroy(); };
  };

  /* ================= NAVAL WARFARE ================= */
  window.GL_GAMES['naval-warfare'] = function (el, rawApi) {
    var api = normApi(rawApi), twoP = api.mode === '2p';
    var SIZE = 8, SHIPS = [4, 3, 3, 2];
    var boards, phase, placer, shooter, horiz, placed, hits, shots, paused, over, destroyed = false;
    var aiMemory; // {hits:[], queue:[]}
    el.innerHTML = CSS + '<div class="gls"><div class="big status"></div><div class="boards"></div>' +
      '<div class="bar"><button class="btn rotate" type="button">🔄 Rotate (R)</button>' +
      '<button class="btn alt auto" type="button">🎲 Auto-place fleet</button>' +
      '<button class="btn alt ready" type="button" style="display:none">✅ Ready</button></div>' +
      '<p class="hint"></p></div>';
    var boardsEl = el.querySelector('.boards'), statusEl = el.querySelector('.status'), hintEl = el.querySelector('.hint');
    var rotateBtn = el.querySelector('.rotate'), autoBtn = el.querySelector('.auto'), readyBtn = el.querySelector('.ready');
    function autoPlace(board) {
      SHIPS.forEach(function (len, id) {
        for (var tries = 0; tries < 300; tries++) {
          var h = api.rand(0, 1) < 0.5, r = Math.floor(api.rand(0, SIZE)), c = Math.floor(api.rand(0, SIZE));
          if (canPlaceShip(board, SIZE, r, c, len, h)) { placeShip(board, id, r, c, len, h); return; }
        }
      });
    }
    function init() {
      boards = [emptyNavalBoard(SIZE), emptyNavalBoard(SIZE)];
      if (!twoP) autoPlace(boards[1]);
      phase = 'place'; placer = 1; shooter = 1; horiz = true; placed = 0;
      hits = [0, 0]; shots = [0, 0]; paused = false; over = false;
      aiMemory = { queue: [] };
      render();
    }
    function boardHtml(owner, reveal, clickable) {
      var title = owner === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy fleet');
      var html = '<div><h4>' + esc(title) + (reveal ? '' : ' (hidden)') + '</h4>' +
        '<div class="grid" style="grid-template-columns:repeat(' + SIZE + ',1fr);width:min(88vw,320px)">';
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
        var cell = boards[owner - 1][r][c], face = '🌊', bg = '#1d4e6e';
        if (cell.shot && cell.ship !== null) { face = '💥'; bg = '#b91c1c'; }
        else if (cell.shot) { face = '○'; bg = '#123a52'; }
        else if (reveal && cell.ship !== null) { face = '🚢'; bg = '#33507a'; }
        html += '<button type="button" class="cell" data-owner="' + owner + '" data-r="' + r + '" data-c="' + c +
          '" style="background:' + bg + ';min-height:32px;font-size:13px" ' +
          (clickable ? '' : 'disabled') + ' aria-label="' + esc(title) + ' ' + (r + 1) + ',' + (c + 1) + '">' + face + '</button>';
      }
      return html + '</div></div>';
    }
    function render(msg) {
      var html = '';
      if (phase === 'place') {
        html = boardHtml(placer, true, true);
        statusEl.textContent = (placer === 1 ? api.names[0] : api.names[1]) + ': place ship ' +
          (placed + 1) + '/' + SHIPS.length + ' (length ' + SHIPS[placed] + ', ' + (horiz ? 'horizontal' : 'vertical') + ')';
        rotateBtn.style.display = ''; autoBtn.style.display = ''; readyBtn.style.display = 'none';
      } else if (phase === 'pass') {
        var next = shooter;
        html = '<div class="big">🙈 Pass the device to ' + esc(next === 1 ? api.names[0] : api.names[1]) + '</div>';
        statusEl.textContent = 'Boards hidden — no peeking!';
        rotateBtn.style.display = 'none'; autoBtn.style.display = 'none'; readyBtn.style.display = '';
        readyBtn.textContent = "✅ I'm " + (next === 1 ? api.names[0] : api.names[1]) + ' — show my turn';
      } else {
        var foe = shooter === 1 ? 2 : 1;
        html = boardHtml(shooter, true, false) + boardHtml(foe, false, !over && (twoP || shooter === 1));
        statusEl.textContent = (shooter === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI')) +
          ' to fire · Hits ' + hits[0] + ' vs ' + hits[1] + ' · Shots ' + shots[0] + ' vs ' + shots[1];
        rotateBtn.style.display = 'none'; autoBtn.style.display = 'none'; readyBtn.style.display = 'none';
      }
      boardsEl.innerHTML = html;
      Array.prototype.forEach.call(boardsEl.querySelectorAll('.cell'), function (btn) {
        btn.addEventListener('click', function () { cellClick(+btn.dataset.owner, +btn.dataset.r, +btn.dataset.c); });
      });
      hintEl.textContent = (msg || (phase === 'place'
        ? 'Click your sea to place the ship (top-left end), Rotate flips it, or Auto-place the whole fleet. Sink all 4 enemy ships (4+3+3+2) to win.'
        : 'Click the enemy sea to fire. 💥 hit, ○ miss. Hits do not grant an extra shot — turns alternate.')) +
        ' Keys: ' + keyName(api.keys.p1.c) + ' rotate during placement.';
      api.setScore(hits[0] * 100 - shots[0] * 5 + (over && hits[0] > hits[1] ? 500 : 0));
      api.setInfo('Naval Warfare — ' + statusEl.textContent + (paused ? ' · Paused' : ''));
    }
    function startBattle() {
      phase = twoP ? 'pass' : 'battle'; shooter = 1;
      render(twoP ? 'Both fleets placed. ' + api.names[0] + ' fires first.' : 'Fleet ready — fire at the enemy sea!');
    }
    function cellClick(owner, r, c) {
      if (paused || over || destroyed) return;
      if (phase === 'place') {
        if (owner !== placer) return;
        var len = SHIPS[placed];
        if (!canPlaceShip(boards[placer - 1], SIZE, r, c, len, horiz)) {
          api.beep(180, 0.12); render('⚠️ That ship does not fit there — try another spot or rotate.');
          return;
        }
        placeShip(boards[placer - 1], placed, r, c, len, horiz);
        placed++; api.beep(620, 0.08);
        if (placed >= SHIPS.length) {
          if (twoP && placer === 1) { placer = 2; placed = 0; phase = 'pass'; shooter = 2; render(api.names[0] + "'s fleet is hidden. Pass to " + api.names[1] + ' to place.'); }
          else startBattle();
        } else render();
        return;
      }
      if (phase !== 'battle') return;
      if (!twoP && shooter !== 1) return;
      if (owner === shooter) return;
      fire(shooter, r, c);
    }
    function fire(player, r, c) {
      var foe = player === 1 ? 2 : 1;
      var res = navalShot(boards[foe - 1], r, c);
      if (!res.ok) { if (player === 1 || twoP) render('Already fired there — pick another square.'); return false; }
      shots[player - 1]++;
      if (res.hit) hits[player - 1]++;
      api.beep(res.hit ? 200 : 700, res.hit ? 0.25 : 0.1);
      var who = player === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI');
      var msg = who + ' fires at ' + (r + 1) + ',' + (c + 1) + ': ' +
        (res.hit ? (res.sunk ? '💥 HIT — ship sunk!' : '💥 HIT!') : '○ splash… miss.');
      if (res.allSunk) {
        over = true; phase = 'battle'; shooter = player;
        render(msg + ' 🏆 ' + who + ' sinks the whole fleet!');
        api.end(player === 1 ? Math.max(100, hits[0] * 100 - shots[0] * 5 + 500) : hits[0] * 50,
          who + ' wins Naval Warfare! Hits ' + hits[0] + ' vs ' + hits[1] + ', shots ' + shots[0] + ' vs ' + shots[1] + '.');
        return true;
      }
      shooter = foe;
      if (twoP) { phase = 'pass'; render(msg); }
      else {
        render(msg);
        if (shooter === 2) setTimeout(aiFire, 650);
      }
      return true;
    }
    function aiFire() {
      if (destroyed || over) return;
      if (paused) { setTimeout(aiFire, 400); return; }
      var target = null;
      while (aiMemory.queue.length && !target) {
        var q = aiMemory.queue.shift();
        if (q[0] >= 0 && q[0] < SIZE && q[1] >= 0 && q[1] < SIZE && !boards[0][q[0]][q[1]].shot) target = q;
      }
      if (!target) {
        var options = [];
        for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
          if (boards[0][r][c].shot) continue;
          if (api.difficulty !== 'easy' && (r + c) % 2 === 1) continue; // checkerboard hunt
          options.push([r, c]);
        }
        if (!options.length) return;
        target = options[Math.floor(api.rand(0, options.length)) % options.length];
      }
      var before = hits[1];
      fire(2, target[0], target[1]);
      if (hits[1] > before && api.difficulty !== 'easy') {
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          aiMemory.queue.push([target[0] + d[0], target[1] + d[1]]);
        });
      }
    }
    rotateBtn.addEventListener('click', function () { horiz = !horiz; api.beep(560, 0.05); render(); });
    autoBtn.addEventListener('click', function () {
      if (phase !== 'place' || paused) return;
      boards[placer - 1] = emptyNavalBoard(SIZE);
      autoPlace(boards[placer - 1]);
      placed = SHIPS.length; api.beep(700, 0.1);
      if (twoP && placer === 1) { placer = 2; placed = 0; phase = 'pass'; shooter = 2; render('Fleet auto-placed and hidden. Pass to ' + api.names[1] + '.'); }
      else startBattle();
    });
    readyBtn.addEventListener('click', function () {
      if (phase !== 'pass') return;
      if (placed < SHIPS.length && boards[shooter - 1].every(function (row) {
        return row.every(function (x) { return x.ship === null; });
      }) && shooter === 2 && hits[0] + hits[1] === 0 && shots[0] + shots[1] === 0) {
        phase = 'place'; placer = 2; placed = 0;
        render(api.names[1] + ': place your fleet.');
      } else { phase = 'battle'; render(); }
    });
    var kb = keyboard(function (code) {
      if (paused || over) return;
      if (phase === 'place' && (code === api.keys.p1.c || code === 'KeyR')) { horiz = !horiz; render(); }
    });
    api.onPause(function () { paused = true; render(); });
    api.onResume(function () { paused = false; render(); });
    api.onRestart(function () { init(); });
    init();
    return function () { destroyed = true; kb.destroy(); };
  };

  /* ================= TURN WAR ================= */
  window.GL_GAMES['turn-war'] = function (el, rawApi) {
    var api = normApi(rawApi), twoP = api.mode === '2p';
    var ROWS = 7, COLS = 9;
    var terrain, units, turn, round, selected, reach, paused, over, destroyed = false;
    var cur = { r: 3, c: 1 };
    var TERRAIN = { plain: { icon: '', bg: '#2c3a2e' }, forest: { icon: '🌲', bg: '#1e4630' },
      hill: { icon: '⛰️', bg: '#5a4a33' }, water: { icon: '🌊', bg: '#1d4e6e' } };
    el.innerHTML = CSS + '<div class="gls"><div class="big status"></div><div class="grid"></div>' +
      '<div class="bar"><button class="btn alt wait" type="button">⏭️ Wait (unit done)</button>' +
      '<button class="btn endturn" type="button">End turn ▶</button></div><p class="hint"></p></div>';
    var gridEl = el.querySelector('.grid'), statusEl = el.querySelector('.status'), hintEl = el.querySelector('.hint');
    gridEl.style.gridTemplateColumns = 'repeat(' + COLS + ',1fr)';
    gridEl.style.width = 'min(94vw,620px)';
    var cellEls = [];
    for (var i = 0; i < ROWS * COLS; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.dataset.i = i;
      b.addEventListener('click', function () { clickCell(Math.floor(+this.dataset.i / COLS), +this.dataset.i % COLS); });
      gridEl.appendChild(b); cellEls.push(b);
    }
    function unitAt(r, c) { return units.find(function (u) { return u.hp > 0 && u.r === r && u.c === c; }) || null; }
    function makeUnit(type, owner, r, c) {
      var d = UNIT_TYPES[type];
      var hp = Math.round(d.hp * (owner === 2 && !twoP ? diffMul(api) : 1));
      return { type: type, owner: owner, r: r, c: c, hp: hp, maxHp: hp, moved: false, acted: false };
    }
    function init() {
      terrain = [];
      for (var r = 0; r < ROWS; r++) { var row = [];
        for (var c = 0; c < COLS; c++) {
          var t = 'plain', roll = api.rand(0, 1);
          if (c >= 2 && c <= COLS - 3) {
            if (roll < 0.16) t = 'forest'; else if (roll < 0.26) t = 'hill'; else if (roll < 0.33) t = 'water';
          }
          row.push(t);
        } terrain.push(row);
      }
      units = [
        makeUnit('hq', 1, 3, 0), makeUnit('infantry', 1, 2, 1), makeUnit('infantry', 1, 4, 1),
        makeUnit('infantry', 1, 3, 2), makeUnit('tank', 1, 1, 1), makeUnit('tank', 1, 5, 1),
        makeUnit('artillery', 1, 3, 1),
        makeUnit('hq', 2, 3, COLS - 1), makeUnit('infantry', 2, 2, COLS - 2), makeUnit('infantry', 2, 4, COLS - 2),
        makeUnit('infantry', 2, 3, COLS - 3), makeUnit('tank', 2, 1, COLS - 2), makeUnit('tank', 2, 5, COLS - 2),
        makeUnit('artillery', 2, 3, COLS - 2)
      ];
      turn = 1; round = 1; selected = null; reach = {}; paused = false; over = false;
      cur = { r: 3, c: 1 };
      render();
    }
    function alive(owner, includeHq) {
      return units.filter(function (u) { return u.owner === owner && u.hp > 0 && (includeHq || u.type !== 'hq'); });
    }
    function score() {
      return alive(1, true).reduce(function (s, u) { return s + u.hp * 10; }, 0) +
        (6 - alive(2, false).length) * 100;
    }
    function render(msg) {
      for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
        var e = cellEls[r * COLS + c], u = unitAt(r, c), t = TERRAIN[terrain[r][c]];
        e.style.background = u ? (u.owner === 1 ? '#2563eb' : '#dc2626') : t.bg;
        e.innerHTML = (u ? UNIT_TYPES[u.type].icon : t.icon || '·') +
          (u ? '<small>' + u.hp + '❤' + (u.acted ? ' ✓' : '') + '</small>' : '<small>&nbsp;</small>');
        var cls = 'cell';
        if (selected && u === selected) cls += ' sel';
        else if (selected && u && u.owner !== turn && manhattan(selected, { r: r, c: c }) <= UNIT_TYPES[selected.type].range && !selected.acted) cls += ' atk';
        else if (reach[r + ',' + c] !== undefined && !u) cls += ' hl';
        if (cur.r === r && cur.c === c) cls += ' hl';
        e.className = cls;
        e.setAttribute('aria-label', (u ? UNIT_TYPES[u.type].name + ' player ' + u.owner + ' hp ' + u.hp : terrain[r][c]) + ' ' + (r + 1) + ',' + (c + 1));
      }
      var name = turn === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI');
      statusEl.textContent = 'Round ' + round + ' · ' + name + "'s turn · Units " +
        alive(1, false).length + ' vs ' + alive(2, false).length +
        ' · HQ ❤ ' + (units[0].hp) + ' vs ' + (units[7].hp);
      hintEl.textContent = (msg || 'Select a unit: green = can move (forest/hill cost 2, water blocked, forest defends), red outline = can attack. ' +
        '🪖 infantry move2/range1 · 🛡️ tank move3/range1 · 💥 artillery move1/range3. Destroy the enemy 🏰 HQ or all units.') +
        ' ' + controlsText(api);
      api.setScore(score());
      api.setInfo('Turn War — ' + name + ' to move · Units ' + alive(1, false).length + ' vs ' +
        alive(2, false).length + (paused ? ' · Paused' : ''));
    }
    function computeReach(u) {
      if (u.moved || u.acted) return {};
      return reachable(ROWS, COLS, u, UNIT_TYPES[u.type].move, function (r, c) {
        if (terrain[r][c] === 'water') return Infinity;
        var occ = unitAt(r, c);
        if (occ && occ !== u) return Infinity;
        return terrain[r][c] === 'plain' ? 1 : 2;
      });
    }
    function checkWin() {
      var hq1 = units[0].hp > 0, hq2 = units[7].hp > 0;
      var winner = 0;
      if (!hq2 || alive(2, false).length === 0) winner = 1;
      else if (!hq1 || alive(1, false).length === 0) winner = 2;
      if (!winner) return false;
      over = true;
      var wname = winner === 1 ? api.names[0] : (twoP ? api.names[1] : 'Enemy AI');
      render('🏆 ' + wname + ' wins the war in round ' + round + '!');
      api.beep(winner === 1 ? 880 : 220, 0.3);
      api.end(winner === 1 ? score() + 500 : Math.round(score() / 2),
        wname + ' wins Turn War in round ' + round + '! Units left ' +
        alive(1, false).length + ' vs ' + alive(2, false).length + '.');
      return true;
    }
    function doAttack(att, def) {
      var dmg = unitDamage(att.type, terrain[def.r][def.c], function () { return api.rand(0, 1); });
      if (att.owner === 2 && !twoP) dmg = Math.max(1, Math.round(dmg * diffMul(api)));
      def.hp -= dmg; att.acted = true; att.moved = true;
      api.beep(190, 0.18);
      var msg = UNIT_TYPES[att.type].icon + ' hits ' + UNIT_TYPES[def.type].icon + ' for ' + dmg +
        (def.hp <= 0 ? ' — destroyed! 💥' : ' (❤ ' + def.hp + ' left).');
      selected = null; reach = {};
      render(msg);
      checkWin();
    }
    function clickCell(r, c) {
      if (paused || over || destroyed) return;
      if (!twoP && turn === 2) return;
      cur = { r: r, c: c };
      var u = unitAt(r, c);
      if (selected && u && u.owner !== turn && !selected.acted &&
          manhattan(selected, u) <= UNIT_TYPES[selected.type].range && UNIT_TYPES[selected.type].range > 0) {
        doAttack(selected, u); return;
      }
      if (selected && !u && reach[r + ',' + c] !== undefined) {
        selected.r = r; selected.c = c; selected.moved = true;
        reach = {};
        api.beep(520, 0.07);
        render('Moved. Now attack a red-outlined enemy in range, or press Wait.');
        return;
      }
      if (u && u.owner === turn && u.type !== 'hq') {
        if (u.acted) { render('That unit already acted this turn.'); return; }
        selected = u; reach = computeReach(u);
        api.beep(600, 0.05);
        render(UNIT_TYPES[u.type].name + ' selected (❤ ' + u.hp + ', range ' + UNIT_TYPES[u.type].range + ').');
        return;
      }
      selected = null; reach = {}; render();
    }
    function endTurn() {
      if (paused || over) return;
      turn = turn === 1 ? 2 : 1;
      if (turn === 1) round++;
      units.forEach(function (u) { if (u.owner === turn) { u.moved = false; u.acted = false; } });
      selected = null; reach = {};
      api.beep(440, 0.08);
      render();
      if (!twoP && turn === 2 && !over) setTimeout(aiTurn, 600);
    }
    function aiTurn() {
      if (destroyed || over) return;
      if (paused) { setTimeout(aiTurn, 400); return; }
      alive(2, false).forEach(function (u) {
        if (over || u.hp <= 0) return;
        var foes = alive(1, true);
        if (!foes.length) return;
        // Attack if already in range (prefer weakest / HQ).
        var inRange = foes.filter(function (f) { return manhattan(u, f) <= UNIT_TYPES[u.type].range; })
          .sort(function (a, b) { return (a.type === 'hq' ? -99 : a.hp) - (b.type === 'hq' ? -99 : b.hp); });
        if (inRange.length) { doAttack(u, inRange[0]); return; }
        // Move toward nearest foe (artillery keeps distance 2-3 if possible).
        var target = foes.slice().sort(function (a, b) { return manhattan(u, a) - manhattan(u, b); })[0];
        var opts = computeReach(u), best = null, bestScore = 1e9;
        Object.keys(opts).forEach(function (k) {
          var p = k.split(','), r = +p[0], c = +p[1];
          if (unitAt(r, c) && unitAt(r, c) !== u) return;
          var d = Math.abs(r - target.r) + Math.abs(c - target.c);
          var want = u.type === 'artillery' ? Math.abs(d - 3) : d;
          var s = want - terrainDefence(terrain[r][c]) * 0.4;
          if (s < bestScore) { bestScore = s; best = { r: r, c: c }; }
        });
        if (best) { u.r = best.r; u.c = best.c; u.moved = true; }
        inRange = alive(1, true).filter(function (f) { return manhattan(u, f) <= UNIT_TYPES[u.type].range; })
          .sort(function (a, b) { return a.hp - b.hp; });
        if (inRange.length && !over) doAttack(u, inRange[0]);
        else u.acted = true;
      });
      selected = null; reach = {};
      if (!over) { render('Enemy has moved. Your turn!'); setTimeout(function retry() { if (destroyed || over || turn !== 2) return; if (paused) { setTimeout(retry, 400); return; } endTurn(); }, 500); }
    }
    el.querySelector('.wait').addEventListener('click', function () {
      if (paused || over || (!twoP && turn === 2)) return;
      if (selected) { selected.acted = true; selected = null; reach = {}; render('Unit waits.'); }
      else render('Select a unit first.');
    });
    el.querySelector('.endturn').addEventListener('click', function () {
      if (!twoP && turn === 2) return;
      endTurn();
    });
    var kb = keyboard(function (code) {
      if (paused || over) return;
      var player = twoP ? turn : 1;
      if (!twoP && turn === 2) return;
      if (cursorKey(api, code, player, cur, ROWS, COLS)) render();
      else if (isAction(api, code, player, 'a')) clickCell(cur.r, cur.c);
      else if (isAction(api, code, player, 'b')) el.querySelector('.wait').click();
      else if (isAction(api, code, player, 'c')) endTurn();
    });
    api.onPause(function () { paused = true; render(); });
    api.onResume(function () { paused = false; render(); });
    api.onRestart(function () { init(); });
    init();
    return function () { destroyed = true; kb.destroy(); };
  };
})();
