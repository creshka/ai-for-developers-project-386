import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";

export function createApp() {
  const app = Fastify();
  app.get("/api/health", async () => ({ status: "ok" }));
  return app;
}

export function createWebApp() {
  const app = createApp();
  app.register(fastifyStatic, {
    root: fileURLToPath(new URL("../dist/", import.meta.url)),
  });
  app.get("/booking", (_, reply) => reply.sendFile("index.html"));
  return app;
}
