// Cars: arcade physics with a velocity vector (so drifts happen for
// real) plus the AI that drives five of the six cars. Pure math, no
// canvas — the headless sim and the browser run this same code.
import { PHYSICS, RUBBER, CAR, DRIVERS, LAPS, TRACK } from './config.js';
import { nearestIndex, nearestIndexFull, lateralOffset } from './track.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;

// Verge width lives on the track module's side of the fence.
const TRACK_VERGE = 26;

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function makeCar(driver, gridSlot, track) {
  // Grid: two abreast, two rows back from the line, player at the back
  // of the pack so the race has somewhere to go.
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const back = 46 + row * 62;
  const lat = side * 30;
  const s0 = track.samples[0];
  const x = s0.x - s0.tx * back + s0.nx * lat;
  const y = s0.y - s0.ty * back + s0.ny * lat;
  return {
    driver,
    x, y,
    angle: Math.atan2(s0.ty, s0.tx),
    vx: 0, vy: 0,
    speed: 0,           // signed forward speed
    steer: 0,
    throttle: 0, brake: 0,
    drifting: false,
    driftTime: 0,
    offTrack: false,
    scraping: false,
    sampleIndex: 0,
    progress: -back,    // continuous distance along the lap
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    lastLap: null,
    bestLap: null,
    checkpoints: 0,     // bitmask of the 3 lap checkpoints passed
    finished: false,
    finishTime: null,
    position: gridSlot + 1,
    gap: 0,
    spin: 0,            // visual lean while drifting
    rng: makeRng(9000 + gridSlot * 7919),
  };
}

