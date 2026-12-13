import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect } from "vitest";
import type { EventType } from "../generated/sdk/index.ts";
import { createApp } from "./app.ts";
import { readJson } from "./contract.ts";

const instant = "2026-12-14T05:30:00Z";
const now = () => new Date(instant);
async function post(url: string, body: object) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await readJson(response, "post") };
}
function book(url: string, eventTypeId: string, time: string, guestName = "Анна") {
  return post(url + "/api/bookings", {
    eventTypeId,
    startsAt: "2026-12-14T" + time + ":00+03:00",
    guestName,
    guestEmail: "guest@example.org",
  });
}

test.for(["совпадение", "частичное пересечение"])(
  "одна запись при конкуренции двух серверов — %s",
  async (scenario, { onTestFinished }) => {
    const dir = mkdtempSync(join(tmpdir(), "slotly-race-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const databasePath = join(dir, "test.sqlite");
    const app = createApp({ databasePath, now });
    onTestFinished(() => app.close());
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const types: EventType[] = await readJson(await fetch(url + "/api/event-types"));
    // Separate event loops let the synchronous SQLite transactions actually compete.
    const child = fork(
      new URL("./fixtures/concurrent-server.ts", import.meta.url),
      [databasePath, instant],
      { execArgv: ["--import", "tsx"] },
    );
    onTestFinished(async () => {
      if (child.connected) child.disconnect();
      if (child.exitCode === null && child.signalCode === null) await once(child, "exit");
    });
    const [other] = await once(child, "message");
    const same = scenario === "совпадение";
    const responses = await Promise.all([
      book(url, types[2].id, "10:00"),
      book(other, same ? types[2].id : types[1].id, same ? "10:00" : "10:45", "Иван"),
    ]);
    responses.sort((a, b) => a.status - b.status);
    expect(responses.map((r) => r.status)).toEqual([201, 409]);
    expect(responses[1].data.code).toBe("SLOT_CONFLICT");
    expect(await readJson(await fetch(url + "/api/bookings"))).toEqual([responses[0].data]);
  },
);

test("к встрече 10:00–11:00 можно примыкать с обеих сторон, но нельзя пересекаться", async ({
  onTestFinished,
}) => {
  const app = createApp({ now });
  onTestFinished(() => app.close());
  const url = await app.listen({ port: 0, host: "127.0.0.1" });
  const [, half, hour]: EventType[] = await readJson(await fetch(url + "/api/event-types"));
  const { data: long } = await post(url + "/api/event-types", {
    title: "Два часа",
    description: "Длинная встреча",
    durationMinutes: 120,
  });
  expect((await book(url, hour.id, "10:00")).status).toBe(201);
  for (const [id, time] of [
    [hour.id, "10:00"],
    [half.id, "10:15"],
    [long.id, "09:30"],
    [hour.id, "09:30"],
    [hour.id, "10:30"],
  ]) {
    expect(await book(url, id, time), time).toMatchObject({
      status: 409,
      data: { code: "SLOT_CONFLICT" },
    });
  }
  for (const time of ["09:30", "11:00"]) expect((await book(url, half.id, time)).status).toBe(201);
});
