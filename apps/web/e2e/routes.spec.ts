import { test, expect } from "@playwright/test";

const routes = [
  "/",
  "/approvals",
  "/finance",
  "/integrations",
  "/inventory",
  "/procurement",
  "/reports",
  "/sales",
  "/settings",
  "/vendors",
];

for (const route of routes) {
  test(`Application route loads: ${route}`, async ({ page }) => {
    const pageErrors: string[] = [];

    page.on("pageerror", error => {
      pageErrors.push(error.message);
    });

    const response = await page.goto(route, {
      waitUntil: "domcontentloaded",
    });

    expect(response, `No response received for ${route}`).not.toBeNull();
    expect(response!.status(), `HTTP error on ${route}`).toBeLessThan(400);

    const bodyText = (await page.locator("body").innerText()).trim();
    expect(bodyText.length, `Empty page: ${route}`).toBeGreaterThan(0);

    expect(
      pageErrors,
      `Uncaught browser errors on ${route}`,
    ).toEqual([]);
  });
}

test("Frontend application has a valid document title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/\S+/);
});
