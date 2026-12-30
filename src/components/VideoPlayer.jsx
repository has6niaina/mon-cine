import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BTN, useGamepadLoop } from "../utils/gamepad";
import { setPlayerGamepadActive } from "../utils/gamepadPlayerState";
import { formatTime, storage, STORAGE_KEYS } from "../utils/storage";
import { turnOnEnglishAudio } from "../utils/language";
import { loadSubtitle } from "../utils/subtitles";
import { activeSkipSegment } from "../utils/skipSegments";
import {
  CloseIcon,
  FullscreenIcon,
  PauseIcon,
  PlayIcon,
  PopOutIcon,
  Rewind10Icon,
  Forward10Icon,
  SubtitlesIcon,
  VolumeIcon,
} from "./Icons";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SAVE_EVERY = 5000;

/**
 * Player for the user's own files and public-domain films.
 * Remembers the position under `progressKey`, marks the title as watched near
 * the end, and takes over the controller while it is open.
 */
export default function VideoPlayer({
  src,
  subtitles = [], // File[], or [{ url, lang }]
  needsSubtitles, // the film cannot be followed without them: shown from the start
  notice, // a sentence about this video, shown for a while
  progressKey,
  playerSettings,
  saveProgress,
  onMarkWatched,
  onEnded,
  onExit,
  onError,
  onDuration, // the length of the video, once known
  skipTimings, // { intro?, outro? }
  skipMode = "off",
  seekRequest,
  onSeekHandled,
  online, // the video comes from a site, not from a file of the user
  fromStart, // ignore the saved position
  overlay, // buttons in the top left corner
  children, // drawn over the video ("up next")
}) {
  const { t } = useTranslation();
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const subInputRef = useRef(null);
  const markedRef = useRef(false);
  const manualCompleteRef = useRef(false);
  const hideTimer = useRef(null);

  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);
  const [controls, setControls] = useState(true);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);
  const [flash, setFlash] = useState(null); // short message after a key press
  const [turn, setTurn] = useState(null); // last ±10 s, to animate its button
  const [tracks, setTracks] = useState([]); // [{ url, label, lang }]
  const [activeTrack, setActiveTrack] = useState(-1);
  const [subMenu, setSubMenu] = useState(false);
  const [skipPrompt, setSkipPrompt] = useState(null);
  const [noticeClosed, setNoticeClosed] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNoticeClosed(true), 15000);
    return () => clearTimeout(id);
  }, [notice]);

  const accent = playerSettings?.accentColor || "#ffffff";
  const wantedLang = playerSettings?.subtitleLang || null;

  // Latest callbacks, so that timers and listeners never go stale
  const cb = useRef({});
  cb.current = { saveProgress, onMarkWatched, onEnded, onExit, onError, onDuration };

  // ── Position ───────────────────────────────────────────────────────────────
  const save = useCallback(() => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || !v.duration || !v.currentTime) return;
    if (manualCompleteRef.current) {
      cb.current.saveProgress?.(progressKey, 100);
      storage.set("dlTime_" + progressKey, Math.floor(v.duration));
      return;
    }
    const pct = Math.floor((v.currentTime / v.duration) * 100);
    cb.current.saveProgress?.(progressKey, Math.min(100, pct));
    storage.set("dlTime_" + progressKey, Math.floor(v.currentTime));
  }, [progressKey]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(save, SAVE_EVERY);
    return () => {
      clearInterval(id);
      save();
    };
  }, [paused, save]);

  useEffect(() => {
    markedRef.current = false;
    setFailed(false);
    setWaiting(true);
    setSkipPrompt(null);
    setTime(0);
    setDuration(0);
    wrapRef.current?.focus({ preventScroll: true });
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [src, save]);

  const handleLoaded = () => {
    const v = videoRef.current;
    setDuration(v.duration);
    cb.current.onDuration?.(v.duration);
    if (Number.isFinite(v.duration)) storage.set("duration_" + progressKey, Math.floor(v.duration));
    v.playbackRate = speed;
    turnOnEnglishAudio(v);
    const start = fromStart ? 0 : storage.get("dlTime_" + progressKey) || 0;
    // Close to the end means "watch again", not "resume"
    if (start > 5 && start < v.duration * 0.95) v.currentTime = start;
  };

  useEffect(() => {
    const v = videoRef.current;
    if (!seekRequest || !v || !Number.isFinite(duration) || duration <= 0) return;
    manualCompleteRef.current = seekRequest.percent === 100;
    markedRef.current = manualCompleteRef.current;
    if (manualCompleteRef.current) {
      v.pause();
    }
    v.currentTime = Math.max(0, Math.min(duration - 0.1, duration * seekRequest.percent / 100));
    onSeekHandled?.();
  }, [seekRequest, duration, onSeekHandled]);

  const handleTime = () => {
    const v = videoRef.current;
    if (!v) return;
    const now = v.currentTime;
    setTime(now);

    const threshold = storage.get(STORAGE_KEYS.WATCHED_THRESHOLD) ?? 20;
    if (!markedRef.current && v.duration > threshold * 2 && v.duration - now <= threshold) {
      markedRef.current = true;
      cb.current.onMarkWatched?.(progressKey);
    }

    const part = skipMode === "off" ? null : activeSkipSegment(skipTimings, now, v.duration);
    if (part && skipMode === "auto" && !v.paused) {
      v.currentTime = Math.min(skipTimings[part].endTime, v.duration - 0.5);
    } else setSkipPrompt(part || null);
  };

  const handleEnded = () => {
    save();
    // Very short videos never cross the threshold above
    if (!markedRef.current) {
      markedRef.current = true;
      cb.current.onMarkWatched?.(progressKey);
    }
    cb.current.onEnded?.();
  };

  // ── Commands (buttons, keyboard and controller share these) ────────────────
  const say = useCallback((text) => setFlash({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(id);
  }, [flash]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekBy = useCallback(
    (delta) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
      if (Math.abs(delta) === 10) setTurn({ back: delta < 0, id: Date.now() });
      say(`${delta > 0 ? "+" : "−"}${Math.abs(delta)} s`);
    },
    [say],
  );

  const changeVolume = useCallback(
    (value) => {
      const v = videoRef.current;
      if (!v) return;
      v.volume = Math.max(0, Math.min(1, value));
      v.muted = v.volume === 0;
      say(t("player.volume", { percent: Math.round(v.volume * 100) }));
    },
    [say, t],
  );

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    // The stage stays when the next episode replaces this one
    else if (wrapRef.current?.requestFullscreen)
      (wrapRef.current.closest(".player-stage") || wrapRef.current).requestFullscreen().catch(() => {});
    // iPhone: only the video itself can go full screen
    else videoRef.current?.webkitEnterFullscreen?.();
  }, []);

  const togglePip = useCallback(() => {
    if (document.pictureInPictureElement)
      document.exitPictureInPicture().catch(() => {});
    else videoRef.current?.requestPictureInPicture?.().catch(() => {});
  }, []);

  const cycleSubtitles = useCallback(() => {
    if (!tracks.length) return;
    setActiveTrack((i) => (i + 1 >= tracks.length ? -1 : i + 1));
  }, [tracks.length]);

  const doSkip = useCallback(() => {
    const v = videoRef.current;
    const end = skipTimings?.[skipPrompt]?.endTime;
    if (v && Number.isFinite(end)) v.currentTime = Math.min(end, v.duration - 0.5);
    setSkipPrompt(null);
  }, [skipPrompt, skipTimings]);

  const changeSpeed = (value) => {
    setSpeed(value);
    if (videoRef.current) videoRef.current.playbackRate = value;
  };

  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A focused button or list keeps its own keys
    const tag = e.target.tagName;
    if (tag === "SELECT" || (tag === "BUTTON" && (e.key === " " || e.key === "Enter")))
      return;
    const v = videoRef.current;
    const actions = {
      " ": togglePlay,
      k: togglePlay,
      ArrowLeft: () => seekBy(-10),
      ArrowRight: () => seekBy(10),
      j: () => seekBy(-15),
      l: () => seekBy(15),
      ArrowUp: () => changeVolume(v.volume + 0.1),
      ArrowDown: () => changeVolume(v.volume - 0.1),
      m: () => changeVolume(v.muted || v.volume === 0 ? 1 : 0),
      f: toggleFullscreen,
      c: cycleSubtitles,
      Enter: skipPrompt ? doSkip : null,
    };
    const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    showControls();
    action();
  };

  // ── Controller ─────────────────────────────────────────────────────────────
  const [gamepadEnabled] = useState(
    () => storage.get(STORAGE_KEYS.GAMEPAD_ENABLED) !== false,
  );
  useEffect(() => {
    setPlayerGamepadActive(gamepadEnabled);
    return () => setPlayerGamepadActive(false);
  }, [gamepadEnabled]);
  useGamepadLoop(
    {
      onDirection: (dir) => {
        if (dir === "left") seekBy(-10);
        else if (dir === "right") seekBy(10);
        else changeVolume(videoRef.current.volume + (dir === "up" ? 0.1 : -0.1));
      },
      onButtonDown: (i) => {
        if (i === BTN.A) skipPrompt ? doSkip() : togglePlay();
        else if (i === BTN.LB) seekBy(-15);
        else if (i === BTN.RB) seekBy(15);
        else if (i === BTN.Y) toggleFullscreen();
        else if (i === BTN.B) {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          else cb.current.onExit?.();
        }
      },
    },
    undefined,
    gamepadEnabled,
  );

  // ── Controls fade away while the video plays ───────────────────────────────
  const showControls = useCallback(() => {
    setControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControls(false), 2600);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement?.contains(wrapRef.current));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const visible = controls || paused || subMenu;

  // ── Subtitles ──────────────────────────────────────────────────────────────
  const urls = useRef([]);
  const addSubtitleFiles = useCallback(async (files) => {
    const loaded = [];
    for (const f of files) {
      try {
        loaded.push(await loadSubtitle(f));
      } catch {}
    }
    urls.current.push(...loaded.map((s) => s.url));
    return loaded;
  }, []);

  useEffect(() => {
    let mounted = true;
    addSubtitleFiles(subtitles).then((list) => {
      if (!mounted) return;
      setTracks(list);
      const wanted = wantedLang ? list.findIndex((s) => s.lang === wantedLang) : -1;
      setActiveTrack(wanted < 0 && needsSubtitles && list.length ? 0 : wanted);
    });
    return () => {
      mounted = false;
    };
    // A new video brings its own subtitles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [src],
  );

  useEffect(() => {
    const list = videoRef.current?.textTracks;
    if (!list) return;
    for (let i = 0; i < list.length; i++)
      list[i].mode = i === activeTrack ? "showing" : "disabled";
  }, [activeTrack, tracks]);

  const onPickSubtitle = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    const added = await addSubtitleFiles(files);
    if (!added.length) return;
    setTracks((prev) => [...prev, ...added]);
    setActiveTrack(tracks.length);
    setSubMenu(false);
  };

  const pct = duration ? (time / duration) * 100 : 0;
  const canSeek = Number.isFinite(duration) && duration > 0;

  return (
    <div
      ref={wrapRef}
      className={`player-wrap vp${visible ? "" : " vp--idle"}${fullscreen ? " vp--fullscreen" : ""}`}
      style={{ "--vp-accent": accent }}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerMove={showControls}
    >
      <video
        ref={videoRef}
        src={src}
        autoPlay
        playsInline
        onClick={(e) => {
          // On a touch screen the first tap only brings the controls back
          if (e.nativeEvent.pointerType === "touch") showControls();
          else togglePlay();
        }}
        onDoubleClick={toggleFullscreen}
        onLoadedMetadata={handleLoaded}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={handleTime}
        onPlay={() => {
          manualCompleteRef.current = false;
          setPaused(false);
          showControls();
        }}
        onPause={() => setPaused(true)}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => setWaiting(false)}
        onPlaying={() => setWaiting(false)}
        onVolumeChange={(e) =>
          setVolume(e.currentTarget.muted ? 0 : e.currentTarget.volume)
        }
        onEnded={handleEnded}
        onError={() => {
          setWaiting(false);
          if (cb.current.onError) cb.current.onError();
          else setFailed(true);
        }}
      >
        {tracks.map((s) => (
          <track key={s.url} kind="subtitles" src={s.url} srcLang={s.lang} label={s.label} />
        ))}
      </video>

      {notice && !noticeClosed && (
        <div className="vp-notice" role="status">
          <p>{notice}</p>
          <button type="button" onClick={() => setNoticeClosed(true)} aria-label={t("common.close")}>
            <CloseIcon />
          </button>
        </div>
      )}

      {!failed && (
        <div className="vp-middle">
          <button
            type="button"
            className="vp-seek10"
            onClick={() => seekBy(-10)}
            disabled={!canSeek}
            title={t("player.back10")}
            aria-label={t("player.back10")}
          >
            <span key={turn?.back ? turn.id : 0} className={turn?.back ? "vp-seek10__turn vp-seek10__turn--back" : "vp-seek10__turn"}>
              <Rewind10Icon />
            </span>
          </button>
          {waiting ? (
            <div className="vp-middle__play">
              <div className="spinner" />
            </div>
          ) : (
            <button
              type="button"
              className="vp-middle__play"
              onClick={togglePlay}
              title={t(paused ? "player.play" : "player.pause")}
              aria-label={t(paused ? "player.play" : "player.pause")}
            >
              {paused ? <PlayIcon /> : <PauseIcon />}
            </button>
          )}
          <button
            type="button"
            className="vp-seek10"
            onClick={() => seekBy(10)}
            disabled={!canSeek}
            title={t("player.forward10")}
            aria-label={t("player.forward10")}
          >
            <span key={turn && !turn.back ? turn.id : 0} className={turn && !turn.back ? "vp-seek10__turn vp-seek10__turn--forward" : "vp-seek10__turn"}>
              <Forward10Icon />
            </span>
          </button>
        </div>
      )}
      {failed && (
        <div className="vp-center vp-error" role="alert">
          <strong>{t(online ? "player.cannotLoad" : "player.cannotPlay")}</strong>
          <span>{t(online ? "player.cannotLoadHint" : "player.cannotPlayHint")}</span>
        </div>
      )}
      {flash && (
        <div className="vp-flash" key={flash.id}>
          {flash.text}
        </div>
      )}

      {overlay}
      <button
        className="vp-btn vp-exit"
        onClick={() => {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          onExit?.();
        }}
        title={t("player.exit")}
        aria-label={t("player.exit")}
      >
        <CloseIcon />
      </button>

      {skipPrompt && (
        <button type="button" className="vp-skip-part" onClick={doSkip}>
          {t(skipPrompt === "intro" ? "player.skipIntro" : "player.skipOutro")}
        </button>
      )}

      {!failed && (
        <div className="vp-bar">
          <div className="vp-seek">
            {duration > 0 &&
              ["intro", "outro"].map(
                (k) =>
                  skipTimings?.[k] && (
                    <span
                      key={k}
                      className="vp-marker"
                      title={t(`player.${k}Marker`)}
                      style={{
                        left: `${(skipTimings[k].startTime / duration) * 100}%`,
                        width: `${((skipTimings[k].endTime - skipTimings[k].startTime) / duration) * 100}%`,
                      }}
                    />
                  ),
              )}
            <input
              type="range"
              min={0}
              max={duration || 0}
              step="any"
              value={Math.min(time, duration || 0)}
              onChange={(e) => {
                videoRef.current.currentTime = Number(e.target.value);
                setTime(Number(e.target.value));
              }}
              onPointerUp={() => wrapRef.current?.focus({ preventScroll: true })}
              style={{ "--vp-fill": `${pct}%` }}
              aria-label={t("player.position")}
              aria-valuetext={`${formatTime(time)} / ${formatTime(duration)}`}
            />
          </div>
          <div className="vp-row">
            <Btn onClick={togglePlay} label={t(paused ? "player.play" : "player.pause")}>
              {paused ? <PlayIcon /> : <PauseIcon />}
            </Btn>
            <Btn
              onClick={() => changeVolume(volume === 0 ? 1 : 0)}
              label={t(volume === 0 ? "player.unmute" : "player.mute")}
            >
              <VolumeIcon off={volume === 0} />
            </Btn>
            <input
              className="vp-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => changeVolume(Number(e.target.value))}
              style={{ "--vp-fill": `${volume * 100}%` }}
              aria-label={t("player.volumeLabel")}
            />
            <span className="vp-time">
              {formatTime(time)} / {formatTime(duration)}
            </span>
            <span style={{ flex: 1 }} />
            <select
              className="vp-speed"
              value={speed}
              onChange={(e) => changeSpeed(Number(e.target.value))}
              aria-label={t("player.speed")}
              title={t("player.speed")}
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
            <div style={{ position: "relative" }}>
              <Btn
                onClick={() => setSubMenu((v) => !v)}
                label={t("player.subtitles")}
                active={activeTrack >= 0}
              >
                <SubtitlesIcon size={20} />
              </Btn>
              {subMenu && (
                <div className="vp-menu" role="menu">
                  {[{ label: t("player.subtitlesOff") }, ...tracks].map((s, i) => (
                    <button
                      key={s.url || "off"}
                      role="menuitemradio"
                      aria-checked={activeTrack === i - 1}
                      className={activeTrack === i - 1 ? "active" : ""}
                      onClick={() => {
                        setActiveTrack(i - 1);
                        setSubMenu(false);
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                  <button
                    role="menuitem"
                    className="vp-menu-add"
                    onClick={() => subInputRef.current?.click()}
                  >
                    {t("player.addSubtitle")}
                  </button>
                </div>
              )}
            </div>
            {document.pictureInPictureEnabled && (
              <Btn onClick={togglePip} label={t("player.pip")} name=" vp-btn--pip">
                <PopOutIcon size={20} />
              </Btn>
            )}
            <Btn onClick={toggleFullscreen} label={t("player.fullscreen")}>
              <FullscreenIcon on={fullscreen} />
            </Btn>
          </div>
        </div>
      )}
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt"
        multiple
        hidden
        onChange={onPickSubtitle}
      />
      {children}
    </div>
  );
}

function Btn({ onClick, label, active, name = "", children }) {
  return (
    <button
      className={`vp-btn${name}${active ? " vp-btn--active" : ""}`}
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}
