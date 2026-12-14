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
  Partial<Pick<PrismaClient, "user" | "session" | "workspace" | "workspaceMember" | "workspaceInvitation" | "workspaceDocument" | "workspaceRevision" | "workspaceComment" | "course" | "classSession" | "enrolment" | "student" | "courseLesson" | "courseResource" | "courseQuiz" | "quizAttempt" | "lessonProgress" | "notification" | "userPreference" | "favorite">>;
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

  // Préférences personnelles persistantes — chaque compte ne lit et ne modifie que les siennes.
  app.get("/api/preferences", async (request, reply) => {
    if (!database?.userPreference) return reply.code(503).send({ error: "PREFERENCES_UNAVAILABLE", message: "Le service de préférences n'est pas encore configuré." });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const saved = await database.userPreference.findUnique({ where: { userId: user.id } });
    const defaults = {
      theme: "system",
      layout: "comfortable",
      notificationCategories: { academic: true, administrative: true, personal: true, urgent: true },
      shortcuts: ["emploi", "annonces", "documents", "cours"]
    };
    if (!saved) return defaults;
    let notificationCategories = defaults.notificationCategories;
    let shortcuts = defaults.shortcuts;
    try { notificationCategories = { ...defaults.notificationCategories, ...JSON.parse(saved.notificationCategories) }; } catch {}
    try { shortcuts = JSON.parse(saved.shortcuts); } catch {}
    return { theme: saved.theme, layout: saved.layout, notificationCategories, shortcuts, updatedAt: saved.updatedAt };
  });

  app.patch("/api/preferences", async (request, reply) => {
    if (!database?.userPreference) return reply.code(503).send({ error: "PREFERENCES_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const input = z.object({
      theme: z.enum(["system", "light", "dark"]).optional(),
      layout: z.enum(["comfortable", "compact"]).optional(),
      notificationCategories: z.object({
        academic: z.boolean().optional(),
        administrative: z.boolean().optional(),
        personal: z.boolean().optional(),
        urgent: z.boolean().optional()
      }).strict().optional(),
      shortcuts: z.array(z.enum(["emploi", "annonces", "documents", "cours", "resultats", "assiduite", "workspace"])).max(7).optional()
    }).strict().safeParse(request.body);
    if (!input.success || Object.keys(input.data || {}).length === 0) return reply.code(400).send({ error: "INVALID_PREFERENCES", message: "Préférences invalides ou aucune modification fournie." });
    const existing = await database.userPreference.findUnique({ where: { userId: user.id } });
    let currentCategories = { academic: true, administrative: true, personal: true, urgent: true };
    let currentShortcuts = ["emploi", "annonces", "documents", "cours"];
    if (existing) {
      try { currentCategories = { ...currentCategories, ...JSON.parse(existing.notificationCategories) }; } catch {}
      try { currentShortcuts = JSON.parse(existing.shortcuts); } catch {}
    }
    const data = {
      ...(input.data.theme ? { theme: input.data.theme } : {}),
      ...(input.data.layout ? { layout: input.data.layout } : {}),
      ...(input.data.notificationCategories ? { notificationCategories: JSON.stringify({ ...currentCategories, ...input.data.notificationCategories }) } : {}),
      ...(input.data.shortcuts ? { shortcuts: JSON.stringify(input.data.shortcuts) } : {})
    };
    const saved = await database.userPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data
    });
    return { success: true, theme: saved.theme, layout: saved.layout, notificationCategories: JSON.parse(saved.notificationCategories), shortcuts: JSON.parse(saved.shortcuts), updatedAt: saved.updatedAt };
  });

  // Favoris personnels — les favoris restent strictement privés au compte connecté.
  app.get("/api/favorites", async (request, reply) => {
    if (!database?.favorite) return reply.code(503).send({ error: "FAVORITES_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const favorites = await database.favorite.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, targetType: true, targetId: true, title: true, createdAt: true }
    });
    return { favorites };
  });

  app.post("/api/favorites", async (request, reply) => {
    if (!database?.favorite) return reply.code(503).send({ error: "FAVORITES_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const input = z.object({
      targetType: z.enum(["ANNOUNCEMENT", "DOCUMENT"]),
      targetId: z.string().trim().min(1).max(120),
      title: z.string().trim().min(1).max(180)
    }).strict().safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_FAVORITE" });
    const favorite = await database.favorite.upsert({
      where: { userId_targetType_targetId: { userId: user.id, targetType: input.data.targetType, targetId: input.data.targetId } },
      create: { userId: user.id, ...input.data },
      update: { title: input.data.title },
      select: { id: true, targetType: true, targetId: true, title: true, createdAt: true }
    });
    return reply.code(201).send({ success: true, favorite });
  });

  app.delete("/api/favorites/:favoriteId", async (request, reply) => {
    if (!database?.favorite) return reply.code(503).send({ error: "FAVORITES_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { favoriteId } = request.params as { favoriteId: string };
    const deleted = await database.favorite.deleteMany({ where: { id: favoriteId, userId: user.id } });
    if (!deleted.count) return reply.code(404).send({ error: "FAVORITE_NOT_FOUND" });
    return { success: true };
  });

  // Notifications personnelles — lecture, acquittement et diffusion administrative.
  app.get("/api/notifications", async (request, reply) => {
    if (!database?.notification) return reply.code(503).send({ error: "NOTIFICATIONS_UNAVAILABLE", message: "Le service de notifications n'est pas encore configuré." });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const notifications = await database.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, title: true, body: true, type: true, category: true, readAt: true, createdAt: true }
    });
    return { notifications, unreadCount: notifications.filter(item => !item.readAt).length };
  });

  app.patch("/api/notifications/:notificationId/read", async (request, reply) => {
    if (!database?.notification) return reply.code(503).send({ error: "NOTIFICATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { notificationId } = request.params as { notificationId: string };
    const changed = await database.notification.updateMany({
      where: { id: notificationId, userId: user.id, readAt: null },
      data: { readAt: new Date() }
    });
    if (changed.count === 0) {
      const existing = await database.notification.findFirst({ where: { id: notificationId, userId: user.id }, select: { id: true } });
      if (!existing) return reply.code(404).send({ error: "NOTIFICATION_NOT_FOUND" });
    }
    return { success: true };
  });

  app.patch("/api/notifications/read-all", async (request, reply) => {
    if (!database?.notification) return reply.code(503).send({ error: "NOTIFICATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const result = await database.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() }
    });
    return { success: true, updatedCount: result.count };
  });

  app.post("/api/notifications", async (request, reply) => {
    if (!database?.notification || !database.user) return reply.code(503).send({ error: "NOTIFICATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const input = z.object({
      title: z.string().trim().min(3).max(160),
      body: z.string().trim().min(1).max(4000),
      type: z.enum(["INFO", "SUCCESS", "WARNING", "URGENT"]).default("INFO"),
      category: z.enum(["academic", "administrative", "personal", "urgent"]).default("administrative"),
      targetRole: z.enum(["STUDENT", "TEACHER", "ADMIN", "SUPER_ADMIN"]).optional()
    }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST", message: "Titre, contenu ou destinataires invalides." });
    const recipients = await database.user.findMany({
      where: { status: "ACTIVE", ...(input.data.targetRole ? { role: input.data.targetRole } : {}) },
      select: { id: true }
    });
    if (!recipients.length) return reply.code(200).send({ createdCount: 0 });
    const created = await database.notification.createMany({
      data: recipients.map(recipient => ({
        userId: recipient.id,
        title: input.data.title,
        body: input.data.body,
        type: input.data.type,
        category: input.data.category
      }))
    });
    return reply.code(201).send({ createdCount: created.count });
  });

  // ESTIM LEARNING — cours et séances réels, protégés par la session.
  app.get("/api/learning/courses", async (request, reply) => {
    if (!database?.course || !database.enrolment || !database.student) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE", message: "Le service pédagogique n'est pas configuré." });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const query = request.query as { view?: string };
    const where: Prisma.CourseWhereInput = user.role === "TEACHER"
      ? { teacherId: user.id }
      : user.role === "ADMIN" || user.role === "SUPER_ADMIN"
        ? {}
        : { enrolments: { some: { student: { userId: user.id } } } };
    const courses = await database.course.findMany({
      where,
      orderBy: { title: "asc" },
      include: { teacher: { select: { firstName: true, lastName: true } }, _count: { select: { enrolments: true, sessions: true } } }
    });
    return { courses, role: user.role };
  });

  app.get("/api/learning/courses/:courseId", async (request, reply) => {
    if (!database?.course || !database.classSession || !database.enrolment) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findFirst({
      where: { id: courseId },
      include: {
        teacher: { select: { firstName: true, lastName: true } },
        sessions: { orderBy: { startsAt: "asc" } },
        lessons: { where: { published: true }, orderBy: { position: "asc" } },
        resources: { orderBy: { createdAt: "desc" } },
        quizzes: { where: { published: true }, select: { id: true, title: true, createdAt: true } }
      }
    });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    const isTeacher = course.teacherId === user.id;
    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    const isEnrolled = user.role === "STUDENT" && database.student
      ? Boolean(await database.enrolment.findFirst({ where: { courseId, student: { userId: user.id } }, select: { id: true } }))
      : false;
    if (!isTeacher && !isAdmin && !isEnrolled) return reply.code(403).send({ error: "COURSE_ACCESS_DENIED" });
    return { course };
  });

  app.post("/api/learning/courses", async (request, reply) => {
    if (!database?.course) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (!["TEACHER", "ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const input = z.object({
      title: z.string().trim().min(3).max(160),
      code: z.string().trim().max(32).optional(),
      description: z.string().trim().max(4000).optional(),
      programme: z.string().trim().max(120).optional(),
      studyLevel: z.string().trim().max(80).optional()
    }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const course = await database.course.create({ data: { ...input.data, teacherId: user.role === "TEACHER" ? user.id : undefined } });
    return reply.code(201).send({ course });
  });

  app.post("/api/learning/courses/:courseId/sessions", async (request, reply) => {
    if (!database?.course || !database.classSession) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const input = z.object({
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
      room: z.string().trim().max(500).optional(),
      notes: z.string().trim().max(2000).optional()
    }).refine(v => new Date(v.endsAt) > new Date(v.startsAt)).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_SESSION" });
    const session = await database.classSession.create({ data: { courseId, ...input.data, startsAt: new Date(input.data.startsAt), endsAt: new Date(input.data.endsAt) } });
    return reply.code(201).send({ session });
  });

  // Suivi de progression individuel des leçons.
  app.get("/api/learning/courses/:courseId/progress", async (request, reply) => {
    if (!database?.course || !database.enrolment || !database.student || !database.lessonProgress) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (user.role !== "STUDENT") return reply.code(403).send({ error: "STUDENT_ONLY" });
    const { courseId } = request.params as { courseId: string };
    const student = await database.student.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!student) return reply.code(403).send({ error: "STUDENT_PROFILE_REQUIRED" });
    const enrolled = await database.enrolment.findFirst({ where: { courseId, studentId: student.id }, select: { id: true } });
    if (!enrolled) return reply.code(403).send({ error: "COURSE_ACCESS_DENIED" });
    const completed = await database.lessonProgress.findMany({
      where: { studentId: student.id, lesson: { courseId, published: true } },
      select: { lessonId: true, completedAt: true }
    });
    return { completed };
  });

  app.post("/api/learning/courses/:courseId/lessons/:lessonId/complete", async (request, reply) => {
    if (!database?.courseLesson || !database.enrolment || !database.student || !database.lessonProgress) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (user.role !== "STUDENT") return reply.code(403).send({ error: "STUDENT_ONLY" });
    const { courseId, lessonId } = request.params as { courseId: string; lessonId: string };
    const student = await database.student.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!student) return reply.code(403).send({ error: "STUDENT_PROFILE_REQUIRED" });
    const lesson = await database.courseLesson.findFirst({ where: { id: lessonId, courseId, published: true }, select: { id: true } });
    if (!lesson) return reply.code(404).send({ error: "LESSON_NOT_FOUND" });
    const enrolled = await database.enrolment.findFirst({ where: { courseId, studentId: student.id }, select: { id: true } });
    if (!enrolled) return reply.code(403).send({ error: "COURSE_ACCESS_DENIED" });
    const progress = await database.lessonProgress.upsert({
      where: { studentId_lessonId: { studentId: student.id, lessonId } },
      create: { studentId: student.id, lessonId },
      update: { completedAt: new Date() }
    });
    return { progress: { lessonId: progress.lessonId, completedAt: progress.completedAt } };
  });

  // Gestion des inscriptions ESTIM LEARNING — réservée aux enseignants du cours et à l'administration.
  app.get("/api/learning/courses/:courseId/enrolments", async (request, reply) => {
    if (!database?.course || !database.enrolment) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const enrolments = await database.enrolment.findMany({
      where: { courseId },
      orderBy: { createdAt: "desc" },
      include: { student: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } }
    });
    return { enrolments: enrolments.map(item => ({
      id: item.id, studentId: item.studentId, studentNumber: item.student.studentNumber,
      firstName: item.student.user.firstName, lastName: item.student.user.lastName,
      programme: item.student.programme, studyLevel: item.student.studyLevel,
      enrolledAt: item.createdAt
    })) };
  });

  app.post("/api/learning/courses/:courseId/enrolments", async (request, reply) => {
    if (!database?.course || !database.enrolment || !database.student) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const parsed = z.object({ studentNumber: z.string().trim().min(2).max(64) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_STUDENT_NUMBER" });
    const student = await database.student.findUnique({ where: { studentNumber: parsed.data.studentNumber } });
    if (!student) return reply.code(404).send({ error: "STUDENT_NOT_FOUND", message: "Aucun étudiant ne correspond à ce matricule." });
    try {
      const enrolment = await database.enrolment.create({ data: { courseId, studentId: student.id } });
      return reply.code(201).send({ enrolment: { id: enrolment.id, studentNumber: student.studentNumber } });
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002") return reply.code(409).send({ error: "ALREADY_ENROLLED", message: "Cet étudiant est déjà inscrit à ce cours." });
      throw error;
    }
  });

  app.delete("/api/learning/courses/:courseId/enrolments/:enrolmentId", async (request, reply) => {
    if (!database?.course || !database.enrolment) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId, enrolmentId } = request.params as { courseId: string; enrolmentId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const enrolment = await database.enrolment.findFirst({ where: { id: enrolmentId, courseId }, select: { id: true } });
    if (!enrolment) return reply.code(404).send({ error: "ENROLMENT_NOT_FOUND" });
    await database.enrolment.delete({ where: { id: enrolment.id } });
    return reply.code(204).send();
  });

  // Course content: teacher-owned publication, enrolled-student reading.
  app.post("/api/learning/courses/:courseId/lessons", async (request, reply) => {
    if (!database?.course || !database.courseLesson) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const parsed = z.object({ title: z.string().trim().min(2).max(160), description: z.string().trim().max(2000).optional(), videoUrl: z.string().url().max(1000).optional(), content: z.string().max(20000).optional(), position: z.number().int().min(0).max(10000).default(0), published: z.boolean().default(false) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_LESSON" });
    const lesson = await database.courseLesson.create({ data: { courseId, ...parsed.data } });
    return reply.code(201).send({ lesson });
  });

  app.post("/api/learning/courses/:courseId/resources", async (request, reply) => {
    if (!database?.course || !database.courseResource) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const parsed = z.object({ title: z.string().trim().min(2).max(160), description: z.string().trim().max(2000).optional(), resourceUrl: z.string().url().max(1000), mimeType: z.string().max(120).optional() }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_RESOURCE" });
    const resource = await database.courseResource.create({ data: { courseId, ...parsed.data } });
    return reply.code(201).send({ resource });
  });

  app.post("/api/learning/courses/:courseId/quizzes", async (request, reply) => {
    if (!database?.course || !database.courseQuiz) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { courseId } = request.params as { courseId: string };
    const course = await database.course.findUnique({ where: { id: courseId }, select: { id: true, teacherId: true } });
    if (!course) return reply.code(404).send({ error: "COURSE_NOT_FOUND" });
    if (course.teacherId !== user.id && !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const parsed = z.object({ title: z.string().trim().min(2).max(160), published: z.boolean().default(false), questions: z.array(z.object({ prompt: z.string().trim().min(2).max(1000), options: z.array(z.string().trim().min(1).max(300)).min(2).max(6), correctIndex: z.number().int().min(0).max(5) }).refine(q => q.correctIndex < q.options.length)).min(1).max(50) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_QUIZ" });
    const quiz = await database.courseQuiz.create({ data: { courseId, ...parsed.data } });
    return reply.code(201).send({ quiz: { id: quiz.id, title: quiz.title, published: quiz.published } });
  });

  app.get("/api/learning/quizzes/:quizId", async (request, reply) => {
    if (!database?.courseQuiz || !database.enrolment) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { quizId } = request.params as { quizId: string };
    const quiz = await database.courseQuiz.findUnique({ where: { id: quizId }, include: { course: { select: { id: true, teacherId: true } } } });
    if (!quiz) return reply.code(404).send({ error: "QUIZ_NOT_FOUND" });
    const enrolled = user.role === "STUDENT" && database.student ? Boolean(await database.enrolment.findFirst({ where: { courseId: quiz.courseId, student: { userId: user.id } }, select: { id: true } })) : false;
    const permitted = quiz.course.teacherId === user.id || ["ADMIN", "SUPER_ADMIN"].includes(user.role) || (enrolled && quiz.published);
    if (!permitted) return reply.code(403).send({ error: "QUIZ_ACCESS_DENIED" });
    const questions = Array.isArray(quiz.questions) ? quiz.questions as Array<{prompt:string;options:string[]}> : [];
    return { quiz: { id: quiz.id, title: quiz.title, questions: questions.map(q => ({ prompt: q.prompt, options: q.options })) } };
  });

  app.post("/api/learning/quizzes/:quizId/attempts", async (request, reply) => {
    if (!database?.courseQuiz || !database.quizAttempt || !database.student || !database.enrolment) return reply.code(503).send({ error: "LEARNING_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (user.role !== "STUDENT") return reply.code(403).send({ error: "STUDENT_ONLY" });
    const student = await database.student.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!student) return reply.code(403).send({ error: "STUDENT_PROFILE_REQUIRED" });
    const { quizId } = request.params as { quizId: string };
    const quiz = await database.courseQuiz.findUnique({ where: { id: quizId } });
    if (!quiz || !quiz.published) return reply.code(404).send({ error: "QUIZ_NOT_AVAILABLE" });
    const enrolled = await database.enrolment.findFirst({ where: { courseId: quiz.courseId, studentId: student.id }, select: { id: true } });
    if (!enrolled) return reply.code(403).send({ error: "COURSE_ACCESS_DENIED" });
    const questions = Array.isArray(quiz.questions) ? quiz.questions as Array<{prompt:string;options:string[];correctIndex:number}> : [];
    const parsed = z.object({ answers: z.array(z.number().int().min(0).max(5)).length(questions.length) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_ANSWERS" });
    const score = questions.reduce((sum, question, index) => sum + (parsed.data.answers[index] === question.correctIndex ? 1 : 0), 0);
    const attempt = await database.quizAttempt.create({ data: { quizId, studentId: student.id, answers: parsed.data.answers, score, total: questions.length } });
    return reply.code(201).send({ attempt: { id: attempt.id, score, total: questions.length, submittedAt: attempt.submittedAt } });
  });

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

  app.get("/api/workspaces/:workspaceId/members", async (request, reply) => {
    if (!database?.workspace) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const workspace = await database.workspace.findFirst({
      where: { id: workspaceId, archivedAt: null, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
      select: { id: true, ownerId: true, members: { select: { id: true, userId: true, role: true, joinedAt: true, user: { select: { firstName: true, lastName: true, email: true } } } } }
    });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    return { members: workspace.members, canManage: workspace.ownerId === user.id };
  });

  app.patch("/api/workspaces/:workspaceId/members/:memberId", async (request, reply) => {
    if (!database?.workspace || !database.workspaceMember) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, memberId } = request.params as { workspaceId: string; memberId: string };
    const workspace = await database.workspace.findFirst({
      where: { id: workspaceId, ownerId: user.id, archivedAt: null },
      select: { id: true }
    });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const input = z.object({ role: z.enum(["EDITOR", "COMMENTER", "VIEWER"]) }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const member = await database.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
      select: { id: true, role: true, userId: true }
    });
    if (!member || member.role === "OWNER" || member.userId === user.id) {
      return reply.code(404).send({ error: "MEMBER_NOT_FOUND" });
    }
    const updated = await database.workspaceMember.update({
      where: { id: member.id },
      data: { role: input.data.role },
      select: { id: true, userId: true, role: true, joinedAt: true }
    });
    return { member: updated };
  });

  app.delete("/api/workspaces/:workspaceId/members/:memberId", async (request, reply) => {
    if (!database?.workspace || !database.workspaceMember) return reply.code(503).send({ error: "WORKSPACE_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, memberId } = request.params as { workspaceId: string; memberId: string };
    const workspace = await database.workspace.findFirst({ where: { id: workspaceId, ownerId: user.id, archivedAt: null }, select: { id: true } });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const member = await database.workspaceMember.findFirst({ where: { id: memberId, workspaceId }, select: { id: true, role: true, userId: true } });
    if (!member || member.role === "OWNER" || member.userId === user.id) return reply.code(404).send({ error: "MEMBER_NOT_FOUND" });
    await database.workspaceMember.delete({ where: { id: member.id } });
    return reply.code(204).send();
  });

  app.get("/api/workspaces/:workspaceId/invitations", async (request, reply) => {
    if (!database?.workspace || !database.workspaceInvitation) return reply.code(503).send({ error: "INVITATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const workspace = await database.workspace.findFirst({ where: { id: workspaceId, ownerId: user.id, archivedAt: null }, select: { id: true } });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const invitations = await database.workspaceInvitation.findMany({
      where: { workspaceId, status: "PENDING", expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, status: true, expiresAt: true, createdAt: true }
    });
    return { invitations };
  });

  app.post("/api/workspaces/:workspaceId/invitations", async (request, reply) => {
    if (!database?.workspace || !database.workspaceInvitation || !database.user) return reply.code(503).send({ error: "INVITATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const workspace = await database.workspace.findFirst({ where: { id: workspaceId, ownerId: user.id, archivedAt: null }, select: { id: true } });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const input = z.object({ email: z.string().trim().email().max(254), role: z.enum(["EDITOR", "COMMENTER", "VIEWER"]).default("EDITOR") }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const email = input.data.email.toLowerCase();
    if (email === user.email.toLowerCase()) return reply.code(400).send({ error: "CANNOT_INVITE_SELF" });
    const recipient = await database.user.findFirst({ where: { email } });
    if (!recipient || recipient.status !== "ACTIVE") return reply.code(404).send({ error: "RECIPIENT_NOT_AVAILABLE", message: "Aucun compte actif ne correspond à cette adresse e-mail." });
    const existingMember = await database.workspaceMember?.findUnique({ where: { workspaceId_userId: { workspaceId, userId: recipient.id } } });
    if (existingMember) return reply.code(409).send({ error: "ALREADY_MEMBER" });
    const pending = await database.workspaceInvitation.findFirst({ where: { workspaceId, email, status: "PENDING", expiresAt: { gt: new Date() } } });
    if (pending) return reply.code(409).send({ error: "INVITATION_ALREADY_PENDING" });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const invitation = await database.workspaceInvitation.create({
      data: { workspaceId, senderId: user.id, recipientId: recipient.id, email, tokenHash: digestToken(token), role: input.data.role, expiresAt },
      select: { id: true, email: true, role: true, expiresAt: true }
    });
    return reply.code(201).send({ invitation, token });
  });

  app.delete("/api/workspaces/:workspaceId/invitations/:invitationId", async (request, reply) => {
    if (!database?.workspace || !database.workspaceInvitation) return reply.code(503).send({ error: "INVITATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, invitationId } = request.params as { workspaceId: string; invitationId: string };
    const workspace = await database.workspace.findFirst({ where: { id: workspaceId, ownerId: user.id, archivedAt: null }, select: { id: true } });
    if (!workspace) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const changed = await database.workspaceInvitation.updateMany({ where: { id: invitationId, workspaceId, status: "PENDING" }, data: { status: "REVOKED" } });
    if (!changed.count) return reply.code(404).send({ error: "INVITATION_NOT_FOUND" });
    return reply.code(204).send();
  });

  app.post("/api/workspace-invitations/accept", async (request, reply) => {
    if (!database?.workspaceInvitation || !database.workspaceMember) return reply.code(503).send({ error: "INVITATIONS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const input = z.object({ token: z.string().min(40).max(100) }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const invitation = await database.workspaceInvitation.findUnique({ where: { tokenHash: digestToken(input.data.token) } });
    if (!invitation || invitation.status !== "PENDING") return reply.code(404).send({ error: "INVITATION_NOT_FOUND" });
    if (invitation.expiresAt <= new Date()) {
      await database.workspaceInvitation.update({ where: { id: invitation.id }, data: { status: "EXPIRED" } });
      return reply.code(410).send({ error: "INVITATION_EXPIRED" });
    }
    if (invitation.email.toLowerCase() !== user.email.toLowerCase() || (invitation.recipientId && invitation.recipientId !== user.id)) {
      return reply.code(403).send({ error: "INVITATION_EMAIL_MISMATCH", message: "Connectez-vous avec l'adresse e-mail qui a reçu l'invitation." });
    }
    const existing = await database.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: invitation.workspaceId, userId: user.id } } });
    if (!existing) await database.workspaceMember.create({ data: { workspaceId: invitation.workspaceId, userId: user.id, role: invitation.role } });
    await database.workspaceInvitation.update({ where: { id: invitation.id }, data: { status: "ACCEPTED", acceptedAt: new Date(), recipientId: user.id } });
    return { accepted: true, workspaceId: invitation.workspaceId, role: invitation.role };
  });

  app.get("/api/workspaces/:workspaceId/documents/:documentId/comments", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceComment || !database.workspaceDocument) return reply.code(503).send({ error: "COMMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId } = request.params as { workspaceId: string; documentId: string };
    const membership = await database.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId: user.id } } });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const document = await database.workspaceDocument.findFirst({ where: { id: documentId, workspaceId }, select: { id: true } });
    if (!document) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    const comments = await database.workspaceComment.findMany({
      where: { workspaceId, documentId },
      orderBy: { createdAt: "asc" },
      select: { id: true, body: true, resolvedAt: true, createdAt: true, updatedAt: true, author: { select: { id: true, firstName: true, lastName: true } } }
    });
    return { comments, currentUserId: user.id, canComment: ["OWNER", "EDITOR", "COMMENTER"].includes(membership.role), canManage: membership.role === "OWNER" };
  });

  app.post("/api/workspaces/:workspaceId/documents/:documentId/comments", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceComment || !database.workspaceDocument) return reply.code(503).send({ error: "COMMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId } = request.params as { workspaceId: string; documentId: string };
    const membership = await database.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId: user.id } } });
    if (!membership || !["OWNER", "EDITOR", "COMMENTER"].includes(membership.role)) return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const input = z.object({ body: z.string().trim().min(1).max(5000) }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const document = await database.workspaceDocument.findFirst({ where: { id: documentId, workspaceId }, select: { id: true } });
    if (!document) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    const comment = await database.workspaceComment.create({
      data: { workspaceId, documentId, authorId: user.id, body: input.data.body },
      select: { id: true, body: true, resolvedAt: true, createdAt: true, updatedAt: true, author: { select: { id: true, firstName: true, lastName: true } } }
    });
    return reply.code(201).send({ comment });
  });

  app.patch("/api/workspaces/:workspaceId/documents/:documentId/comments/:commentId", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceComment) return reply.code(503).send({ error: "COMMENTS_UNAVAILABLE" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId, commentId } = request.params as { workspaceId: string; documentId: string; commentId: string };
    const membership = await database.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId: user.id } } });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const input = z.object({ resolved: z.boolean() }).safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_REQUEST" });
    const comment = await database.workspaceComment.findFirst({ where: { id: commentId, workspaceId, documentId }, select: { id: true, authorId: true } });
    if (!comment) return reply.code(404).send({ error: "COMMENT_NOT_FOUND" });
    if (comment.authorId !== user.id && membership.role !== "OWNER") return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    const updated = await database.workspaceComment.update({
      where: { id: commentId },
      data: { resolvedAt: input.data.resolved ? new Date() : null },
      select: { id: true, body: true, resolvedAt: true, createdAt: true, updatedAt: true }
    });
    return { comment: updated };
  });

  app.get("/api/workspaces/:workspaceId/documents/:documentId/revisions", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument || !database.workspaceRevision) {
      return reply.code(503).send({ error: "REVISIONS_UNAVAILABLE" });
    }
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId } = request.params as { workspaceId: string; documentId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    const document = await database.workspaceDocument.findFirst({
      where: { id: documentId, workspaceId },
      select: { id: true, version: true }
    });
    if (!document) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    const revisions = await database.workspaceRevision.findMany({
      where: { workspaceId, documentId },
      orderBy: { version: "desc" },
      select: {
        id: true,
        version: true,
        createdAt: true,
        author: { select: { id: true, firstName: true, lastName: true } }
      }
    });
    return { revisions, currentVersion: document.version, canRestore: ["OWNER", "EDITOR"].includes(membership.role) };
  });

  app.post("/api/workspaces/:workspaceId/documents/:documentId/revisions/:revisionId/restore", async (request, reply) => {
    if (!database?.workspaceMember || !database.workspaceDocument || !database.workspaceRevision) {
      return reply.code(503).send({ error: "REVISIONS_UNAVAILABLE" });
    }
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId, documentId, revisionId } = request.params as { workspaceId: string; documentId: string; revisionId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership) return reply.code(404).send({ error: "WORKSPACE_NOT_FOUND" });
    if (!["OWNER", "EDITOR"].includes(membership.role)) {
      return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    }
    const current = await database.workspaceDocument.findFirst({
      where: { id: documentId, workspaceId },
      select: { id: true, version: true }
    });
    if (!current) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    const revision = await database.workspaceRevision.findFirst({
      where: { id: revisionId, workspaceId, documentId },
      select: { id: true, version: true, content: true }
    });
    if (!revision) return reply.code(404).send({ error: "REVISION_NOT_FOUND" });
    const changed = await database.workspaceDocument.updateMany({
      where: { id: documentId, workspaceId, version: current.version },
      data: { content: revision.content as Prisma.InputJsonValue, version: { increment: 1 } }
    });
    if (changed.count !== 1) return reply.code(409).send({ error: "VERSION_CONFLICT" });
    const restored = await database.workspaceDocument.findFirst({
      where: { id: documentId, workspaceId }
    });
    if (!restored) return reply.code(404).send({ error: "DOCUMENT_NOT_FOUND" });
    await database.workspaceRevision.create({
      data: {
        workspaceId,
        documentId,
        authorId: user.id,
        version: restored.version,
        content: restored.content as Prisma.InputJsonValue
      }
    });
    return { document: restored, restoredFromVersion: revision.version };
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
    // Vérifier l'identité et les droits avant la disponibilité des fonctions d'historique :
    // un membre sans droit d'édition doit toujours recevoir 403, même si les révisions
    // ne sont pas configurées sur cette instance.
    if (!database?.workspaceMember || !database.workspaceDocument) {
      return reply.code(503).send({ error: "DOCUMENTS_UNAVAILABLE" });
    }
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const { workspaceId } = request.params as { workspaceId: string };
    const membership = await database.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } }
    });
    if (!membership || !["OWNER", "EDITOR"].includes(membership.role)) {
      return reply.code(403).send({ error: "INSUFFICIENT_PERMISSIONS" });
    }
    if (!database.workspaceRevision) {
      return reply.code(503).send({ error: "REVISIONS_UNAVAILABLE" });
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
    await database.workspaceRevision.create({
      data: {
        workspaceId,
        documentId: document.id,
        authorId: user.id,
        version: document.version,
        content: document.content as Prisma.InputJsonValue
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
