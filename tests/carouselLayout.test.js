import { describe, expect, it } from "vitest";
import { getCarouselDots, getCarouselSlots, visibleRatio } from "../src/utils/carouselLayout";

describe("carousel layout", () => {
  it("keeps each poster once, even for short lists", () => {
    expect(getCarouselSlots(2, 0).map((slot) => slot.index)).toEqual([0, 1]);
    expect(getCarouselSlots(0, 0)).toEqual([]);
  });

  it("keeps adjacent posters and a hidden buffer around the center", () => {
    const slots = getCarouselSlots(20, 0, 19);
    expect(slots).toHaveLength(7);
    expect(slots.find((slot) => slot.index === 0)).toMatchObject({ offset: 0, previousOffset: 1 });
    expect(slots.find((slot) => slot.index === 19)).toMatchObject({ offset: -1, previousOffset: 0 });
  });

  it("keeps the active dot visible for long lists", () => {
    expect(getCarouselDots(40, 23)).toContain(23);
    expect(getCarouselDots(40, 39).at(-1)).toBe(39);
    expect(getCarouselDots(3, 1)).toEqual([0, 1, 2]);
  });

  it("measures only the portion inside the scroll area", () => {
    expect(visibleRatio({ top: -50, bottom: 50, height: 100 }, 0, 200)).toBe(0.5);
    expect(visibleRatio({ top: 300, bottom: 400, height: 100 }, 0, 200)).toBe(0);
  });
});
