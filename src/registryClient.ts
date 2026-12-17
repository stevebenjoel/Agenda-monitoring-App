import { useEffect, useState } from "react";
import type { Metric } from "./indicatorAnalysis";
type Topic = { id: number; title: string };
export type Catalog = {
  themes: Topic[];
  goals: (Topic & { aspiration: number })[];
  series: Metric[];
  start: number;
};
export const providers: Record<string, string> = {
  WDI: "World Bank WDI",
  UN: "United Nations SDG",
};
export function useResource<T>(url: string) {
  const [resource, set] = useState<{ url: string; data?: T }>();
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    fetch(url, { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => set({ url, data }))
      .catch(() => {
        if (!abort.signal.aborted) set({ url });
      });
    return () => abort.abort();
  }, [url]);
  return resource?.url === url ? (resource.data ?? null) : undefined;
}
