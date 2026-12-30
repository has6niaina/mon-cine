import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { openVideo } from "../utils/localVideos";
import { storage } from "../utils/storage";
import { CloseIcon } from "./Icons";

const toParts = (s) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n) => String(n).padStart(2, "0"));
const toSeconds = ([h, m, s]) => (Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0);
const clock = (s) => toParts(s).join(":");

const readDuration = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (n) => {
      URL.revokeObjectURL(url);
      resolve(n);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.floor(v.duration) : 0);
    v.onerror = () => done(0);
    v.src = url;
  });

/** Where the viewer is in one of their videos; a click changes it by hand. */
export default function PositionButton({ video, progressKey, saveProgress }) {
  const { t } = useTranslation();
  const at = storage.get("dlTime_" + progressKey) || 0;
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState(() => storage.get("duration_" + progressKey) || 0);
  const [parts, setParts] = useState(["00", "00", "00"]);
  const boxRef = useRef(null);
  const inputs = useRef([]);
  const seconds = toSeconds(parts);

  useEffect(() => {
    if (!open) return;
    const outside = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    const escape = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const show = async () => {
    setParts(toParts(at));
    setOpen((o) => !o);
    if (open || duration) return;
    try {
      const n = await readDuration((await openVideo(video)).file);
      if (!n) return;
      storage.set("duration_" + progressKey, n);
      setDuration(n);
    } catch {
      // The position can still be typed without the length
    }
  };

  const commit = (value) => {
    const s = duration ? Math.min(value, duration) : value;
    if (s) storage.set("dlTime_" + progressKey, s);
    else storage.remove("dlTime_" + progressKey);
    saveProgress(progressKey, duration ? Math.floor((s / duration) * 100) : 0);
    setOpen(false);
  };

  const type = (i, value) => {
    const v = value.replace(/\D/g, "").slice(0, 2);
    setParts((p) => p.map((x, j) => (j === i ? v : x)));
    if (v.length === 2) inputs.current[i + 1]?.select();
  };

  return (
    <span className="position" ref={boxRef}>
      <button
        className={`dl-progress-pill${at ? " dl-progress-pill--active" : " dl-progress-pill--empty"}`}
        title={t("videos.setPosition")}
        aria-expanded={open}
        onClick={show}
      >
        {at ? (duration ? `${clock(at)} / ${clock(duration)}` : clock(at)) : t("videos.notStarted")}
        <span className="dl-progress-pill__edit-icon">✎</span>
      </button>
      {open && (
        <form
          className="position-box"
          onSubmit={(e) => {
            e.preventDefault();
            commit(seconds);
          }}
        >
          <div className="position-head">
            <strong>{clock(seconds)}</strong>
            {duration > 0 && <span>/ {clock(duration)}</span>}
            <button type="button" className="btn btn-ghost btn-icon" aria-label={t("common.close")} onClick={() => setOpen(false)}>
              <CloseIcon />
            </button>
          </div>
          {duration > 0 && (
            <input
              type="range"
              min={0}
              max={duration}
              value={Math.min(seconds, duration)}
              aria-label={t("videos.setPosition")}
              onChange={(e) => setParts(toParts(Number(e.target.value)))}
            />
          )}
          <div className="position-row">
            <span className="position-time">
              {["hours", "minutes", "seconds"].map((unit, i) => (
                <span key={unit}>
                  {i > 0 && ":"}
                  <input
                    ref={(el) => (inputs.current[i] = el)}
                    inputMode="numeric"
                    value={parts[i]}
                    aria-label={t(`videos.${unit}`)}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => type(i, e.target.value)}
                  />
                </span>
              ))}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(0)}>
              {t("videos.reset")}
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              {t("videos.setTo")}
            </button>
          </div>
        </form>
      )}
    </span>
  );
}
