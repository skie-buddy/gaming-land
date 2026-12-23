/* Gaming Land — original card battlers: monster-cards, elemental-cards, hero-duel, spell-battle.
   Shared engine. Pure logic exposed as window.GL_LOGIC.cards (loadable in Node with a window stub). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  root.GL_GAMES = root.GL_GAMES || {};
  root.GL_LOGIC = root.GL_LOGIC || {};

  /* ---------- deck data: [name, emoji, cost, atk, hp, ability, tag] / spells [name, emoji, cost, effect, tag] ----------
     abilities: taunt shield charge heal burn draw buff lifesteal ''   effects: dmgN aoeN healN drawN buffN burnN shieldall */
  function D(name, emoji, desc, power, creatures, spells) {
    return { name: name, emoji: emoji, desc: desc, power: power, creatures: creatures, spells: spells };
  }
  function P(name, emoji, cost, kind, amt) { return { name: name, emoji: emoji, cost: cost, kind: kind, amt: amt }; }

  var GAMES = {
    'monster-cards': { title: 'Monster Cards', heroHp: 30, combo: 'Pack Synergy: a monster sharing a tag with one on your board enters +1/+1.', decks: [
      D('Beast Pack', '🦁', 'Fast beasts, charge and pack buffs.', P('Claw Swipe', '🐾', 2, 'dmg', 1),
        [['Cub Scout','🐺',1,2,1,'charge','beast'],['Thorn Boar','🐗',2,2,3,'taunt','beast'],['Sky Hawk','🦅',2,3,2,'','bird'],
         ['River Hippo','🦛',3,3,5,'taunt','beast'],['Ember Fox','🦊',3,4,3,'burn','beast'],['Alpha Lion','🦁',5,5,5,'buff','beast'],
         ['Storm Roc','🦉',5,6,4,'charge','bird'],['Ancient Mammoth','🦣',7,7,9,'taunt','beast']],
        [['Roar','📣',1,'buff2','beast'],['Pounce','🐆',2,'dmg3','beast'],['Stampede','🐘',4,'aoe2','beast'],['Wild Feast','🍖',3,'heal6','beast']]),
      D('Undead Horde', '💀', 'Shields, lifesteal and endless draw.', P('Soul Drain', '👻', 2, 'drain', 1),
        [['Bone Pup','🦴',1,1,2,'shield','undead'],['Grave Rat','🐀',1,2,1,'draw','undead'],['Crypt Guard','🛡️',2,1,4,'taunt','undead'],
         ['Wailing Banshee','👻',3,3,3,'burn','spirit'],['Vampire Bat','🦇',3,3,2,'lifesteal','undead'],['Plague Zombie','🧟',4,4,5,'','undead'],
         ['Death Knight','💀',6,6,6,'shield','undead'],['Bone Dragon','🐉',8,8,8,'burn','undead']],
        [['Soul Harvest','🔮',2,'draw2','spirit'],['Grave Chill','❄️',2,'dmg3','spirit'],['Dark Ritual','🕯️',3,'buff3','undead'],['Plague Wave','☣️',5,'aoe3','undead']]),
      D('Dragonflight', '🐉', 'Huge dragons and hero burn.', P('Dragon Breath', '🔥', 2, 'burn', 1),
        [['Whelp','🐣',1,2,1,'charge','dragon'],['Cave Drake','🦎',2,2,3,'','dragon'],['Ember Wyrm','🔥',3,4,3,'burn','dragon'],
         ['Frost Drake','🧊',4,4,5,'shield','dragon'],['Sky Serpent','🐍',4,5,4,'charge','dragon'],['Magma Dragon','🌋',6,6,7,'taunt','dragon'],
         ['Storm Dragon','⚡',7,7,7,'burn','dragon'],['Elder Wyrm','🐲',9,10,10,'taunt','dragon']],
        [['Fireball','☄️',3,'dmg4','dragon'],['Dragon Roar','📢',2,'buff2','dragon'],['Inferno','🌋',5,'aoe3','dragon'],['Hoard','💎',2,'draw2','dragon']])
    ]},
    'elemental-cards': { title: 'Elemental Cards', heroHp: 30, combo: 'Element Synergy: play a card matching an element on your board for +1/+1 (creatures) or +1 power (spells).', decks: [
      D('Flame Court', '🔥', 'Burn everything, fast.', P('Ember Bolt', '🔥', 2, 'burn', 1),
        [['Spark Imp','✨',1,2,1,'charge','fire'],['Cinder Hound','🐕',2,3,2,'','fire'],['Lava Golem','🌋',3,3,5,'taunt','earth'],
         ['Flame Dancer','💃',3,4,3,'burn','fire'],['Magma Giant','🗿',5,5,6,'taunt','earth'],['Phoenix','🦅',5,5,4,'heal','fire'],
         ['Inferno Lord','👹',7,7,7,'burn','fire'],['World Ember','☀️',9,9,9,'shield','fire']],
        [['Flame Lance','🔱',2,'dmg3','fire'],['Firestorm','🌪️',4,'aoe2','fire'],['Kindle','🕯️',1,'draw1','fire'],['Molten Skin','🛡️',2,'buff2','earth']]),
      D('Tide Court', '🌊', 'Healing, shields and control.', P('Healing Rain', '🌧️', 2, 'heal', 2),
        [['Bubble Sprite','🫧',1,1,2,'shield','water'],['Reef Crab','🦀',2,2,4,'taunt','water'],['Mist Serpent','🐍',3,3,4,'','water'],
         ['Coral Guardian','🪸',4,3,7,'taunt','water'],['Tide Caller','🧜',4,4,4,'draw','water'],['Frost Leviathan','🐋',6,6,8,'shield','water'],
         ['Storm Kraken','🦑',7,8,7,'burn','water'],['Ocean Ancient','🐢',8,7,11,'taunt','water']],
        [['Ice Shard','🧊',2,'dmg3','water'],['Tidal Wave','🌊',5,'aoe3','water'],['Spring','💧',2,'heal7','water'],['Deep Insight','🔭',3,'draw2','water']]),
      D('Storm Court', '⚡', 'Charge, draw and lightning.', P('Static Shock', '⚡', 2, 'dmg', 1),
        [['Volt Mouse','🐭',1,2,1,'charge','storm'],['Wind Sprite','🍃',1,1,1,'draw','storm'],['Thunder Wolf','🐺',3,4,3,'charge','storm'],
         ['Cloud Giant','☁️',5,5,6,'taunt','storm'],['Lightning Djinn','🧞',5,6,5,'burn','storm'],['Tempest Eagle','🦅',4,5,3,'charge','storm'],
         ['Storm Titan','⛈️',8,8,9,'shield','storm'],['Zephyr Dragon','🐉',7,7,6,'charge','storm']],
        [['Lightning Bolt','⚡',2,'dmg3','storm'],['Chain Lightning','🔗',4,'aoe2','storm'],['Tailwind','💨',2,'buff2','storm'],['Eye of Storm','👁️',3,'draw2','storm']])
    ]},
    'hero-duel': { title: 'Hero Duel', heroHp: 32, combo: 'Class Synergy: same-class allies on board grant +1/+1. Hero powers matter here!', decks: [
      D('Knight Order', '⚔️', 'Taunts, armor and honour.', P('Rally Armour', '🛡️', 2, 'armor', 3),
        [['Squire','🧒',1,1,2,'shield','knight'],['Footman','💂',2,2,3,'taunt','knight'],['Archer','🏹',2,3,2,'burn','knight'],
         ['Paladin','✨',4,4,5,'heal','knight'],['Shieldmaiden','🛡️',3,2,6,'taunt','knight'],['Cavalry','🐴',4,5,3,'charge','knight'],
         ['Champion','🏆',6,6,7,'shield','knight'],['Grand Marshal','👑',8,8,9,'buff','knight']],
        [['Holy Light','🌟',2,'heal6','knight'],['Smite','🔨',3,'dmg4','knight'],['Battle Standard','🚩',2,'buff2','knight'],['War Council','📜',3,'draw2','knight']]),
      D('Shadow Rogues', '🗡️', 'Charge, burn and sneaky draw.', P('Poison Dart', '🎯', 2, 'burn', 1),
        [['Pickpocket','🦝',1,2,1,'draw','rogue'],['Cutpurse','🗡️',2,3,2,'charge','rogue'],['Smoke Assassin','🥷',3,4,2,'charge','rogue'],
         ['Poisoner','🧪',3,3,3,'burn','rogue'],['Shadow Dancer','💃',4,5,4,'lifesteal','rogue'],['Night Panther','🐆',4,5,3,'charge','rogue'],
         ['Spymaster','🕵️',5,4,6,'draw','rogue'],['Shadow Lord','👤',7,8,6,'charge','rogue']],
        [['Backstab','🔪',2,'dmg4','rogue'],['Smoke Bomb','💨',3,'aoe2','rogue'],['Vanish','🌫️',1,'draw1','rogue'],['Venom Coat','☠️',2,'buff3','rogue']]),
      D('Arcane Mages', '🔮', 'Big spells and card draw.', P('Arcane Missile', '✨', 2, 'dmg', 1),
        [['Apprentice','🧑‍🎓',1,1,2,'draw','mage'],['Mana Wyrm','🐛',2,2,3,'shield','mage'],['Battle Mage','🧙',3,3,4,'burn','mage'],
         ['Golem','🗿',4,3,7,'taunt','mage'],['Pyromancer','🔥',5,6,4,'burn','mage'],['Frost Archmage','❄️',6,5,7,'shield','mage'],
         ['Archmage','🧙‍♂️',7,7,7,'draw','mage'],['Arcane Titan','🔮',9,9,10,'taunt','mage']],
        [['Fireball','☄️',4,'dmg5','mage'],['Arcane Intellect','📚',3,'draw2','mage'],['Blizzard','🌨️',5,'aoe3','mage'],['Mirror Image','🪞',2,'buff2','mage']])
    ]},
    'spell-battle': { title: 'Spell Battle', heroHp: 28, combo: 'Spell Chain: your 2nd+ spell each turn gains +1 power. School synergy also applies.', decks: [
      D('Pyromancers', '🔥', 'Chain fire spells to the face.', P('Kindle', '🕯️', 1, 'draw', 1),
        [['Ember Adept','🧑‍🚀',2,2,3,'burn','fire'],['Flame Golem','🌋',4,4,6,'taunt','fire'],['Phoenix Chick','🐣',3,3,3,'heal','fire'],
         ['Magma Hound','🐕',3,4,3,'charge','fire'],['Inferno Sage','🧙',6,6,6,'burn','fire'],['Ash Titan','🗿',7,7,8,'taunt','fire']],
        [['Spark','✨',1,'dmg2','fire'],['Firebolt','🔥',2,'dmg3','fire'],['Flame Wave','🌊',4,'aoe2','fire'],['Pyroblast','☄️',6,'dmg7','fire'],
         ['Combustion','💥',3,'burn4','fire'],['Warmth','🧣',2,'heal5','fire']]),
      D('Frostweavers', '❄️', 'Shields, healing and freeze-burn.', P('Frost Armour', '🧊', 2, 'armor', 3),
        [['Snow Sprite','⛄',1,1,3,'shield','frost'],['Ice Wolf','🐺',3,3,4,'charge','frost'],['Glacier Guard','🧊',4,3,8,'taunt','frost'],
         ['Winter Witch','🧙‍♀️',5,5,5,'draw','frost'],['Frost Dragon','🐉',7,7,8,'shield','frost'],['Avalanche Giant','🏔️',8,8,9,'taunt','frost']],
        [['Frostbolt','❄️',2,'dmg3','frost'],['Blizzard','🌨️',5,'aoe3','frost'],['Ice Barrier','🛡️',2,'shieldall','frost'],['Deep Freeze','🥶',4,'dmg5','frost'],
         ['Snowmelt','💧',2,'draw2','frost'],['Winter Blessing','🌟',3,'heal7','frost']]),
      D('Nature Druids', '🌿', 'Buff a wide board, heal up.', P('Regrowth', '🌱', 2, 'heal', 2),
        [['Sapling','🌱',1,1,2,'heal','nature'],['Thorn Wolf','🐺',2,3,2,'charge','nature'],['Moss Bear','🐻',3,3,5,'taunt','nature'],
         ['Dryad','🧚',3,2,4,'buff','nature'],['Ancient Treant','🌳',6,6,9,'taunt','nature'],['Forest Dragon','🐲',7,7,7,'heal','nature']],
        [['Thorns','🌹',1,'dmg2','nature'],['Wild Growth','🌿',2,'buff2','nature'],['Healing Touch','💚',3,'heal8','nature'],['Starfall','🌠',5,'aoe3','nature'],
         ['Moonfire','🌙',2,'burn3','nature'],['Innervate','⚡',1,'draw1','nature']])
    ]}
  };

  var ABILITY_TEXT = { taunt: 'Taunt', shield: 'Shield', charge: 'Charge', heal: 'Battlecry: heal hero 3',
    burn: 'Battlecry: 2 dmg to enemy hero', draw: 'Battlecry: draw a card', buff: 'Battlecry: other allies +1/+1',
    lifesteal: 'Lifesteal', '': '' };
  function effectText(e) {
    var m = /^([a-z]+)(\d*)$/.exec(e), k = m[1], n = m[2];
    return { dmg: 'Deal ' + n + ' dmg (choose target)', aoe: 'Deal ' + n + ' dmg to all enemy minions',
      heal: 'Heal your hero ' + n, draw: 'Draw ' + n + ' card(s)', buff: 'Give a friendly minion +' + n + '/+' + n,
      burn: 'Deal ' + n + ' dmg to enemy hero', shieldall: 'Give your minions Shield' }[k] || e;
  }
  function effectKind(e) { return /^([a-z]+)/.exec(e)[1]; }
  function effectAmt(e) { var m = /(\d+)$/.exec(e); return m ? +m[1] : 0; }
  function needsTarget(card) {
    if (card.type !== 'spell') return false;
    var k = effectKind(card.effect); return k === 'dmg' || k === 'buff';
  }

  /* ---------- pure logic ---------- */
  var uidSeq = 1;
  function shuffle(a, rng) {
    rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function buildDeck(gameId, deckIdx, rng) {
    var deck = GAMES[gameId].decks[deckIdx], cards = [];
    deck.creatures.forEach(function (c) { for (var i = 0; i < 2; i++) cards.push({ uid: uidSeq++, type: 'creature',
      name: c[0], emoji: c[1], cost: c[2], atk: c[3], hp: c[4], maxHp: c[4], ability: c[5], tag: c[6] }); });
    deck.spells.forEach(function (s) { for (var i = 0; i < 2; i++) cards.push({ uid: uidSeq++, type: 'spell',
      name: s[0], emoji: s[1], cost: s[2], effect: s[3], tag: s[4] }); });
    return shuffle(cards, rng);
  }
  function makePlayer(gameId, deckIdx, rng) {
    var g = GAMES[gameId], d = g.decks[deckIdx];
    return { hp: g.heroHp, maxHp: g.heroHp, armor: 0, energy: 0, maxEnergy: 0, fatigue: 0,
      deckIdx: deckIdx, deckName: d.name, heroEmoji: d.emoji, power: d.power,
      deck: buildDeck(gameId, deckIdx, rng), hand: [], board: [], spellsTurn: 0, usedPower: false };
  }
  function drawCards(state, pi, n) {
    var p = state.players[pi];
    for (var i = 0; i < n; i++) {
      if (!p.deck.length) { p.fatigue++; damageHero(state, pi, p.fatigue); log(state, p.deckName + ' fatigue ' + p.fatigue + '!'); }
      else if (p.hand.length < 10) p.hand.push(p.deck.pop());
      else log(state, 'Hand full — a card burned.');
    }
  }
  function log(state, s) { state.log.push(s); if (state.log.length > 30) state.log.shift(); }
  function createGame(gameId, deckIdxs, rng) {
    var state = { gameId: gameId, players: [makePlayer(gameId, deckIdxs[0], rng), makePlayer(gameId, deckIdxs[1], rng)],
      turn: 0, turnCount: 1, over: false, winner: null, log: [] };
    drawCards(state, 0, 3); drawCards(state, 1, 4); /* P2 compensation */
    startTurn(state);
    return state;
  }
  function startTurn(state) {
    var p = state.players[state.turn];
    p.maxEnergy = Math.min(10, p.maxEnergy + 1); p.energy = p.maxEnergy;
    p.spellsTurn = 0; p.usedPower = false;
    p.board.forEach(function (m) { m.ready = true; });
    drawCards(state, state.turn, 1);
    checkWinner(state);
  }
  function endTurn(state) {
    if (state.over) return state;
    state.turn = 1 - state.turn; if (state.turn === 0) state.turnCount++;
    startTurn(state); return state;
  }
  function damageHero(state, pi, dmg) {
    var p = state.players[pi], absorbed = Math.min(p.armor, dmg);
    p.armor -= absorbed; p.hp -= (dmg - absorbed);
  }
  function healHero(state, pi, amt) { var p = state.players[pi]; p.hp = Math.min(p.maxHp, p.hp + amt); }
  function damageMinion(m, dmg) {
    if (dmg <= 0) return 0;
    if (m.ability === 'shield' && !m.shieldUsed) { m.shieldUsed = true; return 0; }
    m.hp -= dmg; return dmg;
  }
  function cleanup(state) {
    state.players.forEach(function (p) { p.board = p.board.filter(function (m) { return m.hp > 0; }); });
    checkWinner(state);
  }
  function checkWinner(state) {
    var a = state.players[0].hp, b = state.players[1].hp;
    if (a <= 0 || b <= 0) { state.over = true; state.winner = a <= 0 && b <= 0 ? -1 : (a <= 0 ? 1 : 0); }
    return state.winner;
  }
  function synergy(state, pi, card) {
    return state.players[pi].board.some(function (m) { return m.tag === card.tag; });
  }
  /* target: {side:'enemy'|'ally', idx:-1 hero | board index} or null. Returns {ok,error,combo} */
  function playCard(state, pi, handIdx, target) {
    var p = state.players[pi], foe = state.players[1 - pi], card = p.hand[handIdx];
    if (state.over || state.turn !== pi) return { ok: false, error: 'Not your turn' };
    if (!card) return { ok: false, error: 'No card' };
    if (card.cost > p.energy) return { ok: false, error: 'Not enough energy' };
    if (card.type === 'creature' && p.board.length >= 7) return { ok: false, error: 'Board full (7)' };
    if (needsTarget(card)) {
      var k = effectKind(card.effect);
      if (!target) return { ok: false, error: 'Choose a target' };
      if (k === 'dmg' && target.side === 'enemy' && target.idx >= foe.board.length) return { ok: false, error: 'Bad target' };
      if (k === 'buff' && (target.side !== 'ally' || !p.board[target.idx])) return { ok: false, error: 'Buff a friendly minion' };
    }
    p.hand.splice(handIdx, 1); p.energy -= card.cost;
    var combo = synergy(state, pi, card);
    if (card.type === 'creature') {
      var m = { uid: card.uid, name: card.name, emoji: card.emoji, cost: card.cost, atk: card.atk, hp: card.hp,
        maxHp: card.maxHp, ability: card.ability, tag: card.tag, ready: card.ability === 'charge', shieldUsed: false };
      if (combo) { m.atk += 1; m.hp += 1; m.maxHp += 1; }
      p.board.push(m);
      log(state, p.deckName + ' played ' + m.emoji + ' ' + m.name + (combo ? ' (synergy +1/+1!)' : ''));
      if (m.ability === 'heal') healHero(state, pi, 3);
      else if (m.ability === 'burn') damageHero(state, 1 - pi, 2);
      else if (m.ability === 'draw') drawCards(state, pi, 1);
      else if (m.ability === 'buff') p.board.forEach(function (o) { if (o !== m) { o.atk++; o.hp++; o.maxHp++; } });
    } else {
      var kind = effectKind(card.effect), amt = effectAmt(card.effect);
      var chain = state.gameId === 'spell-battle' && p.spellsTurn > 0;
      if ((combo || chain) && ['dmg','aoe','heal','buff','burn'].indexOf(kind) >= 0) amt += 1;
      p.spellsTurn++;
      log(state, p.deckName + ' cast ' + card.emoji + ' ' + card.name + (chain ? ' (spell chain +1!)' : combo ? ' (synergy +1!)' : ''));
      if (kind === 'dmg') {
        if (target.idx === -1) damageHero(state, 1 - pi, amt);
        else damageMinion(foe.board[target.idx], amt);
      } else if (kind === 'aoe') foe.board.slice().forEach(function (o) { damageMinion(o, amt); });
      else if (kind === 'heal') healHero(state, pi, amt);
      else if (kind === 'draw') drawCards(state, pi, amt);
      else if (kind === 'burn') damageHero(state, 1 - pi, amt);
      else if (kind === 'buff') { var t = p.board[target.idx]; t.atk += amt; t.hp += amt; t.maxHp += amt; }
      else if (kind === 'shieldall') p.board.forEach(function (o) { o.ability = o.ability === 'taunt' ? 'taunt' : 'shield'; o.shieldUsed = false; });
    }
    cleanup(state);
    return { ok: true, combo: combo };
  }
  function legalAttackTargets(state, pi) { /* returns array of target idx, -1 = hero */
    var foe = state.players[1 - pi], taunts = [];
    foe.board.forEach(function (m, i) { if (m.ability === 'taunt') taunts.push(i); });
    if (taunts.length) return taunts;
    var all = [-1]; foe.board.forEach(function (m, i) { all.push(i); }); return all;
  }
  function attack(state, pi, atkIdx, targetIdx) {
    var p = state.players[pi], foe = state.players[1 - pi], m = p.board[atkIdx];
    if (state.over || state.turn !== pi || !m) return { ok: false, error: 'Cannot attack' };
    if (!m.ready || m.atk <= 0) return { ok: false, error: 'Minion is not ready (summoning sickness)' };
    if (legalAttackTargets(state, pi).indexOf(targetIdx) < 0) return { ok: false, error: 'A Taunt minion blocks you!' };
    m.ready = false;
    if (targetIdx === -1) {
      damageHero(state, 1 - pi, m.atk);
      if (m.ability === 'lifesteal') healHero(state, pi, m.atk);
      log(state, m.emoji + ' ' + m.name + ' hit the enemy hero for ' + m.atk);
    } else {
      var d = foe.board[targetIdx];
      damageMinion(d, m.atk); damageMinion(m, d.atk);
      if (m.ability === 'lifesteal') healHero(state, pi, m.atk);
      log(state, m.emoji + ' ' + m.name + ' ⚔️ ' + d.emoji + ' ' + d.name);
    }
    cleanup(state);
    return { ok: true };
  }
  function heroPower(state, pi) {
    var p = state.players[pi], pw = p.power;
    if (state.over || state.turn !== pi || p.usedPower || p.energy < pw.cost) return { ok: false, error: 'Hero power unavailable' };
    p.energy -= pw.cost; p.usedPower = true;
    if (pw.kind === 'dmg' || pw.kind === 'burn') damageHero(state, 1 - pi, pw.amt);
    else if (pw.kind === 'heal') healHero(state, pi, pw.amt);
    else if (pw.kind === 'armor') p.armor += pw.amt;
    else if (pw.kind === 'draw') drawCards(state, pi, pw.amt);
    else if (pw.kind === 'drain') { damageHero(state, 1 - pi, pw.amt); healHero(state, pi, pw.amt); }
    log(state, p.deckName + ' used ' + pw.emoji + ' ' + pw.name);
    cleanup(state);
    return { ok: true };
  }
  function evaluate(state, pi) {
    var me = state.players[pi], foe = state.players[1 - pi];
    if (state.over) return state.winner === pi ? 10000 : state.winner === -1 ? 0 : -10000;
    function boardVal(p) { return p.board.reduce(function (s, m) {
      return s + m.atk * 2 + m.hp * 1.5 + (m.ability === 'taunt' ? 2 : 0) + (m.ability === 'shield' && !m.shieldUsed ? 2 : 0);
    }, 0); }
    return (me.hp - foe.hp) * 2 + (me.armor - foe.armor) + boardVal(me) - boardVal(foe) + (me.hand.length - foe.hand.length);
  }
  function clone(state) { return JSON.parse(JSON.stringify(state)); }
  /* AI attack choice: lethal first, else best simulated evaluation; easy/normal blunder rate. */
  function aiChooseAttack(state, pi, difficulty, rng) {
    rng = rng || Math.random;
    var p = state.players[pi], foe = state.players[1 - pi], options = [];
    var targets = legalAttackTargets(state, pi);
    p.board.forEach(function (m, i) { if (m.ready && m.atk > 0) targets.forEach(function (t) { options.push({ from: i, to: t }); }); });
    if (!options.length) return null;
    var readyAtk = p.board.reduce(function (s, m) { return s + (m.ready ? m.atk : 0); }, 0);
    var lethal = targets.indexOf(-1) >= 0 && readyAtk >= foe.hp + foe.armor;
    var blunder = difficulty === 'easy' ? 0.45 : difficulty === 'normal' ? 0.15 : 0;
    if (!lethal && rng() < blunder) return options[Math.floor(rng() * options.length)];
    if (lethal) { var face = options.filter(function (o) { return o.to === -1; }); if (face.length) return face[0]; }
    var best = null, bestVal = -Infinity;
    options.forEach(function (o) {
      var sim = clone(state); attack(sim, pi, o.from, o.to);
      var v = evaluate(sim, pi) + (o.to === -1 ? 0.5 : 0); /* slight face preference */
      if (v > bestVal) { bestVal = v; best = o; }
    });
    return best;
  }
  root.GL_LOGIC.cards = { GAMES: GAMES, buildDeck: buildDeck, createGame: createGame, startTurn: startTurn,
    endTurn: endTurn, playCard: playCard, attack: attack, heroPower: heroPower, legalAttackTargets: legalAttackTargets,
    damageMinion: damageMinion, damageHero: damageHero, evaluate: evaluate, aiChooseAttack: aiChooseAttack,
    needsTarget: needsTarget, effectText: effectText, winner: checkWinner };

  /* ---------- UI ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function mount(gameId) {
    return function (el, api) {
      var L = root.GL_LOGIC.cards, G = GAMES[gameId];
      var diff = api.difficulty || 'normal', twoP = api.mode === '2p';
      var names = [(api.names && api.names[0]) || 'Player 1', (api.names && api.names[1]) || (twoP ? 'Player 2' : 'AI')];
      var rng = function () { return api.rand ? api.rand(0, 1) : Math.random(); };
      var phase = 'choose', chooser = 0, deckPicks = [null, null], state = null;
      var selAttacker = -1, selSpell = -1, paused = false, ended = false, aiTimer = null, destroyed = false, passTo = null, passNext = 'turn';

      el.innerHTML = '<div class="glc"></div><style>' +
        '.glc{font-family:system-ui,sans-serif;color:#f5f0ff;max-width:760px;margin:0 auto;position:relative}' +
        '.glc .panel{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:8px 10px;margin:6px 0}' +
        '.glc .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:stretch}' +
        '.glc button{font-family:inherit;cursor:pointer;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:#2a2140;color:#fff;padding:8px 12px;font-size:15px;min-height:44px}' +
        '.glc button:active{transform:scale(.96)} .glc button:disabled{opacity:.45;cursor:default}' +
        '.glc .deck{flex:1 1 200px;text-align:left;background:linear-gradient(160deg,#3b2a63,#1d1633);padding:14px}' +
        '.glc .minion{width:86px;min-height:96px;text-align:center;background:linear-gradient(160deg,#43307a,#241a45);padding:6px 4px}' +
        '.glc .minion.ready{box-shadow:0 0 0 2px #ffd54f} .glc .minion.sel{box-shadow:0 0 0 3px #4fc3f7}' +
        '.glc .target{box-shadow:0 0 0 3px #ef5350!important} .glc .card{width:104px;min-height:132px;text-align:left;background:linear-gradient(160deg,#5e35b1,#2a1a52);padding:7px;font-size:12.5px;line-height:1.35}' +
        '.glc .card.afford{box-shadow:0 0 0 2px #81c784} .glc .card.sel{box-shadow:0 0 0 3px #4fc3f7}' +
        '.glc .big{font-size:30px;line-height:1.1} .glc .hud{font-weight:800;text-align:center;font-size:16px;line-height:1.5}' +
        '.glc .log{text-align:center;opacity:.85;font-size:13.5px;min-height:20px} .glc .overlay{position:absolute;inset:0;background:rgba(10,6,24,.92);display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;border-radius:14px;z-index:5;text-align:center;padding:20px}' +
        '</style>';
      var box = el.querySelector('.glc');

      function scoreNow() {
        if (!state) return 0;
        var s = 500 + (state.players[1].maxHp - state.players[1].hp) * 15 - (state.players[0].maxHp - state.players[0].hp) * 5;
        return Math.max(0, Math.round(s));
      }
      function finishIfOver() {
        if (!state || !state.over || ended) return;
        ended = true;
        var w = state.winner;
        var msg = w === -1 ? '🤝 Draw! Both heroes fell.' : '🏆 ' + names[w] + ' wins with ' + state.players[w].deckName + '!';
        var sc = twoP ? 1000 : (w === 0 ? 1000 + state.players[0].hp * 20 : scoreNow());
        api.setScore(sc); api.beep(w === 0 || twoP ? 880 : 220, 0.3);
        api.end(sc, msg);
      }
      function minionHtml(m, side, i) {
        var cls = 'minion' + (m.ready && side === 'ally' ? ' ready' : '') +
          (side === 'ally' && i === selAttacker ? ' sel' : '') +
          (isTarget(side, i) ? ' target' : '');
        return '<button class="' + cls + '" data-act="minion" data-side="' + side + '" data-i="' + i + '">' +
          '<div class="big">' + m.emoji + '</div><b>' + esc(m.name) + '</b><br>⚔️' + m.atk + ' ❤️' + m.hp +
          (m.ability ? '<br><small>' + esc(ABILITY_TEXT[m.ability] || m.ability) + (m.ability === 'shield' && m.shieldUsed ? ' (used)' : '') + '</small>' : '') +
          '<br><small>' + esc(m.tag) + (side === 'ally' && !m.ready ? ' · 💤' : '') + '</small></button>';
      }
      function isTarget(side, i) {
        if (!state || state.over) return false;
        if (selAttacker >= 0) return side === 'enemy' && L.legalAttackTargets(state, state.turn).indexOf(i) >= 0;
        if (selSpell >= 0) {
          var card = state.players[state.turn].hand[selSpell]; if (!card) return false;
          var k = effectKind(card.effect);
          return k === 'dmg' ? side === 'enemy' : side === 'ally';
        }
        return false;
      }
      function heroHtml(pi, side) {
        var p = state.players[pi];
        var tgt = (selAttacker >= 0 && side === 'enemy' && L.legalAttackTargets(state, state.turn).indexOf(-1) >= 0) ||
                  (selSpell >= 0 && side === 'enemy' && effectKind(state.players[state.turn].hand[selSpell].effect) === 'dmg');
        return '<button class="' + (tgt ? 'target' : '') + '" data-act="hero" data-side="' + side + '" style="font-size:16px">' +
          p.heroEmoji + ' <b>' + esc(names[pi]) + '</b> · ' + esc(p.deckName) + ' · ❤️' + p.hp + '/' + p.maxHp +
          (p.armor ? ' 🛡️' + p.armor : '') + ' · ⚡' + p.energy + '/' + p.maxEnergy +
          ' · 🂠' + p.hand.length + ' · deck ' + p.deck.length + '</button>';
      }
      function render() {
        if (destroyed) return;
        var h = '<div class="hud">' + G.title + '</div>';
        if (phase === 'choose') {
          h += '<div class="log">' + esc(names[chooser]) + ', choose your deck archetype!<br><small>' + esc(G.combo) + '</small></div><div class="row">';
          G.decks.forEach(function (d, i) {
            h += '<button class="deck" data-act="deck" data-i="' + i + '"><div class="big">' + d.emoji + '</div><b>' + esc(d.name) +
              '</b><br>' + esc(d.desc) + '<br><small>Hero power (' + d.power.cost + '⚡): ' + d.power.emoji + ' ' + esc(d.power.name) +
              '<br>' + d.creatures.length + ' creature types · ' + d.spells.length + ' spell types · 24-card deck</small></button>';
          });
          h += '</div>';
        } else if (phase === 'pass') {
          h += '<div class="overlay" style="position:relative;min-height:300px"><div class="big">📱</div><div>Pass the device to <b>' +
            esc(names[passTo]) + '</b>.<br><small>Hands stay hidden until they tap ready.</small></div>' +
            '<button data-act="ready">I\'m ' + esc(names[passTo]) + ' — ready!</button></div>';
        } else if (state) {
          var cur = state.turn, foe = 1 - cur, me = state.players[cur], op = state.players[foe];
          var aiTurn = !twoP && cur === 1 && !state.over;
          h += '<div class="panel"><div class="row">' + heroHtml(foe, 'enemy') + '</div>' +
            '<div class="row" style="margin-top:6px">' + (op.board.length ? op.board.map(function (m, i) { return minionHtml(m, 'enemy', i); }).join('') : '<small>— no minions —</small>') + '</div></div>';
          h += '<div class="log">' + (state.over ? (state.winner === -1 ? '🤝 Draw!' : '🏆 ' + esc(names[state.winner]) + ' wins!') :
            aiTurn ? '🤖 ' + esc(names[1]) + ' is thinking…' :
            '▶️ ' + esc(names[cur]) + '\'s turn · Round ' + state.turnCount + ' · ⚡' + me.energy + '/' + me.maxEnergy +
            (selAttacker >= 0 ? ' · tap a red target to attack' : selSpell >= 0 ? ' · tap a red target for your spell' :
             ' · tap a card to play, a glowing minion to attack')) + '<br>' + esc(state.log[state.log.length - 1] || '') + '</div>';
          h += '<div class="panel"><div class="row">' + (me.board.length ? me.board.map(function (m, i) { return minionHtml(m, 'ally', i); }).join('') : '<small>— your board is empty —</small>') + '</div>' +
            '<div class="row" style="margin-top:6px">' + heroHtml(cur, 'ally') +
            '<button data-act="power" ' + (me.usedPower || me.energy < me.power.cost || aiTurn || state.over ? 'disabled' : '') + '>' +
            me.power.emoji + ' ' + esc(me.power.name) + ' (' + me.power.cost + '⚡)</button>' +
            '<button data-act="endturn" ' + (aiTurn || state.over ? 'disabled' : '') + ' style="background:#6a1b9a;font-weight:800">End Turn ⏭️</button></div></div>';
          h += '<div class="row">' + me.hand.map(function (c, i) {
            var afford = c.cost <= me.energy && !aiTurn && !state.over;
            return '<button class="card' + (afford ? ' afford' : '') + (i === selSpell ? ' sel' : '') + '" data-act="card" data-i="' + i + '"' +
              (aiTurn || state.over ? ' disabled' : '') + '><b>' + c.cost + '⚡</b> <span style="font-size:22px">' + c.emoji + '</span><br><b>' + esc(c.name) + '</b><br>' +
              (c.type === 'creature' ? '⚔️' + c.atk + ' ❤️' + c.hp + (c.ability ? '<br>' + esc(ABILITY_TEXT[c.ability]) : '') :
                esc(effectText(c.effect))) + '<br><small>' + esc(c.tag) + '</small></button>';
          }).join('') + '</div>';
          if (state.over) h += '<div class="row" style="margin-top:8px"><button data-act="again" style="background:#2e7d32;font-weight:800">🔁 Play again (choose decks)</button></div>';
          api.setInfo(G.title + ' · ' + names[0] + ' ❤️' + state.players[0].hp + ' vs ' + names[1] + ' ❤️' + state.players[1].hp);
          if (!ended) api.setScore(scoreNow());
        }
        if (paused) h += '<div class="overlay"><div class="big">⏸️</div><div>Paused</div></div>';
        box.innerHTML = h;
      }
      function beginBattle() {
        state = L.createGame(gameId, deckPicks, rng);
        phase = 'battle'; selAttacker = selSpell = -1; ended = false;
        api.setScore(0); render(); maybeAi();
      }
      function afterAction() {
        selAttacker = selSpell = -1; render(); finishIfOver();
        if (state && state.over) render();
      }
      function doEndTurn() {
        L.endTurn(state); selAttacker = selSpell = -1; api.beep(500, 0.06);
        if (twoP && !state.over) { phase = 'pass'; passTo = state.turn; passNext = 'turn'; render(); }
        else { render(); finishIfOver(); maybeAi(); }
      }
      /* --- AI: play cards -> hero power -> attacks (lethal/trades via logic) -> end turn, step by step --- */
      function aiStep() {
        if (destroyed || !state || state.over || twoP || state.turn !== 1) { render(); finishIfOver(); return; }
        if (paused) { aiTimer = setTimeout(aiStep, 500); return; }
        var p = state.players[1], foe = state.players[0];
        /* 1. play best-value affordable card (easy sometimes skips) */
        var best = -1, bestVal = 0;
        p.hand.forEach(function (c, i) {
          if (c.cost > p.energy) return;
          if (c.type === 'creature' && p.board.length >= 7) return;
          var v = c.type === 'creature' ? c.atk + c.hp + c.cost * 0.5
            : effectKind(c.effect) === 'dmg' ? effectAmt(c.effect) * 1.6
            : effectKind(c.effect) === 'aoe' ? foe.board.length * effectAmt(c.effect)
            : effectKind(c.effect) === 'buff' ? (p.board.length ? 4 : -1)
            : effectKind(c.effect) === 'heal' ? (p.hp < p.maxHp - 4 ? 3 : 0.5) : 3;
          if (diff === 'easy') v += rng() * 6 - 3;
          if (v > bestVal) { bestVal = v; best = i; }
        });
        if (best >= 0 && !(diff === 'easy' && rng() < 0.25)) {
          var card = p.hand[best], target = null, k = card.type === 'spell' ? effectKind(card.effect) : '';
          if (k === 'dmg') {
            var amt = effectAmt(card.effect), killIdx = -1;
            foe.board.forEach(function (m, i) { if (m.hp <= amt && (killIdx < 0 || m.atk > foe.board[killIdx].atk)) killIdx = i; });
            target = { side: 'enemy', idx: killIdx >= 0 ? killIdx : -1 };
          } else if (k === 'buff') {
            var bi = 0; p.board.forEach(function (m, i) { if (m.atk + m.hp > p.board[bi].atk + p.board[bi].hp) bi = i; });
            target = { side: 'ally', idx: bi };
          }
          if (L.playCard(state, 1, best, target).ok) { api.beep(650, 0.06); render(); finishIfOver(); aiTimer = setTimeout(aiStep, 620); return; }
        }
        /* 2. hero power if energy spare and useful */
        if (!p.usedPower && p.energy >= p.power.cost && diff !== 'easy' || (!p.usedPower && p.energy >= p.power.cost + 2)) {
          if (L.heroPower(state, 1).ok) { render(); finishIfOver(); aiTimer = setTimeout(aiStep, 520); return; }
        }
        /* 3. attacks */
        var atk = L.aiChooseAttack(state, 1, diff, rng);
        if (atk) { L.attack(state, 1, atk.from, atk.to); api.beep(300, 0.08); render(); finishIfOver(); aiTimer = setTimeout(aiStep, 620); return; }
        /* 4. done */
        doEndTurn();
      }
      function maybeAi() {
        if (!twoP && state && !state.over && state.turn === 1) { clearTimeout(aiTimer); aiTimer = setTimeout(aiStep, 700); }
      }
      function onClick(e) {
        var btn = e.target.closest ? e.target.closest('[data-act]') : null;
        if (!btn || paused || destroyed) return;
        var act = btn.getAttribute('data-act'), i = +btn.getAttribute('data-i'), side = btn.getAttribute('data-side');
        if (act === 'deck') {
          deckPicks[chooser] = i; api.beep(700, 0.07);
          if (twoP && chooser === 0) { chooser = 1; phase = 'pass'; passTo = 1; passNext = 'choose'; render(); }
          else if (twoP) { phase = 'pass'; passTo = 0; passNext = 'battle'; render(); }
          else { deckPicks[1] = Math.floor(rng() * 3); beginBattle(); }
          return;
        }
        if (act === 'ready') {
          if (passNext === 'choose') { phase = 'choose'; render(); }
          else if (passNext === 'battle') { beginBattle(); }
          else { phase = 'battle'; render(); }
          return;
        }
        if (act === 'again') { reset(); return; }
        if (!state || state.over || phase !== 'battle') return;
        if (!twoP && state.turn === 1) return; /* AI turn */
        var cur = state.turn, me = state.players[cur];
        if (act === 'endturn') { doEndTurn(); return; }
        if (act === 'power') { var r = L.heroPower(state, cur); if (!r.ok) api.beep(200, 0.1); else api.beep(800, 0.08); afterAction(); return; }
        if (act === 'card') {
          var card = me.hand[i]; if (!card) return;
          if (card.cost > me.energy) { api.beep(200, 0.1); return; }
          selAttacker = -1;
          if (L.needsTarget(card)) {
            if (effectKind(card.effect) === 'buff' && !me.board.length) { api.beep(200, 0.1); return; }
            selSpell = selSpell === i ? -1 : i; render(); return;
          }
          var res = L.playCard(state, cur, i, null);
          api.beep(res.ok ? 700 : 200, 0.08); afterAction(); return;
        }
        if (act === 'minion' || act === 'hero') {
          var idx = act === 'hero' ? -1 : i;
          if (selSpell >= 0) {
            var sc = me.hand[selSpell], k = effectKind(sc.effect);
            if ((k === 'dmg' && side === 'enemy') || (k === 'buff' && side === 'ally' && idx >= 0)) {
              var r2 = L.playCard(state, cur, selSpell, { side: side, idx: idx });
              api.beep(r2.ok ? 900 : 200, 0.1); afterAction(); return;
            }
            selSpell = -1; render(); return;
          }
          if (selAttacker >= 0 && side === 'enemy') {
            var r3 = L.attack(state, cur, selAttacker, idx);
            api.beep(r3.ok ? 320 : 200, 0.1); afterAction(); return;
          }
          if (side === 'ally' && idx >= 0) {
            var m = me.board[idx];
            selAttacker = m && m.ready && m.atk > 0 ? (selAttacker === idx ? -1 : idx) : -1;
            if (selAttacker < 0 && m) api.beep(220, 0.08);
            render(); return;
          }
          selAttacker = -1; render();
        }
      }
      function reset() {
        clearTimeout(aiTimer);
        phase = 'choose'; chooser = 0; deckPicks = [null, null]; state = null;
        selAttacker = selSpell = -1; paused = false; ended = false;
        api.setScore(0); api.setInfo(G.title + ' · choose a deck'); render();
      }
      box.addEventListener('click', onClick);
      if (api.onPause) api.onPause(function () { paused = true; render(); });
      if (api.onResume) api.onResume(function () { paused = false; render(); maybeAi(); });
      if (api.onRestart) api.onRestart(reset);
      reset();
      return function cleanup() { destroyed = true; clearTimeout(aiTimer); box.removeEventListener('click', onClick); el.innerHTML = ''; };
    };
  }
  ['monster-cards', 'elemental-cards', 'hero-duel', 'spell-battle'].forEach(function (id) { root.GL_GAMES[id] = mount(id); });
})();
