import { randomUUID } from "node:crypto";
import {
  check,
  text,
  criteria,
  reading,
  digest,
  rubric,
  evaluate,
} from "./assessment.mjs";
import {
  design,
  assist,
  answers,
  audiences,
  languages,
} from "./questionnaire.mjs";
import { topics } from "./catalog.mjs";
import { framework } from "./framework.mjs";
const types = [
  "Observation",
  "Feedback",
  "Right of reply",
  "Correction",
  "Appeal",
];
const sectors = topics.map((t) => t[0]);
const desks = {
  Citizen: ["submit", "appeal", "respond", "withdraw"],
  Analyst: ["document", "method", "generate", "edit"],
  Verifier: ["accept", "reject", "verify", "revoke"],
  Panel: ["freeze", "approve", "issue", "close"],
};
const reviewOps = {
  accept: "Accepted lead",
  reject: "Rejected",
  verify: "Verified",
  revoke: "Revoked",
  withdraw: "Withdrawn",
  appeal: "Appealed",
};
function event(record, desk, at, status, note) {
  record.status = status;
  record.history.push({ desk, at, status, note: text(note, 5, 400) });
}
function context(s, graph, input) {
  const org = graph.institutions.find((o) => o.id === input.org);
  const project = graph.projects.find((p) => p.id === input.project);
  check(
    org && project && org.projects.includes(project.id),
    "Select an active institution and project.",
  );
  const period = input.period;
  check(Number.isInteger(period) && period >= 2015 && period <= 2100);
  const rule = s.rules.findLast(
    (r) =>
      r.status === "Frozen" &&
      (r.scope === project.topic || r.scope === "All sectors"),
  );
  const sourceEdges = graph.edges.filter(
    (e) => e.to === project.id && e.from === org.id,
  );
  const missionIds = graph.edges
    .filter((e) => e.to === project.id && e.relation === "Researches topic of")
    .map((e) => e.from);
  const goals = graph.edges
    .filter((e) => missionIds.includes(e.from) && e.relation === "Maps to")
    .map((e) => ({
      goal: graph.nodes.find((n) => n.id === e.to)?.label,
      state: e.state,
      edition: e.hash,
    }));
  const graphHash = digest({ org, project, sourceEdges, goals });
  return {
    ...evaluate(rule, org, project, period, s.items, graphHash),
    goals,
    sourceEdges,
    framework: framework.version,
  };
}
function attachment(raw) {
  if (!raw) return null;
  check(
    typeof raw === "string" &&
      Buffer.byteLength(raw, "utf8") <= 8192 &&
      !/[<>\uFFFD]/.test(raw),
    "Only plain UTF-8 text up to 8 KiB is accepted.",
  );
  const content = text(raw, 3, 8192);
  return { content, hash: digest(content) };
}
function record(s, input, card, desk, now, form) {
  const type = form
    ? "Questionnaire"
    : input.op === "document"
      ? "Document"
      : input.type;
  check(form || input.op === "document" || types.includes(type));
  check(input.consent === true, "Consent is required.");
  const date = form ? new Date(now).toISOString().slice(0, 10) : input.date;
  check(
    typeof date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date) &&
      Date.parse(date) <= now,
    "Use a valid date no later than today.",
  );
  const period = form ? card.period : Number(date.slice(0, 4));
  check(period === card.period, "Use a date in the selected assessment year.");
  const content = {
    org: card.org,
    project: card.project,
    period,
    type,
    date,
    description: form
      ? "Questionnaire response"
      : text(input.description, 10, 1000),
    attachment: attachment(input.attachment),
    measure: type === "Document" ? reading(input) : null,
    form: form?.id ?? null,
    answers: form ? answers(form, input.answers) : null,
  };
  const hash = digest(content);
  check(
    !s.items.some((i) => i.hash === hash),
    "This submission is already recorded.",
  );
  check(
    s.items.filter((i) => i.created > now - 60000 && i.desk === desk).length <
      15,
    "Please wait before submitting again.",
  );
  const item = {
    ...content,
    hash,
    id: randomUUID(),
    created: now,
    desk,
    anonymous: input.anonymous !== false,
    consent: true,
    status: "Pending",
    history: [],
  };
  s.items.push(item);
  return item;
}
export function participationService({
  db,
  tx,
  clock,
  intelligence,
  model,
  send,
  quota,
}) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS impact (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)",
  );
  const read = () =>
    JSON.parse(
      db.prepare("SELECT body FROM impact WHERE id=1").get()?.body ?? "null",
    ) ?? { rules: [], items: [], forms: [], cards: [] };
  const save = (s) =>
    db
      .prepare("INSERT OR REPLACE INTO impact VALUES(1,?)")
      .run(JSON.stringify(s));
  function view(input) {
    const s = read(),
      graph = intelligence.view();
    const card = context(s, graph, input);
    const same = (x) =>
      x.org === card.org &&
      x.project === card.project &&
      x.period === card.period;
    const cards = s.cards.filter(same).map((c) => {
      let stale = true;
      try {
        stale = context(s, graph, c).hash !== c.hash;
      } catch {}
      return { ...c, stale };
    });
    return {
      items: s.items.filter(same),
      forms: s.forms.filter(same),
      rules: s.rules.filter(
        (r) => r.scope === card.topic || r.scope === "All sectors",
      ),
      cards,
      card,
      criteria,
      sectors,
      types,
      audiences,
      languages,
      now: clock(),
    };
  }
  async function command(input) {
    const { op, desk, id, note } = input;
    if (op === "view") return view(input);
    check(
      Object.hasOwn(desks, desk) && desks[desk].includes(op),
      "Use the appropriate local test desk.",
    );
    if (op === "generate") {
      const card = context(read(), intelligence.view(), input);
      let draft = design(card, input.audience, input.lang);
      if (input.ai === true) {
        tx(() => {
          const day = new Date(clock()).toISOString().slice(0, 10);
          check(
            model && quota(day) < 10 && draft.fields.some((f) => f.key < 6),
            "Model unavailable, quota exhausted or no evidence gaps.",
          );
          db.prepare("INSERT INTO editor_calls VALUES(?,?)").run(
            randomUUID(),
            day,
          );
        });
        draft = await assist(draft, model, send).catch(() => ({
          ...draft,
          mode: "Fallback",
        }));
      }
      return tx(() => {
        const s = read();
        check(
          card.hash === context(s, intelligence.view(), input).hash,
          "Evidence changed. Regenerate the draft.",
        );
        const f = {
          ...draft,
          id: randomUUID(),
          org: card.org,
          project: card.project,
          period: card.period,
          contextHash: card.hash,
          version: s.forms.length + 1,
          status: "Draft",
          created: clock(),
          history: [],
        };
        s.forms.push(f);
        save(s);
        return f.id;
      });
    }
    return tx(() => {
      const s = read(),
        now = clock();
      let result = id;
      if (op === "method") {
        const rule = {
          ...rubric(input, s.rules.length + 1, sectors),
          id: randomUUID(),
          created: now,
          status: "Draft",
          history: [],
        };
        s.rules.push(rule);
        result = rule.id;
      } else if (op === "freeze") {
        const r = s.rules.find((x) => x.id === id);
        check(r?.status === "Draft");
        event(r, desk, now, "Frozen", note);
      } else if (op === "submit" || op === "document") {
        const card = context(s, intelligence.view(), input);
        result = record(s, input, card, desk, now).id;
      } else if (Object.hasOwn(reviewOps, op)) {
        const i = s.items.find((x) => x.id === id);
        check(i, "Unknown submission.");
        if (op === "verify") {
          check(
            i.type === "Document" &&
              i.desk !== desk &&
              i.status === "Pending" &&
              input.independent === true,
            "Independent documentary verification required.",
          );
        } else if (op === "revoke")
          check(i.status === "Verified" || i.status === "Accepted lead");
        else if (op === "appeal")
          check(i.status === "Rejected" && i.desk === "Citizen");
        else if (op === "withdraw")
          check(i.desk === "Citizen" && i.status !== "Withdrawn");
        else
          check(
            ["Pending", "Appealed"].includes(i.status) &&
              (op === "reject" || i.type !== "Document"),
          );
        event(i, desk, now, reviewOps[op], note);
      } else if (op === "issue") {
        const card = context(s, intelligence.view(), input);
        check(
          card.hash === input.hash &&
            card.score !== null &&
            input.independent === true,
          "The assessment needs current, sufficient evidence and a conflict declaration.",
        );
        check(
          !s.cards.some((c) => c.hash === card.hash),
          "This calculation is already saved.",
        );
        const c = {
          ...card,
          id: randomUUID(),
          created: now,
          desk,
          limitations: text(note, 10, 400),
        };
        s.cards.push(c);
        result = c.id;
      } else {
        const form = s.forms.find((f) => f.id === id);
        check(form, "Unknown form.");
        if (op === "edit") {
          check(
            form.status === "Draft" &&
              Array.isArray(input.questions) &&
              input.questions.length === form.fields.length,
          );
          const fields = form.fields.map((f, i) => ({
            ...f,
            question: text(input.questions[i], 5, 250),
          }));
          const next = {
            ...form,
            id: randomUUID(),
            version: s.forms.length + 1,
            fields,
            created: now,
            history: [],
            mode: "Edited",
          };
          event(form, desk, now, "Superseded", "Updated question wording");
          s.forms.push(next);
          result = next.id;
        } else if (op === "approve") {
          check(form.status === "Draft");
          check(
            context(s, intelligence.view(), form).hash === form.contextHash,
            "The evidence or methodology changed. Generate a fresh questionnaire.",
          );
          event(form, desk, now, "Open", note);
          form.expires = now + 7 * 86400000;
        } else if (op === "close") {
          check(["Draft", "Open"].includes(form.status));
          event(form, desk, now, "Closed", note);
        } else {
          check(
            form.status === "Open" && form.expires > now,
            "This questionnaire is closed or expired.",
          );
          const card = context(s, intelligence.view(), form);
          result = record(s, input, card, desk, now, form).id;
          event(
            form,
            "System",
            now,
            "Answered",
            "Single-use response received",
          );
        }
      }
      save(s);
      return result;
    });
  }
  function awardCards(period) {
    const s = read(),
      graph = intelligence.view();
    return s.cards
      .filter((c) => c.period === period)
      .flatMap((c) => {
        const org = graph.institutions.find((o) => o.id === c.org);
        if (
          !org ||
          !org.projects.includes(c.project) ||
          context(s, graph, c).hash !== c.hash
        )
          return [];
        return [
          {
            id: c.id,
            name: c.name,
            title: c.title,
            type: org.type,
            country: org.country,
            topic: c.topic,
            score: c.score,
            hash: c.hash,
            methodology: c.rule.version,
            limitations: c.limitations,
            evidence: c.rows
              .filter((r) => r.applicable)
              .map((r) => ({
                criterion: criteria[r.index].title,
                value: r.value,
                refs: r.citations.map((v) => v.id),
              })),
          },
        ];
      });
  }
  return { command, awardCards };
}
