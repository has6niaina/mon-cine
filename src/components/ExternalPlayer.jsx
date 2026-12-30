import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tmdbFetch } from "../utils/api";
import { storage, STORAGE_KEYS } from "../utils/storage";
import { getSourceMenuPosition } from "../utils/playerMenu";
import { activeSkipSegment } from "../utils/skipSegments";
import { remoteSeekCommand, supportsRemoteSeek } from "../utils/remotePlayback";
import ExternalSourceOptions from "./ExternalSourceOptions";
import { CloseIcon, ExternalLinkIcon, SourceIcon, SkipBackIcon, SkipForwardIcon } from "./Icons";
import {
  DEFAULT_EXTERNAL_PLAYER,
  buildExternalPlayerUrl,
  getExternalPlayerForMedia,
  getAutomaticPlayerIds,
  isPlayerAvailable,
  needsImdb,
} from "../utils/externalPlayers";

/** Opens the player immediately, with source selection over the video. */
export default function ExternalPlayer({
  media, apiKey, progressKey, saveProgress, onMarkWatched, onStart, onClose,
  initialPlayer, localSources = [], onSelectLocal, onWhere, preferenceControl,
  onConfigureIntro, onConfigurePlayer, skipTimings, skipMode = "off", seekRequest, onSeekHandled, autoStart = true,
}) {
  const { t } = useTranslation();
  const [candidates] = useState(() => getAutomaticPlayerIds(media, initialPlayer || storage.get(STORAGE_KEYS.EXTERNAL_PLAYER)));
  const [selected, setSelected] = useState(() => {
    if (autoStart && candidates.length) return candidates[0];
    const saved = storage.get(STORAGE_KEYS.EXTERNAL_PLAYER);
    return isPlayerAvailable(getExternalPlayerForMedia(saved, media), media) ? saved : DEFAULT_EXTERNAL_PLAYER;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [open] = useState(autoStart);
  const [menuPosition, setMenuPosition] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [src, setSrc] = useState(null);
  const [error, setError] = useState(false);
  const [skipPrompt, setSkipPrompt] = useState(null);
  const skipSentRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const positionRef = useRef(null);
  const [position, setPosition] = useState(null);
  const holdProgressRef = useRef(false);
  const [progressNotice, setProgressNotice] = useState(false);
  const menuRef = useRef(null);
  const toggleRef = useRef(null);
  const frameRef = useRef(null);
  const startedRef = useRef(false);
  const resumedRef = useRef(false);
  const markedRef = useRef(false);
  const attemptedRef = useRef(new Set());
  const advanceRef = useRef(null);
  const callbacks = useRef(null);
  callbacks.current = { saveProgress, onMarkWatched, onStart, onSeekHandled, seekRequest };
  const player = getExternalPlayerForMedia(selected, media);

  const requestSeek = useCallback((request) => {
    const current = positionRef.current;
    const frame = frameRef.current?.contentWindow;
    if (!src || !current || !frame) return false;
    const command = remoteSeekCommand(player?.events, { ...current, ...request });
    if (!command) return false;
    frame.postMessage(command.message, new URL(src).origin);
    pendingSeekRef.current = { time: command.destination, until: Date.now() + 4000 };
    const next = { ...current, time: command.destination };
    positionRef.current = next;
    setPosition(next);
    return true;
  }, [src, player?.events]);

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
    const close = () => setMenuOpen(false);
    const main = document.querySelector(".main");
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    main?.addEventListener("scroll", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      main?.removeEventListener("scroll", close);
    };
  }, [menuOpen]);

  const { type, id, season, episode } = media;
  useEffect(() => {
    setSrc(null);
    setError(false);
    startedRef.current = false;
    resumedRef.current = false;
    markedRef.current = false;
    setSkipPrompt(null);
    skipSentRef.current = null;
    pendingSeekRef.current = null;
    positionRef.current = null;
    setPosition(null);
    holdProgressRef.current = false;
    setProgressNotice(false);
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
    if (!seekRequest || supportsRemoteSeek(player?.events)) return;
    holdProgressRef.current = true;
    setProgressNotice(true);
    onSeekHandled?.();
  }, [seekRequest, player?.events, onSeekHandled]);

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
        playing = message.type === "vidrift:progress" || message.type === "vidrift:unpaused" ||
          (message.type === "vidrift:state" && message.paused === false);
        ended = message.type === "vidrift:ended";
      } else return;
      if (playing) start();
      if (Number.isFinite(time) && time >= 0 && Number.isFinite(duration) && duration > 0) {
        if (pendingSeekRef.current) {
          const pending = pendingSeekRef.current;
          if (Math.abs(time - pending.time) > 3 && Date.now() < pending.until) return;
          pendingSeekRef.current = null;
        }
        const current = { time, duration };
        positionRef.current = current;
        setPosition(current);
        const request = callbacks.current.seekRequest;
        if (request) {
          holdProgressRef.current = request.percent === 100;
          if (requestSeek({ target: Math.min(duration - 0.1, duration * request.percent / 100) })) {
            callbacks.current.onSeekHandled?.();
          }
          return;
        }
        const part = skipMode === "off" ? null : activeSkipSegment(skipTimings, time, duration);
        if (part && skipMode === "auto" && playing && skipSentRef.current !== part) {
          skipSentRef.current = part;
          requestSeek({ target: Math.min(skipTimings[part].endTime, duration - 0.5) });
          setSkipPrompt(null);
          return;
        }
        if (!part) skipSentRef.current = null;
        setSkipPrompt(skipMode === "manual" ? part : null);
      }
      if (Number.isFinite(time) && time >= 0 && Number.isFinite(duration) && duration > 0) {
        storage.set("duration_" + progressKey, Math.floor(duration));
        if (holdProgressRef.current) return;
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
  }, [src, player?.events, progressKey, type, id, season, episode, autoStart, skipTimings, skipMode, requestSeek]);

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
      frameRef.current?.contentWindow?.postMessage({ type: "vidrift:get-state" }, new URL(src).origin);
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
    <div className="player-wrap external-player-stage">
      <div className="player-overlay-group" ref={menuRef}>
        <button
          type="button"
          className="player-overlay-btn player-source-trigger"
          ref={toggleRef}
          title={t("player.changeSource")}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => {
            const rect = toggleRef.current.getBoundingClientRect();
            setMenuPosition(getSourceMenuPosition(rect, window.innerWidth, window.innerHeight));
            setMenuOpen(!menuOpen);
          }}
        >
          <SourceIcon /> {player?.name || t("watch.external.title")}
        </button>
        {preferenceControl}
        {menuOpen && (
          <div className="source-dropdown source-dropdown--fixed" style={menuPosition} role="menu">
            {localSources.map((source) => (
              <button
                type="button"
                key={source.id}
                className="source-dropdown__item"
                role="menuitemradio"
                aria-checked={false}
                onClick={() => {
                  setMenuOpen(false);
                  onSelectLocal?.(source.id);
                }}
              >
                {source.kind === "own" ? t("watch.own.title") : source.label}
              </button>
            ))}
            {localSources.length > 0 && <div className="source-dropdown__sep" />}
            <ExternalSourceOptions media={media} selected={selected} onSelect={choose} onConfigure={(playerId) => {
              setMenuOpen(false);
              onConfigurePlayer?.(playerId);
            }} />
            {src && (
              <>
                <div className="source-dropdown__sep" />
                <button type="button" className="source-dropdown__item" role="menuitem" onClick={() => {
                  setMenuOpen(false);
                  advanceRef.current();
                }}>
                  {t("watch.external.next")}
                </button>
                <a className="source-dropdown__item" role="menuitem" href={src} target="_blank" rel="noreferrer" onClick={() => setMenuOpen(false)}>
                  <ExternalLinkIcon /> {t("watch.external.newTab")}
                </a>
              </>
            )}
            {onWhere && (
              <>
                <div className="source-dropdown__sep" />
                <button type="button" className="source-dropdown__item" role="menuitem" onClick={() => {
                  setMenuOpen(false);
                  onWhere();
                }}>
                  <ExternalLinkIcon /> {t("watch.where.title")}
                </button>
              </>
            )}
            {onConfigureIntro && (
              <button type="button" className="source-dropdown__item" role="menuitem" onClick={() => {
                setMenuOpen(false);
                onConfigureIntro();
              }}>
                {t("watch.intro.title")}
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="player-overlay-btn external-player-exit" onClick={onClose} aria-label={t("common.close")}>
        <CloseIcon />
      </button>
      {src && (
        <iframe
          key={src}
          ref={frameRef}
          src={src}
          title={player?.name}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          onLoad={onFrameLoad}
        />
      )}
      {!src && !error && <div className="vp-center" role="status"><div className="spinner" /></div>}
      {src && position && supportsRemoteSeek(player?.events) && (
        <div className="external-seek-controls" role="group" aria-label={t("player.position")}>
          {[-10, 10].map((delta) => {
            const label = t(delta < 0 ? "player.back10" : "player.forward10");
            const Icon = delta < 0 ? SkipBackIcon : SkipForwardIcon;
            return <button key={delta} type="button" className="vp-btn" title={label} aria-label={label} onClick={() => {
              holdProgressRef.current = false;
              setProgressNotice(false);
              requestSeek({ delta });
            }}><Icon /></button>;
          })}
        </div>
      )}
      {skipPrompt && src && skipTimings?.[skipPrompt] && (
        <button className="vp-skip" onClick={() => {
          if (requestSeek({ target: skipTimings[skipPrompt].endTime })) setSkipPrompt(null);
        }}>
          {t(skipPrompt === "intro" ? "player.skipIntro" : "player.skipOutro")}
        </button>
      )}
      {progressNotice && <p className="external-progress-notice" role="status">{t("watch.progressSaved")}</p>}
      {error && (
        <div className="vp-center external-player-message" role="alert">
          <p>{t("watch.external.error")}</p>
          <button type="button" className="btn btn-primary" onClick={() => {
            attemptedRef.current.clear();
            setSelected(candidates[0] || DEFAULT_EXTERNAL_PLAYER);
            setAttempt((n) => n + 1);
          }}>
            {t("watch.external.retry")}
          </button>
        </div>
      )}
    </div>
  );
}
