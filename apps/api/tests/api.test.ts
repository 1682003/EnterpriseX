import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app";

describe("EnterpriseX API", () => {
  it("returns a successful liveness response", async () => {
    const response = await request(app)
      .get("/api/v1/health/live");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("alive");
  });

  it("returns readiness information", async () => {
    const response = await request(app)
      .get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.data.checks.database)
      .toBe("not-integrated-yet");
  });

  it("returns a mock AI response", async () => {
    const response = await request(app)
      .post("/api/v1/ai/assist")
      .send({
        question: "Explain purchase orders"
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.provider).toBe("mock");
    expect(response.body.data.answer)
      .toContain("deterministic mock response");
  });

  it("rejects invalid AI requests", async () => {
    const response = await request(app)
      .post("/api/v1/ai/assist")
      .send({
        question: "x"
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 for unknown endpoints", async () => {
    const response = await request(app)
      .get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ROUTE_NOT_FOUND");
  });
});
