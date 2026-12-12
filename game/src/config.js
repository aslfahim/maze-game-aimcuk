// NEON CIRCUIT — tuning for the circuit-board maze.
export const LEVELS = [
  { name: "BOOT SECTOR", cols: 15, rows: 9, cells: 3, lasers: 2, pads: 2, shorts: 3, loops: 4 },
  { name: "TRACE ROUTER", cols: 19, rows: 11, cells: 4, lasers: 3, pads: 2, shorts: 5, loops: 6 },
  { name: "VOLTAGE VAULT", cols: 21, rows: 13, cells: 5, lasers: 4, pads: 3, shorts: 7, loops: 8 },
  { name: "LASER LOOM", cols: 25, rows: 13, cells: 6, lasers: 6, pads: 3, shorts: 9, loops: 10 },
  { name: "OVERCLOCK CORE", cols: 27, rows: 15, cells: 7, lasers: 7, pads: 4, shorts: 11, loops: 12 },
  { name: "DATA CORE PRIME", cols: 31, rows: 17, cells: 8, lasers: 9, pads: 4, shorts: 14, loops: 14 },
];
export const PALETTE = {
  board: "#04140f", boardEdge: "#0a2e22", trace: "#123f2e", traceLit: "#1d7a52",
  wall: "#0e5c3f", wallTop: "#2ee6a8", floor: "#071f16", floorAlt: "#092619",
  player: "#ffe94a", exit: "#ff3df2", cell: "#37e0ff", laser: "#ff3355",
  pad: "#ffb020", short: "#ff7a1a", text: "#d8ffe9", dim: "#7fbfa3",
};
export const TIMING = {
  stepMs: 135, boostMs: 68, laserPeriodMs: 2600, laserOnMs: 1500,
  chargeStart: 62, chargeDrainPerSec: 0.55, cellCharge: 26, shortDrain: 16,
  zapDrain: 12, boostSeconds: 3.2,
};
export const DIRS = [
  { dx: 0, dy: -1, wall: "n", opp: "s", key: "up" },
  { dx: 1, dy: 0, wall: "e", opp: "w", key: "right" },
  { dx: 0, dy: 1, wall: "s", opp: "n", key: "down" },
  { dx: -1, dy: 0, wall: "w", opp: "e", key: "left" },
];
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
