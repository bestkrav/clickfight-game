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

/**
 * Automatically routes `/uploads/...` URLs to GitHub Releases CDN when running on Render
 * (where Render sets `process.env.RENDER === 'true'`), or when `USE_GITHUB_RELEASES=true`.
 * Locally, `/uploads/...` continues serving directly from disk with zero external traffic.
 */
export function isUsingReleaseCdn() {
  return process.env.RENDER === 'true' || process.env.USE_GITHUB_RELEASES === 'true';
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

export function mapStoryMediaUrls(story, mapper) {
  if (!story) return story;
  return {
    ...story,
    coverImageUrl: story.coverImageUrl ? mapper(story.coverImageUrl) : '',
    lobbyImageUrl: story.lobbyImageUrl ? mapper(story.lobbyImageUrl) : '',
    prologueVideoUrl: mapper(story.prologueVideoUrl),
    winnerVideoUrl: mapper(story.winnerVideoUrl),
    finalVictoryVideo: mapper(story.finalVictoryVideo),
    scenes: (story.scenes || []).map((sc) => ({
      ...sc,
      mainVideo: mapper(sc.mainVideo),
      failureVideo: mapper(sc.failureVideo),
      choice1Video: mapper(sc.choice1Video),
      choice2Video: mapper(sc.choice2Video),
    })),
  };
}

export function mapSettingsMediaUrls(settings, mapper) {
  if (!settings) return settings;
  return {
    ...settings,
    customLogoUrl: settings.customLogoUrl ? mapper(settings.customLogoUrl) : '',
    customBackgroundUrl: settings.customBackgroundUrl ? mapper(settings.customBackgroundUrl) : '',
  };
}

export function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, 'demo'), { recursive: true });
}

export const DEFAULT_SETTINGS = {
  phoneNumber: '077-800-5590',
  ivrPrompt: 'חייגו עכשיו מהנייד שלכם כדי להיכנס לקבוצה, והקישו 1 או 2 בזמן ההצבעה!',
  defaultVoteDuration: 15,
  teamIntroDuration: 4,
  sfxVolume: 0.75,
  duckingVolume: 0.35,
  clickVolume: 1.0,
  fightVolume: 1.0,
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
    mainVideo: scene.mainVideo ?? scene.actionVideoUrl ?? '',
    timerDuration: Math.max(1, Number(scene.timerDuration ?? scene.voteDuration ?? defaultTimer) || defaultTimer),
    mode,
    choice1Label: scene.choice1Label ?? scene.choice1?.label ?? 'אפשרות 1',
    choice2Label: scene.choice2Label ?? scene.choice2?.label ?? 'אפשרות 2',
    correctChoice,
    failureVideo: scene.failureVideo ?? legacyFailureVideo,
    choice1Video: scene.choice1Video ?? scene.choice1?.outcomeVideoUrl ?? '',
    choice2Video: scene.choice2Video ?? scene.choice2?.outcomeVideoUrl ?? '',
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

export function loadStories() {
  ensureDirectories();
  if (!fs.existsSync(STORIES_FILE)) {
    const initial = [createDemoStory()];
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
  const fallback = [createDemoStory()];
  fs.writeFileSync(STORIES_FILE, JSON.stringify(fallback, null, 2), 'utf-8');
  return fallback;
}

export function saveStories(stories) {
  ensureDirectories();
  const normalized = stories.map((s) => mapStoryMediaUrls(normalizeStory(s), toPortableMediaUrl));
  fs.writeFileSync(STORIES_FILE, JSON.stringify(normalized, null, 2), 'utf-8');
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

export function saveSettings(updates) {
  ensureDirectories();
  const portable = mapSettingsMediaUrls(updates || {}, toPortableMediaUrl);
  const next = { ...loadSettings(), ...portable };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}
