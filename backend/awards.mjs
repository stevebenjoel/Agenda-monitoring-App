import { createHmac, randomUUID } from "node:crypto";
import { definition } from "./indicator-links.mjs";
import { developmentCards, shortlistPool } from "./award-discovery.mjs";
import { enqueuePress } from "./distribution.mjs";
import { confirmed } from "./participation.mjs";
import { notify } from "./notifications.mjs";
import { check, digest, text } from "../research/assessment.mjs";
import { tally } from "../research/tally.mjs";
import { countries } from "../research/connectors.mjs";
import { awardCard } from "./impact.mjs";
import { iso, key } from "./spending.mjs";
import { validId } from "./config.mjs";
export {
  areas,
  has,
  member,
  isAuditor,
  phase,
  read,
  slate,
  stale,
  matches,
  voter,
  ticket,
  authenticate,
  examine,
  list,
};

const areas = [
  "Continental",
  ...new Set(countries.map((c) => c[2])),
  ...countries.map((c) => c[1]),
];
const dates = ["start", "open", "close", "appeals", "ceremony"];
const mac = (secret, ...parts) =>
  createHmac("sha256", secret).update(JSON.stringify(parts)).digest("hex");
const has = (a, p) => !!a?.verified && a.permissions.includes(p);
const member = (a) => a?.verified && a.profile?.role === "Member";
const isAuditor = (a) => has(a, "audit") && !has(a, "manage");
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const voter = (secret, id, account) => mac(secret, "voter", id, account);
const phase = (r, now) =>
  r.state !== "Scheduled"
    ? r.state
    : now < r.start
      ? "Scheduled"
      : now < r.open
        ? "Nominations"
        : now < r.close
          ? "Voting"
          : now < r.appeals
            ? "Jury and appeals"
            : "Audit";
const matches = (r, c) =>
  c &&
  c.period === r.period &&
  (!r.series || r.series === c.series) &&
  c.score >= r.threshold &&
  (r.category === "Development impact" || r.category === c.type) &&
  (r.area === "Continental" ||
    countries.some(
      ([code, name, region]) =>
        code === c.country && [name, region].includes(r.area),
    ));
