// Emberfall — world generation. Pure functions of a seeded RNG:
// the same seed always grows the same island, so screenshots stay identical.
import { CONFIG } from './config.js';
import { makeResource } from './entities.js';

const SPAWN_CLEAR = 220; // keep the clearing around the spawn point empty

function farFromSpawn(x, y) {
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;
  return Math.hypot(x - cx, y - cy) > SPAWN_CLEAR;
}

export function generateResources(rng) {
  const out = [];
  let id = 0;
  const scatter = (kind, count) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < 400) {
      const x = rng.range(60, CONFIG.worldWidth - 60);
      const y = rng.range(60, CONFIG.worldHeight - 60);
      if (!farFromSpawn(x, y)) continue;
      out.push(makeResource(`r${id++}`, kind, x, y));
      placed++;
    }
  };
  scatter('tree', 26);
  scatter('rock', 14);
  scatter('berry', 12);
  scatter('mushroom', 10);
  return out;
}

// Decorative ground detail: grass tufts, flowers, pebbles. Visual only.
export function generateDecor(rng) {
  const out = [];
  for (let i = 0; i < 260; i++) {
    out.push({
      x: rng.range(20, CONFIG.worldWidth - 20),
      y: rng.range(20, CONFIG.worldHeight - 20),
      kind: rng.pick(['grass', 'grass', 'flower', 'pebble']),
      s: rng.range(0.7, 1.4),
    });
  }
  return out;
}

// A new day grows everything back: spent nodes refill, a few new ones sprout.
export function respawnResources(state, rng) {
  for (const r of state.resources) r.amount = r.maxAmount;
  const kinds = ['tree', 'rock', 'berry', 'mushroom'];
  for (let i = 0; i < 4; i++) {
    const kind = kinds[i % kinds.length];
    const x = rng.range(60, CONFIG.worldWidth - 60);
    const y = rng.range(60, CONFIG.worldHeight - 60);
    if (!farFromSpawn(x, y)) continue;
    state.resources.push(makeResource(`r${state.nextResourceId++}`, kind, x, y));
  }
}
