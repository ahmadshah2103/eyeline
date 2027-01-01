import { existsSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { installDeepDom } from "./deep.js";

export interface BrowserSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  launchMs: number;
}

const SYSTEM_CHROME = ["/usr/bin/google-chrome", "/usr/local/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

export async function launchSession(
  viewport: { width: number; height: number },
  options: { colorScheme?: "light" | "dark"; reducedMotion?: boolean } = {},
): Promise<BrowserSession> {
  const started = Date.now();
  const executablePath =
    process.env.EYELINE_CHROME_PATH ?? process.env.UX_CRITIC_CHROME_PATH ?? SYSTEM_CHROME.find((candidate) => existsSync(candidate));
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu"],
  });
  const mobile = viewport.width <= 480;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    javaScriptEnabled: true,
    bypassCSP: true,
    colorScheme: options.colorScheme ?? "light",
    reducedMotion: options.reducedMotion ? "reduce" : "no-preference",
    hasTouch: mobile,
    userAgent: mobile
      ? "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
      : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "en-US",
  });
  const page = await context.newPage();
  await installDeepDom(page);
  page.setDefaultTimeout(15_000);
  return { browser, context, page, launchMs: Date.now() - started };
}

export async function closeSession(session: BrowserSession): Promise<void> {
  await session.context.close().catch(() => undefined);
  await session.browser.close().catch(() => undefined);
}
