window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['tower'] = function (el, api) {
  'use strict';
  var diff = api.difficulty || 'normal';
  var cfg = { easy: { gold: 220, lives: 25, hp: 0.75, reward: 14 },
              normal: { gold: 180, lives: 20, hp: 1, reward: 12 },
              hard: { gold: 150, lives: 15, hp: 1.35, reward: 11 } }[diff] || { gold: 180, lives: 20, hp: 1, reward: 12 };
  var W = 720, H = 480, CELL = 60, COLS = 12, ROWS = 8;
  // Winding path in cell coordinates (centres computed below)
  var pathCells = [[0,1],[1,1],[2,1],[3,1],[3,2],[3,3],[3,4],[4,4],[5,4],[6,4],[6,3],[6,2],[6,1],[7,1],[8,1],[9,1],[9,2],[9,3],[9,4],[9,5],[9,6],[10,6],[11,6]];
  var pathSet = {};
  pathCells.forEach(function (c) { pathSet[c[0] + ',' + c[1]] = 1; });
  var waypoints = pathCells.map(function (c) { return { x: c[0] * CELL + CELL / 2, y: c[1] * CELL + CELL / 2 }; });
  waypoints.unshift({ x: -30, y: waypoints[0].y });
  waypoints.push({ x: W + 30, y: waypoints[waypoints.length - 1].y });

  el.innerHTML =
    '<div style="font-family:system-ui,sans-serif;color:#e8f5e9;max-width:720px;margin:0 auto">' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px">' +
    '<div id="tg-hud" style="font-weight:700;font-size:15px"></div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
    '<button data-t="arrow" class="tg-btn">🏹 Arrow 50g</button>' +
    '<button data-t="cannon" class="tg-btn">💣 Cannon 90g</button>' +
    '<button data-t="frost" class="tg-btn">❄️ Frost 70g</button>' +
    '<button id="tg-wave" style="background:#2e7d32;color:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:800;cursor:pointer">▶ Send Wave</button>' +
    '</div></div>' +
    '<canvas id="tg-cv" width="' + W + '" height="' + H + '" style="width:100%;height:auto;display:block;border-radius:14px;touch-action:none;cursor:pointer;background:#2f6b35"></canvas>' +
    '<div id="tg-msg" style="text-align:center;min-height:22px;margin-top:6px;font-size:14px;opacity:.95">Pick a tower, tap a green tile to build. Stop the monsters reaching 🏰!</div></div>' +
    '<style>.tg-btn{background:#37474f;color:#fff;border:2px solid transparent;border-radius:10px;padding:8px 10px;font-weight:700;cursor:pointer}.tg-btn.sel{border-color:#ffd54f;background:#546e7a}</style>';

  var cv = el.querySelector('#tg-cv'), ctx = cv.getContext('2d');
  var hud = el.querySelector('#tg-hud'), msg = el.querySelector('#tg-msg'), waveBtn = el.querySelector('#tg-wave');
  var TYPES = {
    arrow:  { cost: 50, range: 125, dmg: 12, rate: 0.45, color: '#8d6e63', icon: '🏹', proj: '#ffe082', splash: 0, slow: 0 },
    cannon: { cost: 90, range: 115, dmg: 34, rate: 1.15, color: '#455a64', icon: '💣', proj: '#ff8a65', splash: 55, slow: 0 },
    frost:  { cost: 70, range: 110, dmg: 5,  rate: 0.7,  color: '#4fc3f7', icon: '❄️', proj: '#b3e5fc', splash: 0, slow: 0.45 }
  };
  var gold, lives, wave, score, towers, enemies, projs, parts, spawning, spawnT, toSpawn, selected, hover, paused, over, raf, last;

  function reset() {
    gold = cfg.gold; lives = cfg.lives; wave = 0; score = 0;
    towers = []; enemies = []; projs = []; parts = [];
    spawning = false; spawnT = 0; toSpawn = 0; selected = 'arrow'; hover = null; paused = false; over = false;
    api.setScore(0); syncButtons(); updateHud();
    msg.textContent = 'Pick a tower, tap a green tile to build. Stop the monsters reaching 🏰!';
  }
  function updateHud() {
    hud.textContent = '🪙 ' + gold + '   ❤️ ' + lives + '   🌊 Wave ' + wave + '   ⭐ ' + score;
    api.setInfo('Tower Guardian · Wave ' + wave + ' · Gold ' + gold + ' · Lives ' + lives);
    waveBtn.disabled = spawning || over;
    waveBtn.style.opacity = waveBtn.disabled ? .45 : 1;
    waveBtn.textContent = spawning ? '🌊 Wave ' + wave + '…' : '▶ Send Wave ' + (wave + 1);
  }
  function syncButtons() {
    el.querySelectorAll('.tg-btn').forEach(function (b) { b.classList.toggle('sel', b.dataset.t === selected); });
  }
  el.querySelectorAll('.tg-btn').forEach(function (b) {
    b.addEventListener('click', function () { selected = b.dataset.t; syncButtons(); api.beep(660, 0.05); });
  });

  function startWave() {
    if (spawning || over || paused) return;
    wave++; spawning = true; toSpawn = 6 + wave * 2; spawnT = 0;
    msg.textContent = 'Wave ' + wave + ' incoming! ' + (wave % 5 === 0 ? '👹 A boss approaches…' : '');
    api.beep(440, 0.12); updateHud();
  }
  waveBtn.addEventListener('click', startWave);

  function spawnEnemy() {
    var boss = (wave % 5 === 0 && toSpawn === 1);
    var hp = (26 + wave * 14 + Math.pow(wave, 1.6) * 3) * cfg.hp * (boss ? 9 : 1);
    enemies.push({ x: waypoints[0].x, y: waypoints[0].y, wp: 1, hp: hp, max: hp,
      speed: (boss ? 34 : 52 + Math.min(38, wave * 2.4)) * (0.9 + Math.random() * 0.2),
      slowT: 0, boss: boss, dist: 0, icon: boss ? '👹' : ['👾','👺','🦇','🕷️','🐺'][wave % 5] });
  }
  function cellAt(e) {
    var r = cv.getBoundingClientRect();
    var x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    return { cx: Math.floor(x / CELL), cy: Math.floor(y / CELL), x: x, y: y };
  }
  function onMove(e) { var c = cellAt(e); hover = (c.cx >= 0 && c.cx < COLS && c.cy >= 0 && c.cy < ROWS) ? c : null; }
  function onTap(e) {
    e.preventDefault();
    if (over || paused) return;
    var c = cellAt(e);
    if (c.cx < 0 || c.cx >= COLS || c.cy < 0 || c.cy >= ROWS) return;
    var t = TYPES[selected];
    if (pathSet[c.cx + ',' + c.cy]) { msg.textContent = '🚫 Can’t build on the path!'; api.beep(160, 0.1); return; }
    if (towers.some(function (tw) { return tw.cx === c.cx && tw.cy === c.cy; })) { msg.textContent = '🚫 A tower already stands there.'; api.beep(160, 0.1); return; }
    if (gold < t.cost) { msg.textContent = '🪙 Not enough gold — need ' + t.cost + 'g.'; api.beep(160, 0.12); return; }
    gold -= t.cost;
    towers.push({ cx: c.cx, cy: c.cy, x: c.cx * CELL + 30, y: c.cy * CELL + 30, type: selected, cd: 0, angle: -Math.PI / 2 });
    api.beep(880, 0.07); msg.textContent = t.icon + ' Tower built! ' + (spawning ? '' : 'Press ▶ Send Wave when ready.');
    updateHud();
  }
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerdown', onTap);

  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) parts.push({ x: x, y: y, vx: (Math.random() - .5) * 160, vy: (Math.random() - .5) * 160, life: .45, color: color });
  }
  function hurt(en, dmg, slow) {
    en.hp -= dmg;
    if (slow) en.slowT = Math.max(en.slowT, 1.4);
    if (en.hp <= 0 && !en.dead) {
      en.dead = true;
      var gain = cfg.reward + wave + (en.boss ? 80 : 0);
      gold += gain; score += en.boss ? 250 : 25 + wave * 2;
      api.setScore(score); burst(en.x, en.y, en.boss ? '#ff7043' : '#aed581', en.boss ? 26 : 10);
      api.beep(en.boss ? 220 : 980, 0.06);
    }
  }
  function step(dt) {
    if (spawning) {
      spawnT -= dt;
      if (toSpawn > 0 && spawnT <= 0) { spawnEnemy(); toSpawn--; spawnT = Math.max(0.35, 0.95 - wave * 0.03); }
      if (toSpawn === 0 && enemies.length === 0 && !over) {
        spawning = false;
        var bonus = 25 + wave * 4; gold += bonus; score += 50 + wave * 10; api.setScore(score);
        msg.textContent = '🎉 Wave ' + wave + ' cleared! +' + bonus + 'g bonus. Build, then send wave ' + (wave + 1) + '.';
        api.beep(784, 0.15); updateHud();
      }
    }
    enemies.forEach(function (en) {
      var sp = en.speed * (en.slowT > 0 ? 0.55 : 1);
      if (en.slowT > 0) en.slowT -= dt;
      var target = waypoints[en.wp];
      if (!target) return;
      var dx = target.x - en.x, dy = target.y - en.y, d = Math.hypot(dx, dy), move = sp * dt;
      if (d <= move) { en.x = target.x; en.y = target.y; en.wp++; en.dist += d; }
      else { en.x += dx / d * move; en.y += dy / d * move; en.dist += move; }
      if (en.wp >= waypoints.length && !en.dead) {
        en.dead = true; en.leaked = true;
        lives -= en.boss ? 5 : 1; api.beep(140, 0.25); burst(W - 20, en.y, '#ef5350', 14);
        msg.textContent = en.boss ? '👹 The boss smashed the gate! -5 ❤️' : '💔 A monster slipped through! -1 ❤️';
        if (lives <= 0) { lives = 0; over = true; api.end(score, '🏰 The castle fell on wave ' + wave + '. Score ' + score + ' — rebuild and try again, Guardian!'); }
        updateHud();
      }
    });
    towers.forEach(function (tw) {
      var t = TYPES[tw.type]; tw.cd -= dt;
      var best = null;
      enemies.forEach(function (en) {
        if (en.dead) return;
        if (Math.hypot(en.x - tw.x, en.y - tw.y) <= t.range && (!best || en.dist > best.dist)) best = en;
      });
      if (best) {
        tw.angle = Math.atan2(best.y - tw.y, best.x - tw.x);
        if (tw.cd <= 0) {
          tw.cd = t.rate;
          projs.push({ x: tw.x, y: tw.y - 8, target: best, speed: 340, dmg: t.dmg, splash: t.splash, slow: t.slow, color: t.proj });
          api.beep(tw.type === 'cannon' ? 300 : 1200, 0.03);
        }
      }
    });
    projs.forEach(function (p) {
      if (!p.target || p.target.dead) { p.done = true; return; }
      var dx = p.target.x - p.x, dy = p.target.y - p.y, d = Math.hypot(dx, dy), move = p.speed * dt;
      if (d <= Math.max(move, 10)) {
        p.done = true;
        if (p.splash) {
          burst(p.target.x, p.target.y, '#ffab91', 12);
          enemies.slice().forEach(function (en) { if (!en.dead && Math.hypot(en.x - p.target.x, en.y - p.target.y) <= p.splash) hurt(en, p.dmg, 0); });
        } else hurt(p.target, p.dmg, p.slow);
        updateHud();
      } else { p.x += dx / d * move; p.y += dy / d * move; }
    });
    projs = projs.filter(function (p) { return !p.done; });
    enemies = enemies.filter(function (en) { return !en.dead; });
    parts.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
    parts = parts.filter(function (p) { return p.life > 0; });
  }
  function draw() {
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#357a3d' : '#2f6b35';
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
    ctx.fillStyle = '#c9a86a';
    pathCells.forEach(function (c) { ctx.fillRect(c[0] * CELL + 3, c[1] * CELL + 3, CELL - 6, CELL - 6); });
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    pathCells.forEach(function (c) { ctx.beginPath(); ctx.arc(c[0] * CELL + 18 + ((c[0] * 13 + c[1] * 7) % 24), c[1] * CELL + 20 + ((c[0] * 5 + c[1] * 11) % 20), 4, 0, 7); ctx.fill(); });
    ctx.font = '34px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🌲', 30, 210); ctx.fillText('🌳', 690, 90); ctx.fillText('🌲', 450, 450); ctx.fillText('🏰', 690, 390);
    if (hover && !over) {
      var ok = !pathSet[hover.cx + ',' + hover.cy] && gold >= TYPES[selected].cost &&
        !towers.some(function (tw) { return tw.cx === hover.cx && tw.cy === hover.cy; });
      ctx.fillStyle = ok ? 'rgba(255,235,59,.35)' : 'rgba(244,67,54,.35)';
      ctx.fillRect(hover.cx * CELL, hover.cy * CELL, CELL, CELL);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(hover.cx * CELL + 30, hover.cy * CELL + 30, TYPES[selected].range, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    towers.forEach(function (tw) {
      var t = TYPES[tw.type];
      ctx.fillStyle = '#5d4037'; ctx.fillRect(tw.x - 20, tw.y - 6, 40, 24);
      ctx.fillStyle = t.color; ctx.beginPath(); ctx.arc(tw.x, tw.y - 8, 19, 0, 7); ctx.fill();
      ctx.strokeStyle = '#263238'; ctx.lineWidth = 5; ctx.beginPath();
      ctx.moveTo(tw.x, tw.y - 8); ctx.lineTo(tw.x + Math.cos(tw.angle) * 26, tw.y - 8 + Math.sin(tw.angle) * 26); ctx.stroke();
      ctx.font = '19px serif'; ctx.fillText(t.icon, tw.x, tw.y - 9);
    });
    enemies.forEach(function (en) {
      ctx.font = (en.boss ? 46 : 30) + 'px serif';
      ctx.fillText(en.slowT > 0 ? '🥶' : en.icon, en.x, en.y);
      var w = en.boss ? 52 : 34;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(en.x - w / 2, en.y - (en.boss ? 36 : 26), w, 6);
      ctx.fillStyle = en.hp / en.max > .35 ? '#8bc34a' : '#ef5350';
      ctx.fillRect(en.x - w / 2, en.y - (en.boss ? 36 : 26), w * Math.max(0, en.hp / en.max), 6);
    });
    projs.forEach(function (p) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fill(); });
    parts.forEach(function (p) { ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (paused) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui'; ctx.fillText('⏸ Paused', W / 2, H / 2); }
    if (over) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.font = 'bold 38px system-ui'; ctx.fillText('🏰 Castle Fallen', W / 2, H / 2); }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (!paused && !over) step(dt);
    draw();
  }
  reset();
  last = performance.now(); raf = requestAnimationFrame(loop);
  if (api.onPause) api.onPause(function () { paused = true; });
  if (api.onResume) api.onResume(function () { paused = false; last = performance.now(); });
  if (api.onRestart) api.onRestart(function () { reset(); });
  return function cleanup() {
    cancelAnimationFrame(raf);
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerdown', onTap);
    waveBtn.removeEventListener('click', startWave);
    el.innerHTML = '';
  };
};
