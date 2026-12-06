// Keyboard and mouse for EMBER BELT. One object, read every frame by the
// loop: held keys as a thrust vector, edge-triggered actions, and the mouse
// position in logical view coordinates (the renderer owns the scale).
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    // Mouse in logical (1280x800) view coordinates; null until it moves.
    mouse: { x: 0, y: 0, inside: false },
    clicked: null, // {x, y} of the last click, consumed by the loop
    pressed: new Set(), // keys pressed since the last frame, consumed by the loop
    paused: false,
    muted: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'survey',
    KeyF: 'autopilot',
    KeyM: 'mute',
    KeyP: 'pause',
    Escape: 'pause',
    KeyR: 'restart',
    Enter: 'confirm',
    Space: 'confirm',
  };

  function codeOf(event) {
    return KEYMAP[event.code] ?? null;
  }

  window.addEventListener('keydown', (event) => {
    const action = codeOf(event);
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'survey'].includes(action)) event.preventDefault();
    if (!event.repeat) input.pressed.add(action);
    keys.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = codeOf(event);
    if (action) keys.delete(action);
  });
  window.addEventListener('blur', () => keys.clear());

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 800,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.inside = true;
  });
  canvas.addEventListener('click', (event) => {
    input.clicked = toLogical(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

/** Thrust vector from the held keys, each axis in [-1, 1]. */
export function thrustVector(input) {
  const x = (input.keys.has('right') ? 1 : 0) - (input.keys.has('left') ? 1 : 0);
  const y = (input.keys.has('down') ? 1 : 0) - (input.keys.has('up') ? 1 : 0);
  return { x, y };
}

/** Take and clear the edge-triggered presses since the last frame. */
export function takePresses(input) {
  const out = input.pressed;
  input.pressed = new Set();
  return out;
}

/** Take and clear the last click, if any. */
export function takeClick(input) {
  const out = input.clicked;
  input.clicked = null;
  return out;
}
