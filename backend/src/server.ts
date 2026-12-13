import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default("0.0.0.0"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5500")
});

const env = envSchema.parse(process.env);

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
      redact: ["req.headers.authorization", "req.headers.cookie"]
    },
    trustProxy: env.NODE_ENV === "production"
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: env.FRONTEND_ORIGIN,
    credentials: false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
  });
  await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

  app.get("/api/health", async () => ({
    status: "ok",
    service: "estim-connect-api",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  }));

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({
      error: "NOT_FOUND",
      message: "Cette route API n'existe pas."
    })
  );

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    return reply.code(500).send({
      error: "INTERNAL_SERVER_ERROR",
      message: "Une erreur interne est survenue."
    });
  });

  return app;
}

async function startServer() {
  const app = await buildApp();
  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info("ESTIM CONNECT API démarrée");
  } catch (error) {
    app.log.error(error);
    await app.close();
    process.exitCode = 1;
  }

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Arrêt demandé");
    try {
      await app.close();
      process.exitCode = 0;
    } catch (error) {
      app.log.error(error);
      process.exitCode = 1;
    }
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startServer();
}
