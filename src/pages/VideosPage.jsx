import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import PositionButton from "../components/PositionButton";
import LinkVideoModal from "../components/LinkVideoModal";
import VideoPlayer from "../components/VideoPlayer";
import { FilmIcon, FolderIcon, PlayIcon, SearchIcon, TrashIcon, WatchedIcon } from "../components/Icons";
import { imgUrl, tmdbFetch } from "../utils/api";
import { normaliseTitle } from "../utils/fileNames";
import {
  addFiles,
  canRememberFiles,
  linkVideo,
  openVideo,
  pickFiles,
  pickFolder,
  progressKeyOf,
  removeVideo,
  useLocalVideos,
} from "../utils/localVideos";
import { formatBytes, formatTime, storage, STORAGE_KEYS } from "../utils/storage";

const SORTS = {
  date: (a, b) => a.addedAt - b.addedAt,
  name: (a, b) => titleOf(a).localeCompare(titleOf(b), undefined, { numeric: true }),
  size: (a, b) => a.size - b.size,
};

const titleOf = (v) => {
  const s = v.link?.season ?? v.parsed.season;
  const e = v.link?.episode ?? v.parsed.episode;
  const pad = (n) => String(n).padStart(2, "0");
  const name = v.link?.title || v.parsed.title;
  return s != null && v.link?.type !== "movie" ? `${name} · S${pad(s)}E${pad(e)}` : name;
};

