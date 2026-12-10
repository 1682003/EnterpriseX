import { test, expect } from "@playwright/test";

const apiBase =
  process.env.E2E_API_URL || "http://127.0.0.1:4401/api/v1";

test("API liveness endpoint responds successfully", async ({ request }) => {
  const response = await request.get(`${apiBase}/health/live`);

  expect(response.status()).toBe(200);
});

test("API readiness endpoint responds successfully", async ({ request }) => {
  const response = await request.get(`${apiBase}/health/ready`);

  expect(response.status()).toBe(200);
});
