import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchWatchProviders, fetchWatchRegions, imgUrl } from "../utils/api";
import { detailsUrl, findFilm, thumbUrl } from "../utils/archive";
import {
  addFiles,
  canRememberFiles,
  findVideo,
  getVideo,
  linkVideo,
  openVideo,
  pickFiles,
  useLocalVideos,
} from "../utils/localVideos";
import { getWatchCountry, storage, STORAGE_KEYS } from "../utils/storage";
import ArchivePlayer from "./ArchivePlayer";
import VideoPlayer from "./VideoPlayer";
import { CloseIcon, ExternalLinkIcon, FolderIcon, PlayIcon } from "./Icons";

/**
 * "How to watch this": the user's own file, the legal services of their
 * country, and a public-domain copy when the film is old enough.
 *
 * media: { type, id, titles, year, poster_path, season?, episode? }
 */
export default function WatchPanel({
  media,
  apiKey,
  playerSettings,
  progressKey,
  saveProgress,
  onMarkWatched,
  onStart, // playback really begins
  onEnded,
  onClose,
  autoStart, // "up next": open the file at once if there is one
  skipTimings,
  skipMode,
  children,
}) {
  const { t } = useTranslation();
  const videos = useLocalVideos();
  const own = findVideo(videos, media);
  const [now, setNow] = useState(null); // { file: { src, subs } } | { film }
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const urlRef = useRef(null);

  const releaseUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  };
  useEffect(() => releaseUrl, []);

  const play = useCallback(
    async (video) => {
      setError(null);
      try {
        const { file, subs } = await openVideo(video);
        releaseUrl();
        urlRef.current = URL.createObjectURL(file);
        setNow({ file: { src: urlRef.current, subs } });
        onStart?.();
      } catch (e) {
        setError(t(`videos.errors.${e.code || "missing"}`));
      }
    },
    [onStart, t],
  );

  const playerRef = useRef(null);
  useEffect(() => {
    if (now) playerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [now]);

  // Another episode was chosen: close the current video, or go on with the next
  const autoStartRef = useRef(autoStart);
  autoStartRef.current = autoStart;
  const ownRef = useRef(own);
  ownRef.current = own;
  useEffect(() => {
    setNow(null);
    setError(null);
    if (autoStartRef.current && ownRef.current) play(ownRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressKey]);

  const link = {
    type: media.type,
    id: media.id,
    title: media.titles[0],
    poster_path: media.poster_path,
    ...(media.type === "tv" && { season: media.season, episode: media.episode }),
  };
  const linkAndPlay = async (id) => {
    await linkVideo(id, link);
    play(getVideo(id));
  };

  const choose = async () => {
    if (!canRememberFiles) return inputRef.current?.click();
    try {
      const picked = await pickFiles({ multiple: false });
      if (picked?.ids?.[0]) await linkAndPlay(picked.ids[0]);
    } catch {
      setError(t("videos.errors.missing"));
    }
  };
  const onInput = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    const res = await addFiles(files);
    if (res.ids[0]) await linkAndPlay(res.ids[0]);
    else if (files.length) setError(t("videos.errors.notVideo"));
  };

  const stop = () => {
    setNow(null);
    releaseUrl();
  };

  const player = {
    progressKey,
    playerSettings,
    saveProgress,
    onMarkWatched,
    onEnded,
    onExit: stop,
    skipTimings,
    skipMode,
  };

  if (now)
    return (
      <div ref={playerRef}>
        {now.film ? (
          <ArchivePlayer film={now.film} {...player}>
            {children}
          </ArchivePlayer>
        ) : (
          <VideoPlayer src={now.file.src} subtitles={now.file.subs} {...player}>
            {children}
          </VideoPlayer>
        )}
      </div>
    );

  return (
    <div className="watch-panel">
      <div className="watch-head">
        <h2>{t("watch.title")}</h2>
        <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t("common.close")}>
          <CloseIcon />
        </button>
      </div>
      <div className="watch-options">
        <section className="watch-option">
          <h3>{t("watch.own.title")}</h3>
          {own ? (
            <>
              <p className="watch-file" title={own.name}>
                {own.name}
              </p>
              <div className="watch-buttons">
                <button className="btn btn-primary" onClick={() => play(own)}>
                  <PlayIcon /> {t("watch.own.play")}
                </button>
                <button className="btn btn-ghost" onClick={choose}>
                  {t("watch.own.other")}
                </button>
              </div>
            </>
          ) : (
            <>
              <p>{t("watch.own.text")}</p>
              <div className="watch-buttons">
                <button className="btn btn-primary" onClick={choose}>
                  <FolderIcon /> {t("watch.own.choose")}
                </button>
              </div>
            </>
          )}
          {error && (
            <p className="watch-error" role="alert">
              {error}
            </p>
          )}
          <input ref={inputRef} type="file" accept="video/*,.mkv,.srt,.vtt" multiple hidden onChange={onInput} />
        </section>

        <Providers type={media.type} id={media.id} apiKey={apiKey} />

        {media.type === "movie" && (
          <PublicDomain
            media={media}
            onPlay={(film) => {
              setNow({ film });
              onStart?.();
            }}
          />
        )}
      </div>
    </div>
  );
}

