import React, { useEffect, useState } from 'react';
import { ArrowRight, Play, UserPlus, RotateCcw } from 'lucide-react';
import { api } from '../api.js';
import { BrandBackground } from './BrandingMedia.jsx';

export default function Screen2Lobby({
  story,
  settings,
  lobby,
  onBack,
  onStartGame,
  onResetSession,
}) {
  const [showSimulator, setShowSimulator] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const firstSceneMainUrl =
    story?.scenes?.[0]?.mainVideo || story?.scenes?.[0]?.actionVideoUrl || '';

  // Hidden keyboard shortcut 'D' toggles simulator silently
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === 'd' || key === 'ג') {
        setShowSimulator((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSimJoin = async (count = 1) => {
    setSimLoading(true);
    try {
      for (let i = 0; i < count; i++) {
        await api.ivrJoin(`05${Math.floor(10000000 + Math.random() * 89999999)}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div
      data-testid="screen-lobby"
      className="min-h-screen relative flex flex-col justify-between overflow-hidden select-none bg-[#130b33]"
    >
      <BrandBackground customBackgroundUrl={settings?.customBackgroundUrl} />

      {/* Minimal Arrow-Only Back Button (Top Right in RTL) */}
      <div className="fixed top-6 right-6 z-30">
        <button
          type="button"
          onClick={onBack}
          aria-label="חזרה"
          data-testid="lobby-back-btn"
          className="w-11 h-11 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
        </button>
      </div>

      {/* Pure Minimal Stage Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-16 gap-14 sm:gap-16">
        {/* Giant Phone Number */}
        <div
          dir="ltr"
          data-testid="lobby-phone-number"
          className="text-6xl sm:text-7xl md:text-8xl lg:text-[7rem] font-display font-black tracking-[0.06em] text-white tabular-nums clean-shadow select-all leading-none drop-shadow-[0_0_28px_rgba(168,85,247,0.45)]"
        >
          {settings?.phoneNumber || '077-800-5590'}
        </div>

        {/* Clean Borderless Team Counters Matching Active Gameplay: Left = קליק | Right = פייט */}
        <div
          dir="ltr"
          className="w-full max-w-3xl grid grid-cols-2 items-center gap-8 sm:gap-16"
        >
          {/* LEFT: קליק */}
          <div dir="rtl" className="flex flex-col items-center gap-3">
            <span className="text-3xl sm:text-4xl md:text-5xl font-display font-black tracking-tight text-[#22D3EE] drop-shadow-[0_0_18px_rgba(34,211,238,0.55)]">
              קליק
            </span>
            <span
              data-testid="lobby-click-count"
              className="text-6xl sm:text-7xl md:text-8xl font-display font-black text-white tabular-nums leading-none clean-shadow"
            >
              {lobby.click}
            </span>
          </div>

          {/* RIGHT: פייט */}
          <div dir="rtl" className="flex flex-col items-center gap-3">
            <span className="text-3xl sm:text-4xl md:text-5xl font-display font-black tracking-tight text-[#c084fc] drop-shadow-[0_0_18px_rgba(192,132,252,0.6)]">
              פייט
            </span>
            <span
              data-testid="lobby-fight-count"
              className="text-6xl sm:text-7xl md:text-8xl font-display font-black text-white tabular-nums leading-none clean-shadow"
            >
              {lobby.fight}
            </span>
          </div>
        </div>

        {/* Clean Play Triangle Icon Button Only (No Text) */}
        <button
          type="button"
          onClick={onStartGame}
          aria-label="התחל משחק"
          data-testid="start-game-btn"
          className="group w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white text-[#130b33] flex items-center justify-center shadow-[0_0_40px_rgba(192,132,252,0.45),0_18px_50px_rgba(0,0,0,0.45)] ring-2 ring-[#c084fc]/50 hover:scale-105 active:scale-95 transition-all duration-300"
        >
          <Play className="w-9 h-9 sm:w-10 sm:h-10 fill-[#130b33] translate-x-[-2px]" />
        </button>
      </main>

      {/* Targeted Preload: warm up Scene 0 mainVideo while waiting in the Lobby */}
      {firstSceneMainUrl && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            width: 2,
            height: 2,
            opacity: 0.001,
            pointerEvents: 'none',
            overflow: 'hidden',
            left: -9999,
            top: -9999,
          }}
        >
          <video
            src={firstSceneMainUrl}
            preload="auto"
            muted
            playsInline
            width={2}
            height={2}
          />
        </div>
      )}

      {/* Hidden Dev Simulator (Toggled ONLY via 'D' key) */}
      {showSimulator && (
        <div
          dir="rtl"
          data-testid="lobby-hidden-simulator"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 soft-glass-dark rounded-full px-4 py-2 flex items-center gap-2.5 shadow-2xl"
        >
          <button
            type="button"
            disabled={simLoading}
            onClick={() => handleSimJoin(1)}
            data-testid="sim-join-1"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>+1</span>
          </button>
          <button
            type="button"
            disabled={simLoading}
            onClick={() => handleSimJoin(5)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#c084fc]" />
            <span>+5</span>
          </button>
          <button
            type="button"
            onClick={onResetSession}
            className="p-1.5 rounded-full hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-all"
            title="איפוס"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
