// combat.js — hit resolution, block/guard-break, Surge + Surge clash,
// projectiles. Called once per tick by main.js as resolveCombat(game),
// AFTER fighter updates and ONLY when not in hitstop. Main moves
// projectiles AFTER resolveCombat, so projectile checks here use each
// projectile's CURRENT position (never a predicted one).
// One job: decide what connects and call the hooks. No sprites, no HUD,
// no input, no state machine — main.js owns round flow, KO banners and
// the timer; fighter.js owns damage/guard via takeHit().
//
// ─── CONTRACTS (read main.js + fighter.js — this file follows them) ─────────
// Fighter (engine): id 'p1'/'p2', x (feet centre), y (feet), w/h, facing
//   ±1, state idle|walk|jump|attack|block|hit|down|win|ko, move (def or
//   null), moveT (frames into move), blocking (main sets it from hold
//   block-key OR hold-Away), onGround, hp/maxHp, guard/maxGuard,
//   surge/maxSurge, wins, hitStun, launched, vx/vy, startMove(),
//   moveLength(), moveIsActive(), takeHit(dmg, opts) -> the single owner
//   of damage + guard. takeHit opts: {blocked, chip, knockback, launch,
//   hitStun, dir, guardBreak}; returns 'hit'|'blocked'|'guardbreak'|'ko'.
//   takeHit has NO knockdown and NO armour — combat completes both below.
//   takeHit blocked path: guard -= dmg (so combat passes guardDamage as
//   the dmg arg and chip as opts.chip), defender surge += dmg*0.25,
//   guard-break stagger is 34f inside takeHit. Clean path: defender
//   surge += dmg*0.5, launch -> vy -13 + launched, hp<=0 -> state 'ko'
//   (main then runs the KO flow: banner 'K.O.!', sfx.ko, shake 14).
// Game (main.js Game): state 'fight' here, fighters [p1, p2], projectiles
//   [], hitstop (frames; main freezes fighters/projectiles while >0),
//   shake (decays in main), flash (SET here; main/render do not consume
//   it yet — see note), banners [] + setBanner(main, sub, dur),
//   particles (burst/damage/shield), sfx (hit/block/jump/ko/surge/...),
//   frame (tick counter), timer (frames; MAIN owns timeout).
//   NOTE: game.flash is consumed by main.js render() (white-flash overlay)
//   and game.slowmo by main.js tick() (KO slow-mo, half-speed world).
//   Combat never sets game.state and never calls finishRound(): on a KO
//   result main detects fighter.state === 'ko' and runs the flow itself.
//
// ─── SURGE (combat owns the spend; main does NOT drain the meter) ──────────
// A special started with surge >= maxSurge is armed on its first combat
// tick (moveT <= 2): meter -> 0, fighter._surgeActive = true,
// fighter._surgeStartTick = game.frame. Resolution then uses the Surge
// def (SURGE_VERSION: slam->slamSurge, shot->shotSurge) for reach/damage.
// Main already played sfx.surge() at move start — combat never replays it.
// If both Surge specials are committed in the same tick -> SURGE CLASH:
// game.hitstop = 30 freezes both (main's hitstop branch), banner
// 'SURGE CLASH!', and on the first resolveCombat call after the freeze
// the winner is picked (more remaining Surge, else second-pressed, else
// higher HP): loser takes 10 dmg + knockback, winner gains +20 Surge,
// both surge moves are cancelled.
//
// ─── BLOCK ─────────────────────────────────────────────────────────────────
// Blocked iff defender.blocking (main's flag) AND defender faces the
// attacker AND defender is on the ground. Blocked hits: chip damage,
// guard -= guardDamage (25 heavy / 15 special / 5 light), pushback only
// (no knockback), attacker Surge +8, blockstun 8/14/16f. Guard <= 0 ->
// takeHit returns 'guardbreak' (34f stagger); combat then refills guard
// to 50 (takeHit leaves it at 0 and nothing in the engine regens guard).
// Overhead-vs-crouch is CUT: the engine has no crouch state, so block
// stops every height. Chip CAN KO: takeHit applies chip to hp directly.

