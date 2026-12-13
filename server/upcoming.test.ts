import { browserFixture } from "./fixtures/browser.ts";
import { test, expect } from "vitest";

import { createApp } from "./app.ts";
import { readJson } from "./contract.ts";
import type { EventType } from "../generated/sdk/index.ts";

test("расписание объединяет типы по времени и исключает встречи с момента начала", async ({
  onTestFinished,
}) => {
  let now = new Date("2026-12-14T05:30:00Z");
  const app = createApp({ now: () => now });
  onTestFinished(() => app.close());
  const url = await app.listen({ port: 0, host: "127.0.0.1" });
  const types: EventType[] = await readJson(await fetch(url + "/api/event-types"));
  async function upcoming() {
    const response = await fetch(url + "/api/bookings");
    expect(response.status).toBe(200);
    return readJson(response);
  }
  async function book(type: EventType, startsAt: string, comment?: string) {
    const response = await fetch(url + "/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventTypeId: type.id,
        startsAt,
        guestName: "Лена",
        guestEmail: "guest@example.org",
        comment,
      }),
    });
    expect(response.status).toBe(201);
    return readJson(response, "post");
  }
  expect(await upcoming()).toEqual([]);
  const later = await book(types[1], "2026-12-15T06:00:00Z", "Поговорим о проекте");
  const first = await book(types[0], "2026-12-14T06:00:00Z");
  const second = await book(types[2], "2026-12-14T06:15:00Z");
  expect(await upcoming()).toEqual([first, second, later]);
  now = new Date(first.startsAt);
  expect(await upcoming()).toEqual([second, later]);
  now = new Date("2026-12-14T06:30:00Z");
  expect(await upcoming()).toEqual([later]);
});

test.for([360, 1280])(
  "владелец видит запись гостя на новый тип после обновления при ширине %i",
  { timeout: 15000 },
  async (width, testContext) => {
    const { url, context } = await browserFixture(
      testContext,
      width,
      () => new Date("2026-12-14T05:30:00Z"),
    );
    const owner = await context.newPage();
    let resume!: () => void;
    const catalog = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await owner.route(
      "**/api/event-types",
      async (route) => {
        await catalog;
        await route.continue();
      },
      { times: 1 },
    );
    await owner.goto(url + "/admin");
    await owner.getByRole("status").waitFor();
    await owner.evaluate(() => document.fonts.ready);
    const link = owner.getByRole("link", { name: /Предстоящие встречи/ });
    const before = await link.boundingBox({ timeout: 1000 });
    resume();
    const schedule = owner.getByRole("region", { name: "Предстоящие встречи" });
    await schedule.getByText("Пока нет предстоящих встреч.").waitFor();
    expect(await link.boundingBox()).toEqual(before);
    await owner.getByLabel("Название").fill("Демо проекта");
    await owner.getByLabel("Описание").fill("Обзор прототипа");
    await owner.getByRole("button", { name: "Создать тип встречи" }).click();
    await owner.getByText("Тип встречи добавлен в каталог.").waitFor();

    const guest = await context.newPage();
    await guest.goto(url + "/booking");
    await guest.getByRole("button", { name: "Демо проекта" }).click();
    await guest.getByRole("radio", { name: "09:00" }).check();
    await guest.getByLabel("Имя", { exact: true }).fill("Лена");
    await guest.getByLabel("Электронная почта").fill("guest@example.org");
    await guest.getByLabel(/Комментарий/).fill("Покажу макет");
    await guest.getByRole("button", { name: "Подтвердить запись" }).click();
    await guest.getByRole("heading", { name: "Запись подтверждена" }).waitFor();

    await owner.reload();
    await schedule.getByText("Демо проекта").waitFor();
    const text = await schedule.innerText();
    for (const part of [
      "14 декабря",
      "09:00–09:30",
      "Московское время",
      "Лена",
      "guest@example.org",
      "Покажу макет",
    ])
      expect(text).toContain(part);
    expect(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  },
);
