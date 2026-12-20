import { createHash } from "node:crypto";

/**
 * Minimal token set mirrored from src/app/globals.css (docs/DESIGN_SYSTEM.md). System fonts only.
 * These pages run no script, so light and dark follow the visitor's device setting.
 */
export const WORKER_CSS = [
  ":root{color-scheme:dark light;--bg-primary:#0B0C0E;--bg-surface:#14161A;--bg-hover:#1C1F26;--border-subtle:#262930;",
  "--accent-gold:#D4AF37;--accent-gold-hover:#E5C158;--gold-fill:#D4AF37;--gold-fill-hover:#E5C158;--on-gold:#0B0C0E;",
  "--danger:#F87171;--text-primary:#F3F4F6;--text-secondary:#9CA3AF;--text-mono:#D1D5DB}",
  "@media(prefers-color-scheme:light){:root{--bg-primary:#FAF9F6;--bg-surface:#FFF;--bg-hover:#F1EFE8;--border-subtle:#DDDAD0;",
  "--accent-gold:#7D5E0A;--accent-gold-hover:#5F4706;--gold-fill-hover:#C8A02A;",
  "--danger:#B91C1C;--text-primary:#16181D;--text-secondary:#555A64;--text-mono:#3A3F49}}",
  "*{box-sizing:border-box}",
  "body{margin:0;min-width:360px;background:var(--bg-primary);color:var(--text-secondary);",
  "font:16px/1.6 ui-sans-serif,system-ui,sans-serif;-webkit-text-size-adjust:100%}",
  "main{max-width:40rem;margin:0 auto;padding:4rem 1.25rem;min-height:100dvh;display:flex;flex-direction:column;",
  "justify-content:center;gap:1rem}",
  "h1{margin:0;color:var(--text-primary);font-size:2.25rem;line-height:1.15;font-weight:700}",
  "p{margin:0}",
  "svg{display:block;flex:none}",
  ".mono{font-family:ui-monospace,monospace;color:var(--text-mono);font-size:.875rem}",
  "a{color:var(--accent-gold);display:inline-flex;align-items:center;min-height:44px}",
  "a:hover{color:var(--accent-gold-hover)}",
  // Public Bio and Lost pages (slice 6): one sheet, edge to edge on phones and framed above 560 px.
  ".card{max-width:30rem;padding:0 0 2rem;gap:0;justify-content:flex-start;overflow-wrap:anywhere}",
  ".card h1{font-size:1.75rem;line-height:1.25;word-spacing:.08em}",
  ".sheet{overflow:hidden;background:var(--bg-surface);border-bottom:1px solid var(--border-subtle)}",
  ".banner svg{width:100%;height:auto}",
  ".body{padding:0 1.25rem 1.5rem}",
  ".avatar{position:relative;display:grid;place-items:center;width:5.75rem;height:5.75rem;margin:-2.9rem 0 1rem;",
  "border:4px solid var(--bg-surface);border-radius:18px;background:var(--gold-fill);color:#14120C;",
  "font:700 1.9rem/1 ui-sans-serif,system-ui,sans-serif}",
  ".role{margin-top:.25rem;color:var(--accent-gold);font-size:1.0625rem;font-weight:600}",
  ".about{margin-top:.75rem}",
  ".button{justify-content:center;gap:.6rem;width:100%;min-height:52px;margin-top:1.5rem;padding:.75rem 1.25rem;border-radius:8px;",
  "background:var(--gold-fill);color:var(--on-gold);font-size:1.0625rem;font-weight:700;text-decoration:none}",
  ".button:hover{background:var(--gold-fill-hover);color:var(--on-gold)}",
  ".links{list-style:none;margin:1.5rem 0 0;padding:0;display:grid;gap:.625rem}",
  ".links a{display:flex;gap:.875rem;min-height:64px;padding:.625rem .875rem .625rem .625rem;border:1px solid var(--border-subtle);",
  "border-radius:10px;background:var(--bg-primary);color:var(--text-secondary);text-decoration:none}",
  ".links a:hover{border-color:var(--accent-gold);background:var(--bg-hover)}",
  ".tile{flex:none;display:grid;place-items:center;width:2.75rem;height:2.75rem;border:1px solid var(--border-subtle);border-radius:8px;",
  "background:var(--bg-surface);color:var(--accent-gold);font:600 1.0625rem/1 ui-monospace,monospace}",
  ".text{flex:1;min-width:0}",
  ".text strong{display:block;color:var(--text-primary);line-height:1.35}",
  ".text span{display:block;font:.8125rem/1.5 ui-monospace,monospace}",
  ".foot{padding:1.25rem 1.25rem 0;font-size:.8125rem;line-height:1.55}",
  ".foot nav{display:flex;justify-content:space-between;gap:1rem;margin-top:.25rem}",
  ".foot a{color:var(--text-secondary);text-underline-offset:3px}",
  ".foot a:hover{color:var(--text-primary)}",
  // Lost
  ".lost .sheet{border-top:4px solid #EF4444;padding-top:2rem}",
  ".state{display:flex;align-items:center;gap:.5rem;margin-bottom:.875rem;color:var(--danger);font-weight:600}",
  ".state::before{content:'';width:.5rem;height:.5rem;border-radius:50%;background:#EF4444}",
  ".note{margin:1.25rem 0 0;padding:.125rem 0 .125rem 1rem;border-left:2px solid var(--accent-gold);color:var(--text-primary);font-size:1.0625rem}",
  ".phone{margin-top:1.5rem;padding:.875rem 1rem;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-primary)}",
  ".phone span{display:block;font-size:.875rem}",
  ".phone b{font:600 1.375rem/1.5 ui-monospace,monospace;color:var(--text-primary);user-select:all}",
  ".lost .button{margin-top:1rem;background:#B91C1C;color:#fff}",
  ".lost .button:hover{background:#991B1B;color:#fff}",
  "@media(min-width:560px){.card{padding-top:3.5rem;padding-bottom:3.5rem}",
  ".sheet{border:1px solid var(--border-subtle);border-radius:16px}.body{padding:0 1.75rem 1.75rem}.foot{padding-inline:1.75rem}}",
  ":focus-visible{outline:2px solid var(--accent-gold);outline-offset:2px}",
].join("");

/** CSP hash so the inline stylesheet is allowed without 'unsafe-inline'. */
export const WORKER_CSS_HASH = `sha256-${createHash("sha256").update(WORKER_CSS).digest("base64")}`;
