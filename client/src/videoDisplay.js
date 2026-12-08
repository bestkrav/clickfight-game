export const DEFAULT_VIDEO_DISPLAY = {
  videoScale: 100,
  videoOffsetX: 0,
  videoOffsetY: 0,
  videoFitMode: 'cover', // 'contain' | 'cover'
};

const STORAGE_KEY = 'clickfight_video_display';

export function loadLocalVideoDisplay() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      videoScale: clamp(Number(parsed.videoScale ?? 100), 50, 150),
      videoOffsetX: clamp(Number(parsed.videoOffsetX ?? 0), -200, 200),
      videoOffsetY: clamp(Number(parsed.videoOffsetY ?? 0), -200, 200),
      videoFitMode: parsed.videoFitMode === 'contain' ? 'contain' : 'cover',
    };
  } catch {
    return null;
  }
}

export function saveLocalVideoDisplay(display) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        videoScale: clamp(Number(display?.videoScale ?? 100), 50, 150),
        videoOffsetX: clamp(Number(display?.videoOffsetX ?? 0), -200, 200),
        videoOffsetY: clamp(Number(display?.videoOffsetY ?? 0), -200, 200),
        videoFitMode: display?.videoFitMode === 'contain' ? 'contain' : 'cover',
      })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function clamp(val, min, max) {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function getVideoDisplayStyle(settings) {
  const scale = clamp(Number(settings?.videoScale ?? 100), 50, 150) / 100;
  const x = clamp(Number(settings?.videoOffsetX ?? 0), -200, 200);
  const y = clamp(Number(settings?.videoOffsetY ?? 0), -200, 200);
  const fit = settings?.videoFitMode === 'contain' ? 'contain' : 'cover';

  return {
    objectFit: fit,
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
    transformOrigin: 'center center',
    willChange: 'transform',
  };
}
