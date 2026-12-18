// =========================================================================
// game-update.js — SUPER GERARDO LEVEL DEVIL CHAOS + HORROR + SUPABASE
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
        "position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:40;" +
        "color:#fff;font-weight:900;font-size:12px;padding:7px 16px;" +
        "border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.16s ease;" +
        "box-shadow:0 10px 28px rgba(0,0,0,0.55);letter-spacing:0.4px;";
      document.body.appendChild(toast);
    }
    toast.style.background = color;
    toast.textContent = msg;
    toast.style.opacity = "1";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 1500);
  }

  function screenShake(intensity = 10, ms = 260) {
    const canvas = document.getElementById("game");
    if (!canvas) return;
    const start = performance.now();
    function step(now) {
      const t = (now - start) / ms;
      if (t >= 1) {
        canvas.style.transform = "";
        return;
      }
      const mag = intensity * (1 - t);
      const dx = (Math.random() * 2 - 1) * mag;
      const dy = (Math.random() * 2 - 1) * mag;
      canvas.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // =======================================================================
  // HORROR ENEMY UPGRADE
  // =======================================================================
  const horrorRig = {
    upgradedMeshes: new WeakSet(),
    animatedEyes: []
  };

  function buildHorrorParts(THREE, isCone = false) {
    const group = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: isCone ? 0xff9f1c : 0xff1e38 });
    const eyeGeo = new THREE.SphereGeometry(isCone ? 0.15 : 0.18, 10, 10);

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.22, isCone ? 0.25 : 0.35, 0.72);
    rightEye.position.set(0.22, isCone ? 0.25 : 0.35, 0.72);
    group.add(leftEye, rightEye);

    const hornMat = new THREE.MeshStandardMaterial({
      color: 0x16070c,
      roughness: 0.35,
      metalness: 0.35,
      emissive: 0x5c0615,
      emissiveIntensity: 0.65
    });
    const hornGeo = new THREE.ConeGeometry(0.15, 0.72, 6);
    const leftHorn = new THREE.Mesh(hornGeo, hornMat);
    const rightHorn = new THREE.Mesh(hornGeo, hornMat);
    leftHorn.position.set(-0.34, isCone ? 0.95 : 1.05, 0.05);
    rightHorn.position.set(0.34, isCone ? 0.95 : 1.05, 0.05);
    leftHorn.rotation.z = 0.28;
    rightHorn.rotation.z = -0.28;
    group.add(leftHorn, rightHorn);

    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xb91c1c,
      transparent: true,
      opacity: 0.26,
      wireframe: true
    });
    const aura = new THREE.Mesh(new THREE.OctahedronGeometry(isCone ? 0.9 : 1.12, 0), auraMat);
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
            child.material.color.setHex(isCone ? 0x2b0912 : 0x190818);
            if ("emissive" in child.material) {
              child.material.emissive.setHex(isCone ? 0x6b0b1f : 0x450624);
              child.material.emissiveIntensity = 0.55;
            }
            child.material.roughness = 0.3;
          }
        });

        const parts = buildHorrorParts(threeRef, isCone);
        mesh.add(parts.group);
        horrorRig.animatedEyes.push({ ...parts, isCone });
      }
    };

    applyToList(enemies, false);
    applyToList(coneObstacles, true);
  }

  function tickHorrorPulse(nowMs) {
    const pulse = 0.7 + Math.sin(nowMs * 0.015) * 0.4;
    for (let i = horrorRig.animatedEyes.length - 1; i >= 0; i--) {
      const entry = horrorRig.animatedEyes[i];
      if (!entry.leftEye || !entry.leftEye.parent) {
        horrorRig.animatedEyes.splice(i, 1);
        continue;
      }
      const s = entry.isCone ? 0.85 + pulse * 0.3 : 0.9 + pulse * 0.35;
      entry.leftEye.scale.setScalar(s);
      entry.rightEye.scale.setScalar(s);
      if (entry.aura) {
        entry.aura.rotation.y += 0.04;
        entry.aura.rotation.x += 0.02;
      }
    }
  }

  // =======================================================================
  // UNPREDICTABLE LEVEL DEVIL CHAOS ENGINE
  // =======================================================================
  const chaos = {
    hookedFrames: 0,
    lastGameRef: null,
    stageKey: "",
    platformStates: new WeakMap(),
    coneStates: new WeakMap(),
    reverseZones: [
      { x: 920, w: 260, duration: 240, label: "REVERSE CONTROLS! (Kaliwa = Kanan)" },
      { x: 1980, w: 280, duration: 280, label: "AUDIT CHAOS: Baligtad ang controls!" },
      { x: 3050, w: 300, duration: 300, label: "FINAL TROLL: Huwag mag-panic!" }
    ],
    triggeredReverse: new Set(),
    reverseFrames: 0,
    flagDodges: 0,
    savedKeys: null,
    ceilingBlocks: [],
    ceilingSpawned: new Set(),
    fakeDropCooldown: 0
  };

  function restoreReversedKeys() {
    if (!chaos.savedKeys) return;
    const keys = chaos.savedKeys;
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
    chaos.savedKeys = null;
  }

  function clearCeilingBlocks(scene) {
    if (scene) {
      for (const b of chaos.ceilingBlocks) {
        if (b.mesh) scene.remove(b.mesh);
      }
    }
    chaos.ceilingBlocks = [];
    chaos.ceilingSpawned.clear();
  }

  function resetTrollLayer() {
    chaos.stageKey = "";
    chaos.platformStates = new WeakMap();
    chaos.coneStates = new WeakMap();
    chaos.triggeredReverse.clear();
    chaos.reverseFrames = 0;
    chaos.flagDodges = 0;
    chaos.fakeDropCooldown = 0;
    clearCeilingBlocks(chaos.lastGameRef && chaos.lastGameRef.scene);
    restoreReversedKeys();
  }

  function applyReverseControls(keys, active, dt) {
    if (!keys) return;
    chaos.savedKeys = keys;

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
      chaos.reverseFrames = Math.max(0, chaos.reverseFrames - dt);
      if (chaos.reverseFrames <= 0) {
        restoreReversedKeys();
        showTrollToast("Normal na ulit ang controls.", "#16a34a");
      }
    }
  }

  function spawnCeilingBlock(gameRef, worldX) {
    const THREE = gameRef.THREE || window.THREE;
    const scene = gameRef.scene;
    if (!THREE || !scene) return;

    const geo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.7,
      roughness: 0.25
    });
    const mesh = new THREE.Mesh(geo, mat);
    const xPos = typeof gameRef.toX === "function" ? gameRef.toX(worldX) : worldX * 0.04;
    const startY = typeof gameRef.toY === "function" ? gameRef.toY(-360) : 14;
    mesh.position.set(xPos, startY, 0);
    scene.add(mesh);

    chaos.ceilingBlocks.push({
      mesh,
      x: worldX,
      y: -360,
      vy: 0,
      active: true
    });
    screenShake(8, 200);
    showTrollToast("HEADS UP! May bumabagsak na AUDIT BLOCK!", "#dc2626");
  }

  function tickTrollLayer(gameRef) {
    chaos.hookedFrames += 1;
    chaos.lastGameRef = gameRef || chaos.lastGameRef;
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
      scene,
      THREE
    } = gameRef;

    upgradeEnemiesToHorror(enemies, coneObstacles, THREE);
    if (!player) return;

    const stageKey = String(currentStageIndex);
    if (chaos.stageKey !== stageKey) {
      chaos.stageKey = stageKey;
      chaos.triggeredReverse.clear();
      chaos.reverseFrames = 0;
      chaos.flagDodges = 0;
      chaos.fakeDropCooldown = 0;
      clearCeilingBlocks(scene);
      restoreReversedKeys();
    }

    const pCenterX = player.x + player.w * 0.5;
    const pBottom = player.y + player.h;

    // 1. UNPREDICTABLE CRUMBLING / VANISHING PLATFORMS
    if (Array.isArray(platforms) && typeof toX === "function" && typeof toY === "function") {
      platforms.forEach((p, idx) => {
        if (!p || !p.mesh || p.y === groundY) return;
        let st = chaos.platformStates.get(p);
        if (!st) {
          st = {
            state: "idle",
            timer: 0,
            origY: p.baseY ?? p.y,
            fallOffset: 0,
            isTroll: (idx + currentStageIndex) % 2 === 1
          };
          chaos.platformStates.set(p, st);
        }
        if (!st.isTroll) return;

        const standingOn =
          player.onGround &&
          pCenterX >= p.x - 8 &&
          pCenterX <= p.x + p.w + 8 &&
          Math.abs(pBottom - p.y) <= 16;

        if (st.state === "idle" && standingOn) {
          st.state = "shaking";
          st.timer = 14; // mabilis na babagsak para Level Devil feels
          screenShake(5, 160);
          showTrollToast("TRAP FLOOR! Huwag tumambay!", "#f59e0b");
        } else if (st.state === "shaking") {
          st.timer -= dt;
          p.mesh.position.x = toX(p.x + p.w * 0.5) + Math.sin(performance.now() * 0.12) * 0.14;
          if (st.timer <= 0) {
            st.state = "falling";
            st.timer = 65;
            st.fallOffset = 0;
          }
        } else if (st.state === "falling") {
          st.fallOffset += (8.5 + currentStageIndex * 1.1) * dt;
          p.y = st.origY + st.fallOffset;
          p.mesh.position.set(toX(p.x + p.w * 0.5), toY(p.y + p.h * 0.5), 0);
          st.timer -= dt;
          if (st.timer <= 0) {
            st.state = "cooldown";
            st.timer = 140;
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

    // 2. CEILING CRUSH BLOCKS (random ambush triggers)
    const ambushPoints = [680, 1420, 2190, 2860, 3440];
    for (const pt of ambushPoints) {
      const key = `${currentStageIndex}:${pt}`;
      if (!chaos.ceilingSpawned.has(key) && Math.abs(pCenterX - pt) < 120) {
        chaos.ceilingSpawned.add(key);
        spawnCeilingBlock(gameRef, pt + 120);
      }
    }

    for (let i = chaos.ceilingBlocks.length - 1; i >= 0; i--) {
      const b = chaos.ceilingBlocks[i];
      b.vy += 0.55 * dt;
      b.y += b.vy * dt;
      b.mesh.rotation.z += 0.14 * dt;
      if (typeof toX === "function" && typeof toY === "function") {
        b.mesh.position.set(toX(b.x), toY(b.y), 0);
      }

      // Hit check sa player
      const hitX = Math.abs(pCenterX - b.x) < 42;
      const hitY = Math.abs((player.y + player.h * 0.5) - b.y) < 46;
      if (hitX && hitY && typeof player.vy === "number") {
        player.vy = -12;
        screenShake(14, 300);
        showTrollToast("BONK! Na-audit ka ng ceiling block!", "#991b1b");
        if (scene) scene.remove(b.mesh);
        chaos.ceilingBlocks.splice(i, 1);
        continue;
      }

      if (b.y > (groundY || 560) + 120) {
        if (scene) scene.remove(b.mesh);
        chaos.ceilingBlocks.splice(i, 1);
      }
    }

    // 3. LUNGING / BAITING CONES
    if (Array.isArray(coneObstacles) && typeof toX === "function") {
      coneObstacles.forEach(cone => {
        if (!cone || !cone.mesh) return;
        let st = chaos.coneStates.get(cone);
        if (!st) {
          st = { triggered: false, lungeFrames: 0, dir: -1 };
          chaos.coneStates.set(cone, st);
        }
        const dist = Math.abs(pCenterX - (cone.x + cone.w * 0.5));
        if (!st.triggered && dist < 175) {
          st.triggered = true;
          st.lungeFrames = 26;
          st.dir = pCenterX < cone.x ? -1 : 1;
          cone.mesh.rotation.z = -st.dir * 0.45;
          screenShake(6, 150);
          showTrollToast("AMBUSH CONE! Sumugod!");
        }
        if (st.lungeFrames > 0) {
          const step = st.dir * (4.2 + currentStageIndex * 0.4) * dt;
          cone.x += step;
          cone.mesh.position.x = toX(cone.x + cone.w * 0.5);
          st.lungeFrames -= dt;
          if (st.lungeFrames <= 0) cone.mesh.rotation.z = 0;
        }
      });
    }

    // 4. REVERSE CONTROLS ZONES
    if (keys) {
      for (let i = 0; i < chaos.reverseZones.length; i++) {
        const z = chaos.reverseZones[i];
        const key = `${currentStageIndex}:${i}`;
        if (!chaos.triggeredReverse.has(key) && pCenterX >= z.x && pCenterX <= z.x + z.w) {
          chaos.triggeredReverse.add(key);
          chaos.reverseFrames = z.duration;
          screenShake(9, 220);
          showTrollToast(z.label, "#dc2626");
        }
      }
      applyReverseControls(keys, chaos.reverseFrames > 0, dt);
    }

    // 5. FAKE / DODGING GOAL FLAG (3x mag-iiba ng pwesto bago ka makatapos)
    if (flagMesh && chaos.flagDodges < 3 && player.x > 3560 + chaos.flagDodges * 85) {
      chaos.flagDodges += 1;
      flagMesh.position.x += 2.2;
      flagMesh.position.y += chaos.flagDodges % 2 === 1 ? 1.8 : -1.2;
      screenShake(7, 180);
      showTrollToast(`FAKE FLAG #${chaos.flagDodges}! Hinahabol ka ng finish line!`, "#9333ea");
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
    upgradeEnemiesToHorror,
    status() {
      return {
        hookedFrames: chaos.hookedFrames,
        hasGameRef: Boolean(chaos.lastGameRef),
        reverseFrames: chaos.reverseFrames,
        flagDodges: chaos.flagDodges
      };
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
