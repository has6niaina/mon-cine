// ── When do the opening and closing credits start and end? ───────────────────
// Used by the app's own player (own files, free films). Each source below gives
// real times for this very video, or nothing: without an answer there is no
// button, never a guess. The first answer wins.
//   1. the times the user typed in;
//   2. the times checked by hand for the built-in free films;
//   3. the chapters written in the user's file;
//   4. AniSkip, for the first season of an anime;
//   5. TheIntroDB, for films and series;
//   6. the comparison with another episode of the season among the user's files.
// 4 and 5 count only when the length of the video is the one they were measured on.
import { useEffect, useMemo, useState } from "react";
import { fetchAniSkipResults, pickAniSkip } from "./aniSkip";
import { chapterTimings, readChapters } from "./chapters";
import { compareEpisodes } from "./introCompare";
import { fetchIntroDb } from "./introDb";
import { findVideo, listVideos, openVideoQuietly } from "./localVideos";

async function neighbour(media, current) {
  const list = listVideos();
  for (const step of [1, -1, 2, -2, 3, -3]) {
    const video = findVideo(list, { ...media, episode: media.episode + step });
    if (!video || video.id === current.id) continue;
    const file = await openVideoQuietly(video);
    if (file) return { id: video.id, file };
  }
  return null;
}

export async function lookForTimings({ media, film, video, file, duration, signal, onFound }) {
  const found = {};
  const keep = (timings) => {
    if (signal.aborted || !timings) return;
    let fresh = false;
    for (const part of ["intro", "outro"])
      if (timings[part] && !found[part]) {
        found[part] = timings[part];
        fresh = true;
      }
    if (fresh) onFound({ ...found });
  };
  const complete = () => signal.aborted || (found.intro && found.outro);
  const attempt = async (fn) => {
    if (complete()) return;
    try {
      keep(await fn());
    } catch {
      // Offline, or a service that does not answer: the next source may know
    }
  };

  if (film?.intro) keep({ intro: { startTime: film.intro[0], endTime: film.intro[1] } });
  if (file) await attempt(async () => chapterTimings(await readChapters(file), duration));
  if (media?.type === "tv" && media.malId && media.season === 1)
    await attempt(async () => pickAniSkip(await fetchAniSkipResults(media.malId, media.episode), duration));
  if (media?.id) await attempt(() => fetchIntroDb(media, duration, signal));
  if (file && video && media?.type === "tv" && !found.intro)
    await attempt(async () => {
      const other = await neighbour(media, video);
      const intro = other && (await compareEpisodes({ id: video.id, file }, other, duration, signal));
      return intro && { intro };
    });
}

/** @returns {{ intro?, outro? } | null} */
export function useSkipTimings({ off, custom, media, film, video, file, duration }) {
  const [found, setFound] = useState(null);
  const ready = !off && Number.isFinite(duration) && duration > 0;
  const mediaKey = media ? [media.type, media.id, media.season, media.episode, media.malId].join("_") : "";

  useEffect(() => {
    setFound(null);
    if (!ready) return;
    const controller = new AbortController();
    lookForTimings({ media, film, video, file, duration, signal: controller.signal, onFound: setFound });
    return () => controller.abort();
    // "media", "film" and "video" are rebuilt on every render, their keys are not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, mediaKey, film?.file || film?.id, video?.id, file, duration]);

  return useMemo(
    () => (custom || found ? { ...found, ...(custom && { intro: custom }) } : null),
    [custom, found],
  );
}
