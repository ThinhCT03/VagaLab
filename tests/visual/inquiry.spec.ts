import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";

// Slice 2C review captures: the whole landing journey, FAQ collapsed and expanded, and the inquiry
// states. The "channels" tests need the synthetic build from `npm run test:e2e:channels -- --screenshots`.
const OUT = path.resolve("artifacts/screenshots/slice-2c");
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

async function settle(page: Page, ms = 400): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/** Full-page capture clipped to one section; fixed chrome is hidden so it cannot smear into it. */
async function captureSection(page: Page, selector: string, file: string): Promise<void> {
  await page.addStyleTag({ content: "header, [data-sticky-bar] { visibility: hidden !important; }" });
  const clip = await page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: 0, y: r.top + window.scrollY, width: document.documentElement.clientWidth, height: r.height };
  });
  await page.screenshot({ path: file, fullPage: true, clip });
  await page.evaluate(() => document.querySelectorAll("style").forEach((s) => s.textContent?.includes("visibility: hidden !important") && s.remove()));
}

const name = (width: number, state: string) => path.join(OUT, `${String(width).padStart(4, "0")}-${state}.png`);

for (const viewport of VIEWPORTS) {
  test(`landing ${viewport.width}px ${channels ? "channels" : "closed"}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Smooth anchor scrolling would be captured mid-flight; reduced motion makes jumps instant.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await settle(page);

    if (channels) {
      await captureSection(page, "#lien-he", name(viewport.width, "5-contact-channels"));
      await page.locator("#lien-he").evaluate((el) => el.scrollIntoView());
      await settle(page);
      await page.screenshot({ path: name(viewport.width, "5b-contact-channels-arrive") });
      return;
    }

    // The whole journey in one image, for rhythm and section transitions.
    await page.screenshot({ path: name(viewport.width, "0-journey"), fullPage: true });

    await captureSection(page, "#faq", name(viewport.width, "1-faq-collapsed"));
    await page.locator("#faq details").evaluateAll((items) => items.forEach((d) => d.setAttribute("open", "")));
    await settle(page, 300);
    await captureSection(page, "#faq", name(viewport.width, "2-faq-expanded"));
    await page.locator("#faq details").evaluateAll((items) => items.forEach((d) => d.removeAttribute("open")));
    await settle(page, 400);

    await captureSection(page, "#lien-he", name(viewport.width, "3-contact-closed"));

    // Arrival through the anchor, as a visitor from the pricing link sees it (sticky chrome included).
    await page.goto("about:blank");
    await page.goto("/#lien-he");
    await settle(page);
    await page.screenshot({ path: name(viewport.width, "4a-contact-arrive") });
    await page.addStyleTag({ content: "header, [data-sticky-bar] { visibility: hidden !important; }" });

    const composer = page.locator("[data-inquiry-composer]");
    await composer.getByLabel("Số lượng thẻ").fill("25");
    await composer.getByLabel(/Quan tâm bộ mica/).check();
    await settle(page, 150);
    await composer.screenshot({ path: name(viewport.width, "4b-composer-error") });

    await composer.getByLabel("Số lượng thẻ").fill("2");
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await composer.getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await settle(page, 150);
    await composer.screenshot({ path: name(viewport.width, "4c-composer-manual-copy") });

    await page.locator("footer").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await settle(page);
    await page.screenshot({ path: name(viewport.width, "6-footer") });
  });
}
