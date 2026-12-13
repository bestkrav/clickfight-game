const THEME_STORAGE_KEY = 'clickfight_theme_id';

/**
 * Live global theme hue shift.
 * Applies `hue-rotate` to the whole document and counter-rotates <video> elements
 * (see index.css) so game footage always keeps its natural colors.
 */
export function applyThemeHue(deg) {
  if (typeof document === 'undefined') return;
  const value = Number(deg) || 0;
  const root = document.documentElement;
  root.style.setProperty('--hue-inv', `${-value}deg`);
  root.style.filter = value === 0 ? '' : `hue-rotate(${value}deg)`;
}

export function loadLocalThemeId() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLocalThemeId(themeId) {
  try {
    if (themeId) localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {}
}

export function applyThemeId(themeId) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', themeId || 'classic');
}
