/* Gaming Land — shared 3D open-world framework + 4 character games (Three.js, lazy CDN).
   lost-world (adventure) · wilderness (survival) · superhero-city (action) · farm-life (simulation)
   All original low-poly procedural worlds. Pure logic exposed as window.GL_OW_LOGIC for tests. */
(function(){
"use strict";
/* ================= pure logic (testable, no DOM/Three) ================= */
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function lerp(a,b,t){return a+(b-a)*t;}
function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t);}
function hash2(x,z){var h=Math.sin(x*127.1+z*311.7)*43758.5453;return h-Math.floor(h);}
function vnoise(x,z){var xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi;
  var a=hash2(xi,zi),b=hash2(xi+1,zi),c=hash2(xi,zi+1),d=hash2(xi+1,zi+1);
  var u=smooth(xf),v=smooth(zf);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,z){return vnoise(x,z)*0.55+vnoise(x*2.1,z*2.1)*0.3+vnoise(x*4.3,z*4.3)*0.15;}
function dist2d(x1,z1,x2,z2){var dx=x1-x2,dz=z1-z2;return Math.sqrt(dx*dx+dz*dz);}
function flatten(h,x,z,cx,cz,r,target){var d=dist2d(x,z,cx,cz);
  if(d>=r)return h;return lerp(target,h,smooth(d/r));}
function gauss(x,z,cx,cz,sig,amp){var dx=x-cx,dz=z-cz;
  return amp*Math.exp(-(dx*dx+dz*dz)/(2*sig*sig));}
function sunElevation(t){return Math.sin((t-0.25)*Math.PI*2);} /* t:0=midnight,.5=noon */

/* --- per-game terrain height + biome --- */
var TEMPLE={x:72,z:-72},CAVE={x:-62,z:42},FALLS={x:-38,z:-90};
function lostHeight(x,z){
  var d=Math.sqrt(x*x+z*z),fall=smooth((205-d)/115);          /* island falloff */
  var h=-3.2+fall*6.5+(fbm(x*0.014+3,z*0.014-8)-0.38)*24*fall;
  h+=gauss(x,z,TEMPLE.x,TEMPLE.z,34,13);                       /* temple hill */
  h+=gauss(x,z,FALLS.x,FALLS.z,26,15);                         /* waterfall cliff */
  h+=gauss(x,z,CAVE.x,CAVE.z,24,8);
  h=flatten(h,x,z,0,20,20,2.4);                                /* spawn clearing */
  h=flatten(h,x,z,TEMPLE.x,TEMPLE.z,17,15.5);                  /* temple plateau */
  h=flatten(h,x,z,FALLS.x,FALLS.z+16,13,1.2);                  /* falls pool */
  h=flatten(h,x,z,CAVE.x,CAVE.z,13,3.2);
  return h;}
function lostBiome(x,z){var h=lostHeight(x,z);
  if(h<0.25)return"water";if(h<1.35)return"beach";
  if(dist2d(x,z,TEMPLE.x,TEMPLE.z)<24)return"ruins";
  if(h>13)return"cliff";return"jungle";}
function riverZ(x){return Math.sin(x*0.012)*38+Math.sin(x*0.004+2)*18;}
function wildHeight(x,z){
  var mount=Math.max(0,fbm(x*0.0016-40,z*0.0016+21)-0.55)*150;
  var h=(fbm(x*0.011+7,z*0.011)-0.42)*13+mount+2.2;
  var rd=Math.abs(z-riverZ(x));                                /* river carve */
  if(rd<16)h=lerp(-1.4,h,smooth((rd-4)/12));
  h=flatten(h,x,z,0,40,18,2.6);
  return h;}
function wildBiome(x,z){var h=wildHeight(x,z);
  if(Math.abs(z-riverZ(x))<6)return"river";
  if(h>34)return"snow";if(h>18)return"mountain";
  return fbm(x*0.008+31,z*0.008)>0.52?"forest":"meadow";}
var CITY_BLOCK=60;
function cityRoadDist(x,z){
  var dx=Math.abs(((x%CITY_BLOCK)+CITY_BLOCK)%CITY_BLOCK);dx=Math.min(dx,CITY_BLOCK-dx);
  var dz=Math.abs(((z%CITY_BLOCK)+CITY_BLOCK)%CITY_BLOCK);dz=Math.min(dz,CITY_BLOCK-dz);
  return Math.min(dx,dz);}
function cityPark(x,z){ /* whole blocks are parks sometimes */
  return hash2(Math.floor(x/CITY_BLOCK)*3+11,Math.floor(z/CITY_BLOCK)*7-5)<0.22;}
function cityHeight(x,z){return cityPark(x,z)&&cityRoadDist(x,z)>7?0.35:0;}
function cityBiome(x,z){var d=cityRoadDist(x,z);
  if(d<6)return"road";if(d<8.5)return"sidewalk";
  return cityPark(x,z)?"park":"blocks";}
function farmHeight(x,z){
  var h=(fbm(x*0.01-5,z*0.01+9)-0.45)*5+1.1;
  h=flatten(h,x,z,0,0,52,0.7);                                 /* village + farm flat */
  h=flatten(h,x,z,-16,26,26,0.7);
  return h;}
function farmBiome(x,z){
  if(Math.abs(x)<4.5||Math.abs(z)<4.5)return"path";
  if(dist2d(x,z,0,0)<46)return"village";
  return fbm(x*0.006+17,z*0.006-3)>0.5?"fields":"meadow";}
var HEIGHTS={"lost-world":lostHeight,"wilderness":wildHeight,
  "superhero-city":cityHeight,"farm-life":farmHeight};
var BIOMES={"lost-world":lostBiome,"wilderness":wildBiome,
  "superhero-city":cityBiome,"farm-life":farmBiome};
function heightAt(id,x,z){return HEIGHTS[id]?HEIGHTS[id](x,z):0;}
function biomeAt(id,x,z){return BIOMES[id]?BIOMES[id](x,z):"land";}
/* terrain vertex colour [r,g,b] 0..1 */
function colorAt(id,x,z,h){
  var v=0.9+hash2(Math.floor(x/5),Math.floor(z/5))*0.2;
  if(id==="lost-world"){
    if(h<0.25)return[0.76*v,0.68*v,0.45*v];
    if(h<1.35)return[0.93*v,0.83*v,0.57*v];
    if(dist2d(x,z,TEMPLE.x,TEMPLE.z)<23)return[0.62*v,0.60*v,0.52*v];
    if(h>13.5)return[0.52*v,0.50*v,0.47*v];
    var j=fbm(x*0.03,z*0.03);return[(0.10+j*0.14)*v,(0.42+j*0.22)*v,0.16*v];}
  if(id==="wilderness"){
    if(Math.abs(z-riverZ(x))<7)return[0.78*v,0.70*v,0.48*v];
    if(h>34)return[0.94*v,0.95*v,0.98*v];
    if(h>18)return[0.55*v,0.53*v,0.50*v];
    var f=fbm(x*0.025+4,z*0.025);
    return[(0.16+f*0.16)*v,(0.44+f*0.2)*v,0.20*v];}
  if(id==="superhero-city"){
    var b=cityBiome(x,z);
    if(b==="road")return[0.20*v,0.21*v,0.24*v];
    if(b==="sidewalk")return[0.62*v,0.63*v,0.65*v];
    if(b==="park")return[0.24*v,0.58*v,0.28*v];
    return[0.48*v,0.49*v,0.52*v];}
  /* farm-life */
  var fb=farmBiome(x,z);
  if(fb==="path")return[0.72*v,0.60*v,0.42*v];
  if(fb==="fields"){var c=(Math.floor(x/22)+Math.floor(z/22))%2===0;
    return c?[0.82*v,0.68*v,0.30*v]:[0.45*v,0.66*v,0.28*v];}
  return[0.34*v,0.66*v,0.30*v];}

/* --- survival: crafting / stats --- */
var RECIPES={campfire:{wood:3,stone:2},axe:{wood:2,stone:3},shelter:{wood:5}};
function canCraft(inv,recipe){var r=RECIPES[recipe];if(!r||!inv)return false;
  for(var k in r)if((inv[k]||0)<r[k])return false;return true;}
function applyCraft(inv,recipe){if(!canCraft(inv,recipe))return null;
  var out={},k;for(k in inv)out[k]=inv[k];
  for(k in RECIPES[recipe])out[k]-=RECIPES[recipe][k];return out;}
function recipeText(recipe){var r=RECIPES[recipe],p=[];
  for(var k in r)p.push(r[k]+" "+k);return p.join(" + ");}
function survivalTick(s,dt,opts){opts=opts||{};
  var out={health:s.health,hunger:s.hunger,energy:s.energy};
  out.hunger=clamp(out.hunger-dt*(opts.running?0.62:0.42),0,100);
  out.energy=clamp(out.energy-dt*(opts.running?0.85:opts.night?0.34:0.16)
    +(opts.resting?dt*2.4:0),0,100);
  if(out.hunger<=0)out.health-=dt*1.5;
  if(out.energy<=0)out.health-=dt*0.7;
  if(opts.healing&&out.hunger>25)out.health+=dt*1.6;
  out.health=clamp(out.health,0,100);return out;}
function eatFood(s){if(!s||(s.food||0)<=0)return null;
  return{health:clamp(s.health+6,0,100),hunger:clamp(s.hunger+38,0,100),
    energy:clamp(s.energy+10,0,100),food:s.food-1};}

/* --- farm plots --- */
var GROW_TIME=26;
function createPlot(){return{state:"empty",growth:0};}
function plotAction(plot){ /* returns {plot,event,yield} or null */
  if(!plot)return null;
  if(plot.state==="empty")return{plot:{state:"planted",growth:0},event:"planted",yield:0};
  if(plot.state==="planted")return{plot:{state:"growing",growth:0},event:"watered",yield:0};
  if(plot.state==="ready")return{plot:{state:"empty",growth:0},event:"harvested",yield:1};
  return null;}
function farmTick(plot,dt,growTime){growTime=growTime||GROW_TIME;
  if(!plot||plot.state!=="growing")return plot;
  var g=plot.growth+dt/growTime;
  return g>=1?{state:"ready",growth:1}:{state:"growing",growth:g};}
function rainWater(plot){return plot&&plot.state==="planted"?
  {state:"growing",growth:0}:plot;}
function deliveryReward(crops){return 40+Math.max(0,crops)*8;}
var PLOT_ROW_COST=100;

/* --- combat / hero --- */
function combatDamage(power,armor){
  return Math.max(1,Math.round(power*(1-Math.min(0.75,(armor||0)*0.05))));}
function applyDamage(hp,dmg){return Math.max(0,hp-dmg);}
function blastDamage(level){return 14+(level||1)*6;}
function heroLevel(orbs){return 1+Math.floor(Math.max(0,orbs)/5);}
function heroMaxEnergy(level){return 100+(level-1)*25;}
function heroSpeed(level){return 8.5+(level-1)*0.7;}

/* --- lost-world mission chain --- */
function lostStage(statues,finalTaken){
  if(finalTaken)return{stage:3,objective:"🏆 You found the Final Treasure! Explore for hidden gems 💎"};
  if(statues>=3)return{stage:2,objective:"🗝 The temple gate is open — enter and claim the Final Treasure!"};
  return{stage:1,objective:"🗿 Find the 3 Golden Statues ("+statues+"/3) — cave, waterfall & ruins hold secrets"};}

window.GL_OW_LOGIC={clamp:clamp,lerp:lerp,smooth:smooth,hash2:hash2,vnoise:vnoise,fbm:fbm,
  dist2d:dist2d,sunElevation:sunElevation,heightAt:heightAt,biomeAt:biomeAt,colorAt:colorAt,
  lostHeight:lostHeight,wildHeight:wildHeight,cityHeight:cityHeight,farmHeight:farmHeight,
  cityRoadDist:cityRoadDist,riverZ:riverZ,TEMPLE:TEMPLE,CAVE:CAVE,FALLS:FALLS,
  RECIPES:RECIPES,canCraft:canCraft,applyCraft:applyCraft,recipeText:recipeText,
  survivalTick:survivalTick,eatFood:eatFood,
  GROW_TIME:GROW_TIME,createPlot:createPlot,plotAction:plotAction,farmTick:farmTick,
  rainWater:rainWater,deliveryReward:deliveryReward,PLOT_ROW_COST:PLOT_ROW_COST,
  combatDamage:combatDamage,applyDamage:applyDamage,blastDamage:blastDamage,
  heroLevel:heroLevel,heroMaxEnergy:heroMaxEnergy,heroSpeed:heroSpeed,lostStage:lostStage};
var L=window.GL_OW_LOGIC;

/* ================= shared framework ================= */
window.GL_GAMES=window.GL_GAMES||{};
function loadThree(cb){
  if(window.THREE)return cb(true);
  var urls=["https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js",
            "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.149.0/three.min.js"];
  var i=0;(function next(){
    if(i>=urls.length)return cb(false);
    var s=document.createElement("script");s.src=urls[i++];
    s.onload=function(){cb(!!window.THREE);};s.onerror=next;
    document.head.appendChild(s);})();}
