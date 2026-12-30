import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { embedUrl, getFilmVideo } from "../utils/archive";
import VideoPlayer from "./VideoPlayer";
import { CloseIcon } from "./Icons";

/**
 * Plays an Internet Archive film: in the app's own player when a file the
 * browser can read exists, else in the Archive's official embedded player.
 */
export default function ArchivePlayer({ film, onExit, overlay, ...player }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState(null); // null = looking | "" = embed | url

  useEffect(() => {
    const controller = new AbortController();
    setSrc(null);
    getFilmVideo(film.id, controller.signal)
      .then((url) => setSrc(url || ""))
      .catch((e) => {
        if (e.name !== "AbortError") setSrc("");
      });
    return () => controller.abort();
  }, [film.id]);

  if (src)
    return (
      <VideoPlayer {...player} src={src} onExit={onExit} overlay={overlay} onError={() => setSrc("")} />
    );
  return (
    <div className="player-wrap">
      {src === "" ? (
        <iframe
          src={embedUrl(film.id)}
          title={film.title}
          allow="autoplay; fullscreen; picture-in-picture"
        />
      ) : (
        <div className="vp-center">
          <div className="spinner" />
        </div>
      )}
      {overlay}
      <button
        className="vp-btn vp-exit"
        onClick={onExit}
        title={t("player.exit")}
        aria-label={t("player.exit")}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
