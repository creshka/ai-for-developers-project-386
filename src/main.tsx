import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const messages = {
  loading: "Проверяем соединение…",
  online: "Сервер доступен",
  offline: "Нет связи с сервером",
};

function App() {
  const [status, setStatus] = useState<keyof typeof messages>("loading");

  async function checkConnection() {
    setStatus("loading");
    try {
      const response = await fetch("/api/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      setStatus(response.ok && (await response.json()).status === "ok" ? "online" : "offline");
    } catch {
      setStatus("offline");
    }
  }

  useEffect(() => {
    void checkConnection();
  }, []);

  return (
    <main>
      <svg
        aria-hidden="true"
        width="56"
        height="56"
        viewBox="0 0 56 56"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <rect x="6" y="10" width="44" height="41" rx="9" />
        <path d="M17 5v10M39 5v10M6 22h44" />
        <path d="m20 36 5 5 11-11" />
      </svg>
      <h1>Календарь звонков</h1>
      <p>Сервис в разработке. Запись на звонки пока недоступна.</p>
      <div className="connection">
        <span role="status" data-state={status}>
          {messages[status]}
        </span>
        <button disabled={status === "loading"} onClick={checkConnection}>
          Проверить снова
        </button>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
