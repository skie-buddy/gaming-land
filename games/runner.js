(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  var W = 720, H = 360, GROUND = 300;

  window.GL_GAMES['runner'] = function (el, api) {
    var diff = api.difficulty || 'normal';
    var baseSpeed = diff === 'easy' ? 250 : diff === 'hard' ? 370 : 310;
    var spawnGap = diff === 'easy' ? [1.15, 1.9] : diff === 'hard' ? [0.72, 1.25] : [0.9, 1.55];
    var player, obstacles, coins, distance, coinScore, speed, spawnIn, coinIn;
    var paused, over, destroyed, raf = 0, lastT = 0, frame = 0, touchY = null, duckHeld = false;

    el.innerHTML =
      '<style>' +
      '.gl-run{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.gl-run canvas{width:100%;max-width:720px;height:auto;display:block;margin:0 auto;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.4);touch-action:none;background:#87ceeb}' +
      '.gl-run .ctl{display:flex;gap:14px;justify-content:center;margin-top:12px}' +
      '.gl-run .btn{background:#ffd166;color:#231a00;border:0;border-radius:999px;padding:13px 30px;font-weight:800;font-size:17px;cursor:pointer;touch-action:none}' +
      '.gl-run .btn:active{transform:scale(.96)}' +
      '.gl-run .hint{opacity:.85;font-size:14px;margin:8px 4px}' +
      '</style>' +
      '<div class="gl-run"><canvas width="' + W + '" height="' + H + '" aria-label="Speed Runner game"></canvas>' +
      '<div class="ctl"><button class="btn jump" type="button">⬆ Jump</button>' +
      '<button class="btn duck" type="button">⬇ Duck</button></div>' +
      '<p class="hint">Space / ↑ / tap to jump (press again mid-air for a double jump!), ↓ or swipe down to duck under birds. Grab coins!</p></div>';
    var canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');

    function score() { return Math.floor(distance / 12) + coinScore; }
    function info() {
      api.setInfo('Distance: ' + Math.floor(distance / 50) + ' m · Speed: ' +
        Math.round(speed / 10) + ' km/h' + (paused ? ' · Paused' : ''));
    }
    function jump() {
      if (paused || over || destroyed) return;
      if (player.grounded) {
        player.vy = -820; player.grounded = false; player.jumps = 1;
        api.beep(560, 0.09);
      } else if (player.jumps < 2) {
        player.vy = -700; player.jumps = 2;
        api.beep(820, 0.09);
      }
    }
    function setDuck(on) {
      duckHeld = on;
      if (player && !player.grounded && on) player.vy = Math.max(player.vy, 950); // slam down
    }
    function spawnObstacle() {
      var roll = api.rand(0, 1);
      if (roll < 0.28) { // bird: duck under it
        obstacles.push({ kind: 'bird', x: W + 40, y: GROUND - 62, w: 46, h: 26 });
      } else if (roll < 0.62) { // cactus
        var tall = api.rand(0, 1) < 0.5;
        obstacles.push({ kind: 'cactus', x: W + 40, y: GROUND - (tall ? 58 : 40),
          w: 30, h: tall ? 58 : 40 });
      } else { // rock
        obstacles.push({ kind: 'rock', x: W + 40, y: GROUND - 36, w: 48, h: 36 });
      }
      spawnIn = api.rand(spawnGap[0], spawnGap[1]) * (310 / speed);
    }
    function spawnCoins() {
      var n = 3 + Math.floor(api.rand(0, 3));
      var high = api.rand(0, 1) < 0.5;
      for (var i = 0; i < n; i++) {
        coins.push({ x: W + 40 + i * 42, y: GROUND - (high ? 118 : 52) -
          Math.sin(i / Math.max(1, n - 1) * Math.PI) * 26, taken: false });
      }
      coinIn = api.rand(2.2, 4.2);
    }
    function overlaps(a, b, pad) {
      return a.x + pad < b.x + b.w && a.x + a.w - pad > b.x &&
        a.y + pad < b.y + b.h && a.y + a.h - pad > b.y;
    }
    function gameOver() {
      over = true;
      api.beep(150, 0.4);
      api.setScore(score());
      api.end(score(), 'Crash at ' + Math.floor(distance / 50) + ' m! Score ' + score() +
        ' (coins: ' + coinScore + '). Run it back!');
    }
    function update(dt) {
      frame += dt * (speed / 28);
      speed = baseSpeed + distance / 260;
      distance += speed * dt;
      // player physics
      var ducking = duckHeld && player.grounded;
      player.h = ducking ? 30 : 52;
      player.y = player.grounded ? GROUND - player.h : player.y;
      if (!player.grounded) {
        player.vy += 2300 * dt;
        player.y += player.vy * dt;
        if (player.y >= GROUND - 52) {
          player.y = GROUND - 52; player.vy = 0; player.grounded = true; player.jumps = 0;
          if (duckHeld) { player.h = 30; player.y = GROUND - 30; }
        }
      }
      spawnIn -= dt; if (spawnIn <= 0) spawnObstacle();
      coinIn -= dt; if (coinIn <= 0) spawnCoins();
      var box = { x: player.x, y: player.y, w: player.w, h: player.h };
      obstacles = obstacles.filter(function (o) {
        o.x -= speed * dt;
        if (o.kind === 'bird') o.y += Math.sin(frame * 2.2 + o.x * 0.02) * 22 * dt;
        if (overlaps(box, o, 7)) { gameOver(); }
        return o.x + o.w > -20;
      });
      if (over) return;
      coins = coins.filter(function (c) {
        c.x -= speed * dt;
        if (!c.taken && Math.abs(c.x - (player.x + 18)) < 34 &&
            Math.abs(c.y - (player.y + player.h / 2)) < 42) {
          c.taken = true; coinScore += 25; api.beep(1240, 0.08);
        }
        return !c.taken && c.x > -30;
      });
      api.setScore(score());
      info();
    }
    function drawBackground() {
      var sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#4aa8e8'); sky.addColorStop(0.7, '#aee3ff'); sky.addColorStop(1, '#e8f9ff');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); ctx.arc(640, 56, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd93b'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,180,0,.6)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      for (var i = 0; i < 5; i++) {
        var cx = ((i * 190 - distance * 0.12) % (W + 160) + W + 160) % (W + 160) - 80;
        var cy = 42 + (i % 3) * 26;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.arc(cx + 24, cy + 3, 16, 0, Math.PI * 2);
        ctx.arc(cx - 24, cy + 4, 15, 0, Math.PI * 2); ctx.fill();
      }
      // hills, two parallax layers
      [[0.25, '#7ecb7e', 46], [0.5, '#4da65a', 30]].forEach(function (layer) {
        ctx.fillStyle = layer[1]; ctx.beginPath(); ctx.moveTo(0, GROUND);
        for (var x = 0; x <= W; x += 24) {
          ctx.lineTo(x, GROUND - layer[2] -
            Math.abs(Math.sin((x + distance * layer[0]) * 0.008)) * layer[2]);
        }
        ctx.lineTo(W, GROUND); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = '#5da653'; ctx.fillRect(0, GROUND, W, 10);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (var gx = -(distance % 56); gx < W; gx += 56) ctx.fillRect(gx, GROUND + 26, 30, 6);
    }
    function drawPlayer() {
      var x = player.x, y = player.y, ducking = player.h < 40;
      ctx.save(); ctx.translate(x + 18, y);
      var run = player.grounded && !ducking ? Math.sin(frame * 3.4) : 0;
      // legs
      ctx.strokeStyle = '#274690'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      if (ducking) {
        ctx.beginPath(); ctx.moveTo(-4, 26); ctx.lineTo(-16, 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(4, 26); ctx.lineTo(14, 30); ctx.stroke();
      } else if (!player.grounded) {
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(-12, 48); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(13, 44); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(run * 15, 52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(-run * 15, 52); ctx.stroke();
      }
      // body (hoodie)
      ctx.fillStyle = '#ff5d73';
      ctx.beginPath();
      if (ducking) ctx.ellipse(0, 16, 22, 13, 0, 0, Math.PI * 2);
      else ctx.ellipse(0, 22, 14, 16, 0.12, 0, Math.PI * 2);
      ctx.fill();
      // arm
      ctx.strokeStyle = '#e14b61'; ctx.lineWidth = 6;
      ctx.beginPath();
      if (ducking) { ctx.moveTo(8, 18); ctx.lineTo(24, 24); }
      else { ctx.moveTo(2, 16); ctx.lineTo(2 - run * 13, 30); }
      ctx.stroke();
      // head + cap
      var hx = ducking ? 18 : 4, hy = ducking ? 2 : -2;
      ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd9b3'; ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(hx, hy - 2, 11, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(hx + 4, hy - 6, 14, 4);
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(hx + 5, hy + 1, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    function drawObstacle(o) {
      if (o.kind === 'cactus') {
        ctx.fillStyle = '#2e8b57';
        ctx.fillRect(o.x + 9, o.y, 13, o.h);
        ctx.beginPath(); ctx.arc(o.x + 15.5, o.y, 6.5, Math.PI, 0); ctx.fill();
        ctx.fillRect(o.x, o.y + o.h * 0.35, 9, o.h * 0.32);
        ctx.fillRect(o.x + 21, o.y + o.h * 0.22, 9, o.h * 0.36);
        ctx.fillStyle = '#ff7ac6';
        ctx.beginPath(); ctx.arc(o.x + 15, o.y - 2, 4, 0, Math.PI * 2); ctx.fill();
      } else if (o.kind === 'rock') {
        ctx.fillStyle = '#7d8590';
        ctx.beginPath();
        ctx.moveTo(o.x, o.y + o.h); ctx.lineTo(o.x + 8, o.y + 8);
        ctx.lineTo(o.x + 26, o.y); ctx.lineTo(o.x + o.w - 6, o.y + 12);
        ctx.lineTo(o.x + o.w, o.y + o.h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.moveTo(o.x + 8, o.y + 8); ctx.lineTo(o.x + 26, o.y);
        ctx.lineTo(o.x + 30, o.y + 16); ctx.lineTo(o.x + 14, o.y + 18); ctx.closePath(); ctx.fill();
      } else { // bird
        var flap = Math.sin(frame * 6 + o.x * 0.05) * 9;
        ctx.fillStyle = '#5b4bc4';
        ctx.beginPath(); ctx.ellipse(o.x + 23, o.y + 14, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(o.x + 18, o.y + 10); ctx.lineTo(o.x + 2, o.y - 4 - flap);
        ctx.lineTo(o.x + 26, o.y + 4); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(o.x + 7, o.y + 9, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffb340';
        ctx.beginPath(); ctx.moveTo(o.x, o.y + 9); ctx.lineTo(o.x - 10, o.y + 12);
        ctx.lineTo(o.x, o.y + 15); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(o.x + 5, o.y + 7, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    function draw() {
      drawBackground();
      coins.forEach(function (c) {
        var squish = Math.abs(Math.cos(frame * 1.6 + c.x * 0.03));
        ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.35 + squish * 0.65, 1);
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd93b'; ctx.fill();
        ctx.strokeStyle = '#d9a400'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#d9a400'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('★', 0, 5);
        ctx.restore();
      });
      obstacles.forEach(drawObstacle);
      drawPlayer();
      ctx.fillStyle = 'rgba(10,20,50,.75)';
      ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'left';
      ctx.fillText(Math.floor(distance / 50) + ' m', 16, 32);
      if (paused || over) {
        ctx.fillStyle = 'rgba(5,8,25,.45)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 36px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(over ? '💥 Crash!' : 'Paused', W / 2, H / 2);
      }
    }
    function loop(t) {
      if (destroyed) return;
      var dt = Math.min(0.033, (t - lastT) / 1000 || 0.016);
      lastT = t;
      if (!paused && !over) update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function onKeyDown(e) {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        jump(); e.preventDefault();
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setDuck(true); e.preventDefault();
      }
    }
    function onKeyUp(e) {
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setDuck(false);
    }
    function onCanvasDown(e) { touchY = e.clientY; }
    function onCanvasUp(e) {
      if (touchY === null) return;
      var dy = e.clientY - touchY; touchY = null;
      if (dy > 36) { setDuck(true); setTimeout(function () { setDuck(false); }, 420); }
      else jump();
    }
    var jumpBtn = el.querySelector('.jump'), duckBtn = el.querySelector('.duck');
    function onJumpBtn(e) { e.preventDefault(); jump(); }
    function onDuckDown(e) { e.preventDefault(); setDuck(true); }
    function onDuckUp() { setDuck(false); }
    jumpBtn.addEventListener('pointerdown', onJumpBtn);
    duckBtn.addEventListener('pointerdown', onDuckDown);
    duckBtn.addEventListener('pointerup', onDuckUp);
    duckBtn.addEventListener('pointerleave', onDuckUp);
    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointerup', onCanvasUp);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    function reset() {
      player = { x: 92, y: GROUND - 52, w: 36, h: 52, vy: 0, grounded: true, jumps: 0 };
      obstacles = []; coins = []; distance = 0; coinScore = 0;
      speed = baseSpeed; spawnIn = 1.1; coinIn = 1.6;
      paused = false; over = false; duckHeld = false; frame = 0;
      api.setScore(0); info(); draw();
    }
    destroyed = false;
    if (api.onPause) api.onPause(function () { paused = true; info(); });
    if (api.onResume) api.onResume(function () { paused = false; info(); });
    if (api.onRestart) api.onRestart(reset);
    reset();
    lastT = performance.now();
    raf = requestAnimationFrame(loop);

    return function cleanup() {
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onCanvasDown);
      canvas.removeEventListener('pointerup', onCanvasUp);
      jumpBtn.removeEventListener('pointerdown', onJumpBtn);
      duckBtn.removeEventListener('pointerdown', onDuckDown);
      duckBtn.removeEventListener('pointerup', onDuckUp);
      duckBtn.removeEventListener('pointerleave', onDuckUp);
      el.innerHTML = '';
    };
  };
})();
