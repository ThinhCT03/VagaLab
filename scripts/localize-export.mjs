// Post-build step: sets <html lang="en"> on the exported English pages (en.html and en/**).
// The single root layout renders lang="vi" for every page, and crawlers and screen readers read the
// static attribute before any script runs. React leaves it alone (suppressHydrationWarning).
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const outDir = path.resolve(process.argv[2] ?? "out");
const nested = await readdir(path.join(outDir, "en"), { recursive: true });
const pages = [path.join(outDir, "en.html"), ...nested.filter((file) => file.endsWith(".html")).map((file) => path.join(outDir, "en", file))];

for (const page of pages) {
  const html = await readFile(page, "utf8");
  const localized = html.replace(/(<html[^>]*?\slang=")(?:vi|en)"/, '$1en"');
  if (!/<html[^>]*?\slang="en"/.test(localized)) throw new Error(`no <html lang> in ${page}`);
  await writeFile(page, localized);
}

console.log(`localize-export: lang="en" set on ${pages.length} page(s)`);
