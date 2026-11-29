// main.js — boot, fixed 60Hz loop, state machine, round flow.
// States: 'menu' | 'intro' | 'fight' | 'ko' | 'win'.
// One job: own the Game object and drive one tick per frame:
//   input -> CPU dummy for P2 (only when no human P2 key in ~3s)
//   -> fighter updates -> combat.resolveCombat(game)
//   -> particles/audio -> render.
// Hitstop freezes fighters/projectiles; particles keep animating.
// Imports: config, input, fighter, moves, combat, sprites, stage,
// particles, hud, audio. (shots.js is loaded separately and hooks into
// window.__LT — see the setShot stub at the bottom.)

import { CFG, KEYS, COLORS, UI, mulberry32 } from './config.js';
import { Input } from './input.js';
import { Fighter } from './fighter.js';
import { MOVES } from './moves.js';
import { resolveCombat } from './combat.js';
import { drawFighter, drawProjectile } from './sprites.js';
import { drawStage } from './stage.js';
import { Particles } from './particles.js';
import { drawHUD, drawMenu, drawWin } from './hud.js';
import { SFX } from './audio.js';

// Which move key each buffered action maps to, per fighter.
const MOVE_KEYS = {
  p1: { light: 'jab', heavy: 'sweep', special: 'slam', launcher: 'launcher' },
  p2: { light: 'flick', heavy: 'sweep', special: 'shot', launcher: 'geyser' },
};

const CAN_ACT = ['idle', 'walk', 'block'];

