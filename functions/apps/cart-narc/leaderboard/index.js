import { onRequestGet as getScores } from "../../../api/cart-narc.js";

const CARTS = {
  standard: "Standard Issue", rust: "Rust Bucket", speed: "Speed Demon",
  heavy: "Heavy Hauler", tactical: "Tactical Cart", gold: "Golden Cart"
};

const escapeHtml = value => String(value).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const path = "/apps/cart-narc/leaderboard/";

export async function onRequestGet(context) {
  const selected = new URL(context.request.url).searchParams.get("cart") || "standard";
  const cart = Object.hasOwn(CARTS, selected) ? selected : "standard";
  const request = new Request(new URL("/api/cart-narc?cart=" + cart, context.request.url));
  const result = await getScores({ env: context.env, request });
  const data = await result.json();
  const rows = result.ok && Array.isArray(data.scores) ? data.scores : [];
  const options = Object.entries(CARTS).map(([key, name]) =>
    `<a href="${path}?cart=${key}"${key === cart ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  const scores = rows.length ? `<ol>${rows.map(entry =>
    `<li><span>${escapeHtml(entry.nickname)}</span><strong>$${Number(entry.score).toLocaleString("en-US")}</strong></li>`).join("")}</ol>`
    : `<p>${result.ok ? "No scores yet for this cart." : "Leaderboard unavailable right now. Try again in a moment."}</p>`;

  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cart Narc Leaderboard | ${CARTS[cart]}</title>
<link rel="stylesheet" href="/apps/cart-narc/board-052.css"></head>
<body class="cart-board"><main><a href="/apps/cart-narc/">← Back to Cart Narc</a>
<h1>Cart Narc Leaderboard</h1><nav aria-label="Cart class">${options}</nav>
<h2>${CARTS[cart]}</h2>${scores}</main></body></html>`, {
    status: result.ok ? 200 : 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "strict-origin-when-cross-origin",
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()"
    }
  });
}
