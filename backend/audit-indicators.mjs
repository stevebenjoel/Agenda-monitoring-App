import { members } from "../data/members.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  start,
  m49,
  wdiCodes,
  validateObservation,
} from "../data/observations.mjs";
import { verifyData } from "./verify-data.mjs";
import { refreshAudit } from "./research-quality.mjs";
import provenance from "../data/indicator-provenance.json" with { type: "json" };

function checkStored(metric, digest, chunks) {
  assert(chunks.length > 0 && chunks.length <= 10);
  chunks.sort((a, b) => a.part - b.part);
  assert(
    chunks.every((r, i) => r.part === i && r.$id === metric.code + "-" + i),
  );
  const body = chunks.map((c) => c.body).join("");
  assert.equal(createHash("sha256").update(body).digest("hex"), digest);
  const { values, unit, method, release, archive } = JSON.parse(body);
  const wdi = metric.provider === "WDI";
  assert(typeof unit === "string" && (wdi || unit.length > 0));
  if (method === "WDI bulk") {
    assert(
      wdi &&
        /^\d{4}-\d{2}-\d{2}$/.test(release) &&
        /^[a-f0-9]{64}$/.test(archive),
    );
    if (release === provenance.inputs.WDI.updated)
      assert.equal(archive, provenance.inputs.WDI.sha256);
  }
  let count = 0;
  for (const [country, history] of Object.entries(values)) {
    assert(wdi ? wdiCodes.includes(country) : Object.hasOwn(m49, country));
    assert(
      history &&
        typeof history === "object" &&
        !Array.isArray(history) &&
        Object.keys(history).length,
    );
    for (const [year, value] of Object.entries(history)) {
      assert(
        /^\d{4}$/.test(year) &&
          +year >= start &&
          +year <= Number(metric.checkpoint.slice(0, 4)),
      );
      validateObservation(metric.code, value);
      count++;
    }
  }
  assert(count > 0);
  return { count, values, release, method };
}

// Read only. Individual batches may overlap a refresh. Recheck flagged codes after it finishes.
export async function auditIndicators(db, now = Date.now()) {
  const bundled = verifyData();
  const { metrics, unknown } = await refreshAudit(db, now, true);
  const providers = {},
    investigate = [];
  const countries = Object.fromEntries(
    members.map(({ code }) => [
      code,
      { stored: 0, missing: metrics.length, latestYear: null },
    ]),
  );
  const editions = [];
  let observations = 0,
    verified = 0;
  for (const m of metrics) {
    const counts = (providers[m.provider] ??= {});
    counts[m.state] = (counts[m.state] ?? 0) + 1;
    if (
      ["Invalid schedule", "Invalid checkpoint", "Lease expired"].includes(
        m.state,
      )
    )
      investigate.push(m.code);
  }
  const populated = metrics.filter(
    (m) => m.checkpoint && m.state !== "Invalid checkpoint",
  );
  for (let i = 0; i < populated.length; i += 10) {
    const batch = populated.slice(i, i + 10);
    const chunks = await db.list(
      "indicatorChunks",
      { series: batch.map((m) => m.code) },
      101,
    );
    for (const metric of batch) {
      try {
        const { count, values, release, method } = checkStored(
          metric,
          metric.digest,
          chunks.filter((c) => c.series === metric.code),
        );
        observations += count;
        for (const [code, history] of Object.entries(values)) {
          const country = countries[code];
          country.stored++;
          country.missing--;
          country.latestYear = Math.max(
            country.latestYear || 0,
            ...Object.keys(history).map(Number),
          );
        }
        editions.push({
          code: metric.code,
          provider: metric.provider,
          method,
          release,
          checked: metric.checkpoint,
          revision: metric.digest,
          missing: members.filter((m) => !values[m.code]).map((m) => m.code),
        });
        verified++;
      } catch {
        investigate.push(metric.code);
      }
    }
  }
  return {
    started: new Date(now).toISOString(),
    catalogue: metrics.length,
    bundledObservations: bundled,
    providers,
    countries,
    editions,
    storedSeriesChecked: verified,
    storedObservations: observations,
    unknownJobs: unknown,
    investigate: [...new Set(investigate)],
    complete:
      !unknown &&
      !investigate.length &&
      metrics.every((m) => ["Current", "No observations"].includes(m.state)),
  };
}
