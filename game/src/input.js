// input.js — keyboard (P1/P2, e.code) + mouse for menus.
// One job: raw input state. No gameplay, no combat decisions.
// - isDown(code): held right now.
// - justPressed(code): true once, until endFrame().
// - 6-frame input buffer per player for attack inputs.
// - wasPressedRecently(player, ms): lets main.js tell whether P2 is
//   human-controlled (CPU dummy fallback only when P2 is idle).

import { KEYS, CFG } from './config.js';

const P1_CODES = new Set(Object.values(KEYS.p1));
const P2_CODES = new Set(Object.values(KEYS.p2));

export class Input {
  // Pass the canvas so menu clicks map to canvas pixels; defaults to window.
  constructor(canvas = null) {
    this.down = new Set();
    this.pressed = new Set();
    this.buffer = { p1: [], p2: [] };
    // Timestamp (performance.now) of the last keydown per player.
    this.lastPress = { p1: 0, p2: 0 };
    // Mouse click for menus: position in canvas pixels + one-frame flag.
    this.clickX = 0;
    this.clickY = 0;
    this.clicked = false;
    this._canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (P1_CODES.has(e.code)) this.lastPress.p1 = now;
      if (P2_CODES.has(e.code)) this.lastPress.p2 = now;
      // Stop arrows/space scrolling the page while fighting.
      if (
        e.code.startsWith('Arrow') ||
        e.code === 'Space' ||
        e.code === 'Slash'
      ) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.down.clear();
    });

    const target = canvas || window;
    target.addEventListener('mousedown', (e) => {
      const rect = canvas
        ? canvas.getBoundingClientRect()
        : { left: 0, top: 0, width: CFG.W, height: CFG.H };
      const scaleX = CFG.W / (rect.width || CFG.W);
      const scaleY = CFG.H / (rect.height || CFG.H);
      this.clickX = (e.clientX - rect.left) * scaleX;
      this.clickY = (e.clientY - rect.top) * scaleY;
      this.clicked = true;
    });
  }

  isDown(code) {
    return this.down.has(code);
  }

  justPressed(code) {
    return this.pressed.has(code);
  }

  // True if any key belonging to `player` ('p1' | 'p2') was pressed
  // within the last `ms` milliseconds. Used for the P2 CPU fallback.
  wasPressedRecently(player, ms) {
    const now =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    return now - this.lastPress[player] < ms;
  }

  // Push an action ('light' | 'heavy' | 'special' | 'launcher') into the
  // player's buffer. Buffer holds at most BUFFER_FRAMES frames of age.
  pushBuffer(player, action) {
    const buf = this.buffer[player];
    if (!buf) return;
    if (buf.length === 0 || buf[buf.length - 1].action !== action) {
      buf.push({ action, age: 0 });
    }
  }

  // Pop the oldest buffered action, or null if the buffer is empty.
  popBuffer(player) {
    const buf = this.buffer[player];
    if (!buf || buf.length === 0) return null;
    return buf.shift().action;
  }

  // End of frame: clear just-pressed + click flags, age out old buffer
  // entries. Call once per tick, after all input has been consumed.
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
    for (const player of ['p1', 'p2']) {
      const buf = this.buffer[player];
      for (const entry of buf) entry.age += 1;
      while (buf.length > 0 && buf[0].age > CFG.BUFFER_FRAMES) buf.shift();
    }
  }
}
