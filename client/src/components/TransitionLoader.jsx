import React from 'react';
import { getCustomImageTheme } from '../customThemes.js';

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
  themeId = 'classic',
}) {
  if (!visible) return null;

  const clampedProgress = Math.max(4, Math.min(100, Math.round(progress)));
  const customTheme = getCustomImageTheme(themeId);
  const useCustomTrophyLoader = Boolean(customTheme?.assets?.logoLoading);

  return (
    <div
      data-testid="transition-loader"
      data-target-screen={targetScreen}
      data-loader-fading={String(fadingOut)}
      className={`fixed inset-0 z-[90] studio-canvas-bg flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-[420ms] ease-in-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {useCustomTrophyLoader && customTheme.assets.arenaBg && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <img
            src={customTheme.assets.arenaBg}
            alt=""
            className="w-full h-full object-cover opacity-55 scale-105 animate-custom-bg-breathe"
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_48%,rgba(10,16,32,0.35)_0%,rgba(4,7,16,0.92)_100%)]" />
        </div>
      )}

      {/* Clean Minimal Center Matching SplashLoading 1:1 (Mascot/Trophy Logo + Progress Bar Only) */}
      <div className="relative z-10 flex flex-col items-center gap-8 px-6">
        <img
          src={useCustomTrophyLoader ? customTheme.assets.logoLoading : '/assets/mascot-logo.png'}
          alt="ClickFight"
          decoding="sync"
          loading="eager"
          data-testid="transition-loader-logo"
          className={
            useCustomTrophyLoader
              ? 'w-[min(74vw,560px)] sm:w-[min(52vw,640px)] h-auto object-contain animate-custom-logo-float'
              : 'w-[min(58vw,360px)] sm:w-[min(36vw,410px)] h-auto object-contain animate-mascot-breath'
          }
        />

        <div className="flex flex-col items-center gap-3">
          <div
            dir="ltr"
            data-testid="transition-loader-bar"
            className="w-64 sm:w-80 h-[5px] rounded-full bg-white/15 overflow-hidden ring-1 ring-white/15"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                useCustomTrophyLoader
                  ? 'bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#f43f5e] shadow-[0_0_18px_rgba(34,211,238,0.9)]'
                  : 'bg-gradient-to-r from-[#a855f7] via-[#7c3aed] to-[#22d3ee] shadow-[0_0_16px_rgba(34,211,238,0.85)]'
              }`}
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
