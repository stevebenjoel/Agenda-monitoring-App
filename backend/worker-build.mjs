import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const name of readdirSync(root)
  .filter((name) => name.endsWith(".mjs"))
  .sort()) {
  hash
    .update(name)
    .update("\0")
    .update(readFileSync(new URL(name, root), "utf8").replaceAll("\r\n", "\n"))
    .update("\0");
}
hash.update("apps/worker/worker.mjs\0").update(readFileSync(new URL("../apps/worker/worker.mjs", root), "utf8").replaceAll("\r\n", "\n"));
const commit = process.env.SOURCE_COMMIT;
export const build =
  "50.0-" +
  hash.digest("hex").slice(0, 12) +
  (/^[0-9a-f]{7,40}$/i.test(commit || "") ? "@" + commit.slice(0, 12) : "");
