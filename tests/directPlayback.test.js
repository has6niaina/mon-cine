import { describe, expect, it } from "vitest";
import { getPlaybackSources } from "../src/utils/directPlayback";

describe("direct playback preference", () => {
  const sources = [
    { id: "own", kind: "own" },
    { id: "commons", kind: "url", film: { title: "Free film" }, src: "https://example.org/film.webm" },
    { id: "other", kind: "url", src: "https://example.org/other.webm" },
    { id: "archive", kind: "archive", film: { id: "example" } },
  ];

  it("keeps every source when the preference is off", () => {
    expect(getPlaybackSources(sources, false)).toEqual(sources);
  });

  it("keeps personal and curated direct videos when enabled", () => {
    expect(getPlaybackSources(sources, true).map((s) => s.id)).toEqual(["own", "commons"]);
    expect(sources).toHaveLength(4);
  });

  it("returns no sources when no direct video is available", () => {
    expect(getPlaybackSources(sources.slice(2), true)).toEqual([]);
  });
});
