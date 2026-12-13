import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "./app.ts";
import { readJson } from "./contract.ts";
import type { Availability, EventType } from "../generated/sdk/index.ts";

const now = () => new Date("2026-12-14T06:30:00Z");
async function start(databasePath?: string) {
  const app = createApp({ now, databasePath });
  const url = await app.listen({ port: 0, host: "127.0.0.1" });
  const types: EventType[] = await readJson(await fetch(url + "/api/event-types"));
  const input = {
    eventTypeId: types[1].id,
    startsAt: "2026-12-14T10:00:00+03:00",
    guestName: "Анна",
    guestEmail: "anna@example.org",
  };
  async function book(changes: Record<string, unknown> = {}) {
    const response = await fetch(url + "/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, ...changes }),
    });
    return { status: response.status, data: await readJson(response, "post") };
  }
  async function slots(): Promise<Availability> {
    return readJson(await fetch(url + "/api/slots?eventTypeId=" + input.eventTypeId));
  }
  return { app, url, types, input, slots, book };
}

test("после перезапуска подтверждённая запись занимает полчаса с 10:00 по Москве", async ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "booking-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "test.sqlite");
  const { app, input, book } = await start(file);
  const response = await book({ comment: "Обсудим проект" }).finally(() => app.close());
  expect(response).toEqual({
    status: 201,
    data: {
      ...input,
      id: expect.any(String),
      startsAt: "2026-12-14T07:00:00.000Z",
      endsAt: "2026-12-14T07:30:00.000Z",
      comment: "Обсудим проект",
    },
  });
  const restarted = await start(file);
  onTestFinished(() => restarted.app.close());
  expect(await readJson(await fetch(restarted.url + "/api/bookings"))).toEqual([response.data]);
  expect((await restarted.slots()).slots[0].startsAt).toBe("2026-12-14T07:30:00.000Z");
});

test("ошибки ввода и неизвестный тип не занимают время", async ({ onTestFinished }) => {
  const { app, book, slots } = await start();
  onTestFinished(() => app.close());
  const before = await slots();
  for (const changes of [
    { guestName: "  " },
    { guestEmail: "anna" },
    { guestEmail: "bad..user@example.org" },
    { guestEmail: undefined },
    { eventTypeId: "wrong" },
    ...[
      "2026-12-14T07:00:00",
      "2026-11-44T07:00:00Z",
      "2026-12-14T07:00:00.0001Z",
      "2026-12-14T06:45:00Z",
      "2026-12-14T07:03:00Z",
      "2026-12-14T14:45:00Z",
      "2026-12-19T07:00:00Z",
      "2026-12-28T07:00:00Z",
    ].map((startsAt) => ({ startsAt })),
  ]) {
    expect(await book(changes), JSON.stringify(changes)).toMatchObject({
      status: 400,
      data: { code: "INVALID_INPUT", field: Object.keys(changes)[0] },
    });
  }
  expect(await book({ eventTypeId: "105a6029-c689-49b3-80ca-23eefb3748d5" })).toMatchObject({
    status: 404,
    data: { code: "EVENT_TYPE_NOT_FOUND" },
  });
  expect(await slots()).toEqual(before);
});

test("пересечение с записью другого типа даёт 409, примыкание допустимо", async ({
  onTestFinished,
}) => {
  const { app, book, types } = await start();
  onTestFinished(() => app.close());
  expect((await book()).status).toBe(201);
  expect(await book({ eventTypeId: types[2].id, startsAt: "2026-12-14T07:15:00Z" })).toMatchObject({
    status: 409,
    data: { code: "SLOT_CONFLICT" },
  });
  expect((await book({ startsAt: "2026-12-14T07:30:00Z" })).status).toBe(201);
});

test.for(["event-types", "bookings"])(
  "пустой POST /api/%s возвращает ошибку ввода",
  async (path, { onTestFinished }) => {
    const { app, url } = await start();
    onTestFinished(() => app.close());
    const response = await fetch(url + "/api/" + path, { method: "POST" });
    expect(response.status).toBe(400);
    expect(await readJson(response, "post")).toMatchObject({ code: "INVALID_INPUT" });
  },
);

test("регистр UUID не меняет тип встречи в расписании и записи", async ({ onTestFinished }) => {
  const { app, url, input, slots, book } = await start();
  onTestFinished(() => app.close());
  const eventTypeId = input.eventTypeId.toUpperCase();
  const response = await fetch(url + "/api/slots?eventTypeId=" + eventTypeId);
  expect(response.status).toBe(200);
  expect(await readJson(response)).toEqual(await slots());
  expect(await book({ eventTypeId })).toMatchObject({
    status: 201,
    data: { eventTypeId: input.eventTypeId },
  });
  expect((await book()).status).toBe(409);
});

test("пустой POST на неизвестный маршрут сохраняет 404", async ({ onTestFinished }) => {
  const { app, url } = await start();
  onTestFinished(() => app.close());
  const response = await fetch(url + "/api/unknown", { method: "POST" });
  expect(response.status).toBe(404);
});
