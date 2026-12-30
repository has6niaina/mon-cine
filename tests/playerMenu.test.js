import { describe, expect, it } from "vitest";
import { getSourceMenuPosition } from "../src/utils/playerMenu";

describe("source menu position", () => {
  it("opens below the button when there is room", () => {
    expect(getSourceMenuPosition({ left: 40, top: 80, bottom: 116 }, 1000, 800))
      .toEqual({ left: 40, top: 122, maxHeight: 420 });
  });

  it("opens above a button near the bottom and stays within the right edge", () => {
    expect(getSourceMenuPosition({ left: 380, top: 550, bottom: 586 }, 400, 620))
      .toEqual({ left: 154, bottom: 76, maxHeight: 403 });
  });
});
