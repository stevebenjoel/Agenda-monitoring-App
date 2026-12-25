import { enabled } from "./economy.mjs";
import { studies, validateStudy } from "./studies.mjs";
import { randomUUID } from "node:crypto";
import { briefData, checkSpec } from "../research/briefing.mjs";
import {
  controls,
  reserve,
  completion,
  settle,
  key,
  iso,
} from "./spending.mjs";
import { check } from "../research/assessment.mjs";
import { validId } from "./config.mjs";
const never = "9999-12-31T23:59:59.999Z";
export async function available(t, now = Date.now()) {
  const cfg = await controls(t);
  if (!cfg.paid || cfg.paused) return false;
  return (await t.list("workers", {}, 10, "seen")).some(
    (w) =>
      ["Processing", "Idle"].includes(w.status) &&
      Date.parse(w.seen) > now - 90000 &&
      JSON.parse(w.limits).policy,
  );
}
export async function enqueueQuestion(t, actor, x, now = Date.now()) {
  check(actor.verified && x.consent === true);
  let spec;
  try {
    spec = x.spec?.code ? validateStudy(x.spec) : checkSpec(x.spec);
  } catch {
    check(false, "Invalid indicator request.");
  }
  check(
    (spec.code ? await studies(t, spec) : briefData(spec).rows).some(
      (r) => r.level !== null,
    ),
    "No observations.",
  );
  if (spec.code && x.spec.interpretation !== undefined) {
    check(
      Number.isInteger(x.spec.interpretation) &&
        x.spec.interpretation >= 0 &&
        x.spec.interpretation < 6,
    );
    spec.interpretation = x.spec.interpretation;
  }
  check(await available(t, now), "Model assistance unavailable.");
  check(
    !(await t
      .list(
        "questions",
        { actor: actor.account, state: ["Queued", "Running"] },
        1,
      )
      .then((rows) => rows.length)),
    "A request is already pending.",
  );
  const id = randomUUID();
  await t.add("events", key("ask", actor.account, Math.floor(now / 10000)), {
    actor: actor.account,
    action: "Requested research highlights",
    subject: id,
  });
  await t.add("questions", id, {
    actor: actor.account,
    spec: JSON.stringify(spec),
    claims: "[]",
    state: "Queued",
    wake: iso(now),
    deadline: iso(now + 120000),
    lease: "-",
  });
  return { id };
}
export async function answer(t, actor, id) {
  check(actor.verified && validId(id));
  const q = await t.get("questions", id);
  check(q && q.actor === actor.account);
  return { state: q.state, claims: JSON.parse(q.claims) };
}
export async function questionTick(db, settings, send, clock) {
  const now = clock();
  const [due] = await db.due("questions", "wake", iso(now), 1);
  if (!due) return;
  const id = due.$id,
    lease = randomUUID();
  const task = await db.transaction(async (t) => {
    const q = await t.get("questions", id);
    if (
      !q ||
      !["Queued", "Running"].includes(q.state) ||
      q.wake > iso(now) ||
      (await controls(t)).paused
    )
      return;
    const profile = await t.get("profiles", q.actor);
    const dispatch =
      q.state === "Queued" &&
      profile &&
      !profile.disabled &&
      q.deadline > iso(now) &&
      (await reserve(t, q, now, settings?.policy, undefined, {
        module: "questions",
      })) === "Reserved";
    await t.add("events", key("question", id, q.state), {
      actor: "worker",
      action: dispatch ? "Highlight selection" : "Local answer retained",
      subject: id,
    });
    await t.patch("questions", id, {
      lease: dispatch ? lease : "-",
      wake: dispatch ? iso(now + 90000) : never,
      state: dispatch ? "Running" : "Fallback",
    });
    return dispatch ? q : null;
  });
  if (!task) return;
  let meter,
    claims = [];
  try {
    const cfg = await controls(db),
      q = await db.get("questions", id),
      p = await db.get("profiles", task.actor);
    if (
      !cfg.paid ||
      !(await enabled(db, "questions")) ||
      cfg.paused ||
      !p ||
      p.disabled ||
      q.lease !== lease ||
      q.wake <= iso(clock()) ||
      q.deadline <= iso(clock())
    ) {
      meter = { input: 0, output: 0, cost: 0 };
    } else {
      const spec = JSON.parse(task.spec);
      let resolved;
      try {
        resolved = spec.code ? await studies(db, spec) : briefData(spec).rows;
      } catch {
        meter = { input: 0, output: 0, cost: 0 };
        throw Error("Unavailable evidence");
      }
      const rows = resolved.filter((r) => r.level !== null);
      if (!rows.length) throw Error("No evidence");
      const result = await completion(
        [
          {
            role: "system",
            content:
              (spec.interpretation === undefined
                ? ""
                : "Focus on " +
                  [
                    "citizen understanding",
                    "historical research",
                    "policy baselines",
                    "country comparisons",
                    "follow-up priorities",
                    "an executive overview",
                  ][spec.interpretation] +
                  ". ") +
              "Choose up to three informative highlights. Prioritize comparable changes and coverage. Return JSON only: {highlights:[{row:zero-based integer,kind:level or change}]}. Never choose a null value.",
          },
          {
            role: "user",
            content: JSON.stringify(
              rows.map(
                ({ place, code, level, change, count, total, unit, name }) => [
                  place,
                  code,
                  level,
                  change,
                  count,
                  total,
                  ...(spec.code ? [name, unit, spec.base, spec.year] : []),
                ],
              ),
            ),
          },
        ],
        { ...settings, json: true },
        send,
      );
      meter = result.meter;
      const picks = JSON.parse(result.content).highlights;
      check(
        !meter.over &&
          Array.isArray(picks) &&
          picks.length > 0 &&
          picks.length <= 3,
      );
      const selected = picks.map(({ row, kind }) => {
        check(
          Number.isInteger(row) &&
            rows[row] &&
            ["level", "change"].includes(kind) &&
            rows[row][kind] !== null,
        );
        return rows[row].id + ":" + kind;
      });
      check(new Set(selected).size === selected.length);
      claims = selected;
    }
  } catch {
    /* Keep the complete local answer. Unconfirmed usage remains reserved. */
  }
  await db.transaction(async (t) => {
    if (meter) await settle(t, id, meter, "worker", false, !!claims?.length);
    const q = await t.get("questions", id);
    if (q.lease !== lease || q.wake <= iso(clock())) return;
    if (q.deadline <= iso(clock())) claims = [];
    await t.patch("questions", id, {
      lease: "-",
      wake: never,
      state: claims.length ? "Ready" : "Fallback",
      claims: JSON.stringify(claims),
    });
  });
}
