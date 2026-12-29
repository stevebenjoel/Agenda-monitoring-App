import { main } from "../apps/worker/worker.mjs";
export { hosted } from "../apps/worker/worker.mjs";
if (import.meta.main) await main();
