export function parseTimestamp(value) {
  const text = String(value).trim();
  if (!/^\d+(?::[0-5]?\d){0,2}$/.test(text)) return null;
  return text.split(":").reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

export function formatTimestamp(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

export function makeSegment(start, end) {
  const startTime = parseTimestamp(start);
  const endTime = parseTimestamp(end);
  return startTime !== null && endTime !== null && endTime > startTime
    ? { startTime, endTime }
    : null;
}

export function activeSkipSegment(timings, time, duration) {
  if (!timings || !Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return null;
  return ["intro", "outro"].find((part) => {
    const segment = timings[part];
    return segment && Number.isFinite(segment.startTime) && Number.isFinite(segment.endTime) &&
      segment.startTime >= 0 && time >= segment.startTime &&
      time < Math.min(segment.endTime, duration) - 1;
  }) || null;
}

export function seasonIntroKey(media) {
  return media.type === "tv" && media.season != null ? "tv_" + media.id + "_s" + media.season : null;
}