import { CFG } from './config.js';
import { getMove, SURGE_VERSION, SURGE_COST } from './moves.js';

// Per-swing bookkeeping lives on the fighter (combat-owned, underscore):
//   _combatMove      move def reference of the current swing (identity)
//   _combatHitDone   this swing already connected (melee hits once)
//   _combatProjDone  this swing already spawned its projectile(s)
//   _surgeActive     this swing is a Surge special (meter already spent)
//   _surgeStartTick  game.frame when the Surge special was armed
const HITSTUN = { light: 10, heavy: 16, special: 20 };
const BLOCKSTUN = { light: 8, heavy: 14, special: 16 };
const CLASH_FREEZE = 30; // frames of hitstop for a Surge clash
const CLASH_DAMAGE = 10;
const CLASH_WINNER_SURGE = 20;
const GUARD_REFILL_AFTER_BREAK = 50;

// ─── Projectile ────────────────────────────────────────────────────────────
// Constructor(x, y, vx, owner, damage, color). x/y = centre, vx = px/frame
// at 60fps, owner = the firing Fighter. Main calls update() with no args
// after resolveCombat, and filters p.dead / off-screen. hitbox is top-left.
export class Projectile {
  constructor(x, y, vx, owner, damage, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.owner = owner || null;
    this.ownerId = owner && owner.id ? owner.id : null;
    this.damage = damage;
    this.color = color || '#2EC4B6';
    this.w = 36;
    this.h = 24;
    this.dead = false;
    this.move = null; // move def that fired it (set by combat on spawn)
  }

  update(dt = 1) {
    this.x += this.vx * dt;
  }

  get hitbox() {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }
}

// ─── small helpers ─────────────────────────────────────────────────────────

function burst(game, x, y, color, n) {
  if (game.particles) game.particles.burst(x, y, color, n);
}
function dmgText(game, x, y, text, color) {
  if (game.particles) game.particles.damage(x, y, text, color);
}
function shieldFx(game, x, y) {
  if (game.particles) game.particles.shield(x, y);
}
function sfxHit(game, kind) {
  if (game.sfx) game.sfx.hit(kind);
}
function sfxBlock(game) {
  if (game.sfx) game.sfx.block();
}
function setBanner(game, main, sub, dur) {
  if (typeof game.setBanner === 'function') game.setBanner(main, sub, dur);
  else if (Array.isArray(game.banners)) {
    game.banners.push({ main, sub, t: 0, dur });
  }
}
function addShake(game, v) {
  game.shake = Math.max(game.shake || 0, v);
}
function addFlash(game, v) {
  game.flash = Math.max(game.flash || 0, v);
}
function addHitstop(game, v) {
  game.hitstop = Math.max(game.hitstop || 0, v);
}
// White hit-flash on the victim: 4f light, 7f heavy/special (sprites draws it).
function flashFighter(foe, move) {
  foe.flashT = move && move.kind === 'light' ? 4 : 7;
}
// Combo counter (contract for hud.js / shots.js: { who, count, t, damage }).
// Clean hit by F: same owner increments and adds the hit's damage, new
// owner restarts at 1 with that hit's damage; 90f window. Blocked hits,
// chip KOs and guard breaks never call this — no combo, no damage.
// Damage is the move's real damage (move.damage / projectile damage /
// 10 for a Surge-clash win), never invented.
function registerCombo(game, att, damage) {
  if (!game.combo) game.combo = { who: null, count: 0, t: 0, damage: 0 };
  const d = damage || 0;
  if (game.combo.who === att.id && game.combo.t > 0) {
    game.combo.count += 1;
    game.combo.damage = (game.combo.damage || 0) + d;
  } else {
    game.combo.who = att.id;
    game.combo.count = 1;
    game.combo.damage = d;
  }
  game.combo.t = 90;
}
function addSurge(f, n) {
  if (!f) return;
  f.surge = Math.min(f.maxSurge ?? SURGE_COST, (f.surge || 0) + n);
}
function attackerColor(att) {
  if (att && att.colors) return att.colors.bright || att.colors.teal || '#FFFFFF';
  return '#FFFFFF';
}

