import { enabled } from "./economy.mjs";
import { randomUUID } from "node:crypto";
import { digest } from "../research/assessment.mjs";
import { rewrite, languages } from "../research/questionnaire.mjs";
import {
  completion,
  controls,
  iso,
  key,
  reserve,
  settle,
} from "./spending.mjs";
import { live, never } from "./impact.mjs";
export async function surveyTick(db, settings, send, clock) {
  const at = clock();
  const [due] = await db.due("surveys", "wake", iso(at), 1);
  if (!due) return;
  const id = due.$id,
    lease = randomUUID();
  async function eligible(t, s) {
    const p = await t.get("profiles", s.actor);
    return (
      p &&
      !p.disabled &&
      ["Researcher", "Administrator"].includes(p.role) &&
      s.expires > iso(clock()) &&
      (await live(t, await t.get("cycles", s.cycle)))
    );
  }
  const task = await db.transaction(async (t) => {
    const s = await t.get("surveys", id);
    if (
      !s ||
      !["Queued", "Running"].includes(s.state) ||
      s.wake > iso(at) ||
      (await controls(t)).paused
    )
      return;
    const form = JSON.parse(s.body);
    const valid = digest(form) === s.digest && (await eligible(t, s));
    const reason = !valid
      ? "Blocked"
      : s.state === "Running"
        ? "Interrupted · check ledger"
        : await reserve(t, s, at, settings?.policy, undefined, {
            module: "surveys",
          });
    const dispatch = reason === "Reserved";
    await t.add("events", key("survey", id, s.state), {
      actor: "worker",
      subject: id,
      action: "Survey " + reason,
    });
    await t.patch("surveys", id, {
      state: dispatch ? "Running" : valid ? "Draft" : "Closed",
      lease: dispatch ? lease : "-",
      wake: dispatch ? iso(at + 90000) : never,
      reason,
    });
    if (dispatch) return { form, s };
  });
  if (!task) return;
  let form = task.form,
    reason = "Unknown usage · reservation retained",
    meter;
  try {
    const cfg = await controls(db);
    if (
      !cfg.paid ||
      !(await enabled(db, "surveys")) ||
      cfg.paused ||
      !(await eligible(db, task.s)) ||
      (await db.get("surveys", id)).lease !== lease ||
      clock() >= at + 90000
    ) {
      meter = { input: 0, output: 0, cost: 0 };
      reason = "Stopped before dispatch";
    } else {
      const res = await completion(
        [
          {
            role: "system",
            content:
              "Write one short neutral survey question per supplied gap, in order, in the requested language. Return JSON with only a questions array. Keep counts aggregate. No personal or contact information, locations, figures or claims. End each with a question mark.",
          },
          {
            role: "user",
            content: JSON.stringify({
              language: languages[form.lang],
              audience: form.audience,
              gaps: form.fields.filter((f) => f.key < 6).map((f) => f.question),
            }),
          },
        ],
        settings,
        send,
      );
      meter = res.meter;
      reason = "Model output rejected";
      if (!meter.over) {
        const draft = rewrite(form, JSON.parse(res.content));
        form = { ...draft, mode: "Hosted AI" };
        reason = "Generated";
      }
    }
  } catch {}
  await db.transaction(async (t) => {
    if (meter)
      await settle(t, id, meter, "worker", false, form?.mode === "Hosted AI");
    const s = await t.get("surveys", id);
    if (s.lease !== lease || s.state !== "Running" || s.wake <= iso(clock()))
      return;
    const state = (await eligible(t, s)) ? "Draft" : "Closed";
    await t.patch("surveys", id, {
      state,
      body: JSON.stringify(form),
      digest: digest(form),
      reason,
      wake: never,
      lease: "-",
    });
    await t.add("events", key("survey", id, "finished"), {
      actor: "worker",
      subject: id,
      action: "Survey " + reason,
    });
  });
}
