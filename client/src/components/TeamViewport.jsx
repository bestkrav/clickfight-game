import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { sfx } from '../soundEffects.js';
import { videoPrefetch, releaseVideoElement } from '../videoPrefetch.js';
import { resolveStoryVideoUrl } from '../storyPreloader.js';
import { getCustomImageTheme } from '../customThemes.js';

/**
 * Dynamically scales question typography so it ALWAYS fits cleanly on a single line
 * (`white-space: nowrap`) without ever wrapping to 2 lines or clipping inside the SVG frame.
 */
function AutoFitQuestionText({ text }) {
  const containerRef = useRef(null);
  const textRef = useRef(null);
  const [fontSize, setFontSize] = useState(40);

  const fitText = useCallback(() => {
    const box = containerRef.current;
    const span = textRef.current;
    if (!box || !span) return;

    const availableWidth = box.clientWidth;
    if (availableWidth <= 0) return;

    // Max comfortable size scales with banner width (big & crisp on short questions)
    const maxPx = Math.min(46, Math.max(22, Math.round(availableWidth * 0.088)));
    const minPx = 13;

    // Measure natural single-line width at maxPx
    span.style.fontSize = `${maxPx}px`;
    const naturalWidth = span.scrollWidth;

    let nextSize = maxPx;
    if (naturalWidth > availableWidth) {
      nextSize = Math.max(minPx, Math.floor(maxPx * (availableWidth / naturalWidth) * 0.96));
      span.style.fontSize = `${nextSize}px`;
      // Second verification pass to guarantee zero overflow even with tight kerning
      while (span.scrollWidth > availableWidth && nextSize > minPx) {
        nextSize -= 1;
        span.style.fontSize = `${nextSize}px`;
      }
    }

    setFontSize(nextSize);
  }, []);

  useLayoutEffect(() => {
    fitText();
    const box = containerRef.current;
    if (!box) return;

    const ro = new ResizeObserver(() => fitText());
    ro.observe(box);

    let cancelled = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) fitText();
      });
    }

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [text, fitText]);

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className="relative z-10 w-full px-8 sm:px-11 flex items-center justify-center overflow-hidden"
    >
      <span
        ref={textRef}
        className="font-display font-black text-white whitespace-nowrap inline-block leading-none tracking-[0.02em]"
        style={{
          fontSize: `${fontSize}px`,
          textShadow:
            '0 3px 12px rgba(0, 0, 0, 0.96), 0 0 18px rgba(34, 211, 238, 0.72), 0 0 36px rgba(168, 85, 247, 0.42)',
        }}
      >
        {text}
      </span>
    </div>
  );
}