function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
function hurtbox(f) {
  const w = f.w || 110;
  const h = f.h || 300;
  return { x: f.x - w / 2, y: f.y - h, w, h };
}
function attackHitbox(att, move) {
  const half = (att.w || 110) / 2;
  const lead = att.x + att.facing * half;
  const x = att.facing > 0 ? lead : lead - move.reach;
  let y = att.y - (att.h || 300);
  let h = att.h || 300;
  if (move.vReach) {
    // Anti-air column (Rising Geyser): tall vertical reach.
    y -= move.vReach;
    h += move.vReach;
  } else if (move.height === 'low') {
    // Low sweep: lower body only.
    const lh = h * 0.55;
    y = att.y - lh;
    h = lh;
  }
  return { x, y, w: move.reach, h };
}

// The move def that actually resolves: the Surge version while the swing
// is a Surge special, otherwise the started move itself.
function effectiveMove(att) {
  if (!att.move) return null;
  if (att._surgeActive) {
    const svId = SURGE_VERSION[att.move.id];
    if (svId) {
      if (att.moves && att.moves[svId]) return att.moves[svId];
      const sv = getMove(att.id, svId);
      if (sv) return sv;
    }
  }
  return att.move;
}

// Blocked iff main's blocking flag is up, the defender faces the attacker
// and is on the ground. (State 'hit' with blocking still up = blockstun:
// chain-blocking a second hit is allowed. State 'attack'/'jump'/'down'/
// 'ko' never blocks — blocking is already false there, or onGround false.)
export function isBlocking(att, def) {
  if (!att || !def) return false;
  if (def.state === 'ko' || def.state === 'win' || def.state === 'down') return false;
  if (!def.blocking) return false;
  if (!def.onGround) return false;
  const toward = att.x >= def.x ? 1 : -1;
  return def.facing === toward;
}

// Armoured while an armoured move (Lantern Crash) is in its active window:
// hits land for damage but do not interrupt the move. takeHit() cannot
// express this, so combat applies armoured hits directly (see below).
function isArmoured(def) {
  return (
    !!def &&
    def.state === 'attack' &&
    !!def.move &&
    !!def.move.armoured &&
    typeof def.moveIsActive === 'function' &&
    def.moveIsActive()
  );
}

// Armoured hit: damage (and defender Surge, as takeHit would grant) but
// no state change, no knockback, no launch — the attacker powers through.
// KO still floors them; mirror Fighter._ko since takeHit is bypassed.
function applyArmouredHit(game, att, def, move, dir, cx, cy, color) {
  def.hp = Math.max(0, (def.hp || 0) - move.damage);
  def.surge = Math.min(def.maxSurge ?? SURGE_COST, (def.surge || 0) + move.damage * 0.5);
  addSurge(att, move.surgeGain || 0);
  flashFighter(def, move);
  registerCombo(game, att, move.damage);
  burst(game, cx, cy, color, 14);
  dmgText(game, cx, cy - 30, `-${move.damage}`, color);
  sfxHit(game, move.kind === 'light' ? 'light' : 'heavy');
  addHitstop(game, move.hitstop || 4);
  addFlash(game, 3);
  addShake(game, 4);
  if (def.hp <= 0) {
    def.hp = 0;
    def.state = 'ko';
    def.stateT = 0;
    def.vx = dir * move.knockback;
    def.vy = -6;
    def.onGround = false;
    def.move = null;
    def.blocking = false;
    game.slowmo = 90; // KO slow-mo (unconsumed by main yet — see header)
  }
}

// Shared guard-break presentation (takeHit already did the 34f stagger).
function guardBreakFx(game, def, cy) {
  def.guard = GUARD_REFILL_AFTER_BREAK; // takeHit leaves guard at 0
  burst(game, def.x, cy, '#4CC9F0', 18);
  dmgText(game, def.x, cy - 40, 'GUARD BREAK!', '#4CC9F0');
  sfxHit(game, 'heavy'); // no dedicated guard-break sfx exists
  addShake(game, 6);
  addFlash(game, 4);
  setBanner(game, 'GUARD BREAK!', `${def.name} IS STAGGERED`, 60);
}

