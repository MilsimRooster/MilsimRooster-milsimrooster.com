(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("scoreForm"), name = $("nickname"), post = $("postScore"), status = $("scoreStatus");
  const runs = new WeakMap();
  let result = null;
  let focusBack = null;
  const money = score => "$" + score.toLocaleString("en-US");

  const pendingKey = "cartNarc.pendingRun.v1";
  const maxTicketAge = 75 * 60 * 1000;
  let saved = null;
  const lastButton = $("postLastRun");
  const pendingPanel = $("pendingRunPanel");
  const originalParent = form.parentNode;
  const originalNext = form.nextSibling;

  function saveLocal(value) {
    saved = value;
    try {
      if (value) localStorage.setItem(pendingKey, JSON.stringify(value));
      else localStorage.removeItem(pendingKey);
    } catch {}
    lastButton.hidden = !value;
  }

  function retainFinishedRun(current) {
    if (!current?.score || !current.run?.id || current.run.events.length > 4000 ||
        Date.now() - current.run.startedAt >= maxTicketAge) return;
    saveLocal(current);
  }

  function restoreForm() {
    if (form.parentNode !== originalParent) originalParent.insertBefore(form, originalNext);
  }

  function openLastRun() {
    if (!saved) return;
    if (Date.now() - saved.run.startedAt >= maxTicketAge) {
      saveLocal(null);
      return;
    }
    result = saved;
    $("pendingRunScore").textContent = money(result.score);
    $("pendingRunSlot").append(form);
    $("menu").hidden = true;
    pendingPanel.hidden = false;
    refreshForm();
    name.focus();
  }

  function closeLastRun() {
    restoreForm();
    pendingPanel.hidden = true;
    $("menu").hidden = false;
    (lastButton.hidden ? $("start") : lastButton).focus();
  }

  try {
    const raw = localStorage.getItem(pendingKey);
    if (raw && raw.length <= 140000) {
      const value = JSON.parse(raw);
      if (Number.isSafeInteger(value?.score) && value.score > 0 &&
          Number.isSafeInteger(value.duration) && value.duration >= 900 &&
          /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.run?.id || "") &&
          Number.isFinite(value.run.startedAt) && Date.now() - value.run.startedAt < maxTicketAge &&
          ["standard","rust","speed","heavy","tactical","gold"].includes(value.run.cart) &&
          Array.isArray(value.run.events) && value.run.events.length <= 4000) saved = value;
      else localStorage.removeItem(pendingKey);
    }
  } catch {}
  lastButton.hidden = !saved;
  lastButton.addEventListener("click", openLastRun);
  $("closePendingRun").addEventListener("click", closeLastRun);

  async function request(body, cart = "standard") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(body ? "/api/cart-narc" : "/api/cart-narc?cart=" + encodeURIComponent(cart), body ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal
      } : { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Leaderboard unavailable.");
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  window.cartNarcBoard = {
    start(game) {
      result = null;
      const run = { cart: game.cartId || "standard", startedAt: Date.now(), events: [], id: null, pending: true, failed: false };
      runs.set(game, run);
      request({ action: "start", cart: run.cart }).then(data => { run.id = data.id; }, () => { run.failed = true; }).finally(() => {
        run.pending = false;
        if (result?.run === run) { retainFinishedRun(result); refreshForm(); }
      });
    },
    hit(game, kind, multiplier) {
      const run = runs.get(game);
      if (run && !run.failed && run.events.length <= 4000) {
        run.events.push([game.time * 1000, kind, multiplier]);
      }
    },
    end(game) {
      restoreForm();
      result = { run: runs.get(game), duration: Math.round(game.time * 1000), score: game.score };
      retainFinishedRun(result);
      refreshForm();
    }
  };

  function refreshForm() {
    post.disabled = true;
    if (!result?.score) { status.textContent = "Score points to join the leaderboard."; return; }
    if (result.run?.pending) { status.textContent = "Connecting to the leaderboard…"; return; }
    if (!result.run?.id) { status.textContent = "Leaderboard unavailable for this run. Your personal best is still saved."; return; }
    post.disabled = false;
    status.textContent = "";
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!result?.run?.id || post.disabled) return;
    const current = result;
    const nickname = name.value.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,19}$/.test(nickname)) {
      status.textContent = "Use 2 to 20 letters, numbers, spaces, hyphens, or underscores.";
      return;
    }
    post.disabled = true;
    status.textContent = "Posting score…";
    try {
      await request({ action: "submit", id: current.run.id, nickname, duration: current.duration,
        score: current.score, events: current.run.events });
      if (saved?.run.id === current.run.id) saveLocal(null);
      if (result !== current) return;
      try { localStorage.setItem("cartNarc.nickname", nickname); } catch {}
      status.textContent = "Score posted.";
      openBoard(post, current.run.cart);
    } catch (error) {
      if (result !== current) return;
      status.textContent = error.name === "AbortError" || error instanceof TypeError ?
        "Could not connect. Please try again." : error.message;
      post.disabled = false;
    }
  });

  async function openBoard(trigger, cart = "standard") {
    focusBack = trigger;
    const source = trigger.closest(".overlay");
    if (source) source.hidden = true;
    $("leaderboard").hidden = false;
    $("boardCart").value = cart;
    $("closeBoard").focus();
    await loadBoard();
  }
  let boardRequest=0;
  async function loadBoard() {
    const requestId=++boardRequest;
    $("boardScores").replaceChildren();
    $("boardStatus").textContent = "Loading scores…";
    try {
      const { scores } = await request(null, $("boardCart").value);
      if (requestId !== boardRequest) return;
      $("boardStatus").textContent = scores.length ? "" : "No scores yet.";
      for (const entry of scores) {
        const li = document.createElement("li"), score = document.createElement("strong");
        score.textContent = money(entry.score);
        li.append(document.createTextNode(entry.nickname + " "), score);
        $("boardScores").append(li);
      }
    } catch {
      if (requestId !== boardRequest) return;
      $("boardStatus").textContent = "Leaderboard unavailable. You can still play.";
    }
  }

  $("openBoard").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !$("leaderboard")) return;
    event.preventDefault();
    openBoard(event.currentTarget).catch(() => location.assign(event.currentTarget?.href || "/apps/cart-narc/leaderboard/"));
  });
  $("boardCart").addEventListener("change", loadBoard);
  $("closeBoard").addEventListener("click", () => {
    $("leaderboard").hidden = true;
    const source = focusBack?.closest(".overlay");
    if (source) source.hidden = false;
    if (source === pendingPanel && focusBack?.disabled) closeLastRun(); else if (focusBack?.disabled) $("again").focus(); else focusBack?.focus();
  });
  try { name.value = localStorage.getItem("cartNarc.nickname") || ""; } catch {}
})();
