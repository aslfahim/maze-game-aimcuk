// Canvas rendering: dark PCB, glowing traces, chips, laser gates, the
// pulsing DATA CORE exit, and the schematic minimap that fills as you explore.
import { PALETTE as P, TIMING } from "./config.js";
import { key, laserIsOn, laserCharge } from "./world.js";

export function boardGeometry(canvas, level) {
  const pad = 26;
  const cell = Math.floor(Math.min((canvas.width - pad * 2) / level.cols,
    (canvas.height - pad * 2) / level.rows));
  return { cell, ox: Math.floor((canvas.width - cell * level.cols) / 2),
    oy: Math.floor((canvas.height - cell * level.rows) / 2) };
}
const cx = (g, x) => g.ox + (x + 0.5) * g.cell;
const cy = (g, y) => g.oy + (y + 0.5) * g.cell;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawBoard(ctx, canvas, state, nowMs) {
  const { level, player, visited, unlocked } = state;
  const g = boardGeometry(canvas, level), cell = g.cell;
  ctx.fillStyle = P.board; ctx.fillRect(0, 0, canvas.width, canvas.height);
  // PCB substrate: faint grid dots and silkscreen frame.
  ctx.fillStyle = "rgba(46,230,168,0.10)";
  for (let x = 14; x < canvas.width; x += 28)
    for (let y = 14; y < canvas.height; y += 28) ctx.fillRect(x, y, 2, 2);
  ctx.strokeStyle = P.boardEdge; ctx.lineWidth = 3;
  roundRect(ctx, 8, 8, canvas.width - 16, canvas.height - 16, 14); ctx.stroke();
  // Corridor floors; explored cells glow brighter (your powered traces).
  for (const c of level.cells) {
    const seen = visited.has(key(c.x, c.y));
    ctx.fillStyle = seen ? "#0d3524" : ((c.x + c.y) % 2 ? P.floor : P.floorAlt);
    ctx.fillRect(g.ox + c.x * cell, g.oy + c.y * cell, cell, cell);
  }
  drawDecor(ctx, g, level);
  drawTraces(ctx, g, level, visited);
  drawWalls(ctx, g, level);
  drawItems(ctx, g, state, nowMs);
  drawExit(ctx, g, level, unlocked, nowMs);
  drawStart(ctx, g, level);
  drawLasers(ctx, g, level, nowMs + (state.laserClockOffset || 0));
  drawPlayer(ctx, g, state, nowMs);
  if (state.flash > 0) {
    ctx.fillStyle = "rgba(255,60,80," + (state.flash * 0.35) + ")";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return g;
}

function drawDecor(ctx, g, level) {
  for (const d of level.decor) {
    const x = g.ox + d.x * g.cell, y = g.oy + d.y * g.cell, s = g.cell;
    ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(d.rot * Math.PI / 2);
    if (d.kind === "chip") {
      ctx.fillStyle = "rgba(10,40,30,0.85)";
      roundRect(ctx, -s * 0.3, -s * 0.2, s * 0.6, s * 0.4, 3); ctx.fill();
      ctx.strokeStyle = "rgba(46,230,168,0.35)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "rgba(255,233,74,0.5)";
      for (let i = -2; i <= 2; i++) { ctx.fillRect(i * s * 0.11 - 1, -s * 0.27, 2, s * 0.07);
        ctx.fillRect(i * s * 0.11 - 1, s * 0.2, 2, s * 0.07); }
    } else {
      ctx.fillStyle = "rgba(16,60,44,0.9)";
      ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(55,224,255,0.45)"; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(55,224,255,0.5)"; ctx.fill();
    }
    ctx.restore();
  }
}

function drawTraces(ctx, g, level, visited) {
  ctx.lineCap = "round";
  for (const c of level.cells) {
    const seen = visited.has(key(c.x, c.y));
    ctx.strokeStyle = seen ? "rgba(46,230,168,0.55)" : "rgba(29,122,82,0.30)";
    ctx.lineWidth = Math.max(2, g.cell * 0.09);
    ctx.beginPath();
    if (!c.walls.e) { ctx.moveTo(cx(g, c.x), cy(g, c.y)); ctx.lineTo(cx(g, c.x) + g.cell / 2, cy(g, c.y)); }
    if (!c.walls.s) { ctx.moveTo(cx(g, c.x), cy(g, c.y)); ctx.lineTo(cx(g, c.x), cy(g, c.y) + g.cell / 2); }
    ctx.stroke();
    ctx.fillStyle = seen ? "rgba(255,233,74,0.8)" : "rgba(29,122,82,0.5)";
    ctx.beginPath(); ctx.arc(cx(g, c.x), cy(g, c.y), Math.max(1.6, g.cell * 0.055), 0, Math.PI * 2); ctx.fill();
  }
}

function drawWalls(ctx, g, level) {
  ctx.lineCap = "round";
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? P.wallTop : P.wall;
    ctx.lineWidth = pass ? Math.max(2, g.cell * 0.07) : Math.max(4, g.cell * 0.17);
    ctx.shadowColor = pass ? "rgba(46,230,168,0.8)" : "transparent";
    ctx.shadowBlur = pass ? 7 : 0;
    ctx.beginPath();
    for (const c of level.cells) {
      const x = g.ox + c.x * g.cell, y = g.oy + c.y * g.cell, s = g.cell;
      if (c.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); }
      if (c.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); }
      if (c.x === level.cols - 1 && c.walls.e) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
      if (c.y === level.rows - 1 && c.walls.s) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

function drawItems(ctx, g, state, nowMs) {
  const { level } = state, s = g.cell, pulse = 0.5 + 0.5 * Math.sin(nowMs / 240);
  for (const pad of level.pads) {
    const x = cx(g, pad.x), y = cy(g, pad.y);
    ctx.fillStyle = "rgba(255,176,32,0.22)";
    roundRect(ctx, x - s * 0.38, y - s * 0.38, s * 0.76, s * 0.76, 6); ctx.fill();
    ctx.strokeStyle = P.pad; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = P.pad; ctx.font = "bold " + Math.max(11, s * 0.5) + "px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("»", x, y + 1);
  }
  for (const sh of level.shorts) {
    if (sh.spent) continue;
    const x = cx(g, sh.x), y = cy(g, sh.y);
    ctx.strokeStyle = P.short; ctx.lineWidth = 2.4; ctx.shadowColor = P.short; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.2, y - s * 0.3); ctx.lineTo(x + s * 0.08, y - s * 0.02);
    ctx.lineTo(x - s * 0.1, y - s * 0.02); ctx.lineTo(x + s * 0.2, y + s * 0.3);
    ctx.stroke(); ctx.shadowBlur = 0;
  }
  for (const cellItem of level.chargeCells) {
    if (cellItem.taken) continue;
    const x = cx(g, cellItem.x), y = cy(g, cellItem.y) + Math.sin(nowMs / 300 + cellItem.x) * 2;
    ctx.shadowColor = P.cell; ctx.shadowBlur = 14 + pulse * 10;
    ctx.fillStyle = P.cell;
    roundRect(ctx, x - s * 0.17, y - s * 0.26, s * 0.34, s * 0.52, 5); ctx.fill();
    ctx.fillRect(x - s * 0.07, y - s * 0.36, s * 0.14, s * 0.1);
    ctx.shadowBlur = 0; ctx.fillStyle = "#04303d";
    ctx.font = "bold " + Math.max(10, s * 0.34) + "px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("+", x, y + 1);
  }
}

