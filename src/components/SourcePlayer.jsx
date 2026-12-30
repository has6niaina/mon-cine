import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { readAudioTracks } from "../utils/audioTracks";
import { canPickAudio, englishTrack } from "../utils/language";
import { openVideo } from "../utils/localVideos";
import { getSourceMenuPosition } from "../utils/playerMenu";
import { downloadTargets } from "../utils/downloads";
import { useSkipTimings } from "../utils/useSkipTimings";
import ArchivePlayer from "./ArchivePlayer";
import VideoPlayer from "./VideoPlayer";
import DownloadDialog from "./DownloadDialog";
import ExternalSourceOptions from "./ExternalSourceOptions";
import { DownloadIcon, ExternalLinkIcon, SourceIcon } from "./Icons";

/** Why the English sound of this file cannot be played here, if it has one. */
async function missedEnglish(file) {
  if (canPickAudio()) return null;
  const tracks = await readAudioTracks(file);
  // The first track is the one that plays
  if (tracks.length < 2 || englishTrack(tracks) < 1) return null;
  return /\.(mp4|m4v|mov)$/i.test(file.name) ? "player.englishAudioSafari" : "player.englishAudioNo";
}

const labelOf = (source, t) => (source.kind === "own" ? t("watch.own.title") : source.label);

/**
 * Plays the first of `sources` at once. The button over the video switches to
 * another copy, and a copy that fails gives way to the next one by itself.
 *
 * sources: [{ id, kind: "own" | "url" | "archive", label, tag?, note?, ... }]
 */
