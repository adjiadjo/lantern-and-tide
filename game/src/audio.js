// audio.js — WebAudio synth SFX, no audio files, no network.
// One job: short oscillator/noise bursts. Lazy AudioContext created on
// the first user gesture; every method is a safe no-op if audio is
// unavailable (headless, blocked, or not yet unlocked).

export class SFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._unlocked = false;
  }

  // Call from a user gesture (keydown / click) — browsers require it.
  unlock() {
    if (this._unlocked) return;
    try {
      const AC =
        window.AudioContext ||
        window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._unlocked = true;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (err) {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
  }

  _ready() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  // Short tone: freq slides from f0 to f1 over `dur` seconds.
  _tone(f0, f1, dur, type = 'square', gain = 0.12) {
    if (!this._ready()) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (err) {
      /* audio is best-effort */
    }
  }

  // Short filtered noise burst (impact / whoosh).
  _noise(dur, gain = 0.15, freq = 1200) {
    if (!this._ready()) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(t);
    } catch (err) {
      /* audio is best-effort */
    }
  }

  // kind: 'light' | 'heavy'
  hit(kind = 'light') {
    if (kind === 'heavy') {
      this._tone(160, 55, 0.16, 'square', 0.2);
      this._noise(0.12, 0.2, 900);
    } else {
      this._tone(320, 140, 0.08, 'square', 0.12);
      this._noise(0.06, 0.12, 1800);
    }
  }

  block() {
    this._tone(520, 380, 0.07, 'triangle', 0.1);
    this._noise(0.05, 0.08, 2600);
  }

  jump() {
    this._tone(240, 520, 0.12, 'sine', 0.08);
  }

  ko() {
    this._tone(220, 40, 0.5, 'sawtooth', 0.2);
    this._noise(0.4, 0.22, 700);
  }

  surge() {
    this._tone(440, 880, 0.18, 'sine', 0.12);
    this._tone(660, 1320, 0.18, 'triangle', 0.08);
  }

  click() {
    this._tone(700, 700, 0.05, 'square', 0.07);
  }

  roundStart() {
    this._tone(392, 392, 0.1, 'square', 0.1);
    this._tone(523, 523, 0.16, 'square', 0.12);
  }
}
