/* Gaming Land — casual 2P pack: air-hockey, table-tennis, basketball-duel,
   penalty-duel, sumo-duel, reaction-battle, tug-war.
   Interface: window.GL_GAMES[id] = function(el, api) -> cleanup.
   Pure logic is exposed on window.GL_LOGIC.casual (loadable in Node with a window stub). */
(function () {
  'use strict';
  window.GL_GAMES = window.GL_GAMES || {};
  window.GL_LOGIC = window.GL_LOGIC || {};

  /* ---------------- pure logic ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  /* First-to-N check: returns 1, 2 or 0. */
  function matchWinner(s1, s2, target) {
    if (s1 >= target && s1 > s2) return 1;
    if (s2 >= target && s2 > s1) return 2;
    return 0;
  }
  /* Reaction round: press times in ms relative to GO (negative = false start).
     t2 === null means single-player vs AI time aiMs. Returns {winner, reason}. */
  function reactionWinner(t1, t2) {
    if (t1 !== null && t1 < 0 && t2 !== null && t2 < 0) return { winner: 0, reason: 'both false-started' };
    if (t1 !== null && t1 < 0) return { winner: 2, reason: 'false start by player 1' };
    if (t2 !== null && t2 < 0) return { winner: 1, reason: 'false start by player 2' };
    if (t1 === null && t2 === null) return { winner: 0, reason: 'nobody pressed' };
    if (t2 === null) return { winner: 1, reason: 'only player 1 pressed' };
    if (t1 === null) return { winner: 2, reason: 'only player 2 pressed' };
    if (t1 === t2) return { winner: 0, reason: 'dead heat' };
    return { winner: t1 < t2 ? 1 : 2, reason: 'faster reaction' };
  }
  /* Penalty: zones 0..8. power 0..100; >92 skies it, <8 scuffs it. */
  function penaltyOutcome(shotZone, diveZone, power) {
    if (power > 92) return { goal: false, reason: 'skied over the bar!' };
    if (power < 8) return { goal: false, reason: 'scuffed — easy save' };
    if (shotZone === diveZone) return { goal: false, reason: 'saved! Keeper read it' };
    return { goal: true, reason: 'GOAL!' };
  }
  /* Tug of war: pos -1 (P1 wins) .. 1 (P2 wins). One mash by player moves it. */
  function tugMash(pos, player, strength) {
    return clamp(pos + (player === 1 ? -1 : 1) * (strength || 0.045), -1, 1);
  }
  function tugWinner(pos) { return pos <= -1 ? 1 : pos >= 1 ? 2 : 0; }
  /* Sumo: is a wrestler centre outside the ring? */
  function sumoOut(x, y, cx, cy, ringR) {
    var dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy > ringR * ringR;
  }
  /* Basketball: did the ball drop through the rim this step? */
  function basketScored(prevY, y, x, vy, rimX, rimY, rimHalf) {
    return vy > 0 && prevY <= rimY && y > rimY && Math.abs(x - rimX) <= rimHalf;
  }
  /* Air hockey goal check: returns 1 if P1 scored (puck in right goal), 2, or 0. */
  function airHockeyGoal(x, y, w, goalTop, goalBottom, r) {
    if (y > goalTop && y < goalBottom) {
      if (x - r > w) return 1;
      if (x + r < 0) return 2;
    }
    return 0;
  }
  window.GL_LOGIC.casual = {
    clamp: clamp, dist: dist, matchWinner: matchWinner, reactionWinner: reactionWinner,
    penaltyOutcome: penaltyOutcome, tugMash: tugMash, tugWinner: tugWinner,
    sumoOut: sumoOut, basketScored: basketScored, airHockeyGoal: airHockeyGoal
  };

  /* ---------------- shared engine ---------------- */
  var DEFAULT_KEYS = {
    p1: { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', a: 'KeyF', b: 'KeyG', c: 'KeyR' },
    p2: { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', a: 'Numpad1', b: 'Numpad2', c: 'Numpad3' }
  };
  var P2_FALLBACK = { a: 'Comma', b: 'Period', c: 'Slash' };
  var W = 720, H = 440;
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
  function keyName(code) { return String(code).replace(/^Key/, '').replace(/^Arrow/, '').replace(/^Numpad/, 'Num'); }
  function aiSpeed(api, easy, normal, hard) {
    return api.difficulty === 'easy' ? easy : api.difficulty === 'hard' ? hard : normal;
  }

  /* def: {help, reset(G), update(G,dt), draw(G,ctx)} — G carries api/input/state helpers. */
  function makeGame(el, rawApi, def) {
    var api = normApi(rawApi);
    var twoP = api.mode === '2p';
    el.innerHTML =
      '<style>.glc{font-family:system-ui,sans-serif;color:#eef2ff;text-align:center;user-select:none;-webkit-user-select:none}' +
      '.glc canvas{width:min(96vw,720px);height:auto;border-radius:14px;background:#141a33;touch-action:none;box-shadow:0 10px 30px rgba(0,0,0,.35)}' +
      '.glc .hint{opacity:.88;font-size:13.5px;margin:8px 4px;line-height:1.45}' +
      '.glc .touch{display:flex;gap:18px;justify-content:center;align-items:center;margin:6px 0;flex-wrap:wrap}' +
      '.glc .pad{display:grid;grid-template-columns:repeat(3,52px);gap:4px}' +
      '.glc .tbtn{background:#2a3565;color:#fff;border:0;border-radius:12px;min-height:48px;font-size:18px;font-weight:800;cursor:pointer;touch-action:none}' +
      '.glc .tbtn:active{background:#ffd166;color:#231a00}' +
      '.glc .ab{display:flex;gap:10px}.glc .ab .tbtn{width:64px;height:64px;border-radius:50%;background:#2563eb}' +
      '.glc .ab .tbtn.b{background:#dc2626}</style>' +
      '<div class="glc"><canvas width="' + W + '" height="' + H + '" aria-label="game canvas"></canvas>' +
      '<div class="touch"><div class="pad">' +
      '<span></span><button class="tbtn" data-t="up" type="button" aria-label="up">▲</button><span></span>' +
      '<button class="tbtn" data-t="left" type="button" aria-label="left">◀</button>' +
      '<button class="tbtn" data-t="down" type="button" aria-label="down">▼</button>' +
      '<button class="tbtn" data-t="right" type="button" aria-label="right">▶</button></div>' +
      '<div class="ab"><button class="tbtn a" data-t="a" type="button" aria-label="action A">A</button>' +
      '<button class="tbtn b" data-t="b" type="button" aria-label="action B">B</button></div></div>' +
      '<p class="hint"></p></div>';
    var canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
    var k = api.keys;
    el.querySelector('.hint').textContent = def.help + '  ' + api.names[0] + ': WASD + ' + keyName(k.p1.a) + '/' + keyName(k.p1.b) +
      (twoP ? ' · ' + api.names[1] + ': Arrows + ' + keyName(k.p2.a) + ' (or ,) / ' + keyName(k.p2.b) + ' (or .)' : ' · vs AI') +
      ' · Touch pad/A/B controls ' + api.names[0] + '.';
    api.setInfo(def.help);

    var held = {}, pressed = {}, touchHeld = {};
    var paused = false, over = false, destroyed = false, raf = 0, last = 0;
    var pointer = { x: W / 2, y: H / 2, down: false };

    var G = {
      api: api, twoP: twoP, W: W, H: H, ctx: ctx, pointer: pointer,
      names: api.names,
      name: function (p) { return p === 1 ? api.names[0] : (twoP ? api.names[1] : 'AI'); },
      dir: function (p) {
        var kk = p === 2 ? k.p2 : k.p1, x = 0, y = 0;
        if (held[kk.left]) x -= 1;
        if (held[kk.right]) x += 1;
        if (held[kk.up]) y -= 1;
        if (held[kk.down]) y += 1;
        if (p === 1) {
          if (touchHeld.left) x -= 1;
          if (touchHeld.right) x += 1;
          if (touchHeld.up) y -= 1;
          if (touchHeld.down) y += 1;
        }
        var m = Math.sqrt(x * x + y * y);
        return m > 1 ? { x: x / m, y: y / m } : { x: x, y: y };
      },
      heldAction: function (p, which) {
        var kk = p === 2 ? k.p2 : k.p1;
        if (held[kk[which]]) return true;
        if (p === 2 && held[P2_FALLBACK[which]]) return true;
        if (p === 1 && touchHeld[which]) return true;
        return false;
      },
      pressed: function (p, which) { // consumes the edge press
        var id = p + which;
        if (pressed[id]) { delete pressed[id]; return true; }
        return false;
      },
      peekPressed: function (p, which) { return !!pressed[p + which]; },
      beep: function (f, d) { api.beep(f, d); },
      setScore: function (n) { api.setScore(n); },
      setInfo: function (t) { api.setInfo(t); },
      finish: function (score, msg) {
        if (over) return;
        over = true;
        api.setScore(score);
        api.setInfo(msg);
        api.beep(880, 0.3);
        api.end(score, msg);
      },
      isOver: function () { return over; }
    };

    function codeToPress(code) {
      ['a', 'b', 'c'].forEach(function (which) {
        if (code === k.p1[which]) pressed['1' + which] = true;
        if (code === k.p2[which] || code === P2_FALLBACK[which]) pressed['2' + which] = true;
      });
    }
    function normCode(e) {
      if (e.code) return e.code;
      if (e.key === ' ') return 'Space';
      if (e.key === ',') return 'Comma';
      if (e.key === '.') return 'Period';
      if (e.key === '/') return 'Slash';
      if (e.key && e.key.length === 1) return 'Key' + e.key.toUpperCase();
      return e.key || '';
    }
    function onKeyDown(e) {
      var code = normCode(e);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(code) >= 0) e.preventDefault();
      held[code] = true;
      if (!e.repeat) codeToPress(code);
    }
    function onKeyUp(e) { delete held[normCode(e)]; }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    var touchBtns = Array.prototype.slice.call(el.querySelectorAll('.tbtn'));
    var touchHandlers = [];
    touchBtns.forEach(function (btn) {
      var t = btn.dataset.t;
      function dn(e) {
        e.preventDefault();
        touchHeld[t] = true;
        if (t === 'a' || t === 'b') pressed['1' + t] = true;
      }
      function up(e) { e.preventDefault(); delete touchHeld[t]; }
      btn.addEventListener('pointerdown', dn);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
      touchHandlers.push([btn, dn, up]);
    });
    function canvasPos(e) {
      var rect = canvas.getBoundingClientRect();
      pointer.x = (e.clientX - rect.left) / rect.width * W;
      pointer.y = (e.clientY - rect.top) / rect.height * H;
    }
    function pDown(e) { canvasPos(e); pointer.down = true; pressed['1a'] = pressed['1a'] || !!def.pointerPress; }
    function pMove(e) { if (pointer.down) canvasPos(e); }
    function pUp() { pointer.down = false; }
    canvas.addEventListener('pointerdown', pDown);
    canvas.addEventListener('pointermove', pMove);
    canvas.addEventListener('pointerup', pUp);
    canvas.addEventListener('pointercancel', pUp);

    function frame(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.min(0.033, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!paused && !over) def.update(G, dt);
      pressed = {}; // edge presses live for exactly one frame
      def.draw(G, ctx);
      if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff'; ctx.font = '800 42px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('⏸ PAUSED', W / 2, H / 2);
      }
      if (over) {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffd166'; ctx.font = '800 34px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('🏁 Match over — press Restart to play again', W / 2, H / 2);
      }
    }
    function reset() {
      over = false; paused = false; pressed = {}; held = {}; touchHeld = {};
      def.reset(G);
    }
    api.onPause(function () { paused = true; });
    api.onResume(function () { paused = false; last = 0; });
    api.onRestart(reset);
    def.reset(G);
    raf = requestAnimationFrame(frame);
    return function () {
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      touchHandlers.forEach(function (h) {
        h[0].removeEventListener('pointerdown', h[1]);
        h[0].removeEventListener('pointerup', h[2]);
        h[0].removeEventListener('pointerleave', h[2]);
        h[0].removeEventListener('pointercancel', h[2]);
      });
      canvas.removeEventListener('pointerdown', pDown);
      canvas.removeEventListener('pointermove', pMove);
      canvas.removeEventListener('pointerup', pUp);
      canvas.removeEventListener('pointercancel', pUp);
    };
  }
  function drawScore(ctx, G, s1, s2, label) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(W / 2 - 190, 8, 380, 44);
    ctx.fillStyle = '#7db4ff'; ctx.font = '800 22px system-ui';
    ctx.fillText(G.name(1), W / 2 - 120, 38);
    ctx.fillStyle = '#fff'; ctx.font = '800 28px system-ui';
    ctx.fillText(s1 + ' — ' + s2, W / 2, 39);
    ctx.fillStyle = '#ff9d9d'; ctx.font = '800 22px system-ui';
    ctx.fillText(G.name(2), W / 2 + 120, 38);
    if (label) { ctx.fillStyle = '#ffd166'; ctx.font = '700 15px system-ui'; ctx.fillText(label, W / 2, 70); }
  }
  function circle(ctx, x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  function banner(G, s1, s2, extra) {
    G.setScore(s1 * 100 - s2 * 20);
    G.setInfo(G.name(1) + ' ' + s1 + ' — ' + s2 + ' ' + G.name(2) + (extra ? ' · ' + extra : ''));
  }
  function checkFirstTo(G, s1, s2, target, what) {
    var w = matchWinner(s1, s2, target);
    if (!w) return false;
    G.finish(w === 1 ? 500 + s1 * 100 - s2 * 20 : s1 * 50,
      '🏆 ' + G.name(w) + ' wins ' + what + ' ' + s1 + '–' + s2 + '!');
    return true;
  }

  /* ================= AIR HOCKEY ================= */
  window.GL_GAMES['air-hockey'] = function (el, api) {
    var S;
    return makeGame(el, api, {
      help: 'Air Hockey: first to 7 goals. Move your paddle (drag on the table works too) and smash the puck into the side goal.',
      reset: function (G) {
        S = { p1: { x: 110, y: H / 2, vx: 0, vy: 0 }, p2: { x: W - 110, y: H / 2, vx: 0, vy: 0 },
          puck: { x: W / 2, y: H / 2, vx: 160, vy: 60 }, s: [0, 0], msg: 'First to 7!' };
        banner(G, 0, 0, 'first to 7');
      },
      update: function (G, dt) {
        var R = 28, PR = 14, goalTop = H / 2 - 75, goalBot = H / 2 + 75;
        function movePaddle(p, d, minX, maxX, speed) {
          var ox = p.x, oy = p.y;
          p.x = clamp(p.x + d.x * speed * dt, minX, maxX);
          p.y = clamp(p.y + d.y * speed * dt, R + 6, H - R - 6);
          p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
        }
        var d1 = G.dir(1);
        if (G.pointer.down && G.pointer.x < W / 2) {
          var ox = S.p1.x, oy = S.p1.y;
          S.p1.x = clamp(G.pointer.x, R + 4, W / 2 - R);
          S.p1.y = clamp(G.pointer.y, R + 6, H - R - 6);
          S.p1.vx = (S.p1.x - ox) / dt; S.p1.vy = (S.p1.y - oy) / dt;
        } else movePaddle(S.p1, d1, R + 4, W / 2 - R, 430);
        if (G.twoP) movePaddle(S.p2, G.dir(2), W / 2 + R, W - R - 4, 430);
        else {
          var sp = aiSpeed(G.api, 230, 330, 450);
          var tx = S.puck.x > W / 2 ? clamp(S.puck.x + 30, W / 2 + R, W - R - 4) : W - 110;
          var ty = S.puck.x > W * 0.35 ? S.puck.y : H / 2;
          var dx = tx - S.p2.x, dy = ty - S.p2.y, m = Math.sqrt(dx * dx + dy * dy) || 1;
          var step = Math.min(m, sp * dt);
          movePaddle(S.p2, { x: dx / m * (step / (sp * dt)), y: dy / m * (step / (sp * dt)) }, W / 2 + R, W - R - 4, sp);
        }
        var pk = S.puck;
        pk.x += pk.vx * dt; pk.y += pk.vy * dt;
        pk.vx *= (1 - 0.12 * dt); pk.vy *= (1 - 0.12 * dt);
        if (pk.y < PR + 4) { pk.y = PR + 4; pk.vy = Math.abs(pk.vy); G.beep(500, 0.04); }
        if (pk.y > H - PR - 4) { pk.y = H - PR - 4; pk.vy = -Math.abs(pk.vy); G.beep(500, 0.04); }
        var inGoal = pk.y > goalTop && pk.y < goalBot;
        if (!inGoal && pk.x < PR + 4) { pk.x = PR + 4; pk.vx = Math.abs(pk.vx); G.beep(500, 0.04); }
        if (!inGoal && pk.x > W - PR - 4) { pk.x = W - PR - 4; pk.vx = -Math.abs(pk.vx); G.beep(500, 0.04); }
        [S.p1, S.p2].forEach(function (p) {
          var dx = pk.x - p.x, dy = pk.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < R + PR && d > 0) {
            var nx = dx / d, ny = dy / d;
            pk.x = p.x + nx * (R + PR); pk.y = p.y + ny * (R + PR);
            var rel = (pk.vx - p.vx) * nx + (pk.vy - p.vy) * ny;
            if (rel < 0) { pk.vx -= 1.9 * rel * nx; pk.vy -= 1.9 * rel * ny; }
            pk.vx += p.vx * 0.35; pk.vy += p.vy * 0.35;
            var sp2 = Math.sqrt(pk.vx * pk.vx + pk.vy * pk.vy), max = 760;
            if (sp2 > max) { pk.vx *= max / sp2; pk.vy *= max / sp2; }
            if (sp2 < 140) { pk.vx += nx * 120; pk.vy += ny * 120; }
            G.beep(720, 0.05);
          }
        });
        var g = airHockeyGoal(pk.x, pk.y, W, goalTop, goalBot, PR);
        if (g) {
          S.s[g - 1]++;
          S.msg = '⚡ GOAL for ' + G.name(g) + '!';
          G.beep(g === 1 ? 880 : 240, 0.25);
          banner(G, S.s[0], S.s[1], 'first to 7');
          if (checkFirstTo(G, S.s[0], S.s[1], 7, 'Air Hockey')) return;
          pk.x = W / 2; pk.y = H / 2;
          pk.vx = (g === 1 ? -1 : 1) * 170; pk.vy = G.api.rand(-70, 70);
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#e8f4ff'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#38b6ff'; ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, W - 12, H - 12);
        ctx.beginPath(); ctx.moveTo(W / 2, 6); ctx.lineTo(W / 2, H - 6); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2, H / 2, 62, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#2563eb'; ctx.fillRect(0, H / 2 - 75, 10, 150);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(W - 10, H / 2 - 75, 10, 150);
        circle(ctx, S.puck.x, S.puck.y, 14, '#111827');
        circle(ctx, S.puck.x - 4, S.puck.y - 4, 4, '#fff');
        [[S.p1, '#2563eb'], [S.p2, '#dc2626']].forEach(function (pair) {
          circle(ctx, pair[0].x, pair[0].y, 28, pair[1]);
          circle(ctx, pair[0].x, pair[0].y, 17, '#fff');
          circle(ctx, pair[0].x, pair[0].y, 10, pair[1]);
        });
        drawScore(ctx, G, S.s[0], S.s[1], S.msg);
      }
    });
  };

  /* ================= TABLE TENNIS ================= */
  window.GL_GAMES['table-tennis'] = function (el, api) {
    var S, TABLE_Y = 356, NET_TOP = 292;
    function serve(G, server) {
      S.ball = { x: server === 1 ? 120 : W - 120, y: 190, vx: 0, vy: -60 };
      S.state = 'serve'; S.timer = 0.8; S.server = server; S.bounces = [0, 0]; S.lastHit = server;
    }
    return makeGame(el, api, {
      help: 'Table Tennis: first to 7. Move bat up/down (W/S or arrows), the ball arcs over the net — bounce it on the far side. Bat position aims your return.',
      reset: function (G) {
        S = { p1y: 250, p2y: 250, p1vy: 0, p2vy: 0, s: [0, 0], msg: 'First to 7!', state: 'serve', timer: 0, server: 1, ball: null, bounces: [0, 0], lastHit: 1 };
        serve(G, 1);
        banner(G, 0, 0, 'first to 7');
      },
      update: function (G, dt) {
        var batH = 76;
        function moveBat(player) {
          var d = G.dir(player), sp = 460, key = player === 1 ? 'p1y' : 'p2y', vkey = player === 1 ? 'p1vy' : 'p2vy';
          var oy = S[key];
          if (player === 1 && G.pointer.down) S[key] = clamp(G.pointer.y, 90, TABLE_Y - 10);
          else S[key] = clamp(S[key] + d.y * sp * dt, 90, TABLE_Y - 10);
          S[vkey] = (S[key] - oy) / dt;
        }
        moveBat(1);
        if (G.twoP) moveBat(2);
        else {
          var sp = aiSpeed(G.api, 240, 350, 480);
          var target = (S.ball && S.ball.vx > 0) ? clamp(S.ball.y + S.ball.vy * 0.12, 90, TABLE_Y - 10) : 250;
          var oy2 = S.p2y;
          S.p2y += clamp(target - S.p2y, -sp * dt, sp * dt);
          S.p2vy = (S.p2y - oy2) / dt;
        }
        var b = S.ball;
        if (S.state === 'serve') {
          S.timer -= dt;
          b.y += b.vy * dt; b.vy += 500 * dt;
          if (S.timer <= 0) {
            S.state = 'play';
            b.vx = (S.server === 1 ? 1 : -1) * G.api.rand(300, 360);
            b.vy = -190;
            S.bounces = [0, 0];
          }
          return;
        }
        if (S.state === 'point') {
          S.timer -= dt;
          b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 700 * dt;
          if (S.timer <= 0) serve(G, (S.s[0] + S.s[1]) % 2 === 0 ? 1 : 2);
          return;
        }
        var prevX = b.x;
        b.vy += 720 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        // Table bounce
        if (b.vy > 0 && b.y >= TABLE_Y - 8 && b.y <= TABLE_Y + 14 && b.x > 100 && b.x < W - 100) {
          b.y = TABLE_Y - 8; b.vy = -Math.abs(b.vy) * 0.82;
          var side = b.x < W / 2 ? 0 : 1;
          S.bounces[side]++;
          G.beep(900, 0.04);
          if (S.bounces[side] >= 2) return point(G, side === 0 ? 2 : 1, 'double bounce');
        }
        // Net
        if (prevX < W / 2 && b.x >= W / 2 || prevX > W / 2 && b.x <= W / 2) {
          if (b.y > NET_TOP && b.y < TABLE_Y) return point(G, S.lastHit === 1 ? 2 : 1, 'into the net');
        }
        // Bats
        function batHit(player, batX, batY, batVy, dirSign) {
          if (Math.abs(b.x - batX) < 16 && Math.abs(b.y - batY) < batH / 2 + 8 &&
              (dirSign > 0 ? b.vx < 0 : b.vx > 0)) {
            var offset = clamp((b.y - batY) / (batH / 2), -1, 1);
            var speed = Math.min(560, Math.abs(b.vx) * 1.06 + 40);
            b.vx = dirSign * speed;
            b.vy = -240 + offset * 190 + clamp(batVy, -300, 300) * 0.35;
            b.x = batX + dirSign * 17;
            S.lastHit = player; S.bounces = [0, 0];
            G.beep(660, 0.05);
            return true;
          }
          return false;
        }
        batHit(1, 56, S.p1y, S.p1vy, 1);
        batHit(2, W - 56, S.p2y, S.p2vy, -1);
        // Out / floor
        if (b.y > H - 14 || b.x < -30 || b.x > W + 30) {
          var winner;
          if (b.x > W - 60 && S.bounces[1] === 0 && S.lastHit === 1) winner = 2; // P1 hit long
          else if (b.x < 60 && S.bounces[0] === 0 && S.lastHit === 2) winner = 1;
          else winner = b.x < W / 2 ? 2 : 1;
          point(G, winner, 'point');
        }
        function point(G2, winner, why) {
          S.s[winner - 1]++;
          S.msg = '🏓 Point ' + G2.name(winner) + ' (' + why + ')';
          G2.beep(winner === 1 ? 880 : 260, 0.18);
          banner(G2, S.s[0], S.s[1], 'first to 7');
          if (checkFirstTo(G2, S.s[0], S.s[1], 7, 'Table Tennis')) return;
          S.state = 'point'; S.timer = 0.9;
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#1b2a52'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#14532d'; ctx.fillRect(100, TABLE_Y, W - 200, 16);
        ctx.fillStyle = '#fff'; ctx.fillRect(100, TABLE_Y, W - 200, 3);
        ctx.fillRect(W / 2 - 2, NET_TOP, 4, TABLE_Y - NET_TOP);
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
        for (var i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(W / 2 - 8, NET_TOP + 8 + i * 12); ctx.lineTo(W / 2 + 8, NET_TOP + 8 + i * 12); ctx.stroke(); }
        ctx.fillStyle = '#0f172a'; ctx.fillRect(0, H - 26, W, 26);
        // players + bats
        [[56, S.p1y, '#2563eb'], [W - 56, S.p2y, '#dc2626']].forEach(function (p) {
          circle(ctx, p[0] + (p[0] < W / 2 ? -26 : 26), p[1] - 52, 15, '#fbbf24');
          ctx.fillStyle = p[2];
          ctx.fillRect(p[0] + (p[0] < W / 2 ? -38 : 14), p[1] - 38, 24, 66);
          ctx.beginPath(); ctx.ellipse(p[0], p[1], 10, 38, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#b91c1c'; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        });
        circle(ctx, S.ball.x, S.ball.y, 8, '#fff');
        ctx.strokeStyle = '#94a3b8'; ctx.stroke();
        drawScore(ctx, G, S.s[0], S.s[1], S.msg);
      }
    });
  };

  /* ================= BASKETBALL DUEL ================= */
  window.GL_GAMES['basketball-duel'] = function (el, api) {
    var S, GROUND = 382;
    function makePlayer(x, dirSign, rimX) {
      return { x: x, y: GROUND, vy: 0, dir: dirSign, rimX: rimX, charge: -1, power: 0,
        ball: null, cooldown: 0, aiTimer: 1 };
    }
    return makeGame(el, api, {
      help: 'Basketball Duel: 60 seconds, most baskets wins (2 pts each). Move into position, HOLD A to charge, RELEASE to shoot at the far hoop. Up = jump (jump shots fly higher).',
      reset: function (G) {
        S = { p: [makePlayer(190, 1, W - 78), makePlayer(W - 190, -1, 78)], s: [0, 0], time: 60, msg: 'Hold A, release to shoot!' };
        banner(G, 0, 0, '60 seconds');
      },
      update: function (G, dt) {
        S.time -= dt;
        if (S.time <= 0) {
          S.time = 0;
          var w = S.s[0] === S.s[1] ? 0 : (S.s[0] > S.s[1] ? 1 : 2);
          G.finish(S.s[0] * 100, w === 0
            ? '🤝 Basketball Duel tied ' + S.s[0] + '–' + S.s[1] + '!'
            : '🏆 ' + G.name(w) + ' wins Basketball Duel ' + S.s[0] + '–' + S.s[1] + '!');
          return;
        }
        S.p.forEach(function (pl, i) {
          var player = i + 1, isAI = !G.twoP && player === 2;
          var d = isAI ? { x: 0, y: 0 } : G.dir(player);
          if (isAI) {
            pl.aiTimer -= dt;
            var home = W - 215;
            d.x = Math.abs(pl.x - home) > 14 ? Math.sign(home - pl.x) : 0;
            if (!pl.ball && pl.charge < 0 && pl.aiTimer <= 0) { pl.charge = 0; pl.power = 0; pl.aiTarget = aiSpeed(G.api, 62, 74, 82) + G.api.rand(-7, 7); }
            if (pl.charge >= 0) {
              if (pl.power >= (pl.aiTarget || 74)) shoot(G, pl);
            }
          }
          pl.x = clamp(pl.x + d.x * 300 * dt, 46, W - 46);
          if (d.y < 0 && pl.y >= GROUND) pl.vy = -430;
          pl.vy += 1050 * dt;
          pl.y = Math.min(GROUND, pl.y + pl.vy * dt);
          if (pl.y >= GROUND) pl.vy = 0;
          if (pl.cooldown > 0) pl.cooldown -= dt;
          if (!isAI && !pl.ball && pl.cooldown <= 0) {
            if (G.heldAction(player, 'a')) {
              if (pl.charge < 0) { pl.charge = 0; pl.power = 0; }
            } else if (pl.charge >= 0) shoot(G, pl);
          }
          if (pl.charge >= 0) {
            pl.charge += dt;
            pl.power = Math.min(100, pl.charge * 95);
            if (pl.power >= 100 && !isAI) shoot(G, pl);
          }
          if (pl.ball) {
            var b = pl.ball, prevY = b.y;
            b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life += dt;
            if (!b.scored && basketScored(prevY, b.y, b.x, b.vy, pl.rimX, 168, 17)) {
              b.scored = true;
              S.s[i] += 2;
              S.msg = '🏀 ' + G.name(player) + ' scores! +2';
              G.beep(880, 0.2);
              banner(G, S.s[0], S.s[1], Math.ceil(S.time) + 's left');
            }
            // Backboard bounce
            var boardX = pl.rimX + pl.dir * 24;
            if (Math.abs(b.x - boardX) < 8 && b.y > 96 && b.y < 176) {
              b.vx = -b.vx * 0.55; b.x = boardX - pl.dir * 9; G.beep(420, 0.05);
            }
            if (b.y > GROUND + 8) { b.y = GROUND + 8; b.vy = -Math.abs(b.vy) * 0.55; b.vx *= 0.7; }
            if (b.life > 2.6 || b.x < -30 || b.x > W + 30) {
              pl.ball = null; pl.cooldown = 0.25;
              if (isAI) pl.aiTimer = aiSpeed(G.api, 1.5, 1.0, 0.55);
            }
          }
        });
        function shoot(G2, pl) {
          var power = pl.power;
          pl.charge = -1; pl.power = 0;
          var ang = 58 * Math.PI / 180;
          var v = 330 + power * 4.3 + (pl.y < GROUND - 4 ? 25 : 0);
          pl.ball = { x: pl.x + pl.dir * 16, y: pl.y - 58, vx: pl.dir * v * Math.cos(ang),
            vy: -v * Math.sin(ang), life: 0, scored: false };
          G2.beep(560, 0.07);
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#7c4a21'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#a16207'; ctx.fillRect(0, GROUND + 22, W, H - GROUND);
        ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(W / 2, GROUND + 22); ctx.lineTo(W / 2, H); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2, GROUND + 60, 52, 0, Math.PI * 2); ctx.stroke();
        // hoops
        [[78, 1], [W - 78, -1]].forEach(function (h) {
          var rimX = h[0], dirSign = h[1];
          ctx.fillStyle = '#e5e7eb'; ctx.fillRect(rimX + dirSign * 20 - 3, 92, 6, 86);
          ctx.strokeStyle = '#f97316'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(rimX - 19, 168); ctx.lineTo(rimX + 19, 168); ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(rimX - 17, 168); ctx.lineTo(rimX - 8, 198);
          ctx.moveTo(rimX + 17, 168); ctx.lineTo(rimX + 8, 198);
          ctx.moveTo(rimX - 8, 198); ctx.lineTo(rimX + 8, 198);
          ctx.stroke();
        });
        S.p.forEach(function (pl, i) {
          var col = i === 0 ? '#2563eb' : '#dc2626';
          circle(ctx, pl.x, pl.y - 66, 14, '#fbbf24');
          ctx.fillStyle = col; ctx.fillRect(pl.x - 13, pl.y - 52, 26, 40);
          ctx.fillRect(pl.x - 13, pl.y - 14, 10, 16); ctx.fillRect(pl.x + 3, pl.y - 14, 10, 16);
          ctx.strokeStyle = col; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(pl.x, pl.y - 44);
          ctx.lineTo(pl.x + pl.dir * 24, pl.y - (pl.charge >= 0 ? 66 : 40)); ctx.stroke();
          if (!pl.ball) {
            circle(ctx, pl.x + pl.dir * 26, pl.y - (pl.charge >= 0 ? 68 : 34), 12, '#f97316');
            ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 2; ctx.stroke();
          } else {
            circle(ctx, pl.ball.x, pl.ball.y, 12, '#f97316');
            ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 2; ctx.stroke();
          }
          if (pl.charge >= 0) {
            ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(pl.x - 32, pl.y - 104, 64, 10);
            ctx.fillStyle = pl.power > 92 ? '#ef4444' : '#22c55e';
            ctx.fillRect(pl.x - 31, pl.y - 103, 62 * pl.power / 100, 8);
          }
        });
        drawScore(ctx, G, S.s[0], S.s[1], '⏱ ' + Math.ceil(S.time) + 's · ' + S.msg);
      }
    });
  };

  /* ================= PENALTY DUEL ================= */
  window.GL_GAMES['penalty-duel'] = function (el, api) {
    var S;
    var GOAL = { x: 150, y: 78, w: 420, h: 210 };
    function zoneCenter(z) {
      return { x: GOAL.x + (z % 3 + 0.5) * GOAL.w / 3, y: GOAL.y + (Math.floor(z / 3) + 0.5) * GOAL.h / 3 };
    }
    function newKick(G) {
      S.shooter = (S.kick % 2 === 0) ? 1 : 2;
      S.phase = 'aim'; S.aimZone = 4; S.diveZone = 4; S.power = 0; S.powerDir = 1;
      S.timer = 0; S.result = null;
      if (!G.twoP && S.shooter === 2) {
        S.aimZone = Math.floor(G.api.rand(0, 9)) % 9;
        S.power = G.api.rand(35, 88);
        S.phase = 'dive'; // AI already shot secretly; P1 picks a dive
        S.msg = 'AI is shooting — pick your dive zone, press A!';
      } else {
        S.msg = G.name(S.shooter) + ' to shoot: aim with directions, press A to lock (keeper, look away! 🙈)';
      }
      banner(G, S.s[0], S.s[1], 'kick ' + (S.kick + 1) + ' · ' + G.name(S.shooter) + ' shooting');
    }
    return makeGame(el, api, {
      help: 'Penalty Duel: 5 kicks each (then sudden death). Shooter secretly picks a goal zone and locks with A, keeper picks a dive zone with A. Watch the power meter — over 92 skies it!',
      pointerPress: true,
      reset: function (G) {
        S = { s: [0, 0], kick: 0, shooter: 1, phase: 'aim', aimZone: 4, diveZone: 4,
          power: 0, powerDir: 1, timer: 0, result: null, msg: '' };
        newKick(G);
      },
      update: function (G, dt) {
        var keeper = S.shooter === 1 ? 2 : 1;
        function moveZone(player, current) {
          var d = G.dir(player), z = current;
          // Edge-triggered-ish: use pressed directions via dir + cooldown
          S.moveCd = (S.moveCd || 0) - dt;
          if (S.moveCd <= 0 && (d.x || d.y)) {
            var col = clamp(z % 3 + Math.sign(d.x), 0, 2);
            var row = clamp(Math.floor(z / 3) + Math.sign(d.y), 0, 2);
            z = row * 3 + col;
            S.moveCd = 0.22;
            G.beep(520, 0.04);
          }
          return z;
        }
        if (S.phase === 'aim') {
          S.power += S.powerDir * dt * 130;
          if (S.power > 100) { S.power = 100; S.powerDir = -1; }
          if (S.power < 0) { S.power = 0; S.powerDir = 1; }
          S.aimZone = moveZone(S.shooter, S.aimZone);
          if (G.pressed(S.shooter, 'a')) {
            S.phase = 'dive'; S.diveZone = 4;
            G.beep(700, 0.08);
            if (!G.twoP && keeper === 2) {
              // AI keeper: difficulty = chance to read the shot
              var read = G.api.rand(0, 1) < aiSpeed(G.api, 0.12, 0.3, 0.48);
              S.diveZone = read ? S.aimZone : Math.floor(G.api.rand(0, 9)) % 9;
              resolve(G);
            } else S.msg = G.name(keeper) + ' (keeper): pick your dive zone, press A!';
          }
        } else if (S.phase === 'dive') {
          S.diveZone = moveZone(keeper, S.diveZone);
          if (G.pressed(keeper, 'a')) resolve(G);
        } else if (S.phase === 'result') {
          S.timer -= dt;
          if (S.timer <= 0) {
            S.kick++;
            var kicksEach = Math.floor(S.kick / 2);
            if (S.kick >= 10 && S.kick % 2 === 0 && S.s[0] !== S.s[1]) {
              var w = S.s[0] > S.s[1] ? 1 : 2;
              G.finish(w === 1 ? 500 + S.s[0] * 100 : S.s[0] * 50,
                '🏆 ' + G.name(w) + ' wins Penalty Duel ' + S.s[0] + '–' + S.s[1] + '!');
              return;
            }
            if (S.kick >= 10) S.msg = 'Sudden death!';
            newKick(G);
          }
        }
        function resolve(G2) {
          S.result = penaltyOutcome(S.aimZone, S.diveZone, S.power);
          if (S.result.goal) S.s[S.shooter - 1]++;
          S.phase = 'result'; S.timer = 1.6;
          S.msg = (S.result.goal ? '⚽ ' : '🧤 ') + G2.name(S.shooter) + ': ' + S.result.reason +
            ' (power ' + Math.round(S.power) + ')';
          G2.beep(S.result.goal ? 880 : 240, 0.25);
          banner(G2, S.s[0], S.s[1], S.msg);
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#15803d'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        for (var i = 0; i < 6; i++) if (i % 2) ctx.fillRect(i * 120, 0, 120, H);
        // goal + net
        ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(GOAL.x, GOAL.y, GOAL.w, GOAL.h);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
        for (var gx = GOAL.x; gx <= GOAL.x + GOAL.w; gx += 28) { ctx.beginPath(); ctx.moveTo(gx, GOAL.y); ctx.lineTo(gx, GOAL.y + GOAL.h); ctx.stroke(); }
        for (var gy = GOAL.y; gy <= GOAL.y + GOAL.h; gy += 28) { ctx.beginPath(); ctx.moveTo(GOAL.x, gy); ctx.lineTo(GOAL.x + GOAL.w, gy); ctx.stroke(); }
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.strokeRect(GOAL.x, GOAL.y, GOAL.w, GOAL.h);
        // zone picker
        var showZone = S.phase === 'aim' ? S.aimZone : S.phase === 'dive' ? S.diveZone : -1;
        if (showZone >= 0) {
          var zc = zoneCenter(showZone);
          ctx.strokeStyle = S.phase === 'aim' ? '#ffd166' : '#38b6ff'; ctx.lineWidth = 4;
          ctx.strokeRect(zc.x - GOAL.w / 6 + 4, zc.y - GOAL.h / 6 + 4, GOAL.w / 3 - 8, GOAL.h / 3 - 8);
          ctx.font = '30px system-ui'; ctx.textAlign = 'center';
          ctx.fillText(S.phase === 'aim' ? '🎯' : '🧤', zc.x, zc.y + 10);
        }
        // keeper
        var keeperPos = S.phase === 'result' ? zoneCenter(S.diveZone) : { x: W / 2, y: GOAL.y + GOAL.h - 46 };
        ctx.font = '52px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('🧍', keeperPos.x, keeperPos.y + 18);
        ctx.fillText('🧤', keeperPos.x + 34, keeperPos.y - 8);
        // ball
        var ballPos = { x: W / 2, y: H - 52 };
        if (S.phase === 'result') {
          ballPos = S.result && S.result.reason.indexOf('skied') === 0
            ? { x: zoneCenter(S.aimZone).x, y: GOAL.y - 34 } : zoneCenter(S.aimZone);
        }
        ctx.font = '40px system-ui';
        ctx.fillText('⚽', ballPos.x, ballPos.y + 14);
        if (S.phase === 'aim') ctx.fillText('🏃', W / 2 - 60, H - 38);
        // power meter
        if (S.phase === 'aim') {
          ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(W / 2 - 130, H - 104, 260, 16);
          ctx.fillStyle = S.power > 92 ? '#ef4444' : '#22c55e';
          ctx.fillRect(W / 2 - 128, H - 102, 256 * S.power / 100, 12);
          ctx.fillStyle = '#fff'; ctx.font = '700 13px system-ui';
          ctx.fillText('POWER ' + Math.round(S.power), W / 2, H - 112);
        }
        drawScore(ctx, G, S.s[0], S.s[1], '');
        ctx.fillStyle = '#fff'; ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(S.msg, W / 2, H - 12);
      }
    });
  };

  /* ================= SUMO DUEL ================= */
  window.GL_GAMES['sumo-duel'] = function (el, api) {
    var S, CX = W / 2, CY = H / 2 + 18, RING = 168;
    function resetRound(G, msg) {
      S.p = [
        { x: CX - 82, y: CY, vx: 0, vy: 0, dashCd: 0 },
        { x: CX + 82, y: CY, vx: 0, vy: 0, dashCd: 0 }
      ];
      S.msg = msg || 'Push your rival out of the ring! A = shove-dash.';
      S.freeze = 0.7;
    }
    return makeGame(el, api, {
      help: 'Sumo Duel: first to win 3 rounds. Move to push, press A for a shove-dash (short cooldown). Step out of the ring and you lose the round!',
      reset: function (G) {
        S = { p: null, s: [0, 0], msg: '', freeze: 0 };
        resetRound(G);
        banner(G, 0, 0, 'first to 3 rounds');
      },
      update: function (G, dt) {
        if (S.freeze > 0) { S.freeze -= dt; return; }
        S.p.forEach(function (pl, i) {
          var player = i + 1, foe = S.p[1 - i];
          var d;
          if (!G.twoP && player === 2) {
            var tx = foe.x, ty = foe.y;
            // AI aims slightly off-centre to angle pushes toward the edge
            var dx = tx - pl.x, dy = ty - pl.y, m = Math.sqrt(dx * dx + dy * dy) || 1;
            d = { x: dx / m, y: dy / m };
            if (m < 74 && pl.dashCd <= 0 && G.api.rand(0, 1) < aiSpeed(G.api, 0.012, 0.03, 0.06)) {
              pl.vx += d.x * 330; pl.vy += d.y * 330; pl.dashCd = 1.1; G.beep(300, 0.08);
            }
            var sp = aiSpeed(G.api, 0.72, 0.92, 1.12);
            d = { x: d.x * sp, y: d.y * sp };
          } else {
            d = G.dir(player);
            if (player === 1 && G.pointer.down) {
              var pdx = G.pointer.x - pl.x, pdy = G.pointer.y - pl.y, pm = Math.sqrt(pdx * pdx + pdy * pdy);
              if (pm > 18) d = { x: pdx / pm, y: pdy / pm };
            }
            if (G.pressed(player, 'a') && pl.dashCd <= 0) {
              var dd = (d.x || d.y) ? d : (function () {
                var fx = foe.x - pl.x, fy = foe.y - pl.y, fm = Math.sqrt(fx * fx + fy * fy) || 1;
                return { x: fx / fm, y: fy / fm };
              })();
              pl.vx += dd.x * 360; pl.vy += dd.y * 360; pl.dashCd = 1.0;
              G.beep(300, 0.08);
            }
          }
          pl.vx += d.x * 620 * dt; pl.vy += d.y * 620 * dt;
          pl.vx *= (1 - 2.6 * dt); pl.vy *= (1 - 2.6 * dt);
          pl.x += pl.vx * dt; pl.y += pl.vy * dt;
          if (pl.dashCd > 0) pl.dashCd -= dt;
        });
        // Body collision = pushing
        var a = S.p[0], b = S.p[1];
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), min = 54;
        if (d < min && d > 0) {
          var nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;
          var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            var imp = -rel * 0.85;
            a.vx -= imp * nx; a.vy -= imp * ny;
            b.vx += imp * nx; b.vy += imp * ny;
            G.beep(180, 0.07);
          }
          // Sustained push: whoever drives forward shoves the other
          b.vx += nx * 26 * dt * 10; b.vy += ny * 26 * dt * 10;
          a.vx -= nx * 26 * dt * 10; a.vy -= ny * 26 * dt * 10;
        }
        var out1 = sumoOut(a.x, a.y, CX, CY, RING), out2 = sumoOut(b.x, b.y, CX, CY, RING);
        if (out1 || out2) {
          var winner = out1 && out2 ? (dist(a, { x: CX, y: CY }) > dist(b, { x: CX, y: CY }) ? 2 : 1) : (out1 ? 2 : 1);
          S.s[winner - 1]++;
          G.beep(winner === 1 ? 880 : 260, 0.25);
          banner(G, S.s[0], S.s[1], 'first to 3 rounds');
          if (checkFirstTo(G, S.s[0], S.s[1], 3, 'Sumo Duel')) return;
          resetRound(G, '💪 ' + G.name(winner) + ' wins the round! ' + S.s[0] + '–' + S.s[1]);
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#292524'; ctx.fillRect(0, 0, W, H);
        circle(ctx, CX, CY, RING + 16, '#d6c48f');
        circle(ctx, CX, CY, RING, '#e7d8a8');
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(CX, CY, RING, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,90,40,.5)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(CX, CY, RING * 0.55, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillRect(CX - 52, CY - 3, 34, 6); ctx.fillRect(CX + 18, CY - 3, 34, 6);
        S.p.forEach(function (pl, i) {
          var col = i === 0 ? '#2563eb' : '#dc2626';
          circle(ctx, pl.x, pl.y + 4, 29, 'rgba(0,0,0,.25)');
          circle(ctx, pl.x, pl.y, 28, '#f5c99b');
          ctx.strokeStyle = col; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.arc(pl.x, pl.y, 24, 0, Math.PI * 2); ctx.stroke();
          circle(ctx, pl.x, pl.y - 8, 13, '#f5c99b');
          circle(ctx, pl.x, pl.y - 19, 6, '#111827'); // topknot
          ctx.fillStyle = col; ctx.font = '800 13px system-ui'; ctx.textAlign = 'center';
          ctx.fillText(G.name(i + 1), pl.x, pl.y + 44);
          if (pl.dashCd > 0) {
            ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(pl.x - 22, pl.y + 48, 44, 5);
            ctx.fillStyle = '#ffd166'; ctx.fillRect(pl.x - 22, pl.y + 48, 44 * (1 - pl.dashCd), 5);
          }
        });
        drawScore(ctx, G, S.s[0], S.s[1], S.freeze > 0 ? 'Ready…' : S.msg);
      }
    });
  };

  /* ================= REACTION BATTLE ================= */
  window.GL_GAMES['reaction-battle'] = function (el, api) {
    var S;
    function newRound(G) {
      S.phase = 'wait';
      S.timer = G.api.rand(1.2, 3.6);
      S.goAt = 0; S.t = 0; S.press = [null, null];
      S.msg = 'Wait for GREEN… then smash A!';
    }
    return makeGame(el, api, {
      help: 'Reaction Battle: first to 5. Wait for green, then press A fastest. Pressing early = false start, point to your rival!',
      pointerPress: true,
      reset: function (G) {
        S = { s: [0, 0], phase: 'wait', timer: 1, t: 0, goAt: 0, press: [null, null], msg: '', lastMs: [null, null] };
        newRound(G);
        banner(G, 0, 0, 'first to 5');
      },
      update: function (G, dt) {
        S.t += dt;
        var p1 = G.pressed(1, 'a'), p2 = G.twoP ? G.pressed(2, 'a') : false;
        if (S.phase === 'wait') {
          S.timer -= dt;
          if (p1 || p2) {
            var res = reactionWinner(p1 ? -1 : null, p2 ? -1 : null);
            award(G, res.winner, '🚨 False start by ' + G.name(p1 ? 1 : 2) + '!');
            return;
          }
          if (S.timer <= 0) {
            S.phase = 'go'; S.goAt = S.t;
            S.aiAt = S.t + aiSpeed(G.api, G.api.rand(0.42, 0.68), G.api.rand(0.29, 0.48), G.api.rand(0.19, 0.36));
            S.msg = '🟢 GO GO GO!';
            G.beep(990, 0.15);
          }
        } else if (S.phase === 'go') {
          var nowMs = Math.round((S.t - S.goAt) * 1000);
          if (p1 && S.press[0] === null) S.press[0] = nowMs;
          if (G.twoP && p2 && S.press[1] === null) S.press[1] = nowMs;
          if (!G.twoP && S.t >= S.aiAt && S.press[1] === null) S.press[1] = Math.round((S.aiAt - S.goAt) * 1000);
          if (S.press[0] !== null || S.press[1] !== null) {
            // First press wins instantly (times already recorded)
            var winner = S.press[0] !== null && S.press[1] !== null
              ? reactionWinner(S.press[0], S.press[1]).winner
              : (S.press[0] !== null ? 1 : 2);
            S.lastMs = S.press.slice();
            award(G, winner, '⚡ ' + G.name(winner) + ' reacted in ' + S.press[winner - 1] + ' ms!');
          }
        } else if (S.phase === 'result') {
          S.timer -= dt;
          if (S.timer <= 0) newRound(G);
        }
        function award(G2, winner, msg) {
          if (winner) S.s[winner - 1]++;
          S.msg = msg;
          S.phase = 'result'; S.timer = 1.5;
          G2.beep(winner === 1 ? 880 : 300, 0.2);
          banner(G2, S.s[0], S.s[1], msg);
          checkFirstTo(G2, S.s[0], S.s[1], 5, 'Reaction Battle');
        }
      },
      draw: function (G, ctx) {
        var col = S.phase === 'wait' ? '#b91c1c' : S.phase === 'go' ? '#16a34a' : '#1e3a5f';
        ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
        ctx.font = '800 64px system-ui';
        ctx.fillText(S.phase === 'wait' ? '🔴 WAIT…' : S.phase === 'go' ? '🟢 GO!' : '⚡', W / 2, H / 2 - 10);
        ctx.font = '700 21px system-ui';
        ctx.fillText(S.msg, W / 2, H / 2 + 44);
        ctx.font = '600 16px system-ui'; ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.fillText(G.name(1) + ' press ' + keyName(G.api.keys.p1.a) + ' (or tap) · ' +
          (G.twoP ? G.name(2) + ' press ' + keyName(G.api.keys.p2.a) + ' or ,' : 'AI reacts on green'), W / 2, H / 2 + 78);
        if (S.lastMs[0] !== null || S.lastMs[1] !== null) {
          ctx.fillText('Last: ' + G.name(1) + ' ' + (S.lastMs[0] === null ? '—' : S.lastMs[0] + 'ms') +
            ' · ' + G.name(2) + ' ' + (S.lastMs[1] === null ? '—' : S.lastMs[1] + 'ms'), W / 2, H / 2 + 106);
        }
        drawScore(ctx, G, S.s[0], S.s[1], 'First to 5');
      }
    });
  };

  /* ================= TUG OF WAR ================= */
  window.GL_GAMES['tug-war'] = function (el, api) {
    var S;
    function resetRound(G, msg) {
      S.pos = 0; S.time = 45; S.aiTimer = 0.4; S.mashes = [0, 0];
      S.msg = msg || 'MASH A as fast as you can!';
      S.freeze = 0.8;
    }
    return makeGame(el, api, {
      help: 'Tug of War: first to win 2 rounds. Mash A repeatedly to pull the flag to your side before the 45s timer ends!',
      pointerPress: true,
      reset: function (G) {
        S = { s: [0, 0], pos: 0, time: 45, aiTimer: 0.4, mashes: [0, 0], msg: '', freeze: 0, shake: 0 };
        resetRound(G);
        banner(G, 0, 0, 'first to 2 rounds');
      },
      update: function (G, dt) {
        if (S.freeze > 0) { S.freeze -= dt; return; }
        S.time -= dt;
        S.shake = Math.max(0, S.shake - dt * 6);
        if (G.pressed(1, 'a')) { S.pos = tugMash(S.pos, 1); S.mashes[0]++; S.shake = 1; G.beep(500, 0.03); }
        if (G.twoP && G.pressed(2, 'a')) { S.pos = tugMash(S.pos, 2); S.mashes[1]++; S.shake = 1; G.beep(380, 0.03); }
        if (!G.twoP) {
          S.aiTimer -= dt;
          if (S.aiTimer <= 0) {
            S.pos = tugMash(S.pos, 2, aiSpeed(G.api, 0.038, 0.045, 0.052));
            S.mashes[1]++;
            S.aiTimer = aiSpeed(G.api, G.api.rand(0.3, 0.46), G.api.rand(0.21, 0.33), G.api.rand(0.14, 0.24));
          }
        }
        // Rope slowly slips back to centre — keep mashing!
        S.pos -= S.pos * 0.05 * dt;
        var w = tugWinner(S.pos);
        if (!w && S.time <= 0) w = S.pos < 0 ? 1 : S.pos > 0 ? 2 : 0;
        if (w) {
          S.s[w - 1]++;
          G.beep(w === 1 ? 880 : 280, 0.25);
          banner(G, S.s[0], S.s[1], 'first to 2 rounds');
          if (checkFirstTo(G, S.s[0], S.s[1], 2, 'Tug of War')) return;
          resetRound(G, '💪 ' + G.name(w) + ' pulls it home! Round ' + (S.s[0] + S.s[1] + 1) + ' — mash!');
        } else if (S.time <= 0) {
          resetRound(G, '🤝 Dead even — replay the round!');
        }
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.07)';
        for (var i = 0; i < 6; i++) if (i % 2) ctx.fillRect(i * 120, 0, 120, H);
        var cy = 252, flagX = W / 2 + S.pos * 240 + (S.shake ? G.api.rand(-3, 3) * S.shake : 0);
        // win zones
        ctx.fillStyle = 'rgba(37,99,235,.35)'; ctx.fillRect(0, cy - 90, W / 2 - 240, 180);
        ctx.fillStyle = 'rgba(220,38,38,.35)'; ctx.fillRect(W / 2 + 240, cy - 90, W / 2 - 240, 180);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.moveTo(W / 2, cy - 100); ctx.lineTo(W / 2, cy + 100); ctx.stroke();
        ctx.setLineDash([]);
        // rope
        ctx.strokeStyle = '#d6a419'; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(56, cy); ctx.lineTo(W - 56, cy); ctx.stroke();
        // flag
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.moveTo(flagX, cy - 6); ctx.lineTo(flagX + 30, cy + 8); ctx.lineTo(flagX, cy + 22); ctx.fill();
        ctx.fillRect(flagX - 2, cy - 34, 4, 58);
        // teams leaning with strain
        [[1, -1, '#2563eb'], [2, 1, '#dc2626']].forEach(function (team) {
          var side = team[1];
          for (var j = 0; j < 3; j++) {
            var x = flagX + side * (92 + j * 62);
            var lean = side * (10 + Math.abs(S.pos) * 8) + Math.sin(Date.now() / 130 + j) * 2;
            circle(ctx, x + lean * 0.4, cy - 44, 15, '#fbbf24');
            ctx.strokeStyle = team[2]; ctx.lineWidth = 13;
            ctx.beginPath(); ctx.moveTo(x, cy - 28); ctx.lineTo(x - side * 12, cy + 26); ctx.stroke();
            ctx.lineWidth = 8;
            ctx.beginPath(); ctx.moveTo(x, cy - 20); ctx.lineTo(x - side * 34, cy - 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x - side * 12, cy + 26); ctx.lineTo(x - side * 26, cy + 62); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x - side * 12, cy + 26); ctx.lineTo(x + side * 8, cy + 62); ctx.stroke();
          }
          ctx.fillStyle = '#fff'; ctx.font = '800 17px system-ui'; ctx.textAlign = 'center';
          ctx.fillText(G.name(team[0]) + ' · ' + S.mashes[team[0] - 1] + ' pulls',
            W / 2 + side * 238, cy + 104);
        });
        // power bar
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(W / 2 - 240, 92, 480, 16);
        ctx.fillStyle = '#2563eb'; ctx.fillRect(W / 2 - 240, 92, 240 + S.pos * 240, 16);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(W / 2 + S.pos * 240, 92, 240 - S.pos * 240, 16);
        ctx.fillStyle = '#ffd166'; ctx.fillRect(W / 2 + S.pos * 240 - 4, 88, 8, 24);
        drawScore(ctx, G, S.s[0], S.s[1], '⏱ ' + Math.ceil(Math.max(0, S.time)) + 's · ' + (S.freeze > 0 ? 'Ready…' : S.msg));
      }
    });
  };
})();
