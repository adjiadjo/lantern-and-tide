// sprites.js — procedural canvas fighters for LANTERN & TIDE.
// Zero external assets: every fighter is drawn from primitives
// (rounded rects, arcs, paths). Silhouette first, detail second.
// Coordinate contract: f.x = fighter centre-x, f.y = feet y (ground).
// f.facing 1 = faces right, -1 = faces left (mirrored with ctx.scale).
// f.w/f.h = 110x300 from the engine; Bryn is drawn at 0.93x visual
// height (~279px) and Mire at 1.05x (~315px) per the art brief.
// `now` is the FRAME COUNT (60fps) from main.js, converted to ms inside.
// Poses driven by f.state + f.move + f.moveT.
// Move phases: windup = moveT < startup; active = startup..startup+active;
// recovery = beyond. Move kind is matched from f.move.id/name/kind.
import { CFG, COLORS } from './config.js';

const GOLD = '#D9A441';
const GOLD_L = '#FFD166';
const CHAR = '#3D3D3D'; // P0-1 fix: lightened from #2B2B2B so Bryn's dark mass reads against the dark sea/ground (art-brief charcoal overridden by the visual-fix task)
const TEAL = '#2EC4B6';
const INDIGO = '#1B2A4A';
const FOAM = '#A8E6CF';
const AMBER = '#F4A261';
const WHITE = '#FFFFFF';
const OFFWHITE = '#F5EFE0'; // face / hands only, small area
const BLOCK_BLUE = '#4A90D9'; // reserved for block/guard only

