// =========================================================================
// game-update.js — HSE Officer Gerardo 3D (Level Devil Troll + Creepy Enemies + Supabase)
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
    if (!hasSupabaseConfig()) return null;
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json().catch(() => null);
    } catch (err) {
      console.error("[game-update.js] Save failed:", err);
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
        headers: {
          apikey: SUPABASE_API_KEY,
          Authorization: `Bearer ${SUPABASE_API_KEY}`
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json().catch(() => [])) || [];
    } catch (err) {
      console.error("[game-update.js] Load failed:", err);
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
    if (listEl) listEl.innerHTML = "<li>Naglo-load ng leaderboard...</li>";
    const activeName = getActivePlayerName();
    if (Number(finalScore) > 0) {
      await saveScoreToSupabase(activeName, finalScore, stageNumber, won);
    }
    const topScores = await loadTopScoresFromSupabase(10);
    renderLeaderboard(topScores);
  }

  function showTrollToast(msg, color = "#ef4444") {
    let toast = document.getElementById("gerardo-troll-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "gerardo-troll-toast";
      toast.style.cssText =
        "position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:25;" +
        "color:#fff;font-weight:900;font-size:12px;padding:6px 14px;" +
        "border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.2s ease;" +
        "box-shadow:0 8px 24px rgba(0,0,0,0.45);";
      document.body.appendChild(toast);
    }
    toast.style.background = color;
    toast.textContent = msg;
    toast.style.opacity = "1";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 1450);
  }

  // =======================================================================
  // CREEPY ENEMY & CONE UPGRADE (Three.js visual polish)
  // =======================================================================
  const horrorRig = {
    upgradedMeshes: new WeakSet(),
    animatedEyes: []
  };

  function buildHorrorParts(THREE, isCone = false) {
    const group = new THREE.Group();

    const eyeMat = new THREE.MeshBasicMaterial({
      color: isCone ? 0xff9f1c : 0xff1e38
    });
    const eyeGeo = new THREE.SphereGeometry(isCone ? 0.14 : 0.16, 10, 10);

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.22, isCone ? 0.25 : 0.35, 0.72);
    rightEye.position.set(0.22, isCone ? 0.25 : 0.35, 0.72);
    group.add(leftEye, rightEye);

    const hornMat = new THREE.MeshStandardMaterial({
      color: 0x16070c,
      roughness: 0.4,
      metalness: 0.3,
      emissive: 0x450610,
      emissiveIntensity: 0.5
    });
    const hornGeo = new THREE.ConeGeometry(0.14, 0.65, 6);

    const leftHorn = new THREE.Mesh(hornGeo, hornMat);
    const rightHorn = new THREE.Mesh(hornGeo, hornMat);
    leftHorn.position.set(-0.34, isCone ? 0.95 : 1.05, 0.05);
    rightHorn.position.set(0.34, isCone ? 0.95 : 1.05, 0.05);
    leftHorn.rotation.z = 0.28;
    rightHorn.rotation.z = -0.28;
    group.add(leftHorn, rightHorn);

    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x99001f,
      transparent: true,
      opacity: 0.2,
      wireframe: true
    });
    const aura = new THREE.Mesh(
      new THREE.OctahedronGeometry(isCone ? 0.85 : 1.05, 0),
      auraMat
    );
    aura.position.set(0, isCone ? 0.45 : 0.35, 0);
    group.add(aura);

    return { group, leftEye, rightEye, aura };
  }

  function upgradeEnemiesToHorror(enemies, coneObstacles, THREE) {
    const threeRef = THREE || window.THREE;
    if (!threeRef) return;

    const applyToList = (list, isCone) => {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        const mesh = item && item.mesh;
        if (!mesh || horrorRig.upgradedMeshes.has(mesh)) continue;
        horrorRig.upgradedMeshes.add(mesh);

        mesh.traverse(child => {
          if (child.isMesh && child.material && child.material.color) {
            child.material = child.material.clone();
            child.material.color.setHex(isCone ? 0x2b0912 : 0x1b0b1a);
            if ("emissive" in child.material) {
              child.material.emissive.setHex(isCone ? 0x5c0a1a : 0x3b071e);
              child.material.emissiveIntensity = 0.45;
            }
            child.material.roughness = 0.35;
          }
        });

        const { group, leftEye, rightEye, aura } = buildHorrorParts(threeRef, isCone);
        mesh.add(group);
        horrorRig.animatedEyes.push({ leftEye, rightEye, aura, isCone });
      }
    };

    applyToList(enemies, false);
    applyToList(coneObstacles, true);
  }

  function tickHorrorPulse(nowMs) {
    const pulse = 0.7 + Math.sin(nowMs * 0.012) * 0.35;
    for (let i = horrorRig.animatedEyes.length - 1; i >= 0; i--) {
      const entry = horrorRig.animatedEyes[i];
      if (!entry.leftEye || !entry.leftEye.parent) {
        horrorRig.animatedEyes.splice(i, 1);
        continue;
      }
      const s = entry.isCone ? 0.85 + pulse * 0.25 : 0.9 + pulse * 0.3;
      entry.leftEye.scale.setScalar(s);
      entry.rightEye.scale.setScalar(s);
      if (entry.aura) {
        entry.aura.rotation.y += 0.03;
        entry.aura.rotation.x += 0.015;
      }
    }
  }

  // =======================================================================
  // LEVEL DEVIL TROLL MECHANICS
  // =======================================================================
  const troll = {
    stageKey: "",
    platformStates: new WeakMap(),
    coneStates: new WeakMap(),
    reverseZones: [
      { x: 1180, w: 260, duration: 240, label: "REVERSE CONTROLS! (Kaliwa = Kanan)" },
      { x: 2450, w: 280, duration: 270, label: "BALIW NA AUDIT: Baligtad ang controls!" }
    ],
    triggeredReverse: new Set(),
    reverseFrames: 0,
    flagDodged: false,
    savedKeys: null
  };

  function resetTrollLayer() {
    troll.stageKey = "";
    troll.platformStates = new WeakMap();
    troll.coneStates = new WeakMap();
    troll.triggeredReverse.clear();
    troll.reverseFrames = 0;
    troll.flagDodged = false;
    restoreReversedKeys();
  }

  function restoreReversedKeys() {
    if (!troll.savedKeys) return;
    const keys = troll.savedKeys;
    if (keys._trollReversed) {
      const tmpL = Boolean(keys.ArrowLeft);
      keys.ArrowLeft = Boolean(keys.ArrowRight);
      keys.ArrowRight = tmpL;

      const tmpA = Boolean(keys.KeyA);
      keys.KeyA = Boolean(keys.KeyD);
      keys.KeyD = tmpA;

      const tmpTouchL = Boolean(keys.left);
      keys.left = Boolean(keys.right);
      keys.right = tmpTouchL;
      keys._trollReversed = false;
    }
    troll.savedKeys = null;
  }

  function applyReverseControls(keys, active, dt) {
    if (!keys) return;
    troll.savedKeys = keys;

    if (active && !keys._trollReversed) {
      const tmpL = Boolean(keys.ArrowLeft);
      keys.ArrowLeft = Boolean(keys.ArrowRight);
      keys.ArrowRight = tmpL;

      const tmpA = Boolean(keys.KeyA);
      keys.KeyA = Boolean(keys.KeyD);
      keys.KeyD = tmpA;

      const tmpTouchL = Boolean(keys.left);
      keys.left = Boolean(keys.right);
      keys.right = tmpTouchL;
      keys._trollReversed = true;
    } else if (!active && keys._trollReversed) {
      restoreReversedKeys();
    }

    if (active) {
      troll.reverseFrames = Math.max(0, troll.reverseFrames - dt);
      if (troll.reverseFrames <= 0) {
        restoreReversedKeys();
        showTrollToast("Normal na ulit ang controls.", "#16a34a");
      }
    }
  }

  function tickTrollLayer(gameRef) {
    tickHorrorPulse(performance.now());

    if (!gameRef || gameRef.state !== "play") {
      restoreReversedKeys();
      return;
    }

    const {
      currentStageIndex = 0,
      player,
      platforms,
      enemies,
      coneObstacles,
      keys,
      dt = 1,
      toX,
      toY,
      groundY,
      flagMesh,
      THREE
    } = gameRef;

    upgradeEnemiesToHorror(enemies, coneObstacles, THREE);
    if (!player) return;

    const currentStageKey = String(currentStageIndex);
    if (troll.stageKey !== currentStageKey) {
      troll.stageKey = currentStageKey;
      troll.triggeredReverse.clear();
      troll.reverseFrames = 0;
      troll.flagDodged = false;
      restoreReversedKeys();
    }

    const pCenterX = player.x + player.w * 0.5;
    const pBottom = player.y + player.h;

    // 1. CRUMBLING / FALLING PLATFORMS
    if (Array.isArray(platforms) && typeof toX === "function" && typeof toY === "function") {
      platforms.forEach((p, idx) => {
        if (!p || !p.mesh || p.y === groundY) return;
        if (idx % 2 === 0 && currentStageIndex < 2) return;

        let st = troll.platformStates.get(p);
        if (!st) {
          st = {
            state: "idle",
            timer: 0,
            origY: p.baseY ?? p.y,
            fallOffset: 0
          };
          troll.platformStates.set(p, st);
        }

        const standingOn =
          player.onGround &&
          pCenterX >= p.x - 6 &&
          pCenterX <= p.x + p.w + 6 &&
          Math.abs(pBottom - p.y) <= 14;

        if (st.state === "idle" && standingOn) {
          st.state = "shaking";
          st.timer = 26;
          showTrollToast("CRUMBLE! Huwag kang tumambay dyan!", "#f59e0b");
        } else if (st.state === "shaking") {
          st.timer -= dt;
          const jitter = Math.sin(performance.now() * 0.08) * 0.08;
          p.mesh.position.x = toX(p.x + p.w * 0.5) + jitter;
          if (st.timer <= 0) {
            st.state = "falling";
            st.timer = 75;
            st.fallOffset = 0;
          }
        } else if (st.state === "falling") {
          st.fallOffset += (6.5 + currentStageIndex * 0.9) * dt;
          p.y = st.origY + st.fallOffset;
          p.mesh.position.set(toX(p.x + p.w * 0.5), toY(p.y + p.h * 0.5), 0);
          st.timer -= dt;
          if (st.timer <= 0) {
            st.state = "cooldown";
            st.timer = 130;
            p.mesh.visible = false;
            p.y = 9999;
          }
        } else if (st.state === "cooldown") {
          st.timer -= dt;
          if (st.timer <= 0) {
            st.state = "idle";
            st.fallOffset = 0;
            p.y = st.origY;
            p.mesh.visible = true;
            p.mesh.position.set(toX(p.x + p.w * 0.5), toY(p.y + p.h * 0.5), 0);
          }
        }
      });
    }

    // 2. LUNGING / BAITING HAZARD CONES
    if (Array.isArray(coneObstacles) && typeof toX === "function") {
      coneObstacles.forEach((cone, idx) => {
        if (!cone || !cone.mesh) return;
        let st = troll.coneStates.get(cone);
        if (!st) {
          st = { triggered: false, lungeFrames: 0, dir: -1 };
          troll.coneStates.set(cone, st);
        }
        const dist = Math.abs(pCenterX - (cone.x + cone.w * 0.5));
        if (!st.triggered && dist < 145 && idx % 2 === 0) {
          st.triggered = true;
          st.lungeFrames = 22;
          st.dir = pCenterX < cone.x ? -1 : 1;
          cone.mesh.rotation.z = -st.dir * 0.35;
          showTrollToast("BAIT CONE! Umiwas ka!");
        }
        if (st.lungeFrames > 0) {
          const step = st.dir * (3.1 + currentStageIndex * 0.35) * dt;
          cone.x += step;
          cone.mesh.position.x = toX(cone.x + cone.w * 0.5);
          st.lungeFrames -= dt;
          if (st.lungeFrames <= 0) {
            cone.mesh.rotation.z = 0;
          }
        }
      });
    }

    // 3. REVERSE CONTROLS ZONES
    if (keys) {
      for (let i = 0; i < troll.reverseZones.length; i++) {
        const z = troll.reverseZones[i];
        const key = `${currentStageIndex}:${i}`;
        if (
          !troll.triggeredReverse.has(key) &&
          pCenterX >= z.x &&
          pCenterX <= z.x + z.w
        ) {
          troll.triggeredReverse.add(key);
          troll.reverseFrames = z.duration;
          showTrollToast(z.label, "#dc2626");
        }
      }
      applyReverseControls(keys, troll.reverseFrames > 0, dt);
    }

    // 4. MOVING / DODGING FLAG BAIT SA DULO
    if (flagMesh && !troll.flagDodged && player.x > 3680) {
      troll.flagDodged = true;
      flagMesh.position.y += 1.6;
      showTrollToast("NICE TRY! Tumaas ang flag!", "#9333ea");
    }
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
    resetTrollLayer,
    restoreReversedKeys,
    upgradeEnemiesToHorror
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
