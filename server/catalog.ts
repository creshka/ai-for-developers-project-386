import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyRequest, FastifyReply } from "fastify";
import type { NewEventType, EventType, ListEventTypesResponse } from "../generated/sdk/index.ts";

const examples: NewEventType[] = [
  {
    title: "Знакомство",
    description: "Познакомимся и решим, чем можем быть полезны друг другу.",
    durationMinutes: 15,
  },
  {
    title: "Консультация",
    description: "Разберём ваш вопрос и наметим следующие шаги.",
    durationMinutes: 30,
  },
  {
    title: "Подробное обсуждение",
    description: "Обсудим детали проекта, сравним варианты и составим план работы.",
    durationMinutes: 60,
  },
];

function initializeCatalog(db: DatabaseSync, seed: boolean) {
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='event_types'").get())
    return;
  db.exec(`CREATE TABLE event_types (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
    durationMinutes INTEGER NOT NULL CHECK(durationMinutes BETWEEN 15 AND 120 AND durationMinutes % 15 = 0)
  ) STRICT`);
  if (!seed) return;
  const create = eventWriter(db);
  for (const type of examples) create(type);
}

function eventWriter(db: DatabaseSync) {
  const insert = db.prepare(
    "INSERT INTO event_types (id,title,description,durationMinutes) VALUES (?,?,?,?)",
  );
  return ({ title, description, durationMinutes }: NewEventType): EventType => {
    const id = randomUUID();
    insert.run(id, title, description, durationMinutes);
    return { id, title, description, durationMinutes };
  };
}

export function catalog(db: DatabaseSync, seed: boolean) {
  db.exec("BEGIN IMMEDIATE");
  try {
    initializeCatalog(db, seed);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  const create = eventWriter(db);
  const list = db.prepare(
    "SELECT id,title,description,durationMinutes FROM event_types ORDER BY rowid",
  );
  return {
    async createEventType(request: FastifyRequest<{ Body: NewEventType }>, reply: FastifyReply) {
      return reply.code(201).send(create(request.body));
    },
    async listEventTypes(): Promise<ListEventTypesResponse> {
      return list.all() as EventType[];
    },
  };
}
