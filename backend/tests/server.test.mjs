import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { buildApp } from "../dist/server.js";

let app;

before(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp();
});

after(async () => {
  await app.close();
});

test("GET /api/health répond avec le statut de santé attendu", async () => {
  const response = await app.inject({ method: "GET", url: "/api/health" });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.equal(body.status, "ok");
  assert.equal(body.service, "estim-connect-api");
  assert.equal(typeof body.timestamp, "string");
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
