import React, { useEffect, useState, useRef, useCallback } from 'react';
import { ArrowRight, Play, UserPlus, RotateCcw, PhoneCall } from 'lucide-react';
import { api, socket } from '../api.js';
import { sfx } from '../soundEffects.js';
import { BrandBackground } from './BrandingMedia.jsx';
import { AnimatedChevrons } from './SplashLoading.jsx';
import { ShatterGlowingX } from './MainMenu.jsx';

function formatCallerPhone(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 10 && digits.startsWith('05')) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 9 || digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  }
  return String(raw || '').trim() || 'שחקן חדש';
}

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

  // Fast, concurrent-safe pulse counters & caller number popups
  const [clickPulse, setClickPulse] = useState(0);
  const [fightPulse, setFightPulse] = useState(0);
  const [joinPopups, setJoinPopups] = useState([]); // [{ uid, team, label, dx }]

  const popupSeqRef = useRef(0);
  const popupTimersRef = useRef(new Set());
  const prevCountsRef = useRef({ click: lobby.click, fight: lobby.fight });

  const firstSceneMainUrl =
    story?.scenes?.[0]?.mainVideo || story?.scenes?.[0]?.actionVideoUrl || '';
  const storyLobbyImage = story?.lobbyImageUrl || '';

  const triggerCallerJoinEffect = useCallback((team, callerId) => {
    if (team !== 'click' && team !== 'fight') return;

    sfx.callerJoin(team);
    if (team === 'click') setClickPulse((n) => n + 1);
    else setFightPulse((n) => n + 1);

    const uid = ++popupSeqRef.current;
    // Slight alternating horizontal spread so rapid concurrent callers fan out cleanly without overlap
    const lanes = [-52, 0, 52, -28, 28, -72, 72];
    const dx = lanes[uid % lanes.length];
    const label = formatCallerPhone(callerId);

    setJoinPopups((prev) => {
      const sameTeam = prev.filter((p) => p.team === team);
      const otherTeam = prev.filter((p) => p.team !== team);
      // Keep at most 7 concurrent active popups per team for silky 60fps under heavy bursts
      const trimmedSame = sameTeam.slice(-6);
      return [...otherTeam, ...trimmedSame, { uid, team, label, dx }];
    });

    const timerId = setTimeout(() => {
      popupTimersRef.current.delete(timerId);
      setJoinPopups((prev) => prev.filter((p) => p.uid !== uid));
    }, 1100);
    popupTimersRef.current.add(timerId);
  }, []);

  // Cleanup all popup timers on unmount
  useEffect(() => {
    return () => {
      popupTimersRef.current.forEach((id) => clearTimeout(id));
      popupTimersRef.current.clear();
    };
  }, []);

  // Listen to real-time caller join events (both live Yemot calls and Simulator joins)
  useEffect(() => {
    const onIvrEvent = (evt) => {
      if (evt?.type === 'join' && evt?.meta?.team) {
        triggerCallerJoinEffect(evt.meta.team, evt.meta.callerId);
      }
    };
    socket.on('ivr:event', onIvrEvent);
    return () => {
      socket.off('ivr:event', onIvrEvent);
    };
  }, [triggerCallerJoinEffect]);

  // Fallback pulse when count jumps without an accompanying ivr:event
  useEffect(() => {
    const prev = prevCountsRef.current;
    if (lobby.click > prev.click) {
      setClickPulse((n) => n + 1);
    }
    if (lobby.fight > prev.fight) {
      setFightPulse((n) => n + 1);
    }
    prevCountsRef.current = { click: lobby.click, fight: lobby.fight };
  }, [lobby.click, lobby.fight]);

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
      // Fire concurrent joins in parallel to stress-test rapid caller animations smoothly
      const calls = Array.from({ length: count }, () =>
        api.ivrJoin(`05${Math.floor(10000000 + Math.random() * 89999999)}`)
      );
      await Promise.all(calls);
    } catch (err) {
      console.error(err);
    } finally {
      setSimLoading(false);
    }
  };

  const clickPopups = joinPopups.filter((p) => p.team === 'click');
  const fightPopups = joinPopups.filter((p) => p.team === 'fight');

  return (
    <div
      data-testid="screen-lobby"
      className="min-h-screen relative flex flex-col justify-between overflow-hidden select-none bg-[#130b33]"
    >
      {/* Background: Per-story Lobby Image if uploaded, else global BrandBackground */}
      {storyLobbyImage ? (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#130b33]">
          <img
            src={storyLobbyImage}
            alt="רקע לובי"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#11082d]/78 via-[#140b35]/65 to-[#09061d]/88" />
        </div>
      ) : (
        <BrandBackground customBackgroundUrl={settings?.customBackgroundUrl} />
      )}

      {/* Subtle Non-Distracting Gaming Ambience & Moving LED Perimeter Rails */}
      <div className="pointer-events-none fixed inset-0 z-[2] overflow-hidden">
        <div
          className="absolute -top-20 left-[12%] w-[36vw] h-[36vw] rounded-full blur-[110px] animate-ambient-a"
          style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.22) 0%, transparent 72%)' }}
        />
        <div
          className="absolute -bottom-24 right-[12%] w-[38vw] h-[38vw] rounded-full blur-[120px] animate-ambient-b"
          style={{ background: 'radial-gradient(circle, rgba(192,132,252,0.26) 0%, transparent 72%)' }}
        />

        {/* Top & Bottom Thin LED Tracks */}
        <div className="absolute top-[4%] left-[6%] right-[6%] h-[1px] bg-white/[0.08] overflow-hidden">
          <div className="w-1/4 h-full bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent animate-led-h" />
        </div>
        <div className="absolute bottom-[4%] left-[6%] right-[6%] h-[1px] bg-white/[0.08] overflow-hidden">
          <div className="w-1/4 h-full bg-gradient-to-r from-transparent via-[#c084fc] to-transparent animate-led-h-rev" />
        </div>

        {/* Subtle Corner X Marks */}
        <div className="absolute top-[11%] left-[7%] opacity-30 hidden sm:block">
          <ShatterGlowingX idSuffix="lobbyTL" sizeClass="w-8 h-8" delay="0.4s" />
        </div>
        <div className="absolute bottom-[11%] right-[7%] opacity-30 hidden sm:block">
          <ShatterGlowingX idSuffix="lobbyBR" sizeClass="w-8 h-8" delay="1.8s" />
        </div>
      </div>

      {/* Minimal Arrow-Only Back Button (Top Right in RTL) */}
      <div className="fixed top-6 right-6 z-30">
        <button
          type="button"
          onClick={onBack}
          data-no-click-sfx="true"
          aria-label="חזרה"
          data-testid="lobby-back-btn"
          className="w-11 h-11 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
        </button>
      </div>

      {/* Main Stage Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 pt-14 pb-12 sm:pt-16 sm:pb-14">
        {/* TOP: Phone Call Banner + Giant Moving-LED Phone Number (Unique Lobby Gaming Font) */}
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/[0.05] ring-1 ring-[#22d3ee]/30 backdrop-blur-md">
            <PhoneCall className="w-4 h-4 text-[#22d3ee] animate-pulse" />
            <span className="text-xs sm:text-sm font-display font-bold tracking-wider text-white/85">
              חייגו עכשיו להצטרפות למשחק
            </span>
          </div>

          <div className="relative px-6 py-2">
            {/* Subtle corner HUD brackets around phone number */}
            <span className="pointer-events-none absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#22d3ee]/60" />
            <span className="pointer-events-none absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#c084fc]/60" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#c084fc]/60" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#22d3ee]/60" />

            <div
              dir="ltr"
              data-testid="lobby-phone-number"
              className="text-5xl sm:text-7xl md:text-8xl lg:text-[6.6rem] font-lobby font-black tracking-[0.08em] tabular-nums select-all leading-none led-text-white drop-shadow-[0_0_32px_rgba(34,211,238,0.4)]"
            >
              {settings?.phoneNumber || '077-800-5590'}
            </div>
          </div>

          {settings?.ivrPrompt && (
            <p className="max-w-2xl text-xs sm:text-sm text-white/65 font-medium tracking-wide">
              {settings.ivrPrompt}
            </p>
          )}
        </div>

        {/* MIDDLE: Team Counters (Left = קליק | Right = פייט) with Rapid Pop & Caller +Number Flash */}
        <div
          dir="ltr"
          className="w-full max-w-4xl grid grid-cols-2 items-center gap-8 sm:gap-16 my-auto py-8"
        >
          {/* LEFT: קליק */}
          <div dir="rtl" className="relative flex flex-col items-center gap-3">
            {/* Floating Incoming Caller Number Popups (+ 05X-XXX-XXXX for ~1s) */}
            <div className="pointer-events-none absolute -top-10 left-1/2 w-0 h-0 z-30">
              {clickPopups.map((popup) => (
                <div
                  key={popup.uid}
                  dir="ltr"
                  data-testid="caller-join-popup-click"
                  style={{ left: `${popup.dx}px` }}
                  className="absolute top-0 whitespace-nowrap animate-caller-pop px-3 py-1 rounded-full bg-[#061826]/90 ring-1 ring-[#22d3ee]/80 shadow-[0_0_20px_rgba(34,211,238,0.65)] text-xs sm:text-sm font-lobby font-bold text-[#67e8f9] tracking-wider"
                >
                  <span className="text-white font-black mr-1">+</span>
                  {popup.label}
                </div>
              ))}
            </div>

            <span className="text-5xl sm:text-6xl md:text-7xl font-lobby font-bold tracking-[0.06em] led-text-click drop-shadow-[0_0_22px_rgba(34,211,238,0.55)]">
              קליק
            </span>

            <div className="relative flex items-center justify-center">
              {clickPulse > 0 && (
                <span
                  key={`ring-click-${clickPulse}`}
                  className="pointer-events-none absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-[#22d3ee]/80 animate-pulse-ring"
                />
              )}
              <span
                key={`count-click-${clickPulse}`}
                data-testid="lobby-click-count"
                className={`text-6xl sm:text-7xl md:text-8xl font-lobby font-black text-white tabular-nums leading-none clean-shadow drop-shadow-[0_0_20px_rgba(34,211,238,0.35)] ${
                  clickPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.click}
              </span>
            </div>
            <span className="text-[11px] font-display tracking-[0.2em] text-[#22d3ee]/70 uppercase">
              הקישו 1
            </span>
          </div>

          {/* RIGHT: פייט */}
          <div dir="rtl" className="relative flex flex-col items-center gap-3">
            {/* Floating Incoming Caller Number Popups (+ 05X-XXX-XXXX for ~1s) */}
            <div className="pointer-events-none absolute -top-10 left-1/2 w-0 h-0 z-30">
              {fightPopups.map((popup) => (
                <div
                  key={popup.uid}
                  dir="ltr"
                  data-testid="caller-join-popup-fight"
                  style={{ left: `${popup.dx}px` }}
                  className="absolute top-0 whitespace-nowrap animate-caller-pop px-3 py-1 rounded-full bg-[#1f0a36]/90 ring-1 ring-[#c084fc]/80 shadow-[0_0_20px_rgba(192,132,252,0.65)] text-xs sm:text-sm font-lobby font-bold text-[#e9d5ff] tracking-wider"
                >
                  <span className="text-white font-black mr-1">+</span>
                  {popup.label}
                </div>
              ))}
            </div>

            <span className="text-5xl sm:text-6xl md:text-7xl font-lobby font-bold tracking-[0.06em] led-text-fight drop-shadow-[0_0_22px_rgba(192,132,252,0.6)]">
              פייט
            </span>

            <div className="relative flex items-center justify-center">
              {fightPulse > 0 && (
                <span
                  key={`ring-fight-${fightPulse}`}
                  className="pointer-events-none absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-[#c084fc]/80 animate-pulse-ring"
                />
              )}
              <span
                key={`count-fight-${fightPulse}`}
                data-testid="lobby-fight-count"
                className={`text-6xl sm:text-7xl md:text-8xl font-lobby font-black text-white tabular-nums leading-none clean-shadow drop-shadow-[0_0_20px_rgba(192,132,252,0.38)] ${
                  fightPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.fight}
              </span>
            </div>
            <span className="text-[11px] font-display tracking-[0.2em] text-[#c084fc]/70 uppercase">
              הקישו 2
            </span>
          </div>
        </div>

        {/* BOTTOM: Hero Esports Launch Button Filling & Balancing the Lower Stage */}
        <div className="w-full flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-5 sm:gap-8">
            <AnimatedChevrons direction="right" color="#22d3ee" className="opacity-65 hidden sm:inline-flex" />

            <button
              type="button"
              onClick={onStartGame}
              data-no-click-sfx="true"
              aria-label="התחל משחק"
              data-testid="start-game-btn"
              className="group relative overflow-hidden px-12 sm:px-16 py-4 sm:py-5 rounded-2xl bg-gradient-to-r from-[#0e1942] via-[#261157] to-[#13224f] ring-2 ring-[#22d3ee]/65 hover:ring-[#22d3ee] shadow-[0_0_42px_rgba(168,85,247,0.45),0_0_22px_rgba(34,211,238,0.35),0_18px_50px_rgba(0,0,0,0.6)] hover:scale-[1.04] active:scale-95 transition-all duration-300 flex items-center gap-4"
            >
              {/* Animated LED top edge pulse */}
              <span className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] overflow-hidden">
                <span className="block w-1/3 h-full bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent animate-led-h" />
              </span>
              {/* Subtle hover gloss sweep */}
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#22d3ee]/0 via-white/10 to-[#c084fc]/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

              <span className="relative z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#22d3ee] to-[#c084fc] text-[#09061a] flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.6)] group-hover:scale-110 transition-transform">
                <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-[#09061a] translate-x-[-1px]" />
              </span>

              <span className="relative z-10 text-2xl sm:text-3xl font-display font-black tracking-wider text-white drop-shadow-[0_0_16px_rgba(255,255,255,0.45)]">
                התחל משחק
              </span>
            </button>

            <AnimatedChevrons direction="left" color="#c084fc" className="opacity-65 hidden sm:inline-flex" />
          </div>

          <div
            dir="ltr"
            className="text-[11px] font-lobby tracking-[0.22em] text-white/40 uppercase"
          >
            TOTAL CONNECTED: <span className="text-white/80 font-bold">{lobby.total}</span>
          </div>
        </div>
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
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 soft-glass-dark rounded-full px-4 py-2 flex items-center gap-2.5 shadow-2xl"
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
            data-testid="sim-join-5"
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
