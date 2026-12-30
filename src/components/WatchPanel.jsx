import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchWatchProviders, fetchWatchRegions, imgUrl } from "../utils/api";
import { getWatchCountry, storage, STORAGE_KEYS } from "../utils/storage";
import { licenceKey } from "../utils/freeFilms";
import { getPlaybackSources } from "../utils/directPlayback";
import { seasonIntroKey } from "../utils/skipSegments";
import { getExternalPlayer, getExternalPlayerForMedia } from "../utils/externalPlayers";
import { saveManualPlayerUrl } from "../utils/manualPlayers";
import SourcePlayer from "./SourcePlayer";
import ExternalPlayer from "./ExternalPlayer";
import DirectPlaybackOption from "./DirectPlaybackOption";
import IntroEditor from "./IntroEditor";
import ManualPlayerEditor from "./ManualPlayerEditor";
import { CloseIcon, ExternalLinkIcon } from "./Icons";

/** Plays a title immediately and keeps source selection over the player. */
export default function WatchPanel({
  media, sources, checking, apiKey, playerSettings, progressKey, saveProgress,
  onMarkWatched, onStart, onEnded, onClose, mode = "play", onMode,
  restart = 0, skipTimings, malId, skipMode, seekRequest, onSeekHandled, children,
}) {
  const { t } = useTranslation();
  const [error, setError] = useState(null);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [externalChoice, setExternalChoice] = useState(null);
  const [localChoice, setLocalChoice] = useState(null);
  const [directOnly, setDirectOnly] = useState(() => storage.get(STORAGE_KEYS.DIRECT_PLAYBACK) === true);
  const [introEditorOpen, setIntroEditorOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [manualVersion, setManualVersion] = useState(0);
  const [segments, setSegments] = useState(() => storage.get(STORAGE_KEYS.INTRO_SEGMENTS) || {});
  const [skipOverride, setSkipOverride] = useState(null);
  const [foundTimings, setFoundTimings] = useState(null);
  const effectiveSkipMode = skipOverride || skipMode || storage.get(STORAGE_KEYS.INTRO_SKIP_MODE) || "manual";
  const customIntro = segments[progressKey] || segments[seasonIntroKey(media)];
  const timings = customIntro ? { ...skipTimings, intro: customIntro } : skipTimings;
  const wrapRef = useRef(null);
  const availableSources = getPlaybackSources(sources, directOnly);
  const playing = (mode === "play" || directOnly) && !error && availableSources.length > 0;
  const checkingSources = mode === "play" && !playing && !error && checking;
  const own = availableSources.find((s) => s.kind === "own");
  const free = availableSources.find((s) => s.kind === "url");
  const selectedExternal = externalChoice?.key === progressKey ? externalChoice.id : null;
  const selectedLocal = localChoice?.key === progressKey ? localChoice.id : null;

  useEffect(() => {
    setError(null);
    setProvidersOpen(false);
    setIntroEditorOpen(false);
    setEditingPlayer(null);
  }, [progressKey, mode, restart]);

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [playing, progressKey]);

  useEffect(() => {
    if (!providersOpen && !introEditorOpen && !editingPlayer) return;
    const close = (event) => {
      if (event.key === "Escape") {
        setProvidersOpen(false);
        setIntroEditorOpen(false);
        setEditingPlayer(null);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [providersOpen, introEditorOpen, editingPlayer]);

  const selectExternal = (player) => {
    storage.set(STORAGE_KEYS.EXTERNAL_PLAYER, player.id);
    setExternalChoice({ key: progressKey, id: player.id });
    setError(null);
    onMode?.("external");
  };
  const selectLocal = (id) => {
    setLocalChoice({ key: progressKey, id });
    setError(null);
    onMode?.("play");
  };
  const showProviders = () => setProvidersOpen(true);
  const showIntroEditor = () => setIntroEditorOpen(true);
  const savePlayer = (url) => {
    if (!saveManualPlayerUrl(editingPlayer, media, url)) return;
    setManualVersion((version) => version + 1);
    if (url) selectExternal(getExternalPlayerForMedia(editingPlayer, media));
    else if (selectedExternal === editingPlayer) {
      setExternalChoice(null);
      onMode?.("play");
    }
    setEditingPlayer(null);
  };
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
  const toggleDirect = () => {
    const next = !directOnly;
    storage.set(STORAGE_KEYS.DIRECT_PLAYBACK, next);
    setDirectOnly(next);
    setError(null);
    setLocalChoice(null);
    onMode?.("play");
  };
  const preferenceControl = <DirectPlaybackOption enabled={directOnly} onToggle={toggleDirect} />;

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
          key={[progressKey, restart, selectedLocal || "", own?.video.id || ""].join("_")}
          sources={availableSources}
          initialSourceId={selectedLocal}
          media={media}
          progressKey={progressKey}
          playerSettings={playerSettings}
          saveProgress={saveProgress}
          onMarkWatched={onMarkWatched}
          onStart={onStart}
          onEnded={onEnded}
          onExit={onClose}
          onUnplayable={setError}
          onSelectExternal={directOnly ? undefined : selectExternal}
          preferenceControl={preferenceControl}
          onWhere={showProviders}
          onConfigureIntro={showIntroEditor}
          onConfigurePlayer={setEditingPlayer}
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
          <div className="player-overlay-group">{preferenceControl}</div>
          <div className="vp-center"><div className="spinner" /></div>
        </div>
      ) : directOnly ? (
        <div className="player-wrap">
          <div className="player-overlay-group">{preferenceControl}</div>
          <button type="button" className="player-overlay-btn external-player-exit" onClick={onClose} aria-label={t("common.close")}>
            <CloseIcon />
          </button>
          <div className="vp-center direct-playback-empty" role="status">
            <p>{t("watch.direct.unavailable")}</p>
            <button type="button" className="btn btn-secondary" onClick={showProviders}>{t("watch.where.title")}</button>
          </div>
        </div>
      ) : (
        <ExternalPlayer
          key={[progressKey, restart, selectedExternal || "", manualVersion].join("_")}
          media={media}
          apiKey={apiKey}
          progressKey={progressKey}
          saveProgress={saveProgress}
          onMarkWatched={onMarkWatched}
          onStart={onStart}
          initialPlayer={selectedExternal}
          localSources={sources}
          onSelectLocal={selectLocal}
          onWhere={showProviders}
          onConfigureIntro={showIntroEditor}
          onConfigurePlayer={setEditingPlayer}
          skipTimings={timings}
          skipMode={effectiveSkipMode}
          seekRequest={seekRequest}
          onSeekHandled={onSeekHandled}
          onClose={onClose}
          preferenceControl={preferenceControl}
        />
      )}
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
      {editingPlayer && (
        <ManualPlayerEditor playerId={editingPlayer} name={getExternalPlayer(editingPlayer)?.name}
          media={media} onSave={savePlayer} onClose={() => setEditingPlayer(null)} />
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
