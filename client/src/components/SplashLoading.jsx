import React, { useEffect, useState } from 'react';

export function AnimatedChevrons() {
  return (
    <div dir="ltr" className="inline-flex items-center gap-0.5 select-none" aria-hidden="true">
      {[0, 1, 2, 3].map((idx) => (
        <svg
          key={idx}
          viewBox="0 0 14 20"
          className="w-3.5 h-5 animate-chevron"
          style={{ animationDelay: `${idx * 0.16}s` }}
          fill="none"
        >
          <path
            d="M3 3L10 10L3 17"
            stroke="#d8b4fe"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </div>
  );
}

export default function SplashLoading({ onComplete }) {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    // 2.5s smooth bar fill, then 0.8s graceful fade-out into Main Menu
    const fadeTimer = setTimeout(() => setFadingOut(true), 2550);
    const doneTimer = setTimeout(() => onComplete?.(), 3350);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      data-testid="splash-loading"
      className={`fixed inset-0 z-[90] studio-canvas-bg flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-[800ms] ease-in-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Ambient Purple/Navy Stage Glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(168,85,247,0.16),transparent_55%)]" />

      {/* Center Mascot Logo + Sleek Progress Bar */}
      <div className="relative z-10 flex flex-col items-center gap-8 px-6">
        <img
          src="/assets/mascot-logo.png"
          alt="ClickFight Mascot"
          data-testid="splash-mascot-logo"
          className="w-[min(58vw,360px)] sm:w-[min(36vw,410px)] h-auto object-contain animate-mascot-breath"
        />

        {/* Sleek Thin Progress Bar (No Numbers or Percentage Text) */}
        <div
          dir="ltr"
          data-testid="splash-progress-bar"
          className="w-64 sm:w-80 h-[4px] rounded-full bg-white/15 overflow-hidden ring-1 ring-white/10"
        >
          <div className="w-full h-full rounded-full bg-gradient-to-r from-[#a855f7] via-[#7c3aed] to-[#22d3ee] shadow-[0_0_16px_rgba(34,211,238,0.85)] animate-splash-bar" />
        </div>
      </div>

      {/* Footer Accents (1:1 Reference Positions) */}
      <div
        dir="ltr"
        className="pointer-events-none fixed bottom-[6.5%] left-[7.5%] text-xs sm:text-sm font-bold tracking-[0.14em] text-white/90 uppercase"
      >
        JKS GAMING
      </div>

      <div className="pointer-events-none fixed bottom-[6%] left-1/2 -translate-x-1/2">
        <AnimatedChevrons />
      </div>

      <div
        dir="ltr"
        className="pointer-events-none fixed bottom-[6.5%] right-[6%] text-xs sm:text-sm font-bold tracking-[0.12em] text-white/90 uppercase"
      >
        WWW.CLICKFIGHT.COM
      </div>
    </div>
  );
}
