// Modern AAA Arcade / Racing UI & Esports Sound Design Engine (Asphalt 9 Style)
// Pure Web Audio API: algorithmic stereo ConvolverNode reverb, sub-punch synthesis,
// sculpted band-pass/low-pass filtered noise transients, and lush detuned harmonic pads.
// Zero external audio files, zero 8-bit chiptune square/sawtooth bleeps.

class ModernArcadeSfxEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.reverbSend = null;
    this.convolver = null;
    this.reverbFilter = null;
    this.wetGain = null;
    this.compressor = null;

    this.volume = 0.75;
    this.muted = false;
    this.noiseBuffer = null;

    // Rate-limit / burst trackers
    this.lastHoverAt = 0;
    this.lastClickAt = 0;
    this.lastVoteAt = 0;
    this.lastCallerAt = 0;
    this.callerBurstCount = 0;
    this.lastTimerTickAt = 0;
    this.lastPromptAt = 0;
    this.lastSceneShiftAt = 0;
  }

  _buildReverbImpulse(ctx, durationSec = 1.15, decay = 2.8) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const preDelaySamples = Math.floor(rate * 0.012); // 12ms glossy studio pre-delay
    const impulse = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelaySamples) / (length - preDelaySamples);
        const env = Math.pow(1 - t, decay);
        // Gently damped stereo-decorrelated noise for silky, non-metallic hall sheen
        const white = Math.random() * 2 - 1;
        lp = lp * 0.42 + white * 0.58;
        data[i] = lp * env * 0.85;
      }
    }
    return impulse;
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus + gentle studio mastering limiter
      this.masterGain = ctx.createGain();
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, ctx.currentTime);
      this.compressor.ratio.setValueAtTime(5, ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      this.compressor.release.setValueAtTime(0.11, ctx.currentTime);

      // Dry bus
      this.dryGain = ctx.createGain();
      this.dryGain.gain.setValueAtTime(1.0, ctx.currentTime);
      this.dryGain.connect(this.masterGain);

      // Algorithmic Stereo Reverb Bus (HPF 180Hz + LPF 5200Hz keeps the tail sleek & uncluttered)
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);

      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this._buildReverbImpulse(ctx, 1.15, 2.8);

      const reverbHpf = ctx.createBiquadFilter();
      reverbHpf.type = 'highpass';
      reverbHpf.frequency.setValueAtTime(180, ctx.currentTime);

      this.reverbFilter = ctx.createBiquadFilter();
      this.reverbFilter.type = 'lowpass';
      this.reverbFilter.frequency.setValueAtTime(5200, ctx.currentTime);

      this.wetGain = ctx.createGain();
      this.wetGain.gain.setValueAtTime(0.55, ctx.currentTime);

      this.reverbSend.connect(this.convolver);
      this.convolver.connect(reverbHpf);
      reverbHpf.connect(this.reverbFilter);
      this.reverbFilter.connect(this.wetGain);
      this.wetGain.connect(this.masterGain);

      this.masterGain.gain.setValueAtTime(this._effectiveGain(), ctx.currentTime);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _effectiveGain() {
    if (this.muted || this.volume <= 0.001) return 0;
    return Math.max(0, Math.min(1, this.volume));
  }

  _getNoiseBuffer(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.9);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  unlock() {
    this._ensureContext();
  }

  setVolume(vol) {
    const parsed = Number(vol);
    if (!Number.isFinite(parsed)) return;
    this.volume = Math.max(0, Math.min(1, parsed));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.015);
    }
  }

  getVolume() {
    return this.volume;
  }

  setMuted(isMuted) {
    this.muted = Boolean(isMuted);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.015);
    }
  }

  _canPlay(requireRunning = false) {
    if (this.muted || this.volume <= 0.001) return null;
    const ctx = this._ensureContext();
    if (!ctx) return null;
    if (requireRunning && ctx.state !== 'running') return null;
    return ctx;
  }

  _routeNode(ctx, node, wetAmount = 0) {
    node.connect(this.dryGain);
    if (wetAmount > 0 && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(wetAmount, ctx.currentTime);
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  // Tight sine sub-punch for tactile AAA weight & low-end impact
  _playSubPunch(
    ctx,
    { freqStart = 160, freqEnd = 45, startOffset = 0, duration = 0.04, gain = 0.38, wet = 0 }
  ) {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t0 + duration);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    this._routeNode(ctx, g, wet);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  // Sculpted filtered noise (band-pass / high-pass) for crisp snaps, hydraulic slides & nitro sweeps
  _playFilteredNoise(
    ctx,
    {
      filterType = 'bandpass',
      freqStart = 1200,
      freqMid = null,
      freqEnd = 2800,
      q = 2.0,
      startOffset = 0,
      duration = 0.16,
      attack = 0.008,
      gain = 0.18,
      wet = 0,
    }
  ) {
    const t0 = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqMid) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqMid), t0 + duration * 0.45);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    } else if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(attack, duration * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(g);
    this._routeNode(ctx, g, wet);
    src.start(t0);
    src.stop(t0 + duration + 0.03);
  }

  // Clean glassy harmonic ping (pure sine fundamental + softly decaying harmonic shimmer)
  _playGlassTone(
    ctx,
    {
      freqStart = 880,
      freqEnd = null,
      harmonicRatio = 2.0,
      harmonicGain = 0.22,
      startOffset = 0,
      duration = 0.12,
      attack = 0.003,
      gain = 0.2,
      wet = 0.25,
    }
  ) {
    const t0 = ctx.currentTime + startOffset;
    const endFreq = freqEnd || freqStart;

    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freqStart, t0);
    if (endFreq !== freqStart) {
      osc1.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(gain, t0 + attack);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc1.connect(g1);
    this._routeNode(ctx, g1, wet);
    osc1.start(t0);
    osc1.stop(t0 + duration + 0.02);

    if (harmonicGain > 0) {
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const hDur = duration * 0.55;
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freqStart * harmonicRatio, t0);
      if (endFreq !== freqStart) {
        osc2.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq * harmonicRatio), t0 + hDur);
      }
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.linearRampToValueAtTime(gain * harmonicGain, t0 + attack);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + hDur);
      osc2.connect(g2);
      this._routeNode(ctx, g2, wet * 1.15);
      osc2.start(t0);
      osc2.stop(t0 + hDur + 0.02);
    }
  }

  // Lush detuned filtered synth pad chord (warm, glossy AAA racing harmonic swell)
  _playWarmChord(
    ctx,
    {
      freqs = [293.66, 440, 659.25],
      startOffset = 0,
      attack = 0.08,
      duration = 0.65,
      cutoffStart = 320,
      cutoffPeak = 3200,
      cutoffEnd = 1100,
      q = 1.6,
      gain = 0.14,
      wet = 0.6,
    }
  ) {
    const t0 = ctx.currentTime + startOffset;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(cutoffStart, t0);
    filter.frequency.exponentialRampToValueAtTime(cutoffPeak, t0 + Math.min(duration * 0.38, 0.36));
    filter.frequency.exponentialRampToValueAtTime(cutoffEnd, t0 + duration);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, t0);
    chordGain.gain.linearRampToValueAtTime(gain, t0 + attack);
    chordGain.gain.setValueAtTime(gain * 0.92, t0 + duration * 0.42);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    filter.connect(chordGain);
    this._routeNode(ctx, chordGain, wet);

    const perVoice = 1 / Math.max(1, freqs.length * 1.45);
    freqs.forEach((f) => {
      // Gently detuned stereo-feel warm triangle + sine pair (smooth, never buzzy 8-bit)
      [-6, 6].forEach((cents, idx) => {
        const osc = ctx.createOscillator();
        const vg = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, t0);
        osc.detune.setValueAtTime(cents, t0);
        vg.gain.setValueAtTime(perVoice, t0);
        osc.connect(vg);
        vg.connect(filter);
        osc.start(t0);
        osc.stop(t0 + duration + 0.04);
      });
    });
  }

  // =========================================================================
  // 1. BUTTON CLICK — Tight, tactile mechanical/glassy AAA UI thud
  // =========================================================================
  click() {
    const now = performance.now();
    if (now - this.lastClickAt < 35) return;
    this.lastClickAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    // Fast pitch-dropping sine sub-punch (165Hz -> 44Hz over 36ms)
    this._playSubPunch(ctx, {
      freqStart: 165,
      freqEnd: 44,
      duration: 0.036,
      gain: 0.42,
      wet: 0.04,
    });

    // Crisp band-pass filtered mechanical/glass snap transient
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 3600,
      freqEnd: 1850,
      q: 2.6,
      duration: 0.018,
      attack: 0.0015,
      gain: 0.24,
      wet: 0.06,
    });

    // Subtle glassy high transient sheen
    this._playGlassTone(ctx, {
      freqStart: 2250,
      freqEnd: 1180,
      harmonicRatio: 1.5,
      harmonicGain: 0.12,
      duration: 0.022,
      attack: 0.001,
      gain: 0.09,
      wet: 0.08,
    });
  }

  // =========================================================================
  // 2. HOVER — Ultra-subtle, airy micro-tick (barely audible, sleek)
  // =========================================================================
  hover() {
    const now = performance.now();
    if (now - this.lastHoverAt < 55) return;
    this.lastHoverAt = now;

    const ctx = this._canPlay(true);
    if (!ctx) return;

    // Ultra-short high-passed silky air whisper
    this._playFilteredNoise(ctx, {
      filterType: 'highpass',
      freqStart: 5400,
      freqEnd: 6800,
      q: 0.9,
      duration: 0.014,
      attack: 0.002,
      gain: 0.048,
      wet: 0.04,
    });

    // Barely-there glassy sine micro-glint
    this._playGlassTone(ctx, {
      freqStart: 3200,
      freqEnd: 3750,
      harmonicGain: 0,
      duration: 0.015,
      attack: 0.002,
      gain: 0.026,
      wet: 0.06,
    });
  }

  // =========================================================================
  // 3. SCREEN REVEAL — Cinematic Asphalt-9 nitro/UI sweep + sub impact + lush pad
  // =========================================================================
  screenReveal() {
    const ctx = this._canPlay();
    if (!ctx) return;

    // Smooth band-pass filtered white-noise nitro/UI sweep
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 260,
      freqMid: 3400,
      freqEnd: 1100,
      q: 1.9,
      duration: 0.34,
      attack: 0.055,
      gain: 0.2,
      wet: 0.48,
    });

    // Deep sub-bass impact landing at peak of sweep
    this._playSubPunch(ctx, {
      freqStart: 118,
      freqEnd: 38,
      startOffset: 0.05,
      duration: 0.22,
      gain: 0.38,
      wet: 0.12,
    });

    // Warm, filtered harmonic pad swell (D-sus2/9 glossy sheen)
    this._playWarmChord(ctx, {
      freqs: [293.66, 440.0, 659.25],
      startOffset: 0.04,
      attack: 0.08,
      duration: 0.6,
      cutoffStart: 380,
      cutoffPeak: 2600,
      cutoffEnd: 920,
      q: 1.4,
      gain: 0.16,
      wet: 0.58,
    });
  }

  // =========================================================================
  // 4. MODAL OPEN / CLOSE — Sleek hydraulic/glassy slide + soft low-end thump
  // =========================================================================
  modalOpen() {
    const ctx = this._canPlay();
    if (!ctx) return;

    // Fast upward hydraulic/glassy filtered air sweep
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 520,
      freqEnd: 3100,
      q: 2.2,
      duration: 0.14,
      attack: 0.014,
      gain: 0.17,
      wet: 0.28,
    });

    // Soft tactile low-end seat thump
    this._playSubPunch(ctx, {
      freqStart: 128,
      freqEnd: 46,
      duration: 0.055,
      gain: 0.28,
      wet: 0.06,
    });

    // Subtle glassy accent
    this._playGlassTone(ctx, {
      freqStart: 740,
      freqEnd: 1174.66,
      harmonicRatio: 2.0,
      harmonicGain: 0.16,
      startOffset: 0.015,
      duration: 0.11,
      gain: 0.085,
      wet: 0.32,
    });
  }

  modalClose() {
    const ctx = this._canPlay();
    if (!ctx) return;

    // Fast downward hydraulic air sweep
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 2600,
      freqEnd: 420,
      q: 2.1,
      duration: 0.12,
      attack: 0.01,
      gain: 0.15,
      wet: 0.2,
    });

    // Muted low-end release thump
    this._playSubPunch(ctx, {
      freqStart: 108,
      freqEnd: 42,
      startOffset: 0.01,
      duration: 0.05,
      gain: 0.24,
      wet: 0.04,
    });
  }

  // =========================================================================
  // 5. VICTORY — Glossy racing/esports podium fanfare with sweeping LPF & reverb
  // =========================================================================
  victory() {
    const ctx = this._canPlay();
    if (!ctx) return;

    // Cinematic sub-bass podium drop (D2 -> D1 weight)
    this._playSubPunch(ctx, {
      freqStart: 112,
      freqEnd: 36.71,
      startOffset: 0.0,
      duration: 0.85,
      gain: 0.44,
      wet: 0.15,
    });

    // Sweeping nitro air bloom into the fanfare
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 420,
      freqMid: 4200,
      freqEnd: 1400,
      q: 1.5,
      startOffset: 0.0,
      duration: 0.46,
      attack: 0.07,
      gain: 0.18,
      wet: 0.6,
    });

    // Lush detuned Dmaj9 podium chord with sweeping low-pass filter
    this._playWarmChord(ctx, {
      freqs: [146.83, 220.0, 293.66, 369.99, 440.0, 659.25],
      startOffset: 0.03,
      attack: 0.11,
      duration: 1.55,
      cutoffStart: 300,
      cutoffPeak: 5200,
      cutoffEnd: 1650,
      q: 1.8,
      gain: 0.26,
      wet: 0.72,
    });

    // Shimmering glassy podium highlights cascading into the reverb tail
    const shimmerNotes = [
      { freq: 880.0, offset: 0.1, dur: 0.45, gain: 0.14 },
      { freq: 1174.66, offset: 0.2, dur: 0.55, gain: 0.16 },
      { freq: 1479.98, offset: 0.31, dur: 0.8, gain: 0.17 },
    ];
    shimmerNotes.forEach((n) => {
      this._playGlassTone(ctx, {
        freqStart: n.freq,
        freqEnd: n.freq * 1.003,
        harmonicRatio: 2.0,
        harmonicGain: 0.28,
        startOffset: n.offset,
        duration: n.dur,
        attack: 0.012,
        gain: n.gain,
        wet: 0.7,
      });
    });
  }

  // =========================================================================
  // 6. CALLER JOIN — Modern HUD telemetry lock-on ping (burst-safe)
  // =========================================================================
  callerJoin(team = 'click') {
    const now = performance.now();
    if (now - this.lastCallerAt < 40) return;
    if (now - this.lastCallerAt < 420) {
      this.callerBurstCount = Math.min(8, this.callerBurstCount + 1);
    } else {
      this.callerBurstCount = 0;
    }
    this.lastCallerAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const pitchScale = 1 + this.callerBurstCount * 0.045;
    const base = (team === 'click' ? 659.25 : 587.33) * pitchScale;

    // Crisp percussive lock-on transient knock
    this._playSubPunch(ctx, {
      freqStart: 220,
      freqEnd: 78,
      duration: 0.028,
      gain: 0.22,
      wet: 0.05,
    });

    // Sleek telemetry lock-on glassy double-step (clean, zero buzz)
    this._playGlassTone(ctx, {
      freqStart: base,
      freqEnd: base * 1.01,
      harmonicRatio: 2.0,
      harmonicGain: 0.18,
      duration: 0.075,
      gain: 0.15,
      wet: 0.26,
    });
    this._playGlassTone(ctx, {
      freqStart: base * 1.498,
      freqEnd: base * 1.505,
      harmonicRatio: 2.0,
      harmonicGain: 0.15,
      startOffset: 0.036,
      duration: 0.11,
      gain: 0.16,
      wet: 0.34,
    });
  }

  // =========================================================================
  // 7. LIVE VOTE — Crisp percussive HUD telemetry tick (throttled for rapid bursts)
  // =========================================================================
  liveVote(team = 'click', choice = 1) {
    const now = performance.now();
    if (now - this.lastVoteAt < 58) return;
    this.lastVoteAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const snapFreq = choice === 1 ? 3100 : 2300;
    const bodyFreq = (choice === 1 ? 740 : 590) * (team === 'click' ? 1.04 : 0.96);

    // Crisp micro-percussive digital tick
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: snapFreq,
      freqEnd: snapFreq * 0.72,
      q: 3.2,
      duration: 0.012,
      attack: 0.001,
      gain: 0.14,
      wet: 0.04,
    });

    // Clean rounded percussive glass pop
    this._playGlassTone(ctx, {
      freqStart: bodyFreq,
      freqEnd: bodyFreq * 0.78,
      harmonicGain: 0.08,
      duration: 0.032,
      attack: 0.0015,
      gain: 0.14,
      wet: 0.08,
    });
  }

  // =========================================================================
  // 8. ACTION PROMPT APPEARS — Glossy HUD event chime + air swipe + reverb
  // =========================================================================
  promptAppear() {
    const now = performance.now();
    if (now - this.lastPromptAt < 250) return;
    this.lastPromptAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    // Fast glossy air swipe into chime
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 950,
      freqEnd: 3600,
      q: 2.0,
      duration: 0.1,
      attack: 0.012,
      gain: 0.12,
      wet: 0.38,
    });

    // Subtle low anchor thud
    this._playSubPunch(ctx, {
      freqStart: 145,
      freqEnd: 52,
      duration: 0.085,
      gain: 0.26,
      wet: 0.1,
    });

    // Two-note crystalline racing HUD alert (A5 -> D6) with spacious reverb tail
    this._playGlassTone(ctx, {
      freqStart: 880.0,
      harmonicRatio: 2.0,
      harmonicGain: 0.24,
      startOffset: 0.015,
      duration: 0.18,
      attack: 0.004,
      gain: 0.18,
      wet: 0.52,
    });
    this._playGlassTone(ctx, {
      freqStart: 1174.66,
      harmonicRatio: 2.0,
      harmonicGain: 0.22,
      startOffset: 0.09,
      duration: 0.34,
      attack: 0.005,
      gain: 0.2,
      wet: 0.6,
    });
  }

  // =========================================================================
  // 9. COUNTDOWN TIMER — Tight modern HUD pulse; filter opens & tightens in final 3–5s
  // =========================================================================
  timerTick(secondsLeft) {
    const now = performance.now();
    // Deduplicate near-simultaneous ticks when both split-screen teams tick together
    if (now - this.lastTimerTickAt < 240) return;
    this.lastTimerTickAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const sec = Math.max(1, Math.round(Number(secondsLeft) || 1));
    const isUrgent = sec <= 5;

    if (!isUrgent) {
      // Restrained, sleek muffled HUD thud-tick
      this._playSubPunch(ctx, {
        freqStart: 145,
        freqEnd: 58,
        duration: 0.036,
        gain: 0.2,
        wet: 0.03,
      });
      this._playFilteredNoise(ctx, {
        filterType: 'lowpass',
        freqStart: 980,
        freqEnd: 520,
        q: 1.8,
        duration: 0.022,
        attack: 0.0015,
        gain: 0.11,
        wet: 0.04,
      });
      return;
    }

    // Final 5 -> 1 seconds: filter cutoff opens wide & punch tightens for tension
    const intensity = (6 - sec) / 5; // 0.2 at 5s -> 1.0 at 1s
    const cutoff = 1400 + intensity * 4200; // 2240Hz -> 5600Hz
    const pulseFreq = 680 + intensity * 520;

    // Tight modern percussive HUD pulse
    this._playSubPunch(ctx, {
      freqStart: 175 + intensity * 45,
      freqEnd: 52,
      duration: 0.042,
      gain: 0.26 + intensity * 0.12,
      wet: 0.06,
    });

    // Opening resonant filter snap
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: cutoff,
      freqEnd: cutoff * 0.68,
      q: 2.2 + intensity * 1.2,
      duration: 0.024,
      attack: 0.001,
      gain: 0.15 + intensity * 0.1,
      wet: 0.12,
    });

    // Clean glassy HUD accent
    this._playGlassTone(ctx, {
      freqStart: pulseFreq,
      freqEnd: pulseFreq * 0.92,
      harmonicGain: 0.12,
      duration: 0.048,
      attack: 0.0015,
      gain: 0.1 + intensity * 0.08,
      wet: 0.16,
    });

    // Tight crisp double-pulse in final 3 seconds
    if (sec <= 3) {
      this._playFilteredNoise(ctx, {
        filterType: 'bandpass',
        freqStart: cutoff * 1.12,
        freqEnd: cutoff * 0.8,
        q: 2.8,
        startOffset: 0.115,
        duration: 0.018,
        attack: 0.001,
        gain: 0.13 + intensity * 0.07,
        wet: 0.14,
      });
      this._playGlassTone(ctx, {
        freqStart: pulseFreq * 1.25,
        freqEnd: pulseFreq * 1.15,
        harmonicGain: 0.1,
        startOffset: 0.115,
        duration: 0.04,
        attack: 0.001,
        gain: 0.09 + intensity * 0.05,
        wet: 0.18,
      });
    }
  }

  // =========================================================================
  // 10. SCENE TRANSITION — Energetic nitro whoosh + sub-bass kick + warm harmonic swell
  // =========================================================================
  sceneTransition() {
    const now = performance.now();
    if (now - this.lastSceneShiftAt < 220) return;
    this.lastSceneShiftAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    // Energetic racing nitro sweep
    this._playFilteredNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 320,
      freqMid: 4200,
      freqEnd: 1350,
      q: 2.1,
      duration: 0.26,
      attack: 0.035,
      gain: 0.21,
      wet: 0.42,
    });

    // Punchy sub-bass shift impact
    this._playSubPunch(ctx, {
      freqStart: 142,
      freqEnd: 40,
      startOffset: 0.025,
      duration: 0.14,
      gain: 0.36,
      wet: 0.1,
    });

    // Sleek warm filtered harmonic lift (A4 + D5)
    this._playWarmChord(ctx, {
      freqs: [440.0, 587.33],
      startOffset: 0.03,
      attack: 0.045,
      duration: 0.36,
      cutoffStart: 500,
      cutoffPeak: 3000,
      cutoffEnd: 1050,
      q: 1.5,
      gain: 0.14,
      wet: 0.48,
    });
  }
}

export const sfx = new ModernArcadeSfxEngine();
