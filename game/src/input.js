// Keyboard, mouse and pointer lock. WASD and arrows walk, space jumps, shift sprints, the mouse
// turns the head, left button mines (held), right button builds (held), 1 to 5 and the wheel pick a
// block. One-shot presses (start, pause, restart, mute) are queued as bit flags and taken once by
// the loop.

export const ACTION_RESTART = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const held = new Set();
  const mouse = { mine: false, build: false };
  let actions = 0;
  let slot = -1;
  let lookX = 0;
  let lookY = 0;
  let locked = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (/^Digit[1-9]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) event.preventDefault();
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.mine = false;
    mouse.build = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (!locked) return;
    if (event.button === 0) mouse.mine = true;
    if (event.button === 2) mouse.build = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.mine = false;
    if (event.button === 2) mouse.build = false;
  });
  window.addEventListener('pointermove', (event) => {
    if (!locked) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  });
  canvas.addEventListener('wheel', (event) => {
    if (!locked) return;
    event.preventDefault();
    slot = (slot + (event.deltaY > 0 ? 1 : -1) + 8) % 5;
  }, { passive: false });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      mouse.mine = false;
      mouse.build = false;
      held.clear();
    }
  });

  return {
    get locked() {
      return locked;
    },
    requestLock() {
      if (!locked && canvas.requestPointerLock) {
        const result = canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      }
    },
    releaseLock() {
      if (document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
    },
    forward() {
      return (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    },
    strafe() {
      return (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    },
    jump() {
      return held.has('Space');
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    mine() {
      return mouse.mine;
    },
    build() {
      return mouse.build;
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeLook() {
      const look = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return look;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
