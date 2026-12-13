import { expect, test } from "vitest";
import { createApp } from "./app.ts";

test("сервер запускается и отвечает на GET /api/health", async () => {
  const app = createApp();
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const response = await fetch(url + "/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});
