# Phase 18 · Hosted subscriptions

## Scope

Keep both Stripe settings empty until the domain and staging environment are ready. No price is seeded. The hosted gateway rejects live keys and live events. SQLite preview does not process payments. Test examples in browser checks have no effect on deployed plans.

Each verified account can have one pending or current subscription. Research and Institution both include regional comparisons across 55 members using the bundled atlas snapshot. Administrators can enable CSV separately per plan. Institution covers one account and does not grant an organization role. The public library, essential intelligence, assessments, voting, nominations and award eligibility work independently of billing. No paid placement is available.

## Staging after domain setup

1. Follow the [gateway runbook](APPWRITE_COOLIFY.md) to back up, apply and check schema v11 in isolated staging. Keep plans, memberships and invoices private. Deploy the updated gateway and worker against the same schema.
2. Choose a dedicated Stripe sandbox. Configure the [customer portal](https://docs.stripe.com/api/customer_portal/sessions/create) for invoices, payment method updates and end-of-period cancellation. Disable plan switching. Use fixed recurring card payments through [hosted Checkout](https://docs.stripe.com/api/checkout/sessions/create). Avoid trials, discounts, taxes, customer credit, currency conversion and prorations. The verifier expects one item and one full payment in the agreed currency.
3. Register the HTTPS site path `/api/billing/webhook` for [subscription events](https://docs.stripe.com/billing/subscriptions/webhooks) using snapshot payloads compatible with the pinned Stripe SDK. Preserve the raw request and Stripe-Signature header for [signature verification](https://docs.stripe.com/webhooks/signature). Synchronize the gateway clock. The handler limits bodies to 512 KiB and checks signatures with a five-minute tolerance.
4. Supply `STRIPE_TEST_SECRET_KEY` and `STRIPE_TEST_WEBHOOK_SECRET` together as Coolify web runtime secrets only. Keep both out of Vite, image builds, worker and provisioning jobs. Clearing both disables checkout, portal, webhook processing and premium reads. Cancel test renewals before shutdown.
5. Visit `/admin/billing` with an administrator account and MFA. Choose monthly or annual terms and a provider-supported price in USD, EUR, GBP or NGN. Approve and offer each plan explicitly. Prices are stored in minor units. Changes apply to new checkouts. Pending and existing orders retain their original terms.
6. Exercise `/account/billing` with verified test users. Confirm a canceled checkout gives no access, complete a test payment, verify billing status, open invoices and check CSV permission with both plan settings. Exercise renewal, failure, dispute, refund and cancellation. Confirm another user cannot retrieve the subscription or its exports. Use test data only.

### Webhook selection

- checkout.session.completed, checkout.session.expired
- customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed
- invoice.paid, invoice.payment_failed, invoice.voided
- charge.refunded, charge.dispute.created, charge.dispute.closed

A browser return never grants access. The gateway checks the provider session, subscription, invoice and charge against the order. It records successful event IDs transactionally and refreshes provider state on replay of older distinct events. It stores provider references, terms, amounts and statuses without card details or raw event bodies. Recurring access ends at the verified period boundary unless refreshed. Refunds and disputes on the current invoice suspend access.

Monitor failed deliveries in Stripe. Replay failed events after resolving configuration or connectivity issues. Members can use Verify payment status for the current order. Reconcile older invoices separately if events are missed. Review outstanding subscriptions before completing deletion requests.

## Revenue and verification

Authorized auditors see totals per currency, up to 2,000 active-state rows and 2,000 recent invoices, with a partial-results warning and 50 recent invoices. Monthly recurring revenue counts renewing, unexpired subscriptions and annual prices divided by twelve. Monthly collections less refunds group by UTC invoice issue month. Disputes are shown separately. Figures exclude fees and settlement adjustments. Use the provider ledger for reconciliation.

Run `pnpm test`, `pnpm build`, `pnpm test:browser` and `pnpm test:deployment`. The local suite uses simulated provider and Appwrite responses plus real SDK signature checks. Hosted sandbox delivery and database permissions still require staging validation.
