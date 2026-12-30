import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchWatchProviders, fetchWatchRegions, imgUrl } from "../utils/api";
import { getWatchCountry, storage, STORAGE_KEYS } from "../utils/storage";
import { licenceKey } from "../utils/freeFilms";
import SourcePlayer from "./SourcePlayer";
import ExternalPlayer from "./ExternalPlayer";
import { CloseIcon, ExternalLinkIcon } from "./Icons";

/** Plays a title immediately and keeps source selection over the player. */
export default function WatchPanel({
  media, sources, checking, apiKey, playerSettings, progressKey, saveProgress,
  onMarkWatched, onStart, onEnded, onClose, mode = "play", onMode,
  restart = 0, skipTimings, skipMode, children,
}) {
  const { t } = useTranslation();
  const [error, setError] = useState(null);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [externalChoice, setExternalChoice] = useState(null);
  const [localChoice, setLocalChoice] = useState(null);
  const wrapRef = useRef(null);
  const playing = mode === "play" && !error && sources.length > 0;
  const checkingSources = mode === "play" && !playing && !error && checking;
  const own = sources.find((s) => s.kind === "own");
  const free = sources.find((s) => s.kind === "url");
  const selectedExternal = externalChoice?.key === progressKey ? externalChoice.id : null;
  const selectedLocal = localChoice?.key === progressKey ? localChoice.id : null;

  useEffect(() => {
    setError(null);
    setProvidersOpen(false);
  }, [progressKey, mode, restart]);

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [playing, progressKey]);

  useEffect(() => {
    if (!providersOpen) return;
    const close = (event) => {
      if (event.key === "Escape") setProvidersOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [providersOpen]);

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
          sources={sources}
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
          onSelectExternal={selectExternal}
          onWhere={showProviders}
          skipTimings={skipTimings}
          skipMode={skipMode}
          fromStart={restart > 0}
        >
          {children}
        </SourcePlayer>
      ) : checkingSources ? (
        <div className="player-wrap" role="status"><div className="vp-center"><div className="spinner" /></div></div>
      ) : (
        <ExternalPlayer
          key={[progressKey, restart, selectedExternal || ""].join("_")}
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
          onClose={onClose}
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
