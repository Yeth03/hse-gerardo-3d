import * as THREE from "three";

// =========================================================================
// SUPABASE LEADERBOARD CONFIG & HELPERS
// =========================================================================
const SUPABASE_URL = "https://xivvcboyeeubqqxrpqkp.supabase.co";
const SUPABASE_API_KEY = "sb_publishable_cPVCZUDV-0kxC9P9LvTYcQ_6sgQXqon";

async function saveScoreToSupabase(playerName, finalScore, stageNumber = 1) {
 if (!SUPABASE_API_KEY || SUPABASE_API_KEY === "PASTE_YOUR_PUBLISHABLE_KEY_HERE")  {
    console.warn("Supabase publishable key not set yet.");
    return null;
  }

  const cleanName = String(playerName || "Gerardo").trim().slice(0, 30) || "Gerardo";
  const cleanScore = Math.max(0, Math.floor(Number(finalScore) || 0));
  const cleanStage = Math.max(1, Math.floor(Number(stageNumber) || 1));

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/scores`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_API_KEY,
        "Authorization": `Bearer ${SUPABASE_API_KEY}`,
        "Prefer": "return=representation"
      },
      body: JSON.stringify({
        player_name: cleanName,
        score: cleanScore,
        stage: cleanStage
      })
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errorText}`);
    }

    return await res.json();
  } catch (err) {
    console.error("Failed to save score to Supabase:", err);
    return null;
  }
}

async function loadTopScoresFromSupabase(limit = 10) {
  if (!SUPABASE_API_KEY || SUPABASE_API_KEY === "PASTE_YOUR_PUBLISHABLE_KEY_HERE") {
    return [];
  }

  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
  const url = `${SUPABASE_URL}/rest/v1/scores?select=id,player_name,score,stage,created_at&order=score.desc,created_at.asc&limit=${safeLimit}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "apikey": SUPABASE_API_KEY,
        "Authorization": `Bearer ${SUPABASE_API_KEY}`
      }
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errorText}`);
    }

    return await res.json();
  } catch (err) {
    console.error("Failed to load scores from Supabase:", err);
    return [];
  }
}

function getOrCreateLeaderboardElement() {
  let listEl = document.getElementById("leaderboard-list");
  if (!listEl && overlay) {
    let box = document.getElementById("supabase-leaderboard-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "supabase-leaderboard-box";
      box.style.marginTop = "14px";
      box.style.padding = "10px 14px";
      box.style.borderRadius = "10px";
      box.style.background = "rgba(10, 16, 28, 0.72)";
      box.style.color = "#f8fafc";
      box.style.textAlign = "left";
      box.style.maxWidth = "380px";
      box.style.width = "100%";

      const heading = document.createElement("div");
      heading.textContent = "TOP SCORES (LEADERBOARD)";
      heading.style.fontWeight = "800";
      heading.style.fontSize = "13px";
      heading.style.letterSpacing = "0.06em";
      heading.style.marginBottom = "6px";
      heading.style.color = "#facc15";

      listEl = document.createElement("ol");
      listEl.id = "leaderboard-list";
      listEl.style.margin = "0";
      listEl.style.paddingLeft = "20px";
      listEl.style.fontSize = "13px";
      listEl.style.lineHeight = "1.5";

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
      const safeName = String(row.player_name || "Gerardo")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const safeScore = Number(row.score || 0).toLocaleString();
      const safeStage = Number(row.stage || 1);
      return `<li><strong>${safeName}</strong> — ${safeScore} pts <span style="opacity:0.75">(Stg ${safeStage})</span></li>`;
    })
    .join("");
}

async function syncGameOverLeaderboard(finalScore, stageNumber) {
  const listEl = getOrCreateLeaderboardElement();
  if (listEl) {
    listEl.innerHTML = "<li>Naglo-load ng leaderboard...</li>";
  }

  const savedName = (window.localStorage && localStorage.getItem("gerardo_player_name")) || "Gerardo";
  if (finalScore > 0) {
    await saveScoreToSupabase(savedName, finalScore, stageNumber);
  }
  const topScores = await loadTopScoresFromSupabase(10);
  renderLeaderboard(topScores);
}

// =========================================================================
// MAIN GAME CODE
// =========================================================================
const canvas = document.querySelector("#game");
const overlay = document.querySelector("#overlay");
const title = document.querySelector("#title");
const message = document.querySelector("#message");
const startButton = document.querySelector("#start");
const scoreLabel = document.querySelector("#score");
const coinLabel = document.querySelector("#coins");
const livesLabel = document.querySelector("#lives");
const soundToggle = document.querySelector("#sound-toggle");
const tapeStatusLabel = document.querySelector("#tape-status");
const tapeButton = document.querySelector("#throw-tape");

async function requestLandscapeLock() {
  try {
    if (screen.orientation && typeof screen.orientation.lock === "function") {
      await screen.orientation.lock("landscape");
    }
  } catch (_) {
    // Binabalewala kung naka-block sa WebView o walang fullscreen/gesture
  }
}

requestLandscapeLock();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6ec3f7);
scene.fog = new THREE.FogExp2(0x9bd8fb, 0.0038);

const camera3D = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 400);
camera3D.position.set(14, 9, 28);

const hemiLight = new THREE.HemisphereLight(0xe6f6ff, 0x4b7043, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6df, 2.3);
sunLight.position.set(20, 38, 28);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 140;
sunLight.shadow.camera.left = -45;
sunLight.shadow.camera.right = 45;
sunLight.shadow.camera.top = 35;
sunLight.shadow.camera.bottom = -20;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

const rimLight = new THREE.DirectionalLight(0x9ad4ff, 0.85);
rimLight.position.set(-18, 16, 20);
scene.add(rimLight);

const SCALE = 0.045;
const groundY = 620;
const worldWidth = 4140;
const height = 720;

const toX = x => x * SCALE;
const toY = y => (groundY - y) * SCALE;

let soundEnabled = true;
let audioCtx = null;

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = "square", delay = 0, gainPeak = 0.08, slideTo = null) {
  const ctxAudio = ensureAudio();
  if (!ctxAudio || !soundEnabled) return;
  const now = ctxAudio.currentTime + delay;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctxAudio.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

const sfx = {
  jump() { playTone(220, 0.14, "square", 0, 0.07, 620); },
  coin() {
    playTone(987.77, 0.07, "square", 0, 0.07);
    playTone(1318.51, 0.18, "square", 0.07, 0.07);
  },
  bump() { playTone(150, 0.09, "triangle", 0, 0.09, 75); },
  stomp() {
    playTone(440, 0.06, "square", 0, 0.08, 140);
    playTone(660, 0.08, "square", 0.05, 0.07);
  },
  hairUp() {
    const notes = [
      [392.00, 0.07, 0], [493.88, 0.07, 0.07],
      [587.33, 0.07, 0.14], [783.99, 0.18, 0.21]
    ];
    notes.forEach(([f, d, t]) => playTone(f, d, "square", t, 0.075));
  },
  extraLife() {
    const notes = [
      [523.25, 0.08, 0], [659.25, 0.08, 0.08], [783.99, 0.08, 0.16],
      [1046.5, 0.1, 0.24], [783.99, 0.08, 0.36], [1046.5, 0.24, 0.45]
    ];
    notes.forEach(([f, d, t]) => playTone(f, d, "square", t, 0.085));
  },
  lifeLost() {
    playTone(329.63, 0.12, "triangle", 0, 0.09, 220);
    playTone(220.00, 0.22, "triangle", 0.12, 0.09, 130);
  },
  swimsuit() {
    playTone(587.33, 0.09, "square", 0, 0.075);
    playTone(783.99, 0.09, "square", 0.09, 0.075);
    playTone(1046.5, 0.22, "square", 0.18, 0.08);
  },
  stageClear() {
    const notes = [
      [523.25, 0.09, 0], [659.25, 0.09, 0.09],
      [783.99, 0.09, 0.18], [1046.5, 0.26, 0.27]
    ];
    notes.forEach(([f, d, t]) => playTone(f, d, "square", t, 0.08));
  },
  lose() {
    const notes = [493.88, 466.16, 440, 415.3, 392, 349.23, 293.66];
    notes.forEach((n, idx) => {
      playTone(n, idx === notes.length - 1 ? 0.32 : 0.11, "triangle", idx * 0.11, 0.09);
    });
  },
  win() {
    const melody = [
      [523.25, 0.1, 0], [659.25, 0.1, 0.11], [783.99, 0.1, 0.22],
      [1046.5, 0.16, 0.33], [783.99, 0.1, 0.52], [1046.5, 0.35, 0.64]
    ];
    melody.forEach(([f, d, t]) => playTone(f, d, "square", t, 0.08));
  }
};

const bgmLeadPattern = [
  659.25, 659.25, 0, 659.25, 0, 523.25, 659.25, 0,
  783.99, 0, 0, 0, 392.00, 0, 0, 0
];
const bgmBassPattern = [
  164.81, 0, 164.81, 0, 164.81, 0, 130.81, 164.81,
  196.00, 0, 196.00, 0, 98.00, 0, 98.00, 0
];
let bgmStep = 0;
let bgmTimer = null;

function stopBgm() {
  if (bgmTimer !== null) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function startBgm() {
  stopBgm();
  if (!soundEnabled || state !== "play") return;
  bgmTimer = setInterval(() => {
    if (!soundEnabled || state !== "play") return;
    const leadFreq = bgmLeadPattern[bgmStep % bgmLeadPattern.length];
    const bassFreq = bgmBassPattern[bgmStep % bgmBassPattern.length];
    if (leadFreq > 0) playTone(leadFreq, 0.11, "square", 0, 0.025);
    if (bassFreq > 0) playTone(bassFreq, 0.13, "triangle", 0, 0.045);
    bgmStep++;
  }, 150);
}

if (soundToggle) {
  soundToggle.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggle.textContent = soundEnabled ? "SFX: ON" : "SFX: OFF";
    if (soundEnabled) {
      ensureAudio();
      sfx.coin();
      startBgm();
    } else {
      stopBgm();
    }
  });
}

function createHseVestTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d");

  g.fillStyle = "#b7e628";
  g.fillRect(0, 0, 1024, 512);

  g.fillStyle = "rgba(0,0,0,0.04)";
  for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 1024, 2);

  g.fillStyle = "#f2f8fa";
  g.fillRect(0, 96, 1024, 38);
  g.fillRect(0, 378, 1024, 38);

  g.fillStyle = "#141e16";
  g.fillRect(352, 165, 320, 180);

  g.strokeStyle = "#ffffff";
  g.lineWidth = 6;
  g.strokeRect(356, 169, 312, 172);

  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 44px Arial";
  g.fillText("HSE", 512, 225);
  g.fillText("OFFICER", 512, 275);

  g.fillStyle = "#ffe083";
  g.font = "900 22px Arial";
  g.fillText("GERARDO", 512, 316);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createFemSwimsuitTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");

  g.fillStyle = "#ff4d94";
  g.fillRect(0, 0, 512, 256);

  g.fillStyle = "#ffe66d";
  g.fillRect(0, 18, 512, 24);
  g.fillRect(0, 214, 512, 24);

  g.fillStyle = "#fff0f6";
  for (let x = 40; x < 512; x += 88) {
    g.beginPath();
    g.arc(x, 128, 16, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSafetyHelmet(helmetMat, brimMat, ridgeMat) {
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.27, 0.02);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.49, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    helmetMat
  );
  dome.scale.set(0.98, 0.92, 1.05);
  dome.castShadow = true;
  helmetGroup.add(dome);

  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.09, 0.88),
    ridgeMat
  );
  ridge.position.set(0, 0.44, 0);
  ridge.castShadow = true;
  helmetGroup.add(ridge);

  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.57, 0.05, 24),
    brimMat
  );
  brim.scale.set(0.98, 1, 1.08);
  brim.position.set(0, 0.04, 0.04);
  brim.castShadow = true;
  helmetGroup.add(brim);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.04, 0.16),
    helmetMat
  );
  visor.position.set(0, 0.05, 0.52);
  visor.rotation.x = 0.12;
  visor.castShadow = true;
  helmetGroup.add(visor);

  return helmetGroup;
}

function createGerardoHair(hairMat) {
  const hairGroup = new THREE.Group();
  hairGroup.visible = false;

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.43, 18, 14, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.22, Math.PI * 0.65),
    hairMat
  );
  backHair.position.set(0, 0.01, -0.03);
  backHair.scale.set(0.98, 1.06, 0.96);
  backHair.castShadow = true;
  hairGroup.add(backHair);

  const tuftGeo = new THREE.CapsuleGeometry(0.085, 0.28, 6, 10);
  const leftSideHair = new THREE.Mesh(tuftGeo, hairMat);
  leftSideHair.position.set(-0.39, -0.1, -0.14);
  leftSideHair.rotation.set(0.12, 0.15, 0.14);
  leftSideHair.castShadow = true;

  const rightSideHair = new THREE.Mesh(tuftGeo, hairMat);
  rightSideHair.position.set(0.39, -0.1, -0.14);
  rightSideHair.rotation.set(0.12, -0.15, -0.14);
  rightSideHair.castShadow = true;

  hairGroup.add(leftSideHair, rightSideHair);
  return hairGroup;
}

