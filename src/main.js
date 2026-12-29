import { sound } from "./audio.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const LEVELS = [
  { id: 1, name: "Wet Clay", temp: "600°C", nodes: 2 },
  { id: 2, name: "Bisque Fire", temp: "950°C", nodes: 4 },
  { id: 3, name: "Glaze Dip", temp: "1100°C", nodes: 4 },
  { id: 4, name: "Kiln Peak", temp: "1280°C", nodes: 4 },
  { id: 5, name: "Quadrupole Core", temp: "1400°C", nodes: 4 },
];

const CHAMBER = {
  pad: 22,
  wall: 34,
  margin: 18,
};

function getChamberBounds() {
  const minX = CHAMBER.pad + CHAMBER.wall + CHAMBER.margin;
  const minY = CHAMBER.pad + CHAMBER.wall + CHAMBER.margin;
  const maxX = canvas.width - (CHAMBER.pad + CHAMBER.wall + CHAMBER.margin);
  const maxY = canvas.height - (CHAMBER.pad + CHAMBER.wall + CHAMBER.margin);
  return { minX, minY, maxX, maxY };
}

function clampToChamber(x, y) {
  const { minX, minY, maxX, maxY } = getChamberBounds();
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

const state = {
  screen: "menu", // "menu" | "playing"
  selectedLevel: 1,
  unlockedLevel: 1,
  fieldMode: "A", // "A" (Pair +) | "B" (Pair -)
  score: 0,
  targetScore: 10,
  energy: 100,
  glaze: 100,
  stageTime: 0,
  exitFlash: 0,
  lastTime: 0,
  elapsed: 0,
  running: true,
  paused: false,
  player: { x: 480, y: 270, targetX: 480, targetY: 270, speed: 340 },
  trailHistory: [],
  shadow: { x: 480, y: 270, active: false, hitTimer: 0 },
  keys: new Set(),
  ions: [],
  obstacles: [
    { x: 300, y: 155, r: 16, hitTimer: 0 },
    { x: 660, y: 385, r: 16, hitTimer: 0 },
  ],
  thermalCracks: [
    { x1: 210, y1: 125, x2: 285, y2: 215, phase: 0, hitTimer: 0 },
    { x1: 675, y1: 315, x2: 755, y2: 410, phase: 2.0, hitTimer: 0 },
  ],
};

// Initialize drifting ions
for (let i = 0; i < 18; i++) {
  state.ions.push({
    t: i / 18,
    baseSpeed: 0.06 + (i % 4) * 0.015,
    speed: 0.06 + (i % 4) * 0.015,
    offset: ((i % 3) - 1) * 10,
    velOffset: 0,
    stability: 0.55,
    radius: 4 + (i % 3),
    positive: i % 2 === 0,
    hitTimer: 0,
  });
}

// DOM Elements
const menuOverlay = document.getElementById("menu-overlay");
const mainMenuNav = document.getElementById("main-menu-nav");
const panelLevels = document.getElementById("panel-levels");
const panelInstructions = document.getElementById("panel-instructions");
const levelListEl = document.getElementById("level-list");
const hudEl = document.getElementById("hud");
const hudLevelEl = document.getElementById("hud-level");
const hudProgressEl = document.getElementById("hud-progress");
const hudFocusEl = document.getElementById("hud-focus");
const hudFieldEl = document.getElementById("hud-field");
const hudResourceEl = document.getElementById("hud-resource");
const hudGlazeEl = document.getElementById("hud-glaze");
const hudTimerEl = document.getElementById("hud-timer");
const hudStatusEl = document.getElementById("hud-status");
const victoryOverlay = document.getElementById("victory-overlay");
const victoryTitleEl = document.getElementById("victory-title");
const victoryStatsEl = document.getElementById("victory-stats");
const btnNextLevel = document.getElementById("btn-next-level");
const btnReplayLevel = document.getElementById("btn-replay-level");
const btnVictoryMenu = document.getElementById("btn-victory-menu");

const btnPlay = document.getElementById("btn-play");
const btnLevels = document.getElementById("btn-levels");
const btnInstructions = document.getElementById("btn-instructions");
const btnLevelsBack = document.getElementById("btn-levels-back");
const btnInstructionsBack = document.getElementById("btn-instructions-back");
const btnHudMenu = document.getElementById("btn-hud-menu");
const btnHudPause = document.getElementById("btn-hud-pause");
const btnHudMute = document.getElementById("btn-hud-mute");
const btnMute = document.getElementById("btn-mute");
const volumeSlider = document.getElementById("volume-slider");

function showMenuPanel(panel) {
  mainMenuNav.classList.toggle("hidden", panel !== "main");
  panelLevels.classList.toggle("hidden", panel !== "levels");
  panelInstructions.classList.toggle("hidden", panel !== "instructions");
}

function renderLevelButtons() {
  levelListEl.innerHTML = "";
  for (const lvl of LEVELS) {
    const locked = lvl.id > state.unlockedLevel;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.disabled = locked;
    btn.className = `level-btn${lvl.id === state.selectedLevel ? " selected" : ""}`;
    btn.style.opacity = locked ? "0.45" : "1";
    btn.style.cursor = locked ? "not-allowed" : "pointer";
    btn.innerHTML = `<span>${lvl.id}. ${lvl.name}</span><span class="temp-tag">${locked ? "Locked" : lvl.temp}</span>`;
    if (!locked) {
      btn.addEventListener("click", () => {
        sound.playClick();
        state.selectedLevel = lvl.id;
        renderLevelButtons();
        startGame();
      });
    }
    levelListEl.appendChild(btn);
  }
}

function formatTime(seconds) {
  const s = Math.floor(seconds);
  const mins = String(Math.floor(s / 60)).padStart(2, "0");
  const secs = String(s % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateHud() {
  const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
  const stableCount = state.ions.filter((ion) => ion.stability >= 0.55).length;
  const complete = state.score >= state.targetScore;

  hudLevelEl.textContent = `Level ${lvl.id}: ${lvl.name} (${lvl.temp})`;
  hudProgressEl.textContent = `Progress: ${state.score}/${state.targetScore}`;
  hudFocusEl.textContent = `Focus: ${stableCount}/${state.ions.length} Stable`;
  hudFieldEl.textContent = state.fieldMode === "A" ? "Field: Mode A (+)" : "Field: Mode B (-)";
  hudResourceEl.textContent = `Energy: ${Math.round(state.energy)}%`;
  hudGlazeEl.textContent = `Glaze: ${Math.round(state.glaze)}%`;
  hudResourceEl.classList.toggle("status-warning", state.energy < 30);
  hudGlazeEl.classList.toggle("status-warning", state.glaze < 30);
  hudTimerEl.textContent = `Time: ${formatTime(state.stageTime)}`;
  hudStatusEl.textContent = complete ? "Status: Stage Ready" : "Status: Active";
  hudStatusEl.classList.toggle("status-complete", complete);
  hudStatusEl.classList.toggle("status-active", !complete);
}

function startGame() {
  state.screen = "playing";
  state.paused = false;
  btnHudPause.textContent = "Pause";
  state.score = 0;
  state.targetScore = 8 + state.selectedLevel * 2;
  state.energy = 100;
  state.glaze = 100;
  state.stageTime = 0;
  state.trailHistory = [];
  state.shadow = { x: state.player.x, y: state.player.y, active: false, hitTimer: 0 };
  menuOverlay.classList.add("hidden");
  victoryOverlay.classList.add("hidden");
  hudEl.classList.remove("hidden");
  updateHud();
  sound.playStart();
}

function triggerVictory() {
  const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
  if (state.selectedLevel >= state.unlockedLevel && state.selectedLevel < LEVELS.length) {
    state.unlockedLevel = state.selectedLevel + 1;
  }
  state.screen = "victory";
  victoryTitleEl.textContent = `Level ${lvl.id}: ${lvl.name} Cleared!`;
  victoryStatsEl.textContent = `Aligned ${state.score}/${state.targetScore} ions in ${formatTime(state.stageTime)}`;
  btnNextLevel.classList.toggle("hidden", state.selectedLevel >= LEVELS.length);
  victoryOverlay.classList.remove("hidden");
  sound.playVictory();
}

function returnToMenu() {
  sound.playClick();
  state.screen = "menu";
  hudEl.classList.add("hidden");
  victoryOverlay.classList.add("hidden");
  menuOverlay.classList.remove("hidden");
  showMenuPanel("main");
}

// Event Listeners
btnPlay.addEventListener("click", () => {
  startGame();
});

btnLevels.addEventListener("click", () => {
  sound.playClick();
  renderLevelButtons();
  showMenuPanel("levels");
});

btnInstructions.addEventListener("click", () => {
  sound.playClick();
  showMenuPanel("instructions");
});

btnLevelsBack.addEventListener("click", () => {
  sound.playClick();
  showMenuPanel("main");
});

btnInstructionsBack.addEventListener("click", () => {
  sound.playClick();
  showMenuPanel("main");
});

btnHudMenu.addEventListener("click", returnToMenu);
btnVictoryMenu.addEventListener("click", returnToMenu);
btnReplayLevel.addEventListener("click", startGame);
btnNextLevel.addEventListener("click", () => {
  if (state.selectedLevel < LEVELS.length) {
    state.selectedLevel += 1;
    startGame();
  }
});

function toggleMute() {
  const nextMuted = !sound.muted;
  sound.setMuted(nextMuted);
  const label = nextMuted ? "Sound: OFF" : "Sound: ON";
  btnMute.textContent = label;
  btnHudMute.textContent = label;
  if (!nextMuted) sound.playClick();
}

function togglePause() {
  if (state.screen !== "playing") return;
  state.paused = !state.paused;
  btnHudPause.textContent = state.paused ? "Resume" : "Pause";
  sound.playClick();
}

btnMute.addEventListener("click", toggleMute);
btnHudMute.addEventListener("click", toggleMute);
btnHudPause.addEventListener("click", togglePause);

volumeSlider.addEventListener("input", (e) => {
  sound.setVolume(Number(e.target.value) / 100);
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clamped = clampToChamber(
    (e.clientX - rect.left) * scaleX,
    (e.clientY - rect.top) * scaleY
  );
  state.player.targetX = clamped.x;
  state.player.targetY = clamped.y;
});

function toggleFieldMode() {
  if (state.screen !== "playing") return;
  const cost = state.selectedLevel >= 2 ? 5 : 3;
  if (state.energy < cost) return;
  state.fieldMode = state.fieldMode === "A" ? "B" : "A";
  state.energy = Math.max(0, state.energy - cost);
  sound.playFieldSwitch(state.fieldMode);
  updateHud();
}

canvas.addEventListener("click", () => {
  toggleFieldMode();
});

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) {
    state.keys.add(e.code);
    if (state.screen === "playing") e.preventDefault();
  }
  if (e.code === "Space" && !e.repeat) {
    if (state.screen === "playing" && !state.paused) {
      e.preventDefault();
      toggleFieldMode();
    }
  }
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    togglePause();
  }
  if (e.code === "KeyR" && !e.repeat && state.screen === "playing") {
    startGame();
  }
});

