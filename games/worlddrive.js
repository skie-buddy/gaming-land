/* Open-World Car Exploration — peaceful procedural infinite 3D driving (Three.js, lazy CDN).
   Original low-poly world: inspired-by city themes, village / mountain / beach / countryside,
   day-night, seasons, weather, ambient AI traffic, named-place discovery. No racing/timers.
   Pure world logic is exposed as window.GL_WORLD_LOGIC for tests.

   README-READY NOTE — Real Google 3D mode (not included, nothing faked):
   "The procedural world is fully playable with no API key. A future real-world mode using
   Google Maps Photorealistic 3D Tiles with CesiumJS would require Sachin's own Google Maps
   Platform API key (Map Tiles API enabled, billing on, key restricted to the site's domain),
   stored only in secure/restricted config — never hard-coded in public code — plus a check
   that Photorealistic 3D Tiles coverage exists for the chosen area. The code is modular:
   loadCesiumMode() is the clearly-marked placeholder where that integration would go.
   Optional future investigation only: OpenStreetMap data could one day shape road layouts,
   but the core game must never depend on tile servers or keys — it is fully procedural." */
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
/* Inspired-by city themes: original procedural worlds, NOT real imagery of these places.
   Each theme shifts the world seed and biases city/mountain/coast, building scale/colours,
   tree type and a generic landmark silhouette. */
var CITY_THEMES={
  tokyo:{label:"Tokyo-inspired",emoji:"🗼",desc:"Dense towers, sakura, red tower silhouette",
    seedX:-27000,seedZ:-9500,cityBias:0.10,mountainBias:-0.04,coastBias:0.02,
    buildH:1.55,buildW:0.9,buildingTint:0xdfe6ee,houseTint:0xf3e5cf,roofTint:0x44546a,leafTint:0xffb7d5,treeType:"sakura",landmark:"tower"},
  shizuoka:{label:"Shizuoka-inspired",emoji:"🍵",desc:"Tea-green hills, coast, torii viewpoint",
    seedX:12500,seedZ:10500,cityBias:-0.02,mountainBias:0.03,coastBias:0.04,
    buildH:0.85,buildW:1,buildingTint:0xe8e2d4,houseTint:0xf6ead2,roofTint:0x7a4a3a,leafTint:0x3f9142,treeType:"sakura",landmark:"torii"},
  kyoto:{label:"Kyoto-inspired",emoji:"⛩️",desc:"Low old-town roofs, pagoda, inland hills",
    seedX:500,seedZ:-17500,cityBias:-0.03,mountainBias:0.05,coastBias:-0.09,
    buildH:0.55,buildW:1.05,buildingTint:0xe6d7bd,houseTint:0xf3e5cf,roofTint:0x3d3a4a,leafTint:0xffb7d5,treeType:"sakura",landmark:"temple"},
  osaka:{label:"Osaka-inspired",emoji:"🏯",desc:"Lively city + coast, castle silhouette",
    seedX:-6000,seedZ:-1500,cityBias:0.07,mountainBias:-0.03,coastBias:0.05,
    buildH:1.15,buildW:1,buildingTint:0xf0e2cc,houseTint:0xf6ead2,roofTint:0x2f5d5a,leafTint:0x43a047,treeType:"plane",landmark:"castle"},
  newyork:{label:"New York-inspired",emoji:"🌆",desc:"Tallest skyscrapers, spire silhouette",
    seedX:15000,seedZ:9500,cityBias:0.13,mountainBias:-0.10,coastBias:0.03,
    buildH:2.1,buildW:0.8,buildingTint:0xb9a894,houseTint:0xe8dcc8,roofTint:0x5a4a42,leafTint:0x558b2f,treeType:"plane",landmark:"spire"},
  london:{label:"London-inspired",emoji:"🕰️",desc:"Brick tones, clock-tower silhouette",
    seedX:-29500,seedZ:-10500,cityBias:0.05,mountainBias:-0.08,coastBias:-0.02,
    buildH:0.8,buildW:1.05,buildingTint:0xc9a189,houseTint:0xead9c2,roofTint:0x46525e,leafTint:0x33691e,treeType:"plane",landmark:"clocktower"},
  paris:{label:"Paris-inspired",emoji:"🥐",desc:"Cream facades, zinc roofs, lattice tower",
    seedX:18500,seedZ:-15000,cityBias:0.06,mountainBias:-0.08,coastBias:-0.06,
    buildH:0.75,buildW:1.1,buildingTint:0xf0e0c0,houseTint:0xf6ead2,roofTint:0x6b7a8a,leafTint:0x689f38,treeType:"plane",landmark:"latticetower"}};
var WORLD={theme:"shizuoka",seedX:12500,seedZ:10500};
function setWorldTheme(id){
  if(!CITY_THEMES[id])id="shizuoka";
  WORLD.theme=id;WORLD.seedX=CITY_THEMES[id].seedX;WORLD.seedZ=CITY_THEMES[id].seedZ;
  return CITY_THEMES[id];}
function getWorldTheme(){return CITY_THEMES[WORLD.theme];}
function waterNoise(x,z){return fbm((x+WORLD.seedX)*0.0011+91,(z+WORLD.seedZ)*0.0011-47);}
function isWater(x,z){return waterNoise(x,z)>0.675-getWorldTheme().coastBias;}
function isBeach(x,z){return waterNoise(x,z)>0.63-getWorldTheme().coastBias;}
function biomeAt(x,z){
  var sx=x+WORLD.seedX,sz=z+WORLD.seedZ,th=getWorldTheme();
  var n=fbm(sx*0.0016+40,sz*0.0016-17);           /* large regions */
  var m=fbm(sx*0.0009-63,sz*0.0009+29);           /* mountain mask */
  if(m>0.66-th.mountainBias)return"mountain";
  if(n>0.64-th.cityBias)return"city";
  if(isBeach(x,z))return"beach";
  if(n>0.52)return"village";
  return"countryside";}
function heightAt(x,z){
  var b=biomeAt(x,z),sx=x+WORLD.seedX,sz=z+WORLD.seedZ;
  var base=(fbm(sx*0.012,sz*0.012)-0.5)*10;                     /* rolling land */
  var mount=Math.max(0,fbm(sx*0.0009-63,sz*0.0009+29)-(0.60-getWorldTheme().mountainBias))*260;
  mount+=Math.max(0,fbm(sx*0.02+9,sz*0.02)-0.62)*26;
  var h=base+mount;
  if(b==="city")h*=0.25; if(b==="village")h*=0.45;
  if(b==="beach"){var w=waterNoise(x,z),cb=getWorldTheme().coastBias;
    var bt=smooth(Math.min(1,Math.max(0,(w-(0.63-cb))/0.045)));
    h=h*(1-bt)+(w>0.675-cb?-2.3:0.15)*bt;}    /* sand shelf, then lake bed */
  var d=roadDist(x,z),k=smooth(Math.min(1,Math.max(0,(d-7)/34))); /* flatten near roads */
  var roadH=(fbm(Math.round(sx/ROAD)*3.1,Math.round(sz/ROAD)*3.1)-0.5)*4;
  return roadH+(h-roadH)*(0.15+0.85*k);}
var SEASONS=["spring","summer","autumn","winter"];
var PALETTES={
  spring:{grass:[0.36,0.72,0.34],field:[0.55,0.78,0.35],tree:0x4caf50,blossom:0xffb7d5,roof:0xb5523c},
  summer:{grass:[0.25,0.62,0.28],field:[0.85,0.72,0.30],tree:0x2e7d32,blossom:0x43a047,roof:0xa34a32},
  autumn:{grass:[0.62,0.55,0.25],field:[0.80,0.55,0.22],tree:0xe07b2a,blossom:0xc94f2e,roof:0x8a4030},
  winter:{grass:[0.92,0.94,0.97],field:[0.88,0.90,0.94],tree:0x3d6b5a,blossom:0xdfe8ee,roof:0x7a4a3a}};
