import { Admin } from "./Admin.tsx";
import { Catalog } from "./Catalog.tsx";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/lora";
import "@fontsource-variable/lora/wght-italic.css";
import "./style.css";

const isAdminPage = location.pathname === "/admin";
const bookingPath = "/booking";
const isBookingPage = location.pathname === bookingPath;

const icons = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  person: "M15 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21v-2a6 6 0 0 1 6-6h3m2 4 2.5 2.5L22 14",
  calendar:
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  shield: "M12 2c3 2 6 3 9 3 0 10-2 13-9 17C5 18 3 15 3 5c3 0 6-1 9-3Zm-4 10 3 3 5-6",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="22"
      height="22"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function Logo() {
  return (
    <a className="logo" href="/" aria-label="Slotly — главная">
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36" fill="currentColor">
        <path d="M1 17C1 8 8 1 17 1h16c-2 9-8 16-18 16Z" />
        <path d="M35 19c0 9-7 16-16 16H3c2-9 8-16 18-16Z" />
      </svg>
      Slotly
    </a>
  );
}

function BookingLink() {
  return (
    <a className="cta" href={bookingPath}>
      Записаться на звонок <Icon name="arrow" />
    </a>
  );
}

function CalendarExample() {
  return (
    <section className="preview" aria-label="Пример выбора времени">
      <svg className="garden" viewBox="0 0 560 460" aria-hidden="true">
        <circle cx="446" cy="111" r="95" fill="#f3b475" />
        <path fill="#cbdac1" d="M5 261C-1 140 175-13 319 68S613 330 421 408 12 408 5 261Z" />
        <g fill="#558572">
          <path d="M429 421Q424 255 553 218Q559 368 429 421" />
          <path d="M425 422Q463 352 554 359Q513 429 425 422" />
        </g>
        <path
          d="M440 410Q466 324 537 244M441 414Q479 383 535 369"
          stroke="#e1ead7"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M33 176C-10 91 143 37 183 49"
          stroke="#739584"
          strokeWidth="2"
          strokeDasharray="5 7"
          fill="none"
        />
        <g fill="currentColor">
          <path d="M74 38q3 27 24 29-21 2-24 29-3-27-24-29 21-2 24-29" />
          <path d="M109 20q2 15 14 17-12 2-14 17-2-15-14-17 12-2 14-17" />
        </g>
      </svg>
      <div className="sheet">
        <div className="preview-title">
          <strong>Консультация</strong>
          <span>Пример</span>
        </div>
        <div className="duration">
          <Icon name="clock" />
          30 минут
        </div>
        <p className="date">Среда, 16 сентября</p>
        <div className="week" aria-hidden="true">
          {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day, i) => (
            <div key={day} className={i === 2 ? "selected" : ""}>
              {day}
              <b>{14 + i}</b>
            </div>
          ))}
        </div>
        <fieldset>
          <legend>Выберите время</legend>
          <div className="times">
            {["10:00", "12:00", "14:30"].map((time) => (
              <label key={time}>
                <input type="radio" name="time" value={time} defaultChecked={time === "12:00"} />
                {time}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}

const benefits = [
  ["person", "Без регистрации", "Достаточно имени и электронной почты."],
  ["calendar", "На 14 дней вперёд", "Выбирайте удобную дату и время."],
  ["shield", "Без накладок", "Занятое время автоматически исчезает из расписания."],
] as const;

function Home() {
  return (
    <main>
      <div className="wrap hero">
        <div className="intro">
          <h1>
            Договориться
            <br /> о звонке{" "}
            <em>
              проще,
              <br /> чем кажется.
            </em>
          </h1>
          <p>Выберите тип встречи и удобное время. Без регистрации и долгих переписок.</p>
          <BookingLink />
        </div>
        <CalendarExample />
      </div>
      <section className="wrap benefits" aria-label="Преимущества">
        {benefits.map(([icon, title, text]) => (
          <div className="benefit" key={icon}>
            <span className="symbol">
              <Icon name={icon} />
            </span>
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </section>
      <section className="wrap how" id="how">
        <h2>Как это работает</h2>
        <ol>
          {["Выберите тип встречи", "Найдите удобное время", "Подтвердите запись"].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <BookingLink />
        <a className="admin-link" href="/admin">
          Владельцу календаря
        </a>
      </section>
    </main>
  );
}

function Booking() {
  return (
    <main className="wrap booking">
      <span className="symbol">
        <Icon name="calendar" />
      </span>
      <h1>Типы встреч</h1>
      <Catalog />
      <a className="cta" href="/">
        <Icon name="back" />
        На главную
      </a>
    </main>
  );
}

if (isAdminPage) document.title = "Календарь владельца — Slotly";
if (isBookingPage) document.title = "Запись на звонок — Slotly";
createRoot(document.getElementById("root")!).render(
  <>
    <header className="wrap">
      <Logo />
      {isAdminPage ? (
        <a className="admin-link" href={bookingPath}>
          Каталог гостя
        </a>
      ) : (
        !isBookingPage && (
          <nav>
            <a href="#how">Как это работает</a>
            <a className="small" href={bookingPath}>
              Записаться
            </a>
          </nav>
        )
      )}
    </header>
    {isAdminPage ? <Admin /> : isBookingPage ? <Booking /> : <Home />}
  </>,
);
