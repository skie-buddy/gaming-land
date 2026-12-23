/* Endless World Drive — procedural infinite 3D open-world driving (Three.js, lazy CDN).
   Original low-poly world: city / village / mountain / countryside, day-night, seasons.
   Pure world logic is exposed as window.GL_WORLD_LOGIC for tests. */
(function(){
"use strict";
/* ---------- pure deterministic world logic (testable) ---------- */
function hash2(x,z){var h=Math.sin(x*127.1+z*311.7)*43758.5453;return h-Math.floor(h);}
function smooth(t){return t*t*(3-2*t);}
function vnoise(x,z){var xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi;
  var a=hash2(xi,zi),b=hash2(xi+1,zi),c=hash2(xi,zi+1),d=hash2(xi+1,zi+1);
  var u=smooth(xf),v=smooth(zf);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,z){return vnoise(x,z)*0.55+vnoise(x*2.1,z*2.1)*0.3+vnoise(x*4.3,z*4.3)*0.15;}
var ROAD=120; /* road grid spacing, also chunk size */
function roadDist(x,z){var dx=Math.abs(((x%ROAD)+ROAD)%ROAD);dx=Math.min(dx,ROAD-dx);
  var dz=Math.abs(((z%ROAD)+ROAD)%ROAD);dz=Math.min(dz,ROAD-dz);return Math.min(dx,dz);}
function biomeAt(x,z){
  var n=fbm(x*0.0016+40,z*0.0016-17);           /* large regions */
  var m=fbm(x*0.0009-63,z*0.0009+29);           /* mountain mask */
  if(m>0.66)return"mountain";
  if(n>0.64)return"city";
  if(n>0.52)return"village";
  return"countryside";}
function heightAt(x,z){
  var b=biomeAt(x,z);
  var base=(fbm(x*0.012,z*0.012)-0.5)*10;                       /* rolling land */
  var mount=Math.max(0,fbm(x*0.0009-63,z*0.0009+29)-0.60)*260;  /* peaks */
  mount+=Math.max(0,fbm(x*0.02+9,z*0.02)-0.62)*26;
  var h=base+mount;
  if(b==="city")h*=0.25; if(b==="village")h*=0.45;
  var d=roadDist(x,z),k=smooth(Math.min(1,Math.max(0,(d-7)/34))); /* flatten near roads */
  var roadH=(fbm(Math.round(x/ROAD)*3.1,Math.round(z/ROAD)*3.1)-0.5)*4;
  return roadH+(h-roadH)*(0.15+0.85*k);}
var SEASONS=["spring","summer","autumn","winter"];
var PALETTES={
  spring:{grass:[0.36,0.72,0.34],field:[0.55,0.78,0.35],tree:0x4caf50,blossom:0xffb7d5,roof:0xb5523c},
  summer:{grass:[0.25,0.62,0.28],field:[0.85,0.72,0.30],tree:0x2e7d32,blossom:0x43a047,roof:0xa34a32},
  autumn:{grass:[0.62,0.55,0.25],field:[0.80,0.55,0.22],tree:0xe07b2a,blossom:0xc94f2e,roof:0x8a4030},
  winter:{grass:[0.92,0.94,0.97],field:[0.88,0.90,0.94],tree:0x3d6b5a,blossom:0xdfe8ee,roof:0x7a4a3a}};
function seasonAt(dayFloat){return SEASONS[Math.floor(((dayFloat%4)+4)%4)];}
function sunElevation(t){return Math.sin((t-0.25)*Math.PI*2);} /* t:0=midnight,.5=noon */
window.GL_WORLD_LOGIC={hash2:hash2,vnoise:vnoise,fbm:fbm,roadDist:roadDist,biomeAt:biomeAt,
  heightAt:heightAt,seasonAt:seasonAt,sunElevation:sunElevation,PALETTES:PALETTES,SEASONS:SEASONS,ROAD:ROAD};

/* ---------- game ---------- */
window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES["worlddrive"]=function(el,api){
  el.innerHTML="";
  var wrap=document.createElement("div");
  wrap.style.cssText="position:relative;width:100%;max-width:960px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none;background:#0b1020;border-radius:14px;overflow:hidden";
  el.appendChild(wrap);
  var msg=document.createElement("div");
  msg.style.cssText="color:#dbe7ff;text-align:center;padding:48px 18px;font-size:17px;line-height:1.6";
  msg.innerHTML="🌍 Loading the 3D world…<br><span style='font-size:13px;color:#93a7cc'>First load downloads the Three.js engine (needs internet once).</span>";
  wrap.appendChild(msg);

  var destroyed=false, cleanupFns=[];
  function loadThree(cb){
    if(window.THREE)return cb(true);
    var urls=["https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js",
              "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.149.0/three.min.js"];
    var i=0;
    (function next(){
      if(i>=urls.length)return cb(false);
      var s=document.createElement("script");s.src=urls[i++];
      s.onload=function(){cb(!!window.THREE);};
      s.onerror=next;document.head.appendChild(s);
    })();
  }
  loadThree(function(ok){
    if(destroyed)return;
    if(!ok){msg.innerHTML="😢 Could not load the 3D engine (Three.js CDN).<br>Please check your internet connection and press ↻ Restart.<br><span style='font-size:13px;color:#93a7cc'>All other Gaming Land games work offline; this 3D world needs the engine download once.</span>";return;}
    try{start();}catch(e){console.error(e);msg.textContent="Sorry, the 3D world failed to start on this device.";}
  });

  function start(){
    var THREE=window.THREE;
    msg.remove();
    /* quality from difficulty: easy=low, normal=medium, hard=high */
    var quality=api.difficulty==="easy"?"low":api.difficulty==="hard"?"high":"medium";
    var Q={low:{rad:2,seg:14,objs:0.55,pixel:1},medium:{rad:2,seg:20,objs:1,pixel:1.5},high:{rad:3,seg:24,objs:1.35,pixel:2}}[quality];

    var view=document.createElement("div");
    view.style.cssText="position:relative;width:100%;height:min(68vh,560px);min-height:340px";
    wrap.appendChild(view);
    var renderer=new THREE.WebGLRenderer({antialias:quality!=="low"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,Q.pixel));
    renderer.shadowMap.enabled=quality==="high";
    view.appendChild(renderer.domElement);
    renderer.domElement.style.cssText="width:100%;height:100%;display:block;touch-action:none";
    var scene=new THREE.Scene();
    scene.background=new THREE.Color(0x87ceeb);
    scene.fog=new THREE.Fog(0x87ceeb,90,quality==="high"?520:380);
    var camera=new THREE.PerspectiveCamera(62,16/9,0.1,900);

    var hemi=new THREE.HemisphereLight(0xcfe8ff,0x5a7a4a,0.85);scene.add(hemi);
    var sun=new THREE.DirectionalLight(0xfff2d8,1.15);scene.add(sun);scene.add(sun.target);
    if(quality==="high"){sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
      sun.shadow.camera.left=-70;sun.shadow.camera.right=70;sun.shadow.camera.top=70;sun.shadow.camera.bottom=-70;}

    /* sky extras: sun/moon discs + stars */
    var sunBall=new THREE.Mesh(new THREE.SphereGeometry(14,16,12),new THREE.MeshBasicMaterial({color:0xffdf6b,fog:false}));
    var moonBall=new THREE.Mesh(new THREE.SphereGeometry(9,16,12),new THREE.MeshBasicMaterial({color:0xe8ecf5,fog:false}));
    scene.add(sunBall);scene.add(moonBall);
    var starGeo=new THREE.BufferGeometry(),sp=[];
    for(var i=0;i<700;i++){var th=Math.random()*Math.PI*2,ph=Math.random()*Math.PI*0.48;
      sp.push(Math.cos(th)*Math.cos(ph)*760,Math.sin(ph)*760+20,Math.sin(th)*Math.cos(ph)*760);}
    starGeo.setAttribute("position",new THREE.Float32BufferAttribute(sp,3));
    var starMat=new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0,fog:false});
    var stars=new THREE.Points(starGeo,starMat);scene.add(stars);

    /* shared materials / geometries */
    function buildingTexture(){
      var c=document.createElement("canvas");c.width=64;c.height=128;var g=c.getContext("2d");
      g.fillStyle="#8d99ae";g.fillRect(0,0,64,128);
      for(var y=8;y<120;y+=14)for(var x=7;x<56;x+=13){
        g.fillStyle=Math.random()<0.55?"#ffe9a3":"#33415c";g.fillRect(x,y,8,9);}
      var t=new THREE.CanvasTexture(c);return t;}
    var winTex=buildingTexture();
    var MAT={
      building:new THREE.MeshLambertMaterial({map:winTex,emissive:0xffca66,emissiveMap:winTex,emissiveIntensity:0}),
      house:new THREE.MeshLambertMaterial({color:0xf3e5cf}),
      roof:new THREE.MeshLambertMaterial({color:0xb5523c}),
      trunk:new THREE.MeshLambertMaterial({color:0x6d4c2f}),
      leaf:new THREE.MeshLambertMaterial({color:0x2e7d32}),
      blossom:new THREE.MeshLambertMaterial({color:0xffb7d5}),
      pine:new THREE.MeshLambertMaterial({color:0x2f6b4f}),
      road:new THREE.MeshLambertMaterial({color:0x33383f}),
      line:new THREE.MeshBasicMaterial({color:0xf5f0d8}),
      lamp:new THREE.MeshBasicMaterial({color:0xffe9a3}),
      pole:new THREE.MeshLambertMaterial({color:0x444c55}),
      coin:new THREE.MeshBasicMaterial({color:0xffd23f}),
      field:new THREE.MeshLambertMaterial({color:0xd9b84a}),
      rock:new THREE.MeshLambertMaterial({color:0x8a8f96})
    };
    var GEO={
      box:new THREE.BoxGeometry(1,1,1),
      cone:new THREE.ConeGeometry(1,1,7),
      sphere:new THREE.SphereGeometry(1,8,6),
      cyl:new THREE.CylinderGeometry(0.09,0.09,1,5),
      coin:new THREE.CylinderGeometry(0.9,0.9,0.18,14)
    };

    /* ---------- car ---------- */
    var car=new THREE.Group();
    (function buildCar(){
      var body=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.55,4.2),
        new THREE.MeshLambertMaterial({color:0xe63946}));
      body.position.y=0.55;body.castShadow=true;car.add(body);
      var nose=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.38,0.9),body.material);
      nose.position.set(0,0.45,2.35);car.add(nose);
      var cabin=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.55,2.0),
        new THREE.MeshLambertMaterial({color:0x1d3557}));
      cabin.position.set(0,1.08,-0.25);cabin.castShadow=true;car.add(cabin);
      var spoiler=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.09,0.5),body.material);
      spoiler.position.set(0,1.0,-2.15);car.add(spoiler);
      var stripe=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.06,4.25),
        new THREE.MeshBasicMaterial({color:0xffffff}));
      stripe.position.y=0.85;car.add(stripe);
      var wheelG=new THREE.CylinderGeometry(0.42,0.42,0.32,12);
      var wheelM=new THREE.MeshLambertMaterial({color:0x16181d});
      car.userData.wheels=[];
      [[-0.95,1.45],[0.95,1.45],[-0.95,-1.45],[0.95,-1.45]].forEach(function(p,idx){
        var pivot=new THREE.Group();pivot.position.set(p[0],0.42,p[1]);
        var w=new THREE.Mesh(wheelG,wheelM);w.rotation.z=Math.PI/2;pivot.add(w);
        car.add(pivot);car.userData.wheels.push({pivot:pivot,mesh:w,front:idx<2});});
      [-0.62,0.62].forEach(function(x){
        var hl=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),
          new THREE.MeshBasicMaterial({color:0xfff6c9}));
        hl.position.set(x,0.58,2.82);car.add(hl);
        var tl=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.14,0.06),
          new THREE.MeshBasicMaterial({color:0xff2a2a}));
        tl.position.set(x,0.62,-2.12);car.add(tl);});
      var beam=new THREE.SpotLight(0xffeec2,0,85,0.46,0.55,1.2);
      beam.position.set(0,1,2.4);car.add(beam);car.add(beam.target);
      beam.target.position.set(0,0,34);car.userData.beam=beam;
    })();
    scene.add(car);

    /* ---------- HUD ---------- */
    var hud=document.createElement("div");
    hud.style.cssText="position:absolute;inset:0;z-index:4;pointer-events:none;color:#fff;font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.6)";
    hud.innerHTML=
      "<div id='wdInfo' style='position:absolute;top:10px;left:12px;max-width:55%;font-size:clamp(12px,2.5vw,15px);line-height:1.5;pointer-events:none'></div>"+
      "<canvas id='wdMap' width='118' height='118' style='position:absolute;top:10px;right:10px;width:min(120px,30vw) !important;height:min(120px,30vw) !important;max-width:120px;max-height:120px;z-index:5;pointer-events:none;border-radius:50%;background:rgba(10,20,35,.55);border:2px solid rgba(255,255,255,.5)'></canvas>"+
      "<div id='wdSpeed' style='position:absolute;right:16px;bottom:12px;font-size:clamp(22px,5vw,34px);text-align:right;pointer-events:none'></div>"+
      "<div id='wdBar' style='position:absolute;left:10px;bottom:10px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:auto;max-width:70%'></div>";
    view.appendChild(hud);
    var infoEl=hud.querySelector("#wdInfo"),speedEl=hud.querySelector("#wdSpeed"),
        mapCtx=hud.querySelector("#wdMap").getContext("2d"),bar=hud.querySelector("#wdBar");
    function hudBtn(label,fn){var b=document.createElement("button");b.textContent=label;
      b.style.cssText="pointer-events:auto;border:0;border-radius:999px;padding:8px 12px;font-weight:800;font-size:13px;background:rgba(15,25,45,.78);color:#fff;cursor:pointer";
      b.onclick=fn;bar.appendChild(b);return b;}

    /* touch controls */
    var touch={left:0,right:0,up:0,down:0};
    var pad=document.createElement("div");
    pad.style.cssText="display:flex;justify-content:space-between;gap:10px;padding:10px;background:#10182e";
    function padBtn(label,key){var b=document.createElement("button");b.textContent=label;
      b.style.cssText="flex:1;padding:16px 0;font-size:20px;font-weight:800;border:0;border-radius:12px;background:#1e293b;color:#fff;touch-action:none";
      var on=function(e){e.preventDefault();touch[key]=1;},off=function(e){e.preventDefault();touch[key]=0;};
      b.addEventListener("pointerdown",on);b.addEventListener("pointerup",off);
      b.addEventListener("pointerleave",off);b.addEventListener("pointercancel",off);
      pad.appendChild(b);return b;}
    padBtn("◀","left");padBtn("▼ Brake","down");padBtn("▲ Drive","up");padBtn("▶","right");
    wrap.appendChild(pad);
    var help=document.createElement("div");
    help.style.cssText="color:#aebedd;font-size:13px;padding:8px 12px;background:#10182e;line-height:1.6";
    help.textContent="🚗 WASD / Arrows drive · Space handbrake · C camera · R back to road · H headlights · M sound. Just relax and explore — no timer, no losing. Collect ⭐ stars on the roads!";
    wrap.appendChild(help);

    /* ---------- state ---------- */
    var state={x:0,z:0,heading:0,speed:0,steer:0,dist:0,coins:0,camMode:0,
      timeMode:"auto",dayT:0.38,seasonMode:"auto",seasonFloat:0.2,season:"spring",
      weather:true,sound:false,paused:false,orbit:0};
    var keys={};
    function onKey(down){return function(e){
      if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].indexOf(e.code)>=0)e.preventDefault();
      keys[e.code]=down;
      if(down&&e.code==="KeyC")state.camMode=(state.camMode+1)%3;
      if(down&&e.code==="KeyR")resetToRoad();
      if(down&&e.code==="KeyH")state.lightsForce=!state.lightsForce;
      if(down&&e.code==="KeyM")toggleSound();
    };}
    var kd=onKey(true),ku=onKey(false);
    window.addEventListener("keydown",kd);window.addEventListener("keyup",ku);
    cleanupFns.push(function(){window.removeEventListener("keydown",kd);window.removeEventListener("keyup",ku);});
    function resetToRoad(){
      var rx=Math.round(state.x/ROAD)*ROAD,rz=Math.round(state.z/ROAD)*ROAD;
      if(Math.abs(state.x-rx)<Math.abs(state.z-rz)){state.x=rx;state.heading=state.speed<0?Math.PI:0;}
      else{state.z=rz;state.heading=Math.PI/2;}
      state.speed=Math.min(state.speed,6);
    }

    /* engine sound */
    var audio=null;
    function toggleSound(){
      state.sound=!state.sound;
      if(state.sound&&!audio){
        try{var AC=window.AudioContext||window.webkitAudioContext;audio=new AC();
          audio.osc=audio.createOscillator();audio.osc.type="sawtooth";
          audio.gain=audio.createGain();audio.gain.gain.value=0;
          var f=audio.createBiquadFilter();f.type="lowpass";f.frequency.value=420;
          audio.osc.connect(f);f.connect(audio.gain);audio.gain.connect(audio.destination);
          audio.osc.start();}catch(e){audio=null;state.sound=false;}
      }
      if(audio&&audio.resume)audio.resume();
      soundBtn.textContent=state.sound?"🔊 Engine":"🔇 Engine";
    }
    var soundBtn=hudBtn("🔇 Engine",toggleSound);

    /* season / time controls */
    var timeBtn=hudBtn("🕐 Time: Auto",function(){
      var modes=["auto","day","sunset","night"];
      state.timeMode=modes[(modes.indexOf(state.timeMode)+1)%modes.length];
      timeBtn.textContent="🕐 Time: "+state.timeMode[0].toUpperCase()+state.timeMode.slice(1);});
    var seasonBtn=hudBtn("🍃 Season: Auto",function(){
      var modes=["auto"].concat(SEASONS);
      state.seasonMode=modes[(modes.indexOf(state.seasonMode)+1)%modes.length];
      if(state.seasonMode!=="auto")setSeason(state.seasonMode);
      seasonBtn.textContent="🍃 Season: "+state.seasonMode[0].toUpperCase()+state.seasonMode.slice(1);});
    var weatherBtn=hudBtn("🌦 Weather: On",function(){state.weather=!state.weather;
      weatherBtn.textContent="🌦 Weather: "+(state.weather?"On":"Off");});
    hudBtn("📷 Camera",function(){state.camMode=(state.camMode+1)%3;});
    hudBtn("🛣 To road",resetToRoad);

    /* ---------- chunks ---------- */
    var chunks={},terrainMeshes=[];
    function rng(seed){var s=seed>>>0||1;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
    function chunkKey(cx,cz){return cx+","+cz;}
    function terrainColor(x,z,h,out){
      var p=PALETTES[state.season],b=biomeAt(x,z);
      var g=p.grass;
      if(h>34){var t=Math.min(1,(h-34)/26); /* snow caps / rock */
        var rock=state.season==="winter"?[0.95,0.96,0.98]:[0.55,0.53,0.52];
        var snow=[0.97,0.98,1];var c=h>52?snow:rock;
        out[0]=g[0]+(c[0]-g[0])*t;out[1]=g[1]+(c[1]-g[1])*t;out[2]=g[2]+(c[2]-g[2])*t;return;}
      var v=0.92+hash2(Math.floor(x/6),Math.floor(z/6))*0.16;
      out[0]=g[0]*v;out[1]=g[1]*v;out[2]=g[2]*v;
      if(b==="city"){out[0]*=0.75;out[1]*=0.78;out[2]*=0.72;}
    }
    function paintTerrain(mesh,cx,cz){
      var pos=mesh.geometry.attributes.position,col=mesh.geometry.attributes.color,c=[0,0,0];
      for(var i=0;i<pos.count;i++){
        var x=pos.getX(i)+cx*ROAD+ROAD/2,z=pos.getZ(i)+cz*ROAD+ROAD/2;
        terrainColor(x,z,pos.getY(i),c);col.setXYZ(i,c[0],c[1],c[2]);}
      col.needsUpdate=true;
    }
    function addBox(group,mat,x,y,z,sx,sy,sz,ry){
      var m=new THREE.Mesh(GEO.box,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);
      if(ry)m.rotation.y=ry;m.castShadow=quality==="high";group.add(m);return m;}
    function buildChunk(cx,cz){
      var group=new THREE.Group(),colliders=[],coins=[];
      var ox=cx*ROAD,oz=cz*ROAD;
      /* terrain */
      var seg=Q.seg,tg=new THREE.PlaneGeometry(ROAD,ROAD,seg,seg);
      tg.rotateX(-Math.PI/2);
      var pos=tg.attributes.position;
      for(var i=0;i<pos.count;i++){
        pos.setY(i,heightAt(pos.getX(i)+ox+ROAD/2,pos.getZ(i)+oz+ROAD/2));}
      tg.setAttribute("color",new THREE.BufferAttribute(new Float32Array(pos.count*3),3));
      tg.computeVertexNormals();
      var terrain=new THREE.Mesh(tg,new THREE.MeshLambertMaterial({vertexColors:true}));
      terrain.position.set(ox+ROAD/2,0,oz+ROAD/2);
      group.add(terrain);terrainMeshes.push({mesh:terrain,cx:cx,cz:cz});
      paintTerrain(terrain,cx,cz);
      /* roads along west + north edges (grid) */
      [[0,1],[1,0]].forEach(function(dir){
        var steps=12,rg=new THREE.PlaneGeometry(dir[0]?ROAD:11,dir[0]?11:ROAD,dir[0]?steps:1,dir[0]?1:steps);
        rg.rotateX(-Math.PI/2);var rp=rg.attributes.position;
        for(var j=0;j<rp.count;j++){
          var wx=rp.getX(j)+ox+(dir[0]?ROAD/2:0),wz=rp.getZ(j)+oz+(dir[0]?0:ROAD/2);
          rp.setY(j,heightAt(wx,wz)+0.07);}
        rg.computeVertexNormals();
        var road=new THREE.Mesh(rg,MAT.road);
        road.position.set(ox+(dir[0]?ROAD/2:0),0,oz+(dir[0]?0:ROAD/2));group.add(road);
        for(var d=6;d<ROAD;d+=12){ /* centre dashes + coins */
          var dx=dir[0]?ox+d:ox,dz=dir[0]?oz:oz+d;
          var dash=new THREE.Mesh(GEO.box,MAT.line);
          dash.scale.set(dir[0]?3.4:0.35,0.05,dir[0]?0.35:3.4);
          dash.position.set(dx,heightAt(dx,dz)+0.14,dz);group.add(dash);
          if(hash2(cx*7+d,cz*13+(dir[0]?1:2))<0.30){
            var coin=new THREE.Mesh(GEO.coin,MAT.coin);
            coin.rotation.x=Math.PI/2;
            coin.position.set(dx+(dir[0]?0:2.6),heightAt(dx,dz)+1.15,dz+(dir[0]?2.6:0));
            group.add(coin);coins.push(coin);}
        }
      });
      /* objects by biome */
      var rand=rng((cx*73856093)^(cz*19349663)^0x9e3779b9);
      var centerBiome=biomeAt(ox+ROAD/2,oz+ROAD/2);
      var counts={city:26,village:13,mountain:20,countryside:17};
      var n=Math.round(counts[centerBiome]*Q.objs);
      for(var k=0;k<n;k++){
        var x=ox+12+rand()*(ROAD-24),z=oz+12+rand()*(ROAD-24);
        if(roadDist(x,z)<11)continue;
        var b=biomeAt(x,z),y=heightAt(x,z),r=rand();
        if(b==="city"&&r<0.72){
          var hgt=14+rand()*38,w=10+rand()*9;
          addBox(group,MAT.building,x,y+hgt/2,z,w,hgt,w,Math.floor(rand()*4)*Math.PI/2);
          colliders.push({x:x,z:z,r:w*0.72});
          if(rand()<0.5){var lamp=new THREE.Mesh(GEO.sphere,MAT.lamp);
            lamp.scale.setScalar(0.42);lamp.position.set(x+w*0.7,y+5.4,z);group.add(lamp);
            var pole=new THREE.Mesh(GEO.cyl,MAT.pole);pole.scale.y=5.4;
            pole.position.set(x+w*0.7,y+2.7,z);group.add(pole);}
        }else if(b==="village"&&r<0.55){
          var hw=7+rand()*4;
          addBox(group,MAT.house,x,y+2.2,z,hw,4.4,hw*0.85,rand()*0.6-0.3);
          var roof=new THREE.Mesh(GEO.cone,MAT.roof);
          roof.scale.set(hw*0.78,3.2,hw*0.66);roof.rotation.y=Math.PI/4;
          roof.position.set(x,y+6,z);group.add(roof);
          colliders.push({x:x,z:z,r:hw*0.62});
        }else if(b==="village"&&r<0.75){
          var field=new THREE.Mesh(GEO.box,MAT.field);
          field.scale.set(16+rand()*14,0.18,12+rand()*10);
          field.position.set(x,y+0.12,z);field.rotation.y=rand()*0.4;group.add(field);
        }else if(b==="mountain"&&r<0.8){
          var pine=new THREE.Mesh(GEO.cone,MAT.pine),ph=6+rand()*6;
          pine.scale.set(2.1,ph,2.1);pine.position.set(x,y+ph/2+1,z);group.add(pine);
          var tr=new THREE.Mesh(GEO.cyl,MAT.trunk);tr.scale.y=2;tr.position.set(x,y+1,z);group.add(tr);
          colliders.push({x:x,z:z,r:1.1});
        }else if(r<0.72){
          var th=3.4+rand()*3;
          var trunk=new THREE.Mesh(GEO.cyl,MAT.trunk);trunk.scale.set(2.2,th,2.2);
          trunk.position.set(x,y+th/2,z);group.add(trunk);
          var leafMat=(state.season==="spring"&&rand()<0.4)?MAT.blossom:MAT.leaf;
          var crown=new THREE.Mesh(GEO.sphere,leafMat);
          crown.scale.set(2.4+rand()*1.6,2.6+rand()*1.8,2.4+rand()*1.6);
          crown.position.set(x,y+th+2,z);crown.castShadow=quality==="high";group.add(crown);
          colliders.push({x:x,z:z,r:1.0});
        }else{
          var rock=new THREE.Mesh(GEO.sphere,MAT.rock);
          rock.scale.set(1+rand()*2.2,0.8+rand()*1.4,1+rand()*2.2);
          rock.position.set(x,y+0.4,z);group.add(rock);
          colliders.push({x:x,z:z,r:rock.scale.x*0.8});
        }
      }
      scene.add(group);
      return{group:group,colliders:colliders,coins:coins,terrain:terrain};
    }
    function disposeChunk(ch){
      scene.remove(ch.group);
      terrainMeshes=terrainMeshes.filter(function(t){return t.mesh!==ch.terrain;});
      ch.group.traverse(function(o){
        if(o.geometry&&Object.values(GEO).indexOf(o.geometry)<0)o.geometry.dispose();
        if(o.material&&o.material.vertexColors)o.material.dispose();});
    }
    function updateChunks(){
      var ccx=Math.floor(state.x/ROAD),ccz=Math.floor(state.z/ROAD);
      for(var dx=-Q.rad;dx<=Q.rad;dx++)for(var dz=-Q.rad;dz<=Q.rad;dz++){
        var key=chunkKey(ccx+dx,ccz+dz);
        if(!chunks[key])chunks[key]=buildChunk(ccx+dx,ccz+dz);}
      Object.keys(chunks).forEach(function(key){
        var p=key.split(","),cx=+p[0],cz=+p[1];
        if(Math.abs(cx-ccx)>Q.rad||Math.abs(cz-ccz)>Q.rad){
          disposeChunk(chunks[key]);delete chunks[key];}});
    }

    /* weather particles */
    var wCount=quality==="low"?350:800,wPos=new Float32Array(wCount*3);
    for(var wi=0;wi<wCount;wi++){wPos[wi*3]=(Math.random()-0.5)*90;
      wPos[wi*3+1]=Math.random()*45;wPos[wi*3+2]=(Math.random()-0.5)*90;}
    var wGeo=new THREE.BufferGeometry();
    wGeo.setAttribute("position",new THREE.BufferAttribute(wPos,3));
    var wMat=new THREE.PointsMaterial({color:0xffffff,size:0.32,transparent:true,opacity:0.85});
    var weather=new THREE.Points(wGeo,wMat);weather.visible=false;scene.add(weather);

    function setSeason(s){
      state.season=s;var p=PALETTES[s];
      MAT.leaf.color.setHex(p.tree);MAT.blossom.color.setHex(p.blossom);
      MAT.roof.color.setHex(p.roof);
      MAT.field.color.setRGB(p.field[0],p.field[1],p.field[2]);
      terrainMeshes.forEach(function(t){paintTerrain(t.mesh,t.cx,t.cz);});
    }
    setSeason("spring");

    /* resize */
    function resize(){
      var w=view.clientWidth||800,h=view.clientHeight||450;
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    resize();window.addEventListener("resize",resize);
    cleanupFns.push(function(){window.removeEventListener("resize",resize);});

    api.setInfo("🌍 Endless World Drive — drive anywhere! City, village, mountains, all seasons.");
    api.onPause(function(){state.paused=true;});
    api.onResume(function(){state.paused=false;last=performance.now();});
    api.onRestart(function(){
      state.x=0;state.z=0;state.heading=0;state.speed=0;state.dist=0;state.coins=0;
      Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});chunks={};updateChunks();});
    updateChunks();

    var last=performance.now(),raf=0,scoreTick=0;
    var skyDay=new THREE.Color(0x87ceeb),skyNight=new THREE.Color(0x0a1128),
        skyDusk=new THREE.Color(0xff9e5e),tmpC=new THREE.Color();
    function frame(now){
      raf=requestAnimationFrame(frame);
      var dt=Math.min(0.05,(now-last)/1000);last=now;
      if(state.paused){renderer.render(scene,camera);return;}

      /* --- driving --- */
      var up=keys.KeyW||keys.ArrowUp||touch.up,down=keys.KeyS||keys.ArrowDown||touch.down;
      var left=keys.KeyA||keys.ArrowLeft||touch.left,right=keys.KeyD||keys.ArrowRight||touch.right;
      var offroad=roadDist(state.x,state.z)>6.5;
      var maxF=offroad?17:38,maxR=-11;
      if(up)state.speed+=(offroad?9:15)*dt;
      else if(down)state.speed-=(state.speed>0.5?26:10)*dt;
      else state.speed-=state.speed*0.55*dt;                 /* drag */
      if(keys.Space)state.speed-=state.speed*2.6*dt;         /* handbrake */
      if(offroad)state.speed-=state.speed*0.8*dt;
      state.speed=Math.max(maxR,Math.min(maxF,state.speed));
      var steerT=(left?1:0)-(right?1:0);
      state.steer+=(steerT-state.steer)*Math.min(1,dt*7);
      var grip=keys.Space?1.5:1;
      state.heading+=state.steer*grip*dt*1.55*Math.min(1,Math.abs(state.speed)/9)*(state.speed<0?-1:1);
      var nx=state.x+Math.sin(state.heading)*state.speed*dt;
      var nz=state.z+Math.cos(state.heading)*state.speed*dt;
      /* collisions */
      var ccx=Math.floor(nx/ROAD),ccz=Math.floor(nz/ROAD),hit=false;
      for(var dx=-1;dx<=1&&!hit;dx++)for(var dz=-1;dz<=1&&!hit;dz++){
        var ch=chunks[chunkKey(ccx+dx,ccz+dz)];if(!ch)continue;
        for(var ci=0;ci<ch.colliders.length;ci++){var c=ch.colliders[ci];
          var ddx=nx-c.x,ddz=nz-c.z,rr=c.r+1.15;
          if(ddx*ddx+ddz*ddz<rr*rr){
            var d=Math.sqrt(ddx*ddx+ddz*ddz)||0.01;
            nx=c.x+ddx/d*rr;nz=c.z+ddz/d*rr;
            state.speed*=0.35;hit=true;break;}}}
      state.dist+=Math.hypot(nx-state.x,nz-state.z);
      state.x=nx;state.z=nz;
      updateChunks();
      /* coins */
      Object.keys(chunks).forEach(function(key){
        var ch=chunks[key];
        for(var i=ch.coins.length-1;i>=0;i--){var coin=ch.coins[i];
          coin.rotation.y+=dt*3;
          var ddx=coin.position.x-state.x,ddz=coin.position.z-state.z;
          if(ddx*ddx+ddz*ddz<7){ch.group.remove(coin);ch.coins.splice(i,1);
            state.coins++;api.beep&&api.beep(1320,0.12);}}});
      /* car transform + slope */
      var y=heightAt(state.x,state.z);
      var ahead=heightAt(state.x+Math.sin(state.heading)*3,state.z+Math.cos(state.heading)*3);
      var side=heightAt(state.x+Math.cos(state.heading)*2,state.z-Math.sin(state.heading)*2);
      car.position.set(state.x,y+0.06,state.z);
      car.rotation.set(0,state.heading,0);
      car.rotateX(-Math.atan2(ahead-y,3)*0.8);
      car.rotateZ(Math.atan2(side-y,2)*0.7-state.steer*Math.min(1,Math.abs(state.speed)/30)*0.06);
      car.userData.wheels.forEach(function(w){
        w.mesh.rotation.x+=state.speed*dt/0.42;
        if(w.front)w.pivot.rotation.y=state.steer*0.42;});

      /* --- time of day / seasons --- */
      if(state.timeMode==="auto")state.dayT=(state.dayT+dt/240)%1;       /* 4-min day */
      else state.dayT+=(((state.timeMode==="day"?0.5:state.timeMode==="sunset"?0.74:0.0)-state.dayT+1.5)%1-0.5)*Math.min(1,dt*1.4);
      if(state.seasonMode==="auto"){
        state.seasonFloat=(state.seasonFloat+dt/180)%4;                  /* 3 min / season */
        var s=seasonAt(state.seasonFloat);
        if(s!==state.season)setSeason(s);}
      var elev=sunElevation(state.dayT);                                  /* -1..1 */
      var dayK=Math.max(0,Math.min(1,elev*1.7+0.32));
      var duskK=Math.max(0,1-Math.abs(elev)*3.2);
      tmpC.copy(skyNight).lerp(skyDay,dayK).lerp(skyDusk,duskK*0.55);
      scene.background.copy(tmpC);scene.fog.color.copy(tmpC);
      var sunAng=(state.dayT-0.25)*Math.PI*2;
      sun.position.set(state.x+Math.cos(sunAng)*260,Math.max(14,elev*300),state.z+120);
      sun.target.position.set(state.x,0,state.z);
      sun.intensity=0.12+dayK*1.05;
      sun.color.setHSL(0.11,0.75,0.72-duskK*0.12);
      hemi.intensity=0.24+dayK*0.62;
      sunBall.position.set(state.x+Math.cos(sunAng)*720,elev*640,state.z+330);
      moonBall.position.set(state.x-Math.cos(sunAng)*720,-elev*640,state.z-330);
      starMat.opacity=Math.max(0,0.95-dayK*1.5);
      stars.position.set(state.x,0,state.z);
      var night=1-dayK;
      car.userData.beam.intensity=(state.lightsForce||night>0.45)?2.4:0;
      MAT.building.emissiveIntensity=night*0.85;
      MAT.lamp.color.setHex(night>0.4?0xffe9a3:0xb8c4cc);

      /* weather: snow in winter, rain in spring/autumn showers */
      var snowing=state.season==="winter";
      var raining=state.weather&&!snowing&&(state.season==="spring"||state.season==="autumn")&&
        vnoise(state.dist*0.002,7.3)>0.58;
      weather.visible=state.weather&&(snowing||raining);
      if(weather.visible){
        wMat.color.setHex(snowing?0xffffff:0x9fc4e8);
        wMat.size=snowing?0.34:0.2;
        var wp=wGeo.attributes.position,fall=snowing?7:34;
        for(var wi2=0;wi2<wCount;wi2++){
          var py=wp.getY(wi2)-fall*dt;
          if(py<0)py=45;
          wp.setY(wi2,py);
          if(snowing)wp.setX(wi2,wp.getX(wi2)+Math.sin(now*0.001+wi2)*dt*1.6);}
        wp.needsUpdate=true;
        weather.position.set(state.x,y,state.z);
      }

      /* --- camera --- */
      var camTarget=new THREE.Vector3(state.x,y+2.2,state.z),desired;
      if(state.camMode===0){ /* chase */
        desired=new THREE.Vector3(
          state.x-Math.sin(state.heading)*13.5,y+6.2,state.z-Math.cos(state.heading)*13.5);
        camera.position.lerp(desired,Math.min(1,dt*3.4));
      }else if(state.camMode===1){ /* far scenic */
        desired=new THREE.Vector3(
          state.x-Math.sin(state.heading)*30,y+17,state.z-Math.cos(state.heading)*30);
        camera.position.lerp(desired,Math.min(1,dt*2.2));
      }else{ /* slow orbit */
        state.orbit+=dt*0.22;
        desired=new THREE.Vector3(state.x+Math.sin(state.orbit)*17,y+7.5,state.z+Math.cos(state.orbit)*17);
        camera.position.lerp(desired,Math.min(1,dt*2.6));
      }
      var camGround=heightAt(camera.position.x,camera.position.z)+1.6;
      if(camera.position.y<camGround)camera.position.y=camGround;
      camera.lookAt(camTarget);

      /* engine sound */
      if(audio&&audio.gain){
        audio.gain.gain.value=state.sound?0.018+Math.abs(state.speed)*0.0011:0;
        audio.osc.frequency.value=52+Math.abs(state.speed)*4.4;}

      /* HUD */
      var kmh=Math.round(Math.abs(state.speed)*3.6);
      speedEl.innerHTML=kmh+"<span style='font-size:15px'> km/h</span>";
      var clockH=Math.floor(state.dayT*24),clockM=Math.floor((state.dayT*24-clockH)*60);
      var biomeName={city:"🏙 City",village:"🏡 Village",mountain:"⛰ Mountains",countryside:"🌳 Countryside"}[biomeAt(state.x,state.z)];
      var seasonName={spring:"🌸 Spring",summer:"☀️ Summer",autumn:"🍂 Autumn",winter:"❄️ Winter"}[state.season];
      infoEl.innerHTML=biomeName+" · "+seasonName+"<br>🕐 "+
        ("0"+clockH).slice(-2)+":"+("0"+clockM).slice(-2)+
        " · 🛣 "+(state.dist/1000).toFixed(2)+" km · ⭐ "+state.coins;
      if(++scoreTick%20===0)api.setScore(Math.floor(state.dist/10)+state.coins*50);
      drawMap();
      renderer.render(scene,camera);
    }
    function drawMap(){
      var g=mapCtx,S=118,scale=0.42; /* px per metre */
      g.clearRect(0,0,S,S);
      g.fillStyle="rgba(46,90,52,.85)";g.fillRect(0,0,S,S);
      /* biome blobs */
      for(var gx=-4;gx<=4;gx++)for(var gz=-4;gz<=4;gz++){
        var wx=state.x+gx*36,wz=state.z+gz*36,b=biomeAt(wx,wz);
        g.fillStyle={city:"#7d8aa0",village:"#c9b458",mountain:"#9aa3ad",countryside:"#3f7d46"}[b];
        g.fillRect(S/2+gx*36*scale-8,S/2+gz*36*scale-8,16,16);}
      /* roads */
      g.strokeStyle="#e8e4d2";g.lineWidth=3;
      var offX=((state.x%ROAD)+ROAD)%ROAD,offZ=((state.z%ROAD)+ROAD)%ROAD;
      for(var i=-1;i<=1;i++){
        g.beginPath();g.moveTo(S/2+(i*ROAD-offX)*scale,0);g.lineTo(S/2+(i*ROAD-offX)*scale,S);g.stroke();
        g.beginPath();g.moveTo(0,S/2+(i*ROAD-offZ)*scale);g.lineTo(S,S/2+(i*ROAD-offZ)*scale);g.stroke();}
      /* car arrow (north up) */
      g.save();g.translate(S/2,S/2);g.rotate(Math.atan2(Math.sin(state.heading),-Math.cos(state.heading))+Math.PI);
      g.fillStyle="#ff4757";g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);g.lineTo(-5,6);g.closePath();g.fill();g.restore();
      g.fillStyle="#fff";g.font="bold 11px system-ui";g.fillText("N",S/2-3,13);
    }
    raf=requestAnimationFrame(frame);
    cleanupFns.push(function(){
      cancelAnimationFrame(raf);
      if(audio){try{audio.osc.stop();audio.close();}catch(e){}}
      Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});
      renderer.dispose();
      if(renderer.domElement.parentNode)renderer.domElement.parentNode.removeChild(renderer.domElement);
    });
  }
  return function(){destroyed=true;cleanupFns.forEach(function(f){try{f();}catch(e){}});};
};
})();
