import { describe, expect, it, afterAll } from "vitest";
import request from "supertest";
import { app } from "../src/app";
import { prisma } from "../src/lib/prisma";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Observability metrics", () => {
  it("exposes Prometheus metrics", async () => {
    const response = await request(app).get("/api/v1/metrics");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/plain");
    expect(response.text).toContain("enterprisex_process_uptime_seconds");
    expect(response.text).toContain("enterprisex_http_requests_total");
    expect(response.text).toContain("enterprisex_http_request_duration_seconds");
  });

  it("returns a request correlation ID", async () => {
    const response = await request(app).get("/api/v1/health/live");
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("does not expose authorization credentials in metrics", async () => {
    const response = await request(app).get("/api/v1/metrics");
    expect(response.text).not.toContain("Bearer ");
    expect(response.text).not.toContain("authorization");
  });
});
