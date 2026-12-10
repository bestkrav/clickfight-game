import React, { useEffect, useState } from 'react';
import { sfx } from '../soundEffects.js';

export function AnimatedChevrons({ direction = 'right', className = '', color = '#d8b4fe' }) {
  const isLeft = direction === 'left';
  return (
    <div
      dir="ltr"
      className={`inline-flex items-center gap-0.5 select-none ${isLeft ? 'rotate-180' : ''} ${className}`}
      aria-hidden="true"
    >
      {[0, 1, 2, 3].map((idx) => (
        <svg
          key={idx}
          viewBox="0 0 14 20"
          className="w-3.5 h-5 animate-chevron"
          style={{ animationDelay: `${idx * 0.14}s` }}
          fill="none"
        >
          <path
            d="M3 3L10 10L3 17"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </div>
  );
}

function preloadImageAsset(src) {
  return new Promise((resolve) => {
    if (!src) return resolve();
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = resolve;
    img.src = src;
  });
}

export default function SplashLoading({ customLogoUrl, customBackgroundUrl, onComplete }) {
  const [progress, setProgress] = useState(8);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let fadeTimer;
    let doneTimer;

    const criticalAssets = [
      '/assets/mascot-logo.png',
      '/assets/title-logo.png',
      '/assets/bg-main.jpg',
    ];
    if (customLogoUrl && !/\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(customLogoUrl)) {
      criticalAssets.push(customLogoUrl);
    }
    if (customBackgroundUrl && !/\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(customBackgroundUrl)) {
      criticalAssets.push(customBackgroundUrl);
    }

    const totalTasks = criticalAssets.length + 2; // +1 fonts, +1 custom MP3 SFX decode
    let completedTasks = 0;

    const bumpProgress = () => {
      if (cancelled) return;
      completedTasks += 1;
      const ratio = Math.min(1, completedTasks / totalTasks);
      setProgress((prev) => Math.max(prev, Math.round(18 + ratio * 74)));
    };

    const assetPromises = criticalAssets.map((src) =>
      preloadImageAsset(src).then(bumpProgress)
    );
    const fontsPromise = (document.fonts?.ready || Promise.resolve())
      .catch(() => {})
      .then(bumpProgress);
    const sfxPromise = sfx
      .preloadAll()
      .catch(() => {})
      .then(bumpProgress);

    // Ensure smooth visual progression and guaranteed decode of title-logo.png & /sfx/*.mp3 before exit
    const minDurationPromise = new Promise((r) => setTimeout(r, 1500));
    const maxCapPromise = new Promise((r) => setTimeout(r, 3800));

    Promise.race([
      Promise.all([Promise.all(assetPromises), fontsPromise, sfxPromise, minDurationPromise]),
      maxCapPromise,
    ]).then(() => {
      if (cancelled) return;
      setProgress(100);
      fadeTimer = setTimeout(() => {
        if (!cancelled) setFadingOut(true);
      }, 260);
      doneTimer = setTimeout(() => {
        if (!cancelled) onComplete?.();
      }, 980);
    });

    return () => {
      cancelled = true;
      if (fadeTimer) clearTimeout(fadeTimer);
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, [customLogoUrl, customBackgroundUrl, onComplete]);

  return (
    <div
      data-testid="splash-loading"
      className={`fixed inset-0 z-[90] studio-canvas-bg flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-700 ease-in-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Clean Minimal Center: Only Mascot Logo + Sleek Progress Bar */}
      <div className="relative z-10 flex flex-col items-center gap-8 px-6">
        <img
          src="/assets/mascot-logo.png"
          alt="ClickFight"
          decoding="sync"
          loading="eager"
          data-testid="splash-mascot-logo"
          className="w-[min(58vw,360px)] sm:w-[min(36vw,410px)] h-auto object-contain animate-mascot-breath"
        />

        <div
          dir="ltr"
          data-testid="splash-progress-bar"
          className="w-64 sm:w-80 h-[4px] rounded-full bg-white/15 overflow-hidden ring-1 ring-white/10"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#a855f7] via-[#7c3aed] to-[#22d3ee] shadow-[0_0_16px_rgba(34,211,238,0.85)] transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
