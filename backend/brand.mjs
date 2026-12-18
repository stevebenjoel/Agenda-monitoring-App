import { readFileSync } from "node:fs";

export const logo = readFileSync(
  new URL("./agenda-monitor.png", import.meta.url),
);
export const logoUri = "data:image/png;base64," + logo.toString("base64");
