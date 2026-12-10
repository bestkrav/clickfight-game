import React from 'react';

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;

export function isImageAssetUrl(url) {
  return Boolean(url && typeof url === 'string' && !VIDEO_EXT_RE.test(url));
}

export function preloadAndDecodeImage(src, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!isImageAssetUrl(src)) return resolve();
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(done);
      } else {
        done();
      }
    };
    img.onerror = done;
    img.src = src;
  });
}

export function ensureLobbyFontsReady(timeoutMs = 2500) {
  if (typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve();
  }
  const tasks = [
    document.fonts.load('900 48px "Orbitron"').catch(() => {}),
    document.fonts.load('700 48px "Karantina"').catch(() => {}),
    document.fonts.ready.catch(() => {}),
  ];
  return Promise.race([
    Promise.all(tasks),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export default function TransitionLoader({
  visible,
  fadingOut = false,
  progress = 15,
  targetScreen = '',
  statusText = '',
}) {
  if (!visible) return null;

  const clampedProgress = Math.max(4, Math.min(100, Math.round(progress)));

  return (
    <div
      data-testid="transition-loader"
      data-target-screen={targetScreen}
      data-loader-fading={String(fadingOut)}
      className={`fixed inset-0 z-[90] studio-canvas-bg flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-[420ms] ease-in-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Clean Minimal Center Matching SplashLoading 1:1 (Mascot Logo + Progress Bar Only) */}
      <div className="relative z-10 flex flex-col items-center gap-8 px-6">
        <img
          src="/assets/mascot-logo.png"
          alt="ClickFight"
          decoding="sync"
          loading="eager"
          data-testid="transition-loader-logo"
          className="w-[min(58vw,360px)] sm:w-[min(36vw,410px)] h-auto object-contain animate-mascot-breath"
        />

        <div className="flex flex-col items-center gap-3">
          <div
            dir="ltr"
            data-testid="transition-loader-bar"
            className="w-64 sm:w-80 h-[4px] rounded-full bg-white/15 overflow-hidden ring-1 ring-white/10"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a855f7] via-[#7c3aed] to-[#22d3ee] shadow-[0_0_16px_rgba(34,211,238,0.85)] transition-[width] duration-300 ease-out"
              style={{ width: `${clampedProgress}%` }}
            />
          </div>

          {statusText && (
            <div
              dir="rtl"
              data-testid="transition-loader-status"
              className="text-xs sm:text-sm font-display font-bold tracking-wider text-white/80 tabular-nums clean-shadow"
            >
              {statusText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
