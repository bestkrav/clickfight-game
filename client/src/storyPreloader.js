// Full Story In-Memory Blob Preloader
// Downloads all unique videos for the selected story sequentially (2 at a time) via fetch(),
// converts each to a RAM Blob URL (URL.createObjectURL), and keeps them ready for zero-buffering
// playback across Screen3Prologue, Screen4SplitGame, TeamViewport, and Screen5WinnerOverlay.
// Revokes Blob URLs ONLY when exiting back to the menu / switching stories.

const GITHUB_RELEASE_PREFIX = 'https://github.com/bestkrav/clickfight-game/releases/download/';

let activeStoryId = null;
let videoBlobMap = {}; // originalUrl -> blobUrl
let activeAbortController = null;

/**
 * Collects every unique video URL used across a story:
 * prologue, scene mainVideos, idle loops, failure/choice outcomes, winnerVideoUrl, finalVictoryVideo.
 */
export function collectStoryVideoUrls(story) {
  if (!story || typeof story !== 'object') return [];
  const urls = new Set();
  const add = (u) => {
    if (typeof u === 'string' && u.trim()) {
      urls.add(u.trim());
    }
  };

  add(story.prologueVideoUrl);

  (story.scenes || []).forEach((sc) => {
    if (!sc) return;
    add(sc.mainVideo);
    add(sc.actionVideoUrl);
    add(sc.idleVideoUrl);
    add(sc.idleLoopUrl);
    add(sc.failureVideo);
    add(sc.choice1Video);
    add(sc.choice2Video);
    add(sc.choice1?.outcomeVideoUrl);
    add(sc.choice2?.outcomeVideoUrl);
  });

  add(story.winnerVideoUrl);
  add(story.finalVictoryVideo);

  return Array.from(urls);
}

/**
 * Resolves the fetchable same-origin URL (routing GitHub Release assets through our
 * same-origin /api/video-blob proxy to avoid browser CORS blocks on release-assets.githubusercontent.com).
 */
function toFetchableUrl(originalUrl) {
  if (originalUrl.startsWith(GITHUB_RELEASE_PREFIX)) {
    return `/api/video-blob?url=${encodeURIComponent(originalUrl)}`;
  }
  return originalUrl;
}

export function getVideoBlobMap() {
  return videoBlobMap;
}

export function getPreloadedStoryId() {
  return activeStoryId;
}

export function resolveStoryVideoUrl(originalUrl, explicitMap) {
  if (!originalUrl) return '';
  if (explicitMap && explicitMap[originalUrl]) return explicitMap[originalUrl];
  if (videoBlobMap[originalUrl]) return videoBlobMap[originalUrl];
  return originalUrl;
}

export function isStoryPreloaded(story) {
  if (!story?.id || activeStoryId !== story.id) return false;
  const urls = collectStoryVideoUrls(story);
  return urls.every((u) => Boolean(videoBlobMap[u]));
}

/**
 * Revokes all in-memory Blob URLs and aborts any in-flight story download.
 * Called ONLY when exiting the game back to the menu/stories or switching to a different story.
 */
export function revokeStoryVideos() {
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {}
    activeAbortController = null;
  }
  const entries = Object.values(videoBlobMap);
  videoBlobMap = {};
  activeStoryId = null;
  for (const blobUrl of entries) {
    if (typeof blobUrl === 'string' && blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {}
    }
  }
}

async function fetchVideoAsBlobUrl(originalUrl, signal, onByteProgress) {
  const fetchUrl = toFetchableUrl(originalUrl);
  const attemptFetch = async () => {
    const res = await fetch(fetchUrl, { signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${originalUrl}`);
    }

    const totalBytes = Number(res.headers.get('content-length')) || 0;
    const contentType = res.headers.get('content-type') || 'video/mp4';

    // Stream chunks to report smooth real-time progress even on large video files
    if (totalBytes > 0 && res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        onByteProgress?.(Math.min(1, received / totalBytes));
      }

      const blob = new Blob(chunks, { type: contentType.startsWith('video/') ? contentType : 'video/mp4' });
      onByteProgress?.(1);
      return URL.createObjectURL(blob);
    }

    const blob = await res.blob();
    onByteProgress?.(1);
    return URL.createObjectURL(blob);
  };

  try {
    return await attemptFetch();
  } catch (err) {
    if (signal?.aborted) throw err;
    // Retry once automatically on transient network hiccup
    return await attemptFetch();
  }
}

/**
 * Downloads all unique videos for a story 2-at-a-time into in-memory Blob URLs.
 * Calls onProgress({ loaded, total, pct }) continuously as bytes and files finish.
 */
export async function preloadStoryVideos(story, { concurrency = 2, onProgress } = {}) {
  const urls = collectStoryVideoUrls(story);
  const total = urls.length;

  if (!story || total === 0) {
    onProgress?.({ loaded: 0, total: 0, pct: 100 });
    return { ...videoBlobMap };
  }

  // Switching to a different story -> release previous story's RAM first
  if (activeStoryId && activeStoryId !== story.id) {
    revokeStoryVideos();
  }

  // Already 100% cached in RAM for this exact story
  if (isStoryPreloaded(story)) {
    onProgress?.({ loaded: total, total, pct: 100 });
    return { ...videoBlobMap };
  }

  // Cancel any previous in-flight preload
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {}
  }

  const controller = new AbortController();
  activeAbortController = controller;
  activeStoryId = story.id;

  const perFileProgress = new Array(total).fill(0);
  let completedCount = 0;

  // Mark any already-cached URLs from a partial run as done
  const pendingIndices = [];
  urls.forEach((url, idx) => {
    if (videoBlobMap[url]) {
      perFileProgress[idx] = 1;
      completedCount += 1;
    } else {
      pendingIndices.push(idx);
    }
  });

  const emitProgress = () => {
    if (controller.signal.aborted) return;
    const sum = perFileProgress.reduce((a, b) => a + b, 0);
    const pct = total > 0 ? Math.min(100, Math.round((sum / total) * 100)) : 100;
    onProgress?.({ loaded: completedCount, total, pct });
  };

  emitProgress();

  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), pendingIndices.length);

  const runWorker = async () => {
    while (cursor < pendingIndices.length && !controller.signal.aborted) {
      const idx = pendingIndices[cursor++];
      const url = urls[idx];

      try {
        const blobUrl = await fetchVideoAsBlobUrl(url, controller.signal, (ratio) => {
          perFileProgress[idx] = ratio;
          emitProgress();
        });
        if (controller.signal.aborted) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {}
          return;
        }
        videoBlobMap[url] = blobUrl;
      } catch (err) {
        if (controller.signal.aborted) return;
        console.warn('[StoryPreloader] Failed to cache video, will fall back to streaming:', url, err?.message);
      } finally {
        if (!controller.signal.aborted) {
          perFileProgress[idx] = 1;
          completedCount += 1;
          emitProgress();
        }
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  if (activeAbortController === controller) {
    activeAbortController = null;
  }

  return { ...videoBlobMap };
}
