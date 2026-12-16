# Impact and participation

Open [the local workspace](http://127.0.0.1:5173/#impact) after following the README. Use fictional data only. The four desks simulate a citizen, analyst, verifier and panel on one computer. Anyone using the workspace can switch roles and read the local SQLite records. Anonymity is a display preference. Withdrawal changes status and retains the record.

## Try an assessment

1. Select an institution, linked project and year. Review identity in Institutions. Resolve project conflicts and check for implementation or completion before scoring.
2. Draft a methodology for a sector or all sectors. Record a rationale, review the weights and freeze the version. Freezing applies to this local exercise only.
3. Under Evidence review, enter a dated documentary excerpt, units, source locator and counts for each applicable criterion. Check the original and record the decision. Verify scope, baseline, unique beneficiary counts and possible conflicts of interest manually.
4. Under Assessment, review coverage, linked research goals and the score. Describe uncertainty and attribution limits before saving. Download the JSON alignment record for the version, inputs, citations, reviewer desk and calculation hash. A changed calculation flags the original for reassessment.

## Proposed independent ADII methodology

The starting weights are outcomes 30, alignment 20, inclusion 15, sustainability 15, transparency 10 and scalability 10. They await approval. Enter six positive integer weights totaling 100. Only a sector rule can exclude scalability. Coverage shows the supported weight against the applicable total.

Outcomes measure the increase from baseline as a percentage of the planned increase. Other criteria measure verified counts divided by the relevant target population or total. Scores are bounded to 0–100. The overall score is the sum of each criterion score times its weight divided by the total applicable weight, rounded to two decimals. Missing or conflicting verified readings prevent scoring. A verified zero remains zero. Topic links alone establish no causal effect. This local exercise carries no AU certification or ranking.

## Participation and review

Submit observations, feedback or replies with consent. Attach only fictional UTF-8 text up to 8 KiB. Basic input filters cannot guarantee privacy. Review the queue, record decisions, and test withdrawal and appeals. Citizen evidence and questionnaire responses can prompt investigation but never contribute directly to a score.

Generate a questionnaire for an institution, community, expert or inspection. English, French, Portuguese, Swahili and Arabic prompts target unresolved criteria. Templates work offline. The optional local model shares the Research Director daily limit and receives the topic, audience, language and question context. Review wording and translations manually. Save changes before approval. Each approved form accepts one local response within seven days.

## Production dependencies

The local worker is absent from the static Coolify image. Keep it on loopback. Public use requires Appwrite authentication and role enforcement, independent reviewer assignments, institutional eligibility checks, private storage and scanning, retention and deletion controls, consent and safeguarding review, secure invitations, notifications and operational moderation. Cross-institution comparisons and methodology publication remain pending. No deployment credentials are required for the local workflow.