function rng(seed){var s=seed>>>0||1;
  return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");}

function register(cfg){
  window.GL_GAMES[cfg.id]=function(el,api){
    el.innerHTML="";
    var wrap=document.createElement("div");
    wrap.style.cssText="position:relative;width:100%;max-width:960px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none;background:#0b1020;border-radius:14px;overflow:hidden";
    el.appendChild(wrap);
    var msg=document.createElement("div");
    msg.style.cssText="color:#dbe7ff;text-align:center;padding:48px 18px;font-size:17px;line-height:1.6";
    msg.innerHTML=cfg.emoji+" Loading "+esc(cfg.title)+"…<br><span style='font-size:13px;color:#93a7cc'>First load downloads the Three.js engine (needs internet once).</span>";
    wrap.appendChild(msg);
    var destroyed=false,cleanupFns=[];
    loadThree(function(ok){
      if(destroyed)return;
      if(!ok){msg.innerHTML="😢 Could not load the 3D engine (Three.js CDN).<br>Please check your internet connection and press ↻ Restart.<br><span style='font-size:13px;color:#93a7cc'>All other Gaming Land games work offline; this 3D world needs the engine download once.</span>";return;}
      try{start();}catch(e){console.error(e);
        msg.textContent="Sorry, "+cfg.title+" failed to start on this device.";}
    });
    function start(){
      var THREE=window.THREE;msg.remove();
      var quality=api.difficulty==="easy"?"low":api.difficulty==="hard"?"high":"medium";
      var Q={low:{rad:1,seg:12,objs:0.55,pixel:1,shadow:false},
             medium:{rad:2,seg:18,objs:1,pixel:1.5,shadow:false},
             high:{rad:3,seg:24,objs:1.3,pixel:2,shadow:true}}[quality];
      var CH=60;
      var view=document.createElement("div");
      view.style.cssText="position:relative;width:100%;height:"+(innerWidth<820?"calc(100dvh - 12px)":"min(68vh,560px)")+";min-height:"+(innerWidth<820?"0":"340px");
      wrap.appendChild(view);
      var renderer=new THREE.WebGLRenderer({antialias:quality!=="low"});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,Q.pixel,(("ontouchstart" in window)||innerWidth<820)?1.5:2));
      renderer.shadowMap.enabled=Q.shadow;
      view.appendChild(renderer.domElement);
      renderer.domElement.style.cssText="width:100%;height:100%;display:block;touch-action:none";
      var scene=new THREE.Scene();
      scene.background=new THREE.Color(0x87ceeb);
      var fogBase=cfg.fog||[70,300];
      scene.fog=new THREE.Fog(0x87ceeb,fogBase[0],fogBase[1]);
      var camera=new THREE.PerspectiveCamera(62,16/9,0.1,1200);
      var hemi=new THREE.HemisphereLight(0xcfe8ff,0x5a7a4a,0.85);scene.add(hemi);
      var sun=new THREE.DirectionalLight(0xfff2d8,1.15);scene.add(sun);scene.add(sun.target);
      if(Q.shadow){sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
        sun.shadow.camera.left=-60;sun.shadow.camera.right=60;
        sun.shadow.camera.top=60;sun.shadow.camera.bottom=-60;}
      var sunBall=new THREE.Mesh(new THREE.SphereGeometry(16,14,10),
        new THREE.MeshBasicMaterial({color:0xffdf6b,fog:false}));
      var moonBall=new THREE.Mesh(new THREE.SphereGeometry(10,14,10),
        new THREE.MeshBasicMaterial({color:0xe8ecf5,fog:false}));
      scene.add(sunBall);scene.add(moonBall);
      var starGeo=new THREE.BufferGeometry(),sp=[];
      for(var i=0;i<600;i++){var th=Math.random()*Math.PI*2,ph=Math.random()*Math.PI*0.48;
        sp.push(Math.cos(th)*Math.cos(ph)*800,Math.sin(ph)*800+20,Math.sin(th)*Math.cos(ph)*800);}
      starGeo.setAttribute("position",new THREE.Float32BufferAttribute(sp,3));
      var starMat=new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,
        transparent:true,opacity:0,fog:false});
      var stars=new THREE.Points(starGeo,starMat);scene.add(stars);
      /* water sheet following the player */
      var water=null;
      if(cfg.waterLevel!==undefined){
        water=new THREE.Mesh(new THREE.PlaneGeometry(700,700),
          new THREE.MeshLambertMaterial({color:cfg.waterColor||0x1e88c7,
            transparent:true,opacity:0.72}));
        water.rotation.x=-Math.PI/2;water.position.y=cfg.waterLevel;scene.add(water);}
      /* shared geo / materials */
      var GEO={box:new THREE.BoxGeometry(1,1,1),cone:new THREE.ConeGeometry(1,1,7),
        sphere:new THREE.SphereGeometry(1,9,7),cyl:new THREE.CylinderGeometry(0.5,0.5,1,7),
        octa:new THREE.OctahedronGeometry(1)};
      var matCache={};
      function mat(color,opts){var k=color+(opts&&opts.e?"e":"")+(opts&&opts.t?"t":"");
        if(!matCache[k])matCache[k]=opts&&opts.e?
          new THREE.MeshBasicMaterial({color:color,transparent:!!opts.t,opacity:opts.t?0.55:1}):
          new THREE.MeshLambertMaterial({color:color,transparent:!!(opts&&opts.t),
            opacity:opts&&opts.t?0.6:1});
        return matCache[k];}
      function buildingTexture(){var c=document.createElement("canvas");
        c.width=64;c.height=128;var g=c.getContext("2d");
        g.fillStyle="#8d99ae";g.fillRect(0,0,64,128);
        for(var y=8;y<120;y+=14)for(var x=7;x<56;x+=13){
          g.fillStyle=Math.random()<0.55?"#ffe9a3":"#33415c";g.fillRect(x,y,8,9);}
        return new THREE.CanvasTexture(c);}
      var winTex=buildingTexture();
      var buildingMat=new THREE.MeshLambertMaterial({map:winTex,
        emissive:0xffca66,emissiveMap:winTex,emissiveIntensity:0});

      /* ---------- builders (H) ---------- */
      function mesh(parent,geo,m,x,y,z,sx,sy,sz,ry){
        var o=new THREE.Mesh(geo,m);o.position.set(x,y,z);
        o.scale.set(sx===undefined?1:sx,sy===undefined?1:sy,sz===undefined?1:sz);
        if(ry)o.rotation.y=ry;if(Q.shadow)o.castShadow=true;
        parent.add(o);return o;}
      var H={THREE:THREE,GEO:GEO,mat:mat,mesh:mesh,buildingMat:buildingMat,
        box:function(p,color,x,y,z,sx,sy,sz,ry){return mesh(p,GEO.box,mat(color),x,y,z,sx,sy,sz,ry);},
        cone:function(p,color,x,y,z,sx,sy,sz){return mesh(p,GEO.cone,mat(color),x,y,z,sx,sy,sz);},
        ball:function(p,color,x,y,z,s,sy,sz){return mesh(p,GEO.sphere,mat(color),x,y,z,s,sy||s,sz||s);},
        cyl:function(p,color,x,y,z,r,h,rz){var o=mesh(p,GEO.cyl,mat(color),x,y,z,r*2,h,r*2);
          if(rz)o.rotation.z=rz;return o;},
        glow:function(p,color,x,y,z,s){return mesh(p,GEO.sphere,mat(color,{e:1}),x,y,z,s,s,s);},
        ground:function(x,z){return L.heightAt(cfg.id,x,z);},
        tree:function(p,x,z,scale,pine,palm){
          var y=H.ground(x,z),g=new THREE.Group();g.position.set(x,y,z);p.add(g);
          var s=scale||1;
          var trunk=H.cyl(g,0x6d4c2f,0,1.5*s,0,0.22*s,3*s);
          if(palm)trunk.rotation.z=0.18;
          if(pine){H.cone(g,0x2f6b4f,0,4.4*s,0,1.9*s,5.4*s,1.9*s);
            H.cone(g,0x357a58,0,6.2*s,0,1.3*s,3.6*s,1.3*s);}
          else if(palm){for(var i=0;i<6;i++){var a=i/6*Math.PI*2;
              var leaf=H.box(g,0x2e9e4f,Math.cos(a)*1.5*s,3.6*s,Math.sin(a)*1.5*s,
                3*s,0.12*s,0.7*s,-a);leaf.rotation.z=Math.cos(a)*0.45;}}
          else{H.ball(g,0x2e7d32,0,4.1*s,0,2.1*s,2.4*s,2.1*s);
            H.ball(g,0x43a047,0.9*s,3.3*s,0.4*s,1.3*s);}
          return g;},
        rock:function(p,x,z,s){var y=H.ground(x,z);
          return H.ball(p,0x8a8f96,x,y+0.3*s,z,s,s*0.75,s*0.9);},
        bush:function(p,x,z,berry){var y=H.ground(x,z),g=new THREE.Group();
          g.position.set(x,y,z);p.add(g);
          H.ball(g,0x2f8f3e,0,0.7,0,1,0.8,1);
          if(berry)for(var i=0;i<7;i++){var a=i*2.4;
            H.glow(g,0xe5396b,Math.cos(a)*0.85,0.7+((i%3)-1)*0.3,Math.sin(a)*0.85,0.14);}
          return g;},
        house:function(p,x,z,ry,wall,roofC,big){
          var y=H.ground(x,z),g=new THREE.Group();g.position.set(x,y,z);
          g.rotation.y=ry||0;p.add(g);var w=big?9:7,d=big?8:6,h=big?5:4;
          H.box(g,wall||0xf3e5cf,0,h/2,0,w,h,d);
          var roof=H.cone(g,roofC||0xb5523c,0,h+1.6,0,w*0.74,3.2,d*0.74);
          roof.rotation.y=Math.PI/4;
          H.box(g,0x6d4c2f,0,1.1,d/2+0.06,1.3,2.2,0.12);
          H.box(g,0xffe9a3,-w/4,2.4,d/2+0.06,1.1,1.1,0.1);
          H.box(g,0xffe9a3,w/4,2.4,d/2+0.06,1.1,1.1,0.1);
          return{g:g,w:w,d:d,h:h};},
        building:function(p,x,z,w,hgt){
          var o=mesh(p,GEO.box,buildingMat,x,hgt/2,z,w,hgt,w,
            Math.floor(hash2(x,z)*4)*Math.PI/2);
          H.box(p,0x555f6e,x,hgt+0.4,z,w*0.5,0.8,w*0.5);
          return o;},
        person:function(colors,scale){
          var g=new THREE.Group(),s=scale||1;
          var skin=colors.skin||0xf2c49b;
          var torso=H.box(g,colors.shirt,0,1.25,0,0.78,1.05,0.44);
          if(colors.belt)H.box(g,colors.belt,0,0.78,0,0.82,0.16,0.48);
          if(colors.emblem)H.glow(g,colors.emblem,0,1.45,0.26,0.17);
          var head=H.ball(g,skin,0,2.12,0,0.36);
          H.ball(g,colors.hair||0x2b2118,0,2.3,-0.05,0.38,0.3,0.38);
          H.ball(g,0x222222,-0.13,2.14,0.32,0.05);
          H.ball(g,0x222222,0.13,2.14,0.32,0.05);
          if(colors.hat){H.cyl(g,colors.hat,0,2.42,0,0.55,0.08);
            H.cyl(g,colors.hat,0,2.58,0,0.34,0.3);}
          function limb(x,y,color,len,w){
            var pivot=new THREE.Group();pivot.position.set(x,y,0);g.add(pivot);
            H.box(pivot,color,0,-len/2,0,w,len,w);return pivot;}
          var armL=limb(-0.52,1.68,colors.shirt,0.95,0.26);
          var armR=limb(0.52,1.68,colors.shirt,0.95,0.26);
          H.ball(armL,skin,0,-0.98,0,0.15);H.ball(armR,skin,0,-0.98,0,0.15);
          var legL=limb(-0.22,0.78,colors.pants,0.78,0.3);
          var legR=limb(0.22,0.78,colors.pants,0.78,0.3);
          H.box(legL,colors.shoes||0x333333,0,-0.78,0.08,0.32,0.16,0.48);
          H.box(legR,colors.shoes||0x333333,0,-0.78,0.08,0.32,0.16,0.48);
          var cape=null;
          if(colors.cape){cape=H.box(g,colors.cape,0,1.25,-0.34,0.95,1.7,0.07);
            cape.rotation.x=0.16;}
          g.scale.setScalar(s);
          return{g:g,armL:armL,armR:armR,legL:legL,legR:legR,head:head,
            torso:torso,cape:cape};},
        animal:function(kind){
          var g=new THREE.Group(),parts={g:g,kind:kind};
          function legs(color,h,spread,len){
            parts.legs=[];
            [[-spread,len],[spread,len],[-spread,-len],[spread,-len]].forEach(function(p){
              var pivot=new THREE.Group();pivot.position.set(p[0],h,p[1]);g.add(pivot);
              H.box(pivot,color,0,-h/2,0,0.2,h,0.2);parts.legs.push(pivot);});}
          if(kind==="rabbit"){
            H.ball(g,0xd9d3c8,0,0.42,0,0.42,0.38,0.55);
            H.ball(g,0xe6e0d4,0,0.72,0.5,0.3);
            H.box(g,0xd9d3c8,-0.13,1.25,0.45,0.13,0.65,0.06);
            H.box(g,0xd9d3c8,0.13,1.25,0.45,0.13,0.65,0.06);
            H.ball(g,0xffffff,0,0.5,-0.55,0.18);
          }else if(kind==="chicken"){
            H.ball(g,0xffffff,0,0.45,0,0.4,0.38,0.5);
            H.ball(g,0xffffff,0,0.85,0.42,0.24);
            H.cone(g,0xff9800,0,0.82,0.72,0.12,0.3,0.12).rotation.x=Math.PI/2;
            H.ball(g,0xe53935,0,1.08,0.4,0.13);
            legs(0xffb74d,0.3,0.15,0.05);
          }else if(kind==="cow"){
            H.box(g,0xf5f0e6,0,1.25,0,1.15,1.15,2.1);
            H.ball(g,0x5d4037,0.35,1.5,0.3,0.42,0.5,0.6);
            H.ball(g,0x5d4037,-0.4,1.1,-0.5,0.38,0.45,0.55);
            H.box(g,0xf5f0e6,0,1.55,1.35,0.72,0.72,0.8);
            H.box(g,0xf8bbd0,0,1.3,1.78,0.6,0.4,0.12);
            H.cyl(g,0xd7ccc8,-0.5,1.95,1.25,0.07,0.5,1.1);
            H.cyl(g,0xd7ccc8,0.5,1.95,1.25,0.07,0.5,-1.1);
            H.ball(g,0xf8bbd0,0,0.62,-0.55,0.34,0.3,0.42);
            legs(0xe8e0d0,0.75,0.42,0.8);
          }else{ /* deer / wolf share a quadruped frame */
            var wolf=kind==="wolf";
            var body=wolf?0x616a75:0xb07a45,belly=wolf?0x9aa3ad:0xd9b98a;
            H.box(g,body,0,wolf?0.95:1.25,0,0.72,wolf?0.72:0.85,1.7);
            H.box(g,belly,0,wolf?0.72:1.0,0.1,0.6,0.4,1.3);
            var neck=H.box(g,body,0,wolf?1.15:1.75,0.95,0.42,wolf?0.5:0.85,0.5);
            neck.rotation.x=wolf?0.5:-0.35;
            H.box(g,body,0,wolf?1.35:2.15,1.3,0.5,0.48,0.75);
            H.box(g,belly,0,wolf?1.22:2.02,1.72,0.34,0.3,0.35);
            if(wolf){H.cone(g,body,-0.18,1.72,1.15,0.14,0.34,0.14);
              H.cone(g,body,0.18,1.72,1.15,0.14,0.34,0.14);
              H.glow(g,0xff2222,-0.14,1.42,1.66,0.06);
              H.glow(g,0xff2222,0.14,1.42,1.66,0.06);
              var tail=H.box(g,body,0,1.05,-1.05,0.2,0.2,0.8);tail.rotation.x=0.6;}
            else{H.cyl(g,0x8d6e63,-0.3,2.75,1.15,0.05,0.85,0.55);
              H.cyl(g,0x8d6e63,0.3,2.75,1.15,0.05,0.85,-0.55);
              H.ball(g,0xffffff,0,1.35,-0.9,0.2);}
            legs(body,wolf?0.62:0.9,0.26,0.62);
          }
          parts.head=g;return parts;},
        robot:function(){
          var g=new THREE.Group();
          H.box(g,0x78909c,0,1.35,0,1.0,1.25,0.62);
          H.box(g,0x546e7a,0,2.35,0,0.72,0.62,0.62);
          H.glow(g,0xff1744,-0.17,2.42,0.33,0.09);
          H.glow(g,0xff1744,0.17,2.42,0.33,0.09);
          H.glow(g,0xff9100,0,1.55,0.34,0.2);
          H.cyl(g,0x90a4ae,0,2.9,0,0.04,0.5);
          H.glow(g,0xff1744,0,3.18,0,0.1);
          function limb(x,y,len,w,color){var p=new THREE.Group();
            p.position.set(x,y,0);g.add(p);H.box(p,color,0,-len/2,0,w,len,w);return p;}
          var armL=limb(-0.68,1.85,1.1,0.3,0x607d8b),armR=limb(0.68,1.85,1.1,0.3,0x607d8b);
          var legL=limb(-0.28,0.75,0.75,0.36,0x455a64),legR=limb(0.28,0.75,0.75,0.36,0x455a64);
          return{g:g,armL:armL,armR:armR,legL:legL,legR:legR};},
        marker:function(p,x,y,z,color){
          var g=new THREE.Group();g.position.set(x,y,z);p.add(g);
          var beam=mesh(g,GEO.cyl,mat(color,{e:1,t:1}),0,5,0,1.1,10,1.1);
          beam.castShadow=false;
          var gem=mesh(g,GEO.octa,mat(color,{e:1}),0,3.2,0,0.55,0.8,0.55);
          return{g:g,gem:gem};},
        chest:function(p,x,z,gold){
          var y=H.ground(x,z),g=new THREE.Group();g.position.set(x,y,z);
          g.rotation.y=hash2(x,z)*3;p.add(g);
          H.box(g,gold?0xffc107:0x795548,0,0.45,0,1.5,0.9,1.0);
          H.box(g,gold?0xffd54f:0x8d6e63,0,1.02,0,1.55,0.3,1.05);
          H.glow(g,0xffe082,0,0.85,0.55,0.17);
          return g;}
      };

      /* ---------- HUD ---------- */
      var hud=document.createElement("div");
      hud.style.cssText="position:absolute;inset:0;z-index:4;pointer-events:none;color:#fff;font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.65)";
      hud.innerHTML=
        "<div id='owObj' style='position:absolute;top:10px;left:12px;max-width:58%;font-size:clamp(12px,2.5vw,15px);line-height:1.45;background:rgba(10,20,35,.45);border-radius:10px;padding:7px 10px'></div>"+
        "<div id='owBars' style='position:absolute;top:10px;left:12px;margin-top:0'></div>"+
        "<canvas id='owMap' width='118' height='118' style='position:absolute;top:10px;right:10px;width:min(120px,30vw) !important;height:min(120px,30vw) !important;max-width:120px;max-height:120px;z-index:5;pointer-events:none;border-radius:50%;background:rgba(10,20,35,.55);border:2px solid rgba(255,255,255,.5)'></canvas>"+
        "<div id='owToast' style='position:absolute;top:16%;left:50%;transform:translateX(-50%);font-size:clamp(15px,3.4vw,22px);text-align:center;background:rgba(10,20,35,.55);border-radius:12px;padding:8px 16px;opacity:0;transition:opacity .3s;max-width:88%'></div>"+
        "<div id='owPrompt' style='position:absolute;bottom:14%;left:50%;transform:translateX(-50%);font-size:clamp(13px,2.8vw,16px);background:rgba(10,20,35,.65);border-radius:999px;padding:7px 16px;display:none;white-space:nowrap;max-width:94%'></div>"+
        "<div id='owBar' style='position:absolute;left:10px;bottom:10px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:auto;max-width:72%'></div>";
      view.appendChild(hud);
      var objEl=hud.querySelector("#owObj"),barsEl=hud.querySelector("#owBars"),
        toastEl=hud.querySelector("#owToast"),promptEl=hud.querySelector("#owPrompt"),
        barEl=hud.querySelector("#owBar"),
        mapCtx=hud.querySelector("#owMap").getContext("2d");
      barsEl.style.cssText="position:absolute;left:12px;pointer-events:none;width:min(210px,42vw)";
      /* touch: joystick + buttons */
      var joy={x:0,y:0,id:null};
      var joyBase=document.createElement("div");
      joyBase.style.cssText="position:absolute;left:16px;bottom:64px;width:104px;height:104px;border-radius:50%;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.35);z-index:6;touch-action:none;display:none";
      var joyKnob=document.createElement("div");
      joyKnob.style.cssText="position:absolute;left:32px;top:32px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.75)";
      joyBase.appendChild(joyKnob);view.appendChild(joyBase);
      var touchBtns=document.createElement("div");
      touchBtns.style.cssText="position:absolute;right:12px;bottom:64px;z-index:6;display:none;flex-direction:column;gap:8px";
      view.appendChild(touchBtns);
      var help=document.createElement("div");
      help.className="glHelp";help.style.cssText="color:#aebedd;font-size:13px;padding:8px 12px;background:#10182e;line-height:1.6";
      help.textContent=cfg.help;wrap.appendChild(help);
      var isTouch=("ontouchstart" in window)||navigator.maxTouchPoints>0;
      if(isTouch){joyBase.style.display="block";touchBtns.style.display="flex";
        barEl.style.bottom="178px";}

      /* ---------- game context G ---------- */
      var G={THREE:THREE,scene:scene,camera:camera,H:H,cfg:cfg,api:api,Q:Q,
        x:cfg.spawn.x,z:cfg.spawn.z,y:0,vy:0,heading:cfg.spawn.heading||0,
        camYaw:cfg.spawn.heading||0,camPitch:0.42,camDist:13,
        grounded:true,swimming:false,flying:false,climbing:false,running:false,
        speedMul:1,paused:false,dead:false,dayT:cfg.startDayT!==undefined?cfg.startDayT:0.36,
        day:1,night:false,weather:"clear",weatherT:20,walkPhase:0,moving:0,
        state:{},entities:[],fx:[],projectiles:[],interactables:[],colliders:[],
        collected:{},keys:{},near:null,world:new THREE.Group(),time:0};
      scene.add(G.world);
      G.beep=function(f,d){if(api.beep)try{api.beep(f||880,d||0.12);}catch(e){}};
      var toastTimer=0;
      G.toast=function(t,secs){toastEl.textContent=t;toastEl.style.opacity="1";
        toastTimer=secs||3;};
      G.save=function(){if(!cfg.save)return;
        try{localStorage.setItem("gl-ow-"+cfg.id,JSON.stringify(cfg.save(G)));}catch(e){}};
      G.load=function(){try{var s=localStorage.getItem("gl-ow-"+cfg.id);
        return s?JSON.parse(s):null;}catch(e){return null;}};
      G.clearSave=function(){try{localStorage.removeItem("gl-ow-"+cfg.id);}catch(e){}};
      G.addInteract=function(it){G.interactables.push(it);return it;};
      G.addCollider=function(c){G.colliders.push(c);return c;};
      G.burst=function(x,y,z,color,n,spread){
        for(var i=0;i<(n||14);i++){
          var m=H.glow(scene,color,x,y,z,0.14+Math.random()*0.14);
          G.fx.push({mesh:m,life:0.7+Math.random()*0.5,
            vx:(Math.random()-0.5)*(spread||7),vy:Math.random()*6+2,
            vz:(Math.random()-0.5)*(spread||7),grav:11});}};
      G.shoot=function(color,speed,dmg,fromY){
        var m=H.glow(scene,color,G.x,fromY||(G.y+1.6),G.z,0.34);
        G.projectiles.push({mesh:m,life:2.2,dmg:dmg||10,
          vx:Math.sin(G.heading)*(speed||30),vy:1.2,vz:Math.cos(G.heading)*(speed||30)});
        G.beep(1180,0.1);};
      G.wander=function(e,dt,speed,home,radius){
        e.wt=(e.wt||0)-dt;
        if(e.wt<=0){e.wt=2+Math.random()*4;
          var a=Math.random()*Math.PI*2,r=Math.random()*(radius||16);
          e.tx=(home?home.x:e.x)+Math.cos(a)*r;e.tz=(home?home.z:e.z)+Math.sin(a)*r;
          e.idle=Math.random()<0.35;}
        if(e.idle){e.moving=0;return;}
        G.moveEntity(e,e.tx,e.tz,dt,speed);};
      G.moveEntity=function(e,tx,tz,dt,speed){
        var dx=tx-e.x,dz=tz-e.z,d=Math.sqrt(dx*dx+dz*dz);
        if(d<0.4){e.moving=0;return d;}
        e.heading=Math.atan2(dx,dz);e.moving=speed;
        e.x+=dx/d*speed*dt;e.z+=dz/d*speed*dt;
        e.phase=(e.phase||0)+dt*speed*2.4;return d;};
      G.placeEntity=function(e,bob){
        var gy=L.heightAt(cfg.id,e.x,e.z);
        e.g.position.set(e.x,gy+(bob?Math.abs(Math.sin(e.phase||0))*bob:0),e.z);
        e.g.rotation.y=e.heading||0;
        var sw=e.moving?Math.sin(e.phase||0)*0.65:0;
        if(e.legs)e.legs.forEach(function(l,i){l.rotation.x=(i%2?sw:-sw);});
        if(e.armL){e.armL.rotation.x=-sw;e.armR.rotation.x=sw;
          e.legL.rotation.x=sw;e.legR.rotation.x=-sw;}};
      /* player character */
      var hero=H.person(cfg.colors);scene.add(hero.g);G.hero=hero;
      G.y=L.heightAt(cfg.id,G.x,G.z);

      /* ---------- chunks ---------- */
      var chunks={};
      function chunkKey(cx,cz){return cx+","+cz;}
      function buildChunk(cx,cz){
        var group=new THREE.Group(),colliders=[],interact=[];
        var ox=cx*CH,oz=cz*CH;
        var seg=Q.seg,tg=new THREE.PlaneGeometry(CH,CH,seg,seg);
        tg.rotateX(-Math.PI/2);
        var pos=tg.attributes.position;
        for(var i=0;i<pos.count;i++){
          var wx=pos.getX(i)+ox+CH/2,wz=pos.getZ(i)+oz+CH/2;
          pos.setY(i,L.heightAt(cfg.id,wx,wz));}
        var cols=new Float32Array(pos.count*3);
        for(var j=0;j<pos.count;j++){
          var vx=pos.getX(j)+ox+CH/2,vz=pos.getZ(j)+oz+CH/2;
          var c=L.colorAt(cfg.id,vx,vz,pos.getY(j));
          cols[j*3]=c[0];cols[j*3+1]=c[1];cols[j*3+2]=c[2];}
        tg.setAttribute("color",new THREE.BufferAttribute(cols,3));
        tg.computeVertexNormals();
        var terrain=new THREE.Mesh(tg,new THREE.MeshLambertMaterial({vertexColors:true}));
        terrain.position.set(ox+CH/2,0,oz+CH/2);
        if(Q.shadow)terrain.receiveShadow=true;
        group.add(terrain);
        var ctx={group:group,cx:cx,cz:cz,ox:ox,oz:oz,
          rand:rng((cx*73856093)^(cz*19349663)^cfg.seed),
          collider:function(c){colliders.push(c);},
          interact:function(it){interact.push(it);}};
        if(cfg.chunk)cfg.chunk(G,ctx);
        scene.add(group);
        return{group:group,colliders:colliders,interact:interact,terrain:terrain};}
      function disposeChunk(ch){
        scene.remove(ch.group);
        ch.group.traverse(function(o){
          if(o.geometry&&Object.keys(GEO).every(function(k){return GEO[k]!==o.geometry;}))
            o.geometry.dispose();
          if(o.material&&o.material.vertexColors)o.material.dispose();});}
      function updateChunks(){
        var ccx=Math.floor(G.x/CH),ccz=Math.floor(G.z/CH);
        for(var dx=-Q.rad;dx<=Q.rad;dx++)for(var dz=-Q.rad;dz<=Q.rad;dz++){
          var key=chunkKey(ccx+dx,ccz+dz);
          if(!chunks[key])chunks[key]=buildChunk(ccx+dx,ccz+dz);}
        Object.keys(chunks).forEach(function(key){
          var p=key.split(",");
          if(Math.abs(+p[0]-ccx)>Q.rad||Math.abs(+p[1]-ccz)>Q.rad){
            disposeChunk(chunks[key]);delete chunks[key];}});}
      function allColliders(){
        var out=G.colliders.slice(),ccx=Math.floor(G.x/CH),ccz=Math.floor(G.z/CH);
        for(var dx=-1;dx<=1;dx++)for(var dz=-1;dz<=1;dz++){
          var ch=chunks[chunkKey(ccx+dx,ccz+dz)];
          if(ch)out=out.concat(ch.colliders);}
        return out;}
      function groundY(x,z,py){
        var g=L.heightAt(cfg.id,x,z),cols=allColliders();
        for(var i=0;i<cols.length;i++){var c=cols[i];
          if(c.h===undefined)continue;
          var inside=c.hw!==undefined?
            (Math.abs(x-c.x)<c.hw&&Math.abs(z-c.z)<c.hd):
            (dist2d(x,z,c.x,c.z)<(c.r||1));
          if(inside&&py>=c.h-2.2&&c.h>g)g=c.h;}
        return g;}
      G.groundY=groundY;

      /* ---------- setup / reset ---------- */
      var btnDefs=[];
      function buildButtons(){
        barEl.innerHTML="";touchBtns.innerHTML="";
        btnDefs=cfg.buttons?cfg.buttons(G):[];
        btnDefs.forEach(function(b){
          var btn=document.createElement("button");
          btn.style.cssText="pointer-events:auto;border:0;border-radius:999px;padding:8px 12px;font-weight:800;font-size:13px;background:rgba(15,25,45,.8);color:#fff;cursor:pointer";
          btn.textContent=typeof b.label==="function"?b.label():b.label;
          btn.onclick=function(){b.fn(G);refreshButtonLabels();};
          barEl.appendChild(btn);b._el=btn;});
        [["⬆ Jump","jump"],["✋ E","interact"],["🏃 Run","run"]].forEach(function(t){
          var btn=document.createElement("button");btn.textContent=t[0];
          btn.style.cssText="pointer-events:auto;border:0;border-radius:999px;padding:13px 16px;font-weight:800;font-size:14px;background:rgba(15,25,45,.8);color:#fff;touch-action:none";
          btn.addEventListener("pointerdown",function(e){e.preventDefault();
            if(t[1]==="jump")queueJump();
            else if(t[1]==="interact")doInteract();
            else G.touchRun=!G.touchRun;});
          touchBtns.appendChild(btn);});}
      function refreshButtonLabels(){
        btnDefs.forEach(function(b){if(b._el&&typeof b.label==="function")
          b._el.textContent=b.label();});}
      G.refreshButtons=refreshButtonLabels;
      function setupWorld(fresh){
        /* clear persistent world */
        scene.remove(G.world);
        G.world.traverse(function(o){
          if(o.geometry&&Object.keys(GEO).every(function(k){return GEO[k]!==o.geometry;}))
            o.geometry.dispose();});
        G.world=new THREE.Group();scene.add(G.world);
        G.entities=[];G.interactables=[];G.colliders=[];G.projectiles.forEach(function(p){
          scene.remove(p.mesh);});G.projectiles=[];
        G.state=cfg.initState?cfg.initState():{};
        if(!fresh&&cfg.load){var saved=G.load();if(saved)cfg.load(G,saved);}
        G.x=cfg.spawn.x;G.z=cfg.spawn.z;G.heading=cfg.spawn.heading||0;
        G.camYaw=G.heading;G.vy=0;G.flying=false;G.dead=false;G.speedMul=1;
        G.y=L.heightAt(cfg.id,G.x,G.z);
        if(cfg.setup)cfg.setup(G);
        buildButtons();updateChunks();}
      G.restart=function(){G.clearSave();G.collected={};
        Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});chunks={};
        G.day=1;G.dayT=cfg.startDayT!==undefined?cfg.startDayT:0.36;
        setupWorld(true);G.toast("↻ New game — good luck!");};
      setupWorld(false);

      /* ---------- input ---------- */
      var jumpQueued=false;
      function queueJump(){jumpQueued=true;}
      function doInteract(){if(G.near&&!G.dead){G.near.action(G);refreshButtonLabels();}}
      G.doInteract=doInteract;
      function onKeyDown(e){
        if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].indexOf(e.code)>=0)
          e.preventDefault();
        if(e.repeat)return;G.keys[e.code]=true;
        if(e.code==="Space")queueJump();
        if(e.code==="KeyE")doInteract();
        if(cfg.key&&!G.dead)cfg.key(e.code,G);
        refreshButtonLabels();}
      function onKeyUp(e){G.keys[e.code]=false;}
      window.addEventListener("keydown",onKeyDown);
      window.addEventListener("keyup",onKeyUp);
      cleanupFns.push(function(){window.removeEventListener("keydown",onKeyDown);
        window.removeEventListener("keyup",onKeyUp);});
      /* camera drag + click */
      var drag=null;
      function pDown(e){drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),moved:0};
        renderer.domElement.setPointerCapture&&
          renderer.domElement.setPointerCapture(e.pointerId);}
      function pMove(e){if(!drag||e.pointerId!==drag.id)return;
        var dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        drag.moved+=Math.abs(dx)+Math.abs(dy);
        G.camYaw-=dx*0.0055;G.camPitch=clamp(G.camPitch+dy*0.004,0.05,1.25);
        drag.x=e.clientX;drag.y=e.clientY;}
      function pUp(e){if(!drag||e.pointerId!==drag.id)return;
        if(drag.moved<6&&Date.now()-drag.t<350&&cfg.click&&!G.dead)cfg.click(G);
        drag=null;}
      function wheel(e){e.preventDefault();
        G.camDist=clamp(G.camDist+e.deltaY*0.02,7,24);}
      renderer.domElement.addEventListener("pointerdown",pDown);
      renderer.domElement.addEventListener("pointermove",pMove);
      renderer.domElement.addEventListener("pointerup",pUp);
      renderer.domElement.addEventListener("pointercancel",pUp);
      renderer.domElement.addEventListener("wheel",wheel,{passive:false});
      cleanupFns.push(function(){
        renderer.domElement.removeEventListener("pointerdown",pDown);
        renderer.domElement.removeEventListener("pointermove",pMove);
        renderer.domElement.removeEventListener("pointerup",pUp);
        renderer.domElement.removeEventListener("pointercancel",pUp);
        renderer.domElement.removeEventListener("wheel",wheel);});
      /* joystick */
      function joyMove(e){if(joy.id!==e.pointerId)return;
        var r=joyBase.getBoundingClientRect();
        var dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
        var d=Math.sqrt(dx*dx+dy*dy),max=38;
        if(d>max){dx*=max/d;dy*=max/d;}
        joy.x=dx/max;joy.y=dy/max;
        joyKnob.style.left=(32+dx)+"px";joyKnob.style.top=(32+dy)+"px";}
      function joyEnd(e){if(joy.id!==e.pointerId)return;
        joy.id=null;joy.x=0;joy.y=0;
        joyKnob.style.left="32px";joyKnob.style.top="32px";}
      joyBase.addEventListener("pointerdown",function(e){e.preventDefault();
        joy.id=e.pointerId;joyMove(e);});
      joyBase.addEventListener("pointermove",joyMove);
      joyBase.addEventListener("pointerup",joyEnd);
      joyBase.addEventListener("pointercancel",joyEnd);
      function resize(){var w=view.clientWidth||800,h=view.clientHeight||450;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
      resize();window.addEventListener("resize",resize);
      cleanupFns.push(function(){window.removeEventListener("resize",resize);});
      api.setInfo(cfg.info);
      api.onPause(function(){G.paused=true;});
      api.onResume(function(){G.paused=false;last=performance.now();});
      api.onRestart(function(){G.restart();});

      /* weather particles */
      var wCount=quality==="low"?350:750,wPos=new Float32Array(wCount*3);
      for(var wi=0;wi<wCount;wi++){wPos[wi*3]=(Math.random()-0.5)*80;
        wPos[wi*3+1]=Math.random()*40;wPos[wi*3+2]=(Math.random()-0.5)*80;}
      var wGeo=new THREE.BufferGeometry();
      wGeo.setAttribute("position",new THREE.BufferAttribute(wPos,3));
      var wMat=new THREE.PointsMaterial({color:0xffffff,size:0.3,transparent:true,opacity:0.85});
      var weatherPts=new THREE.Points(wGeo,wMat);weatherPts.visible=false;
      scene.add(weatherPts);

      var last=performance.now(),raf=0,tick=0;
      var skyDay=new THREE.Color(0x87ceeb),skyNight=new THREE.Color(0x0a1128),
        skyDusk=new THREE.Color(0xff9e5e),tmpC=new THREE.Color();
      function nearestInteract(){
        var best=null,bd=1e9;
        function consider(it){
          if(it.enabled&&!it.enabled(G))return;
          var ix=it.getX?it.getX():it.x,iz=it.getZ?it.getZ():it.z;
          var d=dist2d(G.x,G.z,ix,iz),r=it.r||3.6;
          if(it.auto&&d<(it.autoR||2.1)&&!it._done){it._done=true;it.action(G);}
          else if(!it.auto&&d<r&&d<bd){bd=d;best=it;}}
        G.interactables.forEach(consider);
        var ccx=Math.floor(G.x/CH),ccz=Math.floor(G.z/CH);
        for(var dx=-1;dx<=1;dx++)for(var dz=-1;dz<=1;dz++){
          var ch=chunks[chunkKey(ccx+dx,ccz+dz)];
          if(ch)ch.interact.forEach(consider);}
        return best;}
      function frame(now){
        raf=requestAnimationFrame(frame);
        var dt=Math.min(0.05,(now-last)/1000);last=now;
        if(G.paused){renderer.render(scene,camera);return;}
        G.time+=dt;tick++;
        /* ---- movement input ---- */
        var k=G.keys;
        var fwd=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0)-joy.y;
        var str=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0)+joy.x;
        fwd=clamp(fwd,-1,1);str=clamp(str,-1,1);
        G.running=!!(k.ShiftLeft||k.ShiftRight||G.touchRun);
        var terrainY=L.heightAt(cfg.id,G.x,G.z);
        G.swimming=cfg.waterLevel!==undefined&&terrainY<cfg.waterLevel-0.5&&
          G.y<=cfg.waterLevel+0.4&&!G.flying;
        var baseSpeed=cfg.speed?cfg.speed(G):8.5;
        var speed=baseSpeed*(G.running?1.65:1)*(G.swimming?0.45:1)*(G.speedMul||1);
        var fx=Math.sin(G.camYaw),fz=Math.cos(G.camYaw);
        var rx=-Math.cos(G.camYaw),rz=Math.sin(G.camYaw);
        var mx=fx*fwd+rx*str,mz=fz*fwd+rz*str;
        var ml=Math.sqrt(mx*mx+mz*mz);
        G.moving=0;
        if(ml>0.05&&!G.dead){
          mx/=Math.max(1,ml);mz/=Math.max(1,ml);
          var want=Math.atan2(mx,mz);
          var diff=((want-G.heading+Math.PI*3)%(Math.PI*2))-Math.PI;
          G.heading+=diff*Math.min(1,dt*11);
          G.x+=mx*speed*Math.min(1,ml)*dt;
          G.z+=mz*speed*Math.min(1,ml)*dt;
          G.moving=speed*Math.min(1,ml);
          G.walkPhase+=dt*G.moving*1.55;}
        /* ---- vertical: jump / gravity / fly / glide / climb / swim ---- */
        var gy=groundY(G.x,G.z,G.y);
        G.climbing=false;
        if(cfg.climb&&!G.flying&&!G.dead&&(fwd>0.2||k.Space)){
          var cols0=allColliders();
          for(var ci=0;ci<cols0.length;ci++){var c0=cols0[ci];
            if(c0.building&&G.y<c0.h-0.4&&
               Math.abs(G.x-c0.x)<c0.hw+1.1&&Math.abs(G.z-c0.z)<c0.hd+1.1){
              G.climbing=true;break;}}}
        if(G.flying){
          G.vy=(k.Space?9:0)-(k.KeyC?9:0);
          G.y+=G.vy*dt;
          if(G.y<gy+0.4){G.y=gy+0.4;}
          if(G.y>gy+70)G.y=gy+70;
          G.grounded=false;
        }else if(G.climbing){
          G.vy=6.5;G.y+=G.vy*dt;G.grounded=false;
          G.walkPhase+=dt*7;G.moving=Math.max(G.moving,3);
        }else if(G.swimming){
          G.y=lerp(G.y,cfg.waterLevel-0.55+Math.sin(G.time*2.2)*0.12,Math.min(1,dt*5));
          G.vy=0;G.grounded=false;jumpQueued=false;
        }else{
          if(jumpQueued&&G.grounded&&!G.dead){G.vy=9;G.grounded=false;
            G.beep(520,0.07);}
          jumpQueued=false;
          G.vy-=24*dt;
          if(cfg.glide&&!G.grounded&&k.Space&&G.vy<-2.4){
            G.vy=-2.4; /* glide: slow fall + drift forward */
            G.x+=Math.sin(G.heading)*7*dt;G.z+=Math.cos(G.heading)*7*dt;
            G.moving=Math.max(G.moving,7);}
          G.y+=G.vy*dt;
          gy=groundY(G.x,G.z,G.y);
          if(G.y<=gy){G.y=gy;G.vy=0;G.grounded=true;}
          else G.grounded=false;
        }
        if(cfg.bounds){var bd2=Math.sqrt(G.x*G.x+G.z*G.z);
          if(bd2>cfg.bounds){G.x*=cfg.bounds/bd2;G.z*=cfg.bounds/bd2;}}
        /* ---- horizontal collision ---- */
        if(!G.climbing){
          var cols=allColliders();
          for(var i2=0;i2<cols.length;i2++){var c=cols[i2];
            if(c.h!==undefined&&G.y>=c.h-0.5)continue; /* standing on top */
            if(c.hw!==undefined){
              var dxb=G.x-c.x,dzb=G.z-c.z;
              if(Math.abs(dxb)<c.hw+0.55&&Math.abs(dzb)<c.hd+0.55){
                var px=c.hw+0.55-Math.abs(dxb),pz=c.hd+0.55-Math.abs(dzb);
                if(px<pz)G.x=c.x+(dxb<0?-1:1)*(c.hw+0.55);
                else G.z=c.z+(dzb<0?-1:1)*(c.hd+0.55);}}
            else{var rr=(c.r||1)+0.55,dxc=G.x-c.x,dzc=G.z-c.z;
              var dc=dxc*dxc+dzc*dzc;
              if(dc<rr*rr&&dc>0.0001){var dcl=Math.sqrt(dc);
                G.x=c.x+dxc/dcl*rr;G.z=c.z+dzc/dcl*rr;}}}}
        updateChunks();
        /* ---- character pose ---- */
        hero.g.position.set(G.x,G.y,G.z);
        hero.g.rotation.y=G.heading;
        var swing=G.moving>0.2?Math.sin(G.walkPhase)*clamp(G.moving/9,0.3,1)*0.85:0;
        if(G.flying||(cfg.glide&&!G.grounded&&G.vy<0&&k.Space)){
          hero.g.rotation.x=1.15;hero.armL.rotation.x=-2.6;hero.armR.rotation.x=-2.6;
          hero.legL.rotation.x=0.15;hero.legR.rotation.x=-0.15;
          if(hero.cape)hero.cape.rotation.x=0.5+Math.sin(G.time*9)*0.15;
        }else if(G.swimming){
          hero.g.rotation.x=0.5;
          hero.armL.rotation.x=Math.sin(G.time*5)*1.6;
          hero.armR.rotation.x=Math.sin(G.time*5+Math.PI)*1.6;
          hero.legL.rotation.x=Math.sin(G.time*6)*0.6;
          hero.legR.rotation.x=-Math.sin(G.time*6)*0.6;
        }else if(G.climbing){
          hero.g.rotation.x=0.12;
          hero.armL.rotation.x=-2.4+Math.sin(G.walkPhase)*0.7;
          hero.armR.rotation.x=-2.4-Math.sin(G.walkPhase)*0.7;
          hero.legL.rotation.x=Math.sin(G.walkPhase)*0.8;
          hero.legR.rotation.x=-Math.sin(G.walkPhase)*0.8;
        }else{
          hero.g.rotation.x=G.moving>0.2?0.08:0;
          hero.armL.rotation.x=-swing;hero.armR.rotation.x=swing;
          hero.legL.rotation.x=G.grounded?swing:0.55;
          hero.legR.rotation.x=G.grounded?-swing:-0.35;
          if(hero.cape)hero.cape.rotation.x=0.16+clamp(G.moving/14,0,1)*0.75+
            Math.sin(G.time*6)*0.06;}
        hero.g.visible=!(G.hideHero);
        /* ---- day / night ---- */
        var prevT=G.dayT;
        G.dayT=(G.dayT+dt/(cfg.dayLength||240))%1;
        if(G.dayT<prevT){G.day++;if(cfg.onDay)cfg.onDay(G);}
        var elev=sunElevation(G.dayT);
        G.night=elev<-0.04;
        var dayK=clamp(elev*1.7+0.32,0,1);
        var duskK=Math.max(0,1-Math.abs(elev)*3.2);
        tmpC.copy(skyNight).lerp(skyDay,dayK).lerp(skyDusk,duskK*0.55);
        scene.background.copy(tmpC);scene.fog.color.copy(tmpC);
        var sunAng=(G.dayT-0.25)*Math.PI*2;
        sun.position.set(G.x+Math.cos(sunAng)*220,Math.max(16,elev*260),G.z+110);
        sun.target.position.set(G.x,0,G.z);
        sun.intensity=0.14+dayK*1.02;
        sun.color.setHSL(0.11,0.72,0.72-duskK*0.12);
        hemi.intensity=0.26+dayK*0.6;
        sunBall.position.set(G.x+Math.cos(sunAng)*720,elev*620,G.z+320);
        moonBall.position.set(G.x-Math.cos(sunAng)*720,-elev*620,G.z-320);
        starMat.opacity=Math.max(0,0.95-dayK*1.5);
        stars.position.set(G.x,0,G.z);
        buildingMat.emissiveIntensity=(1-dayK)*0.85;
        if(water){water.position.x=G.x;water.position.z=G.z;
          water.position.y=cfg.waterLevel+Math.sin(G.time*1.4)*0.06;}
        /* ---- weather ---- */
        G.weatherT-=dt;
        if(G.weatherT<=0){G.weatherT=38+Math.random()*30;
          var types=cfg.weather||["clear"];
          var w=types[Math.floor(Math.random()*types.length)];
          if(w!==G.weather){G.weather=w;
            if(cfg.onWeather)cfg.onWeather(G,w);
            if(w!=="clear")G.toast({rain:"🌧 Rain shower",snow:"❄️ Snowfall",
              fog:"🌫 Fog rolls in"}[w]||w,2.5);}}
        var precip=G.weather==="rain"||G.weather==="snow";
        weatherPts.visible=precip;
        if(precip){
          wMat.color.setHex(G.weather==="snow"?0xffffff:0x9fc4e8);
          wMat.size=G.weather==="snow"?0.34:0.2;
          var wp=wGeo.attributes.position,fall=G.weather==="snow"?7:34;
          for(var wi2=0;wi2<wCount;wi2++){
            var py=wp.getY(wi2)-fall*dt;if(py<0)py=40;
            wp.setY(wi2,py);
            if(G.weather==="snow")
              wp.setX(wi2,wp.getX(wi2)+Math.sin(now*0.001+wi2)*dt*1.6);}
          wp.needsUpdate=true;
          weatherPts.position.set(G.x,G.y,G.z);}
        if(G.weather==="fog"){scene.fog.near=22;scene.fog.far=115;}
        else if(G.weather==="rain"){scene.fog.near=fogBase[0]*0.7;scene.fog.far=fogBase[1]*0.72;}
        else{scene.fog.near=fogBase[0];scene.fog.far=fogBase[1];}
        /* ---- fx + projectiles ---- */
        for(var fi=G.fx.length-1;fi>=0;fi--){var f=G.fx[fi];
          f.life-=dt;f.vy-=(f.grav||0)*dt;
          f.mesh.position.x+=f.vx*dt;f.mesh.position.y+=f.vy*dt;
          f.mesh.position.z+=f.vz*dt;
          if(f.life<=0){scene.remove(f.mesh);G.fx.splice(fi,1);}}
        for(var pi=G.projectiles.length-1;pi>=0;pi--){var p=G.projectiles[pi];
          p.life-=dt;p.mesh.position.x+=p.vx*dt;
          p.mesh.position.y+=p.vy*dt;p.mesh.position.z+=p.vz*dt;
          var hit=false;
          if(cfg.onProjectile)hit=cfg.onProjectile(G,p);
          if(hit||p.life<=0){scene.remove(p.mesh);G.projectiles.splice(pi,1);}}
        /* ---- game update + interact ---- */
        if(cfg.update&&!G.dead)cfg.update(dt,G);
        G.near=G.dead?null:nearestInteract();
        if(G.near){promptEl.style.display="block";
          promptEl.textContent="✋ E — "+(typeof G.near.label==="function"?
            G.near.label(G):G.near.label);}
        else promptEl.style.display="none";
        if(toastTimer>0){toastTimer-=dt;
          if(toastTimer<=0)toastEl.style.opacity="0";}
        /* ---- camera ---- */
        var cd=G.camDist,cp=G.camPitch;
        var camX=G.x-Math.sin(G.camYaw)*Math.cos(cp)*cd;
        var camZ=G.z-Math.cos(G.camYaw)*Math.cos(cp)*cd;
        var camY=G.y+2+Math.sin(cp)*cd;
        var camGround=L.heightAt(cfg.id,camX,camZ)+1.4;
        if(camY<camGround)camY=camGround;
        camera.position.lerp(new THREE.Vector3(camX,camY,camZ),
          Math.min(1,dt*7));
        camera.lookAt(G.x,G.y+2.1,G.z);
        /* ---- HUD (throttled) ---- */
        if(tick%12===0){
          var hudData=cfg.hud?cfg.hud(G):{objective:"",bars:[],info:""};
          var clockH=Math.floor(G.dayT*24),
            clockM=Math.floor((G.dayT*24-clockH)*60);
          objEl.innerHTML="<div>"+esc(hudData.objective)+"</div>"+
            "<div style='font-size:12px;opacity:.92'>"+esc(hudData.info||"")+
            " · 🕐 "+("0"+clockH).slice(-2)+":"+("0"+clockM).slice(-2)+
            (cfg.showDay?" · Day "+G.day:"")+"</div>";
          barsEl.style.top=(objEl.offsetTop+objEl.offsetHeight+8)+"px";
          barsEl.innerHTML=(hudData.bars||[]).map(function(b){
            var pct=clamp(b.val/(b.max||100)*100,0,100);
            return "<div style='margin-top:4px;font-size:11px'>"+esc(b.label)+
              "<div style='height:9px;background:rgba(0,0,0,.5);border-radius:99px;overflow:hidden'>"+
              "<div style='height:100%;width:"+pct+"%;background:"+b.color+
              ";border-radius:99px'></div></div></div>";}).join("");
          if(cfg.score)api.setScore(Math.floor(cfg.score(G)));
          refreshButtonLabels();drawMap();}
        if(tick%600===0)G.save();
        renderer.render(scene,camera);
      }
      function drawMap(){
        var g=mapCtx,S=118,scale=cfg.mapScale||0.55;
        g.clearRect(0,0,S,S);
        g.fillStyle=cfg.mapBg||"rgba(46,90,52,.9)";g.fillRect(0,0,S,S);
        if(cfg.mapDraw)cfg.mapDraw(g,G,S,scale);
        (cfg.markers?cfg.markers(G):[]).forEach(function(m){
          var mx=S/2+(m.x-G.x)*scale,mz=S/2+(m.z-G.z)*scale;
          if(mx<4||mx>S-4||mz<4||mz>S-4)return;
          g.fillStyle=m.color;g.beginPath();
          g.arc(mx,mz,m.big?5:3.5,0,Math.PI*2);g.fill();
          if(m.label){g.fillStyle="#fff";g.font="bold 9px system-ui";
            g.fillText(m.label,mx-3,mz-6);}});
        g.save();g.translate(S/2,S/2);
        g.rotate(Math.atan2(Math.sin(G.heading),-Math.cos(G.heading))+Math.PI);
        g.fillStyle="#ff4757";g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);
        g.lineTo(-5,6);g.closePath();g.fill();g.restore();
        g.fillStyle="#fff";g.font="bold 11px system-ui";g.fillText("N",S/2-3,13);}
      raf=requestAnimationFrame(frame);
      cleanupFns.push(function(){
        cancelAnimationFrame(raf);G.save();
        Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});
        renderer.dispose();
        if(renderer.domElement.parentNode)
          renderer.domElement.parentNode.removeChild(renderer.domElement);});
    }
    return function(){destroyed=true;
      cleanupFns.forEach(function(f){try{f();}catch(e){}});};
  };
}

