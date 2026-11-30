// Emberfall — tiny WebAudio synth. No audio files, no network:
// every sound is an oscillator or a burst of filtered noise.
// Everything is guarded: a headless browser with no audio just stays silent.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Silence is always acceptable.
    }
  }

  function noise(dur, gain = 0.15, lowpass = 1200) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = ac.createGain();
      g.gain.value = gain;
      src.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      src.start();
    } catch {
      // Silence is always acceptable.
    }
  }

  return {
    ensure,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.1, 880);
    },
    hit() {
      noise(0.12, 0.18, 900);
      tone(180, 0.1, 'square', 0.07, 90);
    },
    wolfHit() {
      tone(220, 0.14, 'sawtooth', 0.08, 110);
    },
    craft() {
      tone(440, 0.08, 'triangle', 0.1);
      setTimeout(() => tone(660, 0.1, 'triangle', 0.1), 80);
    },
    eat() {
      tone(520, 0.07, 'sine', 0.09, 700);
    },
    howl() {
      tone(520, 0.9, 'sine', 0.05, 760);
      setTimeout(() => tone(700, 0.7, 'sine', 0.04, 480), 150);
    },
    gameOver() {
      tone(392, 0.3, 'triangle', 0.1, 370);
      setTimeout(() => tone(311, 0.4, 'triangle', 0.1, 294), 250);
      setTimeout(() => tone(233, 0.7, 'triangle', 0.1, 220), 550);
    },
    uiClick() {
      tone(740, 0.05, 'sine', 0.07);
    },
  };
}
