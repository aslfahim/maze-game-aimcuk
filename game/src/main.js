// NEON CIRCUIT — main loop: movement, laser timing, charge economy, levels.
import { LEVELS, TIMING, DIRS, formatTime } from "./config.js";
import { generateLevel, key, findPath, laserIsOn } from "./world.js";
import { drawBoard, drawMinimap, boardGeometry } from "./render.js";
import { createInput } from "./input.js";
import { sfx, unlockAudio } from "./audio.js";
import { parseShot, stageShot } from "./shots.js";

const board = document.getElementById("board");
const minimap = document.getElementById("minimap");
const bctx = board.getContext("2d"), mctx = minimap.getContext("2d");
const el = id => document.getElementById(id);
const { shot, seed } = parseShot(location.search);

const state = {
  levelIndex: 0, level: null, player: null, visited: new Set(),
  steps: 0, elapsed: 0, charge: TIMING.chargeStart, cellsGot: 0,
  unlocked: false, boost: 0, flash: 0, trail: [], queue: [],
  moving: null, phase: "playing", message: "", frozen: false,
  laserClockOffset: 0, totalSteps: 0, totalTime: 0, zaps: 0,
};
let geometry = null;

function startLevel(index) {
  state.levelIndex = index;
  state.level = generateLevel(LEVELS[index], seed * 1000 + index * 7919 + 13);
  state.player = { x: state.level.start.x, y: state.level.start.y,
    px: state.level.start.x, py: state.level.start.y, face: { x: 1, y: 0 } };
  state.visited = new Set([key(state.player.x, state.player.y)]);
  state.steps = 0; state.elapsed = 0; state.charge = TIMING.chargeStart;
  state.cellsGot = 0; state.unlocked = false; state.boost = 0;
  state.queue = []; state.moving = null; state.phase = "playing";
  state.message = "Collect " + state.level.chargeCells.length +
    " charge cells to power the DATA CORE exit";
}
startLevel(0);
if (shot) stageShot(state, shot, startLevel);

function laserNow(nowMs) { return nowMs + state.laserClockOffset; }
function laserAt(x, y, nowMs) {
  return state.level.lasers.some(l => l.x === x && l.y === y &&
    laserIsOn(l, laserNow(nowMs), TIMING.laserPeriodMs, TIMING.laserOnMs));
}

function tryStep(dirName, nowMs) {
  if (state.phase !== "playing" || state.moving) return false;
  const dir = DIRS.find(d => d.key === dirName);
  const cell = state.level.at(state.player.x, state.player.y);
  state.player.face = { x: dir.dx, y: dir.dy };
  if (cell.walls[dir.wall]) { sfx.bump(); state.message = "Trace blocked — dead end"; return false; }
  const nx = state.player.x + dir.dx, ny = state.player.y + dir.dy;
  if (laserAt(nx, ny, nowMs)) {
    state.charge = Math.max(0, state.charge - TIMING.zapDrain);
    state.flash = 1; state.zaps++; sfx.zap();
    state.message = "ZAPPED by laser gate! -" + TIMING.zapDrain + " charge — time the cycle";
    state.queue = [];
    return false;
  }
  state.moving = { fromX: state.player.x, fromY: state.player.y, toX: nx, toY: ny,
    t: 0, dur: state.boost > 0 ? TIMING.boostMs : TIMING.stepMs };
  state.steps++;
  return true;
}

