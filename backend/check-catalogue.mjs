// Run inside the final runtime image, without accounts or network access.
import assert from "node:assert/strict";
import "./server.mjs";
import { verifyData } from "./verify-data.mjs";
console.log("Validated observations", verifyData());
import { registry } from "./registry.mjs";

const { series } = await registry(null);
const count = new Set(series.map((entry) => entry.code)).size;
assert(
  count >= 827 && count === series.length,
  "Incomplete or duplicate indicator catalogue",
);
const population = await registry(null, "SP.POP.TOTL");
assert(
  Object.keys(population?.values?.KEN ?? {}).length,
  "Missing country snapshot",
);
console.log("Verified", count, "distinct indicators and bundled country data");
