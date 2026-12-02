// Particles: drift smoke, tyre marks and wall sparks.
// Pure data: the sim owns the lists, the renderer draws them. Smoke
// and sparks fade; skid marks stay on the asphalt for the rest of the
// race (capped, oldest first) so a drift through the hairpin leaves a
// visible story on the track.
import { makeRng } from './random.js';

export function makeParticles(seed = 4242) {
  return {
    rng: makeRng(seed),
    smoke: [],   // { x, y, vx, vy, life, maxLife, size }
    sparks: [],  // { x, y, vx, vy, life }
    skids: [],   // { x, y, angle, life }
  };
}

// The sink the car physics calls: fx.smoke / fx.skid / fx.spark.
export function makeFx(particles) {
  return {
    smoke(x, y, t) {
      if (particles.smoke.length > 260) particles.smoke.shift();
      const r = particles.rng;
      particles.smoke.push({
        x, y,
        vx: r.bell() * 26, vy: r.bell() * 26 - 14,
        life: 0, maxLife: r.range(0.5, 0.9), size: r.range(9, 15),
      });
    },
    skid(x, y, angle, t) {
      if (particles.skids.length > 520) particles.skids.shift();
      particles.skids.push({ x, y, angle, life: 0 });
    },
    spark(x, y, t) {
      if (particles.sparks.length > 120) particles.sparks.shift();
      const r = particles.rng;
      for (let i = 0; i < 3; i++) {
        particles.sparks.push({
          x, y,
          vx: r.bell() * 190, vy: r.bell() * 190 - 40,
          life: 0, maxLife: r.range(0.15, 0.4),
        });
      }
    },
  };
}

export function stepParticles(particles, dt) {
  for (const p of particles.smoke) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.size += 26 * dt;
    p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
  }
  particles.smoke = particles.smoke.filter((p) => p.life < p.maxLife);
  for (const p of particles.sparks) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 320 * dt;
  }
  particles.sparks = particles.sparks.filter((p) => p.life < p.maxLife);
  for (const m of particles.skids) m.life += dt;
  // Skid marks live ~40s, then fade out.
  particles.skids = particles.skids.filter((m) => m.life < 40);
}
