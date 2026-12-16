import { useState } from "react";
export type Framework = {
  version: string;
  start: number;
  end: number;
  goalsURL: string;
  planURL: string;
  themes: { id: number; title: string; moonshot: string }[];
  goals: { id: number; title: string; aspiration: number }[];
  targets: {
    id: string;
    moonshot: number;
    title: string;
    target: string;
    page: number;
  }[];
};
export type Mapping = {
  version: string;
  method: string;
  status: string;
  links: {
    goal: number;
    aspiration: number;
    moonshot: number | null;
    matches: string[];
  }[];
  decision?: { goal: number };
};
export function Alignment({
  mapping,
  framework,
}: {
  mapping: Mapping;
  framework: Framework;
}) {
  return (
    <section className="alignment">
      <strong>Agenda 2063 · {mapping.status}</strong>
      {mapping.links.map((l) => (
        <p key={l.goal}>
          Goal {l.goal} · {framework.goals.find((g) => g.id === l.goal)?.title}
          <small>
            Aspiration {l.aspiration} ·{" "}
            {l.moonshot ? "Moonshot " + l.moonshot : "Outside plan period"} ·
            Matched “{l.matches.join(", ")}”
          </small>
        </p>
      ))}
      {mapping.decision && (
        <p>
          {mapping.decision.goal
            ? "Operator selected goal " + mapping.decision.goal
            : "Mapping rejected"}
        </p>
      )}
      <small>
        {mapping.method} · {mapping.version} · Internal suggestions only
      </small>
    </section>
  );
}
export function FrameworkView({ framework: f }: { framework: Framework }) {
  const [filter, set] = useState("");
  const visible = f.themes
    .map((t) => ({
      ...t,
      goals: f.goals.filter(
        (g) =>
          g.aspiration === t.id &&
          [
            t.title,
            t.moonshot,
            "Goal " + g.id,
            g.title,
            ...f.targets.filter((x) => x.moonshot === t.id).map((x) => x.title),
          ]
            .join(" ")
            .toLowerCase()
            .includes(filter.trim().toLowerCase()),
      ),
    }))
    .filter((t) => t.goals.length);
  return (
    <section className="panel framework">
      <h2>
        Second Ten-Year Implementation Plan · {f.start}–{f.end}
      </h2>
      <p>
        7 aspirations · 20 goals · 7 Moonshots · {f.targets.length} selected
        continental targets
      </p>
      <p>
        These summaries follow the{" "}
        <a href={f.goalsURL} target="_blank" rel="noreferrer">
          AU goals table
        </a>{" "}
        and{" "}
        <a href={f.planURL} target="_blank" rel="noreferrer">
          implementation plan
        </a>
        . Goal links to Moonshots are editorial suggestions. Baselines and
        unlisted targets are unavailable.
      </p>
      <input
        type="search"
        aria-label="Search framework"
        placeholder="Find a goal, aspiration or target…"
        value={filter}
        onChange={(e) => set(e.target.value)}
      />
      {!visible.length && <p>No matching entries.</p>}
      {visible.map((t) => (
        <div key={t.id}>
          <h3>
            Aspiration {t.id} · {t.title}
          </h3>
          <p>
            Moonshot {t.id} · {t.moonshot}
          </p>
          {t.goals.map((g) => (
            <div className="row" key={g.id}>
              <strong>Goal {g.id}</strong>
              {g.title}
            </div>
          ))}
          {f.targets
            .filter((x) => x.moonshot === t.id)
            .map((x) => (
              <p key={x.id}>
                {x.title} · <strong>{x.target}</strong> by 2033 ·{" "}
                <a
                  href={f.planURL.split("#")[0] + "#page=" + x.page}
                  target="_blank"
                  rel="noreferrer"
                >
                  PDF p. {x.page}
                </a>
              </p>
            ))}
        </div>
      ))}
      <small>{f.version} · Editorial summaries for internal review</small>
    </section>
  );
}
