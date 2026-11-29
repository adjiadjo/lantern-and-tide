// shots.js — LANTERN & TIDE: Duel on the Drowned Lighthouse
// Deterministic staged screenshots (?shot=cover|clash|block|ko&seed=N).
// One job: given the live Game object, pose a single frozen frame that the
// renderer draws without advancing. Loaded as a module script BEFORE main.js;
// main.js calls window.__LTShot at boot when ?shot= is present, then renders
// one frame and freezes (no rAF loop). No Math.random anywhere here — every
// jittered value comes from mulberry32(seed). The frozen frame must be
// byte-identical across runs for the same shot + seed, so this file also
// pins game.frame (the stage shimmer / idle-bob clock) and clears every
// transient list before staging.
//
// Contract (both spellings supported — the boot hook's exact call shape is
// still settling, so the wrapper accepts either):
//   setupShot(game, name, seed)            — exported, the real work
//   window.__LTShot(game, name, seed)      — (game, name, seed)
//   window.__LTShot(name, seed)            — game taken from window.__LT.game
// Returns true when a known shot was staged, false otherwise.
//
// Shot staging (step-1 report §5–6, re-themed Concept 1):
//   cover — Round 2, 0:47, BRYN 62 / MIRE 41, Bryn airborne mid Lantern
//           Crash vs Mire's Salt Shot mid-flight, spark burst at contact,
//           range arc + frame-data move chips, Surge ~50 each,
//           "2 HITS · 22 DMG" combo chip (honest: Lantern Jab 6 +
//           Lantern Crash 16).
//   clash — both Surge specials meeting mid-screen, "SURGE CLASH!" banner,
//           white flash wash (game.flash), Surge meters full.
//   block — Mire blocking (shield arc + BLOCK chip, guard ~60%), Bryn in
//           Hammer Sweep recovery crouch, health uneven, footer hidden.
//   ko    — "K.O.!" banner, Mire downed, Bryn victory pose, 2–0,
//           "BRYN WINS" + REMATCH hint, footer hidden.

import { CFG, mulberry32 } from './config.js';
import { MOVES } from './moves.js';
import { Projectile } from './combat.js';

const GOLD = '#D9A441';
const GOLD_LIGHT = '#FFD166';
const TEAL = '#2EC4B6';
const FOAM = '#A8E6CF';

// Move-frame helpers: an "active-frame value" for a move def — the FIRST
// active frame (startup). Matters for shot/shotSurge: their active window
// is a single frame [startup, startup+1), so startup+1 would already be
// recovery and the firing pose / move chip would be lost.
const activeFrame = (move) => (move.startup || 0);
// Recovery-frame value a few frames into recovery (pose reads as recovery).
const recoveryFrame = (move) => (move.startup || 0) + (move.active || 0) + 6;

function resetFighter(f, opts) {
  f.x = opts.x;
  f.y = opts.y != null ? opts.y : CFG.GROUND_Y;
  f.vx = 0;
  f.vy = 0;
  f.facing = opts.facing;
  f.hp = opts.hp != null ? opts.hp : f.maxHp;
  f.guard = opts.guard != null ? opts.guard : f.maxGuard;
  f.surge = opts.surge != null ? opts.surge : 0;
  f.wins = opts.wins != null ? opts.wins : 0;
  f.state = opts.state || 'idle';
  f.stateT = 0;
  f.move = opts.move || null;
  f.moveT = opts.moveT || 0;
  f.blocking = !!opts.blocking;
  f.onGround = opts.onGround !== false;
  f.flashT = 0;
  f.hitStun = 0;
  f.launched = false;
}

// Deterministic heavy hit-spark, built by hand instead of calling
// particles.burst(): burst() draws its jitter from Math.random, which would
// make the same shot differ run to run. Same visual recipe (8 rays, white
// core, chips/dots, expanding ring), all jitter from the seeded RNG.
function deterministicBurst(game, x, y, color, rng) {
  const parts = game.particles.parts;
  const isGold = color === GOLD || color === GOLD_LIGHT;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    parts.push({
      x, y, vx: 0, vy: 0,
      life: 13, maxLife: 13, color,
      size: 3, kind: 'ray', angle: a, len: (50 + rng() * 20) * 1.5,
    });
  }
  parts.push({
    x, y, vx: 0, vy: 0, life: 10, maxLife: 10, color: '#FFFFFF',
    size: 39, kind: 'core',
  });
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const sp = 2 + rng() * 4.5;
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
      life: 21 + rng() * 15, maxLife: 36,
      color: isGold && rng() < 0.6 ? GOLD_LIGHT : (rng() < 0.7 ? color : FOAM),
      size: 2 + rng() * 2, kind: isGold ? 'chip' : 'dot',
    });
  }
  game.particles.rings.push({ x, y, r: 20, maxR: 90, life: 14, maxLife: 14 });
}

