// Keyboard (WASD + arrows) and mouse click-to-move input.
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
};
export function createInput(canvas, handlers) {
  const held = new Set();
  let lastDir = null;
  window.addEventListener("keydown", e => {
    const dir = KEYMAP[e.code];
    if (dir) { e.preventDefault(); held.add(dir); lastDir = dir; handlers.onDirection(dir); }
    if (e.code === "KeyR") handlers.onRestart();
    if (e.code === "KeyN") handlers.onNext();
    if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); handlers.onConfirm(); }
  });
  window.addEventListener("keyup", e => {
    const dir = KEYMAP[e.code];
    if (dir) { held.delete(dir); if (lastDir === dir) lastDir = [...held].pop() || null; }
  });
  canvas.addEventListener("pointerdown", e => {
    const rect = canvas.getBoundingClientRect();
    handlers.onCanvasPoint(
      (e.clientX - rect.left) * canvas.width / rect.width,
      (e.clientY - rect.top) * canvas.height / rect.height);
  });
  return { heldDirection: () => lastDir, clear() { held.clear(); lastDir = null; } };
}
