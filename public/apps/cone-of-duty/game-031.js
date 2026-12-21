'use strict';
const $=id=>document.getElementById(id),cv=$('game'),c=cv.getContext('2d'),W=400,H=640,FOCAL=438,HORIZON=204,CAM=7.3,PLAYER_Z=9.7,LANES=[-2.55,0,2.55],ROAD=4.1;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t,choose=a=>a[Math.floor(Math.random()*a.length)],rand=(a,b)=>a+Math.random()*(b-a),ease=t=>t*t*(3-2*t);
const ranks=[{time:0,name:'Private Cone'},{time:8,name:'Corporal Cone'},{time:15,name:'Sergeant Cone'},{time:25,name:'Staff Sergeant'},{time:38,name:'Sergeant Major'},{time:55,name:'General Cone'}];
const skins=[{name:'Standard',time:0,base:'#e8752d',dark:'#99401d',stripe:'#f7e1ba'},{name:'Tactical',time:8,base:'#8a9274',dark:'#465140',stripe:'#d9d9bd'},{name:'Veteran',time:25,base:'#b0956f',dark:'#5a5147',stripe:'#f2dabe'},{name:'Ceremonial Gold',time:55,base:'#e3b450',dark:'#806026',stripe:'#fff2bd'},{name:'Black Ops',time:91,base:'#434d63',dark:'#232834',stripe:'#bbd6ed'},{name:'Platinum',time:127,base:'#d3dce5',dark:'#727f91',stripe:'#fff9e4'}];
let saved=0,bestScore=0,equipped=0,muted=false;try{saved=Math.max(0,Number(localStorage.getItem('coneDuty.best.v2'))||0);bestScore=Math.max(0,Number(localStorage.getItem('coneDuty.score.v2'))||0);equipped=clamp(Number(localStorage.getItem('coneDuty.skin.v2'))||0,0,skins.length-1);if(saved<skins[equipped].time)equipped=0;muted=localStorage.getItem('coneDuty.sound.v1')==='off'}catch{}
let mode='menu',g=null,last=0,held=new Map(),keys=new Set(),audio=null,master=null,noise=null,musicIndex=0,musicTimer=0,trackBuffer=null,trackLoading=false,trackFailed=false,trackNode=null,trackGain=null,trackOffset=0,trackStarted=0,clock=0,raf=0,dpr=1;
function rankAt(t){if(t>=55){const stars=1+Math.floor((t-55)/18);return{time:55+(stars-1)*18,name:'General Cone ★'+stars,index:5+stars-1,next:55+stars*18}}const index=ranks.findLastIndex(r=>t>=r.time);return{...ranks[index],index,next:ranks[index+1].time}}
function timeStr(t){t=Math.max(0,t);let n=Math.floor(t*10),seconds=Math.floor(n/10);return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')+'.'+n%10}
function project(x,y,z){const s=FOCAL/Math.max(1,z);return{x:W/2+x*s,y:HORIZON+(CAM-y)*s,s}}
function polygon(points,fill,stroke=null,width=1){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}}
function worldPoly(points,fill,stroke=null){polygon(points.map(p=>project(...p)),fill,stroke)}
function ellipse(x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);c.fillStyle=color;c.fill()}
function line(x,y,X,Y,col,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function shades(hex,f){const n=parseInt(hex.slice(1),16);return 'rgb('+[n>>16&255,n>>8&255,n&255].map(x=>Math.round(clamp(x*f,0,255))).join(',')+')'}
function fogColor(hex,z){let f=clamp((z-25)/155,0,.78);let n=parseInt(hex.slice(1),16),m=weather().fog;return 'rgb('+[n>>16&255,n>>8&255,n&255].map((v,i)=>Math.round(mix(v,m[i],f))).join(',')+')'}
function groundStrip(x1,x2,z1,z2,color){worldPoly([[x1,0,z1],[x2,0,z1],[x2,0,z2],[x1,0,z2]],color)}
const environments=[{name:'DUSK',sky:['#242f55','#735d76','#f6b77f'],fog:[129,114,125],road:'#46434b',shoulder:'#6e605f',land:'#463f4a',hill:'#434652',far:'#727080',light:'#ffd69a'},{name:'NIGHT',sky:['#10192e','#263b55','#567083'],fog:[58,75,91],road:'#303742',shoulder:'#50545c',land:'#29343e',hill:'#2a3949',far:'#43566b',light:'#b4d9f4'},{name:'RAIN',sky:['#1d2d40','#45596b','#8196a1'],fog:[92,112,126],road:'#313f4a',shoulder:'#5c727a',land:'#374851',hill:'#344754',far:'#637784',light:'#c3e4f0'}];
function weather(){return environments[g?Math.floor(g.t/23)%environments.length:0]}
const grit=Array.from({length:220},(_,i)=>({x:((i*71.493)%8)-4,z:2+(i*29.317)%150,a:.04+(i%7)*.018,w:.018+(i%4)*.012}));
const skyline=Array.from({length:19},(_,i)=>({x:i*25-15,h:12+22*Math.sin(i*1.8)+13*Math.sin(i*.6),w:19+(i*7)%22}));
let backCache=null,backKey='',surfaceTexture=null;
function makeTexture(){
 const a=document.createElement('canvas');a.width=W;a.height=H;const t=a.getContext('2d'),pixels=t.createImageData(W,H);let seed=24681;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let r=seed>>>24,k=(y*W+x)*4;pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=r>126?239:12;pixels.data[k+3]=Math.floor((Math.abs(r-126)/126)*mix(3,30,clamp((y-HORIZON)/(H-HORIZON),0,1)))}
 t.putImageData(pixels,0,0);return a
}
function landscape(){const e=weather();let sky=c.createLinearGradient(0,0,0,HORIZON+35);e.sky.forEach((v,i)=>sky.addColorStop(i/2,v));c.fillStyle=sky;c.fillRect(0,0,W,H);
 if(e.name==='DUSK'){let sun=c.createRadialGradient(285,145,1,285,145,82);sun.addColorStop(0,'#fff1bdcc');sun.addColorStop(.3,'#ffc27b70');sun.addColorStop(1,'#ffa36b00');c.fillStyle=sun;c.fillRect(190,52,190,185);ellipse(285,145,22,22,'#ffd8a0')}
 // Layered, soft atmospheric cloud banks. The road remains the focal point.
 if(e.name!=='NIGHT'){for(let i=0;i<12;i++){const x=(i*103+23)%460-30,y=39+(i*29)%108,r=51+(i%4)*12;const gr=c.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,e.name==='DUSK'?'#ffd0a322':'#d5e1e52a');gr.addColorStop(1,'#d5e1e500');c.save();c.translate(x,y);c.scale(1,.19);c.fillStyle=gr;c.translate(-x,-y);c.fillRect(x-r,y-r,r*2,r*2);c.restore()}}
 if(e.name==='NIGHT'){for(let i=0;i<29;i++){const x=(i*47.19)%W,y=12+(i*27.31)%145;ellipse(x,y,.6+(i%3)*.2,.6,'#e0e8f18a')}}
 for(let j=0;j<2;j++){let pts=[{x:0,y:HORIZON+15}];for(let x=0;x<=W+10;x+=9)pts.push({x,y:HORIZON-12-j*5-((Math.sin(x*.018+j*3)+1)*14+Math.sin(x*.062+j*7)*8)});pts.push({x:W,y:HORIZON+15});polygon(pts,j?e.hill:e.far)}
 const terrain=c.createLinearGradient(0,HORIZON,0,H);terrain.addColorStop(0,e.far);terrain.addColorStop(.35,e.land);terrain.addColorStop(1,shades(e.land,.55));c.fillStyle=terrain;c.fillRect(0,HORIZON,W,H-HORIZON);
 // Vegetation silhouettes and dusty roadside mounds.
 for(let i=0;i<41;i++){const side=i%2?1:-1,z=7+((i*13.73)%150),x=side*(6.25+(i*1.193)%20),p=project(x,0,z),r=p.s*(.4+(i%4)*.22);if(p.x<-r||p.x>W+r||p.y>H+r)continue;ellipse(p.x,p.y,r*1.2,r*.3,'#151d2584');for(let j=0;j<4;j++)ellipse(p.x+(j-1.5)*r*.31,p.y-r*(.28+(j%2)*.19),r*.47,r*.51,j%2?shades(e.land,.74):shades(e.hill,.7));}

 for(const b of skyline){const y=HORIZON-6; if(b.x>145&&b.x<255)continue;c.fillStyle=e.hill;c.fillRect(b.x,y-b.h,b.w,b.h+7);if(e.name!=='DUSK'){c.fillStyle='#e8b98288';for(let l=0;l<3;l++)c.fillRect(b.x+5+l*6,y-b.h+7,2,3)}}
 const zfar=180,znear=1.8;groundStrip(-5.5,5.5,znear,zfar,e.shoulder);groundStrip(-ROAD,ROAD,znear,zfar,e.road);
 const roadGlow=c.createLinearGradient(0,HORIZON,0,H);roadGlow.addColorStop(0,'#b5a5a22c');roadGlow.addColorStop(.65,'#09121610');roadGlow.addColorStop(1,'#09121664');worldPoly([[-ROAD,0,znear],[ROAD,0,znear],[ROAD,0,zfar],[-ROAD,0,zfar]],roadGlow);
 // Fine-grain asphalt texture is generated once, then baked into the background.
 if(!surfaceTexture)surfaceTexture=makeTexture();c.save();const outline=[project(-ROAD,0,znear),project(ROAD,0,znear),project(ROAD,0,zfar),project(-ROAD,0,zfar)];c.beginPath();outline.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.clip();c.drawImage(surfaceTexture,0,0,W,H);c.restore();
 for(let z=8;z<120;z+=16){let x=1.8*Math.sin(z*.52),a=project(x,.005,z),b=project(x+.13,.005,z+2.2),d=project(x-.08,.005,z+4.1);line(a.x,a.y,b.x,b.y,'#1c242c50',Math.max(.6,a.s*.013));line(b.x,b.y,d.x,d.y,'#1c242c45',Math.max(.6,b.s*.012))}
 // Tire polishing on wet asphalt, and faint wheel tracks on dry asphalt.
 for(const x of [-3.15,-1.95,-.61,.61,1.95,3.15])groundStrip(x-.15,x+.15,2.5,160,e.name==='RAIN'?'#b1c5d015':'#11182016');
 for(const x of [-ROAD+.1,ROAD-.1])groundStrip(x-.035,x+.035,znear,zfar,'#e8c26dc7');
 for(let z=3;z<170;z+=10){const zn=z,zf=z+4.9;for(const x of [-1.275,1.275])groundStrip(x-.045,x+.045,zn,zf,e.name==='RAIN'?'#cbd3c8c0':'#e7e0ceb7')}
 for(const o of grit){let p=project(o.x,0,o.z);if(p.y<H&&p.y>HORIZON)ellipse(p.x,p.y,clamp(p.s*o.w,.35,2),.45,'rgba(226,219,197,'+o.a+')')}
 // Steel crash barriers at the shoulders with visible post geometry.
 for(const side of [-1,1]){const x=side*5.45;worldPoly([[x-.025,.43,3],[x+.025,.43,3],[x+.025,.43,160],[x-.025,.43,160]],'#222b35');worldPoly([[x,.43,3],[x,.62,3],[x,.62,160],[x,.43,160]],'#879299');worldPoly([[x,.53,3],[x,.57,3],[x,.57,160],[x,.53,160]],'#c2c3ba80');for(let z=4;z<160;z+=6){const p=project(x,0,z),a=project(x,.61,z);line(p.x,p.y,a.x,a.y,'#48515a',Math.max(1,p.s*.045))}}
 for(let z=7;z<155;z+=12){for(const side of [-1,1]){const x=side*5.1;groundStrip(x-.23,x+.23,z,z+.9,'#21252b88');const p=project(x,0,z),top=project(x,.7,z);line(p.x,p.y,top.x,top.y,'#1e242c',Math.max(1,p.s*.085));line(top.x-p.s*.1,top.y,top.x+p.s*.1,top.y,'#ffb66d',Math.max(1,p.s*.09));}}
 for(const side of [-1,1])for(let z=13;z<145;z+=23){const x=side*6.4,foot=project(x,0,z),top=project(x,5,z),arm=project(x-side*.9,5,z);line(foot.x,foot.y,top.x,top.y,'#272d38',Math.max(1,foot.s*.07));line(top.x,top.y,arm.x,arm.y,'#282d37',Math.max(1,foot.s*.07));ellipse(arm.x,arm.y,Math.max(1,foot.s*.12),Math.max(.7,foot.s*.04),e.light);if(e.name!=='DUSK'){let r=Math.max(4,foot.s*.65),gr=c.createRadialGradient(arm.x,arm.y,0,arm.x,arm.y,r);gr.addColorStop(0,'#ffecb354');gr.addColorStop(1,'#ffecb300');c.fillStyle=gr;c.fillRect(arm.x-r,arm.y-r,r*2,r*2)}}
 // Roadwork signs and staggered barrels provide parallax detail.
 for(const [x,z] of [[-5.9,19],[5.7,30],[-5.7,58],[5.7,86]]){const p=project(x,0,z),a=project(x,1.25,z);line(p.x,p.y,a.x,a.y,'#242b32',Math.max(1,p.s*.07));const s=a.s*.48;polygon([{x:a.x,y:a.y-s},{x:a.x+s,y:a.y},{x:a.x,y:a.y+s},{x:a.x-s,y:a.y}],'#dc934d','#332c29',Math.max(1,s*.08));line(a.x-s*.32,a.y+s*.1,a.x+s*.32,a.y-s*.2,'#312c2a',Math.max(1,s*.12))}
}
const types={sedan:{w:1.78,l:3.7,h:1.13,hood:.57,roof:1.15,colors:['#8c9aac','#b9b7a7','#a44b42','#556d71']},pickup:{w:1.98,l:4.6,h:1.55,hood:.83,roof:1.62,colors:['#7d8d9d','#a7967b','#6e7771','#424c62']},semi:{w:2.2,l:6.0,h:2.8,hood:1.08,roof:2.42,colors:['#c7c3b6','#7b8a9c','#a78765']},van:{w:1.95,l:4.4,h:1.85,hood:.84,roof:1.9,colors:['#c2c4c5','#8e9c9b','#7b87a3']},barrier:{w:1.92,l:1.0,h:.7,hood:.6,roof:.65,colors:['#e19c4c']}};
function prism(x,z,w,l,y0,y1,color){const r=w/2,front=z-l/2,back=z+l/2;worldPoly([[x-r,y0,back],[x-r,y0,front],[x-r,y1,front],[x-r,y1,back]],shades(color,.65));worldPoly([[x+r,y0,back],[x+r,y0,front],[x+r,y1,front],[x+r,y1,back]],shades(color,.85));worldPoly([[x-r,y1,front],[x+r,y1,front],[x+r,y1,back],[x-r,y1,back]],shades(color,1.11));worldPoly([[x-r,y0,front],[x+r,y0,front],[x+r,y1,front],[x-r,y1,front]],color)}
function car(v){const t=types[v.kind],x=v.x,z=v.z,front=z-t.l/2;if(front<1.6||project(x,t.roof,front).y>H+110&&project(x,t.roof,z+t.l/2).y>H+110)return;const s=project(x,0,z).s,p=project(x,0,z);ellipse(p.x,p.y,s*t.w*.66,s*t.l*.13,'#080c1266');
 if(v.kind==='barrier'){prism(x,z,t.w,.8,0,.7,'#c27b36');for(let i=0;i<5;i++){let lx=x-t.w/2+i*t.w/5;worldPoly([[lx,.1,front+.02],[lx+.12,.1,front+.02],[lx+.43,.65,front+.02],[lx+.31,.65,front+.02]],'#f5e1b0')}ellipse(project(x,.83,z).x,project(x,.83,z).y,s*.15,s*.1,'#ffb766');return}
 // Headlamp reflections on the asphalt, tapering toward the cone.
 if(weather().name!=='DUSK'||z<55)for(const side of [-1,1]){let lx=x+side*t.w*.33,near=Math.max(2,front-9);const a=project(lx,0,front),b=project(lx,0,near),beam=c.createLinearGradient(a.x,a.y,b.x,b.y);beam.addColorStop(0,weather().name==='RAIN'?'#c7e8ff70':'#ffe2a64a');beam.addColorStop(1,'#ffe2a600');worldPoly([[lx-.12,0,front],[lx+.12,0,front],[lx+.82,0,near],[lx-.82,0,near]],beam)}
 for(const side of [-1,1])for(const dz of [-t.l*.31,t.l*.27]){const a=project(x+side*t.w*.48,.25,z+dz);ellipse(a.x,a.y,a.s*.19,a.s*.29,'#141a21');ellipse(a.x,a.y,a.s*.08,a.s*.13,'#656b71')}
 let color=v.color;
 if(v.kind==='semi'){const cabL=2.05,trailerL=t.l-cabL;prism(x,z+cabL/2,t.w,trailerL,.3,2.8,'#929fa7');prism(x,front+cabL/2,t.w,cabL,.28,t.roof,color)}else{prism(x,z,t.w,t.l,.24,t.hood,color);
 const roofX=t.w*.40,cabFront=z-t.l*.14,cabBack=z+t.l*(v.kind==='pickup'?.16:.36),rf=cabFront+.43,rb=cabBack-.22;
 worldPoly([[x-roofX,t.hood,cabFront],[x+roofX,t.hood,cabFront],[x+roofX*.88,t.roof,rf],[x-roofX*.88,t.roof,rf]],'#273b4c');
 worldPoly([[x-roofX,t.hood,cabFront],[x-roofX*.88,t.roof,rf],[x-roofX*.88,t.roof,rb],[x-roofX,t.hood,cabBack]],shades(color,.78));
 worldPoly([[x+roofX,t.hood,cabFront],[x+roofX*.88,t.roof,rf],[x+roofX*.88,t.roof,rb],[x+roofX,t.hood,cabBack]],'#3d4b56');
 worldPoly([[x-roofX*.88,t.roof,rf],[x+roofX*.88,t.roof,rf],[x+roofX*.88,t.roof,rb],[x-roofX*.88,t.roof,rb]],shades(color,1.13));
 worldPoly([[x-roofX*.78,t.roof-.06,rf-.02],[x+roofX*.8,t.roof-.06,rf-.02],[x+roofX*.55,t.roof-.17,rf-.14],[x-roofX*.8,t.roof-.17,rf-.14]],'#d8e4ee54');
 if(v.kind==='pickup'){worldPoly([[x-t.w*.35,t.hood+.006,z+t.l*.21],[x+t.w*.35,t.hood+.006,z+t.l*.21],[x+t.w*.35,t.hood+.006,z+t.l*.46],[x-t.w*.35,t.hood+.006,z+t.l*.46]],'#29343d')}}
 const faceZ=front-.015,headY=t.hood*.76;worldPoly([[x-t.w*.45,.29,faceZ],[x+t.w*.45,.29,faceZ],[x+t.w*.45,headY,faceZ],[x-t.w*.45,headY,faceZ]],'#202a31');
 if(v.kind==='semi'){worldPoly([[x-t.w*.40,1.35,faceZ],[x+t.w*.4,1.35,faceZ],[x+t.w*.4,2.1,faceZ],[x-t.w*.40,2.1,faceZ]],'#30485b');line(project(x,1.35,faceZ).x,project(x,1.35,faceZ).y,project(x,2.1,faceZ).x,project(x,2.1,faceZ).y,'#8f9daa',Math.max(1,s*.025))}
 for(let k=0;k<3;k++){const a=project(x-t.w*.20,.37+k*.07,faceZ),b=project(x+t.w*.20,.37+k*.07,faceZ);line(a.x,a.y,b.x,b.y,'#73808a',Math.max(.5,s*.015))}
 for(const side of [-1,1]){const l=project(x+side*t.w*.35,headY-.07,faceZ);let r=Math.max(1,l.s*.15);ellipse(l.x,l.y,r,r*.44,'#fff1c0');let glow=c.createRadialGradient(l.x,l.y,0,l.x,l.y,r*3.8);glow.addColorStop(0,'#fff2c8a9');glow.addColorStop(1,'#fff2c800');c.fillStyle=glow;c.fillRect(l.x-r*4,l.y-r*4,r*8,r*8)}
 if(v.kind!=='semi'){const plate=project(x,.25,faceZ);c.fillStyle='#dcd5c0';c.fillRect(plate.x-plate.s*.13,plate.y-plate.s*.033,plate.s*.26,plate.s*.066)}
}
function cone(x,z,hop=0,lean=0,skin=skins[equipped],flatten=0){let p=project(x,0,z),s=p.s;ellipse(p.x,p.y,s*.75,s*.22,'#080e16a3');c.save();c.translate(p.x,p.y-hop*s);c.rotate(lean);c.scale(s,s*(1-flatten*.78));const base=[{x:-.63,y:.02},{x:.64,y:.02},{x:.52,y:-.23},{x:-.52,y:-.23}];polygon(base,'#171c25','#494b47',.025);polygon([{x:-.49,y:-.22},{x:.49,y:-.22},{x:.43,y:-.3},{x:-.43,y:-.3}],skin.dark);
 const grad=c.createLinearGradient(-.4,0,.43,0);grad.addColorStop(0,skin.dark);grad.addColorStop(.37,skin.base);grad.addColorStop(.61,shades(skin.base,1.25));grad.addColorStop(1,skin.dark);c.beginPath();c.moveTo(-.43,-.28);c.lineTo(-.125,-1.49);c.quadraticCurveTo(0,-1.57,.125,-1.49);c.lineTo(.43,-.28);c.quadraticCurveTo(0,-.17,-.43,-.28);c.fillStyle=grad;c.fill();
 function stripe(y1,y2){const r=y=>mix(.43,.125,(-y-.28)/1.21);const grad=c.createLinearGradient(-.4,0,.4,0);grad.addColorStop(0,'#817b70');grad.addColorStop(.46,skin.stripe);grad.addColorStop(.66,'#fff6df');grad.addColorStop(1,'#a6a094');c.beginPath();c.moveTo(-r(y1),y1);c.quadraticCurveTo(0,y1+.07,r(y1),y1);c.lineTo(r(y2),y2);c.quadraticCurveTo(0,y2+.065,-r(y2),y2);c.closePath();c.fillStyle=grad;c.fill()}
 stripe(-.49,-.74);stripe(-.9,-1.13);ellipse(0,-1.49,.124,.045,'#492c23');ellipse(0,-1.5,.077,.028,skin.base);line(-.36,-.29,-.12,-1.39,'#fff1c93d',.032);c.restore()}
