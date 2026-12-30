// Direct files are played by Mon Ciné itself. Third-party embeds and Archive
// pages do not provide a reliable way to establish their advertising policy.
export function getPlaybackSources(sources, directOnly) {
  if (!directOnly) return sources;
  return sources.filter((source) =>
    source.kind === "own" || (source.kind === "url" && !!source.film && !!source.src)
  );
}
