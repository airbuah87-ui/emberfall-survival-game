// Emberfall — tuning constants. Every number the game balances on lives here,
// so the sim and the engine always agree about the same rules.
export const CONFIG = {
  viewWidth: 1280,
  viewHeight: 720,
  worldWidth: 2400,
  worldHeight: 1600,

  // A full day-night cycle is 135 s: 90 s of daylight, 45 s of night.
  daySeconds: 90,
  nightSeconds: 45,

  playerSpeed: 175,
  playerRadius: 16,
  gatherRange: 72,
  gatherSeconds: 0.6,

  attackRange: 62,
  spearRange: 94,
  attackArc: Math.PI * 0.75,
  attackCooldown: 0.45,
  baseDamage: 10,
  spearDamage: 25,

  wolfHealth: 40,
  wolfSpeed: 118,
  wolfBiteRange: 32,
  wolfBiteDamage: 8,
  wolfBiteCooldown: 1.0,
  wolvesPerNight: 3,

  fireWarmRadius: 150,
  fireFuelSeconds: 40,
  fireFeedInterval: 20, // a lit fire eats 1 wood from the pack every 20 s

  hungerMax: 100,
  hungerDrainPerSecond: 100 / 300, // a full belly lasts about 5 minutes
  starveDamagePerSecond: 2,
  coldDamagePerSecond: 2,

  berryHunger: 20,
  berryHeal: 5,
  mushroomHunger: 10,

  // What each craft costs. Recipes live here; crafting.js enforces them.
  recipes: {
    campfire: {
      name: 'Campfire',
      wood: 5,
      stone: 3,
      desc: 'Warmth at night. Wolves fear its light.',
    },
    fence: {
      name: 'Wooden Fence',
      wood: 4,
      desc: 'Blocks wolves. Ring your camp with it.',
    },
    spear: {
      name: 'Spear',
      wood: 2,
      stone: 1,
      desc: '+damage, +reach. One per survivor.',
    },
  },
};
