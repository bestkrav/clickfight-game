import React, { useEffect, useRef, useState, useCallback } from 'react';
import { getVideoDisplayStyle } from '../videoDisplay.js';
import { releaseVideoElement } from '../videoPrefetch.js';
import { resolveStoryVideoUrl } from '../storyPreloader.js';
import { getCustomImageTheme } from '../customThemes.js';

export default function Screen3Prologue({
  story,
  settings,
  videoBlobMap,
  holdPlayback = false,
  onReady,
  onBack,
  onComplete,
}) {
  const videoRef = useRef(null);
  const completedRef = useRef(false);
  const hasStartedRef = useRef(false);
  const readyReportedRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const [videoReady, setVideoReady] = useState(false);
  const [ended, setEnded] = useState(false);

  const hasVideo = Boolean(story.prologueVideoUrl);
  const prologueSrc = resolveStoryVideoUrl(story.prologueVideoUrl, videoBlobMap);
  const customTheme = getCustomImageTheme(settings?.themeId);

  const reportReady = useCallback(() => {
    setVideoReady(true);
    if (!readyReportedRef.current) {
      readyReportedRef.current = true;
      onReadyRef.current?.();
    }
  }, []);

  const triggerComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    // Immediately freeze & hide the video so it can never snap back to frame 0 during exit transition
    const v = videoRef.current;
    if (v) {
      try {
        v.pause();
      } catch {}
    }
    setEnded(true);
    onComplete?.();
  }, [onComplete]);

  // Reset readiness tracking when prologue video source changes
  useEffect(() => {
    completedRef.current = false;
    hasStartedRef.current = false;
    readyReportedRef.current = false;
    setVideoReady(false);
    setEnded(false);

    if (!hasVideo) {
      reportReady();
      return;
    }

    const video = videoRef.current;
    if (video && video.readyState >= 3) {
      reportReady();
    }
  }, [hasVideo, story.prologueVideoUrl, reportReady]);

  // Start playback ONLY once the transition loader lifts (holdPlayback === false).
  // Never reset currentTime = 0 after playback has already started or ended.
  useEffect(() => {
    const video = videoRef.current;
    if (!hasVideo || !video || completedRef.current) return;

    if (holdPlayback) {
      if (!hasStartedRef.current) {
        try {
          video.pause();
          video.currentTime = 0;
        } catch {}
      }
      return;
    }

    hasStartedRef.current = true;
    const safetyId = setTimeout(() => setVideoReady(true), 1800);
    try {
      video.currentTime = 0;
      video.volume = 1;
    } catch {}
    video.play().catch(() => {
      video.muted = true;
      video.play().catch(() => {});
    });

    return () => clearTimeout(safetyId);
  }, [hasVideo, story.prologueVideoUrl, holdPlayback]);

  // Fallback auto-advance if story has no prologue video uploaded
  useEffect(() => {
    if (hasVideo || holdPlayback || ended) return;
    const id = setTimeout(() => triggerComplete(), 2500);
    return () => clearTimeout(id);
  }, [hasVideo, holdPlayback, ended, triggerComplete]);

  // Silent keyboard controls:
  // D (or Hebrew ג) / Enter / ArrowLeft = immediately skip Prologue straight to Lobby
  // Space = silent play/pause | Escape = back to Stories
  useEffect(() => {
    if (holdPlayback || ended) return;
    const onKeyDown = (e) => {
      const key = (e.key || '').toLowerCase();
      if (key === 'd' || key === 'ג' || e.code === 'KeyD' || e.key === 'Enter' || e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerComplete();
      } else if (e.code === 'Space') {
        e.preventDefault();
        const v = videoRef.current;
        if (!v || completedRef.current) return;
        if (v.paused) {
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      } else if (e.key === 'Escape') {
        onBack?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdPlayback, ended, triggerComplete, onBack]);

  useEffect(() => {
    return () => {
      releaseVideoElement(videoRef.current);
    };
  }, []);

  return (
    <div
      data-testid="screen-prologue"
      data-prologue-ended={String(ended)}
      className="fixed inset-0 bg-black flex items-center justify-center overflow-hidden select-none"
    >
      {/* Custom Theme Prologue Framing Backdrop when active */}
      {customTheme && (
        <img
          src={customTheme.assets.prologue}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-55"
        />
      )}

      {/* Pure Cinema Fullscreen Video: controls={false} + pointer-events-none so hovering never reveals UI/browser icons */}
      {hasVideo ? (
        <video
          ref={videoRef}
          src={prologueSrc}
          controls={false}
          disablePictureInPicture
          preload="auto"
          playsInline
          style={getVideoDisplayStyle(settings)}
          onCanPlay={(e) => {
            if (e.currentTarget.readyState >= 3) reportReady();
          }}
          onCanPlayThrough={reportReady}
          onPlaying={reportReady}
          onError={reportReady}
          onEnded={triggerComplete}
          className={`relative z-10 w-full h-full pointer-events-none ${
            ended
              ? 'opacity-0'
              : videoReady
              ? 'opacity-100 transition-opacity duration-200'
              : 'opacity-0 transition-opacity duration-200'
          }`}
        />
      ) : (
        <div className="relative z-10 w-full h-full bg-black/40" />
      )}
    </div>
  );
}
