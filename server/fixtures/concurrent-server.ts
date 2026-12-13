import { createApp } from "../app.ts";

const [databasePath, instant] = process.argv.slice(2);
const app = createApp({ databasePath, now: () => new Date(instant) });
process.on("disconnect", () => void app.close());
process.send?.(await app.listen({ port: 0, host: "127.0.0.1" }));
