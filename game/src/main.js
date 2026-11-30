// Emberfall — boot. One job: build the engine on the canvas, stage a
// screenshot when the URL asks for one (#shot=1..4), and start the loop.
// The engine and its state are exposed for play-testing:
//   window.__emberfall = { engine, state }
// and a staged shot sets window.__emberfallShotReady once rendered.
import { CONFIG } from './config.js';
import { createEngine } from './engine.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1337);
const hash = new URLSearchParams(location.hash.slice(1));
const shot = Number(hash.get('shot') || 0);

const engine = createEngine(canvas, {
  seed,
  frozen: shot > 0,
  fixedTime: 12,
});
if (shot > 0) stageShot(engine.state, shot);

window.__emberfall = { engine, state: engine.state };
engine.start();

if (shot > 0) {
  // Snap the camera onto the staged scene, then flag the shot ready.
  const p = engine.state.player;
  engine.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.viewWidth, p.x - CONFIG.viewWidth / 2));
  engine.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - CONFIG.viewHeight, p.y - CONFIG.viewHeight / 2));
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.__emberfallShotReady = true;
    });
  });
}
