import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { resolveVideoUrl, isVideoCached } from '../videoCache.js';

export default function TeamViewport({
  team,
  story,
  votes,
  muted,
  volume = 1,
  videoDisplayStyle,
  gameWinner,
  simulatorCommand,
  onRequestSyncPlay,
  onResetVotes,
  onCloseVoting,
  onTeamWin,
  onStatusChange,
  onQuickVote,
}) {
  const isClick = team === 'click';
  const scenes = story.scenes || [];

  const [sceneIndex, setSceneIndex] = useState(0);
  const [phase, setPhase] = useState('main'); // 'main' | 'outcome' | 'finished'
  const [votingActive, setVotingActive] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [effectiveTimerSec, setEffectiveTimerSec] = useState(15);
  const [progressPct, setProgressPct] = useState(0);
  const [outcomeVideoUrl, setOutcomeVideoUrl] = useState('');
  const [runNonce, setRunNonce] = useState(0);

  const mainVideoRef = useRef(null);
  const outcomeVideoRef = useRef(null);

  const votesRef = useRef(votes);
  const phaseRef = useRef(phase);
  const votingActiveRef = useRef(votingActive);
  const winnerRef = useRef(gameWinner);
  const mutedRef = useRef(muted);
  const lastCmdIdRef = useRef(null);
  const lockedRoundRef = useRef('');

  votesRef.current = votes;
  phaseRef.current = phase;
  votingActiveRef.current = votingActive;
  winnerRef.current = gameWinner;
  mutedRef.current = muted;

  const scene = scenes[sceneIndex] || null;
  const totalScenes = scenes.length;

  // Normalized scene properties
  const mainVideoUrl = scene?.mainVideo || scene?.actionVideoUrl || '';
  const timerDuration = Math.max(
    1,
    Number(scene?.timerDuration ?? scene?.voteDuration ?? story.defaultVoteDuration ?? 15)
  );
  const sceneMode = scene?.mode === 'short_long' ? 'short_long' : 'direct_failure';
  const correctChoice = Number(scene?.correctChoice) === 2 ? 2 : 1;
  const choice1Label = scene?.choice1Label ?? scene?.choice1?.label ?? 'אפשרות 1';
  const choice2Label = scene?.choice2Label ?? scene?.choice2?.label ?? 'אפשרות 2';
  const failureVideoUrl = scene?.failureVideo ?? '';
  const choice1VideoUrl = scene?.choice1Video ?? scene?.choice1?.outcomeVideoUrl ?? '';
  const choice2VideoUrl = scene?.choice2Video ?? scene?.choice2?.outcomeVideoUrl ?? '';

  const activeVideoUrl = phase === 'main' ? mainVideoUrl : phase === 'outcome' ? outcomeVideoUrl : '';

  // Resolve to instant in-RAM Blob URLs when available (memoized per scene/run so playback never resets mid-clip)
  const resolvedMainSrc = useMemo(
    () => resolveVideoUrl(mainVideoUrl),
    [mainVideoUrl, scene?.id, runNonce]
  );
  const resolvedOutcomeSrc = useMemo(
    () => resolveVideoUrl(outcomeVideoUrl),
    [outcomeVideoUrl, scene?.id, runNonce]
  );

  // Secondary hidden <video preload="auto"> fallback ONLY for upcoming clips not yet cached as Blobs
  const preloadUrls = Array.from(
    new Set(
      [
        sceneMode === 'direct_failure' ? failureVideoUrl : '',
        sceneMode === 'short_long' ? choice1VideoUrl : '',
        sceneMode === 'short_long' ? choice2VideoUrl : '',
        sceneIndex + 1 < totalScenes
          ? scenes[sceneIndex + 1]?.mainVideo || scenes[sceneIndex + 1]?.actionVideoUrl || ''
          : story.winnerVideoUrl || '',
        sceneIndex + 1 < totalScenes ? scenes[sceneIndex + 1]?.failureVideo || '' : '',
        sceneIndex + 1 < totalScenes ? scenes[sceneIndex + 1]?.choice1Video || '' : '',
        sceneIndex + 1 < totalScenes ? scenes[sceneIndex + 1]?.choice2Video || '' : '',
      ].filter((u) => u && u !== activeVideoUrl && !isVideoCached(u))
    )
  );

  // Report live status (including progressPct & activeVideoUrl) for Smart Audio Focus & Dev Simulator
  useEffect(() => {
    onStatusChange?.(team, {
      sceneIndex,
      totalScenes,
      phase,
      votingActive,
      timeLeftSec: Math.ceil(remainingSec),
      progressPct,
      videoUrl: activeVideoUrl,
      mode: sceneMode,
    });
  }, [
    team,
    sceneIndex,
    totalScenes,
    phase,
    votingActive,
    remainingSec,
    progressPct,
    activeVideoUrl,
    sceneMode,
    onStatusChange,
  ]);

  // Smoothly apply Smart Audio Focus volume & mute state onto active video elements
  useEffect(() => {
    const shouldMute = muted || Boolean(gameWinner) || volume <= 0.001;
    const targetVol = shouldMute ? 0 : Math.max(0, Math.min(1, Number(volume) || 0));
    const videos = [mainVideoRef.current, outcomeVideoRef.current].filter(Boolean);

    if (shouldMute) {
      videos.forEach((v) => {
        v.muted = true;
        v.volume = 0;
      });
      return;
    }

    let rafId;
    const startTime = performance.now();
    const durationMs = 180;
    const startVolumes = videos.map((v) => (v.muted ? 0 : v.volume));

    videos.forEach((v) => {
      v.muted = false;
    });

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      videos.forEach((v, i) => {
        const nextVol = startVolumes[i] + (targetVol - startVolumes[i]) * t;
        v.volume = Math.max(0, Math.min(1, nextVol));
      });
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [muted, volume, gameWinner, phase, sceneIndex, runNonce]);

  // Pause all videos immediately if either team wins
  useEffect(() => {
    if (!gameWinner) return;
    [mainVideoRef.current, outcomeVideoRef.current].forEach((v) => {
      if (v) {
        try {
          v.pause();
        } catch {}
      }
    });
  }, [gameWinner]);

  const advanceToNextSceneOrWin = useCallback(() => {
    if (winnerRef.current) return;
    const nextIdx = sceneIndex + 1;
    votingActiveRef.current = false;
    setVotingActive(false);
    setOutcomeVideoUrl('');
    setProgressPct(0);
    if (nextIdx >= totalScenes) {
      setPhase('finished');
      onTeamWin(team);
    } else {
      setSceneIndex(nextIdx);
      setPhase('main');
      setRunNonce((n) => n + 1);
    }
  }, [sceneIndex, totalScenes, onTeamWin, team]);

  const openVotingWindow = useCallback(
    (remaining, effectiveDur) => {
      if (votingActiveRef.current || winnerRef.current) return;
      votingActiveRef.current = true;
      setVotingActive(true);
      setRemainingSec(remaining);
      setEffectiveTimerSec(effectiveDur);
      onResetVotes(team, sceneIndex);
    },
    [onResetVotes, team, sceneIndex]
  );

  const lockVotesAndTransition = useCallback(() => {
    if (winnerRef.current || phaseRef.current !== 'main' || !scene) return;
    const roundKey = `${sceneIndex}-${runNonce}`;
    if (lockedRoundRef.current === roundKey) return;
    lockedRoundRef.current = roundKey;

    votingActiveRef.current = false;
    setVotingActive(false);
    setProgressPct(0);
    onCloseVoting?.(team);

    const v = votesRef.current || { choice1: 0, choice2: 0 };
    let chosen;
    if (v.choice1 > v.choice2) chosen = 1;
    else if (v.choice2 > v.choice1) chosen = 2;
    else chosen = Math.random() < 0.5 ? 1 : 2;

    if (sceneMode === 'direct_failure') {
      if (chosen === correctChoice) {
        advanceToNextSceneOrWin();
      } else {
        setOutcomeVideoUrl(failureVideoUrl || '');
        setPhase('outcome');
      }
    } else {
      const nextUrl = chosen === 1 ? choice1VideoUrl : choice2VideoUrl;
      if (nextUrl) {
        setOutcomeVideoUrl(nextUrl);
        setPhase('outcome');
      } else {
        advanceToNextSceneOrWin();
      }
    }
  }, [
    scene,
    sceneIndex,
    runNonce,
    onCloseVoting,
    team,
    sceneMode,
    correctChoice,
    failureVideoUrl,
    choice1VideoUrl,
    choice2VideoUrl,
    advanceToNextSceneOrWin,
  ]);

  const completeOutcome = useCallback(() => {
    if (winnerRef.current || phaseRef.current !== 'outcome') return;
    advanceToNextSceneOrWin();
  }, [advanceToNextSceneOrWin]);

  // Track mainVideo playback & sync voting countdown to exact remaining time
  const syncMainVideoTime = useCallback(() => {
    if (phaseRef.current !== 'main' || winnerRef.current) return;
    const v = mainVideoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;

    const remaining = Math.max(0, v.duration - v.currentTime);
    const effectiveDur = Math.min(timerDuration, v.duration);
    const pct = Math.min(100, Math.round((v.currentTime / v.duration) * 100));
    setProgressPct(pct);

    if (remaining <= timerDuration) {
      if (!votingActiveRef.current) {
        openVotingWindow(remaining, effectiveDur);
      } else {
        setRemainingSec(remaining);
        setEffectiveTimerSec(effectiveDur);
      }
    } else if (votingActiveRef.current) {
      votingActiveRef.current = false;
      setVotingActive(false);
    }
  }, [timerDuration, openVotingWindow]);

  const syncOutcomeVideoTime = useCallback(() => {
    if (phaseRef.current !== 'outcome' || winnerRef.current) return;
    const v = outcomeVideoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    setProgressPct(Math.min(100, Math.round((v.currentTime / v.duration) * 100)));
  }, []);

  // Smooth 100ms timer polling during mainVideo playback
  useEffect(() => {
    if (phase !== 'main' || gameWinner || !mainVideoUrl) return;
    const id = setInterval(syncMainVideoTime, 100);
    return () => clearInterval(id);
  }, [phase, gameWinner, mainVideoUrl, syncMainVideoTime]);

  // Lockstep-synchronized video startup via Screen4SplitGame's canplaythrough + rAF coordinator
  useEffect(() => {
    if (gameWinner || !scene) return;

    const mainEl = mainVideoRef.current;
    const outcomeEl = outcomeVideoRef.current;

    if (phase === 'main') {
      outcomeEl?.pause();
      votingActiveRef.current = false;
      setVotingActive(false);
      setRemainingSec(timerDuration);
      setEffectiveTimerSec(timerDuration);
      setProgressPct(0);

      if (mainVideoUrl && mainEl) {
        const syncKey = `${sceneIndex}:main:${mainVideoUrl}`;
        const forcePairSync = sceneIndex === 0 && runNonce === 0;
        return onRequestSyncPlay?.(team, {
          syncKey,
          videoEl: mainEl,
          forcePairSync,
        });
      } else {
        openVotingWindow(timerDuration, timerDuration);
        const startedAt = Date.now();
        const totalMs = timerDuration * 1000;
        const id = setInterval(() => {
          const left = Math.max(0, (totalMs - (Date.now() - startedAt)) / 1000);
          setRemainingSec(left);
          if (left <= 0) {
            clearInterval(id);
            lockVotesAndTransition();
          }
        }, 100);
        return () => clearInterval(id);
      }
    }

    if (phase === 'outcome') {
      mainEl?.pause();
      setProgressPct(0);
      if (outcomeVideoUrl && outcomeEl) {
        const syncKey = `${sceneIndex}:outcome:${outcomeVideoUrl}`;
        return onRequestSyncPlay?.(team, {
          syncKey,
          videoEl: outcomeEl,
          forcePairSync: false,
        });
      } else {
        const timer = setTimeout(() => completeOutcome(), 2500);
        return () => clearTimeout(timer);
      }
    }
  }, [
    phase,
    sceneIndex,
    runNonce,
    gameWinner,
    scene,
    mainVideoUrl,
    outcomeVideoUrl,
    timerDuration,
    team,
    onRequestSyncPlay,
    openVotingWindow,
    lockVotesAndTransition,
    completeOutcome,
  ]);

  // Handle Dev/Simulator Commands (Skip Timer / Skip Stage)
  useEffect(() => {
    if (!simulatorCommand || simulatorCommand.id === lastCmdIdRef.current) return;
    if (simulatorCommand.targetTeam !== 'both' && simulatorCommand.targetTeam !== team) return;
    if (gameWinner) return;

    lastCmdIdRef.current = simulatorCommand.id;

    const seekToVotingStart = () => {
      const v = mainVideoRef.current;
      if (v && Number.isFinite(v.duration) && v.duration > 0) {
        const targetTime = Math.max(0, v.duration - timerDuration + 0.05);
        try {
          v.currentTime = targetTime;
        } catch {}
        const remaining = Math.max(0, v.duration - targetTime);
        openVotingWindow(remaining, Math.min(timerDuration, v.duration));
      } else {
        openVotingWindow(timerDuration, timerDuration);
      }
    };

    if (simulatorCommand.type === 'skipTimer') {
      if (phaseRef.current === 'main') {
        if (!votingActiveRef.current) {
          seekToVotingStart();
        } else {
          lockVotesAndTransition();
        }
      }
    } else if (simulatorCommand.type === 'skipVideo') {
      if (phaseRef.current === 'main') {
        if (!votingActiveRef.current) {
          seekToVotingStart();
        } else {
          lockVotesAndTransition();
        }
      } else if (phaseRef.current === 'outcome') {
        completeOutcome();
      }
    }
  }, [
    simulatorCommand,
    team,
    gameWinner,
    timerDuration,
    openVotingWindow,
    lockVotesAndTransition,
    completeOutcome,
  ]);

  if (!scene) {
    return <div className="w-full h-full bg-black" />;
  }

  const timeLeftSec = Math.max(0, Math.ceil(remainingSec));
  const timerRatio =
    effectiveTimerSec > 0 ? Math.max(0, Math.min(1, remainingSec / effectiveTimerSec)) : 0;
  const isUrgent = votingActive && timeLeftSec <= 5;

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - timerRatio);

  const pct1 = votes?.pct1 ?? 50;
  const pct2 = votes?.pct2 ?? 50;
  const totalVotes = votes?.total ?? 0;
  const displayPct1 = totalVotes === 0 ? 0 : pct1;
  const displayPct2 = totalVotes === 0 ? 0 : pct2;

  const teamColor = isClick ? '#22D3EE' : '#c084fc';
  const teamGradient = isClick
    ? 'linear-gradient(to top, #0891B2, #22D3EE)'
    : 'linear-gradient(to top, #7C3AED, #c084fc)';

  return (
    <div
      dir="rtl"
      data-team-muted={String(muted || Boolean(gameWinner) || volume <= 0.001)}
      data-team-volume={(muted || Boolean(gameWinner) ? 0 : volume).toFixed(2)}
      className="relative w-full h-full bg-black overflow-hidden select-none"
    >
      {/* ===================== SINGLE MAIN VIDEO + INTERMEDIATE OUTCOME VIDEO ===================== */}
      {resolvedMainSrc && (
        <video
          key={`main-${scene.id}-${runNonce}`}
          ref={mainVideoRef}
          src={resolvedMainSrc}
          preload="auto"
          playsInline
          muted={muted}
          style={videoDisplayStyle}
          data-testid={`video-main-${team}`}
          onTimeUpdate={syncMainVideoTime}
          onLoadedMetadata={syncMainVideoTime}
          onEnded={lockVotesAndTransition}
          className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${
            phase === 'main' ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
          }`}
        />
      )}

      {resolvedOutcomeSrc && (
        <video
          key={`outcome-${scene.id}-${outcomeVideoUrl}-${runNonce}`}
          ref={outcomeVideoRef}
          src={resolvedOutcomeSrc}
          preload="auto"
          playsInline
          muted={muted}
          style={videoDisplayStyle}
          data-testid={`video-outcome-${team}`}
          onTimeUpdate={syncOutcomeVideoTime}
          onEnded={completeOutcome}
          className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${
            phase === 'outcome' ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
          }`}
        />
      )}

      {/* Hidden Preloader Pool for Instant Zero-Lag Transitions */}
      <div className="hidden" aria-hidden="true">
        {preloadUrls.map((url) => (
          <video key={url} src={url} preload="auto" muted playsInline />
        ))}
      </div>

      {/* ===================== VOTING OVERLAY (SHOWN ONLY WHEN remainingTime <= timerDuration) ===================== */}
      {phase === 'main' && votingActive && !gameWinner && (
        <div
          data-testid={`voting-overlay-${team}`}
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between px-5 sm:px-7 pt-20 pb-8 animate-fade-in"
        >
          {/* Clean Countdown Circle & Number Only */}
          <div className="flex justify-center">
            <div
              className={`relative w-16 h-16 rounded-full flex items-center justify-center bg-black/55 backdrop-blur-xl transition-transform duration-300 ${
                isUrgent ? 'scale-110' : 'scale-100'
              }`}
            >
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={isUrgent ? '#F43F5E' : '#FFFFFF'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-100"
                />
              </svg>
              <span
                data-testid={`timer-${team}`}
                className={`absolute text-2xl font-display font-black tabular-nums ${
                  isUrgent ? 'text-[#F43F5E]' : 'text-white'
                }`}
              >
                {timeLeftSec}
              </span>
            </div>
          </div>

          {/* Two Clean Vertical Percentage Bars + Bottom 1 / 2 Circles */}
          <div className="flex items-end justify-between my-auto pointer-events-auto">
            {/* CHOICE 1 BAR (Right Edge in RTL) */}
            <button
              type="button"
              onClick={() => onQuickVote?.(team, 1)}
              aria-label={choice1Label}
              data-testid={`vote-bar-${team}-1`}
              className="group flex flex-col items-center gap-3 focus:outline-none"
            >
              <span
                data-testid={`vote-pct-${team}-1`}
                className="text-lg sm:text-xl font-display font-black text-white tabular-nums clean-shadow"
              >
                {displayPct1}%
              </span>

              <div className="relative w-11 sm:w-13 h-[40vh] min-h-[180px] max-h-[340px] rounded-full bg-black/45 backdrop-blur-md ring-1 ring-white/15 overflow-hidden flex items-end p-1">
                <div
                  className="w-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    height: `${displayPct1 === 0 ? 6 : Math.max(8, displayPct1)}%`,
                    background: teamGradient,
                    opacity: displayPct1 === 0 ? 0.3 : 1,
                  }}
                />
              </div>

              <div
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-lg sm:text-xl font-display font-black text-[#06070C] shadow-xl transition-transform group-hover:scale-110"
                style={{ backgroundColor: displayPct1 > displayPct2 ? teamColor : '#FFFFFF' }}
              >
                1
              </div>

              {choice1Label && (
                <span className="max-w-[125px] text-center text-xs sm:text-sm font-bold text-white/95 leading-snug clean-shadow">
                  {choice1Label}
                </span>
              )}
            </button>

            {/* CHOICE 2 BAR (Left Edge in RTL) */}
            <button
              type="button"
              onClick={() => onQuickVote?.(team, 2)}
              aria-label={choice2Label}
              data-testid={`vote-bar-${team}-2`}
              className="group flex flex-col items-center gap-3 focus:outline-none"
            >
              <span
                data-testid={`vote-pct-${team}-2`}
                className="text-lg sm:text-xl font-display font-black text-white tabular-nums clean-shadow"
              >
                {displayPct2}%
              </span>

              <div className="relative w-11 sm:w-13 h-[40vh] min-h-[180px] max-h-[340px] rounded-full bg-black/45 backdrop-blur-md ring-1 ring-white/15 overflow-hidden flex items-end p-1">
                <div
                  className="w-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    height: `${displayPct2 === 0 ? 6 : Math.max(8, displayPct2)}%`,
                    background: teamGradient,
                    opacity: displayPct2 === 0 ? 0.3 : 1,
                  }}
                />
              </div>

              <div
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-lg sm:text-xl font-display font-black text-[#06070C] shadow-xl transition-transform group-hover:scale-110"
                style={{ backgroundColor: displayPct2 > displayPct1 ? teamColor : '#FFFFFF' }}
              >
                2
              </div>

              {choice2Label && (
                <span className="max-w-[125px] text-center text-xs sm:text-sm font-bold text-white/95 leading-snug clean-shadow">
                  {choice2Label}
                </span>
              )}
            </button>
          </div>

          <div className="h-2" />
        </div>
      )}
    </div>
  );
}
