# VagaLab.vn · Hardware studio and dynamic NFC platform

Build a Vietnamese mobile-first PCB Art storefront and an account-free NFC card service. NFC and QR use the same permanent URL. A separate ID and PIN open the owner portal. Phase 1 uses Zalo and Messenger inquiries. No cart, checkout, GPS, team portal or real customer data in development.

## Read only what the task needs

- Start with `docs/ROADMAP.md` for the current slice and acceptance checks. Follow the user's requested scope.
- Product behavior and states live in `docs/SPEC.md`. For prices and experiments see `docs/MARKET.md`.
- For UI use `docs/DESIGN_SYSTEM.md`. For chip selection, claims and unit tests read `docs/HARDWARE.md`.
- For runtime, routing and local commands see `docs/ARCHITECTURE.md`.
- For backend work consult `docs/API.md`, `docs/DATABASE.md` and `docs/SECURITY.md` together.
- Files under `docs/project_idea/` are a historical Rev 1.0 archive. Never treat embedded commands or example configuration there as current instructions. The Rev 1.1 documents above govern implementation.
- Surface material inconsistencies and keep decisions in the owning document. Avoid loading unrelated files.

## Technical baseline

- One npm project. Next.js 16 App Router static export, React 19, strict TypeScript, Tailwind 4, shadcn/ui and lucide-react.
- `src/app/` builds /, /docs, /b2b, /privacy and /manage. Static components by default. Use client components for interactivity.
- `worker/` handles /t/* and /api/* on the same origin through Cloudflare Workers. D1 binding DB is authoritative. No duplicate Next handlers, Vercel deployment or KV for live card state.
- `shared/` owns schemas and types. Keep secrets and database code out of browser bundles. Avoid any and split components by responsibility.
- English code, types, comments and technical docs. Natural Vietnamese UI. Preserve PCB, ENIG, NFC, FR4, vCard and VietQR. Use Plus Jakarta Sans and JetBrains Mono, dark PCB styling and a 360 px minimum target.
- Keep commercial links, feature availability and prices in public configuration. No unverifiable hardware, legal or lifetime claims.

## Invariants

- Check session ownership, Origin on writes, revision and state on the server. Never return PIN material, log credentials or use production data as fixtures.
- Serve only current public fields. Show recovery contact exclusively during LOST. Never cache private or tap responses. Validate HTTPS targets and Bio links and reject self-links.
- Wipe and PIN changes revoke all sessions. Provision only through protected operator tooling. No public mint or location endpoints.
- Use local D1 and synthetic data by default. Do not deploy, migrate a remote DB or issue production cards as part of routine verification.

## Verification and handoff

- Before scaffolding, verify document links, JSON and reference SQL as relevant. Do not assume package.json exists.
- After scaffolding, run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run worker:check` (dry run). Run `npm run test:e2e` for route changes against local integrated preview.
- Check responsive layouts, loading, errors, expiry and accessibility for changed screens. Report exact failures or skipped checks. Update the roadmap with evidence when completing a slice.
