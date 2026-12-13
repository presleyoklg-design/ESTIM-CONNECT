import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { buildApp } from "../dist/server.js";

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
