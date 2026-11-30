// Emberfall — crafting. One job: turn inventory into buildings and gear.
// Recipes live in config.js; this file enforces them and places the result.
import { CONFIG } from './config.js';
import { makeBuilding } from './entities.js';

export function recipeCost(key) {
  const r = CONFIG.recipes[key];
  if (!r) return null;
  const cost = {};
  for (const item of ['wood', 'stone', 'berry', 'mushroom']) {
    if (r[item]) cost[item] = r[item];
  }
  return cost;
}

export function canCraft(state, key) {
  if (key === 'spear' && state.player.spear) return { ok: false, reason: 'already have a spear' };
  const cost = recipeCost(key);
  if (!cost) return { ok: false, reason: 'unknown recipe' };
  for (const [item, n] of Object.entries(cost)) {
    if ((state.inv[item] ?? 0) < n) return { ok: false, reason: `need ${n} ${item}` };
  }
  return { ok: true };
}

// Place the craft in front of the player (or hand them the spear).
// Returns { ok, reason? } — never throws on a bad craft.
export function craft(state, key) {
  const check = canCraft(state, key);
  if (!check.ok) return check;
  const cost = recipeCost(key);
  for (const [item, n] of Object.entries(cost)) state.inv[item] -= n;

  if (key === 'spear') {
    state.player.spear = true;
    state.log.push('Crafted a spear — longer reach, harder hits.');
    return { ok: true };
  }
  const px = state.player.x + Math.cos(state.player.facing) * 56;
  const py = state.player.y + Math.sin(state.player.facing) * 56;
  const x = Math.max(40, Math.min(CONFIG.worldWidth - 40, px));
  const y = Math.max(40, Math.min(CONFIG.worldHeight - 40, py));
  const b = makeBuilding(`b${state.nextBuildingId++}`, key, x, y);
  state.buildings.push(b);
  state.log.push(
    key === 'campfire'
      ? 'Campfire lit — stay in its glow when night falls.'
      : 'Fence raised — wolves cannot pass it.',
  );
  return { ok: true, building: b };
}
