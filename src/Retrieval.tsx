import { useState, useEffect } from "react";
import { api } from "../packages/shared/src/Portal";
import { countries } from "./atlasData";
import { useResource, type Catalog } from "./registryClient";
type Status = {
  kind: string;
  code: string;
  country: string;
  year: number;
  state: string;
  detail: string;
  created: string;
};
export default function Retrieval({
  section,
  verified,
}: {
  section: string;
  verified: boolean;
}) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="portalCard retrieval"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>Missing data? Request a check</summary>
      {open &&
        (verified ? (
          <Request section={section} />
        ) : (
          <p>
            <a href="/account">Sign in and verify your email</a> to track
            requests and receive Inbox updates.
          </p>
        ))}
    </details>
  );
}
function Request({ section }: { section: string }) {
  const q = new URLSearchParams(location.search);
  const [kind, choose] = useState(
    (
      {
        projects: "Projects",
        institutions: "Institutions",
        library: "Library",
        intelligence: "Intelligence",
      } as Record<string, string>
    )[section] || "Indicator",
  );
  const [items, set] = useState<Status[]>(),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const catalog = useResource<Catalog>(
    kind === "Indicator" ? "/api/registry" : "",
  );
  async function load() {
    try {
      set(await api("retrieval"));
    } catch {
      say("Could not load requests.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <p>
        Use saved results now. An official refresh may retain the same edition.
        For other records the worker checks public releases for up to 24 hours.
        Private drafts stay private. Check your Inbox for the outcome.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          wait(true);
          try {
            await api("account", {
              op: "retrieve",
              kind,
              country: f.get("country"),
              year: Number(f.get("year")),
              code: f.get("code"),
            });
            say(
              "Request recorded. Repeated requests for the same day share one check.",
            );
            await load();
          } catch (e) {
            say((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Record type
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            {[
              "Indicator",
              "Intelligence",
              "Projects",
              "Institutions",
              "Library",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Requested country
          <select
            name="country"
            defaultValue={
              q.get("country") || location.pathname.split("/")[2] || "NGA"
            }
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {kind === "Indicator" && (
          <>
            <label>
              Requested series
              {catalog ? (
                <select
                  required
                  name="code"
                  defaultValue={q.get("series") || "EG.ELC.ACCS.ZS"}
                >
                  {catalog.series.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name} · {m.code}
                    </option>
                  ))}
                </select>
              ) : (
                " · Catalogue unavailable or loading"
              )}
            </label>
            <label>
              Requested year
              <input
                required
                min={2000}
                max={new Date().getUTCFullYear()}
                type="number"
                name="year"
                defaultValue={q.get("year") || new Date().getUTCFullYear() - 1}
              />
            </label>
          </>
        )}
        <button
          className="solid"
          disabled={busy || (kind === "Indicator" && !catalog)}
        >
          Request check
        </button>
      </form>
      <p role="status">{notice}</p>
      <button className="plain" onClick={load}>
        Refresh requests
      </button>
      {items?.map((x, n) => (
        <p key={n}>
          {x.created.slice(0, 10)} · {x.kind} · {x.country} {x.year || ""} ·{" "}
          {x.state} · {x.detail}
        </p>
      ))}
    </>
  );
}
