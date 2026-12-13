import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { PrismaClient } from "@prisma/client";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default("0.0.0.0"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5500"),
  DATABASE_URL: z.string().url().optional()
});

const env = envSchema.parse(process.env);

type DatabaseClient = Pick<PrismaClient, "$queryRawUnsafe" | "$disconnect">;

type BuildAppOptions = {
  // Injection réservée aux tests; en production Prisma utilise DATABASE_URL.
  database?: DatabaseClient | null;
};

export async function buildApp(options: BuildAppOptions = {}) {
  const database: DatabaseClient | undefined =
    options.database === null
      ? undefined
      : options.database ?? (env.DATABASE_URL ? new PrismaClient() : undefined);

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

  app.addHook("onClose", async () => {
    if (database) await database.$disconnect();
  });

  // Liveness : confirme que le processus API répond, sans dépendre de PostgreSQL.
  app.get("/api/health", async () => ({
    status: "ok",
    service: "estim-connect-api",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  }));

  // Readiness : confirme que l'API peut effectivement joindre sa base de données.
  app.get("/api/ready", async (_request, reply) => {
    if (!database) {
      return reply.code(503).send({
        status: "not_ready",
        service: "estim-connect-api",
        database: "not_configured"
      });
    }

    try {
      await database.$queryRawUnsafe("SELECT 1");
      return {
        status: "ready",
        service: "estim-connect-api",
        database: "connected"
      };
    } catch (error) {
      app.log.warn({ err: error }, "Contrôle de disponibilité PostgreSQL échoué");
      return reply.code(503).send({
        status: "not_ready",
        service: "estim-connect-api",
        database: "unavailable"
      });
    }
  });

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
    return;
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