/** The user's own video files. They stay on the computer: nothing is uploaded. */
export default function VideosPage({
  apiKey,
  playerSettings,
  onHistory,
  saveProgress,
  progress,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  onSelect,
  searchOpen,
  onSearchClose,
}) {
  const { t } = useTranslation();
  const videos = useLocalVideos();
  const [sortBy, setSortBy] = useState(() => storage.get(STORAGE_KEYS.VIDEOS_SORT_BY) || "date");
  const [sortDir, setSortDir] = useState(() => storage.get(STORAGE_KEYS.VIDEOS_SORT_DIR) || "desc");
  const [query, setQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [now, setNow] = useState(null); // { video, src, subs }
  const [message, setMessage] = useState(null); // { error, text }
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [linking, setLinking] = useState(null);
  const inputRef = useRef(null);
  const searchRef = useRef(null);
  const playerRef = useRef(null);
  const urlRef = useRef(null);

  const releaseUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  };
  useEffect(() => releaseUrl, []);

  // Ctrl+K, from App
  useEffect(() => {
    if (!searchOpen) return;
    setShowSearch(true);
    onSearchClose();
  }, [searchOpen, onSearchClose]);
  useEffect(() => {
    if (showSearch) searchRef.current?.focus();
  }, [showSearch]);
  const closeSearch = () => {
    setShowSearch(false);
    setQuery("");
  };

  const say = (text, error = false) => setMessage({ text, error });

  const importWith = async (fn) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fn();
      if (res)
        say(
          res.total
            ? t("videos.added", { count: res.added })
            : t("videos.errors.noVideoFound"),
          !res.total,
        );
    } catch {
      say(t("videos.errors.missing"), true);
    } finally {
      setBusy(false);
    }
  };

  const play = async (video) => {
    setMessage(null);
    try {
      const { file, subs } = await openVideo(video);
      releaseUrl();
      urlRef.current = URL.createObjectURL(file);
      setNow({ video, src: urlRef.current, subs });
      const l = video.link;
      if (l)
        onHistory({
          id: l.id,
          title: l.title || video.parsed.title,
          poster_path: l.poster_path,
          media_type: l.type,
          season: l.season,
          episode: l.episode,
        });
      requestAnimationFrame(() =>
        playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch (e) {
      say(t(`videos.errors.${e.code || "missing"}`), true);
    }
  };

  // Look the unlinked files up on TMDB; only an exact title is accepted
  const identify = async () => {
    setBusy(true);
    let found = 0;
    for (const v of videos.filter((x) => !x.link)) {
      const { title, year, season, episode } = v.parsed;
      const type = season != null ? "tv" : "movie";
      try {
        const d = await tmdbFetch(
          `/search/${type}?query=${encodeURIComponent(title)}${year && type === "movie" ? `&year=${year}` : ""}`,
          apiKey,
        );
        const wanted = normaliseTitle(title);
        const hit = (d.results || []).find((r) =>
          [r.title, r.name, r.original_title, r.original_name].some(
            (n) => normaliseTitle(n) === wanted,
          ),
        );
        if (!hit) continue;
        await linkVideo(v.id, {
          type,
          id: hit.id,
          title: hit.title || hit.name,
          poster_path: hit.poster_path,
          ...(type === "tv" && { season, episode }),
        });
        found++;
      } catch {}
    }
    setBusy(false);
    say(t("videos.identified", { count: found }));
  };

  const list = useMemo(() => {
    const words = normaliseTitle(query).split(" ").filter(Boolean);
    const out = videos.filter((v) => {
      const hay = normaliseTitle(`${titleOf(v)} ${v.name}`);
      return words.every((w) => hay.includes(w));
    });
    out.sort(SORTS[sortBy] || SORTS.date);
    return sortDir === "desc" ? out.reverse() : out;
  }, [videos, query, sortBy, sortDir]);

  const setSort = (by) => {
    setSortBy(by);
    storage.set(STORAGE_KEYS.VIDEOS_SORT_BY, by);
  };
  const toggleDir = () => {
    const next = sortDir === "desc" ? "asc" : "desc";
    setSortDir(next);
    storage.set(STORAGE_KEYS.VIDEOS_SORT_DIR, next);
  };

  const closeModal = useCallback(() => setLinking(null), []);
  const unlinked = videos.filter((v) => !v.link).length;

  return (
    <div
      className={`dl-page fade-in${dragging ? " videos-drop" : ""}`}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setDragging(false);
        const files = [...e.dataTransfer.files];
        importWith(() => addFiles(files));
      }}
    >
      <div className="dl-page__title">{t("videos.title")}</div>
      <div className="dl-page__subtitle">{t("videos.subtitle")}</div>

      <div ref={playerRef} style={{ scrollMarginTop: 24 }}>
        {now && (
          <div className="classics-player">
            <VideoPlayer
              src={now.src}
              subtitles={now.subs}
              progressKey={progressKeyOf(now.video)}
              playerSettings={playerSettings}
              saveProgress={saveProgress}
              onMarkWatched={onMarkWatched}
              onExit={() => {
                setNow(null);
                releaseUrl();
              }}
            />
            <div className="classics-now">
              <div>
                <strong>{titleOf(now.video)}</strong>
                <span>{now.video.name}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="videos-actions">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() =>
            canRememberFiles ? importWith(() => pickFiles()) : inputRef.current?.click()
          }
        >
          <FilmIcon /> {t("videos.addFiles")}
        </button>
        {canRememberFiles && (
          <button className="btn btn-secondary" disabled={busy} onClick={() => importWith(pickFolder)}>
            <FolderIcon /> {t("videos.addFolder")}
          </button>
        )}
        {apiKey && unlinked > 0 && (
          <button className="btn btn-ghost" disabled={busy} onClick={identify} title={t("videos.identifyHint")}>
            {t("videos.identify")}
          </button>
        )}
        {busy && <span className="spinner videos-busy" />}
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mkv,.srt,.vtt"
          multiple
          hidden
          onChange={(e) => {
            const files = [...e.target.files];
            e.target.value = "";
            importWith(() => addFiles(files));
          }}
        />
      </div>
      {message && (
        <p className={message.error ? "watch-error" : "videos-info"} role="status">
          {message.text}
        </p>
      )}
      {!canRememberFiles && <p className="videos-info">{t("videos.sessionOnly")}</p>}

      {showSearch && (
        <div className="dl-search-bar">
          <input
            ref={searchRef}
            className="dl-search-bar__input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && closeSearch()}
            placeholder={t("videos.filter")}
            aria-label={t("videos.filter")}
          />
          <span className="dl-search-bar__count">{list.length}</span>
          <button className="dl-search-bar__close" onClick={closeSearch} aria-label={t("common.close")}>
            ✕
          </button>
        </div>
      )}

      {videos.length > 0 && (
        <div className="dl-toolbar">
          <div className="dl-toolbar__group">
            <span className="dl-toolbar__label">{t("videos.sortBy")}</span>
            <div className="dl-toolbar__sort-btns">
              {Object.keys(SORTS).map((by) => (
                <button
                  key={by}
                  className={`dl-toolbar__sort-btn${sortBy === by ? " dl-toolbar__sort-btn--active" : ""}`}
                  aria-pressed={sortBy === by}
                  onClick={() => setSort(by)}
                >
                  {t(`videos.sort.${by}`)}
                </button>
              ))}
            </div>
            <button
              className="dl-toolbar__dir-btn"
              onClick={toggleDir}
              title={t(sortDir === "desc" ? "videos.descending" : "videos.ascending")}
              aria-label={t(sortDir === "desc" ? "videos.descending" : "videos.ascending")}
            >
              {sortDir === "desc" ? "↓" : "↑"}
            </button>
          </div>
          <button className="dl-toolbar__search-hint" onClick={() => setShowSearch(true)}>
            <span className="videos-search-icon">
              <SearchIcon />
            </span>
            <span className="dl-toolbar__search-hint-key">Ctrl+K</span>
          </button>
        </div>
      )}

      {videos.length === 0 ? (
        <div className="empty-state">
          <FolderIcon />
          <h3>{t("videos.empty.title")}</h3>
          <p>{t("videos.empty.text")}</p>
        </div>
      ) : list.length === 0 ? (
        <p className="dl-page__empty-text">{t("videos.noMatch", { query })}</p>
      ) : (
        <div className="dl-page__list">
          {list.map((v) => (
            <VideoRow
              key={v.id}
              video={v}
              pct={progress[progressKeyOf(v)] || 0}
              watched={!!watched[progressKeyOf(v)]}
              canLink={!!apiKey}
              onPlay={() => play(v)}
              onLink={() => setLinking(v)}
              onMarkWatched={onMarkWatched}
              onMarkUnwatched={onMarkUnwatched}
              onSelect={onSelect}
              saveProgress={saveProgress}
            />
          ))}
        </div>
      )}

      {linking && <LinkVideoModal video={linking} apiKey={apiKey} onClose={closeModal} />}
    </div>
  );
}

