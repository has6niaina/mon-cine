import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CloseIcon, ExternalLinkIcon } from "./Icons";

const ORIGIN = "https://www.youtube-nocookie.com";

/** The official trailer, in YouTube's own player (privacy-enhanced mode). */
export default function TrailerModal({ trailerKey, title, onClose }) {
  const { t } = useTranslation();
  const frameRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    // YouTube's player reports its state: 0 means the trailer has ended
    let timer;
    const onMessage = (e) => {
      if (e.origin !== ORIGIN || e.source !== frameRef.current?.contentWindow) return;
      try {
        const data = JSON.parse(e.data);
        const state = data.event === "onStateChange" ? data.info : data.info?.playerState;
        if (state === 0 && !timer) timer = setTimeout(onClose, 1200);
      } catch {}
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("message", onMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("message", onMessage);
    };
  }, [onClose]);

  const subscribe = () =>
    frameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
      ORIGIN,
    );

  return (
    <div className="trailer-overlay" onClick={onClose}>
      <div
        className="trailer-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("trailer.officialTrailer", { title })}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="trailer-modal-header">
          <span className="trailer-modal-title">
            {t("trailer.officialTrailer", { title })}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <a
              className="trailer-openbrowser-btn"
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailerKey)}`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLinkIcon /> {t("trailer.openOnYoutube")}
            </a>
            <button
              className="trailer-close-btn"
              onClick={onClose}
              aria-label={t("common.close")}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className="trailer-embed-wrap">
          <iframe
            ref={frameRef}
            onLoad={subscribe}
            src={`${ORIGIN}/embed/${encodeURIComponent(trailerKey)}?autoplay=1&enablejsapi=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`}
            title={t("trailer.officialTrailer", { title })}
            // YouTube refuses to play when the page hides where it comes from
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          />
        </div>
      </div>
    </div>
  );
}
