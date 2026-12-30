import { useTranslation } from "react-i18next";
import { dismissDownload, useDownloads } from "../utils/downloads";
import { formatBytes } from "../utils/storage";
import { CloseIcon } from "./Icons";

/** Downloads carried out by the app itself, on every page. */
export default function DownloadTray() {
  const { t } = useTranslation();
  const jobs = useDownloads();
  if (!jobs.length) return null;
  return (
    <div className="download-tray" role="region" aria-label={t("download.tray")}>
      {jobs.map((j) => {
        const pct = j.total ? Math.min(100, Math.floor((j.received / j.total) * 100)) : 0;
        return (
          <div key={j.id} className={`download-job download-job--${j.status}`}>
            <div className="download-job__text">
              <strong title={j.name}>{j.name}</strong>
              <span role={j.status === "running" ? undefined : "status"}>
                {j.status === "running" &&
                  t("download.progress", { percent: pct, received: formatBytes(j.received), total: formatBytes(j.total) })}
                {j.status === "done" && t("download.done")}
                {j.status === "error" && (
                  <>
                    {t("download.failed")}{" "}
                    <a href={j.url} target="_blank" rel="noreferrer">
                      {t("download.openFile")}
                    </a>
                  </>
                )}
              </span>
              {j.status === "running" && <progress max={100} value={pct} aria-label={j.name} />}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => dismissDownload(j.id)}
              title={t(j.status === "running" ? "download.cancel" : "common.close")}
              aria-label={t(j.status === "running" ? "download.cancel" : "common.close")}
            >
              <CloseIcon />
            </button>
          </div>
        );
      })}
    </div>
  );
}
