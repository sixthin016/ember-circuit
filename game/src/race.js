// The race itself: state machine, laps, positions, results.
// Owns the clock and the standings; cars own their physics.
import { DRIVERS, LAPS, FLOW } from './config.js';
import { makeCar, stepCar, driveAI } from './cars.js';

export const CHECKPOINTS = [0.25, 0.5, 0.75];

export function createRace(track, opts = {}) {
  const autopilotPlayer = opts.autopilotPlayer ?? false;
  const cars = DRIVERS.map((d, i) => makeCar(d, i, track));
  // Grid order: player starts last (slot 5) so the race has somewhere
  // to go; rivals line up ahead in skill order.
  const grid = [cars[1], cars[2], cars[3], cars[4], cars[5], cars[0]];
  grid.forEach((c, i) => {
    const rebuilt = makeCar(c.driver, i, track);
    Object.assign(c, rebuilt);
  });
  const race = {
    track,
    cars,
    autopilotPlayer,
    state: 'title',       // title | countdown | racing | finished
    time: 0,              // race clock (runs only while racing)
    countdownT: 0,
    lights: 0,
    goT: 0,
    banner: null,         // { name, sub, until }
    bannerShown: new Set(),
    finishedCount: 0,
    results: null,
    input: { throttle: 0, brake: 0, steer: 0 },
    fx: null,             // particle sink, wired by the renderer
    onFinish: null,
  };
  return race;
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdownT = 0;
  race.lights = 0;
  race.time = 0;
}

export function startRace(race) {
  race.state = 'racing';
  race.time = 0;
  for (const c of race.cars) {
    c.lapStart = 0;
    c.progress = c.progress; // grid offset behind the line stays
  }
}

// One fixed step (dt = 1/60). Deterministic: same inputs, same race.
export function stepRace(race, dt) {
  if (race.state === 'countdown') {
    race.countdownT += dt;
    const lit = Math.min(FLOW.countdownLights,
      Math.floor(race.countdownT / (FLOW.lightMs / 1000)) + 1);
    race.lights = lit;
    if (race.countdownT >= FLOW.countdownLights * (FLOW.lightMs / 1000)) {
      startRace(race);
      race.goT = FLOW.goHoldMs / 1000;
    }
    return;
  }
  if (race.state !== 'racing') return;
  race.time += dt;
  if (race.goT > 0) race.goT -= dt;

  for (const car of race.cars) {
    if (car.finished) continue;
    let input;
    if (car.driver.player && !race.autopilotPlayer) input = race.input;
    else input = driveAI(car, race, dt);
    stepCar(car, input, dt, race.track, race.time, race.fx);

    // Checkpoints: a lap only counts once the car has passed all three.
    // (No checkpoints before the start line: grid cars sit behind it
    // with negative progress, and their lap fraction reads near 1.0.)
    const lapFrac = ((car.progress % race.track.total) + race.track.total) % race.track.total;
    const frac = lapFrac / race.track.total;
    if (car.progress >= 0) {
      CHECKPOINTS.forEach((cp, i) => { if (frac >= cp) car.checkpoints |= (1 << i); });
    }

    // Lap line: progress crossed a whole lap with all checkpoints set.
    const lapDone = Math.floor(car.progress / race.track.total) + 1;
    if (lapDone > car.lap && car.checkpoints === 0b111) {
      const lapTime = race.time - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap = lapDone;
      car.lapStart = race.time;
      car.checkpoints = 0;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishedCount++;
        if (car.driver.player && race.onFinish) race.onFinish(car);
      }
    }
    // Corner banner: first time through a named corner each lap.
    for (const corner of race.track.corners) {
      const key = `${car.lap}:${corner.name}`;
      if (car.driver.player && Math.abs(frac - corner.at) < 0.012 && !race.bannerShown.has(key)) {
        race.bannerShown.add(key);
        race.banner = { name: corner.name, sub: corner.sub, until: race.time + FLOW.bannerSeconds };
      }
    }
  }

  updatePositions(race);
  if (race.banner && race.time > race.banner.until) race.banner = null;

  // The race is over when the player finishes and the field is home
  // (or the clock runs out — the field always finishes well inside it).
  if (race.cars[0].finished && race.finishedCount >= race.cars.length) {
    race.state = 'finished';
    race.results = buildResults(race);
  }
}

export function updatePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((c, i) => { c.position = i + 1; });
  const winner = order[0];
  for (const c of race.cars) {
    c.gap = c.finished && winner.finished
      ? c.finishTime - winner.finishTime
      : (winner.progress - c.progress) / 400; // rough seconds
  }
}

export function buildResults(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return b.progress - a.progress;
  });
  return order.map((c, i) => ({
    pos: i + 1,
    name: c.driver.name,
    number: c.driver.number,
    color: c.driver.color,
    player: !!c.driver.player,
    total: c.finishTime,
    best: c.bestLap,
    gap: i === 0 ? 0 : (c.finishTime - order[0].finishTime),
  }));
}

// Drive a whole race headlessly with the autopilot (player included).
// Returns the finished race. Throws if the budget runs out — a shot
// that cannot finish is a failure to fix, never something to fake.
export function simulateRace(track, opts = {}) {
  const race = createRace(track, { autopilotPlayer: true });
  race.fx = opts.fx ?? null;
  startCountdown(race);
  const dt = 1 / 60;
  const maxSteps = Math.ceil(FLOW.simBudgetSeconds / dt);
  let steps = 0;
  while (race.state !== 'finished' && steps < maxSteps) {
    stepRace(race, dt);
    steps++;
  }
  if (race.state !== 'finished') {
    throw new Error(`simulateRace: race did not finish within ${FLOW.simBudgetSeconds}s budget`);
  }
  return race;
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
