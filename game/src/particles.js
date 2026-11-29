// particles.js — hit sparks, damage numbers, block feedback.
// Time unit is FRAMES: main.js calls update(1) once per 60Hz tick, so
// lifetimes are in frames and velocities in px/frame.
// Art-brief locked: white-core starburst + attacker-colour rays;
// Bryn's sparks throw small square metal chips (never flame/embers),
// Mire's throw round teal/foam droplets. Damage numbers are 32px bold
// white with a dark outline. Block uses reserved blue #4A90D9 only.
// Counts kept modest (perf + legibility at thumbnail scale).
const GOLD = '#D9A441';
const GOLD_L = '#FFD166';
const TEAL = '#2EC4B6';
const FOAM = '#A8E6CF';
const BLOCK_BLUE = '#4A90D9';

export class Particles {
  constructor() {
    this.parts = []; // {x,y,vx,vy,life,maxLife,color,size,kind,angle,len}
    this.texts = []; // {x,y,vy,life,maxLife,text}
    this.shields = []; // {x,y,life,maxLife}
    this.rings = []; // {x,y,r,maxR,life,maxLife}
  }

  // Hit spark: 8-point white-core starburst, 8 tapered rays in the
  // attacker's colour (50-70px), + 10-14 small particles within 120px.
  // Pass heavy=true for Slam/Geyser/Surge hits: rays x1.5 + white flash ring.
  burst(x, y, color, n, heavy) {
    const c = color || TEAL;
    const isGold = c === GOLD || c === GOLD_L;
    const scale = heavy ? 1.5 : 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      this.parts.push({
        x, y, vx: 0, vy: 0,
        life: 13, maxLife: 13, color: c,
        size: 3, kind: 'ray', angle: a, len: (50 + Math.random() * 20) * scale,
      });
    }
    // white core
    this.parts.push({
      x, y, vx: 0, vy: 0, life: 10, maxLife: 10, color: '#FFFFFF',
      size: 26 * scale, kind: 'core',
    });
    const count = n == null ? 12 : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4.5;
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 21 + Math.random() * 15, maxLife: 36,
        color: isGold && Math.random() < 0.6 ? GOLD_L : (Math.random() < 0.7 ? c : FOAM),
        size: 2 + Math.random() * 2, kind: isGold ? 'chip' : 'dot',
      });
    }
    if (heavy) {
      this.rings.push({ x, y, r: 20, maxR: 90, life: 14, maxLife: 14 });
    }
  }

  // Damage number: 32px bold white with dark outline, rises and fades.
  // (Colour param kept for API compat; the brief fixes damage numbers white.)
  damage(x, y, text, color) {
    this.texts.push({
      x: x + 20, y: y - 20, vy: -1.2, life: 54, maxLife: 54,
      text: String(text),
    });
  }

  // Block feedback: blue shield arc + "BLOCK" chip (white 20px on blue).
  shield(x, y) {
    this.shields.push({ x, y, life: 27, maxLife: 27 });
  }

  update(dt) {
    const d = dt || 0; // frames
    for (const p of this.parts) {
      p.life -= d;
      p.x += p.vx * d;
      p.y += p.vy * d;
      if (p.kind === 'dot' || p.kind === 'chip') p.vy += 0.35 * d;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.life -= d;
      t.y += t.vy * d;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const s of this.shields) s.life -= d;
    this.shields = this.shields.filter((s) => s.life > 0);
    for (const r of this.rings) {
      r.life -= d;
      r.r += (r.maxR - r.r) * 0.25 * d;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  draw(ctx) {
    for (const p of this.parts) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'ray') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(p.angle) * p.len, p.y + Math.sin(p.angle) * p.len);
        ctx.stroke();
      } else if (p.kind === 'core') {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * a), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'chip') {
        // small square metal chips (Bryn) — never flame tongues
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const r of this.rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.6;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const s of this.shields) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      // blue shield arc — P0-4: thicker (was 6px, read thin/pale)
      ctx.strokeStyle = BLOCK_BLUE;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 52, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = FOAM;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 42, -0.9, 0.9);
      ctx.stroke();
      // "BLOCK" chip: white 20px bold on blue — P0-4: was drawn at
      // s.y - 96..-66, i.e. ON the shield centre and over the blocking
      // fighter's face. Now ABOVE the arc's top (arc top is s.y - 48),
      // clear of the face.
      ctx.fillStyle = BLOCK_BLUE;
      ctx.fillRect(s.x - 46, s.y - 118, 92, 30);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BLOCK', s.x, s.y - 102);
      ctx.restore();
    }
    for (const t of this.texts) {
      const a = Math.max(0, t.life / t.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = 'bold 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; // P0-2: was 3px — the number vanished on the white burst
      ctx.strokeStyle = '#14161F';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }
}
