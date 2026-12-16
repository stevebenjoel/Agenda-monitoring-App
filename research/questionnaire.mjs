import { check, text } from "./assessment.mjs";
export const audiences = ["Institution", "Community", "Expert", "Inspection"];
export const languages = {
  en: "English",
  fr: "Français",
  pt: "Português",
  sw: "Kiswahili",
  ar: "العربية",
};
const questions = {
  en: [
    "What changed relative to the starting level and target?",
    "Which Agenda 2063 commitments have supporting records?",
    "How many distinct eligible people were reached?",
    "What is still operating after twelve months?",
    "Which disclosures are available for independent checks?",
    "Where has the approach been successfully replicated?",
    "Is there a record you can cite?",
    "Give the document title and section without personal details.",
    "Which delivery records could an auditor inspect?",
    "What changes did you observe in your community?",
    "What other factors could explain the results?",
    "Which signs of delivery did you observe on site?",
  ],
  fr: [
    "Quel changement par rapport au niveau initial et à la cible ?",
    "Quels engagements de l’Agenda 2063 sont documentés ?",
    "Combien de personnes admissibles distinctes ont été touchées ?",
    "Que reste-t-il en activité après douze mois ?",
    "Quelles informations peuvent être vérifiées indépendamment ?",
    "Où cette approche a-t-elle été reproduite avec succès ?",
    "Pouvez-vous citer un document ?",
    "Précisez le titre et la section sans données personnelles.",
    "Quels documents un auditeur peut-il examiner ?",
    "Quels changements avez-vous observés dans votre communauté ?",
    "Quels autres facteurs pourraient expliquer les résultats ?",
    "Quels signes de réalisation avez-vous observés sur place ?",
  ],
  pt: [
    "O que mudou face à situação inicial e à meta?",
    "Que compromissos da Agenda 2063 estão documentados?",
    "Quantas pessoas elegíveis distintas foram abrangidas?",
    "O que continua em funcionamento após doze meses?",
    "Que divulgações permitem verificação independente?",
    "Onde foi replicada a abordagem com sucesso?",
    "Pode citar um documento?",
    "Indique o título e a secção sem dados pessoais.",
    "Que registos pode um auditor consultar?",
    "Que mudanças observou na sua comunidade?",
    "Que outros fatores podem explicar os resultados?",
    "Que sinais de execução observou no local?",
  ],
  sw: [
    "Ni nini kilibadilika ikilinganishwa na hali ya awali na lengo?",
    "Ni ahadi gani za Ajenda 2063 zilizo na ushahidi?",
    "Ni watu wangapi tofauti waliostahili na kufikiwa?",
    "Ni nini bado kinafanya kazi baada ya miezi kumi na miwili?",
    "Ni taarifa zipi zinazoweza kuhakikiwa kwa kujitegemea?",
    "Mbinu hii imerudiwa kwa mafanikio wapi?",
    "Je, unaweza kutaja hati?",
    "Taja jina la hati na sehemu bila maelezo binafsi.",
    "Ni rekodi gani mkaguzi anaweza kuchunguza?",
    "Umeona mabadiliko gani katika jamii yako?",
    "Ni mambo gani mengine yanaweza kueleza matokeo?",
    "Ni dalili gani za utekelezaji ulizoona eneo la mradi?",
  ],
  ar: [
    "ما الذي تغير مقارنة بخط الأساس والهدف؟",
    "ما التزامات أجندة 2063 الموثقة؟",
    "كم شخصاً مؤهلاً استفاد دون تكرار؟",
    "ما الذي لا يزال يعمل بعد اثني عشر شهراً؟",
    "ما الإفصاحات المتاحة للتحقق المستقل؟",
    "أين تكرر تطبيق النهج بنجاح؟",
    "هل يمكنك الاستشهاد بوثيقة؟",
    "اذكر عنوان الوثيقة والقسم دون بيانات شخصية.",
    "ما السجلات التي يمكن للمدقق مراجعتها؟",
    "ما التغييرات التي لاحظتها في مجتمعك؟",
    "ما العوامل الأخرى التي قد تفسر النتائج؟",
    "ما علامات التنفيذ التي لاحظتها في الموقع؟",
  ],
};
export function design(card, audience, lang) {
  check(audiences.includes(audience) && Object.hasOwn(languages, lang));
  const candidates = card.rows
    .filter((r) => r.applicable && r.value === null)
    .sort(
      (a, b) =>
        Number(b.state === "Conflicting") - Number(a.state === "Conflicting") ||
        b.weight - a.weight,
    );
  const bank = questions[lang];
  const fields = [
    8 + audiences.indexOf(audience),
    ...candidates.map((r) => r.index),
    6,
    7,
  ].map((key) => ({
    key,
    question: bank[key],
    kind: key === 6 ? "choice" : key === 2 ? "count" : "text",
    conditional: key === 7,
  }));
  return { lang, audience, fields, topic: card.topic, mode: "Gap rules" };
}
export async function assist(draft, model, send = fetch) {
  check(/^[a-z0-9._-]+(:[a-z0-9._-]+)?$/i.test(model) && !/cloud/i.test(model));
  const gaps = draft.fields.filter((f) => f.key < 6);
  check(gaps.length > 0);
  const res = await send("http://127.0.0.1:11434/api/generate", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      options: { temperature: 0, num_predict: 450, num_ctx: 2048 },
      system:
        "Questionnaire architect v1. Rewrite each gap as a short neutral question suited to the audience and language. Keep the same order and meaning. Ask only for aggregate counts in count fields. Never request personal data, contacts, locations or identity. Return questions only.",
      prompt: JSON.stringify({
        language: languages[draft.lang],
        audience: draft.audience,
        topic: draft.topic,
        gaps,
      }),
      format: {
        type: "object",
        additionalProperties: false,
        required: ["questions"],
        properties: {
          questions: {
            type: "array",
            items: { type: "string" },
            minItems: gaps.length,
            maxItems: gaps.length,
          },
        },
      },
    }),
  });
  check(res.ok);
  const raw = await res.json(),
    result = JSON.parse(raw.response);
  check(raw.done);
  return rewrite(draft, result);
}
export function rewrite(draft, result) {
  const gaps = draft.fields.filter((f) => f.key < 6);
  const q = result.questions;
  check(
    Object.keys(result).length === 1 &&
      Array.isArray(q) &&
      q.length === gaps.length &&
      new Set(q).size === q.length,
  );
  const fields = draft.fields.map((f) => {
    if (f.key >= 6) return f;
    const question = text(q[gaps.indexOf(f)], 10, 210);
    const safe = question.replace(/(Agenda|Ajenda|أجندة) 2063/giu, "$1");
    check(
      /^[\p{L}\p{M} ,’'\-]+[?؟]$/u.test(safe) &&
        !/(phone|email|address|password|passport|coordinates|name|téléphone|endereço|simu|هاتف|عنوان)/i.test(
          question,
        ),
    );
    return { ...f, question };
  });
  return { ...draft, fields, mode: "Local AI" };
}
export function answers(form, input) {
  check(input && typeof input === "object" && !Array.isArray(input));
  const result = {};
  for (const f of form.fields) {
    if (f.conditional && input[6] !== "yes") continue;
    const v = input[f.key];
    if (f.kind === "count")
      check(
        typeof v === "string" && /^(0|[1-9]\d{0,8})$/.test(v),
        "Enter a valid aggregate count.",
      );
    else if (f.kind === "choice") check(["yes", "no"].includes(v));
    else text(v, 3, 500);
    result[f.key] = v;
  }
  check(
    Object.keys(result).length === Object.keys(input).length,
    "Unexpected response fields.",
  );
  return result;
}
