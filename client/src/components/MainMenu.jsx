import React, { useState, useEffect } from 'react';
import { Maximize2, X } from 'lucide-react';
import { AnimatedChevrons } from './SplashLoading.jsx';
import { isVideoAsset } from './BrandingMedia.jsx';

function HollowGlowingX({ right = false }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className={`w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16 ${
        right ? 'animate-floating-x-right' : 'animate-floating-x'
      }`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={right ? 'xGradR' : 'xGradL'} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a5f3fc" />
          <stop offset="55%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      {/* Crisp Hollow Rounded X matching reference */}
      <path
        d="M27.5 16.5L40 29L52.5 16.5C54.6 14.4 58 14.4 60.1 16.5L63.5 19.9C65.6 22 65.6 25.4 63.5 27.5L51 40L63.5 52.5C65.6 54.6 65.6 58 63.5 60.1L60.1 63.5C58 65.6 54.6 65.6 52.5 63.5L40 51L27.5 63.5C25.4 65.6 22 65.6 19.9 63.5L16.5 60.1C14.4 58 14.4 54.6 16.5 52.5L29 40L16.5 27.5C14.4 25.4 14.4 22 16.5 19.9L19.9 16.5C22 14.4 25.4 14.4 27.5 16.5Z"
        fill="rgba(103, 232, 249, 0.2)"
        stroke={`url(#${right ? 'xGradR' : 'xGradL'})`}
        strokeWidth="3.2"
        strokeLinejoin="round"
        className={right ? 'animate-x-trace-right' : 'animate-x-trace'}
      />
    </svg>
  );
}

function CrispGearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-7 h-7 sm:w-8 sm:h-8 transition-transform duration-500 ease-out group-hover:rotate-90"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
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
      'המערכת משלבת הקרנת וידאו מקומית מיידית באיכות גבוהה עם הצבעה טלפונית חיה בזמן אמת — ללא תלות באינטרנט.',
      'שתי קבוצות מתחרות במקביל במסלולים מסתעפים, כשכל החלטה משנה את הקצב ואת הדרך אל הניצחון.',
    ],
  },
  credits: {
    title: 'קרדיטים',
    items: [
      'הפקה ויוצרים: JKS GAMING',
      'פיתוח ועיצוב מערכת: Beekrav©',
      'גרסה: ClickFight 1.1',
      'אתר רשמי: WWW.CLICKFIGHT.COM',
    ],
  },
};

