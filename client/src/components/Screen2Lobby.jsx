import React, { useEffect, useState, useRef, useCallback } from 'react';
import { ArrowRight, Play, UserPlus, RotateCcw, PhoneCall } from 'lucide-react';
import { api, socket } from '../api.js';
import { sfx } from '../soundEffects.js';
import { BrandBackground } from './BrandingMedia.jsx';
import { AnimatedChevrons } from './SplashLoading.jsx';
import { ShatterGlowingX } from './MainMenu.jsx';
import { getCustomImageTheme } from '../customThemes.js';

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
  onOpenAdmin,
}) {
  const [showSimulator, setShowSimulator] = useState(false);
  const [simLoading, setSimLoading] = useState(false);

  // Fast, concurrent-safe pulse counters & caller number popups
  const [clickPulse, setClickPulse] = useState(0);
  const [fightPulse, setFightPulse] = useState(0);
  const [joinPopups, setJoinPopups] = useState([]); // [{ uid, team, label, dx }]
  const [clickCallers, setClickCallers] = useState([]);
  const [fightCallers, setFightCallers] = useState([]);

  const popupSeqRef = useRef(0);
  const popupTimersRef = useRef(new Set());
  const prevCountsRef = useRef({ click: lobby.click, fight: lobby.fight });

  const storyLobbyImage = story?.lobbyImageUrl || '';

  const triggerCallerJoinEffect = useCallback((team, callerId) => {
    if (team !== 'click' && team !== 'fight') return;

    sfx.callerJoin(team);
    const label = formatCallerPhone(callerId);
    if (team === 'click') {
      setClickPulse((n) => n + 1);
      setClickCallers((prev) => [...prev.slice(-23), label]);
    } else {
      setFightPulse((n) => n + 1);
      setFightCallers((prev) => [...prev.slice(-23), label]);
    }

    const uid = ++popupSeqRef.current;
    // Slight alternating horizontal spread so rapid concurrent callers fan out cleanly without overlap
    const lanes = [-52, 0, 52, -28, 28, -72, 72];
    const dx = lanes[uid % lanes.length];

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

  // Fallback pulse & reset caller roster when counts reset to 0
  useEffect(() => {
    const prev = prevCountsRef.current;
    if (lobby.click > prev.click) {
      setClickPulse((n) => n + 1);
    }
    if (lobby.fight > prev.fight) {
      setFightPulse((n) => n + 1);
    }
    if (lobby.click === 0) setClickCallers([]);
    if (lobby.fight === 0) setFightCallers([]);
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
  const customTheme = getCustomImageTheme(settings?.themeId);
  const isArcade = settings?.themeId === 'theme2';
  const isGlass3D = settings?.themeId === '3d-glass';

  if (customTheme) {
    const ls = customTheme.lobbySlots;
    const isLayeredV2 = Boolean(customTheme.hasLayeredV2);
    const isNative = Boolean(customTheme.isNativeLayered);
    const isT1 = customTheme.id === 'custom-1' || customTheme.id === 'cyber-native';
    const isT2 = customTheme.id === 'custom-2';
    const slotPadLeft = isT1 ? '34%' : isT2 ? '20%' : '22%';
    const btnCls = isNative
      ? 'native-contour-btn absolute z-20 flex items-center justify-center cursor-pointer focus:outline-none'
      : 'custom-layer-btn absolute z-20 rounded-xl flex items-center justify-center cursor-pointer focus:outline-none';

    const renderTeamRoster = (teamKey, panel, count, callersList, popups, teamColor) => {
      const totalCells = (panel.cols || 1) * (panel.rows || 6);
      const cells = Array.from({ length: totalCells }, (_, i) => i);
      const overflow = Math.max(0, count - totalCells);
      const cardImg =
        isLayeredV2
          ? teamKey === 'click'
            ? customTheme.assets.lobbyCardBlue
            : customTheme.assets.lobbyCardRed
          : null;
      const plusImg =
        isLayeredV2
          ? teamKey === 'click'
            ? customTheme.assets.lobbyPlusBlue
            : customTheme.assets.lobbyPlusRed
          : null;

      return (
        <div
          dir="ltr"
          className="absolute z-10"
          style={{
            left: panel.left,
            top: panel.top,
            width: panel.width,
            height: panel.height,
          }}
        >
          <div
            className="w-full h-full grid gap-[2.8%]"
            style={{
              gridTemplateColumns: `repeat(${panel.cols || 1}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${panel.rows || 6}, minmax(0, 1fr))`,
            }}
          >
            {cells.map((idx) => {
              const callerNum = callersList[idx];
              const isFilled = idx < count;
              const isOverflowCell = overflow > 0 && idx === totalCells - 1;
              const cellArt = isOverflowCell && plusImg ? plusImg : cardImg;

              return (
                <div
                  key={`${teamKey}-${idx}-${isFilled ? 'on' : 'off'}`}
                  className={`relative flex items-center justify-center rounded-md overflow-hidden transition-all duration-300 ${
                    isLayeredV2
                      ? isFilled
                        ? 'opacity-100 animate-custom-caller-pop'
                        : 'opacity-40'
                      : ''
                  }`}
                  style={{ paddingLeft: slotPadLeft, paddingRight: '6%' }}
                >
                  {cellArt && (
                    <img
                      src={cellArt}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 w-full h-full object-fill"
                    />
                  )}
                  {isFilled ? (
                    <span
                      dir="ltr"
                      className={`relative z-10 font-lobby font-black tracking-wide truncate ${
                        isOverflowCell ? 'text-[#FFE600]' : 'text-white'
                      }`}
                      style={{
                        fontSize: panel.cols >= 3 ? 'clamp(0.55rem, 1vw, 0.88rem)' : 'clamp(0.65rem, 1.15vw, 0.98rem)',
                        textShadow: `0 1px 6px rgba(0,0,0,0.98), 0 0 10px ${teamColor}`,
                      }}
                    >
                      {isOverflowCell ? `+${overflow + 1}` : callerNum || `#${idx + 1}`}
                    </span>
                  ) : (
                    <span className="relative z-10 font-lobby text-[9px] sm:text-[11px] text-white/30 tracking-widest">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Floating Incoming Caller Join Popups */}
          <div className="pointer-events-none absolute -bottom-7 inset-x-0 flex flex-wrap items-center justify-center gap-1.5 z-20">
            {popups.map((popup) => (
              <div
                key={popup.uid}
                dir="ltr"
                data-testid={`caller-join-popup-${teamKey}`}
                className="animate-custom-badge-in px-2.5 py-0.5 rounded-full bg-[#060916]/95 ring-1 text-xs font-lobby font-bold text-white shadow-lg"
                style={{
                  borderColor: teamColor,
                  boxShadow: `0 0 14px ${teamColor}`,
                }}
              >
                +{popup.label}
              </div>
            ))}
          </div>
        </div>
      );
    };

    const totalConnected = lobby.total ?? lobby.click + lobby.fight;

    return (
      <div
        data-testid="screen-lobby"
        data-custom-theme={customTheme.id}
        className="w-full h-screen relative flex items-center justify-center overflow-hidden select-none bg-[#05060e]"
      >
        <img
          src={customTheme.assets.arenaBg || customTheme.assets.lobby}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover blur-md scale-105 opacity-55"
        />

        {/* Responsive 16:9 Stage locked 1:1 to artwork coordinates */}
        <div className="relative w-full h-full max-w-full max-h-full aspect-video mx-auto overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.92)]">
          {isLayeredV2 ? (
            <>
              {/* Real Arena Backdrop + Dual Team Energy Glows */}
              <img
                src={customTheme.assets.arenaBg}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover animate-custom-bg-breathe opacity-80"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 46% 65% at 22% 52%, rgba(34,211,238,0.22), transparent 72%), radial-gradient(ellipse 46% 65% at 78% 52%, rgba(244,63,94,0.22), transparent 72%), linear-gradient(180deg, rgba(4,8,18,0.58) 0%, rgba(4,7,15,0.78) 100%)',
                }}
              />
              {/* Outer Cyber Frame Layer */}
              <img
                src={customTheme.assets.lobbyFrame}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill z-[2]"
              />
              {/* Circuit FX & Center Laser Divider Layer */}
              <img
                src={customTheme.assets.lobbyFx}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill z-[3] opacity-90"
              />
              {/* Top Phone Number Banner Layer */}
              <img
                src={customTheme.assets.lobbyTopBanner}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute z-[4] object-fill drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
                style={{
                  left: ls.topBanner?.left || '31.25%',
                  top: ls.topBanner?.top || '2.16%',
                  width: ls.topBanner?.width || '37.46%',
                  height: ls.topBanner?.height || '19.48%',
                }}
              />
            </>
          ) : (
            <img
              src={customTheme.assets.lobby}
              alt={customTheme.name}
              className="pointer-events-none w-full h-full object-fill"
            />
          )}

          {/* Live Phone Number Inside Top Artwork Frame */}
          <div
            className={`${isNative ? '' : 'animate-custom-signal rounded-xl'} absolute z-10 flex items-center justify-center px-3 text-center`}
            style={{
              left: ls.phone.left,
              top: ls.phone.top,
              width: ls.phone.width,
              height: ls.phone.height,
            }}
          >
            <span
              dir="ltr"
              data-testid="lobby-phone-number"
              className="font-lobby font-black led-text-white tracking-[0.07em] tabular-nums select-all leading-none"
              style={{
                fontSize: isT2 ? 'clamp(1.1rem, 2.5vw, 2.3rem)' : 'clamp(1.3rem, 3.1vw, 2.85rem)',
                textShadow: `0 2px 12px rgba(0,0,0,0.98), 0 0 22px ${customTheme.primary}`,
              }}
            >
              {settings?.phoneNumber || '077-800-5590'}
            </span>
          </div>

          {ls.phoneSub && (
            <div
              className="pointer-events-none absolute z-10 flex items-center justify-center text-center"
              style={{
                left: ls.phoneSub.left,
                top: ls.phoneSub.top,
                width: ls.phoneSub.width,
                height: ls.phoneSub.height,
              }}
            >
              <span className="font-display font-bold text-white/95 truncate" style={{ fontSize: 'clamp(0.68rem, 1.25vw, 0.98rem)' }}>
                סה״כ מחוברים: {totalConnected}
              </span>
            </div>
          )}

          {/* CLICK TEAM HEADER (Name + Live Counter) */}
          {ls.clickHeader && (
            <div
              dir="rtl"
              className="pointer-events-none absolute z-10 flex items-center justify-center gap-2 sm:gap-3 px-2"
              style={{
                left: ls.clickHeader.left,
                top: ls.clickHeader.top,
                width: ls.clickHeader.width,
                height: ls.clickHeader.height,
              }}
            >
              <span
                className="font-display font-black tracking-wide"
                style={{
                  color: customTheme.primary,
                  fontSize: isT2 ? 'clamp(0.9rem, 1.7vw, 1.45rem)' : 'clamp(1.1rem, 2.2vw, 1.9rem)',
                  textShadow: `0 2px 8px rgba(0,0,0,0.98), 0 0 14px ${customTheme.primary}`,
                }}
              >
                קליק
              </span>
              <span
                key={`count-click-${clickPulse}`}
                data-testid="lobby-click-count"
                className={`font-lobby font-black text-white tabular-nums leading-none ${
                  clickPulse > 0 ? 'animate-counter-pop' : ''
                }`}
                style={{
                  fontSize: isT2 ? 'clamp(1.05rem, 2.0vw, 1.75rem)' : 'clamp(1.3rem, 2.6vw, 2.3rem)',
                  textShadow: `0 2px 10px rgba(0,0,0,0.98), 0 0 16px ${customTheme.primary}`,
                }}
              >
                {lobby.click}
              </span>
            </div>
          )}

          {/* FIGHT TEAM HEADER (Name + Live Counter) */}
          {ls.fightHeader && (
            <div
              dir="rtl"
              className="pointer-events-none absolute z-10 flex items-center justify-center gap-2 sm:gap-3 px-2"
              style={{
                left: ls.fightHeader.left,
                top: ls.fightHeader.top,
                width: ls.fightHeader.width,
                height: ls.fightHeader.height,
              }}
            >
              <span
                className="font-display font-black tracking-wide"
                style={{
                  color: customTheme.secondary,
                  fontSize: isT2 ? 'clamp(0.9rem, 1.7vw, 1.45rem)' : 'clamp(1.1rem, 2.2vw, 1.9rem)',
                  textShadow: `0 2px 8px rgba(0,0,0,0.98), 0 0 14px ${customTheme.secondary}`,
                }}
              >
                פייט
              </span>
              <span
                key={`count-fight-${fightPulse}`}
                data-testid="lobby-fight-count"
                className={`font-lobby font-black text-white tabular-nums leading-none ${
                  fightPulse > 0 ? 'animate-counter-pop' : ''
                }`}
                style={{
                  fontSize: isT2 ? 'clamp(1.05rem, 2.0vw, 1.75rem)' : 'clamp(1.3rem, 2.6vw, 2.3rem)',
                  textShadow: `0 2px 10px rgba(0,0,0,0.98), 0 0 16px ${customTheme.secondary}`,
                }}
              >
                {lobby.fight}
              </span>
            </div>
          )}

          {/* Live Caller Slot Grids Overlaid on Team Panels */}
          {renderTeamRoster('click', ls.clickPanel, lobby.click, clickCallers, clickPopups, customTheme.primary)}
          {renderTeamRoster('fight', ls.fightPanel, lobby.fight, fightCallers, fightPopups, customTheme.secondary)}

          {/* Bottom Interactive Controls (Extracted Artwork Layers): Gear -> Settings, Start -> Game, Back -> Stories */}
          {ls.gearBtn && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenAdmin();
              }}
              onMouseEnter={() => sfx.hover()}
              data-no-click-sfx="true"
              aria-label="הגדרות"
              data-testid="lobby-admin-btn"
              className={btnCls}
              style={{
                left: ls.gearBtn.left,
                top: ls.gearBtn.top,
                width: ls.gearBtn.width,
                height: ls.gearBtn.height,
              }}
            >
              {customTheme.assets[ls.gearBtn.layerKey] && (
                <img
                  src={customTheme.assets[ls.gearBtn.layerKey]}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 w-full h-full object-fill"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sfx.click();
              onStartGame();
            }}
            onMouseEnter={() => sfx.hover()}
            data-no-click-sfx="true"
            aria-label="התחל משחק"
            data-testid="start-game-btn"
            className={btnCls}
            style={{
              left: ls.startBtn.left,
              top: ls.startBtn.top,
              width: ls.startBtn.width,
              height: ls.startBtn.height,
            }}
          >
            {customTheme.assets[ls.startBtn.layerKey] && (
              <img
                src={customTheme.assets[ls.startBtn.layerKey]}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 w-full h-full object-fill"
              />
            )}
            <span
              className={`relative z-10 font-display font-black tracking-wider ${
                customTheme.id === 'custom-3' ? 'text-[#08070E]' : 'text-white'
              }`}
              style={{
                fontSize: 'clamp(1rem, 2.1vw, 1.85rem)',
                textShadow:
                  customTheme.id === 'custom-3'
                    ? 'none'
                    : `0 2px 10px rgba(0,0,0,0.96), 0 0 18px ${customTheme.accent}`,
              }}
            >
              התחל משחק
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.click();
              onBack();
            }}
            onMouseEnter={() => sfx.hover()}
            data-no-click-sfx="true"
            aria-label="חזרה"
            data-testid="lobby-back-btn"
            className={btnCls}
            style={{
              left: ls.backBtn.left,
              top: ls.backBtn.top,
              width: ls.backBtn.width,
              height: ls.backBtn.height,
            }}
          >
            {customTheme.assets[ls.backBtn.layerKey] && (
              <img
                src={customTheme.assets[ls.backBtn.layerKey]}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 w-full h-full object-fill"
              />
            )}
          </button>
        </div>

        {/* Hidden Dev Simulator (Toggled ONLY via 'D' key) */}
        {showSimulator && (
          <div
            dir="rtl"
            data-testid="lobby-hidden-simulator"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 soft-glass-dark rounded-full px-4 py-2 flex items-center gap-2.5 shadow-2xl"
          >
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(1)} data-testid="sim-join-1" className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white">+1</button>
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(5)} data-testid="sim-join-5" className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white">+5</button>
            <button type="button" onClick={onResetSession} className="p-1.5 rounded-full hover:bg-rose-500/20 text-slate-300" title="איפוס"><RotateCcw className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>
    );
  }

  if (isGlass3D) {
    return (
      <div
        data-testid="screen-lobby"
        className="min-h-screen relative flex flex-col justify-between overflow-hidden select-none glass3d-stage-bg"
      >
        {storyLobbyImage && (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <img src={storyLobbyImage} alt="רקע לובי" className="w-full h-full object-cover opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#05060d]/80 via-[#0b0f22]/70 to-[#05060d]/95" />
          </div>
        )}
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" style={{ perspective: '1000px' }}>
          <div className="absolute inset-x-[-20%] bottom-[-12%] h-[42vh] glass3d-floor-grid opacity-45" />
        </div>

        {/* Back Button Top-Right */}
        <div className="fixed top-6 right-6 z-30">
          <button
            type="button"
            onClick={onBack}
            data-no-click-sfx="true"
            aria-label="חזרה"
            data-testid="lobby-back-btn"
            className="glass3d-btn rounded-2xl w-12 h-12 flex items-center justify-center text-white/80 hover:text-white"
          >
            <ArrowRight className="w-5 h-5" strokeWidth={2} />
          </button>
        </div>

        <main className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 pt-12 pb-10 sm:pt-14 sm:pb-12">
          {/* TOP: Floating 3D Obsidian Frosted-Glass Dial-In Telemetry HUD */}
          <div className="flex flex-col items-center gap-4 text-center w-full max-w-4xl">
            <div className="glass3d-panel rounded-full px-6 py-2 inline-flex items-center gap-2.5 border-[#22d3ee]/40">
              <span className="w-2.5 h-2.5 rounded-full bg-[#22d3ee] shadow-[0_0_12px_#22d3ee] animate-pulse" />
              <span className="glass3d-heading text-sm sm:text-base text-white/95">
                חייגו עכשיו להצטרפות למשחק
              </span>
            </div>

            <div className="relative w-full max-w-3xl glass3d-panel rounded-3xl px-8 sm:px-14 py-5 overflow-hidden">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-1/3 glass3d-specular-sweep opacity-50" />
              <div
                dir="ltr"
                data-testid="lobby-phone-number"
                className="relative z-10 text-5xl sm:text-7xl md:text-8xl lg:text-[6.2rem] font-hud font-black tracking-[0.07em] tabular-nums select-all leading-none text-white drop-shadow-[0_0_28px_rgba(34,211,238,0.45)]"
              >
                {settings?.phoneNumber || '077-800-5590'}
              </div>
            </div>

            {settings?.ivrPrompt && (
              <p className="max-w-2xl text-base sm:text-lg text-white/85 font-semibold clean-shadow">
                {settings.ivrPrompt}
              </p>
            )}
          </div>

          {/* MIDDLE: Symmetrical 3D Frosted-Glass Team Telemetry Pods */}
          <div dir="ltr" className="w-full max-w-4xl grid grid-cols-2 gap-6 sm:gap-12 my-auto py-6">
            {/* LEFT: קליק Cyan Glass Pod */}
            <div
              dir="rtl"
              className="relative glass3d-panel rounded-3xl p-6 sm:p-8 flex flex-col items-center gap-3 border-t-2 border-t-[#22d3ee]/80"
            >
              <div className="pointer-events-none absolute -top-10 left-1/2 w-0 h-0 z-30">
                {clickPopups.map((popup) => (
                  <div
                    key={popup.uid}
                    dir="ltr"
                    data-testid="caller-join-popup-click"
                    style={{ left: `${popup.dx}px` }}
                    className="absolute top-0 whitespace-nowrap animate-caller-pop glass3d-panel rounded-full px-3.5 py-1.5 border-[#22d3ee]/70 text-xs sm:text-sm font-bold text-[#a5f3fc] flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]" />
                    <span>+{popup.label}</span>
                  </div>
                ))}
              </div>
              <span className="glass3d-heading text-4xl sm:text-5xl md:text-6xl text-[#67e8f9] drop-shadow-[0_0_22px_rgba(34,211,238,0.65)]">
                קליק
              </span>
              <span
                key={`count-click-${clickPulse}`}
                data-testid="lobby-click-count"
                className={`text-6xl sm:text-8xl font-hud font-black text-white tabular-nums leading-none ${
                  clickPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.click}
              </span>
            </div>

            {/* RIGHT: פייט Violet Glass Pod */}
            <div
              dir="rtl"
              className="relative glass3d-panel rounded-3xl p-6 sm:p-8 flex flex-col items-center gap-3 border-t-2 border-t-[#a855f7]/80"
            >
              <div className="pointer-events-none absolute -top-10 left-1/2 w-0 h-0 z-30">
                {fightPopups.map((popup) => (
                  <div
                    key={popup.uid}
                    dir="ltr"
                    data-testid="caller-join-popup-fight"
                    style={{ left: `${popup.dx}px` }}
                    className="absolute top-0 whitespace-nowrap animate-caller-pop glass3d-panel rounded-full px-3.5 py-1.5 border-[#a855f7]/70 text-xs sm:text-sm font-bold text-[#e9d5ff] flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#a855f7] shadow-[0_0_8px_#a855f7]" />
                    <span>+{popup.label}</span>
                  </div>
                ))}
              </div>
              <span className="glass3d-heading text-4xl sm:text-5xl md:text-6xl text-[#d8b4fe] drop-shadow-[0_0_22px_rgba(168,85,247,0.65)]">
                פייט
              </span>
              <span
                key={`count-fight-${fightPulse}`}
                data-testid="lobby-fight-count"
                className={`text-6xl sm:text-8xl font-hud font-black text-white tabular-nums leading-none ${
                  fightPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.fight}
              </span>
            </div>
          </div>

          {/* BOTTOM: Dimensional Glass Launch CTA + Connected Telemetry Pill */}
          <div className="w-full flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={onStartGame}
              data-no-click-sfx="true"
              aria-label="התחל משחק"
              data-testid="start-game-btn"
              className="glass3d-btn rounded-2xl px-14 sm:px-20 py-4 sm:py-5 border-[#22d3ee]/60 shadow-[0_20px_50px_rgba(0,0,0,0.75),0_0_34px_rgba(34,211,238,0.32)] flex items-center gap-4"
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-1/3 glass3d-specular-sweep" />
              <span className="relative z-10 w-10 h-10 rounded-xl bg-gradient-to-br from-[#22d3ee] to-[#a855f7] text-[#05060d] flex items-center justify-center shadow-[0_0_18px_rgba(34,211,238,0.65)]">
                <Play className="w-5 h-5 fill-[#05060d]" />
              </span>
              <span className="relative z-10 glass3d-heading text-2xl sm:text-3xl text-white">
                התחל משחק
              </span>
            </button>

            <div dir="ltr" className="glass3d-panel rounded-full px-6 py-1.5 text-sm font-hud font-bold tracking-[0.2em] text-white/75">
              TOTAL CONNECTED: <span className="text-[#67e8f9] font-black">{lobby.total}</span>
            </div>
          </div>
        </main>

        {showSimulator && (
          <div
            dir="rtl"
            data-testid="lobby-hidden-simulator"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 glass3d-panel rounded-full px-4 py-2 flex items-center gap-2.5"
          >
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(1)} data-testid="sim-join-1" className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white">+1</button>
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(5)} data-testid="sim-join-5" className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white">+5</button>
            <button type="button" onClick={onResetSession} className="p-1.5 rounded-full hover:bg-rose-500/20 text-white/80" title="איפוס"><RotateCcw className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>
    );
  }

  if (isArcade) {
    return (
      <div
        data-testid="screen-lobby"
        className="min-h-screen relative flex flex-col justify-between overflow-hidden select-none arcade-arena-bg"
      >
        {storyLobbyImage && (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <img src={storyLobbyImage} alt="רקע לובי" className="w-full h-full object-cover opacity-40" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0b0a14]/85 via-[#16102b]/75 to-[#08070e]/95" />
          </div>
        )}
        <div className="pointer-events-none fixed inset-0 z-[1] arcade-grid-overlay opacity-60" />

        {/* Back Button Top-Right */}
        <div className="fixed top-6 right-6 z-30">
          <button
            type="button"
            onClick={onBack}
            data-no-click-sfx="true"
            aria-label="חזרה"
            data-testid="lobby-back-btn"
            className="arcade-skew bg-[#08070e] hover:bg-white text-white hover:text-black border border-white/25 px-4 py-2.5 transition-all"
          >
            <ArrowRight className="w-5 h-5 arcade-unskew" strokeWidth={2.2} />
          </button>
        </div>

        <main className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 pt-10 pb-10 sm:pt-12 sm:pb-12">
          {/* TOP: Angular Double-Bordered Event Header HUD Card for Phone Number */}
          <div className="flex flex-col items-center gap-3 text-center w-full max-w-4xl">
            <div className="arcade-skew bg-[#b81dff] text-white px-6 py-1 shadow-[0_0_20px_rgba(184,29,255,0.65)]">
              <span className="arcade-unskew flex items-center gap-2 text-sm sm:text-base font-black italic tracking-wider">
                <PhoneCall className="w-4 h-4" />
                <span>חייגו עכשיו להצטרפות למשחק</span>
              </span>
            </div>

            <div className="relative w-full max-w-3xl arcade-chamfer bg-[#08070e]/90 border-2 border-[#00f0ff]/80 px-6 sm:px-12 py-4 shadow-[0_0_36px_rgba(0,240,255,0.28),0_0_60px_rgba(184,29,255,0.25)]">
              <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-[#00f0ff]" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-3 bg-[#ff007f]" />
              <div
                dir="ltr"
                data-testid="lobby-phone-number"
                className="arcade-num text-5xl sm:text-7xl md:text-8xl lg:text-[6.2rem] text-white tracking-[0.06em] select-all leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]"
              >
                {settings?.phoneNumber || '077-800-5590'}
              </div>
            </div>

            {settings?.ivrPrompt && (
              <div className="arcade-skew bg-[#08070e] border border-white/20 px-6 py-2 max-w-2xl">
                <p className="arcade-unskew text-sm sm:text-base text-white font-bold tracking-wide">
                  {settings.ivrPrompt}
                </p>
              </div>
            )}
          </div>

          {/* MIDDLE: Two Symmetrical Sharp Asphalt Garage Stat Cards (Left = קליק Cyan, Right = פייט Magenta) */}
          <div dir="ltr" className="w-full max-w-4xl grid grid-cols-2 gap-6 sm:gap-12 my-auto py-6">
            {/* LEFT: קליק (#00F0FF) */}
            <div
              dir="rtl"
              className="relative arcade-chamfer bg-[#0c0a18]/90 border border-white/20 border-t-[5px] border-t-[#00f0ff] p-6 sm:p-8 flex flex-col items-center gap-3 shadow-[0_18px_45px_rgba(0,0,0,0.75)]"
            >
              <div className="pointer-events-none absolute -top-9 left-1/2 w-0 h-0 z-30">
                {clickPopups.map((popup) => (
                  <div
                    key={popup.uid}
                    dir="ltr"
                    data-testid="caller-join-popup-click"
                    style={{ left: `${popup.dx}px` }}
                    className="absolute top-0 whitespace-nowrap animate-caller-pop arcade-skew bg-[#00f0ff] text-black px-3 py-1 text-xs sm:text-sm font-black shadow-[0_0_20px_rgba(0,240,255,0.8)]"
                  >
                    <span className="arcade-unskew block">+{popup.label}</span>
                  </div>
                ))}
              </div>

              <span className="arcade-title text-4xl sm:text-5xl md:text-6xl text-[#00f0ff] drop-shadow-[0_0_18px_rgba(0,240,255,0.65)]">
                קליק
              </span>
              <div className="w-full h-[2px] bg-gradient-to-r from-transparent via-[#00f0ff]/60 to-transparent" />
              <span
                key={`count-click-${clickPulse}`}
                data-testid="lobby-click-count"
                className={`arcade-num text-7xl sm:text-8xl md:text-9xl text-white leading-none ${
                  clickPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.click}
              </span>
            </div>

            {/* RIGHT: פייט (#FF007F) */}
            <div
              dir="rtl"
              className="relative arcade-chamfer bg-[#0c0a18]/90 border border-white/20 border-t-[5px] border-t-[#ff007f] p-6 sm:p-8 flex flex-col items-center gap-3 shadow-[0_18px_45px_rgba(0,0,0,0.75)]"
            >
              <div className="pointer-events-none absolute -top-9 left-1/2 w-0 h-0 z-30">
                {fightPopups.map((popup) => (
                  <div
                    key={popup.uid}
                    dir="ltr"
                    data-testid="caller-join-popup-fight"
                    style={{ left: `${popup.dx}px` }}
                    className="absolute top-0 whitespace-nowrap animate-caller-pop arcade-skew bg-[#ff007f] text-white px-3 py-1 text-xs sm:text-sm font-black shadow-[0_0_20px_rgba(255,0,127,0.8)]"
                  >
                    <span className="arcade-unskew block">+{popup.label}</span>
                  </div>
                ))}
              </div>

              <span className="arcade-title text-4xl sm:text-5xl md:text-6xl text-[#ff007f] drop-shadow-[0_0_18px_rgba(255,0,127,0.65)]">
                פייט
              </span>
              <div className="w-full h-[2px] bg-gradient-to-r from-transparent via-[#ff007f]/60 to-transparent" />
              <span
                key={`count-fight-${fightPulse}`}
                data-testid="lobby-fight-count"
                className={`arcade-num text-7xl sm:text-8xl md:text-9xl text-white leading-none ${
                  fightPulse > 0 ? 'animate-counter-pop' : ''
                }`}
              >
                {lobby.fight}
              </span>
            </div>
          </div>

          {/* BOTTOM: High-Contrast CTA Yellow Skewed "התחל משחק" + Pitch-Black Lime Connected Pill */}
          <div className="w-full flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={onStartGame}
              data-no-click-sfx="true"
              aria-label="התחל משחק"
              data-testid="start-game-btn"
              className="arcade-cta-yellow px-14 sm:px-20 py-4 sm:py-5 flex items-center gap-4"
            >
              <span className="arcade-unskew flex items-center gap-3">
                <Play className="w-7 h-7 fill-black text-black" />
                <span className="text-2xl sm:text-3xl font-black italic tracking-wider">
                  התחל משחק
                </span>
              </span>
            </button>

            <div
              dir="ltr"
              className="arcade-skew bg-[#08070e] border border-white/20 px-6 py-1.5"
            >
              <span className="arcade-unskew block text-sm sm:text-base font-black tracking-[0.2em] text-white/80">
                TOTAL CONNECTED:{' '}
                <span className="text-[#b2ff00] text-lg font-black">{lobby.total}</span>
              </span>
            </div>
          </div>
        </main>

        {/* Hidden Dev Simulator ('D' key) */}
        {showSimulator && (
          <div
            dir="rtl"
            data-testid="lobby-hidden-simulator"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-[#08070e]/95 border border-white/25 px-4 py-2 flex items-center gap-2.5 shadow-2xl"
          >
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(1)} data-testid="sim-join-1" className="px-3 py-1.5 bg-white/10 hover:bg-[#ffe600] hover:text-black text-xs font-black text-white transition-all">
              +1
            </button>
            <button type="button" disabled={simLoading} onClick={() => handleSimJoin(5)} data-testid="sim-join-5" className="px-3 py-1.5 bg-white/10 hover:bg-[#ffe600] hover:text-black text-xs font-black text-white transition-all">
              +5
            </button>
            <button type="button" onClick={onResetSession} className="p-1.5 hover:bg-[#e6192e] text-white transition-all" title="איפוס">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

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
          <div className="inline-flex items-center gap-3 px-6 py-2 rounded-full bg-white/[0.08] ring-1 ring-[#22d3ee]/50 backdrop-blur-md shadow-[0_0_24px_rgba(34,211,238,0.2)]">
            <PhoneCall className="w-5 h-5 text-[#22d3ee] animate-pulse" />
            <span className="text-base sm:text-lg font-display font-black tracking-wider text-white">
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
            <p className="max-w-3xl text-base sm:text-lg text-white/90 font-lobby font-bold tracking-wide clean-shadow">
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
            className="text-sm sm:text-base font-lobby font-bold tracking-[0.2em] text-white/75 uppercase"
          >
            TOTAL CONNECTED: <span className="text-[#67e8f9] font-black">{lobby.total}</span>
          </div>
        </div>
      </main>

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