// ─── per-tick swing bookkeeping + Surge arming ─────────────────────────────

function trackSwing(game, f) {
  if (f.move !== f._combatMove) {
    f._combatMove = f.move;
    f._combatHitDone = false;
    f._combatProjDone = false;
    if (!f.move) f._surgeActive = false;
  }
  if (f.state !== 'attack' || !f.move) f._surgeActive = false;
  // Surge arming: a special that starts with a full meter spends it all.
  // First seen by combat at moveT 1 (update() runs before resolveCombat);
  // allow <= 2 defensively. Main already played sfx.surge() at start.
  if (
    f.move &&
    f.move.kind === 'special' &&
    !f.move.surge &&
    !f._surgeActive &&
    (f.moveT ?? 0) <= 2 &&
    (f.surge || 0) >= (f.maxSurge ?? SURGE_COST)
  ) {
    f.surge = 0;
    f._surgeActive = true;
    f._surgeStartTick = game.frame || 0;
    dmgText(game, f.x, f.y - (f.h || 300) - 30, 'SURGE!', '#FFD166');
    addFlash(game, 4);
  }
}

// ─── Surge clash ───────────────────────────────────────────────────────────

function inClashWindow(f) {
  const m = effectiveMove(f);
  if (!m) return false;
  const t = f.moveT ?? 0;
  return t >= m.startup && t < m.startup + m.active + 6;
}

function detectClash(game, p1, p2) {
  if (game.clash && game.clash.pending) return false;
  if (!p1._surgeActive || !p2._surgeActive) return false;
  if (p1.state !== 'attack' || p2.state !== 'attack') return false;
  if (!p1.move || !p2.move) return false;
  if (!inClashWindow(p1) || !inClashWindow(p2)) return false;
  game.clash = {
    pending: true,
    aTick: p1._surgeStartTick || 0,
    bTick: p2._surgeStartTick || 0,
    aSurge: p1.surge || 0,
    bSurge: p2.surge || 0,
  };
  // Freeze everything for 30f: main's hitstop branch skips fighters,
  // projectiles, timer and combat; particles keep animating. The clash is
  // resolved on the first resolveCombat call after the freeze ends.
  addHitstop(game, CLASH_FREEZE);
  setBanner(game, 'SURGE CLASH!', 'SECOND SURGE WINS THE FREEZE', 40);
  addFlash(game, 8);
  addShake(game, 8);
  // Neither surge swing lands on its own after the freeze.
  p1._combatHitDone = true;
  p2._combatHitDone = true;
  p1._combatProjDone = true;
  p2._combatProjDone = true;
  return true;
}

function resolveClash(game) {
  const [p1, p2] = game.fighters;
  const c = game.clash;
  game.clash = null;
  let winner;
  let loser;
  if ((c.aSurge || 0) !== (c.bSurge || 0)) {
    winner = c.aSurge > c.bSurge ? p1 : p2; // more remaining Surge wins
  } else if ((c.aTick || 0) !== (c.bTick || 0)) {
    winner = c.aTick > c.bTick ? p1 : p2; // else second-pressed wins
  } else {
    winner = (p1.hp || 0) >= (p2.hp || 0) ? p1 : p2; // else higher HP
  }
  loser = winner === p1 ? p2 : p1;
  // Cancel both surge moves outright.
  for (const f of [p1, p2]) {
    f.move = null;
    f._surgeActive = false;
    if (f.state === 'attack') {
      f.state = 'idle';
      f.stateT = 0;
    }
  }
  const dir = loser.x >= winner.x ? 1 : -1;
  const result = loser.takeHit(CLASH_DAMAGE, {
    knockback: 10,
    hitStun: 18,
    dir,
  });
  flashFighter(loser, { kind: 'special' });
  registerCombo(game, winner, CLASH_DAMAGE);
  addSurge(winner, CLASH_WINNER_SURGE);
  const cx = (p1.x + p2.x) / 2;
  const cy = p1.y - (p1.h || 300) * 0.6;
  burst(game, cx, cy, '#FFD166', 24);
  dmgText(game, cx, cy - 40, 'CLASH!', '#FFD166');
  sfxHit(game, 'heavy');
  addHitstop(game, 6);
  addShake(game, 8);
  setBanner(game, `SURGE CLASH — ${winner.name} WINS!`, '', 70);
  if (result === 'ko') game.slowmo = 90; // main runs the KO flow
}

