import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
const base=process.argv[2]||'https://milsimrooster.com';
const stage=process.argv.includes('--stage');
const route='/apps/unreasonable-goose/';
const testCSS=stage?await readFile('../upload-goose-no-toggle/apps/unreasonable-goose/game.css','utf8'):null;
const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const toggle='[data-mr-theme-toggle]';
try{
 for(const [w,h] of [[320,568],[390,844],[430,932],[844,390],[1360,900]]){
  const phone=w<1000;
  const c=await b.newContext({...phone?devices['iPhone 13']:{},defaultBrowserType:undefined,viewport:{width:w,height:h}});
  const p=await c.newPage(); p.setDefaultTimeout(8000); console.log("Begin "+w+"x"+h);
  if(stage){
   await p.goto(base+route);
   await p.locator(toggle).waitFor();
   if(w<=430){
    const overlap=await p.evaluate(()=>{const a=document.querySelector('#honk').getBoundingClientRect(), b=document.querySelector('[data-mr-theme-toggle]').getBoundingClientRect();return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;});
    assert.equal(overlap,true,'Reproduce overlap on currently deployed release');
   }
   await p.route('**/apps/unreasonable-goose/game.css*',r=>r.fulfill({status:200,contentType:'text/css',body:testCSS}));
  }
  await p.goto(base+route);
  await p.locator(toggle).waitFor({state:'attached'});
  assert.equal(await p.locator(toggle).isVisible(),false);
  if(!stage)assert.equal(await p.locator('link[href="game.css?v=05-mobile-toggle"]').count(),1);
  await p.locator('#start').click();
  const hbox=await p.locator('#honk').boundingBox();
  const x=Math.floor(hbox.x+hbox.width-12),y=Math.floor(hbox.y+hbox.height-12);
  assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.id,[x,y]),'honk');
  if(phone){
   const d=await c.newCDPSession(p);
   const cv=await p.locator('#game').boundingBox();
   const steer={x:Math.round(cv.x+cv.width*.42),y:Math.round(cv.y+cv.height*.42),id:1};
   await d.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[steer]});
   const drag={...steer,x:steer.x+40};
   await d.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[drag]});
   await d.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[drag,{x,y,id:2}]});
   await p.waitForFunction(()=>honkHeld!==null && pointer?.moved && g.cool>0);
   await d.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
   await p.mouse.click(x,y); await p.waitForFunction(()=>g.cool>0);
  }
  await p.goto(base+'/apps/recipes/');
  const t=p.locator(toggle); await t.waitFor();
  const prior=await p.locator('html').getAttribute('data-mr-theme');
  await t.click();
  const changed=await p.locator('html').getAttribute('data-mr-theme');assert.notEqual(changed,prior);
  await p.reload();assert.equal(await p.locator('html').getAttribute('data-mr-theme'),changed);
  console.log(w+'x'+h+': Goose switch hidden; original HONK area responds; Recipes switch visible and preference persists');
  await c.close();
 }
}finally{await b.close()}
