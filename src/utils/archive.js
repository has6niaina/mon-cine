// ── Public-domain films from the Internet Archive ────────────────────────────
// Only items that meet every condition below are listed:
//   1. they are in the Archive's own film collections,
//   2. their licence field says "public domain",
//   3. they were released in 1963 or earlier (later films marked as public
//      domain by uploaders are too often mistakes).
// The licence is declared by whoever uploaded the item, and public domain in
// the United States is not always public domain elsewhere.

import { languageRank } from "./language";

export const BASE = "https://archive.org";
export const MAX_YEAR = 1963;
export const PAGE_SIZE = 30;

const RULES = [
  "mediatype:movies",
  "collection:(feature_films OR silent_films)",
  "licenseurl:*publicdomain*",
  // Exploitation films dominate the "most viewed" order otherwise
  "-title:(sex OR nude OR nudist OR nudists)",
];

// Copies said to be dubbed or in another language. Most items say nothing.
const FOREIGN =
  "-language:(dub OR dubbed OR dubbing OR " +
  "fre OR fra OR french OR ger OR deu OR german OR spa OR spanish OR ita OR italian OR " +
  "por OR portuguese OR rus OR russian OR dut OR nld OR dutch OR swe OR swedish OR dan OR danish OR " +
  "pol OR polish OR jpn OR japanese OR chi OR zho OR chinese OR mandarin OR hin OR hindi OR ben OR bengali)";

export const GENRES = [
  { id: "all", query: null },
  { id: "silent", query: "collection:silent_films" },
  { id: "comedy", query: "subject:comedy" },
  { id: "noir", query: 'subject:("film noir" OR noir OR crime)' },
  { id: "horror", query: "subject:horror" },
  { id: "scifi", query: 'subject:("sci-fi" OR "science fiction")' },
  { id: "western", query: "subject:western" },
  { id: "animation", query: "subject:(animation OR cartoon)" },
];

// Keep words only: Lucene operators typed by the user must not change the rules
export function searchWords(text) {
  return (text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter((w) => w && !/^(AND|OR|NOT|TO)$/i.test(w))
    .slice(0, 8);
}

export function buildQuery({ words = [], genre = "all", from = 1890, to = MAX_YEAR, foreign = true } = {}) {
  const parts = [
    ...RULES,
    `year:[${Math.max(1890, from)} TO ${Math.min(MAX_YEAR, to)}]`,
  ];
  if (!foreign) parts.push(FOREIGN);
  const g = GENRES.find((x) => x.id === genre)?.query;
  if (g) parts.push(g);
  if (words.length) parts.push(`title:(${words.join(" AND ")})`);
  return parts.join(" AND ");
}

export function searchUrl(query, page = 1, rows = PAGE_SIZE) {
  const p = new URLSearchParams({ q: query, rows, page, output: "json" });
  ["identifier", "title", "year", "licenseurl", "runtime", "creator", "language"].forEach((f) =>
    p.append("fl[]", f),
  );
  p.append("sort[]", "downloads desc");
  return `${BASE}/advancedsearch.php?${p}`;
}

const first = (v) => (Array.isArray(v) ? v[0] : v);

export function parseDocs(json) {
  return (json?.response?.docs || [])
    .filter(
      (d) =>
        /publicdomain/i.test(first(d.licenseurl) || "") &&
        Number(first(d.year)) <= MAX_YEAR,
    )
    .map((d) => ({
      id: d.identifier,
      title: cleanTitle(first(d.title) || d.identifier),
      year: String(first(d.year) || ""),
      creator: [].concat(d.creator || []).join(", "),
      runtime: first(d.runtime) || null,
      language: [].concat(d.language || []).join(", ") || null,
      rank: languageRank(d.language),
    }));
}

// "Nosferatu_DVD_quality" → "Nosferatu DVD quality", "Little Princess, The" → "The Little Princess"
export function cleanTitle(title) {
  const t = String(title).replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const m = t.match(/^(.*), (The|A|An)$/i);
  return m ? `${m[2]} ${m[1]}` : t;
}

export async function searchFilms({ text, genre, page = 1, signal } = {}) {
  const url = searchUrl(buildQuery({ words: searchWords(text), genre, foreign: false }), page);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Internet Archive ${res.status}`);
  const json = await res.json();
  return { total: json?.response?.numFound || 0, films: parseDocs(json) };
}

const normalise = (t) =>
  searchWords(
    cleanTitle(t).replace(/\(?\b(18|19)\d\d\b\)?/g, " "),
  )
    .join(" ")
    .toLowerCase()
    .replace(/^(the|a|an|le|la|les) /, "");

/** True when an Archive title is the same film title (year and article aside). */
export const sameTitle = (a, b) => !!normalise(a) && normalise(a) === normalise(b);

/**
 * Public-domain copies of one TMDB film. Empty for anything too recent.
 * English copies come first, dubbed ones and other languages last.
 */
export async function findFilm({ titles, year, signal }) {
  const y = Number(year);
  if (!y || y > MAX_YEAR) return [];
  const seen = new Map();
  for (const title of new Set(titles.filter(Boolean))) {
    const words = searchWords(title);
    if (!words.length) continue;
    const q = buildQuery({ words, from: y - 1, to: y + 1 });
    const res = await fetch(searchUrl(q, 1, 20), { signal });
    if (!res.ok) throw new Error(`Internet Archive ${res.status}`);
    for (const f of parseDocs(await res.json())) {
      if (titles.some((t) => t && sameTitle(f.title, t))) seen.set(f.id, f);
    }
  }
  return [...seen.values()].sort((a, b) => a.rank - b.rank).slice(0, 6);
}

const encodePath = (name) => name.split("/").map(encodeURIComponent).join("/");
export const archiveFileUrl = (id, name) =>
  `${BASE}/download/${encodeURIComponent(id)}/${encodePath(name)}`;
// Same file, on the address that lets the page itself read it
export const archiveCorsUrl = (id, name) =>
  `${BASE}/cors/${encodeURIComponent(id)}/${encodePath(name)}`;
export const thumbUrl = (id) => `${BASE}/services/img/${encodeURIComponent(id)}`;
export const detailsUrl = (id) => `${BASE}/details/${encodeURIComponent(id)}`;
export const embedUrl = (id) => `${BASE}/embed/${encodeURIComponent(id)}?autoplay=1`;

/** Best browser-playable file of an item, from its file list. */
export function pickVideoFile(files) {
  const playable = (files || []).filter((f) => /\.(mp4|webm|ogv)$/i.test(f.name));
  const score = (f) => {
    const h = Number(f.height) || 0;
    if (/\.mp4$/i.test(f.name) && f.source !== "original") {
      return /512kb/i.test(f.format) ? 300 + h : 2000 + h; // made for the web
    }
    if (/\.mp4$/i.test(f.name)) return 1000 + Math.min(h, 900);
    if (/\.webm$/i.test(f.name)) return 500 + Math.min(h, 400);
    return h ? 100 : 50;
  };
  return playable.sort((a, b) => score(b) - score(a))[0] || null;
}

export async function getFilmVideo(id, signal) {
  const res = await fetch(`${BASE}/metadata/${encodeURIComponent(id)}/files`, {
    signal,
  });
  if (!res.ok) throw new Error(`Internet Archive ${res.status}`);
  const file = pickVideoFile((await res.json())?.result);
  if (!file) return null;
  return archiveFileUrl(id, file.name);
}
