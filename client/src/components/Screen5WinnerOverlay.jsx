import React, { useEffect, useRef, useState, useMemo } from 'react';
import { resolveVideoUrl } from '../videoCache.js';

export default function Screen5WinnerOverlay({
  winner,
  story,
  muted,
  videoDisplayStyle,
  onBackToHome,
}) {
  const endingVideoRef = useRef(null);
  const loopVideoRef = useRef(null);
  const canvasRef = useRef(null);

  const isClick = winner === 'click';
  const teamLabel = isClick ? 'קליק' : 'פייט';
  const teamColor = isClick ? '#22D3EE' : '#c084fc';

  const hasEndingVideo = Boolean(story.winnerVideoUrl);
  const hasFinalVictoryVideo = Boolean(story.finalVictoryVideo);

  // When finalVictoryVideo is uploaded AND winnerVideoUrl exists:
  // Stage 1 ('ending'): play winnerVideoUrl clean full-screen (no confetti, no text overlay).
  // Stage 2 ('celebration'): play finalVictoryVideo in a seamless loop with confetti + winner text.
  // When finalVictoryVideo is NOT uploaded: go straight to 'celebration' (current behavior).
  const [stage, setStage] = useState(
    hasFinalVictoryVideo && hasEndingVideo ? 'ending' : 'celebration'
  );

  // Drive playback for current victory stage
  useEffect(() => {
    const endingEl = endingVideoRef.current;
    const loopEl = loopVideoRef.current;

    if (stage === 'ending' && endingEl) {
      loopEl?.pause();
      endingEl.currentTime = 0;
      endingEl.muted = muted;
      endingEl.play().catch(() => {
        endingEl.muted = true;
        endingEl.play().catch(() => {});
      });
    } else if (stage === 'celebration' && loopEl) {
      endingEl?.pause();
      loopEl.currentTime = 0;
      loopEl.muted = muted;
      loopEl.play().catch(() => {
        loopEl.muted = true;
        loopEl.play().catch(() => {});
      });
    }
  }, [stage, muted, story.winnerVideoUrl, story.finalVictoryVideo]);

  // Silent host shortcut (Enter) to skip ending video straight to finalVictoryVideo celebration if needed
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

  // Smooth Canvas Confetti Burst Animation (runs ONLY during 'celebration' stage)
  useEffect(() => {
    if (stage !== 'celebration') return;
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

    const palette = [teamColor, '#FFFFFF', '#A5B4FC', '#FDE047', '#38BDF8', '#FB7185'];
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
          size: 5 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          alpha: 1,
          drag: 0.985,
          gravity: 0.22,
        });
      }
    };

    spawnBurst(canvas.width * 0.5, canvas.height * 0.42, 110);
    const t1 = setTimeout(() => spawnBurst(canvas.width * 0.25, canvas.height * 0.35, 65), 420);
    const t2 = setTimeout(() => spawnBurst(canvas.width * 0.75, canvas.height * 0.35, 65), 780);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= 0.0055;

        if (p.alpha <= 0 || p.y > canvas.height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', resize);
    };
  }, [stage, teamColor]);

  // Which video loops behind the celebration overlay (resolved to cached Blob URLs if preloaded)
  const celebrationLoopSrc = hasFinalVictoryVideo
    ? story.finalVictoryVideo
    : story.winnerVideoUrl || '';

  const resolvedEndingSrc = useMemo(
    () => resolveVideoUrl(story.winnerVideoUrl),
    [story.winnerVideoUrl]
  );
  const resolvedLoopSrc = useMemo(
    () => resolveVideoUrl(celebrationLoopSrc),
    [celebrationLoopSrc]
  );

  return (
    <div
      dir="rtl"
      data-testid="screen-winner"
      data-victory-stage={stage}
      className="absolute inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-black animate-fade-in"
    >
      {/* Stage 1: Clean Full-Screen Ending Video (only used when finalVictoryVideo is also uploaded) */}
      {hasFinalVictoryVideo && hasEndingVideo && (
        <video
          ref={endingVideoRef}
          src={resolvedEndingSrc}
          preload="auto"
          playsInline
          muted={muted}
          style={videoDisplayStyle}
          data-testid="victory-ending-video"
          onEnded={() => setStage('celebration')}
          className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${
            stage === 'ending' ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
          }`}
        />
      )}

      {/* Stage 2 (or default): Looping Background Video (finalVictoryVideo if present, else winnerVideoUrl) */}
      {resolvedLoopSrc && (
        <video
          ref={loopVideoRef}
          src={resolvedLoopSrc}
          preload="auto"
          loop
          playsInline
          muted={muted}
          style={videoDisplayStyle}
          data-testid="victory-loop-video"
          className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${
            stage === 'celebration' ? 'opacity-80 z-10' : 'opacity-0 z-0 pointer-events-none'
          }`}
        />
      )}

      {/* Celebration Overlay: Vignette + Confetti Burst + Winning Team Name + Home Button */}
      {stage === 'celebration' && (
        <>
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                'radial-gradient(ellipse 70% 60% at 50% 48%, rgba(45,6,71,0.38) 0%, rgba(11,9,32,0.9) 100%)',
            }}
          />

          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20" />

          <div className="relative z-30 flex flex-col items-center text-center px-6 animate-slide-up">
            <h1
              data-testid="winner-headline"
              className="text-6xl sm:text-8xl md:text-9xl font-display font-black tracking-tight leading-none text-white clean-shadow"
            >
              המנצחים!{' '}
              <span style={{ color: teamColor }}>{teamLabel}</span>
            </h1>

            <button
              type="button"
              onClick={onBackToHome}
              data-testid="winner-home-btn"
              className="mt-12 px-9 py-3.5 rounded-full bg-white text-[#06070C] hover:bg-white/90 font-display font-bold text-base sm:text-lg shadow-[0_18px_48px_rgba(0,0,0,0.5)] hover:scale-[1.03] active:scale-95 transition-all"
            >
              תפריט ראשי
            </button>
          </div>
        </>
      )}
    </div>
  );
}