function createSwimsuitShades() {
  const shadesGroup = new THREE.Group();
  shadesGroup.position.set(0, 0.06, 0.42);
  shadesGroup.visible = false;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.25,
    metalness: 0.65
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x1a0b2e,
    roughness: 0.12,
    metalness: 0.8
  });

  const lensGeo = new THREE.BoxGeometry(0.17, 0.095, 0.025);
  const rimGeo = new THREE.BoxGeometry(0.195, 0.12, 0.02);

  [-0.14, 0.14].forEach(lx => {
    const rim = new THREE.Mesh(rimGeo, frameMat);
    rim.position.set(lx, 0, 0);
    shadesGroup.add(rim);

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(lx, 0, 0.008);
    shadesGroup.add(lens);
  });

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.022), frameMat);
  bridge.position.set(0, 0.02, 0);
  shadesGroup.add(bridge);

  [-0.24, 0.24].forEach(tx => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.36), frameMat);
    arm.position.set(tx, 0.01, -0.18);
    shadesGroup.add(arm);
  });

  return shadesGroup;
}

function createPinkRibbonAccent(ribbonMat, ribbonDarkMat) {
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0, 0.22, 0.42);
  ribbonGroup.visible = false;

  const loopGeo = new THREE.SphereGeometry(0.085, 12, 10);
  const leftLoop = new THREE.Mesh(loopGeo, ribbonMat);
  leftLoop.position.set(-0.085, 0.01, 0);
  leftLoop.scale.set(1.25, 0.8, 0.55);
  leftLoop.rotation.z = 0.22;

  const rightLoop = new THREE.Mesh(loopGeo, ribbonMat);
  rightLoop.position.set(0.085, 0.01, 0);
  rightLoop.scale.set(1.25, 0.8, 0.55);
  rightLoop.rotation.z = -0.22;

  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.05), ribbonDarkMat);
  knot.position.set(0, 0.005, 0.01);

  const tailGeo = new THREE.BoxGeometry(0.045, 0.14, 0.018);
  const leftTail = new THREE.Mesh(tailGeo, ribbonMat);
  leftTail.position.set(-0.042, -0.085, 0.005);
  leftTail.rotation.z = 0.24;

  const rightTail = new THREE.Mesh(tailGeo, ribbonMat);
  rightTail.position.set(0.042, -0.085, 0.005);
  rightTail.rotation.z = -0.24;

  ribbonGroup.add(leftLoop, rightLoop, knot, leftTail, rightTail);
  return ribbonGroup;
}

function createBeltGear() {
  const radioMat = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.45, metalness: 0.2 });
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.35, metalness: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x4cff72, emissive: 0x1ea845, roughness: 0.3 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x8d582c, roughness: 0.72 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.85 });
  const metalClipMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 });

  const walkieTalkie = new THREE.Group();
  walkieTalkie.position.set(-0.52, -0.45, 0.14);
  walkieTalkie.rotation.set(0.08, 0.25, -0.1);

  const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.09), radioMat);
  radioBody.castShadow = true;
  walkieTalkie.add(radioBody);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.32, 8), antennaMat);
  antenna.position.set(-0.02, 0.28, 0);
  walkieTalkie.add(antenna);

  const led = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.02), ledMat);
  led.position.set(0.02, 0.09, 0.05);
  walkieTalkie.add(led);

  const clipboard = new THREE.Group();
  clipboard.position.set(0.53, -0.48, 0.12);
  clipboard.rotation.set(0.12, -0.25, 0.14);

  const board = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.24), boardMat);
  board.castShadow = true;
  clipboard.add(board);

  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.28, 0.19), paperMat);
  sheet.position.set(0.025, -0.01, 0);
  clipboard.add(sheet);

  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.1), metalClipMat);
  clip.position.set(0.03, 0.15, 0);
  clipboard.add(clip);

  return { walkieTalkie, clipboard };
}

function buildRealisticGerardo() {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd49460,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.24,
    clearcoatRoughness: 0.38
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x241914,
    roughness: 0.62,
    metalness: 0.08
  });

  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x244733, roughness: 0.75 });
  const vestMat = new THREE.MeshStandardMaterial({
    map: createHseVestTexture(),
    roughness: 0.48,
    metalness: 0.1
  });
  const femSwimMat = new THREE.MeshStandardMaterial({
    map: createFemSwimsuitTexture(),
    roughness: 0.42
  });
  const skirtTrimMat = new THREE.MeshStandardMaterial({
    color: 0xff85b3,
    roughness: 0.45
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xff69b4,
    roughness: 0.35
  });
  const ribbonDarkMat = new THREE.MeshStandardMaterial({
    color: 0xd63384,
    roughness: 0.4
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x223140, roughness: 0.78 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1815, roughness: 0.42 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2c1f16, roughness: 0.42 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xf0c44d, metalness: 0.85, roughness: 0.25 });

  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xd9261c,
    roughness: 0.24,
    metalness: 0.1
  });
  const helmetTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2c1614,
    roughness: 0.45,
    metalness: 0.05
  });
  const helmetStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fa,
    roughness: 0.3
  });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.22;
  root.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.56, 10, 18), shirtMat);
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.495, 0.515, 0.86, 24), vestMat);
  vest.scale.set(1.1, 1, 0.86);
  vest.rotation.y = Math.PI;
  vest.castShadow = true;
  bodyPivot.add(vest);

  const swimsuitGroup = new THREE.Group();
  swimsuitGroup.visible = false;

  const swimsuitBodice = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.49, 0.66, 24), femSwimMat);
  swimsuitBodice.position.y = 0.02;
  swimsuitBodice.scale.set(1.08, 1, 0.84);
  swimsuitBodice.castShadow = true;
  swimsuitGroup.add(swimsuitBodice);

  const pinkRibbon = createPinkRibbonAccent(ribbonMat, ribbonDarkMat);
  swimsuitGroup.add(pinkRibbon);

  const swimsuitSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.66, 0.36, 24, 1, true), femSwimMat);
  swimsuitSkirt.position.y = -0.44;
  swimsuitSkirt.scale.set(1.12, 1, 0.94);
  swimsuitSkirt.material.side = THREE.DoubleSide;
  swimsuitSkirt.castShadow = true;
  swimsuitGroup.add(swimsuitSkirt);

  const skirtRuffle = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 24), skirtTrimMat);
  skirtRuffle.rotation.x = Math.PI / 2;
  skirtRuffle.position.y = -0.61;
  skirtRuffle.scale.set(1.12, 0.94, 1);
  swimsuitGroup.add(skirtRuffle);

  bodyPivot.add(swimsuitGroup);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.12, 18), beltMat);
  belt.position.y = -0.42;
  belt.scale.set(1.06, 1, 0.82);
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.08), buckleMat);
  buckle.position.set(0, -0.42, 0.41);
  bodyPivot.add(buckle);

  const { walkieTalkie, clipboard } = createBeltGear();
  bodyPivot.add(walkieTalkie, clipboard);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.22, 0.25, 16), skinMat);
  neck.position.y = 0.64;
  neck.castShadow = true;
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.09, 0.03);
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 20), skinMat);
  cranium.scale.set(0.91, 1.09, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), skinMat);
  jaw.position.set(0, -0.19, 0.09);
  jaw.scale.set(0.92, 0.88, 0.92);
  jaw.castShadow = true;
  headGroup.add(jaw);

  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.12), skinMat);
  noseBridge.position.set(0, 0.03, 0.41);
  noseBridge.rotation.x = -0.18;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), skinMat);
  noseTip.position.set(0, -0.04, 0.45);
  noseTip.scale.set(1.05, 0.85, 1.05);
  headGroup.add(noseTip);

  const earGeo = new THREE.SphereGeometry(0.095, 12, 12);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.395, -0.02, -0.01);
  leftEar.scale.set(0.42, 1.15, 0.72);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.395;
  headGroup.add(leftEar, rightEar);

  const hairPowerUpMesh = createGerardoHair(hairMat);
  headGroup.add(hairPowerUpMesh);

  const helmet = createSafetyHelmet(helmetMat, helmetTrimMat, helmetStripeMat);
  headGroup.add(helmet);

  const swimsuitShades = createSwimsuitShades();
  headGroup.add(swimsuitShades);

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.18 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x24170e, roughness: 0.15 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x231c17, roughness: 0.9 });

  [-0.14, 0.14].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), scleraMat);
    eye.position.set(ex, 0.06, 0.37);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), irisMat);
    pupil.position.set(ex, 0.06, 0.415);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.045), browMat);
    brow.position.set(ex, 0.145, 0.39);
    brow.rotation.z = ex < 0 ? 0.07 : -0.07;
    headGroup.add(eye, pupil, brow);
  });

  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.055), browMat);
  mustache.position.set(0, -0.145, 0.4);
  headGroup.add(mustache);

  const legMeshes = [];

  function createArm(side) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.56, 0.42, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.2, 8, 12), shirtMat);
    sleeve.position.y = -0.13;
    sleeve.castShadow = true;
    shoulderPivot.add(sleeve);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 8, 12), skinMat);
    forearm.position.y = -0.16;
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), skinMat);
    hand.position.y = -0.36;
    elbowPivot.add(hand);

    bodyPivot.add(shoulderPivot);
    return { shoulderPivot, elbowPivot };
  }

  function createLeg(side) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.22, 0.82, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.24, 8, 12), pantsMat);
    thigh.position.y = -0.16;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.35, 0);
    hipPivot.add(kneePivot);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.24, 8, 12), pantsMat);
    shin.position.y = -0.16;
    shin.castShadow = true;
    kneePivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.16, 0.46), bootMat);
    boot.position.set(0, -0.37, 0.07);
    boot.castShadow = true;
    kneePivot.add(boot);

    legMeshes.push(thigh, shin);
    root.add(hipPivot);
    return { hipPivot, kneePivot };
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);

  return {
    root,
    bodyPivot,
    headGroup,
    hairPowerUpMesh,
    helmet,
    swimsuitShades,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    walkieTalkie,
    clipboard,
    torso,
    vest,
    belt,
    buckle,
    swimsuitGroup,
    pinkRibbon,
    legMeshes,
    skinMat,
    shirtMat,
    pantsMat
  };
}

const heroRig = buildRealisticGerardo();
scene.add(heroRig.root);

const MAX_HAIR_GROWTH_STACKS = 4;
const LIFE_MILESTONE_COUNT = 5;
const BASE_SHORT_SCALE = 0.78;
const SCALE_PER_STACK = 0.08;

let hairStacks = 0;
let hairPowerUpCycleCount = 0;
let powerUpsCollected = 0;
let tapeUnlocked = false;
let tapeCooldown = 0;
let tapeProjectiles = [];
let targetHeroScale = BASE_SHORT_SCALE;

const tapeProjectileMaterial = new THREE.MeshStandardMaterial({
  color: 0xfacc15,
  roughness: 0.65
});
const tapeStripeMaterial = new THREE.MeshStandardMaterial({
  color: 0x17191a,
  roughness: 0.8
});
const tapeProjectileGeo = new THREE.BoxGeometry(1.45, 0.3, 0.06);
const tapeStripeGeo = new THREE.BoxGeometry(0.11, 0.34, 0.07);

function applyPowerUpGrowth(stacks) {
  const clamped = Math.max(0, Math.min(stacks, MAX_HAIR_GROWTH_STACKS));
  targetHeroScale = BASE_SHORT_SCALE + clamped * SCALE_PER_STACK;

  const active = clamped > 0;
  heroRig.hairPowerUpMesh.visible = active;
  if (!active) {
    heroRig.hairPowerUpMesh.scale.set(1, 1, 1);
    heroRig.hairPowerUpMesh.position.set(0, 0, 0);
    return;
  }
  const extra = clamped - 1;
  const widthScale = 1 + extra * 0.12;
  const lengthScale = 1 + extra * 0.28;
  const backScale = 1 + extra * 0.18;
  heroRig.hairPowerUpMesh.scale.set(widthScale, lengthScale, backScale);
  heroRig.hairPowerUpMesh.position.set(0, -extra * 0.07, -extra * 0.03);
}

function setSwimsuitMode(active) {
  heroRig.vest.visible = !active;
  heroRig.belt.visible = !active;
  heroRig.buckle.visible = !active;
  heroRig.walkieTalkie.visible = !active;
  heroRig.clipboard.visible = !active;
  heroRig.swimsuitGroup.visible = active;
  heroRig.pinkRibbon.visible = active;
  heroRig.swimsuitShades.visible = active;

  heroRig.torso.material = active ? heroRig.skinMat : heroRig.shirtMat;
  heroRig.legMeshes.forEach(m => {
    m.material = active ? heroRig.skinMat : heroRig.pantsMat;
  });
}

// =========================================================================
// 11 STAGES / DIMENSIONS
// =========================================================================
function createAdventureStage(config, stageIndex) {
  const platforms = [
    { x: 0, y: groundY, w: 360, h: 100 },
    ...config.layout.map(([x, y], index) => ({
      x,
      y,
      w: config.platformWidth,
      h: 26,
      ...(config.moving.includes(index)
        ? {
            moveX: 72 + stageIndex * 8,
            speed: 0.032 + stageIndex * 0.002,
            phase: index * 0.7
          }
        : {})
    })),
    { x: 3740, y: groundY, w: 400, h: 100 }
  ];
  const ledges = platforms.slice(1, -1);

  return {
    name: `STAGE ${stageIndex + 1} · ${config.name.toUpperCase()}`,
    shortLabel: `${stageIndex + 1} · ${config.label}`,
    theme: config.theme,
    sky: config.sky,
    fog: config.fog,
    fogDensity: config.fogDensity,
    hemiTop: config.hemiTop,
    hemiBottom: config.hemiBottom,
    sunColor: config.sunColor,
    sunIntensity: config.sunIntensity,
    baseColor: config.baseColor,
    topColor: config.topColor,
    topEmissive: config.topEmissive,
    gravity: config.gravity,
    enemySpeedMult: config.enemySpeedMult,
    flagColor: config.flagColor,
    platforms,
    cones: [
      { x: 270, surfaceY: groundY },
      ...[1, 4, 7, 10].map(index => ({
        x: ledges[index].x + ledges[index].w * 0.65,
        surfaceY: ledges[index].y
      }))
    ],
    crates: [2, 6, 9].map((index, itemIndex) => ({
      x: ledges[index].x + 28,
      y: ledges[index].y - 100,
      ...(itemIndex !== 1 ? { powerUp: "hair" } : {})
    })),
    coins: ledges.flatMap(platform => [
      [platform.x + 42, platform.y - 62],
      [platform.x + 112, platform.y - 78]
    ]),
    enemies: [3, 7, 10].map(index => ({
      x: ledges[index].x + 35,
      min: ledges[index].x + 12,
      max: ledges[index].x + ledges[index].w - 48,
      surfaceY: ledges[index].y
    }))
  };
}

