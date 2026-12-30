import { describe, expect, it } from "vitest";
import { FREE_FILMS } from "../src/data/freeFilms";
import { pickAniSkip } from "../src/utils/aniSkip";
import { chapterTimings } from "../src/utils/chapters";
import { commonPart, hashFrame, shrink } from "../src/utils/introCompare";
import { parseIntroDb } from "../src/utils/introDb";

describe("where intro times come from", () => {
  it("reads named chapters", () => {
    const chapters = [
      { start: 0, title: "Prologue" },
      { start: 60, title: "Opening" },
      { start: 150, title: "Part A" },
      { start: 1300, title: "Générique de fin" },
    ];
    expect(chapterTimings(chapters, 1400)).toEqual({
      intro: { startTime: 60, endTime: 150 },
      outro: { startTime: 1300, endTime: 1400 },
    });
    expect(chapterTimings([{ start: 0, title: "Chapter 1" }, { start: 300, title: "The Opening of the Tomb" }], 1400)).toEqual({});
  });

  it("keeps a TheIntroDB answer only for a video of the same length", () => {
    const json = { group_duration_ms: 2901000, intro: [{ start_ms: 100000, end_ms: 118000, confidence: 0.9 }], credits: [{ start_ms: 2850000, end_ms: null }] };
    expect(parseIntroDb(json, 2902, "tv")).toEqual({
      intro: { startTime: 100, endTime: 118 },
      outro: { startTime: 2850, endTime: 2902 },
    });
    expect(parseIntroDb(json, 2880, "tv")).toBeNull();
    expect(parseIntroDb({ ...json, intro: [{ start_ms: 0, end_ms: 90000, confidence: 0.1 }], credits: [] }, 2901, "tv")).toBeNull();
    expect(parseIntroDb({}, 2901, "tv")).toBeNull();
  });

  it("keeps the AniSkip time measured on the same video", () => {
    const result = (episodeLength, startTime) => ({ skipType: "op", episodeLength, interval: { startTime, endTime: startTime + 90 } });
    expect(pickAniSkip([result(1420, 10), result(1435, 30)], 1434)).toEqual({ intro: { startTime: 30, endTime: 120 } });
    expect(pickAniSkip([result(1420, 10)], 1500)).toBeNull();
  });

  it("finds the pictures two episodes share", () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) | 0;
    const frames = (n) => Array.from({ length: n }, () => [random(), random() ^ (random() << 1)]);
    const opening = frames(60);
    const a = [...frames(40), ...opening, ...frames(100)];
    const b = [...frames(94), ...opening, ...frames(46)];
    expect(commonPart(a, b)).toEqual({ start: 20, end: 50 });
    expect(commonPart(frames(200), frames(200))).toBeNull();
  });

  it("does not take a still picture for an opening", () => {
    const still = Array.from({ length: 100 }, () => [123456, 654321]);
    expect(commonPart(still, still)).toBeNull();
    expect(hashFrame(new Array(72).fill(16))).toBeNull();
  });

  it("averages the picture before comparing", () => {
    const data = new Uint8ClampedArray(72 * 64 * 4).fill(100);
    expect(shrink(data).map(Math.round)).toEqual(new Array(72).fill(100));
  });

  it("has sound times for the built-in films", () => {
    const checked = FREE_FILMS.filter((f) => f.intro);
    expect(checked.length).toBeGreaterThan(10);
    for (const { intro } of checked) {
      expect(intro[0]).toBeGreaterThanOrEqual(0);
      expect(intro[1] - intro[0]).toBeGreaterThan(20);
      expect(intro[1]).toBeLessThan(300);
    }
  });
});