/* ================= 1. LOST WORLD — jungle island adventure ================= */
var STATUE_SPOTS=[{x:16,z:-14,name:"Ruins Statue"},{x:-62,z:34,name:"Cave Statue"},
  {x:-30,z:-72,name:"Waterfall Statue"}];
var GEM_SPOTS=[{x:-66,z:48},{x:-38,z:-82},{x:96,z:38},{x:58,z:-96},{x:-105,z:-30}];
var CHEST_SPOTS=[{x:24,z:34},{x:-28,z:8},{x:44,z:-34},{x:-84,z:-8},
  {x:8,z:-52},{x:92,z:-30},{x:-14,z:72},{x:60,z:56}];
register({
  id:"lost-world",title:"Lost World",emoji:"🗿",seed:12345,
  info:"🗿 Lost World — explore the jungle island, find 3 Golden Statues, open the temple!",
  help:"🗿 WASD move · drag mouse camera · Shift run · Space jump · E collect/open. Swim slowly in the sea. Follow the gold markers on the minimap!",
  colors:{shirt:0xc96f2e,pants:0x5d4a2f,hair:0x2b2118,hat:0xd9b84a,shoes:0x4e342e},
  spawn:{x:0,z:20,heading:Math.PI},waterLevel:0.25,waterColor:0x1493c7,
  fog:[75,340],dayLength:300,weather:["clear","clear","rain","fog"],bounds:230,
  mapBg:"rgba(24,92,110,.92)",mapScale:0.5,
  initState:function(){return{statues:0,treasures:0,gems:0,final:false,
    taken:{}};},
  save:function(G){var s=G.state;return{statues:s.statues,treasures:s.treasures,gems:s.gems,final:s.final,taken:s.taken};},
  load:function(G,s){if(s&&typeof s.statues==="number")G.state=s;},
  score:function(G){return G.state.treasures;},
  hud:function(G){var s=G.state,st=L.lostStage(s.statues,s.final);
    return{objective:st.objective,
      info:"🏆 Treasures "+s.treasures+" · 💎 Gems "+s.gems+"/5 · 🗿 "+s.statues+"/3",
      bars:[{label:"🗿 Statues",val:s.statues,max:3,color:"#ffd23f"}]};},
  markers:function(G){var s=G.state,out=[];
    STATUE_SPOTS.forEach(function(p,i){if(!s.taken["statue"+i])
      out.push({x:p.x,z:p.z,color:"#ffd23f",label:"🗿",big:true});});
    if(s.statues>=3&&!s.final)out.push({x:TEMPLE.x,z:TEMPLE.z,color:"#ff9100",label:"🏛",big:true});
    return out;},
  mapDraw:function(g,G,S,scale){ /* island disc */
    g.fillStyle="rgba(46,125,50,.9)";g.beginPath();
    g.arc(S/2-G.x*scale,S/2-G.z*scale,150*scale,0,Math.PI*2);g.fill();},
  chunk:function(G,ctx){
    var H=G.H,rand=ctx.rand,n=Math.round(30*G.Q.objs);
    for(var i=0;i<n;i++){
      var x=ctx.ox+4+rand()*52,z=ctx.oz+4+rand()*52;
      var b=L.biomeAt("lost-world",x,z),h=L.lostHeight(x,z);
      if(b==="water")continue;
      var r=rand();
      if(b==="beach"){if(r<0.4){H.tree(ctx.group,x,z,0.9+rand()*0.5,false,true);
          ctx.collider({x:x,z:z,r:0.7,h:h+3});}
        else if(r<0.55)H.rock(ctx.group,x,z,0.7+rand());}
      else if(b==="ruins"){if(r<0.45){ /* broken pillars */
          var ph=1.5+rand()*4.5;
          H.cyl(ctx.group,0xb8b0a0,x,h+ph/2,z,0.55,ph);
          H.box(ctx.group,0xa89f8d,x,h+0.3,z,1.5,0.6,1.5);
          ctx.collider({x:x,z:z,r:0.9,h:h+ph});}
        else if(r<0.7)H.tree(ctx.group,x,z,0.9+rand()*0.6);}
      else if(r<0.62){H.tree(ctx.group,x,z,1+rand()*0.9);
        ctx.collider({x:x,z:z,r:0.7,h:h+3});}
      else if(r<0.78)H.bush(ctx.group,x,z,false);
      else if(r<0.9){H.rock(ctx.group,x,z,0.8+rand()*1.6);
        ctx.collider({x:x,z:z,r:1,h:h+1.2});}
      else H.cone(ctx.group,0x43a047,x,h+0.5,z,0.5,1,0.5); /* fern tuft */
    }},
  setup:function(G){
    var H=G.H,s=G.state,W=G.world;
    /* temple: stepped pyramid + gate + final treasure */
    var tx=TEMPLE.x,tz=TEMPLE.z,ty=L.lostHeight(tx,tz);
    [[26,2.2],[20,2.2],[14,2.2]].forEach(function(step,i){
      var top=ty+step[1]*(i+1);
      H.box(W,0xb0a58e,tx,ty+step[1]*(i+0.5),tz,step[0],step[1],step[0]);
      G.addCollider({x:tx,z:tz,hw:step[0]/2,hd:step[0]/2,h:top});});
    var roofY=ty+6.6;
    [[-5,-5],[5,-5],[-5,5],[5,5]].forEach(function(p){
      H.cyl(W,0xc2b89e,tx+p[0],roofY+2.6,tz+p[1],0.7,5.2);
      G.addCollider({x:tx+p[0],z:tz+p[1],r:0.9,h:roofY+5.2});});
    H.box(W,0x9c8f74,tx,roofY+5.6,tz,14,1.1,14);
    H.cone(W,0x8a7a5c,tx,roofY+8,tz,7.5,3.8,7.5).rotation.y=Math.PI/4;
    /* gate door on the south face of the top step */
    var gate=H.box(W,0x6d4c2f,tx,ty+5.4,tz+7.15,4.4,4.6,0.5);
    H.glow(W,0xffd23f,tx,ty+6.6,tz+7.5,0.4);
    var gateCollider=G.addCollider({x:tx,z:tz+7.15,hw:2.2,hd:0.4,h:roofY+3});
    G.state._gate={mesh:gate,collider:gateCollider,open:s.statues>=3,baseY:ty+5.4};
    if(s.statues>=3){gate.position.y=ty+1.2;gateCollider.h=ty+0.1;}
    var finalChest=H.chest(W,tx,tz,true);
    finalChest.position.y=roofY;finalChest.scale.setScalar(1.5);
    var finalMark=H.marker(W,tx,roofY,tz,0xff9100);
    finalMark.g.visible=s.statues>=3&&!s.final;
    G.state._finalMark=finalMark;
    G.addInteract({x:tx,z:tz,r:4.2,label:"Claim the Final Treasure 🏆",
      enabled:function(){return s.statues>=3&&!s.final;},
      action:function(){
        if(G.y<roofY-2){G.toast("⬆ Climb the temple steps first!");return;}
        s.final=true;s.treasures++;finalMark.g.visible=false;
        G.burst(tx,roofY+2,tz,0xffd23f,36,10);G.beep(1568,0.35);
        G.toast("🏆 FINAL TREASURE FOUND! You conquered the Lost World!",6);
        G.save();}});
    /* cave arch */
    var cx=CAVE.x,cz=CAVE.z,cy=L.lostHeight(cx,cz);
    H.rock(W,cx-4.5,cz,3.4);H.rock(W,cx+4.5,cz,3.4);
    var arch=H.box(W,0x7d7a72,cx,cy+6.4,cz,12,2.6,5);arch.rotation.z=0.05;
    H.rock(W,cx,cz-6,4.5);
    G.addCollider({x:cx-4.5,z:cz,r:2.6,h:cy+5});
    G.addCollider({x:cx+4.5,z:cz,r:2.6,h:cy+5});
    G.addCollider({x:cx,z:cz-6,r:3.4,h:cy+6});
    /* waterfall: cliff + animated translucent sheet + pool foam */
    var fx=FALLS.x,fz=FALLS.z;
    H.rock(W,fx-7,fz-4,5);H.rock(W,fx+7,fz-4,5);H.rock(W,fx,fz-9,6);
    var fallTex=(function(){var c=document.createElement("canvas");
      c.width=32;c.height=64;var g=c.getContext("2d");
      g.fillStyle="rgba(140,210,245,0.55)";g.fillRect(0,0,32,64);
      g.fillStyle="rgba(255,255,255,0.75)";
      for(var i=0;i<26;i++)g.fillRect(Math.random()*30,Math.random()*64,2,9);
      var t=new G.THREE.CanvasTexture(c);
      t.wrapS=t.wrapT=G.THREE.RepeatWrapping;return t;})();
    var fall=new G.THREE.Mesh(new G.THREE.PlaneGeometry(7,15),
      new G.THREE.MeshBasicMaterial({map:fallTex,transparent:true,
        opacity:0.85,side:G.THREE.DoubleSide,depthWrite:false}));
    var poolY=L.lostHeight(fx,fz+16);
    fall.position.set(fx,poolY+7.5,fz+7);W.add(fall);
    G.state._fallTex=fallTex;
    for(var fi=0;fi<6;fi++)H.ball(W,0xffffff,fx-3+fi*1.2,poolY+0.35,fz+9.5,0.8,0.35,0.8);
    /* statues */
    STATUE_SPOTS.forEach(function(p,i){
      if(s.taken["statue"+i])return;
      var y=L.lostHeight(p.x,p.z),g=new G.THREE.Group();
      g.position.set(p.x,y,p.z);W.add(g);
      H.box(g,0xa89f8d,0,0.7,0,1.8,1.4,1.8);
      var fig=H.person({shirt:0xffc107,pants:0xffa000,hair:0xffd54f,
        skin:0xffe082,shoes:0xff8f00},0.95);
      fig.g.position.y=1.4;fig.armL.rotation.x=-2.8;fig.armR.rotation.x=-2.8;
      g.add(fig.g);
      var mk=H.marker(W,p.x,y,p.z,0xffd23f);
      G.addInteract({x:p.x,z:p.z,r:3.8,label:"Take the "+p.name+" 🗿",
        enabled:function(){return !s.taken["statue"+i];},
        action:function(){s.taken["statue"+i]=true;s.statues++;s.treasures++;
          W.remove(g);W.remove(mk.g);
          G.burst(p.x,y+2.5,p.z,0xffd23f,30,9);G.beep(1318,0.3);
          if(s.statues>=3){G.toast("🗝 All 3 statues! The temple gate rumbles open…",5);
            if(G.state._finalMark)G.state._finalMark.g.visible=true;}
          else G.toast("🗿 "+p.name+" found! ("+s.statues+"/3)",4);
          G.save();}});});
    /* hidden gems (auto-collect) */
    GEM_SPOTS.forEach(function(p,i){
      if(s.taken["gem"+i])return;
      var y=L.lostHeight(p.x,p.z);
      var gem=H.mesh(W,H.GEO.octa,H.mat(0x26e0ff,{e:1}),p.x,y+1.3,p.z,0.55,0.85,0.55);
      G.entities.push({g:gem,x:p.x,z:p.z,spin:true,baseY:y+1.3});
      G.addInteract({x:p.x,z:p.z,auto:true,autoR:2.2,
        enabled:function(){return !s.taken["gem"+i];},
        action:function(){s.taken["gem"+i]=true;s.gems++;s.treasures++;
          gem.visible=false;G.burst(p.x,y+1.6,p.z,0x26e0ff,22,7);
          G.beep(1760,0.25);G.toast("💎 Secret gem found! ("+s.gems+"/5)",3.5);
          G.save();}});});
    /* treasure chests */
    CHEST_SPOTS.forEach(function(p,i){
      if(s.taken["chest"+i])return;
      var chest=H.chest(W,p.x,p.z,false);
      G.addInteract({x:p.x,z:p.z,r:3.4,label:"Open treasure chest 🏺",
        enabled:function(){return !s.taken["chest"+i];},
        action:function(){s.taken["chest"+i]=true;s.treasures++;
          chest.rotation.x=-0.5;G.burst(p.x,L.lostHeight(p.x,p.z)+1.6,p.z,0xffd23f,24,8);
          G.beep(1046,0.25);G.toast("🏺 Treasure! Total: "+s.treasures,3);
          G.save();}});});
    G.toast("🗿 Find the 3 Golden Statues to open the temple!",4.5);
  },
  update:function(dt,G){
    var s=G.state;
    if(s._fallTex)s._fallTex.offset.y-=dt*1.6;
    if(s._gate&&s.statues>=3&&!s._gate.open){
      s._gate.open=true;s._gate.collider.h=0;
      G.beep(196,0.6);}
    if(s._gate&&s._gate.open&&s._gate.mesh.position.y>s._gate.baseY-4.2)
      s._gate.mesh.position.y-=dt*1.6;
    if(s._finalMark&&s._finalMark.g.visible)
      s._finalMark.gem.rotation.y+=dt*2.4;
    G.entities.forEach(function(e){if(e.spin&&e.g.visible){
      e.g.rotation.y+=dt*2.6;
      e.g.position.y=e.baseY+Math.sin(G.time*2.4+e.x)*0.25;}});
  }
});

