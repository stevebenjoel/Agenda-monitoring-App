import { Form, type PublicItem, type RequestItem, type Run } from "../packages/shared/src/Portal";

export function Context({ item: r }: { item: RequestItem }) {
  if (!r.capacity) return null;
  return (
    <>
      <p>
        {r.capacity} · {r.category} · {r.targetName}
      </p>
      {r.reference && (
        <p>
          Submitted source ·{" "}
          <a href={r.reference} target="_blank" rel="noreferrer nofollow ugc">
            {new URL(r.reference).hostname} ↗
          </a>
        </p>
      )}
      {r.method && <p>Authority checked by {r.method.toLowerCase()}</p>}
    </>
  );
}

export function Participation({
  item,
  records,
  requests,
  run,
  project,
}: {
  item: PublicItem;
  records: PublicItem[];
  requests: RequestItem[];
  run: Run;
  project: boolean;
}) {
  const claim = requests.find(
    (r) => r.kind === "Claim" && ["Pending", "Approved"].includes(r.state),
  );
  const owner = claim?.state === "Approved" && !!claim.method;
  const org = item.id;
  const options = [
    [
      "evidence",
      "Submit evidence",
      "Describe the source and what it establishes",
    ],
    [
      "correction",
      "Request a correction",
      "What is incorrect and what should replace it?",
    ],
    [
      "observation",
      "Share a citizen observation",
      "What did you observe, where and when?",
    ],
  ];
  if (!claim)
    options.unshift([
      "claim",
      "Claim this profile",
      "Describe your authority to represent this institution",
    ]);
  if (owner)
    options.unshift([
      "profile",
      "Propose a profile update",
      "Proposed public description",
    ]);
  return (
    <>
      <p>
        {owner
          ? "You are a verified representative."
          : claim?.state === "Pending"
            ? "Claim awaiting independent verification."
            : claim
              ? "Release your previous claim and reapply to verify your authority."
              : "Citizens can contribute without claiming this institution."}
      </p>
      <p>
        Submissions are reviewed privately. Only approved profile descriptions
        appear here. Contributions do not change scores or rankings
        automatically.
      </p>
      {options.map(([op, label, prompt]) => {
        const contribution = op !== "claim" && op !== "profile";
        return (
          <details key={op}>
            <summary>{label}</summary>
            <Form
              run={run}
              op={op}
              extra={{ org }}
              label={
                op === "claim" ? "Request verification" : "Send for review"
              }
            >
              {op === "claim" && (
                <label>
                  Official role
                  <input
                    name="officialRole"
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </label>
              )}
              {contribution && (
                <>
                  <label>
                    Record to review
                    <select
                      name="target"
                      defaultValue={project ? item.projectId : org}
                    >
                      <option value={org}>Institution · {item.name}</option>
                      {records
                        .filter((r) => r.id === org && !r.bulletinOnly)
                        .map((r) => (
                          <option value={r.projectId} key={r.projectId}>
                            Project · {r.project}
                          </option>
                        ))}
                      {item.bulletins?.map((b) => (
                        <option value={b.id} key={b.id}>
                          Bulletin · {b.title} · {b.period} · {b.id.slice(0, 6)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Subject
                    <select name="category">
                      {[
                        "Identity",
                        "Delivery",
                        "Outcomes",
                        "Attribution",
                        "Other",
                      ].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  {owner && op === "evidence" && (
                    <label>
                      Submitting as
                      <select name="capacity">
                        <option>Institution</option>
                        <option>Citizen</option>
                      </select>
                    </label>
                  )}
                </>
              )}
              <label>
                {prompt}
                <textarea name="body" minLength={12} maxLength={800} required />
              </label>
              {op !== "profile" && (
                <>
                  <label>
                    {op === "claim"
                      ? "Official directory or register URL"
                      : "Public source URL"}
                    <input
                      name="reference"
                      type="url"
                      placeholder="https://"
                      maxLength={1024}
                      required={op === "claim"}
                    />
                  </label>
                  {op === "evidence" && (
                    <small>
                      Include a public HTTPS link or a supporting file.
                    </small>
                  )}
                  <label>
                    Private supporting file · UTF-8 text up to 8 KiB
                    <input
                      type="file"
                      name="attachment"
                      accept=".txt,text/plain"
                    />
                  </label>
                </>
              )}
              {contribution && (
                <label>
                  <input type="checkbox" name="aiConsent" />
                  Allow the configured AI provider to analyze my submission text
                  against public evidence. Optional. Attachments and account
                  details are excluded.
                </label>
              )}
              <label>
                <input required type="checkbox" name="consent" />I have
                authority to share this information for review and have excluded
                sensitive personal data.
              </label>
            </Form>
          </details>
        );
      })}
      <p>
        <a href="/institution/dashboard">Track or withdraw requests →</a>
      </p>
      <a href="/participate">Participate in open assessments →</a>
    </>
  );
}
