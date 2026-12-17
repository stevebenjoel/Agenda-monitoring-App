const names: Record<string, string> = {
  project: "Project",
  implementer: "Implementing institution",
  funder: "Funding institution",
  location: "Location",
  investment: "Reported investment",
  beneficiaries: "Reported beneficiaries",
  output: "Reported output",
  date: "Event date",
};
export type Analysis = {
  id: string;
  state: string;
  reason: string;
  completed: string;
  model: string;
  draft: null | {
    language: string;
    english: string;
    target: string;
    translation: string;
    category: string;
    stage: string;
    stageQuote: string;
    facts: Record<string, string[]>;
    goals: {
      id: number;
      title: string;
      aspiration: number;
      theme: string;
      matches: string[];
      quote: string;
    }[];
    version: string;
    method: string;
  };
};
function language(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
}
export function NewsAnalysis({ job }: { job: Analysis }) {
  const d = job.draft;
  return (
    <section className="analysis">
      <h4>AI analysis · {job.state}</h4>
      <p>{job.reason}</p>
      {d && (
        <>
          <small>
            Detected language · {language(d.language)} · {d.category}
          </small>
          <h4>English translation</h4>
          <p lang="en" dir="auto">
            {d.english}
          </p>
          {d.target !== "en" && (
            <>
              <h4>{language(d.target)} translation</h4>
              <p lang={d.target} dir="auto">
                {d.translation}
              </p>
            </>
          )}
          <h4>Reported development</h4>
          <p>
            Stage · {d.stage}{" "}
            {d.stageQuote && (
              <q lang={d.language} dir="auto">
                {d.stageQuote}
              </q>
            )}
          </p>
          {Object.keys(d.facts).length ? (
            <dl>
              {Object.entries(d.facts).map(([name, values]) => (
                <div key={name}>
                  <dt>{names[name]}</dt>
                  {values.map((v) => (
                    <dd key={v} lang={d.language} dir="auto">
                      {v}
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
          ) : (
            <p>No supporting details extracted.</p>
          )}
          <h4>Proposed Agenda 2063 goals</h4>
          {d.goals.length ? (
            d.goals.map((g) => (
              <div className="goalMatch" key={g.id}>
                <strong>
                  Goal {g.id} · {g.title}
                </strong>
                <small>
                  Aspiration {g.aspiration} · {g.theme}
                </small>
                {g.quote && (
                  <p>
                    Source phrase ·{" "}
                    <q dir="auto" lang={d.language}>
                      {g.quote}
                    </q>
                  </p>
                )}
                {g.matches.length > 0 && (
                  <small>English terms · {g.matches.join(", ")}</small>
                )}
              </div>
            ))
          ) : (
            <p>No goal proposed.</p>
          )}
          <small>
            {d.version} · AI suggestions and {d.method} keyword matches
          </small>
        </>
      )}
      <details>
        <summary>Analysis record</summary>
        <p>Job · {job.id}</p>
        {job.model !== "-" && <p>Model · {job.model}</p>}
        {job.completed !== "-" && (
          <p>Processed · {new Date(job.completed).toLocaleString()}</p>
        )}
      </details>
    </section>
  );
}
