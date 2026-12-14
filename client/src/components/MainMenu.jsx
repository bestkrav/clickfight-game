import React, { useState, useEffect, useCallback } from 'react';
import { Maximize2, X } from 'lucide-react';
import { AnimatedChevrons } from './SplashLoading.jsx';
import { isVideoAsset } from './BrandingMedia.jsx';
import { sfx } from '../soundEffects.js';
import { getCustomImageTheme } from '../customThemes.js';

export function ShatterGlowingX({
  idSuffix = 'l',
  sizeClass = 'w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16',
  delay = '0s',
  opacityClass = 'opacity-100',
}) {
  const gradId = `xShatterGrad-${idSuffix}`;
  const delayStyle = { animationDelay: delay };

  return (
    <svg
      viewBox="0 0 80 80"
      className={`${sizeClass} ${opacityClass} animate-x-shatter-core overflow-visible`}
      style={delayStyle}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a5f3fc" />
          <stop offset="52%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>

      {/* 4 Shatterable Neon Arms that break apart radially & redraw digitally */}
      <g className="x-arm-tl" style={delayStyle}>
        <path
          d="M27.5 16.5 L40 29 L29 40 L16.5 27.5 C14.4 25.4 14.4 22 16.5 19.9 L19.9 16.5 C22 14.4 25.4 14.4 27.5 16.5 Z"
          fill="rgba(34, 211, 238, 0.22)"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
          strokeLinejoin="round"
          className="x-arm-stroke"
          style={delayStyle}
        />
      </g>

      <g className="x-arm-tr" style={delayStyle}>
        <path
          d="M52.5 16.5 C54.6 14.4 58 14.4 60.1 16.5 L63.5 19.9 C65.6 22 65.6 25.4 63.5 27.5 L51 40 L40 29 Z"
          fill="rgba(192, 132, 252, 0.22)"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
          strokeLinejoin="round"
          className="x-arm-stroke"
          style={delayStyle}
        />
      </g>

      <g className="x-arm-br" style={delayStyle}>
        <path
          d="M51 40 L63.5 52.5 C65.6 54.6 65.6 58 63.5 60.1 L60.1 63.5 C58 65.6 54.6 65.6 52.5 63.5 L40 51 Z"
          fill="rgba(34, 211, 238, 0.22)"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
          strokeLinejoin="round"
          className="x-arm-stroke"
          style={delayStyle}
        />
      </g>

      <g className="x-arm-bl" style={delayStyle}>
        <path
          d="M29 40 L40 51 L27.5 63.5 C25.4 65.6 22 65.6 19.9 63.5 L16.5 60.1 C14.4 58 14.4 54.6 16.5 52.5 Z"
          fill="rgba(192, 132, 252, 0.22)"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
          strokeLinejoin="round"
          className="x-arm-stroke"
          style={delayStyle}
        />
      </g>
    </svg>
  );
}

function CrispGearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-6 h-6 sm:w-7 sm:h-7 transition-transform duration-500 ease-out group-hover:rotate-90"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

const INFO_MODALS = {
  guide: {
    title: 'הדרכה',
    items: [
      'בחרו סיפור מתפריט הסיפורים כדי להקרין את הפרולוג ולפתוח את לובי ההתחברות.',
      'הקהל מחייג למספר המופיע על המסך ומשובץ אוטומטית באיזון מושלם בין קבוצת פייט (ימין) לקבוצת קליק (שמאל).',
      'במהלך המשחק על המסך המפוצל, כאשר טיימר ההצבעה מופיע — הקהל מקיש 1 או 2 בטלפון בזמן אמת כדי לקבוע את מהלך העלילה.',
      'הקבוצה הראשונה שתגיע לסוף המסלול תכבוש את המסך כולו ותוכרז כמנצחת!',
    ],
  },
  about: {
    title: 'אודות',
    items: [
      'קליקפייט (ClickFight) היא חוויית במה אינטראקטיבית חיה על מסך מפוצל, המיועדת לאולמות, אירועים והקרנות קהל.',
      'המערכת משלבת הקרנת וידאו מהירה באיכות גבוהה עם הצבעה טלפונית חיה בזמן אמת.',
      'שתי קבוצות מתחרות במקביל במסלולים מסתעפים, כשכל החלטה משנה את הקצב ואת הדרך אל הניצחון.',
    ],
  },
  credits: {
    title: 'קרדיטים',
    items: [
      'הפקה ויוצרים: JKS GAMING',
      'פיתוח ועיצוב מערכת: Beekrav©',
      'גרסה: ClickFight 2.0',
      'אתר רשמי: CLICKFIGHT-GAME.ONRENDER.COM',
    ],
  },
};

const SCATTERED_X_MARKS = [
  { id: 'bg1', pos: 'top-[22%] left-[9%]', size: 'w-7 h-7', delay: '0.7s', opacity: 'opacity-40' },
  { id: 'bg2', pos: 'bottom-[21%] left-[12%]', size: 'w-8 h-8', delay: '1.6s', opacity: 'opacity-35' },
  { id: 'bg3', pos: 'top-[24%] right-[11%]', size: 'w-7 h-7', delay: '2.2s', opacity: 'opacity-40' },
  { id: 'bg4', pos: 'bottom-[23%] right-[13%]', size: 'w-8 h-8', delay: '1.1s', opacity: 'opacity-35' },
  { id: 'bg5', pos: 'top-[19%] left-[42%]', size: 'w-5 h-5', delay: '2.8s', opacity: 'opacity-25' },
];

