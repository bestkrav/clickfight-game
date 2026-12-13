import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const STORIES_FILE = path.join(DATA_DIR, 'stories.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const RELEASE_MANIFEST_FILE = path.join(__dirname, 'releaseAssets.json');

const UPSTASH_STORIES_KEY = 'clickfight:stories';
const UPSTASH_SETTINGS_KEY = 'clickfight:settings';
const SUPABASE_TABLE = process.env.SUPABASE_STATE_TABLE || 'clickfight_state';

// In-memory write-through cache hydrated from external DB (if configured) or local JSON
let cachedStories = null;
let cachedSettings = null;
let lastRemoteError = null;

/**
 * Automatically routes `/uploads/...` URLs to GitHub Releases CDN when running on Render
 * (where Render sets `process.env.RENDER === 'true'`), or when `USE_GITHUB_RELEASES=true`.
 * Locally, `/uploads/...` continues serving directly from disk with zero external traffic.
 */
export function isUsingReleaseCdn() {
  return process.env.RENDER === 'true' || process.env.USE_GITHUB_RELEASES === 'true';
}

export function getStorageInfo() {
  const hasUpstash = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
  const hasSupabase = Boolean(
    process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)
  );
  const backend = hasUpstash ? 'upstash' : hasSupabase ? 'supabase' : 'local';
  return {
    backend,
    persistent: backend !== 'local',
    isRender: process.env.RENDER === 'true',
    lastError: lastRemoteError,
  };
}

let cachedManifest = null;
function loadReleaseManifest() {
  if (cachedManifest) return cachedManifest;
  try {
    if (fs.existsSync(RELEASE_MANIFEST_FILE)) {
      cachedManifest = JSON.parse(fs.readFileSync(RELEASE_MANIFEST_FILE, 'utf-8'));
      return cachedManifest;
    }
  } catch {}
  return { baseUrl: '', assets: {} };
}

export function toPublicMediaUrl(url) {
  if (!url || typeof url !== 'string') return url || '';
  if (!isUsingReleaseCdn()) return url;
  const manifest = loadReleaseManifest();
  if (manifest.assets && manifest.assets[url]) {
    return manifest.assets[url];
  }
  return url;
}

export function toPortableMediaUrl(url) {
  if (!url || typeof url !== 'string') return url || '';
  const manifest = loadReleaseManifest();
  if (manifest.assets) {
    for (const [localPath, remoteUrl] of Object.entries(manifest.assets)) {
      if (url === remoteUrl) return localPath;
    }
  }
  return url;
}

export function isReleaseAsset(localUploadPath) {
  if (!localUploadPath || typeof localUploadPath !== 'string') return false;
  const manifest = loadReleaseManifest();
  return Boolean(manifest.assets && manifest.assets[localUploadPath]);
}

export function mapStoryMediaUrls(story, mapper) {
  if (!story) return story;
  const prologueMapped = mapper(story.prologueVideoUrl || story.prologueVideo || '');
  return {
    ...story,
    coverImageUrl: story.coverImageUrl ? mapper(story.coverImageUrl) : '',
    lobbyImageUrl: story.lobbyImageUrl ? mapper(story.lobbyImageUrl) : '',
    prologueVideoUrl: prologueMapped,
    ...(story.prologueVideo ? { prologueVideo: mapper(story.prologueVideo) } : {}),
    winnerVideoUrl: mapper(story.winnerVideoUrl),
    finalVictoryVideo: mapper(story.finalVictoryVideo),
    scenes: (story.scenes || []).map((sc) => {
      const mainMapped = mapper(sc.mainVideo || sc.actionVideoUrl || '');
      const mapped = {
        ...sc,
        mainVideo: mainMapped,
        ...(sc.actionVideoUrl ? { actionVideoUrl: mapper(sc.actionVideoUrl) } : {}),
        ...(sc.idleVideoUrl ? { idleVideoUrl: mapper(sc.idleVideoUrl) } : {}),
        ...(sc.idleLoopUrl ? { idleLoopUrl: mapper(sc.idleLoopUrl) } : {}),
        failureVideo: mapper(sc.failureVideo),
        choice1Video: mapper(sc.choice1Video || sc.choice1?.outcomeVideoUrl || ''),
        choice2Video: mapper(sc.choice2Video || sc.choice2?.outcomeVideoUrl || ''),
      };
      if (sc.choice1 && typeof sc.choice1 === 'object' && sc.choice1.outcomeVideoUrl) {
        mapped.choice1 = { ...sc.choice1, outcomeVideoUrl: mapper(sc.choice1.outcomeVideoUrl) };
      }
      if (sc.choice2 && typeof sc.choice2 === 'object' && sc.choice2.outcomeVideoUrl) {
        mapped.choice2 = { ...sc.choice2, outcomeVideoUrl: mapper(sc.choice2.outcomeVideoUrl) };
      }
      return mapped;
    }),
  };
}

