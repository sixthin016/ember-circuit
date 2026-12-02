// Minimap: the whole circuit as a small outline, bottom-right, with a
// dot per car. The player dot is yellow and ringed; the shape is the
// same one the title screen shows, so the track reads from one glance.
import { VIEW, WORLD } from './config.js';

export function drawMinimap(ctx, race) {
  const { w, h } = VIEW;
  const mw = 210, mh = 154;
  const x0 = w - mw - 16, y0 = h - mh - 44;
  const S = race.track.samples;
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,18,0.62)';
  ctx.beginPath(); ctx.roundRect(x0 - 8, y0 - 8, mw + 16, mh + 16, 10); ctx.fill();
  // Track ribbon.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  S.forEach((s, i) => {
    const x = x0 + s.x * sx, y = y0 + s.y * sy;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  // Start line tick.
  const s0 = S[0];
  ctx.strokeStyle = '#ffd21f'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0 + s0.x * sx - 5, y0 + s0.y * sy);
  ctx.lineTo(x0 + s0.x * sx + 5, y0 + s0.y * sy);
  ctx.stroke();
  // Car dots: rivals first, player on top.
  const order = [...race.cars].sort((a, b) => (a.driver.player ? 1 : 0) - (b.driver.player ? 1 : 0));
  for (const c of order) {
    const x = x0 + c.x * sx, y = y0 + c.y * sy;
    ctx.fillStyle = c.driver.color;
    ctx.beginPath(); ctx.arc(x, y, c.driver.player ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    if (c.driver.player) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}
