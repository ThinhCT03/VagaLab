import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";

// Slice 2B review captures: every feature state of the playground at every target width.
const OUT = path.resolve("artifacts/screenshots/slice-2b");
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

async function settle(page: Page, ms = 450): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/** Full-page capture clipped to the playground section, so sticky chrome cannot smear into it. */
async function captureSection(page: Page, file: string): Promise<void> {
  const box = await page.locator("#playground").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: 0, y: r.top + window.scrollY, width: document.documentElement.clientWidth, height: r.height };
  });
  await page.screenshot({ path: file, fullPage: true, clip: box });
}

for (const viewport of VIEWPORTS) {
  test(`playground ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await settle(page);
    const name = (state: string) => path.join(OUT, `${String(viewport.width).padStart(4, "0")}-${state}.png`);
    const tab = (id: string) => page.getByTestId(`feature-tab-${id}`);
    const phone = page.getByTestId("playground-phone");

    // What a visitor sees on arrival at the section.
    await page.locator("#playground").evaluate((el) => el.scrollIntoView());
    await settle(page);
    await page.screenshot({ path: name("0-arrive") });

    await captureSection(page, name("1-profile"));
    await page.getByLabel("Tên hiển thị").fill("Nguyễn Hoàng Bảo Ngọc Thanh");
    await page.getByLabel("Chức danh").fill("Trưởng nhóm thiết kế trải nghiệm sản phẩm phần cứng");
    await settle(page, 200);
    await phone.screenshot({ path: name("1b-profile-long") });
    await page.getByTestId("reset-profile").click();

    await tab("redirect").click();
    await settle(page);
    await phone.screenshot({ path: name("2a-redirect-lock") });
    await page.getByTestId("redirect-tap").click();
    await page.waitForTimeout(450);
    await phone.screenshot({ path: name("2b-redirect-detect") });
    await page.waitForTimeout(800);
    await phone.screenshot({ path: name("2c-redirect-loading") });
    await page.waitForTimeout(1200);
    await captureSection(page, name("2d-redirect-shown"));
    for (const id of ["website", "social"]) {
      await page.getByTestId("controls-redirect").locator(`[data-testid="destination-${id}"]`).check({ force: true });
      await page.getByTestId("redirect-tap").click();
      await page.waitForTimeout(2200);
      await phone.screenshot({ path: name(`2e-redirect-${id}`) });
    }

    await tab("vietqr").click();
    await settle(page);
    await captureSection(page, name("3-vietqr"));

    await tab("lost").click();
    await page.getByRole("switch", { name: "Chế độ báo mất" }).click();
    await settle(page);
    await captureSection(page, name("4-lost"));
    await page.getByTestId("try-call").click();
    await page.waitForTimeout(350);
    await phone.screenshot({ path: name("4b-lost-call") });

    // Small screens: the selector stays pinned while reading the controls below the phone.
    if (viewport.width < 1024) {
      await page.getByTestId("restore-profile").scrollIntoViewIfNeeded();
      await settle(page, 300);
      await page.screenshot({ path: name("5-sticky-selector") });
    }
  });
}
