import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tmdbFetch } from "../utils/api";
import { storage, STORAGE_KEYS } from "../utils/storage";
import {
  DEFAULT_EXTERNAL_PLAYER,
  EXTERNAL_PLAYERS,
  buildExternalPlayerUrl,
  getExternalPlayer,
  getAutomaticPlayerIds,
  isPlayerAvailable,
  needsImdb,
} from "../utils/externalPlayers";

const FLAGS = { de: "🇩🇪", fr: "🇫🇷", ru: "🇷🇺" };

function ProviderBadge({ badge, unavailable, t }) {
  if (unavailable) return <span className="external-badge">{t("watch.external.configure")}</span>;
  if (!badge) return null;
  if (FLAGS[badge]) return <span className="external-flag" aria-hidden="true">{FLAGS[badge]}</span>;
  if (badge === "anime") return <span className="external-anime">ANIME</span>;
  return <span className="external-badge">{badge === "multiAnime" ? "Multi Lang, Anime ✓" : "Multi Lang"}</span>;
}

/** Opens immediately when Watch is pressed, with a manual source picker as a fallback. */
export default function ExternalPlayer({
  media, apiKey, progressKey, saveProgress, onMarkWatched, onStart, onClose, autoStart = false,
}) {
  const { t } = useTranslation();
  const [candidates] = useState(() => getAutomaticPlayerIds(media, storage.get(STORAGE_KEYS.EXTERNAL_PLAYER)));
  const [selected, setSelected] = useState(() => {
    if (autoStart && candidates.length) return candidates[0];
    const saved = storage.get(STORAGE_KEYS.EXTERNAL_PLAYER);
    return isPlayerAvailable(getExternalPlayer(saved), media) ? saved : DEFAULT_EXTERNAL_PLAYER;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [open, setOpen] = useState(autoStart);
  const [attempt, setAttempt] = useState(0);
  const [src, setSrc] = useState(null);
  const [error, setError] = useState(false);
  const menuRef = useRef(null);
  const toggleRef = useRef(null);
  const frameRef = useRef(null);
  const startedRef = useRef(false);
  const resumedRef = useRef(false);
  const markedRef = useRef(false);
  const attemptedRef = useRef(new Set());
  const advanceRef = useRef(null);
  const callbacks = useRef(null);
  callbacks.current = { saveProgress, onMarkWatched, onStart };
  const player = getExternalPlayer(selected);

  advanceRef.current = () => {
    attemptedRef.current.add(selected);
    const next = candidates.find((id) => !attemptedRef.current.has(id));
    setSrc(null);
    if (next) {
      setSelected(next);
    } else {
      setError(true);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const key = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [menuOpen]);

  const { type, id, season, episode } = media;
  useEffect(() => {
    setSrc(null);
    setError(false);
    startedRef.current = false;
    resumedRef.current = false;
    markedRef.current = false;
    if (!open) return;
    attemptedRef.current.add(selected);
    let cancelled = false;
    const resolve = async () => {
      try {
        let imdbId = null;
        if (needsImdb(player, type)) {
          const ids = await tmdbFetch(`/${type}/${id}/external_ids`, apiKey);
          imdbId = ids.imdb_id;
        }
        let url = buildExternalPlayerUrl(player, { type, id, season, episode }, imdbId);
        if (url && autoStart && ["vidrift", "vidlove", "vidsrc"].includes(selected)) {
          const embed = new URL(url);
          embed.searchParams.set("autoplay", selected === "vidlove" ? "true" : "1");
          url = embed.toString();
        }
        if (!cancelled) {
          if (url) setSrc(url);
          else if (autoStart) advanceRef.current();
          else setError(true);
        }
      } catch {
        if (!cancelled) {
          if (autoStart) advanceRef.current();
          else setError(true);
        }
      }
    };
    resolve();
    return () => { cancelled = true; };
  }, [open, selected, type, id, season, episode, apiKey, autoStart, attempt]);

  useEffect(() => {
    if (!src || !player?.events) return;
    const origin = new URL(src).origin;
    const start = () => {
      if (!startedRef.current) {
        startedRef.current = true;
        callbacks.current.onStart?.();
      }
    };
    const receive = (event) => {
      if (event.origin !== origin || event.source !== frameRef.current?.contentWindow) return;
      const message = event.data;
      if (!message || typeof message !== "object") return;
      let time, duration, ended, playing;
      if (player.events === "vidlove" && message.type === "PLAYER_EVENT") {
        const data = message.data || {};
        if (data.tmdbId != null && String(data.tmdbId) !== String(id)) return;
        if (type === "tv" && data.season != null && Number(data.season) !== Number(season)) return;
        if (type === "tv" && data.episode != null && Number(data.episode) !== Number(episode)) return;
        ({ currentTime: time, duration } = data);
        ended = data.event === "ended";
        playing = data.event === "play" || data.event === "timeupdate";
        if (playing && !resumedRef.current) {
          resumedRef.current = true;
          const saved = storage.get("dlTime_" + progressKey) || 0;
          if (saved > 5 && Number.isFinite(duration) && saved < duration * 0.95 &&
              (!Number.isFinite(time) || Math.abs(saved - time) > 5)) {
            frameRef.current?.contentWindow?.postMessage({ type: "SET_TIME", time: saved }, origin);
          }
        }
      } else if (player.events === "vidsrc" && message.type === "PLAYER_EVENT") {
        const data = message.data || {};
        const info = data.player_info || {};
        if (info.tmdb != null && String(info.tmdb) !== String(id)) return;
        if (type === "tv" && info.season != null && Number(info.season) !== Number(season)) return;
        if (type === "tv" && info.episode != null && Number(info.episode) !== Number(episode)) return;
        time = data.player_progress;
        duration = data.player_duration;
        playing = data.player_status === "playing";
        ended = data.player_status === "completed";
      } else if (player.events === "vidrift") {
        if (message.tmdbId != null && String(message.tmdbId) !== String(id)) return;
        if (type === "tv" && message.season != null && Number(message.season) !== Number(season)) return;
        if (type === "tv" && message.episode != null && Number(message.episode) !== Number(episode)) return;
        if (autoStart && (message.type === "vidrift:wont-play" || message.type === "vidrift:unreleased")) {
          advanceRef.current();
          return;
        }
        ({ currentTime: time, duration } = message);
        playing = message.type === "vidrift:progress" || message.type === "vidrift:unpaused";
        ended = message.type === "vidrift:ended";
      } else return;
      if (playing) start();
      if (Number.isFinite(time) && time >= 0 && Number.isFinite(duration) && duration > 0) {
        callbacks.current.saveProgress?.(progressKey, Math.min(100, Math.floor(time / duration * 100)));
        storage.set("dlTime_" + progressKey, Math.floor(time));
        const threshold = storage.get(STORAGE_KEYS.WATCHED_THRESHOLD) ?? 20;
        if (duration > threshold * 2 && duration - time <= threshold && !markedRef.current) {
          markedRef.current = true;
          callbacks.current.onMarkWatched?.(progressKey);
        }
      }
      if (ended && !markedRef.current) {
        markedRef.current = true;
        callbacks.current.saveProgress?.(progressKey, 100);
        callbacks.current.onMarkWatched?.(progressKey);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [src, player?.events, progressKey, type, id, season, episode, autoStart]);

  // A stalled tracked player can be skipped if it never reports playback.
  // Untracked embeds cannot reliably report whether the video is playing.
  useEffect(() => {
    if (!autoStart || !src || !["vidrift", "vidlove"].includes(player?.events)) return;
    const timer = window.setTimeout(() => {
      if (!startedRef.current) advanceRef.current();
    }, 25000);
    return () => window.clearTimeout(timer);
  }, [autoStart, src, player?.events]);

  const choose = (provider) => {
    setMenuOpen(false);
    toggleRef.current?.focus();
    if (provider.id === selected) return;
    attemptedRef.current = new Set([provider.id]);
    setSrc(null);
    setSelected(provider.id);
    storage.set(STORAGE_KEYS.EXTERNAL_PLAYER, provider.id);
  };

  const onFrameLoad = () => {
    if (player?.events === "vidrift") {
      const saved = storage.get("dlTime_" + progressKey) || 0;
      if (saved > 5) {
        frameRef.current?.contentWindow?.postMessage(
          { type: "vidrift:resume", currentTime: saved }, new URL(src).origin
        );
      }
    } else if (!player?.events && !startedRef.current) {
      // These providers do not expose playback events. Record the opening.
      startedRef.current = true;
      callbacks.current.onStart?.();
    }
  };

  return (
    <section className="external-player-section">
      <div className="external-player-heading">
        <h3>{t("watch.external.title")}</h3>
        {autoStart && <button type="button" className="btn btn-ghost" onClick={onClose}>{t("common.close")}</button>}
      </div>
      {!autoStart && <p>{t("watch.external.description")}</p>}
      <div className="external-picker" ref={menuRef}>
        <button
          type="button"
          className="external-toggle"
          ref={toggleRef}
          aria-expanded={menuOpen}
          aria-controls="external-player-list"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span>{player?.name}</span><span aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
        </button>
        {menuOpen && (
          <div className="external-list" id="external-player-list" role="group" aria-label={t("watch.external.choose")}>
            {EXTERNAL_PLAYERS.map((entry) => {
              const option = getExternalPlayer(entry.id);
              const unavailable = !isPlayerAvailable(option, media);
              return (
                <button
                  type="button"
                  key={entry.id}
                  className={`external-option${selected === entry.id ? " is-selected" : ""}`}
                  aria-pressed={selected === entry.id}
                  disabled={unavailable}
                  onClick={() => choose(option)}
                >
                  <span className="external-option-name">
                    {selected === entry.id && <span className="external-check" aria-hidden="true">✓</span>}
                    {entry.name}
                  </span>
                  <ProviderBadge badge={entry.badge} unavailable={unavailable} t={t} />
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="external-actions">
        {!autoStart && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen(!open)}>
            {open ? t("watch.external.close") : t("watch.external.open")}
          </button>
        )}
        {autoStart && !error && (
          <button type="button" className="btn btn-secondary" onClick={() => advanceRef.current()}>
            {t("watch.external.next")}
          </button>
        )}
        {autoStart && error && (
          <button type="button" className="btn btn-primary" onClick={() => {
            attemptedRef.current.clear();
            setSelected(candidates[0] || DEFAULT_EXTERNAL_PLAYER);
            setAttempt((n) => n + 1);
          }}>
            {t("watch.external.retry")}
          </button>
        )}
        {src && (
          <a className="btn btn-secondary" href={src} target="_blank" rel="noreferrer">
            {t("watch.external.newTab")}
          </a>
        )}
      </div>
      {open && error && <p role="alert">{t("watch.external.error")}</p>}
      {open && !error && !src && <p role="status">{t("watch.external.loading")}</p>}
      {open && src && (
        <>
          <div className="external-frame">
            <iframe
              key={src}
              ref={frameRef}
              src={src}
              title={player?.name}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              onLoad={onFrameLoad}
            />
          </div>
          {!player?.events && <small>{t("watch.external.noTracking")}</small>}
        </>
      )}
    </section>
  );
}
