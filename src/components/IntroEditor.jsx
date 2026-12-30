import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatTimestamp, makeSegment, seasonIntroKey } from "../utils/skipSegments";
import { CloseIcon } from "./Icons";

export default function IntroEditor({ media, progressKey, segments, automatic, onSave, onClose }) {
  const { t } = useTranslation();
  const seasonKey = seasonIntroKey(media);
  const [scope, setScope] = useState(() => seasonKey && !segments[progressKey] ? "season" : "title");
  const target = (value) => value === "season" ? seasonKey : progressKey;
  const initial = (value) => segments[target(value)] || automatic?.intro;
  const [start, setStart] = useState(() => formatTimestamp(initial(scope)?.startTime));
  const [end, setEnd] = useState(() => formatTimestamp(initial(scope)?.endTime));
  const [invalid, setInvalid] = useState(false);
  const changeScope = (value) => {
    const segment = initial(value);
    setScope(value);
    setStart(formatTimestamp(segment?.startTime));
    setEnd(formatTimestamp(segment?.endTime));
    setInvalid(false);
  };
  const submit = (event) => {
    event.preventDefault();
    const segment = makeSegment(start, end);
    if (!segment) return setInvalid(true);
    onSave(target(scope), segment, scope === "season" ? progressKey : null);
  };

  return (
    <div className="modal-overlay watch-providers-overlay" onClick={onClose}>
      <form className="intro-editor" role="dialog" aria-modal="true" aria-label={t("watch.intro.title")}
        onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <button type="button" className="btn btn-ghost btn-icon intro-editor__close" onClick={onClose} aria-label={t("common.close")} autoFocus>
          <CloseIcon />
        </button>
        <h3>{t("watch.intro.title")}</h3>
        <p>{t("watch.intro.description")}</p>
        {seasonKey && (
          <label>{t("watch.intro.scope")}
            <select className="app-select" value={scope} onChange={(event) => changeScope(event.target.value)}>
              <option value="title">{t("watch.intro.episode")}</option>
              <option value="season">{t("watch.intro.season")}</option>
            </select>
          </label>
        )}
        <div className="intro-editor__times">
          <label>{t("watch.intro.start")}<input value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:00" required /></label>
          <label>{t("watch.intro.end")}<input value={end} onChange={(e) => setEnd(e.target.value)} placeholder="1:30" required /></label>
        </div>
        {invalid && <p role="alert">{t("watch.intro.invalid")}</p>}
        <div className="intro-editor__actions">
          <button type="submit" className="btn btn-primary">{t("watch.intro.save")}</button>
          {segments[target(scope)] && (
            <button type="button" className="btn btn-ghost" onClick={() => onSave(target(scope), null)}>
              {t("watch.intro.clear")}
            </button>
          )}
        </div>
        <small>{t("watch.intro.support")}</small>
      </form>
    </div>
  );
}
