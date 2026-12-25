import { key } from "./spending.mjs";
import { evidenceView } from "./corroboration.mjs";
import { entities, signalKeys, reusable, sameText } from "./local-research.mjs";

export function consensus(e, id) {
  const r = e.reports.find((a) => a.id === id);
  if (
    !r?.rating?.period ||
    !r.project ||
    !r.stage ||
    !r.facts.implementer?.length
  )
    return;
  const period = r.rating.period;
  if (e.claims.some((c) => c.conflicting || c.withheld)) return;
  for (const field of ["stage", "implementer"]) {
    const c = e.claims.find((a) => a.field === field && a.period === period);
    if (
      !c ||
      c.score < e.policy.thresholds[2] ||
      c.components.context !== 100 ||
      c.representatives.length < 2 ||
      !c.representatives.includes(id) ||
      !c.representatives.every((i) => {
        const a = e.reports.find((v) => v.id === i);
        return (
          a?.country === r.country &&
          a.project === r.project &&
          a.rating?.documented.includes(field) &&
          ["time", "place"].every((x) => a.rating.checks.includes(x))
        );
      })
    )
      return;
  }
  return [period, r.stage, ...r.facts.implementer].join(" · ");
}
export async function validated(db, j) {
  const f = await db.get("newsFindings", j.story);
  if (
    f?.digest !== j.digest ||
    (await db.get("charges", j.$id))?.state !== "Metered"
  )
    return;
  try {
    const e = await evidenceView(db, f.caseId, { permissions: [] });
    // Excerpt reuse must never expose licensed original text.
    if (e.reports.some((r) => r.sourceHash)) return;
    return consensus(e, j.story);
  } catch (error) {
    if (![404, 409, 422].includes(error.status)) throw error;
  }
}
export async function alternative(t, s, cfg, target, now, eligible) {
  const keys = signalKeys(s, target);
  for (const [i, id] of keys.entries()) {
    const hit = await t.get("researchSignals", id);
    if (!hit) continue;
    const job = await t.get("newsAnalyses", hit.job);
    if (job?.state !== "Draft" || job.story === s.$id) continue;
    const other = await eligible(t, job, cfg);
    if (
      !other ||
      !reusable(other, job, other, target, job.model, now) ||
      signalKeys(other, target)[i] !== id
    )
      continue;
    if (i === 1) {
      if (
        !sameText(s, other) &&
        job.model === cfg.policy.model &&
        (await t.get("charges", job.$id))?.state === "Metered"
      )
        return {
          state: "Duplicate",
          reason: "Similar headline · review original",
        };
    } else if (
      job.model !== cfg.policy.model &&
      sameText(s, other) &&
      (await validated(t, job))
    )
      return {
        state: "Reused",
        reason: "Corroborated fields · earlier model",
        body: JSON.stringify({
          id: job.$id,
          target,
          model: job.model,
          validated: true,
        }),
      };
  }
}
export function tune(p, target, full = false) {
  const outputLimit = Math.min(
    p.outputLimit,
    (full ? 1792 : 1152) + (target === "en" ? 0 : 512),
  );
  return {
    ...p,
    outputLimit,
    ceiling: Math.ceil(p.inputLimit * p.input + outputLimit * p.output),
  };
}
// Only exact append-only revisions can omit prior material. Keep caveats and measurements.
export function packet(text, base, now) {
  let content = text,
    mode = "Complete";
  if (
    base &&
    now - Date.parse(base.completed) >= 0 &&
    now - Date.parse(base.completed) < 14 * 86400000 &&
    text[base.length] === "\n" &&
    key(text.slice(0, base.length)) === base.fingerprint
  ) {
    const addition = text.slice(base.length + 1);
    if (
      addition.length >= 350 &&
      addition.includes("\n") &&
      /\p{N}/u.test(addition)
    ) {
      content = addition;
      mode = "Update only";
    }
  }
  if (Buffer.byteLength(content) > 8000) {
    const lines = content.split("\n");
    const { institutions, projects } = entities({ title: content });
    const leads = [...institutions, ...projects];
    const keep = lines.filter(
      (l, i) =>
        i < 2 ||
        i === lines.length - 1 ||
        leads.some((name) => l.includes(name)) ||
        /[\p{N}]|not\b|no\b|but\b|risk|delay|deni|fail|cancel|however|pas\b|aucun|mais\b|não|sem\b|hakuna|lakini|لم|لا|لكن|project|minister|fund|report|evidence|correction/iu.test(
          l,
        ),
    );
    if (keep.length < lines.length && keep.join("\n").length >= 350) {
      content = keep.join("\n");
      mode = mode === "Complete" ? "Selected passages" : "Selected update";
    }
  }
  return { content, mode };
}
