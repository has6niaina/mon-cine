import { describe, expect, it } from "vitest";
import { activeSkipSegment, formatTimestamp, makeSegment, parseTimestamp, seasonIntroKey } from "../src/utils/skipSegments";

describe("intro timings", () => {
  it("accepts seconds and clock times", () => {
    expect(parseTimestamp("90")).toBe(90);
    expect(parseTimestamp("1:30")).toBe(90);
    expect(parseTimestamp("1:02:03")).toBe(3723);
    expect(formatTimestamp(90)).toBe("1:30");
  });

  it("rejects invalid or reversed intervals", () => {
    expect(makeSegment("1:30", "0:15")).toBeNull();
    expect(makeSegment("", "1:30")).toBeNull();
    expect(parseTimestamp("1:75")).toBeNull();
    expect(makeSegment("0:15", "1:30")).toEqual({ startTime: 15, endTime: 90 });
  });

  it("only shows a prompt during a valid segment", () => {
    const timings = { intro: { startTime: 15, endTime: 90 }, outro: { startTime: 900, endTime: 1000 } };
    expect(activeSkipSegment(timings, 14, 1000)).toBeNull();
    expect(activeSkipSegment(timings, 15, 1000)).toBe("intro");
    expect(activeSkipSegment(timings, 90, 1000)).toBeNull();
    expect(activeSkipSegment(timings, 950, 1000)).toBe("outro");
    expect(activeSkipSegment(timings, 20, Infinity)).toBeNull();
  });

  it("uses a season key only for series", () => {
    expect(seasonIntroKey({ type: "tv", id: 42, season: 0 })).toBe("tv_42_s0");
    expect(seasonIntroKey({ type: "movie", id: 42 })).toBeNull();
  });
});
