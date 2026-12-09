import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowRight, Play, Pause } from 'lucide-react';
import { getVideoDisplayStyle } from '../videoDisplay.js';

export default function Screen3Prologue({
  story,
  settings,
  holdPlayback = false,
  onReady,
  onBack,
  onComplete,
}) {
  const videoRef = useRef(null);
  const hideTimerRef = useRef(null);
  const completedRef = useRef(false);
  const readyReportedRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const [isPlaying, setIsPlaying] = useState(!holdPlayback);
  const [videoReady, setVideoReady] = useState(false);
  const [showControls, setShowControls] = useState(false);

  const hasVideo = Boolean(story.prologueVideoUrl);
  const firstSceneMainUrl =
    story.scenes?.[0]?.mainVideo || story.scenes?.[0]?.actionVideoUrl || '';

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
    onComplete?.();
  }, [onComplete]);

  // Reset readiness tracking when prologue video source changes
  useEffect(() => {
    completedRef.current = false;
    readyReportedRef.current = false;
    setVideoReady(false);

    if (!hasVideo) {
      reportReady();
      return;
    }

    const video = videoRef.current;
    if (video && video.readyState >= 3) {
      reportReady();
    }
  }, [hasVideo, story.prologueVideoUrl, reportReady]);

  // Start playback ONLY once the transition loader lifts (holdPlayback === false)
  // while keeping video decoded on Frame 0 behind the loader
  useEffect(() => {
    const video = videoRef.current;
    if (!hasVideo || !video) return;

    if (holdPlayback) {
      try {
        video.pause();
        video.currentTime = 0;
      } catch {}
      return;
    }

    const safetyId = setTimeout(() => setVideoReady(true), 1800);
    try {
      video.currentTime = 0;
    } catch {}
    video
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        video.muted = true;
        video
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      });

    return () => clearTimeout(safetyId);
  }, [hasVideo, story.prologueVideoUrl, holdPlayback]);

  // Fallback auto-advance if story has no prologue video uploaded
  useEffect(() => {
    if (hasVideo || holdPlayback) return;
    const id = setTimeout(() => triggerComplete(), 2500);
    return () => clearTimeout(id);
  }, [hasVideo, holdPlayback, triggerComplete]);

  // Silent keyboard controls (Space = play/pause, Enter/ArrowLeft = skip to lobby)
  useEffect(() => {
    if (holdPlayback) return;
    const onKeyDown = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'Enter' || e.key === 'ArrowLeft') {
        triggerComplete();
      } else if (e.key === 'Escape') {
        onBack?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdPlayback, triggerComplete, onBack]);

  const togglePlayPause = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setShowControls(false), 1800);
  };

  const handleMouseLeave = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    setShowControls(false);
  };

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      data-testid="screen-prologue"
      className="fixed inset-0 bg-black flex items-center justify-center overflow-hidden select-none"
    >
      {/* Pure Fullscreen Video on Pure Black (#000000), decoded before reveal */}
      {hasVideo ? (
        <video
          ref={videoRef}
          src={story.prologueVideoUrl}
          preload="auto"
          playsInline
          style={getVideoDisplayStyle(settings)}
          onCanPlay={(e) => {
            if (e.currentTarget.readyState >= 3) reportReady();
          }}
          onCanPlayThrough={reportReady}
          onPlaying={() => {
            reportReady();
            setIsPlaying(true);
          }}
          onError={reportReady}
          onEnded={triggerComplete}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          className={`w-full h-full transition-opacity duration-200 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div className="w-full h-full bg-black" />
      )}

      {/* Targeted Preload: warm up Scene 0 mainVideo while prologue plays */}
      {firstSceneMainUrl && firstSceneMainUrl !== story.prologueVideoUrl && (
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

      {/* Hover-Only Minimal Icon Controls: Back Arrow & Play/Pause */}
      <div
        className={`fixed top-6 right-6 z-20 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="חזרה"
          data-testid="prologue-back-btn"
          className="w-11 h-11 rounded-full soft-glass-dark flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition-all"
        >
          <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
        </button>
      </div>

      {hasVideo && (
        <div
          className={`fixed inset-0 z-10 flex items-center justify-center pointer-events-none transition-opacity duration-300 ${
            showControls || (!isPlaying && !holdPlayback) ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'השהה' : 'נגן'}
            data-testid="prologue-play-pause-btn"
            className="pointer-events-auto w-16 h-16 rounded-full soft-glass-dark flex items-center justify-center text-white hover:scale-105 hover:bg-white/15 transition-all shadow-2xl"
          >
            {isPlaying ? (
              <Pause className="w-7 h-7 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white translate-x-[-1px]" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
