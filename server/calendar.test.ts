import { chromium } from "playwright";
import { test, expect } from "vitest";
import { createWebApp } from "./app.ts";

test.for([360, 1280])(
  "гость выбирает день и время по Москве при ширине %i",
  { timeout: 15000 },
  async (width, { onTestFinished }) => {
    const app = createWebApp({ now: () => new Date("2026-12-14T15:00:00Z") });
    onTestFinished(() => app.close());
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const browser = await chromium.launch();
    onTestFinished(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      timezoneId: "America/Los_Angeles",
      hasTouch: width === 360,
    });
    page.setDefaultTimeout(2500);
    await page.goto(url + "/booking");
    await page.getByRole("button", { name: "Консультация" }).click();
    await page.getByText("Московское время", { exact: false }).first().waitFor();
    await page.getByRole("button", { name: /14 декабря/ }).click();
    await page.getByText(/Выберите другой день/).waitFor();
    expect(await page.getByRole("button", { name: /19 декабря/ }).isDisabled()).toBe(true);
    await page.getByRole("button", { name: /15 декабря/ }).click();
    const slot = page.getByRole("radio", { name: "09:00" });
    await slot.check();
    expect(await slot.isChecked()).toBe(true);
    expect(await page.getByRole("radio", { name: "17:30" }).count()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole("button", { name: /16 декабря/ }).click();
    expect(await slot.isChecked()).toBe(false);
    await page.getByRole("button", { name: /Все типы встреч/ }).click();
    await page.getByRole("button", { name: "Знакомство" }).waitFor();
  },
);

test.for([360, 1280])(
  "гость исправляет данные и подтверждает запись при ширине %i",
  { timeout: 15000 },
  async (width, { onTestFinished }) => {
    const app = createWebApp({ now: () => new Date("2026-12-14T05:30:00Z") });
    onTestFinished(() => app.close());
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const browser = await chromium.launch();
    onTestFinished(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      timezoneId: "America/Los_Angeles",
    });
    page.setDefaultTimeout(2500);
    await page.goto(url + "/booking");
    await page.getByRole("button", { name: "Консультация" }).click();
    await page.getByRole("radio", { name: "09:00" }).check();
    await page.waitForFunction(
      () => document.querySelector("#guestName")!.getBoundingClientRect().bottom < innerHeight,
    );
    const submit = page.getByRole("button", { name: "Подтвердить запись" });
    await page.getByLabel("Имя", { exact: true }).fill("  ");
    await page.getByLabel("Электронная почта").fill("anna");
    await submit.click();
    await page.getByText("Укажите имя.").waitFor();
    await page.getByText("Проверьте адрес электронной почты.").waitFor();
    await page.getByLabel("Имя", { exact: true }).fill("Анна");
    await page.getByLabel("Электронная почта").fill("anna@example.org");
    await page.getByLabel(/Комментарий/).fill("До встречи");
    await submit.click();
    await page.getByRole("heading", { name: "Запись подтверждена" }).waitFor();
    const text = await page.locator(".calendar").innerText();
    for (const part of ["Консультация", "14 декабря", "09:00–09:30", "30 мин", "Московское время"])
      expect(text).toContain(part);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  },
);
