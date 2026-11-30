// Emberfall — pure game rules. No DOM, no canvas, no Math.random:
// the Node sim imports this file and tests every rule below.
import { CONFIG } from './config.js';
import { makePlayer, makeWolf } from './entities.js';
import { generateResources, generateDecor, respawnResources } from './world.js';

export const CYCLE = CONFIG.daySeconds + CONFIG.nightSeconds;

export function newGameState(seed) {
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;
  return {
    seed,
    day: 1,
    time: 0, // seconds into the current day-night cycle
    phase: 'menu', // menu | playing | paused | over
    player: makePlayer(cx, cy),
    inv: { wood: 0, stone: 0, berry: 0, mushroom: 0 },
    resources: [],
    decor: [],
    buildings: [],
    wolves: [],
    kills: 0,
    gathered: 0,
    nightSpawned: false,
    weather: { rain: false, rainUntil: 0, lightning: 0 },
    log: [],
    deathReason: null,
    nextResourceId: 0,
    nextBuildingId: 0,
    nextWolfId: 0,
  };
}

export function isNight(state) {
  return state.time >= CONFIG.daySeconds;
}

// 0..1 across the whole day-night cycle, for the HUD time dial.
export function cycleProgress(state) {
  return state.time / CYCLE;
}

export function litFires(state) {
  return state.buildings.filter((b) => b.kind === 'campfire' && b.lit);
}

export function playerNearWarmth(state) {
  const p = state.player;
  return litFires(state).some(
    (f) => Math.hypot(f.x - p.x, f.y - p.y) <= CONFIG.fireWarmRadius,
  );
}

export function computeScore(state) {
  return (state.day - 1) * 100 + state.kills * 25 + state.gathered * 2;
}

// --- gathering -------------------------------------------------------------
const YIELD = { tree: 'wood', rock: 'stone', berry: 'berry', mushroom: 'mushroom' };

export function nearestResource(state, range) {
  const p = state.player;
  let best = null;
  let bestD = range;
  for (const r of state.resources) {
    if (r.amount <= 0) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

// Hold-to-gather: call every tick while the player holds the gather key.
// Returns { item, depleted } when a gather completes, else null.
export function gatherTick(state, dt) {
  const p = state.player;
  const target = state.resources.find((r) => r.id === p.gatherTargetId);
  if (!target || target.amount <= 0) {
    p.gatherProgress = 0;
    return null;
  }
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  if (d > CONFIG.gatherRange) {
    p.gatherProgress = 0;
    return null;
  }
  p.gatherProgress += dt;
  if (p.gatherProgress < CONFIG.gatherSeconds) return null;
  p.gatherProgress = 0;
  target.amount -= 1;
  const item = YIELD[target.kind];
  state.inv[item] += 1;
  state.gathered += 1;
  const depleted = target.amount <= 0;
  if (depleted) state.resources = state.resources.filter((r) => r.id !== target.id);
  return { item, depleted };
}

// --- eating ----------------------------------------------------------------
export function eat(state, kind) {
  const p = state.player;
  if (kind === 'berry') {
    if (state.inv.berry <= 0) return { ok: false, reason: 'no berries' };
    state.inv.berry -= 1;
    p.hunger = Math.min(CONFIG.hungerMax, p.hunger + CONFIG.berryHunger);
    p.hp = Math.min(p.maxHp, p.hp + CONFIG.berryHeal);
    return { ok: true };
  }
  if (kind === 'mushroom') {
    if (state.inv.mushroom <= 0) return { ok: false, reason: 'no mushrooms' };
    state.inv.mushroom -= 1;
    p.hunger = Math.min(CONFIG.hungerMax, p.hunger + CONFIG.mushroomHunger);
    return { ok: true };
  }
  return { ok: false, reason: 'not food' };
}

// --- damage ----------------------------------------------------------------
export function hurtPlayer(state, amount, cause) {
  const p = state.player;
  if (state.phase !== 'playing') return;
  p.hp = Math.max(0, p.hp - amount);
  if (p.hp <= 0) {
    state.phase = 'over';
    state.deathReason = cause;
  }
}

export function healPlayer(state, amount) {
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
}

// --- survival tick: hunger, cold, fire fuel --------------------------------
export function tickSurvival(state, dt) {
  const p = state.player;
  p.hunger = Math.max(0, p.hunger - CONFIG.hungerDrainPerSecond * dt);
  if (p.hunger <= 0) hurtPlayer(state, CONFIG.starveDamagePerSecond * dt, 'starved');
  if (state.phase !== 'playing') return;

  if (isNight(state) && !playerNearWarmth(state)) {
    hurtPlayer(state, CONFIG.coldDamagePerSecond * dt, 'froze');
    if (state.phase !== 'playing') return;
  }

  for (const fire of litFires(state)) {
    fire.fuel -= dt;
    fire.feedTimer -= dt;
    if (fire.feedTimer <= 0) {
      fire.feedTimer = CONFIG.fireFeedInterval;
      if (state.inv.wood > 0) {
        state.inv.wood -= 1;
        fire.fuel += CONFIG.fireFeedInterval;
      }
    }
    if (fire.fuel <= 0) {
      fire.lit = false;
      state.log.push('A campfire burned out — no wood left to feed it.');
    }
  }
}

// --- wolves ----------------------------------------------------------------
function fenceBlocks(state, x, y, radius) {
  for (const b of state.buildings) {
    if (b.kind !== 'fence') continue;
    const cx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2));
    const cy = Math.max(b.y - b.h / 2, Math.min(y, b.y + b.h / 2));
    if (Math.hypot(x - cx, y - cy) < radius) return true;
  }
  return false;
}

