import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getManualPlayerUrl, validManualEmbed } from "../utils/manualPlayers";
import { CloseIcon } from "./Icons";

export default function ManualPlayerEditor({ playerId, name, media, onSave, onClose }) {
  const { t } = useTranslation();
  const existing = getManualPlayerUrl(playerId, media);
  const [url, setUrl] = useState(existing || "");
  const [invalid, setInvalid] = useState(false);
  const submit = (event) => {
    event.preventDefault();
    const value = url.trim();
    if (!validManualEmbed(value)) return setInvalid(true);
    onSave(value);
  };

  return (
    <div className="modal-overlay watch-providers-overlay" onClick={onClose}>
      <form className="intro-editor" role="dialog" aria-modal="true"
        aria-label={t("watch.manualPlayer.title", { name })}
        onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <button type="button" className="btn btn-ghost btn-icon intro-editor__close" onClick={onClose} aria-label={t("common.close")} autoFocus>
          <CloseIcon />
        </button>
        <h3>{t("watch.manualPlayer.title", { name })}</h3>
        <p>{t("watch.manualPlayer.description")}</p>
        <label>{t("watch.manualPlayer.url")}
          <input type="url" value={url} onChange={(event) => { setUrl(event.target.value); setInvalid(false); }}
            placeholder="https://…" required />
        </label>
        {invalid && <p role="alert">{t("watch.manualPlayer.invalid")}</p>}
        <div className="intro-editor__actions">
          <button type="submit" className="btn btn-primary">{t("watch.manualPlayer.save")}</button>
          {existing && <button type="button" className="btn btn-ghost" onClick={() => onSave(null)}>
            {t("watch.manualPlayer.remove")}
          </button>}
        </div>
      </form>
    </div>
  );
}