export function mapSettingsMediaUrls(settings, mapper) {
  if (!settings) return settings;
  return {
    ...settings,
    customLogoUrl: settings.customLogoUrl ? mapper(settings.customLogoUrl) : '',
    customBackgroundUrl: settings.customBackgroundUrl ? mapper(settings.customBackgroundUrl) : '',
    gameplayAudioUrl: settings.gameplayAudioUrl ? mapper(settings.gameplayAudioUrl) : '',
    victoryAudioUrl: settings.victoryAudioUrl ? mapper(settings.victoryAudioUrl) : '',
  };
}

export function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, 'demo'), { recursive: true });
}

export const DEFAULT_SETTINGS = {
  phoneNumber: '077-800-5590',
  ivrPrompt: '',
  defaultVoteDuration: 15,
  teamIntroDuration: 4,
  sfxVolume: 0.75,
  duckingVolume: 0.35,
  clickVolume: 1.0,
  fightVolume: 1.0,
  gameplayAudioUrl: '',
  gameplayAudioVolume: 0.45,
  victoryAudioUrl: '',
  victoryAudioVolume: 0.8,
  victoryExpandDelaySec: 0,
  themeHueShift: 0,
  themeId: 'classic',
  videoScale: 100,
  videoOffsetX: 0,
  videoOffsetY: 0,
  videoFitMode: 'cover',
};