const ADVENTURE_STAGE_CONFIGS = [
  {
    name: "Jungle Temple",
    label: "Jungle",
    theme: "jungle",
    sky: 0x7cc8a2, fog: 0x94c9a8, fogDensity: 0.004,
    hemiTop: 0xd7f7ce, hemiBottom: 0x31543d,
    sunColor: 0xffe6a3, sunIntensity: 2.4,
    baseColor: 0x59432b, topColor: 0x4c9a42, topEmissive: 0x102b08,
    flagColor: 0xfacc15, gravity: 0.68, enemySpeedMult: 2.05,
    platformWidth: 190, moving: [4, 9],
    layout: [[420, 520], [700, 465], [980, 410], [1260, 485], [1540, 385], [1820, 440], [2100, 350], [2380, 455], [2660, 390], [2940, 330], [3220, 420], [3500, 490]]
  },
  {
    name: "Frozen Peak",
    label: "Frozen",
    theme: "frozen",
    sky: 0x9bdcf5, fog: 0xc3e8f4, fogDensity: 0.0042,
    hemiTop: 0xf0fbff, hemiBottom: 0x527b9b,
    sunColor: 0xd7f3ff, sunIntensity: 2.3,
    baseColor: 0x42617a, topColor: 0xc5efff, topEmissive: 0x173b58,
    flagColor: 0x38bdf8, gravity: 0.64, enemySpeedMult: 2.2,
    platformWidth: 175, moving: [2, 5, 8, 10],
    layout: [[420, 525], [700, 445], [980, 365], [1260, 480], [1540, 370], [1820, 300], [2100, 435], [2380, 340], [2660, 265], [2940, 395], [3220, 315], [3500, 455]]
  },
  {
    name: "Underwater Abyss",
    label: "Abyss",
    theme: "underwater",
    sky: 0x075985, fog: 0x0e7490, fogDensity: 0.005,
    hemiTop: 0x99f6e4, hemiBottom: 0x082f49,
    sunColor: 0x67e8f9, sunIntensity: 2.0,
    baseColor: 0x164e63, topColor: 0x2dd4bf, topEmissive: 0x064e3b,
    flagColor: 0xf0abfc, gravity: 0.59, enemySpeedMult: 2.35,
    platformWidth: 165, moving: [1, 4, 7, 10],
    layout: [[420, 530], [700, 455], [980, 370], [1260, 475], [1540, 350], [1820, 275], [2100, 410], [2380, 325], [2660, 245], [2940, 385], [3220, 300], [3500, 460]]
  },
  {
    name: "Sky Islands",
    label: "Sky",
    theme: "sky",
    sky: 0x4169c1, fog: 0x8db8e8, fogDensity: 0.0032,
    hemiTop: 0xe7f5ff, hemiBottom: 0x52629b,
    sunColor: 0xffe4a3, sunIntensity: 2.5,
    baseColor: 0x584b78, topColor: 0xf0c66b, topEmissive: 0x35205b,
    flagColor: 0x34d399, gravity: 0.72, enemySpeedMult: 2.55,
    platformWidth: 150, moving: [1, 3, 5, 7, 9, 10],
    layout: [[420, 535], [700, 430], [980, 340], [1260, 465], [1540, 365], [1820, 405], [2100, 290], [2380, 445], [2660, 345], [2940, 285], [3220, 390], [3500, 490]]
  },
  {
    name: "Dragon's Lair",
    label: "Dragon",
    theme: "dragon",
    sky: 0x260b18, fog: 0x4a1724, fogDensity: 0.0045,
    hemiTop: 0xffb36b, hemiBottom: 0x190a12,
    sunColor: 0xff5a36, sunIntensity: 2.8,
    baseColor: 0x3f1d24, topColor: 0xdc542e, topEmissive: 0x5c1208,
    flagColor: 0xffd166, gravity: 0.78, enemySpeedMult: 3.0,
    platformWidth: 105, moving: [],
    layout: [[420, 530], [700, 455], [980, 380], [1260, 460], [1540, 360], [2200, 450], [2480, 370], [2760, 290], [3040, 405], [3320, 320], [3500, 235], [3620, 480]]
  }
];

const STAGES = [
  {
    name: "STAGE 1 · GREEN HILLS",
    shortLabel: "1 · Hills",
    theme: "hills",
    sky: 0x6ec3f7,
    fog: 0x9bd8fb,
    fogDensity: 0.0038,
    hemiTop: 0xe6f6ff,
    hemiBottom: 0x4b7043,
    sunColor: 0xfff6df,
    sunIntensity: 2.3,
    baseColor: 0x7b4929,
    topColor: 0x56b449,
    topEmissive: 0x000000,
    gravity: 0.68,
    enemySpeedMult: 1.0,
    flagColor: 0x43a047,
    platforms: [
      { x: 0, y: groundY, w: 660, h: 100 }, { x: 740, y: groundY, w: 560, h: 100 },
      { x: 1400, y: groundY, w: 660, h: 100 }, { x: 2150, y: groundY, w: 580, h: 100 },
      { x: 2820, y: groundY, w: 1320, h: 100 },
      { x: 350, y: 500, w: 180, h: 26 }, { x: 590, y: 420, w: 155, h: 26 },
      { x: 910, y: 500, w: 205, h: 26 }, { x: 1210, y: 430, w: 185, h: 26 },
      { x: 1530, y: 355, w: 210, h: 26 }, { x: 1830, y: 475, w: 175, h: 26 },
      { x: 2270, y: 455, w: 195, h: 26 }, { x: 2540, y: 375, w: 175, h: 26 },
      { x: 2990, y: 500, w: 185, h: 26 }, { x: 3280, y: 420, w: 190, h: 26 },
      { x: 3580, y: 485, w: 180, h: 26 }
    ],
    cones: [
      { x: 280, surfaceY: groundY }, { x: 800, surfaceY: groundY },
      { x: 1470, surfaceY: groundY }, { x: 1875, surfaceY: 475 },
      { x: 2220, surfaceY: groundY }, { x: 2585, surfaceY: 375 },
      { x: 2900, surfaceY: groundY }, { x: 3340, surfaceY: 420 },
      { x: 3825, surfaceY: groundY }
    ],
    crates: [
      { x: 430, y: 375, powerUp: "hair" }, { x: 965, y: 375 }, { x: 1255, y: 305 },
      { x: 1595, y: 230, powerUp: "hair" }, { x: 2340, y: 330, powerUp: "hair" }, { x: 3040, y: 375 }
    ],
    coins: [
      [520, 355], [620, 345], [690, 345], [875, 445], [1040, 445], [1275, 315],
      [1570, 310], [1665, 310], [1880, 415], [2310, 395], [2410, 395], [2590, 295],
      [2870, 550], [3045, 445], [3350, 355], [3480, 550], [3660, 420], [3770, 550]
    ],
    enemies: [
      { x: 540, min: 485, max: 620 }, { x: 1030, min: 930, max: 1220 },
      { x: 1690, min: 1530, max: 1730 }, { x: 2350, min: 2180, max: 2580 },
      { x: 3090, min: 2860, max: 3250 }, { x: 3510, min: 3300, max: 3750 }
    ]
  },
  {
    name: "STAGE 2 · SUNSET CANYON",
    shortLabel: "2 · Canyon",
    theme: "canyon",
    sky: 0xf47b42,
    fog: 0xf9a86f,
    fogDensity: 0.0042,
    hemiTop: 0xffd194,
    hemiBottom: 0x6e351e,
    sunColor: 0xffb36b,
    sunIntensity: 2.5,
    baseColor: 0x8f3d1e,
    topColor: 0xe07a2b,
    topEmissive: 0x1a0800,
    gravity: 0.68,
    enemySpeedMult: 1.25,
    flagColor: 0xff9800,
    platforms: [
      { x: 0, y: groundY, w: 460, h: 100 },
      { x: 360, y: 520, w: 220, h: 120 },
      { x: 640, y: 425, w: 240, h: 215 },
      { x: 950, y: 330, w: 280, h: 310 },
      { x: 1320, y: 260, w: 340, h: 32 },
      { x: 1740, y: 330, w: 260, h: 32 },
      { x: 1960, y: groundY, w: 680, h: 100 },
      { x: 2120, y: 490, w: 210, h: 26 },
      { x: 2410, y: 390, w: 220, h: 26 },
      { x: 2720, y: 510, w: 240, h: 130 },
      { x: 3030, y: 410, w: 260, h: 230 },
      { x: 3360, y: groundY, w: 780, h: 100 }
    ],
    cones: [
      { x: 310, surfaceY: groundY }, { x: 760, surfaceY: 425 },
      { x: 1110, surfaceY: 330 }, { x: 1490, surfaceY: 260 },
      { x: 2250, surfaceY: groundY }, { x: 2520, surfaceY: 390 },
      { x: 3160, surfaceY: 410 }, { x: 3680, surfaceY: groundY }
    ],
    crates: [
      { x: 450, y: 395, powerUp: "hair" }, { x: 1050, y: 205 },
      { x: 1460, y: 135, powerUp: "hair" }, { x: 2190, y: 365 },
      { x: 2820, y: 385, powerUp: "hair" }, { x: 3520, y: 495 }
    ],
    coins: [
      [410, 465], [510, 465], [700, 370], [810, 370], [1020, 275], [1160, 275],
      [1390, 205], [1560, 205], [1820, 275], [1920, 275], [2200, 435], [2480, 335],
      [2800, 455], [3110, 355], [3210, 355], [3460, 550], [3600, 550], [3800, 550]
    ],
    enemies: [
      { x: 1030, min: 965, max: 1190 }, { x: 1450, min: 1340, max: 1620 },
      { x: 2150, min: 1990, max: 2560 }, { x: 3120, min: 3050, max: 3250 },
      { x: 3560, min: 3400, max: 3850 }
    ]
  },
  {
    name: "STAGE 3 · CYBER NEON",
    shortLabel: "3 · Cyber",
    theme: "cyber",
    sky: 0x0b0524,
    fog: 0x190b3d,
    fogDensity: 0.0046,
    hemiTop: 0x6b2cf5,
    hemiBottom: 0x091a2e,
    sunColor: 0x00f5d4,
    sunIntensity: 2.2,
    baseColor: 0x161233,
    topColor: 0x00f5d4,
    topEmissive: 0x005c50,
    gravity: 0.68,
    enemySpeedMult: 1.45,
    flagColor: 0x00f5d4,
    platforms: [
      { x: 0, y: groundY, w: 380, h: 100 },
      { x: 460, y: 530, w: 180, h: 26 },
      { x: 740, y: 460, w: 170, h: 24, moveX: 110, speed: 0.032, phase: 0 },
      { x: 1080, y: 410, w: 220, h: 28 },
      { x: 1400, y: 450, w: 160, h: 24, moveY: 95, speed: 0.036, phase: 1.2 },
      { x: 1670, y: 340, w: 260, h: 28 },
      { x: 2040, y: 420, w: 175, h: 24, moveX: 130, speed: 0.038, phase: 2.1 },
      { x: 2420, y: 480, w: 240, h: 28 },
      { x: 2770, y: 420, w: 165, h: 24, moveY: 85, speed: 0.04, phase: 0.7 },
      { x: 3060, y: 360, w: 240, h: 28 },
      { x: 3390, y: 480, w: 190, h: 26 },
      { x: 3670, y: groundY, w: 470, h: 100 }
    ],
    cones: [
      { x: 280, surfaceY: groundY }, { x: 1190, surfaceY: 410 },
      { x: 1800, surfaceY: 340 }, { x: 2540, surfaceY: 480 },
      { x: 3180, surfaceY: 360 }, { x: 3810, surfaceY: groundY }
    ],
    crates: [
      { x: 525, y: 405, powerUp: "hair" }, { x: 1140, y: 285 },
      { x: 1760, y: 215, powerUp: "hair" }, { x: 2500, y: 355, powerUp: "hair" },
      { x: 3140, y: 235 }, { x: 3460, y: 355 }
    ],
    coins: [
      [550, 470], [790, 390], [870, 390], [1160, 350], [1480, 330], [1740, 280],
      [1860, 280], [2120, 350], [2200, 350], [2490, 420], [2590, 420], [2850, 320],
      [3130, 300], [3230, 300], [3480, 420], [3740, 550], [3860, 550], [3920, 550]
    ],
    enemies: [
      { x: 1150, min: 1095, max: 1260, surfaceY: 410 },
      { x: 1780, min: 1690, max: 1890, surfaceY: 340 },
      { x: 2520, min: 2440, max: 2620, surfaceY: 480 },
      { x: 3160, min: 3080, max: 3260, surfaceY: 360 }
    ]
  },
  {
    name: "STAGE 4 · LAVA CAVERN",
    shortLabel: "4 · Lava",
    theme: "lava",
    sky: 0x240707,
    fog: 0x47100c,
    fogDensity: 0.0052,
    hemiTop: 0xff6b35,
    hemiBottom: 0x1c0606,
    sunColor: 0xff5400,
    sunIntensity: 2.6,
    baseColor: 0x211a1d,
    topColor: 0xe63900,
    topEmissive: 0x591400,
    gravity: 0.68,
    enemySpeedMult: 1.65,
    flagColor: 0xffd166,
    platforms: [
      { x: 0, y: groundY, w: 390, h: 100 },
      { x: 490, y: 550, w: 170, h: 170 },
      { x: 760, y: 470, w: 165, h: 250 },
      { x: 1030, y: 470, w: 150, h: 24, moveX: 120, speed: 0.04, phase: 0.4 },
      { x: 1360, y: groundY, w: 460, h: 100 },
      { x: 1510, y: 475, w: 180, h: 26 },
      { x: 1930, y: 500, w: 155, h: 24, moveY: 95, speed: 0.042, phase: 1.5 },
      { x: 2200, y: 395, w: 220, h: 325 },
      { x: 2530, y: 490, w: 155, h: 24, moveX: 125, speed: 0.045, phase: 2.4 },
      { x: 2880, y: groundY, w: 500, h: 100 },
      { x: 3040, y: 485, w: 185, h: 26 },
      { x: 3480, y: 525, w: 170, h: 195 },
      { x: 3740, y: groundY, w: 400, h: 100 }
    ],
    cones: [
      { x: 295, surfaceY: groundY }, { x: 840, surfaceY: 470 },
      { x: 1590, surfaceY: 475 }, { x: 1740, surfaceY: groundY },
      { x: 2310, surfaceY: 395 }, { x: 3130, surfaceY: 485 },
      { x: 3300, surfaceY: groundY }, { x: 3850, surfaceY: groundY }
    ],
    crates: [
      { x: 555, y: 425, powerUp: "hair" }, { x: 1575, y: 350 },
      { x: 2290, y: 270, powerUp: "hair" }, { x: 3110, y: 360, powerUp: "hair" },
      { x: 3545, y: 400 }
    ],
    coins: [
      [575, 490], [840, 410], [1090, 400], [1160, 400], [1440, 550], [1590, 415],
      [2005, 380], [2260, 335], [2360, 335], [2600, 420], [2680, 420], [2960, 550],
      [3130, 425], [3560, 465], [3790, 550], [3890, 550]
    ],
    enemies: [
      { x: 1520, min: 1380, max: 1690, surfaceY: groundY },
      { x: 2280, min: 2215, max: 2380, surfaceY: 395 },
      { x: 3060, min: 2900, max: 3240, surfaceY: groundY }
    ]
  },
  {
    name: "STAGE 5 · COSMIC VOID",
    shortLabel: "5 · Cosmic",
    theme: "cosmic",
    sky: 0x040512,
    fog: 0x0b0f2e,
    fogDensity: 0.0030,
    hemiTop: 0x9d4edd,
    hemiBottom: 0x10002b,
    sunColor: 0xe0aaff,
    sunIntensity: 2.4,
    baseColor: 0x241e4e,
    topColor: 0xc77dff,
    topEmissive: 0x3c096c,
    gravity: 0.50,
    enemySpeedMult: 1.85,
    flagColor: 0xffbe0b,
    platforms: [
      { x: 0, y: groundY, w: 360, h: 100 },
      { x: 460, y: 510, w: 150, h: 28 },
      { x: 720, y: 395, w: 150, h: 28 },
      { x: 990, y: 290, w: 170, h: 28 },
      { x: 1270, y: 360, w: 155, h: 24, moveX: 135, speed: 0.038, phase: 0.3 },
      { x: 1620, y: 460, w: 190, h: 28 },
      { x: 1920, y: 340, w: 150, h: 24, moveY: 115, speed: 0.04, phase: 1.1 },
      { x: 2190, y: 250, w: 200, h: 28 },
      { x: 2510, y: 370, w: 160, h: 28 },
      { x: 2790, y: 460, w: 155, h: 24, moveX: 140, speed: 0.044, phase: 2.0 },
      { x: 3150, y: 360, w: 190, h: 28 },
      { x: 3450, y: 465, w: 170, h: 28 },
      { x: 3710, y: groundY, w: 430, h: 100 }
    ],
    cones: [
      { x: 270, surfaceY: groundY }, { x: 1075, surfaceY: 290 },
      { x: 1715, surfaceY: 460 }, { x: 2290, surfaceY: 250 },
      { x: 3245, surfaceY: 360 }, { x: 3830, surfaceY: groundY }
    ],
    crates: [
      { x: 515, y: 380, powerUp: "hair" }, { x: 1050, y: 165 },
      { x: 1695, y: 330, powerUp: "hair" }, { x: 2265, y: 125, powerUp: "hair" },
      { x: 3220, y: 230 }, { x: 3515, y: 335 }
    ],
    coins: [
      [535, 450], [795, 335], [1075, 230], [1345, 290], [1425, 290], [1715, 400],
      [1995, 240], [2250, 190], [2340, 190], [2590, 310], [2865, 390], [2945, 390],
      [3245, 300], [3535, 405], [3770, 550], [3890, 550]
    ],
    enemies: [
      { x: 1660, min: 1635, max: 1785, surfaceY: 460 },
      { x: 2240, min: 2205, max: 2365, surfaceY: 250 },
      { x: 3200, min: 3165, max: 3315, surfaceY: 360 }
    ]
  },
  {
    name: "STAGE 6 · SAFETY FORTRESS",
    shortLabel: "6 · Fortress",
    theme: "fortress",
    sky: 0x0f172a,
    fog: 0x1e293b,
    fogDensity: 0.0040,
    hemiTop: 0xfacc15,
    hemiBottom: 0x1e293b,
    sunColor: 0xfef08a,
    sunIntensity: 2.5,
    baseColor: 0x1e293b,
    topColor: 0xf59e0b,
    topEmissive: 0x451a03,
    gravity: 0.66,
    enemySpeedMult: 2.0,
    flagColor: 0x22c55e,
    platforms: [
      { x: 0, y: groundY, w: 360, h: 100 },
      { x: 450, y: 515, w: 165, h: 26 },
      { x: 710, y: 430, w: 160, h: 24, moveX: 135, speed: 0.042, phase: 0.2 },
      { x: 1050, y: 360, w: 220, h: 28 },
      { x: 1370, y: 430, w: 155, h: 24, moveY: 105, speed: 0.045, phase: 1.0 },
      { x: 1640, y: 320, w: 240, h: 28 },
      { x: 1990, y: 410, w: 165, h: 24, moveX: 145, speed: 0.046, phase: 1.9 },
      { x: 2340, y: 470, w: 230, h: 28 },
      { x: 2680, y: 380, w: 160, h: 24, moveY: 95, speed: 0.048, phase: 2.6 },
      { x: 2980, y: 310, w: 230, h: 28 },
      { x: 3320, y: 440, w: 185, h: 26 },
      { x: 3620, y: groundY, w: 520, h: 100 }
    ],
    cones: [
      { x: 275, surfaceY: groundY }, { x: 1150, surfaceY: 360 },
      { x: 1750, surfaceY: 320 }, { x: 2440, surfaceY: 470 },
      { x: 3090, surfaceY: 310 }, { x: 3760, surfaceY: groundY }
    ],
    crates: [
      { x: 510, y: 390, powerUp: "hair" }, { x: 1120, y: 235 },
      { x: 1730, y: 195, powerUp: "hair" }, { x: 2410, y: 345, powerUp: "hair" },
      { x: 3060, y: 185, powerUp: "hair" }, { x: 3390, y: 315 }
    ],
    coins: [
      [530, 455], [780, 360], [860, 360], [1140, 300], [1445, 310], [1720, 260],
      [1820, 260], [2060, 340], [2150, 340], [2420, 410], [2510, 410], [2760, 290],
      [3050, 250], [3150, 250], [3400, 380], [3690, 550], [3810, 550], [3890, 550]
    ],
    enemies: [
      { x: 1130, min: 1065, max: 1245, surfaceY: 360 },
      { x: 1730, min: 1660, max: 1855, surfaceY: 320 },
      { x: 2420, min: 2360, max: 2545, surfaceY: 470 },
      { x: 3070, min: 3000, max: 3185, surfaceY: 310 }
    ]
  },
  ...ADVENTURE_STAGE_CONFIGS.map((config, index) => createAdventureStage(config, index + 6))
];

