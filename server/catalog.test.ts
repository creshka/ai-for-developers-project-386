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

function postType(url: string, input: unknown) {
  return fetch(url + "/api/event-types", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

test("новые типы на 15 и 120 минут сохраняются с идентификаторами сервера", async ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "slotly-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const options = { databasePath: join(dir, "test.sqlite"), seed: false };
  const app = createApp(options);
  const created = [];
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    for (const durationMinutes of [15, 120]) {
      const input = { title: "Разбор", description: "Обсудим проект", durationMinutes };
      const response = await postType(url, input);
      expect(response.status).toBe(201);
      const event = await readJson(response, "post");
      expect(event).toEqual({ ...input, id: expect.any(String) });
      created.push(event);
    }
  } finally {
    await app.close();
  }
  expect(await getCatalog(options)).toEqual(created);
});

test("неверный ввод указывает на поле и не меняет каталог", async () => {
  const app = createApp({ seed: false });
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    for (const [field, values] of Object.entries({
      title: [undefined, "  "],
      description: [undefined, ""],
      durationMinutes: [undefined, 0, 16, 30.5, 135, "15"],
    })) {
      for (const value of values) {
        const response = await postType(url, {
          title: "Разбор",
          description: "Вопросы",
          durationMinutes: 30,
          [field]: value,
        });
        expect(response.status).toBe(400);
        expect(await readJson(response, "post")).toMatchObject({
          code: "INVALID_INPUT",
          field,
          message: expect.stringMatching(/\S/),
        });
      }
    }
    expect(await readJson(await fetch(url + "/api/event-types"))).toEqual([]);
  } finally {
    await app.close();
  }
});
