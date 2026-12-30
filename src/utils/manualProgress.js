import { storage } from "./storage";

export function recordManualProgress(key, percent, runtimeMinutes, callbacks) {
  if (!key || ![25, 50, 75, 100].includes(percent)) return;
  const savedDuration = storage.get("duration_" + key);
  const duration = Number.isFinite(savedDuration) && savedDuration > 0
    ? savedDuration : Number(runtimeMinutes) * 60;
  if (Number.isFinite(duration) && duration > 0) {
    storage.set("dlTime_" + key, Math.floor(duration * percent / 100));
  } else {
    storage.remove("dlTime_" + key);
  }
  callbacks.saveProgress?.(key, percent);
  if (percent === 100) callbacks.markWatched?.(key);
  else callbacks.markUnwatched?.(key);
}
