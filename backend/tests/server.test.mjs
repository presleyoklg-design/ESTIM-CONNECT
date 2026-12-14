import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { buildApp, hashPassword } from "../dist/server.js";

let app;

before(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp({ database: null });
});

after(async () => {
  await app.close();
});

test("GET /api/health confirme que le processus API répond", async () => {
  const response = await app.inject({ method: "GET", url: "/api/health" });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.equal(body.status, "ok");
  assert.equal(body.service, "estim-connect-api");
  assert.equal(typeof body.timestamp, "string");
});

test("GET /api/ready refuse la disponibilité si PostgreSQL n'est pas configuré", async () => {
  const response = await app.inject({ method: "GET", url: "/api/ready" });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), {
    status: "not_ready",
    service: "estim-connect-api",
    database: "not_configured"
  });
});

test("GET /api/ready confirme une connexion PostgreSQL fonctionnelle", async () => {
  let queryCalled = false;
  let disconnectCalled = false;
  const database = {
    $queryRawUnsafe: async (query) => {
      queryCalled = query === "SELECT 1";
      return [{ "?column?": 1 }];
    },
    $disconnect: async () => {
      disconnectCalled = true;
    }
  };
  const readyApp = await buildApp({ database });

  try {
    const response = await readyApp.inject({ method: "GET", url: "/api/ready" });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      status: "ready",
      service: "estim-connect-api",
      database: "connected"
    });
    assert.equal(queryCalled, true);
  } finally {
    await readyApp.close();
  }

  assert.equal(disconnectCalled, true);
});

test("GET /api/ready signale une base indisponible sans exposer son erreur", async () => {
  const database = {
    $queryRawUnsafe: async () => {
      throw new Error("détail interne confidentiel");
    },
    $disconnect: async () => {}
  };
  const readyApp = await buildApp({ database });

  try {
    const response = await readyApp.inject({ method: "GET", url: "/api/ready" });
    assert.equal(response.statusCode, 503);
    assert.deepEqual(response.json(), {
      status: "not_ready",
      service: "estim-connect-api",
      database: "unavailable"
    });
    assert.equal(response.body.includes("détail interne confidentiel"), false);
  } finally {
    await readyApp.close();
  }
});

test("une route inconnue retourne une erreur 404 structurée", async () => {
  const response = await app.inject({ method: "GET", url: "/api/route-inconnue" });
  assert.equal(response.statusCode, 404);
  assert.equal(response.json().error, "NOT_FOUND");
});

test("les en-têtes de sécurité HTTP sont présents", async () => {
  const response = await app.inject({ method: "GET", url: "/api/health" });
  assert.ok(response.headers["x-content-type-options"]);
  assert.ok(response.headers["x-frame-options"]);
});


test("POST /api/auth/login accepte un matricule étudiant et ouvre une session", async () => {
  const password = "MotDePasse-Test-2026";
  const user = {
    id: "student-1",
    email: "etudiant@example.com",
    passwordHash: await hashPassword(password),
    firstName: "Amina",
    lastName: "Test",
    role: "STUDENT",
    status: "ACTIVE",
    student: { studentNumber: "EST-2026-001", programme: "GRH", studyLevel: "Licence 3" }
  };
  let createdSession;
  const database = {
    user: { findFirst: async ({ where }) => {
      assert.equal(where.OR[1].student.is.studentNumber, "EST-2026-001");
      return user;
    }},
    session: {
      create: async ({ data }) => { createdSession = data; return { id: "session-1", ...data }; },
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {},
      deleteMany: async () => ({ count: 1 })
    },
    $disconnect: async () => {}
  };
  const authApp = await buildApp({ database });

  try {
    const response = await authApp.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { identifier: "EST-2026-001", password }
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.user.studentNumber, "EST-2026-001");
    assert.equal(body.user.role, "STUDENT");
    assert.equal(typeof body.token, "string");
    assert.ok(createdSession.tokenHash);
    assert.equal(createdSession.userId, "student-1");
  } finally {
    await authApp.close();
  }
});

