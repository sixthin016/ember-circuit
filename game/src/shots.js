// Staged screenshots: every shot is a real race, played by the same
// autopilot as the AI, frozen at a chosen moment. Nothing is pasted
// on top — no float text, no fake popups. If the race cannot finish
// inside its budget the shot FAILS loudly instead of faking a result.
import { FLOW, SHOTS, CAMERA, VIEW } from './config.js';
import { createRace, startCountdown, stepRace, formatTime } from './race.js';
import { makeParticles, makeFx, stepParticles } from './particles.js';
import { renderWorld, raceCamera } from './render.js';
import { drawHUD, drawTitle, drawResults } from './hud.js';
import { drawMinimap } from './minimap.js';

const DT = 1 / 60;

// Step the race and its particles together, fixed dt, deterministic.
function advance(race, particles, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepRace(race, DT);
    stepParticles(particles, DT);
  }
}

function freshRace(track) {
  const race = createRace(track, { autopilotPlayer: true });
  const particles = makeParticles(FLOW.seed);
  race.fx = makeFx(particles);
  return { race, particles };
}

function paintFrame(ctx, race, particles, layer, camera) {
  renderWorld(ctx, race, particles, layer, camera);
  if (race.state !== 'title') {
    drawMinimap(ctx, race);
    drawHUD(ctx, race, false);
  }
  if (race.state === 'finished') drawResults(ctx, race);
}

// Cover: lap 2, out of the EMBER HAIRPIN onto the middle straight —
// speed up, pack spread, the fold still in frame, the player marked.
// The freeze second and the camera offset come from `opts` (the
// capture page passes ?t= &dx= &dy= through) so the cover can be
// tuned from real renders instead of guessed numbers.
function stageCover(ctx, track, layer, opts = {}) {
  const coverT = opts.t ?? SHOTS.coverSeconds;
  const camDx = opts.dx ?? SHOTS.coverCamDx;
  const camDy = opts.dy ?? SHOTS.coverCamDy;
  const { race, particles } = freshRace(track);
  startCountdown(race);
  advance(race, particles, FLOW.countdownLights * (FLOW.lightMs / 1000) + coverT);
  if (race.state !== 'racing') {
    throw new Error(`cover: race not racing at freeze (state=${race.state})`);
  }
  const p = race.cars[0];
  const a = p.angle;
  // A fixed world-space camera (opts.cx/cy, else the tuned SHOTS
  // point) frames the fold itself; a player-relative offset (dx/dy)
  // is the fallback for tuning runs.
  const cam = (opts.cx !== undefined && opts.cy !== undefined)
    ? { x: opts.cx, y: opts.cy, zoom: CAMERA.coverZoom }
    : (SHOTS.coverCamX !== undefined && SHOTS.coverCamY !== undefined)
      ? { x: SHOTS.coverCamX, y: SHOTS.coverCamY, zoom: CAMERA.coverZoom }
      : {
        x: p.x + Math.cos(a) * camDx - Math.sin(a) * camDy,
        y: p.y + Math.sin(a) * camDx + Math.cos(a) * camDy,
        zoom: CAMERA.coverZoom,
      };
  paintFrame(ctx, race, particles, layer, cam);
  return {
    name: 'cover',
    raceTime: race.time,
    lap: p.lap,
    speedKmh: Math.round(Math.abs(p.speed) * 0.5),
    position: p.position,
    player: { x: Math.round(p.x), y: Math.round(p.y) },
  };
}

// Title: the whole circuit, the name, the grid, START RACE.
function stageTitle(ctx, track, layer) {
  const { race } = freshRace(track);
  renderWorld(ctx, race, makeParticles(FLOW.seed), layer, {
    x: 1300, y: 850, zoom: CAMERA.titleZoom,
  });
  drawTitle(ctx, race, layer);
  return { name: 'title' };
}

// Start: GO + 1.5s — the grid is moving, the lights are green.
function stageStart(ctx, track, layer) {
  const { race, particles } = freshRace(track);
  startCountdown(race);
  advance(race, particles,
    FLOW.countdownLights * (FLOW.lightMs / 1000) + SHOTS.startSeconds);
  if (race.state !== 'racing') throw new Error(`start: race not racing (state=${race.state})`);
  paintFrame(ctx, race, particles, layer, raceCamera(race));
  const p = race.cars[0];
  return {
    name: 'start',
    raceTime: race.time,
    speedKmh: Math.round(Math.abs(p.speed) * 0.5),
    position: p.position,
  };
}

// Finish: the whole race, played to the flag, then the results table.
// No finish-forcing anywhere: simulateRace throws if the budget runs out.
function stageFinish(ctx, track, layer) {
  const { race, particles } = freshRace(track);
  startCountdown(race);
  const maxSteps = Math.ceil(FLOW.simBudgetSeconds / DT);
  let steps = 0;
  while (race.state !== 'finished' && steps < maxSteps) {
    stepRace(race, DT);
    stepParticles(particles, DT);
    steps++;
  }
  if (race.state !== 'finished') {
    throw new Error(`finish: race did not finish within ${FLOW.simBudgetSeconds}s`);
  }
  paintFrame(ctx, race, particles, layer, raceCamera(race));
  const p = race.cars[0];
  return {
    name: 'finish',
    raceTime: race.time,
    total: formatTime(p.finishTime),
    position: p.position,
    results: race.results.map((r) => `${r.name} P${r.pos} ${formatTime(r.best)} +${r.gap.toFixed(3)}`),
  };
}

export const STAGES = { cover: stageCover, title: stageTitle, start: stageStart, finish: stageFinish };

// Entry point used by the capture page: ?shot=cover&seed=1
// Cover tuning rides on ?t= (freeze second), ?dx= and ?dy= (camera
// offset ahead/up from the player, world units).
export function runShot(name, ctx, track, layer, opts = {}) {
  const stage = STAGES[name];
  if (!stage) throw new Error(`unknown shot: ${name}`);
  return stage(ctx, track, layer, opts);
}

export { VIEW };
