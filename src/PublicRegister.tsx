import { useState, useEffect } from "react";
import { api } from "../packages/shared/src/Portal";
import "./case-desk.css";
type Entry = {
  id: string;
  title: string;
  summary: string;
  stage: string;
  occurred: string;
  country: string;
  source: string;
  parent: string;
  parentTitle: string;
};
export function PublicRegister({ kind }: { kind: string }) {
  const [after, page] = useState(""),
    [data, set] = useState<{ items: Entry[]; next?: string }>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let ok = true;
    set(undefined);
    fail(false);
    api("register?kind=" + kind + "&after=" + encodeURIComponent(after))
      .then((r) => {
        if (ok) set(r);
      })
      .catch(() => {
        if (ok) fail(true);
      });
    return () => {
      ok = false;
    };
  }, [kind, after]);
  return (
    <section className="caseDesk">
      <h2>{kind} register</h2>
      {error && <p>Register temporarily unavailable.</p>}
      {data?.items.length === 0 && <p>No published entries on this page.</p>}
      {data?.items.map((r) => (
        <article key={r.id}>
          <small>
            {r.country} · {r.occurred} · {r.stage}
          </small>
          <h3>{r.title}</h3>
          <p>{r.summary}</p>
          {r.parent !== "-" && (
            <p>Linked record · {r.parentTitle || r.parent}</p>
          )}
          <a href={r.source} target="_blank" rel="noreferrer">
            View source
          </a>
        </article>
      ))}
      {after && (
        <button className="plain" onClick={() => page("")}>
          First page
        </button>
      )}
      {data?.next && (
        <button className="plain" onClick={() => page(data.next!)}>
          Next page
        </button>
      )}
    </section>
  );
}
