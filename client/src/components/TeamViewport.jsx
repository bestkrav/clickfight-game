import React, { useEffect, useRef, useState, useCallback } from 'react';
import { sfx } from '../soundEffects.js';
import { videoPrefetch, releaseVideoElement } from '../videoPrefetch.js';
import { resolveStoryVideoUrl } from '../storyPreloader.js';

export default function TeamViewport({
  team,
  story,
  videoBlobMap,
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
    phase === 'main' ? mainVideoUrl : phase === 'outcome' ? outcomeVideoUrl : '';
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
      setPhase('finished');
      onTeamWin(team);
    } else {
      sfx.sceneTransition();
      setSceneIndex(nextIdx);
      setPhase('main');
      setRunNonce((n) => n + 1);
    }
  }, [sceneIndex, totalScenes, onTeamWin, team]);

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

    if (phase === 'outcome') {
      setProgressPct(0);
      if (outcomeVideoUrl && activeEl) {
        const syncKey = `${sceneIndex}:outcome:${outcomeVideoUrl}`;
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
      } else {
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

      {/* ===================== ANGLED CYBER-HUD VOTING QUESTION BANNER (GLITCH IN/OUT + LASER BORDER) ===================== */}
      {phase === 'main' &&
        votingActive &&
        !gameWinner &&
        sceneQuestion &&
        questionStage !== 'hidden' && (
          <div
            data-testid={`voting-question-${team}`}
            data-question-stage={questionStage}
            className="pointer-events-none absolute inset-x-0 top-[24%] sm:top-[27%] z-[35] flex flex-col items-center justify-center px-5 text-center"
          >
            <div
              key={`q-banner-${sceneIndex}-${runNonce}-${questionStage}`}
              className={`relative max-w-[92%] ${
                questionStage === 'exiting' ? 'animate-cyber-glitch-out' : 'animate-cyber-glitch-in'
              }`}
            >
              {/* Angled Cyber-HUD Container */}
              <div className="cyber-hud-clip relative overflow-hidden px-7 sm:px-11 py-4 sm:py-5 bg-[#060414]/84 backdrop-blur-xl shadow-[0_20px_54px_rgba(0,0,0,0.82),0_0_34px_rgba(34,211,238,0.28)]">
                {/* Animated Top & Bottom Laser Streaks */}
                <div className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#22d3ee]/25 overflow-hidden">
                  <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-[#FACC15] to-[#22d3ee] shadow-[0_0_14px_#FACC15] animate-led-h" style={{ animationDuration: '2.2s' }} />
                </div>
                <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-[#c084fc]/25 overflow-hidden">
                  <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-[#22d3ee] to-[#c084fc] shadow-[0_0_14px_#22d3ee] animate-led-h-rev" style={{ animationDuration: '2.4s' }} />
                </div>

                {/* Subtle Diagonal Cyber Scan Sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    background:
                      'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 4px)',
                  }}
                />

                {/* Animated Laser Perimeter SVG Outline Matching Angled Cyber Frame */}
                <svg
                  viewBox="0 0 200 60"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  <polygon
                    points="10,1 199,1 199,49 190,59 1,59 1,11"
                    fill="none"
                    stroke="rgba(34,211,238,0.38)"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                  <polygon
                    points="10,1 199,1 199,49 190,59 1,59 1,11"
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="2.4"
                    vectorEffect="non-scaling-stroke"
                    className="animate-laser-perimeter"
                    style={{ filter: 'drop-shadow(0 0 6px #FACC15)' }}
                  />
                  <polygon
                    points="10,1 199,1 199,49 190,59 1,59 1,11"
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="2.4"
                    vectorEffect="non-scaling-stroke"
                    className="animate-laser-perimeter"
                    style={{ animationDelay: '-1.1s', filter: 'drop-shadow(0 0 6px #22D3EE)' }}
                  />
                </svg>

                {/* Crisp, Large, High-Contrast Question Text */}
                <div
                  className="relative z-10 text-4xl sm:text-5xl md:text-6xl font-display font-black leading-[1.12] tracking-[0.02em] text-white"
                  style={{
                    textShadow:
                      '0 2px 12px rgba(0,0,0,0.95), 0 0 22px rgba(34,211,238,0.65), 0 0 38px rgba(250,204,21,0.35)',
                  }}
                >
                  {sceneQuestion}
                </div>
              </div>

              {/* Pulsing Corner LED Accents */}
              <span className="pointer-events-none absolute -top-1 -right-1 w-3.5 h-3.5 border-t-2 border-r-2 border-[#FACC15] shadow-[0_0_10px_#FACC15] animate-pulse" />
              <span className="pointer-events-none absolute -bottom-1 -left-1 w-3.5 h-3.5 border-b-2 border-l-2 border-[#22D3EE] shadow-[0_0_10px_#22D3EE] animate-pulse" />
            </div>
          </div>
        )}

      {/* ===================== CLEAN COMPACT CYBER-HUD BOTTOM VOTING BAR (NO HELPER TEXT CLUTTER) ===================== */}
      {phase === 'main' && votingActive && !gameWinner && (
        <div
          data-testid={`voting-overlay-${team}`}
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end p-3 sm:p-5 animate-fade-in"
        >
          {/* Sleek Compact Bottom HUD (Unobtrusive — leaves center video clear!) */}
          <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-2.5 pb-1">
            {/* Compact Glowing Countdown Ring */}
            <div
              className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center bg-[#09061a]/82 backdrop-blur-xl ring-1 ring-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-transform duration-300 ${
                isUrgent ? 'scale-110 ring-rose-500/60' : 'scale-100'
              }`}
            >
              <svg className="w-12 h-12 sm:w-14 sm:h-14 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="4"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={isUrgent ? '#F43F5E' : teamColor}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-100"
                />
              </svg>
              <span
                data-testid={`timer-${team}`}
                className={`absolute text-lg sm:text-xl font-hud font-black tabular-nums ${
                  isUrgent ? 'text-[#F43F5E]' : 'text-white'
                }`}
              >
                {timeLeftSec}
              </span>
            </div>

            {/* Angled Cyber-HUD Choice Cards (Yellow = 1, Cyan = 2) + Unified Tug-of-War Neon Bar */}
            <div className="cyber-hud-clip w-full pointer-events-auto bg-[#070518]/86 backdrop-blur-xl ring-1 ring-white/15 p-2.5 sm:p-3 shadow-[0_14px_40px_rgba(0,0,0,0.78)] space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                {/* CHOICE 1 CARD — NEON YELLOW (#FACC15) */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 1)}
                  aria-label={choice1Label}
                  data-testid={`vote-bar-${team}-1`}
                  className={`cyber-card-clip group relative overflow-hidden px-3 py-2.5 flex items-center justify-between gap-2.5 text-right transition-all duration-200 focus:outline-none ${
                    displayPct1 > displayPct2
                      ? 'bg-[#FACC15]/20 ring-1 ring-[#FACC15]/85 shadow-[0_0_22px_rgba(250,204,21,0.3)]'
                      : 'bg-white/[0.05] hover:bg-[#FACC15]/[0.12] ring-1 ring-[#FACC15]/30'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-md font-hud font-black text-sm sm:text-base flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${
                        displayPct1 > displayPct2
                          ? 'bg-[#FACC15] text-[#09061a] shadow-[0_0_14px_rgba(250,204,21,0.85)]'
                          : 'bg-[#FACC15]/22 text-[#FEF08A] ring-1 ring-[#FACC15]/55'
                      }`}
                    >
                      1
                    </span>
                    <span className="text-xs sm:text-sm font-display font-bold text-white leading-tight line-clamp-2">
                      {choice1Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-1`}
                    dir="ltr"
                    className="shrink-0 text-sm sm:text-base font-hud font-black tabular-nums text-[#FEF08A]"
                  >
                    {displayPct1}%
                  </span>
                </button>

                {/* CHOICE 2 CARD — NEON CYAN (#22D3EE) */}
                <button
                  type="button"
                  data-no-click-sfx="true"
                  onClick={() => onQuickVote?.(team, 2)}
                  aria-label={choice2Label}
                  data-testid={`vote-bar-${team}-2`}
                  className={`cyber-card-clip group relative overflow-hidden px-3 py-2.5 flex items-center justify-between gap-2.5 text-right transition-all duration-200 focus:outline-none ${
                    displayPct2 > displayPct1
                      ? 'bg-[#22D3EE]/20 ring-1 ring-[#22D3EE]/85 shadow-[0_0_22px_rgba(34,211,238,0.3)]'
                      : 'bg-white/[0.05] hover:bg-[#22D3EE]/[0.12] ring-1 ring-[#22D3EE]/30'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-md font-hud font-black text-sm sm:text-base flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${
                        displayPct2 > displayPct1
                          ? 'bg-[#22D3EE] text-[#070b18] shadow-[0_0_14px_rgba(34,211,238,0.85)]'
                          : 'bg-[#22D3EE]/22 text-[#67E8F9] ring-1 ring-[#22D3EE]/55'
                      }`}
                    >
                      2
                    </span>
                    <span className="text-xs sm:text-sm font-display font-bold text-white leading-tight line-clamp-2">
                      {choice2Label}
                    </span>
                  </div>
                  <span
                    data-testid={`vote-pct-${team}-2`}
                    dir="ltr"
                    className="shrink-0 text-sm sm:text-base font-hud font-black tabular-nums text-[#67E8F9]"
                  >
                    {displayPct2}%
                  </span>
                </button>
              </div>

              {/* Sleek Dual-Fill Yellow (1) vs Cyan (2) Neon Percentage Bar */}
              <div
                dir="rtl"
                className="relative w-full h-2.5 rounded-full bg-white/[0.08] overflow-hidden flex"
              >
                <div
                  className="h-full transition-all duration-300 ease-out"
                  style={{
                    width: `${totalVotes === 0 ? 50 : displayPct1}%`,
                    background: 'linear-gradient(90deg, #CA8A04, #FACC15)',
                    opacity: totalVotes === 0 ? 0.38 : 1,
                    boxShadow: totalVotes > 0 ? '0 0 12px rgba(250,204,21,0.75)' : 'none',
                  }}
                />
                <div className="w-[2px] h-full bg-white/85 shrink-0 shadow-[0_0_8px_#ffffff]" />
                <div
                  className="h-full flex-1 transition-all duration-300 ease-out"
                  style={{
                    background: 'linear-gradient(90deg, #22D3EE, #0891B2)',
                    opacity: totalVotes === 0 ? 0.38 : 1,
                    boxShadow: totalVotes > 0 ? '0 0 12px rgba(34,211,238,0.75)' : 'none',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
