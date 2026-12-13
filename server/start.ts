import { createWebApp } from "./app.ts";

const app = createWebApp({ databasePath: process.env.DATABASE_PATH ?? "slotly.sqlite" });
const address = await app.listen({
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "127.0.0.1",
});
console.log(address);
