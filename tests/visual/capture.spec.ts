import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";

const OUT = path.resolve("artifacts/screenshots/slice-2a");
mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const;

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

async function waitForPhase(page: Page, phase: string): Promise<void> {
  await page.locator(`[data-nfc-sim][data-phase="${phase}"]`).waitFor({ state: "attached" });
}

for (const viewport of VIEWPORTS) {
  test(`capture ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await settle(page);
    const name = (state: string) => path.join(OUT, `${String(viewport.width).padStart(4, "0")}-${state}.png`);

    await page.screenshot({ path: name("1-fold") });
    await page.screenshot({ path: name("2-full"), fullPage: true });

    await page.getByTestId("tap-cta").click();
    await waitForPhase(page, "field");
    await page.waitForTimeout(260);
    await page.screenshot({ path: name("3-led") });
    await waitForPhase(page, "notify");
    await page.waitForTimeout(450);
    await page.screenshot({ path: name("4-notify") });

    if (viewport.width < 1024) {
      await waitForPhase(page, "idle");
      await page.getByRole("button", { name: "Mở menu" }).click();
      await page.waitForTimeout(200);
      await page.screenshot({ path: name("5-menu") });
    }
  });
}

test.describe("board detail at 2x", () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } });
  test("capture product stage", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const stage = page.getByTestId("product-stage");
    await stage.screenshot({ path: path.join(OUT, "detail-board-2x.png") });
    await page.getByTestId("tap-cta").click();
    await waitForPhase(page, "field");
    await page.waitForTimeout(300);
    await stage.screenshot({ path: path.join(OUT, "detail-board-led-2x.png") });
  });
});

test("capture portal and placeholder pages", async ({ page }) => {
  for (const route of ["/manage", "/docs", "/khong-ton-tai"]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route);
    await settle(page);
    const slug = route.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home";
    await page.screenshot({ path: path.join(OUT, `page-${slug}-390.png`), fullPage: true });
  }
});
