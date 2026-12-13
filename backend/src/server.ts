import "dotenv/config";
import Fastify, { type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { Prisma, PrismaClient } from "@prisma/client";
import { pathToFileURL } from "node:url";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

const scrypt = promisify(scryptCallback);
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default("0.0.0.0"),
  FRONTEND_ORIGINS: z.string().default("http://localhost:5500,https://estim-connect-preview.onrender.com,https://presleyoklg-design.github.io"),
  DATABASE_URL: z.string().url().optional()
});
const env = envSchema.parse(process.env);

type DatabaseClient = Pick<PrismaClient, "$queryRawUnsafe" | "$disconnect"> &
  Partial<Pick<PrismaClient, "user" | "session" | "workspace" | "workspaceMember" | "workspaceDocument" | "workspaceRevision">>;
type BuildAppOptions = { database?: DatabaseClient | null };

const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, saltHex, hashHex, extra] = encoded.split("$");
  if (algorithm !== "scrypt" || !saltHex || !hashHex || extra !== undefined) return false;
  if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(hashHex)) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(password, Buffer.from(saltHex, "hex"), expected.length)) as Buffer;
  return timingSafeEqual(expected, actual);
}

function digestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer ([A-Za-z0-9_-]{40,})$/.exec(header);
  return match?.[1] ?? null;
}