function drawExit(ctx, g, level, unlocked, nowMs) {
  const x = cx(g, level.exit.x), y = cy(g, level.exit.y), s = g.cell;
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 260);
  ctx.shadowColor = P.exit; ctx.shadowBlur = unlocked ? 22 + pulse * 16 : 8;
  ctx.fillStyle = unlocked ? P.exit : "#5c2456";
  ctx.beginPath(); ctx.arc(x, y, s * (0.34 + pulse * 0.05), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffd7fb"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, s * 0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, s * 0.08, 0, Math.PI * 2); ctx.fill();
  // EXIT label with backing plate so it reads at thumbnail size.
  ctx.font = "bold " + Math.max(13, s * 0.44) + "px system-ui";
  const w = ctx.measureText("EXIT").width + 14;
  ctx.fillStyle = "rgba(40,2,38,0.92)";
  roundRect(ctx, x - w / 2, y - s * 0.98, w, Math.max(19, s * 0.58), 6); ctx.fill();
  ctx.strokeStyle = P.exit; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#ffd7fb"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("EXIT", x, y - s * 0.98 + Math.max(19, s * 0.58) / 2 + 1);
}

function drawStart(ctx, g, level) {
  const x = cx(g, level.start.x), y = cy(g, level.start.y), s = g.cell;
  ctx.strokeStyle = "rgba(216,255,233,0.65)"; ctx.lineWidth = 2;
  roundRect(ctx, x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, 6); ctx.stroke();
  ctx.fillStyle = "rgba(216,255,233,0.8)";
  ctx.font = "bold " + Math.max(9, s * 0.3) + "px system-ui";
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("IN", x, y + s * 0.62);
}