export function spawnNightWolves(state, rng) {
  const p = state.player;
  for (let i = 0; i < CONFIG.wolvesPerNight; i++) {
    // Spawn at the world edge, away from the player, so the camera shows them coming.
    let x;
    let y;
    let guard = 0;
    do {
      const edge = rng.int(0, 3);
      if (edge === 0) { x = rng.range(60, CONFIG.worldWidth - 60); y = 60; }
      else if (edge === 1) { x = rng.range(60, CONFIG.worldWidth - 60); y = CONFIG.worldHeight - 60; }
      else if (edge === 2) { x = 60; y = rng.range(60, CONFIG.worldHeight - 60); }
      else { x = CONFIG.worldWidth - 60; y = rng.range(60, CONFIG.worldHeight - 60); }
      guard++;
    } while (Math.hypot(x - p.x, y - p.y) < 500 && guard < 20);
    state.wolves.push(makeWolf(`w${state.nextWolfId++}`, x, y));
  }
  state.log.push('Night falls — wolves approach from the dark.');
}

export function tickWolves(state, dt, rng) {
  const p = state.player;
  for (const wolf of state.wolves) {
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    wolf.flash = Math.max(0, wolf.flash - dt);

    // Wolves fear a lit fire: they hold outside its warm glow.
    const feared = litFires(state).find(
      (f) => Math.hypot(f.x - wolf.x, f.y - wolf.y) < CONFIG.fireWarmRadius,
    );
    let dx;
    let dy;
    if (feared) {
      const d = Math.hypot(wolf.x - feared.x, wolf.y - feared.y) || 1;
      dx = (wolf.x - feared.x) / d;
      dy = (wolf.y - feared.y) / d;
    } else {
      const d = Math.hypot(p.x - wolf.x, p.y - wolf.y) || 1;
      dx = (p.x - wolf.x) / d;
      dy = (p.y - wolf.y) / d;
    }
    const step = CONFIG.wolfSpeed * dt;
    // Move axis by axis so a fence blocks the wolf instead of swallowing it.
    const nx = wolf.x + dx * step;
    if (!fenceBlocks(state, nx, wolf.y, wolf.radius)) wolf.x = nx;
    const ny = wolf.y + dy * step;
    if (!fenceBlocks(state, wolf.x, ny, wolf.radius)) wolf.y = ny;
    wolf.x = Math.max(20, Math.min(CONFIG.worldWidth - 20, wolf.x));
    wolf.y = Math.max(20, Math.min(CONFIG.worldHeight - 20, wolf.y));

    // Bite when close enough — but never from inside a fire's glow.
    const dist = Math.hypot(p.x - wolf.x, p.y - wolf.y);
    if (dist < CONFIG.wolfBiteRange && wolf.biteCooldown <= 0 && !feared) {
      wolf.biteCooldown = CONFIG.wolfBiteCooldown;
      hurtPlayer(state, CONFIG.wolfBiteDamage, 'wolves');
      if (state.phase !== 'playing') return;
    }
  }
  // Wolves keep a little personal space from each other.
  for (let i = 0; i < state.wolves.length; i++) {
    for (let j = i + 1; j < state.wolves.length; j++) {
      const a = state.wolves[i];
      const b = state.wolves[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0 && d < 28) {
        const push = (28 - d) / 2;
        const ux = (a.x - b.x) / d;
        const uy = (a.y - b.y) / d;
        a.x += ux * push;
        a.y += uy * push;
        b.x -= ux * push;
        b.y -= uy * push;
      }
    }
  }
}

