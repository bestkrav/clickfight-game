// Hybrid Custom MP3 AudioBuffer + Modern AAA Arcade / Racing Web Audio Fallback Engine
// Preloads & decodes custom MP3s from /sfx/ during SplashLoading for 0ms latency playback,
// routed through sfxVolume gain & DynamicsCompressorNode limiter, with Asphalt-9 Web Audio
// synthesis fallback for any missing or un-decoded sound.

const SFX_FILE_MAP = {
  click: '/sfx/click.mp3',
  hover: '/sfx/hover.mp3',
  modalOpen: '/sfx/modal-open.mp3',
  modalClose: '/sfx/modal-close.mp3',
  callerJoin: '/sfx/caller-join.mp3',
  promptAppear: '/sfx/prompt-appear.mp3',
  timerTick: '/sfx/timer-tick.mp3',
  timerUrgent: '/sfx/timer-urgent.mp3',
  victory: '/sfx/victory.mp3',
};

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

    // Preloaded custom MP3 AudioBuffers & active monophonic voice handles
    this.buffers = new Map();
    this.rawBuffers = new Map();
    this.activeVoices = new Map(); // key -> { src, gain }
    this.preloadPromise = null;

    // Rate-limit / burst trackers (initialized negative so first call never throttles right after page load)
    this.lastHoverAt = -10000;
    this.lastClickAt = -10000;
    this.lastVoteAt = -10000;
    this.lastCallerAt = -10000;
    this.callerBurstCount = 0;
    this.lastTimerTickAt = -10000;
    this.lastPromptAt = -10000;
    this.lastSceneShiftAt = -10000;
  }

  _buildReverbImpulse(ctx, durationSec = 1.15, decay = 2.8) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const preDelaySamples = Math.floor(rate * 0.012);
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
        const white = Math.random() * 2 - 1;
        lp = lp * 0.42 + white * 0.58;
        data[i] = lp * env * 0.85;
      }
    }
    return impulse;
  }

  _ensureContext(tryResume = true) {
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

      // Algorithmic Stereo Reverb Bus for synthesized fallbacks & spacious sheen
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

    if (tryResume && this.ctx.state === 'suspended') {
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

  async _decodeStoredRawBuffers(ctx) {
    if (!ctx || this.rawBuffers.size === 0) return;
    const entries = Array.from(this.rawBuffers.entries());
    await Promise.all(
      entries.map(async ([key, arrBuf]) => {
        if (this.buffers.has(key)) {
          this.rawBuffers.delete(key);
          return;
        }
        try {
          const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
          this.buffers.set(key, decoded);
          this.rawBuffers.delete(key);
        } catch {}
      })
    );
  }

  /**
   * Preloads & decodes all custom MP3 files from /sfx/ into AudioBuffers during SplashLoading
   * so every sound triggers with 0ms latency. Silently falls back to Web Audio synth if any fails.
   */
  preloadAll(onProgress) {
    if (this.preloadPromise) return this.preloadPromise;
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return Promise.resolve();
    }

    const entries = Object.entries(SFX_FILE_MAP);
    const total = entries.length;
    let completed = 0;

    // Create AudioContext early (decodeAudioData works even while ctx.state === 'suspended')
    const ctx = this._ensureContext(false);

    this.preloadPromise = Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arrBuf = await res.arrayBuffer();
          if (ctx && typeof ctx.decodeAudioData === 'function') {
            try {
              const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
              this.buffers.set(key, decoded);
            } catch {
              this.rawBuffers.set(key, arrBuf);
            }
          } else {
            this.rawBuffers.set(key, arrBuf);
          }
        } catch {
          // Keep Web Audio synth fallback for this sound
        } finally {
          completed += 1;
          onProgress?.(completed, total);
        }
      })
    );

    return this.preloadPromise;
  }

  unlock() {
    const ctx = this._ensureContext(true);
    if (ctx && this.rawBuffers.size > 0) {
      this._decodeStoredRawBuffers(ctx);
    }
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

  stop(key, fadeOutMs = 200) {
    const active = this.activeVoices.get(key);
    if (!active || !this.ctx) return;
    this.activeVoices.delete(key);
    const now = this.ctx.currentTime;
    const fadeSec = Math.max(0.01, fadeOutMs / 1000);
    try {
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value || 0.5), now);
      active.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      active.src.stop(now + fadeSec + 0.02);
    } catch {}
  }

  _canPlay(requireRunning = false) {
    if (this.muted || this.volume <= 0.001) return null;
    const ctx = this._ensureContext(true);
    if (!ctx) return null;
    if (requireRunning && ctx.state !== 'running') return null;
    return ctx;
  }

  _playBuffer(ctx, key, { gain = 0.9, playbackRate = 1.0, monophonic = false, fadeOutPrevMs = 18 } = {}) {
    const buffer = this.buffers.get(key);
    if (!buffer) return false;

    if (monophonic) {
      this.stop(key, fadeOutPrevMs);
    }

    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (playbackRate !== 1.0) {
      src.playbackRate.setValueAtTime(playbackRate, t0);
    }

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(gain, t0);

    // Route straight through dryGain -> masterGain (sfxVolume) -> DynamicsCompressorNode -> destination
    src.connect(voiceGain);
    voiceGain.connect(this.dryGain);

    if (monophonic) {
      const handle = { src, gain: voiceGain };
      this.activeVoices.set(key, handle);
      src.onended = () => {
        if (this.activeVoices.get(key) === handle) {
          this.activeVoices.delete(key);
        }
      };
    }

    src.start(t0);
    return true;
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

  // Tight sine sub-punch for tactile AAA weight & low-end impact (synth fallback primitive)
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
  // 1. BUTTON CLICK — /sfx/click.mp3 (or AAA mechanical/glass thud fallback)
  // =========================================================================
  click() {
    const now = performance.now();
    if (now - this.lastClickAt < 35) return;
    this.lastClickAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'click', { gain: 0.9 })) return;

    this._playSubPunch(ctx, { freqStart: 165, freqEnd: 44, duration: 0.036, gain: 0.42, wet: 0.04 });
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
  // 2. HOVER — /sfx/hover.mp3 (monophonic subtle, or airy micro-tick fallback)
  // =========================================================================
  hover() {
    const now = performance.now();
    if (now - this.lastHoverAt < 55) return;
    this.lastHoverAt = now;

    const ctx = this._canPlay(true);
    if (!ctx) return;

    if (this._playBuffer(ctx, 'hover', { gain: 0.42, monophonic: true, fadeOutPrevMs: 20 })) return;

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
  // 3. SCREEN REVEAL — Custom MP3 if available, else Asphalt-9 nitro sweep synth
  // =========================================================================
  screenReveal() {
    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'screenReveal', { gain: 0.85 })) return;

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
    this._playSubPunch(ctx, {
      freqStart: 118,
      freqEnd: 38,
      startOffset: 0.05,
      duration: 0.22,
      gain: 0.38,
      wet: 0.12,
    });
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
  // 4. MODAL OPEN / CLOSE — /sfx/modal-open.mp3 & /sfx/modal-close.mp3 (or hydraulic synth)
  // =========================================================================
  modalOpen() {
    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'modalOpen', { gain: 0.85, monophonic: true })) return;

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
    this._playSubPunch(ctx, { freqStart: 128, freqEnd: 46, duration: 0.055, gain: 0.28, wet: 0.06 });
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

    if (this._playBuffer(ctx, 'modalClose', { gain: 0.85, monophonic: true })) return;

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
  // 5. VICTORY — /sfx/victory.mp3 (or glossy podium fanfare synth fallback)
  // =========================================================================
  victory() {
    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'victory', { gain: 0.95, monophonic: true, fadeOutPrevMs: 80 })) return;

    this._playSubPunch(ctx, {
      freqStart: 112,
      freqEnd: 36.71,
      startOffset: 0.0,
      duration: 0.85,
      gain: 0.44,
      wet: 0.15,
    });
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
    [
      { freq: 880.0, offset: 0.1, dur: 0.45, gain: 0.14 },
      { freq: 1174.66, offset: 0.2, dur: 0.55, gain: 0.16 },
      { freq: 1479.98, offset: 0.31, dur: 0.8, gain: 0.17 },
    ].forEach((n) => {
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
  // 6. CALLER JOIN — /sfx/caller-join.mp3 (burst-safe, subtle pitch climb on rapid joins)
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

    const playbackRate = 1 + this.callerBurstCount * 0.025 + (team === 'click' ? 0.015 : -0.015);
    if (this._playBuffer(ctx, 'callerJoin', { gain: 0.85, playbackRate })) return;

    const pitchScale = 1 + this.callerBurstCount * 0.045;
    const base = (team === 'click' ? 659.25 : 587.33) * pitchScale;

    this._playSubPunch(ctx, { freqStart: 220, freqEnd: 78, duration: 0.028, gain: 0.22, wet: 0.05 });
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
  // 7. LIVE VOTE — Custom MP3 if available, else crisp percussive HUD tick fallback
  // =========================================================================
  liveVote(team = 'click', choice = 1) {
    const now = performance.now();
    if (now - this.lastVoteAt < 58) return;
    this.lastVoteAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const rate = choice === 1 ? 1.04 : 0.96;
    if (this._playBuffer(ctx, 'liveVote', { gain: 0.72, playbackRate: rate })) return;

    const snapFreq = choice === 1 ? 3100 : 2300;
    const bodyFreq = (choice === 1 ? 740 : 590) * (team === 'click' ? 1.04 : 0.96);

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
  // 8. ACTION PROMPT APPEARS — /sfx/prompt-appear.mp3 (or glossy HUD chime fallback)
  // =========================================================================
  promptAppear() {
    const now = performance.now();
    if (now - this.lastPromptAt < 250) return;
    this.lastPromptAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'promptAppear', { gain: 0.9, monophonic: true })) return;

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
    this._playSubPunch(ctx, { freqStart: 145, freqEnd: 52, duration: 0.085, gain: 0.26, wet: 0.1 });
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
  // 9. COUNTDOWN TIMER — /sfx/timer-tick.mp3 (>5s) & /sfx/timer-urgent.mp3 (<=5s)
  // =========================================================================
  timerUrgent() {
    this.timerTick(3);
  }

  timerTick(secondsLeft) {
    const now = performance.now();
    if (now - this.lastTimerTickAt < 240) return;
    this.lastTimerTickAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const sec = Math.max(1, Math.round(Number(secondsLeft) || 1));
    const isUrgent = sec <= 5;

    if (isUrgent) {
      // Slightly escalate playbackRate across the final 5 seconds for added tension
      const urgentRate = 1.0 + (5 - sec) * 0.03;
      if (
        this._playBuffer(ctx, 'timerUrgent', {
          gain: 0.92,
          playbackRate: urgentRate,
          monophonic: true,
          fadeOutPrevMs: 18,
        })
      ) {
        return;
      }
    } else if (
      this._playBuffer(ctx, 'timerTick', {
        gain: 0.72,
        monophonic: true,
        fadeOutPrevMs: 20,
      })
    ) {
      return;
    }

    // Synth fallback if MP3 buffer is missing
    if (!isUrgent) {
      this._playSubPunch(ctx, { freqStart: 145, freqEnd: 58, duration: 0.036, gain: 0.2, wet: 0.03 });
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

    const intensity = (6 - sec) / 5;
    const cutoff = 1400 + intensity * 4200;
    const pulseFreq = 680 + intensity * 520;

    this._playSubPunch(ctx, {
      freqStart: 175 + intensity * 45,
      freqEnd: 52,
      duration: 0.042,
      gain: 0.26 + intensity * 0.12,
      wet: 0.06,
    });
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
    this._playGlassTone(ctx, {
      freqStart: pulseFreq,
      freqEnd: pulseFreq * 0.92,
      harmonicGain: 0.12,
      duration: 0.048,
      attack: 0.0015,
      gain: 0.1 + intensity * 0.08,
      wet: 0.16,
    });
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
  // 10. SCENE TRANSITION — Custom MP3 if available, else nitro shift synth fallback
  // =========================================================================
  sceneTransition() {
    const now = performance.now();
    if (now - this.lastSceneShiftAt < 220) return;
    this.lastSceneShiftAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    if (this._playBuffer(ctx, 'sceneTransition', { gain: 0.85 })) return;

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
    this._playSubPunch(ctx, {
      freqStart: 142,
      freqEnd: 40,
      startOffset: 0.025,
      duration: 0.14,
      gain: 0.36,
      wet: 0.1,
    });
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
