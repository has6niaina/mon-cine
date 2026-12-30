import { CUSTOM_EXTERNAL_PLAYERS } from "../externalPlayerConfig.js";
import { getManualPlayerUrl } from "./manualPlayers.js";

export const DEFAULT_EXTERNAL_PLAYER = "vidlove";

export const EXTERNAL_PLAYERS = [
  {
    id: "vidsrc", name: "VidSrc", events: "vidsrc",
    movie: "https://vidsrc.sh/embed/movie/{tmdb}?autoplay=0",
    tv: "https://vidsrc.sh/embed/tv/{tmdb}/{season}/{episode}?autoplay=0",
  },
  {
    id: "vidfast", name: "Vidfast",
    movie: "https://player.vidfast.vc/movie/{tmdb}",
    tv: "https://player.vidfast.vc/tv/{tmdb}/{season}/{episode}",
  },
  {
    id: "vidlove", name: "Vidlove", events: "vidlove",
    movie: "https://player.vidlove.cc/embed/movie/{tmdb}?autoplay=false&autonext=false",
    tv: "https://player.vidlove.cc/embed/tv/{tmdb}/{season}/{episode}?autoplay=false&autonext=false",
  },
  { id: "aether", name: "Aether", badge: "multi" },
  {
    id: "vidrift", name: "Vidrift", badge: "multiAnime", events: "vidrift",
    movie: "https://embed.vidrift.net/embed/movie/{tmdb}?autoplay=0&autonext=0",
    tv: "https://embed.vidrift.net/embed/tv/{tmdb}/{season}/{episode}?autoplay=0&autonext=0",
  },
  {
    id: "vidnest", name: "Vidnest", badge: "anime",
    movie: "https://vidnest.fun/movie/{tmdb}",
    tv: "https://vidnest.fun/tv/{tmdb}/{season}/{episode}",
  },
  {
    id: "devideosrc", name: "DeVideoSrc", badge: "de",
    movie: "https://devideosrc.co/custom/movie/{imdb}?autoplay=0",
    tv: "https://devideosrc.co/custom/serial/{imdb}/{season}/{episode}?autoplay=0",
  },
  {
    id: "frembed", name: "Frembed", badge: "fr",
    movie: "https://frembed.pics/embed/movie/{tmdb}",
    tv: "https://frembed.pics/embed/serie/{tmdb}?sa={season}&epi={episode}",
  },
  { id: "kinohub", name: "KinoHub", badge: "ru" },
  { id: "hianime", name: "HiAnime", badge: "anime" },
];

export function getExternalPlayer(id, custom = CUSTOM_EXTERNAL_PLAYERS) {
  const base = EXTERNAL_PLAYERS.find((p) => p.id === id);
  if (!base) return null;
  const override = custom[id];
  return override ? { ...base, ...override, id: base.id, name: base.name } : base;
}

export function getExternalPlayerForMedia(id, media) {
  const player = getExternalPlayer(id);
  const url = getManualPlayerUrl(id, media);
  return player && url ? { ...player, [media.type]: url } : player;
}

export function getProviderId(player, media) {
  const ids = player?.ids || {};
  const titleKey = `${media.type}:${media.id}`;
  const episodeKey = `${titleKey}:${media.season}:${media.episode}`;
  return ids[episodeKey] ?? ids[titleKey] ?? null;
}

export function hasPlayerTemplate(player, type) {
  return !!(player && (type === "movie" || type === "tv") &&
    typeof player[type] === "string" && player[type].startsWith("https://"));
}

export function isPlayerAvailable(player, media) {
  if (!hasPlayerTemplate(player, media.type)) return false;
  return !player[media.type].includes("{providerId}") || getProviderId(player, media) != null;
}

// Prefer the remembered choice, then players that report playback state.
export function getAutomaticPlayerIds(media, preferred = null) {
  const order = [preferred, "vidrift", "vidlove", ...EXTERNAL_PLAYERS.map((p) => p.id)];
  return [...new Set(order)].filter((id) => isPlayerAvailable(getExternalPlayerForMedia(id, media), media));
}

export function buildExternalPlayerUrl(player, media, imdbId = null) {
  if (!hasPlayerTemplate(player, media.type)) return null;
  if (!Number.isSafeInteger(Number(media.id)) || Number(media.id) <= 0) return null;
  if (media.type === "tv" && (
    media.season == null || media.episode == null ||
    !Number.isSafeInteger(Number(media.season)) || Number(media.season) < 0 ||
    !Number.isSafeInteger(Number(media.episode)) || Number(media.episode) < 1
  )) return null;
  const values = {
    tmdb: media.id,
    imdb: /^tt\d+$/.test(imdbId || "") ? imdbId : null,
    season: media.season,
    episode: media.episode,
    providerId: getProviderId(player, media),
  };
  let missing = false;
  const url = player[media.type].replace(/\{([a-zA-Z]+)\}/g, (_, key) => {
    if (values[key] == null || values[key] === "") {
      missing = true;
      return "";
    }
    return encodeURIComponent(String(values[key]));
  });
  if (missing || /[{}]/.test(url)) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function needsImdb(player, type) {
  return hasPlayerTemplate(player, type) && player[type].includes("{imdb}");
}
