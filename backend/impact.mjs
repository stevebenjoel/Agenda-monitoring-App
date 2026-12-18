import {
  outcomeRule,
  projectReading,
  currentMapping,
} from "./indicator-links.mjs";
import { randomUUID } from "node:crypto";
import { notify } from "./notifications.mjs";
import {
  criteria,
  check,
  digest,
  evaluate,
  rubric,
  text,
} from "../research/assessment.mjs";
import {
  answers,
  audiences,
  design,
  languages,
} from "../research/questionnaire.mjs";
import { active, decode, intelligence, profiles } from "./discovery.mjs";
import { key, iso } from "./spending.mjs";
import { validId } from "./config.mjs";
export const never = "9999-12-31T23:59:59.999Z";
const role = (a, p) => a.permissions.includes(p);
const label = (a) => [a.institution, a.project, a.country, a.year].join(" · ");
const graph = async (t, id) => {
  const lead = await t.get("leads", id);
  if (lead?.state !== "Verified" || !(await active(t, [lead])).length)
    return null;
  const a = decode(lead);
  const rows = (
    await intelligence(t, {
      scope: { country: a.country, year: a.year },
      series: { code: a.metric },
    })
  ).filter((r) => r.registry === a.registry && r.projectId === a.projectId);
  if (!rows.length) return null;
  const org = key("institution", a.country, a.registry),
    project = key("project", org, a.projectId);
  return {
    a,
    org,
    project,
    signature: digest(rows),
    rows,
    conflict: profiles(rows)[0].status === "Conflicting accounts",
  };
};
export async function live(t, c) {
  if (!c || c.state !== "Open") return null;
  const g = await graph(t, c.anchor);
  if (g) {
    const method = await t.get("methods", c.method);
    if (!method || method.state !== "Frozen") return null;
    const rule = JSON.parse(method.rules);
    if (
      key("method", rule) !== c.method ||
      (rule.link && !currentMapping(rule.link, rule.link.goal))
    )
      return null;
    g.rule = rule;
  }
  return g &&
    g.signature === c.signature &&
    g.org === c.org &&
    g.project === c.project &&
    g.a.year === c.period
    ? g
    : null;
}
const unpack = (r) => {
  const body = JSON.parse(r.body);
  check(digest(body) === r.digest, "Questionnaire integrity check failed.");
  return body;
};
async function card(t, c, g, items) {
  const rule = g.rule;
  const verified = items
    .filter((v) => v.state === "Verified" && v.kind === "Document")
    .map((v) => {
      const payload = JSON.parse(v.payload);
      check(
        v.digest === digest(payload) && v.actor !== v.reviewer,
        "Evidence integrity check failed.",
      );
      return {
        id: v.$id,
        org: c.org,
        project: c.project,
        period: c.period,
        measure: projectReading(payload.measure, rule),
        type: v.kind,
        status: v.state,
        hash: v.digest,
        history: [{ desk: v.reviewer, at: v.reviewed }],
      };
    });
  return evaluate(
    rule,
    { id: c.org, name: g.a.institution, status: "Identity reviewed" },
    {
      id: c.project,
      name: g.a.project,
      topic: g.a.metric,
      conflict: g.conflict,
      stages: g.rows.map((r) => r.stage),
    },
    c.period,
    verified,
    g.signature,
  );
}
async function contributions(t, cycle) {
  const items = await t.list("contributions", { cycle }, 501);
  check(items.length <= 500, "Assessment requires a capacity review.");
  return items;
}
// Awards can cite only the current independently recorded project score.
export async function awardCard(t, id) {
  const saved = await t.get("scorecards", id);
  if (!saved) return null;
  const c = await t.get("cycles", saved.cycle),
    g = await live(t, c);
  if (!g) return null;
  const items = await contributions(t, c.$id);
  const result = await card(t, c, g, items);
  if (
    result.score === null ||
    result.hash !== saved.digest ||
    digest(JSON.parse(saved.record)) !== saved.checksum
  )
    return null;
  return {
    card: {
      id,
      org: c.org,
      name: g.a.institution,
      title: g.a.project,
      country: g.a.country,
      type: g.a.category,
      period: c.period,
      score: result.score,
      ...(result.rule.link ? { series: result.rule.link.code } : {}),
      hash: result.hash,
      method: result.rule.version,
      criteria: result.rows.map((r) => ({
        value: r.value,
        weight: r.weight,
        applicable: r.applicable,
      })),
      source: g.rows[0].url,
      locator: g.rows[0].locator,
    },
    involved: [
      c.actor,
      saved.actor,
      ...items
        .filter((r) => r.state === "Verified")
        .flatMap((r) => [r.actor, r.reviewer]),
    ],
  };
}
export async function impactView(t, a, id, now = Date.now()) {
  check(a.verified);
  const review = role(a, "review"),
    staff = review || role(a, "research");
  const cycles = await t.list("cycles", { state: "Open" }, 100);
  const out = {
    criteria,
    audiences,
    languages,
    cycles: cycles.map((c) => ({ id: c.$id, label: c.label, state: c.state })),
    eligible: [],
    mine: (await t.list("contributions", { actor: a.account }, 100)).map(
      (r) => ({
        id: r.$id,
        cycle: r.cycle,
        kind: r.kind,
        state: r.state,
        at: r.consent,
        note: r.note,
        digest: r.digest,
      }),
    ),
  };
  if (role(a, "manage")) {
    const records = await active(
      t,
      await t.list("leads", { state: "Verified" }, 50),
    );
    out.eligible = profiles(
      records.map((r) => ({ ...decode(r), id: r.$id })),
    ).map(({ items }) => ({
      id: items[0].id,
      label: label(items[0]),
      metric: items[0].metric,
    }));
  }
  if (!id) return out;
  check(validId(id));
  const c = await t.get("cycles", id),
    g = await live(t, c);
  if (!g) return { ...out, unavailable: true };
  if (g.rule.link) {
    const { link, unit, baseline, target, reference } = g.rule;
    out.outcome = { link, unit, baseline, target, reference };
  }
  const surveys = await t.list("surveys", { cycle: id }, 50);
  out.forms = surveys
    .filter((s) => staff || (s.state === "Open" && s.expires > iso(now)))
    .map((s) => ({
      id: s.$id,
      version: s.version,
      state: s.expires <= iso(now) ? "Expired" : s.state,
      expires: s.expires,
      form: unpack(s),
      ...(staff ? { own: s.actor === a.account, reason: s.reason } : {}),
    }));
  if (staff) {
    const items = await contributions(t, id);
    const result = await card(t, c, g, items);
    out.card = result;
    out.sources = g.rows.map((r) => ({
      url: r.url,
      publisher: r.publisher,
      locator: r.locator,
      stage: r.stage,
      role: r.role,
    }));
    out.canIssue =
      review &&
      c.actor !== a.account &&
      !items.some((r) => r.actor === a.account && r.state === "Verified");
    out.saved = (await t.list("scorecards", { cycle: id }, 50)).map((r) => {
      const record = JSON.parse(r.record);
      check(
        digest(record) === r.checksum && record.hash === r.digest,
        "Scorecard integrity check failed.",
      );
      return {
        digest: r.digest,
        current: r.digest === result.hash,
        score: record.score,
      };
    });
    if (review)
      out.inbox = items
        .filter((r) => r.state !== "Withdrawn")
        .map((r) => ({
          id: r.$id,
          kind: r.kind,
          state: r.state,
          digest: r.digest,
          own: r.actor === a.account,
          payload: JSON.parse(r.payload),
          note: r.note,
        }));
  }
  return out;
}
async function bump(t, c, actor, action, patch = {}) {
  await t.add("events", key("cycle", c.$id, c.revision), {
    subject: c.$id,
    actor,
    action,
  });
  await t.patch("cycles", c.$id, { revision: c.revision + 1, ...patch });
}
async function open(t, a, x) {
  check(
    role(a, "manage") && x.consent === true && validId(x.anchor),
    "Confirm identity and eligibility.",
  );
  const g = await graph(t, x.anchor);
  check(g && !g.conflict, "A current, consistent project is required.");
  const outcome = await outcomeRule(t, g.a, x);
  const scope =
    outcome.link?.code ?? (x.sector === true ? g.a.metric : "All sectors");
  const version = 1 + (await t.count("methods", { scope }));
  const rule = {
    ...rubric({ ...x, scope }, version, [outcome.link?.code ?? g.a.metric]),
    ...outcome,
    formula: outcome.link ? "ADII-2" : "ADII-1",
  };
  const method = key("method", rule),
    id = randomUUID();
  const previous = await t.list(
    "cycles",
    { project: g.project, state: "Open" },
    100,
  );
  check(
    !previous.some((r) => r.period === g.a.year),
    "Close the existing assessment first.",
  );
  await t.add(
    "events",
    key(
      "open",
      g.project,
      g.a.year,
      await t.count("cycles", { project: g.project }),
    ),
    { actor: a.account, subject: id, action: "Opened impact assessment" },
  );
  await t.add("methods", method, {
    scope,
    version,
    rules: JSON.stringify(rule),
    state: "Frozen",
  });
  await t.add("cycles", id, {
    anchor: x.anchor,
    project: g.project,
    org: g.org,
    period: g.a.year,
    actor: a.account,
    method,
    signature: g.signature,
    state: "Open",
    label: label(g.a),
    revision: 0,
  });
}
async function submit(t, c, a, x, now, rule) {
  check(x.consent === true, "Consent is required.");
  const kind = x.kind;
  let payload;
  if (kind === "Response") {
    check(validId(x.form));
    const s = await t.get("surveys", x.form);
    check(
      s?.cycle === c.$id && s.state === "Open" && s.expires > iso(now),
      "Questionnaire unavailable.",
    );
    const form = unpack(s);
    payload = {
      form: x.form,
      version: s.version,
      answers: answers(form, x.answers),
    };
  } else {
    check(["Document", "Observation", "Correction"].includes(kind));
    payload = { body: text(x.body, 12, 1500) };
    if (kind === "Document") {
      const measure = projectReading(x, rule);
      payload.measure = measure;
      payload.title = text(x.title, 4, 160);
    }
  }
  const lockKey = digest([
    a.account,
    c.$id,
    kind,
    kind === "Response" ? x.form : payload,
  ]);
  check(
    !(await t.count("contributions", { lockKey })),
    "This contribution has already been received.",
  );
  const serialized = JSON.stringify(payload);
  check(serialized.length <= 7500);
  check(
    (await t.count("contributions", { cycle: c.$id })) < 500,
    "This round is full.",
  );
  await t.add("contributions", randomUUID(), {
    cycle: c.$id,
    actor: a.account,
    kind,
    payload: serialized,
    digest: digest(payload),
    consent: iso(now),
    lockKey,
    state: "Pending",
    reviewer: "-",
    note: "-",
    reviewed: "-",
  });
}
export async function impactAction(t, a, x, now = Date.now()) {
  check(a.verified);
  if (x.action === "open") return open(t, a, x);
  check(validId(x.cycle));
  const c = await t.get("cycles", x.cycle);
  check(c);
  const actor = a.account;
  if (x.action === "withdraw") {
    check(validId(x.id));
    const r = await t.get("contributions", x.id);
    check(r?.cycle === c.$id && r.actor === actor && r.state !== "Withdrawn");
    await t.patch("contributions", x.id, {
      state: "Withdrawn",
      payload: "{}",
      note: "-",
      lockKey: digest(["withdrawn", x.id]),
    });
    return bump(t, c, actor, "Withdrawn " + x.id);
  }
  if (x.action === "close") {
    check(role(a, "manage") && c.state === "Open");
    return bump(t, c, actor, "Assessment closed", { state: "Closed" });
  }
  const g = await live(t, c);
  check(g, "Project evidence changed or the assessment closed.");
  let action = x.action;
  if (action === "submit") await submit(t, c, a, x, now, g.rule);
  else if (action === "moderate") {
    check(role(a, "review") && validId(x.id));
    const r = await t.get("contributions", x.id);
    check(
      r?.cycle === c.$id &&
        r.actor !== actor &&
        digest(JSON.parse(r.payload)) === r.digest,
    );
    const state = x.decision;
    check(
      r.state === "Pending"
        ? [
            r.kind === "Document" ? "Verified" : "Acknowledged",
            "Rejected",
          ].includes(state)
        : r.state === "Verified" && state === "Revoked",
    );
    await t.patch("contributions", x.id, {
      state,
      reviewer: actor,
      note: text(x.note, 8, 400),
      reviewed: iso(now),
    });
    await notify(
      t,
      r.actor,
      x.id + "-" + state,
      "Participation",
      "Submission · " + state,
      "An assessment contribution has been reviewed. Open participation to check the decision.",
      "/participate",
      now,
    );
    action = state + " " + x.id;
  } else if (action === "issue" || action === "survey") {
    check(role(a, action === "issue" ? "review" : "research"));
    const items = await contributions(t, c.$id);
    const result = await card(t, c, g, items);
    check(x.hash === result.hash, "Assessment changed. Refresh and retry.");
    if (action === "issue") {
      check(
        result.score !== null &&
          c.actor !== actor &&
          !items.some((r) => r.actor === actor && r.state === "Verified") &&
          x.consent === true,
        "An independent reviewer and complete evidence are required.",
      );
      const record = JSON.stringify({
        ...result,
        rows: result.rows.map((r) => ({
          ...r,
          citations: r.citations.map((v) => v.id),
        })),
      });
      check(record.length <= 12000);
      await t.add("scorecards", key("card", result.hash), {
        cycle: c.$id,
        actor,
        digest: result.hash,
        checksum: digest(JSON.parse(record)),
        record,
      });
    } else {
      const form = design(result, x.audience, x.lang);
      const version = 1 + (await t.count("surveys", { cycle: c.$id }));
      const paid = x.ai === true && form.fields.some((f) => f.key < 6);
      await t.add("surveys", randomUUID(), {
        cycle: c.$id,
        version,
        actor,
        reviewer: "-",
        state: paid ? "Queued" : "Draft",
        body: JSON.stringify(form),
        digest: digest(form),
        expires: iso(now + 30 * 86400000),
        lease: "-",
        wake: paid ? iso(now) : never,
        reason: paid ? "Requested" : "Gap rules",
      });
    }
  } else if (action === "publish" || action === "stop") {
    check(role(a, "review") && validId(x.id));
    const s = await t.get("surveys", x.id);
    check(s?.cycle === c.$id);
    if (action === "publish") {
      check(
        s.actor !== actor &&
          s.state === "Draft" &&
          s.expires > iso(now) &&
          x.consent === true,
        "A different reviewer must approve this questionnaire.",
      );
      unpack(s);
    } else check(["Draft", "Open", "Queued"].includes(s.state));
    await t.patch("surveys", x.id, {
      state: action === "publish" ? "Open" : "Closed",
      reviewer: actor,
      wake: never,
    });
    action += " " + x.id;
  } else check(false);
  await bump(t, c, actor, action);
}
