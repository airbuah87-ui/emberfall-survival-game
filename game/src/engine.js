// Emberfall — the game loop. One job: read input, advance the pure rules
// from mechanics.js, keep the camera on the player, and hand each frame to
// the renderer. All rules live in mechanics.js; this file only wires them.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';
import {
  CYCLE,
  newGameState,
  populateWorld,
  isNight,
  nearestResource,
  gatherTick,
  eat,
  tickSurvival,
  tickWolves,
  playerAttack,
  advanceClock,
  computeScore,
} from './mechanics.js';
import { craft } from './crafting.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';

const OBSTACLE_RADIUS = { tree: 20, rock: 20 };

export function createEngine(canvas, opts = {}) {
  const seed = opts.seed ?? 1337;
  const frozen = !!opts.frozen; // screenshot mode: render only, no logic ticks
  const fixedTime = opts.fixedTime ?? 12; // visual clock in frozen mode
  const rng = makeRng(seed);
  const input = createInput(canvas);
  const audio = createAudio();
  const ctx = canvas.getContext('2d');

  let state = newGameState(seed);
  populateWorld(state, rng);
  state.craftOpen = false;
  state.toasts = [];

  const camera = { x: 0, y: 0 };
  let rafId = 0;
  let lastNow = 0;
  let running = false;

  function pushToast(text) {
    state.toasts.push({ text, ttl: 4 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function drainLog() {
    while (state.log.length > 0) pushToast(state.log.shift());
  }

  function reset() {
    const keepSeed = seed;
    state = newGameState(keepSeed);
    populateWorld(state, makeRng(keepSeed + state.day));
    state.craftOpen = false;
    state.toasts = [];
    state.phase = 'playing';
  }

  function centerCamera() {
    const p = state.player;
    const tx = Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.viewWidth, p.x - CONFIG.viewWidth / 2));
    const ty = Math.max(0, Math.min(CONFIG.worldHeight - CONFIG.viewHeight, p.y - CONFIG.viewHeight / 2));
    camera.x += (tx - camera.x) * 0.2;
    camera.y += (ty - camera.y) * 0.2;
  }

  function movePlayer(dt) {
    const p = state.player;
    let mx = 0;
    let my = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) my -= 1;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) my += 1;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) mx -= 1;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) mx += 1;
    if (mx === 0 && my === 0) return;
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    p.facing = Math.atan2(my, mx);
    const step = CONFIG.playerSpeed * dt;
    let nx = p.x + mx * step;
    let ny = p.y + my * step;
    // Trees and rocks are solid: slide around them instead of through them.
    for (const r of state.resources) {
      const rad = OBSTACLE_RADIUS[r.kind];
      if (!rad) continue;
      const d = Math.hypot(nx - r.x, ny - r.y);
      const min = rad + p.radius - 4;
      if (d > 0 && d < min) {
        const push = min - d;
        nx += ((nx - r.x) / d) * push;
        ny += ((ny - r.y) / d) * push;
      }
    }
    p.x = Math.max(p.radius, Math.min(CONFIG.worldWidth - p.radius, nx));
    p.y = Math.max(p.radius, Math.min(CONFIG.worldHeight - p.radius, ny));
  }

  function update(dt) {
    const p = state.player;
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);

    // Global keys, in every phase.
    if (input.pressed('KeyM')) {
      const m = audio.toggleMute();
      pushToast(m ? 'Sound muted.' : 'Sound on.');
    }

    if (state.phase === 'menu') {
      if (input.pressed('Enter') || input.consumeClick()) {
        audio.ensure();
        audio.uiClick();
        state.phase = 'playing';
      }
      return;
    }
    if (state.phase === 'over') {
      if (input.pressed('KeyR') || input.consumeClick()) {
        audio.uiClick();
        reset();
      }
      return;
    }
    if (state.phase === 'paused') {
      if (input.pressed('Escape') || input.pressed('KeyP')) state.phase = 'playing';
      return;
    }

    // Playing.
    if (input.pressed('Escape') || input.pressed('KeyP')) {
      state.phase = 'paused';
      return;
    }
    movePlayer(dt);

    // Gather: hold E near a node.
    if (input.isDown('KeyE')) {
      const target = nearestResource(state, CONFIG.gatherRange);
      if (target) {
        if (p.gatherTargetId !== target.id) p.gatherProgress = 0;
        p.gatherTargetId = target.id;
        const done = gatherTick(state, dt);
        if (done) {
          audio.pickup();
          pushToast(`+1 ${done.item === 'wood' ? 'wood' : done.item}`);
        }
      } else {
        p.gatherTargetId = null;
        p.gatherProgress = 0;
      }
    } else {
      p.gatherTargetId = null;
      p.gatherProgress = 0;
    }

    // Attack: Space swings toward facing; a click swings toward the cursor.
    const click = input.consumeClick();
    if (input.pressed('Space')) {
      const res = playerAttack(state, p.facing);
      if (res.hits > 0) audio.hit();
    } else if (click) {
      const wx = click.x + camera.x;
      const wy = click.y + camera.y;
      const res = playerAttack(state, Math.atan2(wy - p.y, wx - p.x));
      if (res.hits > 0) audio.hit();
    }

    // Craft menu.
    if (input.pressed('KeyB')) {
      state.craftOpen = !state.craftOpen;
      audio.uiClick();
    }
    if (state.craftOpen) {
      const pick = input.pressed('Digit1')
        ? 'campfire'
        : input.pressed('Digit2')
          ? 'fence'
          : input.pressed('Digit3')
            ? 'spear'
            : null;
      if (pick) {
        const res = craft(state, pick);
        if (res.ok) audio.craft();
        else pushToast(`Cannot craft: ${res.reason}.`);
      }
    }

    // Eat: Q prefers berries, falls back to mushrooms.
    if (input.pressed('KeyQ')) {
      const res = state.inv.berry > 0 ? eat(state, 'berry') : eat(state, 'mushroom');
      if (res.ok) audio.eat();
      else pushToast('Nothing to eat — gather berries first.');
    }

    tickSurvival(state, dt);
    if (state.phase !== 'playing') {
      if (state.phase === 'over') audio.gameOver();
      drainLog();
      return;
    }
    tickWolves(state, dt, rng);
    if (state.phase === 'over') {
      audio.gameOver();
      drainLog();
      return;
    }
    const wasNight = isNight(state);
    advanceClock(state, dt, rng);
    if (!wasNight && isNight(state)) audio.howl();

    for (const t of state.toasts) t.ttl -= dt;
    state.toasts = state.toasts.filter((t) => t.ttl > 0);
    drainLog();
    centerCamera();
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastNow) / 1000 || 0.016);
    lastNow = now;
    if (!frozen) update(dt);
    const t = frozen ? fixedTime : now / 1000;
    render(ctx, state, camera, t, frozen);
    rafId = requestAnimationFrame(frame);
  }

  return {
    get state() {
      return state;
    },
    get camera() {
      return camera;
    },
    audio,
    input,
    score() {
      return computeScore(state);
    },
    start() {
      if (running) return;
      running = true;
      input.attach();
      centerCamera();
      lastNow = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
      input.detach();
    },
  };
}