function params() {
  try {
    return new URLSearchParams(window.location.search);
  } catch (err) {
    return new URLSearchParams();
  }
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.sfx = new SFX();
    this.particles = new Particles();
    this.seed = parseInt(params().get('seed') || '1', 10) || 1;
    this.cpuRng = mulberry32(this.seed * 7919 + 13);
    this.frame = 0;

    this.state = 'menu';
    this.round = 1;
    this.timer = CFG.ROUND_TIME * CFG.FPS;
    this.fighters = [
      new Fighter({
        id: 'p1',
        name: 'BRYN',
        colors: COLORS.BRYN,
        x: CFG.P1_SPAWN_X,
        facing: 1,
        moves: MOVES.bryn,
      }),
      new Fighter({
        id: 'p2',
        name: 'MIRE',
        colors: COLORS.MIRE,
        x: CFG.P2_SPAWN_X,
        facing: -1,
        moves: MOVES.mire,
      }),
    ];
    this.projectiles = [];
    this.hitstop = 0;
    this.shake = 0;
    this.flash = 0; // white-flash overlay frames (combat sets, render consumes)
    this.slowmo = 0; // KO slow-mo frames (combat sets, tick consumes)
    this.combo = { who: null, count: 0, t: 0 }; // combo contract for hud/shots
    this.banners = []; // [{ main, sub, t, dur }] — hud draws banners[0]
    this.winner = null;

    // Round-flow timers.
    this.introT = 0;
    this.koT = 0;
    this.koWinner = null;
    this.cpuBlockT = 0;
    this.cpuAttackCd = 0;
    this._fightAnnounced = false;
  }

  get p1() {
    return this.fighters[0];
  }

  get p2() {
    return this.fighters[1];
  }

  setBanner(main, sub = '', dur = 90) {
    this.banners = [{ main, sub, t: 0, dur }];
  }

  clearBanner() {
    this.banners = [];
  }

  // ---- match / round flow ----

  startMatch() {
    for (const f of this.fighters) f.wins = 0;
    this.winner = null;
    this.round = 1;
    this.startRound();
  }

  startRound() {
    this.p1.reset(CFG.P1_SPAWN_X, 1);
    this.p2.reset(CFG.P2_SPAWN_X, -1);
    this.projectiles = [];
    this.hitstop = 0;
    this.shake = 0;
    this.flash = 0;
    this.slowmo = 0;
    this.combo = { who: null, count: 0, t: 0 };
    this.timer = CFG.ROUND_TIME * CFG.FPS;
    this.state = 'intro';
    this.introT = 0;
    this.koT = 0;
    this.koWinner = null;
    this.cpuBlockT = 0;
    this.cpuAttackCd = 45;
    this._fightAnnounced = false;
    this.setBanner(`ROUND ${this.round}`, 'FIRST TO 2 — 60 SECONDS', 55);
  }

  // Award the round to `winner` (a Fighter), then either go to the win
  // screen or start the next round.
  finishRound(winner) {
    this.koWinner = null;
    winner.wins += 1;
    winner.state = 'win';
    winner.stateT = 0;
    const loser = winner === this.p1 ? this.p2 : this.p1;
    if (loser.state !== 'ko') {
      loser.state = 'down';
      loser.stateT = 0;
    }
    if (winner.wins >= CFG.ROUNDS_TO_WIN) {
      this.winner = winner;
      this.state = 'win';
      this.setBanner(
        `${winner.name} WINS`,
        `${winner.wins} — ${loser.wins}  •  PRESS R FOR REMATCH`,
        9999,
      );
    } else {
      this.round += 1;
      this.startRound();
    }
  }

  // ---- input ----

  // Edge-triggered intent from the human keyboard for `player`.
  readHumanIntent(player) {
    const k = KEYS[player];
    const inp = this.input;
    return {
      left: inp.isDown(k.left),
      right: inp.isDown(k.right),
      block: inp.isDown(k.block),
      jump: inp.justPressed(k.jump),
      light: inp.justPressed(k.light),
      heavy: inp.justPressed(k.heavy),
      // Special while holding block = launcher/geyser (the 4th move).
      special: inp.justPressed(k.special) && !inp.isDown(k.block),
      launcher: inp.justPressed(k.special) && inp.isDown(k.block),
    };
  }

  // CPU dummy for P2: visibly competent, not random. Only used when no
  // human P2 key has been pressed in the last ~3s (see input.js).
  readCpuIntent(me, foe) {
    const rng = this.cpuRng;
    const intent = {
      left: false,
      right: false,
      block: false,
      jump: false,
      light: false,
      heavy: false,
      special: false,
      launcher: false,
    };
    const dist = Math.abs(me.x - foe.x);
    const toward = foe.x > me.x ? 'right' : 'left';

    if (this.cpuBlockT > 0) {
      this.cpuBlockT -= 1;
      intent.block = true;
      return intent;
    }
    // Block sometimes when the foe is mid-attack and in range.
    if (
      foe.state === 'attack' &&
      foe.move &&
      dist < (foe.move.reach || 120) + 170 &&
      rng() < 0.4
    ) {
      this.cpuBlockT = 14 + Math.floor(rng() * 20);
      intent.block = true;
      return intent;
    }
    if (this.cpuAttackCd > 0) this.cpuAttackCd -= 1;

    if (dist > 330) {
      intent[toward] = true; // approach
    } else if (dist < 75 && rng() < 0.3) {
      intent[toward === 'right' ? 'left' : 'right'] = true; // give space
    } else if (dist < 300 && this.cpuAttackCd <= 0) {
      // In range: attack. Special (Salt Shot) prefers distance.
      const roll = rng();
      if (dist > 200 && roll < 0.4) intent.special = true;
      else if (roll < 0.55) intent.light = true;
      else if (roll < 0.85) intent.heavy = true;
      else intent.launcher = true;
      this.cpuAttackCd = 26 + Math.floor(rng() * 30);
    }
    if (rng() < 0.004 && me.onGround) intent.jump = true;
    return intent;
  }

  // Apply one frame of intent to a fighter. Movement/block/jump are
  // level-triggered; attacks go through the 6-frame input buffer.
  applyIntent(f, foe, intent, player) {
    if (f.state === 'ko' || f.state === 'down' || f.state === 'win') return;
    if (f.state === 'hit' || f.state === 'attack') return;

    // Always face the opponent while free.
    f.facing = foe.x >= f.x ? 1 : -1;

    // Block = hold block key OR hold Away from the opponent.
    const away =
      (f.facing === 1 && intent.left) || (f.facing === -1 && intent.right);
    const wantBlock = f.onGround && (intent.block || away);
    f.blocking = wantBlock;
    if (wantBlock) {
      f.state = 'block';
      f.vx = 0;
    } else if (f.state === 'block') {
      f.state = 'idle';
      f.stateT = 0;
    }

    if (!wantBlock && f.onGround) {
      if (intent.left) {
        f.vx = -CFG.WALK_SPEED;
        f.state = 'walk';
      } else if (intent.right) {
        f.vx = CFG.WALK_SPEED;
        f.state = 'walk';
      } else if (f.state === 'walk') {
        f.state = 'idle';
        f.stateT = 0;
        f.vx = 0;
      }
    }

    if (intent.jump && f.onGround && !wantBlock) {
      f.vy = -CFG.JUMP_V;
      f.onGround = false;
      f.state = 'jump';
      f.stateT = 0;
      this.sfx.jump();
    }

    // Buffer attack inputs, then start one if the fighter can act.
    if (intent.light) this.input.pushBuffer(player, 'light');
    if (intent.heavy) this.input.pushBuffer(player, 'heavy');
    if (intent.special) this.input.pushBuffer(player, 'special');
    if (intent.launcher) this.input.pushBuffer(player, 'launcher');
    if (CAN_ACT.includes(f.state)) {
      const action = this.input.popBuffer(player);
      if (action) {
        const key = MOVE_KEYS[player][action];
        const move = f.moves && f.moves[key];
        if (move && f.startMove(move)) {
          // Surge special: full meter + special. combat.js owns the
          // Surge effect and drains the meter on resolution.
          if (action === 'special' && f.surge >= f.maxSurge) {
            this.sfx.surge();
          }
        }
      }
    }
  }

  // ---- per-frame tick ----

  tick() {
    this.frame += 1;
    const inp = this.input;

    // Global: mute toggle.
    if (inp.justPressed(KEYS.menu.mute)) {
      this.sfx.setMuted(!this.sfx.muted);
    }
    // Any key/click unlocks audio (browser gesture requirement).
    if (inp.pressed.size > 0 || inp.clicked) this.sfx.unlock();

    // Banner ageing.
    if (this.banners.length > 0) {
      this.banners[0].t += 1;
      if (this.banners[0].t >= this.banners[0].dur) this.banners = [];
    }
    // Combo window: counts down every tick; expiry clears the combo.
    if (this.combo && this.combo.t > 0) {
      this.combo.t -= 1;
      if (this.combo.t === 0) {
        this.combo.count = 0;
        this.combo.who = null;
      }
    }
    if (this.shake > 0.2) this.shake *= 0.86;
    else this.shake = 0;

    if (this.state === 'menu') {
      if (inp.justPressed(KEYS.menu.start) || this.clickedButton(UI.START_BTN)) {
        this.sfx.click();
        this.startMatch();
      }
    } else if (this.state === 'intro') {
      this.introT += 1;
      if (this.introT === 56 && !this._fightAnnounced) {
        this._fightAnnounced = true;
        this.setBanner('FIGHT!', '', 40);
        this.sfx.roundStart();
      }
      if (this.introT >= 96) {
        this.state = 'fight';
        this.clearBanner();
      }
      this.p1.update();
      this.p2.update();
    } else if (this.state === 'fight') {
      // Hitstop: fighters + projectiles freeze, particles keep going.
      if (this.hitstop > 0) {
        this.hitstop -= 1;
        this.particles.update(1);
      } else {
        // P1 is always human; P2 is human if a P2 key was pressed lately.
        const p2Human = inp.wasPressedRecently(
          'p2',
          CFG.HUMAN_P2_WINDOW_MS,
        );
        this.applyIntent(
          this.p1,
          this.p2,
          this.readHumanIntent('p1'),
          'p1',
        );
        this.applyIntent(
          this.p2,
          this.p1,
          p2Human
            ? this.readHumanIntent('p2')
            : this.readCpuIntent(this.p2, this.p1),
          'p2',
        );
        this.p1.update();
        this.p2.update();
        resolveCombat(this);
        this.updateProjectiles();
        this.particles.update(1);

        // Timer counts down only while fighting (not in hitstop).
        this.timer -= 1;
        if (this.timer <= 0) {
          this.timer = 0;
          this.onTimeout();
        } else if (this.p1.state === 'ko' || this.p2.state === 'ko') {
          this.state = 'ko';
          this.koT = 0;
          this.koWinner = this.p1.state === 'ko' ? this.p2 : this.p1;
          this.setBanner('K.O.!', '', 110);
          this.sfx.ko();
          this.shake = 14;
        }
      }
    } else if (this.state === 'ko') {
      this.koT += 1;
      if (this.slowmo > 0) {
        // KO slow-mo: world runs at half speed — on alternate ticks only
        // particles update; fighters freeze. koT still advances every tick
        // so the KO -> finishRound flow keeps its exact 115-tick timing.
        this.slowmo -= 1;
        if (this.frame % 2 === 0) {
          this.p1.update();
          this.p2.update();
        }
        this.particles.update(1);
      } else {
        this.p1.update();
        this.p2.update();
        this.particles.update(1);
      }
      if (this.koT >= 115) {
        this._finishKoPause();
      }
    } else if (this.state === 'win') {
      this.p1.update();
      this.p2.update();
      this.particles.update(1);
      if (
        inp.justPressed(KEYS.menu.rematch) ||
        this.clickedButton(UI.REMATCH_BTN)
      ) {
        this.sfx.click();
        this.startMatch();
      } else if (
        inp.justPressed(KEYS.menu.menu) ||
        this.clickedButton(UI.MENU_BTN)
      ) {
        this.sfx.click();
        this.state = 'menu';
        this.winner = null;
        this.clearBanner();
      }
    }

    this.render();
    inp.endFrame();
  }

  onTimeout() {
    const [a, b] = this.fighters;
    if (a.hp === b.hp) {
      // Draw: replay the round, no win awarded.
      this.setBanner('TIME UP — DRAW', 'ROUND REPLAYED', 90);
      this.state = 'ko';
      this.koT = 0;
      this.koWinner = null;
      // Reuse the ko pause, then restart the same round.
      this._timeoutDraw = true;
      return;
    }
    const winner = a.hp > b.hp ? a : b;
    this.setBanner('TIME UP', `${winner.name} TAKES THE ROUND`, 100);
    this.state = 'ko';
    this.koT = 0;
    this.koWinner = winner;
    this._timeoutDraw = false;
  }

  // Finish a timeout-draw pause by restarting the same round.
  _finishKoPause() {
    if (this._timeoutDraw) {
      this._timeoutDraw = false;
      this.startRound();
      return;
    }
    if (this.koWinner) this.finishRound(this.koWinner);
  }

  updateProjectiles() {
    for (const p of this.projectiles) p.update();
    this.projectiles = this.projectiles.filter(
      (p) => !p.dead && p.x > -80 && p.x < CFG.W + 80,
    );
  }

  clickedButton(btn) {
    const inp = this.input;
    return (
      inp.clicked &&
      inp.clickX >= btn.x &&
      inp.clickX <= btn.x + btn.w &&
      inp.clickY >= btn.y &&
      inp.clickY <= btn.y + btn.h
    );
  }

  // ---- render (fixed order) ----

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, CFG.W, CFG.H);
    // Deterministic shake (sin/cos of frame — no Math.random in gameplay).
    if (this.shake > 0.3) {
      const t = this.frame * 1.7;
      ctx.translate(
        Math.sin(t) * this.shake * 0.5,
        Math.cos(t * 1.3) * this.shake * 0.4,
      );
    }
    drawStage(ctx, this.frame, this.seed);
    drawFighter(ctx, this.p1, this.frame);
    drawFighter(ctx, this.p2, this.frame);
    for (const p of this.projectiles) drawProjectile(ctx, p);
    this.particles.draw(ctx);
    ctx.restore();

    if (this.state === 'menu') {
      drawMenu(ctx, this);
    } else if (this.state === 'win') {
      drawWin(ctx, this);
    } else {
      drawHUD(ctx, this);
    }

    // White-flash overlay (combat sets game.flash on hits): full-canvas
    // white, fading with remaining frames; consumed one frame per render.
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, this.flash * 0.06);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CFG.W, CFG.H);
      ctx.restore();
      this.flash -= 1;
    }
  }
}