function VideoRow({
  video,
  pct,
  watched,
  canLink,
  onPlay,
  onLink,
  onMarkWatched,
  onMarkUnwatched,
  onSelect,
  saveProgress,
}) {
  const { t } = useTranslation();
  const key = progressKeyOf(video);
  const at = storage.get("dlTime_" + key) || 0;
  const { link } = video;
  const goToPage = () =>
    onSelect({
      id: link.id,
      media_type: link.type,
      title: link.title,
      name: link.title,
      poster_path: link.poster_path,
      season: link.season,
      episode: link.episode,
    });
  return (
    <div className="dl-card">
      <div className="dl-card__row">
        {link?.poster_path ? (
          <button className="videos-poster" onClick={goToPage} title={t("videos.goToPage")}>
            <img className="dl-poster" src={imgUrl(link.poster_path, "w200")} alt="" width={52} height={78} />
          </button>
        ) : (
          <div className="dl-poster dl-poster--fallback" style={{ width: 52, height: 78 }}>
            <FilmIcon />
          </div>
        )}
        <div className="dl-card__body">
          <div className="dl-card__title-row">
            <span className="dl-card__title">{titleOf(video)}</span>
            {watched && (
              <span className="dl-card__watched-icon">
                <WatchedIcon size={16} />
              </span>
            )}
          </div>
          <div className="dl-card__meta">
            {[
              formatBytes(video.size),
              video.name,
              /\.(mkv|avi|mpe?g|ts)$/i.test(video.name) && t("videos.maybeUnsupported"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
          {!watched && <PositionButton video={video} progressKey={key} saveProgress={saveProgress} />}
          {!watched && pct > 0 && (
            <div className="episode-progress-bar">
              <div className="episode-progress-fill" style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
          )}
          <div className="dl-card__actions videos-row-actions">
            <button className="btn btn-primary btn-sm" onClick={onPlay}>
              <PlayIcon />{" "}
              {at > 5 && pct < 95 ? t("videos.resumeAt", { time: formatTime(at) }) : t("videos.watch")}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => (watched ? onMarkUnwatched(key) : onMarkWatched(key))}
            >
              {t(watched ? "videos.markUnwatched" : "videos.markWatched")}
            </button>
            {link && (
              <button className="btn btn-ghost btn-sm" onClick={goToPage}>
                {t("videos.goToPage")}
              </button>
            )}
            {canLink && (
              <button className="btn btn-ghost btn-sm" onClick={onLink}>
                {t(link ? "videos.changeLink" : "videos.link")}
              </button>
            )}
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => removeVideo(video.id)}
              title={t("videos.removeHint")}
            >
              <TrashIcon /> {t("videos.remove")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
