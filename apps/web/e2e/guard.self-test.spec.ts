import fs from "node:fs";
import { test, expect, NEXT_SERVER_LOG_PATH } from "./fixtures/guard";

test.describe("E2E Guard self-test (P2.2)", () => {
  test("(a) unexpected 404 on /api/** causes guard to fail", async ({ page }) => {
    test.fail(true, "Expected guard to fail on undeclared 404 /api/** response.");

    await page.route("**/api/guard-self-test-missing", async (route) => {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          status: 404,
          code: "ERR_NOT_FOUND",
          message: "Not found",
        }),
      });
    });

    await page.goto("/next.svg");
    const status = await page.evaluate(async () => {
      const res = await fetch("/api/guard-self-test-missing");
      return res.status;
    });
    expect(status).toBe(404);
  });

  test("(b) unauthenticated GET /accounts/me returning 401 does NOT fail guard", async ({ page }) => {
    await page.route("**/api/identity/accounts/me", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          status: 401,
          code: "ERR_UNAUTHORIZED",
          message: "Unauthorized",
        }),
      });
    });

    await page.goto("/next.svg");
    const status = await page.evaluate(async () => {
      const res = await fetch("/api/identity/accounts/me");
      return res.status;
    });
    expect(status).toBe(401);
  });

  test("(c) test with zero /api/** requests causes guard to fail", async ({ page }) => {
    test.fail(true, "Expected guard anti-false-pass check to fail when 0 /api/** calls occur.");

    await page.goto("/next.svg");
    expect(page.url()).toContain("/next.svg");
  });

  test("(d) server component error written to next-server.log causes guard to fail", async ({
    page,
    allowZeroApiCalls,
  }) => {
    test.fail(true, "Expected guard to fail when test-results/next-server.log records a server error.");

    allowZeroApiCalls("Isolates the next-server.log scanner without making /api/** calls.");
    expect(fs.existsSync(NEXT_SERVER_LOG_PATH)).toBe(true);

    await page.goto("/next.svg");

    fs.appendFileSync(
      NEXT_SERVER_LOG_PATH,
      [
        " ⨯ Error: Simulated Server Component render failure (guard self-test)",
        "    at SimulatedServerPage (src/app/page.tsx:1:1)",
        " GET /simulated-server-error 500 in 12ms",
        "",
      ].join("\n"),
      "utf8",
    );
  });
});
