class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.6;
  }

  _ensureContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value)));
  }

  playTone(freq = 440, duration = 0.12, type = "sine") {
    if (this.muted || this.volume <= 0) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(this.volume * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playClick() {
    this.playTone(520, 0.08, "triangle");
  }

  playFieldSwitch(mode) {
    this.playTone(mode === "A" ? 480 : 360, 0.09, "sine");
  }

  playCollision() {
    this.playTone(190, 0.08, "triangle");
  }

  playStart() {
    this.playTone(392, 0.12, "sine");
    setTimeout(() => this.playTone(587.33, 0.18, "sine"), 70);
  }

  playVictory() {
    this.playTone(523.25, 0.12, "sine");
    setTimeout(() => this.playTone(659.25, 0.12, "sine"), 90);
    setTimeout(() => this.playTone(783.99, 0.22, "sine"), 180);
  }
}

export const sound = new SoundManager();