export function normalizePolygon(points) {
  if (!Array.isArray(points)) return [];
  return points
    .map((pt) => {
      const x = Number(pt?.x);
      const y = Number(pt?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return {
        x: Math.round(Math.max(0, Math.min(100, x)) * 100) / 100,
        y: Math.round(Math.max(0, Math.min(100, y)) * 100) / 100,
      };
    })
    .filter(Boolean);
}

/**
 * Normalizes any scene object (legacy or current) into the single-mainVideo, 2-mode schema:
 * - Mode A ('direct_failure'): Correct choice advances immediately to next scene; wrong choice plays failureVideo then advances.
 * - Mode B ('short_long'): Choice 1 plays choice1Video, Choice 2 plays choice2Video, both advance to next scene.
 */
export function normalizeScene(scene, index = 0, defaultTimer = 15) {
  if (!scene || typeof scene !== 'object') {
    return {
      id: `scene-${index + 1}`,
      title: `סצנה ${index + 1}`,
      mainVideo: '',
      timerDuration: defaultTimer,
      mode: 'direct_failure',
      choice1Label: 'אפשרות 1',
      choice2Label: 'אפשרות 2',
      correctChoice: 1,
      failureVideo: '',
      choice1Video: '',
      choice2Video: '',
      question: '',
      choice1Polygon: [],
      choice2Polygon: [],
    };
  }

  let mode = scene.mode;
  if (mode !== 'direct_failure' && mode !== 'short_long') {
    if (
      scene.sceneMode === 'short_long' ||
      scene.choice1?.outcomeType === 'longer' ||
      scene.choice2?.outcomeType === 'longer'
    ) {
      mode = 'short_long';
    } else {
      mode = 'direct_failure';
    }
  }

  let correctChoice = Number(scene.correctChoice);
  if (correctChoice !== 1 && correctChoice !== 2) {
    if (scene.choice1?.outcomeType === 'failure' && scene.choice2?.outcomeType !== 'failure') {
      correctChoice = 2;
    } else {
      correctChoice = 1;
    }
  }

  const legacyFailureVideo =
    scene.choice2?.outcomeType === 'failure'
      ? scene.choice2?.outcomeVideoUrl || ''
      : scene.choice1?.outcomeType === 'failure'
      ? scene.choice1?.outcomeVideoUrl || ''
      : '';

  return {
    id: scene.id || `scene-${index + 1}`,
    title: scene.title || `סצנה ${index + 1}`,
    mainVideo: scene.mainVideo || scene.actionVideoUrl || '',
    ...(scene.actionVideoUrl ? { actionVideoUrl: scene.actionVideoUrl } : {}),
    ...(scene.idleVideoUrl ? { idleVideoUrl: scene.idleVideoUrl } : {}),
    ...(scene.idleLoopUrl ? { idleLoopUrl: scene.idleLoopUrl } : {}),
    timerDuration: Math.max(
      1,
      Number(scene.timerDuration ?? scene.voteDuration ?? defaultTimer) || defaultTimer
    ),
    mode,
    choice1Label: scene.choice1Label ?? scene.choice1?.label ?? 'אפשרות 1',
    choice2Label: scene.choice2Label ?? scene.choice2?.label ?? 'אפשרות 2',
    correctChoice,
    failureVideo: scene.failureVideo || legacyFailureVideo || '',
    choice1Video: scene.choice1Video || scene.choice1?.outcomeVideoUrl || '',
    choice2Video: scene.choice2Video || scene.choice2?.outcomeVideoUrl || '',
    question: typeof scene.question === 'string' ? scene.question : '',
    choice1Polygon: normalizePolygon(scene.choice1Polygon),
    choice2Polygon: normalizePolygon(scene.choice2Polygon),
  };
}

export function normalizeStory(story) {
  const defaultTimer = Number(story.defaultVoteDuration) || 15;
  return {
    ...story,
    defaultVoteDuration: defaultTimer,
    prologueVideoUrl: story.prologueVideoUrl || story.prologueVideo || '',
    winnerVideoUrl: story.winnerVideoUrl || '',
    coverImageUrl: story.coverImageUrl || '',
    lobbyImageUrl: story.lobbyImageUrl || '',
    finalVictoryVideo: story.finalVictoryVideo || '',
    scenes: Array.isArray(story.scenes)
      ? story.scenes.map((sc, idx) => normalizeScene(sc, idx, defaultTimer))
      : [],
  };
}

export function createDemoStory() {
  return {
    id: 'demo-heist-01',
    title: 'שוד הכספת: מבצע חצות',
    defaultVoteDuration: 15,
    prologueVideoUrl: '/uploads/demo/prologue.mp4',
    winnerVideoUrl: '/uploads/demo/winner.mp4',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    scenes: [
      {
        id: 'scene-1',
        title: 'סצנה 1: הפריצה לבנק המרכזי',
        mainVideo: '/uploads/demo/s1-action.mp4',
        timerDuration: 4,
        mode: 'direct_failure',
        choice1Label: 'פריצה דרך מערכת האוורור',
        choice2Label: 'פיצוץ הדלת הראשית',
        correctChoice: 1,
        failureVideo: '/uploads/demo/s1-choice2-failure.mp4',
        choice1Video: '',
        choice2Video: '',
      },
      {
        id: 'scene-2',
        title: 'סצנה 2: חדר הלייזרים והשומרים',
        mainVideo: '/uploads/demo/s2-action.mp4',
        timerDuration: 4,
        mode: 'short_long',
        choice1Label: 'עקיפה דרך המרתף החשוך',
        choice2Label: 'פריצת קוד האבטחה בלייב',
        correctChoice: 2,
        failureVideo: '',
        choice1Video: '/uploads/demo/s2-choice1-longer.mp4',
        choice2Video: '/uploads/demo/s2-choice2-correct.mp4',
      },
      {
        id: 'scene-3',
        title: 'סצנה 3: המילוט על הגג',
        mainVideo: '/uploads/demo/s3-action.mp4',
        timerDuration: 4,
        mode: 'direct_failure',
        choice1Label: 'קפיצה ישירה למסוק המילוט',
        choice2Label: 'ירידה בחבל לסמטה הצדדית',
        correctChoice: 1,
        failureVideo: '/uploads/demo/s3-choice2-failure.mp4',
        choice1Video: '',
        choice2Video: '',
      },
    ],
  };
}

// ========================
// External Persistent DB Adapters (Zero Dependencies — Built-in fetch)
// Supports: Upstash Redis REST & Supabase REST
// ========================
async function upstashGet(key) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(`${baseUrl}/get/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Upstash GET ${key} failed (${res.status})`);
  const json = await res.json();
  if (!json || json.result == null) return null;
  return typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
}

