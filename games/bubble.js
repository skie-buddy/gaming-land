(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  var COLORS = ['#ff5d73', '#ffb340', '#3ecf8e', '#38b6ff', '#c792ff', '#ff7ac6'];
  var W = 480, H = 600, R = 20, ROW_H = 35, COLS = 12, MAX_ROW = 15;
  var LAUNCH = { x: W / 2, y: H - 48 };

  window.GL_GAMES['bubble'] = function (el, api) {
    var diff = api.difficulty || 'normal';
    var nColors = diff === 'easy' ? 4 : diff === 'hard' ? 6 : 5;
    var startRows = diff === 'easy' ? 5 : diff === 'hard' ? 7 : 6;
    var dropEvery = diff === 'easy' ? 9 : diff === 'hard' ? 5 : 7;
    var grid, current, next, angle, shot, score, shots, sinceDrop, offsetY;
    var paused, over, destroyed, raf = 0, lastT = 0, particles = [], falling = [];

    el.innerHTML =
      '<style>' +
      '.gl-bub{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.gl-bub canvas{width:min(94vw,480px);height:auto;display:block;margin:0 auto;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.4);touch-action:none;cursor:crosshair;background:#101736}' +
      '.gl-bub .hint{opacity:.85;font-size:14px;margin:8px 4px}' +
      '</style>' +
      '<div class="gl-bub"><canvas width="' + W + '" height="' + H + '" aria-label="Bubble Pop game"></canvas>' +
      '<p class="hint">Move to aim, click / tap to shoot (← → + Space works too). Match 3+ bubbles to pop them — don\'t let them cross the line!</p></div>';
    var canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');

    function colsInRow(r) { return r % 2 ? COLS - 1 : COLS; }
    function center(r, c) {
      return { x: c * R * 2 + R + (r % 2 ? R : 0), y: r * ROW_H + R + offsetY };
    }
    function key(r, c) { return r + ',' + c; }
    function neighbors(r, c) {
      var odd = r % 2 === 1;
      var dirs = odd
        ? [[0,-1],[0,1],[-1,0],[-1,1],[1,0],[1,1]]
        : [[0,-1],[0,1],[-1,-1],[-1,0],[1,-1],[1,0]];
      var out = [];
      dirs.forEach(function (d) {
        var rr = r + d[0], cc = c + d[1];
        if (rr >= 0 && rr < MAX_ROW && cc >= 0 && cc < colsInRow(rr)) out.push([rr, cc]);
      });
      return out;
    }
    function presentColors() {
      var seen = {}, out = [];
      Object.keys(grid).forEach(function (k) { seen[grid[k]] = true; });
      Object.keys(seen).forEach(function (v) { out.push(+v); });
      return out.length ? out : [0];
    }
    function pickColor() {
      var present = presentColors();
      return present[Math.floor(api.rand(0, present.length)) % present.length];
    }
    function info() {
      api.setInfo('Bubbles left: ' + Object.keys(grid).length +
        ' · Ceiling drops in ' + (dropEvery - sinceDrop) + ' shots' +
        (paused ? ' · Paused' : ''));
    }
    function burst(x, y, color) {
      for (var i = 0; i < 10; i++) {
        var a = api.rand(0, Math.PI * 2), sp = api.rand(40, 190);
        particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 0.55, color: color });
      }
    }
    function drawBubble(x, y, colorIdx, r) {
      var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, COLORS[colorIdx]);
      g.addColorStop(1, COLORS[colorIdx]);
      ctx.beginPath(); ctx.arc(x, y, r - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.42, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
    }
    function draw() {
      var sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#182257'); sky.addColorStop(1, '#0d1230');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (var s = 0; s < 40; s++) {
        ctx.fillRect((s * 97) % W, (s * 61) % (H - 120), 2, 2);
      }
      if (offsetY > 0) { // descending ceiling
        ctx.fillStyle = '#3a2b5c'; ctx.fillRect(0, 0, W, offsetY);
        ctx.fillStyle = '#ffd166';
        for (var x = 6; x < W; x += 24) {
          ctx.beginPath(); ctx.moveTo(x, offsetY); ctx.lineTo(x + 8, offsetY);
          ctx.lineTo(x + 4, offsetY + 9); ctx.fill();
        }
      }
      // danger line
      ctx.strokeStyle = 'rgba(255,71,87,.8)'; ctx.setLineDash([8, 7]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, H - 108); ctx.lineTo(W, H - 108); ctx.stroke();
      ctx.setLineDash([]);
      Object.keys(grid).forEach(function (k) {
        var p = k.split(','), ctr = center(+p[0], +p[1]);
        drawBubble(ctr.x, ctr.y, grid[k], R);
      });
      falling.forEach(function (f) { drawBubble(f.x, f.y, f.color, R); });
      particles.forEach(function (p) {
        ctx.globalAlpha = Math.max(0, p.life / 0.55);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      if (!over) {
        // aim guide with one wall bounce
        if (!shot) {
          var px = LAUNCH.x, py = LAUNCH.y, dx = Math.cos(angle), dy = Math.sin(angle);
          ctx.fillStyle = 'rgba(255,255,255,.65)';
          for (var step = 0; step < 46; step++) {
            px += dx * 13; py += dy * 13;
            if (px < R) { px = R; dx = -dx; }
            if (px > W - R) { px = W - R; dx = -dx; }
            if (py < R + offsetY) break;
            if (step % 2 === 0) { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
          }
        }
        // launcher
        ctx.save();
        ctx.translate(LAUNCH.x, LAUNCH.y); ctx.rotate(angle + Math.PI / 2);
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.moveTo(-13, 16); ctx.lineTo(13, 16); ctx.lineTo(5, -26);
        ctx.lineTo(-5, -26); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.arc(LAUNCH.x, LAUNCH.y, 24, 0, Math.PI * 2);
        ctx.fillStyle = '#232b4d'; ctx.fill(); ctx.strokeStyle = '#ffd166'; ctx.stroke();
        if (!shot) drawBubble(LAUNCH.x, LAUNCH.y, current, R);
        drawBubble(52, H - 42, next, 15);
        ctx.fillStyle = '#cdd6ff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('NEXT', 52, H - 8);
      }
      if (shot) drawBubble(shot.x, shot.y, shot.color, R);
      if (paused) {
        ctx.fillStyle = 'rgba(5,8,25,.55)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 34px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('Paused', W / 2, H / 2);
      }
    }
    function cluster(r, c, color) {
      var seen = {}, stack = [[r, c]], out = [];
      while (stack.length) {
        var cur = stack.pop(), k = key(cur[0], cur[1]);
        if (seen[k] || grid[k] !== color) continue;
        seen[k] = true; out.push(cur);
        neighbors(cur[0], cur[1]).forEach(function (n) { stack.push(n); });
      }
      return out;
    }
    function dropFloating() {
      var anchored = {}, stack = [];
      for (var c = 0; c < colsInRow(0); c++) if (grid[key(0, c)] !== undefined) stack.push([0, c]);
      while (stack.length) {
        var cur = stack.pop(), k = key(cur[0], cur[1]);
        if (anchored[k] || grid[k] === undefined) continue;
        anchored[k] = true;
        neighbors(cur[0], cur[1]).forEach(function (n) { stack.push(n); });
      }
      var dropped = 0;
      Object.keys(grid).forEach(function (k) {
        if (!anchored[k]) {
          var p = k.split(','), ctr = center(+p[0], +p[1]);
          falling.push({ x: ctr.x, y: ctr.y, vy: 30, color: grid[k] });
          delete grid[k]; dropped++;
        }
      });
      return dropped;
    }
    function checkEnd() {
      if (!Object.keys(grid).length) {
        over = true;
        var bonus = Math.max(0, 600 - shots * 10);
        score += bonus; api.setScore(score);
        api.beep(1046, 0.35);
        api.end(score, 'Board cleared in ' + shots + ' shots! Speed bonus +' + bonus + '. Final score ' + score + '.');
        return true;
      }
      var lost = Object.keys(grid).some(function (k) {
        var p = k.split(',');
        return center(+p[0], +p[1]).y + R > H - 108;
      });
      if (lost) {
        over = true; api.beep(170, 0.4);
        api.end(score, 'The bubbles crossed the line after ' + shots + ' shots. Score ' + score + ' — aim for big clusters!');
        return true;
      }
      return false;
    }
    function snapShot() {
      var best = null, bestD = 1e9;
      for (var r = 0; r < MAX_ROW; r++) for (var c = 0; c < colsInRow(r); c++) {
        if (grid[key(r, c)] !== undefined) continue;
        var ctr = center(r, c);
        var d = (ctr.x - shot.x) * (ctr.x - shot.x) + (ctr.y - shot.y) * (ctr.y - shot.y);
        if (d < bestD) { bestD = d; best = [r, c]; }
      }
      var color = shot.color;
      shot = null;
      if (!best) return;
      grid[key(best[0], best[1])] = color;
      var group = cluster(best[0], best[1], color);
      if (group.length >= 3) {
        group.forEach(function (cell) {
          var ctr = center(cell[0], cell[1]);
          burst(ctr.x, ctr.y, COLORS[color]);
          delete grid[key(cell[0], cell[1])];
        });
        var dropped = dropFloating();
        var gained = group.length * 30 + dropped * 50 + (group.length > 3 ? (group.length - 3) * 30 : 0);
        score += gained; api.setScore(score);
        api.beep(760 + group.length * 40, 0.14);
        if (dropped) setTimeout(function () { if (!destroyed) api.beep(1180, 0.16); }, 110);
      } else {
        api.beep(300, 0.08);
        sinceDrop++;
        if (sinceDrop >= dropEvery) {
          sinceDrop = 0; offsetY += ROW_H;
          api.beep(140, 0.25);
        }
      }
      current = next; next = pickColor();
      info();
      checkEnd();
    }
    function shoot() {
      if (shot || paused || over || destroyed) return;
      shots++;
      shot = { x: LAUNCH.x, y: LAUNCH.y, vx: Math.cos(angle) * 560,
        vy: Math.sin(angle) * 560, color: current };
      api.beep(520, 0.07);
    }
    function update(dt) {
      particles = particles.filter(function (p) {
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
        return p.life > 0;
      });
      falling = falling.filter(function (f) {
        f.vy += 900 * dt; f.y += f.vy * dt;
        return f.y < H + R;
      });
      if (!shot) return;
      var steps = 4;
      for (var s = 0; s < steps && shot; s++) {
        shot.x += shot.vx * dt / steps; shot.y += shot.vy * dt / steps;
        if (shot.x < R) { shot.x = R; shot.vx = Math.abs(shot.vx); api.beep(400, 0.03); }
        if (shot.x > W - R) { shot.x = W - R; shot.vx = -Math.abs(shot.vx); api.beep(400, 0.03); }
        if (shot.y <= R + offsetY) { snapShot(); break; }
        var hit = Object.keys(grid).some(function (k) {
          var p = k.split(','), ctr = center(+p[0], +p[1]);
          var dx = ctr.x - shot.x, dy = ctr.y - shot.y;
          return dx * dx + dy * dy < (R * 2 - 4) * (R * 2 - 4);
        });
        if (hit) snapShot();
      }
    }
    function loop(t) {
      if (destroyed) return;
      var dt = Math.min(0.033, (t - lastT) / 1000 || 0.016);
      lastT = t;
      if (!paused) update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function aimAt(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var x = (clientX - rect.left) / rect.width * W;
      var y = (clientY - rect.top) / rect.height * H;
      angle = Math.atan2(y - LAUNCH.y, x - LAUNCH.x);
      angle = Math.max(-Math.PI + 0.28, Math.min(-0.28, angle));
    }
    function onMove(e) { aimAt(e.clientX, e.clientY); }
    function onDown(e) { aimAt(e.clientX, e.clientY); }
    function onUp(e) { aimAt(e.clientX, e.clientY); shoot(); }
    function onKey(e) {
      if (e.key === 'ArrowLeft') { angle = Math.max(-Math.PI + 0.28, angle - 0.06); e.preventDefault(); }
      if (e.key === 'ArrowRight') { angle = Math.min(-0.28, angle + 0.06); e.preventDefault(); }
      if (e.key === ' ' || e.key === 'ArrowUp') { shoot(); e.preventDefault(); }
    }
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    document.addEventListener('keydown', onKey);

    function reset() {
      grid = {}; score = 0; shots = 0; sinceDrop = 0; offsetY = 0;
      shot = null; particles = []; falling = [];
      paused = false; over = false; angle = -Math.PI / 2;
      for (var r = 0; r < startRows; r++) {
        for (var c = 0; c < colsInRow(r); c++) {
          grid[key(r, c)] = Math.floor(api.rand(0, nColors)) % nColors;
        }
      }
      current = pickColor(); next = pickColor();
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
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      document.removeEventListener('keydown', onKey);
      el.innerHTML = '';
    };
  };
})();
