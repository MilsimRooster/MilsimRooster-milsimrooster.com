import { clientError, enforceApiThrottle, getDb, json, serverError } from "../_lib/recipes-api.js";
import { nickname, RUN_TTL_MS, validateRun, validCart } from "../_lib/cart-narc.js";

const MAX_BODY = 128 * 1024;
async function readBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) return null;
  if (!request.body || Number(request.headers.get("content-length")) > MAX_BODY) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  }
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return clientError("Leaderboard unavailable.", 503);
  try {
    const cart = request ? new URL(request.url).searchParams.get("cart") || "standard" : "standard";
    if (!validCart(cart)) return clientError("Unknown cart class.");
    const { results } = await db.prepare(`
      SELECT nickname, score FROM cart_narc_scores WHERE cart = ?
      ORDER BY score DESC, posted_ms ASC, run_id ASC LIMIT 10
    `).bind(cart).all();
    const response = json({ scores: results });
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  } catch (error) {
    console.error("Cart Narc leaderboard read failed", error);
    return serverError();
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) return clientError("Leaderboard unavailable.", 503);
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      ![null, "same-origin"].includes(request.headers.get("sec-fetch-site"))) {
    return clientError("Same-origin requests only.", 403);
  }
  const body = await readBody(request);
  if (!body || (body.action !== "start" && body.action !== "submit")) {
    return clientError("Invalid request.");
  }
  const now = Date.now();
  try {
    const throttled = await enforceApiThrottle(context, "cart-narc-" + body.action, 24, 60);
    if (throttled) return throttled;
    if (body.action === "start") {
      const cart = body.cart ?? "standard";
      if (!validCart(cart)) return clientError("Unknown cart class.");
      const id = crypto.randomUUID();
      await db.batch([
        db.prepare(`DELETE FROM cart_narc_runs WHERE id IN (
          SELECT id FROM cart_narc_runs WHERE expires_ms < ? ORDER BY expires_ms LIMIT 100
        )`).bind(now),
        db.prepare("INSERT INTO cart_narc_runs (id, started_ms, expires_ms, cart) VALUES (?, ?, ?, ?)")
          .bind(id, now, now + RUN_TTL_MS, cart)
      ]);
      return json({ id }, 201);
    }

    const name = nickname(body.nickname);
    if (!name) return clientError("Use 2 to 20 letters, numbers, spaces, hyphens, or underscores.");
    if (typeof body.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.id)) {
      return clientError("This run was not registered.");
    }
    const run = await db.prepare("SELECT cart FROM cart_narc_runs WHERE id = ?").bind(body.id).first();
    if (!run) return clientError("This run expired or was not registered.", 409);
    const score = validateRun(body.duration, body.events, run.cart);
    if (score === null || score !== body.score) return clientError("This run could not be verified.", 422);

    // A unique run ID and an atomic INSERT SELECT avoid double-posting under retries.
    const saved = await db.prepare(`
      INSERT INTO cart_narc_scores (run_id, nickname, score, duration_ms, posted_ms, cart)
      SELECT id, ?, ?, ?, ?, cart FROM cart_narc_runs
      WHERE id = ? AND expires_ms >= ? AND started_ms <= ?
      ON CONFLICT(run_id) DO NOTHING
    `).bind(name, score, body.duration, now, body.id, now, now - body.duration + 1500).run();
    if (saved.meta.changes === 1) return json({ score }, 201);
    const existing = await db.prepare("SELECT nickname, score, duration_ms FROM cart_narc_scores WHERE run_id = ?")
      .bind(body.id).first();
    if (existing?.nickname === name && existing.score === score && existing.duration_ms === body.duration) {
      return json({ score });
    }
    return clientError("This run expired, was already posted, or could not be verified.", 409);
  } catch (error) {
    console.error("Cart Narc leaderboard write failed", error);
    return serverError();
  }
}
