// hud.js — health bars, timer, pips, Surge meters, banners, menu, win screen.
// Art-brief locked: all HUD text >=16px bold system sans, white on dark
// #14161F chips (or dark text on gold). Health: Bryn #FFD166, Mire #2EC4B6,
// low (<30%) #E5484D for both. Surge fill is gold #FFD166 for BOTH fighters
// (one Surge colour, one meaning). Block blue #4A90D9 lives in particles.js.
// Banners come from game.banners[0] {main, sub, t, dur}; K.O.! is 120px gold.
// Timer is game.timer in FRAMES (60s = 3600). Combo chip: drawn from the
// real game.combo { who, count, t, damage } (combat.js tracks it, main.js
// ages it) when count >= 2 — never faked. Damage is the summed real damage
// of the combo's clean hits (registerCombo in combat.js).
// Menu/win buttons are drawn at EXACTLY the UI rects in config.js
// (main.js click zones use the same rects).
import { CFG, UI } from './config.js';

const W = (CFG && CFG.W) || 1280;
const H = (CFG && CFG.H) || 720;
const DARK = '#14161F';
const WHITE = '#FFFFFF';
const GOLD = '#FFD166';
const GOLD_DARK = '#D9A441';
const TEAL = '#2EC4B6';
const RED = '#E5484D';
const MUTED = '#9AA3B2';
const FONT = 'sans-serif';

function barColor(f, isBryn) {
  const frac = (f.hp ?? 100) / (f.maxHp ?? 100);
  if (frac < 0.3) return RED;
  return isBryn ? GOLD : TEAL;
}

function chipRect(ctx, x, y, w, h, fill, stroke, lw) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || 3;
    ctx.stroke();
  }
}

function healthBar(ctx, f, x, isBryn) {
  const y = 44, w = 420, h = 28;
  // 4px dark border
  ctx.fillStyle = DARK;
  ctx.fillRect(x, y, w, h);
  const frac = Math.max(0, Math.min(1, (f.hp ?? 100) / (f.maxHp ?? 100)));
  const innerW = 412;
  const fillW = Math.round(innerW * frac);
  ctx.fillStyle = barColor(f, isBryn);
  if (isBryn) {
    // depletes right-to-left toward centre: fill anchored at the left
    ctx.fillRect(x + 4, y + 4, fillW, h - 8);
  } else {
    // depletes left-to-right toward centre: fill anchored at the right
    ctx.fillRect(x + w - 4 - fillW, y + 4, fillW, h - 8);
  }
}

