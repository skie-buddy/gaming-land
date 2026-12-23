window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['stack'] = function (el, api) {
  'use strict';
  var W = 720, H = 520, BH = 34;
  var diff = api.difficulty || 'normal';
  var baseSpeed = diff === 'easy' ? 190 : diff === 'hard' ? 330 : 255;
  var startW = diff === 'easy' ? 300 : diff === 'hard' ? 220 : 260;
  var COLORS = ['#ef5350','#ff9800','#ffee58','#66bb6a','#26a69a','#42a5f5','#7e57c2','#ec407a','#8d6e63','#78909c'];
  el.innerHTML =
    '<div style="font-family:system-ui,sans-serif;color:#eceff1;max-width:720px;margin:0 auto">' +
    '<div id="st-hud" style="font-weight:800;font-size:17px;margin-bottom:8px;text-align:center"></div>' +
    '<canvas id="st-cv" width="' + W + '" height="' + H + '" tabindex="0" style="width:100%;height:auto;display:block;border-radius:14px;touch-action:none;cursor:pointer;outline:none;background:linear-gradient(#1a237e,#4a148c)"></canvas>' +
    '<div id="st-msg" style="text-align:center;min-height:22px;margin-top:6px;font-size:14px">👆 Tap / click / press Space to drop the block. Overhang gets sliced off!</div></div>';
  var cv = el.querySelector('#st-cv'), ctx = cv.getContext('2d');
  var hud = el.querySelector('#st-hud'), msg = el.querySelector('#st-msg');
  var blocks, moving, falling, score, height, combo, paused, over, raf, last, camY, flash;

  function colorFor(i) { return COLORS[i % COLORS.length]; }
  function newMoving() {
    var top = blocks[blocks.length - 1];
    var fromLeft = height % 2 === 0;
    moving = { x: fromLeft ? -top.w : W, w: top.w, dir: fromLeft ? 1 : -1,
               speed: baseSpeed + height * 9, color: colorFor(height) };
  }
  function reset() {
    blocks = [{ x: W / 2 - startW / 2, w: startW, color: colorFor(0) }];
    falling = []; score = 0; height = 0; combo = 0;
    paused = false; over = false; camY = 0; flash = 0;
    newMoving(); api.setScore(0); updateHud();
    msg.textContent = '👆 Tap / click / press Space to drop the block. Overhang gets sliced off!';
  }
  function updateHud() {
    hud.textContent = '🏗️ Height ' + height + '   ⭐ ' + score + (combo > 1 ? '   🔥 Perfect x' + combo : '');
    api.setInfo('Stack Tower · Height ' + height + ' · Score ' + score);
  }
  function drop() {
    if (paused || over || !moving) return;
    var top = blocks[blocks.length - 1];
    var left = Math.max(moving.x, top.x);
    var right = Math.min(moving.x + moving.w, top.x + top.w);
    var overlap = right - left;
    if (overlap <= 0) {
      falling.push({ x: moving.x, y: blockY(height + 1), w: moving.w, color: moving.color, vy: 60, rot: 0, vr: moving.dir * 2.2 });
      moving = null; over = true;
      api.beep(150, 0.35);
      msg.textContent = '💥 Missed! The tower stands ' + height + ' blocks tall.';
      api.end(score, '🏗️ Tower complete at ' + height + ' blocks! Score ' + score + (height >= 20 ? ' — sky-high! 🌆' : height >= 10 ? ' — great stacking!' : ' — tap Restart to go taller!'));
      updateHud(); return;
    }
    var perfect = Math.abs(moving.x - top.x) <= 7;
    if (perfect) {
      combo++;
      var grow = combo >= 3 ? Math.min(18, (startW - top.w) / 2) : 0;
      var nw = Math.min(startW, top.w + grow * 2);
      blocks.push({ x: top.x - (nw - top.w) / 2, w: nw, color: moving.color });
      score += 30 + combo * 10; flash = 0.35;
      msg.textContent = combo >= 3 ? '🌟 PERFECT x' + combo + ' — block grows back!' : '✨ Perfect drop! x' + combo;
      api.beep(880 + combo * 90, 0.12);
    } else {
      combo = 0;
      // sliced-off overhang tumbles away
      if (moving.x < top.x) falling.push({ x: moving.x, y: blockY(height + 1), w: top.x - moving.x, color: moving.color, vy: 40, rot: 0, vr: -2.4 });
      if (moving.x + moving.w > top.x + top.w) falling.push({ x: top.x + top.w, y: blockY(height + 1), w: moving.x + moving.w - (top.x + top.w), color: moving.color, vy: 40, rot: 0, vr: 2.4 });
      blocks.push({ x: left, w: overlap, color: moving.color });
      score += 10 + Math.round(overlap / 12);
      msg.textContent = overlap < 45 ? '😬 So narrow! Careful…' : '🧱 Landed! Height ' + (height + 1) + '.';
      api.beep(520, 0.07);
    }
    height++;
    api.setScore(score); updateHud();
    newMoving();
  }
  function onTap(e) { e.preventDefault(); cv.focus(); drop(); }
  function onKey(e) {
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') { e.preventDefault(); drop(); }
  }
  cv.addEventListener('pointerdown', onTap);
  window.addEventListener('keydown', onKey);

  function blockY(level) { return H - 56 - level * BH + camY; }
  function step(dt) {
    if (moving && !over) {
      moving.x += moving.dir * moving.speed * dt;
      if (moving.x + moving.w > W + 10) { moving.x = W + 10 - moving.w; moving.dir = -1; }
      if (moving.x < -10) { moving.x = -10; moving.dir = 1; }
    }
    falling.forEach(function (f) { f.vy += 900 * dt; f.y += f.vy * dt; f.rot += f.vr * dt; });
    falling = falling.filter(function (f) { return f.y < H + 160; });
    var targetCam = Math.max(0, (height + 2) * BH - (H - 190));
    camY += (targetCam - camY) * Math.min(1, dt * 5);
    if (flash > 0) flash -= dt;
  }
  function drawBlock(x, y, w, color, ghost) {
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.35;
    ctx.fillStyle = color;
    ctx.beginPath();
    var r = Math.min(8, w / 3);
    ctx.roundRect(x, y, w, BH - 3, r); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 4, y + 3, Math.max(0, w - 8), 7);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + 4, y + BH - 12, Math.max(0, w - 8), 6);
    ctx.restore();
  }
  function draw() {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1a237e'); grad.addColorStop(0.65, '#4a148c'); grad.addColorStop(1, '#880e4f');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // stars + moon (parallax-ish, fixed pattern)
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (var i = 0; i < 70; i++) {
      var sx = (i * 97) % W, sy = ((i * 61) % H + camY * 0.25) % H;
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 2.2 : 1.2, 0, 7); ctx.fill();
    }
    ctx.font = '46px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🌙', W - 64, 58);
    // ground
    var gy = H - 52 + camY;
    if (gy < H + 60) {
      ctx.fillStyle = '#263238'; ctx.fillRect(0, gy + BH - 3, W, H - gy);
      ctx.fillStyle = '#37474f'; ctx.fillRect(0, gy + BH - 3, W, 8);
    }
    blocks.forEach(function (b, idx) {
      var y = blockY(idx);
      if (y > -BH && y < H + BH) drawBlock(b.x, y, b.w, b.color, false);
    });
    // guide lines from tower top
    if (moving && !over) {
      var top = blocks[blocks.length - 1];
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 2;
      [top.x, top.x + top.w].forEach(function (gx) {
        ctx.beginPath(); ctx.moveTo(gx, blockY(height + 1) - 6); ctx.lineTo(gx, blockY(height) + BH); ctx.stroke();
      });
      ctx.setLineDash([]);
      drawBlock(moving.x, blockY(height + 1), moving.w, moving.color, false);
      ctx.font = '22px serif';
      ctx.fillText('🏗️', moving.x + moving.w / 2, blockY(height + 1) - 22);
    }
    falling.forEach(function (f) {
      ctx.save(); ctx.translate(f.x + f.w / 2, f.y + BH / 2); ctx.rotate(f.rot);
      ctx.translate(-f.w / 2, -BH / 2); drawBlock(0, 0, f.w, f.color, false); ctx.restore();
    });
    if (flash > 0) { ctx.fillStyle = 'rgba(255,241,118,' + (flash * 0.5) + ')'; ctx.fillRect(0, 0, W, H); }
    if (height > 0 && !over) {
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = 'bold 15px system-ui';
      ctx.fillText(height + (height === 1 ? ' block' : ' blocks'), 62, 30);
    }
    if (paused) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui'; ctx.fillText('⏸ Paused', W / 2, H / 2); }
    if (over) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, 110); ctx.fillStyle = '#fff'; ctx.font = 'bold 36px system-ui'; ctx.fillText('🏗️ ' + height + ' blocks tall!', W / 2, 56); }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.04, (ts - last) / 1000 || 0.016); last = ts;
    if (!paused) step(dt);
    draw();
  }
  reset();
  last = performance.now(); raf = requestAnimationFrame(loop);
  if (api.onPause) api.onPause(function () { paused = true; });
  if (api.onResume) api.onResume(function () { paused = false; last = performance.now(); });
  if (api.onRestart) api.onRestart(function () { reset(); });
  return function cleanup() {
    cancelAnimationFrame(raf);
    cv.removeEventListener('pointerdown', onTap);
    window.removeEventListener('keydown', onKey);
    el.innerHTML = '';
  };
};