function Providers({ type, id, apiKey }) {
  const { t } = useTranslation();
  const [country, setCountry] = useState(getWatchCountry);
  const [regions, setRegions] = useState([]);
  const [offers, setOffers] = useState(null); // null = loading | "error" | data

  useEffect(() => {
    let mounted = true;
    fetchWatchRegions(apiKey)
      .then((r) => mounted && setRegions(r))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [apiKey]);

  useEffect(() => {
    let mounted = true;
    setOffers(null);
    fetchWatchProviders(type, id, apiKey, country)
      .then((d) => mounted && setOffers(d))
      .catch(() => mounted && setOffers("error"));
    return () => {
      mounted = false;
    };
  }, [type, id, apiKey, country]);

  const list = regions.some((r) => r.code === country)
    ? regions
    : [{ code: country, name: country }, ...regions];

  return (
    <section className="watch-option">
      <h3>{t("watch.where.title")}</h3>
      <select
        className="app-select"
        value={country}
        aria-label={t("watch.where.country")}
        onChange={(e) => {
          storage.set(STORAGE_KEYS.WATCH_COUNTRY, e.target.value);
          setCountry(e.target.value);
        }}
      >
        {list.map((r) => (
          <option key={r.code} value={r.code}>
            {r.name}
          </option>
        ))}
      </select>
      {offers === null && <div className="spinner watch-spinner" />}
      {offers === "error" && <p>{t("watch.where.error")}</p>}
      {offers?.groups && !offers.groups.length && <p>{t("watch.where.none")}</p>}
      {offers?.groups?.map((g) => (
        <div key={g.kind} className="watch-kind">
          <span>{t(`watch.where.kinds.${g.kind}`)}</span>
          <ul>
            {g.providers.map((p) => (
              <li key={p.provider_id} title={p.provider_name}>
                <img src={imgUrl(p.logo_path, "w92")} alt={p.provider_name} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {offers?.link && (
        <a className="btn btn-secondary watch-link" href={offers.link} target="_blank" rel="noreferrer">
          <ExternalLinkIcon /> {t("watch.where.open")}
        </a>
      )}
      <small>{t("watch.where.credit")}</small>
    </section>
  );
}

function PublicDomain({ media, onPlay }) {
  const { t } = useTranslation();
  const [films, setFilms] = useState([]);
  const titles = media.titles.join("|");

  useEffect(() => {
    const controller = new AbortController();
    setFilms([]);
    findFilm({ titles: titles.split("|"), year: media.year, signal: controller.signal })
      .then(setFilms)
      .catch(() => {});
    return () => controller.abort();
  }, [titles, media.year]);

  if (!films.length) return null;
  return (
    <section className="watch-option">
      <h3>{t("watch.archive.title")}</h3>
      <p>{t("watch.archive.text")}</p>
      <ul className="watch-films">
        {films.map((f) => (
          <li key={f.id}>
            <button onClick={() => onPlay(f)}>
              <img src={thumbUrl(f.id)} alt="" loading="lazy" />
              <span>
                <strong>{f.title}</strong>
                {[f.year, f.runtime].filter(Boolean).join(" · ")}
              </span>
              <PlayIcon />
            </button>
            <a href={detailsUrl(f.id)} target="_blank" rel="noreferrer">
              {t("watch.archive.source")}
            </a>
          </li>
        ))}
      </ul>
      <small>{t("classics.notice")}</small>
    </section>
  );
}
