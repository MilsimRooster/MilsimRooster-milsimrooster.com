import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
const url = process.argv[2];
if (!url) throw new Error("Pass the site URL to test.");
const browser = await chromium.launch({headless:true,
  ...(process.env.CART_NARC_BROWSER ? {executablePath:process.env.CART_NARC_BROWSER} : {})});
try {
  for (const [width, route] of [[320,"/"],[390,"/"],[430,"/apps/gallery/"]]) {
    const c = await browser.newContext({...devices["iPhone 13"],defaultBrowserType:undefined,viewport:{width,height:844}});
    const page = await c.newPage();
    await page.goto(new URL(route,url).href,{waitUntil:"domcontentloaded"});
    const nav = page.locator(".gallery-topbar nav");
    const css = await nav.evaluate(n=>({right:n.getBoundingClientRect().right, view:innerWidth,
      overflow:getComputedStyle(n).overflowX, client:n.clientWidth, scroll:n.scrollWidth}));
    assert.ok(css.right <= css.view, JSON.stringify(css));
    assert.ok(css.scroll > css.client, JSON.stringify(css));
    assert.equal(css.overflow,"auto");
    const box=await nav.boundingBox();
    const cdp=await c.newCDPSession(page);
    const y=Math.round(box.y+box.height/2), from=Math.round(box.x+box.width*.85), to=Math.round(box.x+box.width*.15);
    const point=(x)=>[{x:Math.round(x),y}];
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:point(from)});
    for(let i=1;i<=8;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:point(from+(to-from)*i/8)});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>{ const nav=document.querySelector(".gallery-topbar nav"); return nav.scrollLeft>30 && nav.querySelector("[href*=projects]").getBoundingClientRect().right <= nav.getBoundingClientRect().right; });
    const app=nav.getByRole("link",{name:"Apps",exact:true});
    await app.tap();
    await page.waitForURL("**/about/#projects");
    await page.locator('#projects a[href="/apps/cart-narc/"]').waitFor({state:"visible"});
    console.log(width+"px "+route+": swiped the top navigation and reached Apps.");
    await c.close();
  }
  const desktop=await browser.newPage({viewport:{width:1280,height:800}});
  await desktop.goto(new URL("/",url).href,{waitUntil:"domcontentloaded"});
  const nav=desktop.locator(".gallery-topbar nav");
  assert.equal(await nav.evaluate(n=>getComputedStyle(n).overflowX),"visible");
  await nav.getByRole("link",{name:"Apps",exact:true}).click();
  await desktop.waitForURL("**/about/#projects");
  console.log("Desktop layout and Apps link unchanged.");
} finally {await browser.close();}
