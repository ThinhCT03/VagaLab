import { expect, type Page } from "@playwright/test";

/** Collects console errors, page errors and failing subresource or prefetch responses. */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    // Failed loads are recorded with their URL by the response listener below.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    // Document status is asserted by each test; this catches failing subresources and prefetches.
    // /manage asks GET /api/auth/session on load; 401 is the documented signed-out answer (docs/API.md).
    const signedOutCheck = response.status() === 401 && new URL(response.url()).pathname === "/api/auth/session";
    if (response.status() >= 400 && !response.request().isNavigationRequest() && !signedOutCheck) {
      errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
    }
  });
  return errors;
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** True when the storefront collapses navigation into the mobile menu (below 1024 px). */
export function usesMobileMenu(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) < 1024;
}

/** Clicks a primary navigation link, opening the mobile menu first when needed. */
export async function clickPrimaryNav(page: Page, label: string): Promise<void> {
  if (usesMobileMenu(page)) {
    await page.getByRole("button", { name: "Mở menu" }).click();
    await page.getByRole("dialog", { name: "Menu chính" }).getByRole("link", { name: label, exact: true }).click();
    return;
  }
  await page.getByRole("banner").getByRole("link", { name: label, exact: true }).click();
}

export const HOME_HEADING = "Chạm một lần. Mở thế giới của bạn.";