function drawLaneMarker(i,label,color){const x=LANES[i],p=project(x,.02,PLAYER_Z+1.1),s=p.s;worldPoly([[x-.85,.012,PLAYER_Z+.5],[x+.85,.012,PLAYER_Z+.5],[x+.72,.012,PLAYER_Z+2.0],[x-.72,.012,PLAYER_Z+2.0]],color);if(label){c.fillStyle='#ffe8ba';c.font='800 10px system-ui';c.textAlign='center';c.fillText(label,p.x,p.y+4)}}
const radioLines=['Eyes forward. Keep the road clear.','Command reports an unauthorized minivan.','Incoming traffic. Maintain cone superiority.','Your sacrifice will be noted on a clipboard.','Reminder: rubber is not rated for semis.','Corporate refuses to approve body armor.','All units, this is a $12 asset. Protect it.'];
function fresh(){return{t:0,x:0,lane:1,from:0,to:0,hop:1,land:0,queued:0,traffic:[],waves:[],spawn:0.22,near:0,score:0,orders:0,passed:0,lastHopFrom:-1,lastHopAt:-99,flash:0,shake:0,particles:[],radio:'Hold your lane. Traffic inbound.',radioT:4,alert:'',alertT:0,rank:0,weather:0,deathT:0,cause:'',lastGap:1,lastArrival:-10,nextId:0,nextWave:0,peak:0}}
function setMode(m){mode=m;$('menu').hidden=m!=='menu';$('pauseMenu').hidden=m!=='pause';$('end').hidden=m!=='over';$('left').disabled=$('right').disabled=$('pause').disabled=m!=='play';$('mission').style.display=m==='menu'?'none':'flex';if(m!=='play'){held.clear();keys.clear();for(const id of ['left','right'])$(id).classList.remove('held')}syncTrack();sync()}
function sync(){let t=g?g.t:0,r=rankAt(t);$('time').textContent=timeStr(t);$('rank').textContent=r.name;$('near').textContent=(g?.score||0).toLocaleString()+' PTS · '+(g?.near||0)+' CLOSE CALLS';$('progress').style.width=100*(t-r.time)/(r.next-r.time)+'%';$('radio').textContent=g?.radio||'Hold your lane. Traffic inbound.';$('weather').textContent=weather().name;$('alert').textContent=g&&g.alertT>0?g.alert:'';$('alert').classList.toggle('big',g?.alertT>0&&g.alert.includes('PROMOTED'));$('best').textContent=bestScore.toLocaleString();$('skin').textContent='ISSUE: '+skins[equipped].name.toUpperCase();$('sound').setAttribute('aria-pressed',String(!muted));$('sound').textContent=muted?'♪':'♫';$('sound').classList.toggle('off',muted);const w=mode==='play'?g.waves.find(w=>!w.checked&&w.arrival-g.t<1.5):null;for(let i=0;i<3;i++){let el=$('lane'+i),blocked=!!w&&w.blocked.includes(i),order=!!w&&w.order&&w.safe===i;el.textContent=['LEFT','CENTER','RIGHT'][i]+(blocked?' ×':order?' ★':w?' ✓':'');el.classList.toggle('block',blocked);el.classList.toggle('order',order);el.classList.toggle('current',mode==='play'&&g.lane===i)}}
function begin(){stopTrack();trackOffset=0;unlock();g=fresh();musicTimer=0;musicIndex=0;setMode('play');last=performance.now();window.coneBoard?.start(g)}
function goHome(){g=null;setMode('menu')}
function pause(){if(mode==='play'){g.queued=0;setMode('pause')}}
function resume(){if(mode==='pause'){unlock();setMode('play');last=performance.now()}}
function hop(dir){if(mode!=='play')return false;const next=clamp(g.lane+dir,0,2);if(next===g.lane)return false;if(g.hop<.999||g.land>0){g.queued=dir;return false}g.lastHopFrom=g.lane;g.lastHopAt=g.t;g.from=g.x;g.to=LANES[next];g.lane=next;g.hop=0;g.queued=0;return true}
function spawnWave(){
 const difficulty=clamp(g.t/65,0,1),waveId=g.nextWave++;
 const double=waveId%4!==3&&g.t>2.7&&Math.random()<mix(.55,.93,difficulty);
 let safe=Math.floor(rand(0,3));if(double&&Math.random()<.46){safe=choose([0,1,2].filter(l=>l!==g.lastGap))}
 const blocked=double?[0,1,2].filter(l=>l!==safe):[choose([0,1,2].filter(l=>l!==safe))];
 const order=waveId%4===3&&!double,spacing=Math.abs(safe-g.lastGap)===2?1.13:mix(1.15,.78,difficulty)+rand(0,.10);
 const speed=Math.min(55,29+g.t*.27+rand(0,4)),arrival=Math.max(g.t+2.65,g.lastArrival+spacing);
 g.lastArrival=arrival;g.lastGap=safe;
 const wave={id:waveId,arrival,blocked,safe,order,scored:false,cleared:false};g.waves.push(wave);
 for(const lane of blocked){
  const kind=g.t>10&&Math.random()<.12?'barrier':g.t>6&&Math.random()<.26?'semi':choose(['sedan','sedan','pickup','van']);
  const swerve=!double&&kind!=='barrier'&&g.t>7&&Math.random()<.65;
  const origin=swerve?choose([0,1,2].filter(l=>Math.abs(l-lane)===1)):lane;
  const z=PLAYER_Z+(arrival-g.t)*speed;
  g.traffic.push({id:g.nextId++,waveId,lane,origin,x:LANES[origin],z,prev:z,speed,kind,color:choose(types[kind].colors),passed:false,sounded:false,near:false,arrival,swerve});
 }
 g.spawn=Math.max(.70,spacing+Math.max(0,arrival-g.t-3.05));
}
function impact(v){if(mode!=='play')return;g.cause=v.kind==='semi'?'Flattened by a semi. Replacement cone dispatched.':v.kind==='barrier'?'Lost an argument with roadwork. Replacement dispatched.':'Struck by a '+v.kind+'. Replacement cone dispatched.';g.flash=.75;g.shake=11;g.deathT=.48;g.queued=0;held.clear();keys.clear();for(let i=0;i<23;i++)g.particles.push({x:g.x,y:rand(.1,.7),z:PLAYER_Z,dx:rand(-4,4),dy:rand(1.4,4.7),dz:rand(-2,5),life:rand(.28,.65),color:choose(['#e77f34','#f3d6a1','#8e9da6'])});crashSound();setMode('dying')}
function finish(){let old=saved;let best=g.score>bestScore;saved=Math.max(saved,g.t);bestScore=Math.max(bestScore,g.score);try{localStorage.setItem('coneDuty.best.v2',String(saved));localStorage.setItem('coneDuty.score.v2',String(bestScore))}catch{}$('finalTime').textContent=timeStr(g.t);$('finalRank').textContent=rankAt(g.t).name;$('finalNear').textContent=g.near;$('finalScore').textContent=g.score.toLocaleString();$('finalOrders').textContent=g.orders;$('cause').textContent=g.cause;let unlocked=skins.filter(s=>s.time>old&&s.time<=saved);$('notice').textContent=unlocked.length?'UNLOCKED: '+unlocked.map(s=>s.name.toUpperCase()).join(', '):best?'NEW SCORE RECORD':'BEST '+bestScore.toLocaleString()+' POINTS';setMode('over');window.coneBoard?.end(g)}
function step(dt){if(mode==='dying'){g.deathT-=dt;effects(dt);if(g.deathT<=0)finish();return}if(mode!=='play')return;g.t+=dt;const beforeHop=g.hop;g.hop=Math.min(1,g.hop+dt/.29);g.x=mix(g.from,g.to,ease(g.hop));if(beforeHop<1&&g.hop===1)g.land=.075;else g.land=Math.max(0,g.land-dt);if(g.hop===1&&g.land===0&&g.queued){let d=g.queued;g.queued=0;hop(d)}
 g.spawn-=dt;if(g.spawn<=0)spawnWave();g.radioT-=dt;if(g.radioT<=0){g.radio=choose(radioLines);g.radioT=rand(7,13)}
 let r=rankAt(g.t);if(r.index>g.rank){g.rank=r.index;g.alert='PROMOTED: '+r.name.toUpperCase();g.alertT=2.8;g.radio='Promotion confirmed. Continue your shift.';g.radioT=5;tone(392,587,.17,.055,'triangle');tone(587,784,.25,.045,'triangle',.15)}
 const w=Math.floor(g.t/23)%3;if(w!==g.weather){g.weather=w;g.radio='Visibility changing. Stay alert.';g.radioT=5;}
 for(const v of g.traffic){v.prev=v.z;if(v.swerve){const eta=v.arrival-g.t;v.x=mix(LANES[v.origin],LANES[v.lane],ease(clamp((1.65-eta)/.60,0,1)))}v.z-=v.speed*dt;let tt=types[v.kind],front=v.z-tt.l/2,back=v.z+tt.l/2;if(front<=PLAYER_Z+.28&&back>=PLAYER_Z-.28&&Math.abs(v.x-g.x)<tt.w/2+.32){impact(v);return}
 if(!v.passed&&back<PLAYER_Z-.28){v.passed=true;g.passed++;if(v.kind==='semi'&&Math.abs(v.x-g.x)<3.05){g.shake=2;}}
 }
 for(const w of g.waves){
  if(!w.checked&&g.t>=w.arrival){w.checked=true;w.close=w.blocked.includes(g.lastHopFrom)&&g.t-g.lastHopAt<.72&&!w.blocked.includes(g.lane);w.orderDone=w.order&&g.lane===w.safe&&Math.abs(g.x-LANES[w.safe])<.65}
  if(w.checked&&!w.scored&&!g.traffic.some(v=>v.waveId===w.id&&!v.passed)){
   w.scored=true;g.score+=100;
   if(w.close){g.near++;g.score+=150;g.alert='CLOSE CALL +150';g.alertT=1.0}
   if(w.orderDone){g.orders++;g.score+=250;g.alert='ORDERS COMPLETE +250';g.alertT=1.2;tone(440,660,.13,.025,'triangle')}
   window.coneBoard?.wave(g,w)
  }
 }
 g.waves=g.waves.filter(w=>g.t-w.arrival<.55);
 g.traffic=g.traffic.filter(v=>v.z+types[v.kind].l/2>1.8);effects(dt);music(dt)}
