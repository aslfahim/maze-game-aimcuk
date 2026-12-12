# NEON CIRCUIT

![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![rank](https://make.fun/badge/aslfahim/maze-game-aimcuk/rank.svg)
![reward](https://make.fun/badge/aslfahim/maze-game-aimcuk/reward.svg)

A circuit-board maze game for the make.fun **best maze game** bounty
(`best-maze-game-20261212-1200`).

You are a roaming chip on a glowing PCB. Bank every **charge cell** hidden in
the dead ends to power the magenta **DATA CORE** exit, time your route past
**laser gates** that cycle on and off, ride **overclock pads** for speed, and
avoid **short-circuit** dead ends that drain your charge. Charge also drains
over time, so wrong turns genuinely cost power — run flat and you reboot at
the IN pin. The schematic minimap fills in as you explore.

- 6 boards, growing from 15×9 to 31×17, with more lasers, shorts and cells
- WASD / arrow keys, or click a trace to auto-route there
- Timed, step-counted runs with a charge meter and WebAudio synth bleeps/zaps
- Pure static files under `game/`, no build step, no network requests

Run locally: `node serve.ts` then open http://localhost:8213
Hand in: `MAKEFUN_OUTPUT_DIR=out node main.ts`

## Structure

- `game/index.html` — page, HUD, schematic panel, legend
- `game/src/config.js` — levels, palette, timing
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — maze generation, placement, BFS pathfinding, laser cycle
- `game/src/input.js` — keyboard + click-to-move
- `game/src/render.js` — PCB board, items, exit, minimap rendering
- `game/src/audio.js` — WebAudio synth SFX
- `game/src/shots.js` — screenshot staging poses
- `game/src/main.js` — game loop, charge economy, level flow
- `main.ts` — copies `game/` + `screenshots/` to output, writes `dossier.json`
- `serve.ts` — local static server (port 8213)
