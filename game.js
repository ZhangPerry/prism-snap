import { SynthAudio } from "./audio.js";

const TWO_PI = Math.PI * 2;
const STORAGE_KEY = "prism_snap_best_v1";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const uiScore = document.getElementById("uiScore");
const uiBest = document.getElementById("uiBest");
const uiCombo = document.getElementById("uiCombo");
const uiShields = document.getElementById("uiShields");
const btnMute = document.getElementById("btnMute");
const btnPause = document.getElementById("btnPause");
const btnPlay = document.getElementById("btnPlay");
const btnResume = document.getElementById("btnResume");
const btnRestart = document.getElementById("btnRestart");

const overlayStart = document.getElementById("overlayStart");
const overlayPause = document.getElementById("overlayPause");
const overlayOver = document.getElementById("overlayOver");
const overTitle = document.getElementById("overTitle");
const overScore = document.getElementById("overScore");
const overBest = document.getElementById("overBest");
const overCombo = document.getElementById("overCombo");
const overAcc = document.getElementById("overAcc");

const audio = new SynthAudio();

const state = {
  mode: "start", // "start" | "playing" | "paused" | "gameover"
  score: 0,
  best: Number(localStorage.getItem(STORAGE_KEY) || 0),
  combo: 0,
  maxCombo: 0,
  perfectStreak: 0,
  fever: false,
  shields: 3,
  hits: 0,
  attempts: 0,
  level: 1,

  orbAngle: -Math.PI / 2,
  orbDir: 1,
  orbSpeed: 1.85, // rad/sec

  targetCenter: Math.PI / 2,
  targetHalfSpan: 0.42, // rad (~48 deg total arc)
  perfectHalfSpan: 0.14, // rad (~16 deg inner perfect core)
  hasShard: false,
  shardAngle: Math.PI / 2,

  shakeTime: 0,
  shakeMag: 0,
  flashAlpha: 0,
  flashColor: "#10b981",
  pulseRadius: 0,

  trail: [],
  particles: [],
  popups: [],
  lastTime: 0,
  w: 800,
  h: 600,
  cx: 400,
  cy: 300,
  ringR: 160,
};

function normAngle(a) {
  let r = a % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r;
}

function angularDist(a, b) {
  let d = Math.abs(normAngle(a) - normAngle(b));
  if (d > Math.PI) d = TWO_PI - d;
  return d;
}

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  state.w = Math.max(300, rect.width);
  state.h = Math.max(300, rect.height);
  canvas.width = Math.round(state.w * dpr);
  canvas.height = Math.round(state.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.cx = state.w / 2;
  state.cy = state.h / 2;
  state.ringR = Math.max(88, Math.min(state.w, state.h) * 0.34);
}

function syncHud() {
  uiScore.textContent = state.score.toLocaleString();
  uiBest.textContent = state.best.toLocaleString();
  uiCombo.textContent = state.fever ? `×${Math.max(1, state.combo)} · 2×` : `×${Math.max(1, state.combo)}`;
  uiCombo.style.color = state.fever ? "#fbbf24" : "#f1f5f9";
  uiShields.innerHTML = "";
  for (let i = 0; i < 3; i++) {
    const pip = document.createElement("span");
    pip.className = "shield-pip" + (i >= state.shields ? " lost" : "");
    uiShields.appendChild(pip);
  }
  btnMute.textContent = audio.muted ? "SFX OFF" : "SFX ON";
  btnPause.textContent = state.mode === "paused" ? "RESUME" : "PAUSE";
}

function setOverlays() {
  overlayStart.classList.toggle("visible", state.mode === "start");
  overlayPause.classList.toggle("visible", state.mode === "paused");
  overlayOver.classList.toggle("visible", state.mode === "gameover");
}

function spawnNextTarget() {
  // Spawn 95°–225° ahead in current travel direction so the player always has a fair rhythmic window
  const offset = 1.65 + Math.random() * 2.25;
  state.targetCenter = normAngle(state.orbAngle + state.orbDir * offset);
  const progress = Math.min(1, state.hits / 45);
  state.targetHalfSpan = 0.44 - progress * 0.16; // tightens from ~50° to ~32°
  state.perfectHalfSpan = Math.max(0.095, state.targetHalfSpan * 0.34);
  state.orbSpeed = Math.min(4.05, 1.85 + state.hits * 0.055);
  state.level = 1 + Math.floor(state.hits / 8);

  // Spawn bonus diamond shard every 4th hit (or when missing a shield)
  state.hasShard = state.hits > 0 && (state.hits % 4 === 0 || (state.shields < 3 && Math.random() < 0.35));
  state.shardAngle = state.targetCenter;
}