/* ================= 2. WILDERNESS — survival ================= */
register({
  id:"wilderness",title:"Wilderness Survival",emoji:"🏕️",seed:777,
  info:"🏕️ Wilderness — gather, craft, eat, build, and survive the nights!",
  help:"🏕️ WASD move · drag camera · Shift run · Space jump · E gather · Q eat · F campfire (3 wood+2 stone) · X axe (2 wood+3 stone) · B shelter (5 wood) · R attack. Wolves hunt at night — fire keeps them away!",
  colors:{shirt:0x33691e,pants:0x4e342e,hair:0x1b1208,shoes:0x3e2723},
  spawn:{x:0,z:40,heading:Math.PI},waterLevel:-0.55,waterColor:0x2e7fc2,
  fog:[70,320],dayLength:210,showDay:true,
  weather:["clear","clear","rain","snow","fog"],
  mapBg:"rgba(38,80,44,.92)",mapScale:0.5,
  initState:function(){return{health:100,hunger:100,energy:100,
    inv:{wood:0,stone:0,food:1},axe:false,campfires:[],shelters:[],
    kills:0,gathered:0};},
  save:function(G){var s=G.state;return{health:s.health,hunger:s.hunger,
    energy:s.energy,inv:s.inv,axe:s.axe,kills:s.kills,gathered:s.gathered,
    day:G.day};},
  load:function(G,s){if(s&&s.inv){var st=G.state;
    st.health=s.health;st.hunger=s.hunger;st.energy=s.energy;st.inv=s.inv;
    st.axe=!!s.axe;st.kills=s.kills||0;st.gathered=s.gathered||0;
    if(s.day)G.day=s.day;}},
  score:function(G){return (G.day-1)*100+G.state.kills*25+G.state.gathered;},
  hud:function(G){var s=G.state;
    var obj=G.dead?"💀 You didn't survive… press ↻ Restart to try again":
      G.night?"🌙 Night! Stay near a campfire — wolves are hunting 🐺":
      s.hunger<30?"🍒 You're hungry — eat (Q) or pick berries":
      !s.axe?"🪓 Gather wood & stone, craft an axe (X) and a campfire (F)":
      "🌲 Survive! Build a shelter (B), stock food before night";
    return{objective:obj,
      info:"🪵 "+s.inv.wood+" · 🪨 "+s.inv.stone+" · 🍒 "+s.inv.food+
        (s.axe?" · 🪓 axe":"")+" · 🐺 "+s.kills,
      bars:[{label:"❤️ Health",val:s.health,max:100,color:"#ef5350"},
        {label:"🍗 Hunger",val:s.hunger,max:100,color:"#ffb74d"},
        {label:"⚡ Energy",val:s.energy,max:100,color:"#ffee58"}]};},
  markers:function(G){var out=[];
    G.state.campfires.forEach(function(c){
      out.push({x:c.x,z:c.z,color:"#ff9100",label:"🔥"});});
    G.state.shelters.forEach(function(c){
      out.push({x:c.x,z:c.z,color:"#8bc34a",label:"⛺"});});
    G.entities.forEach(function(e){if(e.kind==="wolf"&&e.hp>0)
      out.push({x:e.x,z:e.z,color:"#ff1744",label:"🐺"});});
    return out;},
  buttons:function(G){return[
    {label:function(){return "🍒 Eat ("+G.state.inv.food+")";},
     fn:function(){eat(G);}},
    {label:function(){return "🔥 Fire ("+L.recipeText("campfire")+")";},
     fn:function(){craft(G,"campfire");}},
    {label:function(){return G.state.axe?"🪓 Axe ✓":"🪓 Axe ("+L.recipeText("axe")+")";},
     fn:function(){craft(G,"axe");}},
    {label:function(){return "⛺ Shelter ("+L.recipeText("shelter")+")";},
     fn:function(){craft(G,"shelter");}},
    {label:"⚔️ Attack",fn:function(){attack(G);}}];},
  key:function(code,G){
    if(code==="KeyQ")eat(G);
    else if(code==="KeyF")craft(G,"campfire");
    else if(code==="KeyX")craft(G,"axe");
    else if(code==="KeyB")craft(G,"shelter");
    else if(code==="KeyR")attack(G);},
  click:function(G){attack(G);},
  chunk:function(G,ctx){
    var H=G.H,rand=ctx.rand,n=Math.round(26*G.Q.objs);
    for(var i=0;i<n;i++){
      var x=ctx.ox+4+rand()*52,z=ctx.oz+4+rand()*52;
      var b=L.biomeAt("wilderness",x,z),h=L.wildHeight(x,z);
      if(b==="river")continue;
      var r=rand(),id=ctx.cx+","+ctx.cz+":"+i;
      if(G.collected[id])continue;
      if(r<0.42){var pine=b==="mountain"||b==="snow"||rand()<0.6;
        var tree=H.tree(ctx.group,x,z,0.95+rand()*0.8,pine);
        ctx.collider({x:x,z:z,r:0.7,h:h+3});
        (function(id,tree){ctx.interact({x:x,z:z,r:3.6,id:id,
          label:function(){return "Chop tree 🪵"+(G.state.axe?" (axe: +3)":"");},
          action:function(){gather(G,"wood",G.state.axe?3:2,tree,id,"🪵");}});})(id,tree);}
      else if(r<0.58){var rock=H.rock(ctx.group,x,z,0.9+rand()*1.5);
        ctx.collider({x:x,z:z,r:1,h:h+1.2});
        (function(id,rock){ctx.interact({x:x,z:z,r:3.6,id:id,label:"Mine rock 🪨",
          action:function(){gather(G,"stone",G.state.axe?3:2,rock,id,"🪨");}});})(id,rock);}
      else if(r<0.72){var bush=H.bush(ctx.group,x,z,true);
        (function(id,bush){ctx.interact({x:x,z:z,r:3.4,id:id,label:"Pick berries 🍒",
          action:function(){gather(G,"food",2,bush,id,"🍒");}});})(id,bush);}
      else if(r<0.86)H.cone(ctx.group,0x558b2f,x,h+0.45,z,0.45,0.9,0.45);
      else H.glow(ctx.group,[0xff8a80,0xfff59d,0xce93d8][i%3],x,h+0.5,z,0.16);
    }},
  setup:function(G){
    var H=G.H,W=G.world;
    /* wildlife */
    for(var i=0;i<5;i++)spawnAnimal(G,"rabbit");
    for(var j=0;j<4;j++)spawnAnimal(G,"deer");
    G.state.wolfTimer=0;
    G.toast("🏕️ Gather wood & stone before night falls!",4.5);
    function spawnAnimal(G,kind){
      var a=H.animal(kind);W.add(a.g);
      var ang=Math.random()*Math.PI*2,d=18+Math.random()*30;
      var e={g:a.g,legs:a.legs,kind:kind,
        x:G.x+Math.cos(ang)*d,z:G.z+Math.sin(ang)*d,
        heading:Math.random()*6.28,phase:Math.random()*6,hp:kind==="deer"?30:12,
        home:null};
      e.home={x:e.x,z:e.z};
      G.entities.push(e);return e;}
    G.state._spawnAnimal=spawnAnimal;
  },
  onDay:function(G){G.toast("🌅 Day "+G.day+" — you survived the night!",4);
    G.beep(880,0.25);G.save();},
  update:function(dt,G){
    var s=G.state,H=G.H;
    var nearFire=s.campfires.some(function(c){
      return L.dist2d(G.x,G.z,c.x,c.z)<7;});
    var nearShelter=s.shelters.some(function(c){
      return L.dist2d(G.x,G.z,c.x,c.z)<6;});
    var t=L.survivalTick(s,dt,{running:G.running&&G.moving>1,night:G.night,
      resting:nearFire||nearShelter,healing:nearFire||nearShelter});
    s.health=t.health;s.hunger=t.hunger;s.energy=t.energy;
    if(s.health<=0&&!G.dead){G.dead=true;G.beep(220,0.7);
      G.toast("💀 You didn't survive Day "+G.day+". Press ↻ Restart.",8);
      G.clearSave();}
    /* campfire flames flicker */
    s.campfires.forEach(function(c){
      if(c.flame){c.flame.scale.y=1+Math.sin(G.time*11+c.x)*0.25;
        c.flame.rotation.y+=dt*3;}
      if(c.light)c.light.intensity=1.3+Math.sin(G.time*9+c.z)*0.35;});
    /* wolves at night */
    s.wolfTimer-=dt;
    var wolves=G.entities.filter(function(e){return e.kind==="wolf"&&e.hp>0;});
    if(G.night&&s.wolfTimer<=0&&wolves.length<2+Math.min(2,G.day-1)){
      s.wolfTimer=14;
      var a=H.animal("wolf");G.world.add(a.g);
      var ang=Math.random()*Math.PI*2;
      G.entities.push({g:a.g,legs:a.legs,kind:"wolf",hp:34,
        x:G.x+Math.cos(ang)*42,z:G.z+Math.sin(ang)*42,
        heading:0,phase:0,biteT:0});
      G.toast("🐺 A wolf is hunting you!",3);G.beep(330,0.3);}
    /* animals */
    for(var i=G.entities.length-1;i>=0;i--){var e=G.entities[i];
      if(e.hp<=0)continue;
      var d=L.dist2d(G.x,G.z,e.x,e.z);
      if(e.kind==="wolf"){
        if(!G.night){ /* flee at dawn */
          G.moveEntity(e,e.x+(e.x-G.x),e.z+(e.z-G.z),dt,7);
          if(d>55){G.world.remove(e.g);G.entities.splice(i,1);continue;}}
        else if(nearFire&&d<11){ /* fire keeps wolves back */
          G.moveEntity(e,e.x+(e.x-G.x)*2,e.z+(e.z-G.z)*2,dt,3.5);}
        else if(d>1.9)G.moveEntity(e,G.x,G.z,dt,5.6);
        else{e.moving=0;e.heading=Math.atan2(G.x-e.x,G.z-e.z);
          e.biteT-=dt;
          if(e.biteT<=0){e.biteT=1.1;
            s.health=L.applyDamage(s.health,L.combatDamage(9,0));
            G.beep(180,0.2);G.burst(G.x,G.y+1.4,G.z,0xff1744,8,5);
            G.toast("🐺 Wolf bite! ❤️ "+Math.ceil(s.health),1.6);}}
        G.placeEntity(e,0.06);
      }else{
        if(d<7){ /* flee the player */
          G.moveEntity(e,e.x+(e.x-G.x)*2,e.z+(e.z-G.z)*2,dt,
            e.kind==="rabbit"?6.5:7.5);
          e.home={x:e.x,z:e.z};}
        else G.wander(e,dt,e.kind==="rabbit"?2.6:2.2,e.home,20);
        G.placeEntity(e,e.kind==="rabbit"&&e.moving?0.34:0.05);
      }}
  }
});
function gather(G,res,amount,mesh,id,icon){
  G.collected[id]=true;if(mesh)mesh.visible=false;
  G.state.inv[res]+=amount;G.state.gathered+=amount;
  G.beep(res==="food"?990:660,0.12);
  G.burst(G.x,G.y+1.4,G.z,res==="wood"?0xa1887f:res==="stone"?0xb0bec5:0xe5396b,10,5);
  G.toast(icon+" +"+amount+" "+res+"  (total "+G.state.inv[res]+")",2);
  G.save();}
