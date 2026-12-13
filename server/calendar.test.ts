import { browserFixture } from "./fixtures/browser.ts";

import { test, expect } from "vitest";

test.for([360, 1280])(
  "гость выбирает день и время по Москве при ширине %i",
  { timeout: 15000 },
  async (width, testContext) => {
    const { url, context } = await browserFixture(
      testContext,
      width,
      () => new Date("2026-12-14T15:00:00Z"),
    );
    const page = await context.newPage();
    await page.goto(url + "/booking");
    const consultation = page.getByRole("button", { name: "Консультация" });
    expect(
      await consultation.evaluate((button) => button.getBoundingClientRect().height),
    ).toBeGreaterThanOrEqual(44);
    await consultation.click();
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
  async (width, testContext) => {
    const { url, context } = await browserFixture(
      testContext,
      width,
      () => new Date("2026-12-14T05:30:00Z"),
    );
    const page = await context.newPage();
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

test.for([360, 1280])(
  "в московскую полночь календарь сдвигается и сохраняет данные гостя при ширине %i",
  { timeout: 15000 },
  async (width, testContext) => {
    let now = new Date("2026-12-14T20:59:30Z");
    const { url, context } = await browserFixture(testContext, width, () => now);
    const page = await context.newPage();
    await page.clock.install({ time: new Date("2026-12-13T09:00:00Z") });
    await page.goto(url + "/booking");
    await page.getByRole("button", { name: "Консультация" }).click();
    await page.getByRole("button", { name: /14 декабря/ }).waitFor();
    await page.getByRole("radio", { name: "09:00" }).check();
    const name = page.getByLabel("Имя", { exact: true });
    await name.fill("Анна");
    now = new Date("2026-12-14T21:00:00Z");
    if (width === 360) await page.route("**/api/slots?*", (route) => route.abort(), { times: 1 });
    await page.clock.fastForward(30000);
    if (width === 360) {
      const retry = page.getByRole("button", { name: "Повторить" });
      await retry.waitFor();
      expect(await name.inputValue()).toBe("Анна");
      expect(await page.getByRole("button", { name: "Подтвердить запись" }).isDisabled()).toBe(
        true,
      );
      await retry.click();
    }
    await page.getByRole("button", { name: /28 декабря/ }).waitFor();
    expect(await page.getByRole("button", { name: /14 декабря/ }).count()).toBe(0);
    expect(await name.inputValue()).toBe("Анна");
    expect(await page.getByRole("radio", { name: "09:00" }).isChecked()).toBe(true);
  },
);

test(
  "при истечении времени записи гость выбирает другой интервал без повторного ввода",
  { timeout: 15000 },
  async (testContext) => {
    let now = new Date("2026-12-14T05:30:00Z");
    const { url, context } = await browserFixture(testContext, 390, () => now);
    const page = await context.newPage();
    await page.goto(url + "/booking");
    await page.getByRole("button", { name: "Консультация" }).click();
    const expired = page.getByRole("radio", { name: "09:00" });
    await expired.check();
    const name = page.getByLabel("Имя", { exact: true });
    const email = page.getByLabel("Электронная почта");
    const comment = page.getByLabel(/Комментарий/);
    await name.fill("Анна");
    await email.fill("anna@example.org");
    await comment.fill("До встречи");
    now = new Date("2026-12-14T05:31:00Z");
    const submit = page.getByRole("button", { name: "Подтвердить запись" });
    await submit.click();
    await page.getByText(/Выберите другое время встречи/).waitFor();
    const next = page.getByRole("radio", { name: "09:15" });
    await next.waitFor({ state: "attached" });
    expect(await expired.count()).toBe(0);
    expect(await page.getByRole("radio", { checked: true }).count()).toBe(0);
    expect(await submit.isVisible()).toBe(false);
    await next.check();
    expect(await name.inputValue()).toBe("Анна");
    expect(await email.inputValue()).toBe("anna@example.org");
    expect(await comment.inputValue()).toBe("До встречи");
    await submit.click();
    await page.getByRole("heading", { name: "Запись подтверждена" }).waitFor();
  },
);
