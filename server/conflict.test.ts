import { chromium, type Page } from "playwright";
import { expect, test } from "vitest";
import { createWebApp } from "./app.ts";

const conflictMessage = "Это время уже заняли. Пожалуйста, выберите другое";

test.for([360, 1280])(
  "второй гость меняет день после конфликта без повторного ввода данных при ширине %i",
  { timeout: 20000 },
  async (width, { onTestFinished }) => {
    // At 16:30 Moscow only one hour-long meeting still fits today.
    const app = createWebApp({ now: () => new Date("2026-12-14T13:30:00Z") });
    onTestFinished(() => app.close());
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const browser = await chromium.launch();
    onTestFinished(() => browser.close());
    async function guest(name: string, email: string) {
      const page = await browser.newPage({
        viewport: { width, height: 820 },
        hasTouch: width === 360,
      });
      page.setDefaultTimeout(4000);
      await page.goto(url + "/booking");
      await page.getByRole("button", { name: "Подробное обсуждение" }).click();
      await page.getByRole("radio", { name: "17:00" }).check();
      await page.getByLabel("Имя", { exact: true }).fill(name);
      await page.getByLabel("Электронная почта").fill(email);
      await page.getByLabel(/Комментарий/).fill("Обсудим проект");
      return page;
    }
    const submit = (page: Page) => page.getByRole("button", { name: "Подтвердить запись" }).click();
    const first = await guest("Анна", "anna@example.org");
    const second = await guest("Иван", "ivan@example.org");
    await submit(first);
    await first.getByText("Запись подтверждена").waitFor();
    if (width === 360) {
      // Losing the connection during refresh must not wipe the form either.
      await second.route("**/api/slots?*", (route) => route.abort(), { times: 1 });
    }
    await submit(second);
    const alert = second.getByText(conflictMessage, { exact: true });
    await alert.waitFor();
    if (width === 360) await second.getByRole("button", { name: "Повторить" }).click();
    await second.getByText(/Выберите другой день/).waitFor();
    expect(await second.getByRole("radio").count()).toBe(0);
    expect(
      await alert.evaluate(
        (el) =>
          el.getBoundingClientRect().top >= 0 &&
          el.getBoundingClientRect().bottom <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await second.getByRole("button", { name: /15 декабря/ }).click();
    expect(await second.getByRole("radio", { checked: true }).count()).toBe(0);
    await second.getByRole("radio", { name: "09:00" }).check();
    expect(await alert.count()).toBe(0);
    expect(await second.getByLabel("Имя", { exact: true }).inputValue()).toBe("Иван");
    expect(await second.getByLabel("Электронная почта").inputValue()).toBe("ivan@example.org");
    expect(await second.getByLabel(/Комментарий/).inputValue()).toBe("Обсудим проект");
    await submit(second);
    await second.getByText("Запись подтверждена").waitFor();
    await second.getByText(/15 декабря.*09:00–10:00/).waitFor();
  },
);
