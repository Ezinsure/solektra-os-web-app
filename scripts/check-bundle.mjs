/**
 * Fails the build when the main JavaScript entry grows past the budget.
 * Sign-in shares the vendor entry today; keep it under the documented limit.
 */
import { readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const assets = join(process.cwd(), "dist", "assets");
const files = readdirSync(assets).filter((name) => /^index-.*\.js$/.test(name));
if (files.length === 0) {
  console.error("No index-*.js found in dist/assets. Run npm run build first.");
  process.exit(1);
}

/** Soft budget for the shared entry that loads on sign-in (gzipped). */
const BUDGET_GZIP = 120 * 1024;
/** Meeting page is large because of the editor; it must stay lazy-loaded. */
const MEETING_BUDGET_RAW = 500 * 1024;

let failed = false;
for (const name of files) {
  const raw = readFileSync(join(assets, name));
  const gzip = gzipSync(raw).length;
  console.log(`${name}: ${(raw.length / 1024).toFixed(1)} kB raw, ${(gzip / 1024).toFixed(1)} kB gzip`);
  if (gzip > BUDGET_GZIP) {
    console.error(`Over budget: gzip ${gzip} > ${BUDGET_GZIP}`);
    failed = true;
  }
}

for (const name of readdirSync(assets).filter((entry) => /^MeetingPage-.*\.js$/.test(entry))) {
  const size = statSync(join(assets, name)).size;
  console.log(`${name}: ${(size / 1024).toFixed(1)} kB raw (lazy)`);
  if (size > MEETING_BUDGET_RAW) {
    console.error(`Meeting page over raw budget: ${size} > ${MEETING_BUDGET_RAW}`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
