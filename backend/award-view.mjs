import { awardCard } from "./impact.mjs";
import { validId } from "./config.mjs";
import { check, digest } from "../research/assessment.mjs";
import { key } from "./spending.mjs";
import {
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
} from "./awards.mjs";
export async function certifiedResults(t, r) {
  const c = await t.get("citations", r.id),
    result = await t.get("awardResults", r.id);
  check(
    r.state === "Published" &&
      c?.roundId === r.id &&
      c.digest === r.citation &&
      c.recipient === r.pick &&
      c.status === "Published" &&
      result?.roundId === r.id &&
      digest(result.body) === r.aggregate &&
      r.citation ===
        digest([
          r.id,
          r.pick,
          r.audit.hash,
          r.approvals,
          r.published,
          r.aggregate,
        ]),
    "Award record failed verification.",
  );
  return JSON.parse(result.body);
}
export async function awardView(t, a, id, secret, now = Date.now()) {
  if (!secret) return { enabled: false };
  const admin = has(a, "manage"),
    screen = has(a, "review"),
    integrity = has(a, "integrity"),
    auditor = isAuditor(a);
  const rows = (await t.list("rounds", {}, 100)).map((r) => read(r, secret));
  const out = {
    enabled: true,
    areas,
    rounds: rows.map((r) => ({
      id: r.id,
      title: [
        r.year,
        r.category,
        r.area,
        ...(r.series ? [r.series] : []),
        "Round " + r.number,
      ].join(" · "),
      phase: phase(r, now),
    })),
  };
  if (admin)
    out.judges = (await t.list("profiles", { role: "Judge" }, 100))
      .filter((p) => !p.disabled)
      .map((p) => ({ id: p.$id, name: p.name }));
  if (!id) return out;
  check(validId(id));
  const r = rows.find((v) => v.id === id);
  check(r);
  const p = phase(r, now),
    entries = await slate(t, r, secret),
    blocked = stale(entries),
    judge = has(a, "judge") && r.panel.includes(a.account);
  const jury = judge
    ? await t.list("jury", { roundId: id, judge: a.account }, 25)
    : [];
  const voters =
    member(a) &&
    !r.panel.includes(a.account) &&
    a.account !== r.creator &&
    !entries.some(
      (e) =>
        e.reviewer === a.account ||
        (r.automatic &&
          e.status === "Shortlisted" &&
          e.involved.includes(a.account)),
    );
  const proposed =
    !r.automatic && p === "Nominations" && (voters || has(a, "research"));
  out.round = {
    id,
    phase: p,
    series: r.series,
    automatic: r.automatic,
    autoAnnounce: r.autoAnnounce,
    minimumProjects: r.minimumProjects,
    discovery:
      r.automatic && screen
        ? { ...r.snapshot, nominated: r.entries }
        : undefined,
    category: r.category,
    year: r.year,
    period: r.period,
    area: r.area,
    threshold: r.threshold,
    quorum: r.quorum,
    judges: r.judges,
    weights: r.weights,
    start: r.start,
    open: r.open,
    close: r.close,
    appeals: r.appeals,
    ceremony: r.ceremony,
    notice: r.notice,
    blocked,
    entries: [],
    eligible: [],
    auditor,
    integrity,
  };
  const v = out.round;
  if (proposed) {
    const saved = await t.list("scorecards", {}, 50);
    for (const s of saved) {
      const c = JSON.parse(s.record);
      if (
        c.period !== r.period ||
        c.score < r.threshold ||
        entries.some(
          (e) =>
            e.card.id === s.$id ||
            (e.card.org === c.org && e.status !== "Rejected"),
        )
      )
        continue;
      const live = await awardCard(t, s.$id);
      if (matches(r, live?.card))
        v.eligible.push({
          id: s.$id,
          label:
            live.card.name +
            " · " +
            live.card.title +
            " · " +
            live.card.country,
        });
    }
  }
  const ownRefs = entries
    .filter((e) => e.actor === a?.account)
    .map((e) => e.id);
  if (voters) ownRefs.push(key("ballot", id, voter(secret, id, a.account)));
  const appeals = ownRefs.length
    ? await t.list(
        "appeals",
        { roundId: id, reference: ownRefs },
        ownRefs.length,
      )
    : [];
  const appealFor = (ref) => appeals.find((b) => b.reference === ref)?.state;
  for (const e of entries) {
    const own = e.actor === a?.account,
      show =
        own ||
        screen ||
        auditor ||
        (e.status === "Shortlisted" && now >= r.open);
    if (!show) continue;
    const { id: entryId, status, card, current } = e;
    v.entries.push({
      id: entryId,
      status,
      own,
      current,
      card: current
        ? card
        : { name: card.name, title: card.title, id: card.id },
      ...(own || screen || auditor
        ? { reason: e.reason, channel: e.channel, note: e.note }
        : {}),
      canScreen:
        screen &&
        p === "Nominations" &&
        status === "Pending" &&
        !own &&
        a.account !== r.creator &&
        !e.involved.includes(a.account),
      canJudge:
        judge &&
        p === "Jury and appeals" &&
        !blocked &&
        status === "Shortlisted" &&
        !jury.some((j) => j.nominee === card.id),
      judged:
        jury.find((j) => j.nominee === card.id)?.recused === true
          ? "Recusal recorded"
          : jury.some((j) => j.nominee === card.id)
            ? "Marks submitted"
            : undefined,
      mustRecuse:
        judge && [e.actor, e.reviewer, ...e.involved].includes(a.account),
      appeal: own ? appealFor(entryId) : undefined,
    });
  }
  if (voters) {
    const pseudo = voter(secret, id, a.account);
    const b = await t.get("ballots", key("ballot", id, pseudo));
    if (b) {
      authenticate(secret, b);
      const ruling = (
        await t.list("awardTrail", { roundId: id, subject: b.$id }, 4)
      ).find((l) => ["Accept", "Exclude"].includes(l.action));
      v.receipt = {
        id: b.$id,
        hash: b.requestHash,
        reason: ruling?.note,
        status:
          ruling?.action === "Accept"
            ? "Valid"
            : ruling?.action === "Exclude"
              ? "Excluded"
              : b.state,
        appeal: appealFor(b.$id),
      };
    } else if (
      p === "Voting" &&
      !blocked &&
      entries.some((e) => e.status === "Shortlisted")
    ) {
      v.until = Math.min(r.close, now + 600000);
      v.token = ticket(secret, id, pseudo, v.until);
    }
  }
  if (
    (p === "Audit" && (admin || integrity || auditor)) ||
    (p === "Jury and appeals" && integrity) ||
    r.state === "Published"
  ) {
    if (p !== "Published") {
      const d = await examine(t, r, secret, entries);
      v.issue = p === "Audit" ? d.issue : undefined;
      v.certified = !!r.audit;
      v.approvals = r.approvals.length;
      v.canApprove =
        admin &&
        !!r.audit &&
        !r.approvals.includes(a.account) &&
        r.approvals.length < 2;
      v.canPublish = admin && r.approvals.length === 2 && now >= r.ceremony;
      if (integrity || auditor) {
        v.holds = d.votes
          .filter((b) => b.status === "Held")
          .map((b) => ({ id: b.id, receipt: b.receipt }));
        v.appeals = d.appeals.map((b) => ({
          id: b.$id,
          reference: b.reference,
          state: b.state,
          reason: b.reason,
        }));
        v.log = d.trail
          .filter((l) =>
            ["Accept", "Exclude", "Resolve", "Approve"].includes(l.action),
          )
          .map((l) => ({ subject: l.subject, action: l.action, note: l.note }));
      }
      if (auditor) v.reviews = d.reviews.map(({ judge, ...review }) => review);
      if (!d.issue && (admin || auditor)) {
        v.results = d.result.rows;
        v.picks = r.pick ? [r.pick] : d.result.ties;
      }
    } else if (!blocked) {
      v.results = (await certifiedResults(t, r)).map((row) => ({
        ...row,
        title: entries.find((e) => e.card.id === row.id).card.title,
      }));
      v.winner = r.pick;
      v.citation = r.citation;
      v.published = r.published;
    }
  }
  return out;
}
