import type { FastifyRequest, FastifyReply } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Availability, ListSlotsData, Slot } from "../generated/sdk/index.ts";

const horizonDays = 14;
const minute = 60_000;
const day = 1440 * minute;
const moscowDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" });

export function schedule(db: DatabaseSync, requestedId: string, now: Date) {
  const eventTypeId = requestedId.toLowerCase();
  const type = db.prepare("SELECT durationMinutes FROM event_types WHERE id=?").get(eventTypeId);
  if (!type) return;
  const duration = Number(type.durationMinutes) * minute;
  const windowStartDate = moscowDate.format(now);
  const firstDay = Date.parse(windowStartDate + "T00:00:00+03:00");
  const candidates: Slot[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const midnight = firstDay + i * day;
    const opening = midnight + 9 * 60 * minute;
    if ([0, 6].includes(new Date(opening).getUTCDay())) continue;
    const closing = midnight + 18 * 60 * minute;
    for (let start = opening; start + duration <= closing; start += 15 * minute) {
      if (start < now.getTime() + 30 * minute) continue;
      candidates.push({
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + duration).toISOString(),
      });
    }
  }
  const busy = db
    .prepare("SELECT startsAt,endsAt FROM bookings WHERE startsAt < ? AND endsAt > ?")
    .all(
      new Date(firstDay + horizonDays * day).toISOString(),
      new Date(firstDay).toISOString(),
    ) as Slot[];
  const free = candidates.filter(
    (slot) =>
      !busy.some((existing) => slot.startsAt < existing.endsAt && slot.endsAt > existing.startsAt),
  );
  const availability: Availability = {
    timeZone: "Europe/Moscow",
    windowStartDate,
    windowEndDate: moscowDate.format(firstDay + (horizonDays - 1) * day),
    slots: free,
  };
  return { availability, candidates, eventTypeId };
}

export function eventTypeNotFound(reply: FastifyReply) {
  return reply.code(404).send({ code: "EVENT_TYPE_NOT_FOUND", message: "Тип встречи не найден." });
}

export function slots(db: DatabaseSync, now: () => Date) {
  return {
    async listSlots(
      request: FastifyRequest<{ Querystring: ListSlotsData["query"] }>,
      reply: FastifyReply,
    ) {
      const current = now();
      const result = schedule(db, request.query.eventTypeId, current);
      if (!result) return eventTypeNotFound(reply);
      reply.header("Date", current.toUTCString());
      return result.availability;
    },
  };
}