async function upstashSet(key, value) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', key, JSON.stringify(value)]),
  });
  if (!res.ok) throw new Error(`Upstash SET ${key} failed (${res.status})`);
}

async function supabaseGet(id) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  const res = await fetch(
    `${baseUrl}/rest/v1/${encodeURIComponent(SUPABASE_TABLE)}?id=eq.${encodeURIComponent(id)}&select=data`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    }
  );
  if (!res.ok) throw new Error(`Supabase GET ${id} failed (${res.status})`);
  const rows = await res.json();
  return Array.isArray(rows) && rows[0]?.data != null ? rows[0].data : null;
}

async function supabaseSet(id, data) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  const res = await fetch(
    `${baseUrl}/rest/v1/${encodeURIComponent(SUPABASE_TABLE)}?on_conflict=id`,
    {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id,
        data,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!res.ok) throw new Error(`Supabase UPSERT ${id} failed (${res.status})`);
}

async function remoteReadKey(kind) {
  const { backend } = getStorageInfo();
  if (backend === 'upstash') {
    return upstashGet(kind === 'stories' ? UPSTASH_STORIES_KEY : UPSTASH_SETTINGS_KEY);
  }
  if (backend === 'supabase') {
    return supabaseGet(kind);
  }
  return null;
}

async function remoteWriteKey(kind, value) {
  const { backend } = getStorageInfo();
  if (backend === 'local') return;
  try {
    if (backend === 'upstash') {
      await upstashSet(kind === 'stories' ? UPSTASH_STORIES_KEY : UPSTASH_SETTINGS_KEY, value);
    } else if (backend === 'supabase') {
      await supabaseSet(kind, value);
    }
    lastRemoteError = null;
  } catch (err) {
    lastRemoteError = err.message || String(err);
    console.error(`[Store] Remote ${backend} write (${kind}) failed:`, lastRemoteError);
  }
}

function readLocalStoriesDisk() {
  ensureDirectories();
  if (!fs.existsSync(STORIES_FILE)) {
    const initial = [normalizeStory(createDemoStory())];
    fs.writeFileSync(STORIES_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORIES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeStory);
    }
  } catch (err) {
    console.error('Failed to parse stories.json, recreating default:', err);
  }
  const fallback = [normalizeStory(createDemoStory())];
  fs.writeFileSync(STORIES_FILE, JSON.stringify(fallback, null, 2), 'utf-8');
  return fallback;
}

function readLocalSettingsDisk() {
  ensureDirectories();
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf-8');
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Hydrates in-memory & local JSON cache from external DB (Upstash / Supabase) on server boot.
 * Falls back cleanly to local JSON when no external DB env vars are configured.
 */
export async function initStore() {
  ensureDirectories();
  const info = getStorageInfo();

  const localStories = readLocalStoriesDisk();
  const localSettings = readLocalSettingsDisk();

  cachedStories = localStories;
  cachedSettings = localSettings;

  if (!info.persistent) {
    console.log(
      '[Store] Using local JSON storage (set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for cloud persistence).'
    );
    return info;
  }

  try {
    const [remoteStories, remoteSettings] = await Promise.all([
      remoteReadKey('stories'),
      remoteReadKey('settings'),
    ]);

    if (Array.isArray(remoteStories) && remoteStories.length > 0) {
      cachedStories = remoteStories.map((s) =>
        mapStoryMediaUrls(normalizeStory(s), toPortableMediaUrl)
      );
      fs.writeFileSync(STORIES_FILE, JSON.stringify(cachedStories, null, 2), 'utf-8');
      console.log(`[Store] Hydrated ${cachedStories.length} stories from ${info.backend}.`);
    } else {
      await remoteWriteKey('stories', localStories);
      console.log(`[Store] Seeded ${localStories.length} initial stories to ${info.backend}.`);
    }

    if (remoteSettings && typeof remoteSettings === 'object') {
      cachedSettings = {
        ...DEFAULT_SETTINGS,
        ...mapSettingsMediaUrls(remoteSettings, toPortableMediaUrl),
      };
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(cachedSettings, null, 2), 'utf-8');
      console.log(`[Store] Hydrated settings from ${info.backend}.`);
    } else {
      await remoteWriteKey('settings', localSettings);
      console.log(`[Store] Seeded initial settings to ${info.backend}.`);
    }
    lastRemoteError = null;
  } catch (err) {
    lastRemoteError = err.message || String(err);
    console.error(`[Store] Failed to hydrate from ${info.backend}, falling back to local JSON:`, lastRemoteError);
  }

  return getStorageInfo();
}

