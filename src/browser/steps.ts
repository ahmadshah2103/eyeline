import type { Page } from "playwright";

export async function applyReviewSteps(
  page: Page,
  clicks: string[] | undefined,
  waitFor: string | undefined,
  timeoutMs: number,
): Promise<void> {
  const steps = clicks ?? [];
  if (waitFor && steps.length === 0) {
    await page.waitForSelector(waitFor, { timeout: timeoutMs, state: "visible" });
  }
  for (const selector of steps) {
    const target = page.locator(selector).first();
    const visible = await target.isVisible().catch(() => false);
    if (!visible) {
      const appeared = await target
        .waitFor({ state: "visible", timeout: Math.min(timeoutMs, 1500) })
        .then(() => true)
        .catch(() => false);
      if (!appeared) {
        const destinationReady = waitFor ? await page.locator(waitFor).first().isVisible().catch(() => false) : false;
        if (destinationReady) continue;
        throw new Error(`Click target not visible: ${selector}`);
      }
    }
    try {
      await target.click({ timeout: Math.min(timeoutMs, 4000) });
    } catch {
      await target.evaluate((el) => {
        if (el instanceof HTMLElement) el.click();
      });
      await page.waitForTimeout(180);
    }
    await page.waitForTimeout(180);
  }
  if (waitFor && steps.length > 0) {
    await page.waitForSelector(waitFor, { timeout: timeoutMs, state: "visible" });
  }
}
