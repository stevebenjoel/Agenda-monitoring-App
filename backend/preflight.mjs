import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { tables } from "./schema.mjs";

export function scan(text, label) {
  assert(
    !/(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-or-|sk_live_|sk_test_|whsec_|ag19_|ghp_|github_pat_)[\w-]{20,}|\bAKIA[0-9A-Z]{16}\b|(?:ARD_OPENAI_KEY|ARD_OPENROUTER_RECEIPT_KEY|ARD_AI_KEY|APPWRITE_\w+_KEY|BACKUP_ENCRYPTION_KEY|PARTNER_\w+_SECRET)[ \t]*=[ \t]*["']?[a-zA-Z0-9_.-]{20,})/.test(
      text,
    ),
    "Potential secret in " + label,
  );
}
import { verifyData } from "./verify-data.mjs";
export async function preflight() {
  verifyData();
  assert(
    Number(process.versions.node.split(".")[0]) >= 24,
    "Use Node 24 or newer",
  );
  const read = (path) => readFile(path, "utf8");
  const env = await read(".env.example");
  assert(
    env
      .split(/\r?\n/)
      .every((s) => !s || s.startsWith("#") || /^[A-Z0-9_]+=$/.test(s)),
    "Environment examples must stay blank",
  );
  const pkg = JSON.parse(await read("package.json"));
  for (const version of Object.values({
    ...pkg.dependencies,
    ...pkg.devDependencies,
  }))
    assert(/^\d+\.\d+\.\d+$/.test(version), "Pin exact dependency versions");
  const lock = (await read("pnpm-lock.yaml")).replaceAll("\r", "");
  const packages = lock
    .split("\npackages:\n")[1]
    .split("\nsnapshots:")[0]
    .split(/\n(?=  \S)/)
    .filter((s) => s.trim());
  const components = packages.map((s) => {
    const [, name, version] = /^  '?(.+)@([^@'\s]+)'?:\n/.exec(s) || [];
    const integrity = /integrity: sha512-([\w+/=]+)/.exec(s)?.[1];
    assert(name && version && integrity, "Missing lock integrity");
    return {
      type: "library",
      name,
      version,
      hashes: [
        {
          alg: "SHA-512",
          content: Buffer.from(integrity, "base64").toString("hex"),
        },
      ],
    };
  });
  assert(components.length > 0);
  for (const dir of ["src", "apps", "packages", "backend", "research", "data", "dist", "dist-admin"]) {
    for (const file of await readdir(dir, { recursive: true })) {
      if (/\.(mjs|js|json|tsx?|html|css)$/.test(file))
        scan(await read(dir + "/" + file), dir + "/" + file);
    }
  }
  const assets = await readdir("dist/assets");
  const index = await read("dist/index.html");
  assert(index.includes('id="root"') && index.includes('src="/assets/'));
  for (const [, name] of index.matchAll(/(?:src|href)="\/assets\/([^"]+)"/g))
    assert(assets.includes(name));
  let staffBytes = 0,
    staffGzip = 0;
  let total = 0,
    compressed = 0;
  for (const name of assets) {
    assert(/^[\w-]+\.(css|js|png)$/.test(name), "Unexpected public asset");
    const bytes = await readFile("dist/assets/" + name);
    if (name.endsWith(".js"))
      assert(
        !/Riverlight Networks|Sunridge|Synthetic project evidence|Show synthetic projects/i.test(
          bytes.toString(),
        ),
        "Sandbox content in " + name,
      );
    const length = gzipSync(bytes).length;
    assert(length <= 200000, "Individual compressed bundle exceeds 200 kB");
    // The public server and image exclude the lazy-loaded staff dashboard.
    if (/^Dashboard-[\w-]+\.js$/.test(name)) {
      staffBytes += bytes.length;
      staffGzip += length;
      continue;
    }
    total += bytes.length;
    compressed += length;
  }
  assert(
    staffBytes > 0 && staffBytes <= 190000 && staffGzip <= 50000,
    "Staff asset budget exceeded or missing",
  );
  assert(compressed <= 350000 && total <= 1200000, "Asset budget exceeded");
  const docker = await read("Dockerfile");
  const context = (await read(".dockerignore")).split(/\r?\n/);
  for (const file of [
    "members.mjs",
    "observations.mjs",
    "indicators.json",
    "indicator-seed.json",
  ]) {
    assert(
      context.lastIndexOf("!data/" + file) > context.lastIndexOf("data/*"),
      "Missing catalogue dependency in Docker context: " + file,
    );
  }
  assert(docker.includes("RUN node backend/check-catalogue.mjs"));
  assert(
    /\nUSER node\s/.test(docker) &&
      docker.includes("--frozen-lockfile") &&
      !/\b(?:ARG|ENV)\b.*(?:KEY|TOKEN|SECRET)/.test(docker),
  );
  assert(new Set(tables.map((t) => t.tableId)).size === tables.length);
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/sbom.json",
    JSON.stringify(
      { bomFormat: "CycloneDX", specVersion: "1.5", version: 1, components },
      null,
      2,
    ),
  );
  return {
    mode: "offline",
    tables: tables.length,
    packages: components.length,
    lockHash: createHash("sha256").update(lock).digest("hex"),
    assetBytes: total,
    gzipBytes: compressed,
    staffBytes,
    staffGzip,
  };
}
if (import.meta.main) console.log(JSON.stringify(await preflight()));