function effects(dt){g.alertT=Math.max(0,g.alertT-dt);g.flash=Math.max(0,g.flash-dt*2);g.shake=Math.max(0,g.shake-dt*18);for(const p of g.particles){p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy-=13*dt;p.z+=p.dz*dt}g.particles=g.particles.filter(p=>p.life>0)}
function render(){c.setTransform(cv.width/W,0,0,cv.height/H,0,0);c.save();const key=weather().name+':'+cv.width+':'+cv.height;if(!backCache||backKey!==key){landscape();backCache=document.createElement('canvas');backCache.width=cv.width;backCache.height=cv.height;backCache.getContext('2d').drawImage(cv,0,0);backKey=key}else c.drawImage(backCache,0,0,W,H);if(g&&g.shake>0)c.translate(Math.sin(clock*87)*g.shake,Math.cos(clock*61)*g.shake*.5);
 if(mode==='menu'){car({kind:'pickup',x:-2.55,z:38,color:'#8492a2'});car({kind:'sedan',x:2.55,z:23,color:'#9f8171'});car({kind:'semi',x:0,z:71,color:'#c7bcb1'});cone(0,PLAYER_Z,0,0); }
 else if(g){if(mode==='play'){const w=g.waves.find(w=>!w.checked);if(w&&w.arrival-g.t<1.5){const eta=w.arrival-g.t,alpha=.20+.29*(1-eta/1.5);for(const lane of w.blocked)drawLaneMarker(lane,'!', 'rgba(255,165,79,'+alpha+')');if(w.order){drawLaneMarker(w.safe,'ORDER','rgba(119,198,247,.34)')}}}
for(const v of [...g.traffic].filter(v=>v.z>=PLAYER_Z).sort((a,b)=>b.z-a.z))car(v);const jump=Math.sin(g.hop*Math.PI)*.50,lean=(g.to-g.from)*.09*Math.sin(g.hop*Math.PI);cone(g.x,PLAYER_Z,jump,lean,skins[equipped],mode==='dying'||mode==='over'?1:0);for(const v of g.traffic.filter(v=>v.z<PLAYER_Z).sort((a,b)=>b.z-a.z))car(v);
 for(const p of g.particles){const x=project(p.x,Math.max(.02,p.y),p.z);c.fillStyle=p.color;c.fillRect(x.x,x.y,Math.max(1,x.s*.065),Math.max(1,x.s*.07))}}
 c.restore();if(weather().name==='RAIN'){c.save();c.globalAlpha=.48;for(let i=0;i<65;i++){let x=((i*61.5+clock*110)%430)-15,y=(i*93+clock*590)%H;line(x,y,x-8,y+18,'#c1dded88',.8)}c.restore()}
 const vig=c.createRadialGradient(W/2,H*.52,80,W/2,H*.52,390);vig.addColorStop(0,'#00000000');vig.addColorStop(1,'#0a0d1775');c.fillStyle=vig;c.fillRect(0,0,W,H);
 if(g?.flash>0){c.fillStyle='rgba(255,151,81,'+g.flash*.32+')';c.fillRect(0,0,W,H)}
}
function resize(){const b=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);cv.width=Math.max(1,Math.round(b.width*dpr));cv.height=Math.max(1,Math.round(b.height*dpr));render()}
function frame(now){let dt=clamp((now-last)/1000,0,.07);last=now;clock+=dt;if(mode==='play'||mode==='dying'){let left=dt;while(left>0&&(mode==='play'||mode==='dying')){let d=Math.min(left,1/120);step(d);left-=d}sync()}render();raf=requestAnimationFrame(frame)}
// Original percussion and vehicle sound design; no external assets.
function unlock(){if(muted)return;try{if(!audio){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;audio=new A();master=audio.createGain();master.gain.value=.65;const comp=audio.createDynamicsCompressor();comp.threshold.value=-12;master.connect(comp);comp.connect(audio.destination);noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);const b=noise.getChannelData(0);for(let i=0;i<b.length;i++)b[i]=Math.random()*2-1}if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().then(syncTrack).catch(()=>{});prepareTrack()}catch{}}
function tone(f1,f2,dur,vol,type='sine',delay=0){if(muted||!audio||audio.state!=='running')return;try{const t=audio.currentTime+delay,o=audio.createOscillator(),a=audio.createGain();o.type=type;o.frequency.setValueAtTime(Math.max(20,f1),t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+dur);a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(vol,t+.012);a.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(a);a.connect(master);o.start(t);o.stop(t+dur+.02);o.onended=()=>{o.disconnect();a.disconnect()}}catch{}}
function noiseHit(dur,vol,f1,f2,type='bandpass',pan=0){if(muted||!audio||audio.state!=='running'||!noise)return;try{let t=audio.currentTime,src=audio.createBufferSource(),f=audio.createBiquadFilter(),a=audio.createGain();src.buffer=noise;f.type=type;f.frequency.setValueAtTime(f1,t);f.frequency.exponentialRampToValueAtTime(f2,t+dur);f.Q.value=.8;a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(vol,t+.025);a.gain.exponentialRampToValueAtTime(.0001,t+dur);src.connect(f);f.connect(a);let p=null;if(audio.createStereoPanner){p=audio.createStereoPanner();p.pan.value=pan;a.connect(p);p.connect(master)}else a.connect(master);src.start(t,0);src.stop(t+dur+.02);src.onended=()=>{src.disconnect();f.disconnect();a.disconnect();if(p)p.disconnect()}}catch{}}
// Original 32-bar instrumental. Encoded inline for standalone/offline play.
const SCORE_URL="/apps/cone-of-duty/score-031.mp3";
function prepareTrack(){
 if(muted||!audio||trackBuffer||trackLoading||trackFailed)return;trackLoading=true;
 fetch(SCORE_URL,{cache:"force-cache"}).then(r=>{if(!r.ok)throw Error("Score unavailable");return r.arrayBuffer()}).then(bytes=>{audio.decodeAudioData(bytes,buffer=>{trackLoading=false;trackBuffer=buffer;syncTrack()},()=>{trackLoading=false;trackFailed=true})}).catch(()=>{trackLoading=false;trackFailed=true});
}
function stopTrack(){
 if(!trackNode||!audio)return;
 if(trackBuffer)trackOffset=(trackOffset+Math.max(0,audio.currentTime-trackStarted))%trackBuffer.duration;
 try{trackNode.stop();trackNode.disconnect();if(trackGain)trackGain.disconnect()}catch{}trackNode=null;trackGain=null;
}
function syncTrack(){
 if(mode!=='play'||muted){stopTrack();return}
 if(!audio)return;
 if(!trackBuffer){prepareTrack();return}
 if(trackNode||audio.state!=='running')return;
 try{const source=audio.createBufferSource(),gain=audio.createGain(),t=audio.currentTime;
 source.buffer=trackBuffer;source.loop=true;gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(.76,t+.10);source.connect(gain);gain.connect(master);
 trackNode=source;trackGain=gain;trackStarted=t;source.start(0,trackOffset%trackBuffer.duration)
 }catch{trackFailed=true;trackNode=null}
}
function crashSound(){noiseHit(.32,.13,1400,130,'lowpass');tone(85,32,.22,.12,'triangle')}
function brass(f,dur,vol){if(muted||!audio||audio.state!=='running')return;try{const t=audio.currentTime,filter=audio.createBiquadFilter(),gain=audio.createGain();filter.type='lowpass';filter.frequency.setValueAtTime(160,t);filter.frequency.exponentialRampToValueAtTime(720,t+.07);filter.frequency.exponentialRampToValueAtTime(190,t+dur);filter.Q.value=.7;gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(vol,t+.045);gain.gain.exponentialRampToValueAtTime(.0001,t+dur);filter.connect(gain);gain.connect(master);
 const oscs=[.997,1.003,1.5].map(m=>{const o=audio.createOscillator();o.type='sawtooth';o.frequency.value=f*m;o.connect(filter);o.start(t);o.stop(t+dur+.02);return o});oscs[2].onended=()=>{for(const o of oscs)o.disconnect();filter.disconnect();gain.disconnect()}}catch{}}
