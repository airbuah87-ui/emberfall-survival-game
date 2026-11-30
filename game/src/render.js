// Emberfall — the renderer. One job: draw the world, the night, and the HUD
// on the canvas. It never changes game state; every frame is a pure picture
// of the state plus the visual clock `t`.
import { CONFIG } from './config.js';
import { isNight, cycleProgress, litFires, computeScore } from './mechanics.js';

const VW = CONFIG.viewWidth;
const VH = CONFIG.viewHeight;

let lightCanvas = null;
let lightCtx = null;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function inView(camera, x, y, margin = 80) {
  return (
    x > camera.x - margin &&
    x < camera.x + VW + margin &&
    y > camera.y - margin &&
    y < camera.y + VH + margin
  );
}

function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function render(ctx, state, camera, t, _frozen) {
  const night = isNight(state);
  drawGround(ctx, state, camera, t, night);
  drawResources(ctx, state, camera, t);
  drawBuildings(ctx, state, camera, t);
  drawWolves(ctx, state, camera, t, night);
  drawPlayer(ctx, state, camera, t, night);
  drawFireGlow(ctx, state, camera, t);
  if (night) drawNight(ctx, state, camera);
  if (state.weather.lightning > 0) {
    ctx.fillStyle = `rgba(230, 235, 255, ${Math.min(0.55, state.weather.lightning * 2)})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  if (state.weather.rain) drawRain(ctx, t);
  drawHud(ctx, state, camera);
  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx);
  if (state.phase === 'over') drawGameOver(ctx, state);
  if (state.craftOpen && state.phase === 'playing') drawCraftMenu(ctx, state);
}

// --- world -----------------------------------------------------------------
function drawGround(ctx, state, camera, t, night) {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  if (night) {
    g.addColorStop(0, '#1d2b1a');
    g.addColorStop(1, '#16240f');
  } else {
    g.addColorStop(0, '#5d8a3c');
    g.addColorStop(1, '#4a7430');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);

  // Mown patches and dirt, so the ground is not one flat colour.
  for (const d of state.decor) {
    if (!inView(camera, d.x, d.y, 20)) continue;
    const sx = d.x - camera.x;
    const sy = d.y - camera.y;
    if (d.kind === 'grass') {
      ctx.strokeStyle = night ? '#2c4a26' : '#3f6b2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3 * d.s, sy - 7 * d.s);
      ctx.moveTo(sx + 2, sy);
      ctx.lineTo(sx + 4 * d.s, sy - 6 * d.s);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = night ? '#7a5a8a' : '#e8e06a';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = night ? '#3a3f35' : '#6b7a52';
      ctx.beginPath();
      ctx.arc(sx, sy, 2 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawResources(ctx, state, camera, t) {
  for (const r of state.resources) {
    if (!inView(camera, r.x, r.y, 60)) continue;
    const sx = r.x - camera.x;
    const sy = r.y - camera.y;
    const sway = Math.sin(t * 1.1 + r.x * 0.01) * 2;
    if (r.kind === 'tree') {
      ctx.fillStyle = '#5a4026';
      ctx.fillRect(sx - 5, sy - 6, 10, 26);
      ctx.fillStyle = '#2d6a2f';
      ctx.beginPath();
      ctx.arc(sx + sway, sy - 26, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a7d33';
      ctx.beginPath();
      ctx.arc(sx + sway - 10, sy - 14, 14, 0, Math.PI * 2);
      ctx.arc(sx + sway + 10, sy - 14, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = '#8a8d94';
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy + 10);
      ctx.lineTo(sx - 10, sy - 12);
      ctx.lineTo(sx + 8, sy - 14);
      ctx.lineTo(sx + 18, sy + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9adb6';
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy - 12);
      ctx.lineTo(sx + 8, sy - 14);
      ctx.lineTo(sx + 12, sy - 2);
      ctx.lineTo(sx - 4, sy - 2);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'berry') {
      ctx.fillStyle = '#2f5d2a';
      ctx.beginPath();
      ctx.arc(sx, sy, 16, 0, Math.PI * 2);
      ctx.arc(sx - 10, sy + 6, 11, 0, Math.PI * 2);
      ctx.arc(sx + 10, sy + 6, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      for (let i = 0; i < 5; i++) {
        const a = hash01(r.x + i) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 10, sy + Math.sin(a) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // mushroom
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(sx - 3, sy - 2, 6, 10);
      ctx.fillStyle = '#d64545';
      ctx.beginPath();
      ctx.arc(sx, sy - 2, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(sx - 4, sy - 7, 1.6, 0, Math.PI * 2);
      ctx.arc(sx + 3, sy - 9, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // A spent node shows its stump: a faint ring while it regrows.
    if (r.amount < r.maxAmount) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBuildings(ctx, state, camera, t) {
  for (const b of state.buildings) {
    if (!inView(camera, b.x, b.y, 120)) continue;
    const sx = b.x - camera.x;
    const sy = b.y - camera.y;
    if (b.kind === 'fence') {
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(sx - 29, sy - 9, 58, 7);
      ctx.fillRect(sx - 29, sy + 2, 58, 7);
      ctx.fillStyle = '#5a4026';
      ctx.fillRect(sx - 26, sy - 12, 7, 24);
      ctx.fillRect(sx + 19, sy - 12, 7, 24);
    } else {
      // campfire: stone ring, logs, flame
      ctx.fillStyle = '#8a8d94';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 16, sy + Math.sin(a) * 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#4a2f1a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy + 4);
      ctx.lineTo(sx + 10, sy - 4);
      ctx.moveTo(sx - 10, sy - 4);
      ctx.lineTo(sx + 10, sy + 4);
      ctx.stroke();
      if (b.lit) {
        const flick = 1 + Math.sin(t * 13 + b.x * 0.7) * 0.14 + Math.sin(t * 29) * 0.08;
        ctx.fillStyle = '#ffdd55';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 26 * flick);
        ctx.quadraticCurveTo(sx + 10, sy - 6, sx, sy + 2);
        ctx.quadraticCurveTo(sx - 10, sy - 6, sx, sy - 26 * flick);
        ctx.fill();
        ctx.fillStyle = '#ff7b2f';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 16 * flick);
        ctx.quadraticCurveTo(sx + 7, sy - 2, sx, sy + 2);
        ctx.quadraticCurveTo(sx - 7, sy - 2, sx, sy - 16 * flick);
        ctx.fill();
      } else {
        ctx.fillStyle = '#3a3a3a';
        ctx.beginPath();
        ctx.arc(sx, sy - 2, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawFireGlow(ctx, state, camera, t) {
  for (const f of litFires(state)) {
    const sx = f.x - camera.x;
    const sy = f.y - camera.y;
    if (sx < -260 || sx > VW + 260 || sy < -260 || sy > VH + 260) continue;
    const pulse = 0.16 + Math.sin(t * 7 + f.x) * 0.04;
    const g = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
    g.addColorStop(0, `rgba(255, 170, 60, ${pulse + 0.12})`);
    g.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 150, sy - 150, 300, 300);
  }
}

function drawWolves(ctx, state, camera, t, night) {
  for (const w of state.wolves) {
    if (!inView(camera, w.x, w.y, 60)) continue;
    const sx = w.x - camera.x;
    const sy = w.y - camera.y;
    const bob = Math.sin(t * 9 + w.x) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = w.flash > 0 ? '#e8e8e8' : '#6b7280';
    ctx.beginPath();
    ctx.ellipse(sx, sy + bob, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head toward the player.
    const ang = Math.atan2(state.player.y - w.y, state.player.x - w.x);
    const hx = sx + Math.cos(ang) * 16;
    const hy = sy + bob + Math.sin(ang) * 8;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 6);
    ctx.lineTo(hx - 9, hy - 14);
    ctx.lineTo(hx - 1, hy - 9);
    ctx.moveTo(hx + 6, hy - 6);
    ctx.lineTo(hx + 9, hy - 14);
    ctx.lineTo(hx + 1, hy - 9);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#565d68';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ang) * 16, sy + bob);
    ctx.lineTo(sx - Math.cos(ang) * 28, sy + bob - 6 + Math.sin(t * 5) * 3);
    ctx.stroke();
    // Eyes — they glow at night, so the threat reads in the dark.
    const ex = hx + Math.cos(ang) * 4;
    const ey = hy - 1;
    ctx.fillStyle = night ? '#ffd166' : '#fff';
    if (night) ctx.shadowColor = '#ffb703';
    ctx.shadowBlur = night ? 8 : 0;
    ctx.beginPath();
    ctx.arc(ex - 3, ey - 1, 1.8, 0, Math.PI * 2);
    ctx.arc(ex + 3, ey - 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Health pips above a hurt wolf.
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - 14, sy - 24, 28, 4);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(sx - 14, sy - 24, 28 * (w.hp / w.maxHp), 4);
    }
  }
}

function drawPlayer(ctx, state, camera, t, night) {
  const p = state.player;
  const sx = p.x - camera.x;
  const sy = p.y - camera.y;
  const walk = Math.sin(t * 10) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Backpack.
  ctx.fillStyle = '#7a5230';
  rr(ctx, sx - 14, sy - 6 + walk * 0.3, 10, 14, 3);
  ctx.fill();
  // Body (tunic) and head.
  ctx.fillStyle = '#3f7d4e';
  ctx.beginPath();
  ctx.arc(sx, sy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(sx, sy - 4, 8, 0, Math.PI * 2);
  ctx.fill();
  // Wide-brimmed explorer hat.
  ctx.fillStyle = '#8a6d3b';
  ctx.beginPath();
  ctx.ellipse(sx, sy - 9, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx, sy - 11, 6, Math.PI, 0);
  ctx.fill();
  // Torch in hand at night.
  if (night) {
    const tx = sx + Math.cos(p.facing) * 16;
    const ty = sy + Math.sin(p.facing) * 12;
    ctx.strokeStyle = '#5a4026';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    const flick = 1 + Math.sin(t * 15) * 0.2;
    ctx.fillStyle = '#ffcc44';
    ctx.beginPath();
    ctx.arc(tx, ty - 4 * flick, 4 * flick, 0, Math.PI * 2);
    ctx.fill();
  }
  // Spear, held along the facing.
  if (p.spear) {
    const bx = sx + Math.cos(p.facing) * 8;
    const by = sy + Math.sin(p.facing) * 8;
    const ex = sx + Math.cos(p.facing) * 34;
    const ey = sy + Math.sin(p.facing) * 34;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(p.facing) * 8 - Math.sin(p.facing) * 3, ey - Math.sin(p.facing) * 8 + Math.cos(p.facing) * 3);
    ctx.lineTo(ex - Math.cos(p.facing) * 8 + Math.sin(p.facing) * 3, ey - Math.sin(p.facing) * 8 - Math.cos(p.facing) * 3);
    ctx.closePath();
    ctx.fill();
  }
  // Attack swipe.
  if (p.attackCooldown > CONFIG.attackCooldown - 0.18) {
    const prog = 1 - (p.attackCooldown - (CONFIG.attackCooldown - 0.18)) / 0.18;
    const range = p.spear ? CONFIG.spearRange : CONFIG.attackRange;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * (1 - prog)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, range * 0.7, p.facing - CONFIG.attackArc / 2 + prog * CONFIG.attackArc, p.facing - CONFIG.attackArc / 2 + prog * CONFIG.attackArc + 0.5);
    ctx.stroke();
  }
  // Gather progress ring.
  if (p.gatherTargetId) {
    const frac = p.gatherProgress / CONFIG.gatherSeconds;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy - 26, 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Hold E…', sx, sy - 44);
  }
}

// --- night + weather ---------------------------------------------------------
function drawNight(ctx, state, camera) {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VW;
    lightCanvas.height = VH;
    lightCtx = lightCanvas.getContext('2d');
  }
  const lc = lightCtx;
  lc.clearRect(0, 0, VW, VH);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = 'rgba(7, 11, 32, 0.66)';
  lc.fillRect(0, 0, VW, VH);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = lc.createRadialGradient(x, y, 10, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(x, y, r, 0, Math.PI * 2);
    lc.fill();
  };
  hole(state.player.x - camera.x, state.player.y - camera.y, 270);
  for (const f of litFires(state)) hole(f.x - camera.x, f.y - camera.y, 230);
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawRain(ctx, t) {
  ctx.strokeStyle = 'rgba(180, 200, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = (i * 137 + t * 700) % 1320 - 20;
    const y = (i * 251 + t * 1400) % 780 - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 18);
  }
  ctx.stroke();
}

// --- HUD ---------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18, 14, 8, 0.72)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 220, 192, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, Math.max(4, (w - 4) * frac), h - 4, (h - 4) / 2);
    ctx.fill();
  }
}

function drawHud(ctx, state, camera) {
  const p = state.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Top-left: health, hunger, day.
  panel(ctx, 14, 14, 296, 92);
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(isNight(state) ? `DAY ${state.day} — NIGHT` : `DAY ${state.day} — DAYLIGHT`, 28, 38);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#ffb3b3';
  ctx.fillText('HEALTH', 28, 58);
  bar(ctx, 92, 48, 200, 12, p.hp / p.maxHp, p.hp > 40 ? '#58b368' : '#e63946');
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText('HUNGER', 28, 82);
  bar(ctx, 92, 72, 200, 12, p.hunger / CONFIG.hungerMax, '#f4a259');
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(p.hp)}`, 296, 59);
  ctx.fillText(`${Math.ceil(p.hunger)}`, 296, 83);

  // Top-center: the day-night dial.
  const cx = VW / 2;
  const cy = 46;
  ctx.fillStyle = 'rgba(18, 14, 8, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 220, 192, 0.35)';
  ctx.stroke();
  const prog = cycleProgress(state);
  const ang = -Math.PI / 2 + prog * Math.PI * 2;
  const mx = cx + Math.cos(ang) * 21;
  const my = cy + Math.sin(ang) * 21;
  if (isNight(state)) {
    ctx.fillStyle = '#e8e8f0';
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(18,14,8,0.9)';
    ctx.beginPath();
    ctx.arc(mx + 3, my - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${state.day}`, cx, cy + 48);

  // Top-right: score, wolves, kills.
  panel(ctx, VW - 230, 14, 216, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`SCORE  ${computeScore(state)}`, VW - 216, 38);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Wolves out: ${state.wolves.length}`, VW - 216, 62);
  ctx.fillText(`Wolves beaten: ${state.kills}`, VW - 216, 84);

  // Bottom-left: inventory.
  const slots = [
    { key: 'wood', label: 'Wood', color: '#8a6d3b' },
    { key: 'stone', label: 'Stone', color: '#9aa0a8' },
    { key: 'berry', label: 'Berry', color: '#e63946' },
    { key: 'mushroom', label: 'Shroom', color: '#d64545' },
  ];
  slots.forEach((s, i) => {
    const x = 14 + i * 64;
    const y = VH - 82;
    panel(ctx, x, y, 56, 68);
    ctx.fillStyle = s.color;
    if (s.key === 'wood') {
      ctx.fillRect(x + 14, y + 12, 28, 8);
      ctx.fillRect(x + 14, y + 24, 28, 8);
    } else if (s.key === 'stone') {
      ctx.beginPath();
      ctx.arc(x + 28, y + 22, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.key === 'berry') {
      ctx.beginPath();
      ctx.arc(x + 22, y + 20, 6, 0, Math.PI * 2);
      ctx.arc(x + 34, y + 24, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x + 28, y + 18, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(x + 25, y + 18, 6, 12);
    }
    ctx.fillStyle = '#e8dcc0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.inv[s.key]), x + 28, y + 52);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(232,220,192,0.75)';
    ctx.fillText(s.label, x + 28, y + 64);
  });

  // Toasts above the inventory.
  ctx.textAlign = 'center';
  state.toasts.forEach((toast, i) => {
    ctx.globalAlpha = Math.min(1, toast.ttl);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(toast.text, VW / 2, VH - 100 - i * 22);
  });
  ctx.globalAlpha = 1;

  // Controls hint, bottom-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(232, 220, 192, 0.8)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move · E gather · Space attack · B craft · Q eat · Esc pause · M mute', VW - 16, VH - 18);
}

function drawCraftMenu(ctx, state) {
  const x = VW - 340;
  const y = 130;
  const w = 326;
  const h = 210;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd93b';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('CRAFT  —  B to close', x + 16, y + 28);
  const keys = ['campfire', 'fence', 'spear'];
  keys.forEach((key, i) => {
    const r = CONFIG.recipes[key];
    const ry = y + 52 + i * 52;
    const cost = Object.entries(r)
      .filter(([k]) => ['wood', 'stone'].includes(k))
      .map(([k, n]) => `${n} ${k}`)
      .join(' + ');
    const afford = Object.entries(r)
      .filter(([k]) => ['wood', 'stone'].includes(k))
      .every(([k, n]) => state.inv[k] >= n);
    const owned = key === 'spear' && state.player.spear;
    ctx.fillStyle = owned ? 'rgba(232,220,192,0.45)' : '#e8dcc0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${r.name}  —  ${cost}`, x + 16, ry);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = owned ? '#9db38a' : afford ? '#9db38a' : '#e07856';
    ctx.fillText(owned ? 'Owned' : afford ? r.desc : `Need more: ${cost}`, x + 16, ry + 18);
  });
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(8, 12, 8, 0.72)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd93b';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('EMBERFALL', VW / 2, 210);
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Survive the Long Night', VW / 2, 252);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(232,220,192,0.9)';
  const lines = [
    'Gather wood, stone and berries by day. Build a campfire and fences before dark.',
    'At night the wolves come — and the cold bites anyone far from the fire.',
    'WASD move · E gather · Space attack · B craft · 1/2/3 build · Q eat · Esc pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VW / 2, 320 + i * 30));
  ctx.fillStyle = '#ffd93b';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to start', VW / 2, 452);
  ctx.fillStyle = 'rgba(232,220,192,0.6)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('How many nights can you last?', VW / 2, 490);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 10, 8, 0.6)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', VW / 2, VH / 2 - 10);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Esc to resume', VW / 2, VH / 2 + 30);
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(20, 6, 6, 0.78)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  const cause =
    state.deathReason === 'starved'
      ? 'Hunger took you.'
      : state.deathReason === 'froze'
        ? 'The cold took you.'
        : 'The wolves took you.';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('THE NIGHT TOOK YOU', VW / 2, 260);
  ctx.fillStyle = '#e8dcc0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(cause, VW / 2, 306);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'}  ·  Score ${computeScore(state)}`, VW / 2, 350);
  ctx.fillStyle = '#ffd93b';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VW / 2, 410);
}
