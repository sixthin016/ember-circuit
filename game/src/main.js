// Boot + game loop. In normal play this runs the title screen, the
// countdown and the race. With ?shot=<name> it stages one screenshot
// deterministically and stops, signalling window.__shotReady.
import { VIEW, FLOW } from './config.js';
import { buildTrack } from './track.js';
import { createRace, startCountdown, stepRace } from './race.js';
import { makeParticles, makeFx, stepParticles } from './particles.js';
import { paintStatic, renderWorld, raceCamera } from './render.js';
import { drawHUD, drawTitle, drawResults } from './hud.js';
import { drawMinimap } from './minimap.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w; canvas.height = VIEW.h;

const track = buildTrack();
const layer = paintStatic(track);
const input = makeInput();
input.attach();
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

// ---- screenshot mode ----
if (shotName) {
  try {
    const num = (k) => {
      const v = params.get(k);
      return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v);
    };
    const info = runShot(shotName, ctx, track, layer, {
      t: num('t'), dx: num('dx'), dy: num('dy'), cx: num('cx'), cy: num('cy'),
    });
    window.__shot = info;
    window.__shotReady = true;
  } catch (err) {
    console.error(err);
    window.__shotError = String(err && err.message ? err.message : err);
  }
} else {
  // ---- interactive mode ----
  const race = createRace(track);
  const particles = makeParticles(FLOW.seed);
  race.fx = makeFx(particles);
  race.paused = false;
  // Debug/test hook: the playtest reads state through this handle.
  window.__game = { race, particles, input, audio };
  let last = performance.now();
  let acc = 0;
  const DT = 1 / 60;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    // Global keys, edge-triggered.
    if (input.wasPressed('p') && race.state === 'racing') race.paused = !race.paused;
    if (input.wasPressed('m')) {
      audio.ensure();
      audio.setMuted(!audio.muted);
    }
    if (input.wasPressed('r')) restart();
    if (race.state === 'title' && (input.wasPressed('enter') || input.wasPressed(' '))) {
      audio.ensure();
      startCountdown(race);
    }
    if (!race.paused) {
      acc += elapsed;
      let n = 0;
      while (acc >= DT && n < 5) {
        if (race.state === 'racing' || race.state === 'countdown') {
          race.input = input.drive();
          stepRace(race, DT);
          stepParticles(particles, DT);
        }
        acc -= DT;
        n++;
      }
      if (n === 5) acc = 0;
    }
    // Audio follows the car.
    if (race.state === 'racing') {
      const p = race.cars[0];
      audio.setEngine(Math.abs(p.speed) / 432, p.drifting);
      if (race.finishedCount === 6 && !race.fanfared) {
        race.fanfared = true;
        audio.fanfare();
      }
    }
    // Draw.
    if (race.state === 'title') {
      renderWorld(ctx, race, particles, layer, { x: 1300, y: 850, zoom: 0.42 });
      drawTitle(ctx, race, layer);
    } else {
      renderWorld(ctx, race, particles, layer, raceCamera(race));
      drawMinimap(ctx, race);
      drawHUD(ctx, race, audio.muted);
      if (race.state === 'finished') drawResults(ctx, race);
    }
  }

  function restart() {
    const fresh = createRace(track);
    fresh.fx = makeFx(particles);
    fresh.paused = false;
    Object.keys(race).forEach((k) => delete race[k]);
    Object.assign(race, fresh);
    particles.smoke.length = 0;
    particles.sparks.length = 0;
    particles.skids.length = 0;
  }

  canvas.addEventListener('click', (e) => {
    audio.ensure();
    if (race.state !== 'title') return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (VIEW.w / r.width);
    const y = (e.clientY - r.top) * (VIEW.h / r.height);
    if (x > VIEW.w / 2 - 130 && x < VIEW.w / 2 + 130 && y > VIEW.h - 116 && y < VIEW.h - 64) {
      startCountdown(race);
    }
  });
  requestAnimationFrame(frame);
}
