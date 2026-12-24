import { build } from "../backend/worker-build.mjs";
import { scope } from "../backend/preflight-news.mjs";
import { iso } from "../backend/spending.mjs";
export async function heartbeat(f, cfg) {
  const limits = JSON.stringify({
    build,
    scope: scope(cfg),
    providers: ["Original " + cfg.mode],
    policy: cfg.policy,
  });
  await f.db[(await f.db.get("workers", "test")) ? "patch" : "add"](
    "workers",
    "test",
    { seen: iso(f.clock()), status: "Idle", current: "-", errors: 0, limits },
  );
}
// Existing generation tests exercise already-authorized jobs independently of pilot admission.
export async function admitted(f, cfg) {
  await heartbeat(f, cfg);
  await f.db[(await f.db.get("researchRuns", "Pilot")) ? "patch" : "add"](
    "researchRuns",
    "Pilot",
    {
      token: "test",
      actor: "admin",
      release: build,
      scope: scope(cfg),
      state: "Active",
      started: iso(f.clock()),
      expires: iso(f.clock() + 86400000),
      maximum: 100,
      used: 0,
      estimate: 1,
    },
  );
}
export async function start(f, cfg, maximum) {
  await heartbeat(f, cfg);
  const token = (await f.db.get("researchRuns", "Preview"))?.token || "-";
  await f.act({
    action: "newsStartPreview",
    scope: scope(cfg),
    maximum,
    consent: true,
    token,
  });
}
