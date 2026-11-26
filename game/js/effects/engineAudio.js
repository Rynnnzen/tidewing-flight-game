class EngineAudio {
  // Fully synthesized WebAudio soundscape (zero audio files):
  // propeller engine hum + rumble, airspeed wind noise, intermittent stall horn, touchdown thump, ring chime, crash boom.
  // AudioContext is created lazily on the first user interaction to satisfy browser autoplay rules.
  constructor() {
    this.ctx = null;
    this.running = false;
    this.muted = false;
    this._initialized = false;
    this._stallPhase = 0;

    this._masterGain = null;
    this._engineOscA = null;
    this._engineOscB = null;
    this._engineFilter = null;
    this._engineGain = null;
    this._windFilter = null;
    this._windGain = null;
    this._stallOsc = null;
    this._stallGain = null;
    this._noiseBuffer = null;

    this._onGesture = this._onGesture.bind(this);
    window.addEventListener('pointerdown', this._onGesture, { passive: true });
    window.addEventListener('keydown', this._onGesture, { passive: true });
  }

  _onGesture() {
    this.start();
    if (this._initialized) {
      window.removeEventListener('pointerdown', this._onGesture);
      window.removeEventListener('keydown', this._onGesture);
    }
  }

  _createNoiseBuffer(ctx) {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  start() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      if (!this._initialized) {
        this._buildGraph();
        this._initialized = true;
      }
      this.running = true;
      if (this._masterGain && !this.muted) {
        this._masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.08);
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this._noiseBuffer = this._createNoiseBuffer(ctx);

    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0.0;
    this._masterGain.connect(ctx.destination);

    // ---- Propeller engine (two detuned oscillators + lowpass filter) ----
    this._engineFilter = ctx.createBiquadFilter();
    this._engineFilter.type = 'lowpass';
    this._engineFilter.frequency.value = 220;
    this._engineFilter.Q.value = 2.2;

    this._engineGain = ctx.createGain();
    this._engineGain.gain.value = 0.0;

    this._engineOscA = ctx.createOscillator();
    this._engineOscA.type = 'sawtooth';
    this._engineOscA.frequency.value = 52;

    this._engineOscB = ctx.createOscillator();
    this._engineOscB.type = 'triangle';
    this._engineOscB.frequency.value = 104;

    const engineNoise = ctx.createBufferSource();
    engineNoise.buffer = this._noiseBuffer;
    engineNoise.loop = true;
    const engineNoiseGain = ctx.createGain();
    engineNoiseGain.gain.value = 0.14;
    engineNoise.connect(engineNoiseGain);
    engineNoiseGain.connect(this._engineFilter);

    this._engineOscA.connect(this._engineFilter);
    this._engineOscB.connect(this._engineFilter);
    this._engineFilter.connect(this._engineGain);
    this._engineGain.connect(this._masterGain);

    this._engineOscA.start();
    this._engineOscB.start();
    engineNoise.start();

    // ---- Wind noise (bandpass-filtered white noise) ----
    const windSource = ctx.createBufferSource();
    windSource.buffer = this._noiseBuffer;
    windSource.loop = true;

    this._windFilter = ctx.createBiquadFilter();
    this._windFilter.type = 'bandpass';
    this._windFilter.frequency.value = 420;
    this._windFilter.Q.value = 1.4;

    this._windGain = ctx.createGain();
    this._windGain.gain.value = 0.0;

    windSource.connect(this._windFilter);
    this._windFilter.connect(this._windGain);
    this._windGain.connect(this._masterGain);
    windSource.start();

    // ---- Stall horn (intermittent warning tone) ----
    this._stallOsc = ctx.createOscillator();
    this._stallOsc.type = 'square';
    this._stallOsc.frequency.value = 920;

    const stallFilter = ctx.createBiquadFilter();
    stallFilter.type = 'lowpass';
    stallFilter.frequency.value = 1600;

    this._stallGain = ctx.createGain();
    this._stallGain.gain.value = 0.0;

    this._stallOsc.connect(stallFilter);
    stallFilter.connect(this._stallGain);
    this._stallGain.connect(this._masterGain);
    this._stallOsc.start();
  }

  update(throttle, speed, rpm, isStalled) {
    if (!this._initialized || !this.ctx || !this.running) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const thr = Math.max(0, Math.min(1, throttle || 0));
    const spd = Math.max(0, speed || 0);
    const rpmVal = Math.max(180, rpm || (700 + thr * 1600));
    const rpmNorm = Math.max(0, Math.min(1, (rpmVal - 500) / 1800));

    // Engine pitch & filter cutoff track RPM + throttle
    const baseFreq = 38 + rpmNorm * 82 + thr * 14;
    this._engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this._engineOscB.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.05);
    this._engineFilter.frequency.setTargetAtTime(160 + rpmNorm * 480 + thr * 220, now, 0.06);
    this._engineGain.gain.setTargetAtTime(0.08 + thr * 0.24 + rpmNorm * 0.08, now, 0.06);

    // Wind rush scales with airspeed
    const windNorm = Math.max(0, Math.min(1, (spd - 10) / 60));
    this._windFilter.frequency.setTargetAtTime(300 + windNorm * 950, now, 0.08);
    this._windGain.gain.setTargetAtTime(windNorm * windNorm * 0.26, now, 0.08);

    // Stall horn beeps at ~4.5 Hz when stalled
    if (isStalled) {
      this._stallPhase += 0.016;
      const beepOn = Math.sin(this._stallPhase * Math.PI * 9) > 0;
      this._stallGain.gain.setTargetAtTime(beepOn ? 0.14 : 0.0, now, 0.015);
    } else {
      this._stallPhase = 0;
      this._stallGain.gain.setTargetAtTime(0.0, now, 0.02);
    }
  }

  playTouchdown() {
    if (!this._initialized || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Low thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Brief tire chirp
    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 3.5;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this._masterGain);
      noise.start(now);
      noise.stop(now + 0.1);
    }
  }

  playRingChime() {
    if (!this._initialized || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880.0];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.08;
      osc.frequency.setValueAtTime(notes[i], t0);
      gain.gain.setValueAtTime(0.22, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(gain);
      gain.connect(this._masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    }
  }

  playCrash() {
    if (!this._initialized || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(90, now + 0.65);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      noise.connect(lp);
      lp.connect(gain);
      gain.connect(this._masterGain);
      noise.start(now);
      noise.stop(now + 0.72);
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this._masterGain && this.ctx) {
      this._masterGain.gain.setTargetAtTime(this.muted ? 0.0 : 0.32, this.ctx.currentTime, 0.04);
    }
  }

  stop() {
    this.running = false;
    if (this._masterGain && this.ctx) {
      this._masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05);
    }
    if (this._stallGain && this.ctx) {
      this._stallGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.02);
    }
  }
}

window.TW = window.TW || {};
TW.EngineAudio = EngineAudio;
