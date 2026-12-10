// Cohesive Electronic / Cyber Gaming Web Audio API Sound Effects Engine
// Zero external audio files, zero loading latency, dynamics-limited for concurrent bursts.

class CyberSfxEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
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

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.masterGain.gain.setValueAtTime(this._effectiveGain(), this.ctx.currentTime);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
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
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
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

  _playTone(ctx, { type = 'triangle', freqStart, freqEnd, startOffset = 0, duration = 0.08, gain = 0.25 }) {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.006, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _playFilteredNoise(ctx, { freqStart = 600, freqEnd = 2400, q = 2.2, startOffset = 0, duration = 0.18, gain = 0.14 }) {
    const t0 = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.02, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  // 1. Crisp, punchy electronic gaming UI button click
  click() {
    const now = performance.now();
    if (now - this.lastClickAt < 35) return;
    this.lastClickAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 960,
      freqEnd: 340,
      duration: 0.045,
      gain: 0.28,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 1920,
      freqEnd: 1320,
      duration: 0.026,
      gain: 0.14,
    });
  }

  // 2. Very soft, short electronic hover tick
  hover() {
    const now = performance.now();
    if (now - this.lastHoverAt < 50) return;
    this.lastHoverAt = now;

    const ctx = this._canPlay(true);
    if (!ctx) return;

    this._playTone(ctx, {
      type: 'sine',
      freqStart: 1480,
      freqEnd: 1780,
      duration: 0.022,
      gain: 0.075,
    });
  }

  // 3. Futuristic cyber whoosh + power-up chime when screen finishes loading & reveals
  screenReveal() {
    const ctx = this._canPlay();
    if (!ctx) return;

    this._playFilteredNoise(ctx, {
      freqStart: 320,
      freqEnd: 2600,
      q: 2.0,
      duration: 0.24,
      gain: 0.13,
    });
    // D5 -> A5 harmonic power-up shimmer
    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 587.33,
      freqEnd: 600,
      startOffset: 0.02,
      duration: 0.2,
      gain: 0.16,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 880,
      freqEnd: 1174.66,
      startOffset: 0.07,
      duration: 0.26,
      gain: 0.18,
    });
  }

  // 4. Subtle cyber glass slide for modal open / close
  modalOpen() {
    const ctx = this._canPlay();
    if (!ctx) return;

    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 420,
      freqEnd: 820,
      duration: 0.11,
      gain: 0.16,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 840,
      freqEnd: 1180,
      startOffset: 0.03,
      duration: 0.1,
      gain: 0.1,
    });
  }

  modalClose() {
    const ctx = this._canPlay();
    if (!ctx) return;

    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 700,
      freqEnd: 330,
      duration: 0.1,
      gain: 0.15,
    });
  }

  // 5. Short electronic victory triumph sting (Screen5WinnerOverlay)
  victory() {
    const ctx = this._canPlay();
    if (!ctx) return;

    // Bright futuristic triumph arpeggio (D5 -> F#5 -> A5 -> D6) + warm sub swell
    const notes = [
      { freq: 587.33, offset: 0.0, dur: 0.24, gain: 0.2 },
      { freq: 739.99, offset: 0.08, dur: 0.26, gain: 0.2 },
      { freq: 880.0, offset: 0.16, dur: 0.34, gain: 0.22 },
      { freq: 1174.66, offset: 0.24, dur: 0.58, gain: 0.26 },
    ];
    notes.forEach((n) => {
      this._playTone(ctx, {
        type: 'triangle',
        freqStart: n.freq,
        freqEnd: n.freq * 1.005,
        startOffset: n.offset,
        duration: n.dur,
        gain: n.gain,
      });
      this._playTone(ctx, {
        type: 'sine',
        freqStart: n.freq * 2,
        freqEnd: n.freq * 2,
        startOffset: n.offset + 0.015,
        duration: n.dur * 0.7,
        gain: n.gain * 0.28,
      });
    });

    // Warm sub foundation
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 146.83,
      freqEnd: 293.66,
      startOffset: 0.0,
      duration: 0.55,
      gain: 0.22,
    });
    this._playFilteredNoise(ctx, {
      freqStart: 900,
      freqEnd: 4200,
      q: 1.4,
      startOffset: 0.18,
      duration: 0.32,
      gain: 0.1,
    });
  }

  // 6. Fast, satisfying cyber ping when a caller joins in the Lobby (burst-safe cascade)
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

    const pitchShift = 1 + this.callerBurstCount * 0.055;
    const base = (team === 'click' ? 880 : 740) * pitchShift;

    this._playTone(ctx, {
      type: 'sine',
      freqStart: base,
      freqEnd: base * 1.48,
      duration: 0.095,
      gain: 0.22,
    });
    this._playTone(ctx, {
      type: 'triangle',
      freqStart: base * 1.5,
      freqEnd: base * 1.5,
      startOffset: 0.035,
      duration: 0.085,
      gain: 0.13,
    });
  }

  // 7. Fast, subtle digital pop/tick for live audience votes (throttled for rapid bursts)
  liveVote(team = 'click', choice = 1) {
    const now = performance.now();
    if (now - this.lastVoteAt < 58) return;
    this.lastVoteAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    const base = choice === 1 ? 1046.5 : 830.61;
    const teamTilt = team === 'click' ? 1.04 : 0.96;

    this._playTone(ctx, {
      type: 'sine',
      freqStart: base * teamTilt,
      freqEnd: base * teamTilt * 1.18,
      duration: 0.042,
      gain: 0.14,
    });
  }

  // 8. Distinct futuristic alert/chime when a new voting prompt / action instruction appears
  promptAppear() {
    const now = performance.now();
    if (now - this.lastPromptAt < 250) return;
    this.lastPromptAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 880,
      freqEnd: 880,
      startOffset: 0,
      duration: 0.11,
      gain: 0.22,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 1174.66,
      freqEnd: 1185,
      startOffset: 0.085,
      duration: 0.22,
      gain: 0.24,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 1760,
      freqEnd: 1760,
      startOffset: 0.11,
      duration: 0.16,
      gain: 0.1,
    });
  }

  // 9. Clean electronic countdown timer tick (pitch rises & adds urgency in final 5s)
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
      this._playTone(ctx, {
        type: 'sine',
        freqStart: 780,
        freqEnd: 620,
        duration: 0.036,
        gain: 0.13,
      });
      return;
    }

    // Rising pitch tension from 5s -> 1s
    const urgentFreq = 900 + (5 - sec) * 145;
    this._playTone(ctx, {
      type: 'triangle',
      freqStart: urgentFreq,
      freqEnd: urgentFreq * 0.85,
      duration: 0.055,
      gain: 0.23,
    });
    // Crisp double-beat in final 3 seconds for heightened tension
    if (sec <= 3) {
      this._playTone(ctx, {
        type: 'sine',
        freqStart: urgentFreq * 1.25,
        freqEnd: urgentFreq * 1.1,
        startOffset: 0.11,
        duration: 0.045,
        gain: 0.14,
      });
    }
  }

  // 10. Smooth, energetic cyber-shift whoosh/chime when advancing to the next scene
  sceneTransition() {
    const now = performance.now();
    if (now - this.lastSceneShiftAt < 220) return;
    this.lastSceneShiftAt = now;

    const ctx = this._canPlay();
    if (!ctx) return;

    this._playFilteredNoise(ctx, {
      freqStart: 280,
      freqEnd: 2200,
      q: 2.4,
      duration: 0.2,
      gain: 0.14,
    });
    this._playTone(ctx, {
      type: 'triangle',
      freqStart: 440,
      freqEnd: 880,
      startOffset: 0.02,
      duration: 0.18,
      gain: 0.18,
    });
    this._playTone(ctx, {
      type: 'sine',
      freqStart: 880,
      freqEnd: 1174.66,
      startOffset: 0.08,
      duration: 0.16,
      gain: 0.13,
    });
  }
}

export const sfx = new CyberSfxEngine();
