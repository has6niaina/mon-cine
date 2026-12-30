// ── Times of opening and closing credits, by TMDB number ─────────────────────
// TheIntroDB (https://theintrodb.org) is filled in by its users. A time is only
// right for the same cut of the film, so the answer is kept only when the
// length of the video matches the one the times were measured on.
import { storage } from "./storage";

const API = "https://api.theintrodb.org/v4/media";
const CACHE_KEY = "introDbCache";
const TTL = 7 * 864e5;
const MIN_CONFIDENCE = 0.3;

export function parseIntroDb(json, duration, type) {
  const group = Number(json?.group_duration_ms) / 1000;
  if (!group || Math.abs(group - duration) > (type === "tv" ? 3 : 5)) return null;
  const best = (list, maxLength) => {
    const found = (list || [])
      .filter((s) => (s.confidence ?? 1) >= MIN_CONFIDENCE)
      .map((s) => ({
        startTime: (s.start_ms ?? 0) / 1000,
        endTime: Math.min(s.end_ms == null ? duration : s.end_ms / 1000, duration),
        confidence: s.confidence ?? 1,
      }))
      .filter((s) => s.endTime - s.startTime >= 4 && s.endTime - s.startTime <= maxLength)
      .sort((a, b) => b.confidence - a.confidence)[0];
    return found && { startTime: found.startTime, endTime: found.endTime };
  };
  const intro = best((json.intro || []).filter((s) => s.end_ms != null), 420);
  const outro = best((json.credits || []).filter((s) => s.start_ms != null), 1500);
  return intro || outro ? { ...(intro && { intro }), ...(outro && { outro }) } : null;
}

/** media: { type, id, season?, episode? } → { intro?, outro? } | null */
export async function fetchIntroDb(media, duration, signal) {
  const query = new URLSearchParams({ tmdb_id: media.id });
  if (media.type === "tv") {
    query.set("season", media.season);
    query.set("episode", media.episode);
  }
  query.set("duration_ms", Math.round(duration * 1000));
  query.set("details", "true");

  const key = `${media.type}_${media.id}_${media.season ?? ""}_${media.episode ?? ""}_${Math.round(duration)}`;
  const cache = storage.get(CACHE_KEY) || {};
  if (cache[key]?.until > Date.now()) return cache[key].data;
  const res = await fetch(`${API}?${query}`, { signal });
  // 404 = nobody has sent times for this title yet
  if (!res.ok && res.status !== 404) return null;
  const data = res.ok ? parseIntroDb(await res.json(), duration, media.type) : null;
  const kept = Object.entries(cache).filter(([, v]) => v.until > Date.now()).slice(-199);
  storage.set(CACHE_KEY, { ...Object.fromEntries(kept), [key]: { data, until: Date.now() + TTL } });
  return data;
}
