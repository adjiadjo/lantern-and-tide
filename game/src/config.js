// config.js — constants, key maps, palette lock, seeded RNG.
// LANTERN & TIDE: Duel on the Drowned Lighthouse.
// One job: shared constants. No gameplay logic here.

export const CFG = {
  W: 1280,
  H: 720,
  GROUND_Y: 640,
  FPS: 60,
  ROUND_TIME: 60, // seconds per round
  ROUNDS_TO_WIN: 2,
  GRAVITY: 0.9,
  WALK_SPEED: 4.2,
  JUMP_V: 15,
  FIGHTER_W: 110,
  FIGHTER_H: 300,
  HITSTOP_LIGHT: 4,
  HITSTOP_HEAVY: 7,
  // Fighter spawn positions (feet x).
  P1_SPAWN_X: 420,
  P2_SPAWN_X: 860,
  // Input buffer length (frames) — see input.js.
  BUFFER_FRAMES: 6,
  // P2 counts as human-controlled if a P2 key was pressed within this long.
  HUMAN_P2_WINDOW_MS: 3000,
};

// Key maps by e.code (never e.key — avoids layout/ghosting traps).
// P1: A/D move, W jump, S block, F light, G heavy, H special/Surge.
//     S+H together = launcher (Bryn) — the 4th move.
// P2: Arrows move/jump/block, Comma light, Period heavy, Slash special.
//     Down+Slash together = geyser (Mire) — the 4th move.
export const KEYS = {
  p1: {
    left: 'KeyA',
    right: 'KeyD',
    jump: 'KeyW',
    block: 'KeyS',
    light: 'KeyF',
    heavy: 'KeyG',
    special: 'KeyH',
  },
  p2: {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    jump: 'ArrowUp',
    block: 'ArrowDown',
    light: 'Comma',
    heavy: 'Period',
    special: 'Slash',
  },
  menu: {
    start: 'Enter',
    rematch: 'KeyR',
    menu: 'Escape',
    mute: 'KeyM',
  },
};

// Palette lock (step-1 report §5). Stage tones stay darker than fighters.
export const COLORS = {
  BRYN: {
    gold: '#D9A441',
    bright: '#FFD166',
    charcoal: '#2B2B2B',
    trim: '#F4A261',
  },
  MIRE: {
    teal: '#2EC4B6',
    indigo: '#1B2A4A',
    foam: '#A8E6CF',
    deep: '#0F766E',
  },
  STAGE: {
    sky: '#1E2436',
    rock: '#3A3F5C',
    ground: '#232838',
    lantern: '#F4A261',
    sea: '#16213A',
  },
  UI: {
    hpFull: '#7ED957',
    hpLow: '#E5484D',
    guard: '#4CC9F0',
    surge: '#FFD166',
    surgeReady: '#FFB703',
    text: '#F5F1E6',
    dim: '#9AA3B2',
    banner: '#FFD166',
    ko: '#E5484D',
    block: '#4CC9F0',
  },
};

// Menu / win-screen button hit-rects (shared by main.js and hud.js so the
// drawn buttons and the click zones can never drift apart).
export const UI = {
  START_BTN: { x: 490, y: 470, w: 300, h: 64 },
  REMATCH_BTN: { x: 330, y: 520, w: 280, h: 60 },
  MENU_BTN: { x: 670, y: 520, w: 280, h: 60 },
};

// Deterministic seeded RNG (mulberry32). Gameplay must never use
// unseeded Math.random — visuals that need jitter take their seed from here.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