window.addEventListener("keyup", (e) => {
  state.keys.delete(e.code);
});

function getWindingTubePoint(t) {
  const startX = 110;
  const endX = 850;
  const x = startX + (endX - startX) * t;
  const isAdvanced = state.selectedLevel >= 2;
  const freq = isAdvanced ? 5 : 3;
  const amp = isAdvanced ? 72 : 58;
  const y = 270 + Math.sin(t * Math.PI * freq) * amp;
  return { x, y };
}

function update(dt) {
  if (state.paused && state.screen === "playing") return;
  state.elapsed += dt;
  if (state.screen === "playing") {
    state.stageTime += dt;
    const energyRegen = state.selectedLevel >= 2 ? 5.5 : 7.0;
    state.energy = Math.min(100, state.energy + energyRegen * dt);
    state.glaze = Math.min(100, state.glaze + 1.2 * dt);
  }

  // Keyboard movement (WASD + Arrow Keys)
  if (state.screen === "playing") {
    let dx = 0;
    let dy = 0;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) dx -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) dx += 1;
    if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) dy -= 1;
    if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      const clamped = clampToChamber(
        state.player.targetX + (dx / len) * state.player.speed * dt,
        state.player.targetY + (dy / len) * state.player.speed * dt
      );
      state.player.targetX = clamped.x;
      state.player.targetY = clamped.y;
    }
  }

  // Smoothly move player indicator toward target and clamp inside chamber
  const lerp = Math.min(1, dt * 12);
  const next = clampToChamber(
    state.player.x + (state.player.targetX - state.player.x) * lerp,
    state.player.y + (state.player.targetY - state.player.y) * lerp
  );
  state.player.x = next.x;
  state.player.y = next.y;

  // Level 2+: Trailing shadow hazard (retraces player path after 3 seconds)
  if (state.screen === "playing" && state.selectedLevel >= 2) {
    state.trailHistory.push({ x: state.player.x, y: state.player.y, t: state.stageTime });
    const cutoff = state.stageTime - 3.5;
    while (state.trailHistory.length > 0 && state.trailHistory[0].t < cutoff) {
      state.trailHistory.shift();
    }
    if (state.shadow.hitTimer > 0) state.shadow.hitTimer = Math.max(0, state.shadow.hitTimer - dt);

    if (state.stageTime >= 3.0 && state.trailHistory.length > 0) {
      const targetTime = state.stageTime - 3.0;
      const past = state.trailHistory.find((p) => p.t >= targetTime) || state.trailHistory[0];
      state.shadow.x = past.x;
      state.shadow.y = past.y;
      state.shadow.active = true;

      // Shadow-to-player collision detection
      if (state.shadow.hitTimer === 0) {
        const dist = Math.hypot(state.player.x - state.shadow.x, state.player.y - state.shadow.y);
        if (dist < 28) {
          state.shadow.hitTimer = 0.8;
          state.energy = Math.max(0, state.energy - 18);
          sound.playTone(140, 0.12, "sawtooth");
        }
      }
    }
  } else {
    state.shadow.active = false;
  }

  // Level 2+: Animated thermal crack hazards
  if (state.screen === "playing" && state.selectedLevel >= 2) {
    for (const crack of state.thermalCracks) {
      if (crack.hitTimer > 0) crack.hitTimer = Math.max(0, crack.hitTimer - dt);
      const cycle = (state.stageTime + crack.phase) % 4.0;
      const isActive = cycle >= 2.2;
      if (isActive && crack.hitTimer === 0) {
        const mx = (crack.x1 + crack.x2) / 2;
        const my = (crack.y1 + crack.y2) / 2;
        if (Math.hypot(state.player.x - mx, state.player.y - my) < 38) {
          crack.hitTimer = 0.7;
          state.energy = Math.max(0, state.energy - 14);
          sound.playTone(120, 0.1, "sawtooth");
        }
      }
    }
  }

  if (state.exitFlash > 0) {
    state.exitFlash = Math.max(0, state.exitFlash - dt);
  }

  // Advance drifting ions along the winding tube & apply balanced quadrupole focusing
  const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
  const activeNodes = lvl.nodes;
  const nodeCenters = state.selectedLevel >= 2 ? [0.32, 0.68] : [0.5];
  for (const ion of state.ions) {
    // Quadrupole focusing/deflection near active node centers
    const distFromCenter = Math.min(...nodeCenters.map((c) => Math.abs(ion.t - c)));
    if (distFromCenter < 0.22) {
      const fieldStrength = (1 - distFromCenter / 0.22) * (0.6 + activeNodes * 0.12);
      const matchesMode =
        (state.fieldMode === "A" && ion.positive) ||
        (state.fieldMode === "B" && !ion.positive);
      if (matchesMode) {
        // Focus matching ions: pull toward center, damp vertical velocity, increase stability & speed
        ion.velOffset += (-ion.offset * 4 - ion.velOffset * 3) * fieldStrength * dt;
        ion.stability = Math.min(1, ion.stability + 0.55 * fieldStrength * dt);
        ion.speed = Math.min(ion.baseSpeed * 1.35, ion.speed + 0.03 * dt);
      } else {
        // Deflect non-matching ions: push outward, reduce stability & speed
        const dir = ion.offset >= 0 ? 1 : -1;
        ion.velOffset += dir * 28 * fieldStrength * dt;
        ion.stability = Math.max(0, ion.stability - 0.45 * fieldStrength * dt);
        ion.speed = Math.max(ion.baseSpeed * 0.7, ion.speed - 0.025 * dt);
      }
    } else {
      // Gradual relaxation outside the quadrupole core
      ion.velOffset *= Math.max(0, 1 - 1.5 * dt);
      ion.speed += (ion.baseSpeed - ion.speed) * 1.5 * dt;
    }

    // Prevent ions from passing through tube walls (inner half-width = 12)
    ion.offset += ion.velOffset * dt;
    if (ion.offset > 12) {
      ion.offset = 12;
      ion.velOffset = -Math.abs(ion.velOffset) * 0.4;
      ion.hitTimer = Math.max(ion.hitTimer, 0.15);
    } else if (ion.offset < -12) {
      ion.offset = -12;
      ion.velOffset = Math.abs(ion.velOffset) * 0.4;
      ion.hitTimer = Math.max(ion.hitTimer, 0.15);
    }

    const prevT = ion.t;
    ion.t = (ion.t + ion.speed * dt) % 1;

    // Success feedback when a stable, aligned ion reaches the EXIT
    if (state.screen === "playing" && ion.t < prevT) {
      if (ion.stability >= 0.55 && Math.abs(ion.offset) <= 8) {
        state.score += 1;
        state.glaze = Math.max(0, state.glaze - (state.selectedLevel >= 2 ? 2.5 : 1.5));
        state.exitFlash = 0.35;
        sound.playTone(784, 0.08, "sine");
        if (state.score >= state.targetScore) {
          triggerVictory();
        }
      }
    }

    if (ion.hitTimer > 0) ion.hitTimer = Math.max(0, ion.hitTimer - dt);

    // Collision detection with player indicator
    if (state.screen === "playing" && ion.hitTimer === 0) {
      const pt = getWindingTubePoint(ion.t);
      const ix = pt.x;
      const iy = pt.y + ion.offset;
      const dist = Math.hypot(ix - state.player.x, iy - state.player.y);
      if (dist < 16 + ion.radius) {
        ion.hitTimer = 0.45;
        ion.offset = Math.max(-12, Math.min(12, ion.offset + (iy >= state.player.y ? 8 : -8)));
        sound.playTone(ion.positive ? 660 : 440, 0.07, "sine");
      }
    }
  }

  // Pairwise ion-to-ion collision resolution (prevent overlaps)
  for (let i = 0; i < state.ions.length; i++) {
    const a = state.ions[i];
    const pa = getWindingTubePoint(a.t);
    for (let j = i + 1; j < state.ions.length; j++) {
      const b = state.ions[j];
      const pb = getWindingTubePoint(b.t);
      const dx = pb.x - pa.x;
      const dy = (pb.y + b.offset) - (pa.y + a.offset);
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius + 2;
      if (dist > 0.001 && dist < minDist) {
        const overlap = (minDist - dist) * 0.5;
        const ny = dy / dist;
        a.offset = Math.max(-12, Math.min(12, a.offset - ny * overlap));
        b.offset = Math.max(-12, Math.min(12, b.offset + ny * overlap));
        a.t = (a.t - 0.002 + 1) % 1;
        b.t = (b.t + 0.002) % 1;
      }
    }
  }

  // Player-to-kiln obstacle collision resolution
  for (const obs of state.obstacles) {
    if (obs.hitTimer > 0) obs.hitTimer = Math.max(0, obs.hitTimer - dt);
    if (state.screen === "playing") {
      const dx = state.player.x - obs.x;
      const dy = state.player.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 16 + obs.r;
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        state.player.x = obs.x + nx * minDist;
        state.player.y = obs.y + ny * minDist;
        state.player.targetX = state.player.x;
        state.player.targetY = state.player.y;
        if (obs.hitTimer === 0) {
          obs.hitTimer = 0.25;
          sound.playCollision();
        }
      }
    }
  }

  if (state.screen === "playing") {
    updateHud();
  }
}

