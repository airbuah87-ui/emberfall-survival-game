// Emberfall — entity constructors. Plain data, no DOM, no canvas:
// the sim can build the same entities the engine plays with.
import { CONFIG } from './config.js';

export function makePlayer(x, y) {
  return {
    x,
    y,
    radius: CONFIG.playerRadius,
    hp: 100,
    maxHp: 100,
    hunger: CONFIG.hungerMax,
    facing: -Math.PI / 2, // looking up the screen
    spear: false,
    attackCooldown: 0,
    gatherTargetId: null,
    gatherProgress: 0,
  };
}

export function makeWolf(id, x, y) {
  return {
    id,
    x,
    y,
    radius: 15,
    hp: CONFIG.wolfHealth,
    maxHp: CONFIG.wolfHealth,
    biteCooldown: 0,
    flash: 0, // hit flash timer, for the renderer
  };
}

export function makeResource(id, kind, x, y) {
  // amount: how many gathers a node survives before it is spent for the day.
  const amount = kind === 'tree' ? 3 : kind === 'rock' ? 3 : 2;
  return { id, kind, x, y, amount, maxAmount: amount };
}

export function makeBuilding(id, kind, x, y) {
  const b = { id, kind, x, y };
  if (kind === 'campfire') {
    b.fuel = CONFIG.fireFuelSeconds;
    b.lit = true;
    b.feedTimer = CONFIG.fireFeedInterval;
  }
  if (kind === 'fence') {
    b.w = 58;
    b.h = 18;
  }
  return b;
}
