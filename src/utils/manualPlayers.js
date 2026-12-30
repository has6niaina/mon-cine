import { storage, STORAGE_KEYS } from "./storage";

export const MANUAL_PLAYER_IDS = ["kinohub", "hianime"];

export function manualPlayerKey(playerId, media) {
  if (!MANUAL_PLAYER_IDS.includes(playerId) || !media || !["movie", "tv"].includes(media.type)) return null;
  if (!Number.isSafeInteger(Number(media.id)) || Number(media.id) <= 0) return null;
  if (media.type === "tv" && (media.season == null || media.episode == null ||
      !Number.isSafeInteger(Number(media.season)) || Number(media.season) < 0 ||
      !Number.isSafeInteger(Number(media.episode)) || Number(media.episode) < 1)) return null;
  return [playerId, media.type, media.id, ...(media.type === "tv" ? [media.season, media.episode] : [])].join(":");
}

export function validManualEmbed(value) {
  if (typeof value !== "string" || /[{}]/.test(value)) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function getManualPlayerUrl(playerId, media) {
  const key = manualPlayerKey(playerId, media);
  return key ? validManualEmbed((storage.get(STORAGE_KEYS.MANUAL_EXTERNAL_PLAYERS) || {})[key]) : null;
}

export function saveManualPlayerUrl(playerId, media, value) {
  const key = manualPlayerKey(playerId, media);
  const url = value ? validManualEmbed(value) : null;
  if (!key || (value && !url)) return false;
  const entries = { ...(storage.get(STORAGE_KEYS.MANUAL_EXTERNAL_PLAYERS) || {}) };
  if (url) entries[key] = url;
  else delete entries[key];
  storage.set(STORAGE_KEYS.MANUAL_EXTERNAL_PLAYERS, entries);
  return true;
}
