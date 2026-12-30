import { useTranslation } from "react-i18next";
import { EXTERNAL_PLAYERS, getExternalPlayer, isPlayerAvailable } from "../utils/externalPlayers";

const FLAGS = { de: "🇩🇪", fr: "🇫🇷", ru: "🇷🇺" };

function SourceBadge({ badge, unavailable, t }) {
  if (unavailable) return <span className="source-dropdown__note">{t("watch.external.configure")}</span>;
  if (FLAGS[badge]) return <span className="source-dropdown__note" aria-hidden="true">{FLAGS[badge]}</span>;
  if (badge === "anime") return <span className="source-dropdown__tag">ANIME</span>;
  if (badge) return <span className="source-dropdown__note">{badge === "multiAnime" ? "Multi Lang, Anime ✓" : "Multi Lang"}</span>;
  return null;
}

export default function ExternalSourceOptions({ media, selected, onSelect }) {
  const { t } = useTranslation();
  return EXTERNAL_PLAYERS.map((entry) => {
    const player = getExternalPlayer(entry.id);
    const unavailable = !isPlayerAvailable(player, media);
    return (
      <button
        type="button"
        key={entry.id}
        role="menuitemradio"
        aria-checked={selected === entry.id}
        className={"source-dropdown__item" + (selected === entry.id ? " source-dropdown__item--active" : "")}
        disabled={unavailable}
        onClick={() => onSelect(player)}
      >
        <span>{entry.name}</span>
        <SourceBadge badge={entry.badge} unavailable={unavailable} t={t} />
      </button>
    );
  });
}
