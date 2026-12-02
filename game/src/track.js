// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled
// into a dense polyline the physics, the AI, the minimap and the renderer
// all share. Pure data + math, no canvas, so the headless sim imports it
// directly and the browser renders the same numbers.
import { TRACK_POINTS, TRACK, CORNERS, FLOW, PALETTE } from './config.js';
import { makeRng } from './random.js';

// Centripetal Catmull-Rom through four points, t in [0, 1]. The
// centripetal form (knot spacing by sqrt of chord length) never makes
// the cusps and loops a uniform spline cuts at a sharp direction
// change — the hairpin and the left-hander stay smooth arcs the cars
// can actually follow instead of kinks that throw them at the wall.
function catmull(p0, p1, p2, p3, t) {
  const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const d23 = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const t0 = 0;
  const t1 = t0 + Math.pow(d01, 0.5);
  const t2 = t1 + Math.pow(d12, 0.5);
  const t3 = t2 + Math.pow(d23, 0.5);
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, ta, tb, u) => {
    const f = (u - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const a1 = lerp(p0, p1, t0, t1, tt);
  const a2 = lerp(p1, p2, t1, t2, tt);
  const a3 = lerp(p2, p3, t2, t3, tt);
  const b1 = lerp(a1, a2, t0, t2, tt);
  const b2 = lerp(a2, a3, t1, t3, tt);
  return lerp(b1, b2, t1, t2, tt);
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  // Sample the spline densely: one point every ~7 world units.
  const raw = [];
  const perSeg = 26;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i];
    const p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) raw.push(catmull(p0, p1, p2, p3, k / perSeg));
  }
  // Resample to even arc-length spacing so "index" means "distance".
  const spacing = 7;
  const samples = [];
  let acc = 0;
  let prev = raw[0];
  samples.push({ x: prev[0], y: prev[1], d: 0 });
  for (let i = 1; i <= raw.length; i++) {
    const p = raw[i % raw.length];
    const dx = p[0] - prev[0], dy = p[1] - prev[1];
    const seg = Math.hypot(dx, dy);
    let left = seg;
    while (acc + left >= spacing) {
      const need = spacing - acc;
      const f = need / seg;
      const nx = prev[0] + dx * f, ny = prev[1] + dy * f;
      samples.push({ x: nx, y: ny, d: samples[samples.length - 1].d + spacing });
      prev = [nx, ny];
      left -= need;
      acc = 0;
    }
    acc += left;
    prev = p;
  }
  const total = samples[samples.length - 1].d + acc;
  const count = samples.length;
  // Tangents, normals and curvature per sample.
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    const s = samples[i];
    const tx = b.x - a.x, ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    s.tx = tx / len; s.ty = ty / len;
    s.nx = -s.ty; s.ny = s.tx;
    // Curvature from the heading change over a short window.
    const a2 = samples[(i - 6 + count) % count];
    const b2 = samples[(i + 6) % count];
    const h1 = Math.atan2(a.y - a2.y, a.x - a2.x);
    const h2 = Math.atan2(b2.y - b.y, b2.x - b.x);
    let dh = h2 - h1;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    // Curvature from the heading change over a short window: h1 is the
    // heading of the segment ending just before this sample, h2 the one
    // starting just after. Their midpoints sit 7 samples apart, so the
    // arc between them is 7 * spacing — dividing by anything else
    // (an earlier version divided by 12 * spacing) understates every
    // corner by ~1.7x and sends cars into the wall too fast.
    s.curve = dh / (7 * spacing);
    s.frac = s.d / total;
  }
  // Smoothed curvature for the AI's corner-speed decision: a spline
  // kinks for a few samples at a turn's apex, and one spiked sample
  // must not make the whole field brake to a crawl. Real corners span
  // hundreds of units, so a +/-10-sample average keeps them and washes
  // the kinks out.
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -10; k <= 10; k++) sum += samples[(i + k + count) % count].curve;
    samples[i].curveSmooth = sum / 21;
  }
  const track = {
    samples, count, total, spacing,
    halfWidth: TRACK.halfWidth,
    corners: CORNERS.map((c) => ({
      ...c,
      index: Math.floor(c.at * count),
      x: samples[Math.floor(c.at * count)].x,
      y: samples[Math.floor(c.at * count)].y,
    })),
    start: { x: samples[0].x, y: samples[0].y, tx: samples[0].tx, ty: samples[0].ty },
  };
  track.decor = buildDecor(track);
  return track;
}

