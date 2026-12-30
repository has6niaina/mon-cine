import { useTranslation } from "react-i18next";

export default function DirectPlaybackOption({ enabled, onToggle }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={"player-overlay-btn direct-playback-option" + (enabled ? " direct-playback-option--active" : "")}
      aria-pressed={enabled}
      title={t("watch.direct.description")}
      onClick={onToggle}
    >
      {enabled && <span aria-hidden="true">✓</span>}
      <span className="direct-playback-option__label">{t("watch.direct.title")}</span>
    </button>
  );
}
