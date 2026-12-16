// v4 is additive. Positive integers specify bounded strings.
const id = 36,
  hash = 64,
  flag = "boolean",
  num = "integer";
const spec = {
  cycles: [
    {
      actor: id,
      anchor: id,
      project: id,
      org: id,
      period: num,
      method: id,
      signature: hash,
      state: 20,
      label: 500,
      revision: num,
    },
    ["state", "project"],
  ],
  contributions: [
    {
      cycle: id,
      actor: id,
      kind: 20,
      state: 20,
      payload: 7500,
      digest: hash,
      reviewer: id,
      note: 500,
      reviewed: 24,
      consent: 24,
      lockKey: hash,
    },
    ["cycle", "actor", "!lockKey"],
  ],
  surveys: [
    {
      cycle: id,
      actor: id,
      state: 20,
      body: 6000,
      digest: hash,
      version: num,
      expires: 24,
      wake: 24,
      lease: id,
      reviewer: id,
      reason: 100,
    },
    ["cycle", "wake", "!cycle,version"],
  ],
  scorecards: [
    { cycle: id, actor: id, digest: hash, checksum: hash, record: 12000 },
    ["cycle", "!digest"],
  ],
  leads: [
    {
      mission: id,
      actor: id,
      scope: 96,
      state: 20,
      url: 512,
      digest: hash,
      body: 3000,
      reviewer: id,
      note: 400,
      found: 24,
    },
    ["scope,state", "state", "!digest"],
  ],
  briefs: [
    { mission: id, body: 12000, digest: hash, created: 24 },
    ["!mission"],
  ],
  profiles: [
    {
      email: 180,
      name: 60,
      role: 24,
      disabled: flag,
      removal: flag,
      locale: 24,
      country: 8,
      updates: flag,
      consentVersion: 20,
      registered: 48,
    },
    ["role"],
  ],
  bookmarks: [{ account: id, org: id }, ["account", "!account,org"]],
  requests: [
    {
      account: id,
      org: id,
      kind: 16,
      body: 800,
      state: 16,
      reason: 400,
      reviewer: id,
      lockKey: hash,
      attached: flag,
    },
    [
      "account",
      "org",
      "state",
      "kind,state",
      "account,org,kind,state",
      "!lockKey",
    ],
  ],
  events: [{ actor: id, action: 96, subject: 80 }, ["actor"]],
  attachments: [
    { account: id, requestId: id, digest: hash, bytes: num },
    ["account", "!requestId"],
  ],
  institutions: [
    { name: 160, country: 3, category: 60, registry: 120, state: 24 },
    ["!country,registry", "state"],
  ],
  projects: [
    { org: id, title: 200, sector: 100, stage: 40, country: 3 },
    ["org", "country"],
  ],
  sources: [
    { url: 2048, digest: hash, state: 24, publisher: 160 },
    ["!digest", "state"],
  ],
  missions: [
    {
      actor: id,
      objective: 180,
      region: 48,
      period: num,
      depth: 24,
      cap: num,
      state: 32,
    },
    ["actor", "state"],
  ],
  evidence: [
    { project: id, source: id, digest: hash, locator: 250, state: 32 },
    ["project", "!source,digest"],
  ],
  observations: [
    {
      country: 3,
      metric: 64,
      period: num,
      reading: "float",
      source: id,
      revision: num,
    },
    ["!country,metric,period,revision"],
  ],
  edges: [
    { origin: id, target: id, relation: 80, evidence: id },
    ["origin", "target"],
  ],
  methods: [
    { scope: 100, version: num, rules: 4096, state: 24 },
    ["!scope,version"],
  ],
  assessments: [
    {
      org: id,
      project: id,
      period: num,
      method: id,
      score: "float",
      digest: hash,
      fileId: id,
    },
    ["project", "!digest"],
  ],
  questionnaires: [
    { project: id, version: num, locale: 12, state: 24, fileId: id },
    ["!project,version,locale"],
  ],
  reports: [
    {
      mission: id,
      locale: 12,
      version: num,
      state: 24,
      fileId: id,
      digest: hash,
    },
    ["state", "!mission,locale,version"],
  ],
  rounds: [
    { cohort: 100, period: num, roundNumber: num, state: 24, rules: 4096 },
    ["!cohort,period,roundNumber"],
  ],
  nominations: [
    { roundId: id, assessment: id, state: 24 },
    ["!roundId,assessment"],
  ],
  ballots: [
    { roundId: id, pseudonym: hash, choice: id, requestHash: hash, state: 24 },
    ["!roundId,pseudonym", "!requestHash"],
  ],
  jury: [
    { roundId: id, nominee: id, judge: id, recused: flag, rubric: 2000 },
    ["!roundId,nominee,judge"],
  ],
  appeals: [
    { roundId: id, reference: id, state: 24, reason: 800 },
    ["roundId"],
  ],
  citations: [
    { roundId: id, recipient: id, digest: hash, status: 24 },
    ["!roundId"],
  ],
  usage: [
    { period: 10, service: 64, reserved: num, spent: num },
    ["!period,service"],
  ],
  jobs: [
    {
      actor: id,
      state: 32,
      stage: 24,
      wake: 24,
      lease: id,
      deadline: 24,
      version: num,
      retries: num,
      attempts: num,
      options: 512,
      checkpoint: 11500,
    },
    ["state", "wake", "actor"],
  ],
  schedules: [
    {
      actor: id,
      template: id,
      days: num,
      nextRun: 24,
      active: flag,
      version: num,
    },
    ["active", "nextRun", "actor"],
  ],
  workers: [
    { seen: 24, status: 32, current: id, limits: 1000, errors: num },
    ["seen"],
  ],
  controls: [{ paused: flag, paid: flag, version: num }, []],
  charges: [
    {
      actor: id,
      day: 10,
      provider: 80,
      state: 24,
      ceiling: num,
      cost: num,
      inputTokens: num,
      outputTokens: num,
    },
    ["day", "actor", "state"],
  ],
};
export const tables = Object.entries(spec).map(
  ([tableId, [columns, indexes]]) => ({
    tableId,
    columns: Object.entries(columns).map(([key, type]) => ({
      key,
      required: true,
      ...(typeof type === "number" ? { type: "string", size: type } : { type }),
    })),
    indexes: indexes.map((v) => {
      const columns = v.replace(/^!/, "").split(",");
      return {
        key: "by_" + columns.join("_"),
        type: v.startsWith("!") ? "unique" : "key",
        columns,
      };
    }),
  }),
);
export const bucket = {
  name: "Private profile evidence",
  maximumFileSize: 8192,
  allowedFileExtensions: ["txt"],
  fileSecurity: false,
  permissions: [],
  enabled: true,
  compression: "none",
  encryption: true,
  antivirus: true,
};
