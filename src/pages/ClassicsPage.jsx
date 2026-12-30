import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ArchivePlayer from "../components/ArchivePlayer";
import { ExternalLinkIcon, PlayIcon, SearchIcon, WatchedIcon } from "../components/Icons";
import { detailsUrl, GENRES, searchFilms, thumbUrl } from "../utils/archive";

const keyOf = (film) => `archive_${film.id}`;

/** Public-domain films of the Internet Archive: browse, search and watch. */
export default function ClassicsPage({
  playerSettings,
  saveProgress,
  progress,
  watched,
  onMarkWatched,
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
  const [current, setCurrent] = useState(null);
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
            <ArchivePlayer
              key={current.id}
              film={current}
              progressKey={keyOf(current)}
              playerSettings={playerSettings}
              saveProgress={saveProgress}
              onMarkWatched={onMarkWatched}
              onExit={() => setCurrent(null)}
            />
            <div className="classics-now">
              <div>
                <strong>{current.title}</strong>
                <span>
                  {[current.year, current.creator].filter(Boolean).join(" · ")}
                </span>
              </div>
              <a
                className="btn btn-ghost btn-sm"
                href={detailsUrl(current.id)}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLinkIcon /> {t("watch.archive.source")}
              </a>
            </div>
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
            pct={progress[keyOf(f)] || 0}
            watched={!!watched[keyOf(f)]}
            onOpen={open}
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

function FilmCard({ film, pct, watched, onOpen }) {
  return (
    <button
      className={`card classics-card${watched ? " ep-watched" : ""}`}
      onClick={() => onOpen(film)}
    >
      <div className="card-poster">
        <img src={thumbUrl(film.id)} alt="" loading="lazy" />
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
