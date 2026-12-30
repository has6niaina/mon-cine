import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchWatchProviders, fetchWatchRegions, imgUrl } from "../utils/api";
import {
  addFiles,
  canRememberFiles,
  linkVideo,
  pickFiles,
} from "../utils/localVideos";
import { getWatchCountry, storage, STORAGE_KEYS } from "../utils/storage";
import { licenceKey } from "../utils/freeFilms";
import SourcePlayer from "./SourcePlayer";
import ExternalPlayer from "./ExternalPlayer";
import { CloseIcon, ExternalLinkIcon, FolderIcon, PlayIcon } from "./Icons";

/**
 * The player of a film or an episode, or, when nothing can play it here, the
 * ways to watch it: the user's own file and the legal services of their country.
 *
 * media: { type, id, titles, year, runtime?, poster_path, season?, episode? }
 */
export default function WatchPanel({
  media,
  sources, // what can play here (utils/playable.js)
  checking,
  apiKey,
  playerSettings,
  progressKey,
  saveProgress,
  onMarkWatched,
  onStart, // playback begins
  onEnded,
  onClose,
  mode = "play", // "play": start at once when possible | "where": show the ways
  onMode, // (mode) the user switched
  restart = 0, // changes when the user asks to start over
  skipTimings,
  skipMode,
  children,
}) {
  const { t } = useTranslation();
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const playing = mode === "play" && !error && sources.length > 0;
  const external = mode === "external" || (mode === "play" && !playing && !checking);

  useEffect(() => setError(null), [progressKey, mode, restart]);

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [playing, progressKey]);

  const link = {
    type: media.type,
    id: media.id,
    title: media.titles[0],
    poster_path: media.poster_path,
    ...(media.type === "tv" && { season: media.season, episode: media.episode }),
  };
  const linkAndPlay = async (id) => {
    await linkVideo(id, link);
    setError(null);
    onMode?.("play");
  };

  const choose = async () => {
    if (!canRememberFiles) return inputRef.current?.click();
    try {
      const picked = await pickFiles({ multiple: false });
      if (picked?.ids?.[0]) await linkAndPlay(picked.ids[0]);
    } catch {
      setError("missing");
    }
  };
  const onInput = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    const res = await addFiles(files);
    if (res.ids[0]) await linkAndPlay(res.ids[0]);
    else if (files.length) setError("notVideo");
  };

  const own = sources.find((s) => s.kind === "own");
  const free = sources.find((s) => s.kind === "url");
  const start = () => {
    setError(null);
    onMode?.("play");
  };

  return (
    <div ref={wrapRef} className="player-stage">
      {playing && free && !own && (
        <p className="player-credit">
          <a href={free.page} target="_blank" rel="noreferrer">
            {t(`classics.licence.${licenceKey(free.film)}`)} · {free.label}
          </a>
        </p>
      )}
      {playing ? (
        <SourcePlayer
          // A file chosen while another copy plays takes over
          key={`${progressKey}_${restart}_${own?.video.id || ""}`}
          sources={sources}
          progressKey={progressKey}
          playerSettings={playerSettings}
          saveProgress={saveProgress}
          onMarkWatched={onMarkWatched}
          onStart={onStart}
          onEnded={onEnded}
          onExit={onClose}
          onUnplayable={setError}
          onChooseFile={choose}
          onWhere={onMode && (() => onMode("where"))}
          onExternal={onMode && (() => onMode("external"))}
          skipTimings={skipTimings}
          skipMode={skipMode}
          fromStart={restart > 0}
        >
          {children}
        </SourcePlayer>
      ) : external ? (
        <ExternalPlayer
          key={`${progressKey}_${restart}`}
          media={media}
          apiKey={apiKey}
          progressKey={progressKey}
          saveProgress={saveProgress}
          onMarkWatched={onMarkWatched}
          onStart={onStart}
          autoStart
          onClose={onClose}
        />
      ) : mode === "play" && checking ? (
        <div className="player-wrap" role="status"><div className="vp-center"><div className="spinner" /></div></div>
      ) : (
        <div className="watch-panel">
          <div className="watch-head">
            <h2>{t("watch.title")}</h2>
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t("common.close")}>
              <CloseIcon />
            </button>
          </div>
          {!checking && (
            <p className="watch-note">
              {t(
                sources.length
                  ? "watch.included"
                  : media.type === "tv"
                    ? "watch.notIncludedEpisode"
                    : "watch.notIncluded",
              )}
            </p>
          )}
          <div className="watch-options">
            <ExternalPlayer
              key={progressKey}
              media={media}
              apiKey={apiKey}
              progressKey={progressKey}
              saveProgress={saveProgress}
              onMarkWatched={onMarkWatched}
              onStart={onStart}
              onClose={onClose}
            />
            {sources.length > 0 && (
              <section className="watch-option">
                <h3>{t("watch.here.title")}</h3>
                <p className="watch-file">{own ? own.note : sources[0].label}</p>
                <div className="watch-buttons">
                  <button className="btn btn-primary" onClick={start}>
                    <PlayIcon /> {t("watch.own.play")}
                  </button>
                </div>
              </section>
            )}
            <section className="watch-option">
              <h3>{t("watch.own.title")}</h3>
              <p>{t("watch.own.text")}</p>
              <div className="watch-buttons">
                <button className={`btn ${sources.length ? "btn-secondary" : "btn-primary"}`} onClick={choose}>
                  <FolderIcon /> {t(own ? "watch.own.other" : "watch.own.choose")}
                </button>
              </div>
              {error && (
                <p className="watch-error" role="alert">
                  {t(`videos.errors.${error}`)}
                </p>
              )}
            </section>
            <Providers type={media.type} id={media.id} apiKey={apiKey} />
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept="video/*,.mkv,.srt,.vtt" multiple hidden onChange={onInput} />
    </div>
  );
}

function Providers({ type, id, apiKey }) {
  const { t, i18n } = useTranslation();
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

  const countryName =
    regions.find((r) => r.code === country)?.name ||
    new Intl.DisplayNames([i18n.language], { type: "region" }).of(country);
  const list = regions.some((r) => r.code === country)
    ? regions
    : [{ code: country, name: countryName }, ...regions];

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
      {offers?.groups && !offers.groups.length && (
        <p>{t("watch.where.none", { country: countryName })}</p>
      )}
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
