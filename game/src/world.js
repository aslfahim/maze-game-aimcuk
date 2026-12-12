// Maze generation: recursive backtracker + loop knockouts, then placement
// of charge cells, laser gates, overclock pads and short-circuit dead ends.
import { DIRS } from "./config.js";
import { mulberry32, shuffle } from "./random.js";

export function key(x, y) { return x + "," + y; }

export function generateLevel(spec, seed) {
  const rng = mulberry32(seed);
  const { cols, rows } = spec;
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  // Carve a perfect maze.
  const stack = [at(0, rows - 1)]; stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.map(d => ({ d, n: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter(o => o.n && !o.n.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, n } = options[Math.floor(rng() * options.length)];
    cur.walls[d.wall] = false; n.walls[d.opp] = false; n.seen = true; stack.push(n);
  }
  // Knock out a few walls so routes can loop and wrong turns can recover.
  for (let i = 0; i < spec.loops; i++) {
    const c = cells[Math.floor(rng() * cells.length)];
    const d = DIRS[Math.floor(rng() * 4)], n = at(c.x + d.dx, c.y + d.dy);
    if (n) { c.walls[d.wall] = false; n.walls[d.opp] = false; }
  }
  const start = { x: 0, y: rows - 1 }, exit = { x: cols - 1, y: 0 };
  const dist = bfsDistances(cells, cols, rows, start);
  const degree = c => DIRS.filter(d => !c.walls[d.wall]).length;
  const far = cells.filter(c => dist.get(key(c.x, c.y)) > 6
    && !(c.x === exit.x && c.y === exit.y));
  const deadEnds = shuffle(rng, far.filter(c => degree(c) === 1));
  const corridors = shuffle(rng, far.filter(c => degree(c) === 2));
  const open = shuffle(rng, far.filter(c => degree(c) >= 2));
  const used = new Set([key(start.x, start.y), key(exit.x, exit.y)]);
  const take = (pool, n, minGap = 3) => {
    const out = [];
    for (const c of pool) {
      if (out.length >= n) break;
      if (used.has(key(c.x, c.y))) continue;
      if (out.some(o => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < minGap)) continue;
      used.add(key(c.x, c.y)); out.push({ x: c.x, y: c.y });
    }
    return out;
  };
  // Charge cells hide in dead ends: detours are the price of powering the core.
  const chargeCells = take(deadEnds.concat(open), spec.cells, 4)
    .map(p => ({ ...p, taken: false }));
  const lasers = take(corridors.concat(open), spec.lasers, 4)
    .map((p, i) => ({ ...p, phase: (i * 0.37) % 1 }));
  const pads = take(open, spec.pads, 5).map(p => ({ ...p, cooldown: 0 }));
  const shorts = take(deadEnds.concat(corridors), spec.shorts, 3)
    .map(p => ({ ...p, spent: false }));
  // Decorative chips/caps pinned to wall corners, purely visual.
  const decor = [];
  for (let i = 0; i < cols * rows / 7; i++)
    decor.push({ x: Math.floor(rng() * cols), y: Math.floor(rng() * rows),
      kind: rng() < 0.5 ? "chip" : "cap", rot: Math.floor(rng() * 4) });
  return { spec, cols, rows, cells, at, start, exit, chargeCells, lasers,
    pads, shorts, decor, seed, solution: findPath(cells, cols, rows, start, exit) };
}

export function neighbours(cells, cols, rows, x, y) {
  const c = cells[y * cols + x], out = [];
  for (const d of DIRS) {
    if (c.walls[d.wall]) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}
export function bfsDistances(cells, cols, rows, from) {
  const dist = new Map([[key(from.x, from.y), 0]]), queue = [from];
  while (queue.length) {
    const cur = queue.shift(), d0 = dist.get(key(cur.x, cur.y));
    for (const n of neighbours(cells, cols, rows, cur.x, cur.y))
      if (!dist.has(key(n.x, n.y))) { dist.set(key(n.x, n.y), d0 + 1); queue.push(n); }
  }
  return dist;
}
export function findPath(cells, cols, rows, from, to, blocked = new Set()) {
  const prev = new Map([[key(from.x, from.y), null]]), queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of neighbours(cells, cols, rows, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (prev.has(k) || (blocked.has(k) && !(n.x === to.x && n.y === to.y))) continue;
      prev.set(k, cur); queue.push(n);
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = []; let cur = to;
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = prev.get(key(cur.x, cur.y)); }
  return path;
}
export function laserIsOn(laser, nowMs, periodMs, onMs) {
  const t = ((nowMs / periodMs) + laser.phase) % 1;
  return t < onMs / periodMs;
}
export function laserCharge(laser, nowMs, periodMs, onMs) {
  // 0..1 warning ramp in the 500ms before the beam fires.
  const t = (((nowMs + 500) / periodMs) + laser.phase) % 1;
  const onFrac = onMs / periodMs;
  return (!laserIsOn(laser, nowMs, periodMs, onMs) && t < onFrac) ? 1 : 0;
}