function arrive(nowMs) {
  const p = state.player;
  p.x = state.moving.toX; p.y = state.moving.toY; p.px = p.x; p.py = p.y;
  state.moving = null;
  state.visited.add(key(p.x, p.y));
  for (const c of state.level.chargeCells) {
    if (!c.taken && c.x === p.x && c.y === p.y) {
      c.taken = true; state.cellsGot++;
      state.charge = Math.min(100, state.charge + TIMING.cellCharge);
      sfx.cell();
      if (state.cellsGot >= state.level.chargeCells.length && !state.unlocked) {
        state.unlocked = true; sfx.unlock();
        state.message = "DATA CORE POWERED — EXIT OPEN! Reach the magenta core";
      } else state.message = "Charge cell +" + TIMING.cellCharge + " — " +
        state.cellsGot + "/" + state.level.chargeCells.length + " cells banked";
    }
  }
  for (const pad of state.level.pads) {
    if (pad.x === p.x && pad.y === p.y && pad.cooldown <= 0) {
      state.boost = TIMING.boostSeconds; pad.cooldown = 6; sfx.pad();
      state.message = "OVERCLOCK PAD — speed boosted!";
    }
  }
  for (const sh of state.level.shorts) {
    if (!sh.spent && sh.x === p.x && sh.y === p.y) {
      sh.spent = true;
      state.charge = Math.max(0, state.charge - TIMING.shortDrain);
      state.flash = 0.7; sfx.short();
      state.message = "SHORT CIRCUIT! -" + TIMING.shortDrain + " charge — wrong turns cost power";
    }
  }
  if (p.x === state.level.exit.x && p.y === state.level.exit.y) {
    if (state.unlocked) completeLevel();
    else { sfx.bump(); state.message = "Core is dark — collect every charge cell first (" +
      state.cellsGot + "/" + state.level.chargeCells.length + ")"; }
  }
}

function completeLevel() {
  sfx.win();
  state.totalSteps += state.steps; state.totalTime += state.elapsed;
  state.phase = state.levelIndex >= LEVELS.length - 1 ? "gameComplete" : "levelComplete";
  state.message = "DATA CORE REACHED";
}
function nextLevel() {
  if (state.phase === "gameComplete") { state.totalSteps = 0; state.totalTime = 0; startLevel(0); }
  else if (state.phase === "levelComplete") startLevel(state.levelIndex + 1);
}

const input = createInput(board, {
  onDirection(dir) { unlockAudio(); state.queue = []; tryStep(dir, performance.now()); },
  onRestart() { if (!state.frozen) startLevel(state.levelIndex); },
  onNext() { nextLevel(); },
  onConfirm() { unlockAudio(); nextLevel(); },
  onCanvasPoint(px, py) {
    unlockAudio();
    if (!geometry || state.phase !== "playing") return;
    const tx = Math.floor((px - geometry.ox) / geometry.cell);
    const ty = Math.floor((py - geometry.oy) / geometry.cell);
    if (tx < 0 || ty < 0 || tx >= state.level.cols || ty >= state.level.rows) return;
    const blocked = new Set(state.level.lasers
      .filter(l => laserIsOn(l, laserNow(performance.now()), TIMING.laserPeriodMs, TIMING.laserOnMs))
      .map(l => key(l.x, l.y)));
    const path = findPath(state.level.cells, state.level.cols, state.level.rows,
      { x: state.player.x, y: state.player.y }, { x: tx, y: ty }, blocked);
    if (path && path.length > 1) { state.queue = path.slice(1); sfx.click();
      state.message = "Routing to clicked trace…"; }
  },
});