function eat(G){var s=G.state,r=L.eatFood(
  {health:s.health,hunger:s.hunger,energy:s.energy,food:s.inv.food});
  if(!r){G.toast("🍒 No food! Pick berry bushes with E.");G.beep(240,0.15);return;}
  s.health=r.health;s.hunger=r.hunger;s.energy=r.energy;s.inv.food=r.food;
  G.beep(760,0.15);G.toast("🍒 Yummy! Hunger restored.",2);G.save();}
function craft(G,what){
  var s=G.state;
  if(what==="axe"&&s.axe){G.toast("🪓 You already have an axe.");return;}
  var after=L.applyCraft(s.inv,what);
  if(!after){G.toast("Need "+L.recipeText(what)+" for "+what+".");
    G.beep(240,0.15);return;}
  s.inv=after;var H=G.H,W=G.world;
  var px=G.x+Math.sin(G.heading)*2.6,pz=G.z+Math.cos(G.heading)*2.6;
  var py=L.heightAt("wilderness",px,pz);
  if(what==="axe"){s.axe=true;G.toast("🪓 Axe crafted! Gathering gives +3 now.",3.5);
    G.beep(1046,0.25);}
  else if(what==="campfire"){
    var g=new G.THREE.Group();g.position.set(px,py,pz);W.add(g);
    for(var i=0;i<6;i++){var a=i/6*Math.PI*2;
      H.rock(g,Math.cos(a)*0.95,-0,0.34).position.set(
        Math.cos(a)*0.95,0.18,Math.sin(a)*0.95);
      var log=H.cyl(g,0x6d4c2f,Math.cos(a)*0.4,0.22,Math.sin(a)*0.4,0.13,1.1);
      log.rotation.z=Math.PI/2;log.rotation.y=-a;}
    var flame=H.cone(g,0xff9100,0,0.95,0,0.55,1.5,0.55);
    flame.material=H.mat(0xff9100,{e:1});
    H.cone(g,0xffd54f,0,0.8,0,0.3,1.0,0.3).material=H.mat(0xffd54f,{e:1});
    var light=new G.THREE.PointLight(0xffa040,1.4,17);light.position.y=1.6;
    g.add(light);
    s.campfires.push({x:px,z:pz,flame:flame,light:light});
    G.toast("🔥 Campfire lit! Heal nearby; wolves keep away.",3.5);
    G.beep(880,0.25);}
  else if(what==="shelter"){
    var g2=new G.THREE.Group();g2.position.set(px,py,pz);
    g2.rotation.y=G.heading;W.add(g2);
    var left=H.box(g2,0x8d6e63,-1.15,1.25,0,0.16,3.1,4.2);left.rotation.z=0.72;
    var right=H.box(g2,0xa1887f,1.15,1.25,0,0.16,3.1,4.2);right.rotation.z=-0.72;
    H.box(g2,0x6d4c2f,0,0.25,0.6,1.7,0.35,2.6); /* bed */
    H.box(g2,0xef5350,0,0.5,-0.4,1.5,0.18,1.1); /* blanket */
    s.shelters.push({x:px,z:pz});
    G.toast("⛺ Shelter built! Rest here to recover energy.",3.5);
    G.beep(880,0.25);}
  G.save();}