test("POST /api/auth/login rejette une requête sans identifiant valide", async () => {
  const database = {
    user: { findFirst: async () => null },
    session: { create: async () => ({}) },
    $disconnect: async () => {}
  };
  const authApp = await buildApp({ database });

  try {
    const response = await authApp.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { identifier: "", password: "x" }
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error, "INVALID_REQUEST");
  } finally {
    await authApp.close();
  }
});

test("POST /api/workspaces refuse une requête sans session", async () => {
  const database = {
    session: { findUnique: async () => null, delete: async () => {} },
    workspace: { create: async () => { throw new Error("ne doit pas être appelé"); } },
    $disconnect: async () => {}
  };
  const workspaceApp = await buildApp({ database });
  try {
    const response = await workspaceApp.inject({
      method: "POST",
      url: "/api/workspaces",
      payload: { name: "Groupe mémoire" }
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().error, "UNAUTHENTICATED");
  } finally {
    await workspaceApp.close();
  }
});

test("GET /api/workspaces/:id/documents/:documentId/comments exige une session authentifiée", async () => {
  const database = {
    session: { findUnique: async () => null, delete: async () => {} },
    workspaceMember: { findUnique: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceComment: { findMany: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceDocument: { findFirst: async () => { throw new Error("ne doit pas être appelé"); } },
    $disconnect: async () => {}
  };
  const commentsApp = await buildApp({ database });
  try {
    const response = await commentsApp.inject({
      method: "GET",
      url: "/api/workspaces/workspace-1/documents/document-1/comments",
      headers: { authorization: "Bearer " + "f".repeat(43) }
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().error, "UNAUTHENTICATED");
  } finally {
    await commentsApp.close();
  }
});

test("POST /api/workspaces/:id/documents/:documentId/comments exige une session authentifiée", async () => {
  const database = {
    session: { findUnique: async () => null, delete: async () => {} },
    workspaceMember: { findUnique: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceComment: { create: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceDocument: { findFirst: async () => { throw new Error("ne doit pas être appelé"); } },
    $disconnect: async () => {}
  };
  const commentsApp = await buildApp({ database });
  try {
    const response = await commentsApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/documents/document-1/comments",
      headers: { authorization: "Bearer " + "g".repeat(43) },
      payload: { body: "Commentaire de test" }
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().error, "UNAUTHENTICATED");
  } finally {
    await commentsApp.close();
  }
});

test("POST /api/workspaces/:id/invitations exige une session authentifiée", async () => {
  const database = {
    session: { findUnique: async () => null, delete: async () => {} },
    workspace: { findFirst: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceInvitation: { create: async () => { throw new Error("ne doit pas être appelé"); } },
    user: { findFirst: async () => null },
    workspaceMember: { findUnique: async () => null },
    $disconnect: async () => {}
  };
  const inviteApp = await buildApp({ database });
  try {
    const response = await inviteApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/invitations",
      headers: { authorization: "Bearer " + "c".repeat(43) },
      payload: { email: "membre@example.com", role: "EDITOR" }
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().error, "UNAUTHENTICATED");
  } finally {
    await inviteApp.close();
  }
});

test("POST /api/workspace-invitations/accept exige une session authentifiée", async () => {
  const database = {
    session: { findUnique: async () => null, delete: async () => {} },
    workspaceInvitation: { findUnique: async () => { throw new Error("ne doit pas être appelé"); } },
    workspaceMember: { findUnique: async () => null, create: async () => ({}) },
    $disconnect: async () => {}
  };
  const inviteApp = await buildApp({ database });
  try {
    const response = await inviteApp.inject({
      method: "POST",
      url: "/api/workspace-invitations/accept",
      headers: { authorization: "Bearer " + "d".repeat(43) },
      payload: { token: "e".repeat(43) }
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().error, "UNAUTHENTICATED");
  } finally {
    await inviteApp.close();
  }
});

test("POST /api/workspaces crée un espace avec son propriétaire", async () => {
  const user = { id: "student-owner", status: "ACTIVE" };
  let createInput;
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspace: {
      create: async ({ data }) => {
        createInput = data;
        return { id: "workspace-1", name: data.name, ownerId: data.ownerId, kind: data.kind };
      }
    },
    $disconnect: async () => {}
  };
  const workspaceApp = await buildApp({ database });
  try {
    const response = await workspaceApp.inject({
      method: "POST",
      url: "/api/workspaces",
      headers: { authorization: "Bearer " + "a".repeat(43) },
      payload: { name: "Groupe mémoire", kind: "THESIS" }
    });
    assert.equal(response.statusCode, 201);
    assert.equal(response.json().workspace.id, "workspace-1");
    assert.equal(createInput.ownerId, "student-owner");
    assert.deepEqual(createInput.members.create, { userId: "student-owner", role: "OWNER" });
  } finally {
    await workspaceApp.close();
  }
});

test("un membre en lecture seule ne peut pas créer de document", async () => {
  const user = { id: "student-viewer", status: "ACTIVE" };
  let documentCreated = false;
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspaceMember: {
      findUnique: async () => ({ role: "VIEWER" })
    },
    workspaceDocument: {
      create: async () => { documentCreated = true; return {}; }
    },
    $disconnect: async () => {}
  };
  const workspaceApp = await buildApp({ database });
  try {
    const response = await workspaceApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/documents",
      headers: { authorization: "Bearer " + "b".repeat(43) },
      payload: { title: "Document partagé", content: {} }
    });
    assert.equal(response.statusCode, 403);
    assert.equal(response.json().error, "INSUFFICIENT_PERMISSIONS");
    assert.equal(documentCreated, false);
  } finally {
    await workspaceApp.close();
  }
});

test("le propriétaire peut modifier le rôle d'un membre sans pouvoir attribuer le rôle OWNER", async () => {
  const user = { id: "student-owner", email: "owner@example.com", status: "ACTIVE" };
  let updatedMember;
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspace: {
      findFirst: async ({ where }) => where.ownerId === user.id ? { id: "workspace-1" } : null
    },
    workspaceMember: {
      findFirst: async ({ where }) => where.id === "member-1" ? {
        id: "member-1", userId: "student-member", role: "EDITOR"
      } : null,
      update: async ({ where, data }) => {
        updatedMember = { id: where.id, userId: "student-member", role: data.role };
        return updatedMember;
      }
    },
    $disconnect: async () => {}
  };
  const workspaceApp = await buildApp({ database });
  try {
    const headers = { authorization: "Bearer " + "h".repeat(43) };
    const response = await workspaceApp.inject({
      method: "PATCH",
      url: "/api/workspaces/workspace-1/members/member-1",
      headers,
      payload: { role: "COMMENTER" }
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().member.role, "COMMENTER");
    assert.equal(updatedMember.role, "COMMENTER");

    const forbidden = await workspaceApp.inject({
      method: "PATCH",
      url: "/api/workspaces/workspace-1/members/member-1",
      headers,
      payload: { role: "OWNER" }
    });
    assert.equal(forbidden.statusCode, 400);
    assert.equal(forbidden.json().error, "INVALID_REQUEST");
  } finally {
    await workspaceApp.close();
  }
});


test("GET /api/workspaces/:workspaceId/documents/:documentId/revisions retourne l'historique aux membres authentifiés", async () => {
  const user = { id: "student-history", email: "history@example.com", status: "ACTIVE" };
  let revisionQuery;
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspaceMember: {
      findUnique: async () => ({ role: "VIEWER" })
    },
    workspaceDocument: {
      findFirst: async () => ({ id: "document-1", version: 2 })
    },
    workspaceRevision: {
      findMany: async (query) => {
        revisionQuery = query;
        return [{ id: "revision-2", version: 2, createdAt: new Date(), author: { id: user.id, firstName: "Amina", lastName: "Test" } }];
      }
    },
    $disconnect: async () => {}
  };
  const historyApp = await buildApp({ database });
  try {
    const response = await historyApp.inject({
      method: "GET",
      url: "/api/workspaces/workspace-1/documents/document-1/revisions",
      headers: { authorization: "Bearer " + "i".repeat(43) }
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().currentVersion, 2);
    assert.equal(response.json().revisions[0].version, 2);
    assert.equal(revisionQuery.orderBy.version, "desc");
  } finally {
    await historyApp.close();
  }
});

test("POST /api/workspaces/:workspaceId/documents conserve la première version dans l'historique", async () => {
  const user = { id: "student-author", email: "author@example.com", status: "ACTIVE" };
  let revisionInput;
  const document = {
    id: "document-new",
    workspaceId: "workspace-1",
    title: "Premier document",
    type: "DOCUMENT",
    content: { html: "<p>Début</p>" },
    version: 1,
    createdById: user.id
  };
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspaceMember: {
      findUnique: async () => ({ role: "OWNER" })
    },
    workspaceDocument: {
      create: async () => document
    },
    workspaceRevision: {
      create: async ({ data }) => { revisionInput = data; return { id: "revision-1", ...data }; }
    },
    $disconnect: async () => {}
  };
  const createApp = await buildApp({ database });
  try {
    const response = await createApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/documents",
      headers: { authorization: "Bearer " + "j".repeat(43) },
      payload: { title: "Premier document", type: "DOCUMENT", content: { html: "<p>Début</p>" } }
    });
    assert.equal(response.statusCode, 201);
    assert.equal(revisionInput.documentId, "document-new");
    assert.equal(revisionInput.version, 1);
    assert.equal(revisionInput.authorId, user.id);
    assert.deepEqual(revisionInput.content, document.content);
  } finally {
    await createApp.close();
  }
});


