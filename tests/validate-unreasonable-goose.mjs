import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base='public/apps/unreasonable-goose/';
const html=read(base+'index.html'), code=read(base+'game.js'), honks=read(base+'honks.js');
assert.match(html,/<link rel="stylesheet" href="game\.css\?v=05-mobile-toggle">/);
assert.match(html,/<script defer src="honks.js"><\/script><script defer src="game.js"><\/script>/);
assert.doesNotMatch(html,/<style\b|<script\s*>|\son[a-z]+\s*=|\sstyle\s*=/i);
assert.match(read('src/App.jsx'),/href: "\/apps\/unreasonable-goose\/"/);
assert.match(read('public/_headers'),/\/apps\/unreasonable-goose\/\*\n  Cache-Control: no-cache/);
assert.match(read(base+"game.css"),/html\[data-mr-app="unreasonable-goose"\] body > \.mr-theme-toggle\s*\{\s*display:\s*none;/);
const ctx=new Proxy({}, {get:()=>()=>{},set:()=>true});
const elements=new Map(), events=new Map(),saved=new Map();let sources=0;
function el(id){if(!elements.has(id))elements.set(id,{id,children:Array.from({length:5},()=>({classList:{toggle(){}}})),classList:{add(){},remove(){}},style:{setProperty(){}},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:360,height:560}),setAttribute(){},setPointerCapture(){},addEventListener(t,f){events.set(id+':'+t,f)}});return elements.get(id)}
class AudioContext {
 constructor(){this.state='running';this.sampleRate=48000;this.destination={};this.currentTime=0}
 createBuffer(ch,n,rate){const d=new Float32Array(n);return {sampleRate:rate,getChannelData:()=>d}}
 createBufferSource(){return {playbackRate:{value:1},connect(){},disconnect(){},start(){sources++},stop(){}}}
 createGain(){return {gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
 createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){}}}
}
let seed=12345;const math=Object.create(Math);math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const sandbox={document:{getElementById:el,addEventListener(){}},window:{addEventListener(){},AudioContext},localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},performance:{now:()=>0},devicePixelRatio:1,requestAnimationFrame(){},Math:math,console,atob};
vm.createContext(sandbox);vm.runInContext(honks,sandbox);vm.runInContext(code,sandbox);
const run=s=>vm.runInContext(s,sandbox);
function fire(id,t,x=0,y=0,pointerId=1){events.get(id+':'+t)({pointerId,button:0,clientX:x,clientY:y,preventDefault(){}})}
run('start();g.visitors=[];g.snacks=[];g.staff=[];g.guardSpawn=100;g.spawn=100;g.snackSpawn=100');
assert(run('honkBuffers.length===6'));
assert(run('honkBuffers.every(b=>{let a=b.getChannelData(0),peak=0,energy=0;for(let x of a){if(!Number.isFinite(x))return false;peak=Math.max(peak,Math.abs(x));energy+=x*x}return b.sampleRate===24000&&a.length<.85*24000&&peak>.8&&peak<.85&&energy/a.length>.006&&Math.abs(a[0])<.001&&Math.abs(a[a.length-1])<.01})'));
fire('game','pointerdown',180,280,1);fire('game','pointermove',220,280,1);run('for(let i=0;i<10;i++)step(1/120)');
fire('honk','pointerdown',0,0,2);assert.equal(sources,1);assert(run('pointer.id===1&&honkHeld===2&&g.cool>.8'));
run('for(let i=0;i<110;i++)step(1/120)');assert.equal(sources,2);assert(run('g.x>260'));
fire('honk','pointerup',0,0,2);assert(run('pointer.id===1&&honkHeld===null'));run('for(let i=0;i<110;i++)step(1/120)');assert.equal(sources,2);
fire('game','pointerup',220,280,1);assert(run('pointer===null'));const x=run('g.x');run('step(1/120)');assert.equal(run('g.x'),x);
fire('honk','pointerdown',0,0,3);assert.equal(sources,3);fire('honk','pointercancel',0,0,3);assert(run('honkHeld===null'));
run('g.cool=0;g.x=180;g.y=280;g.staff=[guard(180,235)];g.visitors=[visitor(165,265)]');
fire('game','pointerdown',180,280,1);fire('game','pointerup',180,280,1);
assert(run('g.staff[0].stun>1&&g.score===35&&g.scares===1&&g.visitors[0].flee>2'));
assert.equal(sources,4);
run('g.cool=0');fire('honk','pointerdown',0,0,4);run('pause()');assert(run('honkHeld===null&&mode==="pause"'));run('resume();start()');assert(run('g.score===0&&g.lives===3&&honkHeld===null'));run('draw()');
run('g.score=1234;finish()');assert.equal(saved.get('unreasonableGoose.best.v1'),'1234');
const stats=run(`(()=>{let tracked=0,moving=0,wall=0,obstacle=0,maxTurn=0;
 for(let k=0;k<4;k++){let state=fresh();state.x=180;state.y=280;
 for(let i=0;i<90*60;i++){const dt=1/60;
  if(i%240===0){state.x=42+Math.random()*276;state.y=42+Math.random()*476;for(const p of state.visitors)if(dist(p,state)<145){p.flee=2.8;p.route=[];p.goal=null;p.idle=0}}
  for(const p of state.visitors){const before={x:p.x,y:p.y,angle:p.angle};updateVisitor(p,state,dt);tracked++;if(dist(p,before)>.05)moving++;if(p.x<35||p.x>W-35||p.y<35||p.y>H-35)wall++;if(!free(p.x,p.y,10))obstacle++;maxTurn=Math.max(maxTurn,Math.abs(p.angle-before.angle))}
 }}
 return {tracked,moving,wall,obstacle,maxTurn};
})()`);
assert.equal(stats.wall,0);assert.equal(stats.obstacle,0);assert(stats.moving/stats.tracked>.82);assert(stats.maxTurn<=.101);
console.log('Unreasonable Goose: CSP-compatible assets, six recorded honks, multitouch, cooldown, scoring, personal best and visitor routing passed.');