function stageCover(game, seed) {
  const rng = mulberry32(seed * 101 + 7);
  const [bryn, mire] = game.fighters;
  game.state = 'fight';
  game.round = 2;
  game.timer = 2820; // 0:47 on the HUD timer
  game.hideFooter = false;
  // Honest staged combo: Lantern Jab 6 + Lantern Crash 16 = 22 total damage.
  game.combo = { who: 'p1', count: 2, t: 999, damage: 22 };
  resetFighter(bryn, {
    x: 560, y: CFG.GROUND_Y - 110, facing: 1, hp: 62, surge: 50, wins: 1,
    state: 'attack', move: MOVES.bryn.slam, moveT: activeFrame(MOVES.bryn.slam),
    onGround: false,
  });
  resetFighter(mire, {
    x: 800, facing: -1, hp: 41, surge: 50, wins: 0,
    state: 'attack', move: MOVES.mire.shot, moveT: activeFrame(MOVES.mire.shot),
  });
  // Salt Shot mid-flight between the fighters (spawn height: chest, 0.6*h).
  const proj = new Projectile(670, CFG.GROUND_Y - 180, -9, mire, 8, TEAL);
  proj.move = MOVES.mire.shot;
  game.projectiles = [proj];
  // P0-2: the burst was at (630,415) — ON Bryn's torso, swallowing it, with
  // the "-16" sitting on the white core in thin type. Now the burst sits at
  // the weapon's striking edge (700,410): in the gap between the fighters,
  // clear of Bryn's torso (right edge ~620), on the hammer's path down to
  // the water projectile. The damage number is offset up-left of the burst
  // (text lands ~(690,310)), clear of the white core, the hammer head, and
  // Mire's face, with the thicker outline from particles.js.
  deterministicBurst(game, 700, 410, GOLD_LIGHT, rng);
  game.particles.damage(670, 330, '-16');
  return true;
}

function stageClash(game, seed) {
  const rng = mulberry32(seed * 103 + 11);
  const [bryn, mire] = game.fighters;
  game.state = 'fight';
  game.round = 2;
  game.timer = 1920; // P1: varied timer — 0:32 (cover 0:47, block 0:21)
  game.hideFooter = false;
  game.combo = null;
  game.flash = 3; // white flash wash (rendered by the flash overlay).
  // The overlay maps flash to alpha min(0.6, flash*0.06): 3 gives a 0.18
  // wash — just a hint. The BRIGHT WHITE FLASH is the dual burst + ring
  // at the contact point below, NOT the overlay: flash 6 grey-washed the
  // whole frame (the old "grey desaturation" read) while the fighters
  // stayed dark. (Combat's own max is 8, i.e. 0.48.)
  game.banners = [{ main: 'SURGE CLASH!', sub: '', t: 0, dur: 999 }];
  // P0-3: fighters spaced apart (was 540/740, gap 200) so BOTH are visible
  // mid-special, and Bryn lowered (y was GROUND_Y - 90) so his raised
  // hammer/helmet clears the smaller, higher banner (chip top y 120).
  resetFighter(bryn, {
    x: 500, y: CFG.GROUND_Y - 20, facing: 1, hp: 70, surge: 100, wins: 1,
    state: 'attack', move: MOVES.bryn.slamSurge, moveT: activeFrame(MOVES.bryn.slamSurge),
    onGround: false,
  });
  resetFighter(mire, {
    x: 790, facing: -1, hp: 55, surge: 100, wins: 0,
    state: 'attack', move: MOVES.mire.shotSurge, moveT: activeFrame(MOVES.mire.shotSurge),
  });
  // P0-3: the two Surge specials meeting — GOLD + TEAL bursts overlapping
  // at one shared point, so their white cores merge into a single BRIGHT
  // WHITE FLASH at the contact point (not a grey full-frame wash), plus a
  // wide white flash ring. Chosen over raising the overlay further, which
  // would wash out the fighters.
  deterministicBurst(game, 630, 445, GOLD_LIGHT, rng);
  deterministicBurst(game, 660, 435, TEAL, rng);
  game.particles.rings.push({ x: 645, y: 440, r: 20, maxR: 150, life: 14, maxLife: 14 });
  return true;
}

