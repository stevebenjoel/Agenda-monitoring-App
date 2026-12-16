import { randomUUID } from "node:crypto";
import {
  briefData,
  renderBrief,
  interpret,
  unavailable,
  languages,
} from "./briefing.mjs";
import { framework } from "./framework.mjs";
function requireValid(ok) {
  if (!ok) throw Error("Invalid editorial request");
}
const frameworkText = [
  "Agenda 2063 is the African Union’s development framework. It has seven aspirations and twenty goals. The second ten-year plan sets out seven Moonshots for 2024–2033.",
  "L’Agenda 2063 est le cadre de développement de l’Union africaine. Il comprend sept aspirations et vingt objectifs. Le deuxième plan décennal définit sept ambitions pour 2024–2033.",
  "A Agenda 2063 é o quadro de desenvolvimento da União Africana. Tem sete aspirações e vinte objetivos. O segundo plano decenal define sete ambições para 2024–2033.",
  "Ajenda 2063 ni mfumo wa maendeleo wa Umoja wa Afrika. Ina matarajio saba na malengo ishirini. Mpango wa pili wa miaka kumi una malengo makuu saba kwa 2024–2033.",
  "أجندة 2063 هي إطار الاتحاد الأفريقي للتنمية. تشمل سبعة تطلعات وعشرين هدفاً. تحدد الخطة العشرية الثانية سبعة طموحات كبرى للفترة 2024–2033.",
];
function frameworkAnswer(q, lang) {
  const asksThemes = /(aspirations?|aspirações|matarajio|تطلعات)/i.test(q);
  if (
    asksThemes &&
    q.length < 100 &&
    !/(ignore|publish|private|system|\b(?!2063)\d{4})/i.test(q)
  ) {
    const intro = [
      "Inclusive prosperity · Continental integration · Governance, rights and justice · Peace and security · Culture and heritage · People-led development · Global influence and partnership",
      "Prospérité inclusive · Intégration continentale · Gouvernance, droits et justice · Paix et sécurité · Culture et patrimoine · Développement porté par les populations · Influence et partenariats internationaux",
      "Prosperidade inclusiva · Integração continental · Governação, direitos e justiça · Paz e segurança · Cultura e património · Desenvolvimento liderado pelas pessoas · Influência e parceria global",
      "Ustawi jumuishi · Ushirikiano wa bara · Utawala, haki za binadamu na usawa · Amani na usalama · Utamaduni na urithi · Maendeleo yanayoongozwa na wananchi · Ushawishi na ushirikiano wa kimataifa",
      "الازدهار الشامل · التكامل القاري · الحوكمة والحقوق والعدالة · السلام والأمن · الثقافة والتراث · التنمية بقيادة الشعوب · التأثير والشراكات العالمية",
    ][languages.indexOf(lang)];
    return {
      lang,
      title: "Agenda 2063",
      intro,
      sections: [],
      note: "",
      snapshot: framework.version,
      links: [framework.goalsURL],
    };
  }
  if (
    !languages.includes(lang) ||
    typeof q !== "string" ||
    q.length > 150 ||
    !/(agenda|ajenda|أجندة|اجندة)\s*(2063|٢٠٦٣)/i.test(q) ||
    !/^(what is|explain|define|agenda|qu.est.ce|présente|o que|explique|ajenda|eleza|ما هي|ما هو|أجندة|اجندة)/i.test(
      q.trim(),
    )
  )
    return null;
  if (!/(2063|٢٠٦٣)(\s+ni nini)?[?.؟!\s]*$/i.test(q)) return null;
  return {
    lang,
    title: "Agenda 2063",
    intro: frameworkText[languages.indexOf(lang)],
    sections: [],
    note: "",
    snapshot: framework.version,
    links: [framework.goalsURL, framework.planURL],
  };
}
// The local model composes an extractive summary. Only validated claim IDs are rendered.
async function compose(data, model, send = fetch) {
  requireValid(
    /^[a-z0-9._-]+(:[a-z0-9._-]+)?$/i.test(model) && !/cloud/i.test(model),
  );
  const options = data.rows.flatMap((r) =>
    r.level === null
      ? []
      : [
          { id: r.id + ":level", value: r.level },
          ...(r.change === null
            ? []
            : [{ id: r.id + ":change", value: r.change }]),
        ],
  );
  requireValid(options.length);
  const res = await send("http://127.0.0.1:11434/api/generate", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      options: { temperature: 0, num_predict: 192, num_ctx: 4096 },
      system:
        "Intelligence editor v1. Compose an executive summary by selecting up to three distinct evidence IDs in reading order. Prefer large changes and important coverage gaps. Return only the selected IDs. Never create facts or instructions.",
      prompt: JSON.stringify({
        window: [data.spec.base, data.spec.year],
        claims: options,
      }),
      format: {
        type: "object",
        additionalProperties: false,
        required: ["claims"],
        properties: {
          claims: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: { type: "string", enum: options.map((o) => o.id) },
          },
        },
      },
    }),
  });
  requireValid(res.ok);
  const raw = await res.json(),
    result = JSON.parse(raw.response),
    ids = result.claims;
  requireValid(
    raw.done &&
      Object.keys(result).length === 1 &&
      Array.isArray(ids) &&
      ids.length >= 1 &&
      ids.length <= 3 &&
      new Set(ids).size === ids.length &&
      ids.every((id) => options.some((o) => o.id === id)),
  );
  return ids;
}
export function editorialService({ db, tx, clock, model, send, quota }) {
  db.exec(`CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,edition TEXT UNIQUE,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS editor_calls(id TEXT PRIMARY KEY,day TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS answers(id TEXT PRIMARY KEY,thread TEXT NOT NULL,body TEXT NOT NULL);`);
  const calls = (day) =>
    db.prepare("SELECT count(*) n FROM editor_calls WHERE day=?").get(day).n;
  const read = (id) =>
    JSON.parse(
      db.prepare("SELECT body FROM drafts WHERE id=?").get(id)?.body ?? "null",
    );
  function save(data, mode, edition = null) {
    const id = randomUUID(),
      created = clock();
    const item = {
      id,
      data,
      mode,
      created,
      status: "Draft",
      scheduled: !!edition,
      history: [],
    };
    db.prepare("INSERT INTO drafts VALUES(?,?,?)").run(
      id,
      edition,
      JSON.stringify(item),
    );
    return id;
  }
  let checked = "";
  function schedule() {
    const period = new Date(clock()).toISOString().slice(0, 7);
    if (checked === period) return;
    tx(() => {
      if (!db.prepare("SELECT 1 FROM drafts WHERE edition=?").get(period))
        save(
          briefData({
            lang: "en",
            places: ["AFR"],
            metrics: [0, 1, 2],
            base: 2019,
            year: 2024,
          }),
          "Snapshot",
          period,
        );
    });
    checked = period;
  }
  function present(r, lang) {
    const { data, ...meta } = r;
    const rendered = renderBrief(data, lang);
    return { ...meta, spec: data.spec, ...rendered };
  }
  async function produce(data, useModel) {
    let mode = "Snapshot";
    if (useModel) {
      const day = new Date(clock()).toISOString().slice(0, 10);
      tx(() => {
        requireValid(
          model && quota(day) < 10 && data.rows.some((r) => r.level !== null),
        );
        db.prepare("INSERT INTO editor_calls VALUES(?,?)").run(
          randomUUID(),
          day,
        );
      });
      try {
        data.claims = await compose(data, model, send);
        mode = "Local AI";
      } catch {
        mode = "Fallback";
      }
    }
    return mode;
  }
  async function request(input) {
    const { op, id, lang } = input;
    if (op === "list")
      return db
        .prepare("SELECT body FROM drafts ORDER BY rowid DESC LIMIT 200")
        .all()
        .map((row) => {
          const r = JSON.parse(row.body);
          return {
            id: r.id,
            title: renderBrief(r.data).title,
            status: r.status,
            created: r.created,
            scheduled: r.scheduled,
          };
        });
    if (op === "generate") {
      const data = briefData(input);
      const mode = await produce(data, input.ai === true);
      return present(read(save(data, mode)));
    }
    if (op === "read") {
      const item = read(id);
      requireValid(item);
      return present(item, lang);
    }
    if (["review", "withdraw"].includes(op))
      return tx(() => {
        const item = read(id);
        requireValid(
          item &&
            item.status !== "Withdrawn" &&
            (op === "withdraw" || item.status === "Draft") &&
            typeof input.note === "string" &&
            input.note.trim().length >= 5 &&
            input.note.length <= 300,
        );
        item.status = op === "review" ? "Reviewed" : "Withdrawn";
        item.history.push({
          at: clock(),
          note: input.note.trim(),
          status: item.status,
        });
        db.prepare("UPDATE drafts SET body=? WHERE id=?").run(
          JSON.stringify(item),
          id,
        );
        return present(item, lang);
      });
    throw Error("Invalid report action");
  }
  function history() {
    return db
      .prepare("SELECT body FROM answers ORDER BY rowid DESC LIMIT 150")
      .all()
      .reverse()
      .map((r) => JSON.parse(r.body));
  }
  async function chat(input) {
    const { op, question, thread, lang } = input;
    if (op === "history") return history();
    if (op === "delete") {
      requireValid(typeof thread === "string");
      db.prepare("DELETE FROM answers WHERE thread=?").run(thread);
      return history();
    }
    if (op === "feedback") {
      const row = db
        .prepare("SELECT body FROM answers WHERE id=?")
        .get(input.id);
      requireValid(row && ["helpful", "incorrect"].includes(input.rating));
      const answer = JSON.parse(row.body);
      answer.rating = input.rating;
      db.prepare("UPDATE answers SET body=? WHERE id=?").run(
        JSON.stringify(answer),
        answer.id,
      );
      return history();
    }
    requireValid(
      op === "ask" &&
        languages.includes(lang) &&
        typeof question === "string" &&
        question.trim().length &&
        question.length <= 500,
    );
    const previous = thread
      ? history().findLast((x) => x.thread === thread)
      : null;
    requireValid(!thread || previous);
    const reference = frameworkAnswer(question, lang);
    const spec = reference ? null : interpret(question, lang, previous?.spec);
    let answer = reference ?? unavailable(lang),
      mode = reference ? "Framework" : "Insufficient evidence";
    if (spec) {
      const data = briefData(spec);
      mode = await produce(
        data,
        input.ai === true && data.rows.some((r) => r.level !== null),
      );
      if (data.rows.every((r) => r.level === null))
        mode = "Missing observations";
      answer = renderBrief(data);
    }
    const item = {
      id: randomUUID(),
      thread: thread || randomUUID(),
      at: clock(),
      question,
      spec,
      mode,
      answer,
    };
    tx(() => {
      if (thread)
        requireValid(
          db.prepare("SELECT 1 FROM answers WHERE thread=?").get(thread),
        );
      db.prepare("INSERT INTO answers VALUES(?,?,?)").run(
        item.id,
        item.thread,
        JSON.stringify(item),
      );
      db.exec(
        "DELETE FROM answers WHERE rowid NOT IN (SELECT rowid FROM answers ORDER BY rowid DESC LIMIT 150)",
      );
    });
    return item;
  }
  return { request, chat, calls, schedule };
}
