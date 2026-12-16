import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { check, text, digest } from "./assessment.mjs";
import { countries } from "./connectors.mjs";
import { topics } from "./catalog.mjs";

const areas = [
  "Continental",
  ...new Set(countries.map((c) => c[2])),
  ...countries.map((c) => c[1]),
];
const categories = [
  "Development impact",
  "Enterprise",
  "Nonprofit",
  "Cooperative",
  "Public agency",
  "Ministry",
  "Parastatal",
  "Public institution",
  "Country initiative",
  ...topics.map((t) => t[0]),
];
const jurors = Array.from({ length: 5 }, (_, i) => "Juror " + (i + 1));
const voters = Array.from({ length: 30 }, (_, i) => "Voter " + (i + 1));
const roles = [
  "Coordinator",
  "Reviewer",
  ...voters,
  ...jurors,
  "Integrity",
  "Auditor",
  "Chair",
  "Trustee",
];
const channels = [
  "Citizen",
  "Institution",
  "Self-nomination",
  "Research discovery",
];
const dates = ["start", "open", "close", "appeals", "ceremony"];
function integer(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}
function rules(x) {
  const { year, period, category, area, threshold, quorum, judges, weights } =
    x;
  check(
    integer(year, 2026, 2100) &&
      integer(period, 2015, year) &&
      categories.includes(category) &&
      areas.includes(area),
    "Check the cohort and evidence year.",
  );
  check(
    integer(threshold, 0, 100) &&
      integer(quorum, 1, voters.length) &&
      integer(judges, 2, jurors.length),
    "Check the threshold and both quorums.",
  );
  check(
    Array.isArray(weights) &&
      weights.length === 3 &&
      weights.every((w) => integer(w, 1, 98)) &&
      weights.reduce((a, b) => a + b) === 100,
    "Three positive weights must total 100.",
  );
  check(
    dates.every(
      (k, i) =>
        Number.isSafeInteger(x[k]) &&
        new Date(x[k]).getUTCFullYear() === year &&
        (!i || x[k] > x[dates[i - 1]]),
    ),
    "Use increasing dates within the award year (UTC).",
  );
  return {
    year,
    period,
    category,
    area,
    threshold,
    quorum,
    judges,
    weights,
    ...Object.fromEntries(dates.map((k) => [k, x[k]])),
  };
}
function cycle(config, round = 1) {
  return {
    id: randomUUID(),
    config,
    round,
    state: "Draft",
    entries: [],
    reviews: [],
    appeals: [],
    log: [],
    approvals: [],
  };
}
function phase(c, now) {
  if (c.state !== "Scheduled") return c.state;
  const r = c.config;
  return now < r.start
    ? "Scheduled"
    : now < r.open
      ? "Nominations"
      : now < r.close
        ? "Voting"
        : now < r.appeals
          ? "Jury & appeals"
          : "Audit";
}
function matches(card, r) {
  const country = countries.find((c) => c[0] === card.country);
  return (
    country &&
    (r.area === "Continental" || country.slice(1).includes(r.area)) &&
    (r.category === categories[0] ||
      r.category === card.type ||
      r.category === card.topic) &&
    card.score >= r.threshold
  );
}
const accepted = (c) => c.entries.filter((e) => e.status === "Shortlisted");
export function tally(c, ballots) {
  const valid = ballots.filter((b) => b.status === "Valid"),
    r = c.config;
  const entries = accepted(c);
  if (!entries.length) return { issue: "No eligible shortlist." };
  if (ballots.some((b) => b.status === "Held"))
    return { issue: "Resolve suspended ballots." };
  if (valid.length < r.quorum)
    return { issue: "Public quorum unmet. No award." };
  const counts = entries.map(
    (e) => valid.filter((b) => b.choice === e.card.id).length,
  );
  const max = Math.max(...counts);
  if (!max) return { issue: "No valid votes." };
  const rows = [];
  for (const [i, e] of entries.entries()) {
    const reviews = c.reviews.filter(
      (j) => !j.recused && j.entry === e.card.id,
    );
    if (reviews.length < r.judges)
      return { issue: "Jury quorum pending for " + e.card.title };
    const jury =
      reviews.reduce((s, j) => s + j.points.reduce((a, b) => a + b), 0) /
      (3 * reviews.length);
    const popularity = (100 * counts[i]) / max,
      impact = e.card.score;
    const total =
      (impact * r.weights[0] +
        jury * r.weights[1] +
        popularity * r.weights[2]) /
      100;
    rows.push({
      id: e.card.id,
      title: e.card.title,
      impact,
      jury: +jury.toFixed(6),
      votes: counts[i],
      popularity,
      total: +total.toFixed(6),
    });
  }
  rows.sort(
    (a, b) => b.total - a.total || b.impact - a.impact || b.jury - a.jury,
  );
  const top = rows[0],
    ties = rows
      .filter(
        (r) =>
          r.total === top.total &&
          r.impact === top.impact &&
          r.jury === top.jury,
      )
      .map((r) => r.id);
  return { rows, ties, winner: ties.length === 1 ? top.id : null };
}
export function awardService({ db, tx, clock, cards }) {
  db.exec(`CREATE TABLE IF NOT EXISTS award_cycles(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS award_ballots(cycle TEXT,voter TEXT,choice TEXT,receipt TEXT PRIMARY KEY,request TEXT UNIQUE,at INTEGER,status TEXT, UNIQUE(cycle,voter));
 CREATE TABLE IF NOT EXISTS award_secret(key TEXT PRIMARY KEY);`);
  const save = (c) =>
    db
      .prepare(
        "INSERT INTO award_cycles VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
      )
      .run(c.id, JSON.stringify(c));
  const key = tx(() => {
    if (!db.prepare("SELECT 1 FROM award_cycles").get())
      save(
        cycle(
          rules({
            year: 2027,
            period: 2026,
            category: categories[0],
            area: areas[0],
            threshold: 60,
            quorum: 3,
            judges: 2,
            weights: [60, 25, 15],
            start: Date.UTC(2027, 0),
            open: Date.UTC(2027, 9),
            close: Date.UTC(2027, 10),
            appeals: Date.UTC(2027, 10, 25),
            ceremony: Date.UTC(2027, 11, 15),
          }),
        ),
      );
    if (!db.prepare("SELECT 1 FROM award_secret").get())
      db.prepare("INSERT INTO award_secret VALUES (?)").run(
        randomBytes(32).toString("hex"),
      );
    return db.prepare("SELECT key FROM award_secret").get().key;
  });
  const tickets = new Map();
  function command(x) {
    return tx(() => {
      const { op, actor = "Coordinator", entry } = x,
        now = clock();
      check(roles.includes(actor), "Unknown test desk.");
      const all = db
        .prepare("SELECT body FROM award_cycles ORDER BY rowid")
        .all()
        .map((v) => JSON.parse(v.body));
      let c = x.id ? all.find((v) => v.id === x.id) : all[0];
      check(c, "Unknown award round.");
      const r = c.config,
        p = phase(c, now),
        slate = accepted(c);
      const candidates = cards(r.period).filter((card) => matches(card, r));
      const stale = slate.some(
        (e) =>
          !candidates.some((k) => k.id === e.card.id && k.hash === e.card.hash),
      );
      const ballots = db
        .prepare(
          "SELECT * FROM award_ballots WHERE cycle=? ORDER BY at,receipt",
        )
        .all(c.id);
      const voter = createHmac("sha256", key)
        .update(c.id + ":" + actor)
        .digest("hex");
      const mine = ballots.find((b) => b.voter === voter);
      const closed = now >= r.close;
      const result = closed ? tally(c, ballots) : null;
      const seal = (previous) =>
        digest([r, slate, c.reviews, ballots, result, previous]);
      if (["approve", "publish"].includes(op)) {
        const audit = c.log.find((e) => e.op === "audit");
        check(
          audit &&
            audit.detail === c.audit &&
            seal(audit.previous) === c.audit &&
            c.approvals.length ===
              c.log.filter((e) => e.op === "approve").length &&
            c.approvals.every((actor) =>
              c.log.some(
                (e) =>
                  e.op === "approve" &&
                  e.actor === actor &&
                  e.subject === c.selected,
              ),
            ),
          "The certified record has changed. Review this round.",
        );
      }
      const role = (...a) =>
        check(a.includes(actor), "Switch to the assigned desk.");
      const note = () => text(x.note, 8, 400);
      const declare = () =>
        check(x.confirm === true, "Confirm the declaration first.");
      const target = c.entries.find((e) => e.card.id === entry);
      const log = (subject, reason = "", detail = "") => {
        const event = {
          at: now,
          actor: voters.includes(actor) ? "Voter" : actor,
          op,
          subject,
          reason,
          detail,
          previous: c.log.at(-1)?.hash ?? "",
        };
        c.log.push({ ...event, hash: digest(event) });
        save(c);
      };
      const info = (v) => ({
        id: v.id,
        year: v.config.year,
        category: v.config.category,
        area: v.config.area,
        round: v.round,
        phase: phase(v, now),
        citation: v.citation,
      });
      if (op === "view") {
        const staff = !voters.includes(actor) && !jurors.includes(actor);
        return {
          cycles: all.map(info),
          ...info(c),
          roles,
          areas,
          categories,
          channels,
          config: r,
          now,
          stale,
          candidates: ["Coordinator", "Reviewer"].includes(actor)
            ? candidates
            : voters.includes(actor) && p === "Nominations"
              ? candidates.filter(
                  (card) => !c.entries.some((e) => e.card.id === card.id),
                )
              : [],
          entries: staff
            ? c.entries
            : slate.map(({ card, status }) => ({ card, status })),
          receipt: mine
            ? { reference: mine.receipt, status: mine.status, at: mine.at }
            : null,
          reviews: c.reviews.filter((j) => j.actor === actor),
          result:
            staff || c.citation ? (c.final ?? (closed ? result : null)) : null,
          selected: staff || c.citation ? c.selected : undefined,
          queue:
            closed && ["Integrity", "Auditor"].includes(actor)
              ? ballots.map(({ receipt, status, at }) => ({
                  receipt,
                  status,
                  at,
                }))
              : [],
          appeals: c.appeals
            .filter((a) => staff || a.voter === voter)
            .map(({ voter, ...a }) => a),
          jury: actor === "Auditor" ? c.reviews : [],
          audit: c.audit,
          approvals: c.approvals,
          notice: c.notice,
          log: staff ? c.log : [],
          rulesHash: c.rulesHash,
        };
      }
      if (["create", "edit"].includes(op)) {
        role("Coordinator");
        check(
          op === "create" || c.state === "Draft",
          "Published rules are locked.",
        );
        const config = rules(x.config);
        check(config.open > now, "Voting must start in the future.");
        const matches = all.filter(
          (v) =>
            v.config.year === config.year &&
            v.config.area === config.area &&
            v.config.category === config.category &&
            (op === "create" || c.id !== v.id),
        );
        check(
          matches.every((v) => v.state === "Cancelled"),
          "This cohort already exists.",
        );
        if (op === "create") c = cycle(config, matches.length + 1);
        else {
          c.config = config;
          c.round = matches.length + 1;
        }
        log(c.id, "", digest(config));
        return { id: c.id };
      }
      if (op === "schedule") {
        role("Coordinator");
        check(p === "Draft" && now < r.open);
        declare();
        c.rulesHash = digest(r);
        c.state = "Scheduled";
        log(c.id, note(), c.rulesHash);
      } else if (op === "cancel") {
        role("Chair");
        check(
          ["Scheduled", "Draft"].includes(c.state) || (p === "Locked" && stale),
        );
        c.notice = note();
        c.state = "Cancelled";
        log(c.id, c.notice);
      } else if (op === "nominate") {
        role("Coordinator", ...voters);
        check(actor === "Coordinator" || x.channel !== "Research discovery");
        check(
          p === "Nominations" && channels.includes(x.channel),
          "Nominations are closed or invalid.",
        );
        const card = candidates.find((k) => k.id === entry);
        check(card && !target, "Choose an eligible, unsubmitted assessment.");
        declare();
        c.entries.push({
          card,
          status: "Pending",
          channel: x.channel,
          reason: note(),
        });
        log(entry, note(), card.hash);
      } else if (["shortlist", "reject"].includes(op)) {
        role("Reviewer");
        check(p === "Nominations" && target?.status === "Pending");
        declare();
        if (op === "shortlist")
          check(
            candidates.some((k) => k.id === entry),
            "Reassess this initiative first.",
          );
        target.status = op === "shortlist" ? "Shortlisted" : "Rejected";
        target.review = note();
        log(entry, note());
      } else if (op === "ticket" || op === "vote") {
        role(...voters);
        if (
          op === "vote" &&
          mine &&
          mine.request === x.token &&
          mine.choice === entry
        )
          return { reference: mine.receipt };
        check(
          p === "Voting" && !stale && slate.length,
          "Voting is unavailable. Check dates and evidence.",
        );
        check(!mine, "One ballot per voter per round.");
        declare();
        if (op === "ticket") {
          for (const [id, t] of tickets) if (t.until <= now) tickets.delete(id);
          const old = tickets.get(voter);
          check(
            !old || now - old.created >= 10000,
            "Please wait before requesting another pass.",
          );
          const ticket = {
            token: randomUUID(),
            until: Math.min(now + 300000, r.close),
            created: now,
          };
          tickets.set(voter, ticket);
          return ticket;
        }
        const ticket = tickets.get(voter);
        check(
          ticket && ticket.token === x.token && ticket.until > now,
          "Request a valid voter pass.",
        );
        check(
          target?.status === "Shortlisted",
          "Choose a shortlisted initiative.",
        );
        const receipt = randomUUID();
        const status =
          ballots.filter((b) => b.at > now - 60000).length >= 5
            ? "Held"
            : "Valid";
        db.prepare("INSERT INTO award_ballots VALUES (?,?,?,?,?,?,?)").run(
          c.id,
          voter,
          entry,
          receipt,
          x.token,
          now,
          status,
        );
        log(receipt, status, digest([voter, entry, x.token, now]));
        return { reference: receipt };
      } else if (["judge", "recuse"].includes(op)) {
        role(...jurors);
        check(
          p === "Jury & appeals" && !stale && target?.status === "Shortlisted",
        );
        check(
          !c.reviews.some((j) => j.actor === actor && j.entry === entry),
          "This decision is locked.",
        );
        const review = { actor, entry, recused: op === "recuse", note: note() };
        if (!review.recused) {
          declare();
          check(
            Array.isArray(x.points) &&
              x.points.length === 3 &&
              x.points.every((n) => integer(n, 0, 100)),
          );
          check(
            target.card.evidence.some((e) => e.refs.includes(x.ref)),
            "Cite a verified record.",
          );
          review.points = x.points;
          review.ref = x.ref;
        }
        c.reviews.push(review);
        log(entry, note(), digest(review));
      } else if (op === "appeal") {
        role(...voters);
        check(
          p === "Jury & appeals" && !c.appeals.some((a) => a.voter === voter),
          "Appeal window closed or already submitted.",
        );
        const id = randomUUID();
        c.appeals.push({ id, voter, receipt: mine?.receipt, note: note() });
        log(id);
      } else if (["resolve", "hold", "release", "exclude"].includes(op)) {
        role("Integrity");
        check(["Jury & appeals", "Audit"].includes(p) && !c.audit);
        if (op === "resolve") {
          const a = c.appeals.find((a) => a.id === x.ref);
          check(a && !a.resolution);
          a.resolution = note();
        } else {
          const ballot = ballots.find((b) => b.receipt === x.ref);
          check(
            ballot &&
              (op === "hold"
                ? ballot.status !== "Held"
                : ballot.status === "Held"),
          );
          db.prepare("UPDATE award_ballots SET status=? WHERE receipt=?").run(
            { hold: "Held", release: "Valid", exclude: "Excluded" }[op],
            x.ref,
          );
        }
        log(x.ref, note());
      } else if (op === "audit") {
        role("Auditor");
        check(
          p === "Audit" &&
            !stale &&
            !c.audit &&
            !result.issue &&
            c.appeals.every((a) => a.resolution),
          "Resolve evidence, appeals and quorum first.",
        );
        declare();
        check(
          c.rulesHash === digest(r) &&
            c.log.every(
              ({ hash, ...event }, i) =>
                event.previous === (c.log[i - 1]?.hash ?? "") &&
                digest(event) === hash,
            ),
          "Audit trail mismatch.",
        );
        check(
          c.log.filter((e) => e.op === "vote").length === ballots.length,
          "Ballot count mismatch.",
        );
        for (const b of ballots) {
          const events = c.log.filter((e) => e.subject === b.receipt);
          const latest = events.at(-1);
          check(
            events[0]?.detail ===
              digest([b.voter, b.choice, b.request, b.at]) &&
              (latest.op === "vote"
                ? latest.reason
                : { hold: "Held", release: "Valid", exclude: "Excluded" }[
                    latest.op
                  ]) === b.status,
            "Ballot integrity mismatch.",
          );
        }
        check(
          c.reviews.every((j) => c.log.some((e) => e.detail === digest(j))),
          "Jury integrity mismatch.",
        );
        c.audit = seal(c.log.at(-1).hash);
        log(c.id, note(), c.audit);
      } else if (op === "approve") {
        role("Chair", "Trustee");
        check(
          p === "Audit" && c.audit && !stale && !c.approvals.includes(actor),
        );
        declare();
        check(
          result.ties.includes(entry) && (!c.selected || c.selected === entry),
          "Confirm the same eligible winner.",
        );
        c.selected = entry;
        c.approvals.push(actor);
        if (c.approvals.length === 2) {
          c.final = { ...result, winner: entry };
          c.state = "Locked";
        }
        log(entry, note());
      } else if (op === "publish") {
        role("Coordinator");
        check(
          p === "Locked" && now >= r.ceremony && !stale,
          "Check ceremony time, approvals and evidence.",
        );
        const winner = slate.find((e) => e.card.id === c.selected);
        c.citation = {
          reference: "ADII-" + r.year + "-" + randomUUID(),
          issuer: "Agenda 2063 Monitor · local simulation",
          recipient: winner.card.name,
          initiative: winner.card.title,
          evidence: winner.card.hash,
          justification: note(),
          at: now,
          audit: c.audit,
        };
        c.state = "Published";
        log(c.selected, note());
      } else if (op === "revoke") {
        role("Chair");
        check(p === "Published");
        c.notice = note();
        c.state = "Revoked";
        log(c.selected, c.notice);
      } else check(false);
      return { id: c.id };
    });
  }
  return { command };
}
