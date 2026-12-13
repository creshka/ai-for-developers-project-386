import { useEffect, useState } from "react";
import { listSlots, type EventType, type Availability, type Slot } from "../generated/sdk/index.ts";
import "./calendar.css";

const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" });
const clock = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hour: "2-digit",
  minute: "2-digit",
});
const fullDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const weekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short" });

function calendarDays({ windowStartDate, windowEndDate }: Availability) {
  const days = [];
  for (
    let date = Date.parse(windowStartDate);
    date <= Date.parse(windowEndDate);
    date += 86400000
  ) {
    days.push(new Date(date));
  }
  return days;
}

export function Calendar({ type, onBack }: { type: EventType; onBack: () => void }) {
  const [availability, setAvailability] = useState<Availability>();
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState("");
  const [selected, setSelected] = useState<Slot>();
  useEffect(() => {
    const controller = new AbortController();
    listSlots({
      query: { eventTypeId: type.id },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      throwOnError: true,
    })
      .then(({ data }) => {
        setAvailability(data);
        setDay(
          data.slots.length
            ? dateKey.format(new Date(data.slots[0].startsAt))
            : data.windowStartDate,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [type.id]);
  const slots = availability?.slots.filter(
    (slot) => dateKey.format(new Date(slot.startsAt)) === day,
  );
  return (
    <section className="calendar">
      <button className="back-types" type="button" onClick={onBack}>
        ← Все типы встреч
      </button>
      <h1>{type.title}</h1>
      <p>{type.durationMinutes} мин · Московское время (UTC+3)</p>
      {failed ? (
        <p role="alert">
          Не удалось загрузить свободное время. Вернитесь к типам встреч и попробуйте ещё раз.
        </p>
      ) : !availability ? (
        <p role="status">Ищем свободное время…</p>
      ) : (
        <>
          <div className="calendar-days" role="group" aria-label="Выберите день">
            {calendarDays(availability).map((date) => {
              const key = date.toISOString().slice(0, 10);
              return (
                <button
                  type="button"
                  key={key}
                  aria-label={fullDay.format(date)}
                  disabled={[0, 6].includes(date.getUTCDay())}
                  aria-pressed={day === key}
                  onClick={() => {
                    setDay(key);
                    setSelected(undefined);
                  }}
                >
                  {weekday.format(date)}
                  <b>{date.getUTCDate()}</b>
                </button>
              );
            })}
          </div>
          <fieldset>
            <legend>{fullDay.format(new Date(day))}</legend>
            {slots?.length ? (
              <div className="times">
                {slots.map((slot) => (
                  <label key={slot.startsAt}>
                    <input
                      type="radio"
                      name="time"
                      checked={selected?.startsAt === slot.startsAt}
                      onChange={() => setSelected(slot)}
                    />
                    {clock.format(new Date(slot.startsAt))}
                  </label>
                ))}
              </div>
            ) : (
              <p role="status">
                {availability.slots.length
                  ? "Свободного времени нет. Выберите другой день."
                  : "В ближайшие две недели нет свободного времени. Попробуйте выбрать другой тип встречи."}
              </p>
            )}
          </fieldset>
          {selected && (
            <p role="status">
              Вы выбрали {clock.format(new Date(selected.startsAt))}–
              {clock.format(new Date(selected.endsAt))}. Встреча ещё не подтверждена.
            </p>
          )}
        </>
      )}
    </section>
  );
}