function attack(G){
  var s=G.state,range=3.4,best=null,bd=range;
  G.entities.forEach(function(e){if(e.hp===undefined||e.hp<=0)return;
    var d=L.dist2d(G.x,G.z,e.x,e.z);if(d<bd){bd=d;best=e;}});
  G.hero.armR.rotation.x=-2.6;G.beep(440,0.08);
  if(!best)return;
  var dmg=L.combatDamage(s.axe?20:11,0);
  best.hp=L.applyDamage(best.hp,dmg);
  G.burst(best.x,L.heightAt("wilderness",best.x,best.z)+1.2,best.z,0xff7043,12,6);
  if(best.hp<=0){best.g.rotation.z=Math.PI/2;
    best.g.position.y=L.heightAt("wilderness",best.x,best.z)+0.4;
    if(best.kind==="wolf"){s.kills++;s.inv.food+=2;
      G.toast("🐺 Wolf defeated! +2 🍒 meat",3);G.beep(1046,0.3);}
    else{s.inv.food+=best.kind==="deer"?3:1;
      G.toast("🍒 +"+(best.kind==="deer"?3:1)+" food",2.5);}
    setTimeout(function(){G.world.remove(best.g);
      var i=G.entities.indexOf(best);if(i>=0)G.entities.splice(i,1);
      if(best.kind!=="wolf"&&s._spawnAnimal)s._spawnAnimal(G,best.kind);},1600);
    G.save();}
  else G.toast("⚔️ Hit! ("+best.hp+" HP left)",1.4);}

