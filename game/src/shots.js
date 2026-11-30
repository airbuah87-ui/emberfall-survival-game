// Emberfall — deterministic screenshot staging. Each shot is a fixed setup
// on the seeded world, so the same shot always renders the same picture:
// the cover, the menu, the night attack, and the crafting base.
import { CONFIG } from './config.js';
import { makeBuilding, makeWolf } from './entities.js';

// Shot 1: day, gathering wood. Shot 2: the title menu.
// Shot 3: night, campfire lit, wolves closing in. Shot 4: the base + craft menu.
export function stageShot(state, shotId) {
  const p = state.player;
  state.wolves = [];
  state.buildings = [];
  state.craftOpen = false;
  state.phase = 'playing';
  state.weather.rain = false;
  state.weather.lightning = 0;
  state.log = [];
  state.toasts = [];
  state.inv = { wood: 0, stone: 0, berry: 0, mushroom: 0 };

  if (shotId === 2) {
    state.phase = 'menu';
    state.time = 30;
    return;
  }

  if (shotId === 1) {
    state.time = 25;
    const tree = state.resources.find((r) => r.kind === 'tree');
    if (tree) {
      p.x = tree.x + 42;
      p.y = tree.y + 30;
      p.gatherTargetId = tree.id;
      p.gatherProgress = 0.35;
      p.facing = Math.atan2(tree.y - p.y, tree.x - p.x);
    }
    state.inv = { wood: 3, stone: 2, berry: 4, mushroom: 1 };
    return;
  }

  if (shotId === 3) {
    state.time = CONFIG.daySeconds + 12;
    const cx = CONFIG.worldWidth / 2;
    const cy = CONFIG.worldHeight / 2;
    p.x = cx;
    p.y = cy;
    p.facing = -Math.PI / 2;
    const fire = makeBuilding('b-shot-fire', 'campfire', cx, cy + 70);
    fire.fuel = 30;
    state.buildings.push(fire);
    state.buildings.push(makeBuilding('b-shot-f1', 'fence', cx - 95, cy - 60));
    state.buildings.push(makeBuilding('b-shot-f2', 'fence', cx + 95, cy - 60));
    state.inv = { wood: 6, stone: 2, berry: 1, mushroom: 0 };
    const spots = [
      [cx - 220, cy - 180],
      [cx + 200, cy - 200],
      [cx + 260, cy + 40],
    ];
    spots.forEach(([x, y], i) => state.wolves.push(makeWolf(`w-shot-${i}`, x, y)));
    return;
  }

  if (shotId === 4) {
    state.time = 45;
    const cx = CONFIG.worldWidth / 2;
    const cy = CONFIG.worldHeight / 2;
    p.x = cx;
    p.y = cy + 40;
    state.buildings.push(makeBuilding('b-shot-fire', 'campfire', cx, cy - 30));
    state.buildings.push(makeBuilding('b-shot-f1', 'fence', cx - 110, cy - 90));
    state.buildings.push(makeBuilding('b-shot-f2', 'fence', cx + 110, cy - 90));
    state.buildings.push(makeBuilding('b-shot-f3', 'fence', cx, cy + 120));
    p.spear = true;
    state.inv = { wood: 8, stone: 5, berry: 3, mushroom: 2 };
    state.craftOpen = true;
  }
}
