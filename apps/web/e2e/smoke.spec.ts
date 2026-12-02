import { test, expect } from "./fixtures/guard";
import { getAuthStatePath } from "./global-setup";

test.describe("5-role live smoke verification", () => {
  test.describe("buyer", () => {
    test.use({ storageState: getAuthStatePath("buyer") });

    test("opens buyer home page with real authenticated session", async ({ page, guard }) => {
      const meResponsePromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/accounts/me",
      );

      await page.goto("/", { waitUntil: "domcontentloaded" });
      const meResponse = await meResponsePromise;
      expect(meResponse.status()).toBe(200);

      await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator("main")).toBeVisible();
      expect(guard.getApiRecords().length).toBeGreaterThan(0);
    });
  });

  test.describe("org-manager", () => {
    test.use({ storageState: getAuthStatePath("org-manager") });

    test("opens organization workspace home (/org -> /org/events)", async ({ page, guard }) => {
      const membershipPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );

      await page.goto("/org", { waitUntil: "domcontentloaded" });
      const membershipResponse = await membershipPromise;
      expect(membershipResponse.status()).toBe(200);

      await expect(page).toHaveURL(/\/org\/events(?:\?|$)/);
      await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator("#main-content")).toBeVisible();
      expect(guard.getApiRecords().length).toBeGreaterThan(0);
    });
  });

  test.describe("event-manager", () => {
    test.use({ storageState: getAuthStatePath("event-manager") });

    test("opens organization workspace home (/org -> /org/events)", async ({ page, guard }) => {
      const membershipPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );

      await page.goto("/org", { waitUntil: "domcontentloaded" });
      const membershipResponse = await membershipPromise;
      expect(membershipResponse.status()).toBe(200);

      await expect(page).toHaveURL(/\/org\/events(?:\?|$)/);
      await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator("#main-content")).toBeVisible();
      expect(guard.getApiRecords().length).toBeGreaterThan(0);
    });
  });

  test.describe("checkin-staff", () => {
    test.use({ storageState: getAuthStatePath("checkin-staff") });

    test("opens /org and receives scanner-app notice for CHECKIN_STAFF", async ({ page, guard }) => {
      const membershipPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );

      await page.goto("/org", { waitUntil: "domcontentloaded" });
      const membershipResponse = await membershipPromise;
      expect(membershipResponse.status()).toBe(200);

      await expect(page).toHaveURL(/\/org(?:\/events)?(?:\?|$)/);
      await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator("#main-content")).toBeVisible();
      await expect(page.getByRole("heading")).toBeVisible();
      expect(guard.getApiRecords().length).toBeGreaterThan(0);
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: getAuthStatePath("admin") });

    test("opens admin home page (/admin) with PLATFORM_ADMIN access", async ({ page, guard }) => {
      const staffPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/platform-staff/me",
      );

      await page.goto("/admin", { waitUntil: "domcontentloaded" });
      const staffResponse = await staffPromise;
      expect(staffResponse.status()).toBe(200);

      await expect(page).toHaveURL(/\/admin(?:\/|\?|$)/);
      await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator("#main-content")).toBeVisible();
      expect(guard.getApiRecords().length).toBeGreaterThan(0);
    });
  });
});
