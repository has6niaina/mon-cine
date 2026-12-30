import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { imgUrl, tmdbFetch } from "../utils/api";
import { linkVideo } from "../utils/localVideos";
import { CloseIcon, SearchIcon } from "./Icons";

/** Choose which film or episode one of the user's files is. */
export default function LinkVideoModal({ video, apiKey, onClose }) {
  const { t } = useTranslation();
  const { parsed, link } = video;
  const [query, setQuery] = useState(link?.title || parsed.title);
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(null);
  const [season, setSeason] = useState(link?.season ?? parsed.season ?? 1);
  const [episode, setEpisode] = useState(link?.episode ?? parsed.episode ?? 1);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!query.trim()) return setResults([]);
    let mounted = true;
    const id = setTimeout(() => {
      tmdbFetch(`/search/multi?query=${encodeURIComponent(query)}&page=1`, apiKey)
        .then((d) => {
          if (mounted)
            setResults(
              (d.results || [])
                .filter((r) => r.media_type === "movie" || r.media_type === "tv")
                .slice(0, 8),
            );
        })
        .catch(() => {});
    }, 380);
    return () => {
      mounted = false;
      clearTimeout(id);
    };
  }, [query, apiKey]);

  const save = async (item, extra) => {
    await linkVideo(video.id, {
      type: item.media_type,
      id: item.id,
      title: item.title || item.name,
      poster_path: item.poster_path,
      ...extra,
    });
    onClose();
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="search-box" role="dialog" aria-modal="true" aria-label={t("videos.linkTitle")}>
        <div className="search-input-wrap">
          <SearchIcon />
          <input
            autoFocus
            className="search-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPicked(null);
            }}
            placeholder={t("videos.linkPlaceholder")}
            aria-label={t("videos.linkPlaceholder")}
          />
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t("common.close")}>
            <CloseIcon />
          </button>
        </div>
        <div className="search-results">
          <div className="link-file">{video.name}</div>
          {picked ? (
            <form
              className="link-episode"
              onSubmit={(e) => {
                e.preventDefault();
                save(picked, { season: Number(season), episode: Number(episode) });
              }}
            >
              <strong>{picked.name}</strong>
              <label>
                {t("videos.season")}
                <input type="number" min={0} value={season} onChange={(e) => setSeason(e.target.value)} />
              </label>
              <label>
                {t("videos.episode")}
                <input type="number" min={1} value={episode} onChange={(e) => setEpisode(e.target.value)} />
              </label>
              <button className="btn btn-primary">{t("common.save")}</button>
            </form>
          ) : (
            results.map((r) => (
              <button
                key={`${r.media_type}_${r.id}`}
                className="search-result"
                onClick={() => (r.media_type === "tv" ? setPicked(r) : save(r))}
              >
                {r.poster_path ? (
                  <img src={imgUrl(r.poster_path, "w92")} alt="" />
                ) : (
                  <span className="link-noimg" />
                )}
                <span className="search-result-info">
                  <span className="search-result-title">{r.title || r.name}</span>
                  <span className="search-result-meta">
                    {(r.release_date || r.first_air_date || "").slice(0, 4)}
                  </span>
                </span>
                <span
                  className={`search-result-type ${r.media_type === "tv" ? "type-tv" : "type-movie"}`}
                >
                  {t(r.media_type === "tv" ? "common.series" : "common.movie")}
                </span>
              </button>
            ))
          )}
          {link && (
            <button
              className="link-clear"
              onClick={async () => {
                await linkVideo(video.id, null);
                onClose();
              }}
            >
              {t("videos.unlink")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