export function loadStories() {
  if (Array.isArray(cachedStories) && cachedStories.length > 0) {
    return cachedStories.map(normalizeStory);
  }
  cachedStories = readLocalStoriesDisk();
  return cachedStories.map(normalizeStory);
}

export function saveStories(stories) {
  ensureDirectories();
  const normalized = stories.map((s) => mapStoryMediaUrls(normalizeStory(s), toPortableMediaUrl));
  cachedStories = normalized;
  fs.writeFileSync(STORIES_FILE, JSON.stringify(normalized, null, 2), 'utf-8');
  // Persist asynchronously to external DB if configured
  remoteWriteKey('stories', normalized);
  return normalized;
}

export function getStoryById(id) {
  const stories = loadStories();
  return stories.find((s) => s.id === id) || null;
}

export function createStory(payload) {
  const stories = loadStories();
  const now = new Date().toISOString();
  const defaultTimer = Number(payload.defaultVoteDuration) || 15;
  const story = normalizeStory({
    id: payload.id || `story-${crypto.randomBytes(4).toString('hex')}`,
    title: payload.title || 'סיפור חדש',
    defaultVoteDuration: defaultTimer,
    coverImageUrl: payload.coverImageUrl || '',
    lobbyImageUrl: payload.lobbyImageUrl || '',
    prologueVideoUrl: payload.prologueVideoUrl || '',
    winnerVideoUrl: payload.winnerVideoUrl || '',
    finalVictoryVideo: payload.finalVictoryVideo || '',
    scenes: Array.isArray(payload.scenes) ? payload.scenes : [],
    createdAt: now,
    updatedAt: now,
  });
  stories.push(story);
  saveStories(stories);
  return story;
}

export function updateStory(id, payload) {
  const stories = loadStories();
  const idx = stories.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  const existing = stories[idx];
  const defaultTimer = Number(payload.defaultVoteDuration ?? existing.defaultVoteDuration) || 15;
  const updated = normalizeStory({
    ...existing,
    ...payload,
    id: existing.id,
    defaultVoteDuration: defaultTimer,
    scenes: Array.isArray(payload.scenes) ? payload.scenes : existing.scenes,
    updatedAt: new Date().toISOString(),
  });
  stories[idx] = updated;
  saveStories(stories);
  return updated;
}

export function deleteStory(id) {
  const stories = loadStories();
  const next = stories.filter((s) => s.id !== id);
  if (next.length === stories.length) return false;
  saveStories(next);
  return true;
}

export function loadSettings() {
  if (cachedSettings && typeof cachedSettings === 'object') {
    return { ...DEFAULT_SETTINGS, ...cachedSettings };
  }
  cachedSettings = readLocalSettingsDisk();
  return { ...DEFAULT_SETTINGS, ...cachedSettings };
}

export function saveSettings(updates) {
  ensureDirectories();
  const portable = mapSettingsMediaUrls(updates || {}, toPortableMediaUrl);
  const next = { ...loadSettings(), ...portable };
  cachedSettings = next;
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf-8');
  // Persist asynchronously to external DB if configured
  remoteWriteKey('settings', next);
  return next;
}

