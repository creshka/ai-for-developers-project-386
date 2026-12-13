import { bookings } from "./bookings.ts";
import { slots } from "./slots.ts";
import { DatabaseSync } from "node:sqlite";
import glue from "fastify-openapi-glue";
import { catalog } from "./catalog.ts";
import specification from "../generated/openapi.json" with { type: "json" };
import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyError } from "fastify";

export interface AppOptions {
  databasePath?: string;
  seed?: boolean;
  now?: () => Date;
}

export function createApp({
  databasePath = ":memory:",
  seed = true,
  now = () => new Date(),
}: AppOptions = {}) {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  const db = new DatabaseSync(databasePath);
  app.addHook("onClose", async () => db.close());
  app.setErrorHandler<FastifyError>((error, _request, reply) => {
    if (
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number" &&
      error.statusCode < 500
    ) {
      if (error.statusCode === 400) {
        const issue = error.validation?.[0];
        const field = issue?.params.missingProperty ?? issue?.instancePath.split("/")[1];
        return reply
          .code(400)
          .send({ code: "INVALID_INPUT", message: "Проверьте введённые данные.", field });
      }
      return reply.send(error);
    }
    return reply
      .code(500)
      .send({ code: "INTERNAL_ERROR", message: "Ошибка сервера. Попробуйте позже." });
  });
  app.register(glue, {
    specification,
    serviceHandlers: { ...catalog(db, seed), ...slots(db, now), ...bookings(db, now) },
  });
  app.get("/api/health", async () => ({ status: "ok" }));
  return app;
}

export function createWebApp(options?: AppOptions) {
  const app = createApp(options);
  app.register(fastifyStatic, {
    root: fileURLToPath(new URL("../dist/", import.meta.url)),
  });
  app.get("/admin", (_, reply) => reply.sendFile("index.html"));
  app.get("/booking", (_, reply) => reply.sendFile("index.html"));
  return app;
}
