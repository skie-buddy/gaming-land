window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES['treasure']=function(el,api){
  var diff=api.difficulty||'normal';
  var startLives=diff==='easy'?5:diff==='hard'?3:4;
  var trapBase=diff==='easy'?7:diff==='hard'?16:11;
  var timeBase=diff==='easy'?95:diff==='hard'?60:78;
  el.innerHTML='';
  var wrap=document.createElement('div');
  wrap.style.cssText='width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
  var canvas=document.createElement('canvas');canvas.width=720;canvas.height=480;
  canvas.style.cssText='width:100%;height:auto;display:block;border-radius:14px;background:#14532d;box-shadow:0 8px 30px rgba(0,0,0,.4)';
  wrap.appendChild(canvas);
  var controls=document.createElement('div');
  controls.style.cssText='display:flex;gap:10px;justify-content:center;margin-top:10px';
  function btn(label){var b=document.createElement('button');b.textContent=label;b.style.cssText='flex:1;max-width:130px;padding:16px 0;font-size:22px;font-weight:800;border:0;border-radius:12px;background:#365314;color:#fff;cursor:pointer;touch-action:none';controls.appendChild(b);return b;}
  var bL=btn('◀'),bU=btn('▲'),bD=btn('▼'),bR=btn('▶');
  wrap.appendChild(controls);el.appendChild(wrap);
  var ctx=canvas.getContext('2d'),W=720,H=480;
  var COLS=15,ROWS=10,TILE=44,OX=30,OY=36;
  var raf=0,paused=false,over=false,last=0,frame=0,keys={};
  var level,score,lives,keysHeld,gems,totalGems,timeLeft,player,walls,traps,items,door,particles,banner,bannerT,moveCool,invuln;
  function key(x,y){return x+','+y;}
  function genLevel(){
    walls={};traps={};items=[];particles=[];keysHeld=0;gems=0;invuln=0;moveCool=0;
    player={x:1,y:1,px:1,py:1,face:1,step:0};
    door={x:COLS-2,y:ROWS-2};
    // border walls
    for(var x=0;x<COLS;x++){walls[key(x,0)]=1;walls[key(x,ROWS-1)]=1;}
    for(var y=0;y<ROWS;y++){walls[key(0,y)]=1;walls[key(COLS-1,y)]=1;}
    // random inner walls, keep start/door areas clear, guarantee-ish openness
    var wallCount=18+level*3;
    var tries=0,placed=0;
    while(placed<wallCount&&tries<500){tries++;
      var wx=Math.floor(api.rand(1,COLS-1)),wy=Math.floor(api.rand(1,ROWS-1));
      if((wx<=2&&wy<=2)||(wx>=COLS-4&&wy>=ROWS-4))continue;
      if(walls[key(wx,wy)])continue;
      walls[key(wx,wy)]=1;placed++;
    }
    function freeCell(){
      for(var t=0;t<600;t++){
        var cx=Math.floor(api.rand(1,COLS-1)),cy=Math.floor(api.rand(1,ROWS-1));
        if(walls[key(cx,cy)]||traps[key(cx,cy)])continue;
        if(cx===player.x&&cy===player.y)continue;
        if(cx===door.x&&cy===door.y)continue;
        if(items.some(function(i){return i.x===cx&&i.y===cy;}))continue;
        return{x:cx,y:cy};
      }return{x:2,y:2};
    }
    // ensure a path exists start->key->door; if not, carve an L corridor
    function reachable(sx,sy,tx,ty){
      var seen={},q=[[sx,sy]];seen[key(sx,sy)]=1;
      while(q.length){var c=q.shift();if(c[0]===tx&&c[1]===ty)return true;
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){var nx=c[0]+d[0],ny=c[1]+d[1];
          if(nx<0||ny<0||nx>=COLS||ny>=ROWS||seen[key(nx,ny)]||walls[key(nx,ny)])return;
          seen[key(nx,ny)]=1;q.push([nx,ny]);});}
      return false;
    }
    function carve(sx,sy,tx,ty){
      var x=sx,y=sy;
      while(x!==tx){delete walls[key(x,y)];x+=tx>x?1:-1;}
      while(y!==ty){delete walls[key(x,y)];y+=ty>y?1:-1;}
      delete walls[key(tx,ty)];
    }
    var keyCell=freeCell();
    if(!reachable(player.x,player.y,keyCell.x,keyCell.y))carve(player.x,player.y,keyCell.x,keyCell.y);
    if(!reachable(keyCell.x,keyCell.y,door.x,door.y))carve(keyCell.x,keyCell.y,door.x,door.y);
    items.push({x:keyCell.x,y:keyCell.y,type:'key'});
    totalGems=5+level;
    for(var g=0;g<totalGems;g++){var gc=freeCell();items.push({x:gc.x,y:gc.y,type:'gem',hue:Math.min(3,Math.floor(api.rand(0,4)))});}
    for(var c=0;c<4;c++){var cc=freeCell();items.push({x:cc.x,y:cc.y,type:'coin'});}
    if(level%2===0){var hc=freeCell();items.push({x:hc.x,y:hc.y,type:'heart'});}
    var trapCount=trapBase+level*2;
    for(var tr=0;tr<trapCount;tr++){var tc=freeCell();traps[key(tc.x,tc.y)]=Math.random()<0.5?'spikes':'pit';}
    timeLeft=Math.max(38,timeBase-level*4)*60;
    banner='LEVEL '+level;bannerT=95;
    api.setInfo('🗺️ Level '+level+' — Find the 🗝️ key, collect gems, avoid traps, reach the door! Arrows/WASD or tap a tile.');
  }
  function reset(){
    level=1;score=0;lives=startLives;frame=0;over=false;
    api.setScore(0);genLevel();
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function sparkle(x,y,color){for(var i=0;i<12;i++)particles.push({x:OX+x*TILE+22,y:OY+y*TILE+22,vx:api.rand(-2,2),vy:api.rand(-2.6,0.4),life:api.rand(14,30),color:color});}
  function move(dx,dy){
    if(over||paused||moveCool>0)return;
    var nx=player.x+dx,ny=player.y+dy;
    if(dx)player.face=dx;
    if(walls[key(nx,ny)]){api.beep(140,0.06);moveCool=7;return;}
    player.x=nx;player.y=ny;player.step++;moveCool=8;api.beep(330,0.03);
    // items
    for(var i=items.length-1;i>=0;i--){var it=items[i];
      if(it.x===nx&&it.y===ny){
        items.splice(i,1);
        if(it.type==='key'){keysHeld++;score+=200;api.beep(784,0.1);setTimeout(function(){api.beep(1046,0.12);},80);
          api.setInfo('🗝️ Key found! Now reach the golden door (bottom-right).');sparkle(nx,ny,'#facc15');}
        else if(it.type==='gem'){gems++;score+=100;api.beep(1175,0.09);sparkle(nx,ny,'#67e8f9');}
        else if(it.type==='coin'){score+=40;api.beep(988,0.07);sparkle(nx,ny,'#fde047');}
        else if(it.type==='heart'){lives=Math.min(6,lives+1);score+=50;api.beep(659,0.12);api.setInfo('❤️ Extra life! Lives: '+lives);sparkle(nx,ny,'#fb7185');}
        api.setScore(score);
      }
    }
    if(traps[key(nx,ny)]&&invuln<=0){
      lives--;invuln=90;score=Math.max(0,score-60);api.setScore(score);api.beep(95,0.3);
      sparkle(nx,ny,'#ef4444');
      api.setInfo(traps[key(nx,ny)]==='spikes'?'🌵 Ouch, spikes! Lives left: '+lives:'🕳️ You fell in a pit! Lives left: '+lives);
      if(lives<=0)return gameOver('The traps of Level '+level+' got you!');
    }
    if(nx===door.x&&ny===door.y){
      if(keysHeld>0){
        var bonus=Math.floor(timeLeft/60)*5+gems*20;
        score+=300+bonus;api.setScore(score);api.beep(659,0.12);
        setTimeout(function(){api.beep(880,0.12);},110);setTimeout(function(){api.beep(1318,0.18);},230);
        level++;
        if(level>6)return gameOver(null,true);
        genLevel();
        api.setInfo('🎉 Level clear! Bonus +'+(300+bonus)+' — Welcome to Level '+level+'!');
      }else{
        api.beep(196,0.16);api.setInfo('🔒 Locked! Find the golden key first.');
        player.x-=dx;player.y-=dy;
      }
    }
  }
  function update(dt){
    frame++;
    if(bannerT>0)bannerT-=dt;
    if(moveCool>0)moveCool-=dt;
    if(invuln>0)invuln-=dt;
    // smooth render position
    player.px+=(player.x-player.px)*Math.min(1,0.32*dt);
    player.py+=(player.y-player.py)*Math.min(1,0.32*dt);
    if(keys.ArrowLeft||keys.KeyA)move(-1,0);
    else if(keys.ArrowRight||keys.KeyD)move(1,0);
    else if(keys.ArrowUp||keys.KeyW)move(0,-1);
    else if(keys.ArrowDown||keys.KeyS)move(0,1);
    timeLeft-=dt;
    if(timeLeft<=0){lives--;api.beep(90,0.4);
      if(lives<=0)return gameOver('Time ran out on Level '+level+'!');
      api.setInfo('⏰ Time up! Lives left: '+lives+' — level restarted.');
      genLevel();
    }
    particles=particles.filter(function(p){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=0.08*dt;return(p.life-=dt)>0;});
  }
  function tileXY(x,y){return[OX+x*TILE,OY+y*TILE];}
  function draw(){
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#166534');g.addColorStop(1,'#052e16');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // floor checker
    for(var x=0;x<COLS;x++)for(var y=0;y<ROWS;y++){
      var p=tileXY(x,y);
      ctx.fillStyle=(x+y)%2?'#bbf7d0':'#86efac';
      if(x===0||y===0||x===COLS-1||y===ROWS-1)ctx.fillStyle='#14532d';
      ctx.fillRect(p[0],p[1],TILE,TILE);
      if(!walls[key(x,y)]&&(x*7+y*13)%9===0){ctx.fillStyle='rgba(21,128,61,.5)';
        ctx.beginPath();ctx.arc(p[0]+12,p[1]+32,3,0,7);ctx.arc(p[0]+30,p[1]+14,2.4,0,7);ctx.fill();}
    }
    // traps
    Object.keys(traps).forEach(function(k){var parts=k.split(','),tx=+parts[0],ty=+parts[1],p=tileXY(tx,ty);
      if(traps[k]==='pit'){ctx.fillStyle='#1c1917';ctx.beginPath();ctx.ellipse(p[0]+22,p[1]+24,17,12,0,0,7);ctx.fill();
        ctx.fillStyle='#44403c';ctx.beginPath();ctx.ellipse(p[0]+22,p[1]+21,12,7,0,0,7);ctx.fill();}
      else{ctx.fillStyle='#57534e';for(var s=0;s<4;s++){ctx.beginPath();
        ctx.moveTo(p[0]+6+s*10,p[1]+36);ctx.lineTo(p[0]+11+s*10,p[1]+14+((frame+s*7)%18<9?0:3));ctx.lineTo(p[0]+16+s*10,p[1]+36);ctx.closePath();ctx.fill();}}
    });
    // door
    var dp=tileXY(door.x,door.y);
    ctx.fillStyle=keysHeld?'#f59e0b':'#92400e';roundRect(dp[0]+5,dp[1]+2,34,42,14);ctx.fill();
    ctx.strokeStyle='#facc15';ctx.lineWidth=3;roundRect(dp[0]+5,dp[1]+2,34,42,14);ctx.stroke();
    ctx.fillStyle='#451a03';ctx.beginPath();ctx.arc(dp[0]+22,dp[1]+22,6,0,7);ctx.fill();ctx.fillRect(dp[0]+20,dp[1]+22,4,9);
    ctx.font='15px system-ui';ctx.textAlign='center';ctx.fillText(keysHeld?'✨':'🔒',dp[0]+22,dp[1]-3);
    // items
    items.forEach(function(it){var p=tileXY(it.x,it.y),cx=p[0]+22,cy=p[1]+22+Math.sin(frame*0.12+it.x)*3;
      ctx.save();ctx.translate(cx,cy);
      if(it.type==='key'){ctx.rotate(-0.5);ctx.strokeStyle='#eab308';ctx.lineWidth=5;
        ctx.beginPath();ctx.arc(-7,0,8,0,7);ctx.stroke();ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(17,0);ctx.stroke();
        ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(12,8);ctx.moveTo(17,0);ctx.lineTo(17,9);ctx.stroke();}
      else if(it.type==='gem'){var cols=['#22d3ee','#f472b6','#a78bfa','#34d399'];
        ctx.fillStyle=cols[it.hue||0];ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(11,-3);ctx.lineTo(0,15);ctx.lineTo(-11,-3);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(6,-3);ctx.lineTo(-6,-3);ctx.closePath();ctx.fill();}
      else if(it.type==='coin'){ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,0,11,0,7);ctx.fill();
        ctx.strokeStyle='#a16207';ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle='#713f12';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('$',0,1);ctx.textBaseline='alphabetic';}
      else{ctx.font='24px system-ui';ctx.textAlign='center';ctx.fillText('❤️',0,8);}
      ctx.restore();});
    // walls as trees/rocks
    Object.keys(walls).forEach(function(k){var parts=k.split(','),tx=+parts[0],ty=+parts[1],p=tileXY(tx,ty);
      var border=tx===0||ty===0||tx===COLS-1||ty===ROWS-1;
      if(border||(tx+ty)%3!==0){
        ctx.fillStyle='#713f12';ctx.fillRect(p[0]+18,p[1]+26,8,14);
        ctx.fillStyle='#15803d';ctx.beginPath();ctx.arc(p[0]+22,p[1]+18,17,0,7);ctx.fill();
        ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(p[0]+14,p[1]+24,11,0,7);ctx.arc(p[0]+31,p[1]+24,11,0,7);ctx.fill();
      }else{
        ctx.fillStyle='#78716c';ctx.beginPath();ctx.ellipse(p[0]+22,p[1]+27,18,14,0,0,7);ctx.fill();
        ctx.fillStyle='#a8a29e';ctx.beginPath();ctx.ellipse(p[0]+16,p[1]+21,10,7,-0.4,0,7);ctx.fill();
      }});
    // player explorer
    if(!(invuln>0&&Math.floor(frame/5)%2===0)){
      var pp=[OX+player.px*TILE+22,OY+player.py*TILE+22];
      ctx.save();ctx.translate(pp[0],pp[1]);ctx.scale(player.face,1);
      ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(0,17,15,5,0,0,7);ctx.fill();
      var bob=Math.sin(player.step*2.4)*2;
      ctx.fillStyle='#1d4ed8';ctx.fillRect(-8,2+bob*0.3,7,15);ctx.fillRect(3,2-bob*0.3,7,15);
      ctx.fillStyle='#ea580c';roundRect(-11,-13+bob*0.3,22,19,6);ctx.fill();
      ctx.fillStyle='#f2c79b';ctx.beginPath();ctx.arc(0,-20+bob*0.3,10,0,7);ctx.fill();
      ctx.fillStyle='#a16207';ctx.beginPath();ctx.ellipse(0,-26+bob*0.3,15,5,0,0,7);ctx.fill();roundRect(-9,-36+bob*0.3,18,11,5);ctx.fill();
      ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(4,-20+bob*0.3,1.8,0,7);ctx.fill();
      ctx.strokeStyle='#f2c79b';ctx.lineWidth=6;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(9,-8);ctx.lineTo(17,3+bob);ctx.stroke();
      ctx.restore();
    }
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life/28);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.4,0,7);ctx.fill();ctx.globalAlpha=1;});
    // HUD
    ctx.fillStyle='rgba(5,46,22,.88)';roundRect(10,4,700,28,9);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 16px system-ui';ctx.textAlign='left';
    ctx.fillText('⭐ '+score+'   Level '+level+'/6   '+'❤️'.repeat(Math.max(0,lives)),20,23);
    ctx.textAlign='center';ctx.fillText('🗝️ '+(keysHeld?'YES':'find it')+'   💎 '+gems+'/'+totalGems,385,23);
    var secs=Math.max(0,Math.ceil(timeLeft/60));
    ctx.fillStyle=secs<=10?'#fca5a5':'#fde68a';ctx.textAlign='right';ctx.fillText('⏰ '+secs+'s',700,23);
    if(bannerT>0){ctx.fillStyle='rgba(5,46,22,.45)';ctx.fillRect(0,196,W,82);
      ctx.fillStyle='#fde047';ctx.font='900 46px system-ui';ctx.textAlign='center';ctx.fillText(banner,W/2,250);}
    if(paused)overlay('⏸ PAUSED','Press Resume to keep exploring');
    if(over)overlay('🏁 QUEST OVER','Score '+score+' • Level '+level);
  }
  function overlay(t,s){ctx.fillStyle='rgba(2,6,23,.66)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='900 44px system-ui';ctx.textAlign='center';ctx.fillText(t,W/2,H/2-8);ctx.font='18px system-ui';ctx.fillText(s,W/2,H/2+28);}
  function gameOver(reason,won){
    if(over)return;over=true;api.setScore(score);draw();api.beep(won?1046:110,0.45);
    api.end(score,won?'👑 You conquered all 6 levels and found the legendary treasure! Score '+score+'!':'🗺️ '+reason+' Final score '+score+'.');
  }
  function loop(ts){if(paused||over)return;var dt=Math.min(2.2,(ts-last)/16.7||1);last=ts;update(dt);if(!over)draw();raf=requestAnimationFrame(loop);}
  function startLoop(){cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);}
  var kd=function(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code)>=0)e.preventDefault();keys[e.code]=true;};
  var ku=function(e){keys[e.code]=false;};
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  var unbinds=[];
  function bind(b,dx,dy){
    var iv=null;
    var on=function(e){e.preventDefault();move(dx,dy);iv=setInterval(function(){move(dx,dy);},150);b.style.filter='brightness(1.6)';};
    var off=function(e){e.preventDefault();if(iv)clearInterval(iv);iv=null;b.style.filter='';};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
    unbinds.push(function(){if(iv)clearInterval(iv);b.removeEventListener('pointerdown',on);b.removeEventListener('pointerup',off);b.removeEventListener('pointerleave',off);b.removeEventListener('pointercancel',off);});
  }
  bind(bL,-1,0);bind(bR,1,0);bind(bU,0,-1);bind(bD,0,1);
  // tap adjacent / any tile: step toward it
  function tap(e){var r=canvas.getBoundingClientRect();
    var mx=(e.clientX-r.left)*(W/r.width),my=(e.clientY-r.top)*(H/r.height);
    var tx=Math.floor((mx-OX)/TILE),ty=Math.floor((my-OY)/TILE);
    var dx=tx-player.x,dy=ty-player.y;
    if(Math.abs(dx)>Math.abs(dy))move(dx>0?1:-1,0);else if(dy)move(0,dy>0?1:-1);}
  canvas.addEventListener('pointerdown',tap);
  if(api.onPause)api.onPause(function(){paused=true;cancelAnimationFrame(raf);draw();});
  if(api.onResume)api.onResume(function(){if(over)return;paused=false;startLoop();});
  if(api.onRestart)api.onRestart(function(){paused=false;reset();draw();startLoop();});
  reset();draw();startLoop();api.beep(587,0.09);
  return function cleanup(){cancelAnimationFrame(raf);paused=true;over=true;
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);
    canvas.removeEventListener('pointerdown',tap);
    unbinds.forEach(function(f){f();});el.innerHTML='';};
};
