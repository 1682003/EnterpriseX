import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app";

describe("Assessment 08 integrations", () => {
  it("rejects anonymous integration catalog requests", async () => {
    const response = await request(app).get("/api/v1/integrations/catalog");
    expect(response.status).toBe(401);
  });

  it("rejects anonymous email delivery requests", async () => {
    const response = await request(app)
      .post("/api/v1/integrations/email/send")
      .send({
        recipient: "test@example.com",
        subject: "Test",
        template: "test",
        payload: {}
      });

    expect(response.status).toBe(401);
  });

  it("rejects anonymous document upload requests", async () => {
    const response = await request(app)
      .post("/api/v1/integrations/documents")
      .send({
        fileName: "test.txt",
        mimeType: "text/plain",
        contentBase64: "dGVzdA=="
      });

    expect(response.status).toBe(401);
  });

  it("rejects anonymous vendor synchronization requests", async () => {
    const response = await request(app)
      .post("/api/v1/integrations/vendors/sync");

    expect(response.status).toBe(401);
  });

  it("rejects anonymous accounting export requests", async () => {
    const response = await request(app)
      .get("/api/v1/integrations/accounting/export");

    expect(response.status).toBe(401);
  });

  it("rejects anonymous webhook requests", async () => {
    const response = await request(app)
      .post("/api/v1/integrations/webhooks/receive")
      .send({ eventId: "test-1", eventType: "test", payload: {} });

    expect(response.status).toBe(401);
  });
});