test("un éditeur peut restaurer une ancienne version sans effacer l'historique", async () => {
  const user = { id: "student-restore", email: "restore@example.com", status: "ACTIVE" };
  let currentContent = { text: "Contenu actuel" };
  let currentVersion = 3;
  const createdRevisions = [];
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspaceMember: { findUnique: async () => ({ role: "EDITOR" }) },
    workspaceDocument: {
      findFirst: async () => ({ id: "document-1", version: currentVersion, content: currentContent }),
      updateMany: async ({ where, data }) => {
        if (where.version !== currentVersion) return { count: 0 };
        currentContent = data.content;
        currentVersion += data.version.increment;
        return { count: 1 };
      }
    },
    workspaceRevision: {
      findFirst: async () => ({ id: "revision-1", version: 1, content: { text: "Ancien contenu" } }),
      create: async ({ data }) => { createdRevisions.push(data); return data; }
    },
    $disconnect: async () => {}
  };
  const restoreApp = await buildApp({ database });
  try {
    const response = await restoreApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/documents/document-1/revisions/revision-1/restore",
      headers: { authorization: "Bearer " + "r".repeat(43) }
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().document.content, { text: "Ancien contenu" });
    assert.equal(response.json().document.version, 4);
    assert.equal(response.json().restoredFromVersion, 1);
    assert.equal(createdRevisions.length, 1);
    assert.equal(createdRevisions[0].version, 4);
    assert.deepEqual(createdRevisions[0].content, { text: "Ancien contenu" });
  } finally {
    await restoreApp.close();
  }
});

test("un membre en lecture seule ne peut pas restaurer une version", async () => {
  const user = { id: "student-viewer", email: "viewer@example.com", status: "ACTIVE" };
  const database = {
    session: {
      findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 60_000), user }),
      delete: async () => {}
    },
    workspaceMember: { findUnique: async () => ({ role: "VIEWER" }) },
    workspaceDocument: { findFirst: async () => ({ id: "document-1", version: 2 }) },
    workspaceRevision: {
      findFirst: async () => ({ id: "revision-1", version: 1, content: { text: "Ancien contenu" } }),
      create: async () => { throw new Error("must not create a revision"); }
    },
    $disconnect: async () => {}
  };
  const restoreApp = await buildApp({ database });
  try {
    const response = await restoreApp.inject({
      method: "POST",
      url: "/api/workspaces/workspace-1/documents/document-1/revisions/revision-1/restore",
      headers: { authorization: "Bearer " + "v".repeat(43) }
    });
    assert.equal(response.statusCode, 403);
    assert.equal(response.json().error, "INSUFFICIENT_PERMISSIONS");
  } finally {
    await restoreApp.close();
  }
});
