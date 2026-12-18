// =========================================================================
// GAME-UPDATE.JS - PLAYER NAME, HOOKS & SAFE FALLBACKS
// =========================================================================
(function initGerardoUpdateLayer() {
  const DEFAULT_NAME = "yeth awayan";

  function sanitizeName(raw) {
    const cleaned = String(raw || "").trim().slice(0, 30);
    return cleaned || DEFAULT_NAME;
  }

  function getActivePlayerName() {
    const input = document.getElementById("gerardo-player-name");
    const raw =
      (input && input.value) ||
      window.playerName ||
      (window.localStorage && localStorage.getItem("gerardo_player_name")) ||
      DEFAULT_NAME;

    const clean = sanitizeName(raw);
    try {
      localStorage.setItem("gerardo_player_name", clean);
    } catch (_) {}
    window.playerName = clean;
    return clean;
  }

  window.getActivePlayerName = getActivePlayerName;

  window.gerardoGame = Object.assign(window.gerardoGame || {}, {
    setPlayerName(name) {
      const clean = sanitizeName(name);
      try {
        localStorage.setItem("gerardo_player_name", clean);
      } catch (_) {}
      window.playerName = clean;
      const input = document.getElementById("gerardo-player-name");
      if (input) input.value = clean;
      return clean;
    },
    getPlayerName: getActivePlayerName
  });

  window.addEventListener("DOMContentLoaded", () => {
    const overlay = document.querySelector("#overlay");
    const startBtn = document.querySelector("#start");
    if (!overlay || document.getElementById("gerardo-player-row")) return;

    const row = document.createElement("div");
    row.id = "gerardo-player-row";
    row.style.cssText = "display:flex;gap:8px;align-items:center;margin:10px 0 6px;";
    row.innerHTML = `
      <input
        id="gerardo-player-name"
        type="text"
        maxlength="30"
        placeholder="Pangalan sa Leaderboard (default: yeth awayan)"
        style="flex:1;padding:7px 10px;border-radius:8px;border:1px solid rgba(250,204,21,0.5);background:rgba(15,23,42,0.85);color:#f8fafc;font-size:13px;"
      />
    `;

    if (startBtn && startBtn.parentNode === overlay) {
      overlay.insertBefore(row, startBtn);
    } else {
      overlay.appendChild(row);
    }

    const input = document.getElementById("gerardo-player-name");
    input.value = getActivePlayerName();
    input.addEventListener("input", () => getActivePlayerName());
    input.addEventListener("change", () => getActivePlayerName());
  });
})();