const list = async (t, table, roundId, max = 5000) => {
  const rows = await t.list(table, { roundId }, max + 1);
  check(rows.length <= max, "Round capacity exceeded. Audit required.");
  return rows;
};
function read(row, secret) {
  check(row, "Unknown round.");
  const { signature, ...r } = JSON.parse(row.rules);
  check(
    r.id === row.$id &&
      r.state === row.state &&
      mac(secret, "rules", r) === signature,
    "Round integrity check failed.",
  );
  return r;
}
async function save(
  t,
  r,
  secret,
  actor,
  action,
  subject = "-",
  note = "-",
  now,
) {
  r.revision++;
  const entry = {
    roundId: r.id,
    revision: r.revision,
    actor,
    action,
    subject,
    note,
    at: iso(now),
  };
  const signature = mac(secret, r.head, entry);
  await t.add("awardTrail", key(r.id, r.revision), { ...entry, signature });
  r.head = signature;
  const rules = JSON.stringify({ ...r, signature: mac(secret, "rules", r) });
  check(rules.length <= 4096);
  if (r.revision === 1)
    await t.add("rounds", r.id, {
      cohort: r.cohort,
      period: r.period,
      roundNumber: r.number,
      state: r.state,
      rules,
    });
  else await t.patch("rounds", r.id, { state: r.state, rules });
}
async function create(t, a, x, secret, now) {
  check(has(a, "manage"));
  const { year, period, area, threshold, quorum, judges, panel, weights } = x;
  const category = text(x.category, 3, 60);
  check(
    x.series === undefined || x.series === "" || definition(x.series),
    "Unknown registry series.",
  );
  check(x.automatic === undefined || typeof x.automatic === "boolean");
  if (x.automatic)
    check(
      inRange(x.minimumProjects, 1, 300),
      "Select a minimum number of verified projects.",
    );
  check(
    inRange(year, 2026, 2100) &&
      inRange(period, 2015, year) &&
      areas.includes(area) &&
      inRange(threshold, 0, 100) &&
      inRange(quorum, 1, 5000) &&
      inRange(judges, 2, 5),
    "Check area, years, threshold and quorums.",
  );
  check(
    Array.isArray(weights) &&
      weights.length === 3 &&
      weights.every((n) => inRange(n, 1, 98)) &&
      weights.reduce((s, n) => s + n, 0) === 100,
    "Weights must total 100.",
  );
  check(
    Array.isArray(panel) &&
      new Set(panel).size === panel.length &&
      panel.length >= judges &&
      panel.length <= 8,
    "Assign enough distinct judges.",
  );
  for (const id of panel) {
    check(validId(id) && id !== a.account);
    const p = await t.get("profiles", id);
    check(p?.role === "Judge" && !p.disabled, "Assign active judges.");
  }
  check(
    x.start >= now &&
      dates.every(
        (k, i) =>
          Number.isSafeInteger(x[k]) &&
          new Date(x[k]).getUTCFullYear() === year &&
          (!i || x[k] > x[dates[i - 1]]),
      ),
    "Choose future, increasing UTC deadlines in the award year.",
  );
  const cohort = digest([
    year,
    area,
    category.toLowerCase(),
    ...(x.series ? [x.series] : []),
  ]);
  const prior = await t.list("rounds", { cohort }, 100);
  check(
    prior.length < 100 &&
      prior.every((p) =>
        ["Cancelled", "Revoked"].includes(read(p, secret).state),
      ),
    "This cohort has a round already.",
  );
  const r = {
    id: randomUUID(),
    cohort,
    number: prior.length + 1,
    creator: a.account,
    ...(x.series ? { series: x.series } : {}),
    ...(x.autoAnnounce === true ? { autoAnnounce: true } : {}),
    ...(x.automatic
      ? { automatic: true, minimumProjects: x.minimumProjects }
      : {}),
    year,
    period,
    area,
    category,
    threshold,
    quorum,
    judges,
    panel,
    weights,
    ...Object.fromEntries(dates.map((k) => [k, x[k]])),
    state: "Scheduled",
    revision: 0,
    head: "-",
    recent: [],
    votes: 0,
    entries: 0,
    reviews: 0,
    approvals: [],
  };
  await save(t, r, secret, a.account, "Schedule", "-", "-", now);
}
function seal(secret, n, e) {
  return mac(
    secret,
    "entry",
    n.roundId,
    n.assessment,
    n.state,
    e.actor,
    e.body,
    e.reviewer,
    e.note,
  );
}
async function slate(t, r, secret, cache = new Map()) {
  const [ns, es] = await Promise.all(
    ["nominations", "awardEntries"].map((s) => list(t, s, r.id, 25)),
  );
  check(
    ns.length === r.entries &&
      es.length === ns.length &&
      (!es.length || digest(es.map((e) => e.signature).sort()) === r.slate),
    "Incomplete nominations.",
  );
  const scope = r.period + "/" + (r.series ?? "");
  if (r.automatic && ns.length && !cache.has(scope))
    cache.set(scope, await developmentCards(t, r.period, r.series));
  const cards = r.automatic ? cache.get(scope) : null;
  return Promise.all(
    ns.map(async (n) => {
      const e = es.find((v) => v.$id === n.$id);
      check(
        e &&
          n.$id === key("nomination", r.id, n.assessment) &&
          seal(secret, n, e) === e.signature,
        "Nomination integrity check failed.",
      );
      const body = JSON.parse(e.body);
      const live =
        n.state === "Rejected"
          ? null
          : cards
            ? cards.get(n.assessment)
            : await awardCard(t, n.assessment);
      return {
        id: n.$id,
        signature: e.signature,
        status: n.state,
        actor: e.actor,
        reviewer: e.reviewer,
        note: e.note,
        ...body,
        current: !!live && digest(live.card) === digest(body.card),
        involved: live?.involved ?? [],
      };
    }),
  );
}
const stale = (entries) =>
  entries.some((e) => e.status === "Shortlisted" && !e.current);
