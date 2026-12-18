import { Failure, roles } from "./administration.mjs";
import { notify } from "./notifications.mjs";
import { cleanUrl } from "./feeds.mjs";
import { key, iso } from "./spending.mjs";
import { publicDesk, releaseSelection } from "./dispatches.mjs";
import { measure, verifyImpact } from "./progress.mjs";
import { contribution } from "./feedback.mjs";
import { directory, targetName } from "./participation.mjs";
import { rows } from "./news-projects.mjs";

function check(
  ok,
  message = "Refresh the case and check the decision, references and review permissions.",
) {
  if (!ok) throw new Failure(422, message);
}
export async function benchmarks(db) {
  const releases = await db.list(
    "publicSelections",
    { kind: "Indicator", state: "Public" },
    301,
  );
  const records = await rows(
    db,
    "newsChecks",
    releases.map((r) => r.$id),
  );
  const out = new Map();
  for (const r of releases) {
    const row = records.get(r.$id);
    if (!row?.kind.startsWith("Impact-")) continue;
    const b = JSON.parse(row.body);
    if (b.withdrawn || !b.institution) continue;
    const id = key("bulletin", r.$id, row.version);
    if (JSON.parse(r.body).id !== id) continue;
    out.set(id, {
      org: key("public-org", b.institution.id),
      id: r.$id,
      version: row.version,
      release: r.version,
      b,
      summary: {
        actual: b.reading.actual,
        unit: b.reading.unit,
        baseline: b.baseline,
        target: b.target,
        period: b.period,
        field: b.field,
      },
    });
  }
  return out;
}
export async function adjudicate(t, actor, r, d, x, activeClaim, now) {
  check(
    contribution(r.kind) && r.state === "Approved" && d && x.consent === true,
  );
  const id = r.$id,
    prior = await t.get("adjudications", id);
  const owner = await t.get("profiles", r.account);
  const note = x.reason;
  check(
    typeof note === "string" &&
      note.trim().length >= 12 &&
      note.length <= 400 &&
      !/[\x00-\x1f]/.test(note.replace(/\r?\n/g, "")),
  );
  const stage = x.stage;
  check(
    prior
      ? prior.stage === "Proposed" &&
          ["Applied", "Declined"].includes(stage) &&
          prior.proposer !== actor.account
      : ["Proposed", "Declined", "Confirmed", "Inconclusive"].includes(stage),
  );
  let body = prior?.body ?? "-";
  if (stage === "Proposed" || stage === "Applied" || stage === "Confirmed") {
    check(
      owner &&
        !owner.disabled &&
        !owner.removal &&
        !(await t.get("sessionLocks", r.account)),
    );
    if (d.capacity === "Institution")
      check(await activeClaim(t, r.account, r.org));
    if (stage === "Confirmed") targetName(await directory(t), r.org, d.target);
    else {
      const m = (await benchmarks(t)).get(d.target);
      check(
        m &&
          m.org === r.org &&
          (await publicDesk(t)).items.some(
            (b) => b.id === d.target && b.institution?.id === r.org,
          ),
        "This bulletin is no longer current.",
      );
      const { b } = m;
      if (stage === "Proposed") {
        const primary = cleanUrl(x.primary),
          secondary = cleanUrl(x.secondary);
        check(
          primary &&
            secondary &&
            primary.length <= 512 &&
            secondary.length <= 512 &&
            new URL(primary).hostname.replace(/^www\./, "") !==
              new URL(secondary).hostname.replace(/^www\./, ""),
          "Supply two independent public HTTPS references.",
        );
        const reading =
          typeof x.quantity === "string" &&
          measure(b.field, [x.quantity.trim() + " " + b.reading.unit]);
        check(
          reading && reading.actual !== b.reading.actual,
          "Enter a different, valid quantity in the existing unit.",
        );
        body = JSON.stringify({
          primary,
          secondary,
          reading,
          previous: b.reading.actual,
          version: m.version,
          release: m.release,
          reason: note.trim(),
        });
      } else {
        const proposal = JSON.parse(body);
        const p = await t.get("profiles", prior.proposer);
        check(
          p &&
            !p.disabled &&
            !p.removal &&
            roles[p.role]?.includes("review") &&
            !(await t.get("sessionLocks", prior.proposer)) &&
            !(await activeClaim(t, prior.proposer, r.org)),
        );
        check(
          proposal.version === m.version &&
            proposal.release === m.release &&
            proposal.previous === b.reading.actual,
        );
        const author = { account: prior.proposer, permissions: ["review"] };
        await verifyImpact(
          t,
          author,
          {
            id: m.id,
            caseId: b.caseId,
            revision: b.revision,
            version: m.version,
            confirmed: true,
            goal: b.goal,
            ...(b.link
              ? {
                  series: b.link.code,
                  contribution: b.contribution,
                  linkConfirmed: true,
                }
              : {}),
            baseline: b.baseline,
            target: b.target,
            registry: b.institution.registry,
            reference: b.reference,
            note: proposal.reason,
          },
          now,
          {
            reading: proposal.reading,
            primary: proposal.primary,
            secondary: proposal.secondary,
            request: id,
          },
        );
        const release = {
          id: m.id,
          kind: "Indicator",
          consent: true,
          version: m.release,
        };
        await releaseSelection(t, actor, { ...release, withdraw: true }, now);
        await releaseSelection(
          t,
          actor,
          {
            ...release,
            version: m.release + 1,
            revision: b.revision,
            benchmark: m.version + 1,
          },
          now,
        );
      }
    }
  }
  const data = {
    stage,
    body,
    proposer: prior?.proposer ?? actor.account,
    reviewer: actor.account,
    note: note.trim(),
    recorded: iso(now),
  };
  if (prior) await t.patch("adjudications", id, data);
  else await t.add("adjudications", id, data);
  await t.add("events", key("adjudication", id, prior ? "final" : "first"), {
    actor: actor.account,
    action: r.kind + " · " + stage,
    subject: id,
  });
  if (stage !== "Proposed") {
    await t.patch("requests", id, { reason: data.note });
    await notify(
      t,
      r.account,
      id + "-resolution",
      "Profile",
      r.kind + " · " + stage,
      "Your submission has a decision. See your account history for the reason.",
      "/account",
      now,
    );
  }
}
