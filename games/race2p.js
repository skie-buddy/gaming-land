/* Gaming Land — shared 2-player racing engine.
   Registers: split-race, mini-champ, formula-battle, moto-duel,
              traffic-challenge, drift-battle, crazy-kart
   Controls: P1 WASD steer/gas/brake + F boost/item, G handbrake/drift, R reset.
             P2 Arrows + Numpad1/2/3 (Comma/Period/Slash always work as fallback).
   Original canvas art, no external assets. Pure logic in GL_LOGIC.race. */
(function () {
  var root = (typeof window !== 'undefined') ? window : globalThis;
  root.GL_GAMES = root.GL_GAMES || {};
  root.GL_LOGIC = root.GL_LOGIC || {};
  /* ---------------- pure logic (node-testable) ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angleDiff(a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  // Closed Catmull-Rom sampling of control points -> evenly-ish spaced centreline.
  function sampleTrack(points, per) {
    per = per || 24; var out = [], n = points.length, i, j, t;
    for (i = 0; i < n; i++) {
      var p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
      for (j = 0; j < per; j++) {
        t = j / per; var t2 = t * t, t3 = t2 * t; out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        }); } } for (i = 0; i < out.length; i++) {
      var q = out[(i + 1) % out.length];
      out[i].ang = Math.atan2(q.y - out[i].y, q.x - out[i].x);
    } return out; }
  // Signed step along the loop from prevIdx to newIdx (handles start-line wrap).
  function progressDelta(prevIdx, newIdx, total) {
    var d = newIdx - prevIdx; if (d > total / 2) d -= total;
    if (d < -total / 2) d += total; return d; }
  function lapFromProgress(progress, total, laps) {
    return clamp(Math.floor(progress / total) + 1, 1, laps); }
  function isFinished(progress, total, laps) { return progress >= total * laps; }
  // Rank racer indices by progress (finished racers keep their finish order first).
  function ranking(racers) {
    return racers.map(function (r, i) { return i; }).sort(function (a, b) {
      var ra = racers[a], rb = racers[b];
      if (ra.finished && rb.finished) return ra.finishOrder - rb.finishOrder;
      if (ra.finished) return -1; if (rb.finished) return 1;
      return rb.progress - ra.progress; }); }
  function driftPoints(speed, slip, dt) {
    if (speed < 3.2 || slip < 0.14) return 0;
    return speed * slip * 1.7 * dt; }
  function seriesPoints(position) { return [10, 6, 4, 2, 1][position - 1] || 1; }
  function nearestInWindow(samples, x, y, around, windowSize) {
    var n = samples.length, best = around, bestD = Infinity, k, idx, dx, dy, d;
    for (k = -windowSize; k <= windowSize; k++) {
      idx = ((around + k) % n + n) % n;
      dx = samples[idx].x - x; dy = samples[idx].y - y; d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = idx; } }
    return { index: best, dist: Math.sqrt(bestD) };
  } root.GL_LOGIC.race = {
    clamp: clamp, angleDiff: angleDiff, sampleTrack: sampleTrack,
    progressDelta: progressDelta, lapFromProgress: lapFromProgress,
    isFinished: isFinished, ranking: ranking, driftPoints: driftPoints,
    seriesPoints: seriesPoints, nearestInWindow: nearestInWindow
  };
  /* ---------------- variant definitions ---------------- */
  function P(list) { return list.map(function (p) { return { x: p[0], y: p[1] }; }); }
  var TRACKS = {
    oval:   P([[300,200],[800,120],[1300,200],[1450,600],[1300,1000],[800,1080],[300,1000],[150,600]]),
    city:   P([[250,250],[750,180],[1250,300],[1350,650],[1050,800],[1150,1050],[600,1100],[300,900],[450,620],[200,480]]),
    kidney: P([[350,300],[800,150],[1250,350],[1150,700],[1350,950],[850,1080],[400,950],[250,650],[500,520],[280,430]]),
    hairpin:P([[250,350],[700,200],[1250,250],[1420,520],[1150,650],[1350,900],[900,1080],[350,1000],[180,700],[420,560]]),
    circuit:P([[200,500],[500,180],[1000,150],[1400,400],[1300,750],[1450,1000],[900,1120],[450,950],[650,700],[300,820]]),
    twisty: P([[300,250],[650,450],[950,200],[1300,400],[1150,700],[1400,950],[950,1100],[550,900],[250,1050],[200,650],[480,520]]),
    highway:P([[250,300],[800,180],[1350,300],[1450,700],[1200,1050],[500,1100],[180,850],[220,520]]),
    donut:  P([[400,250],[900,150],[1300,400],[1250,850],[850,1080],[350,950],[200,600]]),
    kart:   P([[300,350],[600,150],[950,350],[1300,200],[1400,650],[1100,900],[1300,1080],[700,1050],[400,850],[180,650],[420,560]])
  }; var THEMES = {
    city:   { ground:'#3f4756', ground2:'#343b49', road:'#4b5563', edge:'#e5e7eb', decor:'building', sky:'#1e293b' },
    forest: { ground:'#2f7d3a', ground2:'#276b31', road:'#57534e', edge:'#f8fafc', decor:'tree', sky:'#14532d' },
    desert: { ground:'#d9a45b', ground2:'#c89248', road:'#6b5d4f', edge:'#fff7ed', decor:'cactus', sky:'#92400e' },
    night:  { ground:'#171233', ground2:'#120d29', road:'#2e2a4a', edge:'#22d3ee', decor:'lamp', sky:'#0b0721' },
    sunset: { ground:'#7c4a2d', ground2:'#6d3f25', road:'#4a3f3a', edge:'#fde68a', decor:'tree', sky:'#7c2d12' },
    snow:   { ground:'#dbeafe', ground2:'#bfdbfe', road:'#64748b', edge:'#ffffff', decor:'pine', sky:'#1e3a5f' },
    candy:  { ground:'#86c06c', ground2:'#74ab5c', road:'#8b6f5a', edge:'#fda4af', decor:'lollipop', sky:'#831843' }
  }; var VARIANTS = {
    'split-race':        { title:'Split Race', emoji:'🏁', laps:3, track:'city', theme:'city', vehicle:'car', roadW:118, ai:3,
                           stats:{speed:1.0, accel:1.0, grip:1.0}, objective:'First to finish 3 laps wins!' },
    'mini-champ':        { title:'Mini Champ', emoji:'🏆', laps:2, series:['oval','kidney','hairpin'], themes:['forest','desert','snow'],
                           theme:'forest', vehicle:'car', roadW:112, ai:3, stats:{speed:0.97, accel:1.05, grip:1.05},
                           objective:'3-track championship — most points (10/6/4/2) wins!' },
    'formula-battle':    { title:'Formula Battle', emoji:'🏎️', laps:3, track:'circuit', theme:'night', vehicle:'formula', roadW:108, ai:3, pads:true,
                           stats:{speed:1.22, accel:1.15, grip:0.82}, objective:'Blistering speed, low grip — hit ⚡ pads, 3 laps!' },
    'moto-duel':         { title:'Moto Duel', emoji:'🏍️', laps:3, track:'twisty', theme:'sunset', vehicle:'moto', roadW:88, ai:2,
                           stats:{speed:1.05, accel:1.3, grip:1.15}, objective:'Lean through the twisties — first over 3 laps!' },
    'traffic-challenge': { title:'Traffic Challenge', emoji:'🚦', laps:2, track:'highway', theme:'city', vehicle:'car', roadW:132, ai:2, traffic:7,
                           stats:{speed:1.0, accel:1.0, grip:1.0}, objective:'Weave through traffic — crashes cost speed. 2 laps!' },
    'drift-battle':      { title:'Drift Battle', emoji:'💨', laps:99, track:'donut', theme:'night', vehicle:'car', roadW:150, ai:1, driftTarget:2000,
                           stats:{speed:1.02, accel:1.1, grip:0.6}, objective:'Hold G / Numpad2 to slide — first to 2000 drift points!' },
    'crazy-kart':        { title:'Crazy Kart', emoji:'🛒', laps:3, track:'kart', theme:'candy', vehicle:'kart', roadW:124, ai:3, items:true, pads:true,
                           stats:{speed:0.92, accel:1.2, grip:1.1}, objective:'Grab ? boxes, use items with F / Numpad1 — 3 laps!' }
  };
  var CAR_COLORS = ['#ef4444', '#3b82f6', '#f59e0b', '#a855f7', '#22c55e'];
  var AI_NAMES = ['Turbo AI', 'Vex AI', 'Nitro AI', 'Drift AI'];
  var DEFAULT_KEYS = {
    p1: { up:'KeyW', left:'KeyA', down:'KeyS', right:'KeyD', a:'KeyF', b:'KeyG', c:'KeyR' },
    p2: { up:'ArrowUp', left:'ArrowLeft', down:'ArrowDown', right:'ArrowRight', a:'Numpad1', b:'Numpad2', c:'Numpad3' }
  }; function keyLabel(code) {
    var map = { ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→', Comma:',', Period:'.', Slash:'/', Space:'Space' };
    if (map[code]) return map[code];
    return String(code).replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num');
  } function makeGame(id) { var cfg = VARIANTS[id];
    return function (el, api) { var twoP = api.mode === '2p';
      var diff = api.difficulty || 'normal';
      var aiSpeed = diff === 'easy' ? 0.9 : diff === 'hard' ? 1.06 : 0.985;
      var name1 = (api.names && api.names[0]) || 'Player 1';
      var name2 = (api.names && api.names[1]) || 'Player 2';
      var keys = { p1: {}, p2: {} }, k;
      for (k in DEFAULT_KEYS.p1) keys.p1[k] = (api.keys && api.keys.p1 && api.keys.p1[k]) || DEFAULT_KEYS.p1[k];
      for (k in DEFAULT_KEYS.p2) keys.p2[k] = (api.keys && api.keys.p2 && api.keys.p2[k]) || DEFAULT_KEYS.p2[k];
      el.innerHTML = ''; var wrap = document.createElement('div');
      wrap.style.cssText = 'width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
      var canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 480;
      canvas.style.cssText = 'width:100%;height:auto;display:block;border-radius:14px;background:#111;box-shadow:0 8px 30px rgba(0,0,0,.45)';
      wrap.appendChild(canvas);
      var legend = document.createElement('div');
      legend.style.cssText = 'margin-top:8px;font-size:13px;line-height:1.5;color:#cbd5e1;text-align:center';
      var actionA = cfg.items ? 'use item' : 'nitro boost';
      legend.textContent = cfg.emoji + ' ' + name1 + ': ' + keyLabel(keys.p1.up) + keyLabel(keys.p1.left) + keyLabel(keys.p1.down) + keyLabel(keys.p1.right) +
        ' drive · ' + keyLabel(keys.p1.a) + ' ' + actionA + ' · ' + keyLabel(keys.p1.b) + ' handbrake/drift · ' + keyLabel(keys.p1.c) + ' reset to track' +
        (twoP ? '   |   ' + name2 + ': Arrows drive · ' + keyLabel(keys.p2.a) + '/' + keyLabel(keys.p2.b) + '/' + keyLabel(keys.p2.c) +
          ' or , . / for boost/drift/reset' : '   |   Touch buttons below work too');
      wrap.appendChild(legend);
      var controls = document.createElement('div');
      controls.style.cssText = 'display:flex;gap:6px;margin-top:8px';
      wrap.appendChild(controls); el.appendChild(wrap);
      var ctx = canvas.getContext('2d'), W = 720, H = 480;
      var pressed = {}, touch = {}, raf = 0, paused = false, last = 0, frame = 0;
      var samples, sampleSpacing, decor, pads, itemBoxes, bananas, traffic, racers, particles;
      var state, stateT, raceTime, trackIndex, seriesScore, finishCount, banner, lastCount, over, theme;
      function touchBtn(label, flag) {
        var b = document.createElement('button'); b.textContent = label;
        b.style.cssText = 'flex:1;padding:14px 0;font-size:15px;font-weight:800;border:0;border-radius:12px;background:#1e293b;color:#fff;cursor:pointer;touch-action:none';
        var on = function (e) { e.preventDefault(); touch[flag] = true; };
        var off = function (e) { e.preventDefault(); touch[flag] = false; };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
        b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
        controls.appendChild(b); return b; } if (!twoP) {
        touchBtn('◀', 'left'); touchBtn('▶', 'right'); touchBtn('▼ Brake', 'down');
        touchBtn('▲ Gas', 'up'); touchBtn(cfg.items ? '🎁 Item' : '🔥 Boost', 'a'); touchBtn('💨 Drift', 'b');
      }
      function seededRand(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
      function buildTrack(idx) {
        var trackName = cfg.series ? cfg.series[idx] : cfg.track;
        theme = THEMES[cfg.series ? cfg.themes[idx] : cfg.theme];
        samples = sampleTrack(TRACKS[trackName], 36);
        sampleSpacing = 0;
        for (var si = 0; si < samples.length; si++) { var sq = samples[(si + 1) % samples.length]; sampleSpacing += Math.hypot(sq.x - samples[si].x, sq.y - samples[si].y); }
        sampleSpacing /= samples.length;
        var rnd = seededRand(1234 + idx * 777 + id.length * 131), i, j;
        decor = [];
        for (i = 0; i < 90 && decor.length < 46; i++) {
          var x = 60 + rnd() * 1480, y = 60 + rnd() * 1080, ok = true;
          for (j = 0; j < samples.length; j += 6) {
            var dx = samples[j].x - x, dy = samples[j].y - y;
            if (dx * dx + dy * dy < (cfg.roadW / 2 + 55) * (cfg.roadW / 2 + 55)) { ok = false; break; }
          }
          if (ok) decor.push({ x: x, y: y, s: 0.7 + rnd() * 0.9, v: rnd() });
        } pads = []; itemBoxes = []; bananas = [];
        if (cfg.pads) for (i = 0; i < 5; i++) pads.push({ idx: Math.floor(samples.length * (i + 0.5) / 5), off: (i % 2 ? 1 : -1) * cfg.roadW * 0.22 });
        if (cfg.items) for (i = 0; i < 8; i++) itemBoxes.push({ idx: Math.floor(samples.length * i / 8) + 12, off: (i % 3 - 1) * cfg.roadW * 0.28, taken: 0 });
        traffic = [];
        if (cfg.traffic) for (i = 0; i < cfg.traffic; i++) {
          traffic.push({ s: samples.length * (i + 0.6) / cfg.traffic, off: (i % 2 ? 1 : -1) * cfg.roadW * 0.26,
                         speed: 0.55 + (i % 3) * 0.16, color: ['#94a3b8', '#facc15', '#38bdf8', '#fb7185'][i % 4] });
        } } function pointAt(idxFloat, off) {
        var n = samples.length, i = ((Math.floor(idxFloat) % n) + n) % n, s = samples[i];
        return { x: s.x - Math.sin(s.ang) * off, y: s.y + Math.cos(s.ang) * off, ang: s.ang };
      } function makeRacer(name, color, human, slot) {
        var startIdx = -8 - Math.floor(slot / 2) * 9, off = (slot % 2 ? 1 : -1) * cfg.roadW * 0.24;
        var p = pointAt(startIdx, off);
        return { name: name, color: color, human: human, x: p.x, y: p.y, ang: p.ang, vx: 0, vy: 0,
                 idx: ((startIdx % samples.length) + samples.length) % samples.length,
                 progress: startIdx, steer: 0, nitro: 60, boostT: 0, spinT: 0, shieldT: 0, starT: 0,
                 item: null, driftScore: 0, drifting: false, offroad: false, finished: false, finishOrder: 0,
                 lane: off, aiOffset: off, mistakeT: 0, itemT: 0, lapStart: 0, bestLap: 0, speed: 0, wrongWay: false };
      } function setupRace() { buildTrack(trackIndex);
        racers = [makeRacer(name1, CAR_COLORS[0], 1, 0)];
        if (twoP) racers.push(makeRacer(name2, CAR_COLORS[1], 2, 1));
        else for (var i = 0; i < cfg.ai; i++) racers.push(makeRacer(AI_NAMES[i], CAR_COLORS[i + 1], 0, i + 1));
        particles = []; raceTime = 0; finishCount = 0; state = 'count'; stateT = 3.4 * 60; lastCount = 4;
        banner = cfg.series ? 'TRACK ' + (trackIndex + 1) + ' / 3' : cfg.title.toUpperCase();
        api.setInfo(cfg.emoji + ' ' + cfg.objective + (cfg.series ? '  Series points — ' + racers.map(function (r, i) { return r.name + ': ' + (seriesScore[i] || 0); }).join(' · ') : ''));
      } function reset() {
        trackIndex = 0; seriesScore = {}; over = false; frame = 0;
        api.setScore(0); setupRace();
      } function humanInput(which) {
        var kk = which === 1 ? keys.p1 : keys.p2;
        var inp = { steer: 0, gas: !!pressed[kk.up], brake: !!pressed[kk.down],
                    a: !!pressed[kk.a], b: !!pressed[kk.b], c: !!pressed[kk.c] };
        if (pressed[kk.left]) inp.steer -= 1;
        if (pressed[kk.right]) inp.steer += 1;
        if (which === 2) { // comma/period/slash fallback, always on
          if (pressed.Comma) inp.a = true;
          if (pressed.Period) inp.b = true;
          if (pressed.Slash) inp.c = true;
        } if (which === 1 && !twoP) {
          if (touch.left) inp.steer -= 1;
          if (touch.right) inp.steer += 1;
          if (touch.up) inp.gas = true;
          if (touch.down) inp.brake = true;
          if (touch.a) inp.a = true; if (touch.b) inp.b = true;
        } return inp; } function aiInput(r, dt) {
        var look = clamp((64 + r.speed * 21) / (sampleSpacing || 12), 6, 30);
        var targetOff = r.aiOffset;
        if (r.offroad) { look *= 0.55; targetOff = 0; } r.mistakeT -= dt;
        if (r.mistakeT < -140) { r.mistakeT = api.rand(20, 70); r.aiOffset = api.rand(-1, 1) * cfg.roadW * 0.3; }
        if (r.mistakeT > 0 && diff === 'easy') targetOff += Math.sin(frame * 0.05 + r.progress) * 26;
        // dodge traffic / bananas just ahead
        var i, ob; for (i = 0; i < traffic.length; i++) {
          var dIdx = progressDelta(r.idx, Math.floor(traffic[i].s), samples.length);
          if (dIdx > 4 && dIdx < 34 && Math.abs(traffic[i].off - targetOff) < 40) targetOff = -traffic[i].off;
        } for (i = 0; i < bananas.length; i++) {
          ob = bananas[i]; var dx = ob.x - r.x, dy = ob.y - r.y;
          if (dx * dx + dy * dy < 130 * 130) targetOff = clamp(targetOff + (dx > 0 ? -34 : 34), -cfg.roadW * 0.36, cfg.roadW * 0.36);
        } var tp = pointAt(r.idx + look, targetOff);
        var diffAng = angleDiff(Math.atan2(tp.y - r.y, tp.x - r.x), r.ang);
        var curve = Math.abs(angleDiff(samples[(r.idx + Math.floor(look * 1.7)) % samples.length].ang, samples[r.idx].ang));
        var inp = { steer: clamp(diffAng * (cfg.driftTarget ? 2.8 : 2.4), -1, 1),
                    gas: Math.abs(diffAng) < 1.05 && !(curve > 1.15 && r.speed > 6.2),
                    brake: (Math.abs(diffAng) > 0.85 && r.speed > 4.2) || (curve > 0.9 && r.speed > 5.7), a: false, b: false, c: false };
        if (cfg.driftTarget && !r.offroad && curve > 0.42 && r.speed > 4.4) { inp.b = true; inp.gas = true; inp.brake = false; inp.steer = clamp(inp.steer * 1.8, -1, 1); }
        if (!cfg.items && Math.abs(diffAng) < 0.16 && r.nitro > 35 && Math.random() < 0.02) inp.a = true;
        if (cfg.items && r.item) { r.itemT += dt; if (r.itemT > 90) { inp.a = true; r.itemT = 0; } }
        if (r.offroad && r.speed < 1.2) inp.c = Math.random() < 0.01;
        return inp; } function useItem(r) {
        if (!r.item) return; var it = r.item; r.item = null;
        if (it === 'boost') { r.boostT = Math.max(r.boostT, 130); api.beep(990, 0.12); }
        else if (it === 'banana') {
          bananas.push({ x: r.x - Math.cos(r.ang) * 34, y: r.y - Math.sin(r.ang) * 34, owner: r, life: 60 * 25 });
          if (r.human) api.beep(520, 0.08);
        } else if (it === 'shield') { r.shieldT = 60 * 8; if (r.human) api.beep(740, 0.1); }
        else if (it === 'star') { r.starT = 60 * 3.2; r.boostT = Math.max(r.boostT, 60 * 3.2); if (r.human) api.beep(1320, 0.16); }
        if (r.human === 1) api.setInfo('🎁 ' + r.name + ' used ' + it + '!');
      } function resetToTrack(r) { var p = pointAt(r.idx, 0);
        r.x = p.x; r.y = p.y; r.ang = p.ang; r.vx = 0; r.vy = 0; r.spinT = 0;
        if (r.human) api.beep(330, 0.08);
      } function stepRacer(r, inp, dt) { var st = cfg.stats;
        var fx = Math.cos(r.ang), fy = Math.sin(r.ang), rx = -fy, ry = fx;
        var vf = r.vx * fx + r.vy * fy, vl = r.vx * rx + r.vy * ry, angBefore = r.ang;
        r.speed = Math.hypot(r.vx, r.vy);
        var skill = r.human ? 1 : aiSpeed;
        if (!r.human && !cfg.series) { // gentle rubber-banding keeps single-player close
          var gap = racers[0].progress - r.progress;
          skill *= 1 + clamp(gap / 2600, -0.035, 0.045) * (diff === 'hard' ? 0.4 : 1);
        }
        var maxSpeed = 7.4 * st.speed * skill * (r.offroad && r.starT <= 0 ? 0.52 : 1);
        if (r.boostT > 0) maxSpeed += 2.7; if (r.spinT > 0) {
          r.spinT -= dt; r.ang += 0.22 * dt; vf *= Math.pow(0.94, dt);
        } else {
          r.steer += clamp(inp.steer - r.steer, -0.14 * dt, 0.14 * dt);
          var turn = 0.047 * (0.75 + st.grip * 0.35) * (inp.b ? 1.3 : 1);
          r.ang += r.steer * turn * clamp(vf / 3.2, -1, 1) * dt;
          if (inp.gas) vf += 0.105 * st.accel * skill * Math.max(0, 1 - vf / (maxSpeed * 1.15)) * dt;
          if (inp.brake) vf -= (vf > 0.4 ? 0.17 : 0.07) * dt;
          if (vf < -2.6) vf = -2.6;
          if (inp.b && vf > 0) vf -= 0.035 * dt; // handbrake scrubs a little speed
          if (cfg.items) { if (inp.a && !r.prevA) useItem(r); }
          else if (inp.a && r.nitro > 0 && vf > 1) {
            r.nitro = Math.max(0, r.nitro - 0.85 * dt); vf += 0.085 * dt;
            if (Math.random() < 0.7) particles.push({ x: r.x - fx * 24, y: r.y - fy * 24, vx: -fx * 2, vy: -fy * 2, life: 14, color: '#38bdf8', size: 5 });
          } if (inp.c && !r.prevC) resetToTrack(r);
        } r.prevA = inp.a; r.prevC = inp.c;
        // velocity does not rotate with the car: re-express it in the new heading frame (creates real slip/drift)
        var dAng = angleDiff(r.ang, angBefore), cosD = Math.cos(dAng), sinD = Math.sin(dAng);
        var nvf = vf * cosD + vl * sinD; vl = -vf * sinD + vl * cosD; vf = nvf;
        if (inp.b && vf > 3.2) vl += -r.steer * 0.03 * dt * (vf / 6); // handbrake kicks the tail out
        var gripFactor = inp.b ? (1 - 0.055 * st.grip) : (1 - 0.24 * st.grip);
        if (cfg.vehicle === 'moto') gripFactor -= 0.03;
        vl *= Math.pow(clamp(gripFactor, 0.6, 0.985), dt);
        vf *= Math.pow(r.offroad && r.starT <= 0 ? 0.982 : 0.9965, dt);
        if (r.boostT > 0) { r.boostT -= dt; vf += 0.07 * dt; }
        if (r.shieldT > 0) r.shieldT -= dt;
        if (r.starT > 0) r.starT -= dt;
        fx = Math.cos(r.ang); fy = Math.sin(r.ang); rx = -fy; ry = fx;
        r.vx = fx * vf + rx * vl; r.vy = fy * vf + ry * vl;
        r.x += r.vx * dt; r.y += r.vy * dt;
        // progress via windowed nearest centreline sample (anti-shortcut)
        var near = nearestInWindow(samples, r.x, r.y, r.idx, 42);
        var delta = progressDelta(r.idx, near.index, samples.length);
        var prevLap = Math.floor(r.progress / samples.length);
        r.progress += delta; r.idx = near.index;
        r.offroad = near.dist > cfg.roadW / 2 + 6;
        var newLap = Math.floor(r.progress / samples.length);
        if (newLap > prevLap && newLap >= 1 && newLap < cfg.laps) {
          var lapTime = raceTime - r.lapStart; r.lapStart = raceTime;
          if (!r.bestLap || lapTime < r.bestLap) r.bestLap = lapTime;
          if (r.human) { api.beep(880, 0.12); api.setInfo('🏁 ' + r.name + ' — lap ' + (newLap + 1) + '/' + cfg.laps + '  (lap ' + fmtTime(lapTime) + ')'); }
        }
        var slip = Math.atan2(Math.abs(vl), Math.abs(vf) + 0.001);
        r.drifting = r.speed > 3.2 && slip > 0.14 && r.spinT <= 0;
        if (r.drifting) {
          r.driftScore += driftPoints(r.speed, slip, dt);
          r.nitro = Math.min(100, r.nitro + 0.35 * dt);
          if (Math.random() < 0.8) particles.push({ x: r.x - fx * 16, y: r.y - fy * 16, vx: api.rand(-0.6, 0.6), vy: api.rand(-0.6, 0.6), life: 22, color: 'rgba(226,232,240,0.8)', size: 7 });
        } else if (!cfg.items) r.nitro = Math.min(100, r.nitro + 0.045 * dt);
        r.wrongWay = vf < -0.5 || (r.speed > 3 && Math.abs(angleDiff(r.ang, samples[r.idx].ang)) > 2.4);
        // boost pads
        var i, p; for (i = 0; i < pads.length; i++) {
          p = pointAt(pads[i].idx, pads[i].off);
          if (Math.hypot(p.x - r.x, p.y - r.y) < 34 && r.boostT < 40) {
            r.boostT = 95; if (r.human) api.beep(1175, 0.1); } }
        // item boxes
        for (i = 0; i < itemBoxes.length; i++) {
          var box = itemBoxes[i]; if (box.taken > 0) continue;
          p = pointAt(box.idx, box.off);
          if (Math.hypot(p.x - r.x, p.y - r.y) < 36 && !r.item) {
            box.taken = 60 * 6;
            r.item = ['boost', 'banana', 'shield', 'star'][Math.floor(api.rand(0, 4)) % 4];
            if (r.human) { api.beep(1046, 0.1); api.setInfo('🎁 ' + r.name + ' got ' + r.item + '! Press ' + (r.human === 1 ? keyLabel(keys.p1.a) : keyLabel(keys.p2.a) + ' or ,') + ' to use it.'); }
          } }
        // bananas
        for (i = bananas.length - 1; i >= 0; i--) {
          var bn = bananas[i];
          if (bn.owner !== r && Math.hypot(bn.x - r.x, bn.y - r.y) < 26) {
            bananas.splice(i, 1);
            if (r.shieldT > 0 || r.starT > 0) { r.shieldT = 0; if (r.human) api.setInfo('🛡️ ' + r.name + "'s shield blocked a banana!"); }
            else { r.spinT = 75; if (r.human) api.beep(196, 0.25); }
          } } } function collide(a, b, radius, push) {
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < radius) {
          var nx = dx / d, ny = dy / d, overlap = (radius - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
          var damp = push || 0.82;
          a.vx *= damp; a.vy *= damp; b.vx *= damp; b.vy *= damp;
          return true; } return false; }
      function fmtTime(frames) {
        var s = frames / 60, m = Math.floor(s / 60), sec = s - m * 60;
        return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
      } function endRace(winnerIdx, reason) {
        if (over) return; var ranks = ranking(racers);
        if (cfg.series) {
          ranks.forEach(function (ri, pos) { seriesScore[ri] = (seriesScore[ri] || 0) + seriesPoints(pos + 1); });
          api.setScore(seriesScore[0] || 0);
          if (trackIndex < 2) {
            state = 'intermission'; stateT = 60 * 3;
            banner = racers[winnerIdx].name + ' WINS TRACK ' + (trackIndex + 1) + '!';
            api.setInfo('🏆 Points — ' + racers.map(function (r, i) { return r.name + ': ' + (seriesScore[i] || 0); }).join(' · ') + ' — next track soon…');
            api.beep(784, 0.2); return; }
          over = true; state = 'over'; var champ = 0, i;
          for (i = 1; i < racers.length; i++) if ((seriesScore[i] || 0) > (seriesScore[champ] || 0)) champ = i;
          banner = '🏆 ' + racers[champ].name + ' IS CHAMPION!';
          api.end(seriesScore[0] || 0, banner + ' Final points — ' + racers.map(function (r, j) { return r.name + ' ' + (seriesScore[j] || 0); }).join(' · '));
          return; } over = true; state = 'over';
        var p1 = racers[0];
        var score = cfg.driftTarget ? Math.round(p1.driftScore)
          : Math.max(0, Math.round(p1.progress / samples.length * 1000) + (winnerIdx === 0 ? 1500 : 0) - Math.round(raceTime / 60) * 2);
        banner = '🏆 ' + racers[winnerIdx].name + ' WINS!';
        api.setScore(score);
        api.end(score, banner + ' ' + reason + ' Time ' + fmtTime(raceTime) +
          (cfg.driftTarget ? ' · Drift — ' + racers.map(function (r) { return r.name + ' ' + Math.round(r.driftScore); }).join(' vs ')
                           : ' · Position ' + (ranks.indexOf(0) + 1) + '/' + racers.length) +
          (p1.bestLap ? ' · Your best lap ' + fmtTime(p1.bestLap) : ''));
      } function update(dt) { frame++;
        if (state === 'count') { stateT -= dt;
          var c = Math.ceil(stateT / 60);
          if (c !== lastCount && c >= 1 && c <= 3) { lastCount = c; api.beep(440, 0.12); }
          if (stateT <= 0) { state = 'race'; banner = 'GO!'; stateT = 45; api.beep(880, 0.25); racers.forEach(function (r) { r.lapStart = 0; }); }
          return; } if (state === 'intermission') { stateT -= dt;
          if (stateT <= 0) { trackIndex++; setupRace(); }
          return; }
        if (state !== 'race' && state !== 'over') return;
        if (stateT > 0) stateT -= dt;
        if (state === 'over') { updateParticles(dt); return; }
        raceTime += dt; var i, j;
        for (i = 0; i < itemBoxes.length; i++) if (itemBoxes[i].taken > 0) itemBoxes[i].taken -= dt;
        for (i = bananas.length - 1; i >= 0; i--) { bananas[i].life -= dt; if (bananas[i].life <= 0) bananas.splice(i, 1); }
        for (i = 0; i < traffic.length; i++) traffic[i].s = (traffic[i].s + traffic[i].speed * dt * 0.55) % samples.length;
        for (i = 0; i < racers.length; i++) { var r = racers[i];
          var inp = r.human ? humanInput(r.human) : aiInput(r, dt);
          stepRacer(r, inp, dt); }
        for (i = 0; i < racers.length; i++) for (j = i + 1; j < racers.length; j++) collide(racers[i], racers[j], 34);
        for (i = 0; i < racers.length; i++) for (j = 0; j < traffic.length; j++) {
          var tp = pointAt(traffic[j].s, traffic[j].off);
          var ghost = { x: tp.x, y: tp.y, vx: 0, vy: 0 };
          if (collide(racers[i], ghost, 40, 0.55) && racers[i].human && frame % 30 === 0) api.beep(147, 0.15);
        } updateParticles(dt); var p1 = racers[0];
        api.setScore(cfg.series ? (seriesScore[0] || 0) : cfg.driftTarget ? Math.round(p1.driftScore)
          : Math.max(0, Math.round(p1.progress / samples.length * 1000)));
        // finish checks
        for (i = 0; i < racers.length; i++) { r = racers[i];
          if (!r.finished && isFinished(r.progress, samples.length, cfg.laps)) {
            r.finished = true; r.finishOrder = ++finishCount;
            endRace(i, r.name + ' finished ' + cfg.laps + ' laps first!');
            return; }
          if (cfg.driftTarget && r.driftScore >= cfg.driftTarget) {
            endRace(i, r.name + ' reached ' + cfg.driftTarget + ' drift points!');
            return; } }
        if (raceTime > 60 * 300) { // 5-minute safety cap: leader wins
          endRace(ranking(racers)[0], 'Time limit — leader takes it!');
        } } function updateParticles(dt) {
        for (var i = particles.length - 1; i >= 0; i--) {
          var p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
          if (p.life <= 0) particles.splice(i, 1); } }
      /* ---------- drawing ---------- */
      function roundRect(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }
      function drawVehicle(x, y, ang, color, kind, label, shield, star) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(2, 4, 24, 13, 0, 0, 7); ctx.fill();
        if (shield) { ctx.strokeStyle = 'rgba(56,189,248,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.stroke(); }
        if (star) { ctx.strokeStyle = 'rgba(250,204,21,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 32, 0, 7); ctx.stroke(); }
        ctx.fillStyle = '#111827'; if (kind === 'moto') {
          ctx.fillRect(14, -3, 12, 6); ctx.fillRect(-24, -3, 12, 6);
          ctx.fillStyle = color; roundRect(-16, -6, 34, 12, 6); ctx.fill();
          ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(-2, 0, 8, 0, 7); ctx.fill(); // rider
          ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(3, 0, 5.5, 0, 7); ctx.fill(); // helmet
        } else if (kind === 'formula') {
          [[12,-15],[12,9],[-18,-15],[-18,9]].forEach(function (w) { ctx.fillRect(w[0], w[1], 13, 7); });
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(6, -6); ctx.lineTo(-20, -8); ctx.lineTo(-24, 0); ctx.lineTo(-20, 8); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill();
          ctx.fillRect(24, -15, 6, 30); ctx.fillRect(-28, -14, 6, 28); // wings
          ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(-4, 0, 6, 0, 7); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.fillRect(-16, -2, 22, 4);
        } else if (kind === 'kart') {
          [[10,-16],[10,9],[-16,-16],[-16,9]].forEach(function (w) { ctx.fillRect(w[0], w[1], 12, 8); });
          ctx.fillStyle = color; roundRect(-17, -12, 36, 24, 8); ctx.fill();
          ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(-3, 0, 8, 0, 7); ctx.fill();
          ctx.fillStyle = color; ctx.beginPath(); ctx.arc(-3, 0, 8, Math.PI, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#111827'; ctx.fillRect(12, -9, 7, 18);
        } else {
          [[11,-15],[11,9],[-19,-15],[-19,9]].forEach(function (w) { ctx.fillRect(w[0], w[1], 11, 6); });
          ctx.fillStyle = color; roundRect(-23, -12, 46, 24, 9); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(2, -9, 12, 18, 4); ctx.fill();
          ctx.fillStyle = '#0f172a'; roundRect(-13, -9, 14, 18, 4); ctx.fill();
          ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(21, -7, 3, 0, 7); ctx.arc(21, 7, 3, 0, 7); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.fillRect(-20, -2.5, 40, 5);
        } ctx.restore(); if (label) {
          ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,.55)'; var w = ctx.measureText(label).width + 10;
          roundRect(x - w / 2, y - 42, w, 16, 8); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.fillText(label, x, y - 30);
        } } function drawDecor(d) {
        ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
        var t = theme.decor; if (t === 'building') {
          ctx.fillStyle = ['#64748b', '#7c6f64', '#5b6b82'][Math.floor(d.v * 3) % 3];
          ctx.fillRect(-26, -26, 52, 52); ctx.fillStyle = 'rgba(253,224,71,.85)';
          for (var i = 0; i < 6; i++) ctx.fillRect(-18 + (i % 3) * 14, -16 + Math.floor(i / 3) * 18, 8, 10);
        } else if (t === 'cactus') {
          ctx.fillStyle = '#15803d'; roundRect(-5, -24, 10, 42, 5); ctx.fill();
          roundRect(-16, -12, 8, 18, 4); ctx.fill(); roundRect(8, -18, 8, 20, 4); ctx.fill();
        } else if (t === 'lamp') {
          ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(14,165,233,.18)'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 7); ctx.fill();
        } else if (t === 'lollipop') {
          ctx.fillStyle = '#fff'; ctx.fillRect(-2, 0, 4, 22);
          ctx.fillStyle = ['#ec4899', '#f59e0b', '#06b6d4'][Math.floor(d.v * 3) % 3];
          ctx.beginPath(); ctx.arc(0, -8, 15, 0, 7); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -8, 8, 0, 5); ctx.stroke();
        } else { // tree / pine
          ctx.fillStyle = theme.decor === 'pine' ? '#166534' : '#1d6b35';
          ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.arc(-13, 8, 14, 0, 7); ctx.arc(13, 8, 14, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(-6, -7, 8, 0, 7); ctx.fill();
        } ctx.restore(); }
      function strokeTrack(width, style, dash) {
        ctx.beginPath(); ctx.moveTo(samples[0].x, samples[0].y);
        for (var i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
        ctx.closePath();
        ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
      } function drawWorld(camX, camY, vx, vy, vw, vh) {
        ctx.save();
        ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
        ctx.translate(vx + vw / 2 - camX, vy + vh / 2 - camY);
        ctx.fillStyle = theme.ground; ctx.fillRect(camX - vw / 2 - 60, camY - vh / 2 - 60, vw + 120, vh + 120);
        ctx.fillStyle = theme.ground2;
        for (var gx = Math.floor((camX - vw / 2) / 160) * 160; gx < camX + vw / 2 + 160; gx += 160)
          for (var gy = Math.floor((camY - vh / 2) / 160) * 160; gy < camY + vh / 2 + 160; gy += 160)
            if (((gx / 160 + gy / 160) % 2 + 2) % 2 === 0) ctx.fillRect(gx, gy, 160, 160);
        decor.forEach(drawDecor);
        strokeTrack(cfg.roadW + 16, theme.edge);
        strokeTrack(cfg.roadW + 8, cfg.theme === 'night' || (cfg.themes && cfg.themes[trackIndex] === 'night') ? '#e11d48' : '#dc2626', [26, 26]);
        strokeTrack(cfg.roadW, theme.road);
        strokeTrack(4, 'rgba(255,255,255,.75)', [30, 34]);
        // start line
        var s0 = samples[0];
        ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(s0.ang);
        for (var r2 = 0; r2 < 8; r2++) for (var c2 = 0; c2 < 2; c2++) {
          ctx.fillStyle = (r2 + c2) % 2 ? '#111' : '#fff';
          ctx.fillRect(-8 + c2 * 8, -cfg.roadW / 2 + r2 * cfg.roadW / 8, 8, cfg.roadW / 8);
        } ctx.restore(); pads.forEach(function (pad) {
          var p = pointAt(pad.idx, pad.off);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
          ctx.fillStyle = 'rgba(34,211,238,.85)';
          for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 13, -16); ctx.lineTo(-4 + i * 13, 0); ctx.lineTo(-14 + i * 13, 16); ctx.lineTo(-8 + i * 13, 0); ctx.closePath(); ctx.fill(); }
          ctx.restore(); }); itemBoxes.forEach(function (box) {
          if (box.taken > 0) return;
          var p = pointAt(box.idx, box.off), bob = Math.sin(frame * 0.12 + box.idx) * 3;
          ctx.save(); ctx.translate(p.x, p.y + bob); ctx.rotate(Math.sin(frame * 0.05) * 0.2);
          ctx.fillStyle = '#f59e0b'; roundRect(-15, -15, 30, 30, 7); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; roundRect(-15, -15, 30, 30, 7); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center'; ctx.fillText('?', 0, 7);
          ctx.restore(); }); bananas.forEach(function (bn) {
          ctx.font = '22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🍌', bn.x, bn.y + 7);
        }); traffic.forEach(function (t) {
          var p = pointAt(t.s, t.off);
          drawVehicle(p.x, p.y, p.ang, t.color, 'car', null, false, false);
        }); particles.forEach(function (p) {
          ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.life / 22), 0, 7); ctx.fill();
        }); racers.forEach(function (r) {
          drawVehicle(r.x, r.y, r.ang, r.color, cfg.vehicle, r.name, r.shieldT > 0, r.starT > 0);
          if (r.drifting && cfg.driftTarget) {
            ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fde047';
            ctx.fillText('DRIFT +' + Math.round(r.driftScore), r.x, r.y - 48);
          } }); ctx.restore(); }
      function drawHUD(r, vx, vw, pos) {
        ctx.fillStyle = 'rgba(2,6,23,.72)'; roundRect(vx + 8, 8, Math.min(vw - 16, 196), cfg.driftTarget || cfg.items || cfg.series ? 86 : 70, 10); ctx.fill();
        ctx.textAlign = 'left'; ctx.fillStyle = r.color; ctx.font = 'bold 14px system-ui';
        ctx.fillText((r.human === 1 ? '🔴 ' : r.human === 2 ? '🔵 ' : '') + r.name, vx + 16, 28);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui';
        var line = cfg.driftTarget ? '💨 ' + Math.round(r.driftScore) + ' / ' + cfg.driftTarget
          : 'POS ' + pos + '/' + racers.length + '   LAP ' + lapFromProgress(r.progress, samples.length, cfg.laps) + '/' + cfg.laps;
        ctx.fillText(line, vx + 16, 48);
        ctx.font = '12px system-ui'; ctx.fillStyle = '#cbd5e1';
        ctx.fillText('⏱ ' + fmtTime(raceTime) + '   ' + Math.round(r.speed * 18) + ' km/h' + (r.offroad ? '  ⚠ off-road' : '') + (r.wrongWay ? '  ⚠ WRONG WAY' : ''), vx + 16, 66);
        if (cfg.items) {
          ctx.font = 'bold 13px system-ui'; ctx.fillStyle = '#fde047';
          ctx.fillText(r.item ? '🎁 Item: ' + r.item.toUpperCase() : '🎁 Item: —', vx + 16, 86);
        } else if (cfg.series) {
          ctx.font = 'bold 13px system-ui'; ctx.fillStyle = '#fde047';
          ctx.fillText('🏆 Points: ' + (seriesScore[racers.indexOf(r)] || 0) + '  Track ' + (trackIndex + 1) + '/3', vx + 16, 86);
        } else if (cfg.driftTarget) {
          ctx.fillStyle = '#334155'; roundRect(vx + 16, 74, 150, 9, 4); ctx.fill();
          ctx.fillStyle = '#f59e0b'; roundRect(vx + 16, 74, 150 * clamp(r.driftScore / cfg.driftTarget, 0, 1), 9, 4); ctx.fill();
        } if (!cfg.items) { // nitro bar
          ctx.fillStyle = '#334155'; roundRect(vx + 16, cfg.driftTarget ? 88 : 74, 150, 7, 3); ctx.fill();
          ctx.fillStyle = '#38bdf8'; roundRect(vx + 16, cfg.driftTarget ? 88 : 74, 150 * r.nitro / 100, 7, 3); ctx.fill();
        } } function drawMinimap() {
        var mw = 132, mh = 96, mx = W / 2 - mw / 2, my = H - mh - 8;
        ctx.fillStyle = 'rgba(2,6,23,.66)'; roundRect(mx, my, mw, mh, 10); ctx.fill();
        ctx.beginPath(); samples.forEach(function (s, i) {
          var x = mx + 8 + s.x / 1600 * (mw - 16), y = my + 8 + s.y / 1200 * (mh - 16);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.stroke();
        racers.forEach(function (r) {
          ctx.fillStyle = r.color; ctx.beginPath();
          ctx.arc(mx + 8 + r.x / 1600 * (mw - 16), my + 8 + r.y / 1200 * (mh - 16), r.human ? 5 : 4, 0, 7); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        }); } function draw() {
        ctx.fillStyle = theme.sky; ctx.fillRect(0, 0, W, H);
        var ranks = ranking(racers); if (twoP) {
          drawWorld(racers[0].x + racers[0].vx * 9, racers[0].y + racers[0].vy * 9, 0, 0, W / 2, H);
          drawWorld(racers[1].x + racers[1].vx * 9, racers[1].y + racers[1].vy * 9, W / 2, 0, W / 2, H);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(W / 2 - 3, 0, 6, H);
          drawHUD(racers[0], 0, W / 2, ranks.indexOf(0) + 1);
          drawHUD(racers[1], W / 2, W / 2, ranks.indexOf(1) + 1);
        } else {
          drawWorld(racers[0].x + racers[0].vx * 10, racers[0].y + racers[0].vy * 10, 0, 0, W, H);
          drawHUD(racers[0], 0, W, ranks.indexOf(0) + 1);
          // live standings, top-right
          ctx.fillStyle = 'rgba(2,6,23,.72)'; roundRect(W - 178, 8, 170, 26 + racers.length * 19, 10); ctx.fill();
          ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'left';
          ranks.forEach(function (ri, pos) {
            ctx.fillStyle = racers[ri].color;
            ctx.fillText((pos + 1) + '. ' + racers[ri].name + (cfg.driftTarget ? '  ' + Math.round(racers[ri].driftScore) : ''), W - 166, 30 + pos * 19);
          }); } drawMinimap(); ctx.textAlign = 'center';
        if (state === 'count') {
          ctx.fillStyle = 'rgba(2,6,23,.45)'; ctx.fillRect(0, H / 2 - 92, W, 150);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui'; ctx.fillText(banner, W / 2, H / 2 - 46);
          ctx.font = 'bold 84px system-ui'; ctx.fillStyle = '#fde047';
          ctx.fillText(String(clamp(Math.ceil(stateT / 60), 1, 3)), W / 2, H / 2 + 42);
        } else if (state === 'intermission' || state === 'over') {
          ctx.fillStyle = 'rgba(2,6,23,.55)'; ctx.fillRect(0, H / 2 - 70, W, 128);
          ctx.fillStyle = '#fde047'; ctx.font = 'bold 34px system-ui'; ctx.fillText(banner, W / 2, H / 2 - 12);
          ctx.fillStyle = '#fff'; ctx.font = '16px system-ui';
          ctx.fillText(state === 'over' ? 'Press ↻ Restart / Play again for a rematch' : 'Next track coming up…', W / 2, H / 2 + 26);
        } else if (banner === 'GO!' && stateT > 0) {
          ctx.fillStyle = '#4ade80'; ctx.font = 'bold 72px system-ui'; ctx.fillText('GO!', W / 2, H / 2);
        } if (paused) {
          ctx.fillStyle = 'rgba(2,6,23,.6)'; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 44px system-ui'; ctx.fillText('⏸ PAUSED', W / 2, H / 2);
        } } function onKeyDown(e) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
        var all = [keys.p1, keys.p2];
        for (var i = 0; i < 2; i++) for (var kk in all[i]) if (all[i][kk] === e.code) e.preventDefault();
        if (e.code === 'Comma' || e.code === 'Period' || e.code === 'Slash') e.preventDefault();
        pressed[e.code] = true; }
      function onKeyUp(e) { pressed[e.code] = false; }
      root.addEventListener('keydown', onKeyDown);
      root.addEventListener('keyup', onKeyUp);
      if (api.onPause) api.onPause(function () { paused = true; });
      if (api.onResume) api.onResume(function () { paused = false; last = 0; });
      if (api.onRestart) api.onRestart(function () { paused = false; reset(); });
      function loop(ts) { raf = root.requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = clamp((ts - last) / 16.667, 0, 2.5); last = ts;
        if (!paused && dt > 0) update(dt); draw(); } reset();
      raf = root.requestAnimationFrame(loop);
      return function cleanup() {
        root.removeEventListener('keydown', onKeyDown);
        root.removeEventListener('keyup', onKeyUp);
        if (raf) root.cancelAnimationFrame(raf);
        pressed = {}; touch = {}; el.innerHTML = ''; }; }; }
  Object.keys(VARIANTS).forEach(function (id) { root.GL_GAMES[id] = makeGame(id); });
  root.GL_LOGIC.race.variants = Object.keys(VARIANTS); })();
