window.GL_GAMES=window.GL_GAMES||{};
window.GL_GAMES['fighter']=function(el,api){
  var diff=api.difficulty||'normal',twoP=api.mode==='2p';
  var aiSkill=diff==='easy'?0.35:diff==='hard'?0.9:0.62;
  var name1=(api.names&&api.names[0])||'Player 1';
  var name2=(api.names&&api.names[1])||(twoP?'Player 2':'Shadow AI');
  el.innerHTML='';
  var wrap=document.createElement('div');
  wrap.style.cssText='width:100%;max-width:720px;margin:0 auto;font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none';
  var canvas=document.createElement('canvas');canvas.width=720;canvas.height=480;
  canvas.style.cssText='width:100%;height:auto;display:block;border-radius:14px;background:#111827;box-shadow:0 8px 30px rgba(0,0,0,.45)';
  wrap.appendChild(canvas);
  var controls=document.createElement('div');
  controls.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';
  wrap.appendChild(controls);el.appendChild(wrap);
  var ctx=canvas.getContext('2d'),W=720,H=480,GROUND=398;
  var raf=0,paused=false,over=false,last=0,frame=0,keys={},touch={};
  var p1,p2,round,wins1,wins2,timer,banner,bannerT,freeze,score,particles,aiThink,aiPlan;
  function makeFighter(x,color,accent,name){
    return {x:x,y:GROUND,vy:0,hp:100,face:1,color:color,accent:accent,name:name,
      state:'idle',stateT:0,attack:null,hitDone:false,blocking:false,crouch:false,walkPhase:0,flash:0};
  }
  function resetRound(){
    p1=makeFighter(190,'#2563eb','#facc15',name1);
    p2=makeFighter(530,'#dc2626','#111827',name2);
    p1.face=1;p2.face=-1;timer=60*60;freeze=75;banner='ROUND '+round;bannerT=75;particles=[];
    api.setInfo(twoP?'🥊 '+name1+': WASD + F/G  •  '+name2+': Arrows + K/L':'🥊 WASD move/jump/block • F punch • G kick • Beat '+name2+' — first to 2 rounds!');
  }
  function reset(){
    round=1;wins1=0;wins2=0;score=0;frame=0;over=false;aiThink=0;aiPlan={};
    api.setScore(0);resetRound();
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function inputFor(f,isP1){
    if(isP1)return{left:keys.KeyA||touch.p1l,right:keys.KeyD||touch.p1r,jump:keys.KeyW||touch.p1j,block:keys.KeyS||touch.p1b,punch:keys.KeyF||touch.p1p,kick:keys.KeyG||touch.p1k};
    if(twoP)return{left:keys.ArrowLeft||touch.p2l,right:keys.ArrowRight||touch.p2r,jump:keys.ArrowUp||touch.p2j,block:keys.ArrowDown||touch.p2b,punch:keys.KeyK||touch.p2p,kick:keys.KeyL||touch.p2k};
    return aiInput();
  }
  function aiInput(){
    var inp={left:false,right:false,jump:false,block:false,punch:false,kick:false};
    if(freeze>0||over)return inp;
    aiThink--;
    var dist=p1.x-p2.x,ad=Math.abs(dist);
    if(aiThink<=0){
      aiThink=Math.round(api.rand(10,26)-aiSkill*7);
      aiPlan={};
      var r=Math.random();
      if(ad>150)aiPlan.move=dist>0?1:-1;
      else if(ad<58&&r<0.45)aiPlan.move=dist>0?-1:1;
      else aiPlan.move=dist>0?1:-1;
      if(ad<105&&Math.random()<0.35+aiSkill*0.5)aiPlan.attack=Math.random()<0.55?'punch':'kick';
      if(Math.random()<aiSkill*0.28)aiPlan.block=18;
      if(Math.random()<aiSkill*0.10)aiPlan.jump=true;
      // react to player attack
      if(p1.attack&&ad<130&&Math.random()<aiSkill*0.75){aiPlan.block=22;aiPlan.attack=null;}
    }
    if(aiPlan.move>0)inp.right=true;if(aiPlan.move<0)inp.left=true;
    if(aiPlan.block>0){inp.block=true;aiPlan.block--;}
    if(aiPlan.attack){inp[aiPlan.attack]=true;aiPlan.attack=null;}
    if(aiPlan.jump){inp.jump=true;aiPlan.jump=false;}
    return inp;
  }
  function startAttack(f,type){
    if(f.attack||f.stateT>0&&f.state==='hit')return;
    f.attack=type;f.hitDone=false;
    f.stateT=type==='punch'?16:26;f.state=type;
  }
  function sparks(x,y,color){for(var i=0;i<14;i++)particles.push({x:x,y:y,vx:api.rand(-3.4,3.4),vy:api.rand(-3.6,1),life:api.rand(12,28),color:color});}
  function tryHit(att,def,isP1Att){
    if(!att.attack||att.hitDone)return;
    var range=att.attack==='punch'?82:98;
    var active=att.attack==='punch'?(att.stateT<=12&&att.stateT>=6):(att.stateT<=19&&att.stateT>=10);
    if(!active)return;
    var dx=(def.x-att.x)*att.face;
    var dy=Math.abs((def.y-70)-(att.y-70));
    if(dx>18&&dx<range&&dy<78){
      att.hitDone=true;
      var dmg=att.attack==='punch'?6:11;
      if(def.blocking&&def.y>=GROUND-2){
        dmg=Math.max(1,Math.round(dmg*0.18));def.x+=att.face*7;api.beep(240,0.07);
        sparks(def.x-def.face*24,def.y-82,'#93c5fd');
        if(isP1Att)score+=5;
      }else{
        def.hp=Math.max(0,def.hp-dmg);def.state='hit';def.stateT=att.attack==='punch'?13:20;
        def.attack=null;def.x+=att.face*(att.attack==='punch'?10:20);def.flash=8;
        api.beep(att.attack==='punch'?170:105,0.13);
        sparks(def.x,def.y-88,'#fde047');
        if(isP1Att)score+=dmg*10;
      }
      api.setScore(score);
    }
  }
  function updateFighter(f,opp,isP1,dt){
    var inp=inputFor(f,isP1);
    f.face=opp.x>=f.x?1:-1;
    f.blocking=!!inp.block&&f.y>=GROUND-2&&!f.attack;
    f.crouch=f.blocking;
    if(f.flash>0)f.flash-=dt;
    if(f.stateT>0)f.stateT-=dt;else if(f.state==='hit'||f.attack){f.state='idle';f.attack=null;}
    var speed=f.blocking?0:4.3;
    var moving=false;
    if(freeze<=0&&!(f.state==='hit')){
      if(inp.left){f.x-=speed*dt;moving=true;}
      if(inp.right){f.x+=speed*dt;moving=true;}
      if(inp.jump&&f.y>=GROUND-2&&!f.blocking){f.vy=-13.5;api.beep(430,0.06);}
      if(inp.punch)startAttack(f,'punch');
      else if(inp.kick)startAttack(f,'kick');
    }
    if(moving)f.walkPhase+=0.28*dt;
    f.vy+=0.72*dt;f.y+=f.vy*dt;
    if(f.y>GROUND){f.y=GROUND;f.vy=0;}
    f.x=Math.max(48,Math.min(W-48,f.x));
    // body push
    if(Math.abs(f.x-opp.x)<46&&Math.abs(f.y-opp.y)<70)f.x+=f.x<opp.x?-1.6*dt:1.6*dt;
    tryHit(f,opp,isP1);
  }
  function endRound(winner){
    if(winner===1){wins1++;score+=500;}else if(winner===2)wins2++;
    api.setScore(score);api.beep(winner===1?880:160,0.3);
    banner=winner===0?'DRAW!':(winner===1?name1:name2)+' WINS ROUND '+round+'!';
    bannerT=130;freeze=130;
    if(wins1>=2||wins2>=2){
      over=true;
      var champ=wins1>=2?name1:name2;
      api.setInfo('🏆 '+champ+' wins the match '+wins1+'–'+wins2+'!');
      setTimeout(function(){api.end(score,'🏆 '+champ+' wins '+wins1+'–'+wins2+'! '+(twoP?'Great match, both of you!':wins1>=2?'You defeated the Shadow!':'The Shadow wins this time — rematch?')+' Score '+score);},650);
    }else{
      round++;
      setTimeout(function(){if(!paused&&!over||freeze>0){/* round reset scheduled below */}},0);
      // reset after banner using a timer flag
      pendingReset=130;
    }
  }
  var pendingReset=0;
  function update(dt){
    frame++;
    if(bannerT>0)bannerT-=dt;
    if(freeze>0)freeze-=dt;
    if(pendingReset>0){pendingReset-=dt;if(pendingReset<=0&&!over)resetRound();}
    if(freeze<=0&&!over){
      timer-=dt;
      updateFighter(p1,p2,true,dt);
      updateFighter(p2,p1,false,dt);
      if(p1.hp<=0||p2.hp<=0)endRound(p1.hp<=0&&p2.hp<=0?0:p2.hp<=0?1:2);
      else if(timer<=0)endRound(p1.hp===p2.hp?0:p1.hp>p2.hp?1:2);
    }
    particles=particles.filter(function(p){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=0.22*dt;return(p.life-=dt)>0;});
  }
  function drawFighter(f){
    ctx.save();ctx.translate(f.x,f.y);ctx.scale(f.face,1);
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,4,42,9,0,0,7);ctx.fill();
    var crouch=f.crouch?13:0,air=f.y<GROUND-4;
    var bob=f.state==='idle'&&!air?Math.sin(frame*0.12+f.x)*2:0;
    var hipY=-58+crouch+bob,shY=-102+crouch+bob;
    var lean=f.state==='hit'?-0.22:f.attack==='kick'?-0.12:0.06;
    ctx.rotate(lean*0.35);
    ctx.lineCap='round';
    // legs
    ctx.strokeStyle=f.flash>0?'#fff':'#111827';ctx.lineWidth=15;
    var step=Math.sin(f.walkPhase)*13;
    ctx.beginPath();ctx.moveTo(0,hipY);
    if(f.attack==='kick'&&f.stateT>8){ctx.lineTo(52,hipY-18);}else ctx.lineTo(16+step,-2);
    ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,hipY);ctx.lineTo(-18-step,air?-18:-2);ctx.stroke();
    // torso gi
    ctx.fillStyle=f.flash>0?'#ffffff':f.color;
    ctx.beginPath();ctx.moveTo(-19,hipY+5);ctx.lineTo(19,hipY+5);ctx.lineTo(14,shY);ctx.lineTo(-14,shY);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.moveTo(-12,shY+2);ctx.lineTo(8,shY+2);ctx.lineTo(-2,hipY-8);ctx.closePath();ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-19,hipY-7,38,9);
    // back arm
    ctx.strokeStyle=f.flash>0?'#fff':f.color;ctx.lineWidth=12;
    ctx.beginPath();ctx.moveTo(-6,shY+10);ctx.lineTo(-24,shY+34+crouch*0.3);ctx.stroke();
    // front arm
    ctx.beginPath();ctx.moveTo(8,shY+10);
    if(f.attack==='punch'&&f.stateT>5)ctx.lineTo(56,shY+14);
    else if(f.blocking)ctx.lineTo(28,shY+28);
    else ctx.lineTo(27,shY+32+Math.sin(frame*0.15)*3);
    ctx.stroke();
    ctx.fillStyle='#f2c79b';ctx.beginPath();
    ctx.arc(f.attack==='punch'&&f.stateT>5?60:29,f.attack==='punch'&&f.stateT>5?shY+14:shY+32,8,0,7);ctx.fill();
    if(f.blocking){ctx.strokeStyle='rgba(147,197,253,.9)';ctx.lineWidth=4;ctx.beginPath();ctx.arc(24,shY+30,30,-1.1,1.1);ctx.stroke();}
    // head + headband
    ctx.fillStyle='#f2c79b';ctx.beginPath();ctx.arc(3,shY-18,17,0,7);ctx.fill();
    ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(1,shY-27,16,Math.PI,0);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-14,shY-29,34,8);
    ctx.fillRect(-24,shY-28,12,5);ctx.fillRect(-27,shY-21,10,4);
    ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(11,shY-17,2.6,0,7);ctx.fill();
    ctx.strokeStyle='#111827';ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(6,shY-24);ctx.lineTo(15,shY-22);ctx.stroke();
    ctx.restore();
  }
  function healthBar(x,y,w,hp,name,flip,wins){
    ctx.fillStyle='rgba(2,6,23,.75)';roundRect(x-6,y-28,w+12,62,10);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 15px system-ui';ctx.textAlign=flip?'right':'left';
    ctx.fillText(name+(wins?'  '+'●'.repeat(wins):''),flip?x+w:x,y-10);
    ctx.fillStyle='#450a0a';roundRect(x,y,w,18,8);ctx.fill();
    var gw=w*Math.max(0,hp)/100;
    var g=ctx.createLinearGradient(x,0,x+w,0);g.addColorStop(0,'#22c55e');g.addColorStop(0.6,'#facc15');g.addColorStop(1,'#ef4444');
    ctx.fillStyle=hp>35?'#22c55e':hp>15?'#f59e0b':'#ef4444';
    if(gw>2){roundRect(flip?x+w-gw:x,y,gw,18,8);ctx.fill();}
    ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=2;roundRect(x,y,w,18,8);ctx.stroke();
  }
  function draw(){
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#1e1b4b');g.addColorStop(0.55,'#7c2d12');g.addColorStop(0.78,'#f59e0b');g.addColorStop(1,'#292524');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#fef3c7';ctx.beginPath();ctx.arc(360,235,72,0,7);ctx.fill();
    ctx.fillStyle='rgba(254,243,199,.25)';ctx.beginPath();ctx.arc(360,235,105,0,7);ctx.fill();
    // pagoda / mountains silhouettes
    ctx.fillStyle='#1c1917';
    ctx.beginPath();ctx.moveTo(0,360);ctx.lineTo(120,250);ctx.lineTo(250,360);ctx.lineTo(470,360);ctx.lineTo(600,240);ctx.lineTo(720,360);ctx.lineTo(720,480);ctx.lineTo(0,480);ctx.closePath();ctx.fill();
    ctx.fillRect(52,205,16,155);ctx.beginPath();ctx.moveTo(18,215);ctx.lineTo(60,178);ctx.lineTo(102,215);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(28,262);ctx.lineTo(60,232);ctx.lineTo(92,262);ctx.closePath();ctx.fill();
    ctx.fillRect(648,190,16,170);ctx.beginPath();ctx.moveTo(612,202);ctx.lineTo(656,162);ctx.lineTo(700,202);ctx.closePath();ctx.fill();
    // dojo floor
    ctx.fillStyle='#78350f';ctx.fillRect(0,GROUND+2,W,H-GROUND);
    ctx.fillStyle='#92400e';for(var i=0;i<12;i++)ctx.fillRect(i*62,GROUND+2,3,H-GROUND);
    ctx.fillStyle='#facc15';ctx.fillRect(0,GROUND,W,4);
    ctx.fillStyle='rgba(255,255,255,.14)';ctx.beginPath();ctx.ellipse(360,GROUND+38,230,24,0,0,7);ctx.fill();
    drawFighter(p2);drawFighter(p1);
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life/26);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.6,0,7);ctx.fill();ctx.globalAlpha=1;});
    healthBar(22,42,272,p1.hp,name1,false,wins1);
    healthBar(426,42,272,p2.hp,name2,true,wins2);
    ctx.fillStyle='rgba(2,6,23,.85)';ctx.beginPath();ctx.arc(360,52,31,0,7);ctx.fill();
    ctx.strokeStyle='#facc15';ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='900 24px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(Math.max(0,Math.ceil(timer/60)),360,53);ctx.textBaseline='alphabetic';
    ctx.font='bold 13px system-ui';ctx.fillText('ROUND '+round+' • FIRST TO 2',360,98);
    if(bannerT>0&&banner){
      ctx.fillStyle='rgba(2,6,23,.45)';ctx.fillRect(0,180,W,96);
      ctx.fillStyle='#fde047';ctx.font='900 '+(banner.length>22?34:48)+'px system-ui';ctx.textAlign='center';
      ctx.fillText(banner,W/2,242);
    }
    if(paused)overlay('⏸ PAUSED','Press Resume to fight on');
  }
  function overlay(t,s){ctx.fillStyle='rgba(2,6,23,.66)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='900 44px system-ui';ctx.textAlign='center';ctx.fillText(t,W/2,H/2-8);ctx.font='18px system-ui';ctx.fillText(s,W/2,H/2+28);}
  function loop(ts){if(paused)return;var dt=Math.min(2.2,(ts-last)/16.7||1);last=ts;update(dt);draw();if(!over||bannerT>0)raf=requestAnimationFrame(loop);}
  function startLoop(){cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);}
  var kd=function(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].indexOf(e.code)>=0)e.preventDefault();keys[e.code]=true;};
  var ku=function(e){keys[e.code]=false;};
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  var unbinds=[];
  function addBtn(label,key,bg){
    var b=document.createElement('button');b.textContent=label;
    b.style.cssText='flex:1 1 '+(twoP?'11%':'14%')+';padding:14px 2px;font-size:15px;font-weight:800;border:0;border-radius:11px;background:'+bg+';color:#fff;cursor:pointer;touch-action:none';
    controls.appendChild(b);
    var on=function(e){e.preventDefault();touch[key]=true;b.style.filter='brightness(1.65)';};
    var off=function(e){e.preventDefault();touch[key]=false;b.style.filter='';};
    b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
    unbinds.push(function(){b.removeEventListener('pointerdown',on);b.removeEventListener('pointerup',off);b.removeEventListener('pointerleave',off);b.removeEventListener('pointercancel',off);});
  }
  addBtn('◀ P1','p1l','#1d4ed8');addBtn('P1 ▶','p1r','#1d4ed8');addBtn('⬆ Jump','p1j','#1d4ed8');
  addBtn('🛡 Block','p1b','#334155');addBtn('👊 Punch','p1p','#b45309');addBtn('🦵 Kick','p1k','#991b1b');
  if(twoP){
    addBtn('◀ P2','p2l','#b91c1c');addBtn('P2 ▶','p2r','#b91c1c');addBtn('⬆ Jump','p2j','#b91c1c');
    addBtn('🛡 Block','p2b','#334155');addBtn('👊 Punch','p2p','#b45309');addBtn('🦵 Kick','p2k','#991b1b');
  }
  if(api.onPause)api.onPause(function(){paused=true;cancelAnimationFrame(raf);draw();});
  if(api.onResume)api.onResume(function(){paused=false;if(!over)startLoop();});
  if(api.onRestart)api.onRestart(function(){paused=false;pendingReset=0;reset();draw();startLoop();});
  reset();draw();startLoop();api.beep(392,0.09);
  return function cleanup(){cancelAnimationFrame(raf);paused=true;over=true;
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);
    unbinds.forEach(function(f){f();});el.innerHTML='';};
};
