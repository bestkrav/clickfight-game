import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Volume2,
  VolumeX,
  FastForward,
  TimerOff,
  Home,
  RotateCcw,
} from 'lucide-react';
import TeamViewport from './TeamViewport.jsx';
import Screen5WinnerOverlay from './Screen5WinnerOverlay.jsx';
import { socket, api } from '../api.js';
import { sfx } from '../soundEffects.js';
import { DEFAULT_VIDEO_DISPLAY, getVideoDisplayStyle } from '../videoDisplay.js';

export default function Screen4SplitGame({
  story,
  settings,
  votes,
  videoBlobMap,
  holdPlayback = false,
  onReady,
  onLoadProgress,
  onVideoDisplayChange,
  onPlayAgain,
  onBackToHome,
}) {
  const [winner, setWinner] = useState(null); // null | 'click' | 'fight' | 'tie'
  const winnerRef = useRef(null);
  winnerRef.current = winner;
  const pendingWinRef = useRef({ team: null, timer: null });
  const [masterMuted, setMasterMuted] = useState(false);
  const [leadingTeam, setLeadingTeam] = useState('click'); // Sticky leader: never flips when trailing team catches up!
  const [manualAudioTeam, setManualAudioTeam] = useState(null); // null = smart auto | 'click' | 'fight'
  const [showSimulator, setShowSimulator] = useState(false); // Hidden by default; toggle with 'D'
  const [showDisplayControls, setShowDisplayControls] = useState(false);
  const [gameKey, setGameKey] = useState(1);
  const [simCommand, setSimCommand] = useState(null);
  const [teamStatuses, setTeamStatuses] = useState({ click: null, fight: null });

  // Respect master mute toggle for gameplay SFX, restoring unmuted on exit
  useEffect(() => {
    sfx.setMuted(masterMuted);
    return () => sfx.setMuted(false);
  }, [masterMuted]);

  // Live Audience Vote SFX: crisp, throttled digital pop whenever a live vote arrives
  useEffect(() => {
    const onIvrEvent = (evt) => {
      if (winner || masterMuted) return;
      if (evt?.type === 'vote') {
        sfx.liveVote(evt.meta?.team, evt.meta?.choice);
      }
    };
    socket.on('ivr:event', onIvrEvent);
    return () => {
      socket.off('ivr:event', onIvrEvent);
    };
  }, [winner, masterMuted]);

  // Configurable opening team-side intro ("קליק" on left, "פייט" on right)
  const teamIntroDurationSec = Math.max(0, Number(settings?.teamIntroDuration ?? 4));
  const [showTeamIntro, setShowTeamIntro] = useState(teamIntroDurationSec > 0 && !holdPlayback);
  const [teamIntroExiting, setTeamIntroExiting] = useState(false);

  useEffect(() => {
    if (winner || teamIntroDurationSec <= 0 || holdPlayback) {
      setShowTeamIntro(false);
      setTeamIntroExiting(false);
      return;
    }
    setShowTeamIntro(true);
    setTeamIntroExiting(false);
    const totalMs = Math.round(teamIntroDurationSec * 1000);
    const fadeStartMs = Math.max(200, totalMs - 650);
    const fadeTimer = setTimeout(() => setTeamIntroExiting(true), fadeStartMs);
    const hideTimer = setTimeout(() => setShowTeamIntro(false), totalMs);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [gameKey, winner, teamIntroDurationSec, holdPlayback]);

  const holdPlaybackRef = useRef(holdPlayback);
  holdPlaybackRef.current = holdPlayback;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadProgressRef.current = onLoadProgress;
  const initialReadyReportedRef = useRef(false);

  const firstSceneHasVideo = Boolean(
    story?.scenes?.[0]?.mainVideo || story?.scenes?.[0]?.actionVideoUrl
  );

  // If Scene 0 has no mainVideo uploaded, report ready immediately so the transition loader lifts
  useEffect(() => {
    if (!firstSceneHasVideo && !initialReadyReportedRef.current) {
      initialReadyReportedRef.current = true;
      onReadyRef.current?.();
    }
  }, [firstSceneHasVideo]);

  // Live volume controls initialized from persisted settings.json
  const [duckingVol, setDuckingVol] = useState(() => Number(settings?.duckingVolume ?? 0.35));
  const [clickMaxVol, setClickMaxVol] = useState(() => Number(settings?.clickVolume ?? 1.0));
  const [fightMaxVol, setFightMaxVol] = useState(() => Number(settings?.fightVolume ?? 1.0));

  useEffect(() => {
    if (settings?.duckingVolume !== undefined) setDuckingVol(Number(settings.duckingVolume));
    if (settings?.clickVolume !== undefined) setClickMaxVol(Number(settings.clickVolume));
    if (settings?.fightVolume !== undefined) setFightMaxVol(Number(settings.fightVolume));
  }, [settings?.duckingVolume, settings?.clickVolume, settings?.fightVolume]);

  const cmdCounterRef = useRef(0);
  const syncBarrierRef = useRef({ click: null, fight: null });

  // Sticky Leader Progression Tracker:
  // Updates ONLY when one team strictly pulls ahead (higher sceneIndex, or 'outcome' ahead of 'main' on same scene).
  // When the trailing team catches up to the exact same scene & phase, leadingTeam stays locked (NO flip!).
  useEffect(() => {
    if (winner) return;
    const c = teamStatuses.click;
    const f = teamStatuses.fight;
    if (!c || !f) return;

    if (c.sceneIndex > f.sceneIndex) {
      setLeadingTeam('click');
    } else if (f.sceneIndex > c.sceneIndex) {
      setLeadingTeam('fight');
    } else if (c.phase === 'outcome' && f.phase === 'main') {
      setLeadingTeam('click');
    } else if (f.phase === 'outcome' && c.phase === 'main') {
      setLeadingTeam('fight');
    }
  }, [
    winner,
    teamStatuses.click?.sceneIndex,
    teamStatuses.click?.phase,
    teamStatuses.fight?.sceneIndex,
    teamStatuses.fight?.phase,
  ]);

  // Compute Smart Audio Focus, Smart Ducking, and Peak Moment Boost
  const audioState = useMemo(() => {
    const c = teamStatuses.click;
    const f = teamStatuses.fight;
    const trailingTeam = leadingTeam === 'click' ? 'fight' : 'click';

    const sameSceneAndVideo = Boolean(
      c &&
        f &&
        c.sceneIndex === f.sceneIndex &&
        c.phase === f.phase &&
        c.videoUrl &&
        c.videoUrl === f.videoUrl
    );

    let activeAudioTeam = winner || manualAudioTeam || leadingTeam;
    let peakBoostActive = false;
    let clickMult = 0;
    let fightMult = 0;

    if (winner) {
      clickMult = winner === 'click' ? 1 : 0;
      fightMult = winner === 'fight' ? 1 : 0;
    } else if (manualAudioTeam) {
      if (sameSceneAndVideo) {
        clickMult = manualAudioTeam === 'click' ? 1 : 0;
        fightMult = manualAudioTeam === 'fight' ? 1 : 0;
      } else {
        clickMult = manualAudioTeam === 'click' ? 1 : duckingVol;
        fightMult = manualAudioTeam === 'fight' ? 1 : duckingVol;
      }
    } else if (sameSceneAndVideo) {
      // Same scene & video: keep locked on leadingTeam at full volume, mute other to prevent echo
      activeAudioTeam = leadingTeam;
      clickMult = leadingTeam === 'click' ? 1 : 0;
      fightMult = leadingTeam === 'fight' ? 1 : 0;
    } else {
      // Diverged (different videos)
      const leadSt = leadingTeam === 'click' ? c : f;
      const trailSt = trailingTeam === 'click' ? c : f;

      // Peak Moment Boost: whenever trailingTeam plays an outcome clip (failure / choice1 / choice2),
      // temporarily boost trailingTeam to 1.0 and duck leadingTeam to duckingVol
      if (trailSt?.phase === 'outcome' && leadSt?.phase !== 'outcome') {
        peakBoostActive = true;
        activeAudioTeam = trailingTeam;
        clickMult = trailingTeam === 'click' ? 1 : duckingVol;
        fightMult = trailingTeam === 'fight' ? 1 : duckingVol;
      } else {
        activeAudioTeam = leadingTeam;
        clickMult = leadingTeam === 'click' ? 1 : duckingVol;
        fightMult = leadingTeam === 'fight' ? 1 : duckingVol;
      }
    }

    const clickVolume = masterMuted ? 0 : Math.max(0, Math.min(1, clickMult * clickMaxVol));
    const fightVolume = masterMuted ? 0 : Math.max(0, Math.min(1, fightMult * fightMaxVol));

    return {
      activeAudioTeam,
      leadingTeam,
      peakBoostActive,
      sameSceneAndVideo,
      clickVolume,
      fightVolume,
      clickMuted: clickVolume <= 0.001,
      fightMuted: fightVolume <= 0.001,
    };
  }, [
    teamStatuses.click,
    teamStatuses.fight,
    leadingTeam,
    winner,
    manualAudioTeam,
    masterMuted,
    duckingVol,
    clickMaxVol,
    fightMaxVol,
  ]);

  const audioStateRef = useRef(audioState);
  audioStateRef.current = audioState;

  const applyAudioAndPlay = useCallback((item) => {
    if (!item?.videoEl) return;
    const st = audioStateRef.current;
    const isClickTeam = item.team === 'click';
    const shouldMute = isClickTeam ? st.clickMuted : st.fightMuted;
    const targetVol = isClickTeam ? st.clickVolume : st.fightVolume;

    try {
      item.videoEl.currentTime = 0;
    } catch {}
    item.videoEl.muted = shouldMute;
    item.videoEl.volume = shouldMute ? 0 : targetVol;

    const p = item.videoEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        item.videoEl.muted = true;
        item.videoEl.play().catch(() => {});
      });
    }
  }, []);

  const startSingleEntry = useCallback(
    (item) => {
      if (!item || item.started || item.cancelled) return;
      item.started = true;
      requestAnimationFrame(() => {
        if (item.cancelled) return;
        applyAudioAndPlay(item);
      });
    },
    [applyAudioAndPlay]
  );

  const startPairEntries = useCallback(
    (a, b) => {
      if (!a || !b || a.started || b.started || a.cancelled || b.cancelled) return;
      a.started = true;
      b.started = true;
      requestAnimationFrame(() => {
        if (a.cancelled || b.cancelled) return;
        applyAudioAndPlay(a);
        applyAudioAndPlay(b);
      });
    },
    [applyAudioAndPlay]
  );

  // Release any Scene 0 lockstep videos waiting behind the TransitionLoader the instant holdPlayback clears
  useEffect(() => {
    if (holdPlayback) return;
    const c = syncBarrierRef.current.click;
    const f = syncBarrierRef.current.fight;
    const bothPendingSame =
      c && f && !c.cancelled && !f.cancelled && !c.started && !f.started && c.syncKey === f.syncKey;

    if (bothPendingSame && c.ready && f.ready) {
      startPairEntries(c, f);
      return;
    }
    if (c && !c.cancelled && !c.started && c.ready && !c.forcePairSync) {
      startSingleEntry(c);
    }
    if (f && !f.cancelled && !f.started && f.ready && !f.forcePairSync) {
      startSingleEntry(f);
    }
  }, [holdPlayback, startPairEntries, startSingleEntry]);

  /**
   * Lockstep Synchronization Coordinator:
   * Waits for readyState >= 3 (canplay) on both videos when starting together, notifies the TransitionLoader
   * when Scene 0 is decoded for both teams, resets currentTime = 0, applies exact Smart Audio volume/mute,
   * and calls .play() in the same requestAnimationFrame once the screen is revealed.
   */
  const handleRequestSyncPlay = useCallback(
    (team, { syncKey, videoEl, forcePairSync }) => {
      const otherTeam = team === 'click' ? 'fight' : 'click';
      const entry = {
        team,
        syncKey,
        videoEl,
        ready: false,
        started: false,
        cancelled: false,
        forcePairSync,
      };
      syncBarrierRef.current[team] = entry;

      const tryFlush = () => {
        if (entry.cancelled || entry.started || !entry.ready) return;
        const other = syncBarrierRef.current[otherTeam];
        const samePendingVideo =
          other && !other.cancelled && !other.started && other.syncKey === entry.syncKey;

        if (entry.forcePairSync || samePendingVideo) {
          if (samePendingVideo && other.ready) {
            if (entry.forcePairSync && !initialReadyReportedRef.current) {
              initialReadyReportedRef.current = true;
              onLoadProgressRef.current?.(94);
              onReadyRef.current?.();
            }
            if (holdPlaybackRef.current) return;
            startPairEntries(entry, other);
          } else if (entry.forcePairSync && !initialReadyReportedRef.current) {
            onLoadProgressRef.current?.(62);
          }
          return;
        }

        if (holdPlaybackRef.current) return;
        startSingleEntry(entry);
      };

      const markReady = () => {
        if (entry.cancelled || entry.ready) return;
        entry.ready = true;
        tryFlush();
      };

      if (videoEl.readyState >= 3) {
        Promise.resolve().then(markReady);
      } else {
        videoEl.addEventListener('canplay', markReady, { once: true });
        videoEl.addEventListener('canplaythrough', markReady, { once: true });
        videoEl.addEventListener('error', markReady, { once: true });
      }

      // Resilient sync fallback:
      // - Initial Scene 0 behind TransitionLoader gets up to 4.5s for pair lockstep.
      // - Mid-game transitions wait at most 1.1s for the other team before starting independently
      //   so a brief buffer on one side NEVER freezes both screens!
      const fallbackMs = forcePairSync && holdPlaybackRef.current ? 4500 : 1100;
      const fallbackTimer = setTimeout(() => {
        if (entry.cancelled || entry.started) return;
        entry.ready = true;
        if (entry.forcePairSync && !initialReadyReportedRef.current) {
          initialReadyReportedRef.current = true;
          onReadyRef.current?.();
        }
        if (holdPlaybackRef.current) return;
        const other = syncBarrierRef.current[otherTeam];
        if (other && !other.cancelled && !other.started && other.syncKey === entry.syncKey && other.ready) {
          startPairEntries(entry, other);
        } else {
          // Start this team smoothly without blocking on a buffering partner
          startSingleEntry(entry);
        }
      }, fallbackMs);

      return () => {
        entry.cancelled = true;
        clearTimeout(fallbackTimer);
        videoEl.removeEventListener('canplay', markReady);
        videoEl.removeEventListener('canplaythrough', markReady);
        videoEl.removeEventListener('error', markReady);
        if (syncBarrierRef.current[team] === entry) {
          syncBarrierRef.current[team] = null;
        }
      };
    },
    [startPairEntries, startSingleEntry]
  );

  const handleResetTeamVotes = useCallback((team, sceneIndex) => {
    socket.emit('team:resetVotes', { team, sceneIndex });
  }, []);

  const handleCloseTeamVoting = useCallback((team) => {
    socket.emit('team:closeVoting', { team });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingWinRef.current.timer) {
        clearTimeout(pendingWinRef.current.timer);
      }
    };
  }, []);

  // Simultaneous-finish tie detector (350ms window so two lockstep videos ending together result in a fair Tie)
  const handleTeamWin = useCallback((winningTeam) => {
    if (winnerRef.current) return;
    const pending = pendingWinRef.current;

    if (pending.team && pending.team !== winningTeam) {
      if (pending.timer) clearTimeout(pending.timer);
      pendingWinRef.current = { team: null, timer: null };
      setWinner('tie');
      return;
    }

    if (pending.team === winningTeam) return;

    const timer = setTimeout(() => {
      pendingWinRef.current = { team: null, timer: null };
      setWinner((prev) => prev || winningTeam);
    }, 350);

    pendingWinRef.current = { team: winningTeam, timer };
  }, []);

  const handleStatusChange = useCallback((team, status) => {
    setTeamStatuses((prev) => ({ ...prev, [team]: status }));
  }, []);

  const triggerSimVote = useCallback((team, choice, count = 1) => {
    if (count === 1) {
      socket.emit('simulator:vote', { team, choice });
    } else {
      api.simulatorVote(team, choice, count).catch(console.error);
    }
  }, []);

  const triggerSimCommand = useCallback((type, targetTeam = 'both') => {
    cmdCounterRef.current += 1;
    setSimCommand({ id: cmdCounterRef.current, type, targetTeam });
  }, []);

  const handleRestartGame = useCallback(() => {
    if (pendingWinRef.current.timer) {
      clearTimeout(pendingWinRef.current.timer);
    }
    pendingWinRef.current = { team: null, timer: null };
    setWinner(null);
    setLeadingTeam('click');
    setManualAudioTeam(null);
    syncBarrierRef.current = { click: null, fight: null };
    socket.emit('team:resetVotes', { team: 'click', sceneIndex: 0 });
    socket.emit('team:resetVotes', { team: 'fight', sceneIndex: 0 });
    setGameKey((k) => k + 1);
  }, []);

  // Silent host keyboard shortcuts:
  // Q/W = Click votes | O/P = Fight votes | D = Dev Simulator | A (or Hebrew ש) = Manual Audio Focus toggle
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (winner) return;

      const key = e.key.toLowerCase();
      if (key === 'q' || key === '/') {
        triggerSimVote('click', 1, 1);
      } else if (key === 'w' || key === "'") {
        triggerSimVote('click', 2, 1);
      } else if (key === 'o' || key === 'ם') {
        triggerSimVote('fight', 1, 1);
      } else if (key === 'p' || key === 'פ') {
        triggerSimVote('fight', 2, 1);
      } else if (key === 'd' || key === 'ג') {
        setShowSimulator((v) => !v);
      } else if (key === 'a' || key === 'ש') {
        setManualAudioTeam((prev) => {
          const current = prev || audioStateRef.current.activeAudioTeam;
          return current === 'click' ? 'fight' : 'click';
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [winner, triggerSimVote]);

  const fightStyle = {
    width: winner === null || winner === 'tie' ? '50%' : winner === 'fight' ? '100%' : '0%',
  };

  const clickStyle = {
    width: winner === null || winner === 'tie' ? '50%' : winner === 'click' ? '100%' : '0%',
  };

  const fightClasses =
    winner === 'tie'
      ? 'opacity-90 scale-[1.03] brightness-110 pointer-events-none'
      : winner === null || winner === 'fight'
      ? 'opacity-100 blur-0 scale-100'
      : 'opacity-0 blur-2xl scale-95 grayscale pointer-events-none';

  const clickClasses =
    winner === 'tie'
      ? 'opacity-90 scale-[1.03] brightness-110 pointer-events-none'
      : winner === null || winner === 'click'
      ? 'opacity-100 blur-0 scale-100'
      : 'opacity-0 blur-2xl scale-95 grayscale pointer-events-none';

  const videoDisplayStyle = useMemo(
    () => getVideoDisplayStyle(settings),
    [settings?.videoScale, settings?.videoOffsetX, settings?.videoOffsetY, settings?.videoFitMode]
  );

  const formatStatus = (st) => {
    if (!st) return '';
    const stateTag = st.phase === 'main' ? (st.votingActive ? 'vote' : 'main') : st.phase;
    return ` (${st.sceneIndex + 1}/${st.totalScenes} ${stateTag})`;
  };

  return (
    <div
      data-testid="screen-game"
      data-audio-focus={audioState.activeAudioTeam}
      data-leading-team={audioState.leadingTeam}
      data-peak-boost={String(audioState.peakBoostActive)}
      data-audio-mode={manualAudioTeam ? 'manual' : 'auto'}
      className="fixed inset-0 bg-black overflow-hidden"
    >
      {/* ===================== PURE EDGE-TO-EDGE SPLIT-SCREEN ARENA ===================== */}
      {/* LTR container guarantees Left = קליק (Click) and Right = פייט (Fight) */}
      <div dir="ltr" className="relative flex w-full h-full overflow-hidden">
        {/* LEFT HALF: קליק */}
        <div
          data-testid="viewport-click"
          style={clickStyle}
          className={`relative h-full min-w-0 shrink-0 bg-black overflow-hidden transition-all duration-700 ease-in-out ${clickClasses}`}
        >
          <TeamViewport
            key={`click-${gameKey}`}
            team="click"
            story={story}
            videoBlobMap={videoBlobMap}
            votes={votes.click}
            muted={audioState.clickMuted}
            volume={audioState.clickVolume}
            videoDisplayStyle={videoDisplayStyle}
            gameWinner={winner}
            simulatorCommand={simCommand}
            onRequestSyncPlay={handleRequestSyncPlay}
            onResetVotes={handleResetTeamVotes}
            onCloseVoting={handleCloseTeamVoting}
            onTeamWin={handleTeamWin}
            onStatusChange={handleStatusChange}
            onQuickVote={(t, c) => triggerSimVote(t, c, 1)}
          />

          {winner === 'click' && (
            <Screen5WinnerOverlay
              winner="click"
              story={story}
              videoBlobMap={videoBlobMap}
              muted={masterMuted}
              videoDisplayStyle={videoDisplayStyle}
              onPlayAgain={onPlayAgain}
              onBackToHome={onBackToHome}
            />
          )}
        </div>

        {/* MOVING LED SPLIT-SCREEN CENTER DIVIDER */}
        <div
          className={`relative z-30 shrink-0 transition-all duration-500 overflow-hidden ${
            winner ? 'w-0 opacity-0' : 'w-[2px] opacity-100 bg-white/15'
          }`}
        >
          {!winner && (
            <>
              <div className="absolute inset-0 bg-gradient-to-b from-[#22d3ee]/40 via-[#c084fc]/55 to-[#22d3ee]/40" />
              <div
                className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-[#67e8f9] to-transparent shadow-[0_0_16px_#22d3ee] animate-led-v"
                style={{ animationDuration: '5.5s' }}
              />
              <div
                className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-[#e879f9] to-transparent shadow-[0_0_16px_#c084fc] animate-led-v"
                style={{ animationDuration: '5.5s', animationDelay: '2.75s' }}
              />
            </>
          )}
        </div>

        {/* RIGHT HALF: פייט */}
        <div
          data-testid="viewport-fight"
          style={fightStyle}
          className={`relative h-full min-w-0 shrink-0 bg-black overflow-hidden transition-all duration-700 ease-in-out ${fightClasses}`}
        >
          <TeamViewport
            key={`fight-${gameKey}`}
            team="fight"
            story={story}
            videoBlobMap={videoBlobMap}
            votes={votes.fight}
            muted={audioState.fightMuted}
            volume={audioState.fightVolume}
            videoDisplayStyle={videoDisplayStyle}
            gameWinner={winner}
            simulatorCommand={simCommand}
            onRequestSyncPlay={handleRequestSyncPlay}
            onResetVotes={handleResetTeamVotes}
            onCloseVoting={handleCloseTeamVoting}
            onTeamWin={handleTeamWin}
            onStatusChange={handleStatusChange}
            onQuickVote={(t, c) => triggerSimVote(t, c, 1)}
          />

          {winner === 'fight' && (
            <Screen5WinnerOverlay
              winner="fight"
              story={story}
              videoBlobMap={videoBlobMap}
              muted={masterMuted}
              videoDisplayStyle={videoDisplayStyle}
              onPlayAgain={onPlayAgain}
              onBackToHome={onBackToHome}
            />
          )}
        </div>
        {/* FULL-SCREEN MERGED TIE OVERLAY (when both teams finish simultaneously) */}
        {winner === 'tie' && (
          <Screen5WinnerOverlay
            winner="tie"
            story={story}
            videoBlobMap={videoBlobMap}
            muted={masterMuted}
            videoDisplayStyle={videoDisplayStyle}
            onPlayAgain={onPlayAgain}
            onBackToHome={onBackToHome}
          />
        )}
      </div>
      {/* ===================== EXACT CYAN/PURPLE DOUBLE-TRIANGLE "VS" SHIELD HIGH ON CENTER DIVIDER ===================== */}
      {!winner && (
        <div
          dir="ltr"
          data-testid="center-team-header"
          className="pointer-events-none fixed top-1.5 sm:top-2.5 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center justify-center select-none"
        >
          <svg
            viewBox="0 0 200 168"
            aria-label="VS"
            className="w-[132px] sm:w-[156px] md:w-[178px] h-auto overflow-visible animate-vs-shield-glow"
          >
            <defs>
              {/* Cyan Left -> Purple/Magenta Right Shield Stroke Gradient */}
              <linearGradient id="vs-shield-stroke" x1="0%" y1="0%" x2="100%" y2="25%">
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="38%" stopColor="#67E8F9" />
                <stop offset="65%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#D946EF" />
              </linearGradient>

              {/* Dark Translucent Shield Interior Fill */}
              <linearGradient id="vs-shield-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(8, 26, 44, 0.88)" />
                <stop offset="50%" stopColor="rgba(12, 12, 32, 0.90)" />
                <stop offset="100%" stopColor="rgba(34, 12, 56, 0.88)" />
              </linearGradient>

              {/* Crisp High-Contrast VS Letter Fill Gradient */}
              <linearGradient id="vs-text-fill" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#E0F9FF" />
                <stop offset="44%" stopColor="#FFFFFF" />
                <stop offset="58%" stopColor="#F5E8FF" />
                <stop offset="100%" stopColor="#E9D5FF" />
              </linearGradient>

              <filter id="vs-text-glow" x="-25%" y="-35%" width="150%" height="170%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Dark Translucent Shield Backing */}
            <polygon
              points="14,16 186,16 100,156"
              fill="url(#vs-shield-bg)"
            />

            {/* Outer Glowing Triangle Shield Frame */}
            <polygon
              points="14,16 186,16 100,156"
              fill="none"
              stroke="url(#vs-shield-stroke)"
              strokeWidth="4.2"
              strokeLinejoin="miter"
            />

            {/* Animated Laser Pulse Tracing the Outer Shield */}
            <polygon
              points="14,16 186,16 100,156"
              pathLength="1000"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeOpacity="0.85"
              strokeLinecap="round"
              className="animate-vs-shield-laser"
            />

            {/* Inner Parallel Double-Triangle Frame */}
            <polygon
              points="31,26 169,26 100,138"
              fill="none"
              stroke="url(#vs-shield-stroke)"
              strokeWidth="2.1"
              strokeOpacity="0.85"
              strokeLinejoin="miter"
            />

            {/* Top-Left & Top-Right Notched Cyber Wing Accents (Matching Reference Shield) */}
            <polyline
              points="7,10 56,10 64,16"
              fill="none"
              stroke="#67E8F9"
              strokeWidth="2.6"
              strokeLinecap="square"
            />
            <polyline
              points="193,10 144,10 136,16"
              fill="none"
              stroke="#E879F9"
              strokeWidth="2.6"
              strokeLinecap="square"
            />

            {/* Subtle Top Center Horizontal Tech Notch Accent */}
            <line
              x1="74"
              y1="16"
              x2="126"
              y2="16"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeOpacity="0.8"
            />

            {/* Bottom Apex Inner Double-Chevron Highlight */}
            <polyline
              points="86,120 100,143 114,120"
              fill="none"
              stroke="url(#vs-shield-stroke)"
              strokeWidth="2.2"
              strokeOpacity="0.9"
            />

            {/* Large, Bold, Sharp Futuristic "VS" Emblem */}
            <text
              x="100"
              y="79"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="url(#vs-text-fill)"
              stroke="url(#vs-shield-stroke)"
              strokeWidth="1.4"
              paintOrder="stroke fill"
              filter="url(#vs-text-glow)"
              style={{
                fontFamily: "Orbitron, 'Chakra Petch', sans-serif",
                fontSize: '58px',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              VS
            </text>
          </svg>
        </div>
      )}

      {/* ===================== OPENING TEAM-SIDE INTRO OVERLAY ("קליק" LEFT / "פייט" RIGHT) ===================== */}
      {!winner && showTeamIntro && (
        <div
          dir="ltr"
          data-testid="team-side-intro"
          className={`pointer-events-none fixed inset-0 z-40 grid grid-cols-2 transition-all duration-700 ease-out ${
            teamIntroExiting ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
          }`}
        >
          {/* Left Side Intro: קליק */}
          <div className="flex flex-col items-center justify-center px-4">
            <div className="animate-team-intro-in flex flex-col items-center gap-3 text-center">
              <span className="text-6xl sm:text-8xl md:text-9xl font-display font-black led-text-click drop-shadow-[0_0_36px_rgba(34,211,238,0.85)]">
                קליק
              </span>
              <span className="w-28 h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent shadow-[0_0_16px_#22d3ee]" />
            </div>
          </div>

          {/* Right Side Intro: פייט */}
          <div className="flex flex-col items-center justify-center px-4">
            <div
              className="animate-team-intro-in flex flex-col items-center gap-3 text-center"
              style={{ animationDelay: '0.12s' }}
            >
              <span className="text-6xl sm:text-8xl md:text-9xl font-display font-black led-text-fight drop-shadow-[0_0_36px_rgba(192,132,252,0.85)]">
                פייט
              </span>
              <span className="w-28 h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#c084fc] to-transparent shadow-[0_0_16px_#c084fc]" />
            </div>
          </div>
        </div>
      )}

      {/* ===================== HIDDEN DEV SIMULATOR & LIVE AUDIO MIXER ('D' KEY) ===================== */}
      {!winner && showSimulator && (
        <div
          dir="rtl"
          data-testid="dev-simulator-panel"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 soft-glass-dark rounded-2xl px-4 py-3 flex flex-col gap-2.5 shadow-2xl max-w-[96vw]"
        >
          {/* Row 1: Voting, Timers & Audio Focus */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {/* Click Controls */}
            <div className="flex items-center gap-1.5 bg-white/[0.04] rounded-xl px-2.5 py-1">
              <span className="text-[11px] font-bold text-[#22D3EE]">
                קליק{formatStatus(teamStatuses.click)}
              </span>
              <button
                onClick={() => triggerSimVote('click', 1, 1)}
                data-testid="sim-click-vote-1"
                className="px-2 py-1 rounded-lg bg-[#22D3EE]/15 hover:bg-[#22D3EE]/30 text-white text-[11px] font-bold"
              >
                Q:1
              </button>
              <button
                onClick={() => triggerSimVote('click', 2, 1)}
                data-testid="sim-click-vote-2"
                className="px-2 py-1 rounded-lg bg-[#22D3EE]/15 hover:bg-[#22D3EE]/30 text-white text-[11px] font-bold"
              >
                W:2
              </button>
              <button
                onClick={() => triggerSimCommand('skipTimer', 'click')}
                data-testid="sim-click-skip-timer"
                title="דלג טיימר קליק"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <TimerOff className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => triggerSimCommand('skipVideo', 'click')}
                data-testid="sim-click-skip-video"
                title="דלג שלב קליק"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <FastForward className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Global Controls */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => triggerSimCommand('skipTimer', 'both')}
                data-testid="sim-both-skip-timer"
                title="דלג שני טיימרים"
                className="px-2.5 py-1.5 rounded-lg bg-white text-black text-[11px] font-black"
              >
                דלג טיימר
              </button>
              <button
                onClick={() =>
                  setManualAudioTeam((prev) => {
                    const cur = prev || audioState.activeAudioTeam;
                    return cur === 'click' ? 'fight' : 'click';
                  })
                }
                data-testid="sim-audio-toggle"
                title="החלף שמע (קיצור A)"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold"
              >
                [A] שמע: {audioState.activeAudioTeam === 'click' ? 'קליק' : 'פייט'}
                {audioState.peakBoostActive ? ' ⚡' : ''}
                {manualAudioTeam ? ' (ידני)' : ''}
              </button>
              {manualAudioTeam && (
                <button
                  onClick={() => setManualAudioTeam(null)}
                  data-testid="sim-audio-auto"
                  className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/75 text-[10px] font-bold"
                  title="חזור לשמע אוטומטי"
                >
                  אוטו׳
                </button>
              )}
              <button
                onClick={() => setShowDisplayControls((v) => !v)}
                data-testid="sim-display-toggle"
                title="גודל ומיקום וידאו"
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  showDisplayControls
                    ? 'bg-white text-black'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                גודל וידאו
              </button>
              <button
                onClick={() => setMasterMuted((m) => !m)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                title="השתק הכל"
              >
                {masterMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#F43F5E]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={handleRestartGame}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                title="אתחל"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onBackToHome}
                data-no-click-sfx="true"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                title="בית"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Fight Controls */}
            <div className="flex items-center gap-1.5 bg-white/[0.04] rounded-xl px-2.5 py-1">
              <span className="text-[11px] font-bold text-[#F43F5E]">
                פייט{formatStatus(teamStatuses.fight)}
              </span>
              <button
                onClick={() => triggerSimVote('fight', 1, 1)}
                data-testid="sim-fight-vote-1"
                className="px-2 py-1 rounded-lg bg-[#F43F5E]/15 hover:bg-[#F43F5E]/30 text-white text-[11px] font-bold"
              >
                O:1
              </button>
              <button
                onClick={() => triggerSimVote('fight', 2, 1)}
                data-testid="sim-fight-vote-2"
                className="px-2 py-1 rounded-lg bg-[#F43F5E]/15 hover:bg-[#F43F5E]/30 text-white text-[11px] font-bold"
              >
                P:2
              </button>
              <button
                onClick={() => triggerSimCommand('skipTimer', 'fight')}
                data-testid="sim-fight-skip-timer"
                title="דלג טיימר פייט"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <TimerOff className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => triggerSimCommand('skipVideo', 'fight')}
                data-testid="sim-fight-skip-video"
                title="דלג שלב פייט"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <FastForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Row 2: Live Audio Mixer Sliders (Ducking %, Click Vol %, Fight Vol %) */}
          <div className="pt-2 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <label className="flex items-center gap-2 text-[11px] font-semibold text-white/80">
              <span className="shrink-0">רקע (Ducking)</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                data-testid="live-slider-ducking"
                value={Math.round(duckingVol * 100)}
                onChange={(e) => setDuckingVol(Number(e.target.value) / 100)}
                className="w-24 sm:w-28 accent-white cursor-pointer"
              />
              <span className="tabular-nums font-bold text-white w-8 text-left">
                {Math.round(duckingVol * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px] font-semibold text-[#22D3EE]">
              <span className="shrink-0">קליק</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                data-testid="live-slider-click-vol"
                value={Math.round(clickMaxVol * 100)}
                onChange={(e) => setClickMaxVol(Number(e.target.value) / 100)}
                className="w-24 sm:w-28 accent-[#22D3EE] cursor-pointer"
              />
              <span className="tabular-nums font-bold text-white w-8 text-left">
                {Math.round(clickMaxVol * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px] font-semibold text-[#F43F5E]">
              <span className="shrink-0">פייט</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                data-testid="live-slider-fight-vol"
                value={Math.round(fightMaxVol * 100)}
                onChange={(e) => setFightMaxVol(Number(e.target.value) / 100)}
                className="w-24 sm:w-28 accent-[#F43F5E] cursor-pointer"
              />
              <span className="tabular-nums font-bold text-white w-8 text-left">
                {Math.round(fightMaxVol * 100)}%
              </span>
            </label>
          </div>

          {/* Row 3 (Optional Live Projector Calibration): Video Scale, X/Y Offset, Fit Mode */}
          {showDisplayControls && (
            <div
              data-testid="live-display-controls"
              className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-center gap-3 text-[11px]"
            >
              <label className="flex items-center gap-1.5 font-semibold text-white/80">
                <span>גודל</span>
                <input
                  type="range"
                  min={50}
                  max={150}
                  step={1}
                  data-testid="live-slider-scale"
                  value={Math.round(Number(settings?.videoScale ?? 100))}
                  onChange={(e) =>
                    onVideoDisplayChange?.({ videoScale: Number(e.target.value) }, false)
                  }
                  onMouseUp={() => onVideoDisplayChange?.({}, true)}
                  className="w-20 accent-white cursor-pointer"
                />
                <span dir="ltr" className="tabular-nums font-bold text-white w-9">
                  {Math.round(Number(settings?.videoScale ?? 100))}%
                </span>
              </label>

              <label className="flex items-center gap-1.5 font-semibold text-white/80">
                <span>Y</span>
                <input
                  type="range"
                  min={-200}
                  max={200}
                  step={1}
                  data-testid="live-slider-y"
                  value={Math.round(Number(settings?.videoOffsetY ?? 0))}
                  onChange={(e) =>
                    onVideoDisplayChange?.({ videoOffsetY: Number(e.target.value) }, false)
                  }
                  onMouseUp={() => onVideoDisplayChange?.({}, true)}
                  className="w-20 accent-[#22D3EE] cursor-pointer"
                />
                <span dir="ltr" className="tabular-nums font-bold text-white w-11">
                  {Math.round(Number(settings?.videoOffsetY ?? 0))}px
                </span>
              </label>

              <label className="flex items-center gap-1.5 font-semibold text-white/80">
                <span>X</span>
                <input
                  type="range"
                  min={-200}
                  max={200}
                  step={1}
                  data-testid="live-slider-x"
                  value={Math.round(Number(settings?.videoOffsetX ?? 0))}
                  onChange={(e) =>
                    onVideoDisplayChange?.({ videoOffsetX: Number(e.target.value) }, false)
                  }
                  onMouseUp={() => onVideoDisplayChange?.({}, true)}
                  className="w-20 accent-[#F43F5E] cursor-pointer"
                />
                <span dir="ltr" className="tabular-nums font-bold text-white w-11">
                  {Math.round(Number(settings?.videoOffsetX ?? 0))}px
                </span>
              </label>

              <div className="flex items-center p-0.5 rounded-lg bg-white/[0.06] font-bold">
                <button
                  type="button"
                  onClick={() => onVideoDisplayChange?.({ videoFitMode: 'contain' }, true)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    settings?.videoFitMode === 'contain'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Contain
                </button>
                <button
                  type="button"
                  onClick={() => onVideoDisplayChange?.({ videoFitMode: 'cover' }, true)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    (settings?.videoFitMode || 'cover') === 'cover'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Cover
                </button>
              </div>

              <button
                type="button"
                onClick={() => onVideoDisplayChange?.({ ...DEFAULT_VIDEO_DISPLAY }, true)}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold"
              >
                איפוס
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
