/**
 * Persistent storage for user settings and expanded folder IDs.
 * Uses chrome.storage.local in extension runtime, falling back to localStorage for local preview.
 */

export const DEFAULT_SETTINGS = {
  rootLayout: 'bookmarks-bar-top', // 'bookmarks-bar-top' | 'show-roots'
  openBehavior: 'current-tab',     // 'current-tab' | 'new-tab'
  theme: 'system',                 // 'system' | 'light' | 'dark'
  popupWidth: '320',               // '280' | '320' | '380'
};

const STORAGE_KEY_SETTINGS = 'bm_settings';
const STORAGE_KEY_EXPANDED = 'bm_expanded_folders';

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

async function readKey(key, fallback) {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] !== undefined ? result[key] : fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

async function writeKey(key, value) {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

export async function loadSettings() {
  const saved = await readKey(STORAGE_KEY_SETTINGS, {});
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

export async function saveSettings(settings) {
  await writeKey(STORAGE_KEY_SETTINGS, settings);
}

export async function loadExpandedFolders() {
  const list = await readKey(STORAGE_KEY_EXPANDED, []);
  return new Set(Array.isArray(list) ? list : []);
}

export async function saveExpandedFolders(expandedSet) {
  await writeKey(STORAGE_KEY_EXPANDED, Array.from(expandedSet));
}