// ---- nearest-sample lookup, windowed so a cut across the infield can
// never teleport a car forward: the search only looks near where the
// car was last seen. ----
export function nearestIndex(track, x, y, hint, window = 48) {
  const { samples, count } = track;
  let best = hint, bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + count) % count;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Full scan (only used once, at race start, to seed each car's hint).
export function nearestIndexFull(track, x, y) {
  const { samples, count } = track;
  let best = 0, bestD = Infinity;
  for (let i = 0; i < count; i++) {
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed lateral offset from the centreline (+ = left of travel).
export function lateralOffset(track, index, x, y) {
  const s = track.samples[index];
  return (x - s.x) * s.nx + (y - s.y) * s.ny;
}

// ---- world decoration, seeded so every run paints the same circuit ----
// Trees, grandstands, sponsor boards, tyre stacks and grass patches are
// placed once, off the asphalt, denser near the straights and the
// hairpin so no camera frame is half empty grass.
function buildDecor(track) {
  const rng = makeRng(FLOW.seed);
  const trees = [], boards = [], stacks = [], patches = [], stands = [], ponds = [];
  const { samples, count } = track;
  const farFromTrack = (x, y, margin) => {
    // Cheap check: distance to a coarse subset of samples.
    for (let i = 0; i < count; i += 6) {
      const s = samples[i];
      const dx = s.x - x, dy = s.y - y;
      if (dx * dx + dy * dy < margin * margin) return false;
    }
    return true;
  };
  // Grass patches: two greens + blotches scattered across the infield.
  for (let i = 0; i < 90; i++) {
    const x = rng.range(120, 2480), y = rng.range(120, 1980);
    if (!farFromTrack(x, y, TRACK.halfWidth + 40)) continue;
    patches.push({ x, y, r: rng.range(28, 95), tone: rng.pick([0, 1, 1, 2]) });
  }
  // Trees: rings hugging the outside of the straights and the hairpin.
  for (let i = 0; i < count; i += 3) {
    const s = samples[i];
    if (rng.chance(0.30)) {
      const side = rng.chance(0.5) ? 1 : -1;
      const off = TRACK.halfWidth + rng.range(55, 150);
      const x = s.x + s.nx * side * off + rng.bell() * 26;
      const y = s.y + s.ny * side * off + rng.bell() * 26;
      if (x > 60 && x < 2540 && y > 60 && y < 2040 && farFromTrack(x, y, TRACK.halfWidth + 26)) {
        trees.push({ x, y, r: rng.range(15, 30), tone: rng.int(0, 2) });
      }
    }
  }
  // Extra tree clusters outside the hairpin fold, where the cover looks.
  for (let i = 0; i < 26; i++) {
    const x = rng.range(90, 320), y = rng.range(380, 1080);
    if (farFromTrack(x, y, TRACK.halfWidth + 30)) {
      trees.push({ x, y, r: rng.range(16, 30), tone: rng.int(0, 2) });
    }
  }
  // Grandstands: two long ones — one behind the main straight, one
  // facing the hairpin exit — plus a small one at the carousel.
  stands.push({ x: 1250, y: 1460, w: 620, h: 46, rot: 0, rows: 5 });
  stands.push({ x: 640, y: 1130, w: 420, h: 42, rot: 0.06, rows: 4 });
  stands.push({ x: 2380, y: 780, w: 300, h: 40, rot: Math.PI / 2, rows: 4 });
  // Sponsor boards along both straights and the top sweeper, facing the track.
  // The text is kept upright in world space: a board whose track angle
  // would flip it upside-down is turned around instead.
  const boardTexts = ['EMBER', 'SUNSET GP', 'APEX', 'DRIFT', 'OCTANE', 'PIT LANE', 'TURBO', 'GRAND PRIX'];
  for (let i = 0; i < count; i += 11) {
    const s = samples[i];
    if (rng.chance(0.55)) {
      const side = rng.chance(0.5) ? 1 : -1;
      const off = TRACK.halfWidth + 30;
      let rot = Math.atan2(s.ty, s.tx) + (side < 0 ? Math.PI : 0);
      while (rot > Math.PI / 2) rot -= Math.PI;
      while (rot < -Math.PI / 2) rot += Math.PI;
      boards.push({
        x: s.x + s.nx * side * off, y: s.y + s.ny * side * off,
        rot,
        text: boardTexts[i % boardTexts.length],
      });
    }
  }
  // A pond and tree clusters fill the wide infield between the middle
  // straight and the top straight, so no camera frame is half empty grass.
  ponds.push({ x: 1500, y: 660, rx: 190, ry: 88 });
  ponds.push({ x: 950, y: 700, rx: 110, ry: 60 });
  for (let i = 0; i < 42; i++) {
    const x = rng.range(600, 2100), y = rng.range(500, 860);
    if (farFromTrack(x, y, TRACK.halfWidth + 34)) {
      trees.push({ x, y, r: rng.range(15, 30), tone: rng.int(0, 2) });
    }
  }
  // Tyre stacks: tight rings outside the hairpin and the carousel.
  for (const c of track.corners) {
    for (let k = 0; k < 14; k++) {
      const a = rng.range(0, Math.PI * 2);
      const r = TRACK.halfWidth + rng.range(18, 90);
      const x = c.x + Math.cos(a) * r * 1.15;
      const y = c.y + Math.sin(a) * r * 0.9;
      if (farFromTrack(x, y, TRACK.halfWidth + 6)) stacks.push({ x, y, r: rng.range(9, 13) });
    }
  }
  return { trees, boards, stacks, patches, stands, ponds, palette: PALETTE };
}
