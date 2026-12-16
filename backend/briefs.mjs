import { active, decode, digest, profiles } from "./discovery.mjs";
import { iso } from "./spending.mjs";

export function attach(cp, records) {
  const groups = profiles(records);
  cp.institutions = {
    count: groups.length,
    conflicts: groups.filter((g) => g.status === "Conflicting accounts").length,
    signature: digest(JSON.stringify(records)),
  };
}
export function report(cp, records, id, now) {
  const groups = profiles(records),
    text = cp.suggestion?.report;
  const body = JSON.stringify({
    title:
      text?.title ??
      cp.name +
        " · " +
        (cp.scope.country || cp.scope.region) +
        " · " +
        cp.scope.year,
    mode: text ? "AI-generated draft" : "Rules-based draft",
    overview: text?.overview ?? cp.summary.next,
    verdict: cp.summary.verdict,
    findings: cp.summary.findings,
    projects: groups.slice(0, 6).map(({ items, status }) => ({
      status,
      claims: items.slice(0, 3).map((x) => ({
        name: x.institution,
        title: x.project,
        role: x.role,
        stage: x.stage,
        ref: x.id,
      })),
    })),
    limited: groups.length > 6 || groups.some((g) => g.items.length > 3),
    question: cp.suggestion?.followup ?? cp.questions.at(-1),
    limitation: cp.summary.limitation,
    binding: digest(
      JSON.stringify([id, cp.scope, cp.refs, cp.institutions, cp.summary]),
    ),
  });
  if (body.length > 12000) throw Error("Report too large");
  return { mission: id, body, digest: digest(body), created: iso(now) };
}
export async function library(db, jobs) {
  const scopes = [
    ...new Set(
      jobs.flatMap(({ cp }) =>
        cp.institutions && cp.series && cp.scope.country
          ? [cp.scope.country + "/" + cp.series.code + "/" + cp.scope.year]
          : [],
      ),
    ),
  ];
  const ids = jobs.map((x) => x.id);
  const registryIds = [
    ...new Set(
      jobs.flatMap(
        ({ cp }) =>
          cp.refs?.filter((r) => r.id === "registry").map((r) => r.source) ??
          [],
      ),
    ),
  ];
  const observationIds = [
    ...new Set(
      jobs.flatMap(
        ({ cp }) =>
          cp.refs?.filter((r) => r.id === "registry").map((r) => r.locator) ??
          [],
      ),
    ),
  ];
  const [reports, leads, sources, observations] = await Promise.all([
    ids.length ? db.list("briefs", { $id: ids }, ids.length) : [],
    scopes.length
      ? db.list("leads", { scope: scopes, state: "Verified" }, 501)
      : [],
    registryIds.length
      ? db.list("sources", { $id: registryIds }, registryIds.length)
      : [],
    observationIds.length
      ? db.list("observations", { $id: observationIds }, observationIds.length)
      : [],
  ]);
  const valid = [];
  for (let i = 0; i < leads.length; i += 50)
    valid.push(...(await active(db, leads.slice(i, i + 50))));
  for (const j of jobs) {
    const { cp, id } = j;
    const r = reports.find((b) => b.$id === id);
    const ref = cp.refs?.find((v) => v.id === "registry");
    const scope =
      cp.series && cp.scope.country
        ? [cp.scope.country, cp.series.code, cp.scope.year].join("/")
        : "";
    const records = valid
      .filter((l) => l.scope === scope)
      .map((l) => ({ ...decode(l), id: l.$id, url: l.url, digest: l.digest }))
      .sort((a, b) => a.id.localeCompare(b.id));
    const stale =
      (ref &&
        (!observations.some(
          (o) =>
            o.$id === ref.locator &&
            o.source === ref.source &&
            o.revision === ref.revision &&
            o.metric === ref.code &&
            o.country === cp.scope.country &&
            o.period === ref.period &&
            o.reading === ref.value,
        ) ||
          !sources.some(
            (s) =>
              s.$id === ref.source &&
              s.state === "Allowed" &&
              s.digest === ref.hash &&
              URL.canParse(s.url) &&
              new URL(s.url).href === ref.url,
          ))) ||
      (cp.institutions &&
        ((scope && leads.length > 500) ||
          digest(JSON.stringify(records)) !== cp.institutions.signature));
    if (stale) {
      j.stale = true;
      continue;
    }
    if (!r) {
      if (cp.institutions && j.stage === "Review") j.stale = true;
      continue;
    }
    if (
      r.mission !== id ||
      digest(r.body) !== r.digest ||
      report(cp, records, id, Date.parse(r.created)).digest !== r.digest
    ) {
      j.stale = true;
      continue;
    }
    const body = JSON.parse(r.body);
    const cited = new Set(
      body.projects.flatMap((p) => p.claims.map((c) => c.ref)),
    );
    j.report = {
      ...body,
      digest: r.digest,
      created: r.created,
      citations: records.filter((x) => cited.has(x.id)),
    };
  }
}
