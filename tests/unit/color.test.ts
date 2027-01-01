import { describe, expect, it } from "vitest";
import { contrastRatio, parseCssColor, isSaturated, hueBucket } from "../../src/color/parse.js";
import { shannonEntropy } from "../../src/color/palette.js";

describe("color math", () => {
  it("computes WCAG contrast for black on white as 21:1", () => {
    const black = parseCssColor("#000")!;
    const white = parseCssColor("#fff")!;
    expect(contrastRatio(black, white)).toBeGreaterThan(20.9);
    expect(contrastRatio(black, white)).toBeLessThan(21.1);
  });

  it("flags saturated hues and buckets them", () => {
    const red = parseCssColor("rgb(239, 68, 68)")!;
    const gray = parseCssColor("#6b7280")!;
    expect(isSaturated(red)).toBe(true);
    expect(isSaturated(gray)).toBe(false);
    expect(hueBucket(10)).toBe(0);
    expect(hueBucket(200)).toBe(6);
  });

  it("computes Shannon entropy", () => {
    expect(shannonEntropy([10, 10])).toBeCloseTo(1, 5);
    expect(shannonEntropy([20])).toBe(0);
  });
});
