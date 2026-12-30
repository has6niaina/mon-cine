import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import MediaCard from "../components/MediaCard";
import DownloadDialog from "../components/DownloadDialog";
import SourcePlayer from "../components/SourcePlayer";
import { DownloadIcon, ExternalLinkIcon, PlayIcon, SearchIcon, WatchedIcon } from "../components/Icons";
import { detailsUrl, GENRES, searchFilms, searchWords, thumbUrl } from "../utils/archive";
import { downloadTargets } from "../utils/downloads";
import { storage, STORAGE_KEYS } from "../utils/storage";
import { filmKey, filmPage, filmSources, filmThumb, licenceKey, useFreeFilms } from "../utils/freeFilms";

const keyOf = (film) => `archive_${film.id}`;

/** Free films: the built-in list, then a search in the Internet Archive. */
export default function ClassicsPage({
  onSelect,
  playerSettings,
  saveProgress,
  progress,
  watched,
  onMarkWatched,
  onMarkUnwatched,
}) {
  const { t, i18n } = useTranslation();
  const [input, setInput] = useState("");
  const [text, setText] = useState("");
  const [genre, setGenre] = useState("all");
  const [page, setPage] = useState(1);
  const [films, setFilms] = useState([]);
  const [total, setTotal] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [attempt, setAttempt] = useState(0);
  const [current, setCurrent] = useState(null); // { key, title, info, page, sources }
  const [downloading, setDownloading] = useState(false);
  const playerRef = useRef(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setText(input.trim());
      setPage(1);
    }, 450);
    return () => clearTimeout(id);
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    if (page === 1) setFilms([]);
    searchFilms({ text, genre, page, signal: controller.signal })
      .then((res) => {
        setTotal(res.total);
        setFilms((prev) => {
          if (page === 1) return res.films;
          const known = new Set(prev.map((f) => f.id));
          return [...prev, ...res.films.filter((f) => !known.has(f.id))];
        });
        setStatus("ready");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setStatus("error");
      });
    return () => controller.abort();
  }, [text, genre, page, attempt]);

  const free = useFreeFilms();
  const picks = useMemo(() => {
    const words = searchWords(text.toLowerCase());
    return free.filter(({ film, item }) => {
      if (genre !== "all" && !film.genres.includes(genre)) return false;
      const name = searchWords([film.title, ...(film.also || []), item?.title, film.year].join(" ").toLowerCase());
      return words.every((w) => name.some((n) => n.startsWith(w)));
    });
  }, [free, genre, text]);

  const open = useCallback((film) => {
    setCurrent(film);
    requestAnimationFrame(() =>
      playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }, []);

  return (
    <div className="dl-page fade-in">
      <div className="dl-page__title">{t("classics.title")}</div>
      <div className="dl-page__subtitle">{t("classics.subtitle")}</div>

      <div ref={playerRef} style={{ scrollMarginTop: 24 }}>
        {current && (
          <div className="classics-player">
            <SourcePlayer
              key={current.key}
              sources={current.sources}
              title={current.title}
              skipMode={storage.get(STORAGE_KEYS.INTRO_SKIP_MODE) || "manual"}
              progressKey={current.key}
              playerSettings={playerSettings}
              saveProgress={saveProgress}
              onMarkWatched={onMarkWatched}
              onExit={() => setCurrent(null)}
            />
            <div className="classics-now">
              <div>
                <strong>{current.title}</strong>
                <span>
                  {current.info}
                </span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setDownloading(true)}>
                <DownloadIcon /> {t("download.button")}
              </button>
              <a
                className="btn btn-ghost btn-sm"
                href={current.page}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLinkIcon /> {t("player.sourcePage")}
              </a>
            </div>
            {downloading && (
              <DownloadDialog
                title={current.title}
                targets={downloadTargets(current.sources)}
                onClose={() => setDownloading(false)}
              />
            )}
          </div>
        )}
      </div>

      <div className="classics-tools">
        <label className="classics-search">
          <SearchIcon />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("classics.search")}
            aria-label={t("classics.search")}
          />
        </label>
        <div className="classics-genres">
          {GENRES.map((g) => (
            <button
              key={g.id}
              className={`season-btn${genre === g.id ? " active" : ""}`}
              aria-pressed={genre === g.id}
              onClick={() => {
                setGenre(g.id);
                setPage(1);
              }}
            >
              {t(`classics.genres.${g.id}`)}
            </button>
          ))}
        </div>
      </div>

      {picks.length > 0 && (
        <section className="classics-picks">
          <h2 className="section-title">{t("classics.picks")}</h2>
          <div className="cards-grid">
            {picks.map(({ film, item }) =>
              item ? (
                <MediaCard
                  key={film.file}
                  item={item}
                  onClick={() => onSelect(item)}
                  progress={progress[`movie_${item.id}`] || 0}
                  watched={watched}
                  onMarkWatched={onMarkWatched}
                  onMarkUnwatched={onMarkUnwatched}
                />
              ) : (
                <FilmCard
                  key={film.file}
                  film={{ title: film.title, year: film.year }}
                  image={filmThumb(film)}
                  pct={progress[filmKey(film)] || 0}
                  watched={!!watched[filmKey(film)]}
                  onOpen={() =>
                    open({
                      key: filmKey(film),
                      title: film.title,
                      info: `${film.year} · ${t(`classics.licence.${licenceKey(film)}`)}`,
                      page: filmPage(film),
                      sources: filmSources(film),
                    })
                  }
                />
              ),
            )}
          </div>
          <p className="classics-notice">{t("classics.picksNotice")}</p>
        </section>
      )}

      <h2 className="section-title">{t("classics.archive")}</h2>
      {total != null && status === "ready" && films.length > 0 && (
        <p className="classics-count">
          {t("classics.count", { count: total, formatted: total.toLocaleString(i18n.language) })}
        </p>
      )}

      <div className="cards-grid">
        {films.map((f) => (
          <FilmCard
            key={f.id}
            film={f}
            image={thumbUrl(f.id)}
            pct={progress[keyOf(f)] || 0}
            watched={!!watched[keyOf(f)]}
            onOpen={() =>
              open({
                key: keyOf(f),
                title: f.title,
                info: [f.year, f.creator].filter(Boolean).join(" · "),
                page: detailsUrl(f.id),
                sources: [
                  { id: f.id, kind: "archive", label: "Internet Archive", film: f, page: detailsUrl(f.id) },
                ],
              })
            }
          />
        ))}
      </div>

      {status === "loading" && (
        <div className="loader">
          <div className="spinner" />
        </div>
      )}
      {status === "error" && (
        <div className="empty-state" role="alert">
          <h3>{t("classics.errorTitle")}</h3>
          <p>{t("classics.errorText")}</p>
          <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
            {t("app.apiStatus.retry")}
          </button>
        </div>
      )}
      {status === "ready" && films.length === 0 && (
        <p className="dl-page__empty-text">{t("classics.none")}</p>
      )}
      {status === "ready" && films.length > 0 && films.length < total && (
        <div style={{ textAlign: "center", marginTop: 28 }}>
          <button className="btn btn-secondary" onClick={() => setPage((p) => p + 1)}>
            {t("classics.more")}
          </button>
        </div>
      )}
      <p className="classics-notice">{t("classics.notice")}</p>
    </div>
  );
}

function FilmCard({ film, image, pct, watched, onOpen }) {
  return (
    <button
      className={`card classics-card${watched ? " ep-watched" : ""}`}
      onClick={onOpen}
    >
      <div className="card-poster">
        <img src={image} alt="" loading="lazy" />
        <div className="card-overlay">
          <div className="card-play">
            <PlayIcon />
          </div>
        </div>
        {!watched && pct > 0 && (
          <div className="card-progress">
            <div className="card-progress-fill" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        )}
        {watched && (
          <div className="card-watched-badge">
            <WatchedIcon size={26} />
          </div>
        )}
      </div>
      <div className="card-info">
        <div className="card-title" title={film.title}>
          {film.title}
        </div>
        <div className="card-year">{film.year}</div>
      </div>
    </button>
  );
}