function surgeMeter(ctx, f, isBryn) {
  const y = 88, h = 16, mw = 350;
  const mx = isBryn ? 112 : 818;
  const lx = isBryn ? 40 : 1240;
  const frac = Math.max(0, Math.min(1, (f.surge ?? 0) / (f.maxSurge ?? 100)));
  const full = frac >= 1;
  // track
  ctx.fillStyle = DARK;
  ctx.fillRect(mx, y, mw, h);
  // gold fill for BOTH fighters; glow at full
  ctx.save();
  if (full) {
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = GOLD;
  ctx.fillRect(mx, y, Math.round(mw * frac), h);
  ctx.restore();
  // label left of the meter (right side mirrored)
  ctx.font = 'bold 16px ' + FONT;
  ctx.fillStyle = full ? GOLD : WHITE;
  ctx.textAlign = isBryn ? 'left' : 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('SURGE', lx, y + h / 2);
  // SURGE READY chip below the pips when full
  if (full) {
    const cw = 150, ch = 26, cy = 140;
    const cx = isBryn ? 40 : 1240 - cw;
    chipRect(ctx, cx, cy, cw, ch, GOLD, null);
    ctx.fillStyle = DARK;
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('SURGE READY', cx + cw / 2, cy + ch / 2 + 1);
  }
}

function roundPips(ctx, f, isBryn) {
  const y = 122, r = 9;
  const xs = isBryn ? [49, 75] : [1231, 1205];
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.arc(xs[i], y, r, 0, Math.PI * 2);
    if ((f.wins || 0) > i) {
      ctx.fillStyle = GOLD;
      ctx.fill();
    } else {
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function moveChip(ctx, f) {
  if (!f.move || f.moveT == null) return;
  const m = f.move;
  const startup = m.startup != null ? m.startup : 8;
  const active = m.active != null ? m.active : 5;
  if (f.moveT < startup || f.moveT >= startup + active) return;
  const name = String(m.name || m.id || '').toUpperCase();
  if (!name) return;
  // Frame-data chip: name + the move's REAL frame data from moves.js
  // (reach / startup / active / recovery — never invented on-block
  // numbers). A projectile's reach is Infinity in the def, rendered
  // honestly as FULL SCREEN. Three lines keep the chip narrow enough to
  // sit clear of the fighters at waist height and stay legible at ~300px.
  const recovery = m.recovery != null ? m.recovery : 0;
  const reach = m.reach === Infinity ? 'FULL SCREEN' : String(m.reach != null ? m.reach : '—');
  const line1 = 'REACH ' + reach + ' · STARTUP ' + startup + 'F';
  const line2 = 'ACTIVE ' + active + 'F · RECOVERY ' + recovery + 'F';
  ctx.font = 'bold 18px ' + FONT;
  const wName = ctx.measureText(name).width;
  ctx.font = 'bold 16px ' + FONT;
  const w1 = ctx.measureText(line1).width;
  const w2 = ctx.measureText(line2).width;
  const cw = Math.ceil(Math.max(wName, w1, w2)) + 28;
  const ch = 89; // 12 pad + 18 name + 7 + 16 data + 7 + 16 data + 12 pad
  // P0-2: chips sat ON the ground line under the fighters' feet (cy was
  // f.y + 14, i.e. below the ground line). Now offset outward from the foe,
  // at waist height, clear of feet, body, and spark: the chip's inner edge
  // sits 14px beyond the fighter's half-width (55px).
  const outward = (f.facing || 1) * -1;
  let cx = outward < 0 ? (f.x || 640) - 69 - cw : (f.x || 640) + 69;
  cx = Math.max(8, Math.min(1280 - cw - 8, cx));
  const cy = (f.y || 640) - 110;
  ctx.save();
  ctx.globalAlpha = 0.92;
  chipRect(ctx, cx, cy, cw, ch, DARK, null);
  ctx.restore();
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 18px ' + FONT;
  ctx.fillText(name, cx + cw / 2, cy + 21);
  ctx.font = 'bold 16px ' + FONT;
  ctx.fillText(line1, cx + cw / 2, cy + 46);
  ctx.fillText(line2, cx + cw / 2, cy + 69);
  ctx.textBaseline = 'alphabetic';
}

function drawComboChip(ctx, game) {
  const c = game.combo;
  if (!c || c.count < 2 || !(c.t > 0)) return;
  const label = c.count + ' HITS · ' + (c.damage || 0) + ' DMG';
  ctx.font = 'bold 28px ' + FONT;
  const tw = ctx.measureText(label).width;
  const cw = tw + 32, ch = 40;
  const cy = 170; // below the health bar, near the top, clear of meters/pips
  // P0-2: was anchored at the owner's side (cx 40 for p1), which put it
  // over the lighthouse tower; the midpoint anchor put it over Bryn's
  // raised helmet/hammer in the cover. Now anchored left of the midpoint,
  // under the timer row: right of the lighthouse (ends x 114), left of
  // both fighters, near the hit without covering anyone.
  const f1 = game.fighters && game.fighters[0];
  const f2 = game.fighters && game.fighters[1];
  const midX = f1 && f2 ? (f1.x + f2.x) / 2 : 640;
  const cx = midX - cw / 2 - 320;
  chipRect(ctx, cx, cy, cw, ch, GOLD, GOLD_DARK, 3);
  ctx.fillStyle = DARK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx + cw / 2, cy + ch / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawBanner(ctx, game) {
  const b = game.banners && game.banners[0];
  if (!b || !b.main) return;
  const main = String(b.main);
  const sub = b.sub ? String(b.sub) : '';
  // fade out over the last 12 frames of the banner's life
  let alpha = 1;
  if (b.dur && b.t != null && b.dur - b.t < 12) {
    alpha = Math.max(0, (b.dur - b.t) / 12);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (main === 'K.O.!') {
    // largest text in the set: 120px gold with dark outline, centre screen
    ctx.font = 'bold 120px ' + FONT;
    ctx.lineWidth = 10;
    ctx.strokeStyle = DARK;
    ctx.strokeText(main, 640, 320);
    ctx.fillStyle = GOLD;
    ctx.fillText(main, 640, 320);
  } else {
    const goldMain = /SURGE|K\.O\./.test(main);
    // P0-3: was 64px centred at y 300 — the chip covered both fighters'
    // heads/torsos. Now 48px, chip top at y 120 (just under the timer),
    // clear of the fighters' heads.
    ctx.font = 'bold 48px ' + FONT;
    const tw = ctx.measureText(main).width;
    let subW = 0;
    if (sub) {
      ctx.font = 'bold 26px ' + FONT;
      subW = ctx.measureText(sub).width;
    }
    const cw = Math.max(tw, subW) + 56;
    const ch = sub ? 104 : 72;
    const cx = 640 - cw / 2;
    const cy = 120;
    ctx.globalAlpha = alpha * 0.92;
    chipRect(ctx, cx, cy, cw, ch, DARK, null);
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 48px ' + FONT;
    ctx.fillStyle = goldMain ? GOLD : WHITE;
    ctx.fillText(main, 640, sub ? cy + 34 : cy + ch / 2 + 2);
    if (sub) {
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillStyle = WHITE;
      ctx.fillText(sub, 640, cy + 80);
    }
  }
  ctx.restore();
}

export function drawHUD(ctx, game) {
  const fighters = game.fighters || [];
  const p1 = fighters[0] || { hp: 100, maxHp: 100, surge: 0, maxSurge: 100, wins: 0, name: 'BRYN', id: 'p1' };
  const p2 = fighters[1] || { hp: 100, maxHp: 100, surge: 0, maxSurge: 100, wins: 0, name: 'MIRE', id: 'p2' };

  // --- names (28px bold) ---
  ctx.font = 'bold 28px ' + FONT;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'left';
  ctx.fillText(p1.name || 'BRYN', 40, 36);
  ctx.textAlign = 'right';
  ctx.fillText(p2.name || 'MIRE', 1240, 36);

  // --- health bars (420x28, 4px dark border) ---
  healthBar(ctx, p1, 40, true);
  healthBar(ctx, p2, 820, false);

  // --- timer chip 110x72, 56px bold, centre top ---
  const frames = game.timer != null ? game.timer : 3600;
  const secs = Math.max(0, Math.ceil(frames / 60));
  const timerText = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  ctx.fillStyle = DARK;
  ctx.fillRect(585, 44, 110, 72);
  ctx.font = 'bold 56px ' + FONT;
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(timerText, 640, 82);
  // ROUND n label above the timer chip
  if (game.round != null) {
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillStyle = WHITE;
    ctx.fillText('ROUND ' + game.round, 640, 32);
  }

  // --- Surge meters + round pips ---
  surgeMeter(ctx, p1, true);
  surgeMeter(ctx, p2, false);
  roundPips(ctx, p1, true);
  roundPips(ctx, p2, false);

  // --- move-name chips at the attacker's feet (active frames only) ---
  moveChip(ctx, p1);
  moveChip(ctx, p2);

  // --- combo chip ("N HITS · D DMG", real count + summed real damage) ---
  drawComboChip(ctx, game);

  // --- centre banner (ROUND n / FIGHT! / K.O.! / TIME UP / SURGE CLASH!) ---
  drawBanner(ctx, game);

  // --- footer: one controls line, 16px muted (suppressed by shots.js) ---
  if (!game.hideFooter) {
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('P1  A/D MOVE · F LIGHT · G HEAVY · H SPECIAL', 40, 708);
    ctx.textAlign = 'right';
    ctx.fillText('P2  ←/→ MOVE · , LIGHT · . HEAVY · / SPECIAL', 1240, 708);
  }
}

export function drawMenu(ctx, game) {
  // dim the stage + idle fighters behind the menu
  ctx.fillStyle = 'rgba(20,22,31,0.80)';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // title + subtitle
  ctx.font = 'bold 84px ' + FONT;
  ctx.fillStyle = GOLD;
  ctx.fillText('LANTERN & TIDE', 640, 118);
  ctx.font = '30px ' + FONT;
  ctx.fillStyle = WHITE;
  ctx.fillText('Duel on the Drowned Lighthouse', 640, 162);

  // fighter names
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillStyle = GOLD;
  ctx.fillText('BRYN — Lantern Knight', 320, 216);
  ctx.fillStyle = TEAL;
  ctx.fillText('MIRE — Tidecaller', 960, 216);

  // controls — exact list (engine: 4th move = Special while holding Block)
  ctx.font = '20px ' + FONT;
  ctx.textAlign = 'left';
  const p1Lines = [
    'A / D — Move',
    'W — Jump',
    'S — Block (hold)',
    'F — Light (jab)',
    'G — Heavy (sweep)',
    'H — Special (slam)',
    'S + H — Launcher',
  ];
  const p2Lines = [
    '← / → — Move',
    '↑ — Jump',
    '↓ — Block (hold)',
    ', — Light (flick)',
    '. — Heavy (sweep)',
    '/ — Special (shot)',
    '↓ + / — Geyser',
  ];
  ctx.fillStyle = WHITE;
  p1Lines.forEach((line, i) => ctx.fillText(line, 170, 252 + i * 28));
  p2Lines.forEach((line, i) => ctx.fillText(line, 710, 252 + i * 28));

  // global keys
  ctx.textAlign = 'center';
  ctx.font = '20px ' + FONT;
  ctx.fillStyle = MUTED;
  ctx.fillText('ENTER start · R rematch · M mute', 640, 448);

  // START button at the exact UI rect (main.js click zone)
  const b = UI.START_BTN;
  chipRect(ctx, b.x, b.y, b.w, b.h, GOLD, GOLD_DARK, 3);
  ctx.font = 'bold 30px ' + FONT;
  ctx.fillStyle = DARK;
  ctx.textBaseline = 'middle';
  ctx.fillText('START', b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  ctx.font = '24px ' + FONT;
  ctx.fillStyle = WHITE;
  ctx.fillText('CLICK OR PRESS ENTER TO START', 640, 578);
}

export function drawWin(ctx, game) {
  // Fighters are already drawn by main.js render() (winner in 'win' pose,
  // loser 'down'/'ko'), so this draws only the win line + buttons — no
  // full-screen dim, so the victory/down contrast stays visible.
  const fighters = game.fighters || [];
  let winner = game.winner || null;
  if (typeof winner === 'string') {
    winner = fighters.find((f) => f.id === winner) || fighters[0] || null;
  }
  if (!winner) return;
  const loser = fighters.find((f) => f !== winner) || { wins: 0 };
  const score = (winner.wins || 0) + ' — ' + (loser.wins || 0);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // P0-5: K.O.! banner — the win screen previously showed NO K.O.! at all
  // (main.js renders drawWin, not drawHUD, so the staged K.O.! banner was
  // never drawn). 120px gold with dark outline, centre screen; the staged
  // fighters stand clear of it (Bryn left at x 220, Mire downed right).
  ctx.font = 'bold 120px ' + FONT;
  ctx.lineWidth = 10;
  ctx.strokeStyle = DARK;
  ctx.strokeText('K.O.!', 640, 300);
  ctx.fillStyle = GOLD;
  ctx.fillText('K.O.!', 640, 300);

  // win line: gold on dark chip, centre top
  const main = (winner.name || 'BRYN') + ' WINS';
  ctx.font = 'bold 72px ' + FONT;
  const tw = ctx.measureText(main).width;
  const cw = tw + 64, ch = 96;
  chipRect(ctx, 640 - cw / 2, 64, cw, ch, DARK, null);
  ctx.fillStyle = GOLD;
  ctx.fillText(main, 640, 64 + ch / 2 + 2);

  // score + rematch hint
  ctx.font = '24px ' + FONT;
  ctx.fillStyle = WHITE;
  ctx.fillText(score + '  ·  PRESS R FOR REMATCH', 640, 192);

  // buttons at the exact UI rects (main.js click zones)
  const rb = UI.REMATCH_BTN;
  chipRect(ctx, rb.x, rb.y, rb.w, rb.h, GOLD, GOLD_DARK, 3);
  ctx.font = 'bold 24px ' + FONT;
  ctx.fillStyle = DARK;
  ctx.fillText('REMATCH (R)', rb.x + rb.w / 2, rb.y + rb.h / 2 + 1);

  const mb = UI.MENU_BTN;
  chipRect(ctx, mb.x, mb.y, mb.w, mb.h, DARK, GOLD, 3);
  ctx.fillStyle = WHITE;
  ctx.fillText('MENU', mb.x + mb.w / 2, mb.y + mb.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}
