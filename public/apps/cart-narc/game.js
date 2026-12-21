'use strict';
const $=id=>document.getElementById(id);
const cv=$('game'),ctx=cv.getContext('2d'), W=360, H=560;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), money=n=>'$'+Math.round(n).toLocaleString('en-US'), rand=(a,b)=>a+Math.random()*(b-a);
const TYPES={
 boxes:{w:26,h:24,cost:85,hp:0,name:'CEREAL MASSACRE'},
 cans:{w:26,h:30,cost:140,hp:3,name:'TRASH TALK'},
 display:{w:43,h:35,cost:320,hp:5,name:'PRICES SLASHED'},
 cart:{w:28,h:40,cost:180,hp:8,name:'CART ON CART'},
 car:{w:47,h:76,cost:900,hp:25,name:'FENDER BENDER'},
 luxury:{w:49,h:78,cost:1800,hp:34,name:'LUXURY TAX'},
 island:{w:44,h:49,cost:50,hp:38,name:'CURB CHECK'},
 repair:{w:24,h:24,cost:0,hp:0,name:'FIELD REPAIR'}
};
let record=0;try{record=Number(localStorage.getItem('cartNarc.best.v1'))||0}catch{}
const CARTS = [
 {id:'standard',name:'Standard Issue',unlock:0,damage:1,speed:1,steer:1,wobble:1,body:'#67767e',grid:'#b9c7cd',handle:'#edbb50',description:'The original. Balanced handling.'},
 {id:'rust',name:'Rust Bucket',unlock:5000,damage:.82,speed:.94,steer:.84,wobble:1.35,body:'#8d684b',grid:'#bd8b60',handle:'#c5874f',description:'Tougher frame. More wheel wobble.'},
 {id:'speed',name:'Speed Demon',unlock:15000,damage:1.2,speed:1.16,steer:1.06,wobble:1.14,body:'#647d9e',grid:'#b9dcf7',handle:'#e8edf7',description:'Higher top speed. Fragile frame.'},
 {id:'heavy',name:'Heavy Hauler',unlock:30000,damage:.72,speed:.87,steer:.72,wobble:.85,body:'#74705e',grid:'#d7cfb1',handle:'#dfa96e',description:'Heavy-duty frame. Sluggish steering.'},
 {id:'tactical',name:'Tactical Cart',unlock:50000,damage:1.08,speed:1,steer:1.18,wobble:.48,body:'#3f5149',grid:'#91a59a',handle:'#ced4b8',description:'Precise steering, less wobble. Slightly weaker frame.'},
 {id:'gold',name:'Golden Cart',unlock:100000,damage:1,speed:1,steer:1,wobble:1,body:'#bd8641',grid:'#ffe7a6',handle:'#fff1a8',description:'Prestige finish with original balanced physics.'}
];
let selectedCart=CARTS[0],garageIndex=0;
try{const saved=CARTS.find(x=>x.id===localStorage.getItem('cartNarc.cart.v1')&&record>=x.unlock);if(saved)selectedCart=saved}catch{}
function cartDamage(base,spec=selectedCart){return Math.round(base*spec.damage)}
let mode='menu', game=null, sound=true,audio=null,noiseBuffer=null,last=0,keys=new Set(),pointer=null,scale=1;
try{sound=localStorage.getItem('cartNarc.sound.v2')!=='off'}catch{}
let roadOffset=0;const palette=['#738da2','#ac7760','#d3c9ad','#778e92','#bbc3c9'];
const input={target:180};
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function line(c,x,y,X,Y,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function ellipse(c,x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
function cart(c,x,y,angle=0,s=1,hero=true,spec=selectedCart){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
 ellipse(c,3,5,20,29,'#171b2050');
 for(const a of [-1,1])for(const b of [-1,1]){c.save();c.translate(a*17,b*19);if(a===1&&b===1&&hero)c.rotate(.48);rect(c,-4,-5,8,11,'#11171c');rect(c,-2,-3,4,7,'#626c71');c.restore()}
 rect(c,-16,-23,32,46,'#2c373d');rect(c,-14,-21,28,42,hero?spec.body:'#67767e');
 for(let i=-10;i<=10;i+=5)line(c,i,-20,i,20,hero?spec.grid:'#b9c7cd',1);
 for(let i=-16;i<=17;i+=7)line(c,-13,i,13,i,'#aabac1',1);
 c.strokeStyle='#e5e8dc';c.lineWidth=2;c.strokeRect(-16,-23,32,46);
 rect(c,-20,24,40,6,hero?spec.handle:'#9eabae');rect(c,-17,25,34,2,hero?'#ffe29a':'#d4dfda');
 if(hero){rect(c,-4,-18,8,6,'#ffe29a');rect(c,-3,-17,6,4,'#f1af43')}
 c.restore();
}
function fresh(){return {cartId:selectedCart.id,spec:selectedCart,x:180,vx:0,angle:0,score:0,hp:100,speed:152*selectedCart.speed,top:0,distance:0,time:0,spawn:0.2,objects:[],particles:[],floats:[],combo:0,comboTime:0,hits:0,shake:0,flash:0,wobble:0,wobbleTime:0,wallCooldown:0,nextRepair:12,shield:0,rattleTick:0,lastCrash:'The cart has been declared economically unrecoverable.'}}
function start(){game=fresh();window.cartNarcBoard?.start(game);input.target=180;keys.clear();pointer=null;mode='play';roadOffset=0;toggleOverlays();sync();last=performance.now();if(sound){unlockAudio();tone(330,660,.16,'triangle',.10)}}
function toggleOverlays(){ $('menu').hidden=mode!=='menu';$('pauseOverlay').hidden=mode!=='pause';$('end').hidden=mode!=='over';$('pause').disabled=mode!=='play';$('pause').style.opacity=mode==='play'?'1':'.45';$('menuBest').textContent=money(record);$('currentCart').textContent=selectedCart.name}
function home(){mode='menu';pointer=null;keys.clear();toggleOverlays();$('score').textContent='$0';$('mph').textContent='0';$('fill').style.width='100%';$('hp').textContent='100%';$('health').setAttribute('aria-valuenow',100)}
function pause(){if(mode!=='play')return;mode='pause';pointer=null;keys.clear();toggleOverlays()}
function resume(){if(mode!=='pause')return;mode='play';input.target=game.x;last=performance.now();toggleOverlays();if(sound)unlockAudio()}
function end(){if(mode!=='play')return;mode='over';pointer=null;const oldRecord=record;let best=game.score>record;if(best){record=game.score;try{localStorage.setItem('cartNarc.best.v1',String(record))}catch{}}
 $('finalScore').textContent=money(game.score);$('distance').textContent=Math.floor(game.distance)+' m';$('topSpeed').textContent=Math.round(game.top)+' MPH';$('hits').textContent=game.hits;$('newBest').textContent=best?'★ NEW PERSONAL BEST!':'BEST '+money(record);$('deathLine').textContent=game.lastCrash;$('shareStatus').textContent='';$('garageUnlock').textContent=CARTS.filter(x=>x.unlock>oldRecord&&x.unlock<=record).map(x=>'UNLOCKED: '+x.name).join(' • ');toggleOverlays();wreckSound();window.cartNarcBoard?.end(game)}
function sync(){if(!game)return;$('score').textContent=money(game.score);$('mph').textContent=Math.round(game.speed*.072);$('fill').style.width=game.hp+'%';$('hp').textContent=Math.ceil(game.hp)+'%';$('health').setAttribute('aria-valuenow',Math.ceil(game.hp));$('controlHint').innerHTML=game.shield>0?'<kbd class="shield-label">SHIELD ' + game.shield.toFixed(1) + 's</kbd>':game.wobbleTime>0?'<kbd>⚠ WHEEL WOBBLE!</kbd>':'<kbd>DRAG / ← →</kbd> to steer'}
function spawnRow(g){const lanes=[48,114,180,246,312]; const used=new Set();let n=Math.random()<Math.min(.75,.25+g.time/100)?2:1;if(g.time>55&&Math.random()<.3)n=3;
 const choices=['boxes','boxes','cans','display','cart','car','luxury','island'];
 for(let i=0;i<n;i++){let l=Math.floor(Math.random()*5);while(used.has(l))l=(l+1)%5;used.add(l);let t=choices[Math.floor(Math.random()*(g.time<10?6:8))];g.objects.push({type:t,x:lanes[l]+rand(-8,8),y:-60,color:palette[Math.floor(rand(0,palette.length))],hit:false,tilt:rand(-.07,.07)})}
 if(g.time>=g.nextRepair){let l=Math.floor(Math.random()*5);while(used.has(l))l=(l+1)%5;g.objects.push({type:'repair',x:lanes[l],y:-60,hit:false,tilt:0});g.nextRepair=g.time+rand(12,18)}
}
function hit(g,o){const t=TYPES[o.type];o.hit=true;if(o.type==='repair'){window.cartNarcBoard?.hit(g,'repair',0);const gain=Math.min(50,100-g.hp);g.hp+=gain;g.shield=2;g.floats.push({x:clamp(o.x,68,292),y:o.y-20,life:1.75,text:'+'+Math.round(gain)+'% INTEGRITY',name:'2 SECOND SHIELD',repair:true});repairSound();return}g.hits++;g.combo=g.comboTime>0?Math.min(5,g.combo+1):1;g.comboTime=2.2;
 const multiplier=g.combo;window.cartNarcBoard?.hit(g,o.type,multiplier);const value=t.cost*multiplier;g.score+=value;const blocked=g.shield>0&&t.hp>0,damage=blocked?0:cartDamage(t.hp,g.spec);g.hp=clamp(g.hp-damage,0,100);g.speed=Math.max(130*g.spec.speed,g.speed-damage*1.1);g.shake=t.hp>15?9:4;g.flash=t.hp>15?.17:0;
 g.floats.push({x:clamp(o.x,68,292),y:o.y-20,life:1.1,text:'+'+money(value)+(multiplier>1?' ×'+multiplier:''),name:blocked?'SHIELD BLOCKED':t.name,damage,repair:blocked});
 if(damage>15){g.lastCrash=o.type==='island'?'Defeated by municipal landscaping.':'The insurance adjuster is on the way.';g.vx+=g.x<o.x?-85:85}
 for(let i=0;i<12;i++)g.particles.push({x:o.x,y:o.y,vx:rand(-100,100),vy:rand(-120,70),life:rand(.2,.7),color:i%2?'#ffd279':'#e1e4d9',size:rand(2,5)});
 impactSound(o.type,g.combo);
}
function step(dt){const g=game;if(mode!=='play'||!g)return;g.time+=dt;g.shield=Math.max(0,g.shield-dt);g.speed=Math.min(540*g.spec.speed,g.speed+dt*(5.5+g.time*.018)*g.spec.speed);g.top=Math.max(g.top,g.speed*.072);g.distance+=g.speed*.03218688*dt;roadOffset=(roadOffset+g.speed*dt)%92;
 if(keys.has('ArrowLeft')||keys.has('a'))input.target-=245*dt;if(keys.has('ArrowRight')||keys.has('d'))input.target+=245*dt;input.target=clamp(input.target,22,338);
 g.wobbleTime=Math.max(0,g.wobbleTime-dt);if(g.time>5&&g.wobbleTime===0&&Math.random()<dt*.085){g.wobbleTime=rand(1.8,3.3)}
 g.rattleTick-=dt;if(g.rattleTick<=0){wheelSound(g);g.rattleTick=clamp(34/g.speed,.075,.24)}
 g.wobble+=dt*(5+g.speed*.008);let drift=Math.sin(g.wobble)*(g.wobbleTime>0?170:28+g.speed*.085);
 let accel=(input.target-g.x)*19*g.spec.steer+drift*g.spec.wobble-g.vx*7.3;g.vx=clamp(g.vx+accel*dt,-270,270);g.x+=g.vx*dt;g.angle=clamp(g.vx/380,-.58,.58)+Math.sin(g.wobble)*(g.wobbleTime>0?.11:.025);
 g.wallCooldown=Math.max(0,g.wallCooldown-dt);if(g.x<20||g.x>340){g.x=clamp(g.x,20,340);g.vx*=-.15;if(g.wallCooldown===0){window.cartNarcBoard?.hit(g,'curb',0);const damage=g.shield>0?0:cartDamage(4,g.spec);g.hp=Math.max(0,g.hp-damage);g.wallCooldown=.7;g.shake=4;if(damage)g.lastCrash='Ended by a parking lot curb.';g.floats.push({x:clamp(g.x,52,308),y:H-125,life:.9,text:'CURB',name:damage?'':'SHIELD BLOCKED',damage,repair:!damage});impactSound('island',1)}}
 g.spawn-=dt;if(g.spawn<=0){spawnRow(g);g.spawn=clamp(110/g.speed,.25,.83)+rand(.04,.15)}
 const py=H-95;
 for(const o of g.objects)o.y+=g.speed*dt;
 const contacts=g.objects.filter(o=>!o.hit&&Math.abs(g.x-o.x)<(TYPES[o.type].w/2+12)&&Math.abs(py-o.y)<(TYPES[o.type].h/2+18));
 // A repair touched on the same simulation step applies before impacts.
 for(const o of contacts.filter(o=>o.type==='repair'))hit(g,o);
 for(const o of contacts.filter(o=>o.type!=='repair')){hit(g,o);if(g.hp<=0)break}
 g.objects=g.objects.filter(o=>o.y<H+85&&!o.hit);
 g.comboTime=Math.max(0,g.comboTime-dt);if(g.comboTime===0)g.combo=0;
 for(const p of g.particles){p.x+=p.vx*dt;p.y+=(p.vy+g.speed*.35)*dt;p.life-=dt}g.particles=g.particles.filter(p=>p.life>0);
 for(const f of g.floats){f.y-=45*dt;f.life-=dt}g.floats=g.floats.filter(f=>f.life>0);g.shake=Math.max(0,g.shake-dt*30);g.flash=Math.max(0,g.flash-dt);if(g.hp<=0){sync();end()}
}
function vehicle(c,o){let t=TYPES[o.type],w=t.w,h=t.h;rect(c,-w/2+3,-h/2+4,w,h,'#1b222750');
 for(let x of [-1,1])for(let y of [-1,1])rect(c,x*(w/2-2)-3,y*(h/2-16)-7,6,14,'#151b20');
 rect(c,-w/2+3,-h/2,w-6,h,'#263039');rect(c,-w/2,-h/2+7,w,h-14,o.type==='luxury'?'#c8d5dd':o.color);
 rect(c,-w/2+3,-h/2+3,w-6,h-6,o.type==='luxury'?'#c8d5dd':o.color);rect(c,-w/2+6,-h/2+14,w-12,17,'#35454d');rect(c,-w/2+7,h/2-28,w-14,12,'#35454d');
 rect(c,-w/2+6,-h/2+15,w-12,3,'#7a929e');rect(c,-w/2+4,-h/2+3,8,4,'#fff2ba');rect(c,w/2-12,-h/2+3,8,4,'#fff2ba');rect(c,-w/2+4,h/2-7,8,4,'#d46f56');rect(c,w/2-12,h/2-7,8,4,'#d46f56');
}
function object(c,o){c.save();c.translate(o.x,o.y);c.rotate(o.tilt);switch(o.type){
 case'car':case'luxury':vehicle(c,o);break;
 case'cart':cart(c,0,0,.1,.78,false);break;
 case'boxes':rect(c,-16,-10,32,24,'#262c3150');rect(c,-13,-12,26,24,'#bb8545');rect(c,-13,-12,26,5,'#e5b870');rect(c,-3,-12,6,24,'#efd49b');rect(c,-10,5,9,4,'#604c36');break;
 case'cans':ellipse(c,3,5,16,18,'#21272d60');rect(c,-12,-14,24,30,'#3a5557');rect(c,-9,-12,3,24,'#698487');rect(c,-15,-16,30,6,'#94a4a0');rect(c,-6,-19,12,4,'#b4c0b8');break;
 case'display':rect(c,-23,-15,46,34,'#222a2c70');rect(c,-21,-17,42,34,'#a77b49');rect(c,-19,-15,38,28,'#dabb75');for(let i=0;i<6;i++)rect(c,-16+(i%3)*11,-12+Math.floor(i/3)*12,9,9,['#e9ad50','#c87955','#e9d6ae'][i%3]);break;
 case'repair':rect(c,-14,-13,28,27,'#202b38');rect(c,-12,-11,24,23,'#74c6ff');rect(c,-10,-9,20,4,'#bbecff');rect(c,-3,-7,6,16,'#183c67');rect(c,-8,-2,16,6,'#183c67');break;
 case'island':rect(c,-22,-24,44,48,'#252c2f');rect(c,-20,-22,40,44,'#9ea9a2');rect(c,-16,-18,32,36,'#747e69');ellipse(c,0,0,15,17,'#455d50');ellipse(c,-5,-6,10,10,'#72875f');break;
 }c.restore()}
function targetLabel(c,o,g){
 const t=TYPES[o.type],repair=o.type==='repair',danger=t.hp>=20;
 if(o.y<0||o.y>H-32)return;
 // Float compact arcade lettering under the target, without an opaque card.
 const lane=48+66*clamp(Math.round((o.x-48)/66),0,4);
 const x=(o.x+lane)/2,y=o.y+t.h/2+4;
 const nextCombo=g.comboTime>0?Math.min(5,g.combo+1):1;
 const upper=repair?'REPAIR':(danger?'! ':'')+money(t.cost*nextCombo);
 const damage=cartDamage(t.hp,g.spec);const lower=repair?'+50%':damage===0?'NO DAMAGE':'−'+damage+'% HP';
 c.save();c.textAlign='center';c.lineJoin='round';c.strokeStyle='#20262c';
 c.font='900 12px monospace';c.lineWidth=3;c.strokeText(upper,x,y+10);
 c.fillStyle=repair?'#a9e5ff':danger?'#ffb477':'#ffdb78';c.fillText(upper,x,y+10);
 c.font='800 9px monospace';c.lineWidth=2.5;c.strokeText(lower,x,y+21);
 c.fillStyle=repair?'#a9e5ff':danger?'#ffdfc8':'#f4f5f2';c.fillText(lower,x,y+21);
 c.restore();
}
function road(c){rect(c,0,0,W,H,'#50575c');rect(c,0,0,15,H,'#30383c');rect(c,345,0,15,H,'#30383c');rect(c,15,0,3,H,'#c0b181');rect(c,342,0,3,H,'#c0b181');
 for(let y=-92+roadOffset;y<H;y+=92){rect(c,18,y,56,2,'#d5bd79');rect(c,286,y,56,2,'#d5bd79');rect(c,179,y+17,2,17,'#a4a9a0');rect(c,23,y+24,3,3,'#61686b');rect(c,263,y+48,2,2,'#687075');rect(c,107,y+68,5,2,'#42494d');rect(c,329,y+11,2,3,'#687075')}
}
function draw(){const c=ctx;const g=game;c.setTransform(cv.width/W,0,0,cv.height/H,0,0);c.imageSmoothingEnabled=false;c.save();if(g&&g.shake>0&&mode==='play')c.translate(rand(-g.shake,g.shake),rand(-g.shake,g.shake));road(c);
 if(g&&(mode==='play'||mode==='pause'||mode==='over')){for(const o of g.objects)object(c,o);for(const o of g.objects)targetLabel(c,o,g);for(const p of g.particles){c.globalAlpha=clamp(p.life*3,0,1);rect(c,p.x,p.y,p.size,p.size,p.color)}c.globalAlpha=1;
 if(g.speed>280){for(let i=0;i<7;i++){let x=30+i*50,y=(i*79+roadOffset*3)%H;line(c,x,y,x,y+16,'#a9b5b660',1)}}
 if(g.shield>0){c.save();c.strokeStyle=Math.sin(g.time*24)>0?'#c6f2ff':'#6abfff';c.lineWidth=3;c.beginPath();c.ellipse(g.x,H-95,27,36,0,0,Math.PI*2);c.stroke();c.restore()}
 cart(c,g.x,H-95,g.angle,1.08,true,g.spec);if(g.wobbleTime>0){for(let i=0;i<3;i++)rect(c,g.x+21+i*4,H-80+i*5,3,3,'#ffcb67')}
 for(const f of g.floats){c.globalAlpha=clamp(f.life*2,0,1);c.font='900 16px monospace';c.textAlign='center';c.lineWidth=4;c.strokeStyle='#22272a';c.strokeText(f.text,f.x,f.y);c.fillStyle=f.repair?'#a9e2ff':'#ffe096';c.fillText(f.text,f.x,f.y);c.font='bold 11px monospace';let detail=f.damage?'−'+f.damage+'% INTEGRITY':f.name;c.strokeText(detail,f.x,f.y+14);c.fillStyle=f.damage?'#fff1dc':f.repair?'#a9e2ff':'#ffe096';c.fillText(detail,f.x,f.y+14);if(f.damage&&f.name){c.font='bold 9px monospace';c.strokeText(f.name,f.x,f.y+26);c.fillText(f.name,f.x,f.y+26)}}c.globalAlpha=1;
 if(g.combo>1){c.textAlign='center';c.font='bold 14px monospace';c.fillStyle='#ffdb7b';c.fillText('COMBO ×'+g.combo,W/2,26)}
 if(g.flash>0)rect(c,0,0,W,H,'#f9df9730');
 }else{object(c,{type:'car',x:50,y:105,color:'#7c9ba7',tilt:0});object(c,{type:'display',x:275,y:260,tilt:.03});object(c,{type:'car',x:310,y:440,color:'#c2ada2',tilt:0});cart(c,180,420,-.1,1.3)}
 c.restore();
}
function frame(now){let dt=clamp((now-last)/1000,0,.05);last=now;if(mode==='play'){// fixed small substeps prevent high-speed tunneling
 let remain=dt;while(remain>0&&mode==='play'){let u=Math.min(remain,1/120);step(u);remain-=u}sync();
 }draw();requestAnimationFrame(frame)}
function resize(){const r=cv.getBoundingClientRect();const d=Math.min(2,devicePixelRatio||1);cv.width=Math.max(1,Math.round(r.width*d));cv.height=Math.max(1,Math.round(r.height*d));draw()}
// All sound is synthesized in the browser; no downloads or music.
function unlockAudio(){
 if(!sound)return null;
 try{if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;audio=new AC();noiseBuffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.6),audio.sampleRate);const samples=noiseBuffer.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1}
 if(audio.state==='suspended')audio.resume().catch(()=>{});return audio}catch{return null}
}
function tone(f1,f2,len,wave,vol,delay=0){
 const a=audio;if(!sound||!a||a.state!=='running')return;
 try{let t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=wave;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+len);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.005);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+len+.01);o.onended=()=>{o.disconnect();g.disconnect()}}catch{}
}
function noise(len,vol,frequency,type='bandpass',delay=0){
 const a=audio;if(!sound||!a||a.state!=='running'||!noiseBuffer)return;
 try{let t=a.currentTime+delay,n=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();n.buffer=noiseBuffer;f.type=type;f.frequency.value=frequency;f.Q.value=.9;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+len);n.connect(f);f.connect(g);g.connect(a.destination);n.start(t,rand(0,.08));n.stop(t+len);n.onended=()=>{n.disconnect();f.disconnect();g.disconnect()}}catch{}
}
function wheelSound(g){if(!sound||!audio)return;let intensity=g.speed/540;noise(.035+intensity*.025,.025+intensity*.018,850+intensity*1400);tone(210+intensity*140,120,.035,'triangle',.018);if(g.wobbleTime>0){noise(.07,.045,2800);tone(690,370,.06,'triangle',.022)}}
function impactSound(type,combo){
 if(type==='boxes'||type==='display'){noise(.12,.19,850,'lowpass');noise(.075,.09,2600,'highpass');tone(140,55,.09,'triangle',.1)}
 else if(type==='car'||type==='luxury'||type==='island'){noise(.3,.27,800,'lowpass');noise(.18,.18,2300);tone(95,38,.25,'sawtooth',.18);tone(660,170,.19,'triangle',.08,.04)}
 else{noise(.17,.17,2200);tone(410,160,.18,'triangle',.14);tone(780,320,.1,'triangle',.06,.045)}
 tone(420+combo*90,620+combo*120,.11,'square',.045,.055);
}
function repairSound(){tone(330,440,.12,'triangle',.12);tone(440,660,.12,'triangle',.12,.09);tone(660,990,.15,'triangle',.13,.18);tone(990,1320,.22,'triangle',.11,.3)}
function wreckSound(){noise(.5,.26,1300,'lowpass');tone(130,33,.45,'sawtooth',.18);tone(300,110,.25,'triangle',.1,.15)}
function paintSound(){const b=$('sound');b.setAttribute('aria-pressed',String(sound));b.textContent=sound?'♫':'♪';b.style.color=sound?'#ffd263':'';b.title=sound?'Mute sound':'Enable sound'}
cv.addEventListener('pointerdown',e=>{if(mode!=='play')return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX,target:game.x};input.target=game.x;cv.setPointerCapture(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId||mode!=='play')return;let r=cv.getBoundingClientRect();input.target=clamp(pointer.target+(e.clientX-pointer.x)*W/r.width,20,340)});
for(let event of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(event,e=>{if(pointer&&pointer.id===e.pointerId)pointer=null});
window.addEventListener('keydown',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowLeft','ArrowRight','a','d','Escape'].includes(k)){if(mode==='play'||mode==='pause')e.preventDefault();if(k==='Escape'){if(!e.repeat){if(mode==='play')pause();else if(mode==='pause')resume()}}else keys.add(k)}});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));window.addEventListener('blur',()=>{keys.clear();pointer=null;if(mode==='play')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});
$('start').onclick=start;$('again').onclick=start;$('restartPause').onclick=start;$('pause').onclick=pause;$('resume').onclick=resume;$('home').onclick=home;$('quit').onclick=home;
$('sound').onclick=()=>{sound=!sound;try{localStorage.setItem('cartNarc.sound.v2',sound?'on':'off')}catch{}paintSound();if(sound){unlockAudio();tone(440,660,.12,'triangle',.1)}};paintSound();
$('share').onclick=async()=>{let phrase='I caused '+money(game.score)+' in property damage with an $89 shopping cart in CART NARC. Beat that!';try{if(navigator.share){await navigator.share({title:'Cart Narc',text:phrase});$('shareStatus').textContent='Challenge shared.'}else{await navigator.clipboard.writeText(phrase);$('shareStatus').textContent='Challenge copied.'}}catch(e){if(e.name==='AbortError')return;try{let a=document.createElement('textarea');a.value=phrase;document.body.appendChild(a);a.select();let ok=document.execCommand('copy');a.remove();$('shareStatus').textContent=ok?'Challenge copied.':phrase}catch{$('shareStatus').textContent=phrase}}};
function drawGarage(){
 const spec=CARTS[garageIndex],locked=record<spec.unlock;
 $('garageName').textContent=spec.name;
 $('garageDescription').textContent=spec.description;
 $('garageIndex').textContent=(garageIndex+1)+' / '+CARTS.length;
 $('garageDurability').textContent=spec.damage===1?'Standard':Math.round((1-spec.damage)*100)>0?Math.round((1-spec.damage)*100)+'% less damage':Math.round((spec.damage-1)*100)+'% more damage';
 $('garageSpeed').textContent=Math.round(540*spec.speed*.072)+' MPH';
 $('garageSteering').textContent=Math.round(spec.steer*100)+'%';
 $('garageWobble').textContent=Math.round(spec.wobble*100)+'%';
 $('garageRequirement').textContent=locked?'UNLOCK AT '+money(spec.unlock)+' • '+money(record)+' / '+money(spec.unlock):spec.id===selectedCart.id?'EQUIPPED':'UNLOCKED';
 $('equipCart').disabled=locked||spec.id===selectedCart.id;
 $('equipCart').textContent=locked?'LOCKED':spec.id===selectedCart.id?'EQUIPPED':'EQUIP CART';
 const p=$('garagePreview'),cx=p.getContext('2d');cx.clearRect(0,0,p.width,p.height);rect(cx,15,10,230,126,'#313a42');
 for(let y=12;y<138;y+=32)line(cx,22,y,238,y,'#48515a',1);
 cart(cx,130,73,-.15,2.05,true,spec);
}
function refreshLogo(){const cx=$('logoCart').getContext('2d');cx.clearRect(0,0,150,108);line(cx,12,88,138,88,'#4d575b',2);line(cx,5,36,35,36,'#b4a17b',2);line(cx,9,50,30,50,'#b4a17b',2);cart(cx,79,51,-.24,1.65,true,selectedCart);for(let i=0;i<5;i++)rect(cx,106+i*6,84-i*4,3,3,'#ffc763')}
$('openGarage').onclick=()=>{if(mode!=='menu')return;garageIndex=CARTS.indexOf(selectedCart);$('menu').hidden=true;$('garage').hidden=false;drawGarage();$('closeGarage').focus()};
$('garagePrev').onclick=()=>{garageIndex=(garageIndex+CARTS.length-1)%CARTS.length;drawGarage()};
$('garageNext').onclick=()=>{garageIndex=(garageIndex+1)%CARTS.length;drawGarage()};
$('equipCart').onclick=()=>{const spec=CARTS[garageIndex];if(record<spec.unlock)return;selectedCart=spec;try{localStorage.setItem('cartNarc.cart.v1',spec.id)}catch{}refreshLogo();drawGarage();$('currentCart').textContent=spec.name};
$('closeGarage').onclick=()=>{$('garage').hidden=true;$('menu').hidden=false;$('openGarage').focus()};
const lc=$('logoCart').getContext('2d');lc.imageSmoothingEnabled=false;line(lc,12,88,138,88,'#4d575b',2);line(lc,5,36,35,36,'#b4a17b',2);line(lc,9,50,30,50,'#b4a17b',2);cart(lc,79,51,-.24,1.65);for(let i=0;i<5;i++)rect(lc,106+i*6,84-i*4,3,3,'#ffc763');
window.addEventListener('resize',resize);if(window.ResizeObserver)new ResizeObserver(resize).observe(cv);home();resize();requestAnimationFrame(frame);