// ─── melee ─────────────────────────────────────────────────────────────────

function resolveMelee(game, att, def) {
  if (att.state !== 'attack' || !att.move) return;
  if (att._combatHitDone) return;
  const move = effectiveMove(att);
  if (!move || move.projectile) return; // projectile moves: no melee hitbox
  // Active window of the resolving (possibly Surge) move.
  const t = att.moveT ?? 0;
  if (t < move.startup || t >= move.startup + move.active) return;
  if (def.state === 'ko' || def.state === 'win' || def.state === 'down') return;
  if (move.height === 'low' && !def.onGround) return; // low whiffs vs airborne
  const hb = attackHitbox(att, move);
  if (!overlaps(hb, hurtbox(def))) return;
  att._combatHitDone = true;
  const dir = def.x >= att.x ? 1 : -1;
  const cx = Math.max(hb.x, hurtbox(def).x) + 10;
  const cy = def.y - (def.h || 300) * 0.6;
  const color = attackerColor(att);

  if (isBlocking(att, def) && !move.unblockable) {
    // Blocked: chip, guard cost, pushback only, NO knockback.
    // takeHit's blocked path takes guardDamage as its dmg arg.
    const result = def.takeHit(move.guardDamage ?? 0, {
      blocked: true,
      chip: move.chip ?? 0,
      knockback: 2,
      hitStun: BLOCKSTUN[move.kind] ?? 8,
      dir,
    });
    addSurge(att, 8);
    shieldFx(game, def.x, def.y - (def.h || 300) * 0.55);
    sfxBlock(game);
    if (move.kind !== 'light') addHitstop(game, 2);
    if (result === 'guardbreak') guardBreakFx(game, def, cy);
    else if (result === 'ko') game.slowmo = 90; // chip KO (takeHit allows it)
    return;
  }

  if (isArmoured(def)) {
    applyArmouredHit(game, att, def, move, dir, cx, cy, color);
    return;
  }

  // Clean hit: takeHit owns damage, knockback, launch, hitstun, KO.
  const result = def.takeHit(move.damage, {
    knockback: move.knockback,
    launch: !!move.launch,
    hitStun: HITSTUN[move.kind] ?? 12,
    dir,
  });
  flashFighter(def, move);
  registerCombo(game, att, move.damage);
  addSurge(att, move.surgeGain || 0);
  burst(game, cx, cy, color, move.kind === 'light' ? 12 : 20);
  dmgText(game, cx, cy - 30, `-${move.damage}`, color);
  sfxHit(game, move.kind === 'light' ? 'light' : 'heavy');
  addHitstop(game, move.hitstop || (move.kind === 'light' ? CFG.HITSTOP_LIGHT : CFG.HITSTOP_HEAVY));
  addFlash(game, move.kind === 'light' ? 2 : 5);
  addShake(game, move.kind === 'light' ? 3 : move.kind === 'heavy' ? 6 : 9);
  if (result === 'hit' && move.knockdown && !move.launch) {
    // takeHit has no knockdown: floor them (fighter recovers after 42f).
    def.state = 'down';
    def.stateT = 0;
  } else if (result === 'ko') {
    game.slowmo = 90; // main runs the KO flow
  }
}

// ─── projectiles ───────────────────────────────────────────────────────────

