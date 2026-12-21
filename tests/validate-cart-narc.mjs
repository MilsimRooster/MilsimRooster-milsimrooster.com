import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { onRequestGet, onRequestPost } from "../functions/api/cart-narc.js";
import { onRequestGet as directBoard } from "../functions/apps/cart-narc/leaderboard/index.js";
import { validateRun, CART_DAMAGE } from "../functions/_lib/cart-narc.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const app = "public/apps/cart-narc/";
const html = await read(app + "index.html");
const game = await read(app + "game-051.js");
const headers = await read("public/_headers");
assert.match(html, /<link rel="stylesheet" href="\/apps\/cart-narc\/game-051\.css">/);
assert.match(html, /<script src="\/apps\/cart-narc\/game-051\.js" defer><\/script>/);
assert.match(html, /<script src="\/apps\/cart-narc\/leaderboard-053\.js" defer><\/script>/);
assert.doesNotMatch(html, /\/apps\/cart-narc\/(?:game\.js|game\.css|leaderboard\.js)["']/);
assert.doesNotMatch(html, /<style\b|<script\s*>|\sstyle=|\son\w+=/i);
assert.doesNotMatch(game, /<kbd style=/i);
assert.match(headers, /script-src 'self'; style-src 'self';/);
assert.match(await read("src/App.jsx"), /name: "Cart Narc",[\s\S]*?href: "\/apps\/cart-narc\/"/);

// Exercise the original Standard Issue physics and every garage damage model against the server.
const elements = new Map(), storage = new Map();
const canvas = new Proxy({}, {get: () => () => {}, set: () => true});
function elem(id) {
  if (!elements.has(id)) elements.set(id, { style:{}, textContent:"", innerHTML:"", hidden:false,
    getContext:()=>canvas, getBoundingClientRect:()=>({width:390,height:690}), setAttribute(){}, addEventListener(){}, focus(){} });
  return elements.get(id);
}
const sandbox = { document:{getElementById:elem,addEventListener(){}}, window:{addEventListener(){}},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,val)=>storage.set(key,val)},
  performance:{now:()=>100},devicePixelRatio:1,requestAnimationFrame(){},console };
vm.createContext(sandbox); vm.runInContext(game,sandbox);
const run = code => vm.runInContext(code,sandbox);
assert.equal(run("selectedCart.id"),"standard");
assert.equal(run("fresh().speed"),152);
assert.equal(run("fresh().hp"),100);
assert.deepEqual(JSON.parse(run("JSON.stringify(Object.fromEntries(CARTS.map(c=>[c.id,c.damage])))")),CART_DAMAGE);
run("start();game.spawn=1000;game.objects=[];for(let i=0;i<120;i++)step(1/120)");
assert.ok(Math.abs(run("game.speed")-157.509075)<.05);
run("start();hit(game,{type:'car',x:180,y:465})");
assert.equal(run("game.hp"),75);assert.equal(run("game.score"),900);
run("hit(game,{type:'repair',x:180,y:465});hit(game,{type:'luxury',x:180,y:465})");
assert.equal(run("game.hp"),100);assert.equal(run("game.shield"),2);
run("home();record=0;garageIndex=1");elem("equipCart").onclick();assert.equal(run("selectedCart.id"),"standard");
run("record=30000;garageIndex=3");elem("equipCart").onclick();assert.equal(run("selectedCart.id"),"heavy");
run("start();hit(game,{type:'car',x:180,y:465})");assert.equal(run("game.hp"),82);
assert.equal(run("game.cartId"),"heavy");assert.equal(storage.get("cartNarc.cart.v1"),"heavy");

const sqlite = new DatabaseSync(":memory:");
for (const migration of ["0004_api_write_throttle.sql", "0005_cart_narc_leaderboard.sql", "0006_cart_narc_garage.sql"]) {
  sqlite.exec(await read("migrations/" + migration));
}
const db = {
  prepare(sql) { return { bind: (...args) => ({
    first: async () => sqlite.prepare(sql).get(...args),
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: sqlite.prepare(sql).run(...args) }),
    execute: () => sqlite.prepare(sql).run(...args)
  }), all: async () => ({ results: sqlite.prepare(sql).all() }) }; },
  async batch(statements) {
    sqlite.exec("BEGIN");
    try { const result = statements.map(statement => statement.execute()); sqlite.exec("COMMIT"); return result; }
    catch (error) { sqlite.exec("ROLLBACK"); throw error; }
  }
};
const env = { DB: db };
const url = "https://milsimrooster.com/api/cart-narc";
const post = (body, override = {}, raw = false) => onRequestPost({
  env,
  request: new Request(url, {
    method: "POST", body: raw ? body : JSON.stringify(body),
    headers: { "Origin": new URL(url).origin, "Content-Type": "application/json", ...override }
  })
});
const start = async (cart = "standard") => {
  const response = await post({ action: "start", cart });
  assert.equal(response.status, 201);
  return (await response.json()).id;
};
const allowTime = id => sqlite.prepare("UPDATE cart_narc_runs SET started_ms = started_ms - 30000 WHERE id = ?").run(id);
const events = [[3500, "luxury", 1], [4500, "luxury", 2], [5500, "luxury", 3]];
const score = { action: "submit", nickname: "Test Cart", duration: 5500, score: 10800, events };

