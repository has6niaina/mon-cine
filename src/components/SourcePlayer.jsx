import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { openVideo } from "../utils/localVideos";
import ArchivePlayer from "./ArchivePlayer";
import VideoPlayer from "./VideoPlayer";
import { ExternalLinkIcon, FolderIcon, SourceIcon } from "./Icons";

const labelOf = (source, t) => (source.kind === "own" ? t("watch.own.title") : source.label);

/**
 * Plays the first of `sources` at once. The button over the video switches to
 * another copy, and a copy that fails gives way to the next one by itself.
 *
 * sources: [{ id, kind: "own" | "url" | "archive", label, tag?, note?, ... }]
 */
export default function SourcePlayer({
  sources,
  onStart,
  onUnplayable, // nothing could be opened: (error code)
  onChooseFile,
  onWhere, // "where to watch" for this title
  onExternal, // open the external player selection
  children,
  ...player
}) {
  const { t } = useTranslation();
  const [currentId, setCurrentId] = useState(sources[0]?.id);
  const [own, setOwn] = useState(null); // { src, subs } of the user's file
  const [menu, setMenu] = useState(null); // { top, left }
  const failed = useRef(new Set());
  const buttonRef = useRef(null);
  const cb = useRef({});
  cb.current = { onStart, onUnplayable };

  const source = sources.find((s) => s.id === currentId) || sources[0];
  const { id, kind, video } = source || {};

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
    openVideo(video)
      .then(({ file, subs }) => {
        if (!mounted) return;
        url = URL.createObjectURL(file);
        setOwn({ src: url, subs });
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
    window.addEventListener("click", close);
    window.addEventListener("resize", close);
    document.querySelector(".main")?.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("resize", close);
      document.querySelector(".main")?.removeEventListener("scroll", close);
    };
  }, [menu]);

  if (!source) return null;

  const pick = (s) => {
    failed.current.clear();
    setCurrentId(s.id);
  };

  const overlay = (
    <div className="player-overlay-group">
      <button
        ref={buttonRef}
        className="player-overlay-btn"
        title={t("player.changeSource")}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => {
          e.stopPropagation();
          const r = buttonRef.current.getBoundingClientRect();
          setMenu((m) => (m ? null : { top: r.bottom + 6, left: r.left }));
        }}
      >
        <SourceIcon />
        {labelOf(source, t)}
      </button>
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
              {s.note && <span className="source-dropdown__note">{s.note}</span>}
            </button>
          ))}
          {(onChooseFile || onWhere || onExternal || source.page) && <div className="source-dropdown__sep" />}
          {onChooseFile && (
            <button className="source-dropdown__item" role="menuitem" onClick={onChooseFile}>
              <FolderIcon /> {t("watch.own.choose")}
            </button>
          )}
          {onExternal && (
            <button className="source-dropdown__item" role="menuitem" onClick={onExternal}>
              <SourceIcon /> {t("watch.external.title")}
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
      <ArchivePlayer key={id} film={source.film} overlay={overlay} {...player}>
        {children}
      </ArchivePlayer>
    );
  const src = kind === "own" ? own?.src : source.src;
  if (!src)
    return (
      <div className="player-wrap">
        <div className="vp-center">
          <div className="spinner" />
        </div>
      </div>
    );
  const lastOne = sources.filter((s) => !failed.current.has(s.id)).length <= 1;
  return (
    <VideoPlayer
      key={id}
      src={src}
      subtitles={kind === "own" ? own.subs : undefined}
      overlay={overlay}
      online={kind !== "own"}
      onError={lastOne ? undefined : () => next()}
      {...player}
    >
      {children}
    </VideoPlayer>
  );
}
