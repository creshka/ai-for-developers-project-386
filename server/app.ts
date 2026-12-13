import { bookings } from "./bookings.ts";
import { slots } from "./slots.ts";
import { DatabaseSync } from "node:sqlite";
import glue from "fastify-openapi-glue";
import { catalog, initializeCatalog } from "./catalog.ts";
import specification from "../generated/openapi.json" with { type: "json" };
import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyError } from "fastify";

export interface AppOptions {
  databasePath?: string;
  seed?: boolean;
  now?: () => Date;
}

function initializeDatabase(db: DatabaseSync, seed: boolean) {
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("BEGIN IMMEDIATE");
  try {
    initializeCatalog(db, seed);
    db.exec(`CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, eventTypeId TEXT NOT NULL REFERENCES event_types(id),
      startsAt TEXT NOT NULL, endsAt TEXT NOT NULL CHECK(endsAt > startsAt),
      guestName TEXT NOT NULL, guestEmail TEXT NOT NULL, comment TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS bookings_start ON bookings(startsAt);`);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createApp({
  databasePath = ":memory:",
  seed = true,
  now = () => new Date(),
}: AppOptions = {}) {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  const db = new DatabaseSync(databasePath);
  initializeDatabase(db, seed);
  app.addHook("onClose", async () => db.close());
  app.addHook("preValidation", async (request, reply) => {
    if (request.method === "POST" && request.routeOptions.schema?.body && request.body == null) {
      return reply
        .code(400)
        .send({ code: "INVALID_INPUT", message: "Передайте данные в формате JSON." });
    }
  });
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
    serviceHandlers: { ...catalog(db), ...slots(db, now), ...bookings(db, now) },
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
