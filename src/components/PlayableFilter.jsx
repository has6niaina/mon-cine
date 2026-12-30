import { useTranslation } from "react-i18next";
import { PlayIcon } from "./Icons";

/** "Playable now" switch: only titles the app itself can play. */
export default function PlayableFilter({ on, onChange, style }) {
  const { t } = useTranslation();
  return (
    <button
      className={`season-btn playable-filter${on ? " active" : ""}`}
      style={style}
      aria-pressed={on}
      title={t("playable.hint")}
      onClick={() => onChange(!on)}
    >
      <PlayIcon /> {t("playable.only")}
    </button>
  );
}
