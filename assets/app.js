(function(){
const $=s=>document.querySelector(s), app=$("#app");
const LS="gaming-land-v1";
let store; try{store=JSON.parse(localStorage.getItem(LS)||"{}")}catch(e){store={}}
store.fav=store.fav||{};store.plays=store.plays||{};store.best=store.best||{};store.recent=store.recent||[];store.ach=store.ach||{};store.sound=store.sound!==false;
const save=()=>localStorage.setItem(LS,JSON.stringify(store));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const byId=id=>GL_CATALOGUE.find(g=>g.id===id);
let cleanup=null, paused=false, hooks={};
function stopGame(){ if(cleanup){try{cleanup()}catch(e){} cleanup=null;} hooks={}; paused=false; }
let AC=null;
function beep(f,d){ if(!store.sound)return; try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=f||600;o.type="square";g.gain.setValueAtTime(.06,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+(d||.12));o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+(d||.12));}catch(e){} }
function card(g){
 const fav=store.fav[g.id]?"❤️":"🤍", best=store.best[g.id];
 return `<article class="card"><div class="thumb" style="background:linear-gradient(135deg,hsl(${g.hue} 80% 32%),hsl(${(g.hue+70)%360} 85% 18%))">${g.emoji}<button class="fav" data-fav="${g.id}" aria-label="Favourite">${fav}</button></div>
 <div class="body"><h3>${g.title}</h3><p>${g.desc}</p><div class="meta"><span class="tag">${g.cat}</span><span class="tag">${g.mode}</span>${best?`<span class="tag">🏆 ${best}</span>`:""}${store.plays[g.id]?`<span class="tag">▶ ${store.plays[g.id]}</span>`:""}</div></div>
 <a class="play" href="#/play/${g.id}">▶ Play</a></article>`;
}
function section(title,list,sub){ if(!list.length)return""; return `<h2>${title}</h2>${sub?`<p class="sub">${sub}</p>`:""}<div class="grid">${list.map(card).join("")}</div>`; }
function bindFavs(){ document.querySelectorAll("[data-fav]").forEach(b=>b.onclick=e=>{e.preventDefault();const id=b.dataset.fav;store.fav[id]=!store.fav[id];if(!store.fav[id])delete store.fav[id];save();b.textContent=store.fav[id]?"❤️":"🤍";}); }
function achievements(){
 const total=Object.values(store.plays).reduce((a,b)=>a+b,0), distinct=Object.keys(store.plays).length;
 const defs=[["🎮 First Play",total>=1],["🔥 10 Games",total>=10],["🌟 Explorer: 5 games",distinct>=5],["👑 All 15 games",distinct>=15],["❤️ Collector: 3 favourites",Object.keys(store.fav).length>=3]];
 return defs.map(([n,ok])=>`<span class="badge" style="opacity:${ok?1:.4}">${ok?"✅":"🔒"} ${n}</span>`).join("");
}
function dailyGame(){ const d=new Date(), seed=d.getFullYear()*372+(d.getMonth()+1)*31+d.getDate(); return GL_CATALOGUE[seed%GL_CATALOGUE.length]; }
function home(){
 stopGame();
 const recent=store.recent.map(byId).filter(Boolean);
 const popular=[...GL_CATALOGUE].sort((a,b)=>(store.plays[b.id]||0)-(store.plays[a.id]||0)).filter(g=>store.plays[g.id]).slice(0,5);
 const lastCat=recent[0]?.cat;
 const rec=GL_CATALOGUE.filter(g=>lastCat?g.cat===lastCat&&g.id!==recent[0].id:g.featured).slice(0,5);
 const dg=dailyGame();
 app.innerHTML=`
 <section class="hero"><h1>🎮 GAMING <span style="color:#facc15">LAND</span></h1>
 <p>15 free browser games — racing, fighting, chess, puzzles, farming and more. No download, no account. Play solo or with a friend on the same device.</p>
 <a class="btn" href="#/all" style="text-decoration:none">▶ Browse all games</a> <a class="btn2" href="#/play/${dg.id}" style="text-decoration:none">🏆 Daily challenge: ${dg.title}</a></section>
 ${section("⭐ Featured Games",GL_CATALOGUE.filter(g=>g.featured))}
 ${section("🔥 Trending",GL_CATALOGUE.filter(g=>g.trending),"Editor picks + games players here open most")}
 ${recent.length?section("▶ Continue Playing",recent.slice(0,5)):""}
 ${popular.length?section("🏆 Most Popular (on this device)",popular,"Based on your local play counts"):""}
 ${section("💡 Recommended For You",rec,lastCat?`Because you played ${lastCat}`:"Start with these favourites")}
 <h2>🗂️ Browse by Category</h2><div class="cats">${GL_CATEGORIES.map(c=>`<a href="#/cat/${c}">${c}</a>`).join("")}</div>
 ${section("👥 Multiplayer (local 2-player)",GL_CATALOGUE.filter(g=>g.multi),"Same device, pass-and-play. Online rooms need a server — see README.")}
 ${section("🌿 Relaxing Games",GL_CATALOGUE.filter(g=>g.relaxing))}
 ${section("🆕 Recently Added",[...GL_CATALOGUE].sort((a,b)=>b.added.localeCompare(a.added)).slice(0,5))}
 <h2>🏅 Achievements</h2><div>${achievements()}</div>
 <div class="daily" style="margin-top:26px"><strong>🏆 Daily Challenge</strong> — Today: <b>${dg.emoji} ${dg.title}</b>. Beat your personal best ${store.best[dg.id]||0}! <a href="#/play/${dg.id}">Play now →</a></div>`;
 bindFavs();
}
function list(title,games,sub){ stopGame(); app.innerHTML=`<h2>${title}</h2>${sub?`<p class="sub">${sub}</p>`:""}${games.length?`<div class="grid">${games.map(card).join("")}</div>`:"<p>No games here yet — play some games and favourite them ❤️</p>"}`; bindFavs(); }
function play(id){
 stopGame(); const g=byId(id); if(!g){location.hash="#/";return;}
 store.plays[id]=(store.plays[id]||0)+1; store.recent=[id,...store.recent.filter(x=>x!==id)].slice(0,8); save();
 const twoP=g.multi;
 app.innerHTML=`<div class="player"><a href="#/">← All games</a><h2>${g.emoji} ${g.title}</h2>
 <p class="sub">${g.desc}<br>🎮 Controls: ${g.controls} · Mode: ${g.mode}</p>
 <div class="hud">
  <label>Difficulty <select id="diff"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label>
  ${twoP?`<label>Mode <select id="mode"><option value="single">Single player</option><option value="2p">👥 Two players (same device)</option></select></label>
  <input type="text" id="p1" placeholder="Player 1 name" size="10"><input type="text" id="p2" placeholder="Player 2 name" size="10">`:""}
  <button class="btn" id="startBtn">▶ Start</button>
  <button class="btn2" id="pauseBtn">⏸ Pause</button>
  <button class="btn2" id="restartBtn">↻ Restart</button>
  <button class="btn2" id="soundBtn">${store.sound?"🔊 Sound on":"🔇 Sound off"}</button>
  <button class="btn2" id="fsBtn">⛶ Fullscreen</button>
 </div>
 <div class="hud"><span class="score" id="score">Score: 0</span><span id="info"></span><span class="sub">🏆 Best: ${store.best[id]||0}</span></div>
 <div class="stage" id="stage"><p style="text-align:center;color:#aab4d8">Press ▶ Start to play ${g.title}</p></div>
 <div id="endBox"></div></div>`;
 const stage=$("#stage");
 function launch(){
   stopGame(); $("#endBox").innerHTML=""; $("#score").textContent="Score: 0"; $("#info").textContent=""; paused=false; $("#pauseBtn").textContent="⏸ Pause";
   const api={difficulty:$("#diff").value,mode:twoP?$("#mode").value:"single",
     names:[($("#p1")?.value||"Player 1"),($("#p2")?.value||"Player 2")],
     setScore:n=>{$("#score").textContent="Score: "+Math.round(n);},
     setInfo:t=>{$("#info").textContent=t;},
     beep, rand:(a,b)=>a+Math.random()*(b-a),
     onPause:f=>hooks.pause=f,onResume:f=>hooks.resume=f,onRestart:f=>hooks.restart=f,
     end:(score,msg)=>{ score=Math.round(score||0);
       if(score>(store.best[id]||0)){store.best[id]=score;save();}
       beep(880,.25);
       $("#endBox").innerHTML=`<div class="overlay"><h3>${esc(msg||"Game over!")}</h3><p>Score: <b>${score}</b> · 🏆 Best: ${store.best[id]||0}</p><button class="btn" onclick="document.querySelector('#startBtn').click()">↻ Play again</button></div>`;
     }};
   stage.innerHTML="";
   const start=()=>{ try{ cleanup=window.GL_GAMES[id](stage,api)||null; }catch(e){ stage.innerHTML="<p>Sorry, this game failed to load.</p>"; console.error(e);} };
   if(window.GL_GAMES&&window.GL_GAMES[id]) start();
   else { const s=document.createElement("script"); s.src="games/"+id+".js"; s.onload=start; s.onerror=()=>stage.innerHTML="<p>Failed to load game file.</p>"; document.body.appendChild(s); }
 }
 $("#startBtn").onclick=launch;
 $("#restartBtn").onclick=()=>{ if(hooks.restart)hooks.restart(); else launch(); };
 $("#pauseBtn").onclick=e=>{ paused=!paused; if(paused&&hooks.pause)hooks.pause(); if(!paused&&hooks.resume)hooks.resume(); e.target.textContent=paused?"▶ Resume":"⏸ Pause"; };
 $("#soundBtn").onclick=e=>{ store.sound=!store.sound; save(); e.target.textContent=store.sound?"🔊 Sound on":"🔇 Sound off"; };
 $("#fsBtn").onclick=()=>{ const el=$(".stage"); if(el.requestFullscreen)el.requestFullscreen().catch(()=>{}); };
}
function router(){
 const h=location.hash||"#/", parts=h.replace("#/","").split("/");
 document.querySelectorAll(".nav a[data-r]").forEach(a=>a.classList.toggle("on",a.dataset.r===(parts[0]||"")));
 if(parts[0]==="play") play(parts[1]);
 else if(parts[0]==="all") list("🎮 All Games",GL_CATALOGUE);
 else if(parts[0]==="cat"){ const c=decodeURIComponent(parts[1]||"");
   list(c+" Games", c==="Multiplayer"?GL_CATALOGUE.filter(g=>g.multi):GL_CATALOGUE.filter(g=>g.cat===c||(c==="Relaxing"&&g.relaxing))); }
 else if(parts[0]==="my") list("❤️ My Games",GL_CATALOGUE.filter(g=>store.fav[g.id]),"Your favourites, saved on this device");
 else if(parts[0]==="search"){ const q=decodeURIComponent(parts[1]||"").toLowerCase();
   list("🔍 Results for “"+esc(q)+"”",GL_CATALOGUE.filter(g=>(g.title+" "+g.cat+" "+g.type+" "+g.desc).toLowerCase().includes(q))); }
 else home();
 window.scrollTo(0,0);
}
$("#search").addEventListener("keydown",e=>{ if(e.key==="Enter") location.hash="#/search/"+encodeURIComponent(e.target.value.trim()); });
window.addEventListener("hashchange",router); router();
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
