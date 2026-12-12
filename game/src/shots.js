// Screenshot staging: ?shot=cover|tool|finish&seed=N poses a real mid-run
// state (player part-way along the solution, schematic half-filled) so the
// cover shows maze + player + EXIT + minimap + HUD in one glance.
import { key, findPath } from "./world.js";

export function parseShot(search) {
  const q = new URLSearchParams(search);
  return { shot: q.get("shot") || "", seed: Number(q.get("seed") || 7) };
}

function walkAlong(state, path, fraction) {
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i <= upto && i < path.length; i++) {
    const p = path[i];
    state.visited.add(key(p.x, p.y));
    // Reveal a small radius around the travelled route, like a real run.
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if (Math.abs(dx) + Math.abs(dy) <= 1) state.visited.add(key(p.x + dx, p.y + dy));
    for (const c of state.level.chargeCells)
      if (!c.taken && c.x === p.x && c.y === p.y) { c.taken = true; state.cellsGot++; }
  }
  const pos = path[Math.min(upto, path.length - 1)];
  state.player.x = pos.x; state.player.y = pos.y;
  state.player.px = pos.x; state.player.py = pos.y;
  const nxt = path[Math.min(upto + 1, path.length - 1)];
  state.player.face = { x: Math.sign(nxt.x - pos.x) || 1, y: Math.sign(nxt.y - pos.y) };
  return pos;
}

export function stageShot(state, shot, startLevel) {
  if (shot === "cover") {
    startLevel(1); // TRACE ROUTER: bigger board, lasers and pads in play
    const path = state.level.solution;
    walkAlong(state, path, 0.46);
    // Guarantee visible progress: two cells banked, core still locked.
    let banked = state.cellsGot;
    for (const c of state.level.chargeCells)
      if (!c.taken && banked < 2) { c.taken = true; banked++; }
    state.cellsGot = banked;
    state.unlocked = state.cellsGot >= state.level.chargeCells.length;
    state.steps = 87; state.elapsed = 83; state.charge = 68;
    state.message = "Collect charge cells to power the DATA CORE exit";
    state.frozen = true;
  } else if (shot === "tool") {
    startLevel(2);
    const laser = state.level.lasers[0];
    const path = findPath(state.level.cells, state.level.cols, state.level.rows,
      state.level.start, laser) || state.level.solution;
    walkAlong(state, path, 0.82);
    // Stand one cell before the gate with the beam firing.
    const before = path[Math.max(0, path.length - 2)];
    state.player.x = before.x; state.player.y = before.y;
    state.player.px = before.x; state.player.py = before.y;
    state.player.face = { x: Math.sign(laser.x - before.x), y: Math.sign(laser.y - before.y) };
    state.laserClockOffset = -laser.phase * 2600 - 800; // beam ON at frozen t=1200
    state.steps = 54; state.elapsed = 47; state.charge = 74;
    if (state.cellsGot < 2) { state.level.chargeCells[0].taken = true; state.cellsGot = 2; }
    state.message = "LASER GATE ACTIVE — wait for the cycle, then slip through";
    state.frozen = true;
  } else if (shot === "finish") {
    startLevel(1);
    const path = state.level.solution;
    walkAlong(state, path, 1);
    for (const c of state.level.chargeCells) c.taken = true;
    state.cellsGot = state.level.chargeCells.length;
    state.unlocked = true;
    state.player.x = state.level.exit.x; state.player.y = state.level.exit.y;
    state.player.px = state.level.exit.x; state.player.py = state.level.exit.y;
    state.steps = 132; state.elapsed = 118; state.charge = 81;
    state.phase = "levelComplete";
    state.message = "DATA CORE REACHED";
    state.frozen = true;
  }
}