function update(dt, nowMs) {
  state.flash = Math.max(0, state.flash - dt * 2.2);
  state.trail = state.trail.filter(t => (t.life -= dt * 2.4) > 0);
  if (state.frozen || state.phase !== "playing") return;
  state.elapsed += dt;
  state.charge = Math.max(0, state.charge - TIMING.chargeDrainPerSec * dt);
  if (state.boost > 0) state.boost -= dt;
  for (const pad of state.level.pads) if (pad.cooldown > 0) pad.cooldown -= dt;
  if (state.charge <= 0) {
    // Flat battery: reboot at the input pin, cells stay banked.
    state.player.x = state.level.start.x; state.player.y = state.level.start.y;
    state.player.px = state.player.x; state.player.py = state.player.y;
    state.moving = null; state.queue = []; state.charge = 45; state.flash = 1;
    sfx.short();
    state.message = "BATTERY FLAT — rebooted at IN pin. Banked cells kept";
    return;
  }
  // Standing in a beam when it fires also zaps.
  if (!state.moving && laserAt(state.player.x, state.player.y, nowMs)) {
    state.charge = Math.max(0, state.charge - TIMING.zapDrain);
    state.flash = 1; state.zaps++; sfx.zap();
    state.player.x = state.level.start.x; state.player.y = state.level.start.y;
    state.player.px = state.player.x; state.player.py = state.player.y;
    state.queue = [];
    state.message = "Caught in the beam — rebooted at IN pin";
    return;
  }
  if (state.moving) {
    const m = state.moving;
    m.t += dt * 1000 / m.dur;
    const k = Math.min(1, m.t), ease = k * k * (3 - 2 * k);
    state.player.px = m.fromX + (m.toX - m.fromX) * ease;
    state.player.py = m.fromY + (m.toY - m.fromY) * ease;
    if (Math.random() < 0.6) state.trail.push(
      { x: state.player.px, y: state.player.py, life: 0.8 });
    if (k >= 1) arrive(nowMs);
  } else if (state.queue.length) {
    const next = state.queue[0];
    const dx = next.x - state.player.x, dy = next.y - state.player.y;
    const dir = DIRS.find(d => d.dx === dx && d.dy === dy);
    if (!dir) state.queue = [];
    else if (tryStep(dir.key, nowMs)) state.queue.shift();
    else if (laserAt(next.x, next.y, nowMs)) { /* wait for cycle */ }
    else state.queue = [];
  } else {
    const held = input.heldDirection();
    if (held) tryStep(held, nowMs);
  }
}

function syncHud() {
  el("hud-level").textContent = "LEVEL " + (state.levelIndex + 1) + "/" + LEVELS.length +
    " · " + state.level.spec.name;
  el("hud-time").textContent = "TIME " + formatTime(state.elapsed);
  el("hud-steps").textContent = "STEPS " + state.steps;
  el("hud-cells").textContent = "CELLS " + state.cellsGot + "/" + state.level.chargeCells.length +
    (state.unlocked ? " · EXIT OPEN" : "");
  el("hud-charge-num").textContent = "CHARGE " + Math.round(state.charge) + "%";
  const bar = el("charge-fill");
  bar.style.width = state.charge + "%";
  bar.style.background = state.charge < 25 ? "#ff3355" : state.charge < 50 ? "#ffb020" : "#37e0ff";
  el("message").textContent = state.message;
  const explored = Math.round(100 * state.visited.size / (state.level.cols * state.level.rows));
  el("map-progress").textContent = "SCHEMATIC " + Math.min(100, explored) + "% MAPPED";
  const overlay = el("overlay");
  if (state.phase === "levelComplete" || state.phase === "gameComplete") {
    overlay.classList.add("show");
    el("overlay-title").textContent = state.phase === "gameComplete"
      ? "🏆 CIRCUIT COMPLETE!" : "⚡ DATA CORE REACHED!";
    el("overlay-stats").textContent = state.phase === "gameComplete"
      ? "All " + LEVELS.length + " boards cleared · Total time " + formatTime(state.totalTime) +
        " · Total steps " + state.totalSteps + " · Zaps " + state.zaps
      : "Level " + (state.levelIndex + 1) + " cleared in " + formatTime(state.elapsed) +
        " · " + state.steps + " steps · Charge left " + Math.round(state.charge) + "%";
    el("overlay-next").textContent = state.phase === "gameComplete"
      ? "Press ENTER to run the circuit again" : "Press ENTER or N for the next board";
  } else overlay.classList.remove("show");
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  update(dt, nowMs);
  geometry = drawBoard(bctx, board, state, state.frozen ? 1200 : nowMs);
  drawMinimap(mctx, minimap, state, state.frozen ? 1200 : nowMs);
  syncHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