function seasonAt(dayFloat){return SEASONS[Math.floor(((dayFloat%4)+4)%4)];}
function sunElevation(t){return Math.sin((t-0.25)*Math.PI*2);} /* t:0=midnight,.5=noon */
var VEHICLES={
  sports:{label:"Sports",emoji:"🏎️",desc:"Fastest on roads · best drifting · poor off-road",
    color:0xe63946,width:2.0,length:4.2,bodyH:0.5,bodyY:0.52,cabinW:1.65,cabinH:0.5,cabinL:1.9,cabinY:1.02,cabinZ:-0.25,
    wheelR:0.42,wheelW:0.34,wheelX:0.95,wheelZ:1.45,spoiler:true,stripe:true,
    maxRoad:46,maxOff:15,accel:19,offAccel:0.5,offDrag:0.95,turn:1.08,steerRate:8,drift:1.9,roll:0.05,radius:1.05,camH:1.32,camForward:1.55},
  suv:{label:"SUV",emoji:"🚙",desc:"Slower but stable · big & comfy · decent off-road",
    color:0x147d8a,width:2.25,length:4.7,bodyH:0.85,bodyY:0.78,cabinW:2.0,cabinH:0.85,cabinL:2.7,cabinY:1.62,cabinZ:-0.35,
    wheelR:0.5,wheelW:0.36,wheelX:1.05,wheelZ:1.6,roofRails:true,
    maxRoad:34,maxOff:19,accel:12.5,offAccel:0.75,offDrag:0.6,turn:0.82,steerRate:5.2,drift:1.15,roll:0.1,radius:1.3,camH:1.95,camForward:1.7},
  offroad:{label:"Off-road",emoji:"🛻",desc:"Best off-road speed & grip · raised, big tyres",
    color:0xe07b24,width:2.2,length:4.6,bodyH:0.75,bodyY:0.95,cabinW:1.95,cabinH:0.8,cabinL:2.2,cabinY:1.72,cabinZ:-0.15,
    wheelR:0.62,wheelW:0.44,wheelX:1.05,wheelZ:1.55,roofRails:true,spare:true,bullBar:true,
    maxRoad:37,maxOff:27,accel:14.5,offAccel:1.05,offDrag:0.22,turn:0.95,steerRate:6.4,drift:1.35,roll:0.08,radius:1.25,camH:2.05,camForward:1.75},
  classic:{label:"Classic",emoji:"🚘",desc:"Slow, gentle, chrome bumpers · Sunday-drive feel",
    color:0x588157,width:1.95,length:4.5,bodyH:0.62,bodyY:0.66,cabinW:1.7,cabinH:0.68,cabinL:2.1,cabinY:1.28,cabinZ:-0.2,
    wheelR:0.44,wheelW:0.3,wheelX:0.92,wheelZ:1.5,chrome:true,fenders:true,
    maxRoad:30,maxOff:14,accel:10,offAccel:0.55,offDrag:0.8,turn:0.8,steerRate:5,drift:1.0,roll:0.09,radius:1.1,camH:1.55,camForward:1.7},
  electric:{label:"Electric",emoji:"⚡",desc:"Quiet motor (no engine sound) · instant, smooth pickup",
    color:0x4cc9f0,width:2.05,length:4.5,bodyH:0.55,bodyY:0.58,cabinW:1.75,cabinH:0.58,cabinL:2.3,cabinY:1.12,cabinZ:-0.15,
    wheelR:0.45,wheelW:0.32,wheelX:0.97,wheelZ:1.55,lightBar:true,quiet:true,
    maxRoad:41,maxOff:18,accel:17.5,offAccel:0.8,offDrag:0.55,turn:1.0,steerRate:7.2,drift:1.45,roll:0.06,radius:1.1,camH:1.42,camForward:1.65}};
function weatherGrip(kind){return kind==="snow"?0.58:kind==="rain"?0.72:1;}
/* Named discovery places: one procedural POI per 480 m cell, on a road intersection.
   Names are original/inspired-by flavour, chosen by the biome at that spot. */
var POI_NAMES={
  city:["Neon Crossing","Market Street","Station Avenue","Old Town Corner","Riverside Blocks"],
  village:["Sakura Village","Old Temple Road","Lantern Lane","Rice Terrace Hamlet","Shrine Steps Village"],
  mountain:["Mt. Viewpoint","Pine Pass","Cloud Ridge Lookout","Waterfall Trailhead","Summit Rest Stop"],
  beach:["Harbor Town","Shell Beach","Lighthouse Point","Palm Cove","Ferry Landing"],
  countryside:["Tea Fields","Riverbend Hamlet","Sunflower Crossroads","Windmill Meadow","Orchard Lane"]};
function poiAtCell(cellX,cellZ){
  var ix=cellX*4+Math.floor(hash2(cellX*3.7+11,cellZ*5.1-7)*4);
  var iz=cellZ*4+Math.floor(hash2(cellX*7.3-3,cellZ*2.9+19)*4);
  var x=ix*ROAD,z=iz*ROAD,b=biomeAt(x,z);
  var pool=POI_NAMES[b]||POI_NAMES.countryside;
  var name=pool[Math.floor(hash2(cellX*13.1,cellZ*17.7)*pool.length)%pool.length];
  return{id:WORLD.theme+":"+cellX+","+cellZ,x:x,z:z,name:name,biome:b};}
