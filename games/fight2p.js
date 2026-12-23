/* Gaming Land — shared 2-player fighting engine.
   Registers: street-battle, martial-duel, robot-arena, boxing-champ,
              sword-duel, stickman-battle, elemental-fighters
   Controls: P1 WASD move/jump/block(down) + F light, G heavy, R special.
             P2 Arrows + Numpad1/2/3 (Comma/Period/Slash always work as fallback).
   Dodge: double-tap left/right, or hold block (down) + tap a direction.
   Best-of-3 rounds. Original canvas art, no external assets.
   Pure logic in GL_LOGIC.fight. */
(function () {
  var root = (typeof window !== 'undefined') ? window : globalThis;
  root.GL_GAMES = root.GL_GAMES || {};
  root.GL_LOGIC = root.GL_LOGIC || {};
  /* ---------------- pure logic (node-testable) ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function calcDamage(base, power, blocking) {
    var raw = base * (power || 1);
    return blocking ? Math.max(1, Math.round(raw * 0.15)) : Math.max(1, Math.round(raw));
  }
  function meterGain(damage, dealt) { return damage * (dealt ? 0.95 : 0.6); }
  function canSpecial(meter, cost) { return meter >= (cost || 50); }
  function staminaAfter(stamina, cost) { return clamp(stamina - cost, 0, 100); }
  function roundWinner(hp1, hp2) { // 1, 2, or 0 for a draw (time-up / double KO)
    if (hp1 <= 0 && hp2 <= 0) return 0;
    if (hp2 <= 0) return 1; if (hp1 <= 0) return 2;
    if (hp1 === hp2) return 0; return hp1 > hp2 ? 1 : 2; }
  function matchWinner(wins1, wins2, needed) {
    needed = needed || 2; if (wins1 >= needed) return 1;
    if (wins2 >= needed) return 2; return 0; } var ATTACKS = {
    a: { dmg: 6,  startup: 5,  active: 5, recovery: 11, range: 0,  knock: 5,  stun: 12, stamina: 8 },
    b: { dmg: 11, startup: 11, active: 6, recovery: 19, range: 8,  knock: 11, stun: 19, stamina: 18 },
    c: { dmg: 15, startup: 9,  active: 7, recovery: 22, range: 46, knock: 14, stun: 23, stamina: 30, meter: 50 }
  }; root.GL_LOGIC.fight = {
    clamp: clamp, calcDamage: calcDamage, meterGain: meterGain,
    canSpecial: canSpecial, staminaAfter: staminaAfter,
    roundWinner: roundWinner, matchWinner: matchWinner, attacks: ATTACKS
  };
  /* ---------------- variant definitions ---------------- */
  var VARIANTS = {
    'street-battle':     { title:'Street Battle', emoji:'👊', arena:'street', kind:'street', hp:100, speed:4.4, power:1.0, range:80, atkSpeed:1.0, special:'lunge',
                           p1:{main:'#2563eb', accent:'#facc15', skin:'#f2c79b'}, p2:{main:'#dc2626', accent:'#111827', skin:'#c98a5e'},
                           objective:'Balanced street brawlers — best of 3 rounds!' },
    'martial-duel':      { title:'Martial Duel', emoji:'🥋', arena:'dojo', kind:'martial', hp:90, speed:5.5, power:0.9, range:76, atkSpeed:1.3, special:'lunge',
                           p1:{main:'#f8fafc', accent:'#dc2626', skin:'#f2c79b'}, p2:{main:'#1f2937', accent:'#f59e0b', skin:'#c98a5e'},
                           objective:'Fast hands, low health — speed wins. Best of 3!' },
    'robot-arena':       { title:'Robot Arena', emoji:'🤖', arena:'factory', kind:'robot', hp:145, speed:3.1, power:1.35, range:86, atkSpeed:0.78, special:'projectile', scale:1.16,
                           p1:{main:'#64748b', accent:'#22d3ee', skin:'#94a3b8'}, p2:{main:'#7f1d1d', accent:'#f97316', skin:'#a8a29e'},
                           objective:'Heavy robots, rocket-fist special — best of 3!' },
    'boxing-champ':      { title:'Boxing Champ', emoji:'🥊', arena:'ring', kind:'boxing', hp:112, speed:4.6, power:1.05, range:74, atkSpeed:1.1, special:'uppercut', stamina:true,
                           p1:{main:'#dc2626', accent:'#ffffff', skin:'#f2c79b'}, p2:{main:'#2563eb', accent:'#facc15', skin:'#8a5a3b'},
                           objective:'Punch only! Watch your stamina bar — best of 3!' },
    'sword-duel':        { title:'Sword Duel', emoji:'⚔️', arena:'bamboo', kind:'sword', hp:95, speed:4.8, power:1.12, range:122, atkSpeed:0.95, special:'lunge',
                           p1:{main:'#0f766e', accent:'#e7e5e4', skin:'#f2c79b'}, p2:{main:'#581c87', accent:'#e7e5e4', skin:'#c98a5e'},
                           objective:'Long blade reach — mind the distance. Best of 3!' },
    'stickman-battle':   { title:'Stickman Battle', emoji:'✏️', arena:'paper', kind:'stick', hp:100, speed:5.1, power:0.95, range:78, atkSpeed:1.15, special:'lunge',
                           p1:{main:'#111827', accent:'#2563eb', skin:'#ffffff'}, p2:{main:'#111827', accent:'#dc2626', skin:'#ffffff'},
                           objective:'Simple stick fighters, pure skill — best of 3!' },
    'elemental-fighters':{ title:'Elemental Fighters', emoji:'🔥', arena:'elements', kind:'elemental', hp:96, speed:4.5, power:1.0, range:78, atkSpeed:1.0, special:'projectile', meterRate:1.5,
                           p1:{main:'#ea580c', accent:'#fde047', skin:'#f2c79b'}, p2:{main:'#0284c7', accent:'#bae6fd', skin:'#dbeafe'},
                           objective:'Fire vs Ice — special (R / Num3) launches a blast!' }
  }; var MOVE_NAMES = {
    boxing: ['Jab', 'Hook', 'Uppercut'], sword: ['Slash', 'Heavy slash', 'Dash slash'],
    robot: ['Punch', 'Slam', 'Rocket fist'], elemental: ['Strike', 'Heavy strike', 'Element blast']
  }; var DEFAULT_KEYS = {
    p1: { up:'KeyW', left:'KeyA', down:'KeyS', right:'KeyD', a:'KeyF', b:'KeyG', c:'KeyR' },
    p2: { up:'ArrowUp', left:'ArrowLeft', down:'ArrowDown', right:'ArrowRight', a:'Numpad1', b:'Numpad2', c:'Numpad3' }
  }; function keyLabel(code) {
    var map = { ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→', Comma:',', Period:'.', Slash:'/', Space:'Space' };
    if (map[code]) return map[code];
    return String(code).replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num');
  } function makeGame(id) { var cfg = VARIANTS[id];
    var moves = MOVE_NAMES[cfg.kind] || ['Light attack', 'Heavy attack', 'Special'];
    return function (el, api) { var twoP = api.mode === '2p';
      var diff = api.difficulty || 'normal';
      var aiSkill = diff === 'easy' ? 0.32 : diff === 'hard' ? 0.88 : 0.6;
      var name1 = (api.names && api.names[0]) || 'Player 1';
      var name2 = (api.names && api.names[1]) || (twoP ? 'Player 2' : 'CPU Rival');
      var keys = { p1: {}, p2: {} }, k;
      for (k in DEFAULT_KEYS.p1) keys.p1[k] = (api.keys && api.keys.p1 && api.keys.p1[k]) || DEFAULT_KEYS.p1[k];
      for (k in DEFAULT_KEYS.p2) keys.p2[k] = (api.keys && api.keys.p2 && api.keys.p2[k]) || DEFAULT_KEYS.p2[k];
      el.innerHTML = ''; var wrap = document.createElement('div');
      wrap.style.cssText = 'width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
      var canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 480;
      canvas.style.cssText = 'width:100%;height:auto;display:block;border-radius:14px;background:#111827;box-shadow:0 8px 30px rgba(0,0,0,.45)';
      wrap.appendChild(canvas);
      var legend = document.createElement('div');
      legend.style.cssText = 'margin-top:8px;font-size:13px;line-height:1.5;color:#cbd5e1;text-align:center';
      legend.textContent = cfg.emoji + ' ' + name1 + ': ' + keyLabel(keys.p1.left) + '/' + keyLabel(keys.p1.right) + ' move · ' +
        keyLabel(keys.p1.up) + ' jump · ' + keyLabel(keys.p1.down) + ' block · ' + keyLabel(keys.p1.a) + ' ' + moves[0] + ' · ' +
        keyLabel(keys.p1.b) + ' ' + moves[1] + ' · ' + keyLabel(keys.p1.c) + ' ' + moves[2] + ' (needs 50 meter)' +
        (twoP ? '   |   ' + name2 + ': Arrows + ' + keyLabel(keys.p2.a) + '/' + keyLabel(keys.p2.b) + '/' + keyLabel(keys.p2.c) + ' or , . /'
              : '   |   Touch buttons below work too') +
        '   |   💨 Dodge: double-tap ←/→ or hold block + tap a direction';
      wrap.appendChild(legend);
      var controls = document.createElement('div');
      controls.style.cssText = 'display:flex;gap:6px;margin-top:8px;flex-wrap:wrap';
      wrap.appendChild(controls); el.appendChild(wrap);
      var ctx = canvas.getContext('2d'), W = 720, H = 480, GROUND = 404;
      var pressed = {}, touch = {}, raf = 0, paused = false, last = 0, frame = 0, shake = 0;
      var f1, f2, projectiles, particles, floaters, round, wins, timer, state, stateT, banner, score, over;
      var aiThink = 0, aiPlan = {};
      function touchBtn(label, flag) {
        var b = document.createElement('button'); b.textContent = label;
        b.style.cssText = 'flex:1;min-width:56px;padding:14px 0;font-size:15px;font-weight:800;border:0;border-radius:12px;background:#1e293b;color:#fff;cursor:pointer;touch-action:none';
        var on = function (e) { e.preventDefault(); touch[flag] = true; };
        var off = function (e) { e.preventDefault(); touch[flag] = false; };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
        b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
        controls.appendChild(b); return b; } if (!twoP) {
        touchBtn('◀', 'left'); touchBtn('▶', 'right'); touchBtn('⬆ Jump', 'up'); touchBtn('🛡️ Block', 'down');
        touchBtn('💨 Dodge', 'dodge'); touchBtn(moves[0], 'a'); touchBtn(moves[1], 'b'); touchBtn('★ ' + moves[2], 'c');
      } function makeFighter(x, pal, name, isP1) {
        return { x: x, y: GROUND, vx: 0, vy: 0, hp: cfg.hp, maxHp: cfg.hp, meter: 0, stamina: 100,
                 face: isP1 ? 1 : -1, pal: pal, name: name, isP1: isP1, attack: null, attackT: 0, hitDone: false,
                 stun: 0, blocking: false, crouch: false, walk: 0, flash: 0, dodgeT: 0, dodgeCd: 0,
                 prev: {}, lastTapDir: 0, lastTapFrame: -99, ghosts: [], exhausted: false };
      } function resetRound() {
        var keepMeter1 = f1 ? f1.meter * 0.5 : 0, keepMeter2 = f2 ? f2.meter * 0.5 : 0;
        f1 = makeFighter(190, cfg.p1, name1, true);
        f2 = makeFighter(530, cfg.p2, name2, false);
        f1.meter = keepMeter1; f2.meter = keepMeter2;
        projectiles = []; particles = []; floaters = [];
        timer = 60 * 60; state = 'intro'; stateT = 78; banner = 'ROUND ' + round;
        aiThink = 0; aiPlan = {};
        api.setInfo(cfg.emoji + ' ' + cfg.objective + '  Dodge: double-tap ←/→ or block + direction.');
      } function reset() {
        round = 1; wins = [0, 0]; score = 0; over = false; frame = 0; shake = 0;
        f1 = f2 = null; api.setScore(0); resetRound();
      } function humanInput(which) {
        var kk = which === 1 ? keys.p1 : keys.p2;
        var inp = { left: !!pressed[kk.left], right: !!pressed[kk.right], up: !!pressed[kk.up],
                    down: !!pressed[kk.down], a: !!pressed[kk.a], b: !!pressed[kk.b], c: !!pressed[kk.c], dodge: 0 };
        if (which === 2) { // comma/period/slash fallback, always on
          if (pressed.Comma) inp.a = true;
          if (pressed.Period) inp.b = true;
          if (pressed.Slash) inp.c = true;
        } if (which === 1 && !twoP) {
          ['left', 'right', 'up', 'down', 'a', 'b', 'c'].forEach(function (f) { if (touch[f]) inp[f] = true; });
          if (touch.dodge && !inp._touchDodge) inp.dodge = f1.face;
        } return inp; } function aiInput(dt) {
        var inp = { left: false, right: false, up: false, down: false, a: false, b: false, c: false, dodge: 0 };
        if (state !== 'fight') return inp; aiThink -= dt;
        var dist = f1.x - f2.x, ad = Math.abs(dist), toward = dist > 0 ? 1 : -1;
        if (aiThink <= 0) {
          aiThink = Math.max(6, api.rand(16, 34) - aiSkill * 16);
          aiPlan = { move: 0, block: 0 };
          var ideal = cfg.range * 0.82;
          if (ad > ideal + 26) aiPlan.move = toward;
          else if (ad < ideal - 44 && Math.random() < 0.55) aiPlan.move = -toward;
          else if (Math.random() < 0.4) aiPlan.move = toward;
          if (ad < cfg.range + 14 && Math.random() < 0.3 + aiSkill * 0.55) {
            var r = Math.random();
            aiPlan.attack = (canSpecial(f2.meter) && r < 0.3) ? 'c' : (r < 0.68 ? 'a' : 'b');
          }
          if (cfg.special === 'projectile' && ad > 190 && canSpecial(f2.meter) && Math.random() < aiSkill * 0.8) aiPlan.attack = 'c';
          if (Math.random() < aiSkill * 0.3) aiPlan.block = api.rand(14, 34);
          if (Math.random() < aiSkill * 0.09) aiPlan.jump = true;
          if (f1.attack && ad < cfg.range + 50 && Math.random() < aiSkill * 0.8) {
            if (Math.random() < 0.35) aiPlan.dodge = -toward; else { aiPlan.block = 24; aiPlan.attack = null; }
          }
          if (projectiles.some(function (p) { return p.owner === f1 && Math.abs(p.x - f2.x) < 150; }) && Math.random() < aiSkill * 0.75) {
            if (Math.random() < 0.5) aiPlan.jump = true; else aiPlan.block = 26;
          } } if (aiPlan.move > 0) inp.right = true;
        if (aiPlan.move < 0) inp.left = true;
        if (aiPlan.block > 0) { inp.down = true; aiPlan.block -= dt; }
        if (aiPlan.attack) { inp[aiPlan.attack] = true; aiPlan.attack = null; }
        if (aiPlan.jump) { inp.up = true; aiPlan.jump = false; }
        if (aiPlan.dodge) { inp.dodge = aiPlan.dodge; aiPlan.dodge = 0; }
        return inp; } function sparks(x, y, color, n) {
        for (var i = 0; i < (n || 12); i++) particles.push({ x: x, y: y, vx: api.rand(-3.4, 3.4), vy: api.rand(-3.8, 0.6), life: api.rand(10, 26), color: color, size: api.rand(2, 4.5) });
      } function startAttack(f, type) {
        if (f.attack || f.stun > 0 || f.dodgeT > 0 || state !== 'fight') return;
        var def = ATTACKS[type]; if (type === 'c') {
          if (!canSpecial(f.meter, def.meter)) {
            if (f.isP1) { api.setInfo('★ Special needs 50 meter — land hits to build it! (now ' + Math.floor(f.meter) + ')'); api.beep(220, 0.07); }
            return; } f.meter -= def.meter; } if (cfg.stamina) {
          if (f.stamina < def.stamina && type !== 'a') {
            if (f.isP1) api.setInfo('😮‍💨 Too tired! Let stamina recover before ' + moves[1] + '/' + moves[2] + '.');
            return; }
          f.stamina = staminaAfter(f.stamina, def.stamina);
        } f.attack = type; f.hitDone = false;
        f.attackT = Math.round((def.startup + def.active + def.recovery) / cfg.atkSpeed);
        f.attackTotal = f.attackT;
        if (type === 'c' && cfg.special === 'lunge') f.vx = f.face * 7.5;
        if (type === 'c' && cfg.special === 'uppercut') { f.vx = f.face * 3.4; f.vy = -6.5; }
        if (type === 'c' && cfg.special === 'projectile') {
          var isFire = f.isP1;
          projectiles.push({ x: f.x + f.face * 42, y: f.y - 92 * (cfg.scale || 1), vx: f.face * (cfg.kind === 'robot' ? 6.4 : 7.6),
                             owner: f, dmg: cfg.kind === 'robot' ? 16 : 14,
                             color: cfg.kind === 'robot' ? '#f97316' : (isFire ? '#f97316' : '#38bdf8'),
                             kind: cfg.kind === 'robot' ? 'rocket' : (isFire ? 'fire' : 'ice') });
          api.beep(cfg.kind === 'robot' ? 180 : 660, 0.16);
        } else api.beep(type === 'a' ? 520 : 300, 0.05); }
      function applyHit(att, def, baseDmg, knock, stun, hx, hy) {
        var blocking = def.blocking && def.y >= GROUND - 2;
        var dmg = calcDamage(baseDmg, cfg.power, blocking);
        def.hp = Math.max(0, def.hp - dmg);
        var rate = cfg.meterRate || 1;
        att.meter = clamp(att.meter + meterGain(dmg, true) * rate, 0, 100);
        def.meter = clamp(def.meter + meterGain(dmg, false) * rate, 0, 100);
        if (cfg.stamina && blocking) def.stamina = staminaAfter(def.stamina, 6);
        def.vx = att.face * knock * (blocking ? 0.35 : 1);
        def.flash = 8;
        if (!blocking) { def.stun = stun; def.attack = null; }
        sparks(hx, hy, blocking ? '#93c5fd' : '#fde047', blocking ? 8 : 15);
        floaters.push({ x: def.x, y: def.y - 150 * (cfg.scale || 1), text: (blocking ? 'BLOCK -' : '-') + dmg, life: 42, color: blocking ? '#93c5fd' : '#fff' });
        api.beep(blocking ? 240 : 130, blocking ? 0.07 : 0.14);
        if (!blocking && baseDmg >= 11) shake = Math.max(shake, 5);
        if (att.isP1) { score += dmg * 10; api.setScore(score); }
      } function tryMeleeHit(att, def) {
        if (!att.attack || att.hitDone || (att.attack === 'c' && cfg.special === 'projectile')) return;
        var defn = ATTACKS[att.attack];
        var elapsed = (att.attackTotal - att.attackT) * cfg.atkSpeed;
        if (elapsed < defn.startup || elapsed > defn.startup + defn.active) return;
        var dx = (def.x - att.x) * att.face;
        var dy = Math.abs((def.y - 80) - (att.y - 80));
        if (dx > 14 && dx < cfg.range + defn.range && dy < 86 && def.dodgeT <= 0) {
          att.hitDone = true;
          applyHit(att, def, defn.dmg, defn.knock, defn.stun, att.x + att.face * (cfg.range * 0.8), att.y - 92);
        } } function tryDodge(f, dir) {
        if (dir && f.dodgeCd <= 0 && f.stun <= 0 && !f.attack && f.y >= GROUND - 2 && state === 'fight') {
          f.dodgeT = 15; f.dodgeCd = 42; f.vx = dir * 9.5; f.blocking = false;
          if (f.isP1) api.beep(700, 0.06); } }
      function stepFighter(f, opp, inp, dt) { var prev = f.prev;
        // dodge detection: double-tap a direction, or block + tap direction
        [-1, 1].forEach(function (dir) {
          var now = dir < 0 ? inp.left : inp.right, was = dir < 0 ? prev.left : prev.right;
          if (now && !was) { if (inp.down) tryDodge(f, dir);
            else if (f.lastTapDir === dir && frame - f.lastTapFrame <= 17) { tryDodge(f, dir); f.lastTapDir = 0; }
            else { f.lastTapDir = dir; f.lastTapFrame = frame; }
          } });
        if (inp.dodge && !prev.dodge) tryDodge(f, inp.dodge);
        f.face = opp.x >= f.x ? 1 : -1;
        if (f.flash > 0) f.flash -= dt;
        if (f.stun > 0) f.stun -= dt;
        if (f.dodgeT > 0) { f.dodgeT -= dt; f.ghosts.push({ x: f.x, y: f.y, face: f.face, life: 12 }); }
        if (f.dodgeCd > 0) f.dodgeCd -= dt;
        f.ghosts = f.ghosts.filter(function (g) { g.life -= dt; return g.life > 0; });
        if (f.attack) { f.attackT -= dt; if (f.attackT <= 0) f.attack = null; }
        if (cfg.stamina && !f.attack) f.stamina = clamp(f.stamina + 0.5 * dt, 0, 100);
        f.exhausted = cfg.stamina && f.stamina < 18;
        f.blocking = !!inp.down && f.y >= GROUND - 2 && !f.attack && f.stun <= 0 && f.dodgeT <= 0;
        f.crouch = f.blocking;
        var speed = cfg.speed * (f.exhausted ? 0.72 : 1);
        var moving = false;
        if (state === 'fight' && f.stun <= 0 && f.dodgeT <= 0) {
          if (!f.blocking && !f.attack) {
            if (inp.left) { f.x -= speed * dt; moving = true; }
            if (inp.right) { f.x += speed * dt; moving = true; }
            if (inp.up && f.y >= GROUND - 2) { f.vy = -13.2; if (f.isP1) api.beep(440, 0.05); }
          } else if (f.y < GROUND - 2) { // air drift
            if (inp.left) f.x -= speed * 0.7 * dt;
            if (inp.right) f.x += speed * 0.7 * dt; }
          if (inp.a && !prev.a) startAttack(f, 'a');
          else if (inp.b && !prev.b) startAttack(f, 'b');
          else if (inp.c && !prev.c) startAttack(f, 'c');
        } if (moving) f.walk += 0.3 * dt; f.x += f.vx * dt;
        f.vx *= Math.pow(f.y >= GROUND - 2 ? 0.78 : 0.96, dt);
        if (Math.abs(f.vx) < 0.05) f.vx = 0;
        f.vy += 0.72 * dt; f.y += f.vy * dt;
        if (f.y > GROUND) { f.y = GROUND; f.vy = 0; }
        f.x = clamp(f.x, 46, W - 46);
        if (Math.abs(f.x - opp.x) < 44 && Math.abs(f.y - opp.y) < 80) f.x += (f.x < opp.x ? -1.7 : 1.7) * dt;
        tryMeleeHit(f, opp);
        f.prev = { left: inp.left, right: inp.right, up: inp.up, down: inp.down, a: inp.a, b: inp.b, c: inp.c, dodge: inp.dodge };
      } function endRound(winner) {
        if (winner === 1) { wins[0]++; score += 500; }
        if (winner === 2) wins[1]++; api.setScore(score);
        var champ = matchWinner(wins[0], wins[1], 2);
        banner = winner === 0 ? 'DRAW!' : (f1.hp <= 0 || f2.hp <= 0 ? 'K.O.! ' : 'TIME! ') + (winner === 1 ? name1 : name2) + ' WINS!';
        api.beep(winner === 1 ? 880 : 180, 0.3);
        if (champ) { state = 'over'; over = true;
          if (champ === 1) score += 1000; api.setScore(score);
          api.end(score, '🏆 ' + (champ === 1 ? name1 : name2) + ' wins the match ' + wins[0] + '–' + wins[1] +
            '! Press Play again for a rematch.');
        } else { state = 'roundEnd'; stateT = 115;
        } } function update(dt) { frame++;
        if (shake > 0) shake = Math.max(0, shake - dt * 0.7);
        particles = particles.filter(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.12 * dt; p.life -= dt; return p.life > 0; });
        floaters = floaters.filter(function (p) { p.y -= 0.8 * dt; p.life -= dt; return p.life > 0; });
        if (state === 'intro') { stateT -= dt;
          if (stateT <= 30 && banner !== 'FIGHT!') { banner = 'FIGHT!'; api.beep(880, 0.18); }
          if (stateT <= 0) state = 'fight';
          return; } if (state === 'roundEnd') { stateT -= dt;
          if (stateT <= 0) { round++; resetRound(); }
          return; } if (state !== 'fight') return;
        timer -= dt; stepFighter(f1, f2, humanInput(1), dt);
        stepFighter(f2, f1, twoP ? humanInput(2) : aiInput(dt), dt);
        for (var i = projectiles.length - 1; i >= 0; i--) {
          var p = projectiles[i], def = p.owner === f1 ? f2 : f1;
          p.x += p.vx * dt;
          if (Math.random() < 0.8) particles.push({ x: p.x, y: p.y, vx: api.rand(-0.5, 0.5), vy: api.rand(-0.8, 0.2), life: 14, color: p.color, size: 4 });
          var hit = Math.abs(p.x - def.x) < 34 && p.y > def.y - 150 * (cfg.scale || 1) && p.y < def.y - 18;
          if (hit && def.dodgeT <= 0) { projectiles.splice(i, 1);
            var fakeAtt = { face: p.vx > 0 ? 1 : -1, meter: p.owner.meter, isP1: p.owner.isP1 };
            applyHit(fakeAtt, def, p.dmg, 12, 20, p.x, p.y);
            p.owner.meter = fakeAtt.meter;
          } else if (p.x < -30 || p.x > W + 30) projectiles.splice(i, 1);
        }
        if (f1.hp <= 0 || f2.hp <= 0) endRound(roundWinner(f1.hp, f2.hp));
        else if (timer <= 0) endRound(roundWinner(f1.hp, f2.hp));
      }
      /* ---------- drawing ---------- */
      function roundRect(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      } function drawArena() { var g, i;
        if (cfg.arena === 'paper') {
          ctx.fillStyle = '#fdfdf8'; ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = 'rgba(59,130,246,.35)'; ctx.lineWidth = 1;
          for (i = 40; i < H; i += 34) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke(); }
          ctx.strokeStyle = 'rgba(239,68,68,.5)'; ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, H); ctx.stroke();
          ctx.strokeStyle = '#111827'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(30, GROUND + 6); ctx.lineTo(W - 30, GROUND + 6); ctx.stroke();
          return; } if (cfg.arena === 'elements') {
          g = ctx.createLinearGradient(0, 0, W, 0);
          g.addColorStop(0, '#431407'); g.addColorStop(0.5, '#1e293b'); g.addColorStop(1, '#082f49');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(120, 210); ctx.lineTo(250, GROUND); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.moveTo(96, 252); ctx.lineTo(120, 210); ctx.lineTo(146, 252); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.moveTo(470, GROUND); ctx.lineTo(600, 230); ctx.lineTo(W, GROUND); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.moveTo(578, 266); ctx.lineTo(600, 230); ctx.lineTo(624, 266); ctx.closePath(); ctx.fill();
        } else if (cfg.arena === 'ring') {
          ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = 'rgba(250,204,21,.16)'; ctx.beginPath(); ctx.moveTo(210, 0); ctx.lineTo(510, 0); ctx.lineTo(640, GROUND); ctx.lineTo(80, GROUND); ctx.closePath(); ctx.fill();
          for (i = 0; i < 70; i++) { // crowd
            ctx.fillStyle = ['#334155', '#475569', '#7f1d1d', '#1e3a8a'][i % 4];
            ctx.beginPath(); ctx.arc(18 + (i * 53) % 690, 118 + (i * 29) % 70, 7, 0, 7); ctx.fill();
          }
          ctx.fillStyle = '#cbd5e1'; ctx.fillRect(52, GROUND - 8, W - 104, 54);
          ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 5;
          [GROUND - 128, GROUND - 92, GROUND - 56].forEach(function (y) {
            ctx.beginPath(); ctx.moveTo(52, y); ctx.lineTo(W - 52, y); ctx.stroke();
          });
          ctx.fillStyle = '#dc2626'; ctx.fillRect(44, GROUND - 140, 14, 150);
          ctx.fillStyle = '#2563eb'; ctx.fillRect(W - 58, GROUND - 140, 14, 150);
          return; } else if (cfg.arena === 'dojo') {
          g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fef3c7'); g.addColorStop(1, '#f59e0b');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#fff7ed'; ctx.fillRect(90, 70, 150, 190); ctx.fillRect(480, 70, 150, 190);
          ctx.strokeStyle = '#92400e'; ctx.lineWidth = 5; ctx.strokeRect(90, 70, 150, 190); ctx.strokeRect(480, 70, 150, 190);
          ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(W / 2, 140, 46, 0, 7); ctx.fill();
          ctx.fillStyle = '#d6a860'; ctx.fillRect(0, GROUND, W, H - GROUND);
          ctx.strokeStyle = 'rgba(146,64,14,.5)'; ctx.lineWidth = 3;
          for (i = 0; i < W; i += 120) { ctx.beginPath(); ctx.moveTo(i, GROUND); ctx.lineTo(i, H); ctx.stroke(); }
          return; } else if (cfg.arena === 'bamboo') {
          g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#bbf7d0'); g.addColorStop(1, '#166534');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          for (i = 0; i < 16; i++) {
            var bx = 16 + i * 46 + (i % 3) * 8;
            ctx.fillStyle = i % 2 ? '#15803d' : '#22c55e'; ctx.fillRect(bx, 40, 13, GROUND - 30);
            ctx.fillStyle = 'rgba(20,83,45,.65)';
            for (var j = 90; j < GROUND; j += 74) ctx.fillRect(bx, j, 13, 5);
          }
          ctx.fillStyle = '#14532d'; ctx.fillRect(0, GROUND, W, H - GROUND);
          return; } else if (cfg.arena === 'factory') {
          ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#1e293b';
          for (i = 0; i < 6; i++) ctx.fillRect(24 + i * 122, 90, 88, GROUND - 90);
          ctx.fillStyle = '#22d3ee';
          for (i = 0; i < 24; i++) ctx.fillRect(40 + (i * 61) % 650, 120 + (i * 47) % 190, 16, 8);
          ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(0, 66); ctx.lineTo(W, 66); ctx.stroke();
          ctx.fillStyle = '#334155'; ctx.fillRect(0, GROUND, W, H - GROUND);
          ctx.fillStyle = '#f59e0b';
          for (i = 0; i < W; i += 56) ctx.fillRect(i, GROUND + 8, 30, 7);
          return; } else { // street
          g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#312e81'); g.addColorStop(0.65, '#7c3aed'); g.addColorStop(1, '#111827');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(620, 78, 30, 0, 7); ctx.fill();
          for (i = 0; i < 8; i++) {
            var bh = 130 + ((i * 67) % 150);
            ctx.fillStyle = i % 2 ? '#1e1b4b' : '#272254';
            ctx.fillRect(i * 94 - 8, GROUND - bh, 84, bh);
            ctx.fillStyle = 'rgba(253,224,71,.9)';
            for (var wnd = 0; wnd < 6; wnd++) if ((i + wnd) % 2) ctx.fillRect(i * 94 + 6 + (wnd % 3) * 24, GROUND - bh + 18 + Math.floor(wnd / 3) * 36, 12, 16);
          }
          ctx.fillStyle = '#1f2937'; ctx.fillRect(0, GROUND, W, H - GROUND);
          ctx.fillStyle = '#facc15';
          for (i = 10; i < W; i += 74) ctx.fillRect(i, GROUND + 34, 40, 6);
          return; }
        ctx.fillStyle = 'rgba(15,23,42,.85)'; ctx.fillRect(0, GROUND, W, H - GROUND);
      } function limb(x1, y1, x2, y2, color, width) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      } function drawFighter(f, ghost) {
        var s = cfg.scale || 1, pal = f.pal;
        ctx.save(); if (ghost) ctx.globalAlpha = 0.3;
        ctx.translate(f.x, f.y); ctx.scale(f.face * s, s);
        var crouch = f.crouch ? 16 : 0, bob = f.y >= GROUND - 2 && !f.crouch ? Math.sin(frame * 0.14 + (f.isP1 ? 0 : 2)) * 2.4 : 0;
        var hipY = -56 + crouch + bob, shoulderY = -104 + crouch + bob, headY = -128 + crouch + bob;
        var walkSwing = Math.sin(f.walk) * 15;
        var airborne = f.y < GROUND - 4;
        // attack extension 0..1
        var ext = 0; if (f.attack) {
          var defn = ATTACKS[f.attack], elapsed = (f.attackTotal - f.attackT) * cfg.atkSpeed;
          var total = defn.startup + defn.active + defn.recovery;
          ext = Math.sin(clamp(elapsed / total, 0, 1) * Math.PI);
        } var main = f.flash > 0 ? '#ffffff' : pal.main;
        if (cfg.kind === 'stick') {
          ctx.strokeStyle = f.flash > 0 ? '#ef4444' : '#111827'; ctx.lineWidth = 5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(0, headY, 15, 0, 7); ctx.stroke();
          limb(0, shoulderY + 12, 0, hipY, ctx.strokeStyle, 5);
          var legA = airborne ? 18 : walkSwing, legB = airborne ? -12 : -walkSwing;
          limb(0, hipY, legA, -26, ctx.strokeStyle, 5); limb(legA, -26, legA + 4, 0, ctx.strokeStyle, 5);
          limb(0, hipY, legB, -26, ctx.strokeStyle, 5); limb(legB, -26, legB - 4, 0, ctx.strokeStyle, 5);
          var handX = f.blocking ? 15 : 20 + ext * (f.attack === 'b' ? 34 : 42);
          var handY = f.blocking ? shoulderY + 22 : shoulderY + 16 - ext * (f.attack === 'b' ? 26 : 4);
          limb(0, shoulderY + 14, handX, handY, ctx.strokeStyle, 5);
          limb(0, shoulderY + 14, f.blocking ? 13 : -16, shoulderY + 34, ctx.strokeStyle, 5);
          ctx.fillStyle = pal.accent; ctx.fillRect(-15, headY - 18, 30, 7); // headband
          ctx.restore(); return; }
        // shadow handled by caller for the real fighter
        // legs
        var legColor = cfg.kind === 'robot' ? '#334155' : (cfg.kind === 'boxing' ? pal.skin : '#1f2937');
        if (cfg.kind === 'elemental') { // robe
          ctx.fillStyle = main;
          ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(-13, shoulderY); ctx.lineTo(15, shoulderY); ctx.lineTo(23, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pal.accent; ctx.fillRect(-14, hipY - 4, 30, 7);
        } else {
          var lA = airborne ? 16 : walkSwing, lB = airborne ? -14 : -walkSwing;
          limb(0, hipY, lA, -27, legColor, cfg.kind === 'robot' ? 15 : 11);
          limb(lA, -27, lA + 5, -2, legColor, cfg.kind === 'robot' ? 15 : 10);
          limb(0, hipY, lB, -27, legColor, cfg.kind === 'robot' ? 15 : 11);
          limb(lB, -27, lB - 5, -2, legColor, cfg.kind === 'robot' ? 15 : 10);
          ctx.fillStyle = cfg.kind === 'boxing' ? pal.main : '#111827';
          if (cfg.kind === 'boxing') ctx.fillRect(-15, hipY - 16, 32, 24); // shorts
          ctx.fillRect(lA - 3, -7, 17, 7); ctx.fillRect(lB - 8, -7, 17, 7); // shoes
          // torso
          ctx.fillStyle = main;
          if (cfg.kind === 'robot') { roundRect(-24, shoulderY - 6, 48, 58, 9); ctx.fill(); }
          else { roundRect(-18, shoulderY - 4, 38, 54, 12); ctx.fill(); }
          if (cfg.kind === 'martial') { ctx.fillStyle = pal.accent; ctx.fillRect(-18, hipY - 7, 38, 8); }
          if (cfg.kind === 'street') { ctx.fillStyle = pal.accent; ctx.fillRect(-18, shoulderY + 26, 38, 7); }
          if (cfg.kind === 'robot') {
            ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.arc(2, shoulderY + 22, 9, 0, 7); ctx.fill();
            ctx.fillStyle = '#0f172a'; ctx.fillRect(-16, shoulderY + 38, 34, 6);
          } }
        // back arm
        var armColor = cfg.kind === 'robot' ? '#475569' : pal.skin;
        limb(-4, shoulderY + 8, f.blocking ? 12 : -18, shoulderY + (f.blocking ? 30 : 38), armColor, cfg.kind === 'robot' ? 13 : 10);
        // head
        if (cfg.kind === 'robot') {
          ctx.fillStyle = f.flash > 0 ? '#fff' : pal.skin; roundRect(-17, headY - 17, 36, 34, 8); ctx.fill();
          ctx.fillStyle = pal.accent; ctx.fillRect(3, headY - 5, 13, 7); // visor eye
          limb(0, headY - 17, 0, headY - 30, '#64748b', 4);
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, headY - 33, 4.5, 0, 7); ctx.fill();
        } else { ctx.fillStyle = f.flash > 0 ? '#fff' : pal.skin;
          ctx.beginPath(); ctx.arc(1, headY, 16, 0, 7); ctx.fill();
          if (cfg.kind === 'street') { ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.arc(0, headY - 4, 16, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillRect(6, headY - 8, 17, 5); }
          if (cfg.kind === 'martial') { ctx.fillStyle = pal.accent; ctx.fillRect(-16, headY - 13, 33, 7); ctx.fillRect(-20, headY - 10, 6, 16); }
          if (cfg.kind === 'elemental') {
            ctx.fillStyle = pal.accent;
            for (var fi = -1; fi <= 1; fi++) {
              ctx.beginPath(); ctx.moveTo(fi * 9 - 6, headY - 10);
              ctx.lineTo(fi * 9, headY - 30 - Math.sin(frame * 0.3 + fi) * 4);
              ctx.lineTo(fi * 9 + 6, headY - 10); ctx.closePath(); ctx.fill();
            } }
          ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(9, headY - 1, 2.6, 0, 7); ctx.fill();
          if (f.stun > 0) { ctx.font = 'bold 15px system-ui'; ctx.fillText('💫', -8, headY - 24); }
        }
        // front arm / weapon
        var reach = cfg.kind === 'sword' ? 30 : 44;
        var hx = f.blocking ? 17 : 18 + ext * (f.attack === 'b' ? reach * 0.75 : reach);
        var hy = shoulderY + 18 - ext * (f.attack === 'b' ? 30 : f.attack === 'c' ? 16 : 3) + (f.blocking ? 8 : 0);
        if (!f.attack && !f.blocking) { hx = 19; hy = shoulderY + 30 + bob; }
        limb(6, shoulderY + 8, hx, hy, armColor, cfg.kind === 'robot' ? 14 : 10);
        if (cfg.kind === 'boxing') {
          ctx.fillStyle = pal.main; ctx.beginPath(); ctx.arc(hx + 5, hy, 13, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(hx + 1, hy - 5, 5, 0, 7); ctx.fill();
          ctx.fillStyle = pal.main; ctx.beginPath(); ctx.arc(f.blocking ? 14 : -14, shoulderY + 34, 12, 0, 7); ctx.fill();
        } else if (cfg.kind === 'sword') {
          var bladeAng = f.blocking ? -0.5 : -0.9 + ext * 1.7;
          ctx.save(); ctx.translate(hx, hy); ctx.rotate(bladeAng);
          ctx.fillStyle = '#78350f'; ctx.fillRect(-4, -3, 13, 6);
          ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(9, -3.4); ctx.lineTo(58, 0); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
          ctx.restore(); } else if (cfg.kind === 'elemental') {
          ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.arc(hx + 4, hy, 8 + Math.sin(frame * 0.25) * 1.6, 0, 7); ctx.fill();
        } else if (cfg.kind === 'robot') {
          ctx.fillStyle = '#334155'; roundRect(hx - 4, hy - 10, 22, 20, 6); ctx.fill();
          ctx.fillStyle = pal.accent; ctx.fillRect(hx + 12, hy - 3, 6, 6);
        } else {
          ctx.fillStyle = pal.skin; ctx.beginPath(); ctx.arc(hx + 3, hy, 8, 0, 7); ctx.fill();
        } if (f.blocking) {
          ctx.strokeStyle = 'rgba(147,197,253,.9)'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(20, shoulderY + 26, 34, -1.15, 1.15); ctx.stroke();
        } ctx.restore(); }
      function drawBar(x, y, w, frac, color, flip) {
        ctx.fillStyle = 'rgba(2,6,23,.75)'; roundRect(x - 3, y - 3, w + 6, 20, 7); ctx.fill();
        ctx.fillStyle = '#334155'; roundRect(x, y, w, 14, 5); ctx.fill();
        ctx.fillStyle = color;
        var fw = Math.max(0, w * clamp(frac, 0, 1));
        if (fw > 0) { roundRect(flip ? x + w - fw : x, y, fw, 14, 5); ctx.fill(); }
      } function drawHUD() {
        var dark = cfg.arena !== 'paper' && cfg.arena !== 'dojo' && cfg.arena !== 'bamboo';
        ctx.textAlign = 'left'; ctx.font = 'bold 15px system-ui';
        ctx.fillStyle = dark ? '#fff' : '#111827'; ctx.fillText(name1, 22, 30);
        ctx.textAlign = 'right'; ctx.fillText(name2, W - 22, 30);
        var hpColor = function (f) { return f.hp / f.maxHp > 0.45 ? '#22c55e' : f.hp / f.maxHp > 0.22 ? '#f59e0b' : '#ef4444'; };
        drawBar(20, 38, 272, f1.hp / f1.maxHp, hpColor(f1), false);
        drawBar(W - 292, 38, 272, f2.hp / f2.maxHp, hpColor(f2), true);
        // meter (special) bars
        ctx.fillStyle = 'rgba(2,6,23,.7)'; roundRect(20, 60, 190, 11, 5); ctx.fill();
        ctx.fillStyle = canSpecial(f1.meter) ? '#facc15' : '#a16207';
        if (f1.meter > 0) { roundRect(20, 60, 190 * f1.meter / 100, 11, 5); ctx.fill(); }
        ctx.fillStyle = 'rgba(2,6,23,.7)'; roundRect(W - 210, 60, 190, 11, 5); ctx.fill();
        ctx.fillStyle = canSpecial(f2.meter) ? '#facc15' : '#a16207';
        if (f2.meter > 0) { roundRect(W - 210 + 190 * (1 - f2.meter / 100), 60, 190 * f2.meter / 100, 11, 5); ctx.fill(); }
        ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = dark ? '#fde047' : '#92400e';
        ctx.fillText('★ SPECIAL ' + Math.floor(f1.meter) + (canSpecial(f1.meter) ? ' READY!' : '/50'), 22, 84);
        ctx.textAlign = 'right'; ctx.fillText('★ SPECIAL ' + Math.floor(f2.meter) + (canSpecial(f2.meter) ? ' READY!' : '/50'), W - 22, 84);
        if (cfg.stamina) {
          ctx.fillStyle = 'rgba(2,6,23,.7)'; roundRect(20, 90, 150, 9, 4); ctx.fill();
          ctx.fillStyle = f1.exhausted ? '#ef4444' : '#38bdf8'; roundRect(20, 90, 150 * f1.stamina / 100, 9, 4); ctx.fill();
          ctx.fillStyle = 'rgba(2,6,23,.7)'; roundRect(W - 170, 90, 150, 9, 4); ctx.fill();
          ctx.fillStyle = f2.exhausted ? '#ef4444' : '#38bdf8'; roundRect(W - 170 + 150 * (1 - f2.stamina / 100), 90, 150 * f2.stamina / 100, 9, 4); ctx.fill();
          ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#bae6fd'; ctx.fillText('STAMINA', 22, 112);
          ctx.textAlign = 'right'; ctx.fillText('STAMINA', W - 22, 112);
        }
        // round pips + timer
        [0, 1].forEach(function (side) {
          for (var i = 0; i < 2; i++) {
            ctx.beginPath(); ctx.arc(side ? W - 34 - i * 24 : 34 + i * 24, cfg.stamina ? 128 : 102, 8, 0, 7);
            ctx.fillStyle = wins[side] > i ? '#facc15' : 'rgba(100,116,139,.55)'; ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
          } });
        ctx.fillStyle = 'rgba(2,6,23,.8)'; roundRect(W / 2 - 38, 14, 76, 52, 12); ctx.fill();
        ctx.fillStyle = timer < 10 * 60 && state === 'fight' ? '#f87171' : '#fff';
        ctx.font = 'bold 34px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(String(Math.max(0, Math.ceil(timer / 60))), W / 2, 52);
        ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#cbd5e1';
        ctx.fillText('ROUND ' + round, W / 2, 82);
      } function draw() { ctx.save();
        if (shake > 0) ctx.translate(api.rand(-shake, shake), api.rand(-shake, shake) * 0.6);
        drawArena();
        [f1, f2].forEach(function (f) {
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.beginPath(); ctx.ellipse(f.x, GROUND + 10, 34, 9, 0, 0, 7); ctx.fill();
          f.ghosts.forEach(function (g) { var keep = { x: f.x, y: f.y, face: f.face }; f.x = g.x; f.y = g.y; f.face = g.face; drawFighter(f, true); f.x = keep.x; f.y = keep.y; f.face = keep.face; });
        }); drawFighter(f2, false); drawFighter(f1, false);
        projectiles.forEach(function (p) {
          ctx.save(); ctx.translate(p.x, p.y);
          if (p.kind === 'rocket') {
            ctx.fillStyle = '#475569'; roundRect(-16, -9, 32, 18, 7); ctx.fill();
            ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.vx > 0 ? -20 : 20, 0, 8, 0, 7); ctx.fill();
          } else {
            var g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, p.color); g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 24, 0, 7); ctx.fill();
            ctx.font = '20px system-ui'; ctx.textAlign = 'center';
            ctx.fillText(p.kind === 'fire' ? '🔥' : '❄️', 0, 7);
          } ctx.restore(); });
        particles.forEach(function (p) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); });
        ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
        floaters.forEach(function (p) { ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); });
        ctx.restore(); drawHUD(); ctx.textAlign = 'center';
        if (state === 'intro' || state === 'roundEnd' || state === 'over') {
          ctx.fillStyle = 'rgba(2,6,23,.42)'; ctx.fillRect(0, H / 2 - 78, W, 138);
          ctx.fillStyle = banner === 'FIGHT!' ? '#4ade80' : '#fde047';
          ctx.font = 'bold 52px system-ui'; ctx.fillText(banner, W / 2, H / 2 - 6);
          ctx.fillStyle = '#fff'; ctx.font = '16px system-ui';
          ctx.fillText(state === 'over' ? 'Press ↻ Restart / Play again for a rematch'
            : state === 'roundEnd' ? 'Score ' + wins[0] + '–' + wins[1] + ' — next round…'
            : cfg.emoji + ' ' + cfg.objective, W / 2, H / 2 + 34);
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
  root.GL_LOGIC.fight.variants = Object.keys(VARIANTS); })();
