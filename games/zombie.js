window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES['zombie']=function(el,api){
  var diff=api.difficulty||'normal';
  var zombieHp=diff==='easy'?2:diff==='hard'?4:3;
  var zombieSpeed=diff==='easy'?0.85:diff==='hard'?1.45:1.12;
  var waveSize=diff==='easy'?6:diff==='hard'?12:9;
  el.innerHTML='';
  var wrap=document.createElement('div');
  wrap.style.cssText='width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
  var canvas=document.createElement('canvas');canvas.width=720;canvas.height=480;
  canvas.style.cssText='width:100%;height:auto;display:block;border-radius:14px;background:#1a2e1a;box-shadow:0 8px 30px rgba(0,0,0,.45)';
  wrap.appendChild(canvas);
  var controls=document.createElement('div');
  controls.style.cssText='display:flex;gap:8px;margin-top:10px';
  function btn(label,bg){var b=document.createElement('button');b.textContent=label;b.style.cssText='flex:1;padding:16px 0;font-size:19px;font-weight:800;border:0;border-radius:12px;background:'+(bg||'#1e293b')+';color:#fff;cursor:pointer;touch-action:none';controls.appendChild(b);return b;}
  var bL=btn('◀'),bU=btn('▲'),bD=btn('▼'),bR=btn('▶'),bF=btn('🔫 FIRE','#7f1d1d');
  wrap.appendChild(controls);el.appendChild(wrap);
  var ctx=canvas.getContext('2d'),W=720,H=480;
  var raf=0,paused=false,over=false,last=0,frame=0,keys={},touch={};
  var player,zombies,bullets,particles,pickups,obstacles,score,wave,toSpawn,spawnT,kills,banner,bannerT,mouse;
  function reset(){
    player={x:W/2,y:H/2,r:18,hp:100,maxHp:100,face:0,cool:0,invuln:0,ammo:999,rapid:0,walk:0};
    zombies=[];bullets=[];particles=[];pickups=[];score=0;wave=0;kills=0;frame=0;over=false;bannerT=0;
    mouse={x:W/2+120,y:H/2,down:false,active:false};
    obstacles=[{x:130,y:110,r:30},{x:590,y:105,r:34},{x:145,y:380,r:34},{x:585,y:385,r:30},{x:360,y:88,r:24},{x:360,y:405,r:24}];
    api.setScore(0);
    api.setInfo('🧟 '+(api.names&&api.names[0]||'Survivor')+' — WASD/Arrows move • Mouse aim + click / SPACE shoot (auto-aim on touch FIRE)');
    nextWave();
  }
  function nextWave(){
    wave++;toSpawn=waveSize+(wave-1)*4;spawnT=30;
    banner='WAVE '+wave;bannerT=110;api.beep(196,0.18);
    setTimeout(function(){api.beep(147,0.22);},150);
    api.setInfo('🧟 Wave '+wave+' — '+toSpawn+' zombies incoming. Survive!');
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function blood(x,y,color,n){for(var i=0;i<(n||12);i++){var a=api.rand(0,6.28),v=api.rand(0.5,3.4);
    particles.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:api.rand(14,34),color:color});}}
  function spawnZombie(){
    var side=Math.floor(api.rand(0,4)),x,y;
    if(side===0){x=api.rand(30,W-30);y=-30;}else if(side===1){x=api.rand(30,W-30);y=H+30;}
    else if(side===2){x=-30;y=api.rand(40,H-40);}else{x=W+30;y=api.rand(40,H-40);}
    var brute=Math.random()<Math.min(0.08+wave*0.02,0.28);
    var fast=!brute&&Math.random()<0.25;
    zombies.push({x:x,y:y,r:brute?27:fast?14:18,
      hp:brute?zombieHp*4:fast?Math.max(1,zombieHp-1):zombieHp,
      maxHp:brute?zombieHp*4:fast?Math.max(1,zombieHp-1):zombieHp,
      speed:(zombieSpeed+wave*0.07)*(brute?0.55:fast?1.65:api.rand(0.85,1.15)),
      type:brute?'brute':fast?'runner':'walker',wob:api.rand(0,6.28),hitCool:0,flash:0});
  }
  function nearestZombie(){
    var best=null,bd=1e9;
    zombies.forEach(function(z){var d=Math.hypot(z.x-player.x,z.y-player.y);if(d<bd){bd=d;best=z;}});
    return best;
  }
  function shoot(){
    if(player.cool>0)return;
    var tx,ty;
    if(mouse.active&&!touch.fire){tx=mouse.x;ty=mouse.y;}
    else{var z=nearestZombie();if(!z)return;tx=z.x;ty=z.y;}
    var a=Math.atan2(ty-player.y,tx-player.x);player.face=a;
    bullets.push({x:player.x+Math.cos(a)*24,y:player.y+Math.sin(a)*24,vx:Math.cos(a)*11,vy:Math.sin(a)*11});
    if(player.rapid>0){bullets.push({x:player.x+Math.cos(a+0.09)*24,y:player.y+Math.sin(a+0.09)*24,vx:Math.cos(a+0.09)*11,vy:Math.sin(a+0.09)*11});}
    player.cool=player.rapid>0?8:14;api.beep(210,0.05);
    blood(player.x+Math.cos(a)*30,player.y+Math.sin(a)*30,'#fde047',3);
  }
  function collideObstacles(o){
    obstacles.forEach(function(ob){var dx=o.x-ob.x,dy=o.y-ob.y,d=Math.hypot(dx,dy),min=o.r+ob.r-6;
      if(d>0&&d<min){o.x=ob.x+dx/d*min;o.y=ob.y+dy/d*min;}});
  }
  function hurt(dmg){
    if(player.invuln>0)return;
    player.hp-=dmg;player.invuln=28;api.beep(95,0.18);blood(player.x,player.y,'#ef4444',10);
    if(player.hp<=0){player.hp=0;gameOver();}
  }
  function update(dt){
    frame++;
    if(bannerT>0)bannerT-=dt;
    if(player.cool>0)player.cool-=dt;
    if(player.invuln>0)player.invuln-=dt;
    if(player.rapid>0)player.rapid-=dt;
    var dx=0,dy=0;
    if(keys.ArrowLeft||keys.KeyA||touch.left)dx-=1;
    if(keys.ArrowRight||keys.KeyD||touch.right)dx+=1;
    if(keys.ArrowUp||keys.KeyW||touch.up)dy-=1;
    if(keys.ArrowDown||keys.KeyS||touch.down)dy+=1;
    if(dx||dy){var len=Math.hypot(dx,dy),sp=3.9;
      player.x+=dx/len*sp*dt;player.y+=dy/len*sp*dt;player.walk+=0.3*dt;
      if(!mouse.active)player.face=Math.atan2(dy,dx);}
    player.x=Math.max(22,Math.min(W-22,player.x));
    player.y=Math.max(48,Math.min(H-22,player.y));
    collideObstacles(player);
    if(mouse.active)player.face=Math.atan2(mouse.y-player.y,mouse.x-player.x);
    if(keys.Space||keys.KeyF||mouse.down||touch.fire)shoot();
    if(toSpawn>0){spawnT-=dt;
      if(spawnT<=0){spawnZombie();toSpawn--;spawnT=Math.max(22,68-wave*5);}}
    else if(zombies.length===0&&!over){
      score+=250+wave*50;api.setScore(score);
      player.hp=Math.min(player.maxHp,player.hp+18);
      api.setInfo('✅ Wave '+wave+' cleared! +'+(250+wave*50)+' pts, +18 HP');
      nextWave();
    }
    bullets=bullets.filter(function(b){b.x+=b.vx*dt;b.y+=b.vy*dt;
      for(var i=0;i<obstacles.length;i++){if(Math.hypot(b.x-obstacles[i].x,b.y-obstacles[i].y)<obstacles[i].r-4)return false;}
      return b.x>-20&&b.x<W+20&&b.y>-20&&b.y<H+20;});
    for(var i=zombies.length-1;i>=0;i--){var z=zombies[i];z.wob+=0.09*dt;
      if(z.flash>0)z.flash-=dt;if(z.hitCool>0)z.hitCool-=dt;
      var a=Math.atan2(player.y-z.y,player.x-z.x);
      z.x+=Math.cos(a)*z.speed*dt+Math.cos(z.wob)*0.35*dt;
      z.y+=Math.sin(a)*z.speed*dt+Math.sin(z.wob)*0.35*dt;
      collideObstacles(z);
      // separation
      zombies.forEach(function(o){if(o!==z){var d=Math.hypot(z.x-o.x,z.y-o.y);
        if(d>0&&d<z.r+o.r){z.x+=(z.x-o.x)/d*0.7*dt;z.y+=(z.y-o.y)/d*0.7*dt;}}});
      if(Math.hypot(z.x-player.x,z.y-player.y)<z.r+player.r-4&&z.hitCool<=0){
        hurt(z.type==='brute'?20:11);z.hitCool=45;
        player.x+=Math.cos(a)*16;player.y+=Math.sin(a)*16;
      }
      for(var j=bullets.length-1;j>=0;j--){var b=bullets[j];
        if(Math.hypot(b.x-z.x,b.y-z.y)<z.r+4){bullets.splice(j,1);z.hp--;z.flash=6;
          blood(z.x,z.y,'#65a30d',8);api.beep(320,0.04);
          z.x+=b.vx*0.55;z.y+=b.vy*0.55;
          if(z.hp<=0){kills++;var pts=z.type==='brute'?200:z.type==='runner'?80:50;
            score+=pts;api.setScore(score);blood(z.x,z.y,'#84cc16',26);api.beep(130,0.16);
            if(Math.random()<0.13)pickups.push({x:z.x,y:z.y,type:Math.random()<0.55?'medkit':'rapid',t:0});
            zombies.splice(i,1);}
          break;}
      }
    }
    pickups=pickups.filter(function(p){p.t+=dt;
      if(Math.hypot(p.x-player.x,p.y-player.y)<34){
        if(p.type==='medkit'){player.hp=Math.min(player.maxHp,player.hp+35);api.setInfo('🩹 Medkit +35 HP');}
        else{player.rapid=620;api.setInfo('⚡ Rapid fire for 10 seconds!');}
        api.beep(1046,0.12);blood(p.x,p.y,'#fde047',12);return false;}
      return p.t<720;});
    particles=particles.filter(function(p){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=0.94;p.vy*=0.94;return(p.life-=dt)>0;});
  }
  function drawZombie(z){
    ctx.save();ctx.translate(z.x,z.y);
    var a=Math.atan2(player.y-z.y,player.x-z.x);ctx.rotate(a);
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,6,z.r,z.r*0.45,0,0,7);ctx.fill();
    var sway=Math.sin(z.wob*2)*4;
    // arms reaching forward
    ctx.strokeStyle=z.flash>0?'#fff':'#4d7c0f';ctx.lineWidth=z.type==='brute'?11:8;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(4,-z.r*0.55);ctx.lineTo(z.r+11,-z.r*0.55+sway);ctx.stroke();
    ctx.beginPath();ctx.moveTo(4,z.r*0.55);ctx.lineTo(z.r+11,z.r*0.55-sway);ctx.stroke();
    // body
    ctx.fillStyle=z.flash>0?'#ffffff':z.type==='brute'?'#3f6212':z.type==='runner'?'#65a30d':'#4d7c0f';
    ctx.beginPath();ctx.arc(0,0,z.r,0,7);ctx.fill();
    ctx.fillStyle=z.type==='brute'?'#365314':'#3f6212';
    ctx.beginPath();ctx.arc(-3,0,z.r*0.68,0,7);ctx.fill();
    // head
    ctx.fillStyle=z.flash>0?'#fff':'#a3b18a';ctx.beginPath();ctx.arc(z.r*0.42,0,z.r*0.52,0,7);ctx.fill();
    ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(z.r*0.62,-z.r*0.2,2.8,0,7);ctx.arc(z.r*0.62,z.r*0.2,2.8,0,7);ctx.fill();
    ctx.fillStyle='#450a0a';ctx.fillRect(z.r*0.72,-3,5,6);
    ctx.restore();
    if(z.hp<z.maxHp){ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(z.x-18,z.y-z.r-13,36,5);
      ctx.fillStyle='#84cc16';ctx.fillRect(z.x-18,z.y-z.r-13,36*z.hp/z.maxHp,5);}
  }
  function drawPlayer(){
    if(player.invuln>0&&Math.floor(frame/4)%2===0&&player.hp>0)return;
    ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.face);
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,7,20,8,0,0,7);ctx.fill();
    var step=Math.sin(player.walk)*6;
    ctx.fillStyle='#1e3a8a';ctx.beginPath();ctx.arc(-6,-9+step*0.4,7,0,7);ctx.arc(-6,9-step*0.4,7,0,7);ctx.fill();
    ctx.fillStyle='#b45309';ctx.beginPath();ctx.arc(0,0,17,0,7);ctx.fill();
    ctx.fillStyle='#92400e';ctx.beginPath();ctx.arc(-4,0,12,0,7);ctx.fill();
    // gun
    ctx.fillStyle='#111827';ctx.fillRect(10,-3,27,6);ctx.fillRect(30,-2,8,4);
    ctx.strokeStyle='#f2c79b';ctx.lineWidth=7;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(4,-10);ctx.lineTo(18,-2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(4,10);ctx.lineTo(15,3);ctx.stroke();
    // head + cap
    ctx.fillStyle='#f2c79b';ctx.beginPath();ctx.arc(3,0,10.5,0,7);ctx.fill();
    ctx.fillStyle='#166534';ctx.beginPath();ctx.arc(1,0,10.5,Math.PI*0.55,Math.PI*1.55);ctx.fill();ctx.fillRect(6,-8,12,5);
    ctx.restore();
  }
  function draw(){
    var g=ctx.createRadialGradient(W/2,H/2,80,W/2,H/2,520);
    g.addColorStop(0,'#2d4a22');g.addColorStop(0.65,'#1c3318');g.addColorStop(1,'#0b1a0e');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // ground patches + fence
    for(var i=0;i<26;i++){var gx=(i*173)%W,gy=(i*97)%H;
      ctx.fillStyle=i%2?'rgba(101,163,13,.13)':'rgba(0,0,0,.16)';
      ctx.beginPath();ctx.ellipse(gx,gy,42,16,i,0,7);ctx.fill();}
    ctx.strokeStyle='#57534e';ctx.lineWidth=5;ctx.strokeRect(8,40,W-16,H-48);
    ctx.fillStyle='#78716c';for(var fx=14;fx<W;fx+=46){ctx.fillRect(fx,34,7,14);ctx.fillRect(fx,H-14,7,14);}
    // moon + fog
    ctx.fillStyle='#fef9c3';ctx.beginPath();ctx.arc(672,66,22,0,7);ctx.fill();
    ctx.fillStyle='rgba(226,232,240,.07)';
    for(var f=0;f<5;f++){ctx.beginPath();ctx.ellipse(((frame*0.35+f*190)%(W+240))-120,90+f*85,150,24,0,0,7);ctx.fill();}
    // gravestone obstacles
    obstacles.forEach(function(ob){
      ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(ob.x,ob.y+ob.r*0.75,ob.r,9,0,0,7);ctx.fill();
      ctx.fillStyle='#6b7280';roundRect(ob.x-ob.r*0.62,ob.y-ob.r,ob.r*1.24,ob.r*1.7,ob.r*0.55);ctx.fill();
      ctx.fillStyle='#9ca3af';roundRect(ob.x-ob.r*0.45,ob.y-ob.r*0.85,ob.r*0.9,ob.r*1.35,ob.r*0.4);ctx.fill();
      ctx.fillStyle='#4b5563';ctx.font='bold '+Math.round(ob.r*0.55)+'px Georgia,serif';ctx.textAlign='center';
      ctx.fillText('RIP',ob.x,ob.y+2);
      ctx.fillStyle='#65a30d';ctx.beginPath();ctx.arc(ob.x-ob.r*0.5,ob.y+ob.r*0.62,7,0,7);ctx.arc(ob.x+ob.r*0.45,ob.y+ob.r*0.66,6,0,7);ctx.fill();
    });
    pickups.forEach(function(p){var bob=Math.sin(frame*0.14+p.x)*3;
      ctx.save();ctx.translate(p.x,p.y+bob);
      ctx.fillStyle='rgba(253,224,71,.28)';ctx.beginPath();ctx.arc(0,0,21+Math.sin(frame*0.2)*3,0,7);ctx.fill();
      if(p.type==='medkit'){ctx.fillStyle='#fff';roundRect(-14,-11,28,22,5);ctx.fill();
        ctx.fillStyle='#dc2626';ctx.fillRect(-3,-8,6,16);ctx.fillRect(-8,-3,16,6);}
      else{ctx.font='26px system-ui';ctx.textAlign='center';ctx.fillText('⚡',0,9);}
      ctx.restore();});
    bullets.forEach(function(b){ctx.strokeStyle='#fde047';ctx.lineWidth=3.4;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(b.x-b.vx*1.1,b.y-b.vy*1.1);ctx.lineTo(b.x,b.y);ctx.stroke();});
    zombies.forEach(drawZombie);
    drawPlayer();
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life/32);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.3,0,7);ctx.fill();ctx.globalAlpha=1;});
    // crosshair
    if(mouse.active&&!over){ctx.strokeStyle='rgba(248,113,113,.95)';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(mouse.x,mouse.y,11,0,7);ctx.stroke();
      ctx.beginPath();ctx.moveTo(mouse.x-17,mouse.y);ctx.lineTo(mouse.x-5,mouse.y);
      ctx.moveTo(mouse.x+5,mouse.y);ctx.lineTo(mouse.x+17,mouse.y);
      ctx.moveTo(mouse.x,mouse.y-17);ctx.lineTo(mouse.x,mouse.y-5);
      ctx.moveTo(mouse.x,mouse.y+5);ctx.lineTo(mouse.x,mouse.y+17);ctx.stroke();}
    // HUD
    ctx.fillStyle='rgba(5,20,8,.86)';roundRect(10,6,700,32,10);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 16px system-ui';ctx.textAlign='left';
    ctx.fillText('⭐ '+score+'   🧟 Wave '+wave+'   Kills '+kills+'   Left '+(zombies.length+toSpawn),20,27);
    // hp bar
    ctx.fillStyle='#450a0a';roundRect(470,14,170,15,7);ctx.fill();
    ctx.fillStyle=player.hp>45?'#22c55e':player.hp>22?'#f59e0b':'#ef4444';
    if(player.hp>1){roundRect(470,14,170*player.hp/player.maxHp,15,7);ctx.fill();}
    ctx.fillStyle='#fff';ctx.font='bold 12px system-ui';ctx.textAlign='center';
    ctx.fillText('HP '+Math.ceil(player.hp),555,26);
    ctx.textAlign='right';ctx.font='bold 15px system-ui';ctx.fillText(player.rapid>0?'⚡':'',700,27);
    if(player.hp<=28&&!over){ctx.fillStyle='rgba(220,38,38,'+(0.10+Math.sin(frame*0.18)*0.06)+')';ctx.fillRect(0,0,W,H);}
    if(bannerT>0){ctx.fillStyle='rgba(5,20,8,.5)';ctx.fillRect(0,196,W,86);
      ctx.fillStyle='#a3e635';ctx.font='900 50px system-ui';ctx.textAlign='center';ctx.fillText(banner,W/2,252);}
    if(paused)overlay('⏸ PAUSED','Press Resume — the horde waits');
    if(over)overlay('🧟 YOU FELL','Wave '+wave+' • '+kills+' kills • Score '+score);
  }
  function overlay(t,s){ctx.fillStyle='rgba(2,10,4,.68)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='900 44px system-ui';ctx.textAlign='center';ctx.fillText(t,W/2,H/2-8);ctx.font='18px system-ui';ctx.fillText(s,W/2,H/2+28);}
  function gameOver(){if(over)return;over=true;api.setScore(score);blood(player.x,player.y,'#ef4444',42);draw();api.beep(80,0.55);
    api.end(score,'🧟 You survived to Wave '+wave+', defeated '+kills+' zombies, score '+score+'.');}
  function loop(ts){if(paused||over)return;var dt=Math.min(2.2,(ts-last)/16.7||1);last=ts;update(dt);if(!over)draw();raf=requestAnimationFrame(loop);}
  function startLoop(){cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);}
  var kd=function(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code)>=0)e.preventDefault();keys[e.code]=true;};
  var ku=function(e){keys[e.code]=false;};
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  function bind(b,key){var on=function(e){e.preventDefault();touch[key]=true;b.style.filter='brightness(1.65)';};
    var off=function(e){e.preventDefault();touch[key]=false;b.style.filter='';};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
    return function(){b.removeEventListener('pointerdown',on);b.removeEventListener('pointerup',off);b.removeEventListener('pointerleave',off);b.removeEventListener('pointercancel',off);};}
  var unbinds=[bind(bL,'left'),bind(bR,'right'),bind(bU,'up'),bind(bD,'down'),bind(bF,'fire')];
  function setMouse(e){var r=canvas.getBoundingClientRect();
    mouse.x=(e.clientX-r.left)*(W/r.width);mouse.y=(e.clientY-r.top)*(H/r.height);mouse.active=true;}
  function pd(e){setMouse(e);mouse.down=true;}
  function pm(e){setMouse(e);}
  function pu(){mouse.down=false;}
  canvas.addEventListener('pointerdown',pd);canvas.addEventListener('pointermove',pm);window.addEventListener('pointerup',pu);
  if(api.onPause)api.onPause(function(){paused=true;cancelAnimationFrame(raf);draw();});
  if(api.onResume)api.onResume(function(){if(over)return;paused=false;startLoop();});
  if(api.onRestart)api.onRestart(function(){paused=false;reset();draw();startLoop();});
  reset();draw();startLoop();
  return function cleanup(){cancelAnimationFrame(raf);paused=true;over=true;
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);window.removeEventListener('pointerup',pu);
    canvas.removeEventListener('pointerdown',pd);canvas.removeEventListener('pointermove',pm);
    unbinds.forEach(function(f){f();});el.innerHTML='';};
};
