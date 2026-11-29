// moves.js — LANTERN & TIDE: Duel on the Drowned Lighthouse
// Move tables for BRYN (Lantern Knight) and MIRE (Tidecaller).
// Vanilla ES module, no network, no eval. Deterministic (no RNG here).
//
// ─── CONTROL MAP — LOCKED BY main.js (HUD menu text MUST match exactly) ────
// P1 BRYN:  A/D move · W jump · S block (hold) · F light · G heavy · H special
//   F        = light   → Lantern Jab
//   G        = heavy   → Hammer Sweep (low, knockdown)
//   H        = special → Lantern Crash (leaping overhead, armoured on the way down)
//   S + H    = special while holding Block → Skyward Hammer (launcher, anti-air)
//   H at full Surge meter → Lantern Eruption (unblockable, 20 dmg), meter spent
// P2 MIRE:  ←/→ move · ↑ jump · ↓ block (hold) · , light · . heavy · / special
//   , (comma)  = light   → Tide Flick (LONG whip reach)
//   . (period) = heavy   → Undertow Sweep (low)
//   / (slash)  = special → Salt Shot (full-screen water projectile)
//   ↓ + /      = special while holding Block → Rising Geyser (anti-air launcher)
//   / at full Surge meter → Triple Tide (3 projectiles, 8 dmg each), meter spent
// BLOCK (both): hold the block key (S / ↓) OR hold the direction AWAY from
//   your opponent. main.js sets fighter.blocking from either; combat.js
//   trusts fighter.blocking + facing, and never re-derives it from input.
//   NOTE: the engine has no crouch state, so block stops every height —
//   the "overhead beats crouch-block" nuance from the first draft is cut.
// LAUNCHER RULE (main.js readHumanIntent, already implemented): pressing
//   Special while the block key is held starts the launcher/geyser instead
//   of the special. The 4th move is a separate move id, not a hold-Up variant.
// SURGE RULE (combat.js owns it; main does NOT drain the meter): when a
//   special starts with surge >= maxSurge, combat spends the whole meter,
//   upgrades the move to its Surge version (SURGE_VERSION below) for
//   resolution, and main has already played the surge sound at move start.
//
// ─── MOVE DEF SCHEMA ───────────────────────────────────────────────────────
// { id, name, kind:'light'|'heavy'|'special',
//   startup, active, recovery,   // frames; total = startup+active+recovery
//   reach,                       // horizontal px from attacker's leading edge
//   damage, chip,                // chip = damage through block (chip can't KO)
//   knockback,                   // px/frame shove on clean hit
//   launch, knockdown,           // bool: pops foe airborne / floors foe
//   projectile,                  // bool: spawns a Projectile instead of a melee hitbox
//   armoured,                    // bool: hits don't interrupt this move while active
//   surge,                       // bool: this IS the Surge version (costs full meter)
//   rangeArc,                    // bool: draw the reach arc during active frames
//   // extras (read by combat.js / sprites.js):
//   total, height:'mid'|'low'|'overhead', guardDamage, hitstop,
//   surgeGain, vReach, leap, unblockable, projectileCount, projectileSpeed }
//
// Frame data is tuned so the match-up reads in stills: Bryn slow / hard /
// short; Mire fast / light / very long. All timings are in 60fps frames.

export const SURGE_COST = 100; // full meter; a Surge special spends all of it

export const CONTROLS = {
  p1: {
    fighter: 'BRYN — Lantern Knight',
    move: 'A / D', jump: 'W', block: 'S or hold Away',
    light: 'F — Lantern Jab',
    heavy: 'G — Hammer Sweep',
    launcher: 'S+H — Skyward Hammer (launcher)',
    special: 'H — Lantern Crash (Surge: Lantern Eruption)',
  },
  p2: {
    fighter: 'MIRE — Tidecaller',
    move: '← / →', jump: '↑', block: '↓ or hold Away',
    light: ', — Tide Flick',
    heavy: '. — Undertow Sweep',
    launcher: '↓+/ — Rising Geyser (launcher)',
    special: '/ — Salt Shot (Surge: Triple Tide)',
  },
};

// Exact lines for the menu / HUD. HUD should render these verbatim.
export const MENU_LINES = [
  'P1 BRYN — A/D move · W jump · S block · F jab · G sweep · S+H launcher · H special',
  'P2 MIRE — ←/→ move · ↑ jump · ↓ block · , flick · . sweep · ↓+/ geyser · / special',
  'BLOCK: hold S / ↓, or hold AWAY from your foe',
  'SURGE: a full meter turns your special into Lantern Eruption / Triple Tide',
];