// ---- small drawing helpers (local coords: origin at feet centre, +x = facing, y up is negative) ----
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function seg(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function colorsFor(f) {
  // Engine passes COLORS.BRYN {gold,bright,charcoal,trim} /
  // COLORS.MIRE {teal,indigo,foam,deep}; accept that shape too.
  if (f.colors && f.colors.gold) {
    return { main: GOLD, light: GOLD_L, dark: CHAR, accent: AMBER };
  }
  if (f.colors && f.colors.teal) {
    return { main: TEAL, light: FOAM, dark: INDIGO, accent: FOAM };
  }
  if (f.colors && f.colors.main) return f.colors;
  if (f.id === 'bryn' || f.id === 'p1' || (f.name && /bryn/i.test(f.name))) {
    return { main: GOLD, light: GOLD_L, dark: CHAR, accent: AMBER };
  }
  return { main: TEAL, light: FOAM, dark: INDIGO, accent: FOAM };
}

function moveKind(f) {
  const m = f.move;
  if (!m) return '';
  const s = String(m.id || m.name || m.kind || m).toLowerCase();
  if (s.includes('slam') || s.includes('crash') || s.includes('eruption')) return 'slam';
  if (s.includes('geyser')) return 'geyser';
  if (s.includes('launcher') || s.includes('uppercut') || s.includes('skyward')) return 'launcher';
  if (s.includes('sweep')) return 'sweep';
  if (s.includes('flick') || s.includes('whip')) return 'flick';
  if (s.includes('shot') || s.includes('triple') || s.includes('projectile')) return 'shot';
  if (s.includes('jab') || s.includes('light') || s.includes('punch')) return 'jab';
  return 'jab';
}

function movePhase(f) {
  const m = f.move || {};
  const t = f.moveT || 0;
  const startup = m.startup != null ? m.startup : 8;
  const active = m.active != null ? m.active : 5;
  if (t < startup) return 'windup';
  if (t < startup + active) return 'active';
  return 'recovery';
}

// ---- pose construction ----
// pose fields (local coords, facing right):
//   yOff: whole-body vertical offset (negative = airborne)
//   hipY: hip height (negative = above feet; crouch raises it toward 0)
//   lean: shoulder x-offset (positive = leaning toward foe)
//   legF/legB: { knee:[x,y], foot:[x,y] }
//   shoulder: [x,y], head: [x,y]
//   armF/armB: { elbow:[x,y], hand:[x,y] }
//   weapon: { type:'hammer'|'trident', hx, hy, angle, twoHand }
//   shield: null | { x, y } (block guard position)
//   extras: [{ type:'whip', pts:[[x,y]..] } | { type:'geyser' }]
function basePose(isBryn) {
  return {
    yOff: 0, hipY: -115, lean: 4,
    legF: { knee: [18, -60], foot: [26, 0] },
    legB: { knee: [-16, -58], foot: [-24, 0] },
    shoulder: [4, -208], head: [8, -238],
    armF: { elbow: [26, -180], hand: [34, -140] },
    armB: { elbow: [-22, -178], hand: [-28, -138] },
    weapon: null, shield: null, extras: [],
  };
}

function poseFor(f, now) {
  const isBryn = colorsFor(f).main === GOLD;
  const p = basePose(isBryn);
  const state = String(f.state || 'idle').toLowerCase();
  p.state = state;
  const attacking = f.move && (state === 'attack' || f.moveT != null);
  const bob = Math.sin(now / 320) * 3;

  if (attacking) {
    const kind = moveKind(f);
    const phase = movePhase(f);
    // --- BRYN moves ---
    if (kind === 'jab') {
      if (phase === 'windup') { p.lean = -6; p.armF = { elbow: [14, -178], hand: [2, -168] }; }
      else if (phase === 'active') {
        p.lean = 22; p.legF.foot = [52, 0]; p.legF.knee = [34, -58];
        p.armF = { elbow: [58, -186], hand: [108, -186] }; // straight arm forward
        p.armB = { elbow: [-26, -176], hand: [-40, -150] };
      } else { p.lean = 6; p.hipY = -107; p.armF = { elbow: [40, -180], hand: [62, -172] }; }
      p.weapon = { type: 'hammer', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: phase === 'active' ? 0.15 : 0.9, twoHand: false };
    } else if (kind === 'sweep') {
      p.hipY = -62; p.lean = 26; // deep low crouch
      p.legF = { knee: [48, -32], foot: [98, 0] }; // leg sweeping low, extended
      p.legB = { knee: [-30, -30], foot: [-52, 0] };
      p.shoulder = [26, -158]; p.head = [30, -186];
      if (phase === 'windup') { p.armF = { elbow: [30, -140], hand: [10, -120] }; }
      else { p.armF = { elbow: [52, -118], hand: [96, -52] }; } // arm sweeping low
      p.weapon = { type: 'hammer', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: 1.35, twoHand: false };
    } else if (kind === 'launcher') {
      if (phase === 'windup') { p.hipY = -92; p.lean = -8; p.armF = { elbow: [20, -170], hand: [26, -128] }; p.weapon = { type: 'hammer', hx: 26, hy: -128, angle: 2.4, twoHand: false }; }
      else if (phase === 'active') {
        p.yOff = -16; p.lean = -10; p.legB.foot = [-24, -14]; // rising off the back foot
        p.armF = { elbow: [18, -252], hand: [26, -312] }; // arm punching straight up
        p.armB = { elbow: [-28, -180], hand: [-44, -150] };
        p.weapon = { type: 'hammer', hx: 26, hy: -312, angle: -0.2, twoHand: false };
      } else { p.hipY = -100; p.lean = 4; p.armF = { elbow: [24, -182], hand: [30, -150] }; p.weapon = { type: 'hammer', hx: 30, hy: -150, angle: 1.2, twoHand: false }; }
    } else if (kind === 'slam') {
      if (phase === 'windup') {
        p.yOff = -72; p.lean = -6; // airborne, hammer cocked overhead, both hands up
        p.legF = { knee: [22, -72], foot: [30, -34] }; p.legB = { knee: [-18, -68], foot: [-26, -38] };
        p.armF = { elbow: [6, -268], hand: [14, -312] }; p.armB = { elbow: [-14, -264], hand: [-8, -306] };
        p.weapon = { type: 'hammer', hx: 4, hy: -318, angle: -0.5, twoHand: true };
      } else if (phase === 'active') {
        p.yOff = -26; p.lean = 24; p.hipY = -104; // descending onto the foe, feet just off the ground
        p.legF = { knee: [42, -56], foot: [64, -6] }; p.legB = { knee: [-26, -54], foot: [-42, -10] };
        p.armF = { elbow: [56, -228], hand: [104, -196] }; p.armB = { elbow: [36, -222], hand: [88, -192] };
        p.weapon = { type: 'hammer', hx: 110, hy: -190, angle: 0.9, twoHand: true }; // hammer crashing down forward
      } else { p.hipY = -88; p.lean = 14; p.armF = { elbow: [30, -180], hand: [44, -130] }; p.weapon = { type: 'hammer', hx: 44, hy: -130, angle: 1.5, twoHand: false }; }
    }
    // --- MIRE moves ---
    else if (kind === 'flick') {
      if (phase === 'windup') { p.lean = -10; p.armF = { elbow: [8, -180], hand: [-6, -172] }; }
      else if (phase === 'active') {
        p.lean = 28; p.legF.foot = [58, 0]; p.legF.knee = [38, -58];
        p.armF = { elbow: [78, -192], hand: [148, -192] }; // long whip arm, fully extended
        p.extras.push({ type: 'whip', pts: [[148, -192], [185, -178], [222, -188], [248, -168]] }); // water whip curling past the hand
      } else { p.lean = 8; p.armF = { elbow: [44, -184], hand: [84, -180] }; }
      p.weapon = { type: 'trident', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: phase === 'active' ? 0.05 : 0.6, twoHand: false };
    } else if (kind === 'sweep') {
      p.hipY = -66; p.lean = 24; // low crouch, trident slashing low
      p.legF = { knee: [46, -34], foot: [92, 0] };
      p.legB = { knee: [-28, -32], foot: [-48, 0] };
      p.shoulder = [24, -160]; p.head = [28, -188];
      p.armF = phase === 'windup' ? { elbow: [28, -142], hand: [6, -122] } : { elbow: [50, -120], hand: [94, -56] };
      p.weapon = { type: 'trident', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: 1.25, twoHand: false };
    } else if (kind === 'geyser') {
      if (phase === 'windup') { p.hipY = -92; p.lean = -6; p.armF = { elbow: [18, -172], hand: [22, -130] }; }
      else if (phase === 'active') {
        p.yOff = -38; p.lean = -8; // rising with the water column
        p.legF = { knee: [20, -70], foot: [28, -30] }; p.legB = { knee: [-16, -68], foot: [-24, -34] };
        p.armF = { elbow: [16, -254], hand: [22, -306] }; // arm thrust skyward
        p.extras.push({ type: 'geyser' });
      } else { p.hipY = -102; p.armF = { elbow: [22, -182], hand: [28, -148] }; }
      p.weapon = { type: 'trident', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: phase === 'active' ? -1.35 : 0.7, twoHand: false };
    } else if (kind === 'shot') {
      if (phase === 'windup') { p.lean = -12; p.armF = { elbow: [6, -180], hand: [-14, -176] }; p.armB = { elbow: [-24, -178], hand: [-38, -150] }; }
      else if (phase === 'active') {
        p.lean = 26; p.legF.foot = [56, 0]; p.legF.knee = [36, -58];
        p.armF = { elbow: [56, -186], hand: [104, -186] }; // trident thrust straight forward
        p.armB = { elbow: [-30, -176], hand: [-46, -146] };
      } else { p.lean = 6; p.armF = { elbow: [36, -182], hand: [58, -172] }; }
      p.weapon = { type: 'trident', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: phase === 'active' ? 0 : 0.8, twoHand: false };
    }
    // generic fallback attack: straight punch
    if (!p.weapon) {
      p.lean = 18; p.armF = { elbow: [56, -186], hand: [102, -186] };
      p.weapon = { type: isBryn ? 'hammer' : 'trident', hx: 102, hy: -186, angle: 0.1, twoHand: false };
    }
    // shoulder/head follow the lean + crouch
    p.shoulder[0] = p.lean; p.shoulder[1] = p.hipY - 93;
    p.head = [p.lean + 4, p.hipY - 123];
    return p;
  }

  // --- non-attack states ---
  if (state === 'walk' || state === 'run') {
    const s = Math.sin(now / 130);
    const c = Math.cos(now / 130);
    p.legF = { knee: [14 + s * 12, -60], foot: [24 + s * 22, -Math.max(0, c) * 10] };
    p.legB = { knee: [-14 - s * 12, -60], foot: [-24 - s * 22, -Math.max(0, -c) * 10] };
    p.armF = { elbow: [26 - s * 8, -180], hand: [32 - s * 14, -142] };
    p.armB = { elbow: [-22 + s * 8, -178], hand: [-28 + s * 14, -140] };
    p.lean = 10;
  } else if (state === 'jump' || state === 'air' || state === 'airborne') {
    p.yOff = -52; p.lean = 6;
    p.legF = { knee: [24, -72], foot: [32, -32] }; // tucked legs
    p.legB = { knee: [-16, -68], foot: [-26, -36] };
    p.armF = { elbow: [28, -196], hand: [36, -232] };
    p.armB = { elbow: [-24, -192], hand: [-32, -226] };
  } else if (state === 'block' || state === 'blocking' || state === 'guard') {
    p.hipY = -102; p.lean = -14; // braced, leaning away
    p.legF = { knee: [30, -52], foot: [48, 0] }; p.legB = { knee: [-26, -50], foot: [-46, 0] };
    p.shield = { x: 62, y: -168 };
    p.armF = { elbow: [34, -182], hand: [56, -172] };
    p.armB = { elbow: [-20, -176], hand: [-6, -160] };
    p.shoulder = [-14, -195]; p.head = [-10, -225];
    // Bryn: hammer stays in the back hand, head down; shield is front.
    // Mire: trident held cross-body (no water disc — the blue arc is the shield).
    p.weapon = isBryn
      ? { type: 'hammer', hx: -6, hy: -160, angle: 1.9, twoHand: false }
      : { type: 'trident', hx: 56, hy: -172, angle: 1.15, twoHand: false };
  } else if (state === 'hit' || state === 'hurt' || state === 'hitstun' || state === 'stagger') {
    p.hipY = -108; p.lean = -30; // recoil lean back, arms flung up/back
    p.legF = { knee: [10, -58], foot: [14, 0] }; p.legB = { knee: [-22, -56], foot: [-38, 0] };
    p.armF = { elbow: [10, -210], hand: [-6, -252] };
    p.armB = { elbow: [-30, -206], hand: [-48, -246] };
    p.shoulder = [-30, -201]; p.head = [-34, -231];
  } else if (state === 'win' || state === 'victory') {
    p.yOff = -6 - Math.abs(Math.sin(now / 260)) * 6; // small victory bounce
    p.lean = 0;
    if (isBryn) {
      p.armF = { elbow: [20, -252], hand: [34, -316] }; // hammer raised high
      p.armB = { elbow: [-24, -240], hand: [-40, -296] }; // lantern held high
      p.weapon = { type: 'hammer', hx: 34, hy: -316, angle: -0.35, twoHand: false };
      p.extras.push({ type: 'lanternraise', x: -40, y: -296 });
    } else {
      p.armF = { elbow: [16, -254], hand: [24, -318] }; // trident raised vertical
      p.armB = { elbow: [-26, -190], hand: [-52, -160] }; // other arm out to the side
      p.weapon = { type: 'trident', hx: 24, hy: -318, angle: -1.45, twoHand: false };
      p.extras.push({ type: 'waterswirl' });
    }
  } else {
    // idle: subtle bob, relaxed guard
    p.yOff = bob;
    p.armF = { elbow: [26, -180], hand: [34, -140 + bob * 0.5] };
    p.armB = { elbow: [-22, -178], hand: [-28, -138 + bob * 0.5] };
  }
  if (!p.weapon && !attacking) {
    // resting weapon: hammer head-down at Bryn's side, trident upright for Mire
    p.weapon = isBryn
      ? { type: 'hammer', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: 1.9, twoHand: false }
      : { type: 'trident', hx: p.armF.hand[0], hy: p.armF.hand[1], angle: 0.25, twoHand: false };
  }
  return p;
}

// ---- per-fighter body rendering ----
function drawLegs(ctx, p, c, isBryn) {
  const w = isBryn ? 17 : 12;
  if (isBryn) {
    // P0-1 gold rim light: a wider gold underlay behind each dark leg seg,
    // so Bryn's legs read against the dark ground instead of merging into it.
    seg(ctx, 0, p.hipY, p.legB.knee[0], p.legB.knee[1], w + 7, GOLD);
    seg(ctx, p.legB.knee[0], p.legB.knee[1], p.legB.foot[0], p.legB.foot[1], w + 5, GOLD);
    seg(ctx, 0, p.hipY, p.legF.knee[0], p.legF.knee[1], w + 7, GOLD);
    seg(ctx, p.legF.knee[0], p.legF.knee[1], p.legF.foot[0], p.legF.foot[1], w + 5, GOLD);
  }
  seg(ctx, 0, p.hipY, p.legB.knee[0], p.legB.knee[1], w, c.dark);
  seg(ctx, p.legB.knee[0], p.legB.knee[1], p.legB.foot[0], p.legB.foot[1], w - 2, c.dark);
  seg(ctx, 0, p.hipY, p.legF.knee[0], p.legF.knee[1], w, c.dark);
  seg(ctx, p.legF.knee[0], p.legF.knee[1], p.legF.foot[0], p.legF.foot[1], w - 2, c.dark);
  // boots
  dot(ctx, p.legF.foot[0] + 6, p.legF.foot[1] - 4, 9, isBryn ? GOLD : TEAL);
  dot(ctx, p.legB.foot[0] + 4, p.legB.foot[1] - 4, 8, isBryn ? GOLD : TEAL);
}

function drawTorso(ctx, p, c, isBryn) {
  const w = isBryn ? 96 : 62;
  if (isBryn) {
    // P0-1 gold rim light: wider gold underlay behind the dark torso mass.
    seg(ctx, 0, p.hipY, p.shoulder[0], p.shoulder[1], w + 12, GOLD);
  }
  seg(ctx, 0, p.hipY, p.shoulder[0], p.shoulder[1], w, isBryn ? CHAR : TEAL);
  if (isBryn) {
    // gold chest plate + belt (narrower than the torso so charcoal shows)
    seg(ctx, -6, p.hipY - 52, p.shoulder[0] + 4, p.shoulder[1] + 18, w - 52, GOLD);
    seg(ctx, -w / 2 + 8, p.hipY - 6, w / 2 - 4, p.hipY - 6, 10, GOLD);
    // broad shoulder pads
    dot(ctx, p.shoulder[0] + 6, p.shoulder[1] + 4, 20, GOLD);
    dot(ctx, p.shoulder[0] - 30, p.shoulder[1] + 6, 16, GOLD);
  } else {
    // indigo sash + foam trim, robe flare over the hips
    seg(ctx, -w / 2 + 4, p.hipY - 8, w / 2 - 2, p.hipY - 8, 12, INDIGO);
    seg(ctx, -w / 2 + 2, p.hipY - 44, w / 2, p.hipY - 44, 4, FOAM);
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 2, p.hipY - 10);
    ctx.lineTo(w / 2 + 10, p.hipY - 10);
    ctx.lineTo(w / 2 + 22, p.hipY + 62);
    ctx.lineTo(-w / 2 - 16, p.hipY + 62);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHead(ctx, p, c, isBryn) {
  const [hx, hy] = p.head;
  if (isBryn) {
    // gold helmet dome, charcoal face, amber visor slit, tiny lantern crest (no flame)
    dot(ctx, hx, hy, 26, GOLD);
    // P0-1: bright gold ring so the helmet reads as a gold head-circle, not a blob
    ctx.strokeStyle = GOLD_L;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = CHAR;
    ctx.beginPath();
    ctx.arc(hx, hy + 4, 21, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.closePath();
    ctx.fill();
    seg(ctx, hx - 2, hy - 2, hx + 18, hy - 2, 5, AMBER); // visor slit
    rr(ctx, hx - 6, hy - 40, 12, 14, 3);
    ctx.fillStyle = AMBER;
    ctx.fill(); // lantern crest
    dot(ctx, hx, hy - 33, 4, GOLD_L);
  } else {
    // indigo hood, warm off-white face, teal headband
    dot(ctx, hx - 2, hy - 2, 30, INDIGO);
    dot(ctx, hx + 6, hy + 4, 16, OFFWHITE); // face
    seg(ctx, hx - 8, hy - 12, hx + 18, hy - 12, 6, TEAL); // headband
    dot(ctx, hx + 8, hy + 4, 3, INDIGO); // eye
    dot(ctx, hx + 8, hy + 4, 1.5, WHITE);
  }
}

function drawArms(ctx, p, c, isBryn) {
  const w = isBryn ? 14 : 10;
  // back arm first (darker)
  seg(ctx, p.shoulder[0] - 8, p.shoulder[1] + 8, p.armB.elbow[0], p.armB.elbow[1], w, c.dark);
  seg(ctx, p.armB.elbow[0], p.armB.elbow[1], p.armB.hand[0], p.armB.hand[1], w - 2, c.dark);
  dot(ctx, p.armB.hand[0], p.armB.hand[1], 7, OFFWHITE);
  // front arm
  seg(ctx, p.shoulder[0] + 6, p.shoulder[1] + 8, p.armF.elbow[0], p.armF.elbow[1], w, isBryn ? GOLD : TEAL);
  seg(ctx, p.armF.elbow[0], p.armF.elbow[1], p.armF.hand[0], p.armF.hand[1], w - 2, isBryn ? GOLD : TEAL);
  dot(ctx, p.armF.hand[0], p.armF.hand[1], 8, OFFWHITE);
}

function drawWeapon(ctx, p, c, isBryn) {
  const w = p.weapon;
  if (!w) return;
  if (w.type === 'hammer') {
    const hx = w.hx, hy = w.hy;
    const ex = hx + Math.cos(w.angle - Math.PI / 2) * 62;
    const ey = hy + Math.sin(w.angle - Math.PI / 2) * 62;
    // P0-2: handle in GOLD (was charcoal-on-dark, so the head read as a
    // floating detached block). Thin dark centre line keeps the definition.
    seg(ctx, hx, hy, ex, ey, 10, GOLD);
    seg(ctx, hx, hy, ex, ey, 3, CHAR); // handle
    // hammer head: gold block perpendicular to the handle
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(w.angle);
    rr(ctx, -26, -14, 52, 28, 6);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.strokeStyle = GOLD_L;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    if (w.twoHand) {
      seg(ctx, p.armB.hand[0], p.armB.hand[1], hx + (ex - hx) * 0.35, hy + (ey - hy) * 0.35, 9, GOLD);
    }
  } else {
    // trident: long shaft + three prongs
    // P0-4: shaft in TEAL (was dark indigo, so it read as a stray dark pole);
    // prongs bigger and FOAM so the weapon reads as a trident, not a stick.
    const hx = w.hx, hy = w.hy;
    const dx = Math.cos(w.angle - Math.PI / 2), dy = Math.sin(w.angle - Math.PI / 2);
    const ex = hx + dx * 150, ey = hy + dy * 150;
    seg(ctx, hx - dx * 30, hy - dy * 30, ex, ey, 8, TEAL);
    seg(ctx, hx - dx * 30, hy - dy * 30, ex, ey, 2.5, INDIGO);
    for (const off of [-18, 0, 18]) {
      const px = -dy * off, py = dx * off;
      seg(ctx, ex + px * 0.4, ey + py * 0.4, ex + px + dx * 34, ey + py + dy * 34, 6, FOAM);
    }
    dot(ctx, ex, ey, 6, FOAM);
  }
}

function drawShield(ctx, p, c, isBryn) {
  // Bryn's lantern-shield is a LARGE RECTANGULAR mass on his left forearm
  // (brief §b) — carried at his side in idle/walk/jump/hit, raised front
  // when blocking. In attack/win poses the weapon is the read, so the
  // resting shield is hidden there (it floated over the body in the render).
  // It is a glowing glass rectangle in a brass frame, never a flame shape.
  // Mire has no shield object: her block is the trident cross-body plus the
  // blue arc below.
  if (isBryn) {
    const front = !!p.shield;
    const resting = !front && ['idle', 'walk', 'jump', 'hit', 'hurt', 'hitstun', 'stagger'].includes(p.state);
    if (front || resting) {
    const front = !!p.shield;
    const sx = front ? p.shield.x - 32 : p.armB.hand[0] - 26;
    const sy = front ? p.shield.y - 42 : p.armB.hand[1] - 34;
    const sw = front ? 64 : 48;
    const sh = front ? 84 : 62;
    rr(ctx, sx, sy, sw, sh, 8);
    ctx.fillStyle = CHAR;
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.stroke();
    const g = ctx.createRadialGradient(sx + sw / 2, sy + sh / 2, 2, sx + sw / 2, sy + sh / 2, 30);
    g.addColorStop(0, 'rgba(255,209,102,0.95)');
    g.addColorStop(0.5, 'rgba(244,162,97,0.55)');
    g.addColorStop(1, 'rgba(244,162,97,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx + sw / 2, sy + sh / 2, 30, 0, Math.PI * 2); ctx.fill();
    rr(ctx, sx + sw / 2 - 8, sy + sh / 2 - 13, 16, 26, 3);
    ctx.fillStyle = AMBER;
    ctx.fill(); // lantern glass
    }
  }
  // Blue block arc (reserved blue #4A90D9) in front of a blocking fighter:
  // spans above the head to below the knees, curving toward the attacker,
  // with a faint fill between arc and fighter. The BLOCK chip itself is
  // drawn by Particles.shield() on the blocked-hit impact.
  if (p.shield) {
    const { x, y } = p.shield;
    ctx.save();
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = BLOCK_BLUE;
    ctx.beginPath();
    ctx.moveTo(10, -260);
    ctx.arc(x, y, 108, -1.25, 1.25);
    ctx.lineTo(10, -60);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.85; // P0-4: was 0.7 — arc read thin/pale
    ctx.strokeStyle = BLOCK_BLUE;
    ctx.lineWidth = 8; // P0-4: was 6 — thin arc floated unattached
    ctx.beginPath();
    ctx.arc(x, y, 108, -1.25, 1.25);
    ctx.stroke();
    ctx.restore();
  }
}

function drawExtras(ctx, p, c, isBryn, now) {
  for (const e of p.extras) {
    if (e.type === 'whip') {
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.pts[0][0], e.pts[0][1]);
      for (let i = 1; i < e.pts.length; i++) ctx.lineTo(e.pts[i][0], e.pts[i][1]);
      ctx.stroke();
      ctx.strokeStyle = FOAM;
      ctx.lineWidth = 3;
      ctx.stroke();
      dot(ctx, e.pts[e.pts.length - 1][0], e.pts[e.pts.length - 1][1], 6, FOAM);
    } else if (e.type === 'geyser') {
      // rising water column under Mire
      ctx.save();
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 3; i++) {
        const wob = Math.sin(now / 140 + i * 1.7) * 8;
        ctx.strokeStyle = i === 1 ? FOAM : TEAL;
        ctx.lineWidth = i === 1 ? 5 : 11;
        ctx.beginPath();
        ctx.moveTo(-14 + i * 14 + wob, 6);
        ctx.quadraticCurveTo(-10 + i * 12, -70, -6 + i * 8 + wob * 0.5, -128 - i * 14);
        ctx.stroke();
      }
      ctx.restore();
    } else if (e.type === 'lanternraise') {
      const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, 46);
      g.addColorStop(0, 'rgba(255,209,102,0.9)');
      g.addColorStop(1, 'rgba(244,162,97,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(e.x, e.y, 46, 0, Math.PI * 2); ctx.fill();
      rr(ctx, e.x - 9, e.y - 14, 18, 26, 4);
      ctx.fillStyle = AMBER;
      ctx.fill();
    } else if (e.type === 'waterswirl') {
      ctx.strokeStyle = FOAM;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(24, -300, 26 + i * 12, now / 300 + i * 2.1, now / 300 + i * 2.1 + 2.4);
        ctx.stroke();
      }
    }
  }
}

// lying-down pose (KO / downed): drawn directly in local coords, body horizontal
function drawDown(ctx, f, c, isBryn, t) {
  const dir = f.facing || 1;
  // body lying along the ground, head toward the foe side
  ctx.save();
  ctx.translate(0, -14);
  ctx.rotate(-0.06 * dir);
  rr(ctx, -95, -26, 170, 52, 22);
  ctx.fillStyle = isBryn ? CHAR : TEAL;
  ctx.fill();
  if (isBryn) { rr(ctx, -60, -26, 60, 52, 18); ctx.fillStyle = GOLD; ctx.fill(); }
  // head at the far end
  dot(ctx, 92, -8, 24, isBryn ? GOLD : INDIGO);
  dot(ctx, 98, -6, 16, isBryn ? CHAR : FOAM);
  // legs trailing
  seg(ctx, -92, -8, -128, 4, 14, c.dark);
  seg(ctx, -92, 8, -124, 18, 14, c.dark);
  // one arm across the face (brief §b)
  seg(ctx, 10, -14, 78, -26, 10, isBryn ? GOLD : TEAL);
  dot(ctx, 78, -26, 6, OFFWHITE);
  // weapon dropped beside
  if (isBryn) { seg(ctx, 30, 30, 80, 44, 7, CHAR); rr(ctx, 66, 30, 34, 18, 5); ctx.fillStyle = GOLD; ctx.fill(); }
  else { seg(ctx, 30, 30, 96, 20, 6, INDIGO); dot(ctx, 96, 20, 6, TEAL); }
  ctx.restore();
  // P0-5: dizzy stars removed — they read as a stray gold dot on the KO
  // screen (one sat right under the MENU button, over the downed fighter).
}

export function drawFighter(ctx, f, now) {
  const c = colorsFor(f);
  const isBryn = c.main === GOLD;
  // `now` is the FRAME COUNT (60fps) from main.js — convert to ms for the
  // pose animation clocks (bob, walk cycle, swirl) so speeds match the brief.
  const t = (now || 0) * (1000 / 60);
  // Both fighters have f.h = 300 from the engine; the brief wants Bryn
  // 260-280px (wide block) and Mire 300-320px (tall sliver), so the visual
  // height factor differs per fighter. Feet stay planted (scale origin).
  const H = f.h || 300;
  const heightFactor = isBryn ? 0.93 : 1.05; // Bryn ~279px, Mire ~315px
  // P0-1: visual draw scale x1.35 (visual only — feet stay planted on f.y,
  // hitboxes/physics in fighter.js/config.js untouched). Bryn ~377px,
  // Mire ~425px tall: deliberately above the brief's 260-320px range,
  // per the visual-fix task, so both fighters read at 300px thumbnail.
  const scale = (H / 280) * heightFactor * 1.35;
  const facing = f.facing || 1;
  const state = String(f.state || 'idle').toLowerCase();

  // single 4px dark contact shadow ellipse under grounded feet (brief §f);
  // skipped when airborne (f.onGround === false) — it floated mid-air
  // under leaping Bryn in the cover/clash shots.
  if (f.onGround !== false) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(f.x, (f.y || 0) + 4, (f.w || 110) * 0.75, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(f.x, f.y || 0);
  ctx.scale(facing * scale, scale);

  if (state === 'down' || state === 'ko' || state === 'downed' || state === 'dead') {
    drawDown(ctx, f, c, isBryn, t);
    ctx.restore();
    return;
  }

  const p = poseFor(f, t);
  ctx.save();
  ctx.translate(0, p.yOff);

  drawLegs(ctx, p, c, isBryn);
  drawTorso(ctx, p, c, isBryn);
  drawHead(ctx, p, c, isBryn);
  drawArms(ctx, p, c, isBryn);
  drawShield(ctx, p, c, isBryn);
  drawWeapon(ctx, p, c, isBryn);
  drawExtras(ctx, p, c, isBryn, t);
  ctx.restore();

  // Range arc during active frames only (brief §e): faint dotted arc
  // (4px dots, 8px gaps) in the attacker's colour at 55% opacity.
  // Radius = engine reach measured from the attacker's leading edge
  // (+55px half-width); slam/launcher/geyser arcs are vertical fans,
  // horizontal moves use a forward fan. Shot has rangeArc:false (the
  // projectile is the range). Never drawn in idle/block/victory.
  if (f.move && f.move.rangeArc !== false && movePhase(f) === 'active') {
    const kind = moveKind(f);
    let reach = f.move.reach != null ? f.move.reach : 120;
    if (kind === 'geyser' && f.move.vReach) reach = f.move.vReach;
    else if (Number.isFinite(reach)) reach = reach + 55;
    else reach = 420;
    reach = clamp(reach, 60, 420);
    const vertical = kind === 'slam' || kind === 'launcher' || kind === 'geyser';
    const a0 = vertical ? -1.65 : -1.05;
    const a1 = vertical ? 0.15 : 1.05;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = c.main;
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(0, -170, reach, a0, a1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // white flash overlay on hit (flashT may be frames or 0..1)
  if (f.flashT && f.flashT > 0) {
    const a = f.flashT > 1 ? 0.7 : f.flashT * 0.7;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 0.75);
    ctx.fillStyle = WHITE;
    rr(ctx, -52, p.hipY - 100, 104, 100 + (0 - p.hipY), 26);
    ctx.fill();
    dot(ctx, p.head[0], p.head[1], 26, WHITE);
    ctx.restore();
  }
  ctx.restore();
}

export function drawProjectile(ctx, p) {
  const color = p.color || TEAL;
  const x = p.x, y = p.y;
  // trailing droplets behind the direction of travel
  const dir = p.vx >= 0 ? -1 : 1;
  ctx.save();
  for (let i = 1; i <= 3; i++) {
    ctx.globalAlpha = 0.5 - i * 0.12;
    dot(ctx, x + dir * i * 16, y + Math.sin(i * 2.1) * 4, 7 - i, color);
  }
  ctx.globalAlpha = 1;
  // glow + core: water orb
  const g = ctx.createRadialGradient(x, y, 2, x, y, 26);
  g.addColorStop(0, 'rgba(168,230,207,0.95)');
  g.addColorStop(0.45, color);
  g.addColorStop(1, 'rgba(46,196,182,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
  dot(ctx, x - 5, y - 6, 6, FOAM);
  ctx.strokeStyle = FOAM;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, 13, 0.6, 2.6); ctx.stroke();
  ctx.restore();
}