function stageBlock(game, seed) {
  void seed;
  const [bryn, mire] = game.fighters;
  game.state = 'fight';
  game.round = 2;
  game.timer = 1260; // P1: varied timer — 0:21 (cover 0:47, clash 0:32)
  game.hideFooter = true;
  game.combo = null;
  // V1-polish: the recovery crouch read as a beetle/lantern blob — the
  // hammer sat low against the shield arc and Mire's guard. Bryn is
  // lifted 24px out of the crouch (rising back up in recovery, feet just
  // off the ground) and shifted 35px left, so the gold hammer head + handle
  // clear the blue arc and read against the dark stage. Same move
  // (Hammer Sweep, recovery frame), same meaning: Mire blocking, Bryn in
  // recovery. Pose itself is unchanged (sprites.js draws the same crouch
  // for every recovery frame) — only the staging x/y moved.
  resetFighter(bryn, {
    x: 505, y: CFG.GROUND_Y - 24, facing: 1, hp: 74, surge: 40, wins: 1,
    state: 'attack', move: MOVES.bryn.sweep, moveT: recoveryFrame(MOVES.bryn.sweep),
  });
  resetFighter(mire, {
    x: 800, facing: -1, hp: 58, guard: 60, surge: 35, wins: 0,
    state: 'block', blocking: true,
  });
  // P0-4: the shield was called at Mire's centre (800, 475) — the arc sat
  // on her body and the BLOCK chip landed on her face. Now anchored IN
  // FRONT of her (690, 490), between the fighters, so the arc belongs to
  // her guard and the chip (drawn above the arc by particles.js) clears
  // her face.
  game.particles.shield(mire.x - 110, mire.y - mire.h * 0.5);
  return true;
}

function stageKo(game, seed) {
  void seed;
  const [bryn, mire] = game.fighters;
  // NOTE on state: 'win' renders the win screen — "BRYN WINS", the 2 — 0
  // score line, PRESS R FOR REMATCH and the REMATCH / MENU buttons — with
  // Bryn in victory pose and Mire downed. The K.O.! banner below is set
  // as staged, but drawWin does not draw HUD banners; it only appears if
  // the boot patch renders banners in the win state. If the patch instead
  // freezes in 'ko', the banner + pips render but the win line does not.
  game.state = 'win';
  game.round = 2;
  game.timer = 2820;
  game.hideFooter = true;
  game.combo = null;
  game.banners = [{ main: 'K.O.!', sub: '', t: 0, dur: 999 }];
  game.winner = bryn;
  // P0-5: Bryn was at x 520 — his legs fell under the REMATCH button
  // (330-610, 520-580). Now at x 220: clear of both buttons, clear of the
  // K.O.! banner (x 490-790), clear of the lighthouse (tower ends x 114).
  // Mire stays at 820: her downed body (y 600-658) clears the MENU button
  // (bottom 580), and the dizzy stars are gone (sprites.js).
  resetFighter(bryn, {
    x: 220, facing: 1, hp: 45, surge: 100, wins: 2,
    state: 'win',
  });
  resetFighter(mire, {
    x: 820, facing: -1, hp: 0, guard: 30, surge: 20, wins: 0,
    state: 'down',
  });
  return true;
}

const STAGERS = { cover: stageCover, clash: stageClash, block: stageBlock, ko: stageKo };

/** Pose one deterministic frozen frame for `name` ('cover'|'clash'|'block'|'ko'). */
export function setupShot(game, name, seed) {
  if (!game || !game.fighters || game.fighters.length < 2) return false;
  const shot = STAGERS[String(name || '').toLowerCase()];
  if (!shot) return false;
  const n = (Number.isFinite(seed) ? seed : parseInt(seed, 10)) || 1;

  // Clear every transient list so the staged frame is exactly what's posed.
  game.projectiles = [];
  game.banners = [];
  game.hitstop = 0;
  game.shake = 0;
  game.flash = 0;
  game.slowmo = 0;
  game.winner = null;
  game.combo = null;
  game.hideFooter = false;
  game.frame = 0; // pin the stage-shimmer / idle-bob clock
  game.seed = n;
  if (game.particles) {
    game.particles.parts = [];
    game.particles.texts = [];
    game.particles.shields = [];
    game.particles.rings = [];
  }
  return shot(game, n);
}

// Boot hook (see header): accepts (game, name, seed) or (name, seed)
// with the game taken from window.__LT.game (main.js's stub calls the
// second spelling).
function resolveShotArgs(a, b, c) {
  if (a && typeof a === 'object' && Array.isArray(a.fighters)) return [a, b, c];
  const g =
    typeof window !== 'undefined' && window.__LT && window.__LT.game
      ? window.__LT.game
      : null;
  return [g, a, b];
}

if (typeof window !== 'undefined') {
  window.__LTShot = function (a, b, c) {
    const [game, name, seed] = resolveShotArgs(a, b, c);
    if (!game) return false;
    return setupShot(game, name, seed);
  };
}
