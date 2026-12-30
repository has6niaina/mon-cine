import { describe, expect, it } from "vitest";
import {
  buildExternalPlayerUrl, getAutomaticPlayerIds, getExternalPlayer, getProviderId,
  hasPlayerTemplate, isPlayerAvailable, needsImdb,
} from "../src/utils/externalPlayers.js";

const movie = { type: "movie", id: 27205 };
const episode = { type: "tv", id: 1396, season: 3, episode: 2 };

describe("external players", () => {
  it("orders automatic candidates and excludes unconfigured players", () => {
    const ids = getAutomaticPlayerIds(episode);
    expect(ids.slice(0, 2)).toEqual(["vidrift", "vidlove"]);
    expect(ids).not.toContain("aether");
    expect(ids).not.toContain("hianime");
    expect(new Set(ids).size).toBe(ids.length);
    expect(getAutomaticPlayerIds(movie, "vidlove")[0]).toBe("vidlove");
    expect(getAutomaticPlayerIds(movie, "unknown")[0]).toBe("vidrift");
  });

  it("builds movie and episode URLs using the TMDB IDs", () => {
    expect(buildExternalPlayerUrl(getExternalPlayer("vidlove"), movie))
      .toContain("https://player.vidlove.cc/embed/movie/27205");
    expect(buildExternalPlayerUrl(getExternalPlayer("vidrift"), episode))
      .toContain("/embed/tv/1396/3/2");
    expect(buildExternalPlayerUrl(getExternalPlayer("vidnest"), { ...episode, season: 0 }))
      .toBe("https://vidnest.fun/tv/1396/0/2");
  });

  it("requires an IMDb ID when a provider needs one", () => {
    const player = getExternalPlayer("devideosrc");
    expect(needsImdb(player, "tv")).toBe(true);
    expect(buildExternalPlayerUrl(player, episode)).toBeNull();
    expect(buildExternalPlayerUrl(player, episode, "tt1234567"))
      .toContain("/custom/serial/tt1234567/3/2");
    expect(buildExternalPlayerUrl(player, movie, "123")).toBeNull();
  });

  it("leaves providers without a template unavailable", () => {
    expect(getExternalPlayer("unknown")).toBeNull();
    expect(hasPlayerTemplate(getExternalPlayer("aether"), "movie")).toBe(false);
    expect(isPlayerAvailable(getExternalPlayer("hianime"), episode)).toBe(false);
    expect(buildExternalPlayerUrl(getExternalPlayer("kinohub"), movie)).toBeNull();
  });

  it("supports per-title and per-episode provider IDs", () => {
    const player = getExternalPlayer("aether", {
      aether: {
        movie: "https://example.com/movie/{providerId}",
        tv: "https://example.com/tv/{providerId}/{season}/{episode}",
        ids: { "movie:27205": "film-1", "tv:1396": "series-1", "tv:1396:3:2": "ep-2" },
      },
    });
    expect(getProviderId(player, episode)).toBe("ep-2");
    expect(isPlayerAvailable(player, movie)).toBe(true);
    expect(buildExternalPlayerUrl(player, episode)).toBe("https://example.com/tv/ep-2/3/2");
    expect(isPlayerAvailable(player, { type: "movie", id: 1 })).toBe(false);
  });

  it("does not build an incomplete or invalid URL", () => {
    const player = getExternalPlayer("vidsrc");
    expect(buildExternalPlayerUrl(player, { ...episode, episode: 0 })).toBeNull();
    expect(buildExternalPlayerUrl(player, { ...movie, id: -1 })).toBeNull();
    expect(buildExternalPlayerUrl({ movie: "https://example.com/{unknown}" }, movie)).toBeNull();
    expect(buildExternalPlayerUrl({ movie: "http://example.com/{tmdb}" }, movie)).toBeNull();
  });
});
