import { chromium } from "playwright";
import type { TestContext } from "vitest";
import { createWebApp } from "../app.ts";

export async function browserFixture(
  { onTestFinished }: TestContext,
  width: number,
  now: () => Date,
) {
  const app = createWebApp({ now });
  onTestFinished(() => app.close());
  const url = await app.listen({ port: 0, host: "127.0.0.1" });
  const browser = await chromium.launch();
  onTestFinished(() => browser.close());
  const context = await browser.newContext({
    viewport: { width, height: 820 },
    timezoneId: "America/Los_Angeles",
    hasTouch: width === 360,
  });
  context.setDefaultTimeout(4000);
  return { url, context };
}
