import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchWatchProviders, fetchWatchRegions, imgUrl } from "../utils/api";
import { addFiles, canRememberFiles, linkVideo, pickFiles } from "../utils/localVideos";
import { getWatchCountry, storage, STORAGE_KEYS } from "../utils/storage";
import { licenceKey } from "../utils/freeFilms";
import { seasonIntroKey } from "../utils/skipSegments";
import SourcePlayer from "./SourcePlayer";
import IntroEditor from "./IntroEditor";
import { CloseIcon, ExternalLinkIcon, FolderIcon, PlayIcon } from "./Icons";

/**
 * Plays a title immediately and keeps source selection over the player. When
 * nothing can play it here: the ways to watch it, with the user's own file or
 * the legal services of their country.
 */
export default function WatchPanel({
  media, sources, checking, apiKey, playerSettings, progressKey, saveProgress,
  onMarkWatched, onStart, onEnded, onClose, mode = "play", onMode,
  restart = 0, skipTimings, malId, skipMode, seekRequest, onSeekHandled, children,
}) {
  const { t } = useTranslation();
  const [error, setError] = useState(null);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [introEditorOpen, setIntroEditorOpen] = useState(false);
  const [segments, setSegments] = useState(() => storage.get(STORAGE_KEYS.INTRO_SEGMENTS) || {});
  const [skipOverride, setSkipOverride] = useState(null);
  const [foundTimings, setFoundTimings] = useState(null);
  const effectiveSkipMode = skipOverride || skipMode || storage.get(STORAGE_KEYS.INTRO_SKIP_MODE) || "manual";
  const customIntro = segments[progressKey] || segments[seasonIntroKey(media)];
  const timings = customIntro ? { ...skipTimings, intro: customIntro } : skipTimings;
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const playing = mode === "play" && !error && sources.length > 0;
  const checkingSources = mode === "play" && !playing && !error && checking;
  const own = sources.find((s) => s.kind === "own");
  const free = sources.find((s) => s.kind === "url");

  useEffect(() => {
    setError(null);
    setProvidersOpen(false);
    setIntroEditorOpen(false);
  }, [progressKey, mode, restart]);

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [playing, progressKey]);

  useEffect(() => {
    if (!providersOpen && !introEditorOpen) return;
    const close = (event) => {
      if (event.key === "Escape") {
        setProvidersOpen(false);
        setIntroEditorOpen(false);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [providersOpen, introEditorOpen]);

  const linkAndPlay = async (id) => {
    await linkVideo(id, {
      type: media.type,
      id: media.id,
      title: media.titles[0],
      poster_path: media.poster_path,
      ...(media.type === "tv" && { season: media.season, episode: media.episode }),
    });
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
  const onInput = async (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    const result = await addFiles(files);
    if (result.ids[0]) await linkAndPlay(result.ids[0]);
    else if (files.length) setError("notVideo");
  };
  const showProviders = () => setProvidersOpen(true);
  const showIntroEditor = () => setIntroEditorOpen(true);
  const saveIntro = (key, segment, clearKey) => {
    const next = { ...segments };
    if (segment) next[key] = segment;
    else delete next[key];
    if (clearKey && clearKey !== key) delete next[clearKey];
    setSegments(next);
    storage.set(STORAGE_KEYS.INTRO_SEGMENTS, next);
    if (segment && effectiveSkipMode === "off") {
      storage.set(STORAGE_KEYS.INTRO_SKIP_MODE, "manual");
      setSkipOverride("manual");
    }
    setIntroEditorOpen(false);
  };

  return (
    <div ref={wrapRef} className="player-stage">
      {playing && free && !own && (
        <p className="player-credit">
          <a href={free.page} target="_blank" rel="noreferrer">
            {t("classics.licence." + licenceKey(free.film))} · {free.label}
          </a>
        </p>
      )}
      {playing ? (
        <SourcePlayer
          // A file chosen while another copy plays takes over
          key={[progressKey, restart, own?.video.id || ""].join("_")}
          sources={sources}
          media={media}
          progressKey={progressKey}
          playerSettings={playerSettings}
          saveProgress={saveProgress}
          onMarkWatched={onMarkWatched}
          onStart={onStart}
          onEnded={onEnded}
          onExit={onClose}
          onUnplayable={(code) => setError(own ? code : "site")}
          onWhere={showProviders}
          onConfigureIntro={showIntroEditor}
          malId={malId}
          customIntro={customIntro}
          onTimings={setFoundTimings}
          skipMode={effectiveSkipMode}
          seekRequest={seekRequest}
          onSeekHandled={onSeekHandled}
          fromStart={restart > 0}
        >
          {children}
        </SourcePlayer>
      ) : checkingSources ? (
        <div className="player-wrap" role="status">
          <div className="vp-center"><div className="spinner" /></div>
        </div>
      ) : (
        <div className="watch-panel">
          <div className="watch-head">
            <h2>{t("watch.title")}</h2>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t("common.close")}>
              <CloseIcon />
            </button>
          </div>
          <p className={error === "site" ? "watch-note watch-error" : "watch-note"} role={error === "site" ? "alert" : undefined}>
            {t(
              error === "site"
                ? "player.cannotLoad"
                : sources.length
                  ? "watch.included"
                  : media.type === "tv"
                    ? "watch.notIncludedEpisode"
                    : "watch.notIncluded",
            )}
          </p>
          <div className="watch-options">
            {sources.length > 0 && (
              <section className="watch-option">
                <h3>{t("watch.here.title")}</h3>
                <p className="watch-file">{own ? own.note : sources[0].label}</p>
                <div className="watch-buttons">
                  <button type="button" className="btn btn-primary" onClick={() => { setError(null); onMode?.("play"); }}>
                    <PlayIcon /> {t("watch.own.play")}
                  </button>
                </div>
              </section>
            )}
            <section className="watch-option">
              <h3>{t("watch.own.title")}</h3>
              <p>{t("watch.own.text")}</p>
              <div className="watch-buttons">
                <button type="button" className={`btn ${sources.length ? "btn-secondary" : "btn-primary"}`} onClick={choose}>
                  <FolderIcon /> {t(own ? "watch.own.other" : "watch.own.choose")}
                </button>
              </div>
              {error && error !== "site" && <p className="watch-error" role="alert">{t(`videos.errors.${error}`)}</p>}
            </section>
            <Providers type={media.type} id={media.id} apiKey={apiKey} />
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept="video/*,.mkv,.srt,.vtt" multiple hidden onChange={onInput} />
      {providersOpen && (
        <div className="modal-overlay watch-providers-overlay" onClick={() => setProvidersOpen(false)}>
          <div className="watch-providers-dialog" role="dialog" aria-modal="true" aria-label={t("watch.where.title")} onClick={(event) => event.stopPropagation()}>
            <button type="button" className="btn btn-ghost btn-icon watch-providers-close" onClick={() => setProvidersOpen(false)} aria-label={t("common.close")} autoFocus>
              <CloseIcon />
            </button>
            <Providers type={media.type} id={media.id} apiKey={apiKey} />
          </div>
        </div>
      )}
      {introEditorOpen && (
        <IntroEditor media={media} progressKey={progressKey} segments={segments} automatic={foundTimings || skipTimings}
          onSave={saveIntro} onClose={() => setIntroEditorOpen(false)} />
      )}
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
