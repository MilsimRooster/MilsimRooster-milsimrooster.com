'use strict';
const $=id=>document.getElementById(id),cv=$('game'),c=cv.getContext('2d'),W=360,H=560;
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h)),rand=(l,h)=>l+Math.random()*(h-l),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),fmt=n=>Math.round(n).toLocaleString('en-US');
const trees=[{x:31,y:70},{x:328,y:70},{x:31,y:290},{x:328,y:292},{x:32,y:505},{x:327,y:505}];
const tables=[{x:92,y:188},{x:267,y:370}];
const obstacles=[...trees.map(t=>({...t,r:18})),...tables.map(t=>({...t,r:25}))];
let best=0,sound=true;try{best=Number(localStorage.getItem('unreasonableGoose.best.v1'))||0;sound=localStorage.getItem('unreasonableGoose.sound.v1')!=='off'}catch{}
let mode='menu',g=null,last=0,pointer=null,keys=new Set(),audio=null,honkBuffers=[],lastHonk=-1,honkHeld=null,activeHonk=null;
function rect(ctx,x,y,w,h,col){ctx.fillStyle=col;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function ellipse(ctx,x,y,rx,ry,col){ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
function line(ctx,x,y,X,Y,col,w=2){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()}
function goose(ctx,x,y,angle=0,s=1,t=0,honk=false){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ellipse(ctx,2,5,15,22,'#203c2855');let w=Math.sin(t*18)*3;rect(ctx,-12,-1+w,8,5,'#df873a');rect(ctx,5,0-w,8,5,'#df873a');ellipse(ctx,0,5,12,16,'#b7bca9');ellipse(ctx,-1,2,11,15,'#fff6d9');ellipse(ctx,-4,5,7,10,'#e9dfc1');ellipse(ctx,0,-12,6,10,'#fff5d8');ellipse(ctx,0,-20,8,7,'#fff9e5');rect(ctx,-4,-27,8,6,'#e19a45');if(honk)rect(ctx,-3,-30,6,4,'#ffd27a');rect(ctx,-5,-22,2,3,'#29362d');rect(ctx,4,-22,2,3,'#29362d');ctx.restore()}
function tree(ctx,t){ellipse(ctx,t.x+6,t.y+9,21,16,'#2b4d3155');rect(ctx,t.x-4,t.y-1,8,19,'#896640');ellipse(ctx,t.x,t.y,19,21,'#365d3e');ellipse(ctx,t.x-7,t.y-8,14,13,'#527a4c');ellipse(ctx,t.x+7,t.y-4,11,14,'#6d9254');ellipse(ctx,t.x-5,t.y-5,8,9,'#8fa564')}
function picnic(ctx,t){rect(ctx,t.x-26,t.y-18,55,39,'#26463255');rect(ctx,t.x-25,t.y-20,50,10,'#8b5e41');rect(ctx,t.x-25,t.y+11,50,10,'#8b5e41');rect(ctx,t.x-22,t.y-9,44,18,'#b17f52');for(let i=-6;i<=6;i+=6)rect(ctx,t.x-21,t.y+i,42,1,'#865b3f');rect(ctx,t.x-19,t.y-7,8,5,'#f0dca3');rect(ctx,t.x+10,t.y+2,9,4,'#d0cdb3')}
function park(ctx){rect(ctx,0,0,W,H,'#6f8e57');rect(ctx,0,0,11,H,'#365d3d');rect(ctx,W-11,0,11,H,'#365d3d');rect(ctx,0,0,W,8,'#365d3d');rect(ctx,0,H-8,W,8,'#365d3d');rect(ctx,145,0,70,H,'#c7bd91');rect(ctx,150,0,60,H,'#d8cda3');rect(ctx,0,251,W,56,'#c7bd91');rect(ctx,0,256,W,46,'#d8cda3');for(let i=0;i<44;i++){let x=(i*71+19)%W,y=(i*113+31)%H;if((x>138&&x<218)||(y>247&&y<310))continue;rect(ctx,x,y,3,2,'#8da76b');rect(ctx,x+4,y+3,2,2,'#547a4b');if(i%7===0){rect(ctx,x+3,y-1,3,3,'#f5de99');rect(ctx,x+4,y,1,1,'#ae784b')}}for(let i=0;i<27;i++){let y=(i*41+13)%H;rect(ctx,156+(i*7)%45,y,3,1,'#bdaf8c')}for(const t of tables)picnic(ctx,t);for(const t of trees)tree(ctx,t)}
function person(ctx,p){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);ellipse(ctx,1,5,10,13,'#28452b60');const stride=!p.staff&&p.moving?Math.sin(p.walk)*3:0;rect(ctx,-7,7+stride,5,8,'#343e36');rect(ctx,2,7-stride,5,8,'#343e36');rect(ctx,-8,13+stride,6,3,'#f0e4c8');rect(ctx,2,13-stride,6,3,'#f0e4c8');rect(ctx,-9,-5,18,15,p.staff?'#3b6694':p.color);rect(ctx,-12,-3,3,10,'#dcab80');rect(ctx,9,-3,3,10,'#dcab80');ellipse(ctx,0,-8,8,8,'#6b4b35');ellipse(ctx,0,-8,7,7,'#ecc39b');rect(ctx,-6,-15,12,5,p.staff?'#223e60':'#7b5842');rect(ctx,-3,-10,2,2,'#49372c');rect(ctx,2,-10,2,2,'#49372c');if(p.staff){rect(ctx,-8,-13,16,3,'#e0ebff');rect(ctx,-2,-3,4,5,'#f5d78b')}ctx.restore();if(!p.staff&&p.flee>0){ctx.font='900 15px monospace';ctx.textAlign='center';ctx.strokeStyle='#37452f';ctx.lineWidth=3;ctx.strokeText('!',p.x,p.y-24);ctx.fillStyle='#fff3c2';ctx.fillText('!',p.x,p.y-24)}if(p.staff){ctx.textAlign='center';ctx.font='bold 8px monospace';ctx.strokeStyle='#263a3f';ctx.lineWidth=3;ctx.strokeText('STAFF',p.x,p.y+22);ctx.fillStyle='#d4e9ff';ctx.fillText('STAFF',p.x,p.y+22)}}
function sandwich(ctx,p){ellipse(ctx,p.x+1,p.y+2,9,6,'#253c2e66');rect(ctx,p.x-8,p.y-5,16,10,'#b5793f');rect(ctx,p.x-7,p.y-4,14,3,'#f2d69d');rect(ctx,p.x-8,p.y-1,16,2,'#496d4b');rect(ctx,p.x-6,p.y+1,12,2,'#f3ce8b');ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.strokeStyle='#34472e';ctx.lineWidth=3;ctx.strokeText('+75',p.x,p.y+16);ctx.fillStyle='#ffdf89';ctx.fillText('+75',p.x,p.y+16)}
function free(x,y,r=10){return obstacles.every(o=>Math.hypot(x-o.x,y-o.y)>o.r+r)}
function safePosition(){for(let i=0;i<50;i++){let p={x:rand(25,W-25),y:rand(30,H-30)};if(free(p.x,p.y,20))return p}return{x:180,y:280}}
function visitor(x,y){return{x,y,angle:rand(0,Math.PI*2),route:[],goal:null,idle:rand(0,.4),walk:0,moving:false,flee:0,cool:0,color:['#c9a272','#b8c4d0','#aa8a6d','#d4aeab','#d6c56d'][Math.floor(rand(0,5))]}}
function guard(x,y){return{x,y,angle:0,staff:true,stun:0,stunCool:0,side:Math.random()<.5?-1:1}}
function getLevel(state){return Math.min(5,1+Math.floor(state.score/700)+Math.floor(state.time/45))}
function fresh(){let state={x:180,y:280,vx:0,vy:0,angle:0,score:0,time:0,lives:3,level:1,cool:0,invuln:0,combo:0,comboTime:0,bestCombo:0,scares:0,snackCount:0,visitors:[],staff:[],snacks:[],rings:[],floats:[],spawn:3,snackSpawn:4,guardSpawn:10,shake:0};for(let i=0;i<10;i++){let p=i===0?{x:140,y:255}:i===1?{x:220,y:305}:visitorSpawn(state);state.visitors.push(visitor(p.x,p.y))}for(let i=0;i<4;i++){let p=safePosition();state.snacks.push(p)}return state}
function clearHonkHold(){honkHeld=null;$('honk').classList.remove('is-held')}
function overlays(){ $('menu').hidden=mode!=='menu';$('paused').hidden=mode!=='pause';$('over').hidden=mode!=='over';$('pause').disabled=mode!=='play';$('honk').disabled=mode!=='play';$('best').textContent=fmt(best)}
function start(){g=fresh();pointer=null;keys.clear();clearHonkHold();mode='play';last=performance.now();unlockAudio();chirp(340,510,.12,.12);overlays();sync()}
function home(){mode='menu';pointer=null;keys.clear();clearHonkHold();g=null;overlays();sync()}
function pause(){if(mode!=='play')return;mode='pause';pointer=null;keys.clear();clearHonkHold();g.vx=g.vy=0;overlays()}
function resume(){if(mode!=='pause')return;mode='play';last=performance.now();unlockAudio();overlays()}
function finish(){if(mode!=='play')return;mode='over';keys.clear();pointer=null;clearHonkHold();const isBest=g.score>best;if(isBest){best=g.score;try{localStorage.setItem('unreasonableGoose.best.v1',String(best))}catch{}}$('final').textContent=fmt(g.score);$('scares').textContent=g.scares;$('snacks').textContent=g.snackCount;$('time').textContent=Math.floor(g.time)+'s';$('comboFinal').textContent=g.bestCombo+'×';$('bestNote').textContent=isBest?'★ NEW PERSONAL BEST':'BEST '+fmt(best);$('verdict').textContent=['Apprehended by the Department of Goose Affairs.','Park privileges permanently revoked.','Refused to cooperate with park management.'][Math.floor(rand(0,3))];$('status').textContent='';chirp(220,75,.45,.14);overlays();sync()}
function points(base,x,y,label){g.combo=g.comboTime>0?Math.min(5,g.combo+1):1;g.comboTime=3;g.bestCombo=Math.max(g.bestCombo,g.combo);let amount=base*g.combo;g.score+=amount;g.floats.push({x:clamp(x,40,320),y:y-12,text:'+'+amount+(g.combo>1?' ×'+g.combo:''),label,life:1.25});return amount}
function honk(){if(mode!=='play'||g.cool>0)return false;g.cool=.85;g.rings.push({x:g.x,y:g.y,life:.42,max:.42,r:70});let hit=0;for(const p of g.visitors){if(dist(g,p)<=70&&p.cool<=0){p.flee=2.8;p.cool=6;p.route=[];p.goal=null;p.idle=0;g.scares++;points(35,p.x,p.y,'PANIC!');hit++}}for(const p of g.staff){if(dist(g,p)<=70&&p.stunCool<=0){p.stun=1.05;p.stunCool=3.2;g.floats.push({x:clamp(p.x,40,320),y:p.y-18,text:"STUNNED!",label:"RUN!",life:1.05})}}honkSound();if(hit>1)chirp(480,740,.15,.065,.12);sync();return true}
function collide(p,r){p.x=clamp(p.x,15,W-15);p.y=clamp(p.y,18,H-18);for(const o of obstacles){let dx=p.x-o.x,dy=p.y-o.y,d=Math.hypot(dx,dy),min=r+o.r;if(d<min){if(d<.001){dx=1;dy=0;d=1}p.x=o.x+dx/d*min;p.y=o.y+dy/d*min}}p.x=clamp(p.x,15,W-15);p.y=clamp(p.y,18,H-18)}
// Static walkable waypoints keep park visitors clear of the fence and props.
// Line-of-sight smoothing turns grid routes into natural straight walking paths.
function visitorClear(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
 return obstacles.every(o=>{const t=len?clamp(((o.x-a.x)*dx+(o.y-a.y)*dy)/len,0,1):0;return Math.hypot(a.x+dx*t-o.x,a.y+dy*t-o.y)>o.r+11});
}
const visitorNodes=[];
for(let y=42;y<=H-42;y+=20)for(let x=42;x<=W-42;x+=20)if(free(x,y,12))visitorNodes.push({x,y,links:[]});
for(const a of visitorNodes)for(const b of visitorNodes)if(a!==b&&Math.abs(a.x-b.x)<=20&&Math.abs(a.y-b.y)<=20&&visitorClear(a,b))a.links.push(b);
function visitorSpawn(state){
 let best=null,bestScore=-Infinity;
 for(let i=0;i<48;i++){const p=visitorNodes[Math.floor(rand(0,visitorNodes.length))];
  if(dist(p,state)<55)continue;const spacing=Math.min(85,...state.visitors.map(v=>dist(p,v)));const score=spacing+rand(0,15);
  if(score>bestScore){bestScore=score;best=p}
 }
 return best||visitorNodes.find(p=>dist(p,state)>55)||visitorNodes[0];
}
function visitorPath(p,target){
 if(visitorClear(p,target))return [target];
 let first=null,near=Infinity;for(const n of visitorNodes){const d=dist(p,n);if(d<near&&visitorClear(p,n)){first=n;near=d}}
 if(!first)return [];
 const q=[first],parent=new Map([[first,null]]);
 for(let i=0;i<q.length&&!parent.has(target);i++)for(const next of q[i].links)if(!parent.has(next)){parent.set(next,q[i]);q.push(next)}
 if(!parent.has(target))return [];
 const path=[];for(let n=target;n;n=parent.get(n))path.push(n);path.reverse();
 let from=p;const smooth=[];while(path.length){let i=path.length-1;while(i>0&&!visitorClear(from,path[i]))i--;smooth.push(path[i]);from=path[i];path.splice(0,i+1)}
 return smooth;
}
function planVisitor(p,state,panic){
 let chosen=null,score=-Infinity;
 // Reserve destinations loosely so every visitor doesn't choose the same corner.
 for(let i=0;i<35;i++){const n=visitorNodes[Math.floor(rand(0,visitorNodes.length))],d=dist(p,n);if(d<55||d>(panic?225:195))continue;
  const reserved=Math.min(75,...state.visitors.filter(v=>v!==p).map(v=>dist(n,v.goal||v)));
  const escape=dist(n,state)-dist(p,state);
  const edge=Math.min(n.x,W-n.x,n.y,H-n.y);
  const value=reserved*.85+Math.min(100,edge)*.35+rand(0,40)-Math.abs(d-(panic?145:110))*.25+(panic?escape*1.8:0);
  if(value>score){score=value;chosen=n}
 }
 if(!chosen)chosen=visitorNodes[Math.floor(rand(0,visitorNodes.length))];
 p.route=visitorPath(p,chosen);p.goal=p.route.length?chosen:null;if(!p.route.length)p.idle=.25;
}
function updateVisitor(p,state,dt){
 p.cool=Math.max(0,p.cool-dt);const wasPanicked=p.flee>0;p.flee=Math.max(0,p.flee-dt);const panic=p.flee>0;
 if(wasPanicked&&!panic){p.route=[];p.goal=null;p.idle=rand(.25,.9)}
 p.moving=false;
 if(p.idle>0){p.idle=Math.max(0,p.idle-dt);return}
 if(!p.route.length)planVisitor(p,state,panic);
 if(!p.route.length)return;
 const target=p.route[0],dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy),speed=panic?88:29;
 if(d<.001){p.route.shift();return}
 const travel=Math.min(d,speed*dt);p.x+=dx/d*travel;p.y+=dy/d*travel;
 const face=Math.atan2(dx,-dy),turn=Math.atan2(Math.sin(face-p.angle),Math.cos(face-p.angle));p.angle+=clamp(turn,-dt*6,dt*6);
 p.moving=true;p.walk+=travel*.24;
 if(d<=travel+.0001){p.route.shift();if(!p.route.length){p.goal=null;p.idle=panic?0:rand(.4,1.25)}}
}
// Each guard takes exactly one movement step, even when routing around a tree.
function patrolMove(p,dx,dy,speed,dt){const a=Math.atan2(dy,dx),distance=speed*dt;for(const offset of [0,p.side*.65,p.side*1.2,p.side*1.65,-p.side*.65,-p.side*1.2,-p.side*1.65,Math.PI]){const t=a+offset,x=p.x+Math.cos(t)*distance,y=p.y+Math.sin(t)*distance;if(x<15||x>W-15||y<18||y>H-18||!free(x,y,9))continue;p.x=x;p.y=y;p.angle=Math.atan2(Math.cos(t),-Math.sin(t));return}}
function step(dt){if(mode!=='play')return;g.time+=dt;g.cool=Math.max(0,g.cool-dt);if(g.cool<=0&&honkHeld!==null)honk();g.invuln=Math.max(0,g.invuln-dt);g.comboTime=Math.max(0,g.comboTime-dt);if(!g.comboTime)g.combo=0;g.level=getLevel(g);
 let dx=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0),dy=(keys.has('ArrowDown')||keys.has('s')?1:0)-(keys.has('ArrowUp')||keys.has('w')?1:0);
 if(!dx&&!dy&&pointer?.moved){dx=pointer.dx;dy=pointer.dy}
 let len=Math.hypot(dx,dy),speed=175;g.vx=len?dx/len*speed:0;g.vy=len?dy/len*speed:0;g.x+=g.vx*dt;g.y+=g.vy*dt;if(Math.hypot(g.vx,g.vy)>12)g.angle=Math.atan2(g.vx,-g.vy);collide(g,11);
 for(const p of g.visitors)updateVisitor(p,g,dt);
 for(const p of g.staff){p.stunCool=Math.max(0,p.stunCool-dt);p.stun=Math.max(0,p.stun-dt);if(p.stun>0)continue;let dx=g.x-p.x,dy=g.y-p.y;const chase=52+g.level*9;patrolMove(p,dx,dy,chase,dt);if(dist(p,g)<19&&g.invuln<=0){g.lives--;g.invuln=3;g.shake=7;g.combo=0;g.comboTime=0;g.floats.push({x:g.x,y:g.y-20,text:'CAUGHT!',label:'ESCAPE −1',life:1.2});chirp(170,70,.25,.14);let d=Math.hypot(dx,dy)||1;g.x+=dx/d*35;g.y+=dy/d*35;collide(g,11);if(g.lives<=0){finish();return}}}
 for(const p of g.snacks){if(!p.eaten&&dist(p,g)<21){p.eaten=true;g.snackCount++;points(75,p.x,p.y,'SNACK STOLEN!');chirp(420,760,.12,.095)}}g.snacks=g.snacks.filter(p=>!p.eaten);
 g.spawn-=dt;if(g.spawn<=0){if(g.visitors.length<15){let p=visitorSpawn(g);if(dist(g,p)>55)g.visitors.push(visitor(p.x,p.y))}g.spawn=3.5}g.snackSpawn-=dt;if(g.snackSpawn<=0){if(g.snacks.length<6)g.snacks.push(safePosition());g.snackSpawn=Math.max(2,5-g.level*.45)}
 g.guardSpawn-=dt;if(g.guardSpawn<=0){let limit=Math.min(4,g.level);if(g.staff.length<limit){const spots=[{x:180,y:25},{x:180,y:H-25},{x:25,y:280},{x:W-25,y:280}].filter(p=>free(p.x,p.y,10)).sort((a,b)=>dist(g,b)-dist(g,a));const p=spots[0];if(p&&dist(g,p)>125)g.staff.push(guard(p.x,p.y))}g.guardSpawn=Math.max(8,16-g.level*1.4)}
 for(const f of g.floats){f.y-=35*dt;f.life-=dt}g.floats=g.floats.filter(f=>f.life>0);for(const r of g.rings)r.life-=dt;g.rings=g.rings.filter(r=>r.life>0);g.shake=Math.max(0,g.shake-dt*30);
}
function sync(){let state=g;$('score').textContent=fmt(state?.score||0);$('lives').textContent=('◆ '.repeat(state?.lives??3)+'◇ '.repeat(3-(state?.lives??3))).trim();let lv=state?.level||1;$('level').textContent=lv+'/5';[...$('alert').children].forEach((el,i)=>el.classList.toggle('on',i<lv));const ready=mode==='play'&&state?1-clamp(state.cool/.85,0,1):1;$('honk').disabled=mode!=='play';$('honk').style.setProperty('--ready',Math.round(ready*100)+'%');$('honkStatus').textContent=ready<1?'RECHARGING':'HOLD TO REPEAT';$('hint').innerHTML=mode==='play'&&state&&state.invuln>0?'<b>ESCAPING!</b><br>'+state.invuln.toFixed(1)+'s safety':mode==='play'&&state&&state.combo>1?'<b>CHAOS ×'+state.combo+'</b><br>Keep it going!':'<b>HOLD + DRAG</b> to steer<br><b>HONK</b> to escape'}
function draw(){c.setTransform(cv.width/W,0,0,cv.height/H,0,0);c.imageSmoothingEnabled=false;c.save();park(c);if(g){if(g.shake>0&&mode==='play')c.translate(rand(-g.shake,g.shake),rand(-g.shake,g.shake));for(const p of g.snacks)sandwich(c,p);for(const p of g.visitors)person(c,p);for(const p of g.staff){person(c,p);if(p.stun>0){c.font="bold 15px monospace";c.textAlign="center";c.strokeStyle="#263a3f";c.lineWidth=3;c.strokeText("✦ ✦",p.x,p.y-20);c.fillStyle="#ffdb6e";c.fillText("✦ ✦",p.x,p.y-20)}}for(const r of g.rings){c.globalAlpha=r.life/r.max;c.strokeStyle='#ffe6a6';c.lineWidth=3;c.beginPath();let radius=r.r*(1-r.life/r.max)+8;c.arc(r.x,r.y,radius,0,Math.PI*2);c.stroke();c.globalAlpha=1}if(g.invuln>0){c.strokeStyle=Math.sin(g.time*22)>0?'#fff4b7':'#a9e5ff';c.lineWidth=2;c.beginPath();c.arc(g.x,g.y,22,0,Math.PI*2);c.stroke()}goose(c,g.x,g.y,g.angle,1.08,Math.hypot(g.vx,g.vy)>12?g.time:0,g.cool>.65);for(const f of g.floats){c.globalAlpha=clamp(f.life*3,0,1);c.textAlign='center';c.font='900 14px monospace';c.lineWidth=4;c.strokeStyle='#2d432f';c.strokeText(f.text,f.x,f.y);c.fillStyle='#ffe4a4';c.fillText(f.text,f.x,f.y);c.font='bold 9px monospace';c.strokeText(f.label,f.x,f.y+12);c.fillText(f.label,f.x,f.y+12)}c.globalAlpha=1;if(mode==="play"&&pointer?.moved)drawStick()}else{goose(c,180,280,-.35,1.4);person(c,visitor(108,110));person(c,guard(260,400));sandwich(c,{x:236,y:125})}c.restore()}
function drawStick(){let r=cv.getBoundingClientRect(),sx=W/r.width,sy=H/r.height,x=(pointer.x-r.left)*sx,y=(pointer.y-r.top)*sy;let d=Math.hypot(pointer.dx,pointer.dy)||1,k=Math.min(30,d);c.save();c.globalAlpha=.6;ellipse(c,x,y,34*sx,34*sy,'#162b34');c.strokeStyle='#fff3d3';c.lineWidth=1.5;c.beginPath();c.ellipse(x,y,34*sx,34*sy,0,0,Math.PI*2);c.stroke();ellipse(c,x+pointer.dx/d*k*sx,y+pointer.dy/d*k*sy,13*sx,13*sy,'#ffdf8c');c.restore()}
function frame(now){let dt=clamp((now-last)/1000,0,.05);last=now;if(mode==='play'){let t=dt;while(t>0&&mode==='play'){let u=Math.min(t,1/120);step(u);t-=u}sync()}draw();requestAnimationFrame(frame)}
function resize(){let r=cv.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);cv.width=Math.max(1,Math.round(r.width*d));cv.height=Math.max(1,Math.round(r.height*d));draw()}
// Six calls from the supplied goose WAV, trimmed and normalized as 24 kHz mono PCM.
// Embedded directly: no separate audio downloads or codec/autoplay decoding delays.

