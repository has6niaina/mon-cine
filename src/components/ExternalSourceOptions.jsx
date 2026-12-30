import { useTranslation } from "react-i18next";
import { Fragment } from "react";
import { EXTERNAL_PLAYERS, getExternalPlayerForMedia, isPlayerAvailable } from "../utils/externalPlayers";
import { MANUAL_PLAYER_IDS } from "../utils/manualPlayers";

const FLAGS = { de: "🇩🇪", fr: "🇫🇷", ru: "🇷🇺" };

function SourceBadge({ badge, unavailable, t }) {
  if (unavailable) return <span className="source-dropdown__note">{t("watch.external.configure")}</span>;
  if (FLAGS[badge]) return <span className="source-dropdown__note" aria-hidden="true">{FLAGS[badge]}</span>;
  if (badge === "anime") return <span className="source-dropdown__tag">ANIME</span>;
  if (badge) return <span className="source-dropdown__note">{badge === "multiAnime" ? "Multi Lang, Anime ✓" : "Multi Lang"}</span>;
  return null;
}

export default function ExternalSourceOptions({ media, selected, onSelect, onConfigure }) {
  const { t } = useTranslation();
  return EXTERNAL_PLAYERS.map((entry) => {
    const player = getExternalPlayerForMedia(entry.id, media);
    const unavailable = !isPlayerAvailable(player, media);
    const configurable = MANUAL_PLAYER_IDS.includes(entry.id) && !!onConfigure;
    return (
      <Fragment key={entry.id}>
      <button
        type="button"
        role={unavailable && configurable ? "menuitem" : "menuitemradio"}
        aria-checked={unavailable && configurable ? undefined : selected === entry.id}
        className={"source-dropdown__item" + (selected === entry.id ? " source-dropdown__item--active" : "")}
        disabled={unavailable && !configurable}
        onClick={() => unavailable && configurable ? onConfigure(entry.id) : onSelect(player)}
      >
        <span>{entry.name}</span>
        <SourceBadge badge={entry.badge} unavailable={unavailable} t={t} />
      </button>
      {configurable && !unavailable && (
        <button type="button" role="menuitem" className="source-dropdown__item source-dropdown__edit"
          onClick={() => onConfigure(entry.id)}>
          {t("watch.manualPlayer.title", { name: entry.name })}
        </button>
      )}
      </Fragment>
    );
  });
}
