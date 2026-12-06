// Sound for EMBER BELT: every blip is synthesised with WebAudio, so the
// game ships no audio files and makes no network request. The context is
// created lazily on the first user gesture; headless runs stay silent.
let ctx = null;
let muted = false;
let hum = null;

export function setMuted(value) {
  muted = value;
  if (hum) hum.gain.value = muted ? 0 : 0.035;
}

export function isMuted() {
  return muted;
}

function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture so the context is allowed to start. */
export function unlockAudio() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume().catch(() => {});
}

/** One short oscillator blip: frequency glide, quick decay, done. */
export function blip(freqFrom, freqTo, seconds, type = 'sine', volume = 0.12) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  try {
    const t = a.currentTime;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

export function soundSurveyTick() {
  blip(660, 660, 0.07, 'square', 0.045);
}

export function soundSurveyDone() {
  blip(523, 523, 0.12, 'sine', 0.14);
  setTimeout(() => blip(784, 784, 0.16, 'sine', 0.14), 90);
  setTimeout(() => blip(1046, 1046, 0.22, 'sine', 0.12), 180);
}

export function soundHit() {
  blip(180, 55, 0.3, 'sawtooth', 0.18);
}

export function soundDock() {
  blip(392, 587, 0.18, 'triangle', 0.12);
}

export function soundClick() {
  blip(880, 880, 0.05, 'square', 0.06);
}

export function soundWin() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, f, 0.3, 'sine', 0.13), i * 130));
}

export function soundLose() {
  [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, f * 0.9, 0.3, 'triangle', 0.12), i * 150));
}

/** A soft thrust hum while the engine burns; silent otherwise. */
export function setThrustHum(on) {
  if (muted && hum) { hum.gain.value = 0; return; }
  const a = audio();
  if (!a) return;
  try {
    if (on && !hum) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      gain.gain.value = 0.035;
      const filter = a.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      osc.connect(filter).connect(gain).connect(a.destination);
      osc.start();
      hum = { osc, gain };
    } else if (!on && hum) {
      const old = hum;
      hum = null;
      old.gain.gain.setTargetAtTime(0, a.currentTime, 0.05);
      setTimeout(() => { try { old.osc.stop(); } catch { /* already stopped */ } }, 300);
    }
  } catch {
    // Audio is decoration; never let it break the game.
  }
}
