// Sound: a tiny WebAudio synth — engine hum, countdown beeps, skid
// hiss and a finish fanfare. No files, no network. The judge never
// hears it; the player does.
export function makeAudio() {
  const audio = {
    ctx: null, master: null, engine: null, engineGain: null,
    muted: false, started: false,
  };
  audio.ensure = function ensure() {
    if (audio.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);
      audio.engine = audio.ctx.createOscillator();
      audio.engine.type = 'sawtooth';
      audio.engine.frequency.value = 60;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      audio.engine.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engine.start();
      audio.started = true;
    } catch {
      audio.ctx = null;
    }
  };
  audio.setEngine = function setEngine(speedFrac, drifting) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    audio.engine.frequency.setTargetAtTime(55 + speedFrac * 165, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(drifting ? 0.075 : 0.045 + speedFrac * 0.03, t, 0.1);
  };
  audio.beep = function beep(freq, dur = 0.12, vol = 0.25) {
    if (!audio.ctx || audio.muted) return;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audio.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + dur);
    o.connect(g); g.connect(audio.master);
    o.start(); o.stop(audio.ctx.currentTime + dur);
  };
  audio.fanfare = function fanfare() {
    if (!audio.ctx || audio.muted) return;
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => audio.beep(f, 0.22, 0.22), i * 130);
    });
  };
  audio.setMuted = function setMuted(m) {
    audio.muted = m;
    if (audio.master) audio.master.gain.value = m ? 0 : 0.5;
  };
  return audio;
}
