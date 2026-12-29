import { sound } from "./audio.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const LEVELS = [
  { id: 1, name: "Wet Clay", temp: "600°C" },
  { id: 2, name: "Bisque Fire", temp: "950°C" },
  { id: 3, name: "Glaze Dip", temp: "1100°C" },
  { id: 4, name: "Kiln Peak", temp: "1280°C" },
  { id: 5, name: "Quadrupole Core", temp: "1400°C" },
];

const state = {
  screen: "menu", // "menu" | "playing"
  selectedLevel: 1,
  lastTime: 0,
  elapsed: 0,
  running: true,
};

// DOM Elements
const menuOverlay = document.getElementById("menu-overlay");
const mainMenuNav = document.getElementById("main-menu-nav");
const panelLevels = document.getElementById("panel-levels");
const panelInstructions = document.getElementById("panel-instructions");
const levelListEl = document.getElementById("level-list");
const hudEl = document.getElementById("hud");
const hudStatusEl = document.getElementById("hud-status");

const btnPlay = document.getElementById("btn-play");
const btnLevels = document.getElementById("btn-levels");
const btnInstructions = document.getElementById("btn-instructions");
const btnLevelsBack = document.getElementById("btn-levels-back");
const btnInstructionsBack = document.getElementById("btn-instructions-back");
const btnHudMenu = document.getElementById("btn-hud-menu");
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
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `level-btn${lvl.id === state.selectedLevel ? " selected" : ""}`;
    btn.innerHTML = `<span>${lvl.id}. ${lvl.name}</span><span class="temp-tag">${lvl.temp}</span>`;
    btn.addEventListener("click", () => {
      sound.playClick();
      state.selectedLevel = lvl.id;
      renderLevelButtons();
      startGame();
    });
    levelListEl.appendChild(btn);
  }
}

function startGame() {
  const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
  state.screen = "playing";
  menuOverlay.classList.add("hidden");
  hudEl.classList.remove("hidden");
  hudStatusEl.textContent = `Level ${lvl.id}: ${lvl.name} (${lvl.temp})`;
  sound.playStart();
}

function returnToMenu() {
  sound.playClick();
  state.screen = "menu";
  hudEl.classList.add("hidden");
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

btnMute.addEventListener("click", () => {
  const nextMuted = !sound.muted;
  sound.setMuted(nextMuted);
  btnMute.textContent = nextMuted ? "Sound: OFF" : "Sound: ON";
  if (!nextMuted) sound.playClick();
});

volumeSlider.addEventListener("input", (e) => {
  sound.setVolume(Number(e.target.value) / 100);
});

function update(dt) {
  state.elapsed += dt;
}

function render() {
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  // Subtle kiln grid
  ctx.strokeStyle = "rgba(255, 158, 68, 0.05)";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Pulsing kiln ember core
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.5);
  ctx.fillStyle = `rgba(224, 109, 43, ${0.35 + 0.45 * pulse})`;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2 - 20, 14 + pulse * 4, 0, Math.PI * 2);
  ctx.fill();

  if (state.screen === "playing") {
    const lvl = LEVELS.find((l) => l.id === state.selectedLevel) || LEVELS[0];
    ctx.fillStyle = "#f3e3d3";
    ctx.font = "600 24px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Stage ${lvl.id}: ${lvl.name}`, width / 2, height / 2 + 32);

    ctx.fillStyle = "#b89b84";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText(`Kiln Temperature: ${lvl.temp}`, width / 2, height / 2 + 58);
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