const ticket = (secret, id, pseudo, until) =>
  mac(secret, "ticket", id, pseudo, until);
function authenticate(secret, b) {
  check(
    b.$id === key("ballot", b.roundId, b.pseudonym) &&
      b.requestHash ===
        mac(secret, "record", b.roundId, b.pseudonym, b.choice, b.state),
    "Ballot integrity check failed.",
  );
}
async function examine(t, r, secret, entries) {
  const [ballots, jury, trail, appeals] = await Promise.all([
    list(t, "ballots", r.id),
    list(t, "jury", r.id, 200),
    list(t, "awardTrail", r.id, 25000),
    list(t, "appeals", r.id, 5100),
  ]);
  let head = "-";
  const signedVotes = new Map(),
    decisions = new Map(),
    resolved = new Map();
  for (const [i, v] of trail
    .sort((a, b) => a.revision - b.revision)
    .entries()) {
    const { roundId, revision, actor, action, subject, note, at } = v;
    head = mac(secret, head, {
      roundId,
      revision,
      actor,
      action,
      subject,
      note,
      at,
    });
    check(
      revision === i + 1 && head === v.signature,
      "Audit history failed verification.",
    );
    if (["Accept", "Exclude"].includes(action))
      decisions.set(subject, action === "Accept" ? "Valid" : "Excluded");
    if (action === "Resolve") resolved.set(subject, note);
    if (action === "Ballot") signedVotes.set(subject, note);
  }
  check(
    head === r.head &&
      r.revision === trail.length &&
      ballots.length === r.votes &&
      signedVotes.size === r.votes &&
      jury.length === r.reviews,
    "Round totals failed verification.",
  );
  const options = entries.filter((e) => e.status === "Shortlisted");
  const votes = ballots
    .map((b) => {
      authenticate(secret, b);
      check(signedVotes.get(b.$id) === b.requestHash, "Ballot audit mismatch.");
      check(options.some((e) => e.card.id === b.choice));
      return {
        id: b.$id,
        choice: b.choice,
        receipt: b.requestHash,
        status: decisions.get(b.$id) ?? b.state,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const reviews = jury
    .map((j) => {
      const { signature, ...rubric } = JSON.parse(j.rubric);
      check(
        signature ===
          mac(secret, "jury", r.id, j.nominee, j.judge, j.recused, rubric) &&
          r.panel.includes(j.judge) &&
          j.$id ===
            key(
              "jury",
              r.id,
              j.judge,
              options.find((e) => e.card.id === j.nominee)?.id,
            ) &&
          options.some(
            (e) => e.card.id === j.nominee && e.card.hash === rubric.citation,
          ),
        "Jury record changed.",
      );
      return {
        entry: j.nominee,
        recused: j.recused,
        judge: j.judge,
        ...rubric,
      };
    })
    .sort(
      (a, b) =>
        a.judge.localeCompare(b.judge) || a.entry.localeCompare(b.entry),
    );
  for (const p of appeals)
    check(
      trail.some(
        (v) =>
          v.action === "Appeal" &&
          v.subject === p.$id &&
          v.note === digest([p.reference, p.reason]),
      ) && resolved.has(p.$id) === (p.state === "Resolved"),
      "Appeal integrity check failed.",
    );
  check(appeals.length === trail.filter((v) => v.action === "Appeal").length);
  const conflict =
    r.automatic &&
    options.some(
      (e) =>
        e.involved.includes(e.reviewer) ||
        reviews.some(
          (j) =>
            !j.recused && j.entry === e.card.id && e.involved.includes(j.judge),
        ) ||
        e.involved.some((account) =>
          signedVotes.has(key("ballot", r.id, voter(secret, r.id, account))),
        ),
    );
  const result = tally({ entries, config: r, reviews }, votes);
  const issue = conflict
    ? "A new conflict of interest requires a replacement round."
    : stale(entries)
      ? "Project evidence changed. Cancel and replace this round."
      : appeals.some((p) => p.state === "Pending")
        ? "Resolve all appeals."
        : result.issue;
  const fingerprint = digest([
    r.id,
    options.map((e) => e.card).sort((a, b) => a.id.localeCompare(b.id)),
    votes,
    reviews,
    result.rows,
    appeals.map((p) => [p.$id, p.state]).sort(),
  ]);
  if (r.audit) check(r.audit.hash === fingerprint, "Certified tally changed.");
  return { votes, reviews, appeals, result, issue, fingerprint, trail };
}
// The web runtime alone holds the awards signing key. Each round has a single
// signed intake snapshot, with deterministic IDs and a transaction for replica races.
export async function nominationTick(db, secret, clock = Date.now, press) {
  if (!secret) return;
  const scheduled = await db.list("rounds", { state: "Scheduled" }, 101);
  check(scheduled.length <= 100, "Review scheduled round capacity.");
  let failures = 0;
  for (const row of scheduled) {
    try {
      const candidate = read(row, secret);
      if (dueAnnouncement(candidate, clock())) {
        await db.transaction(async (t) => {
          const r = read(await t.get("rounds", row.$id), secret);
          const at = clock();
          if (!dueAnnouncement(r, at)) return;
          const entries = await slate(t, r, secret);
          for (const account of [...r.approvals, r.audit.actor]) {
            const p = await t.get("profiles", account);
            check(
              p &&
                !p.disabled &&
                !p.removal &&
                p.role ===
                  (account === r.audit.actor ? "Auditor" : "Administrator") &&
                !(await t.get("sessionLocks", account)) &&
                !entries.some((e) => e.involved.includes(account)),
              "Review the approval panel before announcement.",
            );
          }
          const d = await examine(t, r, secret, entries);
          await publishCertified(
            t,
            r,
            d,
            entries,
            secret,
            at,
            "award-announcer",
            press,
          );
        });
        continue;
      }
      if (
        !candidate.automatic ||
        candidate.snapshot ||
        phase(candidate, clock()) !== "Nominations"
      )
        continue;
      await db.transaction(async (t) => {
        const r = read(await t.get("rounds", row.$id), secret);
        if (!r.automatic || r.snapshot || phase(r, clock()) !== "Nominations")
          return;
        check(!r.entries && !(await list(t, "nominations", r.id, 25)).length);
        const pool = shortlistPool(
          await developmentCards(t, r.period, r.series),
          (c) => matches(r, c) && c.projects >= r.minimumProjects,
        );
        if (!pool.qualified || phase(r, clock()) !== "Nominations") return;
        const signatures = [];
        for (const { card } of pool.selected) {
          const id = key("nomination", r.id, card.id);
          const n = { roundId: r.id, assessment: card.id, state: "Pending" };
          const meta = {
            roundId: r.id,
            actor: "award-discovery",
            body: JSON.stringify({
              card,
              channel: "Verified development scores",
              reason:
                "Annual project-weighted score meets the signed eligibility rules.",
            }),
            reviewer: "-",
            note: "-",
          };
          check(meta.body.length <= 5500);
          const signature = seal(secret, n, meta);
          await t.add("nominations", id, n);
          await t.add("awardEntries", id, { ...meta, signature });
          signatures.push(signature);
        }
        const at = clock();
        check(phase(r, at) === "Nominations");
        r.entries = signatures.length;
        r.slate = digest(signatures.sort());
        r.snapshot = { at: iso(at), qualified: pool.qualified };
        await save(
          t,
          r,
          secret,
          "award-discovery",
          "Automatic nominations",
          r.id,
          r.slate,
          at,
        );
      });
    } catch {
      failures++;
    }
  }
  check(!failures, "Automatic award scan incomplete.");
}
export async function awardAction(t, a, x, secret, now = Date.now(), press) {
  check(
    secret && a.verified,
    "Awards are offline or account verification is required.",
  );
  if (x.action === "create") return create(t, a, x, secret, now);
  check(validId(x.round));
  const r = read(await t.get("rounds", x.round), secret);
  const actor = a.account,
    p = phase(r, now),
    admin = has(a, "manage"),
    judge = has(a, "judge") && r.panel.includes(actor);
  const log = (action, subject, note, who = actor) =>
    save(t, r, secret, who, action, subject, note, now);
  if (x.action === "cancel") {
    check(admin && ["Scheduled", "Published"].includes(r.state));
    r.notice = text(x.note, 12, 400);
    r.state = r.state === "Published" ? "Revoked" : "Cancelled";
    if (r.state === "Revoked")
      await t.patch("citations", r.id, { status: "Revoked" });
    return log(r.state, r.id, r.notice);
  }
  check(r.state === "Scheduled");
  const entries = await slate(t, r, secret);
  const e = entries.find((v) => v.id === x.id);
  if (x.action === "nominate") {
    check(
      !r.automatic,
      "Automatic rounds accept verified annual results only.",
    );
    check(
      p === "Nominations" &&
        (member(a) || has(a, "research")) &&
        x.consent === true &&
        validId(x.assessment) &&
        entries.length < 25,
    );
    check(
      [
        "Citizen",
        "Institution",
        "Self-nomination",
        "Research discovery",
      ].includes(x.channel) &&
        (x.channel !== "Research discovery" || has(a, "research")),
    );
    const source = await awardCard(t, x.assessment);
    check(
      matches(r, source?.card) &&
        !entries.some(
          (v) => v.card.org === source.card.org && v.status !== "Rejected",
        ),
      "Ineligible or duplicate institution.",
    );
    const id = key("nomination", r.id, x.assessment);
    const n = { roundId: r.id, assessment: x.assessment, state: "Pending" };
    const meta = {
      roundId: r.id,
      actor,
      body: JSON.stringify({
        card: source.card,
        channel: x.channel,
        reason: text(x.note, 12, 500),
      }),
      note: "-",
      reviewer: "-",
    };
    await t.add("nominations", id, n);
    const signature = seal(secret, n, meta);
    r.slate = digest([...entries.map((v) => v.signature), signature].sort());
    await t.add("awardEntries", id, {
      ...meta,
      signature,
    });
    r.entries++;
    return log("Nominate", id);
  }
  if (x.action === "screen") {
    check(
      p === "Nominations" &&
        has(a, "review") &&
        e?.status === "Pending" &&
        actor !== e.actor &&
        actor !== r.creator &&
        !e.involved.includes(actor) &&
        ["Rejected", "Shortlisted"].includes(x.decision),
      "An independent reviewer is required.",
    );
    check(
      x.decision === "Rejected" ||
        (x.consent === true && e.current && matches(r, e.card)),
      "Confirm eligibility and authorization.",
    );
    const meta = await t.get("awardEntries", e.id);
    const patch = { reviewer: actor, note: text(x.note, 8, 400) };
    await t.patch("nominations", e.id, { state: x.decision });
    if (!r.automatic)
      await notify(
        t,
        meta.actor,
        e.id + "-" + x.decision,
        "Awards",
        "Nomination update",
        "Your nomination has a new review decision. Check the awards desk for its current status.",
        "/awards",
        now,
      );
    const signature = seal(
      secret,
      { roundId: r.id, assessment: e.card.id, state: x.decision },
      { ...meta, ...patch },
    );
    r.slate = digest(
      entries.map((v) => (v.id === e.id ? signature : v.signature)).sort(),
    );
    await t.patch("awardEntries", e.id, { ...patch, signature });
    return log(x.decision, e.id);
  }
  const pseudo = voter(secret, r.id, actor),
    bid = key("ballot", r.id, pseudo);
  if (x.action === "vote") {
    check(
      p === "Voting" &&
        member(a) &&
        !r.panel.includes(actor) &&
        actor !== r.creator &&
        !entries.some(
          (v) =>
            v.reviewer === actor ||
            (r.automatic &&
              v.status === "Shortlisted" &&
              v.involved.includes(actor)),
        ) &&
        x.consent === true &&
        e?.status === "Shortlisted" &&
        !stale(entries) &&
        Number.isSafeInteger(x.until) &&
        now < x.until &&
        x.until <= now + 600000 &&
        x.token === ticket(secret, r.id, pseudo, x.until),
      "Invalid or expired ballot. Refresh and try again.",
    );
    const prior = await t.get("ballots", bid);
    if (prior) {
      authenticate(secret, prior);
      check(prior.choice === e.card.id, "A vote has already been recorded.");
      return;
    }
    check(r.votes < 5000, "Voting capacity reached.");
    r.recent = r.recent.filter((n) => n > now - 60000).slice(-5);
    const registered = Date.parse(a.profile.registered);
    const state =
      (r.automatic && (!Number.isFinite(registered) || registered >= r.open)) ||
      (r.recent.length >= 5 &&
        (!Number.isFinite(registered) || now - registered < 86400000))
        ? "Held"
        : "Valid";
    r.recent.push(now);
    r.votes++;
    const requestHash = mac(secret, "record", r.id, pseudo, e.card.id, state);
    await t.add("ballots", bid, {
      roundId: r.id,
      pseudonym: pseudo,
      choice: e.card.id,
      requestHash,
      state,
    });
    return log("Ballot", bid, requestHash, "voter");
  }
  if (x.action === "judge") {
    check(
      p === "Jury and appeals" &&
        judge &&
        e?.status === "Shortlisted" &&
        !stale(entries) &&
        typeof x.recused === "boolean",
    );
    const recused = x.recused;
    check(
      !(await t.get("jury", key("jury", r.id, actor, e.id))),
      "Jury decision already recorded.",
    );
    if (!recused)
      check(
        ![e.actor, e.reviewer, ...e.involved].includes(actor) &&
          x.consent === true &&
          Array.isArray(x.points) &&
          x.points.length === 3 &&
          x.points.every((n) => inRange(n, 0, 100)) &&
          x.citation === e.card.hash,
        "Declare conflicts, cite the assessment and enter three scores.",
      );
    const rubric = {
      points: recused ? [] : x.points,
      citation: e.card.hash,
      note: text(x.note, 12, 500),
    };
    const id = key("jury", r.id, actor, e.id);
    await t.add("jury", id, {
      roundId: r.id,
      nominee: e.card.id,
      judge: actor,
      recused,
      rubric: JSON.stringify({
        ...rubric,
        signature: mac(secret, "jury", r.id, e.card.id, actor, recused, rubric),
      }),
    });
    r.reviews++;
    return log(recused ? "Recuse" : "Judge", id);
  }
  if (x.action === "appeal") {
    check(p === "Jury and appeals" && member(a));
    const ref =
      x.id === bid && (await t.get("ballots", bid))
        ? bid
        : e?.actor === actor
          ? e.id
          : null;
    check(ref);
    const id = key("appeal", r.id, ref),
      reason = text(x.note, 12, 500);
    await t.add("appeals", id, {
      roundId: r.id,
      reference: ref,
      state: "Pending",
      reason,
    });
    return log("Appeal", id, digest([ref, reason]), "participant");
  }
  const adjudicating = ["Accept", "Exclude", "Resolve"].includes(x.action);
  check(p === "Audit" || (p === "Jury and appeals" && adjudicating));
  check(
    (admin || isAuditor(a) || has(a, "integrity")) &&
      !(await t.get("ballots", bid)),
    "Independent staff access required.",
  );
  if (r.automatic)
    check(
      !entries.some((e) => e.involved.includes(actor)),
      "Independent staff access required.",
    );
  const d = await examine(t, r, secret, entries);
  if (adjudicating) {
    check(
      has(a, "integrity") &&
        !r.audit &&
        !r.panel.includes(actor) &&
        actor !== r.creator &&
        !entries.some((v) => v.actor === actor || v.reviewer === actor),
    );
    if (x.action === "Resolve") {
      const appeal = d.appeals.find(
        (v) => v.$id === x.id && v.state === "Pending",
      );
      check(
        appeal &&
          !d.votes.some(
            (v) => v.id === appeal.reference && v.status === "Held",
          ),
        "Decide the held ballot before resolving its appeal.",
      );
      await t.patch("appeals", x.id, { state: "Resolved" });
    } else check(d.votes.some((v) => v.id === x.id && v.status === "Held"));
    return log(x.action, x.id, text(x.note, 12, 500));
  }
  check(!d.issue, d.issue);
  if (x.action === "audit") {
    check(
      isAuditor(a) &&
        !entries.some((e) => e.involved.includes(actor)) &&
        !r.audit &&
        actor !== r.creator &&
        !r.panel.includes(actor) &&
        !d.trail.some((v) => v.actor === actor),
      "An independent auditor is required.",
    );
    r.audit = { actor, hash: d.fingerprint };
    return log("Certify", r.id, d.fingerprint);
  }
  check(
    admin && r.audit && actor !== r.audit.actor && !r.panel.includes(actor),
  );
  if (x.action === "approve") {
    check(
      !r.approvals.includes(actor) &&
        r.approvals.length < 2 &&
        d.result.ties.includes(x.pick) &&
        (!r.pick || r.pick === x.pick) &&
        !d.trail.some((v) => v.actor === actor && v.action !== "Schedule"),
      "Two distinct approvers must select the same eligible winner.",
    );
    r.pick = x.pick;
    r.approvals.push(actor);
    return log("Approve", r.pick, text(x.note, 12, 500));
  }
  check(
    x.action === "publish" && r.approvals.length === 2 && now >= r.ceremony,
  );
  return publishCertified(t, r, d, entries, secret, now, actor, press);
}
function dueAnnouncement(r, now) {
  return (
    r.state === "Scheduled" &&
    r.autoAnnounce &&
    r.audit &&
    r.approvals.length === 2 &&
    now >= r.ceremony
  );
}
async function publishCertified(t, r, d, entries, secret, now, actor, press) {
  check(
    !d.issue &&
      r.audit &&
      d.fingerprint === r.audit.hash &&
      new Set(r.approvals).size === 2 &&
      d.result.ties.includes(r.pick) &&
      now >= r.ceremony,
    "Certified results are no longer current.",
  );
  r.state = "Published";
  r.published = iso(now);
  // Serve certified aggregates without reading individual ballots on public requests.
  const body = JSON.stringify(
    d.result.rows.map(({ title, ...scores }) => scores),
  );
  check(body.length <= 6500);
  r.aggregate = digest(body);
  r.citation = digest([
    r.id,
    r.pick,
    r.audit.hash,
    r.approvals,
    r.published,
    r.aggregate,
  ]);
  await t.add("awardResults", r.id, { roundId: r.id, body });
  await t.add("citations", r.id, {
    roundId: r.id,
    recipient: r.pick,
    digest: r.citation,
    status: "Published",
  });
  await save(t, r, secret, actor, "Publish", r.pick, r.citation, now);
  await enqueuePress(t, press, "Award", r.citation, r.citation, now);
  const winner = entries.find((e) => e.card.id === r.pick);
  const org = r.automatic
    ? winner.card.org
    : key("public-org", winner.card.org);
  const recipients = new Set(r.automatic ? [] : [winner.actor]);
  for (const claim of await t.list("requests", {
    org,
    kind: "Claim",
    state: "Approved",
  })) {
    if (
      confirmed(
        await t.get("profiles", claim.account),
        await t.get("participation", claim.$id),
      )
    )
      recipients.add(claim.account);
  }
  for (const account of recipients) {
    const profile = await t.get("profiles", account);
    if (
      profile &&
      !profile.disabled &&
      !profile.removal &&
      !(await t.get("sessionLocks", account))
    )
      await notify(
        t,
        account,
        r.citation,
        "Awards",
        r.year + " award results published",
        winner.card.name +
          " received recognition for " +
          r.category +
          " · " +
          r.area +
          ". Open the live record to verify the result and download the certificate.",
        "/hall-of-fame/" + r.citation,
        now,
      );
  }
}