/* ================= 3. SUPERHERO CITY — action ================= */
register({
  id:"superhero-city",title:"Superhero City",emoji:"🦸",seed:4242,
  info:"🦸 Superhero City — fly, climb, blast robots and rescue citizens!",
  help:"🦸 WASD move · drag camera · Shift run · Space jump / hold to glide · F fly (Space up, C down) · climb walls by running into them (W) · R or click = energy blast · E rescue. Collect ⚡ orbs to level up!",
  colors:{shirt:0x1565c0,pants:0x0d47a1,hair:0x14100c,cape:0xd32f2f,
    belt:0xffd23f,emblem:0xffd23f,shoes:0xd32f2f},
  spawn:{x:0,z:10,heading:0},fog:[80,360],dayLength:270,
  weather:["clear","clear","clear","rain","fog"],climb:true,glide:true,
  mapBg:"rgba(55,65,85,.94)",mapScale:0.5,
  speed:function(G){return L.heroSpeed(L.heroLevel(G.state.orbs));},
  initState:function(){return{health:100,energy:100,orbs:0,rescues:0,
    robots:0,score:0};},
  save:function(G){var s=G.state;return{orbs:s.orbs,rescues:s.rescues,
    robots:s.robots,score:s.score};},
  load:function(G,s){if(s&&typeof s.orbs==="number"){var st=G.state;
    st.orbs=s.orbs;st.rescues=s.rescues||0;st.robots=s.robots||0;
    st.score=s.score||0;st.energy=L.heroMaxEnergy(L.heroLevel(st.orbs));}},
  score:function(G){return G.state.score;},
  hud:function(G){var s=G.state,lv=L.heroLevel(s.orbs);
    return{objective:G.flying?"🦸 Flying! Space up · C down · F land":
      "🦸 Rescue citizens 💛 and blast robots 🤖 (R / click)",
      info:"⭐ Lv "+lv+" · ⚡ Orbs "+s.orbs+" · 💛 Rescued "+s.rescues+
        " · 🤖 "+s.robots+" · 🏆 "+s.score,
      bars:[{label:"❤️ Health",val:s.health,max:100,color:"#ef5350"},
        {label:"⚡ Energy",val:s.energy,max:L.heroMaxEnergy(lv),color:"#29b6f6"}]};},
  markers:function(G){var out=[];
    G.entities.forEach(function(e){
      if(e.kind==="citizen")out.push({x:e.x,z:e.z,color:"#ffd23f",label:"💛",big:true});
      if(e.kind==="robot"&&e.hp>0)out.push({x:e.x,z:e.z,color:"#ff1744",label:"🤖"});});
    return out;},
  mapDraw:function(g,G,S,scale){ /* road grid */
    g.strokeStyle="rgba(230,230,220,.75)";g.lineWidth=4;
    var offX=((G.x%CITY_BLOCK)+CITY_BLOCK)%CITY_BLOCK;
    var offZ=((G.z%CITY_BLOCK)+CITY_BLOCK)%CITY_BLOCK;
    for(var i=-2;i<=2;i++){
      g.beginPath();g.moveTo(S/2+(i*CITY_BLOCK-offX)*scale,0);
      g.lineTo(S/2+(i*CITY_BLOCK-offX)*scale,S);g.stroke();
      g.beginPath();g.moveTo(0,S/2+(i*CITY_BLOCK-offZ)*scale);
      g.lineTo(S,S/2+(i*CITY_BLOCK-offZ)*scale);g.stroke();}},
  buttons:function(G){return[
    {label:function(){return G.flying?"🛬 Land (F)":"🦸 Fly (F)";},
     fn:function(){toggleFly(G);}},
    {label:"💥 Blast (R)",fn:function(){blast(G);}}];},
  key:function(code,G){
    if(code==="KeyF")toggleFly(G);
    else if(code==="KeyR")blast(G);},
  click:function(G){blast(G);},
  onProjectile:function(G,p){
    var hit=false;
    G.entities.forEach(function(e){
      if(hit||e.kind!=="robot"||e.hp<=0)return;
      if(L.dist2d(p.mesh.position.x,p.mesh.position.z,e.x,e.z)<2.1&&
         Math.abs(p.mesh.position.y-(e.y||1.5))<3){
        hit=true;e.hp=L.applyDamage(e.hp,p.dmg);
        G.burst(e.x,(e.y||1.5)+1,e.z,0xff9100,16,8);G.beep(300,0.18);
        if(e.hp<=0){G.state.robots++;G.state.score+=60;
          G.burst(e.x,(e.y||1.5)+1.2,e.z,0xff5722,34,11);
          G.world.remove(e.g);
          G.toast("🤖 Robot destroyed! +60 🏆",2.5);G.beep(1046,0.3);
          setTimeout(function(){spawnRobot(G);},2500);G.save();}
        else G.toast("💥 Robot hit! ("+e.hp+" HP)",1.2);}});
    return hit;},
  chunk:function(G,ctx){
    var H=G.H,rand=ctx.rand;
    /* road dashes along west + north edges */
    for(var d=6;d<60;d+=10){
      H.box(ctx.group,0xf5f0d8,ctx.ox,0.06,ctx.oz+d,0.4,0.05,3.2);
      H.box(ctx.group,0xf5f0d8,ctx.ox+d,0.06,ctx.oz,3.2,0.05,0.4);}
    var park=L.biomeAt("superhero-city",ctx.ox+30,ctx.oz+30)==="park";
    if(park){
      var n=Math.round(15*G.Q.objs);
      for(var i=0;i<n;i++){var x=ctx.ox+11+rand()*40,z=ctx.oz+11+rand()*40;
        if(rand()<0.7){H.tree(ctx.group,x,z,0.9+rand()*0.6);
          ctx.collider({x:x,z:z,r:0.7,h:3});}
        else H.box(ctx.group,0x8d6e63,x,0.45,z,2.4,0.5,0.8,rand()*3);}
      H.cyl(ctx.group,0x90caf9,ctx.ox+30,0.5,ctx.oz+30,3.4,0.7);
      H.glow(ctx.group,0x4fc3f7,ctx.ox+30,2.2,ctx.oz+30,0.5);
    }else{
      /* 2x2 towers per block, some lots empty (plaza + orbs) */
      [[19,19],[41,19],[19,41],[41,41]].forEach(function(p,idx){
        var x=ctx.ox+p[0],z=ctx.oz+p[1],r=rand();
        if(r<0.82){var w=12+rand()*5,hgt=16+rand()*36;
          H.building(ctx.group,x,z,w,hgt);
          ctx.collider({x:x,z:z,hw:w/2,hd:w/2,h:hgt,building:true});}
        else{H.box(ctx.group,0x9e9e9e,x,0.25,z,13,0.5,13);
          H.tree(ctx.group,x-4,z-4,0.9);H.tree(ctx.group,x+4,z+4,0.9);}});
    }
    /* street lamps + energy orbs */
    for(var li=0;li<4;li++){
      var lx=ctx.ox+8+li*15,lz=ctx.oz+8;
      H.cyl(ctx.group,0x444c55,lx,2.7,lz,0.09,5.4);
      H.glow(ctx.group,0xffe9a3,lx,5.6,lz,0.34);}
    var orbN=Math.round(3*G.Q.objs);
    for(var oi=0;oi<orbN;oi++){
      var ox2=ctx.ox+8+rand()*46,oz2=ctx.oz+8+rand()*46;
      if(L.cityRoadDist(ox2,oz2)>7&&!park)continue;
      var oy=1.6+rand()*7,id=ctx.cx+","+ctx.cz+":orb"+oi;
      if(G.collected[id])continue;
      var orb=H.glow(ctx.group,0x29e6ff,ox2,oy,oz2,0.5);
      (function(ox2,oy,oz2,id,orb){ctx.interact({x:ox2,z:oz2,auto:true,autoR:2.6,id:id,
        action:function(){G.collected[id]=true;orb.visible=false;
          var s=G.state,before=L.heroLevel(s.orbs);
          s.orbs++;s.score+=15;
          s.energy=Math.min(L.heroMaxEnergy(L.heroLevel(s.orbs)),s.energy+34);
          G.burst(ox2,oy,oz2,0x29e6ff,16,6);G.beep(1440,0.16);
          if(L.heroLevel(s.orbs)>before){
            s.energy=L.heroMaxEnergy(L.heroLevel(s.orbs));
            G.toast("⭐ LEVEL UP! Lv "+L.heroLevel(s.orbs)+
              " — more energy, speed & blast power!",4);G.beep(1760,0.4);}
          else G.toast("⚡ Energy orb! ("+s.orbs+")",1.8);
          G.save();}});})(ox2,oy,oz2,id,orb);}
  },
  setup:function(G){
    for(var i=0;i<4;i++)spawnRobot(G);
    spawnCitizen(G);spawnCitizen(G);
    G.toast("🦸 Rescue the 💛 citizens — blast robots with R!",4.5);
  },
  update:function(dt,G){
    var s=G.state,lv=L.heroLevel(s.orbs),maxE=L.heroMaxEnergy(lv);
    if(G.flying){s.energy-=dt*7;
      if(s.energy<=0){s.energy=0;G.flying=false;
        G.toast("⚡ Out of energy — hold Space to glide down!");}}
    else s.energy=Math.min(maxE,s.energy+dt*(G.grounded?9:4));
    s.health=Math.min(100,s.health+dt*1.1);
    G.entities.forEach(function(e){
      var d=L.dist2d(G.x,G.z,e.x,e.z);
      if(e.kind==="robot"&&e.hp>0){
        e.y=1.5;
        if(d<34&&Math.abs(G.y-1.5)<14){
          if(d>3.2)G.moveEntity(e,G.x,G.z,dt,4.6);
          else{e.moving=0;e.heading=Math.atan2(G.x-e.x,G.z-e.z);
            e.zapT=(e.zapT||0)-dt;
            if(e.zapT<=0){e.zapT=1.2;
              s.health=L.applyDamage(s.health,L.combatDamage(8,1));
              G.beep(200,0.2);G.burst(G.x,G.y+1.5,G.z,0xff1744,10,5);
              G.toast("🤖 Robot zap! ❤️ "+Math.ceil(s.health),1.5);
              if(s.health<=0){s.health=100;s.score=Math.max(0,s.score-50);
                G.x=0;G.z=10;G.y=0;G.flying=false;
                G.toast("💫 Knocked out! You wake up downtown (-50 🏆)",4);}}}}
        else G.wander(e,dt,2.4,e.home,26);
        e.g.position.set(e.x,0,e.z);e.g.rotation.y=e.heading||0;
        var sw=e.moving?Math.sin(e.phase||0)*0.6:0;
        e.armL.rotation.x=-sw;e.armR.rotation.x=sw;
        e.legL.rotation.x=sw;e.legR.rotation.x=-sw;
      }else if(e.kind==="citizen"){
        e.armR.rotation.x=-2.9+Math.sin(G.time*7+e.x)*0.55; /* waving */
        e.g.position.y=Math.abs(Math.sin(G.time*3.4+e.z))*0.16;
        if(e.mark)e.mark.gem.rotation.y+=dt*2.6;
      }});
  }
});
function toggleFly(G){
  if(!G.flying&&G.state.energy<12){G.toast("⚡ Need more energy to fly — grab orbs!");return;}
  G.flying=!G.flying;G.vy=0;G.beep(G.flying?980:620,0.2);
  G.toast(G.flying?"🦸 Flying! Space up · C down":"🛬 Landing…",2);}
function blast(G){
  var s=G.state;
  if(s.energy<10){G.toast("⚡ Not enough energy for a blast!");G.beep(240,0.12);return;}
  s.energy-=10;
  G.hero.armR.rotation.x=-1.55;
  G.shoot(0x29e6ff,34,L.blastDamage(L.heroLevel(s.orbs))); }
function spawnRobot(G){
  var H=G.H,r=H.robot();G.world.add(r.g);
  var ang=Math.random()*Math.PI*2,d=34+Math.random()*36;
  var x=Math.round((G.x+Math.cos(ang)*d)/CITY_BLOCK)*CITY_BLOCK;
  var z=Math.round((G.z+Math.sin(ang)*d)/CITY_BLOCK)*CITY_BLOCK;
  var e={g:r.g,armL:r.armL,armR:r.armR,legL:r.legL,legR:r.legR,
    kind:"robot",x:x,z:z,y:1.5,heading:Math.random()*6.28,phase:0,
    hp:40,zapT:0,home:{x:x,z:z}};
  G.entities.push(e);return e;}
function spawnCitizen(G){
  var H=G.H;
  var shirts=[0xef5350,0xffca28,0x66bb6a,0xab47bc,0xff7043];
  var p=H.person({shirt:shirts[Math.floor(Math.random()*shirts.length)],
    pants:0x37474f,hair:0x2b2118});
  G.world.add(p.g);
  var ang=Math.random()*Math.PI*2,d=30+Math.random()*45;
  var x=G.x+Math.cos(ang)*d,z=G.z+Math.sin(ang)*d;
  /* keep citizens on streets/plazas, not inside towers */
  if(L.cityRoadDist(x,z)>7){x=Math.round(x/CITY_BLOCK)*CITY_BLOCK;}
  p.g.position.set(x,0,z);
  var mark=H.marker(G.world,x,0,z,0xffd23f);
  var e={g:p.g,armL:p.armL,armR:p.armR,legL:p.legL,legR:p.legR,
    kind:"citizen",x:x,z:z,mark:mark};
  G.entities.push(e);
  G.addInteract({x:x,z:z,r:3.6,label:"Rescue citizen 💛",
    enabled:function(){return G.entities.indexOf(e)>=0;},
    action:function(){
      var i=G.entities.indexOf(e);if(i>=0)G.entities.splice(i,1);
      G.world.remove(p.g);G.world.remove(mark.g);
      G.state.rescues++;G.state.score+=100;
      G.burst(x,2,z,0xffd23f,28,8);G.beep(1318,0.3);
      G.toast("💛 Citizen rescued! +100 🏆 ("+G.state.rescues+" total)",3.5);
      spawnCitizen(G);G.save();}});
  return e;}

