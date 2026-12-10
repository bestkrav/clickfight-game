import React from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandBackground, BrandLogo } from './BrandingMedia.jsx';

export default function Screen1Home({
  stories,
  settings,
  onBack,
  onSelectStory,
}) {
  return (
    <div
      data-testid="screen-stories"
      className="min-h-screen relative flex flex-col overflow-x-hidden bg-[#130b33]"
    >
      <BrandBackground customBackgroundUrl={settings?.customBackgroundUrl} />

      {/* Top-Right Arrow-Only Back to Main Menu (Settings & Fullscreen icons removed per UX spec; use F / Ctrl+Shift+F for fullscreen) */}
      {onBack && (
        <div className="fixed top-6 right-6 z-30">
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
      )}

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 sm:px-10 flex flex-col">
        <div className="pt-12 pb-10 sm:pt-14 sm:pb-12 flex justify-center">
          <BrandLogo customLogoUrl={settings?.customLogoUrl} size="hero" />
        </div>

        {/* Modern Story Selection Grid (Uses per-story Cover Image when uploaded) */}
        <section className="pb-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-9">
            {stories.map((story) => {
              const coverImage = story.coverImageUrl || '';
              const coverVideo =
                story.prologueVideoUrl ||
                story.scenes?.[0]?.mainVideo ||
                story.scenes?.[0]?.actionVideoUrl ||
                '';

              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onSelectStory(story)}
                  data-no-click-sfx="true"
                  data-testid={`story-card-${story.id}`}
                  className="group text-right focus:outline-none"
                >
                  {/* Clean 16:9 Thumbnail with Purple/Cyan Neon Hover Glow */}
                  <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#1a1142]/70 transition-all duration-500 ease-out group-hover:scale-[1.03] group-hover:shadow-[0_24px_60px_rgba(10,6,34,0.85),0_0_28px_rgba(34,211,238,0.32)]">
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt={story.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : coverVideo ? (
                      <video
                        src={coverVideo}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                        onMouseLeave={(e) => {
                          e.currentTarget.pause();
                          e.currentTarget.currentTime = 0;
                        }}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full studio-canvas-bg" />
                    )}

                    <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15 group-hover:ring-[#22d3ee]/65 rounded-2xl transition-all" />
                  </div>

                  {/* Story Title Only */}
                  <h2 className="mt-3.5 px-1 text-lg sm:text-xl font-display font-bold text-white/90 group-hover:text-white tracking-wide transition-colors truncate clean-shadow">
                    {story.title}
                  </h2>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Subtle Version Footer (Bottom-Left) */}
      <footer
        dir="ltr"
        data-testid="version-footer"
        className="pointer-events-none fixed bottom-4 left-5 z-20 select-none text-[11px] font-hud font-medium tracking-wider text-white/35 whitespace-pre"
      >
        ClickFight 2.0  Beekrav©
      </footer>
    </div>
  );
}
