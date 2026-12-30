import { useState, useEffect, memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  tmdbFetch,
  imgUrl,
  fetchAnilistData,
  cleanAnilistDescription,
  isAnimeContent,
} from "../utils/api";
import {
  PlayIcon,
  BookmarkIcon,
  BookmarkFillIcon,
  BackIcon,
  StarIcon,
  FilmIcon,
  WatchedIcon,
  TrailerIcon,
  RatingShieldIcon,
  RatingLockIcon,
  CastIcon,
  DownloadIcon,
} from "../components/Icons";
import TrailerModal from "../components/TrailerModal";
import WatchPanel from "../components/WatchPanel";
import MediaCard from "../components/MediaCard";
import { formatTime, storage } from "../utils/storage";
import {
  fetchMovieRating,
  isRestricted,
  getAgeLimitSetting,
  getRatingCountry,
} from "../utils/ageRating";
import CastModal from "../components/CastModal";
import DetailBackdrop from "../components/DetailBackdrop";
import { useCredits } from "../utils/useCredits";
import { useSources } from "../utils/playable";
import { downloadTargets } from "../utils/downloads";
import DownloadDialog from "../components/DownloadDialog";
import { recordManualProgress } from "../utils/manualProgress";

export default function MoviePage({
  item,
  apiKey,
  playerSettings,
  onSave,
  isSaved,
  onHistory,
  progress,
  saveProgress,
  onBack,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  onSelect,
  openWatch = false, // arrived through a "watch" button
}) {
  const { t } = useTranslation();
  const [details, setDetails] = useState(null);
  const [watching, setWatching] = useState(openWatch ? "play" : null); // "play" | "where"
  const [restart, setRestart] = useState(0);
  const [seekRequest, setSeekRequest] = useState(null);
  const [trailerKey, setTrailerKey] = useState(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const [showCast, setShowCast] = useState(false);
  const credits = useCredits("movie", item.id, apiKey);

  const [anilistData, setAnilistData] = useState(null);
  const [collection, setCollection] = useState(null); // { name, parts }

  // Derived: detect anime before any effects so effects can use it
  const isAnime = useMemo(
    () => isAnimeContent(item, details),
    [item.id, details],
  );

  // Age rating
  const [rating, setRating] = useState({ cert: null, minAge: null });
  const ageLimitSetting = useMemo(() => getAgeLimitSetting(storage), []);
  const ratingCountry = useMemo(() => getRatingCountry(storage), []);
  const restricted = isRestricted(rating.minAge, ageLimitSetting);

  const progressKey = `movie_${item.id}`;
  const pct = progress[progressKey] || 0;
  const isWatched = !!watched?.[progressKey];
  const hasProgress = pct > 0;

  // ── Derived display values (must be declared before any callbacks that use them) ──
  const d = details || item;
  const title = d.title || d.name;
  const year = (d.release_date || "").slice(0, 4);

  const { displayPct, progressLabel } = useMemo(() => {
    const watchedSecs = storage.get("dlTime_" + progressKey) || 0;
    const totalSecs = d?.runtime ? d.runtime * 60 : 0;
    const derivedPct =
      watchedSecs > 0 && totalSecs > 0
        ? Math.floor((watchedSecs / totalSecs) * 100)
        : 0;
    const displayPct = pct > 0 ? pct : derivedPct;
    const progressLabel =
      watchedSecs > 0 && totalSecs > 0
        ? `${formatTime(watchedSecs)} / ${formatTime(totalSecs)}`
        : watchedSecs > 0
          ? formatTime(watchedSecs)
          : displayPct > 0
            ? `${displayPct}%`
            : null;
    return { displayPct, progressLabel };
  }, [progressKey, pct, d?.runtime]);

  useEffect(() => {
    let mounted = true;
    tmdbFetch(`/movie/${item.id}`, apiKey)
      .then((d) => {
        if (mounted) setDetails(d);
      })
      .catch(() => {
        if (mounted) setDetails(item);
      });
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey]);

  useEffect(() => {
    let mounted = true;
    fetchMovieRating(item.id, apiKey, ratingCountry).then((r) => {
      if (mounted) setRating(r);
    });
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey, ratingCountry]);

  useEffect(() => {
    let mounted = true;
    tmdbFetch(`/movie/${item.id}/videos`, apiKey)
      .then((data) => {
        if (!mounted) return;
        const videos = data.results || [];
        const trailer =
          videos.find((v) => v.type === "Trailer" && v.site === "YouTube") ||
          videos.find((v) => v.site === "YouTube");
        if (trailer) setTrailerKey(trailer.key);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey]);

  // Fetch movie collection (sequels/prequels)
  useEffect(() => {
    setCollection(null);
    if (!details?.belongs_to_collection?.id) return;
    let mounted = true;
    tmdbFetch(`/collection/${details.belongs_to_collection.id}`, apiKey)
      .then((data) => {
        if (!mounted) return;
        const parts = (data.parts || [])
          .map((p) => ({ ...p, media_type: "movie" }))
          .sort((a, b) =>
            (a.release_date || "").localeCompare(b.release_date || ""),
          );
        if (parts.length > 1) {
          setCollection({ name: data.name, parts });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [details?.belongs_to_collection?.id, apiKey]);

  // Fetch AniList data for anime films
  useEffect(() => {
    if (!isAnime) return;
    let mounted = true;
    fetchAnilistData(d.title || d.name, "ANIME", item.id).then((data) => {
      if (mounted && data) setAnilistData(data);
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, isAnime]);

  // What the watch panel needs to find this film
  const media = useMemo(
    () => ({
      type: "movie",
      id: item.id,
      titles: [d.title, d.original_title, item.title].filter(Boolean),
      year,
      runtime: d.runtime,
      poster_path: d.poster_path,
    }),
    [item.id, item.title, d.title, d.original_title, d.runtime, d.poster_path, year],
  );
  const { sources, checking } = useSources(media);
  const playing = watching === "play";
  const [downloading, setDownloading] = useState(false);
  // Only the free films of Wikimedia Commons and the Internet Archive
  const downloads = useMemo(() => downloadTargets(sources), [sources]);

  // Same as the original: a second press starts the film over
  const watch = () => {
    setRestart(playing ? (n) => n + 1 : 0);
    setWatching("play");
  };

  const handleStart = useCallback(
    () => onHistory({ ...d, media_type: "movie" }),
    [d, onHistory],
  );

  const markProgress = (p) => {
    recordManualProgress(progressKey, p, d.runtime, {
      saveProgress, markWatched: onMarkWatched, markUnwatched: onMarkUnwatched,
    });
    setSeekRequest({ key: progressKey, percent: p });
    handleStart();
  };

  // Prefer AniList metadata for anime when available
  const displayOverview =
    isAnime && anilistData?.description
      ? cleanAnilistDescription(anilistData.description)
      : d.overview;
  const displayScore =
    isAnime && anilistData?.averageScore
      ? (anilistData.averageScore / 10).toFixed(1)
      : d.vote_average > 0
        ? d.vote_average.toFixed(1)
        : null;
  const displayGenres =
    isAnime && anilistData?.genres?.length
      ? anilistData.genres.map((g, i) => ({ id: i, name: g }))
      : d.genres || [];

  // Unreleased detection
  const isUnreleased = useMemo(() => {
    if (!d.release_date) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(d.release_date) > today;
  }, [d.release_date]);

  return (
    <div className="fade-in">
      <div className="detail-hero">
        <DetailBackdrop path={d.backdrop_path} />
        <div className="detail-gradient" />
        <div className="detail-content">
          <div className="detail-poster" style={{ position: "relative" }}>
            {d.poster_path ? (
              <img src={imgUrl(d.poster_path)} alt={title} decoding="async" fetchpriority="high" />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text3)",
                }}
              >
                <FilmIcon />
              </div>
            )}
            {isWatched && (
              <div className="detail-watched-badge">
                <WatchedIcon size={36} />
              </div>
            )}
          </div>
          <div className="detail-info">
            <div className="detail-type">{t("common.movie")}</div>
            <div className="detail-title">{title}</div>
            <div className="genres">
              {displayGenres.map((g) => (
                <span key={g.id} className="genre-tag">
                  {g.name}
                </span>
              ))}
            </div>
            <div className="detail-meta">
              {displayScore && (
                <span className="detail-rating">
                  <StarIcon /> {displayScore}
                </span>
              )}
              {year && <span>{year}</span>}
              {d.runtime && <span>{t("movie.runtimeMin", { runtime: d.runtime })}</span>}
              {d.original_language && (
                <span>{d.original_language?.toUpperCase()}</span>
              )}
            </div>
            {rating.cert && (
              <div
                className={`age-rating-pill${restricted ? " age-rating-pill--restricted" : ""}`}
              >
                {restricted ? (
                  <RatingLockIcon size={13} />
                ) : (
                  <RatingShieldIcon size={13} />
                )}
                <span className="age-rating-pill-cert">{rating.cert}</span>
                {restricted && (
                  <span className="age-rating-pill-label">
                    {t("movie.inappropriateAge")}
                  </span>
                )}
              </div>
            )}
            <p className="detail-overview">{displayOverview}</p>
            {!isWatched && displayPct > 0 && (
              <div className="progress-bar-row" style={{ marginBottom: 12 }}>
                <div className="progress-bar-outer">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${Math.min(displayPct, 100)}%` }}
                  />
                </div>
                <span style={{ fontSize: 12, color: "var(--text3)" }}>
                  {progressLabel}
                </span>
              </div>
            )}
            <div className="detail-actions">
              {isUnreleased ? (
                <button
                  className="btn btn-primary btn-restricted"
                  disabled
                  title={t("movie.notReleasedYet")}
                >
                  {t("movie.unreleased")}
                </button>
              ) : restricted ? (
                <button
                  className="btn btn-primary btn-restricted"
                  disabled
                  title={t("movie.restrictedTitle")}
                >
                  {t("movie.restricted")}
                </button>
              ) : (
                <button className="btn btn-primary" onClick={watch}>
                  <PlayIcon />{" "}
                  {t(playing ? "movie.restart" : "movie.play")}
                </button>
              )}
              {!restricted && downloads.length > 0 && (
                <button className="btn btn-secondary" onClick={() => setDownloading(true)}>
                  <DownloadIcon /> {t("download.button")}
                </button>
              )}
              {trailerKey &&
                (restricted ? (
                  <button
                    className="btn btn-secondary btn-restricted"
                    disabled
                    title={t("movie.restrictedTitle")}
                  >
                    {t("movie.trailerRestricted")}
                  </button>
                ) : (
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowTrailer(true)}
                  >
                    <TrailerIcon /> {t("movie.trailer")}
                  </button>
                ))}
              <button
                className="btn btn-secondary"
                onClick={() => setShowCast(true)}
              >
                <CastIcon /> {t("movie.cast")}
              </button>
              <button className="btn btn-secondary" onClick={() => onSave({ ...d, media_type: "movie" })}>
                {isSaved ? <BookmarkFillIcon /> : <BookmarkIcon />}
                {isSaved ? t("movie.saved") : t("movie.save")}
              </button>
              {!isUnreleased &&
                (isWatched ? (
                  <button
                    className="btn btn-ghost watched-btn"
                    onClick={() => onMarkUnwatched?.(progressKey)}
                  >
                    <WatchedIcon size={16} /> {t("movie.watched")}
                  </button>
                ) : (
                  <>
                    <button
                      className="btn btn-ghost"
                      onClick={() => onMarkWatched?.(progressKey)}
                    >
                      {t("movie.markWatched")}
                    </button>
                    {hasProgress && (
                      <button
                        className="btn btn-ghost"
                        style={{ fontSize: 13 }}
                        onClick={() => {
                          saveProgress(progressKey, 0);
                          storage.remove("dlTime_" + progressKey);
                        }}
                      >
                        {t("movie.notStarted")}
                      </button>
                    )}
                  </>
                ))}
              <button className="btn btn-ghost" onClick={onBack}>
                <BackIcon /> {t("movie.back")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {downloading && (
        <DownloadDialog title={d.title || item.title} targets={downloads} onClose={() => setDownloading(false)} />
      )}
      {watching && !restricted && !isUnreleased && (
        <div className="section">
          <WatchPanel
            media={media}
            sources={sources}
            checking={checking}
            mode={watching}
            onMode={setWatching}
            restart={restart}
            seekRequest={seekRequest?.key === progressKey ? seekRequest : null}
            onSeekHandled={() => setSeekRequest(null)}
            apiKey={apiKey}
            playerSettings={playerSettings}
            progressKey={progressKey}
            saveProgress={saveProgress}
            onMarkWatched={onMarkWatched}
            onStart={handleStart}
            onClose={() => setWatching(null)}
          />

          {displayPct > 0 && (
            <div className="progress-bar-row">
              <div className="progress-bar-outer">
                <div
                  className="progress-bar-fill"
                  style={{ width: `${Math.min(displayPct, 100)}%` }}
                />
              </div>
              <span style={{ fontSize: 12, color: "var(--text3)" }}>
                {progressLabel}
              </span>
            </div>
          )}
          <div className="progress-mark-row">
            <span
              style={{ fontSize: 12, color: "var(--text3)", marginRight: 4 }}
            >
              {t("movie.markProgress")}
            </span>
            {[25, 50, 75, 100].map((p) => (
              <button
                key={p}
                className="btn btn-ghost"
                style={{ padding: "5px 14px", fontSize: 12 }}
                onClick={() => markProgress(p)}
              >
                {p}%
              </button>
            ))}
          </div>
        </div>
      )}

      {collection && onSelect && (
        <div className="section">
          <div className="section-title">{collection.name}</div>
          <div className="scroll-row">
            {collection.parts.map((part) => {
              const pk = `movie_${part.id}`;
              const isCurrent = part.id === item.id;
              return (
                <CollectionCard
                  key={part.id}
                  part={part}
                  pk={pk}
                  isCurrent={isCurrent}
                  onSelect={onSelect}
                  progress={progress[pk] || 0}
                  watched={watched}
                  onMarkWatched={onMarkWatched}
                  onMarkUnwatched={onMarkUnwatched}
                />
              );
            })}
          </div>
        </div>
      )}

      {showTrailer && trailerKey && (
        <TrailerModal
          trailerKey={trailerKey}
          title={title}
          onClose={() => setShowTrailer(false)}
        />
      )}

      {showCast && (
        <CastModal
          cast={credits.cast}
          crew={credits.crew}
          title={title}
          onClose={() => setShowCast(false)}
        />
      )}

    </div>
  );
}

// ── CollectionCard ─────────────────────────────────────────────────────────
// Isolated memo'd wrapper so the onClick for each collection part is stable
// and doesn't cause MediaCard to re-render on every progress tick.
const CollectionCard = memo(function CollectionCard({
  part,
  isCurrent,
  onSelect,
  progress,
  watched,
  onMarkWatched,
  onMarkUnwatched,
}) {
  const handleClick = useCallback(() => onSelect(part), [onSelect, part]);
  return (
    <div
      style={{
        opacity: isCurrent ? 0.5 : 1,
        pointerEvents: isCurrent ? "none" : "auto",
      }}
    >
      <MediaCard
        item={part}
        onClick={handleClick}
        progress={progress}
        watched={watched}
        onMarkWatched={onMarkWatched}
        onMarkUnwatched={onMarkUnwatched}
      />
    </div>
  );
});