const MAX_LIVES = 3;

let currentStageIndex = 0;
let selectedStartStage = 0;
let platforms = [];
let coneObstacles = [];
let crates = [];
let coins = [];
let enemies = [];
let powerUps = [];

const dynamicLevelGroup = new THREE.Group();
scene.add(dynamicLevelGroup);

const dirtMat = new THREE.MeshStandardMaterial({ color: 0x7b4929, roughness: 0.9 });
const grassMat = new THREE.MeshStandardMaterial({ color: 0x56b449, roughness: 0.72 });

const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.65 });
const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.38 });
const coneReflectiveMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });

const coneBaseGeo = new THREE.BoxGeometry(0.84, 0.1, 0.84);
const coneBodyGeo = new THREE.ConeGeometry(0.35, 1.05, 14);
const coneStripeGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.2, 14);
const coneTipGeo = new THREE.CylinderGeometry(0.065, 0.09, 0.14, 10);

function createHazardCone() {
  const coneGroup = new THREE.Group();

  const base = new THREE.Mesh(coneBaseGeo, coneBaseMat);
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  coneGroup.add(base);

  const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
  body.position.y = 0.62;
  body.castShadow = true;
  coneGroup.add(body);

  const stripe = new THREE.Mesh(coneStripeGeo, coneReflectiveMat);
  stripe.position.y = 0.7;
  coneGroup.add(stripe);

  const tip = new THREE.Mesh(coneTipGeo, coneBaseMat);
  tip.position.y = 1.18;
  coneGroup.add(tip);

  return coneGroup;
}

function createCautionTapeTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d");

  g.fillStyle = "#f7c815";
  g.fillRect(0, 0, 512, 64);

  g.fillStyle = "#17191a";
  for (let x = -64; x < 576; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 28, 0);
    g.lineTo(x + 4, 64);
    g.lineTo(x - 24, 64);
    g.closePath();
    g.fill();
  }

  g.fillStyle = "#f7c815";
  g.fillRect(96, 14, 320, 36);

  g.fillStyle = "#17191a";
  g.font = "900 22px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("CAUTION · SAFETY FIRST", 256, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const cautionTapeMat = new THREE.MeshStandardMaterial({
  map: createCautionTapeTexture(),
  roughness: 0.35,
  side: THREE.DoubleSide
});
const stanchionMat = new THREE.MeshStandardMaterial({
  color: 0x262b30,
  metalness: 0.5,
  roughness: 0.4
});
const stanchionCapMat = new THREE.MeshStandardMaterial({
  color: 0xf7c815,
  roughness: 0.35
});

const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 1.35, 10);
const postBaseGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 12);
const postCapGeo = new THREE.SphereGeometry(0.095, 10, 10);

function createCautionBarrier(x1, x2, surfaceY, zPos = -1.35) {
  const group = new THREE.Group();
  const wx1 = toX(x1);
  const wx2 = toX(x2);
  const wy = toY(surfaceY);
  const span = Math.abs(wx2 - wx1);
  const centerX = (wx1 + wx2) / 2;

  [wx1, wx2].forEach(px => {
    const post = new THREE.Mesh(postGeo, stanchionMat);
    post.position.set(px, wy + 0.675, zPos);
    group.add(post);

    const postBase = new THREE.Mesh(postBaseGeo, stanchionMat);
    postBase.position.set(px, wy + 0.04, zPos);
    group.add(postBase);

    const cap = new THREE.Mesh(postCapGeo, stanchionCapMat);
    cap.position.set(px, wy + 1.38, zPos);
    group.add(cap);
  });

  const tapeMesh = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.22), cautionTapeMat);
  tapeMesh.position.set(centerX, wy + 1.15, zPos);
  group.add(tapeMesh);

  dynamicLevelGroup.add(group);
}

function createCrateTexture(isHit, hasPowerUp = false) {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = isHit ? "#75593c" : hasPowerUp ? "#e85d75" : "#e39b38";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = isHit ? "#523c26" : "#fff0a6";
  g.lineWidth = 10;
  g.strokeRect(6, 6, 116, 116);
  if (!isHit) {
    g.fillStyle = hasPowerUp ? "#fff8d6" : "#5c320d";
    g.font = "900 72px Trebuchet MS";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", 64, 68);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const activeCrateMat = new THREE.MeshStandardMaterial({ map: createCrateTexture(false, false), roughness: 0.45 });
const powerCrateMat = new THREE.MeshStandardMaterial({ map: createCrateTexture(false, true), roughness: 0.4 });
const hitCrateMat = new THREE.MeshStandardMaterial({ map: createCrateTexture(true, false), roughness: 0.85 });
const crateGeo = new THREE.BoxGeometry(44 * SCALE, 44 * SCALE, 44 * SCALE);

function createHairPowerUpMesh() {
  const group = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.1
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.45), boxMat);
  box.castShadow = true;
  group.add(box);

  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xe62e2e,
    emissive: 0x330000,
    roughness: 0.4
  });
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.48), crossMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.48), crossMat);
  group.add(crossV, crossH);

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x222629,
    roughness: 0.5
  });
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 16, Math.PI), handleMat);
  handle.position.y = 0.34;
  group.add(handle);

  return group;
}

function spawnHairPowerUp(crateX, crateY) {
  const mesh = createHairPowerUpMesh();
  mesh.position.set(toX(crateX + 22), toY(crateY - 12), 0);
  dynamicLevelGroup.add(mesh);
  powerUps.push({
    type: "hair",
    x: crateX + 4,
    y: crateY - 26,
    w: 36,
    h: 36,
    vx: 1.55,
    vy: -4.5,
    emerging: 14,
    collected: false,
    mesh
  });
}

const coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.18, 16);
coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcf40, metalness: 0.85, roughness: 0.2 });