export const MOVES = {
  bryn: {
    jab: {
      id: 'jab', name: 'Lantern Jab', kind: 'light',
      startup: 6, active: 3, recovery: 8, total: 17,
      reach: 70, damage: 6, chip: 1, knockback: 4,
      launch: false, knockdown: false, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'mid', guardDamage: 5, hitstop: 4, surgeGain: 12,
    },
    sweep: {
      id: 'sweep', name: 'Hammer Sweep', kind: 'heavy',
      startup: 12, active: 4, recovery: 18, total: 34,
      reach: 110, damage: 10, chip: 2, knockback: 8,
      launch: false, knockdown: true, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'low', guardDamage: 25, hitstop: 7, surgeGain: 18,
    },
    launcher: {
      id: 'launcher', name: 'Skyward Hammer', kind: 'heavy',
      startup: 14, active: 4, recovery: 22, total: 40,
      reach: 60, damage: 12, chip: 2, knockback: 6,
      launch: true, knockdown: false, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'mid', guardDamage: 25, hitstop: 7, surgeGain: 18,
    },
    slam: {
      id: 'slam', name: 'Lantern Crash', kind: 'special',
      startup: 18, active: 6, recovery: 26, total: 50,
      reach: 150, damage: 16, chip: 2, knockback: 12,
      launch: false, knockdown: true, projectile: false,
      armoured: true, surge: false, rangeArc: true,
      height: 'overhead', guardDamage: 15, hitstop: 9, surgeGain: 18,
      leap: true, // leaping overhead: sprites.js draws the airborne arc
    },
    slamSurge: {
      id: 'slamSurge', name: 'Lantern Eruption', kind: 'special',
      startup: 18, active: 8, recovery: 26, total: 52,
      reach: 170, damage: 20, chip: 0, knockback: 14,
      launch: true, knockdown: false, projectile: false,
      armoured: true, surge: true, rangeArc: true,
      height: 'overhead', guardDamage: 0, hitstop: 12, surgeGain: 0,
      leap: true, unblockable: true, // unblockable lantern eruption
    },
  },
  mire: {
    flick: {
      id: 'flick', name: 'Tide Flick', kind: 'light',
      startup: 7, active: 3, recovery: 9, total: 19,
      reach: 170, damage: 4, chip: 1, knockback: 3,
      launch: false, knockdown: false, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'mid', guardDamage: 5, hitstop: 4, surgeGain: 12,
    },
    sweep: {
      id: 'sweep', name: 'Undertow Sweep', kind: 'heavy',
      startup: 11, active: 4, recovery: 14, total: 29,
      reach: 120, damage: 8, chip: 2, knockback: 7,
      launch: false, knockdown: false, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'low', guardDamage: 25, hitstop: 7, surgeGain: 18,
    },
    geyser: {
      id: 'geyser', name: 'Rising Geyser', kind: 'heavy',
      startup: 13, active: 5, recovery: 20, total: 38,
      reach: 70, damage: 11, chip: 2, knockback: 5,
      launch: true, knockdown: false, projectile: false,
      armoured: false, surge: false, rangeArc: true,
      height: 'mid', guardDamage: 25, hitstop: 7, surgeGain: 18,
      vReach: 220, // tall vertical column: the anti-air threat
    },
    shot: {
      id: 'shot', name: 'Salt Shot', kind: 'special',
      // Projectile spawns on the first frame after startup (moveFrame === startup).
      // "active" here is the spawn frame only — there is no melee hitbox.
      startup: 16, active: 1, recovery: 24, total: 41,
      reach: Infinity, damage: 8, chip: 2, knockback: 4,
      launch: false, knockdown: false, projectile: true,
      armoured: false, surge: false, rangeArc: false,
      height: 'mid', guardDamage: 15, hitstop: 6, surgeGain: 18,
      projectileCount: 1, projectileSpeed: 9,
    },
    shotSurge: {
      id: 'shotSurge', name: 'Triple Tide', kind: 'special',
      startup: 16, active: 1, recovery: 24, total: 41,
      reach: Infinity, damage: 8, chip: 2, knockback: 4,
      launch: false, knockdown: false, projectile: true,
      armoured: false, surge: true, rangeArc: false,
      height: 'mid', guardDamage: 15, hitstop: 6, surgeGain: 0,
      projectileCount: 3, projectileSpeed: 9, // 3 waves, 8 dmg each
    },
  },
};

// Fighter ids in the engine are 'p1'/'p2' (main.js); move tables are keyed
// 'bryn'/'mire'. Accept either.
/** Look up a move def by fighter id ('p1'/'p2' or 'bryn'/'mire') and move id. Null if unknown. */
const FIGHTER_TABLE = { p1: 'bryn', p2: 'mire', bryn: 'bryn', mire: 'mire' };

export function getMove(fighterId, moveId) {
  if (!fighterId || !moveId) return null;
  const table = MOVES[FIGHTER_TABLE[String(fighterId).toLowerCase()]];
  if (!table) return null;
  return table[String(moveId)] || null;
}

// Base special id -> Surge version id. Combat upgrades the move at
// resolution time when the fighter's Surge meter is full (and drains it).
export const SURGE_VERSION = { slam: 'slamSurge', shot: 'shotSurge' };

/** Total frames of a move (startup + active + recovery). */
export function moveTotalFrames(move) {
  if (!move) return 0;
  if (typeof move.total === 'number') return move.total;
  return (move.startup || 0) + (move.active || 0) + (move.recovery || 0);
}

/** True when the fighter's Surge meter is full and a Surge special is available. */
export function isSurgeReady(fighter) {
  return !!fighter && (fighter.surge || 0) >= SURGE_COST;
}
