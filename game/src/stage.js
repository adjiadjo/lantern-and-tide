// stage.js — dusk lighthouse cliff for LANTERN & TIDE.
// Art-brief locked: flat muted stage, darker than the fighters, NOTHING
// in the empty zone (x 280-1000, y 120-560) except the lantern glow.
// `now` is the FRAME COUNT (integer, 60fps) — converted to seconds here.
// Layout: indigo-grey sky grading to amber-tinted horizon (y 390),
// flat dark sea band (390 to GROUND_Y), flat rock cliff top at GROUND_Y
// (engine: 640), one lighthouse silhouette far left, one warm amber
// lantern halo dead centre, one distant rock far right only.
// The only motion is the single slow sea-shimmer line.
import { CFG } from './config.js';

const W = (CFG && CFG.W) || 1280;
const H = (CFG && CFG.H) || 720;
const GROUND_Y = (CFG && CFG.GROUND_Y) || 640;
const HORIZON_Y = 390; // art brief: horizon y ~380-400
const AMBER = '#F4A261';

export function drawStage(ctx, now, seed) {
  const t = (now || 0) / 60; // frame count -> seconds

  // --- sky: pale indigo-grey grading down to a darker tone at the horizon ---
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  sky.addColorStop(0, '#2E3448');
  sky.addColorStop(1, '#454B63');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HORIZON_Y);

  // pale amber tint allowed ONLY as a soft band at the horizon (<=35% opacity)
  const tint = ctx.createLinearGradient(0, HORIZON_Y - 60, 0, HORIZON_Y);
  tint.addColorStop(0, 'rgba(201,138,75,0)');
  tint.addColorStop(1, 'rgba(201,138,75,0.35)');
  ctx.fillStyle = tint;
  ctx.fillRect(0, HORIZON_Y - 60, W, 60);

  // --- sea: flat, dark, horizon to ground line ---
  ctx.fillStyle = '#1E2436';
  ctx.fillRect(0, HORIZON_Y, W, GROUND_Y - HORIZON_Y);

  // --- P0-1(c): soft lighter mid-ground band behind the fighters (y 300-640)
  // for figure-ground separation. A flat tone only — no objects, so the
  // empty zone stays empty; it just lifts the fighters off the dark sea.
  const band = ctx.createLinearGradient(0, 300, 0, GROUND_Y);
  band.addColorStop(0, 'rgba(88,98,138,0)');
  band.addColorStop(0.35, 'rgba(88,98,138,0.38)');
  band.addColorStop(1, 'rgba(88,98,138,0.30)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 300, W, GROUND_Y - 300);

  // --- P1: pale moon, top right (outside the empty zone) ---
  // At (1150,210): clear of every HUD row — below the SURGE READY chips
  // (bottom y 166), right of Mire's head (ends x ~832), above the sea.
  // (1020,58) sat ON Mire's health bar; (1090,100) sat on her full Surge
  // meter in the clash shot.)
  const moon = ctx.createRadialGradient(1150, 210, 4, 1150, 210, 56);
  moon.addColorStop(0, 'rgba(245,239,224,0.95)');
  moon.addColorStop(0.45, 'rgba(245,239,224,0.85)');
  moon.addColorStop(0.55, 'rgba(245,239,224,0.25)');
  moon.addColorStop(1, 'rgba(245,239,224,0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(1150, 210, 56, 0, Math.PI * 2);
  ctx.fill();

  // --- P1: faint lighthouse beam sweeping up-right from the lamp room ---
  // Short and high (ends x 430, y 88-138): fills the dead sky without ever
  // reaching the fighters, the HUD, or the empty zone's lower half.
  ctx.fillStyle = 'rgba(255,214,140,0.09)';
  ctx.beginPath();
  ctx.moveTo(86, 156);
  ctx.lineTo(86, 174);
  ctx.lineTo(430, 138);
  ctx.lineTo(430, 88);
  ctx.closePath();
  ctx.fill();

  // ONE thin shimmer line at the very bottom edge of the sea band only.
  // Slow drift; the only motion in the stage.
  const drift = Math.sin(t * 0.25) * 46;
  ctx.save();
  ctx.globalAlpha = 0.28 + 0.10 * (0.5 + 0.5 * Math.sin(t * 0.5));
  ctx.strokeStyle = '#5A6A8A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(280 + drift, GROUND_Y - 10);
  ctx.lineTo(1000 + drift, GROUND_Y - 10);
  ctx.stroke();
  ctx.restore();

  // --- ONE distant rock silhouette, far right edge only, low ---
  ctx.fillStyle = '#14161F';
  ctx.beginPath();
  ctx.moveTo(1150, 560);
  ctx.quadraticCurveTo(1180, 496, 1215, 490);
  ctx.quadraticCurveTo(1252, 486, 1280, 520);
  ctx.lineTo(1280, 560);
  ctx.closePath();
  ctx.fill();

  // --- ONE dark lighthouse silhouette, far left, no detail, no beam ---
  ctx.fillStyle = '#14161F';
  ctx.beginPath();
  ctx.moveTo(58, GROUND_Y);
  ctx.lineTo(70, 170);
  ctx.lineTo(102, 170);
  ctx.lineTo(114, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(64, 156, 44, 16); // lamp room, same silhouette colour

  // --- ONE warm amber lantern glow dead centre, behind the fighters ---
  // Soft radial halo only: core #F4A261 -> halo #D9A441 -> transparent.
  // Core ~180px, halo ~320px. Never a hard circle, never a flame shape.
  const halo = ctx.createRadialGradient(640, 300, 10, 640, 300, 320);
  halo.addColorStop(0, 'rgba(244,162,97,0.38)');
  halo.addColorStop(0.55, 'rgba(217,164,65,0.16)');
  halo.addColorStop(1, 'rgba(217,164,65,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(640, 300, 320, 0, Math.PI * 2);
  ctx.fill();

  // --- flat dark rock ground (cliff top), horizontal top edge ---
  ctx.fillStyle = '#23262E';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#3A3F5C';
  ctx.fillRect(0, GROUND_Y, W, 4);
}
