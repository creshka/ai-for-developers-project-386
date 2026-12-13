import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyRequest, FastifyReply } from "fastify";
import type { Booking, NewBooking } from "../generated/sdk/index.ts";
import { schedule } from "./slots.ts";

export function bookings(db: DatabaseSync, now: () => Date) {
  db.exec("PRAGMA busy_timeout = 5000");
  const insert = db.prepare(
    "INSERT INTO bookings(id,eventTypeId,startsAt,endsAt,guestName,guestEmail,comment) VALUES(?,?,?,?,?,?,?)",
  );
  const upcoming = db.prepare(
    "SELECT id,eventTypeId,startsAt,endsAt,guestName,guestEmail,comment FROM bookings WHERE startsAt > ? ORDER BY startsAt",
  );
  return {
    async listBookings() {
      return upcoming
        .all(now().toISOString())
        .map(({ comment, ...booking }) => (comment === null ? booking : { ...booking, comment }));
    },
    async createBooking(request: FastifyRequest<{ Body: NewBooking }>, reply: FastifyReply) {
      const { eventTypeId, startsAt, guestName, guestEmail, comment } = request.body;
      // Date truncates sub-millisecond fractions. Never round a request onto the grid.
      if (
        !/T\d{2}:\d{2}:00(?:\.0+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(startsAt) ||
        !Number.isFinite(Date.parse(startsAt))
      ) {
        return reply
          .code(400)
          .send({ code: "INVALID_INPUT", field: "startsAt", message: "Проверьте время встречи." });
      }
      db.exec("BEGIN IMMEDIATE");
      let committed = false;
      try {
        const result = schedule(db, eventTypeId, now());
        if (!result) {
          return reply
            .code(404)
            .send({ code: "EVENT_TYPE_NOT_FOUND", message: "Тип встречи не найден." });
        }
        const utc = new Date(startsAt).toISOString();
        const slot = result.candidates.find((candidate) => candidate.startsAt === utc);
        if (!slot) {
          return reply.code(400).send({
            code: "INVALID_INPUT",
            field: "startsAt",
            message: "Выберите другое время встречи.",
          });
        }
        if (!result.availability.slots.includes(slot)) {
          return reply.code(409).send({
            code: "SLOT_CONFLICT",
            message: "Это время уже заняли. Пожалуйста, выберите другое",
          });
        }
        const booking: Booking = {
          id: randomUUID(),
          eventTypeId,
          ...slot,
          guestName,
          guestEmail,
          comment,
        };
        insert.run(
          booking.id,
          eventTypeId,
          slot.startsAt,
          slot.endsAt,
          guestName,
          guestEmail,
          comment ?? null,
        );
        db.exec("COMMIT");
        committed = true;
        return reply.code(201).send(booking);
      } finally {
        if (!committed) db.exec("ROLLBACK");
      }
    },
  };
}
