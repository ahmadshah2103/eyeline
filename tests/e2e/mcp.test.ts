import { spawn } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("MCP stdio server", () => {
  it("lists ux_context, ux_review, ux_compare, and ux_init_config", async () => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/cli.ts", "mcp"], {
      cwd: path.resolve("."),
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses: unknown[] = [];
    let buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          responses.push(JSON.parse(line));
        } catch {
          // MCP may emit framed JSON; ignore non-JSON lines.
        }
      }
    });

    const send = (payload: unknown) => {
      child.stdin.write(`${JSON.stringify(payload)}\n`);
    };

    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "eyeline-test", version: "2.0.0" },
      },
    });

    await waitFor(() => responses.some((item) => isRpc(item) && item.id === 1), 8000);
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    await waitFor(() => responses.some((item) => isRpc(item) && item.id === 2), 8000);

    const listed = responses.find((item) => isRpc(item) && item.id === 2) as {
      result?: { tools?: Array<{ name: string }> };
    };
    const names = (listed.result?.tools ?? []).map((tool) => tool.name).sort();
    child.kill();
    expect(names).toEqual(["ux_compare", "ux_context", "ux_flow", "ux_init_config", "ux_nav_graph", "ux_review"]);
  });
});

function isRpc(value: unknown): value is { id?: number } {
  return Boolean(value && typeof value === "object" && "id" in value);
}

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting for MCP response");
}
