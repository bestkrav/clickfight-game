import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandBackground, BrandLogo } from './BrandingMedia.jsx';
import { sfx } from '../soundEffects.js';
import { getCustomImageTheme } from '../customThemes.js';

/** Shortest signed circular offset so the carousel behaves like an endless wheel. */
function getWrappedOffset(index, activeIndex, total) {
  if (total <= 1) return 0;
  let diff = (index - activeIndex) % total;
  if (diff < 0) diff += total;
  if (diff > total / 2) diff -= total;
  return diff;
}

const STAGE_H = 'clamp(290px, 56vh, 470px)';
const CARD_W = `calc(${STAGE_H} * 0.72)`;

function HudTopFrame() {
  // Left & Right HUD lines stop cleanly before the center logo (never crossing through the logo!)
  const left = 'M 0,42 L 420,42 L 478,92 L 555,92';
  const right = 'M 1440,42 L 1020,42 L 962,92 L 885,92';
  return (
    <svg
      viewBox="0 0 1440 140"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 inset-x-0 w-full h-[105px] sm:h-[125px]"
    >
      <defs>
        <linearGradient id="st-hud-l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.1" />
          <stop offset="60%" stopColor="#a78bfa" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="st-hud-r" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.1" />
          <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#c084fc" stopOpacity="0.95" />
        </linearGradient>
        <filter id="st-hud-glow" x="-10%" y="-200%" width="120%" height="500%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Base thin contour lines */}
      <path d={left} fill="none" stroke="url(#st-hud-l)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <path d={right} fill="none" stroke="url(#st-hud-r)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <path d="M 90,66 L 400,66" fill="none" stroke="rgba(167,139,250,0.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d="M 1350,66 L 1040,66" fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />

      {/* Animated light streaks flowing along the contours */}
      <path
        d={left}
        pathLength="400"
        fill="none"
        stroke="#e9d5ff"
        strokeWidth="2.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        filter="url(#st-hud-glow)"
        className="hud-dash-flow"
      />
      <path
        d={right}
        pathLength="400"
        fill="none"
        stroke="#a5f3fc"
        strokeWidth="2.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        filter="url(#st-hud-glow)"
        className="hud-dash-flow-rev"
      />

      {/* Tech blocks (like the reference) */}
      <g filter="url(#st-hud-glow)">
        <rect x="262" y="36" width="26" height="12" fill="#a78bfa" opacity="0.9" />
        <rect x="296" y="36" width="10" height="12" fill="#a78bfa" opacity="0.5" />
        <rect x="1152" y="36" width="26" height="12" fill="#38bdf8" opacity="0.9" />
        <rect x="1134" y="36" width="10" height="12" fill="#38bdf8" opacity="0.5" />
        <rect x="502" y="86" width="44" height="12" fill="#22d3ee" opacity="0.85" />
        <rect x="894" y="86" width="44" height="12" fill="#c084fc" opacity="0.85" />
      </g>
    </svg>
  );
}

export default function Screen1Home({ stories, settings, onBack, onSelectStory }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const wheelLockRef = useRef(0);
  const total = stories.length;
  const customTheme = getCustomImageTheme(settings?.themeId);
  const isArcade = settings?.themeId === 'theme2';
  const isGlass3D = settings?.themeId === '3d-glass';

  useEffect(() => {
    if (total > 0 && activeIndex >= total) setActiveIndex(0);
  }, [total, activeIndex]);

  const stepCarousel = useCallback(
    (delta) => {
      if (total <= 1) return;
      sfx.hover();
      setActiveIndex((prev) => (prev + delta + total) % total);
    },
    [total]
  );

  const handleWheel = useCallback(
    (e) => {
      if (total <= 1) return;
      const now = Date.now();
      if (now - wheelLockRef.current < 190) return;
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(d) < 6) return;
      wheelLockRef.current = now;
      stepCarousel(d > 0 ? 1 : -1);
    },
    [total, stepCarousel]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (total === 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepCarousel(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepCarousel(-1);
      } else if (e.key === 'Enter' && stories[activeIndex]) {
        e.preventDefault();
        onSelectStory(stories[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [total, activeIndex, stories, stepCarousel, onSelectStory]);

  return (
    <div
      data-testid="screen-stories"
      onWheel={handleWheel}
      className={`min-h-screen relative flex flex-col overflow-hidden select-none ${
        customTheme
          ? 'bg-[#05060e]'
          : isArcade
          ? 'arcade-arena-bg'
          : isGlass3D
          ? 'glass3d-stage-bg'
          : 'bg-[#070514]'
      }`}
    >
      {customTheme ? (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={customTheme.assets.arenaBg || customTheme.assets.stories}
            alt=""
            className="w-full h-full object-cover scale-105 opacity-55 animate-custom-bg-breathe"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040814]/70 via-[#050a18]/55 to-[#040610]/88" />
          {customTheme.hasLayeredV2 && customTheme.assets.storiesFrame && (
            <img
              src={customTheme.assets.storiesFrame}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-fill opacity-95"
            />
          )}
        </div>
      ) : (
        !isArcade && !isGlass3D && <BrandBackground customBackgroundUrl={settings?.customBackgroundUrl} />
      )}
      {isArcade && <div className="pointer-events-none fixed inset-0 z-[1] arcade-grid-overlay opacity-60" />}
      {isGlass3D && (
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" style={{ perspective: '1000px' }}>
          <div className="absolute inset-x-[-20%] bottom-[-12%] h-[42vh] glass3d-floor-grid opacity-45" />
        </div>
      )}

      {/* Cinematic arena lighting */}
      <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 60% at 50% 55%, rgba(8,6,26,0.35) 0%, rgba(4,3,14,0.9) 100%)',
          }}
        />
        <div
          className="absolute -left-[12%] top-[18%] w-[46vw] h-[46vw] rounded-full blur-[110px] animate-ambient-a"
          style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.5), transparent 70%)' }}
        />
        <div
          className="absolute -right-[12%] top-[24%] w-[46vw] h-[46vw] rounded-full blur-[110px] animate-ambient-b"
          style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.48), transparent 70%)' }}
        />
      </div>

      {!customTheme?.hasLayeredV2 && (
        <div className="relative z-[2]">
          <HudTopFrame />
        </div>
      )}

      {/* Corner brackets (skipped when layered v2 frame supplies its own border) */}
      {!customTheme?.hasLayeredV2 && (
        <>
          <span className="pointer-events-none fixed bottom-5 left-5 z-[2] w-7 h-7 border-b-2 border-l-2 border-white/35" />
          <span className="pointer-events-none fixed bottom-5 right-5 z-[2] w-7 h-7 border-b-2 border-r-2 border-white/35" />
          <span className="pointer-events-none fixed top-5 left-5 z-[2] w-5 h-5 border-t-2 border-l-2 border-white/25" />
          <span className="pointer-events-none fixed top-5 right-5 z-[2] w-5 h-5 border-t-2 border-r-2 border-white/25" />
        </>
      )}

      {onBack && customTheme?.hasLayeredV2 && customTheme.assets.storiesBack ? (
        <button
          type="button"
          onClick={() => {
            sfx.click();
            onBack();
          }}
          onMouseEnter={() => sfx.hover()}
          data-no-click-sfx="true"
          aria-label="חזרה לתפריט הראשי"
          data-testid="stories-back-btn"
          className={`${
            customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn'
          } fixed z-40 flex items-center justify-center cursor-pointer focus:outline-none`}
          style={{
            left: '0.74%',
            top: '1.76%',
            width: 'clamp(64px, 8.9vw, 130px)',
            aspectRatio: '258 / 185',
          }}
        >
          <img
            src={customTheme.assets.storiesBack}
            alt="חזרה"
            draggable={false}
            className="pointer-events-none w-full h-full object-contain"
          />
        </button>
      ) : onBack ? (
        <div className="fixed top-6 right-6 z-40">
          <button
            type="button"
            onClick={onBack}
            data-no-click-sfx="true"
            aria-label="חזרה לתפריט הראשי"
            data-testid="stories-back-btn"
            className="w-11 h-11 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-all"
          >
            <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
          </button>
        </div>
      ) : null}

      {/* Always-lit animated header logo */}
      <header className="relative z-20 pt-3 sm:pt-4 flex items-center justify-center">
        {customTheme?.hasLayeredV2 && customTheme.assets.logoOnly && !settings?.customLogoUrl ? (
          <img
            src={customTheme.assets.logoOnly}
            alt="FIGHT CLICK"
            draggable={false}
            className="h-14 sm:h-16 md:h-20 w-auto object-contain drop-shadow-[0_0_24px_rgba(34,211,238,0.65)]"
          />
        ) : (
          <div className="origin-top scale-[0.78] sm:scale-90 drop-shadow-[0_0_30px_rgba(168,85,247,0.7)]">
            <BrandLogo customLogoUrl={settings?.customLogoUrl} size="hero" />
          </div>
        )}
      </header>

      {/* Left & Right Interactive Navigation Arrows for Layered Theme 1 */}
      {customTheme?.hasLayeredV2 && total > 1 && (
        <>
          <button
            type="button"
            onClick={() => stepCarousel(-1)}
            onMouseEnter={() => sfx.hover()}
            aria-label="סיפור קודם"
            className={`${
              customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn'
            } fixed z-40 flex items-center justify-center cursor-pointer focus:outline-none`}
            style={{
              left: '2.61%',
              top: '52.35%',
              width: 'clamp(36px, 3.8vw, 66px)',
              aspectRatio: '123 / 182',
            }}
          >
            <img
              src={customTheme.assets.storiesArrowLeft}
              alt=""
              draggable={false}
              className="pointer-events-none w-full h-full object-contain"
            />
          </button>
          <button
            type="button"
            onClick={() => stepCarousel(1)}
            onMouseEnter={() => sfx.hover()}
            aria-label="סיפור הבא"
            className={`${
              customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn'
            } fixed z-40 flex items-center justify-center cursor-pointer focus:outline-none`}
            style={{
              left: '93.64%',
              top: '52.35%',
              width: 'clamp(36px, 3.8vw, 66px)',
              aspectRatio: '123 / 183',
            }}
          >
            <img
              src={customTheme.assets.storiesArrowRight}
              alt=""
              draggable={false}
              className="pointer-events-none w-full h-full object-contain"
            />
          </button>
        </>
      )}

      <main className="relative z-20 flex-1 flex flex-col items-center justify-center pb-10">
        {total === 0 ? (
          <div className="text-center text-white/60 font-lobby text-3xl">אין סיפורים עדיין</div>
        ) : (
          <div
            dir="ltr"
            className="relative w-full flex items-center justify-center"
            style={{
              height: STAGE_H,
              perspective: '1500px',
              perspectiveOrigin: '50% 45%',
              ['--cw']: CARD_W,
            }}
          >
            <div className="relative w-full h-full" style={{ transformStyle: 'preserve-3d' }}>
              {stories.map((story, idx) => {
                const offset = getWrappedOffset(idx, activeIndex, total);
                const abs = Math.abs(offset);
                const isCenter = offset === 0;
                const isVisible = abs <= 2;

                // Inner edge (facing the center card) is CLOSER/larger; outer edge recedes.
                // Right card: rotateY(+) => its left (inner) edge comes toward the viewer.
                // Left card:  rotateY(-) => its right (inner) edge comes toward the viewer.
                const tilt = isCenter ? 0 : offset > 0 ? 34 : -34;
                const z = isCenter ? 90 : -90 - (abs - 1) * 110;
                const scale = isCenter ? 1.06 : abs === 1 ? 0.88 : 0.74;
                const opacity = isCenter ? 1 : abs === 1 ? 0.92 : isVisible ? 0.55 : 0;

                const cover = story.coverImageUrl || '';
                const coverVideo =
                  story.prologueVideoUrl ||
                  story.scenes?.[0]?.mainVideo ||
                  story.scenes?.[0]?.actionVideoUrl ||
                  '';

                return (
                  <div
                    key={story.id}
                    className="absolute left-1/2 top-0 h-full"
                    style={{
                      width: 'var(--cw)',
                      marginLeft: 'calc(var(--cw) / -2)',
                      transform: `translate3d(calc(var(--cw) * ${offset * 1.02}), 0, ${z}px) rotateY(${tilt}deg) scale(${scale})`,
                      opacity,
                      zIndex: 30 - abs * 10,
                      transition: isVisible
                        ? 'transform 650ms cubic-bezier(0.22,1,0.36,1), opacity 500ms ease'
                        : 'none',
                      pointerEvents: isVisible ? 'auto' : 'none',
                    }}
                  >
                    {/* Outer Cyber Corner Brackets on Active Center Card (Disabled on Native Layered Contour Theme) */}
                    {isCenter && !isArcade && !customTheme?.isNativeLayered && (
                      <>
                        <span className="pointer-events-none absolute -top-2 -left-2 z-30 w-8 h-8 border-t-[3px] border-l-[3px] border-[#67e8f9] drop-shadow-[0_0_10px_#22d3ee]" />
                        <span className="pointer-events-none absolute -top-2 -right-2 z-30 w-8 h-8 border-t-[3px] border-r-[3px] border-[#c084fc] drop-shadow-[0_0_10px_#c084fc]" />
                        <span className="pointer-events-none absolute -bottom-2 -left-2 z-30 w-8 h-8 border-b-[3px] border-l-[3px] border-[#c084fc] drop-shadow-[0_0_10px_#c084fc]" />
                        <span className="pointer-events-none absolute -bottom-2 -right-2 z-30 w-8 h-8 border-b-[3px] border-r-[3px] border-[#67e8f9] drop-shadow-[0_0_10px_#22d3ee]" />
                      </>
                    )}
                    <button
                      type="button"
                      data-no-click-sfx="true"
                      data-testid={`story-card-${story.id}`}
                      data-active-story={String(isCenter)}
                      onClick={() => (isCenter ? onSelectStory(story) : setActiveIndex(idx))}
                      onMouseEnter={() => sfx.hover()}
                      className={`group relative w-full h-full focus:outline-none cursor-pointer ${
                        customTheme?.isNativeLayered
                          ? `bg-transparent border-0 overflow-visible ${
                              isCenter ? 'native-card-active-glow' : 'native-card-side-glow'
                            }`
                          : customTheme
                          ? `overflow-hidden rounded-2xl transition-all duration-300 ${isCenter ? 'animate-story-float' : 'hover:scale-[1.03]'}`
                          : isArcade
                          ? isCenter
                            ? 'overflow-hidden rounded-[2px] ring-[3px] ring-white'
                            : 'overflow-hidden rounded-[2px] ring-1 ring-white/25'
                          : isGlass3D
                          ? `overflow-hidden rounded-3xl ${
                              isCenter
                                ? 'ring-1 ring-white/40 shadow-[0_32px_70px_rgba(0,0,0,0.85),0_0_42px_rgba(34,211,238,0.32)] animate-story-float'
                                : 'ring-1 ring-white/15'
                            }`
                          : `overflow-hidden rounded-[14px] ${isCenter ? 'animate-story-float' : ''}`
                      }`}
                      style={{
                        boxShadow: customTheme?.isNativeLayered
                          ? 'none'
                          : customTheme
                          ? isCenter
                            ? `0 0 42px ${customTheme.primary}75, 0 26px 65px rgba(0,0,0,0.9)`
                            : '0 22px 50px rgba(0,0,0,0.82)'
                          : isCenter
                          ? '0 0 34px rgba(168,85,247,0.65), 0 0 80px rgba(34,211,238,0.35), 0 30px 70px rgba(0,0,0,0.85)'
                          : '0 24px 50px rgba(0,0,0,0.8)',
                      }}
                    >
                      {customTheme ? (() => {
                        const coverBox = customTheme.isNativeLayered
                          ? isCenter
                            ? customTheme.storyCardActiveCover
                            : customTheme.storyCardSideCover
                          : customTheme.storyCardCover;
                        return (
                        <div
                          className="relative w-full h-full"
                          style={{
                            filter: customTheme.isNativeLayered
                              ? 'none'
                              : isCenter
                              ? 'none'
                              : 'brightness(0.55) saturate(0.8)',
                          }}
                        >
                          {/* User's Real Story Cover Positioned Strictly Behind the Transparent Artwork Window */}
                          <div
                            className="absolute overflow-hidden bg-[#070b14]"
                            style={{
                              left: coverBox.left,
                              top: coverBox.top,
                              width: coverBox.width,
                              height: coverBox.height,
                              borderRadius: coverBox.radius || '8px',
                            }}
                          >
                            {cover ? (
                              <img
                                src={cover}
                                alt={story.title}
                                draggable={false}
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                              />
                            ) : coverVideo ? (
                              <video
                                src={coverVideo}
                                muted
                                loop
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full studio-canvas-bg" />
                            )}
                          </div>

                          {/* Actual Extracted Story Card Frame PNG On Top (Active Purple vs Side Cyan in Layered V2) */}
                          <img
                            src={
                              customTheme.hasLayeredV2
                                ? isCenter
                                  ? customTheme.assets.storyCardActive
                                  : customTheme.assets.storyCardSide
                                : customTheme.assets.storyCardFrame
                            }
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none relative z-10 w-full h-full object-fill"
                          />

                          {/* Real Story Title Overlaid Inside Frame Title Banner */}
                          <div
                            dir="rtl"
                            className="pointer-events-none absolute z-20 flex items-center justify-center px-3 text-center"
                            style={{
                              left: customTheme.storyCardTitle.left,
                              top: customTheme.storyCardTitle.top,
                              width: customTheme.storyCardTitle.width,
                              height: customTheme.storyCardTitle.height,
                            }}
                          >
                            <h2
                              className={`font-display font-black truncate ${
                                customTheme.storyCardTitle.darkText ? 'text-[#08070E]' : 'text-white'
                              }`}
                              style={{
                                fontSize: isCenter ? 'clamp(1.1rem, 2.2vh, 1.6rem)' : 'clamp(0.9rem, 1.8vh, 1.25rem)',
                                textShadow: customTheme.storyCardTitle.darkText
                                  ? 'none'
                                  : `0 2px 8px rgba(0,0,0,0.96), 0 0 16px ${customTheme.primary}`,
                              }}
                            >
                              {story.title}
                            </h2>
                          </div>

                          {/* Real Live Meta (Scene Count) Inside Frame Stat Window */}
                          {customTheme.storyCardMeta?.metaSlot && (
                            <div
                              dir="rtl"
                              className="pointer-events-none absolute z-20 flex items-center justify-around px-2 text-center"
                              style={{
                                left: customTheme.storyCardMeta.metaSlot.left,
                                top: customTheme.storyCardMeta.metaSlot.top,
                                width: customTheme.storyCardMeta.metaSlot.width,
                                height: customTheme.storyCardMeta.metaSlot.height,
                              }}
                            >
                              <span
                                className={`font-display font-bold truncate ${
                                  customTheme.storyCardMeta.metaSlot.darkText ? 'text-[#08070E]' : 'text-white/95'
                                }`}
                                style={{
                                  fontSize: 'clamp(0.72rem, 1.35vh, 0.95rem)',
                                  textShadow: customTheme.storyCardMeta.metaSlot.darkText
                                    ? 'none'
                                    : '0 1px 6px rgba(0,0,0,0.95)',
                                }}
                              >
                                {story.scenes?.length || 0} סצנות
                              </span>
                            </div>
                          )}

                          {/* Action Label Inside Card CTA Banner (Active Center Card Only in Native Layered Theme) */}
                          {customTheme.storyCardMeta?.ctaSlot && (!customTheme.isNativeLayered || isCenter) && (
                            <div
                              dir="rtl"
                              className="pointer-events-none absolute z-20 flex items-center justify-center px-2 text-center"
                              style={{
                                left: customTheme.storyCardMeta.ctaSlot.left,
                                top: customTheme.storyCardMeta.ctaSlot.top,
                                width: customTheme.storyCardMeta.ctaSlot.width,
                                height: customTheme.storyCardMeta.ctaSlot.height,
                              }}
                            >
                              <span
                                className={`font-display font-black tracking-wide ${
                                  customTheme.storyCardMeta.ctaSlot.darkText ? 'text-[#08070E]' : 'text-white'
                                }`}
                                style={{
                                  fontSize: 'clamp(0.85rem, 1.65vh, 1.15rem)',
                                  textShadow: customTheme.storyCardMeta.ctaSlot.darkText
                                    ? 'none'
                                    : `0 2px 8px rgba(0,0,0,0.96), 0 0 12px ${customTheme.accent}`,
                                }}
                              >
                                {customTheme.storyCardMeta.ctaSlot.label}
                              </span>
                            </div>
                          )}
                        </div>
                        );
                      })() : (
                        <>
                      {/* Animated neon contour (rotating conic gradient) */}
                      <div className="absolute inset-0 overflow-hidden rounded-[18px]">
                        <div
                          className={`absolute -inset-[60%] ${isCenter ? 'story-frame-spin' : ''}`}
                          style={{
                            background: isCenter
                              ? 'conic-gradient(from 0deg, #22d3ee, #a855f7, #22d3ee, #6366f1, #22d3ee)'
                              : 'conic-gradient(from 0deg, rgba(167,139,250,0.55), rgba(56,189,248,0.45), rgba(167,139,250,0.55))',
                          }}
                        />
                      </div>

                      {/* Card face */}
                      <div
                        className="absolute inset-[3px] rounded-[15px] overflow-hidden bg-[#0b0820]"
                        style={{ filter: isCenter ? 'none' : 'brightness(0.5) saturate(0.8)' }}
                      >
                        {cover ? (
                          <img
                            src={cover}
                            alt=""
                            draggable={false}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        ) : coverVideo ? (
                          <video
                            src={coverVideo}
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center"
                            style={{
                              background:
                                'radial-gradient(circle at 30% 20%, #3b1d7a 0%, #140c3a 55%, #070514 100%)',
                            }}
                          >
                            <span className="font-lobby font-black text-[9rem] leading-none text-white/10">
                              {(story.title || '?').trim().charAt(0)}
                            </span>
                          </div>
                        )}

                        <div
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(7,5,20,0.05) 0%, rgba(7,5,20,0.1) 52%, rgba(7,5,20,0.88) 100%)',
                          }}
                        />

                        {/* Glass glint sweep on the active card */}
                        {isCenter && (
                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            <div
                              className="absolute inset-y-0 w-1/3 animate-story-glint"
                              style={{
                                background:
                                  'linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)',
                              }}
                            />
                          </div>
                        )}

                        {/* Title plaque — story name only (Asphalt Solid White w/ Black Text when Arcade Active) */}
                        <div className="absolute inset-x-0 bottom-0 p-[7%]">
                          {isArcade ? (
                            <div
                              dir="rtl"
                              className={`relative px-4 py-2.5 text-center transition-all ${
                                isCenter
                                  ? 'arcade-skew bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.5)]'
                                  : 'arcade-skew bg-[#08070e]/90 text-white/80 border border-white/20'
                              }`}
                            >
                              {isCenter && (
                                <span className="absolute -top-2 -right-2 px-2 py-0.5 bg-[#b2ff00] text-black text-[10px] font-black">
                                  PLAY
                                </span>
                              )}
                              <h2
                                className="arcade-unskew font-black italic leading-tight truncate"
                                style={{
                                  fontSize: isCenter
                                    ? 'clamp(1.35rem, 2.7vh, 1.95rem)'
                                    : 'clamp(1.05rem, 2.1vh, 1.45rem)',
                                }}
                              >
                                {story.title}
                              </h2>
                            </div>
                          ) : (
                            <div
                              dir="rtl"
                              className="relative px-3 py-2.5 text-center backdrop-blur-md"
                              style={{
                                clipPath:
                                  'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)',
                                background: isCenter
                                  ? 'linear-gradient(180deg, rgba(17,12,52,0.82), rgba(10,8,34,0.92))'
                                  : 'linear-gradient(180deg, rgba(14,12,40,0.7), rgba(8,7,26,0.82))',
                                boxShadow: isCenter
                                  ? 'inset 0 0 0 1.5px rgba(167,139,250,0.85), inset 0 0 22px rgba(34,211,238,0.22)'
                                  : 'inset 0 0 0 1px rgba(255,255,255,0.18)',
                              }}
                            >
                              <h2
                                className="font-display font-black leading-tight truncate"
                                style={{
                                  fontSize: isCenter ? 'clamp(1.35rem, 2.6vh, 1.9rem)' : 'clamp(1.05rem, 2.1vh, 1.45rem)',
                                  color: isCenter ? '#ffffff' : 'rgba(226,232,240,0.8)',
                                  textShadow: isCenter
                                    ? '0 0 14px rgba(167,139,250,0.95), 0 0 30px rgba(34,211,238,0.55)'
                                    : '0 1px 6px rgba(0,0,0,0.9)',
                                  letterSpacing: '0.02em',
                                }}
                              >
                                {story.title}
                              </h2>
                            </div>
                          )}
                        </div>
                      </div>
                      </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pagination dots */}
        {total > 1 && (
          <div dir="ltr" className="mt-6 flex items-center gap-2.5 z-20">
            {stories.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={s.title}
                onClick={() => setActiveIndex(idx)}
                data-no-click-sfx="true"
                className={`rounded-full transition-all duration-300 ${
                  idx === activeIndex
                    ? 'w-3 h-3 bg-transparent ring-2 ring-[#22d3ee] shadow-[0_0_12px_#22d3ee]'
                    : 'w-2 h-2 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        )}
      </main>

      <footer
        dir="ltr"
        data-testid="version-footer"
        className="pointer-events-none fixed bottom-4 left-14 z-20 select-none text-[11px] font-hud font-medium tracking-wider text-white/30 whitespace-pre"
      >
        ClickFight 2.0  Beekrav©
      </footer>
    </div>
  );
}
