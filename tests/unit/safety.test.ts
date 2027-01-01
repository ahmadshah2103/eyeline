import { describe, expect, it } from "vitest";
import path from "node:path";
import { isPrivateIp, resolveTarget } from "../../src/safety/target.js";

describe("target safety", () => {
  it("allows local HTML fixtures", async () => {
    const file = path.resolve("tests/fixtures/good/index.html");
    const resolved = await resolveTarget(file, { cwd: process.cwd() });
    expect(resolved.kind).toBe("file");
    expect(resolved.href.startsWith("file:")).toBe(true);
  });

  it("allows localhost URLs", async () => {
    const resolved = await resolveTarget("http://127.0.0.1:4173/app");
    expect(resolved.kind).toBe("local");
  });

  it("treats remote .html URLs as pages rather than local files", async () => {
    const resolved = await resolveTarget("https://example.com/docs/index.html");
    expect(resolved.kind).toBe("remote");
    expect(resolved.href).toBe("https://example.com/docs/index.html");
  });

  it("blocks private remote addresses", async () => {
    expect(isPrivateIp("10.0.0.8")).toBe(true);
    expect(isPrivateIp("192.168.1.9")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
    await expect(resolveTarget("http://192.168.0.20/admin")).rejects.toThrow(/private/i);
  });

  it("rejects non-html files", async () => {
    await expect(resolveTarget("package.json")).rejects.toThrow(/html/i);
  });
});
