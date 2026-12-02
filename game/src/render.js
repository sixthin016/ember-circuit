// Rendering: a pre-painted static world layer (grass, asphalt, kerbs,
// decor) plus one frame of live cars, skid marks, smoke and sparks.
// The static layer is painted once, so the game loop stays cheap.
import { WORLD, VIEW, TRACK, PALETTE, CAR, CAMERA } from './config.js';

// ---- static layer ----
export function paintStatic(track) {
  const layer = document.createElement('canvas');
  layer.width = WORLD.w; layer.height = WORLD.h;
  const g = layer.getContext('2d');
  const P = PALETTE;
  g.fillStyle = P.grassA;
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  // Grass variation: two greens + blotches, so no frame is flat grass.
  for (const p of track.decor.patches) {
    g.fillStyle = p.tone === 0 ? P.grassB : p.tone === 1 ? P.grassPatch : '#548c3e';
    g.globalAlpha = 0.55;
    g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.62, p.r * 0.7, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // Ponds in the infield, with a pale rim.
  for (const pond of track.decor.ponds) {
    g.fillStyle = '#7fb8c9';
    g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4f8fa8';
    g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx * 0.82, pond.ry * 0.78, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath(); g.ellipse(pond.x - pond.rx * 0.3, pond.y - pond.ry * 0.3, pond.rx * 0.3, pond.ry * 0.28, 0, 0, Math.PI * 2); g.fill();
  }
  const S = track.samples;
  const pathOf = (offset) => {
    g.beginPath();
    for (let i = 0; i <= S.length; i++) {
      const s = S[i % S.length];
      const x = s.x + s.nx * offset, y = s.y + s.ny * offset;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  };
  // Asphalt: dark edge, then the ribbon, then edge lines.
  pathOf(0); g.lineJoin = 'round';
  g.strokeStyle = P.asphaltEdge; g.lineWidth = TRACK.halfWidth * 2 + 10; g.stroke();
  g.strokeStyle = P.asphalt; g.lineWidth = TRACK.halfWidth * 2; g.stroke();
  pathOf(0);
  g.strokeStyle = P.lineWhite; g.lineWidth = 3; g.globalAlpha = 0.85; g.stroke();
  g.globalAlpha = 1;
  // Centre dashes.
  g.setLineDash([26, 34]);
  pathOf(0);
  g.strokeStyle = 'rgba(240,240,240,0.5)'; g.lineWidth = 3; g.stroke();
  g.setLineDash([]);
  // Kerbs: red/white blocks hugging both edges through every corner.
  for (const c of track.corners) {
    for (let k = -46; k <= 46; k += 8) {
      const i = (c.index + k + track.count) % track.count;
      const s = S[i];
      const red = ((k / 8) | 0) % 2 === 0;
      g.fillStyle = red ? P.kerbRed : P.kerbWhite;
      for (const side of [-1, 1]) {
        const x = s.x + s.nx * side * (TRACK.halfWidth + 2);
        const y = s.y + s.ny * side * (TRACK.halfWidth + 2);
        g.save(); g.translate(x, y); g.rotate(Math.atan2(s.ty, s.tx));
        g.fillRect(-5, -5, 10, 10); g.restore();
      }
    }
  }
  // Start line: a chequered band across the ribbon.
  const s0 = S[0];
  for (let r = -2; r < 2; r++) {
    for (let cI = -7; cI < 7; cI++) {
      g.fillStyle = (r + cI) % 2 === 0 ? '#111' : '#f5f5f5';
      const lx = s0.x + s0.tx * (r * 9 + 4.5) + s0.nx * cI * 8;
      const ly = s0.y + s0.ty * (r * 9 + 4.5) + s0.ny * cI * 8;
      g.save(); g.translate(lx, ly); g.rotate(Math.atan2(s0.ty, s0.tx));
      g.fillRect(-4.5, -4, 9, 8); g.restore();
    }
  }
  // Corner names painted on the ground, low-key, part of the circuit.
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const c of track.corners) {
    g.save();
    g.translate(c.x, c.y); g.rotate(Math.atan2(S[c.index].ty, S[c.index].tx));
    g.font = 'bold 34px Arial, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillText(c.name, 0, -TRACK.halfWidth - 34);
    g.restore();
  }
  // Tyre stacks outside the corners.
  for (const st of track.decor.stacks) {
    g.fillStyle = '#1c1c20';
    g.beginPath(); g.arc(st.x, st.y, st.r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a3a40';
    g.beginPath(); g.arc(st.x, st.y, st.r * 0.55, 0, Math.PI * 2); g.fill();
  }
  // Sponsor boards along the straights.
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const b of track.decor.boards) {
    g.save(); g.translate(b.x, b.y); g.rotate(b.rot);
    g.fillStyle = PALETTE.boardInk; g.fillRect(-34, -11, 68, 22);
    g.fillStyle = '#ffd76a'; g.font = 'bold 13px Arial, sans-serif';
    g.fillText(b.text, 0, 1); g.restore();
  }
  // Grandstands: stepped rows in sunset yellow.
  for (const st of track.decor.stands) {
    g.save(); g.translate(st.x, st.y); g.rotate(st.rot);
    g.fillStyle = '#8a6d1f'; g.fillRect(-st.w / 2, -st.h / 2 - 6, st.w, st.h + 12);
    for (let r = 0; r < st.rows; r++) {
      g.fillStyle = r % 2 ? '#e8b93c' : '#f5cf5e';
      g.fillRect(-st.w / 2 + 6, -st.h / 2 + r * (st.h / st.rows), st.w - 12, st.h / st.rows - 3);
    }
    g.restore();
  }
  // Trees: dark trunk dot, two-tone canopy.
  for (const t of track.decor.trees) {
    g.fillStyle = '#5a3a22';
    g.beginPath(); g.arc(t.x, t.y + t.r * 0.5, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = t.tone === 0 ? P.treeDark : P.treeLight;
    g.beginPath(); g.arc(t.x, t.y, t.r, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2); g.fill();
  }
  return layer;
}

// ---- per-frame world ----
export function renderWorld(ctx, race, particles, layer, camera) {
  const { w, h } = VIEW;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#233d1e';
  ctx.fillRect(0, 0, w, h);
  const z = camera.zoom;
  const ox = w / 2 - camera.x * z, oy = h / 2 - camera.y * z;
  ctx.save();
  ctx.setTransform(z, 0, 0, z, ox, oy);
  ctx.drawImage(layer, 0, 0);
  // Skid marks: short dark dashes along the drift line.
  ctx.strokeStyle = 'rgba(20,20,22,0.55)';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const m of particles.skids) {
    const a = Math.max(0, 0.55 - m.life * 0.012);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(m.x - Math.cos(m.angle) * 7, m.y - Math.sin(m.angle) * 7);
    ctx.lineTo(m.x + Math.cos(m.angle) * 7, m.y + Math.sin(m.angle) * 7);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Cars, back of the pack first so the leader paints on top.
  const order = [...race.cars].sort((a, b) => a.position - b.position);
  for (const car of order) drawCar(ctx, car, race);
  // Smoke above the cars, sparks above everything.
  for (const p of particles.smoke) {
    const a = Math.max(0, 0.5 * (1 - p.life / p.maxLife));
    ctx.fillStyle = `${PALETTE.smoke}${a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of particles.sparks) {
    ctx.fillStyle = PALETTE.spark;
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawCar(ctx, car, race) {
  const d = car.driver;
  const isPlayer = !!d.player;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(3, 5, CAR.length * 0.52, CAR.width * 0.55, car.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(car.angle + (car.spin || 0));
  // Player halo + white outline so the car reads at any scale.
  if (isPlayer) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, CAR.length * 0.72, CAR.width * 0.95, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    roundRect(ctx, -CAR.length / 2 - 2, -CAR.width / 2 - 2, CAR.length + 4, CAR.width + 4, 7);
    ctx.stroke();
  }
  // Body.
  ctx.fillStyle = d.color;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
  ctx.fill();
  ctx.fillStyle = d.dark;
  roundRect(ctx, -CAR.length * 0.18, -CAR.width / 2 + 3, CAR.length * 0.36, CAR.width - 6, 4);
  ctx.fill();
  // Nose + number.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(CAR.length / 2, -CAR.width / 2 + 4);
  ctx.lineTo(CAR.length / 2 + 6, 0); ctx.lineTo(CAR.length / 2, CAR.width / 2 - 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = d.dark === '#7d7d88' ? '#222' : '#fff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(d.number), -2, 0.5);
  ctx.restore();
  // Player chevron: big yellow marker floating above the car, bobbing.
  if (isPlayer) {
    const bob = Math.sin(race.time * 5) * 3;
    const cy = car.y - CAR.width / 2 - 30 + bob;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.moveTo(car.x - 17, cy + 4); ctx.lineTo(car.x, cy + 20); ctx.lineTo(car.x + 17, cy + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd21f';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(car.x - 15, cy); ctx.lineTo(car.x, cy + 15); ctx.lineTo(car.x + 15, cy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Name tag — skipped when another car is within 40 units, so tags
  // never pile up into one unreadable blob in a pack.
  const crowded = race.cars.some((o) => o !== car
    && Math.hypot(o.x - car.x, o.y - car.y) < 40 && o.position < car.position);
  if (!crowded) {
    ctx.save();
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const label = isPlayer ? 'YOU' : d.name;
    const tw = ctx.measureText(label).width + 10;
    const ty = car.y - CAR.width / 2 - (isPlayer ? 52 : 16);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, car.x - tw / 2, ty - 15, tw, 16, 4); ctx.fill();
    ctx.fillStyle = isPlayer ? '#ffd21f' : '#fff';
    ctx.fillText(label, car.x, ty + 0.5);
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- cameras ----
export function raceCamera(race) {
  const p = race.cars[0];
  return {
    x: p.x + Math.cos(p.angle) * CAMERA.lookAhead,
    y: p.y + Math.sin(p.angle) * CAMERA.lookAhead,
    zoom: CAMERA.raceZoom,
  };
}