// --- player attack -----------------------------------------------------------
export function playerAttack(state, angle) {
  const p = state.player;
  if (p.attackCooldown > 0) return { hits: 0 };
  p.attackCooldown = CONFIG.attackCooldown;
  p.facing = angle;
  const range = p.spear ? CONFIG.spearRange : CONFIG.attackRange;
  const damage = p.spear ? CONFIG.spearDamage : CONFIG.baseDamage;
  let hits = 0;
  for (const wolf of [...state.wolves]) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d > range + wolf.radius) continue;
    let diff = Math.atan2(wolf.y - p.y, wolf.x - p.x) - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > CONFIG.attackArc / 2) continue;
    wolf.hp -= damage;
    wolf.flash = 0.15;
    // Knockback: 18 px — far enough to feel, close enough that a wolf
    // chasing you (118 px/s) is back in reach before your next swing.
    const kd = Math.hypot(wolf.x - p.x, wolf.y - p.y) || 1;
    wolf.x += ((wolf.x - p.x) / kd) * 18;
    wolf.y += ((wolf.y - p.y) / kd) * 18;
    hits++;
    if (wolf.hp <= 0) {
      state.wolves = state.wolves.filter((w) => w.id !== wolf.id);
      state.kills += 1;
      state.log.push('Wolf driven off!');
    }
  }
  return { hits };
}

// --- clock: day/night, new days, weather ------------------------------------
export function advanceClock(state, dt, rng) {
  const wasNight = isNight(state);
  state.time += dt;
  if (state.time >= CYCLE) {
    state.time -= CYCLE;
    state.day += 1;
    state.nightSpawned = false;
    respawnResources(state, rng);
    state.log.push(`Day ${state.day} — the island regrows.`);
  }
  if (!wasNight && isNight(state) && !state.nightSpawned) {
    state.nightSpawned = true;
    spawnNightWolves(state, rng);
  }
  // Weather: rain rolls in at random, lightning flickers while it rains.
  const w = state.weather;
  w.lightning = Math.max(0, w.lightning - dt);
  if (w.rain) {
    if (state.time > w.rainUntil) w.rain = false;
    else if (rng.next() < dt * 0.06) w.lightning = 0.22;
  } else if (rng.next() < dt * 0.008) {
    w.rain = true;
    w.rainUntil = state.time + rng.range(18, 35);
  }
}

// Populate a fresh state with its world (kept separate so the sim can seed it).
export function populateWorld(state, rng) {
  state.resources = generateResources(rng);
  state.decor = generateDecor(rng);
  state.nextResourceId = state.resources.length;
}
