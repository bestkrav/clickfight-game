import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { ArrowRight, Play, Pause } from 'lucide-react';
import { getVideoDisplayStyle } from '../videoDisplay.js';
import { resolveVideoUrl } from '../videoCache.js';

export default function Screen3Prologue({ story, settings, onBack, onComplete }) {
  const videoRef = useRef(null);
  const hideTimerRef = useRef(null);
  const completedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [showControls, setShowControls] = useState(false);

  const prologueSrc = useMemo(
    () => resolveVideoUrl(story.prologueVideoUrl),
    [story.prologueVideoUrl]
  );
  const hasVideo = Boolean(prologueSrc);

  const triggerComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;
    const video = videoRef.current;
    if (!hasVideo || !video) return;
    video.currentTime = 0;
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
  }, [hasVideo, story.prologueVideoUrl]);

  // Fallback auto-advance if story has no prologue video uploaded
  useEffect(() => {
    if (hasVideo) return;
    const id = setTimeout(() => triggerComplete(), 2500);
    return () => clearTimeout(id);
  }, [hasVideo, triggerComplete]);

  // Silent keyboard controls (Space = play/pause, Enter/ArrowLeft = skip to lobby)
  useEffect(() => {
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
  }, [triggerComplete, onBack]);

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
      {/* Pure Fullscreen Video on Pure Black (#000000) */}
      {hasVideo ? (
        <video
          ref={videoRef}
          src={prologueSrc}
          playsInline
          style={getVideoDisplayStyle(settings)}
          onEnded={triggerComplete}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          className="w-full h-full"
        />
      ) : (
        <div className="w-full h-full bg-black" />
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
            showControls || !isPlaying ? 'opacity-100' : 'opacity-0'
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