export function exportBackup() {
  const stories = loadStories().map((s) => mapStoryMediaUrls(s, toPortableMediaUrl));
  const settings = mapSettingsMediaUrls(loadSettings(), toPortableMediaUrl);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    stories,
    settings,
  };
}

/**
 * Collects all local `/uploads/...` files that exist on disk and are NOT already hosted on GitHub Releases CDN,
 * so `GET /api/backup/zip` packages `backup.json` + all custom locally uploaded videos/images without bloating
 * the archive with permanently hosted CDN release assets.
 */
export function collectLocalMediaForZip(backupPayload) {
  ensureDirectories();
  const relPaths = new Set();

  const maybeAddUrl = (url) => {
    if (!url || typeof url !== 'string') return;
    const portable = toPortableMediaUrl(url);
    if (!portable.startsWith('/uploads/')) return;
    if (isReleaseAsset(portable)) return; // Already permanently hosted on GitHub Releases CDN
    const rel = portable.slice('/uploads/'.length).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return;
    relPaths.add(rel);
  };

  (backupPayload?.stories || []).forEach((s) => {
    maybeAddUrl(s.coverImageUrl);
    maybeAddUrl(s.lobbyImageUrl);
    maybeAddUrl(s.prologueVideoUrl);
    maybeAddUrl(s.prologueVideo);
    maybeAddUrl(s.winnerVideoUrl);
    maybeAddUrl(s.finalVictoryVideo);
    (s.scenes || []).forEach((sc) => {
      maybeAddUrl(sc.mainVideo);
      maybeAddUrl(sc.actionVideoUrl);
      maybeAddUrl(sc.idleVideoUrl);
      maybeAddUrl(sc.idleLoopUrl);
      maybeAddUrl(sc.failureVideo);
      maybeAddUrl(sc.choice1Video);
      maybeAddUrl(sc.choice2Video);
      maybeAddUrl(sc.choice1?.outcomeVideoUrl);
      maybeAddUrl(sc.choice2?.outcomeVideoUrl);
    });
  });

  if (backupPayload?.settings) {
    maybeAddUrl(backupPayload.settings.customLogoUrl);
    maybeAddUrl(backupPayload.settings.customBackgroundUrl);
  }

  // Also sweep top-level UPLOADS_DIR for any other custom uploaded files not in releaseAssets.json
  try {
    const entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const webPath = `/uploads/${entry.name}`;
      if (!isReleaseAsset(webPath)) {
        relPaths.add(entry.name);
      }
    }
  } catch {}

  const files = [];
  for (const rel of relPaths) {
    const absPath = path.resolve(UPLOADS_DIR, rel);
    if (!absPath.startsWith(path.resolve(UPLOADS_DIR))) continue;
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      files.push({
        relPath: rel,
        zipEntryName: `uploads/${rel}`,
        absPath,
      });
    }
  }
  return files;
}

export async function importBackup(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('קובץ גיבוי לא תקין');
  }

  const hasStories = Array.isArray(payload.stories) && payload.stories.length > 0;
  const hasSettings = payload.settings && typeof payload.settings === 'object';

  if (!hasStories && !hasSettings) {
    throw new Error('הגיבוי אינו מכיל סיפורים או הגדרות תקינות');
  }

  let nextStories = loadStories();
  let nextSettings = loadSettings();

  if (hasStories) {
    nextStories = payload.stories.map((s) =>
      mapStoryMediaUrls(normalizeStory(s), toPortableMediaUrl)
    );
    cachedStories = nextStories;
    ensureDirectories();
    fs.writeFileSync(STORIES_FILE, JSON.stringify(nextStories, null, 2), 'utf-8');
    await remoteWriteKey('stories', nextStories);
  }

  if (hasSettings) {
    const portable = mapSettingsMediaUrls(payload.settings, toPortableMediaUrl);
    nextSettings = { ...DEFAULT_SETTINGS, ...portable };
    cachedSettings = nextSettings;
    ensureDirectories();
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(nextSettings, null, 2), 'utf-8');
    await remoteWriteKey('settings', nextSettings);
  }

  return { stories: nextStories, settings: nextSettings };
}
