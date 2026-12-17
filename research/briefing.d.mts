export function placeLabel(id: string, lang: string): string;
export function questionScope(question: string): {
  places: string[];
  dates: number[];
};
export type Scope = {
  places: string[];
  metrics: number[];
  year: number;
  base: number;
  lang: string;
};
type Row = {
  id: string;
  index: number;
  place: string;
  level: number | null;
  change: number | null;
  url: string;
  code: string;
  publisher: string;
  updated: string;
  hash: string;
};
export function interpret(
  q: string,
  lang: string,
  previous?: Scope,
): Scope | null;
export function briefData(spec: Scope): {
  spec: Scope;
  rows: Row[];
  snapshot: string;
  claims?: string[];
};
export function renderBrief(
  data: ReturnType<typeof briefData>,
  lang?: string,
): {
  title: string;
  intro: string;
  note: string;
  sections: (Row & { title: string; lines: string[] })[];
};
export function unavailable(lang: string): { title: string };
