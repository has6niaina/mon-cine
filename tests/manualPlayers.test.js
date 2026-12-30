import { afterEach, describe, expect, it, vi } from "vitest";
import { storage } from "../src/utils/storage";
import { getManualPlayerUrl, manualPlayerKey, saveManualPlayerUrl, validManualEmbed } from "../src/utils/manualPlayers";
import { getAutomaticPlayerIds, getExternalPlayerForMedia, buildExternalPlayerUrl } from "../src/utils/externalPlayers";

const episode = { type: "tv", id: 42, season: 1, episode: 2 };

afterEach(() => vi.restoreAllMocks());

describe("manual player links", () => {
  it("requires a complete URL and an exact title or episode", () => {
    expect(validManualEmbed("http://example.com/embed")).toBeNull();
    expect(validManualEmbed("https://example.com/{episode}")).toBeNull();
    expect(manualPlayerKey("hianime", episode)).toBe("hianime:tv:42:1:2");
    expect(manualPlayerKey("hianime", { ...episode, episode: null })).toBeNull();
    expect(manualPlayerKey("unknown", episode)).toBeNull();
  });

  it("opens a saved link only for the matching episode and removes it", () => {
    const data = {};
    vi.spyOn(storage, "get").mockImplementation((key) => data[key] ?? null);
    vi.spyOn(storage, "set").mockImplementation((key, value) => { data[key] = value; });
    expect(saveManualPlayerUrl("hianime", episode, "https://example.com/embed/42")).toBe(true);
    expect(getManualPlayerUrl("hianime", { ...episode, episode: 3 })).toBeNull();
    expect(getAutomaticPlayerIds(episode)).toContain("hianime");
    expect(buildExternalPlayerUrl(getExternalPlayerForMedia("hianime", episode), episode))
      .toBe("https://example.com/embed/42");
    expect(saveManualPlayerUrl("hianime", episode, null)).toBe(true);
    expect(getManualPlayerUrl("hianime", episode)).toBeNull();
    expect(getAutomaticPlayerIds(episode)).not.toContain("hianime");
  });
});
