import { describe, expect, it } from "vitest";
import { clsFindingSeverity } from "../../src/browser/motion.js";
import { looksLikeRtlText, rtlScriptRatio } from "../../src/browser/rtl.js";

describe("RTL script detection", () => {
  it("treats Arabic, Hebrew, and Urdu copy as RTL-dominant", () => {
    expect(looksLikeRtlText("تجويد القرآن الكريم وأحكام التلاوة")).toBe(true);
    expect(looksLikeRtlText("שלום עולם זה טקסט בעברית לבדיקה")).toBe(true);
    expect(looksLikeRtlText("یہ اردو متن ہے اور اسے دائیں سے بائیں پڑھا جاتا ہے")).toBe(true);
  });

  it("keeps Latin marketing copy below the RTL threshold", () => {
    expect(looksLikeRtlText("Ship the primary workflow without hunting through chrome.")).toBe(false);
    expect(rtlScriptRatio("Hello world")).toBe(0);
  });
});

describe("CLS thresholds", () => {
  it("flags CLS at 0.1 as major and 0.25 as critical", () => {
    expect(clsFindingSeverity(0.099)).toBeNull();
    expect(clsFindingSeverity(0.1)).toBe("major");
    expect(clsFindingSeverity(0.25)).toBe("critical");
  });
});
