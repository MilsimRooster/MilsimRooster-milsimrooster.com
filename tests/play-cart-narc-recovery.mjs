import assert from "node:assert/strict";
import {chromium,devices} from "playwright";
const root=process.argv[2]; const live=root.startsWith("https:");
const b=await chromium.launch({headless:true,executablePath:process.env.CART_NARC_BROWSER});
try{
const c=await b.newContext({...devices["iPhone 13"],defaultBrowserType:undefined});
const p=await c.newPage();p.setDefaultTimeout(10000);
await p.addInitScript(()=>{if(!localStorage.getItem("cartNarc.best.v1"))localStorage.setItem("cartNarc.best.v1","47720");if(!localStorage.getItem("cartNarc.cart.v1"))localStorage.setItem("cartNarc.cart.v1","heavy");localStorage.setItem("cartNarc.sound.v2","off")});
if(live)await p.route("**/api/cart-narc",route=>route.fulfill({status:201,json:{id:"6e88c991-2dd8-4ad0-aab8-d20d1356cc36"}}));
const r=await p.goto(root+"/apps/cart-narc/"+(live?"?postrun=053":""),{waitUntil:"domcontentloaded"});
assert.match(await r.text(),/leaderboard-053\.js/);
assert.equal(await p.locator("#postLastRun").isVisible(),false);
const start=p.waitForResponse(r=>r.url().endsWith("/api/cart-narc")&&r.request().method()==="POST");
await p.locator("#start").tap(); assert.equal((await start).status(),201);
await p.evaluate(()=>{game.spawn=1e6;game.objects=[];}); if(!live)await p.waitForTimeout(6800);
await p.evaluate(()=>{game.objects=[];game.hp=100;game.score=0;game.combo=0;game.comboTime=0;game.shield=0;
for(const time of [3.5,4.5,5.5,6.5,7.5]){game.time=time;hit(game,{type:"luxury", x:180,y:465});}
end();});
assert.equal(await p.locator("#finalScore").innerText(),"$27,000");
await p.locator("#home").tap();
await p.reload({waitUntil:"domcontentloaded"});
await p.locator("#postLastRun").tap();
assert.equal(await p.locator("#pendingRunScore").innerText(),"$27,000");
if(!live){
await p.locator("#nickname").fill("Local Retry Test");
const receipt=p.waitForResponse(r=>r.url().endsWith("/api/cart-narc")&&r.request().method()==="POST");
await p.locator("#postScore").tap();const x=await receipt;assert.equal(x.status(),201,await x.text());
await p.locator("#boardScores li").filter({hasText:"Local Retry Test"}).first().waitFor();
assert.equal(await p.locator("#boardCart").inputValue(),"heavy");
await p.locator("#closeBoard").tap();assert.equal(await p.locator("#postLastRun").isVisible(),false);
await p.reload({waitUntil:"domcontentloaded"});assert.equal(await p.locator("#postLastRun").isVisible(),false);
}
console.log(live?"Live touch run survives Main Menu/reload; no live test writes.":"Local Heavy Hauler run survives Main Menu/reload, posts through real D1 and is cleared.");
}finally{await b.close()}