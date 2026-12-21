/** Procedural Web Audio SFX — no assets. Snow hiss follows speed/carving. */
export class GameAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private hissFilter: BiquadFilterNode | null = null;

  private ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    // Looping filtered noise = carving snow hiss.
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    this.hissFilter = this.ctx.createBiquadFilter();
    this.hissFilter.type = 'bandpass'; this.hissFilter.frequency.value = 900; this.hissFilter.Q.value = 0.6;
    this.hissGain = this.ctx.createGain(); this.hissGain.gain.value = 0;
    src.connect(this.hissFilter).connect(this.hissGain).connect(this.master);
    src.start();
  }

  unlock() { this.ensure(); }
  setMuted(m: boolean) { this.muted = m; if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.03); }

  /** speed 0..1, carving -1..1 — call every frame while riding. */
  setSnow(speed01: number, carving: number, airborne: boolean) {
    if (!this.ctx || !this.hissGain || !this.hissFilter) return;
    const t = this.ctx.currentTime;
    const g = airborne ? 0 : Math.min(0.22, speed01 * 0.18 + Math.abs(carving) * 0.05);
    this.hissGain.gain.setTargetAtTime(g, t, 0.08);
    this.hissFilter.frequency.setTargetAtTime(600 + speed01 * 1600 + Math.abs(carving) * 500, t, 0.08);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
    this.ensure(); if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }

  private noiseBurst(dur: number, vol: number, freqFrom: number, freqTo: number) {
    this.ensure(); if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(freqFrom, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t0);
  }

  jump() { this.noiseBurst(0.28, 0.18, 500, 2400); this.tone(300, 0.22, 'sine', 0.07, 620); }
  trickChime(step = 0) {
    const base = 660 * Math.pow(1.122, Math.min(step, 10));
    this.tone(base, 0.16, 'triangle', 0.14); this.tone(base * 1.5, 0.2, 'sine', 0.1, undefined, 0.05);
  }
  grabClick() { this.tone(520, 0.1, 'square', 0.05, 700); }
  boost() { this.noiseBurst(0.55, 0.22, 400, 3200); this.tone(220, 0.45, 'sawtooth', 0.05, 880); }
  pad() { this.tone(440, 0.3, 'sawtooth', 0.08, 1320); this.noiseBurst(0.3, 0.12, 800, 3000); }
  crash() { this.tone(90, 0.35, 'sine', 0.4, 35); this.noiseBurst(0.3, 0.3, 300, 80); }
  scrape() { this.noiseBurst(0.18, 0.14, 1800, 900); }
  count(final: boolean) { this.tone(final ? 880 : 440, final ? 0.4 : 0.15, 'square', 0.12); }
  finish() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.16, undefined, i * 0.13)); }
  stopSnow() { if (this.hissGain && this.ctx) this.hissGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
}
