import { useState, useEffect, useRef, memo, useCallback, useMemo } from "react";
import { useTranslation, Trans } from "react-i18next";
import i18n from "../i18n";
import {
  tmdbFetch,
  imgUrl,
  fetchAnilistData,
  buildAnilistSeasons,
  cleanAnilistDescription,
  isAnimeContent,
  fetchEpisodeGroup,
} from "../utils/api";
import { EPISODE_GROUP_IDS } from "../utils/episodeGroups";
import {
  PlayIcon,
  BookmarkIcon,
  BookmarkFillIcon,
  BackIcon,
  StarIcon,
  TVIcon,
  WatchedIcon,
  TrailerIcon,
  RatingShieldIcon,
  RatingLockIcon,
  CastIcon,
} from "../components/Icons";
import TrailerModal from "../components/TrailerModal";
import WatchPanel from "../components/WatchPanel";
import CastModal from "../components/CastModal";
import DetailBackdrop from "../components/DetailBackdrop";
import { storage, STORAGE_KEYS } from "../utils/storage";
import {
  fetchTVRating,
  isRestricted,
  getAgeLimitSetting,
  getRatingCountry,
} from "../utils/ageRating";
import { useCredits } from "../utils/useCredits";
import { useAutoplay } from "../utils/useAutoplay";
import { fetchAniSkipTimings } from "../utils/aniSkip";
import { findVideo, useLocalVideos } from "../utils/localVideos";
import { useSources } from "../utils/playable";
import { recordManualProgress } from "../utils/manualProgress";


// ── Partial-circle progress icon (cached per pct tier) ───────────────────────
// Uses a single SVG arc. Three instances (25/50/75)
function _makePartialCircle(pct) {
  const r = 5;
  const cx = 7;
  const cy = 7;
  const angle = (pct / 100) * 2 * Math.PI - Math.PI / 2;
  const x = cx + r * Math.cos(angle);
  const y = cy + r * Math.sin(angle);
  const large = pct > 50 ? 1 : 0;
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        marginRight: 4,
        flexShrink: 0,
      }}
    >
      {/* Background ring */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.25"
      />
      {/* Filled arc */}
      <path
        d={`M ${cx} ${cy - r} A ${r} ${r} 0 ${large} 1 ${x.toFixed(3)} ${y.toFixed(3)} L ${cx} ${cy} Z`}
        fill="currentColor"
        opacity="0.9"
      />
    </svg>
  );
}
const _CIRCLE_25 = _makePartialCircle(25);
const _CIRCLE_50 = _makePartialCircle(50);
const _CIRCLE_75 = _makePartialCircle(75);
const _CIRCLE_MAP = { 25: _CIRCLE_25, 50: _CIRCLE_50, 75: _CIRCLE_75 };
function PartialCircleIcon({ pct }) {
  return _CIRCLE_MAP[pct] ?? null;
}

// Generic context menu (used for both episode and season actions)
function ContextMenu({
  x,
  y,
  isWatched,
  hasProgress,
  watchedLabel,
  unwatchedLabel,
  onMarkWatched,
  onMarkUnwatched,
  onMarkNotStarted,
  onClose,
}) {
  const { t } = useTranslation();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const close = () => onCloseRef.current();
    window.addEventListener("click", close);
    window.addEventListener("contextmenu", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("contextmenu", close);
    };
  }, []);
  return (
    <div
      className="context-menu"
      style={{ top: y, left: x }}
      onClick={(e) => e.stopPropagation()}
    >
      {isWatched ? (
        <button
          className="context-menu-item"
          onClick={(e) => {
            e.stopPropagation();
            onMarkUnwatched();
            onCloseRef.current();
          }}
        >
          ↩ {unwatchedLabel}
        </button>
      ) : (
        <button
          className="context-menu-item"
          onClick={(e) => {
            e.stopPropagation();
            onMarkWatched();
            onCloseRef.current();
          }}
        >
          ✓ {watchedLabel}
        </button>
      )}
      {onMarkNotStarted && !isWatched && hasProgress && (
        <button
          className="context-menu-item"
          onClick={(e) => {
            e.stopPropagation();
            onMarkNotStarted();
            onCloseRef.current();
          }}
        >
          ⊘ {t("tv.contextMenu.markNotStarted")}
        </button>
      )}
    </div>
  );
}

