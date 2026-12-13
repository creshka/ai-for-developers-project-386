import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  createBooking,
  type Booking,
  listSlots,
  type EventType,
  type Availability,
  type Slot,
} from "../generated/sdk/index.ts";
import "./calendar.css";

const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" });
const clock = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hour: "2-digit",
  minute: "2-digit",
});
const fullDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const weekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", weekday: "short" });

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
  const [reload, setReload] = useState(0);
  const [slotNotice, setSlotNotice] = useState<string>();
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const [day, setDay] = useState("");
  const [selected, setSelected] = useState<Slot>();
  const guestForm = useRef<HTMLFormElement>(null);
  const [confirmed, setConfirmed] = useState<Booking>();
  const [pending, setPending] = useState(false);
  type Errors = Partial<Record<"guestName" | "guestEmail" | "form", string>>;
  const [errors, setErrors] = useState<Errors>({});

  function refreshSlots() {
    setFailed(false);
    setAvailability(undefined);
    setReload((attempt) => attempt + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || pending || failed || !availability) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const guestName = String(fields.get("guestName")).trim();
    const guestEmail = String(fields.get("guestEmail")).trim();
    const comment = String(fields.get("comment")).trim();
    const invalid: Errors = {};
    if (!guestName) invalid.guestName = "Укажите имя.";
    if (form.querySelector("[name=guestEmail]:invalid"))
      invalid.guestEmail = "Проверьте адрес электронной почты.";
    setErrors(invalid);
    if (invalid.guestName || invalid.guestEmail) return;
    setPending(true);
    try {
      const { data, error } = await createBooking({
        body: {
          eventTypeId: type.id,
          startsAt: selected.startsAt,
          guestName,
          guestEmail,
          comment: comment || undefined,
        },
        signal: AbortSignal.timeout(10000),
      });
      if (data) setConfirmed(data);
      else if (
        error?.code === "SLOT_CONFLICT" ||
        (error && "field" in error && error.field === "startsAt")
      ) {
        setSelected(undefined);
        setSlotNotice(
          error.code === "SLOT_CONFLICT"
            ? "Это время уже заняли. Пожалуйста, выберите другое"
            : "Это время больше недоступно. Выберите другое время встречи.",
        );
        refreshSlots();
      } else if (
        error &&
        "field" in error &&
        (error.field === "guestName" || error.field === "guestEmail")
      )
        setErrors({ [error.field]: error.message });
      else setErrors({ form: error?.message || "Не удалось подтвердить запись." });
    } catch {
      setErrors({ form: "Не удалось получить подтверждение. Проверьте соединение." });
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    if (confirmed) return;
    let timer: number;
    listSlots({
      query: { eventTypeId: type.id },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      throwOnError: true,
    })
      .then(({ data, response }) => {
        if (controller.signal.aborted) return;
        // Use the server clock even when the guest's device has the wrong date.
        const serverTime = Date.parse(response.headers.get("Date") ?? "");
        const midnight = Date.parse(data.windowStartDate + "T00:00:00+03:00") + 86400000;
        const delay = midnight - serverTime;
        timer = window.setTimeout(
          () => setReload((attempt) => attempt + 1),
          delay > 0 && delay <= 86400000 ? delay : 60000,
        );
        setSelected((current) => data.slots.find((slot) => slot.startsAt === current?.startsAt));
        setAvailability(data);
        setDay((current) =>
          current >= data.windowStartDate && current <= data.windowEndDate
            ? current
            : data.slots.length
              ? dateKey.format(new Date(data.slots[0].startsAt))
              : data.windowStartDate,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [type.id, reload, confirmed]);

  useEffect(() => {
    if (slotNotice) noticeRef.current?.focus();
  }, [slotNotice]);
  if (confirmed)
    return (
      <section className="calendar">
        <div role="status" className="confirmed">
          <span aria-hidden="true">✓</span>
          <h1>Запись подтверждена</h1>
          <h2>{type.title}</h2>
          <p>
            {fullDay.format(new Date(confirmed.startsAt))}
            <br />
            <strong>
              {clock.format(new Date(confirmed.startsAt))}–
              {clock.format(new Date(confirmed.endsAt))}
            </strong>{" "}
            · {type.durationMinutes} мин
            <br />
            Московское время (UTC+3)
          </p>
        </div>
        <button className="back-types" type="button" disabled={pending} onClick={onBack}>
          ← Все типы встреч
        </button>
      </section>
    );
  const slots = availability?.slots.filter(
    (slot) => dateKey.format(new Date(slot.startsAt)) === day,
  );
  return (
    <section className="calendar">
      <button className="back-types" type="button" disabled={pending} onClick={onBack}>
        ← Все типы встреч
      </button>
      <h1>{type.title}</h1>
      <p>{type.durationMinutes} мин · Московское время (UTC+3)</p>
      {slotNotice && (
        <p role="alert" ref={noticeRef} className="slot-conflict" tabIndex={-1}>
          {slotNotice}
        </p>
      )}
      {failed ? (
        <p role="alert">
          Не удалось загрузить свободное время.{" "}
          <button type="button" className="back-types" onClick={refreshSlots}>
            Повторить
          </button>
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
                  disabled={pending || [0, 6].includes(date.getUTCDay())}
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
          <fieldset disabled={pending}>
            <legend>{fullDay.format(new Date(day))}</legend>
            {slots?.length ? (
              <div className="times">
                {slots.map((slot) => (
                  <label key={slot.startsAt}>
                    <input
                      type="radio"
                      name="time"
                      onClick={(event) => {
                        if (event.detail > 0)
                          requestAnimationFrame(() =>
                            guestForm.current?.scrollIntoView({ block: "start" }),
                          );
                      }}
                      checked={selected?.startsAt === slot.startsAt}
                      onChange={() => {
                        setSlotNotice(undefined);
                        setSelected(slot);
                        setErrors({ ...errors, form: undefined });
                      }}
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
        </>
      )}
      <form
        ref={guestForm}
        className="type-form guest-form"
        hidden={!selected}
        noValidate
        onSubmit={submit}
        onChange={(event) => setErrors({ ...errors, [event.target.name]: undefined })}
      >
        <h2>Ваши данные</h2>
        {selected && (
          <p role="status">
            {fullDay.format(new Date(day))}, {clock.format(new Date(selected.startsAt))}–
            {clock.format(new Date(selected.endsAt))} (МСК)
          </p>
        )}
        <fieldset disabled={pending}>
          <label htmlFor="guestName">Имя</label>
          <input
            id="guestName"
            name="guestName"
            autoComplete="name"
            required
            aria-invalid={!!errors.guestName}
            aria-describedby="name-error"
          />
          <span role="alert" id="name-error">
            {errors.guestName}
          </span>
          <label htmlFor="guestEmail">Электронная почта</label>
          <input
            id="guestEmail"
            name="guestEmail"
            autoComplete="email"
            type="email"
            required
            aria-invalid={!!errors.guestEmail}
            aria-describedby="email-error"
          />
          <span role="alert" id="email-error">
            {errors.guestEmail}
          </span>
          <label htmlFor="comment">Комментарий (необязательно)</label>
          <textarea name="comment" id="comment" rows={3} />
          <button type="submit" disabled={failed || !availability}>
            {pending ? "Записываем…" : "Подтвердить запись"}
          </button>
          {errors.form && <p role="alert">{errors.form}</p>}
        </fieldset>
      </form>
    </section>
  );
}
