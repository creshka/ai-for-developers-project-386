import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";

const app = createApp();
await app.register(fastifyStatic, {
  root: fileURLToPath(new URL("../dist/", import.meta.url)),
});
const address = await app.listen({
  port: Number(process.env.PORT ?? 3000),
  host: "127.0.0.1",
});
console.log(address);
