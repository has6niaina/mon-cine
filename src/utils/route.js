// The address bar follows the page (#/movie/550), so the browser's back button,
// reload and bookmarks work. The hash form needs no server configuration.

const PAGES = { home: "", history: "library", classics: "classics", videos: "videos", settings: "settings" };

export function toHash(page, selected) {
  if (page === "movie") return `#/movie/${selected?.id}`;
  if (page === "tv") {
    const s = selected?.season;
    const e = selected?.episode;
    return `#/tv/${selected?.id}${s != null ? `/${s}` : ""}${s != null && e != null ? `/${e}` : ""}`;
  }
  return `#/${PAGES[page] ?? ""}`;
}

export function fromHash(hash) {
  const [name, id, season, episode] = (hash || "").replace(/^#\/?/, "").split("/");
  const num = (v) => (/^\d+$/.test(v || "") ? Number(v) : null);
  if ((name === "movie" || name === "tv") && num(id) != null) {
    const selected = { id: num(id), media_type: name };
    if (name === "tv" && num(season) != null) {
      selected.season = num(season);
      if (num(episode) != null) selected.episode = num(episode);
    }
    return { page: name, selected };
  }
  const page = Object.keys(PAGES).find((p) => PAGES[p] && PAGES[p] === name);
  return page ? { page, selected: null } : null;
}
