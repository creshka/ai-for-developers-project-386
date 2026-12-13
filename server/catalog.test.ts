import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJson } from "./contract.ts";
import { test, expect } from "vitest";
import { createApp, type AppOptions } from "./app.ts";

async function getCatalog(options: AppOptions = {}) {
  const app = createApp(options);
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const response = await fetch(url + "/api/event-types");
    expect(response.status).toBe(200);
    return await readJson(response);
  } finally {
    await app.close();
  }
}

test("после перезапуска сохраняются типы встреч и их идентификаторы", async ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "slotly-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const databasePath = join(dir, "test.sqlite");
  const first = await getCatalog({ databasePath });
  expect(first).toEqual(
    [
      ["Знакомство", 15],
      ["Консультация", 30],
      ["Подробное обсуждение", 60],
    ].map(([title, durationMinutes]) => ({
      title,
      durationMinutes,
      description: expect.stringMatching(/\S/),
      id: expect.any(String),
    })),
  );
  expect(await getCatalog({ databasePath })).toEqual(first);
});

test("пустой каталог возвращается как массив", async () => {
  expect(await getCatalog({ seed: false })).toEqual([]);
});

test("ошибка сервера не раскрывает технические подробности", async () => {
  const app = createApp();
  app.addHook("preHandler", async () => {
    throw new Error("SQLITE_ERROR");
  });
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const response = await fetch(url + "/api/event-types");
    expect(response.status).toBe(500);
    expect(await readJson(response)).toEqual({
      code: "INTERNAL_ERROR",
      message: "Ошибка сервера. Попробуйте позже.",
    });
  } finally {
    await app.close();
  }
});
