import { afterEach, describe, expect, it, vi } from "vitest";
import { recordManualProgress } from "../src/utils/manualProgress";
import { storage } from "../src/utils/storage";

afterEach(() => vi.restoreAllMocks());

describe("manual progress", () => {
  it.each([25, 50, 75, 100])("records %i percent and the matching time", (percent) => {
    vi.spyOn(storage, "get").mockReturnValue(1200);
    const set = vi.spyOn(storage, "set").mockImplementation(() => {});
    const callbacks = { saveProgress: vi.fn(), markWatched: vi.fn(), markUnwatched: vi.fn() };
    recordManualProgress("movie_1", percent, 10, callbacks);
    expect(set).toHaveBeenCalledWith("dlTime_movie_1", 1200 * percent / 100);
    expect(callbacks.saveProgress).toHaveBeenCalledWith("movie_1", percent);
    expect(percent === 100 ? callbacks.markWatched : callbacks.markUnwatched).toHaveBeenCalledWith("movie_1");
  });
});
