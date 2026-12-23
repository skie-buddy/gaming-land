window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['golf'] = function (el, api) {
  'use strict';
  var W = 720, H = 480;
  var diff = api.difficulty || 'normal';
  var powerMul = diff === 'easy' ? 1.15 : diff === 'hard' ? 0.9 : 1;
  // rects: x,y,w,h walls · circles: x,y,r (trees/bumpers) · sand: x,y,w,h
  var HOLES = [
    { par: 2, tee: [80, 240], cup: [640, 240], rects: [], circles: [[360, 150, 26], [360, 330, 26]], sand: [] },
    { par: 3, tee: [80, 400], cup: [640, 90], rects: [[300, 180, 26, 220]], circles: [[520, 330, 30]], sand: [[430, 60, 110, 70]] },
    { par: 3, tee: [80, 90], cup: [640, 400], rects: [[220, 0, 26, 300], [470, 180, 26, 300]], circles: [], sand: [[320, 330, 120, 80]] },
    { par: 4, tee: [70, 240], cup: [650, 240], rects: [[240, 120, 180, 24], [300, 336, 180, 24]], circles: [[360, 240, 34]], sand: [[90, 60, 120, 70], [510, 350, 120, 70]] },
    { par: 3, tee: [90, 420], cup: [630, 70], rects: [[180, 240, 300, 24], [420, 90, 24, 180]], circles: [[250, 120, 28], [560, 360, 28]], sand: [[470, 40, 90, 60]] },
    { par: 4, tee: [70, 70], cup: [650, 410], rects: [[200, 140, 24, 240], [360, 0, 24, 300], [500, 200, 24, 240]], circles: [[290, 400, 26]], sand: [[560, 60, 110, 80]] }
  ];
  el.innerHTML =
    '<div style="font-family:system-ui,sans-serif;color:#e8f5e9;max-width:720px;margin:0 auto">' +
    '<div id="gf-hud" style="font-weight:700;font-size:15px;margin-bottom:8px;text-align:center"></div>' +
    '<canvas id="gf-cv" width="' + W + '" height="' + H + '" style="width:100%;height:auto;display:block;border-radius:14px;touch-action:none;cursor:crosshair;background:#43a047"></canvas>' +
    '<div id="gf-msg" style="text-align:center;min-height:22px;margin-top:6px;font-size:14px">🎯 Drag back from the ball to aim, release to putt!</div></div>';
  var cv = el.querySelector('#gf-cv'), ctx = cv.getContext('2d');
  var hud = el.querySelector('#gf-hud'), msg = el.querySelector('#gf-msg');
  var holeIdx, strokes, total, ball, aiming, aimPt, paused, over, raf, last, sinkT, banner;

  function hole() { return HOLES[holeIdx]; }
  function resetHole() {
    ball = { x: hole().tee[0], y: hole().tee[1], vx: 0, vy: 0, r: 10, sunk: false };
    strokes = 0; aiming = false; aimPt = null; sinkT = 0;
  }
  function reset() {
    holeIdx = 0; total = 0; paused = false; over = false; banner = '';
    resetHole(); api.setScore(0); updateHud();
    msg.textContent = '🎯 Drag back from the ball to aim, release to putt!';
  }
  function parTotal() { return HOLES.reduce(function (s, h) { return s + h.par; }, 0); }
  function scoreNow() { return Math.max(0, 1000 - total * 25 - holeIdx * 10); }
  function updateHud() {
    hud.textContent = '⛳ Hole ' + (holeIdx + 1) + '/' + HOLES.length + ' · Par ' + hole().par +
      ' · Strokes ' + strokes + ' · Total ' + total + ' (course par ' + parTotal() + ')';
    api.setInfo('Mini Golf · Hole ' + (holeIdx + 1) + ' · Strokes ' + strokes + '/' + hole().par);
  }
  function pos(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function ballStill() { return Math.hypot(ball.vx, ball.vy) < 1 && !ball.sunk; }
  function onDown(e) {
    if (paused || over || !ballStill()) return;
    e.preventDefault(); aiming = true; aimPt = pos(e);
  }
  function onMove(e) { if (aiming) aimPt = pos(e); }
  function onUp(e) {
    if (!aiming) return;
    aiming = false;
    var p = pos(e), dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy);
    if (d < 12) { aimPt = null; return; }
    var power = Math.min(d, 240) * 3.4 * powerMul;
    ball.vx = dx / d * power; ball.vy = dy / d * power;
    strokes++; total++; aimPt = null;
    api.beep(520 + power * 0.5, 0.07); updateHud();
    msg.textContent = power > 650 ? '💥 Big drive!' : power > 380 ? '🏌️ Nice stroke!' : '🐢 Gentle tap…';
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  function inSand(x, y) {
    return hole().sand.some(function (s) { return x > s[0] && x < s[0] + s[2] && y > s[1] && y < s[1] + s[3]; });
  }
  function collideRect(r) {
    var nx = Math.max(r[0], Math.min(ball.x, r[0] + r[2]));
    var ny = Math.max(r[1], Math.min(ball.y, r[1] + r[3]));
    var dx = ball.x - nx, dy = ball.y - ny, d = Math.hypot(dx, dy);
    if (d < ball.r) {
      if (d < 0.01) { ball.y = r[1] - ball.r; ball.vy = -Math.abs(ball.vy) * 0.75; return; }
      var ux = dx / d, uy = dy / d;
      ball.x = nx + ux * ball.r; ball.y = ny + uy * ball.r;
      var dot = ball.vx * ux + ball.vy * uy;
      if (dot < 0) { ball.vx -= 2 * dot * ux; ball.vy -= 2 * dot * uy; ball.vx *= 0.78; ball.vy *= 0.78; api.beep(300, 0.04); }
    }
  }
  function step(dt) {
    if (ball.sunk) {
      sinkT += dt;
      if (sinkT > 1.3) nextHole();
      return;
    }
    var sp = Math.hypot(ball.vx, ball.vy);
    if (sp > 0) {
      var steps = Math.max(1, Math.ceil(sp * dt / 6)), sdt = dt / steps;
      for (var i = 0; i < steps; i++) {
        ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;
        if (ball.x < ball.r + 6) { ball.x = ball.r + 6; ball.vx = Math.abs(ball.vx) * 0.8; }
        if (ball.x > W - ball.r - 6) { ball.x = W - ball.r - 6; ball.vx = -Math.abs(ball.vx) * 0.8; }
        if (ball.y < ball.r + 6) { ball.y = ball.r + 6; ball.vy = Math.abs(ball.vy) * 0.8; }
        if (ball.y > H - ball.r - 6) { ball.y = H - ball.r - 6; ball.vy = -Math.abs(ball.vy) * 0.8; }
        hole().rects.forEach(collideRect);
        hole().circles.forEach(function (c) {
          var dx = ball.x - c[0], dy = ball.y - c[1], d = Math.hypot(dx, dy), min = c[2] + ball.r;
          if (d < min && d > 0.01) {
            var ux = dx / d, uy = dy / d;
            ball.x = c[0] + ux * min; ball.y = c[1] + uy * min;
            var dot = ball.vx * ux + ball.vy * uy;
            if (dot < 0) { ball.vx -= 2 * dot * ux; ball.vy -= 2 * dot * uy; ball.vx *= 0.82; ball.vy *= 0.82; api.beep(360, 0.04); }
          }
        });
        // Cup capture: gentle balls drop, fast balls lip out
        var cd = Math.hypot(ball.x - hole().cup[0], ball.y - hole().cup[1]);
        var speed = Math.hypot(ball.vx, ball.vy);
        if (cd < 13 && speed < 300) { sink(); return; }
        if (cd < 20 && speed >= 300) { ball.vx *= 0.92; ball.vy *= 0.92; }
      }
      var fr = inSand(ball.x, ball.y) ? 3.4 : 1.05;
      var decay = Math.exp(-fr * dt);
      ball.vx *= decay; ball.vy *= decay;
      if (Math.hypot(ball.vx, ball.vy) < 9) {
        ball.vx = 0; ball.vy = 0;
        if (inSand(ball.x, ball.y)) msg.textContent = '🏖️ In the sand! Drag further for extra power.';
        else if (!ball.sunk) msg.textContent = '🎯 Drag back from the ball to aim, release to putt!';
      }
    }
  }
  function sink() {
    ball.sunk = true; ball.vx = ball.vy = 0; sinkT = 0;
    var d = strokes - hole().par;
    banner = strokes === 1 ? '🌟 HOLE IN ONE!' : d <= -2 ? '🦅 Eagle!' : d === -1 ? '🐦 Birdie!' :
             d === 0 ? '⛳ Par!' : d === 1 ? 'Bogey' : '+' + d + ' over par';
    msg.textContent = banner + ' Hole ' + (holeIdx + 1) + ' done in ' + strokes + '.';
    api.setScore(scoreNow()); api.beep(880, 0.15); setTimeout(function () { api.beep(1320, 0.18); }, 140);
    updateHud();
  }
  function nextHole() {
    if (holeIdx >= HOLES.length - 1) {
      over = true;
      var d = total - parTotal();
      var verdict = d < 0 ? '🏆 Under par — champion!' : d === 0 ? '⛳ Exactly par — pro stuff!' : '🌱 ' + d + ' over par — keep practising!';
      api.setScore(scoreNow());
      api.end(scoreNow(), verdict + ' You finished ' + HOLES.length + ' holes in ' + total + ' strokes (par ' + parTotal() + ').');
      return;
    }
    holeIdx++; banner = ''; resetHole(); updateHud();
    msg.textContent = '⛳ Hole ' + (holeIdx + 1) + ' — par ' + hole().par + '. Drag back and release!';
  }
  function draw() {
    for (var i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#43a047' : '#4caf50'; ctx.fillRect(i * 60, 0, 60, H); }
    ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, W - 12, H - 12);
    hole().sand.forEach(function (s) {
      ctx.fillStyle = '#e8d29a'; ctx.beginPath();
      ctx.ellipse(s[0] + s[2] / 2, s[1] + s[3] / 2, s[2] / 2, s[3] / 2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(160,130,70,.5)';
      for (var k = 0; k < 8; k++) { ctx.beginPath(); ctx.arc(s[0] + 14 + (k * 37) % Math.max(20, s[2] - 24), s[1] + 12 + (k * 23) % Math.max(16, s[3] - 20), 2.5, 0, 7); ctx.fill(); }
    });
    hole().rects.forEach(function (r) {
      ctx.fillStyle = '#6d4c41'; ctx.fillRect(r[0], r[1], r[2], r[3]);
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(r[0], r[1], r[2], 6);
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    hole().circles.forEach(function (c) {
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.arc(c[0] + 4, c[1] + 6, c[2], 0, 7); ctx.fill();
      ctx.font = (c[2] * 1.9) + 'px serif'; ctx.fillText('🌳', c[0], c[1]);
    });
    // tee + cup + flag
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(hole().tee[0], hole().tee[1], 14, 0, 7); ctx.fill();
    ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(hole().cup[0], hole().cup[1], 12, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(hole().cup[0], hole().cup[1]); ctx.lineTo(hole().cup[0], hole().cup[1] - 46); ctx.stroke();
    ctx.fillStyle = '#e53935'; ctx.beginPath();
    ctx.moveTo(hole().cup[0], hole().cup[1] - 46); ctx.lineTo(hole().cup[0] + 26, hole().cup[1] - 38);
    ctx.lineTo(hole().cup[0], hole().cup[1] - 30); ctx.fill();
    // aim arrow + power
    if (aiming && aimPt && ballStill()) {
      var dx = ball.x - aimPt.x, dy = ball.y - aimPt.y, d = Math.hypot(dx, dy);
      if (d > 12) {
        var len = Math.min(d, 240), ux = dx / d, uy = dy / d;
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4; ctx.setLineDash([8, 7]);
        ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(ball.x + ux * len * 0.9, ball.y + uy * len * 0.9); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(ball.x - 45, ball.y - 42, 90, 10);
        ctx.fillStyle = len > 190 ? '#ef5350' : len > 120 ? '#ffb300' : '#8bc34a';
        ctx.fillRect(ball.x - 45, ball.y - 42, 90 * len / 240, 10);
      }
    }
    if (!ball.sunk) {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(ball.x + 3, ball.y + 6, 10, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(ball.x - 3, ball.y - 3, 3, 0, 7); ctx.fill();
    } else {
      ctx.font = '44px serif'; ctx.fillText('🎉', hole().cup[0], hole().cup[1] - 8);
    }
    if (banner && ball.sunk) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, H / 2 - 46, W, 92);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 42px system-ui'; ctx.fillText(banner, W / 2, H / 2);
    }
    if (paused) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui'; ctx.fillText('⏸ Paused', W / 2, H / 2); }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.04, (ts - last) / 1000 || 0.016); last = ts;
    if (!paused && !over) step(dt);
    draw();
  }
  reset();
  last = performance.now(); raf = requestAnimationFrame(loop);
  if (api.onPause) api.onPause(function () { paused = true; aiming = false; });
  if (api.onResume) api.onResume(function () { paused = false; last = performance.now(); });
  if (api.onRestart) api.onRestart(function () { reset(); });
  return function cleanup() {
    cancelAnimationFrame(raf);
    cv.removeEventListener('pointerdown', onDown);
    cv.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    el.innerHTML = '';
  };
};
