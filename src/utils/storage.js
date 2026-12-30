// localStorage-based persistence.
import { STORAGE_PREFIX as PREFIX } from "../config";

export const storage = {
  get(key) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {}
  },
  remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {}
  },
  /** Every key of this app, without the prefix. */
  keys() {
    try {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .map((k) => k.slice(PREFIX.length));
    } catch {
      return [];
    }
  },
  // Remove every key of this app (used by reset)
  clearAll() {
    this.keys().forEach((k) => this.remove(k));
  },
};

// Centralised storage key registry
export const STORAGE_KEYS = {
  API_KEY: "apikey",
  WATCH_PROGRESS: "progress",
  WATCHED: "watched",
  HISTORY: "history",
  SAVED: "saved",
  SAVED_ORDER: "savedOrder",
  START_PAGE: "startPage",
  AGE_LIMIT: "ageLimit",
  RATING_COUNTRY: "ratingCountry",
  WATCHED_THRESHOLD: "watchedThreshold",
  HOME_ROW_ORDER: "homeRowOrder",
  HOME_ROW_VISIBLE: "homeRowVisible",
  HOME_VIEW_MODE: "homeViewMode",
  // Country used for "where to watch" (ISO 3166-1, e.g. "FR")
  WATCH_COUNTRY: "watchCountry",
  EXTERNAL_PLAYER: "externalPlayer",
  MANUAL_EXTERNAL_PLAYERS: "manualExternalPlayers",
  DIRECT_PLAYBACK: "directPlayback",
  INTRO_SEGMENTS: "introSegments",
  // Preferred subtitle language for the user's own files
  SUBTITLE_LANG: "subtitleLang",
  // Appearance & behaviour
  ACCENT_COLOR: "accentColor",
  ACCENT_IN_PLAYER: "accentInPlayer",
  THEME: "theme",
  CUSTOM_THEME_VARS: "customThemeVars",
  FONT_SIZE: "fontSize",
  COMPACT_MODE: "compactMode",
  REDUCE_ANIMATIONS: "reduceAnimations",
  LIBRARY_SORT: "librarySort",
  HISTORY_ENABLED: "historyEnabled",
  NOTIFY_NEW_EPISODE: "notifyNewEpisode",
  // Interface language ("system" or a language code)
  UI_LANG: "uiLang",
  // TMDB metadata lang (BCP-47 locale, e.g. "fr-FR")
  TMDB_LANG: "tmdbLang",
  // Intro skip (anime, own files). "off" | "auto" | "manual"
  INTRO_SKIP_MODE: "introSkipMode",
  // Autoplay next preferences
  AUTOPLAY_NEXT_ENABLED: "autoplayNextEnabled",
  AUTOPLAY_NEXT_DURATION: "autoplayNextDuration",
  AUTOPLAY_NEXT_LAYOUT: "autoplayNextLayout",
  // My videos page
  VIDEOS_SORT_BY: "videosSortBy",
  VIDEOS_SORT_DIR: "videosSortDir",
  // Cache for new-episode startup check
  EPISODE_RELEASE_CACHE: "episodeReleaseCache",
  // Scheduled backups
  BACKUP_SCHEDULE: "backupSchedule",
  // Controller / gamepad navigation
  GAMEPAD_ENABLED: "gamepadEnabled",
};

export const getApiKey = () => storage.get(STORAGE_KEYS.API_KEY);

/** Language of the interface when nothing is stored yet. */
const browserLang = () =>
  (typeof navigator !== "undefined" && navigator.language) || "en-US";

/** TMDB metadata language: the saved choice, else French for a French browser. */
export const getTmdbLang = () =>
  storage.get(STORAGE_KEYS.TMDB_LANG) ||
  (browserLang().toLowerCase().startsWith("fr") ? "fr-FR" : "en-US");

/** Country for "where to watch": the saved choice, else the browser's region. */
export const getWatchCountry = () => {
  const saved = storage.get(STORAGE_KEYS.WATCH_COUNTRY);
  if (saved) return saved;
  const region = browserLang().split("-").pop();
  if (/^[A-Z]{2}$/.test(region)) return region;
  return browserLang().toLowerCase().startsWith("fr") ? "FR" : "US";
};

/** Seconds → "1:02:03" / "2:03" */
export function formatTime(s) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Format a byte count into a human-readable string. */
export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || bytes < 0) return null;
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

const CACHE_KEYS = [
  "anilistCache",
  "episodeGroupCache",
  "aniskipCache",
  "introDbCache",
  "ratingsCache",
  "trendingCache",
  "watchRegions",
  "freeFilms",
];

/** Size of the re-downloadable data kept in the browser. */
export function getCacheBytes() {
  return CACHE_KEYS.reduce(
    (n, k) => n + (localStorage.getItem(PREFIX + k)?.length || 0),
    0,
  );
}

/** Clears everything that can be fetched again. Personal data is untouched. */
export function clearAppCaches() {
  CACHE_KEYS.forEach((k) => storage.remove(k));
}
