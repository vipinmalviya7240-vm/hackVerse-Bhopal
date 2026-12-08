'use client';

/**
 * Zero-asset procedural Web Audio synthesizer for the 3D Concept Arena game.
 * Produces crisp, subtle arcade-study cues without any external audio files.
 */
export class ArenaAudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd),
      now + duration
    );

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCollect(combo: number) {
    const base = 440 * Math.pow(1.06, Math.min(combo, 12));
    this.playTone(base, base * 1.25, 0.14, 'triangle', 0.16, 0);
    this.playTone(base * 1.5, base * 1.8, 0.18, 'sine', 0.12, 0.06);
  }

  playDash() {
    this.playTone(260, 620, 0.14, 'sawtooth', 0.08, 0);
    this.playTone(180, 95, 0.18, 'triangle', 0.1, 0.02);
  }

  playShatter() {
    this.playTone(520, 140, 0.18, 'square', 0.1, 0);
    this.playTone(760, 320, 0.14, 'triangle', 0.11, 0.04);
  }

  playDamage() {
    this.playTone(165, 58, 0.24, 'sawtooth', 0.16, 0);
    this.playTone(110, 48, 0.26, 'square', 0.08, 0.03);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.24, 'triangle', 0.13, idx * 0.085);
    });
  }

  playSelect() {
    this.playTone(540, 720, 0.09, 'sine', 0.08, 0);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
