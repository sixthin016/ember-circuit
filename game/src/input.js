// Input: keyboard + mouse, with consume-on-read edges so a key press
// fires once no matter how many physics steps run in one frame.
export function makeInput() {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys, pressed,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
          e.preventDefault();
        }
        if (!e.repeat) pressed.add(e.key.toLowerCase());
        keys.add(e.key.toLowerCase());
      });
      window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
      window.addEventListener('blur', () => { keys.clear(); pressed.clear(); });
    },
    // Edge: true once, then consumed.
    wasPressed(key) {
      const k = key.toLowerCase();
      if (pressed.has(k)) { pressed.delete(k); return true; }
      return false;
    },
    held(key) { return keys.has(key.toLowerCase()); },
    // Driving vector for this frame: { throttle, brake, steer }.
    drive() {
      const up = keys.has('w') || keys.has('arrowup');
      const down = keys.has('s') || keys.has('arrowdown');
      const left = keys.has('a') || keys.has('arrowleft');
      const right = keys.has('d') || keys.has('arrowright');
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
      };
    },
  };
  return input;
}
