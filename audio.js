/**
 * Procedural WebAudio Synth for Prism Snap (100% Original, Zero External Assets)
 * Pentatonic harmonic feedback that climbs with player combo streaks.
 */

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
  }

  _tone({ freq, freqEnd, type = "sine", dur = 0.16, gain = 0.18, delay = 0 }) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playPerfect(combo = 1, fever = false) {
    this.unlock();
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo - 1));
    const base = PENTATONIC_HZ[idx];
    this._tone({ freq: base, freqEnd: base * 1.02, type: "triangle", dur: 0.22, gain: 0.2 });
    this._tone({ freq: base * 1.5, type: "sine", dur: 0.18, gain: 0.12, delay: 0.03 });
    if (fever) {
      this._tone({ freq: base * 2, type: "sine", dur: 0.24, gain: 0.1, delay: 0.06 });
    }
  }

  playGood(combo = 1) {
    this.unlock();
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo - 1));
    const base = PENTATONIC_HZ[idx] * 0.85;
    this._tone({ freq: base, freqEnd: base * 0.96, type: "sine", dur: 0.13, gain: 0.15 });
  }

  playShard() {
    this.unlock();
    this._tone({ freq: 659.25, type: "triangle", dur: 0.12, gain: 0.16 });
    this._tone({ freq: 987.77, type: "sine", dur: 0.2, gain: 0.16, delay: 0.06 });
    this._tone({ freq: 1318.5, type: "sine", dur: 0.24, gain: 0.12, delay: 0.12 });
  }

  playMiss() {
    this.unlock();
    this._tone({ freq: 175, freqEnd: 78, type: "sawtooth", dur: 0.22, gain: 0.14 });
  }

  playGameOver() {
    this.unlock();
    this._tone({ freq: 240, freqEnd: 110, type: "triangle", dur: 0.32, gain: 0.18 });
    this._tone({ freq: 165, freqEnd: 72, type: "sine", dur: 0.42, gain: 0.16, delay: 0.14 });
  }
}
