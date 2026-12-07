// input.js — keyboard + mouse state for Harbor Cup 5s.
// One object owns the keys, the mouse position and the clicks the game
// consumes each frame; world.js never touches the DOM directly.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    moveX: 0, // -1..1 from keys
    moveY: 0,
    sprint: false,
    passPressed: false, // set on keydown / click, consumed by main.js
    shootPressed: false,
    clickX: 0,
    clickY: 0,
    clicked: false, // a mouse click waiting to be consumed
    anyKeyPressed: false,
    mouseX: 0,
    mouseY: 0,
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  function updateMove() {
    input.moveX = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    input.moveY = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    const len = Math.hypot(input.moveX, input.moveY);
    if (len > 1) { input.moveX /= len; input.moveY /= len; }
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    input.anyKeyPressed = true;
    if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add(e.code);
    if ((e.code === 'KeyX' || e.code === 'Space') && !e.repeat) input.passPressed = true;
    if ((e.code === 'KeyC' || e.code === 'KeyZ') && !e.repeat) input.shootPressed = true;
    if (e.code === 'Enter' && !e.repeat) input.anyKeyPressed = true;
    updateMove();
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete(e.code);
    updateMove();
  });

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPoint(e);
    input.mouseX = p.x; input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPoint(e);
    input.mouseX = p.x; input.mouseY = p.y;
    input.clickX = p.x; input.clickY = p.y;
    input.clicked = true;
    input.anyKeyPressed = true;
  });

  input.consumePass = () => { const v = input.passPressed; input.passPressed = false; return v; };
  input.consumeShoot = () => { const v = input.shootPressed; input.shootPressed = false; return v; };
  input.consumeClick = () => { const v = input.clicked; input.clicked = false; return v; };
  input.consumeAnyKey = () => { const v = input.anyKeyPressed; input.anyKeyPressed = false; return v; };
  return input;
}
