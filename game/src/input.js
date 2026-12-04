// Keyboard and mouse, read once a frame. Keys are tracked by physical code so the layout's
// letters do not move the ship; presses are edges that the current screen consumes, and the
// pointer is projected from window pixels into the 1280x720 stage by the renderer.

const VIEW_CENTER = { x: 640, y: 360 };

export function createInput(canvas) {
  const down = new Set();
  let pressed = new Set();
  let framePressed = new Set();
  const released = new Set();
  let frameReleased = new Set();
  let rightPending = false;
  let frameRight = false;
  const clicks = [];
  const pointer = { x: VIEW_CENTER.x, y: VIEW_CENTER.y, inside: false, held: false };
  let project = (x, y) => ({ x, y });
  let firstGesture = null;
  let pressedAt = 0;
  let pressedX = 0;
  let pressedY = 0;

  const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

  function keyDown(event) {
    if (BLOCK.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    down.add(event.code);
    pressed.add(event.code);
    if (firstGesture) {
      firstGesture();
      firstGesture = null;
    }
  }

  function keyUp(event) {
    down.delete(event.code);
    released.add(event.code);
  }

  function pointerPoint(event) {
    const point = project(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.inside = point.x >= 0 && point.y >= 0 && point.x <= 1280 && point.y <= 720;
    return point;
  }

  function pointerDown(event) {
    pointerPoint(event);
    pointer.inside = true;
    if (event.button === 0) {
      pointer.held = true;
      pressedAt = performance.now();
      pressedX = pointer.x;
      pressedY = pointer.y;
      pressed.add('Mouse0');
    } else if (event.button === 2) {
      rightPending = true;
      pressed.add('Mouse2');
    }
    if (firstGesture) {
      firstGesture();
      firstGesture = null;
    }
  }

  function pointerUp(event) {
    if (event.button === 0) {
      // A short press that did not travel is a click; a long press is the scan trigger and is not.
      const short = performance.now() - pressedAt < 260;
      const still = Math.hypot(pointer.x - pressedX, pointer.y - pressedY) < 8;
      if (short && still) clicks.push({ x: pointer.x, y: pointer.y, button: 0 });
      pointer.held = false;
      released.add('Mouse0');
    }
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => {
    down.clear();
    pointer.held = false;
  });
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointermove', (event) => {
    pointerPoint(event);
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    pointer,
    isDown: (code) => down.has(code),
    /** Snapshot the presses at the start of a frame: an event that lands while the frame is being
     *  drawn waits for the next one instead of being cleared unseen. */
    beginFrame: () => {
      framePressed = pressed;
      pressed = new Set();
      frameReleased = released;
      released.clear();
      frameRight = rightPending;
      rightPending = false;
    },
    wasPressed: (code) => framePressed.has(code),
    wasReleased: (code) => frameReleased.has(code),
    wasRightPressed: () => frameRight,
    /** True when a keyboard scancode or the left mouse button is held: the scan trigger. */
    scanHeld: () => down.has('Space') || pointer.held,
    takeClick: () => clicks.shift() ?? null,
    clearClick: () => clicks.splice(0, clicks.length),
    takesPointer: () => pointer.held,
    setProjector: (fn) => {
      project = fn;
    },
    /** Audio starts on the first real gesture; every caller can subscribe cheaply. */
    onFirstGesture: (fn) => {
      firstGesture = fn;
      if (down.size > 0 || pointer.held) {
        firstGesture = null;
        fn();
      }
    },
  };
}
