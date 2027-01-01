import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initConfig } from "../../src/config/init.js";
import { loadConfig } from "../../src/config/load.js";

describe("eyeline.config.yaml", () => {
  it("scaffolds and reloads a constitution", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "eyeline-"));
    const created = await initConfig({ cwd, preset: "adobe-spectrum", primaryCta: "Save" });
    expect(created.created).toBe(true);
    expect(created.path.endsWith("eyeline.config.yaml")).toBe(true);
    const yaml = await readFile(created.path, "utf8");
    expect(yaml).toContain("preset: adobe-spectrum");
    const loaded = await loadConfig({ cwd });
    expect(loaded.config.preset).toBe("adobe-spectrum");
    expect(loaded.config.workflows[0]?.primary_cta).toBe("Save");
    expect(loaded.config.principles.some((principle) => principle.id === "attention.single-high")).toBe(true);
  });

  it("falls back to legacy ux.config.yaml", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "eyeline-legacy-"));
    await writeFile(
      path.join(cwd, "ux.config.yaml"),
      "version: 1\npreset: saas-dashboard\npersonas: []\nworkflows: []\n",
      "utf8",
    );
    const loaded = await loadConfig({ cwd });
    expect(loaded.config.preset).toBe("saas-dashboard");
    expect(loaded.configPath?.endsWith("ux.config.yaml")).toBe(true);
  });
});
