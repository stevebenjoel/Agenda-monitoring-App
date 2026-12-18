# Phase 43 · Premium intelligence and institutional licensing

## Scope

Keep both Stripe settings empty until the domain and staging environment are ready. No price is seeded. The hosted gateway rejects live keys and live events. SQLite preview does not process payments. Test examples in browser checks have no effect on deployed plans.

Each verified account can have one pending or current subscription. Research and Institution both include comparisons across all 55 AU members for the 827 registry indicators. Administrators can enable CSV separately per plan. The Institution plan allows its owner to share access with verified representatives. Buying a plan grants no institutional role. The public library, essential intelligence, assessments, voting, nominations and award eligibility work independently of billing. No paid placement is available.

## Benchmarks and downloads

At **My account → Plans & billing**, select the indicator, year from 2000 onward and an optional region. Each country is compared with the unweighted median of reporting members in its own region. Change uses a five-year baseline bounded at 2000. Missing values remain blank in CSV. Local currency levels can be viewed nationally, while cross-currency medians are withheld. Check the source definition and coverage before interpreting a difference. The dashboard defaults to 2024 and the worker's latest available source revision, falling back to the bundled snapshot. Five indicators have no AU observations in that snapshot.

The authenticated endpoint `/api/premium?indicator=SP.POP.TOTL&year=2024` returns all 55 rows for one indicator. The region filter changes the display only. The CSV link uses `/api/premium.csv` with the same filters and the displayed revision. A revision mismatch returns HTTP 409. Refresh before exporting again. The unfiltered endpoints retain the historical three-series digest for direct subscribers.

## Institutional licence

1. The subscriber needs an active Institution plan and an independently approved claim. In **Institutional licence**, select a verified institution, choose all series or one Agenda goal, decide whether to allow CSV and confirm. Shared CSV requires the original paid download entitlement. The first activation binds that membership to one institution.
2. Other verified representatives of that institution receive access under **Plans & billing**. Members with more than one entitlement can select the source of access. The server validates the requested licence identifier, current payment, both profiles, session locks, claim approvals and goal on every shared request. An expired subscription, revoked authority, changed claim email, suspension or removal blocks the affected access. Replacing a revoked owner claim requires the owner to save the licence again.
3. **Stop sharing** revokes shared access. It leaves the owner's subscription intact. Prior downloads cannot be recalled. Representatives never receive the owner's invoices, checkout, administrative rights or [developer keys](HOSTED_DEVELOPER.md). API access continues to require an individual paid membership, licence approval, terms and quota.

## Staging after domain setup

1. Follow the [gateway runbook](APPWRITE_COOLIFY.md) to back up, apply and check schema v23 in isolated staging. Keep plans, memberships, invoices, institutionLicences and benchmarkUsage private. Deploy the updated gateway and worker against the same schema.
2. Choose a dedicated Stripe sandbox. Configure the [customer portal](https://docs.stripe.com/api/customer_portal/sessions/create) for invoices, payment method updates and end-of-period cancellation. Disable plan switching. Use fixed recurring card payments through [hosted Checkout](https://docs.stripe.com/api/checkout/sessions/create). Avoid trials, discounts, taxes, customer credit, currency conversion and prorations. The verifier expects one item and one full payment in the agreed currency.
3. Register the HTTPS site path `/api/billing/webhook` for [subscription events](https://docs.stripe.com/billing/subscriptions/webhooks) using snapshot payloads compatible with the pinned Stripe SDK. Preserve the raw request and Stripe-Signature header for [signature verification](https://docs.stripe.com/webhooks/signature). Synchronize the gateway clock. The handler limits bodies to 512 KiB and checks signatures with a five-minute tolerance.
4. Supply `STRIPE_TEST_SECRET_KEY` and `STRIPE_TEST_WEBHOOK_SECRET` together as Coolify web runtime secrets only. Keep both out of Vite, image builds, worker and provisioning jobs. Clearing both disables checkout, portal, webhook processing and premium reads. Cancel test renewals before shutdown.
5. Visit `/admin/billing` with an administrator account and MFA. Choose monthly or annual terms and a provider-supported price in USD, EUR, GBP or NGN. Approve and offer each plan explicitly. Prices are stored in minor units. Changes apply to new checkouts. Pending and existing orders retain their original terms.
6. Exercise `/account/billing` with verified test users. Confirm a canceled checkout gives no access, complete a test payment, verify billing status, open invoices and check CSV permission with both plan settings. Exercise renewal, failure, dispute, refund and cancellation. Confirm an unrelated account cannot retrieve the subscription or its exports. Check shared goal restrictions, CSV denial and immediate revocation with two approved representative accounts. Use test data only.

### Webhook selection

- checkout.session.completed, checkout.session.expired
- customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed
- invoice.paid, invoice.payment_failed, invoice.voided
- charge.refunded, charge.dispute.created, charge.dispute.closed

A browser return never grants access. The gateway checks the provider session, subscription, invoice and charge against the order. It records successful event IDs transactionally and refreshes provider state on replay of older distinct events. It stores provider references, terms, amounts and statuses without card details or raw event bodies. Recurring access ends at the verified period boundary unless refreshed. Refunds and disputes on the current invoice suspend access.

Monitor failed deliveries in Stripe. Replay failed events after resolving configuration or connectivity issues. Members can use Verify payment status for the current order. Reconcile older invoices separately if events are missed. Review outstanding subscriptions before completing deletion requests.

## Revenue and verification

Authorized auditors see revenue by plan and currency, up to 2,000 active-state rows and 2,000 recent invoices, with a partial-results warning and 50 recent invoices. Monthly recurring revenue counts renewing, unexpired subscriptions and annual prices divided by twelve. Monthly collections less refunds group by UTC invoice issue month. Disputes are shown separately. Figures exclude fees and settlement adjustments. Use the provider ledger for reconciliation.

The usage table groups the current UTC month's successful premium views, exports and indicator API pages by plan and code. API catalogue requests are excluded. Shared uses are a subset of views and downloads. Access digest requests count once. Each event stores the month, plan, channel and code without account identity. Counts include repeated reads. The panel warns if the 2,000-event reporting window is exceeded. Establish an archive and retention schedule before higher-volume operation. Revenue stays at plan level so one payment is never multiplied across indicators or representatives.

Run `pnpm test`, `pnpm build`, `pnpm test:browser` and `pnpm test:deployment`. The local suite uses simulated provider and Appwrite responses plus real SDK signature checks. Hosted sandbox delivery and database permissions still require staging validation.