function spawnBurst(x, y, color, count = 18) {
  for (let i = 0; i < count; i++) {
    const ang = (TWO_PI * i) / count + Math.random() * 0.3;
    const spd = 70 + Math.random() * 210;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
      size: 2.5 + Math.random() * 3.5,
      color,
    });
  }
}

function addPopup(text, color, yOffset = 0) {
  // Always float cleanly ABOVE the entire outer orbit ring so it NEVER collides with center core HUD
  const baseY = Math.max(36, state.cy - state.ringR - 46 + yOffset);
  state.popups.push({
    x: state.cx,
    y: baseY,
    text,
    color,
    life: 0.85,
    maxLife: 0.85,
  });
}

function startGame() {
  audio.unlock();
  state.mode = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectStreak = 0;
  state.fever = false;
  state.shields = 3;
  state.hits = 0;
  state.attempts = 0;
  state.level = 1;
  state.orbAngle = -Math.PI / 2;
  state.orbDir = 1;
  state.orbSpeed = 1.85;
  state.trail = [];
  state.particles = [];
  state.popups = [];
  state.targetCenter = Math.PI / 4;
  state.targetHalfSpan = 0.44;
  state.perfectHalfSpan = 0.15;
  state.hasShard = false;
  syncHud();
  setOverlays();
}

function pauseGame() {
  if (state.mode !== "playing") return;
  state.mode = "paused";
  syncHud();
  setOverlays();
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.mode = "playing";
  state.lastTime = performance.now();
  syncHud();
  setOverlays();
}

function triggerGameOver() {
  state.mode = "gameover";
  audio.playGameOver();
  const isNewBest = state.score > state.best;
  if (isNewBest) {
    state.best = state.score;
    localStorage.setItem(STORAGE_KEY, String(state.best));
  }
  const acc = state.attempts > 0 ? Math.round((state.hits / state.attempts) * 100) : 0;
  overTitle.textContent = isNewBest && state.score > 0 ? "New High Score!" : "Run Complete";
  overScore.textContent = state.score.toLocaleString();
  overBest.textContent = state.best.toLocaleString();
  overCombo.textContent = `×${state.maxCombo}`;
  overAcc.textContent = `${acc}%`;
  syncHud();
  setOverlays();
}

function handleSnap() {
  if (state.mode !== "playing") return;
  audio.unlock();
  state.attempts++;

  const dist = angularDist(state.orbAngle, state.targetCenter);
  const orbX = state.cx + Math.cos(state.orbAngle) * state.ringR;
  const orbY = state.cy + Math.sin(state.orbAngle) * state.ringR;

  if (dist <= state.targetHalfSpan) {
    const isPerfect = dist <= state.perfectHalfSpan;
    state.hits++;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    if (isPerfect) {
      state.perfectStreak++;
      if (state.perfectStreak >= 5 && !state.fever) {
        state.fever = true;
        addPopup("FEVER 2×!", "#fbbf24", -48);
      }
    } else {
      state.perfectStreak = 0;
      state.fever = false;
    }

    const mult = state.fever ? 2 : 1;
    let gained = (isPerfect ? 25 : 10) * state.combo * mult;
    let shardBonus = false;
    if (state.hasShard && dist <= state.perfectHalfSpan * 1.45) {
      gained += 100;
      shardBonus = true;
      if (state.shields < 3) state.shields++;
    }

    state.score += gained;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.best));
    }

    if (shardBonus) {
      audio.playShard();
      spawnBurst(orbX, orbY, "#38bdf8", 24);
      addPopup(`SHARD +${gained}`, "#38bdf8", -14);
    } else if (isPerfect) {
      audio.playPerfect(state.combo, state.fever);
      spawnBurst(orbX, orbY, state.fever ? "#fbbf24" : "#10b981", 22);
      addPopup(`PERFECT +${gained}`, state.fever ? "#fbbf24" : "#10b981", -12);
    } else {
      audio.playGood(state.combo);
      spawnBurst(orbX, orbY, "#34d399", 12);
      addPopup(`GOOD +${gained}`, "#94a3b8", -12);
    }

    state.shakeTime = isPerfect ? 0.14 : 0.06;
    state.shakeMag = isPerfect ? 5 : 2;
    state.flashAlpha = isPerfect ? 0.22 : 0.1;
    state.flashColor = state.fever ? "#fbbf24" : "#10b981";
    state.pulseRadius = state.ringR;

    // Reverse orbit direction on every clean snap for exhilarating flow
    state.orbDir *= -1;
    spawnNextTarget();
    syncHud();
  } else {
    // Miss!
    state.combo = 0;
    state.perfectStreak = 0;
    state.fever = false;
    state.shields--;
    audio.playMiss();
    spawnBurst(orbX, orbY, "#f43f5e", 16);
    addPopup("MISS!", "#f43f5e", -12);
    state.shakeTime = 0.22;
    state.shakeMag = 8;
    state.flashAlpha = 0.24;
    state.flashColor = "#f43f5e";
    syncHud();

    if (state.shields <= 0) {
      triggerGameOver();
    }
  }
}

