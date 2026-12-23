window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES['space']=function(el,api){
  var diff=api.difficulty||'normal';
  var enemyHp=diff==='easy'?1:diff==='hard'?3:2;
  var spawnBase=diff==='easy'?78:diff==='hard'?38:56;
  var enemySpeed=diff==='easy'?1.1:diff==='hard'?2.1:1.55;
  el.innerHTML='';
  var wrap=document.createElement('div');
  wrap.style.cssText='width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
  var canvas=document.createElement('canvas');canvas.width=720;canvas.height=480;
  canvas.style.cssText='width:100%;height:auto;display:block;border-radius:14px;background:#020617;box-shadow:0 8px 30px rgba(0,0,0,.45)';
  wrap.appendChild(canvas);
  var controls=document.createElement('div');
  controls.style.cssText='display:flex;gap:10px;margin-top:10px';
  function btn(label,bg){var b=document.createElement('button');b.textContent=label;b.style.cssText='flex:1;padding:16px 0;font-size:20px;font-weight:800;border:0;border-radius:12px;background:'+(bg||'#1e293b')+';color:#fff;cursor:pointer;touch-action:none';controls.appendChild(b);return b;}
  var bL=btn('◀'),bU=btn('▲'),bD=btn('▼'),bR=btn('▶'),bF=btn('🔥 FIRE','#b91c1c');
  wrap.appendChild(controls);el.appendChild(wrap);
  var ctx=canvas.getContext('2d'),W=720,H=480;
  var raf=0,paused=false,over=false,last=0,frame=0,keys={},touch={};
  var player,bullets,ebullets,enemies,particles,stars,score,wave,lives,shield,rapid;
  function reset(){
    player={x:W/2,y:H-70,r:20,cool:0,invuln:0};
    bullets=[];ebullets=[];enemies=[];particles=[];score=0;wave=1;lives=3;shield=0;rapid=0;frame=0;over=false;
    stars=[];for(var i=0;i<110;i++)stars.push({x:api.rand(0,W),y:api.rand(0,H),s:api.rand(0.4,2.2),v:api.rand(0.4,2)});
    api.setScore(0);api.setInfo('🚀 '+(api.names&&api.names[0]||'Pilot')+' — Arrows/WASD move • SPACE fire • Survive the waves!');
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function explode(x,y,color,n){for(var i=0;i<(n||18);i++){var a=api.rand(0,6.28),v=api.rand(0.6,4);particles.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:api.rand(18,42),color:color});}}
  function spawn(){
    var kind=Math.random();
    var type=kind<0.62?'drone':kind<0.88?'weaver':'tank';
    enemies.push({x:api.rand(40,W-40),y:-35,r:type==='tank'?30:20,type:type,
      hp:type==='tank'?enemyHp+4:type==='weaver'?enemyHp:Math.max(1,enemyHp-1),
      maxHp:type==='tank'?enemyHp+4:type==='weaver'?enemyHp:Math.max(1,enemyHp-1),
      t:api.rand(0,6.28),shoot:api.rand(70,170),vx:api.rand(-0.6,0.6)});
  }
  function hurt(){
    if(player.invuln>0)return;
    if(shield>0){shield=0;player.invuln=70;api.beep(520,0.15);api.setInfo('🛡️ Shield absorbed the hit!');explode(player.x,player.y,'#38bdf8',14);return;}
    lives--;player.invuln=110;api.beep(110,0.35);explode(player.x,player.y,'#f97316',28);
    api.setInfo('💥 Hit! Lives left: '+lives);
    if(lives<=0)gameOver();
  }
  function update(dt){
    frame++;
    if(frame%900===0){wave++;api.beep(740,0.12);api.setInfo('🌊 Wave '+wave+' — they are getting faster!');}
    stars.forEach(function(s){s.y+=s.v*dt*(1+wave*0.08);if(s.y>H){s.y=0;s.x=api.rand(0,W);}});
    var sp=5.2;
    if(keys.ArrowLeft||keys.KeyA||touch.left)player.x-=sp*dt;
    if(keys.ArrowRight||keys.KeyD||touch.right)player.x+=sp*dt;
    if(keys.ArrowUp||keys.KeyW||touch.up)player.y-=sp*dt;
    if(keys.ArrowDown||keys.KeyS||touch.down)player.y+=sp*dt;
    player.x=Math.max(24,Math.min(W-24,player.x));player.y=Math.max(90,Math.min(H-28,player.y));
    if(player.cool>0)player.cool-=dt;if(player.invuln>0)player.invuln-=dt;
    if(rapid>0)rapid-=dt;
    if((keys.Space||keys.KeyF||touch.fire)&&player.cool<=0){
      bullets.push({x:player.x-11,y:player.y-18,vy:-10});bullets.push({x:player.x+11,y:player.y-18,vy:-10});
      if(rapid>0)bullets.push({x:player.x,y:player.y-26,vy:-11});
      player.cool=rapid>0?7:13;api.beep(920,0.045);
    }
    var interval=Math.max(20,spawnBase-wave*4);
    if(frame%interval===0)spawn();
    // power-up drops handled as special enemies occasionally via particles check below
    bullets=bullets.filter(function(b){b.y+=b.vy*dt;return b.y>-20;});
    ebullets=ebullets.filter(function(b){b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(Math.hypot(b.x-player.x,b.y-player.y)<20){hurt();return false;}
      return b.y<H+20&&b.x>-20&&b.x<W+20;});
    for(var i=enemies.length-1;i>=0;i--){var e=enemies[i];e.t+=0.05*dt;
      var vy=(enemySpeed+wave*0.14)*(e.type==='tank'?0.55:1);
      e.y+=vy*dt;e.x+=(e.type==='weaver'?Math.sin(e.t)*2.4:e.vx)*dt;
      e.x=Math.max(28,Math.min(W-28,e.x));
      e.shoot-=dt;
      if(e.shoot<=0&&e.y>10){var a=Math.atan2(player.y-e.y,player.x-e.x);
        ebullets.push({x:e.x,y:e.y+e.r,vx:Math.cos(a)*3.2,vy:Math.sin(a)*3.2});
        e.shoot=api.rand(110,220)-Math.min(50,wave*5);api.beep(300,0.05);}
      if(e.y>H+45){enemies.splice(i,1);hurt();continue;}
      if(Math.hypot(e.x-player.x,e.y-player.y)<e.r+18){explode(e.x,e.y,'#facc15',20);enemies.splice(i,1);hurt();continue;}
      for(var j=bullets.length-1;j>=0;j--){var b=bullets[j];
        if(Math.hypot(b.x-e.x,b.y-e.y)<e.r+5){bullets.splice(j,1);e.hp--;explode(b.x,b.y,'#fde68a',5);
          if(e.hp<=0){score+=e.type==='tank'?150:e.type==='weaver'?80:50;api.setScore(score);
            explode(e.x,e.y,e.type==='tank'?'#c084fc':'#fb7185',24);api.beep(180,0.14);
            if(Math.random()<0.10){if(Math.random()<0.5){shield=1;api.setInfo('🛡️ Shield online!');}else{rapid=520;api.setInfo('⚡ Rapid fire!');}api.beep(1180,0.12);}
            enemies.splice(i,1);}break;}
      }
    }
    particles=particles.filter(function(p){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=0.03*dt;return --p.life>0;});
    score+=dt*0.08;api.setScore(Math.floor(score));
  }
  function drawShip(x,y){
    ctx.save();ctx.translate(x,y);
    if(shield>0){ctx.strokeStyle='rgba(56,189,248,.85)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,32+Math.sin(frame*0.15)*3,0,7);ctx.stroke();}
    var flame=14+Math.sin(frame*0.7)*6;
    ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(-8,18);ctx.lineTo(0,18+flame);ctx.lineTo(8,18);ctx.closePath();ctx.fill();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.moveTo(-4,18);ctx.lineTo(0,18+flame*0.55);ctx.lineTo(4,18);ctx.closePath();ctx.fill();
    ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.moveTo(0,-28);ctx.lineTo(10,8);ctx.lineTo(26,22);ctx.lineTo(10,18);ctx.lineTo(-10,18);ctx.lineTo(-26,22);ctx.lineTo(-10,8);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e0f2fe';ctx.beginPath();ctx.ellipse(0,-8,7,13,0,0,7);ctx.fill();
    ctx.fillStyle='#ef4444';ctx.fillRect(-14,12,5,9);ctx.fillRect(9,12,5,9);
    ctx.restore();
  }
  function drawEnemy(e){
    ctx.save();ctx.translate(e.x,e.y);
    if(e.type==='tank'){
      ctx.fillStyle='#7e22ce';roundRect(-30,-20,60,42,10);ctx.fill();
      ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(0,0,17,0,7);ctx.fill();
      ctx.fillStyle='#1e1b4b';ctx.beginPath();ctx.arc(-7,-2,4,0,7);ctx.arc(7,-2,4,0,7);ctx.fill();
      ctx.fillStyle='#e9d5ff';ctx.fillRect(-34,14,10,16);ctx.fillRect(24,14,10,16);
    }else{
      ctx.fillStyle=e.type==='weaver'?'#e11d48':'#f59e0b';
      ctx.beginPath();ctx.ellipse(0,0,e.r,e.r*0.62,0,0,7);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.ellipse(0,-7,11,8,0,0,7);ctx.fill();
      ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(-5,-7,3,0,7);ctx.arc(5,-7,3,0,7);ctx.fill();
      ctx.fillStyle='#fde68a';[-14,0,14].forEach(function(x){ctx.beginPath();ctx.arc(x,7,3.5,0,7);ctx.fill();});
    }
    ctx.restore();
    if(e.hp<e.maxHp){ctx.fillStyle='rgba(255,255,255,.25)';ctx.fillRect(e.x-20,e.y-e.r-12,40,5);
      ctx.fillStyle='#4ade80';ctx.fillRect(e.x-20,e.y-e.r-12,40*e.hp/e.maxHp,5);}
  }
  function draw(){
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#020617');g.addColorStop(0.6,'#172554');g.addColorStop(1,'#312e81');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(147,51,234,.16)';ctx.beginPath();ctx.ellipse(130,100,170,60,0.4,0,7);ctx.fill();
    ctx.fillStyle='rgba(14,165,233,.14)';ctx.beginPath();ctx.ellipse(610,360,190,70,-0.3,0,7);ctx.fill();
    stars.forEach(function(s){ctx.fillStyle='rgba(255,255,255,'+(0.35+s.s*0.3)+')';ctx.beginPath();ctx.arc(s.x,s.y,s.s,0,7);ctx.fill();});
    ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(652,58,24,0,7);ctx.fill();
    ctx.fillStyle='#172554';ctx.beginPath();ctx.arc(642,50,20,0,7);ctx.fill();
    bullets.forEach(function(b){ctx.fillStyle='#fde047';roundRect(b.x-3,b.y-11,6,16,3);ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(b.x-1,b.y-9,2,10);});
    ebullets.forEach(function(b){ctx.fillStyle='#fb7185';ctx.beginPath();ctx.arc(b.x,b.y,6,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.x,b.y,2.5,0,7);ctx.fill();});
    enemies.forEach(drawEnemy);
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life/38);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.4,0,7);ctx.fill();ctx.globalAlpha=1;});
    if(!(player.invuln>0&&Math.floor(frame/5)%2===0))drawShip(player.x,player.y);
    ctx.fillStyle='rgba(2,6,23,.8)';roundRect(12,12,300,58,12);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 20px system-ui';ctx.textAlign='left';
    ctx.fillText('Score '+Math.floor(score)+'   Wave '+wave,24,38);
    ctx.font='15px system-ui';ctx.fillText('❤️'.repeat(Math.max(0,lives))+(shield?'  🛡️':'')+(rapid>0?'  ⚡ Rapid':'')+'  Enemies: '+enemies.length,24,61);
    if(paused)overlay('⏸ PAUSED','Press Resume to return to battle');
    if(over)overlay('💥 SHIP DOWN','Wave '+wave+' • Score '+Math.floor(score));
  }
  function overlay(t,s){ctx.fillStyle='rgba(2,6,23,.66)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='900 44px system-ui';ctx.textAlign='center';ctx.fillText(t,W/2,H/2-8);ctx.font='18px system-ui';ctx.fillText(s,W/2,H/2+28);}
  function gameOver(){if(over)return;over=true;score=Math.floor(score);api.setScore(score);explode(player.x,player.y,'#f97316',45);draw();api.end(score,'🚀 You reached Wave '+wave+' with '+score+' points. The galaxy thanks you!');}
  function loop(ts){if(paused||over)return;var dt=Math.min(2.2,(ts-last)/16.7||1);last=ts;update(dt);if(!over)draw();raf=requestAnimationFrame(loop);}
  function startLoop(){cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);}
  var kd=function(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code)>=0)e.preventDefault();keys[e.code]=true;};
  var ku=function(e){keys[e.code]=false;};
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  function bind(b,key,bg){var on=function(e){e.preventDefault();touch[key]=true;b.style.filter='brightness(1.7)';};
    var off=function(e){e.preventDefault();touch[key]=false;b.style.filter='';};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
    return function(){b.removeEventListener('pointerdown',on);b.removeEventListener('pointerup',off);b.removeEventListener('pointerleave',off);b.removeEventListener('pointercancel',off);};}
  var unbinds=[bind(bL,'left'),bind(bR,'right'),bind(bU,'up'),bind(bD,'down'),bind(bF,'fire')];
  var dragging=false;
  function pd(e){dragging=true;move(e);}
  function move(e){if(!dragging)return;var r=canvas.getBoundingClientRect();
    player.x=(e.clientX-r.left)*(W/r.width);player.y=(e.clientY-r.top)*(H/r.height)-34;touch.fire=true;}
  function pu(){dragging=false;touch.fire=false;}
  canvas.addEventListener('pointerdown',pd);canvas.addEventListener('pointermove',move);window.addEventListener('pointerup',pu);
  if(api.onPause)api.onPause(function(){paused=true;cancelAnimationFrame(raf);draw();});
  if(api.onResume)api.onResume(function(){if(over)return;paused=false;startLoop();});
  if(api.onRestart)api.onRestart(function(){paused=false;reset();draw();startLoop();});
  reset();draw();startLoop();api.beep(520,0.08);
  return function cleanup(){cancelAnimationFrame(raf);paused=true;over=true;
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);window.removeEventListener('pointerup',pu);
    canvas.removeEventListener('pointerdown',pd);canvas.removeEventListener('pointermove',move);
    unbinds.forEach(function(f){f();});el.innerHTML='';};
};
