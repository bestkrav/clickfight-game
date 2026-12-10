const BACKUP_STORAGE_KEY = 'clickfight_client_backup_v1';

export function loadClientBackup() {
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveClientBackup({ stories, settings }) {
  try {
    const existing = loadClientBackup() || {};
    const next = {
      version: 1,
      savedAt: Date.now(),
      stories: Array.isArray(stories) && stories.length > 0 ? stories : existing.stories || null,
      settings: settings && typeof settings === 'object' ? settings : existing.settings || null,
    };
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

/**
 * Checks whether a stories array looks like an unmodified factory demo reset
 * (e.g. Render ephemeral disk wiped back to the single default story).
 */
export function isFactoryDefaultStories(stories) {
  if (!Array.isArray(stories) || stories.length !== 1) return false;
  const s = stories[0];
  if (!s || s.id !== 'demo-heist-01') return false;
  if (s.coverImageUrl || s.lobbyImageUrl || s.finalVictoryVideo) return false;
  const hasCustomSceneMeta = (s.scenes || []).some(
    (sc) =>
      Boolean(sc.question) ||
      (Array.isArray(sc.choice1Polygon) && sc.choice1Polygon.length > 0) ||
      (Array.isArray(sc.choice2Polygon) && sc.choice2Polygon.length > 0)
  );
  if (hasCustomSceneMeta) return false;
  return s.title === 'שוד הכספת: מבצע חצות';
}
