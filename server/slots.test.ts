import { test, expect } from "vitest";
import { createApp } from "./app.ts";
import { readJson } from "./contract.ts";
import type { Availability, EventType } from "../generated/sdk/index.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

async function start(now: () => Date, databasePath?: string) {
  const app = createApp({ now, databasePath });
  const url = await app.listen({ port: 0, host: "127.0.0.1" });
  const types: EventType[] = await readJson(await fetch(url + "/api/event-types"));
  async function available(type: EventType): Promise<Availability> {
    const response = await fetch(url + "/api/slots?eventTypeId=" + type.id);
    expect(response.status).toBe(200);
    return readJson(response);
  }
  return { app, url, types, available };
}

test("окно сдвигается в московскую полночь, выходные остаются без встреч", async ({
  onTestFinished,
}) => {
  let now = new Date("2026-12-13T20:59:59.999Z");
  const { app, types, available } = await start(() => now);
  onTestFinished(() => app.close());
  const sunday = await available(types[1]);
  expect(sunday).toMatchObject({
    timeZone: "Europe/Moscow",
    windowStartDate: "2026-12-13",
    windowEndDate: "2026-12-26",
  });
  expect(sunday.slots[0]).toEqual({
    startsAt: "2026-12-14T06:00:00.000Z",
    endsAt: "2026-12-14T06:30:00.000Z",
  });
  expect(sunday.slots.at(-1)?.startsAt).toBe("2026-12-25T14:30:00.000Z");
  expect(sunday.slots.some((s) => [0, 6].includes(new Date(s.startsAt).getUTCDay()))).toBe(false);
  now = new Date("2026-12-13T21:00:00Z");
  expect(await available(types[1])).toMatchObject({
    windowStartDate: "2026-12-14",
    windowEndDate: "2026-12-27",
  });
});

test("порог в 30 минут включён, шаг 15 минут, конец звонка не позже 18:00", async ({
  onTestFinished,
}) => {
  let now = new Date("2026-12-14T07:07:00Z");
  const { app, types, available } = await start(() => now);
  onTestFinished(() => app.close());
  const today = async (type: EventType) =>
    (await available(type)).slots.filter((s) => s.startsAt.startsWith("2026-12-14"));
  expect((await today(types[1])).slice(0, 2).map((s) => s.startsAt)).toEqual([
    "2026-12-14T07:45:00.000Z",
    "2026-12-14T08:00:00.000Z",
  ]);
  now = new Date("2026-12-14T07:15:00Z");
  const hour = await today(types[2]);
  expect(hour[0].startsAt).toBe("2026-12-14T07:45:00.000Z");
  expect(hour.at(-1)).toEqual({
    startsAt: "2026-12-14T14:00:00.000Z",
    endsAt: "2026-12-14T15:00:00.000Z",
  });
  now = new Date("2026-12-14T07:15:00.001Z");
  expect((await today(types[2]))[0].startsAt).toBe("2026-12-14T08:00:00.000Z");
});

test("запись другого типа с 10:00 до 11:00 исключает только пересекающиеся интервалы", async ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "slots-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "test.sqlite");
  const { app, types, available } = await start(() => new Date("2026-12-14T04:30:00Z"), file);
  onTestFinished(() => app.close());
  const db = new DatabaseSync(file);
  try {
    db.prepare(
      "INSERT INTO bookings(id,eventTypeId,startsAt,endsAt,guestName,guestEmail) VALUES(?,?,?,?,?,?)",
    ).run(
      randomUUID(),
      types[2].id,
      "2026-12-14T07:00:00.000Z",
      "2026-12-14T08:00:00.000Z",
      "Анна",
      "a@example.org",
    );
  } finally {
    db.close();
  }
  const result = await available(types[1]);
  expect(result.slots.slice(2, 4)).toEqual([
    { startsAt: "2026-12-14T06:30:00.000Z", endsAt: "2026-12-14T07:00:00.000Z" },
    { startsAt: "2026-12-14T08:00:00.000Z", endsAt: "2026-12-14T08:30:00.000Z" },
  ]);
  expect(JSON.stringify(result)).not.toContain("a@example.org");
});

test("нет идентификатора, неверный UUID и неизвестный тип встречи дают ошибки по контракту", async ({
  onTestFinished,
}) => {
  const { app, url } = await start(() => new Date());
  onTestFinished(() => app.close());
  for (const query of ["", "?eventTypeId=abc"]) {
    const response = await fetch(url + "/api/slots" + query);
    expect(response.status).toBe(400);
    expect(await readJson(response)).toMatchObject({ code: "INVALID_INPUT" });
  }
  const response = await fetch(url + "/api/slots?eventTypeId=" + randomUUID());
  expect(response.status).toBe(404);
  expect(await readJson(response)).toMatchObject({ code: "EVENT_TYPE_NOT_FOUND" });
});