/* ================= 4. FARM LIFE — simulation ================= */
var SHOP={x:13,z:-13};
register({
  id:"farm-life",title:"Farm Life",emoji:"🚜",seed:2024,
  info:"🚜 Farm Life — plant, water, harvest, care for animals, deliver to the shop!",
  help:"🚜 WASD move · drag camera · Shift run · Space jump · E plant/water/harvest/feed/collect · T ride the tractor · rain waters your crops! Harvest 5 🌽 then deliver to the village shop.",
  colors:{shirt:0x43a047,pants:0x1565c0,hair:0x3e2723,hat:0xf9d976,shoes:0x5d4037},
  spawn:{x:0,z:8,heading:Math.PI},fog:[75,330],dayLength:360,
  weather:["clear","clear","rain","clear","fog"],
  mapBg:"rgba(72,120,52,.92)",mapScale:0.55,
  initState:function(){return{coins:50,crops:0,deliveries:0,rows:1,
    plots:[],milk:0,eggs:0,driving:false};},
  save:function(G){var s=G.state;return{coins:s.coins,crops:s.crops,
    deliveries:s.deliveries,rows:s.rows,milk:s.milk,eggs:s.eggs,
    plots:s.plots.map(function(p){return{state:p.data.state,
      growth:p.data.growth};})};},
  load:function(G,s){if(s&&typeof s.coins==="number"){var st=G.state;
    st.coins=s.coins;st.crops=s.crops||0;st.deliveries=s.deliveries||0;
    st.rows=s.rows||1;st.milk=s.milk||0;st.eggs=s.eggs||0;
    st._savedPlots=s.plots||[];}},
  score:function(G){return G.state.coins+G.state.deliveries*50;},
  hud:function(G){var s=G.state;
    var ready=s.plots.filter(function(p){return p.data.state==="ready";}).length;
    var obj=s.driving?"🚜 Driving! T to hop off":
      s.crops>=5?"🧺 Deliver "+s.crops+" 🌽 to the village shop (gold marker)":
      ready>0?"🌽 "+ready+" crop(s) ready — harvest with E!":
      "🌱 Plant → water → grow → harvest. Deliver 5 🌽 to the shop";
    return{objective:obj,
      info:"🪙 "+s.coins+" · 🌽 "+s.crops+"/5 · 🥛 "+s.milk+" · 🥚 "+s.eggs+
        " · 🧺 Deliveries "+s.deliveries,
      bars:[{label:"🌽 Delivery progress",val:Math.min(5,s.crops),max:5,
        color:"#ffb300"}]};},
  markers:function(G){return[{x:SHOP.x,z:SHOP.z,color:"#ffd23f",label:"🏪",big:true},
    {x:-16,z:26,color:"#8bc34a",label:"🌱"}];},
  buttons:function(G){return[
    {label:function(){return "🌱 Buy plot row ("+L.PLOT_ROW_COST+" 🪙)";},
     fn:function(){buyRow(G);}},
    {label:function(){return G.state.driving?"🚜 Hop off (T)":"🚜 Tractor (T)";},
     fn:function(){toggleTractor(G);}}];},
  key:function(code,G){if(code==="KeyT")toggleTractor(G);},
  onWeather:function(G,w){
    if(w==="rain"){var n=0;
      G.state.plots.forEach(function(p){
        var np=L.rainWater(p.data);
        if(np!==p.data){p.data=np;n++;}});
      if(n)G.toast("🌧 Rain watered "+n+" plot(s) for you!",3.5);}},
  chunk:function(G,ctx){
    var H=G.H,rand=ctx.rand,n=Math.round(20*G.Q.objs);
    var cxw=ctx.ox+30,czw=ctx.oz+30;
    var nearVillage=L.dist2d(cxw,czw,0,0)<95;
    for(var i=0;i<n;i++){
      var x=ctx.ox+5+rand()*50,z=ctx.oz+5+rand()*50;
      if(Math.abs(x)<7||Math.abs(z)<7)continue;          /* keep paths clear */
      if(L.dist2d(x,z,-16,26)<24)continue;               /* keep farm clear */
      var h=L.farmHeight(x,z),r=rand();
      if(nearVillage&&r<0.30){
        var house=H.house(ctx.group,x,z,rand()*0.8-0.4,
          [0xf3e5cf,0xffe0b2,0xdcedc8,0xf8bbd0][i%4],
          [0xb5523c,0x8d6e63,0x6a8caf][i%3],rand()<0.3);
        ctx.collider({x:x,z:z,hw:house.w/2,hd:house.d/2,h:h+house.h});}
      else if(r<0.58){H.tree(ctx.group,x,z,0.9+rand()*0.7,rand()<0.25);
        ctx.collider({x:x,z:z,r:0.7,h:h+3});}
      else if(r<0.72){ /* hay bale */
        var bale=H.cyl(ctx.group,0xe3c565,x,h+0.8,z,0.85,1.3);
        bale.rotation.z=Math.PI/2;
        ctx.collider({x:x,z:z,r:1,h:h+1.6});}
      else if(r<0.86)H.bush(ctx.group,x,z,rand()<0.4);
      else H.glow(ctx.group,[0xff8a80,0xfff59d,0xf48fb1][i%3],x,h+0.5,z,0.17);
    }
    /* fences along the path */
    for(var f=6;f<60;f+=6){
      if(Math.abs(ctx.oz+f)>8)H.box(ctx.group,0xa1887f,ctx.ox+5.6,
        L.farmHeight(ctx.ox+5.6,ctx.oz+f)+0.55,ctx.oz+f,0.18,1.1,0.18);}},
  setup:function(G){
    var H=G.H,W=G.world,s=G.state;
    /* village shop */
    var shop=H.house(W,SHOP.x,SHOP.z,-0.5,0xfff3e0,0x2e7d32,true);
    H.box(W,0x2e7d32,SHOP.x-2.2,L.farmHeight(SHOP.x,SHOP.z)+3.4,SHOP.z+4.6,
      5.5,0.18,2.2); /* awning */
    var shopMark=H.marker(W,SHOP.x,L.farmHeight(SHOP.x,SHOP.z),SHOP.z+6,0xffd23f);
    s._shopMark=shopMark;
    G.addCollider({x:SHOP.x,z:SHOP.z,hw:shop.w/2,hd:shop.d/2,h:6});
    G.addInteract({x:SHOP.x,z:SHOP.z+6,r:4.6,
      label:function(){return s.crops>=5?
        "Deliver "+s.crops+" 🌽 to the shop 🧺":"Shop: bring 5 🌽 ("+s.crops+"/5)";},
      action:function(){
        if(s.crops<5){G.toast("🏪 \"Bring me 5 🌽, friend! You have "+s.crops+".\"");
          G.beep(520,0.15);return;}
        var reward=L.deliveryReward(s.crops);
        s.coins+=reward;s.deliveries++;s.crops=0;
        G.burst(SHOP.x,3,SHOP.z+6,0xffd23f,30,8);G.beep(1318,0.3);
        G.toast("🧺 Delivery done! +"+reward+" 🪙 (total "+s.coins+")",4);
        G.save();}});
    /* crop plots: rows of 4 west of the village */
    s.plots=[];
    buildPlots(G);
    /* animals */
    for(var i=0;i<3;i++)spawnFarmAnimal(G,"cow");
    for(var j=0;j<5;j++)spawnFarmAnimal(G,"chicken");
    /* tractor */
    var tr=new G.THREE.Group();W.add(tr);
    H.box(tr,0x2e7d32,0,0.95,0.2,1.5,0.8,2.9);
    H.box(tr,0x1b5e20,0,1.85,-0.55,1.35,1.15,1.3);
    H.box(tr,0xb3e5fc,0,1.95,-0.55,1.2,0.85,1.15);
    H.cyl(tr,0x37474f,0.55,1.9,0.95,0.09,1.15);
    var wheels=[];
    [[-0.85,1.05,0.5],[0.85,1.05,0.5],[-0.9,-0.95,0.78],[0.9,-0.95,0.78]]
      .forEach(function(p){
        var w=H.cyl(tr,0x212121,p[0],p[2],p[1],p[2],0.4);
        w.rotation.z=Math.PI/2;wheels.push(w);
        var hub=H.cyl(tr,0xffd23f,p[0]*1.02,p[2],p[1],p[2]*0.45,0.44);
        hub.rotation.z=Math.PI/2;});
    var tx=-7,tz=14;
    tr.position.set(tx,L.farmHeight(tx,tz),tz);
    s._tractor={g:tr,x:tx,z:tz,wheels:wheels};
    G.addInteract({x:tx,z:tz,r:4,
      getX:function(){return s._tractor.x;},getZ:function(){return s._tractor.z;},
      label:function(){return s.driving?"Hop off the tractor 🚜":"Ride the tractor 🚜";},
      action:function(){toggleTractor(G);}});
    G.toast("🚜 Plant your first crop on the brown plots!",4.5);
  },
  update:function(dt,G){
    var s=G.state;
    /* crops grow */
    s.plots.forEach(function(p){
      var before=p.data.state;
      p.data=L.farmTick(p.data,dt);
      if(before!=="ready"&&p.data.state==="ready")
        G.toast("🌽 A crop is ready to harvest!",2.5);
      updatePlotVisual(G,p);});
    if(s._shopMark)s._shopMark.gem.rotation.y+=dt*2.4;
    /* tractor follows player while driving */
    if(s.driving&&s._tractor){
      var t=s._tractor;t.x=G.x;t.z=G.z;
      t.g.position.set(G.x,L.farmHeight(G.x,G.z),G.z);
      t.g.rotation.y=G.heading;
      t.wheels.forEach(function(w){w.rotation.x+=G.moving*dt*1.4;});
      G.hideHero=true;G.speedMul=1.9;
    }else{G.hideHero=false;G.speedMul=1;}
    /* animals wander + produce */
    G.entities.forEach(function(e){
      G.wander(e,dt,e.kind==="cow"?1.5:2.3,e.home,15);
      G.placeEntity(e,e.kind==="chicken"&&e.moving?0.12:0);
      if(e.kind==="chicken"){
        e.eggT=(e.eggT||14)-dt;
        if(e.eggT<=0&&!e.egg){e.eggT=22+Math.random()*18;
          e.egg=G.H.ball(G.world,0xfff8e1,e.x,
            L.farmHeight(e.x,e.z)+0.22,e.z,0.22,0.28,0.22);
          e.eggX=e.x;e.eggZ=e.z;}}
      if(e.kind==="cow")e.milkT=Math.max(0,(e.milkT||0)-dt);});
  }
});
function buildPlots(G){
  var H=G.H,W=G.world,s=G.state;
  var saved=s._savedPlots||[];
  var idx=0;
  for(var row=0;row<s.rows;row++)for(var col=0;col<4;col++){
    var x=-24+col*5.2,z=20+row*5.2;
    var y=L.farmHeight(x,z);
    var soil=H.box(W,0x5d4037,x,y+0.22,z,4.2,0.45,4.2);
    var soil2=H.box(W,0x795548,x,y+0.48,z,3.7,0.14,3.7);
    var crop=new G.THREE.Group();crop.position.set(x,y+0.5,z);W.add(crop);
    for(var ci=0;ci<5;ci++){
      var cx2=(ci%3-1)*1.2,cz2=(Math.floor(ci/3)-0.5)*1.8;
      H.cone(crop,0x66bb6a,cx2,0.7,cz2,0.42,1.5,0.42);
      H.glow(crop,0xffd54f,cx2,1.55,cz2,0.2);}
    crop.visible=false;
    var data=saved[idx]?{state:saved[idx].state,growth:saved[idx].growth||0}
      :L.createPlot();
    var plot={x:x,z:z,y:y,soil:soil,soil2:soil2,crop:crop,data:data};
    s.plots.push(plot);idx++;
    (function(plot){
      G.addInteract({x:plot.x,z:plot.z,r:3.6,
        label:function(){return{empty:"Plant seeds 🌱",
          planted:"Water the seeds 💧",
          growing:"Growing… "+Math.round(plot.data.growth*100)+"% 🌿",
          ready:"Harvest 🌽"}[plot.data.state];},
        action:function(){
          var r=L.plotAction(plot.data);
          if(!r){G.toast("🌿 Still growing… "+Math.round(plot.data.growth*100)+"%");
            return;}
          plot.data=r.plot;
          if(r.event==="planted"){G.toast("🌱 Planted! Now water it 💧");G.beep(700,0.12);}
          else if(r.event==="watered"){G.toast("💧 Watered! It will grow soon 🌿");
            G.burst(plot.x,plot.y+1.2,plot.z,0x4fc3f7,14,5);G.beep(880,0.15);}
          else if(r.event==="harvested"){G.state.crops+=r.yield;
            G.burst(plot.x,plot.y+1.4,plot.z,0xffd54f,18,6);G.beep(1174,0.2);
            G.toast("🌽 Harvested! ("+G.state.crops+"/5 for delivery)",2.5);}
          updatePlotVisual(G,plot);G.save();}});})(plot);
    updatePlotVisual(G,plot);}
  s._savedPlots=null;}
function updatePlotVisual(G,p){
  var st=p.data.state;
  p.crop.visible=st==="growing"||st==="ready"||st==="planted";
  var sc=st==="planted"?0.25:st==="ready"?1.15:0.3+p.data.growth*0.8;
  p.crop.scale.set(sc,sc,sc);
  p.soil.material=G.H.mat(st==="planted"||st==="growing"?0x4e342e:0x5d4037);}
function buyRow(G){
  var s=G.state;
  if(s.rows>=3){G.toast("🌱 Your farm is already fully expanded!");return;}
  if(s.coins<L.PLOT_ROW_COST){
    G.toast("🪙 Need "+L.PLOT_ROW_COST+" coins (you have "+s.coins+"). Deliver crops!");
    G.beep(240,0.15);return;}
  s.coins-=L.PLOT_ROW_COST;
  var keep=s.plots.map(function(p){return{state:p.data.state,growth:p.data.growth};});
  s.rows++;s._savedPlots=keep;
  /* rebuild plot visuals/interactables for the new row count */
  s.plots.forEach(function(p){G.world.remove(p.soil);G.world.remove(p.soil2);G.world.remove(p.crop);});
  G.interactables=G.interactables.filter(function(it){
    return !s.plots.some(function(p){return it.x===p.x&&it.z===p.z;});});
  s.plots=[];buildPlots(G);
  G.toast("🌱 New plot row bought! "+(s.rows*4)+" plots total.",3.5);
  G.beep(1046,0.3);G.save();}
function toggleTractor(G){
  var s=G.state;
  if(!s.driving&&L.dist2d(G.x,G.z,s._tractor.x,s._tractor.z)>5){
    G.toast("🚜 Walk to the tractor first (near the farm).");return;}
  s.driving=!s.driving;
  if(s.driving){G.x=s._tractor.x;G.z=s._tractor.z;}
  else{G.x=s._tractor.x+2.2;G.z=s._tractor.z;}
  G.beep(s.driving?520:700,0.2);
  G.toast(s.driving?"🚜 Vroom! WASD to drive, T to hop off.":"👋 Hopped off.",2.5);}
function spawnFarmAnimal(G,kind){
  var H=G.H,a=H.animal(kind);G.world.add(a.g);
  var home=kind==="cow"?{x:14,z:26}:{x:-4,z:30};
  var e={g:a.g,legs:a.legs,kind:kind,
    x:home.x+(Math.random()-0.5)*10,z:home.z+(Math.random()-0.5)*10,
    heading:Math.random()*6.28,phase:Math.random()*6,home:home,
    eggT:8+Math.random()*14,milkT:0};
  G.entities.push(e);
  G.addInteract({x:e.x,z:e.z,r:3.6,
    getX:function(){return e.x;},getZ:function(){return e.z;},
    label:function(){return kind==="cow"?
      (e.milkT>0?"Cow is resting 🐄":"Feed & milk the cow 🥛"):
      (e.egg?"Collect egg 🥚":"Feed the chicken 🐔");},
    action:function(){
      if(kind==="cow"){
        if(e.milkT>0){G.toast("🐄 The cow needs a little rest.");return;}
        e.milkT=40;G.state.milk++;G.state.coins+=6;
        G.burst(e.x,L.farmHeight(e.x,e.z)+1.6,e.z,0xffffff,14,5);
        G.beep(990,0.2);G.toast("🥛 Fresh milk! +6 🪙",2.5);}
      else if(e.egg){G.world.remove(e.egg);e.egg=null;
        G.state.eggs++;G.state.coins+=4;
        G.beep(1174,0.18);G.toast("🥚 Egg collected! +4 🪙",2.5);}
      else{G.burst(e.x,L.farmHeight(e.x,e.z)+0.8,e.z,0xffd54f,10,4);
        G.beep(880,0.12);G.toast("🐔 Happy chicken! Eggs come soon.",2.5);
        e.eggT=Math.min(e.eggT,6);}
      G.save();}});
  return e;}
})();
