// =========================================================================
// game-update.js — HSE Officer Gerardo 3D (Supabase + Hooks + Troll Layer)
// =========================================================================
(() => {
  const DEFAULT_PLAYER_NAME = "yeth awayan";
  const STORAGE_KEY = "gerardo_player_name";

  const SUPABASE_URL =
    window.SUPABASE_URL || "https://xivvcboyeeubqqxrpqkp.supabase.co";
  const SUPABASE_API_KEY =
    window.SUPABASE_API_KEY || "sb_publishable_cPVCZUDV-0kxC9P9LvTYcQ_6sgQXqon";
  const SUPABASE_TABLE = "scores";

  function sanitizeName(raw) {
    const cleaned = String(raw || "").trim().slice(0, 30);
    return cleaned || DEFAULT_PLAYER_NAME;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActivePlayerName() {
    const input = document.getElementById("gerardo-player-name");
    const raw =
      (input && input.value) ||
      window.playerName ||
      (window.localStorage && localStorage.getItem(STORAGE_KEY)) ||
      DEFAULT_PLAYER_NAME;

    const clean = sanitizeName(raw);
    try {
      localStorage.setItem(STORAGE_KEY, clean);
    } catch (_) {}
    window.playerName = clean;
    return clean;
  }

  function hasSupabaseConfig() {
    return (
      typeof SUPABASE_URL === "string" &&
      typeof SUPABASE_API_KEY === "string" &&
      SUPABASE_URL.startsWith("https://") &&
      SUPABASE_API_KEY.trim().length > 0 &&
      !SUPABASE_API_KEY.includes("PASTE_YOUR_PUBLISHABLE_KEY_HERE")
    );
  }

  async function saveScoreToSupabase(playerName, finalScore, stageNumber = 1, won = false) {
    if (!hasSupabaseConfig()) {
      console.warn("[game-update.js] Supabase publishable key not set yet.");
      return null;
    }

    const cleanName = sanitizeName(playerName);
    const cleanScore = Math.max(0, Math.floor(Number(finalScore) || 0));
    const cleanStage = Math.max(1, Math.floor(Number(stageNumber) || 1));

    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_API_KEY,
          Authorization: `Bearer ${SUPABASE_API_KEY}`,
          Prefer: "return=representation"
        },
        body: JSON.stringify({
          player_name: cleanName,
          score: cleanScore,
          stage: cleanStage,
          won: Boolean(won)
        })
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errorText}`);
      }

      return await res.json().catch(() => null);
    } catch (err) {
      console.error("[game-update.js] Failed to save score to Supabase:", err);
      return null;
    }
  }

  async function loadTopScoresFromSupabase(limit = 10) {
    if (!hasSupabaseConfig()) return [];
    const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
    const url =
      `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}` +
      `?select=id,player_name,score,stage,created_at` +
      `&order=score.desc,created_at.asc&limit=${safeLimit}`;

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          apikey: SUPABASE_API_KEY,
          Authorization: `Bearer ${SUPABASE_API_KEY}`
        }
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errorText}`);
      }

      return (await res.json().catch(() => [])) || [];
    } catch (err) {
      console.error("[game-update.js] Failed to load scores from Supabase:", err);
      return [];
    }
  }

  function getOrCreateLeaderboardElement() {
    let listEl = document.getElementById("leaderboard-list");
    const overlay = document.getElementById("overlay");
    const startButton = document.getElementById("start");

    if (!listEl && overlay) {
      let box = document.getElementById("supabase-leaderboard-box");
      if (!box) {
        box = document.createElement("div");
        box.id = "supabase-leaderboard-box";
        box.style.cssText =
          "margin-top:14px;padding:10px 14px;border-radius:10px;" +
          "background:rgba(10,16,28,0.72);color:#f8fafc;text-align:left;" +
          "max-width:380px;width:100%;margin-left:auto;margin-right:auto;";

        const heading = document.createElement("div");
        heading.textContent = "TOP SCORES (LEADERBOARD)";
        heading.style.cssText =
          "font-weight:800;font-size:13px;letter-spacing:0.06em;" +
          "margin-bottom:6px;color:#facc15;";

        listEl = document.createElement("ol");
        listEl.id = "leaderboard-list";
        listEl.style.cssText =
          "margin:0;padding-left:20px;font-size:13px;line-height:1.5;" +
          "max-height:160px;overflow:auto;";

        box.appendChild(heading);
        box.appendChild(listEl);

        if (startButton && startButton.parentNode === overlay) {
          overlay.insertBefore(box, startButton);
        } else {
          overlay.appendChild(box);
        }
      } else {
        listEl = box.querySelector("#leaderboard-list");
      }
    }
    return listEl;
  }

  function renderLeaderboard(rows) {
    const listEl = getOrCreateLeaderboardElement();
    if (!listEl) return;

    if (!Array.isArray(rows) || rows.length === 0) {
      listEl.innerHTML = "<li>Wala pang naitalang score.</li>";
      return;
    }

    listEl.innerHTML = rows
      .map(row => {
        const safeName = escapeHtml(row.player_name || DEFAULT_PLAYER_NAME);
        const safeScore = Number(row.score || 0).toLocaleString();
        const safeStage = Number(row.stage || 1);
        return (
          `<li><strong>${safeName}</strong> — ${safeScore} pts ` +
          `<span style="opacity:0.75">(Stg ${safeStage})</span></li>`
        );
      })
      .join("");
  }

  async function syncGameOverLeaderboard(finalScore, stageNumber = 1, won = false) {
    const listEl = getOrCreateLeaderboardElement();
    if (listEl) {
      listEl.innerHTML = "<li>Naglo-load ng leaderboard...</li>";
    }

    const activeName = getActivePlayerName();
    if (Number(finalScore) > 0) {
      await saveScoreToSupabase(activeName, finalScore, stageNumber, won);
    }
    const topScores = await loadTopScoresFromSupabase(10);
    renderLeaderboard(topScores);
  }

  function showTrollToast(msg) {
    let toast = document.getElementById("gerardo-troll-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "gerardo-troll-toast";
      toast.style.cssText =
        "position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:25;" +
        "background:rgba(239,68,68,0.92);color:#fff;font-weight:900;font-size:12px;" +
        "padding:6px 14px;border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.25s ease;";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.opacity = "1";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 1500);
  }

  const trollState = {
    triggeredCones: new Set()
  };

  function tickTrollLayer(gameRef) {
    if (!gameRef || gameRef.state !== "play") return;
    const p = gameRef.player;
    const cones = gameRef.coneObstacles;
    if (!p || !Array.isArray(cones)) return;

    cones.forEach((cone, idx) => {
      if (!cone || !cone.mesh) return;
      const dist = Math.abs((p.x + p.w * 0.5) - (cone.x + cone.w * 0.5));
      const key = `${gameRef.currentStageIndex}:${idx}`;
      if (dist < 130 && !trollState.triggeredCones.has(key)) {
        trollState.triggeredCones.add(key);
        cone.mesh.rotation.z = 0.16;
        showTrollToast("AUDIT ALERT: Gumagalaw ang hazard cone!");
        setTimeout(() => {
          if (cone && cone.mesh) cone.mesh.rotation.z = 0;
        }, 650);
      }
    });
  }

  function ensurePlayerNameInput() {
    const overlay = document.getElementById("overlay");
    const startButton = document.getElementById("start");
    if (!overlay || document.getElementById("gerardo-player-row")) return;

    const row = document.createElement("div");
    row.id = "gerardo-player-row";
    row.style.cssText =
      "display:flex;gap:8px;align-items:center;margin:0 0 12px;" +
      "max-width:380px;width:100%;margin-left:auto;margin-right:auto;";
    row.innerHTML = `
      <input
        id="gerardo-player-name"
        type="text"
        maxlength="30"
        placeholder="Pangalan sa Leaderboard (default: yeth awayan)"
        style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid rgba(250,204,21,0.5);background:rgba(15,23,42,0.9);color:#f8fafc;font-size:13px;outline:none;"
      />
    `;

    if (startButton && startButton.parentNode === overlay) {
      overlay.insertBefore(row, startButton);
    } else {
      overlay.appendChild(row);
    }
  }

  window.getActivePlayerName = getActivePlayerName;
  window.saveScoreToSupabase = saveScoreToSupabase;
  window.loadTopScoresFromSupabase = loadTopScoresFromSupabase;
  window.renderLeaderboard = renderLeaderboard;
  window.syncGameOverLeaderboard = syncGameOverLeaderboard;

  window.gerardoUpdate = {
    tickTrollLayer,
    showTrollToast,
    resetTrollLayer() {
      trollState.triggeredCones.clear();
    }
  };

  window.gerardoGame = Object.assign(window.gerardoGame || {}, {
    getPlayerName: getActivePlayerName,
    setPlayerName(name) {
      const clean = sanitizeName(name);
      try {
        localStorage.setItem(STORAGE_KEY, clean);
      } catch (_) {}
      window.playerName = clean;
      const input = document.getElementById("gerardo-player-name");
      if (input) input.value = clean;
      return clean;
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    ensurePlayerNameInput();
    const input = document.getElementById("gerardo-player-name");
    if (input) {
      input.value = getActivePlayerName();
      input.addEventListener("input", () => getActivePlayerName());
      input.addEventListener("change", () => getActivePlayerName());
    }
    loadTopScoresFromSupabase(10)
      .then(renderLeaderboard)
      .catch(() => {});
  });
})();
