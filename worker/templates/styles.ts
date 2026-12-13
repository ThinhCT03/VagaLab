import { createHash } from "node:crypto";

/** Minimal token set mirrored from src/app/globals.css (docs/DESIGN_SYSTEM.md). System fonts only. */
export const WORKER_CSS = [
  ":root{color-scheme:dark;--bg-primary:#0B0C0E;--bg-surface:#14161A;--border-subtle:#262930;",
  "--accent-gold:#D4AF37;--accent-gold-hover:#E5C158;--text-primary:#F3F4F6;--text-secondary:#9CA3AF;--text-mono:#D1D5DB}",
  "*{box-sizing:border-box}",
  "body{margin:0;min-width:360px;background:var(--bg-primary);color:var(--text-secondary);",
  "font:16px/1.6 ui-sans-serif,system-ui,sans-serif}",
  "main{max-width:40rem;margin:0 auto;padding:4rem 1.25rem;min-height:100dvh;display:flex;flex-direction:column;",
  "justify-content:center;gap:1rem}",
  "h1{margin:0;color:var(--text-primary);font-size:2.25rem;line-height:1.15;font-weight:700}",
  ".mono{font-family:ui-monospace,monospace;color:var(--text-mono);font-size:.875rem;margin:0}",
  "a{color:var(--accent-gold);display:inline-flex;align-items:center;min-height:44px}",
  "a:hover{color:var(--accent-gold-hover)}",
  ":focus-visible{outline:2px solid var(--accent-gold);outline-offset:2px}",
].join("");

/** CSP hash so the inline stylesheet is allowed without 'unsafe-inline'. */
export const WORKER_CSS_HASH = `sha256-${createHash("sha256").update(WORKER_CSS).digest("base64")}`;
