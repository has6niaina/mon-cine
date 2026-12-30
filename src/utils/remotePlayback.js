const SEEK_PROVIDERS = new Set(["vidlove", "vidsrc", "vidrift"]);

export const supportsRemoteSeek = (provider) => SEEK_PROVIDERS.has(provider);

/** Build a seek command using the provider's documented player interface. */
export function remoteSeekCommand(provider, { time, duration, delta, target }) {
  if (!supportsRemoteSeek(provider) || !Number.isFinite(duration) || duration <= 0) return null;
  if (!Number.isFinite(time) || time < 0) return null;
  const relative = Number.isFinite(delta);
  if (!relative && !Number.isFinite(target)) return null;
  const destination = Math.max(0, Math.min(duration, relative ? time + delta : target));
  let message;
  if (provider === "vidlove") message = { type: "SET_TIME", time: destination };
  if (provider === "vidrift") {
    message = relative
      ? { type: "vidrift:skip", seconds: delta }
      : { type: "vidrift:resume", currentTime: destination };
  }
  if (provider === "vidsrc") {
    const action = relative ? `seek${delta >= 0 ? "+" : ""}${delta}` : `seek${Math.floor(destination)}`;
    message = { player: true, action };
  }
  return { message, destination };
}