function maybeSpawnProjectile(game, f) {
  if (f.state !== 'attack' || !f.move) return;
  const move = effectiveMove(f);
  if (!move || !move.projectile) return;
  if (f._combatProjDone) return;
  const t = f.moveT ?? 0;
  if (t < move.startup || t >= move.startup + move.active) return;
  f._combatProjDone = true;
  if (!Array.isArray(game.projectiles)) game.projectiles = [];
  const count = move.projectileCount || 1;
  const speed = move.projectileSpeed || 9;
  const sx = f.x + f.facing * ((f.w || 110) / 2 + 12);
  const sy = f.y - (f.h || 300) * 0.6;
  const color = (f.colors && (f.colors.teal || f.colors.bright)) || '#2EC4B6';
  for (let i = 0; i < count; i++) {
    // Triple Tide: one wave, three speeds (8/10/12) + staggered spawn x,
    // so the blobs separate as they travel. 8 dmg each.
    const v = count === 1 ? speed : speed - 1 + i * 2;
    const px = sx - f.facing * i * 18;
    const p = new Projectile(px, sy, f.facing * v, f, move.damage, color);
    p.move = move;
    game.projectiles.push(p);
  }
  // No dedicated projectile-launch sfx exists; jump() is the closest
  // whoosh (rising tone). Impact/block sounds fire on connection.
  if (game.sfx) game.sfx.jump();
}

function resolveProjectiles(game, p1, p2) {
  if (!Array.isArray(game.projectiles)) return;
  for (const p of game.projectiles) {
    if (p.dead) continue;
    // Owner is always the firing Fighter object; foe is the other one.
    const owner = p.owner === p1 || p.owner === p2 ? p.owner : null;
    if (!owner) continue;
    const foe = owner === p1 ? p2 : p1;
    if (foe.state === 'ko' || foe.state === 'win' || foe.state === 'down') continue;
    // CURRENT position only — main moves projectiles after this call.
    if (!overlaps(p.hitbox, hurtbox(foe))) continue;
    p.dead = true; // despawn on hit (or on block)
    const move = p.move || getMove(owner.id, 'shot') || { guardDamage: 15, chip: 2, knockback: 4 };
    const dir = Math.sign(p.vx) || 1;
    const cx = p.x;
    const cy = p.y;
    const color = p.color || '#2EC4B6';

    if (isBlocking(owner, foe)) {
      const result = foe.takeHit(move.guardDamage ?? 0, {
        blocked: true,
        chip: move.chip ?? 0,
        knockback: 2,
        hitStun: 14,
        dir,
      });
      addSurge(owner, 8);
      shieldFx(game, foe.x, foe.y - (foe.h || 300) * 0.55);
      sfxBlock(game);
      if (result === 'guardbreak') guardBreakFx(game, foe, cy);
      else if (result === 'ko') game.slowmo = 90;
      continue;
    }

    if (isArmoured(foe)) {
      applyArmouredHit(game, owner, foe, move, dir, cx, cy, color);
      continue;
    }

    const result = foe.takeHit(p.damage, {
      knockback: move.knockback ?? 4,
      hitStun: 14,
      dir,
    });
    flashFighter(foe, move);
    registerCombo(game, owner, p.damage);
    addSurge(owner, 18);
    burst(game, cx, cy, color, 16);
    dmgText(game, cx, cy - 30, `-${p.damage}`, color);
    sfxHit(game, 'light');
    addHitstop(game, 6);
    addFlash(game, 3);
    addShake(game, 4);
    if (result === 'ko') game.slowmo = 90; // main runs the KO flow
  }
}

// ─── entry point ───────────────────────────────────────────────────────────

export function resolveCombat(game) {
  if (!game || game.state !== 'fight') return;
  if (game.hitstop > 0) return; // main never calls us in hitstop; be safe
  const fighters = game.fighters || [];
  const [p1, p2] = fighters;
  if (!p1 || !p2) return;

  // A pending Surge clash resolves first, on the tick after the freeze.
  if (game.clash && game.clash.pending) {
    resolveClash(game);
    return;
  }

  trackSwing(game, p1);
  trackSwing(game, p2);

  // Clash pre-empts individual hits: check before any melee lands.
  if (detectClash(game, p1, p2)) return;

  // Melee first: a clean hit cancels the victim's move, so an interrupted
  // special must not spawn its projectile afterwards.
  resolveMelee(game, p1, p2);
  resolveMelee(game, p2, p1);

  // Salt Shot / Triple Tide spawn on their single active frame.
  maybeSpawnProjectile(game, p1);
  maybeSpawnProjectile(game, p2);

  // Projectile-vs-fighter at CURRENT positions (main moves them next).
  resolveProjectiles(game, p1, p2);
}