export async function buildApp(options: BuildAppOptions = {}) {
  const database: DatabaseClient | undefined =
    options.database === null ? undefined : options.database ?? (env.DATABASE_URL ? new PrismaClient() : undefined);

  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
      redact: ["req.headers.authorization", "req.headers.cookie"]
    },
    trustProxy: env.NODE_ENV === "production"
  });

  await app.register(helmet);
  const allowedOrigins = env.FRONTEND_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean);
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origine non autorisée par la politique CORS"), false);
    },
    credentials: false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
  });
  await app.register(rateLimit, { max: 30, timeWindow: "1 minute" });

  app.addHook("onClose", async () => {
    if (database) await database.$disconnect();
  });

  app.get("/api/health", async () => ({
    status: "ok",
    service: "estim-connect-api",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  }));

  app.get("/api/ready", async (_request, reply) => {
    if (!database) return reply.code(503).send({ status: "not_ready", service: "estim-connect-api", database: "not_configured" });
    try {
      await database.$queryRawUnsafe("SELECT 1");
      return { status: "ready", service: "estim-connect-api", database: "connected" };
    } catch (error) {
      app.log.warn({ err: error }, "Contrôle de disponibilité PostgreSQL échoué");
      return reply.code(503).send({ status: "not_ready", service: "estim-connect-api", database: "unavailable" });
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    if (!database?.user || !database.session) {
      return reply.code(503).send({ error: "AUTH_UNAVAILABLE", message: "Le service de connexion n'est pas configuré." });
    }
    const credentials = z.object({
      identifier: z.string().trim().min(1).max(254).optional(),
      email: z.string().trim().email().max(254).optional(),
      password: z.string().min(1).max(256)
    }).refine((data) => Boolean(data.identifier || data.email)).safeParse(request.body);
    if (!credentials.success) {
      return reply.code(400).send({ error: "INVALID_REQUEST", message: "Adresse e-mail, matricule ou mot de passe invalide." });
    }
    const identifier = credentials.data.identifier ?? credentials.data.email!;
    const { password } = credentials.data;
    const normalizedIdentifier = identifier.toLowerCase();
    const user = await database.user.findFirst({
      where: {
        OR: [
          { email: normalizedIdentifier },
          { student: { is: { studentNumber: identifier } } }
        ]
      },
      include: { student: true }
    });
    if (!user || user.status !== "ACTIVE" || !(await verifyPassword(password, user.passwordHash))) {
      return reply.code(401).send({ error: "INVALID_CREDENTIALS", message: "Identifiants incorrects ou compte indisponible." });
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await database.session.create({
      data: { tokenHash: digestToken(token), userId: user.id, expiresAt }
    });
    return reply.code(200).send({
      token,
      tokenType: "Bearer",
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        studentNumber: user.student?.studentNumber ?? null,
        programme: user.student?.programme ?? null,
        studyLevel: user.student?.studyLevel ?? null
      }
    });
  });

  app.get("/api/auth/me", async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (!token || !database?.session) {
      return reply.code(401).send({ error: "UNAUTHENTICATED", message: "Session absente ou invalide." });
    }
    const session = await database.session.findUnique({
      where: { tokenHash: digestToken(token) },
      include: { user: { include: { student: true } } }
    });
    if (!session || session.expiresAt <= new Date() || session.user.status !== "ACTIVE") {
      if (session) await database.session.delete({ where: { id: session.id } });
      return reply.code(401).send({ error: "SESSION_EXPIRED", message: "La session a expiré ou le compte est indisponible." });
    }
    return {
      user: {
        id: session.user.id,
        email: session.user.email,
        firstName: session.user.firstName,
        lastName: session.user.lastName,
        role: session.user.role,
        studentNumber: session.user.student?.studentNumber ?? null,
        programme: session.user.student?.programme ?? null,
        studyLevel: session.user.student?.studyLevel ?? null
      },
      expiresAt: session.expiresAt.toISOString()
    };
  });

  app.post("/api/auth/logout", async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (token && database?.session) {
      await database.session.deleteMany({ where: { tokenHash: digestToken(token) } });
    }
    return reply.code(204).send();
  });


  const getAuthenticatedUser = async (request: FastifyRequest) => {
    const token = bearerToken(request.headers.authorization);
    if (!token || !database?.session) return null;
    const session = await database.session.findUnique({
      where: { tokenHash: digestToken(token) },
      include: { user: true }
    });
    if (!session) return null;
    if (session.expiresAt <= new Date() || session.user.status !== "ACTIVE") {
      await database.session.delete({ where: { id: session.id } });
      return null;
    }
    return session.user;
  };

  app.get("/api/workspaces", async (request, reply) => {
    if (!database?.workspace) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const workspaces = await database.workspace.findMany({
      where: {
        archivedAt: null,
        OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }]
      },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { members: true, documents: true } } }
    });
    return { workspaces };
  });

  app.post("/api/workspaces", async (request, reply) => {
    if (!database?.workspace) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const input = z.object({
      name: z.string().trim().min(1).max(100),
      description: z.string().trim().max(2000).optional(),
      kind: z.enum(["GROUP", "THESIS", "COURSE", "PERSONAL"]).default("GROUP")
    }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const workspace = await database.workspace.create({
      data: {
        name: input.data.name,
        description: input.data.description,
        kind: input.data.kind,
        ownerId: user.id,
        members: { create: { userId: user.id, role: "OWNER" } }
      },
      include: { _count: { select: { members: true, documents: true } } }
    });
    return reply.code(201).send({ workspace });
  });

  app.get("/api/workspaces/:workspaceId", async (request, reply) => {
    if (!database?.workspace || !database.workspaceMember) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const workspace = await database.workspace.findFirst({
      where: {
        id: workspaceId,
        archivedAt: null,
        OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }]
      },
      include: {
        members: { select: { id: true, userId: true, role: true, joinedAt: true, user: { select: { firstName: true, lastName: true, email: true } } } },
        _count: { select: { documents: true } }
      }
    });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    return { workspace };
  });

  app.get("/api/workspaces/:workspaceId/documents/:documentId", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument) return reply.code(503).send({ error: "DOCUMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId } = request.params as { workspaceId: string; documentId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const document = await database.workspaceDocument.findFirst({
      where: { id: documentId, workspaceId },
      select: { id: true, title: true, type: true, content: true, version: true, createdById: true, createdAt: true, updatedAt: true }
    });
    if (!document) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    return { document };
  });

  app.post("/api/workspaces/:workspaceId/documents", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument) return reply.code(503).send({ error: "DOCUMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership || !["OWNER", "EDITOR"].includes(membership.role)) {
      return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    }
    const input = z.object({
      title: z.string().trim().min(1).max(160),
      type: z.enum(["DOCUMENT", "SPREADSHEET", "PRESENTATION", "WHITEBOARD", "THESIS"]).default("DOCUMENT"),
      content: z.record(z.string(), z.unknown()).default({})
    }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const document = await database.workspaceDocument.create({
      data: {
        workspaceId,
        title: input.data.title,
        type: input.data.type,
        content: input.data.content as any,
        createdById: user.id
      }
    });
    return reply.code(201).send({ document });
  });

  app.get("/api/workspaces/:workspaceId/documents", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument) return reply.code(503).send({ error: "DOCUMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const documents = await database.workspaceDocument.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, type: true, version: true, createdById: true, createdAt: true, updatedAt: true }
    });
    return { documents };
  });

  app.patch("/api/workspaces/:workspaceId/documents/:documentId", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument || !database.workspaceRevision) {
      return reply.code(503).send({ error: "DOCUMENTS_UNAVAILABLE" });
    }
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId } = request.params as { workspaceId: string; documentId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership || !["OWNER", "EDITOR"].includes(membership.role)) {
      return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    }
    const input = z.object({
      expectedVersion: z.number().int().positive(),
      title: z.string().trim().min(1).max(160).optional(),
      content: z.record(z.string(), z.unknown()).optional()
    }).refine((value) => value.title !== undefined || value.content !== undefined).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const current = await database.workspaceDocument.findFirst({ where: { id: documentId, workspaceId } });
    if (!current) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    if (current.version !== input.data.expectedVersion) {
      return reply.code(409).send({ error: "VERSION_CONFLICT", currentVersion: current.version });
    }
    const changed = await database.workspaceDocument.updateMany({
      where: { id: documentId, workspaceId, version: input.data.expectedVersion },
      data: {
        ...(input.data.title !== undefined ? { title: input.data.title } : {}),
        ...(input.data.content !== undefined ? { content: input.data.content as any } : {}),
        version: { increment: 1 }
      }
    });
    if (changed.count !== 1) return reply.code(409).send({ error: "VERSION_CONFLICT" });
    const document = await database.workspaceDocument.findFirst({ where: { id: documentId, workspaceId } });
    if (!document) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    await database.workspaceRevision.create({
      data: {
        workspaceId,
        documentId,
        authorId: user.id,
        version: document.version,
        content: document.content as Prisma.InputJsonValue
      }
    });
    return { document };
  });

  app.setNotFoundHandler((_request, reply) => reply.code(404).send({
    error: "NOT_FOUND", message: "Cette route API n'existe pas."
  }));
  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    return reply.code(500).send({ error: "INTERNAL_SERVER_ERROR", message: "Une erreur interne est survenue." });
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
    try { await app.close(); process.exitCode = 0; }
    catch (error) { app.log.error(error); process.exitCode = 1; }
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await startServer();