let popCoins = [];
function spawnPopCoin(crateX, crateY) {
  const mesh = new THREE.Mesh(coinGeo, coinMat);
  mesh.scale.setScalar(0.95);
  mesh.position.set(toX(crateX + 22), toY(crateY) + 0.5, 0);
  scene.add(mesh);
  popCoins.push({
    mesh,
    px: crateX + 22,
    py: crateY - 8,
    vy: 0.36,
    life: 24
  });
}

const shellMat = new THREE.MeshStandardMaterial({ color: 0x2d755c, roughness: 0.4 });
const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe3be7c, roughness: 0.7 });
const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111111 });

const shellGeo = new THREE.SphereGeometry(0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65);
const bellyGeo = new THREE.CylinderGeometry(0.75, 0.65, 0.55, 14);
const ewGeo = new THREE.SphereGeometry(0.18, 10, 10);
const epGeo = new THREE.SphereGeometry(0.09, 8, 8);

const poleMat = new THREE.MeshStandardMaterial({ color: 0xd9e2ec, metalness: 0.7, roughness: 0.25 });
const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 12.5, 14), poleMat);
pole.position.set(toX(3970), 6.25, 0);
pole.castShadow = true;
scene.add(pole);

const finial = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), coinMat);
finial.position.set(toX(3970), 12.6, 0);
scene.add(finial);

const flagMat = new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.5 });
const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.14), flagMat);
flagMesh.position.set(toX(3970) + 1.8, 11.2, 0);
scene.add(flagMesh);

const starPositions = new Float32Array(450 * 3);
for (let i = 0; i < 450; i++) {
  starPositions[i * 3] = Math.random() * 220 - 15;
  starPositions[i * 3 + 1] = Math.random() * 28 + 1;
  starPositions[i * 3 + 2] = -6 - Math.random() * 22;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.26 });
const starField = new THREE.Points(starGeo, starMat);
starField.visible = false;
scene.add(starField);

function buildDimensionScenery(theme) {
  if (theme === "hills") {
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x7bc97e, roughness: 0.95 });
    const hillGeo = new THREE.ConeGeometry(9, 10, 12);
    for (let i = 0; i < 20; i++) {
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.scale.set(0.8 + (i % 4) * 0.25, 0.8 + (i % 3) * 0.3, 1);
      hill.position.set(i * 11, 2, -16 - (i % 3) * 5);
      dynamicLevelGroup.add(hill);
    }

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const puffMainGeo = new THREE.SphereGeometry(1.7, 10, 10);
    const puffSideGeo = new THREE.SphereGeometry(1.25, 10, 10);
    for (let i = 0; i < 20; i++) {
      const cg = new THREE.Group();
      [0, -1.4, 1.5].forEach((ox, idx) => {
        const puff = new THREE.Mesh(idx === 0 ? puffMainGeo : puffSideGeo, cloudMat);
        puff.position.set(ox, idx === 0 ? 0.3 : 0, 0);
        cg.add(puff);
      });
      cg.position.set(i * 11.5, 15 + (i % 4) * 2.5, -10 - (i % 3) * 4);
      dynamicLevelGroup.add(cg);
    }
  } else if (theme === "canyon") {
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb84a27, roughness: 0.9 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd96b38, roughness: 0.85 });
    for (let i = 0; i < 18; i++) {
      const h = 11 + (i % 4) * 3.5;
      const mesa = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.5, h, 8), mesaMat);
      mesa.position.set(i * 12.5, h / 2 - 2, -16 - (i % 3) * 5);
      dynamicLevelGroup.add(mesa);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 5.7, 1.1, 8), capMat);
      cap.position.set(i * 12.5, h - 1.5, -16 - (i % 3) * 5);
      dynamicLevelGroup.add(cap);
    }
  } else if (theme === "cyber") {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x130b30, roughness: 0.4, metalness: 0.6 });
    const neonEdgeMat = new THREE.MeshBasicMaterial({ color: 0xff2a85 });
    const cyanGridMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.28 });

    const floorGrid = new THREE.Mesh(new THREE.PlaneGeometry(240, 22), cyanGridMat);
    floorGrid.rotation.x = -Math.PI / 2;
    floorGrid.position.set(95, -5.2, -2);
    dynamicLevelGroup.add(floorGrid);

    for (let i = 0; i < 24; i++) {
      const w = 3.2 + (i % 3) * 1.4;
      const h = 14 + (i % 5) * 4.5;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), towerMat);
      tower.position.set(i * 9.5, h / 2 - 6, -15 - (i % 3) * 4);
      dynamicLevelGroup.add(tower);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.85, 0.2), neonEdgeMat);
      strip.position.set(i * 9.5 - w * 0.42, h / 2 - 6, -13.4 - (i % 3) * 4);
      dynamicLevelGroup.add(strip);
    }
  } else if (theme === "lava") {
    const magmaMat = new THREE.MeshBasicMaterial({ color: 0xff4800 });
    const magmaRiver = new THREE.Mesh(new THREE.PlaneGeometry(240, 18), magmaMat);
    magmaRiver.rotation.x = -Math.PI / 2;
    magmaRiver.position.set(95, -4.6, 0);
    dynamicLevelGroup.add(magmaRiver);

    const spireMat = new THREE.MeshStandardMaterial({ color: 0x331010, roughness: 0.9 });
    const spireGeo = new THREE.ConeGeometry(4.5, 16, 7);
    for (let i = 0; i < 22; i++) {
      const spire = new THREE.Mesh(spireGeo, spireMat);
      spire.position.set(i * 10.5, 4, -15 - (i % 3) * 4);
      dynamicLevelGroup.add(spire);

      const stalactite = new THREE.Mesh(spireGeo, spireMat);
      stalactite.rotation.x = Math.PI;
      stalactite.scale.set(0.7, 0.65, 0.7);
      stalactite.position.set(i * 10.5 + 4, 21, -13);
      dynamicLevelGroup.add(stalactite);
    }
  } else if (theme === "cosmic") {
    const planetMat = new THREE.MeshStandardMaterial({ color: 0x5a189a, roughness: 0.5 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe0aaff, side: THREE.DoubleSide, transparent: true, opacity: 0.65 });
    for (let i = 0; i < 10; i++) {
      const planetGroup = new THREE.Group();
      const radius = 2.4 + (i % 3) * 1.1;
      const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), planetMat);
      planetGroup.add(planet);

      if (i % 2 === 0) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 1.35, radius * 1.9, 24), ringMat);
        ring.rotation.x = 1.15;
        ring.rotation.y = 0.35;
        planetGroup.add(ring);
      }
      planetGroup.position.set(i * 21 + 8, 13 + (i % 3) * 3.5, -18 - (i % 2) * 5);
      dynamicLevelGroup.add(planetGroup);
    }
  } else if (theme === "fortress") {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let i = 0; i < 20; i++) {
      const h = 12 + (i % 3) * 4;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(5.5, h, 3.2), wallMat);
      pillar.position.set(i * 11, h / 2 - 5, -16 - (i % 2) * 4);
      dynamicLevelGroup.add(pillar);

      const band = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 3.3), stripeMat);
      band.position.set(i * 11, 2.5 + (i % 3) * 1.5, -16 - (i % 2) * 4);
      dynamicLevelGroup.add(band);
    }
  } else if (theme === "jungle") {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x583b25, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x287a3b, roughness: 0.9 });
    const ruinMat = new THREE.MeshStandardMaterial({ color: 0xc5a66b, roughness: 0.9 });
    for (let i = 0; i < 20; i++) {
      const x = i * 11;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1, 10 + (i % 3) * 2, 7), trunkMat);
      trunk.position.set(x, 2, -17 - (i % 3) * 3);
      dynamicLevelGroup.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), leafMat);
      crown.position.set(x, 8, -17 - (i % 3) * 3);
      dynamicLevelGroup.add(crown);
      if (i % 4 === 0) {
        const ruin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8, 2.5), ruinMat);
        ruin.position.set(x + 4, 1, -12);
        dynamicLevelGroup.add(ruin);
      }
    }
  } else if (theme === "frozen") {
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xb9edff, roughness: 0.28, metalness: 0.25 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0fbff, roughness: 0.9 });
    for (let i = 0; i < 22; i++) {
      const x = i * 10;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(2.1 + (i % 3), 7 + (i % 4) * 2, 6), iceMat);
      spike.position.set(x, 1, -16 - (i % 3) * 4);
      dynamicLevelGroup.add(spike);
      if (i % 2 === 0) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(3.3, 10, 8), snowMat);
        mound.scale.y = 0.55;
        mound.position.set(x + 4, -1.5, -20);
        dynamicLevelGroup.add(mound);
      }
    }
  } else if (theme === "underwater") {
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.5 });
    for (let i = 0; i < 22; i++) {
      const x = i * 10;
      const coral = new THREE.Mesh(new THREE.ConeGeometry(1.7 + (i % 3) * 0.6, 6 + (i % 4), 6), coralMat);
      coral.position.set(x, -0.5, -15 - (i % 3) * 4);
      dynamicLevelGroup.add(coral);
      for (let b = 0; b < 3; b++) {
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.4 + b * 0.12, 8, 8), bubbleMat);
        bubble.position.set(x + b * 1.2, 3 + b * 2.3, -13 - (i % 2) * 3);
        dynamicLevelGroup.add(bubble);
      }
    }
  } else if (theme === "sky") {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.95 });
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x7567a8, roughness: 0.85 });
    for (let i = 0; i < 18; i++) {
      const x = i * 13;
      const cloud = new THREE.Group();
      [-1.6, 0, 1.6].forEach((offset, puffIndex) => {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(puffIndex === 1 ? 2.3 : 1.7, 10, 8),
          cloudMat
        );
        puff.position.x = offset;
        cloud.add(puff);
      });
      cloud.position.set(x, 14 + (i % 4) * 2, -17 - (i % 3) * 3);
      dynamicLevelGroup.add(cloud);
      const island = new THREE.Mesh(new THREE.ConeGeometry(3.5, 8, 7), islandMat);
      island.position.set(x + 5, 1, -15);
      island.rotation.x = Math.PI;
      dynamicLevelGroup.add(island);
    }
  } else if (theme === "dragon") {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x321720, roughness: 0.95 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xff5a36,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.8,
      roughness: 0.3
    });
    for (let i = 0; i < 24; i++) {
      const x = i * 9;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 12 + (i % 4) * 3, 6), rockMat);
      spire.position.set(x, 2, -16 - (i % 3) * 4);
      dynamicLevelGroup.add(spire);
      if (i % 2 === 0) {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1 + (i % 3) * 0.3), crystalMat);
        crystal.position.set(x + 4, 4 + (i % 4), -12);
        dynamicLevelGroup.add(crystal);
      }
    }
  }
}

function clearDynamicLevel() {
  while (dynamicLevelGroup.children.length > 0) {
    dynamicLevelGroup.remove(dynamicLevelGroup.children[0]);
  }
  powerUps = [];
}

function loadStage(stageIndex) {
  currentStageIndex = Math.max(0, Math.min(STAGES.length - 1, stageIndex));
  const cfg = STAGES[currentStageIndex];
  clearTapeProjectiles();

  scene.background.setHex(cfg.sky);
  scene.fog.color.setHex(cfg.fog);
  scene.fog.density = cfg.fogDensity;

  hemiLight.color.setHex(cfg.hemiTop);
  hemiLight.groundColor.setHex(cfg.hemiBottom);
  sunLight.color.setHex(cfg.sunColor);
  sunLight.intensity = cfg.sunIntensity;

  dirtMat.color.setHex(cfg.baseColor);
  grassMat.color.setHex(cfg.topColor);
  grassMat.emissive.setHex(cfg.topEmissive);
  flagMat.color.setHex(cfg.flagColor);

  starField.visible = cfg.theme === "cyber" || cfg.theme === "cosmic" || cfg.theme === "sky";

  clearDynamicLevel();
  buildDimensionScenery(cfg.theme);

  platforms = cfg.platforms.map(p => {
    const pw = p.w * SCALE;
    const ph = p.h * SCALE;
    const depth = p.y === groundY ? 10 : 4.2;

    const group = new THREE.Group();
    const dirt = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, depth), dirtMat);
    dirt.receiveShadow = true;
    dirt.castShadow = p.y !== groundY;
    group.add(dirt);

    const grassH = 0.45;
    const grass = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.08, grassH, depth + 0.12), grassMat);
    grass.position.y = ph / 2 - grassH / 2 + 0.05;
    grass.receiveShadow = true;
    group.add(grass);

    group.position.set(toX(p.x + p.w / 2), toY(p.y + p.h / 2), 0);
    dynamicLevelGroup.add(group);

    return {
      ...p,
      baseX: p.x,
      baseY: p.y,
      dx: 0,
      dy: 0,
      mesh: group
    };
  });

  platforms
    .filter(p => p.y === groundY && p.w >= 360)
    .forEach(p => {
      if (p.x > 0) createCautionBarrier(p.x + 12, p.x + 92, groundY, -1.35);
      if (p.x + p.w < worldWidth - 150) {
        createCautionBarrier(p.x + p.w - 92, p.x + p.w - 14, groundY, -1.35);
      }
    });

  coneObstacles = cfg.cones.map(spot => {
    const mesh = createHazardCone();
    mesh.position.set(toX(spot.x), toY(spot.surfaceY), 0);
    dynamicLevelGroup.add(mesh);
    return {
      x: spot.x - 7,
      y: spot.surfaceY - 24,
      w: 14,
      h: 24,
      mesh
    };
  });

  crates = cfg.crates.map(cr => {
    const hasPowerUp = Boolean(cr.powerUp);
    const mesh = new THREE.Mesh(crateGeo, hasPowerUp ? powerCrateMat : activeCrateMat);
    mesh.position.set(toX(cr.x + 22), toY(cr.y + 22), 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    dynamicLevelGroup.add(mesh);
    return {
      x: cr.x,
      y: cr.y,
      powerUp: cr.powerUp || null,
      hit: false,
      bounce: 0,
      mesh
    };
  });

  coins = cfg.coins.map(([x, y]) => {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.set(toX(x), toY(y), 0);
    dynamicLevelGroup.add(mesh);
    return { x, y, taken: false, mesh };
  });

  enemies = cfg.enemies.map((e, i) => {
    const group = new THREE.Group();
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.y = -0.15;
    shell.castShadow = true;
    group.add(shell);

    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.y = -0.45;
    group.add(belly);

    [-0.28, 0.28].forEach(ex => {
      const ew = new THREE.Mesh(ewGeo, eyeWhiteMat);
      ew.position.set(ex, -0.25, 0.78);
      const ep = new THREE.Mesh(epGeo, pupilMat);
      ep.position.set(ex, -0.25, 0.92);
      group.add(ew, ep);
    });

    dynamicLevelGroup.add(group);
    const speed = 1.1 * cfg.enemySpeedMult;
    const surfaceY = e.surfaceY ?? groundY;
    return {
      ...e,
      x: e.x,
      y: surfaceY - 42,
      surfaceY,
      w: 42,
      h: 42,
      vx: i % 2 ? speed : -speed,
      alive: true,
      mesh: group
    };
  });

  Object.assign(player, {
    x: 90, y: 480, w: 42, h: 62, vx: 0, vy: 0,
    onGround: false, crouching: false, jumpReady: true, facing: 1,
    hatFlight: 0, landSquash: 0, runDustTimer: 0, invulnTimer: 0
  });
  heroRig.root.rotation.y = Math.PI * 0.44;
  camera = 0;
  landingShake = 0;

  particles.forEach(p => scene.remove(p.mesh));
  particles = [];
  popCoins.forEach(pc => scene.remove(pc.mesh));
  popCoins = [];

  updateHud();
}

const particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
const dustGeo = new THREE.SphereGeometry(0.18, 8, 8);
const dustMat = new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.95 });
const particleMatCache = new Map();
let particles = [];

function getParticleMat(hexColor) {
  if (!particleMatCache.has(hexColor)) {
    particleMatCache.set(hexColor, new THREE.MeshBasicMaterial({ color: hexColor }));
  }
  return particleMatCache.get(hexColor);
}

function burst(x, y, hexColor) {
  const mat = getParticleMat(hexColor);
  for (let i = 0; i < 10; i++) {
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.set(toX(x), toY(y), 0);
    scene.add(mesh);
    particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.28,
      vy: Math.random() * 0.26 + 0.08,
      vz: (Math.random() - 0.5) * 0.25,
      gravity: 0.016,
      shrink: true,
      life: 28,
      maxLife: 28
    });
  }
}

function spawnDustPuff(x, y, count = 6, spreadVx = 0.14) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(dustGeo, dustMat);
    const startScale = 0.65 + Math.random() * 0.55;
    mesh.scale.setScalar(startScale);
    mesh.position.set(toX(x + (Math.random() - 0.5) * 16), toY(y) + 0.12, (Math.random() - 0.5) * 0.45);
    scene.add(mesh);
    particles.push({
      mesh,
      vx: (Math.random() - 0.5) * spreadVx,
      vy: Math.random() * 0.06 + 0.02,
      vz: (Math.random() - 0.5) * 0.08,
      gravity: -0.001,
      shrink: true,
      life: 20,
      maxLife: 20
    });
  }
}

function createTapeProjectileMesh() {
  const group = new THREE.Group();
  const tape = new THREE.Mesh(tapeProjectileGeo, tapeProjectileMaterial);
  tape.castShadow = true;
  group.add(tape);

  [-0.46, 0, 0.46].forEach(x => {
    const stripe = new THREE.Mesh(tapeStripeGeo, tapeStripeMaterial);
    stripe.position.set(x, 0, 0.04);
    stripe.rotation.z = -0.5;
    group.add(stripe);
  });
  return group;
}

function throwCautionTape() {
  if (state !== "play" || !tapeUnlocked || tapeCooldown > 0) return;

  const direction = player.facing || 1;
  const x = player.x + player.w / 2 + direction * 24;
  const y = player.y + player.h * 0.45;
  const mesh = createTapeProjectileMesh();
  mesh.position.set(toX(x), toY(y), 0.8);
  scene.add(mesh);
  tapeProjectiles.push({
    x,
    y,
    vx: direction * 13,
    vy: -4,
    life: 110,
    mesh
  });
  tapeCooldown = 20;
}

function clearTapeProjectiles() {
  tapeProjectiles.forEach(projectile => scene.remove(projectile.mesh));
  tapeProjectiles = [];
}

function updateTapeProjectiles(dt, stageCfg) {
  tapeCooldown = Math.max(0, tapeCooldown - dt);

  for (let i = tapeProjectiles.length - 1; i >= 0; i--) {
    const projectile = tapeProjectiles[i];
    projectile.x += projectile.vx * dt;
    projectile.vy += stageCfg.gravity * 0.28 * dt;
    projectile.y += projectile.vy * dt;
    projectile.life -= dt;
    projectile.mesh.position.set(toX(projectile.x), toY(projectile.y), 0.8);
    projectile.mesh.rotation.z = Math.atan2(projectile.vy, projectile.vx);

    let hit = false;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const hitbox = {
        x: projectile.x - 18,
        y: projectile.y - 7,
        w: 36,
        h: 14
      };
      if (!intersects(hitbox, enemy)) continue;

      enemy.alive = false;
      enemy.mesh.visible = false;
      score += 300;
      updateHud();
      sfx.stomp();
      burst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, 0xfacc15);
      hit = true;
      break;
    }

    if (
      hit ||
      projectile.life <= 0 ||
      projectile.x < 0 ||
      projectile.x > worldWidth ||
      projectile.y > groundY + 100
    ) {
      scene.remove(projectile.mesh);
      tapeProjectiles.splice(i, 1);
      continue;
    }

    for (const platform of platforms) {
      if (projectile.vy <= 0 || !intersects({ x: projectile.x - 15, y: projectile.y - 5, w: 30, h: 10 }, platform)) continue;
      projectile.y = platform.y - 10;
      projectile.vy = -4.5;
      break;
    }
  }
}

const keys = Object.create(null);
const player = {
  x: 90, y: 480, w: 42, h: 62, vx: 0, vy: 0,
  onGround: false, crouching: false, jumpReady: true, facing: 1,
  hatFlight: 0, landSquash: 0, runDustTimer: 0, invulnTimer: 0
};

let state = "menu";
let camera = 0;
let score = 0;
let coinCount = 0;
let lives = MAX_LIVES;
let animTime = 0;
let landingShake = 0;
let lastFrameTime = performance.now();

let hairTimer = 0;
let swimsuitTimer = 0;
let swimsuitTriggered = false;

function updateHud() {
  if (scoreLabel) {
    const hairSec = hairTimer > 0 ? Math.ceil(hairTimer / 60) : 0;
    const swimSec = swimsuitTimer > 0 ? Math.ceil(swimsuitTimer / 60) : 0;
    let text = `STG ${currentStageIndex + 1}/${STAGES.length} · ${String(score).padStart(6, "0")}`;
    if (hairSec > 0) text += ` · HAIR ${hairStacks}/${MAX_HAIR_GROWTH_STACKS} (${hairSec}s)`;
    if (swimSec > 0) text += ` · SWIM ${swimSec}s`;
    scoreLabel.textContent = text;
  }
  if (tapeStatusLabel) {
    tapeStatusLabel.textContent = tapeUnlocked
      ? "READY · X"
      : `${Math.min(powerUpsCollected, 2)}/2`;
  }
  if (tapeButton) tapeButton.hidden = !tapeUnlocked;
  if (coinLabel) coinLabel.textContent = String(coinCount).padStart(2, "0");
  if (livesLabel) livesLabel.textContent = `x${Math.max(0, lives)}`;
}

function findNearestPlatformRespawn(outX) {
  let best = platforms[0] || { x: 90, y: groundY, w: 200 };
  let bestDist = Infinity;
  for (const p of platforms) {
    const cx = p.x + p.w / 2;
    const dist = Math.abs(cx - outX);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  const clampedX = Math.max(best.x + 12, Math.min(best.x + best.w - player.w - 12, outX));
  return {
    x: clampedX,
    y: best.y - player.h - 4
  };
}

function handlePlayerOut(reason = null, fellInPit = false) {
  if (state !== "play") return;

  const outX = player.x;
  const outY = player.y;

  burst(outX + player.w / 2, Math.min(outY + player.h / 2, height - 20), 0xff4d6d);
  landingShake = 0.22;

  lives = Math.max(0, lives - 1);
  updateHud();

  if (lives <= 0) {
    endGame(false, reason);
    return;
  }

  sfx.lifeLost();

  if (fellInPit) {
    const fallback = findNearestPlatformRespawn(outX);
    player.x = fallback.x;
    player.y = fallback.y;
  } else {
    player.x = Math.max(0, Math.min(worldWidth - player.w, outX));
    player.y = Math.max(40, Math.min(groundY - player.h - 6, outY - 12));
  }

  player.vx = 0;
  player.vy = -4.5;
  player.onGround = false;
  player.crouching = false;
  player.invulnTimer = 95;
}

function reset(targetStage = selectedStartStage) {
  heroRig.helmet.position.set(0, 0.27, 0.02);
  heroRig.helmet.rotation.set(0, 0, 0);
  heroRig.rightArm.shoulderPivot.rotation.set(0, 0, 0);
  heroRig.rightArm.elbowPivot.rotation.set(0, 0, 0);
  heroRig.leftArm.shoulderPivot.rotation.set(0, 0, 0);
  heroRig.leftArm.elbowPivot.rotation.set(0, 0, 0);

  hairTimer = 0;
  hairStacks = 0;
  hairPowerUpCycleCount = 0;
  powerUpsCollected = 0;
  tapeUnlocked = false;
  tapeCooldown = 0;
  applyPowerUpGrowth(0);
  heroRig.root.scale.setScalar(BASE_SHORT_SCALE);

  swimsuitTimer = 0;
  swimsuitTriggered = false;
  setSwimsuitMode(false);

  score = 0;
  coinCount = 0;
  lives = MAX_LIVES;
  animTime = 0;
  landingShake = 0;
  bgmStep = 0;

  loadStage(targetStage);
}

function advanceStage() {
  const nextIndex = currentStageIndex + 1;
  if (nextIndex >= STAGES.length) {
    endGame(true);
    return;
  }
  sfx.stageClear();
  loadStage(nextIndex);
  burst(player.x + player.w / 2, player.y + player.h / 2, STAGES[nextIndex].flagColor);
}

function startGame(targetStage = selectedStartStage) {
  requestLandscapeLock();
  ensureAudio();
  selectedStartStage = targetStage;
  syncStageButtons();
  reset(targetStage);
  window.gerardoUpdate.resetTrollLayer();
  state = "play";
  startBgm();
  if (overlay) overlay.classList.add("hidden");
  if (startButton) startButton.blur();
}

function endGame(won, customReason = null) {
  if (state !== "play") return;
  window.gerardoUpdate.resetTrollLayer();
  const finalScore = score;
  const reachedStage = currentStageIndex + 1;

  state = won ? "win" : "lose";
  hairTimer = 0;
  hairStacks = 0;
  hairPowerUpCycleCount = 0;
  powerUpsCollected = 0;
  tapeUnlocked = false;
  tapeCooldown = 0;
  clearTapeProjectiles();
  applyPowerUpGrowth(0);
  updateHud();
  swimsuitTimer = 0;
  setSwimsuitMode(false);
  stopBgm();
  if (won) sfx.win();
  else sfx.lose();
  if (title) title.textContent = won ? "PANALO LAHAT NG 6 LEVELS!" : "GAME OVER";
  if (message) {
    const stageName = STAGES[currentStageIndex].name;
    message.textContent = won
      ? `Nalampasan ni HSE Officer Gerardo ang lahat ng ${STAGES.length} Levels! Final Score: ${String(finalScore).padStart(6, "0")}`
      : `${customReason ? customReason + " · " : ""}${stageName} · Score: ${String(finalScore).padStart(6, "0")} · MAG AUDIT KANA LANG!`;
  }
  if (startButton) startButton.textContent = won ? "LARO ULIT HANGGANG HINDI PANOT" : "PLAY AGAIN TANGA KA KASI";
  selectedStartStage = currentStageIndex;
  syncStageButtons();
  if (overlay) overlay.classList.remove("hidden");

  syncGameOverLeaderboard(finalScore, reachedStage);
}

const stageSelectButtons = Array.from(document.querySelectorAll("#stage-select .stage-btn"));

function syncStageButtons() {
  stageSelectButtons.forEach((btn, idx) => {
    const stageIdx = Number(btn.dataset.stage ?? idx);
    const active = stageIdx === selectedStartStage;
    btn.setAttribute("aria-pressed", String(active));
    btn.classList.toggle("active", active);
  });
}

function createStageSelectUI() {
  stageSelectButtons.forEach((btn, idx) => {
    const stageIdx = Number(btn.dataset.stage ?? idx);
    btn.addEventListener("click", () => {
      selectedStartStage = stageIdx;
      syncStageButtons();
      startGame(stageIdx);
    });
  });
  syncStageButtons();
}

createStageSelectUI();

if (startButton) {
  startButton.addEventListener("click", () => {
    requestLandscapeLock();
    startGame(selectedStartStage);
  });
}

window.addEventListener("keydown", event => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  if (!keys[event.code] && (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW")) {
    player.jumpReady = true;
  }
  keys[event.code] = true;
  if ((event.code === "KeyX" || event.code === "KeyF") && !event.repeat) {
    throwCautionTape();
  }
  if ((event.code === "Enter" || event.code === "Space") && state !== "play") {
    startGame(selectedStartStage);
  }
});

window.addEventListener("keyup", event => {
  keys[event.code] = false;
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
    player.jumpReady = true;
  }
});

