window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES['highway']=function(el,api){
  var diff=api.difficulty||'normal';
  var baseSpeed=diff==='easy'?3.2:diff==='hard'?6:4.6;
  var spawnRate=diff==='easy'?95:diff==='hard'?48:68;
  el.innerHTML='';
  var wrap=document.createElement('div');
  wrap.style.cssText='width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
  var canvas=document.createElement('canvas');canvas.width=720;canvas.height=480;
  canvas.style.cssText='width:100%;height:auto;display:block;border-radius:14px;background:#87ceeb;box-shadow:0 8px 30px rgba(0,0,0,.35)';
  wrap.appendChild(canvas);
  var controls=document.createElement('div');
  controls.style.cssText='display:flex;gap:10px;justify-content:space-between;margin-top:10px';
  function btn(label){var b=document.createElement('button');b.textContent=label;b.style.cssText='flex:1;padding:16px 0;font-size:22px;font-weight:800;border:0;border-radius:12px;background:#1e293b;color:#fff;cursor:pointer;touch-action:none';controls.appendChild(b);return b;}
  var bL=btn('◀ Left'),bB=btn('▼ Brake'),bU=btn('▲ Boost'),bR=btn('Right ▶');
  wrap.appendChild(controls);el.appendChild(wrap);
  var ctx=canvas.getContext('2d');
  var W=720,H=480,raf=0,paused=false,over=false,last=0,frame=0;
  var keys={},touch={};
  var player,enemies,coins,score,speed,roadOff,dist,lives,invuln;
  function reset(){
    player={x:W/2,y:H-95,w:46,h:78,vx:0};
    enemies=[];coins=[];score=0;speed=baseSpeed;roadOff=0;dist=0;lives=3;invuln=0;frame=0;over=false;
    api.setScore(0);api.setInfo('🏎️ '+(api.names&&api.names[0]||'Player')+' — ←→ / A D steer • ↑ boost • ↓ brake • Dodge traffic, grab coins!');
  }
  function laneX(l){return 210+l*100;} // lanes 0,1,2 centers approx 210,310? adjust below
  // road from x=180 to 540, 3 lanes centers 240,360,480
  function laneCenter(l){return 240+l*120;}
  function spawn(){
    var lane=Math.min(2,Math.floor(api.rand(0,3)));
    var colors=['#ef4444','#f59e0b','#8b5cf6','#06b6d4','#ec4899','#64748b'];
    enemies.push({x:laneCenter(lane),y:-90,w:46,h:78,lane:lane,speed:api.rand(1.2,2.6),color:colors[Math.min(colors.length-1,Math.floor(api.rand(0,colors.length)))]});
    if(Math.random()<0.55)coins.push({x:laneCenter(Math.min(2,Math.floor(api.rand(0,3)))),y:-40,r:13,spin:0});
  }
  function drawCar(x,y,w,h,color,isPlayer){
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(0,h/2-2,w/2,10,0,0,7);ctx.fill();
    ctx.fillStyle='#111827';
    [[-w/2,-h/3],[w/2-10,-h/3],[-w/2,h/3-14],[w/2-10,h/3-14]].forEach(function(p){ctx.fillRect(p[0],p[1],10,18);});
    ctx.fillStyle=color;roundRect(-w/2+4,-h/2,w-8,h,12);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.9)';roundRect(-w/2+10,-h/2+16,w-20,22,6);ctx.fill();
    ctx.fillStyle='#0f172a';roundRect(-w/2+10,-8,w-20,26,6);ctx.fill();
    ctx.fillStyle=isPlayer?'#fde68a':'#fecaca';
    ctx.beginPath();ctx.arc(-w/4,isPlayer?-h/2+6:h/2-6,5,0,7);ctx.arc(w/4,isPlayer?-h/2+6:h/2-6,5,0,7);ctx.fill();
    if(isPlayer){ctx.fillStyle='#fff';ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.fillText('★',0,28);}
    ctx.restore();
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function update(dt){
    frame++;dist+=speed*dt*0.06;score=Math.floor(dist*2)+coinsCollected*25;
    speed=Math.min(baseSpeed+dist/900,baseSpeed+5.5);
    var boost=(keys.ArrowUp||keys.KeyW||touch.up)?2.2:0;
    var brake=(keys.ArrowDown||keys.KeyS||touch.down)?-2.4:0;
    var curSpeed=Math.max(1.6,speed+boost+brake);
    roadOff=(roadOff+curSpeed*dt*3)%80;
    var steer=0;
    if(keys.ArrowLeft||keys.KeyA||touch.left)steer-=1;
    if(keys.ArrowRight||keys.KeyD||touch.right)steer+=1;
    player.x+=steer*6.2*dt;player.x=Math.max(208,Math.min(512,player.x));
    if(frame%Math.max(28,Math.floor(spawnRate-dist/140))===0)spawn();
    for(var i=enemies.length-1;i>=0;i--){var e=enemies[i];e.y+=(curSpeed-e.speed+2)*dt*2.2;
      if(e.y>H+90){enemies.splice(i,1);score+=10;continue;}
      if(invuln<=0&&Math.abs(e.x-player.x)<42&&Math.abs(e.y-player.y)<70){
        lives--;invuln=110;api.beep(120,0.25);enemies.splice(i,1);
        api.setInfo('💥 Crash! Lives left: '+lives);
        if(lives<=0)return gameOver();
      }
    }
    for(var j=coins.length-1;j>=0;j--){var c=coins[j];c.y+=curSpeed*dt*2.2;c.spin+=0.15;
      if(c.y>H+30){coins.splice(j,1);continue;}
      if(Math.hypot(c.x-player.x,c.y-player.y)<48){coins.splice(j,1);coinsCollected++;api.beep(880,0.08);setTimeout(function(){api.beep(1320,0.08);},60);}
    }
    if(invuln>0)invuln--;
    api.setScore(score);
  }
  var coinsCollected=0;
  function draw(){
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#7dd3fc');g.addColorStop(0.35,'#bbf7d0');g.addColorStop(1,'#22c55e');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // distant hills + trees
    ctx.fillStyle='#86efac';ctx.beginPath();ctx.ellipse(90,70,180,55,0,0,7);ctx.ellipse(650,60,190,60,0,0,7);ctx.fill();
    for(var t=0;t<10;t++){var ty=((t*97+roadOff*3)%(H+60))-30;drawTree(70+(t%2)*55,ty);drawTree(600+(t%2)*55,ty+30);}
    // road
    ctx.fillStyle='#334155';ctx.fillRect(180,0,360,H);
    ctx.fillStyle='#f8fafc';ctx.fillRect(180,0,7,H);ctx.fillRect(533,0,7,H);
    ctx.fillStyle='#ef4444';for(var s=-1;s<8;s++){ctx.fillRect(168,s*80+roadOff,12,38);ctx.fillRect(540,s*80+roadOff,12,38);}
    ctx.fillStyle='#fde68a';
    [300,420].forEach(function(x){for(var y=-80;y<H;y+=80)ctx.fillRect(x-4,y+roadOff,8,42);});
    coins.forEach(function(c){ctx.save();ctx.translate(c.x,c.y);ctx.scale(Math.abs(Math.cos(c.spin))*0.7+0.3,1);
      ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,0,c.r,0,7);ctx.fill();ctx.strokeStyle='#a16207';ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle='#713f12';ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('$',0,1);ctx.restore();});
    enemies.forEach(function(e){drawCar(e.x,e.y,e.w,e.h,e.color,false);});
    if(!(invuln>0&&Math.floor(frame/5)%2===0))drawCar(player.x,player.y,player.w,player.h,'#2563eb',true);
    // HUD
    ctx.fillStyle='rgba(15,23,42,.78)';roundRect(12,12,230,62,12);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 20px system-ui';ctx.textAlign='left';ctx.fillText('Score '+score,24,38);
    ctx.font='15px system-ui';ctx.fillText('Speed '+Math.round(speed*18)+' km/h  '+'❤️'.repeat(Math.max(0,lives)),24,62);
    ctx.fillStyle='rgba(15,23,42,.78)';roundRect(500,12,208,42,12);ctx.fill();
    ctx.fillStyle='#fde68a';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText('🪙 '+coinsCollected+'   '+Math.floor(dist)+' m',604,39);
    if(paused)overlay('⏸ PAUSED','Press Resume to keep driving');
    if(over)overlay('💥 CRASHED OUT','Final score: '+score);
  }
  function drawTree(x,y){ctx.fillStyle='#92400e';ctx.fillRect(x-4,y,8,20);ctx.fillStyle='#15803d';ctx.beginPath();ctx.arc(x,y-8,20,0,7);ctx.arc(x-14,y+4,14,0,7);ctx.arc(x+14,y+4,14,0,7);ctx.fill();}
  function overlay(t,s){ctx.fillStyle='rgba(2,6,23,.62)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='900 44px system-ui';ctx.textAlign='center';ctx.fillText(t,W/2,H/2-8);ctx.font='18px system-ui';ctx.fillText(s,W/2,H/2+28);}
  function gameOver(){over=true;api.beep(90,0.5);api.setScore(score);api.end(score,'🏁 You drove '+Math.floor(dist)+' m and collected '+coinsCollected+' coins. Score '+score+'!');draw();}
  function loop(ts){
    if(paused||over)return;
    var dt=Math.min(2.2,(ts-last)/16.7||1);last=ts;
    update(dt);if(!over)draw();
    raf=requestAnimationFrame(loop);
  }
  function startLoop(){cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);}
  function onKey(down){return function(e){
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code)>=0)e.preventDefault();
    keys[e.code]=down;
  };}
  var kd=onKey(true),ku=onKey(false);
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  function bind(b,key){
    var on=function(e){e.preventDefault();touch[key]=true;b.style.background='#2563eb';};
    var off=function(e){e.preventDefault();touch[key]=false;b.style.background='#1e293b';};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
    return function(){b.removeEventListener('pointerdown',on);b.removeEventListener('pointerup',off);b.removeEventListener('pointerleave',off);b.removeEventListener('pointercancel',off);};
  }
  var unbinds=[bind(bL,'left'),bind(bR,'right'),bind(bU,'up'),bind(bB,'down')];
  // swipe / drag steering on canvas
  var dragX=null;
  function pd(e){dragX=e.clientX;}
  function pm(e){if(dragX===null)return;var r=canvas.getBoundingClientRect();player.x+=(e.clientX-dragX)*(W/r.width);player.x=Math.max(208,Math.min(512,player.x));dragX=e.clientX;}
  function pu(){dragX=null;}
  canvas.addEventListener('pointerdown',pd);canvas.addEventListener('pointermove',pm);window.addEventListener('pointerup',pu);
  if(api.onPause)api.onPause(function(){paused=true;cancelAnimationFrame(raf);draw();});
  if(api.onResume)api.onResume(function(){if(over)return;paused=false;startLoop();});
  if(api.onRestart)api.onRestart(function(){coinsCollected=0;paused=false;reset();draw();startLoop();});
  reset();draw();startLoop();api.beep(660,0.08);
  return function cleanup(){
    cancelAnimationFrame(raf);paused=true;over=true;
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);window.removeEventListener('pointerup',pu);
    canvas.removeEventListener('pointerdown',pd);canvas.removeEventListener('pointermove',pm);
    unbinds.forEach(function(f){f();});el.innerHTML='';
  };
};