window.GL_WORLD_LOGIC={hash2:hash2,vnoise:vnoise,fbm:fbm,roadDist:roadDist,biomeAt:biomeAt,
  heightAt:heightAt,seasonAt:seasonAt,sunElevation:sunElevation,PALETTES:PALETTES,SEASONS:SEASONS,ROAD:ROAD,
  waterNoise:waterNoise,isWater:isWater,isBeach:isBeach,VEHICLES:VEHICLES,
  weatherGrip:weatherGrip,CITY_THEMES:CITY_THEMES,setWorldTheme:setWorldTheme,
  getWorldTheme:getWorldTheme,poiAtCell:poiAtCell,POI_NAMES:POI_NAMES};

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
    view.style.cssText="position:relative;width:100%;height:"+(innerWidth<820?"calc(100dvh - 12px)":"min(68vh,560px)")+";min-height:"+(innerWidth<820?"0":"340px");
    wrap.appendChild(view);
    var renderer=new THREE.WebGLRenderer({antialias:quality!=="low"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,Q.pixel,(("ontouchstart" in window)||innerWidth<820)?1.5:2));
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
      rock:new THREE.MeshLambertMaterial({color:0x8a8f96}),
      water:new THREE.MeshLambertMaterial({color:0x2e7fc2,transparent:true,opacity:0.82}),
      palm:new THREE.MeshLambertMaterial({color:0x2f9e57}),
      umbrella:new THREE.MeshLambertMaterial({color:0xff5d8f}),
      tunnel:new THREE.MeshLambertMaterial({color:0x6f6a63}),
      bridge:new THREE.MeshLambertMaterial({color:0x9aa0a8}),
      rail:new THREE.MeshLambertMaterial({color:0xc7ccd4}),
      lmRed:new THREE.MeshLambertMaterial({color:0xd64541}),
      lmWhite:new THREE.MeshLambertMaterial({color:0xf4f1e8}),
      lmDark:new THREE.MeshLambertMaterial({color:0x3a3f4a}),
      lmGold:new THREE.MeshLambertMaterial({color:0xd9a441}),
      lmStone:new THREE.MeshLambertMaterial({color:0x9a938a}),
      sign:new THREE.MeshLambertMaterial({color:0x8a5a33}),
      poiGlow:new THREE.MeshBasicMaterial({color:0xffd23f})
    };
    var GEO={
      box:new THREE.BoxGeometry(1,1,1),
      cone:new THREE.ConeGeometry(1,1,7),
      sphere:new THREE.SphereGeometry(1,8,6),
      cyl:new THREE.CylinderGeometry(0.09,0.09,1,5),
      coin:new THREE.CylinderGeometry(0.9,0.9,0.18,14),
      plane:(function(){var g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);return g;})()
    };

    /* ---------- car (rebuildable per vehicle type) ---------- */
    var car=new THREE.Group();
    var startCity="shizuoka";
    try{var savedC=window.localStorage&&localStorage.getItem("gamingland-worlddrive-city");
      if(savedC&&CITY_THEMES[savedC])startCity=savedC;}catch(e){}
    setWorldTheme(startCity);
    var startVehicle="sports";
    try{var savedV=window.localStorage&&localStorage.getItem("gamingland-worlddrive-vehicle");
      if(savedV&&VEHICLES[savedV])startVehicle=savedV;}catch(e){}
    function buildCar(type){
      var v=VEHICLES[type]||VEHICLES.sports;
      while(car.children.length){var old=car.children[0];car.remove(old);
        old.traverse(function(o){if(o.geometry)o.geometry.dispose();
          if(o.material)o.material.dispose();});}
      var bodyMat=new THREE.MeshLambertMaterial({color:v.color});
      var glassMat=new THREE.MeshLambertMaterial({color:0x1d3557});
      function part(geo,mat,x,y,z){var m=new THREE.Mesh(geo,mat);
        m.position.set(x,y,z);m.castShadow=true;car.add(m);return m;}
      part(new THREE.BoxGeometry(v.width,v.bodyH,v.length),bodyMat,0,v.bodyY,0);
      part(new THREE.BoxGeometry(v.width*0.94,v.bodyH*0.68,0.9),bodyMat,0,v.bodyY-0.08,v.length/2+0.22);
      var cabinMesh=part(new THREE.BoxGeometry(v.cabinW,v.cabinH,v.cabinL),glassMat,0,v.cabinY,v.cabinZ);
      if(v.stripe)part(new THREE.BoxGeometry(0.5,0.06,v.length+0.05),
        new THREE.MeshBasicMaterial({color:0xffffff}),0,v.bodyY+v.bodyH/2+0.02,0);
      if(v.spoiler){part(new THREE.BoxGeometry(v.width,0.09,0.5),bodyMat,0,1.0,-v.length/2-0.05);
        [-0.7,0.7].forEach(function(x){part(new THREE.BoxGeometry(0.1,0.32,0.3),bodyMat,x,0.82,-v.length/2-0.05);});}
      if(v.roofRails)[-v.cabinW/2+0.18,v.cabinW/2-0.18].forEach(function(x){
        part(new THREE.BoxGeometry(0.09,0.09,v.cabinL*0.92),
          new THREE.MeshLambertMaterial({color:0x2b2f36}),x,v.cabinY+v.cabinH/2+0.07,v.cabinZ);});
      if(v.spare){var spare=part(new THREE.CylinderGeometry(0.55,0.55,0.3,14),
        new THREE.MeshLambertMaterial({color:0x16181d}),0,1.15,-v.length/2-0.18);
        spare.rotation.x=Math.PI/2;}
      if(v.bullBar){var barMat=new THREE.MeshLambertMaterial({color:0x2b2f36});
        part(new THREE.BoxGeometry(v.width*0.9,0.16,0.14),barMat,0,0.78,v.length/2+0.62);
        part(new THREE.BoxGeometry(v.width*0.9,0.16,0.14),barMat,0,0.42,v.length/2+0.62);
        [-0.6,0.6].forEach(function(x){part(new THREE.BoxGeometry(0.14,0.55,0.14),barMat,x,0.6,v.length/2+0.62);});}
      var wheelG=new THREE.CylinderGeometry(v.wheelR,v.wheelR,v.wheelW,14);
      var wheelM=new THREE.MeshLambertMaterial({color:0x16181d});
      var hubM=new THREE.MeshLambertMaterial({color:0xb9c0c9});
      car.userData.wheels=[];
      [[-v.wheelX,v.wheelZ],[v.wheelX,v.wheelZ],[-v.wheelX,-v.wheelZ],[v.wheelX,-v.wheelZ]].forEach(function(p,idx){
        var pivot=new THREE.Group();pivot.position.set(p[0],v.wheelR,p[1]);
        var w=new THREE.Mesh(wheelG,wheelM);w.rotation.z=Math.PI/2;pivot.add(w);
        var hub=new THREE.Mesh(new THREE.CylinderGeometry(v.wheelR*0.45,v.wheelR*0.45,v.wheelW+0.04,10),hubM);
        hub.rotation.z=Math.PI/2;pivot.add(hub);
        car.add(pivot);car.userData.wheels.push({pivot:pivot,mesh:w,front:idx<2});});
      [-v.width*0.31,v.width*0.31].forEach(function(x){
        var hl=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),
          new THREE.MeshBasicMaterial({color:0xfff6c9}));
        hl.position.set(x,v.bodyY+0.05,v.length/2+0.66);car.add(hl);
        var tl=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.14,0.06),
          new THREE.MeshBasicMaterial({color:0xff2a2a}));
        tl.position.set(x,v.bodyY+0.08,-v.length/2-0.03);car.add(tl);});
      var beam=new THREE.SpotLight(0xffeec2,0,85,0.46,0.55,1.2);
      beam.position.set(0,v.cabinY,v.length/2);car.add(beam);car.add(beam.target);
      beam.target.position.set(0,0,34);
      if(v.chrome){var chromeMat=new THREE.MeshLambertMaterial({color:0xd7dde6});
        part(new THREE.BoxGeometry(v.width*1.02,0.18,0.22),chromeMat,0,0.42,v.length/2+0.62);
        part(new THREE.BoxGeometry(v.width*1.02,0.18,0.22),chromeMat,0,0.42,-v.length/2-0.12);}
      if(v.fenders)[[-v.wheelX,v.wheelZ],[v.wheelX,v.wheelZ],[-v.wheelX,-v.wheelZ],[v.wheelX,-v.wheelZ]]
        .forEach(function(p){var f=part(new THREE.SphereGeometry(0.62,10,7),bodyMat,p[0],0.72,p[1]);
          f.scale.set(0.55,0.62,1.25);});
      if(v.lightBar)part(new THREE.BoxGeometry(v.width*0.82,0.09,0.06),
        new THREE.MeshBasicMaterial({color:0xbdf3ff}),0,v.bodyY+0.12,v.length/2+0.68);
      car.userData.beam=beam;car.userData.wheelR=v.wheelR;car.userData.type=type;
      car.userData.cabin=cabinMesh;
    }
    buildCar(startVehicle);
    car.position.set(0,heightAt(0,0)+0.06,0);
    scene.add(car);
    camera.position.set(-11,heightAt(0,0)+7,-15);camera.lookAt(0,heightAt(0,0)+2,0);

    /* ---------- HUD ---------- */
    var hud=document.createElement("div");
    hud.style.cssText="position:absolute;inset:0;z-index:4;pointer-events:none;color:#fff;font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.6)";
    hud.innerHTML=
      "<div id='wdInfo' style='position:absolute;top:10px;left:12px;max-width:55%;font-size:clamp(12px,2.5vw,15px);line-height:1.5;pointer-events:none'></div>"+
      "<canvas id='wdMap' width='118' height='118' style='position:absolute;top:10px;right:10px;width:min(120px,30vw) !important;height:min(120px,30vw) !important;max-width:120px;max-height:120px;z-index:5;pointer-events:none;border-radius:50%;background:rgba(10,20,35,.55);border:2px solid rgba(255,255,255,.5)'></canvas>"+
      "<div id='wdToast' style='position:absolute;top:16%;left:50%;transform:translateX(-50%);max-width:88%;text-align:center;font-size:clamp(15px,3.4vw,22px);line-height:1.5;background:rgba(10,20,40,.72);border-radius:14px;padding:12px 18px;display:none;pointer-events:none'></div>"+
      "<div id='wdSpeed' style='position:absolute;right:16px;bottom:12px;font-size:clamp(22px,5vw,34px);text-align:right;pointer-events:none'></div>"+
      "<div id='wdBar' style='position:absolute;left:10px;bottom:10px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:auto;max-width:70%'></div>";
    view.appendChild(hud);
    var infoEl=hud.querySelector("#wdInfo"),speedEl=hud.querySelector("#wdSpeed"),
        mapCtx=hud.querySelector("#wdMap").getContext("2d"),bar=hud.querySelector("#wdBar"),
        toastEl=hud.querySelector("#wdToast");
    function hudBtn(label,fn){var b=document.createElement("button");b.textContent=label;
      b.style.cssText="pointer-events:auto;border:0;border-radius:999px;padding:8px 12px;font-weight:800;font-size:13px;background:rgba(15,25,45,.78);color:#fff;cursor:pointer";
      b.onclick=fn;bar.appendChild(b);return b;}

    /* touch controls */
    var touch={left:0,right:0,up:0,down:0,drift:0};
    var pad=document.createElement("div");
    pad.className="glPad";pad.style.cssText="display:flex;justify-content:space-between;gap:10px;padding:10px;background:#10182e";
    function padBtn(label,key){var b=document.createElement("button");b.textContent=label;
      b.style.cssText="flex:1;padding:16px 0;font-size:20px;font-weight:800;border:0;border-radius:12px;background:#1e293b;color:#fff;touch-action:none";
      var on=function(e){e.preventDefault();touch[key]=1;},off=function(e){e.preventDefault();touch[key]=0;};
      b.addEventListener("pointerdown",on);b.addEventListener("pointerup",off);
      b.addEventListener("pointerleave",off);b.addEventListener("pointercancel",off);
      pad.appendChild(b);return b;}
    padBtn("◀","left");padBtn("▼ Brake","down");padBtn("🌀 Drift","drift");padBtn("▲ Drive","up");padBtn("▶","right");
    wrap.appendChild(pad);
    var help=document.createElement("div");
    help.className="glHelp";help.style.cssText="color:#aebedd;font-size:13px;padding:8px 12px;background:#10182e;line-height:1.6";
    help.textContent="🚗 Peaceful exploration — no racing, no timers. WASD / Arrows drive · Space+steer = gentle drift · C camera (third / first / front hood / free orbit, drag in free) · V garage · R back to road · P photo · H headlights · M sound. Discover 📍 named places, collect ⭐ stars, watch for ambient traffic — rain/snow reduces grip!";
    wrap.appendChild(help);

    /* ---------- state ---------- */
    var state={x:0,z:0,heading:0,speed:0,steer:0,dist:0,coins:0,camMode:0,
      timeMode:"auto",dayT:0.38,seasonMode:"auto",seasonFloat:0.2,season:"spring",
      weather:true,sound:false,paused:false,orbit:0,orbitH:7.5,vehicle:startVehicle,selecting:true,
      city:startCity,drift:0,driftChain:0,drifting:false,crashCool:0,gripFactor:1,weatherKind:"clear",
      discovered:{},discoveryCount:0,poiTimer:0};
    var keys={};
    function onKey(down){return function(e){
      if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].indexOf(e.code)>=0)e.preventDefault();
      keys[e.code]=down;
      if(down&&e.code==="KeyC")cycleCamera();
      if(down&&e.code==="KeyV")openVehicleSelect();
      if(down&&e.code==="KeyP")takeScreenshot();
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
      soundBtn.textContent=VEHICLES[state.vehicle].quiet?"🔇 Electric (quiet)":
        state.sound?"🔊 Engine":"🔇 Engine";
      if(state.sound&&VEHICLES[state.vehicle].quiet)showToast("⚡ Electric vehicle — quiet motor, no engine sound.",2600);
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
    var CAM_NAMES=["Third-person","First-person","Front (hood)","Free orbit"];
    var cameraBtn=hudBtn("📷 Camera: Third-person",function(){cycleCamera();});
    function cycleCamera(){state.camMode=(state.camMode+1)%4;
      cameraBtn.textContent="📷 Camera: "+CAM_NAMES[state.camMode];}
    var vehicleBtn=hudBtn("🚗 Garage: "+VEHICLES[state.vehicle].label,function(){openVehicleSelect();});
    var cityBtn=hudBtn("🌆 "+CITY_THEMES[state.city].label,function(){openVehicleSelect();});
    hudBtn("📸 Photo",function(){takeScreenshot();});
    hudBtn("🛣 To road",resetToRoad);

    /* ---------- toast (discoveries / notes) ---------- */
    var toastTimeout=0;
    function showToast(html,ms){
      toastEl.innerHTML=html;toastEl.style.display="block";
      if(toastTimeout)clearTimeout(toastTimeout);
      toastTimeout=setTimeout(function(){toastEl.style.display="none";},ms||3600);}

    /* ---------- start screen: city selection + garage ---------- */
    var pendingCity=state.city,pendingVehicle=state.vehicle;
    var vehicleOverlay=document.createElement("div");
    vehicleOverlay.style.cssText="position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:9px;background:rgba(7,13,28,.72);color:#fff;text-align:center;padding:14px;overflow-y:auto;touch-action:pan-y";
    vehicleOverlay.innerHTML="<div style='font-size:clamp(20px,4.5vw,30px);font-weight:900'>🚗 Open-World Car Exploration</div>"+
      "<div style='font-size:14px;color:#cfe0ff'>Peaceful free-roam driving. Choose a destination and a vehicle — change any time later.</div>"+
      "<div style='font-weight:900;font-size:15px'>🌆 Destination <span style='font-weight:600;color:#aebedd;font-size:12.5px'>(procedural worlds inspired by these places — not real imagery)</span></div>";
    var cityCards=document.createElement("div");
    cityCards.style.cssText="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:96%";
    vehicleOverlay.appendChild(cityCards);
    var cityCardBtns={};
    Object.keys(CITY_THEMES).forEach(function(id){
      var t=CITY_THEMES[id],b=document.createElement("button");
      b.innerHTML="<div style='font-size:24px'>"+t.emoji+"</div><div style='font-weight:900;font-size:14px'>"+t.label+"</div>"+
        "<div style='font-size:11.5px;line-height:1.4;color:#d7e5ff;max-width:150px'>"+t.desc+"</div>";
      b.style.cssText="border:3px solid rgba(255,255,255,.35);border-radius:14px;padding:9px 11px;background:rgba(18,30,55,.92);color:#fff;cursor:pointer;font-family:inherit";
      b.onclick=function(){pendingCity=id;highlightCards();};
      cityCards.appendChild(b);cityCardBtns[id]=b;});
    var garageLabel=document.createElement("div");
    garageLabel.innerHTML="🚗 Garage";
    garageLabel.style.cssText="font-weight:900;font-size:15px";
    vehicleOverlay.appendChild(garageLabel);
    var vehicleCards=document.createElement("div");
    vehicleCards.style.cssText="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:96%";
    vehicleOverlay.appendChild(vehicleCards);
    var vehicleCardBtns={};
    Object.keys(VEHICLES).forEach(function(type){
      var v=VEHICLES[type],b=document.createElement("button");
      b.innerHTML="<div style='font-size:28px'>"+v.emoji+"</div><div style='font-weight:900;font-size:15px'>"+v.label+"</div>"+
        "<div style='font-size:11.5px;line-height:1.4;color:#d7e5ff;max-width:165px'>"+v.desc+"</div>"+
        "<div style='font-size:11.5px;margin-top:4px'>Top "+Math.round(v.maxRoad*3.6)+" km/h · off-road "+Math.round(v.maxOff*3.6)+" km/h</div>";
      b.style.cssText="border:3px solid rgba(255,255,255,.35);border-radius:14px;padding:10px 12px;background:rgba(18,30,55,.92);color:#fff;cursor:pointer;font-family:inherit";
      b.onclick=function(){pendingVehicle=type;highlightCards();};
      vehicleCards.appendChild(b);vehicleCardBtns[type]=b;});
    var startBtn=document.createElement("button");
    startBtn.textContent="▶ Start exploring";
    startBtn.style.cssText="border:0;border-radius:999px;padding:12px 26px;font-weight:900;font-size:16px;background:#22c55e;color:#06280f;cursor:pointer";
    startBtn.onclick=function(){startExploring();};
    vehicleOverlay.appendChild(startBtn);
    var cesiumBtn=document.createElement("button");
    cesiumBtn.textContent="🌐 About real Google 3D / Cesium mode";
    cesiumBtn.style.cssText="border:2px solid rgba(255,255,255,.4);border-radius:999px;padding:8px 16px;font-weight:800;font-size:13px;background:rgba(18,30,55,.9);color:#fff;cursor:pointer";
    cesiumBtn.onclick=function(){loadCesiumMode();};
    vehicleOverlay.appendChild(cesiumBtn);
    var cesiumNote=document.createElement("div");
    cesiumNote.style.cssText="display:none;max-width:640px;font-size:13px;line-height:1.6;color:#d7e5ff;background:rgba(10,20,40,.85);border-radius:12px;padding:12px 16px;text-align:left";
    vehicleOverlay.appendChild(cesiumNote);
    view.appendChild(vehicleOverlay);
    function highlightCards(){
      Object.keys(cityCardBtns).forEach(function(id){
        cityCardBtns[id].style.borderColor=id===pendingCity?"#ffd23f":"rgba(255,255,255,.35)";});
      Object.keys(vehicleCardBtns).forEach(function(t){
        vehicleCardBtns[t].style.borderColor=t===pendingVehicle?"#ffd23f":"rgba(255,255,255,.35)";});}
    function openVehicleSelect(){
      pendingCity=state.city;pendingVehicle=state.vehicle;
      state.selecting=true;vehicleOverlay.style.display="flex";highlightCards();}
    function chooseVehicle(type){
      state.vehicle=type;buildCar(type);
      try{if(window.localStorage)localStorage.setItem("gamingland-worlddrive-vehicle",type);}catch(e){}
      vehicleBtn.textContent="🚗 Garage: "+VEHICLES[type].label;
      soundBtn.textContent=VEHICLES[type].quiet?"🔇 Electric (quiet)":
        state.sound?"🔊 Engine":"🔇 Engine";}
    function applyThemeMaterials(){
      var t=getWorldTheme();
      MAT.building.color.setHex(t.buildingTint);
      MAT.house.color.setHex(t.houseTint);
      setSeason(state.season);}
    function applyCity(id){
      state.city=id;setWorldTheme(id);
      try{if(window.localStorage)localStorage.setItem("gamingland-worlddrive-city",id);}catch(e){}
      cityBtn.textContent="🌆 "+CITY_THEMES[id].label;
      state.x=0;state.z=0;state.heading=0;state.speed=0;state.steer=0;
      while(traffic.length)removeTraffic(traffic[0]);
      Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});chunks={};
      applyThemeMaterials();updateChunks();
      for(var tsp=0;traffic.length<trafficMax&&tsp<trafficMax*4;tsp++)spawnTraffic();
      camera.position.set(-11,heightAt(0,0)+7,-15);}
    function startExploring(){
      if(pendingCity!==state.city)applyCity(pendingCity);
      if(pendingVehicle!==state.vehicle)chooseVehicle(pendingVehicle);
      state.selecting=false;vehicleOverlay.style.display="none";
      showToast("🌆 Welcome to the <b>"+CITY_THEMES[state.city].label+"</b> world — procedural &amp; inspired-by, made for peaceful exploring. 📍 Discover named places as you drive!",4200);
      api.beep&&api.beep(660,0.1);}
    openVehicleSelect();

    /* ---------- real Google 3D / Cesium: modular placeholder, NO key, nothing faked ----------
       To enable later: Sachin creates his own Google Maps Platform API key (Map Tiles API
       enabled, billing on, key restricted to this site's domain), keeps it only in secure /
       restricted config (never hard-coded here), checks Photorealistic 3D Tiles coverage for
       the area, then a CesiumJS viewer + GooglePhotorealistic3DTileset would be loaded in
       loadCesiumMode() below. Until then this only explains — procedural mode needs no key. */
    var CESIUM_CONFIG={googleMapsApiKey:"",cesiumIonToken:""}; /* intentionally empty */
    function loadCesiumMode(){
      var html="🌐 Real Google 3D/Cesium mode would need Sachin's own Google Maps Platform API key in secure config + coverage check — not included, nothing faked; this procedural world needs no key.";
      cesiumNote.innerHTML=html;cesiumNote.style.display="block";
      if(!state.selecting)showToast(html,6000);}

    /* ---------- screenshot ---------- */
    function takeScreenshot(){
      try{
        renderer.render(scene,camera);
        var url=renderer.domElement.toDataURL("image/png");
        var a=document.createElement("a");
        a.href=url;a.download="open-world-car-exploration.png";
        document.body.appendChild(a);a.click();a.remove();
        showToast("📸 Photo saved — open-world-car-exploration.png",3000);
      }catch(e){showToast("📸 Sorry, photo could not be saved on this device.",3000);}}

    /* ---------- discovery of named places ---------- */
    try{var savedDisc=window.localStorage&&JSON.parse(localStorage.getItem("gamingland-worlddrive-discoveries")||"[]");
      if(Array.isArray(savedDisc))savedDisc.forEach(function(id){state.discovered[id]=1;});
      state.discoveryCount=Object.keys(state.discovered).length;}catch(e){}
    function checkDiscoveries(dt){
      state.poiTimer-=dt;if(state.poiTimer>0)return;state.poiTimer=0.5;
      var cellX=Math.floor(state.x/480),cellZ=Math.floor(state.z/480);
      for(var dx=-1;dx<=1;dx++)for(var dz=-1;dz<=1;dz++){
        var poi=poiAtCell(cellX+dx,cellZ+dz);
        var ddx=poi.x-state.x,ddz=poi.z-state.z;
        if(ddx*ddx+ddz*ddz<80*80&&!state.discovered[poi.id]){
          state.discovered[poi.id]=1;
          state.discoveryCount=Object.keys(state.discovered).length;
          try{if(window.localStorage)localStorage.setItem("gamingland-worlddrive-discoveries",
            JSON.stringify(Object.keys(state.discovered)));}catch(e){}
          showToast("📍 <b>Discovered: "+poi.name+"</b><br><span style='font-size:14px'>"+
            CITY_THEMES[state.city].label+" · "+state.discoveryCount+" place"+
            (state.discoveryCount===1?"":"s")+" discovered so far</span>",4600);
          api.beep&&api.beep(1046,0.16);}}}

    /* free-orbit camera drag */
    var orbitDrag=null;
    function orbitDown(e){if(state.camMode===3)orbitDrag={x:e.clientX,y:e.clientY};}
    function orbitMove(e){if(!orbitDrag||state.camMode!==3)return;
      state.orbit-=(e.clientX-orbitDrag.x)*0.008;
      state.orbitH=Math.max(2.5,Math.min(26,state.orbitH+(e.clientY-orbitDrag.y)*0.05));
      orbitDrag={x:e.clientX,y:e.clientY};}
    function orbitUp(){orbitDrag=null;}
    renderer.domElement.addEventListener("pointerdown",orbitDown);
    window.addEventListener("pointermove",orbitMove);
    window.addEventListener("pointerup",orbitUp);
    cleanupFns.push(function(){
      renderer.domElement.removeEventListener("pointerdown",orbitDown);
      window.removeEventListener("pointermove",orbitMove);
      window.removeEventListener("pointerup",orbitUp);});

    /* ---------- AI traffic on the road grid ---------- */
    var TRAFFIC_COLORS=[0x3a86ff,0xffbe0b,0xfb5607,0x8338ec,0x06d6a0,0xf1fa8c,0xe8e8e8,0x118ab2,0xef476f,0x8ac926];
    var traffic=[],trafficMax=quality==="low"?6:quality==="high"?14:10,trafficTimer=0;
    var trafficGlass=new THREE.MeshLambertMaterial({color:0x22344d});
    var trafficWheelMat=new THREE.MeshLambertMaterial({color:0x16181d});
    var trafficHeadMat=new THREE.MeshBasicMaterial({color:0xd8dee6});
    var trafficTailMat=new THREE.MeshBasicMaterial({color:0xd92323});
    var trafficBeamMat=new THREE.MeshBasicMaterial({color:0xffeec2,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
    var trafficWheelGeo=new THREE.CylinderGeometry(0.42,0.42,0.3,10);
    var trafficBeamGeo=new THREE.ConeGeometry(1.7,8,12,1,true);trafficBeamGeo.rotateX(-Math.PI/2);
    function trafficPos(t){
      var heading=t.axis==="v"?(t.dir>0?0:Math.PI):(t.dir>0?Math.PI/2:-Math.PI/2);
      var rx=-Math.cos(heading)*2.6,rz=Math.sin(heading)*2.6;   /* right-hand lane */
      return t.axis==="v"?{x:t.road+rx,z:t.along,heading:heading}
                         :{x:t.along,z:t.road+rz,heading:heading};}
    function buildTrafficMesh(color,tall){
      var g=new THREE.Group(),bodyMat=new THREE.MeshLambertMaterial({color:color});
      function part(geo,mat,x,y,z,sx,sy,sz){var m=new THREE.Mesh(geo,mat);
        m.position.set(x,y,z);if(sx)m.scale.set(sx,sy,sz);m.castShadow=quality==="high";g.add(m);return m;}
      part(GEO.box,bodyMat,0,tall?0.85:0.58,0,1.9,tall?1.0:0.62,4.2);
      part(GEO.box,trafficGlass,0,tall?1.72:1.12,tall?-0.1:-0.25,1.65,tall?0.8:0.55,tall?2.9:2.0);
      var wheels=[];
      [[-0.92,1.45],[0.92,1.45],[-0.92,-1.45],[0.92,-1.45]].forEach(function(p){
        var w=new THREE.Mesh(trafficWheelGeo,trafficWheelMat);
        w.rotation.z=Math.PI/2;w.position.set(p[0],0.42,p[1]);g.add(w);wheels.push(w);});
      [-0.62,0.62].forEach(function(x){
        part(GEO.sphere,trafficHeadMat,x,0.62,2.12,0.17,0.17,0.17);
        part(GEO.box,trafficTailMat,x,0.66,-2.12,0.42,0.15,0.06);});
      var beam=new THREE.Mesh(trafficBeamGeo,trafficBeamMat);
      beam.position.set(0,0.62,6);g.add(beam);
      return{group:g,bodyMat:bodyMat,wheels:wheels};}
    function spawnTraffic(){
      for(var attempt=0;attempt<14;attempt++){
        var axis=Math.random()<0.5?"v":"h",dir=Math.random()<0.5?1:-1;
        var baseRoad=Math.round((axis==="v"?state.x:state.z)/ROAD);
        var road=(baseRoad+Math.floor(Math.random()*5)-2)*ROAD;
        var alongBase=axis==="v"?state.z:state.x;
        var along=alongBase+(Math.random()<0.5?-1:1)*(85+Math.random()*175);
        var t={axis:axis,dir:dir,road:road,along:along,speed:0,
          cruise:9+Math.random()*8,x:0,z:0,heading:0};
        var pos=trafficPos(t);t.x=pos.x;t.z=pos.z;t.heading=pos.heading;
        var pdx=t.x-state.x,pdz=t.z-state.z;
        if(pdx*pdx+pdz*pdz<3600)continue;                       /* never pop in near player */
        var clash=false;
        for(var i=0;i<traffic.length;i++){var o=traffic[i];
          if(o.axis===axis&&o.road===road&&o.dir===dir&&Math.abs(o.along-along)<20)clash=true;}
        if(clash)continue;
        t.speed=t.cruise*0.8;
        var built=buildTrafficMesh(TRAFFIC_COLORS[Math.floor(Math.random()*TRAFFIC_COLORS.length)],Math.random()<0.3);
        t.group=built.group;t.bodyMat=built.bodyMat;t.wheels=built.wheels;
        t.group.position.set(t.x,heightAt(t.x,t.z)+0.05,t.z);
        t.group.rotation.y=t.heading;
        scene.add(t.group);traffic.push(t);return;}}
    function removeTraffic(t){
      scene.remove(t.group);t.bodyMat.dispose();
      traffic.splice(traffic.indexOf(t),1);}
    function updateTraffic(dt){
      trafficTimer-=dt;
      if(trafficTimer<=0){trafficTimer=0.7;
        for(var tsp=0;traffic.length<trafficMax&&tsp<trafficMax*4;tsp++)spawnTraffic();}
      for(var i=traffic.length-1;i>=0;i--){var t=traffic[i];
        var desired=t.cruise;
        /* slow for player ahead in our lane */
        var fx=Math.sin(t.heading),fz=Math.cos(t.heading);
        var relX=state.x-t.x,relZ=state.z-t.z;
        var ahead=relX*fx+relZ*fz,lat=Math.abs(relX*fz-relZ*fx);
        if(ahead>0&&ahead<22&&lat<3.4){
          var playerAlong=state.speed*Math.cos(state.heading-t.heading);
          desired=Math.min(desired,Math.max(0,playerAlong-1));}
        /* slow for traffic ahead, same road & direction */
        for(var j=0;j<traffic.length;j++){var o=traffic[j];if(o===t)continue;
          if(o.axis===t.axis&&o.road===t.road&&o.dir===t.dir){
            var gap=(o.along-t.along)*t.dir;
            if(gap>0&&gap<17)desired=Math.min(desired,Math.max(0,o.speed-0.5));}}
        t.speed+=Math.max(-16*dt,Math.min(6*dt,desired-t.speed));
        t.along+=t.dir*t.speed*dt;
        var pos=trafficPos(t);t.x=pos.x;t.z=pos.z;t.heading=pos.heading;
        var y=heightAt(t.x,t.z);
        var yAhead=heightAt(t.x+fx*3,t.z+fz*3);
        t.group.position.set(t.x,y+0.05,t.z);
        t.group.rotation.set(0,t.heading,0);
        t.group.rotateX(-Math.atan2(yAhead-y,3)*0.8);
        t.wheels.forEach(function(w){w.rotation.x+=t.speed*dt/0.42;});
        var ddx=t.x-state.x,ddz=t.z-state.z;
        if(ddx*ddx+ddz*ddz>360*360){removeTraffic(t);continue;}
        /* bounce off traffic */
        var rr=VEHICLES[state.vehicle].radius+1.7;
        if(ddx*ddx+ddz*ddz<rr*rr){
          var d=Math.sqrt(ddx*ddx+ddz*ddz)||0.01;
          state.x=t.x-ddx/d*rr;state.z=t.z-ddz/d*rr;
          if(state.crashCool<=0){
            state.speed=-state.speed*0.32-t.speed*0.12;
            t.speed*=0.45;state.crashCool=0.9;
            api.beep&&api.beep(170,0.18);}}}}

    /* ---------- skid smoke / dust / splash particles (simple pool) ---------- */
    var P_COUNT=quality==="low"?160:260,pCursor=0;
    var pPos=new Float32Array(P_COUNT*3),pCol=new Float32Array(P_COUNT*3),
        pVel=new Float32Array(P_COUNT*3),pLife=new Float32Array(P_COUNT);
    for(var pi=0;pi<P_COUNT;pi++)pPos[pi*3+1]=-999;
    var pGeo=new THREE.BufferGeometry();
    pGeo.setAttribute("position",new THREE.BufferAttribute(pPos,3));
    pGeo.setAttribute("color",new THREE.BufferAttribute(pCol,3));
    var pMat=new THREE.PointsMaterial({size:0.95,vertexColors:true,transparent:true,opacity:0.5,depthWrite:false});
    var puffPoints=new THREE.Points(pGeo,pMat);puffPoints.frustumCulled=false;scene.add(puffPoints);
    function spawnParticle(x,y,z,vx,vy,vz,life,r,g,b){
      var i=pCursor;pCursor=(pCursor+1)%P_COUNT;
      pPos[i*3]=x;pPos[i*3+1]=y;pPos[i*3+2]=z;
      pVel[i*3]=vx;pVel[i*3+1]=vy;pVel[i*3+2]=vz;
      pCol[i*3]=r;pCol[i*3+1]=g;pCol[i*3+2]=b;pLife[i]=life;}
    function spawnPuffs(kind,count){
      var fx=Math.sin(state.heading),fz=Math.cos(state.heading);
      var rx=-Math.cos(state.heading),rz=Math.sin(state.heading);
      var y=heightAt(state.x,state.z)+0.35;
      var col=kind==="smoke"?[0.88,0.88,0.9]:kind==="splash"?[0.45,0.7,1]:[0.76,0.62,0.42];
      for(var i=0;i<count;i++){
        var side=(i%2?1:-1)*0.9;
        spawnParticle(state.x-fx*1.6+rx*side,y,state.z-fz*1.6+rz*side,
          -fx*state.speed*0.12+(Math.random()-0.5)*2.4,1+Math.random()*1.6,
          -fz*state.speed*0.12+(Math.random()-0.5)*2.4,
          0.55+Math.random()*0.6,col[0],col[1],col[2]);}}
    function updateParticles(dt){
      for(var i=0;i<P_COUNT;i++){
        if(pLife[i]<=0)continue;
        pLife[i]-=dt;
        if(pLife[i]<=0){pPos[i*3+1]=-999;continue;}
        pPos[i*3]+=pVel[i*3]*dt;pPos[i*3+1]+=pVel[i*3+1]*dt;pPos[i*3+2]+=pVel[i*3+2]*dt;
        var drag=Math.max(0,1-1.7*dt);
        pVel[i*3]*=drag;pVel[i*3+2]*=drag;pVel[i*3+1]=pVel[i*3+1]*drag+0.7*dt;}
      pGeo.attributes.position.needsUpdate=true;
      pGeo.attributes.color.needsUpdate=true;}

    /* ---------- chunks ---------- */
    var chunks={},terrainMeshes=[];
    function rng(seed){var s=seed>>>0||1;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
    function chunkKey(cx,cz){return cx+","+cz;}
    function terrainColor(x,z,h,out){
      var p=PALETTES[state.season],b=biomeAt(x,z);
      var g=p.grass;
      if(b==="beach"){var sv=0.94+hash2(Math.floor(x/6),Math.floor(z/6))*0.12;
        var sand=state.season==="winter"?[0.9,0.91,0.9]:isWater(x,z)?[0.52,0.6,0.53]:[0.93,0.82,0.58];
        out[0]=sand[0]*sv;out[1]=sand[1]*sv;out[2]=sand[2]*sv;return;}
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
    function buildLandmark(group,type,x,z){
      var y=heightAt(x,z);
      function part(geo,mat,px,py,pz,sx,sy,sz,ry){var m=new THREE.Mesh(geo,mat);
        m.position.set(px,py,pz);if(sx)m.scale.set(sx,sy,sz);if(ry)m.rotation.y=ry;
        m.castShadow=quality==="high";group.add(m);return m;}
      if(type==="tower"){ /* generic red lattice tower silhouette */
        part(GEO.cone,MAT.lmRed,x,y+17,z,7,34,7);
        part(GEO.box,MAT.lmWhite,x,y+22,z,5.5,3,5.5);
        part(GEO.cyl,MAT.lmRed,x,y+40,z,2.2,14,2.2);return 7;}
      if(type==="torii"){ /* viewpoint gate + platform */
        [-4.2,4.2].forEach(function(o){part(GEO.cyl,MAT.lmRed,x+o,y+4.5,z,9,9,9);});
        part(GEO.box,MAT.lmRed,x,y+9.4,z,12.5,1.1,1.4);
        part(GEO.box,MAT.lmRed,x,y+7.2,z,10,0.8,1.1);
        part(GEO.box,MAT.lmStone,x,y+0.4,z+7,13,0.8,6);return 5.5;}
      if(type==="temple"){ /* pagoda: stacked roofs */
        for(var i=0;i<3;i++){var w=11-i*2.6;
          part(GEO.box,MAT.lmWhite,x,y+2.5+i*5,z,w,5,w);
          part(GEO.cone,MAT.lmDark,x,y+6.4+i*5,z,w*0.82,2.6,w*0.82,Math.PI/4);}
        part(GEO.cyl,MAT.lmGold,x,y+18.5,z,2,5,2);return 7;}
      if(type==="castle"){ /* white keep on stone base */
        part(GEO.box,MAT.lmStone,x,y+3,z,17,6,17);
        part(GEO.box,MAT.lmWhite,x,y+9,z,12,6,12);
        part(GEO.cone,MAT.lmDark,x,y+14,z,9.5,4.5,9.5,Math.PI/4);
        part(GEO.box,MAT.lmWhite,x,y+17.5,z,7.5,4,7.5);
        part(GEO.cone,MAT.lmDark,x,y+21.4,z,6.2,3.6,6.2,Math.PI/4);
        part(GEO.sphere,MAT.lmGold,x,y+23.6,z,0.7,0.7,0.7);return 9;}
      if(type==="spire"){ /* stepped skyscraper */
        part(GEO.box,MAT.building,x,y+19,z,13,38,13);
        part(GEO.box,MAT.building,x,y+45,z,9.5,15,9.5);
        part(GEO.cone,MAT.lmStone,x,y+58,z,4.5,12,4.5);
        part(GEO.cyl,MAT.lmGold,x,y+67,z,1.4,8,1.4);return 8;}
      if(type==="clocktower"){
        part(GEO.box,MAT.lmStone,x,y+15,z,6.5,30,6.5);
        part(GEO.box,MAT.lmWhite,x,y+26,z,5,5,5);
        part(GEO.cone,MAT.lmDark,x,y+35,z,4.6,10,4.6,Math.PI/4);
        part(GEO.sphere,MAT.lmGold,x,y+26,z+3.4,1.7,1.7,0.5);return 5;}
      /* latticetower: four legs, platforms, spire (generic) */
      [[-6,-6],[6,-6],[-6,6],[6,6]].forEach(function(o){
        var leg=part(GEO.box,MAT.lmStone,x+o[0]*0.55,y+13,z+o[1]*0.55,1.5,27,1.5);
        leg.rotation.z=o[0]>0?0.2:-0.2;leg.rotation.x=o[1]>0?-0.2:0.2;});
      part(GEO.box,MAT.lmStone,x,y+13,z,10,1.4,10);
      part(GEO.box,MAT.lmStone,x,y+25,z,6,1.3,6);
      part(GEO.cone,MAT.lmStone,x,y+35,z,3.4,19,3.4);
      part(GEO.cyl,MAT.lmStone,x,y+47,z,1.2,7,1.2);return 8;}
    function buildChunk(cx,cz){
      var group=new THREE.Group(),colliders=[],coins=[],theme=getWorldTheme();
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
      /* beach water patches (simplified: flat translucent cells over the lake bed) */
      for(var gx=0;gx<6;gx++)for(var gz=0;gz<6;gz++){
        var wx2=ox+10+gx*20,wz2=oz+10+gz*20;
        if(isWater(wx2,wz2)&&roadDist(wx2,wz2)>8){
          var wp2=new THREE.Mesh(GEO.plane,MAT.water);
          wp2.scale.set(20.6,1,20.6);wp2.position.set(wx2,-0.55,wz2);group.add(wp2);}}
      /* bridge rails where the road crosses water / a dip + tunnel arches in mountains
         (simplified visuals: segmented rails & rock arches over the existing road) */
      [[0,1],[1,0]].forEach(function(dir){
        for(var d=6;d<ROAD;d+=12){
          var px=dir[0]?ox+d:ox,pz=dir[0]?oz:oz+d,py=heightAt(px,pz);
          var s1x=dir[0]?px:px-16,s1z=dir[0]?pz-16:pz;
          var s2x=dir[0]?px:px+16,s2z=dir[0]?pz+16:pz;
          var overWater=isWater(s1x,s1z)||isWater(s2x,s2z);
          var overDip=heightAt(s1x,s1z)<py-9||heightAt(s2x,s2z)<py-9;
          if(overWater||overDip){
            [-5.3,5.3].forEach(function(off){
              var rx2=dir[0]?px:px+off,rz2=dir[0]?pz+off:pz;
              var rail=new THREE.Mesh(GEO.box,MAT.rail);
              rail.scale.set(dir[0]?12:0.22,0.2,dir[0]?0.22:12);
              rail.position.set(rx2,py+1.05,rz2);group.add(rail);
              var girder=new THREE.Mesh(GEO.box,MAT.bridge);
              girder.scale.set(dir[0]?12:0.45,0.75,dir[0]?0.45:12);
              girder.position.set(rx2,py+0.3,rz2);group.add(girder);
              var post=new THREE.Mesh(GEO.box,MAT.bridge);
              post.scale.set(0.2,1.1,0.2);post.position.set(rx2,py+0.55,rz2);group.add(post);});}
          if(biomeAt(px,pz)==="mountain"&&d%24===6&&
             hash2(cx*31+d+(dir[0]?7:0),cz*17+3)<0.55){
            for(var a=0;a<3;a++){var dd=d+a*7;
              var tx=dir[0]?ox+dd:ox,tz=dir[0]?oz:oz+dd,ty=heightAt(tx,tz);
              var arch=new THREE.Mesh(new THREE.TorusGeometry(6.1,0.6,8,16,Math.PI),MAT.tunnel);
              arch.position.set(tx,ty+0.15,tz);
              if(dir[0])arch.rotation.y=Math.PI/2;
              group.add(arch);
              [-6.1,6.1].forEach(function(off){
                var qx=dir[0]?tx:tx+off,qz=dir[0]?tz+off:tz;
                var pillar=new THREE.Mesh(GEO.box,MAT.tunnel);
                pillar.scale.set(1.1,2.4,1.1);
                pillar.position.set(qx,heightAt(qx,qz)+1.0,qz);group.add(pillar);
                colliders.push({x:qx,z:qz,r:0.85});});}}
        }
      });
      /* objects by biome */
      var rand=rng((cx*73856093)^(cz*19349663)^0x9e3779b9);
      var centerBiome=biomeAt(ox+ROAD/2,oz+ROAD/2);
      var counts={city:26,village:13,mountain:20,countryside:17,beach:11};
      var n=Math.round(counts[centerBiome]*Q.objs);
      for(var k=0;k<n;k++){
        var x=ox+12+rand()*(ROAD-24),z=oz+12+rand()*(ROAD-24);
        if(roadDist(x,z)<11)continue;
        var b=biomeAt(x,z),y=heightAt(x,z),r=rand();
        if(isWater(x,z))continue;
        if(b==="beach"){
          if(r<0.62){ /* leaning palm */
            var ptrunk=new THREE.Mesh(GEO.cyl,MAT.trunk);
            ptrunk.scale.set(1.7,5.4,1.7);ptrunk.rotation.z=0.2;
            ptrunk.position.set(x,y+2.6,z);group.add(ptrunk);
            var fronds=new THREE.Mesh(GEO.cone,MAT.palm);
            fronds.scale.set(3.1,1.25,3.1);fronds.position.set(x+1.05,y+5.6,z);group.add(fronds);
            colliders.push({x:x,z:z,r:0.7});
          }else if(r<0.85){ /* beach umbrella */
            var upole=new THREE.Mesh(GEO.cyl,MAT.pole);upole.scale.y=2.6;
            upole.position.set(x,y+1.3,z);group.add(upole);
            var canopy=new THREE.Mesh(GEO.cone,MAT.umbrella);
            canopy.scale.set(2.3,0.9,2.3);canopy.position.set(x,y+2.9,z);group.add(canopy);
          }
        }else if(b==="city"&&r<0.72){
          var hgt=(14+rand()*38)*theme.buildH,w=(10+rand()*9)*theme.buildW;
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
          var leafMat=((theme.treeType==="sakura"&&rand()<0.72)||
            (state.season==="spring"&&rand()<0.4))?MAT.blossom:MAT.leaf;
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
      /* generic landmark silhouette, rare per chunk, away from roads/water */
      if(hash2(cx*19.7+4,cz*23.3-8)<0.07){
        var lx=ox+30+rand()*60,lz=oz+30+rand()*60;
        if(roadDist(lx,lz)>20&&!isWater(lx,lz))
          colliders.push({x:lx,z:lz,r:buildLandmark(group,theme.landmark,lx,lz)});}
      /* discovery signpost if a named POI sits in this chunk */
      var baseCellX=Math.floor(cx/4),baseCellZ=Math.floor(cz/4);
      for(var pcx=baseCellX-1;pcx<=baseCellX+1;pcx++)
      for(var pcz=baseCellZ-1;pcz<=baseCellZ+1;pcz++){
        var poi=poiAtCell(pcx,pcz);
        if(Math.floor(poi.x/ROAD)===cx&&Math.floor(poi.z/ROAD)===cz){
          var sx2=poi.x+9,sz2=poi.z+9,sy=heightAt(sx2,sz2);
          var spole=new THREE.Mesh(GEO.cyl,MAT.trunk);
          spole.scale.set(2,3.4,2);spole.position.set(sx2,sy+1.7,sz2);group.add(spole);
          var board=new THREE.Mesh(GEO.box,MAT.sign);
          board.scale.set(3.6,1.1,0.18);board.position.set(sx2,sy+3.3,sz2);
          board.rotation.y=0.6;group.add(board);
          var glow=new THREE.Mesh(GEO.sphere,MAT.poiGlow);
          glow.scale.setScalar(0.55);glow.position.set(sx2,sy+4.6,sz2);group.add(glow);
          colliders.push({x:sx2,z:sz2,r:0.7});}}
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
      state.season=s;var p=PALETTES[s],theme=getWorldTheme();
      MAT.leaf.color.setHex(p.tree);
      if(theme.leafTint)MAT.leaf.color.lerp(new THREE.Color(theme.leafTint),0.4);
      MAT.blossom.color.setHex(p.blossom);
      MAT.roof.color.setHex(p.roof);
      if(theme.roofTint)MAT.roof.color.lerp(new THREE.Color(theme.roofTint),0.55);
      MAT.field.color.setRGB(p.field[0],p.field[1],p.field[2]);
      MAT.water.color.setHex(s==="winter"?0xa8c8dc:0x2e7fc2);
      terrainMeshes.forEach(function(t){paintTerrain(t.mesh,t.cx,t.cz);});
    }
    setSeason("spring");applyThemeMaterials();

    /* resize */
    function resize(){
      var w=view.clientWidth||800,h=view.clientHeight||450;
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    resize();window.addEventListener("resize",resize);
    cleanupFns.push(function(){window.removeEventListener("resize",resize);});

    api.setInfo("🚗 Open-World Car Exploration — peaceful free-roam. Pick a city-inspired world + vehicle, discover named places, no racing or timers.");
    api.onPause(function(){state.paused=true;});
    api.onResume(function(){state.paused=false;last=performance.now();});
    api.onRestart(function(){
      state.x=0;state.z=0;state.heading=0;state.speed=0;state.dist=0;state.coins=0;
      state.drift=0;state.driftChain=0;state.crashCool=0;
      while(traffic.length)removeTraffic(traffic[0]);
      Object.keys(chunks).forEach(function(k){disposeChunk(chunks[k]);});chunks={};updateChunks();
      for(var tsp=0;traffic.length<trafficMax&&tsp<trafficMax*4;tsp++)spawnTraffic();});
    updateChunks();
    for(var tsp=0;traffic.length<trafficMax&&tsp<trafficMax*4;tsp++)spawnTraffic();

    var last=performance.now(),raf=0,scoreTick=0;
    var skyDay=new THREE.Color(0x87ceeb),skyNight=new THREE.Color(0x0a1128),
        skyDusk=new THREE.Color(0xff9e5e),tmpC=new THREE.Color();
    function frame(now){
      raf=requestAnimationFrame(frame);
      var dt=Math.min(0.05,(now-last)/1000);last=now;
      if(state.paused||state.selecting){renderer.render(scene,camera);return;}

      /* --- driving (vehicle handling + weather grip + drift) --- */
      var veh=VEHICLES[state.vehicle];
      var snowing=state.weather&&state.season==="winter";
      var raining=state.weather&&state.season!=="winter"&&
        (state.season==="spring"||state.season==="autumn")&&vnoise(state.dist*0.002,7.3)>0.58;
      state.weatherKind=snowing?"snow":raining?"rain":"clear";
      state.gripFactor=weatherGrip(state.weatherKind);
      var up=keys.KeyW||keys.ArrowUp||touch.up,down=keys.KeyS||keys.ArrowDown||touch.down;
      var left=keys.KeyA||keys.ArrowLeft||touch.left,right=keys.KeyD||keys.ArrowRight||touch.right;
      var hand=keys.Space||touch.drift;
      var steerT=(left?1:0)-(right?1:0);
      var offroad=roadDist(state.x,state.z)>6.5;
      var inWater=offroad&&isWater(state.x,state.z);
      var onSand=offroad&&!inWater&&biomeAt(state.x,state.z)==="beach";
      var maxF=inWater?6:offroad?veh.maxOff*(onSand?0.8:1):veh.maxRoad;
      if(snowing)maxF*=0.92;
      var maxR=-11;
      var accel=veh.accel*(offroad?veh.offAccel:1)*(0.55+0.45*state.gripFactor);
      if(up)state.speed+=accel*dt;
      else if(down)state.speed-=(state.speed>0.5?26*(0.6+0.4*state.gripFactor):10)*dt;
      else state.speed-=state.speed*0.55*dt;                 /* drag */
      var drifting=!!hand&&steerT!==0&&Math.abs(state.speed)>12;
      if(hand)state.speed-=state.speed*(drifting?0.55:2.6)*dt; /* handbrake / drift */
      if(offroad)state.speed-=state.speed*veh.offDrag*dt;
      if(inWater)state.speed-=state.speed*1.6*dt;
      state.speed=Math.max(maxR,Math.min(maxF,state.speed));
      state.steer+=(steerT-state.steer)*Math.min(1,dt*veh.steerRate*(0.7+0.3*state.gripFactor));
      state.heading+=state.steer*veh.turn*(drifting?veh.drift:1)*(0.55+0.45*state.gripFactor)*
        dt*1.55*Math.min(1,Math.abs(state.speed)/9)*(state.speed<0?-1:1);
      state.drifting=drifting;
      if(drifting){state.drift+=dt*Math.abs(state.speed)*1.6;state.driftChain+=dt;
        spawnPuffs("smoke",3);}
      else state.driftChain=Math.max(0,state.driftChain-dt*2);
      if(offroad&&!inWater&&Math.abs(state.speed)>9&&Math.random()<0.75)spawnPuffs("dust",2);
      if(inWater&&Math.abs(state.speed)>3)spawnPuffs("splash",3);
      state.crashCool=Math.max(0,state.crashCool-dt);
      var nx=state.x+Math.sin(state.heading)*state.speed*dt;
      var nz=state.z+Math.cos(state.heading)*state.speed*dt;
      /* collisions */
      var ccx=Math.floor(nx/ROAD),ccz=Math.floor(nz/ROAD),hit=false;
      for(var dx=-1;dx<=1&&!hit;dx++)for(var dz=-1;dz<=1&&!hit;dz++){
        var ch=chunks[chunkKey(ccx+dx,ccz+dz)];if(!ch)continue;
        for(var ci=0;ci<ch.colliders.length;ci++){var c=ch.colliders[ci];
          var ddx=nx-c.x,ddz=nz-c.z,rr=c.r+VEHICLES[state.vehicle].radius;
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
      updateTraffic(dt);
      checkDiscoveries(dt);
      updateParticles(dt);
      /* car transform + slope */
      var y=heightAt(state.x,state.z);
      var ahead=heightAt(state.x+Math.sin(state.heading)*3,state.z+Math.cos(state.heading)*3);
      var side=heightAt(state.x+Math.cos(state.heading)*2,state.z-Math.sin(state.heading)*2);
      car.position.set(state.x,y+0.06,state.z);
      car.rotation.set(0,state.heading+(state.drifting?state.steer*0.38:0),0);
      car.rotateX(-Math.atan2(ahead-y,3)*0.8);
      car.rotateZ(Math.atan2(side-y,2)*0.7-state.steer*Math.min(1,Math.abs(state.speed)/30)*VEHICLES[state.vehicle].roll*1.4);
      car.userData.wheels.forEach(function(w){
        w.mesh.rotation.x+=state.speed*dt/(car.userData.wheelR||0.42);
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
      trafficHeadMat.color.setHex(night>0.4?0xfff2b0:0xd8dee6);
      trafficBeamMat.opacity=night>0.4?0.15:0;

      /* weather particles (kind/grip already worked out in driving) */
      weather.visible=snowing||raining;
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
      if(car.userData.cabin)car.userData.cabin.visible=state.camMode!==1;
      if(state.camMode===0){ /* third-person chase */
        desired=new THREE.Vector3(
          state.x-Math.sin(state.heading)*13.5,y+6.2,state.z-Math.cos(state.heading)*13.5);
        camera.position.lerp(desired,Math.min(1,dt*3.4));
      }else if(state.camMode===1){ /* first-person, driver seat (cabin hidden) */
        var fv=VEHICLES[state.vehicle];
        var frx=-Math.cos(state.heading),frz=Math.sin(state.heading);
        camera.position.set(
          state.x+Math.sin(state.heading)*(fv.cabinZ+0.55)+frx*0.45,y+fv.cabinY+0.32,
          state.z+Math.cos(state.heading)*(fv.cabinZ+0.55)+frz*0.45);
        camTarget.set(state.x+Math.sin(state.heading)*36,
          y+fv.cabinY-0.5+(ahead-y)*2.2,state.z+Math.cos(state.heading)*36);
      }else if(state.camMode===2){ /* front / hood (bonnet) view */
        var cv=VEHICLES[state.vehicle];
        camera.position.set(
          state.x+Math.sin(state.heading)*cv.camForward,y+cv.camH,
          state.z+Math.cos(state.heading)*cv.camForward);
        camTarget.set(state.x+Math.sin(state.heading)*36,
          y+cv.camH-1.1+(ahead-y)*2.2,state.z+Math.cos(state.heading)*36);
      }else{ /* free orbit (drag to look around) */
        if(!orbitDrag)state.orbit+=dt*0.12;
        desired=new THREE.Vector3(state.x+Math.sin(state.orbit)*17,y+state.orbitH,state.z+Math.cos(state.orbit)*17);
        camera.position.lerp(desired,Math.min(1,dt*3.2));
      }
      if(state.camMode!==1&&state.camMode!==2){
        var camGround=heightAt(camera.position.x,camera.position.z)+1.6;
        if(camera.position.y<camGround)camera.position.y=camGround;}
      camera.lookAt(camTarget);

      /* engine sound */
      if(audio&&audio.gain){
        audio.gain.gain.value=(state.sound&&!VEHICLES[state.vehicle].quiet)?
          0.018+Math.abs(state.speed)*0.0011:0;
        audio.osc.frequency.value=52+Math.abs(state.speed)*4.4;}

      /* HUD */
      var kmh=Math.round(Math.abs(state.speed)*3.6);
      speedEl.innerHTML=kmh+"<span style='font-size:15px'> km/h</span>";
      var clockH=Math.floor(state.dayT*24),clockM=Math.floor((state.dayT*24-clockH)*60);
      var biomeName={city:"🏙 City",village:"🏡 Village",mountain:"⛰ Mountains",countryside:"🌳 Countryside",beach:"🏖 Beach"}[biomeAt(state.x,state.z)];
      var seasonName={spring:"🌸 Spring",summer:"☀️ Summer",autumn:"🍂 Autumn",winter:"❄️ Winter"}[state.season];
      var extra="<br>📍 Discoveries "+state.discoveryCount+" · "+CITY_THEMES[state.city].label;
      if(state.weatherKind==="rain")extra+="<br>🌧 Wet road — grip reduced, brake early!";
      if(state.weatherKind==="snow")extra+="<br>❄️ Snowy road — grip much reduced!";
      if(state.drifting)extra+="<br>🌀 Drifting! +"+Math.floor(state.drift)+" drift pts";
      else if(state.drift>0)extra+="<br>🌀 Drift pts "+Math.floor(state.drift);
      infoEl.innerHTML=biomeName+" · "+seasonName+"<br>🕐 "+
        ("0"+clockH).slice(-2)+":"+("0"+clockM).slice(-2)+
        " · 🛣 "+(state.dist/1000).toFixed(2)+" km · ⭐ "+state.coins+extra;
      if(++scoreTick%20===0)api.setScore(Math.floor(state.dist/10)+state.coins*50+
        Math.floor(state.drift)+state.discoveryCount*250);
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
        g.fillStyle={city:"#7d8aa0",village:"#c9b458",mountain:"#9aa3ad",countryside:"#3f7d46",beach:"#e8d28a"}[b];
        g.fillRect(S/2+gx*36*scale-8,S/2+gz*36*scale-8,16,16);}
      /* roads */
      g.strokeStyle="#e8e4d2";g.lineWidth=3;
      var offX=((state.x%ROAD)+ROAD)%ROAD,offZ=((state.z%ROAD)+ROAD)%ROAD;
      for(var i=-1;i<=1;i++){
        g.beginPath();g.moveTo(S/2+(i*ROAD-offX)*scale,0);g.lineTo(S/2+(i*ROAD-offX)*scale,S);g.stroke();
        g.beginPath();g.moveTo(0,S/2+(i*ROAD-offZ)*scale);g.lineTo(S,S/2+(i*ROAD-offZ)*scale);g.stroke();}
      /* traffic dots */
      g.fillStyle="#ffe27a";
      traffic.forEach(function(t){
        var tx=S/2+(t.x-state.x)*scale,tz=S/2+(t.z-state.z)*scale;
        if(tx>2&&tx<S-2&&tz>2&&tz<S-2){g.beginPath();g.arc(tx,tz,2.4,0,7);g.fill();}});
      /* named places nearby (gold dots; hollow once discovered) */
      var mmCellX=Math.floor(state.x/480),mmCellZ=Math.floor(state.z/480);
      for(var mdx=-1;mdx<=1;mdx++)for(var mdz=-1;mdz<=1;mdz++){
        var mpoi=poiAtCell(mmCellX+mdx,mmCellZ+mdz);
        var mx=S/2+(mpoi.x-state.x)*scale,mz=S/2+(mpoi.z-state.z)*scale;
        if(mx>4&&mx<S-4&&mz>4&&mz<S-4){
          g.strokeStyle="#ffd23f";g.fillStyle="#ffd23f";g.lineWidth=2;
          g.beginPath();g.arc(mx,mz,4,0,7);
          if(state.discovered[mpoi.id])g.stroke();else g.fill();}}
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
      while(traffic.length)removeTraffic(traffic[0]);
      if(toastTimeout)clearTimeout(toastTimeout);
      trafficWheelGeo.dispose();trafficBeamGeo.dispose();
      trafficGlass.dispose();trafficWheelMat.dispose();trafficHeadMat.dispose();
      trafficTailMat.dispose();trafficBeamMat.dispose();
      pGeo.dispose();pMat.dispose();wGeo.dispose();wMat.dispose();
      starGeo.dispose();starMat.dispose();winTex.dispose();
      car.traverse(function(o){if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();});
      renderer.dispose();
      if(renderer.domElement.parentNode)renderer.domElement.parentNode.removeChild(renderer.domElement);
    });
  }
  return function(){destroyed=true;cleanupFns.forEach(function(f){try{f();}catch(e){}});};
};
})();
