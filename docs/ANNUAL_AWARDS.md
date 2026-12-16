# Annual awards rehearsal

Open [Annual awards](http://127.0.0.1:5173/#awards) with the local worker running. Use fictional records only. Every desk is accessible to the same operator. The worker stores local records in SQLite and applies the server clock. Refresh the page when a deadline passes.

## Proposed 2027 round

The initial continental draft uses 2026 assessments. It starts nominations on 1 January, opens voting on 1 October, closes voting on 1 November and closes judging and appeals on 25 November. Local publication can begin on 15 December. Boundaries are midnight UTC and displayed alongside local time. The closing instant is excluded.

1. As Coordinator, edit and save the draft before freezing. Separate rounds cover countries, five regions or the continent. Choose a sector, institution type or general development impact. Each cohort stands alone. A Chair can cancel an active round with a notice and the Coordinator can create a replacement with a new ballot.
2. Save a current [Phase 6 scorecard](IMPACT_AND_PARTICIPATION.md). Only matching assessments meeting the threshold, initially 60, appear. Voter desks can nominate on behalf of a citizen or institution, including self-nominations. The Coordinator can also record a research lead. This source label does not initiate a model request. Reviewer confirms consent, independence and non-electoral eligibility. Only shortlisted initiatives appear on the ballot.
3. Switch to a Voter desk. Request a five-minute pass, inspect the evidence and confirm one choice. The server checks timing, eligibility, pass ownership and uniqueness. Retrying the same ballot returns its original receipt. The desk can revisit its status. Only a pseudonym links the local ballot to a desk. No device fingerprints are collected.
4. After voting closes, each Juror assesses delivery, equity and durability from 0 to 100 using a cited record or recuses. At least two jurors per entry and three valid votes across the cohort are required by default. Voters can appeal during this period.
5. The sixth and subsequent ballots within a rolling minute are held for review. Integrity can suspend, restore or exclude ballots and must record reasons and resolve appeals. A held ballot blocks certification. The original choice remains intact. An Auditor checks supporting citations, receipts and the event trail after the appeal window. The server checks recorded hashes and totals before certification.
6. Chair and Trustee must independently confirm the same eligible winner. The Coordinator issues a local citation at or after the ceremony. Use Results for printing, evidence export and the annual citation register. The Chair can revoke a citation with a recorded notice.

## Scoring

Proposed weights are 60% ADII, 25% jury mean and 15% normalized public vote. The public component is 100 times accepted votes divided by the largest accepted count in the same round. No quorum means no winner. Scores use six decimals for ranking and two for display. Ties use higher ADII, then higher jury mean, then a recorded joint decision. Awards never write back into ADII or country indicators.

## Boundaries

The 30 voter and five juror desks are test identities. Anyone with local access can change desks. The local database contains choices, a pseudonym key and internal notes. The hash chain helps detect inconsistent records but cannot protect against a privileged operator rewriting the database. No real people, confidential evidence or binding decisions should be entered.

Before a public launch, connect Appwrite accounts, independent role assignments, voter eligibility checks, production risk controls, confidential ballot storage, retention policies, external audit and a public verification domain. The static Coolify image does not host the worker. No emails, QR verification links, live votes or external award announcements are generated. Use `pnpm test` and `pnpm test:browser` to exercise the workflow with an isolated clock and database.