function drawLasers(ctx, g, level, nowMs) {
  const s = g.cell;
  for (const laser of level.lasers) {
    const x = cx(g, laser.x), y = cy(g, laser.y);
    const on = laserIsOn(laser, nowMs, TIMING.laserPeriodMs, TIMING.laserOnMs);
    const warn = laserCharge(laser, nowMs, TIMING.laserPeriodMs, TIMING.laserOnMs);
    // Emitter posts top and bottom.
    ctx.fillStyle = "#3a0d16";
    roundRect(ctx, x - s * 0.16, y - s * 0.5, s * 0.32, s * 0.16, 3); ctx.fill();
    roundRect(ctx, x - s * 0.16, y + s * 0.34, s * 0.32, s * 0.16, 3); ctx.fill();
    ctx.strokeStyle = P.laser; ctx.lineWidth = 1.6;
    roundRect(ctx, x - s * 0.16, y - s * 0.5, s * 0.32, s * 0.16, 3); ctx.stroke();
    roundRect(ctx, x - s * 0.16, y + s * 0.34, s * 0.32, s * 0.16, 3); ctx.stroke();
    if (on) {
      ctx.shadowColor = P.laser; ctx.shadowBlur = 16;
      ctx.strokeStyle = "rgba(255,51,85,0.45)"; ctx.lineWidth = s * 0.3;
      ctx.beginPath(); ctx.moveTo(x, y - s * 0.42); ctx.lineTo(x, y + s * 0.42); ctx.stroke();
      ctx.strokeStyle = "#ffe3ea"; ctx.lineWidth = Math.max(2.5, s * 0.09);
      ctx.beginPath(); ctx.moveTo(x, y - s * 0.42); ctx.lineTo(x, y + s * 0.42); ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (warn) {
      ctx.strokeStyle = "rgba(255,176,32," + (0.4 + 0.4 * Math.sin(nowMs / 60)) + ")";
      ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, y - s * 0.42); ctx.lineTo(x, y + s * 0.42); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawPlayer(ctx, g, state, nowMs) {
  const { player } = state, s = g.cell;
  const x = g.ox + (player.px + 0.5) * s, y = g.oy + (player.py + 0.5) * s;
  // Trail of fading sparks.
  for (const t of state.trail) {
    ctx.fillStyle = "rgba(255,233,74," + (t.life * 0.5) + ")";
    ctx.beginPath(); ctx.arc(g.ox + (t.x + 0.5) * s, g.oy + (t.y + 0.5) * s,
      s * 0.16 * t.life, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowColor = P.player; ctx.shadowBlur = state.boost > 0 ? 26 : 15;
  ctx.fillStyle = P.player;
  roundRect(ctx, x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.6, s * 0.16); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#5a4a00";
  roundRect(ctx, x - s * 0.18, y - s * 0.18, s * 0.36, s * 0.36, 4); ctx.fill();
  // Eyes look toward travel direction.
  const ex = player.face.x * s * 0.07, ey = player.face.y * s * 0.07;
  ctx.fillStyle = "#fff6bf";
  ctx.beginPath(); ctx.arc(x - s * 0.1 + ex, y - s * 0.04 + ey, s * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + s * 0.1 + ex, y - s * 0.04 + ey, s * 0.055, 0, Math.PI * 2); ctx.fill();
  // Pins like a chip package.
  ctx.fillStyle = "#ffe94a";
  for (let i = -1; i <= 1; i++) {
    ctx.fillRect(x + i * s * 0.18 - 1.5, y - s * 0.4, 3, s * 0.1);
    ctx.fillRect(x + i * s * 0.18 - 1.5, y + s * 0.3, 3, s * 0.1);
  }
}

export function drawMinimap(ctx, canvas, state, nowMs) {
  const { level, visited, player, unlocked } = state;
  ctx.fillStyle = "#03100b"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const pad = 12;
  const cell = Math.min((canvas.width - pad * 2) / level.cols,
    (canvas.height - pad * 2) / level.rows);
  const ox = (canvas.width - cell * level.cols) / 2, oy = (canvas.height - cell * level.rows) / 2;
  // Unexplored schematic is dim dots; explored traces light up and stay.
  for (const c of level.cells) {
    const seen = visited.has(key(c.x, c.y));
    ctx.fillStyle = seen ? "rgba(46,230,168,0.85)" : "rgba(29,122,82,0.22)";
    const r = seen ? cell * 0.34 : cell * 0.13;
    ctx.fillRect(ox + (c.x + 0.5) * cell - r / 2, oy + (c.y + 0.5) * cell - r / 2, r, r);
    if (seen) {
      ctx.strokeStyle = "rgba(46,230,168,0.7)"; ctx.lineWidth = Math.max(1.4, cell * 0.16);
      ctx.beginPath();
      if (!c.walls.e && visited.has(key(c.x + 1, c.y))) {
        ctx.moveTo(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell);
        ctx.lineTo(ox + (c.x + 1.5) * cell, oy + (c.y + 0.5) * cell);
      }
      if (!c.walls.s && visited.has(key(c.x, c.y + 1))) {
        ctx.moveTo(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell);
        ctx.lineTo(ox + (c.x + 0.5) * cell, oy + (c.y + 1.5) * cell);
      }
      ctx.stroke();
    }
  }
  for (const item of level.chargeCells) if (!item.taken && visited.has(key(item.x, item.y))) {
    ctx.fillStyle = P.cell;
    ctx.beginPath(); ctx.arc(ox + (item.x + 0.5) * cell, oy + (item.y + 0.5) * cell,
      Math.max(2.4, cell * 0.24), 0, Math.PI * 2); ctx.fill();
  }
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 260);
  ctx.fillStyle = unlocked ? P.exit : "#8a3d84";
  ctx.beginPath(); ctx.arc(ox + (level.exit.x + 0.5) * cell, oy + (level.exit.y + 0.5) * cell,
    Math.max(3.4, cell * (0.3 + pulse * 0.12)), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P.player; ctx.shadowColor = P.player; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(ox + (player.px + 0.5) * cell, oy + (player.py + 0.5) * cell,
    Math.max(3, cell * 0.3), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}
