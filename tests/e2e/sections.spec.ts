import { expect, test } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

test.describe("Signature card sections", () => {
  test("hardware shows the card rear with its ID and the Rev 1.0 targets", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/#hardware");
    const hardware = page.locator("#hardware");
    await expect(hardware.getByRole("img", { name: /Mặt sau thẻ VagaLab.*Card ID 8X92AZ/ })).toBeVisible();
    await expect(hardware.getByText("85,6 × 54 mm")).toBeVisible();
    await expect(hardware.getByText("4 × Ø2,2 mm NPTH")).toBeVisible();
    await expect(hardware.getByText(/Mã QR trong hình là minh họa/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("pricing lists the three target tiers and offers no way to buy", async ({ page }) => {
    await page.goto("/#pricing");
    const pricing = page.locator("#pricing");
    await expect(pricing.getByTestId("pricing-status")).toHaveText(/chưa mở bán/i);

    const tiers = [
      ["basic", "Basic", "149.000đ"],
      ["pro", "Pro", "99.000đ"],
      ["business", "Business", "99.000–149.000đ"],
    ] as const;
    for (const [id, name, price] of tiers) {
      const tier = pricing.getByTestId(`tier-${id}`);
      await expect(tier.getByRole("heading", { level: 3, name })).toBeVisible();
      await expect(tier.getByText(price, { exact: true })).toBeVisible();
    }
    await expect(pricing.getByText(/Giá mục tiêu cần kiểm chứng/)).toBeVisible();

    // No contact channel is configured in tests, and sales stay closed: no buttons or outbound links.
    await expect(pricing.locator("button, a[href^='http']")).toHaveCount(0);
  });

  test("illustrations on one page never share element IDs", async ({ page }) => {
    await page.goto("/");
    const duplicates = await page.evaluate(() => {
      const seen = new Map<string, number>();
      for (const el of document.querySelectorAll("[id]")) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
      return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
    });
    expect(duplicates).toEqual([]);
  });
});
