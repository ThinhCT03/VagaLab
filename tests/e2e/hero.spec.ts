import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

const sim = (page: Page) => page.locator("[data-nfc-sim]");

async function expectPhase(page: Page, phase: string, timeout = 3000): Promise<void> {
  await expect(sim(page)).toHaveAttribute("data-phase", phase, { timeout });
}

async function notificationOpacity(page: Page): Promise<number> {
  return Number(await page.getByTestId("sim-notification").evaluate((el) => getComputedStyle(el).opacity));
}

/** Records every request after load so tests can prove the simulation stays offline. */
function trackRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  return urls;
}

test.describe("simulated NFC tap", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expectPhase(page, "idle");
  });

  test("the CTA lights the LED, shows the simulated prompt and returns to idle", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const requests = trackRequests(page);
    const startUrl = page.url();

    await page.getByTestId("tap-cta").click();
    await expectPhase(page, "field");
    await expect(page.getByTestId("sim-led")).toHaveAttribute("data-lit", "true");
    await expect(page.locator(".sim-ring")).toHaveCount(3);

    await expectPhase(page, "notify");
    await expect.poll(() => notificationOpacity(page)).toBeGreaterThan(0.95);
    await expect(page.getByTestId("sim-notification")).toContainText("Mô phỏng");
    await expect(page.getByTestId("sim-notification")).toContainText("vagalab.vn/t/8X92AZ");
    await expect(page.getByTestId("sim-status")).toContainText("Mô phỏng");

    await expectPhase(page, "idle", 5000);
    await expect(page.getByTestId("sim-led")).toHaveAttribute("data-lit", "false");
    await expect.poll(() => notificationOpacity(page)).toBeLessThan(0.05);

    expect(page.url()).toBe(startUrl);
    expect(requests.filter((url) => url.includes("/t/") || !url.startsWith(new URL(startUrl).origin))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("tapping the product itself starts the simulation", async ({ page }) => {
    await page.getByTestId("product-trigger").click();
    await expectPhase(page, "field");
    await expectPhase(page, "notify");
  });

  test("repeated taps restart the sequence instead of stacking", async ({ page }) => {
    await page.getByTestId("tap-cta").click();
    await expectPhase(page, "notify");
    await page.getByTestId("tap-cta").click();
    await expect(sim(page)).not.toHaveAttribute("data-phase", "notify", { timeout: 500 });
    await expectPhase(page, "field");
    await expectPhase(page, "notify");
    await expectPhase(page, "idle", 5000);
  });

  test("works from the keyboard with Enter and Space", async ({ page }) => {
    await page.getByTestId("product-trigger").focus();
    await page.keyboard.press("Enter");
    await expectPhase(page, "notify");
    await expectPhase(page, "idle", 5000);
    await page.getByTestId("tap-cta").focus();
    await page.keyboard.press("Space");
    await expectPhase(page, "field");
  });

  test("the simulated prompt is inert: no popup and no navigation", async ({ page, context }) => {
    let popups = 0;
    context.on("page", () => (popups += 1));
    await page.getByTestId("tap-cta").click();
    await expectPhase(page, "notify");
    await expect(page.getByTestId("sim-notification").locator("a, button")).toHaveCount(0);
    await page.getByTestId("sim-notification").click({ force: true });
    await expect(page).toHaveURL(/\/$/);
    expect(popups).toBe(0);
  });
});

test.describe("simulated NFC tap with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows the result immediately without field rings", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("tap-cta").click();
    await expectPhase(page, "notify", 300);
    await expect.poll(() => notificationOpacity(page), { timeout: 300 }).toBeGreaterThan(0.95);
    await expect(page.locator(".sim-ring")).toHaveCount(0);
    await expect(page.getByTestId("sim-led")).toHaveAttribute("data-lit", "true");
    await expectPhase(page, "idle", 6000);
  });
});
