// Writes the offline file list and cache version into frontend/sw.js.
// Usage: cd frontend && npm run offline-list   (add "-- --check" to only compare)
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../frontend/", import.meta.url));

// Everything in frontend/ is cached for offline use except what the page never loads.
const NOT_CACHED = /(^|\/)\.|^_|^(test|functions|node_modules)\/|^package(-lock)?\.json$|^wrangler\.toml$|^sw\.js$|\.md$/;
// Not cached themselves, but they set the response headers that are cached with "/".
const SHAPES_HEADERS = /^(_headers|_routes\.json|functions\/(?!api\/).+)$/;

// Plain sort() compares code units, so the order is the same on every OS and locale.
const files = readdirSync(root, { recursive: true })
  .filter((path) => (SHAPES_HEADERS.test(path) || !NOT_CACHED.test(path)) && statSync(join(root, path)).isFile())
  .sort();

const hash = createHash("sha256");
for (const path of files) hash.update(`${path}\0`).update(readFileSync(join(root, path))).update("\0");

const list = files
  .filter((path) => !NOT_CACHED.test(path))
  .map((path) => (path === "index.html" ? "/" : `/${path}`));
const block = `const CACHE = "tm-${hash.digest("hex").slice(0, 12)}";\nconst STATIC = ${JSON.stringify(list, null, 2)};\n`;

const BLOCK = /const CACHE = "[^"]*";\nconst STATIC = (\[[^\]]*\]);\n/;
const current = readFileSync(join(root, "sw.js"), "utf8");
const match = current.match(BLOCK);
if (!match) throw new Error("frontend/sw.js no longer has the CACHE and STATIC lines this script rewrites");

if (!process.argv.includes("--check")) {
  writeFileSync(join(root, "sw.js"), current.replace(BLOCK, () => block));
} else if (match[0] !== block) {
  const listed = match[1].match(/"[^"]+"/g).map((entry) => entry.slice(1, -1));
  const missing = list.filter((path) => !listed.includes(path));
  const extra = listed.filter((path) => !list.includes(path));
  console.error([
    "The offline file list or cache version in frontend/sw.js is out of date.",
    "Devices that already have the app would not get this change.",
    ...missing.map((path) => `  missing from the list: ${path}`),
    ...extra.map((path) => `  listed but not served: ${path}`),
    "Fix it with: cd frontend && npm run offline-list"
  ].join("\n"));
  process.exitCode = 1;
}
