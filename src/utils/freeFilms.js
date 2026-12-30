// The films that play directly (see src/data/freeFilms.js), linked to their
// TMDB page so that they look and behave like every other title of the app.
import { useEffect, useState } from "react";
import { FREE_FILMS } from "../data/freeFilms";
import { tmdbFetch } from "./api";
import { sameTitle } from "./archive";
import { getTmdbLang, storage } from "./storage";

const COMMONS = "https://upload.wikimedia.org/wikipedia/commons";
const CACHE_KEY = "freeFilms";
const CACHE_DAYS = 30;

export const licenceKey = (film) => (film.blender ? "blender" : "publicDomain");
export const filmKey = (film) => `free_${film.file}`;
export const filmPage = (film) =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(film.file)}`;
export const filmThumb = (film) =>
  `${COMMONS}/thumb/${film.dir}/${encodeURIComponent(film.file)}/330px--${encodeURIComponent(film.file)}.jpg`;

/** The subtitles of a Commons file, in the only format browsers read. */
const subtitlesOf = (film) =>
  (film.subs || []).map((lang) => ({
    lang,
    url: `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
      action: "timedtext",
      title: `File:${film.file}`,
      lang,
      trackformat: "vtt",
      origin: "*",
    })}`,
  }));

/** The copies of a film: in English first, then the lightest. */
export function filmSources(film) {
  const name = encodeURIComponent(film.file);
  const base = { kind: "url", label: "Wikimedia Commons", page: filmPage(film), film };
  if (film.subs) {
    base.subtitles = subtitlesOf(film);
    base.noteKey = "player.englishSubtitles";
    base.downloadNoteKey = "player.germanCards"; // the subtitles are not in the file
  }
  const list = [
    {
      ...base,
      id: "commons-480",
      tag: "480p",
      src: `${COMMONS}/transcoded/${film.dir}/${name}/${name}.480p.vp9.webm`,
    },
  ];
  // Browsers no longer read the old Ogg video format
  if (/\.webm$/i.test(film.file))
    list.push({ ...base, id: "commons-full", tag: "MAX", src: `${COMMONS}/${film.dir}/${name}` });
  const { english } = film;
  if (english) {
    // The times and subtitles of the main file do not fit this one
    const copy = { ...film, dir: english.dir, file: english.file, intro: null, subs: null, english: null };
    list[english.first ? "unshift" : "push"]({
      kind: "url",
      id: "commons-english",
      label: "Wikimedia Commons",
      tag: english.tag,
      noteKey: english.minutes ? "player.englishCardsShort" : "player.englishCards",
      noteValues: { minutes: english.minutes },
      page: filmPage(copy),
      film: copy,
      src: `${COMMONS}/${english.dir}/${encodeURIComponent(english.file)}`,
    });
  }
  return list;
}

const titlesOf = (film) => [film.title, ...(film.also || [])];
const yearOf = (item) => Number((item?.release_date || "").slice(0, 4));

/** Does a TMDB film look like this one? The runtime is compared when known. */
export function isSameFilm(film, { titles, year, runtime }) {
  if (!year || Math.abs(Number(year) - film.year) > 2) return false;
  if (film.runtime && runtime && Math.abs(runtime - film.runtime) > Math.max(3, film.runtime * 0.12))
    return false;
  return titles.some((t) => t && titlesOf(film).some((x) => sameTitle(x, t)));
}

/** The free film shown on a TMDB page, if any. */
export function findFreeFilm({ id, titles, year, runtime }) {
  const known = resolved.find((r) => r.item?.id === id);
  if (known) return known.film;
  return (
    FREE_FILMS.find(
      // Without a runtime, an ambiguous title is not trusted
      (f) => (!f.runtime || runtime) && isSameFilm(f, { titles, year, runtime }),
    ) || null
  );
}

// ── TMDB pages of the films ──────────────────────────────────────────────────
let resolved = FREE_FILMS.map((film) => ({ film, item: null }));
let running = null;
let loadedLang = null;
const listeners = new Set();

function publish(items) {
  resolved = FREE_FILMS.map((film) => ({ film, item: items[film.file] || null }));
  listeners.forEach((fn) => fn(resolved));
}

const slim = (d) => ({
  id: d.id,
  media_type: "movie",
  title: d.title,
  original_title: d.original_title,
  poster_path: d.poster_path,
  backdrop_path: d.backdrop_path,
  release_date: d.release_date,
  vote_average: d.vote_average,
  original_language: d.original_language,
  overview: d.overview,
  genre_ids: d.genre_ids || (d.genres || []).map((g) => g.id),
});

async function lookUp(film, apiKey) {
  const query = `/search/movie?query=${encodeURIComponent(film.title)}`;
  let found = [];
  for (const path of [`${query}&year=${film.year}`, query]) {
    const data = await tmdbFetch(path, apiKey);
    found = (data.results || []).filter((r) =>
      isSameFilm(film, { titles: [r.title, r.original_title], year: yearOf(r) }),
    );
    if (found.length) break;
  }
  if (!film.runtime) return found[0] ? slim(found[0]) : null;
  for (const r of found.slice(0, 4)) {
    const d = await tmdbFetch(`/movie/${r.id}`, apiKey);
    if (d.runtime && isSameFilm(film, { titles: [d.title, d.original_title], year: yearOf(d), runtime: d.runtime }))
      return slim(d);
  }
  return null;
}

/** Find the TMDB pages once, then keep them for a month. */
export function loadFreeFilms(apiKey) {
  const lang = getTmdbLang();
  if (loadedLang === lang) return Promise.resolve();
  // Already looking, maybe in another language: check again afterwards
  if (running) return running.then(() => loadFreeFilms(apiKey));
  const cache = storage.get(CACHE_KEY);
  const fresh = cache?.lang === lang && Date.now() - cache.at < CACHE_DAYS * 864e5;
  const items = fresh ? { ...cache.items } : {};
  publish(items);
  // null = looked up, not on TMDB
  const todo = FREE_FILMS.filter((f) => items[f.file] === undefined);
  if (!todo.length) {
    loadedLang = lang;
    return Promise.resolve();
  }
  if (!apiKey) return Promise.resolve();
  running = (async () => {
    let failed = false;
    for (let i = 0; i < todo.length && !failed; i += 4) {
      await Promise.all(
        todo.slice(i, i + 4).map(async (f) => {
          try {
            items[f.file] = await lookUp(f, apiKey);
          } catch {
            failed = true;
          }
        }),
      );
      publish(items);
      storage.set(CACHE_KEY, { lang, at: fresh ? cache.at : Date.now(), items });
    }
    if (!failed) loadedLang = lang;
    running = null;
  })();
  return running;
}

/** [{ film, item }], item being the TMDB entry once known. */
export function useFreeFilms() {
  const [list, setList] = useState(resolved);
  useEffect(() => {
    listeners.add(setList);
    setList(resolved);
    return () => listeners.delete(setList);
  }, []);
  return list;
}
