import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { fileName, isEasyFormat, listDownloads, qualityOf, startDownload } from "../utils/downloads";
import { formatBytes } from "../utils/storage";
import { CloseIcon, DownloadIcon, ExternalLinkIcon } from "./Icons";

/** Choice of the copy, quality and format of a free film. */
export default function DownloadDialog({ title, targets, onClose }) {
  const { t } = useTranslation();
  const closeRef = useRef(null);
  const boxRef = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const before = document.activeElement;
    closeRef.current?.focus();
    // The player underneath has its own keys: they must not act while this is open
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      } else if (!boxRef.current?.contains(e.target) && !e.target.closest?.("button, a")) e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  const pick = async (file) => {
    setMessage(null);
    const how = await startDownload(file, title);
    if (how) setMessage({ how, name: fileName(title, file) });
  };

  return createPortal(
    <div
      className="modal-overlay download-overlay"
      onClick={onClose}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        ref={boxRef}
        className="download-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("download.title")}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          className="btn btn-ghost btn-icon download-dialog__close"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <CloseIcon />
        </button>
        <h3>{t("download.title")}</h3>
        <p className="download-dialog__film">{title}</p>
        {message && (
          <p className="download-dialog__message" role="status">
            {t(`download.started.${message.how}`, { name: message.name })}
          </p>
        )}
        {targets.map((target) => (
          <Files key={target.key} target={target} onPick={pick} heading={targets.length > 1} />
        ))}
        <small>{t("download.notice")}</small>
      </div>
    </div>,
    document.fullscreenElement || document.body,
  );
}

function Files({ target, onPick, heading }) {
  const { t } = useTranslation();
  const [files, setFiles] = useState(null); // null = looking | "error" | list
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setFiles(null);
    listDownloads(target, controller.signal)
      .then(setFiles)
      .catch((e) => {
        if (e.name !== "AbortError") setFiles("error");
      });
    return () => controller.abort();
  }, [target, attempt]);

  return (
    <section className="download-group">
      <div className="download-group__head">
        <strong>
          {target.label}
          {heading && target.note ? ` · ${target.note}` : ""}
          {heading && target.noteKey ? ` · ${t(target.noteKey, target.noteValues)}` : ""}
        </strong>
        <a href={target.page} target="_blank" rel="noreferrer">
          <ExternalLinkIcon /> {t("player.sourcePage")}
        </a>
      </div>
      {files === null && <div className="spinner watch-spinner" />}
      {files === "error" && (
        <p role="alert">
          {t("download.error")}{" "}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAttempt((n) => n + 1)}>
            {t("app.apiStatus.retry")}
          </button>
        </p>
      )}
      {Array.isArray(files) && !files.length && <p>{t("download.none")}</p>}
      {Array.isArray(files) && files.length > 0 && (
        <ul className="download-list">
          {files.map((f) => {
            const quality = qualityOf(f) || t("download.unknownQuality");
            const weight = f.size ? formatBytes(f.size) : f.estimate ? `≈ ${formatBytes(f.estimate)}` : t("download.unknownSize");
            return (
              <li key={f.id}>
                <button type="button" className="download-file" onClick={() => onPick(f)}>
                  <span className="download-file__quality">{quality}</span>
                  <span className="download-file__info">
                    <b>{f.format}</b>
                    <span>
                      {[f.width && f.height ? `${f.width} × ${f.height}` : null, f.original ? t("download.original") : null]
                        .filter(Boolean)
                        .join(" · ")}
                      {!isEasyFormat(f.format) && <em> {t("download.oldFormat")}</em>}
                    </span>
                  </span>
                  <span className="download-file__size">{weight}</span>
                  <DownloadIcon />
                </button>
                {f.source === "archive" && (
                  <a
                    className="btn btn-ghost btn-icon download-direct"
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    title={t("download.direct")}
                    aria-label={`${t("download.direct")} (${quality}, ${f.format})`}
                  >
                    <ExternalLinkIcon />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {target.kind === "archive" && Array.isArray(files) && files.length > 0 && (
        <p className="download-hint">{t("download.archiveHint")}</p>
      )}
    </section>
  );
}
