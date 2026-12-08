/**
 * Background Video Preloader & In-Memory Blob URL Cache
 *
 * Fetches all story videos sequentially (prioritized in playback order, max 2 concurrent)
 * as soon as the app loads and stores them as instant local `blob:` URLs so playback
 * is 100% lag-free and buffer-free even on Render's free tier.
 */

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;
const MAX_CONCURRENT = 2;

const blobUrlMap = new Map(); // originalUrl -> blob:...
const inFlightSet = new Set(); // originalUrl currently downloading
const failedSet = new Set(); // originalUrl that failed (avoid infinite retry loops)
const queue = []; // ordered list of originalUrls waiting to download
const listeners = new Set();

let activeCount = 0;
let trackedUrls = new Set();

function isCacheableVideoUrl(url) {
  return typeof url === 'string' && url.length > 0 && !url.startsWith('blob:') && VIDEO_EXT_RE.test(url);
}

function notifyListeners() {
  const snapshot = getCacheProgress();
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {}
  });
}

export function getCacheProgress() {
  const total = trackedUrls.size;
  let loaded = 0;
  for (const url of trackedUrls) {
    if (blobUrlMap.has(url)) loaded += 1;
  }
  return {
    loaded,
    total,
    ready: total > 0 && loaded >= total,
    pct: total === 0 ? 100 : Math.round((loaded / total) * 100),
  };
}

export function subscribeCacheProgress(listener) {
  listeners.add(listener);
  listener(getCacheProgress());
  return () => listeners.delete(listener);
}

/**
 * Returns the instant in-RAM `blob:` URL if preloaded, otherwise the original URL.
 * Designed to be called when mounting/starting a clip (so a playing video never resets mid-playback).
 */
export function resolveVideoUrl(url) {
  if (!url) return '';
  return blobUrlMap.get(url) || url;
}

export function isVideoCached(url) {
  return Boolean(url && blobUrlMap.has(url));
}

async function pumpQueue() {
  while (activeCount < MAX_CONCURRENT && queue.length > 0) {
    const url = queue.shift();
    if (!url || blobUrlMap.has(url) || inFlightSet.has(url) || failedSet.has(url)) {
      continue;
    }

    inFlightSet.add(url);
    activeCount += 1;

    fetch(url, { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        blobUrlMap.set(url, objectUrl);
        console.log(
          `[VideoCache] Cached (${getCacheProgress().loaded}/${getCacheProgress().total}): ${url}`
        );
      })
      .catch((err) => {
        failedSet.add(url);
        console.warn(`[VideoCache] Skipped ${url}:`, err.message);
      })
      .finally(() => {
        inFlightSet.delete(url);
        activeCount -= 1;
        notifyListeners();
        pumpQueue();
      });
  }
}

/**
 * Collects all videos from a story in exact playback priority order:
 * Prologue -> Scene 1 (main + branches) -> Scene 2 -> ... -> Winner -> Final Victory
 */
export function extractStoryVideoUrls(story) {
  if (!story) return [];
  const ordered = [];
  if (story.prologueVideoUrl) ordered.push(story.prologueVideoUrl);
  (story.scenes || []).forEach((sc) => {
    if (sc.mainVideo) ordered.push(sc.mainVideo);
    if (sc.actionVideoUrl) ordered.push(sc.actionVideoUrl);
    if (sc.failureVideo) ordered.push(sc.failureVideo);
    if (sc.choice1Video) ordered.push(sc.choice1Video);
    if (sc.choice2Video) ordered.push(sc.choice2Video);
  });
  if (story.winnerVideoUrl) ordered.push(story.winnerVideoUrl);
  if (story.finalVictoryVideo) ordered.push(story.finalVictoryVideo);
  return ordered.filter(isCacheableVideoUrl);
}

/**
 * Enqueues an ordered list of video URLs for background Blob caching.
 * Pass `prioritize = true` (e.g., when a user selects a specific story) to move those URLs to the front.
 */
export function preloadVideoUrls(urls = [], { prioritize = false } = {}) {
  const uniqueValid = Array.from(new Set(urls.filter(isCacheableVideoUrl)));
  if (uniqueValid.length === 0) return;

  uniqueValid.forEach((u) => trackedUrls.add(u));

  const toEnqueue = uniqueValid.filter(
    (u) => !blobUrlMap.has(u) && !inFlightSet.has(u) && !failedSet.has(u)
  );

  if (prioritize) {
    // Move priority URLs to the front of the queue in order
    for (let i = toEnqueue.length - 1; i >= 0; i--) {
      const u = toEnqueue[i];
      const existingIdx = queue.indexOf(u);
      if (existingIdx !== -1) queue.splice(existingIdx, 1);
      queue.unshift(u);
    }
  } else {
    toEnqueue.forEach((u) => {
      if (!queue.includes(u)) queue.push(u);
    });
  }

  notifyListeners();
  pumpQueue();
}

/**
 * Preloads all videos across all stories (plus optional custom branding videos) on app boot.
 */
export function preloadAllGameVideos(stories = [], settings = null) {
  const urls = [];
  if (settings?.customLogoUrl && isCacheableVideoUrl(settings.customLogoUrl)) {
    urls.push(settings.customLogoUrl);
  }
  if (settings?.customBackgroundUrl && isCacheableVideoUrl(settings.customBackgroundUrl)) {
    urls.push(settings.customBackgroundUrl);
  }
  (stories || []).forEach((story) => {
    urls.push(...extractStoryVideoUrls(story));
  });
  preloadVideoUrls(urls, { prioritize: false });
}
