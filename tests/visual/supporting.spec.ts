import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";

// Slice 2D review captures for /docs, /b2b and /privacy at every target width, plus interactive
// states. The "channels" run needs the synthetic build (`npm run test:e2e:channels -- --screenshots`).
const OUT = path.resolve("artifacts/screenshots/slice-2d");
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

const channels = !!process.env.E2E_SYNTHETIC_CHANNELS;
const only = process.env.VISUAL_PAGES?.split(",") ?? ["docs", "b2b", "privacy"];

const name = (width: number, state: string) => path.join(OUT, `${String(width).padStart(4, "0")}-${state}.png`);

async function open(page: Page, url: string, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  // Smooth anchor scrolling would be captured mid-flight; reduced motion makes jumps instant.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

const hideChrome = (page: Page) =>
  page.addStyleTag({ content: "header[class*='sticky'], [data-sticky-bar] { visibility: hidden !important; }" });

for (const viewport of VIEWPORTS) {
  const w = viewport.width;

  if (channels) {
    test(`b2b ${w}px channels`, async ({ page }) => {
      await open(page, "/b2b#yeu-cau", viewport);
      await page.screenshot({ path: name(w, "b2b-5-inquiry-channels") });
    });
    continue;
  }

  if (only.includes("docs")) {
    test(`docs ${w}px`, async ({ page }) => {
      await open(page, "/docs", viewport);
      await page.screenshot({ path: name(w, "docs-0-arrive") });
      await page.screenshot({ path: name(w, "docs-1-full"), fullPage: true });
      if (w < 1024) {
        await page.locator("[data-toc='disclosure'] summary").click();
        await page.locator("[data-toc='disclosure']").screenshot({ path: name(w, "docs-2-toc-open") });
      }
      await open(page, "/docs#ma-pin", viewport);
      await page.screenshot({ path: name(w, "docs-3-anchor-pin") });
    });
  }

  if (only.includes("b2b")) {
    test(`b2b ${w}px`, async ({ page }) => {
      await open(page, "/b2b", viewport);
      await page.screenshot({ path: name(w, "b2b-0-arrive") });
      await page.screenshot({ path: name(w, "b2b-1-full"), fullPage: true });
      const input = page.getByTestId("brand-input");
      if ((await input.count()) > 0) {
        const stage = page.getByTestId("brand-stage");
        await hideChrome(page);
        await input.fill("Công ty Cổ phần Đổi Mới Sáng Tạo");
        await page.waitForTimeout(150);
        await stage.screenshot({ path: name(w, "b2b-2-brand-long") });
        await input.fill("Ánh Dương");
        await page.waitForTimeout(150);
        await stage.screenshot({ path: name(w, "b2b-3-brand-diacritics") });
        const composer = page.locator("[data-inquiry-composer]");
        await composer.getByLabel("Số lượng dự kiến").fill("0");
        await composer.screenshot({ path: name(w, "b2b-4a-composer-error") });
        await composer.getByLabel("Số lượng dự kiến").fill("150");
        await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
        await composer.getByRole("button", { name: "Sao chép lời nhắn" }).click();
        await page.waitForTimeout(150);
        await composer.screenshot({ path: name(w, "b2b-4b-composer-manual-copy") });
      }
    });
  }

  if (only.includes("privacy")) {
    test(`privacy ${w}px`, async ({ page }) => {
      await open(page, "/privacy", viewport);
      await page.screenshot({ path: name(w, "privacy-0-arrive") });
      await page.screenshot({ path: name(w, "privacy-1-full"), fullPage: true });
    });
  }
}
