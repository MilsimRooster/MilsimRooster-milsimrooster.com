import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { onRequestGet, onRequestPost } from "../functions/api/cart-narc.js";
import { validateRun } from "../functions/_lib/cart-narc.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const app = "public/apps/cart-narc/";
const html = await read(app + "index.html");
const game = await read(app + "game.js");
const headers = await read("public/_headers");
assert.match(html, /<link rel="stylesheet" href="\/apps\/cart-narc\/game.css">/);
assert.doesNotMatch(html, /<style\b|<script\s*>|\sstyle=|\son\w+=/i);
assert.doesNotMatch(game, /<kbd style=/i);
assert.match(headers, /script-src 'self'; style-src 'self';/);
assert.match(await read("src/App.jsx"), /name: "Cart Narc",[\s\S]*?href: "\/apps\/cart-narc\/"/);

const normalize = code => code.replace(/\r\n/g, "\n").trim()
  .replace(/window\.cartNarcBoard\?\.(?:start|hit|end)\([^;\n]+\);?/g, "")
  .replace("wreckSound();}", "wreckSound()}")
  .replace('<kbd class="shield-label">', '<kbd style="color:#a9e5ff">');
const hash = code => createHash("sha256").update(normalize(code)).digest("hex");
assert.equal(hash(game), "a4f2543e19b03366b98ff8122242a4152052c9082f5b2d43f95a94bdde9c1fee", "Gameplay/script must match v0.4 apart from CSP and leaderboard hooks");

const sqlite = new DatabaseSync(":memory:");
for (const migration of ["0004_api_write_throttle.sql", "0005_cart_narc_leaderboard.sql"]) {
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
const start = async () => {
  const response = await post({ action: "start" });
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
for (let i = 0; i < 22; i++) await post({ action: "start" });
assert.equal((await post({ action: "start" })).status, 429);
console.log("Cart Narc approved gameplay, CSP, D1 migration, ranking, and score validation passed.");
