import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const root = process.argv.find(arg => /^https?:\/\//.test(arg));
if (!root) throw new Error("Pass the local or deployed site URL.");
const smokeOnly = process.argv.includes("--read-only");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CART_NARC_BROWSER ? { executablePath: process.env.CART_NARC_BROWSER } : {})
});
let postedScore;
try {
  for (const [label, settings] of [["desktop", { viewport: { width: 1280, height: 800 } }],
    ["mobile", { ...devices["iPhone 13"], defaultBrowserType: undefined }]]) {
    const context = await browser.newContext(settings);
    const errors = [];
    await context.addInitScript(() => {
      window.cartCspErrors = [];
      document.addEventListener("securitypolicyviolation", event => {
        window.cartCspErrors.push([event.effectiveDirective, event.blockedURI, event.disposition]);
      });
    });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(String(error)));
    const home = await page.goto(new URL("/about/#projects", root).href);
    assert.equal(home.status(), 200);
    const card = page.locator('a[href="/apps/cart-narc/"]').filter({ hasText: /cart narc/i }).first();
    await card.waitFor({ state: "visible" });
    await card.click();
    await page.waitForURL("**/apps/cart-narc/");
    const response = await page.reload();
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-security-policy"], /script-src 'self'; style-src 'self';/);
    const start = page.locator("#start"), board = page.locator("#leaderboard");
    await start.waitFor({ state: "visible" });
    assert.equal(await page.locator("#shell").evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await page.locator("#openBoard").click();
    await board.waitFor({ state: "visible" });
    if (postedScore) {
      await page.locator("#boardScores li").filter({ hasText: "Local Cart Test" }).first().waitFor();
      assert.match(await page.locator("#boardScores").innerText(), new RegExp(postedScore.replace(/\$/g, "\\$")));
    } else {
      await page.waitForFunction(() => document.querySelector("#boardStatus").textContent !== "Loading scores…");
      assert.notEqual(await page.locator("#boardStatus").innerText(), "Leaderboard unavailable. You can still play.");
    }
    await page.locator("#closeBoard").click();
    await page.locator("#sound").click();
    assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
    const started = page.waitForResponse(r => r.url().endsWith("/api/cart-narc") && r.request().method() === "POST");
    await (label === "mobile" ? start.tap() : start.click());
    assert.equal((await started).status(), 201);
    await page.locator("#menu").waitFor({ state: "hidden" });
    await page.waitForFunction(() => Number(document.querySelector("#mph").textContent) > 0);
    if (label === "mobile") {
      const canvas = await page.locator("#game").boundingBox();
      const cdp = await context.newCDPSession(page);
      const point = (fraction) => ({ x: Math.round(canvas.x + canvas.width * fraction), y: Math.round(canvas.y + canvas.height * .5) });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(.5)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(.82)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await page.keyboard.down("ArrowLeft");
      await page.waitForFunction(() => game.x < 160);
      await page.keyboard.up("ArrowLeft");
    }
    await page.waitForFunction(mobile => mobile ? game.x > 200 : game.x < 175, label === "mobile");
    await page.locator("#pause").click();
    await page.locator("#pauseOverlay").waitFor({ state: "visible" });
    await page.locator("#resume").click();
    await page.locator("#pauseOverlay").waitFor({ state: "hidden" });
    if (!smokeOnly && label === "desktop") {
      await page.waitForFunction(() => Number(document.querySelector("#score").textContent.replace(/[^0-9]/g, "")) > 0,
        undefined, { timeout: 35000 });
      await page.waitForFunction(() => !document.querySelector("#end").hidden, undefined, { timeout: 70000 });
      postedScore = await page.locator("#finalScore").innerText();
      await page.locator("#nickname").fill("Local Cart Test");
      const posted = page.waitForResponse(r => r.url().endsWith("/api/cart-narc") && r.request().method() === "POST");
      await page.locator("#postScore").click();
      const receipt = await posted;
      assert.equal(receipt.status(), 201, await receipt.text());
      await board.waitFor({ state: "visible" });
      await page.locator("#boardScores li").filter({ hasText: "Local Cart Test" }).waitFor();
    }
    assert.deepEqual(errors, []);
    let violations = await page.evaluate(() => window.cartCspErrors.filter(event => event[2] === "enforce"));
    if (new URL(root).hostname === "milsimrooster.com") {
      // Cloudflare injects its challenge bootstrap and Insights beacon sitewide.
      // Check the known blocked resources, not arbitrary inline or external code.
      const onlyCloudflareInline = await page.evaluate(() => {
        const executableInline = [...document.scripts].filter(s => !s.src &&
          (!s.type || /^(?:module|(?:text|application)\/javascript)$/.test(s.type)) && s.textContent.trim());
        return executableInline.length === 1 &&
          /__CF\$cv\$params|\/cdn-cgi\/challenge-platform\//.test(executableInline[0].textContent);
      });
      violations = violations.filter(([directive, blocked]) => !(directive === "script-src-elem" &&
        ((blocked === "inline" && onlyCloudflareInline) ||
          /^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/[^/?#]+)?$/.test(blocked))));
    }
    assert.deepEqual(violations, []);
    console.log(label + ": Apps link, CSP, leaderboard, sound, start, steering, pause and resume passed.");
    await context.close();
  }
} finally {
  await browser.close();
}
