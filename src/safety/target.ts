import { lookup } from "node:dns/promises";
import { realpath, stat } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface ResolvedTarget {
  href: string;
  display: string;
  kind: "file" | "local" | "remote";
}

const BLOCKED_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.google.com",
  "instance-data",
]);

export async function resolveTarget(
  raw: string,
  options: { cwd?: string; allowRemote?: boolean } = {},
): Promise<ResolvedTarget> {
  const cwd = options.cwd ?? process.cwd();
  const allowRemote = options.allowRemote ?? true;
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Target URL or HTML file is required.");

  let url: URL | null;
  try {
    url = new URL(trimmed);
  } catch {
    url = null;
  }

  if (!url || (url.protocol !== "http:" && url.protocol !== "https:" && url.protocol !== "file:")) {
    if (looksLikeFilePath(trimmed) || !url) return resolveFileTarget(trimmed, cwd);
  }

  if (!url) {
    return resolveFileTarget(trimmed, cwd);
  }

  if (url.protocol === "file:") {
    return resolveFileTarget(url, cwd);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol: ${url.protocol}`);
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (BLOCKED_HOSTS.has(hostname)) {
    throw new Error(`Blocked host: ${hostname}`);
  }

  if (isLoopbackHost(hostname)) {
    return { href: url.href, display: url.href, kind: "local" };
  }

  if (!allowRemote) {
    throw new Error(`Remote URL blocked by policy: ${url.href}`);
  }

  await assertPublicHost(hostname);
  return { href: url.href, display: url.href, kind: "remote" };
}

function looksLikeFilePath(value: string): boolean {
  return (
    value.startsWith("/") ||
    value.startsWith("./") ||
    value.startsWith("../") ||
    value.endsWith(".html") ||
    value.endsWith(".htm") ||
    /^[A-Za-z]:[\\/]/.test(value)
  );
}

async function resolveFileTarget(input: string | URL, cwd: string): Promise<ResolvedTarget> {
  const filePath =
    typeof input === "string"
      ? path.resolve(cwd, input)
      : path.resolve(decodeURIComponent(input.pathname));
  const real = await realpath(filePath);
  const info = await stat(real);
  if (!info.isFile()) {
    throw new Error(`HTML target is not a file: ${real}`);
  }
  const ext = path.extname(real).toLowerCase();
  if (ext !== ".html" && ext !== ".htm") {
    throw new Error(`Only .html/.htm files are allowed: ${real}`);
  }
  return {
    href: pathToFileURL(real).href,
    display: real,
    kind: "file",
  };
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "0:0:0:0:0:0:0:1";
}

async function assertPublicHost(hostname: string): Promise<void> {
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error(`Blocked private address: ${hostname}`);
    }
    return;
  }

  const records = await lookup(hostname, { all: true });
  if (records.length === 0) {
    throw new Error(`Unable to resolve host: ${hostname}`);
  }
  for (const record of records) {
    if (isPrivateIp(record.address) || isLoopbackHost(record.address)) {
      throw new Error(`Blocked host resolving to private address: ${hostname} -> ${record.address}`);
    }
  }
}

export function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const normalized = ip.toLowerCase();
    return (
      normalized === "::1" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80") ||
      normalized.startsWith("::ffff:127.") ||
      normalized.startsWith("::ffff:10.") ||
      normalized.startsWith("::ffff:192.168.") ||
      normalized.startsWith("::ffff:169.254.")
    );
  }
  const parts = ip.split(".").map((part) => Number(part));
  const [a, b] = parts;
  if (a === undefined || b === undefined) return true;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}