assert.equal(validateRun(5500, events), 10800);
assert.equal(validateRun(5500, [[3500, "luxury", 1], [4500, "luxury", 5], [5500, "luxury", 1]]), null);
assert.equal(validateRun(5500, [[5500, "luxury", 1]]), null);
assert.equal(validateRun(17500, [[1000,"luxury",1],[2000,"luxury",2],[13000,"repair",0],
  [13000,"luxury",1],[14500,"luxury",2],[15500,"luxury",3],[16500,"luxury",4],[17500,"luxury",5]]), 32400);
assert.equal((await post({ action: "start" }, { Origin: "https://example.invalid" })).status, 403);
assert.equal((await post({ action: "start" }, { "Content-Type": "text/plain" })).status, 400);
assert.equal((await post(" ".repeat(130 * 1024), {}, true)).status, 400);
const id = await start();
assert.equal((await post({ ...score, id })).status, 409, "Server elapsed time must support the run");
allowTime(id);
assert.equal((await post({ ...score, id, nickname: "<test>" })).status, 400);
assert.equal((await post({ ...score, id, score: 10801 })).status, 422);
const accepted = await Promise.all([post({ ...score, id }), post({ ...score, id })]);
assert.deepEqual(accepted.map(response => response.status).sort(), [200, 201]);
assert.equal((await post({ ...score, id, nickname: "Other Cart" })).status, 409);
const expired = await start();
allowTime(expired);
sqlite.prepare("UPDATE cart_narc_runs SET expires_ms = 0 WHERE id = ?").run(expired);
assert.equal((await post({ ...score, id: expired })).status, 409);
const board = await onRequestGet({ env });
assert.equal(board.headers.get("cache-control"), "no-store, max-age=0");
assert.deepEqual((await board.json()).scores, [{ nickname: "Test Cart", score: 10800 }]);
// Heavy Hauler damage factor changes the lethal event threshold. Standard records remain isolated.
const heavyEvents = [[3500,"luxury",1],[4500,"luxury",2],[5500,"luxury",3],[6500,"luxury",4],[7500,"luxury",5]];
assert.equal(validateRun(7500, heavyEvents, "heavy"),27000);
assert.equal(validateRun(7500, heavyEvents, "standard"),null);
const heavyId=await start("heavy");allowTime(heavyId);
assert.equal((await post({...score,id:heavyId, duration:7500,events:heavyEvents,score:27000})).status,201);
const heavyBoard=await onRequestGet({env,request:new Request(url+"?cart=heavy")});
assert.deepEqual((await heavyBoard.json()).scores,[{nickname:"Test Cart",score:27000}]);
const standardBoard=await onRequestGet({env,request:new Request(url+"?cart=standard")});
assert.deepEqual((await standardBoard.json()).scores,[{nickname:"Test Cart",score:10800}]);
assert.equal((await post({action:"start",cart:"invalid"})).status,400);
for (let i = 0; i < 20; i++) await post({ action: "start" });
assert.equal((await post({ action: "start" })).status, 429);
assert.match(html, /id="openBoard"[^>]+href="\/apps\/cart-narc\/leaderboard\//);
const standalone = await directBoard({env,request:new Request("https://milsimrooster.com/apps/cart-narc/leaderboard/?cart=heavy")});
assert.equal(standalone.status,200);
assert.match(standalone.headers.get("content-security-policy"), /default-src 'self'/);
const markup = await standalone.text();
assert.match(markup,/Heavy Hauler<\/h2>[\s\S]*Test Cart[\s\S]*\$27,000/);
assert.doesNotMatch(markup,/\$10,800/);
console.log("Cart Narc standard gameplay, garage, CSP, D1 migration, class ranking, and score validation passed.");
