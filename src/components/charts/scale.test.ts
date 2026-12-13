import { labelStep, linear, niceTicks } from "./scale";

describe("chart scales", () => {
  it("rounds ticks to friendly values that cover the maximum", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(23)).toEqual([0, 10, 20, 30]);
    expect(niceTicks(100).at(-1)).toBeGreaterThanOrEqual(100);
  });

  it("maps values onto pixels, including an inverted axis", () => {
    const y = linear(0, 10, 200, 0);
    expect(y(0)).toBe(200);
    expect(y(10)).toBe(0);
    expect(y(5)).toBe(100);
  });

  it("keeps fewer labels when they would overlap", () => {
    expect(labelStep(7, 600)).toBe(1);
    expect(labelStep(90, 560)).toBe(9);
  });
});
