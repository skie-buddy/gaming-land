window.GL_GAMES = window.GL_GAMES || {};
window.GL_GAMES['farm'] = function (el, api) {
  'use strict';
  var diff = api.difficulty || 'normal';
  var GOAL = diff === 'easy' ? 300 : diff === 'hard' ? 800 : 500;
  var startCoins = diff === 'easy' ? 120 : diff === 'hard' ? 70 : 90;
  var COLS = 6, ROWS = 4, DAY_MS = 20000; // one in-game day ≈ 20s
  var CROPS = {
    wheat:    { icon: '🌾', name: 'Wheat',    seed: 10, sell: 26,  days: 1,   season: 'spring' },
    carrot:   { icon: '🥕', name: 'Carrot',   seed: 15, sell: 42,  days: 1.5, season: 'spring' },
    tomato:   { icon: '🍅', name: 'Tomato',   seed: 25, sell: 75,  days: 2,   season: 'summer' },
    corn:     { icon: '🌽', name: 'Corn',     seed: 30, sell: 95,  days: 2.5, season: 'summer' },
    pumpkin:  { icon: '🎃', name: 'Pumpkin',  seed: 45, sell: 150, days: 3,   season: 'autumn' },
    sunflower:{ icon: '🌻', name: 'Sunflower',seed: 35, sell: 115, days: 2,   season: 'summer' }
  };
  var SEASONS = [
    { id: 'spring', label: '🌸 Spring', sky: 'linear-gradient(#a5d6a7,#e8f5e9)', grow: 1.15, rain: 0.35 },
    { id: 'summer', label: '☀️ Summer', sky: 'linear-gradient(#81d4fa,#fff9c4)', grow: 1.3, rain: 0.15 },
    { id: 'autumn', label: '🍂 Autumn', sky: 'linear-gradient(#ffcc80,#efebe9)', grow: 0.95, rain: 0.3 },
    { id: 'winter', label: '❄️ Winter', sky: 'linear-gradient(#b0bec5,#eceff1)', grow: 0.55, rain: 0.45 }
  ];
  el.innerHTML =
    '<div id="fm-wrap" style="font-family:system-ui,sans-serif;color:#263238;max-width:720px;margin:0 auto;border-radius:16px;padding:14px;transition:background 1s">' +
    '<div id="fm-hud" style="font-weight:800;font-size:16px;text-align:center;line-height:1.55"></div>' +
    '<div style="height:10px;background:rgba(0,0,0,.15);border-radius:6px;overflow:hidden;margin:8px 0 12px">' +
    '<div id="fm-day" style="height:100%;width:0%;background:linear-gradient(90deg,#ffb300,#ff7043)"></div></div>' +
    '<div id="fm-tools" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:12px"></div>' +
    '<div id="fm-grid" style="display:grid;grid-template-columns:repeat(' + COLS + ',1fr);gap:8px"></div>' +
    '<div id="fm-msg" style="text-align:center;min-height:24px;margin-top:12px;font-size:15px;font-weight:600"></div>' +
    '<div id="fm-goals" style="text-align:center;font-size:13px;opacity:.85;margin-top:2px"></div></div>' +
    '<style>.fm-tool{background:#fff;border:2px solid transparent;border-radius:12px;padding:8px 10px;font-weight:700;cursor:pointer;font-size:14px;box-shadow:0 2px 6px rgba(0,0,0,.15)}' +
    '.fm-tool.sel{border-color:#2e7d32;background:#e8f5e9}' +
    '.fm-plot{aspect-ratio:1;border:0;border-radius:14px;cursor:pointer;font-size:clamp(24px,6vw,40px);position:relative;' +
    'background:linear-gradient(#8d6e63,#6d4c41);box-shadow:inset 0 -6px 0 rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;padding:0}' +
    '.fm-plot.wet{background:linear-gradient(#5d4037,#4e342e)}' +
    '.fm-plot.ready{background:linear-gradient(#aed581,#7cb342);animation:fmPulse 1s infinite alternate}' +
    '@keyframes fmPulse{from{transform:scale(1)}to{transform:scale(1.05)}}' +
    '.fm-tag{position:absolute;bottom:3px;right:5px;font-size:11px;font-weight:800;color:#fff;text-shadow:0 1px 2px #000}</style>';
  var wrap = el.querySelector('#fm-wrap'), hud = el.querySelector('#fm-hud'), dayBar = el.querySelector('#fm-day');
  var toolsEl = el.querySelector('#fm-tools'), grid = el.querySelector('#fm-grid');
  var msg = el.querySelector('#fm-msg'), goalsEl = el.querySelector('#fm-goals');
  var coins, day, dayProgress, tool, plots, harvested, earned, paused, won, timer, lastTick;

  // Build tool buttons: one per crop + water + harvest hint
  var toolBtns = {};
  Object.keys(CROPS).forEach(function (key) {
    var c = CROPS[key], b = document.createElement('button');
    b.className = 'fm-tool'; b.textContent = c.icon + ' ' + c.name + ' ' + c.seed + '🪙';
    b.title = 'Sells for ' + c.sell + ' coins · loves ' + c.season;
    b.addEventListener('click', function () { tool = key; syncTools(); api.beep(700, 0.04); });
    toolsEl.appendChild(b); toolBtns[key] = b;
  });
  var waterBtn = document.createElement('button');
  waterBtn.className = 'fm-tool'; waterBtn.textContent = '💧 Water (free)';
  waterBtn.addEventListener('click', function () { tool = 'water'; syncTools(); api.beep(900, 0.04); });
  toolsEl.appendChild(waterBtn); toolBtns.water = waterBtn;
  function syncTools() {
    Object.keys(toolBtns).forEach(function (k) { toolBtns[k].classList.toggle('sel', k === tool); });
  }

  function season() { return SEASONS[Math.floor((day - 1) / 7) % 4]; } // season turns every 7 days
  function reset() {
    coins = startCoins; day = 1; dayProgress = 0; tool = 'wheat';
    harvested = 0; earned = 0; paused = false; won = false;
    plots = [];
    grid.innerHTML = '';
    for (var i = 0; i < COLS * ROWS; i++) {
      var plot = { crop: null, growth: 0, watered: false, btn: document.createElement('button') };
      plot.btn.className = 'fm-plot';
      (function (p) { p.btn.addEventListener('click', function () { tapPlot(p); }); })(plot);
      plots.push(plot); grid.appendChild(plot.btn);
    }
    api.setScore(coins); syncTools(); renderAll();
    msg.textContent = '🌱 Pick a seed, tap soil to plant, then 💧 water it. Golden plots are ready to harvest!';
  }
  function stageIcon(p) {
    if (!p.crop) return '🟫';
    var c = CROPS[p.crop];
    if (p.growth >= 1) return c.icon;
    if (p.growth > 0.66) return '🌿';
    if (p.growth > 0.3) return '🌱';
    return '·';
  }
  function renderPlot(p) {
    p.btn.innerHTML = stageIcon(p) +
      (p.crop && p.growth < 1 ? '<span class="fm-tag">' + (p.watered ? '💧' : '🏜️') + Math.floor(p.growth * 100) + '%</span>' : '') +
      (p.crop && p.growth >= 1 ? '<span class="fm-tag">✨ tap!</span>' : '');
    p.btn.className = 'fm-plot' + (p.crop && p.growth >= 1 ? ' ready' : p.watered ? ' wet' : '');
  }
  function renderAll() {
    plots.forEach(renderPlot);
    wrap.style.background = season().sky;
    hud.innerHTML = '🪙 ' + coins + ' coins &nbsp;·&nbsp; ' + season().label + ' &nbsp;·&nbsp; 📅 Day ' + day +
      ' &nbsp;·&nbsp; 🧺 Harvested ' + harvested;
    dayBar.style.width = (dayProgress * 100) + '%';
    goalsEl.textContent = '🎯 Goal: reach ' + GOAL + ' coins' + (won ? ' — achieved! Keep farming as long as you like 🌻' :
      ' (' + Math.max(0, GOAL - coins) + ' to go)') + ' · Crops grow faster in their favourite season · Rain waters everything free';
    api.setInfo('Farm Builder · ' + season().label + ' Day ' + day + ' · ' + coins + '/' + GOAL + ' coins');
  }
  function tapPlot(p) {
    if (paused) return;
    // Ready crop: any tap harvests
    if (p.crop && p.growth >= 1) {
      var c = CROPS[p.crop];
      var bonus = season().id === c.season ? Math.round(c.sell * 0.25) : 0;
      coins += c.sell + bonus; earned += c.sell + bonus; harvested++;
      msg.textContent = '🧺 Harvested ' + c.icon + ' ' + c.name + ' for ' + (c.sell + bonus) + '🪙' +
        (bonus ? ' (incl. +' + bonus + ' season bonus!)' : '') + ' Balance: ' + coins + '🪙';
      p.crop = null; p.growth = 0; p.watered = false;
      api.setScore(coins); api.beep(1175, 0.12);
      renderAll(); checkGoal(); return;
    }
    if (tool === 'water') {
      if (!p.crop) { msg.textContent = '💧 Plant a seed first, then water it.'; return; }
      if (p.watered) { msg.textContent = '💧 Already watered — it’s happily growing.'; return; }
      p.watered = true; msg.textContent = '💧 Watered! Dry crops barely grow, so keep them moist.';
      api.beep(950, 0.08); renderAll(); return;
    }
    if (p.crop) { msg.textContent = '🌱 ' + CROPS[p.crop].name + ' is growing (' + Math.floor(p.growth * 100) + '%). ' + (p.watered ? 'Nicely watered.' : 'It looks thirsty — 💧 water it!'); return; }
    var crop = CROPS[tool];
    if (coins < crop.seed) {
      msg.textContent = '🪙 Not enough coins for ' + crop.name + ' (' + crop.seed + '). Harvest something or plant wheat.';
      api.beep(180, 0.12); return;
    }
    coins -= crop.seed;
    p.crop = tool; p.growth = 0.02; p.watered = false;
    msg.textContent = crop.icon + ' Planted ' + crop.name + '! Now select 💧 Water and tap it. Sells for ' + crop.sell + '🪙.';
    api.setScore(coins); api.beep(620, 0.07); renderAll();
  }
  function checkGoal() {
    if (!won && coins >= GOAL) {
      won = true;
      msg.textContent = '🏆 Goal reached — ' + coins + ' coins! You can keep farming, or Restart for a new season.';
      api.beep(880, 0.18);
      api.end(coins, '🌻 Farm goal smashed! ' + coins + ' coins on day ' + day + ' with ' + harvested +
        ' harvests. Keep playing to grow an even bigger farm!');
      renderAll();
    }
  }
  function newDay() {
    day++;
    var rained = Math.random() < season().rain;
    plots.forEach(function (p) {
      if (rained && p.crop && p.growth < 1) p.watered = true;
      else if (p.crop) p.watered = false; // soil dries overnight
    });
    if (day % 7 === 1 && day > 1) msg.textContent = season().label + ' has arrived! ' +
      (season().id === 'winter' ? 'Crops grow slowly — wheat and patience, farmer. ❄️' : 'New season, new favourite crops.');
    else if (rained) msg.textContent = '🌧️ Rain overnight — every crop is watered free. Day ' + day + ' begins!';
    else msg.textContent = '🌅 Day ' + day + ' (' + season().label + '). Soil dried overnight — water your crops!';
    api.beep(760, 0.09);
  }
  function tick() {
    var now = Date.now(), dt = Math.min(1000, now - lastTick); lastTick = now;
    if (paused) return;
    var frac = dt / DAY_MS;
    dayProgress += frac;
    var s = season();
    plots.forEach(function (p) {
      if (!p.crop || p.growth >= 1) return;
      var c = CROPS[p.crop];
      var rate = (1 / c.days) * s.grow * (s.id === c.season ? 1.35 : 1) * (p.watered ? 1 : 0.12);
      var before = p.growth;
      p.growth = Math.min(1, p.growth + rate * frac);
      if (before < 1 && p.growth >= 1) { msg.textContent = '✨ ' + c.icon + ' ' + c.name + ' is ready — tap it to harvest!'; api.beep(1046, 0.1); }
    });
    if (dayProgress >= 1) { dayProgress -= 1; newDay(); }
    renderAll();
  }
  reset();
  lastTick = Date.now();
  timer = setInterval(tick, 250);
  if (api.onPause) api.onPause(function () { paused = true; });
  if (api.onResume) api.onResume(function () { paused = false; lastTick = Date.now(); });
  if (api.onRestart) api.onRestart(function () { reset(); });
  return function cleanup() {
    clearInterval(timer);
    el.innerHTML = '';
  };
};
