import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    ".build/**",
    "build/**",
    ".wrangler/**",
    "node_modules/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "worker-configuration.d.ts",
  ]),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Browser bundles must never import Worker code, database access or server crypto.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/worker/**", "../worker", "../../worker"], message: "Worker code stays out of browser bundles." },
            { group: ["node:*"], message: "Node built-ins stay out of browser bundles." },
            { group: ["**/scripts/**"], message: "Operator tooling stays out of browser bundles." },
          ],
        },
      ],
    },
  },
  {
    // The owner portal keeps PINs, tokens and card data in memory only (docs/SECURITY.md).
    files: ["src/components/portal/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: "No browser storage in the owner portal." },
        { name: "sessionStorage", message: "No browser storage in the owner portal." },
        { name: "indexedDB", message: "No browser storage in the owner portal." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "localStorage", message: "No browser storage in the owner portal." },
        { object: "window", property: "sessionStorage", message: "No browser storage in the owner portal." },
        { object: "document", property: "cookie", message: "The session cookie is HttpOnly; the portal never reads or writes cookies." },
      ],
    },
  },
  {
    // shared/ is imported by the browser, the Worker and Node tooling: pure code only.
    files: ["shared/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/worker/**", "../worker", "**/scripts/**", "**/src/**", "@/*"], message: "shared/ must not depend on an app layer." },
            { group: ["node:*"], message: "shared/ must also run in browsers and workerd." },
          ],
        },
      ],
    },
  },
  {
    // The Worker bundle never contains operator tooling (minting, issue, retire), and internal
    // rows with credential material stay inside the data and auth layers.
    files: ["worker/**/*.ts"],
    ignores: ["worker/db/**", "worker/auth/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/scripts/**"], message: "Operator tooling never ships in the Worker." },
            { group: ["**/db/rows", "**/db/rows.ts"], message: "Internal rows stay in worker/db and worker/auth; use shared/dto." },
          ],
        },
      ],
    },
  },
  {
    // Operator tooling (slice 3B) runs in Node only. It may use shared/ and the scrypt-v1 verifier,
    // never the web app or the Worker's routes and data layer.
    files: ["scripts/operator/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/src/**", "@/*"], message: "Operator tooling must not depend on the web app." },
            {
              group: [
                "**/worker/db/**",
                "**/worker/auth/**",
                "**/worker/routes/**",
                "**/worker/http/**",
                "**/worker/html/**",
                "**/worker/templates/**",
                "**/worker/index*",
                "**/worker/config*",
              ],
              message: "Operator tooling may only use worker/crypto/ from the Worker.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["worker/db/**/*.ts", "worker/auth/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/scripts/**"], message: "Operator tooling never ships in the Worker." }] },
      ],
    },
  },
]);
