import { describe, expect, it } from "vitest";
import { archiveFiles, commonsFiles, downloadTargets, fileName, isEasyFormat, qualityOf } from "../src/utils/downloads";

const answer = {
  query: {
    pages: [
      {
        videoinfo: [
          {
            url: "https://upload.wikimedia.org/a/Film.webm",
            width: 1920,
            height: 804,
            size: 900,
            duration: 10,
            derivatives: [
              { src: "https://upload.wikimedia.org/a/Film.webm", width: 1920, height: 804 },
              { src: "https://upload.wikimedia.org/t/Film.webm.480p.vp9.webm", width: 854, height: 358, transcodekey: "480p.vp9.webm", bandwidth: 800 },
              { src: "https://upload.wikimedia.org/t/Film.webm.144p.mpeg4.mov", width: 256, height: 107, transcodekey: "144p.mpeg4.mov" },
              { src: "https://upload.wikimedia.org/t/Film.webm.m3u8", transcodekey: "m3u8" },
            ],
          },
        ],
      },
    ],
  },
};

describe("downloads", () => {
  it("names the quality of wide films as usual", () => {
    expect(qualityOf({ width: 1920, height: 804 })).toBe("1080p");
    expect(qualityOf({ width: 854, height: 358 })).toBe("480p");
    expect(qualityOf({ width: 640, height: 480 })).toBe("480p");
    expect(qualityOf({})).toBeNull();
  });

  it("offers the real films of Commons, best first, without silent copies or playlists", () => {
    const files = commonsFiles(answer, { file: "Film.webm" });
    expect(files.map((f) => [f.height, f.format, f.original, f.size, f.estimate])).toEqual([
      [804, "WebM", true, 900, null],
      [358, "WebM", false, null, 1000],
    ]);
    expect(commonsFiles({}, { file: "Film.webm" })).toEqual([]);
  });

  it("keeps only the public videos of an Archive item", () => {
    const files = archiveFiles(
      {
        result: [
          { name: "film.mp4", size: "100", width: "640", height: "480", source: "derivative" },
          { name: "film.avi", size: "300", width: "720", height: "576", source: "original" },
          { name: "secret.mp4", size: "100", private: "true" },
          { name: "empty.mp4", size: "0" },
          { name: "poster.jpg", size: "10" },
        ],
      },
      "item",
    );
    expect(files.map((f) => [f.name, f.format, f.original])).toEqual([
      ["film.avi", "AVI", true],
      ["film.mp4", "MP4", false],
    ]);
    expect(isEasyFormat("AVI")).toBe(false);
  });

  it("proposes a file name every system accepts", () => {
    expect(fileName("Alien: 3/4?", { source: "commons", url: "https://x/a.webm?b", width: 854, height: 480 })).toBe("Alien 3 4 480p.webm");
  });

  it("never proposes the other players, nor the user's own files", () => {
    const film = { file: "Film.webm" };
    const sources = [{ kind: "url", film }, { kind: "url", film }, { kind: "archive", film: { id: "x" } }, { kind: "external" }, { kind: "own" }];
    expect(downloadTargets(sources).map((x) => x.key)).toEqual(["Film.webm", "x"]);
  });
});