export default function TeamViewport({
  team,
  story,
  videoBlobMap,
  votes,
  muted,
  volume = 1,
  isPaused = false,
  victoryExpandDelaySec = 0,
  themeId = 'classic',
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
  const customTheme = getCustomImageTheme(themeId);
  const isArcade = themeId === 'theme2';
  const scenes = story.scenes || [];
  const initialMainUrl = scenes[0]?.mainVideo || scenes[0]?.actionVideoUrl || '';

  const [sceneIndex, setSceneIndex] = useState(0);
  const [phase, setPhase] = useState('main'); // 'main' | 'outcome' | 'finished'
  const [votingActive, setVotingActive] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [effectiveTimerSec, setEffectiveTimerSec] = useState(15);
  const [progressPct, setProgressPct] = useState(0);
  const [outcomeVideoUrl, setOutcomeVideoUrl] = useState('');
  const [runNonce, setRunNonce] = useState(0);
  const [votePromptCount, setVotePromptCount] = useState(0);
  const [questionStage, setQuestionStage] = useState('hidden'); // 'hidden' | 'showing' | 'exiting'
  const [isBuffering, setIsBuffering] = useState(false);

  // Double-buffered A/B video deck: keeps the outgoing clip's last frame frozen underneath
  // while the incoming clip loads & starts playing on the top layer (zero black frames).
  // After the 200ms crossfade, the finished outgoing slot is aggressively released (src="" + load()).
  const [deck, setDeck] = useState(() => ({
    activeSlot: 0,
    visibleSlot: 0,
    revealed: false,
    fadingOutSlot: null,
    slots: [
      {
        clipKey: initialMainUrl ? `0:main:0:${initialMainUrl}` : '',
        rawUrl: initialMainUrl,
        src: resolveStoryVideoUrl(initialMainUrl, videoBlobMap) || videoPrefetch.resolveUrl(initialMainUrl),
        role: initialMainUrl ? 'main' : null,
      },
      { clipKey: '', rawUrl: '', src: '', role: null },
    ],
  }));

  const containerRef = useRef(null);
  const slotRefs = useRef([null, null]);
  const fadeCleanupRef = useRef(null);
  const safetyRevealRef = useRef(null);
  const bufferingDelayRef = useRef(null);
  const stallRecoveryRef = useRef(null);
  const prefetchScheduledKeyRef = useRef('');
  const [videoOverlayRect, setVideoOverlayRect] = useState(null);

  const deckRef = useRef(deck);
  const activeSlotRef = useRef(deck.activeSlot);
  const revealedRef = useRef(deck.revealed);
  const votesRef = useRef(votes);
  const phaseRef = useRef(phase);
  const votingActiveRef = useRef(votingActive);
  const winnerRef = useRef(gameWinner);
  const isPausedRef = useRef(isPaused);
  const mutedRef = useRef(muted);
  const lastCmdIdRef = useRef(null);
  const lockedRoundRef = useRef('');
  const lastCountdownTickRef = useRef(null);

  deckRef.current = deck;
  activeSlotRef.current = deck.activeSlot;
  revealedRef.current = deck.revealed;
  votesRef.current = votes;
  phaseRef.current = phase;
  votingActiveRef.current = votingActive;
  winnerRef.current = gameWinner;
  isPausedRef.current = isPaused;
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
  const sceneQuestion = typeof scene?.question === 'string' ? scene.question.trim() : '';
  const failureVideoUrl = scene?.failureVideo ?? '';
  const choice1VideoUrl = scene?.choice1Video ?? scene?.choice1?.outcomeVideoUrl ?? '';
  const choice2VideoUrl = scene?.choice2Video ?? scene?.choice2?.outcomeVideoUrl ?? '';
  const choice1Polygon = Array.isArray(scene?.choice1Polygon) ? scene.choice1Polygon : [];
  const choice2Polygon = Array.isArray(scene?.choice2Polygon) ? scene.choice2Polygon : [];
  const hasPolygons = choice1Polygon.length >= 3 || choice2Polygon.length >= 3;

  const activeVideoUrl =
    phase === 'main'
      ? mainVideoUrl
      : phase === 'outcome' || phase === 'ending'
      ? outcomeVideoUrl
      : '';
  const activeClipKey = activeVideoUrl
    ? `${sceneIndex}:${phase}:${runNonce}:${activeVideoUrl}`
    : '';

  // Ordered immediate next clip candidates for sequential throttled prefetch (1 at a time, ONLY after active video plays smoothly)
  const nextSceneMainUrl =
    sceneIndex + 1 < totalScenes
      ? scenes[sceneIndex + 1]?.mainVideo || scenes[sceneIndex + 1]?.actionVideoUrl || ''
      : '';
  const isLastScene = sceneIndex + 1 >= totalScenes;
  const nextPrefetchQueue = Array.from(
    new Set(
      (phase === 'main'
        ? [
            // Prioritize the single most immediate likely next clip first
            sceneMode === 'direct_failure'
              ? nextSceneMainUrl || failureVideoUrl
              : choice1VideoUrl || choice2VideoUrl,
            sceneMode === 'direct_failure' ? failureVideoUrl : choice2VideoUrl,
            nextSceneMainUrl,
            isLastScene ? story.winnerVideoUrl || '' : '',
          ]
        : phase === 'outcome'
        ? [
            nextSceneMainUrl,
            isLastScene ? story.winnerVideoUrl || '' : '',
          ]
        : []
      ).filter((u) => u && u !== activeVideoUrl)
    )
  );
  const nextPrefetchQueueRef = useRef(nextPrefetchQueue);
  nextPrefetchQueueRef.current = nextPrefetchQueue;

  // Pin active URL in Blob LRU cache so it is never evicted mid-playback
  useEffect(() => {
    if (!activeVideoUrl) return;
    videoPrefetch.pinUrl(activeVideoUrl);
    return () => videoPrefetch.unpinUrl(activeVideoUrl);
  }, [activeVideoUrl]);

  // Helper to mark buffering state with debounce (avoids flicker on tiny <350ms dips) + stall recovery nudge
  const markBuffering = useCallback(
    (buffering) => {
      if (bufferingDelayRef.current) {
        clearTimeout(bufferingDelayRef.current);
        bufferingDelayRef.current = null;
      }
      if (stallRecoveryRef.current) {
        clearTimeout(stallRecoveryRef.current);
        stallRecoveryRef.current = null;
      }

      videoPrefetch.setPlaybackBuffering(team, buffering);

      if (!buffering) {
        setIsBuffering(false);
        return;
      }

      bufferingDelayRef.current = setTimeout(() => {
        setIsBuffering(true);
      }, 350);

      // Gentle stall recovery if network hiccup freezes playback for >3.5s
      stallRecoveryRef.current = setTimeout(() => {
        const el = slotRefs.current[activeSlotRef.current];
        if (!el || winnerRef.current) return;
        try {
          if (el.readyState >= 2) {
            el.play().catch(() => {});
          } else if (el.buffered && el.buffered.length > 0) {
            const ahead = el.buffered.start(el.buffered.length - 1);
            if (ahead > el.currentTime + 0.05) {
              el.currentTime = ahead + 0.02;
            }
            el.play().catch(() => {});
          }
        } catch {}
      }, 3500);
    },
    [team]
  );

  // Aggressive decoder & timer cleanup on unmount
  useEffect(() => {
    return () => {
      if (fadeCleanupRef.current) clearTimeout(fadeCleanupRef.current);
      if (safetyRevealRef.current) clearTimeout(safetyRevealRef.current);
      if (bufferingDelayRef.current) clearTimeout(bufferingDelayRef.current);
      if (stallRecoveryRef.current) clearTimeout(stallRecoveryRef.current);
      videoPrefetch.setPlaybackBuffering(team, false);
      slotRefs.current.forEach((el) => releaseVideoElement(el));
    };
  }, [team]);

  // Load any new target clip into the standby double-buffer slot (100% local RAM Blob URL when preloaded)
  useEffect(() => {
    if (!activeVideoUrl || !activeClipKey) return;

    prefetchScheduledKeyRef.current = '';
    const resolvedSrc =
      resolveStoryVideoUrl(activeVideoUrl, videoBlobMap) || videoPrefetch.resolveUrl(activeVideoUrl);

    setDeck((prev) => {
      if (prev.slots[prev.activeSlot]?.clipKey === activeClipKey) return prev;

      const outgoingEl = slotRefs.current[prev.activeSlot];
      if (outgoingEl) {
        try {
          outgoingEl.pause();
        } catch {}
        outgoingEl.muted = true;
        outgoingEl.volume = 0;
      }

      const hasOutgoingFrame = Boolean(prev.slots[prev.visibleSlot]?.src);
      const nextSlot = hasOutgoingFrame ? (prev.visibleSlot === 0 ? 1 : 0) : prev.activeSlot;
      const nextSlots = [...prev.slots];
      nextSlots[nextSlot] = {
        clipKey: activeClipKey,
        rawUrl: activeVideoUrl,
        src: resolvedSrc,
        role: phase,
      };

      return {
        activeSlot: nextSlot,
        visibleSlot: hasOutgoingFrame ? prev.visibleSlot : nextSlot,
        revealed: false,
        fadingOutSlot: hasOutgoingFrame ? prev.visibleSlot : null,
        slots: nextSlots,
      };
    });
  }, [activeClipKey, activeVideoUrl, phase, videoBlobMap]);

  // Reveal the incoming video slot cleanly on top of the frozen outgoing slot once decoded/playing,
  // then aggressively clear src="" + load() on the finished old slot after the 200ms fade to free GPU decoders & RAM!
  const revealSlot = useCallback((slotId, clipKey) => {
    if (safetyRevealRef.current) {
      clearTimeout(safetyRevealRef.current);
      safetyRevealRef.current = null;
    }
    setDeck((prev) => {
      if (prev.activeSlot !== slotId) return prev;
      if (prev.slots[slotId]?.clipKey !== clipKey) return prev;
      if (prev.revealed && prev.visibleSlot === slotId) return prev;

      const prevVisible = prev.visibleSlot !== slotId ? prev.visibleSlot : prev.fadingOutSlot;

      if (fadeCleanupRef.current) clearTimeout(fadeCleanupRef.current);
      if (prevVisible !== null && prevVisible !== slotId) {
        fadeCleanupRef.current = setTimeout(() => {
          // Aggressively release old hardware decoder & RAM as soon as the 200ms fade completes
          releaseVideoElement(slotRefs.current[prevVisible]);
          setDeck((cur) => {
            if (cur.activeSlot === prevVisible) return cur;
            const cleanedSlots = [...cur.slots];
            cleanedSlots[prevVisible] = { clipKey: '', rawUrl: '', src: '', role: null };
            return {
              ...cur,
              fadingOutSlot: cur.fadingOutSlot === prevVisible ? null : cur.fadingOutSlot,
              slots: cleanedSlots,
            };
          });
        }, 210);
      }

      return {
        ...prev,
        visibleSlot: slotId,
        revealed: true,
        fadingOutSlot: prevVisible !== slotId ? prevVisible : null,
      };
    });
  }, []);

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

  // Smoothly apply Smart Audio Focus volume & mute state ONLY onto the active slot (keep standby slot muted)
  useEffect(() => {
    const shouldMute = muted || Boolean(gameWinner) || volume <= 0.001;
    const targetVol = shouldMute ? 0 : Math.max(0, Math.min(1, Number(volume) || 0));
    const activeEl = slotRefs.current[deck.activeSlot];
    const standbyEl = slotRefs.current[1 - deck.activeSlot];

    if (standbyEl) {
      standbyEl.muted = true;
      standbyEl.volume = 0;
    }

    if (!activeEl) return;

    if (shouldMute) {
      activeEl.muted = true;
      activeEl.volume = 0;
      return;
    }

    let rafId;
    const startTime = performance.now();
    const durationMs = 180;
    const startVol = activeEl.muted ? 0 : activeEl.volume;

    activeEl.muted = false;

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const nextVol = startVol + (targetVol - startVol) * t;
      activeEl.volume = Math.max(0, Math.min(1, nextVol));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [muted, volume, gameWinner, phase, sceneIndex, runNonce, deck.activeSlot]);

  // Pause or resume active video when host toggles mid-game Pause Menu
  useEffect(() => {
    if (gameWinner) return;
    const activeEl = slotRefs.current[activeSlotRef.current];
    if (!activeEl) return;
    if (isPaused) {
      try {
        activeEl.pause();
      } catch {}
    } else if (activeEl.paused && activeEl.src && activeEl.readyState >= 2) {
      activeEl.play().catch(() => {});
    }
  }, [isPaused, gameWinner]);

  // Pause both video slots immediately if either team wins (keeping final frame frozen underneath winner overlay)
  useEffect(() => {
    if (!gameWinner) return;
    slotRefs.current.forEach((v) => {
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
      const delaySec = Math.max(0, Number(victoryExpandDelaySec || 0));
      if (delaySec > 0 && story.winnerVideoUrl) {
        setOutcomeVideoUrl(story.winnerVideoUrl);
        setPhase('ending');
        setRunNonce((n) => n + 1);
        onTeamWin(team, { delayExpandSec: delaySec, playedEndingInViewport: true });
      } else {
        setPhase('finished');
        onTeamWin(team, { delayExpandSec: 0, playedEndingInViewport: false });
      }
    } else {
      sfx.sceneTransition();
      setSceneIndex(nextIdx);
      setPhase('main');
      setRunNonce((n) => n + 1);
    }
  }, [sceneIndex, totalScenes, onTeamWin, team, victoryExpandDelaySec, story.winnerVideoUrl]);

  const openVotingWindow = useCallback(
    (remaining, effectiveDur) => {
      if (votingActiveRef.current || winnerRef.current) return;
      votingActiveRef.current = true;
      lastCountdownTickRef.current = null;
      setVotingActive(true);
      setVotePromptCount((c) => c + 1);
      setRemainingSec(remaining);
      setEffectiveTimerSec(effectiveDur);
      sfx.promptAppear();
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
    else {
      // 50-50 tie-breaker: always advance along the progressing / winning path!
      if (sceneMode === 'direct_failure') {
        chosen = correctChoice;
      } else {
        chosen = choice1VideoUrl || !choice2VideoUrl ? 1 : 2;
      }
    }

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

  // Track active mainVideo playback & sync voting countdown to exact remaining time
  const syncMainVideoTime = useCallback(() => {
    if (phaseRef.current !== 'main' || winnerRef.current) return;
    const v = slotRefs.current[activeSlotRef.current];
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    if (!revealedRef.current && v.paused) return;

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
    const v = slotRefs.current[activeSlotRef.current];
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    setProgressPct(Math.min(100, Math.round((v.currentTime / v.duration) * 100)));
  }, []);

  // Smooth 100ms timer polling during mainVideo playback
  useEffect(() => {
    if (phase !== 'main' || gameWinner || !mainVideoUrl) return;
    const id = setInterval(syncMainVideoTime, 100);
    return () => clearInterval(id);
  }, [phase, gameWinner, mainVideoUrl, syncMainVideoTime]);

  // Lockstep-synchronized video startup via Screen4SplitGame's canplay + rAF coordinator
  const activeSlotClipKey = deck.slots[deck.activeSlot]?.clipKey || '';
  useEffect(() => {
    if (gameWinner || !scene) return;

    // Wait one React commit until the double-buffer deck has mounted the incoming video in activeSlot
    if (activeVideoUrl && activeSlotClipKey !== activeClipKey) return;

    const activeEl = slotRefs.current[deck.activeSlot];
    const standbyEl = slotRefs.current[1 - deck.activeSlot];
    if (standbyEl) {
      try {
        standbyEl.pause();
      } catch {}
      standbyEl.muted = true;
      standbyEl.volume = 0;
    }

    if (safetyRevealRef.current) {
      clearTimeout(safetyRevealRef.current);
      safetyRevealRef.current = null;
    }

    if (phase === 'main') {
      votingActiveRef.current = false;
      setVotingActive(false);
      setRemainingSec(timerDuration);
      setEffectiveTimerSec(timerDuration);
      setProgressPct(0);

      if (mainVideoUrl && activeEl) {
        const syncKey = `${sceneIndex}:main:${mainVideoUrl}`;
        const forcePairSync = sceneIndex === 0 && runNonce === 0;
        safetyRevealRef.current = setTimeout(() => {
          revealSlot(deck.activeSlot, activeClipKey);
        }, 2600);
        const cleanupSync = onRequestSyncPlay?.(team, {
          syncKey,
          videoEl: activeEl,
          forcePairSync,
        });
        return () => {
          if (safetyRevealRef.current) {
            clearTimeout(safetyRevealRef.current);
            safetyRevealRef.current = null;
          }
          cleanupSync?.();
        };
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

    if (phase === 'outcome' || phase === 'ending') {
      setProgressPct(0);
      if (outcomeVideoUrl && activeEl) {
        const syncKey = `${sceneIndex}:${phase}:${outcomeVideoUrl}`;
        safetyRevealRef.current = setTimeout(() => {
          revealSlot(deck.activeSlot, activeClipKey);
        }, 2600);
        const cleanupSync = onRequestSyncPlay?.(team, {
          syncKey,
          videoEl: activeEl,
          forcePairSync: false,
        });
        return () => {
          if (safetyRevealRef.current) {
            clearTimeout(safetyRevealRef.current);
            safetyRevealRef.current = null;
          }
          cleanupSync?.();
        };
      } else if (phase === 'outcome') {
        const timer = setTimeout(() => completeOutcome(), 2500);
        return () => clearTimeout(timer);
      }
    }
  }, [
    deck.activeSlot,
    activeSlotClipKey,
    activeClipKey,
    activeVideoUrl,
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
    revealSlot,
  ]);

  // Handle Dev/Simulator Commands (Skip Timer / Skip Stage)
  useEffect(() => {
    if (!simulatorCommand || simulatorCommand.id === lastCmdIdRef.current) return;
    if (simulatorCommand.targetTeam !== 'both' && simulatorCommand.targetTeam !== team) return;
    if (gameWinner) return;

    lastCmdIdRef.current = simulatorCommand.id;

    const seekToVotingStart = () => {
      const v = slotRefs.current[activeSlotRef.current];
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

  // Keep SVG polygon overlay aligned 1:1 with the rendered video pixels for both 'contain' and 'cover' fit modes
  const computeVideoOverlayRect = useCallback(() => {
    const container = containerRef.current;
    const videoEl = slotRefs.current[activeSlotRef.current];
    if (!container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (cw <= 0 || ch <= 0) return;

    const vw = videoEl?.videoWidth || 16;
    const vh = videoEl?.videoHeight || 9;
    const ca = cw / ch;
    const va = vw / vh;
    const fitMode = videoDisplayStyle?.objectFit === 'contain' ? 'contain' : 'cover';

    let rw = cw;
    let rh = ch;
    if (fitMode === 'contain') {
      if (va > ca) {
        rw = cw;
        rh = cw / va;
      } else {
        rh = ch;
        rw = ch * va;
      }
    } else {
      if (va > ca) {
        rh = ch;
        rw = ch * va;
      } else {
        rw = cw;
        rh = cw / va;
      }
    }

    setVideoOverlayRect({
      left: (cw - rw) / 2,
      top: (ch - rh) / 2,
      width: rw,
      height: rh,
    });
  }, [videoDisplayStyle?.objectFit]);

  useEffect(() => {
    computeVideoOverlayRect();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(computeVideoOverlayRect);
    ro.observe(container);
    return () => ro.disconnect();
  }, [computeVideoOverlayRect, sceneIndex, phase, deck.activeSlot]);

  // Show per-scene Voting Question prominently for ~3.8s with digital glitch entrance & exit
  useEffect(() => {
    if (phase !== 'main' || !votingActive || gameWinner || !sceneQuestion) {
      setQuestionStage('hidden');
      return;
    }

    setQuestionStage('showing');
    const glitchOutTimer = setTimeout(() => setQuestionStage('exiting'), 3400);
    const hideTimer = setTimeout(() => setQuestionStage('hidden'), 3850);

    return () => {
      clearTimeout(glitchOutTimer);
      clearTimeout(hideTimer);
    };
  }, [phase, votingActive, gameWinner, sceneIndex, runNonce, sceneQuestion]);

  // Countdown Timer SFX: clean electronic tick each second, escalating in pitch during final 5s
  const countdownDisplaySec = Math.max(0, Math.ceil(remainingSec));
  useEffect(() => {
    if (phase !== 'main' || !votingActive || gameWinner || countdownDisplaySec <= 0) {
      lastCountdownTickRef.current = null;
      return;
    }
    if (lastCountdownTickRef.current !== countdownDisplaySec) {
      lastCountdownTickRef.current = countdownDisplaySec;
      sfx.timerTick(countdownDisplaySec);
    }
  }, [phase, votingActive, gameWinner, countdownDisplaySec]);

  if (!scene) {
    return <div className="w-full h-full bg-black" />;
  }

  const timeLeftSec = Math.max(0, Math.ceil(remainingSec));
  const timerRatio =
    effectiveTimerSec > 0 ? Math.max(0, Math.min(1, remainingSec / effectiveTimerSec)) : 0;
  const isUrgent = votingActive && timeLeftSec <= 5;

  const ringRadius = 23.5;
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

  const hideAllBecauseEmpty = !activeVideoUrl && phase !== 'finished';

  return (
    <div
      ref={containerRef}
      dir="rtl"
      data-team-muted={String(muted || Boolean(gameWinner) || volume <= 0.001)}
      data-team-volume={(muted || Boolean(gameWinner) ? 0 : volume).toFixed(2)}
      className="relative w-full h-full bg-black overflow-hidden select-none"
    >
      {/* ===================== SEAMLESS DOUBLE-BUFFERED A/B VIDEO DECK ===================== */}
      {[0, 1].map((slotId) => {
        const slot = deck.slots[slotId];
        if (!slot?.src) return null;

        const isActive = deck.activeSlot === slotId;
        const isVisible = deck.visibleSlot === slotId;
        const isFadingOut = deck.fadingOutSlot === slotId;

        let layerClass;
        if (hideAllBecauseEmpty) {
          layerClass = 'opacity-0 z-0 pointer-events-none';
        } else if (isActive) {
          layerClass = deck.revealed
            ? 'opacity-100 z-20 transition-opacity duration-150'
            : 'opacity-0 z-20 pointer-events-none';
        } else if (isVisible || isFadingOut) {
          layerClass = 'opacity-100 z-10 pointer-events-none';
        } else {
          layerClass = 'opacity-0 z-0 pointer-events-none';
        }

        const testId =
          isActive && slot.role === 'main'
            ? `video-main-${team}`
            : isActive && slot.role === 'outcome'
            ? `video-outcome-${team}`
            : undefined;

        return (
          <video
            key={slot.clipKey}
            ref={(el) => {
              slotRefs.current[slotId] = el;
            }}
            src={slot.src}
            preload="auto"
            playsInline
            muted={!isActive || muted}
            style={videoDisplayStyle}
            data-testid={testId}
            data-slot={slotId}
            data-slot-active={String(isActive)}
            onCanPlay={(e) => {
              if (slotId !== activeSlotRef.current) return;
              markBuffering(false);
              // Initial clip (no previous frame) or already playing -> reveal immediately
              if (deckRef.current.visibleSlot === slotId || !e.currentTarget.paused) {
                revealSlot(slotId, slot.clipKey);
              }
            }}
            onPlaying={() => {
              if (slotId !== activeSlotRef.current) return;
              markBuffering(false);
              revealSlot(slotId, slot.clipKey);
            }}
            onWaiting={() => {
              if (slotId !== activeSlotRef.current || winnerRef.current) return;
              markBuffering(true);
            }}
            onStalled={() => {
              if (slotId !== activeSlotRef.current || winnerRef.current) return;
              markBuffering(true);
            }}
            onLoadedMetadata={() => {
              if (slotId !== activeSlotRef.current) return;
              computeVideoOverlayRect();
              if (slot.role === 'main') syncMainVideoTime();
            }}
            onTimeUpdate={(e) => {
              if (slotId !== activeSlotRef.current) return;
              const ct = e.currentTarget.currentTime;
              if (ct > 0) {
                if (isBuffering) markBuffering(false);
                if (!revealedRef.current) {
                  revealSlot(slotId, slot.clipKey);
                }
                // Only enqueue fallback prefetch if any upcoming clip was NOT already preloaded into videoBlobMap
                if (ct >= 0.45 && prefetchScheduledKeyRef.current !== slot.clipKey) {
                  prefetchScheduledKeyRef.current = slot.clipKey;
                  const uncachedNext = nextPrefetchQueueRef.current.filter(
                    (u) => !(videoBlobMap && videoBlobMap[u])
                  );
                  if (uncachedNext.length > 0) {
                    videoPrefetch.enqueue(uncachedNext);
                  }
                }
              }
              if (slot.role === 'main') syncMainVideoTime();
              else if (slot.role === 'outcome') syncOutcomeVideoTime();
            }}
            onEnded={() => {
              if (slotId !== activeSlotRef.current) return;
              markBuffering(false);
              if (slot.role === 'main') lockVotesAndTransition();
              else if (slot.role === 'outcome') completeOutcome();
            }}
            className={`absolute inset-0 w-full h-full ${layerClass}`}
          />
        );
      })}

      {/* Sleek Non-Blocking Buffering Indicator (shown ONLY if active clip stalls >350ms) */}
      {isBuffering && !gameWinner && (
        <div
          data-testid={`buffering-indicator-${team}`}
          className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-[32] px-3.5 py-1.5 rounded-full bg-[#09061a]/78 backdrop-blur-md ring-1 ring-white/15 flex items-center gap-2 shadow-xl animate-fade-in"
        >
          <span
            className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: `${teamColor} transparent ${teamColor} ${teamColor}` }}
          />
          <span className="text-[11px] font-display font-bold text-white/85 tracking-wide">
            טוען...
          </span>
        </div>
      )}

      {/* ===================== VISUAL CHOICE SVG POLYGON MASK OVERLAY (YELLOW = 1, CYAN = 2) ===================== */}
      {phase === 'main' && votingActive && !gameWinner && hasPolygons && (
        <div
          aria-hidden="true"
          data-testid={`polygon-overlay-${team}`}
          className="pointer-events-none absolute inset-0 z-[25] overflow-hidden animate-fade-in"
        >
          <div
            className="absolute inset-0"
            style={{
              transform: videoDisplayStyle?.transform,
              transformOrigin: 'center center',
            }}
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute"
              style={
                videoOverlayRect
                  ? {
                      left: `${videoOverlayRect.left}px`,
                      top: `${videoOverlayRect.top}px`,
                      width: `${videoOverlayRect.width}px`,
                      height: `${videoOverlayRect.height}px`,
                    }
                  : { inset: 0, width: '100%', height: '100%' }
              }
            >
              {choice1Polygon.length >= 3 && (
                <polygon
                  data-testid={`polygon-choice1-${team}`}
                  points={choice1Polygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="#FACC15"
                  stroke="#FACC15"
                  strokeWidth={displayPct1 > displayPct2 ? 4 : 3}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="animate-polygon-pulse"
                  style={{
                    filter:
                      displayPct1 > displayPct2
                        ? 'drop-shadow(0 0 14px rgba(250,204,21,1)) drop-shadow(0 0 26px rgba(250,204,21,0.75))'
                        : 'drop-shadow(0 0 10px rgba(250,204,21,0.92))',
                  }}
                />
              )}

              {choice2Polygon.length >= 3 && (
                <polygon
                  data-testid={`polygon-choice2-${team}`}
                  points={choice2Polygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="#22D3EE"
                  stroke="#22D3EE"
                  strokeWidth={displayPct2 > displayPct1 ? 4 : 3}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="animate-polygon-pulse"
                  style={{
                    animationDelay: '0.45s',
                    filter:
                      displayPct2 > displayPct1
                        ? 'drop-shadow(0 0 14px rgba(34,211,238,1)) drop-shadow(0 0 26px rgba(34,211,238,0.75))'
                        : 'drop-shadow(0 0 10px rgba(34,211,238,0.92))',
                  }}
                />
              )}
            </svg>
          </div>
        </div>
      )}

      {/* ===================== QUESTION BANNER (CUSTOM IMAGE THEME vs ARCADE vs DEFAULT SVG) ===================== */}
      {phase === 'main' &&
        votingActive &&
        !gameWinner &&
        sceneQuestion &&
        questionStage !== 'hidden' &&
        (customTheme ? (
          <div
            data-testid={`voting-question-${team}`}
            data-question-stage={questionStage}
            className="pointer-events-none absolute inset-x-0 top-[15%] sm:top-[17%] z-[35] flex flex-col items-center justify-center px-4 sm:px-7 text-center"
          >
            <div
              key={`q-banner-custom-${sceneIndex}-${runNonce}-${questionStage}`}
              className={`relative w-[94%] max-w-[680px] aspect-[1200/250] flex items-center justify-center ${
                questionStage === 'exiting' ? 'animate-cyber-glitch-out' : 'animate-cyber-glitch-in'
              }`}
            >
              <img
                src={
                  customTheme.hasLayeredV2
                    ? isClick
                      ? customTheme.assets.gameplayQClick
                      : customTheme.assets.gameplayQFight
                    : customTheme.assets.questionBanner
                }
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_14px_34px_rgba(0,0,0,0.88)]"
              />
              {/* Animated Top & Bottom Laser Streaks */}
              <div className="pointer-events-none absolute top-[9%] left-[12%] right-[12%] h-[2px] overflow-hidden opacity-80">
                <div
                  className="w-1/2 h-full animate-led-h"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${customTheme.primary}, #ffffff, ${customTheme.secondary}, transparent)`,
                  }}
                />
              </div>
              <div className="pointer-events-none absolute bottom-[9%] left-[12%] right-[12%] h-[2px] overflow-hidden opacity-80">
                <div
                  className="w-1/2 h-full animate-led-h-rev"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${customTheme.secondary}, #ffffff, ${customTheme.primary}, transparent)`,
                  }}
                />
              </div>
              <div className="relative z-10 w-[84%] flex items-center justify-center">
                <AutoFitQuestionText text={sceneQuestion} />
              </div>
            </div>
          </div>
        ) : isArcade ? (
          <div
            data-testid={`voting-question-${team}`}
            data-question-stage={questionStage}
            className="pointer-events-none absolute inset-x-0 top-[17%] sm:top-[18%] z-[35] flex flex-col items-center justify-center px-4 sm:px-7 text-center"
          >
            <div
              key={`q-banner-arcade-${sceneIndex}-${runNonce}-${questionStage}`}
              className={`relative w-[92%] max-w-[660px] h-[72px] sm:h-[88px] flex items-center justify-center arcade-skew bg-[#0b0a14]/92 border-y-2 border-white/25 shadow-[0_14px_38px_rgba(0,0,0,0.85)] ${
                questionStage === 'exiting' ? 'animate-cyber-glitch-out' : 'animate-cyber-glitch-in'
              }`}
              style={{
                borderLeft: `6px solid ${isClick ? '#00F0FF' : '#FF007F'}`,
                borderRight: `6px solid ${isClick ? '#00F0FF' : '#FF007F'}`,
              }}
            >
              <div className="arcade-unskew w-full flex items-center justify-center">
                <AutoFitQuestionText text={sceneQuestion} />
              </div>
            </div>
          </div>
        ) : (
          <div
            data-testid={`voting-question-${team}`}
            data-question-stage={questionStage}
            className="pointer-events-none absolute inset-x-0 top-[18%] sm:top-[19%] z-[35] flex flex-col items-center justify-center px-4 sm:px-7 text-center"
          >
            <div
              key={`q-banner-${sceneIndex}-${runNonce}-${questionStage}`}
              className={`relative w-[92%] max-w-[660px] h-[76px] sm:h-[92px] md:h-[106px] flex items-center justify-center ${
                questionStage === 'exiting' ? 'animate-cyber-glitch-out' : 'animate-cyber-glitch-in'
              }`}
            >
              {/* Frosted Dark Translucent Chamfered Interior (clipped cleanly to exact SVG octagon) */}
              <div
                aria-hidden="true"
                className="hud-question-clip pointer-events-none absolute inset-0 backdrop-blur-xl overflow-hidden"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(14, 16, 46, 0.84) 0%, rgba(7, 10, 28, 0.92) 55%, rgba(12, 26, 50, 0.86) 100%)',
                  boxShadow: 'inset 0 0 32px rgba(34, 211, 238, 0.22), inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                {/* Animated Glass Shimmer Sweep */}
                <div
                  className="absolute inset-y-0 w-1/3 animate-hud-shimmer opacity-25"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent, rgba(103, 232, 249, 0.55), transparent)',
                  }}
                />
              </div>

              {/* Exact Angled Cyan Neon Double-Layered SVG Frame (No top header text) */}
              <svg
                viewBox="0 0 760 130"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
              >
                <defs>
                  <linearGradient id={`q-side-grad-${team}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#22D3EE" />
                    <stop offset="50%" stopColor="#A855F7" />
                    <stop offset="100%" stopColor="#C084FC" />
                  </linearGradient>
                  <linearGradient id={`q-bottom-laser-${team}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
                    <stop offset="20%" stopColor="#22D3EE" stopOpacity="1" />
                    <stop offset="50%" stopColor="#E0F9FF" stopOpacity="1" />
                    <stop offset="80%" stopColor="#22D3EE" stopOpacity="1" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
                  </linearGradient>
                  <filter id={`q-cyan-glow-${team}`} x="-20%" y="-40%" width="140%" height="180%">
                    <feGaussianBlur stdDeviation="3.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Base Chamfered Octagon Frame */}
                <polygon
                  points="36,10 724,10 746,32 746,98 724,120 36,120 14,98 14,32"
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.45)"
                  strokeWidth="1.6"
                />

                {/* Inner Inset Fine Tech Border */}
                <polygon
                  points="40,16 720,16 740,36 740,94 720,114 40,114 20,94 20,36"
                  fill="none"
                  stroke="rgba(103, 232, 249, 0.18)"
                  strokeWidth="1"
                />

                {/* Top Center Subtle Cyber Notch (Clean — NO text) + Slanted Tech Hashes */}
                <polyline
                  points="240,10 256,22 504,22 520,10"
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.48)"
                  strokeWidth="1.4"
                />
                <line
                  x1="286"
                  y1="10"
                  x2="474"
                  y2="10"
                  stroke={`url(#q-bottom-laser-${team})`}
                  strokeWidth="2.6"
                  filter={`url(#q-cyan-glow-${team})`}
                />
                {/* Left & Right Top Tech Hash Ticks */}
                <g stroke="#22D3EE" strokeWidth="2.4" strokeOpacity="0.82" strokeLinecap="square">
                  <line x1="205" y1="18" x2="212" y2="11" />
                  <line x1="214" y1="18" x2="221" y2="11" />
                  <line x1="223" y1="18" x2="230" y2="11" />
                  <line x1="530" y1="11" x2="537" y2="18" />
                  <line x1="539" y1="11" x2="546" y2="18" />
                  <line x1="548" y1="11" x2="555" y2="18" />
                </g>

                {/* Double-Layered Glowing Cyan Corner Brackets (4 Corners) */}
                <g
                  fill="none"
                  stroke="#22D3EE"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  className="animate-hud-led-pulse"
                >
                  {/* Top-Left Outer + Inner Corner */}
                  <polyline points="14,56 14,32 36,10 144,10" strokeWidth="3.2" stroke="#67E8F9" />
                  <polyline points="20,52 20,35 39,16 122,16" strokeWidth="1.4" strokeOpacity="0.72" />
                  {/* Top-Right Outer + Inner Corner */}
                  <polyline points="616,10 724,10 746,32 746,56" strokeWidth="3.2" stroke="#67E8F9" />
                  <polyline points="638,16 721,16 740,35 740,52" strokeWidth="1.4" strokeOpacity="0.72" />
                  {/* Bottom-Left Outer + Inner Corner */}
                  <polyline points="14,74 14,98 36,120 156,120" strokeWidth="3.2" stroke="#67E8F9" />
                  <polyline points="20,78 20,95 39,114 132,114" strokeWidth="1.4" strokeOpacity="0.72" />
                  {/* Bottom-Right Outer + Inner Corner */}
                  <polyline points="604,120 724,120 746,98 746,74" strokeWidth="3.2" stroke="#67E8F9" />
                  <polyline points="628,114 721,114 740,95 740,78" strokeWidth="1.4" strokeOpacity="0.72" />
                </g>

                {/* Bottom Center Glowing Cyan Laser Core Bar */}
                <line
                  x1="218"
                  y1="120"
                  x2="542"
                  y2="120"
                  stroke={`url(#q-bottom-laser-${team})`}
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  filter={`url(#q-cyan-glow-${team})`}
                />

                {/* Left & Right Vertical Purple-Cyan Glowing Edge Pills (Exact Signature Accent) */}
                <g className="animate-hud-side-pulse">
                  <line
                    x1="5"
                    y1="40"
                    x2="5"
                    y2="90"
                    stroke={`url(#q-side-grad-${team})`}
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                  <line
                    x1="755"
                    y1="40"
                    x2="755"
                    y2="90"
                    stroke={`url(#q-side-grad-${team})`}
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                </g>

                {/* Animated Laser Light Streaks Traveling Around the Full SVG Border */}
                <path
                  d="M 36,10 L 724,10 L 746,32 L 746,98 L 724,120 L 36,120 L 14,98 L 14,32 Z"
                  pathLength="1000"
                  fill="none"
                  stroke="#67E8F9"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  className="animate-hud-laser-cyan"
                  style={{ filter: 'drop-shadow(0 0 8px #22D3EE)' }}
                />
                <path
                  d="M 36,10 L 724,10 L 746,32 L 746,98 L 724,120 L 36,120 L 14,98 L 14,32 Z"
                  pathLength="1000"
                  fill="none"
                  stroke="#C084FC"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  className="animate-hud-laser-violet"
                  style={{ filter: 'drop-shadow(0 0 8px #A855F7)' }}
                />
              </svg>

              {/* Single-Line Auto-Fit Sharp High-Contrast Hebrew Question Text */}
              <AutoFitQuestionText text={sceneQuestion} />
            </div>
          </div>
        ))}

      {/* ===================== BOTTOM CHOICE HUD + TIMER (CUSTOM IMAGE THEME vs ARCADE vs DEFAULT SVG) ===================== */}
      {phase === 'main' &&
        votingActive &&
        !gameWinner &&
        (customTheme?.hasLayeredV2 ? (() => {
          // Layered V2 per-team choice HUD: Click (Blue) has 1 on Left, 2 on Right; Fight (Crimson) has 2 on Left, 1 on Right
          const leftOpt = isClick
            ? { num: 1, label: choice1Label, pct: displayPct1 }
            : { num: 2, label: choice2Label, pct: displayPct2 };
          const rightOpt = isClick
            ? { num: 2, label: choice2Label, pct: displayPct2 }
            : { num: 1, label: choice1Label, pct: displayPct1 };
          const sideGlow = isClick ? '#22d3ee' : '#f43f5e';
          const barImg = isClick
            ? customTheme.assets.gameplayChoiceClick
            : customTheme.assets.gameplayChoiceFight;

          return (
          <div
            data-testid={`voting-overlay-${team}`}
            className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end items-center px-2 sm:px-4 pb-2 sm:pb-4"
          >
            <div className="animate-custom-choice-up relative w-full max-w-[760px] aspect-[1241/360] pointer-events-auto select-none">
              <img
                src={barImg}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_14px_38px_rgba(0,0,0,0.92)]"
              />

              {/* LEFT WING SLOT (Matches Left Numbered Circle on Team Artwork) */}
              <button
                type="button"
                data-no-click-sfx="true"
                onClick={() => onQuickVote?.(team, leftOpt.num)}
                onMouseEnter={() => sfx.hover()}
                aria-label={leftOpt.label}
                data-testid={`vote-bar-${team}-${leftOpt.num}`}
                className={`${
                  customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn rounded-lg'
                } absolute left-[15.5%] top-[16%] w-[27.5%] h-[68%] flex flex-col justify-center px-2 sm:px-3 gap-1 cursor-pointer focus:outline-none`}
              >
                <div dir="rtl" className="flex items-center justify-between gap-1.5 w-full">
                  <span className="font-display font-black text-white text-xs sm:text-sm md:text-base leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.98)]">
                    {leftOpt.label}
                  </span>
                  <span
                    data-testid={`vote-pct-${team}-${leftOpt.num}`}
                    dir="ltr"
                    className="shrink-0 font-hud font-black text-xs sm:text-base tabular-nums text-white"
                    style={{ textShadow: `0 0 10px ${sideGlow}` }}
                  >
                    {leftOpt.pct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${totalVotes === 0 ? 0 : leftOpt.pct}%`,
                      backgroundColor: sideGlow,
                      boxShadow: `0 0 10px ${sideGlow}`,
                    }}
                  />
                </div>
              </button>

              {/* CENTER CIRCULAR TIMER OVER STOPWATCH ICON */}
              <div className="pointer-events-none absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 w-[14%] aspect-square flex items-center justify-center">
                <svg className="w-[88%] h-[88%] -rotate-90" viewBox="0 0 64 64">
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke={isUrgent ? '#FACC15' : sideGlow}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-100"
                  />
                </svg>
                <span
                  data-testid={`timer-${team}`}
                  className={`absolute font-hud font-black text-sm sm:text-lg md:text-xl tabular-nums leading-none ${
                    isUrgent ? 'text-[#FACC15] animate-pulse' : 'text-white'
                  }`}
                  style={{ textShadow: `0 2px 10px rgba(0,0,0,0.98), 0 0 12px ${sideGlow}` }}
                >
                  {timeLeftSec}
                </span>
              </div>

              {/* RIGHT WING SLOT (Matches Right Numbered Circle on Team Artwork) */}
              <button
                type="button"
                data-no-click-sfx="true"
                onClick={() => onQuickVote?.(team, rightOpt.num)}
                onMouseEnter={() => sfx.hover()}
                aria-label={rightOpt.label}
                data-testid={`vote-bar-${team}-${rightOpt.num}`}
                className={`${
                  customTheme.isNativeLayered ? 'native-contour-btn' : 'custom-layer-btn rounded-lg'
                } absolute right-[15.5%] top-[16%] w-[27.5%] h-[68%] flex flex-col justify-center px-2 sm:px-3 gap-1 cursor-pointer focus:outline-none`}
              >
                <div dir="rtl" className="flex items-center justify-between gap-1.5 w-full">
                  <span className="font-display font-black text-white text-xs sm:text-sm md:text-base leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.98)]">
                    {rightOpt.label}
                  </span>
                  <span
                    data-testid={`vote-pct-${team}-${rightOpt.num}`}
                    dir="ltr"
                    className="shrink-0 font-hud font-black text-xs sm:text-base tabular-nums text-white"
                    style={{ textShadow: `0 0 10px ${sideGlow}` }}
                  >
                    {rightOpt.pct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${totalVotes === 0 ? 0 : rightOpt.pct}%`,
                      backgroundColor: sideGlow,
                      boxShadow: `0 0 10px ${sideGlow}`,
                    }}
                  />
                </div>
              </button>
            </div>
          </div>
          );
        })() : customTheme ? (
          <div
            data-testid={`voting-overlay-${team}`}
            className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end items-center px-2 sm:px-4 pb-2 sm:pb-4"
          >
            <div className="animate-custom-choice-up relative w-full max-w-[740px] aspect-[1600/290] pointer-events-auto select-none">
              <img
                src={customTheme.assets.choiceBar}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_14px_38px_rgba(0,0,0,0.9)]"
              />

              {/* LEFT WING SLOT (Choice 2 in RTL) */}
              <button
                type="button"
                data-no-click-sfx="true"
                onClick={() => onQuickVote?.(team, 2)}
                onMouseEnter={() => sfx.hover()}
                aria-label={choice2Label}
                data-testid={`vote-bar-${team}-2`}
                className="custom-img-hitbox absolute left-[3.5%] top-[18%] w-[36%] h-[64%] rounded-lg flex flex-col justify-center px-3 sm:px-4 gap-1 text-right cursor-pointer focus:outline-none"
              >
                <div dir="rtl" className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 sm:w-7 sm:h-7 rounded-md font-hud font-black text-sm sm:text-base flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: customTheme.primary,
                        color: '#050814',
                        boxShadow: `0 0 12px ${customTheme.primary}`,
                      }}
                    >
                      2
                    </span>
                    <span className="font-display font-black text-white text-xs sm:text-base leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                      {choice2Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-2`}
                    dir="ltr"
                    className="shrink-0 font-hud font-black text-sm sm:text-lg tabular-nums text-white drop-shadow-[0_0_8px_rgba(0,0,0,0.95)]"
                  >
                    {displayPct2}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/55 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${totalVotes === 0 ? 0 : displayPct2}%`,
                      backgroundColor: customTheme.primary,
                      boxShadow: `0 0 10px ${customTheme.primary}`,
                    }}
                  />
                </div>
              </button>

              {/* CENTER CIRCULAR TIMER SLOT OVER ARTWORK DIAL */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[15%] aspect-square flex items-center justify-center">
                <svg className="w-[82%] h-[82%] -rotate-90" viewBox="0 0 64 64">
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke={isUrgent ? '#F43F5E' : customTheme.accent}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-100"
                  />
                </svg>
                <span
                  data-testid={`timer-${team}`}
                  className={`absolute font-hud font-black text-base sm:text-xl md:text-2xl tabular-nums leading-none ${
                    isUrgent ? 'text-[#FB7185] animate-pulse' : 'text-white'
                  }`}
                  style={{ textShadow: '0 2px 10px rgba(0,0,0,0.98)' }}
                >
                  {timeLeftSec}
                </span>
              </div>

              {/* RIGHT WING SLOT (Choice 1 in RTL) */}
              <button
                type="button"
                data-no-click-sfx="true"
                onClick={() => onQuickVote?.(team, 1)}
                onMouseEnter={() => sfx.hover()}
                aria-label={choice1Label}
                data-testid={`vote-bar-${team}-1`}
                className="custom-img-hitbox absolute right-[3.5%] top-[18%] w-[36%] h-[64%] rounded-lg flex flex-col justify-center px-3 sm:px-4 gap-1 text-right cursor-pointer focus:outline-none"
              >
                <div dir="rtl" className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 sm:w-7 sm:h-7 rounded-md font-hud font-black text-sm sm:text-base flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: customTheme.accent,
                        color: '#050814',
                        boxShadow: `0 0 12px ${customTheme.accent}`,
                      }}
                    >
                      1
                    </span>
                    <span className="font-display font-black text-white text-xs sm:text-base leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                      {choice1Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-1`}
                    dir="ltr"
                    className="shrink-0 font-hud font-black text-sm sm:text-lg tabular-nums text-white drop-shadow-[0_0_8px_rgba(0,0,0,0.95)]"
                  >
                    {displayPct1}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/55 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${totalVotes === 0 ? 0 : displayPct1}%`,
                      backgroundColor: customTheme.accent,
                      boxShadow: `0 0 10px ${customTheme.accent}`,
                    }}
                  />
                </div>
              </button>
            </div>
          </div>
        ) : isArcade ? (
          <div
            data-testid={`voting-overlay-${team}`}
            className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end items-center px-3 sm:px-5 pb-3 sm:pb-5 animate-fade-in"
          >
            <div className="w-full max-w-[660px] flex flex-col items-center gap-2.5">
              {/* Asphalt Speed/Timer Module: Pitch-Black Angled Box stacked over Solid Alert Crimson (#E6192E) Strip */}
              <div className="arcade-skew overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.85)] border border-white/25">
                <div className="bg-[#08070e] px-5 py-1.5 text-center">
                  <span
                    data-testid={`timer-${team}`}
                    dir="ltr"
                    className={`arcade-unskew arcade-num block text-2xl sm:text-3xl leading-none ${
                      isUrgent ? 'text-[#FFE600]' : 'text-white'
                    }`}
                  >
                    00:{String(timeLeftSec).padStart(2, '0')}
                  </span>
                </div>
                <div className="bg-[#e6192e] px-4 py-0.5 text-center">
                  <span className="arcade-unskew block text-[10px] font-black tracking-[0.22em] text-white uppercase">
                    VOTE TIME
                  </span>
                </div>
              </div>

              {/* -14deg Skewed Choice Bars with High-Contrast Badges + Nitro Progress Strip */}
              <div dir="rtl" className="w-full pointer-events-auto grid grid-cols-2 gap-3 sm:gap-4 px-2">
                {/* CHOICE 1 (RIGHT): CTA YELLOW (#FFE600) */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 1)}
                  aria-label={choice1Label}
                  data-testid={`vote-bar-${team}-1`}
                  className={`arcade-skew relative overflow-hidden bg-[#08070e]/92 border-2 transition-all duration-200 focus:outline-none ${
                    displayPct1 > displayPct2
                      ? 'border-[#FFE600] shadow-[0_0_24px_rgba(255,230,0,0.45)]'
                      : 'border-white/25 hover:border-[#FFE600]'
                  }`}
                >
                  <div className="arcade-unskew px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-right">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 sm:w-8 sm:h-8 bg-[#FFE600] text-black font-black text-lg flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="font-black italic text-white text-sm sm:text-base leading-tight truncate">
                        {choice1Label}
                      </span>
                    </div>
                    <span
                      data-testid={`vote-pct-${team}-1`}
                      dir="ltr"
                      className="arcade-num shrink-0 text-lg sm:text-xl text-[#FFE600]"
                    >
                      {displayPct1}%
                    </span>
                  </div>
                  {/* Nitro-style Bottom Progress Bar */}
                  <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#FFE600] transition-all duration-300"
                      style={{ width: `${totalVotes === 0 ? 0 : displayPct1}%` }}
                    />
                  </div>
                </button>

                {/* CHOICE 2 (LEFT): SHOCKWAVE CYAN/MAGENTA */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 2)}
                  aria-label={choice2Label}
                  data-testid={`vote-bar-${team}-2`}
                  className={`arcade-skew relative overflow-hidden bg-[#08070e]/92 border-2 transition-all duration-200 focus:outline-none ${
                    displayPct2 > displayPct1
                      ? 'border-[#00F0FF] shadow-[0_0_24px_rgba(0,240,255,0.45)]'
                      : 'border-white/25 hover:border-[#00F0FF]'
                  }`}
                >
                  <div className="arcade-unskew px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-right">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 sm:w-8 sm:h-8 bg-[#00F0FF] text-black font-black text-lg flex items-center justify-center shrink-0">
                        2
                      </span>
                      <span className="font-black italic text-white text-sm sm:text-base leading-tight truncate">
                        {choice2Label}
                      </span>
                    </div>
                    <span
                      data-testid={`vote-pct-${team}-2`}
                      dir="ltr"
                      className="arcade-num shrink-0 text-lg sm:text-xl text-[#00F0FF]"
                    >
                      {displayPct2}%
                    </span>
                  </div>
                  {/* Nitro-style Shockwave Progress Bar */}
                  <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full arcade-shockwave-fill transition-all duration-300"
                      style={{ width: `${totalVotes === 0 ? 0 : displayPct2}%` }}
                    />
                  </div>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            data-testid={`voting-overlay-${team}`}
            className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end items-center px-3 sm:px-5 pb-3 sm:pb-5 animate-fade-in"
          >
          <div className="relative w-full max-w-[660px] flex flex-col items-center">
            {/* Floating Purple/Magenta Glowing Circular Timer Ring (sits right above center seam) */}
            <div
              className={`relative z-20 -mb-4 w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-transform duration-300 ${
                isUrgent ? 'scale-110' : 'scale-100'
              }`}
              style={{
                filter: isUrgent
                  ? 'drop-shadow(0 0 14px rgba(244, 63, 94, 0.95))'
                  : 'drop-shadow(0 0 12px rgba(217, 70, 239, 0.85)) drop-shadow(0 0 22px rgba(168, 85, 247, 0.55))',
              }}
            >
              <svg viewBox="0 0 72 72" className="w-full h-full overflow-visible">
                <defs>
                  <radialGradient id={`timer-core-${team}`} cx="50%" cy="45%" r="55%">
                    <stop offset="0%" stopColor="rgba(42, 14, 74, 0.92)" />
                    <stop offset="100%" stopColor="rgba(12, 6, 26, 0.96)" />
                  </radialGradient>
                </defs>

                {/* Subtle Stopwatch Crown Accent at 12 o'clock */}
                <rect
                  x="32"
                  y="1.5"
                  width="8"
                  height="3.2"
                  rx="1.2"
                  fill={isUrgent ? '#F43F5E' : '#E879F9'}
                />
                <line
                  x1="36"
                  y1="4.7"
                  x2="36"
                  y2="8"
                  stroke={isUrgent ? '#F43F5E' : '#E879F9'}
                  strokeWidth="2.4"
                />

                {/* Dark Circular Core */}
                <circle
                  cx="36"
                  cy="36"
                  r="27"
                  fill={`url(#timer-core-${team})`}
                  stroke={isUrgent ? 'rgba(244,63,94,0.45)' : 'rgba(217,70,239,0.45)'}
                  strokeWidth="1.5"
                />

                {/* Outer Segmented Rotating Tech Ring */}
                <circle
                  cx="36"
                  cy="36"
                  r="31.5"
                  fill="none"
                  stroke={isUrgent ? '#FB7185' : '#D946EF'}
                  strokeWidth="2.2"
                  strokeDasharray="18 8 6 8 24 10"
                  strokeLinecap="round"
                  className="animate-timer-outer-spin"
                  opacity="0.85"
                />

                {/* Inner Track */}
                <circle
                  cx="36"
                  cy="36"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3.5"
                />

                {/* Live Depleting Neon Progress Ring */}
                <circle
                  cx="36"
                  cy="36"
                  r={ringRadius}
                  fill="none"
                  stroke={isUrgent ? '#F43F5E' : '#E879F9'}
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 36 36)"
                  className="transition-all duration-100"
                />
              </svg>
              <span
                data-testid={`timer-${team}`}
                className={`absolute text-lg sm:text-xl font-hud font-black tabular-nums leading-none ${
                  isUrgent ? 'text-[#FB7185]' : 'text-white'
                }`}
                style={{
                  textShadow: isUrgent
                    ? '0 0 12px rgba(244, 63, 94, 0.95)'
                    : '0 0 12px rgba(232, 121, 249, 0.9)',
                }}
              >
                {timeLeftSec}
              </span>
            </div>

            {/* Unified Dual-Color Cyber-HUD Chassis (Yellow/Gold Right = 1, Cyan Left = 2) */}
            <div className="relative w-full pointer-events-auto pt-4 pb-3 px-3 sm:px-4">
              {/* Frosted Dark Translucent Chamfered Interior */}
              <div
                aria-hidden="true"
                className="hud-dual-clip pointer-events-none absolute inset-0 backdrop-blur-md"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(6, 22, 36, 0.84) 0%, rgba(7, 13, 25, 0.88) 50%, rgba(28, 20, 8, 0.84) 100%)',
                }}
              />

              {/* Exact Dual-Panel Outer SVG Frame (Cyan Left Half / Gold Right Half + Stepped Top Shoulders + Tech Hashes) */}
              <svg
                viewBox="0 0 760 126"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
              >
                <defs>
                  <filter id={`dual-cyan-glow-${team}`} x="-15%" y="-30%" width="130%" height="160%">
                    <feGaussianBlur stdDeviation="2.8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id={`dual-gold-glow-${team}`} x="-15%" y="-30%" width="130%" height="160%">
                    <feGaussianBlur stdDeviation="2.8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* LEFT HALF: NEON CYAN (#22D3EE) */}
                <g fill="none" strokeLinecap="square" strokeLinejoin="miter">
                  {/* Base Cyan Perimeter */}
                  <polyline
                    points="380,118 20,118 6,102 6,26 20,12 248,12 316,12 332,24 352,24"
                    stroke="rgba(34, 211, 238, 0.55)"
                    strokeWidth="1.8"
                  />
                  {/* Glowing Cyan Outer Corner & Top Shoulder Accents */}
                  <polyline
                    points="6,66 6,26 20,12 110,12"
                    stroke="#22D3EE"
                    strokeWidth="3.4"
                    filter={`url(#dual-cyan-glow-${team})`}
                  />
                  <polyline
                    points="6,78 6,102 20,118 118,118"
                    stroke="#22D3EE"
                    strokeWidth="3.4"
                    filter={`url(#dual-cyan-glow-${team})`}
                  />
                  {/* Cyan Stepped Top LED Bar next to Timer */}
                  <line
                    x1="238"
                    y1="10"
                    x2="314"
                    y2="10"
                    stroke="#67E8F9"
                    strokeWidth="4.2"
                    filter={`url(#dual-cyan-glow-${team})`}
                  />
                  {/* 3 Slanted Cyan Tech Dashes next to Timer */}
                  <g stroke="#22D3EE" strokeWidth="2.4" opacity="0.88">
                    <line x1="322" y1="19" x2="328" y2="11" />
                    <line x1="330" y1="19" x2="336" y2="11" />
                    <line x1="338" y1="19" x2="344" y2="11" />
                  </g>
                  {/* Animated Cyan Energy Streak along Left Chassis */}
                  <polyline
                    points="380,118 20,118 6,102 6,26 20,12 316,12"
                    pathLength="400"
                    stroke="#A5F3FC"
                    strokeWidth="2.6"
                    className="hud-dash-flow"
                    filter={`url(#dual-cyan-glow-${team})`}
                  />
                </g>

                {/* RIGHT HALF: NEON YELLOW / GOLD (#FACC15) */}
                <g fill="none" strokeLinecap="square" strokeLinejoin="miter">
                  {/* Base Gold Perimeter */}
                  <polyline
                    points="380,118 740,118 754,102 754,26 740,12 512,12 444,12 428,24 408,24"
                    stroke="rgba(250, 204, 21, 0.55)"
                    strokeWidth="1.8"
                  />
                  {/* Glowing Gold Outer Corner & Top Shoulder Accents */}
                  <polyline
                    points="754,66 754,26 740,12 650,12"
                    stroke="#FACC15"
                    strokeWidth="3.4"
                    filter={`url(#dual-gold-glow-${team})`}
                  />
                  <polyline
                    points="754,78 754,102 740,118 642,118"
                    stroke="#FACC15"
                    strokeWidth="3.4"
                    filter={`url(#dual-gold-glow-${team})`}
                  />
                  {/* Gold Stepped Top LED Bar next to Timer */}
                  <line
                    x1="446"
                    y1="10"
                    x2="522"
                    y2="10"
                    stroke="#FDE047"
                    strokeWidth="4.2"
                    filter={`url(#dual-gold-glow-${team})`}
                  />
                  {/* 3 Slanted Gold Tech Dashes next to Timer */}
                  <g stroke="#FACC15" strokeWidth="2.4" opacity="0.88">
                    <line x1="416" y1="11" x2="422" y2="19" />
                    <line x1="424" y1="11" x2="430" y2="19" />
                    <line x1="432" y1="11" x2="438" y2="19" />
                  </g>
                  {/* Animated Gold Energy Streak along Right Chassis */}
                  <polyline
                    points="380,118 740,118 754,102 754,26 740,12 444,12"
                    pathLength="400"
                    stroke="#FEF08A"
                    strokeWidth="2.6"
                    className="hud-dash-flow-rev"
                    filter={`url(#dual-gold-glow-${team})`}
                  />
                </g>
              </svg>

              {/* Inner Choice Cards Row (RTL: Right = Choice 1 Gold [1 | text | %], Left = Choice 2 Cyan [2 | text | %]) */}
              <div dir="rtl" className="relative z-10 grid grid-cols-2 gap-2.5 sm:gap-3">
                {/* CHOICE 1 (RIGHT): NEON YELLOW / GOLD */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 1)}
                  aria-label={choice1Label}
                  data-testid={`vote-bar-${team}-1`}
                  className={`group relative overflow-hidden px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 text-right transition-all duration-200 focus:outline-none border-[1.5px] ${
                    displayPct1 > displayPct2
                      ? 'border-[#FDE047] shadow-[0_0_24px_rgba(250,204,21,0.48),inset_0_0_20px_rgba(250,204,21,0.25)]'
                      : 'border-[#FACC15]/75 hover:border-[#FDE047] shadow-[0_0_12px_rgba(250,204,21,0.2)]'
                  }`}
                  style={{
                    clipPath:
                      'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))',
                    background:
                      displayPct1 > displayPct2
                        ? 'linear-gradient(270deg, rgba(250,204,21,0.28) 0%, rgba(161,98,7,0.18) 55%, rgba(250,204,21,0.18) 100%)'
                        : 'linear-gradient(270deg, rgba(250,204,21,0.14) 0%, rgba(26,18,6,0.68) 55%, rgba(250,204,21,0.10) 100%)',
                  }}
                >
                  {/* Live Animated Glass Shimmer */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/3 animate-hud-shimmer opacity-20"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent, rgba(253, 224, 71, 0.7), transparent)',
                    }}
                  />
                  {/* Subtle Live Proportional Fill Glow */}
                  {totalVotes > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 transition-all duration-300"
                      style={{
                        width: `${displayPct1}%`,
                        background:
                          'linear-gradient(270deg, rgba(250, 204, 21, 0.24) 0%, rgba(250, 204, 21, 0.04) 100%)',
                      }}
                    />
                  )}
                  <div className="relative z-10 flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <span
                      className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-[#FACC15]/20 ring-1 ring-[#FACC15]/75 flex items-center justify-center font-hud font-black text-base sm:text-lg leading-none text-[#FEF08A]"
                      style={{ textShadow: '0 0 10px rgba(250,204,21,0.9)' }}
                    >
                      1
                    </span>
                    <span className="w-[1.5px] h-5 bg-[#FACC15]/55 shrink-0 rounded-full" />
                    <span
                      className="font-display font-black text-white text-base sm:text-lg leading-tight tracking-wide truncate"
                      style={{
                        textShadow: '0 2px 8px rgba(0,0,0,0.95), 0 0 12px rgba(250,204,21,0.35)',
                      }}
                    >
                      {choice1Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-1`}
                    dir="ltr"
                    className="relative z-10 shrink-0 font-hud font-black text-base sm:text-lg tabular-nums text-[#FDE047]"
                    style={{ textShadow: '0 0 12px rgba(250,204,21,0.85)' }}
                  >
                    {displayPct1}%
                  </span>
                </button>

                {/* CHOICE 2 (LEFT): NEON CYAN */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 2)}
                  aria-label={choice2Label}
                  data-testid={`vote-bar-${team}-2`}
                  className={`group relative overflow-hidden px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 text-right transition-all duration-200 focus:outline-none border-[1.5px] ${
                    displayPct2 > displayPct1
                      ? 'border-[#67E8F9] shadow-[0_0_24px_rgba(34,211,238,0.48),inset_0_0_20px_rgba(34,211,238,0.25)]'
                      : 'border-[#22D3EE]/75 hover:border-[#67E8F9] shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                  }`}
                  style={{
                    clipPath:
                      'polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)',
                    background:
                      displayPct2 > displayPct1
                        ? 'linear-gradient(270deg, rgba(34,211,238,0.28) 0%, rgba(14,116,144,0.20) 55%, rgba(34,211,238,0.18) 100%)'
                        : 'linear-gradient(270deg, rgba(34,211,238,0.14) 0%, rgba(6,22,36,0.68) 55%, rgba(34,211,238,0.10) 100%)',
                  }}
                >
                  {/* Live Animated Glass Shimmer */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/3 animate-hud-shimmer opacity-20"
                    style={{
                      animationDelay: '1.2s',
                      background:
                        'linear-gradient(90deg, transparent, rgba(103, 232, 249, 0.7), transparent)',
                    }}
                  />
                  {/* Subtle Live Proportional Fill Glow */}
                  {totalVotes > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 transition-all duration-300"
                      style={{
                        width: `${displayPct2}%`,
                        background:
                          'linear-gradient(90deg, rgba(34, 211, 238, 0.24) 0%, rgba(34, 211, 238, 0.04) 100%)',
                      }}
                    />
                  )}
                  <div className="relative z-10 flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <span
                      className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-[#22D3EE]/20 ring-1 ring-[#22D3EE]/75 flex items-center justify-center font-hud font-black text-base sm:text-lg leading-none text-[#A5F3FC]"
                      style={{ textShadow: '0 0 10px rgba(34,211,238,0.9)' }}
                    >
                      2
                    </span>
                    <span className="w-[1.5px] h-5 bg-[#22D3EE]/55 shrink-0 rounded-full" />
                    <span
                      className="font-display font-black text-white text-base sm:text-lg leading-tight tracking-wide truncate"
                      style={{
                        textShadow: '0 2px 8px rgba(0,0,0,0.95), 0 0 12px rgba(34,211,238,0.35)',
                      }}
                    >
                      {choice2Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-2`}
                    dir="ltr"
                    className="relative z-10 shrink-0 font-hud font-black text-base sm:text-lg tabular-nums text-[#67E8F9]"
                    style={{ textShadow: '0 0 12px rgba(34,211,238,0.85)' }}
                  >
                    {displayPct2}%
                  </span>
                </button>
              </div>

              {/* Slim Bottom Dual-Fill Neon Track (Gold Right vs Cyan Left with Center Seam Tick) */}
              <div
                dir="rtl"
                className="relative z-10 mt-2 w-full h-[7px] rounded-full bg-[#040a14]/90 border border-white/15 overflow-hidden flex items-center"
              >
                <div
                  className="h-full transition-all duration-300 ease-out"
                  style={{
                    width: `${totalVotes === 0 ? 50 : displayPct1}%`,
                    background: 'linear-gradient(90deg, #D97706, #FACC15)',
                    opacity: totalVotes === 0 ? 0.32 : 1,
                    boxShadow: totalVotes > 0 ? '0 0 10px rgba(250,204,21,0.8)' : 'none',
                  }}
                />
                <div className="w-[2px] h-full bg-white/85 shrink-0 shadow-[0_0_8px_#ffffff]" />
                <div
                  className="h-full flex-1 transition-all duration-300 ease-out"
                  style={{
                    background: 'linear-gradient(90deg, #22D3EE, #0891B2)',
                    opacity: totalVotes === 0 ? 0.32 : 1,
                    boxShadow: totalVotes > 0 ? '0 0 10px rgba(34,211,238,0.8)' : 'none',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
