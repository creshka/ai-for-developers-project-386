import { Calendar } from "./Calendar.tsx";
import { useState } from "react";
import { useEventTypes } from "./useEventTypes.ts";
import type { EventType } from "../generated/sdk/index.ts";

export function Catalog() {
  const [selected, setSelected] = useState<EventType>();
  if (selected) return <Calendar type={selected} onBack={() => setSelected(undefined)} />;
  return (
    <>
      <h1>Типы встреч</h1>
      <TypeList onSelect={setSelected} />
    </>
  );
}

function TypeList({ onSelect }: { onSelect: (type: EventType) => void }) {
  const { types, failed } = useEventTypes();

  if (failed)
    return (
      <p role="alert">
        Не удалось загрузить типы встреч. <a href="/booking">Попробовать ещё раз</a>
      </p>
    );
  if (!types) return <p role="status">Загружаем типы встреч…</p>;
  if (!types.length) return <p>Пока нет типов встреч. Загляните позже.</p>;

  return (
    <ul className="catalog">
      {types.map((type) => (
        <li key={type.id}>
          <h2>
            <button type="button" onClick={() => onSelect(type)}>
              {type.title}
            </button>
          </h2>
          <span>{type.durationMinutes} мин</span>
          <p>{type.description}</p>
        </li>
      ))}
    </ul>
  );
}