function music(dt){if(muted)return;if(!trackFailed){syncTrack();return}musicTimer-=dt;if(musicTimer>0)return;const tempo=clamp(105+g.t*.22,105,145),beat=musicIndex++,b=beat%16,bar=Math.floor(beat/16)%4;musicTimer+=60/tempo/2;
 // A low trailer-style pulse, brushed snare cadence and rising short brass motif.
 if(b%4===0){tone(118,36,.23,.17,'sine');tone(67,42,.25,.08,'triangle');noiseHit(.06,.055,350,90,'lowpass')}
 if(b===4||b===12||b===13)noiseHit(.13,.105,1900,850,'bandpass');
 if(b===7||b===15){tone(b===7?142:125,60,.15,.075,'triangle');noiseHit(.08,.045,1200,500,'bandpass')}
 if(b%2===1)noiseHit(.035,.03,6400,4300,'highpass');
 if([0,6,8,14].includes(b)){const motifs=[[110,110,98,130.81],[110,146.83,130.81,98],[110,110,164.81,146.83],[130.81,98,110,110]],f=motifs[bar][[0,6,8,14].indexOf(b)];brass(f,.37,.025);tone(f/2,f/2,.32,.05,'triangle')}
 if(g.t>45&&b===10)noiseHit(.16,.055,2300,700,'bandpass');
}
function bindHop(id,dir){const b=$(id);b.addEventListener('pointerdown',e=>{if(mode!=='play'||e.button!==0)return;e.preventDefault();unlock();b.setPointerCapture(e.pointerId);held.set(e.pointerId,{dir});b.classList.add('held');hop(dir)});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{held.delete(e.pointerId);b.classList.remove('held')});b.onclick=e=>{if(e.detail===0&&!e.pointerType)hop(dir)}}
bindHop('left',-1);bindHop('right',1);
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowleft','arrowright','a','d','escape',' '].includes(k)&&['play','pause'].includes(mode)){e.preventDefault();if(e.repeat)return;if(k==='escape'||k===' '){mode==='play'?pause():resume();return}if(mode==='play'){let dir=k==='a'||k==='arrowleft'?-1:1;hop(dir);held.set(k,{dir})}}});window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
$('start').onclick=begin;$('again').onclick=begin;$('restart').onclick=begin;$('resume').onclick=resume;$('pause').onclick=pause;$('homePause').onclick=goHome;$('homeEnd').onclick=goHome;
$('skin').onclick=()=>{const unlocked=skins.map((s,i)=>saved>=s.time?i:-1).filter(i=>i>=0);equipped=unlocked[(unlocked.indexOf(equipped)+1)%unlocked.length];try{localStorage.setItem('coneDuty.skin.v2',String(equipped))}catch{}sync()};
$('sound').onclick=()=>{muted=!muted;try{localStorage.setItem('coneDuty.sound.v1',muted?'off':'on')}catch{}if(master)master.gain.value=muted?0:.65;if(!muted)unlock();syncTrack();sync()};
$('share').onclick=async()=>{const report='Cone of Duty: '+timeStr(g.t)+' on duty as '+rankAt(g.t).name+', '+g.near+' close calls and '+g.score+' points. Replacement cone dispatched. Beat my shift!';try{if(navigator.share)await navigator.share({title:'Cone of Duty',text:report});else await navigator.clipboard.writeText(report);$('notice').textContent='INCIDENT REPORT COPIED'}catch{$('notice').textContent=report}};
setMode('menu');resize();window.addEventListener('resize',resize);if(window.ResizeObserver)new ResizeObserver(resize).observe(cv);last=performance.now();raf=requestAnimationFrame(frame);
