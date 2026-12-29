const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const state = {
  lastTime: 0,
  elapsed: 0,
  running: true,
};

function update(dt) {
  state.elapsed += dt;
}

function render() {
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  // Subtle background grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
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

  // Center title & pulse indicator
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.5);
  ctx.fillStyle = `rgba(88, 166, 255, ${0.4 + 0.4 * pulse})`;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2 - 36, 10 + pulse * 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#e6edf3";
  ctx.font = "600 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Ceramic Quadrupole", width / 2, height / 2 + 12);

  ctx.fillStyle = "#8b949e";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("Project initialized — ready for Phase 2", width / 2, height / 2 + 40);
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

requestAnimationFrame(loop);
