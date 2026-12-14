import React, { useEffect, useRef, useState } from 'react';
import { Home, RotateCcw } from 'lucide-react';
import { ShatterGlowingX } from './MainMenu.jsx';
import { AnimatedChevrons } from './SplashLoading.jsx';
import { sfx } from '../soundEffects.js';
import { releaseVideoElement, videoPrefetch } from '../videoPrefetch.js';
import { resolveStoryVideoUrl } from '../storyPreloader.js';
import { getCustomImageTheme } from '../customThemes.js';

/**
 * Two stacked layers => true 3D look:
 *  back  = deep extruded dark body + outer glow
 *  front = metallic gradient face (+ optional moving light sweep) with a bright bevel stroke
 */
function Metal3DText({ text, sizeClass, stops, edge, depthColor, depth = 8, glow, sweep = false, testId }) {
  const extrude = Array.from({ length: depth }, (_, i) => {
    const n = i + 1;
    return `${(n * 0.55).toFixed(2)}px ${n}px 0 ${depthColor}`;
  }).join(', ');
  const face = `linear-gradient(180deg, ${stops[0]} 0%, ${stops[1]} 38%, ${stops[2]} 62%, ${stops[3]} 100%)`;
  const sweepLayer =
    'linear-gradient(105deg, transparent 38%, rgba(255,255,255,0.95) 50%, transparent 62%)';
  return (
    <span
      data-testid={testId}
      className={`relative inline-grid font-display font-black ${sizeClass}`}
      style={{ filter: `drop-shadow(0 0 22px ${glow}) drop-shadow(0 0 54px ${glow})` }}
    >
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1"
        style={{ color: depthColor, textShadow: `${extrude}, 0 18px 28px rgba(0,0,0,0.65)` }}
      >
        {text}
      </span>
      <span
        className={`col-start-1 row-start-1 ${sweep ? 'metal-sweep' : ''}`}
        style={{
          backgroundImage: sweep ? `${sweepLayer}, ${face}` : face,
          backgroundSize: sweep ? '240% 100%, 100% 100%' : undefined,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          WebkitTextStroke: `2px ${edge}`,
        }}
      >
        {text}
      </span>
    </span>
  );
}