export default function SourcePlayer({
  sources,
  initialSourceId,
  media,
  title, // name given to a downloaded film
  malId, // MyAnimeList number of an anime
  customIntro, // times typed in by the user
  onTimings, // the times found for the credits
  onStart,
  onUnplayable, // nothing could be opened: (error code)
  onWhere, // "where to watch" for this title
  onSelectExternal,
  onConfigureIntro,
  onConfigurePlayer,
  preferenceControl,
  children,
  ...player
}) {
  const { t } = useTranslation();
  const [currentId, setCurrentId] = useState(initialSourceId || sources[0]?.id);
  const [own, setOwn] = useState(null); // { src, subs, file } of the user's file
  const [notice, setNotice] = useState(null); // translation key
  const [length, setLength] = useState(null); // { id, duration } of the video
  const [downloading, setDownloading] = useState(false);
  const [menu, setMenu] = useState(null); // { top, left }
  const failed = useRef(new Set());
  const buttonRef = useRef(null);
  const cb = useRef({});
  cb.current = { onStart, onUnplayable, onTimings };

  const source = sources.find((s) => s.id === currentId) || sources[0];
  const { id, kind, video } = source || {};

  const skipMedia = media && malId ? { ...media, malId } : media;
  const skipTimings = useSkipTimings({
    off: !player.skipMode || player.skipMode === "off",
    custom: customIntro,
    media: skipMedia,
    film: kind === "own" ? null : source?.film,
    video,
    file: kind === "own" ? own?.file : null,
    duration: length?.id === id ? length.duration : null,
  });
  useEffect(() => cb.current.onTimings?.(skipTimings), [skipTimings]);
  const onDuration = useCallback((duration) => setLength({ id, duration }), [id]);

  const next = useCallback(
    (code) => {
      failed.current.add(id);
      const other = sources.find((s) => !failed.current.has(s.id));
      if (other) setCurrentId(other.id);
      else cb.current.onUnplayable?.(code || "missing");
    },
    [id, sources],
  );
  const nextRef = useRef(next);
  nextRef.current = next;

  useEffect(() => {
    if (id) cb.current.onStart?.();
  }, [id]);

  useEffect(() => {
    if (kind !== "own") return;
    let mounted = true;
    let url;
    setOwn(null);
    setNotice(null);
    openVideo(video)
      .then(({ file, subs }) => {
        if (!mounted) return;
        url = URL.createObjectURL(file);
        setOwn({ src: url, subs, file });
        missedEnglish(file).then((key) => mounted && setNotice(key));
      })
      .catch((e) => mounted && nextRef.current(e.code));
    return () => {
      mounted = false;
      if (url) URL.revokeObjectURL(url);
    };
    // The entry object changes when its link does: the file is the same
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, video?.id]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const key = (event) => {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    document.querySelector(".main")?.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      document.querySelector(".main")?.removeEventListener("scroll", close);
    };
  }, [menu]);

  if (!source) return null;

  const targets = downloadTargets([source, ...sources]);
  const pick = (s) => {
    failed.current.clear();
    setCurrentId(s.id);
  };

  const overlay = (
    <div className="player-overlay-group">
      <button
        ref={buttonRef}
        className="player-overlay-btn player-source-trigger"
        title={t("player.changeSource")}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => {
          e.stopPropagation();
          const r = buttonRef.current.getBoundingClientRect();
          setMenu((m) => (m ? null : getSourceMenuPosition(r, window.innerWidth, window.innerHeight)));
        }}
      >
        <SourceIcon />
        <span>{labelOf(source, t)}</span>
      </button>
      {preferenceControl}
      {(kind === "url" || kind === "archive") && (
        <button
          type="button"
          className="player-overlay-btn player-download-btn"
          title={t("download.title")}
          aria-haspopup="dialog"
          onClick={() => setDownloading(true)}
        >
          <DownloadIcon />
          <span>{t("download.button")}</span>
        </button>
      )}
      {downloading && (
        <DownloadDialog
          title={title || media?.titles?.[0] || source.film?.title}
          targets={targets}
          onClose={() => setDownloading(false)}
        />
      )}
      {menu && (
        <div
          className="source-dropdown source-dropdown--fixed"
          style={menu}
          role="menu"
          onClick={() => setMenu(null)}
        >
          {sources.map((s) => (
            <button
              key={s.id}
              role="menuitemradio"
              aria-checked={s.id === source.id}
              className={`source-dropdown__item${s.id === source.id ? " source-dropdown__item--active" : ""}`}
              onClick={() => pick(s)}
            >
              <span>{labelOf(s, t)}</span>
              {s.tag && <span className="source-dropdown__tag">{s.tag}</span>}
              {(s.note || s.noteKey) && (
                <span className="source-dropdown__note">{s.note || t(s.noteKey, s.noteValues)}</span>
              )}
            </button>
          ))}
          {media && onSelectExternal && (
            <>
              <div className="source-dropdown__sep" />
              <ExternalSourceOptions media={media} onSelect={onSelectExternal} onConfigure={onConfigurePlayer} />
            </>
          )}
          {(onWhere || source.page || onConfigureIntro) && <div className="source-dropdown__sep" />}
          {onConfigureIntro && (
            <button className="source-dropdown__item" role="menuitem" onClick={onConfigureIntro}>
              {t("watch.intro.title")}
            </button>
          )}
          {onWhere && (
            <button className="source-dropdown__item" role="menuitem" onClick={onWhere}>
              <ExternalLinkIcon /> {t("watch.where.title")}
            </button>
          )}
          {source.page && (
            <a className="source-dropdown__item" role="menuitem" href={source.page} target="_blank" rel="noreferrer">
              <ExternalLinkIcon /> {t("player.sourcePage")}
            </a>
          )}
        </div>
      )}
    </div>
  );

  if (kind === "archive")
    return (
      <ArchivePlayer key={id} film={source.film} overlay={overlay} {...player} skipTimings={skipTimings} onDuration={onDuration}>
        {children}
      </ArchivePlayer>
    );
  const src = kind === "own" ? own?.src : source.src;
  if (!src)
    return (
      <div className="player-wrap">
        {overlay}
        <div className="vp-center">
          <div className="spinner" />
        </div>
      </div>
    );
  return (
    <VideoPlayer
      key={id}
      src={src}
      subtitles={kind === "own" ? own.subs : source.subtitles}
      needsSubtitles={!!source.subtitles}
      notice={kind === "own" && notice ? t(notice) : null}
      overlay={overlay}
      online={kind !== "own"}
      onError={() => next()}
      {...player}
      skipTimings={skipTimings}
      onDuration={onDuration}
    >
      {children}
    </VideoPlayer>
  );
}