// ---- boot ----

function boot() {
  const canvas = document.getElementById('game');
  if (!canvas) return null;
  canvas.width = CFG.W;
  canvas.height = CFG.H;
  const game = new Game(canvas);

  // Expose for shots.js (deterministic staged screenshots) and debugging.
  // shots.js replaces window.__LT.setShot with its own implementation, or
  // defines window.__LTShot; the stub below just delegates to it.
  window.__LT = {
    game,
    setShot(name, seed) {
      if (typeof window.__LTShot === 'function') {
        return window.__LTShot(name, seed);
      }
      return false;
    },
  };

  // Deterministic staged screenshots: ?shot=<name>&seed=<n> freezes one
  // frame via shots.js (loaded separately; defines window.__LTShot).
  // Without shots.js, or without ?shot=, the game loops normally.
  const q = params();
  const shotName = q.get('shot');
  if (shotName && typeof window.__LTShot === 'function') {
    window.__LTShot(game, shotName, q.get('seed'));
    game.render();
    return game; // frozen: do NOT start the rAF loop
  }

  // Fixed 60Hz loop with an accumulator (renders at display rate).
  let last = performance.now();
  let acc = 0;
  const STEP = 1000 / CFG.FPS;
  function loop(now) {
    acc += Math.min(now - last, 100);
    last = now;
    while (acc >= STEP) {
      acc -= STEP;
      game.tick();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return game;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
