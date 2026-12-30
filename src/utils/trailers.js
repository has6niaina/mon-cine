import { tmdbFetch } from "./api";

/** The best YouTube video of a TMDB answer: an official trailer when possible. */
export function pickTrailer(videos) {
  const list = (videos || []).filter((v) => v.site === "YouTube" && v.key);
  const trailers = list.filter((v) => v.type === "Trailer");
  return trailers.find((v) => v.official) || trailers[0] || list.find((v) => v.type === "Teaser") || list[0] || null;
}

/**
 * The YouTube key of the trailer of a film or show: in English, or in the
 * language of the pages when no English one exists.
 */
export async function fetchTrailer(type, id, apiKey) {
  const path = `/${type}/${id}/videos`;
  const english = await tmdbFetch(`${path}?language=en-US`, apiKey);
  const found = pickTrailer(english.results);
  if (found) return found.key;
  return pickTrailer((await tmdbFetch(path, apiKey)).results)?.key || null;
}
