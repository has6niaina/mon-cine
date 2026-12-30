// Optional integrations. Set movie and/or tv to the embed URL template
// supplied by the provider. Leave a provider null until it is configured.
// Available placeholders: {tmdb}, {imdb}, {season}, {episode}, {providerId}.
// ids maps a TMDB title (or an individual episode) to the provider's own ID.
// Example shape
// aether: {
//   movie: "https://your-provider.example/movie/{providerId}",
//   tv: "https://your-provider.example/tv/{providerId}/{season}/{episode}",
//   ids: { "movie:123": "abc", "tv:456:1:2": "episode-xyz" },
// }
export const CUSTOM_EXTERNAL_PLAYERS = {
  aether: null,
  kinohub: null,
  hianime: null,
  // Optional overrides for a built-in provider, for example if its URL changes.
  // frembed: { movie: "...", tv: "...", ids: {} },
};
