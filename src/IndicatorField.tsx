import { useState } from "react";
import { useResource, type Catalog } from "./registryClient";
import "./indicatorField.css";

export type LinkInfo = { code: string; goal: number; context: boolean };
export type National = {
  year: number;
  country: string;
  name: string;
  unit: string;
  origin: string;
  level: number | null;
  updated: string | null;
  revision: string;
};
export function IndicatorLabel({
  code,
  national,
}: {
  code: string;
  national?: National;
}) {
  return (
    <span className="linkedIndicator">
      <a
        href={
          "/indicators/" +
          code +
          (national
            ? "?country=" + national.country + "&year=" + national.year
            : "")
        }
      >
        {code} ↗
      </a>
      {national && (
        <>
          {" "}
          · {national.name} · National reference for {national.country} in{" "}
          {national.year} ·{" "}
          {national.level === null
            ? "No data"
            : national.level.toLocaleString("en", {
                maximumSignificantDigits: 8,
              })}{" "}
          {national.level !== null && national.unit} ·{" "}
          {national.updated?.slice(0, 10) ?? national.origin}. Excluded from the
          score.
        </>
      )}
    </span>
  );
}
export default function IndicatorField({
  label,
  empty = "All indicators",
  value,
  onChange,
  goals,
  anchor,
  initial = "",
  benchmark = false,
}: {
  label: string;
  empty?: string;
  value?: string;
  onChange?: (value: string) => void;
  goals?: number[];
  anchor?: string;
  initial?: string;
  benchmark?: boolean;
}) {
  const catalog = useResource<Catalog>("/api/registry");
  const [selection, set] = useState(initial);
  const code = value ?? selection;
  const goal = anchor
    ? catalog?.series.find((m) => m.code === anchor)?.goal
    : undefined;
  const options =
    catalog?.series.filter(
      (m) => (!anchor || m.goal === goal) && (!goals || goals.includes(m.goal)),
    ) ?? [];
  const selected = options.find((m) => m.code === code);
  return (
    <div className="indicatorField">
      <label>
        {label}
        <select
          name="series"
          value={code}
          onChange={(e) => {
            set(e.target.value);
            onChange?.(e.target.value);
          }}
        >
          <option value="">{empty}</option>
          {code && !selected && <option value={code}>{code}</option>}
          {options.map((m) => (
            <option key={m.code} value={m.code}>
              {m.code} · {m.name}
            </option>
          ))}
        </select>
      </label>
      {catalog === null && (
        <small role="status">Registry unavailable. Reload to retry.</small>
      )}
      {selected && (
        <small>
          {selected.name} · Goal {selected.goal} · {selected.provider}
          {selected.context ? " · Context only" : ""}
        </small>
      )}
      {benchmark && code && (
        <div key={code}>
          <label>
            Project contribution to this indicator
            <textarea
              name="contribution"
              required
              minLength={12}
              maxLength={300}
            />
          </label>
          <label>
            <input name="linkConfirmed" type="checkbox" required /> I checked
            the evidence for this link. The project target and actual delivery
            determine the score.
          </label>
        </div>
      )}
    </div>
  );
}