window.addEventListener("blur", () => Object.keys(keys).forEach(key => { keys[key] = false; }));

document.querySelectorAll(".control").forEach(control => {
  const key = control.dataset.key;
  control.addEventListener("pointerdown", event => {
    event.preventDefault();
    requestLandscapeLock();
    control.setPointerCapture(event.pointerId);
    if (key === "throw") {
      throwCautionTape();
      return;
    }
    keys[key] = true;
    if (key === "jump") player.jumpReady = true;
  });
  const release = () => {
    keys[key] = false;
    if (key === "jump") player.jumpReady = true;
  };
  control.addEventListener("pointerup", release);
  control.addEventListener("pointercancel", release);
});

window.addEventListener("resize", () => {
  camera3D.aspect = window.innerWidth / window.innerHeight;
  camera3D.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function intersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function getCameraViewWidth() {
  const distance = Math.hypot(camera3D.position.z, 3);
  const verticalFov = THREE.MathUtils.degToRad(camera3D.fov);
  return Math.min(
    worldWidth,
    (2 * distance * Math.tan(verticalFov / 2) * camera3D.aspect) / SCALE
  );
}

function update(dt) {
  animTime += dt;

  platforms.forEach(p => {
    const prevPx = p.x;
    const prevPy = p.y;
    if (p.moveX) {
      p.x = p.baseX + Math.sin(animTime * p.speed + (p.phase || 0)) * p.moveX;
    }
    if (p.moveY) {
      p.y = p.baseY + Math.sin(animTime * p.speed + (p.phase || 0)) * p.moveY;
    }
    p.dx = p.x - prevPx;
    p.dy = p.y - prevPy;
    if (p.moveX || p.moveY) {
      p.mesh.position.set(toX(p.x + p.w / 2), toY(p.y + p.h / 2), 0);
    }
  });

  coins.forEach(c => {
    if (!c.taken) {
      c.mesh.rotation.y = animTime * 0.06 + c.x * 0.01;
      c.mesh.position.y = toY(c.y) + Math.sin(animTime * 0.08 + c.x) * 0.14;
    }
  });
  flagMesh.rotation.y = Math.sin(animTime * 0.08) * 0.25;

  popCoins.forEach(pc => {
    pc.mesh.position.y += pc.vy * dt;
    pc.mesh.rotation.y += 0.35 * dt;
    pc.vy -= 0.024 * dt;
    pc.life -= dt;
    if (pc.life <= 0) {
      burst(pc.px, pc.py - 48, 0xffdb68);
      scene.remove(pc.mesh);
    }
  });
  popCoins = popCoins.filter(pc => pc.life > 0);

  if (state !== "play") return;

  window.gerardoUpdate.tickTrollLayer({
    state,
    currentStageIndex,
    player,
    platforms,
    enemies,
    coneObstacles,
    keys,
    dt,
    toX,
    toY,
    groundY,
    flagMesh,
    scene,
    THREE
  });

  const stageCfg = STAGES[currentStageIndex];
  updateTapeProjectiles(dt, stageCfg);

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }

  if (hairTimer > 0) {
    const prevSec = Math.ceil(hairTimer / 60);
    hairTimer = Math.max(0, hairTimer - dt);
    const nextSec = Math.ceil(hairTimer / 60);
    if (hairTimer === 0) {
      hairStacks = 0;
      hairPowerUpCycleCount = 0;
      applyPowerUpGrowth(0);
      updateHud();
    } else if (nextSec !== prevSec) {
      updateHud();
    }
  }

  if (!swimsuitTriggered && score >= 1500) {
    swimsuitTriggered = true;
    swimsuitTimer = 30 * 60;
    setSwimsuitMode(true);
    sfx.swimsuit();
    burst(player.x + player.w / 2, player.y + player.h / 2, 0xff4d94);
  }

  if (swimsuitTimer > 0) {
    const prevSec = Math.ceil(swimsuitTimer / 60);
    swimsuitTimer = Math.max(0, swimsuitTimer - dt);
    const nextSec = Math.ceil(swimsuitTimer / 60);
    if (swimsuitTimer === 0) {
      setSwimsuitMode(false);
      updateHud();
    } else if (nextSec !== prevSec) {
      updateHud();
    }
  }

  const left = keys.ArrowLeft || keys.KeyA || keys.left;
  const right = keys.ArrowRight || keys.KeyD || keys.right;
  const crouch = keys.ArrowDown || keys.KeyS || keys.crouch;
  const jump = keys.ArrowUp || keys.KeyW || keys.Space || keys.jump;

  const bottom = player.y + player.h;
  player.crouching = Boolean(crouch && player.onGround);
  player.h = player.crouching ? 40 : 62;
  player.y = bottom - player.h;

  if (left) {
    player.vx = Math.max(player.vx - 0.62 * dt, -6.2);
    player.facing = -1;
  } else if (right) {
    player.vx = Math.min(player.vx + 0.62 * dt, 6.2);
    player.facing = 1;
  } else {
    player.vx *= Math.pow(0.8, dt);
  }

  if (jump && player.onGround && player.jumpReady && !player.crouching) {
    player.vy = -14;
    player.onGround = false;
    player.jumpReady = false;
    player.hatFlight = 1;
    spawnDustPuff(player.x + player.w / 2, player.y + player.h, 5, 0.16);
    sfx.jump();
  }

  const wasOnGround = player.onGround;
  const previousX = player.x;
  player.x = Math.max(0, Math.min(worldWidth - player.w, player.x + player.vx * dt));

  for (const platform of platforms) {
    if (!intersects(player, platform)) continue;
    if (previousX + player.w <= platform.x + 8 && player.vx > 0) {
      player.x = platform.x - player.w;
      player.vx = 0;
    } else if (previousX >= platform.x + platform.w - 8 && player.vx < 0) {
      player.x = platform.x + platform.w;
      player.vx = 0;
    }
  }

  const previousY = player.y;
  player.vy = Math.min(player.vy + stageCfg.gravity * dt, 16);
  player.y += player.vy * dt;
  player.onGround = false;

  for (const platform of platforms) {
    if (!intersects(player, platform)) continue;
    if (previousY + player.h <= platform.y + 12 && player.vy >= 0) {
      player.y = platform.y - player.h;
      player.vy = 0;
      player.onGround = true;
      if (platform.dx) {
        player.x = Math.max(0, Math.min(worldWidth - player.w, player.x + platform.dx));
      }
      if (platform.dy) {
        player.y += platform.dy;
      }
    } else if (previousY >= platform.y + platform.h - 8 && player.vy < 0) {
      player.y = platform.y + platform.h;
      player.vy = 1;
      sfx.bump();
    }
  }

  if (!wasOnGround && player.onGround) {
    player.landSquash = 1;
    landingShake = Math.min(0.24, Math.max(0.06, Math.abs(player.vy) * 0.015));
    spawnDustPuff(player.x + player.w / 2, player.y + player.h, 8, 0.22);
  } else {
    player.landSquash = Math.max(0, player.landSquash - 0.14 * dt);
  }

  const runningNow = Math.abs(player.vx) > 0.8 && player.onGround && !player.crouching;
  if (runningNow) {
    player.runDustTimer -= dt;
    if (player.runDustTimer <= 0) {
      spawnDustPuff(player.x + player.w / 2 - player.facing * 8, player.y + player.h, 2, 0.08);
      player.runDustTimer = 9;
    }
  } else {
    player.runDustTimer = 0;
  }

  if (!player.onGround) {
    const ascentFactor = Math.max(0, Math.min(1, (-player.vy + 4) / 18));
    player.hatFlight += (ascentFactor - player.hatFlight) * Math.min(1, 0.22 * dt);
  } else {
    player.hatFlight += (0 - player.hatFlight) * Math.min(1, 0.32 * dt);
  }

  for (const crate of crates) {
    if (crate.bounce > 0) crate.bounce = Math.max(0, crate.bounce - dt);
    const box = { x: crate.x, y: crate.y, w: 44, h: 44 };
    if (intersects(player, box) && player.vy < 0 && previousY >= box.y + box.h - 8) {
      player.y = box.y + box.h;
      player.vy = 1;
      crate.bounce = 8;
      if (!crate.hit) {
        crate.hit = true;
        crate.mesh.material = hitCrateMat;
        if (crate.powerUp === "hair") {
          score += 150;
          updateHud();
          sfx.hairUp();
          spawnHairPowerUp(crate.x, crate.y);
        } else {
          coinCount++; score += 100;
          updateHud(); sfx.coin();
          spawnPopCoin(crate.x, crate.y);
        }
      } else {
        sfx.bump();
      }
    }
    const bounceOffset = crate.bounce > 0 ? Math.sin((crate.bounce / 8) * Math.PI) * 0.35 : 0;
    crate.mesh.position.y = toY(crate.y + 22) + bounceOffset;
  }

  powerUps.forEach(pu => {
    if (pu.collected) return;
    if (pu.emerging > 0) {
      pu.emerging = Math.max(0, pu.emerging - dt);
      pu.y -= 1.4 * dt;
    } else {
      pu.vy = Math.min(pu.vy + stageCfg.gravity * 0.65 * dt, 12);
      pu.x = Math.max(0, Math.min(worldWidth - pu.w, pu.x + pu.vx * dt));
      pu.y += pu.vy * dt;

      for (const platform of platforms) {
        if (intersects(pu, platform) && pu.vy >= 0) {
          pu.y = platform.y - pu.h;
          pu.vy = 0;
        }
      }
    }

    pu.mesh.position.set(toX(pu.x + pu.w / 2), toY(pu.y + pu.h / 2), 0);
    pu.mesh.rotation.y += 0.08 * dt;

    if (intersects(player, pu)) {
      pu.collected = true;
      pu.mesh.visible = false;
      powerUpsCollected += 1;
      tapeUnlocked = powerUpsCollected >= 2;
      hairPowerUpCycleCount += 1;
      hairTimer = 20 * 60;

      if (hairPowerUpCycleCount >= LIFE_MILESTONE_COUNT) {
        lives = Math.min(lives + 1, 9);
        hairStacks = MAX_HAIR_GROWTH_STACKS;
        hairPowerUpCycleCount = 0;
        applyPowerUpGrowth(hairStacks);
        score += 500;
        sfx.extraLife();
        burst(player.x + player.w / 2, player.y + 12, 0x52ff8b);
      } else {
        hairStacks = Math.min(hairPowerUpCycleCount, MAX_HAIR_GROWTH_STACKS);
        applyPowerUpGrowth(hairStacks);
        score += 250 * hairStacks;
        sfx.hairUp();
        burst(player.x + player.w / 2, player.y + 12, 0xffd166);
      }
      updateHud();
    }
  });

  if (player.invulnTimer <= 0) {
    const playerConeHitbox = {
      x: player.x + 10,
      y: player.y + 8,
      w: player.w - 20,
      h: player.h - 8
    };

    for (const cone of coneObstacles) {
      if (intersects(playerConeHitbox, cone)) {
        handlePlayerOut("ULAGA KASI!", false);
        return;
      }
    }
  }

  if (player.y > height + 80) {
    const fallMsg = stageCfg.theme === "lava" ? "Nahulog si Tanga!" : "Nahulog sa maling tao!";
    handlePlayerOut(fallMsg, true);
    return;
  }

  for (const coin of coins) {
    if (!coin.taken && Math.hypot(player.x + player.w / 2 - coin.x, player.y + player.h / 2 - coin.y) < 37) {
      coin.taken = true;
      coin.mesh.visible = false;
      coinCount++; score += 200;
      updateHud(); sfx.coin();
      burst(coin.x, coin.y, 0xffdb68);
    }
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.x += enemy.vx * dt;
    if (enemy.x < enemy.min || enemy.x + enemy.w > enemy.max) enemy.vx *= -1;
    enemy.y = (enemy.surfaceY ?? groundY) - enemy.h;

    enemy.mesh.position.set(toX(enemy.x + 21), toY(enemy.y + 21) + Math.abs(Math.sin(animTime * 0.16)) * 0.12, 0);
    enemy.mesh.rotation.y = enemy.vx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    if (intersects(player, enemy)) {
      if (player.vy > 0 && player.y + player.h - enemy.y < 24) {
        enemy.alive = false;
        enemy.mesh.visible = false;
        player.vy = -9.5;
        score += 300;
        updateHud(); sfx.stomp();
        burst(enemy.x + 21, enemy.y + 20, 0xa9e8b8);
      } else if (player.invulnTimer <= 0) {
        handlePlayerOut("ULAGA TALAGA!", false);
        return;
      }
    }
  }

  particles.forEach(p => {
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.vy -= (p.gravity ?? 0.016) * dt;
    p.life -= dt;
    const ratio = Math.max(0.01, p.life / (p.maxLife ?? 28));
    if (p.shrink) p.mesh.scale.setScalar(ratio);
  });
  particles = particles.filter(p => {
    if (p.life <= 0) { scene.remove(p.mesh); return false; }
    return true;
  });

  const cameraViewWidth = getCameraViewWidth();
  const cameraOffset = cameraViewWidth / 2;
  const target = Math.max(
    0,
    Math.min(worldWidth - cameraViewWidth, player.x + player.w / 2 - cameraOffset)
  );
  camera += (target - camera) * Math.min(1, 0.28 * dt);

  if (player.x > worldWidth - 120) {
    score += 500;
    advanceStage();
  }
}

function updateHero3D(dt) {
  const worldX = toX(player.x + player.w / 2);
  const footY = toY(player.y + player.h);

  heroRig.root.position.set(worldX, footY, 0);
  heroRig.root.visible = true;

  const smoothScale = heroRig.root.scale.x + (targetHeroScale - heroRig.root.scale.x) * Math.min(1, 0.16 * dt);
  heroRig.root.scale.setScalar(smoothScale);

  const speedRatio = Math.min(1, Math.abs(player.vx) / 6.2);
  const running = Math.abs(player.vx) > 0.35 && player.onGround;
  const idleWaving = state === "play" && player.onGround && !player.crouching && !running;

  const dirSign = player.facing >= 0 ? 1 : -1;
  const targetYaw = dirSign * (Math.PI * 0.44);
  heroRig.root.rotation.y += (targetYaw - heroRig.root.rotation.y) * Math.min(1, 0.26 * dt);

  const stridePhase = animTime * 0.32;
  const swing = running ? Math.sin(stridePhase) * 0.78 * speedRatio : 0;
  const squashDrop = player.landSquash * 0.14;

  const lerpFactor = Math.min(1, 0.24 * dt);

  if (player.crouching) {
    heroRig.bodyPivot.position.y += (0.85 - heroRig.bodyPivot.position.y) * lerpFactor;
    heroRig.bodyPivot.rotation.x += (0.34 - heroRig.bodyPivot.rotation.x) * lerpFactor;
    heroRig.bodyPivot.rotation.y += (0 - heroRig.bodyPivot.rotation.y) * lerpFactor;

    heroRig.leftLeg.hipPivot.rotation.x += (-0.75 - heroRig.leftLeg.hipPivot.rotation.x) * lerpFactor;
    heroRig.leftLeg.kneePivot.rotation.x += (1.15 - heroRig.leftLeg.kneePivot.rotation.x) * lerpFactor;
    heroRig.rightLeg.hipPivot.rotation.x += (-0.75 - heroRig.rightLeg.hipPivot.rotation.x) * lerpFactor;
    heroRig.rightLeg.kneePivot.rotation.x += (1.15 - heroRig.rightLeg.kneePivot.rotation.x) * lerpFactor;
  } else {
    const runBob = running ? Math.abs(Math.cos(stridePhase)) * 0.09 * speedRatio : Math.sin(animTime * 0.06) * 0.015;
    const targetBodyY = 1.22 + runBob - squashDrop;
    const targetBodyX = running ? 0.13 * speedRatio : squashDrop * 0.9;
    const targetBodyYTwist = running ? Math.sin(stridePhase) * 0.1 * speedRatio : 0;

    heroRig.bodyPivot.position.y += (targetBodyY - heroRig.bodyPivot.position.y) * lerpFactor;
    heroRig.bodyPivot.rotation.x += (targetBodyX - heroRig.bodyPivot.rotation.x) * lerpFactor;
    heroRig.bodyPivot.rotation.y += (targetBodyYTwist - heroRig.bodyPivot.rotation.y) * lerpFactor;

    if (!player.onGround) {
      const airborneLift = player.vy < 0 ? -0.58 : -0.25;
      heroRig.leftLeg.hipPivot.rotation.x += (airborneLift - heroRig.leftLeg.hipPivot.rotation.x) * lerpFactor;
      heroRig.leftLeg.kneePivot.rotation.x += (0.72 - heroRig.leftLeg.kneePivot.rotation.x) * lerpFactor;
      heroRig.rightLeg.hipPivot.rotation.x += ((airborneLift * 0.7) - heroRig.rightLeg.hipPivot.rotation.x) * lerpFactor;
      heroRig.rightLeg.kneePivot.rotation.x += (0.95 - heroRig.rightLeg.kneePivot.rotation.x) * lerpFactor;
    } else {
      const leftKneeBend = Math.max(0.06, -Math.cos(stridePhase) * 0.85 * speedRatio) + squashDrop * 2.5;
      const rightKneeBend = Math.max(0.06, Math.cos(stridePhase) * 0.85 * speedRatio) + squashDrop * 2.5;

      heroRig.leftLeg.hipPivot.rotation.x += (swing - heroRig.leftLeg.hipPivot.rotation.x) * lerpFactor;
      heroRig.leftLeg.kneePivot.rotation.x += (leftKneeBend - heroRig.leftLeg.kneePivot.rotation.x) * lerpFactor;
      heroRig.rightLeg.hipPivot.rotation.x += (-swing - heroRig.rightLeg.hipPivot.rotation.x) * lerpFactor;
      heroRig.rightLeg.kneePivot.rotation.x += (rightKneeBend - heroRig.rightLeg.kneePivot.rotation.x) * lerpFactor;
    }
  }

  const targetHeadX = idleWaving
    ? Math.sin(animTime * 0.14) * 0.08
    : running
      ? -0.07 * speedRatio
      : 0;
  heroRig.headGroup.rotation.x += (targetHeadX - heroRig.headGroup.rotation.x) * lerpFactor;

  if (heroRig.hairPowerUpMesh.visible) {
    const lengthFactor = 1 + Math.min(hairStacks - 1, MAX_HAIR_GROWTH_STACKS - 1) * 0.25;
    heroRig.hairPowerUpMesh.rotation.x = (running ? Math.sin(stridePhase) * 0.1 : Math.sin(animTime * 0.08) * 0.03) * lengthFactor;
  }

  const gearSway = running ? Math.sin(stridePhase) * 0.16 * speedRatio : Math.sin(animTime * 0.06) * 0.02;
  heroRig.walkieTalkie.rotation.z = -0.1 + gearSway;
  heroRig.clipboard.rotation.z = 0.14 - gearSway;

  if (heroRig.pinkRibbon.visible) {
    const ribbonFlutter = running ? Math.sin(stridePhase * 1.4) * 0.18 : Math.sin(animTime * 0.12) * 0.05;
    heroRig.pinkRibbon.rotation.z = ribbonFlutter;
  }

  const targetLeftShoulderX = !player.onGround ? -1.45 : -swing * 0.85;
  const targetLeftElbowX = !player.onGround
    ? -0.65
    : running
      ? -0.55 - Math.max(0, Math.sin(stridePhase)) * 0.45
      : -0.14;

  heroRig.leftArm.shoulderPivot.rotation.x += (targetLeftShoulderX - heroRig.leftArm.shoulderPivot.rotation.x) * lerpFactor;
  heroRig.leftArm.shoulderPivot.rotation.z += (0 - heroRig.leftArm.shoulderPivot.rotation.z) * lerpFactor;
  heroRig.leftArm.elbowPivot.rotation.x += (targetLeftElbowX - heroRig.leftArm.elbowPivot.rotation.x) * lerpFactor;
  heroRig.leftArm.elbowPivot.rotation.z += (0 - heroRig.leftArm.elbowPivot.rotation.z) * lerpFactor;

  if (idleWaving) {
    const waveCycle = Math.sin(animTime * 0.18);
    heroRig.rightArm.shoulderPivot.rotation.x += (-2.25 - heroRig.rightArm.shoulderPivot.rotation.x) * lerpFactor;
    heroRig.rightArm.shoulderPivot.rotation.z += (-0.38 + waveCycle * 0.28 - heroRig.rightArm.shoulderPivot.rotation.z) * lerpFactor;
    heroRig.rightArm.elbowPivot.rotation.x += (-0.42 - heroRig.rightArm.elbowPivot.rotation.x) * lerpFactor;
    heroRig.rightArm.elbowPivot.rotation.z += (waveCycle * 0.35 - heroRig.rightArm.elbowPivot.rotation.z) * lerpFactor;
  } else {
    const targetRightShoulderX = !player.onGround ? -1.45 : swing * 0.85;
    const targetRightElbowX = !player.onGround
      ? -0.65
      : running
        ? -0.55 - Math.max(0, -Math.sin(stridePhase)) * 0.45
        : -0.14;

    heroRig.rightArm.shoulderPivot.rotation.x += (targetRightShoulderX - heroRig.rightArm.shoulderPivot.rotation.x) * lerpFactor;
    heroRig.rightArm.shoulderPivot.rotation.z += (0 - heroRig.rightArm.shoulderPivot.rotation.z) * lerpFactor;
    heroRig.rightArm.elbowPivot.rotation.x += (targetRightElbowX - heroRig.rightArm.elbowPivot.rotation.x) * lerpFactor;
    heroRig.rightArm.elbowPivot.rotation.z += (0 - heroRig.rightArm.elbowPivot.rotation.z) * lerpFactor;
  }

  const f = player.hatFlight;
  const targetHatY = 0.27 + f * 0.72 + Math.sin(animTime * 0.22) * 0.04 * f;
  const targetHatZ = 0.02 - f * 0.28;
  const targetHatRotX = -0.35 * f + Math.cos(animTime * 0.2) * 0.08 * f;
  const targetHatRotY = Math.sin(animTime * 0.16) * 0.45 * f;
  const targetHatRotZ = -dirSign * 0.24 * f;

  const hatLerp = Math.min(1, 0.28 * dt);
  heroRig.helmet.position.y += (targetHatY - heroRig.helmet.position.y) * hatLerp;
  heroRig.helmet.position.z += (targetHatZ - heroRig.helmet.position.z) * hatLerp;
  heroRig.helmet.rotation.x += (targetHatRotX - heroRig.helmet.rotation.x) * hatLerp;
  heroRig.helmet.rotation.y += (targetHatRotY - heroRig.helmet.rotation.y) * hatLerp;
  heroRig.helmet.rotation.z += (targetHatRotZ - heroRig.helmet.rotation.z) * hatLerp;

  landingShake = Math.max(0, landingShake - 0.018 * dt);
  const shakeDecay = landingShake * landingShake * 4.2;
  const shakeX = Math.sin(animTime * 1.9) * shakeDecay;
  const shakeY = Math.cos(animTime * 2.4) * shakeDecay * 0.85;

  const cameraOffset = getCameraViewWidth() / 2;
  const camX = toX(camera + cameraOffset);
  const desiredCamY = Math.max(7.6, Math.min(12.5, footY + 3.4));
  const currentCamY = camera3D.position.y;
  const camY = currentCamY + (desiredCamY - currentCamY) * Math.min(1, 0.14 * dt);

  camera3D.position.set(camX + shakeX, camY + shakeY, 22.5);
  camera3D.lookAt(camX + 1.5 + shakeX * 0.5, camY - 3.0 + shakeY * 0.5, 0);

  sunLight.position.set(worldX + 10, 32, 24);
  sunLight.target.position.set(worldX, 3, 0);
}

// =========================================================================
// LOADING SCREEN & COMPACT HUD (LIVES, COINS, SCORE)
// =========================================================================
(function setupLoadingScreenAndCompactHud() {
  const style = document.createElement("style");
  style.textContent = `
    #hud, .hud {
      font-size: 11px !important;
      padding: 4px 8px !important;
      gap: 8px !important;
      transform-origin: top left;
    }
    #score, #coins, #lives {
      font-size: 11px !important;
      padding: 2px 6px !important;
      line-height: 1.2 !important;
    }
    #sound-toggle {
      font-size: 10px !important;
      padding: 3px 7px !important;
    }
    #custom-loading-screen {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      color: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: Arial, sans-serif;
      transition: opacity 0.45s ease;
    }
    #custom-loading-screen.fade-out {
      opacity: 0;
      pointer-events: none;
    }
    .gerardo-loader-title {
      font-size: 22px;
      font-weight: 900;
      color: #facc15;
      letter-spacing: 0.08em;
      margin-bottom: 12px;
      text-align: center;
    }
    .gerardo-loader-bar-wrap {
      width: 240px;
      height: 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.15);
      overflow: hidden;
      margin-bottom: 8px;
    }
    .gerardo-loader-bar {
      width: 0%;
      height: 100%;
      background: #22c55e;
      transition: width 0.25s ease;
    }
    .gerardo-loader-sub {
      font-size: 12px;
      opacity: 0.8;
    }
  `;
  document.head.appendChild(style);

  const loader = document.createElement("div");
  loader.id = "custom-loading-screen";
  loader.innerHTML = `
    <div class="gerardo-loader-title">HSE OFFICER GERARDO 3D</div>
    <div class="gerardo-loader-bar-wrap">
      <div class="gerardo-loader-bar" id="gerardo-loader-bar"></div>
    </div>
    <div class="gerardo-loader-sub" id="gerardo-loader-text">Naglo-load ng Safety Gear...</div>
  `;
  document.body.appendChild(loader);

  const bar = document.getElementById("gerardo-loader-bar");
  const text = document.getElementById("gerardo-loader-text");

  let progress = 0;
  const steps = [
    "Naglo-load ng Safety Gear...",
    "Inaayos ang Hazard Cones...",
    "Handa na si Gerardo!"
  ];

  const timer = setInterval(() => {
    progress += Math.floor(Math.random() * 28) + 18;
    if (progress > 100) progress = 100;
    if (bar) bar.style.width = `${progress}%`;

    if (text) {
      if (progress < 45) text.textContent = steps[0];
      else if (progress < 85) text.textContent = steps[1];
      else text.textContent = steps[2];
    }

    if (progress >= 100) {
      clearInterval(timer);
      setTimeout(() => {
        loader.classList.add("fade-out");
        setTimeout(() => loader.remove(), 500);
      }, 250);
    }
  }, 180);
})();

loadStage(0);

function loop(now = performance.now()) {
  const dt = Math.min((now - lastFrameTime) / (1000 / 60), 2);
  lastFrameTime = now;

  update(dt);
  updateHero3D(dt);
  renderer.render(scene, camera3D);
  requestAnimationFrame(loop);
}

updateHud();
loop();