export default function MainMenu({
  settings,
  onOpenStories,
  onOpenAdmin,
  onToggleFullscreen,
}) {
  const [activeModal, setActiveModal] = useState(null); // null | 'guide' | 'about' | 'credits'

  const openInfoModal = useCallback((modalKey) => {
    sfx.modalOpen();
    setActiveModal(modalKey);
  }, []);

  const closeInfoModal = useCallback(() => {
    sfx.modalClose();
    setActiveModal(null);
  }, []);

  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') closeInfoModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, closeInfoModal]);

  const customBg = settings?.customBackgroundUrl;
  const customLogo = settings?.customLogoUrl;
  const customTheme = getCustomImageTheme(settings?.themeId);
  const isArcade = settings?.themeId === 'theme2';
  const isGlass3D = settings?.themeId === '3d-glass';

  if (customTheme?.isNativeLayered) {
    const v2ModalImg =
      activeModal === 'about'
        ? customTheme.assets.modalAbout
        : activeModal === 'guide'
        ? customTheme.assets.modalGuide
        : activeModal === 'credits'
        ? customTheme.assets.modalCredits
        : null;

    return (
      <div
        data-testid="screen-main-menu"
        data-custom-theme={customTheme.id}
        className="relative w-full h-screen overflow-hidden select-none bg-[#050812] flex flex-col justify-between"
      >
        {/* Arena Background from Theme Assets */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={customTheme.assets.arenaBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover scale-[1.03] animate-custom-bg-breathe"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(8,14,28,0.22) 0%, rgba(4,7,16,0.78) 100%)',
            }}
          />
        </div>

        {/* Classic-Style Clean Top Bar: Left Subtle Gear + Fullscreen, Right Text Nav */}
        <header className="relative z-20 flex items-center justify-between px-7 sm:px-12 pt-7 sm:pt-9">
          <div dir="ltr" className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenAdmin}
              onMouseEnter={() => sfx.hover()}
              data-no-click-sfx="true"
              aria-label="הגדרות"
              title="הגדרות"
              data-testid="home-admin-btn"
              className="group text-white/60 hover:text-[#22d3ee] transition-colors cursor-pointer focus:outline-none"
            >
              <CrispGearIcon />
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                onMouseEnter={() => sfx.hover()}
                aria-label="מסך מלא"
                title="מסך מלא (F)"
                className="text-white/60 hover:text-[#22d3ee] transition-colors cursor-pointer focus:outline-none"
              >
                <Maximize2 className="w-6 h-6" strokeWidth={1.7} />
              </button>
            )}
          </div>

          <nav dir="rtl" className="flex items-center gap-6 sm:gap-10">
            {[
              { key: 'stories', label: 'סיפורים', testId: 'menu-stories-btn', onClick: onOpenStories },
              { key: 'guide', label: 'הדרכה', testId: 'menu-guide-btn', onClick: () => openInfoModal('guide') },
              { key: 'about', label: 'אודות', testId: 'menu-about-btn', onClick: () => openInfoModal('about') },
              { key: 'credits', label: 'קרדיטים', testId: 'menu-credits-btn', onClick: () => openInfoModal('credits') },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                onMouseEnter={() => sfx.hover()}
                data-no-click-sfx="true"
                data-testid={item.testId}
                className="group relative font-display font-bold text-base sm:text-lg md:text-xl text-white/85 hover:text-white tracking-wider transition-all duration-200 cursor-pointer focus:outline-none"
                style={{ textShadow: '0 2px 12px rgba(0,0,0,0.9)' }}
              >
                <span>{item.label}</span>
                <span className="block h-[2px] w-0 group-hover:w-full bg-gradient-to-r from-[#22d3ee] to-[#f43f5e] transition-all duration-300 mt-1 shadow-[0_0_10px_#22d3ee]" />
              </button>
            ))}
          </nav>
        </header>

        {/* Center Hero: Animated Standalone Logo (Click to Enter Stories) */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-6">
          <button
            type="button"
            onClick={onOpenStories}
            onMouseEnter={() => sfx.hover()}
            data-no-click-sfx="true"
            aria-label="התחל משחק — בחר סיפור"
            className="native-contour-btn cursor-pointer focus:outline-none flex items-center justify-center"
          >
            <img
              src={customLogo && !isVideoAsset(customLogo) ? customLogo : customTheme.assets.logoOnly}
              alt="FIGHT CLICK"
              draggable={false}
              className="w-[min(74vw,620px)] sm:w-[min(56vw,700px)] h-auto object-contain animate-custom-logo-float"
            />
          </button>
        </main>

        {/* Classic-Style Minimal Footer Accents */}
        <footer
          dir="ltr"
          className="relative z-20 flex items-center justify-between px-7 sm:px-12 pb-6 sm:pb-8 text-xs sm:text-sm font-hud tracking-[0.22em] text-white/60"
        >
          <span>JKS GAMING</span>
          <AnimatedChevrons color="#22d3ee" />
          <span>CLICKFIGHT-GAME.ONRENDER.COM</span>
        </footer>

        {/* Decomposed Transparent Info Modals (Guide / About / Credits) — Icon-Aligned */}
        {activeModal && INFO_MODALS[activeModal] && v2ModalImg && (
          <div
            onClick={closeInfoModal}
            className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 animate-fade-in"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl aspect-[1817/1159] animate-custom-badge-in"
            >
              <img
                src={v2ModalImg}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_24px_60px_rgba(0,0,0,0.92)]"
              />
              {/* Close X Hitbox directly on artwork X */}
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  closeInfoModal();
                }}
                onMouseEnter={() => sfx.hover()}
                data-no-click-sfx="true"
                aria-label="סגור"
                className="native-contour-btn absolute z-20 cursor-pointer focus:outline-none"
                style={{
                  left: customTheme.modalSlots.closeBtn.left,
                  top: customTheme.modalSlots.closeBtn.top,
                  width: customTheme.modalSlots.closeBtn.width,
                  height: customTheme.modalSlots.closeBtn.height,
                }}
              >
                <span className="sr-only">סגור</span>
              </button>

              {/* Modal Header */}
              <div
                className="pointer-events-none absolute z-10 flex items-center justify-center px-3 text-center"
                style={{
                  left: customTheme.modalSlots.headerSlot.left,
                  top: customTheme.modalSlots.headerSlot.top,
                  width: customTheme.modalSlots.headerSlot.width,
                  height: customTheme.modalSlots.headerSlot.height,
                }}
              >
                <h2
                  className="font-display font-black text-white truncate"
                  style={{
                    fontSize: 'clamp(1.1rem, 2.5vw, 2rem)',
                    textShadow: '0 2px 12px rgba(0,0,0,0.96), 0 0 20px #22d3ee',
                  }}
                >
                  {INFO_MODALS[activeModal].title}
                </h2>
              </div>

              {activeModal === 'about' && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    {
                      top: '22.8%',
                      title: 'חוויית במה אינטראקטיבית חיה',
                      desc: 'שתי קבוצות מתחרות זו בזו על המסך הגדול בזמן אמת — כל בחירה משנה את העלילה.',
                    },
                    {
                      top: '45.5%',
                      title: 'חיבור טלפוני מיידי לקהל',
                      desc: 'המשתתפים מחייגים מהנייד, משויכים אוטומטית ומאוזנים בין קבוצת קליק לפייט.',
                    },
                    {
                      top: '68.0%',
                      title: 'עלילות מסתעפות ודרמטיות',
                      desc: 'עשרות סצנות, דרכים קצרות וארוכות ומסלולי הפתעה עד לניצחון הסופי.',
                    },
                  ].map((row, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex flex-col justify-center px-4 sm:px-6 text-right"
                      style={{ left: '6.5%', top: row.top, width: '67.5%', height: '18.5%' }}
                    >
                      <div
                        className="font-display font-black text-[#a5f3fc] leading-tight"
                        style={{ fontSize: 'clamp(0.85rem, 1.75vw, 1.35rem)', textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
                      >
                        {row.title}
                      </div>
                      <div
                        className="font-hebrew font-semibold text-white/90 leading-snug mt-0.5"
                        style={{ fontSize: 'clamp(0.68rem, 1.25vw, 0.98rem)' }}
                      >
                        {row.desc}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeModal === 'guide' && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    { left: '8.5%', top: '44.5%', text: '1. חייגו למספר הטלפון שעל המסך' },
                    { left: '51.8%', top: '44.5%', text: '2. שיוך אוטומטי לקליק או לפייט' },
                    { left: '8.5%', top: '79.2%', text: '3. הקישו 1 או 2 בנייד בכל שאלה' },
                    { left: '51.8%', top: '79.2%', text: '4. הרוב מכריע — הראשונים מנצחים!' },
                  ].map((card, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex items-center justify-center px-3 text-center"
                      style={{ left: card.left, top: card.top, width: '39.6%', height: '8.2%' }}
                    >
                      <span
                        className="font-display font-black text-white truncate"
                        style={{ fontSize: 'clamp(0.68rem, 1.35vw, 1.05rem)', textShadow: '0 2px 8px rgba(0,0,0,0.96)' }}
                      >
                        {card.text}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeModal === 'credits' && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    { left: '8.2%', top: '38.8%', role: 'הפקה ובימוי סיפורים', name: 'צוות התוכן של ClickFight' },
                    { left: '52.0%', top: '38.8%', role: 'פיתוח ומנוע המשחק', name: 'JKS GAMING • ClickFight Engine' },
                    { left: '8.2%', top: '73.5%', role: 'עיצוב גרפי ואנימציה', name: 'סטודיו עיצוב ClickFight' },
                    { left: '52.0%', top: '73.5%', role: 'סאונד, קריינות ומוזיקה', name: 'אולפן סאונד אינטראקטיבי' },
                  ].map((card, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex flex-col items-center justify-center px-3 text-center gap-0.5"
                      style={{ left: card.left, top: card.top, width: '39.8%', height: '14.5%' }}
                    >
                      <span
                        className="font-display font-black text-[#a5f3fc] leading-none"
                        style={{ fontSize: 'clamp(0.68rem, 1.25vw, 0.98rem)', textShadow: '0 1px 6px rgba(0,0,0,0.95)' }}
                      >
                        {card.role}
                      </span>
                      <span
                        className="font-hebrew font-bold text-white/95 leading-tight"
                        style={{ fontSize: 'clamp(0.66rem, 1.2vw, 0.94rem)' }}
                      >
                        {card.name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (customTheme) {
    const slots = customTheme.homeSlots;

    return (
      <div
        data-testid="screen-main-menu"
        data-custom-theme={customTheme.id}
        className="relative w-full h-screen overflow-hidden select-none bg-[#05060e] flex items-center justify-center"
      >
        {/* Full-bleed blurred ambient backdrop so non-16:9 screens fill seamlessly */}
        <img
          src={customTheme.assets.arenaBg || customTheme.assets.home}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover blur-md scale-105 opacity-55"
        />

        {/* Responsive 16:9 Stage locked 1:1 to artwork coordinates */}
        <div className="relative w-full h-full max-w-full max-h-full aspect-video mx-auto overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.9)]">
          <img
            src={customTheme.assets.home}
            alt={customTheme.name}
            className="pointer-events-none w-full h-full object-fill animate-custom-bg-breathe"
          />

          {/* Illuminated Title Overlay inside Shield Slot */}
          <div
            className="pointer-events-none absolute z-10 flex items-center justify-center text-center"
            style={{
              left: slots.title.left,
              top: slots.title.top,
              width: slots.title.width,
              height: slots.title.height,
            }}
          >
            {customLogo && !isVideoAsset(customLogo) ? (
              <img
                src={customLogo}
                alt="פייט קליק"
                className="max-w-[90%] max-h-[85%] object-contain drop-shadow-[0_0_24px_rgba(34,211,238,0.8)] animate-pulse"
              />
            ) : customTheme.assets.logoOnly ? (
              <img
                src={customTheme.assets.logoOnly}
                alt="FIGHT CLICK"
                className="max-w-[96%] max-h-[92%] object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)] animate-custom-logo-float"
              />
            ) : (
              <span
                className="font-display font-black text-3xl sm:text-4xl md:text-5xl text-white tracking-wider animate-pulse"
                style={{
                  textShadow: `0 4px 16px rgba(0,0,0,0.98), 0 0 24px ${customTheme.primary}, 0 0 42px ${customTheme.secondary}`,
                }}
              >
                פייט קליק
              </span>
            )}
          </div>

          {/* Layered Top Shield Emblem */}
          {slots.emblem && customTheme.assets.homeEmblem && (
            <img
              src={customTheme.assets.homeEmblem}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute z-[5] object-fill animate-custom-bg-breathe drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
              style={{
                left: slots.emblem.left,
                top: slots.emblem.top,
                width: slots.emblem.width,
                height: slots.emblem.height,
              }}
            />
          )}

          {/* Flanking / Top-Right Theme Banners & Pill Buttons */}
          {(customTheme.homeBanners || []).map((b, bIdx) => {
            const onBannerClick =
              b.action === 'stories'
                ? onOpenStories
                : b.action === 'admin'
                ? onOpenAdmin
                : b.action === 'fullscreen'
                ? onToggleFullscreen
                : undefined;
            return (
              <button
                key={b.key}
                type="button"
                onClick={onBannerClick}
                onMouseEnter={() => onBannerClick && sfx.hover()}
                data-no-click-sfx="true"
                className="custom-layer-btn animate-custom-slot-in absolute z-20 flex items-center justify-center px-2 cursor-pointer focus:outline-none rounded-lg"
                style={{
                  left: b.left,
                  top: b.top,
                  width: b.width,
                  height: b.height,
                  animationDelay: `${0.04 * (bIdx + 1)}s`,
                }}
              >
                <span
                  className="font-display font-black tracking-wider leading-none truncate"
                  style={{
                    color: b.color || '#ffffff',
                    fontSize: b.key.startsWith('pill-')
                      ? 'clamp(0.7rem, 1.35vw, 1.05rem)'
                      : 'clamp(1.05rem, 2.2vw, 1.9rem)',
                    textShadow: `0 2px 8px rgba(0,0,0,0.96), 0 0 16px ${b.color || customTheme.primary}`,
                  }}
                >
                  {b.text}
                </span>
              </button>
            );
          })}

          {/* Extracted Layered Interactive Artwork Buttons */}
          {[
            { slot: slots.play, key: 'play', handler: onOpenStories, testId: 'menu-stories-btn', delay: 0.05 },
            { slot: slots.stories, key: 'stories', handler: onOpenStories, testId: 'menu-stories-tile-btn', delay: 0.12 },
            { slot: slots.admin, key: 'admin', handler: onOpenAdmin, testId: 'home-admin-btn', delay: 0.18 },
            { slot: slots.guide, key: 'guide', handler: () => openInfoModal('guide'), testId: 'menu-guide-btn', delay: 0.24 },
            { slot: slots.about, key: 'about', handler: () => openInfoModal('about'), testId: 'menu-about-btn', delay: 0.30 },
            { slot: slots.credits, key: 'credits', handler: () => openInfoModal('credits'), testId: 'menu-credits-btn', delay: 0.36 },
          ].map(({ slot, key, handler, testId, delay }) => {
            if (!slot) return null;
            const layerSrc = slot.layerKey ? customTheme.assets[slot.layerKey] : null;
            return (
              <button
                key={key}
                type="button"
                onClick={handler}
                onMouseEnter={() => sfx.hover()}
                data-no-click-sfx="true"
                data-testid={testId}
                aria-label={slot.label}
                className="custom-layer-btn animate-custom-slot-in absolute z-20 rounded-xl flex items-center justify-center focus:outline-none cursor-pointer"
                style={{
                  left: slot.left,
                  top: slot.top,
                  width: slot.width,
                  height: slot.height,
                  animationDelay: `${delay}s`,
                }}
              >
                {layerSrc && (
                  <img
                    src={layerSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-fill"
                  />
                )}
                {slot.labelBox ? (
                  <span
                    className={`pointer-events-none absolute z-10 flex items-center justify-center font-display font-black tracking-wide leading-tight ${
                      slot.labelBox.dark ? 'text-[#08070E]' : 'text-white'
                    }`}
                    style={{
                      left: slot.labelBox.left,
                      top: slot.labelBox.top,
                      width: slot.labelBox.width,
                      height: slot.labelBox.height,
                      fontSize: 'clamp(0.8rem, 1.55vw, 1.25rem)',
                      textShadow: slot.labelBox.dark ? 'none' : '0 2px 8px rgba(0,0,0,0.95)',
                    }}
                  >
                    {slot.label}
                  </span>
                ) : (
                  <span
                    className={`pointer-events-none relative z-10 font-display font-black tracking-wider text-white ${
                      slot.bottomText ? 'self-end pb-[8%]' : ''
                    }`}
                    style={{
                      paddingLeft: slot.padLeft || '0',
                      fontSize: slot.primary
                        ? 'clamp(1.2rem, 2.7vw, 2.25rem)'
                        : 'clamp(0.88rem, 1.65vw, 1.35rem)',
                      textShadow: `0 2px 10px rgba(0,0,0,0.98), 0 0 18px ${
                        slot.primary ? customTheme.accent : customTheme.primary
                      }`,
                    }}
                  >
                    {slot.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Fullscreen quick toggle corner */}
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label="מסך מלא"
            className="fixed top-4 left-4 z-30 p-2.5 rounded-xl bg-black/50 hover:bg-black/80 ring-1 ring-white/20 text-white/75 hover:text-white transition-all"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}

        {/* Extracted Transparent Modal Frame Overlay for Guide / About / Credits */}
        {activeModal && INFO_MODALS[activeModal] && (() => {
          const v2ModalImg =
            customTheme.hasLayeredV2 &&
            (activeModal === 'about'
              ? customTheme.assets.modalAbout
              : activeModal === 'guide'
              ? customTheme.assets.modalGuide
              : activeModal === 'credits'
              ? customTheme.assets.modalCredits
              : null);
          const modalSrc = v2ModalImg || customTheme.assets.modalFrame;

          return (
          <div
            onClick={closeInfoModal}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 animate-fade-in"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl aspect-[1817/1159] animate-custom-badge-in"
            >
              <img
                src={modalSrc}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_24px_60px_rgba(0,0,0,0.92)]"
              />
              {/* Close X Hitbox Positioned Directly Over Artwork 'X' */}
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  closeInfoModal();
                }}
                onMouseEnter={() => sfx.hover()}
                data-no-click-sfx="true"
                aria-label="סגור"
                className="custom-layer-btn absolute z-20 rounded-xl flex items-center justify-center cursor-pointer focus:outline-none"
                style={{
                  left: customTheme.modalSlots?.closeBtn?.left || '88%',
                  top: customTheme.modalSlots?.closeBtn?.top || '2%',
                  width: customTheme.modalSlots?.closeBtn?.width || '10%',
                  height: customTheme.modalSlots?.closeBtn?.height || '11%',
                }}
              >
                <span className="sr-only">סגור</span>
              </button>

              {/* Modal Header Aligned Inside Frame Title Bar */}
              <div
                className="pointer-events-none absolute z-10 flex items-center justify-center px-3 text-center"
                style={{
                  left: customTheme.modalSlots?.headerSlot?.left || '18%',
                  top: customTheme.modalSlots?.headerSlot?.top || '2.5%',
                  width: customTheme.modalSlots?.headerSlot?.width || '64%',
                  height: customTheme.modalSlots?.headerSlot?.height || '10.5%',
                }}
              >
                <h2
                  className="font-display font-black text-white truncate"
                  style={{
                    fontSize: 'clamp(1.1rem, 2.5vw, 2rem)',
                    textShadow: `0 2px 12px rgba(0,0,0,0.96), 0 0 20px ${customTheme.primary}`,
                  }}
                >
                  {INFO_MODALS[activeModal].title}
                </h2>
              </div>

              {/* Icon-Aligned Content Layout for Decomposed V2 Modals */}
              {v2ModalImg && activeModal === 'about' ? (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    {
                      top: '22.8%',
                      title: 'חוויית במה אינטראקטיבית חיה',
                      desc: 'שתי קבוצות מתחרות זו בזו על המסך הגדול בזמן אמת — כל בחירה משנה את העלילה.',
                    },
                    {
                      top: '45.5%',
                      title: 'חיבור טלפוני מיידי לקהל',
                      desc: 'המשתתפים מחייגים מהנייד, משויכים אוטומטית ומאוזנים בין קבוצת קליק לפייט.',
                    },
                    {
                      top: '68.0%',
                      title: 'עלילות מסתעפות ודרמטיות',
                      desc: 'עשרות סצנות, דרכים קצרות וארוכות ומסלולי הפתעה עד לניצחון הסופי.',
                    },
                  ].map((row, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex flex-col justify-center px-4 sm:px-6 text-right"
                      style={{ left: '6.5%', top: row.top, width: '67.5%', height: '18.5%' }}
                    >
                      <div
                        className="font-display font-black text-[#a5f3fc] leading-tight"
                        style={{ fontSize: 'clamp(0.85rem, 1.75vw, 1.35rem)', textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
                      >
                        {row.title}
                      </div>
                      <div
                        className="font-hebrew font-semibold text-white/90 leading-snug mt-0.5"
                        style={{ fontSize: 'clamp(0.68rem, 1.25vw, 0.98rem)' }}
                      >
                        {row.desc}
                      </div>
                    </div>
                  ))}
                </div>
              ) : v2ModalImg && activeModal === 'guide' ? (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    { left: '8.5%', top: '44.5%', text: '1. חייגו למספר הטלפון שעל המסך' },
                    { left: '51.8%', top: '44.5%', text: '2. שיוך אוטומטי לקליק או לפייט' },
                    { left: '8.5%', top: '79.2%', text: '3. הקישו 1 או 2 בנייד בכל שאלה' },
                    { left: '51.8%', top: '79.2%', text: '4. הרוב מכריע — הראשונים מנצחים!' },
                  ].map((card, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex items-center justify-center px-3 text-center"
                      style={{ left: card.left, top: card.top, width: '39.6%', height: '8.2%' }}
                    >
                      <span
                        className="font-display font-black text-white truncate"
                        style={{ fontSize: 'clamp(0.68rem, 1.35vw, 1.05rem)', textShadow: '0 2px 8px rgba(0,0,0,0.96)' }}
                      >
                        {card.text}
                      </span>
                    </div>
                  ))}
                </div>
              ) : v2ModalImg && activeModal === 'credits' ? (
                <div className="pointer-events-none absolute inset-0 z-10">
                  {[
                    { left: '8.2%', top: '38.8%', role: 'הפקה ובימוי סיפורים', name: 'צוות התוכן של ClickFight' },
                    { left: '52.0%', top: '38.8%', role: 'פיתוח ומנוע המשחק', name: 'JKS GAMING • ClickFight Engine' },
                    { left: '8.2%', top: '73.5%', role: 'עיצוב גרפי ואנימציה', name: 'סטודיו עיצוב ClickFight' },
                    { left: '52.0%', top: '73.5%', role: 'סאונד, קריינות ומוזיקה', name: 'אולפן סאונד אינטראקטיבי' },
                  ].map((card, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className="absolute flex flex-col items-center justify-center px-3 text-center gap-0.5"
                      style={{ left: card.left, top: card.top, width: '39.8%', height: '14.5%' }}
                    >
                      <span
                        className="font-display font-black text-[#a5f3fc] leading-none"
                        style={{ fontSize: 'clamp(0.68rem, 1.25vw, 0.98rem)', textShadow: '0 1px 6px rgba(0,0,0,0.95)' }}
                      >
                        {card.role}
                      </span>
                      <span
                        className="font-hebrew font-bold text-white/95 leading-tight"
                        style={{ fontSize: 'clamp(0.66rem, 1.2vw, 0.94rem)' }}
                      >
                        {card.name}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                /* Fallback Modal Body Aligned Inside Frame Console Area */
                <div
                  className="absolute z-10 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
                  style={{
                    left: customTheme.modalSlots?.bodySlot?.left || '6%',
                    top: customTheme.modalSlots?.bodySlot?.top || '17%',
                    width: customTheme.modalSlots?.bodySlot?.width || '88%',
                    height: customTheme.modalSlots?.bodySlot?.height || '75%',
                  }}
                >
                  <ul className="w-full space-y-3 sm:space-y-4 text-sm sm:text-lg text-white/95 font-hebrew font-semibold leading-relaxed bg-[#060916]/72 rounded-2xl p-5 sm:p-7 ring-1 ring-white/15 backdrop-blur-sm">
                    {INFO_MODALS[activeModal].items.map((line, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span
                          className="mt-2 w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: customTheme.accent, boxShadow: `0 0 10px ${customTheme.accent}` }}
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
          );
        })()}
      </div>
    );
  }

  if (isGlass3D) {
    return (
      <div
        data-testid="screen-main-menu"
        className="relative w-full min-h-screen overflow-hidden select-none glass3d-stage-bg flex flex-col justify-between"
      >
        {/* Optional Custom Background */}
        {customBg && (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            {isVideoAsset(customBg) ? (
              <video key={customBg} src={customBg} autoPlay loop muted playsInline className="w-full h-full object-cover opacity-45" />
            ) : (
              <img src={customBg} alt="רקע" className="w-full h-full object-cover opacity-45" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#05060d]/75 via-[#0b0f22]/65 to-[#05060d]/92" />
          </div>
        )}

        {/* 3D Perspective Floor Grid + Floating Geometric Frosted Glass Depth Prisms */}
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" style={{ perspective: '1000px' }}>
          <div className="absolute inset-x-[-20%] bottom-[-12%] h-[46vh] glass3d-floor-grid opacity-55" />

          {/* Floating 3D Glass Prism Left */}
          <div
            className="animate-glass3d-float-a absolute top-[20%] left-[8%] w-28 h-28 sm:w-36 sm:h-36 rounded-3xl glass3d-panel opacity-65 hidden md:block"
            style={{
              boxShadow: '0 24px 55px rgba(0,0,0,0.65), 0 0 38px rgba(34,211,238,0.22), inset 0 1px 0 rgba(255,255,255,0.4)',
            }}
          />
          {/* Floating 3D Glass Ring Right */}
          <div
            className="animate-glass3d-float-b absolute bottom-[22%] right-[9%] w-32 h-32 sm:w-44 sm:h-44 rounded-full border-2 border-[#a855f7]/45 bg-gradient-to-br from-[#a855f7]/15 to-[#22d3ee]/10 backdrop-blur-xl opacity-65 hidden md:block"
            style={{
              boxShadow: '0 24px 55px rgba(0,0,0,0.65), 0 0 42px rgba(168,85,247,0.28), inset 0 1px 0 rgba(255,255,255,0.35)',
            }}
          />
          {/* Floating Gold Accent Shard Top-Right */}
          <div
            className="animate-glass3d-float-a absolute top-[18%] right-[16%] w-14 h-14 rounded-2xl border border-[#facc15]/40 bg-[#facc15]/10 backdrop-blur-lg opacity-55 hidden lg:block"
            style={{ animationDelay: '1.8s' }}
          />
        </div>

        {/* TOP GLASS TELEMETRY BAR */}
        <header className="relative z-20 flex items-center justify-between px-6 sm:px-10 pt-6">
          <div dir="ltr" className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenAdmin}
              data-no-click-sfx="true"
              aria-label="הגדרות"
              data-testid="home-admin-btn"
              className="group glass3d-btn rounded-2xl px-4 py-2.5 text-white/85 hover:text-white flex items-center gap-2"
            >
              <CrispGearIcon />
              <span className="hidden sm:inline text-sm font-bold">הגדרות</span>
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="מסך מלא"
                className="glass3d-btn rounded-2xl p-2.5 text-white/80 hover:text-[#67e8f9]"
              >
                <Maximize2 className="w-5 h-5" strokeWidth={1.9} />
              </button>
            )}
          </div>

          <nav dir="rtl" className="flex items-center gap-2 sm:gap-3">
            {[
              { key: 'guide', label: 'הדרכה' },
              { key: 'about', label: 'אודות' },
              { key: 'credits', label: 'קרדיטים' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => openInfoModal(item.key)}
                data-no-click-sfx="true"
                className="glass3d-btn rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white/85 hover:text-white"
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>

        {/* CENTER DIMENSIONAL HERO STAGE */}
        <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-6 py-8 text-center">
          <div className="relative flex flex-col items-center gap-7">
            {/* Soft Volumetric Halo Behind Logo */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-12 rounded-full blur-[90px] opacity-60"
              style={{
                background:
                  'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(168,85,247,0.34) 55%, transparent 78%)',
              }}
            />

            <div className="relative">
              {customLogo ? (
                isVideoAsset(customLogo) ? (
                  <video src={customLogo} autoPlay loop muted playsInline className="max-h-52 sm:max-h-64 object-contain" />
                ) : (
                  <img
                    src={customLogo}
                    alt="פייט קליק"
                    className="max-h-52 sm:max-h-64 object-contain drop-shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
                  />
                )
              ) : (
                <div className="relative w-[min(66vw,430px)] sm:w-[460px]">
                  <img
                    src="/assets/title-logo.png"
                    alt="פייט קליק"
                    className="w-full h-auto object-contain animate-title-edge-glow drop-shadow-[0_22px_45px_rgba(0,0,0,0.9)]"
                  />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 title-led-mask" />
                </div>
              )}
            </div>

            {/* Primary 3D Frosted Glass CTA Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={onOpenStories}
                data-no-click-sfx="true"
                data-testid="menu-stories-btn"
                className="group glass3d-btn rounded-2xl px-12 sm:px-16 py-4 sm:py-5 border-[#22d3ee]/50 shadow-[0_20px_55px_rgba(0,0,0,0.75),0_0_36px_rgba(34,211,238,0.3)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-1/3 glass3d-specular-sweep"
                />
                <span className="relative z-10 glass3d-heading text-2xl sm:text-3xl text-white drop-shadow-[0_0_18px_rgba(103,232,249,0.7)]">
                  התחל משחק • סיפורים
                </span>
              </button>
            </div>
          </div>
        </main>

        {/* SUBTLE GLASS FOOTER */}
        <footer className="relative z-20 flex items-center justify-between px-6 sm:px-10 pb-5 text-xs font-semibold tracking-[0.18em] text-white/45">
          <span dir="ltr">JKS GAMING</span>
          <AnimatedChevrons color="#22d3ee" className="opacity-70" />
          <span dir="ltr">CLICKFIGHT 3D GLASS</span>
        </footer>

        {/* Glassmorphic Info Modals */}
        {activeModal && INFO_MODALS[activeModal] && (
          <div
            onClick={closeInfoModal}
            className="fixed inset-0 z-50 bg-[#04050c]/75 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="glass3d-panel rounded-3xl w-full max-w-xl p-7 sm:p-9"
            >
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/15">
                <h2 className="glass3d-heading text-2xl sm:text-3xl text-white">
                  {INFO_MODALS[activeModal].title}
                </h2>
                <button
                  type="button"
                  onClick={closeInfoModal}
                  data-no-click-sfx="true"
                  className="glass3d-btn rounded-xl p-2 text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ul className="space-y-3.5 text-sm sm:text-base text-white/85 leading-relaxed">
                {INFO_MODALS[activeModal].items.map((line, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="mt-2 w-2 h-2 rounded-full bg-[#22d3ee] shadow-[0_0_10px_#22d3ee] shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (isArcade) {
    return (
      <div
        data-testid="screen-main-menu"
        className="relative w-full min-h-screen overflow-hidden select-none arcade-arena-bg flex flex-col justify-between"
      >
        {/* Background Layer + Grid + Diagonal Speed Stripes */}
        {customBg ? (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            {isVideoAsset(customBg) ? (
              <video key={customBg} src={customBg} autoPlay loop muted playsInline className="w-full h-full object-cover opacity-55" />
            ) : (
              <img src={customBg} alt="רקע" className="w-full h-full object-cover opacity-55" />
            )}
            <div className="absolute inset-0 bg-gradient-to-br from-[#0b0a14]/80 via-[#16102b]/70 to-[#08070e]/90" />
          </div>
        ) : (
          <div className="pointer-events-none fixed inset-0 z-0 arena-bg-image opacity-30 mix-blend-luminosity" />
        )}
        <div className="pointer-events-none fixed inset-0 z-[1] arcade-grid-overlay opacity-70" />
        <div
          className="pointer-events-none fixed -top-32 -left-24 w-[52vw] h-[52vw] rounded-full blur-[120px] z-[1]"
          style={{ background: 'radial-gradient(circle, rgba(184,29,255,0.48) 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none fixed -bottom-32 -right-24 w-[50vw] h-[50vw] rounded-full blur-[120px] z-[1]"
          style={{ background: 'radial-gradient(circle, rgba(0,240,255,0.34) 0%, transparent 70%)' }}
        />

        {/* TOP HUD BAR: Settings/Fullscreen Left + Skewed Corner Brand Tag Right */}
        <header className="relative z-20 flex items-center justify-between px-6 sm:px-10 pt-5">
          <div dir="ltr" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenAdmin}
              data-no-click-sfx="true"
              aria-label="הגדרות"
              data-testid="home-admin-btn"
              className="group arcade-skew bg-[#08070e] hover:bg-white text-white hover:text-black border border-white/20 px-4 py-2.5 transition-all"
            >
              <span className="arcade-unskew flex items-center gap-2">
                <CrispGearIcon />
              </span>
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="מסך מלא"
                className="arcade-skew bg-[#08070e] hover:bg-[#ffe600] text-white hover:text-black border border-white/20 px-3.5 py-2.5 transition-all"
              >
                <span className="arcade-unskew block">
                  <Maximize2 className="w-5 h-5" strokeWidth={2.2} />
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="arcade-skew bg-[#08070e] border border-[#b81dff]/60 px-4 py-1.5 shadow-[0_0_18px_rgba(184,29,255,0.45)]">
              <span className="arcade-unskew block text-xs sm:text-sm font-black tracking-[0.18em] text-[#b2ff00] uppercase">
                LIVE ARENA • 2.0
              </span>
            </div>
          </div>
        </header>

        {/* CENTER HERO: Forward-Slanted Heavy 3D Arcade Emblem + Aggressive CTA Play */}
        <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-6 py-6 text-center">
          <div className="relative flex flex-col items-center">
            {/* Skewed Speed-Stripe Backing Strip */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-16 top-1/2 -translate-y-1/2 h-28 arcade-skew arcade-speed-stripes opacity-30"
            />
            <div className="relative mb-6">
              {customLogo ? (
                isVideoAsset(customLogo) ? (
                  <video src={customLogo} autoPlay loop muted playsInline className="max-h-48 sm:max-h-60 object-contain" />
                ) : (
                  <img src={customLogo} alt="פייט קליק" className="max-h-48 sm:max-h-60 object-contain drop-shadow-[0_0_32px_rgba(184,29,255,0.8)]" />
                )
              ) : (
                <div className="relative w-[min(64vw,430px)] sm:w-[460px] -skew-x-6">
                  <img
                    src="/assets/title-logo.png"
                    alt="פייט קליק"
                    className="w-full h-auto object-contain drop-shadow-[0_0_28px_rgba(184,29,255,0.9)] drop-shadow-[0_12px_28px_rgba(0,0,0,0.9)]"
                  />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 title-led-mask" />
                </div>
              )}
            </div>

            {/* Primary CTA Yellow Skewed Play Button (Asphalt PLAY style) */}
            <button
              type="button"
              onClick={onOpenStories}
              data-no-click-sfx="true"
              data-testid="menu-stories-btn"
              className="arcade-cta-yellow px-14 sm:px-20 py-4 sm:py-5 relative group"
            >
              <span className="absolute -top-2 -right-2 w-4 h-4 bg-[#b2ff00] text-black text-[10px] font-black flex items-center justify-center">
                !
              </span>
              <span className="arcade-unskew block text-2xl sm:text-3xl font-black italic tracking-wider">
                שחק עכשיו — סיפורים
              </span>
            </button>
          </div>
        </main>

        {/* BOTTOM ASPHALT-STYLE DOCK BAR (Pitch-Black Segments -> Solid White w/ Black Text on Hover/Active) */}
        <footer className="relative z-20 w-full bg-[#08070e]/95 border-t-2 border-white/15">
          <div className="max-w-7xl mx-auto flex flex-wrap items-stretch justify-between">
            {/* Corner Tag Left */}
            <div dir="ltr" className="hidden md:flex items-center px-5 border-r border-white/10 text-xs font-black tracking-[0.2em] text-white/55">
              JKS GAMING
            </div>

            {/* Dock Navigation Tabs */}
            <nav dir="rtl" className="flex-1 flex items-stretch justify-center">
              <button
                type="button"
                onClick={onOpenStories}
                data-no-click-sfx="true"
                data-active="true"
                className="arcade-dock-tab relative px-7 sm:px-10 py-4 sm:py-5 font-black text-base sm:text-lg tracking-wider"
              >
                <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 bg-[#b2ff00] text-black text-[10px] font-black flex items-center justify-center">
                  !
                </span>
                <span>סיפורים</span>
              </button>
              <button
                type="button"
                onClick={() => openInfoModal('guide')}
                data-no-click-sfx="true"
                className="arcade-dock-tab relative px-7 sm:px-10 py-4 sm:py-5 font-black text-base sm:text-lg tracking-wider"
              >
                <span>הדרכה</span>
              </button>
              <button
                type="button"
                onClick={() => openInfoModal('about')}
                data-no-click-sfx="true"
                className="arcade-dock-tab relative px-7 sm:px-10 py-4 sm:py-5 font-black text-base sm:text-lg tracking-wider"
              >
                <span>אודות</span>
              </button>
              <button
                type="button"
                onClick={() => openInfoModal('credits')}
                data-no-click-sfx="true"
                className="arcade-dock-tab relative px-7 sm:px-10 py-4 sm:py-5 font-black text-base sm:text-lg tracking-wider"
              >
                <span>קרדיטים</span>
              </button>
            </nav>

            {/* Corner Tag Right */}
            <div dir="ltr" className="hidden md:flex items-center px-5 border-l border-white/10 text-xs font-black tracking-[0.16em] text-[#00f0ff]">
              CLICKFIGHT 2.0
            </div>
          </div>
        </footer>

        {/* Info Modals (Guide / About / Credits) in Asphalt Kinetic Style */}
        {activeModal && INFO_MODALS[activeModal] && (
          <div
            onClick={closeInfoModal}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="arcade-chamfer w-full max-w-xl bg-[#0e0c1c] border-2 border-[#b81dff] p-7 sm:p-9 shadow-[0_0_50px_rgba(184,29,255,0.45)]"
            >
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/15">
                <div className="arcade-skew bg-[#ffe600] text-black px-5 py-1.5">
                  <h2 className="arcade-unskew text-xl sm:text-2xl font-black">
                    {INFO_MODALS[activeModal].title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeInfoModal}
                  data-no-click-sfx="true"
                  className="arcade-skew bg-white text-black hover:bg-[#ff007f] hover:text-white p-2 transition-colors"
                >
                  <X className="w-5 h-5 arcade-unskew" />
                </button>
              </div>
              <ul className="space-y-3 text-sm sm:text-base text-white/90 font-semibold leading-relaxed">
                {INFO_MODALS[activeModal].items.map((line, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="mt-1.5 w-2.5 h-2.5 bg-[#b2ff00] shrink-0 arcade-skew" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="screen-main-menu"
      className="relative w-full min-h-screen overflow-hidden select-none bg-[#130b33]"
    >
      {/* Background: /assets/bg-main.jpg (or custom Branding background if uploaded) */}
      {customBg ? (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#130b33]">
          {isVideoAsset(customBg) ? (
            <video
              key={customBg}
              src={customBg}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <img src={customBg} alt="רקע" className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-br from-[#2d0647]/65 via-[#1a0f44]/55 to-[#0f215c]/70" />
        </div>
      ) : (
        <div className="pointer-events-none fixed inset-0 z-0 arena-bg-image" />
      )}

      {/* Dynamic Subtle Changing Arena Spotlights */}
      <div className="pointer-events-none fixed inset-0 z-[2] overflow-hidden">
        <div
          className="absolute -top-24 -left-24 w-[48vw] h-[48vw] rounded-full blur-[110px] animate-ambient-a"
          style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.28) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-28 -right-24 w-[52vw] h-[52vw] rounded-full blur-[120px] animate-ambient-b"
          style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.34) 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[38vw] h-[24vw] rounded-full blur-[100px] animate-ambient-a"
          style={{
            background: 'radial-gradient(circle, rgba(232,121,249,0.16) 0%, transparent 72%)',
            animationDelay: '3s',
          }}
        />
      </div>

      {/* Moving LED Border Rails (Subtle Cyber Frame Lines) */}
      <div className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
        {/* Top LED Rail */}
        <div className="absolute top-[3.6%] left-[5%] right-[5%] h-[1px] bg-white/[0.08] overflow-hidden">
          <div className="w-1/4 h-full bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent shadow-[0_0_12px_#22d3ee] animate-led-h" />
        </div>
        {/* Bottom LED Rail */}
        <div className="absolute bottom-[3.6%] left-[5%] right-[5%] h-[1px] bg-white/[0.08] overflow-hidden">
          <div
            className="w-1/4 h-full bg-gradient-to-r from-transparent via-[#c084fc] to-transparent shadow-[0_0_12px_#c084fc] animate-led-h-rev"
            style={{ animationDelay: '1.4s' }}
          />
        </div>
        {/* Left Vertical LED Rail */}
        <div className="absolute left-[3.2%] top-[12%] bottom-[12%] w-[1px] bg-white/[0.07] overflow-hidden">
          <div className="w-full h-1/4 bg-gradient-to-b from-transparent via-[#22d3ee] to-transparent shadow-[0_0_12px_#22d3ee] animate-led-v" />
        </div>
        {/* Right Vertical LED Rail */}
        <div className="absolute right-[3.2%] top-[12%] bottom-[12%] w-[1px] bg-white/[0.07] overflow-hidden">
          <div
            className="w-full h-1/4 bg-gradient-to-b from-transparent via-[#c084fc] to-transparent shadow-[0_0_12px_#c084fc] animate-led-v"
            style={{ animationDelay: '2.1s' }}
          />
        </div>
      </div>

      {/* Scattered Background Shattering X Marks */}
      <div className="pointer-events-none fixed inset-0 z-[6] overflow-hidden">
        {SCATTERED_X_MARKS.map((m) => (
          <div key={m.id} className={`absolute ${m.pos}`}>
            <ShatterGlowingX
              idSuffix={m.id}
              sizeClass={m.size}
              delay={m.delay}
              opacityClass={m.opacity}
            />
          </div>
        ))}
      </div>

      {/* Additional Subtle Animated Directional Chevrons */}
      <div className="pointer-events-none fixed top-[22%] left-1/2 -translate-x-1/2 z-[7] opacity-40 hidden sm:flex items-center gap-6">
        <AnimatedChevrons direction="left" color="#67e8f9" className="scale-75" />
        <span className="w-16 h-[1px] bg-gradient-to-r from-[#22d3ee]/40 via-white/30 to-[#c084fc]/40" />
        <AnimatedChevrons direction="right" color="#d8b4fe" className="scale-75" />
      </div>

      <div className="pointer-events-none fixed bottom-[20%] left-[6.5%] z-[7] opacity-45 hidden md:block">
        <AnimatedChevrons direction="right" color="#22d3ee" className="scale-[0.8]" />
      </div>

      <div className="pointer-events-none fixed bottom-[20%] right-[6.5%] z-[7] opacity-45 hidden md:block">
        <AnimatedChevrons direction="left" color="#c084fc" className="scale-[0.8]" />
      </div>

      {/* Top-Left Settings Gear + Fullscreen Toggle (Matched Subtle/Faded Tone) */}
      <div className="fixed top-[7%] left-[6%] z-30 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenAdmin}
          data-no-click-sfx="true"
          aria-label="הגדרות"
          data-testid="open-admin-btn"
          className="group p-2 rounded-full text-white/40 hover:text-white/95 hover:drop-shadow-[0_0_12px_rgba(192,132,252,0.85)] transition-all"
        >
          <CrispGearIcon />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label="מסך מלא"
          title="מסך מלא (F)"
          className="p-2 rounded-full text-white/40 hover:text-white/95 hover:drop-shadow-[0_0_12px_rgba(34,211,238,0.85)] transition-all"
        >
          <Maximize2 className="w-5 h-5" strokeWidth={1.7} />
        </button>
      </div>

      {/* Top-Right Navigation */}
      <nav
        dir="rtl"
        aria-label="תפריט ראשי"
        className="fixed top-[8%] right-[5.5%] z-30 flex items-center gap-7 sm:gap-12 md:gap-16 lg:gap-20"
      >
        <button
          type="button"
          onClick={onOpenStories}
          data-no-click-sfx="true"
          data-testid="nav-stories"
          className="relative py-1 text-base sm:text-lg md:text-xl font-display font-bold text-white/95 hover:text-white tracking-wider transition-all hover:drop-shadow-[0_0_14px_rgba(34,211,238,0.9)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          סיפורים
        </button>

        <button
          type="button"
          onClick={() => openInfoModal('guide')}
          data-no-click-sfx="true"
          data-testid="nav-guide"
          className="relative py-1 text-base sm:text-lg md:text-xl font-display font-bold text-white/90 hover:text-white tracking-wider transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.9)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          הדרכה
        </button>

        <button
          type="button"
          onClick={() => openInfoModal('about')}
          data-no-click-sfx="true"
          data-testid="nav-about"
          className="relative py-1 text-base sm:text-lg md:text-xl font-display font-bold text-white/90 hover:text-white tracking-wider transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.9)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          אודות
        </button>

        <button
          type="button"
          onClick={() => openInfoModal('credits')}
          data-no-click-sfx="true"
          data-testid="nav-credits"
          className="relative py-1 text-base sm:text-lg md:text-xl font-display font-bold text-white/90 hover:text-white tracking-wider transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.9)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          קרדיטים
        </button>
      </nav>

      {/* Center Stage Composition: Perfectly Centered Logo + Symmetric Shattering Hero X Icons */}
      <main className="relative z-10 min-h-screen w-full flex items-center justify-center px-6">
        {/* Hero Floating Shattering X — Left */}
        <div
          data-testid="floating-x-left"
          className="pointer-events-none fixed left-[14%] sm:left-[16%] top-1/2 -translate-y-1/2 z-20"
        >
          <ShatterGlowingX idSuffix="heroL" delay="0s" />
        </div>

        {/* Dead-Center Title Logo (optically compensated for image margins + eager sync decode) */}
        <div
          onClick={onOpenStories}
          role="button"
          tabIndex={0}
          data-no-click-sfx="true"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpenStories();
          }}
          aria-label="פייט קליק — כניסה לסיפורים"
          className="group relative cursor-pointer flex items-center justify-center transition-transform duration-500 hover:scale-[1.03] focus:outline-none"
        >
          {customLogo ? (
            isVideoAsset(customLogo) ? (
              <video
                key={customLogo}
                src={customLogo}
                autoPlay
                loop
                muted
                playsInline
                data-testid="custom-brand-logo-video"
                className="w-[min(54vw,520px)] max-h-[44vh] object-contain"
              />
            ) : (
              <img
                src={customLogo}
                alt="פייט קליק"
                decoding="sync"
                loading="eager"
                data-testid="custom-brand-logo-img"
                className="w-[min(54vw,520px)] max-h-[44vh] object-contain"
              />
            )
          ) : (
            <div className="relative w-[min(52vw,520px)] sm:w-[min(42vw,540px)] translate-x-[2.5%] -translate-y-[3%]">
              <img
                src="/assets/title-logo.png"
                alt="פייט קליק"
                decoding="sync"
                loading="eager"
                fetchPriority="high"
                data-testid="main-title-logo"
                className="w-full h-auto object-contain animate-title-edge-glow"
              />
              {/* Masked Neon LED Light Sweep Strictly Along Logo Contours */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 title-led-mask"
              />
            </div>
          )}
        </div>

        {/* Hero Floating Shattering X — Right */}
        <div
          data-testid="floating-x-right"
          className="pointer-events-none fixed right-[14%] sm:right-[16%] top-1/2 -translate-y-1/2 z-20"
        >
          <ShatterGlowingX idSuffix="heroR" delay="0.35s" />
        </div>
      </main>

      {/* Far-Right Vertical "2027 ©" Accent with Subtle LED Glow */}
      <div
        dir="ltr"
        data-testid="vertical-year-mark"
        className="pointer-events-none fixed right-[4.6%] top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-3.5"
      >
        <span className="w-px h-8 bg-gradient-to-b from-transparent via-[#22d3ee]/70 to-white/50" />
        <span className="[writing-mode:vertical-rl] text-[11px] font-hud font-bold tracking-[0.24em] text-white/80">
          2027 ©
        </span>
        <span className="w-px h-8 bg-gradient-to-t from-transparent via-[#c084fc]/70 to-white/50" />
      </div>

      {/* Footer Accents with Live URL */}
      <div
        dir="ltr"
        data-testid="footer-jks"
        className="pointer-events-none fixed bottom-[6.2%] left-[6.8%] z-20 text-xs sm:text-sm font-hud font-bold tracking-[0.16em] text-white/95 uppercase"
      >
        JKS GAMING
      </div>

      <div
        data-testid="footer-chevrons"
        className="pointer-events-none fixed bottom-[5.8%] left-1/2 -translate-x-1/2 z-20"
      >
        <AnimatedChevrons />
      </div>

      <div
        dir="ltr"
        data-testid="footer-domain"
        className="pointer-events-none fixed bottom-[6.2%] right-[5.8%] z-20 text-xs sm:text-sm font-hud font-bold tracking-[0.12em] text-white/95 uppercase"
      >
        CLICKFIGHT-GAME.ONRENDER.COM
      </div>

      {/* Sleek Purple-Navy Glass Info Modal (הדרכה / אודות / קרדיטים) */}
      {activeModal && INFO_MODALS[activeModal] && (
        <div
          onClick={closeInfoModal}
          data-testid={`info-modal-${activeModal}`}
          className="fixed inset-0 z-50 bg-[#09061a]/75 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-3xl soft-glass-dark p-7 sm:p-9 shadow-[0_28px_80px_rgba(0,0,0,0.75)] ring-1 ring-[#c084fc]/35 animate-page-enter"
          >
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
              <h2 className="text-2xl sm:text-3xl font-display font-black text-white tracking-wide">
                {INFO_MODALS[activeModal].title}
              </h2>
              <button
                type="button"
                onClick={closeInfoModal}
                data-no-click-sfx="true"
                aria-label="סגור"
                data-testid="close-info-modal"
                className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {INFO_MODALS[activeModal].items.map((line, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 text-sm sm:text-base text-white/85 leading-relaxed"
                >
                  <span className="mt-2 w-2 h-2 rounded-full bg-gradient-to-tr from-[#22d3ee] to-[#c084fc] shrink-0 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
