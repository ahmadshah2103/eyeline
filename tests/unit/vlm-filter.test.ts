import { describe, expect, it } from "vitest";
import { presetConfig } from "../../src/config/presets.js";
import { filterVlmFindings } from "../../src/vlm/filter.js";
import type { Mark } from "../../src/types.js";

const marks: Mark[] = [
  {
    mark_id: 3,
    selector: "#cta",
    bbox: { x: 10, y: 10, width: 80, height: 32 },
    name: "Continue",
    role: "button",
    interactive: true,
    attention: 0.8,
    attention_tier: "high",
  },
];

describe("VLM finding filter", () => {
  it("drops findings that lack a real mark_id or principle_id", () => {
    const config = presetConfig("linear-minimal");
    const result = filterVlmFindings({
      raw: [
        { mark_id: 99, principle_id: "attention.single-high", severity: "major", evidence: "ghost" },
        { mark_id: 3, principle_id: "not-a-principle", severity: "major", evidence: "unknown principle" },
        { mark_id: 3, principle_id: "attention.single-high", severity: "major", evidence: "cited [#3]" },
      ],
      marks,
      config,
      persona: config.personas[0] ?? null,
      workflow: config.workflows[0] ?? null,
      viewport: "desktop",
    });
    expect(result.dropped).toBe(2);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.mark_id).toBe(3);
    expect(result.findings[0]?.resolution_options.length).toBeGreaterThan(0);
    expect(result.findings[0]?.user_impact.length).toBeGreaterThan(10);
  });
});