// One physics step. `input` is { throttle 0..1, brake 0..1, steer -1..1 }
// for the player; the AI fills it in from driveAI before calling step.
export function stepCar(car, input, dt, track, raceTime, fx) {
  const P = PHYSICS;
  const near = nearestIndex(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  const s = track.samples[near.index];
  const lat = (car.x - s.x) * s.nx + (car.y - s.y) * s.ny;
  const absLat = Math.abs(lat);
  car.offTrack = absLat > track.halfWidth + 6;
  const onGrass = absLat > track.halfWidth + TRACK_VERGE;
  const fxDir = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const rx = -fxDir.y, ry = fxDir.x;
  let vf = car.vx * fxDir.x + car.vy * fxDir.y;
  let vr = car.vx * rx + car.vy * ry;

  // Steering: authority fades with speed, and only bites while moving.
  const yaw = P.yawBase / (1 + Math.abs(vf) * P.yawFalloff);
  const speedSign = vf >= 0 ? 1 : -1;
  const steerRate = input.steer * yaw * Math.min(1, Math.abs(vf) / 55) * speedSign;
  car.angle += steerRate * dt;
  car.steer = input.steer;

  // Drift: hard steering at speed breaks the rear loose. Grip drops,
  // the tail steps out, smoke and skid marks follow.
  const wantDrift = Math.abs(input.steer) > P.driftSteer && Math.abs(vf) > P.driftSpeed && !onGrass;
  car.drifting = wantDrift;
  if (wantDrift) car.driftTime += dt; else car.driftTime = 0;

  // Engine / brake along the heading.
  const accel = (car.driver.player ? P.playerAccel : P.aiAccel * car.driver.skill)
    * (onGrass ? P.grassAccel : 1);
  const top = car.topSpeed ?? P.topSpeed;
  if (input.throttle > 0 && vf < top) vf += accel * input.throttle * dt;
  if (input.brake > 0) {
    if (vf > 12) vf -= P.brake * input.brake * dt;
    else vf -= P.brake * 0.45 * input.brake * dt; // reverse
    if (vf < -P.reverseTop) vf = -P.reverseTop;
  }
  // Drag + rolling resistance; grass drags much harder.
  vf *= Math.exp(-(P.drag + (onGrass ? P.grassDrag : 0)) * dt);
  if (Math.abs(vf) < P.rolling * dt && input.throttle === 0) vf = 0;
  else if (input.throttle === 0) vf -= Math.sign(vf) * P.rolling * dt;
  if (onGrass && vf > P.grassTop) vf = P.grassTop;

  // Lateral velocity decays with grip; drifting keeps the slide alive.
  const grip = wantDrift ? P.driftGrip : P.grip;
  vr *= Math.exp(-grip * dt);
  car.spin = vr * 0.0016;

  // Recompose velocity, move, then deal with the wall.
  const ndx = Math.cos(car.angle), ndy = Math.sin(car.angle);
  const nrx = -ndy, nry = ndx;
  car.vx = ndx * vf + nrx * vr;
  car.vy = ndy * vf + nry * vr;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const after = nearestIndex(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = after.index;
  const s2 = track.samples[after.index];
  const lat2 = (car.x - s2.x) * s2.nx + (car.y - s2.y) * s2.ny;
  const limit = track.halfWidth + 26 + 20; // verge + wall margin
  car.scraping = false;
  if (Math.abs(lat2) > limit) {
    // Slide along the wall: kill the outward component, keep the rest,
    // and creep forward along the track while the throttle is held so a
    // car can never beach itself against the wall.
    const push = Math.sign(lat2);
    car.x = s2.x + s2.nx * push * limit;
    car.y = s2.y + s2.ny * push * limit;
    const outVx = car.vx * s2.nx * push + car.vy * s2.ny * push;
    if (outVx > 0) {
      car.vx -= s2.nx * push * outVx;
      car.vy -= s2.ny * push * outVx;
    }
    if (input.throttle > 0) {
      car.vx += s2.tx * 330 * dt;
      car.vy += s2.ty * 330 * dt;
    }
    if (Math.abs(vf) > 120) {
      car.scraping = true;
      if (fx) fx.spark(car.x + s2.nx * push * 12, car.y + s2.ny * push * 12, raceTime);
    }
  }

  // Continuous progress: index delta inside the window, wrapped.
  let di = after.index - near.index;
  if (di > track.count / 2) di -= track.count;
  if (di < -track.count / 2) di += track.count;
  car.progress += di * track.spacing;
  car.speed = vf;

  // Drift effects: smoke from the rear wheels, marks on the asphalt.
  if (wantDrift && fx && Math.abs(vf) > 120) {
    const bx = car.x - ndx * CAR.length * 0.42;
    const by = car.y - ndy * CAR.length * 0.42;
    fx.smoke(bx + nrx * 8, by + nry * 8, raceTime);
    fx.smoke(bx - nrx * 8, by - nry * 8, raceTime);
    fx.skid(bx, by, car.angle, raceTime);
  }
  if (car.scraping && fx) fx.spark(car.x, car.y, raceTime);
  return car;
}

// ---- AI ----
export function driveAI(car, race, dt) {
  const track = race.track;
  const P = PHYSICS;
  // Stanley steering: hold the racing line. The heading error pulls
  // the nose onto the track direction; the lateral error pulls the car
  // back onto the centreline. (Pure pursuit chased a far point across
  // the fold and cut every corner — cars ran wide into the wall at the
  // hairpin and the left-hander and crawled there for seconds.)
  const s = track.samples[car.sampleIndex];
  const headingErr = wrapAngle(Math.atan2(s.ty, s.tx) - car.angle);
  const lat = lateralOffset(track, car.sampleIndex, car.x, car.y);
  // A touch of wobble so rivals do not drive on rails.
  const wob = Math.sin(race.time * 0.7 + car.driver.number) * 4;
  let steer = Math.max(-1, Math.min(1,
    headingErr * 2.2 - Math.atan2(2.6 * (lat + wob), Math.max(70, Math.abs(car.speed)))));
  // Corner speed: the car can only turn as fast as its steering
  // authority allows. Yaw rate falls with speed (yaw = 2.5 / (1 + v *
  // 0.0035)), so the fastest speed that still holds a corner of radius
  // r solves v^2 / r = yaw(v) * v — a quadratic in v. The 0.92 margin
  // keeps the car off the wall instead of grinding along it.
  let maxCurve = 0;
  for (let k = 0; k < 70; k++) {
    const c = Math.abs(track.samples[(car.sampleIndex + k) % track.count].curveSmooth);
    if (c > maxCurve) maxCurve = c;
  }
  let cornerSpeed = 9999;
  if (maxCurve > 0.00001) {
    // Racing-line radius: the car cuts the corner, entering wide and
    // clipping the apex, so the radius it actually drives is larger
    // than the centreline's by most of the track width. Without this
    // the field brakes to the apex kink's speed for the whole corner
    // and crawls through every U-turn.
    const r = 1 / maxCurve + TRACK.halfWidth * 0.6;
    cornerSpeed = 0.90 * (-1 + Math.sqrt(1 + 0.035 * r)) / 0.007;
  }
  // Rubber-band against the player: quicker from behind, gentler ahead.
  // The autopilot player runs at the human top speed, so it can win.
  let top = car.driver.player
    ? P.topSpeed
    : P.aiTopSpeed * car.driver.skill;
  const player = race.cars[0];
  if (player && !car.driver.player) {
    top *= (car.progress < player.progress ? RUBBER.behind : RUBBER.ahead);
  }
  const wantSpeed = Math.min(top, cornerSpeed);
  car.topSpeed = wantSpeed;
  let throttle = 0, brake = 0;
  if (car.speed < wantSpeed) throttle = 1;
  else if (car.speed > wantSpeed * 1.06) brake = 1;
  // A small skill-scaled wobble in the braking point.
  if (car.rng.next() < 0.002) steer += (car.rng.next() - 0.5) * 0.1;
  return { throttle, brake, steer };
}

export { DRIVERS, LAPS };
