// Lightweight Sequential / Throttled Video Prefetcher & Decoder Cleanup Utility
// - Max 1 concurrent background prefetch across the ENTIRE app (never starves active split-screen videos).
// - Immediately pauses/aborts background prefetches whenever any active <video> is buffering.
// - Same-origin URLs (/uploads/...): sequentially fetch() into a bounded LRU Blob URL cache (auto-revoking old Blobs).
// - Cross-origin URLs (e.g. GitHub Releases CDN on Render): avoids CORS fetch errors and avoids spawning multiple
//   hidden hardware decoders by warming at most 1 single immediate clip at a time via a single detached <video preload="metadata">
//   and immediately releasing its decoder once metadata/initial buffer settles.

const MAX_CONCURRENT = 1;
const MAX_CACHED_BLOBS = 5;

function isSameOriginUrl(url) {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/')) return true;
  if (typeof window === 'undefined') return false;
  try {
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Explicitly clears src and calls .load() on a finished/inactive <video> element
 * so Chromium/Safari/Firefox immediately release its hardware video decoder and RAM.
 */
export function releaseVideoElement(videoEl) {
  if (!videoEl) return;
  try {
    videoEl.pause();
    videoEl.muted = true;
    videoEl.volume = 0;
    videoEl.removeAttribute('src');
    videoEl.load();
  } catch {}
}

class SequentialVideoPrefetcher {
  constructor() {
    // Bounded LRU map: originalUrl -> blobUrl
    this.blobCache = new Map();
    // Tracks cross-origin URLs already warmed recently
    this.warmedRemoteUrls = new Set();
    // Priority queue of URLs to prefetch sequentially
    this.queue = [];
    this.inFlight = 0;
    this.activeAbort = null;
    this.activeWarmVideo = null;
    // Set of team/screen keys currently experiencing active playback buffering
    this.bufferingSources = new Set();
    // Active URLs currently playing (never evicted from Blob cache)
    this.pinnedUrls = new Set();
  }

  /**
   * Returns a cached Blob URL if already prefetched, otherwise the original streaming URL.
   */
  resolveUrl(url) {
    if (!url) return '';
    const cached = this.blobCache.get(url);
    if (cached) {
      // Refresh LRU position
      this.blobCache.delete(url);
      this.blobCache.set(url, cached);
      return cached;
    }
    return url;
  }

  pinUrl(url) {
    if (url) this.pinnedUrls.add(url);
  }

  unpinUrl(url) {
    if (url) this.pinnedUrls.delete(url);
  }

  /**
   * Marks an active player as buffering/smooth.
   * When ANY active player is buffering, all background prefetches pause & abort immediately
   * so active playback receives 100% of network bandwidth and CPU/GPU decoders.
   */
  setPlaybackBuffering(sourceId, isBuffering) {
    if (!sourceId) return;
    if (isBuffering) {
      this.bufferingSources.add(sourceId);
      this._abortInFlight();
    } else {
      this.bufferingSources.delete(sourceId);
      if (this.bufferingSources.size === 0) {
        this._pump();
      }
    }
  }

  /**
   * Enqueues up to a small ordered list of immediate next clip URLs to fetch sequentially (1 at a time).
   */
  enqueue(urls = []) {
    if (typeof window === 'undefined' || !Array.isArray(urls)) return;
    for (const url of urls) {
      if (!url || typeof url !== 'string') continue;
      if (this.blobCache.has(url) || this.warmedRemoteUrls.has(url)) continue;
      if (!this.queue.includes(url)) {
        this.queue.push(url);
      }
    }
    // Keep queue tightly bounded to the most recent immediate clips
    if (this.queue.length > 6) {
      this.queue = this.queue.slice(-6);
    }
    this._pump();
  }

  clearQueue() {
    this.queue = [];
    this._abortInFlight();
  }

  _evictLruIfNeeded() {
    while (this.blobCache.size > MAX_CACHED_BLOBS) {
      let evicted = false;
      for (const [origUrl, blobUrl] of this.blobCache.entries()) {
        if (!this.pinnedUrls.has(origUrl)) {
          this.blobCache.delete(origUrl);
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {}
          evicted = true;
          break;
        }
      }
      if (!evicted) break;
    }
  }

  _abortInFlight() {
    if (this.activeAbort) {
      try {
        this.activeAbort.abort();
      } catch {}
      this.activeAbort = null;
    }
    if (this.activeWarmVideo) {
      releaseVideoElement(this.activeWarmVideo);
      this.activeWarmVideo = null;
    }
  }

  _pump() {
    if (typeof window === 'undefined') return;
    if (this.bufferingSources.size > 0) return;
    if (this.inFlight >= MAX_CONCURRENT) return;
    if (this.queue.length === 0) return;

    const nextUrl = this.queue.shift();
    if (!nextUrl || this.blobCache.has(nextUrl) || this.warmedRemoteUrls.has(nextUrl)) {
      this._pump();
      return;
    }

    this.inFlight += 1;

    const finish = () => {
      this.inFlight = Math.max(0, this.inFlight - 1);
      // Small breathing gap between sequential clips so active playback stays silky smooth
      setTimeout(() => this._pump(), 180);
    };

    if (isSameOriginUrl(nextUrl)) {
      // Same-origin: sequential fetch() into bounded LRU Blob URL cache (ZERO video decoders used!)
      const controller = new AbortController();
      this.activeAbort = controller;

      fetch(nextUrl, { signal: controller.signal, priority: 'low' })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.blob();
        })
        .then((blob) => {
          if (controller.signal.aborted) return;
          const blobUrl = URL.createObjectURL(blob);
          this.blobCache.set(nextUrl, blobUrl);
          this._evictLruIfNeeded();
        })
        .catch(() => {
          // Aborted or failed: re-queue at front if aborted due to active buffering
          if (controller.signal.aborted && !this.queue.includes(nextUrl)) {
            this.queue.unshift(nextUrl);
          }
        })
        .finally(() => {
          if (this.activeAbort === controller) this.activeAbort = null;
          finish();
        });
    } else {
      // Cross-origin (e.g. GitHub Releases CDN): warm metadata/DNS/TLS sequentially using at most 1 temporary
      // detached <video preload="metadata"> and immediately release its decoder once metadata arrives.
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'metadata';
      this.activeWarmVideo = v;

      let settled = false;
      const cleanup = (markWarmed) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        v.onloadedmetadata = null;
        v.onerror = null;
        if (markWarmed) this.warmedRemoteUrls.add(nextUrl);
        releaseVideoElement(v);
        if (this.activeWarmVideo === v) this.activeWarmVideo = null;
        finish();
      };

      const timeoutId = setTimeout(() => cleanup(false), 3500);
      v.onloadedmetadata = () => cleanup(true);
      v.onerror = () => cleanup(false);
      v.src = nextUrl;
    }
  }
}

export const videoPrefetch = new SequentialVideoPrefetcher();
