// HUD, title screen, countdown lights and the results table.
// Screen-space drawing only; the world renderer owns the track.
import { VIEW, LAPS, PHYSICS, FLOW } from './config.js';
import { formatTime } from './race.js';

const FONT = 'Arial, sans-serif';

export function drawHUD(ctx, race, muted) {
  if (race.state === 'title') return;
  const p = race.cars[0];
  const { w, h } = VIEW;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 14, 168, 64);
  ctx.fillStyle = '#fff'; ctx.font = `bold 26px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 30, 42);
  ctx.fillStyle = '#ffd21f'; ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`P${p.position}/6`, 30, 66);
  // Top-centre: race clock + last/best. Hidden on the results screen
  // so the table's LAST/BEST rows are never covered.
  if (race.state !== 'finished') {
    panel(ctx, w / 2 - 110, 14, 220, 64);
    ctx.fillStyle = '#fff'; ctx.font = `bold 24px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(formatTime(race.time), w / 2, 40);
    ctx.fillStyle = '#cfd3da'; ctx.font = `16px ${FONT}`;
    ctx.fillText(`LAST ${formatTime(p.lastLap)}  ·  BEST ${formatTime(p.bestLap)}`, w / 2, 64);
  }
  // Top-right: speed. The number ends clear of the unit so "km/h"
  // never runs off the canvas edge.
  panel(ctx, w - 200, 14, 184, 64);
  ctx.fillStyle = '#fff'; ctx.font = `bold 30px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(Math.abs(p.speed) * PHYSICS.kmhPerUnit)), w - 58, 46);
  ctx.fillStyle = '#cfd3da'; ctx.font = `16px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('km/h', w - 52, 46);
  ctx.fillStyle = p.offTrack ? '#ff9a3c' : '#9fe08a'; ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(p.offTrack ? 'OFF TRACK' : p.drifting ? 'DRIFT!' : '', w - 108, 70);
  // Bottom: lap progress bar + the start hint, which lives down here
  // now — above the bar, never on top of the cars.
  const frac = Math.min(1, Math.max(0, ((p.progress % race.track.total) + race.track.total) % race.track.total / race.track.total));
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(w / 2 - 260, h - 26, 520, 10);
  ctx.fillStyle = '#ffd21f';
  ctx.fillRect(w / 2 - 260, h - 26, 520 * frac, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = `15px ${FONT}`; ctx.textAlign = 'center';
  if (race.state === 'countdown' || race.time < 6) {
    ctx.fillText('Hold W / ↑ to launch — brake late, drift the hairpin', w / 2, h - 36);
  }
  // Corner banner.
  if (race.banner) {
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(w / 2 - 190, 96, 380, 56);
    ctx.fillStyle = '#ffd21f'; ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(race.banner.name, w / 2, 122);
    ctx.fillStyle = '#fff'; ctx.font = `15px ${FONT}`;
    ctx.fillText(race.banner.sub, w / 2, 144);
    ctx.globalAlpha = 1;
  }
  // Countdown lights.
  if (race.state === 'countdown') drawCountdown(ctx, race);
  else if (race.goT > 0) {
    ctx.fillStyle = '#7dff6a'; ctx.font = `bold 64px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('GO!', w / 2, h / 2 - 60);
  }
  // Pause + mute chips.
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.font = `13px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(`P pause · M ${muted ? 'unmute' : 'mute'} · R restart`, 16, h - 40);
  if (race.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff'; ctx.font = `bold 52px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Press P to resume', w / 2, h / 2 + 34);
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,12,18,0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

export function drawCountdown(ctx, race) {
  const { w, h } = VIEW;
  const cx = w / 2, cy = h / 2 - 90;
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  ctx.beginPath(); ctx.roundRect(cx - 150, cy - 42, 300, 84, 12); ctx.fill();
  for (let i = 0; i < FLOW.countdownLights; i++) {
    const x = cx - 120 + i * 60;
    ctx.beginPath(); ctx.arc(x, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = i < race.lights ? '#ff3b30' : '#3a3d44';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}

// ---- title screen ----
export function drawTitle(ctx, race, layer) {
  const { w, h } = VIEW;
  ctx.save();
  ctx.fillStyle = '#1b2b16'; ctx.fillRect(0, 0, w, h);
  // The whole circuit, fitted — the one frame that shows the track.
  // Crop the static layer to the circuit's bounding box so it fills
  // the space between the title and the grid instead of shrinking to
  // a postage stamp.
  const sx = 280, sy = 320, sw = 2290, sh = 1400;
  const scale = Math.min(1160 / sw, 420 / sh);
  const dw = sw * scale, dh = sh * scale;
  ctx.drawImage(layer, sx, sy, sw, sh, (w - dw) / 2, 108, dw, dh);
  // Title block.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd21f'; ctx.font = `bold 58px ${FONT}`;
  ctx.fillText('EMBER CIRCUIT', w / 2, 66);
  ctx.fillStyle = '#fff'; ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('SUNSET GRAND PRIX', w / 2, 94);
  // Grid chips.
  const gridY = h - 168;
  race.cars.forEach((c, i) => {
    const x = w / 2 - 250 + i * 100;
    ctx.fillStyle = 'rgba(10,12,18,0.7)';
    ctx.beginPath(); ctx.roundRect(x - 44, gridY, 88, 34, 8); ctx.fill();
    ctx.fillStyle = c.driver.color;
    ctx.beginPath(); ctx.arc(x - 28, gridY + 17, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `bold 15px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText(c.driver.name, x - 12, gridY + 22);
  });
  // Start button.
  ctx.fillStyle = '#e8392e';
  ctx.beginPath(); ctx.roundRect(w / 2 - 130, h - 116, 260, 52, 10); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = `bold 24px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('START RACE', w / 2, h - 82);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = `15px ${FONT}`;
  ctx.fillText('W A S D or arrows to drive · R restart · P pause · M mute', w / 2, h - 34);
  ctx.restore();
}

// ---- results ----
export function drawResults(ctx, race) {
  const { w, h } = VIEW;
  const res = race.results;
  const p = race.cars[0];
  const won = res[0].player;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.72)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd21f' : '#fff';
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText(won ? 'YOU WIN THE EMBER CIRCUIT!' : `P${p.position} — ${res[0].name} TAKES THE FLAG`, w / 2, 108);
  ctx.fillStyle = '#cfd3da'; ctx.font = `18px ${FONT}`;
  ctx.fillText(`Total ${formatTime(p.finishTime)}   ·   Best lap ${formatTime(p.bestLap)}`, w / 2, 140);
  // Table.
  const x0 = w / 2 - 300, y0 = 176, rowH = 44;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(x0, y0, 600, rowH * (res.length + 1));
  ctx.fillStyle = '#ffd21f'; ctx.font = `bold 16px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('POS', x0 + 16, y0 + 28);
  ctx.fillText('DRIVER', x0 + 90, y0 + 28);
  ctx.textAlign = 'right';
  ctx.fillText('BEST LAP', x0 + 420, y0 + 28);
  ctx.fillText('GAP', x0 + 584, y0 + 28);
  res.forEach((r, i) => {
    const y = y0 + rowH * (i + 1);
    if (r.player) { ctx.fillStyle = 'rgba(255,210,31,0.16)'; ctx.fillRect(x0, y, 600, rowH); }
    ctx.fillStyle = r.player ? '#ffd21f' : '#fff';
    ctx.font = `bold 19px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText(`P${r.pos}`, x0 + 16, y + 29);
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(x0 + 76, y + 22, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = r.player ? '#ffd21f' : '#fff';
    ctx.fillText(r.name, x0 + 94, y + 29);
    ctx.font = `17px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(formatTime(r.best), x0 + 420, y + 29);
    ctx.fillText(r.pos === 1 ? '—' : `+${r.gap.toFixed(3)}`, x0 + 584, y + 29);
  });
  ctx.fillStyle = '#fff'; ctx.font = `bold 20px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('Press R to race again', w / 2, y0 + rowH * (res.length + 1) + 44);
  ctx.restore();
}
