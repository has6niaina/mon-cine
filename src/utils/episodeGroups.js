/**
 * Some shows were re-cut (e.g. for Netflix), so TMDB's default seasons don't
 * match the ones people know. Each entry maps a TMDB show ID to a TMDB Episode
 * Group ID that defines the season/episode order shown in the app.
 *
 * To find a group ID: https://www.themoviedb.org/tv/{id}/episode_groups
 */
export const EPISODE_GROUP_IDS = {
  // Money Heist / La Casa de Papel, Netflix order (13+9+8+8+5+5 eps)
  71446: "5eb730dfca7ec6001f7beb51",
};