function update(dt) {
  if (state.mode === "start") {
    state.orbAngle = normAngle(state.orbAngle + dt * 1.15);
  } else if (state.mode === "playing") {
    state.orbAngle = normAngle(state.orbAngle + state.orbDir * state.orbSpeed * dt);
    state.trail.push({ angle: state.orbAngle, alpha: 0.75 });
    if (state.trail.length > 22) state.trail.shift();
  }

  for (const t of state.trail) t.alpha = Math.max(0, t.alpha - dt * 2.4);

  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
  if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
  if (state.pulseRadius > 0) {
    state.pulseRadius += dt * 240;
    if (state.pulseRadius > state.ringR + 95) state.pulseRadius = 0;
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.y -= dt * 44;
    pop.life -= dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
}

function draw() {
  ctx.save();
  ctx.clearRect(0, 0, state.w, state.h);

  // Subtle geometric grid aura
  const grd = ctx.createRadialGradient(state.cx, state.cy, state.ringR * 0.15, state.cx, state.cy, state.ringR * 1.9);
  grd.addColorStop(0, state.fever ? "rgba(251, 191, 36, 0.12)" : "rgba(16, 185, 129, 0.08)");
  grd.addColorStop(1, "rgba(11, 14, 20, 0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, state.w, state.h);

  // Screen shake transform
  if (state.shakeTime > 0) {
    const sx = (Math.random() - 0.5) * 2 * state.shakeMag;
    const sy = (Math.random() - 0.5) * 2 * state.shakeMag;
    ctx.translate(sx, sy);
  }

  // Outer ambient reference ring
  ctx.beginPath();
  ctx.arc(state.cx, state.cy, state.ringR + 26, 0, TWO_PI);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Main orbital track
  ctx.beginPath();
  ctx.arc(state.cx, state.cy, state.ringR, 0, TWO_PI);
  ctx.strokeStyle = state.fever ? "rgba(251, 191, 36, 0.35)" : "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 14;
  ctx.stroke();

  // Expanding snap pulse ring
  if (state.pulseRadius > 0) {
    const pAlpha = Math.max(0, 1 - (state.pulseRadius - state.ringR) / 95) * 0.45;
    ctx.beginPath();
    ctx.arc(state.cx, state.cy, state.pulseRadius, 0, TWO_PI);
    ctx.strokeStyle = state.fever ? `rgba(251,191,36,${pAlpha})` : `rgba(16,185,129,${pAlpha})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Glowing Prism Target Arc (outer Good zone)
  const startA = state.targetCenter - state.targetHalfSpan;
  const endA = state.targetCenter + state.targetHalfSpan;
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.cx, state.cy, state.ringR, startA, endA);
  ctx.strokeStyle = state.fever ? "rgba(251, 191, 36, 0.48)" : "rgba(16, 185, 129, 0.42)";
  ctx.lineWidth = 18;
  ctx.lineCap = "round";
  ctx.shadowBlur = 16;
  ctx.shadowColor = state.fever ? "#fbbf24" : "#10b981";
  ctx.stroke();

  // Bright Inner Perfect Core
  const pStart = state.targetCenter - state.perfectHalfSpan;
  const pEnd = state.targetCenter + state.perfectHalfSpan;
  ctx.beginPath();
  ctx.arc(state.cx, state.cy, state.ringR, pStart, pEnd);
  ctx.strokeStyle = state.fever ? "#fef08a" : "#34d399";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.shadowBlur = 22;
  ctx.shadowColor = state.fever ? "#fbbf24" : "#34d399";
  ctx.stroke();
  ctx.restore();

  // Optional Bonus Diamond Shard on arc center
  if (state.hasShard) {
    const sx = state.cx + Math.cos(state.shardAngle) * state.ringR;
    const sy = state.cy + Math.sin(state.shardAngle) * state.ringR;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#38bdf8";
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#38bdf8";
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }

  // Inner core emblem (shows level, Fever badge, and spin direction arrow)
  ctx.beginPath();
  ctx.arc(state.cx, state.cy, state.ringR * 0.44, 0, TWO_PI);
  ctx.fillStyle = "rgba(15, 20, 30, 0.88)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = state.fever ? "rgba(251, 191, 36, 0.55)" : "rgba(148, 163, 184, 0.2)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = state.fever ? "#fbbf24" : "#94a3b8";
  ctx.font = `700 11px ui-monospace, monospace`;
  ctx.fillText(state.fever ? "FEVER 2×" : `LEVEL ${state.level}`, state.cx, state.cy - 24);

  ctx.fillStyle = "#f8fafc";
  ctx.font = `800 ${Math.round(Math.max(26, state.ringR * 0.24))}px ui-monospace, monospace`;
  ctx.fillText(String(state.score), state.cx, state.cy + 5);

  ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
  ctx.font = `700 14px sans-serif`;
  ctx.fillText(state.orbDir > 0 ? "↻" : "↺", state.cx, state.cy + 40);

  // Motion trail behind orb
  for (const t of state.trail) {
    if (t.alpha <= 0.02) continue;
    const tx = state.cx + Math.cos(t.angle) * state.ringR;
    const ty = state.cy + Math.sin(t.angle) * state.ringR;
    ctx.beginPath();
    ctx.arc(tx, ty, 6 * t.alpha, 0, TWO_PI);
    ctx.fillStyle = state.fever ? `rgba(251,191,36,${t.alpha * 0.55})` : `rgba(248,250,252,${t.alpha * 0.4})`;
    ctx.fill();
  }

  // Luminous Player Orb
  const ox = state.cx + Math.cos(state.orbAngle) * state.ringR;
  const oy = state.cy + Math.sin(state.orbAngle) * state.ringR;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ox, oy, 11.5, 0, TWO_PI);
  ctx.fillStyle = "#fef3c7";
  ctx.shadowBlur = 22;
  ctx.shadowColor = "#fbbf24";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();
  ctx.restore();

  // Burst particles
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating kinetic score popups
  for (const pop of state.popups) {
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.font = "800 20px ui-monospace, monospace";
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;

  // Subtle hit flash overlay
  if (state.flashAlpha > 0.01) {
    ctx.globalAlpha = state.flashAlpha;
    ctx.fillStyle = state.flashColor;
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function loop(now) {
  if (!state.lastTime) state.lastTime = now;
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// Input bindings: Desktop keyboard + pointer + Mobile touch
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "Enter") {
    e.preventDefault();
    if (state.mode === "start" || state.mode === "gameover") startGame();
    else if (state.mode === "paused") resumeGame();
    else handleSnap();
  } else if (e.code === "KeyP" || e.code === "Escape") {
    e.preventDefault();
    if (state.mode === "playing") pauseGame();
    else if (state.mode === "paused") resumeGame();
  } else if (e.code === "KeyM") {
    e.preventDefault();
    audio.setMuted(!audio.muted);
    syncHud();
  }
});

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (state.mode === "playing") handleSnap();
});

btnPlay.addEventListener("click", startGame);
btnResume.addEventListener("click", resumeGame);
btnRestart.addEventListener("click", startGame);
btnPause.addEventListener("click", () => {
  if (state.mode === "playing") pauseGame();
  else if (state.mode === "paused") resumeGame();
});
btnMute.addEventListener("click", () => {
  audio.setMuted(!audio.muted);
  syncHud();
});

// CrazyGames QA mandatory requirement: auto-pause cleanly on tab hide or window blur
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.mode === "playing") pauseGame();
});
window.addEventListener("blur", () => {
  if (state.mode === "playing") pauseGame();
});

window.addEventListener("resize", resize);

// Expose lightweight read-only & QA test hook
window.__PRISM_SNAP__ = {
  getState: () => ({
    mode: state.mode,
    score: state.score,
    best: state.best,
    combo: state.combo,
    maxCombo: state.maxCombo,
    fever: state.fever,
    shields: state.shields,
    hits: state.hits,
    attempts: state.attempts,
    muted: audio.muted,
    orbAngle: state.orbAngle,
    targetCenter: state.targetCenter,
    targetHalfSpan: state.targetHalfSpan,
    perfectHalfSpan: state.perfectHalfSpan,
  }),
  start: startGame,
  snap: handleSnap,
  pause: pauseGame,
  resume: resumeGame,
  alignOrbToTargetForTest: () => {
    state.orbAngle = state.targetCenter;
  },
  alignOrbToMissForTest: () => {
    state.orbAngle = normAngle(state.targetCenter + Math.PI);
  },
};

resize();
syncHud();
setOverlays();
requestAnimationFrame(loop);
