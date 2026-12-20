import { expect, test } from "@playwright/test";
import { HOME_HEADING, clickPrimaryNav, collectConsoleErrors, expectNoHorizontalOverflow } from "./helpers";

const STATIC_ROUTES = [
  { path: "/", heading: HOME_HEADING },
  { path: "/docs", heading: "Chạm thẻ đúng cách. Kết nối dễ dàng." },
  { path: "/b2b", heading: "Mang thương hiệu của bạn lên từng đường mạch." },
  { path: "/privacy", heading: "Dữ liệu của bạn, nói rõ từng phần." },
  { path: "/manage", heading: "Quản lý thẻ" },
] as const;

test.describe("static routes from Workers Static Assets", () => {
  for (const route of STATIC_ROUTES) {
    test(`${route.path} loads directly, refreshes and hydrates under CSP`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
      await expect(page.getByRole("heading", { level: 1, name: route.heading })).toBeVisible();
      if (route.path !== "/" && route.path !== "/manage") await expect(page.getByTestId("route-label")).toContainText(route.path);
      await expectNoHorizontalOverflow(page);

      const reload = await page.reload();
      expect(reload?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test("client navigation between static routes works", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/");
    await clickPrimaryNav(page, "Hướng dẫn");
    await expect(page).toHaveURL(/\/docs$/);
    await expect(page.getByRole("heading", { level: 1, name: "Chạm thẻ đúng cách. Kết nối dễ dàng." })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("trailing slash redirects to the canonical path", async ({ page }) => {
    const response = await page.goto("/docs/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/docs$/);
  });

  test("/manage is noindex and not cached", async ({ request }) => {
    const response = await request.get("/manage");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    expect(response.headers()["cache-control"]).toBe("no-store");
  });

  test("missing paths return the branded 404 with status 404", async ({ page }) => {
    const response = await page.goto("/khong-ton-tai");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("hashed static assets are immutable", async ({ page, request }) => {
    await page.goto("/");
    const scriptSrc = await page.locator('script[src^="/_next/static/"]').first().getAttribute("src");
    expect(scriptSrc).toBeTruthy();
    const asset = await request.get(scriptSrc ?? "");
    expect(asset.status()).toBe(200);
    expect(asset.headers()["cache-control"]).toContain("immutable");
  });
});

test.describe("Worker routes on the same origin", () => {
  test("/api/health reaches the migrated local D1", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("private, no-store");
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  test("/api/health rejects POST with 405", async ({ request }) => {
    const response = await request.post("/api/health");
    expect(response.status()).toBe(405);
    expect(response.headers()["allow"]).toBe("GET, HEAD");
  });

  test("unknown /api paths return JSON 404, not the static 404 page", async ({ request }) => {
    const response = await request.get("/api/khong-ton-tai");
    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({ error: { code: "NOT_FOUND" } });
  });

  test("/t/{id} returns the Worker's generic 404 under strict CSP", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const response = await page.goto("/t/8X92AZ");
    expect(response?.status()).toBe(404);
    const headers = response?.headers() ?? {};
    expect(headers["cache-control"]).toBe("private, no-store");
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang" })).toBeVisible();
    // Inline stylesheet applies through its CSP hash: background is --bg-primary, by device setting.
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(11, 12, 14)");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(250, 249, 246)");
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});
