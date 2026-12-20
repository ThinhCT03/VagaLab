import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page, TestInfo } from "@playwright/test";

/** Synthetic cards prepared by scripts/e2e-auth.mjs for this run only. */
export type Card = { cardId: string; pin: string };
type Fixture = {
  origin: string;
  secondOrigin: string;
  projects: Record<string, Record<"flow" | "wrong" | "limit" | "mismatch" | "keyboard" | "suspended" | "storage" | "redirect" | "editor" | "bio" | "lost", Card>>;
  shared: Record<"multi" | "retired" | "quarantined" | "provisioned", Card>;
};

export const fixture: Fixture = JSON.parse(readFileSync(process.env.VAGALAB_AUTH_E2E_FIXTURE as string, "utf8")) as Fixture;

export function cardsFor(testInfo: TestInfo) {
  const cards = fixture.projects[testInfo.project.name];
  if (!cards) throw new Error(`no synthetic cards for project ${testInfo.project.name}`);
  return cards;
}

/**
 * A distinct documentation-range source address per test. Local wrangler dev passes a client's
 * CF-Connecting-IP through (Cloudflare's edge overwrites it in production), so each test gets its
 * own per-source budget instead of sharing one across the run.
 */
export async function useOwnSource(page: Page): Promise<string> {
  const ip = randomSource();
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": ip });
  return ip;
}

/** A random address in the 198.18.0.0/15 benchmarking range. */
export function randomSource(): string {
  return `198.${18 + randomInt(2)}.${randomInt(256)}.${1 + randomInt(254)}`;
}

export const TEXT = {
  wrong: "ID thẻ hoặc PIN không đúng. Hãy kiểm tra lại phong bì kích hoạt.",
  signedOut: "Đã đăng xuất.",
  expired: "Phiên đăng nhập đã hết hạn. Hãy nhập lại ID thẻ và PIN.",
  pinChanged: "Đã đổi PIN. Mọi phiên đăng nhập của thẻ đã kết thúc; hãy đăng nhập bằng PIN mới.",
  submit: "Mở khóa cấu hình thẻ",
  logout: "Đăng xuất",
  save: "Lưu thay đổi",
  saved: "Đã lưu thay đổi.",
  wiped: "Đã xóa dữ liệu thẻ. Thẻ trở về trạng thái chưa kích hoạt và mọi phiên đã đăng xuất. PIN hiện tại vẫn dùng được.",
} as const;