// Expandable episode description
function EpisodeDesc({ overview, episodeName }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!overview) return <div className="episode-desc" />;

  return (
    <>
      <div className="episode-desc-wrap">
        <div className="episode-desc">{overview}</div>
        <button
          className="episode-desc-toggle"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          {t("tv.episodes.more")}
        </button>
      </div>

      {open && (
        <div
          className="ep-desc-overlay"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div className="ep-desc-popup" onClick={(e) => e.stopPropagation()}>
            {episodeName && (
              <div className="ep-desc-popup-title">{episodeName}</div>
            )}
            <p className="ep-desc-popup-text">{overview}</p>
            <button
              className="ep-desc-popup-close"
              onClick={() => setOpen(false)}
            >
              {t("common.close")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function parseAirDate(airDate) {
  if (!airDate) return null;
  const [y, m, d] = String(airDate).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

// Recompute on every call so the value never goes stale when the app stays
// open past midnight.
function startOfToday() {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}

// True only if the air date lies strictly in the future. Episodes without a
// known air date are treated as released.
function isUnreleased(airDate) {
  const target = parseAirDate(airDate);
  return !!target && target > startOfToday();
}

function getDaysUntilRelease(airDate) {
  const target = parseAirDate(airDate);
  if (!target) return "";
  const days = Math.round((target - startOfToday()) / 86400000);
  if (days <= 0) return i18n.t("tv.episodes.releasingToday");
  return i18n.t("tv.episodes.daysLeft", { count: days });
}

export default function TVPage({
  item,
  apiKey,
  playerSettings,
  onSave,
  isSaved,
  onHistory,
  progress,
  saveProgress,
  onBack,
  watched,
  onMarkWatched,
  onMarkUnwatched,
}) {
  const { t } = useTranslation();
  const [details, setDetails] = useState(null);
  const [seasonData, setSeasonData] = useState(null);
  const [failedSeasons, setFailedSeasons] = useState(() => new Set()); // season numbers which give 404 on TMDB
  const [selectedSeason, setSelectedSeason] = useState(() =>
    item.season != null ? Number(item.season) : 1,
  );
  const [selectedEp, setSelectedEp] = useState(null);
  const [playing, setPlaying] = useState(false); // the watch panel is open
  const [watchMode, setWatchMode] = useState("play"); // "play" | "where"
  const [seekRequest, setSeekRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingSeason, setLoadingSeason] = useState(false);
  const [trailerKey, setTrailerKey] = useState(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const [showCast, setShowCast] = useState(false);
  const credits = useCredits("tv", item.id, apiKey);
  const [anilistData, setAnilistData] = useState(null);
  const [anilistSeasons, setAnilistSeasons] = useState(null); // [{seasonNum, title, episodes, year}]
  const [anilistLoading, setAnilistLoading] = useState(false);
  const [episodeGroupData, setEpisodeGroupData] = useState(null); // Raw TMDB episode group response
  // AniSkip
  const [skipTimings, setSkipTimings] = useState(null); // { intro?, outro? }
  const [introSkipMode] = useState(
    () => storage.get(STORAGE_KEYS.INTRO_SKIP_MODE) || "manual",
  );
  const watchedRef = useRef(watched);
  watchedRef.current = watched;

  // Derived: detect anime before any effects so effects can use it
  const isAnime = useMemo(
    () => isAnimeContent(item, details),
    [item.id, details],
  );

  const [epMenu, setEpMenu] = useState(null); // { x, y, pk }

  // Age rating
  const [rating, setRating] = useState({ cert: null, minAge: null });
  const ageLimitSetting = useMemo(() => getAgeLimitSetting(storage), []);
  const ratingCountry = useMemo(() => getRatingCountry(storage), []);
  const restricted = isRestricted(rating.minAge, ageLimitSetting);
  const [seasonMenu, setSeasonMenu] = useState(null); // { x, y, seasonNum }

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    tmdbFetch(`/tv/${item.id}`, apiKey)
      .then((d) => {
        if (!mounted) return;
        setDetails(d);
        // Only fall back when no specific season was requested
        if (item.season == null) {
          const validSeasons = (d.seasons || []).filter(
            (s) => s.season_number > 0,
          );
          // Find the lowest season that isn't fully watched
          const incomplete = validSeasons.find((s) => {
            const count = s.episode_count || 0;
            if (!count) return false;
            for (let i = 1; i <= count; i++) {
              if (
                !watchedRef.current?.[`tv_${item.id}_s${s.season_number}e${i}`]
              )
                return true;
            }
            return false;
          });
          const target = incomplete || validSeasons[0] || d.seasons?.[0];
          if (target) setSelectedSeason(target.season_number);
        }
      })
      .catch(() => {
        if (mounted) setDetails(item);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey]);

  // ── Fetch episode group mapping if this show has one ─────────────────────
  useEffect(() => {
    const groupId = EPISODE_GROUP_IDS[Number(item.id)];
    if (!groupId || !apiKey) {
      setEpisodeGroupData(null);
      return;
    }
    let mounted = true;
    fetchEpisodeGroup(groupId, apiKey)
      .then((data) => {
        if (!mounted) return;
        setEpisodeGroupData(data);
      })
      .catch(() => {
        if (mounted) {
          setEpisodeGroupData(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey]);

  useEffect(() => {
    let mounted = true;
    tmdbFetch(`/tv/${item.id}/videos`, apiKey)
      .then((data) => {
        if (!mounted) return;
        const videos = data.results || [];
        const trailer =
          videos.find((v) => v.type === "Trailer" && v.site === "YouTube") ||
          videos.find((v) => v.site === "YouTube");
        if (trailer) setTrailerKey(trailer.key);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey]);

  useEffect(() => {
    let mounted = true;
    fetchTVRating(item.id, apiKey, ratingCountry).then((r) => {
      if (mounted) setRating(r);
    });
    return () => {
      mounted = false;
    };
  }, [item.id, apiKey, ratingCountry]);

  useEffect(() => {
    if (!apiKey || !item.id) return;
    // Episode group data already contains all episodes -> no TMDB season fetch
    if (episodeGroupData) {
      setSelectedEp(null);
      setPlaying(false);
      setSeasonData(null);
      setLoadingSeason(false);
      return;
    }
    setLoadingSeason(true);
    setSelectedEp(null);
    setPlaying(false);
    setSeasonData(null); // clear stale episodes immediately
    // AniList virtual seasons on a single-season show: always fetch TMDB S1.
    const tmdbSeasonToFetch =
      isAnime && anilistSeasons?.length > 0 && tmdbSeasons.length <= 1
        ? 1
        : selectedSeason;
    let mounted = true;
    tmdbFetch(`/tv/${item.id}/season/${tmdbSeasonToFetch}`, apiKey)
      .then((d) => {
        if (mounted) setSeasonData(d);
      })
      .catch(() => {
        if (mounted) {
          setSeasonData(null);
          // Record this season as unavailable (e.g. TMDB has no episode data for it)
          if (selectedSeason === 0) {
            setFailedSeasons((prev) => new Set([...prev, selectedSeason]));
          }
        }
      })
      .finally(() => {
        if (mounted) setLoadingSeason(false);
      });
    return () => {
      mounted = false;
    };
  }, [item.id, selectedSeason, apiKey, anilistSeasons]);

  // Fetch AniList metadata
  useEffect(() => {
    let mounted = true;
    setAnilistData(null);
    setAnilistSeasons(null);
    if (isAnime) {
      setAnilistLoading(true);
      fetchAnilistData(d.name || d.title, "ANIME", item.id)
        .then((data) => {
          if (!mounted) return;
          if (data) {
            setAnilistData(data);
            const seasons = buildAnilistSeasons(data);
            if (seasons?.length) setAnilistSeasons(seasons);
          }
          if (mounted) setAnilistLoading(false);
        })
        .catch(() => {
          if (mounted) setAnilistLoading(false);
        });
    } else {
      setAnilistLoading(false);
    }
    return () => {
      mounted = false;
    };
  }, [item.id, isAnime]);


  const d = details || item;
  const title = d.name || d.title;
  const year = (d.first_air_date || "").slice(0, 4);
  const status = d.status;

  // ── Season list: prefer episode-group > AniList > TMDB ──────────────────
  // tmdbSeasons excludes specials (season 0) (only for AniList)
  const tmdbSeasons = useMemo(
    () => (d.seasons || []).filter((s) => s.season_number > 0),
    [d.seasons],
  );
  // tmdbSeasonsWithSpecials includes season 0 for display purposes.
  // Excluded for anime
  const tmdbSeasonsWithSpecials = useMemo(() => {
    if (isAnime) return tmdbSeasons;
    if (failedSeasons.has(0)) return tmdbSeasons;
    const specials = (d.seasons || []).filter((s) => s.season_number === 0);
    return [...tmdbSeasons, ...specials];
  }, [d.seasons, tmdbSeasons, isAnime, failedSeasons]);
  const useAnilistSeasons = useMemo(
    () =>
      isAnime &&
      anilistSeasons?.length > 0 &&
      (tmdbSeasons.length <= 1 || anilistSeasons.length > tmdbSeasons.length),
    [isAnime, anilistSeasons, tmdbSeasons],
  );

  // Episode-group virtual seasons (highest priority, e.g. Netflix order)
  const episodeGroupSeasons = useMemo(() => {
    if (!episodeGroupData?.groups) return null;
    return [...episodeGroupData.groups]
      .sort((a, b) => a.order - b.order)
      .map((g, i) => ({
        season_number: i + 1,
        name: g.name || `Season ${i + 1}`,
        episode_count: (g.episodes || []).length,
      }));
  }, [episodeGroupData]);

  const seasons = useMemo(() => {
    if (episodeGroupSeasons) return episodeGroupSeasons;
    if (useAnilistSeasons)
      return anilistSeasons.map((s) => ({
        season_number: s.seasonNum,
        name: s.title || `Season ${s.seasonNum}`,
        episode_count: s.episodes || 0,
      }));
    return tmdbSeasonsWithSpecials;
  }, [
    episodeGroupSeasons,
    useAnilistSeasons,
    anilistSeasons,
    tmdbSeasonsWithSpecials,
  ]);

  // Episodes for the currently selected season from episode group
  const episodeGroupCurrentEpisodes = useMemo(() => {
    if (!episodeGroupData?.groups) return null;
    const sortedGroups = [...episodeGroupData.groups].sort(
      (a, b) => a.order - b.order,
    );
    const group = sortedGroups[selectedSeason - 1];
    if (!group) return null;
    return [...(group.episodes || [])]
      .sort((a, b) => a.order - b.order)
      .map((ep, i) => ({
        ...ep,
        episode_number: i + 1, // display number within this group-season
        _tmdbSeason: ep.season_number, // real TMDB season for player mapping
        _tmdbAbsolute: ep.episode_number, // real TMDB episode for player mapping
      }));
  }, [episodeGroupData, selectedSeason]);

  // ── Episode slice (AniList virtual seasons only) ───────────────────────────
  const getSeasonEpisodes = useCallback(
    (rawEpisodes) => {
      if (!useAnilistSeasons || !rawEpisodes) return rawEpisodes;
      if (tmdbSeasons.length > 1) return rawEpisodes;
      let offset = 0;
      for (const s of anilistSeasons) {
        if (s.seasonNum < selectedSeason) offset += s.episodes || 0;
      }
      const count =
        anilistSeasons.find((s) => s.seasonNum === selectedSeason)?.episodes ||
        rawEpisodes.length;
      return rawEpisodes.slice(offset, offset + count).map((ep, i) => ({
        ...ep,
        episode_number: i + 1,
        _tmdbAbsolute: ep.episode_number,
      }));
    },
    [useAnilistSeasons, tmdbSeasons.length, anilistSeasons, selectedSeason],
  );

  // ── Memoized current season episodes ──────────────────────────────────────
  // While episode group or AniList data is still loading, return [] to prevent
  // a flash of wrong TMDB episodes before the correct data arrives.
  const episodeGroupPending = useMemo(
    () => !!EPISODE_GROUP_IDS[Number(item.id)] && !episodeGroupData,
    [item.id, episodeGroupData],
  );
  const currentSeasonEpisodes = useMemo(() => {
    if (episodeGroupPending) return [];
    if (anilistLoading) return [];
    return (
      episodeGroupCurrentEpisodes ||
      getSeasonEpisodes(seasonData?.episodes) ||
      []
    );
  }, [
    episodeGroupPending,
    anilistLoading,
    episodeGroupCurrentEpisodes,
    getSeasonEpisodes,
    seasonData,
  ]);

  // Auto-select specific episode when navigating from "Continue Watching" / history.
  // Key includes item.id + item.episode so the ref resets whenever the target changes.
  const autoSelectKeyRef = useRef(null);
  useEffect(() => {
    if (!item.episode || currentSeasonEpisodes.length === 0) return;
    const key = `${item.id}_e${item.episode}`;
    if (autoSelectKeyRef.current === key) return; // already handled this target
    const target = Number(item.episode);
    const ep = currentSeasonEpisodes.find((e) => e.episode_number === target);
    if (ep) {
      autoSelectKeyRef.current = key;
      setSelectedEp(ep);
    }
  }, [item.id, item.episode, currentSeasonEpisodes]);

  // Prefer AniList metadata for anime when available
  const displaySeasonCount = useMemo(
    () => (anilistLoading ? null : seasons.length || d.number_of_seasons || 0),
    [anilistLoading, seasons, d.number_of_seasons],
  );
  const displayEpisodeCount = useMemo(
    () =>
      anilistLoading
        ? null
        : useAnilistSeasons
          ? anilistSeasons.reduce((sum, s) => sum + (s.episodes || 0), 0)
          : d.number_of_episodes || 0,
    [anilistLoading, useAnilistSeasons, anilistSeasons, d.number_of_episodes],
  );

  const displayOverview = useMemo(
    () =>
      anilistLoading
        ? null
        : isAnime && anilistData?.description
          ? cleanAnilistDescription(anilistData.description)
          : d.overview,
    [anilistLoading, isAnime, anilistData?.description, d.overview],
  );
  const displayScore = useMemo(
    () =>
      anilistLoading
        ? null
        : isAnime && anilistData?.averageScore
          ? (anilistData.averageScore / 10).toFixed(1)
          : d.vote_average > 0
            ? d.vote_average.toFixed(1)
            : null,
    [anilistLoading, isAnime, anilistData?.averageScore, d.vote_average],
  );
  const displayGenres = useMemo(
    () =>
      anilistLoading
        ? []
        : isAnime && anilistData?.genres?.length
          ? anilistData.genres.map((g, i) => ({ id: i, name: g }))
          : d.genres || [],
    [anilistLoading, isAnime, anilistData?.genres, d.genres],
  );

  // ── Season watched helpers ─────────────────────────────────────────────────
  // Memoized map: seasonNum → "all" | "some" | "none"
  // Recomputed only when watched/seasons change, not on every render.
  const seasonWatchedMap = useMemo(() => {
    const map = {};
    for (const s of seasons) {
      const num = s.season_number;
      const count =
        num === selectedSeason
          ? currentSeasonEpisodes.length || s.episode_count || 0
          : s.episode_count || 0;
      if (!count) {
        map[num] = "none";
        continue;
      }
      let watchedCount = 0;
      for (let i = 1; i <= count; i++) {
        if (watched?.[`tv_${item.id}_s${num}e${i}`]) watchedCount++;
      }
      if (watchedCount === 0) {
        map[num] = "none";
      } else if (watchedCount === count) {
        map[num] = "all";
      } else {
        const pct = watchedCount / count;
        map[num] = pct < 0.375 ? "some25" : pct < 0.625 ? "some50" : "some75";
      }
    }
    return map;
  }, [seasons, selectedSeason, currentSeasonEpisodes, watched, item.id]);

  const isSeasonWatched = useCallback(
    (seasonNum) => seasonWatchedMap[seasonNum] === "all",
    [seasonWatchedMap],
  );

  const markSeasonWatched = useCallback(
    (seasonNum) => {
      const seasonInfo = seasons.find((s) => s.season_number === seasonNum);
      const episodes =
        seasonNum === selectedSeason ? currentSeasonEpisodes : null;
      const count = episodes?.length || seasonInfo?.episode_count || 0;
      for (let i = 1; i <= count; i++) {
        if (episodes) {
          const ep = episodes.find((e) => e.episode_number === i);
          if (ep && isUnreleased(ep.air_date)) continue;
        }
        onMarkWatched?.(`tv_${item.id}_s${seasonNum}e${i}`);
      }
    },
    [seasons, selectedSeason, currentSeasonEpisodes, item.id, onMarkWatched],
  );

  const markSeasonUnwatched = useCallback(
    (seasonNum) => {
      const seasonInfo = seasons.find((s) => s.season_number === seasonNum);
      const episodes =
        seasonNum === selectedSeason ? currentSeasonEpisodes : null;
      const count = episodes?.length || seasonInfo?.episode_count || 0;
      for (let i = 1; i <= count; i++) {
        onMarkUnwatched?.(`tv_${item.id}_s${seasonNum}e${i}`);
      }
    },
    [seasons, selectedSeason, currentSeasonEpisodes, item.id, onMarkUnwatched],
  );

  const currentProgressKey = selectedEp
    ? `tv_${item.id}_s${selectedSeason}e${selectedEp.episode_number}`
    : null;

  // ── AniSkip: fetch timings when episode changes ───────────────────────────
  useEffect(() => {
    setSkipTimings(null);
    if (introSkipMode === "off" || !playing || !isAnime) return;
    const anilistId = anilistData?.idMal;
    const epNum = selectedEp?.episode_number;
    if (!anilistId || !epNum) return;

    let cancelled = false;
    fetchAniSkipTimings(anilistId, epNum).then((timings) => {
      if (!cancelled) setSkipTimings(timings);
    });
    return () => {
      cancelled = true;
    };
  }, [
    anilistData?.idMal,
    selectedEp?.episode_number,
    playing,
    isAnime,
    introSkipMode,
  ]);

  const playEpisode = useCallback((ep) => {
    setSelectedEp(ep);
    setWatchMode("play");
    setPlaying(true);
  }, []);

  const handleStart = useCallback(() => {
    if (!selectedEp) return;
    onHistory({
      ...d,
      media_type: "tv",
      season: selectedSeason,
      episode: selectedEp.episode_number,
      episodeName: selectedEp.name,
    });
  }, [d, selectedSeason, selectedEp, onHistory]);

  const markProgress = (p) => {
    recordManualProgress(currentProgressKey, p, selectedEp?.runtime, {
      saveProgress, markWatched: onMarkWatched, markUnwatched: onMarkUnwatched,
    });
    setSeekRequest({ key: currentProgressKey, percent: p });
    handleStart();
  };

  // What the watch panel needs to find an episode among the user's own files
  const mediaFor = useCallback(
    (ep) => ({
      type: "tv",
      id: item.id,
      titles: [d.name, d.original_name, item.title].filter(Boolean),
      year,
      poster_path: d.poster_path,
      season: selectedSeason,
      episode: ep.episode_number,
    }),
    [item.id, item.title, d.name, d.original_name, d.poster_path, year, selectedSeason],
  );

  const media = useMemo(() => (selectedEp ? mediaFor(selectedEp) : null), [selectedEp, mediaFor]);
  const { sources } = useSources(media);

  const ownVideos = useLocalVideos();
  const nextEp = useMemo(() => {
    if (!selectedEp || !currentSeasonEpisodes) return null;
    const idx = currentSeasonEpisodes.findIndex(
      (e) => e.episode_number === selectedEp.episode_number,
    );
    if (idx >= 0 && idx < currentSeasonEpisodes.length - 1) {
      const candidate = currentSeasonEpisodes[idx + 1];
      // Never autoplay an episode that has not aired yet
      return isUnreleased(candidate.air_date) ? null : candidate;
    }
    return null;
  }, [selectedEp, currentSeasonEpisodes]);

  // "Up next" only makes sense when the next file is there to be played
  const nextIsOwned = !!nextEp && !!findVideo(ownVideos, mediaFor(nextEp));
  const { autoplayCountdown, triggerAutoplay, cancelAutoplay, playNow } =
    useAutoplay({
      nextEp: nextIsOwned ? nextEp : null,
      playEpisode,
      restricted,
    });

  const autoplayNextLayout =
    storage.get(STORAGE_KEYS.AUTOPLAY_NEXT_LAYOUT) || "right";

  const currentEpWatched = currentProgressKey
    ? !!watched?.[currentProgressKey]
    : false;

  return (
    <div className="fade-in">
      {loading && (
        <div className="loader">
          <div className="spinner" />
        </div>
      )}
      {!loading && (
        <>
          <div className="detail-hero">
            <DetailBackdrop path={d.backdrop_path} />
            <div className="detail-gradient" />
            <div className="detail-content">
              <div className="detail-poster">
                {d.poster_path ? (
                  <img src={imgUrl(d.poster_path)} alt={title} decoding="async" fetchpriority="high" />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text3)",
                    }}
                  >
                    <TVIcon />
                  </div>
                )}
              </div>
              <div className="detail-info">
                <div className="detail-type">{t("common.series")}</div>
                <div className="detail-title">{title}</div>
                <div className="genres">
                  {displayGenres.map((g) => (
                    <span key={g.id} className="genre-tag">
                      {g.name}
                    </span>
                  ))}
                </div>
                <div className="detail-meta">
                  {displayScore && (
                    <span className="detail-rating">
                      <StarIcon /> {displayScore}
                    </span>
                  )}
                  {year && <span>{year}</span>}
                  {displaySeasonCount > 0 && (
                    <span>
                      {t("tv.seasonCount", { count: displaySeasonCount })}
                    </span>
                  )}
                  {displayEpisodeCount > 0 && (
                    <span>
                      {t("tv.episodeCount", { count: displayEpisodeCount })}
                    </span>
                  )}
                  {status && (
                    <span>
                      {t(`tv.status.${status.replace(/ /g, "")}`, { defaultValue: status })}
                    </span>
                  )}
                </div>
                {rating.cert && (
                  <div
                    className={`age-rating-pill${restricted ? " age-rating-pill--restricted" : ""}`}
                  >
                    {restricted ? (
                      <RatingLockIcon size={13} />
                    ) : (
                      <RatingShieldIcon size={13} />
                    )}
                    <span className="age-rating-pill-cert">{rating.cert}</span>
                    {restricted && (
                      <span className="age-rating-pill-label">
                        {t("tv.ageRestrictedSetting")}
                      </span>
                    )}
                  </div>
                )}
                <p className="detail-overview">{displayOverview}</p>
                <div className="detail-actions">
                  {trailerKey &&
                    (restricted ? (
                      <button
                        className="btn btn-secondary btn-restricted"
                        disabled
                        title={t("tv.ageRestrictedRatingSetting")}
                      >
                        🔒 {t("tv.trailer")}
                      </button>
                    ) : (
                      <button
                        className="btn btn-secondary"
                        onClick={() => setShowTrailer(true)}
                      >
                        <TrailerIcon /> {t("tv.trailer")}
                      </button>
                    ))}
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowCast(true)}
                  >
                    <CastIcon /> {t("tv.cast")}
                  </button>
                  <button className="btn btn-secondary" onClick={() => onSave({ ...d, media_type: "tv" })}>
                    {isSaved ? <BookmarkFillIcon /> : <BookmarkIcon />}
                    {isSaved ? t("tv.saved") : t("common.save")}
                  </button>
                  <button className="btn btn-ghost" onClick={onBack}>
                    <BackIcon /> {t("tv.back")}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {playing && selectedEp && !restricted && (
            <div className="section">
              <div
                style={{
                  marginBottom: 12,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span className="tag tag-red">
                  {t("tv.player.seasonEpisodeShort", {
                    season: selectedSeason,
                    episode: selectedEp.episode_number,
                  })}
                </span>
                <span style={{ fontSize: 14, fontWeight: 500 }}>
                  {selectedEp.name}
                </span>
                {currentEpWatched ? (
                  <button
                    className="btn btn-ghost watched-btn"
                    style={{ marginLeft: "auto" }}
                    onClick={() => onMarkUnwatched?.(currentProgressKey)}
                  >
                    <WatchedIcon size={14} /> {t("tv.player.watched")}
                  </button>
                ) : (
                  <button
                    className="btn btn-ghost"
                    style={{ marginLeft: "auto" }}
                    onClick={() => onMarkWatched?.(currentProgressKey)}
                  >
                    ✓ {t("tv.player.markWatched")}
                  </button>
                )}
              </div>
              <WatchPanel
                media={media}
                sources={sources}
                apiKey={apiKey}
                playerSettings={playerSettings}
                progressKey={currentProgressKey}
                seekRequest={seekRequest?.key === currentProgressKey ? seekRequest : null}
                onSeekHandled={() => setSeekRequest(null)}
                saveProgress={saveProgress}
                onMarkWatched={onMarkWatched}
                onStart={handleStart}
                onEnded={triggerAutoplay}
                onClose={() => {
                  cancelAutoplay();
                  setPlaying(false);
                }}
                mode={watchMode}
                onMode={setWatchMode}
                skipTimings={skipTimings}
                malId={isAnime ? anilistData?.idMal : undefined}
                skipMode={introSkipMode}
              >
                {autoplayCountdown !== null && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      zIndex: 30,
                      display: "flex",
                      justifyContent:
                        autoplayNextLayout === "left"
                          ? "flex-start"
                          : "flex-end",
                      background: "rgba(0,0,0,0.88)",
                      borderRadius: "inherit",
                      backdropFilter: "blur(6px)",
                      animation: "fadeIn 0.4s ease",
                    }}
                  >
                    <div
                      style={{
                        width: "40%",
                        minWidth: "320px",
                        maxWidth: "480px",
                        height: "100%",
                        background:
                          autoplayNextLayout === "left"
                            ? "linear-gradient(90deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.85) 60%, rgba(0,0,0,0) 100%)"
                            : "linear-gradient(270deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.85) 60%, rgba(0,0,0,0) 100%)",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        padding: "40px",
                        boxSizing: "border-box",
                        textAlign: "left",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: "700",
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                          color: "var(--red)",
                          marginBottom: "8px",
                        }}
                      >
                        {t("tv.autoplay.upNext")}
                      </div>

                      {/* Cover Still */}
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "16/9",
                          borderRadius: "8px",
                          overflow: "hidden",
                          border: "1px solid rgba(255,255,255,0.1)",
                          marginBottom: "18px",
                          boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
                          background: "var(--surface3)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {nextEp?.still_path ? (
                          <img
                            src={imgUrl(nextEp.still_path, "w300")}
                            alt={nextEp?.name}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              width: 32,
                              height: 32,
                              color: "var(--text3)",
                            }}
                          >
                            <PlayIcon />
                          </span>
                        )}
                      </div>

                      {/* Episode Meta */}
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: "600",
                          color: "var(--text2)",
                          marginBottom: "4px",
                        }}
                      >
                        {t("tv.autoplay.seasonEpisode", {
                          season: selectedSeason,
                          episode: nextEp?.episode_number,
                        })}
                      </div>
                      <div
                        style={{
                          fontSize: "20px",
                          fontWeight: "700",
                          color: "white",
                          marginBottom: "8px",
                          lineHeight: "1.3",
                          wordBreak: "break-word",
                        }}
                      >
                        {nextEp?.name}
                      </div>

                      {/* Countdown */}
                      {autoplayCountdown > 0 ? (
                        <div
                          style={{
                            fontSize: "14px",
                            color: "var(--text3)",
                            marginBottom: "20px",
                          }}
                        >
                          <Trans
                            i18nKey="tv.autoplay.startingIn"
                            values={{ seconds: autoplayCountdown }}
                            components={{
                              num: (
                                <span
                                  style={{ color: "white", fontWeight: "600" }}
                                />
                              ),
                            }}
                          />
                        </div>
                      ) : (
                        <div style={{ height: "20px", marginBottom: "20px" }} />
                      )}

                      {/* Buttons */}
                      <div
                        style={{
                          display: "flex",
                          gap: "12px",
                          marginTop: "4px",
                        }}
                      >
                        <button
                          className="btn btn-primary"
                          style={{
                            padding: "10px 22px",
                            fontSize: "14px",
                            fontWeight: "600",
                            background: "var(--red)",
                            borderColor: "var(--red)",
                            boxShadow: "var(--red-glow)",
                          }}
                          onClick={playNow}
                        >
                          {t("tv.autoplay.playNow")}
                        </button>
                        <button
                          className="btn btn-ghost"
                          style={{
                            padding: "10px 22px",
                            fontSize: "14px",
                            fontWeight: "600",
                            background: "rgba(255,255,255,0.05)",
                          }}
                          onClick={cancelAutoplay}
                        >
                          {t("tv.autoplay.cancel")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </WatchPanel>

              {(progress[currentProgressKey] || 0) > 0 && (
                <div className="progress-bar-row">
                  <div className="progress-bar-outer">
                    <div
                      className="progress-bar-fill"
                      style={{
                        width: `${Math.min(progress[currentProgressKey], 100)}%`,
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text3)" }}>
                    {t("tv.player.percentWatched", {
                      percent: progress[currentProgressKey].toFixed(0),
                    })}
                  </span>
                </div>
              )}
              {currentProgressKey && (
                <div className="progress-mark-row">
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--text3)",
                      marginRight: 4,
                    }}
                  >
                    {t("tv.player.markProgress")}
                  </span>
                  {[25, 50, 75, 100].map((p) => (
                    <button
                      key={p}
                      className="btn btn-ghost"
                      style={{ padding: "5px 14px", fontSize: 12 }}
                      onClick={() => markProgress(p)}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="section">
            <div className="section-title">{t("tv.episodes.title")}</div>
            {seasons.length > 0 && (
              <div className="season-selector">
                {seasons.map((s) => {
                  const sw = seasonWatchedMap[s.season_number] ?? "none";
                  return (
                    <button
                      key={s.season_number}
                      className={`season-btn ${selectedSeason === s.season_number ? "active" : ""} ${sw === "all" ? "season-watched" : sw.startsWith("some") ? "season-partial" : ""}`}
                      onClick={() => setSelectedSeason(s.season_number)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSeasonMenu({
                          x: e.clientX,
                          y: e.clientY,
                          seasonNum: s.season_number,
                        });
                      }}
                      title={t("tv.episodes.seasonRightClick")}
                    >
                      {sw === "all" && (
                        <span className="season-watched-icon">✓</span>
                      )}
                      {sw === "some25" && <PartialCircleIcon pct={25} />}
                      {sw === "some50" && <PartialCircleIcon pct={50} />}
                      {sw === "some75" && <PartialCircleIcon pct={75} />}
                      {s.season_number === 0
                        ? t("tv.episodes.specials")
                        : t("tv.episodes.season", { number: s.season_number })}
                    </button>
                  );
                })}
              </div>
            )}
            {loadingSeason && (
              <div className="loader">
                <div className="spinner" />
              </div>
            )}
            {!loadingSeason &&
              (seasonData?.episodes || episodeGroupCurrentEpisodes?.length) && (
                <div className="episodes-grid">
                  {currentSeasonEpisodes.map((ep) => {
                    const pk = `tv_${item.id}_s${selectedSeason}e${ep.episode_number}`;
                    return (
                      <EpisodeCard
                        key={ep.episode_number}
                        ep={ep}
                        itemId={item.id}
                        selectedSeason={selectedSeason}
                        epPct={progress[pk] || 0}
                        epWatched={!!watched?.[pk]}
                        playing={playing && sources.length > 0 && watchMode === "play"}
                        selectedEpNumber={selectedEp?.episode_number}
                        restricted={restricted}
                        onPlay={playEpisode}
                        onContextMenu={setEpMenu}
                      />
                    );
                  })}
                </div>
              )}
          </div>
        </>
      )}

      {showTrailer && trailerKey && (
        <TrailerModal
          trailerKey={trailerKey}
          title={title}
          onClose={() => setShowTrailer(false)}
        />
      )}

      {showCast && (
        <CastModal
          cast={credits.cast}
          crew={credits.crew}
          creators={details?.created_by || []}
          title={title}
          onClose={() => setShowCast(false)}
        />
      )}

      {epMenu && (
        <ContextMenu
          x={epMenu.x}
          y={epMenu.y}
          isWatched={!!watched?.[epMenu.pk]}
          hasProgress={(progress?.[epMenu.pk] ?? 0) > 0}
          watchedLabel={t("tv.contextMenu.markWatched")}
          unwatchedLabel={t("tv.contextMenu.markUnwatched")}
          onMarkWatched={() => onMarkWatched?.(epMenu.pk)}
          onMarkUnwatched={() => onMarkUnwatched?.(epMenu.pk)}
          onMarkNotStarted={() => {
            onMarkUnwatched?.(epMenu.pk);
            saveProgress?.(epMenu.pk, 0);
            storage.remove("dlTime_" + epMenu.pk);
          }}
          onClose={() => setEpMenu(null)}
        />
      )}

      {seasonMenu && (
        <ContextMenu
          x={seasonMenu.x}
          y={seasonMenu.y}
          isWatched={isSeasonWatched(seasonMenu.seasonNum)}
          watchedLabel={t("tv.contextMenu.markSeasonWatched")}
          unwatchedLabel={t("tv.contextMenu.markSeasonUnwatched")}
          onMarkWatched={() => markSeasonWatched(seasonMenu.seasonNum)}
          onMarkUnwatched={() => markSeasonUnwatched(seasonMenu.seasonNum)}
          onClose={() => setSeasonMenu(null)}
        />
      )}

    </div>
  );
}

// ── EpisodeCard ────────────────────────────────────────────────────────────
// Isolated memo'd component so progress-bar updates (every 5s) only re-render
// the one currently-playing card, not all 24+ cards in the grid.

const EpisodeCard = memo(function EpisodeCard({
  ep,
  itemId,
  selectedSeason,
  epPct,
  epWatched,
  playing,
  selectedEpNumber,
  restricted,
  onPlay,
  onContextMenu,
}) {
  const { t } = useTranslation();
  const pk = `tv_${itemId}_s${selectedSeason}e${ep.episode_number}`;
  const isPlaying = playing && selectedEpNumber === ep.episode_number;
  const epUnreleased = isUnreleased(ep.air_date);
  return (
    <div
      className={`episode-card ${isPlaying ? "playing" : ""} ${epWatched ? "ep-watched" : ""} ${restricted ? "episode-card--restricted" : ""} ${epUnreleased ? "episode-card--unreleased" : ""}`}
      onClick={() => (restricted || epUnreleased ? null : onPlay(ep))}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!restricted && !epUnreleased)
          onContextMenu({ x: e.clientX, y: e.clientY, pk });
      }}
      style={epUnreleased ? { cursor: "default" } : undefined}
    >
      <div className="episode-thumb">
        {ep.still_path ? (
          <img
            src={imgUrl(ep.still_path, "w300")}
            alt={ep.name}
            loading="lazy"
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text3)",
            }}
          >
            <PlayIcon />
          </div>
        )}
        {restricted ? (
          <div className="episode-restricted-overlay">
            🔒<span>{t("tv.episodes.inappropriateAge")}</span>
          </div>
        ) : epUnreleased ? (
          <div className="episode-restricted-overlay">
            🔒<span>{t("tv.episodes.unreleased")}</span>
            <span>{getDaysUntilRelease(ep.air_date)}</span>
          </div>
        ) : isPlaying ? (
          <div className="episode-playing-badge">
            <span className="episode-playing-dot" />
            {t("tv.episodes.playing")}
          </div>
        ) : (
          <div className="episode-thumb-play">
            <PlayIcon />
          </div>
        )}
      </div>
      <div className="episode-info">
        <div
          className="episode-num"
          style={{ display: "flex", alignItems: "center", gap: 5 }}
        >
          E{ep.episode_number}
          {epWatched && <WatchedIcon size={14} />}
        </div>
        <div className="episode-name">{ep.name}</div>
        <EpisodeDesc overview={ep.overview} episodeName={ep.name} />
        {!epWatched && epPct > 0 && (
          <div className="episode-progress-bar">
            <div
              className="episode-progress-fill"
              style={{ width: `${Math.min(epPct, 100)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
});
