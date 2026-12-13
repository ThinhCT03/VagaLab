// Post-build fix for Next 16 static export segment prefetch files.
//
// Observed on Windows with next@16.5.1: the export writes nested segment payloads such as
//   out/docs/__next.docs/__PAGE__.txt
// while the client router requests the dotted form
//   /docs/__next.docs.__PAGE__.txt
// The 404 forces a slower fallback fetch. This script adds the dotted alias next to each nested
// file. It never overwrites an existing file, so it is a no-op where Next already writes dotted names.
import { copyFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const outDir = path.resolve(process.argv[2] ?? "out");

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

let created = 0;
for await (const file of walk(outDir)) {
  if (!file.endsWith(".txt")) continue;
  const parts = path.relative(outDir, file).split(path.sep);
  const segmentStart = parts.findIndex((part, i) => part.startsWith("__next.") && i < parts.length - 1);
  if (segmentStart === -1) continue;
  const dotted = parts.slice(segmentStart).join(".");
  const target = path.join(outDir, ...parts.slice(0, segmentStart), dotted);
  if (await exists(target)) continue;
  await copyFile(file, target);
  created += 1;
}

console.log(`alias-export-segments: ${created} dotted segment alias(es) created`);
