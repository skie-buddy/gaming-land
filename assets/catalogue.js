window.GL_CATALOGUE=[
{id:"highway",title:"Endless Highway",cat:"Racing",type:"Endless car racing",emoji:"🏎️",hue:210,mode:"Single player",difficulty:"Easy–Hard",desc:"Dodge traffic, grab coins and survive the highway as speed keeps rising.",controls:"← → or A/D steer · ↑ boost · touch buttons / swipe",featured:1,trending:1,added:"2026-12-23"},
{id:"space",title:"Space Defender",cat:"Action",type:"Space shooter",emoji:"🚀",hue:265,mode:"Single player",difficulty:"Easy–Hard",desc:"Blast waves of alien ships and protect the galaxy.",controls:"← → move · Space shoot · touch drag + tap",featured:1,trending:1,added:"2026-12-23"},
{id:"fighter",title:"Shadow Fighter",cat:"Fighting",type:"1v1 fighting",emoji:"🥋",hue:350,mode:"Single / Local 2P",difficulty:"Easy–Hard",desc:"Martial-arts duels vs AI or a friend on the same keyboard.",controls:"P1 A/D move W jump F punch G kick · P2 ←/→ ↑ K punch L kick",featured:1,trending:1,added:"2026-12-23",multi:1},
{id:"treasure",title:"Treasure Quest",cat:"Adventure",type:"Exploration adventure",emoji:"🗺️",hue:40,mode:"Single player",difficulty:"Easy–Hard",desc:"Explore ruins, find keys, dodge traps and claim the treasure.",controls:"Arrow keys / WASD · touch D-pad",featured:1,added:"2026-12-23"},
{id:"zombie",title:"Zombie Escape",cat:"Action",type:"Zombie survival",emoji:"🧟",hue:120,mode:"Single player",difficulty:"Easy–Hard",desc:"Survive zombie waves in the arena. Aim, shoot, keep moving.",controls:"WASD move · mouse aim · click/Space shoot · touch joystick",trending:1,added:"2026-12-23"},
{id:"block",title:"Block Puzzle",cat:"Puzzle",type:"Logic puzzle",emoji:"🧩",hue:190,mode:"Single player",difficulty:"Relaxing–Hard",desc:"Place blocks on the board and clear rows and columns.",controls:"Drag / tap piece, tap board to place",relaxing:1,added:"2026-12-23"},
{id:"match3",title:"Match Master",cat:"Puzzle",type:"Match-three",emoji:"💎",hue:310,mode:"Single player",difficulty:"Easy–Hard",desc:"Swap gems, trigger cascades and hit the target score.",controls:"Tap / click two adjacent gems or swipe",featured:1,relaxing:1,added:"2026-12-23"},
{id:"bubble",title:"Bubble Pop",cat:"Puzzle",type:"Bubble shooter",emoji:"🫧",hue:200,mode:"Single player",difficulty:"Easy–Hard",desc:"Aim, shoot and pop groups of three or more bubbles.",controls:"Mouse / touch aim, click / release to shoot",relaxing:1,added:"2026-12-23"},
{id:"chess",title:"Chess Arena",cat:"Strategy",type:"Chess",emoji:"♟️",hue:30,mode:"Single / Local 2P",difficulty:"Easy–Hard",desc:"Full chess vs a simple AI, or two players on one device.",controls:"Click / tap piece, then highlighted square",featured:1,multi:1,added:"2026-12-23"},
{id:"runner",title:"Speed Runner",cat:"Action",type:"Endless runner",emoji:"🏃",hue:160,mode:"Single player",difficulty:"Easy–Hard",desc:"Jump and duck through an endless obstacle course.",controls:"Space / ↑ jump · ↓ duck · tap / swipe",trending:1,added:"2026-12-23"},
{id:"tower",title:"Tower Guardian",cat:"Strategy",type:"Tower defense",emoji:"🏰",hue:230,mode:"Single player",difficulty:"Easy–Hard",desc:"Build towers, stop the waves, protect your castle.",controls:"Tap a tile to build · choose tower type",featured:1,added:"2026-12-23"},
{id:"golf",title:"Mini Golf",cat:"Sports",type:"Golf",emoji:"⛳",hue:140,mode:"Single player",difficulty:"Easy–Hard",desc:"Aim, set power and sink the ball across fun holes.",controls:"Drag back from ball, release to shoot",relaxing:1,added:"2026-12-23"},
{id:"stack",title:"Stack Tower",cat:"Relaxing",type:"Casual skill",emoji:"🏗️",hue:20,mode:"Single player",difficulty:"Relaxing–Hard",desc:"Time each drop and build the tallest tower you can.",controls:"Space / click / tap to drop",relaxing:1,trending:1,added:"2026-12-23"},
{id:"memory",title:"Memory Match",cat:"Puzzle",type:"Memory",emoji:"🃏",hue:280,mode:"Single / Local 2P",difficulty:"Easy–Hard",desc:"Flip cards and find every pair — solo or vs a friend.",controls:"Tap / click cards",relaxing:1,multi:1,added:"2026-12-23"},
{id:"farm",title:"Farm Builder",cat:"Relaxing",type:"Farming simulator",emoji:"🌾",hue:90,mode:"Single player",difficulty:"Relaxing",desc:"Plant, water and harvest crops, earn coins, grow your farm.",controls:"Tap plot to plant / water / harvest",relaxing:1,added:"2026-12-23"}
];
// --- Expansion: local 2-player, card battles, board, strategy, casual (2026-12-23) ---
(function(){
var D="2026-12-23", KB="LOCAL 2 PLAYER – ONE KEYBOARD · P1 WASD+F/G/R · P2 Arrows+Numpad 1/2/3 (or , . /)";
function G(id,title,cat,type,emoji,hue,desc,src,extra){var g={id:id,title:title,cat:cat,type:type,emoji:emoji,hue:hue,desc:desc,src:src,added:D,difficulty:"Easy–Hard",mode:"Single vs AI / Local 2P",players:"1–2",dur:"5–10 min",multi:1,local2p:1,ai:1,controls:KB};Object.assign(g,extra||{});return g;}
GL_CATALOGUE.push(
G("split-race","Split Screen Racing","Racing","2P split-screen racing","🏁",200,"Two cars, two screens, one keyboard. First to finish the laps wins.","race2p",{featured:1,trending:1,quick:1,family:1}),
G("mini-champ","Mini Car Championship","Racing","2P multi-track championship","🏆",45,"Race across three tracks and score championship points.","race2p",{family:1}),
G("formula-battle","Formula Battle","Racing","2P Formula racing","🏎️",0,"Fast, grippy Formula cars on a Grand Prix circuit.","race2p",{quick:1}),
G("moto-duel","Motorcycle Duel","Racing","2P motorcycle racing","🏍️",280,"Lean into corners on two wheels — light and twitchy.","race2p",{quick:1}),
G("traffic-challenge","Traffic Challenge","Racing","2P traffic racing","🚦",25,"Weave through busy traffic. Crashes cost precious seconds.","race2p",{trending:1}),
G("drift-battle","Drift Battle","Racing","2P drift scoring","💨",320,"Slide sideways to score drift points and still finish first.","race2p",{quick:1}),
G("crazy-kart","Crazy Kart Racing","Racing","2P kart racing","🛒",120,"Silly karts, boost pads and banana-peel chaos.","race2p",{featured:1,family:1,quick:1}),
G("street-battle","Street Battle","Fighting","2P street fighting","🥊",15,"Balanced street fighters with punches, kicks and specials.","fight2p",{trending:1,quick:1}),
G("martial-duel","Martial Arts Duel","Fighting","2P martial arts","🥋",160,"Fast hands, high kicks, precise blocking.","fight2p",{quick:1}),
G("robot-arena","Robot Arena","Fighting","2P robot combat","🤖",210,"Heavy robots, huge damage, slow feet.","fight2p",{family:1}),
G("boxing-champ","Boxing Championship","Fighting","2P boxing","🧤",350,"Jabs, hooks, stamina and ring craft. Best of three rounds.","fight2p",{quick:1}),
G("sword-duel","Sword Duel","Fighting","2P sword fighting","⚔️",45,"Long reach, sharp timing — one clean hit hurts.","fight2p",{quick:1}),
G("stickman-battle","Stickman Battle","Fighting","2P stickman fighting","🕺",90,"Simple, silly stickman scraps for everyone.","fight2p",{family:1,quick:1,relaxing:1}),
G("elemental-fighters","Elemental Fighters","Fighting","2P elemental fighting","🔥",265,"Fire vs ice: charge your meter and unleash elemental specials.","fight2p",{featured:1}),
G("monster-cards","Monster Card Battle","Card Battles","Card battle","👾",130,"Build a monster deck, summon creatures and crush the enemy hero.","cards",{featured:1,trending:1,family:1,controls:"Mouse / touch · hotseat pass-and-play for 2P"}),
G("elemental-cards","Elemental Card Wars","Card Battles","Card battle","🌋",20,"Fire, water and nature synergies reward clever combos.","cards",{controls:"Mouse / touch · hotseat pass-and-play for 2P"}),
G("hero-duel","Fantasy Hero Duel","Card Battles","Card battle","🛡️",230,"Knights, archers and healers battle for the kingdom.","cards",{family:1,controls:"Mouse / touch · hotseat pass-and-play for 2P"}),
G("spell-battle","Magic Spell Battle","Card Battles","Card battle","🔮",285,"Mana-hungry spells, shields and burn combos.","cards",{controls:"Mouse / touch · hotseat pass-and-play for 2P"}),
G("checkers","Checkers","Board Games","Board game","🔴",0,"Classic draughts with forced captures and kinging vs AI or a friend.","board",{family:1,relaxing:1,controls:"Click / tap a piece, then a highlighted square"}),
G("reversi","Reversi / Othello","Board Games","Board game","⚫",140,"Flip lines of discs and own the board at the end.","board",{family:1,controls:"Click / tap a highlighted square"}),
G("connect4","Connect Four","Board Games","Board game","🟡",50,"Drop discs, connect four in a row before your rival.","board",{family:1,quick:1,controls:"Click / tap a column"}),
G("tictactoe","Tic-Tac-Toe","Board Games","Board game","❌",200,"The classic 3×3 — can you beat the Expert AI?","board",{family:1,quick:1,relaxing:1,controls:"Click / tap a square"}),
G("ludo","Ludo","Board Games","Board game","🎲",320,"Race your tokens home, capture rivals, dodge danger.","board",{family:1,controls:"Roll dice, click / tap a token"}),
G("snakes","Snakes and Ladders","Board Games","Board game","🐍",100,"Climb ladders, slide down snakes, first to 100 wins.","board",{family:1,quick:1,relaxing:1,controls:"Roll the dice"}),
G("gomoku","Gomoku","Board Games","Board game","⚪",30,"Five stones in a row wins on a big board.","board",{controls:"Click / tap an intersection"}),
G("dots","Dots and Boxes","Board Games","Board game","🔲",190,"Claim boxes by completing their fourth side.","board",{family:1,controls:"Click / tap an edge"}),
G("mancala","Mancala","Board Games","Board game","🫘",35,"Sow stones, capture pits, fill your store.","board",{relaxing:1,controls:"Click / tap one of your pits"}),
G("morris","Nine Men's Morris","Board Games","Board game","⭕",260,"Form mills, remove enemy pieces, trap your opponent.","board",{controls:"Click / tap points to place and move"}),
G("kingdom-conquest","Kingdom Conquest","Strategy","Territory strategy","👑",45,"Earn income, recruit armies and conquer the map.","strategy2",{featured:1,controls:"Click / tap territories"}),
G("city-builder","City Builder","Strategy","City simulation","🏙️",210,"Build homes, farms and factories; keep citizens happy.","strategy2",{relaxing:1,controls:"Pick a building, click / tap a tile"}),
G("naval-warfare","Naval Warfare","Strategy","Battleship strategy","🚢",200,"Hide your fleet and hunt the enemy ships.","strategy2",{family:1,controls:"Click / tap grid squares to fire"}),
G("turn-war","Turn-Based War","Strategy","Tactical strategy","🎖️",120,"Infantry, tanks and artillery on a tactical grid.","strategy2",{controls:"Click / tap units and targets"}),
G("air-hockey","Air Hockey","Sports","2P air hockey","🏒",190,"Fast paddles, faster puck. First to 7 goals.","casual2p",{featured:1,family:1,quick:1}),
G("table-tennis","Table Tennis Duel","Sports","2P table tennis","🏓",10,"Pong-style rallies with spin and speed.","casual2p",{family:1,quick:1}),
G("basketball-duel","Basketball Shootout","Sports","2P basketball","🏀",25,"Move, jump and shoot hoops against your friend.","casual2p",{quick:1}),
G("penalty-duel","Penalty Shootout","Sports","2P penalty kicks","⚽",130,"Shooter vs keeper — mind games from the spot.","casual2p",{family:1,quick:1}),
G("sumo-duel","Sumo Duel","Sports","2P sumo wrestling","🤼",40,"Push your rival out of the ring.","casual2p",{family:1,quick:1}),
G("reaction-battle","Reaction Speed Battle","Sports","2P reaction game","⚡",55,"Wait for green… then strike first. False starts lose!","casual2p",{quick:1,controls:"P1 press F · P2 press Numpad 1 or ,"}),
G("tug-war","Tug of War","Sports","2P button battle","🪢",90,"Mash your key faster than your friend to pull the rope.","casual2p",{family:1,quick:1,controls:"P1 mash F · P2 mash Numpad 1 or ,"})
);
})();

// --- Endless World Drive: 3D open world (2026-12-23) ---
GL_CATALOGUE.push({id:"worlddrive",title:"Endless World Drive",cat:"Adventure",type:"3D open-world driving",emoji:"🌍",hue:150,mode:"Single player",players:"1",dur:"Relaxing ∞",difficulty:"Relaxing",desc:"Drive forever through an endless 3D world — city, village, mountains and countryside, through day and night and all four seasons. No timer, no losing, just drive.",controls:"WASD / Arrows drive · Space handbrake · C camera · R back to road · touch pedals",featured:1,trending:1,relaxing:1,family:1,added:"2026-12-23"});
window.GL_CATEGORIES=["Action","Racing","Fighting","Adventure","Puzzle","Strategy","Sports","Relaxing","Card Battles","Board Games","Multiplayer"];
