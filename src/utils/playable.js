// What can really play in the app for a title: the user's own file, a film of
// the built-in list, or a public-domain copy on the Internet Archive.
import { useCallback, useEffect, useMemo, useState } from "react";
import { detailsUrl, findFilm, MAX_YEAR } from "./archive";
import { filmSources, findFreeFilm, useFreeFilms } from "./freeFilms";
import { findVideo, useLocalVideos } from "./localVideos";

const archiveCache = new Map(); // search → films

/**
 * media: { type, id, titles, year, runtime?, season?, episode? } or null
 * @returns {{ sources: object[], checking: boolean }}
 */
export function useSources(media) {
  const videos = useLocalVideos();
  const free = useFreeFilms();
  const [result, setResult] = useState({ search: null, films: [] });

  const isMovie = media?.type === "movie";
  const own = media ? findVideo(videos, media) : null;
  const film = isMovie ? findFreeFilm(media) : null;
  const search =
    isMovie && media.year && Number(media.year) <= MAX_YEAR
      ? `${media.year}|${media.titles.join("|")}`
      : "";

  useEffect(() => {
    if (!search || archiveCache.has(search)) return;
    const controller = new AbortController();
    const [year, ...titles] = search.split("|");
    findFilm({ titles, year, signal: controller.signal })
      .then((found) => {
        archiveCache.set(search, found);
        setResult({ search, films: found });
      })
      .catch((e) => {
        if (e.name !== "AbortError") setResult({ search, films: [] });
      });
    return () => controller.abort();
  }, [search]);

  // Never use results from the previous title while a new search is pending.
  const films = result.search === search ? result.films : archiveCache.get(search) || [];
  const checking = !!search && result.search !== search && !archiveCache.has(search);

  const sources = useMemo(
    () => [
      ...(own ? [{ id: "own", kind: "own", video: own, note: own.name }] : []),
      ...(film ? filmSources(film) : []),
      ...films.slice(0, 3).map((f) => ({
        id: `archive-${f.id}`,
        kind: "archive",
        label: "Internet Archive",
        // Say so when the copy is not in English
        note: [f.rank === 2 ? f.language : null, f.runtime || f.year].filter(Boolean).join(" · "),
        film: f,
        page: detailsUrl(f.id),
      })),
    ],
    // "free" changes when the TMDB pages of the list become known
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [own, film, films, free],
  );
  return { sources, checking: checking && !sources.length };
}

/** For cards: item → "own" | "free" | null */
export function usePlayableKind() {
  const videos = useLocalVideos();
  const free = useFreeFilms();
  const sets = useMemo(
    () => ({
      own: new Set(videos.filter((v) => v.link).map((v) => `${v.link.type}_${v.link.id}`)),
      free: new Set(free.filter((f) => f.item).map((f) => `movie_${f.item.id}`)),
    }),
    [videos, free],
  );
  return useCallback(
    (item) => {
      const key = `${item.media_type === "tv" ? "tv" : "movie"}_${item.id}`;
      return sets.own.has(key) ? "own" : sets.free.has(key) ? "free" : null;
    },
    [sets],
  );
}