export default function Screen5WinnerOverlay({
  winner,
  story,
  settings,
  skipEndingVideo = false,
  videoBlobMap,
  muted,
  videoDisplayStyle,
  onPlayAgain,
  onBackToHome,
}) {
  const endingVideoRef = useRef(null);
  const celebrationVideoRef = useRef(null);
  const victoryAudioRef = useRef(null);
  const canvasRef = useRef(null);
  const hideEndingTimerRef = useRef(null);
  const victorySfxPlayedRef = useRef(false);

  const isTie = winner === 'tie';
  const isClick = winner === 'click';
  const customTheme = getCustomImageTheme(settings?.themeId);
  const isArcade = settings?.themeId === 'theme2';
  const isGlass3D = settings?.themeId === '3d-glass';
  const headlineMain = isTie ? 'תיקו!' : isClick ? 'קליק' : 'פייט';
  const teamColor = isTie ? '#22D3EE' : isClick ? '#22D3EE' : '#c084fc';
  const secondaryColor = isTie ? '#c084fc' : teamColor;
  const teamStops = isTie
    ? ['#e0fbff', '#67e8f9', '#a855f7', '#f0abfc']
    : isClick
    ? ['#f0feff', '#7be9ff', '#0ea5c8', '#a5f3fc']
    : ['#faf5ff', '#d8b4fe', '#9333ea', '#e9d5ff'];
  const teamEdge = isTie ? '#f5f3ff' : isClick ? '#e6fdff' : '#f5e8ff';
  const teamDepth = isTie ? '#2a1250' : isClick ? '#06475e' : '#3b0f73';
  const teamGlowRgba = isTie
    ? 'rgba(168,85,247,0.7)'
    : isClick
    ? 'rgba(34,211,238,0.75)'
    : 'rgba(192,132,252,0.75)';

  const hasEndingVideo = Boolean(story.winnerVideoUrl) && !skipEndingVideo;
  const hasFinalVictoryVideo = Boolean(story.finalVictoryVideo);
  const twoStageVictory = hasFinalVictoryVideo && hasEndingVideo;
  const celebrationVideoSrc = hasFinalVictoryVideo
    ? story.finalVictoryVideo
    : skipEndingVideo
    ? ''
    : story.winnerVideoUrl || '';

  // Stage 1 ('ending'): play winnerVideoUrl clean full-screen when finalVictoryVideo is also uploaded.
  // Stage 2 ('celebration'): play finalVictoryVideo (or winnerVideoUrl) ONCE without looping,
  // fading out smoothly 5 seconds before it ends to reveal the rich theme-colored gradient & continuous confetti.
  const [stage, setStage] = useState(twoStageVictory ? 'ending' : 'celebration');

  const initialHasVideo = twoStageVictory ? hasEndingVideo : Boolean(celebrationVideoSrc);
  const [entryReady, setEntryReady] = useState(!initialHasVideo);
  const [celebrationReady, setCelebrationReady] = useState(!twoStageVictory && !celebrationVideoSrc);
  const [endingHidden, setEndingHidden] = useState(!twoStageVictory);
  const [videoFadingOut, setVideoFadingOut] = useState(false);

  useEffect(() => {
    return () => {
      if (hideEndingTimerRef.current) clearTimeout(hideEndingTimerRef.current);
      releaseVideoElement(endingVideoRef.current);
      releaseVideoElement(celebrationVideoRef.current);
    };
  }, []);

  // Safety fallback so overlay always reveals even if a video fails to fire onCanPlay
  useEffect(() => {
    if (entryReady) return;
    const id = setTimeout(() => setEntryReady(true), 1600);
    return () => clearTimeout(id);
  }, [entryReady]);

  // Drive playback for current victory stage (NON-LOOPING background victory video)
  useEffect(() => {
    const endingEl = endingVideoRef.current;
    const celebEl = celebrationVideoRef.current;

    if (stage === 'ending' && endingEl) {
      celebEl?.pause();
      endingEl.currentTime = 0;
      endingEl.muted = muted;
      endingEl.volume = muted ? 0 : 1;
      endingEl.play().catch(() => {
        endingEl.muted = true;
        endingEl.play().catch(() => {});
      });
    } else if (stage === 'celebration') {
      if (endingEl) {
        try {
          endingEl.pause();
        } catch {}
        endingEl.muted = true;
        endingEl.volume = 0;
      }

      if (celebEl) {
        if (celebEl.readyState >= 3 && !twoStageVictory) {
          setEntryReady(true);
          setCelebrationReady(true);
        }
        celebEl.currentTime = 0;
        celebEl.muted = muted;
        celebEl.volume = muted ? 0 : 1;
        setVideoFadingOut(false);
        celebEl.play().catch(() => {
          celebEl.muted = true;
          celebEl.play().catch(() => {});
        });

        const fallbackId = setTimeout(() => {
          setEntryReady(true);
          setCelebrationReady(true);
          setEndingHidden(true);
        }, 1600);
        return () => clearTimeout(fallbackId);
      } else {
        setEntryReady(true);
        setCelebrationReady(true);
        setEndingHidden(true);
      }
    }
  }, [stage, muted, story.winnerVideoUrl, story.finalVictoryVideo, twoStageVictory]);

  // Smooth 60fps audio fade-out over the final ~1.8 seconds of the active ending/victory video
  // so audio never cuts off abruptly (and resets cleanly to 1.0 on new game / Play Again)
  useEffect(() => {
    const AUDIO_FADE_SEC = 1.8;
    let rafId;

    const tickAudioFade = () => {
      const activeEl = stage === 'ending' ? endingVideoRef.current : celebrationVideoRef.current;
      if (activeEl && !muted && Number.isFinite(activeEl.duration) && activeEl.duration > 0) {
        const remaining = Math.max(0, activeEl.duration - activeEl.currentTime);
        if (remaining <= AUDIO_FADE_SEC) {
          const ratio = Math.max(0, Math.min(1, remaining / AUDIO_FADE_SEC));
          // Natural perceptual ease-out audio ramp down to 0
          activeEl.volume = Math.pow(ratio, 1.35);
        } else if (activeEl.volume !== 1) {
          activeEl.volume = 1;
        }
      }
      rafId = requestAnimationFrame(tickAudioFade);
    };

    rafId = requestAnimationFrame(tickAudioFade);
    return () => cancelAnimationFrame(rafId);
  }, [stage, muted, story.winnerVideoUrl, story.finalVictoryVideo]);

  const handleCelebrationReveal = () => {
    setEntryReady(true);
    setCelebrationReady(true);
    if (twoStageVictory && !endingHidden) {
      if (hideEndingTimerRef.current) clearTimeout(hideEndingTimerRef.current);
      hideEndingTimerRef.current = setTimeout(() => {
        setEndingHidden(true);
      }, 260);
    }
  };

  // Monitor celebration video remaining time -> start smooth 5-second fade-out 5s before end
  const handleCelebrationTimeUpdate = (e) => {
    if (videoFadingOut) return;
    const v = e.currentTarget;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    const remaining = v.duration - v.currentTime;
    if (remaining <= 5) {
      setVideoFadingOut(true);
    }
  };

  // Silent host shortcut (Enter) to skip ending video straight to celebration
  useEffect(() => {
    if (stage !== 'ending') return;
    const onKeyDown = (e) => {
      if (e.key === 'Enter') {
        setStage('celebration');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage]);

  // Continuous Falling Confetti Animation (runs continuously until exiting screen!)
  const showCelebration = stage === 'celebration' && (celebrationReady || !celebrationVideoSrc);

  // Victory SFX / Custom victory.mp3 + Custom Victory Background Audio Fade-In when celebration reveals
  const victoryAudioUrl = settings?.victoryAudioUrl || '';
  const victoryAudioVolume = Math.max(0, Math.min(1, Number(settings?.victoryAudioVolume ?? 0.8)));

  useEffect(() => {
    const el = victoryAudioRef.current;
    if (!el || !victoryAudioUrl || !showCelebration) return;
    if (muted) {
      el.muted = true;
      el.volume = 0;
      return;
    }
    el.muted = false;
    el.volume = 0;
    el.currentTime = 0;
    el.play().catch(() => {});

    const startTime = performance.now();
    const fadeMs = 1400;
    let rafId;
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / fadeMs);
      el.volume = Math.min(victoryAudioVolume, t * victoryAudioVolume);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [showCelebration, muted, victoryAudioUrl, victoryAudioVolume]);

  useEffect(() => {
    return () => {
      if (victoryAudioRef.current) {
        try {
          victoryAudioRef.current.pause();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (!showCelebration) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = isTie
      ? ['#22D3EE', '#C084FC', '#FFFFFF', '#67E8F9', '#E879F9', '#FDE047']
      : isClick
      ? ['#22D3EE', '#67E8F9', '#FFFFFF', '#38BDF8', '#C084FC', '#FDE047']
      : ['#C084FC', '#E879F9', '#FFFFFF', '#A855F7', '#22D3EE', '#FDE047'];

    const particles = [];

    const spawnBurst = (originX, originY, count) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 14;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 6,
          size: 5 + Math.random() * 7,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          alpha: 1,
          drag: 0.986,
          gravity: 0.19,
          sway: Math.random() * Math.PI * 2,
          swaySpeed: 0.04 + Math.random() * 0.05,
          fadeRate: 0.0028,
        });
      }
    };

    const spawnFallingConfetti = (count = 2) => {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: -16 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 1.8 + Math.random() * 2.6,
          size: 5 + Math.random() * 7,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.14,
          ribbon: Math.random() < 0.2,
          alpha: 0.95,
          drag: 0.996,
          gravity: 0.012,
          sway: Math.random() * Math.PI * 2,
          swaySpeed: 0.03 + Math.random() * 0.04,
          fadeRate: 0,
        });
      }
    };

    spawnBurst(canvas.width * 0.5, canvas.height * 0.42, 120);
    const t1 = setTimeout(() => spawnBurst(canvas.width * 0.25, canvas.height * 0.35, 70), 420);
    const t2 = setTimeout(() => spawnBurst(canvas.width * 0.75, canvas.height * 0.35, 70), 780);

    const streamInterval = setInterval(() => {
      if (particles.length < 240) {
        spawnFallingConfetti(3);
      }
    }, 90);

    const periodicBurstInterval = setInterval(() => {
      if (particles.length < 260) {
        spawnBurst(
          canvas.width * (0.2 + Math.random() * 0.6),
          canvas.height * (0.2 + Math.random() * 0.25),
          28
        );
      }
    }, 3400);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.sway += p.swaySpeed;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx + Math.sin(p.sway) * 0.65;
        p.y += p.vy;
        p.rotation += p.vRot;
        if (p.fadeRate > 0) p.alpha -= p.fadeRate;

        if (p.alpha <= 0 || p.y > canvas.height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        if (p.ribbon) {
          // Curly gold / cyan ribbon (flips as it falls)
          ctx.scale(1, Math.max(0.12, Math.abs(Math.cos(p.sway))));
          ctx.fillStyle = Math.sin(p.rotation * 3) > 0 ? '#F5B83D' : '#5fd6e8';
          ctx.fillRect(-p.size * 1.3, -2.5, p.size * 2.6, 5);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      clearInterval(streamInterval);
      clearInterval(periodicBurstInterval);
      window.removeEventListener('resize', resize);
    };
  }, [showCelebration, isClick, isTie]);

  const stageBackground = isTie
    ? 'radial-gradient(ellipse 65% 75% at 24% 45%, rgba(12,53,89,0.95) 0%, transparent 62%), radial-gradient(ellipse 65% 75% at 76% 45%, rgba(74,18,117,0.95) 0%, transparent 62%), linear-gradient(120deg, #091d38 0%, #150c3a 50%, #240b44 100%)'
    : isClick
    ? 'radial-gradient(ellipse 80% 70% at 50% 42%, #0c3559 0%, #0d163c 52%, #070518 100%)'
    : 'radial-gradient(ellipse 80% 70% at 50% 42%, #4a1275 0%, #1c0c45 52%, #070518 100%)';

  const mainTextClass = isTie ? 'led-text-tie' : isClick ? 'led-text-click' : 'led-text-fight';
  const mainTextGlow = isTie
    ? 'drop-shadow(0 0 32px rgba(34,211,238,0.8)) drop-shadow(0 0 60px rgba(192,132,252,0.65))'
    : isClick
    ? 'drop-shadow(0 0 34px rgba(34,211,238,0.85)) drop-shadow(0 0 64px rgba(34,211,238,0.4))'
    : 'drop-shadow(0 0 34px rgba(192,132,252,0.85)) drop-shadow(0 0 64px rgba(192,132,252,0.45))';

  return (
    <div
      dir="rtl"
      data-testid="screen-winner"
      data-victory-stage={stage}
      data-winner-type={winner}
      className={`absolute inset-0 z-50 flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        entryReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      style={{ background: stageBackground }}
    >
      {/* Victory Screen Dedicated Audio Channel (Crossfades in smoothly) */}
      {victoryAudioUrl && (
        <audio
          ref={victoryAudioRef}
          src={victoryAudioUrl}
          loop
          preload="auto"
          className="hidden"
        />
      )}

      {/* Custom Image Theme Stage Backdrop (visible immediately if no video, or revealed smoothly as video fades out) */}
      {customTheme && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#05060e]">
          <img
            src={customTheme.assets.winner}
            alt=""
            className="w-full h-full object-fill animate-custom-bg-breathe"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/15 to-black/60" />
          {/* Subtle Floating Light Particles */}
          {[
            { l: '14%', t: '32%', d: '0s', c: customTheme.primary },
            { l: '26%', t: '62%', d: '0.7s', c: customTheme.accent },
            { l: '74%', t: '28%', d: '1.2s', c: customTheme.accent },
            { l: '85%', t: '58%', d: '1.8s', c: customTheme.secondary },
            { l: '50%', t: '20%', d: '0.4s', c: '#ffffff' },
          ].map((p, idx) => (
            <span
              key={idx}
              className="animate-custom-float-spark absolute w-2.5 h-2.5 rounded-full blur-[1px]"
              style={{
                left: p.l,
                top: p.t,
                animationDelay: p.d,
                backgroundColor: p.c,
                boxShadow: `0 0 14px ${p.c}`,
              }}
            />
          ))}
        </div>
      )}

      {/* Atmospheric Dual Stage Spotlights (Cyan Top-Left + Warm Gold Top-Right — Matches Image 2) */}
      {!customTheme && (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div
          className="absolute -top-20 -left-16 w-[55vw] h-[115vh] origin-top-left rotate-[22deg] opacity-35 animate-ambient-a"
          style={{
            background: `linear-gradient(180deg, ${teamColor}66 0%, ${teamColor}18 45%, transparent 80%)`,
            filter: 'blur(34px)',
          }}
        />
        <div
          className="absolute -top-20 -right-16 w-[55vw] h-[115vh] origin-top-right -rotate-[22deg] opacity-30 animate-ambient-b"
          style={{
            background:
              'linear-gradient(180deg, rgba(250,204,21,0.55) 0%, rgba(250,204,21,0.12) 45%, transparent 80%)',
            filter: 'blur(34px)',
          }}
        />
        <div
          className="absolute -top-24 left-[12%] w-[52vw] h-[52vw] rounded-full blur-[130px] animate-ambient-a"
          style={{
            background:
              isTie || isClick
                ? 'radial-gradient(circle, rgba(34,211,238,0.45) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(192,132,252,0.5) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute -bottom-28 right-[12%] w-[54vw] h-[54vw] rounded-full blur-[130px] animate-ambient-b"
          style={{
            background:
              isTie || !isClick
                ? 'radial-gradient(circle, rgba(192,132,252,0.48) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(56,189,248,0.38) 0%, transparent 70%)',
          }}
        />
        {/* Celebratory LED Border Rails */}
        <div className="absolute top-[4.5%] left-[6%] right-[6%] h-[1px] bg-white/10 overflow-hidden">
          <div
            className="w-1/3 h-full animate-led-h"
            style={{
              background: `linear-gradient(90deg, transparent, ${teamColor}, ${secondaryColor}, transparent)`,
            }}
          />
        </div>
        <div className="absolute bottom-[4.5%] left-[6%] right-[6%] h-[1px] bg-white/10 overflow-hidden">
          <div
            className="w-1/3 h-full animate-led-h-rev"
            style={{
              background: `linear-gradient(90deg, transparent, ${secondaryColor}, ${teamColor}, transparent)`,
            }}
          />
        </div>
      </div>
      )}

      {/* Stage 1: Clean Full-Screen Ending Video — stays frozen at z-10 until Stage 2 reveals */}
      {twoStageVictory && (
        <video
          ref={endingVideoRef}
          src={resolveStoryVideoUrl(story.winnerVideoUrl, videoBlobMap) || videoPrefetch.resolveUrl(story.winnerVideoUrl)}
          preload="auto"
          playsInline
          muted={stage !== 'ending' || muted}
          style={videoDisplayStyle}
          data-testid="victory-ending-video"
          onCanPlay={() => setEntryReady(true)}
          onPlaying={() => setEntryReady(true)}
          onEnded={() => {
            if (endingVideoRef.current) endingVideoRef.current.volume = 0;
            setStage('celebration');
          }}
          className={`absolute inset-0 w-full h-full bg-black transition-opacity duration-200 ${
            endingHidden ? 'opacity-0 z-0 pointer-events-none' : 'opacity-100 z-10'
          }`}
        />
      )}

      {/* Stage 2 (or default): Non-Looping Background Victory Video — fades out smoothly 5s before end */}
      {celebrationVideoSrc && (
        <div
          className={`absolute inset-0 transition-opacity ${
            stage === 'celebration' && celebrationReady
              ? videoFadingOut
                ? 'opacity-0 duration-[5000ms] ease-out z-20 pointer-events-none'
                : 'opacity-85 duration-300 z-20'
              : 'opacity-0 duration-200 z-20 pointer-events-none'
          }`}
        >
          <video
            ref={celebrationVideoRef}
            src={resolveStoryVideoUrl(celebrationVideoSrc, videoBlobMap) || videoPrefetch.resolveUrl(celebrationVideoSrc)}
            preload="auto"
            playsInline
            muted={stage !== 'celebration' || muted}
            style={videoDisplayStyle}
            data-testid="victory-loop-video"
            data-video-fading={String(videoFadingOut)}
            onCanPlay={(e) => {
              if (stage === 'celebration' && (!twoStageVictory || !e.currentTarget.paused)) {
                handleCelebrationReveal();
              }
            }}
            onPlaying={() => {
              if (stage === 'celebration') handleCelebrationReveal();
            }}
            onTimeUpdate={handleCelebrationTimeUpdate}
            onEnded={() => {
              if (celebrationVideoRef.current) celebrationVideoRef.current.volume = 0;
              setVideoFadingOut(true);
            }}
            className="w-full h-full"
          />
        </div>
      )}

      {/* Celebration Overlay: Subtle Vignette + Theme Accents + Continuous Confetti + 3-Line Kinetic Headline + Subtle Home Icon */}
      {showCelebration && (
        <>
          <div
            className="pointer-events-none absolute inset-0 z-30"
            style={{
              background: isTie
                ? 'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(24,18,64,0.22) 0%, rgba(7,5,24,0.68) 100%)'
                : isClick
                ? 'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(8,47,73,0.22) 0%, rgba(7,5,24,0.68) 100%)'
                : 'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(59,7,100,0.24) 0%, rgba(7,5,24,0.68) 100%)',
            }}
          />

          {/* Bottom Chevrons (Matches Image 2) */}
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            <div className="absolute bottom-[7%] left-1/2 -translate-x-1/2 opacity-85">
              <AnimatedChevrons color={teamColor} />
            </div>
          </div>

          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-40" />

          {/* Top-Left Action Bar (Hidden for Custom Image Themes which render extracted bottom artwork buttons) */}
          {!customTheme && (
          <div className="fixed top-6 left-6 z-50 flex items-center gap-3">
            {isArcade ? (
              <>
                <button
                  type="button"
                  onClick={onBackToHome}
                  data-no-click-sfx="true"
                  aria-label="תפריט ראשי"
                  title="תפריט ראשי"
                  data-testid="winner-home-btn"
                  className="arcade-skew h-12 px-4 bg-white hover:bg-[#00f0ff] text-black flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-all"
                >
                  <Home className="w-5 h-5 arcade-unskew" strokeWidth={2.4} />
                </button>
                {onPlayAgain && (
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    data-testid="winner-play-again-btn"
                    className="arcade-cta-yellow h-12 px-6 flex items-center justify-center"
                  >
                    <span className="arcade-unskew flex items-center gap-2 text-base font-black italic tracking-wider">
                      <RotateCcw className="w-4 h-4" strokeWidth={2.5} />
                      <span>שחק שוב</span>
                    </span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onBackToHome}
                  data-no-click-sfx="true"
                  aria-label="תפריט ראשי"
                  title="תפריט ראשי"
                  data-testid="winner-home-btn"
                  className={
                    isGlass3D
                      ? 'glass3d-btn w-12 h-12 rounded-2xl flex items-center justify-center text-white/85 hover:text-white'
                      : 'w-12 h-12 rounded-full bg-white/[0.08] hover:bg-white/20 ring-1 ring-white/20 hover:ring-white/50 backdrop-blur-xl flex items-center justify-center text-white/75 hover:text-white transition-all duration-300 hover:scale-105 active:scale-95'
                  }
                >
                  <Home className="w-5 h-5" strokeWidth={1.9} />
                </button>

                {onPlayAgain && (
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    data-testid="winner-play-again-btn"
                    className={
                      isGlass3D
                        ? 'glass3d-btn h-12 px-6 rounded-2xl flex items-center gap-2.5 text-sm sm:text-base font-bold text-white'
                        : 'group relative overflow-hidden h-12 px-5 rounded-full bg-[#0b0720]/75 hover:bg-[#140e38]/90 backdrop-blur-xl flex items-center gap-2.5 text-sm sm:text-base font-display font-bold tracking-wider text-white transition-all duration-300 hover:scale-105 active:scale-95'
                    }
                    style={
                      isGlass3D
                        ? undefined
                        : {
                            boxShadow: `0 0 22px ${teamColor}44, inset 0 0 0 1px ${teamColor}88`,
                          }
                    }
                  >
                    <RotateCcw
                      className="w-4 h-4 transition-transform duration-500 group-hover:-rotate-180"
                      style={{ color: teamColor }}
                      strokeWidth={2.2}
                    />
                    <span>שחק שוב</span>
                  </button>
                )}
              </>
            )}
          </div>
          )}

          {/* Custom Image Theme Interactive Bottom Action Layer (playAgain + homeBtn) */}
          {customTheme && (
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
              <div className="relative w-full h-full max-w-full max-h-full aspect-video">
                {onPlayAgain && customTheme.winnerSlots?.playAgain && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onPlayAgain();
                    }}
                    onMouseEnter={() => sfx.hover()}
                    data-no-click-sfx="true"
                    data-testid="winner-play-again-btn"
                    className={`pointer-events-auto ${
                      customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn rounded-xl'
                    } animate-custom-slot-in absolute flex items-center justify-center cursor-pointer focus:outline-none`}
                    style={{
                      left: customTheme.winnerSlots.playAgain.left,
                      top: customTheme.winnerSlots.playAgain.top,
                      width: customTheme.winnerSlots.playAgain.width,
                      height: customTheme.winnerSlots.playAgain.height,
                      animationDelay: '1.15s',
                    }}
                  >
                    {customTheme.assets[customTheme.winnerSlots.playAgain.layerKey] && (
                      <img
                        src={customTheme.assets[customTheme.winnerSlots.playAgain.layerKey]}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="pointer-events-none absolute inset-0 w-full h-full object-fill"
                      />
                    )}
                    <span
                      className={`relative z-10 font-display font-black tracking-wide ${
                        customTheme.winnerSlots.playAgain.darkText ? 'text-[#08070E]' : 'text-white'
                      }`}
                      style={{
                        paddingLeft: customTheme.winnerSlots.playAgain.padLeft || '0',
                        fontSize: 'clamp(0.85rem, 1.5vw, 1.35rem)',
                        textShadow: customTheme.winnerSlots.playAgain.darkText
                          ? 'none'
                          : `0 2px 8px rgba(0,0,0,0.96), 0 0 14px ${customTheme.accent}`,
                      }}
                    >
                      שחק שוב
                    </span>
                  </button>
                )}

                {customTheme.winnerSlots?.homeBtn && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onBackToHome();
                    }}
                    onMouseEnter={() => sfx.hover()}
                    data-no-click-sfx="true"
                    aria-label="תפריט ראשי"
                    title="תפריט ראשי"
                    data-testid="winner-home-btn"
                    className={`pointer-events-auto ${
                      customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn rounded-xl'
                    } animate-custom-slot-in absolute flex items-center justify-center cursor-pointer focus:outline-none`}
                    style={{
                      left: customTheme.winnerSlots.homeBtn.left,
                      top: customTheme.winnerSlots.homeBtn.top,
                      width: customTheme.winnerSlots.homeBtn.width,
                      height: customTheme.winnerSlots.homeBtn.height,
                      animationDelay: '1.3s',
                    }}
                  >
                    {customTheme.assets[customTheme.winnerSlots.homeBtn.layerKey] && (
                      <img
                        src={customTheme.assets[customTheme.winnerSlots.homeBtn.layerKey]}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="pointer-events-none absolute inset-0 w-full h-full object-fill"
                      />
                    )}
                    {customTheme.id !== 'custom-3' && (
                      <span
                        className="relative z-10 font-display font-black tracking-wide text-white"
                        style={{
                          paddingLeft: customTheme.winnerSlots.homeBtn.padLeft || '0',
                          fontSize: 'clamp(0.82rem, 1.45vw, 1.28rem)',
                          textShadow: `0 2px 8px rgba(0,0,0,0.96), 0 0 14px ${customTheme.primary}`,
                        }}
                      >
                        תפריט ראשי
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Winner Headline (Custom Image Theme vs Arcade 1ST vs Classic 3D Metallic) */}
          {customTheme ? (
            <div className="relative z-50 flex flex-col items-center text-center px-6 select-none gap-3 sm:gap-5">
              {/* Celebratory Extracted Ribbon Badge carrying "המנצחים" */}
              <div className="animate-custom-badge-in relative w-[min(78vw,520px)] aspect-[1100/320] flex items-center justify-center">
                <img
                  src={customTheme.assets.winnerBanner}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_14px_34px_rgba(0,0,0,0.88)]"
                />
                <span
                  className="relative z-10 font-display font-black text-2xl sm:text-4xl text-white tracking-[0.14em]"
                  style={{
                    textShadow: `0 3px 10px rgba(0,0,0,0.98), 0 0 18px ${customTheme.accent}`,
                  }}
                >
                  המנצחים
                </span>
              </div>

              {/* Continuously Pulsing Glowing Team Name / תיקו! */}
              <div className="animate-winner-cine" style={{ animationDelay: '0.45s' }}>
                <span className="animate-winner-title-loop inline-block">
                  <Metal3DText
                    testId="winner-team-line"
                    text={headlineMain}
                    sizeClass="text-[6.2rem] sm:text-[9rem] md:text-[12rem] leading-[0.9] tracking-[0.03em]"
                    stops={teamStops}
                    edge={teamEdge}
                    depthColor={teamDepth}
                    depth={14}
                    glow={teamGlowRgba}
                    sweep
                  />
                </span>
              </div>

              {/* Congratulations Line */}
              <div
                data-testid="winner-congrats-line"
                className="animate-winner-cine px-7 py-2 rounded-full bg-black/55 backdrop-blur-md ring-1 ring-white/25"
                style={{ animationDelay: '0.95s' }}
              >
                <span
                  className="font-display font-black text-2xl sm:text-4xl text-[#FEF08A] tracking-wider"
                  style={{ textShadow: `0 2px 10px rgba(0,0,0,0.95), 0 0 20px ${customTheme.accent}` }}
                >
                  מזל טוב!
                </span>
              </div>
            </div>
          ) : isArcade ? (
            <div className="relative z-50 flex flex-col items-center text-center px-6 select-none gap-4">
              {/* Top Skewed Neon-Magenta + Speed Stripes + White/Black Racing Header */}
              <div className="animate-winner-cine flex items-stretch arcade-skew shadow-[0_12px_36px_rgba(0,0,0,0.8)]" style={{ animationDelay: '0.15s' }}>
                <div className="bg-gradient-to-r from-[#b81dff] to-[#ff007f] px-6 sm:px-8 py-2 flex items-center">
                  <span className="arcade-unskew arcade-num text-3xl sm:text-4xl text-white">1ST</span>
                </div>
                <div className="w-8 arcade-speed-stripes bg-[#08070e]" />
                <div className="bg-white text-black px-7 sm:px-10 py-2 flex items-center">
                  <span className="arcade-unskew text-3xl sm:text-4xl font-black italic tracking-wider">
                    המנצחים
                  </span>
                </div>
              </div>

              {/* Massive Forward-Slanted 3D Extruded Team Name */}
              <div className="animate-winner-cine -skew-x-6 my-1" style={{ animationDelay: '0.8s' }}>
                <span className="animate-winner-title-loop inline-block">
                  <Metal3DText
                    testId="winner-team-line"
                    text={headlineMain}
                    sizeClass="text-[6.5rem] sm:text-[9.5rem] md:text-[13rem] leading-[0.9] tracking-[0.02em]"
                    stops={teamStops}
                    edge={teamEdge}
                    depthColor={teamDepth}
                    depth={16}
                    glow={teamGlowRgba}
                    sweep
                  />
                </span>
              </div>

              {/* High-Contrast CTA Yellow Skewed "מזל טוב!" Ribbon */}
              <div className="animate-winner-cine arcade-skew bg-[#ffe600] text-black px-10 sm:px-14 py-2.5 shadow-[0_0_32px_rgba(255,230,0,0.65)]" style={{ animationDelay: '1.45s' }}>
                <span
                  data-testid="winner-congrats-line"
                  className="arcade-unskew block text-3xl sm:text-5xl font-black italic tracking-wider"
                >
                  מזל טוב!
                </span>
              </div>
            </div>
          ) : (
            <div className="relative z-50 flex flex-col items-center text-center px-6 select-none">
            <h1
              data-testid="winner-headline"
              className="flex flex-col items-center gap-0 sm:gap-1"
            >
              {/* Line 1: steel "המנצחים" */}
              <span className="animate-winner-cine block" style={{ animationDelay: '0.15s' }}>
                <Metal3DText
                  text="המנצחים"
                  sizeClass="text-4xl sm:text-5xl md:text-6xl tracking-[0.12em]"
                  stops={['#ffffff', '#dbe4ee', '#8fa3b8', '#e8eef5']}
                  edge="#f8fafc"
                  depthColor="#1b2a3d"
                  depth={7}
                  glow="rgba(147,197,253,0.55)"
                />
              </span>

              {/* Line 2: huge glassy extruded team name / תיקו! (arrives in its own turn with impact) */}
              <span className="animate-winner-cine block my-1 sm:my-2" style={{ animationDelay: '0.95s' }}>
                <span className="animate-winner-title-loop inline-block">
                  <Metal3DText
                    testId="winner-team-line"
                    text={headlineMain}
                    sizeClass="text-[6.5rem] sm:text-[9.5rem] md:text-[13rem] leading-[0.9] tracking-[0.03em]"
                    stops={teamStops}
                    edge={teamEdge}
                    depthColor={teamDepth}
                    depth={16}
                    glow={teamGlowRgba}
                    sweep
                  />
                </span>
              </span>

              {/* Line 3: golden "מזל טוב!" with sparks */}
              <span className="animate-winner-cine relative block mt-1" style={{ animationDelay: '1.8s' }}>
                {[
                  { l: '-6%', t: '-10%', d: '0s' },
                  { l: '104%', t: '10%', d: '0.5s' },
                  { l: '30%', t: '-30%', d: '0.9s' },
                  { l: '78%', t: '110%', d: '1.3s' },
                ].map((s, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className="animate-spark pointer-events-none absolute w-4 h-4"
                    style={{
                      left: s.l,
                      top: s.t,
                      animationDelay: s.d,
                      background:
                        'radial-gradient(circle, #fff 0%, #fde047 35%, transparent 70%)',
                      clipPath:
                        'polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)',
                    }}
                  />
                ))}
                <Metal3DText
                  testId="winner-congrats-line"
                  text="מזל טוב!"
                  sizeClass="text-4xl sm:text-5xl md:text-6xl tracking-[0.1em]"
                  stops={['#fffbe0', '#fde047', '#f59e0b', '#fde68a']}
                  edge="#fff7c2"
                  depthColor="#4a2a06"
                  depth={7}
                  glow="rgba(250,204,21,0.75)"
                  sweep
                />
              </span>
            </h1>
          </div>
          )}
        </>
      )}
    </div>
  );
}
