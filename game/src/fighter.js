// fighter.js — Fighter: position / velocity / facing / state.
// One job: the fighter's body and state. No input, no combat resolution
// (combat.js drives hits); update() does gravity + ground clamp +
// friction only. Imports config only.

import { CFG } from './config.js';

export class Fighter {
  // def = { id:'p1'|'p2', name, colors, x, facing, moves }
  //   moves: the fighter's move table (from moves.js), kept for reference;
  //   combat/main decide which move starts.
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.colors = def.colors;
    this.moves = def.moves || {};
    this.w = CFG.FIGHTER_W;
    this.h = CFG.FIGHTER_H;
    this.x = def.x ?? (def.id === 'p1' ? CFG.P1_SPAWN_X : CFG.P2_SPAWN_X);
    this.y = CFG.GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = def.facing ?? (def.id === 'p1' ? 1 : -1);
    this.hp = 100;
    this.maxHp = 100;
    this.guard = 100;
    this.maxGuard = 100;
    this.surge = 0;
    this.maxSurge = 100;
    this.state = 'idle'; // idle|walk|jump|attack|block|hit|down|win|ko
    this.stateT = 0; // frames in current state
    this.move = null; // active move def, or null
    this.moveT = 0; // frames into the active move
    this.onGround = true;
    this.wins = 0;
    this.blocking = false;
    this.hitStun = 0; // frames 'hit' state lasts (set by takeHit)
    this.flashT = 0; // white-flash frames on hit (combat sets, sprites draws)
    this.launched = false; // airborne from a launcher; lands into 'down'
  }

  reset(x, facing) {
    this.x = x;
    this.y = CFG.GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.guard = this.maxGuard;
    this.surge = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.move = null;
    this.moveT = 0;
    this.onGround = true;
    this.blocking = false;
    this.hitStun = 0;
    this.flashT = 0;
    this.launched = false;
  }

  // Begin a move. Caller (main/combat) must have checked the fighter
  // can act (idle / walk / block on the ground).
  startMove(moveDef) {
    if (!moveDef || this.state === 'ko' || this.state === 'down') return false;
    this.move = moveDef;
    this.moveT = 0;
    this.state = 'attack';
    this.stateT = 0;
    this.blocking = false;
    return true;
  }

  // Total frames of the active move (startup + active + recovery).
  moveLength() {
    if (!this.move) return 0;
    return this.move.startup + this.move.active + this.move.recovery;
  }

  // True while the active move is in its active (hitting) window.
  moveIsActive() {
    if (!this.move) return false;
    return (
      this.moveT >= this.move.startup &&
      this.moveT < this.move.startup + this.move.active
    );
  }

  // Apply a hit. opts: { blocked, chip, knockback, launch, hitStun,
  //   dir (+1 pushes right, -1 pushes left), guardBreak }.
  // Returns 'hit' | 'blocked' | 'guardbreak' | 'ko' | 'ignored'.
  takeHit(dmg, opts = {}) {
    if (this.state === 'ko' || this.state === 'win') return 'ignored';
    const dir = opts.dir ?? 1;
    const kb = opts.knockback ?? 4;

    if (opts.blocked && this.onGround) {
      // Chip damage only, guard meter pays for the block.
      this.hp = Math.max(0, this.hp - (opts.chip ?? 0));
      this.guard = Math.max(0, this.guard - dmg);
      this.surge = Math.min(this.maxSurge, this.surge + dmg * 0.25);
      this.vx = dir * kb * 0.4;
      if (this.guard <= 0 || opts.guardBreak) {
        // Guard break: cracked shield, long stagger, blocking drops.
        this.guard = 0;
        this.blocking = false;
        this.state = 'hit';
        this.stateT = 0;
        this.hitStun = 34;
        this.move = null;
        if (this.hp <= 0) return this._ko(dir, kb);
        return 'guardbreak';
      }
      this.state = 'hit';
      this.stateT = 0;
      this.hitStun = opts.hitStun ?? 7;
      this.move = null;
      if (this.hp <= 0) return this._ko(dir, kb);
      return 'blocked';
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.surge = Math.min(this.maxSurge, this.surge + dmg * 0.5);
    this.vx = dir * kb;
    this.move = null;
    this.blocking = false;
    if (this.hp <= 0) return this._ko(dir, kb);
    if (opts.launch) {
      this.launched = true;
      this.vy = -13;
      this.onGround = false;
      this.state = 'hit';
      this.stateT = 0;
      this.hitStun = 26;
    } else {
      this.state = 'hit';
      this.stateT = 0;
      this.hitStun = opts.hitStun ?? 12;
    }
    return 'hit';
  }

  _ko(dir, kb) {
    this.hp = 0;
    this.state = 'ko';
    this.stateT = 0;
    this.vx = dir * kb;
    this.vy = -6;
    this.onGround = false;
    this.move = null;
    this.blocking = false;
    return 'ko';
  }

  // Physics + state timers only. No input, no combat.
  update() {
    this.stateT += 1;
    if (this.move) this.moveT += 1;
    if (this.flashT > 0) this.flashT -= 1;

    // Move finished -> back to idle (on the ground) or jump (airborne).
    if (this.move && this.moveT >= this.moveLength()) {
      this.move = null;
      if (this.state === 'attack') {
        this.state = this.onGround ? 'idle' : 'jump';
        this.stateT = 0;
      }
    }

    // Hit stun expires -> idle (or down, if launched and still airborne).
    if (this.state === 'hit' && this.stateT >= this.hitStun) {
      if (this.launched && !this.onGround) {
        // Still flying; stay in hit until landing.
        this.hitStun = this.stateT + 1;
      } else {
        this.state = 'idle';
        this.stateT = 0;
      }
    }

    // Downed: get up after a beat (only if still alive).
    if (this.state === 'down' && this.stateT >= 42) {
      this.state = 'idle';
      this.stateT = 0;
      this.launched = false;
    }

    // Gravity + ground clamp.
    if (!this.onGround || this.vy !== 0) {
      this.vy += CFG.GRAVITY;
      this.y += this.vy;
      if (this.y >= CFG.GROUND_Y) {
        this.y = CFG.GROUND_Y;
        this.vy = 0;
        if (!this.onGround) {
          this.onGround = true;
          if (this.launched) {
            // Launcher victim lands flat.
            this.launched = false;
            if (this.state === 'hit') {
              this.state = 'down';
              this.stateT = 0;
            }
          } else if (this.state === 'jump') {
            this.state = 'idle';
            this.stateT = 0;
          }
        }
      }
    }

    // Friction on the ground when not being pushed by a walk.
    if (this.onGround && this.state !== 'walk') {
      this.vx *= 0.8;
      if (Math.abs(this.vx) < 0.1) this.vx = 0;
    }

    this.x += this.vx;
    // Stay on the cliff.
    const half = this.w / 2;
    if (this.x < half + 20) {
      this.x = half + 20;
      this.vx = 0;
    }
    if (this.x > CFG.W - half - 20) {
      this.x = CFG.W - half - 20;
      this.vx = 0;
    }
  }
}