function recordedHonk(encoded){
 const bytes=atob(encoded), samples=new Float32Array(bytes.length/2);
 for(let i=0;i<samples.length;i++){let v=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);if(v>=32768)v-=65536;samples[i]=v/32768}
 return samples;
}
function unlockAudio(){
 if(!sound)return;
 try{if(!audio){let AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio=new AC()}
 if(!honkBuffers.length){for(const clip of RECORDED_HONKS){let samples=recordedHonk(clip),buffer=audio.createBuffer(1,samples.length,RECORDED_HONK_RATE);buffer.getChannelData(0).set(samples);honkBuffers.push(buffer)}}
 if(audio.state==='suspended'||audio.state==='interrupted')return audio.resume().catch(()=>{});
 }catch{}
}
function chirp(f1,f2,dur,vol,delay=0,type='triangle'){if(!sound||!audio||audio.state!=='running')return;try{let a=audio,t=a.currentTime+delay,o=a.createOscillator(),gain=a.createGain();o.type=type;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(vol,t+.012);gain.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(gain);gain.connect(a.destination);o.start(t);o.stop(t+dur+.01);o.onended=()=>{o.disconnect();gain.disconnect()}}catch{}}
function honkSound(){
 if(!sound)return;
 const pending=unlockAudio();
 const play=()=>{if(!sound||!audio||audio.state!=='running'||!honkBuffers.length)return;try{
  if(activeHonk){try{activeHonk.stop()}catch{}}
  lastHonk=lastHonk<0?Math.floor(Math.random()*honkBuffers.length):(lastHonk+1+Math.floor(Math.random()*(honkBuffers.length-1)))%honkBuffers.length;
  const src=audio.createBufferSource(),gain=audio.createGain();src.buffer=honkBuffers[lastHonk];src.playbackRate.value=.98+Math.random()*.04;gain.gain.value=.7;
  src.connect(gain);gain.connect(audio.destination);activeHonk=src;src.onended=()=>{if(activeHonk===src)activeHonk=null;src.disconnect();gain.disconnect()};src.start();
 }catch{}};
 if(pending)pending.then(play);else play();
}
function paintSound(){let b=$('sound');b.textContent=sound?'♫':'♪';b.setAttribute('aria-pressed',String(sound));b.style.color=sound?'#ffce73':''}
cv.addEventListener('pointerdown',e=>{if(mode!=='play'||pointer||e.button!==0)return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moved:false};cv.setPointerCapture(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(!pointer||e.pointerId!==pointer.id||mode!=='play')return;let dx=e.clientX-pointer.x,dy=e.clientY-pointer.y,d=Math.hypot(dx,dy);if(d>8)pointer.moved=true;pointer.dx=d>8?dx:0;pointer.dy=d>8?dy:0});
cv.addEventListener('pointerup',e=>{if(!pointer||e.pointerId!==pointer.id)return;if(mode==='play'&&!pointer.moved)honk();pointer=null});
for(const type of ['pointercancel','lostpointercapture'])cv.addEventListener(type,e=>{if(pointer?.id===e.pointerId)pointer=null});
window.addEventListener('keydown',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d',' ','Escape'].includes(k)&&(mode==='play'||mode==='pause')){e.preventDefault();if(k===' '){if(!e.repeat)honk()}else if(k==='Escape'){if(!e.repeat)mode==='play'?pause():resume()}else keys.add(k)}});window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
$('start').onclick=start;$('again').onclick=start;$('restart').onclick=start;$('resume').onclick=resume;$('quit').onclick=home;$('home').onclick=home;$('pause').onclick=pause;const honkButton=$('honk');
honkButton.addEventListener('pointerdown',e=>{if(mode!=='play'||e.button!==0||honkHeld!==null)return;e.preventDefault();honkHeld=e.pointerId;honkButton.classList.add('is-held');honkButton.setPointerCapture(e.pointerId);honk()});
for(const type of ['pointerup','pointercancel','lostpointercapture'])honkButton.addEventListener(type,e=>{if(honkHeld===e.pointerId)clearHonkHold()});
honkButton.onclick=e=>{if(e.detail===0&&!e.pointerType)honk()};$('sound').onclick=()=>{sound=!sound;try{localStorage.setItem('unreasonableGoose.sound.v1',sound?'on':'off')}catch{}paintSound();if(sound){honkSound()}else if(activeHonk){try{activeHonk.stop()}catch{}activeHonk=null}};
$('share').onclick=async()=>{let phrase='I caused '+fmt(g.score)+' points of public disturbance in UNREASONABLE GOOSE. Peace was never an option. Beat that!';try{if(navigator.share){await navigator.share({title:'Unreasonable Goose',text:phrase});$('status').textContent='Challenge shared.'}else{await navigator.clipboard.writeText(phrase);$('status').textContent='Challenge copied.'}}catch(e){if(e.name==='AbortError')return;try{let a=document.createElement('textarea');a.value=phrase;document.body.appendChild(a);a.select();let ok=document.execCommand('copy');a.remove();$('status').textContent=ok?'Challenge copied.':phrase}catch{$('status').textContent=phrase}}};
let lc=$('logoArt').getContext('2d');ellipse(lc,87,108,55,9,'#142a2366');goose(lc,85,67,-1.05,2.4,0,true);for(let i=0;i<3;i++)line(lc,43-i*3,25+i*9,25-i*3,14+i*9,'#ffd17b',4);paintSound();home();resize();window.addEventListener('resize',resize);if(window.ResizeObserver)new ResizeObserver(resize).observe(cv);requestAnimationFrame(frame);
