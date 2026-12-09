import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app";
import { prisma } from "../src/lib/prisma";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("EnterpriseX API", () => {
  it("returns a successful liveness response", async () => {
    const response = await request(app)
      .get("/api/v1/health/live");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("alive");
  });

  it("checks actual PostgreSQL connectivity", async () => {
    const response = await request(app)
      .get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.checks.database).toBe("connected");
  });

  it("rejects anonymous AI requests", async () => {
    const response = await request(app)
      .post("/api/v1/ai/assist")
      .send({ question: "Explain purchase orders" });

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe("AUTHENTICATION_REQUIRED");
  });

  it("rejects malformed login requests", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "invalid", password: "" });

    expect(response.status).toBe(400);
    expect(response.body.error.code)
      .toBe("VALIDATION_ERROR");
  });

  it("rejects bootstrap without the secret", async () => {
    const response = await request(app)
      .post("/api/v1/auth/bootstrap-admin")
      .send({
        email: "admin@example.com",
        name: "Test Administrator",
        password: "StrongPassword123!"
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe("INVALID_BOOTSTRAP_SECRET");
  });

  it("returns 404 for unknown endpoints", async () => {
    const response = await request(app)
      .get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe("ROUTE_NOT_FOUND");
  });
});
