import React from 'react';

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;

export function isVideoAsset(url) {
  return Boolean(url && VIDEO_EXT_RE.test(url));
}

export function BrandBackground({ customBackgroundUrl, useArenaBackdrop = true }) {
  if (!customBackgroundUrl) {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#130b33]">
        {useArenaBackdrop ? (
          <>
            <div className="absolute inset-0 arena-bg-image" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#130b33]/55 via-[#120b2e]/45 to-[#0b0720]/75" />
          </>
        ) : (
          <div className="absolute inset-0 studio-canvas-bg" />
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 bg-[#130b33] overflow-hidden">
      {isVideoAsset(customBackgroundUrl) ? (
        <video
          key={customBackgroundUrl}
          src={customBackgroundUrl}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover"
        />
      ) : (
        <img
          src={customBackgroundUrl}
          alt="רקע"
          className="w-full h-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#160b38]/70 via-[#120a2c]/55 to-[#0b0720]/85" />
    </div>
  );
}

export function BrandLogo({ customLogoUrl, size = 'hero' }) {
  const isHero = size === 'hero';

  if (customLogoUrl) {
    const sizeClass = isHero
      ? 'max-h-28 sm:max-h-36 md:max-h-44 max-w-[85vw] md:max-w-xl mx-auto object-contain'
      : 'h-9 max-w-[160px] object-contain';

    return isVideoAsset(customLogoUrl) ? (
      <video
        key={customLogoUrl}
        src={customLogoUrl}
        autoPlay
        loop
        muted
        playsInline
        data-testid="custom-brand-logo-video"
        className={sizeClass}
      />
    ) : (
      <img
        src={customLogoUrl}
        alt="פייט קליק"
        data-testid="custom-brand-logo-img"
        className={sizeClass}
      />
    );
  }

  if (!isHero) {
    return (
      <img
        src="/assets/title-logo.png"
        alt="פייט קליק"
        className="h-10 max-w-[140px] object-contain drop-shadow-[0_0_12px_rgba(168,85,247,0.55)]"
      />
    );
  }

  return (
    <div className="relative inline-flex items-center justify-center select-none w-[min(42vw,280px)] sm:w-[260px]">
      <img
        src="/assets/title-logo.png"
        alt="פייט קליק"
        className="w-full h-auto object-contain animate-title-edge-glow"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 title-led-mask" />
    </div>
  );
}
