# Календарь звонков

- `src/` — интерфейс React. Vite собирает его в `dist/`.
- `server/app.ts` задаёт маршруты Fastify, `server/start.ts` раздаёт сборку и запускает сервер.
- Используйте Node.js из `.node-version` и npm из `package.json`. Установка — `npm ci`.
- `npm run dev` собирает и запускает приложение. После правок перезапустите команду.
- `npm run lint` проверяет код, `npm run format` форматирует, `npm test` запускает Vitest.
- Перед коммитом выполните `npm run check`. Эту же команду запускает CI.
- Коммиты по Conventional Commits, например `feat: add meeting types` или `fix: handle timeout`.
- Сохраняйте `.github/workflows/hexlet-check.yml` без изменений.
