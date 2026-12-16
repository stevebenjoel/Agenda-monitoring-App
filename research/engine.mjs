import { DatabaseSync } from "node:sqlite";
import { participationService } from "./participation.mjs";
import { awardService } from "./awards.mjs";
import { portalService } from "./portal.mjs";
import { editorialService } from "./editorial.mjs";
import { discoveryService } from "./discovery.mjs";
import { createHash, randomUUID } from "node:crypto";
import { retrieve, topics } from "./catalog.mjs";
import { plan, roles, validate } from "./plan.mjs";
import { generate, analyze } from "./model.mjs";
import { mapObjective } from "./framework.mjs";
import { brief } from "./brief.mjs";
import { readContext } from "./connectors.mjs";

const digest = (s) => createHash("sha256").update(s).digest("hex");
function log(m, text, now) {
  m.events.push({ text, at: now });
}
export function extract(doc, m) {
  const [topic, region, year, stage, unit, value, origin, ...extra] =
    doc.passage.split(" | ");
  if (
    extra.length ||
    origin !== doc.origin ||
    topic !== m.topic ||
    region !== m.region ||
    year !== String(m.year) ||
    stage !== doc.stage ||
    unit !== topics.find((t) => t[0] === topic)?.[3] ||
    !/^\d{1,9}$/.test(value)
  )
    throw Error("Invalid evidence");
  return { ...doc, hash: digest(doc.passage), unit, value: Number(value) };
}
export function check(records) {
  const seen = new Set(),
    hashes = new Set(),
    values = new Set();
  for (const r of records) {
    if (r.stage !== "Operational" || seen.has(r.origin) || hashes.has(r.hash))
      continue;
    seen.add(r.origin);
    hashes.add(r.hash);
    values.add(r.value);
  }
  return values.size > 1
    ? "Disputed"
    : seen.size >= 2
      ? "Corroborated"
      : seen.size
        ? "Single origin"
        : "Insufficient";
}
function step(m, now, fetchRecord) {
  validate(m);
  if (now >= m.deadline) {
    m.status = "Expired";
    log(m, m.status, now);
    return;
  }
  m.status = "Running";
  const t = m.tasks.find(
    (t) =>
      t.state !== "Done" &&
      t.deps.every((d) => m.tasks.find((x) => x.id === d)?.state === "Done"),
  );
  if (!t) throw Error("Unresolved dependency");
  if (t.retryAt > now) return;
  if (t.id === "verify") {
    m.verdict = check(m.records);
    if (m.verdict !== "Corroborated") {
      m.history.push(
        structuredClone({ tasks: m.tasks, questions: m.questions }),
      );
      m.questions.push(
        "Can an independent audit resolve the " +
          m.verdict.toLowerCase() +
          " result for " +
          (m.topic ?? m.objective) +
          "?",
      );
      m.tasks.splice(-1, 0, {
        id: "audit",
        q: 5,
        deps: ["verify"],
        role: roles.audit,
        state: "Waiting",
        attempts: 0,
      });
      m.tasks.at(-1).deps = ["audit"];
      validate(m);
    }
    log(m, "Evidence checked · " + m.verdict, now);
  } else if (t.id === "report") {
    m.verdict = check(m.records);
    m.status = {
      Disputed: "Review required",
      Corroborated: "Review required",
      "Single origin": "Partial",
      Insufficient: "Inconclusive",
    }[m.verdict];
    const data = m.records.filter((r) => r.stage === "Operational");
    m.findings = data.map((r) => ({
      claim: r.value + " " + r.unit,
      source: r.id,
      locator: r.locator,
    }));
    m.limit = m.topic
      ? "Synthetic records only. Announcements excluded. No causal inference."
      : "No supported topic matched. Clarify the objective or expand the authorized catalog.";
    m.recheck = now + 30 * 86400000;
    m.brief = brief(m);
    log(m, "Report prepared · " + m.status, now);
  } else {
    if (m.used >= m.cap) {
      m.status = "Budget exhausted";
      log(m, m.status, now);
      return;
    }
    m.used++;
    t.attempts++;
    try {
      const doc = fetchRecord(t.id, m.topic, m.region, m.year);
      if (doc) {
        const r = extract(doc, m);
        r.duplicate = m.records.some(
          (x) => x.hash === r.hash || x.origin === r.origin,
        );
        m.records.push(r);
        log(
          m,
          r.title + (r.duplicate ? " · repeat origin" : " · evidence captured"),
          now,
        );
      } else log(m, t.role + " · no match", now);
    } catch {
      t.state = t.attempts >= 3 ? "Failed" : "Retry";
      if (t.state === "Failed") m.status = "Failed";
      t.retryAt =
        now + 1000 * 2 ** t.attempts + Math.floor(Math.random() * 500);
      log(m, t.role + " · " + t.state, now);
      return;
    }
  }
  t.state = "Done";
}
export function openStore(
  path,
  {
    clock = Date.now,
    fetchRecord = retrieve,
    model,
    send,
    providers = [],
    sourceSend,
    feed = () => [],
  } = {},
) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
  CREATE TABLE IF NOT EXISTS missions(id TEXT PRIMARY KEY, trigger TEXT UNIQUE, body TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);`);
  function tx(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  const all = () =>
    db
      .prepare("SELECT body FROM missions ORDER BY rowid DESC")
      .all()
      .map((r) => {
        const m = JSON.parse(r.body);
        m.alignment ??= mapObjective(m.objective, m.year);
        if (m.findings) m.brief ??= brief(m);
        return m;
      });
  const save = (m) =>
    db
      .prepare("UPDATE missions SET body=? WHERE id=?")
      .run(JSON.stringify(m), m.id);
  function create(input, trigger = null) {
    const now = clock();
    const m = {
      ...plan(input),
      id: randomUUID(),
      trigger,
      created: now,
      deadline: now + 86400000,
      used: 0,
      status: "Queued",
      records: [],
      events: [],
      history: [],
      method: "local-v2",
    };
    validate(m);
    log(m, trigger ? "Monitoring mission created" : "Mission launched", now);
    db.prepare("INSERT INTO missions VALUES(?,?,?)").run(
      m.id,
      trigger,
      JSON.stringify(m),
    );
    return m;
  }
  function quota(list, day) {
    return (
      editorial.calls(day) +
      list
        .flatMap((x) => [x.inference, x.analysis])
        .filter((x) => x?.day === day && x.state !== "Denied").length
    );
  }
  async function research(id) {
    const request = tx(() => {
      const list = all(),
        m = list.find((x) => x.id === id),
        now = clock(),
        day = new Date(now).toISOString().slice(0, 10);
      if (
        !model ||
        !m?.brief ||
        m.analysis ||
        m.status === "Reviewed" ||
        now >= m.deadline ||
        quota(list, day) >= 10
      )
        throw Error("Review unavailable");
      m.analysis = { model, day, at: now, state: "Reserved" };
      log(m, "Research review reserved", now);
      save(m);
      return m;
    });
    const result = await analyze(request, model, send).catch(() => null);
    tx(() => {
      const m = all().find((x) => x.id === id);
      if (m.analysis.state !== "Reserved") return;
      if (result && m.status !== "Reviewed" && clock() < m.deadline) {
        Object.assign(m.brief, result);
        m.analysis.state = "Applied";
      } else m.analysis.state = "Fallback";
      log(m, "Research review · " + m.analysis.state, clock());
      save(m);
    });
  }
  const intelligence = discoveryService(db, clock, tx, all, create, feed);
  const editorial = editorialService({
    db,
    tx,
    clock,
    model,
    send,
    quota: (day) => quota(all(), day),
  });
  async function tick() {
    editorial.schedule();
    if (db.prepare("SELECT 1 FROM settings WHERE key='seed'").get())
      intelligence.scan();
    const request = tx(() => {
      const list = all(),
        now = clock();
      for (const x of list) {
        if (x.analysis?.state === "Reserved" && now - x.analysis.at >= 25000) {
          x.analysis.state = "Expired";
          log(x, "Review timed out", now);
          save(x);
        }
      }
      const due = list.find((m) => m.recheck <= now && !m.successor);
      if (due) {
        const next = create(due, "recheck:" + due.id);
        due.successor = next.id;
        save(due);
        return;
      }
      const m = list
        .reverse()
        .find(
          (m) =>
            ["Queued", "Running"].includes(m.status) &&
            !m.tasks.some((t) => t.state === "Retry" && t.retryAt > now),
        );
      if (m?.inference?.state === "Reserved") {
        if (now - m.inference.at < 25000) return;
        m.inference.state = "Expired";
        log(m, "Model timeout · using local plan", now);
      }
      if (model && m && !m.used && !m.inference && now < m.deadline) {
        const today = new Date(now).toISOString().slice(0, 10);
        const count = quota(list, today);
        m.inference = {
          day: today,
          at: now,
          state: count >= 10 ? "Denied" : "Reserved",
          model,
        };
        log(m, "Local model · " + m.inference.state, now);
        save(m);
        return count >= 10 ? null : m;
      }
      if (m) {
        if (m.context?.state === "Reserved") {
          if (now - m.context.at < 27000) return;
          m.context.state = "Expired";
        }
        if (
          m.context?.state === "Pending" &&
          m.tasks.find((t) => t.state !== "Done")?.id === "report" &&
          now < m.deadline
        ) {
          if (!providers.includes(m.context.provider))
            m.context.state = "Disabled";
          else if (m.used >= m.cap) m.context.state = "Budget exhausted";
          else {
            m.used++;
            m.context.state = "Reserved";
            m.context.at = now;
            save(m);
            return { contextRequest: m };
          }
        }
        step(m, now, fetchRecord);
        save(m);
      }
    });
    if (!request) return;
    if (request.contextRequest) {
      const result = await readContext(
        request.contextRequest,
        sourceSend,
      ).catch(() => null);
      tx(() => {
        const m = all().find((x) => x.id === request.contextRequest.id);
        if (m.context.state !== "Reserved") return;
        if (result && m.status === "Running" && clock() < m.deadline)
          m.context = result;
        else m.context.state = "Unavailable";
        log(m, "National context · " + m.context.state, clock());
        save(m);
      });
      return;
    }
    const output = await generate(request, model, send).catch(() => null);
    tx(() => {
      const m = all().find((x) => x.id === request.id);
      if (m.inference.state !== "Reserved") return;
      if (output && m.status === "Queued" && clock() < m.deadline) {
        m.history.push({ tasks: m.tasks, questions: m.questions });
        m.questions = output.questions;
        m.inference.state = "Applied";
        m.inference.tokens = output.tokens;
        validate(m);
      } else m.inference.state = "Fallback";
      log(m, "Local model · " + m.inference.state, clock());
      save(m);
    });
  }
  function discover() {
    editorial.schedule();
    tx(() => {
      if (db.prepare("SELECT 1 FROM settings WHERE key=?").get("seed")) return;
      db.exec("INSERT INTO settings VALUES('seed','v1')");
      for (const [objective, region] of [...topics].reverse()) {
        const m = create(
          { objective, region, year: 2026, depth: "Rapid", cap: 20 },
          "catalog:" + objective,
        );
        while (
          !model &&
          ["Queued", "Running"].includes(m.status) &&
          !m.tasks.some((t) => t.state === "Retry")
        )
          step(m, clock(), fetchRecord);
        save(m);
      }
    });
    intelligence.scan();
  }
  function action(id, op, reason, goal) {
    tx(() => {
      const m = all().find((m) => m.id === id);
      if (!m) throw Error("Unknown mission");
      const transitions = {
        pause: [["Running", "Queued"], "Paused"],
        resume: [["Paused"], "Queued"],
        cancel: [["Running", "Queued", "Paused"], "Cancelled"],
        review: [["Review required", "Partial", "Inconclusive"], "Reviewed"],
      };
      if (
        !Object.hasOwn(transitions, op) ||
        !transitions[op][0].includes(m.status)
      )
        throw Error("Invalid transition");
      if (op === "review") {
        if (
          typeof reason !== "string" ||
          reason.trim().length < 5 ||
          reason.length > 400
        )
          throw Error("Review note required");
        m.reason = reason.trim();
        if (goal !== undefined && goal !== null) {
          if (goal !== 0 && !m.alignment.links.some((l) => l.goal === goal))
            throw Error("Unknown mapping");
          m.alignment.decision = { goal, at: clock() };
          log(
            m,
            goal
              ? "Operator selected goal " + goal
              : "Operator rejected mapping",
            clock(),
          );
        }
      }
      m.status = transitions[op][1];
      log(m, m.status, clock());
      save(m);
    });
  }
  const participation = participationService({
    db,
    tx,
    clock,
    intelligence,
    model,
    send,
    quota: (day) => quota(all(), day),
  });
  return {
    participation,
    portal: portalService({db,tx}),
    awards: awardService({ db, tx, clock, cards: participation.awardCards }),
    editorial,
    intelligence,
    research,
    capabilities: () => ({
      model: Boolean(model),
      providers,
      remaining: Math.max(
        0,
        10 - quota(all(), new Date(clock()).toISOString().slice(0, 10)),
      ),
    }),
    all,
    tick,
    discover,
    action,
    create: (i) => tx(() => create(i)),
    close: () => db.close(),
  };
}
