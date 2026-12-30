// ── Backup & Restore ─────────────────────────────────────────────────────────
// Same file format as Streambert, so a backup exported from the desktop app
// (Settings → Backup) can be imported here. Keys that no longer exist in this
// version are ignored.
import { APP_NAME, STORAGE_PREFIX as PREFIX } from "../config";
import { idb } from "./idb";
import { storage, STORAGE_KEYS } from "./storage";

export const BACKUP_KEYS = [
  // Watch data
  "saved",
  "savedOrder",
  "history",
  "progress",
  "watched",
  // UI / layout preferences
  "homeRowOrder",
  "homeRowVisible",
  "homeViewMode",
  "startPage",
  "uiLang",
  // Playback
  "introSkipMode",
  "introSegments",
  "directPlayback",
  "ageLimit",
  "ratingCountry",
  "watchCountry",
  "watchedThreshold",
  "autoplayNextEnabled",
  "autoplayNextDuration",
  "autoplayNextLayout",
  "subtitleLang",
  "searchHistory",
  // Appearance & behaviour
  "accentColor",
  "accentInPlayer",
  "theme",
  "customThemeVars",
  "fontSize",
  "compactMode",
  "reduceAnimations",
  "gamepadEnabled",
  "librarySort",
  "historyEnabled",
  "tmdbLang",
  "notifyNewEpisode",
  "episodeReleaseCache",
];

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);

// A hand-edited or damaged file must not be able to break the app
const VALID = {
  saved: isObject,
  savedOrder: Array.isArray,
  history: Array.isArray,
  progress: isObject,
  watched: isObject,
  homeRowOrder: Array.isArray,
  homeRowVisible: isObject,
  searchHistory: Array.isArray,
  customThemeVars: isObject,
  introSegments: isObject,
  episodeReleaseCache: isObject,
  startPage: (v) => ["home", "history", "classics", "videos"].includes(v),
};

export function collectBackupData() {
  const data = {};
  for (const key of BACKUP_KEYS) {
    const value = storage.get(key);
    if (value !== null) data[key] = value;
  }
  return data;
}

/** Writes a backup's data. Only known keys with a plausible value are written. */
export function restoreBackupData(data) {
  if (!isObject(data)) throw new Error("Invalid backup data");
  // "Downloads" became "My videos"
  if (data.startPage === "downloads") data = { ...data, startPage: "videos" };
  let restored = 0;
  for (const key of BACKUP_KEYS) {
    const value = data[key];
    if (value === undefined || value === null) continue;
    if (VALID[key] && !VALID[key](value)) continue;
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    restored++;
  }
  return restored;
}

const slug = () =>
  APP_NAME.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

export function makeBackup(now = new Date()) {
  return {
    name: `${slug()}-backup-${now.toISOString().slice(0, 10)}.json`,
    text: JSON.stringify(
      { version: 1, exportedAt: now.toISOString(), data: collectBackupData() },
      null,
      2,
    ),
  };
}

export function downloadBackup() {
  const { name, text } = makeBackup();
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Scheduled backups ────────────────────────────────────────────────────────
// A web page cannot write to the disk on its own, so the user picks a folder
// once (Chrome, Edge) and the app writes there while the permission lasts.
// Otherwise the app reminds them and a click saves the file.

export const canWriteFolder =
  typeof window !== "undefined" && "showDirectoryPicker" in window;

const DAY = 24 * 60 * 60 * 1000;
const EVERY = { startup: 0, daily: DAY, weekly: 7 * DAY, monthly: 30 * DAY };

export const getSchedule = () => ({
  enabled: false,
  frequency: "weekly",
  keepCount: 5,
  lastRun: null,
  ...(storage.get(STORAGE_KEYS.BACKUP_SCHEDULE) || {}),
});
export const setSchedule = (s) => storage.set(STORAGE_KEYS.BACKUP_SCHEDULE, s);

export const isBackupDue = (s, now = Date.now()) =>
  !!s.enabled && (!s.lastRun || now - s.lastRun >= (EVERY[s.frequency] ?? EVERY.weekly));

export async function getBackupFolder() {
  try {
    return (await idb.get("misc", "backupFolder"))?.handle || null;
  } catch {
    return null;
  }
}

export async function pickBackupFolder() {
  try {
    const handle = await window.showDirectoryPicker({ mode: "readwrite" });
    await idb.put("misc", { id: "backupFolder", handle });
    return handle;
  } catch (e) {
    if (e?.name === "AbortError") return null;
    throw e;
  }
}

async function writeToFolder(folder, keepCount) {
  const { name, text } = makeBackup();
  const writable = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await writable.write(text);
  await writable.close();
  // Keep the newest N of OUR files only: names carry the date, so they sort
  const ours = [];
  const mine = new RegExp(`^${slug()}-backup-\\d{4}-\\d{2}-\\d{2}\\.json$`);
  for await (const h of folder.values()) {
    if (h.kind === "file" && mine.test(h.name)) ours.push(h.name);
  }
  ours.sort().reverse();
  for (const old of ours.slice(Math.max(1, keepCount))) await folder.removeEntry(old);
}

/**
 * Save the scheduled backup now.
 * @param {boolean} fromClick may show the browser's permission prompt, and
 *   falls back to a normal download
 * @returns {Promise<boolean>} false when a click is needed
 */
export async function runScheduledBackup(fromClick) {
  const s = getSchedule();
  const folder = canWriteFolder ? await getBackupFolder() : null;
  let done = false;
  if (folder) {
    const opts = { mode: "readwrite" };
    let state = await folder.queryPermission(opts);
    if (state !== "granted" && fromClick) state = await folder.requestPermission(opts);
    if (state === "granted") {
      try {
        await writeToFolder(folder, Number(s.keepCount) || 5);
        done = true;
      } catch {}
    }
  }
  if (!done && fromClick) {
    downloadBackup();
    done = true;
  }
  if (done) setSchedule({ ...getSchedule(), lastRun: Date.now() });
  return done;
}