function drawKilnChamber(width, height) {
  const wall = 34;
  const pad = 22;
  const innerX = pad + wall;
  const innerY = pad + wall;
  const innerW = width - (pad + wall) * 2;
  const innerH = height - (pad + wall) * 2;
  const cx = width / 2;
  const cy = height / 2;
  const heatPulse = 0.65 + 0.35 * Math.sin(state.elapsed * 2.2);

  ctx.save();

  // Outer insulated kiln shell
  ctx.fillStyle = "#2b1810";
  ctx.strokeStyle = "#6e3f28";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 22);
  ctx.fill();
  ctx.stroke();

  // Refractory firebrick wall texture (clipped to wall ring)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 22);
  ctx.roundRect(innerX, innerY, innerW, innerH, 14);
  ctx.clip("evenodd");

  const brickW = 44;
  const brickH = 18;
  for (let row = 0, y = pad; y < height - pad; row++, y += brickH) {
    const xOffset = (row % 2) * (brickW / 2);
    for (let x = pad - xOffset; x < width - pad; x += brickW) {
      ctx.fillStyle = (row + Math.floor(x / brickW)) % 2 === 0 ? "#3f2317" : "#351d13";
      ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);
    }
  }
  ctx.restore();

  // Inner chamber background & warm ember glow
  ctx.fillStyle = "rgba(22, 13, 9, 0.88)";
  ctx.beginPath();
  ctx.roundRect(innerX, innerY, innerW, innerH, 14);
  ctx.fill();

  const glow = ctx.createRadialGradient(cx, cy, 30, cx, cy, 360);
  glow.addColorStop(0, `rgba(224, 109, 43, ${0.16 * heatPulse + 0.06})`);
  glow.addColorStop(0.6, "rgba(184, 77, 20, 0.08)");
  glow.addColorStop(1, "rgba(20, 13, 10, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // Subtle ceramic grid
  ctx.strokeStyle = "rgba(255, 158, 68, 0.045)";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = innerX; x <= innerX + innerW; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, innerY);
    ctx.lineTo(x, innerY + innerH);
    ctx.stroke();
  }
  for (let y = innerY; y <= innerY + innerH; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();
  }

  // Glowing heating elements along top and bottom inner walls
  ctx.strokeStyle = `rgba(255, 158, 68, ${0.55 + 0.35 * heatPulse})`;
  ctx.lineWidth = 3;
  ctx.shadowColor = "#e06d2b";
  ctx.shadowBlur = 12 * heatPulse;
  for (const wallY of [innerY + 10, innerY + innerH - 10]) {
    ctx.beginPath();
    for (let x = innerX + 36; x <= innerX + innerW - 36; x += 18) {
      const wave = Math.sin((x - innerX) * 0.18) * 3.5;
      if (x === innerX + 36) ctx.moveTo(x, wallY + wave);
      else ctx.lineTo(x, wallY + wave);
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Crisp chamber boundary
  ctx.strokeStyle = "#8c5a3c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(innerX, innerY, innerW, innerH, 14);
  ctx.stroke();

  // Chamber label
  ctx.fillStyle = "#b89b84";
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("KILN CHAMBER", innerX + 14, innerY + 28);
  ctx.restore();
}

function drawWindingTube() {
  ctx.save();
  // Outer ceramic tube casing
  ctx.strokeStyle = "rgba(140, 90, 60, 0.65)";
  ctx.lineWidth = 30;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const pt = getWindingTubePoint(i / 80);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();

  // Inner glowing plasma/heat channel
  ctx.strokeStyle = "rgba(255, 158, 68, 0.22)";
  ctx.lineWidth = 14;
  ctx.stroke();

  // Path direction chevrons
  ctx.strokeStyle = "rgba(243, 227, 211, 0.45)";
  ctx.lineWidth = 2;
  for (const t of [0.18, 0.38, 0.62, 0.82]) {
    const pt = getWindingTubePoint(t);
    const nextPt = getWindingTubePoint(t + 0.01);
    const angle = Math.atan2(nextPt.y - pt.y, nextPt.x - pt.x);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-5, -5);
    ctx.lineTo(3, 0);
    ctx.lineTo(-5, 5);
    ctx.stroke();
    ctx.restore();
  }

  // ENTRY and EXIT ports
  const entry = getWindingTubePoint(0);
  const exit = getWindingTubePoint(1);

  ctx.fillStyle = "#2a1a12";
  ctx.strokeStyle = "#ff9e44";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(entry.x, entry.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = state.exitFlash > 0 ? "#4ade80" : "#58a6ff";
  ctx.shadowColor = state.exitFlash > 0 ? "#4ade80" : "#58a6ff";
  ctx.shadowBlur = state.exitFlash > 0 ? 18 : 6;
  ctx.beginPath();
  ctx.arc(exit.x, exit.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Labels
  ctx.fillStyle = "#b89b84";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("WINDING TUBE", 112, 195);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ff9e44";
  ctx.fillText("ENTRY", entry.x, entry.y - 24);
  ctx.fillStyle = state.exitFlash > 0 ? "#4ade80" : "#79c0ff";
  ctx.fillText("EXIT", exit.x, exit.y - 24);
  ctx.restore();
}

function drawQuadrupoleAssembly(cx, cy) {
  ctx.save();
  const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
  const activeNodes = lvl.nodes;
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 3);
  const offset = 64;

  // Ceramic chamber housing ring around the quadrupole assembly
  ctx.strokeStyle = "#8c5a3c";
  ctx.lineWidth = 6;
  ctx.fillStyle = "rgba(42, 26, 18, 0.45)";
  ctx.beginPath();
  ctx.arc(cx, cy, offset + 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // RF field lines between active poles
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  if (state.fieldMode === "A") {
    ctx.strokeStyle = `rgba(224, 109, 43, ${0.35 + 0.3 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(cx - offset, cy - offset);
    ctx.lineTo(cx + offset, cy + offset);
    ctx.stroke();
  } else {
    ctx.strokeStyle = `rgba(88, 166, 255, ${0.35 + 0.3 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(cx + offset, cy - offset);
    ctx.lineTo(cx - offset, cy + offset);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Four quadrupole rods with alternate-driven active/inactive states
  const poles = [
    { x: cx - offset, y: cy - offset, sign: "+", color: "#e06d2b", active: state.fieldMode === "A" },
    { x: cx + offset, y: cy + offset, sign: "+", color: "#e06d2b", active: state.fieldMode === "A" },
    { x: cx + offset, y: cy - offset, sign: "-", color: "#58a6ff", active: state.fieldMode === "B" },
    { x: cx - offset, y: cy + offset, sign: "-", color: "#58a6ff", active: state.fieldMode === "B" },
  ];

  for (const pole of poles) {
    const energy = pole.active ? 0.65 + 0.35 * pulse : 0.15;

    // Energy indicator ring
    ctx.strokeStyle = pole.active ? pole.color : "rgba(184, 155, 132, 0.3)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * energy);
    ctx.stroke();

    // Ceramic pole body
    ctx.fillStyle = "#2a1a12";
    ctx.strokeStyle = pole.active ? pole.color : "#6e3f28";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pole.active ? "#f3e3d3" : "#8b7362";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pole.sign, pole.x, pole.y + 1);
  }

  ctx.fillStyle = "#ff9e44";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`QUADRUPOLE ASSEMBLY (${activeNodes}-NODE)`, cx, cy - offset - 42);
  ctx.restore();
}

function drawDriftingIons() {
  ctx.save();
  for (const ion of state.ions) {
    const pt = getWindingTubePoint(ion.t);
    const nextPt = getWindingTubePoint((ion.t + 0.01) % 1);
    const x = pt.x;
    const y = pt.y + ion.offset;
    const angle = Math.atan2(nextPt.y - pt.y, nextPt.x - pt.x);

    const baseColor = ion.positive ? "#ff9e44" : "#79c0ff";
    const glowColor = ion.positive ? "#e06d2b" : "#58a6ff";

    // Directional trail
    ctx.strokeStyle = ion.hitTimer > 0 ? "#ffffff" : baseColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(angle) * 12, y - Math.sin(angle) * 12);
    ctx.lineTo(x, y);
    ctx.stroke();

    // Unstable ion warning ring
    if (ion.stability < 0.35) {
      ctx.strokeStyle = "rgba(255, 92, 92, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, ion.radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer glow + core
    ctx.fillStyle = ion.hitTimer > 0 ? "#ffffff" : baseColor;
    ctx.shadowColor = ion.stability < 0.35 ? "#ff5c5c" : glowColor;
    ctx.shadowBlur = ion.hitTimer > 0 ? 16 : 10;
    ctx.beginPath();
    ctx.arc(x, y, ion.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayerIndicator() {
  const { x, y } = state.player;
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4);

  ctx.save();
  ctx.strokeStyle = "#f3e3d3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 14 + pulse * 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#ff9e44";
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f3e3d3";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("PLAYER", x, y - 22);
  ctx.restore();
}

function drawObstacles() {
  ctx.save();
  for (const obs of state.obstacles) {
    ctx.fillStyle = obs.hitTimer > 0 ? "#5a3220" : "#3a2116";
    ctx.strokeStyle = obs.hitTimer > 0 ? "#ff9e44" : "#8c5a3c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#b89b84";
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BAFFLE", obs.x, obs.y);
  }
  ctx.restore();
}

function drawThermalCracks() {
  if (state.selectedLevel < 2) return;
  ctx.save();
  for (const crack of state.thermalCracks) {
    const cycle = (state.stageTime + crack.phase) % 4.0;
    const isWarning = cycle >= 1.2 && cycle < 2.2;
    const isActive = cycle >= 2.2;
    const mx = (crack.x1 + crack.x2) / 2;
    const my = (crack.y1 + crack.y2) / 2;

    ctx.strokeStyle = isActive
      ? "#ff4d4d"
      : isWarning
      ? "#ff9e44"
      : "rgba(140, 90, 60, 0.4)";
    ctx.lineWidth = isActive ? 4 : isWarning ? 2.5 : 1.5;
    ctx.shadowColor = isActive ? "#ff4d4d" : "#e06d2b";
    ctx.shadowBlur = isActive ? 14 : isWarning ? 6 : 0;

    ctx.beginPath();
    ctx.moveTo(crack.x1, crack.y1);
    ctx.lineTo(mx - 10, my + 8);
    ctx.lineTo(mx + 12, my - 6);
    ctx.lineTo(crack.x2, crack.y2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (isWarning || isActive) {
      ctx.fillStyle = isActive ? "#ff6b6b" : "#ff9e44";
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isActive ? "THERMAL CRACK!" : "CRACK WARNING", mx, my - 16);
    }
  }
  ctx.restore();
}

function drawShadowHazard() {
  if (state.screen !== "playing" || state.selectedLevel < 2) return;
  ctx.save();
  if (!state.shadow.active) {
    const remaining = Math.max(0, 3 - state.stageTime).toFixed(1);
    ctx.fillStyle = "rgba(255, 92, 92, 0.85)";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`SHADOW HAZARD IN ${remaining}s`, state.player.x, state.player.y + 30);
    ctx.restore();
    return;
  }

  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 8);
  const { x, y, hitTimer } = state.shadow;

  // Warning ring
  ctx.strokeStyle = hitTimer > 0 ? "#ffffff" : `rgba(255, 70, 70, ${0.45 + 0.45 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 18 + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();

  // Dark shadow core
  ctx.fillStyle = "rgba(30, 8, 12, 0.9)";
  ctx.strokeStyle = "#ff4d4d";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ff6b6b";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SHADOW", x, y - 24);
  ctx.restore();
}

function render() {
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  drawKilnChamber(width, height);
  drawThermalCracks();
  drawWindingTube();
  drawObstacles();
  if (state.selectedLevel >= 2) {
    drawQuadrupoleAssembly(width * 0.35, height / 2);
    drawQuadrupoleAssembly(width * 0.65, height / 2);
  } else {
    drawQuadrupoleAssembly(width / 2, height / 2);
  }
  drawDriftingIons();

  if (state.screen === "playing") {
    drawShadowHazard();
    drawPlayerIndicator();

    // Low resource warning banner
    if (state.energy < 25 || state.glaze < 25) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 92, 92, 0.92)";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      const msg = state.energy < 25 ? "WARNING: LOW KILN ENERGY!" : "WARNING: LOW CERAMIC GLAZE!";
      ctx.fillText(msg, width / 2, 74);
      ctx.restore();
    }

    // Control instructions bar
    ctx.save();
    ctx.fillStyle = "rgba(184, 155, 132, 0.85)";
    ctx.font = "500 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `Controls: Mouse or WASD / Arrows  |  Space / Click: Field [Mode ${state.fieldMode}]  |  P: Pause  |  R: Restart`,
      width / 2,
      height - 10
    );
    ctx.restore();

    if (state.paused) {
      ctx.save();
      ctx.fillStyle = "rgba(16, 10, 7, 0.65)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f3e3d3";
      ctx.font = "700 28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("PAUSED", width / 2, height / 2 - 8);
      ctx.fillStyle = "#b89b84";
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillText("Press P or Resume to continue  |  R to Restart", width / 2, height / 2 + 22);
      ctx.restore();
    }
  }
}

function loop(timestamp) {
  if (!state.running) return;
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.1);
  state.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

renderLevelButtons();
requestAnimationFrame(loop);