export default function MainMenu({
  settings,
  onOpenStories,
  onOpenAdmin,
  onToggleFullscreen,
}) {
  const [activeModal, setActiveModal] = useState(null); // null | 'guide' | 'about' | 'credits'

  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal]);

  const customBg = settings?.customBackgroundUrl;
  const customLogo = settings?.customLogoUrl;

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

      {/* Top-Left Settings Gear (+ subtle Fullscreen toggle) */}
      <div className="fixed top-[7.5%] left-[6.8%] z-30 flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenAdmin}
          aria-label="הגדרות"
          data-testid="open-admin-btn"
          className="group p-2 rounded-full text-white/90 hover:text-white hover:drop-shadow-[0_0_12px_rgba(192,132,252,0.85)] transition-all"
        >
          <CrispGearIcon />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label="מסך מלא"
          className="p-2 rounded-full text-white/35 hover:text-white/95 transition-all"
        >
          <Maximize2 className="w-5 h-5" strokeWidth={1.7} />
        </button>
      </div>

      {/* Top-Right Navigation (Exact 1:1 Reference Positioning & Order) */}
      <nav
        dir="rtl"
        aria-label="תפריט ראשי"
        className="fixed top-[8.8%] right-[5.5%] z-30 flex items-center gap-8 sm:gap-14 md:gap-20 lg:gap-24"
      >
        <button
          type="button"
          onClick={onOpenStories}
          data-testid="nav-stories"
          className="relative py-1 text-base sm:text-lg md:text-xl font-bold text-white/95 hover:text-white tracking-wide transition-all hover:drop-shadow-[0_0_14px_rgba(34,211,238,0.85)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          סיפורים
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('guide')}
          data-testid="nav-guide"
          className="relative py-1 text-base sm:text-lg md:text-xl font-bold text-white/90 hover:text-white tracking-wide transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.85)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          הדרכה
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('about')}
          data-testid="nav-about"
          className="relative py-1 text-base sm:text-lg md:text-xl font-bold text-white/90 hover:text-white tracking-wide transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.85)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          אודות
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('credits')}
          data-testid="nav-credits"
          className="relative py-1 text-base sm:text-lg md:text-xl font-bold text-white/90 hover:text-white tracking-wide transition-all hover:drop-shadow-[0_0_14px_rgba(192,132,252,0.85)] after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-0 hover:after:w-full after:h-[2px] after:bg-gradient-to-l after:from-[#22d3ee] after:to-[#c084fc] after:transition-all after:duration-300"
        >
          קרדיטים
        </button>
      </nav>

      {/* Center Stage Composition: Floating X (Left) | Title Logo with Neon LED Contour Sweep | Floating X (Right) */}
      <main className="relative z-10 min-h-screen w-full flex items-center justify-center px-6">
        {/* Floating Hollow Cyan/Purple X — Left */}
        <div
          data-testid="floating-x-left"
          className="pointer-events-none fixed left-[14%] sm:left-[16.5%] top-1/2 -translate-y-1/2 z-20"
        >
          <HollowGlowingX />
        </div>

        {/* Center Title Logo with Contour Neon LED Sweep */}
        <div
          onClick={onOpenStories}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpenStories();
          }}
          aria-label="פייט קליק — כניסה לסיפורים"
          className="group relative cursor-pointer flex items-center justify-center transition-transform duration-500 hover:scale-[1.02] focus:outline-none"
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
                data-testid="custom-brand-logo-img"
                className="w-[min(54vw,520px)] max-h-[44vh] object-contain"
              />
            )
          ) : (
            <div className="relative w-[min(52vw,520px)] sm:w-[min(42vw,530px)]">
              <img
                src="/assets/title-logo.png"
                alt="פייט קליק"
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

        {/* Floating Hollow Cyan/Purple X — Right */}
        <div
          data-testid="floating-x-right"
          className="pointer-events-none fixed right-[16.5%] sm:right-[18.5%] top-1/2 -translate-y-1/2 z-20"
        >
          <HollowGlowingX right />
        </div>
      </main>

      {/* Far-Right Vertical "2027 ©" Accent (1:1 Reference Match) */}
      <div
        dir="ltr"
        data-testid="vertical-year-mark"
        className="pointer-events-none fixed right-[4.4%] top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-3.5"
      >
        <span className="w-px h-7 bg-white/40" />
        <span className="[writing-mode:vertical-rl] text-[11px] font-semibold tracking-[0.22em] text-white/80">
          2027 ©
        </span>
        <span className="w-px h-7 bg-white/40" />
      </div>

      {/* Footer Accents (1:1 Reference Match) */}
      <div
        dir="ltr"
        data-testid="footer-jks"
        className="pointer-events-none fixed bottom-[6.5%] left-[7.5%] z-20 text-xs sm:text-sm font-bold tracking-[0.14em] text-white/95 uppercase"
      >
        JKS GAMING
      </div>

      <div
        data-testid="footer-chevrons"
        className="pointer-events-none fixed bottom-[6%] left-1/2 -translate-x-1/2 z-20"
      >
        <AnimatedChevrons />
      </div>

      <div
        dir="ltr"
        data-testid="footer-domain"
        className="pointer-events-none fixed bottom-[6.5%] right-[6%] z-20 text-xs sm:text-sm font-bold tracking-[0.12em] text-white/95 uppercase"
      >
        WWW.CLICKFIGHT.COM
      </div>

      {/* Sleek Purple-Navy Glass Info Modal (הדרכה / אודות / קרדיטים) */}
      {activeModal && INFO_MODALS[activeModal] && (
        <div
          onClick={() => setActiveModal(null)}
          data-testid={`info-modal-${activeModal}`}
          className="fixed inset-0 z-50 bg-[#09061a]/75 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-3xl soft-glass-dark p-7 sm:p-9 shadow-[0_28px_80px_rgba(0,0,0,0.75)] ring-1 ring-[#c084fc]/30 animate-page-enter"
          >
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
              <h2 className="text-2xl sm:text-3xl font-display font-black text-white">
                {INFO_MODALS[activeModal].title}
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="סגור"
                data-testid="close-info-modal"
                className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {INFO_MODALS[activeModal].items.map((line, idx) => (
                <div key={idx} className="flex items-start gap-3 text-sm sm:text-base text-white/85 leading-relaxed">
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
